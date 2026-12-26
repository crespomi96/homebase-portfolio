"""CLI for reading and managing Homebase Portfolio tickets in Cloud Firestore.

Read commands (`list`, `get`, `pull`) work with zero credentials via the public
Firestore REST API. Write commands (`seed`, `note`, `status`, `resolve`) use
the standard `firebase-admin` SDK with Application Default Credentials or
`GOOGLE_APPLICATION_CREDENTIALS` and never print or log credential paths/values.
"""

from __future__ import annotations

import argparse
import importlib
import json
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.schemas.ticket import (  # noqa: E402
    TICKET_ID_PATTERN,
    Ticket,
    WorkNote,
)

DEFAULT_PROJECT_ID = "mcrespoportfolio"
DEFAULT_TICKETS_FILE = BACKEND_DIR / "data" / "tickets.json"
DEFAULT_TIMEOUT_SECONDS = 15

_ID_RE = re.compile(TICKET_ID_PATTERN)
_PROJECT_ID_RE = re.compile(r"^[a-z0-9-]+$")
_VALID_ROLES = (
    "homebase-dev",
    "homebase-marketer",
    "homebase-ops",
    "homebase-security",
    "homebase-pm",
    "homebase-tech-writer",
)
_VALID_NOTE_ROLES = (*_VALID_ROLES, "owner")
_VALID_STATUSES = (
    "new",
    "triaged",
    "in_progress",
    "waiting_on_owner",
    "resolved",
)


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def validate_ticket_id(ticket_id: str) -> str:
    if not _ID_RE.fullmatch(ticket_id):
        raise ValueError(f"Invalid ticket ID '{ticket_id}'. Expected letters, numbers, '-' or '_'.")
    return ticket_id


def validate_project_id(project_id: str) -> str:
    if not _PROJECT_ID_RE.fullmatch(project_id):
        raise ValueError(f"Invalid Firebase project ID '{project_id}'.")
    return project_id


def firestore_collection_url(project_id: str) -> str:
    safe_project = validate_project_id(project_id)
    return (
        f"https://firestore.googleapis.com/v1/projects/{safe_project}"
        "/databases/(default)/documents/tickets"
    )


def decode_firestore_value(raw: dict[str, Any]) -> Any:
    """Decode a single Firestore REST typed field value into plain Python data."""
    if "nullValue" in raw:
        return None
    if "booleanValue" in raw:
        return bool(raw["booleanValue"])
    if "integerValue" in raw:
        return int(raw["integerValue"])
    if "doubleValue" in raw:
        return float(raw["doubleValue"])
    if "timestampValue" in raw:
        return str(raw["timestampValue"])
    if "stringValue" in raw:
        return str(raw["stringValue"])
    if "referenceValue" in raw:
        return str(raw["referenceValue"])
    if "bytesValue" in raw:
        return str(raw["bytesValue"])
    if "geoPointValue" in raw:
        point = raw["geoPointValue"]
        return {
            "latitude": point.get("latitude"),
            "longitude": point.get("longitude"),
        }
    if "arrayValue" in raw:
        values = raw["arrayValue"].get("values", [])
        return [decode_firestore_value(entry) for entry in values]
    if "mapValue" in raw:
        fields = raw["mapValue"].get("fields", {})
        return {key: decode_firestore_value(value) for key, value in fields.items()}
    return None


def decode_firestore_document(doc: dict[str, Any]) -> dict[str, Any]:
    """Decode a Firestore REST document object into a flat dict."""
    fields = doc.get("fields", {})
    data = {key: decode_firestore_value(value) for key, value in fields.items()}
    if "id" not in data and isinstance(doc.get("name"), str):
        data["id"] = doc["name"].rsplit("/", 1)[-1]
    return data


def _http_get_json(url: str, timeout: int = DEFAULT_TIMEOUT_SECONDS) -> dict[str, Any]:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        raise ValueError("Refusing to make non-HTTPS request to Firestore REST API.")
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json"},
        method="GET",
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        body = response.read().decode("utf-8")
        return json.loads(body)


