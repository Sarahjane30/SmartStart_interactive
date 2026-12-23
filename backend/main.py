"""SmartStart — FastAPI synthetic onboarding + Employee Experience + IRA APIs."""

from __future__ import annotations

from collections import Counter
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncIterator, Literal, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from backend.chatbot import build_chatbot
from backend.predictor import build_predictions
from backend.recommender import build_recommendations
from backend.database import store
from backend.employee_experience import (
    build_employee_profile,
    build_learning_track,
    build_module_detail,
    complete_module,
    build_notifications,
    build_team_workspace,
    clear_feedback,
    list_feedback,
    submit_feedback,
    add_skill,
    remove_skill,
    skills_for,
)
from backend import grounded, ira_profile, knowledge_insights, knowledge_sources, waters_explorer
from backend.ira_api import (
    IraSessionRequest,
    build_ira_context,
    clear_ira_session,
    get_ira_session,
    list_ira_employees,
    set_ira_session,
)
from backend.models import (
    RecommendationsResponse,
    PredictResponse,
    ChatbotResponse,
    DocumentStatus,
    EmployeeProfile,
    FeedbackCreate,
    FeedbackResponse,
    Joiner,
    JoinerDetail,
    LearningModuleDetail,
    LearningTrackResponse,
    MetricsSummary,
    NotificationsResponse,
    OnboardingState,
    RoleType,
    TeamWorkspaceResponse,
)
from backend.synthetic_engine import days_in_pipeline, generate_cohort, infer_bottleneck

FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
NO_CACHE = {"Cache-Control": "no-store, no-cache, must-revalidate", "Pragma": "no-cache"}
# Seed-stable demo "as of" clock (matches analytics reference used by the cohort).
METRICS_AS_OF = datetime(2026, 9, 15, 12, 0, 0, tzinfo=timezone.utc)

grounded.install()

API_DESCRIPTION = """
SmartStart — Synthetic onboarding data engine and Employee Experience API.

All joiners, documents, IT tickets, learning tracks, notifications, and AI prototypes
are **100% synthetic**. No real employee PII, production logs, or live iCIMS /
ServiceNow / Jira data.

The portal opens the Intern/FTE joiner workspace. IRA (desktop companion) uses
`/api/ira/*` only.
"""


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    print(f"[SmartStart] backend file: {Path(__file__).resolve()}")
    print(f"[SmartStart] frontend dir: {FRONTEND_DIR.resolve()}")
    print(f"[SmartStart] portal exists: {(FRONTEND_DIR / 'portal.html').exists()}")
    generate_cohort(n_interns=15, n_ftes=15, seed=42)
    clear_feedback()
    yield


