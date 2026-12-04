import re
from typing import Literal
import asyncio
import logging
from datetime import datetime, timedelta, timezone
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from app.routes.auth import AuthUser, require_authenticated_user
from app.services.cricket_data import get_bundle
from app.config import get_settings
from app.services.gemini_service import generate_answer
from app.database import get_database

router = APIRouter(
    prefix="/assistant",
    tags=["assistant"],
    dependencies=[Depends(require_authenticated_user)],
)
logger = logging.getLogger(__name__)

Level = Literal["beginner", "regular", "expert"]


class AskRequest(BaseModel):
    match_id: str
    question: str = Field(min_length=1, max_length=1000)
    level: Level = "regular"
    history: list[dict[str, str]] = Field(default_factory=list, max_length=12)


class SummaryRequest(BaseModel):
    match_id: str
    scope: Literal["match"] = "match"
    level: Level = "regular"


class SimplifyRequest(BaseModel):
    match_id: str
    commentary: str = Field(min_length=1, max_length=2000)
    level: Level = "regular"


async def _save_chat_messages(user: AuthUser, match_id: str, messages: list[dict]) -> bool:
    database = get_database()
    if database is None:
        return False
    now = datetime.now(timezone.utc)
    docs = []
    for index, message in enumerate(messages):
        docs.append({
            "_id": uuid4().hex,
            "user_id": user.id,
            "match_id": match_id,
            "created_at": now + timedelta(microseconds=index),
            **message,
        })
    if docs:
        await database.chat_messages.insert_many(docs)
    return True


def _match_state(bundle: dict) -> dict:
    deliveries = bundle["deliveries"]
    match = bundle["match"]
    last = deliveries[-1] if deliveries else {}
    current = match.get("current_score") or {}
    legal_balls = current.get("legal_balls", last.get("legal_ball_no", 0))
    score = current.get("runs", last.get("score_after", 0))
    wickets = current.get("wickets", last.get("wickets_after", 0))
    is_chase = match.get("phase") == "chase" or last.get("innings", 1) > 1
    chase = match["chase"]
    dls = match.get("dls")
    target, overs = chase["target"], chase["overs"]
    if dls and legal_balls <= dls["interruption_after_balls"]:
        target, overs = dls["original_target"], dls["original_overs"]
    balls_left = max(overs * 6 - legal_balls, 0)
    runs_needed = max(target - score, 0) if is_chase else None
    current_rate = round(score / legal_balls * 6, 1) if legal_balls else 0
    required_rate = (
        round(runs_needed / balls_left * 6, 1)
        if is_chase and runs_needed and balls_left
        else None
    )
    return {
        "team": match["team_batting"]["name"],
        "score": score,
        "wickets": wickets,
        "overs": current.get("overs", f"{legal_balls // 6}.{legal_balls % 6}"),
        "legal_balls": legal_balls,
        "is_chase": is_chase,
        "target": target,
        "total_overs": overs,
        "balls_left": balls_left,
        "runs_needed": runs_needed,
        "wickets_left": 10 - wickets,
        "current_rate": current_rate,
        "required_rate": required_rate,
    }


@router.post("/ask")
async def ask(request: AskRequest, user: AuthUser = Depends(require_authenticated_user)):
    bundle = await get_bundle(request.match_id)
    state = _match_state(bundle)
    question = request.question.strip()
    query = question.lower()
    team = state["team"]
    if not state["is_chase"]:
        answer = (
            f"{team} are {state['score']}/{state['wickets']} after {state['overs']} overs, "
            f"scoring at {state['current_rate']:.1f} runs per over. The chase target and "
            "required rate are not yet in play."
        )
    elif state["runs_needed"] and state["balls_left"]:
        answer = (
            f"{team} are {state['score']}/{state['wickets']} after {state['overs']} overs. "
            f"They need {state['runs_needed']} runs from {state['balls_left']} balls, "
            f"with {state['wickets_left']} wickets left."
        )
    elif state["runs_needed"]:
        answer = (
            f"{team} finished on {state['score']}/{state['wickets']} after {state['overs']} overs, "
            f"{state['runs_needed']} runs short of the target."
        )
    else:
        answer = f"{team} have reached the target with {state['score']}/{state['wickets']} after {state['overs']} overs."

    facts = [
        f"{team}: {state['score']}/{state['wickets']} after {state['overs']} overs",
        f"Current rate: {state['current_rate']:.1f} runs per over",
    ]
    if state["is_chase"]:
        facts.extend([
            f"Target: {state['target']} in {state['total_overs']} overs",
            f"Runs needed: {state['runs_needed']} from {state['balls_left']} balls",
        ])
    possible_reasons = []

    if "run rate" in query or "rrr" in query or "required rate" in query:
        required = state["required_rate"]
        if not state["is_chase"]:
            answer += " The required rate only applies once a target is set."
        else:
            answer += (
                f" The required rate is {required:.1f} runs per over."
                if required is not None
                else " The target is reached or no balls remain, so there is no required rate to calculate."
            )
        answer += " Run rate means runs scored or needed per over."
    elif "wicket" in query or "score" in query or "situation" in query or "happening" in query:
        answer += f" The current scoring rate is {state['current_rate']:.1f} runs per over."
        if request.level == "beginner":
            answer += " The number before the slash is runs; the number after it is wickets lost."
    elif "why" in query or "captain" in query or "bowler" in query:
        deliveries = bundle["deliveries"]
        bowler = deliveries[-1]["bowler"] if deliveries else "not available"
        answer += f" The latest recorded bowler is {bowler}. The data does not say why the captain chose them."
        possible_reasons = [
            "A fresh bowler may be used against a new batter.",
            "A captain may save another bowler's overs for later.",
        ]
    else:
        answer += " I can explain the score, wickets, target, balls remaining, or run rate using the match data."

    settings = get_settings()
    if settings.gemini_api_key:
        try:
            generated = await asyncio.wait_for(
                generate_answer(
                    api_key=settings.gemini_api_key,
                    model=settings.gemini_model,
                    bundle=bundle,
                    state=state,
                    question=question,
                    level=request.level,
                    history=request.history,
                ),
                timeout=20,
            )
            response = {
                "answer": generated["answer"],
                "confirmed_facts": facts,
                "possible_reasons": generated["possible_reasons"],
                "source": "gemini",
            }
            history_saved = await _save_chat_messages(user, request.match_id, [
                {"role": "user", "text": question, "kind": "ask"},
                {
                    "role": "assistant",
                    "text": generated["answer"],
                    "kind": "ask",
                    "source": "gemini",
                    "facts": facts,
                    "possible": generated["possible_reasons"],
                },
            ])
            response["history_saved"] = history_saved
            return response
        except Exception as exc:
            logger.exception("Gemini assistant request failed: %s", type(exc).__name__)

    response = {
        "answer": answer,
        "confirmed_facts": facts,
        "possible_reasons": possible_reasons,
        "source": "local",
    }
    history_saved = await _save_chat_messages(user, request.match_id, [
        {"role": "user", "text": question, "kind": "ask"},
        {
            "role": "assistant",
            "text": answer,
            "kind": "ask",
            "source": "local",
            "facts": facts,
            "possible": possible_reasons,
        },
    ])
    response["history_saved"] = history_saved
    return response


