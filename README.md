# CodePilot AI

> AI-powered code review and engineering intelligence platform.

Automatically analyzes every GitHub Pull Request using static analysis tools and Gemini AI — surfacing risk scores, security findings, and actionable review comments directly in GitHub and on a team dashboard.

---

## Features

- **Automatic PR analysis** — webhook-triggered within seconds of a PR opening
- **Gemini AI review** — plain English summaries, inline suggestions, refactoring recommendations
- **Static analysis** — *planned:* Bandit, Pylint and ESLint integration (the pipeline already has a slot for it)
- **Rule engine** — large diffs, missing tests, hardcoded secrets, console.log detection
- **Risk scoring** — 0–100 score per PR; GitHub Check Run posted automatically
- **Repository health** — trend tracking across PR frequency, risk, security findings
- **Team insights** — weekly digests, contributor stats, finding breakdowns

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 15, TypeScript, TailwindCSS, Recharts |
| Backend | FastAPI (Python 3.12), SQLAlchemy (async) |
| Task Queue | Celery + Redis |
| Database | PostgreSQL 15 |
| AI | Google Gemini (`google-genai` SDK) |
| Deploy | Vercel (frontend) + Railway (backend) |
| CI/CD | GitHub Actions |

---

## Quick start

The complete, beginner-friendly instructions are in **[RUN_ME.md](./RUN_ME.md)**. The short version:

```bash
docker compose up -d                 # PostgreSQL + Redis
python setup_env.py                  # creates backend/.env and frontend/.env.local
cd backend && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && alembic upgrade head
uvicorn app.main:app --reload --port 8000
# 2nd terminal: celery -A app.tasks.analysis_tasks.celery_app worker --loglevel=info
# 3rd terminal: cd frontend && npm install && npm run dev
```

Open http://localhost:3000 and sign in with GitHub.

Further reading: [`docs/LEARNING_ROADMAP.md`](./docs/LEARNING_ROADMAP.md) (what to study) and
[`docs/codepilot-system-design.md`](./docs/codepilot-system-design.md) (architecture and design).

---

## Environment Variables

### Backend (`.env`)

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL async connection string |
| `REDIS_URL` | Redis connection string |
| `GITHUB_CLIENT_ID` | GitHub OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth App client secret |
| `GITHUB_WEBHOOK_SECRET` | Random hex string for webhook HMAC verification |
| `JWT_SECRET_KEY` | Secret for signing JWTs |
| `GEMINI_API_KEY` | Google AI Studio API key |
| `ENCRYPTION_KEY` | 64-char hex string (32 bytes) for encrypting GitHub tokens |

### Frontend (`.env.local`)

| Variable | Description |
|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API URL |
| `NEXT_PUBLIC_GITHUB_CLIENT_ID` | GitHub OAuth App client ID |

---

## Project Structure

```
codepilot/
├── backend/
│   ├── app/
│   │   ├── main.py              # FastAPI app entry point
│   │   ├── config.py            # Pydantic settings
│   │   ├── models/              # SQLAlchemy models
│   │   ├── routers/             # FastAPI route handlers
│   │   ├── services/
│   │   │   ├── analyzer/        # Diff parser, rule engine, aggregator
│   │   │   └── ai/              # Gemini review engine
│   │   └── tasks/               # Celery async analysis tasks
│   └── tests/
├── frontend/
│   ├── app/                     # Next.js App Router pages
│   ├── components/              # React components
│   └── lib/                     # API client, utilities
└── .github/workflows/           # CI/CD pipelines
```

---

## Running Tests

```bash
cd backend
pytest tests/ -v --cov=app
```

---

## Deployment

See the full [Deployment Guide](./docs/codepilot-system-design.md#13-deployment-guide) in the system design document.

- **Frontend** → Vercel (connect repo, set env vars, auto-deploys on `main`)
- **Backend API** → Railway (Docker service, `uvicorn app.main:app`)
- **Celery Worker** → Railway (same Docker image, different start command)
- **PostgreSQL** → Railway PostgreSQL plugin
- **Redis** → Railway Redis plugin
