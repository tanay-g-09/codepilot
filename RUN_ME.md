# RUN_ME — get CodePilot AI running on your computer

Follow the steps in order. Each step says what it does and what you should see.
Budget about **30–40 minutes** the first time.

> **Tip:** you will have **4 terminal windows** open at the end: (1) backend API, (2) worker,
> (3) frontend, and (4) a spare one for commands. In VS Code use *Terminal → New Terminal* (the
> `+` button) to open more.

---

## Step 0 — Install these once

| Tool | Get it from | Check it worked |
|---|---|---|
| Python **3.12 or newer** | https://python.org/downloads (Windows: tick **"Add Python to PATH"**) | `python --version` |
| Node.js **20 or newer** (LTS) | https://nodejs.org | `node --version` |
| Docker Desktop | https://docker.com/products/docker-desktop (open it and wait until it says *running*) | `docker --version` |

> macOS/Linux: if `python` is not found, use `python3` everywhere below.
> Windows: if `python` is not found, use `py`.

Unzip the project and open a terminal **inside the `codepilot` folder**.

---

## Step 1 — Start the database and Redis

```bash
docker compose up -d
```

This starts PostgreSQL (stores your data) and Redis (the job queue) in the background.
Check with `docker compose ps` — both should say *running / healthy*.

---

## Step 2 — Create a GitHub OAuth App (this is what makes "Sign in with GitHub" work)

1. Go to https://github.com/settings/developers → **OAuth Apps** → **New OAuth App**
2. Fill in:
   - **Application name:** `CodePilot (local)`
   - **Homepage URL:** `http://localhost:3000`
   - **Authorization callback URL:** `http://localhost:3000/callback`  ← must match exactly
3. Click **Register application**, then **Generate a new client secret**.
4. Keep that page open — you need the **Client ID** and **Client Secret** in the next step.

*(Optional)* Get a free Gemini key at https://aistudio.google.com/app/apikey. Without it the app
still works; you just won't get the AI summary.

---

## Step 3 — Create your settings files

From the `codepilot` folder:

```bash
python setup_env.py
```

It asks for the three values above, generates all the random secrets for you, and writes
`backend/.env` and `frontend/.env.local`.

---

## Step 4 — Set up and start the backend

Open a terminal in the `backend` folder.

**macOS / Linux**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

**Windows (PowerShell)**
```powershell
cd backend
py -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

- `alembic upgrade head` creates all the database tables.
- You should see `Uvicorn running on http://127.0.0.1:8000`.
- Open http://localhost:8000/docs — you'll see the interactive API documentation. ✅

Leave this terminal running.

---

## Step 5 — Start the worker (does the actual analysis)

Open a **second terminal**, go to `backend`, activate the virtual environment again, then:

**macOS / Linux**
```bash
cd backend
source .venv/bin/activate
celery -A app.tasks.analysis_tasks.celery_app worker --loglevel=info
```

**Windows (PowerShell)** — the `--pool=solo` part is required on Windows
```powershell
cd backend
.venv\Scripts\Activate.ps1
celery -A app.tasks.analysis_tasks.celery_app worker --loglevel=info --pool=solo
```

You should see `celery@... ready.` ✅ Leave it running. **Analyses only happen while this is running.**

---

## Step 6 — Start the frontend

Open a **third terminal**:

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:3000 → **Sign in with GitHub**. ✅

---

## Step 7 — Use it

1. After signing in, click **Connect Repository** (top right) and type one of **your own** repositories as `your-username/repo-name`.
2. On **Pull Requests**, click **Sync** to import its pull requests from GitHub.
3. Click a pull request. If it has no analysis yet, click **Analyze this PR** (or **Re-run Analysis**). After ~10–60 seconds you get a risk score, findings
   grouped as Blocking / Warning / Suggestion, the changed files with a diff viewer, and (if you set a Gemini key) an AI review.
4. Open **Insights** in the sidebar to see weekly stats and the health trend.

### Why not fully automatic?

GitHub can only send "a PR was opened" notifications (webhooks) to a **public** address, and
`localhost` isn't public. Locally, use **Sync** and then **Analyze this PR** / **Re-run Analysis**. Automatic analysis starts
working once the backend is deployed (or exposed with a tunnel like [ngrok](https://ngrok.com)
with `APP_URL` set to the public address in `backend/.env`).

---

## Run the tests

```bash
cd backend
source .venv/bin/activate          # Windows: .venv\Scripts\Activate.ps1
pytest                              # 59 tests; the 3 database tests are skipped by default
```

To also run the database pipeline tests, point them at a **throw-away** database (they create
and delete tables!):

```bash
# macOS / Linux — first create it once:
docker compose exec postgres createdb -U codepilot codepilot_test
TEST_DATABASE_URL=postgresql+asyncpg://codepilot:codepilot_dev@localhost:5432/codepilot_test pytest
```
```powershell
# Windows PowerShell
docker compose exec postgres createdb -U codepilot codepilot_test
$env:TEST_DATABASE_URL="postgresql+asyncpg://codepilot:codepilot_dev@localhost:5432/codepilot_test"; pytest
```

---

## Troubleshooting

| Problem | Fix |
|---|---|
| `docker compose` not found / can't connect | Open Docker Desktop and wait until it says it's running. Try `docker-compose` (with a dash) on old installs. |
| `port is already allocated` (5432 or 6379) | Another Postgres/Redis is running. Stop it, or change the left-hand port number in `docker-compose.yml` and in `backend/.env`. |
| `pydantic ... Field required` when starting the backend | `backend/.env` is missing or incomplete. Re-run `python setup_env.py`, and run commands from inside `backend/`. |
| `alembic ... connection refused` | Docker isn't running or `docker compose up -d` wasn't run. |
| "Authentication failed" after GitHub login | The OAuth callback URL on GitHub must be exactly `http://localhost:3000/callback`, and Client ID/Secret in `backend/.env` must match. Also GitHub codes are single-use: just click Sign in again. |
| Analysis stays "pending" forever | The worker (Step 5) isn't running. |
| Analysis shows "failed" | Look at the worker terminal — the real error is printed there. Most common: wrong repo access/token (sign out and in again) or no internet. |
| AI Review says "unavailable" | No `GEMINI_API_KEY`, or the model name is outdated. Set `GEMINI_MODEL` in `backend/.env` to a current model from https://ai.google.dev/gemini-api/docs/models. |
| Windows: worker crashes with `ValueError: not enough values to unpack` | You forgot `--pool=solo`. |
| `npm install` errors about versions | Make sure `node --version` is 20 or higher. |

---

## What is and isn't built (honest status)

**Works and is tested:** GitHub login (OAuth + JWT), connecting repos, syncing PRs, webhook
receiver with signature verification, diff parser, rule engine (large diffs, missing tests,
hardcoded secrets, TODOs, duplicate imports, `console.log`), risk scoring, Gemini AI review,
GitHub check-run posting, repository health score, weekly insights, contributor stats, and the
dashboard UI.

**Not built yet** (good next projects — see `docs/LEARNING_ROADMAP.md`): Bandit / Pylint / ESLint
integration, test-coverage / bug-density / complexity metrics, vector database + semantic code
search, AI chat with the repository, refresh-token flow, and deployment automation.

**Not verified here:** the real GitHub and Gemini calls (they need your credentials and
internet), `docker build` of the backend image, and the actual deployment to Vercel/Render/Neon (steps are in `docs/FREE_DEPLOYMENT.md`). The rest was
run against real PostgreSQL and Redis.
