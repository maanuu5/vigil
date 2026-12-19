import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ModelProvider } from "@future-agi/omega-core";
import { afterEach, describe, expect, it } from "vitest";
import { runShiftLoop } from "../src/agents/workflow.js";
import { loadVigilConfig } from "../src/config/schema.js";
import { SonarQubeClient } from "../src/integrations/sonarqube.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { RateLimiter } from "../src/pacing/rate-limiter.js";
import { VigilLessonMemory } from "../src/state/memory.js";
import { VigilStateStore } from "../src/state/store.js";
import { runGit } from "../src/workspace/git.js";
import type { StrykerCommandRunner } from "../src/workspace/stryker.js";

const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initSampleTargetRepo(): Promise<string> {
  const repo = createTempDir("vigil-wf-");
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
    "// base\n",
    "utf8",
  );
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial commit"]);
  return repo;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("runShiftLoop with Omega defineWorkflow checkpoints", () => {
  it("runs scan -> triage -> author -> verify and writes atomic Omega checkpoints", async () => {
    const repo = await initSampleTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const config = loadVigilConfig(
      {},
      {
        targetRepo: repo,
        stateDir,
        runsDir,
        runId: "run-wf-01",
        cooldownSec: 0,
        maxHours: 1,
      },
      repo,
    );

    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir });
    const providers = [
      { id: "google", vendor: "google" as const, model: "google:gemini-3.1-flash-lite", triageOnly: false },
    ];
    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 50,
      maxCostUsd: 0,
      providers,
    });

    let triageCallCount = 0;
    const mockTriageProvider = (modelSpec: string): ModelProvider => ({
      id: modelSpec,
      supports: ["text"],
      async generate() {
        triageCallCount += 1;
        // First item actionable, second item equivalent.
        const payload =
          triageCallCount === 1
            ? {
                verdict: "actionable",
                confidence: 0.95,
                rationale: "Needs equality boundary test.",
                testHint: "Test check(2, 2) === true",
              }
            : {
                verdict: "equivalent",
                confidence: 0.99,
                rationale: "Unreachable duplicate branch.",
                testHint: "",
              };
        return { content: JSON.stringify(payload), usage: { inputTokens: 80, outputTokens: 30 } };
      },
    });

    const strykerRunner: StrykerCommandRunner = {
      async run(workDir, args) {
        const outDir = path.join(workDir, "reports", "mutation");
        fs.mkdirSync(outDir, { recursive: true });
        if (args.includes("--mutate")) {
          const killed = fs
            .readFileSync(FIXTURE_PATH, "utf8")
            .replace('"status": "Survived"', '"status": "Killed"');
          fs.writeFileSync(path.join(outDir, "mutation.json"), killed, "utf8");
        } else if (!args.includes("--dryRunOnly")) {
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };

    try {
      const result = await runShiftLoop(config, {
        store,
        memory,
        logger,
        rateLimiter,
        sonarClient: new SonarQubeClient(),
        triageProviders: providers,
        workerProviders: providers,
        hostEnv: {},
        strykerRunner,
        buildTriageProvider: mockTriageProvider,
        tirionRunner: async (input) => {
          fs.appendFileSync(
            path.join(input.worktreePath, "tests", "pricing-engine.test.ts"),
            "\n// workflow test added\n",
          );
          return {
            ok: true,
            outcome: "completed",
            sessionId: "sess-wf",
            finalText: "Added test",
            error: null,
            tokensIn: 100,
            tokensOut: 40,
            tokensTrimmed: 10,
            costUsd: 0,
            durationMs: 30,
            timedOut: false,
            exitCode: 0,
          };
        },
        verifierCommands: {
          runTests: async () => ({ ok: true, output: "" }),
          runTypecheck: async () => ({ ok: true, output: "" }),
        },
      });

      expect(result.status).toBe("completed");
      expect(result.processedItems).toBe(2);
      expect(store.getWorkItem("run-wf-01", "m-1")?.status).toBe("killed");
      expect(store.getWorkItem("run-wf-01", "m-2")?.status).toBe("equivalent");

      const checkpointFile = path.join(stateDir, "checkpoints", "run-wf-01", "m-1.json");
      expect(fs.existsSync(checkpointFile)).toBe(true);
    } finally {
      memory.close();
      store.close();
    }
  }, 15_000);

  it("stops shift cleanly with budget_stopped when RateLimiter cap is reached", async () => {
    const repo = await initSampleTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const config = loadVigilConfig(
      {},
      { targetRepo: repo, stateDir, runsDir, runId: "run-wf-budget", cooldownSec: 0, maxHours: 1 },
      repo,
    );
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir });
    const providers = [
      { id: "google", vendor: "google" as const, model: "google:gemini-3.1-flash-lite", triageOnly: false },
    ];
    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 1,
      maxCostUsd: 0,
      providers,
    });

    const strykerRunner: StrykerCommandRunner = {
      async run(workDir) {
        const outDir = path.join(workDir, "reports", "mutation");
        fs.mkdirSync(outDir, { recursive: true });
        fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        return { stdout: "", stderr: "" };
      },
    };

    try {
      rateLimiter.recordLlmCall(0);
      const result = await runShiftLoop(config, {
        store,
        memory,
        logger,
        rateLimiter,
        sonarClient: new SonarQubeClient(),
        triageProviders: providers,
        workerProviders: providers,
        hostEnv: {},
        strykerRunner,
      });
      expect(result.status).toBe("budget_stopped");
      expect(result.processedItems).toBe(0);
      expect(store.getRun("run-wf-budget")?.status).toBe("budget_stopped");
    } finally {
      memory.close();
      store.close();
    }
  });

  it("logs and continues shift loop if an individual item hits a transient workflow error", async () => {
    const repo = await initSampleTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const config = loadVigilConfig(
      {},
      { targetRepo: repo, stateDir, runsDir, runId: "run-wf-err", cooldownSec: 0, maxHours: 1 },
      repo,
    );
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir });
    const providers = [
      { id: "google", vendor: "google" as const, model: "google:gemini-3.1-flash-lite", triageOnly: false },
    ];
    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 10,
      maxCostUsd: 0,
      backoffScheduleSec: [0],
      providers,
    });

    const strykerRunner: StrykerCommandRunner = {
      async run(workDir, args) {
        if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(workDir, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          const single = fs.readFileSync(FIXTURE_PATH, "utf8");
          fs.writeFileSync(path.join(outDir, "mutation.json"), single, "utf8");
        }
        return { stdout: "", stderr: "" };
      },
    };

    let calls = 0;
    const flakyTriage = (modelSpec: string): ModelProvider => ({
      id: modelSpec,
      supports: ["text"],
      async generate() {
        calls += 1;
        if (calls <= 2) {
          throw new Error("429 RESOURCE_EXHAUSTED");
        }
        return {
          content: JSON.stringify({
            verdict: "equivalent",
            confidence: 0.99,
            rationale: "Recovered on subsequent pass",
            testHint: "",
          }),
          usage: { inputTokens: 10, outputTokens: 5 },
        };
      },
    });

    try {
      const result = await runShiftLoop(config, {
        store,
        memory,
        logger,
        rateLimiter,
        sonarClient: new SonarQubeClient(),
        triageProviders: providers,
        workerProviders: providers,
        hostEnv: {},
        strykerRunner,
        buildTriageProvider: flakyTriage,
      });
      expect(result.status).toBe("completed");
      expect(result.processedItems).toBe(2);
      const logContent = fs.readFileSync(logger.logPath, "utf8");
      expect(logContent).toContain("transient workflow error");
    } finally {
      memory.close();
      store.close();
    }
  }, 15_000);

  it("stops early with budget_stopped when daily quota is persistently exhausted", async () => {
    const repo = await initSampleTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const config = loadVigilConfig(
      {},
      { targetRepo: repo, stateDir, runsDir, runId: "run-wf-quota", cooldownSec: 0, maxHours: 1 },
      repo,
    );
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir });
    const providers = [
      { id: "google", vendor: "google" as const, model: "google:gemini-3.1-flash-lite", triageOnly: false },
    ];
    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 50,
      maxCostUsd: 0,
      backoffScheduleSec: [0],
      providers,
    });
    const strykerRunner: StrykerCommandRunner = {
      async run(workDir, args) {
        if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(workDir, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };
    const deadProvider = (modelSpec: string): ModelProvider => ({
      id: modelSpec,
      supports: ["text"],
      async generate() {
        throw new Error("429 GenerateRequestsPerDayPerProjectPerModel-FreeTier exhausted");
      },
    });

    try {
      const result = await runShiftLoop(config, {
        store,
        memory,
        logger,
        rateLimiter,
        sonarClient: new SonarQubeClient(),
        triageProviders: providers,
        workerProviders: providers,
        hostEnv: {},
        strykerRunner,
        buildTriageProvider: deadProvider,
      });
      expect(result.status).toBe("STOPPED_QUOTA_EXHAUSTED");
      expect(result.stopReason).toContain("exhausted daily quota");
      expect(store.getRun("run-wf-quota")?.status).toBe("STOPPED_QUOTA_EXHAUSTED");
      expect(store.getRun("run-wf-quota")?.providerExhaustionJson).toContain('"exhausted":true');
      expect(store.getRun("run-wf-quota")?.finalScore).not.toBeNull();
    } finally {
      memory.close();
      store.close();
    }
  });

  it("rotates off exhausted primary provider to fallback provider and runs fuzzing fallback when all exhaust", async () => {
    const repo = await initSampleTargetRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const config = loadVigilConfig(
      {},
      { targetRepo: repo, stateDir, runsDir, runId: "run-wf-rotate", fuzz: true, cooldownSec: 0, maxHours: 1 },
      repo,
    );
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const memory = await VigilLessonMemory.open(path.join(stateDir, "memory.sqlite"));
    const logger = new NightShiftLogger({ runsDir });
    const providers = [
      { id: "google", vendor: "google" as const, model: "google:gemini-3.1-flash-lite", triageOnly: false },
      { id: "google-2", vendor: "google" as const, model: "google:gemini-2.5-flash", triageOnly: false },
    ];
    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 50,
      maxCostUsd: 0,
      backoffScheduleSec: [0],
      providers,
    });
    const strykerRunner: StrykerCommandRunner = {
      async run(workDir, args) {
        if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(workDir, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };
    const modelsCalled: string[] = [];
    let fuzzFallbackCalls = 0;

    try {
      const result = await runShiftLoop(config, {
        store,
        memory,
        logger,
        rateLimiter,
        sonarClient: new SonarQubeClient(),
        triageProviders: providers,
        workerProviders: providers,
        hostEnv: {},
        strykerRunner,
        collectFuzzCrashes: async () => {
          fuzzFallbackCalls += 1;
          return fuzzFallbackCalls > 1
            ? [
                {
                  crashId: "fuzz-late-1",
                  filePath: "src/pricing-engine.ts",
                  functionName: "check",
                  startLine: 1,
                  endLine: 5,
                  shrunkInputJson: "[NaN, 0]",
                  errorSummary: "RangeError: NaN",
                },
              ]
            : [];
        },
        buildTriageProvider: (modelSpec) => ({
          id: modelSpec,
          supports: ["text"],
          async generate() {
            modelsCalled.push(modelSpec);
            // Primary exhausts daily quota immediately; secondary handles 1 item then exhausts too.
            if (modelSpec === "google:gemini-3.1-flash-lite") {
              throw new Error("429 GenerateRequestsPerDay exhausted");
            }
            if (modelsCalled.filter((m) => m === "google:gemini-2.5-flash").length === 1) {
              return {
                content: JSON.stringify({
                  verdict: "equivalent",
                  confidence: 0.9,
                  rationale: "Equivalent guard.",
                  testHint: "",
                }),
                usage: { inputTokens: 10, outputTokens: 5 },
              };
            }
            throw new Error("429 daily quota reached on fallback");
          },
        }),
      });

      expect(modelsCalled[0]).toBe("google:gemini-3.1-flash-lite");
      expect(modelsCalled).toContain("google:gemini-2.5-flash");
      expect(result.status).toBe("STOPPED_QUOTA_EXHAUSTED");
      expect(fuzzFallbackCalls).toBe(2);
      expect(store.getWorkItem("run-wf-rotate", "fuzz-late-1")?.kind).toBe("fuzz_crash");
    } finally {
      memory.close();
      store.close();
    }
  });
});
