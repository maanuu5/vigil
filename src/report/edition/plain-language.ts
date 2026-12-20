import type { MorningReportData } from "../generator.js";

export type MorningStamp =
  | "ALL CLEAR, SAFE TO MERGE"
  | "READ FIRST, NEEDS A HUMAN"
  | "DO NOT MERGE YET";

export interface MorningDecisionView {
  readonly stamp: MorningStamp;
  readonly toneClass: "stamp-clear" | "stamp-review" | "stamp-blocked";
  readonly headline: string;
  readonly reason: string;
}

const MUTATOR_PLAIN_PHRASES: Record<string, string> = {
  ConditionalExpression: "A yes-or-no check was forced one way",
  EqualityOperator: "A boundary or 'equal to' check was changed",
  LogicalOperator: "An 'and' or 'or' rule was flipped",
  ArithmeticOperator: "A math calculation sign was swapped",
  UnaryOperator: "A minus or opposite sign was altered",
  BooleanLiteral: "A true/false switch was flipped",
  BlockStatement: "An entire step of logic was emptied out",
  StringLiteral: "A text label or message was replaced",
  ArrayDeclaration: "A list of items was replaced with an empty list",
  MethodExpression: "A built-in helper step was swapped",
  OptionalChaining: "A safety check for missing values was dropped",
  Regex: "A text-matching pattern was changed",
  UpdateOperator: "A counter step (plus one / minus one) was altered",
};

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/**
 * Scrubs internal engineering terms from front-page prose so everything above
 * "The Fine Print" reads in plain everyday English with zero jargon.
 */
export function toPlainEnglish(text: string): string {
  return text
    .replaceAll(/mutants?/gi, (match) =>
      match.endsWith("s") || match.endsWith("S") ? "planted bugs" : "planted bug",
    )
    .replaceAll(/mutations?/gi, (match) =>
      match.endsWith("s") || match.endsWith("S") ? "planted bugs" : "planted bug",
    )
    .replaceAll(/\bmutated\b/gi, "changed")
    .replaceAll(/tirion/gi, "the AI writer")
    .replaceAll(/omega/gi, "the night manager")
    .replaceAll(/sigkill/gi, "power cut")
    .replaceAll("429", "slowdown")
    .replaceAll(/tokens?/gi, (match) =>
      match.endsWith("s") || match.endsWith("S") ? "text units" : "text unit",
    )
    .replaceAll(/strykerjs|stryker/gi, "the bug-planter")
    .replaceAll(/fuzzing|fuzzed|fuzzes|fuzz/gi, "stress-test")
    .replaceAll(" \u2014 ", ", ")
    .replaceAll("\u2014", ", ");
}

/**
 * Generates a jargon-free DOM anchor id for front-page cards and timeline links.
 */
export function toFrontDomId(itemId: string): string {
  const clean = itemId
    .replaceAll(/fuzz/gi, "check")
    .replaceAll(/mutant/gi, "gap");
  return `story-${clean}`;
}

/**
 * Maps a StrykerJS mutator name or crash entry to a calm plain-English description.
 */
export function describeMutatorPlainly(
  mutatorName: string,
  kind: "mutant" | "fuzz_crash",
): string {
  if (kind === "fuzz_crash") {
    return "A strange input crashed your code inside this helper";
  }
  return MUTATOR_PLAIN_PHRASES[mutatorName] ?? "A planted logic change slipped past old tests";
}

/**
 * Picks the short lead sentence from prose or falls back safely, scrubbed of jargon.
 */
export function firstPlainSentence(text: string | null, fallback: string): string {
  const source = text?.trim() ? toPlainEnglish(text.trim()) : toPlainEnglish(fallback);
  const dotIdx = source.indexOf(". ");
  if (dotIdx > 10 && dotIdx < 130) {
    return source.slice(0, dotIdx + 1);
  }
  return source.length <= 130 ? source : `${source.slice(0, 127)}...`;
}

/**
 * Formats an editorial newspaper dateline from an ISO timestamp without locale drift.
 */
export function formatDateline(
  publishedAtIso: string,
  publishedLabel: string,
  editionNumber = 1,
): string {
  const date = new Date(publishedAtIso);
  if (Number.isNaN(date.getTime())) {
    return `Edition No. ${editionNumber} · Printed at ${publishedLabel}`;
  }
  const dayName = WEEKDAYS[date.getUTCDay()] ?? "Day";
  const monthName = MONTHS[date.getUTCMonth()] ?? "Month";
  const dayNum = date.getUTCDate();
  const year = date.getUTCFullYear();
  return `${dayName}, ${monthName} ${dayNum}, ${year} · Edition No. ${editionNumber} · Printed at ${publishedLabel}`;
}

/**
 * Determines which of the three morning action stamps applies to this edition.
 */
export function resolveMorningDecision(data: MorningReportData): MorningDecisionView {
  const gateBlocked =
    data.sonarGateDetail.mergeReady === false ||
    data.sonarQualityGate === "FAILED" ||
    data.sonarQualityGate === "UNCONFIGURED";

  if (gateBlocked) {
    const conds = data.sonarGateDetail.failingConditions;
    const reason =
      conds.length > 0
        ? `SonarQube's final inspection flagged ${conds.length} item(s) to clear before merging.`
        : data.sonarQualityGate === "UNCONFIGURED"
          ? "SonarQube's final inspection has not signed off on this branch yet."
          : "SonarQube's final inspection blocked this branch from merging.";
    return {
      stamp: "DO NOT MERGE YET",
      toneClass: "stamp-blocked",
      headline: "Hold off before merging this branch",
      reason,
    };
  }

  if (data.bugSuspectedItems.length > 0) {
    const count = data.bugSuspectedItems.length;
    return {
      stamp: "READ FIRST, NEEDS A HUMAN",
      toneClass: "stamp-review",
      headline: `${count} possible real bug${count === 1 ? "" : "s"} need your eyes first`,
      reason:
        "The new tests passed SonarQube's final inspection, and our safety lock left your app code alone. Please review the flagged real bugs below.",
    };
  }

  return {
    stamp: "ALL CLEAR, SAFE TO MERGE",
    toneClass: "stamp-clear",
    headline: "Everything passed SonarQube's final inspection",
    reason:
      "Every new test passed our safety lock, your full test suite stayed green, and zero issues blocked sign-off.",
  };
}
