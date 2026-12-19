/**
 * Self-contained inline CSS for the Vigil Morning Edition broadsheet.
 * Defaults to Editorial Light with a 1-click Dark Mode toggle.
 */
export const BROADSHEET_CSS = `
:root, [data-theme="light"] {
  --bg: #f7f4ec;
  --paper: #fffdf8;
  --ink: #1a1917;
  --muted: #5b564d;
  --rule: #c8beaa;
  --rule-strong: #1a1917;
  --accent: #1f4e5f;
  --ok: #156d3f;
  --ok-bg: #e7f6ed;
  --warn: #9a5800;
  --warn-bg: #fef4e2;
  --err: #a11d24;
  --err-bg: #fdebec;
  --code-bg: #f1ede2;
}
[data-theme="dark"] {
  --bg: #121316;
  --paper: #191b20;
  --ink: #ece9e0;
  --muted: #a6a095;
  --rule: #343842;
  --rule-strong: #d7d2c5;
  --accent: #7ab8cc;
  --ok: #5cd48f;
  --ok-bg: #132d1f;
  --warn: #f0b14b;
  --warn-bg: #2e220d;
  --err: #f47a80;
  --err-bg: #351618;
  --code-bg: #22252d;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  line-height: 1.5;
  padding: 24px 16px 48px;
}
.sheet {
  max-width: 1120px;
  margin: 0 auto;
  background: var(--paper);
  border: 1px solid var(--rule);
  padding: 28px 32px;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.06);
}
.masthead {
  border-bottom: 3px double var(--rule-strong);
  padding-bottom: 14px;
  margin-bottom: 18px;
}
.masthead-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}
.title {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 2.2rem;
  letter-spacing: 0.06em;
  margin: 0;
  font-weight: 700;
}
.subbar {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
  color: var(--muted);
  margin-top: 6px;
  text-transform: uppercase;
}
.controls {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}
.gate-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  font-weight: 700;
  padding: 6px 12px;
  border: 1px solid currentColor;
}
.gate-passed { color: var(--ok); background: var(--ok-bg); }
.gate-failed { color: var(--err); background: var(--err-bg); }
.gate-unconfigured { color: var(--warn); background: var(--warn-bg); }
button.btn {
  background: transparent;
  color: var(--ink);
  border: 1px solid var(--rule-strong);
  padding: 6px 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.78rem;
  cursor: pointer;
}
button.btn:hover { background: var(--code-bg); }
.headline {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.65rem;
  line-height: 1.25;
  margin: 14px 0 12px;
}
.merge-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--code-bg);
  border: 1px solid var(--rule);
  padding: 10px 14px;
  margin-top: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.85rem;
  flex-wrap: wrap;
}
section {
  border-top: 1px solid var(--rule);
  padding-top: 18px;
  margin-top: 22px;
}
h2 {
  font-family: Georgia, "Times New Roman", serif;
  font-size: 1.15rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0 0 12px;
}
.timeline-bar {
  position: relative;
  height: 32px;
  background: var(--code-bg);
  border: 1px solid var(--rule);
  margin: 8px 0 6px;
}
.tick {
  position: absolute;
  top: 4px;
  width: 7px;
  height: 22px;
  border: none;
  padding: 0;
  cursor: pointer;
  transform: translateX(-50%);
}
.tick-kill { background: var(--ok); }
.tick-equiv { background: var(--muted); }
.tick-warn { background: var(--warn); }
.tick-crash { background: var(--err); width: 9px; }
.timeline-legend {
  display: flex;
  justify-content: space-between;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  color: var(--muted);
  flex-wrap: wrap;
  gap: 8px;
}
.table-wrap {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
  margin-top: 8px;
}
th, td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--rule);
  vertical-align: top;
}
td code {
  overflow-wrap: anywhere;
  word-break: break-word;
}
th {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.75rem;
  text-transform: uppercase;
  color: var(--muted);
}
code, pre {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.82rem;
}
pre {
  background: var(--code-bg);
  border: 1px solid var(--rule);
  padding: 10px 12px;
  overflow-x: auto;
  margin: 8px 0;
}
.callout {
  border-left: 4px solid var(--rule-strong);
  padding: 10px 14px;
  background: var(--code-bg);
  margin-bottom: 12px;
}
.callout-danger {
  border-left-color: var(--err);
  background: var(--err-bg);
}
.callout-ok {
  border-left-color: var(--ok);
  background: var(--ok-bg);
}
.highlight-target {
  outline: 2px solid var(--accent);
  background: var(--warn-bg);
}
.telemetry-strip {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
  margin-top: 24px;
  border-top: 3px double var(--rule-strong);
  padding-top: 16px;
}
.metric-box {
  border: 1px solid var(--rule);
  padding: 10px 12px;
  background: var(--code-bg);
}
.metric-label {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.7rem;
  color: var(--muted);
  text-transform: uppercase;
}
.metric-val {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 1.05rem;
  font-weight: 700;
  margin-top: 4px;
}
details summary {
  cursor: pointer;
  color: var(--accent);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 0.8rem;
}
`;
