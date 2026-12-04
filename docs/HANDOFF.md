# MatchMind: Handoff for backend, database, Gemini and deployment

Give this file (or the whole project zip) to the AI coding assistant at the start of the next session.
It contains everything needed to build the backend without seeing the earlier conversation.

---

## 0. Where we are

**Current state:** React + TypeScript + Vite frontend, FastAPI backend, account flows, MongoDB persistence, optional Gemini explanations, simulated ball-by-ball data, analytics, player comparison, match discovery, and a Sportmonks live-data integration.

**Provider boundary:** the current Sportmonks integration supplies live scores and individual fixture details, not a verified upcoming schedule or completed-match archive. The UI must keep unsupported schedule/history states explicit and must not invent fixtures or results.

**Project brief (original PRD):** AI cricket companion. Three promises: "Catch me up", "Explain it to me", "Show me why it matters". Python calculates all numbers. Gemini only turns verified numbers into plain-language explanations and must never invent facts.

---

## 1. How the frontend talks to the backend

`frontend/src/services/api.ts` is the only file that makes HTTP calls. It reads `VITE_API_URL` (for example `http://localhost:8000/api`).

- Empty `VITE_API_URL` means demo mode (local JSON plus offline assistant).
- If set, every call goes to the backend. **If a call fails or returns an error status, the frontend automatically falls back to local data** and shows a "Backend not reachable" note. So the backend may return `503` when Gemini is unavailable and the UI stays usable.

The exact JSON shapes are TypeScript interfaces in `frontend/src/types.ts`. **Pydantic models in `backend/app/schemas/` must mirror them field for field.**

### Endpoints (all under the `/api` prefix)

| Method | Path | Response |
|---|---|---|
| GET | `/api/health` | `{"status": "ok"}` |
| GET | `/api/matches` | `{"matches": Match[]}` |
| GET | `/api/matches/{id}` | `{"match": Match}` |
| GET | `/api/matches/{id}/scorecard` | `{"deliveries": Delivery[], "partnerships": Partnership[]}` (ball by ball, ordered by `seq`) |
| GET | `/api/matches/{id}/players` | `{"players": Player[]}` |
| GET | `/api/matches/{id}/events` | `{"events": MatchEvent[]}` (ordered by `sequence_number`) |
| GET | `/api/matches/{id}/analytics` | Optional for now (frontend computes charts locally). Return over summaries, momentum, run-rate series so charts can move server-side later |
| GET | `/api/matches/{id}/catchup?window=2\|5\|10\|innings&level=beginner\|regular\|expert` | `CatchupResponse` |
| GET | `/api/matches/{id}/facts` | `FactsResponse` (serve `cricket_facts.json`) |
| POST | `/api/assistant/ask` | body `AskRequest` returns `AskResponse` |
| POST | `/api/assistant/summarize` | body `{match_id, scope: "match", level}` returns `{text, source}` |
| POST | `/api/assistant/simplify-commentary` | body `SimplifyRequest` returns `SimplifyResponse` |

Rules: validate all inputs (Pydantic, `level` is an enum, `question` max 500 chars, `commentary` max 800 chars, `window` is an enum, unknown match id returns `404`). Errors use FastAPI's default `{"detail": "..."}`. `source` is `"gemini"` for model output (the frontend shows a "Gemini" tag instead of "Offline demo answer").

---

## 2. Data and database

**Seed file:** `backend/app/data/demo_match.json` (identical to the frontend copy). Shape: `{ "simulated": true, "bundles": [ {match, players, deliveries, events, partnerships}, ... ] }`. Two bundles:

1. `ind-aus-t20-demo-1`: India chasing 196, **164/4 after 18.2 overs**, need 32 from 10 balls, required rate 19.2. Sethi 60 (42), Deshmukh 53* (31).
2. `ind-aus-t20-demo-2`: rain-affected. Target revised from 179 (20 overs) to 152 (15 overs) after 9.0 overs. **89/3 after 11.0 overs**, need 63 from 24, required rate 15.8. `dls.verified` is `false` (simulated sample).

