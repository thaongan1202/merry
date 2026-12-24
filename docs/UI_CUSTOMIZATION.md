# UI Customization Guide

MerryMetrics centralizes all visual controls so you can tune aesthetics without rewriting WebGL shaders or touching the ETL pipeline.

## Primary Customization Files

| What to change | File |
|---|---|
| Palette hex codes, particle budgets (High/Med/Low), atmosphere intensity, camera distance, auto-rotate speed, marker sizes, snow defaults, audio defaults, decorative Santa route | [visualConfig.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/config/visualConfig.ts) |
| CSS design tokens (`--space-black`, `--ruby-primary`, `--champagne`, fonts, radii, motion timing) | [theme.css](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/styles/theme.css) |
| Glass panel classes, buttons, sliders, scrollbars | [main.css](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/styles/main.css) |
| Custom GLSL shader math (rim glow, twinkle speed, graticule opacity, column tip glow) | [shaders.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/three/shaders.ts) |
| Land particle sampling density, color stratification, Fibonacci shell dots, starfield colors | [earthAssets.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/three/earthAssets.ts) |
| Original weather SVG icons | [WeatherIcon.tsx](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/components/icons/WeatherIcon.tsx) |
| Procedural Web Audio chords, celesta notes, fade timing | [audioService.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/services/audioService.ts) |
| Downloadable Christmas Postcard design | [postcard.ts](file:///Users/thaongan/Projects/MerryMetrics/frontend/src/utils/postcard.ts) |

## Files to Leave Untouched During Visual Tweaks

- `pipeline/` (Python ETL)
- `sql/schema.sql`, `sql/analytics.sql`
- `frontend/public/data/*.json`
- `frontend/src/types/index.ts`
- `frontend/src/services/dataService.ts`
- `frontend/src/utils/countdown.ts`, `frontend/src/utils/celebration.ts`
- `frontend/src/three/geoMath.ts` (canonical coordinate projection)

## Common Recipes

- **Change particle density:** Adjust `QUALITY_PRESETS.high.landParticles` in `visualConfig.ts` (recommended range `20,000–120,000`).
- **Disable decorative snow by default:** Set `SNOW_VISUAL.defaultIntensity = "off"`.
- **Replace procedural audio with your own licensed MP3:** Place the file under `frontend/public/audio/`, update `audioService.ts` to stream via `<audio>` element while preserving default-muted + fade-in/out behavior.
- **Adjust glow intensity:** Modify `GLOBE_VISUAL.atmosphereIntensity` (lower = subtler dark luxury, higher = brighter corona).
