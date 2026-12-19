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
  });

  it("selects highest matching version", () => {
    expect(maxSatisfying(["1.0.0", "1.4.0", "2.1.0"], "^1.0.0")).toBe("1.4.0");
    expect(maxSatisfying(["2.0.0"], "^1.0.0")).toBeNull();
  });

  it("calculates upper caret bound for major 0 versions", () => {
    expect(satisfiesRange("0.1.5", "^0.1.0")).toBe(true);
    expect(satisfiesRange("0.2.0", "^0.1.0")).toBe(false);
  });

  it("matches wildcard range", () => {
    expect(satisfiesRange("1.2.3", "*")).toBe(true);
    expect(satisfiesRange("0.0.0", "*")).toBe(true);
  });

  it("fails for version strictly less than base of tilde range", () => {
    // This test should fail if the mutant is applied
    expect(satisfiesRange("1.2.2", "~1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.3", "~1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.9", "~1.2.3")).toBe(true);
  });

  it("fails for version strictly less than base of >= range", () => {
    // This test should fail if the mutant is applied
    expect(satisfiesRange("1.2.2", ">=1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.3", ">=1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.4", ">=1.2.3")).toBe(true);
  });

  it("fails for version strictly less than base of < range", () => {
    // This test should fail if the mutant is applied
    expect(satisfiesRange("0.9.0", "<1.0.0")).toBe(true);
    expect(satisfiesRange("1.0.0", "<1.0.0")).toBe(false);
    expect(satisfiesRange("1.1.0", "<1.0.0")).toBe(false);
  });

  it("matches <= operator for equal and smaller version", () => {
    expect(satisfiesRange("1.2.3", "<=1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.2", "<=1.2.3")).toBe(true);
  });

  it("matches > operator", () => {
    expect(satisfiesRange("1.2.4", ">1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.3", ">1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.2", ">1.2.3")).toBe(false);
  });

  it("ignores empty branches in range string", () => {
    expect(satisfiesRange("1.0.0", "1.0.0 || || 1.0.0")).toBe(true);
    expect(satisfiesRange("1.1.0", "1.0.0 || || 1.0.0")).toBe(false);
  });

  it("selects highest version when array is unordered", () => {
    expect(maxSatisfying(["1.2.0", "1.5.0", "1.3.0"], ">=1.0.0")).toBe("1.5.0");
  });




});
