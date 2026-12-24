# Local Development Guide (macOS)

## Prerequisites

- macOS Apple Silicon (tested on M2 / arm64)
- Python 3.12 (3.11+ supported)
- Node.js 22.17+ and npm 10+
- Git and GNU Make

## Setup

From the repository root:

```sh
make setup PYTHON=python3.12
```

This creates `.venv`, installs pinned dependencies from `requirements-dev.txt` (with `constraints.txt`), and runs `npm ci` inside `frontend/`.

Optionally copy `.env.example` to `.env`. `LOG_LEVEL` defaults to `INFO`; shell environment variables override `.env`.

## Daily Commands

| Command | Action |
|---|---|
| `make help` | List all targets |
| `make explore` | Run Phase 1 live source exploration and regenerate notebook |
| `make pipeline` | Run full ETL (`scrape -> geocode -> fetch -> transform -> validate -> load -> export`) |
| `make update` | Incremental refresh (current weather + Dec 25 forecast only) |
| `make dev` | Start Vite dev server (follow printed URL, usually `http://localhost:5173`) |
| `make test` | Run pytest and frontend Node 22 unit tests |
| `make test-python` | Run Python tests only |
| `make test-frontend` | Run frontend unit tests only |
| `make lint` | Run Ruff and ESLint |
| `make format` | Format Python (Ruff) and frontend (Prettier) |
| `make typecheck` | Run `tsc --noEmit` |
| `make build` | Build production frontend into `frontend/dist/` |
| `make check` | Full gate: lint, tests, typecheck, build, and format checks |
| `make clean` | Remove tool and build caches |

## Platform Notes

- Frontend unit tests use Node 22's built-in `--experimental-strip-types --test` runner (requires Node 22.6+).
- `jupyter`/`nbconvert` is optional; `make explore` executes the same logic directly via Python and updates `notebooks/01_data_source_exploration.ipynb`.
- Select `.venv/bin/python` as the Python interpreter in VS Code.
- `flat-cache` override in `frontend/package.json` keeps ESLint compatible with Node 22.17.
