# MatchMind: an AI cricket companion

> Understand the match, not just the score.

MatchMind explains a cricket match instead of only showing the scoreboard: what you missed, what is happening, and why a moment matters. Stack: React + TypeScript + Vite (frontend), FastAPI + MongoDB Atlas (backend), Gemini assistant, and an optional Sportmonks live-data integration.

**Status: the app has email/password accounts, analytics, a ball-by-ball demo replay, and a Sportmonks Cricket API v2 integration. Configure a private provider token to load live fixtures; without one, the app uses clearly labeled bundled sample data.**
See `docs/HANDOFF.md` for the full plan and API contract.

> Bundled sample scorecards are simulated and use fictional player names. Provider data is shown only when the configured integration supplies it.

## What works today

| Screen | Route | Highlights |
|---|---|---|
| Home / dashboard | `/` | Scoreboard, chase rails, ball-by-ball demo replay, current batters and bowler, match summary and key events |
| Matches | `/matches` | Provider-confirmed live fixtures, searchable scorecards, and explicit unavailable states for schedules and completed results |
| AI Explainer | `/explainer` | Chat, beginner/regular/expert levels, commentary simplifier, confirmed facts separated from possible reasons |
| Analytics | `/analytics` | Run progression, run-rate chart, historical T20 chase win-probability estimate, momentum indicator, turning points, pressure meter, what-if simulator and over-by-over table |
| Players | `/players` | Searchable match roster, team/role filters, player cards, batter comparison and this-match batter-vs-bowler figures |
| Catch-up | `/catchup` | Visual recap, saved key moments, event timeline, facts and quiz |
| Features | `/roadmap` | See only the features available in this build and their demo-data limitations |

Accounts are required to use the app. Register with an email and a password of
at least 10 characters; the backend stores a password hash and uses an
HttpOnly session cookie. MongoDB Atlas and a private backend `AUTH_SECRET` are
required for sign-in and persisted chat history. Chat history is scoped to the
signed-in user and match, and expires after 90 days. Email verification and
password reset use Resend when `RESEND_API_KEY`, `EMAIL_FROM`, and
`PUBLIC_APP_URL` are configured.

Set `SPORTMONKS_API_TOKEN` in `backend/.env` to load Sportmonks live scores and
fixture details. The current integration does not provide upcoming schedules
or a completed-match archive. Without this token, the app uses two simulated demo matches:
a chase at **164/4 after 18.2 overs needing 196**, and a rain-affected chase
with a simulated revised target. Account registration and sign-in always
require MongoDB.

The homepage's replay controls are for bundled demo scorecards. When
Sportmonks is configured, the dashboard displays the latest deliveries and
refreshes the score snapshot every 15 seconds. The provider data depends on
your Sportmonks plan and league coverage.

The assistant uses Gemini when `GEMINI_API_KEY` is configured and clearly labels
calculated local answers when Gemini is unavailable. Analytics includes a
historical T20 chase model trained on Cricsheet ball-by-ball data. Its time-based
holdout covers 2023–2026 (201,424 chase states across 1,957 matches): Brier
score 0.104 vs 0.248 for a historical-rate baseline. It is not a guarantee,
does not support DLS-revised chases, and should not be treated as a live
forecast for simulated matches.
Momentum and what-if scenario calculations remain analytical aids, not
match-result predictions.

