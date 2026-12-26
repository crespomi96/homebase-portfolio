import json
from pathlib import Path
from typing import Sequence
from scripts import sync_device
from scripts.sync_device import CommandResult


class _FakeRunner:
    """Deterministic command runner recording every command invoked by sync_device."""

    def __init__(self, responses: dict[tuple[str, ...], CommandResult | list[CommandResult]]) -> None:
        self._responses = responses
        self.calls: list[tuple[tuple[str, ...], Path]] = []

    def __call__(
        self,
        cmd: Sequence[str],
        cwd: Path,
        extra_env: dict[str, str] | None = None,
    ) -> CommandResult:
        key = tuple(cmd)
        self.calls.append((key, cwd))
        entry = self._responses.get(key)
        if isinstance(entry, list):
            return entry.pop(0) if entry else CommandResult(0, "")
        if entry is not None:
            return entry
        return CommandResult(0, "")


def test_parse_gone_branches_skips_active_worktree_and_main() -> None:
    sample = "\n".join(
        [
            "* main                        6e2ed4f [origin/main] Latest commit",
            "  feat/merged-pr              9cf9952 [origin/feat/merged-pr: gone] Old PR",
            "  feat/squashed-pr            111aaaa [origin/feat/squashed-pr: ahead 1, gone] Squashed",
            "+ feat/worktree-branch        222bbbb [origin/feat/worktree-branch: gone] Worktree",
            "  main                        6e2ed4f [origin/main: gone] Should never delete main",
            "  chore/open-pr               cb2358d [origin/chore/open-pr] Still open",
        ]
    )
    assert sync_device.parse_gone_branches(sample) == ["feat/merged-pr", "feat/squashed-pr"]


def test_detect_changed_lockfiles_handles_posix_and_windows_paths() -> None:
    assert sync_device.detect_changed_lockfiles(["docs/security-audit.md"]) == (False, False)
    assert sync_device.detect_changed_lockfiles(["frontend\\package-lock.json"]) == (True, False)
    assert sync_device.detect_changed_lockfiles(["backend/pyproject.toml"]) == (False, True)
    assert sync_device.detect_changed_lockfiles(
        ["frontend/package.json", "backend/pyproject.toml"]
    ) == (True, True)


def test_cross_platform_venv_and_npm_detection(tmp_path: Path) -> None:
    # Missing venv returns None cleanly.
    assert sync_device.find_backend_venv_python(tmp_path) is None

    # POSIX venv detection.
    posix_python = tmp_path / "backend" / ".venv" / "bin" / "python"
    posix_python.parent.mkdir(parents=True)
    posix_python.write_text("", encoding="utf-8")
    assert sync_device.find_backend_venv_python(tmp_path) == posix_python

    # Windows venv takes priority when present alongside Scripts/python.exe.
    win_python = tmp_path / "backend" / ".venv" / "Scripts" / "python.exe"
    win_python.parent.mkdir(parents=True)
    win_python.write_text("", encoding="utf-8")
    assert sync_device.find_backend_venv_python(tmp_path) == win_python

    # npm.cmd fallback on Windows when plain "npm" is absent.
    assert (
        sync_device.find_npm_executable(
            which=lambda name: "C:\\nodejs\\npm.cmd" if name == "npm.cmd" else None
        )
        == "C:\\nodejs\\npm.cmd"
    )


def test_dirty_working_tree_aborts_without_pull(tmp_path: Path) -> None:
    runner = _FakeRunner(
        {
            ("git", "status", "--porcelain"): CommandResult(0, " M backend/data/roadmap.json\n"),
        }
    )

    report = sync_device.sync_device(tmp_path, runner=runner, which=lambda _: None)

    assert not report.ok
    assert report.exit_code == 2
    assert report.dirty_files == [" M backend/data/roadmap.json"]
    # Must stop before fetch/checkout/pull.
    assert [cmd for cmd, _ in runner.calls] == [("git", "status", "--porcelain")]
    formatted = sync_device.format_report(report)
    assert "backend/data/roadmap.json" in formatted
    assert "git stash push" in formatted


