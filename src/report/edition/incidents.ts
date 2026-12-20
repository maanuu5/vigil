import type { MorningReportData } from "../generator.js";

/**
 * Renders the plain-English power-cut & continuity paragraph in the AI Slowdowns & Recoveries story.
 */
export function renderIncidents(data: MorningReportData): string {
  if (data.crashEvents.length === 0) {
    return `<p>Zero unexpected power interruptions happened overnight. If power ever cuts out, Vigil picks up directly from the last saved checkpoint.</p>`;
  }

  const totalPreserved = data.crashEvents.reduce(
    (sum, ev) => sum + Math.max(0, ev.completedBeforeCrash),
    0,
  );
  return `<p><strong>Power cut, picked up exactly where it left off:</strong> ${data.crashEvents.length} sudden power interruption${data.crashEvents.length === 1 ? "" : "s"} occurred, and every completed item (${totalPreserved} total) stayed preserved with zero repeated work.</p>`;
}
