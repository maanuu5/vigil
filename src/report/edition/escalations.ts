import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";

function renderBugRow(item: WorkItemRecord): string {
  const detail = item.escalationReason ?? item.triageRationale ?? "Suspected bug in src/";
  return `<tr id="item-${escapeHtml(item.itemId)}">
    <td><code>${escapeHtml(item.itemId)}</code></td>
    <td><code>${escapeHtml(item.kind)}</code></td>
    <td><code>${escapeHtml(item.filePath)}:${item.startLine}</code></td>
    <td>${escapeHtml(detail)}</td>
  </tr>`;
}

function renderBugSuspectedBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<div class="callout"><strong>Flagged for Human Review (Quarantined src/ Issues):</strong> None flagged.</div>`;
  }
  return `
  <div class="callout callout-danger" id="flagged-human-review">
    <strong>Flagged for Human Review (Quarantined src/ Issues):</strong>
    ${items.length} item(s) identified as genuine production defects. Vigil's Diff Guard refused to modify <code>src/</code>.
    <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th>Item ID</th>
          <th>Kind</th>
          <th>Location</th>
          <th>Diagnostic Note</th>
        </tr>
      </thead>
      <tbody>${items.map(renderBugRow).join("")}</tbody>
    </table>
    </div>
  </div>`;
}

function renderEscalatedRow(entry: EscalatedItemDetail): string {
  const attemptsList =
    entry.attempts.length > 0
      ? entry.attempts
          .map(
            (a) =>
              `<li><strong>Attempt #${a.attemptNumber}:</strong> ${escapeHtml(a.failureReason ?? a.tirionOutcome ?? "failed")}</li>`,
          )
          .join("")
      : `<li>${escapeHtml(entry.item.escalationReason ?? "Max attempts reached")}</li>`;

  return `<tr id="item-${escapeHtml(entry.item.itemId)}">
    <td><code>${escapeHtml(entry.item.itemId)}</code></td>
    <td><code>${escapeHtml(entry.item.filePath)}:${entry.item.startLine}</code></td>
    <td><code>${escapeHtml(entry.item.mutatorName)}</code></td>
    <td><ul>${attemptsList}</ul></td>
  </tr>`;
}

function renderEscalatedBlock(items: readonly EscalatedItemDetail[]): string {
  if (items.length === 0) {
    return `<h3>Escalated After 2 Attempts (0)</h3><p>No items exhausted the 2-attempt budget.</p>`;
  }
  return `
  <h3>Escalated After 2 Attempts (${items.length})</h3>
  <div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th>Item ID</th>
        <th>File:Line</th>
        <th>Mutator / Fn</th>
        <th>Exact Failure Reasons</th>
      </tr>
    </thead>
    <tbody>${items.map(renderEscalatedRow).join("")}</tbody>
  </table>
  </div>`;
}

function renderEquivalentBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<h3>Skipped as Equivalent (0)</h3><p>No items discarded as equivalent.</p>`;
  }
  const listItems = items
    .map(
      (item) =>
        `<li id="item-${escapeHtml(item.itemId)}"><code>${escapeHtml(item.itemId)}</code> (<code>${escapeHtml(item.filePath)}:${item.startLine}</code>): ${escapeHtml(item.triageRationale ?? "Semantically equivalent")}</li>`,
    )
    .join("");
  return `<h3>Skipped as Equivalent (${items.length})</h3><ul>${listItems}</ul>`;
}

/**
 * Renders Flagged Human Review items, 2-attempt Escalations, Equivalent Skips, and Rate-Limit logs.
 */
export function renderEscalations(data: MorningReportData): string {
  const rateEventsHtml =
    data.rateLimits.events.length > 0
      ? `<ul>${data.rateLimits.events
          .map(
            (e) =>
              `<li><code>${escapeHtml(e.ts)}</code> [<code>${escapeHtml(e.event)}</code>]: ${escapeHtml(e.message)}</li>`,
          )
          .join("")}</ul>`
      : `<p>Zero HTTP 429 rate-limit backoffs or provider failovers triggered.</p>`;

  return `
<section id="section-escalations">
  <h2>Skipped, Escalated &amp; Flagged Issues</h2>
  ${renderBugSuspectedBlock(data.bugSuspectedItems)}
  ${renderEscalatedBlock(data.escalatedItems)}
  ${renderEquivalentBlock(data.equivalentItems)}
  <h3>Rate-Limit &amp; Failover Log</h3>
  <p><code>429</code> Backoffs: <strong>${data.rateLimits.rateLimitBackoffs}</strong> · Provider Failovers: <strong>${data.rateLimits.providerFailovers}</strong></p>
  ${rateEventsHtml}
</section>`;
}
