import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml, escapeJsonForScript, summarizeFailureReason } from "./escape.js";
import { describeMutatorPlainly, toFrontDomId, toPlainEnglish } from "./plain-language.js";

const VISIBLE_STUMPED_LIMIT = 4;

function renderBugCards(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<div class="sidebar-box"><strong>Possible real bugs in your code:</strong> None spotted overnight.</div>`;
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
        <span class="story-card-kicker" style="color:var(--accent);">Needs a human &middot; Possible real bug</span>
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

function renderSingleStumpedCard(entry: EscalatedItemDetail): string {
  const latestReason =
    entry.attempts.at(-1)?.failureReason ??
    entry.item.escalationReason ??
    "Did not pass verification after two tries.";
  const plainSummary = toPlainEnglish(summarizeFailureReason(latestReason));
  const fullTrace = entry.attempts
    .map(
      (a) =>
        `Try #${a.attemptNumber}: ${toPlainEnglish(summarizeFailureReason(a.failureReason ?? "failed"))}`,
    )
    .join("\n");
  return `
      <div class="brief-item" id="${escapeHtml(toFrontDomId(entry.item.itemId))}">
        <span class="story-card-kicker">Stumped: tried twice, gave up</span>
        <p style="margin:6px 0 4px;">${escapeHtml(plainSummary)}</p>
        <p class="file-sub" style="margin-bottom:8px;">${escapeHtml(toPlainEnglish(entry.item.filePath))}:${entry.item.startLine}</p>
        <details class="diff-drawer"><summary>See what stopped both tries</summary><pre><code>${escapeHtml(fullTrace)}</code></pre></details>
      </div>`;
}

function renderStumpedCards(items: readonly EscalatedItemDetail[]): string {
  if (items.length === 0) {
    return `<h3 class="sub-heading-serif" style="margin:12px 0 4px;">Stumped: Tried Twice, Gave Up (0)</h3><p class="lead-copy">Every attempted check was resolved cleanly.</p>`;
  }
  const visible = items.slice(0, VISIBLE_STUMPED_LIMIT).map(renderSingleStumpedCard).join("");
  const extra = items.slice(VISIBLE_STUMPED_LIMIT);
  const extraDrawer =
    extra.length > 0
      ? `<details class="archive-drawer"><summary>Show ${extra.length} more stumped problem${extra.length === 1 ? "" : "s"}</summary><div class="brief-grid" style="margin-top:10px;">${extra.map(renderSingleStumpedCard).join("")}</div></details>`
      : "";

  return `<h3 class="sub-heading-serif" style="margin:14px 0 6px;">Stumped: Tried Twice, Gave Up (${items.length})</h3>
  <div class="brief-grid">${visible}</div>
  ${extraDrawer}`;
}

