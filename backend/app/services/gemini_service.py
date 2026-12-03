import asyncio
import json
import re
from typing import Any

from google import genai
from google.genai import types


def _json_object(text: str) -> dict[str, Any]:
    text = text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    data = json.loads(text)
    if not isinstance(data, dict):
        raise ValueError("Gemini did not return a JSON object")
    answer = data.get("answer")
    reasons = data.get("possible_reasons", [])
    if not isinstance(answer, str) or not answer.strip():
        raise ValueError("Gemini response has no answer")
    if not isinstance(reasons, list) or not all(isinstance(reason, str) for reason in reasons):
        raise ValueError("Gemini response has invalid possible_reasons")
    return {"answer": answer.strip(), "possible_reasons": reasons}


async def generate_answer(
    api_key: str,
    model: str,
    bundle: dict[str, Any],
    state: dict[str, Any],
    question: str,
    level: str,
    history: list[dict[str, str]],
) -> dict[str, Any]:
    match = bundle["match"]
    deliveries = bundle["deliveries"][-12:]
    players = []
    for player in bundle["players"]:
        players.append({
            "name": player["name"],
            "role": player["role"],
            "batting": player.get("batting"),
            "bowling": player.get("bowling"),
        })

    context = {
        "match": {
            "match_id": match["match_id"],
            "status": match.get("status", "unknown"),
            "format": match.get("format", "unknown"),
            "team_batting": match["team_batting"]["name"],
            "team_bowling": match["team_bowling"]["name"],
            "dls": match.get("dls"),
            "demo_mode": match["demo_mode"],
        },
        "current_state": state,
        "players": players,
        "recent_deliveries": deliveries,
    }

    system_prompt = (
        "You are MatchMind, an intelligent cricket companion. Answer the user's cricket "
        "question clearly and adapt it to the selected level. Use only the supplied match "
        "information and verified facts. You may explain general cricket rules and terminology "
        "without inventing match-specific details. Never invent scores, wickets, player "
        "performances, decisions, commentary, or statistics. Clearly separate tactical "
        "possibilities from confirmed information. Never claim to know a captain's actual "
        "intent. If the match data is insufficient, say that it is unavailable."
    )
    prompt = (
        f"{system_prompt}\n\n"
        f"Selected level: {level}\n"
        f"Recent conversation: {json.dumps(history[-6:], ensure_ascii=False)}\n"
        f"Match context: {json.dumps(context, ensure_ascii=False)}\n"
        f"User question: {question}\n\n"
        'Return JSON only in this shape: '
        '{"answer":"concise answer","possible_reasons":["optional tactical possibility"]}'
    )

    client = genai.Client(api_key=api_key)
    response = await asyncio.to_thread(
        client.models.generate_content,
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema={
                "type": "object",
                "properties": {
                    "answer": {"type": "string"},
                    "possible_reasons": {
                        "type": "array",
                        "items": {"type": "string"},
                    },
                },
                "required": ["answer", "possible_reasons"],
            },
        ),
    )
    return _json_object(response.text)
