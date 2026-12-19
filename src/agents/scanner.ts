import path from "node:path";
import type { VigilConfig } from "../config/schema.js";
import type { FileHotspotMetrics, SonarQubeClient } from "../integrations/sonarqube.js";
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
): FileHotspotMetrics | undefined {
  const direct = hotspots.get(relPath);
  if (direct) {
    return direct;
  }
  for (const [key, metrics] of hotspots.entries()) {
    if (key.endsWith(`/${relPath}`) || relPath.endsWith(`/${key}`)) {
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

function mutantToSeed(
  targetRepo: string,
  mutant: ParsedMutant,
  index: number,
  hotspots: ReadonlyMap<string, FileHotspotMetrics>,
): WorkItemSeed {
  const relPath = toRelativePosix(targetRepo, mutant.filePath);
  const hotspot = findHotspot(hotspots, relPath);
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
  };
}

function fuzzCrashToSeed(
  targetRepo: string,
  crash: FuzzCrashSeed,
  hotspots: ReadonlyMap<string, FileHotspotMetrics>,
): WorkItemSeed {
  const relPath = toRelativePosix(targetRepo, crash.filePath);
  const hotspot = findHotspot(hotspots, relPath);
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
  };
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
  const seededCount = deps.store.seedWorkItems(runId, allSeeds);

  deps.store.updateRunMetrics(runId, {
    baselineScore: baseline.mutationScore,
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
