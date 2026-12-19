/**
 * Self-contained inline CSS for The Vigil Morning Edition.
 * Classic black-and-white broadsheet newspaper design with an inverted dark mode toggle.
 * Every collapsible drawer uses constrained grid cells (minmax(0, 1fr)) so opening diffs
 * never breaks or widens the page layout.
 */
export const BROADSHEET_CSS = `
:root, [data-theme="light"] {
  --bg: #e8e3d5;
  --paper: #faf7ef;
  --ink: #111111;
  --muted: #4a4a4a;
  --subtle: #6b6b6b;
  --rule: #9a9589;
  --rule-strong: #111111;
  --tint: #efebe0;
  --tint-strong: #e2ddd0;
  --code-bg: #f1ede2;
  --badge-bg: #111111;
  --badge-ink: #faf7ef;
}
[data-theme="dark"] {
  --bg: #0b0b0b;
  --paper: #161616;
  --ink: #ece9e0;
  --muted: #b8b3a8;
  --subtle: #8f8b82;
  --rule: #3f3d38;
  --rule-strong: #ece9e0;
  --tint: #20201e;
  --tint-strong: #2c2b27;
  --code-bg: #1e1e1c;
  --badge-bg: #ece9e0;
  --badge-ink: #161616;
}
* { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  overflow-x: hidden;
}
body {
  background: var(--bg);
  color: var(--ink);
  font-family: Georgia, "Times New Roman", Times, serif;
  line-height: 1.55;
  padding: 24px 14px 56px;
}
.sheet {
  max-width: 1140px;
  width: 100%;
  margin: 0 auto;
  background: var(--paper);
  border: 2px solid var(--rule-strong);
  padding: 28px 34px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.14);
}
@media (max-width: 680px) {
  .sheet { padding: 18px 16px; }
}
.masthead {
  border-bottom: 4px double var(--rule-strong);
  padding-bottom: 16px;
  margin-bottom: 20px;
}
.masthead-ears {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--rule-strong);
  padding-bottom: 10px;
}
.ear-box {
  border: 1px solid var(--rule-strong);
  padding: 6px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  max-width: 240px;
}
.masthead-brand {
  display: flex;
  align-items: center;
  gap: 12px;
  text-align: center;
}
.title {
  font-family: Georgia, "Times New Roman", serif;
  font-size: clamp(1.7rem, 3.6vw, 2.75rem);
  letter-spacing: 0.08em;
  text-transform: uppercase;
  margin: 0;
  font-weight: 700;
  line-height: 1.05;
}
.subbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--rule-strong);
  padding: 7px 0;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--muted);
}
.controls {
  display: flex;
  gap: 8px;
  align-items: center;
  flex-wrap: wrap;
}
.gate-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.74rem;
  font-weight: 700;
  padding: 5px 10px;
  border: 1.5px solid var(--rule-strong);
}
.gate-passed { background: var(--badge-bg); color: var(--badge-ink); }
.gate-failed { background: var(--paper); color: var(--ink); border-style: dashed; }
.gate-unconfigured { background: var(--tint); color: var(--muted); }
button.btn {
  background: var(--paper);
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  padding: 5px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.74rem;
  text-transform: uppercase;
  cursor: pointer;
}
button.btn:hover {
  background: var(--badge-bg);
  color: var(--badge-ink);
}
.headline {
  font-family: Georgia, "Times New Roman", serif;
  font-size: clamp(1.45rem, 2.6vw, 2.1rem);
  line-height: 1.18;
  margin: 16px 0 8px;
  font-weight: 700;
}
.deck {
  font-size: 1.04rem;
  color: var(--muted);
  margin: 0 0 16px;
  font-style: italic;
}
.front-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 20px;
  border-top: 1px solid var(--rule);
  padding-top: 16px;
  margin-top: 10px;
}
@media (max-width: 860px) {
  .front-grid { grid-template-columns: minmax(0, 1fr); }
}
.chart-frame {
  border: 1px solid var(--rule-strong);
  background: var(--tint);
  padding: 12px 14px;
  min-width: 0;
}
.chart-kicker {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 4px;
  margin-bottom: 10px;
  font-weight: 700;
}
.merge-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--tint);
  border: 1px solid var(--rule-strong);
  padding: 10px 14px;
  margin-top: 16px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.82rem;
  flex-wrap: wrap;
}
section {
  border-top: 2px solid var(--rule-strong);
  padding-top: 18px;
  margin-top: 24px;
  min-width: 0;
}
.sec-kicker {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--subtle);
  margin-bottom: 2px;
}
h2 {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.35rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  margin: 0 0 12px;
  border-bottom: 1px solid var(--rule);
  padding-bottom: 6px;
}
h3 {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.08rem;
  margin: 18px 0 10px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.timeline-bar {
  position: relative;
  height: 36px;
  background: var(--tint);
  border: 1px solid var(--rule-strong);
  margin: 10px 0 8px;
}
.tick {
  position: absolute;
  top: 5px;
  width: 7px;
  height: 24px;
  border: 1px solid var(--rule-strong);
  padding: 0;
  cursor: pointer;
  transform: translateX(-50%);
}
.tick-kill { background: var(--ink); }
.tick-equiv { background: var(--paper); border-style: dotted; }
.tick-warn { background: repeating-linear-gradient(45deg, var(--ink), var(--ink) 2px, var(--paper) 2px, var(--paper) 4px); }
.tick-crash { background: var(--ink); width: 11px; border-width: 2px; }
.timeline-legend {
  display: flex;
  justify-content: space-between;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.73rem;
  color: var(--muted);
  flex-wrap: wrap;
  gap: 8px;
}
.newspaper-cols {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 12px;
}
@media (max-width: 820px) {
  .newspaper-cols { grid-template-columns: minmax(0, 1fr); }
}
.dispatch-card {
  border: 1px solid var(--rule-strong);
  background: var(--paper);
  padding: 14px 16px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dispatch-kicker {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  text-transform: uppercase;
  color: var(--muted);
  border-bottom: 1px solid var(--rule);
  padding-bottom: 5px;
}
.dispatch-title {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.02rem;
  font-weight: 700;
  line-height: 1.3;
  margin: 0;
}
.dispatch-body {
  font-size: 0.93rem;
  color: var(--ink);
  margin: 0;
}
.dispatch-meta {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  color: var(--muted);
  background: var(--tint);
  padding: 6px 8px;
  border: 1px solid var(--rule);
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
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  color: var(--ink);
  list-style-position: inside;
}
details.diff-drawer[open] {
  border-color: var(--rule-strong);
}
code, pre {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.79rem;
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
.callout {
  border: 1.5px solid var(--rule-strong);
  border-left: 6px solid var(--rule-strong);
  padding: 12px 16px;
  background: var(--tint);
  margin-bottom: 14px;
}
.callout-alert {
  background: var(--tint-strong);
  border-style: solid;
}
.brief-list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 10px;
}
.brief-item {
  border: 1px solid var(--rule);
  padding: 10px 14px;
  background: var(--paper);
  min-width: 0;
}
.highlight-target {
  outline: 3px solid var(--rule-strong);
  background: var(--tint-strong);
}
.table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.86rem;
}
th, td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
th {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.72rem;
  text-transform: uppercase;
  color: var(--muted);
}
.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 26px;
  border-top: 4px double var(--rule-strong);
  padding-top: 16px;
}
.metric-box {
  border: 1px solid var(--rule-strong);
  padding: 10px 12px;
  background: var(--tint);
}
.metric-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.68rem;
  color: var(--muted);
  text-transform: uppercase;
}
.metric-val {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.25rem;
  font-weight: 700;
  margin-top: 4px;
}
`;
