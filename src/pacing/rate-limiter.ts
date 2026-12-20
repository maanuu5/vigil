import type { ProviderSlot } from "../config/providers.js";

export type QuotaErrorKind = "none" | "rpm_limit" | "daily_quota" | "fatal_model";

export interface ProviderHealthStatus {
  readonly id: string;
  readonly vendor: string;
  readonly model: string;
  readonly exhausted: boolean;
  readonly exhaustedAt: string | null;
  readonly exhaustionReason: string | null;
  readonly consecutiveBackoffs: number;
  readonly totalQuotaWaitMs: number;
}

export interface RateLimiterOptions {
  readonly cooldownSec: number;
  readonly maxHours: number;
  readonly maxItems?: number;
  readonly maxLlmCalls: number;
  readonly maxCallsPerHour?: number;
  readonly minDelayMs?: number;
  readonly maxConsecutiveBackoffs?: number;
  readonly maxTotalQuotaWaitMs?: number;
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
  readonly providerExhausted: boolean;
  readonly allExhausted: boolean;
}

export interface RateLimiterStats {
  readonly itemsProcessed: number;
  readonly llmCalls: number;
  readonly costUsd: number;
  readonly rateLimitHits: number;
  readonly failovers: number;
  readonly elapsedMs: number;
}

interface MutableProviderState {
  readonly slot: ProviderSlot;
  consecutiveBackoffs: number;
  totalQuotaWaitMs: number;
  exhausted: boolean;
  exhaustedAt: string | null;
  exhaustionReason: string | null;
}

const DEFAULT_BACKOFF_SECONDS = [30, 60, 120] as const;
const ONE_HOUR_MS = 3_600_000;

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

export function isFatalModelError(error: unknown): boolean {
  const status =
    typeof error === "object" && error !== null && "status" in error
      ? (error as { status?: unknown }).status
      : undefined;
  if (status === 404 || status === 401 || status === 403) {
    return true;
  }
  const lower = extractErrorText(error).toLowerCase();
  return (
    lower.includes("404") ||
    lower.includes("not_found") ||
    lower.includes("no longer available") ||
    lower.includes("model not found") ||
    lower.includes("permission_denied")
  );
}

/**
 * Distinguishes daily free-tier quota exhaustion and permanent 404 model failures from transient RPM throttling.
 */
export function classifyQuotaError(error: unknown): QuotaErrorKind {
  if (error === undefined || error === null) {
    return "none";
  }
  if (isFatalModelError(error)) {
    return "fatal_model";
  }
  const lower = extractErrorText(error).toLowerCase();
  const isDaily =
    lower.includes("requests per day") ||
    lower.includes("generaterequestsperday") ||
    lower.includes("daily reset") ||
    lower.includes("daily quota") ||
    lower.includes("insufficient_quota") ||
    (lower.includes("free-tier") && lower.includes("day")) ||
    lower.includes("limit: 0");
  if (isDaily) {
    return "daily_quota";
  }
  return isRateLimitError(error) ? "rpm_limit" : "none";
}

/**
 * Enforces free-tier cooldown pacing, hourly call budgets, exponential backoff on 429 responses,
 * per-provider exhaustion caps, provider failover, and hard wall-clock/call/cost caps.
 */
export class RateLimiter {
  private readonly cooldownMs: number;
  private readonly minDelayMs: number;
  private readonly maxElapsedMs: number;
  private readonly maxItems?: number;
  private readonly maxLlmCalls: number;
  private readonly maxCallsPerHour?: number;
  private readonly maxConsecutiveBackoffs: number;
  private readonly maxTotalQuotaWaitMs: number;
  private readonly maxCostUsd: number;
  private readonly providerStates: MutableProviderState[];
  private readonly backoffScheduleSec: readonly number[];
  private readonly now: () => number;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly startedAtMs: number;
  private readonly callTimestampsMs: number[] = [];

  private providerIndex = 0;
  private triageProviderIndex = 0;
  private consecutiveRateLimits = 0;
  private lastActivityMs: number | undefined;
  private itemsProcessed = 0;
  private llmCalls = 0;
  private costUsd = 0;
  private rateLimitHits = 0;
  private failovers = 0;

  constructor(options: RateLimiterOptions) {
    this.cooldownMs = Math.max(0, options.cooldownSec * 1000);
    this.minDelayMs = Math.max(0, options.minDelayMs ?? 0);
    this.maxElapsedMs = options.maxHours * ONE_HOUR_MS;
    this.maxItems = options.maxItems;
    this.maxLlmCalls = options.maxLlmCalls;
    this.maxCallsPerHour = options.maxCallsPerHour;
    this.maxConsecutiveBackoffs = Math.max(1, options.maxConsecutiveBackoffs ?? 5);
    this.maxTotalQuotaWaitMs = Math.max(1_000, options.maxTotalQuotaWaitMs ?? 15 * 60_000);
    this.maxCostUsd = options.maxCostUsd;
    this.providerStates = options.providers.map((slot) => ({
      slot,
      consecutiveBackoffs: 0,
      totalQuotaWaitMs: 0,
      exhausted: false,
      exhaustedAt: null,
      exhaustionReason: null,
    }));
    this.backoffScheduleSec =
      options.backoffScheduleSec && options.backoffScheduleSec.length > 0
        ? options.backoffScheduleSec
        : DEFAULT_BACKOFF_SECONDS;
    this.now = options.now ?? Date.now;
    this.sleep = options.sleep ?? defaultSleep;
    this.startedAtMs = options.startedAtMs ?? this.now();
  }

