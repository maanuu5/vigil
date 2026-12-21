import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  renderBottomStoriesBand,
  renderClosingAppendix,
  renderNeedsYourEyesSidebar,
  renderStumpedOverflowBand,
} from "./escalations.js";
import { renderFixes } from "./fixes.js";
import { renderMasthead } from "./masthead.js";
import { toPlainEnglish } from "./plain-language.js";
import { BROADSHEET_CSS } from "./styles.js";

const CLIENT_INTERACTIVITY_JS = `
(function() {
  var printBtn = document.getElementById("print-btn");
  if (printBtn) {
    printBtn.addEventListener("click", function() {
      window.print();
    });
  }
  var downloadBtn = document.getElementById("download-btn");
  if (downloadBtn) {
    downloadBtn.addEventListener("click", function() {
      var filename = downloadBtn.getAttribute("data-filename") || "vigil-morning-edition.html";
      var htmlDoc = "<!DOCTYPE html>\\n" + document.documentElement.outerHTML;
      var blob = new Blob([htmlDoc], { type: "text/html;charset=utf-8" });
      var url = URL.createObjectURL(blob);
      var link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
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
 * Assembles the self-contained single-file Vigil Morning Edition broadsheet HTML document
 * inside one <main class="sheet"> element with zero dropdowns, zero gaps, and zero overflows.
 */
export function renderBroadsheetHtml(data: MorningReportData): string {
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
    <section class="findings-grid" aria-label="Valuable Findings and Review">
      ${renderFixes(data)}
      ${renderNeedsYourEyesSidebar(data)}
    </section>
    ${renderStumpedOverflowBand(data)}
    <hr class="section-rule" />
    ${renderBottomStoriesBand(data)}
    ${renderClosingAppendix(data)}
  </main>
  <script>${CLIENT_INTERACTIVITY_JS}</script>
</body>
</html>`;
}
