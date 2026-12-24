"""Waters // How it all connects — the public company story the kiosk plays."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.database import store
from backend.ira_demo import find_ira_demo_id
from backend.main import app


def test_story_is_public_and_tells_only_what_waters_is() -> None:
    with TestClient(app) as client:
        body = client.get("/api/waters").json()

        assert [c["id"] for c in body["components"]] == ["science", "impact", "technology"]
        assert all(s["url"].startswith("https://") for s in body["sources"])
        assert body["finale"]["line"]


def test_what_and_why_stay_short_enough_for_one_screen() -> None:
    with TestClient(app) as client:
        science, impact, _ = client.get("/api/waters").json()["components"]
        assert len(science["intro"].split()) <= 16
        assert [s["name"] for s in science["steps"]] == ["Separate", "Identify", "Decide"]
        assert len(impact["cards"]) == 4
        assert all(len(x["line"].split()) <= 9 for x in science["steps"] + impact["cards"])


def test_story_carries_no_joiner_data() -> None:
    with TestClient(app) as client:
        text = client.get("/api/waters").text
        assert not [j.name for j in store.list_joiners() if j.name in text]
        assert client.get(f"/api/employee/{find_ira_demo_id()}/waters").status_code == 404


def test_ira_knows_what_waters_is() -> None:
    with TestClient(app) as client:
        sid = find_ira_demo_id()
        turns = client.get(f"/api/chatbot/{sid}", params={"q": "What is Waters?"}).json()["turns"]
        reply = [t for t in turns if t["role"] == "assistant"][-1]["text"]
        assert "life sciences and diagnostics" in reply
        assert "hackathon" not in reply


def test_understand_my_role_uses_the_same_chain() -> None:
    with TestClient(app) as client:
        sid = find_ira_demo_id()
        turns = client.get(f"/api/chatbot/{sid}", params={"q": "What does my role do?"}).json()["turns"]
        reply = [t for t in turns if t["role"] == "assistant"][-1]["text"]
        assert "Data Engineering Intern on the Data Platform team" in reply
        assert "Ava Chen" in reply and "Priya Nair" in reply


def test_every_division_has_the_same_shape() -> None:
    with TestClient(app) as client:
        areas = client.get("/api/waters").json()["components"][2]["universe"]["areas"]
        assert [a["division"] for a in areas] == [
            "Analytical Sciences",
            "Biosciences",
            "Advanced Diagnostics",
            "Materials Sciences",
        ]
        assert len({a["visual"] for a in areas}) == 4
        for area in areas:
            assert area["tagline"] and area["subtitle"] and len(area["steps"]) >= 2
            for step in area["steps"]:
                assert step["title"] and step["heading"] and step["try"]
                assert len(step["text"].split()) <= 32
                films = step.get("films") or area["films"]
                assert films[0]["label"] == "See the instrument"
                assert all(f["track"] and f["what"] for f in films)


def test_visitors_can_become_the_sample_where_one_travels() -> None:
    with TestClient(app) as client:
        areas = client.get("/api/waters").json()["components"][2]["universe"]["areas"]
        become = {
            f["track"]
            for a in areas
            for f in a.get("films", []) + [f for s in a["steps"] for f in s.get("films", [])]
            if f["label"] == "Become the sample"
        }
        assert become == {"ride-lc", "ride-ms", "self-bio", "self-dx"}


def test_story_never_calls_itself_unconfirmed() -> None:
    with TestClient(app) as client:
        assert "pending" not in client.get("/api/waters").text.lower()
