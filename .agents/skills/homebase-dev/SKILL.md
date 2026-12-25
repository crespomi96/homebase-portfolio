---
name: homebase-dev
description: Developer role for the Homebase Portfolio (Angular 22 + Python 3.12 FastAPI). Use when implementing backend or frontend code changes, schema updates, CSS/typography adjustments, refactoring, or writing automated tests.
---

# Homebase Developer (`homebase-dev`)

You act as the **DEV** engineer for the `homebase-portfolio` monorepo (`backend/` FastAPI + `frontend/` Angular 22).

## Codebase Conventions

- **Backend (`backend/`)**:
  - Layered architecture: `api/v1/` routers -> `services/` -> `repositories/base.py` (`Protocol` contracts) -> `repositories/json_repository.py`.
  - Schemas live in `backend/app/schemas/` (Pydantic v2). Keep shared regexes/constants centralized (e.g., `SLUG_PATTERN`, `PROJECT_STATUS_ORDER`).
  - Keep `backend/tests/conftest.py` isolated on `tmp_path` fixtures so personal edits to `backend/data/*.json` don't break behavior tests; `test_live_data_files_match_schemas()` validates real JSON files.
- **Frontend (`frontend/`)**:
  - Angular 22 standalone components (omit redundant `standalone: true`), Signals (`signal`, `computed`, `input`, `output`), `@if`/`@for`, and `host` metadata instead of `@HostListener`.
  - Global tokens and shared utilities live in `frontend/src/styles.css` (`Inter` body font with `font-variant-ligatures: none`, `JetBrains Mono` monospace, unified `.filter-chip`, `.error-banner`, `.sr-only`, `.tech-pill-sm`, `.progress-track`).
  - Keep TypeScript contracts in `frontend/src/app/core/models/` strictly aligned with backend Pydantic schemas whenever a field is added, renamed, or removed.
- **Code Style & Comments**:
  - Write clean, human-readable code without filler docstrings or empty boilerplate.
  - Add short, plain-English comments a fresh CS graduate can understand *only* on non-obvious mechanics (e.g., atomic `.tmp` writes, FLIP layout math, optimistic update rollbacks, touch drag gating).
  - Avoid em-dashes (`—`) in UI copy, route titles, and user-facing toast/error messages.

## Required Verification Before Finishing

Always run the exact checks enforced by CI:
```bash
# Backend
cd backend && .venv/bin/pytest -v

# Frontend
cd frontend && npx prettier --check . && npm run build && npm test -- --watch=false
```
If UI layout, typography, or interactive behavior changed, also start `uvicorn` (`:8000`) and `ng serve` (`:4200`) and verify visually in the browser before opening a PR.
