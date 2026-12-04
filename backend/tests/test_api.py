import os
from copy import deepcopy
from urllib.parse import parse_qs, urlparse

os.environ["MONGODB_URI"] = ""
os.environ["AUTH_SECRET"] = "test-only-signing-secret-that-is-long-enough"

import pytest
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError

from app.config import get_settings
from app.main import app
from app.routes import auth
from app.services import cricket_data, sportmonks


class MemoryCollection:
    def __init__(self):
        self.items = {}

    async def insert_one(self, document):
        if "email" in document and any(
            item.get("email") == document["email"] for item in self.items.values()
        ):
            raise DuplicateKeyError("email already exists")
        key = document.get("_id", document.get("token_id"))
        self.items[key] = deepcopy(document)
        return type("InsertResult", (), {"inserted_id": key})()

    async def find_one(self, query, projection=None):
        for item in self.items.values():
            if self._matches(item, query):
                result = deepcopy(item)
                if projection:
                    for field, include in projection.items():
                        if include == 0:
                            result.pop(field, None)
                return result
        return None

    @staticmethod
    def _matches(item, query):
        for key, value in query.items():
            actual = item.get(key)
            if isinstance(value, dict) and "$gt" in value:
                if actual is None or actual <= value["$gt"]:
                    return False
            elif actual != value:
                return False
        return True

    def find(self, query=None, projection=None):
        query = query or {}
        results = []
        for item in self.items.values():
            if self._matches(item, query):
                result = deepcopy(item)
                if projection:
                    for field, include in projection.items():
                        if include == 0:
                            result.pop(field, None)
                results.append(result)
        return MemoryCursor(results)

    async def insert_many(self, documents):
        for document in documents:
            await self.insert_one(document)

    async def update_one(self, query, update):
        for item in self.items.values():
            if self._matches(item, query):
                item.update(deepcopy(update.get("$set", {})))
                for field in update.get("$unset", {}):
                    item.pop(field, None)
                return

    async def delete_many(self, query):
        for key, item in list(self.items.items()):
            if self._matches(item, query):
                del self.items[key]

    async def delete_one(self, query):
        for key, item in list(self.items.items()):
            if self._matches(item, query):
                del self.items[key]
                return type("DeleteResult", (), {"deleted_count": 1})()
        return type("DeleteResult", (), {"deleted_count": 0})()


class MemoryCursor:
    def __init__(self, items):
        self.items = items

    def sort(self, key, direction):
        self.items.sort(key=lambda item: item.get(key), reverse=direction < 0)
        return self

    def limit(self, count):
        self.items = self.items[:count]
        return self

    async def to_list(self, length=None):
        return self.items[:length] if length is not None else self.items


class MemoryDatabase:
    def __init__(self):
        self.users = MemoryCollection()
        self.auth_sessions = MemoryCollection()
        self.chat_messages = MemoryCollection()


@pytest.fixture
def api_client(monkeypatch):
    monkeypatch.setenv("MONGODB_URI", "")
    monkeypatch.setenv("AUTH_SECRET", "test-only-signing-secret-that-is-long-enough")
    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setenv("SPORTMONKS_API_TOKEN", "")
    monkeypatch.setenv("RESEND_API_KEY", "")
    monkeypatch.setenv("EMAIL_FROM", "")
    get_settings.cache_clear()
    test_database = MemoryDatabase()
    monkeypatch.setattr(auth, "get_database", lambda: test_database)
    from app.routes import assistant
    monkeypatch.setattr(assistant, "get_database", lambda: test_database)
    with TestClient(app) as client:
        client.app.state.test_database = test_database
        yield client
    get_settings.cache_clear()


@pytest.fixture
def authenticated_client(api_client):
    response = api_client.post(
        "/api/auth/register",
        json={"email": "fan@example.com", "password": "secure-test-password"},
    )
    assert response.status_code == 201
    return api_client


