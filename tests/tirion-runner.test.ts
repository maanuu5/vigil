import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { buildProviderPool } from "../src/config/providers.js";
import {
  parseTirionResultJson,
  resolveTirionBin,
  runHeadlessTirion,
} from "../src/integrations/tirion.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-tirion-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("parseTirionResultJson", () => {
  it("parses real Tirion v0.5 result-json payload with session prefix lines", () => {
    const stdout = [
      "warning: deprecated notice",
      "tirion: session sess_abc123",
      JSON.stringify({
        schema_version: 1,
        session_id: "sess_abc123",
        outcome: { status: "completed" },
        exit_code: 0,
        final_text: "Added test for boundary case.",
        usage: {
          session: {
            input_tokens: 1500,
            output_tokens: 220,
            cached_input_tokens: 300,
            estimated_usd_micros: 0,
          },
        },
      }),
    ].join("\n");

    const parsed = parseTirionResultJson(stdout, 0);
    expect(parsed.ok).toBe(true);
    expect(parsed.outcome).toBe("completed");
    expect(parsed.sessionId).toBe("sess_abc123");
    expect(parsed.finalText).toBe("Added test for boundary case.");
    expect(parsed.tokensIn).toBe(1500);
    expect(parsed.tokensOut).toBe(220);
    expect(parsed.tokensTrimmed).toBe(300);
    expect(parsed.costUsd).toBe(0);
  });

  it("handles non-JSON stdout failures cleanly", () => {
    const parsed = parseTirionResultJson("fatal error starting runner", 1);
    expect(parsed.ok).toBe(false);
    expect(parsed.outcome).toBe("failed");
    expect(parsed.error).toContain("fatal error");
  });
});

describe("resolveTirionBin", () => {
  it("returns explicit override unchanged and checks LOCALAPPDATA on Windows", () => {
    expect(resolveTirionBin("/custom/tirion", {})).toBe("/custom/tirion");
    if (process.platform === "win32") {
      const fakeLocalAppData = createTempDir();
      const exeDir = path.join(fakeLocalAppData, "Programs", "tirion");
      fs.mkdirSync(exeDir, { recursive: true });
      const exePath = path.join(exeDir, "tirion.exe");
      fs.writeFileSync(exePath, "", "utf8");
      expect(resolveTirionBin("tirion", { LOCALAPPDATA: fakeLocalAppData })).toBe(exePath);
    }
  });
});

describe("runHeadlessTirion under Omega LocalSandbox", () => {
  it("isolates parent secrets (SONARQUBE_TOKEN, GITHUB_TOKEN) inside LocalSandbox", async () => {
    const worktree = createTempDir();
    const hostEnv: Record<string, string | undefined> = {
      ...process.env,
      GEMINI_API_KEY: "allowed-gemini-key",
      SONARQUBE_TOKEN: "top-secret-sonar",
      GITHUB_TOKEN: "top-secret-github",
      DISCORD_WEBHOOK_URL: "https://discord.com/secret-hook",
    };
    const pool = buildProviderPool(hostEnv);

    const script = [
      "const env = process.env;",
      "const payload = {",
      "  session_id: 'sess_sandbox_check',",
      "  outcome: { status: 'completed' },",
      "  exit_code: 0,",
      "  final_text: JSON.stringify({",
      "    hasGemini: Boolean(env.GEMINI_API_KEY),",
      "    hasSonar: 'SONARQUBE_TOKEN' in env,",
      "    hasGithub: 'GITHUB_TOKEN' in env,",
      "    hasDiscord: 'DISCORD_WEBHOOK_URL' in env,",
      "  }),",
      "  usage: { session: { input_tokens: 10, output_tokens: 5 } }",
      "};",
      "console.log(JSON.stringify(payload));",
    ].join(" ");

    const res = await runHeadlessTirion({
      worktreePath: worktree,
      taskPromptRelativePath: ".vigil-task.md",
      tirionBin: "tirion",
      timeoutSec: 15,
      providerPool: pool,
      hostEnv,
      commandOverride: process.execPath,
      argsOverride: ["-e", script],
    });

    expect(res.ok).toBe(true);
    expect(res.sessionId).toBe("sess_sandbox_check");
    const observed = JSON.parse(res.finalText) as {
      hasGemini: boolean;
      hasSonar: boolean;
      hasGithub: boolean;
      hasDiscord: boolean;
    };
    expect(observed.hasGemini).toBe(true);
    expect(observed.hasSonar).toBe(false);
    expect(observed.hasGithub).toBe(false);
    expect(observed.hasDiscord).toBe(false);
  });

  it("cancels and reports timeout when child exceeds timeoutSec", async () => {
    const worktree = createTempDir();
    const res = await runHeadlessTirion({
      worktreePath: worktree,
      taskPromptRelativePath: ".vigil-task.md",
      tirionBin: "tirion",
      timeoutSec: 1,
      providerPool: [],
      hostEnv: { ...process.env },
      commandOverride: process.execPath,
      argsOverride: ["-e", "setTimeout(() => {}, 5000);"],
    });

    expect(res.ok).toBe(false);
    expect(res.timedOut).toBe(true);
    expect(res.outcome).toBe("timed_out");
  });
});
