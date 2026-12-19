import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import type { VigilConfig } from "../config/schema.js";
import type { TirionInvocationResult } from "../integrations/tirion.js";
import type { NightShiftLogger } from "../logging/logger.js";
import type { VigilLessonMemory } from "../state/memory.js";
import type { VigilStateStore, WorkItemRecord } from "../state/store.js";
import {
  commitAndCherryPick,
  getChangedFiles,
  getCommitDiff,
  redactRepoPaths,
  removeWorktree,
} from "../workspace/git.js";
import {
  defaultStrykerRunner,
  verifyMutantKilled,
  type StrykerCommandRunner,
} from "../workspace/stryker.js";

const execFileAsync = promisify(execFile);

const MAX_ATTEMPTS_PER_ITEM = 2;

export interface VerifierCommandRunner {
  runTests(worktreePath: string): Promise<{ readonly ok: boolean; readonly output: string }>;
  runTypecheck(worktreePath: string): Promise<{ readonly ok: boolean; readonly output: string }>;
}

export interface VerifierDependencies {
  readonly store: VigilStateStore;
  readonly memory: VigilLessonMemory;
  readonly logger: NightShiftLogger;
  readonly strykerRunner?: StrykerCommandRunner;
  readonly commandRunner?: VerifierCommandRunner;
}

export interface VerifyOutcome {
  readonly status: "killed" | "bug_suspected" | "retry_queued" | "escalated";
  readonly commitSha?: string;
  readonly failureReason?: string;
}

function resolvePackageBin(
  startDir: string,
  pkgParts: readonly string[],
  fallbackRelBin: string,
): string | undefined {
  let cursor = path.resolve(startDir);
  for (;;) {
    const pkgJson = path.join(cursor, "node_modules", ...pkgParts, "package.json");
    if (fs.existsSync(pkgJson)) {
      const parsed = JSON.parse(fs.readFileSync(pkgJson, "utf8")) as {
        bin?: string | Record<string, string>;
      };
      const firstBin =
        typeof parsed.bin === "string"
          ? parsed.bin
          : parsed.bin
            ? Object.values(parsed.bin)[0]
            : undefined;
      return path.resolve(path.dirname(pkgJson), firstBin ?? fallbackRelBin);
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return undefined;
    }
    cursor = parent;
  }
}

export const defaultVerifierCommandRunner: VerifierCommandRunner = {
  async runTests(worktreePath: string) {
    const vitestBin = resolvePackageBin(worktreePath, ["vitest"], "vitest.mjs");
    if (!vitestBin) {
      return { ok: false, output: "Vitest binary not found in node_modules" };
    }
    try {
      const res = await execFileAsync(process.execPath, [vitestBin, "run"], {
        cwd: worktreePath,
        timeout: 120_000,
        maxBuffer: 10 * 1024 * 1024,
      });
      return { ok: true, output: res.stdout };
    } catch (error) {
      const err = error as { stdout?: string; stderr?: string; message?: string };
      return {
        ok: false,
        output: `${err.stdout ?? ""}\n${err.stderr ?? ""}\n${err.message ?? ""}`.trim(),
      };
    }
  },

  async runTypecheck(worktreePath: string) {
    if (!fs.existsSync(path.join(worktreePath, "tsconfig.json"))) {
      return { ok: true, output: "No tsconfig.json present" };
    }
    const tscBin = resolvePackageBin(worktreePath, ["typescript"], "bin/tsc");
    if (!tscBin) {
      return { ok: true, output: "TypeScript binary not found; skipped" };
    }
    try {
      const res = await execFileAsync(process.execPath, [tscBin, "--noEmit"], {
        cwd: worktreePath,
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024,
      });
      return { ok: true, output: res.stdout };
    } catch (error) {
      const err = error as { stdout?: string; stderr?: string; message?: string };
      return {
        ok: false,
        output: `${err.stdout ?? ""}\n${err.stderr ?? ""}\n${err.message ?? ""}`.trim(),
      };
    }
  },
};