@router.post("/summarize")
async def summarize(request: SummaryRequest):
    bundle = await get_bundle(request.match_id)
    state = _match_state(bundle)
    if not state["is_chase"]:
        text = (
            f"{state['team']} are {state['score']}/{state['wickets']} after {state['overs']} overs, "
            f"scoring at {state['current_rate']:.1f} runs per over. The chase target and required "
            "rate are not yet in play."
        )
        return {"text": text, "source": "local"}
    if state["runs_needed"] and not state["balls_left"]:
        text = (
            f"{state['team']} finished on {state['score']}/{state['wickets']} after {state['overs']} overs, "
            f"{state['runs_needed']} runs short of the target."
        )
        return {"text": text, "source": "local"}
    required = (
        f"{state['required_rate']:.1f} runs per over"
        if state["required_rate"] is not None
        else "no balls remain"
    )
    if request.level == "beginner":
        text = (
            f"{state['team']} have scored {state['score']} runs and lost {state['wickets']} wickets. "
            f"They need {state['runs_needed']} runs from {state['balls_left']} balls. "
            f"The required run rate is {required}."
        )
    else:
        text = (
            f"{state['team']} are {state['score']}/{state['wickets']} after {state['overs']} overs, "
            f"chasing {state['target']}. They need {state['runs_needed']} from {state['balls_left']} balls "
            f"({required}); current rate is {state['current_rate']:.1f}."
        )
    return {"text": text, "source": "local"}


@router.post("/simplify-commentary")
async def simplify_commentary(request: SimplifyRequest, user: AuthUser = Depends(require_authenticated_user)):
    await get_bundle(request.match_id)
    text = request.commentary.strip()
    substitutions = (
        ("rotate the strike", "score singles"),
        ("rotates the strike", "scores singles"),
        ("off-spinner", "spin bowler"),
        ("off spinner", "spin bowler"),
        ("leg-spinner", "spin bowler"),
        ("leg spinner", "spin bowler"),
        ("dot ball", "ball with no runs"),
        ("full toss", "ball that reaches the batter without bouncing"),
        ("good length", "ball that bounces a medium distance from the batter"),
        ("yorker", "ball aimed at the batter's feet"),
        ("googly", "a leg-spinner's ball that turns the other way"),
    )
    terms = []
    simplified = text
    for phrase, explanation in substitutions:
        if phrase.casefold() in simplified.casefold():
            simplified = re.sub(re.escape(phrase), explanation, simplified, flags=re.IGNORECASE)
            terms.append({"term": phrase.title(), "meaning": explanation})
    if simplified:
        simplified = simplified[0].upper() + simplified[1:]
    response = {"simplified": simplified, "terms": terms, "source": "local"}
    history_saved = await _save_chat_messages(user, request.match_id, [
        {"role": "user", "text": text, "kind": "simplify"},
        {
            "role": "assistant",
            "text": simplified,
            "kind": "simplify",
            "source": "local",
            "terms": terms,
        },
    ])
    response["history_saved"] = history_saved
    return response


@router.get("/history")
async def get_chat_history(
    match_id: str = Query(min_length=1, max_length=100),
    user: AuthUser = Depends(require_authenticated_user),
):
    database = get_database()
    if database is None:
        raise HTTPException(
            status_code=503,
            detail="Chat history needs MongoDB. Configure the backend database to save conversations.",
        )
    cursor = database.chat_messages.find(
        {"user_id": user.id, "match_id": match_id},
        {"_id": 0, "user_id": 0, "match_id": 0},
    ).sort("created_at", -1).limit(100)
    messages = await cursor.to_list(length=100)
    messages.reverse()
    return {"messages": messages}


@router.delete("/history")
async def clear_chat_history(
    match_id: str = Query(min_length=1, max_length=100),
    user: AuthUser = Depends(require_authenticated_user),
):
    database = get_database()
    if database is None:
        raise HTTPException(
            status_code=503,
            detail="Chat history needs MongoDB. Configure the backend database to save conversations.",
        )
    await database.chat_messages.delete_many({
        "user_id": user.id,
        "match_id": match_id,
    })
    return {"message": "Conversation cleared."}
