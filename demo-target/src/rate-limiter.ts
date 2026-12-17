export interface TokenBucketState {
  readonly tokens: number;
  readonly lastRefillMs: number;
}

export interface TokenBucketConfig {
  readonly capacity: number;
  readonly refillPerSecond: number;
}

export interface ConsumeResult {
  readonly allowed: boolean;
  readonly remainingTokens: number;
  readonly retryAfterMs: number;
  readonly nextState: TokenBucketState;
}

export interface SlidingWindowConfig {
  readonly limit: number;
  readonly windowMs: number;
}

export interface SlidingWindowDecision {
  readonly allowed: boolean;
  readonly remaining: number;
  readonly resetAfterMs: number;
  readonly timestamps: readonly number[];
}

export function refillTokenBucket(
  state: TokenBucketState,
  config: TokenBucketConfig,
  nowMs: number,
): TokenBucketState {
  if (config.capacity <= 0 || config.refillPerSecond < 0) {
    throw new RangeError("Invalid token bucket configuration");
  }
  if (nowMs <= state.lastRefillMs) {
    return {
      tokens: Math.min(config.capacity, Math.max(0, state.tokens)),
      lastRefillMs: state.lastRefillMs,
    };
  }
  const elapsedSec = (nowMs - state.lastRefillMs) / 1000;
  const added = elapsedSec * config.refillPerSecond;
  const nextTokens = Math.min(config.capacity, Math.max(0, state.tokens) + added);
  return {
    tokens: nextTokens,
    lastRefillMs: nowMs,
  };
}

export function consumeTokens(
  state: TokenBucketState,
  config: TokenBucketConfig,
  cost: number,
  nowMs: number,
): ConsumeResult {
  if (cost < 0 || !Number.isFinite(cost)) {
    throw new RangeError("Token cost must be a non-negative finite number");
  }
  const refilled = refillTokenBucket(state, config, nowMs);
  if (cost > config.capacity) {
    return {
      allowed: false,
      remainingTokens: refilled.tokens,
      retryAfterMs: Number.POSITIVE_INFINITY,
      nextState: refilled,
    };
  }
  if (refilled.tokens >= cost) {
    const remaining = refilled.tokens - cost;
    return {
      allowed: true,
      remainingTokens: remaining,
      retryAfterMs: 0,
      nextState: {
        tokens: remaining,
        lastRefillMs: refilled.lastRefillMs,
      },
    };
  }

  const deficit = cost - refilled.tokens;
  const retryAfterMs =
    config.refillPerSecond > 0
      ? Math.ceil((deficit / config.refillPerSecond) * 1000)
      : Number.POSITIVE_INFINITY;

  return {
    allowed: false,
    remainingTokens: refilled.tokens,
    retryAfterMs,
    nextState: refilled,
  };
}

export function evaluateSlidingWindow(
  existingTimestamps: readonly number[],
  config: SlidingWindowConfig,
  nowMs: number,
): SlidingWindowDecision {
  if (config.limit <= 0 || config.windowMs <= 0) {
    throw new RangeError("Sliding window limit and windowMs must be positive");
  }

  const cutoff = nowMs - config.windowMs;
  const active = existingTimestamps
    .filter((ts) => ts > cutoff && ts <= nowMs)
    .sort((a, b) => a - b);

  if (active.length < config.limit) {
    const updated = [...active, nowMs];
    const oldest = updated[0] ?? nowMs;
    return {
      allowed: true,
      remaining: config.limit - updated.length,
      resetAfterMs: Math.max(0, oldest + config.windowMs - nowMs),
      timestamps: updated,
    };
  }

  const oldestActive = active[0] ?? nowMs;
  return {
    allowed: false,
    remaining: 0,
    resetAfterMs: Math.max(1, oldestActive + config.windowMs - nowMs),
    timestamps: active,
  };
}

export function computeEffectiveRpm(
  bucketConfig: TokenBucketConfig,
  burstWeight = 0.2,
): number {
  const sustainedRpm = bucketConfig.refillPerSecond * 60;
  const burstBonus = bucketConfig.capacity * Math.max(0, Math.min(1, burstWeight));
  return Math.floor(sustainedRpm + burstBonus);
}
