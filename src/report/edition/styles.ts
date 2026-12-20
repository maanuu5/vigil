import { PAPER_CSS } from "./paper-css.js";

/**
 * Pixel-faithful broadsheet CSS rebuilt with CSS Grid + multi-column prose,
 * exact spacing scale, strict overflow guards, inline SVG data illustrations,
 * and PAPER_CSS appended at the end. Zero external assets or network requests.
 */
export const BROADSHEET_CSS = `
:root {
  --paper: #dad7cc;
  --desk: #18181b;
  --ink: #27272a;
  --ink-strong: #1b1b1b;
  --ink-soft: rgba(39, 39, 42, 0.87);
  --rule-border: #3f3f46;
  --paper-alt: #d3cfc6;
  --accent: #b93c12;
  --banner-text: #e9e4db;
  --dropcap-bg: #222222;
  --dropcap-ink: #d3cfc6;
  --font-blackletter: "UnifrakturCook", "UnifrakturMaguntia", "Old English Text MT", Georgia, serif;
  --font-headline: "Times New Roman", Times, serif;
  --font-display-sans: Impact, Haettenschweiler, "Arial Narrow Bold", "Arial Narrow", sans-serif;
  --font-body: "Iowan Old Style", "Palatino Linotype", Georgia, serif;
  --font-ui-sans: system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

::selection {
  background: #fdff32;
  color: #000000;
}

::-moz-selection {
  background: #fdff32;
  color: #000000;
}

*, *::before, *::after {
  box-sizing: border-box;
  border-radius: 0;
  box-shadow: none;
}

html {
  scroll-behavior: smooth;
}

body {
  margin: 0;
  padding: 16px;
  background: var(--desk);
  color: var(--ink);
  font-family: var(--font-body);
  font-size: 14px;
  line-height: 1.45;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background: var(--ink);
  color: var(--banner-text);
  padding: 8px 12px;
  font-family: var(--font-ui-sans);
  font-weight: 700;
}

.skip-link:focus {
  left: 16px;
  top: 16px;
}

.sheet {
  max-width: 1536px;
  margin: 0 auto;
  padding: 16px;
  background-color: var(--paper);
  color: var(--ink);
  overflow-x: clip;
}

a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 2px;
}

a:focus-visible,
button:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

img, svg, canvas {
  max-width: 100%;
  height: auto;
  display: block;
}

.section-rule {
  border: none;
  border-top: 2px solid var(--ink);
  margin: 24px 0;
}

.kicker {
  margin: 0 0 4px;
  font-family: var(--font-ui-sans);
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 13px;
  font-weight: 700;
  color: var(--accent);
  break-after: avoid;
}

.btn,
.copy-btn {
  appearance: none;
  border: 1px solid var(--ink);
  background: var(--paper);
  color: var(--ink);
  font-family: var(--font-ui-sans);
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 4px 8px;
  cursor: pointer;
}

.btn:hover,
.copy-btn:hover {
  background: var(--ink);
  color: var(--banner-text);
}

/* ------------------------------------------------------------------ */
/* 1. Info Strip + 2. Nameplate                                       */
/* ------------------------------------------------------------------ */
.info-strip {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 12px;
  margin-bottom: 12px;
  font-family: var(--font-ui-sans);
  font-size: 13px;
}

.info-left,
.info-right {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.info-right {
  align-items: flex-end;
  text-align: right;
}

.info-date {
  font-size: 16px;
  font-weight: 600;
  color: var(--ink);
}

.double-rule-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.double-rule-flex {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.rule-5 {
  display: block;
  width: 100%;
  height: 5px;
  background: var(--ink-soft);
}

.rule-2 {
  display: block;
  width: 100%;
  height: 2px;
  background: var(--ink-soft);
}

.nameplate-the {
  font-family: var(--font-blackletter);
  font-size: 48px;
  line-height: 1;
  color: var(--accent);
  padding: 0 4px;
}

.nameplate-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  padding-top: 8px;
  padding-bottom: 24px;
}

.nameplate-title {
  margin: 0;
  font-family: var(--font-blackletter);
  font-size: clamp(44px, 6.7vw, 96px);
  line-height: 1;
  font-weight: 400;
  text-align: center;
  text-wrap: balance;
  color: var(--ink);
}

.nameplate-tagline {
  margin: 0;
  font-family: var(--font-body);
  font-size: 16px;
  text-align: center;
  color: var(--ink);
}

.double-rule-mirror {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.edition-index {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 16px;
  margin-top: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--ink);
  font-family: var(--font-ui-sans);
  font-size: 12px;
}

.edition-index-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}

/* ------------------------------------------------------------------ */
/* 3. Verdict Banner & Morning Action Controls                        */
/* ------------------------------------------------------------------ */
.verdict-section {
  margin: 40px 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.verdict-banner {
  width: 100%;
  background: var(--ink);
  color: var(--banner-text);
  font-family: var(--font-display-sans);
  font-size: clamp(28px, 6vw, 96px);
  line-height: 1.05;
  text-align: center;
  text-transform: uppercase;
  letter-spacing: 0.02em;
  padding: 8px;
  max-height: 128px;
  overflow: hidden;
}

.verdict-bar {
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  align-items: start;
  gap: 16px;
  padding: 12px;
  border: 1px solid var(--ink);
}

.verdict-copy,
.verdict-command {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.verdict-command {
  align-items: flex-end;
  justify-self: end;
  max-width: 100%;
}

.merge-cmd-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  max-width: 100%;
}

.merge-cmd-row code {
  font-family: var(--mono);
  font-size: 12px;
  padding: 4px 8px;
  border: 1px solid var(--ink);
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ */
/* 4. Lead Section (50 / 50 Split)                                    */
/* ------------------------------------------------------------------ */
.lead-section {
  margin: 32px 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  align-items: start;
  gap: 20px;
}

.lead-left,
.lead-right {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.lead-right {
  gap: 16px;
}

.lead-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 800;
  font-size: clamp(28px, 3.35vw, 48px);
  line-height: 1.06;
  text-wrap: balance;
  break-after: avoid;
}

.lead-subheadline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(22px, 2.1vw, 30px);
  line-height: 1.14;
  text-wrap: balance;
  break-after: avoid;
}

.body-3col {
  column-count: 3;
  column-gap: 12px;
  column-fill: balance;
  text-align: justify;
  hyphens: auto;
  orphans: 2;
  widows: 2;
}

.body-2col {
  column-count: 2;
  column-gap: 16px;
  column-fill: balance;
  text-align: justify;
  hyphens: auto;
  orphans: 2;
  widows: 2;
}

.col-subhead {
  margin: 8px 0 4px;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 20px;
  line-height: 1.2;
  break-after: avoid;
}

.dropcap {
  float: left;
  background: var(--dropcap-bg);
  color: var(--dropcap-ink);
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 72px;
  line-height: 0.9;
  padding: 4px 16px;
  margin: 2px 10px 2px 0;
}

.tally-box {
  border-top: 2px solid var(--ink);
  border-bottom: 2px solid var(--ink);
  padding: 8px 0;
  margin-top: 8px;
  break-inside: avoid;
}

.tally-row {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 0;
  border-bottom: 1px solid var(--ink-soft);
  font-size: 13px;
}

.tally-row:last-child {
  border-bottom: none;
}

/* ------------------------------------------------------------------ */
/* Inline SVG Data Illustrations                                      */
/* ------------------------------------------------------------------ */
.data-figure {
  margin: 8px 0;
  max-width: 100%;
  break-inside: avoid;
}

.data-svg {
  width: 100%;
  height: auto;
  border: 1px solid var(--ink);
  mix-blend-mode: multiply;
}

.data-svg-lead {
  width: 100%;
  height: 500px;
}

.data-figure-portrait {
  max-width: 240px;
  margin-left: auto;
  margin-right: auto;
}

.data-figure-grayscale {
  filter: grayscale(1);
}

.fig-caption {
  margin-top: 4px;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 8px;
  font-size: 12px;
  font-style: italic;
}

.fig-credit {
  font-style: normal;
  font-family: var(--font-ui-sans);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

/* ------------------------------------------------------------------ */
/* 6. Middle Section (20% Rail + 80% [60% Center / 40% Sidebar])      */
/* ------------------------------------------------------------------ */
.middle-section {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 4fr);
  align-items: start;
  gap: 8px;
}

.middle-rail {
  min-width: 0;
  border-right: 2px solid var(--rule-border);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rail-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(22px, 2.1vw, 30px);
  line-height: 1.15;
  text-wrap: balance;
  break-after: avoid;
}

.timeline-bar {
  position: relative;
  height: 32px;
  border: 1px solid var(--ink);
  background: var(--paper);
}

.tick {
  position: absolute;
  top: 4px;
  bottom: 4px;
  width: 6px;
  margin-left: -3px;
  border: 1px solid var(--ink);
  cursor: pointer;
  padding: 0;
}

.tick-fix { background: var(--ink); }
.tick-skip { background: var(--paper); border-style: dotted; }
.tick-pause { background: var(--rule-border); }
.tick-power { background: var(--accent); width: 8px; margin-left: -4px; }

.timeline-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
}

.timeline-list li {
  border-bottom: 1px solid var(--ink-soft);
  padding-bottom: 4px;
  overflow-wrap: anywhere;
}

.middle-main {
  min-width: 0;
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  align-items: start;
  gap: 20px;
}

.middle-center,
.middle-sidebar {
  min-width: 0;
}

.middle-center {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.center-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(24px, 2.5vw, 36px);
  line-height: 1.12;
  text-wrap: balance;
  break-after: avoid;
}

.fix-entry {
  break-inside: avoid;
  margin-bottom: 12px;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--ink-soft);
}

.fix-entry p {
  margin: 0 0 4px;
  overflow-wrap: anywhere;
}

.file-meta {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--rule-border);
  overflow-wrap: anywhere;
}

.middle-sidebar {
  border: 2px solid var(--rule-border);
  padding: 8px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.alert-callout {
  border: 2px solid var(--accent);
  padding: 8px;
  break-inside: avoid;
}

.needs-item {
  border-top: 1px solid var(--ink-soft);
  padding-top: 6px;
  margin-top: 6px;
  break-inside: avoid;
  overflow-wrap: anywhere;
}

.diff-drawer {
  margin-top: 6px;
  max-width: 100%;
  min-width: 0;
}

.diff-drawer summary {
  cursor: pointer;
  font-family: var(--font-ui-sans);
  font-size: 12px;
  font-weight: 700;
}

.diff-drawer pre,
.table-wrap {
  margin: 6px 0 0;
  padding: 8px;
  border: 1px solid var(--ink);
  font-family: var(--mono);
  font-size: 12px;
  max-width: 100%;
  overflow-x: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.highlight-target {
  outline: 2px solid var(--accent);
}

/* ------------------------------------------------------------------ */
/* 7. Bottom Section (3 Equal Stories)                                */
/* ------------------------------------------------------------------ */
.bottom-section {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: start;
  gap: 20px;
}

.bottom-section.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.bottom-section.cols-1 {
  grid-template-columns: minmax(0, 1fr);
}

.bottom-story {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.bottom-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(22px, 2.2vw, 34px);
  line-height: 1.14;
  text-wrap: balance;
  break-after: avoid;
}

.bottom-body {
  font-size: 14px;
  column-count: 2;
  column-gap: 16px;
  column-fill: balance;
  text-align: justify;
  hyphens: auto;
  orphans: 2;
  widows: 2;
}

.bottom-body p {
  margin: 0 0 8px;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ */
/* 8. Stop-Press Ticker + Fine Print + 9. Finale ("The End" & Footer) */
/* ------------------------------------------------------------------ */
.stop-press {
  overflow: hidden;
  white-space: nowrap;
  width: 100%;
  border-top: 2px solid var(--ink-strong);
  border-bottom: 2px solid var(--ink-strong);
  padding: 8px 0;
  margin: 24px 0;
  font-family: var(--font-headline);
  font-size: clamp(28px, 4.5vw, 64px);
  line-height: 1.15;
}

.ticker-track {
  display: inline-flex;
  align-items: center;
  gap: 20px;
  padding-left: 100%;
  animation: ticker-scroll 24s linear infinite;
}

.ticker-track:hover {
  animation-play-state: paused;
}

.ticker-chip {
  background: #000000;
  color: var(--dropcap-ink);
  padding: 4px 12px;
  font-weight: 700;
}

@keyframes ticker-scroll {
  0% { transform: translateX(0); }
  100% { transform: translateX(-100%); }
}

details#fine-print {
  margin: 24px 0;
  border: 1px solid var(--ink);
  padding: 12px;
  max-width: 100%;
}

details#fine-print > summary {
  cursor: pointer;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 18px;
}

.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  align-items: start;
  gap: 8px;
  margin: 12px 0;
}

.metric-box {
  min-width: 0;
  border: 1px solid var(--ink);
  padding: 6px 8px;
}

.metric-label {
  font-family: var(--font-ui-sans);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
}

.metric-val {
  font-family: var(--mono);
  font-size: 13px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}

th, td {
  border: 1px solid var(--ink);
  padding: 4px 6px;
  text-align: left;
  vertical-align: top;
  overflow-wrap: anywhere;
}

.the-end {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 32px 0;
}

.the-end-label {
  font-family: var(--font-blackletter);
  font-size: clamp(40px, 5vw, 72px);
  line-height: 1;
  white-space: nowrap;
}

.broadsheet-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 28px 24px;
  border-top: 2px solid var(--ink);
  font-family: var(--font-display-sans);
  font-size: 24px;
}

.footer-items {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

/* ------------------------------------------------------------------ */
/* Responsive Breakpoints: 1100px+ | 700-1099px | <700px              */
/* ------------------------------------------------------------------ */
@media (max-width: 1099px) {
  .lead-section {
    grid-template-columns: minmax(0, 1fr);
  }

  .lead-right {
    order: -1;
  }

  .body-3col {
    column-count: 2;
  }

  .middle-section {
    grid-template-columns: minmax(0, 1fr);
  }

  .middle-rail {
    order: 2;
    border-right: none;
    border-top: 2px solid var(--rule-border);
    padding: 16px 0 0;
  }

  .bottom-section {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 699px) {
  body {
    padding: 8px;
    font-size: 16px;
  }

  .sheet {
    padding: 12px;
  }

  .info-strip,
  .verdict-bar,
  .middle-main,
  .bottom-section,
  .bottom-section.cols-2 {
    grid-template-columns: minmax(0, 1fr);
  }

  .info-right,
  .verdict-command {
    align-items: flex-start;
    text-align: left;
    justify-self: start;
  }

  .body-3col,
  .body-2col,
  .bottom-body {
    column-count: 1;
  }

  .data-svg-lead {
    height: auto;
    aspect-ratio: 640 / 500;
  }

  .broadsheet-footer {
    padding: 16px 8px;
    font-size: 20px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .stop-press {
    white-space: normal;
  }

  .ticker-track {
    display: flex;
    flex-wrap: wrap;
    padding-left: 0;
    animation: none;
  }
}

@media print {
  body {
    background: #ffffff;
    color: #000000;
    padding: 0;
  }

  .sheet {
    max-width: none;
    padding: 0;
  }

  .btn,
  .copy-btn,
  .edition-index {
    display: none;
  }

  .verdict-banner {
    background: #000000;
    color: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
}

${PAPER_CSS}
`;
