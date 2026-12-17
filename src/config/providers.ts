import type { VigilConfig } from "./schema.js";

export type ProviderVendor = "google" | "openrouter" | "groq" | "ollama";

export interface ProviderSlot {
  readonly id: string;
  readonly vendor: ProviderVendor;
  readonly model: string;
  readonly apiKeyEnv?: string;
  readonly baseUrl?: string;
  readonly triageOnly: boolean;
}

export const DEFAULT_PRIMARY_MODEL = "google:gemini-3.1-flash-lite";
export const DEFAULT_FALLBACK_MODEL = "openrouter:openrouter/free";
export const DEFAULT_GROQ_TRIAGE_MODEL = "groq:llama-3.3-70b-versatile";
export const DEFAULT_OLLAMA_MODEL = "ollama:qwen2.5-coder:7b";

const WINDOWS_SAFE_ENV_KEYS = [
  "SystemRoot",
  "USERPROFILE",
  "APPDATA",
  "LOCALAPPDATA",
  "ComSpec",
] as const;

const POSIX_SAFE_ENV_KEYS = ["PATH", "HOME", "TMPDIR", "TMP", "TEMP"] as const;

function readNonEmpty(env: Record<string, string | undefined>, key: string): string | undefined {
  const value = env[key]?.trim();
  return value && value.length > 0 ? value : undefined;
}

/**
 * Builds the ordered $0 free-tier LLM provider pool from environment variables.
 */
export function buildProviderPool(env: Record<string, string | undefined>): ProviderSlot[] {
  const pool: ProviderSlot[] = [];

  if (readNonEmpty(env, "GEMINI_API_KEY")) {
    pool.push({
      id: "google",
      vendor: "google",
      model: readNonEmpty(env, "OMEGA_PRIMARY_MODEL") ?? DEFAULT_PRIMARY_MODEL,
      apiKeyEnv: "GEMINI_API_KEY",
      triageOnly: false,
    });
  }

  if (readNonEmpty(env, "OPENROUTER_API_KEY")) {
    pool.push({
      id: "openrouter",
      vendor: "openrouter",
      model: readNonEmpty(env, "OMEGA_FALLBACK_MODEL") ?? DEFAULT_FALLBACK_MODEL,
      apiKeyEnv: "OPENROUTER_API_KEY",
      triageOnly: false,
    });
  }

  if (readNonEmpty(env, "GROQ_API_KEY")) {
    pool.push({
      id: "groq",
      vendor: "groq",
      model: readNonEmpty(env, "OMEGA_TRIAGE_MODEL") ?? DEFAULT_GROQ_TRIAGE_MODEL,
      apiKeyEnv: "GROQ_API_KEY",
      triageOnly: true,
    });
  }

  const ollamaUrl = readNonEmpty(env, "OLLAMA_BASE_URL");
  if (ollamaUrl) {
    pool.push({
      id: "ollama",
      vendor: "ollama",
      model: readNonEmpty(env, "OMEGA_OLLAMA_MODEL") ?? DEFAULT_OLLAMA_MODEL,
      baseUrl: ollamaUrl,
      triageOnly: false,
    });
  }

  return pool;
}

/**
 * Filters the provider pool for a specific agent role (Groq is restricted to triage only).
 */
export function selectProvidersForRole(
  pool: readonly ProviderSlot[],
  role: "triage" | "general",
): ProviderSlot[] {
  if (role === "triage") {
    return [...pool];
  }
  return pool.filter((slot) => !slot.triageOnly);
}

/**
 * Builds the minimal, secret-scrubbed environment object passed to sandboxed Tirion subagents.
 * Excludes SONARQUBE_TOKEN, GITHUB_TOKEN, webhook URLs, and triage-only keys.
 */
export function buildSandboxEnv(
  hostEnv: Record<string, string | undefined>,
  pool: readonly ProviderSlot[],
  config: Pick<VigilConfig, "tirionSettingsPath">,
): Record<string, string> {
  const safeEnv: Record<string, string> = {};
  const keysToForward = [...POSIX_SAFE_ENV_KEYS, ...WINDOWS_SAFE_ENV_KEYS];

  for (const key of keysToForward) {
    const value = readNonEmpty(hostEnv, key);
    if (value !== undefined) {
      safeEnv[key] = value;
    }
  }

  for (const slot of pool) {
    if (!slot.triageOnly && slot.apiKeyEnv) {
      const apiKey = readNonEmpty(hostEnv, slot.apiKeyEnv);
      if (apiKey !== undefined) {
        safeEnv[slot.apiKeyEnv] = apiKey;
      }
    }
    if (slot.baseUrl) {
      safeEnv.OLLAMA_BASE_URL = slot.baseUrl;
    }
  }

  if (config.tirionSettingsPath) {
    safeEnv.TIRION_SETTINGS_PATH = config.tirionSettingsPath;
  }

  return safeEnv;
}
