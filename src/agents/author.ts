import fs from "node:fs";
import path from "node:path";
import { extractModelName, type ProviderSlot } from "../config/providers.js";
import type { VigilConfig } from "../config/schema.js";
import {
  runHeadlessTirion,
  type TirionInvocationInput,
  type TirionInvocationResult,
} from "../integrations/tirion.js";
import type { NightShiftLogger } from "../logging/logger.js";
import { isFatalModelError, isRateLimitError, type RateLimiter } from "../pacing/rate-limiter.js";
import type { VigilLessonMemory } from "../state/memory.js";
import type { VigilStateStore, WorkItemRecord } from "../state/store.js";
import { createWorktree, removeWorktree } from "../workspace/git.js";

export type TirionExecutor = (
  input: TirionInvocationInput,
) => Promise<TirionInvocationResult>;

export interface AuthorDependencies {
  readonly store: VigilStateStore;
  readonly memory: VigilLessonMemory;
  readonly logger: NightShiftLogger;
  readonly providerPool: readonly ProviderSlot[];
  readonly hostEnv: Record<string, string | undefined>;
  readonly rateLimiter?: RateLimiter;
  readonly tirionRunner?: TirionExecutor;
  readonly tirionModel?: string;
}

export interface AuthorResult {
  readonly attemptNumber: number;
  readonly worktreePath: string;
  readonly tirionResult: TirionInvocationResult;
  readonly providerId?: string;
  readonly modelUsed?: string;
}

const TASK_PROMPT_FILENAME = ".vigil-task.md";

function readSourceWindow(
  worktreePath: string,
  relFilePath: string,
  startLine: number,
  endLine: number,
): string {
  const fullPath = path.join(worktreePath, relFilePath);
  if (!fs.existsSync(fullPath)) {
    return "(source file not found)";
  }
  const lines = fs.readFileSync(fullPath, "utf8").split(/\r?\n/);
  const from = Math.max(0, startLine - 15);
  const to = Math.min(lines.length, endLine + 15);
  return lines
    .slice(from, to)
    .map((line, idx) => `${from + idx + 1}: ${line}`)
    .join("\n");
}

function guessTestFilePath(worktreePath: string, relSourcePath: string): string {
  const baseName = path.basename(relSourcePath, path.extname(relSourcePath));
  const candidates = [
    `tests/${baseName}.test.ts`,
    `tests/${baseName}.spec.ts`,
    `${path.dirname(relSourcePath)}/${baseName}.test.ts`.replaceAll("\\", "/"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(path.join(worktreePath, candidate))) {
      return candidate;
    }
  }
  return `tests/${baseName}.test.ts`;
}

function readExistingTestSnippet(worktreePath: string, relTestPath: string): string {
  const fullPath = path.join(worktreePath, relTestPath);
  if (!fs.existsSync(fullPath)) {
    return `(no existing test file at ${relTestPath}; you may create it)`;
  }
  const content = fs.readFileSync(fullPath, "utf8");
  const lines = content.split(/\r?\n/);
  return lines.slice(0, 120).join("\n");
}

/**
 * Builds the focused Markdown prompt written inside the isolated worktree for headless Tirion.
 */
