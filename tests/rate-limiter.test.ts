import { describe, expect, it } from "vitest";
import type { ProviderSlot } from "../src/config/providers.js";
import {
  classifyQuotaError,
  isFatalModelError,
  isRateLimitError,
  RateLimiter,
} from "../src/pacing/rate-limiter.js";

const PROVIDERS: ProviderSlot[] = [
  { id: "google", vendor: "google", model: "google:gemini-2.5-flash", triageOnly: false },
  { id: "openrouter", vendor: "openrouter", model: "openrouter:openrouter/free", triageOnly: false },
];

describe("isRateLimitError", () => {
  it("detects status 429 and quota error text", () => {
    expect(isRateLimitError({ status: 429 })).toBe(true);
    expect(isRateLimitError(new Error("RESOURCE_EXHAUSTED: quota exceeded"))).toBe(true);
    expect(isRateLimitError("Too Many Requests from upstream")).toBe(true);
    expect(isRateLimitError(new Error("SyntaxError: unexpected token"))).toBe(false);
    expect(isRateLimitError(500)).toBe(false);
  });
});

describe("RateLimiter", () => {
  it("enforces cooldown, backoff schedule, and provider failover", async () => {
    let clock = 1_000_000;
    const sleeps: number[] = [];

    const limiter = new RateLimiter({
      cooldownSec: 20,
      maxHours: 6.5,
      maxItems: 5,
      maxLlmCalls: 10,
      maxCostUsd: 0,
      providers: PROVIDERS,
      backoffScheduleSec: [30, 60, 120],
      startedAtMs: clock,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    });

    expect(limiter.currentProvider()?.id).toBe("google");
    expect(await limiter.waitCooldown()).toBe(0);

    limiter.recordItemProcessed();
    clock += 5_000;
    expect(await limiter.waitCooldown()).toBe(15_000);
    expect(await limiter.waitCooldown()).toBe(0);

    const first = await limiter.handleRateLimit();
    expect(first).toEqual({
      backoffMs: 30_000,
      fromProvider: "google",
      toProvider: "openrouter",
      switched: true,
      providerExhausted: false,
      allExhausted: false,
    });

    const second = await limiter.handleRateLimit();
    expect(second.backoffMs).toBe(60_000);
    expect(second.toProvider).toBe("google");

    const third = await limiter.handleRateLimit();
    expect(third.backoffMs).toBe(120_000);

    const fourth = await limiter.handleRateLimit();
    expect(fourth.backoffMs).toBe(120_000);

    // recordTransientError must preserve consecutiveRateLimits escalation (unlike recordItemProcessed)
    limiter.recordTransientError();
    const fifth = await limiter.handleRateLimit();
    expect(fifth.backoffMs).toBe(120_000);

    expect(sleeps).toEqual([15_000, 30_000, 60_000, 120_000, 120_000, 120_000]);
    expect(limiter.getStats().rateLimitHits).toBe(5);
    expect(limiter.getStats().failovers).toBe(5);
  });

  it("stops when wall-clock, item, call, or cost caps are reached", () => {
    let clock = 0;
    const limiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxItems: 2,
      maxLlmCalls: 3,
      maxCostUsd: 0,
      providers: PROVIDERS,
      startedAtMs: 0,
      now: () => clock,
    });

    expect(limiter.checkBudget()).toEqual({ allowed: true });

    limiter.recordLlmCall(0);
    limiter.recordLlmCall(0);
    limiter.recordLlmCall(0);
    expect(limiter.checkBudget().allowed).toBe(false);

    const itemLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxItems: 1,
      maxLlmCalls: 10,
      maxCostUsd: 0,
      providers: PROVIDERS,
      startedAtMs: 0,
      now: () => clock,
    });
    itemLimiter.recordItemProcessed();
    expect(itemLimiter.checkBudget().allowed).toBe(false);

    const costLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 10,
      maxCostUsd: 0,
      providers: PROVIDERS,
      startedAtMs: 0,
      now: () => clock,
    });
    costLimiter.recordLlmCall(0.01);
    expect(costLimiter.checkBudget().allowed).toBe(false);

    const timeLimiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 10,
      maxCostUsd: 0,
      providers: PROVIDERS,
      startedAtMs: 0,
      now: () => clock,
    });
    clock = 3_600_000;
    expect(timeLimiter.checkBudget().allowed).toBe(false);
  });

  it("classifies daily quota exhaustion, rotates providers cleanly, and stops idle backoffs", async () => {
    let clock = 10_000;
    const sleeps: number[] = [];
    const limiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 2,
      maxLlmCalls: 50,
      maxConsecutiveBackoffs: 3,
      maxCostUsd: 0,
      providers: PROVIDERS,
      backoffScheduleSec: [30, 60],
      startedAtMs: clock,
      now: () => clock,
      sleep: async (ms) => {
        sleeps.push(ms);
        clock += ms;
      },
    });

    expect(
      classifyQuotaError(new Error("429 GenerateRequestsPerDayPerProjectPerModel-FreeTier")),
    ).toBe("daily_quota");
    expect(classifyQuotaError({ status: 429 })).toBe("rpm_limit");
    expect(classifyQuotaError({ status: 404 })).toBe("fatal_model");
    expect(isFatalModelError(new Error("404 NOT_FOUND model no longer available"))).toBe(true);
    expect(classifyQuotaError(new Error("Syntax error"))).toBe("none");

    // Primary hits daily quota -> marked exhausted immediately and switches without long sleep.
    const r1 = await limiter.handleRateLimit(
      new Error("429 Requests per day exceeded"),
      "google",
    );
    expect(r1.providerExhausted).toBe(true);
    expect(r1.switched).toBe(true);
    expect(r1.toProvider).toBe("openrouter");
    expect(r1.backoffMs).toBe(0);
    expect(limiter.allProvidersExhausted()).toBe(false);

    // Secondary hits maxConsecutiveBackoffs (3) -> all providers exhausted, 0ms sleep on 3rd hit.
    await limiter.handleRateLimit(new Error("429 Too Many Requests"), "openrouter");
    await limiter.handleRateLimit(new Error("429 Too Many Requests"), "openrouter");
    const r4 = await limiter.handleRateLimit(new Error("429 Too Many Requests"), "openrouter");
    expect(r4.providerExhausted).toBe(true);
    expect(r4.allExhausted).toBe(true);
    expect(r4.backoffMs).toBe(0);
    expect(limiter.allProvidersExhausted()).toBe(true);
    expect(sleeps).toEqual([30_000, 60_000]);
  });

  it("prefers triage-only groq slots for triage while preserving general workers", async () => {
    const pool: ProviderSlot[] = [
      { id: "google", vendor: "google", model: "google:gemini-3.1-flash-lite", triageOnly: false },
      { id: "openrouter", vendor: "openrouter", model: "openrouter:openrouter/free", triageOnly: false },
      { id: "groq", vendor: "groq", model: "groq:openai/gpt-oss-20b", triageOnly: true },
      { id: "groq-2", vendor: "groq", model: "groq:qwen/qwen3.8-27b", triageOnly: true },
    ];
    const limiter = new RateLimiter({
      cooldownSec: 0,
      maxHours: 1,
      maxLlmCalls: 20,
      maxCostUsd: 0,
      backoffScheduleSec: [1],
      sleep: async () => undefined,
      providers: pool,
    });

    expect(limiter.currentProvider("triage")?.id).toBe("groq");
    expect(limiter.currentProvider("general")?.id).toBe("google");

    const f1 = await limiter.handleRateLimit(new Error("429 daily quota reached"), "groq");
    expect(f1.providerExhausted).toBe(true);
    expect(f1.toProvider).toBe("groq-2");
    expect(limiter.currentProvider("general")?.id).toBe("google");

    const f2 = await limiter.handleRateLimit(new Error("429 daily quota reached"), "groq-2");
    expect(f2.providerExhausted).toBe(true);
    expect(f2.toProvider).toBe("google");
    expect(limiter.allProvidersExhausted("general")).toBe(false);

    // Exhaust general workers without landing general pointer on triage-only groq slots
    const g1 = await limiter.handleRateLimit(new Error("429 daily quota"), "google");
    expect(g1.toProvider).toBe("openrouter");
    expect(limiter.currentProvider("general")?.id).toBe("openrouter");
  });
});
