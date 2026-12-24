# MerryMetrics Implementation Status

Last updated: 2026-12-24

## Completed
- [x] Phase 0–6: Full end-to-end Python ETL pipeline (initial 53 curated cities with full 2016–2025 history, idempotent DuckDB warehouse, atomic 7-file JSON export, fresh-runner bootstrap).
- [x] All-countries expansion (uncommitted): Expanded Wikipedia capital scraping + fuzzy geocoding to **245 / 260 verified cities & territories** (`245` current weather, `245` Dec 25, 2026 forecasts, `530` preserved 2016–2025 historical records for 53 core cities — `21.63%` coverage honestly reported with 1 DQ warning).
- [x] Reference video & visual inspiration inspected: Extracted 14 keyframes from `references/globe-reference.mov` (`docs/VISUAL_REFERENCE_ANALYSIS.md`) and adapted the cozy twilight snow-globe direction requested by the user.
- [x] Custom Three.js Christmas Earth engine (`src/three/`): Natural Earth `world-atlas` land mask, fairy-gold coastlines, sage country borders, pole-corrected GLSL land particle cloud (20k/45k/85k), outer dotted rim shell, whisper-soft atmospheric halo, translucent crystal snow-globe glass dome (`SNOW_GLOBE_GLASS`), 2D collision-culled country name labels (`countryLabels.ts`), glowing radial starlight sprites, great-circle animated arcs, `InstancedMesh` regional 3D data columns, subtle shooting stars, and fairy-light celebration twinkling.
- [x] Cozy Twilight Snow Globe design system (uncommitted): Indigo–plum twilight sky gradient, frosted pine land (`#1E4D45`), fairy-light gold (`#F6D58E`), soft cranberry (`#E46D85`), pearl rim (`#E8ECFF`), self-hosted Cormorant Garamond + Manrope fonts, frosted plum glass panels, and curved starry `ArcTimeline.tsx`.
- [x] Local MP3 audio selector (uncommitted): Supports user-supplied `/audio/Last Christmas.mp3` (untracked — copyrighted audio warning given) with volume/track selector in Settings and graceful fallback to procedural Winter Celesta ambience.
- [x] All 4 modes implemented: Explore, Time Machine (2016–2025), Analytics (`245` tracked cities), and Compare (default HCMC vs Rovaniemi).
- [x] Visual review & polish loop on headless Chrome SwiftShader WebGL screenshots (`docs/screenshots/01-09.png`): raised frosted glass opacity for crisp legibility over bright coastlines/labels, shifted desktop `CityDetailsPanel` clear of bottom-right camera controls, softened ocean-limb Fresnel to stay deep twilight indigo, slightly shallower `ArcTimeline`, and added wordmark drop shadow.
- [x] All automated checks passing: 20/20 Python pytest (unchanged since last run), 9/9 frontend Node 22 tests, ESLint, Prettier, TypeScript `tsc --noEmit`, Vite production build, **0 console errors**, **0 page errors**, **0 mobile horizontal overflow**.

## Remaining / Intentionally Not Performed
- [ ] Uncommitted working-tree changes (245-country expansion, country labels, MP3 audio integration, Twilight Snow Globe makeover & polish) awaiting user decision before committing. Do not commit copyrighted `frontend/public/audio/Last Christmas.mp3` for public repos.
- [ ] Historical 2016–2025 backfill for the 192 newly added countries (`make fetch-history && make transform && make validate && make load && make export`) deferred because Open-Meteo Archive was ~52s/batch during testing.
- [ ] Remote Git push, enabling GitHub Actions cron schedule, and Vercel deployment — awaiting explicit user authorization.
- [ ] Real mobile/M2 GPU FPS profiling and live audio auditioning — not verified inside headless capture.
