import { PAPER_CSS } from "./paper-css.js";

/**
 * Clean, gap-free, zero-dropdown broadsheet styles with refined serif headings,
 * readable body typography, zero overflows, and the exact paper texture appended.
 */
export const BROADSHEET_CSS = `
:root {
  --paper: #dad7cc;
  --desk: #111113;
  --ink: #141414;
  --ink-strong: #090909;
  --ink-soft: rgba(17, 17, 17, 0.28);
  --rule-border: #1f1f1f;
  --paper-alt: rgba(255, 255, 255, 0.36);
  --accent: #a8320b;
  --banner-text: #f5f2ea;
  --dropcap-bg: #111111;
  --dropcap-ink: #f2eee4;
  --font-gothic: "UnifrakturMaguntia", "Cloister Black", "Old English Text MT", "Bodoni MT", Georgia, serif;
  --font-headline: Georgia, "Times New Roman", Times, serif;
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
  font-size: 15px;
  line-height: 1.52;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background: var(--ink-strong);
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
  max-width: 1380px;
  margin: 0 auto;
  padding: 20px 28px 32px;
  background-color: var(--paper);
  color: var(--ink);
  overflow-x: clip;
}

a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}

a:focus-visible,
button:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

svg {
  max-width: 100%;
  height: auto;
  display: block;
}

.section-rule {
  border: none;
  border-top: 2px solid var(--ink);
  margin: 20px 0;
}

.kicker {
  margin: 0 0 4px;
  font-family: var(--font-ui-sans);
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--accent);
}

.btn,
.copy-btn {
  appearance: none;
  border: 1px solid var(--ink);
  background: var(--paper-alt);
  color: var(--ink);
  font-family: var(--font-ui-sans);
  font-size: 12px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 5px 10px;
  cursor: pointer;
}

.btn:hover,
.copy-btn:hover {
  background: var(--ink-strong);
  color: var(--banner-text);
}

/* ------------------------------------------------------------------ */
/* Info Strip & Nameplate                                             */
/* ------------------------------------------------------------------ */
.info-strip {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 8px 16px;
  margin-bottom: 10px;
  font-family: var(--font-ui-sans);
  font-size: 13px;
}

.info-left,
.info-right {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.info-right {
  align-items: flex-end;
  text-align: right;
}

.info-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}

.info-date {
  font-size: 15px;
  font-weight: 700;
  color: var(--ink-strong);
}

.double-rule-row {
  display: flex;
  align-items: center;
  gap: 10px;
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
  height: 4px;
  background: var(--ink-strong);
}

.rule-2 {
  display: block;
  width: 100%;
  height: 1.5px;
  background: var(--ink-strong);
}

.nameplate-the {
  font-family: var(--font-headline);
  font-style: italic;
  font-weight: 700;
  font-size: 26px;
  line-height: 1;
  color: var(--accent);
  padding: 0 4px;
}

.nameplate-center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 0 14px;
}

.nameplate-title {
  margin: 0;
  font-family: var(--font-gothic);
  font-size: clamp(36px, 4.9vw, 66px);
  line-height: 1.08;
  font-weight: 400;
  letter-spacing: 0.025em;
  text-align: center;
  text-wrap: balance;
  color: var(--ink-strong);
}

.nameplate-tagline {
  margin: 0;
  font-family: var(--font-body);
  font-style: italic;
  font-size: 15px;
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
  padding: 8px 0;
  border-bottom: 1.5px solid var(--ink);
  font-family: var(--font-ui-sans);
  font-size: 12px;
}

.edition-index-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  font-weight: 600;
}

/* ------------------------------------------------------------------ */
/* Verdict Action Bar (Clean, Dignified, Compact)                     */
/* ------------------------------------------------------------------ */
.verdict-bar {
  margin: 16px 0;
  padding: 14px 16px;
  border: 2px solid var(--ink-strong);
  background: var(--paper-alt);
  display: grid;
  grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
  align-items: center;
  gap: 14px 20px;
}

.verdict-copy,
.verdict-command {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.verdict-top-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.verdict-stamp {
  display: inline-block;
  padding: 4px 10px;
  font-family: var(--font-ui-sans);
  font-size: 13px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  border: 2px solid currentColor;
}

.verdict-stamp.stamp-clear { background: #184a2c; color: #f3efe6; border-color: #184a2c; }
.verdict-stamp.stamp-review { background: #27272a; color: #f3efe6; border-color: #27272a; }
.verdict-stamp.stamp-blocked { background: #b93c12; color: #f3efe6; border-color: #b93c12; }

.verdict-title {
  margin: 0;
  font-family: var(--font-headline);
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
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
  padding: 5px 8px;
  border: 1px solid var(--ink);
  background: var(--paper);
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ */
/* Lead Story + By The Numbers (Balanced, Zero Gaps)                  */
/* ------------------------------------------------------------------ */
.lead-section {
  display: grid;
  grid-template-columns: minmax(0, 1.45fr) minmax(0, 1fr);
  align-items: start;
  gap: 24px;
}

.lead-left,
.lead-right {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lead-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(24px, 2.5vw, 34px);
  line-height: 1.18;
  text-wrap: balance;
}

.section-heading {
  margin: 0 0 8px;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(20px, 1.9vw, 26px);
  line-height: 1.22;
  text-wrap: balance;
}

.sub-heading {
  margin: 0 0 6px;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 18px;
  line-height: 1.25;
}

.lead-prose {
  margin: 0;
  text-align: justify;
  hyphens: none;
  overflow-wrap: normal;
  word-break: normal;
}

.dropcap {
  float: left;
  background: var(--dropcap-bg);
  color: var(--dropcap-ink);
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 46px;
  line-height: 0.9;
  padding: 5px 11px;
  margin: 3px 10px 2px 0;
}

.catch-meter {
  margin-top: 4px;
  padding: 10px 12px;
  border: 1px solid var(--ink);
  background: var(--paper-alt);
}

.tally-box {
  border: 2px solid var(--rule-border);
  padding: 14px 16px;
  background: var(--paper-alt);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.tally-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 12px;
  padding: 5px 0;
  border-bottom: 1px solid var(--ink-soft);
  font-size: 14px;
}

.tally-row:last-child {
  border-bottom: none;
}

.tally-row strong {
  font-family: var(--font-ui-sans);
  font-size: 14px;
  text-align: right;
  white-space: nowrap;
}

/* ------------------------------------------------------------------ */
/* Valuable Findings Grid: Fixes Left + Needs Your Eyes Right         */
/* ------------------------------------------------------------------ */
.findings-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr);
  align-items: start;
  gap: 24px;
}

.fixes-pane,
.eyes-pane,
.stumped-band {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.fixes-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: stretch;
  gap: 14px;
}

.fixes-cards.single-col {
  grid-template-columns: minmax(0, 1fr);
}

.fix-card {
  min-width: 0;
  height: 100%;
  border: 1px solid var(--ink);
  border-top: 3px solid var(--ink-strong);
  padding: 12px;
  background: var(--paper-alt);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.fix-title {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 16px;
  line-height: 1.3;
  overflow-wrap: normal;
  word-break: normal;
}

.file-meta {
  margin: 0;
  font-family: var(--mono);
  font-size: 12px;
  color: var(--rule-border);
  overflow-wrap: anywhere;
}

.code-label {
  margin: 4px 0 2px;
  font-family: var(--font-ui-sans);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--rule-border);
}

pre.open-code {
  margin: 0;
  padding: 8px;
  border: 1px solid var(--ink);
  background: var(--paper);
  font-family: var(--mono);
  font-size: 12px;
  line-height: 1.42;
  max-width: 100%;
  max-height: 210px;
  overflow-x: auto;
  overflow-y: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.eyes-box {
  border: 2px solid var(--rule-border);
  padding: 14px 16px;
  background: var(--paper-alt);
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.eyes-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 8px 16px;
}

.alert-callout {
  border: 2px solid var(--accent);
  padding: 10px 12px;
  background: var(--paper);
  font-size: 14px;
}

.needs-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: stretch;
  gap: 10px 16px;
}

.needs-list.two-col {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.needs-list.three-col {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.needs-list li {
  min-width: 0;
  border-top: 1px solid var(--ink-soft);
  padding-top: 8px;
  font-size: 14px;
  overflow-wrap: normal;
  word-break: normal;
}

.timeline-bar {
  position: relative;
  height: 30px;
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

.tick-fix { background: var(--ink-strong); }
.tick-skip { background: var(--paper); border-style: dotted; }
.tick-pause { background: var(--rule-border); }
.tick-power { background: var(--accent); width: 8px; margin-left: -4px; }

.highlight-target {
  outline: 2px solid var(--accent);
}

/* ------------------------------------------------------------------ */
/* Bottom Line Stories (Only Active Real Information)                 */
/* ------------------------------------------------------------------ */
.bottom-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: stretch;
  gap: 20px;
}

.bottom-grid.cols-2 {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.bottom-grid.cols-1 {
  grid-template-columns: minmax(0, 1fr);
}

.bottom-card {
  min-width: 0;
  height: 100%;
  border-top: 2px solid var(--ink);
  padding-top: 10px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bottom-card p {
  margin: 0;
  font-size: 14px;
  overflow-wrap: normal;
  word-break: normal;
}

/* ------------------------------------------------------------------ */
/* Open Fine Print Appendix & Clean Finale                            */
/* ------------------------------------------------------------------ */
.fine-print {
  margin-top: 20px;
  padding: 14px 16px;
  border: 1.5px solid var(--ink);
  background: var(--paper-alt);
}

.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  align-items: stretch;
  gap: 8px;
  margin: 12px 0;
}

.metric-box {
  min-width: 0;
  height: 100%;
  border: 1px solid var(--ink);
  padding: 8px 10px;
  background: var(--paper);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
}

.metric-label {
  font-family: var(--font-ui-sans);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  line-height: 1.3;
  overflow-wrap: normal;
  word-break: normal;
}

.metric-val {
  font-family: var(--mono);
  font-size: 12.5px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
  margin-top: 8px;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
  background: var(--paper);
}

th, td {
  border: 1px solid var(--ink);
  padding: 7px 10px;
  text-align: left;
  vertical-align: top;
  overflow-wrap: normal;
  word-break: normal;
}

th {
  font-family: var(--font-ui-sans);
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  white-space: nowrap;
}

td.col-status,
td.col-action {
  white-space: nowrap;
}

td code {
  font-family: var(--mono);
  font-size: 12px;
  overflow-wrap: anywhere;
}

.the-end {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 24px 0 12px;
}

.the-end-label {
  font-family: var(--font-headline);
  font-style: italic;
  font-weight: 700;
  font-size: 22px;
  white-space: nowrap;
}

.broadsheet-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 16px;
  padding-top: 10px;
  border-top: 1px solid var(--ink);
  font-family: var(--font-ui-sans);
  font-size: 13px;
}

.footer-items {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
}

/* ------------------------------------------------------------------ */
/* Responsive Breakpoints (1100px+ -> 700-1099px -> <700px)           */
/* ------------------------------------------------------------------ */
@media (max-width: 1099px) {
  .lead-section,
  .findings-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .needs-list.three-col,
  .bottom-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .telemetry-strip {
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

  .info-right,
  .verdict-command {
    align-items: flex-start;
    text-align: left;
    justify-self: start;
  }

  .verdict-bar,
  .fixes-cards,
  .needs-list.two-col,
  .needs-list.three-col,
  .bottom-grid,
  .bottom-grid.cols-2,
  .telemetry-strip {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media print {
  html, body, .sheet {
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }

  body {
    background: var(--paper) !important;
    color: var(--ink) !important;
    padding: 0;
  }

  .sheet {
    max-width: none;
    background-color: var(--paper) !important;
    padding: 16px;
  }

  .btn,
  .copy-btn,
  .info-actions,
  .edition-index {
    display: none;
  }
}

${PAPER_CSS}
`;