def test_health(api_client):
    response = api_client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "live_cricket": "demo",
        "integrations": {
            "mongodb_configured": False,
            "gemini_configured": False,
            "email_configured": False,
            "sportmonks_configured": False,
        },
    }


def test_matches_and_scorecard(authenticated_client):
    response = authenticated_client.get("/api/matches")
    assert response.status_code == 200
    matches = response.json()["matches"]
    assert len(matches) == 2
    match_id = matches[0]["match_id"]
    scorecard = authenticated_client.get(f"/api/matches/{match_id}/scorecard")
    assert scorecard.status_code == 200
    assert len(scorecard.json()["deliveries"]) > 0


def test_win_probability_returns_evaluated_estimate(authenticated_client):
    response = authenticated_client.get(
        "/api/matches/ind-aus-t20-demo-1/win-probability"
    )
    assert response.status_code == 200
    result = response.json()
    assert result["batting_team"] == "India"
    assert result["runs_required"] == 32
    assert result["balls_remaining"] == 10
    assert result["training"]["test_states"] > result["training"]["test_matches"] > 0
    assert result["training"]["test_brier_score"] < result["training"]["baseline_brier_score"]
    assert result["batting_team_probability"] + result["bowling_team_probability"] == 100


def test_win_probability_rejects_dls_chase(authenticated_client):
    response = authenticated_client.get(
        "/api/matches/ind-aus-t20-demo-2/win-probability"
    )
    assert response.status_code == 422
    assert "DLS-revised" in response.json()["detail"]


def test_win_probability_rejects_non_t20_and_pre_chase(authenticated_client, monkeypatch):
    from app.routes import matches as match_routes

    bundles = deepcopy(cricket_data.get_demo_bundles())
    bundles[0]["match"]["format"] = "ODI"

    async def unsupported_format(_match_id):
        return bundles[0]

    monkeypatch.setattr(match_routes, "get_bundle", unsupported_format)
    non_t20 = authenticated_client.get(
        "/api/matches/ind-aus-t20-demo-1/win-probability"
    )
    assert non_t20.status_code == 422
    assert "T20 matches only" in non_t20.json()["detail"]

    bundles[0]["match"]["format"] = "T20"
    bundles[0]["match"]["phase"] = "innings"
    bundles[0]["deliveries"][-1]["innings"] = 1
    pre_chase = authenticated_client.get(
        "/api/matches/ind-aus-t20-demo-1/win-probability"
    )
    assert pre_chase.status_code == 422
    assert "once the chase begins" in pre_chase.json()["detail"]


def test_win_probability_reports_missing_model(authenticated_client, monkeypatch, tmp_path):
    from app.services import win_probability

    monkeypatch.setattr(win_probability, "MODEL_PATH", tmp_path / "missing-model.json")
    win_probability._load_model.cache_clear()
    try:
        response = authenticated_client.get(
            "/api/matches/ind-aus-t20-demo-1/win-probability"
        )
    finally:
        win_probability._load_model.cache_clear()
    assert response.status_code == 503
    assert "not installed" in response.json()["detail"]


def test_facts_returns_frontend_contract(authenticated_client):
    response = authenticated_client.get("/api/matches/ind-aus-t20-demo-1/facts")
    assert response.status_code == 200
    data = response.json()
    assert data["facts"]
    assert data["quiz"]
    assert {"id", "text"} <= data["facts"][0].keys()
    assert {"question", "options", "answer_index", "explanation"} <= data["quiz"][0].keys()


def test_catchup_windows_return_frontend_contract(authenticated_client):
    for window in ("2", "5", "10", "innings"):
        response = authenticated_client.get(
            "/api/matches/ind-aus-t20-demo-2/catchup",
            params={"window": window, "level": "expert"},
        )
        assert response.status_code == 200
        data = response.json()
        assert data["source"] == "local"
        assert data["stats"]["window_label"]
        assert isinstance(data["stats"]["runs"], int)
        assert isinstance(data["event_sequence_numbers"], list)


