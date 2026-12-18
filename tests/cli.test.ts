import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { executeCli, loadDotEnvIfPresent, parseCliArgs } from "../src/cli.js";
import { VigilStateStore } from "../src/state/store.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-cli-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("Vigil CLI", () => {
  it("parses commands, flags, help/version, and rejects invalid arguments", () => {
    const parsed = parseCliArgs([
      "run",
      "--target",
      "./demo-target",
      "--fuzz",
      "--max-hours",
      "6.5",
      "--max-items",
      "10",
      "--cooldown-sec",
      "15",
    ]);
    expect(parsed.command).toBe("run");
    expect(parsed.overrides.targetRepo).toBe("./demo-target");
    expect(parsed.overrides.fuzz).toBe(true);
    expect(parsed.overrides.maxHours).toBe(6.5);
    expect(parsed.overrides.maxItems).toBe(10);
    expect(parsed.overrides.cooldownSec).toBe(15);

    expect(parseCliArgs(["--help"]).helpRequested).toBe(true);
    expect(parseCliArgs(["--version"]).versionRequested).toBe(true);
    expect(() => parseCliArgs(["bogus"])).toThrow("Unknown command");
    expect(() => parseCliArgs(["run", "--max-items", "1.5"])).toThrow("Expected integer");
    expect(() => parseCliArgs(["run", "--cooldown-sec", "abc"])).toThrow("Invalid numeric");
  });

  it("loads .env without clobbering pre-existing env keys", () => {
    const dir = createTempDir();
    fs.writeFileSync(
      path.join(dir, ".env"),
      '# comment\nGEMINI_API_KEY="from-file"\nEXISTING_KEY=ignored\n',
      "utf8",
    );
    const env: Record<string, string | undefined> = { EXISTING_KEY: "keep-me" };
    loadDotEnvIfPresent(dir, env);
    expect(env.GEMINI_API_KEY).toBe("from-file");
    expect(env.EXISTING_KEY).toBe("keep-me");
  });

  it("executes help, version, run, status, report, and open commands cleanly", async () => {
    const repo = createTempDir();
    const runsDir = path.join(repo, "runs");
    const lines: string[] = [];
    const errors: string[] = [];

    expect(await executeCli(["--help"], { stdout: (l) => lines.push(l) })).toBe(0);
    expect(lines.join("\n")).toContain("vigil run");

    lines.length = 0;
    expect(await executeCli(["--version"], { stdout: (l) => lines.push(l) })).toBe(0);
    expect(lines[0]).toBe("0.1.0");

    // status before any run exits non-zero
    expect(
      await executeCli(["status", "--target", repo], { stdout: (l) => lines.push(l) }),
    ).toBe(1);

    // run with injected workflow + health checks writes SQLite state + reports
    const exitRun = await executeCli(
      ["run", "--target", repo, "--runs-dir", runsDir, "--run-id", "cli-run-1"],
      {
        cwd: repo,
        env: {},
        stdout: (l) => lines.push(l),
        stderr: (l) => errors.push(l),
        verifyHealthFn: async () => ({ ok: false, version: "0.5", detail: "warn" }),
        runShiftFn: async (cfg, deps) => {
          deps.store.createRun({
            runId: "cli-run-1",
            targetRepo: cfg.targetRepo,
            baseBranch: "main",
            shiftBranch: "vigil/cli-run-1",
            configJson: JSON.stringify(cfg),
          });
          deps.store.updateRunStatus("cli-run-1", "completed");
          return {
            runId: "cli-run-1",
            shiftBranch: "vigil/cli-run-1",
            status: "completed",
            processedItems: 0,
          };
        },
      },
    );
    expect(exitRun).toBe(0);
    expect(errors).toEqual([]);
    expect(fs.existsSync(path.join(runsDir, "morning-edition.html"))).toBe(true);

    // status & report work on stored run
    lines.length = 0;
    expect(await executeCli(["status", "--target", repo], { stdout: (l) => lines.push(l) })).toBe(0);
    expect(lines.join("\n")).toContain("Run: cli-run-1 | Status: completed");

    const store = new VigilStateStore(path.join(repo, ".vigil", "vigil.sqlite"));
    expect(store.getLatestRun(repo)?.runId).toBe("cli-run-1");
    store.close();

    expect(
      await executeCli(["report", "--target", repo, "--runs-dir", runsDir], {
        stdout: (l) => lines.push(l),
      }),
    ).toBe(0);

    // open invokes opener and fails cleanly when missing
    let openedPath = "";
    expect(
      await executeCli(["open", "--file", path.join(runsDir, "morning-edition.html")], {
        openFileFn: async (p) => {
          openedPath = p;
        },
        stdout: (l) => lines.push(l),
      }),
    ).toBe(0);
    expect(openedPath).toContain("morning-edition.html");

    expect(
      await executeCli(["open", "--file", path.join(runsDir, "missing.html")], {
        stderr: (l) => errors.push(l),
      }),
    ).toBe(1);
  });
});
