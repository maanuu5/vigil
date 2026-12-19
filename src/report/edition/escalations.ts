import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml, summarizeFailureReason } from "./escape.js";

function renderBugCard(item: WorkItemRecord): string {
  const detail = item.escalationReason ?? item.triageRationale ?? "Suspected bug in src/";
  const inputNote =
    item.kind === "fuzz_crash"
      ? `Fuzz input: <code>${escapeHtml(item.originalCode)}</code> -> <code>${escapeHtml(item.replacementCode)}</code>`
      : `Mutation: <code>${escapeHtml(item.originalCode)}</code> -> <code>${escapeHtml(item.replacementCode)}</code>`;
  return `
  <div class="brief-item" id="item-${escapeHtml(item.itemId)}">
    <div class="dispatch-kicker">
      <span>Quarantined ${escapeHtml(item.kind)} · ${escapeHtml(item.itemId)}</span>
      <span><code>${escapeHtml(item.filePath)}:${item.startLine}</code> (<code>${escapeHtml(item.mutatorName)}</code>)</span>
    </div>
    <p class="dispatch-body" style="margin-top:6px;">${escapeHtml(detail)}</p>
    <p class="dispatch-body" style="font-size:0.82rem;color:var(--muted);margin-top:4px;">${inputNote}</p>
  </div>`;
}

function renderBugSuspectedBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<div class="callout"><strong>Flagged for Human Review (Quarantined src/ Issues):</strong> None flagged.</div>`;
  }
  return `
  <div class="callout callout-alert" id="flagged-human-review">
    <strong>Flagged for Human Review (Quarantined src/ Issues):</strong>
    ${items.length} item(s) appear to expose real production contract defects that tests alone should not mask. Vigil's Diff Guard refused to modify <code>src/</code>.
  </div>
  <div class="brief-list">${items.map(renderBugCard).join("")}</div>`;
}

function renderEscalatedCard(entry: EscalatedItemDetail): string {
  const attemptsSummary =
    entry.attempts.length > 0
      ? entry.attempts
          .map((a) => {
            const summary = summarizeFailureReason(a.failureReason ?? a.tirionOutcome ?? "failed");
            return `<li><strong>Attempt #${a.attemptNumber}:</strong> ${escapeHtml(summary)}</li>`;
          })
          .join("")
      : `<li>${escapeHtml(summarizeFailureReason(entry.item.escalationReason ?? "Max attempts reached"))}</li>`;

  const rawTrace = entry.attempts
    .map((a) => `--- Attempt #${a.attemptNumber} ---\n${a.failureReason ?? "failed"}`)
    .join("\n\n");

  const traceDrawer = rawTrace
    ? `<details class="diff-drawer"><summary>Inspect full diagnostic output</summary><pre><code>${escapeHtml(rawTrace)}</code></pre></details>`
    : "";

  return `
  <div class="brief-item" id="item-${escapeHtml(entry.item.itemId)}">
    <div class="dispatch-kicker">
      <span>Escalated · ${escapeHtml(entry.item.itemId)}</span>
      <span><code>${escapeHtml(entry.item.filePath)}:${entry.item.startLine}</code> (<code>${escapeHtml(entry.item.mutatorName)}</code>)</span>
    </div>
    <ul style="margin:6px 0 8px;padding-left:18px;">${attemptsSummary}</ul>
    ${traceDrawer}
  </div>`;
}

function renderEscalatedBlock(items: readonly EscalatedItemDetail[]): string {
  if (items.length === 0) {
    return `<h3>Escalated After 2 Attempts (0)</h3><p>No items exhausted the 2-attempt budget.</p>`;
  }
  return `
  <h3>Escalated After 2 Attempts (${items.length})</h3>
  <div class="brief-list">${items.map(renderEscalatedCard).join("")}</div>`;
}

function renderEquivalentBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<h3>Skipped as Equivalent (0)</h3><p>No items discarded as equivalent.</p>`;
  }
  const listItems = items
    .map(
      (item) =>
        `<li id="item-${escapeHtml(item.itemId)}"><strong><code>${escapeHtml(item.itemId)}</code></strong> (<code>${escapeHtml(item.filePath)}:${item.startLine}</code>): ${escapeHtml(item.triageRationale ?? "Semantically equivalent")}</li>`,
    )
    .join("");
  return `<h3>Skipped as Equivalent (${items.length})</h3><ul>${listItems}</ul>`;
}

/**
 * Renders Flagged Human Review items, 2-attempt Escalations, Equivalent Skips, and Rate-Limit logs.
 */
export function renderEscalations(data: MorningReportData): string {
  const recentRateEvents = data.rateLimits.events.slice(-8);
  const rateNote =
    data.rateLimits.events.length > recentRateEvents.length
      ? `<p style="font-size:0.84rem;color:var(--muted);">Showing latest ${recentRateEvents.length} of ${data.rateLimits.events.length} logged rate-limit events.</p>`
      : "";
  const rateEventsHtml =
    recentRateEvents.length > 0
      ? `${rateNote}<ul>${recentRateEvents
          .map(
            (e) =>
              `<li><code>${escapeHtml(e.ts)}</code> [<code>${escapeHtml(e.event)}</code>]: ${escapeHtml(summarizeFailureReason(e.message))}</li>`,
          )
          .join("")}</ul>`
      : `<p>Zero HTTP 429 rate-limit backoffs or provider failovers triggered.</p>`;

  return `
<section id="section-escalations">
  <div class="sec-kicker">Section IV · Editorial Disclaimers &amp; Unresolved Items</div>
  <h2>Skipped, Escalated &amp; Flagged Issues</h2>
  ${renderBugSuspectedBlock(data.bugSuspectedItems)}
  ${renderEscalatedBlock(data.escalatedItems)}
  ${renderEquivalentBlock(data.equivalentItems)}
  <h3>Rate-Limit &amp; Failover Log</h3>
  <p><code>429</code> Backoffs: <strong>${data.rateLimits.rateLimitBackoffs}</strong> · Provider Failovers: <strong>${data.rateLimits.providerFailovers}</strong></p>
  ${rateEventsHtml}
</section>`;
}
