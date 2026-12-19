import fs from "node:fs";
import path from "node:path";
import type { ShiftLogEntry } from "../src/logging/logger.js";
import { renderBroadsheetHtml } from "../src/report/edition/render.js";
import { compileMorningReportData } from "../src/report/generator.js";
import { VigilStateStore } from "../src/state/store.js";

function main(): void {
  const store = new VigilStateStore(":memory:");
  try {
    const runId = "vigil-2026-12-19T05-18-41";
    store.createRun({
      runId,
      targetRepo: "demo-target",
      baseBranch: "main",
      shiftBranch: `vigil/${runId}`,
      configJson: JSON.stringify({ fuzz: true }),
      startedAt: "2026-12-19T05:18:41.000Z",
    });
    store.updateRunMetrics(runId, {
      baselineScore: 52.2,
      finalScore: 55.4,
      baselineLineCoverage: 81.1,
      finalLineCoverage: 84.6,
      baselineKilled: 522,
      baselineSurvived: 478,
      totalMutants: 1000,
      fuzzCrashesFound: 4,
    });
    store.seedWorkItems(runId, [
      {
        itemId: "m-1",
        kind: "mutant",
        filePath: "src/cron-matcher.ts",
        mutatorName: "ConditionalExpression",
        startLine: 32,
        endLine: 34,
        originalCode: "/^\\d+$/.test(raw)",
        replacementCode: "false",
        priorityScore: 95,
        sonarHotspot: true,
        sonarHotspotCount: 1,
        sonarIssueCount: 0,
        prioritizedBySonar: true,
      },
      {
        itemId: "m-14",
        kind: "mutant",
        filePath: "src/pricing-engine.ts",
        mutatorName: "EqualityOperator",
        startLine: 86,
        endLine: 86,
        originalCode: "subtotal >= tierMin",
        replacementCode: "subtotal > tierMin",
        priorityScore: 85,
        sonarHotspot: true,
        sonarHotspotCount: 1,
        sonarIssueCount: 1,
        prioritizedBySonar: true,
      },
      {
        itemId: "fuzz-1",
        kind: "fuzz_crash",
        filePath: "src/semver-range.ts",
        mutatorName: "parseSemver",
        startLine: 27,
        endLine: 41,
        originalCode: '["-1.0.0"]',
        replacementCode: "RangeError: negative major version",
        priorityScore: 90,
        sonarHotspot: true,
        sonarHotspotCount: 1,
        sonarIssueCount: 0,
        prioritizedBySonar: true,
      },
      {
        itemId: "m-201",
        kind: "mutant",
        filePath: "src/retry-policy.ts",
        mutatorName: "LogicalOperator",
        startLine: 58,
        endLine: 59,
        originalCode: "attempt >= 0 && delay > 0",
        replacementCode: "attempt >= 0 || delay > 0",
        priorityScore: 70,
        sonarHotspot: true,
        sonarHotspotCount: 1,
        prioritizedBySonar: false,
      },
      {
        itemId: "m-310",
        kind: "mutant",
        filePath: "src/rate-limiter.ts",
        mutatorName: "StringLiteral",
        startLine: 19,
        endLine: 19,
        originalCode: '"debug trace"',
        replacementCode: '""',
        priorityScore: 10,
      },
    ]);

    store.updateWorkItem(runId, "m-1", {
      status: "killed",
      attempts: 1,
      triageRationale:
        "Rejects non-numeric cron strings instead of silently parsing partial numbers.",
      finalCommitSha: "b4bec09a1234",
      testDiffSnippet:
        "+  it('rejects non-numeric tokens', () => {\n+    expect(() => parseCronExpression('abc * * * *')).toThrow();\n+  });",
    });
    store.updateWorkItem(runId, "m-14", {
      status: "killed",
      attempts: 1,
      triageRationale:
        "Locks in the exact dollar boundary where the volume discount begins.",
      finalCommitSha: "86e3117b5678",
      testDiffSnippet:
        "+  it('applies tier discount at exact threshold', () => {\n+    expect(applyTierDiscount(100, 100)).toBe(90);\n+  });",
    });
    store.updateWorkItem(runId, "fuzz-1", {
      status: "killed",
      attempts: 1,
      triageRationale:
        "Stops negative version numbers from crashing the parser cleanly.",
      finalCommitSha: "c91d440e9012",
      testDiffSnippet:
        "+  it('rejects negative major versions cleanly', () => {\n+    expect(() => parseSemver('-1.0.0')).toThrow();\n+  });",
    });
    store.updateWorkItem(runId, "m-201", {
      status: "escalated",
      attempts: 2,
      escalationReason: "Attempt 1 failed suite; Attempt 2 mutant survived.",
    });
    store.updateWorkItem(runId, "m-310", {
      status: "equivalent",
      triageRationale: "Internal label text does not change any output.",
    });

    store.recordAttempt({
      runId,
      itemId: "m-1",
      attemptNumber: 1,
      provider: "google",
      model: "gemini-flash-lite-latest",
      tokensIn: 1400,
      tokensOut: 220,
      tokensTrimmed: 640,
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: true,
      sonarPassed: true,
      sonarStatus: "passed",
    });
    store.recordAttempt({
      runId,
      itemId: "m-14",
      attemptNumber: 1,
      provider: "google",
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: true,
      sonarPassed: true,
      sonarStatus: "passed",
    });
    store.recordAttempt({
      runId,
      itemId: "fuzz-1",
      attemptNumber: 1,
      provider: "google",
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: true,
      sonarPassed: true,
      sonarStatus: "passed",
    });
    store.recordAttempt({
      runId,
      itemId: "m-201",
      attemptNumber: 1,
      provider: "google",
      diffGuardPassed: true,
      suitePassed: false,
      failureReason: "Assertion failed on retry backoff boundary",
      sonarStatus: "not_run",
    });
    store.recordAttempt({
      runId,
      itemId: "m-201",
      attemptNumber: 2,
      provider: "openrouter",
      diffGuardPassed: true,
      suitePassed: true,
      strykerKilled: false,
      failureReason: "Mutant still Survived after new test",
      sonarStatus: "not_run",
    });

    store.finalizeSonarGate(runId, {
      qualityGateStatus: "OK",
      analysisId: "447fd021-8588-40a9-9a7b-cff1bfef5d7b",
      ceTaskId: "AaKPETiEefOcOpzrx_DM",
      dashboardUrl: "https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target",
      commitSha: "c91d440e9012",
      checkedAt: "2026-12-19T11:50:41.000Z",
      mergeReady: true,
    });
    store.updateRunStatus(runId, "completed", "2026-12-19T11:50:41.000Z");

    const data = compileMorningReportData({
      store,
      runId,
      runsDir: "runs",
      sonarQualityGate: "PASSED",
      now: new Date("2026-12-19T11:51:00.000Z"),
    });
    const fakeEvents: ShiftLogEntry[] = [
      {
        ts: "2026-12-19T06:10:00.000Z",
        runId,
        agent: "verifier",
        event: "mutant_killed",
        itemId: "m-1",
        message: "m-1 killed",
      },
      {
        ts: "2026-12-19T08:40:00.000Z",
        runId,
        agent: "verifier",
        event: "fuzz_covered",
        itemId: "fuzz-1",
        message: "fuzz-1 covered",
      },
    ];
    const html = renderBroadsheetHtml({ ...data, timelineEvents: fakeEvents });
    const outPath = path.resolve("runs", "preview.html");
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, html, "utf8");
    process.stdout.write(`Preview written to ${outPath}\n`);
  } finally {
    store.close();
  }
}

main();
