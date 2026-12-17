import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { VigilLessonMemory } from "../src/state/memory.js";
import { VigilStateStore } from "../src/state/store.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-state-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("VigilStateStore", () => {
  it("creates runs, seeds work items idempotently, and enforces terminal immutability", () => {
    const dir = createTempDir();
    const dbPath = path.join(dir, "vigil.sqlite");
    const store = new VigilStateStore(dbPath);

    try {
      const run = store.createRun({
        runId: "run-01",
        targetRepo: "/repo",
        baseBranch: "main",
        shiftBranch: "vigil/run-01",
        configJson: "{}",
      });
      expect(run.status).toBe("running");
      expect(store.findRunningRun("/repo")?.runId).toBe("run-01");
      expect(store.findRunningRun("/other", "run-01")?.runId).toBe("run-01");

      store.updateRunMetrics("run-01", {
        baselineScore: 61.2,
        baselineLineCoverage: 86.4,
        baselineKilled: 30,
        baselineSurvived: 19,
        totalMutants: 49,
        fuzzCrashesFound: 2,
      });

      const inserted = store.seedWorkItems("run-01", [
        {
          itemId: "m-1",
          kind: "mutant",
          filePath: "src/pricing.ts",
          mutatorName: "EqualityOperator",
          startLine: 12,
          endLine: 12,
          startCol: 8,
          endCol: 10,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 70,
          sonarHotspot: true,
        },
        {
          itemId: "f-1",
          kind: "fuzz_crash",
          filePath: "src/cron.ts",
          mutatorName: "parseCron",
          startLine: 1,
          endLine: 20,
          originalCode: '["*/0 * * * *"]',
          replacementCode: "RangeError: step must be > 0",
          priorityScore: 95,
        },
      ]);
      expect(inserted).toBe(2);

      // Re-seeding identical IDs does not duplicate or overwrite.
      const reInserted = store.seedWorkItems("run-01", [
        {
          itemId: "m-1",
          filePath: "src/pricing.ts",
          mutatorName: "EqualityOperator",
          startLine: 12,
          endLine: 12,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 1,
        },
      ]);
      expect(reInserted).toBe(0);

      // Highest priority item comes first.
      const next = store.getNextQueuedItem("run-01");
      expect(next?.itemId).toBe("f-1");
      expect(next?.kind).toBe("fuzz_crash");

      store.updateWorkItem("run-01", "f-1", { status: "triaging" });
      store.updateWorkItem("run-01", "f-1", {
        status: "killed",
        finalCommitSha: "sha-fuzz",
        testDiffSnippet: "+ expect(() => parseCron('*/0 * * * *')).toThrow()",
      });

      // Terminal items cannot be transitioned back to active/queued states.
      expect(() =>
        store.updateWorkItem("run-01", "f-1", { status: "queued" }),
      ).toThrow(/Cannot transition terminal work item/);

      store.updateWorkItem("run-01", "m-1", { status: "patching", attempts: 1 });
      store.recordAttempt({
        runId: "run-01",
        itemId: "m-1",
        attemptNumber: 1,
        provider: "google",
        model: "google:gemini-2.5-flash",
        tirionSessionId: "sess-1",
        tirionOutcome: "failed",
        tokensIn: 1000,
        tokensOut: 300,
        tokensTrimmed: 250,
        diffGuardPassed: false,
        failureReason: "Diff guard violation: modified non-test file src/pricing.ts",
        durationMs: 4200,
      });

      store.updateWorkItem("run-01", "m-1", {
        status: "killed",
        finalCommitSha: "sha-mut",
      });

      store.recordCrashEvent({
        runId: "run-01",
        interruptedItemId: "m-1",
        interruptedStage: "patching",
        orphanedWorktreeCleaned: ".vigil/worktrees/m-1",
        completedBeforeCrash: 1,
        recoveryDurationMs: 185,
      });

      const summary = store.getRunSummary("run-01");
      expect(summary.totalItems).toBe(2);
      expect(summary.killedMutants).toBe(1);
      expect(summary.coveredFuzzCrashes).toBe(1);
      expect(summary.tokensTrimmed).toBe(250);
      expect(summary.diffGuardViolations).toBe(1);
      expect(summary.tirionInvocations).toBe(1);

      expect(store.listAttempts("run-01", "m-1")).toHaveLength(1);
      expect(store.listCrashEvents("run-01")).toHaveLength(1);

      store.updateRunStatus("run-01", "completed");
      expect(store.findRunningRun("/repo")).toBeUndefined();
      expect(store.getRun("run-01")?.status).toBe("completed");
    } finally {
      store.close();
    }
  });
});

describe("VigilLessonMemory", () => {
  it("stores and recalls episodic failure lessons via Omega SqliteMemoryStore", async () => {
    const dir = createTempDir();
    const memoryPath = path.join(dir, "omega-memory.sqlite");
    const memory = await VigilLessonMemory.open(memoryPath);

    try {
      await memory.recordFailureLesson({
        runId: "run-01",
        itemId: "m-12",
        filePath: "src/pricing-engine.ts",
        mutatorName: "EqualityOperator",
        attemptNumber: 1,
        reason: "Assertion passed on mutated >= operator; test boundary value 100 exactly.",
      });

      const lessons = await memory.recallLessons({
        runId: "run-01",
        filePath: "src/pricing-engine.ts",
        mutatorName: "EqualityOperator",
      });

      expect(lessons.length).toBeGreaterThanOrEqual(1);
      expect(lessons[0]).toContain("src/pricing-engine.ts");
      expect(lessons[0]).toContain("test boundary value 100");
    } finally {
      memory.close();
    }
  });
});
