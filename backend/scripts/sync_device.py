"""Cross-platform device-switching sync script for Homebase Portfolio.

Safely brings a local workstation (Windows, macOS, Linux, or cloud sandbox) up
to date with `origin/main` without overwriting uncommitted work or losing track
of unpushed feature branches, refreshes frontend/backend dependencies only when
lockfiles changed, and prints a concise "where I left off" summary.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Sequence

FRONTEND_LOCKFILES = frozenset({"frontend/package.json", "frontend/package-lock.json"})
BACKEND_LOCKFILES = frozenset({"backend/pyproject.toml"})
_GONE_BRANCH_RE = re.compile(r"^\s*([A-Za-z0-9._/-]+)\s+[0-9a-f]+\s+\[[^\]]*[:,]\s*gone\]")


@dataclass(frozen=True)
class CommandResult:
    returncode: int
    stdout: str = ""
    stderr: str = ""


Runner = Callable[[Sequence[str], Path, dict[str, str] | None], CommandResult]
WhichFn = Callable[[str], str | None]


@dataclass
class SyncReport:
    ok: bool
    exit_code: int
    branch_before: str = ""
    branch_after: str = ""
    sha_before: str = ""
    sha_after: str = ""
    dirty_files: list[str] = field(default_factory=list)
    unmerged_commits: list[str] = field(default_factory=list)
    pruned_branches: list[str] = field(default_factory=list)
    deps_refreshed: list[str] = field(default_factory=list)
    notices: list[str] = field(default_factory=list)
    recent_commits: list[str] = field(default_factory=list)
    open_prs: list[dict[str, object]] | None = None
    dry_run: bool = False
    error: str = ""


def default_runner(
    cmd: Sequence[str],
    cwd: Path,
    extra_env: dict[str, str] | None = None,
) -> CommandResult:
    env = os.environ.copy()
    # Prevent Git from hanging on interactive HTTPS credential prompts.
    env["GIT_TERMINAL_PROMPT"] = "0"
    if extra_env:
        env.update(extra_env)

    completed = subprocess.run(
        list(cmd),
        cwd=str(cwd),
        env=env,
        capture_output=True,
        text=True,
        check=False,
    )
    return CommandResult(
        returncode=completed.returncode,
        stdout=completed.stdout,
        stderr=completed.stderr,
    )


def parse_dirty_files(porcelain_output: str) -> list[str]:
    return [line.rstrip() for line in porcelain_output.splitlines() if line.strip()]


def parse_gone_branches(branch_vv_output: str) -> list[str]:
    """Return local branch names whose remote tracking branch is `[gone]`.

    Skips the active (`*`) branch, worktree-checked-out (`+`) branches, and `main`.
    """
    gone: list[str] = []
    for line in branch_vv_output.splitlines():
        if line.startswith("*") or line.startswith("+"):
            continue
        match = _GONE_BRANCH_RE.match(line)
        if match:
            name = match.group(1)
            if name != "main":
                gone.append(name)
    return gone


def detect_changed_lockfiles(changed_files: Sequence[str]) -> tuple[bool, bool]:
    normalized = {path.strip().replace("\\", "/") for path in changed_files if path.strip()}
    frontend_changed = bool(normalized & FRONTEND_LOCKFILES)
    backend_changed = bool(normalized & BACKEND_LOCKFILES)
    return frontend_changed, backend_changed


def find_backend_venv_python(repo_root: Path) -> Path | None:
    """Locate the backend virtualenv Python across Windows and POSIX layouts."""
    candidates = (
        repo_root / "backend" / ".venv" / "Scripts" / "python.exe",
        repo_root / "backend" / ".venv" / "bin" / "python",
        repo_root / "backend" / ".venv" / "bin" / "python3",
    )
    for candidate in candidates:
        if candidate.is_file():
            return candidate
    return None


def find_npm_executable(which: WhichFn = shutil.which) -> str | None:
    """Resolve npm cleanly across Windows (`npm.cmd`) and POSIX (`npm`)."""
    return which("npm") or which("npm.cmd")


def resolve_repo_root(start_dir: Path, runner: Runner = default_runner) -> Path:
    res = runner(["git", "rev-parse", "--show-toplevel"], start_dir, None)
    if res.returncode != 0 or not res.stdout.strip():
        raise RuntimeError(
            "Could not find a Git repository root. Run this script from inside homebase-portfolio."
        )
    return Path(res.stdout.strip())


def _fetch_open_prs(repo_root: Path, runner: Runner, which: WhichFn) -> list[dict[str, object]] | None:
    gh_path = which("gh")
    if not gh_path:
        return None
    res = runner(
        [
            gh_path,
            "pr",
            "list",
            "--state",
            "open",
            "--limit",
            "5",
            "--json",
            "number,title,headRefName",
        ],
        repo_root,
        None,
    )
    if res.returncode != 0:
        return None
    try:
        parsed = json.loads(res.stdout or "[]")
    except json.JSONDecodeError:
        return None
    return parsed if isinstance(parsed, list) else None


def sync_device(
    repo_root: Path,
    *,
    dry_run: bool = False,
    no_deps: bool = False,
    allow_branch_switch: bool = False,
    runner: Runner = default_runner,
    which: WhichFn = shutil.which,
) -> SyncReport:
    report = SyncReport(ok=False, exit_code=1, dry_run=dry_run)

    # 1. Fail fast if uncommitted local edits exist so nothing is overwritten.
    status_res = runner(["git", "status", "--porcelain"], repo_root, None)
    if status_res.returncode != 0:
        report.error = status_res.stderr.strip() or "Failed to inspect git status."
        return report

    dirty = parse_dirty_files(status_res.stdout)
    if dirty:
        report.dirty_files = dirty
        report.exit_code = 2
        report.error = "Working tree has uncommitted changes. Sync aborted to protect your local work."
        return report

    # 2. Fetch remote refs and prune deleted branches (read-only on working tree).
    fetch_res = runner(["git", "fetch", "--prune", "origin"], repo_root, None)
    if fetch_res.returncode != 0:
        report.error = fetch_res.stderr.strip() or "git fetch --prune origin failed."
        return report

    branch_res = runner(["git", "rev-parse", "--abbrev-ref", "HEAD"], repo_root, None)
    if branch_res.returncode != 0:
        report.error = branch_res.stderr.strip() or "Failed to detect current Git branch."
        return report
    current_branch = branch_res.stdout.strip()
    report.branch_before = current_branch

    # 3. Guard against switching away from a feature branch with commits not yet on origin/main.
    if current_branch != "main" and not allow_branch_switch:
        unmerged_res = runner(["git", "log", "--oneline", "origin/main..HEAD"], repo_root, None)
        if unmerged_res.returncode == 0:
            unmerged = [line.strip() for line in unmerged_res.stdout.splitlines() if line.strip()]
            if unmerged:
                report.unmerged_commits = unmerged
                report.exit_code = 3
                report.error = (
                    f"Branch '{current_branch}' has local commits not on origin/main. "
                    "Push your branch first or re-run with --allow-branch-switch."
                )
                return report

    # Record current main SHA before pulling so we can detect lockfile diffs accurately.
    sha_before_res = runner(["git", "rev-parse", "--short", "main"], repo_root, None)
    if sha_before_res.returncode != 0:
        sha_before_res = runner(["git", "rev-parse", "--short", "HEAD"], repo_root, None)
    report.sha_before = sha_before_res.stdout.strip()

    full_before_res = runner(["git", "rev-parse", "main"], repo_root, None)
    full_before = full_before_res.stdout.strip() if full_before_res.returncode == 0 else ""

    # 4. Switch to main if needed.
    if current_branch != "main":
        if dry_run:
            report.notices.append(f"[dry-run] Would run: git checkout main (currently on '{current_branch}')")
        else:
            checkout_res = runner(["git", "checkout", "main"], repo_root, None)
            if checkout_res.returncode != 0:
                report.error = checkout_res.stderr.strip() or "Failed to switch to 'main'."
                return report

    # 5. Fast-forward main to origin/main (never destructive reset).
    if dry_run:
        origin_main_res = runner(["git", "rev-parse", "--short", "origin/main"], repo_root, None)
        origin_full_res = runner(["git", "rev-parse", "origin/main"], repo_root, None)
        report.sha_after = origin_main_res.stdout.strip() or report.sha_before
        full_after = origin_full_res.stdout.strip()
        report.branch_after = "main"
        if full_before and full_after and full_before != full_after:
            report.notices.append(
                f"[dry-run] Would fast-forward main from {report.sha_before} to {report.sha_after}."
            )
        else:
            report.notices.append(f"[dry-run] main is already up to date at {report.sha_before}.")
    else:
        pull_res = runner(["git", "pull", "--ff-only", "origin", "main"], repo_root, None)
        if pull_res.returncode != 0:
            report.error = (
                pull_res.stderr.strip()
                or "git pull --ff-only origin main failed. Local main may have diverged."
            )
            return report
        sha_after_res = runner(["git", "rev-parse", "--short", "HEAD"], repo_root, None)
        full_after_res = runner(["git", "rev-parse", "HEAD"], repo_root, None)
        report.sha_after = sha_after_res.stdout.strip()
        full_after = full_after_res.stdout.strip()
        report.branch_after = "main"

    # 6. Safely prune local merged branches whose remote tracking branch is `[gone]`.
    vv_res = runner(["git", "branch", "-vv"], repo_root, None)
    if vv_res.returncode == 0:
        for branch_name in parse_gone_branches(vv_res.stdout):
            if dry_run:
                report.notices.append(f"[dry-run] Would delete merged local branch: {branch_name}")
            else:
                # Always use safe `-d` (never `-D`) so Git blocks deleting unmerged work.
                del_res = runner(["git", "branch", "-d", branch_name], repo_root, None)
                if del_res.returncode == 0:
                    report.pruned_branches.append(branch_name)
                else:
                    report.notices.append(
                        f"Kept branch '{branch_name}' (not fully merged into main)."
                    )

    # 7. Smart dependency refresh when lockfiles changed between before and after SHAs.
    if not no_deps and full_before and full_after and full_before != full_after:
        diff_res = runner(["git", "diff", "--name-only", full_before, full_after], repo_root, None)
        if diff_res.returncode == 0:
            frontend_changed, backend_changed = detect_changed_lockfiles(diff_res.stdout.splitlines())

            if frontend_changed:
                npm_bin = find_npm_executable(which)
                if dry_run:
                    report.notices.append("[dry-run] Lockfile changed: would run `npm ci` in frontend/.")
                elif npm_bin:
                    npm_res = runner([npm_bin, "ci"], repo_root / "frontend", None)
                    if npm_res.returncode == 0:
                        report.deps_refreshed.append("frontend (npm ci)")
                    else:
                        report.notices.append(
                            f"Frontend dependency refresh failed: {npm_res.stderr.strip() or 'run npm ci manually'}"
                        )
                else:
                    report.notices.append(
                        "frontend lockfile changed, but `npm` was not found on PATH. Run `npm ci` in frontend/."
                    )

            if backend_changed:
                venv_python = find_backend_venv_python(repo_root)
                if dry_run:
                    report.notices.append(
                        "[dry-run] backend/pyproject.toml changed: would refresh backend/.venv dependencies."
                    )
                elif venv_python:
                    pip_res = runner(
                        [str(venv_python), "-m", "pip", "install", "-e", ".[dev]"],
                        repo_root / "backend",
                        None,
                    )
                    if pip_res.returncode == 0:
                        report.deps_refreshed.append("backend (pip install -e .[dev])")
                    else:
                        report.notices.append(
                            f"Backend dependency refresh failed: {pip_res.stderr.strip() or 'refresh .venv manually'}"
                        )
                else:
                    report.notices.append(
                        "backend/pyproject.toml changed, but backend/.venv was not found. "
                        "Create it and run `pip install -e \".[dev]\"`."
                    )

    # 8. Collect "where I left off" status banner data.
    log_ref = "origin/main" if dry_run else "HEAD"
    log_res = runner(["git", "log", "-n", "3", "--oneline", log_ref], repo_root, None)
    if log_res.returncode == 0:
        report.recent_commits = [line.strip() for line in log_res.stdout.splitlines() if line.strip()]

    report.open_prs = _fetch_open_prs(repo_root, runner, which)
    report.ok = True
    report.exit_code = 0
    return report


def format_report(report: SyncReport) -> str:
    lines: list[str] = []

    if not report.ok:
        lines.append(f"Sync paused: {report.error}")
        if report.dirty_files:
            lines.append("")
            lines.append("Modified / untracked files:")
            for entry in report.dirty_files:
                lines.append(f"  {entry}")
            lines.append("")
            lines.append("Safe recovery options:")
            lines.append('  1) Stash and re-run: git stash push -u -m "wip-before-sync" && python3 backend/scripts/sync_device.py')
            lines.append("  2) Commit your work on a feature branch before syncing main.")
        if report.unmerged_commits:
            lines.append("")
            lines.append(f"Unmerged commits on '{report.branch_before}':")
            for commit_line in report.unmerged_commits[:5]:
                lines.append(f"  {commit_line}")
            lines.append("")
            lines.append("Next steps:")
            lines.append(f"  1) Push your branch: git push -u origin {report.branch_before}")
            lines.append("  2) Or switch anyway (commits stay on the branch): python3 backend/scripts/sync_device.py --allow-branch-switch")
        return "\n".join(lines)

    header = "Homebase Device Sync (Dry Run)" if report.dry_run else "Homebase Device Sync Complete"
    lines.append(f"=== {header} ===")
    if report.sha_before and report.sha_after and report.sha_before != report.sha_after:
        lines.append(f"Branch: {report.branch_after} ({report.sha_before} -> {report.sha_after})")
    else:
        lines.append(f"Branch: {report.branch_after} (up to date at {report.sha_after or report.sha_before})")
    lines.append("Working tree: clean")

    if report.pruned_branches:
        lines.append(f"Pruned merged branches: {', '.join(report.pruned_branches)}")
    if report.deps_refreshed:
        lines.append(f"Dependencies refreshed: {', '.join(report.deps_refreshed)}")

    if report.recent_commits:
        lines.append("Latest on main:")
        for commit_line in report.recent_commits:
            lines.append(f"  {commit_line}")

    if report.open_prs is None:
        lines.append("Open PRs: (skipped - gh CLI unavailable or offline)")
    elif not report.open_prs:
        lines.append("Open PRs: none")
    else:
        summary = ", ".join(f"#{pr.get('number')} {pr.get('title')}" for pr in report.open_prs)
        lines.append(f"Open PRs ({len(report.open_prs)}): {summary}")

    for notice in report.notices:
        lines.append(f"Note: {notice}")

    return "\n".join(lines)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Safely sync local homebase-portfolio main branch when switching devices."
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Preview sync actions without switching branches, pulling, pruning, or installing deps.",
    )
    parser.add_argument(
        "--no-deps",
        action="store_true",
        help="Skip automatic frontend/backend dependency refresh even if lockfiles changed.",
    )
    parser.add_argument(
        "--allow-branch-switch",
        action="store_true",
        help="Allow switching to main even if the current feature branch has unmerged local commits.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        repo_root = resolve_repo_root(Path.cwd())
    except RuntimeError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    report = sync_device(
        repo_root,
        dry_run=args.dry_run,
        no_deps=args.no_deps,
        allow_branch_switch=args.allow_branch_switch,
    )
    output = format_report(report)
    stream = sys.stdout if report.ok else sys.stderr
    print(output, file=stream)
    return report.exit_code


if __name__ == "__main__":
    raise SystemExit(main())
