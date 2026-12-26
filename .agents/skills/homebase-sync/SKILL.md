---
name: homebase-sync
description: Utility command skill for switching devices on Homebase Portfolio. Use when the user switches computers or says "sync device", "switch device", "catch up to main", or "git pull" to safely pull origin/main, guard dirty files and unpushed branches, refresh changed dependencies, and show a quick "where I left off" banner.
---

# Homebase Device Sync (`homebase-sync`)

> **Utility Command Skill**: This is a repeatable device-switching utility (not a 7th team role; it complements the 6-role team defined in `homebase-pm`).

Use this skill whenever the owner switches devices (for example, desktop VS Code, laptop, or cloud Antigravity) and wants to catch up cleanly with `origin/main`.

## Standard Command

Run the cross-platform Python sync script from the repository root:

```bash
python3 backend/scripts/sync_device.py
```

*(On Windows PowerShell where `python3` is not aliased, use `python backend/scripts/sync_device.py` or `py -3 backend/scripts/sync_device.py`.)*

Optional flags:
- `--dry-run`: Preview branch switches, fast-forward target, branch cleanup, and dependency refreshes without changing anything.
- `--no-deps`: Sync Git only and skip automatic `npm ci` / `pip install` checks.
- `--allow-branch-switch`: Switch to `main` even when the current feature branch has unmerged local commits (commits remain safely on that branch).

## What the Script Enforces Automatically

1. **Dirty-Tree Guard**: Checks `git status --porcelain` first. If uncommitted local files exist, it stops cleanly (exit code `2`) and prints safe stash/commit recovery commands without overwriting anything.
2. **Non-Interactive Fetch**: Runs `GIT_TERMINAL_PROMPT=0 git fetch --prune origin` so Git never hangs on HTTPS credential prompts.
3. **Unpushed-Branch Guard**: If currently on a feature branch with commits ahead of `origin/main`, stops safely (exit code `3`) unless `--allow-branch-switch` is passed.
4. **Safe Fast-Forward Pull**: Switches to `main` and runs `git pull --ff-only origin main` (never destructive `git reset --hard`).
5. **Safe Merged-Branch Cleanup**: Deletes only local branches whose remote tracking branch is `[gone]` using safe `git branch -d` (never `-D`).
6. **Smart Dependency Refresh**: Runs `npm ci` in `frontend/` only if `package.json` or `package-lock.json` changed, and refreshes `backend/.venv` only if `backend/pyproject.toml` changed (handles Windows `.venv/Scripts/python.exe` and `npm.cmd` automatically).
7. **Status Banner**: Prints the updated commit range, latest 3 commits on `main`, clean working tree confirmation, and open PRs via `gh` (when available).

## Optional Local Git Alias

If the owner wants a two-word terminal shortcut (`git sync`) on a local workstation, suggest:

```bash
git config alias.sync '!python3 backend/scripts/sync_device.py'
```

## Guardrails

- Never run `git reset --hard`, `git checkout -- .`, or `git clean -fd` unless the owner explicitly asks to discard local edits.
- If `sync_device.py` pauses on dirty files or unmerged commits, report the exact file/branch list to the owner and ask whether they want to stash, commit, or push before syncing.
