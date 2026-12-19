import { describe, expect, it } from "vitest";
import { parseCronExpression } from "../src/cron-matcher.js";

describe("cron-matcher-mutation", () => {
  it("verifies 7 is not treated as 0 in fields without allowSevenAsZero", () => {
    // daysOfMonth has min: 1, max: 31, no allowSevenAsZero
    const schedule = parseCronExpression("* * 6-8 * *");
    // With the mutation `bounds.allowSevenAsZero && v === 7 ? 0 : v` becomes `true ? 0 : v` which is `0`.
    // So 7 is replaced by 0.
    // If the mutation is active, the set will contain 0 instead of 7.
    expect(schedule.daysOfMonth.has(7)).toBe(true);
    expect(schedule.daysOfMonth.has(0)).toBe(false);
  });
});