def test_unpushed_feature_branch_pauses_unless_allowed(tmp_path: Path) -> None:
    responses: dict[tuple[str, ...], CommandResult | list[CommandResult]] = {
        ("git", "status", "--porcelain"): CommandResult(0, ""),
        ("git", "fetch", "--prune", "origin"): CommandResult(0, ""),
        ("git", "rev-parse", "--abbrev-ref", "HEAD"): CommandResult(0, "feat/wip\n"),
        ("git", "log", "--oneline", "origin/main..HEAD"): CommandResult(
            0, "abc1234 feat: local work not pushed\n"
        ),
    }
    runner = _FakeRunner(responses)

    paused = sync_device.sync_device(tmp_path, runner=runner, which=lambda _: None)
    assert not paused.ok
    assert paused.exit_code == 3
    assert paused.unmerged_commits == ["abc1234 feat: local work not pushed"]
    assert ("git", "checkout", "main") not in [cmd for cmd, _ in runner.calls]
    assert "--allow-branch-switch" in sync_device.format_report(paused)

    # With allow_branch_switch=True, switching to main proceeds safely.
    responses.update(
        {
            ("git", "rev-parse", "--short", "main"): CommandResult(0, "6e2ed4f\n"),
            ("git", "rev-parse", "main"): CommandResult(0, "6e2ed4f000000000\n"),
            ("git", "checkout", "main"): CommandResult(0, ""),
            ("git", "pull", "--ff-only", "origin", "main"): CommandResult(0, "Already up to date.\n"),
            ("git", "rev-parse", "--short", "HEAD"): CommandResult(0, "6e2ed4f\n"),
            ("git", "rev-parse", "HEAD"): CommandResult(0, "6e2ed4f000000000\n"),
            ("git", "branch", "-vv"): CommandResult(0, "* main 6e2ed4f [origin/main] Latest\n"),
            ("git", "log", "-n", "3", "--oneline", "HEAD"): CommandResult(0, "6e2ed4f Latest\n"),
        }
    )
    allowed_runner = _FakeRunner(responses)
    resumed = sync_device.sync_device(
        tmp_path,
        allow_branch_switch=True,
        runner=allowed_runner,
        which=lambda _: None,
    )
    assert resumed.ok
    assert resumed.exit_code == 0
    assert ("git", "checkout", "main") in [cmd for cmd, _ in allowed_runner.calls]


def test_clean_sync_fast_forwards_prunes_gone_branches_and_refreshes_deps(tmp_path: Path) -> None:
    venv_python = tmp_path / "backend" / ".venv" / "bin" / "python"
    venv_python.parent.mkdir(parents=True)
    venv_python.write_text("", encoding="utf-8")

    open_prs_payload = json.dumps(
        [{"number": 11, "title": "chore(ops): require consistent main sync", "headRefName": "chore/ops"}]
    )

    runner = _FakeRunner(
        {
            ("git", "status", "--porcelain"): CommandResult(0, ""),
            ("git", "fetch", "--prune", "origin"): CommandResult(0, ""),
            ("git", "rev-parse", "--abbrev-ref", "HEAD"): CommandResult(0, "main\n"),
            ("git", "rev-parse", "--short", "main"): CommandResult(0, "aaa1111\n"),
            ("git", "rev-parse", "main"): CommandResult(0, "aaa1111000000000\n"),
            ("git", "pull", "--ff-only", "origin", "main"): CommandResult(0, "Fast-forward\n"),
            ("git", "rev-parse", "--short", "HEAD"): CommandResult(0, "bbb2222\n"),
            ("git", "rev-parse", "HEAD"): CommandResult(0, "bbb2222000000000\n"),
            ("git", "branch", "-vv"): CommandResult(
                0,
                "\n".join(
                    [
                        "* main           bbb2222 [origin/main] New main",
                        "  feat/old-stuff 1111111 [origin/feat/old-stuff: gone] Merged PR",
                    ]
                )
                + "\n",
            ),
            ("git", "branch", "-d", "feat/old-stuff"): CommandResult(0, "Deleted branch\n"),
            ("git", "diff", "--name-only", "aaa1111000000000", "bbb2222000000000"): CommandResult(
                0, "frontend/package-lock.json\nbackend/pyproject.toml\n"
            ),
            ("/usr/bin/npm", "ci"): CommandResult(0, "added 10 packages\n"),
            (str(venv_python), "-m", "pip", "install", "-e", ".[dev]"): CommandResult(0, "Successfully installed\n"),
            ("git", "log", "-n", "3", "--oneline", "HEAD"): CommandResult(
                0, "bbb2222 feat: update\naaa1111 fix: prior\n"
            ),
            (
                "/usr/bin/gh",
                "pr",
                "list",
                "--state",
                "open",
                "--limit",
                "5",
                "--json",
                "number,title,headRefName",
            ): CommandResult(0, open_prs_payload),
        }
    )

    def fake_which(tool: str) -> str | None:
        return {"npm": "/usr/bin/npm", "gh": "/usr/bin/gh"}.get(tool)

    report = sync_device.sync_device(tmp_path, runner=runner, which=fake_which)

    assert report.ok
    assert report.sha_before == "aaa1111"
    assert report.sha_after == "bbb2222"
    assert report.pruned_branches == ["feat/old-stuff"]
    assert report.deps_refreshed == ["frontend (npm ci)", "backend (pip install -e .[dev])"]
    assert report.open_prs is not None and len(report.open_prs) == 1
    # Verify safe `-d` was used and destructive `-D` was never invoked.
    commands = [cmd for cmd, _ in runner.calls]
    assert ("git", "branch", "-d", "feat/old-stuff") in commands
    assert ("git", "branch", "-D", "feat/old-stuff") not in commands

    banner = sync_device.format_report(report)
    assert "aaa1111 -> bbb2222" in banner
    assert "#11 chore(ops): require consistent main sync" in banner


