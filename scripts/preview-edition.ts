import fs from "node:fs";
import path from "node:path";
import type { ShiftLogEntry } from "../src/logging/logger.js";
import { renderBroadsheetHtml } from "../src/report/edition/render.js";
import { compileMorningReportData } from "../src/report/generator.js";
import { VigilStateStore, type WorkItemSeed } from "../src/state/store.js";

function seedPreviewItems(store: VigilStateStore, runId: string): void {
  const files = [
    "src/cron-matcher.ts",
    "src/pricing-engine.ts",
    "src/semver-range.ts",
    "src/retry-policy.ts",
    "src/rate-limiter.ts",
  ];
  const mutators = [
    "ConditionalExpression",
    "EqualityOperator",
    "LogicalOperator",
    "ArithmeticOperator",
    "BooleanLiteral",
  ];

  const seeds: WorkItemSeed[] = [];
  for (let i = 1; i <= 33; i += 1) {
    const file = files[(i - 1) % files.length] ?? "src/index.ts";
    seeds.push({
      itemId: i <= 30 ? `m-${i}` : `fuzz-${i - 30}`,
      kind: i <= 30 ? "mutant" : "fuzz_crash",
      filePath: file,
      mutatorName: mutators[(i - 1) % mutators.length] ?? "ConditionalExpression",
      startLine: 15 + i * 3,
      endLine: 17 + i * 3,
      originalCode: "value >= minLimit",
      replacementCode: "value > minLimit",
      priorityScore: 95 - i,
      sonarHotspot: i % 2 === 1,
      sonarHotspotCount: i % 2 === 1 ? 1 : 0,
      prioritizedBySonar: i % 2 === 1,
    });
  }
  for (let b = 1; b <= 10; b += 1) {
    seeds.push({
      itemId: `bug-${b}`,
      kind: "fuzz_crash",
      filePath: files[(b - 1) % files.length] ?? "src/index.ts",
      mutatorName: "BoundaryCheck",
      startLine: 40 + b * 4,
      endLine: 42 + b * 4,
      originalCode: "rawInput",
      replacementCode: "RangeError",
      priorityScore: 90,
    });
  }
  for (let e = 1; e <= 17; e += 1) {
    seeds.push({
      itemId: `esc-${e}`,
      kind: "mutant",
      filePath: files[(e - 1) % files.length] ?? "src/index.ts",
      mutatorName: mutators[(e - 1) % mutators.length] ?? "LogicalOperator",
      startLine: 70 + e * 2,
      endLine: 71 + e * 2,
      originalCode: "a && b",
      replacementCode: "a || b",
      priorityScore: 50,
    });
  }

  store.seedWorkItems(runId, seeds);

  for (let i = 1; i <= 33; i += 1) {
    const id = i <= 30 ? `m-${i}` : `fuzz-${i - 30}`;
    const file = files[(i - 1) % files.length] ?? "src/index.ts";
    store.updateWorkItem(runId, id, {
      status: "killed",
      attempts: 1,
      triageRationale: `Guards boundary condition #${i} in ${file} cleanly.`,
      finalCommitSha: `a1b2c${String(i).padStart(2, "0")}deadbeef`,
      testDiffSnippet: `+  it('covers guard case ${i}', () => {\n+    expect(checkBoundary(${i})).toBe(true);\n+  });`,
    });
    store.recordAttempt({
      runId,
      itemId: id,
      attemptNumber: 1,
      provider: i > 26 ? "openrouter" : "google",
      tokensIn: 1400,
      tokensOut: 210,
      tokensTrimmed: 680,
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: true,
      sonarPassed: true,
      sonarStatus: "passed",
    });
  }

  for (let b = 1; b <= 10; b += 1) {
    store.updateWorkItem(runId, `bug-${b}`, {
      status: "bug_suspected",
      escalationReason: `Invalid edge input #${b} triggered an unhandled error.`,
    });
  }

  for (let e = 1; e <= 17; e += 1) {
    store.updateWorkItem(runId, `esc-${e}`, {
      status: "escalated",
      attempts: 2,
      escalationReason: "Did not defeat planted gap after 2 attempts.",
    });
    store.recordAttempt({
      runId,
      itemId: `esc-${e}`,
      attemptNumber: 1,
      provider: "google",
      failureReason: "Assertion boundary mismatch on first test try",
      sonarStatus: "not_run",
    });
    store.recordAttempt({
      runId,
      itemId: `esc-${e}`,
      attemptNumber: 2,
      provider: "openrouter",
      failureReason: "Planted check stayed unguarded on second try",
      sonarStatus: "not_run",
    });
  }
}

