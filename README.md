# Homebase Portfolio

Personal portfolio, project hub, and live IT ticketing service desk built with Angular, Firebase, and a Python FastAPI contract layer in one monorepo:

- **Live Production Stack**: Angular SPA on **Firebase Hosting** backed by **Cloud Firestore** (real-time listeners + `firestore.rules`) and **Firebase Auth** (Google SSO with `admin` / `viewer` RBAC and primary owner lockout protection)
- **Local Dev & Phase 2 Cloud Run Track**: Python 3.12 + **FastAPI** + **Pydantic v2** + **Pytest** (routers, domain services, `typing.Protocol` repositories, atomic JSON persistence, and `APP_ENV=production` write guardrails)
- **Static Snapshot Fallback**: Pre-exported `/api-static/{profile,projects,roadmap,tickets}.json` snapshots generated directly from the FastAPI service layer for fast catalog reads and offline/unconfigured fallback

## Table of Contents

1. [Project Structure](#project-structure)
2. [Application Routes](#application-routes)
3. [IT Ticketing System & CLI](#it-ticketing-system--cli)
4. [Recent Audit Log (`INC-001`..`INC-005`)](#recent-audit-log-inc-001inc-005)
5. [Documentation](#documentation)
6. [Running Locally](#running-locally)
7. [Production Build & Firebase Hosting](#production-build--firebase-hosting)
8. [Running Tests & Checks](#running-tests--checks)
9. [Customizing Content](#customizing-content)

## Project Structure

```text
homebase-portfolio/
├── .github/workflows/             # CI (backend, frontend, PR checks, auto-merge) + deploy-firebase.yml
├── firebase.json                  # Hosting config, Firestore rules/indexes link, cache & security headers
├── firestore.rules                # RBAC security rules for tickets, submissions, and users collections
├── firestore.indexes.json         # Composite Firestore indexes
├── .firebaserc.example            # Template Firebase project mapping (copy to .firebaserc locally)
├── backend/                       # Python 3.12 + FastAPI local API & Phase 2 Cloud Run track
│   ├── app/
│   │   ├── api/v1/                # HTTP routers (health, projects, profile, roadmap, tickets)
│   │   ├── core/                  # Environment-driven configuration (pydantic-settings)
│   │   ├── repositories/          # Swappable storage protocols + atomic JSON file repos
│   │   ├── schemas/               # Pydantic v2 request/response contracts (incl. ticket & safe URL checks)
│   │   ├── services/              # Business logic (portfolio, roadmap, ticket routing & service)
│   │   └── main.py                # FastAPI app factory, CORS, and security headers middleware
│   ├── data/
│   │   ├── profile.json           # Bio, learning focus, skills, and contact links
│   │   ├── projects.json          # Portfolio project catalog (featured + internal route links)
│   │   ├── roadmap.json           # Roadmap milestones for Board & List views
│   │   └── tickets.json           # Seeded audit tickets (INC-001..INC-005)
│   ├── scripts/
│   │   ├── export_static_api.py   # Exports validated /api-static/*.json snapshots
│   │   └── tickets_cli.py         # Zero-auth REST reads + firebase-admin writes for agent/CLI triage
│   └── tests/                     # Isolated pytest + httpx API, security, CLI, and static export tests
├── docs/                          # Architecture, data flow, small-business, timeline, and OPS guides
└── frontend/                      # Angular SPA (Signals, lazy preloaded routes, Firebase Web SDK)
    ├── proxy.conf.json            # Proxies /api -> http://127.0.0.1:8000 in local dev
    └── src/
        ├── environments/          # environment.ts (local FastAPI) & environment.prod.ts (staticMode: true)
        └── app/
            ├── core/              # firebase.config, AuthService, STATIC_MODE, ThemeService, API services
            ├── shared/            # Reusable components (Navbar with SSO popover, Footer, ProjectCard)
            └── features/          # Routed pages (home, projects, roadmap, about, tickets)
```

## Application Routes

| Route | Component | Purpose |
| --- | --- | --- |
| `/` | `HomePage` | Hero overview, Featured Projects (`featured === true`) with **View All Projects** CTA, and stack highlights |
| `/projects` | `ProjectsPage` | Full project catalog with status filter chips (`Live`, `In Progress`, `Planned`) |
| `/roadmap` | `RoadmapPage` | Kanban Board, grouped Roadmap List, and editor drawer (live local JSON or browser Demo Mode) |
| `/about` | `AboutPage` | Owner bio, learning focus, **Tech Stack & Practices**, and contact links |
| `/tickets` | `TicketsPage` | ServiceNow-style IT Ticketing System: public queue, moderated `submissions` inbox, auto-triage preview, dispatch prompts, and Admin RBAC panel |

All lazy route chunks preload in the background via `PreloadAllModules`, catalog reads are cached with `shareReplay`, and CSS view transitions animate only `page-content` while keeping `site-header` and `site-footer` stationary.

## IT Ticketing System & CLI

The `/tickets` service desk runs live on **Cloud Firestore** and **Firebase Auth (Google SSO)** with three collections guarded by `firestore.rules`:

- **`tickets/{id}`**: Publicly readable queue (`14`-key whitelist); admin-only writes.
- **`submissions/{id}`**: Private moderated visitor inbox (`15`-key whitelist). Signed-in `viewer` accounts can create `pending` requests and read only their own; `admin` accounts can read all and promote or dismiss them.
- **`users/{uid}`**: Signed-in user profiles (`7`-key whitelist) with `viewer` or `admin` roles. New non-owner accounts default to `viewer`, and the primary owner account (`michaelcrespo16@gmail.com` with `email_verified == true`) is protected from demotion in both rules and UI.

Every ticket runs through a **deterministic auto-triage routing matrix** shared identically across Python (`backend/app/services/ticket_routing.py`) and TypeScript (`TicketRoutingService`), routing across all six Homebase roles (`homebase-security`, `homebase-ops`, `homebase-marketer`, `homebase-tech-writer`, `homebase-pm`, `homebase-dev`). Ticket detail drawers include a 1-click **Copy Team Dispatch Prompt** button to launch scoped agent runs.

From the terminal, `backend/scripts/tickets_cli.py` supports:

```bash
# Zero-auth reads directly from Firestore public REST API
python backend/scripts/tickets_cli.py list
python backend/scripts/tickets_cli.py get INC-002
python backend/scripts/tickets_cli.py pull --role homebase-marketer

# Authenticated writes via firebase-admin (requires GOOGLE_APPLICATION_CREDENTIALS or ADC)
python backend/scripts/tickets_cli.py seed
python backend/scripts/tickets_cli.py note INC-002 --author "Michael" --role owner --body "Reviewing slug options."
python backend/scripts/tickets_cli.py status INC-002 in_progress
python backend/scripts/tickets_cli.py resolve INC-002 --summary "Updated LinkedIn vanity URL."
```

When `firebase-admin` or credentials are not configured locally, read commands continue working with zero credentials and write commands exit cleanly with guidance instead of printing credential paths.

## Recent Audit Log (`INC-001`..`INC-005`)

Five seeded audit tickets track the latest portfolio upgrade:

- **`INC-001`** (`resolved`, `homebase-marketer`): Replaced About page heading `"Technologies & Methodologies"` with `"Tech Stack & Practices"`.
- **`INC-002`** (`waiting_on_owner`, `homebase-marketer`): LinkedIn custom vanity URL slug in `backend/data/profile.json`; intentionally waiting on the owner to pick and share a custom handle.
- **`INC-003`** (`resolved`, `homebase-marketer`): Aligned live production copy across `profile.json`, Home, About, Footer, and `index.html` with Angular + Firebase Hosting + Cloud Firestore + Firebase Auth, framing FastAPI as local dev and Phase 2 Cloud Run.
- **`INC-004`** (`resolved`, `homebase-dev`): Added dedicated `/projects` catalog route, focused `/` on Featured Projects, and enabled safe internal `routerLink` navigation on `ProjectCard`.
- **`INC-005`** (`resolved`, `homebase-dev`): Added `shareReplay` caching, `PreloadAllModules`, scoped view transitions, and removed global `scroll-behavior: smooth` conflicts.

## Documentation

- [Architecture Guide](docs/architecture.md): End-to-end system design, live Firebase vs. local FastAPI layers, IT Ticketing routing matrix, Mermaid diagrams, and interview talking points.
- [Data Flow & State Sync](docs/data-flow.md): Sequence diagrams for Firestore real-time sync, moderated submissions, CLI loops, optimistic Roadmap updates, and static snapshot fallback.
- [Small-Business Overview](docs/small-business-overview.md): Plain-English guide to Homebase Portfolio, Job Application Tracker, Gig Tracker, Roadmap, and IT Ticketing outcomes.
- [Project Timeline & Decisions](docs/project-timeline.md): Six-role workflow, chronological iteration history, and architectural trade-off log.
- [CI/CD, Firebase Hosting & Releases](docs/ops-ci-and-releases.md): GitHub Actions pipelines, Firebase setup, custom domain checklist, and security readiness.

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI / Swagger docs are available at `http://127.0.0.1:8000/docs`. In production mode (`APP_ENV=production`), Roadmap and Ticket write endpoints return `403 Forbidden` unless explicitly enabled.

### 2. Start the Angular Frontend (`http://localhost:4200`)

```bash
cd frontend
npm ci
npm start
```

`npm start` uses `proxy.conf.json` so `/api/v1/*` requests forward automatically to the FastAPI server (`environment.ts`, `staticMode: false`).

## Production Build & Firebase Hosting

Production builds (`ng build`) swap `frontend/src/environments/environment.ts` for `frontend/src/environments/environment.prod.ts` (`staticMode: true`). Catalog pages read pre-exported `/api-static/{profile,projects,roadmap}.json` snapshots, while `/tickets` connects live to Cloud Firestore and Firebase Auth (falling back cleanly to `/api-static/tickets.json` if unconfigured or offline).

```bash
# 1. Generate validated static JSON snapshots into frontend/public/api-static/
cd backend && .venv/bin/python scripts/export_static_api.py

# 2. Build production bundle into frontend/dist/frontend/browser/
cd ../frontend && npm run build
```

Automated deployments run via `.github/workflows/deploy-firebase.yml` on pushes to `main` (see [docs/ops-ci-and-releases.md](docs/ops-ci-and-releases.md)).

## Running Tests & Checks

```bash
# Backend API, routing, CLI, security & static export tests
cd backend && .venv/bin/pytest -v

# Frontend formatting check
cd frontend && npx prettier --check .

# Frontend production build
cd frontend && npm run build

# Frontend Vitest unit & interaction tests
cd frontend && npm test -- --watch=false
```

## Customizing Content

- **Profile & Contact Links**: Edit `backend/data/profile.json`.
- **Projects**: Add or update entries in `backend/data/projects.json`. Set `"featured": true` to appear on `/` as well as `/projects`. Internal routes such as `"/tickets"` open in-app; external `https://` URLs open in a new tab.
- **Roadmap**: Edit `backend/data/roadmap.json` directly or use Edit Mode in the `/roadmap` UI locally to add, update, drag, or delete milestones.
- **Tickets**: Manage live tickets in `/tickets` (when signed in as `admin`), via `backend/scripts/tickets_cli.py`, or update seeded defaults in `backend/data/tickets.json`.
