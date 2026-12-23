# Homebase Portfolio

A full-stack personal portfolio built as a learning-focused polyglot monorepo:
- **Frontend**: Angular 22 (Standalone Components, Signals, lazy-loaded Router, typed `HttpClient`, Editorial Light & Dark Mode with Vanilla CSS custom properties)
- **Backend**: Python 3.12 + FastAPI (Layered Architecture: Routers → Services → swappable Repository Protocols → Pydantic v2 Schemas)

## Project Structure

```text
homebase-portfolio/
├── backend/                     # Python 3.12 + FastAPI REST API
│   ├── app/
│   │   ├── api/v1/              # HTTP routers (health, projects, profile)
│   │   ├── core/                # Environment-driven configuration (pydantic-settings)
│   │   ├── repositories/        # Swappable storage protocols + JSON file repo
│   │   ├── schemas/             # Pydantic v2 API contracts
│   │   ├── services/            # Business logic (filtering, sorting)
│   │   └── main.py              # FastAPI app factory & CORS middleware
│   ├── data/
│   │   ├── profile.json         # Edit this to customize your bio, skills & links
│   │   └── projects.json        # Edit this to update or add new portfolio projects
│   └── tests/                   # pytest + httpx API test suite
└── frontend/                    # Angular 22 SPA
    ├── proxy.conf.json          # Proxies /api -> http://127.0.0.1:8000 in local dev
    └── src/app/
        ├── core/                # Models & singleton services (ThemeService, PortfolioApiService)
        ├── shared/              # Reusable UI components (Navbar, Footer, ProjectCard)
        └── features/            # Routed feature pages (HomePage, AboutPage)
```

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```bash
cd backend
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI / Swagger docs are available at `http://127.0.0.1:8000/docs`.

### 2. Start the Angular Frontend (`http://localhost:4200`)

```bash
cd frontend
npm start
```

`npm start` uses `proxy.conf.json` so `/api/v1/*` requests forward automatically to the FastAPI server.

## Running Tests

```bash
# Backend API tests
cd backend && .venv/bin/pytest -v

# Frontend Vitest unit tests
cd frontend && npm test -- --watch=false

# Frontend production build check
cd frontend && npm run build
```

## Customizing Your Portfolio

- **About Me & Contact Links**: Update `backend/data/profile.json`.
- **Projects (Adding Future Projects)**: Add a new entry to `backend/data/projects.json` — the Angular homepage automatically picks it up from `GET /api/v1/projects` with zero template edits.
