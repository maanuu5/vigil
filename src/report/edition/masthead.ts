import type { MorningReportData, QualityGateBadgeStatus } from "../generator.js";
import { escapeHtml } from "./escape.js";

function gateBadgeClass(status: QualityGateBadgeStatus): string {
  if (status === "PASSED") {
    return "gate-passed";
  }
  if (status === "FAILED") {
    return "gate-failed";
  }
  return "gate-unconfigured";
}

function formatDeltaLabel(value: number): string {
  const prefix = value >= 0 ? "+" : "";
  return `${prefix}${value.toFixed(1)}%`;
}

function renderEngravedCoverageChart(data: MorningReportData): string {
  const bars = [
    {
      label: "Line Coverage",
      before: data.baselineLineCoverage ?? 0,
      after: data.finalLineCoverage ?? (data.baselineLineCoverage ?? 0),
      hasData: data.baselineLineCoverage !== null && data.finalLineCoverage !== null,
      y: 12,
    },
    {
      label: "Mutation Score",
      before: data.baselineScore,
      after: data.finalScore,
      hasData: true,
      y: 56,
    },
  ];

  const rows = bars.map((b) => {
    const beforeW = Math.max(0, Math.min(240, Math.round((b.before / 100) * 240)));
    const afterW = Math.max(0, Math.min(240, Math.round((b.after / 100) * 240)));
    const caption = b.hasData
      ? `${b.before.toFixed(1)}% -> ${b.after.toFixed(1)}% (${formatDeltaLabel(b.after - b.before)})`
      : "N/A";
    return [
      `<text x="0" y="${b.y + 13}" fill="currentColor" font-size="11" font-weight="700" font-family="ui-monospace, monospace">${escapeHtml(b.label)}</text>`,
      `<rect x="130" y="${b.y}" width="240" height="18" fill="none" stroke="currentColor" stroke-width="1" />`,
      `<rect x="130" y="${b.y}" width="${afterW}" height="18" fill="url(#engraved-hatch)" />`,
      `<rect x="130" y="${b.y + 3}" width="${beforeW}" height="12" fill="currentColor" opacity="0.85" />`,
      `<text x="380" y="${b.y + 13}" fill="currentColor" font-size="11" font-family="ui-monospace, monospace">${escapeHtml(caption)}</text>`,
    ].join("");
  });

  return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 1 · Coverage Gap Comparison Chart</div>
  <svg viewBox="0 0 535 92" width="100%" height="92" role="img" aria-label="Coverage Gap Comparison Chart">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="2" />
      </pattern>
    </defs>
    ${rows.join("")}
    <text x="0" y="88" fill="currentColor" font-size="10" font-family="ui-monospace, monospace">Solid Ink = Baseline Before Shift · Hatched = Hardened Final</text>
  </svg>
</div>`;
}

function renderEngravedModuleChart(data: MorningReportData): string {
  const modules = data.moduleBreakdown.slice(0, 5);
  if (modules.length === 0) {
    return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 2 · Fixes by Module</div>
  <p style="margin: 12px 0; font-size: 0.9rem;">No module test diffs committed during this run.</p>
</div>`;
  }
  const maxCount = Math.max(1, ...modules.map((m) => m.count));
  const rowHeight = 22;
  const totalHeight = modules.length * rowHeight + 10;
  const svgRows = modules
    .map((m, idx) => {
      const y = idx * rowHeight + 6;
      const barW = Math.max(8, Math.round((m.count / maxCount) * 190));
      const shortName = m.filePath.replace(/^src\//, "");
      return [
        `<text x="0" y="${y + 13}" fill="currentColor" font-size="11" font-family="ui-monospace, monospace">${escapeHtml(shortName)}</text>`,
        `<rect x="165" y="${y + 2}" width="${barW}" height="13" fill="currentColor" />`,
        `<text x="${165 + barW + 8}" y="${y + 13}" fill="currentColor" font-size="11" font-weight="700" font-family="ui-monospace, monospace">${m.count} fix(es)</text>`,
      ].join("");
    })
    .join("");

  return `
<div class="chart-frame">
  <div class="chart-kicker">Fig. 2 · Hardened Modules Breakdown</div>
  <svg viewBox="0 0 430 ${totalHeight}" width="100%" height="${totalHeight}" role="img" aria-label="Module Fixes Chart">
    ${svgRows}
  </svg>
</div>`;
}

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

/**
 * Renders the classic black-and-white broadsheet Masthead, Gazette ears,
 * Executive Lead, engraved SVG charts, and Copyable Merge Bar.
 */
export function renderMasthead(data: MorningReportData): string {
  const gateText = `SONARQUBE QUALITY GATE: ${data.sonarQualityGate}`;

  return `
<header class="masthead">
  <div class="masthead-ears">
    <div class="ear-box">
      <strong>NIGHT SHIFT EDITION</strong><br />
      DURATION: ${escapeHtml(data.durationLabel)}<br />
      COST: ${escapeHtml(data.costLabel)}
    </div>
    <div class="masthead-brand">
      ${renderOwlSealSvg()}
      <div>
        <h1 class="title">VIGIL · MORNING EDITION</h1>
      </div>
    </div>
    <div class="controls">
      <div class="gate-badge ${gateBadgeClass(data.sonarQualityGate)}">${escapeHtml(gateText)}</div>
      <button type="button" class="btn" id="theme-toggle">Dark Mode</button>
    </div>
  </div>
  <div class="subbar">
    <span>ISSUE #01 · PUBLISHED ${escapeHtml(data.publishedLabel)} · ${escapeHtml(data.durationLabel)} UNATTENDED</span>
    <span>COST: ${escapeHtml(data.costLabel)} · RUN ${escapeHtml(data.run.runId)}</span>
  </div>
  <h2 class="headline">${escapeHtml(data.headline)}</h2>
  <p class="deck">${escapeHtml(data.executiveDeck)}</p>
  <div class="front-grid">
    ${renderEngravedCoverageChart(data)}
    ${renderEngravedModuleChart(data)}
  </div>
  <div class="merge-bar">
    <span><strong>MORNING REVIEW BRANCH:</strong> <code>${escapeHtml(data.mergeCommand)}</code></span>
    <button type="button" class="btn copy-btn" data-copy="${escapeHtml(data.mergeCommand)}">Copy merge command</button>
  </div>
</header>`;
}
