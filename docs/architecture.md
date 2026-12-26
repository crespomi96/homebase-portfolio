# Homebase Portfolio: System Architecture

This guide explains how **Homebase Portfolio** is structured from end to end, using both a **Technical Voice** (for engineers, recruiters, and technical interviews) and a **Casual / Business Voice** (for non-technical stakeholders and small-business clients).

## Table of Contents

1. [System Overview](#1-system-overview)
2. [End-to-End Architecture Diagram](#2-end-to-end-architecture-diagram)
3. [Live Production Stack (Firebase Hosting, Firestore & Auth)](#3-live-production-stack-firebase-hosting-firestore--auth)
4. [IT Ticketing System & Auto-Triage Matrix (`/tickets`)](#4-it-ticketing-system--auto-triage-matrix-tickets)
5. [Backend Architecture (Local FastAPI & Phase 2 Cloud Run Track)](#5-backend-architecture-local-fastapi--phase-2-cloud-run-track)
6. [Frontend Architecture (Angular, Signals & Navigation)](#6-frontend-architecture-angular-signals--navigation)
7. [Security, RBAC & Guardrails](#7-security-rbac--guardrails)
8. [Recent Audit Log (`INC-001`..`INC-005`)](#8-recent-audit-log-inc-001inc-005)
9. [Interview Talking Points](#9-interview-talking-points)

---

## 1. System Overview

**Casual / Business Voice:**
Think of Homebase Portfolio like a clean storefront backed by two well-organized desks. The public catalog pages (Home, Projects, Roadmap, and About Me) load instantly from ready-to-serve snapshots so visitors never wait on slow servers. Alongside them sits a live **IT Service Desk** (`/tickets`) where visitors can sign in with Google to submit a private request, and the site owner can review, assign, track notes, and resolve issues in real time without paying for heavy backend servers.

**Technical Voice:**
`homebase-portfolio` is a monorepo pairing an **Angular** single-page application (`frontend/`) with a **Firebase** live production backend (**Firebase Hosting**, **Cloud Firestore**, **Firebase Auth** with Google SSO) and a layered **Python 3.12 + FastAPI** backend (`backend/`).

- **Live Production (`mcrespoportfolio.web.app`)**: Serves the compiled Angular bundle and `/api-static/{profile,projects,roadmap,tickets}.json` snapshots from Firebase Hosting CDN, while `/tickets` connects directly to Cloud Firestore (`FIRESTORE_NATIVE`) and Firebase Auth protected by `firestore.rules`.
- **Local Dev & Phase 2 Cloud Run Track**: Runs Python 3.12 + FastAPI + Pydantic v2 + Pytest behind `typing.Protocol` repository interfaces and atomic JSON file persistence. The same service layer generates the static CDN snapshots and provides a ready path to deploy FastAPI on Cloud Run in Phase 2 without rewriting Angular components.

---

## 2. End-to-End Architecture Diagram

```mermaid
flowchart TD
  USER["Browser User (Light / Dark Theme)"]

  subgraph FE["Frontend: Angular SPA (frontend/src/app/)"]
    ROUTER["app.routes.ts (PreloadAllModules + Scoped View Transitions)"]
    HOME["HomePage (/) - Featured Projects"]
    PROJECTS["ProjectsPage (/projects) - Full Catalog & Filters"]
    ROADMAP["RoadmapPage (/roadmap) - Board, Ledger & Drawer"]
    ABOUT["AboutPage (/about) - Bio & Tech Stack"]
    TICKETS["TicketsPage (/tickets) - IT Service Desk"]
    AUTH["AuthService (Google SSO Signals)"]
    TSVC["TicketService + TicketRoutingService"]
    PSVC["PortfolioApiService (shareReplay) & RoadmapApiService"]
  end

  subgraph FB["Live Production (Firebase - mcrespoportfolio)"]
    CDN["Firebase Hosting CDN + /api-static/*.json"]
    FBAUTH["Firebase Auth (Google SSO)"]
    RULES["firestore.rules (Owner, Admin, Viewer RBAC)"]
    FS["Cloud Firestore (tickets, submissions, users)"]
  end

  subgraph BE["Local Dev & Phase 2 Cloud Run (backend/)"]
    MAIN["main.py (CORS + Security Headers)"]
    ROUTERS["api/v1/ (health, profile, projects, roadmap, tickets)"]
    SVC["services/ (Portfolio, Roadmap, Ticket & ticket_routing.py)"]
    PROTO["repositories/ (Protocol Interfaces + Atomic JSON Repos)"]
    DATA["backend/data/ (profile, projects, roadmap, tickets.json)"]
    EXPORTER["scripts/export_static_api.py"]
    CLI["scripts/tickets_cli.py (REST Read + firebase-admin Write)"]
  end

  USER --> ROUTER
  ROUTER --> HOME
  ROUTER --> PROJECTS
  ROUTER --> ROADMAP
  ROUTER --> ABOUT
  ROUTER --> TICKETS

  HOME --> PSVC
  PROJECTS --> PSVC
  ABOUT --> PSVC
  ROADMAP --> PSVC
  TICKETS --> AUTH
  TICKETS --> TSVC

  PSVC -->|"staticMode = true (GET)"| CDN
  PSVC -->|"staticMode = false (proxy.conf.json)"| MAIN
  AUTH --> FBAUTH
  TSVC -->|"onSnapshot / Writes"| RULES
  RULES --> FS
  TSVC -.->|"Offline / Unconfigured Fallback"| CDN

  MAIN --> ROUTERS
  ROUTERS --> SVC
  SVC --> PROTO
  PROTO --> DATA
  DATA --> EXPORTER
  EXPORTER -->|"Validated Snapshots"| CDN

  CLI -->|"Zero-auth Public REST Read"| FS
  CLI -->|"firebase-admin Write (when configured)"| FS
```

---

## 3. Live Production Stack (Firebase Hosting, Firestore & Auth)

**Casual / Business Voice:**
Instead of paying for an always-on server just to keep a portfolio and help desk running, the live website uses Google's managed Firebase services. Static pages load fast worldwide, Google handles sign-in safely with zero custom passwords to leak, and the database updates every open screen the instant a ticket changes.

**Technical Voice:**

| Component | Configuration / Location | Responsibility |
| --- | --- | --- |
| **Firebase Hosting** | `firebase.json`, `.github/workflows/deploy-firebase.yml` | Serves `frontend/dist/frontend/browser/`, SPA fallback rewrite, static `/api-static/*.json` snapshots, and security headers including `Cross-Origin-Opener-Policy: same-origin-allow-popups` for Google Sign-In popups. |
| **Firebase Auth** | `frontend/src/app/core/config/firebase.config.ts`, `auth.service.ts` | Google SSO via `signInWithPopup`. Exposes reactive Signals (`user`, `profile`, `role`, `isAdmin`, `isOwner`, `authReady`, `firebaseConfigured`, `authError`). Zero login wall for public browsing. |
| **Cloud Firestore** | Project `mcrespoportfolio` (`FIRESTORE_NATIVE`, `STANDARD`) | Hosts `tickets/{id}`, `submissions/{id}`, and `users/{uid}` with real-time `onSnapshot` listeners in `TicketService`. |
| **Security Rules & Indexes** | `firestore.rules`, `firestore.indexes.json` | Server-side enforcement of authentication, `isOwner()` / `isAdmin()` / `viewer` RBAC, exact key whitelists, enum validation, string length caps, and default catch-all deny. |
| **Graceful Fallback** | `frontend/public/api-static/tickets.json` | When Firebase is unconfigured, offline, or running in isolated unit tests, `TicketService` falls back cleanly to `/api-static/tickets.json` in read-only mode with zero console errors. |

---

## 4. IT Ticketing System & Auto-Triage Matrix (`/tickets`)

**Casual / Business Voice:**
The `/tickets` page works like a lightweight IT service desk. Anyone can browse the public ticket queue to see what is open, waiting on the owner, or resolved. Visitors who sign in with Google can send a private request into a moderated inbox. Behind the scenes, the app immediately figures out which specialist role should handle it and explains why in plain English. Admins can promote approved requests into official tickets, leave work notes, update statuses, and copy a ready-made prompt to kick off the fix.

**Technical Voice:**

### 4.1 Firestore Collections, Schemas & Exact Bounds

All timestamps are ISO-8601 UTC strings (`10..40` characters, e.g. `"2026-12-26T04:30:00Z"`). Validation bounds are aligned 1-for-1 across Pydantic (`backend/app/schemas/ticket.py`), TypeScript models, and `firestore.rules`.

**Shared Enums:**
- **`HomebaseRole`** (6): `"homebase-dev"`, `"homebase-marketer"`, `"homebase-ops"`, `"homebase-security"`, `"homebase-pm"`, `"homebase-tech-writer"`
- **`WorkNoteAuthorRole`** (7): `HomebaseRole | "owner"`
- **`TicketPriority`** (4): `"P1"`, `"P2"`, `"P3"`, `"P4"` (default `"P3"`)
- **`TicketStatus`** (5): `"new"`, `"triaged"`, `"in_progress"`, `"waiting_on_owner"`, `"resolved"` (default `"new"`)
- **`SubmissionStatus`** (3): `"pending"`, `"promoted"`, `"dismissed"` (viewer create MUST be `"pending"`)
- **`UserRole`** (2): `"admin"`, `"viewer"`
- **`TicketCategory`** (8): `"bug"`, `"copy"`, `"ux"`, `"security"`, `"ops"`, `"docs"`, `"feature"`, `"planning"`
- **`TicketAffectedArea`** (11): `"home"`, `"projects"`, `"roadmap"`, `"about"`, `"tickets"`, `"profile"`, `"navigation"`, `"backend"`, `"infrastructure"`, `"docs"`, `"sitewide"`

| Collection | Key Whitelist | Core Fields & Validation Bounds | Access Policy |
| --- | --- | --- | --- |
| **`tickets/{id}`** | 14 keys | `id` (`^[A-Za-z0-9_-]{1,40}$`), `title` (`3..140`), `description` (`10..2000`), `category`, `affected_area`, `priority`, `status`, `assigned_role`, `handoff_roles` (`<= 6`), `work_notes` (`<= 50` `WorkNote` objects: `id` `1..40`, `author` `1..80`, `author_role`, `body` `1..1000`, `created_at` `10..40`), `resolution_summary` (`0..1000`), `created_at`, `updated_at`, `source_submission_id` (`string \| null`, `1..64` when string) | Public read; Admin create, update, delete |
| **`submissions/{id}`** | 15 keys | `id` (`1..64`), `title` (`3..140`), `description` (`10..2000`), `category`, `affected_area`, `priority`, `suggested_role`, `status`, `submittedByUid` (`1..128`), `submittedByEmail` (`0..254`), `submittedByName` (`1..100`), `created_at`, `updated_at`, `promoted_ticket_id` (`string \| null`, `1..40` when string), `reviewer_note` (`string \| null`, `0..500` when string) | Read by owner of submission or Admin; signed-in create (`status == "pending"`, `submittedByUid == request.auth.uid`, null review fields); Admin update/delete |
| **`users/{uid}`** | 7 keys | `uid` (`1..128`, equals doc ID), `displayName` (`0..100`), `email` (`3..254`, immutable on update), `photoURL` (`null` or `https://` `0..500`), `role` (`"viewer"` on non-owner self-create; immutable on self-update), `createdAt` (immutable on update), `lastLoginAt` | Read by self or Admin; delete always denied (`allow delete: if false`) |

**Primary Owner Lockout Protection:**
- `PRIMARY_OWNER_EMAIL = "michaelcrespo16@gmail.com"`.
- `isOwner()` requires **both** `request.auth.token.email == "michaelcrespo16@gmail.com"` **and** `request.auth.token.email_verified == true`.
- An `admin` can toggle `role` between `"viewer"` and `"admin"` only when `resource.data.email != "michaelcrespo16@gmail.com"`. In the UI **Users & Roles** tab, the owner row is disabled and labeled `Primary Owner (Protected)`.

### 4.2 Deterministic Auto-Triage Routing Matrix

Both `backend/app/services/ticket_routing.py` (Python) and `TicketRoutingService` (TypeScript) implement the exact same pure function so previews in the UI, FastAPI responses, and CLI outputs never drift.

**Priority / Tie-Breaker Order (highest to lowest):**
`["homebase-security", "homebase-ops", "homebase-marketer", "homebase-tech-writer", "homebase-pm", "homebase-dev"]`

| Role ID | Display Label | Direct Category | Sample Trigger Keywords (Normalized Phrase Match) |
| --- | --- | --- | --- |
| `homebase-security` | Cybersecurity | `security` | `security`, `xss`, `csrf`, `cors`, `csp`, `rbac`, `firestore rules`, `oauth`, `sso`, `jwt`, `secret`, `credential`, `injection`, `owasp`, `innerhtml`, `lockout`, `permission` |
| `homebase-ops` | Operations | `ops` | `deploy`, `deployment`, `ci cd`, `github actions`, `firebase hosting`, `cloud run`, `dependabot`, `staging`, `release`, `rollback`, `dns`, `ssl`, `domain`, `hosting`, `build failed` |
| `homebase-marketer` | Digital Marketer | `copy` | `copy`, `copywriting`, `wording`, `messaging`, `headline`, `tagline`, `bio`, `linkedin`, `recruiter`, `tone`, `em dash`, `branding`, `cta`, `phrasing`, `typo`, `grammar` |
| `homebase-tech-writer` | Technical Writer | `docs` | `readme`, `documentation`, `docs`, `mermaid`, `diagram`, `data flow`, `walkthrough`, `guide`, `small business overview`, `architecture doc`, `table of contents` |
| `homebase-pm` | Project Manager | `planning` | `roadmap priority`, `milestone`, `scope`, `iteration`, `project timeline`, `decision log`, `prioritize`, `backlog`, `sprint`, `handoff` |
| `homebase-dev` | Developer | (fallback) | `angular`, `fastapi`, `pydantic`, `typescript`, `python`, `css`, `html`, `component`, `route`, `routerlink`, `api`, `endpoint`, `schema`, `pytest`, `vitest`, `transition`, `cache`, `dark mode`, `bug`, `signal` |

**Text Normalization:** Combine `title + " " + description`, lowercase, replace `[^a-z0-9]+` with a single space, trim, and pad with leading/trailing spaces (`" " + cleaned + " "`). A keyword matches iff `(" " + kw + " ")` is a substring.

**4-Step Evaluation Order:**
1. **Explicit Category Direct Match**: `security`, `ops`, `copy`, `docs`, or `planning` routes straight to its mapped role.
2. **Security Keyword Override**: For `bug`, `ux`, or `feature`, if any `homebase-security` keyword matches, Cybersecurity wins immediately.
3. **Keyword Score Winner**: For `bug`, `ux`, or `feature`, score each role by matched keyword count; break ties using the Priority Order above.
4. **Affected Area Fallback**: When keyword score is `0`, `infrastructure` routes to `homebase-ops`, `docs` to `homebase-tech-writer`, `profile` to `homebase-marketer`, and all other areas (`home`, `projects`, `roadmap`, `about`, `tickets`, `navigation`, `backend`, `sitewide`) to `homebase-dev`.

**Suggested `handoff_roles` (max 3, excluding `assigned_role`):** Starts with other roles having `>= 1` keyword match in Priority Order. Automatically adds `homebase-dev` when `homebase-marketer` owns `home`, `about`, `navigation`, `projects`, `tickets`, or `sitewide`, or when `homebase-security` owns `backend`, `tickets`, `infrastructure`, `projects`, or `sitewide`. Results are deduplicated, ordered by Priority Order, and capped at 3.

### 4.3 1-Click Antigravity Dispatch Prompt & CLI Tool

- **UI Dispatch Prompt**: Every ticket detail drawer includes a **Copy Team Dispatch Prompt** button generated by `TicketRoutingService`. It copies a scoped prompt containing the ticket ID, assigned role, handoff roles, affected area, description, and work notes so the owner can paste it straight into an agent session.
- **`backend/scripts/tickets_cli.py`**:
  - **Zero-auth reads** (`list`, `get`, `pull --role <role>`): Query the Firestore public REST API (`https://firestore.googleapis.com/v1/projects/mcrespoportfolio/databases/(default)/documents/tickets`) and decode typed Firestore values (`stringValue`, `arrayValue`, `mapValue`, etc.) with zero credentials required.
  - **Authenticated writes** (`seed`, `note`, `status`, `resolve`): Use `firebase-admin` via `GOOGLE_APPLICATION_CREDENTIALS` or Application Default Credentials (ADC). If not installed or configured, the script prints a safe setup hint without ever logging credential paths or contents.

---

## 5. Backend Architecture (Local FastAPI & Phase 2 Cloud Run Track)

**Casual / Business Voice:**
The Python backend acts as the project's blueprint validator and local workshop. Before data is exported to the live website or tested locally, it checks every field for formatting and safety so broken records never slip into production.

**Technical Voice:**

| Layer | Location | Responsibility |
| --- | --- | --- |
| **App Factory & Middleware** | `backend/app/main.py`, `backend/app/core/config.py` | Configures `Settings` via `pydantic-settings`, tightens CORS, emits baseline HTTP security headers, and mounts `/api/v1` routers. |
| **HTTP Routers** | `backend/app/api/v1/{health,profile,projects,roadmap,tickets}.py` | Parses query/path parameters, enforces write-guard dependencies on mutating routes (`403 Forbidden` when `APP_ENV=production`), and maps missing IDs to `404 Not Found`. |
| **Domain Services** | `backend/app/services/{portfolio_service,roadmap_service,ticket_service,ticket_routing}.py` | Handles filtering, featured-first sorting, contiguous `0..N-1` Roadmap position normalization, ticket CRUD + work notes, and deterministic auto-triage routing. |
| **Repositories & Schemas** | `backend/app/repositories/`, `backend/app/schemas/` | Defines structural `Protocol` interfaces, atomic `.json.tmp` file swaps (`threading.Lock` + `Path.replace()`), and Pydantic v2 validation including safe internal/external `ProjectLink.url` checks. |
| **Tests** | `backend/tests/` | Isolated `pytest` + `httpx` tests covering API endpoints, `test_tickets_api.py`, `test_tickets_cli.py`, URL/header security, and `export_static_api.py`. |

> **How to explain this in an interview**
> _Q: Why keep a Python FastAPI layer if live production uses Firebase?_
> A: "Firebase gives me zero-ops real-time hosting, Auth, and Firestore rules for `$0` today. Meanwhile, FastAPI + Pydantic v2 + `typing.Protocol` repositories serve as my local dev API, strict schema contract validator, static snapshot exporter, and ready-to-deploy Phase 2 Cloud Run backend. Because routing logic and data contracts are mirrored 1-for-1 and tested in Pytest and Vitest, neither layer drifts."

---

## 6. Frontend Architecture (Angular, Signals & Navigation)

**Casual / Business Voice:**
The site has five focused pages behind a clean four-link top bar (**Home**, **Projects**, **Roadmap**, **About Me**) plus a compact **Sign in** button that links directly to the **IT Service Desk** (`/tickets`). Switching pages feels instant because catalog data is remembered and only the middle page area fades smoothly while the header and footer stay rock-steady.

**Technical Voice:**
- **Five Lazy-Loaded Preloaded Routes (`frontend/src/app/app.routes.ts` & `app.config.ts`)**:
  - `/` (`HomePage`): Featured Projects (`featured === true`) + `View All Projects` link to `/projects`.
  - `/projects` (`ProjectsPage`): Full catalog with status filter chips (`Live`, `In Progress`, `Planned`).
  - `/roadmap` (`RoadmapPage` + `RoadmapStore`): 4-column Kanban Board with custom pointer drag-and-drop & FLIP animations, grouped Roadmap List, and editor drawer backed by `computed()` rollups.
  - `/about` (`AboutPage`): Bio, learning focus, **Tech Stack & Practices**, and contact links.
  - `/tickets` (`TicketsPage`): Queue tab, New Ticket / Visitor Submission drawer with live auto-routing preview, Ticket Detail drawer with work notes & **Copy Team Dispatch Prompt**, moderated **Visitor Submissions** tab, and Admin-only **Users & Roles** panel.
- **Zero-Flash Navigation (`INC-005`)**:
  - `PortfolioApiService` caches `getProjects()` and `getProfile()` using `shareReplay({ bufferSize: 1, refCount: false })`.
  - `app.config.ts` registers `withPreloading(PreloadAllModules)`.
  - CSS view transitions assign `page-content` to `.app-main`, keeping `.site-header` and `.site-footer` stationary, with global `html { scroll-behavior: smooth; }` removed to avoid conflicting with `scrollPositionRestoration: 'enabled'`.
- **Safe Internal & External Links (`ProjectCard`)**: Internal paths starting with `/` (and not `//`) render with Angular `routerLink` in the same tab (`→` arrow); external `https://` links render with `href`, `target="_blank"`, and `rel="noopener noreferrer"` (`↗` arrow).
- **Navbar Auth UI**: Compact `Sign in` button next to the Light/Dark toggle. When signed in, displays avatar/initial + role chip (`Admin` / `Viewer`) opening a lightweight profile popover with a quick link to `/tickets` and `Sign out`.
- **CSS Design Tokens**: Semantic custom properties power Light and `[data-theme='dark']` themes across all five pages with `Inter` and `JetBrains Mono`.

---

## 7. Security, RBAC & Guardrails

- **Firestore Security Rules (`firestore.rules`)**: Deny-by-default catch-all (`match /{document=**} { allow read, write: if false; }`). Strict field whitelists, enum membership checks, and string length limits match Pydantic and TypeScript schemas.
- **Owner & Role Integrity**: `isOwner()` checks both `email == "michaelcrespo16@gmail.com"` and `email_verified == true`. Non-owner `users/{uid}` creation forces `role == "viewer"`, self-updates cannot alter `role` or `email`, and admins cannot demote the primary owner.
- **Viewer Query Scoping**: `TicketService` subscribes to `submissions` using `where('submittedByUid', '==', uid)` for non-admins so client queries satisfy server-side read rules cleanly.
- **XSS & URL Injection Defense**: Zero `[innerHTML]`, `outerHTML`, or `bypassSecurityTrust*` usage in Angular templates. Backend `ProjectLink.url` validates `^(?:/(?!/)[^\s]*|https?://[^\s]+)$`, rejecting `javascript:`, `data:`, `vbscript:`, and protocol-relative `//evil.com`.
- **HTTP Security Headers**: Both FastAPI (`main.py`) and Firebase Hosting (`firebase.json`) emit `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`. `firebase.json` adds `Permissions-Policy` and `Cross-Origin-Opener-Policy: same-origin-allow-popups` for Google SSO popup flows.
- **Secrets Hygiene**: `.firebaserc`, `.env`, private keys, and service account JSONs are excluded from Git and never printed by scripts or logs.

---

## 8. Recent Audit Log (`INC-001`..`INC-005`)

| Ticket | Status | Assigned Role | Summary |
| --- | --- | --- | --- |
| `INC-001` | `resolved` | `homebase-marketer` | Replaced About page heading `"Technologies & Methodologies"` with `"Tech Stack & Practices"`. |
| `INC-002` | `waiting_on_owner` | `homebase-marketer` | LinkedIn link in `backend/data/profile.json` still uses numeric slug; intentionally waiting on Michael to claim a custom handle. |
| `INC-003` | `resolved` | `homebase-marketer` | Aligned live production copy with Angular + Firebase Hosting + Cloud Firestore + Firebase Auth, framing FastAPI as local dev and Phase 2 Cloud Run. |
| `INC-004` | `resolved` | `homebase-dev` | Added `/projects` catalog route, Featured Projects on `/`, and safe internal `routerLink` support in `ProjectCard`. |
| `INC-005` | `resolved` | `homebase-dev` | Added `shareReplay` caching, `PreloadAllModules`, scoped view transitions, and removed global smooth-scroll conflict. |

---

## 9. Interview Talking Points

1. **"How do you prevent visitors from escalating their own role to admin in Firestore?"**
   "RBAC is enforced server-side in `firestore.rules`, never just in the UI. Self-creating `users/{uid}` requires `role == 'viewer'` unless `isOwner()` verifies both the exact owner email and `email_verified == true`. Self-updates cannot change `role` or `email`, and admins are blocked from demoting the owner account."
2. **"Why keep a separate private `submissions` collection instead of letting visitors write directly to `tickets`?"**
   "Separating public `tickets` from private `submissions` prevents spam, unmoderated content, or abusive descriptions from ever appearing on the public portfolio. Viewers can only create `pending` submissions and read their own via `where('submittedByUid', '==', uid)`, while admins triage and promote approved items into `tickets`."
3. **"How do you guarantee Python CLI triage and Angular UI previews route tickets identically?"**
   "Both `ticket_routing.py` and `TicketRoutingService` implement the exact same normalized phrase matching, priority tie-breaker order, 4-step evaluation algorithm, and `handoff_roles` rules defined in one shared contract, with automated unit tests checking both sides."
