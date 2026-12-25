# Homebase Portfolio

Personal portfolio and project hub built with an Angular frontend and a Python FastAPI backend in one repository:

- **Frontend**: Angular (Signals, lazy-loaded routes, typed `HttpClient`, light/dark themes via CSS custom properties)
- **Backend**: Python 3.12 + FastAPI (routers → services → swappable repository protocols → Pydantic v2 schemas)

## Project Structure

```text
homebase-portfolio/
├── backend/                     # Python 3.12 + FastAPI REST API
│   ├── app/
│   │   ├── api/v1/              # HTTP routers (health, projects, profile, roadmap)
│   │   ├── core/                # Environment-driven configuration (pydantic-settings)
│   │   ├── repositories/        # Swappable storage protocols + JSON file repos
│   │   ├── schemas/             # Pydantic v2 request/response contracts
│   │   ├── services/            # Business logic (filtering, sorting, roadmap moves)
│   │   └── main.py              # FastAPI app factory & CORS middleware
│   ├── data/
│   │   ├── profile.json         # Bio, learning focus, skills, and contact links
│   │   ├── projects.json        # Portfolio project catalog
│   │   └── roadmap.json         # Roadmap milestones for Board & List views
│   └── tests/                   # Isolated pytest + httpx API test suite
└── frontend/                    # Angular SPA
    ├── proxy.conf.json          # Proxies /api -> http://127.0.0.1:8000 in local dev
    └── src/app/
        ├── core/                # Models & services (ThemeService, PortfolioApiService, RoadmapApiService)
        ├── shared/              # Reusable components (Navbar, Footer, BrandLogo, ProjectCard)
        └── features/            # Routed pages (HomePage, AboutPage, RoadmapPage)
```

## Running Locally

### 1. Start the FastAPI Backend (`http://127.0.0.1:8000`)

```bash
cd backend
python3 -m venv .venv
.venv/bin/pip install -e ".[dev]"
.venv/bin/uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Interactive OpenAPI / Swagger docs are available at `http://127.0.0.1:8000/docs`.

### 2. Start the Angular Frontend (`http://localhost:4200`)

```bash
cd frontend
npm ci
npm start
```

`npm start` uses `proxy.conf.json` so `/api/v1/*` requests forward automatically to the FastAPI server.

## Running Tests & Checks

```bash
# Backend API tests
cd backend && .venv/bin/pytest -v

# Frontend formatting check
cd frontend && npx prettier --check .

# Frontend production build
cd frontend && npm run build

# Frontend Vitest unit tests
cd frontend && npm test -- --watch=false
```

## Customizing Content

- **Profile & Contact Links**: Edit `backend/data/profile.json`.
- **Projects**: Add or update entries in `backend/data/projects.json` — the homepage loads them from `GET /api/v1/projects`.
- **Roadmap**: Edit `backend/data/roadmap.json` directly or use Edit Mode in the `/roadmap` UI to add, update, drag, or delete milestones.
