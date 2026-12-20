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

  it("compares prerelease versions correctly", () => {
    const a = parseSemver("1.0.0-alpha");
    const b = parseSemver("1.0.0-beta");
    expect(compareSemver(a, b)).toBe(-1);
    expect(compareSemver(b, a)).toBe(1);
  });

  it("fails for caret range mismatch", () => {
    expect(satisfiesRange("1.1.0", "^1.2.3")).toBe(false);
  });

  it("fails for tilde range mismatch", () => {
    expect(satisfiesRange("1.0.0", "~1.2.3")).toBe(false);
  });

  it("fails for tilde range out of bound", () => {
    expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
  });

  it("ensures ~1.2.3 only matches versions >= 1.2.3 and < 1.3.0", () => {
    expect(satisfiesRange("1.2.2", "~1.2.3")).toBe(false);
    expect(satisfiesRange("1.2.3", "~1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.9", "~1.2.3")).toBe(true);
    expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
  });

  it("ensures >=2.0.0 rejects 1.0.0", () => {
    expect(satisfiesRange("1.0.0", ">=2.0.0")).toBe(false);
  });

  it("ensures <=1.2.3 includes 1.2.3 and 1.2.2 but not 1.2.4", () => {
    expect(satisfiesRange("1.2.3", "<=1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.2", "<=1.2.3")).toBe(true);
    expect(satisfiesRange("1.2.4", "<=1.2.3")).toBe(false);
  });

  it("ensures <1.0.0 rejects versions >= 1.0.0", () => {
    expect(satisfiesRange("1.0.0", "<1.0.0")).toBe(false);
    expect(satisfiesRange("1.0.1", "<1.0.0")).toBe(false);
    expect(satisfiesRange("2.0.0", "<1.0.0")).toBe(false);
  });

  it("ensures <1.0.0 accepts 0.9.0", () => {
    expect(satisfiesRange("0.9.0", "<1.0.0")).toBe(true);
  });

  it("handles empty branches gracefully", () => {
    expect(satisfiesRange("1.0.0", "||")).toBe(false);
    expect(satisfiesRange("1.0.0", "|| 1.2.3")).toBe(false);
  });

  it("selects highest matching version when range is '*'", () => {
    expect(maxSatisfying(["1.0.0", "2.0.0", "1.5.0"], "*")).toBe("2.0.0");
  });

  it("compares string and number identifiers correctly in prereleases", () => {
    const v1 = parseSemver("1.0.0-alpha");
    const v2 = parseSemver("1.0.0-beta");
    expect(compareSemver(v1, v2)).toBe(-1);
    expect(compareSemver(v2, v1)).toBe(1);
  });

  it("compares numeric and string prerelease identifiers correctly", () => {
    const v1 = parseSemver("1.0.0-1");
    const v2 = parseSemver("1.0.0-alpha");
    expect(compareSemver(v1, v2)).toBe(-1);
    expect(compareSemver(v2, v1)).toBe(1);
  });

  it("calls compareSemver on versions with numeric vs alphanumeric prerelease identifiers", () => {
    const v1 = parseSemver("1.0.0-1");
    const v2 = parseSemver("1.0.0-alpha");
    expect(compareSemver(v1, v2)).toBe(-1);
  });

  it("compares numeric identifiers correctly when a < b", () => {
    // Directly target compareIdentifiers(1, 2) which returns a < b ? -1 : 1
    const v1 = parseSemver("1.0.0-2");
    const v2 = parseSemver("1.0.0-1");
    expect(compareSemver(v1, v2)).toBe(1);
  });

  it("compares numeric and non-numeric prerelease identifiers where numeric is smaller", () => {
    const v1 = parseSemver("1.0.0-1");
    const v2 = parseSemver("1.0.0-alpha");
    expect(compareSemver(v1, v2)).toBe(-1);
    expect(compareSemver(parseSemver("1.0.0-alpha"), parseSemver("1.0.0-1"))).toBe(1);
  });

  it("compares identical numeric identifiers returning 0", () => {
    const v1 = parseSemver("1.0.0-1");
    const v2 = parseSemver("1.0.0-1");
    expect(compareSemver(v1, v2)).toBe(0);
  });

  it("compares prereleases of different lengths where one is a prefix of the other", () => {
    // This targets line 60: i < len. If mutated to false, the loop never runs,
    // so ("1.0.0-alpha.1", "1.0.0-alpha.2") would fall through to length comparison
    // ("alpha.1" vs "alpha.2" lengths are equal, or compared incorrectly).
    // Specifically, if loop is skipped, compareSemver("1.0.0-alpha.1", "1.0.0-alpha.2")
    // compares lengths of prereleases (both have length 2), returning 0 instead of -1.
    expect(compareSemver(parseSemver("1.0.0-alpha.1"), parseSemver("1.0.0-alpha.2"))).toBe(-1);
    expect(compareSemver(parseSemver("1.0.0-alpha.2"), parseSemver("1.0.0-alpha.1"))).toBe(1);
    expect(compareSemver(parseSemver("1.0.0-alpha.1"), parseSemver("1.0.0-beta.1"))).toBe(-1);
  });

  it("compares numeric identifiers with compareSemver for 1 vs 2", () => {
    const v1 = parseSemver("1.0.0-1");
    const v2 = parseSemver("1.0.0-2");
    expect(compareSemver(v1, v2)).toBe(-1);
    expect(compareSemver(v2, v1)).toBe(1);
  });

  it("calls compareIdentifiers with alpha and beta directly or via parseSemver/compareSemver", () => {
    // Triage Hint: Write a test that calls compareIdentifiers('beta', 'alpha') expecting a positive result, or compareIdentifiers(2, 1) expecting a positive number.
    const v1 = parseSemver("1.0.0-beta");
    const v2 = parseSemver("1.0.0-alpha");
    expect(compareSemver(v1, v2)).toBe(1);
  });

  it("ensures compareSemver continues comparing when first prerelease identifiers are equal", () => {
    // This kills mutant m-317 where 'cmp !== 0' is replaced with 'true'
    // because it forces the loop to continue when cmp is 0.
    const v1 = parseSemver("1.0.0-alpha.1");
    const v2 = parseSemver("1.0.0-alpha.2");
    expect(compareSemver(v1, v2)).toBe(-1);
    expect(compareSemver(v2, v1)).toBe(1);

    const v3 = parseSemver("1.0.0-1.1");
    const v4 = parseSemver("1.0.0-1.2");
    expect(compareSemver(v3, v4)).toBe(-1);
    expect(compareSemver(v4, v3)).toBe(1);
  });

  it("compares semantic versions with shorter pre-release tag against one with a longer tag", () => {
    // Triage Hint: Write a unit test that compares a semantic version with a shorter pre-release tag (e.g., '1.0.0-alpha') against one with a longer tag (e.g., '1.0.0-alpha.1') and assert the resulting comparison value is negative (not 0).
    const shortVer = parseSemver("1.0.0-alpha");
    const longVer = parseSemver("1.0.0-alpha.1");
    expect(compareSemver(shortVer, longVer)).toBe(-1);
    expect(compareSemver(longVer, shortVer)).toBe(1);
  });
});
