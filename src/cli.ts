#!/usr/bin/env node

import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, promisify } from "node:util";
import { runShiftLoop, type ShiftWorkflowDeps } from "./agents/workflow.js";
import { buildProviderPool, selectProvidersForRole } from "./config/providers.js";
import {
  loadVigilConfig,
  VigilCommandSchema,
  type ConfigOverrides,
  type VigilCommand,
  type VigilConfig,
} from "./config/schema.js";
import { SonarQubeClient } from "./integrations/sonarqube.js";
import { verifyTirionHealth } from "./integrations/tirion.js";
import { sendMorningDigestWebhooks } from "./integrations/webhook.js";
import { NightShiftLogger } from "./logging/logger.js";
import { RateLimiter } from "./pacing/rate-limiter.js";
import {
  writeMorningReports,
  type QualityGateBadgeStatus,
} from "./report/generator.js";
import { VigilLessonMemory } from "./state/memory.js";
import { VigilStateStore, type ShiftRunRecord } from "./state/store.js";

const execFileAsync = promisify(execFile);

export function getCliVersion(): string {
  return "0.1.0";
}

export interface ParsedCliInput {
  readonly command: VigilCommand;
  readonly overrides: ConfigOverrides;
  readonly openFilePath?: string;
  readonly helpRequested: boolean;
  readonly versionRequested: boolean;
}

export interface CliRuntimeDeps {
  readonly cwd?: string;
  readonly env?: Record<string, string | undefined>;
  readonly stdout?: (line: string) => void;
  readonly stderr?: (line: string) => void;
  readonly openFileFn?: (filePath: string) => Promise<void>;
  readonly runShiftFn?: typeof runShiftLoop;
  readonly verifyHealthFn?: typeof verifyTirionHealth;
  readonly fetchFn?: typeof fetch;
}

