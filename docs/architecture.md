# SmartStart architecture

## Product

SmartStart is an **employee onboarding experience** sandbox for Interns and FTEs.
Every record is synthetic so the joiner workspace and IRA can be built without real PII.

## Layer 1 — Synthetic data & state engine

**Owns:** generation + serving of synthetic joiner state.

**Systems simulated**
- iCIMS → joiner identity, offer acceptance, document packet
- ServiceNow → laptop/software ticket + SLA lead time
- Jira → mentor, learning track, assigned tasks

**State machine**
`OFFER_ACCEPTED` → `DOCS_SUBMITTED` → `IT_PROVISIONED` → `DAY1_ORIENTED` → `PROJECT_READY`

**Invariants**
1. Every record is `synthetic=true` with `SYN-J-*` / `SYN-IT-*` IDs and `@synthetic.smartstart.example` emails.
2. Fixed seed ⇒ reproducible cohort (including timestamps).
3. No network calls to real HR/IT systems.

## Layer 3 — Employee Experience

**Owns:** Intern/FTE workspace API + vanilla HTML/CSS/JS UI.

**Endpoints**
- `GET /api/employee/{id}` — profile + next action
- `GET /api/learningtrack/{id}` — role-specific modules
- `GET /api/notifications/{id}` — onboarding notifications
- `GET /api/employee/{id}/workspace` — consult network + team
- `POST /api/feedback` — step feedback

**UI:** portal sign-in → employee workspace (Home · Learning · IRA · People · Team · Feedback).

## Layer 4 — IRA intelligence

**Owns:** grounded Q&A, predictive risk, recommendations, and `/api/ira/*` for the desktop companion.

IRA answers only from approved knowledge sources plus the joiner’s own SmartStart record.
