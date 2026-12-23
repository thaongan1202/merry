# Architecture proposal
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

Extraction preserves provider responses so parser fixes can run offline. Transformation normalizes units and resolves city identifiers. Quality checks block invalid keys before the loader updates DuckDB. An embedded database keeps setup small and requires a single coordinated writer.

```mermaid
flowchart LR
  Writer[Future Actions job] --> Export[Validated JSON]
  Export --> Build[Vite build]
  Build --> Browser[Static client]
```

Versioned contracts isolate browser releases from Python changes. Each published snapshot stays fixed until a rebuild. Split large history files by year if transfer sizes grow.
