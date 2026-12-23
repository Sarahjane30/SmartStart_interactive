"""Questions IRA couldn't answer, and thumbs up / down on answers, routed to source owners."""

import os

import pytest
from fastapi.testclient import TestClient

from backend import knowledge_insights as ki
from backend import knowledge_sources as ks
from backend.main import app


@pytest.fixture(autouse=True)
def fresh_stores(tmp_path):
    old_kb = os.environ.get("SMARTSTART_KB_STORE", "")
    old_in = os.environ.get("SMARTSTART_KB_INSIGHTS", "")
    ks.reset(str(tmp_path / "kb.json"))
    ki.reset(str(tmp_path / "insights.json"))
    yield
    ks.reset(old_kb)
    ki.reset(old_in)


def _ira(client, q):
    jid = client.get("/api/ira/employees").json()["employees"][0]["id"]
    return client.get(f"/api/chatbot/{jid}", params={"q": q}).json()["turns"][-1]


def _team(view, name):
    return next((t for t in view["teams"] if t["team"] == name), None)


def test_refusals_are_grouped_and_routed_to_the_closest_owner():
    with TestClient(app) as client:
        assert _ira(client, "Is there a gym in the office?")["grounding"]["answer_id"]
        _ira(client, "is there a gym at the office")
        view = ki.overview("OPS")
        work = _team(view, "Workplace")
        assert work and work["mine"] and len(work["gaps"]) == 1
        gap = work["gaps"][0]
        assert gap["count"] == 2 and gap["refused"] == 2
        assert gap["question"] == "Is there a gym in the office?" and gap["variants"] == ["is there a gym at the office"]
        assert gap["closest"]["owner"] == "Workplace Services"
        assert gap["audiences"][0]["id"] == "EMPLOYEE" and gap["assistants"] == ["IRA"]

        with pytest.raises(PermissionError):
            ki.dismiss_gap(gap["id"], role="HR", user="Jordan Hale")
        r = ki.dismiss_gap(gap["id"], role="OPS", user="Sam Ortiz", note="No gym on site")
        assert r["status"] == "dismissed"
        view = ki.overview("OPS")
        assert _team(view, "Workplace") is None
        assert view["closed_gaps"][0]["resolution"]["note"] == "No gym on site"


def test_weak_answers_are_logged_via_ira_only():
    with TestClient(app) as client:
        from backend import grounded

        # Direct grounded calls do not write insight gaps — only the IRA hook does.
        assert grounded.answer("Is there a gym in the office?", "EMPLOYEE")["grounded"] is False
        assert ki.overview("OPS")["counts"]["gaps"] == 0

        turn = _ira(client, "What is the notice period?")
        assert turn["grounding"]["grounded"] and turn["grounding"]["strength"] == "weak"
        gap = _team(ki.overview("OPS"), "HR")["gaps"][0]
        assert gap["weak"] == 1 and gap["refused"] == 0

        _ira(client, "What is the daily meal limit when travelling?")
        assert ki.overview("OPS")["counts"]["gaps"] == 1


def test_a_new_approved_source_closes_the_gap():
    with TestClient(app) as client:
        _ira(client, "Is there a gym in the office?")
        d = ks.save_draft(None, {
            "title": "Office gym", "owner": "Workplace Services", "category": "Workplace",
            "audience": ["EMPLOYEE"], "keywords": ["gym", "fitness"],
            "body": "## Gym access\nThere is a gym in the office on level 2, open 7am to 9pm for every employee with a badge.",
        }, role="HR", user="Jordan Hale")
        assert ki.overview("OPS")["counts"]["gaps"] == 1
        ks.approve(d["id"], role="OPS", user="Sam Ortiz")
        view = ki.overview("OPS")
        assert view["counts"]["gaps"] == 0 and view["counts"]["answered"] == 1
        assert view["closed_gaps"][0]["resolution"]["title"] == "Office gym"


def test_thumbs_down_becomes_a_review_task_for_the_source_owner():
    with TestClient(app) as client:
        turn = _ira(client, "What's the daily meal limit when travelling?")
        aid = turn["grounding"]["answer_id"]
        r = client.post(f"/api/answers/{aid}/feedback", json={"vote": "down", "reason": "out_of_date", "comment": "It's 2,000 now"})
        assert r.status_code == 200 and r.json()["routed_to"] == ["Finance Operations"]

        task = _team(ki.overview("OPS"), "Finance")["reviews"][0]
        assert task["title"] == "Travel & Expense Policy" and task["reasons"][0]["id"] == "out_of_date"
        assert task["flags"][0]["comment"] == "It's 2,000 now" and task["flags"][0]["section"] == "Daily meal limits"
        sid = task["source_id"]
        fb = ki.source_feedback(sid)
        assert fb["not_helpful"] == 1 and fb["review"]["id"] == task["id"]
        with pytest.raises(PermissionError):
            ki.resolve_review(task["id"], role="HR", user="Jordan Hale")

        # Changing your mind withdraws the flag.
        client.post(f"/api/answers/{aid}/feedback", json={"vote": "up"})
        assert ki.overview("OPS")["counts"]["reviews"] == 0
        fb = ki.source_feedback(sid)
        assert fb == {**fb, "helpful": 1, "not_helpful": 0, "review": None}

        # A new approved version closes the task by itself.
        client.post(f"/api/answers/{aid}/feedback", json={"vote": "down", "reason": "out_of_date"})
        detail = ks.detail(sid)
        body = detail["approved"]["body"].replace("1,500 INR", "2,000 INR")
        live = detail["approved"]
        ks.save_draft(sid, {
            **{k: live[k] for k in ("title", "category", "owner", "audience", "keywords", "actions")}, "body": body,
        }, role="HR", user="Jordan Hale")
        ks.approve(sid, role="OPS", user="Sam Ortiz")
        view = ki.overview("OPS")
        assert view["counts"]["reviews"] == 0
        assert view["closed_reviews"][0]["resolution"]["note"] == "Updated to version 2."


def test_thumbs_down_on_a_refusal_marks_the_gap_as_wanted():
    with TestClient(app) as client:
        aid = _ira(client, "Is there a gym in the office?")["grounding"]["answer_id"]
        out = client.post(f"/api/answers/{aid}/feedback", json={"vote": "down", "reason": "missing"}).json()
        assert out["routed_to"] == ["Workplace Services"]
        gap = _team(ki.overview("OPS"), "Workplace")["gaps"][0]
        assert gap["flagged"] == 1


def test_small_talk_is_answered_not_refused_or_logged():
    with TestClient(app) as client:
        for q in ("hello", "Hi!", "how are you?", "thanks", "ok", "bye"):
            turn = _ira(client, q)
            assert "won't guess" not in turn["text"] and turn["grounding"] is None, q
        assert ki.overview("OPS")["counts"]["gaps"] == 0
