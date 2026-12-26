# Homebase Portfolio: Data Flow & State Synchronization

This guide traces how data moves through **Homebase Portfolio** across both **Local Development** (live Angular + FastAPI persistence) and **Static Production** (Firebase Hosting CDN + browser-only Demo Mode).

## Table of Contents

1. [Two Runtime Data Paths](#1-two-runtime-data-paths)
2. [Local Development: Read & Optimistic Write Flow](#2-local-development-read--optimistic-write-flow)
3. [Static Production: Build-Time Export & Demo Mode](#3-static-production-build-time-export--demo-mode)
4. [Roadmap Position Normalization & Rollback Mechanics](#4-roadmap-position-normalization--rollback-mechanics)
5. [Interview Talking Points](#5-interview-talking-points)

---

## 1. Two Runtime Data Paths

**Casual / Business Voice:**
When the owner works on the site locally, changes made on the Roadmap board save straight to the project's data files so everything is ready to review and publish. Once published to the live website, visitors see a fast, pre-built snapshot of those files. Visitors can still click **Try Drag & Drop** to test moving cards around in their own browser without ever changing the real published data.

**Technical Voice:**
`PortfolioApiService` and `RoadmapApiService` inspect the `STATIC_MODE` `InjectionToken` (`frontend/src/app/core/config/static-mode.token.ts`), whose default factory reads `environment.staticMode`:

- **Local Dev (`staticMode: false`)**: Angular's dev server proxies `/api/*` via `frontend/proxy.conf.json` to FastAPI (`http://127.0.0.1:8000`). Reads and writes hit `/api/v1/*`.
- **Static Production (`staticMode: true`)**: `angular.json` swaps `environment.ts` for `environment.prod.ts` during `ng build`. Reads fetch `/api-static/{profile,projects,roadmap}.json` from Firebase CDN, and `RoadmapStore` handles interactive edits purely in client-side Signals (`isDemoMode === true`).

---

## 2. Local Development: Read & Optimistic Write Flow

```mermaid
sequenceDiagram
  autonumber
  actor User as "Developer in Browser"
  participant UI as "RoadmapBoard / RoadmapLedger"
  participant Store as "RoadmapStore (Signals)"
  participant Api as "RoadmapApiService + proxy.conf.json"
  participant Router as "FastAPI /api/v1/roadmap"
  participant Service as "RoadmapService"
  participant Repo as "JsonRoadmapRepository"
  participant Disk as "backend/data/roadmap.json"

  Note over User,Disk: Initial Board Hydration
  UI->>Store: "ngOnInit() -> loadBoard()"
  Store->>Api: "GET /api/v1/roadmap"
  Api->>Router: "Proxied to 127.0.0.1:8000"
  Router->>Service: "get_board()"
  Service->>Repo: "list_all() -> Pydantic validation"
  Repo-->>Service: "list[RoadmapItem]"
  Service-->>Router: "RoadmapBoardResponse (items + project summaries)"
  Router-->>Store: "200 OK JSON"
  Store->>Store: "Set projectCatalog & items signals -> computed() updates UI"

  Note over User,Disk: Optimistic Drag/Stage Move + Atomic Persist
  User->>UI: "Drop card or change stage dropdown"
  UI->>Store: "moveItem(id, targetStage, targetPos)"
  Store->>Store: "Snapshot previousItems; optimistically update items()"
  Store->>Api: "PATCH /api/v1/roadmap/items/{id}/move"
  Api->>Router: "Depends(require_roadmap_writable)"
  alt "APP_ENV != production (writes allowed)"
    Router->>Service: "move_item(id, payload)"
    Service->>Service: "Clamp index + re-index 0..N-1 per stage"
    Service->>Repo: "save_all(reordered)"
    Repo->>Disk: "Lock -> write .json.tmp -> atomic replace()"
    Router-->>Store: "200 OK RoadmapBoardResponse"
    Store->>Store: "Sync authoritative items & projectCatalog"
  else "Network error or 403 read-only mode"
    Router-->>Store: "403 / 500 Error"
    Store->>Store: "Restore items.set(previousItems) + show error notice"
  end
```

**Technical Voice:**

1. **Zero-latency UI feedback**: Before the `PATCH` request leaves the browser, `RoadmapStore.moveItem()` saves `previousItems` and runs `applyLocalMove()` on `items()`. Because `columnsByStage`, `projectGroups`, and `stats` are `computed()` signals, the UI and progress bars update in the same frame.
2. **Atomic persistence**: On the server, `JsonRoadmapRepository.save_all()` acquires `_ROADMAP_WRITE_LOCK`, writes the serialized JSON to `roadmap.json.tmp`, and calls `temp_path.replace(self._file_path)` so a crash mid-write cannot corrupt `backend/data/roadmap.json`.
3. **Clean rollback**: If the backend is offline or running with `APP_ENV=production` (`403 Forbidden`), the `error` handler restores `this.items.set(previousItems)` and emits an inline error notice. All derived rollups snap back automatically.

**Casual / Business Voice:**
When you drag a milestone card to a new column locally, it snaps into place immediately instead of making you wait on a spinner. Behind the scenes, the app double-checks that the save succeeded. If anything goes wrong (like the server being turned off), the card smoothly returns to its original spot and explains why.

---

## 3. Static Production: Build-Time Export & Demo Mode

```mermaid
flowchart LR
  SRC["backend/data/{profile,projects,roadmap}.json"]
  SCRIPT["backend/scripts/export_static_api.py"]
  SNAP["frontend/public/api-static/*.json"]
  BUILD["ng build (environment.prod.ts -> staticMode: true)"]
  HOST["Firebase Hosting CDN (frontend/dist/frontend/browser)"]
  BROWSER["Visitor Browser (PortfolioApiService / RoadmapApiService)"]
  DEMO["RoadmapStore Demo Mode (In-Memory Signal Mutations)"]

  SRC -->|"Validated by JsonRepository + Services + Pydantic v2"| SCRIPT
  SCRIPT -->|"Writes formatted JSON"| SNAP
  SNAP -->|"Copied as static assets"| BUILD
  BUILD -->|"Deployed by deploy-firebase.yml"| HOST
  HOST -->|"GET /api-static/*.json"| BROWSER
  BROWSER -->|"Click 'Try Drag & Drop'"| DEMO
  DEMO -->|"Click 'Reset Demo' -> re-fetch /api-static/roadmap.json"| BROWSER
```

**Technical Voice:**

- **Build-time snapshot generation**: During CI/CD (`.github/workflows/deploy-firebase.yml`), `backend/scripts/export_static_api.py` instantiates `JsonProjectRepository`, `JsonProfileRepository`, `JsonRoadmapRepository`, `PortfolioService`, and `RoadmapService` to write `frontend/public/api-static/{profile,projects,roadmap}.json`. This output folder is `.gitignore`d so generated snapshots never duplicate source data in Git.
- **Zero-API-write Demo Mode**: When `STATIC_MODE` is `true`, `RoadmapStore.isDemoMode` is `true`. Calling `moveItem()`, `createItem()`, `updateItem()`, or `deleteItem()` mutates `this.items()` in browser memory using `normalizeLocalPositions()` and sends **zero** HTTP `POST`/`PATCH`/`DELETE` requests. Clicking **Reset Demo** calls `loadBoard()`, re-fetching the published `/api-static/roadmap.json` snapshot.

**Casual / Business Voice:**
Before the site goes live, an automated script checks every data file for errors and creates fast, ready-to-serve copies. Visitors get instant page loads anywhere in the world, and anyone hiring or reviewing the site can play with the Roadmap board in Demo Mode without risking real data changes.

---

## 4. Roadmap Position Normalization & Rollback Mechanics

Both the backend (`_normalize_positions` in `backend/app/services/roadmap_service.py`) and the frontend (`normalizeLocalPositions` in `frontend/src/app/features/roadmap/roadmap.store.ts`) enforce the same invariant:

1. Milestones are grouped into the four ordered stages: `planned`, `designing`, `building`, `shipped`.
2. Within each stage, `position` values are compacted into contiguous `0..N-1` integers.
3. When filtering is active in `RoadmapBoard` (for example, filtering by a single project or search term), `resolveUnfilteredPosition()` maps a visible drop slot back to the true index in the full unfiltered column so hidden cards never shift unpredictably.

---

## 5. Interview Talking Points

1. **"How do you handle optimistic updates safely when a save fails?"**
   "`RoadmapStore` captures `previousItems` before applying `applyLocalMove()` to the `items` signal. If the `PATCH /api/v1/roadmap/items/{id}/move` observable errors, the error callback restores `items.set(previousItems)`, and every `computed()` column, ledger group, and percentage rollup reverts automatically."
2. **"Why does `export_static_api.py` call your service layer instead of copying `backend/data/*.json` directly?"**
   "Direct file copies would omit server-computed fields like `RoadmapBoardResponse.projects` progress rollups, `ProjectListResponse.available_statuses`, and featured-first sorting. Running the real services guarantees the static Firebase CDN responses match FastAPI responses 1-for-1."
