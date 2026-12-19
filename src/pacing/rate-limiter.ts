import type { ProviderSlot } from "../config/providers.js";

export interface RateLimiterOptions {
  readonly cooldownSec: number;
  readonly maxHours: number;
  readonly maxItems?: number;
  readonly maxLlmCalls: number;
  readonly maxCostUsd: number;
  readonly providers: readonly ProviderSlot[];
  readonly backoffScheduleSec?: readonly number[];
  readonly startedAtMs?: number;
  readonly now?: () => number;
  readonly sleep?: (ms: number) => Promise<void>;
}

export type BudgetCheckResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

export interface FailoverResult {
  readonly backoffMs: number;
  readonly fromProvider: string | undefined;
  readonly toProvider: string | undefined;
  readonly switched: boolean;
}

export interface RateLimiterStats {
  readonly itemsProcessed: number;
  readonly llmCalls: number;
  readonly costUsd: number;
  readonly rateLimitHits: number;
  readonly failovers: number;
  readonly elapsedMs: number;
}

const DEFAULT_BACKOFF_SECONDS = [30, 60, 120] as const;

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function extractErrorText(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name} ${error.message}`;
  }
  if (typeof error === "string") {
    return error;
  }
  if (typeof error === "object" && error !== null) {
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Checks whether an error represents an HTTP 429 or provider quota limit.
 */
export function isRateLimitError(error: unknown): boolean {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? (error as { status?: unknown }).status
      : undefined;
  if (status === 429) {
    return true;
  }
  const lower = extractErrorText(error).toLowerCase();
  return (
    lower.includes("429") ||
    lower.includes("rate limit") ||
    lower.includes("too many requests") ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota")
  );
}

/**
 * Enforces free-tier cooldown pacing, exponential backoff on 429 responses,
 * provider failover, and hard wall-clock/call/cost caps.
 */
export class RateLimiter {
  private readonly cooldownMs: number;
  private readonly maxElapsedMs: number;
  private readonly maxItems?: number;
  private readonly maxLlmCalls: number;
  private readonly maxCostUsd: number;
  private readonly providers: readonly ProviderSlot[];
  private readonly backoffScheduleSec: readonly number[];
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly startedAtMs: number;

  private providerIndex = 0;
  private consecutiveRateLimits = 0;
  private lastActivityMs: number | undefined;
  private itemsProcessed = 0;
  private llmCalls = 0;
  private costUsd = 0;
  private rateLimitHits = 0;
  private failovers = 0;

  constructor(options: RateLimiterOptions) {
    this.cooldownMs = Math.max(0, options.cooldownSec * 1000);
    this.maxElapsedMs = options.maxHours * 3_600_000;
    this.maxItems = options.maxItems;
    this.maxLlmCalls = options.maxLlmCalls;
    this.maxCostUsd = options.maxCostUsd;
    this.providers = options.providers;
    this.backoffScheduleSec =
      options.backoffScheduleSec && options.backoffScheduleSec.length > 0
        ? options.backoffScheduleSec
        : DEFAULT_BACKOFF_SECONDS;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? defaultSleep;
    this.startedAtMs = options.startedAtMs ?? this.now();
  }

  currentProvider(): ProviderSlot | undefined {
    return this.providers[this.providerIndex];
  }

  checkBudget(): BudgetCheckResult {
    const elapsedMs = this.now() - this.startedAtMs;
    if (elapsedMs >= this.maxElapsedMs) {
      return { allowed: false, reason: `Reached wall-clock cap (${this.maxElapsedMs}ms)` };
    }
    if (this.maxItems !== undefined && this.itemsProcessed >= this.maxItems) {
      return { allowed: false, reason: `Reached max items cap (${this.maxItems})` };
    }
    if (this.llmCalls >= this.maxLlmCalls) {
      return { allowed: false, reason: `Reached max LLM calls cap (${this.maxLlmCalls})` };
    }
    if (this.costUsd > this.maxCostUsd) {
      return {
        allowed: false,
        reason: `Exceeded max cost cap ($${this.costUsd.toFixed(4)} > $${this.maxCostUsd.toFixed(4)})`,
      };
    }
    return { allowed: true };
  }

  recordItemProcessed(): void {
    this.itemsProcessed += 1;
    this.lastActivityMs = this.now();
    this.consecutiveRateLimits = 0;
  }

  recordTransientError(): void {
    this.lastActivityMs = this.now();
  }

  recordLlmCall(costUsd = 0): void {
    this.llmCalls += 1;
    this.costUsd += Math.max(0, costUsd);
    this.lastActivityMs = this.now();
  }

  async waitCooldown(): Promise<number> {
    if (this.cooldownMs <= 0 || this.lastActivityMs === undefined) {
      return 0;
    }
    const elapsed = this.now() - this.lastActivityMs;
    const remaining = this.cooldownMs - elapsed;
    if (remaining <= 0) {
      return 0;
    }
    await this.sleep(remaining);
    return remaining;
  }

  async handleRateLimit(): Promise<FailoverResult> {
    this.rateLimitHits += 1;
    const scheduleIndex = Math.min(
      this.consecutiveRateLimits,
      this.backoffScheduleSec.length - 1,
    );
    this.consecutiveRateLimits += 1;
    const backoffMs = (this.backoffScheduleSec[scheduleIndex] ?? 30) * 1000;

    const previous = this.currentProvider()?.id;
    let switched = false;
    if (this.providers.length > 1) {
      this.providerIndex = (this.providerIndex + 1) % this.providers.length;
      this.failovers += 1;
      switched = true;
    }

    await this.sleep(backoffMs);
    return {
      backoffMs,
      fromProvider: previous,
      toProvider: this.currentProvider()?.id,
      switched,
    };
  }

  getStats(): RateLimiterStats {
    return {
      itemsProcessed: this.itemsProcessed,
      llmCalls: this.llmCalls,
      costUsd: this.costUsd,
      rateLimitHits: this.rateLimitHits,
      failovers: this.failovers,
      elapsedMs: Math.max(0, this.now() - this.startedAtMs),
    };
  }
}
