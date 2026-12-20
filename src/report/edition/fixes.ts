import type { AttemptSonarStatus, WorkItemRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  describeMutatorPlainly,
  firstPlainSentence,
  toFrontDomId,
  toPlainEnglish,
} from "./plain-language.js";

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

function renderDiffDrawer(item: WorkItemRecord): string {
  if (!item.testDiffSnippet) {
    return "";
  }
  return `<details class="diff-drawer">
    <summary>See the test the AI wrote</summary>
    <pre><code>${escapeHtml(toPlainEnglish(item.testDiffSnippet))}</code></pre>
  </details>`;
}

function renderFixEntry(
  item: WorkItemRecord,
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  const genericPhrase = describeMutatorPlainly(item.mutatorName, item.kind);
  const sentence = firstPlainSentence(item.triageRationale, genericPhrase);
  const sha = item.finalCommitSha ?? "";
  const copyBtn = sha
    ? `<button type="button" class="copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy cherry-pick</button>`
    : "";
  const gateStatus = itemSonarStatuses.get(item.itemId) ?? "pending_gate";

  return `<article class="fix-entry" id="${escapeHtml(toFrontDomId(item.itemId))}">
    <p><strong>${escapeHtml(sentence)}</strong></p>
    <p class="file-meta">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine} &middot; ${escapeHtml(plainGateLabel(gateStatus))}</p>
    ${copyBtn ? `<div style="margin-top:4px;">${copyBtn}</div>` : ""}
    ${renderDiffDrawer(item)}
  </article>`;
}

/**
 * Renders the 3-column justified center story of what the AI fixed overnight.
 */
export function renderFixes(data: MorningReportData): string {
  const allFixed = [...data.killedMutants, ...data.fuzzFixes];
  if (allFixed.length === 0) {
    return `<section id="section-fixes" class="middle-center">
  <p class="kicker">What Was Fixed</p>
  <h2 class="center-headline">New Tests Added Overnight (0)</h2>
  <p>No new test files were added during this run.</p>
</section>`;
  }

  const entries = allFixed
    .map((item) => renderFixEntry(item, data.itemSonarStatuses))
    .join("");

  return `<section id="section-fixes" class="middle-center">
  <p class="kicker">What Was Fixed</p>
  <h2 class="center-headline">What the Night Desk Fixed (${allFixed.length})</h2>
  <div class="body-3col">${entries}</div>
</section>`;
}
