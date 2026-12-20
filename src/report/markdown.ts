import { summarizeFailureReason } from "./edition/escape.js";
import {
  describeMutatorPlainly,
  firstPlainSentence,
  formatDateline,
  resolveMorningDecision,
  toPlainEnglish,
} from "./edition/plain-language.js";
import type { MorningReportData } from "./generator.js";

function renderFixedMarkdown(data: MorningReportData): string[] {
  const allFixed = [...data.killedMutants, ...data.fuzzFixes];
  if (allFixed.length === 0) {
    return ["## What Was Fixed (0)", "", "No new test files were added during this run."];
  }

  const lines: string[] = [`## What Was Fixed (${allFixed.length})`, ""];
  for (const item of allFixed) {
    const title = firstPlainSentence(
      item.triageRationale,
      describeMutatorPlainly(item.mutatorName, item.kind),
    );
    lines.push(`- **${title}** (\`${toPlainEnglish(item.filePath)}:${item.startLine}\`)`);
  }

  for (const item of allFixed) {
    if (item.testDiffSnippet) {
      lines.push(
        "",
        `<details><summary>See the test the AI wrote (${toPlainEnglish(item.filePath)}:${item.startLine})</summary>`,
        "",
        "```diff",
        item.testDiffSnippet,
        "```",
        "",
        "</details>",
      );
    }
  }
  return lines;
}

function renderCorrectionsMarkdown(data: MorningReportData): string[] {
  const lines: string[] = ["", "## Corrections & Open Questions"];

  if (data.bugSuspectedItems.length > 0) {
    lines.push("", `### Possible Real Bugs (${data.bugSuspectedItems.length})`);
    for (const item of data.bugSuspectedItems) {
      const reason = toPlainEnglish(
        item.escalationReason ??
          item.triageRationale ??
          describeMutatorPlainly(item.mutatorName, item.kind),
      );
      lines.push(`- ${reason} (\`${toPlainEnglish(item.filePath)}:${item.startLine}\`)`);
    }
  }

  if (data.escalatedItems.length > 0) {
    lines.push("", `### Stumped: Tried Twice, Gave Up (${data.escalatedItems.length})`);
    for (const entry of data.escalatedItems) {
      const latest = entry.attempts.at(-1)?.failureReason ?? entry.item.escalationReason ?? "failed";
      lines.push(
        `- ${toPlainEnglish(summarizeFailureReason(latest))} (\`${toPlainEnglish(entry.item.filePath)}:${entry.item.startLine}\`)`,
      );
    }
  }

  if (data.equivalentItems.length > 0) {
    lines.push("", `### Harmless Changes Skipped (${data.equivalentItems.length})`);
    for (const item of data.equivalentItems.slice(0, 6)) {
      lines.push(
        `- ${toPlainEnglish(item.triageRationale ?? "Harmless change, nothing to test.")} (\`${toPlainEnglish(item.filePath)}:${item.startLine}\`)`,
      );
    }
  }

  if (data.crashEvents.length > 0) {
    lines.push(
      "",
      `### Power Cut Recovery (${data.crashEvents.length})`,
      `- Picked up where we left off (${data.crashEvents.reduce((s, c) => s + c.completedBeforeCrash, 0)} completed checks preserved).`,
    );
  }

  if (
    data.bugSuspectedItems.length === 0 &&
    data.escalatedItems.length === 0 &&
    data.equivalentItems.length === 0 &&
    data.crashEvents.length === 0
  ) {
    lines.push("", "Zero open questions or interruptions.");
  }

  return lines;
}

function renderFinePrintMarkdown(data: MorningReportData): string[] {
  const gate = data.sonarGateDetail;
  const lines: string[] = [
    "",
    "<details><summary>The Fine Print (for engineers)</summary>",
    "",
    `- **Run ID:** \`${data.run.runId}\` (${data.run.status}) | **Branch:** \`${data.run.shiftBranch}\``,
    `- **Duration:** ${data.durationLabel} | **Cost:** ${data.costLabel}`,
    `- **Stryker Mutation Score:** ${data.baselineScore.toFixed(1)}% -> ${data.finalScore.toFixed(1)}% (${data.run.totalMutants} mutants scanned, ${data.summary.killedMutants} killed)`,
    `- **fast-check Fuzzing:** ${data.fuzzEnabled ? `${data.run.fuzzCrashesFound} crashes found, ${data.summary.coveredFuzzCrashes} covered` : "OFF"}`,
    `- **Tirion & Omega:** ${data.summary.tirionInvocations} Tirion sessions | Tokens in=${data.summary.tokensIn}, out=${data.summary.tokensOut}, trimmed=${data.summary.tokensTrimmed} | Diff Guard blocked=${data.summary.diffGuardViolations}`,
    `- **SonarQube Inspection:** status=\`${gate.status}\` | mergeReady=\`${String(gate.mergeReady ?? false)}\` | analysis=\`${gate.analysisId ?? "n/a"}\` | ceTask=\`${gate.ceTaskId ?? "n/a"}\` | commit=\`${gate.commitSha?.slice(0, 7) ?? "n/a"}\``,
    `- **Rate Limits:** \`429\` Backoffs=${data.rateLimits.rateLimitBackoffs} | Failovers=${data.rateLimits.providerFailovers}`,
  ];

  if (gate.dashboardUrl) {
    lines.push(`- **SonarQube URL:** ${gate.dashboardUrl}`);
  }
  if (gate.failingConditions.length > 0) {
    lines.push(
      `- **Failing Conditions:** ${gate.failingConditions.map((c) => `${c.metricKey}=${c.actualValue ?? "?"}`).join(", ")}`,
    );
  }
  if (data.crashEvents.length > 0) {
    for (const c of data.crashEvents) {
      lines.push(
        `- **SIGKILL Recovery:** item=\`${c.interruptedItemId ?? "none"}\` stage=\`${c.interruptedStage ?? "-"}\` worktree=\`${c.orphanedWorktreeCleaned ?? "none"}\` (${c.completedBeforeCrash} preserved, ${c.recoveryDurationMs}ms)`,
      );
    }
  }
  lines.push("", "</details>");
  return lines;
}

/**
 * Renders the concise plain-English Markdown companion report matching the Morning Edition.
 */
export function renderMarkdownReport(data: MorningReportData): string {
  const decision = resolveMorningDecision(data);
  const dateline = formatDateline(data.publishedAtIso, data.publishedLabel);
  const beforeCatch = Math.round(data.baselineScore);
  const afterCatch = Math.round(data.finalScore);

  const lines: string[] = [
    "# The Vigil Morning Edition",
    "",
    `_${dateline}_`,
    "",
    `## **${toPlainEnglish(data.headline)}**`,
    "",
    toPlainEnglish(data.executiveDeck),
    "",
    "## What Should I Do This Morning?",
    "",
    `**${decision.stamp}** — ${decision.reason}`,
    "",
    `- **Bug-catch rate:** ${beforeCatch} -> ${afterCatch} of every 100 planted bugs caught`,
    `- **Merge command:** \`${data.mergeCommand}\``,
    "- Merging adds the new tests to your project. None of your real code changes.",
    "",
    ...renderFixedMarkdown(data),
    ...renderCorrectionsMarkdown(data),
    ...renderFinePrintMarkdown(data),
    "",
  ];

  return lines.join("\n");
}
