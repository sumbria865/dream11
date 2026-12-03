# MatchMind backend

## Run locally (Windows PowerShell)

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
uvicorn app.main:app --reload --port 8000
```

Open `http://127.0.0.1:8000/docs` for the API explorer.

## Accounts

Registration and sign-in require MongoDB; accounts are not stored in the
temporary demo-data fallback. In `backend/.env`, set `MONGODB_URI` to your
Atlas connection string and set `AUTH_SECRET` to a new random value:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Keep `.env` private and never commit or share its contents. Restart the backend
after changing it. Passwords are stored as PBKDF2 hashes; the browser receives
an HttpOnly, SameSite=Lax session cookie that expires after seven days. The
matches and assistant APIs require a valid session. Chat messages are stored per
user and match for up to 90 days. For HTTPS deployments, set
`AUTH_COOKIE_SECURE=true` and update `CORS_ORIGINS` to the exact frontend origin.

Email verification and password reset use Resend. Set `RESEND_API_KEY`,
`EMAIL_FROM` (a verified Resend sender), and `PUBLIC_APP_URL` in the backend
environment. Without those settings, email-dependent actions return an explicit
configuration error; account registration remains available and marks the
email as unverified.

## Sportmonks live cricket

The backend supports Sportmonks Cricket API v2 livescores and fixture details.
Create a **new token** in your Sportmonks account, then add it only to
`backend/.env`:

```env
SPORTMONKS_API_TOKEN=your_new_token
SPORTMONKS_CACHE_SECONDS=15
```

Never put this token in the frontend or commit `.env`. Restart Uvicorn after
changing the file. With a token configured, `/api/matches` uses Sportmonks
livescores as its source; it does not silently substitute bundled demo matches
if Sportmonks errors or returns no live fixtures. The API caches provider
responses briefly to limit requests, and the frontend refreshes every 15
seconds. Your subscription must permit the requested livescore, lineup,
scoreboard and ball-by-ball includes.

The Sportmonks integration has not been validated against your account's live
response or plan yet. Provider coverage, rate limits and data entitlements are
controlled by Sportmonks. If there are no in-play/today fixtures, the app
shows an explicit empty state.

## Data

The two bundled matches are simulated and use fictional players. With an empty
`MONGODB_URI`, public health checks still work and the source can read
`app/data/demo_match.json`, but sign-in and the protected match/assistant APIs
are unavailable. To store and serve the matches from Atlas, set `MONGODB_URI`
in `backend/.env`, then seed the database:

```powershell
python seed.py
```

Seeding updates only the two bundled demo match IDs and their records in the
MatchMind collections. It does not clear unrelated matches.

## Endpoints and limitations

- Match, scorecard, player, event, facts, and catch-up endpoints are available.
- Configure `SPORTMONKS_API_TOKEN` to serve today's/in-play Sportmonks fixtures.
- Assistant endpoints use Gemini when `GEMINI_API_KEY` is configured and otherwise
  return deterministic match-based answers with `source: "local"`.
- `/api/matches/{match_id}/win-probability` serves a historical logistic-regression
  estimate during supported T20 chases. The included model was trained on male
  T20/T20I Cricsheet data through 2022 and evaluated on a time-separated
  2023–2026 holdout (201,424 chase states across 1,957 matches; Brier 0.104 vs
  0.248 constant-rate baseline).
  It rejects non-T20, pre-chase, and DLS-revised states. Estimates are not
  guarantees; simulated matches are clearly marked in the UI.
- `/api/health` reports configured integrations without exposing credentials.
- With no provider token, the bundled simulated matches remain the development
  source. Provider ball-by-ball details depend on subscription coverage.

The frontend can point at this backend by setting
`VITE_API_URL=http://localhost:8000/api` in `frontend/.env`.

Run backend tests from the activated environment with `python -m pytest`.

### Win-probability model

The checked-in JSON model artifact contains only logistic-regression weights,
scaler values, and evaluation metadata. Training requires a separately
downloaded Cricsheet T20 JSON archive and the optional training dependencies:

```powershell
pip install -r training-requirements.txt
python scripts/train_win_probability.py --archive C:\path\to\t20s_json.zip --train-through 2022
```

The underlying data is from [Cricsheet](https://cricsheet.org/) under the [Open
Data Commons Attribution License (ODC-BY) 1.0](https://opendatacommons.org/licenses/by/1-0/);
retain attribution when using or redistributing derived data/model outputs. The
raw archive is not bundled.
