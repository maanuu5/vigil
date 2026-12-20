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
    expect(describeCronDensity("* * * * *")).toBe("frequent");
    expect(describeCronDensity("0 * * * *")).toBe("hourly");
    expect(describeCronDensity("0 0 1 * *")).toBe("sparse");
  });

  it("rejects value out of bounds for day-of-month", () => {
    // Day-of-month has min 1. Expect RangeError for '0'
    expect(() => parseCronExpression("0 0 0 * *")).toThrow(RangeError);
  });

  it("classifies specific daily density", () => {
    // "0-22 * * * *" -> dailyHits = (23 minutes) * (24 hours) = 552.
    // Wait, my mental math was wrong.
    // "0-22 * * * *" means:
    // minutes: 0, 1, ..., 22 (size 23)
    // hours: 0, 1, ..., 23 (size 24)
    // dailyHits = 23 * 24 = 552.
    
    // To get dailyHits < 24:
    // Need, e.g., 1 minute, 1 hour -> hits = 1.
    // Cron: "0 0 * * *"
    // minutes: size 1
    // hours: size 1
    // dailyHits = 1 * 1 = 1.
    // daysOfMonth: size 31
    // daysOfWeek: size 7
    // This should return "daily".
    expect(describeCronDensity("0 0 * * *")).toBe("daily");
  });

  it("rejects invalid tokens in parseNumberStrict", () => {
    expect(() => parseCronExpression("foo * * * *")).toThrow("Invalid cron token: foo");
  });

  it("parses a cron expression with a step in a single value",
  () => {
    const schedule = parseCronExpression("5/5 * * * *");
    expect(schedule.minutes.has(5)).toBe(true);
    expect([...schedule.minutes]).toEqual([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
  }),

  it("rejects invalid cron step syntax", () => {
    // This test should fail if the mutation is active
    expect(() => parseCronExpression("5/1/2 * * * *")).toThrow("Invalid cron step syntax: 5/1/2");
  });

  it("rejects cron expressions with fewer than five fields", () => {
    expect(() => parseCronExpression("5 12")).toThrow("Expected 5 cron fields");
  });
});
