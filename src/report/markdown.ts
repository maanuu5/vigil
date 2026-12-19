import { summarizeFailureReason } from "./edition/escape.js";
import type { MorningReportData } from "./generator.js";

function formatSignedDelta(delta: number): string {
  const sign = delta >= 0 ? "+" : "";
  return `${sign}${delta.toFixed(1)}%`;
}

function renderFixesSection(data: MorningReportData): string[] {
  const lines: string[] = ["## 2. Verified Test Additions"];

  if (data.killedMutants.length === 0) {
    lines.push("", "### Mutation Analysis", "No surviving mutants were killed during this run.");
  } else {
    lines.push(
      "",
      `### Mutation Analysis (${data.killedMutants.length} Killed)`,
      "",
      "| Item | File:Line | What Was Caught | Commit |",
      "| --- | --- | --- | --- |",
    );
    for (const m of data.killedMutants) {
      const summary = m.triageRationale
        ? summarizeFailureReason(m.triageRationale)
        : `${m.mutatorName}: \`${m.originalCode}\` -> \`${m.replacementCode}\``;
      lines.push(
        `| \`${m.itemId}\` | \`${m.filePath}:${m.startLine}\` | ${summary} | \`${m.finalCommitSha?.slice(0, 7) ?? "-"}\` |`,
      );
    }
    for (const m of data.killedMutants) {
      if (m.testDiffSnippet) {
        lines.push("", `<details><summary>${m.itemId} diff (${m.finalCommitSha?.slice(0, 7) ?? "commit"})</summary>`, "", "```diff", m.testDiffSnippet, "```", "", "</details>");
      }
    }
  }

  if (data.fuzzEnabled) {
    lines.push("", "### Property Fuzzing");
    if (data.fuzzFixes.length === 0) {
      lines.push("No unhandled `fast-check` crash regressions were added.");
    } else {
      lines.push("", "| Crash ID | File:Line | Exported Fn | Shrunk Input | Commit |", "| --- | --- | --- | --- | --- |");
      for (const f of data.fuzzFixes) {
        lines.push(
          `| \`${f.itemId}\` | \`${f.filePath}:${f.startLine}\` | \`${f.mutatorName}\` | \`${f.originalCode}\` | \`${f.finalCommitSha?.slice(0, 7) ?? "-"}\` |`,
        );
      }
    }
  }

  return lines;
}

function renderIncidentsSection(data: MorningReportData): string[] {
  const lines: string[] = ["", "## 3. Overnight Incident & Crash Recovery Log"];
  if (data.crashEvents.length === 0) {
    lines.push("", "0 unexpected crashes — pull-the-plug recovery verified separately in automated `SIGKILL` tests.");
    return lines;
  }

  lines.push("", "| Detected At | Interrupted Item | Stage | Worktree Pruned | Completed Before Crash | Recovery Duration |", "| --- | --- | --- | --- | --- | --- |");
  for (const crash of data.crashEvents) {
    lines.push(
      `| ${crash.detectedAt} | \`${crash.interruptedItemId ?? "none"}\` | \`${crash.interruptedStage ?? "-"}\` | \`${crash.orphanedWorktreeCleaned ?? "none"}\` | ${crash.completedBeforeCrash} (0 repeated) | ${crash.recoveryDurationMs}ms |`,
    );
  }
  return lines;
}

function renderHonestySection(data: MorningReportData): string[] {
  const lines: string[] = ["", "## 4. Skipped, Escalated & Flagged Source Issues"];

  lines.push("", "### Flagged for Human Review (Quarantined `src/` Issues)");
  if (data.bugSuspectedItems.length === 0) {
    lines.push("None.");
  } else {
    for (const item of data.bugSuspectedItems) {
      lines.push(`- **${item.itemId}** (\`${item.filePath}:${item.startLine}\`): ${item.escalationReason ?? item.triageRationale ?? "Suspected bug in src/"}`);
    }
  }

  lines.push("", `### Escalated After 2 Attempts (${data.escalatedItems.length})`);
  if (data.escalatedItems.length === 0) {
    lines.push("None.");
  } else {
    for (const entry of data.escalatedItems) {
      const reasons = entry.attempts
        .map((a) => `Attempt ${a.attemptNumber}: ${summarizeFailureReason(a.failureReason ?? "failed")}`)
        .join(" | ");
      lines.push(
        `- **${entry.item.itemId}** (\`${entry.item.filePath}:${entry.item.startLine}\`, \`${entry.item.mutatorName}\`): ${reasons || summarizeFailureReason(entry.item.escalationReason ?? "Max attempts reached")}`,
      );
    }
  }

  lines.push("", `### Skipped as Equivalent (${data.equivalentItems.length})`);
  for (const item of data.equivalentItems) {
    lines.push(`- \`${item.itemId}\` (\`${item.filePath}:${item.startLine}\`): ${item.triageRationale ?? "Equivalent mutation"}`);
  }

  lines.push(
    "",
    "### Rate-Limit & Failover Log",
    `- \`429\` Backoffs: ${data.rateLimits.rateLimitBackoffs} | Provider Failovers: ${data.rateLimits.providerFailovers}`,
  );
  return lines;
}

/**
 * Renders the terminal- and PR-friendly Markdown companion report (`runs/morning-report.md`).
 */
export function renderMarkdownReport(data: MorningReportData): string {
  const covLine =
    data.baselineLineCoverage !== null && data.finalLineCoverage !== null
      ? `${data.baselineLineCoverage.toFixed(1)}% -> ${data.finalLineCoverage.toFixed(1)}% (${formatSignedDelta(data.finalLineCoverage - data.baselineLineCoverage)})`
      : "N/A";

  const headerLines = [
    "# Vigil Morning Report",
    "",
    `**${data.headline}**`,
    "",
    data.executiveDeck,
    "",
    "## 1. Shift Overview",
    "",
    `- **Run ID:** \`${data.run.runId}\` (${data.run.status})`,
    `- **Duration:** ${data.durationLabel} | **Cost:** ${data.costLabel}`,
    `- **SonarQube Quality Gate:** ${data.sonarQualityGate}`,
    `- **Mutation Score:** ${data.baselineScore.toFixed(1)}% -> ${data.finalScore.toFixed(1)}% (${formatSignedDelta(data.scoreDelta)})`,
    `- **Line Coverage:** ${covLine}`,
    `- **Merge Command:** \`${data.mergeCommand}\``,
    "",
  ];

  const telemetryLines = [
    "",
    "## 5. Run Telemetry",
    "",
    `- Mutants Scanned: ${data.run.totalMutants}`,
    `- Fuzz Crashes Found: ${data.run.fuzzCrashesFound}`,
    `- Tirion Invocations: ${data.summary.tirionInvocations}`,
    `- Cached / Trimmed Input Tokens: ${data.summary.tokensTrimmed}`,
    `- Diff Guard Violations Blocked: ${data.summary.diffGuardViolations}`,
    `- Total Runtime: ${data.durationLabel}`,
    "",
  ];

  return [
    ...headerLines,
    ...renderFixesSection(data),
    ...renderIncidentsSection(data),
    ...renderHonestySection(data),
    ...telemetryLines,
  ].join("\n");
}
