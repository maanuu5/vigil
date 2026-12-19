import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import * as fc from "fast-check";
import type { FuzzCrashSeed } from "../agents/scanner.js";

export type ModuleLoader = (absFilePath: string) => Promise<Record<string, unknown>>;

export interface FuzzOptions {
  readonly numRuns?: number;
  readonly maxCrashes?: number;
  readonly seed?: number;
  readonly loadModule?: ModuleLoader;
}

interface ExportedFunctionMeta {
  readonly name: string;
  readonly startLine: number;
  readonly endLine: number;
  readonly paramTypes: readonly string[];
}

function listTypeScriptSourceFiles(srcRoot: string): string[] {
  if (!fs.existsSync(srcRoot)) {
    return [];
  }
  const results: string[] = [];
  const entries = fs.readdirSync(srcRoot, { withFileTypes: true });
  for (const entry of entries) {
    const absPath = path.join(srcRoot, entry.name);
    if (entry.isDirectory()) {
      results.push(...listTypeScriptSourceFiles(absPath));
      continue;
    }
    if (
      entry.isFile() &&
      entry.name.endsWith(".ts") &&
      !entry.name.endsWith(".d.ts") &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".spec.ts")
    ) {
      results.push(absPath);
    }
  }
  return results.sort((a, b) => a.localeCompare(b));
}

