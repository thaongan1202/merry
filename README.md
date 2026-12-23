# MerryMetrics

**Explore Christmas Through Data.**

How does Christmas weather vary across cities and years? This learning project follows that question from public records to an interactive globe. The goal is to practice reproducible ingestion, analytical SQL and communication of missing data.

## Status

Phase 0 provides local tooling, infrastructure tests, a configuration check and a minimal React page. Collection, local countdowns, snowfall comparisons, historical charts, globe interactions and deployment are planned. No weather observations ship with this repository.

## Planned architecture

```mermaid
flowchart TD
  A[Wikipedia and public lists] --> B[Python scraper]
  B --> C[Geocoding]
  C --> D[Weather APIs]
  D --> E[Raw snapshots]
  E --> F[Clean and validate]
  F --> G[DuckDB and SQL]
  G --> H[Static JSON]
  H --> I[React and Vite]
  I --> J[Vercel]
```

Requests, Beautiful Soup and lxml will handle ingestion. Pandas will prepare DuckDB inputs. The TypeScript client will use Tailwind, Globe.gl, Three.js, Recharts and Luxon. Static files let the website run independently of Python.

## Local setup

Use Python 3.12, Node 22.17 with npm, Git and Make. From the repository root run

```sh
make setup
make pipeline
make check
make dev
```

Open the URL printed by Vite. See [development](docs/DEVELOPMENT.md) for interpreter selection and troubleshooting.

| Command | Purpose |
|---|---|
| make help | List targets |
| make setup-python / make setup-frontend | Install one environment |
| make test / make lint | Run pytest or both linters |
| make format / make typecheck | Format sources or check types |
| make build / make clean | Build static assets or clear build and tool caches |

## Repository map

- `pipeline/` contains configuration, paths, logging and future ETL stages.
- `data/`, `database/`, `sql/` and `notebooks/` separate files, local storage, queries and exploration.
- `frontend/src/` holds React code and provisional contracts. `frontend/public/data/` will receive exports.
- `tests/`, `.github/` and `docs/` hold verification, workflows and design notes.

## Next steps

Review [candidate sources](docs/DATA_SOURCES.md) and record permissions and attribution for Wikipedia and Open-Meteo before collecting data. The [roadmap](docs/ROADMAP.md) moves through ingestion, validation, SQL and JSON before visualization. A future [Vercel build](docs/DEPLOYMENT.md) will serve the frontend with approved exports. Weather automation is inactive.
