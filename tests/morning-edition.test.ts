import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  formatMorningDigestMessage,
  sendMorningDigestWebhooks,
} from "../src/integrations/webhook.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import {
  escapeHtml,
  escapeJsonForScript,
  stripAnsiCodes,
  summarizeFailureReason,
} from "../src/report/edition/escape.js";
import { formatDurationLabel, writeMorningReports } from "../src/report/generator.js";
import { VigilStateStore } from "../src/state/store.js";

const tempDirs: string[] = [];
const FORBIDDEN_FRONT_PAGE_WORDS = [
  "mutant",
  "tirion",
  "omega",
  "sigkill",
  "429",
  "token",
  "stryker",
  "fuzz",
] as const;

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-report-"));
  tempDirs.push(dir);
  return dir;
}

function assertNoJargonBeforeFinePrint(html: string): void {
  const finePrintIndex = html.indexOf("The Fine Print");
  expect(finePrintIndex).toBeGreaterThan(0);
  const frontHalf = html.slice(0, finePrintIndex).toLowerCase();
  for (const term of FORBIDDEN_FRONT_PAGE_WORDS) {
    expect(frontHalf).not.toContain(term);
  }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Vigil Morning Edition and Digest Webhook", () => {
  it("escapes XSS payloads in HTML and script JSON islands and strips ANSI escapes", () => {
    const escaped = escapeHtml(`<script>alert("x") & 'y'</script>`);
    expect(escaped).toBe("&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;");

    const jsonIsland = escapeJsonForScript({ evil: "</script><script>alert(1)</script>&\u2028" });
    expect(jsonIsland).not.toContain("</script>");
    expect(jsonIsland).toContain("\\u003c/script\\u003e");

    expect(stripAnsiCodes("\u001b[34msatisfiesRange\u001b[39m ok\u001bK")).toBe("satisfiesRange ok");
    expect(
      summarizeFailureReason(
        "Command failed: node\n⎯⎯⎯⎯\n\u001b[31mAssertionError: expected 1 to be 2\u001b[39m",
      ),
    ).toBe("AssertionError: expected 1 to be 2");
  });

  it("renders broadsheet newspaper layout, plain English copy above Fine Print, and full technical telemetry inside Fine Print", () => {
    const dir = createTempDir();
    const stateDir = path.join(dir, ".vigil");
    const runsDir = path.join(dir, "runs");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir });

    try {
      const startedAt = "2026-12-18T00:00:00.000Z";
      const finishedAt = "2026-12-18T06:19:00.000Z";
      store.createRun({
        runId: "run-ed-01",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/2026-12-18",
        configJson: JSON.stringify({ fuzz: true }),
        startedAt,
      });
      store.updateRunMetrics("run-ed-01", {
        baselineScore: 61.2,
        baselineLineCoverage: 86.4,
        finalLineCoverage: 88.1,
        baselineKilled: 61,
        baselineSurvived: 39,
        totalMutants: 100,
        fuzzCrashesFound: 2,
      });

      store.seedWorkItems("run-ed-01", [
        {
          itemId: "m-1",
          kind: "mutant",
          filePath: "src/pricing-engine.ts",
          mutatorName: "EqualityOperator",
          startLine: 42,
          endLine: 42,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 90,
          sonarHotspot: true,
          prioritizedBySonar: true,
        },
        {
          itemId: "fuzz-1",
          kind: "fuzz_crash",
          filePath: "src/cron-matcher.ts",
          mutatorName: "parseCronField",
          startLine: 18,
          endLine: 30,
          originalCode: '["*/0"]',
          replacementCode: "RangeError: step cannot be 0",
          priorityScore: 85,
        },
        {
          itemId: "m-eq",
          kind: "mutant",
          filePath: "src/logger.ts",
          mutatorName: "StringLiteral",
          startLine: 10,
          endLine: 10,
          originalCode: '"ok"',
          replacementCode: '""',
          priorityScore: 10,
        },
        {
          itemId: "m-esc",
          kind: "mutant",
          filePath: "src/semver-range.ts",
          mutatorName: "ConditionalExpression",
          startLine: 77,
          endLine: 77,
          originalCode: "x < 0",
          replacementCode: "false",
          priorityScore: 70,
        },
        {
          itemId: "m-bug",
          kind: "mutant",
          filePath: "src/<script>xss.ts",
          mutatorName: "LogicalOperator",
          startLine: 55,
          endLine: 55,
          originalCode: "a && b",
          replacementCode: "a || b",
          priorityScore: 60,
        },
      ]);

      store.updateWorkItem("run-ed-01", "m-1", {
        status: "killed",
        attempts: 1,
        triageRationale:
          "Ensures boundary equality applies to premium discounts. Tests retain exact rounding.",
        finalCommitSha: "abc1234",
        testDiffSnippet: "+expect(apply(10, 10)).toBe('<script>alert(1)</script>');",
      });
      store.updateWorkItem("run-ed-01", "fuzz-1", {
        status: "killed",
        attempts: 1,
        triageRationale: "Guards cron field parser against zero-step inputs.",
        finalCommitSha: "def5678",
        testDiffSnippet: "+expect(() => parseCronField('*/0')).toThrow();",
      });
      store.updateWorkItem("run-ed-01", "m-eq", {
        status: "equivalent",
        triageRationale: "Log string variant with no observable behavior change.",
      });
      store.updateWorkItem("run-ed-01", "m-esc", {
        status: "escalated",
        attempts: 2,
        escalationReason: "Exhausted 2 attempts",
      });
      store.updateWorkItem("run-ed-01", "m-bug", {
        status: "bug_suspected",
        escalationReason: "Null guard missing </script><script>alert(2)</script>",
      });

      store.recordAttempt({
        runId: "run-ed-01",
        itemId: "m-1",
        attemptNumber: 1,
        provider: "google",
        model: "gemini-3.1-flash-lite",
        tirionSessionId: "sess-1",
        tirionOutcome: "completed",
        tokensIn: 1000,
        tokensOut: 200,
        tokensTrimmed: 500,
        diffGuardPassed: true,
        suitePassed: true,
        strykerKilled: true,
        sonarPassed: true,
        sonarStatus: "passed",
        durationMs: 1200,
      });
      store.recordAttempt({
        runId: "run-ed-01",
        itemId: "m-esc",
        attemptNumber: 1,
        provider: "google",
        diffGuardPassed: false,
        failureReason: "Diff guard violation: modified src/semver-range.ts",
      });
      store.recordAttempt({
        runId: "run-ed-01",
        itemId: "m-esc",
        attemptNumber: 2,
        provider: "openrouter",
        diffGuardPassed: true,
        suitePassed: false,
        failureReason: "Vitest assertion failed on edge version",
      });

      store.recordCrashEvent({
        runId: "run-ed-01",
        detectedAt: "2026-12-18T03:11:00.000Z",
        interruptedItemId: "m-esc",
        interruptedStage: "patching",
        orphanedWorktreeCleaned: ".vigil/worktrees/m-esc",
        completedBeforeCrash: 2,
        recoveryDurationMs: 410,
      });

      store.finalizeSonarGate("run-ed-01", {
        qualityGateStatus: "OK",
        analysisId: "ax-1",
        ceTaskId: "ce-1",
        commitSha: "def5678",
        dashboardUrl: "https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target",
        mergeReady: true,
      });
      store.updateRunStatus("run-ed-01", "completed", finishedAt);

      logger.log({
        runId: "run-ed-01",
        agent: "verifier",
        event: "mutant_killed",
        itemId: "m-1",
        commitSha: "abc1234",
        message: "m-1 killed",
        timestamp: new Date("2026-12-18T01:05:00.000Z"),
      });
      logger.log({
        runId: "run-ed-01",
        agent: "provider",
        event: "rate_limit_wait",
        message: "429 backoff 30s",
        timestamp: new Date("2026-12-18T02:00:00.000Z"),
      });
      logger.log({
        runId: "run-ed-01",
        agent: "provider",
        event: "rate_limit_failover",
        message: "switched google -> openrouter (reason: 429 quota)",
        timestamp: new Date("2026-12-18T02:00:30.000Z"),
      });
      logger.log({
        runId: "run-ed-01",
        agent: "recovery",
        event: "crash_recovered",
        itemId: "m-esc",
        message: "cleaned .vigil/worktrees/m-esc </script><script>alert(3)</script>",
        timestamp: new Date("2026-12-18T03:11:00.000Z"),
      });
      logger.log({
        runId: "run-ed-01",
        agent: "triage",
        event: "triage_equivalent",
        itemId: "m-eq",
        message: "equivalent skipped",
        timestamp: new Date("2026-12-18T04:00:00.000Z"),
      });

      const res = writeMorningReports({
        store,
        runId: "run-ed-01",
        runsDir,
        sonarQualityGate: "PASSED",
        logger,
        now: new Date("2026-12-18T06:32:00.000Z"),
      });

      const html = fs.readFileSync(res.htmlPath, "utf8");
      const md = fs.readFileSync(res.markdownPath, "utf8");

      // Strict jargon-free front-page gate
      assertNoJargonBeforeFinePrint(html);

      // Newspaper chrome, stamps, charts, drawers & Fine Print engineering ledger
      expect(html).toContain("The Vigil Morning Edition");
      expect(html).toContain("Friday, December 18, 2026 · Edition No. 1 · Printed at 06:32 UTC");
      expect(html).toContain("Inside this edition:");
      expect(html).toContain("READ FIRST, NEEDS A HUMAN");
      expect(html).toContain("By the Night Desk");
      expect(html).toContain("Merging adds the new tests to your project. None of your real code changes.");
      expect(html).toContain("See the test the AI wrote");
      expect(html).toContain("Corrections &amp; Open Questions");
      expect(html).toContain("The Fine Print (for engineers)");
      expect(html).toContain("engraved-hatch");
      expect(html).toContain("git merge --no-ff vigil/2026-12-18");
      expect(html).toContain("Power cut, picked up exactly where it left off:");
      expect(html).toContain('id="shift-data"');
      expect(html).toContain("SIGKILL");
      expect(html).toContain("TIRION INVOCATIONS");
      expect(html).toContain("429 BACKOFFS / FAILOVERS");
      expect(html).not.toContain(dir);

      // Broadsheet single-sheet container, zero dropdowns & zero external URLs (except SonarQube dashboard link)
      expect(html).toContain('class="sheet"');
      expect(html).not.toContain("<details");
      const externalUrls = html.match(/https?:\/\/[^\s"'<>]+/gi) ?? [];
      for (const foundUrl of externalUrls) {
        expect(foundUrl.startsWith("https://sonarcloud.io/")).toBe(true);
      }

      // XSS safety
      expect(html).not.toContain("<script>alert(");
      expect(html).not.toContain("</script><script>");
      expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

      // Plain-English Markdown report
      expect(md).toContain("# The Vigil Morning Edition");
      expect(md).toContain("## What Should I Do This Morning?");
      expect(md).toContain("## What Was Fixed");
      expect(md).toContain("## Corrections & Open Questions");
      expect(md).toContain("The Fine Print (for engineers)");
    } finally {
      store.close();
    }
  });

  it("renders ALL CLEAR, READ FIRST, and DO NOT MERGE YET stamps accurately without leaking jargon", () => {
    const dir = createTempDir();
    const stateDir = path.join(dir, ".vigil");
    const runsDir = path.join(dir, "runs");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));

    try {
      // 1. ALL CLEAR, SAFE TO MERGE (mergeReady=true and 0 suspected bugs)
      store.createRun({
        runId: "run-clear",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-clear",
        configJson: "{}",
      });
      store.finalizeSonarGate("run-clear", {
        qualityGateStatus: "OK",
        mergeReady: true,
      });
      const clearHtml = fs.readFileSync(
        writeMorningReports({ store, runId: "run-clear", runsDir }).htmlPath,
        "utf8",
      );
      expect(clearHtml).toContain("ALL CLEAR, SAFE TO MERGE");
      assertNoJargonBeforeFinePrint(clearHtml);

      // 2. READ FIRST, NEEDS A HUMAN (mergeReady=true and >=1 suspected bug)
      store.createRun({
        runId: "run-review",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-review",
        configJson: "{}",
      });
      store.seedWorkItems("run-review", [
        {
          itemId: "fuzz-2",
          kind: "fuzz_crash",
          filePath: "src/index.ts",
          mutatorName: "parse",
          startLine: 5,
          endLine: 8,
          originalCode: '""',
          replacementCode: "Error",
          priorityScore: 50,
        },
      ]);
      store.updateWorkItem("run-review", "fuzz-2", {
        status: "bug_suspected",
        escalationReason: "Fuzz input crashes Tirion/Omega boundary",
      });
      store.finalizeSonarGate("run-review", {
        qualityGateStatus: "OK",
        mergeReady: true,
      });
      const reviewHtml = fs.readFileSync(
        writeMorningReports({ store, runId: "run-review", runsDir }).htmlPath,
        "utf8",
      );
      expect(reviewHtml).toContain("READ FIRST, NEEDS A HUMAN");
      assertNoJargonBeforeFinePrint(reviewHtml);

      // 3. DO NOT MERGE YET (mergeReady=false or SonarQube FAILED)
      store.createRun({
        runId: "run-blocked",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-blocked",
        configJson: "{}",
      });
      store.finalizeSonarGate("run-blocked", {
        qualityGateStatus: "ERROR",
        failingConditions: [{ metricKey: "new_coverage", status: "ERROR", actualValue: "50" }],
        mergeReady: false,
      });
      const blockedHtml = fs.readFileSync(
        writeMorningReports({ store, runId: "run-blocked", runsDir }).htmlPath,
        "utf8",
      );
      expect(blockedHtml).toContain("DO NOT MERGE YET");
      assertNoJargonBeforeFinePrint(blockedHtml);
    } finally {
      store.close();
    }
  });

  it("handles duration formatting and optional Discord/Slack webhooks cleanly", async () => {
    expect(formatDurationLabel(45_000)).toBe("45s");
    expect(formatDurationLabel(125_000)).toBe("2m 5s");
    expect(formatDurationLabel(7_500_000)).toBe("2h 5m");

    const skipped = await sendMorningDigestWebhooks(
      {
        runId: "run-empty",
        shiftBranch: "vigil/run-empty",
        headline: "Done",
        baselineScore: 60,
        finalScore: 65,
        killedMutants: 2,
        coveredFuzzCrashes: 0,
        crashCount: 0,
        costLabel: "$0.00 (FREE TIER)",
        reportPath: "runs/morning-edition.html",
      },
      {},
    );
    expect(skipped).toEqual({ sent: false, targets: [], failures: [] });

    const calls: string[] = [];
    const delivered = await sendMorningDigestWebhooks(
      {
        runId: "run-empty",
        shiftBranch: "vigil/run-empty",
        headline: "Done",
        baselineScore: 60,
        finalScore: 65,
        killedMutants: 2,
        coveredFuzzCrashes: 0,
        crashCount: 1,
        costLabel: "$0.00 (FREE TIER)",
        reportPath: "runs/morning-edition.html",
      },
      {
        discordWebhookUrl: "https://discord.example/hook",
        slackWebhookUrl: "https://slack.example/hook",
        fetchFn: (async (url) => {
          calls.push(String(url));
          if (String(url).includes("slack")) {
            return new Response("err", { status: 500, statusText: "Server Error" });
          }
          return new Response(null, { status: 204 });
        }) as typeof fetch,
      },
    );
    expect(calls).toHaveLength(2);
    expect(delivered.sent).toBe(true);
    expect(delivered.targets).toEqual(["discord"]);
    expect(delivered.failures[0]).toContain("slack: HTTP 500");

    expect(
      formatMorningDigestMessage({
        runId: "r1",
        shiftBranch: "vigil/r1",
        headline: "H",
        baselineScore: 50,
        finalScore: 50,
        killedMutants: 0,
        coveredFuzzCrashes: 0,
        crashCount: 0,
        costLabel: "$0.00",
        reportPath: "runs/morning-edition.html",
      }),
    ).toContain("+0.0%");
  });
});
