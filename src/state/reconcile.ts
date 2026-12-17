import fs from "node:fs";
import path from "node:path";
import type { NightShiftLogger } from "../logging/logger.js";
import {
  ACTIVE_STATUSES,
  TERMINAL_STATUSES,
  type ShiftRunRecord,
  type VigilStateStore,
  type WorkItemRecord,
} from "../state/store.js";
import {
  findCommitByMarker,
  getCommitDiff,
  pruneWorktrees,
  removeWorktree,
} from "../workspace/git.js";

export interface ReconcileResult {
  readonly recovered: boolean;
  readonly run?: ShiftRunRecord;
  readonly interruptedItemId: string | null;
  readonly interruptedStage: string | null;
  readonly completedBeforeCrash: number;
  readonly requeuedCount: number;
  readonly finalizedFromGitCount: number;
  readonly cleanedWorktree: string | null;
  readonly recoveryDurationMs: number;
}

const MAX_ATTEMPTS_PER_ITEM = 2;

function listOrphanShiftMergeDirs(worktreesRoot: string): string[] {
  if (!fs.existsSync(worktreesRoot)) {
    return [];
  }
  return fs
    .readdirSync(worktreesRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(".shift-merge-"))
    .map((entry) => path.join(worktreesRoot, entry.name));
}

async function reconcileActiveItem(
  run: ShiftRunRecord,
  item: WorkItemRecord,
  store: VigilStateStore,
): Promise<{
  readonly cleanedWorktree: string | null;
  readonly finalizedFromGit: boolean;
  readonly requeued: boolean;
}> {
  let cleanedWorktree: string | null = null;
  if (item.worktreePath) {
    await removeWorktree(run.targetRepo, item.worktreePath);
    cleanedWorktree = item.worktreePath;
  }

  const existingSha = await findCommitByMarker(
    run.targetRepo,
    run.shiftBranch,
    `[vigil:${item.itemId}]`,
  );
  if (existingSha) {
    const diffSnippet = await getCommitDiff(run.targetRepo, existingSha);
    store.updateWorkItem(run.runId, item.itemId, {
      status: "killed",
      worktreePath: null,
      finalCommitSha: existingSha,
      testDiffSnippet: diffSnippet,
    });
    return { cleanedWorktree, finalizedFromGit: true, requeued: false };
  }

  const attemptRows = store.listAttempts(run.runId, item.itemId).length;
  const effectiveAttempts = Math.max(item.attempts, attemptRows);
  if (effectiveAttempts >= MAX_ATTEMPTS_PER_ITEM) {
    store.updateWorkItem(run.runId, item.itemId, {
      status: "escalated",
      attempts: effectiveAttempts,
      worktreePath: null,
      escalationReason: `Interrupted during ${item.status} after reaching max attempts (${effectiveAttempts})`,
    });
    return { cleanedWorktree, finalizedFromGit: false, requeued: false };
  }

  store.updateWorkItem(run.runId, item.itemId, {
    status: "queued",
    attempts: effectiveAttempts,
    worktreePath: null,
  });
  return { cleanedWorktree, finalizedFromGit: false, requeued: true };
}

/**
 * Boot-time crash reconciliation for pull-the-plug (SIGKILL) recovery.
 * Cleans orphaned worktrees and re-queues only interrupted active items with 0 repeated terminal work.
 */
export async function reconcileInterruptedRun(
  targetRepo: string,
  stateDir: string,
  store: VigilStateStore,
  logger: NightShiftLogger,
  explicitRunId?: string,
): Promise<ReconcileResult> {
  const running = store.findRunningRun(targetRepo, explicitRunId);
  if (!running) {
    return {
      recovered: false,
      interruptedItemId: null,
      interruptedStage: null,
      completedBeforeCrash: 0,
      requeuedCount: 0,
      finalizedFromGitCount: 0,
      cleanedWorktree: null,
      recoveryDurationMs: 0,
    };
  }

  const t0 = Date.now();
  const allItems = store.listWorkItems(running.runId);
  const completedBeforeCrash = allItems.filter((item) =>
    TERMINAL_STATUSES.has(item.status),
  ).length;
  const activeItems = allItems.filter((item) => ACTIVE_STATUSES.has(item.status));

  const primaryInterrupted = activeItems[0];
  const interruptedItemId = primaryInterrupted?.itemId ?? null;
  const interruptedStage = primaryInterrupted?.status ?? null;

  logger.log({
    runId: running.runId,
    agent: "system",
    event: "interrupted_run_detected",
    ...(interruptedItemId ? { itemId: interruptedItemId } : {}),
    message: `interrupted run detected (run_id=${running.runId}, interrupted at item ${interruptedItemId ?? "none"} stage=${interruptedStage ?? "boot"})`,
  });

  let cleanedWorktree: string | null = null;
  let requeuedCount = 0;
  let finalizedFromGitCount = 0;

  for (const item of activeItems) {
    const outcome = await reconcileActiveItem(running, item, store);
    if (outcome.cleanedWorktree) {
      cleanedWorktree = outcome.cleanedWorktree;
    }
    if (outcome.finalizedFromGit) {
      finalizedFromGitCount += 1;
    }
    if (outcome.requeued) {
      requeuedCount += 1;
    }
  }

  const worktreesRoot = path.join(stateDir, "worktrees");
  for (const mergeDir of listOrphanShiftMergeDirs(worktreesRoot)) {
    await removeWorktree(running.targetRepo, mergeDir);
  }
  await pruneWorktrees(running.targetRepo);

  const recoveryDurationMs = Math.max(1, Date.now() - t0);
  store.recordCrashEvent({
    runId: running.runId,
    interruptedItemId,
    interruptedStage,
    orphanedWorktreeCleaned: cleanedWorktree,
    completedBeforeCrash,
    recoveryDurationMs,
  });

  logger.log({
    runId: running.runId,
    agent: "recovery",
    event: "crash_reconciled",
    ...(interruptedItemId ? { itemId: interruptedItemId } : {}),
    durationMs: recoveryDurationMs,
    message: `pruned orphaned worktree ${cleanedWorktree ?? "none"}; skipping ${completedBeforeCrash} completed items (0 repeated work)`,
    details: {
      completedBeforeCrash,
      requeuedCount,
      finalizedFromGitCount,
      cleanedWorktree,
    },
  });

  return {
    recovered: true,
    run: running,
    interruptedItemId,
    interruptedStage,
    completedBeforeCrash,
    requeuedCount,
    finalizedFromGitCount,
    cleanedWorktree,
    recoveryDurationMs,
  };
}
