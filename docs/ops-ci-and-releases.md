# Homebase Portfolio: CI Architecture, Environments & Release Guide

This guide visualizes the current GitHub Actions automation in `homebase-portfolio`, gives a practical refresher on separating **DEV** vs. **PROD** environments, and compares common release strategies with a concrete recommendation for a solo developer.

## Table of Contents

1. [Current CI Architecture](#1-current-ci-architecture)
2. [Workflow Inventory](#2-workflow-inventory)
3. [DEV vs. Staging vs. PROD Refresher](#3-dev-vs-staging-vs-prod-refresher)
4. [Release Strategies Explained](#4-release-strategies-explained)
5. [Recommended Next Steps for Homebase](#5-recommended-next-steps-for-homebase)

---

## 1. Current CI Architecture

Every pull request targeting `main` triggers path-filtered validation checks, while Dependabot opens weekly dependency update PRs and auto-merges safe patch/minor bumps once CI passes.

```mermaid
flowchart TD
  DEV["Developer pushes branch / opens PR to main"]
  DEP["Dependabot (weekly)<br/>pip · npm · github-actions"]

  DEV --> PR["Pull Request targeting main"]
  DEP --> PR

  PR --> PMC["pr-checks.yml<br/>Merge Conflict Dry-Run<br/>(git merge-tree origin/main HEAD)"]
  PR -->|"backend/** changed"| CIB["ci-backend.yml<br/>Python 3.12 · pip install -e '.[dev]'<br/>pytest"]
  PR -->|"frontend/** changed"| CIF["ci-frontend.yml<br/>Node 22 · npm ci<br/>prettier --check · ng build · vitest"]
  PR -->|"actor == dependabot[bot]"| AM["auto-merge.yml<br/>Enables squash auto-merge<br/>for patch & minor updates"]

  PMC --> MERGE{"All checks pass?"}
  CIB --> MERGE
  CIF --> MERGE
  AM --> MERGE

  MERGE -->|"Yes"| MAIN["Merged into main"]
  MAIN -->|"backend/** changed"| CIB_MAIN["ci-backend.yml (post-merge check)"]
  MAIN -->|"frontend/** changed"| CIF_MAIN["ci-frontend.yml (post-merge check)"]
```

---

## 2. Workflow Inventory

| File | Trigger | What It Verifies |
| --- | --- | --- |
| `.github/workflows/pr-checks.yml` | PRs to `main` | Runs `git merge-tree --write-tree origin/main HEAD` to catch merge conflicts early without touching the working tree. |
| `.github/workflows/ci-backend.yml` | PRs & pushes to `main` touching `backend/**` | Installs backend in Python 3.12 and runs `pytest` (isolated fixture tests + live `backend/data/*.json` Pydantic schema smoke test). |
| `.github/workflows/ci-frontend.yml` | PRs & pushes to `main` touching `frontend/**` | Runs `npm ci`, `npx prettier --check .`, `npm run build` (production bundle), and `npm test -- --watch=false` (Vitest). |
| `.github/dependabot.yml` | Weekly schedule | Checks for outdated `pip` (`/backend`), `npm` (`/frontend`), and GitHub Actions versions. |
| `.github/workflows/auto-merge.yml` | `pull_request_target` on Dependabot PRs | Automatically enables `--auto --squash` merge for semver patch and minor updates; major bumps wait for manual review. |

> **Current gap:** CI tests and builds the code, but there is **no CD (Continuous Deployment)** workflow yet. Adding DEV/PROD deployment is the natural next OPS milestone once cloud hosting (Firebase Hosting + Cloud Run + Firestore) is provisioned.

---

## 3. DEV vs. Staging vs. PROD Refresher

Separating environments ensures experimental edits, broken migrations, or test data never leak onto the live site recruiters visit.

```mermaid
flowchart LR
  LOCAL["Local DEV<br/>localhost:4200 + :8000<br/>Local JSON files"] -->|"PR Preview"| STAGE["Staging / Preview<br/>Preview URL per PR<br/>Staging API + Test DB"]
  STAGE -->|"Merge / Release"| PROD["Production (PROD)<br/>Live Portfolio Domain<br/>Prod Cloud Run + Prod Firestore"]
```

| Dimension | Local DEV | Preview / Staging | Production (PROD) |
| --- | --- | --- | --- |
| **Purpose** | Fast day-to-day coding and debugging | Verify real cloud behavior before visitors see it | Public portfolio for recruiters and clients |
| **Data Store** | Local `backend/data/*.json` | Separate staging Firestore project / collection | Production Firestore database (backed up) |
| **Config & Secrets** | Local `.env` (`APP_ENV=development`) | GitHub Environment `staging` secrets | GitHub Environment `production` secrets (protected) |
| **CORS Origins** | `http://localhost:4200` | Preview Hosting URL (`https://<pr>--site.web.app`) | Custom domain (`https://yourdomain.com`) |
| **Write Auth** | Optional locally | Enabled for testing | Required before exposing Roadmap Edit Mode publicly |

**Golden rule of environment config:** Never hardcode URLs, API keys, or environment names inside Angular or FastAPI code. `backend/app/core/config.py` already reads `APP_ENV`, `CORS_ORIGINS`, and `DATA_DIR` from environment variables, which makes switching between DEV and PROD a configuration change rather than a code edit.

---

## 4. Release Strategies Explained

### A. Trunk-Based Development + PR Previews *(Best fit for Homebase)*
- **How it works:** Short-lived feature branches (`feat/...`, `fix/...`, `refactor/...`) merge straight into `main` via PRs after CI passes. Every PR can spin up an ephemeral preview URL (e.g., Firebase Hosting Preview Channels), and merging to `main` deploys to PROD automatically (or on a manual approval gate).
- **Pros:** Minimal branch drift, fast feedback, zero long-lived merge conflicts, easy for one developer.
- **Cons:** Requires disciplined CI checks so `main` stays deployable at all times (you already have this!).

### B. GitFlow (`feature` → `develop` → `release` → `main`)
- **How it works:** Ongoing work merges into a long-lived `develop` branch (deployed to DEV/Staging). When ready to ship, a `release/v1.x` branch is cut, tested, and merged into `main` (deployed to PROD) and tagged.
- **Pros:** Clear separation between "in progress" and "released" for larger teams shipping scheduled versions.
- **Cons:** Heavy branch-syncing overhead for a solo portfolio; `develop` and `main` frequently drift.

### C. Tag / GitHub Release Driven (`v1.0.0`, `v1.1.0`)
- **How it works:** You merge PRs into `main` (which auto-deploys to **Staging**), and **PROD** only deploys when you publish a Semantic Versioning tag (`v1.2.0` -> `MAJOR.MINOR.PATCH`) or click "Publish Release" in GitHub.
- **Pros:** Lets you batch multiple small PRs into one intentional PROD rollout and gives you a built-in changelog + instant rollback target.

### D. Blue-Green & Canary Deployments (Cloud Run Built-In)
- **Blue-Green:** Spin up the new version ("Green") alongside the live version ("Blue"), verify health checks (`/api/v1/health`), then flip 100% of traffic atomically. Roll back in one click if errors spike.
- **Canary:** Route 5-10% of live traffic to the new Cloud Run revision first, monitor error rates, then shift to 100%.

---

## 5. Recommended Next Steps for Homebase

1. **Stay Trunk-Based on `main`:** Keep opening short-lived branches (`feat/...`, `refactor/...`) with required CI checks (`Backend Tests`, `build-and-test`, `Merge Conflict Dry-Run`).
2. **Add PR Previews for Frontend:** Once Firebase Hosting is connected, add a workflow that deploys a temporary preview URL on every frontend PR so you can inspect visual changes live before merging.
3. **Separate Staging vs. Production via GitHub Environments:**
   - Merge to `main` -> auto-deploy to **Staging** (Cloud Run staging service + staging Firebase site).
   - Publish a SemVer tag (`v1.0.0`) or approve a GitHub Environment gate -> promote that exact tested build to **PROD**.
4. **Lock down Roadmap writes before public PROD:** Keep Roadmap in read-only mode publicly (or gate `POST`/`PATCH`/`DELETE /api/v1/roadmap/items` behind Firebase Auth) and swap `JsonRoadmapRepository` for a Firestore repository implementing the existing `RoadmapRepository` protocol.