function parseOptionalNumber(raw: string | undefined, flag: string): number | undefined {
  if (raw === undefined) {
    return undefined;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid numeric value for ${flag}: ${raw}`);
  }
  return parsed;
}

function parseOptionalInt(raw: string | undefined, flag: string): number | undefined {
  const num = parseOptionalNumber(raw, flag);
  if (num !== undefined && !Number.isInteger(num)) {
    throw new Error(`Expected integer for ${flag}: ${raw}`);
  }
  return num;
}

/**
 * Loads key=value pairs from .env into targetEnv without overriding existing variables.
 */
export function loadDotEnvIfPresent(
  cwd: string,
  targetEnv: Record<string, string | undefined>,
): void {
  const envPath = path.join(cwd, ".env");
  if (!fs.existsSync(envPath)) {
    return;
  }
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const eqIdx = line.indexOf("=");
    if (eqIdx <= 0) {
      continue;
    }
    const key = line.slice(0, eqIdx).trim();
    const rawVal = line.slice(eqIdx + 1).trim();
    const value =
      (rawVal.startsWith('"') && rawVal.endsWith('"')) ||
      (rawVal.startsWith("'") && rawVal.endsWith("'"))
        ? rawVal.slice(1, -1)
        : rawVal;
    if (key && !targetEnv[key]) {
      targetEnv[key] = value;
    }
  }
}

/**
 * Parses CLI flags and subcommands cleanly using Node's native parseArgs.
 */
export function parseCliArgs(argv: readonly string[]): ParsedCliInput {
  const { values, positionals } = parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      target: { type: "string", short: "t" },
      "run-id": { type: "string" },
      fuzz: { type: "boolean" },
      "max-hours": { type: "string" },
      "max-items": { type: "string" },
      "max-llm-calls": { type: "string" },
      "cooldown-sec": { type: "string" },
      "sonar-project": { type: "string" },
      "tirion-bin": { type: "string" },
      "tirion-timeout": { type: "string" },
      "state-dir": { type: "string" },
      "runs-dir": { type: "string" },
      file: { type: "string" },
    },
  });

  if (values.help) {
    return { command: "status", overrides: {}, helpRequested: true, versionRequested: false };
  }
  if (values.version) {
    return { command: "status", overrides: {}, helpRequested: false, versionRequested: true };
  }

  const rawCommand = positionals[0] ?? "status";
  const commandResult = VigilCommandSchema.safeParse(rawCommand);
  if (!commandResult.success) {
    throw new Error(`Unknown command "${rawCommand}". Expected run|resume|status|report|open|demo-crash.`);
  }

  return {
    command: commandResult.data,
    openFilePath: values.file,
    helpRequested: false,
    versionRequested: false,
    overrides: {
      command: commandResult.data,
      targetRepo: values.target,
      runId: values["run-id"],
      fuzz: values.fuzz,
      maxHours: parseOptionalNumber(values["max-hours"], "--max-hours"),
      maxItems: parseOptionalInt(values["max-items"], "--max-items"),
      maxLlmCalls: parseOptionalInt(values["max-llm-calls"], "--max-llm-calls"),
      cooldownSec: parseOptionalNumber(values["cooldown-sec"], "--cooldown-sec"),
      sonarProject: values["sonar-project"],
      tirionBin: values["tirion-bin"],
      tirionTimeoutSec: parseOptionalInt(values["tirion-timeout"], "--tirion-timeout"),
      stateDir: values["state-dir"],
      runsDir: values["runs-dir"],
    },
  };
}

export async function resolveSonarBadgeStatus(
  config: VigilConfig,
  run?: Pick<ShiftRunRecord, "sonarGateStatus">,
): Promise<QualityGateBadgeStatus> {
  if (run?.sonarGateStatus) {
    if (run.sonarGateStatus === "OK") {
      return "PASSED";
    }
    if (
      run.sonarGateStatus === "ERROR" ||
      run.sonarGateStatus === "WARN" ||
      run.sonarGateStatus === "FAILED_TO_RUN"
    ) {
      return "FAILED";
    }
    return "UNCONFIGURED";
  }
  if (!config.sonarProject) {
    return "UNCONFIGURED";
  }
  const client = new SonarQubeClient({
    projectKey: config.sonarProject,
    token: config.sonarToken,
    targetSubdir: path.basename(config.targetRepo),
  });
  const qg = await client.fetchQualityGateStatus();
  if (!qg.available) {
    return "UNCONFIGURED";
  }
  return qg.passed ? "PASSED" : "FAILED";
}

function getHelpText(): string {
  return [
    `vigil v${getCliVersion()} — Autonomous overnight mutation testing & property fuzzing`,
    "",
    "Commands:",
    "  vigil run --target <path> [--fuzz] [--max-hours 6.5] [--max-items N] [--cooldown-sec 20]",
    "  vigil resume --target <path> [--run-id <id>]",
    "  vigil status --target <path> [--run-id <id>]",
    "  vigil report --target <path> [--run-id <id>] [--runs-dir <path>]",
    "  vigil open [--file runs/morning-edition.html]",
    "  vigil demo-crash --target <path>",
  ].join("\n");
}

async function openFileInDefaultBrowser(filePath: string): Promise<void> {
  const resolved = path.resolve(filePath);
  if (process.platform === "win32") {
    await execFileAsync("rundll32.exe", ["url.dll,FileProtocolHandler", resolved], {
      timeout: 10_000,
    });
    return;
  }
  const opener = process.platform === "darwin" ? "open" : "xdg-open";
  await execFileAsync(opener, [resolved], { timeout: 10_000 });
}

async function handleRunOrResume(
  config: VigilConfig,
  env: Record<string, string | undefined>,
  deps: CliRuntimeDeps,
  stdout: (line: string) => void,
): Promise<number> {
  const store = new VigilStateStore(path.join(config.stateDir, "vigil.sqlite"));
  const memory = await VigilLessonMemory.open(path.join(config.stateDir, "memory.sqlite"));
  const logger = new NightShiftLogger({ runsDir: config.runsDir, echoToStdout: true });

  try {
    const checkHealth = deps.verifyHealthFn ?? verifyTirionHealth;
    const health = await checkHealth(config.tirionBin, env);
    if (!health.ok) {
      logger.log({
        runId: config.runId ?? "boot",
        agent: "system",
        event: "tirion_health_warning",
        message: `tirion doctor reported issues (${health.detail})`,
      });
    }

    const pool = buildProviderPool(env);
    const triageProviders = selectProvidersForRole(pool, "triage");
    const workerProviders = selectProvidersForRole(pool, "general");
    const rateLimiter = new RateLimiter({
      cooldownSec: config.cooldownSec,
      maxHours: config.maxHours,
      maxItems: config.maxItems,
      maxLlmCalls: config.maxLlmCalls,
      maxCallsPerHour: config.maxLlmCallsPerHour,
      minDelayMs: config.minLlmDelayMs,
      maxConsecutiveBackoffs: config.maxConsecutiveBackoffs,
      maxTotalQuotaWaitMs: config.maxTotalQuotaWaitMinutes * 60_000,
      maxCostUsd: config.maxCostUsd,
      providers: triageProviders,
    });
    const sonarClient = new SonarQubeClient({
      projectKey: config.sonarProject,
      token: config.sonarToken,
      targetSubdir: path.basename(config.targetRepo),
    });

    const shiftDeps: ShiftWorkflowDeps = {
      store,
      memory,
      logger,
      rateLimiter,
      sonarClient,
      triageProviders,
      workerProviders,
      hostEnv: env,
    };

    const executeShift = deps.runShiftFn ?? runShiftLoop;
    const result = await executeShift(config, shiftDeps);
    const updatedRun = store.getRun(result.runId);
    const gateStatus = await resolveSonarBadgeStatus(config, updatedRun);
    const reports = writeMorningReports({
      store,
      runId: result.runId,
      runsDir: config.runsDir,
      sonarQualityGate: gateStatus,
      costUsd: rateLimiter.getStats().costUsd,
      logger,
    });

    await sendMorningDigestWebhooks(
      {
        runId: result.runId,
        shiftBranch: result.shiftBranch,
        headline: reports.data.headline,
        baselineScore: reports.data.baselineScore,
        finalScore: reports.data.finalScore,
        killedMutants: reports.data.summary.killedMutants,
        coveredFuzzCrashes: reports.data.summary.coveredFuzzCrashes,
        crashCount: reports.data.crashEvents.length,
        costLabel: reports.data.costLabel,
        reportPath: reports.htmlPath,
      },
      {
        discordWebhookUrl: config.discordWebhookUrl,
        slackWebhookUrl: config.slackWebhookUrl,
        fetchFn: deps.fetchFn,
      },
    );

    stdout(
      `Shift ${result.runId} ${result.status} (${result.processedItems} processed). Edition: ${reports.htmlPath}`,
    );
    return 0;
  } finally {
    memory.close();
    store.close();
  }
}

function handleStatus(config: VigilConfig, stdout: (line: string) => void): number {
  const dbPath = path.join(config.stateDir, "vigil.sqlite");
  if (!fs.existsSync(dbPath)) {
    stdout(`No Vigil state found for ${config.targetRepo}`);
    return 1;
  }
  const store = new VigilStateStore(dbPath);
  try {
    const run = config.runId
      ? store.getRun(config.runId)
      : store.getLatestRun(config.targetRepo);
    if (!run) {
      stdout(`No runs recorded for ${config.targetRepo}`);
      return 1;
    }
    const summary = store.getRunSummary(run.runId);
    const crashes = store.listCrashEvents(run.runId);
    stdout(
      [
        `Run: ${run.runId} | Status: ${run.status} | Branch: ${run.shiftBranch}`,
        `Queue: ${summary.totalItems} total | Killed: ${summary.killedMutants} | Fuzz Fixed: ${summary.coveredFuzzCrashes} | Equivalent: ${summary.equivalent} | Escalated: ${summary.escalated} | Bug Suspected: ${summary.bugSuspected} | Queued: ${summary.queued}`,
        `Crashes Recovered: ${crashes.length} | Tirion Calls: ${summary.tirionInvocations}`,
      ].join("\n"),
    );
    return 0;
  } finally {
    store.close();
  }
}

async function handleReport(config: VigilConfig, stdout: (line: string) => void): Promise<number> {
  const dbPath = path.join(config.stateDir, "vigil.sqlite");
  if (!fs.existsSync(dbPath)) {
    stdout(`No Vigil state found at ${dbPath}`);
    return 1;
  }
  const store = new VigilStateStore(dbPath);
  try {
    const run = config.runId
      ? store.getRun(config.runId)
      : store.getLatestRun(config.targetRepo);
    if (!run) {
      stdout(`No run found for ${config.targetRepo}`);
      return 1;
    }
    const gateStatus = await resolveSonarBadgeStatus(config, run);
    const res = writeMorningReports({
      store,
      runId: run.runId,
      runsDir: config.runsDir,
      sonarQualityGate: gateStatus,
    });
    stdout(`Generated ${res.htmlPath} and ${res.markdownPath}`);
    return 0;
  } finally {
    store.close();
  }
}

async function handleDemoCrash(
  config: VigilConfig,
  deps: CliRuntimeDeps,
  stdout: (line: string) => void,
): Promise<number> {
  const currentEntry = fileURLToPath(import.meta.url);
  const childArgs = [
    ...(currentEntry.endsWith(".ts") ? ["--import", "tsx"] : []),
    currentEntry,
    "run",
    "--target",
    config.targetRepo,
    "--runs-dir",
    config.runsDir,
    "--max-items",
    "2",
    "--cooldown-sec",
    "0",
  ];
  const child = spawn(process.execPath, childArgs, { stdio: "inherit" });

  await new Promise<void>((resolve) => {
    setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 8_000);
    child.once("exit", () => resolve());
  });

  stdout("Simulated SIGKILL sent; resuming interrupted shift...");
  return executeCli(
    ["resume", "--target", config.targetRepo, "--runs-dir", config.runsDir],
    deps,
  );
}

/**
 * Executes a CLI command invocation and returns a POSIX exit code.
 */
export async function executeCli(
  argv: readonly string[],
  deps: CliRuntimeDeps = {},
): Promise<number> {
  const cwd = deps.cwd ?? process.cwd();
  const stdout = deps.stdout ?? ((line: string) => process.stdout.write(`${line}\n`));
  const stderr = deps.stderr ?? ((line: string) => process.stderr.write(`${line}\n`));
  if (!deps.env) {
    loadDotEnvIfPresent(cwd, process.env);
  }
  const env: Record<string, string | undefined> = deps.env
    ? { ...deps.env }
    : { ...process.env };
  loadDotEnvIfPresent(cwd, env);

  try {
    const parsed = parseCliArgs(argv);
    if (parsed.helpRequested) {
      stdout(getHelpText());
      return 0;
    }
    if (parsed.versionRequested) {
      stdout(getCliVersion());
      return 0;
    }

    const config = loadVigilConfig(env, parsed.overrides, cwd);
    if (parsed.command === "run" || parsed.command === "resume") {
      return await handleRunOrResume(config, env, deps, stdout);
    }
    if (parsed.command === "status") {
      return handleStatus(config, stdout);
    }
    if (parsed.command === "report") {
      return await handleReport(config, stdout);
    }
    if (parsed.command === "open") {
      const targetHtml = path.resolve(cwd, parsed.openFilePath ?? path.join(config.runsDir, "morning-edition.html"));
      if (!fs.existsSync(targetHtml)) {
        stderr(`Edition file not found: ${targetHtml}`);
        return 1;
      }
      const openFn = deps.openFileFn ?? openFileInDefaultBrowser;
      await openFn(targetHtml);
      stdout(`Opened ${targetHtml}`);
      return 0;
    }
    return await handleDemoCrash(config, deps, stdout);
  } catch (error) {
    stderr(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

function isDirectCliExecution(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  const resolvedEntry = fs.existsSync(entry) ? fs.realpathSync(entry) : path.resolve(entry);
  const currentFile = fileURLToPath(import.meta.url);
  if (process.platform === "win32") {
    return resolvedEntry.toLowerCase() === currentFile.toLowerCase();
  }
  return resolvedEntry === currentFile;
}

if (isDirectCliExecution()) {
  const exitCode = await executeCli(process.argv.slice(2));
  process.exitCode = exitCode;
}
