import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  renderInspectionIllustration,
  renderNightWatchIllustration,
  renderSafetyLockIllustration,
} from "./illustrations.js";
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
    return "Wrapped up cleanly after the AI service hit its daily limit";
  }
  if (raw === "STOPPED_NO_PENDING") {
    return "Finished every queued test check before morning";
  }
  if (raw === "STOPPED_BUDGET") {
    return "Stopped cleanly on reaching the overnight time or budget cap";
  }
  return "Completed its scheduled overnight run";
}

function buildMiddleBannerText(data: MorningReportData): string {
  const added = data.killedMutants.length + data.fuzzFixes.length;
  const bugs = data.bugSuspectedItems.length;
  if (bugs > 0) {
    return `${added} WEAK SPOTS SEALED · ${bugs} REAL BUG${bugs === 1 ? "" : "S"} FLAGGED FOR REVIEW`;
  }
  if (data.sonarGateDetail.mergeReady === false) {
    return `${added} NEW TESTS BUILT · FINAL INSPECTION NEEDS EYES`;
  }
  return `${added} WEAK SPOTS SEALED · MAIN CODE STAYED LOCKED`;
}

function renderCatchRateChart(data: MorningReportData): string {
  const before = toCaughtPerHundred(data.baselineScore);
  const after = toCaughtPerHundred(data.finalScore);
  const beforeW = Math.round((before / 100) * 168);
  const afterW = Math.round((after / 100) * 168);

  return `<div class="chart-box">
  <p class="chart-title">Bug-catch rate out of 100</p>
  <svg class="engraving" viewBox="0 0 320 70" role="img" aria-label="Before ${before} of 100, after ${after} of 100">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.5" />
      </pattern>
    </defs>
    <text x="2" y="21" font-size="11" font-family="Arial, sans-serif" fill="currentColor">Last night</text>
    <rect x="108" y="9" width="168" height="16" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="108" y="9" width="${beforeW}" height="16" fill="none" stroke="currentColor" stroke-width="2" />
    <text x="284" y="21" font-size="11" font-weight="700" font-family="Arial, sans-serif" fill="currentColor">${before}</text>

    <text x="2" y="50" font-size="11" font-family="Arial, sans-serif" fill="currentColor">This morning</text>
    <rect x="108" y="38" width="168" height="16" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="108" y="38" width="${afterW}" height="16" fill="url(#engraved-hatch)" stroke="currentColor" stroke-width="1.4" />
    <text x="284" y="50" font-size="11" font-weight="700" font-family="Arial, sans-serif" fill="currentColor">${after}</text>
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

function renderNews1Hero(data: MorningReportData): string {
  const headline = escapeHtml(toPlainEnglish(data.headline));
  const deck = escapeHtml(toPlainEnglish(data.executiveDeck));
  const firstChar = deck.slice(0, 1) || "Y";
  const restDeck = deck.slice(1);

  const totalCaught = data.killedMutants.length + data.fuzzFixes.length;
  const caughtBefore = toCaughtPerHundred(data.baselineScore);
  const caughtAfter = toCaughtPerHundred(data.finalScore);
  const remainingGaps = Math.max(
    0,
    data.run.baselineSurvived - data.killedMutants.length - data.equivalentItems.length,
  );
  const inspectionText = formatPlainInspectionStatus(data.sonarGateDetail.status);
  const slowdowns = data.rateLimits.rateLimitBackoffs + data.rateLimits.providerFailovers;
  const stopLine = formatShiftStopReason(data);
  const paceLine =
    slowdowns > 0
      ? `The AI service asked us to slow down ${slowdowns} time${slowdowns === 1 ? "" : "s"} and waited cleanly before continuing.`
      : `The AI writer kept an uninterrupted pace across the whole shift.`;

  return `<section id="front-page" class="news1-split" aria-label="Front Page Lead Story">
  <article class="news1-left">
    <h2 class="hero-headline">${headline}</h2>
    <p class="byline-strip">By the Night Desk &middot; ${escapeHtml(data.durationLabel)} on duty</p>
    <div class="news1-three-cols">
      <div class="news1-subcol">
        <p class="lead-copy"><span class="high" aria-hidden="true">${firstChar}</span>${restDeck}</p>
        <p class="lead-copy">Every test written overnight runs in isolation on its own branch, leaving your main codebase completely safe.</p>
      </div>
      <div class="news1-subcol">
        ${renderSafetyLockIllustration()}
        <p class="lead-copy">Our safety lock verified every edit before keeping it: only test files were allowed to change.</p>
      </div>
      <div class="news1-subcol">
        <h3 class="sub-heading-serif">Morning Tally</h3>
        <div class="score-row"><span>Weak spots sealed</span><strong>${totalCaught}</strong></div>
        <div class="score-row"><span>Catch rate</span><strong>${caughtBefore} &rarr; ${caughtAfter}%</strong></div>
        <div class="score-row"><span>Possible real bugs</span><strong>${data.bugSuspectedItems.length}</strong></div>
        <div class="score-row"><span>Stumped items</span><strong>${data.escalatedItems.length}</strong></div>
        <div class="score-row"><span>Harmless skipped</span><strong>${data.equivalentItems.length}</strong></div>
        <div class="score-row"><span>Open gaps left</span><strong>${remainingGaps}</strong></div>
        <div class="score-row"><span>Final inspection</span><strong>${escapeHtml(inspectionText)}</strong></div>
      </div>
    </div>
  </article>

  <div class="news1-right">
    ${renderNightWatchIllustration(totalCaught, caughtBefore, caughtAfter)}
    <div class="news1-right-cols">
      <div class="news1-subcol">
        <h3 class="sub-heading-serif">How Your Catch Rate Changed</h3>
        <p class="lead-copy">Before bed, your existing tests caught ${caughtBefore} of every 100 planted bugs. After ${totalCaught} new overnight checks, they now catch ${caughtAfter} of every 100.</p>
        ${renderCatchRateChart(data)}
      </div>
      <div class="news1-subcol">
        <h3 class="sub-heading-serif">Shift Pace &amp; Continuity</h3>
        <p class="lead-copy">${escapeHtml(stopLine)}.</p>
        <p class="lead-copy">${escapeHtml(paceLine)}</p>
      </div>
    </div>
  </div>
</section>`;
}

/** Renders the left 20% priority-files & inspection column for the News2 band. */
export function renderPriorityLeftColumn(data: MorningReportData): string {
  const passed =
    data.sonarGateDetail.status.toUpperCase() === "OK" ||
    data.sonarGateDetail.status.toUpperCase() === "PASSED";
  const rawUrl = data.sonarGateDetail.dashboardUrl;
  const dashboardLink =
    rawUrl && /^https?:\/\//i.test(rawUrl)
      ? `<p class="lead-copy"><a href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer">Open SonarQube Cloud inspection dashboard &rarr;</a></p>`
      : "";

  const fileList =
    data.sonarTriageFiles.length > 0
      ? `<ul class="plain-list">${data.sonarTriageFiles
          .slice(0, 6)
          .map(
            (f) =>
              `<li><strong>${escapeHtml(f.filePath)}</strong> (${f.killedItems}/${f.totalItems} covered)</li>`,
          )
          .join("")}</ul>`
      : `<p class="lead-copy">Target files were ordered automatically by uncovered risk.</p>`;

  return `<aside class="news2-left" aria-label="Priority files and inspection">
  ${renderInspectionIllustration(passed)}
  <h3 class="sub-heading-serif">Files Checked First</h3>
  <p class="lead-copy">Risky files flagged by static analysis were worked ahead of safer modules:</p>
  ${fileList}
  ${dashboardLink}
</aside>`;
}

