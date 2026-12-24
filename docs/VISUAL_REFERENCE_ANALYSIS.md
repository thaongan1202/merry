# Visual Reference Analysis

- **Primary local reference:** `references/globe-reference.mov` (32.1 s, 2054×1340, 59.8 fps — **gitignored, never published**)
- **Secondary weather card reference:** `references/original-b607449e4526745c3e9f6f7fb72334b8.webp` (dark obsidian weather cards — **gitignored**)
- **Inspiration credit:** George Railean — *Global Energy Consumption Dashboard* (`https://dribbble.com/shots/25377151-Global-Energy-Consumption-Dashboard`)
- **Extraction method:** Extracted 14 evenly spaced PNG keyframes across 0.0 s – 32.0 s using macOS `AVFoundation` (`AVAssetImageGenerator`) and visually inspected every frame. Video player chrome, progress bars, and cursor overlays were ignored.

## Key Frame Observations

| Timeframe | Observed Technique | Adaptation for MerryMetrics ("A Christmas Written in Lights") |
|---|---|---|
| `0.0s–2.5s`, `19.8s–24.7s` | Tilted regional city network map with slim vertical glowing 3D columns clustered at hubs, faint luminous connection lines, dark translucent bottom dashboard panels | Optional **Regional 3D Data Columns** view using `InstancedMesh` extruded at **real** tracked cities (never fabricating dense fake street grids), colored by temperature/snowfall/anomaly with explicit legend and signed height handling |
| `4.9s`, `27.2s` | Zoomed globe hemisphere showing razor-thin glowing coastlines & country borders over deep midnight ocean + delicate dotted spherical outer rim shell | Natural Earth `countries-110m.json` / `countries-50m.json` border `LineSegments` re-tinted from cyan to **ruby red (`#C91836`) / rose (`#FF4567`) / faint champagne (`#F6CF83`)**, intensifying border detail as camera zooms in |
| `7.4s` | Dense illuminated point clusters shining strictly over actual land areas, fading over dark oceans, surrounded by sparse orbital mesh nodes | **Custom GLSL Land Particle Cloud** (18k–90k adaptive deterministic points sampled strictly from Natural Earth land polygons with `cos(lat)` pole correction), burgundy/ruby base + warm champagne sparkle + gentle asynchronous twinkle |
| `9.9s–14.8s` | Full Earth centered in deep space showing outer **dotted spherical shell** brightest around the silhouette (Fresnel-like rim), crisp borders, faint polygonal network shell around the globe, and smooth longitudinal rotation | Custom **Fibonacci dotted atmosphere shell** (`R = 1.032`) with GLSL Fresnel rim modulation + thin soft ruby/rose **Fresnel atmospheric halo** + restrained orbital constellation nodes/lines + slow auto-rotation |
| `17.3s` | Smooth zoom-in over North America displaying border sharpness and concentrated light clusters | Quaternion/spherical camera fly-to with shortest-path arc, automatic pause on user drag, and distance-linked border opacity |
| `29.6s–32.0s` | Warm red/gold soft circular bokeh particles bursting outward over the globe | Adapted into a refined, brief **opening intro particle reveal** and localized **Christmas midnight champagne celebration burst** (respects `prefers-reduced-motion` and skippable) |
| Weather card ref (`webp`) | Ultra-clean dark translucent obsidian cards, thin subtle border, crisp duotone SVG weather icon, compact metric rows on the left, tall light-weight tabular temperature numeral on the right | Adapted directly into the floating frosted-glass **City Details Panel** (`#10101A` translucent, Cormorant Garamond city name, crisp original SVG weather icons, Manrope tabular numerals) |

## Techniques Recreated with Original Three.js Code

1. **Multi-layer custom GLSL shaders:** Earth core shading (burgundy-black ocean + subtle masked land relief), land particle cloud with asynchronous twinkle & depth attenuation, Fibonacci dotted atmospheric rim shell, backside Fresnel halo, animated traveling light dots along great-circle arcs.
2. **Real geographic projection:** Natural Earth public-domain TopoJSON (`world-atlas`), zero proprietary textures or prerecorded video backgrounds.
3. **Instanced 3D regional columns:** Single draw call `InstancedMesh` scaled dynamically to real weather metrics with explicit legends.
4. **Restrained dark-luxury UI:** Floating translucent overlays, compact top navigation, bottom-left stats strip, bottom-right camera controls — letting the 3D Earth occupy 70–80% of desktop viewport height.

## Deliberate Deviations from Reference

- **Palette shift:** Replaced cyan/blue energy colors with **dark burgundy, ruby red, warm champagne gold, and snow white** to fit Christmas atmosphere.
- **Data honesty:** The reference displays dense fictional/utility nodes and road-like networks. MerryMetrics plots **only the 53 verified tracked cities** as data markers/columns and keeps decorative land particles/orbital constellations clearly separate from measured weather observations.
- **Zero video background:** The globe is 100% real-time interactive WebGL.
