import { DateTime } from "luxon";

export interface ChristmasCountdown {
  timezone: string;
  localDate: string;
  localTime: string;
  utcOffsetLabel: string;
  targetYear: number;
  isChristmasDay: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMillisecondsRemaining: number;
  statusLabel: string;
}

/**
 * Compute a timezone-aware Christmas countdown for any IANA timezone.
 *
 * Rules:
 * - Christmas starts at local midnight on December 25 (00:00:00).
 * - During local December 25 (00:00:00 - 23:59:59), returns isChristmasDay=true.
 * - Starting local December 26 (00:00:00), counts down to Dec 25 of next year.
 * - Handles DST transitions, half-hour/quarter-hour offsets, International Date Line,
 *   and New Year rollover dynamically using Luxon + IANA tz database.
 */
export function calculateChristmasCountdown(
  timezone: string,
  nowUtcMs: number = Date.now(),
): ChristmasCountdown {
  const localNow = DateTime.fromMillis(nowUtcMs, { zone: "utc" }).setZone(
    timezone,
  );
  const effectiveNow = localNow.isValid
    ? localNow
    : DateTime.fromMillis(nowUtcMs, { zone: "utc" });
  const zoneName = effectiveNow.zoneName ?? "UTC";

  const isChristmasDay = effectiveNow.month === 12 && effectiveNow.day === 25;
  const targetYear =
    effectiveNow.month === 12 && effectiveNow.day >= 26
      ? effectiveNow.year + 1
      : effectiveNow.year;

  const targetMidnight = DateTime.fromObject(
    { year: targetYear, month: 12, day: 25, hour: 0, minute: 0, second: 0 },
    { zone: zoneName },
  );

  const rawDiffMs = Math.max(
    0,
    Math.floor(targetMidnight.toMillis() - effectiveNow.toMillis()),
  );
  const totalSeconds = Math.floor(rawDiffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return {
    timezone: zoneName,
    localDate: effectiveNow.toFormat("yyyy-MM-dd"),
    localTime: effectiveNow.toFormat("HH:mm:ss"),
    utcOffsetLabel: `UTC${effectiveNow.toFormat("ZZ")}`,
    targetYear,
    isChristmasDay,
    days: isChristmasDay ? 0 : days,
    hours: isChristmasDay ? 0 : hours,
    minutes: isChristmasDay ? 0 : minutes,
    seconds: isChristmasDay ? 0 : seconds,
    totalMillisecondsRemaining: isChristmasDay ? 0 : rawDiffMs,
    statusLabel: isChristmasDay
      ? "Christmas Day locally"
      : `${days}d ${String(hours).padStart(2, "0")}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`,
  };
}

/**
 * Format signed offset difference between two cities' local clocks (in hours).
 */
export function getLocalTimeDifferenceHours(
  tzA: string,
  tzB: string,
  nowUtcMs: number = Date.now(),
): number {
  const a = DateTime.fromMillis(nowUtcMs, { zone: "utc" }).setZone(tzA);
  const b = DateTime.fromMillis(nowUtcMs, { zone: "utc" }).setZone(tzB);
  if (!a.isValid || !b.isValid) return 0;
  return (a.offset - b.offset) / 60;
}
