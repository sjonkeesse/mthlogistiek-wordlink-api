/**
 * Date/time helpers. The portal talks in local (Europe/Amsterdam) wall-clock
 * timestamps with an explicit offset, e.g. "2026-07-21T18:22:14+02:00".
 * These helpers produce those strings correctly regardless of the timezone
 * of the machine running this code.
 */

export const DEFAULT_TIME_ZONE = "Europe/Amsterdam";

/** UTC offset string ("+02:00") for the given instant in the given zone. */
export function offsetForZone(date: Date, timeZone: string): string {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "longOffset",
  })
    .formatToParts(date)
    .find((p) => p.type === "timeZoneName")?.value;
  const match = formatted?.match(/GMT([+-]\d{2}:\d{2})/);
  return match?.[1] ?? "+00:00";
}

interface ZonedParts {
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  iso: string; // YYYY-MM-DDTHH:mm:ss+HH:MM
}

/** The wall-clock date/time of an instant in the given zone. */
export function partsInZone(date: Date, timeZone: string): ZonedParts {
  const raw = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const hour = raw.hour === "24" ? "00" : raw.hour;
  const dateStr = `${raw.year}-${raw.month}-${raw.day}`;
  return {
    date: dateStr,
    time: `${hour}:${raw.minute}`,
    iso: `${dateStr}T${hour}:${raw.minute}:${raw.second}${offsetForZone(date, timeZone)}`,
  };
}

/**
 * Combine a portal date ("2026-07-21") and time ("08:00") into a full ISO
 * timestamp with the zone's offset on that date: "2026-07-21T08:00:00+02:00".
 */
export function zonedIso(dateStr: string, timeStr: string, timeZone: string): string {
  // Use midday UTC of that calendar date to resolve the DST offset; the
  // offset only matters to the minute-level and midday avoids DST edges.
  const probe = new Date(`${dateStr}T12:00:00Z`);
  return `${dateStr}T${timeStr}:00${offsetForZone(probe, timeZone)}`;
}

/** Same wall-clock moment as zonedIso, but converted to a UTC ISO string. */
export function zonedToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
  return new Date(zonedIso(dateStr, timeStr, timeZone)).toISOString();
}
