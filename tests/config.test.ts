import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_FALLBACK_MODEL,
  DEFAULT_GROQ_TRIAGE_MODEL,
  DEFAULT_OLLAMA_MODEL,
  DEFAULT_PRIMARY_MODEL,
  buildProviderPool,
  buildSandboxEnv,
  extractModelName,
  selectProvidersForRole,
} from "../src/config/providers.js";
import { DEFAULT_TEST_GLOBS, loadVigilConfig } from "../src/config/schema.js";

describe("loadVigilConfig", () => {
  it("applies defaults and resolves relative paths against cwd and target", () => {
    const cwd = path.resolve("C:/workspace/vigil");
    const cfg = loadVigilConfig({}, { targetRepo: "./demo-target" }, cwd);

    expect(cfg.command).toBe("run");
    expect(cfg.targetRepo).toBe(path.resolve(cwd, "demo-target"));
    expect(cfg.stateDir).toBe(path.resolve(cwd, "demo-target", ".vigil"));
    expect(cfg.runsDir).toBe(path.resolve(cwd, "runs"));
    expect(cfg.maxHours).toBe(6.5);
    expect(cfg.maxLlmCalls).toBe(250);
    expect(cfg.maxCostUsd).toBe(0);
    expect(cfg.cooldownSec).toBe(20);
    expect(cfg.tirionTimeoutSec).toBe(180);
    expect(cfg.tirionBin).toBe("tirion");
    expect(cfg.fuzz).toBe(false);
    expect(cfg.testGlobs).toEqual([...DEFAULT_TEST_GLOBS]);
  });

  it("reads optional env variables and lets overrides win", () => {
    const cfg = loadVigilConfig(
      {
        VIGIL_TARGET: "/abs/repo",
        TIRION_BIN: "custom-tirion",
        TIRION_SETTINGS_PATH: "/cfg/tirion.json",
        SONARQUBE_ORG: "maanuu5",
        SONARQUBE_PROJECT_KEY: "maanuu5_vigil",
        SONARQUBE_TOKEN: "tok",
        DISCORD_WEBHOOK_URL: "https://discord.com/api/webhooks/1/abc",
        SLACK_WEBHOOK_URL: "https://hooks.slack.com/services/T/B/X",
      },
      {
        command: "resume",
        runId: "run-123",
        fuzz: true,
        maxItems: 10,
        tirionBin: "override-tirion",
      },
    );

    expect(cfg.command).toBe("resume");
    expect(cfg.runId).toBe("run-123");
    expect(cfg.fuzz).toBe(true);
    expect(cfg.maxItems).toBe(10);
    expect(cfg.tirionBin).toBe("override-tirion");
    expect(cfg.tirionSettingsPath).toBe("/cfg/tirion.json");
    expect(cfg.sonarOrg).toBe("maanuu5");
    expect(cfg.sonarProject).toBe("maanuu5_vigil");
    expect(cfg.sonarToken).toBe("tok");
    expect(cfg.discordWebhookUrl).toBe("https://discord.com/api/webhooks/1/abc");
    expect(cfg.slackWebhookUrl).toBe("https://hooks.slack.com/services/T/B/X");
  });

  it("prefers TARGET_SONAR_PROJECT_KEY over SONARQUBE_PROJECT_KEY and supports secondary fallback models", () => {
    const cfg = loadVigilConfig({
      SONARQUBE_ORG: "maanuu5",
      SONARQUBE_PROJECT_KEY: "maanuu5_vigil",
      TARGET_SONAR_PROJECT_KEY: "maanuu5_vigil-demo-target",
      SONAR_TOKEN: "sonar-alias-tok",
    });
    expect(cfg.sonarProject).toBe("maanuu5_vigil-demo-target");
    expect(cfg.sonarToken).toBe("sonar-alias-tok");

    const pool = buildProviderPool({
      GEMINI_API_KEY: "g-key",
      OMEGA_PRIMARY_MODEL: "google:gemini-3.1-flash-lite",
      OMEGA_SECONDARY_MODEL: "google:gemini-2.5-flash",
      OMEGA_FALLBACK_MODELS: "openrouter:meta-llama/llama-3.3-70b:free",
    });
    expect(pool.map((s) => s.model)).toEqual([
      "google:gemini-3.1-flash-lite",
      "google:gemini-2.5-flash",
    ]);
    expect(extractModelName("google:gemini-2.5-flash")).toBe("gemini-2.5-flash");
    expect(extractModelName("openrouter:meta-llama/llama-3.3-70b:free")).toBe(
      "meta-llama/llama-3.3-70b:free",
    );
  });

  it("rejects invalid webhook URLs or negative caps", () => {
    expect(() =>
      loadVigilConfig({ DISCORD_WEBHOOK_URL: "not-a-url" }),
    ).toThrow();
    expect(() => loadVigilConfig({}, { maxHours: -1 })).toThrow();
  });
});

