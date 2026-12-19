import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import type { VigilConfig } from "../config/schema.js";
import type { NightShiftLogger } from "../logging/logger.js";
import type {
  SonarGateExecutionStatus,
  VigilStateStore,
} from "../state/store.js";
import { createWorktree, removeWorktree, runGit } from "../workspace/git.js";
import {
  parseReportTaskTxt,
  type QualityGateCondition,
  type SonarQubeClient,
} from "./sonarqube.js";

const execFileAsync = promisify(execFile);

export interface SonarScannerExecutionResult {
  readonly ok: boolean;
  readonly reportTaskText?: string;
  readonly errorReason?: string;
}

export type SonarScannerExecutor = (params: {
  readonly worktreePath: string;
  readonly projectKey: string;
  readonly sonarOrg?: string;
  readonly sonarToken: string;
  readonly commitSha?: string;
}) => Promise<SonarScannerExecutionResult>;

export type CoverageGenerator = (worktreePath: string) => Promise<number | null>;

export interface ShiftSonarGateResult {
  readonly executed: boolean;
  readonly qualityGateStatus: SonarGateExecutionStatus;
  readonly mergeReady: boolean;
  readonly analysisId?: string;
  readonly ceTaskId?: string;
  readonly commitSha?: string;
  readonly dashboardUrl?: string;
  readonly failingConditions: readonly QualityGateCondition[];
  readonly summary: string;
}

function resolvePkgEntry(
  startDir: string,
  pkgParts: readonly string[],
  fallbackRelBin: string,
): string | undefined {
  let cursor = path.resolve(startDir);
  for (;;) {
    const pkgJson = path.join(cursor, "node_modules", ...pkgParts, "package.json");
    if (fs.existsSync(pkgJson)) {
      const parsed = JSON.parse(fs.readFileSync(pkgJson, "utf8")) as {
        bin?: string | Record<string, string>;
      };
      const firstBin =
        typeof parsed.bin === "string"
          ? parsed.bin
          : parsed.bin
            ? Object.values(parsed.bin)[0]
            : undefined;
      return path.resolve(path.dirname(pkgJson), firstBin ?? fallbackRelBin);
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      return undefined;
    }
    cursor = parent;
  }
}

export function resolveSonarScannerJs(worktreePath: string): string | undefined {
  const fromWorktree = resolvePkgEntry(worktreePath, ["@sonar", "scan"], "bin/sonar-scanner.js");
  if (fromWorktree) {
    return fromWorktree;
  }
  const vigilRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  return resolvePkgEntry(vigilRoot, ["@sonar", "scan"], "bin/sonar-scanner.js");
}

/**
 * Runs Vitest with v8 + lcov coverage inside the gate worktree so SonarCloud receives updated shift coverage.
 */
export const defaultCoverageGenerator: CoverageGenerator = async (worktreePath) => {
  const vitestBin = resolvePkgEntry(worktreePath, ["vitest"], "vitest.mjs");
  if (!vitestBin) {
    return null;
  }
  try {
    await execFileAsync(
      process.execPath,
      [vitestBin, "run", "--coverage", "--coverage.reporter=lcov", "--coverage.reporter=json-summary"],
      {
        cwd: worktreePath,
        timeout: 120_000,
        maxBuffer: 10 * 1024 * 1024,
      },
    );
    const summaryPath = path.join(worktreePath, "coverage", "coverage-summary.json");
    if (!fs.existsSync(summaryPath)) {
      return null;
    }
    const parsed = JSON.parse(fs.readFileSync(summaryPath, "utf8")) as {
      total?: { lines?: { pct?: number } };
    };
    const pct = parsed.total?.lines?.pct;
    return typeof pct === "number" && Number.isFinite(pct) ? pct : null;
  } catch {
    return null;
  }
};

/**
 * Runs `@sonar/scan` (or system `sonar-scanner`) inside the checked-out shift worktree with SONAR_TOKEN passed via env.
 */