/** Renders Top, Head masthead, Morning Decision box, News1 hero split, and MiddleHead banner. */
export function renderMasthead(data: MorningReportData): string {
  const dateline = formatDateline(data.publishedAtIso, data.publishedLabel);
  const middleText = escapeHtml(buildMiddleBannerText(data));
  const repoName = data.run.targetRepo.split(/[\\/]/).at(-1) || "project";

  return `<header class="masthead" aria-label="The Vigil Morning Edition">
  <div class="masthead-top">
    <div class="masthead-top-left">
      <span class="top-primary">nightdesk@vigil.local &middot; Safety Lock Active</span>
      <div class="top-links">
        <span>Target: ${escapeHtml(repoName)}</span>
        <span>&middot;</span>
        <span>Main branch untouched</span>
      </div>
      <span>Isolated verification branch: ${escapeHtml(toPlainEnglish(data.run.shiftBranch))}</span>
    </div>
    <div class="masthead-top-right">
      <span>Automated Night Desk</span>
      <span class="top-primary">${escapeHtml(dateline)}</span>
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

  <div class="nameplate-wrap">
    <h1 class="masthead-title">Vigil Morning Edition</h1>
    <p class="masthead-tagline">Unfolding Overnight Test Findings &amp; Protecting Your Code While You Sleep</p>
  </div>

  <div class="double-rule-close" aria-hidden="true">
    <span class="rule-thin"></span>
    <span class="rule-heavy"></span>
  </div>

  <nav class="edition-index" aria-label="Inside this edition">
    <span class="index-label">Inside this edition:</span>
    <div class="edition-index-links">
      <a href="#morning-decision">Morning Decision</a>
      <a href="#front-page">Front Page</a>
      <a href="#section-escalations">Open Questions</a>
      <a href="#section-timeline">Overnight Timeline</a>
      <a href="#section-fixes">New Tests Added</a>
      <a href="#fine-print">The Fine Print</a>
    </div>
  </nav>
</header>

${renderDecisionBox(data)}
${renderNews1Hero(data)}

<hr class="section-rule" />
<div class="middle-head" role="region" aria-label="Key morning banner">
  <p class="middle-head-text">${middleText}</p>
</div>
<hr class="section-rule" />`;
}