def fetch_tickets_rest(
    project_id: str = DEFAULT_PROJECT_ID,
    base_url: str | None = None,
    page_size: int = 100,
) -> list[dict[str, Any]]:
    """Fetch all tickets from the public Firestore REST API, following pagination."""
    endpoint = base_url.rstrip("/") if base_url else firestore_collection_url(project_id)
    documents: list[dict[str, Any]] = []
    page_token: str | None = None

    while True:
        params = {"pageSize": str(page_size)}
        if page_token:
            params["pageToken"] = page_token
        url = f"{endpoint}?{urllib.parse.urlencode(params)}"
        payload = _http_get_json(url)
        for doc in payload.get("documents", []):
            documents.append(decode_firestore_document(doc))
        page_token = payload.get("nextPageToken")
        if not page_token:
            break

    return sorted(documents, key=lambda item: str(item.get("id", "")))


def fetch_ticket_rest(
    ticket_id: str,
    project_id: str = DEFAULT_PROJECT_ID,
    base_url: str | None = None,
) -> dict[str, Any] | None:
    safe_id = validate_ticket_id(ticket_id)
    endpoint = base_url.rstrip("/") if base_url else firestore_collection_url(project_id)
    url = f"{endpoint}/{urllib.parse.quote(safe_id, safe='')}"
    try:
        doc = _http_get_json(url)
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        raise
    return decode_firestore_document(doc)


def filter_tickets(
    tickets: list[dict[str, Any]],
    role: str | None = None,
    status: str | None = None,
    priority: str | None = None,
    include_resolved: bool = True,
) -> list[dict[str, Any]]:
    filtered = tickets
    if role:
        filtered = [t for t in filtered if t.get("assigned_role") == role]
    if status:
        filtered = [t for t in filtered if t.get("status") == status]
    elif not include_resolved:
        filtered = [t for t in filtered if t.get("status") != "resolved"]
    if priority:
        filtered = [t for t in filtered if t.get("priority") == priority]
    return filtered


def format_ticket_table(tickets: list[dict[str, Any]]) -> str:
    if not tickets:
        return "No tickets matched."
    header = f"{'ID':<10} {'PRI':<4} {'STATUS':<18} {'ROLE':<22} TITLE"
    lines = [header, "-" * len(header)]
    for item in tickets:
        lines.append(
            f"{str(item.get('id', '')):<10} "
            f"{str(item.get('priority', '')):<4} "
            f"{str(item.get('status', '')):<18} "
            f"{str(item.get('assigned_role', '')):<22} "
            f"{str(item.get('title', ''))}"
        )
    return "\n".join(lines)


def format_ticket_detail(ticket: dict[str, Any]) -> str:
    lines = [
        f"{ticket.get('id', '')} [{ticket.get('priority', '')}] {ticket.get('title', '')}",
        f"Status: {ticket.get('status', '')} | Role: {ticket.get('assigned_role', '')}",
        f"Category: {ticket.get('category', '')} | Area: {ticket.get('affected_area', '')}",
        f"Handoffs: {', '.join(ticket.get('handoff_roles') or []) or 'none'}",
        "",
        str(ticket.get("description", "")),
    ]
    notes = ticket.get("work_notes") or []
    if notes:
        lines.extend(["", "Work Notes:"])
        for note in notes:
            lines.append(
                f"  - [{note.get('created_at', '')}] "
                f"{note.get('author', '')} ({note.get('author_role', '')}): "
                f"{note.get('body', '')}"
            )
    resolution = ticket.get("resolution_summary") or ""
    if resolution:
        lines.extend(["", f"Resolution: {resolution}"])
    return "\n".join(lines)


def get_firestore_admin_client(project_id: str = DEFAULT_PROJECT_ID) -> Any:
    """Initialize firebase-admin Firestore client without ever logging credential details."""
    safe_project = validate_project_id(project_id)
    try:
        firebase_admin = importlib.import_module("firebase_admin")
        firestore_mod = importlib.import_module("firebase_admin.firestore")
    except ModuleNotFoundError as exc:
        raise RuntimeError(
            "firebase-admin is not installed. Install it in your Python environment "
            "and configure GOOGLE_APPLICATION_CREDENTIALS or ADC to run write commands."
        ) from exc

    if not getattr(firebase_admin, "_apps", None):
        try:
            # Uses GOOGLE_APPLICATION_CREDENTIALS or ADC automatically; never log credential paths.
            firebase_admin.initialize_app(options={"projectId": safe_project})
        except Exception as exc:
            raise RuntimeError(
                "Could not initialize Firebase Admin SDK. Configure "
                "GOOGLE_APPLICATION_CREDENTIALS or Application Default Credentials."
            ) from exc

    return firestore_mod.client()


