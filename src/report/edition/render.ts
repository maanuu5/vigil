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
      toggle.textContent = next === "dark" ? "Newsprint Light" : "Dark Mode";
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

/**
 * Assembles the self-contained single-file Vigil Morning Edition broadsheet HTML document.
 */
export function renderBroadsheetHtml(data: MorningReportData): string {
  return `<!DOCTYPE html>
<html lang="en" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>The Vigil Morning Edition · ${escapeHtml(data.run.runId)}</title>
  <style>${BROADSHEET_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#front-page">Skip to Front Page</a>
  <main class="sheet">
    ${renderMasthead(data)}
    ${renderTimeline(data)}
    ${renderFixes(data)}
    ${renderIncidents(data)}
    ${renderEscalations(data)}
    <footer class="broadsheet-footer">
      <span>&copy; Vigil Night Desk &middot; All tests reviewed in isolated branches</span>
      <span>Self-contained broadsheet &middot; Offline safe</span>
    </footer>
  </main>
  <script>${CLIENT_INTERACTIVITY_JS}</script>
</body>
</html>
`;
}
