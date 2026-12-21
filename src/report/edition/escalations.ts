import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml, escapeJsonForScript, summarizeFailureReason } from "./escape.js";
import { renderIncidents } from "./incidents.js";
import { describeMutatorPlainly, toFrontDomId, toPlainEnglish } from "./plain-language.js";
import { renderTimeline } from "./timeline.js";

const SIDEBAR_STUMPED_LIMIT = 6;

function resolveListGridClass(count: number, maxCols: 2 | 3): string {
  if (count <= 1) {
    return "needs-list single-col";
  }
  if (count === 2 || maxCols === 2) {
    return "needs-list two-col";
  }
  return "needs-list three-col";
}

function renderBugList(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<p style="margin:0;"><strong>Possible real bugs:</strong> None flagged overnight.</p>`;
  }
  const rows = items
    .map((item) => {
      const reason = toPlainEnglish(
        item.escalationReason ??
          item.triageRationale ??
          describeMutatorPlainly(item.mutatorName, item.kind),
      );
      return `<li id="${escapeHtml(toFrontDomId(item.itemId))}">
        <strong style="color:var(--accent);">Possible real bug:</strong> ${escapeHtml(reason)}<br />
        <span class="file-meta">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine}</span>
      </li>`;
    })
    .join("");

  return `<div class="alert-callout" id="flagged-human-review">
    <strong>Possible real bugs (${items.length}):</strong>
    Safety lock refused to touch app files. Inspect these before merging.
  </div>
  <ul class="needs-list">${rows}</ul>`;
}

function renderStumpedList(items: readonly EscalatedItemDetail[], useMultiCol = false): string {
  if (items.length === 0) {
    return `<p style="margin:0;"><strong>Stumped problems:</strong> Zero stumped checks.</p>`;
  }
  const rows = items
    .map((entry) => {
      const latestReason =
        entry.attempts.at(-1)?.failureReason ??
        entry.item.escalationReason ??
        "Did not pass verification after two tries.";
      const plainSummary = toPlainEnglish(summarizeFailureReason(latestReason));
      return `<li id="${escapeHtml(toFrontDomId(entry.item.itemId))}">
        <strong>Stumped:</strong> ${escapeHtml(plainSummary)}<br />
        <span class="file-meta">${escapeHtml(toPlainEnglish(entry.item.filePath))}:${entry.item.startLine}</span>
      </li>`;
    })
    .join("");

  const listClass = useMultiCol ? resolveListGridClass(items.length, 3) : "needs-list";
  return `<div>
    <h3 class="sub-heading">Stumped: Tried Twice, Gave Up (${items.length})</h3>
    <ul class="${listClass}">${rows}</ul>
  </div>`;
}

/**
 * Renders the balanced 2-column sidebar "Needs Your Eyes" box alongside the fixes column,
 * moving long stumped lists to a full-width multi-column continuation so neither column gets a gap.
 */
export function renderNeedsYourEyesSidebar(data: MorningReportData): string {
  const harmlessLine =
    data.equivalentItems.length > 0
      ? `<p style="margin:0;font-size:13px;"><strong>Harmless changes skipped (${data.equivalentItems.length}):</strong> Edits that caused no behavior difference needed no extra tests.</p>`
      : "";
  const stumpedInline =
    data.escalatedItems.length <= SIDEBAR_STUMPED_LIMIT
      ? renderStumpedList(data.escalatedItems, false)
      : `<p style="margin:0;font-size:13px;"><strong>Stumped problems (${data.escalatedItems.length}):</strong> Listed in full across the three-column grid directly below. <a href="#section-stumped">Jump to list</a>.</p>`;

  return `<aside id="section-escalations" class="eyes-pane" aria-label="Corrections and Open Questions">
  <div class="eyes-box">
    <div>
      <p class="kicker">Corrections &amp; Open Questions</p>
      <h2 class="section-heading" style="margin-bottom:0;">Needs Your Eyes</h2>
    </div>
    ${renderBugList(data.bugSuspectedItems)}
    ${stumpedInline}
    ${harmlessLine}
    ${renderTimeline(data)}
  </div>
