import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import { renderEscalations } from "./escalations.js";
import { renderFixes } from "./fixes.js";
import { renderIncidents } from "./incidents.js";
import { renderMasthead } from "./masthead.js";
import { BROADSHEET_CSS } from "./styles.js";
import { renderTimeline } from "./timeline.js";

const CLIENT_INTERACTIVITY_JS = `
(function() {
  var root = document.documentElement;
  var toggle = document.getElementById("theme-toggle");
  if (toggle) {
    toggle.addEventListener("click", function() {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      toggle.textContent = next === "dark" ? "Editorial Light" : "Dark Mode";
    });
  }
  document.querySelectorAll(".copy-btn").forEach(function(btn) {
    btn.addEventListener("click", function() {
      var text = btn.getAttribute("data-copy") || "";
      if (navigator.clipboard && navigator.clipboard.writeText && text) {
        navigator.clipboard.writeText(text).catch(function() { fallbackCopy(text); });
      } else if (text) {
        fallbackCopy(text);
      }
      var prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(function() { btn.textContent = prev; }, 1500);
    });
  });
  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }
  document.querySelectorAll(".tick[data-target]").forEach(function(tick) {
    tick.addEventListener("click", function() {
      var targetId = tick.getAttribute("data-target");
      if (!targetId) return;
      var el = document.getElementById(targetId);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("highlight-target");
      setTimeout(function() { el.classList.remove("highlight-target"); }, 2200);
    });
  });
})();
`;

function renderTelemetryStrip(data: MorningReportData): string {
  const boxes = [
    { label: "MUTANTS SCANNED", val: String(data.run.totalMutants) },
    { label: "FUZZ CRASHES FOUND", val: data.fuzzEnabled ? String(data.run.fuzzCrashesFound) : "OFF" },
    { label: "TIRION INVOCATIONS", val: String(data.summary.tirionInvocations) },
    { label: "CACHED / TRIMMED INPUT TOKENS", val: String(data.summary.tokensTrimmed) },
    { label: "DIFF GUARD VIOLATIONS BLOCKED", val: String(data.summary.diffGuardViolations) },
    { label: "TOTAL RUNTIME", val: data.durationLabel },
  ];

  const html = boxes
    .map(
      (b) =>
        `<div class="metric-box"><div class="metric-label">${escapeHtml(b.label)}</div><div class="metric-val">${escapeHtml(b.val)}</div></div>`,
    )
    .join("");

  return `<footer class="telemetry-strip">${html}</footer>`;
}

/**
 * Assembles the self-contained single-file Vigil Morning Edition broadsheet HTML document.
 */
export function renderBroadsheetHtml(data: MorningReportData): string {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Vigil Morning Edition · ${escapeHtml(data.run.runId)}</title>
  <style>${BROADSHEET_CSS}</style>
</head>
<body>
  <main class="sheet">
    ${renderMasthead(data)}
    ${renderTimeline(data)}
    ${renderIncidents(data)}
    ${renderFixes(data)}
    ${renderEscalations(data)}
    ${renderTelemetryStrip(data)}
  </main>
  <script>${CLIENT_INTERACTIVITY_JS}</script>
</body>
</html>
`;
}
