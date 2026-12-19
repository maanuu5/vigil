import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  formatDateline,
  resolveMorningDecision,
  toPlainEnglish,
} from "./plain-language.js";

function renderOwlSealSvg(): string {
  return `<svg width="42" height="42" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="21" fill="none" stroke="currentColor" stroke-width="2" />
    <circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 2" />
    <circle cx="18" cy="21" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8" />
    <circle cx="30" cy="21" r="4.5" fill="none" stroke="currentColor" stroke-width="1.8" />
    <circle cx="18" cy="21" r="1.5" fill="currentColor" />
    <circle cx="30" cy="21" r="1.5" fill="currentColor" />
    <polygon points="24,24 21,28 27,28" fill="currentColor" />
    <path d="M13 13 L18 16 M35 13 L30 16" stroke="currentColor" stroke-width="2" />
  </svg>`;
}

function renderEngravedCoverageChart(data: MorningReportData): string {
  const hasLineCov = data.baselineLineCoverage !== null && data.finalLineCoverage !== null;
  const rows = [
    {
      label: "Lines Checked",
      before: data.baselineLineCoverage ?? 0,
      after: data.finalLineCoverage ?? (data.baselineLineCoverage ?? 0),
      hasData: hasLineCov,
      y: 12,
    },
    {
      label: "Bug-Catch Rate",
      before: data.baselineScore,
      after: data.finalScore,
      hasData: true,
      y: 54,
    },
  ].map((b) => {
    const beforeW = Math.max(0, Math.min(220, Math.round((b.before / 100) * 220)));
    const afterW = Math.max(0, Math.min(220, Math.round((b.after / 100) * 220)));
    const diff = b.after - b.before;
    const sign = diff >= 0 ? "+" : "";
    const caption = b.hasData
      ? `${b.before.toFixed(1)}% -> ${b.after.toFixed(1)}% (${sign}${diff.toFixed(1)}%)`
      : "Not measured";
    return [
      `<text x="0" y="${b.y + 13}" fill="currentColor" font-size="11" font-weight="700" font-family="Georgia, serif">${escapeHtml(b.label)}</text>`,
      `<rect x="118" y="${b.y}" width="220" height="17" fill="none" stroke="currentColor" stroke-width="1" />`,
      `<rect x="118" y="${b.y}" width="${afterW}" height="17" fill="url(#engraved-hatch)" />`,
      `<rect x="118" y="${b.y + 3}" width="${beforeW}" height="11" fill="currentColor" opacity="0.86" />`,
      `<text x="346" y="${b.y + 13}" fill="currentColor" font-size="10.5" font-family="ui-monospace, monospace">${escapeHtml(caption)}</text>`,
    ].join("");
  });

  return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 1 · How Strong Your Tests Are</div>
  <svg viewBox="0 0 535 90" width="100%" height="90" role="img" aria-label="Before and after test strength comparison">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="2" />
      </pattern>
    </defs>
    ${rows.join("")}
    <text x="0" y="86" fill="currentColor" font-size="10" font-family="Georgia, serif">Solid Ink = Evening Baseline · Striped = After Night Shift</text>
  </svg>
</div>`;
}

function renderEngravedFilesChart(data: MorningReportData): string {
  const modules = data.moduleBreakdown.slice(0, 5);
  if (modules.length === 0) {
    return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 2 · Files Strengthened</div>
  <p style="margin:10px 0;font-size:0.9rem;">No new test files were added during this shift.</p>
</div>`;
  }
  const maxCount = Math.max(1, ...modules.map((m) => m.count));
  const rowHeight = 22;
  const totalHeight = modules.length * rowHeight + 8;
  const svgRows = modules
    .map((m, idx) => {
      const y = idx * rowHeight + 5;
      const barW = Math.max(8, Math.round((m.count / maxCount) * 180));
      const shortName = toPlainEnglish(m.filePath.replace(/^src\//, ""));
      return [
        `<text x="0" y="${y + 13}" fill="currentColor" font-size="11" font-family="ui-monospace, monospace">${escapeHtml(shortName)}</text>`,
        `<rect x="165" y="${y + 2}" width="${barW}" height="13" fill="currentColor" />`,
        `<text x="${165 + barW + 8}" y="${y + 13}" fill="currentColor" font-size="11" font-weight="700" font-family="Georgia, serif">${m.count} caught</text>`,
      ].join("");
    })
    .join("");

  return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 2 · Where Weak Spots Were Closed</div>
  <svg viewBox="0 0 430 ${totalHeight}" width="100%" height="${totalHeight}" role="img" aria-label="Files with newly added tests">
    ${svgRows}
  </svg>
</div>`;
}

function renderDecisionBox(data: MorningReportData): string {
  const decision = resolveMorningDecision(data);
  const dashboardLink = data.sonarGateDetail.dashboardUrl
    ? `<p style="margin:6px 0 0;font-size:0.86rem;"><a href="${escapeHtml(data.sonarGateDetail.dashboardUrl)}" target="_blank" rel="noopener">Open SonarQube's final inspection report</a></p>`
    : "";

  return `
<section id="morning-decision" class="decision-box ${decision.toneClass}" aria-label="What should I do this morning">
  <div>
    <p class="decision-kicker">What should I do this morning?</p>
    <div class="decision-stamp">${escapeHtml(decision.stamp)}</div>
    <h2 class="decision-title">${escapeHtml(decision.headline)}</h2>
    <p class="decision-copy">${escapeHtml(decision.reason)}</p>
    ${dashboardLink}
  </div>
  <div class="merge-panel">
    <div class="merge-cmd-row">
      <code>${escapeHtml(data.mergeCommand)}</code>
      <button type="button" class="btn copy-btn" data-copy="${escapeHtml(data.mergeCommand)}">Copy merge command</button>
    </div>
    <p class="merge-reassure">Merging adds the new tests to your project. None of your real code changes.</p>
  </div>
</section>`;
}

function renderLeadNarrative(data: MorningReportData): string {
  const totalFixed = data.killedMutants.length + data.fuzzFixes.length;
  const beforeCatch = Math.round(data.baselineScore);
  const afterCatch = Math.round(data.finalScore);
  const pullNum = totalFixed > 0 ? `${beforeCatch} -> ${afterCatch}` : "0 gaps";
  const pullCaption =
    totalFixed > 0
      ? "out of every 100 planted bugs caught by your tests"
      : "new test gaps left unaddressed before morning";

  const leadParagraph =
    totalFixed > 0
      ? `While your team slept, our safety lock kept all production files locked and unedited while the AI writer added ${totalFixed} targeted checks inside test files alone. Closing weak spots in ${data.moduleBreakdown.length || 1} project file(s) means future edits that quietly break boundary rules or crash on strange inputs will now get caught immediately.`
      : `Our night desk ran automated checks against your project while our safety lock kept every real code file untouched. Any complex behavior that could not be verified safely or any strange input that crashed your app code was left flagged in Corrections & Open Questions for human eyes.`;

  return `
<div class="lead-body-wrap">
  <p class="dropcap" style="margin:0;">${escapeHtml(leadParagraph)}</p>
  <aside class="pull-quote" aria-label="Key morning figure">
    <span class="pull-num">${escapeHtml(pullNum)}</span>
    <span class="pull-caption">${escapeHtml(pullCaption)}</span>
  </aside>
</div>`;
}

function renderRiskyFilesBox(data: MorningReportData): string {
  if (data.sonarTriageFiles.length === 0) {
    return `
<div class="sidebar-box">
  <h3>Risky Files Checked First</h3>
  <p style="margin:0;font-size:0.9rem;color:var(--muted);">No extra risky-file priority signals were active, so the night desk worked through missed planted bugs by severity order.</p>
</div>`;
  }
  const items = data.sonarTriageFiles
    .slice(0, 4)
    .map(
      (f) =>
        `<li class="stat-row"><span><code>${escapeHtml(toPlainEnglish(f.filePath))}</code></span><span class="stat-val">${f.killedItems}/${f.totalItems} caught</span></li>`,
    )
    .join("");
  return `
<div class="sidebar-box">
  <h3>Risky Files Checked First</h3>
  <p style="margin:0 0 8px;font-size:0.86rem;color:var(--muted);">SonarQube flagged these complex or thinly tested files as highest priority.</p>
  <ul class="stat-list">${items}</ul>
</div>`;
}

function renderNightBulletinBox(data: MorningReportData): string {
  const bullets: string[] = [];
  if (data.crashEvents.length > 0) {
    bullets.push(
      `Power cut recovered ${data.crashEvents.length} time(s); picked up right where we left off without redoing finished tests.`,
    );
  } else {
    bullets.push("Ran straight through with 0 unexpected shutdowns.");
  }
  if (data.run.status === "STOPPED_QUOTA_EXHAUSTED") {
    bullets.push("Daily AI limit ran out early, so the night wrapped up safely.");
  } else if (data.rateLimits.rateLimitBackoffs > 0) {
    bullets.push(
      `The AI service asked us to slow down ${data.rateLimits.rateLimitBackoffs} time(s); traffic paced itself automatically.`,
    );
  } else {
    bullets.push("AI service responded smoothly with zero slowdown pauses.");
  }

  return `
<div class="sidebar-box">
  <h3>Night Desk Operations</h3>
  <ul style="margin:0;padding-left:18px;font-size:0.9rem;display:grid;gap:6px;">
    ${bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
  </ul>
</div>`;
}

/**
 * Renders the printed broadsheet Nameplate, Dateline, Morning Decision Box,
 * and Front Page (Lead Story + Sidebars + Engraved Charts).
 */
export function renderMasthead(data: MorningReportData): string {
  const dateline = formatDateline(data.publishedAtIso, data.publishedLabel, 1);
  const totalFixed = data.killedMutants.length + data.fuzzFixes.length;

  return `
<header class="masthead">
  <div class="masthead-top">
    <div class="ear-box ear-left">
      <span class="ear-label">Shift Weather</span>
      Main branch untouched · Cost ${escapeHtml(data.costLabel)}
    </div>
    <div class="nameplate">
      <div class="nameplate-lockup">
        ${renderOwlSealSvg()}
        <h1 class="title">The Vigil Morning Edition</h1>
      </div>
      <p class="tagline">All the bugs your tests slept through, caught before breakfast.</p>
    </div>
    <div class="ear-box ear-right">
      <div>
        <span class="ear-label">Duration</span>
        ${escapeHtml(data.durationLabel)} overnight
      </div>
      <button type="button" class="btn" id="theme-toggle">Dark Mode</button>
    </div>
  </div>
  <div class="dateline-bar">
    <span>${escapeHtml(dateline)}</span>
    <span>SonarQube Final Inspection: ${escapeHtml(data.sonarQualityGate)}</span>
  </div>
  <nav class="index-strip" aria-label="Inside this edition">
    <span class="index-label">Inside this edition:</span>
    <a href="#morning-decision">Morning Decision</a>
    <a href="#front-page">Front Page</a>
    <a href="#section-timeline">Night Chronicle</a>
    <a href="#section-fixes">What Was Fixed (${totalFixed})</a>
    <a href="#section-escalations">Corrections &amp; Open Questions</a>
    <a href="#fine-print">The Fine Print</a>
  </nav>
</header>
${renderDecisionBox(data)}
<section id="front-page" class="front-grid" aria-label="Front Page Lead Story">
  <article class="lead-story">
    <p class="story-kicker">Overnight Dispatch</p>
    <h2 class="lead-headline">${escapeHtml(toPlainEnglish(data.headline))}</h2>
    <p class="byline">By the Night Desk · Automated Verification Edition</p>
    <p class="lead-deck">${escapeHtml(toPlainEnglish(data.executiveDeck))}</p>
    ${renderLeadNarrative(data)}
    <div class="charts-grid">
      ${renderEngravedCoverageChart(data)}
      ${renderEngravedFilesChart(data)}
    </div>
  </article>
  <aside class="front-sidebar" aria-label="Edition Summary Sidebars">
    <div class="sidebar-box">
      <h3>The Night in Numbers</h3>
      <ul class="stat-list">
        <li class="stat-row"><span>Weak spots covered</span><span class="stat-val">${totalFixed}</span></li>
        <li class="stat-row"><span>Possible real bugs flagged</span><span class="stat-val">${data.bugSuspectedItems.length}</span></li>
        <li class="stat-row"><span>Problems that stumped AI</span><span class="stat-val">${data.escalatedItems.length}</span></li>
        <li class="stat-row"><span>Harmless changes skipped</span><span class="stat-val">${data.equivalentItems.length}</span></li>
        <li class="stat-row"><span>Files with stronger tests</span><span class="stat-val">${data.moduleBreakdown.length}</span></li>
      </ul>
    </div>
    ${renderRiskyFilesBox(data)}
    ${renderNightBulletinBox(data)}
  </aside>
</section>`;
}
