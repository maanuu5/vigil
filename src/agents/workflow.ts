import fs from "node:fs";
import path from "node:path";
import {
  defineWorkflow,
  inputStep,
  outputStep,
  toolStep,
  workflowEdge,
  type AgentWorkflowStreamEvent,
} from "@future-agi/omega-core";
import { createOmega, tool } from "@future-agi/omega-sdk";
import type { ProviderSlot } from "../config/providers.js";
import type { VigilConfig } from "../config/schema.js";
import type { SonarQubeClient } from "../integrations/sonarqube.js";
import type { NightShiftLogger } from "../logging/logger.js";
import { isRateLimitError, type RateLimiter } from "../pacing/rate-limiter.js";
import { reconcileInterruptedRun } from "../state/reconcile.js";
import type { VigilLessonMemory } from "../state/memory.js";
import type { VigilStateStore, WorkItemRecord } from "../state/store.js";
import {
  ensureShiftBranch,
  getCurrentBranch,
  redactRepoPaths,
} from "../workspace/git.js";
import type { StrykerCommandRunner } from "../workspace/stryker.js";
import { runTestAuthor, type AuthorResult, type TirionExecutor } from "./author.js";
import { runScanner, type FuzzCrashCollector } from "./scanner.js";
import {
  triageWorkItem,
  type TriageDependencies,
  type TriageResult,
} from "./triage.js";
import {
  verifyAndCommitWorkItem,
  type VerifierCommandRunner,
  type VerifyOutcome,
} from "./verifier.js";

export interface ShiftWorkflowDeps {
  readonly store: VigilStateStore;
  readonly memory: VigilLessonMemory;
  readonly logger: NightShiftLogger;
  readonly rateLimiter: RateLimiter;
  readonly sonarClient: SonarQubeClient;
  readonly triageProviders: readonly ProviderSlot[];
  readonly workerProviders: readonly ProviderSlot[];
  readonly hostEnv: Record<string, string | undefined>;
  readonly strykerRunner?: StrykerCommandRunner;
  readonly tirionRunner?: TirionExecutor;
  readonly verifierCommands?: VerifierCommandRunner;
  readonly collectFuzzCrashes?: FuzzCrashCollector;
  readonly buildTriageProvider?: TriageDependencies["buildProvider"];
  readonly tirionModel?: string;
}

export interface ShiftLoopResult {
  readonly runId: string;
  readonly shiftBranch: string;
  readonly status: "completed" | "budget_stopped";
  readonly processedItems: number;
  readonly stopReason?: string;
}

function writeAtomicCheckpoint(
  checkpointDir: string,
  itemId: string,
  event: AgentWorkflowStreamEvent,
): void {
  fs.mkdirSync(checkpointDir, { recursive: true });
  const targetPath = path.join(checkpointDir, `${itemId}.json`);
  const tempPath = `${targetPath}.tmp`;
  const payload = {
    workflowId: event.workflowId,
    workflowRunId: event.workflowRunId,
    superstep: event.superstep,
    timestamp: event.timestamp,
    checkpoint: event.checkpoint,
  };
  fs.writeFileSync(tempPath, JSON.stringify(payload, null, 2), "utf8");
  fs.renameSync(tempPath, targetPath);
}

function readSourceSnippet(
  targetRepo: string,
  relPath: string,
  startLine: number,
  endLine: number,
): string {
  const absPath = path.join(targetRepo, relPath);
  if (!fs.existsSync(absPath)) {
    return "";
  }
  const lines = fs.readFileSync(absPath, "utf8").split(/\r?\n/);
  const from = Math.max(0, startLine - 10);
  const to = Math.min(lines.length, endLine + 10);
  return lines.slice(from, to).join("\n");
}

/**
 * Executes a single work item through an Omega defineWorkflow graph (triage -> author -> verify)
 * with synchronous atomic superstep checkpoints (Cookbook Recipe 39).
 */
