# Homebase Portfolio: CI/CD Architecture, Firebase Hosting & Release Guide

This guide visualizes the GitHub Actions CI/CD pipelines in `homebase-portfolio`, explains how the zero-cost **Firebase Hosting Spark Plan** deployment works alongside local FastAPI development, and provides a 5-minute setup checklist for launching your custom `.com` domain safely.

## Table of Contents

1. [Current CI/CD Architecture](#1-current-cicd-architecture)
2. [Workflow Inventory](#2-workflow-inventory)
3. [Local Dev vs. Live Production (Spark Plan)](#3-local-dev-vs-live-production-spark-plan)
4. [5-Minute Firebase Spark & Custom .com Setup](#4-5-minute-firebase-spark--custom-com-setup)
5. [Cybersecurity Intern Pre-Launch Checklist](#5-cybersecurity-intern-pre-launch-checklist)
6. [Release Strategies Refresher](#6-release-strategies-refresher)

---

## 1. Current CI/CD Architecture

Every pull request targeting `main` runs path-filtered validation checks. Once merged into `main`, `deploy-firebase.yml` exports validated static JSON snapshots directly from `backend/data/*.json`, builds the Angular production bundle, and deploys to Firebase Hosting.

```mermaid
flowchart TD
  DEV["Developer pushes branch / opens PR to main"]
  DEP["Dependabot (weekly)<br/>pip · npm · github-actions"]

  DEV --> PR["Pull Request targeting main"]
  DEP --> PR

  PR --> PMC["pr-checks.yml<br/>Merge Conflict Dry-Run"]
  PR -->|"backend/** changed"| CIB["ci-backend.yml<br/>Python 3.12 · pytest"]
  PR -->|"frontend/** changed"| CIF["ci-frontend.yml<br/>Node 22 · prettier · ng build · vitest"]
  PR -->|"actor == dependabot[bot]"| AM["auto-merge.yml<br/>Auto-merge patch & minor"]

  PMC --> MERGE{"All checks pass?"}
  CIB --> MERGE
  CIF --> MERGE
  AM --> MERGE

  MERGE -->|"Yes"| MAIN["Merged into main"]
  MAIN --> CD["deploy-firebase.yml<br/>1. export_static_api.py<br/>2. ng build (staticMode: true)<br/>3. Firebase Hosting Deploy"]
  CD --> LIVE["Live CDN + Free SSL<br/>your-project.web.app -> yourdomain.com"]
```

---

## 2. Workflow Inventory

| File                                        | Trigger                                       | What It Does                                                                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.github/workflows/pr-checks.yml`           | PRs to `main`                                 | Runs `git merge-tree --write-tree origin/main HEAD` to catch merge conflicts early.                                                                                                                  |
| `.github/workflows/ci-backend.yml`          | PRs & pushes to `main` touching `backend/**`  | Installs backend in Python 3.12 and runs `pytest` (isolated fixtures, live JSON schema check, security header/URL validation tests, and static export test).                                         |
| `.github/workflows/ci-frontend.yml`         | PRs & pushes to `main` touching `frontend/**` | Runs `npm ci`, `npx prettier --check .`, `npm run build`, and `npm test -- --watch=false` (Vitest).                                                                                                  |
| `.github/workflows/deploy-firebase.yml`     | Pushes to `main` & manual `workflow_dispatch` | Exports `/api-static/*.json` via `backend/scripts/export_static_api.py`, builds Angular in production mode, and deploys to Firebase Hosting (safely skipped until GitHub secret/var are configured). |
| `.github/dependabot.yml` + `auto-merge.yml` | Weekly                                        | Opens dependency PRs and auto-merges safe patch/minor updates once CI passes.                                                                                                                        |

---

## 3. Local Dev vs. Live Production (Spark Plan)

| Dimension             | Local DEV (`ng serve` + `uvicorn`)                              | Live PROD (Firebase Hosting Spark Plan)                                                            |
| --------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Cost & Billing**    | \$0 (runs on your computer)                                     | **\$0, no credit card required** (hard-capped Spark Plan)                                          |
| **API Source**        | Live FastAPI at `/api/v1/*` via `proxy.conf.json`               | Pre-exported `/api-static/*.json` served from Firebase CDN                                         |
| **Roadmap Edits**     | **Edit Mode**: persists directly to `backend/data/roadmap.json` | **Try Drag & Drop (Demo Edit)**: interactive in-browser playground that resets on reload           |
| **Permanent Updates** | Edit locally, review diff, push PR to `main`                    | Auto-deploys in ~1 minute after PR merges to `main`                                                |
| **Security Surface**  | Localhost only                                                  | Zero public write endpoints, zero database credentials, strict response headers in `firebase.json` |

---

## 4. 5-Minute Firebase Spark & Custom `.com` Setup

### Step 1: Create a Free Spark Project (No Credit Card)

1. Open the [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g., `homebase-portfolio`).
2. Keep it on the default **Spark (no-cost)** plan. Do not attach a billing account.
3. In the left sidebar, open **Build > Hosting** and click **Get started**.

### Step 2: Connect Automated GitHub Deploys

Run these two commands in your local VS Code terminal inside `homebase-portfolio`:

```bash
# 1. Sign in to Firebase CLI
npx firebase-tools login

# 2. Link your local repo and generate a GitHub Actions deploy service account
npx firebase-tools init hosting:github
```

Or wire the existing `.github/workflows/deploy-firebase.yml` manually in GitHub (**Repo Settings > Secrets and variables > Actions**):

- **Secret** `FIREBASE_SERVICE_ACCOUNT`: JSON key for a Firebase Hosting Admin service account.
- **Variable** `FIREBASE_PROJECT_ID`: your Firebase project ID (e.g., `homebase-portfolio-12345`).

Once set, run **Actions > Deploy to Firebase Hosting > Run workflow** (or merge any PR to `main`). Your site goes live immediately at `https://<your-project-id>.web.app`!

### Step 3: Attach Your Custom `.com` Domain (Free SSL Included)

1. Register your `.com` domain at any registrar (Cloudflare Registrar, Porkbun, Namecheap, etc., typically ~\$10 to \$12/year).
2. In Firebase Console, open **Hosting > Add custom domain** and enter `yourdomain.com` (and optionally redirect `www.yourdomain.com` -> `yourdomain.com`).
3. Copy the **TXT** verification record and **A** records Firebase gives you into your domain registrar's DNS settings.
4. Firebase automatically provisions a free HTTPS/SSL certificate (usually within 15–60 minutes).

---

## 5. Cybersecurity Intern Pre-Launch Checklist

Before sharing your `.com` link publicly:

- [ ] **Google Sheets permissions**: Verify both spreadsheets linked in `backend/data/projects.json` are shared as **Anyone with the link: Viewer** (never Editor).
- [ ] **No secrets in Git**: Confirm `.firebaserc` and `backend/.env` are never committed (both are in `.gitignore`).
- [ ] **Security headers active**: `firebase.json` automatically sends `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- [ ] **Zero public write APIs**: Confirm no unauthenticated backend endpoints are exposed; if you add Cloud Run + Firestore later, gate every write behind Firebase Auth ID token verification (`homebase-security` checklist).

---

## 6. Release Strategies Refresher

- **Trunk-Based Development (Current setup, best for solo devs)**: Short-lived branches (`feat/...`, `refactor/...`) merge into `main` after CI passes; merging to `main` deploys straight to live Firebase Hosting.
- **PR Preview Channels**: With Firebase Hosting GitHub Actions, PRs can also publish temporary preview URLs (`<project>--pr-12.web.app`) so you can test on your phone before merging.
- **SemVer Tags (`v1.0.0`, `v1.1.0`)**: Tag notable milestones on `main` when you want clean release notes or resume talking points.
- **Future Backend Upgrade**: Because `backend/app/repositories/base.py` uses `Protocol` interfaces, you can add Cloud Run + Firestore + Firebase Auth later without rewriting your FastAPI services or Angular components.
