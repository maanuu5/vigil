import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  formatDateline,
  resolveMorningDecision,
  toPlainEnglish,
} from "./plain-language.js";

function toCaughtPerHundred(percent: number): number {
  return Math.max(0, Math.min(100, Math.round(percent)));
}

function formatPlainInspectionStatus(status: string): string {
  const normalized = status.toUpperCase();
  if (normalized === "OK" || normalized === "PASSED") {
    return "Passed";
  }
  if (normalized === "ERROR" || normalized === "FAILED") {
    return "Needs fixes";
  }
  if (normalized === "FAILED_TO_RUN" || normalized === "NOT_RUN" || normalized === "UNCONFIGURED") {
    return "Did not finish";
  }
  return toPlainEnglish(status);
}

function formatShiftStopReason(data: MorningReportData): string {
  const raw = (data.run.stopReason ?? "COMPLETED").toUpperCase();
  if (raw === "STOPPED_QUOTA_EXHAUSTED") {
    return "Stopped early after the AI service hit its daily limit";
  }
  if (raw === "STOPPED_NO_PENDING") {
    return "Finished every queued test item before morning";
  }
  if (raw === "STOPPED_BUDGET") {
    return "Stopped on reaching the night time or cost limit";
  }
  return "Completed its scheduled overnight run";
}

function renderCatchRateChart(data: MorningReportData): string {
  const before = toCaughtPerHundred(data.baselineScore);
  const after = toCaughtPerHundred(data.finalScore);
  const beforeW = Math.round((before / 100) * 188);
  const afterW = Math.round((after / 100) * 188);

  return `<div class="chart-box">
  <p class="chart-title">Bug-catch rate out of 100 planted bugs</p>
  <svg class="engraving" viewBox="0 0 340 72" role="img" aria-label="Before ${before} of 100, after ${after} of 100">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.5" />
      </pattern>
    </defs>
    <text x="2" y="21" font-size="11" font-family="Georgia, serif" fill="currentColor">Last night</text>
    <rect x="114" y="9" width="188" height="17" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="114" y="9" width="${beforeW}" height="17" fill="none" stroke="currentColor" stroke-width="2" />
    <text x="308" y="22" font-size="11" font-weight="700" font-family="Georgia, serif" fill="currentColor">${before}</text>

    <text x="2" y="51" font-size="11" font-family="Georgia, serif" fill="currentColor">This morning</text>
    <rect x="114" y="39" width="188" height="17" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="114" y="39" width="${afterW}" height="17" fill="url(#engraved-hatch)" stroke="currentColor" stroke-width="1.4" />
    <text x="308" y="52" font-size="11" font-weight="700" font-family="Georgia, serif" fill="currentColor">${after}</text>
  </svg>
</div>`;
}

function renderDecisionBox(data: MorningReportData): string {
  const decision = resolveMorningDecision(data);
  const safeCmd = escapeHtml(data.mergeCommand);

  return `<section id="morning-decision" class="decision-box ${decision.toneClass}" aria-label="What should I do this morning">
  <div class="decision-main">
    <p class="decision-heading">What should I do this morning?</p>
    <div class="stamp-row">
      <span class="stamp-seal ${decision.toneClass}">${escapeHtml(decision.stamp)}</span>
    </div>
    <p class="decision-copy"><strong>${escapeHtml(decision.headline)}</strong> &mdash; ${escapeHtml(decision.reason)}</p>
    <p class="decision-note">Merging adds the new tests to your project. None of your real code changes.</p>
  </div>
  <div class="merge-action">
    <code>${safeCmd}</code>
    <button type="button" class="copy-btn" data-copy="${safeCmd}">Copy command</button>
  </div>
</section>`;
}

function renderLeadColumn(data: MorningReportData): string {
  const deck = escapeHtml(toPlainEnglish(data.executiveDeck));
  const firstChar = deck.slice(0, 1) || "Y";
  const restDeck = deck.slice(1);
  const totalAdded = data.killedMutants.length + data.fuzzFixes.length;
  const caughtBefore = toCaughtPerHundred(data.baselineScore);
  const caughtAfter = toCaughtPerHundred(data.finalScore);
  const gain = caughtAfter - caughtBefore;
  const pullText =
    gain > 0
      ? `weak spots closed, raising bug-catch rate from ${caughtBefore} to ${caughtAfter} per 100.`
      : `new tests added overnight while your real source code remained untouched.`;

  return `<article class="front-col">
  <p class="section-kicker">Lead Story · Overnight Test Report</p>
  <p class="byline">By the Night Desk · ${escapeHtml(data.durationLabel)} on duty</p>
  <p class="lead-deck"><span class="dropcap-block" aria-hidden="true">${firstChar}</span>${restDeck}</p>
  <div class="pull-quote">
    <span class="pull-stat">${totalAdded}</span>
    <span class="pull-text">${escapeHtml(pullText)}</span>
  </div>
  ${renderCatchRateChart(data)}
</article>`;
}

