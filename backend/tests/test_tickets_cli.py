import json
import sys
import urllib.error
from pathlib import Path
from typing import Any
import pytest
from scripts import tickets_cli


class _FakeSnapshot:
    def __init__(self, data: dict[str, Any] | None) -> None:
        self._data = data

    @property
    def exists(self) -> bool:
        return self._data is not None

    def to_dict(self) -> dict[str, Any] | None:
        return self._data


class _FakeDocRef:
    def __init__(self, store: dict[str, dict[str, Any]], doc_id: str) -> None:
        self._store = store
        self._doc_id = doc_id

    def get(self) -> _FakeSnapshot:
        return _FakeSnapshot(self._store.get(self._doc_id))

    def set(self, data: dict[str, Any]) -> None:
        self._store[self._doc_id] = data


class _FakeCollection:
    def __init__(self, store: dict[str, dict[str, Any]]) -> None:
        self._store = store

    def document(self, doc_id: str) -> _FakeDocRef:
        return _FakeDocRef(self._store, doc_id)


class _FakeFirestoreDB:
    def __init__(self, initial: dict[str, dict[str, Any]] | None = None) -> None:
        self.tickets: dict[str, dict[str, Any]] = dict(initial or {})

    def collection(self, name: str) -> _FakeCollection:
        assert name == "tickets"
        return _FakeCollection(self.tickets)


def _sample_rest_doc(
    ticket_id: str,
    status: str = "in_progress",
    role: str = "homebase-dev",
) -> dict[str, Any]:
    return {
        "name": f"projects/mcrespoportfolio/databases/(default)/documents/tickets/{ticket_id}",
        "fields": {
            "id": {"stringValue": ticket_id},
            "title": {"stringValue": f"Title for {ticket_id}"},
            "description": {"stringValue": f"Detailed description for {ticket_id}."},
            "category": {"stringValue": "bug"},
            "affected_area": {"stringValue": "tickets"},
            "priority": {"stringValue": "P2"},
            "status": {"stringValue": status},
            "assigned_role": {"stringValue": role},
            "handoff_roles": {"arrayValue": {"values": [{"stringValue": "homebase-ops"}]}},
            "work_notes": {
                "arrayValue": {
                    "values": [
                        {
                            "mapValue": {
                                "fields": {
                                    "id": {"stringValue": "wn-1"},
                                    "author": {"stringValue": "Developer"},
                                    "author_role": {"stringValue": "homebase-dev"},
                                    "body": {"stringValue": "Investigating issue."},
                                    "created_at": {"timestampValue": "2026-12-26T01:00:00Z"},
                                }
                            }
                        }
                    ]
                }
            },
            "resolution_summary": {"stringValue": ""},
            "created_at": {"stringValue": "2026-12-26T00:00:00Z"},
            "updated_at": {"stringValue": "2026-12-26T01:00:00Z"},
            "source_submission_id": {"nullValue": None},
        },
    }


def test_decode_firestore_value_all_types() -> None:
    raw = {
        "mapValue": {
            "fields": {
                "s": {"stringValue": "hello"},
                "n": {"integerValue": "42"},
                "f": {"doubleValue": 3.5},
                "b": {"booleanValue": True},
                "null": {"nullValue": None},
                "ts": {"timestampValue": "2026-12-26T00:00:00Z"},
                "arr": {"arrayValue": {"values": [{"stringValue": "a"}, {"integerValue": "2"}]}},
                "empty_arr": {"arrayValue": {}},
                "geo": {"geoPointValue": {"latitude": 35.7, "longitude": -78.6}},
            }
        }
    }
    decoded = tickets_cli.decode_firestore_value(raw)
    assert decoded == {
        "s": "hello",
        "n": 42,
        "f": 3.5,
        "b": True,
        "null": None,
        "ts": "2026-12-26T00:00:00Z",
        "arr": ["a", 2],
        "empty_arr": [],
        "geo": {"latitude": 35.7, "longitude": -78.6},
    }


def test_fetch_tickets_rest_paginates_and_decodes(monkeypatch: pytest.MonkeyPatch) -> None:
    calls: list[str] = []

    def fake_get(url: str, timeout: int = 15) -> dict[str, Any]:
        calls.append(url)
        if "pageToken=next-2" in url:
            return {"documents": [_sample_rest_doc("INC-002", status="resolved")]}
        return {
            "documents": [_sample_rest_doc("INC-001", status="waiting_on_owner")],
            "nextPageToken": "next-2",
        }

    monkeypatch.setattr(tickets_cli, "_http_get_json", fake_get)
    items = tickets_cli.fetch_tickets_rest()
    assert len(calls) == 2
    assert [item["id"] for item in items] == ["INC-001", "INC-002"]
    assert items[0]["source_submission_id"] is None
    assert items[0]["handoff_roles"] == ["homebase-ops"]
    assert items[0]["work_notes"][0]["body"] == "Investigating issue."


