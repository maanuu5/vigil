import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { z } from "zod";

const execFileAsync = promisify(execFile);

const LocationPosSchema = z.object({
  line: z.number().int().nonnegative(),
  column: z.number().int().nonnegative(),
});

const RawMutantSchema = z.object({
  id: z.union([z.string(), z.number()]).transform((v) => String(v)),
  mutatorName: z.string(),
  replacement: z.string(),
  status: z.string(),
  location: z.object({
    start: LocationPosSchema,
    end: LocationPosSchema,
  }),
});

const RawFileSchema = z.object({
  source: z.string().optional(),
  mutants: z.array(RawMutantSchema),
});

const MutationReportSchema = z.object({
  schemaVersion: z.string().optional(),
  files: z.record(z.string(), RawFileSchema),
});

export interface ParsedMutant {
  readonly mutantId: string;
  readonly filePath: string;
  readonly mutatorName: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly startCol: number;
  readonly endCol: number;
  readonly originalCode: string;
  readonly replacementCode: string;
  readonly status: string;
}

export interface ParsedMutationReport {
  readonly totalMutants: number;
  readonly killed: number;
  readonly survived: number;
  readonly noCoverage: number;
  readonly timeout: number;
  readonly ignoredOrCompileError: number;
  readonly mutationScore: number;
  readonly mutants: ParsedMutant[];
}

export interface StrykerCommandRunner {
  run(repoPath: string, args: readonly string[]): Promise<{ stdout: string; stderr: string }>;
}

const MUTATOR_SEVERITY_WEIGHT: Record<string, number> = {
  ConditionalExpression: 35,
  EqualityOperator: 30,
  LogicalOperator: 30,
  ArithmeticOperator: 20,
  UnaryOperator: 20,
  BooleanLiteral: 15,
  BlockStatement: 10,
};

/**
 * Resolves the local @stryker-mutator/core CLI entrypoint so execFile can run it
 * via Node without shell=true (safe on Windows and POSIX).
 */
export function resolveStrykerBin(repoPath: string): string {
  let cursor = path.resolve(repoPath);
  for (;;) {
    const pkgJsonPath = path.join(
      cursor,
      "node_modules",
      "@stryker-mutator",
      "core",
      "package.json",
    );
    if (fs.existsSync(pkgJsonPath)) {
      const raw = JSON.parse(fs.readFileSync(pkgJsonPath, "utf8")) as {
        bin?: string | Record<string, string>;
      };
      const binRel =
        typeof raw.bin === "string"
          ? raw.bin
          : (raw.bin?.stryker ?? "bin/stryker.js");
      return path.resolve(path.dirname(pkgJsonPath), binRel);
    }
    const parent = path.dirname(cursor);
    if (parent === cursor) {
      break;
    }
    cursor = parent;
  }
  throw new Error(`Stryker CLI not installed in ${repoPath}`);
}

export const defaultStrykerRunner: StrykerCommandRunner = {
  async run(repoPath: string, args: readonly string[]) {
    const strykerBin = resolveStrykerBin(repoPath);
    const result = await execFileAsync(process.execPath, [strykerBin, ...args], {
      cwd: repoPath,
      maxBuffer: 20 * 1024 * 1024,
    });
    return {
      stdout: result.stdout,
      stderr: result.stderr,
    };
  },
};

function sliceOriginalCode(
  source: string | undefined,
  startLine: number,
  endLine: number,
  startCol: number,
  endCol: number,
): string {
  if (!source) {
    return "";
  }
  const lines = source.split(/\r?\n/);
  const startIdx = Math.max(0, startLine - 1);
  const endIdx = Math.min(lines.length - 1, endLine - 1);
  if (startIdx > endIdx) {
    return "";
  }
  if (startIdx === endIdx) {
    const line = lines[startIdx] ?? "";
    const colStart = Math.max(0, startCol - 1);
    const colEnd = Math.max(colStart, endCol - 1);
    return line.slice(colStart, colEnd) || line.trim();
  }
  return lines.slice(startIdx, endIdx + 1).join("\n");
}

function normalizeFilePath(filePath: string): string {
  return filePath.replaceAll("\\", "/");
}

function tallyMutantStatus(
  counts: {
    killed: number;
    survived: number;
    noCoverage: number;
    timeout: number;
    ignoredOrCompileError: number;
  },
  status: string,
): void {
  switch (status) {
    case "Killed":
      counts.killed += 1;
      break;
    case "Survived":
      counts.survived += 1;
      break;
    case "NoCoverage":
      counts.noCoverage += 1;
      break;
    case "Timeout":
      counts.timeout += 1;
      break;
    default:
      counts.ignoredOrCompileError += 1;
      break;
  }
}

/**
 * Parses StrykerJS reports/mutation/mutation.json into typed metrics and mutants.
 */