function main(): void {
  const store = new VigilStateStore(":memory:");
  try {
    const runId = "vigil-2026-12-19T00-00-00";
    store.createRun({
      runId,
      targetRepo: "demo-target",
      baseBranch: "main",
      shiftBranch: `vigil/${runId}`,
      configJson: JSON.stringify({ fuzz: true }),
      startedAt: "2026-12-19T00:00:00.000Z",
    });
    store.updateRunMetrics(runId, {
      baselineScore: 52.2,
      finalScore: 55.4,
      baselineLineCoverage: 81.1,
      finalLineCoverage: 84.6,
      baselineKilled: 522,
      baselineSurvived: 478,
      totalMutants: 1000,
      fuzzCrashesFound: 3,
    });
    seedPreviewItems(store, runId);

    store.recordCrashEvent({
      runId,
      detectedAt: "2026-12-19T03:18:00.000Z",
      interruptedItemId: "m-18",
      interruptedStage: "patching",
      orphanedWorktreeCleaned: ".vigil/worktrees/m-18",
      completedBeforeCrash: 17,
      recoveryDurationMs: 420,
    });

    store.finalizeSonarGate(runId, {
      qualityGateStatus: "OK",
      analysisId: "447fd021-8588-40a9-9a7b-cff1bfef5d7b",
      ceTaskId: "AaKPETiEefOcOpzrx_DM",
      dashboardUrl: "https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target",
      commitSha: "a1b2c33deadbeef",
      checkedAt: "2026-12-19T06:32:00.000Z",
      mergeReady: true,
    });
    store.updateRunStatus(
      runId,
      "STOPPED_QUOTA_EXHAUSTED",
      "2026-12-19T06:32:00.000Z",
      "STOPPED_QUOTA_EXHAUSTED",
    );

    const data = compileMorningReportData({
      store,
      runId,
      runsDir: "runs",
      sonarQualityGate: "PASSED",
      now: new Date("2026-12-19T06:32:00.000Z"),
    });

    const timelineEvents: ShiftLogEntry[] = [
      {
        ts: "2026-12-19T00:45:00.000Z",
        runId,
        agent: "verifier",
        event: "mutant_killed",
        itemId: "m-1",
        message: "m-1 caught in src/cron-matcher.ts",
      },
      {
        ts: "2026-12-19T02:10:00.000Z",
        runId,
        agent: "provider",
        event: "rate_limit_wait",
        message: "429 backoff 30s",
      },
      {
        ts: "2026-12-19T03:18:00.000Z",
        runId,
        agent: "recovery",
        event: "crash_recovered",
        itemId: "m-18",
        message: "Recovered cleanly from sudden interruption",
      },
      {
        ts: "2026-12-19T04:55:00.000Z",
        runId,
        agent: "provider",
        event: "rate_limit_failover",
        message: "switched google -> openrouter (quota exhausted)",
      },
      {
        ts: "2026-12-19T06:15:00.000Z",
        runId,
        agent: "verifier",
        event: "fuzz_covered",
        itemId: "fuzz-1",
        message: "fuzz-1 edge input guarded",
      },
    ];

    const html = renderBroadsheetHtml({ ...data, timelineEvents });
    const outPath = path.resolve("runs", "preview.html");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, "utf8");
    process.stdout.write(`Preview written to ${outPath}\n`);
  } finally {
    store.close();
  }
}

main();
