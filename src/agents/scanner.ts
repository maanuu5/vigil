import path from "node:path";
import type { VigilConfig } from "../config/schema.js";
import {
  defaultCoverageGenerator,
  type CoverageGenerator,
} from "../integrations/sonar-gate.js";
import {
  normalizeSonarPath,
  type FileHotspotMetrics,
  type SonarHotspotReport,
  type SonarQubeClient,
} from "../integrations/sonarqube.js";
import type { NightShiftLogger } from "../logging/logger.js";
import type { VigilStateStore, WorkItemSeed } from "../state/store.js";
import { collectFastCheckCrashes } from "../workspace/fuzzer.js";
import {
  defaultStrykerRunner,
  filterSurvivingMutants,
  runBaseline,
  runDryRun,
  type ParsedMutant,
  type StrykerCommandRunner,
} from "../workspace/stryker.js";

export interface FuzzCrashSeed {
  readonly crashId: string;
  readonly filePath: string;
  readonly functionName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly shrunkInputJson: string;
  readonly errorSummary: string;
}

export type FuzzCrashCollector = (targetRepo: string) => Promise<FuzzCrashSeed[]>;

export interface ScannerDependencies {
  readonly store: VigilStateStore;
  readonly logger: NightShiftLogger;
  readonly sonarClient: SonarQubeClient;
  readonly strykerRunner?: StrykerCommandRunner;
  readonly collectFuzzCrashes?: FuzzCrashCollector;
  readonly collectBaselineCoverage?: CoverageGenerator;
}

export interface ScanResult {
  readonly totalMutants: number;
  readonly baselineKilled: number;
  readonly baselineSurvived: number;
  readonly baselineScore: number;
  readonly seededCount: number;
  readonly fuzzCrashesFound: number;
}

const MUTATOR_WEIGHTS: Record<string, number> = {
  ConditionalExpression: 35,
  EqualityOperator: 30,
  LogicalOperator: 30,
  ArithmeticOperator: 20,
  UnaryOperator: 20,
  BooleanLiteral: 15,
  BlockStatement: 10,
};

