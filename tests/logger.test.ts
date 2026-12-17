import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { NightShiftLogger, type ShiftLogEntry } from "../src/logging/logger.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-logger-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("NightShiftLogger", () => {
  it("writes aligned text log lines and structured jsonl entries", () => {
    const dir = createTempDir();
    const logger = new NightShiftLogger({ runsDir: dir });
    const ts = new Date("2026-12-17T03:12:44.000Z");

    const entry = logger.log({
      runId: "run-01",
      agent: "recovery",
      event: "worktree_pruned",
      itemId: "m-14",
      durationMs: 120,
      tokens: 450,
      commitSha: "abc1234",
      details: { skipped: 13 },
      message: "pruned orphaned worktree; skipping 13 completed items",
      timestamp: ts,
    });

    expect(entry.ts).toBe("2026-12-17T03:12:44.000Z");

    const logContent = fs.readFileSync(logger.logPath, "utf8");
    expect(logContent).toContain("[recovery]");
    expect(logContent).toContain("pruned orphaned worktree; skipping 13 completed items");

    const jsonlLines = fs.readFileSync(logger.jsonlPath, "utf8").trim().split("\n");
    expect(jsonlLines).toHaveLength(1);
    const parsed = JSON.parse(jsonlLines[0] ?? "{}") as ShiftLogEntry;
    expect(parsed.runId).toBe("run-01");
    expect(parsed.agent).toBe("recovery");
    expect(parsed.itemId).toBe("m-14");
    expect(parsed.commitSha).toBe("abc1234");
    expect(parsed.details).toEqual({ skipped: 13 });
  });
});
