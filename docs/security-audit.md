# Homebase Portfolio: Baseline Security Audit & Red-Team Handoff

**Audited Commit**: `6e2ed4f` (`main`)
**Auditor Role**: `homebase-security` (Cybersecurity Intern)
**Scope**: Full 5-area review of live Firebase Hosting + Cloud Firestore + Firebase Auth stack, local/Phase 2 FastAPI layer, `tickets_cli.py`, GitHub Actions workflows, and public Google Sheets links.

> **Executive Takeaway**: **Zero active P1 deployment blockers** were found on `main` (`6e2ed4f`). Secrets hygiene, default-deny Firestore rules, owner lockout protection, URL validation, and public Google Sheets Viewer permissions all passed verification. **Seven concrete hardening items** (2 High, 3 Medium, 2 Low) and a **Red-Team Negative Test Checklist** are queued below for `homebase-dev` and `homebase-ops` in the next PR.

---

## Threat Surface Map

```mermaid
flowchart LR
  VIS["Public Visitor / Browser"] -->|"HTTPS + Headers"| HOST["Firebase Hosting (Angular SPA + /__/firebase/init.json)"]
  VIS -->|"Google SSO Popup"| AUTH["Firebase Auth"]
  HOST -->|"onSnapshot / Writes"| RULES["firestore.rules"]
  AUTH -->|"Verified JWT Claims"| RULES
  RULES -->|"tickets / submissions / users"| DB["Cloud Firestore (Spark Plan)"]
  VIS -->|"External Links"| SHEETS["Public Google Sheets (Viewer Only)"]
  DEV["Owner / Agent Local Machine"] -->|"REST Read / Admin SDK Write"| CLI["tickets_cli.py"]
  CLI --> DB
  GH["GitHub PRs / Dependabot"] -->|"Workflows & Secrets"| CI[".github/workflows/*.yml"]
  CI -->|"Deploy on push to main"| HOST
```

---

## 1. Blockers (Fix Before Deploy)

None open on `6e2ed4f`. All P1 gates (no committed `AIza...` keys or credentials, default-deny Firestore rules, Viewer-only public Google Sheets, zero unsafe DOM sinks, and `APP_ENV=production` FastAPI write guards) currently pass.

---

## 2. Hardening Findings (Queued for DEV & OPS)

### H-1 (High / `homebase-ops`): Remove or Replace Blocked `pull_request_target` Auto-Merge Workflow
- **Location**: `.github/workflows/auto-merge.yml` (lines 4-9)
- **Finding**: `Dependabot Auto-Merge` triggers on `pull_request_target` with `contents: write` and `pull-requests: write`. Starting December 2, 2026, GitHub's default Actions event policy blocks `pull_request_target` on public repositories to prevent "pwn request" supply-chain attacks, which is why every PR currently shows a `startup_failure` (0s) run.
- **Why It Matters**: Even though this workflow does not checkout fork code, opting out of GitHub's default `pull_request_target` block widens the repository's CI attack surface unnecessarily for a solo-maintained repo.
- **Recommended Fix**: Delete `.github/workflows/auto-merge.yml` (or keep Dependabot PRs manually reviewed after CI passes) and add an `ignore` rule for `typescript` `>=7.0.0` in `.github/dependabot.yml` until Angular supports TypeScript 7.

### H-2 (High / `homebase-dev` + `homebase-ops`): Protect Spark-Plan Quota Against Unlimited `submissions` Writes
- **Location**: `firestore.rules` (lines 250-260)
- **Finding**: Any authenticated Firebase user (`isSignedIn()`) can create unlimited documents in `submissions/{submissionId}` without checking `email_verified`, `sign_in_provider != 'anonymous'`, App Check attestation, or a per-user submission rate limit.
- **Why It Matters**: On the Spark plan (20,000 writes/day), a single automated script using a disposable Google account could spam the Admin moderation inbox or exhaust daily Firestore write quota, causing a denial of service on `/tickets`.
- **Recommended Fix**:
  1. Tighten `submissions` and `users` create rules in `firestore.rules` to require `request.auth.token.email_verified == true && request.auth.token.firebase.sign_in_provider != 'anonymous'`.
  2. Enable **Firebase App Check** (reCAPTCHA v3 / Enterprise) for Cloud Firestore in Firebase Console so scripted clients outside the live web app are rejected.
  3. Add a lightweight client/rule abuse cap (for example, validating server timestamps or limiting open pending submissions per user in Phase 2).

