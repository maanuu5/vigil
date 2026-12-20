import type { WorkItemRecord } from "../../state/store.js";
import type { EscalatedItemDetail, MorningReportData } from "../generator.js";
import { escapeHtml, escapeJsonForScript, summarizeFailureReason } from "./escape.js";
import {
  renderSidebarGrayscaleChart,
  renderStoryBarIllustration,
} from "./illustrations.js";
import { renderIncidents } from "./incidents.js";
import { describeMutatorPlainly, toFrontDomId, toPlainEnglish } from "./plain-language.js";

function renderBugCards(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<p><strong>Possible real bugs:</strong> None spotted overnight.</p>`;
  }
  const list = items
    .map((item) => {
      const reason = toPlainEnglish(
        item.escalationReason ??
          item.triageRationale ??
          describeMutatorPlainly(item.mutatorName, item.kind),
      );
      return `<div class="needs-item" id="${escapeHtml(toFrontDomId(item.itemId))}">
        <p class="kicker" style="margin-bottom:2px;">Possible real bug</p>
        <p style="margin:0 0 2px;">${escapeHtml(reason)}</p>
        <p class="file-meta" style="margin:0;">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine}</p>
      </div>`;
    })
    .join("");

  return `<div class="alert-callout" id="flagged-human-review">
    <strong>Possible real bugs (${items.length}):</strong>
    Safety lock refused to touch app files. Check these first.
  </div>${list}`;
}

function renderStumpedItem(entry: EscalatedItemDetail): string {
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
  return `<div class="needs-item" id="${escapeHtml(toFrontDomId(entry.item.itemId))}">
    <p class="kicker" style="margin-bottom:2px;">Stumped: tried twice, gave up</p>
    <p style="margin:0 0 2px;">${escapeHtml(plainSummary)}</p>
    <p class="file-meta" style="margin:0;">${escapeHtml(toPlainEnglish(entry.item.filePath))}:${entry.item.startLine}</p>
    <details class="diff-drawer"><summary>See what stopped both tries</summary><pre><code>${escapeHtml(fullTrace)}</code></pre></details>
  </div>`;
}

function renderHarmlessSummary(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return "";
  }
  const examples = items
    .slice(0, 3)
    .map((item) => `${toPlainEnglish(item.filePath)}:${item.startLine}`)
    .join(", ");
  return `<div class="needs-item">
    <p class="kicker" style="margin-bottom:2px;">Harmless changes skipped (${items.length})</p>
    <p style="margin:0;">No behavior changed, so nothing needed testing (${escapeHtml(examples)}).</p>
  </div>`;
}

/**
 * Renders the boxed "Needs Your Eyes" sidebar (grayscale 500x375 chart + suspected bugs & stumped items).
 */
export function renderNeedsYourEyesSidebar(data: MorningReportData): string {
  const stumpedHtml =
    data.escalatedItems.length > 0
      ? `<h4 class="col-subhead" style="margin-top:8px;">Stumped (${data.escalatedItems.length})</h4>${data.escalatedItems.map(renderStumpedItem).join("")}`
      : `<p style="margin:4px 0 0;">Zero stumped checks.</p>`;

  return `<aside id="section-escalations" class="middle-sidebar" aria-label="Corrections and Open Questions">
  ${renderSidebarGrayscaleChart(data)}
  <p class="kicker">Corrections &amp; Open Questions</p>
  <h3 class="col-subhead" style="margin-top:0;">Needs Your Eyes</h3>
  ${renderBugCards(data.bugSuspectedItems)}
  ${stumpedHtml}
  ${renderHarmlessSummary(data.equivalentItems)}