app = FastAPI(
    title="SmartStart",
    description=API_DESCRIPTION,
    version="0.6.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str | bool]:
    return {
        "status": "ok",
        "layer": "4",
        "mode": "synthetic",
        "version": "0.6.0",
        "frontend_dir": str(FRONTEND_DIR.resolve()),
        "portal_html": (FRONTEND_DIR / "portal.html").exists(),
        "backend_file": str(Path(__file__).resolve()),
        "employee_portal": True,
    }


# --- Layer 1 ---------------------------------------------------------------


@app.get("/api/joiners", response_model=list[Joiner])
def list_joiners(
    role_type: RoleType | None = Query(default=None),
    state: OnboardingState | None = Query(default=None),
) -> list[Joiner]:
    """Public roster for the synthetic sign-in picker."""
    rows = store.list_joiners()
    if role_type is not None:
        rows = [j for j in rows if j.role_type == role_type]
    if state is not None:
        rows = [j for j in rows if j.current_state == state]
    return rows


@app.get("/api/joiners/{joiner_id}", response_model=JoinerDetail)
def get_joiner(joiner_id: str) -> JoinerDetail:
    """Full synthetic joiner record + documents and IT ticket."""
    joiner = store.get_joiner(joiner_id)
    if joiner is None:
        raise HTTPException(status_code=404, detail="Joiner not found")
    docs = store.get_documents(joiner_id)
    ticket = store.get_ticket_for_joiner(joiner_id)
    if docs is None or ticket is None:
        raise HTTPException(status_code=404, detail="Joiner not found")
    return JoinerDetail(
        joiner=joiner,
        documents=docs,
        it_ticket=ticket,
        days_in_pipeline=days_in_pipeline(joiner, now=METRICS_AS_OF),
        bottleneck=infer_bottleneck(joiner.current_state, docs, ticket),
    )


@app.get("/api/metrics/summary", response_model=MetricsSummary)
def metrics_summary() -> MetricsSummary:
    joiners = store.list_joiners()
    if not joiners:
        return MetricsSummary(
            total_joiners=0,
            by_role_type={},
            by_state={},
            by_department_track={},
            avg_pipeline_days=0.0,
            avg_it_lead_time_days=0.0,
            docs_pending=0,
            docs_rework=0,
            it_sla_breaches=0,
            bottleneck_counts={},
        )

    pipeline_days = [days_in_pipeline(j, now=METRICS_AS_OF) for j in joiners]
    tickets = [store.get_ticket_for_joiner(j.id) for j in joiners]
    docs = [store.get_documents(j.id) for j in joiners]

    lead_times = [t.lead_time_days for t in tickets if t is not None]
    sla_breaches = sum(1 for t in tickets if t is not None and t.sla_breached)
    docs_pending = sum(
        1 for d in docs if d is not None and d.status == DocumentStatus.PENDING
    )
    docs_rework = sum(1 for d in docs if d is not None and d.rework_flag)

    bottlenecks: Counter[str] = Counter()
    for j, d, t in zip(joiners, docs, tickets, strict=True):
        if d is None or t is None:
            continue
        label = infer_bottleneck(j.current_state, d, t)
        bottlenecks[label or "None"] += 1

    return MetricsSummary(
        total_joiners=len(joiners),
        by_role_type=dict(Counter(j.role_type.value for j in joiners)),
        by_state=dict(Counter(j.current_state.value for j in joiners)),
        by_department_track=dict(Counter(j.department_track.value for j in joiners)),
        avg_pipeline_days=round(sum(pipeline_days) / len(pipeline_days), 2),
        avg_it_lead_time_days=round(sum(lead_times) / max(len(lead_times), 1), 2),
        docs_pending=docs_pending,
        docs_rework=docs_rework,
        it_sla_breaches=sla_breaches,
        bottleneck_counts=dict(bottlenecks),
    )


@app.post("/api/admin/regenerate")
def regenerate(
    seed: int = Query(default=42, ge=0),
    n_interns: int = Query(default=15, ge=0, le=100),
    n_ftes: int = Query(default=15, ge=0, le=100),
) -> dict[str, int | str]:
    """Rebuild the in-memory synthetic cohort (dev/demo only)."""
    generate_cohort(n_interns=n_interns, n_ftes=n_ftes, seed=seed)
    clear_feedback()
    return {
        "status": "regenerated",
        "total_joiners": len(store.list_joiners()),
        "seed": seed,
    }


# --- IRA desktop companion (API only — IRA is not a SmartStart page) -------


@app.get("/api/ira/session")
def ira_session_get() -> dict:
    """Active employee identity shared with the IRA desktop companion."""
    return get_ira_session()


@app.post("/api/ira/session")
def ira_session_set(body: IraSessionRequest) -> dict:
    """Called by the SmartStart portal when an employee signs in."""
    try:
        return set_ira_session(body)
    except KeyError:
        raise HTTPException(status_code=404, detail="Employee not found") from None


@app.delete("/api/ira/session")
def ira_session_clear() -> dict:
    """Clear IRA identity when the employee exits to the portal."""
    return clear_ira_session()


@app.get("/api/ira/employees")
def ira_employees() -> dict:
    """Employee picker list for the IRA desktop companion."""
    return list_ira_employees()


@app.get("/api/ira/{joiner_id}/context")
def ira_context(joiner_id: str) -> dict:
    """Aggregated onboarding context for IRA (employee / IT / learning / readiness)."""
    try:
        return build_ira_context(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Employee not found") from None


@app.get("/api/ira/{joiner_id}/onboarding")
def ira_onboarding(joiner_id: str) -> dict:
    ctx = ira_context(joiner_id)
    return {"employee_id": joiner_id, "onboarding": ctx["onboarding"], "synthetic": True}


@app.get("/api/ira/{joiner_id}/tasks")
def ira_tasks(joiner_id: str) -> dict:
    ctx = ira_context(joiner_id)
    return {
        "employee_id": joiner_id,
        "open_tasks": ctx["onboarding"]["open_tasks"],
        "assigned_tasks": ctx["onboarding"]["assigned_tasks"],
        "synthetic": True,
    }


@app.get("/api/ira/{joiner_id}/it-status")
def ira_it_status(joiner_id: str) -> dict:
    ctx = ira_context(joiner_id)
    return {"employee_id": joiner_id, "it": ctx["it"], "synthetic": True}


@app.get("/api/ira/{joiner_id}/learning")
def ira_learning(joiner_id: str) -> dict:
    ctx = ira_context(joiner_id)
    return {"employee_id": joiner_id, "learning": ctx["learning"], "synthetic": True}


@app.get("/api/ira/{joiner_id}/notifications")
def ira_notifications(joiner_id: str) -> dict:
    ctx = ira_context(joiner_id)
    return {
        "employee_id": joiner_id,
        "notifications": ctx["notifications"],
        "synthetic": True,
    }


@app.get("/api/ira/{joiner_id}/profile")
def ira_profile_get(joiner_id: str) -> dict:
    """Get to know me questionnaire, saved answers and what IRA has noticed."""
    return ira_profile.profile_payload(joiner_id, ira_context(joiner_id))


@app.put("/api/ira/{joiner_id}/profile")
def ira_profile_put(joiner_id: str, body: ira_profile.ProfileUpdate) -> dict:
    ira_context(joiner_id)
    ira_profile.save_answers(joiner_id, body.answers, onboarded=body.onboarded)
    return ira_profile.profile_payload(joiner_id, ira_context(joiner_id))


@app.post("/api/ira/{joiner_id}/profile/forget")
def ira_profile_forget(joiner_id: str, body: ira_profile.ForgetRequest) -> dict:
    ira_context(joiner_id)
    ira_profile.forget(joiner_id, what=body.what)
    return ira_profile.profile_payload(joiner_id, ira_context(joiner_id))


@app.post("/api/ira/{joiner_id}/observe")
def ira_observe(joiner_id: str, body: dict) -> dict:
    """Desktop IRA reports each question so observed preferences stay in sync."""
    ira_context(joiner_id)
    query = str(body.get("query") or "")[:500]
    prof = ira_profile.record_observation(joiner_id, query, flavour=bool(body.get("flavour")))
    return {"employee_id": joiner_id, "observed": prof["observed"], "synthetic": True}


@app.post("/api/ira/{joiner_id}/coach")
def ira_coach(joiner_id: str, body: ira_profile.CoachRequest) -> dict:
    """Practice mode: start a scenario (no message) or get IRA's in-role reply + feedback."""
    ctx = ira_context(joiner_id)
    try:
        return ira_profile.coach_turn(joiner_id, body, ctx)
    except KeyError:
        raise HTTPException(status_code=404, detail="Practice scenario not found") from None


@app.get("/api/ira/{joiner_id}/basics")
def ira_basics(joiner_id: str) -> dict:
    """Workplace Basics catalogue, with topics recommended from Get to know me."""
    return ira_profile.basics_payload(joiner_id, ira_context(joiner_id))


@app.get("/api/ira/{joiner_id}/basics/{topic_id}")
def ira_basics_topic(joiner_id: str, topic_id: str) -> dict:
    try:
        return ira_profile.basics_topic(joiner_id, topic_id, ira_context(joiner_id))
    except KeyError:
        raise HTTPException(status_code=404, detail="Topic not found") from None


# --- Layer 3: Employee Experience ------------------------------------------


@app.get("/api/employee/{joiner_id}", response_model=EmployeeProfile)
def employee_profile(joiner_id: str) -> EmployeeProfile:
    """Detailed synthetic joiner profile for the employee dashboard."""
    try:
        return build_employee_profile(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Employee not found") from None


@app.get("/api/learningtrack/{joiner_id}", response_model=LearningTrackResponse)
def learning_track(joiner_id: str) -> LearningTrackResponse:
    """Role-specific synthetic learning modules (Intern vs FTE)."""
    try:
        return build_learning_track(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Learning track not found") from None


@app.get(
    "/api/learningtrack/{joiner_id}/modules/{module_id}",
    response_model=LearningModuleDetail,
)
def learning_module(joiner_id: str, module_id: str) -> LearningModuleDetail:
    """Lessons, resources and a knowledge check for one learning module."""
    try:
        return build_module_detail(joiner_id, module_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Module not found") from None


@app.post(
    "/api/learningtrack/{joiner_id}/modules/{module_id}/complete",
    response_model=LearningTrackResponse,
)
def learning_module_complete(joiner_id: str, module_id: str) -> LearningTrackResponse:
    """Mark a module complete (synthetic, in-memory) and return the updated track."""
    try:
        return complete_module(joiner_id, module_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Module not found") from None
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from None


def _reader(src: knowledge_sources.Source) -> dict:
    return {
        "id": src.id,
        "slug": src.id.split(":", 1)[1],
        "title": src.rev.title,
        "category": src.rev.category,
        "owner": src.rev.owner,
        "updated": src.rev.updated,
        "origin_label": knowledge_sources.ORIGIN_LABELS.get(src.origin, src.origin),
        "version": src.version,
        "sections": [{"heading": s.heading, "body": s.text} for s in src.sections],
        "synthetic": True,
    }


@app.get("/api/policies")
def policies_index() -> dict:
    """Approved policy library (HR, Finance, Legal, Information Security) as currently approved."""
    return {
        "policies": [
            {k: v for k, v in _reader(s).items() if k != "sections"}
            for s in knowledge_sources.approved_sources()
            if s.origin == "policy"
        ],
        "synthetic": True,
    }


@app.get("/api/policies/{slug}")
def policy_detail(slug: str) -> dict:
    """Full text of one approved policy, split into sections."""
    src = knowledge_sources.approved(f"policy:{slug}")
    if src is None:
        raise HTTPException(status_code=404, detail="Policy not found")
    return _reader(src)


@app.get("/api/sources/{source_id}")
def source_reader(source_id: str) -> dict:
    """Read one approved source an answer cited (employee-audience sources only)."""
    src = knowledge_sources.approved(source_id)
    if src is None or not knowledge_sources.audience_ok(src, "EMPLOYEE"):
        raise HTTPException(status_code=404, detail="Source not found")
    return _reader(src)


class AnswerFeedback(BaseModel):
    vote: Literal["up", "down"]
    reason: Optional[Literal["not_helpful", "out_of_date", "wrong", "missing"]] = None
    comment: str = Field(default="", max_length=300)


@app.post("/api/answers/{answer_id}/feedback")
def answer_feedback(answer_id: str, body: AnswerFeedback) -> dict:
    """Thumbs up / down on an IRA answer. A thumbs-down becomes a review task for source owners."""
    try:
        return knowledge_insights.vote(answer_id, body.vote, body.reason, body.comment)
    except KeyError:
        raise HTTPException(status_code=404, detail="That answer has expired — ask again to rate it.") from None


@app.get("/api/notifications/{joiner_id}", response_model=NotificationsResponse)
def notifications(joiner_id: str) -> NotificationsResponse:
    """Synthetic onboarding notifications for a joiner."""
    try:
        return build_notifications(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Notifications not found") from None


@app.post("/api/feedback", response_model=FeedbackResponse)
def feedback(payload: FeedbackCreate) -> FeedbackResponse:
    """Record synthetic onboarding-step feedback from an employee."""
    try:
        return submit_feedback(payload)
    except KeyError:
        raise HTTPException(status_code=404, detail="Employee not found") from None


@app.get("/api/feedback")
def feedback_list(joiner_id: str | None = Query(default=None)):
    """List synthetic feedback. Anonymous entries only reveal their author to that author."""
    rows = list_feedback(joiner_id)
    if joiner_id is None:
        rows = [
            r.model_copy(update={"joiner_id": "anonymous"}) if r.anonymous else r for r in rows
        ]
    return {"total": len(rows), "feedback": rows, "synthetic": True}


@app.get("/api/employee/{joiner_id}/workspace", response_model=TeamWorkspaceResponse)
def employee_workspace(joiner_id: str) -> TeamWorkspaceResponse:
    """Synthetic consult network, team roster, and suggested questions."""
    try:
        return build_team_workspace(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Workspace not found") from None


@app.get("/api/employee/{joiner_id}/waters")
def employee_waters(joiner_id: str) -> dict:
    """Waters // How it all connects — public company story plus this joiner's place in it."""
    try:
        return waters_explorer.build(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Employee not found") from None


class SkillBody(BaseModel):
    skill: str = Field(min_length=1, max_length=32)


@app.get("/api/employee/{joiner_id}/skills")
def employee_skills(joiner_id: str) -> dict:
    if store.get_joiner(joiner_id) is None:
        raise HTTPException(status_code=404, detail="Employee not found")
    return {"joiner_id": joiner_id, "skills": skills_for(joiner_id), "synthetic": True}


@app.post("/api/employee/{joiner_id}/skills")
def employee_add_skill(joiner_id: str, body: SkillBody) -> dict:
    if store.get_joiner(joiner_id) is None:
        raise HTTPException(status_code=404, detail="Employee not found")
    try:
        skills = add_skill(joiner_id, body.skill)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    return {"joiner_id": joiner_id, "skills": skills, "synthetic": True}


@app.delete("/api/employee/{joiner_id}/skills/{skill}")
def employee_remove_skill(joiner_id: str, skill: str) -> dict:
    if store.get_joiner(joiner_id) is None:
        raise HTTPException(status_code=404, detail="Employee not found")
    return {"joiner_id": joiner_id, "skills": remove_skill(joiner_id, skill), "synthetic": True}


# --- Layer 4: Prototype AI Features ------------------------------------

@app.get("/api/chatbot/{joiner_id}", response_model=ChatbotResponse)
def chatbot(
    joiner_id: str,
    q: str | None = Query(default=None),
    asked: list[str] = Query(default=[]),
) -> ChatbotResponse:
    """IRA answer for a joiner plus follow-up suggestions (skips ``asked`` questions)."""
    try:
        return build_chatbot(joiner_id, query=q, asked=asked)
    except KeyError:
        raise HTTPException(status_code=404, detail="Chatbot context not found") from None


@app.get("/api/predict/{joiner_id}", response_model=PredictResponse)
def predict(joiner_id: str) -> PredictResponse:
    """Synthetic predictive SLA / onboarding risk scores (seed-stable)."""
    try:
        return build_predictions(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Prediction context not found") from None


@app.get("/api/recommendations/{joiner_id}", response_model=RecommendationsResponse)
def recommendations(joiner_id: str) -> RecommendationsResponse:
    """Adaptive synthetic learning recommendations by role and progress."""
    try:
        return build_recommendations(joiner_id)
    except KeyError:
        raise HTTPException(status_code=404, detail="Recommendations not found") from None


# --- Frontend static -------------------------------------------------------

if FRONTEND_DIR.exists():
    @app.get("/")
    def portal() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "portal.html", headers=NO_CACHE)

    @app.get("/employee")
    def employee_experience() -> FileResponse:
        return FileResponse(FRONTEND_DIR / "employee.html", headers=NO_CACHE)

    app.mount("/static", StaticFiles(directory=FRONTEND_DIR), name="static")
