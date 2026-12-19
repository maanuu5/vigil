import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const IGNORED_PREFIXES = [
  "node_modules/",
  ".stryker-tmp/",
  "reports/",
  "coverage/",
  ".vigil/",
] as const;

const IGNORED_EXACT = new Set([".vigil-task.md", "node_modules"]);

export interface GitCommandResult {
  readonly stdout: string;
  readonly stderr: string;
}

export interface CommitCherryPickResult {
  readonly worktreeCommitSha: string;
  readonly shiftCommitSha: string;
}

/**
 * Executes git with an explicit argument array (no shell interpolation).
 */
export async function runGit(cwd: string, args: readonly string[]): Promise<GitCommandResult> {
  try {
    const result = await execFileAsync("git", [...args], {
      cwd,
      maxBuffer: 10 * 1024 * 1024,
    });
    return {
      stdout: result.stdout,
      stderr: result.stderr,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    throw new Error(`git ${args.join(" ")} failed in ${cwd}: ${msg}`, { cause: error });
  }
}

export function redactRepoPaths(text: string, repoPath: string): string {
  const normalizedRoot = path.resolve(repoPath);
  const variants = new Set([
    normalizedRoot,
    normalizedRoot.replaceAll("\\", "/"),
    normalizedRoot.replace(/^[a-zA-Z]:/, (d) => d.toLowerCase()),
    normalizedRoot.replace(/^[a-zA-Z]:/, (d) => d.toLowerCase()).replaceAll("\\", "/"),
    normalizedRoot.replace(/^[a-zA-Z]:/, (d) => d.toUpperCase()),
    normalizedRoot.replace(/^[a-zA-Z]:/, (d) => d.toUpperCase()).replaceAll("\\", "/"),
  ]);
  let cleaned = text;
  for (const variant of variants) {
    if (variant.length > 0) {
      cleaned = cleaned.replaceAll(variant, ".");
    }
  }
  return cleaned;
}

export async function getCurrentBranch(repoPath: string): Promise<string> {
  const { stdout } = await runGit(repoPath, ["rev-parse", "--abbrev-ref", "HEAD"]);
  return stdout.trim();
}

export async function branchExists(repoPath: string, branchName: string): Promise<boolean> {
  try {
    await runGit(repoPath, ["show-ref", "--verify", "--quiet", `refs/heads/${branchName}`]);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensures the nightly review branch exists, branching from baseBranch when absent.
 */
export async function ensureShiftBranch(
  repoPath: string,
  baseBranch: string,
  shiftBranch: string,
): Promise<string> {
  if (!(await branchExists(repoPath, shiftBranch))) {
    await runGit(repoPath, ["branch", shiftBranch, baseBranch]);
  }
  return shiftBranch;
}

function isNestedInside(childPath: string, parentPath: string): boolean {
  const rel = path.relative(path.resolve(parentPath), path.resolve(childPath));
  return rel.length > 0 && !rel.startsWith("..") && !path.isAbsolute(rel);
}

async function getSubdirPrefix(dirPath: string): Promise<string> {
  const { stdout } = await runGit(dirPath, ["rev-parse", "--show-prefix"]);
  return stdout.trim().replaceAll("\\", "/");
}

async function getTopLevelDir(dirPath: string): Promise<string> {
  const { stdout } = await runGit(dirPath, ["rev-parse", "--show-toplevel"]);
  return path.resolve(stdout.trim());
}

function linkNodeModules(targetRepo: string, worktreePath: string): void {
  const sourceModules = path.join(targetRepo, "node_modules");
  const targetModules = path.join(worktreePath, "node_modules");
  if (!fs.existsSync(sourceModules) || fs.existsSync(targetModules)) {
    return;
  }
  const linkSource = fs.realpathSync.native(sourceModules);
  const linkType = process.platform === "win32" ? "junction" : "dir";
  try {
    fs.symlinkSync(linkSource, targetModules, linkType);
  } catch (error) {
    if (isNestedInside(worktreePath, targetRepo)) {
      // Node and Vitest resolve parent targetRepo/node_modules automatically when nested.
      return;
    }
    throw new Error(`Failed to link node_modules into external worktree ${worktreePath}`, {
      cause: error,
    });
  }
}

function unlinkNodeModulesIfLinked(worktreePath: string): void {
  const targetModules = path.join(worktreePath, "node_modules");
  try {
    const stat = fs.lstatSync(targetModules);
    if (stat.isSymbolicLink()) {
      fs.unlinkSync(targetModules);
    }
  } catch {
    // Missing node_modules link requires no cleanup.
  }
}

/**
 * Creates a detached isolated git worktree at worktreePath and links node_modules.
 */
export async function createWorktree(
  targetRepo: string,
  worktreePath: string,
  ref: string,
): Promise<string> {
  if (fs.existsSync(worktreePath)) {
    await removeWorktree(targetRepo, worktreePath);
  }
  const subdirPrefix = await getSubdirPrefix(targetRepo);
  fs.mkdirSync(path.dirname(worktreePath), { recursive: true });
  await runGit(targetRepo, ["worktree", "add", "--detach", worktreePath, ref]);
  const effectiveTarget = subdirPrefix
    ? path.join(worktreePath, subdirPrefix.replace(/\/$/, ""))
    : worktreePath;
  linkNodeModules(targetRepo, effectiveTarget);
  return effectiveTarget;
}

export async function pruneWorktrees(targetRepo: string): Promise<void> {
  await runGit(targetRepo, ["worktree", "prune"]);
}

/**
 * Forcibly removes a git worktree and prunes stale worktree metadata.
 */
export async function removeWorktree(
  targetRepo: string,
  worktreePath: string,
): Promise<void> {
  unlinkNodeModulesIfLinked(worktreePath);
  let wtRoot = worktreePath;
  if (fs.existsSync(worktreePath)) {
    try {
      const detectedTop = await getTopLevelDir(worktreePath);
      const repoTop = await getTopLevelDir(targetRepo);
      if (detectedTop !== repoTop) {
        wtRoot = detectedTop;
      }
    } catch (error) {
      void error;
    }
  }
  unlinkNodeModulesIfLinked(wtRoot);
  try {
    await runGit(targetRepo, ["worktree", "remove", "--force", wtRoot]);
  } catch (error) {
    void error;
    if (fs.existsSync(wtRoot)) {
      fs.rmSync(wtRoot, { recursive: true, force: true });
    }
  }
  await pruneWorktrees(targetRepo);
}

function normalizeGitPath(rawPath: string): string {
  const trimmed = rawPath.trim().replace(/^"(.*)"$/, "$1");
  return trimmed.replaceAll("\\", "/");
}

function isIgnoredArtifact(relPath: string): boolean {
  if (IGNORED_EXACT.has(relPath) || relPath.endsWith(".tsbuildinfo")) {
    return true;
  }
  return IGNORED_PREFIXES.some((prefix) => relPath.startsWith(prefix));
}

function extractPorcelainPath(line: string): string | undefined {
  if (line.length < 4) {
    return undefined;
  }
  const body = line.slice(3);
  const arrowIndex = body.indexOf(" -> ");
  const target = arrowIndex >= 0 ? body.slice(arrowIndex + 4) : body;
  return normalizeGitPath(target);
}

/**
 * Lists all modified, added, or untracked files in a worktree excluding ephemeral tool artifacts.
 */
export async function getChangedFiles(worktreePath: string): Promise<string[]> {
  const prefix = await getSubdirPrefix(worktreePath);
  const { stdout } = await runGit(worktreePath, ["status", "--porcelain", "-uall"]);
  const changed = new Set<string>();
  for (const rawLine of stdout.split(/\r?\n/)) {
    const rawRel = extractPorcelainPath(rawLine);
    if (!rawRel) {
      continue;
    }
    const relPath = prefix && rawRel.startsWith(prefix) ? rawRel.slice(prefix.length) : rawRel;
    if (!isIgnoredArtifact(relPath)) {
      changed.add(relPath);
    }
  }
  return [...changed].sort((a, b) => a.localeCompare(b));
}

/**
 * Commits specific test files in the isolated worktree and cherry-picks onto shiftBranch
 * via a temporary merge worktree so the primary checkout branch is never altered.
 */
export async function commitAndCherryPick(
  targetRepo: string,
  worktreePath: string,
  shiftBranch: string,
  filesToStage: readonly string[],
  commitMessage: string,
): Promise<CommitCherryPickResult> {
  if (filesToStage.length === 0) {
    throw new Error("Cannot commit empty file list");
  }

  await runGit(worktreePath, ["add", "--", ...filesToStage]);
  await runGit(worktreePath, ["commit", "-m", commitMessage]);
  const { stdout: wtShaRaw } = await runGit(worktreePath, ["rev-parse", "HEAD"]);
  const worktreeCommitSha = wtShaRaw.trim();

  const currentBranch = await getCurrentBranch(targetRepo);
  if (currentBranch === shiftBranch) {
    await runGit(targetRepo, ["cherry-pick", worktreeCommitSha]);
    const { stdout: shiftShaRaw } = await runGit(targetRepo, ["rev-parse", "HEAD"]);
    return { worktreeCommitSha, shiftCommitSha: shiftShaRaw.trim() };
  }

  const wtRoot = await getTopLevelDir(worktreePath).catch(() => worktreePath);
  const mergeWorktree = path.join(
    path.dirname(wtRoot),
    `.shift-merge-${Date.now()}`,
  );
  try {
    fs.mkdirSync(path.dirname(mergeWorktree), { recursive: true });
    await runGit(targetRepo, ["worktree", "add", mergeWorktree, shiftBranch]);
    await runGit(mergeWorktree, ["cherry-pick", worktreeCommitSha]);
    const { stdout: shiftShaRaw } = await runGit(mergeWorktree, ["rev-parse", "HEAD"]);
    return { worktreeCommitSha, shiftCommitSha: shiftShaRaw.trim() };
  } finally {
    await removeWorktree(targetRepo, mergeWorktree);
  }
}

export async function getCommitDiff(
  repoPath: string,
  commitSha: string,
  maxChars = 4000,
): Promise<string> {
  const { stdout } = await runGit(repoPath, [
    "show",
    "--no-color",
    "--unified=3",
    "--format=",
    commitSha,
  ]);
  const trimmed = stdout.trim();
  if (trimmed.length <= maxChars) {
    return trimmed;
  }
  return `${trimmed.slice(0, maxChars)}\n... (truncated)`;
}

export async function findCommitByMarker(
  repoPath: string,
  branchName: string,
  marker: string,
): Promise<string | undefined> {
  const { stdout } = await runGit(repoPath, [
    "log",
    branchName,
    "--grep",
    marker,
    "--fixed-strings",
    "--format=%H",
    "-n",
    "1",
  ]);
  const sha = stdout.trim();
  return sha.length > 0 ? sha : undefined;
}
