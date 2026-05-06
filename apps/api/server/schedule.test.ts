import { describe, expect, it } from "vitest";
import { computeNextRunAt } from "./schedule.js";

describe("computeNextRunAt", () => {
  it("returns a future date for valid cron and timezone", () => {
    const next = computeNextRunAt("*/5 * * * *", "America/New_York", new Date("2026-05-06T10:00:00Z"));
    expect(next).toBeInstanceOf(Date);
    expect(next!.getTime()).toBeGreaterThan(new Date("2026-05-06T10:00:00Z").getTime());
  });

  it("returns null for invalid cron", () => {
    const next = computeNextRunAt("not-a-cron", "UTC");
    expect(next).toBeNull();
  });
});