function matchesSimpleGlob(relPath: string, glob: string): boolean {
  const normPath = relPath.replaceAll("\\", "/");
  const normGlob = glob.replaceAll("\\", "/");

  if (normGlob.startsWith("**/")) {
    const suffix = normGlob.slice(3);
    if (suffix.startsWith("*")) {
      return normPath.endsWith(suffix.slice(1));
    }
    return normPath === suffix || normPath.endsWith(`/${suffix}`);
  }
  if (normGlob.endsWith("/**")) {
    const prefix = normGlob.slice(0, -3);
    return normPath.startsWith(`${prefix}/`) || normPath.includes(`/${prefix}/`);
  }
  if (normGlob.startsWith("*")) {
    return normPath.endsWith(normGlob.slice(1));
  }
  return normPath === normGlob;
}

export function isAllowedTestFile(
  relPath: string,
  testGlobs: readonly string[],
): boolean {
  return testGlobs.some((glob) => matchesSimpleGlob(relPath, glob));
}

function extractSuspectedBugNote(finalText: string): string | undefined {
  for (const rawLine of finalText.split(/\r?\n/)) {
    const idx = rawLine.indexOf("SUSPECTED_BUG:");
    if (idx >= 0) {
      return rawLine.slice(idx + "SUSPECTED_BUG:".length).trim() || "Suspected bug in src/";
    }
  }
  return undefined;
}

function tailLines(text: string, repoPath: string, maxChars = 600): string {
  const sanitized = redactRepoPaths(text, repoPath).trim();
  if (sanitized.length <= maxChars) {
    return sanitized;
  }
  return sanitized.slice(-maxChars);
}

function verifyFuzzRegressionContent(
  worktreePath: string,
  changedFiles: readonly string[],
  item: WorkItemRecord,
): boolean {
  for (const relFile of changedFiles) {
    const absPath = path.join(worktreePath, relFile);
    if (!fs.existsSync(absPath)) {
      continue;
    }
    const content = fs.readFileSync(absPath, "utf8");
    if (content.includes(item.mutatorName)) {
      return true;
    }
  }
  return false;
}

async function failAndRecord(params: {
  readonly runId: string;
  readonly item: WorkItemRecord;
  readonly attemptNumber: number;
  readonly provider?: string;
  readonly model?: string;
  readonly tirionResult: TirionInvocationResult;
  readonly diffGuardPassed: boolean;
  readonly suitePassed: boolean;
  readonly strykerKilled: boolean;
  readonly failureReason: string;
  readonly deps: VerifierDependencies;
}): Promise<VerifyOutcome> {
  const { runId, item, attemptNumber, tirionResult, failureReason, deps } = params;

  deps.store.recordAttempt({
    runId,
    itemId: item.itemId,
    attemptNumber,
    provider: params.provider,
    model: params.model,
    tirionSessionId: tirionResult.sessionId ?? undefined,
    tirionOutcome: tirionResult.outcome,
    tokensIn: tirionResult.tokensIn,
    tokensOut: tirionResult.tokensOut,
    tokensTrimmed: tirionResult.tokensTrimmed,
    diffGuardPassed: params.diffGuardPassed,
    suitePassed: params.suitePassed,
    strykerKilled: params.strykerKilled,
    sonarPassed: false,
    sonarStatus: "not_run",
    failureReason,
    durationMs: tirionResult.durationMs,
  });

  await deps.memory.recordFailureLesson({
    runId,
    itemId: item.itemId,
    filePath: item.filePath,
    mutatorName: item.mutatorName,
    attemptNumber,
    reason: failureReason,
  });

  if (attemptNumber >= MAX_ATTEMPTS_PER_ITEM) {
    const priorReasons = deps.store
      .listAttempts(runId, item.itemId)
      .map((a) => `Attempt #${a.attemptNumber}: ${a.failureReason ?? "failed"}`)
      .join(" | ");
    deps.store.updateWorkItem(runId, item.itemId, {
      status: "escalated",
      worktreePath: null,
      escalationReason: priorReasons,
    });
    deps.logger.log({
      runId,
      agent: "verifier",
      event: "item_escalated",
      itemId: item.itemId,
      message: `${item.itemId} escalated after ${attemptNumber} attempts: ${failureReason}`,
    });
    return { status: "escalated", failureReason };
  }

  deps.store.updateWorkItem(runId, item.itemId, {
    status: "queued",
    worktreePath: null,
  });
  deps.logger.log({
    runId,
    agent: "verifier",
    event: "item_retry_queued",
    itemId: item.itemId,
    message: `${item.itemId} failed attempt #${attemptNumber} (${failureReason}); queued for retry`,
  });
  return { status: "retry_queued", failureReason };
}

