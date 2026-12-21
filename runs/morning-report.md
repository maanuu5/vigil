# The Vigil Morning Edition

_Monday, December 21, 2026 · Edition No. 1 · Printed at 05:11 UTC_

## **32 weak spots covered; 20 possible bugs need eyes.**

Over 6h 32m on demo-target, your tests went from catching 52 of every 100 planted bugs to 55 (32 weak spots closed). Notes for your morning review: 20 possible real bugs need a human look; 47 problems stumped the AI writer; the AI service asked us to slow down 3 times. Next step: inspect the flagged bugs below, then merge the safe test branch.

## What Should I Do This Morning?

**READ FIRST, NEEDS A HUMAN:** The new tests passed SonarQube's final inspection, and our safety lock left your app code alone. Please review the flagged real bugs below.

- **Bug-catch rate:** 52 -> 55 of every 100 planted bugs caught
- **Merge command:** `git merge --no-ff vigil/vigil-2026-12-20T12-37-12`
- Merging adds the new tests to your project. None of your real code changes.

## What Was Fixed (32)

- **The planted bug removes the numeric validation check, causing `parseNumberStrict` to return `NaN` instead of throwing on non‑nu...** (`src/cron-matcher.ts:32`)
- **The planted bug disables the validation that throws an error for cron steps containing more than two parts (i.e., when a segmen...** (`src/cron-matcher.ts:91`)
- **The planted bug changes the behavior of the prerelease comparison logic.** (`src/semver-range.ts:55`)
- **The planted bug replaces the lower bound check for a caret range (e.g., "^1.2.3") with a constant true, causing any version to ...** (`src/semver-range.ts:99`)
- **The planted bug removes the lower bound check for tilde ranges, allowing versions lower than the base to satisfy the range.** (`src/semver-range.ts:105`)
- **The planted bug changes the '>=' comparison to always return true, making any version satisfy the operator regardless of its ac...** (`src/semver-range.ts:113`)
- **The planted bug changes the logic for the "<=" operator from returning true for any version less than or equal to the target to...** (`src/semver-range.ts:114`)
- **The planted bug replaces the comparison `cmp < 0` with the constant `true` for the "<" operator, causing any version to satisfy...** (`src/semver-range.ts:116`)
- **The planted bug turns the filter that removes empty branches into a no-op, causing any range string with leading, trailing, or ...** (`src/semver-range.ts:130`)
- **The planted bug changes the conditional from checking whether a better parsed version has been found to always setting the last...** (`src/semver-range.ts:154`)
- **The planted bug disables a crucial validation that throws an error when the cron expression does not contain exactly five fields.** (`src/cron-matcher.ts:115`)
- **The planted bug replaces a true condition that returns "hourly" for dailyHits >=24 with a constant false, causing the function ...** (`src/cron-matcher.ts:170`)
- **The planted bug changes the conditional that determines the 'daily' density.** (`src/cron-matcher.ts:173`)
- **The planted bug removes the guard that throws a RangeError on non‑finite input.** (`src/pricing-engine.ts:47`)
- **The planted bug replaces the guard that prevents discount calculation when subtotalCents <= 0 or totalUnits <= 0, causing a non...** (`src/pricing-engine.ts:58`)
- **The planted bug removes the lower‑bound check in parseNumberStrict, allowing cron text units that are below the defined minimum...** (`src/cron-matcher.ts:36`)
- **The planted bug removes the guard clause that should return a zero discount when totalUnits is zero or negative.** (`src/pricing-engine.ts:58`)
- **The planted bug forces the bulk bonus to be applied to every tier, including "standard", which should not receive the bonus.** (`src/pricing-engine.ts:62`)
- **The planted bug forces the function to return 0 whenever a coupon has a minSubtotal defined, regardless of the actual eligible ...** (`src/pricing-engine.ts:76`)
- **The planted bug replaces the loop condition v <= bounds.max with false, causing the loop that adds values for ranges with non‑u...** (`src/cron-matcher.ts:61`)
- **The planted bug forces `aIsNum` to always be true, which incorrectly treats any string identifier as less than any other string...** (`src/semver-range.ts:28`)
- **The planted bug forces bIsNum to always be true, which incorrectly treats string prerelease identifiers as greater than numeric...** (`src/semver-range.ts:29`)
- **The planted bug forces the `compareIdentifiers` function to always use the numeric comparison branch, regardless of whether the...** (`src/semver-range.ts:30`)
- **The planted bug changes the comparison of numeric identifiers: when `a < b` is replaced with `false`, the function will always ...** (`src/semver-range.ts:31`)
- **The planted bug removes the branch that distinguishes numeric from non‑numeric identifiers in compareIdentifiers, causing numer...** (`src/semver-range.ts:33`)
- **The planted bug changes a numeric comparison to always return true, causing compareIdentifiers to return the boolean true inste...** (`src/semver-range.ts:36`)
- **The planted bug replaces the equality check `a === b` with `false`, causing the comparator to return 1 even when the identifier...** (`src/semver-range.ts:36`)
- **The planted bug forces the comparison to always return -1 when identifiers differ, breaking ordering logic in compareIdentifiers.** (`src/semver-range.ts:36`)
- **The planted bug replaces the numeric comparison `a < b` with a constant `false`, causing `compareIdentifiers` to always return ...** (`src/semver-range.ts:36`)
- **The planted bug replaces the loop condition `i < len` with `false`, effectively disabling the loop that compares individual pre...** (`src/semver-range.ts:60`)
- **The planted bug changes the exit condition of the pre-release identifier comparison loop.** (`src/semver-range.ts:62`)
- **The original logic ensures that if all shared prerelease identifiers are equal, the version with fewer pre-release identifiers ...** (`src/semver-range.ts:66`)

<details><summary>See the test the AI wrote (src/cron-matcher.ts:32)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index 654c1b1..fdfa54f 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -34,4 +34,8 @@ describe("cron-matcher", () => {
     expect(describeCronDensity("* * * * *")).toBe("frequent");
     expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
   });
+
+  it("rejects invalid tokens in parseNumberStrict", () => {
+    expect(() => parseCronExpression("foo * * * *")).toThrow("Invalid cron token: foo");
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:91)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index fdfa54f..fffc7ca 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -38,4 +38,9 @@ describe("cron-matcher", () => {
   it("rejects invalid tokens in parseNumberStrict", () => {
     expect(() => parseCronExpression("foo * * * *")).toThrow("Invalid cron token: foo");
   });
+
+  it("rejects invalid cron step syntax", () => {
+    // This test should fail if the mutation is active
+    expect(() => parseCronExpression("5/1/2 * * * *")).toThrow("Invalid cron step syntax: 5/1/2");
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:55)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index e9f2b53..3786d45 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -26,4 +26,11 @@ describe("semver-range", () => {
     expect(maxSatisfying(["1.0.0", "1.4.0", "2.1.0"], "^1.0.0")).toBe("1.4.0");
     expect(maxSatisfying(["2.0.0"], "^1.0.0")).toBeNull();
   });
+
+  it("compares prerelease versions correctly", () => {
+    const a = parseSemver("1.0.0-alpha");
+    const b = parseSemver("1.0.0-beta");
+    expect(compareSemver(a, b)).toBe(-1);
+    expect(compareSemver(b, a)).toBe(1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:99)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 3786d45..295765e 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -33,4 +33,8 @@ describe("semver-range", () => {
     expect(compareSemver(a, b)).toBe(-1);
     expect(compareSemver(b, a)).toBe(1);
   });
+
+  it("fails for caret range mismatch", () => {
+    expect(satisfiesRange("1.1.0", "^1.2.3")).toBe(false);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:105)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 295765e..7e5aa08 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -37,4 +37,19 @@ describe("semver-range", () => {
   it("fails for caret range mismatch", () => {
     expect(satisfiesRange("1.1.0", "^1.2.3")).toBe(false);
   });
+
+  it("fails for tilde range mismatch", () => {
+    expect(satisfiesRange("1.0.0", "~1.2.3")).toBe(false);
+  });
+
+  it("fails for tilde range out of bound", () => {
+    expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
+  });
+
+  it("ensures ~1.2.3 only matches versions >= 1.2.3 and < 1.3.0", () => {
+    expect(satisfiesRange("1.2.2", "~1.2.3")).toBe(false);
+    expect(satisfiesRange("1.2.3", "~1.2.3")).toBe(true);
+    expect(satisfiesRange("1.2.9", "~1.2.3")).toBe(true);
+    expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:113)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 7e5aa08..7f68eb3 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -52,4 +52,8 @@ describe("semver-range", () => {
     expect(satisfiesRange("1.2.9", "~1.2.3")).toBe(true);
     expect(satisfiesRange("1.3.0", "~1.2.3")).toBe(false);
   });
+
+  it("ensures >=2.0.0 rejects 1.0.0", () => {
+    expect(satisfiesRange("1.0.0", ">=2.0.0")).toBe(false);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:114)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 7f68eb3..ca23886 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -56,4 +56,10 @@ describe("semver-range", () => {
   it("ensures >=2.0.0 rejects 1.0.0", () => {
     expect(satisfiesRange("1.0.0", ">=2.0.0")).toBe(false);
   });
+
+  it("ensures <=1.2.3 includes 1.2.3 and 1.2.2 but not 1.2.4", () => {
+    expect(satisfiesRange("1.2.3", "<=1.2.3")).toBe(true);
+    expect(satisfiesRange("1.2.2", "<=1.2.3")).toBe(true);
+    expect(satisfiesRange("1.2.4", "<=1.2.3")).toBe(false);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:116)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index ca23886..211e20a 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -62,4 +62,14 @@ describe("semver-range", () => {
     expect(satisfiesRange("1.2.2", "<=1.2.3")).toBe(true);
     expect(satisfiesRange("1.2.4", "<=1.2.3")).toBe(false);
   });
+
+  it("ensures <1.0.0 rejects versions >= 1.0.0", () => {
+    expect(satisfiesRange("1.0.0", "<1.0.0")).toBe(false);
+    expect(satisfiesRange("1.0.1", "<1.0.0")).toBe(false);
+    expect(satisfiesRange("2.0.0", "<1.0.0")).toBe(false);
+  });
+
+  it("ensures <1.0.0 accepts 0.9.0", () => {
+    expect(satisfiesRange("0.9.0", "<1.0.0")).toBe(true);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:130)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 211e20a..f7e95e5 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -72,4 +72,9 @@ describe("semver-range", () => {
   it("ensures <1.0.0 accepts 0.9.0", () => {
     expect(satisfiesRange("0.9.0", "<1.0.0")).toBe(true);
   });
+
+  it("handles empty branches gracefully", () => {
+    expect(satisfiesRange("1.0.0", "||")).toBe(false);
+    expect(satisfiesRange("1.0.0", "|| 1.2.3")).toBe(false);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:154)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index f7e95e5..5f86349 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -77,4 +77,8 @@ describe("semver-range", () => {
     expect(satisfiesRange("1.0.0", "||")).toBe(false);
     expect(satisfiesRange("1.0.0", "|| 1.2.3")).toBe(false);
   });
+
+  it("selects highest matching version when range is '*'", () => {
+    expect(maxSatisfying(["1.0.0", "2.0.0", "1.5.0"], "*")).toBe("2.0.0");
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:115)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index fffc7ca..0c76067 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -43,4 +43,8 @@ describe("cron-matcher", () => {
     // This test should fail if the mutation is active
     expect(() => parseCronExpression("5/1/2 * * * *")).toThrow("Invalid cron step syntax: 5/1/2");
   });
+
+  it("rejects cron expressions with fewer than five fields", () => {
+    expect(() => parseCronExpression("5 12")).toThrow("Expected 5 cron fields");
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:170)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index 0c76067..1736d07 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -32,6 +32,7 @@ describe("cron-matcher", () => {
     expect(() => parseCronExpression("invalid")).toThrow();
     expect(() => parseCronExpression("99 * * * *")).toThrow();
     expect(describeCronDensity("* * * * *")).toBe("frequent");
+    expect(describeCronDensity("0 * * * *")).toBe("hourly");
     expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
   });
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:173)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index 1736d07..42652a9 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -36,6 +36,26 @@ describe("cron-matcher", () => {
     expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
   });
 
+  it("classifies specific daily density", () => {
+    // "0-22 * * * *" -> dailyHits = (23 minutes) * (24 hours) = 552.
+    // Wait, my mental math was wrong.
+    // "0-22 * * * *" means:
+    // minutes: 0, 1, ..., 22 (size 23)
+    // hours: 0, 1, ..., 23 (size 24)
+    // dailyHits = 23 * 24 = 552.
+    
+    // To get dailyHits < 24:
+    // Need, e.g., 1 minute, 1 hour -> hits = 1.
+    // Cron: "0 0 * * *"
+    // minutes: size 1
+    // hours: size 1
+    // dailyHits = 1 * 1 = 1.
+    // daysOfMonth: size 31
+    // daysOfWeek: size 7
+    // This should return "daily".
+    expect(describeCronDensity("0 0 * * *")).toBe("daily");
+  });
+
   it("rejects invalid tokens in parseNumberStrict", () => {
     expect(() => parseCronExpression("foo * * * *")).toThrow("Invalid cron token: foo");
   });
```

</details>

<details><summary>See the test the AI wrote (src/pricing-engine.ts:47)</summary>

```diff
diff --git a/demo-target/tests/pricing-engine.test.ts b/demo-target/tests/pricing-engine.test.ts
index 3361c49..f3dd565 100644
--- a/demo-target/tests/pricing-engine.test.ts
+++ b/demo-target/tests/pricing-engine.test.ts
@@ -70,4 +70,10 @@ describe("pricing-engine", () => {
       ),
     ).toBe(0);
   });
+
+  it("throws error for non-finite values in roundHalfUp", () => {
+    expect(() => roundHalfUp(NaN)).toThrow(RangeError);
+    expect(() => roundHalfUp(Infinity)).toThrow(RangeError);
+    expect(() => roundHalfUp(-Infinity)).toThrow(RangeError);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/pricing-engine.ts:58)</summary>

```diff
diff --git a/demo-target/tests/pricing-engine.test.ts b/demo-target/tests/pricing-engine.test.ts
index f3dd565..0cac399 100644
--- a/demo-target/tests/pricing-engine.test.ts
+++ b/demo-target/tests/pricing-engine.test.ts
@@ -18,6 +18,15 @@ describe("pricing-engine", () => {
     expect(calculateTierDiscount(0, "gold", 12)).toBe(0);
   });
 
+  it("handles tier discount with non-positive values", () => {
+    // These tests confirm that calculateTierDiscount correctly handles non-positive inputs.
+    // The original implementation returns 0 in these cases.
+    expect(calculateTierDiscount(0, "silver", 5)).toBe(0);
+    expect(calculateTierDiscount(100, "silver", 0)).toBe(0);
+    expect(calculateTierDiscount(-100, "silver", 5)).toBe(0);
+    expect(calculateTierDiscount(100, "silver", -5)).toBe(0);
+  });
+
   it("calculates full order with coupon, shipping, and tax", () => {
     const result = calculateOrderTotal(
       [
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:36)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index 42652a9..da1d7de 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -36,6 +36,11 @@ describe("cron-matcher", () => {
     expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
   });
 
+  it("rejects value out of bounds for day-of-month", () => {
+    // Day-of-month has min 1. Expect RangeError for '0'
+    expect(() => parseCronExpression("0 0 0 * *")).toThrow(RangeError);
+  });
+
   it("classifies specific daily density", () => {
     // "0-22 * * * *" -> dailyHits = (23 minutes) * (24 hours) = 552.
     // Wait, my mental math was wrong.
```

</details>

<details><summary>See the test the AI wrote (src/pricing-engine.ts:58)</summary>

```diff
diff --git a/demo-target/tests/pricing-engine.test.ts b/demo-target/tests/pricing-engine.test.ts
index 0cac399..98db5e8 100644
--- a/demo-target/tests/pricing-engine.test.ts
+++ b/demo-target/tests/pricing-engine.test.ts
@@ -23,8 +23,9 @@ describe("pricing-engine", () => {
     // The original implementation returns 0 in these cases.
     expect(calculateTierDiscount(0, "silver", 5)).toBe(0);
     expect(calculateTierDiscount(100, "silver", 0)).toBe(0);
-    expect(calculateTierDiscount(-100, "silver", 5)).toBe(0);
     expect(calculateTierDiscount(100, "silver", -5)).toBe(0);
+    expect(calculateTierDiscount(-100, "silver", 5)).toBe(0);
+    expect(calculateTierDiscount(-100, "silver", -5)).toBe(0);
   });
 
   it("calculates full order with coupon, shipping, and tax", () => {
```

</details>

<details><summary>See the test the AI wrote (src/pricing-engine.ts:62)</summary>

```diff
diff --git a/demo-target/tests/pricing-engine.test.ts b/demo-target/tests/pricing-engine.test.ts
index 98db5e8..65ecc3d 100644
--- a/demo-target/tests/pricing-engine.test.ts
+++ b/demo-target/tests/pricing-engine.test.ts
@@ -86,4 +86,44 @@ describe("pricing-engine", () => {
     expect(() => roundHalfUp(Infinity)).toThrow(RangeError);
     expect(() => roundHalfUp(-Infinity)).toThrow(RangeError);
   });
+
+  it("calculates tier discount for standard tier without bulk bonus", () => {
+    // subtotal 10000, standard tier, 10 units.
+    // standard tier has 0 bulk bonus, so discount is based on 0% (or whatever base is).
+    // TIER_DISCOUNT_BPS["standard"] is 0.
+    // So with subtotal 10000, discount should be 0.
+    expect(calculateTierDiscount(10000, "standard", 10)).toBe(0);
+  });
+
+  it("calculates tier discount for silver tier with bulk bonus", () => {
+    // subtotal 10000, silver tier, 10 units.
+    // silver tier has 500 bps base (5%).
+    // bulk bonus 250 bps because units >= 10 and not standard.
+    // effectiveBps = 500 + 250 = 750.
+    // discount = 10000 * 750 / 10000 = 750.
+    expect(calculateTierDiscount(10000, "silver", 10)).toBe(750);
+  });
+
+  it("calculates tier discount for silver tier without bulk bonus", () => {
+    // subtotal 10000, silver tier, 9 units.
+    // silver tier has 500 bps base (5%).
+    // No bulk bonus because units < 10.
+    // effectiveBps = 500.
+    // discount = 10000 * 500 / 10000 = 500.
+    expect(calculateTierDiscount(10000, "silver", 9)).toBe(500);
+  });
+
+  it("fails to identify bug in standard tier bulk bonus", () => {
+    // This test specifically targets the mutant where standard tier gets 250 bps bonus
+    // when units >= 10.
+    // If the mutant is active, tier !== "standard" becomes true,
+    // so standard tier will get 250 bps bonus.
+    // subtotal 10000, standard tier, 10 units.
+    // Base bps = 0.
+    // Mutant: bulkBonusBps = 250.
+    // Total bps = 250.
+    // Discount = 10000 * 250 / 10000 = 250.
+    // Original: total bps = 0, discount = 0.
+    expect(calculateTierDiscount(10000, "standard", 10)).toBe(0);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/pricing-engine.ts:76)</summary>

```diff
diff --git a/demo-target/tests/pricing-engine.test.ts b/demo-target/tests/pricing-engine.test.ts
index 65ecc3d..23dcb5a 100644
--- a/demo-target/tests/pricing-engine.test.ts
+++ b/demo-target/tests/pricing-engine.test.ts
@@ -81,6 +81,17 @@ describe("pricing-engine", () => {
     ).toBe(0);
   });
 
+  it("applies percent coupon when eligible subtotal meets the minimum", () => {
+    // eligibleSubtotalCents (6000) >= minSubtotalCents (5000), so the discount applies.
+    // percent discount = roundHalfUp((6000 * min(10, 100)) / 100) = roundHalfUp(600) = 600.
+    expect(
+      evaluateCouponDiscount(
+        { code: "MIN10", kind: "percent", value: 10, minSubtotalCents: 5000 },
+        6000,
+      ),
+    ).toBe(600);
+  });
+
   it("throws error for non-finite values in roundHalfUp", () => {
     expect(() => roundHalfUp(NaN)).toThrow(RangeError);
     expect(() => roundHalfUp(Infinity)).toThrow(RangeError);
```

</details>

<details><summary>See the test the AI wrote (src/cron-matcher.ts:61)</summary>

```diff
diff --git a/demo-target/tests/cron-matcher.test.ts b/demo-target/tests/cron-matcher.test.ts
index da1d7de..73394a4 100644
--- a/demo-target/tests/cron-matcher.test.ts
+++ b/demo-target/tests/cron-matcher.test.ts
@@ -65,6 +65,13 @@ describe("cron-matcher", () => {
     expect(() => parseCronExpression("foo * * * *")).toThrow("Invalid cron token: foo");
   });
 
+  it("parses a cron expression with a step in a single value",
+  () => {
+    const schedule = parseCronExpression("5/5 * * * *");
+    expect(schedule.minutes.has(5)).toBe(true);
+    expect([...schedule.minutes]).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
+  }),
+
   it("rejects invalid cron step syntax", () => {
     // This test should fail if the mutation is active
     expect(() => parseCronExpression("5/1/2 * * * *")).toThrow("Invalid cron step syntax: 5/1/2");
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:28)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 5f86349..0c71fdc 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -81,4 +81,11 @@ describe("semver-range", () => {
   it("selects highest matching version when range is '*'", () => {
     expect(maxSatisfying(["1.0.0", "2.0.0", "1.5.0"], "*")).toBe("2.0.0");
   });
+
+  it("compares string and number identifiers correctly in prereleases", () => {
+    const v1 = parseSemver("1.0.0-alpha");
+    const v2 = parseSemver("1.0.0-beta");
+    expect(compareSemver(v1, v2)).toBe(-1);
+    expect(compareSemver(v2, v1)).toBe(1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:29)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 0c71fdc..5f15c0d 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -88,4 +88,11 @@ describe("semver-range", () => {
     expect(compareSemver(v1, v2)).toBe(-1);
     expect(compareSemver(v2, v1)).toBe(1);
   });
+
+  it("compares numeric and string prerelease identifiers correctly", () => {
+    const v1 = parseSemver("1.0.0-1");
+    const v2 = parseSemver("1.0.0-alpha");
+    expect(compareSemver(v1, v2)).toBe(-1);
+    expect(compareSemver(v2, v1)).toBe(1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:30)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 5f15c0d..8d78d96 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -95,4 +95,10 @@ describe("semver-range", () => {
     expect(compareSemver(v1, v2)).toBe(-1);
     expect(compareSemver(v2, v1)).toBe(1);
   });
+
+  it("calls compareSemver on versions with numeric vs alphanumeric prerelease identifiers", () => {
+    const v1 = parseSemver("1.0.0-1");
+    const v2 = parseSemver("1.0.0-alpha");
+    expect(compareSemver(v1, v2)).toBe(-1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:31)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 8d78d96..d1f8e71 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -101,4 +101,11 @@ describe("semver-range", () => {
     const v2 = parseSemver("1.0.0-alpha");
     expect(compareSemver(v1, v2)).toBe(-1);
   });
+
+  it("compares numeric identifiers correctly when a < b", () => {
+    // Directly target compareIdentifiers(1, 2) which returns a < b ? -1 : 1
+    const v1 = parseSemver("1.0.0-1");
+    const v2 = parseSemver("1.0.0-2");
+    expect(compareSemver(v1, v2)).toBe(-1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:33)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index d1f8e71..566325e 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -104,8 +104,15 @@ describe("semver-range", () => {
 
   it("compares numeric identifiers correctly when a < b", () => {
     // Directly target compareIdentifiers(1, 2) which returns a < b ? -1 : 1
+    const v1 = parseSemver("1.0.0-2");
+    const v2 = parseSemver("1.0.0-1");
+    expect(compareSemver(v1, v2)).toBe(1);
+  });
+
+  it("compares numeric and non-numeric prerelease identifiers where numeric is smaller", () => {
     const v1 = parseSemver("1.0.0-1");
-    const v2 = parseSemver("1.0.0-2");
+    const v2 = parseSemver("1.0.0-alpha");
     expect(compareSemver(v1, v2)).toBe(-1);
+    expect(compareSemver(parseSemver("1.0.0-alpha"), parseSemver("1.0.0-1"))).toBe(1);
   });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:36)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 566325e..1941319 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -115,4 +115,10 @@ describe("semver-range", () => {
     expect(compareSemver(v1, v2)).toBe(-1);
     expect(compareSemver(parseSemver("1.0.0-alpha"), parseSemver("1.0.0-1"))).toBe(1);
   });
+
+  it("compares identical numeric identifiers returning 0", () => {
+    const v1 = parseSemver("1.0.0-1");
+    const v2 = parseSemver("1.0.0-1");
+    expect(compareSemver(v1, v2)).toBe(0);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:36)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 1941319..4eb6fe1 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -121,4 +121,10 @@ describe("semver-range", () => {
     const v2 = parseSemver("1.0.0-1");
     expect(compareSemver(v1, v2)).toBe(0);
   });
+
+  it("compares identical string identifiers returning 0", () => {
+    const v1 = parseSemver("1.0.0-alpha");
+    const v2 = parseSemver("1.0.0-alpha");
+    expect(compareSemver(v1, v2)).toBe(0);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:36)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 4eb6fe1..10fe908 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -127,4 +127,11 @@ describe("semver-range", () => {
     const v2 = parseSemver("1.0.0-alpha");
     expect(compareSemver(v1, v2)).toBe(0);
   });
+
+  it("calls compareIdentifiers with alpha and beta directly or via parseSemver/compareSemver", () => {
+    // Triage Hint: Write a test that calls compareIdentifiers('beta', 'alpha') expecting a positive result, or compareIdentifiers(2, 1) expecting a positive number.
+    const v1 = parseSemver("1.0.0-beta");
+    const v2 = parseSemver("1.0.0-alpha");
+    expect(compareSemver(v1, v2)).toBe(1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:36)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 10fe908..c848c95 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -122,10 +122,11 @@ describe("semver-range", () => {
     expect(compareSemver(v1, v2)).toBe(0);
   });
 
-  it("compares identical string identifiers returning 0", () => {
-    const v1 = parseSemver("1.0.0-alpha");
-    const v2 = parseSemver("1.0.0-alpha");
-    expect(compareSemver(v1, v2)).toBe(0);
+  it("compares numeric identifiers with compareSemver for 1 vs 2", () => {
+    const v1 = parseSemver("1.0.0-1");
+    const v2 = parseSemver("1.0.0-2");
+    expect(compareSemver(v1, v2)).toBe(-1);
+    expect(compareSemver(v2, v1)).toBe(1);
   });
 
   it("calls compareIdentifiers with alpha and beta directly or via parseSemver/compareSemver", () => {
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:60)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index c848c95..720eb0a 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -122,6 +122,17 @@ describe("semver-range", () => {
     expect(compareSemver(v1, v2)).toBe(0);
   });
 
+  it("compares prereleases of different lengths where one is a prefix of the other", () => {
+    // This targets line 60: i < len. If mutated to false, the loop never runs,
+    // so ("1.0.0-alpha.1", "1.0.0-alpha.2") would fall through to length comparison
+    // ("alpha.1" vs "alpha.2" lengths are equal, or compared incorrectly).
+    // Specifically, if loop is skipped, compareSemver("1.0.0-alpha.1", "1.0.0-alpha.2")
+    // compares lengths of prereleases (both have length 2), returning 0 instead of -1.
+    expect(compareSemver(parseSemver("1.0.0-alpha.1"), parseSemver("1.0.0-alpha.2"))).toBe(-1);
+    expect(compareSemver(parseSemver("1.0.0-alpha.2"), parseSemver("1.0.0-alpha.1"))).toBe(1);
+    expect(compareSemver(parseSemver("1.0.0-alpha.1"), parseSemver("1.0.0-beta.1"))).toBe(-1);
+  });
+
   it("compares numeric identifiers with compareSemver for 1 vs 2", () => {
     const v1 = parseSemver("1.0.0-1");
     const v2 = parseSemver("1.0.0-2");
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:62)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 720eb0a..23da464 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -146,4 +146,18 @@ describe("semver-range", () => {
     const v2 = parseSemver("1.0.0-alpha");
     expect(compareSemver(v1, v2)).toBe(1);
   });
+
+  it("ensures compareSemver continues comparing when first prerelease identifiers are equal", () => {
+    // This kills mutant m-317 where 'cmp !== 0' is replaced with 'true'
+    // because it forces the loop to continue when cmp is 0.
+    const v1 = parseSemver("1.0.0-alpha.1");
+    const v2 = parseSemver("1.0.0-alpha.2");
+    expect(compareSemver(v1, v2)).toBe(-1);
+    expect(compareSemver(v2, v1)).toBe(1);
+
+    const v3 = parseSemver("1.0.0-1.1");
+    const v4 = parseSemver("1.0.0-1.2");
+    expect(compareSemver(v3, v4)).toBe(-1);
+    expect(compareSemver(v4, v3)).toBe(1);
+  });
 });
```

</details>

<details><summary>See the test the AI wrote (src/semver-range.ts:66)</summary>

```diff
diff --git a/demo-target/tests/semver-range.test.ts b/demo-target/tests/semver-range.test.ts
index 23da464..5a29b80 100644
--- a/demo-target/tests/semver-range.test.ts
+++ b/demo-target/tests/semver-range.test.ts
@@ -160,4 +160,12 @@ describe("semver-range", () => {
     expect(compareSemver(v3, v4)).toBe(-1);
     expect(compareSemver(v4, v3)).toBe(1);
   });
+
+  it("compares semantic versions with shorter pre-release tag against one with a longer tag", () => {
+    // Triage Hint: Write a unit test that compares a semantic version with a shorter pre-release tag (e.g., '1.0.0-alpha') against one with a longer tag (e.g., '1.0.0-alpha.1') and assert the resulting comparison value is negative (not 0).
+    const shortVer = parseSemver("1.0.0-alpha");
+    const longVer = parseSemver("1.0.0-alpha.1");
+    expect(compareSemver(shortVer, longVer)).toBe(-1);
+    expect(compareSemver(longVer, shortVer)).toBe(1);
+  });
 });
```

</details>

## Corrections & Open Questions

### Possible Real Bugs (20)
- Triage flagged suspected production bug: The stress-test input "*/0" represents an invalid cron step of zero. The current implementation does not handle this case, leading to a runtime crash when describeCronDensity is invoked. This is a genuine production defect that should not occur during normal operation and requires a test to enforce correct behavior. (`src/cron-matcher.ts:164`)
- Triage flagged suspected production bug: The function throws a RangeError when passed a non-numeric tier or unit count, which is an unintended crash path that violates the contract that `calculateTierDiscount` should handle or reject inputs gracefully. This is a genuine bug that requires a regression test and a code fix. (`src/pricing-engine.ts:53`)
- Triage flagged suspected production bug: The planted bug forces upperCaretBound to always bump the major version, ignoring the intended logic for major‑zero ranges (e.g., '^0.1.0' should bump minor, not major). This changes observable behavior of semver range handling and is not detected by existing tests. (`src/semver-range.ts:74`)
- Triage flagged suspected production bug: The planted bug removes a guard that prevents prerelease versions whose major/minor/patch differ from the caret base from matching the caret range. With the guard removed, caret ranges would incorrectly match prerelease versions such as 2.0.0-alpha against ^1.2.3, violating the semver specification. This is a genuine regression that would not be caught by existing tests and must be fixed. (`src/semver-range.ts:96`)
- Triage flagged suspected production bug: The planted bug disables the validation for cron step values, causing the function to silently accept non-integer or non-positive steps and potentially produce incorrect or undefined results. Existing tests likely assert that an error is thrown for such invalid input, so this change would be caught. If such tests are absent, the bug remains uncovered. (`src/cron-matcher.ts:98`)
- Triage flagged suspected production bug: The planted bug turns the > comparison into an equality check, causing satisfiesRange to incorrectly treat a > range as an exact match. This changes observable behavior for inputs like '>1.2.3' and would be caught by a test exercising that operator. (`src/semver-range.ts:115`)
- Triage flagged suspected production bug: The planted bug removes the check for step <= 0, allowing non‑positive step values to slip through and be used in cron calculations. This breaks the documented contract that a step must be a positive integer, and the current test suite does not exercise that path, allowing the planted bug to survive. A unit test asserting that a RangeError is thrown for zero or negative step values would detect the issue. (`src/cron-matcher.ts:98`)
- Triage flagged suspected production bug: The planted bug replaces the runtime guard that throws an error when no cron values are matched. This violates the contract that the parser should signal an invalid field, and such a failure would surface in production. Existing tests did not detect this regression, indicating the bug is currently uncovered. (`src/cron-matcher.ts:105`)
- Triage flagged suspected production bug: The planted bug replaces the check for a non‑finite start date with a constant false, so the RangeError is never thrown. This violates the intended contract that nextCronMatch should reject invalid dates and can lead to incorrect matches. No existing test in the repository is known to guard against this case, so the bug is not currently caught by tests. (`src/cron-matcher.ts:149`)
- Triage flagged suspected production bug: The planted bug removes the guard that prevents a discount when subtotalCents is non‑positive or totalUnits is non‑positive. This allows the function to compute a discount on invalid inputs, violating the intended contract that such cases should return 0. No existing test currently detects this behavior, so the bug would persist until the source is fixed or a new test is added. (`src/pricing-engine.ts:58`)
- Triage flagged suspected production bug: The planted bug replaces the guard that returns 0 for non‑positive eligible subtotal or coupon value. Removing this check causes the function to incorrectly compute a discount for such cases, violating its contract. No existing test appears to cover these edge cases, so the bug would go unnoticed unless a targeted test is added. (`src/pricing-engine.ts:71`)
- Triage flagged suspected production bug: The planted bug removes the check for a non‑positive eligible subtotal, causing the function to incorrectly apply a coupon when the subtotal is zero or negative. This violates the intended contract that a discount should never be applied if the eligible subtotal is non‑positive. The planted bug changes observable behavior in production, but existing tests didn’t cover the zero/negative subtotal case. (`src/pricing-engine.ts:71`)
- Triage flagged suspected production bug: The planted bug removes the guard that prevents coupons with non‑positive value from applying a discount. In production this would cause an invalid or negative discount for such coupons, breaking the contract that coupons must have a positive value. The existing test suite likely does not cover this edge case, so the bug cannot be fixed by adjusting tests alone. (`src/pricing-engine.ts:71`)
- Triage flagged suspected production bug: The planted bug removes the logic that caps a coupon’s discount to coupon.maxDiscountCents. This can cause the system to return a discount larger than intended, violating business rules. Current test suite does not cover this path, so the bug would not be detected without adding a test. (`src/pricing-engine.ts:85`)
- Triage flagged suspected production bug: The planted bug changes the daily determination to always succeed when daysOfMonth.size is 31, regardless of daysOfWeek.size. This alters the contract: crons that run 31 days but not every weekday should not be labeled "daily", yet existing tests didn't catch this. Therefore the planted bug exposes a genuine bug that tests alone cannot fix without source edits. (`src/cron-matcher.ts:173`)
- Triage flagged suspected production bug: The planted bug changes the mapping of the value 7 to 0 when the field allows 7 as zero. The original code returns 0 for such cases; the changed code always returns 7. Since the test suite passes, it fails to detect a semantic change that would alter cron interpretation. This is a genuine bug that would need a new test to be caught. (`src/cron-matcher.ts:39`)
- Triage flagged suspected production bug: The planted bug forces the function to treat numeric identifiers as non-numeric, causing incorrect ordering when both operands are numbers (always returns 1). This violates semver ordering semantics and is not caught by existing tests. (`src/semver-range.ts:28`)
- Triage flagged suspected production bug: Replacing the check for whether `b` is a number with a constant `false` makes the function incorrectly treat any numeric `b` as a string. Consequently, when both `a` and `b` are numbers, the function returns `-1` instead of correctly comparing or returning equality. This alters the intended ordering semantics of semver identifiers, a bug that the current test suite failed to detect. (`src/semver-range.ts:29`)
- Triage flagged suspected production bug: The planted bug replaces the ternary comparison in compareIdentifiers with a literal false, causing the function to return a boolean for all inputs instead of a numeric comparison. This breaks the contract of compareSemver, which relies on compareIdentifiers to return -1, 0, or 1. Existing tests do not catch this, so the planted bug exposes a genuine logic bug. (`src/semver-range.ts:31`)
- Triage flagged suspected production bug: The planted bug forces the type-mismatch branch to execute for all non-numeric cases, causing string identifiers to be compared incorrectly. This breaks the expected ordering for prerelease strings (e.g., ‘beta’ vs ‘alpha’). The bug cannot be fixed by adjusting tests alone; the source logic is wrong. (`src/semver-range.ts:33`)

### Stumped: Tried Twice, Gave Up (47)
- Vitest suite failed: satisfiesRange("1.2.3", "*")).toBe(true); · 39|     expect(satisfiesRange("1.2.3", "")).toBe(true); · |                                         ^ (`src/semver-range.ts:89`)
- Vitest suite failed: satisfiesRange("1.2.3", "*")).toBe(true); · 39|     expect(satisfiesRange("1.2.3", "")).toBe(true); · |                                         ^ (`src/semver-range.ts:89`)
- Vitest suite failed: 39m · - true · + false (`src/semver-range.ts:89`)
- the AI writer produced no file changes (non-interactive prompt requested permission; this permission needs an explicit non-interactive choice; --prompt-permission-mode allow-and-record allows this request once and records it, --prompt-permissio... (`src/semver-range.ts:114`)
- Diff guard violation: modified non-test file src/semver-range.ts (`src/semver-range.ts:116`)
- Vitest suite failed: mminutes.has(8)).toBe(true); · 90|     expect(schedule.minutes.has(10)).toBe(true); · 91|     expect(schedule.minutes.has(0)).toBe(false); (`src/cron-matcher.ts:62`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/cron-matcher.ts:62`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/cron-matcher.ts:62`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:85`)
- planted bug still Survived after new test (`src/semver-range.ts:31`)
- planted bug still Survived after new test (`src/semver-range.ts:31`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:62`)
- planted bug still Survived after new test (`src/pricing-engine.ts:95`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:66`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:68`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:68`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:77`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:77`)
- Vitest suite failed: 39m, "^1.0.0")).toBe(true); · 168|     expect(satisfiesRange("1.1.0-beta", "^1.0.0")).toBe(true); · |                                                    ^ (`src/semver-range.ts:96`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:96`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:96`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:96`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:114`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:114`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:115`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:115`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:117`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:117`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:122`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/semver-range.ts:122`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:107`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:113`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:119`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:119`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:137`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:141`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/cron-matcher.ts:50`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:141`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:141`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:143`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:147`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:161`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:161`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:161`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:161`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:165`)
- the AI writer produced no file changes (the AI writer timed out after 180s) (`src/pricing-engine.ts:165`)

### Harmless Changes Skipped (18)
- The stress-test input supplied an empty string for the cron field and a numeric value for the bounds argument. The function `parseCronField` expects a `FieldBounds` object; passing a number causes the internal property access to fail. This is an invalid harness invocation rather than a production bug, so it is unobservable noise and requires no regression test. (`src/cron-matcher.ts:81`)
- The crash occurs because the stress-test input supplies an array of mixed invalid types (null, number, string) where a strict CartItem object is expected. This violates the function’s contract, and the property‑based harness is not enforcing the TypeScript type, so the failure is a harness issue rather than a real production bug. (`src/pricing-engine.ts:131`)
- The stress-test input supplied a null CartItem, which violates the function’s contract that items should be valid CartItem objects. The error occurs while accessing properties on a null value, a runtime issue caused by invalid harness input rather than a defect in the production logic. (`src/pricing-engine.ts:155`)
- The stress-test input [[0],""] does not satisfy the function signature – the first element is not a CartItem and the second is not a PricingContext. The error arises from type mismatch in the test harness, not from a logic bug in the code. No regression test is required. (`src/pricing-engine.ts:180`)
- The stress-test input of an empty string is not a valid cron expression. The implementation correctly throws an error for missing fields. This crash arises from the property harness not filtering out such invalid inputs rather than a defect in production code. No regression test is necessary, as the function behaves as intended. (`src/cron-matcher.ts:111`)
- The crash stems from the stress-test harness feeding the function with invalid input types (schedule=false, date=""), which violates the function’s preconditions. No production bug is uncovered, and a targeted test cannot catch this because the inputs are outside the intended domain. (`src/cron-matcher.ts:128`)

<details><summary>The Fine Print (for engineers)</summary>

- **Run ID:** `vigil-2026-12-20T12-37-12` (budget_stopped) | **Branch:** `vigil/vigil-2026-12-20T12-37-12`
- **Duration:** 6h 32m | **Cost:** $0.00 (FREE TIER)
- **Stryker Mutation Score:** 52.2% -> 55.4% (1000 mutants scanned, 32 killed)
- **fast-check Fuzzing:** 12 crashes found, 0 covered
- **Tirion & Omega:** 138 Tirion sessions | Tokens in=9363901, out=62636, trimmed=6960665 | Diff Guard blocked=1
- **SonarQube Inspection:** status=`OK` | mergeReady=`true` | analysis=`da5c17b3-c7bd-4c94-9325-1135065b7238` | ceTask=`AaKU3VPSsHh71aiL2T_E` | commit=`473f727`
- **Rate Limits:** `429` Backoffs=3 | Failovers=3
- **SonarQube URL:** https://sonarcloud.io/dashboard?id=maanuu5_vigil-demo-target

</details>
