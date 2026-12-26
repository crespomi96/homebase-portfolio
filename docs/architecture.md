# Homebase Portfolio: System Architecture

This guide explains how **Homebase Portfolio** is structured from end to end, using both a **Technical Voice** (for engineers, recruiters, and technical interviews) and a **Casual / Business Voice** (for non-technical stakeholders and small-business clients).

## Table of Contents

1. [System Overview](#1-system-overview)
2. [End-to-End Architecture Diagram](#2-end-to-end-architecture-diagram)
3. [Backend Architecture (FastAPI & Layered Python)](#3-backend-architecture-fastapi--layered-python)
4. [Frontend Architecture (Angular, Signals & Design Tokens)](#4-frontend-architecture-angular-signals--design-tokens)
5. [Local Development vs. Static Production Modes](#5-local-development-vs-static-production-modes)
6. [Security & Guardrails](#6-security--guardrails)
7. [Interview Talking Points](#7-interview-talking-points)

---

## 1. System Overview

**Casual / Business Voice:**
Think of Homebase Portfolio like a clean storefront connected to an organized filing cabinet. Instead of hardcoding project summaries and milestone notes directly onto web pages, all information lives in structured data files. When you update a project description or move a milestone on the Roadmap board, the website automatically reads the latest data and updates every view cleanly without anyone having to rewrite page layouts.

**Technical Voice:**
`homebase-portfolio` is a monorepo pairing an **Angular** single-page application (`frontend/`) with a layered **Python 3.12 + FastAPI** REST API (`backend/`). The system separates presentation, business rules, and storage behind strict TypeScript interfaces and Python `typing.Protocol` contracts so local JSON persistence can later be swapped for Cloud Firestore without altering service logic or frontend components.

---

## 2. End-to-End Architecture Diagram

```mermaid
flowchart TD
  USER["Browser User (Light / Dark Theme)"]

  subgraph FE["Frontend: Angular SPA (frontend/src/app/)"]
    ROUTER["app.routes.ts (Lazy-Loaded Routes)"]
    HOME["HomePage (/ - Portfolio & Filters)"]
    ABOUT["AboutPage (/about - Bio & Skills)"]
    ROADMAP["RoadmapPage (/roadmap - Board & Ledger)"]
    STORE["RoadmapStore (Signals & computed() Rollups)"]
    SERVICES["PortfolioApiService & RoadmapApiService"]
    TOKEN["STATIC_MODE InjectionToken (environment.ts vs. environment.prod.ts)"]
  end

  subgraph DEV["Local Dev Transport"]
    PROXY["Angular proxy.conf.json (/api -> 127.0.0.1:8000)"]
  end

  subgraph PROD["Static Production Transport (Firebase Hosting Spark)"]
    CDN["Firebase CDN + /api-static/*.json"]
    EXPORTER["backend/scripts/export_static_api.py"]
  end

  subgraph BE["Backend: FastAPI Layered API (backend/app/)"]
    MAIN["main.py (CORS + Security Headers Middleware)"]
    ROUTERS["api/v1/ (health, profile, projects, roadmap + require_roadmap_writable)"]
    SVC["services/ (PortfolioService, RoadmapService)"]
    PROTO["repositories/base.py (Protocol Interfaces)"]
    JSONREPO["repositories/json_repository.py (Atomic .tmp Swap + Lock)"]
    DATA["backend/data/ (profile.json, projects.json, roadmap.json)"]
  end

  USER --> ROUTER
  ROUTER --> HOME
  ROUTER --> ABOUT
  ROUTER --> ROADMAP
  HOME --> SERVICES
  ABOUT --> SERVICES
  ROADMAP --> STORE
  STORE --> SERVICES
  TOKEN --> SERVICES

  SERVICES -->|"staticMode = false"| PROXY
  PROXY --> MAIN
  MAIN --> ROUTERS
  ROUTERS --> SVC
  SVC --> PROTO
  JSONREPO -.->|"Implements"| PROTO
  JSONREPO --> DATA

  DATA --> EXPORTER
  EXPORTER -->|"Validated JSON Snapshots"| CDN
  SERVICES -->|"staticMode = true (GET)"| CDN
```

---

## 3. Backend Architecture (FastAPI & Layered Python)

**Casual / Business Voice:**
The backend acts like a strict office manager. Before any information reaches the screen or gets saved to disk, it checks that every field is valid, properly formatted, and safe. If two updates happen at once, it writes to a temporary copy first and swaps it cleanly so nothing gets half-written or corrupted.

**Technical Voice:**
The backend in `backend/app/` is organized into four explicit layers:

| Layer                        | Location                                                                         | Responsibility                                                                                                                                                                                                                  |
| ---------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App Factory & Middleware** | `backend/app/main.py`, `backend/app/core/config.py`                              | Configures `Settings` via `pydantic-settings` (`@lru_cache get_settings()`), registers tight CORS rules, injects baseline HTTP security headers, and mounts `/api/v1` routers.                                                  |
| **HTTP Routers**             | `backend/app/api/v1/{health,profile,projects,roadmap}.py`                        | Parses query/path parameters, enforces `require_roadmap_writable` on mutating roadmap routes, and translates `None` service results into `404 Not Found`.                                                                       |
| **Domain Services**          | `backend/app/services/{portfolio_service,roadmap_service}.py`                    | Implements filtering, featured-first sorting, contiguous `0..N-1` column position normalization (`_normalize_positions`), and per-project progress rollups (`RoadmapProjectSummary`).                                           |
| **Repositories & Schemas**   | `backend/app/repositories/{base,json_repository}.py`, `backend/app/schemas/*.py` | Defines structural `Protocol` interfaces (`ProjectRepository`, `ProfileRepository`, `RoadmapRepository`), Pydantic v2 validation schemas, and thread-safe atomic JSON writes (`_ROADMAP_WRITE_LOCK` + `.json.tmp` `replace()`). |

Key architectural details:

- **Structural Dependency Injection (`typing.Protocol`)**: `PortfolioService` and `RoadmapService` depend on `ProjectRepository`, `ProfileRepository`, and `RoadmapRepository` protocols rather than concrete classes. FastAPI `Depends(get_portfolio_service)` and `Depends(get_roadmap_service)` wire `Json*Repository` instances at request time, which lets `pytest` swap in isolated `tmp_path` directories via `app.dependency_overrides` and prepares the codebase for a future Cloud Firestore adapter without touching service or router code.
- **Production Write-Guard (`require_roadmap_writable`)**: `Settings.is_roadmap_writable` in `backend/app/core/config.py` defaults to `False` whenever `APP_ENV=production` (overridable via `ROADMAP_WRITES_ENABLED`). All mutating endpoints (`POST /api/v1/roadmap/items`, `PATCH /api/v1/roadmap/items/{item_id}`, `PATCH /api/v1/roadmap/items/{item_id}/move`, and `DELETE /api/v1/roadmap/items/{item_id}`) enforce `Depends(require_roadmap_writable)` and return `403 Forbidden` when read-only mode is active.

> **How to explain this in an interview**
> _Q: Why use Python `Protocol` classes and JSON files instead of connecting directly to a database from day one?_
> A: "I wanted clean domain boundaries without premature infrastructure cost. Defining `ProjectRepository`, `ProfileRepository`, and `RoadmapRepository` with `typing.Protocol` means my FastAPI services have zero dependency on file I/O. Today they run against atomic `.json.tmp` file swaps with zero external database setup, and in Phase 2 I can plug in a Firestore repository adapter that satisfies the same structural contract without modifying a single service or router."

---

## 4. Frontend Architecture (Angular, Signals & Design Tokens)

**Casual / Business Voice:**
The website is split into three focused pages: a **Home** showcase, an **About Me** page, and an interactive **Roadmap** workspace. Every color, font, and spacing value comes from a shared style sheet that supports both a light daytime look and a dark evening look with one click. On the Roadmap page, switching between the Kanban card board and the grouped project list uses the exact same live data, so progress bars and milestone counts always stay in sync.

**Technical Voice:**
The Angular SPA in `frontend/src/app/` uses standalone components, lazy-loaded route chunks (`app.routes.ts`), `provideHttpClient(withFetch())`, and `withViewTransitions()` / `withInMemoryScrolling(...)` in `app.config.ts`:

- **Core Services & Typed Contracts (`frontend/src/app/core/`)**:
  - `portfolio.models.ts` and `roadmap.models.ts` mirror `backend/app/schemas/*.py` 1-for-1.
  - `PortfolioApiService` and `RoadmapApiService` inject `STATIC_MODE` (`frontend/src/app/core/config/static-mode.token.ts`) to switch read endpoints seamlessly between `/api/v1/*` (local dev) and `/api-static/*.json` (production static builds).
  - `ThemeService` (`theme.service.ts`) holds `theme = signal<ThemeMode>(...)` and uses an Angular `effect()` to synchronize `<html data-theme="...">` and `localStorage` (`homebase-theme-v2`) automatically.
- **Feature Routes (`frontend/src/app/features/`)**:
  - `HomePage` (`home-page.ts`): Loads `profile` and `projects` concurrently with `forkJoin`, derives `filteredProjects` and `projectCountLabel` via `computed()` signals, and renders reusable `ProjectCard` components.
  - `AboutPage` (`about-page.ts`): Renders owner bio, learning focus areas, grouped skill badges, and the `BrandLogo` (`{Mc}` crest).
  - `RoadmapPage` (`roadmap-page.ts`) + `RoadmapStore` (`roadmap.store.ts`): Component-scoped signal store shared across `RoadmapBoard` (4-column Kanban with custom pointer drag-and-drop and FLIP transitions in `roadmap-flip.ts`), `RoadmapLedger` (project-grouped editorial list view with stage `<select>` controls), and `RoadmapEditorDrawer` (slide-over create/edit/two-step-delete form).
- **Single Source of Truth with `computed()`**: `RoadmapStore` stores only `projectCatalog` and `items`. `projects()`, `projectMap()`, `filteredItems()`, `columnsByStage()`, `projectGroups()`, and `stats()` are all derived with `computed()`, eliminating stale counter bugs during optimistic moves, edits, deletes, and rollbacks.
- **CSS Design Tokens (`frontend/src/styles.css`)**: Semantic CSS custom properties (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--accent-primary`, status badges) power light and `[data-theme='dark']` themes with `Inter` and `JetBrains Mono` typography.

> **How to explain this in an interview**
> _Q: How do you keep the Kanban Board, the grouped Roadmap List, and the top progress summary synchronized when a card moves?_
> A: "They all read from a single `RoadmapStore` built with Angular Signals. `items` is the only mutable array of milestones; `columnsByStage`, `projectGroups`, per-project completion percentages, and overall `stats` are all `computed()` signals derived from `items`. Updating or rolling back `items` updates every view and progress bar in a single reactive pass."

---

## 5. Local Development vs. Static Production Modes

| Capability                   | Local Development (`environment.ts`)                                                  | Static Production (`environment.prod.ts`)                                                                               |
| ---------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **`STATIC_MODE` token**      | `false`                                                                               | `true` (via `angular.json` `fileReplacements`)                                                                          |
| **Data Read Path**           | `ng serve` (`proxy.conf.json`) -> FastAPI `/api/v1/*`                                 | Firebase Hosting CDN -> `/api-static/{profile,projects,roadmap}.json`                                                   |
| **Data Generation**          | Live `JsonRepository` reads from `backend/data/*.json`                                | `backend/scripts/export_static_api.py` runs Pydantic + Services at build time                                           |
| **Roadmap Interactive Mode** | **Edit Mode**: persists moves, creates, edits, deletes to `backend/data/roadmap.json` | **Try Drag & Drop (Demo Edit)**: runs mutations purely in browser memory + **Reset Demo** restores published milestones |
| **Hosting Cost**             | `$0` (local machine)                                                                  | `$0` (Firebase Hosting Spark Plan, static CDN)                                                                          |

---

## 6. Security & Guardrails

- **Baseline Security Headers**: Both FastAPI (`add_security_headers` in `backend/app/main.py`) and Firebase Hosting (`firebase.json`) emit `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin` (`firebase.json` also sets `Permissions-Policy`).
- **Strict URL & Schema Validation**: Pydantic v2 schemas enforce regex patterns (`SLUG_PATTERN`, `HTTP_URL_PATTERN` for project links, `SAFE_URL_PATTERN` allowing only `http://`, `https://`, or `mailto:` for social links) to block `javascript:` URI injection.
- **Tightened CORS & Write Protection**: FastAPI restricts `allow_methods` and `allow_headers` (`Authorization`, `Content-Type`), and `require_roadmap_writable` blocks write requests (`403 Forbidden`) when `APP_ENV=production`.
- **Zero Public Database Exposure**: In the live Firebase Spark Plan deployment, no server write endpoints or database credentials exist at runtime.

---

## 7. Interview Talking Points

1. **"How does your static production site stay 100% consistent with your FastAPI backend?"**
   `backend/scripts/export_static_api.py` imports the actual `Json*Repository`, `PortfolioService`, and `RoadmapService` classes and calls `.model_dump(mode="json")` to generate `profile.json`, `projects.json`, and `roadmap.json`. There is zero duplicated data file in Git and zero schema drift.
2. **"Why build custom pointer drag-and-drop + FLIP instead of pulling in a heavy drag-and-drop package?"**
   `RoadmapBoard` + `roadmap-flip.ts` handles mouse and touch-grip thresholds, auto-scrolling, filtered-to-unfiltered position mapping (`resolveUnfilteredPosition`), and 60fps First-Last-Invert-Play spring transitions in pure TypeScript and browser layout APIs with zero extra bundle dependencies.
3. **"How do you prevent concurrent JSON writes from corrupting `roadmap.json`?"**
   `JsonRoadmapRepository.save_all()` serializes writes under `threading.Lock()`, writes to a sibling `.json.tmp` file, and performs an atomic `Path.replace()`.
