import type { City, CityHistoricalStat, CurrentWeather } from "../types";
import type { ChristmasCountdown } from "./countdown";
import { formatPercent, formatTemp, formatUtcTimestamp } from "./formatters";

/**
 * Generate a downloadable high-DPI Christmas Data Postcard entirely client-side.
 * Zero server calls, zero personal data collection.
 */
export function downloadChristmasPostcard(params: {
  city: City;
  current: CurrentWeather | null;
  histStat: CityHistoricalStat | null;
  countdown: ChristmasCountdown;
}): void {
  const { city, current, histStat, countdown } = params;
  const width = 1200;
  const height = 720;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Cozy twilight plum-indigo sky background
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#141A38");
  bg.addColorStop(0.5, "#2A2246");
  bg.addColorStop(1, "#522D46");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border frame
  ctx.strokeStyle = "rgba(246, 213, 142, 0.42)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Delicate starfield sprinkles
  for (let i = 0; i < 140; i++) {
    const x =
      48 +
      ((((Math.sin(i * 12.9898) * 43758.5453) % 1) + 1) % 1) * (width - 96);
    const y =
      48 + ((((Math.sin(i * 78.233) * 19341.123) % 1) + 1) % 1) * (height - 96);
    const r = i % 5 === 0 ? 1.8 : 1.0;
    ctx.fillStyle =
      i % 7 === 0 ? "rgba(255, 232, 184, 0.65)" : "rgba(244, 248, 255, 0.45)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized crystal snow-globe orb accent on the right
  const orb = ctx.createRadialGradient(910, 355, 20, 910, 355, 195);
  orb.addColorStop(0, "rgba(78, 161, 146, 0.34)");
  orb.addColorStop(0.55, "rgba(21, 35, 68, 0.42)");
  orb.addColorStop(1, "rgba(21, 27, 56, 0)");
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(910, 355, 195, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(232, 236, 255, 0.55)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(910, 355, 128, 0, Math.PI * 2);
  ctx.stroke();

  // Brand header
  ctx.fillStyle = "#F6CF83";
  ctx.font = "600 22px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText("✦  MERRYMETRICS  ·  A CHRISTMAS WRITTEN IN LIGHTS", 76, 98);

  // City title
  ctx.fillStyle = "#FFF8EB";
  ctx.font = "600 84px 'Cormorant Garamond', Georgia, serif";
  ctx.fillText(city.city, 76, 218);

  ctx.fillStyle = "#B8B1BF";
  ctx.font = "400 26px Manrope, system-ui, sans-serif";
  ctx.fillText(
    `${city.country}  ·  ${city.timezone}  ·  ${countdown.localDate}`,
    76,
    264,
  );

  // Big temperature inside orb area
  ctx.fillStyle = "#FFE4AC";
  ctx.font = "300 108px Manrope, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(formatTemp(current?.temperature, 0), 910, 380);
  ctx.fillStyle = "#FFF1D6";
  ctx.font = "500 20px Manrope, system-ui, sans-serif";
  ctx.fillText(current?.weather_description ?? "Unavailable", 910, 424);
  ctx.textAlign = "left";

  // Countdown badge text
  ctx.fillStyle = "#F6CF83";
  ctx.font = "600 16px Manrope, system-ui, sans-serif";
  ctx.fillText(
    countdown.isChristmasDay
      ? "LOCAL CHRISTMAS STATUS"
      : `COUNTDOWN TO CHRISTMAS ${countdown.targetYear}`,
    76,
    360,
  );
  ctx.fillStyle = "#FFF8EB";
  ctx.font = "600 44px Manrope, system-ui, sans-serif";
  ctx.fillText(
    countdown.isChristmasDay
      ? "Merry Christmas!"
      : `${countdown.days}d ${String(countdown.hours).padStart(2, "0")}h ${String(countdown.minutes).padStart(2, "0")}m`,
    76,
    418,
  );

  // Historical baseline strip
  ctx.strokeStyle = "rgba(255, 241, 214, 0.14)";
  ctx.beginPath();
  ctx.moveTo(76, 478);
  ctx.lineTo(680, 478);
  ctx.stroke();

  const metrics = [
    [
      "HIST. DEC 25 MEAN (2016–2025)",
      formatTemp(histStat?.mean_christmas_temp),
    ],
    ["SNOWFALL FREQUENCY", formatPercent(histStat?.snowfall_frequency, 0)],
    [
      "SAMPLE SIZE",
      `${histStat?.snow_days ?? 0}/${histStat?.valid_snow_years ?? 0} valid yrs`,
    ],
  ];
  metrics.forEach(([label, val], idx) => {
    const x = 76 + idx * 212;
    ctx.fillStyle = "#B8B1BF";
    ctx.font = "500 12px Manrope, system-ui, sans-serif";
    ctx.fillText(label, x, 518);
    ctx.fillStyle = "#FFF1D6";
    ctx.font = "600 28px Manrope, system-ui, sans-serif";
    ctx.fillText(val, x, 558);
  });

  // Attribution footer
  ctx.fillStyle = "rgba(184, 177, 191, 0.72)";
  ctx.font = "400 14px Manrope, system-ui, sans-serif";
  ctx.fillText(
    `Observed ${formatUtcTimestamp(current?.observed_at)}  ·  Data: Open-Meteo (CC BY 4.0) & ERA5  ·  Wikipedia (CC BY-SA 4.0)`,
    76,
    648,
  );
  ctx.fillStyle = "rgba(246, 207, 131, 0.65)";
  ctx.fillText(
    "Snowfall frequency counts Dec 25 days with snowfall > 0 cm (not forecast probability or ground snow cover).",
    76,
    672,
  );

  const link = document.createElement("a");
  link.download = `merrymetrics-${city.city_id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}
