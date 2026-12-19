import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  defaultCoverageGenerator,
  defaultSonarScannerExecutor,
  resolveSonarScannerJs,
  runShiftSonarQualityGate,
} from "../src/integrations/sonar-gate.js";
import { parseReportTaskTxt, SonarQubeClient } from "../src/integrations/sonarqube.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { writeMorningReports } from "../src/report/generator.js";
import { VigilStateStore } from "../src/state/store.js";
import { ensureShiftBranch, runGit } from "../src/workspace/git.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initGateRepo(): Promise<string> {
  const repo = createTempDir("vigil-gate-repo-");
  await runGit(repo, ["init", "-b", "main"]);
  await runGit(repo, ["config", "user.name", "Vigil Test"]);
  await runGit(repo, ["config", "user.email", "vigil@example.com"]);
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.writeFileSync(path.join(repo, "src", "index.ts"), "export const x = 1;\n", "utf8");
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial"]);
  await ensureShiftBranch(repo, "main", "vigil/run-gate");
  return repo;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("SonarQube Quality Gate Runner", () => {
  it("parses report-task.txt and enforces OK vs ERROR gate states honestly", async () => {
    const parsedTask = parseReportTaskTxt(
      "projectKey=maanuu5_vigil-demo-target\nceTaskId=ce-123\ndashboardUrl=https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target\n",
    );
    expect(parsedTask.ceTaskId).toBe("ce-123");

    const repo = await initGateRepo();
    const stateDir = path.join(repo, ".vigil");
    const runsDir = path.join(repo, "runs");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir });

    try {
      store.createRun({
        runId: "run-gate-ok",
        targetRepo: repo,
        baseBranch: "main",
        shiftBranch: "vigil/run-gate",
        configJson: "{}",
      });
      store.seedWorkItems("run-gate-ok", [
        {
          itemId: "m-1",
          filePath: "src/index.ts",
          mutatorName: "ArithmeticOperator",
          startLine: 1,
          endLine: 1,
          originalCode: "1",
          replacementCode: "2",
          priorityScore: 80,
          sonarHotspot: true,
          sonarHotspotCount: 2,
          sonarIssueCount: 1,
          prioritizedBySonar: true,
        },
        {
          itemId: "m-bug",
          filePath: "src/index.ts",
          mutatorName: "ConditionalExpression",
          startLine: 1,
          endLine: 1,
          originalCode: "true",
          replacementCode: "false",
          priorityScore: 40,
        },
      ]);
      store.updateWorkItem("run-gate-ok", "m-1", {
        status: "killed",
        finalCommitSha: "abc1234",
      });
      store.recordAttempt({
        runId: "run-gate-ok",
        itemId: "m-1",
        attemptNumber: 1,
        diffGuardPassed: true,
        suitePassed: true,
        strykerKilled: true,
        sonarPassed: false,
        sonarStatus: "pending_gate",
      });
      store.recordAttempt({
        runId: "run-gate-ok",
        itemId: "m-bug",
        attemptNumber: 1,
        diffGuardPassed: true,
        suitePassed: false,
        strykerKilled: false,
        sonarPassed: false,
        sonarStatus: "not_run",
        failureReason: "Suspected production bug",
      });

      let pollCount = 0;
      const okClient = new SonarQubeClient({
        projectKey: "maanuu5_vigil-demo-target",
        token: "tok",
        sleepFn: async () => {},
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("/api/ce/task")) {
            pollCount += 1;
            return new Response(
              JSON.stringify({
                task: {
                  id: "ce-ok",
                  status: pollCount === 1 ? "IN_PROGRESS" : "SUCCESS",
                  analysisId: "ax-999",
                },
              }),
              { status: 200 },
            );
          }
          expect(url).toContain("analysisId=ax-999");
          return new Response(
            JSON.stringify({ projectStatus: { status: "OK", conditions: [] } }),
            { status: 200 },
          );
        },
      });

      const okRes = await runShiftSonarQualityGate({
        runId: "run-gate-ok",
        shiftBranch: "vigil/run-gate",
        config: {
          targetRepo: repo,
          stateDir,
          sonarOrg: "maanuu5",
          sonarProject: "maanuu5_vigil-demo-target",
          sonarToken: "tok",
        },
        store,
        logger,
        sonarClient: okClient,
        coverageGenerator: async () => 89.4,
        scannerExecutor: async () => ({
          ok: true,
          reportTaskText: "ceTaskId=ce-ok\ndashboardUrl=https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target\n",
        }),
      });

      expect(okRes.qualityGateStatus).toBe("OK");
      expect(okRes.mergeReady).toBe(true);
      expect(okRes.analysisId).toBe("ax-999");

      const runOk = store.getRun("run-gate-ok");
      expect(runOk?.mergeReady).toBe(true);
      expect(runOk?.sonarAnalysisId).toBe("ax-999");
      expect(runOk?.finalLineCoverage).toBe(89.4);
      expect(store.listAttempts("run-gate-ok", "m-1")[0]?.sonarStatus).toBe("passed");
      expect(store.listAttempts("run-gate-ok", "m-1")[0]?.sonarPassed).toBe(true);
      expect(store.listAttempts("run-gate-ok", "m-bug")[0]?.sonarStatus).toBe("not_run");
      expect(store.listAttempts("run-gate-ok", "m-bug")[0]?.sonarPassed).toBe(false);

      // ERROR gate blocks mergeReady and sets pending kills to gate_failed.
      store.createRun({
        runId: "run-gate-err",
        targetRepo: repo,
        baseBranch: "main",
        shiftBranch: "vigil/run-gate",
        configJson: "{}",
      });
      store.seedWorkItems("run-gate-err", [
        {
          itemId: "m-2",
          filePath: "src/index.ts",
          mutatorName: "BooleanLiteral",
          startLine: 1,
          endLine: 1,
          originalCode: "true",
          replacementCode: "false",
          priorityScore: 50,
        },
      ]);
      store.updateWorkItem("run-gate-err", "m-2", { status: "killed", finalCommitSha: "def5678" });
      store.recordAttempt({
        runId: "run-gate-err",
        itemId: "m-2",
        attemptNumber: 1,
        diffGuardPassed: true,
        suitePassed: true,
        strykerKilled: true,
        sonarPassed: false,
        sonarStatus: "pending_gate",
      });

      const errClient = new SonarQubeClient({
        projectKey: "maanuu5_vigil-demo-target",
        token: "tok",
        fetchFn: async (input) => {
          const url = String(input);
          if (url.includes("/api/ce/task")) {
            return new Response(
              JSON.stringify({ task: { id: "ce-err", status: "SUCCESS", analysisId: "ax-err" } }),
              { status: 200 },
            );
          }
          return new Response(
            JSON.stringify({
              projectStatus: {
                status: "ERROR",
                conditions: [
                  {
                    status: "ERROR",
                    metricKey: "new_coverage",
                    actualValue: "62.0",
                    errorThreshold: "80",
                  },
                ],
              },
            }),
            { status: 200 },
          );
        },
      });

      const errRes = await runShiftSonarQualityGate({
        runId: "run-gate-err",
        shiftBranch: "vigil/run-gate",
        config: {
          targetRepo: repo,
          stateDir,
          sonarOrg: "maanuu5",
          sonarProject: "maanuu5_vigil-demo-target",
          sonarToken: "tok",
        },
        store,
        logger,
        sonarClient: errClient,
        coverageGenerator: async () => 62.0,
        scannerExecutor: async () => ({
          ok: true,
          reportTaskText: "ceTaskId=ce-err\ndashboardUrl=https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target\n",
        }),
      });

      expect(errRes.qualityGateStatus).toBe("ERROR");
      expect(errRes.mergeReady).toBe(false);
      expect(errRes.failingConditions[0]?.metricKey).toBe("new_coverage");
      expect(store.getRun("run-gate-err")?.mergeReady).toBe(false);
      expect(store.listAttempts("run-gate-err", "m-2")[0]?.sonarStatus).toBe("gate_failed");
      expect(store.listAttempts("run-gate-err", "m-2")[0]?.sonarPassed).toBe(false);

      const reports = writeMorningReports({ store, runId: "run-gate-err", runsDir });
      const html = fs.readFileSync(reports.htmlPath, "utf8");
      const md = fs.readFileSync(reports.markdownPath, "utf8");
      expect(html).toContain("DO NOT MERGE YET");
      expect(html).toContain("new_coverage");
      expect(html).toContain("gate_failed");
      expect(html).toContain("https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target");
      expect(md).toContain("DO NOT MERGE YET");
      expect(md).toContain("new_coverage=62.0");

      // Unconfigured and missing-token failure paths preserve mergeReady=false cleanly.
      store.createRun({
        runId: "run-gate-unconf",
        targetRepo: repo,
        baseBranch: "main",
        shiftBranch: "vigil/run-gate",
        configJson: "{}",
      });
      const unconf = await runShiftSonarQualityGate({
        runId: "run-gate-unconf",
        shiftBranch: "vigil/run-gate",
        config: { targetRepo: repo, stateDir },
        store,
        logger,
        sonarClient: new SonarQubeClient(),
      });
      expect(unconf.qualityGateStatus).toBe("UNCONFIGURED");
      expect(unconf.mergeReady).toBe(false);

      const missingTok = await runShiftSonarQualityGate({
        runId: "run-gate-unconf",
        shiftBranch: "vigil/run-gate",
        config: { targetRepo: repo, stateDir, sonarProject: "maanuu5_vigil-demo-target" },
        store,
        logger,
        sonarClient: new SonarQubeClient({ projectKey: "maanuu5_vigil-demo-target" }),
      });
      expect(missingTok.qualityGateStatus).toBe("FAILED_TO_RUN");
      expect(missingTok.mergeReady).toBe(false);

      const scanFail = await runShiftSonarQualityGate({
        runId: "run-gate-unconf",
        shiftBranch: "vigil/run-gate",
        config: {
          targetRepo: repo,
          stateDir,
          sonarProject: "maanuu5_vigil-demo-target",
          sonarToken: "tok",
        },
        store,
        logger,
        sonarClient: new SonarQubeClient({ projectKey: "maanuu5_vigil-demo-target" }),
        coverageGenerator: async () => null,
        scannerExecutor: async () => ({ ok: false, errorReason: "scanner binary failed" }),
      });
      expect(scanFail.qualityGateStatus).toBe("FAILED_TO_RUN");
      expect(scanFail.mergeReady).toBe(false);

      expect(resolveSonarScannerJs(repo)).toContain("sonar-scanner.js");
      expect(await defaultCoverageGenerator(repo)).toBeNull();
      const fakeBinExec = await defaultSonarScannerExecutor({
        worktreePath: path.join(repo, "nonexistent-dir"),
        projectKey: "p",
        sonarToken: "t",
      });
      expect(fakeBinExec.ok).toBe(false);
    } finally {
      store.close();
    }
  }, 40_000);
});
