import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  filterSurvivingMutants,
  parseMutationReport,
  resolveStrykerBin,
  runBaseline,
  runDryRun,
  verifyMutantKilled,
  type StrykerCommandRunner,
} from "../src/workspace/stryker.js";

const FIXTURE_PATH = path.resolve("tests/fixtures/sample-mutation.json");
const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigil-stryker-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0, tempDirs.length)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("parseMutationReport and filterSurvivingMutants", () => {
  it("parses mutant counts, slices original source, and sorts Survived before NoCoverage", () => {
    const rawJson = fs.readFileSync(FIXTURE_PATH, "utf8");
    const report = parseMutationReport(rawJson);

    expect(report.totalMutants).toBe(5);
    expect(report.killed).toBe(1);
    expect(report.timeout).toBe(1);
    expect(report.survived).toBe(1);
    expect(report.noCoverage).toBe(1);
    expect(report.ignoredOrCompileError).toBe(1);
    expect(report.mutationScore).toBe(50);

    const surviving = filterSurvivingMutants(report);
    expect(surviving.map((m) => m.mutantId)).toEqual(["m-1", "m-2"]);
    expect(surviving[0]?.originalCode).toBe("a >= b");
  });
});

describe("Stryker runner wrappers", () => {
  it("resolves stryker bin and executes dry-run, baseline, and scoped verification", async () => {
    const dir = createTempDir();
    const strykerPkgDir = path.join(dir, "node_modules", "@stryker-mutator", "core");
    fs.mkdirSync(strykerPkgDir, { recursive: true });
    fs.writeFileSync(
      path.join(strykerPkgDir, "package.json"),
      JSON.stringify({ bin: { stryker: "bin/stryker.js" } }),
      "utf8",
    );
    expect(resolveStrykerBin(dir)).toBe(path.join(strykerPkgDir, "bin", "stryker.js"));

    const calls: string[][] = [];
    const mockRunner: StrykerCommandRunner = {
      async run(repoPath, args) {
        calls.push([...args]);
        if (args.includes("--mutate")) {
          const outDir = path.join(repoPath, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          const killedReport = fs
            .readFileSync(FIXTURE_PATH, "utf8")
            .replace('"status": "Survived"', '"status": "Killed"');
          fs.writeFileSync(path.join(outDir, "mutation.json"), killedReport, "utf8");
        } else if (!args.includes("--dryRunOnly")) {
          const outDir = path.join(repoPath, "reports", "mutation");
          fs.mkdirSync(outDir, { recursive: true });
          fs.copyFileSync(FIXTURE_PATH, path.join(outDir, "mutation.json"));
        }
        return { stdout: "", stderr: "" };
      },
    };

    await runDryRun(dir, mockRunner);
    const baseline = await runBaseline(dir, mockRunner, true);
    expect(baseline.survived).toBe(1);

    const proof = await verifyMutantKilled(
      dir,
      {
        filePath: "src/pricing-engine.ts",
        mutatorName: "EqualityOperator",
        startLine: 2,
        startCol: 7,
        endLine: 2,
        replacementCode: "a > b",
      },
      mockRunner,
    );
    expect(proof).toEqual({ killed: true, status: "Killed" });

    expect(calls[0]).toEqual(["run", "--dryRunOnly"]);
    expect(calls[1]).toEqual(["run", "--incremental", "--reporters", "json,clear-text"]);
    expect(calls[2]).toEqual([
      "run",
      "--mutate",
      "src/pricing-engine.ts:2-2",
      "--reporters",
      "json",
      "--force",
    ]);

    const notFound = await verifyMutantKilled(
      dir,
      {
        filePath: "src/pricing-engine.ts",
        mutatorName: "NonExistent",
        startLine: 99,
        endLine: 99,
        replacementCode: "x",
      },
      mockRunner,
    );
    expect(notFound).toEqual({ killed: false, status: "NotFound" });

    const multilineReport = parseMutationReport(
      JSON.stringify({
        files: {
          "src\\a.ts": {
            source: "line1\nline2\nline3",
            mutants: [
              {
                id: "x-1",
                mutatorName: "BlockStatement",
                replacement: "{}",
                status: "Survived",
                location: { start: { line: 1, column: 1 }, end: { line: 3, column: 5 } },
              },
            ],
          },
        },
      }),
    );
    expect(multilineReport.mutants[0]?.filePath).toBe("src/a.ts");
    expect(multilineReport.mutants[0]?.originalCode).toBe("line1\nline2\nline3");

    const emptyDir = createTempDir();
    expect(() => resolveStrykerBin(emptyDir)).toThrow(/Stryker CLI not installed/);
  });
});