The model is derived from Cricsheet match data under the [Open Data Commons
Attribution License (ODC-BY) 1.0](https://opendatacommons.org/licenses/by/1-0/).
Attribution: [Cricsheet](https://cricsheet.org/). The backend model artifact includes its dataset
attribution and evaluation metadata. To retrain, download Cricsheet's T20 JSON
archive, install `backend/training-requirements.txt`, and run:

```powershell
cd backend
pip install -r training-requirements.txt
python scripts/train_win_probability.py --archive C:\path\to\t20s_json.zip --train-through 2022
```

Only publish/use a regenerated model when its time-separated Brier score beats
the reported constant-rate baseline. The source archive is not included in the
app bundle.

Player cards use initials rather than portraits, so sample player names are not presented as real people.

The Matches page only labels provider-confirmed live fixtures as live. Upcoming
fixtures and completed results are not fabricated when the configured provider
does not supply those records. Historical player form, favorites, alerts, and a
personalized dashboard need additional historical data or account-preference
storage and are not available in this build. Player comparisons, momentum,
score trends, and AI explanations use the selected match data only.

## Run the frontend locally

Requirements: Node.js 20 or newer.

```bash
cd frontend
npm install
cp .env.example .env     # on Windows: copy .env.example .env
npm run dev              # opens http://localhost:5173
```

Other commands: `npm run build` (production build), `npm run preview` (serve the build), `npm run typecheck`.

## Project structure

```
MATCHMIND/
├── README.md
├── docs/HANDOFF.md              <- start here for the backend
├── scripts/generate_demo_data.mjs   builds the simulated ball-by-ball data
├── frontend/
│   ├── index.html, vite.config.ts, tsconfig*.json, vercel.json, .env.example
│   └── src/
│       ├── main.tsx, App.tsx, index.css, types.ts
│       ├── pages/        Dashboard, Matches, Explainer, Analytics, Players, CatchUp
│       ├── components/   ScoreCard, MatchStats, BallDots, AIChat, Charts, MomentumChart,
│       │                 PlayerCard, MatchTimeline, EventHighlight, DLSCard, OverTable,
│       │                 FactsPanel, Navbar, Sidebar, BottomNav, FloatingAssistant, MatchSelector, ui
│       ├── context/MatchContext.tsx   selected match, level, chat, derived state
│       ├── services/                  authenticated account and match API clients
│       ├── lib/          analysis.ts, momentum.ts, localAssistant.ts, glossary.ts, ...
│       └── data/         demo_matches.json, cricket_facts.json
└── backend/                     <- built next (folders and seed data are ready)
    ├── requirements.txt, .env.example
    └── app/ routes/ services/ schemas/ data/demo_match.json
```

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `VITE_API_URL` | `frontend/.env` | FastAPI URL; required for account registration and sign-in |
| `MONGODB_URI`, `AUTH_SECRET`, `AUTH_COOKIE_SECURE`, `CORS_ORIGINS` | `backend/.env` | Account, chat-history and CORS configuration |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | `backend/.env` | Optional Gemini-powered match explanations |
| `SPORTMONKS_API_TOKEN` | `backend/.env` | Optional live cricket feed; access depends on provider plan |
| `RESEND_API_KEY`, `EMAIL_FROM`, `PUBLIC_APP_URL` | `backend/.env` | Email verification and password-reset links |

The backend's public `/api/health` endpoint reports whether integrations are
configured. A configured Sportmonks token does not guarantee fixture coverage;
the account plan and current provider feed determine whether live matches are
available. The bundled historical T20 model powers chase estimates when the
backend is available; unsupported match formats and DLS-revised chases are
clearly reported rather than estimated.

### Deploying frontend on Vercel with the Render backend

The Vercel rewrite in `frontend/vercel.json` sends `/api/*` requests through
the frontend's own origin to the Render API. Production frontend builds always
use this same-origin `/api` route, even if a stale `VITE_API_URL` value still
points directly at Render. This keeps the HttpOnly session cookie on the
frontend's origin. For local development, set `VITE_API_URL` to the local
FastAPI URL. On Render, set `AUTH_COOKIE_SECURE=true` and
`PUBLIC_APP_URL` to the exact Vercel site URL; add that same URL to
`CORS_ORIGINS` if making direct cross-origin API calls. Keep `AUTH_SECRET`,
MongoDB URI, and provider credentials only in Render's environment settings.
After deploying, check `https://your-site.vercel.app/api/health`, then sign
out and sign in again to receive a same-site session cookie.

## Regenerating demo data

```bash
node scripts/generate_demo_data.mjs
```
Writes `frontend/src/data/demo_matches.json` and `backend/app/data/demo_match.json`. The script verifies the totals (164/4 in 18.2 overs) before writing.

## Progress log

- [x] Day 1: frontend (all 5 screens, design system, responsive, offline assistant, charts, demo data)
- [ ] Day 2: FastAPI, MongoDB Atlas, match/player/event/analytics endpoints, connect frontend
- [ ] Day 3: Gemini service, explainer, commentary simplifier, catch-up summaries, fallbacks
- [ ] Day 4: polish, tests of calculations, README screenshots
- [ ] Day 5: deploy backend (Render), frontend (Vercel), final test, submission note


updtaed
# MatchMind backend

## Local setup (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open `http://localhost:8000/docs` for interactive API documentation.

MongoDB Atlas is required for account registration and sign-in. Set `MONGODB_URI` and a private random `AUTH_SECRET` in `.env`, then run `python seed.py` to load demo match data.

Generate the backend secret with:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Set the frontend API URL in `frontend/.env`:

```env
VITE_API_URL=http://localhost:8000/api
```

Assistant responses use deterministic local logic; Gemini and a live match-data provider are not connected.