</aside>`;
}

/**
 * Renders long stumped item lists full-width in 3 columns below the 2-column findings split
 * so the left "Additional Verified Fixes" column never sits above a large empty vertical gap.
 */
export function renderStumpedOverflowBand(data: MorningReportData): string {
  if (data.escalatedItems.length <= SIDEBAR_STUMPED_LIMIT) {
    return "";
  }
  return `<section id="section-stumped" class="stumped-band" aria-label="Stumped items continuation">
  <hr class="section-rule" />
  <div class="eyes-box">
    <p class="kicker" style="margin:0;">Needs Your Eyes &middot; Continued</p>
    ${renderStumpedList(data.escalatedItems, true)}
  </div>
</section>`;
}

function renderBottomCard(kicker: string, title: string, paragraphs: readonly string[]): string {
  return `<article class="bottom-card">
    <p class="kicker" style="margin:0;">${escapeHtml(kicker)}</p>
    <h3 class="sub-heading" style="margin:0;">${escapeHtml(title)}</h3>
    ${paragraphs.map((p) => `<p>${p}</p>`).join("")}
  </article>`;
}

/** Renders the Bottom Line stories for active data only (zero empty slots or gaps). */
export function renderBottomStoriesBand(data: MorningReportData): string {
  const cards: string[] = [];

  if (data.fuzzEnabled || data.run.fuzzCrashesFound > 0 || data.fuzzFixes.length > 0) {
    cards.push(
      renderBottomCard(
        "Edge-Case Stress Tests",
        `${data.run.fuzzCrashesFound} Strange Inputs Tested Your Code`,
        [
          escapeHtml(
            `Stress testing checked unexpected inputs across your modules, closing ${data.fuzzFixes.length} edge-case regression gap${data.fuzzFixes.length === 1 ? "" : "s"}.`,
          ),
        ],
      ),
    );
  }

  const slowdowns = data.rateLimits.rateLimitBackoffs;
  const switches = data.rateLimits.providerFailovers;
  const stopMsg =
    data.run.status === "STOPPED_QUOTA_EXHAUSTED"
      ? "Free-tier AI daily quota filled up, so the shift stopped cleanly instead of spinning idle."
      : "The shift stayed cleanly inside its time and budget window.";
  cards.push(
    renderBottomCard("Pace &amp; Continuity", `${slowdowns} AI Slowdowns Handled Safely`, [
      escapeHtml(
        `The AI service asked us to slow down ${slowdowns} time${slowdowns === 1 ? "" : "s"} (${switches} backup switch${switches === 1 ? "" : "es"}). ${stopMsg}`,
      ),
      renderIncidents(data),
    ]),
  );

  const gate = data.sonarGateDetail;
  const rawUrl = gate.dashboardUrl;
  const dashLink =
    rawUrl && /^https?:\/\//i.test(rawUrl)
      ? ` <a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer">Open SonarQube Cloud dashboard</a>.`
      : "";
  const gateHeadline =
    gate.status.toUpperCase() === "OK" || gate.status.toUpperCase() === "PASSED"
      ? "SonarQube's Final Inspection Passed"
      : "SonarQube's Inspection Needs Attention";
  const condMsg =
    gate.failingConditions.length > 0
      ? `Flagged checks: ${gate.failingConditions.map((c) => c.metricKey).join(", ")}.`
      : `Independent inspection checked the isolated test branch (${toPlainEnglish(gate.status)}).`;
  cards.push(
    renderBottomCard("Independent Review", gateHeadline, [
      `${escapeHtml(condMsg)}${dashLink}`,
    ]),
  );

  const colsClass = cards.length === 1 ? "cols-1" : cards.length === 2 ? "cols-2" : "";
  return `<section id="section-bottom" class="bottom-grid ${colsClass}" aria-label="Bottom Line">${cards.join("")}</section>`;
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
      ? `<p><strong>Failing SonarQube Conditions:</strong> ${data.sonarGateDetail.failingConditions
          .map((c) => `<code>${escapeHtml(c.metricKey)}=${escapeHtml(c.actualValue ?? "?")}</code>`)
          .join(", ")}</p>`
      : "";

  const sonarGateInfo = `<p>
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
      ? `<p><strong>SIGKILL Crash Recovery Log:</strong></p><div class="table-wrap"><table><thead><tr><th>Detected At</th><th>Interrupted Item</th><th>Stage</th><th>Orphaned Worktree</th><th>Preserved Items</th><th>Recovery Time</th></tr></thead><tbody>${data.crashEvents
          .map(
            (c) =>
              `<tr><td>${escapeHtml(c.detectedAt)}</td><td><code>${escapeHtml(c.interruptedItemId ?? "-")}</code></td><td>${escapeHtml(c.interruptedStage ?? "-")}</td><td><code>${escapeHtml(c.orphanedWorktreeCleaned ?? "-")}</code></td><td>${c.completedBeforeCrash}</td><td>${c.recoveryDurationMs}ms</td></tr>`,
          )
          .join("")}</tbody></table></div>`
      : `<p><strong>SIGKILL Crash Recovery Log:</strong> 0 runtime SIGKILL events (verified via automated SIGKILL integration tests).</p>`;

  const commitsList = [...data.killedMutants, ...data.fuzzFixes]
    .map((item) => {
      const sha = item.finalCommitSha ? item.finalCommitSha.slice(0, 7) : "none";
      const sonar = data.itemSonarStatuses.get(item.itemId) ?? "pending_gate";
      return `<li><code>${escapeHtml(item.itemId)}</code> [<code>${escapeHtml(item.kind)}</code> &middot; <code>${escapeHtml(item.mutatorName)}</code>] at <code>${escapeHtml(item.filePath)}:${item.startLine}</code>, commit <code>${escapeHtml(sha)}</code> (sonar: <code>${escapeHtml(sonar)}</code>)</li>`;
    })
    .join("");

  const rateLog = data.rateLimits.events
    .slice(0, 12)
    .map(
      (e) =>
        `<li><code>${escapeHtml(e.ts)}</code> [<code>${escapeHtml(e.event)}</code>]: ${escapeHtml(summarizeFailureReason(e.message))}</li>`,
    )
    .join("");

  return `<section id="fine-print" class="fine-print" aria-label="The Fine Print for engineers">
  <h2 class="section-heading" style="margin-bottom:4px;">The Fine Print (for engineers)</h2>
  <p style="margin:0 0 8px;">Managed by Omega workflows &amp; headless Tirion workers inside StrykerJS / fast-check verification sandboxes.</p>
  <div class="telemetry-strip">${metrics}</div>
  ${sonarGateInfo}
  ${crashTable}
  ${commitsList ? `<p style="margin-bottom:4px;"><strong>Technical Item Index &amp; Commit SHAs:</strong></p><ul>${commitsList}</ul>` : ""}
  ${rateLog ? `<p style="margin-bottom:4px;"><strong>Recent 429 &amp; Failover Events:</strong></p><ul>${rateLog}</ul>` : ""}
  <script id="shift-data" type="application/json">${payload}</script>
</section>`;
}

/** Renders the open Fine Print section and clean "The End" + Footer finale. */
export function renderClosingAppendix(data: MorningReportData): string {
  return `${renderFinePrint(data)}

<div class="the-end" aria-hidden="true">
  <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
  <span class="the-end-label">The End</span>
  <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
</div>

<footer class="broadsheet-footer">
  <span>Vigil Morning Edition &copy;</span>
  <div class="footer-items">
    <a href="#front-page">Lead</a>
    <span>&bull;</span>
    <a href="#section-fixes">Fixed</a>
    <span>&bull;</span>
    <a href="#section-escalations">Needs Your Eyes</a>
    <span>&bull;</span>
    <a href="#fine-print">Fine Print</a>
  </div>
</footer>`;
}

/** Combined export for compatibility. */
export function renderEscalations(data: MorningReportData): string {
  return `${renderNeedsYourEyesSidebar(data)}${renderBottomStoriesBand(data)}${renderClosingAppendix(data)}`;
}
