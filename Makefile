PYTHON ?= python3
BIN = .venv/bin
TASKS = help setup setup-python setup-frontend explore scrape geocode fetch-current fetch-history fetch-forecast transform validate load analytics export pipeline update dev test test-python test-frontend lint format typecheck build check clean
.PHONY: $(TASKS)

help:
	@echo "Available targets:"
	@echo "  setup          Install Python and frontend dependencies"
	@echo "  explore        Run Phase 1 live source exploration and rebuild notebook"
	@echo "  scrape         Scrape Wikipedia national capitals and build candidates"
	@echo "  geocode        Resolve cities with Open-Meteo Geocoding API (cached)"
	@echo "  fetch-current  Fetch current weather observations"
	@echo "  fetch-history  Fetch historical Dec 25 weather (2016-2025)"
	@echo "  fetch-forecast Fetch upcoming Dec 25 forecast when within horizon"
	@echo "  transform      Clean and normalize cities, weather, and features"
	@echo "  validate       Run data quality checks and write report"
	@echo "  load           Load validated datasets into DuckDB"
	@echo "  analytics      Run reusable SQL analytics against DuckDB"
	@echo "  export         Export validated JSON datasets to frontend/public/data"
	@echo "  pipeline       Execute the complete end-to-end ETL workflow"
	@echo "  update         Incremental refresh (current + forecast; bootstraps if needed)"
	@echo "  dev            Start the Vite frontend development server"
	@echo "  test           Run Python and frontend unit tests"
	@echo "  lint           Run Ruff and ESLint"
	@echo "  format         Format Python and frontend code"
	@echo "  typecheck      Run TypeScript type checking"
	@echo "  build          Build the production frontend bundle"
	@echo "  check          Run lint, tests, typecheck, format checks, and build"
	@echo "  clean          Remove build and tool caches"

setup: setup-python setup-frontend
setup-python:
	$(PYTHON) -m venv .venv
	$(BIN)/python -m pip install -r requirements-dev.txt
setup-frontend:
	cd frontend && npm ci

explore:
	$(BIN)/python scripts/explore_sources.py
scrape:
	$(BIN)/python -m pipeline.main scrape
geocode:
	$(BIN)/python -m pipeline.main geocode
fetch-current:
	$(BIN)/python -m pipeline.main fetch-current
fetch-history:
	$(BIN)/python -m pipeline.main fetch-history
fetch-forecast:
	$(BIN)/python -m pipeline.main fetch-forecast
transform:
	$(BIN)/python -m pipeline.main transform
validate:
	$(BIN)/python -m pipeline.main validate
load:
	$(BIN)/python -m pipeline.main load
analytics:
	$(BIN)/python -m pipeline.main analytics
export:
	$(BIN)/python -m pipeline.main export
pipeline:
	$(BIN)/python -m pipeline.main pipeline
update:
	$(BIN)/python -m pipeline.main update

dev:
	cd frontend && npm run dev

test-python:
	$(BIN)/python -m pytest -q
test-frontend:
	cd frontend && npm test
test: test-python test-frontend

lint:
	$(BIN)/ruff check pipeline tests scripts
	cd frontend && npm run lint
format:
	$(BIN)/ruff format pipeline tests scripts
	cd frontend && npm run format
typecheck:
	cd frontend && npm run typecheck
build:
	cd frontend && npm run build
check: lint test typecheck build
	$(BIN)/ruff format --check pipeline tests scripts
	cd frontend && npm run check
clean:
	rm -rf .pytest_cache .ruff_cache frontend/dist frontend/node_modules/.vite