All player names are **fictional**. Regenerate with `node scripts/generate_demo_data.mjs`.

**MongoDB collections** (database name from `MONGODB_DB`): `matches`, `players`, `deliveries`, `match_events`, `partnerships`, optional `chat_history`, `match_insights`. Store each bundle section with `match_id` on every document. Indexes: `deliveries (match_id, seq)`, `match_events (match_id, sequence_number)`, `players (match_id)`. Strip Mongo's `_id` before returning JSON.

**Seed script:** `backend/seed.py` reads the JSON and upserts into Atlas (idempotent).

**Demo mode must keep working without credentials:** if `MONGODB_URI` is empty, `cricket_data.py` reads the JSON file directly. Same for a missing `GEMINI_API_KEY`: return `503` from assistant endpoints (frontend falls back to its offline answer).

Use PyMongo's async API (`AsyncMongoClient`, PyMongo 4.13 or newer). Create the client once in FastAPI's lifespan.

---

## 3. Calculations Python must reproduce exactly

Reference implementation: `frontend/src/lib/analysis.ts` and `frontend/src/lib/momentum.ts`. Port them to `services/match_analysis.py` (pandas/numpy are allowed but plain Python is fine). Add pytest tests that check the demo numbers listed in section 7.

**Ball-by-ball is the source of truth.** Fields per delivery: `over` (1-based), `legal_ball_no` (cumulative legal balls after that delivery), `is_legal`, `runs_bat`, `extras`, `extra_type`, `total_runs`, `wicket`, `score_after`, `wickets_after`.

- Overs display: `f"{legal // 6}.{legal % 6}"`.
- **Target in force** at `legal` balls: if `match.dls` exists and `legal <= dls.interruption_after_balls` use `dls.original_target/original_overs`, otherwise `match.chase.target/overs` (the current, possibly revised values).
- `balls_remaining = max(overs*6 - legal, 0)`, `runs_required = max(target - score, 0)`, `wickets_remaining = 10 - wickets`.
- `crr = round(score / legal * 6, 1)` (0 if no balls). `rrr = round(runs_required / balls_remaining * 6, 1)` while chasing with runs still required; it is `None` during the first innings, after the target is reached, or when no balls remain.
- **Window (last N overs = last N×6 legal balls):** `start = max(0, end_legal - N*6)`. Include a legal delivery if `legal_ball_no > start`; include a non-legal delivery (wide or no-ball) if `legal_ball_no >= start`. Catch-up windows: `2` is 12 balls, `5` is 30, `10` is 60, `innings` is all balls. Window stats: runs, wickets, fours, sixes, dots (legal, zero runs, no wicket), run rate, start and end score, required rate at start and end, wicket deliveries, per-batter runs and balls, per-bowler balls, runs and wickets.
- Batter balls faced exclude wides and include no-balls. Bowler runs conceded = `runs_bat` + wide/no-ball extras (leg byes are not charged to the bowler); run-outs are not credited as bowler wickets.
- Strike rate = `runs / balls * 100` (1 decimal). Economy = `runs / balls * 6` (1 decimal).

### Momentum formula (internal indicator, not an official statistic and not a prediction)

Window = last 30 legal balls. Let `rrr` be the required rate (if `None`, treat factors 1, 4 and 5 as 0).
`clamp(x) = max(-1, min(1, x))`

| Factor | Weight | Value (−1 to +1) |
|---|---|---|
| Recent scoring vs required | 0.35 | `clamp((window_run_rate − rrr) / rrr)` |
| Wickets in last 5 overs | 0.25 | `−min(wickets_in_window, 3) / 3` |
| Boundary frequency | 0.15 | `clamp(boundaries_per_over − 1)` where `boundaries_per_over = (fours+sixes) / window_legal_balls × 6` |
| Current partnership pace | 0.10 | `clamp((partnership_run_rate − rrr) / rrr)` (partnership = deliveries since the last wicket) |
| Required rate and balls left | 0.15 | `clamp(1 − rrr / 12)` |

