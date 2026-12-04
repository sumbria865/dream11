import asyncio
import time
from typing import Any

import httpx
from fastapi import HTTPException

from app.config import get_settings

BASE_URL = "https://cricket.sportmonks.com/api/v2.0"
LIVE_INCLUDES = (
    "localteam,visitorteam,venue,league,runs,batting,bowling,lineup,balls"
)
FIXTURE_INCLUDES = LIVE_INCLUDES
_cache: dict[str, tuple[float, Any]] = {}
_cache_lock = asyncio.Lock()


def _items(value: Any) -> list[dict]:
    if isinstance(value, dict):
        nested = value.get("data")
        return nested if isinstance(nested, list) else [value]
    return value if isinstance(value, list) else []


def _relation(fixture: dict, key: str) -> dict:
    value = fixture.get(key)
    if isinstance(value, dict):
        if isinstance(value.get("data"), dict):
            return value["data"]
        return value
    items = _items(value)
    return items[0] if items else {}


def _name(value: Any, fallback: str) -> str:
    if isinstance(value, dict):
        return str(value.get("name") or value.get("fullname") or value.get("full_name") or fallback)
    return str(value or fallback)


def _as_int(value: Any, default: int = 0) -> int:
    try:
        return int(float(value))
    except (TypeError, ValueError):
        return default


def _as_float(value: Any, default: float = 0.0) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return default


def _over_number(ball: dict) -> int:
    raw = ball.get("ball") or ball.get("over") or ball.get("overs")
    if isinstance(raw, str) and "." in raw:
        return _as_int(raw.split(".", 1)[0]) + 1
    if isinstance(raw, (int, float)):
        return int(raw) + 1
    return 1


def _ball_number(ball: dict) -> int:
    raw = ball.get("ball") or ball.get("over")
    if isinstance(raw, str) and "." in raw:
        return max(1, _as_int(raw.split(".", 1)[1], 1))
    return max(1, _as_int(ball.get("ball_number"), 1))


def _team(fixture: dict, team_key: str, id_key: str, color: str) -> dict:
    team = _relation(fixture, team_key)
    team_id = team.get("id", fixture.get(id_key))
    name = _name(team, f"Team {team_id}" if team_id is not None else "Unknown team")
    code = str(team.get("code") or team.get("short_code") or name[:3].upper())
    return {"id": team_id, "name": name, "short": code, "color": color}


def _scoreboards(fixture: dict) -> list[dict]:
    rows = _items(fixture.get("runs")) or _items(fixture.get("scoreboards"))
    normalized = []
    for row in rows:
        innings = _as_int(row.get("inning") or row.get("scoreboard") or row.get("number"), 1)
        normalized.append({
            **row,
            "_inning": innings,
            "_score": _as_int(row.get("score") or row.get("runs")),
            "_wickets": _as_int(row.get("wickets") or row.get("wickets_out")),
            "_overs": _as_float(row.get("overs")),
            "_team_id": row.get("team_id"),
        })
    return sorted(normalized, key=lambda row: row["_inning"])


def _format_name(value: Any) -> str:
    text = str(value or "").lower()
    if "t20" in text or "twenty" in text:
        return "T20"
    if "odi" in text or "one day" in text:
        return "ODI"
    if "test" in text:
        return "Test"
    return str(value or "Cricket")


def _overs_to_balls(value: Any) -> int:
    text = str(value or "0")
    if "." not in text:
        return _as_int(text) * 6
    whole, remainder = text.split(".", 1)
    return _as_int(whole) * 6 + _as_int(remainder[:1])


