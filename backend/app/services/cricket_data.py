import json
from pathlib import Path

from fastapi import HTTPException
from app.config import get_settings
from app.database import get_database
from app.services.sportmonks import get_live_bundle, list_live_matches


DATA_FILE = Path(__file__).resolve().parents[1] / "data" / "demo_match.json"
FACTS_FILE = Path(__file__).resolve().parents[1] / "data" / "cricket_facts.json"


def load_demo_data():
    with open(DATA_FILE, "r", encoding="utf-8") as file:
        return json.load(file)


def get_demo_bundles():
    data = load_demo_data()
    return data.get("bundles", [])


async def list_matches():
    if get_settings().sportmonks_api_token:
        return await list_live_matches()

    db = get_database()

    if db is not None:
        matches = await db.matches.find(
            {}, {"_id": 0}
        ).to_list(length=100)

        if matches:
            return matches

    return [bundle["match"] for bundle in get_demo_bundles()]


async def get_bundle(match_id: str):
    if match_id.startswith("sportmonks-"):
        if not get_settings().sportmonks_api_token:
            raise HTTPException(status_code=503, detail="Live cricket provider is not configured.")
        return await get_live_bundle(match_id)

    db = get_database()

    if db is not None:
        match = await db.matches.find_one(
            {"match_id": match_id}, {"_id": 0}
        )

        if match:
            bundle = {"match": match}

            for collection, key in [
                ("players", "players"),
                ("deliveries", "deliveries"),
                ("match_events", "events"),
                ("partnerships", "partnerships"),
            ]:
                cursor = db[collection].find(
                    {"match_id": match_id}, {"_id": 0}
                )

                if collection == "players":
                    cursor = cursor.sort("player_order", 1)
                elif collection == "deliveries":
                    cursor = cursor.sort("seq", 1)
                elif collection == "match_events":
                    cursor = cursor.sort("sequence_number", 1)
                elif collection == "partnerships":
                    cursor = cursor.sort("wicket_no", 1)

                bundle[key] = await cursor.to_list(length=5000)

            return bundle

    for bundle in get_demo_bundles():
        if bundle["match"]["match_id"] == match_id:
            return bundle

    raise HTTPException(status_code=404, detail="Match not found")


async def get_facts():
    with open(FACTS_FILE, "r", encoding="utf-8") as file:
        return json.load(file)


def _overs(legal_balls: int) -> str:
    return f"{legal_balls // 6}.{legal_balls % 6}"


def _target_at(match: dict, legal_balls: int) -> tuple[int, int]:
    dls = match.get("dls")
    if dls and legal_balls <= dls["interruption_after_balls"]:
        return dls["original_target"], dls["original_overs"]
    chase = match["chase"]
    return chase["target"], chase["overs"]