  private matchesRole(slot: ProviderSlot, role?: "triage" | "general"): boolean {
    if (role === "general") {
      return !slot.triageOnly;
    }
    return true;
  }

  private findFirstHealthyIndex(
    startOffset: number,
    role?: "triage" | "general",
    triageOnlyFirst = false,
  ): number {
    const count = this.providerStates.length;
    for (let step = 0; step < count; step += 1) {
      const idx = (startOffset + step) % count;
      const state = this.providerStates[idx]!;
      if (
        !state.exhausted &&
        this.matchesRole(state.slot, role) &&
        (!triageOnlyFirst || state.slot.triageOnly)
      ) {
        return idx;
      }
    }
    return -1;
  }

  currentProvider(role?: "triage" | "general"): ProviderSlot | undefined {
    if (this.providerStates.length === 0) {
      return undefined;
    }
    if (role === "triage") {
      const triageIdx = this.findFirstHealthyIndex(this.triageProviderIndex, "triage", true);
      if (triageIdx >= 0) {
        return this.providerStates[triageIdx]?.slot;
      }
    }
    const idx = this.findFirstHealthyIndex(this.providerIndex, role);
    if (idx < 0) {
      return undefined;
    }
    if (role === undefined) {
      this.providerIndex = idx;
    }
    return this.providerStates[idx]?.slot;
  }

  allProvidersExhausted(role?: "triage" | "general"): boolean {
    const eligible = this.providerStates.filter((s) => this.matchesRole(s.slot, role));
    if (eligible.length === 0) {
      return false;
    }
    return eligible.every((s) => s.exhausted);
  }