def _base_match(fixture: dict) -> tuple[dict, list[dict]]:
    fixture_id = _as_int(fixture.get("id"))
    team_a = _team(fixture, "localteam", "localteam_id", "#38BDF8")
    team_b = _team(fixture, "visitorteam", "visitorteam_id", "#FBBF24")
    boards = _scoreboards(fixture)
    current_innings = boards[-1] if boards else {}
    innings_number = current_innings.get("_inning", 1)
    batting_team = team_a if current_innings.get("_team_id") == team_a["id"] else team_b
    bowling_team = team_b if batting_team is team_a else team_a
    first = boards[0] if boards else {}
    status_text = str(fixture.get("note") or fixture.get("status") or "Live match")
    title = " vs ".join((team_a["name"], team_b["name"]))
    stage = _relation(fixture, "league")
    round_name = fixture.get("round")
    if round_name:
        title = f"{title} · {round_name}"
    venue = _relation(fixture, "venue")
    format_name = _format_name(fixture.get("type"))
    default_overs = 50 if format_name == "ODI" else 20 if format_name == "T20" else 90
    overs_limit = _as_int(fixture.get("rpc_overs"), 0) or default_overs
    target = _as_int(fixture.get("rpc_target"))
    if innings_number > 1 and not target and len(boards) > 1:
        target = first["_score"] + 1
    match = {
        "match_id": f"sportmonks-{fixture_id}",
        "title": title,
        "series": _name(stage, "Sportmonks live cricket"),
        "venue": _name(venue, "Venue not provided"),
        "format": format_name,
        "phase": "chase" if innings_number > 1 else "innings",
        "demo_mode": False,
        "data_label": "LIVE · SPORTMONKS",
        "status_text": status_text,
        "current_score": {
            "runs": current_innings.get("_score", 0),
            "wickets": current_innings.get("_wickets", 0),
            "overs": str(current_innings.get("overs", 0)),
            "legal_balls": _overs_to_balls(current_innings.get("overs", 0)),
        },
        "team_batting": {key: value for key, value in batting_team.items() if key != "id"},
        "team_bowling": {key: value for key, value in bowling_team.items() if key != "id"},
        "first_innings": {
            "team": _team_name_for_id(fixture, first.get("_team_id")),
            "runs": first.get("_score", 0),
            "wickets": first.get("_wickets", 0),
            "overs": str(first.get("overs", 0)),
        },
        "chase": {"target": target, "overs": overs_limit},
        "dls": None,
    }
    return match, boards


def normalize_live_fixture(fixture: dict) -> dict:
    match, _ = _base_match(fixture)
    return match


def _team_name_for_id(fixture: dict, team_id: Any) -> str:
    for key, id_key in (("localteam", "localteam_id"), ("visitorteam", "visitorteam_id")):
        team = _team(fixture, key, id_key, "#38BDF8")
        if team["id"] == team_id:
            return team["short"]
    return str(team_id or "—")


def _current_innings_balls(fixture: dict, boards: list[dict]) -> list[dict]:
    balls = _items(fixture.get("balls"))
    if not balls:
        return []
    current_innings = boards[-1]["_inning"] if boards else None
    tagged = [
        ball for ball in balls
        if ball.get("inning") is not None or ball.get("scoreboard") is not None
    ]
    if tagged and current_innings is not None:
        selected = [
            ball for ball in balls
            if _as_int(ball.get("inning") or ball.get("scoreboard")) == current_innings
        ]
        if selected:
            return selected
    start = 0
    last_over = -1
    for index, ball in enumerate(balls):
        current_over = _over_number(ball)
        if current_over < last_over:
            start = index
        last_over = current_over
    return balls[start:]


def _player_name_from_ball(ball: dict, key: str, id_key: str) -> str:
    return _name(ball.get(key), str(ball.get(id_key) or "Unknown"))


def _normalize_deliveries(fixture: dict, boards: list[dict]) -> list[dict]:
    balls = _current_innings_balls(fixture, boards)
    deliveries = []
    legal_no = 0
    score_after = 0
    wickets_after = 0
    for seq, ball in enumerate(balls, start=1):
        score_info = ball.get("score") if isinstance(ball.get("score"), dict) else {}
        extras_info = ball.get("extras") if isinstance(ball.get("extras"), dict) else {}
        runs_bat = _as_int(ball.get("runs") if ball.get("runs") is not None else score_info.get("runs"))
        extra_type = None
        for key in ("wide", "no_ball", "leg_bye"):
            if _as_int(extras_info.get(key)) or ball.get(key):
                extra_type = key
                break
        extras = _as_int(ball.get("extra_runs") or extras_info.get("runs"))
        has_penalty_breakdown = any(key in extras_info for key in ("wide", "no_ball"))
        bowler_extras = (
            _as_int(extras_info.get("wide")) + _as_int(extras_info.get("no_ball"))
            if has_penalty_breakdown
            else extras if extra_type in ("wide", "no_ball") else 0
        )
        bowler_runs = runs_bat + bowler_extras
        total_runs = _as_int(ball.get("total_runs"), runs_bat + extras)
        is_legal = extra_type != "wide" and extra_type != "no_ball"
        if is_legal:
            legal_no += 1
        score_after += total_runs
        wicket_info = ball.get("wicket") if isinstance(ball.get("wicket"), dict) else {}
        is_wicket = bool(score_info.get("is_wicket") or ball.get("is_wicket") or wicket_info)
        wicket = None
        if is_wicket:
            wickets_after += 1
            wicket = {
                "kind": str(wicket_info.get("kind") or "caught"),
                "player_out": _player_name_from_ball(ball, "batsman", "batsman_id"),
                "fielder": None,
                "bowler": _player_name_from_ball(ball, "bowler", "bowler_id"),
            }
        try:
            ball_value = float(ball.get("ball") or 0)
            over = int(ball_value) + 1
            ball_in_over = round((ball_value - int(ball_value)) * 10) or 1
        except (TypeError, ValueError):
            over, ball_in_over = _over_number(ball), _ball_number(ball)
        delivery = {
            "match_id": f"sportmonks-{fixture.get('id')}",
            "innings": boards[-1]["_inning"] if boards else 1,
            "over": over,
            "ball_in_over": ball_in_over,
            "legal_ball_no": legal_no,
            "seq": _as_int(ball.get("id"), seq),
            "batter": _player_name_from_ball(ball, "batsman", "batsman_id"),
            "non_striker": _player_name_from_ball(ball, "non_striker", "non_striker_id"),
            "bowler": _player_name_from_ball(ball, "bowler", "bowler_id"),
            "runs_bat": runs_bat,
            "extras": extras,
            "bowler_runs": bowler_runs,
            "extra_type": extra_type,
            "total_runs": total_runs,
            "is_legal": is_legal,
            "wicket": wicket,
            "event_type": "wicket" if wicket else "four" if runs_bat == 4 else "six" if runs_bat == 6 else "dot" if total_runs == 0 else "single",
            "score_after": score_after,
            "wickets_after": wickets_after,
        }
        deliveries.append(delivery)
    # Provider scoreboards are the authoritative total; ball feeds can be incomplete.
    if boards:
        current_total = boards[-1]["_score"]
        if deliveries and current_total > score_after:
            deliveries[-1]["score_after"] = current_total
    return deliveries


