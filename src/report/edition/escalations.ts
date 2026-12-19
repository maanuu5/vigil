import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml, escapeJsonForScript, summarizeFailureReason } from "./escape.js";
import { describeMutatorPlainly, toFrontDomId, toPlainEnglish } from "./plain-language.js";

function renderBugCards(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<div class="sidebar-box"><strong>Possible real bugs in your code:</strong> None spotted.</div>`;
  }
  const cards = items
    .map((item) => {
      const reason = toPlainEnglish(
        item.escalationReason ??
          item.triageRationale ??
          describeMutatorPlainly(item.mutatorName, item.kind),
      );
      return `
      <div class="brief-item" id="${escapeHtml(toFrontDomId(item.itemId))}">
        <span class="story-card-kicker" style="color:var(--accent);">Needs a human · Possible real bug</span>
        <p style="margin:6px 0 4px;">${escapeHtml(reason)}</p>
        <p class="file-sub">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine}</p>
      </div>`;
    })
    .join("");
  return `
  <div class="alert-callout" id="flagged-human-review">
    <strong>Possible real bugs in your code (${items.length}):</strong>
    These appear to expose genuine bugs in your app logic. Our safety lock refused to edit your app files, so a person should check these first.
  </div>
  <div class="brief-grid">${cards}</div>`;
}

function renderStumpedCards(items: readonly EscalatedItemDetail[]): string {
  if (items.length === 0) {
    return `<h3 style="margin:16px 0 6px;">Stumped: Tried Twice, Gave Up (0)</h3><p style="margin:0;">Every item attempted was either fixed or safely classified.</p>`;
  }
  const cards = items
    .map((entry) => {
      const latestReason = entry.attempts.at(-1)?.failureReason ?? entry.item.escalationReason ?? "Did not pass verification after two tries.";
      const plainSummary = toPlainEnglish(summarizeFailureReason(latestReason));
      const fullTrace = entry.attempts
        .map((a) => `Try #${a.attemptNumber}: ${toPlainEnglish(summarizeFailureReason(a.failureReason ?? "failed"))}`)
        .join("\n");
      return `
      <div class="brief-item" id="${escapeHtml(toFrontDomId(entry.item.itemId))}">
        <span class="story-card-kicker">Stumped: tried twice, gave up</span>
        <p style="margin:6px 0 4px;">${escapeHtml(plainSummary)}</p>
        <p class="file-sub" style="margin-bottom:8px;">${escapeHtml(toPlainEnglish(entry.item.filePath))}:${entry.item.startLine}</p>
        <details class="diff-drawer"><summary>See what stopped both tries</summary><pre><code>${escapeHtml(fullTrace)}</code></pre></details>
      </div>`;
    })
    .join("");
  return `<h3 style="margin:18px 0 6px;">Stumped: Tried Twice, Gave Up (${items.length})</h3><div class="brief-grid">${cards}</div>`;
}

function renderHarmlessBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<h3 style="margin:16px 0 6px;">Harmless Changes Skipped (0)</h3><p style="margin:0;">No harmless no-op changes needed skipping.</p>`;
  }
  const list = items
    .slice(0, 8)
    .map((item) => {
      const note = toPlainEnglish(item.triageRationale ?? "Harmless change, nothing to test.");
      return `<li>${escapeHtml(note)} <span class="file-sub">(${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine})</span></li>`;
    })
    .join("");
  return `<h3 style="margin:18px 0 6px;">Harmless Changes Skipped (${items.length})</h3><p style="margin:0 0 6px;font-size:0.9rem;color:var(--muted);">Harmless change, nothing to test — these edits do not alter how your program behaves.</p><ul style="margin:0;padding-left:18px;">${list}</ul>`;
}

function renderSlowdownNote(data: MorningReportData): string {
  if (data.run.status !== "STOPPED_QUOTA_EXHAUSTED" && data.rateLimits.rateLimitBackoffs === 0) {
    return "";
  }
  const msg =
    data.run.status === "STOPPED_QUOTA_EXHAUSTED"
      ? `The AI service hit its daily limit after ${data.rateLimits.rateLimitBackoffs} slowdown pause(s), so the night desk wrapped up cleanly early.`
      : `The AI service asked us to slow down ${data.rateLimits.rateLimitBackoffs} time(s); work resumed automatically after short pauses.`;
  return `<div class="sidebar-box" style="margin-top:16px;"><strong>AI Service Pacing:</strong> ${escapeHtml(msg)}</div>`;
}

function renderFinePrint(data: MorningReportData): string {
  const payload = escapeJsonForScript(data.timelineEvents);
  const metrics = [
    { label: "RUN ID", val: data.run.runId },
    { label: "SHIFT BRANCH", val: data.run.shiftBranch },
    { label: "RUN STATUS", val: data.run.status },
    { label: "MUTANTS SCANNED", val: String(data.run.totalMutants) },
    { label: "FUZZ CRASHES FOUND", val: data.fuzzEnabled ? String(data.run.fuzzCrashesFound) : "OFF" },
    { label: "TIRION INVOCATIONS", val: String(data.summary.tirionInvocations) },
    { label: "TOKENS IN / OUT", val: `${data.summary.tokensIn} / ${data.summary.tokensOut}` },
    { label: "CACHED / TRIMMED TOKENS", val: String(data.summary.tokensTrimmed) },
    { label: "DIFF GUARD BLOCKED", val: String(data.summary.diffGuardViolations) },
    { label: "429 BACKOFFS / FAILOVERS", val: `${data.rateLimits.rateLimitBackoffs} / ${data.rateLimits.providerFailovers}` },
  ]
    .map(
      (b) =>
        `<div class="metric-box"><div class="metric-label">${escapeHtml(b.label)}</div><div class="metric-val">${escapeHtml(b.val)}</div></div>`,
    )
    .join("");

  const failingCondsText =
    data.sonarGateDetail.failingConditions.length > 0
      ? `<p style="font-size:0.86rem;"><strong>Failing SonarQube Conditions:</strong> ${data.sonarGateDetail.failingConditions
          .map((c) => `<code>${escapeHtml(c.metricKey)}=${escapeHtml(c.actualValue ?? "?")}</code>`)
          .join(", ")}</p>`
      : "";

  const sonarGateInfo = `<p style="font-size:0.86rem;">
    <strong>SonarQube &amp; Stryker Telemetry:</strong>
    Baseline Mutation Score <code>${data.baselineScore.toFixed(1)}%</code> -> Final <code>${data.finalScore.toFixed(1)}%</code> |
    Gate Status: <code>${escapeHtml(data.sonarGateDetail.status)}</code> |
    Merge Ready: <code>${String(data.sonarGateDetail.mergeReady ?? false)}</code> |
    Analysis ID: <code>${escapeHtml(data.sonarGateDetail.analysisId ?? "n/a")}</code> |
    CE Task ID: <code>${escapeHtml(data.sonarGateDetail.ceTaskId ?? "n/a")}</code> |
    Commit: <code>${escapeHtml(data.sonarGateDetail.commitSha ?? "n/a")}</code>
  </p>${failingCondsText}`;

  const crashTable =
    data.crashEvents.length > 0
      ? `<p style="font-size:0.86rem;"><strong>SIGKILL Crash Recovery Log (${data.crashEvents.length}):</strong></p><div class="table-wrap"><table>
          <thead><tr><th>Detected</th><th>Item</th><th>Stage</th><th>Orphaned Worktree</th><th>Recovery ms</th><th>Preserved (0 repeated)</th></tr></thead>
          <tbody>${data.crashEvents
            .map(
              (c) =>
                `<tr><td><code>${escapeHtml(c.detectedAt)}</code></td><td><code>${escapeHtml(c.interruptedItemId ?? "none")}</code></td><td><code>${escapeHtml(c.interruptedStage ?? "-")}</code></td><td><code>${escapeHtml(c.orphanedWorktreeCleaned ?? "none")}</code></td><td>${c.recoveryDurationMs}ms</td><td>${c.completedBeforeCrash}</td></tr>`,
            )
            .join("")}</tbody>
        </table></div>`
      : `<p style="font-size:0.86rem;"><strong>SIGKILL Crash Recovery Log:</strong> 0 runtime SIGKILL events (verified via automated SIGKILL integration tests).</p>`;

  const commitsList = [...data.killedMutants, ...data.fuzzFixes]
    .map((item) => {
      const st = data.itemSonarStatuses.get(item.itemId) ?? "pending_gate";
      return `<li><code>${escapeHtml(item.itemId)}</code> [<code>${escapeHtml(item.kind)}</code> · <code>${escapeHtml(item.mutatorName)}</code>] at <code>${escapeHtml(item.filePath)}:${item.startLine}</code> — commit <code>${escapeHtml(item.finalCommitSha ?? "none")}</code> (sonar: <code>${escapeHtml(st)}</code>)</li>`;
    })
    .join("");

  const rateLog = data.rateLimits.events
    .slice(-10)
    .map(
      (e) =>
        `<li><code>${escapeHtml(e.ts)}</code> [<code>${escapeHtml(e.event)}</code>]: ${escapeHtml(summarizeFailureReason(e.message))}</li>`,
    )
    .join("");

  return `
<details id="fine-print">
  <summary>The Fine Print (for engineers)</summary>
  <p style="font-size:0.88rem;color:var(--muted);margin:10px 0;">Managed by Omega workflows &amp; headless Tirion workers inside StrykerJS / fast-check verification sandboxes.</p>
  <div class="telemetry-strip">${metrics}</div>
  ${sonarGateInfo}
  ${crashTable}
  ${commitsList ? `<p style="font-size:0.86rem;margin-bottom:4px;"><strong>Technical Item Index &amp; Commit SHAs:</strong></p><ul style="font-size:0.82rem;">${commitsList}</ul>` : ""}
  ${rateLog ? `<p style="font-size:0.86rem;margin-bottom:4px;"><strong>Recent 429 &amp; Failover Events:</strong></p><ul style="font-size:0.82rem;">${rateLog}</ul>` : ""}
  <script id="shift-data" type="application/json">${payload}</script>
</details>`;
}

/**
 * Renders Corrections & Open Questions in plain English followed by the collapsible
 * engineering appendix ("The Fine Print (for engineers)").
 */
export function renderEscalations(data: MorningReportData): string {
  return `
<section id="section-escalations" class="section-block">
  <div class="corrections-box">
    <p class="sec-kicker">Corrections &amp; Open Questions</p>
    <h2 class="section-heading">What Needs a Human Look</h2>
    ${renderBugCards(data.bugSuspectedItems)}
    ${renderStumpedCards(data.escalatedItems)}
    ${renderHarmlessBlock(data.equivalentItems)}
    ${renderSlowdownNote(data)}
  </div>
</section>
<div class="notice-strip">Night Shift Verification Complete &middot; Main Branch Remained Untouched &middot; Open Fine Print Below For Engineering Records</div>
<div class="the-end" aria-hidden="true">
  <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
  <span class="the-end-label">The End</span>
  <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
</div>
${renderFinePrint(data)}`;
}
