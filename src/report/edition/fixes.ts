import type { WorkItemRecord } from "../../state/store.js";
import type { MorningReportData } from "../generator.js";
import { escapeHtml } from "./escape.js";

function renderDiffControls(item: WorkItemRecord): string {
  const sha = item.finalCommitSha ?? "";
  const copyBtn = sha
    ? `<button type="button" class="btn copy-btn" data-copy="${escapeHtml(`git cherry-pick ${sha}`)}">Copy cherry-pick</button>`
    : "";
  const diffHtml = item.testDiffSnippet
    ? `<details><summary>Inspect added Vitest diff</summary><pre><code>${escapeHtml(item.testDiffSnippet)}</code></pre></details>`
    : `<span class="muted">No diff recorded</span>`;
  return `${copyBtn}${diffHtml}`;
}

function renderMutantRow(item: WorkItemRecord): string {
  const operatorSummary = `${item.mutatorName}: ${item.originalCode} -> ${item.replacementCode}`;
  return `<tr id="item-${escapeHtml(item.itemId)}">
    <td><code>${escapeHtml(item.itemId)}</code></td>
    <td><code>${escapeHtml(item.filePath)}:${item.startLine}</code></td>
    <td><code>${escapeHtml(operatorSummary)}</code></td>
    <td><code>${escapeHtml(item.finalCommitSha ?? "-")}</code></td>
    <td>${renderDiffControls(item)}</td>
  </tr>`;
}

function renderFuzzRow(item: WorkItemRecord): string {
  return `<tr id="item-${escapeHtml(item.itemId)}">
    <td><code>${escapeHtml(item.itemId)}</code></td>
    <td><code>${escapeHtml(item.filePath)}:${item.startLine}</code></td>
    <td><code>${escapeHtml(item.mutatorName)}</code></td>
    <td><code>${escapeHtml(item.originalCode)}</code></td>
    <td><code>${escapeHtml(item.finalCommitSha ?? "-")}</code></td>
    <td>${renderDiffControls(item)}</td>
  </tr>`;
}

function renderMutationSection(items: readonly WorkItemRecord[]): string {
  if (items.length === 0) {
    return `<p>No surviving mutants were resolved during this shift.</p>`;
  }
  return `
  <h3>Mutation Analysis (${items.length} Killed)</h3>
  <div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th>ID</th>
        <th>File:Line</th>
        <th>Operator Change</th>
        <th>Commit SHA</th>
        <th>Vitest Diff &amp; Cherry-Pick</th>
      </tr>
    </thead>
    <tbody>${items.map(renderMutantRow).join("")}</tbody>
  </table>
  </div>`;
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
  <div class="table-wrap">
  <table>
    <thead>
      <tr>
        <th>Crash ID</th>
        <th>File:Line</th>
        <th>Function</th>
        <th>Shrunk Input</th>
        <th>Commit SHA</th>
        <th>Regression Diff</th>
      </tr>
    </thead>
    <tbody>${data.fuzzFixes.map(renderFuzzRow).join("")}</tbody>
  </table>
  </div>`;
}

/**
 * Renders verified Mutation Analysis and Property Fuzzing test additions with expandable HTML-escaped diffs.
 */
export function renderFixes(data: MorningReportData): string {
  return `
<section id="section-fixes">
  <h2>Verified Test Additions</h2>
  ${renderMutationSection(data.killedMutants)}
  ${renderFuzzSection(data)}
</section>`;
}
