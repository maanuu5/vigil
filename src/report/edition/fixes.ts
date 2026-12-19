import type { AttemptSonarStatus, WorkItemRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";

function firstSentenceOrFallback(text: string | null, fallback: string): string {
  if (!text) {
    return fallback;
  }
  const clean = text.trim();
  const dotIdx = clean.indexOf(". ");
  if (dotIdx > 12 && dotIdx < 140) {
    return clean.slice(0, dotIdx + 1);
  }
  return clean.length <= 140 ? clean : `${clean.slice(0, 137)}...`;
}

function formatMutantPlainHeadline(item: WorkItemRecord): string {
  if (item.triageRationale) {
    return firstSentenceOrFallback(item.triageRationale, `Hardened ${item.filePath}:${item.startLine}`);
  }
  return `Caught surviving ${item.mutatorName} fault in ${item.filePath}:${item.startLine}`;
}

function renderDiffDrawer(item: WorkItemRecord): string {
  if (!item.testDiffSnippet) {
    return "";
  }
  return `<details class="diff-drawer">
    <summary>Inspect added Vitest diff</summary>
    <pre><code>${escapeHtml(item.testDiffSnippet)}</code></pre>
  </details>`;
}

function renderCardActions(item: WorkItemRecord, sonarStatus: AttemptSonarStatus): string {
  const sha = item.finalCommitSha ?? "";
  const shortSha = sha ? sha.slice(0, 7) : "uncommitted";
  const priorityNote = item.prioritizedBySonar
    ? ` · SONAR PRIORITY (H:${item.sonarHotspotCount} I:${item.sonarIssueCount})`
    : "";
  const copyBtn = sha
    ? `<button type="button" class="btn copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy cherry-pick</button>`
    : "";
  return `
  <div class="dispatch-meta">
    <span>COMMIT <code>${escapeHtml(shortSha)}</code> · GATE: <code>${escapeHtml(sonarStatus)}</code>${escapeHtml(priorityNote)}</span>
    ${copyBtn}
  </div>`;
}

function renderMutantArticle(
  item: WorkItemRecord,
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  const headline = formatMutantPlainHeadline(item);
  const fullExplanation =
    item.triageRationale && item.triageRationale.trim() !== headline.trim()
      ? item.triageRationale
      : `Existing unit tests passed even when "${item.originalCode}" was mutated to "${item.replacementCode}". The added test enforces this condition.`;
  const mutationPair = `${item.originalCode} -> ${item.replacementCode}`;
  const sonarStatus = itemSonarStatuses.get(item.itemId) ?? "pending_gate";

  return `
  <article class="dispatch-card" id="item-${escapeHtml(item.itemId)}">
    <div class="dispatch-kicker">
      <span>Mutant Killed · ${escapeHtml(item.itemId)}</span>
      <span><code>${escapeHtml(item.filePath)}:${item.startLine}</code></span>
    </div>
    <h4 class="dispatch-title">${escapeHtml(headline)}</h4>
    <p class="dispatch-body">${escapeHtml(fullExplanation)}</p>
    <div class="dispatch-meta">
      <span><strong>Fault Caught:</strong> <code>${escapeHtml(item.mutatorName)}</code> (<code>${escapeHtml(mutationPair)}</code>)</span>
    </div>
    ${renderCardActions(item, sonarStatus)}
    ${renderDiffDrawer(item)}
  </article>`;
}

function renderFuzzArticle(
  item: WorkItemRecord,
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  const headline = item.triageRationale
    ? firstSentenceOrFallback(item.triageRationale, `Locked down fuzz crash in ${item.mutatorName}`)
    : `Guarded ${item.mutatorName} against edge input ${item.originalCode}`;
  const fullExplanation =
    item.triageRationale ??
    `Property fuzzing uncovered an unhandled crash on shrunk input ${item.originalCode} (${item.replacementCode}).`;
  const sonarStatus = itemSonarStatuses.get(item.itemId) ?? "pending_gate";

  return `
  <article class="dispatch-card" id="item-${escapeHtml(item.itemId)}">
    <div class="dispatch-kicker">
      <span>Fuzz Regression Added · ${escapeHtml(item.itemId)}</span>
      <span><code>${escapeHtml(item.filePath)}:${item.startLine}</code></span>
    </div>
    <h4 class="dispatch-title">${escapeHtml(headline)}</h4>
    <p class="dispatch-body">${escapeHtml(fullExplanation)}</p>
    <div class="dispatch-meta">
      <span><strong>Function:</strong> <code>${escapeHtml(item.mutatorName)}</code> · <strong>Shrunk Input:</strong> <code>${escapeHtml(item.originalCode)}</code></span>
    </div>
    ${renderCardActions(item, sonarStatus)}
    ${renderDiffDrawer(item)}
  </article>`;
}

function renderMutationSection(
  items: readonly WorkItemRecord[],
  itemSonarStatuses: ReadonlyMap<string, AttemptSonarStatus>,
): string {
  if (items.length === 0) {
    return `<p>No surviving mutants were resolved during this shift.</p>`;
  }
  return `
  <h3>Mutation Analysis (${items.length} Killed)</h3>
  <div class="newspaper-cols">${items.map((item) => renderMutantArticle(item, itemSonarStatuses)).join("")}</div>`;
}

function renderFuzzSection(data: MorningReportData): string {
  if (!data.fuzzEnabled) {
    return "";
  }
  if (data.fuzzFixes.length === 0) {
    return `<h3>Property Fuzzing</h3><p>Fuzzing enabled; zero new regression fixes committed.</p>`;
  }
  return `
  <h3>Property Fuzzing (${data.fuzzFixes.length} Regression Tests Added)</h3>
  <div class="newspaper-cols">${data.fuzzFixes.map((item) => renderFuzzArticle(item, data.itemSonarStatuses)).join("")}</div>`;
}

/**
 * Renders verified Mutation Analysis and Property Fuzzing additions as multi-column broadsheet dispatches
 * with plain-English explanations and layout-safe collapsible diff drawers.
 */
export function renderFixes(data: MorningReportData): string {
  return `
<section id="section-fixes">
  <div class="sec-kicker">Section III · Verified Test Additions</div>
  <h2>Verified Test Dispatches</h2>
  ${renderMutationSection(data.killedMutants, data.itemSonarStatuses)}
  ${renderFuzzSection(data)}
</section>`;
}
