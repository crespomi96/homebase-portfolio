# Homebase Portfolio: Data Flow & State Synchronization

This guide traces how data moves through **Homebase Portfolio** across live **Cloud Firestore & Google SSO** workflows, the **CLI triage loop**, **local FastAPI development**, and **static snapshot fallback**.

## Table of Contents

1. [Runtime Data Paths Overview](#1-runtime-data-paths-overview)
2. [IT Ticketing: Google SSO, Moderated Submissions & Promotion](#2-it-ticketing-google-sso-moderated-submissions--promotion)
3. [CLI Triage Loop (`tickets_cli.py`)](#3-cli-triage-loop-tickets_clipy)
4. [Local Dev Roadmap: Read & Optimistic Write Flow](#4-local-dev-roadmap-read--optimistic-write-flow)
5. [Static Production Snapshots & Fallback Behavior](#5-static-production-snapshots--fallback-behavior)
6. [Roadmap Position Normalization & Rollback Mechanics](#6-roadmap-position-normalization--rollback-mechanics)
7. [Navigation Caching & Scoped View Transitions (`INC-005`)](#7-navigation-caching--scoped-view-transitions-inc-005)
8. [Interview Talking Points](#8-interview-talking-points)

---

## 1. Runtime Data Paths Overview

**Casual / Business Voice:**
Homebase uses the right lane for each job. Public catalog pages (Home, Projects, Roadmap, About Me) read fast pre-built snapshots so pages open immediately. The IT Service Desk (`/tickets`) uses a live cloud database so ticket updates and Google sign-in roles sync right away across tabs and devices. When working locally on the Roadmap, changes save directly to the project's JSON files.

**Technical Voice:**

- **Catalog Reads (`PortfolioApiService` & `RoadmapApiService`)**: Switch between `/api/v1/*` (`staticMode: false` via `frontend/proxy.conf.json` -> FastAPI) and `/api-static/{profile,projects,roadmap}.json` (`staticMode: true` on Firebase Hosting CDN). `getProjects()` and `getProfile()` are cached in memory via `shareReplay({ bufferSize: 1, refCount: false })`.
- **Live IT Service Desk (`TicketService` & `AuthService`)**: Uses modular Firebase Auth + Cloud Firestore `onSnapshot` listeners on `tickets`, `submissions`, and `users`, guarded server-side by `firestore.rules`. Falls back cleanly to read-only `/api-static/tickets.json` if Firebase is unconfigured or offline.
- **Seeded Baseline (`INC-001`..`INC-005`)**: Stored in `backend/data/tickets.json`, exported to `/api-static/tickets.json`, and seeded idempotently into Firestore via `backend/scripts/tickets_cli.py seed`.

---

## 2. IT Ticketing: Google SSO, Moderated Submissions & Promotion

```mermaid
sequenceDiagram
  autonumber
  actor Visitor as "Signed-in Viewer"
  actor Admin as "Admin / Primary Owner"
  participant UI as "TicketsPage & AuthService"
  participant Router as "TicketRoutingService"
  participant Auth as "Firebase Auth (Google SSO)"
  participant Rules as "firestore.rules"
  participant FS as "Cloud Firestore"

  Note over Visitor,FS: 1. Sign In & Safe Profile Sync
  Visitor->>UI: "Click Sign in"
  UI->>Auth: "signInWithPopup(GoogleAuthProvider)"
  Auth-->>UI: "Verified User token (uid, email, email_verified)"
  UI->>Rules: "Create or update users/{uid}"
  Rules-->>FS: "New non-owner forced to role='viewer'; existing role/email immutable"

  Note over Visitor,FS: 2. Private Visitor Submission (Moderated Inbox)
  Visitor->>UI: "Fill New Request form"
  UI->>Router: "computeRoute(category, affected_area, title, description)"
  Router-->>UI: "Live suggested_role + plain-English reason"
  Visitor->>UI: "Submit request"
  UI->>Rules: "Create submissions/{id} (status='pending', submittedByUid=uid)"
  Rules-->>FS: "Validated whitelist, enums & length bounds"
  FS-->>UI: "onSnapshot updates Viewer's own list (where submittedByUid == uid)"

  Note over Admin,FS: 3. Admin Review, Promotion & Dispatch
  FS-->>Admin: "onSnapshot delivers all submissions & tickets"
  Admin->>UI: "Click Promote to Official Ticket"
  UI->>Rules: "isAdmin() creates tickets/{id} with source_submission_id"
  UI->>Rules: "isAdmin() updates submission status='promoted' + promoted_ticket_id"
  Rules-->>FS: "Persisted atomically per write check"
  Admin->>UI: "Click Copy Team Dispatch Prompt"
  UI-->>Admin: "Copies scoped Antigravity prompt with ID, role, area & notes"
```

**Casual / Business Voice:**
When a visitor signs in with Google, they get a safe Viewer account. Any request they send goes into a private waiting inbox that only they and the site owner can see. The app previews which specialist role will handle it, and once the owner approves and promotes the request, it joins the public ticket queue with a complete paper trail linking back to the original submission.

**Technical Voice:**
1. **Least-privilege login sync**: `AuthService` creates `users/{uid}` with `role: 'viewer'` for new non-owner accounts (only verified `michaelcrespo16@gmail.com` can self-create as `'admin'`). Subsequent logins update only `displayName`, `photoURL`, and `lastLoginAt`, matching `firestore.rules`.
2. **Query-rule alignment**: For non-admins, `TicketService` scopes the `submissions` listener with `where('submittedByUid', '==', uid)`. Without that constraint, Firestore would reject the entire query under `allow read`.
3. **Owner lockout protection**: Even an `admin` cannot update `role` on a document where `resource.data.email == "michaelcrespo16@gmail.com"`.

---

## 3. CLI Triage Loop (`tickets_cli.py`)

```mermaid
flowchart LR
  DEV["Engineer / Agent Session"]
  READ["tickets_cli.py list / get / pull --role"]
  REST["Firestore Public REST API (Zero Auth)"]
  WRITE["tickets_cli.py seed / note / status / resolve"]
  ADMIN["firebase-admin SDK (ADC / Service Account)"]
  FS["Cloud Firestore (tickets collection)"]
  UI["Live /tickets Browser View (onSnapshot)"]

  DEV --> READ
  READ -->|"GET JSON + Typed Field Decoding"| REST
  REST --> FS
  DEV --> WRITE
  WRITE -->|"Check credentials safely (no path logging)"| ADMIN
  ADMIN --> FS
  FS -->|"Real-time push"| UI
```

**Casual / Business Voice:**
The owner or a helper agent can check open tickets from the terminal without setting up any passwords or keys. When it is time to post a progress note, change a status, or resolve a ticket, the CLI uses standard Google admin credentials if available and pushes the update straight to the live website.

**Technical Voice:**
- **Zero-auth reads**: `list`, `get`, and `pull --role <role>` call `https://firestore.googleapis.com/v1/projects/mcrespoportfolio/databases/(default)/documents/tickets` and decode Firestore's typed REST wrapper (`stringValue`, `arrayValue`, `mapValue`, `nullValue`, etc.) into clean table or JSON output.
- **Authenticated writes**: `seed`, `note`, `status`, and `resolve` require `firebase-admin` and `GOOGLE_APPLICATION_CREDENTIALS` (or ADC). If missing, the CLI exits gracefully with actionable guidance and never prints credential file paths or contents.

---

## 4. Local Dev Roadmap: Read & Optimistic Write Flow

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
1. **Zero-latency UI feedback**: Before `PATCH` leaves the browser, `RoadmapStore.moveItem()` captures `previousItems` and runs `applyLocalMove()` on `items()`. Every `computed()` column, project group, and progress percentage updates in one reactive pass.
2. **Atomic persistence**: `JsonRoadmapRepository.save_all()` acquires `_ROADMAP_WRITE_LOCK`, writes to a sibling `.json.tmp` file, and calls `Path.replace()` so interrupted writes cannot corrupt `backend/data/roadmap.json`.
3. **Clean rollback**: On network failure or `403 Forbidden`, the `error` callback restores `items.set(previousItems)` and displays an inline error notice.

**Casual / Business Voice:**
Dragging a milestone card locally moves it right away instead of showing a spinner. Behind the scenes, the app confirms the save finished safely. If the local server is off, the card snaps back to its original spot and explains why.

---

## 5. Static Production Snapshots & Fallback Behavior

```mermaid
flowchart LR
  SRC["backend/data/{profile,projects,roadmap,tickets}.json"]
  SCRIPT["backend/scripts/export_static_api.py"]
  SNAP["frontend/public/api-static/*.json"]
  BUILD["ng build (environment.prod.ts -> staticMode: true)"]
  HOST["Firebase Hosting CDN (frontend/dist/frontend/browser)"]
  BROWSER["Visitor Browser (Catalog & Fallback Reads)"]
  DEMO["RoadmapStore Demo Mode (In-Memory Signals)"]

  SRC -->|"Validated by JsonRepository + Services + Pydantic v2"| SCRIPT
  SCRIPT -->|"Writes formatted JSON"| SNAP
  SNAP -->|"Copied as static assets"| BUILD
  BUILD -->|"Deployed by deploy-firebase.yml"| HOST
  HOST -->|"GET /api-static/*.json"| BROWSER
  BROWSER -->|"Click 'Try Drag & Drop'"| DEMO
  DEMO -->|"Click 'Reset Demo' -> re-fetch /api-static/roadmap.json"| BROWSER
```

**Technical Voice:**
- **Zero schema drift**: `export_static_api.py` runs the real FastAPI repositories and services (including featured-first sorting and `RoadmapBoardResponse` rollups) to output `frontend/public/api-static/{profile,projects,roadmap,tickets}.json`. The folder is `.gitignore`d so generated files never duplicate source data in Git.
- **Resilient fallback**: If Firebase is unconfigured, blocked by a network, or mocked out in unit tests, `TicketService` reads `/api-static/tickets.json` read-only so the `/tickets` queue (including `INC-001`..`INC-005`) always renders cleanly.
- **Roadmap Demo Mode**: When `STATIC_MODE` is `true`, Roadmap mutations stay purely in browser memory and **Reset Demo** re-fetches `/api-static/roadmap.json`.

**Casual / Business Voice:**
Before every publish, an automated script double-checks all data files and packages fast snapshots for the live site. Even if a visitor's network blocks the live database, the public ticket history and project catalog still load reliably.

---

## 6. Roadmap Position Normalization & Rollback Mechanics

Both backend (`_normalize_positions` in `backend/app/services/roadmap_service.py`) and frontend (`normalizeLocalPositions` in `frontend/src/app/features/roadmap/roadmap.store.ts`) maintain the same invariant:

1. Milestones are grouped into four ordered stages: `planned`, `designing`, `building`, `shipped`.
2. Within each stage, `position` values are compacted into contiguous `0..N-1` integers.
3. When filtering is active in `RoadmapBoard`, `resolveUnfilteredPosition()` maps a visible drop index back to its true slot in the full unfiltered column so hidden cards never shift unpredictably.

---

## 7. Navigation Caching & Scoped View Transitions (`INC-005`)

**Casual / Business Voice:**
Moving between Home, Projects, Roadmap, About Me, and Tickets feels smooth and immediate. The site loads your background page pieces quietly in advance, remembers project details you already viewed so placeholders do not flash, and keeps the top menu and footer anchored still while only the main content gently fades in.

**Technical Voice:**
- **Observable caching**: `PortfolioApiService.getProjects()` and `getProfile()` apply `shareReplay({ bufferSize: 1, refCount: false })` so repeat route transitions emit cached values synchronously.
- **Route preloading**: `app.config.ts` registers `withPreloading(PreloadAllModules)` alongside `scrollPositionRestoration: 'enabled'`.
- **Scoped CSS View Transitions**: `.app-main` sets `view-transition-name: page-content`, while `.site-header` and `.site-footer` set stationary names (`site-header`, `site-footer`) without jumping animations. Removing global `html { scroll-behavior: smooth; }` prevents delayed scroll jumps across route changes.

---

## 8. Interview Talking Points

1. **"How does `TicketService` avoid Firestore permission errors for Viewer accounts?"**
   "In Firestore, security rules are not filters: a query that could return an unauthorized document fails entirely. For non-admin users, `TicketService` attaches `where('submittedByUid', '==', uid)` on the `submissions` listener so Firestore proves every returned document passes `allow read`."
2. **"Why does `export_static_api.py` invoke the FastAPI service layer instead of copying JSON files?"**
   "Direct file copies skip Pydantic validation and computed fields such as `RoadmapBoardResponse.projects` completion rollups and featured-first sorting. Running the real services guarantees `/api-static/*.json` matches `/api/v1/*` 1-for-1."
3. **"How does `tickets_cli.py` work without committing credentials?"**
   "Reads use Firestore's public REST API directly with typed field decoding and zero credentials. Writes delegate to `firebase-admin` using ADC or `GOOGLE_APPLICATION_CREDENTIALS`, failing gracefully with zero secret-path logging if unconfigured."