function renderScorecardColumn(data: MorningReportData): string {
  const totalCaught = data.killedMutants.length + data.fuzzFixes.length;
  const caughtBefore = toCaughtPerHundred(data.baselineScore);
  const caughtAfter = toCaughtPerHundred(data.finalScore);
  const remainingGaps = Math.max(
    0,
    data.run.baselineSurvived - data.killedMutants.length - data.equivalentItems.length,
  );
  const inspectionText = formatPlainInspectionStatus(data.sonarGateDetail.status);
  const rawDashboardUrl = data.sonarGateDetail.dashboardUrl;
  const safeDashboardLink =
    rawDashboardUrl && /^https?:\/\//i.test(rawDashboardUrl)
      ? ` &middot; <a href="${escapeHtml(rawDashboardUrl)}" target="_blank" rel="noopener noreferrer">View dashboard</a>`
      : "";

  return `<div class="front-col">
  <p class="section-kicker">Night Scorecard</p>
  <p class="byline">Exact morning tallies</p>
  <div class="score-row"><span>Weak spots covered</span><strong>${totalCaught} caught</strong></div>
  <div class="score-row"><span>Bug-catch rate</span><strong>${caughtBefore} &rarr; ${caughtAfter} per 100</strong></div>
  <div class="score-row"><span>Possible real bugs flagged</span><strong>${data.bugSuspectedItems.length}</strong></div>
  <div class="score-row"><span>Stumped problems</span><strong>${data.escalatedItems.length}</strong></div>
  <div class="score-row"><span>Harmless changes skipped</span><strong>${data.equivalentItems.length}</strong></div>
  <div class="score-row"><span>Remaining unguarded spots</span><strong>${remainingGaps}</strong></div>
  <div class="score-row"><span>SonarQube's final inspection</span><strong>${escapeHtml(inspectionText)}${safeDashboardLink}</strong></div>
  <div class="score-row"><span>Safety lock status</span><strong>Active (tests only)</strong></div>
</div>`;
}

function renderRiskyFilesList(data: MorningReportData): string {
  if (data.sonarTriageFiles.length === 0) {
    return `<p>Files were worked in priority order of uncovered risk.</p>`;
  }

  const items = data.sonarTriageFiles
    .slice(0, 5)
    .map(
      (f) =>
        `<li><strong>${escapeHtml(f.filePath)}</strong> &mdash; ${f.killedItems} of ${f.totalItems} spots covered</li>`
    )
    .join("");

  return `<ul class="plain-list">${items}</ul>`;
}

function renderSidebarColumn(data: MorningReportData): string {
  const stopLine = formatShiftStopReason(data);
  const slowdowns = data.rateLimits.rateLimitBackoffs + data.rateLimits.providerFailovers;
  const slowdownLine =
    slowdowns > 0
      ? `The AI service asked us to slow down ${slowdowns} time${slowdowns === 1 ? "" : "s"} and we waited safely.`
      : `The AI writer kept a steady pace with zero slowdowns.`;

  const powerLine =
    data.crashEvents.length > 0
      ? `There ${data.crashEvents.length === 1 ? "was 1 power cut" : `were ${data.crashEvents.length} power cuts`}; we picked up without losing finished work.`
      : `Zero unexpected power cuts occurred during the shift.`;

  return `<aside class="front-col sidebar-column" aria-label="Safety and Priorities">
  <div class="sidebar-box">
    <h2 class="sidebar-title">Shift Conduct &amp; Pace</h2>
    <ul class="plain-list">
      <li>${escapeHtml(stopLine)}.</li>
      <li>${escapeHtml(slowdownLine)}</li>
      <li>${escapeHtml(powerLine)}</li>
      <li>Safety lock: the AI may only touch test files.</li>
    </ul>
  </div>
  <div class="sidebar-box">
    <h2 class="sidebar-title">Priority Files Checked</h2>
    ${renderRiskyFilesList(data)}
  </div>
</aside>`;
}

/** Renders the broadsheet masthead, action desk, inverse impact banner, and 3-column lead story. */
export function renderMasthead(data: MorningReportData): string {
  const dateline = formatDateline(data.publishedAtIso, data.publishedLabel);
  const headline = escapeHtml(toPlainEnglish(data.headline));

  return `<header class="masthead" aria-label="The Vigil Morning Edition">
  <div class="masthead-top">
    <div class="masthead-top-left">
      <span class="edition-tag">Night Shift Broadsheet</span>
      <span>Main branch untouched &middot; Tests isolated</span>
    </div>
    <div class="masthead-top-right">
      <span>${escapeHtml(dateline)}</span>
      <div class="masthead-controls">
        <button type="button" class="btn" id="theme-toggle">Dark Mode</button>
      </div>
    </div>
  </div>

  <div class="double-rule-split" aria-hidden="true">
    <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
    <span class="split-the">the</span>
    <div class="double-rule-line"><span class="rule-heavy"></span><span class="rule-thin"></span></div>
  </div>

  <h1 class="masthead-title">Vigil Morning Edition</h1>
  <p class="masthead-tagline">Tested while you slept &middot; Safety lock kept all production code untouched</p>

  <div class="double-rule-close" aria-hidden="true">
    <span class="rule-thin"></span>
    <span class="rule-heavy"></span>
  </div>

  <nav class="edition-index" aria-label="Inside this edition">
    <span class="index-label">Inside this edition:</span>
    <div class="edition-index-links">
      <a href="#morning-decision">Morning Decision</a>
      <a href="#front-page">Front Page</a>
      <a href="#section-timeline">Overnight Timeline</a>
      <a href="#section-fixes">New Tests Added</a>
      <a href="#section-incidents">Power &amp; Continuity</a>
      <a href="#section-escalations">Open Questions</a>
      <a href="#fine-print">The Fine Print</a>
    </div>
  </nav>
</header>

${renderDecisionBox(data)}

<div class="impact-banner" role="region" aria-label="Main headline">
  <p class="impact-kicker">Night Desk Dispatch</p>
  <h2 class="impact-headline">${headline}</h2>
</div>

<section id="front-page" class="front-grid" aria-label="Front Page Lead Story">
  ${renderLeadColumn(data)}
  ${renderScorecardColumn(data)}
  ${renderSidebarColumn(data)}
</section>`;
}