def seed_tickets(
    db: Any,
    seed_file: Path = DEFAULT_TICKETS_FILE,
    overwrite: bool = False,
) -> dict[str, int]:
    """Idempotently seed validated tickets into Firestore."""
    raw_items = json.loads(seed_file.read_text(encoding="utf-8"))
    validated = [Ticket.model_validate(item) for item in raw_items]
    collection = db.collection("tickets")

    created = 0
    skipped = 0
    updated = 0
    for ticket in validated:
        doc_ref = collection.document(ticket.id)
        snapshot = doc_ref.get()
        payload = ticket.model_dump(mode="json")
        if snapshot.exists:
            if overwrite:
                doc_ref.set(payload)
                updated += 1
            else:
                skipped += 1
        else:
            doc_ref.set(payload)
            created += 1

    return {"created": created, "skipped": skipped, "updated": updated}


def add_note_admin(
    db: Any,
    ticket_id: str,
    author: str,
    author_role: str,
    body: str,
) -> Ticket:
    safe_id = validate_ticket_id(ticket_id)
    doc_ref = db.collection("tickets").document(safe_id)
    snapshot = doc_ref.get()
    if not snapshot.exists:
        raise KeyError(f"Ticket '{safe_id}' not found.")

    ticket = Ticket.model_validate(snapshot.to_dict())
    if len(ticket.work_notes) >= 50:
        raise ValueError("Ticket has reached the maximum of 50 work notes.")

    now = _utc_now_iso()
    note = WorkNote(
        id=f"wn-{uuid4().hex[:8]}",
        author=author.strip(),
        author_role=author_role,  # validated by WorkNote Pydantic model
        body=body.strip(),
        created_at=now,
    )
    updated = Ticket.model_validate(
        {
            **ticket.model_dump(mode="json"),
            "work_notes": [*[n.model_dump(mode="json") for n in ticket.work_notes], note.model_dump(mode="json")],
            "updated_at": now,
        }
    )
    doc_ref.set(updated.model_dump(mode="json"))
    return updated


def update_status_admin(
    db: Any,
    ticket_id: str,
    new_status: str,
) -> Ticket:
    safe_id = validate_ticket_id(ticket_id)
    doc_ref = db.collection("tickets").document(safe_id)
    snapshot = doc_ref.get()
    if not snapshot.exists:
        raise KeyError(f"Ticket '{safe_id}' not found.")

    ticket = Ticket.model_validate(snapshot.to_dict())
    updated = Ticket.model_validate(
        {
            **ticket.model_dump(mode="json"),
            "status": new_status,
            "updated_at": _utc_now_iso(),
        }
    )
    doc_ref.set(updated.model_dump(mode="json"))
    return updated


