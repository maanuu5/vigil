import fs from "node:fs";
import path from "node:path";
import type { NightShiftLogger, ShiftLogEntry } from "../logging/logger.js";
import type {
  AttemptRecord,
  AttemptSonarStatus,
  CrashEventRecord,
  RunSummary,
  ShiftRunRecord,
  VigilStateStore,
  WorkItemRecord,
} from "../state/store.js";
import { redactRepoPaths } from "../workspace/git.js";
import { stripAnsiCodes } from "./edition/escape.js";
import { renderBroadsheetHtml } from "./edition/render.js";
import { renderMarkdownReport } from "./markdown.js";

export type QualityGateBadgeStatus = "PASSED" | "FAILED" | "UNCONFIGURED";

export interface EscalatedItemDetail {
  readonly item: WorkItemRecord;
  readonly attempts: readonly AttemptRecord[];
}

export interface RateLimitSummary {
  readonly rateLimitBackoffs: number;
  readonly providerFailovers: number;
  readonly events: readonly ShiftLogEntry[];
}

export interface SonarTriageFileBreakdown {
  readonly filePath: string;
  readonly hotspotCount: number;
  readonly issueCount: number;
  readonly totalItems: number;
  readonly killedItems: number;
}

export interface SonarGateConditionView {
  readonly metricKey: string;
  readonly status: string;
  readonly actualValue?: string;
  readonly errorThreshold?: string;
}

export interface SonarGateDetail {
  readonly status: string;
  readonly mergeReady: boolean | null;
  readonly analysisId: string | null;
  readonly ceTaskId: string | null;
  readonly commitSha: string | null;
  readonly checkedAt: string | null;
  readonly dashboardUrl: string | null;
  readonly failingConditions: readonly SonarGateConditionView[];
}

export interface ProviderExhaustionView {
  readonly id: string;
  readonly model: string;
  readonly exhausted: boolean;
  readonly exhaustedAt: string | null;
  readonly exhaustionReason: string | null;
}

export interface MorningReportData {
  readonly run: ShiftRunRecord;
  readonly summary: RunSummary;
  readonly sonarQualityGate: QualityGateBadgeStatus;
  readonly sonarGateDetail: SonarGateDetail;
  readonly sonarTriageFiles: readonly SonarTriageFileBreakdown[];
  readonly itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>;
  readonly providerExhaustions: readonly ProviderExhaustionView[];
  readonly headline: string;
  readonly executiveDeck: string;
  readonly moduleBreakdown: readonly { readonly filePath: string; readonly count: number }[];
  readonly publishedAtIso: string;
  readonly publishedLabel: string;
  readonly durationMs: number;
  readonly durationLabel: string;
  readonly costUsd: number;
  readonly costLabel: string;
  readonly baselineScore: number;
  readonly finalScore: number;
  readonly scoreDelta: number;
  readonly baselineLineCoverage: number | null;
  readonly finalLineCoverage: number | null;
  readonly killedMutants: readonly WorkItemRecord[];
  readonly fuzzFixes: readonly WorkItemRecord[];
  readonly escalatedItems: readonly EscalatedItemDetail[];
  readonly equivalentItems: readonly WorkItemRecord[];
  readonly bugSuspectedItems: readonly WorkItemRecord[];
  readonly crashEvents: readonly CrashEventRecord[];
  readonly rateLimits: RateLimitSummary;
  readonly timelineEvents: readonly ShiftLogEntry[];
  readonly fuzzEnabled: boolean;
  readonly mergeCommand: string;
}

export interface CompileReportOptions {
  readonly store: VigilStateStore;
  readonly runId: string;
  readonly runsDir: string;
  readonly sonarQualityGate?: QualityGateBadgeStatus;
  readonly costUsd?: number;
  readonly now?: Date;
}

