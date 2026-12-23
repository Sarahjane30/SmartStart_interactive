"""Employee portal + Waters-only frontend tests."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.main import app


def test_employee_workspace_consult_and_team():
    """Workspace API still serves IRA / data consumers even though the web UI is Waters-only."""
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


def test_employee_frontend_is_waters_only():
    with TestClient(app) as client:
        portal = client.get("/")
        assert portal.status_code == 200
        assert "employee-select" in portal.text
        assert "Explore What is Waters?" in portal.text
        assert "Command Center" not in portal.text

        page = client.get("/employee")
        assert page.status_code == 200
        assert "What is Waters?" in page.text
        assert 'id="wm"' in page.text
        assert "waters-machine.js" in page.text
        assert "sign-out-btn" in page.text
        assert 'data-tab="learning"' not in page.text
        assert 'data-tab="ask"' not in page.text
        assert 'data-tab="people"' not in page.text
        assert 'data-tab="team"' not in page.text
        assert "feedback-form" not in page.text
        assert "chat-form" not in page.text

        js = client.get("/static/employee.js")
        assert js.status_code == 200
        assert "requireEmployeeSession" in js.text
        assert "watersMachine" in js.text
        assert "openWaters" in js.text
        assert "/api/learningtrack/" not in js.text
        assert "/api/chatbot/" not in js.text
        assert "loadWorkspace" not in js.text
