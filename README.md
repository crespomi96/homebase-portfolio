# Homebase Portfolio

Personal portfolio and project hub built with an Angular frontend and a Python FastAPI backend in one repository:

- **Frontend**: Angular (Signals, lazy-loaded routes, typed `HttpClient`, light/dark themes via CSS custom properties, `STATIC_MODE` Demo Mode for static hosting)
- **Backend**: Python 3.12 + FastAPI (routers -> services -> swappable repository `Protocol` interfaces -> Pydantic v2 schemas, `APP_ENV=production` read-only guardrail)
- **Static Hosting**: Zero-cost Firebase Hosting Spark Plan deployment using pre-exported `/api-static/*.json` snapshots generated directly from the backend services

## Project Structure

```text
homebase-portfolio/
├── .github/workflows/           # CI (backend, frontend, PR checks, auto-merge) + deploy-firebase.yml
├── firebase.json                # Firebase Hosting config, SPA rewrite, cache & security headers
├── .firebaserc.example          # Template Firebase project mapping (copy to .firebaserc locally)
├── backend/                     # Python 3.12 + FastAPI REST API
│   ├── app/
│   │   ├── api/v1/              # HTTP routers (health, projects, profile, roadmap)
│   │   ├── core/                # Environment-driven configuration (pydantic-settings)
│   │   ├── repositories/        # Swappable storage protocols + atomic JSON file repos
│   │   ├── schemas/             # Pydantic v2 request/response contracts
│   │   ├── services/            # Business logic (filtering, sorting, roadmap moves)
│   │   └── main.py              # FastAPI app factory, CORS, and security headers middleware
│   ├── data/
│   │   ├── profile.json         # Bio, learning focus, skills, and contact links
│   │   ├── projects.json        # Portfolio project catalog
│   │   └── roadmap.json         # Roadmap milestones for Board & List views
│   ├── scripts/
│   │   └── export_static_api.py # Exports validated /api-static/*.json snapshots for static hosting
│   └── tests/                   # Isolated pytest + httpx API, security, and static export tests
├── docs/                        # Architecture, data flow, small-business, timeline, and OPS guides
└── frontend/                    # Angular SPA
    ├── proxy.conf.json          # Proxies /api -> http://127.0.0.1:8000 in local dev
    └── src/
        ├── environments/        # environment.ts (local FastAPI) & environment.prod.ts (staticMode: true)
        └── app/
            ├── core/            # STATIC_MODE token, models, ThemeService, PortfolioApiService, RoadmapApiService
            ├── shared/          # Reusable components (Navbar, Footer, BrandLogo, ProjectCard)
            └── features/        # Routed pages (HomePage, AboutPage, RoadmapPage + Board/Ledger/Drawer)
```

## Documentation

- [Architecture Guide](docs/architecture.md): End-to-end system design, Mermaid diagrams, and interview talking points.
- [Data Flow & State Sync](docs/data-flow.md): Sequence diagrams for local FastAPI persistence, optimistic UI rollback, and static Demo Mode.
- [Small-Business Overview](docs/small-business-overview.md): Plain-English guide to Homebase Portfolio, Job Application Tracker, Gig Tracker, and Roadmap outcomes.
- [Project Timeline & Decisions](docs/project-timeline.md): Six-role workflow, chronological iteration history, and architectural trade-off log.
- [CI/CD, Firebase Hosting & Releases](docs/ops-ci-and-releases.md): GitHub Actions pipelines, Firebase Spark setup, custom domain checklist, and security readiness.

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI / Swagger docs are available at `http://127.0.0.1:8000/docs`. In production mode (`APP_ENV=production`), Roadmap write endpoints (`POST`/`PATCH`/`DELETE`) return `403 Forbidden` unless `ROADMAP_WRITES_ENABLED=true` is explicitly configured.

### 2. Start the Angular Frontend (`http://localhost:4200`)

```bash
cd frontend
npm ci
npm start
```

`npm start` uses `proxy.conf.json` so `/api/v1/*` requests forward automatically to the FastAPI server (`environment.ts`, `staticMode: false`).

## Static Production Build & Firebase Hosting

Production builds (`ng build`) swap `frontend/src/environments/environment.ts` for `frontend/src/environments/environment.prod.ts` (`staticMode: true`), reading pre-exported `/api-static/{profile,projects,roadmap}.json` snapshots and running Roadmap edits in browser-only Demo Mode.

```bash
# 1. Generate validated static JSON snapshots into frontend/public/api-static/
cd backend && .venv/bin/python scripts/export_static_api.py

# 2. Build production bundle into frontend/dist/frontend/browser/
cd ../frontend && npm run build
```

Automated deployments run via `.github/workflows/deploy-firebase.yml` on pushes to `main` once `FIREBASE_SERVICE_ACCOUNT` and `FIREBASE_PROJECT_ID` are configured in GitHub Actions (see [docs/ops-ci-and-releases.md](docs/ops-ci-and-releases.md)).

## Running Tests & Checks

```bash
# Backend API, security & static export tests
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
- **Projects**: Add or update entries in `backend/data/projects.json`. The homepage loads them from `GET /api/v1/projects` (or `/api-static/projects.json` in static builds).
- **Roadmap**: Edit `backend/data/roadmap.json` directly or use Edit Mode in the `/roadmap` UI locally to add, update, drag, or delete milestones.
