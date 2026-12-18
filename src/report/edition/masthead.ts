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

function renderCoverageBarSvg(params: {
  readonly label: string;
  readonly before: number | null;
  readonly after: number | null;
  readonly yOffset: number;
  readonly barColor: string;
}): string {
  const { label, before, after, yOffset, barColor } = params;
  const beforePct = before ?? 0;
  const afterPct = after ?? beforePct;
  const deltaText =
    before !== null && after !== null
      ? `${before.toFixed(1)}% -> ${after.toFixed(1)}% (${formatDeltaLabel(after - before)})`
      : "N/A";

  const beforeWidth = Math.max(0, Math.min(460, Math.round((beforePct / 100) * 460)));
  const afterWidth = Math.max(0, Math.min(460, Math.round((afterPct / 100) * 460)));

  return [
    `<text x="0" y="${yOffset + 14}" fill="currentColor" font-size="13" font-family="ui-monospace, monospace">${escapeHtml(label)}</text>`,
    `<rect x="260" y="${yOffset}" width="460" height="20" fill="#d8d2c3" opacity="0.45" rx="2" />`,
    `<rect x="260" y="${yOffset}" width="${afterWidth}" height="20" fill="${barColor}" rx="2" />`,
    `<rect x="260" y="${yOffset}" width="${beforeWidth}" height="20" fill="#1a1917" opacity="0.28" rx="2" />`,
    `<text x="734" y="${yOffset + 15}" fill="currentColor" font-size="13" font-family="ui-monospace, monospace">${escapeHtml(deltaText)}</text>`,
  ].join("");
}

/**
 * Renders the Broadsheet Masthead, Quality Gate Badge, Lead Headline, Coverage Gap SVG, and Merge Bar.
 */
export function renderMasthead(data: MorningReportData): string {
  const subBar = `ISSUE #01 · PUBLISHED ${escapeHtml(data.publishedLabel)} · ${escapeHtml(data.durationLabel)} UNATTENDED · COST: ${escapeHtml(data.costLabel)}`;
  const gateText = `SONARQUBE QUALITY GATE: ${data.sonarQualityGate}`;

  const coverageSvg = [
    `<svg viewBox="0 0 980 76" width="100%" height="76" role="img" aria-label="Coverage Gap Comparison Chart">`,
    renderCoverageBarSvg({
      label: "Line Coverage (CI baseline)",
      before: data.baselineLineCoverage,
      after: data.finalLineCoverage,
      yOffset: 6,
      barColor: "#1f4e5f",
    }),
    renderCoverageBarSvg({
      label: "Mutation Score (Fault detection)",
      before: data.baselineScore,
      after: data.finalScore,
      yOffset: 42,
      barColor: "#156d3f",
    }),
    `</svg>`,
  ].join("");

  return `
<header class="masthead">
  <div class="masthead-top">
    <div>
      <h1 class="title">VIGIL · MORNING EDITION</h1>
      <div class="subbar">${subBar} · RUN ${escapeHtml(data.run.runId)}</div>
    </div>
    <div class="controls">
      <div class="gate-badge ${gateBadgeClass(data.sonarQualityGate)}">${escapeHtml(gateText)}</div>
      <button type="button" class="btn" id="theme-toggle">Dark Mode</button>
    </div>
  </div>
  <h2 class="headline">${escapeHtml(data.headline)}</h2>
  ${coverageSvg}
  <div class="merge-bar">
    <span>Ready for review: <code>${escapeHtml(data.mergeCommand)}</code></span>
    <button type="button" class="btn copy-btn" data-copy="${escapeHtml(data.mergeCommand)}">Copy merge command</button>
  </div>
</header>`;
}
