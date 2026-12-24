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

  // Deep cosmic obsidian background with ruby & champagne vignette
  const bg = ctx.createRadialGradient(
    width * 0.72,
    height * 0.35,
    60,
    width * 0.5,
    height * 0.5,
    width * 0.75,
  );
  bg.addColorStop(0, "#3b0a18");
  bg.addColorStop(0.55, "#110812");
  bg.addColorStop(1, "#030308");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative border frame
  ctx.strokeStyle = "rgba(246, 207, 131, 0.34)";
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
      i % 7 === 0 ? "rgba(246, 207, 131, 0.55)" : "rgba(241, 245, 255, 0.35)";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stylized glowing ruby orb accent on the right
  const orb = ctx.createRadialGradient(910, 355, 24, 910, 355, 195);
  orb.addColorStop(0, "rgba(255, 56, 85, 0.38)");
  orb.addColorStop(0.55, "rgba(130, 14, 38, 0.25)");
  orb.addColorStop(1, "rgba(20, 6, 13, 0)");
  ctx.fillStyle = orb;
  ctx.beginPath();
  ctx.arc(910, 355, 195, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "rgba(246, 207, 131, 0.35)";
  ctx.lineWidth = 1;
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
