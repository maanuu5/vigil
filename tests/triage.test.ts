import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ModelProvider } from "@future-agi/omega-core";
import { afterEach, describe, expect, it } from "vitest";
import { buildTriagePrompt, triageWorkItem } from "../src/agents/triage.js";
import type { ProviderSlot } from "../src/config/providers.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { RateLimiter } from "../src/pacing/rate-limiter.js";
import { VigilStateStore } from "../src/state/store.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-triage-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

function makeMockProvider(
  id: string,
  handler: () => Promise<string>,
): ModelProvider {
  return {
    id,
    supports: ["text"],
    async generate() {
      const content = await handler();
      return {
        content,
        usage: { inputTokens: 120, outputTokens: 45 },
      };
    },
  };
}

describe("triageWorkItem", () => {
  it("runs Omega runJson, handles rate-limit failover, and classifies outcomes", async () => {
    const dir = createTempDir();
    const store = new VigilStateStore(path.join(dir, "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(dir, "runs") });

    const providers: ProviderSlot[] = [
      { id: "google", vendor: "google", model: "google:gemini-2.5-flash", triageOnly: false },
      { id: "openrouter", vendor: "openrouter", model: "openrouter:openrouter/free", triageOnly: false },
    ];

    const rateLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 20,
      maxCostUsd: 0,
      providers,
      backoffScheduleSec: [1],
      sleep: async () => undefined,
    });

    try {
      store.createRun({
        runId: "run-triage",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-triage",
        configJson: "{}",
      });
      store.seedWorkItems("run-triage", [
        {
          itemId: "m-1",
          kind: "mutant",
          filePath: "src/pricing.ts",
          mutatorName: "EqualityOperator",
          startLine: 10,
          endLine: 10,
          originalCode: "a >= b",
          replacementCode: "a > b",
          priorityScore: 50,
        },
        {
          itemId: "m-2",
          kind: "mutant",
          filePath: "src/log.ts",
          mutatorName: "StringLiteral",
          startLine: 4,
          endLine: 4,
          originalCode: '"debug"',
          replacementCode: '""',
          priorityScore: 10,
        },
        {
          itemId: "f-1",
          kind: "fuzz_crash",
          filePath: "src/cron.ts",
          mutatorName: "parseCron",
          startLine: 12,
          endLine: 30,
          originalCode: '["*/0 * * * *"]',
          replacementCode: "Zero step infinite loop",
          priorityScore: 80,
        },
      ]);

      const m1 = store.getWorkItem("run-triage", "m-1")!;
      const m2 = store.getWorkItem("run-triage", "m-2")!;
      const f1 = store.getWorkItem("run-triage", "f-1")!;

      expect(buildTriagePrompt(f1, "function parseCron() {}")).toContain("Property Fuzz Crash");

      // m-1 hits 429 on google, fails over to openrouter, returns actionable.
      const res1 = await triageWorkItem("run-triage", m1, "if (a >= b) {}", {
        store,
        logger,
        rateLimiter,
        triageProviders: providers,
        buildProvider: (modelSpec) =>
          makeMockProvider(modelSpec, async () => {
            if (modelSpec.startsWith("google:")) {
              throw Object.assign(new Error("429 RESOURCE_EXHAUSTED"), { status: 429 });
            }
            return JSON.stringify({
              verdict: "actionable",
              confidence: 0.94,
              rationale: "Boundary condition a === b is untested.",
              testHint: "Assert equal inputs a === b.",
            });
          }),
      });

      expect(res1.decision.verdict).toBe("actionable");
      expect(res1.providerId).toBe("openrouter");
      expect(store.getWorkItem("run-triage", "m-1")?.status).toBe("triaging");

      // m-2 classified as equivalent.
      await triageWorkItem("run-triage", m2, 'log("debug")', {
        store,
        logger,
        rateLimiter,
        triageProviders: providers,
        buildProvider: (modelSpec) =>
          makeMockProvider(modelSpec, async () =>
            JSON.stringify({
              verdict: "equivalent",
              confidence: 0.99,
              rationale: "Log string literal does not alter observable behavior.",
              testHint: "",
            }),
          ),
      });
      expect(store.getWorkItem("run-triage", "m-2")?.status).toBe("equivalent");

      // f-1 classified as suspected_bug.
      await triageWorkItem("run-triage", f1, "for (let i=0; i<60; i+=step) {}", {
        store,
        logger,
        rateLimiter,
        triageProviders: providers,
        buildProvider: (modelSpec) =>
          makeMockProvider(modelSpec, async () =>
            JSON.stringify({
              verdict: "suspected_bug",
              confidence: 0.92,
              rationale: "Step 0 causes infinite loop in src/cron.ts.",
              testHint: "Guard step <= 0 in src/cron.ts.",
            }),
          ),
      });
      expect(store.getWorkItem("run-triage", "f-1")?.status).toBe("bug_suspected");
    } finally {
      store.close();
    }
  });
});
