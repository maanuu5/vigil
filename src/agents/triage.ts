import { createProviderFromModel, type ModelProvider } from "@future-agi/omega-core";
import { agent, createOmega } from "@future-agi/omega-sdk";
import { z } from "zod";
import type { ProviderSlot } from "../config/providers.js";
import type { NightShiftLogger } from "../logging/logger.js";
import {
  isFatalModelError,
  isRateLimitError,
  type RateLimiter,
} from "../pacing/rate-limiter.js";
import type { VigilStateStore, WorkItemRecord } from "../state/store.js";

export const TriageVerdictSchema = z.object({
  verdict: z.enum(["actionable", "equivalent", "suspected_bug"]),
  confidence: z.number().min(0).max(1),
  rationale: z.string().min(1),
  testHint: z.string(),
});

export type TriageVerdict = z.infer<typeof TriageVerdictSchema>;

export interface TriageResult {
  readonly decision: TriageVerdict;
  readonly providerId: string;
  readonly model: string;
  readonly tokensUsed: number;
}

export interface TriageDependencies {
  readonly store: VigilStateStore;
  readonly logger: NightShiftLogger;
  readonly rateLimiter: RateLimiter;
  readonly triageProviders: readonly ProviderSlot[];
  readonly buildProvider?: (modelSpec: string) => ModelProvider;
}

const TRIAGE_INSTRUCTIONS = [
  "You are Vigil's Triage Agent.",
  "Classify surviving StrykerJS mutants or fast-check property fuzz crashes.",
  "Return 'equivalent' only for unobservable noise (log messages, dead branches, semantically identical mutations).",
  "Return 'suspected_bug' if a mutation or fuzz crash reveals genuinely broken production contract logic that tests alone cannot fix without editing src/.",
  "Return 'actionable' when a targeted unit or regression test in tests/ can catch the mutation or enforce the contract.",
  "Always provide a concise rationale and a concrete testHint for the test author.",
].join(" ");

export function buildTriagePrompt(item: WorkItemRecord, sourceSnippet: string): string {
  if (item.kind === "fuzz_crash") {
    return [
      `Item ID: ${item.itemId} (Property Fuzz Crash)`,
      `File: ${item.filePath} (lines ${item.startLine}-${item.endLine})`,
      `Function: ${item.mutatorName}`,
      `Shrunk Input: ${item.originalCode}`,
      `Error Summary: ${item.replacementCode}`,
      `Source Context:\n\`\`\`ts\n${sourceSnippet}\n\`\`\``,
      "Classify whether this crash needs a regression test ('actionable'), is a production bug ('suspected_bug'), or invalid harness call ('equivalent').",
    ].join("\n\n");
  }

  return [
    `Item ID: ${item.itemId} (Surviving Mutant)`,
    `File: ${item.filePath} (lines ${item.startLine}-${item.endLine})`,
    `Mutator: ${item.mutatorName}`,
    `Original: ${item.originalCode}`,
    `Mutated: ${item.replacementCode}`,
    `Source Context:\n\`\`\`ts\n${sourceSnippet}\n\`\`\``,
    "Classify whether this surviving mutant is 'actionable', 'equivalent', or 'suspected_bug'.",
  ].join("\n\n");
}

function extractUsageTokens(usage: unknown): number {
  if (typeof usage !== "object" || usage === null) {
    return 0;
  }
  const rec = usage as {
    inputTokens?: unknown;
    outputTokens?: unknown;
    totalTokens?: unknown;
  };
  if (typeof rec.totalTokens === "number") {
    return rec.totalTokens;
  }
  const input = typeof rec.inputTokens === "number" ? rec.inputTokens : 0;
  const output = typeof rec.outputTokens === "number" ? rec.outputTokens : 0;
  return input + output;
}