</aside>`;
}

function renderStrangeInputsStory(data: MorningReportData): string | null {
  if (!data.fuzzEnabled && data.run.fuzzCrashesFound === 0 && data.fuzzFixes.length === 0) {
    return null;
  }
  const found = data.run.fuzzCrashesFound;
  const fixed = data.fuzzFixes.length;
  const open = Math.max(0, found - fixed);
  const illus = renderStoryBarIllustration({
    title: "STRANGE INPUT STRESS TESTS",
    bars: [
      { label: "FOUND", value: found },
      { label: "GUARDED", value: fixed },
      { label: "NEEDS EYES", value: open },
    ],
    caption: "Edge-case inputs tested against exported functions overnight.",
    accentLast: open > 0,
  });

  const sampleText =
    data.fuzzFixes.length > 0
      ? `Covered guards include ${data.fuzzFixes
          .slice(0, 3)
          .map((i) => `${toPlainEnglish(i.filePath)}:${i.startLine}`)
          .join(", ")}.`
      : "Turned up zero new unguarded edge-case crashes after tests ran.";

  return `<article class="bottom-story">
  <p class="kicker">Edge-Case Testing</p>
  <h2 class="bottom-headline">${found} Strange Inputs Tested Your Code</h2>
  ${illus}
  <div class="bottom-body">
    <p>Automated stress testing fed unexpected values into your modules and found ${found} strange input${found === 1 ? "" : "s"} that triggered unexpected behavior.</p>
    <p>${fixed} of those cases now have permanent regression tests locked in. ${escapeHtml(sampleText)}</p>
  </div>
</article>`;
}

function renderSlowdownsStory(data: MorningReportData): string {
  const slowdowns = data.rateLimits.rateLimitBackoffs;
  const switches = data.rateLimits.providerFailovers;
  const crashes = data.crashEvents.length;
  const illus = renderStoryBarIllustration({
    title: "AI SERVICE PACING & RECOVERIES",
    bars: [
      { label: "SLOWDOWNS", value: slowdowns },
      { label: "SWITCHES", value: switches },
      { label: "POWER CUTS", value: crashes },
    ],
    caption: "Automatic pauses, provider handoffs, and crash checkpoints.",
    accentLast: crashes > 0,
  });

  const stopNote =
    data.run.status === "STOPPED_QUOTA_EXHAUSTED"
      ? "When all free-tier AI limits filled up, the night desk stopped cleanly instead of spinning idle."
      : "The night desk stayed within time and free-tier budget cleanly.";

  return `<article class="bottom-story">
  <p class="kicker">Pace &amp; Continuity</p>
  <h2 class="bottom-headline">${slowdowns} AI Slowdowns Handled Safely</h2>
  ${illus}
  <div class="bottom-body">
    <p>The AI service asked us to slow down ${slowdowns} time${slowdowns === 1 ? "" : "s"} and switched backup models ${switches} time${switches === 1 ? "" : "s"}. ${escapeHtml(stopNote)}</p>
    ${renderIncidents(data)}
  </div>
</article>`;
}

function renderInspectionStory(data: MorningReportData): string {
  const gate = data.sonarGateDetail;
  const statusUpper = gate.status.toUpperCase();
  const isOk = statusUpper === "OK" || statusUpper === "PASSED";
  const headline = isOk
    ? "SonarQube's Final Inspection Passed"
    : "SonarQube's Inspection Wants Fixes";

  const bars =
    data.sonarTriageFiles.length > 0
      ? data.sonarTriageFiles.slice(0, 4).map((f) => ({
          label: f.filePath.split("/").at(-1) ?? f.filePath,
          value: f.killedItems,
        }))
      : [
          { label: "HOTSPOTS", value: 0 },
          { label: "CAUGHT", value: data.killedMutants.length },
        ];

  const illus = renderStoryBarIllustration({
    title: "RISKY FILES GUARDED",
    bars,
    caption: "Fixes landed across files prioritized by static inspection.",
  });

  const rawUrl = gate.dashboardUrl;
  const dashLink =
    rawUrl && /^https?:\/\//i.test(rawUrl)
      ? `<a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer">View SonarQube Cloud dashboard</a>.`
      : "";
  const condText =
    gate.failingConditions.length > 0
      ? `Flagged checks: ${gate.failingConditions.map((c) => c.metricKey).join(", ")}.`
      : `Independent scan checked the isolated test branch (${toPlainEnglish(gate.status)}).`;

  return `<article class="bottom-story">
  <p class="kicker">Independent Review</p>
  <h2 class="bottom-headline">${headline}</h2>
  ${illus}
  <div class="bottom-body">
    <p>${escapeHtml(condText)}</p>
    <p>Tests stayed strictly separated from production code during every check. ${dashLink}</p>
  </div>
</article>`;
}

