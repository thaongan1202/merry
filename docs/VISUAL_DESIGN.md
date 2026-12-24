# Visual Design System — "Cozy Twilight Snow Globe"

MerryMetrics balances **75% refined geospatial data visualization** with **25% warm, storybook twilight Christmas atmosphere**.

## Official Palette (`frontend/src/styles/theme.css` & `visualConfig.ts`)

| Token | Hex | Purpose |
|---|---|---|
| `--space-black` | `#151B38` | Deep twilight indigo sky top |
| `--cosmic-navy` | `#242146` | Mid-sky plum–indigo transition |
| `--twilight-horizon` | `#4C2A45` | Soft mauve–rose lower horizon glow |
| `--ocean-dark` | `#152344` | Starry indigo Earth ocean shading |
| `--deep-burgundy` | `#3A223C` | Subtle warm twilight depth accent |
| `--land-dark` | `#1E4D45` | Frosted velvet pine continent base |
| `--pine-soft` | `#4EA192` | Soft sage–pine highlight accent |
| `--ruby-primary` | `#E46D85` | Gentle cranberry berry accent |
| `--ruby-light` | `#F394A7` | Blush rose berry highlight |
| `--atmosphere-red` | `#E8ECFF` | Soft moonlight pearl atmospheric rim |
| `--champagne` | `#F6D58E` | Warm fairy-light gold accents, countdown highlights, arcs |
| `--champagne-light` | `#FFE8B8` | Hero temperatures, active timeline node, celebrations |
| `--warm-ivory` | `#FFF6E5` | Display headings & high-contrast highlights |
| `--snow-white` | `#F4F8FF` | Decorative snow & real-world snowfall markers |
| `--text-primary` | `#FFF8EE` | Primary UI copy |
| `--text-secondary` | `#CEC7DC` | Secondary labels & metadata |
| `--glass-background` | `#1C1A30` | Frosted twilight plum panel base |

## Snow-Globe & Atmosphere Enhancements

- **Interactive 3D Snow Globe Pedestal (`snowGlobePedestal.ts`):** Opening hero encloses the living 3D Earth on a procedural candy-striped wooden pedestal with champagne-gold collars, frosted snow rim, brass nameplate, and swirling inner snow motes. Clicking the snow globe or CTA zooms smoothly inside and fades the pedestal away (re-accessible anytime via the Gift icon in bottom-right camera controls).
- **Glass snow-globe dome (`SNOW_GLOBE_GLASS_FRAGMENT`):** Subtle crystal Fresnel rim, upper-left curved specular reflection, and soft lower-right twilight-rose bounce around the Earth (`R = 1.115`).
- **Regional Christmas Diorama Scenes (`cityScenes.ts`, `CityScenePortal.tsx`):** 7 bespoke twilight miniature WebP scenes (`960×540`, ~71–104 KB each) matched to all 245 cities by country/continent/live climate (`arctic-nordic` enhances the snowy village with an animated mint-pearl CSS aurora ribbon). Embedded in `CityDetailsPanel` and expandable into a fullscreen interactive scene portal with real-weather particle overlays (`snow` / `rain` / `bokeh` / `stars`).
- **Country labels (`countryLabels.ts`):** 2D overlay canvas rendering 176 Natural Earth country centroids with greedy collision culling and zero React rerenders per frame (toggleable in Settings).
- **Curved starry timeline (`ArcTimeline.tsx`):** Quadratic Bézier progress curve (2016–2025) with glowing year dots and a 6-point snowflake active indicator.
- **Audio selector (`audioService.ts`):** Supports user-supplied local MP3 playback (`Last Christmas (Local MP3)`) with graceful fallback to the built-in procedural Winter Celesta ambient soundscape.

## Typography (Self-Hosted via Fontsource)

- **Display:** `Cormorant Garamond` (weights 500, 600) — brand wordmark, city names, section titles.
- **Interface:** `Manrope` (weights 400, 500, 600, 700) — metrics, controls, tooltips, charts, `font-variant-numeric: tabular-nums` on every number and countdown.

## Scientific Color Scales (Distinct from Brand Chrome)

- **Temperature scale:** `#60a5fa` (`< -10°C`), `#38bdf8` (`-10 to 0°C`), `#5eead4` (`0 to 10°C`), `#f6cf83` (`10 to 20°C`), `#fb923c` (`20 to 28°C`), `#ef4444` (`> 28°C`).
- **Snowfall scale (Time Machine):** `#524653` (`0 cm`), `#bae6fd` (`< 1 cm`), `#7dd3fc` (`1–5 cm`), `#f1f5ff` (`>= 5 cm`), `#37303c` (`missing`).
- **Forecast anomaly scale:** `#60a5fa` (`< -2°C`), `#93c5fd` (`-2 to -0.5°C`), `#cec7dc` (`near avg`), `#f6d58e` (`+0.5 to +2°C`), `#f394a7` (`> +2°C`).

## Visual Review Screenshots (`docs/screenshots/`)

1. `01-opening.png` — Skippable cinematic introduction over twilight sky.
2. `02-explore-globe.png` — Frosted pine & fairy-light Earth inside crystal snow-globe dome with 245 tracked cities and country labels.
3. `03-city-details.png` — Rovaniemi zoomed view + frosted twilight details panel & countdown.
4. `04-regional-view.png` — Optional 3D `InstancedMesh` temperature columns.
5. `05-time-machine.png` — Curved starry `ArcTimeline` at Dec 25, 2020 & quantitative legend.
6. `06-analytics.png` — Twilight-plum Recharts observatory (`245` tracked cities).
7. `07-compare.png` — Ho Chi Minh City vs Rovaniemi with animated great-circle arc.
8. `08-mobile-explore.png` — Responsive portrait framing (`390×844`, 0 horizontal overflow).
9. `09-mobile-city.png` — Hanoi bottom sheet layout on mobile.
