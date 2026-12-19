import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { computePriorityScore, runScanner } from "../src/agents/scanner.js";
import { SonarQubeClient } from "../src/integrations/sonarqube.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { VigilStateStore } from "../src/state/store.js";
import type { StrykerCommandRunner } from "../src/workspace/stryker.js";

const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-scanner-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SonarQubeClient", () => {
  it("parses hotspots, measures, and quality gate status", async () => {
    const client = new SonarQubeClient({
      projectKey: "maanuu5_vigil",
      token: "test-token",
      fetchFn: async (input) => {
        const url = String(input);
        if (url.includes("/api/issues/search")) {
          return new Response(
            JSON.stringify({
              total: 2,
              issues: [
                { key: "i1", component: "maanuu5_vigil:src/pricing-engine.ts" },
                { key: "i2", component: "maanuu5_vigil:src/pricing-engine.ts" },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.includes("/api/measures/component_tree")) {
          return new Response(
            JSON.stringify({
              components: [
                {
                  key: "maanuu5_vigil:src/pricing-engine.ts",
                  path: "src/pricing-engine.ts",
                  measures: [
                    { metric: "cognitive_complexity", value: "22" },
                    { metric: "coverage", value: "74.5" },
                    { metric: "ncloc", value: "180" },
                  ],
                },
                {
                  key: "maanuu5_vigil:src/clean.ts",
                  path: "src/clean.ts",
                  measures: [
                    { metric: "cognitive_complexity", value: "4" },
                    { metric: "coverage", value: "95.0" },
                  ],
                },
              ],
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({ projectStatus: { status: "OK" } }),
          { status: 200 },
        );
      },
    });

    const hotspots = await client.fetchFileHotspots();
    expect(hotspots.available).toBe(true);
    expect(hotspots.files.get("src/pricing-engine.ts")?.isHotspot).toBe(true);
    expect(hotspots.files.get("src/pricing-engine.ts")?.issueCount).toBe(2);
    expect(hotspots.files.get("src/clean.ts")?.isHotspot).toBe(false);

    const gate = await client.fetchQualityGateStatus();
    expect(gate).toMatchObject({
      available: true,
      status: "OK",
      passed: true,
      dashboardUrl: "https://sonarcloud.io/dashboard?id=maanuu5_vigil",
    });
  });

  it("degrades gracefully when unconfigured or offline", async () => {
    const unconfigured = new SonarQubeClient();
    expect((await unconfigured.fetchFileHotspots()).available).toBe(false);
    expect((await unconfigured.fetchQualityGateStatus()).status).toBe("UNKNOWN");

    const failing = new SonarQubeClient({
      projectKey: "maanuu5_vigil",
      fetchFn: async () => new Response("Service Unavailable", { status: 503 }),
    });
    const hotspots = await failing.fetchFileHotspots();
    expect(hotspots.available).toBe(false);
    expect(hotspots.errorReason).toContain("503");
    const gate = await failing.fetchQualityGateStatus();
    expect(gate.passed).toBe(false);
  });
});

describe("runScanner and priority ranking", () => {
  it("ranks hotspot mutants and fuzz crashes and seeds SQLite idempotently", async () => {
    const dir = createTempDir();
    const store = new VigilStateStore(path.join(dir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(dir, "runs") });

    try {
      store.createRun({
        runId: "run-scan-1",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-scan-1",
        configJson: "{}",
      });

      const sonarClient = new SonarQubeClient({
        projectKey: "proj",
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("/api/issues/search")) {
            return new Response(
              JSON.stringify({
                issues: [{ key: "1", component: "proj:src/pricing-engine.ts" }],
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              components: [
                {
                  key: "proj:src/pricing-engine.ts",
                  path: "src/pricing-engine.ts",
                  measures: [{ metric: "cognitive_complexity", value: "18" }],
                },
              ],
            }),
            { status: 200 },
          );
        },
      });

      const mockStryker: StrykerCommandRunner = {
        async run(repoPath, args) {
          if (!args.includes("--dryRunOnly")) {
            const outDir = path.join(repoPath, "reports", "mutation");
            fs.mkdirSync(outDir, { recursive: true });
            fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
          }
          return { stdout: "", stderr: "" };
        },
      };

      const scan = await runScanner(
        "run-scan-1",
        { targetRepo: dir, fuzz: true },
        {
          store,
          logger,
          sonarClient,
          strykerRunner: mockStryker,
          collectFuzzCrashes: async () => [
            {
              crashId: "f-1",
              filePath: "src/pricing-engine.ts",
              functionName: "roundHalfUp",
              startLine: 44,
              endLine: 49,
              shrunkInputJson: "[null]",
              errorSummary: "RangeError: Expected finite number",
            },
          ],
        },
      );

      expect(scan.totalMutants).toBe(5);
      expect(scan.baselineKilled).toBe(2);
      expect(scan.baselineSurvived).toBe(2);
      expect(scan.fuzzCrashesFound).toBe(1);
      expect(scan.seededCount).toBe(3);

      const top = store.getNextQueuedItem("run-scan-1");
      expect(top?.itemId).toBe("f-1");
      expect(top?.sonarHotspot).toBe(true);
      expect(top?.prioritizedBySonar).toBe(true);
      expect(top?.sonarIssueCount).toBe(1);
      expect(computePriorityScore("EqualityOperator", "mutant")).toBe(30);

      const scanLog = fs.readFileSync(logger.logPath, "utf8");
      const scanJsonl = fs.readFileSync(logger.jsonlPath, "utf8");
      expect(scanLog).toContain("SonarQube matched 1/1 target files for prioritization");
      expect(scanLog).toContain("src/pricing-engine.ts");
      expect(scanJsonl).toContain("sonar_triage_matched");

      // Resuming an already-seeded run skips baseline scan.
      const second = await runScanner(
        "run-scan-1",
        { targetRepo: dir, fuzz: false },
        { store, logger, sonarClient, strykerRunner: mockStryker },
      );
      expect(second.seededCount).toBe(0);
    } finally {
      store.close();
    }
  });

  it("normalizes monorepo-prefixed Sonar paths and warns SONAR_TARGET_MISMATCH when zero files match", async () => {
    const baseDir = createTempDir();
    const targetDir = path.join(baseDir, "demo-target");
    fs.mkdirSync(targetDir, { recursive: true });
    const store = new VigilStateStore(path.join(targetDir, ".vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(baseDir, "runs") });

    const mockStryker: StrykerCommandRunner = {
      async run(repoPath, args) {
        if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(repoPath, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };

    try {
      store.createRun({
        runId: "run-norm",
        targetRepo: targetDir,
        baseBranch: "main",
        shiftBranch: "vigil/run-norm",
        configJson: "{}",
      });
      const prefixedSonar = new SonarQubeClient({
        projectKey: "org_demo",
        targetSubdir: "demo-target",
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("/api/issues/search")) {
            return new Response(
              JSON.stringify({
                issues: [{ key: "i1", component: "org_demo:demo-target/src/pricing-engine.ts" }],
              }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              components: [
                {
                  key: "org_demo:demo-target/src/pricing-engine.ts",
                  path: "demo-target/src/pricing-engine.ts",
                  measures: [{ metric: "cognitive_complexity", value: "21" }],
                },
              ],
            }),
            { status: 200 },
          );
        },
      });

      await runScanner(
        "run-norm",
        { targetRepo: targetDir, fuzz: false },
        { store, logger, sonarClient: prefixedSonar, strykerRunner: mockStryker },
      );
      const seeded = store.listWorkItems("run-norm");
      expect(seeded.every((i) => i.prioritizedBySonar && i.sonarIssueCount === 1)).toBe(true);

      // Mismatched project files trigger explicit SONAR_TARGET_MISMATCH warning.
      store.createRun({
        runId: "run-mismatch",
        targetRepo: targetDir,
        baseBranch: "main",
        shiftBranch: "vigil/run-mismatch",
        configJson: "{}",
      });
      const wrongSonar = new SonarQubeClient({
        projectKey: "org_wrong",
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("/api/issues/search")) {
            return new Response(JSON.stringify({ issues: [] }), { status: 200 });
          }
          return new Response(
            JSON.stringify({
              components: [
                { key: "org_wrong:src/completely-unrelated.ts", path: "src/completely-unrelated.ts", measures: [] },
              ],
            }),
            { status: 200 },
          );
        },
      });
      await runScanner(
        "run-mismatch",
        { targetRepo: targetDir, fuzz: false },
        { store, logger, sonarClient: wrongSonar, strykerRunner: mockStryker },
      );
      const mismatchLog = fs.readFileSync(logger.logPath, "utf8");
      expect(mismatchLog).toContain("SONAR_TARGET_MISMATCH");
    } finally {
      store.close();
    }
  });
});