function splitTopLevelParams(paramBlock: string): string[] {
  const params: string[] = [];
  let depth = 0;
  let current = "";
  for (const ch of paramBlock) {
    if (ch === "(" || ch === "<" || ch === "{" || ch === "[") {
      depth += 1;
    } else if (ch === ")" || ch === ">" || ch === "}" || ch === "]") {
      depth = Math.max(0, depth - 1);
    }
    if (ch === "," && depth === 0) {
      if (current.trim().length > 0) {
        params.push(current.trim());
      }
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) {
    params.push(current.trim());
  }
  return params;
}

function inferParamType(paramDecl: string): string {
  const colonIdx = paramDecl.indexOf(":");
  if (colonIdx < 0) {
    return "unknown";
  }
  const typeExpr = paramDecl.slice(colonIdx + 1).trim().toLowerCase();
  if (typeExpr.includes("[]") || typeExpr.startsWith("readonly ") || typeExpr.startsWith("array<")) {
    return "array";
  }
  if (typeExpr.startsWith("number")) {
    return "number";
  }
  if (typeExpr.startsWith("string")) {
    return "string";
  }
  if (typeExpr.startsWith("boolean")) {
    return "boolean";
  }
  return "unknown";
}

function extractFunctionSignature(
  lines: readonly string[],
  startIdx: number,
): ExportedFunctionMeta | undefined {
  const trimmed = (lines[startIdx] ?? "").trim();
  if (!trimmed.startsWith("export function ")) {
    return undefined;
  }
  const afterKeyword = trimmed.slice("export function ".length);
  const openParen = afterKeyword.indexOf("(");
  if (openParen <= 0) {
    return undefined;
  }
  const name = afterKeyword.slice(0, openParen).trim();
  const collected = lines.slice(startIdx, Math.min(lines.length, startIdx + 8)).join(" ");
  const fullOpen = collected.indexOf("(");
  const fullClose = collected.indexOf(")", fullOpen + 1);
  if (fullOpen < 0 || fullClose < 0) {
    return undefined;
  }
  const rawParams = collected.slice(fullOpen + 1, fullClose);
  const paramTypes = splitTopLevelParams(rawParams).map(inferParamType);
  return {
    name,
    startLine: startIdx + 1,
    endLine: Math.min(lines.length, startIdx + 25),
    paramTypes,
  };
}

/**
 * Extracts exported pure-function signatures from TypeScript source text without backtracking regexes.
 */
export function parseExportedFunctions(sourceText: string): ExportedFunctionMeta[] {
  const lines = sourceText.split(/\r?\n/);
  const list: ExportedFunctionMeta[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const meta = extractFunctionSignature(lines, i);
    if (meta) {
      list.push(meta);
    }
  }
  return list;
}

function buildArbitrary(paramType: string): fc.Arbitrary<unknown> {
  if (paramType === "number") {
    return fc.oneof(
      fc.double({ noNaN: false, noDefaultInfinity: false }),
      fc.integer(),
      fc.constant(Number.NaN),
      fc.constant(Number.POSITIVE_INFINITY),
      fc.constant(0),
      fc.constant(-1),
    );
  }
  if (paramType === "string") {
    return fc.oneof(
      fc.string(),
      fc.constant(""),
      fc.constant("*/0"),
      fc.constant("NaN"),
      fc.constant("-1.0.0"),
    );
  }
  if (paramType === "boolean") {
    return fc.boolean();
  }
  if (paramType === "array") {
    return fc.array(fc.oneof(fc.integer(), fc.string(), fc.constant(null)), { maxLength: 4 });
  }
  return fc.oneof(
    fc.integer(),
    fc.string(),
    fc.boolean(),
    fc.constant(null),
    fc.constant(undefined),
  );
}

/**
 * Serializes counterexample values into readable JSON while preserving NaN/Infinity/undefined.
 */
export function serializeCounterexample(args: readonly unknown[]): string {
  const serialized = JSON.stringify(args, (_key, val: unknown) => {
    if (typeof val === "number" && !Number.isFinite(val)) {
      return Number.isNaN(val) ? "__NaN__" : val > 0 ? "__Infinity__" : "__-Infinity__";
    }
    if (val === undefined) {
      return "__undefined__";
    }
    return val;
  });
  return serialized ?? "[]";
}

function formatErrorSummary(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`.slice(0, 220);
  }
  return String(error).slice(0, 220);
}

/**
 * Computes a stable stack-trace deduplication signature for an unhandled crash.
 */
export function computeStackSignature(functionName: string, error: unknown): string {
  if (!(error instanceof Error)) {
    return `${functionName}::${String(error).slice(0, 80)}`;
  }
  const stackLines = (error.stack ?? "")
    .split(/\r?\n/)
    .slice(1, 3)
    .map((line) => line.trim())
    .join("|");
  return `${functionName}::${error.name}::${stackLines || error.message}`;
}

export async function defaultModuleLoader(
  absFilePath: string,
): Promise<Record<string, unknown>> {
  try {
    const tsxApi = (await import("tsx/esm/api")) as {
      tsImport?: (specifier: string, parentUrl: string) => Promise<Record<string, unknown>>;
    };
    if (typeof tsxApi.tsImport === "function") {
      return await tsxApi.tsImport(pathToFileURL(absFilePath).href, import.meta.url);
    }
  } catch (error) {
    void error;
  }
  return (await import(pathToFileURL(absFilePath).href)) as Record<string, unknown>;
}

function evaluateFuzzCall(
  fn: (...args: unknown[]) => unknown,
  args: readonly unknown[],
): void {
  const result = fn(...args);
  if (typeof result === "number" && Number.isNaN(result)) {
    throw new RangeError("Function returned NaN");
  }
}

async function fuzzExportedFunction(params: {
  readonly fn: (...args: unknown[]) => unknown;
  readonly meta: ExportedFunctionMeta;
  readonly filePath: string;
  readonly numRuns: number;
  readonly seed?: number;
}): Promise<{ readonly crash?: Omit<FuzzCrashSeed, "crashId">; readonly signature?: string }> {
  const paramTypes =
    params.meta.paramTypes.length > 0
      ? params.meta.paramTypes
      : new Array<string>(Math.max(1, Math.min(3, params.fn.length || 1))).fill("unknown");
  const arbs = paramTypes.map(buildArbitrary) as [fc.Arbitrary<unknown>, ...fc.Arbitrary<unknown>[]];

  let lastError: unknown;
  const prop = fc.property(...arbs, (...args: unknown[]) => {
    try {
      evaluateFuzzCall(params.fn, args);
      return true;
    } catch (error) {
      lastError = error;
      return false;
    }
  });

  let details: { failed?: boolean; counterexample?: unknown; errorInstance?: unknown } | undefined;
  await fc.assert(prop, {
    numRuns: params.numRuns,
    ...(params.seed !== undefined ? { seed: params.seed } : {}),
    noDefaultPlugins: true,
    plugins: [
      () => ({
        onAllRunsComplete(runDetails) {
          details = runDetails;
        },
      }),
    ],
  });

  if (!details?.failed) {
    return {};
  }

  const caught = details.errorInstance ?? lastError ?? new Error("Property check failed");
  const counterexample = Array.isArray(details.counterexample) ? details.counterexample : [];
  return {
    signature: computeStackSignature(params.meta.name, caught),
    crash: {
      filePath: params.filePath,
      functionName: params.meta.name,
      startLine: params.meta.startLine,
      endLine: params.meta.endLine,
      shrunkInputJson: serializeCounterexample(counterexample),
      errorSummary: formatErrorSummary(caught),
    },
  };
}

async function safeLoadModule(
  loadModule: ModuleLoader,
  absFile: string,
): Promise<Record<string, unknown> | undefined> {
  try {
    return await loadModule(absFile);
  } catch (error) {
    void error;
    return undefined;
  }
}

/**
 * Discovers pure exported functions in targetRepo/src and runs fast-check property fuzzing,
 * shrinking failing inputs to minimal counterexamples and deduplicating by stack signature.
 */
export async function collectFastCheckCrashes(
  targetRepo: string,
  options: FuzzOptions = {},
): Promise<FuzzCrashSeed[]> {
  const srcRoot = path.join(targetRepo, "src");
  const sourceFiles = listTypeScriptSourceFiles(srcRoot);
  const loadModule = options.loadModule ?? defaultModuleLoader;
  const numRuns = options.numRuns ?? 80;
  const maxCrashes = options.maxCrashes ?? 12;

  const seenSignatures = new Set<string>();
  const crashes: FuzzCrashSeed[] = [];

  for (const absFile of sourceFiles) {
    if (crashes.length >= maxCrashes) {
      break;
    }
    const sourceText = fs.readFileSync(absFile, "utf8");
    const metas = parseExportedFunctions(sourceText);
    if (metas.length === 0) {
      continue;
    }
    const mod = await safeLoadModule(loadModule, absFile);
    if (!mod) {
      continue;
    }
    const relFile = path.relative(targetRepo, absFile).replaceAll("\\", "/");

    for (const meta of metas) {
      if (crashes.length >= maxCrashes) {
        break;
      }
      const candidate = mod[meta.name];
      if (typeof candidate !== "function") {
        continue;
      }
      const outcome = await fuzzExportedFunction({
        fn: candidate as (...args: unknown[]) => unknown,
        meta,
        filePath: relFile,
        numRuns,
        seed: options.seed,
      });
      if (!outcome.crash || !outcome.signature || seenSignatures.has(outcome.signature)) {
        continue;
      }
      seenSignatures.add(outcome.signature);
      crashes.push({
        crashId: `fuzz-${crashes.length + 1}`,
        ...outcome.crash,
      });
    }
  }

  return crashes;
}