### H-3 (Medium / `homebase-dev` + `homebase-ops`): Add Content-Security-Policy (CSP) Without `'unsafe-inline'` Scripts
- **Location**: `firebase.json` (lines 19-44), `frontend/src/index.html` (lines 21-31), `frontend/src/app/core/config/firebase.config.ts` (line 26)
- **Finding**: `firebase.json` sets 5 strong headers, but does not set a `Content-Security-Policy` header yet. In addition, `index.html` includes a small inline theme-init `<script>`, and `firebase.config.ts` checks `globalThis.__HOMEBASE_FIREBASE_CONFIG__` for tests.
- **Why It Matters**: A strict CSP is the strongest defense-in-depth layer against XSS (and prevents injected scripts from tampering with `__HOMEBASE_FIREBASE_CONFIG__` or exfiltrating Firebase Auth tokens).
- **Recommended Fix**:
  1. Compute the exact SHA-256 hash of the inline theme script in `index.html` (or move it to a tiny static `/theme-init.js` file) so `script-src` never needs `'unsafe-inline'`.
  2. Roll out `Content-Security-Policy-Report-Only` in `firebase.json` first with explicit allow-lists (`'self'`, `fonts.googleapis.com`, `fonts.gstatic.com`, `apis.google.com`, `accounts.google.com`, `firestore.googleapis.com`, `identitytoolkit.googleapis.com`, `securetoken.googleapis.com`), verify Google Sign-In popups and live Firestore in browser, then promote to enforcing `Content-Security-Policy`.

### H-4 (Medium / `homebase-dev`): Close Subtle `firestore.rules` Validation & Read-Quota Edge Cases
- **Location**: `firestore.rules` (lines 13, 21-22, 78-80, 232) and `frontend/src/app/core/services/ticket.service.ts` (lines 73-76)
- **Finding**:
  1. **Email casing mismatch (`firestore.rules:13`)**: `isOwner()` checks `request.auth.token.email == 'michaelcrespo16@gmail.com'` without `.lower()`, whereas `auth.service.ts` normalizes lowercase.
  2. **Unvalidated client timestamp strings (`firestore.rules:78`)**: `isIsoTimestamp()` only checks length `10..40`, allowing a signed-in viewer to craft `created_at: "9999-99-99"` to pin a submission at the top of the Admin queue.
  3. **Unanchored `photoURL` regex (`firestore.rules:232`)**: `data.photoURL.matches('https://[^ ]+')` lacks `^...$` anchors and accepts arbitrary third-party tracking URLs.
  4. **Unbounded `tickets` listener (`ticket.service.ts:73-76`)**: `onSnapshot` queries all `tickets` without `limit(...)`.
  5. **Extra read cost in `isAdmin()` (`firestore.rules:21-22`)**: `exists(...) && get(...)` consumes Firestore rule reads on each admin check (worth replacing with Firebase Auth Custom Claims in Phase 2).
- **Recommended Fix**: Use `request.auth.token.email.lower()`, anchor `photoURL` with `^https://[^\\s]+$` (or Google avatar hosts), enforce ISO-8601 regex or Firestore `request.time` on `created_at`/`updated_at`, and add `limit(100)` to the `tickets` query.

### H-5 (Medium / `homebase-ops`): Pin Third-Party Actions & Avoid Long-Lived Service Account Keys
- **Location**: `.github/workflows/deploy-firebase.yml` (line 74), `backend/scripts/tickets_cli.py` (line 254), `backend/app/main.py` (lines 10-17)
- **Finding**:
  1. `deploy-firebase.yml` uses floating tag `FirebaseExtended/action-hosting-deploy@v0` instead of a pinned commit SHA.
  2. Exported service account JSON keys (`FIREBASE_SERVICE_ACCOUNT` / `GOOGLE_APPLICATION_CREDENTIALS`) carry high blast radius in Firebase projects because *any* exported service account key in the project can locally sign custom Auth tokens impersonating any user (including admin) without calling IAM APIs or triggering MFA.
  3. FastAPI keeps `/docs`, `/redoc`, and `/openapi.json` enabled regardless of `APP_ENV`.