`score = round(50 + 50 × Σ(weight × value))` clamped to 0..100. Label: `>= 60` Gaining, `<= 40` Losing, otherwise Holding. Check value: match 1 gives **29 (Losing)**, match 2 gives **24 (Losing)**.

---

## 4. Gemini integration (backend only)

Library: `google-genai`. Read `GEMINI_API_KEY` and `GEMINI_MODEL` from env (confirm the current model name in Google's docs before deploying). Never expose the key to React.

**Flow for `/assistant/ask`:** validate request → load match from MongoDB → Python computes the facts (state, last-5-over window, last over, partnership, momentum, top performers, DLS block if present) → build a compact JSON context → call Gemini with the system prompt below → validate → respond.

**System prompt (from the PRD):**

> You are MatchMind, an intelligent cricket companion. Your purpose is to make cricket easy to understand and enjoyable for fans. Use only the match information and verified facts provided in the context. Explain statistics, cricket rules, match situations, and important events in clear language. Never invent scores, wickets, player performances, commentary, decisions, or statistics. Clearly separate confirmed match facts from possible tactical explanations. Never claim to know a captain's actual intention unless it is explicitly provided. If information is missing, acknowledge that it is unavailable. Adapt your explanation to the user's selected level: beginner, regular, or expert. Keep answers concise, useful, friendly, and contextual. When summarizing missed overs, prioritize wickets, boundaries, partnerships, important events, and changes in match momentum. Your role is to act like a knowledgeable friend explaining the game.

Recommended design decisions:

1. Ask Gemini for **JSON only**: `{"answer": str, "possible_reasons": [str]}` (use structured output / response schema).
2. **`confirmed_facts` is built by Python, not by the model**, from the same context, so the chips shown in the UI are always real numbers.
3. Validation step: extract numbers from the answer and check each appears in the context (or is a harmless constant such as 6 balls per over, or 10 wickets). If not, retry once, then return `503` so the frontend falls back.
4. DLS: only mention DLS numbers when `match.dls` exists, and say when `verified` is `false`. Never compute DLS.
5. Tactical questions (bowling changes, reviews): answer with possible reasons only, never claim the captain's intent.
6. Timeouts (about 15 s), one retry, never log the API key or full prompts with secrets.
7. Optional: write each Q&A to `chat_history`.

Catch-up (`/matches/{id}/catchup`): Python builds `stats`, `bullets` and `event_sequence_numbers` (see `localCatchup` in `localAssistant.ts` for the logic). Gemini only writes `headline` and `summary` from those numbers; fall back to the deterministic text if Gemini fails (then `source: "local"`).

Commentary simplifier: Gemini rewrites the supplied text in plain language at the chosen level and returns `terms` (jargon glossary). It must not add match facts that are not in the text.

---

## 5. Backend structure to create

```
backend/
├── requirements.txt, .env.example, seed.py, tests/
└── app/
    ├── main.py          FastAPI app, CORS, router include, lifespan (Mongo client)
    ├── config.py        pydantic-settings, reads env
    ├── database.py      AsyncMongoClient + JSON fallback switch
    ├── routes/          matches.py, analytics.py, assistant.py, players.py, catchup.py
    ├── services/        cricket_data.py, match_analysis.py, gemini_service.py, summary_service.py
    ├── schemas/         match.py, assistant.py  (mirror frontend/src/types.ts)
    └── data/demo_match.json
```

CORS: allow origins from `CORS_ORIGINS` (comma-separated). Local: `http://localhost:5173`. Production: add the Vercel URL.

Run locally (Windows PowerShell shown first, then macOS/Linux):

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate          # Windows
source .venv/bin/activate       # macOS/Linux
pip install -r requirements.txt
cp .env.example .env            # fill in values
uvicorn app.main:app --reload --port 8000
```

Then set `frontend/.env` to `VITE_API_URL=http://localhost:8000/api`.

---

## 6. Deployment plan

**MongoDB Atlas:** create a free cluster, a database user, and Network Access. For Render's free tier you will usually need to allow `0.0.0.0/0` (note this in the README as a trade-off, use a strong password). Put the connection string only in Render's env vars. Run `python seed.py` once against Atlas.

**Backend on Render (Web Service):** root directory `backend`, build command `pip install -r requirements.txt`, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`. Env vars: `GEMINI_API_KEY`, `GEMINI_MODEL`, `MONGODB_URI`, `MONGODB_DB`, `CORS_ORIGINS` (the Vercel URL). Free instances sleep when idle, so the first request can take about a minute (mention this in the README and warm it up before any demo). Health check path: `/api/health`.

**Frontend on Vercel:** root directory `frontend`, framework preset Vite, build `npm run build`, output `dist`. Env var `VITE_API_URL=https://<your-service>.onrender.com/api`. `frontend/vercel.json` already contains the SPA rewrite so page refreshes on `/analytics` etc. work. After the first deploy, add the Vercel URL to `CORS_ORIGINS` on Render and redeploy.

**Final checks:** open the deployed site, ask a question (tag should say "Gemini"), switch matches, test on a phone, confirm no secrets in the repo (`git log -p | grep -i key`), confirm `.env` is git-ignored.

---

## 7. Test checklist and known-good numbers

Match 1 (`ind-aus-t20-demo-1`): score 164/4, overs 18.2, legal balls 110, target 196 in 20 overs, runs required 32, balls remaining 10, wickets remaining 6, crr 8.9, rrr 19.2. Last 30 balls: 52 runs, 2 wickets, 4 fours, 2 sixes, rrr 12.6 to 19.2. Runs per over: `6,8,11,9,7,12,6,8,7,10,7,9,11,6,13,9,8,14,3`. Current batters: Deshmukh 53 (31) on strike, Verma 8 (5). Bowler: Hale 1/33 (3.2). Momentum 29.

Match 2 (`ind-aus-t20-demo-2`): 89/3, overs 11.0, target 152 in 15 overs, need 63 from 24, rrr 15.8, momentum 24. Runs per over: `6,7,11,6,9,13,6,7,7,8,9`.

Also test: unknown match returns 404; invalid `level` returns 422; Gemini unavailable returns 503 and the UI still answers; no secrets in responses; DLS block only appears when `match.dls` is present.

---

## 8. Decisions made on Day 1 (so they are not re-litigated)

- **Fictional players:** simulated stats are not attributed to real people.
- **Two demo matches** so match selection and the rain/DLS card can be demonstrated. The DLS numbers are labelled simulated, not official.
- **Offline assistant** (`localAssistant.ts`) exists as a fallback and as the reference for answer shapes. Keep it even after Gemini works.
- **Charts and momentum are computed in the frontend** from deliveries for now. Moving them to `/analytics` is optional polish.
- **Tailwind CSS v4** (CSS-first config in `src/index.css`, `@tailwindcss/vite` plugin), no `tailwind.config.js`.
- **Preferences** (selected match, explanation level) are stored in `localStorage`. Chat history lives in memory per session.
- **Facts and quiz** in `cricket_facts.json` are general cricket knowledge, review before final submission.

## 9. Known gaps and ideas for later

- Production JS bundle is about 1 MB (Recharts); could be split with dynamic imports.
- No automated frontend tests yet. Backend tests are part of Day 2.
- No live data provider. Keep a separate provider interface in `cricket_data.py` so a real API can be added later after checking coverage, pricing, rate limits and licensing.
- Real DLS only from a verified provider feed, never calculated.

---

## 10. How to resume

Start the next session with:

> I'm building MatchMind. Here is the project zip / `docs/HANDOFF.md`. The frontend is done. Please build the backend (FastAPI + MongoDB Atlas + demo-mode JSON fallback) exactly per section 1 to 5 of the handoff, create real files, run the tests in section 7, then connect the frontend by setting `VITE_API_URL`. Do Gemini next (section 4), then deployment (section 6).