def build_catchup(bundle: dict, window: str, level: str) -> dict:
    deliveries = bundle["deliveries"]
    events = bundle["events"]
    total_legal = deliveries[-1]["legal_ball_no"] if deliveries else 0
    requested_overs = {"2": 2, "5": 5, "10": 10}.get(window)
    start_legal = max(0, total_legal - requested_overs * 6) if requested_overs else 0
    included = [
        delivery for delivery in deliveries
        if (
            delivery["legal_ball_no"] > start_legal
            if delivery["is_legal"]
            else delivery["legal_ball_no"] >= start_legal
        )
    ]
    excluded = [delivery for delivery in deliveries if delivery not in included]
    start_score = excluded[-1]["score_after"] if excluded else 0
    start_wickets = excluded[-1]["wickets_after"] if excluded else 0
    last = included[-1] if included else (deliveries[-1] if deliveries else None)
    end_score = last["score_after"] if last else start_score
    end_wickets = last["wickets_after"] if last else start_wickets
    end_legal = last["legal_ball_no"] if last else total_legal
    legal_count = sum(1 for delivery in included if delivery["is_legal"])
    runs = end_score - start_score
    wickets = end_wickets - start_wickets
    fours = sum(1 for delivery in included if delivery["runs_bat"] == 4)
    sixes = sum(1 for delivery in included if delivery["runs_bat"] == 6)
    dots = sum(
        1 for delivery in included
        if delivery["is_legal"] and delivery["total_runs"] == 0 and not delivery["wicket"]
    )
    run_rate = round(runs / legal_count * 6, 2) if legal_count else 0
    target_start, overs_start = _target_at(bundle["match"], start_legal)
    target_end, overs_end = _target_at(bundle["match"], end_legal)
    balls_start = max(overs_start * 6 - start_legal, 0)
    balls_end = max(overs_end * 6 - end_legal, 0)
    rrr_start = round(max(target_start - start_score, 0) / balls_start * 6, 1) if balls_start else None
    rrr_end = round(max(target_end - end_score, 0) / balls_end * 6, 1) if balls_end else None
    team = bundle["match"]["team_batting"]["name"]
    label = "full innings" if window == "innings" else f"last {window} overs"

    batter_runs: dict[str, dict[str, int]] = {}
    bowler_stats: dict[str, dict[str, int]] = {}
    for delivery in included:
        batter = batter_runs.setdefault(delivery["batter"], {"runs": 0, "balls": 0})
        batter["runs"] += delivery["runs_bat"]
        batter["balls"] += int(delivery["is_legal"])
        bowler = bowler_stats.setdefault(delivery["bowler"], {"runs": 0, "balls": 0})
        bowler["runs"] += delivery["runs_bat"] + (
            delivery["extras"] if delivery["extra_type"] in ("wide", "no_ball") else 0
        )
        bowler["balls"] += int(delivery["is_legal"])

    bullets = []
    for delivery in included:
        wicket = delivery.get("wicket")
        if wicket:
            bullets.append(
                f"Wicket: {wicket['player_out']} dismissed in over {delivery['over']}; "
                f"{team} {delivery['score_after']}/{delivery['wickets_after']}."
            )
    top_batter = max(batter_runs.items(), key=lambda item: item[1]["runs"], default=None)
    if top_batter and top_batter[1]["runs"]:
        bullets.append(
            f"{top_batter[0]} scored {top_batter[1]['runs']} off {top_batter[1]['balls']} balls in this period."
        )
    if fours + sixes:
        bullets.append(f"{fours + sixes} boundaries: {fours} fours and {sixes} sixes.")
    if rrr_start is not None and rrr_end is not None:
        bullets.append(f"The required rate changed from {rrr_start:.1f} to {rrr_end:.1f} per over.")

    if level == "beginner":
        summary = (
            f"In the {label}, {team} scored {runs} runs and lost {wickets} "
            f"{'wicket' if wickets == 1 else 'wickets'}. They scored at {run_rate:.1f} runs per over. "
            + ("Losing wickets makes it harder to keep scoring quickly." if wickets else "They kept all their wickets in this period.")
        )
    elif level == "expert":
        summary = (
            f"{label}: {runs}/{wickets} ({start_score}/{start_wickets} to {end_score}/{end_wickets}), "
            f"{run_rate:.2f} rpo, {dots} dots, {fours}x4 {sixes}x6. "
            f"RRR {rrr_start if rrr_start is not None else 'n/a'} to {rrr_end if rrr_end is not None else 'n/a'}."
        )
    else:
        summary = (
            f"{team} made {runs}/{wickets} in the {label} at {run_rate:.1f} runs per over, "
            f"with {fours} fours, {sixes} sixes and {dots} dot balls."
        )

    return {
        "headline": f"{team} scored {runs} and lost {wickets} wicket{'s' if wickets != 1 else ''} in the {label}",
        "summary": summary,
        "bullets": bullets,
        "stats": {
            "window_label": label,
            "legal_balls": legal_count,
            "runs": runs,
            "wickets": wickets,
            "fours": fours,
            "sixes": sixes,
            "dots": dots,
            "run_rate": run_rate,
            "start_score": f"{start_score}/{start_wickets}",
            "end_score": f"{end_score}/{end_wickets}",
            "rrr_start": rrr_start,
            "rrr_end": rrr_end,
        },
        "event_sequence_numbers": [
            event["sequence_number"] for event in events
            if start_legal < event["legal_ball_no"] <= end_legal
        ],
        "source": "local",
    }