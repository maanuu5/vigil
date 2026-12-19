/**
 * Self-contained broadsheet newspaper styles modeled on print broadsheets
 * (warm aged newsprint, double heavy rules, charcoal drop caps, condensed
 * inverse banner, vertical column dividers, WCAG AA contrast, @media print).
 * Zero external requests, zero external fonts, zero layout-breaking overflow.
 */
export const BROADSHEET_CSS = `
:root {
  --outer-bg: #18181b;
  --paper: #e9e4db;
  --paper-alt: #dfd9ce;
  --paper-card: #ece8e0;
  --ink: #1b1b1b;
  --charcoal: #222222;
  --muted: #4b4741;
  --rule: #222222;
  --hairline: #b4ada1;
  --accent: #a6340e;
  --accent-bg: #f6e7e1;
  --ok-ink: #184a2c;
  --ok-bg: #e1ece4;
  --warn-ink: #7a4100;
  --warn-bg: #f3ead7;
  --code-bg: #dfdad0;
  --serif-display: "Old English Text MT", Didot, "Bodoni 72", "Playfair Display", Georgia, "Times New Roman", serif;
  --serif-body: Georgia, "Palatino Linotype", "Book Antiqua", "Times New Roman", serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}

html[data-theme="dark"] {
  --outer-bg: #09090b;
  --paper: #171614;
  --paper-alt: #211f1c;
  --paper-card: #1d1b18;
  --ink: #ede8df;
  --charcoal: #ebe5dc;
  --muted: #b8b0a3;
  --rule: #ded7ca;
  --hairline: #3e3a34;
  --accent: #ff7b54;
  --accent-bg: #361d17;
  --ok-ink: #82dba3;
  --ok-bg: #162b1e;
  --warn-ink: #f4c16d;
  --warn-bg: #2e2412;
  --code-bg: #25231f;
}

*, *::before, *::after {
  box-sizing: border-box;
}

html {
  scroll-behavior: smooth;
  font-size: 16px;
}

body {
  margin: 0;
  padding: 20px 14px 40px;
  color: var(--ink);
  background-color: var(--outer-bg);
  font-family: var(--serif-body);
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background: var(--charcoal);
  color: var(--paper);
  padding: 8px 14px;
  z-index: 100;
  font-weight: 700;
}

.skip-link:focus {
  left: 12px;
  top: 12px;
}

.sheet {
  max-width: 1320px;
  margin: 0 auto;
  padding: 26px 34px 44px;
  background-color: var(--paper);
  background-image:
    radial-gradient(rgba(27, 27, 27, 0.045) 1px, transparent 0),
    repeating-linear-gradient(
      0deg,
      rgba(27, 27, 27, 0.014) 0px,
      rgba(27, 27, 27, 0.014) 1px,
      transparent 1px,
      transparent 4px
    );
  background-size: 18px 18px, 100% 4px;
  border: 1px solid var(--hairline);
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.45);
}

a {
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 3px;
}

a:focus-visible,
button:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

/* ------------------------------------------------------------------ */
/* Masthead — Top Utility Strip + "the" Double-Rule Split + Nameplate */
/* ------------------------------------------------------------------ */
.masthead {
  padding-bottom: 10px;
}

.masthead-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 10px 20px;
  margin-bottom: 12px;
  font-size: 0.82rem;
  color: var(--muted);
}

.masthead-top-left,
.masthead-top-right {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.masthead-top-right {
  align-items: flex-end;
  text-align: right;
}

.edition-tag {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.12em;
  font-weight: 700;
  color: var(--ink);
  font-size: 0.92rem;
}

.masthead-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 4px;
}

.double-rule-split {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 4px 0 6px;
}

.double-rule-line {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.rule-heavy {
  display: block;
  width: 100%;
  height: 5px;
  background: var(--rule);
}

.rule-thin {
  display: block;
  width: 100%;
  height: 2px;
  background: var(--rule);
}

.split-the {
  font-family: var(--serif-display);
  font-style: italic;
  font-weight: 700;
  font-size: clamp(1.3rem, 2.2vw, 1.9rem);
  color: var(--accent);
  line-height: 1;
  letter-spacing: 0.04em;
  padding: 0 4px;
}

.masthead-title {
  margin: 2px 0 4px;
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: clamp(2.4rem, 5.4vw, 4.7rem);
  line-height: 1.02;
  letter-spacing: -0.015em;
  text-align: center;
  color: var(--ink);
}

.masthead-tagline {
  margin: 4px 0 12px;
  text-align: center;
  font-style: italic;
  font-size: 0.96rem;
  color: var(--muted);
}

.double-rule-close {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 10px;
}

.edition-index {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 14px;
  padding: 7px 4px;
  border-top: 1px solid var(--hairline);
  border-bottom: 2px solid var(--rule);
  font-size: 0.84rem;
}

.index-label {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-weight: 700;
  color: var(--accent);
  font-size: 0.92rem;
}

.edition-index-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}

.edition-index-links a {
  text-decoration: none;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
  font-weight: 600;
}

.edition-index-links a:hover {
  color: var(--accent);
  text-decoration: underline;
}

.btn,
.copy-btn {
  appearance: none;
  border: 1.5px solid var(--rule);
  background: var(--paper-card);
  color: var(--ink);
  font-family: var(--serif-body);
  font-size: 0.8rem;
  font-weight: 700;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
  padding: 4px 10px;
  cursor: pointer;
}

.btn:hover,
.copy-btn:hover {
  background: var(--charcoal);
  color: var(--paper);
}

html[data-theme="dark"] .btn:hover,
html[data-theme="dark"] .copy-btn:hover {
  background: #ede8df;
  color: #171614;
}

/* ------------------------------------------------------------------ */
/* Morning Action Desk (#morning-decision)                            */
/* ------------------------------------------------------------------ */
.decision-box {
  margin: 14px 0 18px;
  padding: 16px 20px;
  border: 2px solid var(--rule);
  outline: 1px solid var(--rule);
  outline-offset: -6px;
  background: var(--paper-card);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 14px 20px;
}

.decision-box.stamp-clear {
  border-color: var(--ok-ink);
  outline-color: var(--ok-ink);
}

.decision-box.stamp-review {
  border-color: var(--warn-ink);
  outline-color: var(--warn-ink);
}

.decision-box.stamp-blocked {
  border-color: var(--accent);
  outline-color: var(--accent);
}

.decision-main {
  flex: 1 1 320px;
  min-width: 0;
}

.decision-heading {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-size: 0.92rem;
  color: var(--muted);
  margin: 0 0 6px;
  font-weight: 700;
}

.stamp-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-bottom: 6px;
}

.stamp-seal {
  display: inline-block;
  padding: 5px 12px;
  border: 2px solid currentColor;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-weight: 700;
  font-size: 0.98rem;
  line-height: 1.15;
}

.stamp-seal.stamp-clear { color: var(--ok-ink); background: var(--ok-bg); }
.stamp-seal.stamp-review { color: var(--warn-ink); background: var(--warn-bg); }
.stamp-seal.stamp-blocked { color: var(--accent); background: var(--accent-bg); }

.decision-copy {
  margin: 4px 0 0;
  font-size: 1rem;
}

.decision-note {
  margin: 4px 0 0;
  font-size: 0.88rem;
  color: var(--muted);
  font-style: italic;
}

.merge-action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border: 1.5px solid var(--rule);
  background: var(--paper);
  max-width: 100%;
}

.merge-action code {
  font-family: var(--mono);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ */
/* MiddleHead Inverse Banner — Iconic Daily Crimes Full-Width Block   */
/* ------------------------------------------------------------------ */
.impact-banner {
  margin: 0 0 20px;
  padding: 16px 22px;
  background: var(--charcoal);
  color: var(--paper);
  text-align: center;
  border-top: 2px solid var(--rule);
  border-bottom: 2px solid var(--rule);
}

html[data-theme="dark"] .impact-banner {
  background: #ebe5dc;
  color: #171614;
}

.impact-kicker {
  margin: 0 0 4px;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.14em;
  font-size: 0.88rem;
  font-weight: 700;
  color: #ff9a76;
}

html[data-theme="dark"] .impact-kicker {
  color: #9e2d08;
}

.impact-headline {
  margin: 0;
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: clamp(1.65rem, 3.2vw, 2.75rem);
  line-height: 1.12;
  letter-spacing: -0.01em;
}

/* ------------------------------------------------------------------ */
/* Front Page Asymmetric 3-Column Broadsheet Grid                     */
/* ------------------------------------------------------------------ */
.front-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr) minmax(0, 0.95fr);
  gap: 0;
  padding-bottom: 22px;
  border-bottom: 3px solid var(--rule);
}

.front-col {
  min-width: 0;
  padding: 4px 18px;
  border-right: 1px solid var(--hairline);
}

.front-col:first-child {
  padding-left: 0;
}

.front-col:last-child {
  padding-right: 0;
  border-right: none;
}

.section-kicker,
.sec-kicker {
  margin: 0 0 6px;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.11em;
  font-size: 0.92rem;
  font-weight: 700;
  color: var(--accent);
}

.byline {
  margin: 0 0 12px;
  font-size: 0.84rem;
  color: var(--muted);
  font-style: italic;
  border-bottom: 1px solid var(--hairline);
  padding-bottom: 6px;
}

.lead-deck {
  margin: 0 0 14px;
  font-size: 1.04rem;
  line-height: 1.65;
  text-align: justify;
  hyphens: auto;
}

.dropcap-block {
  float: left;
  background: var(--charcoal);
  color: var(--paper);
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: 2.35rem;
  line-height: 0.92;
  padding: 7px 12px 6px;
  margin: 3px 10px 2px 0;
}

html[data-theme="dark"] .dropcap-block {
  background: #ede8df;
  color: #171614;
}

.pull-quote {
  margin: 14px 0;
  padding: 12px 14px;
  border-top: 2px solid var(--rule);
  border-bottom: 2px solid var(--rule);
  background: var(--paper-alt);
  display: flex;
  align-items: baseline;
  gap: 14px;
}

.pull-stat {
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: 2rem;
  line-height: 1;
  color: var(--accent);
  white-space: nowrap;
}

.pull-text {
  font-size: 0.92rem;
  color: var(--ink);
}

.chart-box {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  background: var(--paper-card);
}

.chart-title {
  margin: 0 0 6px;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 0.9rem;
  color: var(--muted);
  font-weight: 700;
}

svg.engraving {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}

.score-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  padding: 7px 0;
  border-bottom: 1px solid var(--hairline);
  font-size: 0.93rem;
}

.score-row:last-child {
  border-bottom: none;
}

.score-row strong {
  font-size: 1rem;
  text-align: right;
}

.sidebar-column {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.sidebar-box {
  border: 2px solid var(--rule);
  padding: 13px 15px;
  background: var(--paper-card);
}

.sidebar-title {
  margin: 0 0 8px;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.09em;
  font-size: 0.95rem;
  font-weight: 700;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 4px;
}

.plain-list {
  margin: 0;
  padding-left: 18px;
  font-size: 0.91rem;
}

.plain-list li {
  margin-bottom: 6px;
}

.plain-list li:last-child {
  margin-bottom: 0;
}

/* ------------------------------------------------------------------ */
/* Section Blocks & Timeline                                          */
/* ------------------------------------------------------------------ */
.section-block {
  padding: 20px 0;
  border-bottom: 2px solid var(--rule);
}

.section-heading,
.section-header h2 {
  margin: 0 0 12px;
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: clamp(1.35rem, 2.3vw, 1.85rem);
  line-height: 1.15;
}

.timeline-bar {
  position: relative;
  height: 44px;
  border: 1.5px solid var(--rule);
  background: linear-gradient(180deg, var(--paper-alt) 0%, var(--paper-card) 100%);
  margin: 8px 0 10px;
}

.tick {
  position: absolute;
  top: 7px;
  bottom: 7px;
  width: 8px;
  margin-left: -4px;
  border: 1px solid var(--ink);
  cursor: pointer;
  padding: 0;
}

.tick:hover {
  transform: scaleY(1.18);
}

.tick-fix { background: var(--charcoal); }
.tick-skip { background: var(--paper); border-style: dotted; }
.tick-pause {
  background: repeating-linear-gradient(
    45deg,
    var(--ink),
    var(--ink) 2px,
    var(--paper) 2px,
    var(--paper) 5px
  );
}
.tick-power { background: var(--accent); width: 11px; margin-left: -5px; border-width: 2px; }

.timeline-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 16px;
  font-size: 0.84rem;
  color: var(--muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-swatch {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 1px solid var(--ink);
}

/* ------------------------------------------------------------------ */
/* Secondary Stories (News3 3-Column Newspaper Cards + Safe Drawers)  */
/* ------------------------------------------------------------------ */
.stories-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.story-card {
  min-width: 0;
  border: 1px solid var(--hairline);
  border-top: 3px solid var(--rule);
  background: var(--paper-card);
  padding: 14px 15px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.story-card:target,
.brief-item:target,
.highlight-target {
  border-color: var(--accent);
  box-shadow: 0 0 0 2px var(--accent-bg);
}

.story-card-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.09em;
  font-size: 0.85rem;
  font-weight: 700;
  color: var(--accent);
}

.story-title,
.story-card h3 {
  margin: 0;
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: 1.05rem;
  line-height: 1.32;
}

.story-body {
  margin: 0;
  font-size: 0.92rem;
  line-height: 1.5;
  color: var(--ink);
}

.file-sub {
  font-family: var(--mono);
  font-size: 0.77rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 2px;
}

/* Safe dropdown drawers that NEVER break column or page width */
.diff-drawer {
  margin-top: auto;
  border-top: 1px dashed var(--hairline);
  padding-top: 8px;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
}

.diff-drawer summary {
  cursor: pointer;
  font-size: 0.88rem;
  font-weight: 700;
  color: var(--ink);
  list-style-position: inside;
}

.diff-drawer summary:hover {
  color: var(--accent);
}

.diff-drawer pre {
  margin: 8px 0 0;
  padding: 10px;
  background: var(--code-bg);
  border: 1px solid var(--hairline);
  font-family: var(--mono);
  font-size: 0.76rem;
  line-height: 1.45;
  width: 100%;
  max-width: 100%;
  max-height: 300px;
  overflow: auto;
  white-space: pre;
}

/* ------------------------------------------------------------------ */
/* Corrections & Open Questions + TheEnd Divider + Fine Print         */
/* ------------------------------------------------------------------ */
.corrections-box {
  border: 2px solid var(--rule);
  padding: 18px 20px;
  background: var(--paper-alt);
}

.alert-callout {
  border: 2px solid var(--accent);
  background: var(--accent-bg);
  padding: 14px 16px;
  margin-bottom: 14px;
}

.alert-callout h3 {
  margin: 0 0 8px;
  color: var(--accent);
  font-family: var(--serif-display);
  font-size: 1.15rem;
}

.brief-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.brief-item {
  min-width: 0;
  border: 1px solid var(--hairline);
  border-left: 3px solid var(--rule);
  padding: 10px 13px;
  background: var(--paper-card);
}

.brief-item h4 {
  margin: 0 0 4px;
  font-size: 0.98rem;
  line-height: 1.35;
}

.notice-strip {
  margin: 20px 0 12px;
  padding: 8px 12px;
  border-top: 2px solid var(--rule);
  border-bottom: 2px solid var(--rule);
  text-align: center;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-size: 0.9rem;
  font-weight: 700;
  color: var(--muted);
}

.the-end {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 14px 0 14px;
}

.the-end-label {
  font-family: var(--serif-display);
  font-style: italic;
  font-size: 1.25rem;
  font-weight: 700;
  white-space: nowrap;
  color: var(--ink);
}

details#fine-print {
  margin-top: 12px;
  border: 1.5px solid var(--rule);
  background: var(--paper-card);
  padding: 12px 16px;
  max-width: 100%;
  overflow: hidden;
}

details#fine-print > summary {
  cursor: pointer;
  font-family: var(--serif-display);
  font-weight: 700;
  font-size: 1.05rem;
}

.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin: 12px 0;
}

.metric-box {
  border: 1px solid var(--hairline);
  padding: 8px 10px;
  background: var(--paper);
}

.metric-label {
  display: block;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
  font-size: 0.78rem;
  color: var(--muted);
}

.metric-val {
  display: block;
  font-weight: 700;
  font-size: 1rem;
  margin-top: 2px;
}

.table-wrap {
  width: 100%;
  overflow-x: auto;
  margin-bottom: 14px;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

th,
td {
  border: 1px solid var(--hairline);
  padding: 6px 8px;
  text-align: left;
  vertical-align: top;
}

th {
  background: var(--paper-alt);
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
}

td code {
  font-family: var(--mono);
  font-size: 0.78rem;
}

.broadsheet-footer {
  margin-top: 18px;
  padding-top: 10px;
  border-top: 1px solid var(--hairline);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  font-size: 0.82rem;
  color: var(--muted);
}

/* ------------------------------------------------------------------ */
/* Responsive Breakpoints (3 cols -> 2 cols -> 1 col)                 */
/* ------------------------------------------------------------------ */
@media (max-width: 1023px) {
  .sheet {
    padding: 20px 20px 32px;
  }

  .front-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 18px;
  }

  .front-col {
    padding: 0 0 16px;
    border-right: none;
    border-bottom: 1px solid var(--hairline);
  }

  .front-col:first-child {
    grid-column: 1 / -1;
  }

  .front-col:nth-child(2),
  .front-col:nth-child(3) {
    border-bottom: none;
    padding-bottom: 0;
  }

  .stories-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 699px) {
  body {
    padding: 8px 6px 24px;
    font-size: 17px;
  }

  .sheet {
    padding: 16px 14px 26px;
  }

  .masthead-top,
  .masthead-top-right {
    align-items: flex-start;
    text-align: left;
  }

  .front-grid,
  .stories-grid,
  .brief-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 16px;
  }

  .front-col {
    border-right: none;
    border-bottom: 1px solid var(--hairline);
    padding: 0 0 14px;
  }

  .front-col:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  .pull-quote {
    flex-direction: column;
    gap: 4px;
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition: none !important;
    animation: none !important;
    scroll-behavior: auto !important;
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
    box-shadow: none;
    border: none;
    background: #ffffff;
    padding: 0;
  }

  .btn,
  .copy-btn,
  .edition-index {
    display: none;
  }

  .impact-banner {
    background: #000000 !important;
    color: #ffffff !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .story-card,
  .sidebar-box,
  .decision-box {
    break-inside: avoid;
  }
}
`;