- **Recommended Fix**: Pin third-party GitHub Actions to full 40-char commit SHAs, prefer ADC locally and GitHub OIDC Workload Identity Federation for CI deploys when ready, and disable FastAPI Swagger docs when `APP_ENV=production`.

### H-6 (Low / `homebase-ops`): Verify GCP Console API Key Restrictions
- **Location**: Firebase / GCP Console (`mcrespoportfolio`)
- **Finding**: `AIza...` keys are correctly kept out of Git via `/__/firebase/init.json`, which solves repo scanning alerts, but browser network traffic still sends the key at runtime.
- **Recommended Fix**: Confirm in GCP Console -> Credentials that the Firebase Browser API key has **HTTP referrer restrictions** (`mcrespoportfolio.web.app/*`, `mcrespoportfolio.firebaseapp.com/*`, plus custom domain once attached) and **API restrictions** restricted strictly to Firebase Auth/Identity Toolkit, Cloud Firestore, and Firebase Installations (never Gemini Developer API or other billable GCP APIs).

### H-7 (Low / `homebase-dev`): Phase 2 FastAPI Authentication Gate (`rm-07`)
- **Location**: `backend/app/api/v1/roadmap.py` (line 15) and `backend/app/api/v1/tickets.py` (line 22)
- **Finding**: Current `require_roadmap_writable` and `require_ticket_writable` dependencies safely return `403` in production read-only mode, which is correct for Phase 1.
- **Recommended Fix**: Before ever enabling writes on a hosted Phase 2 Cloud Run FastAPI service, replace the boolean gate with Firebase Admin SDK `verify_id_token()` + owner/admin allow-list enforcement and `401`/`403`/`200` pytest tests.

---

## 3. Verified Safe (Checked & Passed on `6e2ed4f`)

- **Zero Secrets in Git**: Secret-pattern scan (`AIza...`, private keys, `private_key_id`, `ghp_`, `github_pat_`) returned zero real literals; `firebase.config.ts` loads `/__/firebase/init.json` at runtime.
- **Public Google Sheets Permissions**: Actively verified via `gdrive readonly permissions`:
  - `Job Application Tracker — Public Demo` (`1_TDkY2vcjBLHB4AhCNXLjb-6PxO13hh2VD_vLrovGHY`): `anyoneWithLink = reader`, owner `michaelcrespo16@gmail.com`.
  - `Gig Earnings & Mileage Tracker — Public Demo` (`1auu55ywpW7moC_LHIrqo1-MEdFyTdw8swZOLbdlXAOg`): `anyoneWithLink = reader`, owner `michaelcrespo16@gmail.com`.
