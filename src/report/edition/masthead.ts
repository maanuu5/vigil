import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  renderLeadWideIllustration,
  renderPortraitDotMatrix,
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

function renderPriorityFilesNote(data: MorningReportData): string {
  if (data.sonarTriageFiles.length === 0) {
    return "Files with the largest gaps were tested first.";
  }
  const topNames = data.sonarTriageFiles
    .slice(0, 3)
    .map((f) => `${toPlainEnglish(f.filePath)} (${f.killedItems}/${f.totalItems})`)
    .join(", ");
  return `Risky files checked first: ${topNames}.`;
}

function renderVerdictSection(data: MorningReportData): string {
  const decision = resolveMorningDecision(data);
  const safeCmd = escapeHtml(data.mergeCommand);

  return `<section id="morning-decision" class="verdict-section" aria-label="What should I do this morning">
  <div class="verdict-banner">${escapeHtml(decision.stamp)}</div>
  <div class="verdict-bar">
    <div class="verdict-copy">
      <p class="kicker">What Should I Do This Morning?</p>
      <p style="margin:0;"><strong>${escapeHtml(decision.headline)}.</strong> ${escapeHtml(decision.reason)}</p>
      <p style="margin:0;font-style:italic;">Merging adds the new tests to your project. None of your real code changes.</p>
    </div>
    <div class="verdict-command">
      <div class="merge-cmd-row">
        <code>${safeCmd}</code>
        <button type="button" class="copy-btn" data-copy="${safeCmd}">Copy command</button>
      </div>
    </div>
  </div>
</section>`;
}

/**
 * Renders the top info strip, nameplate, verdict banner, and 50/50 split lead section.
 */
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

  return `<header class="masthead" aria-label="The Vigil Morning Edition">
  <div class="info-strip">
    <div class="info-left">
      <span>Nightly Automated Test Report &middot; ${safeRunLabel} &middot; ran ${escapeHtml(data.durationLabel)} unattended</span>
      <span>Safety lock kept all production files untouched</span>
    </div>
    <div class="info-right">
      <span class="info-date">${escapeHtml(dateline)}</span>
      <span>Cost: ${escapeHtml(toPlainEnglish(data.costLabel))}</span>
    </div>
  </div>

  <div class="double-rule-row" aria-hidden="true">
    <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
    <span class="nameplate-the">the</span>
    <div class="double-rule-flex"><span class="rule-5"></span><span class="rule-2"></span></div>
  </div>

  <div class="nameplate-center">
    <h1 class="nameplate-title">Vigil Morning Edition</h1>
    <p class="nameplate-tagline">Automated tests written overnight on an isolated branch &mdash; main code untouched</p>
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
      <a href="#section-timeline">Night Log</a>
      <a href="#section-bottom">Bottom Line</a>
      <a href="#fine-print">The Fine Print</a>
    </div>
  </nav>
</header>

${renderVerdictSection(data)}

<hr class="section-rule" />

<section id="front-page" class="lead-section" aria-label="Lead Story">
  <article class="lead-left">
    <h2 class="lead-headline">${headline}</h2>
    <p class="kicker" style="margin-bottom:0;">By the Night Desk &middot; ${escapeHtml(data.durationLabel)} unattended</p>
    <div class="body-3col">
      <p style="margin-top:0;"><span class="dropcap" aria-hidden="true">${firstChar}</span>${restDeck}</p>
      <h3 class="col-subhead">Why It Matters</h3>
      <p>Every new test was checked against planted bugs in a separate copy of your repository. Real application files never opened for edits.</p>
      ${renderPortraitDotMatrix(data)}
      <h3 class="col-subhead">By the Numbers</h3>
      <div class="tally-box">
        <div class="tally-row"><span>Weak spots sealed</span><strong>${totalAdded}</strong></div>
        <div class="tally-row"><span>Bug-catch rate</span><strong>${caughtBefore}% &rarr; ${caughtAfter}%</strong></div>
        <div class="tally-row"><span>Possible real bugs</span><strong>${data.bugSuspectedItems.length}</strong></div>
        <div class="tally-row"><span>Stumped twice</span><strong>${data.escalatedItems.length}</strong></div>
        <div class="tally-row"><span>Open gaps left</span><strong>${remainingGaps}</strong></div>
        <div class="tally-row"><span>Final inspection</span><strong>${escapeHtml(inspectionText)}</strong></div>
      </div>
    </div>
  </article>

  <div class="lead-right">
    ${renderLeadWideIllustration(data)}
    <h3 class="lead-subheadline">Your tests now catch ${caughtAfter} of every 100 planted bugs</h3>
    <div class="body-2col">
      <p style="margin-top:0;">Before bed, existing checks caught ${caughtBefore} of every 100 planted mistakes. Adding ${totalAdded} verified checks overnight raised that rate to ${caughtAfter} out of 100.</p>
      <p>${escapeHtml(renderPriorityFilesNote(data))} Follow the morning stamp above when deciding whether to inspect flagged items first or merge right away.</p>
    </div>
  </div>
</section>

<hr class="section-rule" />`;
}
