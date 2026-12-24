# Visual Design System — "A Christmas Written in Lights"

MerryMetrics balances **75% refined geospatial data visualization** with **25% dark-luxury Christmas atmosphere**.

## Official Palette (`frontend/src/styles/theme.css` & `visualConfig.ts`)

| Token | Hex | Purpose |
|---|---|---|
| `--space-black` | `#030308` | Deep cosmic backdrop |
| `--cosmic-navy` | `#070914` | Subtle radial space gradient |
| `--ocean-dark` | `#14060D` | Earth ocean shading |
| `--deep-burgundy` | `#280812` | Ambient vignette & surface depth |
| `--land-dark` | `#510B1C` | Subtle land base tint |
| `--ruby-primary` | `#C91836` | Primary land particle & button tone |
| `--ruby-light` | `#FF3855` | Highlighted land particles & coastlines |
| `--atmosphere-red` | `#FF4567` | Whisper-soft Fresnel atmospheric glow |
| `--champagne` | `#F6CF83` | Active accents, countdown highlights, great-circle arcs |
| `--champagne-light` | `#FFE4AC` | Hero temperatures, celebrations, sparkles |
| `--warm-ivory` | `#FFF1D6` | Display headings & high-contrast highlights |
| `--snow-white` | `#F1F5FF` | Decorative snow & real-world snowfall markers |
| `--text-primary` | `#FFF8EB` | Primary UI copy |
| `--text-secondary` | `#B8B1BF` | Secondary labels & metadata |
| `--glass-background` | `#10101A` | Frosted obsidian panel base |

## Typography (Self-Hosted via Fontsource)

- **Display:** `Cormorant Garamond` (weights 500, 600) — brand wordmark, city names, section titles.
- **Interface:** `Manrope` (weights 400, 500, 600, 700) — metrics, controls, tooltips, charts, `font-variant-numeric: tabular-nums` on every number and countdown.

## Scientific Color Scales (Distinct from Brand Chrome)

- **Temperature scale:** `#60a5fa` (`< -10°C`), `#38bdf8` (`-10 to 0°C`), `#5eead4` (`0 to 10°C`), `#f6cf83` (`10 to 20°C`), `#fb923c` (`20 to 28°C`), `#ef4444` (`> 28°C`), `#6b6472` (`N/A`).
- **Snowfall scale (Time Machine):** `#524653` (`0 cm`), `#bae6fd` (`< 1 cm`), `#7dd3fc` (`1–5 cm`), `#f1f5ff` (`>= 5 cm`), `#37303c` (`missing`).
- **Forecast anomaly scale:** `#38bdf8` (`< -2°C`), `#7dd3fc` (`-2 to -0.5°C`), `#b8b1bf` (`near avg`), `#f6cf83` (`+0.5 to +2°C`), `#ff4567` (`> +2°C`).

## Visual Review Screenshots (`docs/screenshots/`)

1. `01-opening.png` — Skippable cinematic introduction with Earth reveal.
2. `02-explore-globe.png` — Fullscreen Explore globe with bottom-left stats & camera controls.
3. `03-city-details.png` — Rovaniemi zoomed view + frosted obsidian details panel & countdown.
4. `04-regional-view.png` — Optional 3D `InstancedMesh` temperature columns.
5. `05-time-machine.png` — Floating champagne Dec 25, 2020 timeline & quantitative legend.
6. `06-analytics.png` — Dark-luxury Recharts observatory.
7. `07-compare.png` — Ho Chi Minh City vs Rovaniemi with animated great-circle arc.
8. `08-mobile-explore.png` — Responsive portrait framing (`390×844`, 0 horizontal overflow).
9. `09-mobile-city.png` — Hanoi bottom sheet layout on mobile.