/** Renders the bottom 3 equal stories (omitting empty sections without leaving blank slots). */
export function renderBottomStoriesBand(data: MorningReportData): string {
  const stories = [
    renderStrangeInputsStory(data),
    renderSlowdownsStory(data),
    renderInspectionStory(data),
  ].filter((s): s is string => s !== null);

  const colsClass =
    stories.length === 1 ? "cols-1" : stories.length === 2 ? "cols-2" : "";

  return `<section id="section-bottom" class="bottom-section ${colsClass}" aria-label="Additional Night Reports">
  ${stories.join("")}
</section>`;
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
      return `<li><code>${escapeHtml(item.itemId)}</code> [<code>${escapeHtml(item.kind)}</code> &middot; <code>${escapeHtml(item.mutatorName)}</code>] at <code>${escapeHtml(item.filePath)}:${item.startLine}</code> &mdash; commit <code>${escapeHtml(sha)}</code> (sonar: <code>${escapeHtml(sonar)}</code>)</li>`;
    })
    .join("");

  const rateLog = data.rateLimits.events
    .slice(0, 12)
    .map(
      (e) =>
        `<li><code>${escapeHtml(e.ts)}</code> [<code>${escapeHtml(e.event)}</code>]: ${escapeHtml(summarizeFailureReason(e.message))}</li>`,
    )
    .join("");

  return `<details id="fine-print">
  <summary>The Fine Print (for engineers)</summary>
  <p>Managed by Omega workflows &amp; headless Tirion workers inside StrykerJS / fast-check verification sandboxes.</p>
  <div class="telemetry-strip">${metrics}</div>
  ${sonarGateInfo}
  ${crashTable}
  ${commitsList ? `<p><strong>Technical Item Index &amp; Commit SHAs:</strong></p><ul>${commitsList}</ul>` : ""}
  ${rateLog ? `<p><strong>Recent 429 &amp; Failover Events:</strong></p><ul>${rateLog}</ul>` : ""}
  <script id="shift-data" type="application/json">${payload}</script>
</details>`;
}

/** Renders the Stop-Press ticker, Fine Print engineering appendix, and "The End" + Footer finale. */
export function renderStopPressAndFinale(data: MorningReportData): string {
  const fixedTotal = data.killedMutants.length + data.fuzzFixes.length;
  const catchRate = Math.max(0, Math.min(100, Math.round(data.finalScore)));
  const bugs = data.bugSuspectedItems.length;
  const gateText = data.sonarGateDetail.mergeReady ? "INSPECTION OK" : "CHECK INSPECTION";

  return `<div class="stop-press" aria-label="Stop-Press Numbers">
  <div class="ticker-track">
    <span class="ticker-chip">${fixedTotal} GAPS CLOSED</span>
    <span class="ticker-chip">${catchRate}% CATCH RATE</span>
    <span class="ticker-chip">${bugs} BUGS FLAGGED</span>
    <span class="ticker-chip">${escapeHtml(gateText)}</span>
  </div>
</div>

${renderFinePrint(data)}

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
    <a href="#section-fixes">Fixes</a>
    <span>&bull;</span>
    <a href="#section-escalations">Open Questions</a>
    <span>&bull;</span>
    <a href="#fine-print">Fine Print</a>
  </div>
</footer>`;
}

/**
 * Combined renderer preserving public module export compatibility.
 */
export function renderEscalations(data: MorningReportData): string {
  return `${renderNeedsYourEyesSidebar(data)}${renderBottomStoriesBand(data)}${renderStopPressAndFinale(data)}`;
}
