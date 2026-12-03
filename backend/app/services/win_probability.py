import json
import math
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import HTTPException

MODEL_PATH = Path(__file__).parents[1] / "data" / "t20_win_probability.json"


@lru_cache(maxsize=1)
def _load_model() -> dict[str, Any]:
    try:
        return json.loads(MODEL_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise HTTPException(
            status_code=503,
            detail="Win-probability model is not installed on this backend.",
        )


def _state(bundle: dict[str, Any]) -> dict[str, float]:
    match = bundle["match"]
    if match.get("format") != "T20":
        raise HTTPException(status_code=422, detail="Win probability is currently available for T20 matches only.")
    if match.get("dls") is not None:
        raise HTTPException(status_code=422, detail="Win probability is not available for DLS-revised chases yet.")

    last_delivery = bundle["deliveries"][-1] if bundle["deliveries"] else {}
    if match.get("phase") != "chase" and last_delivery.get("innings") != 2:
        raise HTTPException(status_code=422, detail="Win probability is available once the chase begins.")

    chase = match.get("chase", {})
    target, overs = chase.get("target", 0), chase.get("overs", 0)
    if not last_delivery:
        raise HTTPException(status_code=422, detail="Current ball-by-ball data is required for a win-probability estimate.")
    current_score = match.get("current_score", {})
    legal_balls = int(current_score.get("legal_balls", last_delivery.get("legal_ball_no", 0)))
    if not target or not overs:
        raise HTTPException(status_code=422, detail="This match does not have a supported target and over limit.")

    score = int(current_score.get("runs", last_delivery.get("score_after", 0)))
    wickets = int(current_score.get("wickets", last_delivery.get("wickets_after", 0)))
    balls_limit = int(overs) * 6
    balls_remaining = max(0, balls_limit - legal_balls)
    runs_required = max(0, int(target) - score)
    current_rate = score * 6 / legal_balls if legal_balls else 0.0
    required_rate = runs_required * 6 / balls_remaining if balls_remaining else 0.0
    return {
        "target": float(target),
        "runs_required": float(runs_required),
        "balls_remaining": float(balls_remaining),
        "wickets_remaining": float(max(0, 10 - wickets)),
        "current_run_rate": current_rate,
        "required_run_rate": required_rate,
        "run_rate_gap": required_rate - current_rate,
        "innings_progress": legal_balls / balls_limit if balls_limit else 0.0,
    }


def predict_chase(bundle: dict[str, Any]) -> dict[str, Any]:
    state = _state(bundle)
    model = _load_model()
    if state["runs_required"] <= 0:
        batting_probability = 1.0
    elif state["balls_remaining"] <= 0 or state["wickets_remaining"] <= 0:
        batting_probability = 0.0
    else:
        standardized = [
            (state[name] - mean) / scale if scale else 0.0
            for name, mean, scale in zip(model["features"], model["means"], model["scales"])
        ]
        logit = model["intercept"] + sum(
            coefficient * feature
            for coefficient, feature in zip(model["coefficients"], standardized)
        )
        batting_probability = 1 / (1 + math.exp(-max(-30, min(30, logit))))

    match = bundle["match"]
    evaluation = model["training"]
    return {
        "batting_team": match["team_batting"]["name"],
        "bowling_team": match["team_bowling"]["name"],
        "batting_team_probability": round(batting_probability * 100, 1),
        "bowling_team_probability": round((1 - batting_probability) * 100, 1),
        "target": int(state["target"]),
        "runs_required": int(state["runs_required"]),
        "balls_remaining": int(state["balls_remaining"]),
        "wickets_remaining": int(state["wickets_remaining"]),
        "model_name": model["model"],
        "training": {
            "dataset": evaluation["dataset"],
            "attribution": evaluation["attribution"],
            "training_years": evaluation["training_years"],
            "test_years": evaluation["test_years"],
            "test_states": evaluation["test_states"],
            "test_matches": evaluation["test_matches"],
            "test_brier_score": evaluation["test_brier_score"],
            "baseline_brier_score": evaluation["baseline_brier_score"],
        },
        "warning": "Historical model estimate, not a guarantee. T20 matches and conditions can differ.",
    }
