import type { ShiftLogEntry } from "../../logging/logger.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import { toFrontDomId, toPlainEnglish } from "./plain-language.js";

function classifyTick(entry: ShiftLogEntry): { readonly cssClass: string; readonly label: string } {
  if (entry.event === "crash_recovered") {
    return { cssClass: "tick-power", label: "Power cut, picked up where it left off" };
  }
  if (
    entry.event === "mutant_killed" ||
    entry.event === "fuzz_covered" ||
    entry.event === "patch_verified"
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
    entry.event === "triage_bug_suspected" ||
    entry.event === "rate_limit_wait" ||
    entry.event === "rate_limit_failover" ||
    entry.event === "provider_failover" ||
    entry.event === "sonar_gate_passed" ||
    entry.event === "sonar_gate_failed"
  );
}

function formatClockTime(iso: string): string {
  const tIdx = iso.indexOf("T");
  if (tIdx >= 0 && iso.length >= tIdx + 6) {
    return iso.slice(tIdx + 1, tIdx + 6);
  }
  return iso.slice(0, 16);
}

function computePositionPercent(ts: string, startMs: number, spanMs: number): number {
  const tMs = Date.parse(ts);
  if (Number.isNaN(tMs) || Number.isNaN(startMs) || spanMs <= 0) {
    return 50;
  }
  return Math.max(2, Math.min(98, Math.round(((tMs - startMs) / spanMs) * 100)));
}

/**
 * Renders the narrow left Night Log timeline rail with short timestamped lines.
 */
export function renderTimeline(data: MorningReportData): string {
  const startMs = Date.parse(data.run.startedAt);
  const endMs = Date.parse(data.run.finishedAt ?? data.publishedAtIso);
  const spanMs = Math.max(1000, endMs - startMs);
  const interesting = data.timelineEvents.filter(isTimelineInteresting);

  if (interesting.length === 0) {
    return "";
  }

  const ticks = interesting
    .map((entry) => {
      const kind = classifyTick(entry);
      const pct = computePositionPercent(entry.ts, startMs, spanMs);
      const target = entry.itemId ? toFrontDomId(entry.itemId) : "section-fixes";
      const plainSummary = toPlainEnglish(entry.message);
      return `<button type="button" class="tick ${kind.cssClass}" style="left:${pct}%" data-target="${escapeHtml(target)}" title="${escapeHtml(`${kind.label}: ${plainSummary}`)}" aria-label="${escapeHtml(`${kind.label}: ${plainSummary}`)}"></button>`;
    })
    .join("");

  const listItems = interesting
    .slice(0, 12)
    .map((entry) => {
      const hhmm = formatClockTime(entry.ts);
      const kind = classifyTick(entry);
      const msg = toPlainEnglish(entry.message);
      const shortMsg = msg.length <= 72 ? msg : `${msg.slice(0, 69)}...`;
      return `<li><strong>${escapeHtml(hhmm)}</strong> &middot; ${escapeHtml(kind.label)}<br /><span>${escapeHtml(shortMsg)}</span></li>`;
    })
    .join("");

  return `
<aside id="section-timeline" class="middle-rail" aria-label="Overnight Timeline">
  <p class="kicker">Chronology</p>
  <h2 class="rail-headline">Night Log</h2>
  <div class="timeline-bar" role="region" aria-label="Overnight activity bar">${ticks}</div>
  <ul class="timeline-list">${listItems}</ul>
</aside>`;
}
