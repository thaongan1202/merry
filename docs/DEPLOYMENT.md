# Deployment Guide (GitHub + Vercel + GitHub Actions)

MerryMetrics uses **zero-cost infrastructure**: GitHub Actions executes the Python ETL pipeline, commits validated static JSON files into `frontend/public/data/`, and Vercel builds and serves the static React app.

> **Important:** Do **not** commit secrets, `.env` files, `database/*.duckdb`, or `data/raw/*`.

## 1. Vercel Configuration

Connect the GitHub repository to Vercel with:

| Setting | Value |
|---|---|
| Framework Preset | `Vite` |
| Root Directory | `frontend` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm ci` (default) |
| Environment Variables | None required (no API keys in frontend!) |

`frontend/vercel.json` is already configured with SPA rewrites (excluding `/data/*`, `/textures/*`, `/assets/*`) and sensible cache headers:
- `/data/*`: `public, max-age=300, s-maxage=900, stale-while-revalidate=3600`
- `/textures/*`: `public, max-age=604800, immutable`

## 2. GitHub Repository & Actions Permissions

1. Push the repository to GitHub (after reviewing all local changes).
2. Open **Settings → Actions → General → Workflow permissions**.
3. Enable **Read and write permissions** (required only for `update-weather.yml` to commit refreshed JSON).
4. Inspect the **CI** workflow (`.github/workflows/ci.yml`) on `main` — both `python` and `frontend` jobs must pass.

## 3. First Manual Data Pipeline Run

1. Open **Actions → Update Weather Data**.
2. Click **Run workflow** with `mode = update` (or `full` to rebuild all 2016–2025 history).
3. Confirm all 7 files in `frontend/public/data/` are verified and `data_quality.json` passes.

## 4. Vercel Hobby Plan & Automated Commit Author Caveat

**Key free-tier limitation verified during implementation:**
- On **Vercel Hobby (private repositories)**, native Git integration rejects deployments whose Git commit author does not match the Vercel account owner (e.g., `github-actions[bot]`).
- On **public repositories**, Vercel typically allows automated commits, or you may see `[skip ci]` suppress unintended CI loops.

**Zero-cost alternatives if Vercel blocks `github-actions[bot]` commits:**
1. **Deploy via Vercel CLI in GitHub Actions (Recommended for private repos):** Add `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` as GitHub Secrets and add a step running `npx vercel --prod --yes --token=$VERCEL_TOKEN` after JSON validation.
2. **Use your own commit author metadata** matching your Vercel Hobby account email in the workflow (with caution regarding commit history).
3. **Public repository + Deploy Hook:** Call a Vercel Deploy Hook URL stored as a GitHub Secret (`curl -X POST "$VERCEL_DEPLOY_HOOK"`) right after `git push` succeeds.

## 5. Enabling / Disabling Hourly Scheduled Updates

Scheduled updates in `.github/workflows/update-weather.yml` are **commented out by default**:

```yaml
# schedule:
#   - cron: "17 * * * *" # Hourly at minute 17 UTC (off-peak)
```

- **To enable:** Uncomment those 2 lines and commit to `main`.
- **To disable:** Comment them out again, or disable the workflow in **GitHub Actions → Update Weather Data → ... → Disable workflow**.
- **Quota impact:** Each hourly run makes ~6 Open-Meteo Forecast requests (~144/day, **1.44%** of the 10,000/day free limit).

## 6. Post-Deployment Verification Checklist

- [ ] Homepage loads with no console errors.
- [ ] `https://<your-domain>/data/metadata.json` returns HTTP 200 valid JSON.
- [ ] `https://<your-domain>/textures/earth-dark.jpg` returns HTTP 200.
- [ ] 3D globe renders and markers match city coordinates.
- [ ] Search, city details, live countdown, Time Machine, and Analytics work.
- [ ] Footer displays data attribution for Wikipedia & Open-Meteo.
- [ ] Stale banner appears appropriately if snapshot age > 3 hours.

## 7. Troubleshooting

- **Build fails with missing JSON:** Run `make pipeline` locally and commit `frontend/public/data/*.json`.
- **Coverage drop refusal in Actions:** Check Open-Meteo status or inspect `data_quality.json`; the pipeline intentionally preserves the last known good dataset rather than publishing partial data.
- **Vercel deploy blocked by commit author:** Switch to Deploy Hook or Vercel CLI token deployment (Section 4).
