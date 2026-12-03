import asyncio
import json
from pathlib import Path
from pymongo import AsyncMongoClient
from app.config import get_settings

DATA_FILE = Path(__file__).resolve().parent / "app" / "data" / "demo_match.json"

async def seed():
    settings = get_settings()
    if not settings.mongodb_uri:
        raise SystemExit("MONGODB_URI is empty. Set it in backend/.env before seeding.")
    with DATA_FILE.open("r", encoding="utf-8") as file:
        data = json.load(file)
    client = AsyncMongoClient(settings.mongodb_uri)
    db = client[settings.mongodb_db]
    await db.command("ping")
    collections = {
        "matches": "match",
        "players": "players",
        "deliveries": "deliveries",
        "match_events": "events",
        "partnerships": "partnerships",
    }
    for bundle in data["bundles"]:
        match_id = bundle["match"]["match_id"]
        await db.matches.replace_one({"match_id": match_id}, bundle["match"], upsert=True)
        for collection, key in collections.items():
            if key == "match":
                continue
            docs = []
            for index, item in enumerate(bundle[key]):
                doc = {**item, "match_id": match_id}
                if collection == "players":
                    doc["player_order"] = index
                docs.append(doc)
            target = db[collection]
            await target.delete_many({"match_id": match_id})
            if docs:
                await target.insert_many(docs)
    await db.matches.create_index("match_id", unique=True)
    await db.players.create_index([("match_id", 1), ("player_id", 1)], unique=True)
    await db.deliveries.create_index([("match_id", 1), ("seq", 1)], unique=True)
    await db.match_events.create_index([("match_id", 1), ("sequence_number", 1)], unique=True)
    await db.partnerships.create_index([("match_id", 1), ("wicket_no", 1)], unique=True)
    await client.close()
    print(f"Seeded {len(data['bundles'])} MatchMind demo matches.")

if __name__ == "__main__":
    asyncio.run(seed())
