import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  commitAndCherryPick,
  createWorktree,
  ensureShiftBranch,
  findCommitByMarker,
  getChangedFiles,
  getCommitDiff,
  getCurrentBranch,
  pruneWorktrees,
  removeWorktree,
  runGit,
} from "../src/workspace/git.js";

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initSampleRepo(): Promise<string> {
  const repo = createTempDir("vigil-git-repo-");
  await runGit(repo, ["init", "-b", "main"]);
  await runGit(repo, ["config", "user.name", "Vigil Test"]);
  await runGit(repo, ["config", "user.email", "vigil@example.com"]);
  fs.mkdirSync(path.join(repo, "src"), { recursive: true });
  fs.mkdirSync(path.join(repo, "tests"), { recursive: true });
  fs.mkdirSync(path.join(repo, "node_modules", "fake-pkg"), { recursive: true });
  fs.writeFileSync(path.join(repo, ".gitignore"), "node_modules/\nreports/\n", "utf8");
  fs.writeFileSync(path.join(repo, "src", "math.ts"), "export const add = (a: number, b: number) => a + b;\n", "utf8");
  fs.writeFileSync(path.join(repo, "tests", "math.test.ts"), "// initial test\n", "utf8");
  await runGit(repo, ["add", "-A"]);
  await runGit(repo, ["commit", "-m", "Initial commit"]);
  return repo;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("git worktree manager", () => {
  it("creates shift branch, isolates worktree changes, ignores artifacts, and cherry-picks cleanly", async () => {
    const repo = await initSampleRepo();
    expect(await getCurrentBranch(repo)).toBe("main");

    await ensureShiftBranch(repo, "main", "vigil/run-01");
    const wtPath = path.join(repo, ".vigil", "worktrees", "m-1");
    await createWorktree(repo, wtPath, "main");

    fs.writeFileSync(path.join(wtPath, ".vigil-task.md"), "# prompt", "utf8");
    fs.mkdirSync(path.join(wtPath, "reports"), { recursive: true });
    fs.writeFileSync(path.join(wtPath, "reports", "mutation.json"), "{}", "utf8");
    fs.writeFileSync(path.join(wtPath, "tests", "math.test.ts"), "// updated test\n", "utf8");
    fs.writeFileSync(path.join(wtPath, "tests", "extra.test.ts"), "// new test\n", "utf8");

    const changed = await getChangedFiles(wtPath);
    expect(changed).toEqual(["tests/extra.test.ts", "tests/math.test.ts"]);

    const { shiftCommitSha } = await commitAndCherryPick(
      repo,
      wtPath,
      "vigil/run-01",
      changed,
      "Cover boundary case [vigil:m-1]",
    );
    expect(shiftCommitSha.length).toBeGreaterThanOrEqual(7);

    // Primary branch remains untouched on main.
    expect(await getCurrentBranch(repo)).toBe("main");
    expect(fs.readFileSync(path.join(repo, "tests", "math.test.ts"), "utf8")).toBe(
      "// initial test\n",
    );

    // Shift branch has the cherry-picked commit and diff.
    const foundSha = await findCommitByMarker(repo, "vigil/run-01", "[vigil:m-1]");
    expect(foundSha).toBe(shiftCommitSha);
    const diff = await getCommitDiff(repo, shiftCommitSha);
    expect(diff).toContain("tests/extra.test.ts");

    await removeWorktree(repo, wtPath);
    await pruneWorktrees(repo);
    expect(fs.existsSync(wtPath)).toBe(false);
    expect(fs.existsSync(path.join(repo, "node_modules", "fake-pkg"))).toBe(true);
  }, 15_000);
});
