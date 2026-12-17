import path from "node:path";
import { z } from "zod";

export const VigilCommandSchema = z.enum([
  "run",
  "resume",
  "status",
  "report",
  "open",
  "demo-crash",
]);

export type VigilCommand = z.infer<typeof VigilCommandSchema>;

export const DEFAULT_TEST_GLOBS = [
  "**/*.test.ts",
  "**/*.spec.ts",
  "tests/**",
  "__tests__/**",
] as const;

export const VigilConfigSchema = z.object({
  command: VigilCommandSchema.default("run"),
  targetRepo: z.string().trim().min(1),
  runId: z.string().trim().min(1).optional(),
  fuzz: z.boolean().default(false),
  maxHours: z.number().positive().max(24).default(6.5),
  maxItems: z.number().int().positive().optional(),
  maxLlmCalls: z.number().int().positive().default(250),
  maxCostUsd: z.number().nonnegative().default(0),
  cooldownSec: z.number().nonnegative().default(20),
  tirionTimeoutSec: z.number().int().positive().default(180),
  tirionBin: z.string().trim().min(1).default("tirion"),
  tirionSettingsPath: z.string().trim().min(1).optional(),
  mockTirion: z.boolean().default(false),
  stateDir: z.string().trim().min(1).default(".vigil"),
  runsDir: z.string().trim().min(1).default("runs"),
  testGlobs: z.array(z.string().trim().min(1)).min(1).default([...DEFAULT_TEST_GLOBS]),
  sonarOrg: z.string().trim().min(1).optional(),
  sonarProject: z.string().trim().min(1).optional(),
  sonarToken: z.string().trim().min(1).optional(),
  discordWebhookUrl: z.url().optional(),
  slackWebhookUrl: z.url().optional(),
});

export type VigilConfig = z.infer<typeof VigilConfigSchema>;

export interface ConfigOverrides {
  readonly command?: VigilCommand;
  readonly targetRepo?: string;
  readonly runId?: string;
  readonly fuzz?: boolean;
  readonly maxHours?: number;
  readonly maxItems?: number;
  readonly maxLlmCalls?: number;
  readonly maxCostUsd?: number;
  readonly cooldownSec?: number;
  readonly tirionTimeoutSec?: number;
  readonly tirionBin?: string;
  readonly tirionSettingsPath?: string;
  readonly mockTirion?: boolean;
  readonly stateDir?: string;
  readonly runsDir?: string;
  readonly testGlobs?: string[];
  readonly sonarOrg?: string;
  readonly sonarProject?: string;
  readonly sonarToken?: string;
  readonly discordWebhookUrl?: string;
  readonly slackWebhookUrl?: string;
}

function nonEmptyEnv(env: Record<string, string | undefined>, key: string): string | undefined {
  const value = env[key]?.trim();
  return value && value.length > 0 ? value : undefined;
}

function resolveDir(baseDir: string, maybeRelative: string | undefined, fallback: string): string {
  const raw = maybeRelative ?? fallback;
  return path.isAbsolute(raw) ? raw : path.resolve(baseDir, raw);
}

/**
 * Loads and validates Vigil runtime configuration from environment variables and explicit CLI overrides.
 */
export function loadVigilConfig(
  env: Record<string, string | undefined>,
  overrides: ConfigOverrides = {},
  cwd: string = process.cwd(),
): VigilConfig {
  const targetRaw = overrides.targetRepo ?? nonEmptyEnv(env, "VIGIL_TARGET") ?? cwd;
  const targetRepo = path.resolve(cwd, targetRaw);

  const candidate = {
    command: overrides.command ?? "run",
    targetRepo,
    runId: overrides.runId,
    fuzz: overrides.fuzz ?? false,
    maxHours: overrides.maxHours ?? 6.5,
    maxItems: overrides.maxItems,
    maxLlmCalls: overrides.maxLlmCalls ?? 250,
    maxCostUsd: overrides.maxCostUsd ?? 0,
    cooldownSec: overrides.cooldownSec ?? 20,
    tirionTimeoutSec: overrides.tirionTimeoutSec ?? 180,
    tirionBin: overrides.tirionBin ?? nonEmptyEnv(env, "TIRION_BIN") ?? "tirion",
    tirionSettingsPath:
      overrides.tirionSettingsPath ?? nonEmptyEnv(env, "TIRION_SETTINGS_PATH"),
    mockTirion: overrides.mockTirion ?? false,
    stateDir: resolveDir(targetRepo, overrides.stateDir, ".vigil"),
    runsDir: resolveDir(cwd, overrides.runsDir, "runs"),
    testGlobs: overrides.testGlobs ?? [...DEFAULT_TEST_GLOBS],
    sonarOrg: overrides.sonarOrg ?? nonEmptyEnv(env, "SONARQUBE_ORG"),
    sonarProject: overrides.sonarProject ?? nonEmptyEnv(env, "SONARQUBE_PROJECT_KEY"),
    sonarToken: overrides.sonarToken ?? nonEmptyEnv(env, "SONARQUBE_TOKEN"),
    discordWebhookUrl:
      overrides.discordWebhookUrl ?? nonEmptyEnv(env, "DISCORD_WEBHOOK_URL"),
    slackWebhookUrl:
      overrides.slackWebhookUrl ?? nonEmptyEnv(env, "SLACK_WEBHOOK_URL"),
  };

  return VigilConfigSchema.parse(candidate);
}
