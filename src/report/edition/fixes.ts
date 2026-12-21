import type { AttemptSonarStatus, WorkItemRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  describeMutatorPlainly,
  firstPlainSentence,
  toFrontDomId,
  toPlainEnglish,
} from "./plain-language.js";

const FEATURED_CODE_FIXES = 6;

function plainGateLabel(status: AttemptSonarStatus): string {
  if (status === "passed") {
    return "Passed inspection";
  }
  if (status === "gate_failed" || status === "gate_error") {
    return "Held by inspection";
  }
  if (status === "pending_gate") {
    return "Waiting for inspection";
  }
  return "Not checked";
}

function renderFixCard(
  item: WorkItemRecord,
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  const genericPhrase = describeMutatorPlainly(item.mutatorName, item.kind);
  const title = firstPlainSentence(item.triageRationale, genericPhrase);
  const sha = item.finalCommitSha ?? "";
  const copyBtn = sha
    ? `<button type="button" class="copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy cherry-pick</button>`
    : "";
  const gateStatus = itemSonarStatuses.get(item.itemId) ?? "pending_gate";
  const kicker =
    item.kind === "fuzz_crash"
      ? "Strange Input Guarded"
      : item.prioritizedBySonar
        ? "Risky File · Weak Spot Caught"
        : "Weak Spot Caught";

  const codeBlock = item.testDiffSnippet
    ? `<p class="code-label">See the test the AI wrote</p><pre class="open-code"><code>${escapeHtml(toPlainEnglish(item.testDiffSnippet))}</code></pre>`
    : "";

  return `<article class="fix-card" id="${escapeHtml(toFrontDomId(item.itemId))}">
    <p class="kicker" style="margin:0;">${escapeHtml(kicker)}</p>
    <h3 class="fix-title">${escapeHtml(title)}</h3>
    <p class="file-meta">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine} &middot; ${escapeHtml(plainGateLabel(gateStatus))}</p>
    ${codeBlock}
    ${copyBtn ? `<div style="margin-top:4px;">${copyBtn}</div>` : ""}
  </article>`;
}

function renderRemainingTable(
  items: readonly WorkItemRecord[],
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  if (items.length === 0) {
    return "";
  }
  const rows = items
    .map((item) => {
      const genericPhrase = describeMutatorPlainly(item.mutatorName, item.kind);
      const summary = firstPlainSentence(item.triageRationale, genericPhrase);
      const sha = item.finalCommitSha ?? "";
      const copyBtn = sha
        ? `<button type="button" class="copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy</button>`
        : "";
      const gateStatus = plainGateLabel(itemSonarStatuses.get(item.itemId) ?? "pending_gate");
      return `<tr id="${escapeHtml(toFrontDomId(item.itemId))}">
        <td>${escapeHtml(summary)}</td>
        <td><code>${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine}</code></td>
        <td class="col-status">${escapeHtml(gateStatus)}</td>
        <td class="col-action">${copyBtn}</td>
      </tr>`;
    })
    .join("");

  return `<div>
    <h3 class="sub-heading">Additional Verified Fixes (${items.length})</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>What Changed</th><th>Where</th><th>Inspection</th><th>Cherry-Pick</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </div>`;
}

function resolveFixesGridClass(count: number): string {
  if (count <= 1) {
    return "fixes-cards single-col";
  }
  if (count === 2) {
    return "fixes-cards two-col";
  }
  return "fixes-cards";
}

/**
 * Renders valuable newly added tests cleanly open (top highlights in a balanced grid,
 * plus a full-width open index table for remaining fixes — zero dropdowns, zero vertical gaps).
 */
export function renderFixes(data: MorningReportData): string {
  const allFixed = [...data.killedMutants, ...data.fuzzFixes];
  if (allFixed.length === 0) {
    return `<section id="section-fixes" class="fixes-section">
  <p class="kicker">What Was Fixed</p>
  <h2 class="section-heading">New Tests Added Overnight (0)</h2>
  <p style="margin:0;">No new test files were added during this run.</p>
</section>`;
  }

  const featured = allFixed.slice(0, FEATURED_CODE_FIXES);
  const remaining = allFixed.slice(FEATURED_CODE_FIXES);
  const gridClass = resolveFixesGridClass(featured.length);

  return `<section id="section-fixes" class="fixes-section">
  <div>
    <p class="kicker">Valuable Findings</p>
    <h2 class="section-heading">What the Night Desk Fixed (${allFixed.length})</h2>
  </div>
  <div class="${gridClass}">${featured.map((item) => renderFixCard(item, data.itemSonarStatuses)).join("")}</div>
  ${renderRemainingTable(remaining, data.itemSonarStatuses)}
</section>`;
}
