import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";

function clampPct(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function renderCaption(caption: string): string {
  return `<figcaption class="fig-caption"><span>${escapeHtml(caption)}</span><span class="fig-credit">Illustration: Night Desk</span></figcaption>`;
}

/**
 * Lead wide figure (500px tall on desktop, preserveAspectRatio="xMidYMid slice"):
 * before/after bug-catch rate engraved bar strip + halftone progress grid.
 */
export function renderLeadWideIllustration(data: MorningReportData): string {
  const before = clampPct(data.baselineScore);
  const after = clampPct(data.finalScore);
  const added = data.killedMutants.length + data.fuzzFixes.length;
  const remaining = Math.max(
    0,
    data.run.baselineSurvived - data.killedMutants.length - data.equivalentItems.length,
  );
  const beforeW = Math.round((before / 100) * 460);
  const afterW = Math.round((after / 100) * 460);
  const stepSquares = Array.from({ length: 20 }, (_, i) => {
    const x = 44 + i * 28;
    const filled = (i + 1) * 5 <= after;
    const wasFilled = (i + 1) * 5 <= before;
    const fill = filled ? (wasFilled ? "currentColor" : "var(--accent)") : "none";
    return `<rect x="${x}" y="352" width="18" height="28" fill="${fill}" stroke="currentColor" stroke-width="1.4" />`;
  }).join("");

  return `<figure class="data-figure data-figure-lead">
  <svg viewBox="0 0 640 500" preserveAspectRatio="xMidYMid slice" class="data-svg data-svg-lead" role="img" aria-label="Bug-catch rate increased from ${before}% to ${after}% across ${added} fixes">
    <defs>
      <pattern id="engraved-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.6" />
      </pattern>
      <pattern id="halftone-grid" width="8" height="8" patternUnits="userSpaceOnUse">
        <circle cx="2" cy="2" r="1.1" fill="currentColor" opacity="0.22" />
      </pattern>
    </defs>
    <rect x="0" y="0" width="640" height="500" fill="url(#halftone-grid)" />
    <line x1="24" y1="56" x2="616" y2="56" stroke="currentColor" stroke-width="2" />
    <text x="24" y="42" font-family="Times New Roman, serif" font-weight="700" font-size="22" fill="currentColor">NIGHT CATCH-RATE PLATE: BEFORE VS. MORNING</text>

    <text x="24" y="106" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="14" fill="currentColor">LAST NIGHT BASELINE (${before} OF 100 CAUGHT)</text>
    <rect x="24" y="120" width="460" height="44" fill="none" stroke="currentColor" stroke-width="2" />
    <rect x="24" y="120" width="${beforeW}" height="44" fill="none" stroke="currentColor" stroke-width="3" />
    <text x="498" y="150" font-family="Times New Roman, serif" font-weight="700" font-size="30" fill="currentColor">${before}%</text>

    <text x="24" y="214" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="14" fill="currentColor">THIS MORNING RESULT (${after} OF 100 CAUGHT)</text>
    <rect x="24" y="228" width="460" height="44" fill="none" stroke="currentColor" stroke-width="2" />
    <rect x="24" y="228" width="${afterW}" height="44" fill="url(#engraved-hatch)" stroke="currentColor" stroke-width="2.5" />
    <text x="498" y="258" font-family="Times New Roman, serif" font-weight="700" font-size="30" fill="var(--accent)">${after}%</text>

    <line x1="24" y1="306" x2="616" y2="306" stroke="currentColor" stroke-width="1" />
    <text x="24" y="334" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="13" fill="currentColor">EVERY BLOCK = 5% BUGS CAUGHT (ORANGE = NEWLY COVERED OVERNIGHT)</text>
    ${stepSquares}

    <line x1="24" y1="414" x2="616" y2="414" stroke="currentColor" stroke-width="1.5" />
    <text x="24" y="446" font-family="Times New Roman, serif" font-weight="700" font-size="24" fill="currentColor">${added} CLOSED</text>
    <text x="210" y="446" font-family="Times New Roman, serif" font-weight="700" font-size="24" fill="currentColor">${data.bugSuspectedItems.length} FLAGGED</text>
    <text x="408" y="446" font-family="Times New Roman, serif" font-weight="700" font-size="24" fill="currentColor">${remaining} REMAINING</text>
  </svg>
  ${renderCaption(`Measured overnight bug-catch progress (${before}% to ${after}%) across ${data.run.totalMutants} checked paths.`)}
</figure>`;
}

/**
 * Centered portrait figure (240x320) inside lead middle column: dot-matrix breakdown
 * of overnight item outcomes drawn strictly in ink on paper.
 */
export function renderPortraitDotMatrix(data: MorningReportData): string {
  const fixed = data.killedMutants.length + data.fuzzFixes.length;
  const bugs = data.bugSuspectedItems.length;
  const stumped = data.escalatedItems.length;
  const skipped = data.equivalentItems.length;
  const total = Math.max(1, fixed + bugs + stumped + skipped);

  const cells = 24;
  const fixedCells = Math.round((fixed / total) * cells);
  const bugCells = Math.round((bugs / total) * cells);
  const dots = Array.from({ length: cells }, (_, idx) => {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x = 38 + col * 48;
    const y = 62 + row * 34;
    const isFixed = idx < fixedCells;
    const isBug = idx >= fixedCells && idx < fixedCells + bugCells;
    if (isFixed) {
      return `<rect x="${x}" y="${y}" width="26" height="20" fill="currentColor" stroke="currentColor" stroke-width="1.5" />`;
    }
    if (isBug) {
      return `<rect x="${x}" y="${y}" width="26" height="20" fill="var(--accent)" stroke="currentColor" stroke-width="1.5" />`;
    }
    return `<rect x="${x}" y="${y}" width="26" height="20" fill="none" stroke="currentColor" stroke-width="1.5" />`;
  }).join("");

  return `<figure class="data-figure data-figure-portrait">
  <svg viewBox="0 0 240 320" width="240" height="320" class="data-svg" role="img" aria-label="Proportion matrix of ${fixed} fixed, ${bugs} suspected bugs, ${stumped} stumped">
    <text x="14" y="26" font-family="Times New Roman, serif" font-weight="700" font-size="14" fill="currentColor">NIGHT TALLY MATRIX</text>
    <line x1="14" y1="36" x2="226" y2="36" stroke="currentColor" stroke-width="1.5" />
    ${dots}
    <line x1="14" y1="276" x2="226" y2="276" stroke="currentColor" stroke-width="1" />
    <text x="14" y="294" font-family="Helvetica, Arial, sans-serif" font-size="11" fill="currentColor">Solid=${fixed} Fixed | Accent=${bugs} Flagged</text>
    <text x="14" y="310" font-family="Helvetica, Arial, sans-serif" font-size="11" fill="currentColor">Open=${stumped} Stumped + ${skipped} Harmless</text>
  </svg>
  ${renderCaption("Proportional outcomes across all finished checks.")}
</figure>`;
}

/**
 * Grayscale boxed sidebar figure (500x375): attention breakdown of flagged bugs & stumped items.
 */
export function renderSidebarGrayscaleChart(data: MorningReportData): string {
  const bugs = data.bugSuspectedItems.length;
  const stumped = data.escalatedItems.length;
  const skipped = data.equivalentItems.length;
  const peak = Math.max(1, bugs, stumped, skipped);
  const wBugs = Math.round((bugs / peak) * 300);
  const wStumped = Math.round((stumped / peak) * 300);
  const wSkipped = Math.round((skipped / peak) * 300);

  return `<figure class="data-figure data-figure-grayscale">
  <svg viewBox="0 0 500 375" class="data-svg" role="img" aria-label="Attention items: ${bugs} suspected bugs, ${stumped} stumped, ${skipped} harmless">
    <defs>
      <pattern id="gray-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="currentColor" stroke-width="1.8" />
      </pattern>
    </defs>
    <text x="20" y="36" font-family="Times New Roman, serif" font-weight="700" font-size="20" fill="currentColor">ITEMS WAITING FOR A HUMAN</text>
    <line x1="20" y1="48" x2="480" y2="48" stroke="currentColor" stroke-width="2" />

    <text x="20" y="96" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="14" fill="currentColor">POSSIBLE REAL BUGS (${bugs})</text>
    <rect x="20" y="108" width="300" height="36" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="20" y="108" width="${wBugs}" height="36" fill="currentColor" />

    <text x="20" y="186" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="14" fill="currentColor">STUMPED TWICE (${stumped})</text>
    <rect x="20" y="198" width="300" height="36" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="20" y="198" width="${wStumped}" height="36" fill="url(#gray-hatch)" stroke="currentColor" stroke-width="1.5" />

    <text x="20" y="276" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="14" fill="currentColor">HARMLESS SKIPPED (${skipped})</text>
    <rect x="20" y="288" width="300" height="36" fill="none" stroke="currentColor" stroke-width="1.5" />
    <rect x="20" y="288" width="${wSkipped}" height="36" fill="none" stroke="currentColor" stroke-width="2.5" stroke-dasharray="6 4" />
  </svg>
  ${renderCaption("Monochrome review load queued for your morning scan.")}
</figure>`;
}

/**
 * Story figure (500x275): bar strip or sparkline built strictly from each bottom story's metrics.
 */
export function renderStoryBarIllustration(params: {
  readonly title: string;
  readonly bars: readonly { readonly label: string; readonly value: number }[];
  readonly caption: string;
  readonly accentLast?: boolean;
}): string {
  const maxVal = Math.max(1, ...params.bars.map((b) => b.value));
  const rowHeight = 46;
  const rowsSvg = params.bars
    .slice(0, 4)
    .map((bar, idx) => {
      const y = 66 + idx * rowHeight;
      const width = Math.max(4, Math.round((bar.value / maxVal) * 260));
      const useAccent = params.accentLast && idx === params.bars.length - 1;
      const fill = useAccent ? "var(--accent)" : "currentColor";
      return `
      <text x="18" y="${y + 18}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="13" fill="currentColor">${escapeHtml(bar.label)}</text>
      <rect x="195" y="${y}" width="260" height="24" fill="none" stroke="currentColor" stroke-width="1.4" />
      <rect x="195" y="${y}" width="${width}" height="24" fill="${fill}" />
      <text x="466" y="${y + 18}" font-family="Times New Roman, serif" font-weight="700" font-size="16" fill="currentColor">${bar.value}</text>`;
    })
    .join("");

  return `<figure class="data-figure data-figure-story">
  <svg viewBox="0 0 500 275" class="data-svg" role="img" aria-label="${escapeHtml(params.title)}">
    <text x="18" y="32" font-family="Times New Roman, serif" font-weight="700" font-size="18" fill="currentColor">${escapeHtml(params.title)}</text>
    <line x1="18" y1="44" x2="482" y2="44" stroke="currentColor" stroke-width="1.5" />
    ${rowsSvg}
  </svg>
  ${renderCaption(params.caption)}
</figure>`;
}
