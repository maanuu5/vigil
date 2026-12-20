import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import {
  CommandSubagentRunner,
  LocalSandbox,
  createShellSubagentProfile,
  type SubagentRunResult,
} from "@future-agi/omega-core";
import { z } from "zod";
import { buildSandboxEnv, type ProviderSlot } from "../config/providers.js";

const execFileAsync = promisify(execFile);

const TirionUsageNumbersSchema = z.object({
  input_tokens: z.number().nullable().optional(),
  output_tokens: z.number().nullable().optional(),
  cached_input_tokens: z.number().nullable().optional(),
  trimmed_tokens: z.number().nullable().optional(),
  estimated_usd_micros: z.number().nullable().optional(),
  cost_usd: z.number().nullable().optional(),
});

const TirionResultJsonSchema = z.object({
  schema_version: z.number().optional(),
  session_id: z.string().optional(),
  outcome: z
    .union([z.string(), z.object({ status: z.string() })])
    .optional(),
  exit_code: z.number().optional(),
  exit_classification: z.string().optional(),
  final_text: z.string().nullable().optional(),
  error: z.string().nullable().optional(),
  usage: z
    .object({
      input_tokens: z.number().nullable().optional(),
      output_tokens: z.number().nullable().optional(),
      trimmed_tokens: z.number().nullable().optional(),
      cost_usd: z.number().nullable().optional(),
      session: TirionUsageNumbersSchema.optional(),
      turn: TirionUsageNumbersSchema.optional(),
    })
    .optional(),
});

export interface TirionInvocationInput {
  readonly worktreePath: string;
  readonly taskPromptRelativePath: string;
  readonly tirionBin: string;
  readonly timeoutSec: number;
  readonly tirionSettingsPath?: string;
  readonly model?: string;
  readonly providerProfile?: string;
  readonly providerPool: readonly ProviderSlot[];
  readonly hostEnv: Record<string, string | undefined>;
  readonly commandOverride?: string;
  readonly argsOverride?: readonly string[];
}

export interface TirionInvocationResult {
  readonly ok: boolean;
  readonly outcome: string;
  readonly sessionId: string | null;
  readonly finalText: string;
  readonly error: string | null;
  readonly tokensIn: number;
  readonly tokensOut: number;
  readonly tokensTrimmed: number;
  readonly costUsd: number;
  readonly durationMs: number;
  readonly timedOut: boolean;
  readonly exitCode: number;
}

/**
 * Resolves the Tirion executable path, checking standard per-user install locations
 * across Windows, macOS, and Linux when bare "tirion" is requested.
 */
export function resolveTirionBin(
  configuredBin: string,
  env: Record<string, string | undefined> = process.env,
): string {
  if (configuredBin !== "tirion") {
    return configuredBin;
  }
  if (process.platform === "win32") {
    const localAppData = env.LOCALAPPDATA;
    if (localAppData) {
      const candidate = path.join(localAppData, "Programs", "tirion", "tirion.exe");
      if (fs.existsSync(candidate)) {
        return candidate;
      }
    }
    return configuredBin;
  }
  const home = env.HOME;
  const candidates = [
    ...(home ? [path.join(home, ".local", "bin", "tirion")] : []),
    "/opt/homebrew/bin/tirion",
    "/usr/local/bin/tirion",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return configuredBin;
}

function extractOutcomeString(
  outcome: string | { readonly status: string } | undefined,
  exitCode: number,
): string {
  if (typeof outcome === "string") {
    return outcome;
  }
  if (outcome && typeof outcome.status === "string") {
    return outcome.status;
  }
  return exitCode === 0 ? "completed" : "failed";
}

function extractJsonLine(stdout: string): unknown | undefined {
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith("{") && line.endsWith("}"));

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    try {
      return JSON.parse(lines[i]!) as unknown;
    } catch {
      // Ignore non-JSON brace lines and keep scanning upward.
    }
  }
  return undefined;
}

/**
 * Parses Tirion's --format result-json stdout into normalized telemetry and outcome fields.
 */
export function parseTirionResultJson(
  stdout: string,
  fallbackExitCode: number,
  stderr = "",
): Omit<TirionInvocationResult, "durationMs" | "timedOut" | "exitCode"> {
  const rawObj = extractJsonLine(stdout);
  if (!rawObj) {
    const fallbackText = stdout.trim() || stderr.trim();
    return {
      ok: fallbackExitCode === 0,
      outcome: fallbackExitCode === 0 ? "completed" : "failed",
      sessionId: null,
      finalText: fallbackText,
      error: fallbackExitCode === 0 ? null : fallbackText || "Tirion exited without result-json",
      tokensIn: 0,
      tokensOut: 0,
      tokensTrimmed: 0,
      costUsd: 0,
    };
  }

  const parsed = TirionResultJsonSchema.parse(rawObj);
  const effectiveExit = parsed.exit_code ?? fallbackExitCode;
  const outcome = extractOutcomeString(parsed.outcome, effectiveExit);
  const usageSession = parsed.usage?.session ?? parsed.usage?.turn;
  const tokensIn = usageSession?.input_tokens ?? parsed.usage?.input_tokens ?? 0;
  const tokensOut = usageSession?.output_tokens ?? parsed.usage?.output_tokens ?? 0;
  const tokensTrimmed =
    usageSession?.trimmed_tokens ??
    parsed.usage?.trimmed_tokens ??
    usageSession?.cached_input_tokens ??
    0;
  const costUsd =
    usageSession?.cost_usd ??
    parsed.usage?.cost_usd ??
    (typeof usageSession?.estimated_usd_micros === "number"
      ? usageSession.estimated_usd_micros / 1_000_000
      : 0);

  const ok = effectiveExit === 0 && outcome !== "failed" && !parsed.error;
  return {
    ok,
    outcome,
    sessionId: parsed.session_id ?? null,
    finalText: parsed.final_text ?? "",
    error: parsed.error ?? (ok ? null : `Tirion outcome=${outcome}`),
    tokensIn,
    tokensOut,
    tokensTrimmed,
    costUsd,
  };
}