  getProviderHealthSnapshot(): ProviderHealthStatus[] {
    return this.providerStates.map((s) => ({
      id: s.slot.id,
      vendor: s.slot.vendor,
      model: s.slot.model,
      exhausted: s.exhausted,
      exhaustedAt: s.exhaustedAt,
      exhaustionReason: s.exhaustionReason,
      consecutiveBackoffs: s.consecutiveBackoffs,
      totalQuotaWaitMs: s.totalQuotaWaitMs,
    }));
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

  recordItemProcessed(providerId?: string): void {
    this.itemsProcessed += 1;
    this.lastActivityMs = this.now();
    this.consecutiveRateLimits = 0;
    this.recordProviderSuccess(providerId);
  }

  recordProviderSuccess(providerId?: string): void {
    const idx = providerId
      ? this.providerStates.findIndex((s) => s.slot.id === providerId)
      : this.providerIndex;
    if (idx >= 0 && this.providerStates[idx]) {
      this.providerStates[idx]!.consecutiveBackoffs = 0;
    }
  }

  recordTransientError(): void {
    this.lastActivityMs = this.now();
  }

  recordLlmCall(costUsd = 0): void {
    const nowMs = this.now();
    this.llmCalls += 1;
    this.costUsd += Math.max(0, costUsd);
    this.lastActivityMs = nowMs;
    this.callTimestampsMs.push(nowMs);
    this.pruneOldCallTimestamps(nowMs);
  }

  private pruneOldCallTimestamps(nowMs: number): void {
    const cutoff = nowMs - ONE_HOUR_MS;
    while (this.callTimestampsMs.length > 0 && (this.callTimestampsMs[0] ?? 0) <= cutoff) {
      this.callTimestampsMs.shift();
    }
  }

  private computeHourlyWindowWaitMs(nowMs: number): number {
    if (!this.maxCallsPerHour || this.maxCallsPerHour <= 0) {
      return 0;
    }
    this.pruneOldCallTimestamps(nowMs);
    if (this.callTimestampsMs.length < this.maxCallsPerHour) {
      return 0;
    }
    const oldestInWindow = this.callTimestampsMs[0];
    if (oldestInWindow === undefined) {
      return 0;
    }
    return Math.max(0, oldestInWindow + ONE_HOUR_MS - nowMs);
  }

  async waitCooldown(): Promise<number> {
    const nowMs = this.now();
    const minIntervalMs = Math.max(this.cooldownMs, this.minDelayMs);
    const intervalWait =
      minIntervalMs > 0 && this.lastActivityMs !== undefined
        ? Math.max(0, minIntervalMs - (nowMs - this.lastActivityMs))
        : 0;
    const hourlyWait = this.computeHourlyWindowWaitMs(nowMs);
    const remainingBudgetMs = Math.max(0, this.maxElapsedMs - (nowMs - this.startedAtMs));
    const desiredWait = Math.min(remainingBudgetMs, Math.max(intervalWait, hourlyWait));
    if (desiredWait <= 0) {
      return 0;
    }
    await this.sleep(desiredWait);
    return desiredWait;
  }

  private resolveTargetStateIndex(targetProviderId?: string): number {
    if (this.providerStates.length === 0) {
      return -1;
    }
    if (targetProviderId) {
      const idx = this.providerStates.findIndex((s) => s.slot.id === targetProviderId);
      if (idx >= 0) {
        return idx;
      }
    }
    return this.providerIndex;
  }

  private evaluateExhaustion(
    state: MutableProviderState | undefined,
    error: unknown,
    proposedBackoffMs: number,
  ): boolean {
    if (!state) {
      return false;
    }
    const kind = classifyQuotaError(error);
    if (kind === "daily_quota" || kind === "fatal_model") {
      state.exhausted = true;
      state.exhaustedAt = new Date(this.now()).toISOString();
      state.exhaustionReason =
        kind === "fatal_model"
          ? "Provider model unavailable or unauthorized (404/401/403)"
          : "Daily free-tier quota exhausted";
      return true;
    }
    if (
      state.consecutiveBackoffs >= this.maxConsecutiveBackoffs ||
      state.totalQuotaWaitMs + proposedBackoffMs > this.maxTotalQuotaWaitMs
    ) {
      state.exhausted = true;
      state.exhaustedAt = new Date(this.now()).toISOString();
      state.exhaustionReason =
        state.consecutiveBackoffs >= this.maxConsecutiveBackoffs
          ? `Reached ${this.maxConsecutiveBackoffs} consecutive rate-limit backoffs`
          : `Reached ${Math.round(this.maxTotalQuotaWaitMs / 60_000)}m cumulative quota wait cap`;
      return true;
    }
    return false;
  }

  private advanceProviderOnLimit(targetIdx: number, isTriageOnly: boolean): boolean {
    const count = this.providerStates.length;
    if (count === 0) {
      return false;
    }
    const startOffset = ((targetIdx >= 0 ? targetIdx : this.providerIndex) + 1) % count;
    if (isTriageOnly) {
      const nextTriageIdx = this.findFirstHealthyIndex(startOffset, "triage", true);
      if (nextTriageIdx >= 0 && nextTriageIdx !== targetIdx) {
        this.triageProviderIndex = nextTriageIdx;
        this.failovers += 1;
        return true;
      }
      const fallbackIdx = this.findFirstHealthyIndex(this.providerIndex, "triage");
      if (fallbackIdx >= 0 && fallbackIdx !== targetIdx) {
        this.failovers += 1;
        return true;
      }
      return false;
    }
    const nextIdx = this.findFirstHealthyIndex(startOffset, "general");
    if (nextIdx >= 0 && nextIdx !== targetIdx) {
      this.providerIndex = nextIdx;
      this.failovers += 1;
      return true;
    }
    if (nextIdx >= 0 && count > 1) {
      this.providerIndex = (this.providerIndex + 1) % count;
    }
    return false;
  }

  async handleRateLimit(error?: unknown, targetProviderId?: string): Promise<FailoverResult> {
    this.rateLimitHits += 1;
    const targetIdx = this.resolveTargetStateIndex(targetProviderId);
    const activeState = targetIdx >= 0 ? this.providerStates[targetIdx] : undefined;
    const fromProvider = activeState?.slot.id;
    const isTriageOnly = Boolean(activeState?.slot.triageOnly);

    if (activeState) {
      activeState.consecutiveBackoffs += 1;
    }

    const scheduleIndex = Math.min(
      this.consecutiveRateLimits,
      this.backoffScheduleSec.length - 1,
    );
    const scheduledMs = (this.backoffScheduleSec[scheduleIndex] ?? 30) * 1000;
    const providerExhausted = this.evaluateExhaustion(activeState, error, scheduledMs);
    const switched = this.advanceProviderOnLimit(targetIdx, isTriageOnly);

    const allExhausted = this.allProvidersExhausted(isTriageOnly ? "triage" : "general");
    const skipWaitBecauseTerminalOrSwitched =
      error !== undefined && (allExhausted || (providerExhausted && switched));
    const remainingCapMs = activeState
      ? Math.max(0, this.maxTotalQuotaWaitMs - activeState.totalQuotaWaitMs)
      : scheduledMs;
    const backoffMs = skipWaitBecauseTerminalOrSwitched
      ? 0
      : Math.min(scheduledMs, remainingCapMs);

    if (error === undefined || backoffMs > 0) {
      this.consecutiveRateLimits += 1;
    }

    if (backoffMs > 0) {
      if (activeState) {
        activeState.totalQuotaWaitMs += backoffMs;
      }
      await this.sleep(backoffMs);
    }

    return {
      backoffMs,
      fromProvider,
      toProvider: this.currentProvider(isTriageOnly ? "triage" : "general")?.id,
      switched,
      providerExhausted,
      allExhausted,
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
