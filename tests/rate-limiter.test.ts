import { describe, expect, it } from "vitest";
import type { ProviderSlot } from "../src/config/providers.js";
import { isRateLimitError, RateLimiter } from "../src/pacing/rate-limiter.js";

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
});