/**
 * Enforces the 4-Gate Deterministic Verifier on an isolated worktree:
 * 1) Diff Guard (test files only, or SUSPECTED_BUG quarantine)
 * 2) Vitest full suite green
 * 3) Scoped Stryker kill proof (or fuzz regression check)
 * 4) TypeScript static check
 */
export async function verifyAndCommitWorkItem(params: {
  readonly runId: string;
  readonly item: WorkItemRecord;
  readonly shiftBranch: string;
  readonly worktreePath: string;
  readonly attemptNumber: number;
  readonly tirionResult: TirionInvocationResult;
  readonly provider?: string;
  readonly model?: string;
  readonly config: Pick<VigilConfig, "targetRepo" | "testGlobs">;
  readonly deps: VerifierDependencies;
}): Promise<VerifyOutcome> {
  const { runId, item, worktreePath, attemptNumber, tirionResult, config, deps } = params;
  const cmdRunner = deps.commandRunner ?? defaultVerifierCommandRunner;
  const strykerRunner = deps.strykerRunner ?? defaultStrykerRunner;

  deps.store.updateWorkItem(runId, item.itemId, { status: "verifying" });

  try {
    // Gate 1: Diff Guard
    const changedFiles = await getChangedFiles(worktreePath);
    const suspectedBug = extractSuspectedBugNote(tirionResult.finalText);
    if (suspectedBug && changedFiles.length === 0) {
      deps.store.recordAttempt({
        runId,
        itemId: item.itemId,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionSessionId: tirionResult.sessionId ?? undefined,
        tirionOutcome: tirionResult.outcome,
        tokensIn: tirionResult.tokensIn,
        tokensOut: tirionResult.tokensOut,
        tokensTrimmed: tirionResult.tokensTrimmed,
        diffGuardPassed: true,
        suitePassed: false,
        strykerKilled: false,
        sonarPassed: false,
        sonarStatus: "not_run",
        failureReason: `Suspected production bug: ${suspectedBug}`,
        durationMs: tirionResult.durationMs,
      });
      deps.store.updateWorkItem(runId, item.itemId, {
        status: "bug_suspected",
        worktreePath: null,
        escalationReason: suspectedBug,
      });
      deps.logger.log({
        runId,
        agent: "verifier",
        event: "bug_suspected",
        itemId: item.itemId,
        message: `${item.itemId} quarantined as suspected src/ bug: ${suspectedBug}`,
      });
      return { status: "bug_suspected", failureReason: suspectedBug };
    }

    if (changedFiles.length === 0) {
      return await failAndRecord({
        runId,
        item,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionResult,
        diffGuardPassed: false,
        suitePassed: false,
        strykerKilled: false,
        failureReason: tirionResult.error
          ? `Tirion produced no file changes (${tirionResult.error})`
          : "No test files modified or created",
        deps,
      });
    }

    const forbidden = changedFiles.find((file) => !isAllowedTestFile(file, config.testGlobs));
    if (forbidden) {
      return await failAndRecord({
        runId,
        item,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionResult,
        diffGuardPassed: false,
        suitePassed: false,
        strykerKilled: false,
        failureReason: `Diff guard violation: modified non-test file ${forbidden}`,
        deps,
      });
    }

    // Gate 2: Full test suite green
    const suiteRes = await cmdRunner.runTests(worktreePath);
    if (!suiteRes.ok) {
      return await failAndRecord({
        runId,
        item,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionResult,
        diffGuardPassed: true,
        suitePassed: false,
        strykerKilled: false,
        failureReason: `Vitest suite failed: ${tailLines(suiteRes.output, config.targetRepo)}`,
        deps,
      });
    }

    // Gate 3: Scoped kill proof / fuzz regression check
    if (item.kind === "mutant") {
      const killRes = await verifyMutantKilled(
        worktreePath,
        {
          filePath: item.filePath,
          mutatorName: item.mutatorName,
          startLine: item.startLine,
          startCol: item.startCol,
          endLine: item.endLine,
          replacementCode: item.replacementCode,
        },
        strykerRunner,
      );
      if (!killRes.killed) {
        return await failAndRecord({
          runId,
          item,
          attemptNumber,
          provider: params.provider,
          model: params.model,
          tirionResult,
          diffGuardPassed: true,
          suitePassed: true,
          strykerKilled: false,
          failureReason: `Mutant still ${killRes.status} after new test`,
          deps,
        });
      }
    } else if (!verifyFuzzRegressionContent(worktreePath, changedFiles, item)) {
      return await failAndRecord({
        runId,
        item,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionResult,
        diffGuardPassed: true,
        suitePassed: true,
        strykerKilled: false,
        failureReason: `Fuzz regression test did not reference ${item.mutatorName}`,
        deps,
      });
    }

    // Gate 4: TypeScript static check
    const tscRes = await cmdRunner.runTypecheck(worktreePath);
    if (!tscRes.ok) {
      return await failAndRecord({
        runId,
        item,
        attemptNumber,
        provider: params.provider,
        model: params.model,
        tirionResult,
        diffGuardPassed: true,
        suitePassed: true,
        strykerKilled: true,
        failureReason: `TypeScript check failed: ${tailLines(tscRes.output, config.targetRepo)}`,
        deps,
      });
    }

    // Commit and cherry-pick onto shift branch
    const commitMessage = `test(vigil): cover ${item.mutatorName} in ${item.filePath}:${item.startLine} [vigil:${item.itemId}]`;
    const { shiftCommitSha } = await commitAndCherryPick(
      config.targetRepo,
      worktreePath,
      params.shiftBranch,
      changedFiles,
      commitMessage,
    );
    const testDiffSnippet = await getCommitDiff(config.targetRepo, shiftCommitSha);

    deps.store.recordAttempt({
      runId,
      itemId: item.itemId,
      attemptNumber,
      provider: params.provider,
      model: params.model,
      tirionSessionId: tirionResult.sessionId ?? undefined,
      tirionOutcome: tirionResult.outcome,
      tokensIn: tirionResult.tokensIn,
      tokensOut: tirionResult.tokensOut,
      tokensTrimmed: tirionResult.tokensTrimmed,
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: true,
      sonarPassed: false,
      sonarStatus: "pending_gate",
      durationMs: tirionResult.durationMs,
    });

    deps.store.updateWorkItem(runId, item.itemId, {
      status: "killed",
      worktreePath: null,
      finalCommitSha: shiftCommitSha,
      testDiffSnippet,
    });

    deps.logger.log({
      runId,
      agent: "verifier",
      event: item.kind === "fuzz_crash" ? "fuzz_covered" : "mutant_killed",
      itemId: item.itemId,
      commitSha: shiftCommitSha,
      message: `${item.itemId} verified and merged to ${params.shiftBranch} (${shiftCommitSha.slice(0, 7)})`,
    });

    return { status: "killed", commitSha: shiftCommitSha };
  } finally {
    await removeWorktree(config.targetRepo, worktreePath);
  }
}
