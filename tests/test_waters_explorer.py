"""Waters // How it all connects — the public company story the kiosk plays."""

from __future__ import annotations

from fastapi.testclient import TestClient

from backend.database import store
from backend.ira_demo import find_ira_demo_id
from backend.main import app


def test_story_is_public_and_needs_no_visitor() -> None:
    with TestClient(app) as client:
        body = client.get("/api/waters").json()

        ids = [c["id"] for c in body["components"]]
        assert ids == ["science", "impact", "technology", "world", "people", "you"]
        assert body["company"]["colleagues"] == "~16,000"
        assert all(s["url"].startswith("https://") for s in body["sources"])

        tech = body["components"][2]
        assert [c["steps"] for c in tech["chambers"]] == [
            ["Separate", "Analyze", "Understand"],
            ["Identify", "Measure", "Understand"],
        ]
        assert all(c["simple"] and c["deeper"] for c in tech["chambers"])
        assert [b["division"] for b in tech["beyond"]] == ["Biosciences", "Advanced Diagnostics", "Materials Sciences"]

        divs = body["company"]["divisions"]
        assert [d["name"] for d in divs] == ["Analytical Sciences", "Biosciences", "Advanced Diagnostics", "Materials Sciences"]
        assert all(d["how"] and d["example"] and len(d["tech"]) >= 4 and d["used"] for d in divs)
        names = {d["name"] for d in divs}
        impact = body["components"][1]
        assert all(set(a["divisions"]) <= names for a in impact["areas"] + impact["more"])

        world = body["components"][3]
        assert [s["name"] for s in world["sites"] if s.get("hq")] == ["Milford"]


def test_story_ends_with_a_choice_from_each_division() -> None:
    with TestClient(app) as client:
        body = client.get("/api/waters").json()
        you = body["components"][5]
        divisions = [d["name"] for d in body["company"]["divisions"]]
        assert [c["division"] for c in you["choices"]] == divisions
        for c in you["choices"]:
            assert c["name"] and c["line"]
            assert [link["level"] for link in c["chain"]] == ["Company", "Division", "The science", "What it checks", "You"]
            assert c["chain"][0]["name"] == "Waters" and c["chain"][1]["name"] == c["division"]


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


def test_technology_universe_is_labelled_and_grounded() -> None:
    with TestClient(app) as client:
        story = client.get("/api/waters").json()
        tech = story["components"][2]
        assert tech["index"] == "03"
        uni = tech["universe"]
        names = {d["name"] for d in story["company"]["divisions"]}
        assert [a["division"] for a in uni["areas"]] == [
            "Analytical Sciences",
            "Biosciences",
            "Advanced Diagnostics",
            "Materials Sciences",
        ]
        assert {a["division"] for a in uni["areas"]} <= names
        assert len({a["visual"] for a in uni["areas"]}) == 4
        assert uni["title"] == "Explore the science"
        assert [a["subtitle"] for a in uni["areas"]] == [
            "Separation, detection and analysis",
            "Cells, molecular biology and flow cytometry",
            "Infection testing and diagnostics",
            "Characterising materials and their properties",
        ]
        assert uni["areas"][1]["tagline"] == "Understanding the complexity of life, one cell at a time."
        assert all(a["tagline"] for a in uni["areas"])
        assert set(uni["legend"]) == {"simulation", "labels", "products", "short"}
        analytical = uni["areas"][0]
        assert analytical["experience"] == "available"
        assert {(j["track"], j["kind"]) for j in analytical["journeys"]} == {
            ("observe", "lc"),
            ("observe", "ms"),
            ("ride", "lc"),
            ("ride", "ms"),
        }
        for area in uni["areas"][1:]:
            assert area["experience"] == "available" and len(area["steps"]) == 3
            for step in area["steps"]:
                assert step["id"] and step["title"] and step["heading"] and step["text"] and step["try"]
        assert "Biosciences" in uni["areas"][2]["note"]
        for d in story["company"]["divisions"]:
            assert d["label_status"] == "pending"
            for t in d["tech"]:
                assert t["status"] == "pending"
                assert t["source"].startswith("https://")
