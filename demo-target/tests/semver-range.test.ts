import { describe, expect, it } from "vitest";
import {
  compareSemver,
  maxSatisfying,
  parseSemver,
  satisfiesRange,
} from "../src/semver-range.js";

describe("semver-range", () => {
  it("parses and compares versions including prereleases", () => {
    const a = parseSemver("1.2.3-alpha.1");
    const b = parseSemver("1.2.3");
    expect(compareSemver(a, b)).toBe(-1);
    expect(compareSemver(parseSemver("2.0.0"), b)).toBe(1);
  });

  it("evaluates caret, tilde, and comparator ranges", () => {
    expect(satisfiesRange("1.4.2", "^1.2.0")).toBe(true);
    expect(satisfiesRange("2.0.0", "^1.2.0")).toBe(false);
    expect(satisfiesRange("1.2.9", "~1.2.3")).toBe(true);
    expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
    expect(satisfiesRange("1.5.0", ">=1.0.0 <2.0.0 || >=3.0.0")).toBe(true);
    expect(satisfiesRange("1.2.3", "*")).toBe(true);
    // Prerelease version tests for caret comparison (m-105 mutation survival)
    expect(satisfiesRange("1.2.4-beta", "^1.2.3")).toBe(false);
    // Caret range with version lower than base (m-106 mutation survival)
    expect(satisfiesRange("1.2.2", "^1.2.3")).toBe(false);
    // Tilde range with version lower than base (m-107 mutation survival)
    expect(satisfiesRange("1.2.2", "~1.2.3")).toBe(false);
    // Comparator >= with version lower than target (m-108 mutation survival)
    expect(satisfiesRange("1.0.0", ">=2.0.0")).toBe(false);
    // Comparator > with version equal to target (m-109 mutation survival)
    expect(satisfiesRange("1.0.0", ">1.0.0")).toBe(false);
    // Comparator > with version greater than target (m-111 mutation survival)
    expect(satisfiesRange("2.0.0", ">1.0.0")).toBe(true);
    // Exact version matching with '=' prefix or no prefix (m-112 mutation survival)
    expect(satisfiesRange("1.2.3", "=1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.4", "=1.2.3")).toBe(false);
    // Comparator < with version greater than or equal to target (m-113 mutation survival)
    expect(satisfiesRange("1.1.0", "<1.0.0")).toBe(false);
    // Range with empty or whitespace-only branches (m-114 mutation survival)
    expect(satisfiesRange("1.0.0", "1.0.0 ||  || 2.0.0")).toBe(true);
    expect(satisfiesRange("1.5.0", "1.0.0 ||  || 2.0.0")).toBe(false);
  });

  it("selects highest matching version", () => {
    expect(maxSatisfying(["1.0.0", "1.4.0", "2.1.0"], "^1.0.0")).toBe("1.4.0");
    expect(maxSatisfying(["2.0.0"], "^1.0.0")).toBeNull();
    // Range resolution with versions in random order (m-117 mutation survival)
    expect(maxSatisfying(["1.1.0", "1.3.0", "1.2.0"], "^1.0.0")).toBe("1.3.0");
  });
});
