export type CircuitState = "closed" | "open" | "half_open";

export interface RetryPolicyConfig {
  readonly maxAttempts: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly factor: number;
  readonly jitterRatio: number;
}

export interface CircuitBreakerConfig {
  readonly failureThreshold: number;
  readonly successThreshold: number;
  readonly openTimeoutMs: number;
}

export interface CircuitBreakerSnapshot {
  readonly state: CircuitState;
  readonly consecutiveFailures: number;
  readonly consecutiveSuccesses: number;
  readonly openedAtMs: number | null;
}

export function computeBackoffDelayMs(
  attempt: number,
  config: RetryPolicyConfig,
  randomUnit = 0.5,
): number {
  if (attempt < 1 || !Number.isInteger(attempt)) {
    throw new RangeError("Attempt must be an integer >= 1");
  }
  if (config.baseDelayMs < 0 || config.maxDelayMs < config.baseDelayMs) {
    throw new RangeError("Invalid delay bounds");
  }
  if (config.factor < 1) {
    throw new RangeError("Backoff factor must be >= 1");
  }
  const clampedRandom = Math.max(0, Math.min(1, randomUnit));
  const raw = config.baseDelayMs * Math.pow(config.factor, attempt - 1);
  const capped = Math.min(config.maxDelayMs, raw);

  if (config.jitterRatio <= 0) {
    return Math.round(capped);
  }
  const ratio = Math.min(1, config.jitterRatio);
  const minDelay = capped * (1 - ratio);
  return Math.round(minDelay + (capped - minDelay) * clampedRandom);
}

export function shouldRetryAttempt(
  attempt: number,
  statusCode: number | undefined,
  config: RetryPolicyConfig,
): boolean {
  if (attempt >= config.maxAttempts) {
    return false;
  }
  if (statusCode === undefined) {
    return true;
  }
  if (statusCode === 408 || statusCode === 429) {
    return true;
  }
  return statusCode >= 500 && statusCode <= 599;
}

export function canExecuteInCircuit(
  snapshot: CircuitBreakerSnapshot,
  config: CircuitBreakerConfig,
  nowMs: number,
): { readonly allowed: boolean; readonly effectiveState: CircuitState } {
  if (snapshot.state === "closed" || snapshot.state === "half_open") {
    return { allowed: true, effectiveState: snapshot.state };
  }
  if (
    snapshot.openedAtMs !== null &&
    nowMs - snapshot.openedAtMs >= config.openTimeoutMs
  ) {
    return { allowed: true, effectiveState: "half_open" };
  }
  return { allowed: false, effectiveState: "open" };
}

export function recordCircuitSuccess(
  snapshot: CircuitBreakerSnapshot,
  config: CircuitBreakerConfig,
): CircuitBreakerSnapshot {
  if (snapshot.state === "closed") {
    return {
      state: "closed",
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      openedAtMs: null,
    };
  }
  const successes = snapshot.consecutiveSuccesses + 1;
  if (successes >= config.successThreshold) {
    return {
      state: "closed",
      consecutiveFailures: 0,
      consecutiveSuccesses: 0,
      openedAtMs: null,
    };
  }
  return {
    state: "half_open",
    consecutiveFailures: 0,
    consecutiveSuccesses: successes,
    openedAtMs: snapshot.openedAtMs,
  };
}

export function recordCircuitFailure(
  snapshot: CircuitBreakerSnapshot,
  config: CircuitBreakerConfig,
  nowMs: number,
): CircuitBreakerSnapshot {
  if (snapshot.state === "half_open") {
    return {
      state: "open",
      consecutiveFailures: config.failureThreshold,
      consecutiveSuccesses: 0,
      openedAtMs: nowMs,
    };
  }

  const failures = snapshot.consecutiveFailures + 1;
  if (failures >= config.failureThreshold) {
    return {
      state: "open",
      consecutiveFailures: failures,
      consecutiveSuccesses: 0,
      openedAtMs: nowMs,
    };
  }

  return {
    state: "closed",
    consecutiveFailures: failures,
    consecutiveSuccesses: 0,
    openedAtMs: null,
  };
}