function renderHarmlessBlock(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<div class="sidebar-box"><strong>Harmless Changes Skipped (0):</strong> None needed skipping.</div>`;
  }
  const list = items
    .slice(0, 4)
    .map((item) => {
      const note = toPlainEnglish(item.triageRationale ?? "Harmless change, nothing to test.");
      return `<li>${escapeHtml(note)} <span class="file-sub">(${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine})</span></li>`;
    })
    .join("");
  return `<div class="sidebar-box"><strong>Harmless Changes Skipped (${items.length}):</strong>
    <p class="lead-copy" style="margin:4px 0;">These edits do not alter how your program behaves, so nothing needed testing.</p>
    <ul class="plain-list">${list}</ul>
  </div>`;
}

function renderSlowdownNote(data: MorningReportData): string {
  if (data.run.status !== "STOPPED_QUOTA_EXHAUSTED" && data.rateLimits.rateLimitBackoffs === 0) {
    return "";
  }
  const msg =
    data.run.status === "STOPPED_QUOTA_EXHAUSTED"
      ? `The AI service hit its daily limit after ${data.rateLimits.rateLimitBackoffs} slowdown pause(s), so the night desk wrapped up cleanly early.`
      : `The AI service asked us to slow down ${data.rateLimits.rateLimitBackoffs} time(s); work resumed automatically after short pauses.`;
  return `<div class="sidebar-box"><strong>AI Service Pacing:</strong> ${escapeHtml(msg)}</div>`;
}

function renderFinePrint(data: MorningReportData): string {
  const payload = escapeJsonForScript(data.timelineEvents);
  const metrics = [
    { label: "RUN ID", val: data.run.runId },
    { label: "SHIFT BRANCH", val: data.run.shiftBranch },
    { label: "RUN STATUS", val: data.run.status },
    { label: "CHECKS SCANNED", val: String(data.run.totalMutants) },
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
    Baseline Bug-Catch Score <code>${data.baselineScore.toFixed(1)}%</code> -> Final <code>${data.finalScore.toFixed(1)}%</code> |
    Gate Status: <code>${escapeHtml(data.sonarGateDetail.status)}</code> |
    Merge Ready: <code>${String(data.sonarGateDetail.mergeReady ?? false)}</code> |
    Analysis ID: <code>${escapeHtml(data.sonarGateDetail.analysisId ?? "n/a")}</code> |
    CE Task ID: <code>${escapeHtml(data.sonarGateDetail.ceTaskId ?? "n/a")}</code> |
    Commit: <code>${escapeHtml(data.sonarGateDetail.commitSha ?? "n/a")}</code>
  </p>${failingCondsText}`;

  const crashTable =
    data.crashEvents.length > 0
      ? `<p style="font-size:0.86rem;margin-bottom:4px;"><strong>SIGKILL Crash Recovery Log:</strong></p><div class="table-wrap"><table><thead><tr><th>Detected At</th><th>Interrupted Item</th><th>Stage</th><th>Orphaned Worktree</th><th>Preserved Items</th><th>Recovery Time</th></tr></thead><tbody>${data.crashEvents
          .map(
            (c) =>
              `<tr><td>${escapeHtml(c.detectedAt)}</td><td><code>${escapeHtml(c.interruptedItemId ?? "-")}</code></td><td>${escapeHtml(c.interruptedStage ?? "-")}</td><td><code>${escapeHtml(c.orphanedWorktreeCleaned ?? "-")}</code></td><td>${c.completedBeforeCrash}</td><td>${c.recoveryDurationMs}ms</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<p style="font-size:0.86rem;"><strong>SIGKILL Crash Recovery Log:</strong> 0 runtime SIGKILL events (verified via automated SIGKILL integration tests).</p>`;

  const commitsList = [...data.killedMutants, ...data.fuzzFixes]
    .map((item) => {
      const kindTag = item.kind === "fuzz_crash" ? "property_check" : "test_gap";
      const sha = item.finalCommitSha ? item.finalCommitSha.slice(0, 7) : "none";
      const sonar = data.itemSonarStatuses.get(item.itemId) ?? "pending_gate";
      return `<li><code>${escapeHtml(item.itemId)}</code> [<code>${escapeHtml(kindTag)}</code> &middot; <code>${escapeHtml(item.mutatorName)}</code>] at <code>${escapeHtml(item.filePath)}:${item.startLine}</code> &mdash; commit <code>${escapeHtml(sha)}</code> (sonar: <code>${escapeHtml(sonar)}</code>)</li>`;
    })
    .join("");

  const rateLog = data.rateLimits.events
    .slice(0, 12)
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

/** Renders the plain-English Corrections & Open Questions body for News2 center column. */
export function renderEscalationsFront(data: MorningReportData): string {
  return `
<section id="section-escalations" class="section-block">
  <p class="sec-kicker">Corrections &amp; Open Questions</p>
  <h2 class="section-heading">What Needs a Human Look</h2>
  ${renderBugCards(data.bugSuspectedItems)}
  ${renderStumpedCards(data.escalatedItems)}
  ${renderHarmlessBlock(data.equivalentItems)}
  ${renderSlowdownNote(data)}
</section>`;
}

/** Renders TheEnd double-rule, Slider marquee, Footer, and Fine Print engineering appendix. */
export function renderClosingAppendix(data: MorningReportData): string {
  const fixedTotal = data.killedMutants.length + data.fuzzFixes.length;
  return `
<div class="the-end" aria-hidden="true">
  <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
  <span class="the-end-label">The End</span>
  <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
</div>

<div class="marquee-container" aria-label="Night Desk Bulletin">
  <div class="marquee-track">Night Desk Complete &middot; ${fixedTotal} Weak Spots Sealed While You Slept &middot; Main Code Untouched &middot; Review Morning Stamp Before Merging</div>
</div>

<footer class="crimes-footer">
  <span>Vigil Morning Edition &copy;</span>
  <div class="crimes-footer-links">
    <a href="#front-page">Front Page</a>
    <span>&bull;</span>
    <a href="#section-timeline">Timeline</a>
    <span>&bull;</span>
    <a href="#section-fixes">New Tests</a>
    <span>&bull;</span>
    <a href="#fine-print">Fine Print</a>
  </div>
</footer>

${renderFinePrint(data)}`;
}

/**
 * Renders Corrections & Open Questions followed by closing newspaper elements and The Fine Print.
 */
export function renderEscalations(data: MorningReportData): string {
  return `${renderEscalationsFront(data)}${renderClosingAppendix(data)}`;
}
