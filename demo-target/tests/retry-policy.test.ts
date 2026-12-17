import { describe, expect, it } from "vitest";
import {
  canExecuteInCircuit,
  computeBackoffDelayMs,
  recordCircuitFailure,
  recordCircuitSuccess,
  shouldRetryAttempt,
  type CircuitBreakerSnapshot,
} from "../src/retry-policy.js";

describe("retry-policy", () => {
  it("computes bounded exponential backoff with jitter", () => {
    const cfg = {
      maxAttempts: 4,
      baseDelayMs: 100,
      maxDelayMs: 1000,
      factor: 2,
      jitterRatio: 0.2,
    };
    expect(computeBackoffDelayMs(1, cfg, 1)).toBe(100);
    expect(computeBackoffDelayMs(3, cfg, 0)).toBe(320);
    expect(computeBackoffDelayMs(5, cfg, 1)).toBe(1000);
  });

  it("retries transient status codes until maxAttempts", () => {
    const cfg = {
      maxAttempts: 3,
      baseDelayMs: 100,
      maxDelayMs: 1000,
      factor: 2,
      jitterRatio: 0,
    };
    expect(shouldRetryAttempt(1, 429, cfg)).toBe(true);
    expect(shouldRetryAttempt(1, 503, cfg)).toBe(true);
    expect(shouldRetryAttempt(1, 404, cfg)).toBe(false);
    expect(shouldRetryAttempt(3, 503, cfg)).toBe(false);
  });

  it("transitions circuit breaker between closed, open, and half-open", () => {
    const cfg = { failureThreshold: 2, successThreshold: 2, openTimeoutMs: 5000 };
    let state: CircuitBreakerSnapshot = {
      state: "closed",
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      openedAtMs: null,
    };

    state = recordCircuitFailure(state, cfg, 1000);
    expect(state.state).toBe("closed");

    state = recordCircuitFailure(state, cfg, 2000);
    expect(state.state).toBe("open");
    expect(canExecuteInCircuit(state, cfg, 4000).allowed).toBe(false);
    expect(canExecuteInCircuit(state, cfg, 7000)).toEqual({
      allowed: true,
      effectiveState: "half_open",
    });

    const halfOpen = { ...state, state: "half_open" as const };
    const recovered = recordCircuitSuccess(recordCircuitSuccess(halfOpen, cfg), cfg);
    expect(recovered.state).toBe("closed");
  });
});
