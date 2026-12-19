/**
 * Self-contained broadsheet newspaper stylesheet for The Vigil Morning Edition.
 * Inspired by classic multi-column print newspapers: warm newsprint paper, near-black ink,
 * single restrained crimson editorial alert accent, responsive 3 -> 2 -> 1 columns,
 * accessible focus rings, reduced-motion support, inverted dark mode, and print styles.
 */
export const BROADSHEET_CSS = `
:root, [data-theme="light"] {
  --bg: #e5decb;
  --paper: #f7f3e8;
  --paper-alt: #efe9d8;
  --ink: #161412;
  --muted: #4a443d;
  --subtle: #59534a;
  --rule: #b6ae9e;
  --rule-strong: #161412;
  --accent: #991b1b;
  --accent-bg: #f9ebe9;
  --clear-ink: #14532d;
  --clear-bg: #e8f1eb;
  --review-ink: #78350f;
  --review-bg: #fbf2de;
  --code-bg: #eee8d7;
  --btn-ink: #161412;
  --btn-bg: #f7f3e8;
  --grain: rgba(22, 20, 18, 0.022);
}
[data-theme="dark"] {
  --bg: #0e0d0c;
  --paper: #181614;
  --paper-alt: #211f1b;
  --ink: #efe9dc;
  --muted: #c2bbb0;
  --subtle: #a8a095;
  --rule: #413c35;
  --rule-strong: #efe9dc;
  --accent: #f28b82;
  --accent-bg: #2e1c1b;
  --clear-ink: #81c995;
  --clear-bg: #18291f;
  --review-ink: #f6c46d;
  --review-bg: #2d2515;
  --code-bg: #22201c;
  --btn-ink: #efe9dc;
  --btn-bg: #181614;
  --grain: rgba(255, 255, 255, 0.018);
}
* { box-sizing: border-box; }
html {
  scroll-behavior: smooth;
}
html, body {
  margin: 0;
  padding: 0;
  overflow-x: hidden;
}
body {
  background: var(--bg);
  color: var(--ink);
  font-family: Georgia, Charter, "Times New Roman", Times, serif;
  font-size: 16px;
  line-height: 1.6;
  padding: 24px 14px 56px;
}
@media (max-width: 639px) {
  body {
    font-size: 17px;
    padding: 12px 8px 40px;
  }
}
:focus-visible {
  outline: 3px solid var(--accent);
  outline-offset: 2px;
}
.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  background: var(--rule-strong);
  color: var(--paper);
  padding: 8px 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85rem;
  z-index: 100;
}
.skip-link:focus { left: 12px; top: 12px; }
.sheet {
  max-width: 1220px;
  width: 100%;
  margin: 0 auto;
  background-color: var(--paper);
  background-image:
    radial-gradient(var(--grain) 1px, transparent 0),
    linear-gradient(180deg, transparent 0, var(--grain) 100%);
  background-size: 4px 4px, 100% 100%;
  border: 1px solid var(--rule-strong);
  outline: 4px solid var(--paper);
  padding: 28px 36px 36px;
  box-shadow: 0 14px 36px rgba(0, 0, 0, 0.16);
}
@media (max-width: 720px) {
  .sheet { padding: 18px 16px 28px; outline: none; }
}
.masthead {
  border-bottom: 4px double var(--rule-strong);
  padding-bottom: 14px;
  margin-bottom: 18px;
}
.masthead-top {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--rule-strong);
}
@media (max-width: 860px) {
  .masthead-top {
    grid-template-columns: minmax(0, 1fr);
    text-align: center;
  }
}
.ear-box {
  border: 1px solid var(--rule-strong);
  background: var(--paper-alt);
  padding: 7px 11px;
  font-size: 0.78rem;
  line-height: 1.4;
}
.ear-left { justify-self: start; }
.ear-right {
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
@media (max-width: 860px) {
  .ear-left, .ear-right { justify-self: center; }
}
.ear-label {
  display: block;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.09em;
  font-weight: 700;
  color: var(--subtle);
}
.nameplate {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 4px;
}
.nameplate-lockup {
  display: inline-flex;
  align-items: center;
  gap: 12px;
}
.title {
  font-family: Didot, "Bodoni 72", Georgia, "Times New Roman", serif;
  font-size: clamp(1.9rem, 4.1vw, 3.15rem);
  letter-spacing: 0.04em;
  text-transform: uppercase;
  margin: 0;
  font-weight: 700;
  line-height: 1.02;
}
.tagline {
  margin: 2px 0 0;
  font-style: italic;
  font-size: 0.94rem;
  color: var(--muted);
}
.dateline-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  padding: 7px 0;
  border-bottom: 1px solid var(--rule-strong);
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 0.85rem;
  color: var(--muted);
}
.index-strip {
  display: flex;
  align-items: center;
  gap: 8px 16px;
  flex-wrap: wrap;
  padding: 8px 0 2px;
  font-size: 0.84rem;
}
.index-label {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.09em;
  font-weight: 700;
  color: var(--subtle);
}
.index-strip a {
  color: var(--ink);
  text-decoration: none;
  border-bottom: 1px dotted var(--rule-strong);
}
.index-strip a:hover {
  color: var(--accent);
  border-bottom-style: solid;
}
button.btn {
  background: var(--btn-bg);
  color: var(--btn-ink);
  border: 1.5px solid var(--rule-strong);
  padding: 6px 12px;
  font-family: Georgia, "Times New Roman", serif;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.07em;
  font-size: 0.86rem;
  font-weight: 700;
  cursor: pointer;
}
button.btn:hover {
  background: var(--rule-strong);
  color: var(--paper);
}
.decision-box {
  border: 2px solid var(--rule-strong);
  padding: 16px 20px;
  margin-bottom: 22px;
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 18px;
  align-items: center;
}
@media (max-width: 860px) {
  .decision-box { grid-template-columns: minmax(0, 1fr); }
}
.stamp-clear { background: var(--clear-bg); border-left: 8px solid var(--clear-ink); }
.stamp-review { background: var(--review-bg); border-left: 8px solid var(--review-ink); }
.stamp-blocked { background: var(--accent-bg); border-left: 8px solid var(--accent); }
.decision-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-size: 0.82rem;
  font-weight: 700;
  color: var(--subtle);
  margin: 0 0 6px;
}
.decision-stamp {
  display: inline-block;
  padding: 3px 10px;
  border: 2px solid currentColor;
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-weight: 700;
  font-size: 1rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin-bottom: 8px;
}
.stamp-clear .decision-stamp { color: var(--clear-ink); }
.stamp-review .decision-stamp { color: var(--review-ink); }
.stamp-blocked .decision-stamp { color: var(--accent); }
.decision-title {
  margin: 0 0 4px;
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 1.3rem;
  line-height: 1.2;
}
.decision-copy {
  margin: 0;
  font-size: 0.96rem;
  color: var(--ink);
}
.merge-panel {
  border: 1px solid var(--rule-strong);
  background: var(--paper);
  padding: 12px 14px;
  min-width: 0;
}
.merge-cmd-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 6px;
}
.merge-reassure {
  margin: 0;
  font-size: 0.86rem;
  color: var(--muted);
}
.front-grid {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: 24px;
  padding-bottom: 24px;
  border-bottom: 2px solid var(--rule-strong);
}
@media (max-width: 960px) {
  .front-grid { grid-template-columns: minmax(0, 1fr); }
}
.lead-story {
  min-width: 0;
  padding-right: 22px;
  border-right: 1px solid var(--rule);
}
@media (max-width: 960px) {
  .lead-story {
    padding-right: 0;
    border-right: none;
    border-bottom: 1px solid var(--rule);
    padding-bottom: 20px;
  }
}
.story-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--accent);
  margin: 0 0 6px;
}
.lead-headline {
  font-family: Didot, "Bodoni 72", Georgia, "Times New Roman", serif;
  font-size: clamp(1.75rem, 3.2vw, 2.55rem);
  line-height: 1.08;
  margin: 0 0 10px;
  font-weight: 700;
}
.byline {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 0.84rem;
  color: var(--subtle);
  border-top: 1px solid var(--rule);
  border-bottom: 1px solid var(--rule);
  padding: 4px 0;
  margin: 0 0 14px;
}
.lead-deck {
  font-size: 1.08rem;
  line-height: 1.5;
  color: var(--muted);
  margin: 0 0 16px;
}
.lead-body-wrap {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(0, 0.85fr);
  gap: 18px;
  align-items: start;
  margin-bottom: 18px;
}
@media (max-width: 680px) {
  .lead-body-wrap { grid-template-columns: minmax(0, 1fr); }
}
.dropcap::first-letter {
  float: left;
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 3.4rem;
  line-height: 0.84;
  padding: 4px 10px 0 0;
  font-weight: 700;
  color: var(--ink);
}
.pull-quote {
  border-top: 3px solid var(--rule-strong);
  border-bottom: 3px solid var(--rule-strong);
  background: var(--paper-alt);
  padding: 14px 16px;
  margin: 0;
  text-align: center;
}
.pull-num {
  display: block;
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 2rem;
  font-weight: 700;
  line-height: 1.1;
}
.pull-caption {
  display: block;
  margin-top: 4px;
  font-size: 0.88rem;
  color: var(--muted);
}
.charts-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
@media (max-width: 700px) {
  .charts-grid { grid-template-columns: minmax(0, 1fr); }
}
.chart-frame {
  border: 1px solid var(--rule-strong);
  background: var(--paper-alt);
  padding: 12px 14px;
  min-width: 0;
}
.chart-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 0.82rem;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 4px;
  margin-bottom: 10px;
  font-weight: 700;
}
.front-sidebar {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.sidebar-box {
  border: 1px solid var(--rule-strong);
  background: var(--paper-alt);
  padding: 14px 16px;
  min-width: 0;
}
.sidebar-box h3 {
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 1.05rem;
  margin: 0 0 8px;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 5px;
}
.stat-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 8px;
}
.stat-row {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 10px;
  border-bottom: 1px dotted var(--rule);
  padding-bottom: 4px;
  font-size: 0.92rem;
}
.stat-val {
  font-weight: 700;
  font-family: Didot, Georgia, serif;
  font-size: 1.08rem;
}
.section-block {
  border-top: 2px solid var(--rule-strong);
  padding-top: 20px;
  margin-top: 24px;
  min-width: 0;
}
.sec-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.1em;
  font-size: 0.82rem;
  color: var(--subtle);
  margin: 0 0 2px;
  font-weight: 700;
}
.section-heading {
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 1.45rem;
  margin: 0 0 12px;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 6px;
}
.timeline-bar {
  position: relative;
  height: 34px;
  background: var(--paper-alt);
  border: 1px solid var(--rule-strong);
  margin: 10px 0 8px;
}
.tick {
  position: absolute;
  top: 4px;
  width: 7px;
  height: 24px;
  border: 1px solid var(--rule-strong);
  padding: 0;
  cursor: pointer;
  transform: translateX(-50%);
}
.tick-fix { background: var(--ink); }
.tick-skip { background: var(--paper); border-style: dotted; }
.tick-pause { background: repeating-linear-gradient(45deg, var(--ink), var(--ink) 2px, var(--paper) 2px, var(--paper) 4px); }
.tick-power { background: var(--accent); width: 11px; border-width: 2px; }
.timeline-legend {
  display: flex;
  justify-content: space-between;
  font-size: 0.84rem;
  color: var(--muted);
  flex-wrap: wrap;
  gap: 8px;
}
.stories-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
  margin-top: 14px;
}
@media (max-width: 1020px) {
  .stories-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 639px) {
  .stories-grid { grid-template-columns: minmax(0, 1fr); }
}
.story-card {
  border-top: 2px solid var(--rule-strong);
  border-right: 1px solid var(--rule);
  border-bottom: 1px solid var(--rule);
  background: var(--paper);
  padding: 12px 14px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  break-inside: avoid;
}
.story-card-kicker {
  font-variant-caps: all-small-caps;
  letter-spacing: 0.08em;
  font-size: 0.78rem;
  color: var(--subtle);
  font-weight: 700;
}
.story-title {
  font-family: Didot, "Bodoni 72", Georgia, serif;
  font-size: 1.06rem;
  line-height: 1.28;
  margin: 0;
  font-weight: 700;
}
.story-body {
  font-size: 0.93rem;
  margin: 0;
  color: var(--ink);
}
.file-sub {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  color: var(--subtle);
  margin: 0;
  overflow-wrap: anywhere;
}
.card-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  margin-top: auto;
}
details.diff-drawer {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--rule);
  background: var(--code-bg);
  padding: 6px 10px;
}
details.diff-drawer summary {
  cursor: pointer;
  font-variant-caps: all-small-caps;
  letter-spacing: 0.06em;
  font-size: 0.84rem;
  font-weight: 700;
  color: var(--ink);
  list-style-position: inside;
}
details.diff-drawer[open] { border-color: var(--rule-strong); }
code, pre {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
}
code {
  overflow-wrap: anywhere;
  word-break: break-word;
}
pre {
  background: var(--paper);
  border: 1px solid var(--rule);
  padding: 10px 12px;
  margin: 8px 0 2px;
  max-width: 100%;
  width: 100%;
  overflow-x: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  word-break: break-word;
}
.corrections-box {
  border: 2px solid var(--rule-strong);
  background: var(--paper-alt);
  padding: 18px 20px;
}
.alert-callout {
  border: 1.5px solid var(--accent);
  border-left: 6px solid var(--accent);
  background: var(--accent-bg);
  padding: 12px 14px;
  margin-bottom: 14px;
}
.brief-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 12px;
}
@media (max-width: 780px) {
  .brief-grid { grid-template-columns: minmax(0, 1fr); }
}
.brief-item {
  border: 1px solid var(--rule);
  background: var(--paper);
  padding: 12px 14px;
  min-width: 0;
  break-inside: avoid;
}
.highlight-target {
  outline: 3px solid var(--accent);
  background: var(--accent-bg);
}
details#fine-print {
  margin-top: 26px;
  border-top: 4px double var(--rule-strong);
  border-bottom: 1px solid var(--rule-strong);
  padding: 14px 16px;
  background: var(--paper-alt);
}
details#fine-print > summary {
  cursor: pointer;
  font-family: Didot, Georgia, serif;
  font-size: 1.15rem;
  font-weight: 700;
  list-style-position: inside;
}
.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin: 14px 0;
}
.metric-box {
  border: 1px solid var(--rule-strong);
  padding: 8px 10px;
  background: var(--paper);
}
.metric-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  color: var(--muted);
  text-transform: uppercase;
}
.metric-val {
  font-family: Georgia, serif;
  font-size: 1.15rem;
  font-weight: 700;
  margin-top: 3px;
}
.table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  margin-top: 10px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}
th, td {
  text-align: left;
  padding: 7px 9px;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
th {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.74rem;
  text-transform: uppercase;
  color: var(--muted);
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  *, *::before, *::after {
    transition: none !important;
    animation: none !important;
  }
}
@media print {
  body {
    background: #ffffff;
    color: #000000;
    padding: 0;
    font-size: 11pt;
  }
  .sheet {
    max-width: none;
    border: none;
    outline: none;
    box-shadow: none;
    background: #ffffff;
    padding: 0;
  }
  #theme-toggle, .copy-btn, .skip-link {
    display: none !important;
  }
  .decision-box, .lead-story, .sidebar-box, .story-card, .brief-item {
    break-inside: avoid;
  }
}
`;
