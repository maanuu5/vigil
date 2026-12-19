import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  formatMorningDigestMessage,
  sendMorningDigestWebhooks,
} from "../src/integrations/webhook.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { formatDurationLabel, writeMorningReports } from "../src/report/generator.js";
import {
  escapeHtml,
  escapeJsonForScript,
  stripAnsiCodes,
  summarizeFailureReason,
} from "../src/report/edition/escape.js";
import { VigilStateStore } from "../src/state/store.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-report-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Vigil Morning Edition and Digest Webhook", () => {
  it("escapes XSS payloads in HTML and script JSON islands", () => {
    const escaped = escapeHtml(`<script>alert("x") & 'y'</script>`);
    expect(escaped).toBe("&lt;script&gt;alert(&quot;x&quot;) &amp; &#39;y&#39;&lt;/script&gt;");

    const jsonIsland = escapeJsonForScript({ evil: "</script><script>alert(1)</script>&\u2028" });
    expect(jsonIsland).not.toContain("</script>");
    expect(jsonIsland).toContain("\\u003c/script\\u003e");

    expect(stripAnsiCodes("\u001b[34msatisfiesRange\u001b[39m ok\u001bK")).toBe("satisfiesRange ok");
    expect(
      summarizeFailureReason("Command failed: node\n⎯⎯⎯⎯\n\u001b[31mAssertionError: expected 1 to be 2\u001b[39m"),
    ).toBe("AssertionError: expected 1 to be 2");
  });

  it("renders all broadsheet sections, timeline ticks, diffs, honesty boxes, and Markdown report", () => {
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

      expect(store.getLatestRun(dir)?.runId).toBe("run-ed-01");
      expect(store.getLatestRun()?.runId).toBe("run-ed-01");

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
        },
        {
          itemId: "f-1",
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
          "Ensures boundary equality applies to premium discounts. Tests that equal thresholds retain exact rounding.",
        finalCommitSha: "abc1234",
        testDiffSnippet: "+expect(apply(10, 10)).toBe('<script>alert(1)</script>');",
      });
      store.updateWorkItem("run-ed-01", "f-1", {
        status: "killed",
        attempts: 1,
        triageRationale: "Guards cron field parser against zero-step division inputs.",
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

      expect(fs.existsSync(res.htmlPath)).toBe(true);
      expect(fs.existsSync(res.markdownPath)).toBe(true);

      const html = fs.readFileSync(res.htmlPath, "utf8");
      const md = fs.readFileSync(res.markdownPath, "utf8");

      // Masthead, SVG chart, Timeline, Incidents, Fixes, Escalations & Telemetry
      expect(html).toContain("VIGIL · MORNING EDITION");
      expect(html).toContain("6h 19m UNATTENDED");
      expect(html).toContain("COST: $0.00 (FREE TIER)");
      expect(html).toContain("SONARQUBE QUALITY GATE: PASSED");
      expect(html).toContain("git merge --no-ff vigil/2026-12-18");
      expect(html).toContain("Coverage Gap Comparison Chart");
      expect(html).toContain("engraved-hatch");
      expect(html).toContain("Module Fixes Chart");
      expect(html).toContain("newspaper-cols");
      expect(html).toContain("diff-drawer");
      expect(html).toContain("id=\"shift-data\"");
      expect(html).toContain("tick-kill");
      expect(html).toContain("tick-crash");
      expect(html).toContain("tick-equiv");
      expect(html).toContain("tick-warn");
      expect(html).toContain("2 completed items preserved (0 repeated / 0 duplicate tokens)");
      expect(html).toContain("Property Fuzzing (1 Regression Tests Added)");
      expect(html).toContain("Flagged for Human Review (Quarantined src/ Issues)");
      expect(html).toContain("Diff guard violation: modified src/semver-range.ts");
      expect(html).toContain("Vitest assertion failed on edge version");
      expect(html).toContain("DIFF GUARD VIOLATIONS BLOCKED");
      expect(html).toContain("CACHED / TRIMMED INPUT TOKENS");
      expect(html).toContain("FUZZ CRASHES FOUND");
      expect(html).not.toContain(dir);

      // XSS payloads must never appear unescaped in HTML or script JSON
      expect(html).not.toContain("<script>alert(");
      expect(html).not.toContain("</script><script>");
      expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

      // Markdown sections verified
      expect(md).toContain("# Vigil Morning Report");
      expect(md).toContain("## 2. Verified Test Additions");
      expect(md).toContain("## 3. Overnight Incident & Crash Recovery Log");
      expect(md).toContain("## 4. Skipped, Escalated & Flagged Source Issues");
      expect(md).toContain("parseCronField");
    } finally {
      store.close();
    }
  });

  it("handles zero-crash minimal runs, duration formatting, and optional webhooks", async () => {
    expect(formatDurationLabel(45_000)).toBe("45s");
    expect(formatDurationLabel(125_000)).toBe("2m 5s");
    expect(formatDurationLabel(7_500_000)).toBe("2h 5m");

    const dir = createTempDir();
    const stateDir = path.join(dir, ".vigil");
    const runsDir = path.join(dir, "runs");
    const store = new VigilStateStore(path.join(stateDir, "vigil.sqlite"));

    try {
      store.createRun({
        runId: "run-empty",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-empty",
        configJson: "{}",
      });
      const res = writeMorningReports({
        store,
        runId: "run-empty",
        runsDir,
        sonarQualityGate: "FAILED",
      });
      const html = fs.readFileSync(res.htmlPath, "utf8");
      expect(html).toContain("CLEAN UNATTENDED SHIFT");
      expect(html).toContain("SONARQUBE QUALITY GATE: FAILED");
      expect(html).toContain("0 SURVIVING MUTANTS RESOLVED");
    } finally {
      store.close();
    }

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
