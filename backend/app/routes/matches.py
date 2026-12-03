from typing import Literal
from fastapi import APIRouter, Depends, Query
from app.routes.auth import require_authenticated_user
from app.config import get_settings
from app.services.cricket_data import build_catchup, list_matches, get_bundle, get_facts
from app.services.win_probability import predict_chase

router = APIRouter(
    prefix="/matches",
    tags=["matches"],
    dependencies=[Depends(require_authenticated_user)],
)

@router.get("")
async def matches_list():
    matches = await list_matches()
    return {
        "matches": matches,
        "source": "sportmonks" if get_settings().sportmonks_api_token else "demo",
        "live": bool(get_settings().sportmonks_api_token),
    }

@router.get("/{match_id}")
async def match_detail(match_id: str):
    bundle = await get_bundle(match_id)
    return {"match": bundle["match"]}

@router.get("/{match_id}/scorecard")
async def scorecard(match_id: str):
    bundle = await get_bundle(match_id)
    return {"deliveries": bundle["deliveries"], "partnerships": bundle["partnerships"]}

@router.get("/{match_id}/players")
async def players(match_id: str):
    return {"players": (await get_bundle(match_id))["players"]}

@router.get("/{match_id}/events")
async def events(match_id: str):
    return {"events": (await get_bundle(match_id))["events"]}

@router.get("/{match_id}/facts")
async def facts(match_id: str):
    await get_bundle(match_id)  # unknown match IDs must return 404
    return await get_facts()

@router.get("/{match_id}/catchup")
async def catchup(
    match_id: str,
    window: Literal["2", "5", "10", "innings"] = Query("5"),
    level: Literal["beginner", "regular", "expert"] = Query("regular"),
):
    bundle = await get_bundle(match_id)
    return build_catchup(bundle, window, level)


@router.get("/{match_id}/win-probability")
async def win_probability(match_id: str):
    bundle = await get_bundle(match_id)
    return predict_chase(bundle)
