import { describe, expect, it } from "vitest";
import {
  describeCronDensity,
  matchesCron,
  nextCronMatch,
  parseCronExpression,
} from "../src/cron-matcher.js";

describe("cron-matcher", () => {
  it("parses standard and macro cron expressions", () => {
    const hourly = parseCronExpression("@hourly");
    expect(hourly.minutes.has(0)).toBe(true);
    expect(hourly.hours.size).toBe(24);

    const custom = parseCronExpression("*/15 9-17 * * 1-5");
    expect([...custom.minutes]).toEqual([0, 15, 30, 45]);
    expect(custom.hours.has(9)).toBe(true);
    expect(custom.hours.has(17)).toBe(true);
    expect(custom.daysOfWeek.has(5)).toBe(true);
  });

  it("matches dates and finds the next occurrence", () => {
    const schedule = parseCronExpression("30 14 * * *");
    expect(matchesCron(schedule, new Date("2026-12-17T14:30:00Z"))).toBe(true);
    expect(matchesCron(schedule, new Date("2026-12-17T14:31:00Z"))).toBe(false);

    const next = nextCronMatch("0 15 * * *", new Date("2026-12-17T14:40:00Z"));
    expect(next?.toISOString()).toBe("2026-12-17T15:00:00.000Z");
  });

  it("rejects invalid cron fields and classifies density", () => {
    expect(() => parseCronExpression("invalid")).toThrow();
    expect(() => parseCronExpression("99 * * * *")).toThrow();
    expect(() => parseCronExpression("NaN * * * *")).toThrow();
    expect(() => parseCronExpression("*/NaN * * * *")).toThrow();
    expect(() => parseCronExpression("*/0 * * * *")).toThrow(RangeError);
    expect(() => parseCronExpression("*/-5 * * * *")).toThrow(RangeError);
    expect(() => parseCronExpression("*/2/3 * * * *")).toThrow("Invalid cron step syntax: */2/3");
    expect(() => parseCronExpression("abc * * * *")).toThrow("Invalid cron token: abc");
    expect(() => parseCronExpression("* * * *")).toThrow("Expected 5 cron fields, got 4");
    expect(() => parseCronExpression("* * * * * *")).toThrow("Expected 5 cron fields, got 6");
    expect(() => describeCronDensity("")).toThrow();
    expect(describeCronDensity("* * * * *")).toBe("frequent");
    expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
  });

  it("classifies hourly density correctly at exactly 24 daily hits", () => {
    // 2 minutes * 12 hours = 24 daily hits
    expect(describeCronDensity("0,30 0,2,4,6,8,10,12,14,16,18,20,22 * * *")).toBe("hourly");
  });

  it("classifies daily density correctly when dailyHits < 24 and daysOfMonth/daysOfWeek are full size", () => {
    // "0 0 * * *" has dailyHits = 1 (< 24), daysOfMonth.size = 31, daysOfWeek.size = 7 -> returns "daily"
    expect(describeCronDensity("0 0 * * *")).toBe("daily");
  });


  it("handles invalid schedule or date inputs gracefully in matchesCron", () => {
    const schedule = parseCronExpression("* * * * *");
    // Shrunk fuzz input [false, null] or non-standard / invalid date or schedule structure
    expect(() => matchesCron(schedule, new Date(NaN))).not.toThrow();
    expect(matchesCron(schedule, new Date(NaN))).toBe(false);
    expect(() => matchesCron({} as any, new Date())).toThrow();
  });

  it("handles invalid inputs in nextCronMatch", () => {
    expect(() => nextCronMatch("", new Date(), 10)).toThrow();
    expect(() => nextCronMatch("* * * * *", null as any, 10)).toThrow();
    expect(() => nextCronMatch("* * * * *", new Date(NaN), 10)).toThrow("Invalid start date");
  });

  it("handles 'value/step' syntax correctly", () => {
    const schedule = parseCronExpression("5/20 * * * *");
    expect([...schedule.minutes]).toEqual([5, 25, 45]);
  });
});