def _normalize_players(fixture: dict, match: dict) -> list[dict]:
    by_id: dict[str, dict] = {}
    for lineup in _items(fixture.get("lineup")):
        nested = lineup.get("player") if isinstance(lineup.get("player"), dict) else {}
        player_id = str(lineup.get("id") or lineup.get("player_id") or nested.get("id") or "")
        if not player_id:
            continue
        by_id[player_id] = {
            "player_id": player_id,
            "name": _name(nested or lineup, player_id),
            "team": str((lineup.get("team_id") or nested.get("team_id") or "")),
            "role": str(lineup.get("position") or nested.get("position") or "Player"),
            "batting": None,
            "bowling": None,
        }
    for entry in _items(fixture.get("batting")):
        player_id = str(entry.get("player_id") or entry.get("batsman_id") or "")
        if not player_id:
            continue
        player = by_id.setdefault(player_id, {
            "player_id": player_id, "name": _name(entry.get("player"), player_id),
            "team": str(entry.get("team_id") or ""), "role": "Batter",
            "batting": None, "bowling": None,
        })
        runs = _as_int(entry.get("score") or entry.get("runs"))
        balls = _as_int(entry.get("ball") or entry.get("balls"))
        player["batting"] = {
            "runs": runs, "balls": balls,
            "fours": _as_int(entry.get("four_x") or entry.get("fours")),
            "sixes": _as_int(entry.get("six_x") or entry.get("sixes")),
            "strike_rate": _as_float(entry.get("rate"), runs * 100 / balls if balls else 0),
            "status": "out" if entry.get("out") or entry.get("dismissal") else "not_out",
            "dismissal": str(entry.get("dismissal") or "") or None,
            "batting_position": _as_int(entry.get("position"), 0) or None,
        }
    for entry in _items(fixture.get("bowling")):
        player_id = str(entry.get("player_id") or entry.get("bowler_id") or "")
        if not player_id:
            continue
        player = by_id.setdefault(player_id, {
            "player_id": player_id, "name": _name(entry.get("player"), player_id),
            "team": str(entry.get("team_id") or ""), "role": "Bowler",
            "batting": None, "bowling": None,
        })
        balls = _as_int(entry.get("balls"))
        overs = _as_float(entry.get("overs"))
        legal_balls = balls or int(overs) * 6 + round((overs % 1) * 10)
        player["bowling"] = {
            "balls": legal_balls,
            "overs": str(entry.get("overs") or f"{legal_balls // 6}.{legal_balls % 6}"),
            "runs": _as_int(entry.get("runs")),
            "wickets": _as_int(entry.get("wickets")),
            "dots": _as_int(entry.get("dots")),
            "maidens": _as_int(entry.get("medians") or entry.get("maidens")),
            "economy": _as_float(entry.get("rate"), _as_int(entry.get("runs")) * 6 / legal_balls if legal_balls else 0),
        }
    team_map = {
        match["team_batting"]["name"]: match["team_batting"]["short"],
        match["team_bowling"]["name"]: match["team_bowling"]["short"],
    }
    for player in by_id.values():
        player["team"] = team_map.get(player["team"], player["team"])
    return list(by_id.values())