- **Zero Unsafe DOM Sinks**: Ripgrep scan of `frontend/src/` confirmed zero `innerHTML`, `outerHTML`, `bypassSecurityTrust*`, `eval(`, or `Function(` usages in app code.
- **URL Validation**: `safe-url.ts` and Pydantic schemas allow only safe internal `/` routes or `http(s)://` URLs and block `javascript:`, `data:`, `vbscript:`, and protocol-relative `//`.
- **Core Firestore RBAC Invariants**: Default-deny catch-all (`/{document=**}` -> `false`), non-owner self-create restricted to `viewer`, immutable `role`/`email`/`createdAt` on user self-updates, `allow delete: if false` on `users`, and primary owner demotion blocked in both rules and UI.
- **FastAPI Baseline Controls**: Explicit `cors_origins` allow-list, explicit `allow_headers=["Authorization", "Content-Type"]`, security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`), and `APP_ENV=production` write-guard on roadmap and ticket routes.
- **CLI Credential Safety**: `backend/scripts/tickets_cli.py` enforces HTTPS on REST reads, validates `ticket_id` and `project_id` regexes, does not expose an arbitrary `base_url` CLI flag, and never logs credential paths or contents.

---

## 4. Red-Team / Negative Test Checklist (For `homebase-dev` Automation)

Implement these negative tests in PR #13+ (Firebase Local Emulator Suite + Vitest + Pytest):

### A. Cloud Firestore Rules Emulator Tests (`firestore.rules`)
- [ ] **Unauthenticated writes denied**: Anonymous/unauthenticated client attempting `create`/`update`/`delete` on `tickets/{id}`, `submissions/{id}`, and `users/{uid}` -> **DENY**.
- [ ] **Unknown collection denied**: Any user (even admin) reading or writing `/randomCollection/doc1` -> **DENY**.
- [ ] **Viewer privilege escalation on create**: Signed-in non-owner creating `users/{ownUid}` with `role: "admin"` -> **DENY**.
- [ ] **Viewer privilege escalation on update**: Signed-in viewer updating `users/{ownUid}` to set `role: "admin"` or change `email`/`createdAt` -> **DENY**.
- [ ] **Primary owner lockout protection**: A second `admin` user attempting to update `users/{ownerUid}` to `role: "viewer"` -> **DENY**.
- [ ] **User deletion blocked**: Owner or admin attempting `delete` on any `users/{uid}` -> **DENY**.
- [ ] **Cross-user submission isolation**: Viewer A attempting to `get` or `list` Viewer B's `submissions/{id}` (or listing `submissions` without `where('submittedByUid', '==', uid)`) -> **DENY**.
- [ ] **Submission spoofing blocked**: Viewer A creating `submissions/{id}` with `submittedByUid: viewerB`, mismatched `submittedByEmail`, `status: "promoted"`, or non-null `promoted_ticket_id` -> **DENY**.
- [ ] **Extra field injection blocked**: Creating `tickets/{id}` or `submissions/{id}` with an unexpected key (e.g., `isAdmin: true`) -> **DENY**.
- [ ] **Viewer ticket write blocked**: Signed-in viewer attempting `create`/`update`/`delete` on `tickets/{id}` -> **DENY**.
- [ ] **Unverified / anonymous submission blocked** *(after H-2 fix)*: Authenticated user with `email_verified: false` or `sign_in_provider: "anonymous"` creating `submissions/{id}` -> **DENY**.
- [ ] **Invalid `photoURL` blocked**: Creating `users/{uid}` with `photoURL: "javascript:alert(1)"` or non-HTTPS URL -> **DENY**.

### B. Frontend & Header Security Tests (Vitest / Browser)
- [ ] `classifyProjectLink()` blocks `javascript:alert(1)`, `data:text/html,...`, `vbscript:...`, `//evil.example`, and `/\evil.example`.
- [ ] `loadFirebaseHostingConfig()` safely returns `null` when `/__/firebase/init.json` returns HTML (`200 text/html`), `404`, or missing `apiKey`/`projectId`.
- [ ] After H-3 CSP rollout: verify zero CSP console errors across `/`, `/projects`, `/roadmap`, `/about`, `/tickets`, and Google Sign-In popup flow.

### C. Backend FastAPI Security Tests (`pytest`)
- [ ] With `APP_ENV=production`, `POST`/`PATCH`/`DELETE` on `/api/v1/roadmap/items*` and `/api/v1/tickets*` all return `403 Forbidden`.
- [ ] Oversized payloads (title > 140 chars, description > 2000 chars, > 50 work notes) return `422` / `400`.
- [ ] Phase 2 auth gate: missing/expired JWT -> `401`, valid non-admin JWT -> `403`, verified owner/admin JWT -> `200`/`201`/`204`.

### D. OPS Pre-Deploy Checks
- [ ] Secret-pattern `git grep` returns zero real literals.
- [ ] `gdrive readonly permissions <FILE_ID>` confirms `anyoneWithLink = reader` for every linked public Google Sheet.
- [ ] Zero `pull_request_target` workflows with write permissions remain active in `.github/workflows/`.