def test_assistant_state_uses_current_score_and_suppresses_first_innings_rrr():
    from app.routes.assistant import _match_state

    state = _match_state({
        "match": {
            "phase": "innings",
            "current_score": {"runs": 98, "wickets": 2, "overs": "10.2", "legal_balls": 62},
            "chase": {"target": 200, "overs": 20},
            "dls": None,
            "team_batting": {"name": "Team A"},
        },
        "deliveries": [{"legal_ball_no": 55, "score_after": 79, "wickets_after": 1}],
    })

    assert state["score"] == 98
    assert state["wickets"] == 2
    assert state["overs"] == "10.2"
    assert state["is_chase"] is False
    assert state["runs_needed"] is None
    assert state["required_rate"] is None


def test_catchup_counts_no_balls_as_batter_balls_but_not_wides():
    bundle = {
        "match": {
            "phase": "chase",
            "chase": {"target": 100, "overs": 20},
            "dls": None,
            "team_batting": {"name": "Team A"},
        },
        "deliveries": [
            {
                "batter": "Batter A", "bowler": "Bowler A", "runs_bat": 0, "extras": 1,
                "extra_type": "wide", "is_legal": False, "legal_ball_no": 0, "over": 1,
                "total_runs": 1, "score_after": 1, "wickets_after": 0, "wicket": None,
            },
            {
                "batter": "Batter A", "bowler": "Bowler A", "runs_bat": 1, "extras": 1,
                "extra_type": "no_ball", "is_legal": False, "legal_ball_no": 0, "over": 1,
                "total_runs": 2, "score_after": 3, "wickets_after": 0, "wicket": None,
            },
        ],
        "events": [],
    }

    result = cricket_data.build_catchup(bundle, "innings", "regular")

    assert any(bullet.startswith("Batter A scored 1 off 1 balls") for bullet in result["bullets"])


def test_sportmonks_delivery_separates_bowler_extras_from_leg_byes():
    deliveries = sportmonks._normalize_deliveries({
        "id": 42,
        "balls": [{
            "ball": "0.1",
            "runs": 0,
            "extras": {"no_ball": 1, "leg_bye": 2, "runs": 3},
            "extra_runs": 3,
            "total_runs": 3,
            "batsman": "Batter A",
            "non_striker": "Batter B",
            "bowler": "Bowler A",
        }],
    }, [])

    assert deliveries[0]["extras"] == 3
    assert deliveries[0]["bowler_runs"] == 1


def test_catchup_required_rate_is_null_after_the_target_is_reached():
    bundle = {
        "match": {
            "phase": "chase",
            "chase": {"target": 1, "overs": 20},
            "dls": None,
            "team_batting": {"name": "Team A"},
        },
        "deliveries": [{
            "batter": "Batter A", "bowler": "Bowler A", "runs_bat": 1, "extras": 0,
            "extra_type": None, "is_legal": True, "legal_ball_no": 1, "over": 1,
            "total_runs": 1, "score_after": 1, "wickets_after": 0, "wicket": None,
        }],
        "events": [],
    }

    result = cricket_data.build_catchup(bundle, "innings", "regular")

    assert result["stats"]["rrr_end"] is None


def test_assistant_endpoints_return_local_responses_without_gemini(authenticated_client, monkeypatch):
    from app.config import get_settings

    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    match_id = "ind-aus-t20-demo-2"
    summary = authenticated_client.post(
        "/api/assistant/summarize",
        json={"match_id": match_id, "scope": "match", "level": "regular"},
    )
    ask = authenticated_client.post(
        "/api/assistant/ask",
        json={"match_id": match_id, "question": "Explain the current score", "level": "beginner"},
    )
    simplify = authenticated_client.post(
        "/api/assistant/simplify-commentary",
        json={"match_id": match_id, "commentary": "The batter rotates the strike.", "level": "beginner"},
    )
    assert summary.status_code == 200
    assert summary.json()["source"] == "local"
    assert summary.json()["text"]
    assert ask.status_code == 200
    assert ask.json()["source"] == "local"
    assert ask.json()["confirmed_facts"]
    assert simplify.status_code == 200
    assert simplify.json()["source"] == "local"
    assert "scores singles" in simplify.json()["simplified"].lower()