export const defaultSonarScannerExecutor: SonarScannerExecutor = async (params) => {
  const lcovPath = path.join(params.worktreePath, "coverage", "lcov.info");
  const hasLcov = fs.existsSync(lcovPath);
  const args = [
    `-Dsonar.projectKey=${params.projectKey}`,
    ...(params.sonarOrg ? [`-Dsonar.organization=${params.sonarOrg}`] : []),
    "-Dsonar.working.directory=.scannerwork",
    ...(params.commitSha ? [`-Dsonar.scm.revision=${params.commitSha}`] : []),
    ...(hasLcov
      ? [
          "-Dsonar.javascript.lcov.reportPaths=coverage/lcov.info",
          "-Dsonar.typescript.lcov.reportPaths=coverage/lcov.info",
        ]
      : []),
  ];

  const env = {
    ...process.env,
    SONAR_TOKEN: params.sonarToken,
  };

  const scannerJs = resolveSonarScannerJs(params.worktreePath);
  const command = scannerJs ? process.execPath : "sonar-scanner";
  const finalArgs = scannerJs ? [scannerJs, ...args] : args;

  try {
    await execFileAsync(command, finalArgs, {
      cwd: params.worktreePath,
      env,
      timeout: 180_000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const reportPath = path.join(params.worktreePath, ".scannerwork", "report-task.txt");
    if (!fs.existsSync(reportPath)) {
      return {
        ok: false,
        errorReason: "sonar-scanner completed without writing .scannerwork/report-task.txt",
      };
    }
    return {
      ok: true,
      reportTaskText: fs.readFileSync(reportPath, "utf8"),
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errorReason: `sonar-scanner execution failed: ${msg}`,
    };
  }
};

function recordUnreadyGate(params: {
  readonly store: VigilStateStore;
  readonly logger: NightShiftLogger;
  readonly runId: string;
  readonly status: SonarGateExecutionStatus;
  readonly dashboardUrl?: string;
  readonly commitSha?: string;
  readonly summary: string;
}): ShiftSonarGateResult {
  params.store.finalizeSonarGate(params.runId, {
    qualityGateStatus: params.status,
    dashboardUrl: params.dashboardUrl,
    commitSha: params.commitSha,
    mergeReady: false,
  });
  params.logger.log({
    runId: params.runId,
    agent: "verifier",
    event: "sonar_gate_failed_to_run",
    message: params.summary,
  });
  return {
    executed: params.status !== "UNCONFIGURED",
    qualityGateStatus: params.status,
    mergeReady: false,
    dashboardUrl: params.dashboardUrl,
    commitSha: params.commitSha,
    failingConditions: [],
    summary: params.summary,
  };
}

/**
 * Checks out the final shift branch cleanly, runs sonar-scanner + Compute Engine polling,
 * queries `/api/qualitygates/project_status?analysisId=...`, and commits true merge-readiness to SQLite.
 */
export async function runShiftSonarQualityGate(params: {
  readonly runId: string;
  readonly shiftBranch: string;
  readonly config: Pick<
    VigilConfig,
    "targetRepo" | "stateDir" | "sonarOrg" | "sonarProject" | "sonarToken"
  >;
  readonly store: VigilStateStore;
  readonly logger: NightShiftLogger;
  readonly sonarClient: SonarQubeClient;
  readonly scannerExecutor?: SonarScannerExecutor;
  readonly coverageGenerator?: CoverageGenerator;
}): Promise<ShiftSonarGateResult> {
  const { runId, shiftBranch, config, store, logger, sonarClient } = params;
  const dashboardUrl = sonarClient.getDashboardUrl(config.sonarProject);

  if (!config.sonarProject) {
    return recordUnreadyGate({
      store,
      logger,
      runId,
      status: "UNCONFIGURED",
      summary: "TARGET_SONAR_PROJECT_KEY unset; Quality Gate skipped and mergeBlocked=true",
    });
  }

  if (!config.sonarToken) {
    return recordUnreadyGate({
      store,
      logger,
      runId,
      status: "FAILED_TO_RUN",
      dashboardUrl,
      summary: "SONARQUBE_TOKEN missing; cannot execute Quality Gate scan on shift branch",
    });
  }

  const gateWorktreeBase = path.join(config.stateDir, "worktrees", ".sonar-gate");
  const gateWorktree = await createWorktree(config.targetRepo, gateWorktreeBase, shiftBranch);

  try {
    const headOut = await runGit(gateWorktree, ["rev-parse", "HEAD"]);
    const commitSha = headOut.stdout.trim();

    const genCoverage = params.coverageGenerator ?? defaultCoverageGenerator;
    const finalLineCoverage = await genCoverage(gateWorktree);
    if (finalLineCoverage !== null) {
      store.updateRunMetrics(runId, { finalLineCoverage });
    }

    const executeScanner = params.scannerExecutor ?? defaultSonarScannerExecutor;
    const scanOut = await executeScanner({
      worktreePath: gateWorktree,
      projectKey: config.sonarProject,
      sonarOrg: config.sonarOrg,
      sonarToken: config.sonarToken,
      commitSha,
    });

    if (!scanOut.ok || !scanOut.reportTaskText) {
      return recordUnreadyGate({
        store,
        logger,
        runId,
        status: "FAILED_TO_RUN",
        dashboardUrl,
        commitSha,
        summary: scanOut.errorReason ?? "sonar-scanner failed without report-task output",
      });
    }

    const taskInfo = parseReportTaskTxt(scanOut.reportTaskText);
    if (!taskInfo.ceTaskId) {
      return recordUnreadyGate({
        store,
        logger,
        runId,
        status: "FAILED_TO_RUN",
        dashboardUrl: taskInfo.dashboardUrl ?? dashboardUrl,
        commitSha,
        summary: "report-task.txt missing ceTaskId",
      });
    }

    const ceResult = await sonarClient.pollCeTask(taskInfo.ceTaskId);
    if (ceResult.status !== "SUCCESS" || !ceResult.analysisId) {
      return recordUnreadyGate({
        store,
        logger,
        runId,
        status: "FAILED_TO_RUN",
        dashboardUrl: taskInfo.dashboardUrl ?? dashboardUrl,
        commitSha,
        summary: ceResult.errorMessage ?? `SonarQube CE task ended with status=${ceResult.status}`,
      });
    }

    const qg = await sonarClient.fetchQualityGateByAnalysisId(ceResult.analysisId);
    const gateStatus: SonarGateExecutionStatus =
      qg.status === "UNKNOWN" ? "FAILED_TO_RUN" : qg.status;
    const mergeReady = gateStatus === "OK";
    const failingConditions = qg.failingConditions ?? [];
    const finalUrl = qg.dashboardUrl ?? taskInfo.dashboardUrl ?? dashboardUrl;

    store.finalizeSonarGate(runId, {
      qualityGateStatus: gateStatus,
      analysisId: ceResult.analysisId,
      ceTaskId: taskInfo.ceTaskId,
      failingConditions,
      dashboardUrl: finalUrl,
      commitSha,
      mergeReady,
    });

    const summary = mergeReady
      ? `SonarQube Quality Gate OK (analysis=${ceResult.analysisId}, commit=${commitSha.slice(0, 7)}, mergeReady=true)`
      : `SonarQube Quality Gate ${gateStatus} (analysis=${ceResult.analysisId}, failing=${failingConditions.map((c) => c.metricKey).join(",") || "unknown"}, mergeReady=false)`;

    logger.log({
      runId,
      agent: "verifier",
      event: mergeReady ? "sonar_gate_passed" : "sonar_gate_failed",
      commitSha,
      message: summary,
      details: {
        qualityGateStatus: gateStatus,
        analysisId: ceResult.analysisId,
        ceTaskId: taskInfo.ceTaskId,
        failingConditions,
        mergeReady,
      },
    });

    return {
      executed: true,
      qualityGateStatus: gateStatus,
      mergeReady,
      analysisId: ceResult.analysisId,
      ceTaskId: taskInfo.ceTaskId,
      commitSha,
      dashboardUrl: finalUrl,
      failingConditions,
      summary,
    };
  } finally {
    await removeWorktree(config.targetRepo, gateWorktree);
  }
}
