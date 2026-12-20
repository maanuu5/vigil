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

function renderCatchRateMeter(data: MorningReportData): string {
  const before = toCaughtPerHundred(data.baselineScore);
  const after = toCaughtPerHundred(data.finalScore);
  const beforeW = Math.round((before / 100) * 200);
  const afterW = Math.round((after / 100) * 200);

  return `<div class="catch-meter">
  <p class="kicker" style="margin-bottom:4px;">Bug-Catch Rate (out of 100)</p>
  <svg viewBox="0 0 360 56" role="img" aria-label="Before ${before} of 100, after ${after} of 100">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.5" />
      </pattern>
    </defs>
    <text x="0" y="17" font-size="12" font-family="system-ui, sans-serif" fill="currentColor">Last night</text>
    <rect x="104" y="5" width="200" height="15" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="104" y="5" width="${beforeW}" height="15" fill="none" stroke="currentColor" stroke-width="2" />
    <text x="312" y="17" font-size="12" font-weight="700" font-family="system-ui, sans-serif" fill="currentColor">${before}%</text>

    <text x="0" y="45" font-size="12" font-family="system-ui, sans-serif" fill="currentColor">This morning</text>
    <rect x="104" y="33" width="200" height="15" fill="none" stroke="currentColor" stroke-width="1.2" />
    <rect x="104" y="33" width="${afterW}" height="15" fill="url(#engraved-hatch)" stroke="currentColor" stroke-width="1.5" />
    <text x="312" y="45" font-size="12" font-weight="700" font-family="system-ui, sans-serif" fill="currentColor">${after}%</text>
  </svg>
</div>`;
}

function renderVerdictBar(data: MorningReportData): string {
  const decision = resolveMorningDecision(data);
  const safeCmd = escapeHtml(data.mergeCommand);

  return `<section id="morning-decision" class="verdict-bar" aria-label="What should I do this morning">
  <div class="verdict-copy">
    <div class="verdict-top-row">
      <span class="verdict-stamp ${decision.toneClass}">${escapeHtml(decision.stamp)}</span>
      <p class="kicker" style="margin:0;">What Should I Do This Morning?</p>
    </div>
    <h2 class="verdict-title">${escapeHtml(decision.headline)}</h2>
    <p style="margin:0;">${escapeHtml(decision.reason)} <em>Merging adds the new tests to your project. None of your real code changes.</em></p>
  </div>
  <div class="verdict-command">
    <div class="merge-cmd-row">
      <code>${safeCmd}</code>
      <button type="button" class="copy-btn" data-copy="${safeCmd}">Copy command</button>
    </div>
  </div>
</section>`;
}

/** Renders top strip, refined nameplate, morning verdict bar, and balanced Lead Story. */
export function renderMasthead(data: MorningReportData): string {
  const dateline = formatDateline(data.publishedAtIso, data.publishedLabel);
  const headline = escapeHtml(toPlainEnglish(data.headline));
  const deck = escapeHtml(toPlainEnglish(data.executiveDeck));
  const firstChar = deck.slice(0, 1) || "Y";
  const restDeck = deck.slice(1);
  const totalAdded = data.killedMutants.length + data.fuzzFixes.length;
  const caughtBefore = toCaughtPerHundred(data.baselineScore);
  const caughtAfter = toCaughtPerHundred(data.finalScore);
  const remainingGaps = Math.max(
    0,
    data.run.baselineSurvived - data.killedMutants.length - data.equivalentItems.length,
  );
  const inspectionText = formatPlainInspectionStatus(data.sonarGateDetail.status);
  const safeRunLabel = escapeHtml(toPlainEnglish(data.run.runId));
  const downloadName = escapeHtml(`${toPlainEnglish(data.run.runId)}-morning-edition.html`);
  const priorityList =
    data.sonarTriageFiles.length > 0
      ? data.sonarTriageFiles
          .slice(0, 4)
          .map((f) => `${toPlainEnglish(f.filePath)} (${f.killedItems}/${f.totalItems})`)
          .join(", ")
      : "Ordered automatically by risk";

  return `<header class="masthead" aria-label="The Vigil Morning Edition">
  <div class="info-strip">
    <div class="info-left">
      <span>Nightly Automated Test Report &middot; ${safeRunLabel} &middot; ran ${escapeHtml(data.durationLabel)} unattended</span>
      <span>Safety lock kept all production code untouched</span>
    </div>
    <div class="info-right">
      <span class="info-date">${escapeHtml(dateline)}</span>
      <span>Cost: ${escapeHtml(toPlainEnglish(data.costLabel))}</span>
      <div class="info-actions">
        <button type="button" class="btn" id="download-btn" data-filename="${downloadName}">Download</button>
        <button type="button" class="btn" id="print-btn">Print</button>
      </div>
    </div>
  </div>

  <div class="double-rule-row" aria-hidden="true">
    <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
    <span class="nameplate-the">the</span>
    <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
  </div>

  <div class="nameplate-center">
    <h1 class="nameplate-title">Vigil Morning Edition</h1>
    <p class="nameplate-tagline">Overnight tests written in isolation &mdash; your main codebase stayed locked</p>
  </div>

  <div class="double-rule-mirror" aria-hidden="true">
    <span class="rule-2"></span>
    <span class="rule-5"></span>
  </div>

  <nav class="edition-index" aria-label="Inside this edition">
    <span class="kicker" style="margin:0;">Inside this edition:</span>
    <div class="edition-index-links">
      <a href="#morning-decision">Morning Decision</a>
      <a href="#front-page">Lead Story</a>
      <a href="#section-fixes">Fixed Overnight</a>
      <a href="#section-escalations">Needs Your Eyes</a>
      <a href="#section-bottom">Bottom Line</a>
      <a href="#fine-print">The Fine Print</a>
    </div>
  </nav>
</header>

${renderVerdictBar(data)}

<hr class="section-rule" />

<section id="front-page" class="lead-section" aria-label="Lead Story">
  <article class="lead-left">
    <p class="kicker" style="margin:0;">By the Night Desk &middot; ${escapeHtml(data.durationLabel)} unattended</p>
    <h2 class="lead-headline">${headline}</h2>
    <p class="lead-prose"><span class="dropcap" aria-hidden="true">${firstChar}</span>${restDeck}</p>
    ${renderCatchRateMeter(data)}
  </article>

  <aside class="lead-right tally-box" aria-label="By the numbers">
    <h3 class="sub-heading" style="margin:0;">By the Numbers</h3>
    <div class="tally-row"><span>Weak spots sealed overnight</span><strong>${totalAdded}</strong></div>
    <div class="tally-row"><span>Bug-catch rate</span><strong>${caughtBefore}% &rarr; ${caughtAfter}%</strong></div>
    <div class="tally-row"><span>Possible real bugs flagged</span><strong>${data.bugSuspectedItems.length}</strong></div>
    <div class="tally-row"><span>Problems stumped twice</span><strong>${data.escalatedItems.length}</strong></div>
    <div class="tally-row"><span>Remaining unguarded spots</span><strong>${remainingGaps}</strong></div>
    <div class="tally-row"><span>SonarQube's final inspection</span><strong>${escapeHtml(inspectionText)}</strong></div>
    <div class="tally-row"><span>Risky files worked first</span><strong style="white-space:normal;">${escapeHtml(priorityList)}</strong></div>
  </aside>
</section>

<hr class="section-rule" />`;
}
