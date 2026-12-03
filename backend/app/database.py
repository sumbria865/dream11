from pymongo import AsyncMongoClient
from app.config import get_settings

_client: AsyncMongoClient | None = None
_db = None


async def connect_database():
    global _client, _db

    settings = get_settings()

    if not settings.mongodb_uri:
        _client = None
        _db = None
        print("MongoDB URI not configured. Using JSON fallback.")
        return

    _client = AsyncMongoClient(
        settings.mongodb_uri,
        serverSelectionTimeoutMS=5000
    )

    _db = _client[settings.mongodb_db]

    await _db.command("ping")
    await create_indexes()

    print("Connected to MongoDB successfully.")


async def create_indexes():
    if _db is None:
        return

    await _db.deliveries.create_index(
        [("match_id", 1), ("seq", 1)], unique=True
    )
    await _db.match_events.create_index(
        [("match_id", 1), ("sequence_number", 1)], unique=True
    )
    await _db.players.create_index(
        [("match_id", 1), ("player_id", 1)], unique=True
    )
    await _db.partnerships.create_index(
        [("match_id", 1), ("wicket_no", 1)], unique=True
    )
    await _db.matches.create_index("match_id", unique=True)
    await _db.users.create_index("email", unique=True)
    await _db.auth_sessions.create_index("token_id", unique=True)
    await _db.auth_sessions.create_index("expires_at", expireAfterSeconds=0)
    await _db.chat_messages.create_index(
        [("user_id", 1), ("match_id", 1), ("created_at", 1)]
    )
    await _db.chat_messages.create_index("created_at", expireAfterSeconds=90 * 24 * 60 * 60)


def get_database():
    return _db


async def close_database():
    global _client, _db

    if _client is not None:
        await _client.close()

    _client = None
    _db = None