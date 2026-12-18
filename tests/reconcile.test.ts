import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { NightShiftLogger } from "../src/logging/logger.js";
import { reconcileInterruptedRun } from "../src/state/reconcile.js";
import { VigilStateStore } from "../src/state/store.js";
import {
  commitAndCherryPick,
  createWorktree,
  ensureShiftBranch,
  runGit,
} from "../src/workspace/git.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initRepo(): Promise<string> {
  const repo = createTempDir("vigil-reconcile-");
  await runGit(repo, ["init", "-b", "main"]);
  await runGit(repo, ["config", "user.name", "Vigil Test"]);
  await runGit(repo, ["config", "user.email", "vigil@example.com"]);
  fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
  fs.writeFileSync(path.join(repo, "tests", "a.test.ts"), "// base\n", "utf8");
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial commit"]);
  return repo;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("reconcileInterruptedRun", () => {
  it("returns recovered=false when no interrupted run exists", async () => {
    const repo = await initRepo();
    const stateDir = path.join(repo, ".vigil");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(repo, "runs") });

    try {
      const result = await reconcileInterruptedRun(repo, stateDir, store, logger);
      expect(result.recovered).toBe(false);
    } finally {
      store.close();
    }
  });

  it("cleans orphaned worktrees, reconciles pre-crash commits, and preserves completed items", async () => {
    const repo = await initRepo();
    const stateDir = path.join(repo, ".vigil");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(repo, "runs") });

    try {
      await ensureShiftBranch(repo, "main", "vigil/run-crash");
      store.createRun({
        runId: "run-crash",
        targetRepo: repo,
        baseBranch: "main",
        shiftBranch: "vigil/run-crash",
        configJson: "{}",
      });

      const wtPatching = path.join(stateDir, "worktrees", "m-2");
      await createWorktree(repo, wtPatching, "main");
      const wtCommitted = path.join(stateDir, "worktrees", "m-3");
      await createWorktree(repo, wtCommitted, "main");
      fs.writeFileSync(path.join(wtCommitted, "tests", "a.test.ts"), "// m-3 fix\n", "utf8");
      await commitAndCherryPick(
        repo,
        wtCommitted,
        "vigil/run-crash",
        ["tests/a.test.ts"],
        "Cover m-3 [vigil:m-3]",
      );

      store.seedWorkItems("run-crash", [
        {
          itemId: "m-1",
          filePath: "src/a.ts",
          mutatorName: "EqualityOperator",
          startLine: 1,
          endLine: 1,
          originalCode: ">=",
          replacementCode: ">",
          priorityScore: 50,
        },
        {
          itemId: "m-2",
          filePath: "src/a.ts",
          mutatorName: "LogicalOperator",
          startLine: 2,
          endLine: 2,
          originalCode: "&&",
          replacementCode: "||",
          priorityScore: 40,
        },
        {
          itemId: "m-3",
          filePath: "src/a.ts",
          mutatorName: "BooleanLiteral",
          startLine: 3,
          endLine: 3,
          originalCode: "true",
          replacementCode: "false",
          priorityScore: 30,
        },
        {
          itemId: "m-4",
          filePath: "src/a.ts",
          mutatorName: "ArithmeticOperator",
          startLine: 4,
          endLine: 4,
          originalCode: "+",
          replacementCode: "-",
          priorityScore: 20,
        },
      ]);

      store.updateWorkItem("run-crash", "m-1", { status: "killed", finalCommitSha: "sha-1" });
      store.updateWorkItem("run-crash", "m-2", {
        status: "patching",
        attempts: 1,
        worktreePath: wtPatching,
      });
      store.updateWorkItem("run-crash", "m-3", {
        status: "verifying",
        attempts: 1,
        worktreePath: wtCommitted,
      });
      store.updateWorkItem("run-crash", "m-4", {
        status: "verifying",
        attempts: 2,
      });

      const result = await reconcileInterruptedRun(repo, stateDir, store, logger);

      expect(result.recovered).toBe(true);
      expect(result.completedBeforeCrash).toBe(1);
      expect(result.requeuedCount).toBe(1);
      expect(result.finalizedFromGitCount).toBe(1);
      expect(fs.existsSync(wtPatching)).toBe(false);

      expect(store.getWorkItem("run-crash", "m-1")?.status).toBe("killed");
      expect(store.getWorkItem("run-crash", "m-2")?.status).toBe("queued");
      expect(store.getWorkItem("run-crash", "m-2")?.attempts).toBe(1);
      expect(store.getWorkItem("run-crash", "m-3")?.status).toBe("killed");
      expect(store.getWorkItem("run-crash", "m-4")?.status).toBe("escalated");

      const crashes = store.listCrashEvents("run-crash");
      expect(crashes).toHaveLength(1);
      expect(crashes[0]?.completedBeforeCrash).toBe(1);
    } finally {
      store.close();
    }
  }, 15_000);
});
