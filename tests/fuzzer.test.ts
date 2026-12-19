import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runScanner } from "../src/agents/scanner.js";
import { SonarQubeClient } from "../src/integrations/sonarqube.js";
import { NightShiftLogger } from "../src/logging/logger.js";
import { VigilStateStore } from "../src/state/store.js";
import {
  collectFastCheckCrashes,
  computeStackSignature,
  parseExportedFunctions,
  serializeCounterexample,
} from "../src/workspace/fuzzer.js";
import type { StrykerCommandRunner } from "../src/workspace/stryker.js";

const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-fuzz-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("fast-check Property Fuzzer", () => {
  it("parses exported function signatures and formats special shrunk counterexamples", () => {
    const src = [
      "export function alpha(count: number, label: string): number {",
      "  return count + label.length;",
      "}",
      "export function beta(flags: boolean[], nested: Array<string>): boolean {",
      "  return flags.length > nested.length;",
      "}",
      "export function plain(ok: boolean) {",
      "  return !ok;",
      "}",
    ].join("\n");

    const parsed = parseExportedFunctions(src);
    expect(parsed.map((p) => p.name)).toEqual(["alpha", "beta", "plain"]);
    expect(parsed[0]?.paramTypes).toEqual(["number", "string"]);
    expect(parsed[1]?.paramTypes).toEqual(["array", "array"]);
    expect(parsed[2]?.paramTypes).toEqual(["boolean"]);

    expect(
      serializeCounterexample([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, undefined]),
    ).toBe('["__NaN__","__Infinity__","__-Infinity__","__undefined__"]');

    const err1 = new TypeError("boom");
    const err2 = new TypeError("boom");
    expect(computeStackSignature("fn", err1)).toContain("fn::TypeError::");
    expect(computeStackSignature("fn", "raw-throw")).toBe("fn::raw-throw");
    expect(computeStackSignature("fn", err1).split("::")[0]).toBe(
      computeStackSignature("fn", err2).split("::")[0],
    );
  });

  it("discovers shrunk crashes, deduplicates identical stacks, and skips broken imports", async () => {
    const repo = createTempDir();
    fs.mkdirSync(path.join(repo, "src", "nested"), { recursive: true });

    fs.writeFileSync(
      path.join(repo, "src", "broken.ts"),
      "export function neverLoads(x: number) { return x; }\nthrow new Error('module load error');\n",
      "utf8",
    );
    fs.writeFileSync(
      path.join(repo, "src", "math-bugs.ts"),
      [
        "function sharedThrow() { throw new TypeError('shared null deref'); }",
        "export function safeDouble(n: number): number {",
        "  if (!Number.isFinite(n)) return 0;",
        "  return n * 2;",
        "}",
        "export function crashOnZeroOrNeg(n: number): number {",
        "  if (n <= 0) sharedThrow();",
        "  return n;",
        "}",
        "export function duplicateStackCrash(s: string): number {",
        "  if (s.length >= 0) sharedThrow();",
        "  return s.length;",
        "}",
        "export function parseStep(expr: string): number {",
        "  if (expr === '*/0') throw new RangeError('zero step');",
        "  return expr.length;",
        "}",
      ].join("\n"),
      "utf8",
    );

    const crashes = await collectFastCheckCrashes(repo, {
      numRuns: 60,
      maxCrashes: 10,
      seed: 12345,
      loadModule: async (absPath) => {
        if (absPath.endsWith("broken.ts")) {
          throw new Error("cannot load broken module");
        }
        return {
          safeDouble: (n: number) => (Number.isFinite(n) ? n * 2 : 0),
          crashOnZeroOrNeg: (n: number) => {
            if (!Number.isFinite(n) || n <= 0) {
              throw new TypeError("shared crash");
            }
            return n;
          },
          duplicateStackCrash: (s: string) => {
            if (typeof s === "string") {
              throw new TypeError("shared crash");
            }
            return 0;
          },
          parseStep: (expr: string) => {
            if (expr === "*/0") {
              throw new RangeError("zero step");
            }
            return expr.length;
          },
        };
      },
    });

    expect(crashes.length).toBeGreaterThanOrEqual(2);
    expect(crashes.some((c) => c.functionName === "crashOnZeroOrNeg")).toBe(true);
    expect(crashes.some((c) => c.functionName === "parseStep" && c.shrunkInputJson.includes("*/0"))).toBe(true);
    expect(crashes.some((c) => c.functionName === "safeDouble")).toBe(false);
  });

  it("loads real TypeScript modules from demo-target and seeds fuzz_crash items in runScanner", async () => {
    const demoCrashes = await collectFastCheckCrashes(path.resolve("demo-target"), {
      numRuns: 40,
      maxCrashes: 3,
      seed: 42,
    });
    expect(demoCrashes.length).toBeGreaterThanOrEqual(1);
    expect(demoCrashes[0]?.crashId).toBe("fuzz-1");

    const dir = createTempDir();
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(dir, "src", "edge.ts"),
      "export function alwaysBoom(x: string): number { if (x.length >= 0) throw new Error('boom'); return 0; }\n",
      "utf8",
    );

    const store = new VigilStateStore(path.join(dir, ".vigil", "vigil.sqlite"));
    const logger = new NightShiftLogger({ runsDir: path.join(dir, "runs") });
    const strykerRunner: StrykerCommandRunner = {
      async run(workDir, args) {
        if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(workDir, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };

    try {
      store.createRun({
        runId: "run-fuzz-scan",
        targetRepo: dir,
        baseBranch: "main",
        shiftBranch: "vigil/run-fuzz-scan",
        configJson: JSON.stringify({ fuzz: true }),
      });

      const scan = await runScanner(
        "run-fuzz-scan",
        { targetRepo: dir, fuzz: true },
        { store, logger, sonarClient: new SonarQubeClient(), strykerRunner },
      );
      expect(scan.fuzzCrashesFound).toBeGreaterThanOrEqual(1);
      const fuzzItems = store.listWorkItems("run-fuzz-scan").filter((i) => i.kind === "fuzz_crash");
      expect(fuzzItems.length).toBeGreaterThanOrEqual(1);
      expect(fuzzItems[0]?.mutatorName).toBe("alwaysBoom");
    } finally {
      store.close();
    }
  });
});
