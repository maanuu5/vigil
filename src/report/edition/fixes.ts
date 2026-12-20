import type { AttemptSonarStatus, WorkItemRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";
import {
  describeMutatorPlainly,
  firstPlainSentence,
  toFrontDomId,
  toPlainEnglish,
} from "./plain-language.js";

const FRONT_HIGHLIGHTS_LIMIT = 6;

function plainGateLabel(status: AttemptSonarStatus): string {
  if (status === "passed") {
    return "Passed final inspection";
  }
  if (status === "gate_failed" || status === "gate_error") {
    return "Held by final inspection";
  }
  if (status === "pending_gate") {
    return "Waiting for final inspection";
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

function renderStoryCard(
  item: WorkItemRecord,
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  const genericPhrase = describeMutatorPlainly(item.mutatorName, item.kind);
  const title = firstPlainSentence(item.triageRationale, genericPhrase);
  const plainRationale = item.triageRationale ? toPlainEnglish(item.triageRationale) : "";
  const bodyText =
    plainRationale.length > 0 && plainRationale !== title
      ? `${genericPhrase}. ${plainRationale}`
      : `${genericPhrase}. The AI writer added a test so this mistake gets caught automatically.`;

  const sha = item.finalCommitSha ?? "";
  const copyBtn = sha
    ? `<button type="button" class="btn copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy cherry-pick</button>`
    : "";
  const gateStatus = itemSonarStatuses.get(item.itemId) ?? "pending_gate";
  const kicker =
    item.kind === "fuzz_crash"
      ? "Strange Input Guarded"
      : item.prioritizedBySonar
        ? "Risky File · Weak Spot Caught"
        : "Weak Spot Caught";

  return `
  <article class="story-card" id="${escapeHtml(toFrontDomId(item.itemId))}">
    <span class="story-card-kicker">${escapeHtml(kicker)}</span>
    <h3 class="story-title">${escapeHtml(title)}</h3>
    <p class="story-body">${escapeHtml(bodyText)}</p>
    <p class="file-sub">${escapeHtml(toPlainEnglish(item.filePath))}:${item.startLine} &middot; ${escapeHtml(plainGateLabel(gateStatus))}</p>
    <div class="card-actions">${copyBtn}</div>
    ${renderDiffDrawer(item)}
  </article>`;
}

/**
 * Renders the multi-column broadsheet stories of newly added tests in plain English,
 * showing top highlights upfront and folding long archives calmly so the page stays breathable.
 */
export function renderFixes(data: MorningReportData): string {
  const allFixed = [...data.killedMutants, ...data.fuzzFixes];
  if (allFixed.length === 0) {
    return `
<section id="section-fixes" class="section-block">
  <p class="sec-kicker">Night's Work</p>
  <h2 class="section-heading">New Tests Added Overnight (0)</h2>
  <p>No new test files were added during this run.</p>
</section>`;
  }

  const featured = allFixed.slice(0, FRONT_HIGHLIGHTS_LIMIT);
  const archived = allFixed.slice(FRONT_HIGHLIGHTS_LIMIT);
  const featuredHtml = featured
    .map((item) => renderStoryCard(item, data.itemSonarStatuses))
    .join("");
  const archiveHtml =
    archived.length > 0
      ? `<details class="archive-drawer" id="more-fixes">
  <summary>Open full archive &mdash; ${archived.length} more new test${archived.length === 1 ? "" : "s"} added overnight</summary>
  <div class="stories-grid">${archived.map((item) => renderStoryCard(item, data.itemSonarStatuses)).join("")}</div>
</details>`
      : "";

  return `
<section id="section-fixes" class="section-block">
  <p class="sec-kicker">Night's Work</p>
  <h2 class="section-heading">What the Night Desk Fixed (${allFixed.length})</h2>
  <div class="stories-grid">${featuredHtml}</div>
  ${archiveHtml}
</section>`;
}