async function runSingleTriageAttempt(
  prompt: string,
  provider: ModelProvider,
): Promise<{ readonly decision: TriageVerdict; readonly tokensUsed: number }> {
  const triageAgent = agent({
    id: "vigil-triage",
    name: "Vigil Triage",
    instructions: TRIAGE_INSTRUCTIONS,
    model: provider.id,
    output: TriageVerdictSchema,
  });

  const app = createOmega({
    providers: [provider],
    agents: [triageAgent],
    defaultAgent: "vigil-triage",
  });

  const result = await app.runJson<TriageVerdict>(prompt, {
    output: TriageVerdictSchema,
    maxRepairs: 1,
  });

  return {
    decision: result.value,
    tokensUsed: extractUsageTokens(result.usage),
  };
}

/**
 * Classifies a queued work item via Omega's runJson with rate-limit failover,
 * updating SQLite status immediately when equivalent or suspected_bug.
 */
export async function triageWorkItem(
  runId: string,
  item: WorkItemRecord,
  sourceSnippet: string,
  deps: TriageDependencies,
): Promise<TriageResult> {
  if (deps.triageProviders.length === 0) {
    throw new Error("No LLM providers configured for Triage Agent");
  }

  deps.store.updateWorkItem(runId, item.itemId, { status: "triaging" });
  const prompt = buildTriagePrompt(item, sourceSnippet);
  const providerFactory = deps.buildProvider ?? ((spec: string) => createProviderFromModel(spec));
  const maxTries = Math.max(1, deps.triageProviders.length * 2);

  let lastError: unknown;
  for (let attempt = 0; attempt < maxTries; attempt += 1) {
    const slot = deps.rateLimiter.currentProvider("triage");
    if (!slot) {
      break;
    }
    const provider = providerFactory(slot.model);

    try {
      deps.rateLimiter.recordLlmCall(0);
      const { decision, tokensUsed } = await runSingleTriageAttempt(prompt, provider);
      deps.rateLimiter.recordProviderSuccess(slot.id);

      if (decision.verdict === "equivalent") {
        deps.store.updateWorkItem(runId, item.itemId, {
          status: "equivalent",
          triageRationale: decision.rationale,
        });
      } else if (decision.verdict === "suspected_bug") {
        deps.store.updateWorkItem(runId, item.itemId, {
          status: "bug_suspected",
          triageRationale: decision.rationale,
          escalationReason: `Triage flagged suspected production bug: ${decision.rationale}`,
        });
      } else {
        deps.store.updateWorkItem(runId, item.itemId, {
          triageRationale: decision.rationale,
        });
      }

      deps.logger.log({
        runId,
        agent: "triage",
        event: `triage_${decision.verdict}`,
        itemId: item.itemId,
        tokens: tokensUsed,
        message: `${item.itemId} -> ${decision.verdict} (${Math.round(decision.confidence * 100)}%): ${decision.rationale}`,
      });

      return {
        decision,
        providerId: slot.id,
        model: slot.model,
        tokensUsed,
      };
    } catch (error) {
      lastError = error;
      if (!isRateLimitError(error) && !isFatalModelError(error)) {
        throw error;
      }
      const failover = await deps.rateLimiter.handleRateLimit(error, slot.id);
      deps.logger.log({
        runId,
        agent: "provider",
        event: failover.switched ? "rate_limit_failover" : "rate_limit_wait",
        itemId: item.itemId,
        message: failover.switched
          ? `switched ${failover.fromProvider ?? "unknown"} -> ${failover.toProvider ?? "unknown"} (reason: ${isFatalModelError(error) ? "model unavailable" : "429 quota"}, backoff ${failover.backoffMs}ms)`
          : `rate-limit backoff ${failover.backoffMs}ms on ${failover.fromProvider ?? "unknown"} (${failover.providerExhausted ? "provider exhausted" : "no alternate provider configured"})`,
      });
      if (failover.allExhausted) {
        break;
      }
    }
  }

  throw new Error(
    `Triage exhausted provider retries for ${item.itemId}: ${lastError instanceof Error ? lastError.message : String(lastError)}`,
    { cause: lastError },
  );
}