export async function executeItemWorkflow(params: {
  readonly runId: string;
  readonly shiftBranch: string;
  readonly item: WorkItemRecord;
  readonly config: VigilConfig;
  readonly deps: ShiftWorkflowDeps;
}): Promise<{
  readonly triage?: TriageResult;
  readonly author?: AuthorResult;
  readonly verify?: VerifyOutcome;
}> {
  const { runId, shiftBranch, item, config, deps } = params;
  let triageResult: TriageResult | undefined;
  let authorResult: AuthorResult | undefined;
  let verifyOutcome: VerifyOutcome | undefined;

  const triageTool = tool({
    name: "vigil_triage_item",
    description: "Classify surviving mutant or fuzz crash via Omega runJson",
    execute: async () => {
      const snippet = readSourceSnippet(
        config.targetRepo,
        item.filePath,
        item.startLine,
        item.endLine,
      );
      triageResult = await triageWorkItem(runId, item, snippet, {
        store: deps.store,
        logger: deps.logger,
        rateLimiter: deps.rateLimiter,
        triageProviders: deps.triageProviders,
        buildProvider: deps.buildTriageProvider,
      });
      return {
        actionable: triageResult.decision.verdict === "actionable",
        verdict: triageResult.decision.verdict,
        testHint: triageResult.decision.testHint,
      };
    },
  });

  const authorTool = tool({
    name: "vigil_author_test",
    description: "Run headless Tirion in an isolated git worktree",
    execute: async () => {
      const currentItem = deps.store.getWorkItem(runId, item.itemId) ?? item;
      authorResult = await runTestAuthor(
        runId,
        currentItem,
        shiftBranch,
        triageResult?.decision.testHint ?? "",
        config,
        {
          store: deps.store,
          memory: deps.memory,
          logger: deps.logger,
          providerPool: deps.workerProviders,
          hostEnv: deps.hostEnv,
          tirionRunner: deps.tirionRunner,
          tirionModel: deps.tirionModel,
        },
      );
      return {
        worktreePath: authorResult.worktreePath,
        attemptNumber: authorResult.attemptNumber,
        ok: authorResult.tirionResult.ok,
      };
    },
  });

  const verifyTool = tool({
    name: "vigil_verify_patch",
    description: "Enforce 4-gate deterministic verification and cherry-pick",
    execute: async () => {
      if (!authorResult) {
        throw new Error("Author step produced no result");
      }
      const currentItem = deps.store.getWorkItem(runId, item.itemId) ?? item;
      verifyOutcome = await verifyAndCommitWorkItem({
        runId,
        item: currentItem,
        shiftBranch,
        worktreePath: authorResult.worktreePath,
        attemptNumber: authorResult.attemptNumber,
        tirionResult: authorResult.tirionResult,
        provider: deps.rateLimiter.currentProvider()?.id,
        model: deps.tirionModel ?? deps.rateLimiter.currentProvider()?.model,
        config,
        deps: {
          store: deps.store,
          memory: deps.memory,
          logger: deps.logger,
          strykerRunner: deps.strykerRunner,
          commandRunner: deps.verifierCommands,
        },
      });
      return {
        status: verifyOutcome.status,
        commitSha: verifyOutcome.commitSha ?? null,
      };
    },
  });

  const itemWorkflow = defineWorkflow({
    id: `vigil-item-${item.itemId}`,
    name: "Vigil Item Hardening Workflow",
    steps: [
      inputStep("start"),
      toolStep("triage", triageTool, { arguments: {} }),
      toolStep("author", authorTool, { arguments: {} }),
      toolStep("verify", verifyTool, { arguments: {} }),
      outputStep("finish"),
    ],
    edges: [
      workflowEdge("start", "triage"),
      workflowEdge("triage", "author", {
        kind: "branch",
        condition: { path: "output.content.actionable", equals: true },
      }),
      workflowEdge("triage", "finish", { kind: "fallback" }),
      workflowEdge("author", "verify"),
      workflowEdge("verify", "finish"),
    ],
  });

  const checkpointDir = path.join(config.stateDir, "checkpoints", runId);
  const app = createOmega();
  const wfRun = await app.runWorkflow(
    itemWorkflow,
    { itemId: item.itemId },
    {
      workspaceId: runId,
      onEvent: (event) => {
        if (event.kind === "workflow.checkpointed" && event.checkpoint) {
          writeAtomicCheckpoint(checkpointDir, item.itemId, event);
        }
      },
    },
  );

  if (wfRun.status === "failed") {
    const stepErrors = wfRun.steps
      .filter((s) => s.status === "failed" || Boolean(s.error))
      .map((s) => `${s.nodeId}: ${s.error ?? "failed"}`)
      .join("; ");
    throw new Error(
      stepErrors || wfRun.statusReason || `Item workflow failed for ${item.itemId}`,
    );
  }

  return {
    triage: triageResult,
    author: authorResult,
    verify: verifyOutcome,
  };
}

function buildRunId(now: Date = new Date()): string {
  const stamp = now.toISOString().replaceAll(/[:.]/g, "-").slice(0, 19);
  return `vigil-${stamp}`;
}

function persistFinalMutationScore(store: VigilStateStore, runId: string): void {
  const run = store.getRun(runId);
  if (!run) {
    return;
  }
  const summary = store.getRunSummary(runId);
  if (run.totalMutants <= 0) {
    return;
  }
  const effectiveKilled = run.baselineKilled + summary.killedMutants;
  const finalScore = Math.min(100, Math.round((effectiveKilled / run.totalMutants) * 1000) / 10);
  store.updateRunMetrics(runId, { finalScore });
}

function isDailyQuotaMessage(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes("requests per day") ||
    lower.includes("generaterequestsperday") ||
    lower.includes("daily reset")
  );
}

