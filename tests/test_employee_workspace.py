"""Workspace API and kiosk frontend tests."""

from __future__ import annotations

import re

from fastapi.testclient import TestClient

from backend.main import app
from ira.client import SmartStartClient


def test_employee_workspace_consult_and_team():
    """Workspace API still serves IRA / data consumers even though the web UI is the Waters kiosk."""
    with TestClient(app) as client:
        joiners = client.get("/api/joiners").json()
        intern = next(j for j in joiners if j["role_type"] == "INTERN")
        fte = next(j for j in joiners if j["role_type"] == "FTE")

        ws = client.get(f"/api/employee/{intern['id']}/workspace")
        assert ws.status_code == 200
        body = ws.json()
        assert body["synthetic"] is True
        assert body["role_type"] == "INTERN"
        assert body["department"] == intern["department"]
        assert len(body["consult"]) >= 4
        roles = {c["role_label"] for c in body["consult"]}
        assert any("Mentor" in r for r in roles)
        assert any("HR" in r for r in roles)
        assert any("IT" in r for r in roles)
        assert len(body["team"]) >= 1
        assert any(m["is_self"] for m in body["team"])

        assert client.get(f"/api/employee/{intern['id']}/workspace").json() == body

        fte_ws = client.get(f"/api/employee/{fte['id']}/workspace").json()
        assert fte_ws["role_type"] == "FTE"
        assert any("buddy" in c["role_label"].lower() for c in fte_ws["consult"])

        assert client.get("/api/employee/SYN-J-MISSING/workspace").status_code == 404


def test_front_page_is_the_kiosk_and_needs_no_sign_in():
    with TestClient(app) as client:
        page = client.get("/")
        assert page.status_code == 200
        assert 'id="attract"' in page.text and 'id="wm"' in page.text
        assert "employee-select" not in page.text
        assert "/ira/sign-in" not in page.text
        assert client.get("/employee").status_code == 404


def test_kiosk_works_without_the_internet():
    """Every asset the page and its stylesheets load is served by this app."""
    with TestClient(app) as client:
        page = client.get("/").text
        assets = [a for a in re.findall(r'(?:src|href)="([^"]+)"', page) if a != "data:,"]
        assert assets
        for sheet in [a for a in assets if ".css" in a]:
            assets += re.findall(r"url\((/[^)]+|https?:[^)]+)\)", client.get(sheet).text)
        for asset in assets:
            assert asset.startswith("/static/"), asset
            assert client.get(asset).status_code == 200, asset


def test_ira_desktop_keeps_its_sign_in_page():
    with TestClient(app) as client:
        assert SmartStartClient(base_url="http://kiosk").sign_in_url() == "http://kiosk/ira/sign-in"
        page = client.get("/ira/sign-in")
        assert page.status_code == 200
        assert "employee-select" in page.text
        assert "/api/ira/session" in client.get("/static/ira-sign-in.js").text
