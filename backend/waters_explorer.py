"""What is Waters? — content for the conference kiosk.

A visitor meets three chapters in a fixed order: the introduction (which plays by itself),
what Waters does and why it matters, then the science. Company facts come only from public
Waters sources (listed in SOURCES).
"""

from __future__ import annotations

from backend.models import Joiner, RoleType
from backend.team_directory import _DEFAULT, _TEAMS
from backend.waters_divisions import DIVISION_SOURCES, UNIVERSE

SOURCES = (
    {
        "label": "Waters completes combination with BD's Biosciences & Diagnostic Solutions (Feb 2026)",
        "url": "https://www.prnewswire.com/news-releases/waters-completes-combination-with-bds-biosciences--diagnostic-solutions-businesses-302682583.html",
    },
    {
        "label": "waters.com — Advancing biosciences, diagnostics & analytical science",
        "url": "https://www.waters.com/nextgen/us/en/c/promo/combination.html",
    },
    *DIVISION_SOURCES,
)

SCIENCE = {
    "id": "science",
    "headline": ["What does", "Waters do?"],
    "intro": "Waters makes the instruments and software that show scientists what's inside a sample.",
    "steps": [
        {"name": "Separate", "line": "Pull a mixture apart."},
        {"name": "Identify", "line": "Find out what each part is."},
        {"name": "Decide", "line": "Turn signals into answers."},
    ],
}

IMPACT = {
    "id": "impact",
    "headline": ["Why does", "it matter?"],
    "cards": [
        {"name": "Medicines", "line": "Checked for purity and the right dose."},
        {"name": "Food & water", "line": "Screened for what you can't see or taste."},
        {"name": "Diagnostics", "line": "Infections and diseases found sooner."},
        {"name": "Antibiotics", "line": "Matched to the infection they can stop."},
    ],
    "closing": ["It's not just measurement.", "It's better decisions."],
}

TECHNOLOGY = {"id": "technology", "universe": UNIVERSE}

FINALE = {
    "line": "Now you know what's inside.",
    "sub": "Every day, labs around the world use Waters technology to answer that same question.",
}


_BUSINESS_AREA = {
    "Engineering": "Technology & Product Development",
    "Product": "Technology & Product Development",
    "Data Science": "Data & Analytics",
    "Data Engineering": "Data & Analytics",
    "IT Infrastructure": "Information Technology",
    "Security": "Information Technology",
    "Human Resources": "People & Culture",
    "Finance": "Business Operations",
    "Operations": "Business Operations",
    "Marketing": "Commercial",
    "Sales": "Commercial",
}

def your_place(j: Joiner) -> dict:
    """Where a joiner sits in the company, for IRA's personal context."""
    return {
        "role_title": f"{j.department} {'Intern' if j.role_type == RoleType.INTERN else 'Associate'}",
        "team": _TEAMS.get(j.department, _DEFAULT)[0],
        "business_area": _BUSINESS_AREA.get(j.department, "Business Operations"),
    }


def build() -> dict:
    return {
        "components": [SCIENCE, IMPACT, TECHNOLOGY],
        "finale": FINALE,
        "sources": list(SOURCES),
    }
