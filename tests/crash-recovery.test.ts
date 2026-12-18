import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { VigilStateStore } from "../src/state/store.js";
import { runGit } from "../src/workspace/git.js";

const TSX_LOADER_URL = pathToFileURL(path.resolve("node_modules/tsx/dist/loader.mjs")).href;
const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initTargetRepo(): Promise<string> {
  const repo = createTempDir("vigil-sigkill-");
  await runGit(repo, ["init", "-b", "main"]);
  await runGit(repo, ["config", "user.name", "Vigil Crash Test"]);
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
    "// baseline\n",
    "utf8",
  );
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial commit"]);
  return repo;
}

function buildWorkerScript(repoRoot: string): string {
  const toUrl = (rel: string) => pathToFileURL(path.resolve(repoRoot, rel)).href;
  return `
import fs from "node:fs";
import path from "node:path";
import { runShiftLoop } from ${JSON.stringify(toUrl("src/agents/workflow.ts"))};
import { loadVigilConfig } from ${JSON.stringify(toUrl("src/config/schema.ts"))};
import { SonarQubeClient } from ${JSON.stringify(toUrl("src/integrations/sonarqube.ts"))};
import { NightShiftLogger } from ${JSON.stringify(toUrl("src/logging/logger.ts"))};
import { RateLimiter } from ${JSON.stringify(toUrl("src/pacing/rate-limiter.ts"))};
import { VigilLessonMemory } from ${JSON.stringify(toUrl("src/state/memory.ts"))};
import { VigilStateStore } from ${JSON.stringify(toUrl("src/state/store.ts"))};

const targetRepo = process.argv[2];
const mode = process.argv[3]; // "crash_on_m2" | "resume"
const fixturePath = ${JSON.stringify(FIXTURE_PATH)};

const config = loadVigilConfig({}, {
  targetRepo,
  stateDir: path.join(targetRepo, ".vigil"),
  runsDir: path.join(targetRepo, "runs"),
  runId: "run-sigkill-test",
  cooldownSec: 0,
  maxHours: 1,
}, targetRepo);

const store = new VigilStateStore(path.join(config.stateDir, "vigil.sqlite"));
const memory = await VigilLessonMemory.open(path.join(config.stateDir, "memory.sqlite"));
const logger = new NightShiftLogger({ runsDir: config.runsDir });
const providers = [{ id: "google", vendor: "google", model: "google:gemini-3.1-flash-lite", triageOnly: false }];
const rateLimiter = new RateLimiter({ cooldownSec: 0, maxHours: 1, maxLlmCalls: 50, maxCostUsd: 0, providers });

const twoSurvivingReport = JSON.stringify({
  schemaVersion: "2",
  files: {
    "src/pricing-engine.ts": {
      source: "export function check(a: number, b: number) {\\n  if (a >= b && b > 0) {\\n    return true;\\n  }\\n  return false;\\n}\\n",
      mutants: [
        { id: "m-1", mutatorName: "EqualityOperator", replacement: "a > b", status: "Survived", location: { start: { line: 2, column: 7 }, end: { line: 2, column: 13 } } },
        { id: "m-2", mutatorName: "LogicalOperator", replacement: "||", status: "Survived", location: { start: { line: 2, column: 14 }, end: { line: 2, column: 16 } } }
      ]
    }
  }
});

const killedStryker = {
  async run(workDir, args) {
    const outDir = path.join(workDir, "reports", "mutation");
    fs.mkdirSync(outDir, { recursive: true });
    if (args.includes("--mutate")) {
      fs.writeFileSync(path.join(outDir, "mutation.json"), twoSurvivingReport.replaceAll('"Survived"', '"Killed"'), "utf8");
    } else if (!args.includes("--dryRunOnly")) {
      fs.writeFileSync(path.join(outDir, "mutation.json"), twoSurvivingReport, "utf8");
    }
    return { stdout: "", stderr: "" };
  }
};

const triageProvider = (modelSpec) => ({
  id: modelSpec,
  supports: ["text"],
  async generate() {
    return {
      content: JSON.stringify({ verdict: "actionable", confidence: 0.95, rationale: "Actionable gap", testHint: "Add test" }),
      usage: { inputTokens: 10, outputTokens: 10 },
    };
  },
});

const seenAuthorItems = [];
const result = await runShiftLoop(config, {
  store,
  memory,
  logger,
  rateLimiter,
  sonarClient: new SonarQubeClient(),
  triageProviders: providers,
  workerProviders: providers,
  hostEnv: {},
  strykerRunner: killedStryker,
  buildTriageProvider: triageProvider,
  tirionRunner: async (input) => {
    const itemId = path.basename(input.worktreePath);
    seenAuthorItems.push(itemId);
    fs.appendFileSync(path.join(input.worktreePath, "tests", "pricing-engine.test.ts"), "\\n// added for " + itemId + "\\n", "utf8");
    if (mode === "crash_on_m2" && itemId === "m-2") {
      process.stdout.write("READY_FOR_SIGKILL\\n");
      await new Promise(() => {});
    }
    return {
      ok: true, outcome: "completed", sessionId: "s-" + itemId, finalText: "ok", error: null,
      tokensIn: 50, tokensOut: 20, tokensTrimmed: 5, costUsd: 0, durationMs: 25, timedOut: false, exitCode: 0,
    };
  },
  verifierCommands: {
    runTests: async () => ({ ok: true, output: "" }),
    runTypecheck: async () => ({ ok: true, output: "" }),
  },
});

fs.writeFileSync(path.join(config.stateDir, "seen-" + mode + ".json"), JSON.stringify(seenAuthorItems), "utf8");
memory.close();
store.close();
process.stdout.write("DONE:" + JSON.stringify(result) + "\\n");
`;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Pull-the-plug real child-process SIGKILL recovery", () => {
  it("kills mid-item #2, prunes orphaned worktree on resume, and repeats 0 completed items", async () => {
    const repo = await initTargetRepo();
    const workerDir = createTempDir("vigil-worker-");
    const workerScript = path.join(workerDir, "worker.mts");
    fs.writeFileSync(workerScript, buildWorkerScript(process.cwd()), "utf8");

    const childEnv = { ...process.env };
    delete childEnv.NODE_V8_COVERAGE;

    // Child 1: completes m-1 cleanly, then pauses inside m-2 worktree until SIGKILL.
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ["--import", TSX_LOADER_URL, workerScript, repo, "crash_on_m2"],
        { stdio: ["ignore", "pipe", "pipe"], env: childEnv },
      );
      let out = "";
      let err = "";
      let killed = false;
      child.stdout.on("data", (chunk: Buffer) => {
        out += chunk.toString("utf8");
        if (!killed && out.includes("READY_FOR_SIGKILL")) {
          killed = true;
          child.kill("SIGKILL");
        }
      });
      child.stderr.on("data", (chunk: Buffer) => {
        err += chunk.toString("utf8");
      });
      child.once("error", reject);
      child.once("exit", () => {
        if (!killed) {
          reject(new Error(`Child exited before READY_FOR_SIGKILL.\nstdout: ${out}\nstderr: ${err}`));
          return;
        }
        resolve();
      });
    });

    // Assert post-crash intermediate durable state before restart.
    const dbPath = path.join(repo, ".vigil", "vigil.sqlite");
    const preStore = new VigilStateStore(dbPath);
    try {
      expect(preStore.getWorkItem("run-sigkill-test", "m-1")?.status).toBe("killed");
      expect(preStore.getWorkItem("run-sigkill-test", "m-2")?.status).toBe("patching");
      expect(fs.existsSync(path.join(repo, ".vigil", "worktrees", "m-2"))).toBe(true);
    } finally {
      preStore.close();
    }

    // Child 2: resumes run-sigkill-test via reconcileInterruptedRun + runShiftLoop.
    const resumeStdout = await new Promise<string>((resolve, reject) => {
      const child = spawn(
        process.execPath,
        ["--import", TSX_LOADER_URL, workerScript, repo, "resume"],
        { stdio: ["ignore", "pipe", "pipe"], env: childEnv },
      );
      let out = "";
      let err = "";
      child.stdout.on("data", (chunk: Buffer) => {
        out += chunk.toString("utf8");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        err += chunk.toString("utf8");
      });
      child.once("error", reject);
      child.once("exit", (code) => {
        if (code !== 0) {
          reject(new Error(`Resume child failed (code=${code})\nstdout: ${out}\nstderr: ${err}`));
          return;
        }
        resolve(out);
      });
    });

    expect(resumeStdout).toContain('"status":"completed"');

    const postStore = new VigilStateStore(dbPath);
    try {
      expect(postStore.getRun("run-sigkill-test")?.status).toBe("completed");
      expect(postStore.getWorkItem("run-sigkill-test", "m-1")?.status).toBe("killed");
      expect(postStore.getWorkItem("run-sigkill-test", "m-2")?.status).toBe("killed");

      const crashes = postStore.listCrashEvents("run-sigkill-test");
      expect(crashes).toHaveLength(1);
      expect(crashes[0]?.completedBeforeCrash).toBe(1);
      expect(crashes[0]?.interruptedItemId).toBe("m-2");
    } finally {
      postStore.close();
    }

    const seenOnResume = JSON.parse(
      fs.readFileSync(path.join(repo, ".vigil", "seen-resume.json"), "utf8"),
    ) as string[];
    expect(seenOnResume).toEqual(["m-2"]);
    expect(fs.existsSync(path.join(repo, ".vigil", "worktrees", "m-2"))).toBe(false);
  }, 90_000);
});