export interface WriteReportsResult {
  readonly data: MorningReportData;
  readonly markdownPath: string;
  readonly htmlPath: string;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function formatDurationLabel(ms: number): string {
  const safeMs = Math.max(0, Math.round(ms));
  const totalSec = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  if (mins > 0) {
    return `${mins}m ${secs}s`;
  }
  return `${secs}s`;
}

function formatClockTime(date: Date): string {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function parseJsonlLine(line: string): ShiftLogEntry | undefined {
  const trimmed = line.trim();
  if (trimmed.length === 0) {
    return undefined;
  }
  try {
    const parsed = JSON.parse(trimmed) as Partial<ShiftLogEntry>;
    if (typeof parsed.ts === "string" && typeof parsed.event === "string") {
      return {
        ts: parsed.ts,
        runId: typeof parsed.runId === "string" ? parsed.runId : "",
        agent: parsed.agent ?? "system",
        event: parsed.event,
        itemId: parsed.itemId,
        durationMs: parsed.durationMs,
        tokens: parsed.tokens,
        commitSha: parsed.commitSha,
        details: parsed.details,
        message: typeof parsed.message === "string" ? parsed.message : parsed.event,
      };
    }
    return undefined;
  } catch (error) {
    void error;
    return undefined;
  }
}

function readTimelineEvents(runsDir: string, runId: string): ShiftLogEntry[] {
  const jsonlPath = path.join(runsDir, "night-shift.jsonl");
  if (!fs.existsSync(jsonlPath)) {
    return [];
  }
  const raw = fs.readFileSync(jsonlPath, "utf8");
  const allEntries: ShiftLogEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    const parsed = parseJsonlLine(line);
    if (parsed && (parsed.runId === "" || parsed.runId === runId)) {
      allEntries.push(parsed);
    }
  }
  return allEntries;
}

function readFuzzFlag(configJson: string): boolean {
  try {
    const parsed = JSON.parse(configJson) as { fuzz?: unknown };
    return parsed.fuzz === true;
  } catch (error) {
    void error;
    return false;
  }
}

function computeModuleBreakdown(
  resolvedItems: readonly WorkItemRecord[],
): { readonly filePath: string; readonly count: number }[] {
  const counts = new Map<string, number>();
  for (const item of resolvedItems) {
    counts.set(item.filePath, (counts.get(item.filePath) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([filePath, count]) => ({ filePath, count }))
    .sort((a, b) => b.count - a.count || a.filePath.localeCompare(b.filePath));
}

function parseJsonArray<T>(raw: string | null): T[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function buildSonarTriageBreakdown(
  items: readonly WorkItemRecord[],
): SonarTriageFileBreakdown[] {
  const byFile = new Map<
    string,
    { hotspotCount: number; issueCount: number; totalItems: number; killedItems: number }
  >();
  for (const item of items) {
    if (!item.prioritizedBySonar && !item.sonarHotspot) {
      continue;
    }
    const existing = byFile.get(item.filePath) ?? {
      hotspotCount: 0,
      issueCount: 0,
      totalItems: 0,
      killedItems: 0,
    };
    existing.hotspotCount = Math.max(
      existing.hotspotCount,
      item.sonarHotspotCount || (item.sonarHotspot ? 1 : 0),
    );
    existing.issueCount = Math.max(existing.issueCount, item.sonarIssueCount);
    existing.totalItems += 1;
    if (item.status === "killed") {
      existing.killedItems += 1;
    }
    byFile.set(item.filePath, existing);
  }
  return [...byFile.entries()]
    .map(([filePath, stats]) => ({ filePath, ...stats }))
    .sort(
      (a, b) =>
        b.hotspotCount + b.issueCount - (a.hotspotCount + a.issueCount) ||
        b.killedItems - a.killedItems ||
        a.filePath.localeCompare(b.filePath),
    );
}

function buildItemSonarStatusMap(
  attempts: readonly AttemptRecord[],
): Map<string, AttemptSonarStatus> {
  const statuses = new Map<string, AttemptSonarStatus>();
  for (const attempt of attempts) {
    statuses.set(attempt.itemId, attempt.sonarStatus);
  }
  return statuses;
}

function deriveGateBadgeFromRun(
  run: ShiftRunRecord,
  override?: QualityGateBadgeStatus,
): QualityGateBadgeStatus {
  if (override) {
    return override;
  }
  if (run.sonarGateStatus === "OK") {
    return "PASSED";
  }
  if (
    run.sonarGateStatus === "ERROR" ||
    run.sonarGateStatus === "WARN" ||
    run.sonarGateStatus === "FAILED_TO_RUN"
  ) {
    return "FAILED";
  }
  return "UNCONFIGURED";
}

function buildExecutiveDeck(params: {
  readonly run: ShiftRunRecord;
  readonly summary: RunSummary;
  readonly durationLabel: string;
  readonly baselineScore: number;
  readonly finalScore: number;
  readonly rateBackoffs: number;
}): string {
  const totalFixed = params.summary.killedMutants + params.summary.coveredFuzzCrashes;
  const repoName = path.basename(params.run.targetRepo);
  const parts = [
    `Over a ${params.durationLabel} unattended shift on ${repoName}, Vigil instrumented ${params.run.totalMutants} logic faults and ${params.run.fuzzCrashesFound} edge-case input crashes.`,
    totalFixed > 0
      ? `The agents authored and proved ${totalFixed} new unit tests (lifting mutation score from ${params.baselineScore.toFixed(1)}% to ${params.finalScore.toFixed(1)}%), quarantined ${params.summary.bugSuspected} suspected source bugs for review, and handled ${params.rateBackoffs} API rate-limit pauses without touching main.`
      : `Vigil filtered ${params.summary.equivalent} equivalent mutations, quarantined ${params.summary.bugSuspected} suspected source bugs for human review, and preserved clean branch state without modifying production code.`,
  ];
  return parts.join(" ");
}

function formatModuleBannerName(filePath: string): string {
  const base = path.basename(filePath, path.extname(filePath));
  return base.replaceAll(/[-_]+/g, " ").toUpperCase();
}

function buildHeadline(
  summary: RunSummary,
  scoreDelta: number,
  topModule: { readonly filePath: string; readonly count: number } | undefined,
): string {
  const totalFixed = summary.killedMutants + summary.coveredFuzzCrashes;
  if (totalFixed === 0) {
    return "OVERNIGHT SHIFT COMPLETE; 0 SURVIVING MUTANTS RESOLVED";
  }
  const deltaText = scoreDelta > 0 ? `+${scoreDelta.toFixed(1)}%` : `${scoreDelta.toFixed(1)}%`;
  if (topModule) {
    const moduleLabel = formatModuleBannerName(topModule.filePath);
    return `${totalFixed} TEST GAPS RESOLVED OVERNIGHT; ${moduleLabel} HARDENED (${deltaText} SCORE)`;
  }
  return `${totalFixed} SURVIVING ITEMS RESOLVED OVERNIGHT (${deltaText} MUTATION SCORE)`;
}

function computeScores(run: ShiftRunRecord, summary: RunSummary): {
  readonly baselineScore: number;
  readonly finalScore: number;
  readonly scoreDelta: number;
} {
  const baselineScore =
    run.baselineScore ??
    (run.totalMutants > 0 ? roundOneDecimal((run.baselineKilled / run.totalMutants) * 100) : 0);
  const effectiveKilled = run.baselineKilled + summary.killedMutants;
  const computedFinal =
    run.finalScore ??
    (run.totalMutants > 0 ? roundOneDecimal((effectiveKilled / run.totalMutants) * 100) : baselineScore);
  const finalScore = Math.min(100, computedFinal);
  return {
    baselineScore,
    finalScore,
    scoreDelta: roundOneDecimal(finalScore - baselineScore),
  };
}

function isDistinctProviderSwitch(message: string): boolean {
  const arrowIdx = message.indexOf(" -> ");
  if (arrowIdx < 0) {
    return true;
  }
  const before = message.slice(0, arrowIdx).trim().split(/\s+/).pop() ?? "";
  const after = message.slice(arrowIdx + 4).trim().split(/[\s(]/)[0] ?? "";
  return before !== after;
}

function summarizeRateLimits(events: readonly ShiftLogEntry[]): RateLimitSummary {
  const rateEvents: ShiftLogEntry[] = [];
  let rateLimitBackoffs = 0;
  let providerFailovers = 0;
  for (const entry of events) {
    if (
      entry.event === "rate_limit_wait" ||
      entry.event === "provider_failover" ||
      entry.event === "rate_limit_failover"
    ) {
      rateEvents.push(entry);
    }
    if (entry.event === "rate_limit_wait") {
      rateLimitBackoffs += 1;
    } else if (entry.event === "provider_failover") {
      providerFailovers += 1;
    } else if (entry.event === "rate_limit_failover") {
      rateLimitBackoffs += 1;
      if (isDistinctProviderSwitch(entry.message)) {
        providerFailovers += 1;
      }
    }
  }
  return {
    rateLimitBackoffs,
    providerFailovers,
    events: rateEvents,
  };
}

function sanitizeReportText(text: string, targetRepo: string, runsDir: string): string {
  let cleaned = stripAnsiCodes(text);
  cleaned = redactRepoPaths(cleaned, targetRepo);
  cleaned = redactRepoPaths(cleaned, path.dirname(targetRepo));
  cleaned = redactRepoPaths(cleaned, path.dirname(runsDir));
  return cleaned;
}

function sanitizeOptionalText(
  text: string | null,
  targetRepo: string,
  runsDir: string,
): string | null {
  return text === null ? null : sanitizeReportText(text, targetRepo, runsDir);
}

/**
 * Compiles durable SQLite state and structured JSONL logs into a deterministic report model.
 */
export function compileMorningReportData(options: CompileReportOptions): MorningReportData {
  const run = options.store.getRun(options.runId);
  if (!run) {
    throw new Error(`Cannot generate report: run ${options.runId} not found`);
  }

  const now = options.now ?? new Date();
  const summary = options.store.getRunSummary(options.runId);
  const items = options.store.listWorkItems(options.runId).map((item) => ({
    ...item,
    escalationReason: sanitizeOptionalText(item.escalationReason, run.targetRepo, options.runsDir),
    triageRationale: sanitizeOptionalText(item.triageRationale, run.targetRepo, options.runsDir),
  }));
  const attempts = options.store.listAttempts(options.runId).map((attempt) => ({
    ...attempt,
    failureReason: sanitizeOptionalText(attempt.failureReason, run.targetRepo, options.runsDir),
  }));
  const crashEvents = options.store.listCrashEvents(options.runId);
  const timelineEvents = readTimelineEvents(options.runsDir, options.runId).map((entry) => ({
    ...entry,
    message: sanitizeReportText(entry.message, run.targetRepo, options.runsDir),
  }));

  const attemptsByItem = new Map<string, AttemptRecord[]>();
  for (const attempt of attempts) {
    const list = attemptsByItem.get(attempt.itemId) ?? [];
    list.push(attempt);
    attemptsByItem.set(attempt.itemId, list);
  }

  const killedMutants = items.filter((i) => i.status === "killed" && i.kind === "mutant");
  const fuzzFixes = items.filter((i) => i.status === "killed" && i.kind === "fuzz_crash");
  const equivalentItems = items.filter((i) => i.status === "equivalent");
  const bugSuspectedItems = items.filter((i) => i.status === "bug_suspected");
  const escalatedItems: EscalatedItemDetail[] = items
    .filter((i) => i.status === "escalated")
    .map((item) => ({ item, attempts: attemptsByItem.get(item.itemId) ?? [] }));

  const scores = computeScores(run, summary);
  const moduleBreakdown = computeModuleBreakdown([...killedMutants, ...fuzzFixes]);
  const topModule = moduleBreakdown[0];
  const startMs = Date.parse(run.startedAt);
  const endMs = run.finishedAt ? Date.parse(run.finishedAt) : now.getTime();
  const durationMs = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, endMs - startMs) : 0;
  const durationLabel = formatDurationLabel(durationMs);
  const costUsd = options.costUsd ?? 0;
  const rateLimits = summarizeRateLimits(timelineEvents);
  const resolvedBadge = deriveGateBadgeFromRun(run, options.sonarQualityGate);
  const sonarGateDetail: SonarGateDetail = {
    status: run.sonarGateStatus ?? resolvedBadge,
    mergeReady: run.mergeReady,
    analysisId: run.sonarAnalysisId,
    ceTaskId: run.sonarCeTaskId,
    commitSha: run.sonarCommitSha,
    checkedAt: run.sonarCheckedAt,
    dashboardUrl: run.sonarDashboardUrl,
    failingConditions: parseJsonArray<SonarGateConditionView>(run.sonarGateConditionsJson),
  };

  return {
    run,
    summary,
    sonarQualityGate: resolvedBadge,
    sonarGateDetail,
    sonarTriageFiles: buildSonarTriageBreakdown(items),
    itemSonarStatuses: buildItemSonarStatusMap(attempts),
    providerExhaustions: parseJsonArray<ProviderExhaustionView>(run.providerExhaustionJson),
    headline: buildHeadline(summary, scores.scoreDelta, topModule),
    executiveDeck: buildExecutiveDeck({
      run,
      summary,
      durationLabel,
      baselineScore: scores.baselineScore,
      finalScore: scores.finalScore,
      rateBackoffs: rateLimits.rateLimitBackoffs,
    }),
    moduleBreakdown,
    publishedAtIso: now.toISOString(),
    publishedLabel: formatClockTime(now),
    durationMs,
    durationLabel,
    costUsd,
    costLabel: costUsd === 0 ? "$0.00 (FREE TIER)" : `$${costUsd.toFixed(4)}`,
    baselineScore: scores.baselineScore,
    finalScore: scores.finalScore,
    scoreDelta: scores.scoreDelta,
    baselineLineCoverage: run.baselineLineCoverage,
    finalLineCoverage: run.finalLineCoverage,
    killedMutants,
    fuzzFixes,
    escalatedItems,
    equivalentItems,
    bugSuspectedItems,
    crashEvents,
    rateLimits,
    timelineEvents,
    fuzzEnabled: readFuzzFlag(run.configJson) || run.fuzzCrashesFound > 0 || fuzzFixes.length > 0,
    mergeCommand: `git merge --no-ff ${run.shiftBranch}`,
  };
}

function writeFileAtomically(filePath: string, content: string): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.tmp`;
  fs.writeFileSync(tempPath, content, "utf8");
  fs.renameSync(tempPath, filePath);
}

/**
 * Generates and atomically writes both runs/morning-report.md and runs/morning-edition.html.
 */
export function writeMorningReports(
  options: CompileReportOptions & { readonly logger?: NightShiftLogger },
): WriteReportsResult {
  const data = compileMorningReportData(options);
  const markdownPath = path.join(options.runsDir, "morning-report.md");
  const htmlPath = path.join(options.runsDir, "morning-edition.html");

  writeFileAtomically(markdownPath, renderMarkdownReport(data));
  writeFileAtomically(htmlPath, renderBroadsheetHtml(data));

  options.logger?.log({
    runId: options.runId,
    agent: "report",
    event: "report_published",
    message: `published Morning Edition (${path.basename(htmlPath)}) and Markdown report (${path.basename(markdownPath)})`,
  });

  return { data, markdownPath, htmlPath };
}
