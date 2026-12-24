# Test & Verification Report

Executed locally on macOS Apple Silicon M2 (Python 3.12.12, Node 22.17.0, npm 10.9.2, Google Chrome headless WebGL via SwiftShader).

## Automated Checks

| Suite | Command | Result | Details |
|---|---|---|---|
| Python unit tests | `.venv/bin/python -m pytest -q` | **PASS** | 20 / 20 passed |
| Python lint | `.venv/bin/ruff check pipeline tests scripts` | **PASS** | 0 errors |
| Python format | `.venv/bin/ruff format --check pipeline tests scripts` | **PASS** | 35 files formatted |
| Frontend unit tests | `cd frontend && npm test` | **PASS** | 9 / 9 passed (countdown DST/Date Line/offsets/rollover, celebration engine grouping & dedupe, formatters, color scales, stale detection) |
| TypeScript | `cd frontend && npm run typecheck` | **PASS** | `tsc --noEmit` — 0 errors |
| ESLint | `cd frontend && npm run lint` | **PASS** | 0 errors, 0 warnings |
| Prettier | `cd frontend && npm run check` | **PASS** | All files formatted |
| Production build | `cd frontend && npm run build` | **PASS** | Built cleanly (`index.js` ~303 kB gzip, `LineChart.js` ~128 kB gzip, `AnalyticsPage.js` ~14 kB gzip, `ComparePage.js` ~2.3 kB gzip) |

## Real Headless Chrome WebGL Browser Verification

Verified live against `vite preview --port 4173` using Google Chrome `--headless=new` with SwiftShader WebGL via CDP:

| View / Interaction | Screenshot | Result |
|---|---|---|
| Opening intro sequence & Skip intro | `docs/screenshots/01-opening.png` | **PASS** (2 canvases rendered, smooth reveal, zero nav overlap) |
| Explore 3D Christmas Earth | `docs/screenshots/02-explore-globe.png` | **PASS** (full globe framed cleanly, starlight sprites, Natural Earth ruby borders) |
| Search `"Rovaniemi"` + City Details panel | `docs/screenshots/03-city-details.png` | **PASS** (real data: `-2°`, feels `-6.2°C`, 95% humidity, 70% snow freq 7/10, forecast `0.1°C (+6.2°C)`, live countdown) |
| Regional 3D `InstancedMesh` columns | `docs/screenshots/04-regional-view.png` | **PASS** (real current temp columns + legend) |
| Time Machine (`2020`, Dec 25) | `docs/screenshots/05-time-machine.png` | **PASS** (champagne timeline, `Avg 11.3°C · Snow 9/53 (17%)`) |
| Analytics Observatory | `docs/screenshots/06-analytics.png` | **PASS** (Recharts dark-luxury theme, all KPIs & charts) |
| Compare Mode (HCMC vs Rovaniemi) | `docs/screenshots/07-compare.png` | **PASS** (animated champagne great-circle arc + dual comparison + 2016–2025 chart) |
| Mobile Explore (`390×844`) | `docs/screenshots/08-mobile-explore.png` | **PASS** (full portrait framing, `scrollW=390, clientW=390`, 0 overflow) |
| Mobile City Sheet (`Hanoi`) | `docs/screenshots/09-mobile-city.png` | **PASS** (Hanoi positioned above sheet, real `16°`, `81%`, `18.8°C` hist. mean) |
| Console errors / Page errors | — | **PASS** (`consoleErrors: []`, `pageErrors: []`) |

## Known Limitations

- Real hardware FPS (MacBook Air M2 Safari/Chrome 60 FPS, mobile 30+ FPS) was not directly benchmarked in headless SwiftShader (software rendering).
- Automated audio playback auditioning was not performed interactively in headless Chrome; Web Audio API implementation is muted by default and user-triggered.
- Full multi-breakpoint manual drag testing across all 8 listed viewports was sampled via `1440×900` desktop and `390×844` mobile in headless Chrome.