def resolve_ticket_admin(
    db: Any,
    ticket_id: str,
    summary: str,
) -> Ticket:
    safe_id = validate_ticket_id(ticket_id)
    doc_ref = db.collection("tickets").document(safe_id)
    snapshot = doc_ref.get()
    if not snapshot.exists:
        raise KeyError(f"Ticket '{safe_id}' not found.")

    ticket = Ticket.model_validate(snapshot.to_dict())
    updated = Ticket.model_validate(
        {
            **ticket.model_dump(mode="json"),
            "status": "resolved",
            "resolution_summary": summary.strip(),
            "updated_at": _utc_now_iso(),
        }
    )
    doc_ref.set(updated.model_dump(mode="json"))
    return updated


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Homebase Portfolio Tickets CLI")
    parser.add_argument(
        "--project-id",
        default=DEFAULT_PROJECT_ID,
        help="Firebase project ID (default: mcrespoportfolio).",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    list_cmd = sub.add_parser("list", help="List tickets via public Firestore REST API")
    list_cmd.add_argument("--role", choices=_VALID_ROLES)
    list_cmd.add_argument("--status", choices=_VALID_STATUSES)
    list_cmd.add_argument("--priority", choices=("P1", "P2", "P3", "P4"))
    list_cmd.add_argument("--json", action="store_true", dest="as_json")

    get_cmd = sub.add_parser("get", help="Get a single ticket by ID via REST API")
    get_cmd.add_argument("ticket_id")
    get_cmd.add_argument("--json", action="store_true", dest="as_json")

    pull_cmd = sub.add_parser("pull", help="Pull open tickets assigned to a Homebase role")
    pull_cmd.add_argument("--role", required=True, choices=_VALID_ROLES)
    pull_cmd.add_argument("--include-resolved", action="store_true")
    pull_cmd.add_argument("--json", action="store_true", dest="as_json")

    seed_cmd = sub.add_parser("seed", help="Idempotently seed tickets.json via firebase-admin")
    seed_cmd.add_argument("--file", type=Path, default=DEFAULT_TICKETS_FILE)
    seed_cmd.add_argument("--overwrite", action="store_true")

    note_cmd = sub.add_parser("note", help="Append a work note via firebase-admin")
    note_cmd.add_argument("ticket_id")
    note_cmd.add_argument("--author", required=True)
    note_cmd.add_argument("--role", required=True, choices=_VALID_NOTE_ROLES)
    note_cmd.add_argument("--body", required=True)

    status_cmd = sub.add_parser("status", help="Update ticket status via firebase-admin")
    status_cmd.add_argument("ticket_id")
    status_cmd.add_argument("new_status", choices=_VALID_STATUSES)

    resolve_cmd = sub.add_parser("resolve", help="Resolve a ticket with a summary via firebase-admin")
    resolve_cmd.add_argument("ticket_id")
    resolve_cmd.add_argument("--summary", required=True)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        if args.command == "list":
            tickets = fetch_tickets_rest(project_id=args.project_id)
            filtered = filter_tickets(
                tickets,
                role=args.role,
                status=args.status,
                priority=args.priority,
            )
            if args.as_json:
                print(json.dumps(filtered, indent=2))
            else:
                print(format_ticket_table(filtered))
            return 0

        if args.command == "get":
            ticket = fetch_ticket_rest(args.ticket_id, project_id=args.project_id)
            if ticket is None:
                print(f"Ticket '{args.ticket_id}' not found.", file=sys.stderr)
                return 1
            if args.as_json:
                print(json.dumps(ticket, indent=2))
            else:
                print(format_ticket_detail(ticket))
            return 0

        if args.command == "pull":
            tickets = fetch_tickets_rest(project_id=args.project_id)
            pulled = filter_tickets(
                tickets,
                role=args.role,
                include_resolved=args.include_resolved,
            )
            if args.as_json:
                print(json.dumps(pulled, indent=2))
            else:
                print(format_ticket_table(pulled))
            return 0

        db = get_firestore_admin_client(project_id=args.project_id)

        if args.command == "seed":
            result = seed_tickets(db, seed_file=args.file, overwrite=args.overwrite)
            print(
                f"Seed complete: {result['created']} created, "
                f"{result['skipped']} skipped, {result['updated']} updated."
            )
            return 0

        if args.command == "note":
            updated = add_note_admin(
                db,
                ticket_id=args.ticket_id,
                author=args.author,
                author_role=args.role,
                body=args.body,
            )
            print(f"Added work note to {updated.id} (total notes: {len(updated.work_notes)}).")
            return 0

        if args.command == "status":
            updated = update_status_admin(db, ticket_id=args.ticket_id, new_status=args.new_status)
            print(f"Updated {updated.id} status to '{updated.status}'.")
            return 0

        if args.command == "resolve":
            updated = resolve_ticket_admin(db, ticket_id=args.ticket_id, summary=args.summary)
            print(f"Resolved {updated.id}.")
            return 0

    except (ValueError, KeyError, RuntimeError, urllib.error.URLError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
