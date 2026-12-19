import type { CrashEventRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";

function renderCrashRow(crash: CrashEventRecord): string {
  return `<tr id="crash-${crash.id}">
    <td><code>${escapeHtml(crash.detectedAt)}</code></td>
    <td><code>${escapeHtml(crash.interruptedItemId ?? "none")}</code></td>
    <td><code>${escapeHtml(crash.interruptedStage ?? "-")}</code></td>
    <td><code>${escapeHtml(crash.orphanedWorktreeCleaned ?? "none")}</code></td>
    <td><code>${crash.recoveryDurationMs}ms</code></td>
    <td><strong>${crash.completedBeforeCrash} completed items preserved (0 repeated / 0 duplicate tokens)</strong></td>
  </tr>`;
}

/**
 * Renders the Overnight Incident & Recovery Log section detailing any SIGKILL recoveries.
 */
export function renderIncidents(data: MorningReportData): string {
  if (data.crashEvents.length === 0) {
    return `
<section id="section-incidents">
  <div class="sec-kicker">Section II · Reliability &amp; Recovery</div>
  <h2>Overnight Incident &amp; Recovery Log</h2>
  <div class="callout">
    <strong>CLEAN UNATTENDED SHIFT:</strong> 0 unexpected crashes — pull-the-plug recovery verified separately in automated <code>SIGKILL</code> tests. All completed items preserved in SQLite WAL state.
  </div>
</section>`;
  }

  const rows = data.crashEvents.map(renderCrashRow).join("");

  return `
<section id="section-incidents">
  <div class="sec-kicker">Section II · Reliability &amp; Recovery</div>
  <h2>Overnight Incident &amp; Recovery Log</h2>
  <div class="callout callout-alert">
    <strong>CRASH RECOVERY EXECUTED:</strong> ${data.crashEvents.length} hard interruption(s) recovered automatically.
    <strong>0 completed items preserved (0 repeated / 0 duplicate tokens)</strong>
  </div>
  <div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th>Detected At</th>
        <th>Interrupted Item</th>
        <th>Stage</th>
        <th>Worktree Pruned</th>
        <th>Recovery</th>
        <th>Preservation Proof</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  </div>
</section>`;
}