export function buildAuthorTaskPrompt(params: {
  readonly item: WorkItemRecord;
  readonly sourceWindow: string;
  readonly suggestedTestPath: string;
  readonly existingTestSnippet: string;
  readonly testHint: string;
  readonly priorLessons: readonly string[];
}): string {
  const { item } = params;
  const targetBlock =
    item.kind === "fuzz_crash"
      ? [
          `## Property Fuzz Crash (${item.itemId})`,
          `- **File:** \`${item.filePath}\` (lines ${item.startLine}-${item.endLine})`,
          `- **Exported Function:** \`${item.mutatorName}\``,
          `- **Shrunk Crashing Input:** \`${item.originalCode}\``,
          `- **Error Summary:** ${item.replacementCode}`,
        ].join("\n")
      : [
          `## Surviving Mutant (${item.itemId})`,
          `- **File:** \`${item.filePath}\` (lines ${item.startLine}-${item.endLine})`,
          `- **Mutator:** \`${item.mutatorName}\``,
          `- **Original Code:** \`${item.originalCode}\``,
          `- **Mutated Code:** \`${item.replacementCode}\``,
        ].join("\n");

  const lessonsBlock =
    params.priorLessons.length > 0
      ? [
          "## Previous Failed Attempts (Do Not Repeat)",
          ...params.priorLessons.map((lesson) => `- ${lesson}`),
        ].join("\n")
      : "";

  const rulesBlock = [
    "## Strict Rules",
    "1. Modify or create **test files only** (never modify files under `src/`).",
    item.kind === "fuzz_crash"
      ? "2. Write a minimal Vitest regression test asserting the expected behavior for the shrunk input, OR if `src/` has a genuine unhandled bug you cannot fix without editing `src/`, do NOT edit `src/` and instead output a line starting with `SUSPECTED_BUG:` explaining the root cause."
      : "2. Write the smallest, cleanest Vitest unit test that **passes on the original code** and **fails when the mutation is applied**. If you discover a genuine production bug in `src/` that cannot be covered without modifying `src/`, do NOT edit `src/` and output a line starting with `SUSPECTED_BUG:` explaining why.",
    "3. Follow clean-code conventions (descriptive test names, no duplicated setup, deterministic assertions).",
    `4. Run \`npx vitest run ${params.suggestedTestPath}\` to verify your new test passes before finishing.`,
  ].join("\n");

  return [
    targetBlock,
    `## Triage Hint\n${params.testHint || "Add a targeted boundary/contract assertion."}`,
    lessonsBlock,
    `## Source Context (\`${item.filePath}\`)\n\`\`\`ts\n${params.sourceWindow}\n\`\`\``,
    `## Target Test File (\`${params.suggestedTestPath}\`)\n\`\`\`ts\n${params.existingTestSnippet}\n\`\`\``,
    rulesBlock,
  ]
    .filter((section) => section.length > 0)
    .join("\n\n");
}

function resolveTirionSelection(
  explicitModel: string | undefined,
  providerPool: readonly ProviderSlot[],
  rateLimiter?: RateLimiter,
): { readonly providerId?: string; readonly providerProfile?: string; readonly model?: string } {
  const activeSlot =
    rateLimiter?.currentProvider("general") ??
    providerPool.find((slot) => !slot.triageOnly) ??
    providerPool.find((slot) => slot.vendor === "google");

  if (explicitModel) {
    return { providerId: activeSlot?.id, providerProfile: activeSlot?.vendor, model: explicitModel };
  }
  if (!activeSlot) {
    return {};
  }
  return {
    providerId: activeSlot.id,
    providerProfile: activeSlot.vendor,
    model: extractModelName(activeSlot.model),
  };
}

/**
 * Prepares an isolated git worktree from shiftBranch, recalls prior failure lessons,
 * writes .vigil-task.md, and invokes headless Tirion under Omega's LocalSandbox.
 */
