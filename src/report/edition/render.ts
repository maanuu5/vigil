import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  renderBottomStoriesBand,
  renderNeedsYourEyesSidebar,
  renderStopPressAndFinale,
} from "./escalations.js";
import { renderFixes } from "./fixes.js";
import { renderMasthead } from "./masthead.js";
import { toPlainEnglish } from "./plain-language.js";
import { BROADSHEET_CSS } from "./styles.js";
import { renderTimeline } from "./timeline.js";

const CLIENT_INTERACTIVITY_JS = `
(function() {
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
 * Assembles the self-contained single-file Vigil Morning Edition broadsheet HTML document
 * inside a single <main class="sheet"> element with zero external URLs or files.
 */
export function renderBroadsheetHtml(data: MorningReportData): string {
  const railHtml = renderTimeline(data);
  const middleLayout = railHtml
    ? `<section class="middle-section" aria-label="Night Log, Fixes, and Open Questions">
      ${railHtml}
      <div class="middle-main">
        ${renderFixes(data)}
        ${renderNeedsYourEyesSidebar(data)}
      </div>
    </section>`
    : `<section class="middle-section" style="grid-template-columns:minmax(0,1fr);" aria-label="Fixes and Open Questions">
      <div class="middle-main">
        ${renderFixes(data)}
        ${renderNeedsYourEyesSidebar(data)}
      </div>
    </section>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>The Vigil Morning Edition &middot; ${escapeHtml(toPlainEnglish(data.run.runId))}</title>
  <style>${BROADSHEET_CSS}</style>
</head>
<body>
  <a class="skip-link" href="#front-page">Skip to Lead Story</a>
  <main class="sheet">
    ${renderMasthead(data)}
    ${middleLayout}
    <hr class="section-rule" />
    ${renderBottomStoriesBand(data)}
    ${renderStopPressAndFinale(data)}
  </main>
  <script>${CLIENT_INTERACTIVITY_JS}</script>
</body>
</html>`;
}
