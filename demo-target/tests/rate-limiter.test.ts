import { describe, expect, it } from "vitest";
import {
  computeEffectiveRpm,
  consumeTokens,
  evaluateSlidingWindow,
  refillTokenBucket,
} from "../src/rate-limiter.js";

describe("rate-limiter", () => {
  it("refills and consumes tokens over time", () => {
    const config = { capacity: 10, refillPerSecond: 2 };
    const refilled = refillTokenBucket({ tokens: 2, lastRefillMs: 1000 }, config, 3000);
    expect(refilled.tokens).toBe(6);

    const allowed = consumeTokens(refilled, config, 4, 3000);
    expect(allowed.allowed).toBe(true);
    expect(allowed.remainingTokens).toBe(2);

    const denied = consumeTokens(allowed.nextState, config, 5, 3000);
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(1500);
  });

  it("evaluates sliding window limits", () => {
    const cfg = { limit: 2, windowMs: 10_000 };
    const first = evaluateSlidingWindow([1000], cfg, 5000);
    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(0);

    const second = evaluateSlidingWindow(first.timestamps, cfg, 6000);
    expect(second.allowed).toBe(false);
    expect(second.resetAfterMs).toBeGreaterThan(0);
  });

  it("computes effective RPM", () => {
    expect(computeEffectiveRpm({ capacity: 10, refillPerSecond: 1 })).toBe(62);
  });
});
