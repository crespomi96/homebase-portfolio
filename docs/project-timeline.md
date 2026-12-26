# Homebase Portfolio: Project Timeline, Team Workflow & Decision Log

This document records how **Homebase Portfolio** evolved from initial setup through production deployment readiness, how work is routed across the repository's six specialized roles, and why key architectural trade-offs were chosen.

## Table of Contents

1. [Six-Role Project Workflow](#1-six-role-project-workflow)
2. [Iteration History](#2-iteration-history)
3. [Architectural Decision & Trade-Off Log](#3-architectural-decision--trade-off-log)
4. [Next Planned Phase](#4-next-planned-phase)

---

## 1. Six-Role Project Workflow

Every scoped iteration moves through specialized roles defined in `.agents/skills/` so planning, code, security, copy, operations, and documentation stay aligned:

```mermaid
flowchart TD
  OWNER["Human Owner (Final Decision-Maker)"]
  PM["homebase-pm (Scope, Sequencing & Timeline)"]
  MKT["homebase-marketer (Audience Copy & Honest Alignment)"]
  DEV["homebase-dev (Angular, FastAPI, Pydantic & Tests)"]
  SEC["homebase-security (Pre-Deploy Security Audit)"]
  OPS["homebase-ops (CI/CD, Environments & Releases)"]
  DOC["homebase-tech-writer (Architecture, Data-Flow & Guides)"]

  OWNER -->|"Goals & Approvals"| PM
  PM -->|"Copy & Positioning"| MKT
  PM -->|"Scoped Feature / Fix"| DEV
  MKT -->|"Clean JSON & UI Text"| DEV
  DEV -->|"PR Ready for Review"| SEC
  SEC -->|"Security Sign-Off / Fixes"| OPS
  OPS -->|"CI Green & Release Ready"| DOC
  DOC -->|"Updated Guides & Walkthroughs"| OWNER
```

---

## 2. Iteration History

| Iteration                                                                     | Key Commits / PRs                                          | Focus & Deliverables                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Iteration 1: Core Stack Foundation**                                        | `77955d5`                                                  | Built the Phase 1 monorepo combining Angular (lazy routes, typed `HttpClient`, light/dark shell) and Python 3.12 + FastAPI (`routers -> services -> Protocol repositories -> JSON files`, Pydantic v2 schemas, isolated `pytest` suite).                                                                                                                                                                                                                                                    |
| **Iteration 2: Visual Design, Branding & Live Data**                          | `b8aa4c5`, `bb45ee3`, `c7d71a8`, `3e48339`                 | Refined the executive sunset-accent light/dark palette, added the Raised Crest `{Mc}` SVG logo and adaptive favicons, and replaced placeholder text with real portfolio projects (`Job Application Tracker`, `Gig Tracker`) and owner bio data.                                                                                                                                                                                                                                             |
| **Iteration 3: Dual-Mode Roadmap Workspace**                                  | `ccc35e8`, `82e8678`, `7bb8645`                            | Shipped the `/roadmap` hub with a 4-column Kanban **Board** (custom pointer drag-and-drop + FLIP spring animations), grouped **Roadmap** list view, slide-over `RoadmapEditorDrawer`, optimistic updates with rollback, and `RoadmapService` position normalization.                                                                                                                                                                                                                        |
| **Iteration 4: CI/CD Automation & Dependabot**                                | `efa039e`..`8be5a8f` (PR #1, PRs #2-#6)                    | Added path-filtered GitHub Actions (`ci-backend.yml`, `ci-frontend.yml`, `pr-checks.yml`), Prettier formatting checks, Vitest runs, Dependabot configuration, and `auto-merge.yml` for patch/minor dependency updates.                                                                                                                                                                                                                                                                      |
| **Iteration 5: Codebase Refinement, OPS Guide & Role Skills**                 | `3a9c389`, `7f17d96` (PR #8), `9cf9952`, `f60638e` (PR #9) | Deduplicated backend/frontend helpers, switched to `Inter` without ligatures, refined `backend/data/*.json` copy, added `docs/ops-ci-and-releases.md`, and formalized the repository role skills under `.agents/skills/`.                                                                                                                                                                                                                                                                   |
| **Iteration 6: Static Production Hosting, Security Hardening & Finalization** | `737a47e`, `9a048dc` (PR #10) + Finalization               | Added `backend/scripts/export_static_api.py`, `firebase.json`, `.github/workflows/deploy-firebase.yml`, `STATIC_MODE` + browser Demo Mode, `homebase-security` skill, HTTP security headers + URL regex hardening, `APP_ENV=production` write-guard (`require_roadmap_writable`), Roadmap stage `<select>` binding fix, full UI interaction tests, and complete documentation (`docs/architecture.md`, `docs/data-flow.md`, `docs/small-business-overview.md`, `docs/project-timeline.md`). |

---

## 3. Architectural Decision & Trade-Off Log

| Decision                                                                        | Options Considered                                                                                                                           | Chosen Path & Rationale                                                                                                                                                                                                     | Trade-Off Accepted                                                                                                                                  |
| ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **JSON files behind `typing.Protocol` DI before Firestore**                     | (A) Provision Cloud Firestore immediately; (B) Store data in `backend/data/*.json` behind `Protocol` interfaces                              | **Option B**: Fast local setup, Git-reviewable content diffs, and zero cloud billing during Phase 1, while `ProjectRepository`, `ProfileRepository`, and `RoadmapRepository` keep services decoupled for Phase 2 Firestore. | Local writes target disk (`roadmap.json`) and cannot scale across multiple cloud containers until Phase 2 Firestore is wired.                       |
| **Firebase Hosting static export + browser Demo Mode vs. always-on API server** | (A) Always-on Cloud Run container + managed DB; (B) Static export (`export_static_api.py`) on Firebase Hosting Spark Plan + client Demo Mode | **Option B**: `$0` hosting with no credit card required, global CDN + free SSL, zero public database attack surface, and an interactive **Try Drag & Drop** playground on `/roadmap`.                                       | Public visitors cannot persist roadmap edits to the server; owner updates happen locally via PRs to `main` until Phase 2 auth + Firestore is added. |
| **`APP_ENV=production` write-guard (`require_roadmap_writable`)**               | (A) Leave write endpoints open when FastAPI runs in prod; (B) Disable writes by default when `APP_ENV=production` (`403 Forbidden`)          | **Option B**: Prevents unauthenticated mutations if the FastAPI service is deployed before Firebase Auth ID token verification is added, while `ROADMAP_WRITES_ENABLED` allows explicit local overrides.                    | Server-side Roadmap editing requires `APP_ENV != production` or adding Firebase Auth verification in Phase 2.                                       |
| **Custom pointer drag-and-drop + FLIP vs. third-party DnD library**             | (A) `@angular/cdk/drag-drop`; (B) Custom pointer events + `roadmap-flip.ts`                                                                  | **Option B**: Full control over touch-grip behavior (`touch-action: none` on `.drag-grip` only), filtered-to-unfiltered position mapping, and spring FLIP animations with zero extra package weight.                        | Requires maintaining pointer listener logic and unit/interaction tests in-house.                                                                    |
| **Linking live Google Sheets trackers from Angular**                            | (A) Rebuild spreadsheets prematurely inside Angular; (B) Link live viewer-shared Google Sheets cleanly from `projects.json`                  | **Option B**: Keeps daily workflows fast where spreadsheets already excel (mobile gig entry, structured job tracking) while surfacing them cleanly inside the portfolio catalog.                                            | Requires verifying Google Sheets sharing stays set to **Viewer** (not Editor) before public launch.                                                 |

---

## 4. Next Planned Phase

- **Phase 2 Cloud Persistence**: Implement `Firestore*Repository` classes satisfying `backend/app/repositories/base.py` `Protocol` contracts, add Firebase Auth ID token verification on backend write routes (`homebase-security` checklist), and deploy the FastAPI service to Google Cloud Run.
- **ServiceNow-Style Ticketing Track**: Build out the IT ticketing workflow milestone (`rm-10`) queued on the Roadmap.