function toRelativePosix(targetRepo: string, filePath: string): string {
  const resolved = path.isAbsolute(filePath)
    ? path.relative(targetRepo, filePath)
    : filePath;
  return resolved.replaceAll("\\", "/").replace(/^\.\//, "");
}

function findHotspot(
  hotspots: ReadonlyMap<string, FileHotspotMetrics>,
  relPath: string,
  targetSubdir?: string,
): FileHotspotMetrics | undefined {
  const normTarget = normalizeSonarPath(relPath, targetSubdir);
  const direct = hotspots.get(normTarget) ?? hotspots.get(relPath);
  if (direct) {
    return direct;
  }
  for (const [key, metrics] of hotspots.entries()) {
    const normKey = normalizeSonarPath(key, targetSubdir);
    if (
      normKey === normTarget ||
      normKey.endsWith(`/${normTarget}`) ||
      normTarget.endsWith(`/${normKey}`)
    ) {
      return metrics;
    }
  }
  return undefined;
}

/**
 * Computes item priority using SonarQube hotspot flags, open issue counts, and mutator severity.
 */
export function computePriorityScore(
  mutatorName: string,
  kind: "mutant" | "fuzz_crash",
  hotspot?: FileHotspotMetrics,
): number {
  const hotspotBonus = hotspot?.isHotspot ? 50 : 0;
  const issueBonus = (hotspot?.issueCount ?? 0) * 10;
  const severityWeight =
    kind === "fuzz_crash" ? 45 : (MUTATOR_WEIGHTS[mutatorName] ?? 5);
  return hotspotBonus + issueBonus + severityWeight;
}

function isPrioritizedBySonar(hotspot?: FileHotspotMetrics): boolean {
  if (!hotspot) {
    return false;
  }
  return hotspot.isHotspot || hotspot.issueCount > 0 || hotspot.hotspotCount > 0;
}

function mutantToSeed(
  targetRepo: string,
  mutant: ParsedMutant,
  index: number,
  hotspots: ReadonlyMap<string, FileHotspotMetrics>,
): WorkItemSeed {
  const targetSubdir = path.basename(targetRepo);
  const relPath = toRelativePosix(targetRepo, mutant.filePath);
  const hotspot = findHotspot(hotspots, relPath, targetSubdir);
  return {
    itemId: `m-${index + 1}`,
    kind: "mutant",
    filePath: relPath,
    mutatorName: mutant.mutatorName,
    startLine: mutant.startLine,
    endLine: mutant.endLine,
    startCol: mutant.startCol,
    endCol: mutant.endCol,
    originalCode: mutant.originalCode,
    replacementCode: mutant.replacementCode,
    priorityScore: computePriorityScore(mutant.mutatorName, "mutant", hotspot),
    sonarHotspot: hotspot?.isHotspot ?? false,
    sonarHotspotCount: hotspot?.hotspotCount ?? 0,
    sonarIssueCount: hotspot?.issueCount ?? 0,
    prioritizedBySonar: isPrioritizedBySonar(hotspot),
  };
}

function fuzzCrashToSeed(
  targetRepo: string,
  crash: FuzzCrashSeed,
  hotspots: ReadonlyMap<string, FileHotspotMetrics>,
): WorkItemSeed {
  const targetSubdir = path.basename(targetRepo);
  const relPath = toRelativePosix(targetRepo, crash.filePath);
  const hotspot = findHotspot(hotspots, relPath, targetSubdir);
  return {
    itemId: crash.crashId,
    kind: "fuzz_crash",
    filePath: relPath,
    mutatorName: crash.functionName,
    startLine: crash.startLine,
    endLine: crash.endLine,
    originalCode: crash.shrunkInputJson,
    replacementCode: crash.errorSummary,
    priorityScore: computePriorityScore(crash.functionName, "fuzz_crash", hotspot),
    sonarHotspot: hotspot?.isHotspot ?? false,
    sonarHotspotCount: hotspot?.hotspotCount ?? 0,
    sonarIssueCount: hotspot?.issueCount ?? 0,
    prioritizedBySonar: isPrioritizedBySonar(hotspot),
  };
}

function logSonarTriageMatch(
  runId: string,
  targetRepo: string,
  hotspotReport: SonarHotspotReport,
  allSeeds: readonly WorkItemSeed[],
  logger: NightShiftLogger,
): void {
  if (!hotspotReport.available || allSeeds.length === 0) {
    return;
  }
  const targetSubdir = path.basename(targetRepo);
  const targetFiles = [...new Set(allSeeds.map((s) => normalizeSonarPath(s.filePath, targetSubdir)))];
  const matched: { filePath: string; hotspots: number; issues: number; boost: number }[] = [];

  for (const relFile of targetFiles) {
    const metrics = findHotspot(hotspotReport.files, relFile, targetSubdir);
    if (metrics) {
      const boost = (metrics.isHotspot ? 50 : 0) + metrics.issueCount * 10;
      matched.push({
        filePath: relFile,
        hotspots: metrics.hotspotCount,
        issues: metrics.issueCount,
        boost,
      });
    }
  }

  if (matched.length === 0) {
    logger.log({
      runId,
      agent: "triage",
      event: "sonar_target_mismatch",
      message: `SONAR_TARGET_MISMATCH: SonarQube returned ${hotspotReport.files.size} file(s), but 0 matched target files (${targetFiles.slice(0, 5).join(", ")})`,
      details: {
        sonarFileCount: hotspotReport.files.size,
        sampleTargetFiles: targetFiles.slice(0, 5),
      },
    });
    return;
  }

  const summaryList = matched
    .map((m) => `${m.filePath}(hotspots=${m.hotspots}, issues=${m.issues}, +${m.boost}pt)`)
    .join(", ");
  logger.log({
    runId,
    agent: "triage",
    event: "sonar_triage_matched",
    message: `SonarQube matched ${matched.length}/${targetFiles.length} target files for prioritization: ${summaryList}`,
    details: { matchedFiles: matched },
  });
}

/**
 * Runs baseline Stryker dry-run + incremental scan, enriches with SonarQube hotspots,
 * optionally runs fast-check property fuzzing, and seeds the SQLite work queue.
 */
export async function runScanner(
  runId: string,
  config: Pick<VigilConfig, "targetRepo" | "fuzz">,
  deps: ScannerDependencies,
): Promise<ScanResult> {
  const existingItems = deps.store.listWorkItems(runId);
  if (existingItems.length > 0) {
    const run = deps.store.getRun(runId);
    deps.logger.log({
      runId,
      agent: "scanner",
      event: "scan_skipped_resume",
      message: `resuming existing queue with ${existingItems.length} items (skipping baseline scan)`,
    });
    return {
      totalMutants: run?.totalMutants ?? existingItems.length,
      baselineKilled: run?.baselineKilled ?? 0,
      baselineSurvived: run?.baselineSurvived ?? existingItems.length,
      baselineScore: run?.baselineScore ?? 0,
      seededCount: 0,
      fuzzCrashesFound: run?.fuzzCrashesFound ?? 0,
    };
  }

  const strykerRunner = deps.strykerRunner ?? defaultStrykerRunner;
  deps.logger.log({
    runId,
    agent: "scanner",
    event: "dry_run_start",
    message: `verifying baseline test suite in ${path.basename(config.targetRepo)}`,
  });
  await runDryRun(config.targetRepo, strykerRunner);

  const hotspotReport = await deps.sonarClient.fetchFileHotspots();
  if (hotspotReport.available) {
    deps.logger.log({
      runId,
      agent: "scanner",
      event: "sonar_hotspots_loaded",
      message: `loaded SonarQube hotspot metrics for ${hotspotReport.files.size} files`,
    });
  }

  const baselineCoverageFn = deps.collectBaselineCoverage ?? defaultCoverageGenerator;
  const baselineLineCoverage = await baselineCoverageFn(config.targetRepo);

  const baseline = await runBaseline(config.targetRepo, strykerRunner, true);
  const surviving = filterSurvivingMutants(baseline);
  const mutantSeeds = surviving.map((m, idx) =>
    mutantToSeed(config.targetRepo, m, idx, hotspotReport.files),
  );

  let fuzzCrashes: FuzzCrashSeed[] = [];
  if (config.fuzz) {
    const collect =
      deps.collectFuzzCrashes ?? ((repoPath: string) => collectFastCheckCrashes(repoPath));
    fuzzCrashes = await collect(config.targetRepo);
  }
  const fuzzSeeds = fuzzCrashes.map((c) =>
    fuzzCrashToSeed(config.targetRepo, c, hotspotReport.files),
  );

  const allSeeds = [...mutantSeeds, ...fuzzSeeds];
  logSonarTriageMatch(runId, config.targetRepo, hotspotReport, allSeeds, deps.logger);
  const seededCount = deps.store.seedWorkItems(runId, allSeeds);

  deps.store.updateRunMetrics(runId, {
    baselineScore: baseline.mutationScore,
    ...(baselineLineCoverage !== null ? { baselineLineCoverage } : {}),
    baselineKilled: baseline.killed + baseline.timeout,
    baselineSurvived: baseline.survived + baseline.noCoverage,
    totalMutants: baseline.totalMutants,
    fuzzCrashesFound: fuzzSeeds.length,
  });

  deps.logger.log({
    runId,
    agent: "scanner",
    event: "scan_complete",
    message: `baseline score=${baseline.mutationScore}% (${surviving.length} surviving mutants, ${fuzzSeeds.length} fuzz crashes, ${seededCount} queued)`,
    details: {
      mutationScore: baseline.mutationScore,
      survivingMutants: surviving.length,
      fuzzCrashes: fuzzSeeds.length,
      seededCount,
    },
  });

  return {
    totalMutants: baseline.totalMutants,
    baselineKilled: baseline.killed + baseline.timeout,
    baselineSurvived: baseline.survived + baseline.noCoverage,
    baselineScore: baseline.mutationScore,
    seededCount,
    fuzzCrashesFound: fuzzSeeds.length,
  };
}