export async function runTestAuthor(
  runId: string,
  item: WorkItemRecord,
  shiftBranch: string,
  testHint: string,
  config: Pick<
    VigilConfig,
    "targetRepo" | "stateDir" | "tirionBin" | "tirionTimeoutSec" | "tirionSettingsPath"
  >,
  deps: AuthorDependencies,
): Promise<AuthorResult> {
  const attemptNumber = item.attempts + 1;
  const worktreeBase = path.join(config.stateDir, "worktrees", item.itemId);
  const worktreePath = await createWorktree(config.targetRepo, worktreeBase, shiftBranch);

  deps.store.updateWorkItem(runId, item.itemId, {
    status: "patching",
    worktreePath,
    attempts: attemptNumber,
  });

  const priorLessons = await deps.memory.recallLessons({
    runId,
    filePath: item.filePath,
    mutatorName: item.mutatorName,
    limit: 3,
  });

  const suggestedTestPath = guessTestFilePath(worktreePath, item.filePath);
  const sourceWindow = readSourceWindow(
    worktreePath,
    item.filePath,
    item.startLine,
    item.endLine,
  );
  const existingTestSnippet = readExistingTestSnippet(worktreePath, suggestedTestPath);

  const taskPrompt = buildAuthorTaskPrompt({
    item,
    sourceWindow,
    suggestedTestPath,
    existingTestSnippet,
    testHint,
    priorLessons,
  });

  const promptFileAbs = path.join(worktreePath, TASK_PROMPT_FILENAME);
  fs.writeFileSync(promptFileAbs, taskPrompt, "utf8");

  deps.logger.log({
    runId,
    agent: "author",
    event: "tirion_start",
    itemId: item.itemId,
    message: `spawning headless tirion in worktree for ${item.itemId} (attempt ${attemptNumber})`,
  });

  const execute = deps.tirionRunner ?? runHeadlessTirion;
  const selection = resolveTirionSelection(
    deps.tirionModel,
    deps.providerPool,
    deps.rateLimiter,
  );
  try {
    const tirionResult = await execute({
      worktreePath,
      taskPromptRelativePath: TASK_PROMPT_FILENAME,
      tirionBin: config.tirionBin,
      timeoutSec: config.tirionTimeoutSec,
      tirionSettingsPath: config.tirionSettingsPath,
      providerProfile: selection.providerProfile,
      model: selection.model,
      providerPool: deps.providerPool,
      hostEnv: deps.hostEnv,
    });

    const failureText = tirionResult.error ?? tirionResult.finalText;
    if (!tirionResult.ok && (isRateLimitError(failureText) || isFatalModelError(failureText))) {
      const rateMsg = failureText || "Tirion 429 rate limit";
      if (deps.rateLimiter) {
        const failover = await deps.rateLimiter.handleRateLimit(rateMsg, selection.providerId);
        deps.logger.log({
          runId,
          agent: "provider",
          event: failover.switched ? "rate_limit_failover" : "rate_limit_wait",
          itemId: item.itemId,
          message: failover.switched
            ? `switched worker ${failover.fromProvider ?? "unknown"} -> ${failover.toProvider ?? "unknown"} (reason: Tirion 429)`
            : `Tirion hit 429 on ${failover.fromProvider ?? "unknown"} (exhausted=${failover.providerExhausted})`,
        });
      }
      deps.store.updateWorkItem(runId, item.itemId, {
        status: "queued",
        attempts: item.attempts,
        worktreePath: null,
      });
      await removeWorktree(config.targetRepo, worktreePath);
      throw new Error(`Tirion rate-limited (${selection.providerId ?? "worker"}): ${rateMsg}`);
    }

    if (tirionResult.ok && selection.providerId) {
      deps.rateLimiter?.recordProviderSuccess(selection.providerId);
    }

    deps.logger.log({
      runId,
      agent: "author",
      event: tirionResult.ok ? "tirion_finished" : "tirion_failed",
      itemId: item.itemId,
      durationMs: tirionResult.durationMs,
      tokens: tirionResult.tokensIn + tirionResult.tokensOut,
      message: `tirion ${tirionResult.outcome} in ${tirionResult.durationMs}ms (tokens=${tirionResult.tokensIn + tirionResult.tokensOut}, trimmed=${tirionResult.tokensTrimmed})`,
    });

    return {
      attemptNumber,
      worktreePath,
      tirionResult,
      providerId: selection.providerId,
      modelUsed: selection.model,
    };
  } finally {
    if (fs.existsSync(promptFileAbs)) {
      fs.rmSync(promptFileAbs, { force: true });
    }
  }
}