def test_fetch_ticket_rest_returns_none_on_404_and_rejects_bad_ids(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    with pytest.raises(ValueError):
        tickets_cli.fetch_ticket_rest("../secrets")

    def fake_404(url: str, timeout: int = 15) -> dict[str, Any]:
        raise urllib.error.HTTPError(url, 404, "Not Found", {}, None)

    monkeypatch.setattr(tickets_cli, "_http_get_json", fake_404)
    assert tickets_cli.fetch_ticket_rest("INC-404") is None


def test_cli_pull_role_excludes_resolved_by_default(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    docs = [
        tickets_cli.decode_firestore_document(_sample_rest_doc("INC-001", "in_progress", "homebase-dev")),
        tickets_cli.decode_firestore_document(_sample_rest_doc("INC-002", "resolved", "homebase-dev")),
        tickets_cli.decode_firestore_document(_sample_rest_doc("INC-003", "waiting_on_owner", "homebase-marketer")),
    ]
    monkeypatch.setattr(tickets_cli, "fetch_tickets_rest", lambda project_id="mcrespoportfolio": docs)

    code = tickets_cli.main(["pull", "--role", "homebase-dev", "--json"])
    assert code == 0
    payload = json.loads(capsys.readouterr().out)
    assert [item["id"] for item in payload] == ["INC-001"]

    code_all = tickets_cli.main(["pull", "--role", "homebase-dev", "--include-resolved", "--json"])
    assert code_all == 0
    payload_all = json.loads(capsys.readouterr().out)
    assert [item["id"] for item in payload_all] == ["INC-001", "INC-002"]


def test_cli_list_and_get_table_output(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    doc = tickets_cli.decode_firestore_document(_sample_rest_doc("INC-001", "in_progress", "homebase-dev"))
    monkeypatch.setattr(tickets_cli, "fetch_tickets_rest", lambda project_id="mcrespoportfolio": [doc])
    monkeypatch.setattr(
        tickets_cli,
        "fetch_ticket_rest",
        lambda ticket_id, project_id="mcrespoportfolio": doc if ticket_id == "INC-001" else None,
    )

    assert tickets_cli.main(["list"]) == 0
    assert "INC-001" in capsys.readouterr().out

    assert tickets_cli.main(["get", "INC-001"]) == 0
    detail = capsys.readouterr().out
    assert "INC-001 [P2]" in detail
    assert "Work Notes:" in detail

    assert tickets_cli.main(["get", "INC-999"]) == 1
    assert "not found" in capsys.readouterr().err


def test_seed_tickets_is_idempotent(tmp_path: Path) -> None:
    seed_file = tmp_path / "tickets.json"
    seed_file.write_text(
        json.dumps(
            [
                {
                    "id": "INC-001",
                    "title": "Seed ticket one",
                    "description": "First valid seeded ticket description.",
                    "category": "copy",
                    "affected_area": "about",
                    "priority": "P4",
                    "status": "resolved",
                    "assigned_role": "homebase-marketer",
                    "handoff_roles": ["homebase-dev"],
                    "work_notes": [],
                    "resolution_summary": "Done.",
                    "created_at": "2026-12-26T00:00:00Z",
                    "updated_at": "2026-12-26T00:00:00Z",
                    "source_submission_id": None,
                }
            ]
        ),
        encoding="utf-8",
    )

    db = _FakeFirestoreDB()
    first = tickets_cli.seed_tickets(db, seed_file=seed_file)
    assert first == {"created": 1, "skipped": 0, "updated": 0}

    second = tickets_cli.seed_tickets(db, seed_file=seed_file)
    assert second == {"created": 0, "skipped": 1, "updated": 0}

    third = tickets_cli.seed_tickets(db, seed_file=seed_file, overwrite=True)
    assert third == {"created": 0, "skipped": 0, "updated": 1}


def test_admin_note_status_and_resolve_mutations() -> None:
    db = _FakeFirestoreDB(
        {
            "INC-002": {
                "id": "INC-002",
                "title": "Update LinkedIn slug",
                "description": "Waiting for owner to provide custom LinkedIn handle.",
                "category": "copy",
                "affected_area": "profile",
                "priority": "P3",
                "status": "waiting_on_owner",
                "assigned_role": "homebase-marketer",
                "handoff_roles": ["homebase-pm"],
                "work_notes": [],
                "resolution_summary": "",
                "created_at": "2026-12-26T00:00:00Z",
                "updated_at": "2026-12-26T00:00:00Z",
                "source_submission_id": None,
            }
        }
    )

    with_note = tickets_cli.add_note_admin(
        db,
        ticket_id="INC-002",
        author="Michael",
        author_role="owner",
        body="Claimed custom slug /in/michael-crespo.",
    )
    assert len(with_note.work_notes) == 1

    updated = tickets_cli.update_status_admin(db, "INC-002", "in_progress")
    assert updated.status == "in_progress"

    resolved = tickets_cli.resolve_ticket_admin(db, "INC-002", "Updated LinkedIn URL in profile.json.")
    assert resolved.status == "resolved"
    assert resolved.resolution_summary == "Updated LinkedIn URL in profile.json."


def test_write_command_fails_gracefully_without_firebase_admin_and_hides_paths(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    secret_path = "/tmp/do-not-print-this-service-account.json"
    monkeypatch.setenv("GOOGLE_APPLICATION_CREDENTIALS", secret_path)
    monkeypatch.setitem(sys.modules, "firebase_admin", None)

    def _raise_missing(name: str) -> Any:
        raise ModuleNotFoundError("No module named 'firebase_admin'")

    monkeypatch.setattr(tickets_cli.importlib, "import_module", _raise_missing)
    code = tickets_cli.main(["seed"])
    assert code == 1
    err = capsys.readouterr().err
    assert "firebase-admin is not installed" in err
    assert secret_path not in err