def test_dry_run_makes_no_mutations_and_no_deps_skips_installs(tmp_path: Path) -> None:
    runner = _FakeRunner(
        {
            ("git", "status", "--porcelain"): CommandResult(0, ""),
            ("git", "fetch", "--prune", "origin"): CommandResult(0, ""),
            ("git", "rev-parse", "--abbrev-ref", "HEAD"): CommandResult(0, "feat/clean-merged\n"),
            ("git", "log", "--oneline", "origin/main..HEAD"): CommandResult(0, ""),
            ("git", "rev-parse", "--short", "main"): CommandResult(0, "aaa1111\n"),
            ("git", "rev-parse", "main"): CommandResult(0, "aaa1111000000000\n"),
            ("git", "rev-parse", "--short", "origin/main"): CommandResult(0, "bbb2222\n"),
            ("git", "rev-parse", "origin/main"): CommandResult(0, "bbb2222000000000\n"),
            ("git", "branch", "-vv"): CommandResult(
                0, "  feat/old 1111111 [origin/feat/old: gone] Old\n"
            ),
            ("git", "diff", "--name-only", "aaa1111000000000", "bbb2222000000000"): CommandResult(
                0, "frontend/package-lock.json\n"
            ),
            ("git", "log", "-n", "3", "--oneline", "origin/main"): CommandResult(0, "bbb2222 Latest\n"),
        }
    )

    report = sync_device.sync_device(tmp_path, dry_run=True, runner=runner, which=lambda _: None)

    assert report.ok
    assert report.dry_run
    commands = [cmd for cmd, _ in runner.calls]
    assert ("git", "checkout", "main") not in commands
    assert ("git", "pull", "--ff-only", "origin", "main") not in commands
    assert ("git", "branch", "-d", "feat/old") not in commands
    assert any("Would fast-forward main" in n for n in report.notices)
    assert any("Would delete merged local branch: feat/old" in n for n in report.notices)
    assert any("would run `npm ci`" in n for n in report.notices)
    assert "skipped - gh CLI unavailable or offline" in sync_device.format_report(report)


def test_no_deps_flag_skips_lockfile_installs(tmp_path: Path) -> None:
    venv_python = tmp_path / "backend" / ".venv" / "bin" / "python"
    venv_python.parent.mkdir(parents=True)
    venv_python.write_text("", encoding="utf-8")

    runner = _FakeRunner(
        {
            ("git", "status", "--porcelain"): CommandResult(0, ""),
            ("git", "fetch", "--prune", "origin"): CommandResult(0, ""),
            ("git", "rev-parse", "--abbrev-ref", "HEAD"): CommandResult(0, "main\n"),
            ("git", "rev-parse", "--short", "main"): CommandResult(0, "aaa1111\n"),
            ("git", "rev-parse", "main"): CommandResult(0, "aaa1111000000000\n"),
            ("git", "pull", "--ff-only", "origin", "main"): CommandResult(0, "Fast-forward\n"),
            ("git", "rev-parse", "--short", "HEAD"): CommandResult(0, "bbb2222\n"),
            ("git", "rev-parse", "HEAD"): CommandResult(0, "bbb2222000000000\n"),
            ("git", "branch", "-vv"): CommandResult(0, "* main bbb2222 [origin/main] New\n"),
            ("git", "log", "-n", "3", "--oneline", "HEAD"): CommandResult(0, "bbb2222 New\n"),
        }
    )

    report = sync_device.sync_device(
        tmp_path,
        no_deps=True,
        runner=runner,
        which=lambda tool: "/usr/bin/npm" if tool == "npm" else None,
    )

    assert report.ok
    assert report.deps_refreshed == []
    commands = [cmd for cmd, _ in runner.calls]
    assert not any(cmd[0].endswith("npm") for cmd in commands)
    assert not any("pip" in cmd for cmd in commands)

