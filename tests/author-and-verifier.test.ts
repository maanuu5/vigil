import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runTestAuthor } from "../src/agents/author.js";
import {
  defaultVerifierCommandRunner,
  isAllowedTestFile,
  verifyAndCommitWorkItem,
} from "../src/agents/verifier.js";
import { DEFAULT_TEST_GLOBS } from "../src/config/schema.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { VigilLessonMemory } from "../src/state/memory.js";
import { VigilStateStore } from "../src/state/store.js";
import { ensureShiftBranch, runGit } from "../src/workspace/git.js";
import type { StrykerCommandRunner } from "../src/workspace/stryker.js";

const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initTargetRepo(): Promise<string> {
  const repo = createTempDir("vigil-av-repo-");
  await runGit(repo, ["init", "-b", "main"]);
  await runGit(repo, ["config", "user.name", "Vigil Test"]);
  await runGit(repo, ["config", "user.email", "vigil@example.com"]);
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
  fs.writeFileSync(
    path.join(repo, "src", "pricing-engine.ts"),
    "export function check(a: number, b: number) {\n  if (a >= b && b > 0) {\n    return true;\n  }\n  return false;\n}\n",
    "utf8",
  );
  fs.writeFileSync(
    path.join(repo, "tests", "pricing-engine.test.ts"),
    "import { expect, it } from 'vitest';\nit('base', () => expect(true).toBe(true));\n",
    "utf8",
  );
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial commit"]);
  await ensureShiftBranch(repo, "main", "vigil/run-av");
  return repo;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("isAllowedTestFile", () => {
  it("permits test globs and blocks production files", () => {
    expect(isAllowedTestFile("tests/pricing.test.ts", DEFAULT_TEST_GLOBS)).toBe(true);
    expect(isAllowedTestFile("src/nested/foo.spec.ts", DEFAULT_TEST_GLOBS)).toBe(true);
    expect(isAllowedTestFile("__tests__/x.ts", DEFAULT_TEST_GLOBS)).toBe(true);
    expect(isAllowedTestFile("custom/exact.ts", ["*.test.ts", "custom/exact.ts"])).toBe(true);
    expect(isAllowedTestFile("foo.test.ts", ["*.test.ts"])).toBe(true);
    expect(isAllowedTestFile("src/pricing-engine.ts", DEFAULT_TEST_GLOBS)).toBe(false);
  });
});

describe("defaultVerifierCommandRunner", () => {
  it("resolves workspace node_modules bins for passing and failing runs", async () => {
    const dir = createTempDir("vigil-runner-");
    expect((await defaultVerifierCommandRunner.runTypecheck(dir)).ok).toBe(true);

    // Missing tsconfig handles cleanly; missing vitest reports not found.
    const missingTests = await defaultVerifierCommandRunner.runTests(dir);
    expect(missingTests.ok).toBe(false);
    expect(missingTests.output).toContain("Vitest binary not found");

    // Create minimal local package shims (string bin for vitest, object bin for typescript).
    const vitestDir = path.join(dir, "node_modules", "vitest");
    const tsDir = path.join(dir, "node_modules", "typescript");
    fs.mkdirSync(vitestDir, { recursive: true });
    fs.mkdirSync(tsDir, { recursive: true });
    fs.writeFileSync(path.join(dir, "tsconfig.json"), "{}", "utf8");
    fs.writeFileSync(
      path.join(vitestDir, "package.json"),
      JSON.stringify({ name: "vitest", bin: "vitest.mjs" }),
      "utf8",
    );
    fs.writeFileSync(path.join(vitestDir, "vitest.mjs"), "console.log('ok');", "utf8");
    fs.writeFileSync(
      path.join(tsDir, "package.json"),
      JSON.stringify({ name: "typescript", bin: { tsc: "tsc.mjs" } }),
      "utf8",
    );
    fs.writeFileSync(path.join(tsDir, "tsc.mjs"), "console.log('ts ok');", "utf8");

    expect((await defaultVerifierCommandRunner.runTests(dir)).ok).toBe(true);
    expect((await defaultVerifierCommandRunner.runTypecheck(dir)).ok).toBe(true);

    fs.writeFileSync(
      path.join(vitestDir, "vitest.mjs"),
      "console.error('boom'); process.exit(1);",
      "utf8",
    );
    fs.writeFileSync(
      path.join(tsDir, "tsc.mjs"),
      "console.error('TS error'); process.exit(2);",
      "utf8",
    );
    expect((await defaultVerifierCommandRunner.runTests(dir)).ok).toBe(false);
    expect((await defaultVerifierCommandRunner.runTypecheck(dir)).ok).toBe(false);
  });
});

describe("Author and 4-Gate Verifier", () => {
  it("blocks src/ edits via Diff Guard, remembers failure, then passes all 4 gates on retry", async () => {
    const repo = await initTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(repo, "runs") });

    try {
      store.createRun({
        runId: "run-av",
        targetRepo: repo,
        baseBranch: "main",
        shiftBranch: "vigil/run-av",
        configJson: "{}",
      });
      store.seedWorkItems("run-av", [
        {
          itemId: "m-1",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "EqualityOperator",
          startLine: 2,
          endLine: 2,
          startCol: 7,
          endCol: 13,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 50,
        },
        {
          itemId: "m-bug",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "LogicalOperator",
          startLine: 2,
          endLine: 2,
          originalCode: "&&",
          replacementCode: "||",
          priorityScore: 40,
        },
      ]);

      const cfg = {
        targetRepo: repo,
        stateDir,
        tirionBin: "tirion",
        tirionTimeoutSec: 30,
        testGlobs: [...DEFAULT_TEST_GLOBS],
      };

      // Attempt 1: Tirion illegally edits src/pricing-engine.ts -> Diff Guard rejects.
      const item1 = store.getWorkItem("run-av", "m-1")!;
      const author1 = await runTestAuthor("run-av", item1, "vigil/run-av", "Test a === b", cfg, {
        store,
        memory,
        logger,
        providerPool: [],
        hostEnv: {},
        tirionRunner: async (input) => {
          fs.appendFileSync(
            path.join(input.worktreePath, "src", "pricing-engine.ts"),
            "\n// bad edit\n",
          );
          return {
            ok: true,
            outcome: "completed",
            sessionId: "s-1",
            finalText: "edited",
            error: null,
            tokensIn: 100,
            tokensOut: 50,
            tokensTrimmed: 10,
            costUsd: 0,
            durationMs: 50,
            timedOut: false,
            exitCode: 0,
          };
        },
      });

      const killedStryker: StrykerCommandRunner = {
        async run(worktreePath) {
          const outDir = path.join(worktreePath, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          const report = fs
            .readFileSync(FIXTURE_PATH, "utf8")
            .replace('"status": "Survived"', '"status": "Killed"');
          fs.writeFileSync(path.join(outDir, "mutation.json"), report, "utf8");
          return { stdout: "", stderr: "" };
        },
      };

      const v1 = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-1")!,
        shiftBranch: "vigil/run-av",
        worktreePath: author1.worktreePath,
        attemptNumber: author1.attemptNumber,
        tirionResult: author1.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          strykerRunner: killedStryker,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });

      expect(v1.status).toBe("retry_queued");
      expect(v1.failureReason).toContain("Diff guard violation");

      // Attempt 2: Prompt includes remembered lesson; Tirion edits only tests/ -> passes all 4 gates.
      let capturedPrompt = "";
      const author2 = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-1")!,
        "vigil/run-av",
        "Test a === b",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            capturedPrompt = fs.readFileSync(
              path.join(input.worktreePath, input.taskPromptRelativePath),
              "utf8",
            );
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\nit('boundary equal', () => expect(true).toBe(true));\n",
            );
            return {
              ok: true,
              outcome: "completed",
              sessionId: "s-2",
              finalText: "added boundary test",
              error: null,
              tokensIn: 120,
              tokensOut: 60,
              tokensTrimmed: 20,
              costUsd: 0,
              durationMs: 60,
              timedOut: false,
              exitCode: 0,
            };
          },
        },
      );

      expect(capturedPrompt).toContain("Previous Failed Attempts");
      expect(capturedPrompt).toContain("Diff guard violation");

      const v2 = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-1")!,
        shiftBranch: "vigil/run-av",
        worktreePath: author2.worktreePath,
        attemptNumber: author2.attemptNumber,
        tirionResult: author2.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          strykerRunner: killedStryker,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });

      expect(v2.status).toBe("killed");
      expect(v2.commitSha).toBeTruthy();
      expect(store.getWorkItem("run-av", "m-1")?.status).toBe("killed");
      expect(store.getWorkItem("run-av", "m-1")?.testDiffSnippet).toContain("boundary equal");
      const m1Attempts = store.listAttempts("run-av", "m-1");
      expect(m1Attempts[m1Attempts.length - 1]?.sonarPassed).toBe(false);
      expect(m1Attempts[m1Attempts.length - 1]?.sonarStatus).toBe("pending_gate");

      // Suspected bug quarantine path.
      const authorBug = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-bug")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async () => ({
            ok: true,
            outcome: "completed",
            sessionId: "s-bug",
            finalText: "SUSPECTED_BUG: b <= 0 short-circuits incorrectly in src/pricing-engine.ts",
            error: null,
            tokensIn: 50,
            tokensOut: 20,
            tokensTrimmed: 0,
            costUsd: 0,
            durationMs: 25,
            timedOut: false,
            exitCode: 0,
          }),
        },
      );

      const vBug = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-bug")!,
        shiftBranch: "vigil/run-av",
        worktreePath: authorBug.worktreePath,
        attemptNumber: authorBug.attemptNumber,
        tirionResult: authorBug.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
        },
      });
      expect(vBug.status).toBe("bug_suspected");
      expect(store.getWorkItem("run-av", "m-bug")?.status).toBe("bug_suspected");
      const bugAttempts = store.listAttempts("run-av", "m-bug");
      expect(bugAttempts[0]?.sonarPassed).toBe(false);
      expect(bugAttempts[0]?.sonarStatus).toBe("not_run");

      // Escalation after 2 attempts + Gate 2/3/4 failure paths + fuzz_crash verification.
      store.seedWorkItems("run-av", [
        {
          itemId: "m-esc",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "EqualityOperator",
          startLine: 2,
          endLine: 2,
          startCol: 7,
          endCol: 13,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 30,
        },
        {
          itemId: "f-cov",
          kind: "fuzz_crash",
          filePath: "src/pricing-engine.ts",
          mutatorName: "check",
          startLine: 1,
          endLine: 5,
          originalCode: "[NaN, 1]",
          replacementCode: "Error",
          priorityScore: 60,
        },
      ]);

      const fakeTirionOk = {
        ok: true,
        outcome: "completed",
        sessionId: "s-esc",
        finalText: "edited",
        error: null,
        tokensIn: 10,
        tokensOut: 10,
        tokensTrimmed: 0,
        costUsd: 0,
        durationMs: 10,
        timedOut: false,
        exitCode: 0,
      };

      // Attempt 1 on m-esc: Vitest fails (Gate 2) -> retry_queued
      const esc1 = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-esc")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\n// bad syntax\n",
            );
            return fakeTirionOk;
          },
        },
      );
      const resEsc1 = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-esc")!,
        shiftBranch: "vigil/run-av",
        worktreePath: esc1.worktreePath,
        attemptNumber: esc1.attemptNumber,
        tirionResult: esc1.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          commandRunner: {
            runTests: async () => ({ ok: false, output: "AssertionError: expected 1 to be 2" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });
      expect(resEsc1.status).toBe("retry_queued");

      // Attempt 2 on m-esc: Typecheck fails (Gate 4) -> escalated
      const esc2 = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-esc")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\n// type error\n",
            );
            return fakeTirionOk;
          },
        },
      );
      const resEsc2 = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-esc")!,
        shiftBranch: "vigil/run-av",
        worktreePath: esc2.worktreePath,
        attemptNumber: esc2.attemptNumber,
        tirionResult: esc2.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          strykerRunner: killedStryker,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: false, output: "error TS2304: Cannot find name x" }),
          },
        },
      });
      expect(resEsc2.status).toBe("escalated");
      expect(store.getWorkItem("run-av", "m-esc")?.status).toBe("escalated");

      // fuzz_crash regression pass
      const fuzzAuthor = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "f-cov")!,
        "vigil/run-av",
        "Assert check handles NaN",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\nit('fuzz check', () => expect(check(NaN, 1)).toBe(false));\n",
            );
            return fakeTirionOk;
          },
        },
      );
      const resFuzz = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "f-cov")!,
        shiftBranch: "vigil/run-av",
        worktreePath: fuzzAuthor.worktreePath,
        attemptNumber: fuzzAuthor.attemptNumber,
        tirionResult: fuzzAuthor.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });
      expect(resFuzz.status).toBe("killed");

      // Additional failure branches: no-changes edit, survived mutant (Gate 3), and bad fuzz regression.
      store.seedWorkItems("run-av", [
        {
          itemId: "m-nochange",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "EqualityOperator",
          startLine: 2,
          endLine: 2,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 20,
        },
        {
          itemId: "m-surv",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "EqualityOperator",
          startLine: 2,
          endLine: 2,
          startCol: 7,
          endCol: 13,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 25,
        },
        {
          itemId: "f-bad",
          kind: "fuzz_crash",
          filePath: "src/pricing-engine.ts",
          mutatorName: "applyTierDiscount",
          startLine: 1,
          endLine: 5,
          originalCode: "[NaN, 1]",
          replacementCode: "Error",
          priorityScore: 22,
        },
      ]);

      const noopAuthor = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-nochange")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async () => fakeTirionOk,
        },
      );
      const resNoChange = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-nochange")!,
        shiftBranch: "vigil/run-av",
        worktreePath: noopAuthor.worktreePath,
        attemptNumber: noopAuthor.attemptNumber,
        tirionResult: noopAuthor.tirionResult,
        config: cfg,
        deps: { store, memory, logger },
      });
      expect(resNoChange.status).toBe("retry_queued");
      expect(resNoChange.failureReason).toContain("No test files modified or created");

      const survAuthor = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "m-surv")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\n// weak test\n",
            );
            return fakeTirionOk;
          },
        },
      );
      const survivedStryker: StrykerCommandRunner = {
        async run(worktreePath) {
          const outDir = path.join(worktreePath, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
          return { stdout: "", stderr: "" };
        },
      };
      const resSurv = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "m-surv")!,
        shiftBranch: "vigil/run-av",
        worktreePath: survAuthor.worktreePath,
        attemptNumber: survAuthor.attemptNumber,
        tirionResult: survAuthor.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          strykerRunner: survivedStryker,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });
      expect(resSurv.status).toBe("retry_queued");
      expect(resSurv.failureReason).toContain("Mutant still Survived");

      const badFuzzAuthor = await runTestAuthor(
        "run-av",
        store.getWorkItem("run-av", "f-bad")!,
        "vigil/run-av",
        "",
        cfg,
        {
          store,
          memory,
          logger,
          providerPool: [],
          hostEnv: {},
          tirionRunner: async (input) => {
            fs.appendFileSync(
              path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
              "\n// unrelated test without target function name\n",
            );
            return fakeTirionOk;
          },
        },
      );
      const resBadFuzz = await verifyAndCommitWorkItem({
        runId: "run-av",
        item: store.getWorkItem("run-av", "f-bad")!,
        shiftBranch: "vigil/run-av",
        worktreePath: badFuzzAuthor.worktreePath,
        attemptNumber: badFuzzAuthor.attemptNumber,
        tirionResult: badFuzzAuthor.tirionResult,
        config: cfg,
        deps: {
          store,
          memory,
          logger,
          commandRunner: {
            runTests: async () => ({ ok: true, output: "" }),
            runTypecheck: async () => ({ ok: true, output: "" }),
          },
        },
      });
      expect(resBadFuzz.status).toBe("retry_queued");
      expect(resBadFuzz.failureReason).toContain("did not reference");
    } finally {
      memory.close();
      store.close();
    }
  }, 45_000);
});
