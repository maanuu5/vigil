/**
 * Self-contained broadsheet styles modeled directly on The Daily Crimes layout:
 * aged paper texture (#dcd6cb / #E9E4DB) framed in #18181b, double 5px+2px rules,
 * burnt-orange #B93C12 accent, Old English nameplate/TheEnd, Times New Roman bold
 * headings + .high drop caps, condensed MiddleHead banner, and crisp legible
 * sans-serif normal body text. Zero external network or asset fetches.
 */
export const BROADSHEET_CSS = `
:root {
  --outer-bg: #18181b;
  --paper: #dcd6cb;
  --paper-alt: #d3ccc0;
  --paper-card: #e5dfd5;
  --ink: #1b1b1b;
  --charcoal: #222222;
  --zinc-rule: #27272a;
  --muted: #4a453e;
  --rule: #1b1b1b;
  --hairline: #a8a093;
  --accent: #b93c12;
  --accent-bg: #f6e7e1;
  --ok-ink: #184a2c;
  --ok-bg: #e1ece4;
  --warn-ink: #7a4100;
  --warn-bg: #f3ead7;
  --code-bg: #d5cfc3;
  --font-oldlondon: "Old English Text MT", "UnifrakturMaguntia", "Cloister Black", Georgia, serif;
  --font-headline: "Times New Roman", Times, Georgia, serif;
  --font-canopee: "Arial Narrow", Impact, "Franklin Gothic Condensed", "Helvetica Neue", Arial, sans-serif;
  --font-label: "Helvetica Neue", Helvetica, Arial, system-ui, sans-serif;
  --font-body: "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
}

html[data-theme="dark"] {
  --outer-bg: #09090b;
  --paper: #171614;
  --paper-alt: #211f1c;
  --paper-card: #1e1c19;
  --ink: #eee9e0;
  --charcoal: #eae3d8;
  --zinc-rule: #d4cdc0;
  --muted: #b8b0a3;
  --rule: #ded7ca;
  --hairline: #403b34;
  --accent: #ff7b54;
  --accent-bg: #361d17;
  --ok-ink: #82dba3;
  --ok-bg: #162b1e;
  --warn-ink: #f4c16d;
  --warn-bg: #2e2412;
  --code-bg: #25231f;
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
}

html {
  scroll-behavior: smooth;
  font-size: 16px;
}

body {
  margin: 0;
  padding: 16px 14px 36px;
  color: var(--ink);
  background-color: var(--outer-bg);
  font-family: var(--font-body);
  line-height: 1.58;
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
  font-family: var(--font-label);
  font-weight: 700;
}

.skip-link:focus {
  left: 12px;
  top: 12px;
}

.sheet {
  max-width: 1536px;
  margin: 0 auto;
  padding: 18px 26px 34px;
  background-color: var(--paper);
  background-image:
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.78' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='220' height='220' filter='url(%23n)' opacity='0.065'/%3E%3C/svg%3E");
  color: var(--ink);
  min-height: 100vh;
  box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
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

.section-rule {
  border: none;
  border-top: 2px solid var(--zinc-rule);
  margin: 22px 0;
}

/* ------------------------------------------------------------------ */
/* Top.tsx & Head.tsx — Exact Double Rules + Burnt-Orange "the"       */
/* ------------------------------------------------------------------ */
.masthead {
  user-select: none;
}

.masthead-top {
  font-family: var(--font-label);
  font-size: 0.78rem;
  color: var(--ink);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px 20px;
  margin-bottom: 10px;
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

.top-primary {
  font-size: 0.96rem;
  font-weight: 600;
  color: var(--ink);
}

.top-links {
  font-size: 0.85rem;
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--muted);
}

.masthead-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.double-rule-split {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 0 4px;
}

.double-rule-line {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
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
  font-family: var(--font-oldlondon);
  font-size: clamp(2rem, 3.6vw, 3rem);
  color: var(--accent);
  line-height: 1;
  padding: 0 6px;
}

.nameplate-wrap {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding-bottom: 18px;
}

.masthead-title {
  margin: 0;
  font-family: var(--font-oldlondon);
  font-weight: 600;
  font-size: clamp(2.8rem, 6.8vw, 5.7rem);
  line-height: 1;
  text-align: center;
  color: var(--ink);
}

.masthead-tagline {
  margin: 0;
  font-family: var(--font-body);
  font-size: 0.98rem;
  color: var(--muted);
  text-align: center;
}

.double-rule-close {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 10px;
}

.edition-index {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px 16px;
  padding: 7px 4px;
  border-bottom: 2px solid var(--zinc-rule);
  font-family: var(--font-label);
  font-size: 0.82rem;
}

.index-label {
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--accent);
}

.edition-index-links {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}

.edition-index-links a {
  text-decoration: none;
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
  font-family: var(--font-label);
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 5px 10px;
  cursor: pointer;
}

.btn:hover,
.copy-btn:hover {
  background: var(--charcoal);
  color: var(--paper);
}

html[data-theme="dark"] .btn:hover,
html[data-theme="dark"] .copy-btn:hover {
  background: #eee9e0;
  color: #171614;
}

/* ------------------------------------------------------------------ */
/* Calm Morning Decision Box                                          */
/* ------------------------------------------------------------------ */
.decision-box {
  margin: 14px 0 10px;
  padding: 14px 18px;
  border: 2px solid var(--rule);
  outline: 1px solid var(--rule);
  outline-offset: -5px;
  background: var(--paper-card);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px 18px;
}

.decision-box.stamp-clear { border-color: var(--ok-ink); outline-color: var(--ok-ink); }
.decision-box.stamp-review { border-color: var(--warn-ink); outline-color: var(--warn-ink); }
.decision-box.stamp-blocked { border-color: var(--accent); outline-color: var(--accent); }

.decision-main {
  flex: 1 1 340px;
  min-width: 0;
}

.decision-heading {
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.78rem;
  color: var(--muted);
  margin: 0 0 6px;
  font-weight: 700;
}

.stamp-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 5px;
}

.stamp-seal {
  display: inline-block;
  padding: 4px 11px;
  border: 2px solid currentColor;
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-weight: 800;
  font-size: 0.88rem;
  line-height: 1.2;
}

.stamp-seal.stamp-clear { color: var(--ok-ink); background: var(--ok-bg); }
.stamp-seal.stamp-review { color: var(--warn-ink); background: var(--warn-bg); }
.stamp-seal.stamp-blocked { color: var(--accent); background: var(--accent-bg); }

.decision-copy {
  margin: 4px 0 0;
  font-size: 0.96rem;
}

.decision-note {
  margin: 3px 0 0;
  font-size: 0.85rem;
  color: var(--muted);
  font-style: italic;
}

.merge-action {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 9px 12px;
  border: 1.5px solid var(--rule);
  background: var(--paper);
  max-width: 100%;
}

.merge-action code {
  font-family: var(--mono);
  font-size: 0.81rem;
  overflow-wrap: anywhere;
}

/* ------------------------------------------------------------------ */
/* News1.tsx — Exact 50% / 50% Broadsheet Hero Split                  */
/* ------------------------------------------------------------------ */
.news1-split {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  gap: 24px;
  margin: 24px 0;
}

.news1-left,
.news1-right {
  flex: 1 1 50%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hero-headline {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 800;
  font-size: clamp(1.9rem, 3.1vw, 2.85rem);
  line-height: 1.07;
  text-align: left;
  color: var(--ink);
}

.byline-strip {
  margin: 0 0 4px;
  font-family: var(--font-label);
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.07em;
  color: var(--muted);
}

.news1-three-cols {
  display: flex;
  flex-direction: row;
  gap: 14px;
}

.news1-subcol {
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.lead-copy {
  margin: 0;
  font-size: 0.94rem;
  line-height: 1.58;
  text-align: left;
}

/* Exact .high block drop cap from The Daily Crimes */
.high {
  float: left;
  margin: 2px 10px 2px 0;
  padding: 2px 14px;
  background: var(--charcoal);
  color: var(--paper);
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 4rem;
  line-height: 0.95;
}

html[data-theme="dark"] .high {
  background: #eee9e0;
  color: #171614;
}

.sub-heading-serif {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: 1.25rem;
  line-height: 1.22;
}

.score-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 8px;
  padding: 6px 0;
  border-bottom: 1px solid var(--hairline);
  font-size: 0.88rem;
}

.score-row:last-child {
  border-bottom: none;
}

.score-row strong {
  font-family: var(--font-label);
  font-size: 0.9rem;
  text-align: right;
  white-space: nowrap;
}

.news1-right-cols {
  display: flex;
  flex-direction: row;
  gap: 16px;
}

.editorial-figure {
  margin: 0;
  max-width: 100%;
}

.editorial-svg {
  width: 100%;
  height: auto;
  display: block;
}

.editorial-caption {
  margin-top: 5px;
  font-family: var(--font-label);
  font-size: 0.77rem;
  color: var(--muted);
  font-style: italic;
}

.chart-box {
  margin-top: 4px;
  padding: 10px 12px;
  border: 1px solid var(--hairline);
  background: var(--paper-card);
}

.chart-title {
  margin: 0 0 6px;
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.07em;
  font-size: 0.78rem;
  color: var(--muted);
  font-weight: 700;
}

svg.engraving {
  width: 100%;
  height: auto;
  display: block;
  overflow: visible;
}

/* ------------------------------------------------------------------ */
/* MiddleHead.tsx — Full-Width Inverse Zinc Banner                    */
/* ------------------------------------------------------------------ */
.middle-head {
  background: var(--charcoal);
  color: var(--paper);
  width: 100%;
  padding: 14px 18px;
  text-align: center;
  margin: 22px 0;
}

html[data-theme="dark"] .middle-head {
  background: #eee9e0;
  color: #171614;
}

.middle-head-text {
  margin: 0;
  font-family: var(--font-canopee);
  font-weight: 700;
  font-size: clamp(2.1rem, 4.8vw, 4.2rem);
  line-height: 1.05;
  letter-spacing: 0.015em;
  text-transform: uppercase;
}

/* ------------------------------------------------------------------ */
/* News2.tsx — 1/5 Left + 3/5 Center + 2/5 Right Boxed Feature Grid   */
/* ------------------------------------------------------------------ */
.news2-layout {
  display: flex;
  flex-direction: row;
  gap: 16px;
  margin: 18px 0;
}

.news2-left {
  flex: 1 1 20%;
  min-width: 0;
  border-right: 2px solid var(--zinc-rule);
  padding-right: 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.news2-main {
  flex: 4 1 80%;
  min-width: 0;
  display: flex;
  flex-direction: row;
  gap: 18px;
}

.news2-center {
  flex: 3 1 60%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.news2-right-box {
  flex: 2 1 40%;
  min-width: 0;
  border: 2px solid var(--zinc-rule);
  padding: 14px;
  background: var(--paper-card);
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.section-heading {
  margin: 0 0 8px;
  font-family: var(--font-headline);
  font-weight: 800;
  font-size: clamp(1.5rem, 2.4vw, 2.15rem);
  line-height: 1.12;
  color: var(--ink);
}

.sec-kicker {
  margin: 0 0 4px;
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.09em;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--accent);
}

.plain-list {
  margin: 0;
  padding-left: 18px;
  font-size: 0.9rem;
}

.plain-list li {
  margin-bottom: 6px;
}

/* ------------------------------------------------------------------ */
/* Timeline & Continuity Inside News2 Right Box                       */
/* ------------------------------------------------------------------ */
.section-block {
  padding: 0;
}

.timeline-bar {
  position: relative;
  height: 40px;
  border: 1.5px solid var(--rule);
  background: linear-gradient(180deg, var(--paper-alt) 0%, var(--paper) 100%);
  margin: 6px 0 8px;
}

.tick {
  position: absolute;
  top: 6px;
  bottom: 6px;
  width: 8px;
  margin-left: -4px;
  border: 1px solid var(--ink);
  cursor: pointer;
  padding: 0;
}

.tick:hover {
  transform: scaleY(1.16);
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
  gap: 6px 12px;
  font-family: var(--font-label);
  font-size: 0.78rem;
  color: var(--muted);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-swatch {
  display: inline-block;
  width: 11px;
  height: 11px;
  border: 1px solid var(--ink);
}

.sidebar-box {
  border-top: 1px solid var(--hairline);
  padding-top: 10px;
  font-size: 0.9rem;
}

/* ------------------------------------------------------------------ */
/* Corrections & Open Questions + Digest Stories (News3)              */
/* ------------------------------------------------------------------ */
.alert-callout {
  border: 2px solid var(--accent);
  background: var(--accent-bg);
  padding: 12px 14px;
  font-size: 0.92rem;
}

.brief-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.brief-item {
  min-width: 0;
  border: 1px solid var(--hairline);
  border-left: 3px solid var(--rule);
  padding: 10px 12px;
  background: var(--paper-card);
  font-size: 0.9rem;
}

.stories-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-top: 12px;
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
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-size: 0.74rem;
  font-weight: 700;
  color: var(--accent);
}

.story-title,
.story-card h3 {
  margin: 0;
  font-family: var(--font-headline);
  font-weight: 800;
  font-size: 1.1rem;
  line-height: 1.24;
  color: var(--ink);
}

.story-body {
  margin: 0;
  font-size: 0.91rem;
  line-height: 1.52;
  color: var(--ink);
}

.file-sub {
  font-family: var(--mono);
  font-size: 0.76rem;
  color: var(--muted);
  overflow-wrap: anywhere;
}

.card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.diff-drawer {
  margin-top: auto;
  border-top: 1px dashed var(--hairline);
  padding-top: 8px;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
}

.diff-drawer summary,
.archive-drawer > summary {
  cursor: pointer;
  font-family: var(--font-label);
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--ink);
  list-style-position: inside;
}

.diff-drawer summary:hover,
.archive-drawer > summary:hover {
  color: var(--accent);
}

.diff-drawer pre {
  margin: 8px 0 0;
  padding: 10px;
  background: var(--code-bg);
  border: 1px solid var(--hairline);
  font-family: var(--mono);
  font-size: 0.75rem;
  line-height: 1.45;
  width: 100%;
  max-width: 100%;
  max-height: 280px;
  overflow: auto;
  white-space: pre;
}

.archive-drawer {
  margin-top: 14px;
  padding: 10px 14px;
  border: 1.5px solid var(--zinc-rule);
  background: var(--paper-alt);
}

/* ------------------------------------------------------------------ */
/* TheEnd.tsx + Slider.tsx + Footer.tsx + Fine Print Appendix         */
/* ------------------------------------------------------------------ */
.the-end {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 26px 0 14px;
  user-select: none;
}

.the-end-label {
  font-family: var(--font-oldlondon);
  font-size: clamp(2.4rem, 4.8vw, 4rem);
  line-height: 1;
  white-space: nowrap;
  color: var(--ink);
}

.marquee-container {
  overflow: hidden;
  white-space: nowrap;
  width: 100%;
  padding: 8px 0;
  border-top: 2px solid var(--rule);
  border-bottom: 2px solid var(--rule);
  margin: 16px 0 0;
  font-family: var(--font-headline);
  font-weight: 700;
  font-size: clamp(1.3rem, 2.8vw, 2.4rem);
}

.marquee-track {
  display: inline-block;
  padding-left: 100%;
  animation: vigil-marquee 26s linear infinite;
}

.marquee-track:hover {
  animation-play-state: paused;
}

@keyframes vigil-marquee {
  0% { transform: translateX(0); }
  100% { transform: translateX(-100%); }
}

.crimes-footer {
  padding: 20px 12px 14px;
  font-family: var(--font-canopee);
  font-size: 1.35rem;
  font-weight: 700;
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px 20px;
}

.crimes-footer-links {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.crimes-footer a {
  text-decoration: none;
}

.crimes-footer a:hover {
  color: var(--accent);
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
  font-family: var(--font-headline);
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
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-size: 0.74rem;
  color: var(--muted);
}

.metric-val {
  display: block;
  font-weight: 700;
  font-size: 0.98rem;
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
  font-family: var(--font-label);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

td code {
  font-family: var(--mono);
  font-size: 0.78rem;
}

/* ------------------------------------------------------------------ */
/* Responsive Collapse (Desktop -> Tablet -> Mobile)                  */
/* ------------------------------------------------------------------ */
@media (max-width: 1120px) {
  .news1-split,
  .news2-layout,
  .news2-main {
    flex-direction: column;
  }

  .news2-left {
    border-right: none;
    border-bottom: 2px solid var(--zinc-rule);
    padding-right: 0;
    padding-bottom: 14px;
  }

  .stories-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  body {
    padding: 8px 6px 24px;
    font-size: 16px;
  }

  .sheet {
    padding: 14px 12px 24px;
  }

  .masthead-top,
  .masthead-top-right {
    align-items: flex-start;
    text-align: left;
  }

  .news1-three-cols,
  .news1-right-cols {
    flex-direction: column;
  }

  .stories-grid,
  .brief-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    transition: none !important;
    animation: none !important;
    scroll-behavior: auto !important;
  }

  .marquee-track {
    padding-left: 12px;
    white-space: normal;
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
    background: #ffffff;
    padding: 0;
  }

  .btn,
  .copy-btn,
  .edition-index,
  .marquee-container {
    display: none;
  }

  .middle-head {
    background: #000000 !important;
    color: #ffffff !important;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .story-card,
  .decision-box,
  .news2-right-box {
    break-inside: avoid;
  }
}
`;