async function handleTransientWorkflowFailure(params: {
  readonly runId: string;
  readonly item: WorkItemRecord;
  readonly error: unknown;
  readonly config: VigilConfig;
  readonly deps: ShiftWorkflowDeps;
}): Promise<{ readonly quotaExhausted: boolean }> {
  const rawMsg = params.error instanceof Error ? params.error.message : String(params.error);
  const msg = redactRepoPaths(rawMsg, params.config.targetRepo);
  const current = params.deps.store.getWorkItem(params.runId, params.item.itemId) ?? params.item;
  const nextStatus = current.attempts >= 2 ? "escalated" : "queued";
  params.deps.store.updateWorkItem(params.runId, params.item.itemId, {
    status: nextStatus,
    worktreePath: null,
    escalationReason: nextStatus === "escalated" ? msg : undefined,
  });
  params.deps.logger.log({
    runId: params.runId,
    agent: "system",
    event: "item_error",
    itemId: params.item.itemId,
    message: `${params.item.itemId} transient workflow error (${nextStatus}): ${msg}`,
  });
  params.deps.rateLimiter.recordTransientError();
  await params.deps.rateLimiter.handleRateLimit();
  return {
    quotaExhausted: isRateLimitError(params.error) && isDailyQuotaMessage(rawMsg),
  };
}

function stopShiftForBudget(params: {
  readonly runId: string;
  readonly shiftBranch: string;
  readonly processedItems: number;
  readonly reason: string;
  readonly store: VigilStateStore;
  readonly logger: NightShiftLogger;
}): ShiftLoopResult {
  persistFinalMutationScore(params.store, params.runId);
  params.store.updateRunStatus(params.runId, "budget_stopped");
  params.logger.log({
    runId: params.runId,
    agent: "system",
    event: "budget_stopped",
    message: `stopping shift: ${params.reason}`,
  });
  return {
    runId: params.runId,
    shiftBranch: params.shiftBranch,
    status: "budget_stopped",
    processedItems: params.processedItems,
    stopReason: params.reason,
  };
}

/**
 * Main overnight shift orchestrator: reconciles any interrupted run, scans baseline,
 * and iterates queued items inside Omega checkpointed workflows within rate/budget caps.
 */
export async function runShiftLoop(
  config: VigilConfig,
  deps: ShiftWorkflowDeps,
): Promise<ShiftLoopResult> {
  const recovery = await reconcileInterruptedRun(
    config.targetRepo,
    config.stateDir,
    deps.store,
    deps.logger,
    config.runId,
  );

  let runId: string;
  let shiftBranch: string;
  if (recovery.recovered && recovery.run) {
    runId = recovery.run.runId;
    shiftBranch = recovery.run.shiftBranch;
  } else {
    runId = config.runId ?? buildRunId();
    const baseBranch = await getCurrentBranch(config.targetRepo);
    shiftBranch = `vigil/${runId}`;
    await ensureShiftBranch(config.targetRepo, baseBranch, shiftBranch);
    deps.store.createRun({
      runId,
      targetRepo: config.targetRepo,
      baseBranch,
      shiftBranch,
      configJson: JSON.stringify(config),
    });
    deps.logger.log({
      runId,
      agent: "system",
      event: "shift_started",
      message: `started shift ${runId} on ${path.basename(config.targetRepo)} (branch=${shiftBranch})`,
    });
  }

  await runScanner(runId, config, {
    store: deps.store,
    logger: deps.logger,
    sonarClient: deps.sonarClient,
    strykerRunner: deps.strykerRunner,
    collectFuzzCrashes: deps.collectFuzzCrashes,
  });

  let processedItems = 0;
  let consecutiveDailyQuotaErrors = 0;
  const maxQuotaErrors = Math.max(3, deps.triageProviders.length * 3);

  for (;;) {
    const budget = deps.rateLimiter.checkBudget();
    if (!budget.allowed) {
      return stopShiftForBudget({
        runId,
        shiftBranch,
        processedItems,
        reason: budget.reason,
        store: deps.store,
        logger: deps.logger,
      });
    }

    const nextItem = deps.store.getNextQueuedItem(runId);
    if (!nextItem) {
      break;
    }

    await deps.rateLimiter.waitCooldown();
    try {
      await executeItemWorkflow({
        runId,
        shiftBranch,
        item: nextItem,
        config,
        deps,
      });
      consecutiveDailyQuotaErrors = 0;
      deps.rateLimiter.recordItemProcessed();
      processedItems += 1;
    } catch (error) {
      const outcome = await handleTransientWorkflowFailure({
        runId,
        item: nextItem,
        error,
        config,
        deps,
      });
      consecutiveDailyQuotaErrors = outcome.quotaExhausted
        ? consecutiveDailyQuotaErrors + 1
        : 0;
      if (consecutiveDailyQuotaErrors >= maxQuotaErrors) {
        return stopShiftForBudget({
          runId,
          shiftBranch,
          processedItems,
          reason: "All configured LLM providers exhausted daily quota",
          store: deps.store,
          logger: deps.logger,
        });
      }
    }
  }

  persistFinalMutationScore(deps.store, runId);
  deps.store.updateRunStatus(runId, "completed");
  deps.logger.log({
    runId,
    agent: "system",
    event: "shift_completed",
    message: `completed shift ${runId} (${processedItems} item executions)`,
  });

  return {
    runId,
    shiftBranch,
    status: "completed",
    processedItems,
  };
}