/**
 * Checks tirion --version and tirion doctor --json availability.
 */
export async function verifyTirionHealth(
  configuredBin: string,
  env: Record<string, string | undefined> = process.env,
  execFn: (
    file: string,
    args: readonly string[],
    options: { timeout: number; maxBuffer: number },
  ) => Promise<{ stdout: string; stderr: string }> = execFileAsync,
): Promise<{ readonly ok: boolean; readonly version: string; readonly detail: string }> {
  const bin = resolveTirionBin(configuredBin, env);
  const versionRes = await execFn(bin, ["--version"], {
    timeout: 15_000,
    maxBuffer: 1024 * 1024,
  });
  const doctorRes = await execFn(bin, ["doctor", "--json"], {
    timeout: 30_000,
    maxBuffer: 4 * 1024 * 1024,
  });
  const doctorJson = JSON.parse(doctorRes.stdout) as {
    data?: { ok?: boolean; failures?: number; warnings?: number };
  };
  const ok = doctorJson.data?.ok === true;
  return {
    ok,
    version: versionRes.stdout.trim(),
    detail: `failures=${doctorJson.data?.failures ?? 0}, warnings=${doctorJson.data?.warnings ?? 0}`,
  };
}

export function buildTirionArgs(input: TirionInvocationInput): string[] {
  if (input.argsOverride) {
    return [...input.argsOverride];
  }
  const args = [
    "--prompt",
    `@${input.taskPromptRelativePath}`,
    "--format",
    "result-json",
    "--prompt-permission-mode",
    "fail-on-ask",
    "--access",
    "workspace",
    "--in-process",
    "--timeout",
    String(input.timeoutSec),
  ];
  if (input.providerProfile) {
    args.push("--build-provider-profile", input.providerProfile);
  }
  if (input.model) {
    args.push("--build-base-model", input.model);
  }
  return args;
}

/**
 * Executes headless Tirion inside an Omega LocalSandbox(inheritEnv: false)
 * using CommandSubagentRunner + createShellSubagentProfile (Cookbook Recipe 52).
 */
export async function runHeadlessTirion(
  input: TirionInvocationInput,
): Promise<TirionInvocationResult> {
  const resolvedCommand =
    input.commandOverride ?? resolveTirionBin(input.tirionBin, input.hostEnv);
  const args = buildTirionArgs(input);
  const safeEnv = buildSandboxEnv(input.hostEnv, input.providerPool, {
    tirionSettingsPath: input.tirionSettingsPath,
  });
  const timeoutMs = input.timeoutSec * 1000;

  const sandbox = new LocalSandbox({
    mode: "local",
    root: input.worktreePath,
    inheritEnv: false,
    env: safeEnv,
    timeoutMs,
  });

  const profile = createShellSubagentProfile({
    id: "vigil-tirion-author",
    name: "Vigil Tirion Test Author",
    runtime: "code-agent",
    command: resolvedCommand,
    args,
    cwd: input.worktreePath,
    env: safeEnv,
    timeoutMs,
  });

  const runner = new CommandSubagentRunner({
    defaultTimeoutMs: timeoutMs,
    previewChars: 2000,
  });

  try {
    const runResult: SubagentRunResult = await runner.run({
      task: `Author targeted test in ${input.worktreePath} via ${input.taskPromptRelativePath}`,
      profile,
      sandbox,
      cwd: input.worktreePath,
      env: safeEnv,
      timeoutMs,
    });

    if (runResult.timedOut) {
      return {
        ok: false,
        outcome: "timed_out",
        sessionId: null,
        finalText: runResult.stdout,
        error: `Tirion timed out after ${input.timeoutSec}s`,
        tokensIn: 0,
        tokensOut: 0,
        tokensTrimmed: 0,
        costUsd: 0,
        durationMs: runResult.durationMs,
        timedOut: true,
        exitCode: runResult.exitCode,
      };
    }

    const parsed = parseTirionResultJson(
      runResult.stdout,
      runResult.exitCode,
      runResult.stderr,
    );
    return {
      ...parsed,
      durationMs: runResult.durationMs,
      timedOut: false,
      exitCode: runResult.exitCode,
    };
  } finally {
    await sandbox.dispose();
  }
}
