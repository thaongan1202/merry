PYTHON ?= python3
BIN = .venv/bin
TASKS = help setup setup-python setup-frontend dev pipeline test lint format typecheck build check clean
.PHONY: $(TASKS)
help:
	@echo $(TASKS)
setup: setup-python setup-frontend
setup-python:
	$(PYTHON) -m venv .venv
	$(BIN)/python -m pip install -r requirements-dev.txt
setup-frontend:
	cd frontend && npm ci
dev:
	cd frontend && npm run dev
pipeline:
	$(BIN)/python -m pipeline.main
test:
	$(BIN)/python -m pytest -q
lint:
	$(BIN)/ruff check pipeline tests
	cd frontend && npm run lint
format:
	$(BIN)/ruff format pipeline tests
	cd frontend && npm run format
typecheck:
	cd frontend && npm run typecheck
build:
	cd frontend && npm run build
check: lint test typecheck build
	$(BIN)/ruff format --check pipeline tests
	cd frontend && npm run check
clean:
	rm -rf .pytest_cache .ruff_cache frontend/dist frontend/node_modules/.vite
