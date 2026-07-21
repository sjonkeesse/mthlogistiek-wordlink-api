import { describe, expect, it } from "vitest";
import { offsetForZone, partsInZone, zonedIso, zonedToUtcIso } from "../src/time.js";

describe("time helpers (Europe/Amsterdam)", () => {
  const tz = "Europe/Amsterdam";

  it("resolves summer and winter offsets", () => {
    expect(offsetForZone(new Date("2026-07-21T12:00:00Z"), tz)).toBe("+02:00");
    expect(offsetForZone(new Date("2026-01-21T12:00:00Z"), tz)).toBe("+01:00");
  });

  it("formats an instant as local wall-clock ISO", () => {
    const parts = partsInZone(new Date("2026-07-21T16:22:14Z"), tz);
    expect(parts.iso).toBe("2026-07-21T18:22:14+02:00");
    expect(parts.date).toBe("2026-07-21");
    expect(parts.time).toBe("18:22");
  });

  it("combines portal date+time strings with the right offset", () => {
    expect(zonedIso("2026-07-21", "08:00", tz)).toBe("2026-07-21T08:00:00+02:00");
    expect(zonedIso("2026-01-21", "08:00", tz)).toBe("2026-01-21T08:00:00+01:00");
    expect(zonedToUtcIso("2026-07-21", "08:00", tz)).toBe("2026-07-21T06:00:00.000Z");
  });
});
