---
description: Core operational and workflow rules for Homebase Portfolio agents.
---

# Homebase Portfolio Agent Rules

## Check Existing Setup & Auth First (Fail Fast, Don't Hang)

Before asking the user to generate new keys/tokens or running commands that can hang waiting for interactive input:

1. **GitHub Push / Remote Auth (`homebase-ops` & all agents)**:
   - Before running `git push` against an `https://github.com/...` remote when `git config credential.helper` is unset, check `~/.ssh/` (filenames and `*.pub` only, never read or print private keys) and run `ssh -o BatchMode=yes -T git@github.com`.
   - If SSH authentication succeeds for the repo owner, switch `origin` to `git@github.com:<owner>/<repo>.git` and push directly instead of hanging on HTTPS credentials or asking the user to create a PAT.
   - Prefix non-interactive Git network commands with `GIT_TERMINAL_PROMPT=0` so missing credentials fail immediately instead of hanging.
2. **Existing Resources & CLI Auth First**:
   - Always inspect existing local configs and authenticated CLIs (e.g., `~/.ssh/`, `firebase login:list`, `firebase projects:list`, `.firebaserc`) before proposing or creating new keys, tokens, or cloud projects.
3. **Secrets Hygiene (Zero Key Literals in Git)**:
   - Never print, log, or commit private keys (`~/.ssh/id_*`), service account JSONs, `.env`, `.firebaserc`, tokens, or literal Google/Firebase API keys (`AIza...`).
   - Even "public" Firebase Web SDK `apiKey` literals trigger GitHub/GCP secret scanning alerts and risk quota abuse if unrestricted. Always load Firebase client config at runtime via Firebase Hosting's built-in `/__/firebase/init.json` endpoint (or gitignored local config), never by hardcoding `firebase apps:sdkconfig` output into tracked source files.
   - Before every `git push` or security sign-off, run a secret-pattern scan against tracked/staged files (`AIza[0-9A-Za-z_-]{20,}`, `BEGIN (RSA|OPENSSH|EC|PRIVATE) KEY`, `private_key_id`, `ghp_`, `github_pat_`).
4. **Consistent Main Sync & OPS Health Checks**:
   - Before starting new work in any session, run `GIT_TERMINAL_PROMPT=0 git fetch origin` and check drift against `origin/main` so work never builds on stale commits.
   - `homebase-ops` must consistently check `origin/main`, open PRs (`gh pr list`), and recent GitHub Actions runs (`gh run list`) and surface any failing CI, deploy, or Dependabot issues immediately.

## Mobile Navigation and Usage Modes

- Apply `mobile-web-single-top-nav` when building or reviewing mobile primary navigation. Keep one horizontal top navigation bar with at least `44px` targets and zero overflow at `375px` and `390px`. Do not add a second primary menu, bottom dock, or bottom navigation drawer.
- Apply `low-usage-mode` when the owner requests lean or ultra-lean mode. Work sequentially, use focused reads, and batch verification. In ultra-lean mode, prioritize build and guardrails and defer browser QA and documentation rewrites when the task allows. Complete required release checks before opening a PR.
