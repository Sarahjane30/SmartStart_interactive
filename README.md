# SmartStart

**SmartStart** is an intelligent employee experience platform that combines onboarding
orchestration, enterprise navigation, personalized guidance, and predictive readiness.

All data is **100% synthetic** — no real PII, production logs, or live HR/IT systems.

**IRA** is the employee’s always-available AI companion. It helps answer:

1. **WHAT?** — What’s this application / term?
2. **WHERE?** — Where do I do this?
3. **WHO?** — Who can help me?
4. **WHAT NEXT?** — What should I do now?
5. **WHY?** — Why am I blocked?
6. **WHAT IF?** — What happens if this isn’t completed?

IRA reasons across personal onboarding context + a governed synthetic knowledge layer
(apps, teams, processes, docs) and cross-system sandbox signals (iCIMS / ServiceNow / Jira).
It recommends and navigates — humans keep approvals and production changes.

## Companion systems (separate websites)

| App | Port | Start |
|-----|------|-------|
| **SmartStart** (this app) | `8000` | `uvicorn backend.main:app --reload --port 8000` |
| **Mock iCIMS** (standalone HR/ATS) | `8100` | `uvicorn icims.backend.main:app --reload --port 8100` |
| **Mock ServiceNow** (standalone ITSM) | `8200` | `uvicorn servicenow.backend.main:app --reload --port 8200` |
| **Mock Jira** (standalone boards) | `8300` | `uvicorn jira.backend.main:app --reload --port 8300` |
| **Waters Welcome** (standalone pre-boarding, Day-1 pack) | `8500` | `uvicorn preboarding.backend.main:app --reload --port 8500` |
| **IRA** (desktop companion — not a website) | — | See [`ira/README.md`](ira/README.md) — Windows: `git checkout cursor/ira-desktop-companion-76dd` then `python -m pip install -e ".[ira]"` and `python -m ira` |

See [`icims/README.md`](icims/README.md), [`servicenow/README.md`](servicenow/README.md), [`jira/README.md`](jira/README.md), [`ira/README.md`](ira/README.md).

**IRA** is an independent PySide6 companion for enterprise navigation + personal
onboarding guidance. It calls SmartStart `/api/ira/*` only — it does **not** replace
enterprise systems or take production actions.

Demo logins: iCIMS `hr.demo` / `hr-demo-2026` · ServiceNow `it.demo` / `it-demo-2026` · Jira `mgr.demo` / `mgr-demo-2026`.

## Layers

| Layer | Status | Role |
|------:|:------:|------|
| **1** | Done | Synthetic data + 5-stage state engine |
| **3** | Done | Employee Experience (Intern / FTE workspace) |
| **4** | Done | IRA intelligence (knowledge · context · action · predictive · orchestration) |
| **IRA desktop** | Done | Independent PySide6 companion over `/api/ira/*` |

### State machine

`OFFER_ACCEPTED` → `DOCS_SUBMITTED` → `IT_PROVISIONED` → `DAY1_ORIENTED` → `PROJECT_READY`

## Quick start

```bash
python -m pip install -e ".[dev]"
uvicorn backend.main:app --reload --port 8000
```

- **Portal (start here):** http://127.0.0.1:8000/ — pick a synthetic Intern or FTE
- **Employee Experience:** http://127.0.0.1:8000/employee (after picking a profile)
- API docs: http://127.0.0.1:8000/docs

Each joiner has their own mentor and personal workspace. There is no employer Command Center in this app.

## Layer 4 API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/chatbot/{id}` | IRA — synthetic onboarding FAQ (`?q=` optional) |
| GET | `/api/predict/{id}` | Seed-stable SLA / onboarding risk scores |
| GET | `/api/recommendations/{id}` | Adaptive learning suggestions by role + progress |

## Layer 3 API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/employee/{id}` | Detailed synthetic joiner profile |
| GET | `/api/learningtrack/{id}` | Role-specific learning modules |
| GET | `/api/notifications/{id}` | Synthetic onboarding notifications |
| POST | `/api/feedback` | Submit synthetic onboarding-step feedback |
| GET | `/api/employee/{id}/workspace` | Consult network + department team roster |

**Role differentiation:** Interns get mentor-focused modules (e.g. Git Basics); FTEs get department + project-readiness tasks.

## Layer 1 API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/joiners` | Synthetic roster for the sign-in picker |
| GET | `/api/joiners/{id}` | Joiner detail + documents + IT ticket |
| GET | `/api/metrics/summary` | Cohort aggregates |
| POST | `/api/admin/regenerate` | Rebuild the in-memory cohort (demo) |

## Project layout

```text
backend/
  main.py                 # FastAPI app (employee + IRA APIs)
  chatbot.py              # IRA — rule-based synthetic FAQ companion
  predictor.py            # Seed-stable SLA risk scores
  recommender.py          # Adaptive learning suggestions
  models.py               # Pydantic schemas
  synthetic_engine.py     # Faker cohort generator
  database.py             # In-memory store
  employee_experience.py  # Profile / learning / notifications / feedback
  intelligence.py         # Blockers, briefing, next actions for IRA
  knowledge_sources.py    # Approved sources IRA answers from
frontend/
  portal.html             # Sign-in picker
  employee.html           # Employee Experience UI
  style.css
  employee.js             # Employee dashboard Fetch UI
  ira-globe.js            # Particle globe for IRA chat
tests/
```

## Tests

```bash
pytest
```