export function parseMutationReport(jsonText: string): ParsedMutationReport {
  const parsed = MutationReportSchema.parse(JSON.parse(jsonText) as unknown);
  const mutants: ParsedMutant[] = [];
  const counts = {
    killed: 0,
    survived: 0,
    noCoverage: 0,
    timeout: 0,
    ignoredOrCompileError: 0,
  };

  for (const [rawFilePath, fileEntry] of Object.entries(parsed.files)) {
    const filePath = normalizeFilePath(rawFilePath);
    for (const raw of fileEntry.mutants) {
      tallyMutantStatus(counts, raw.status);
      mutants.push({
        mutantId: raw.id,
        filePath,
        mutatorName: raw.mutatorName,
        startLine: raw.location.start.line,
        endLine: raw.location.end.line,
        startCol: raw.location.start.column,
        endCol: raw.location.end.column,
        originalCode: sliceOriginalCode(
          fileEntry.source,
          raw.location.start.line,
          raw.location.end.line,
          raw.location.start.column,
          raw.location.end.column,
        ),
        replacementCode: raw.replacement,
        status: raw.status,
      });
    }
  }

  const detected = counts.killed + counts.timeout;
  const undetected = counts.survived + counts.noCoverage;
  const detectedTotal = detected + undetected;
  const mutationScore =
    detectedTotal > 0
      ? Number(((detected / detectedTotal) * 100).toFixed(2))
      : 100;

  return {
    totalMutants: mutants.length,
    killed: counts.killed,
    survived: counts.survived,
    noCoverage: counts.noCoverage,
    timeout: counts.timeout,
    ignoredOrCompileError: counts.ignoredOrCompileError,
    mutationScore,
    mutants,
  };
}

/**
 * Returns surviving/uncovered mutants sorted with Survived before NoCoverage and
 * high-impact logic operators prioritized.
 */
export function filterSurvivingMutants(
  report: ParsedMutationReport,
): ParsedMutant[] {
  return report.mutants
    .filter((m) => m.status === "Survived" || m.status === "NoCoverage")
    .sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === "Survived" ? -1 : 1;
      }
      const weightDiff =
        (MUTATOR_SEVERITY_WEIGHT[b.mutatorName] ?? 5) -
        (MUTATOR_SEVERITY_WEIGHT[a.mutatorName] ?? 5);
      if (weightDiff !== 0) {
        return weightDiff;
      }
      return a.filePath.localeCompare(b.filePath) || a.startLine - b.startLine;
    });
}

export async function runDryRun(
  repoPath: string,
  runner: StrykerCommandRunner = defaultStrykerRunner,
): Promise<void> {
  await runner.run(repoPath, ["run", "--dryRunOnly"]);
}

export async function runBaseline(
  repoPath: string,
  runner: StrykerCommandRunner = defaultStrykerRunner,
  incremental = true,
): Promise<ParsedMutationReport> {
  const args = ["run"];
  if (incremental) {
    args.push("--incremental");
  }
  args.push("--reporters", "json,clear-text");
  await runner.run(repoPath, args);

  const reportPath = path.join(repoPath, "reports", "mutation", "mutation.json");
  if (!fs.existsSync(reportPath)) {
    throw new Error(`Stryker baseline did not produce ${reportPath}`);
  }
  return parseMutationReport(fs.readFileSync(reportPath, "utf8"));
}

export interface TargetMutantMatcher {
  readonly filePath: string;
  readonly mutatorName: string;
  readonly startLine: number;
  readonly startCol?: number;
  readonly endLine: number;
  readonly replacementCode: string;
}

function matchesTargetMutant(candidate: ParsedMutant, target: TargetMutantMatcher): boolean {
  const sameBase =
    normalizeFilePath(candidate.filePath) === normalizeFilePath(target.filePath) &&
    candidate.mutatorName === target.mutatorName &&
    candidate.startLine === target.startLine &&
    candidate.replacementCode === target.replacementCode;
  if (!sameBase) {
    return false;
  }
  if (target.startCol !== undefined && target.startCol > 0) {
    return candidate.startCol === target.startCol;
  }
  return true;
}

/**
 * Runs a scoped non-incremental Stryker check on the exact line range inside a worktree
 * and verifies whether the target mutant is now Killed or Timeout.
 */
export async function verifyMutantKilled(
  worktreePath: string,
  target: TargetMutantMatcher,
  runner: StrykerCommandRunner = defaultStrykerRunner,
): Promise<{ readonly killed: boolean; readonly status: string }> {
  const relPath = normalizeFilePath(target.filePath);
  const mutateSpec = `${relPath}:${target.startLine}-${target.endLine}`;
  await runner.run(worktreePath, [
    "run",
    "--mutate",
    mutateSpec,
    "--reporters",
    "json",
    "--force",
  ]);

  const reportPath = path.join(worktreePath, "reports", "mutation", "mutation.json");
  if (!fs.existsSync(reportPath)) {
    throw new Error(`Scoped Stryker run did not produce ${reportPath}`);
  }
  const report = parseMutationReport(fs.readFileSync(reportPath, "utf8"));
  const matched = report.mutants.find((m) => matchesTargetMutant(m, target));
  if (!matched) {
    return { killed: false, status: "NotFound" };
  }
  const isKilled = matched.status === "Killed" || matched.status === "Timeout";
  return { killed: isKilled, status: matched.status };
}
