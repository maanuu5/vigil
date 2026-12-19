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
    // '*' in minutes/hours implies daily, but this is frequent because 60*24 > 96
    expect(describeCronDensity("* * * * *")).toBe("frequent");
    expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
  });

  it("classifies cron density correctly as hourly", () => {
    // 24 hits per day (e.g., '0 * * * *' -> 1 min per hour * 24 hours = 24 hits/day)
    expect(describeCronDensity("0 * * * *")).toBe("hourly");
  });

  it("classifies cron density correctly as daily", () => {
    // 1 * 1 = 1 hit/day which is < 24 (hourly) and not frequent, so it should be daily
    expect(describeCronDensity("0 0 1-31 1-12 0-6")).toBe("daily");
  });

  it("classifies cron density correctly as sparse when not covering all days", () => {
    expect(describeCronDensity("0 0 * * 1")).toBe("sparse");
  });

  it("throws RangeError for invalid start date in nextCronMatch", () => {
    expect(() => nextCronMatch("* * * * *", new Date(NaN))).toThrow(RangeError);
  });

  it("rejects invalid tokens in cron fields", () => {
    expect(() => parseCronExpression("abc * * * *")).toThrow("Invalid cron token: abc");
  });

  it("rejects invalid step syntax", () => {
    expect(() => parseCronExpression("1/2/3 * * * *")).toThrow("Invalid cron step syntax: 1/2/3");
    expect(() => parseCronExpression("*/0 * * * *")).toThrow(RangeError);
    expect(() => parseCronExpression("*/-1 * * * *")).toThrow(RangeError);
  });

  it("rejects invalid number of cron fields", () => {
    expect(() => parseCronExpression("1 2 3 4")).toThrow("Expected 5 cron fields, got 4");
    expect(() => parseCronExpression("1 2 3 4 5 6")).toThrow("Expected 5 cron fields, got 6");
  });

  it("handles cron expressions with step values for single segment", () => {
    const schedule = parseCronExpression("*/20 * * * *");
    expect([...schedule.minutes]).toEqual([0, 20, 40]);

    const schedule2 = parseCronExpression("5/20 * * * *");
    expect([...schedule2.minutes]).toEqual([5, 25, 45]);
  });

  it("converts 7 to 0 for days of week", () => {
    const schedule = parseCronExpression("* * * * 7");
    expect(schedule.daysOfWeek.has(0)).toBe(true);
    expect(schedule.daysOfWeek.has(7)).toBe(false);
  });
});
