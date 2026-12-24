import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  detectNewChristmasArrivals,
  getCurrentlyCelebratingKeys,
} from "../src/utils/celebration.ts";
import {
  calculateChristmasCountdown,
  getLocalTimeDifferenceHours,
} from "../src/utils/countdown.ts";
import {
  formatHourDiff,
  formatHumidity,
  formatPercent,
  formatSignedTemp,
  formatSnowfall,
  formatTemp,
  getSnowfallColor,
  getTemperatureColor,
  isTimestampStale,
} from "../src/utils/formatters.ts";

describe("calculateChristmasCountdown", () => {
  it("counts down accurately on Dec 24 in Asia/Ho_Chi_Minh (UTC+7)", () => {
    const now = Date.UTC(2026, 11, 24, 10, 0, 0);
    const cd = calculateChristmasCountdown("Asia/Ho_Chi_Minh", now);
    assert.equal(cd.isChristmasDay, false);
    assert.equal(cd.localDate, "2026-12-24");
    assert.equal(cd.days, 0);
    assert.equal(cd.hours, 7);
    assert.equal(cd.minutes, 0);
    assert.equal(cd.targetYear, 2026);
  });

  it("shows celebration state on local Dec 25 across International Date Line", () => {
    const now = Date.UTC(2026, 11, 24, 12, 0, 0);
    const apia = calculateChristmasCountdown("Pacific/Apia", now);
    const honolulu = calculateChristmasCountdown("Pacific/Honolulu", now);
    assert.equal(apia.isChristmasDay, true);
    assert.equal(apia.localDate, "2026-12-25");
    assert.equal(honolulu.isChristmasDay, false);
    assert.equal(honolulu.localDate, "2026-12-24");
    assert.equal(honolulu.hours, 22);
  });

  it("rolls over to next year on Dec 26 and after New Year", () => {
    const dec26 = Date.UTC(2026, 11, 26, 0, 0, 0);
    const cd26 = calculateChristmasCountdown("UTC", dec26);
    assert.equal(cd26.isChristmasDay, false);
    assert.equal(cd26.targetYear, 2027);
    assert.equal(cd26.days, 364);

    const jan1 = Date.UTC(2027, 0, 1, 0, 0, 0);
    const cdJan = calculateChristmasCountdown("UTC", jan1);
    assert.equal(cdJan.targetYear, 2027);
  });

  it("handles half-hour and quarter-hour UTC offsets", () => {
    const now = Date.UTC(2026, 11, 24, 18, 20, 0);
    const kolkata = calculateChristmasCountdown("Asia/Kolkata", now);
    const kathmandu = calculateChristmasCountdown("Asia/Kathmandu", now);
    assert.equal(kolkata.isChristmasDay, false);
    assert.equal(kolkata.minutes, 10);
    assert.equal(kathmandu.isChristmasDay, true);
    assert.equal(kathmandu.localDate, "2026-12-25");
  });

  it("computes local time offset difference including DST", () => {
    const winter = Date.UTC(2026, 11, 24, 12, 0, 0);
    assert.equal(
      getLocalTimeDifferenceHours("Pacific/Auckland", "Europe/London", winter),
      13,
    );
    assert.equal(formatHourDiff(5.5), "+5h 30m");
  });
});

describe("Christmas celebration engine", () => {
  const sampleCities = [
    {
      city_id: "ws_apia",
      city: "Apia",
      country: "Samoa",
      timezone: "Pacific/Apia",
      lat: -13.83,
      lng: -171.77,
    },
    {
      city_id: "jp_tokyo",
      city: "Tokyo",
      country: "Japan",
      timezone: "Asia/Tokyo",
      lat: 35.68,
      lng: 139.65,
    },
    {
      city_id: "kr_seoul",
      city: "Seoul",
      country: "South Korea",
      timezone: "Asia/Seoul",
      lat: 37.57,
      lng: 126.98,
    },
  ];

  it("groups simultaneous arrivals and never repeats seen cities", () => {
    // 2026-12-24 14:55 UTC -> Apia already Dec 25, Tokyo & Seoul still 23:55 Dec 24
    const t0 = Date.UTC(2026, 11, 24, 14, 55, 0);
    const initial = getCurrentlyCelebratingKeys(sampleCities, t0);
    assert.equal(initial.size, 1);
    const seen = new Set(initial.keys());

    // 2026-12-24 15:01 UTC -> Tokyo & Seoul hit midnight Dec 25 simultaneously!
    const t1 = Date.UTC(2026, 11, 24, 15, 1, 0);
    const { event, nextSeenKeys } = detectNewChristmasArrivals(
      sampleCities,
      seen,
      t1,
    );
    assert.ok(event);
    assert.equal(event.cities.length, 2);
    assert.ok(event.title.includes("1 more"));

    // Next tick: no duplicate notification!
    const replay = detectNewChristmasArrivals(sampleCities, nextSeenKeys, t1 + 30_000);
    assert.equal(replay.event, null);
  });
});

describe("formatters and color scales", () => {
  it("handles missing values cleanly without throwing or returning NaN", () => {
    assert.equal(formatTemp(null), "N/A");
    assert.equal(formatTemp(undefined), "N/A");
    assert.equal(formatSignedTemp(-0.2), "-0.2°C");
    assert.equal(formatSignedTemp(1.5), "+1.5°C");
    assert.equal(formatSnowfall(null), "N/A");
    assert.equal(formatSnowfall(0), "0.00 cm");
    assert.equal(formatHumidity(81.4), "81%");
    assert.equal(formatPercent(0.75, 0), "75%");
    assert.equal(formatPercent(null), "N/A");
  });

  it("maps temperatures and snowfall to distinct scientific colors", () => {
    assert.equal(getTemperatureColor(null), "#64748b");
    assert.equal(getTemperatureColor(-15), "#60a5fa");
    assert.equal(getTemperatureColor(-2), "#38bdf8");
    assert.equal(getTemperatureColor(32), "#ef4444");
    assert.equal(getSnowfallColor(null), "#37303c");
    assert.equal(getSnowfallColor(0), "#524653");
    assert.equal(getSnowfallColor(6), "#f1f5ff");
  });

  it("detects stale timestamps accurately", () => {
    const now = Date.UTC(2026, 11, 24, 12, 0, 0);
    assert.equal(isTimestampStale("2026-12-24T10:00:00Z", 3, now), false);
    assert.equal(isTimestampStale("2026-12-24T08:00:00Z", 3, now), true);
    assert.equal(isTimestampStale(null, 3, now), true);
  });
});
