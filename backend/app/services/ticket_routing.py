"""Deterministic auto-triage routing matrix for Homebase IT tickets.

Keep keywords, tie-breaker order, normalization, and reason templates strictly
aligned with frontend/src/app/core/services/ticket-routing.service.ts.
"""

import re
from app.schemas.ticket import (
    ROLE_DISPLAY_LABELS,
    ROLE_PRIORITY_ORDER,
    HomebaseRole,
    TicketAffectedArea,
    TicketCategory,
    TicketRouteDecision,
)

_NON_ALNUM_RE = re.compile(r"[^a-z0-9]+")

ROLE_KEYWORDS: dict[HomebaseRole, tuple[str, ...]] = {
    "homebase-security": (
        "security",
        "xss",
        "csrf",
        "cors",
        "csp",
        "rbac",
        "firestore rules",
        "security rules",
        "authentication",
        "authorization",
        "oauth",
        "sso",
        "jwt",
        "secret",
        "secrets",
        "credential",
        "credentials",
        "injection",
        "vulnerability",
        "privilege",
        "owasp",
        "security headers",
        "innerhtml",
        "bypass",
        "lockout",
        "permission",
        "permissions",
    ),
    "homebase-ops": (
        "deploy",
        "deployment",
        "ci cd",
        "github actions",
        "ci workflow",
        "ci pipeline",
        "firebase hosting",
        "cloud run",
        "dependabot",
        "staging",
        "release",
        "rollback",
        "dns",
        "ssl",
        "domain",
        "hosting",
        "build failed",
    ),
    "homebase-marketer": (
        "copy",
        "copywriting",
        "wording",
        "messaging",
        "headline",
        "tagline",
        "bio",
        "linkedin",
        "recruiter",
        "hiring manager",
        "tone",
        "em dash",
        "branding",
        "cta",
        "phrasing",
        "typo",
        "spelling",
        "grammar",
    ),
    "homebase-tech-writer": (
        "readme",
        "documentation",
        "docs",
        "mermaid",
        "diagram",
        "data flow",
        "walkthrough",
        "guide",
        "small business overview",
        "architecture doc",
        "table of contents",
    ),
    "homebase-pm": (
        "roadmap priority",
        "milestone",
        "scope",
        "iteration",
        "project timeline",
        "decision log",
        "prioritize",
        "prioritization",
        "backlog",
        "sprint",
        "handoff",
    ),
    "homebase-dev": (
        "angular",
        "fastapi",
        "pydantic",
        "typescript",
        "python",
        "css",
        "html",
        "component",
        "route",
        "routing",
        "routerlink",
        "api",
        "endpoint",
        "schema",
        "test",
        "pytest",
        "vitest",
        "animation",
        "transition",
        "cache",
        "caching",
        "layout",
        "responsive",
        "mobile",
        "dark mode",
        "theme",
        "drag and drop",
        "button",
        "drawer",
        "modal",
        "form",
        "bug",
        "error",
        "crash",
        "broken",
        "console",
        "signal",
    ),
}

_CATEGORY_DIRECT_MATCH: dict[TicketCategory, HomebaseRole] = {
    "security": "homebase-security",
    "ops": "homebase-ops",
    "copy": "homebase-marketer",
    "docs": "homebase-tech-writer",
    "planning": "homebase-pm",
}

_AREA_FALLBACK: dict[TicketAffectedArea, HomebaseRole] = {
    "infrastructure": "homebase-ops",
    "docs": "homebase-tech-writer",
    "profile": "homebase-marketer",
}

_MARKETER_DEV_HANDOFF_AREAS = frozenset(
    {"home", "about", "navigation", "projects", "tickets", "sitewide"}
)
_SECURITY_DEV_HANDOFF_AREAS = frozenset(
    {"backend", "tickets", "infrastructure", "projects", "sitewide"}
)


def normalize_routing_text(title: str, description: str) -> str:
    combined = f"{title} {description}".lower()
    cleaned = _NON_ALNUM_RE.sub(" ", combined).strip()
    return f" {cleaned} " if cleaned else " "


def find_keyword_matches(title: str, description: str) -> dict[HomebaseRole, list[str]]:
    padded = normalize_routing_text(title, description)
    return {
        role: [kw for kw in ROLE_KEYWORDS[role] if f" {kw} " in padded]
        for role in ROLE_PRIORITY_ORDER
    }


def _compute_handoff_roles(
    assigned_role: HomebaseRole,
    affected_area: TicketAffectedArea,
    matches: dict[HomebaseRole, list[str]],
) -> list[HomebaseRole]:
    candidates: set[HomebaseRole] = {
        role for role in ROLE_PRIORITY_ORDER if role != assigned_role and matches[role]
    }
    if assigned_role == "homebase-marketer" and affected_area in _MARKETER_DEV_HANDOFF_AREAS:
        candidates.add("homebase-dev")
    if assigned_role == "homebase-security" and affected_area in _SECURITY_DEV_HANDOFF_AREAS:
        candidates.add("homebase-dev")

    return [role for role in ROLE_PRIORITY_ORDER if role in candidates][:3]


def route_ticket(
    category: TicketCategory,
    affected_area: TicketAffectedArea,
    title: str,
    description: str,
) -> TicketRouteDecision:
    matches = find_keyword_matches(title, description)

    # Step 1: Explicit category direct match
    if category in _CATEGORY_DIRECT_MATCH:
        assigned = _CATEGORY_DIRECT_MATCH[category]
        label = ROLE_DISPLAY_LABELS[assigned]
        reason = f"Routed to {label} ({assigned}): category is '{category}'."
    # Step 2: Security keyword override for bug/ux/feature
    elif matches["homebase-security"]:
        assigned = "homebase-security"
        top = ", ".join(matches[assigned][:3])
        reason = (
            f"Routed to Cybersecurity (homebase-security): "
            f"security keyword override matched {top}."
        )
    else:
        # Step 3: Highest keyword score, breaking ties by ROLE_PRIORITY_ORDER
        best_role: HomebaseRole | None = None
        best_score = 0
        for role in ROLE_PRIORITY_ORDER:
            score = len(matches[role])
            if score > best_score:
                best_role = role
                best_score = score

        if best_role is not None and best_score > 0:
            assigned = best_role
            label = ROLE_DISPLAY_LABELS[assigned]
            top = ", ".join(matches[assigned][:3])
            reason = (
                f"Routed to {label} ({assigned}): "
                f"matched {best_score} keyword(s) ({top})."
            )
        else:
            # Step 4: Affected area fallback
            assigned = _AREA_FALLBACK.get(affected_area, "homebase-dev")
            label = ROLE_DISPLAY_LABELS[assigned]
            reason = (
                f"Routed to {label} ({assigned}): "
                f"default owner for affected area '{affected_area}'."
            )

    handoff_roles = _compute_handoff_roles(assigned, affected_area, matches)
    non_empty_matches = {role: kws for role, kws in matches.items() if kws}

    return TicketRouteDecision(
        assigned_role=assigned,
        assigned_role_label=ROLE_DISPLAY_LABELS[assigned],
        handoff_roles=handoff_roles,
        reason=reason,
        matched_keywords=non_empty_matches,
    )