def _normalize_events(deliveries: list[dict]) -> list[dict]:
    events = []
    for index, delivery in enumerate(deliveries, start=1):
        event_type = delivery["event_type"]
        if event_type not in ("wicket", "four", "six"):
            continue
        label = {"wicket": "Wicket", "four": "Four", "six": "Six"}[event_type]
        events.append({
            "match_id": delivery["match_id"],
            "sequence_number": index,
            "event_type": event_type,
            "importance": "high" if event_type in ("wicket", "six") else "medium",
            "over": f"{delivery['over'] - 1}.{delivery['ball_in_over']}",
            "over_number": delivery["over"],
            "legal_ball_no": delivery["legal_ball_no"],
            "description": f"{label}! {delivery['batter']}",
            "impact": f"{delivery['score_after']}/{delivery['wickets_after']} after this delivery.",
            "score_after": delivery["score_after"],
            "wickets_after": delivery["wickets_after"],
            "runs_required_after": None,
            "balls_remaining_after": None,
            "rrr_before": None,
            "rrr_after": None,
        })
    return events


def normalize_fixture(fixture: dict) -> dict:
    match, boards = _base_match(fixture)
    deliveries = _normalize_deliveries(fixture, boards)
    if deliveries and boards:
        last = deliveries[-1]
        expected = boards[-1]["_score"]
        last["score_after"] = max(last["score_after"], expected)
        last["wickets_after"] = max(last["wickets_after"], boards[-1]["_wickets"])
    players = _normalize_players(fixture, match)
    events = _normalize_events(deliveries)
    partnerships = []
    return {
        "match": match,
        "players": players,
        "deliveries": deliveries,
        "events": events,
        "partnerships": partnerships,
    }


async def _request(path: str, include: str):
    settings = get_settings()
    if not settings.sportmonks_api_token:
        raise HTTPException(status_code=503, detail="Live cricket provider is not configured.")
    timeout = httpx.Timeout(12.0, connect=5.0)
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(
                f"{BASE_URL}/{path}",
                params={"api_token": settings.sportmonks_api_token, "include": include},
            )
        response.raise_for_status()
        payload = response.json()
    except httpx.TimeoutException:
        raise HTTPException(status_code=504, detail="Sportmonks request timed out. Please retry.")
    except httpx.HTTPStatusError as error:
        code = error.response.status_code
        if code == 401:
            detail, status_code = "Sportmonks rejected the API token. Check the backend configuration.", 502
        elif code == 403:
            detail, status_code = "Your Sportmonks plan does not include this data.", 502
        elif code == 429:
            detail, status_code = "Sportmonks rate limit reached. Please wait before refreshing.", 503
        else:
            detail, status_code = f"Sportmonks returned HTTP {code}. Please retry.", 502
        raise HTTPException(status_code=status_code, detail=detail)
    except httpx.RequestError:
        raise HTTPException(status_code=502, detail="Could not connect to Sportmonks.")
    except ValueError:
        raise HTTPException(status_code=502, detail="Sportmonks returned invalid JSON.")
    if isinstance(payload, dict) and payload.get("message") and not payload.get("data"):
        raise HTTPException(status_code=502, detail="Sportmonks could not provide the requested cricket data.")
    return payload.get("data", []) if isinstance(payload, dict) else []


async def _cached(key: str, loader):
    now = time.monotonic()
    cached = _cache.get(key)
    if cached and cached[0] > now:
        return cached[1]
    async with _cache_lock:
        now = time.monotonic()
        cached = _cache.get(key)
        if cached and cached[0] > now:
            return cached[1]
        value = await loader()
        ttl = max(1, min(get_settings().sportmonks_cache_seconds, 60))
        _cache[key] = (time.monotonic() + ttl, value)
        return value


async def list_live_matches() -> list[dict]:
    async def load():
        return await _request("livescores", LIVE_INCLUDES)
    fixtures = await _cached("livescores", load)
    return [normalize_live_fixture(fixture) for fixture in fixtures if isinstance(fixture, dict)]


async def get_live_bundle(match_id: str) -> dict:
    try:
        fixture_id = int(match_id.removeprefix("sportmonks-"))
    except ValueError:
        raise HTTPException(status_code=404, detail="Match not found")
    if fixture_id <= 0:
        raise HTTPException(status_code=404, detail="Match not found")

    async def load():
        result = await _request(f"fixtures/{fixture_id}", FIXTURE_INCLUDES)
        if isinstance(result, dict):
            return result
        if isinstance(result, list) and result:
            return result[0]
        raise HTTPException(status_code=404, detail="Live match no longer available.")

    fixture = await _cached(f"fixture:{fixture_id}", load)
    if _as_int(fixture.get("id")) != fixture_id:
        raise HTTPException(status_code=502, detail="Sportmonks returned an unexpected match.")
    return normalize_fixture(fixture)


def clear_cache():
    _cache.clear()