def test_gemini_answer_is_returned_and_history_save_status_is_exposed(authenticated_client, monkeypatch):
    from app.config import get_settings
    from app.routes import assistant

    async def generated_answer(**_kwargs):
        return {"answer": "A verified model response.", "possible_reasons": []}

    monkeypatch.setattr(get_settings(), "gemini_api_key", "test-key")
    monkeypatch.setattr(assistant, "generate_answer", generated_answer)
    response = authenticated_client.post(
        "/api/assistant/ask",
        json={"match_id": "ind-aus-t20-demo-1", "question": "Explain the current score"},
    )
    assert response.status_code == 200
    assert response.json()["source"] == "gemini"
    assert response.json()["answer"] == "A verified model response."
    assert response.json()["history_saved"] is True


def test_chat_history_is_private_and_can_be_cleared(authenticated_client, monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", "")
    match_id = "ind-aus-t20-demo-2"
    answer = authenticated_client.post(
        "/api/assistant/ask",
        json={"match_id": match_id, "question": "Explain the current score"},
    )
    assert answer.status_code == 200
    assert answer.json()["history_saved"] is True

    history = authenticated_client.get("/api/assistant/history", params={"match_id": match_id})
    assert history.status_code == 200
    assert [message["role"] for message in history.json()["messages"]] == ["user", "assistant"]

    cleared = authenticated_client.delete("/api/assistant/history", params={"match_id": match_id})
    assert cleared.status_code == 200
    assert authenticated_client.get(
        "/api/assistant/history", params={"match_id": match_id}
    ).json()["messages"] == []


def test_password_reset_expires_sessions_and_accepts_new_password(api_client, monkeypatch):
    emails = []

    async def capture_email(to, subject, text):
        emails.append((to, subject, text))

    monkeypatch.setattr(auth, "send_email", capture_email)
    registered = api_client.post(
        "/api/auth/register",
        json={"email": "reset@example.com", "password": "old-secure-password"},
    )
    assert registered.status_code == 201
    reset_request = api_client.post(
        "/api/auth/forgot-password",
        json={"email": "reset@example.com"},
    )
    assert reset_request.status_code == 200
    token = parse_qs(urlparse(emails[-1][2].splitlines()[-1]).query)["token"][0]

    reset = api_client.post(
        "/api/auth/reset-password",
        json={"token": token, "password": "new-secure-password"},
    )
    assert reset.status_code == 200
    assert api_client.get("/api/auth/me").status_code == 401
    assert api_client.post(
        "/api/auth/login",
        json={"email": "reset@example.com", "password": "old-secure-password"},
    ).status_code == 401
    assert api_client.post(
        "/api/auth/login",
        json={"email": "reset@example.com", "password": "new-secure-password"},
    ).status_code == 200


def test_email_verification_uses_authenticated_account(api_client, monkeypatch):
    emails = []

    async def capture_email(to, subject, text):
        emails.append((to, subject, text))

    monkeypatch.setattr(auth, "send_email", capture_email)
    registered = api_client.post(
        "/api/auth/register",
        json={"email": "verify@example.com", "password": "secure-test-password"},
    )
    assert registered.status_code == 201
    assert registered.json()["verification_email_sent"] is True
    token = parse_qs(urlparse(emails[-1][2].splitlines()[-1]).query)["token"][0]

    verified = api_client.post("/api/auth/verify-email", json={"token": token})
    assert verified.status_code == 200
    assert api_client.get("/api/auth/me").json()["email_verified"] is True


def test_unknown_match_is_404(authenticated_client):
    assert authenticated_client.get("/api/matches/not-a-match").status_code == 404


def test_assistant_unknown_match_is_404(authenticated_client):
    response = authenticated_client.post(
        "/api/assistant/summarize",
        json={"match_id": "not-a-match", "scope": "match", "level": "regular"},
    )
    assert response.status_code == 404


def test_account_registration_login_and_logout(api_client):
    registration = api_client.post(
        "/api/auth/register",
        json={"email": "Fan@Example.com", "password": "secure-test-password"},
    )
    assert registration.status_code == 201
    assert registration.json()["email"] == "fan@example.com"
    assert "password" not in registration.json()
    cookie = registration.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie

    stored_user = next(iter(api_client.app.state.test_database.users.items.values()))
    assert stored_user["password_hash"] != "secure-test-password"
    assert stored_user["password_hash"].startswith("pbkdf2_sha256$")
    assert api_client.get("/api/auth/me").json()["id"] == registration.json()["id"]

    duplicate = api_client.post(
        "/api/auth/register",
        json={"email": "fan@example.com", "password": "another-secure-password"},
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "An account with this email already exists. Try signing in instead."
    assert len(api_client.app.state.test_database.users.items) == 1

    api_client.cookies.clear()
    wrong_password = api_client.post(
        "/api/auth/login",
        json={"email": "fan@example.com", "password": "wrong-password-long"},
    )
    assert wrong_password.status_code == 401
    login = api_client.post(
        "/api/auth/login",
        json={"email": " FAN@example.com ", "password": "secure-test-password"},
    )
    assert login.status_code == 200
    assert api_client.get("/api/auth/me").status_code == 200

    logout = api_client.post("/api/auth/logout")
    assert logout.status_code == 204
    assert api_client.get("/api/auth/me").status_code == 401
    assert api_client.get("/api/matches").status_code == 401


def test_private_endpoints_require_a_valid_session(api_client):
    assert api_client.get("/api/matches").status_code == 401
    assert api_client.post(
        "/api/assistant/ask",
        json={"match_id": "ind-aus-t20-demo-1", "question": "What happened?"},
    ).status_code == 401


def test_invalid_session_cookie_is_rejected(api_client):
    api_client.cookies.set(auth.SESSION_COOKIE, "not.a.valid.session", path="/api")
    response = api_client.get("/api/auth/me")
    assert response.status_code == 401


def test_session_cookie_with_invalid_signature_is_rejected(api_client):
    header, payload, signature = auth._create_token("user-id", "session-id").split(".")
    replacement = "A" if signature[0] != "A" else "B"
    api_client.cookies.set(
        auth.SESSION_COOKIE,
        f"{header}.{payload}.{replacement}{signature[1:]}",
        path="/api",
    )
    assert api_client.get("/api/auth/me").status_code == 401


def test_expired_session_cookie_is_rejected(api_client):
    expired_token = auth._create_token("user-id", "session-id", now=0)
    api_client.cookies.set(auth.SESSION_COOKIE, expired_token, path="/api")
    assert api_client.get("/api/auth/me").status_code == 401


def test_account_endpoints_report_missing_database(api_client, monkeypatch):
    monkeypatch.setattr(auth, "get_database", lambda: None)
    response = api_client.post(
        "/api/auth/register",
        json={"email": "fan@example.com", "password": "secure-test-password"},
    )
    assert response.status_code == 503
    assert "MongoDB" in response.json()["detail"]


def test_registration_rejects_invalid_email_and_short_password(api_client):
    response = api_client.post(
        "/api/auth/register",
        json={"email": "not-an-email", "password": "short"},
    )
    assert response.status_code == 422
    assert api_client.get("/api/auth/me").status_code == 401


def test_sportmonks_fixture_normalizes_to_matchmind_contract():
    fixture = {
        "id": 77,
        "type": "T20",
        "live": True,
        "status": "2nd Innings",
        "note": "In progress",
        "rpc_target": 131,
        "rpc_overs": 20,
        "localteam_id": 10,
        "visitorteam_id": 20,
        "localteam": {"data": {"id": 10, "name": "Harbor Hawks", "code": "HH"}},
        "visitorteam": {"data": {"id": 20, "name": "Valley Foxes", "code": "VF"}},
        "venue": {"data": {"name": "Central Ground"}},
        "league": {"data": {"name": "Test League"}},
        "runs": {"data": [
            {"inning": 1, "team_id": 10, "score": 130, "wickets": 5, "overs": 20},
            {"inning": 2, "team_id": 20, "score": 45, "wickets": 1, "overs": 7.2},
        ]},
        "lineup": {"data": [
            {"id": 1, "team_id": 20, "player": {"id": 1, "fullname": "Alex Batter"}},
            {"id": 2, "team_id": 10, "player": {"id": 2, "fullname": "Sam Bowler"}},
        ]},
        "batting": {"data": [
            {"player_id": 1, "team_id": 20, "score": 25, "ball": 18, "four_x": 2, "six_x": 1, "rate": 138.9},
        ]},
        "bowling": {"data": [
            {"player_id": 2, "team_id": 10, "overs": 2.2, "runs": 15, "wickets": 1, "rate": 6.4},
        ]},
        "balls": {"data": [
            {
                "id": 1001, "inning": 2, "ball": "7.2", "batsman_id": 1, "bowler_id": 2,
                "batsman": {"fullname": "Alex Batter"}, "bowler": {"fullname": "Sam Bowler"},
                "score": {"name": "Four", "runs": 4, "is_wicket": False},
            },
        ]},
    }

    bundle = sportmonks.normalize_fixture(fixture)
    assert bundle["match"]["match_id"] == "sportmonks-77"
    assert bundle["match"]["demo_mode"] is False
    assert bundle["match"]["data_label"] == "LIVE · SPORTMONKS"
    assert bundle["match"]["phase"] == "chase"
    assert bundle["match"]["team_batting"]["name"] == "Valley Foxes"
    assert bundle["match"]["first_innings"] == {
        "team": "HH", "runs": 130, "wickets": 5, "overs": "20",
    }
    assert bundle["match"]["current_score"] == {
        "runs": 45, "wickets": 1, "overs": "7.2", "legal_balls": 44,
    }
    assert bundle["deliveries"][-1]["batter"] == "Alex Batter"
    assert bundle["deliveries"][-1]["score_after"] == 45
    assert bundle["players"][0]["batting"]["runs"] == 25
    assert bundle["players"][1]["bowling"]["wickets"] == 1
    assert bundle["events"][-1]["event_type"] == "four"
    from app.services.win_probability import _state
    prediction_state = _state({"match": bundle["match"], "deliveries": bundle["deliveries"]})
    assert prediction_state["runs_required"] == 86
    assert prediction_state["balls_remaining"] == 76
    assert prediction_state["wickets_remaining"] == 9


def test_sportmonks_errors_do_not_fall_back_to_demo(authenticated_client, monkeypatch):
    async def failed_provider_call():
        raise HTTPException(status_code=502, detail="Sportmonks token was rejected.")

    from fastapi import HTTPException

    monkeypatch.setattr(get_settings(), "sportmonks_api_token", "test-token")
    monkeypatch.setattr(cricket_data, "list_live_matches", failed_provider_call)
    response = authenticated_client.get("/api/matches")
    assert response.status_code == 502
    assert response.json()["detail"] == "Sportmonks token was rejected."


def test_live_match_list_uses_sportmonks_without_demo_fallback(authenticated_client, monkeypatch):
    async def live_matches():
        return []

    monkeypatch.setattr(get_settings(), "sportmonks_api_token", "test-token")
    monkeypatch.setattr(cricket_data, "list_live_matches", live_matches)
    response = authenticated_client.get("/api/matches")
    assert response.status_code == 200
    assert response.json() == {"matches": [], "source": "sportmonks", "live": True}