describe("providers", () => {
  it("builds ordered provider pool and restricts groq to triage", () => {
    const pool = buildProviderPool({
      GEMINI_API_KEY: "g-key",
      OPENROUTER_API_KEY: "or-key",
      GROQ_API_KEY: "gq-key",
      OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    });

    expect(pool.map((p) => p.id)).toEqual(["google", "openrouter", "groq", "ollama"]);
    expect(pool[0]?.model).toBe(DEFAULT_PRIMARY_MODEL);
    expect(pool[1]?.model).toBe(DEFAULT_FALLBACK_MODEL);
    expect(pool[2]?.model).toBe(DEFAULT_GROQ_TRIAGE_MODEL);
    expect(pool[3]?.model).toBe(DEFAULT_OLLAMA_MODEL);

    expect(selectProvidersForRole(pool, "triage").map((p) => p.id)).toEqual([
      "google",
      "openrouter",
      "groq",
      "ollama",
    ]);
    expect(selectProvidersForRole(pool, "general").map((p) => p.id)).toEqual([
      "google",
      "openrouter",
      "ollama",
    ]);
  });

  it("builds sandbox env without leaking parent secrets or triage-only keys", () => {
    const hostEnv = {
      PATH: "/usr/bin",
      HOME: "/home/user",
      USERPROFILE: "C:\\Users\\user",
      GEMINI_API_KEY: "g-secret",
      GROQ_API_KEY: "groq-secret",
      SONARQUBE_TOKEN: "sonar-secret",
      GITHUB_TOKEN: "gh-secret",
      DISCORD_WEBHOOK_URL: "https://discord.com/secret",
    };

    const pool = buildProviderPool(hostEnv);
    const sandboxEnv = buildSandboxEnv(hostEnv, pool, {
      tirionSettingsPath: "/cfg/settings.json",
    });

    expect(sandboxEnv.PATH).toBe("/usr/bin");
    expect(sandboxEnv.USERPROFILE).toBe("C:\\Users\\user");
    expect(sandboxEnv.GEMINI_API_KEY).toBe("g-secret");
    expect(sandboxEnv.TIRION_SETTINGS_PATH).toBe("/cfg/settings.json");
    expect(sandboxEnv.GROQ_API_KEY).toBeUndefined();
    expect(sandboxEnv.SONARQUBE_TOKEN).toBeUndefined();
    expect(sandboxEnv.GITHUB_TOKEN).toBeUndefined();
    expect(sandboxEnv.DISCORD_WEBHOOK_URL).toBeUndefined();
  });

  it("blocks paid OpenRouter models and falls back strictly to free-tier routes", () => {
    const pool = buildProviderPool({
      OPENROUTER_API_KEY: "or-key",
      OMEGA_FALLBACK_MODEL: "openrouter:anthropic/claude-opus-5",
      OMEGA_FALLBACK_MODELS: "openrouter:openai/gpt-5,openrouter:z-ai/glm-5.3:free",
    });

    expect(pool.map((p) => p.model)).toEqual([
      DEFAULT_FALLBACK_MODEL,
      "openrouter:z-ai/glm-5.3:free",
    ]);
  });
});
