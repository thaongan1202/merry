# MerryMetrics Architecture

```mermaid
flowchart TD
  subgraph Sources["Public Data Sources (Zero-Cost)"]
    W["Wikipedia Capitals (CC BY-SA 4.0)"]
    G["Open-Meteo Geocoding (CC BY 4.0)"]
    F["Open-Meteo Forecast API (CC BY 4.0)"]
    A["Open-Meteo ERA5 Archive (CC BY 4.0)"]
  end

  subgraph Pipeline["Python ETL Pipeline (pipeline/)"]
    EX["Extract: scrape_cities, geocode, fetch_current, fetch_forecast, fetch_historical"]
    RAW["data/raw/ (gitignored snapshots)"]
    TR["Transform: clean_cities, clean_weather, feature_engineering"]
    DQ["Quality: validate.py -> staged validated/ + data_quality_report.json"]
    DB["DuckDB (database/merrymetrics.duckdb)"]
    SQL["sql/schema.sql + sql/analytics.sql"]
    EXP["export_json.py (atomic staging + coverage drop guard)"]
  end

  subgraph Artifacts["Versioned Static Data Contracts"]
    JSON["frontend/public/data/*.json (7 files, ~334 KB)"]
  end

  subgraph Client["Decoupled React Frontend (frontend/)"]
    DS["services/dataService.ts (runtime validation)"]
    HK["hooks/ (useDataset, useClock, useGlobeMarkers)"]
    UT["utils/ (Luxon countdown, formatters, color scales)"]
    UI["pages/ + components/ (Globe.gl, Recharts, theme.css tokens)"]
  end

  W --> EX
  G --> EX
  F --> EX
  A --> EX
  EX --> RAW
  RAW --> TR
  TR --> DQ
  DQ --> DB
  SQL --> DB
  DB --> EXP
  EXP --> JSON
  JSON -->|"Bootstrap on fresh runner"| EX
  JSON --> DS
  DS --> HK
  HK --> UT
  UT --> UI
```

## Key Architectural Principles

1. **Zero-Server Static Architecture**: The frontend reads only versioned static JSON files in `frontend/public/data/`. Vercel hosts pure static assets with zero Python runtime or database credentials.
2. **Idempotency & Replayability**: Raw provider payloads stay isolated in `data/raw/`. DuckDB uses transactional `INSERT ... ON CONFLICT DO UPDATE` upserts so re-running any stage produces identical row counts.
3. **Ephemeral Runner Persistence**: Because GitHub Actions runners do not retain `database/` or `data/raw/`, `pipeline/bootstrap.py` seeds geocoding and historical caches directly from the versioned `frontend/public/data/*.json` files on fresh clones.
4. **Atomic Staged Publication**: `export_json.py` writes and validates all 7 JSON files in a temporary directory before replacing published files, and blocks unexpected coverage drops (e.g., >20% city loss or >10% history loss).
5. **Decoupled Presentation Layer**: All colors, typography, spacing, and temporary globe textures live in `frontend/src/styles/theme.css` and `frontend/src/constants/config.ts`. Business logic, countdown math, runtime validation, and DuckDB SQL remain untouched during future UI redesigns.
6. **Render Performance Isolation**: The 1-second UTC clock (`useClock`) is confined to countdown/header consumers. The 3D globe never remounts or reloads datasets on countdown ticks, and camera position is preserved when stepping through Time Machine years.
