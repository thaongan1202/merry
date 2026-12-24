# Asset Attribution & Licensing

Every runtime asset, dataset, font, and library used by MerryMetrics is free-tier compatible, properly licensed, and requires zero paid API keys.

## Data Sources

| Asset / Source | Provider | License | Usage |
|---|---|---|---|
| National Capitals List | Wikipedia (`List of national capitals`) | CC BY-SA 4.0 | Candidate capital list scraped via BeautifulSoup |
| City Geocoding & Timezones | Open-Meteo Geocoding API (GeoNames) | CC BY 4.0 | Verified lat/lon, elevation, population, IANA timezone |
| Current Weather & Forecast | Open-Meteo Forecast API | CC BY 4.0 (non-commercial free tier) | Real-time weather & Dec 25 forecast |
| Historical Dec 25 Weather | Open-Meteo Archive API (Copernicus ERA5) | CC BY 4.0 | 2016–2025 Dec 25 daily observations |
| World Boundaries & Land Mask | `world-atlas` (`countries-110m.json`) derived from Natural Earth | Public Domain (Natural Earth) / ISC (`world-atlas`) | Land mask, coastlines, borders, particle sampling |

## Fonts & Icons

| Asset | Source | License | Usage |
|---|---|---|---|
| Cormorant Garamond (500, 600) | `@fontsource/cormorant-garamond` (self-hosted) | SIL Open Font License 1.1 | Display typography |
| Manrope (400–700) | `@fontsource/manrope` (self-hosted) | SIL Open Font License 1.1 | UI & tabular numerical typography |
| Interface Icons | `lucide-react` | ISC | Navigation, camera, panel controls |
| Weather Icons | Original SVG (`frontend/src/components/icons/WeatherIcon.tsx`) | Project original | Duotone gradient WMO weather icons |

## Audio & Effects

| Asset | Source | License | Usage |
|---|---|---|---|
| Ambient Christmas Soundscape | Original procedural Web Audio API (`frontend/src/services/audioService.ts`) | Project original | Optional muted-by-default ambient pad & celesta |
| 3D Shaders & Particle Systems | Original GLSL (`frontend/src/three/shaders.ts`) | Project original | Earth surface, land lights, dotted rim shell, Fresnel halo, snow-globe glass dome, arcs, stars |
| 3D Snow Globe Pedestal | Original procedural Three.js + Canvas (`frontend/src/three/snowGlobePedestal.ts`) | Project original | Candy-striped wooden base, brass rings, snow cushion, plaque, inner snow motes |
| Regional Christmas Dioramas | Original AI-generated miniature scenes (`frontend/public/scenes/scene-*.webp`, 7 unique WebP assets, ~71–104 KB each) | Project original | Illustrative climate-matched city backdrops (`arctic-nordic` reuses `scene-north-america.webp` with an animated CSS aurora ribbon) |
| Decorative Snowfall | Original 2D Canvas (`SnowOverlay.tsx`) | Project original | 3-layer drifting ambient snow |

## Excluded Private References

- `references/globe-reference.mov` and `references/original-*.webp` are **strictly local design references**, excluded via `.gitignore`, and are **never** bundled, committed, or published.
- Visual inspiration credit: George Railean — *Global Energy Consumption Dashboard* (Dribbble shot `25377151`). No proprietary code or assets were copied.
