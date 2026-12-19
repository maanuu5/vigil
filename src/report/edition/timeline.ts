import type { ShiftLogEntry } from "../../logging/logger.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import { toFrontDomId } from "./plain-language.js";

function classifyTick(entry: ShiftLogEntry): { readonly cssClass: string; readonly label: string } {
  if (entry.event === "crash_recovered") {
    return { cssClass: "tick-power", label: "Power cut, picked up where left off" };
  }
  if (
    entry.event === "mutant_killed" ||
    entry.event === "item_verified" ||
    entry.event === "fuzz_covered"
  ) {
    return { cssClass: "tick-fix", label: "Weak spot caught" };
  }
  if (entry.event === "triage_equivalent") {
    return { cssClass: "tick-skip", label: "Harmless change skipped" };
  }
  return { cssClass: "tick-pause", label: "Slowdown pause or retry" };
}

function isTimelineInteresting(entry: ShiftLogEntry): boolean {
  return (
    entry.event === "crash_recovered" ||
    entry.event === "mutant_killed" ||
    entry.event === "fuzz_covered" ||
    entry.event === "item_verified" ||
    entry.event === "triage_equivalent" ||
    entry.event === "verification_failed" ||
    entry.event === "rate_limit_wait" ||
    entry.event === "provider_failover" ||
    entry.event === "rate_limit_failover" ||
    entry.event === "bug_suspected"
  );
}

function computePositionPct(tsIso: string, startMs: number, spanMs: number): number {
  const ts = Date.parse(tsIso);
  if (!Number.isFinite(ts) || spanMs <= 0) {
    return 50;
  }
  const pct = ((ts - startMs) / spanMs) * 100;
  return Math.max(2, Math.min(98, Math.round(pct * 10) / 10));
}

function targetDomId(entry: ShiftLogEntry): string {
  if (entry.event === "crash_recovered") {
    return "section-incidents";
  }
  if (entry.itemId) {
    return toFrontDomId(entry.itemId);
  }
  return "section-escalations";
}

function formatTimeOnly(tsIso: string): string {
  const d = new Date(tsIso);
  if (Number.isNaN(d.getTime())) {
    return tsIso;
  }
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm} UTC`;
}

/**
 * Renders the plain-English overnight activity bar (clickable marks jump to items below).
 */
export function renderTimeline(data: MorningReportData): string {
  const startMs = Date.parse(data.run.startedAt);
  const endMs = data.run.finishedAt
    ? Date.parse(data.run.finishedAt)
    : Date.parse(data.publishedAtIso);
  const spanMs = Math.max(1, endMs - startMs);

  const ticks = data.timelineEvents.filter(isTimelineInteresting).map((entry) => {
    const kind = classifyTick(entry);
    const pct = computePositionPct(entry.ts, startMs, spanMs);
    const target = targetDomId(entry);
    const clock = formatTimeOnly(entry.ts);
    const title = `${clock} · ${kind.label}`;
    return `<button type="button" class="tick ${kind.cssClass}" style="left:${pct}%" data-target="${escapeHtml(target)}" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}"></button>`;
  });

  return `
<section id="section-timeline" class="section-block">
  <p class="sec-kicker">Night Chronicle</p>
  <h2 class="section-heading">Hour-by-Hour Night Log</h2>
  <div class="timeline-bar" role="region" aria-label="Overnight activity bar">${ticks.join("")}</div>
  <div class="timeline-legend">
    <span>Started: ${escapeHtml(formatTimeOnly(data.run.startedAt))}</span>
    <span>Solid = Caught gap · Dotted = Harmless change · Striped = Slowdown pause · Red = Power-cut pickup</span>
    <span>Ended: ${escapeHtml(formatTimeOnly(data.run.finishedAt ?? data.publishedAtIso))}</span>
  </div>
</section>`;
}
