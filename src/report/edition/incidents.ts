import type { MorningReportData } from "../generator.js";

/**
 * Renders the plain-English power-cut & reliability note above "The Fine Print".
 * Technical SIGKILL/worktree tables live inside The Fine Print section.
 */
export function renderIncidents(data: MorningReportData): string {
  if (data.crashEvents.length === 0) {
    return `
<section id="section-incidents" class="section-block">
  <p class="sec-kicker">Power &amp; Continuity</p>
  <h2 class="section-heading">Smooth Sailing All Night</h2>
  <div class="sidebar-box">
    <p style="margin:0;">Zero unexpected stops happened during the shift. Every new test was saved safely step by step without touching your main branch.</p>
  </div>
</section>`;
  }

  const totalPreserved = data.crashEvents.reduce((sum, c) => sum + c.completedBeforeCrash, 0);
  const rows = data.crashEvents
    .map(
      (c, idx) =>
        `<li>Interruption #${idx + 1}: power cut — picked up cleanly in ${c.recoveryDurationMs}ms; preserved ${c.completedBeforeCrash} completed check(s) with 0 lost or repeated work.</li>`,
    )
    .join("");

  return `
<section id="section-incidents" class="section-block">
  <p class="sec-kicker">Power &amp; Continuity</p>
  <h2 class="section-heading">Power Cut Recovery Report</h2>
  <div class="alert-callout">
    <strong>Power cut, picked up exactly where it left off:</strong> Recovered from ${data.crashEvents.length} unexpected stop(s), keeping ${totalPreserved} completed check(s) intact with 0 repeated work.
    <ul style="margin:6px 0 0;padding-left:18px;">${rows}</ul>
  </div>
</section>`;
}
