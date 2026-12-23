# macOS development

From the checkout root verify `python3 --version`, `node -v`, `npm -v`, `git --version` and `make --version`. Use native arm64 Python 3.12 and Node 22.17. Run `make setup PYTHON=python3.12`. Python dependencies use constraints.txt for transitive pins. npm ci reads the lockfile.

Select .venv/bin/python in VS Code. Optionally copy .env.example to .env. LOG_LEVEL defaults to INFO and shell values take priority. Run `.venv/bin/python -m pipeline.main` or `make pipeline`. From elsewhere use `make -C /path/to/MerryMetrics check`.

Run `make help` for targets. Use `make dev` and follow the printed port if 5173 is busy. For missing modules rerun the matching setup target. If native packages fail, compare `uname -m` with `node -p process.arch`. Use `make clean` for stale build caches.

The flat-cache override keeps the ESLint dependency tree compatible with Node 22.17. Recheck the engine requirements before removing it.
