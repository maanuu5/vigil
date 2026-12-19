import type { ShiftLogEntry } from "../../logging/logger.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml, escapeJsonForScript } from "./escape.js";

function classifyTick(eventName: string): { readonly cssClass: string; readonly label: string } {
  if (eventName === "crash_recovered") {
    return { cssClass: "tick-crash", label: "SIGKILL recovery" };
  }
  if (eventName === "mutant_killed" || eventName === "item_verified" || eventName === "fuzz_covered") {
    return { cssClass: "tick-kill", label: "Verified addition" };
  }
  if (eventName === "triage_equivalent") {
    return { cssClass: "tick-equiv", label: "Equivalent skipped" };
  }
  return { cssClass: "tick-warn", label: "Retry / rate limit" };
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
    return `item-${entry.itemId}`;
  }
  return "section-escalations";
}

/**
 * Renders the monochrome horizontal overnight timeline scrubber and embedded JSONL data island.
 */
export function renderTimeline(data: MorningReportData): string {
  const startMs = Date.parse(data.run.startedAt);
  const endMs = data.run.finishedAt ? Date.parse(data.run.finishedAt) : Date.parse(data.publishedAtIso);
  const spanMs = Math.max(1, endMs - startMs);

  const ticks = data.timelineEvents.filter(isTimelineInteresting).map((entry) => {
    const kind = classifyTick(entry.event);
    const pct = computePositionPct(entry.ts, startMs, spanMs);
    const target = targetDomId(entry);
    const title = `${entry.ts} | ${entry.event} | ${entry.message}`;
    return `<button type="button" class="tick ${kind.cssClass}" style="left:${pct}%" data-target="${escapeHtml(target)}" title="${escapeHtml(title)}" aria-label="${escapeHtml(kind.label)}"></button>`;
  });

  const payload = escapeJsonForScript(data.timelineEvents);

  return `
<section id="section-timeline">
  <div class="sec-kicker">Section I · Overnight Chronicle</div>
  <h2>Overnight Timeline Scrubber</h2>
  <div class="timeline-bar" role="region" aria-label="Overnight Timeline">${ticks.join("")}</div>
  <div class="timeline-legend">
    <span>Start: ${escapeHtml(data.run.startedAt)}</span>
    <span>Key: Solid Bar = Verified Fix · Hollow = Equivalent · Striped = Retry/429 · Heavy = SIGKILL Recovery (click to jump)</span>
    <span>End: ${escapeHtml(data.run.finishedAt ?? data.publishedAtIso)}</span>
  </div>
  <script id="shift-data" type="application/json">${payload}</script>
</section>`;
}
