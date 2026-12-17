export interface SemverVersion {
  readonly major: number;
  readonly minor: number;
  readonly patch: number;
  readonly prerelease: readonly (string | number)[];
}

const SEMVER_PATTERN = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/;

export function parseSemver(raw: string): SemverVersion {
  const match = SEMVER_PATTERN.exec(raw.trim());
  if (!match) {
    throw new Error(`Invalid semver string: ${raw}`);
  }
  const major = Number.parseInt(match[1] ?? "0", 10);
  const minor = Number.parseInt(match[2] ?? "0", 10);
  const patch = Number.parseInt(match[3] ?? "0", 10);
  const preRaw = match[4];

  const prerelease: (string | number)[] = preRaw
    ? preRaw.split(".").map((part) => (/^\d+$/.test(part) ? Number.parseInt(part, 10) : part))
    : [];

  return { major, minor, patch, prerelease };
}

function compareIdentifiers(a: string | number, b: string | number): number {
  const aIsNum = typeof a === "number";
  const bIsNum = typeof b === "number";
  if (aIsNum && bIsNum) {
    return a === b ? 0 : a < b ? -1 : 1;
  }
  if (aIsNum !== bIsNum) {
    return aIsNum ? -1 : 1;
  }
  return a === b ? 0 : a < b ? -1 : 1;
}

export function compareSemver(left: SemverVersion, right: SemverVersion): number {
  if (left.major !== right.major) {
    return left.major < right.major ? -1 : 1;
  }
  if (left.minor !== right.minor) {
    return left.minor < right.minor ? -1 : 1;
  }
  if (left.patch !== right.patch) {
    return left.patch < right.patch ? -1 : 1;
  }

  const leftHasPre = left.prerelease.length > 0;
  const rightHasPre = right.prerelease.length > 0;
  if (!leftHasPre && !rightHasPre) {
    return 0;
  }
  if (leftHasPre !== rightHasPre) {
    return leftHasPre ? -1 : 1;
  }

  const len = Math.min(left.prerelease.length, right.prerelease.length);
  for (let i = 0; i < len; i += 1) {
    const cmp = compareIdentifiers(left.prerelease[i]!, right.prerelease[i]!);
    if (cmp !== 0) {
      return cmp;
    }
  }
  return left.prerelease.length === right.prerelease.length
    ? 0
    : left.prerelease.length < right.prerelease.length
      ? -1
      : 1;
}

function upperCaretBound(base: SemverVersion): SemverVersion {
  if (base.major > 0) {
    return { major: base.major + 1, minor: 0, patch: 0, prerelease: [] };
  }
  if (base.minor > 0) {
    return { major: 0, minor: base.minor + 1, patch: 0, prerelease: [] };
  }
  return { major: 0, minor: 0, patch: base.patch + 1, prerelease: [] };
}

function upperTildeBound(base: SemverVersion): SemverVersion {
  return { major: base.major, minor: base.minor + 1, patch: 0, prerelease: [] };
}

function matchesSingleComparator(version: SemverVersion, comparator: string): boolean {
  const trimmed = comparator.trim();
  if (trimmed === "*" || trimmed === "") {
    return true;
  }

  if (trimmed.startsWith("^")) {
    const base = parseSemver(trimmed.slice(1));
    const upper = upperCaretBound(base);
    if (version.prerelease.length > 0 && (version.major !== base.major || version.minor !== base.minor || version.patch !== base.patch)) {
      return false;
    }
    return compareSemver(version, base) >= 0 && compareSemver(version, upper) < 0;
  }

  if (trimmed.startsWith("~")) {
    const base = parseSemver(trimmed.slice(1));
    const upper = upperTildeBound(base);
    return compareSemver(version, base) >= 0 && compareSemver(version, upper) < 0;
  }

  const operators = [">=", "<=", ">", "<", "="] as const;
  for (const op of operators) {
    if (trimmed.startsWith(op)) {
      const target = parseSemver(trimmed.slice(op.length));
      const cmp = compareSemver(version, target);
      if (op === ">=") return cmp >= 0;
      if (op === "<=") return cmp <= 0;
      if (op === ">") return cmp > 0;
      if (op === "<") return cmp < 0;
      return cmp === 0;
    }
  }

  const exact = parseSemver(trimmed);
  return compareSemver(version, exact) === 0;
}

export function satisfiesRange(versionStr: string, rangeStr: string): boolean {
  const version = parseSemver(versionStr);
  const orBranches = rangeStr
    .split("||")
    .map((branch) => branch.trim())
    .filter((branch) => branch.length > 0);

  if (orBranches.length === 0) {
    return false;
  }

  return orBranches.some((branch) => {
    const comparators = branch.split(/\s+/).filter((token) => token.length > 0);
    return comparators.every((comp) => matchesSingleComparator(version, comp));
  });
}

export function maxSatisfying(
  versions: readonly string[],
  rangeStr: string,
): string | null {
  let bestStr: string | null = null;
  let bestParsed: SemverVersion | null = null;

  for (const raw of versions) {
    if (!satisfiesRange(raw, rangeStr)) {
      continue;
    }
    const parsed = parseSemver(raw);
    if (!bestParsed || compareSemver(parsed, bestParsed) > 0) {
      bestParsed = parsed;
      bestStr = raw;
    }
  }
  return bestStr;
}
