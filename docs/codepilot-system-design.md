# CodePilot AI — Complete System Design

> AI-Powered Code Review and Engineering Intelligence Platform

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Tech Stack Rationale](#2-tech-stack-rationale)
3. [Folder Structure](#3-folder-structure)
4. [Database Schema (SQL)](#4-database-schema-sql)
5. [API Specification](#5-api-specification)
6. [Authentication Flow](#6-authentication-flow)
7. [GitHub Integration Flow](#7-github-integration-flow)
8. [AI Analysis Flow](#8-ai-analysis-flow)
9. [Sprint Plan](#9-sprint-plan)
10. [CI/CD Pipeline](#10-cicd-pipeline)
11. [Security Checklist](#11-security-checklist)
12. [Testing Strategy](#12-testing-strategy)
13. [Deployment Guide](#13-deployment-guide)
14. [Resume Bullet Points](#14-resume-bullet-points)

---

## 1. Project Overview

CodePilot AI is a SaaS platform that monitors GitHub repositories, analyzes every Pull Request using static analysis tools (Bandit, Pylint, ESLint) and the Gemini LLM, and surfaces actionable review comments, risk scores, and engineering health metrics to development teams.

### Core value loop

```
PR opened on GitHub
  → Webhook fires to CodePilot
    → Celery job fetches diff
      → Static analysis + Gemini review run in parallel
        → Findings aggregated into risk score
          → AI summary posted as GitHub Check
            → Dashboard updated with repo health trends
```

---

## 2. Tech Stack Rationale

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js 15 + TypeScript | App Router, RSC, type safety |
| UI | ShadCN + TailwindCSS | Accessible, composable primitives |
| Backend | FastAPI (Python) | Async-native, auto OpenAPI docs |
| Task queue | Celery + Redis | PR analysis must be async, not blocking |
| Database | PostgreSQL | ACID, JSON columns for findings, indexable |
| Cache | Redis | Session tokens, rate limiting, job results |
| AI | Gemini API (gemini-1.5-pro) | Long context window handles large diffs |
| Static analysis | Bandit + Pylint + ESLint | Language-specific, runs in subprocess |
| Vector DB (Phase 4) | Pinecone or pgvector | Semantic code search over PR history |
| Deploy | Vercel (frontend) + Railway (backend) | Zero-config, env injection |
| CI/CD | GitHub Actions | Docker build → test → deploy |

---

## 3. Folder Structure

```
codepilot/
├── frontend/                          # Next.js 15 application
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   └── callback/page.tsx      # GitHub OAuth callback
│   │   ├── dashboard/
│   │   │   ├── page.tsx               # Main dashboard
│   │   │   ├── repositories/
│   │   │   │   ├── page.tsx           # Repo list
│   │   │   │   └── [id]/
│   │   │   │       ├── page.tsx       # Repo overview
│   │   │   │       └── prs/
│   │   │   │           └── [prId]/page.tsx  # PR analysis detail
│   │   │   └── settings/page.tsx
│   │   ├── api/
│   │   │   └── auth/[...nextauth]/route.ts
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── ui/                        # ShadCN primitives
│   │   ├── charts/
│   │   │   ├── HealthScoreGauge.tsx
│   │   │   ├── PRActivityChart.tsx
│   │   │   └── FindingsBySeverity.tsx
│   │   ├── pr/
│   │   │   ├── PRCard.tsx
│   │   │   ├── FindingsList.tsx
│   │   │   └── AISummaryPanel.tsx
│   │   └── repo/
│   │       ├── RepoCard.tsx
│   │       └── HealthScoreCard.tsx
│   ├── lib/
│   │   ├── api.ts                     # Typed fetch client
│   │   ├── auth.ts                    # NextAuth config
│   │   └── utils.ts
│   ├── types/
│   │   └── index.ts                   # Shared TypeScript types
│   ├── next.config.ts
│   ├── tailwind.config.ts
│   └── package.json
│
├── backend/                           # FastAPI application
│   ├── app/
│   │   ├── main.py                    # FastAPI app + CORS + middleware
│   │   ├── config.py                  # Pydantic settings from env
│   │   ├── database.py                # SQLAlchemy async engine
│   │   ├── models/
│   │   │   ├── user.py
│   │   │   ├── repository.py
│   │   │   ├── pull_request.py
│   │   │   ├── pr_analysis.py
│   │   │   ├── finding.py
│   │   │   └── repo_health_score.py
│   │   ├── schemas/                   # Pydantic request/response schemas
│   │   │   ├── user.py
│   │   │   ├── repository.py
│   │   │   ├── pull_request.py
│   │   │   ├── pr_analysis.py
│   │   │   └── finding.py
│   │   ├── routers/
│   │   │   ├── auth.py                # GitHub OAuth + JWT issue
│   │   │   ├── repositories.py        # Connect/list/sync repos
│   │   │   ├── pull_requests.py       # List + trigger analysis
│   │   │   ├── analyses.py            # Get analysis results
│   │   │   ├── insights.py            # Health scores, trends
│   │   │   └── webhooks.py            # GitHub webhook receiver
│   │   ├── services/
│   │   │   ├── github_service.py      # GitHub API client wrapper
│   │   │   ├── analyzer/
│   │   │   │   ├── diff_parser.py     # Parse unified diffs
│   │   │   │   ├── rule_engine.py     # Large diff, no tests, etc.
│   │   │   │   ├── static_analysis.py # Bandit/Pylint/ESLint subprocess
│   │   │   │   └── aggregator.py      # Merge findings, compute score
│   │   │   ├── ai/
│   │   │   │   ├── gemini_client.py   # Gemini API wrapper
│   │   │   │   ├── prompts.py         # Prompt templates
│   │   │   │   └── review_engine.py   # Orchestrate AI review
│   │   │   └── insights_service.py    # Health score computation
│   │   ├── tasks/
│   │   │   ├── celery_app.py          # Celery + Redis config
│   │   │   └── analysis_tasks.py      # Async analysis worker
│   │   ├── middleware/
│   │   │   ├── auth_middleware.py     # JWT validation
│   │   │   └── rate_limiter.py        # Redis-backed rate limits
│   │   └── utils/
│   │       ├── jwt.py
│   │       └── crypto.py              # HMAC signature verification
│   ├── migrations/                    # Alembic migrations
│   ├── tests/
│   │   ├── unit/
│   │   │   ├── test_rule_engine.py
│   │   │   ├── test_diff_parser.py
│   │   │   └── test_gemini_client.py
│   │   ├── integration/
│   │   │   ├── test_webhook_flow.py
│   │   │   └── test_analysis_pipeline.py
│   │   └── conftest.py
│   ├── Dockerfile
│   ├── requirements.txt
│   └── pyproject.toml
│
├── .github/
│   └── workflows/
│       ├── ci.yml                     # PR checks: lint + test
│       └── deploy.yml                 # Main branch → Railway + Vercel
│
├── docker-compose.yml                 # Local dev: postgres + redis
├── docker-compose.test.yml
└── README.md
```

---

## 4. Database Schema (SQL)

```sql
-- Enable UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Users (GitHub OAuth)
CREATE TABLE users (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    github_id     TEXT NOT NULL UNIQUE,
    username      TEXT NOT NULL,
    email         TEXT,
    avatar_url    TEXT,
    access_token  TEXT NOT NULL,           -- encrypted at application layer
    created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Repositories
CREATE TABLE repositories (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    github_repo_id   TEXT NOT NULL UNIQUE,
    full_name        TEXT NOT NULL,          -- e.g. "tanay/my-app"
    default_branch   TEXT NOT NULL DEFAULT 'main',
    webhook_id       TEXT,                   -- GitHub webhook ID for cleanup
    webhook_active   BOOLEAN NOT NULL DEFAULT FALSE,
    last_synced_at   TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_repositories_owner ON repositories(owner_id);

-- Pull Requests (synced from GitHub)
CREATE TABLE pull_requests (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repo_id          UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    github_pr_number INT NOT NULL,
    title            TEXT NOT NULL,
    body             TEXT,
    author_login     TEXT NOT NULL,
    state            TEXT NOT NULL CHECK (state IN ('open', 'closed', 'merged')),
    base_branch      TEXT NOT NULL,
    head_branch      TEXT NOT NULL,
    additions        INT NOT NULL DEFAULT 0,
    deletions        INT NOT NULL DEFAULT 0,
    changed_files    INT NOT NULL DEFAULT 0,
    github_url       TEXT NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL,
    merged_at        TIMESTAMPTZ,
    synced_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(repo_id, github_pr_number)
);

CREATE INDEX idx_prs_repo ON pull_requests(repo_id);
CREATE INDEX idx_prs_state ON pull_requests(state);

-- PR Analyses (one per analysis run; a PR may be re-analyzed)
CREATE TABLE pr_analyses (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pr_id            UUID NOT NULL REFERENCES pull_requests(id) ON DELETE CASCADE,
    user_id          UUID REFERENCES users(id),
    status           TEXT NOT NULL CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    risk_score       INT CHECK (risk_score BETWEEN 0 AND 100),
    ai_summary       TEXT,
    ai_suggestions   JSONB,                  -- array of suggestion strings
    rule_findings    JSONB,                  -- rule engine output
    static_findings  JSONB,                  -- bandit/pylint/eslint output
    error_message    TEXT,
    analyzed_at      TIMESTAMPTZ,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_analyses_pr ON pr_analyses(pr_id);
CREATE INDEX idx_analyses_status ON pr_analyses(status);

-- Individual findings (normalised for querying)
CREATE TABLE findings (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    analysis_id      UUID NOT NULL REFERENCES pr_analyses(id) ON DELETE CASCADE,
    category         TEXT NOT NULL CHECK (category IN (
                         'code_smell', 'security', 'performance',
                         'missing_tests', 'duplicate_logic', 'large_change', 'style')),
    severity         TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'error', 'critical')),
    file_path        TEXT,
    line_number      INT,
    message          TEXT NOT NULL,
    suggestion       TEXT,
    tool             TEXT,                   -- 'bandit' | 'pylint' | 'eslint' | 'rule_engine' | 'gemini'
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_findings_analysis ON findings(analysis_id);
CREATE INDEX idx_findings_severity ON findings(severity);

-- Repository Health Scores (computed weekly)
CREATE TABLE repo_health_scores (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    repo_id          UUID NOT NULL REFERENCES repositories(id) ON DELETE CASCADE,
    overall_score    FLOAT NOT NULL CHECK (overall_score BETWEEN 0 AND 100),
    pr_frequency     FLOAT,                  -- PRs per week
    avg_pr_risk      FLOAT,                  -- average risk_score of recent PRs
    test_coverage    FLOAT,                  -- 0.0–1.0
    bug_density      FLOAT,                  -- critical/error findings per 100 lines
    code_complexity  FLOAT,                  -- mean cyclomatic complexity
    security_score   FLOAT,                  -- inverse of security finding rate
    calculated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_health_repo ON repo_health_scores(repo_id);
CREATE INDEX idx_health_date ON repo_health_scores(calculated_at DESC);
```

---

## 5. API Specification

### Auth
```
POST   /api/v1/auth/github          # Exchange GitHub code for JWT
POST   /api/v1/auth/refresh         # Refresh JWT
DELETE /api/v1/auth/logout          # Invalidate token
GET    /api/v1/auth/me              # Current user profile
```

### Repositories
```
GET    /api/v1/repos                # List connected repos
POST   /api/v1/repos                # Connect a GitHub repo
GET    /api/v1/repos/{id}           # Repo detail + health score
DELETE /api/v1/repos/{id}           # Disconnect (remove webhook)
POST   /api/v1/repos/{id}/sync      # Manual sync: fetch latest PRs
GET    /api/v1/repos/{id}/health    # Health score history
```

### Pull Requests
```
GET    /api/v1/repos/{id}/prs                 # List PRs (paginated, filterable)
GET    /api/v1/repos/{id}/prs/{pr_number}     # PR detail
POST   /api/v1/repos/{id}/prs/{pr_number}/analyze  # Trigger manual analysis
```

### Analyses
```
GET    /api/v1/analyses/{analysis_id}          # Full analysis result
GET    /api/v1/analyses/{analysis_id}/findings # Paginated findings
```

### Insights
```
GET    /api/v1/repos/{id}/insights/weekly      # Weekly report
GET    /api/v1/repos/{id}/insights/trends      # Health score over time
GET    /api/v1/repos/{id}/insights/contributors # Per-author metrics
```

### Webhooks
```
POST   /api/v1/webhooks/github      # GitHub webhook receiver (public, HMAC-verified)
```

### Response envelope (all endpoints)
```json
{
  "data": { ... },
  "meta": { "request_id": "uuid", "timestamp": "ISO8601" },
  "error": null
}
```

---

## 6. Authentication Flow

```
User clicks "Sign in with GitHub"
  → Next.js redirects to GitHub OAuth (scope: repo, read:user)
    → GitHub redirects back to /api/v1/auth/github?code=xxx
      → Backend exchanges code for GitHub access token
        → Fetch user profile from GitHub API
          → Upsert user in PostgreSQL
            → Sign JWT (RS256, 1h expiry) + refresh token (7d, stored in Redis)
              → Return tokens to frontend
                → Frontend stores JWT in memory, refresh in httpOnly cookie
```

**JWT payload:**
```json
{
  "sub": "uuid",
  "github_id": "12345",
  "username": "tanay",
  "iat": 1234567890,
  "exp": 1234571490
}
```

---

## 7. GitHub Integration Flow

```
1. User connects a repo:
   POST /api/v1/repos  { github_repo_id: "owner/name" }

2. Backend registers GitHub webhook:
   POST https://api.github.com/repos/{owner}/{name}/hooks
   events: ["pull_request", "push"]
   secret: HMAC_SECRET (stored per-repo)

3. On PR event:
   GitHub → POST /api/v1/webhooks/github
     Headers: X-Hub-Signature-256: sha256=<hex>
     Body: { action: "opened", pull_request: { ... } }

4. Webhook handler:
   a. Verify HMAC-SHA256 signature
   b. Parse event payload
   c. Upsert pull_request record
   d. Enqueue Celery task: analyze_pr.delay(pr_id)
   e. Return 200 immediately (GitHub requires < 10s response)

5. Celery worker:
   a. Fetch PR diff from GitHub API
   b. Run static analysis (subprocess, temp files)
   c. Call Gemini API with diff + context
   d. Aggregate findings → compute risk_score
   e. Persist pr_analyses + findings
   f. POST GitHub Check Run result via Checks API
```

---

## 8. AI Analysis Flow

### Prompt structure (Gemini)

```
SYSTEM:
You are a senior software engineer performing a code review.
Analyze the following PR diff and respond in JSON only.

USER:
PR Title: {title}
PR Description: {body}
Changed files: {changed_files} (+{additions} -{deletions})

Diff:
{diff_content}

Respond with this JSON:
{
  "summary": "2-3 sentence plain English summary of what this PR does",
  "risk_level": "low|medium|high|critical",
  "suggestions": [
    { "file": "path/to/file.py", "line": 42, "message": "...", "suggestion": "..." }
  ],
  "refactoring_opportunities": ["..."],
  "security_concerns": ["..."],
  "positive_notes": ["..."]
}
```

### Risk scoring algorithm

```python
def compute_risk_score(
    diff_size: int,          # lines changed
    has_tests: bool,
    security_findings: int,
    critical_findings: int,
    ai_risk_level: str,
) -> int:
    score = 0

    # Diff size (max 30 pts)
    if diff_size > 500:   score += 30
    elif diff_size > 200: score += 20
    elif diff_size > 100: score += 10

    # No tests (20 pts)
    if not has_tests:
        score += 20

    # Security findings (max 30 pts)
    score += min(security_findings * 10, 30)

    # Critical static findings (max 15 pts)
    score += min(critical_findings * 5, 15)

    # AI risk level (max 5 pts)
    ai_pts = {"low": 0, "medium": 2, "high": 4, "critical": 5}
    score += ai_pts.get(ai_risk_level, 0)

    return min(score, 100)
```

---

## 9. Sprint Plan

### Sprint 1 (Days 1–7): Foundation
**Goal:** Auth working, one repo connectable, raw PRs visible in dashboard.

- [ ] PostgreSQL + Redis docker-compose local setup
- [ ] Alembic migrations: users, repositories, pull_requests
- [ ] FastAPI app skeleton: CORS, error handlers, request ID middleware
- [ ] GitHub OAuth endpoint + JWT issuance
- [ ] `GET /api/v1/repos` + `POST /api/v1/repos` (webhook registration)
- [ ] GitHub service: fetch PRs, fetch diff
- [ ] Next.js app: Login page, OAuth callback, Dashboard shell
- [ ] Repo list page with connect button
- [ ] CI: lint + type-check on every PR

**Deliverable:** Can sign in, connect a repo, see a list of its PRs.

---

### Sprint 2 (Days 8–14): PR Analysis Engine
**Goal:** Every new PR gets analyzed automatically; findings visible in the UI.

- [ ] Celery worker setup (Redis broker)
- [ ] Webhook receiver with HMAC verification
- [ ] Diff parser (parse unified diff into file/hunk/line objects)
- [ ] Rule engine: large diff, no test files, duplicated import patterns
- [ ] Static analysis subprocess runner (Bandit for Python files)
- [ ] `pr_analyses` + `findings` migrations + models
- [ ] Risk score computation
- [ ] `GET /api/v1/analyses/{id}` + findings endpoint
- [ ] PR detail page: findings list, risk badge
- [ ] Worker error handling + retry with exponential backoff

**Deliverable:** PR opened → analyzed within 60s → findings visible.

---

### Sprint 3 (Days 15–21): Gemini AI Review
**Goal:** AI summary and suggestions appear on every analyzed PR.

- [ ] Gemini API client (async, with retry + timeout)
- [ ] Prompt templates (summary, suggestions, security)
- [ ] Diff truncation for large PRs (stay within context limit)
- [ ] AI findings merged into aggregator
- [ ] GitHub Checks API: post review result as a Check Run
- [ ] AI Summary Panel component in frontend
- [ ] Suggestion cards with file + line context
- [ ] Rate limit handling (queue AI calls, don't burst)

**Deliverable:** PRs get AI summary + GitHub check ✓/✗.

---

### Sprint 4 (Days 22–28): Dashboard & Health Scores
**Goal:** Engineering team can see repo health trends over time.

- [ ] `repo_health_scores` migration + model
- [ ] Health score computation service (runs on cron / after each analysis)
- [ ] `GET /api/v1/repos/{id}/health` + trends endpoint
- [ ] Dashboard: health score gauge, PR activity chart, findings breakdown chart
- [ ] Weekly digest: scheduled Celery beat task
- [ ] Contributor leaderboard (findings per author)
- [ ] Repo overview page with health score card

**Deliverable:** Dashboard shows health trends, weekly email digest.

---

### Sprint 5 (Days 29–35): Polish, Tests, Deploy
**Goal:** Production-ready deployment on Railway + Vercel.

- [ ] Full test suite: unit (rule engine, diff parser, scoring), integration (webhook→analysis pipeline)
- [ ] Load testing: can handle 100 concurrent webhooks
- [ ] Security hardening: SQL injection prevention audit, secret rotation
- [ ] Railway deployment: FastAPI + Celery worker as separate services
- [ ] Vercel deployment: Next.js frontend
- [ ] GitHub Actions: CI on PRs, CD on main merge
- [ ] README with architecture diagrams + setup guide
- [ ] Environment variable documentation

**Deliverable:** Live deployed product, 80%+ test coverage.

---

## 10. CI/CD Pipeline

### `.github/workflows/ci.yml`
```yaml
name: CI
on: [pull_request]

jobs:
  backend:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: test
          POSTGRES_DB: codepilot_test
        ports: ["5432:5432"]
      redis:
        image: redis:7
        ports: ["6379:6379"]
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with: { python-version: "3.12" }
      - run: pip install -r backend/requirements.txt
      - run: cd backend && ruff check .
      - run: cd backend && mypy app/
      - run: cd backend && pytest tests/ --cov=app --cov-report=xml
      - uses: codecov/codecov-action@v4

  frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "20" }
      - run: cd frontend && npm ci
      - run: cd frontend && npm run type-check
      - run: cd frontend && npm run lint
      - run: cd frontend && npm run build
```

### `.github/workflows/deploy.yml`
```yaml
name: Deploy
on:
  push:
    branches: [main]

jobs:
  deploy-backend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Deploy to Railway
        uses: railwayapp/railway-deploy@v1
        with:
          railway-token: ${{ secrets.RAILWAY_TOKEN }}
          service: codepilot-api

  deploy-frontend:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: amondnet/vercel-action@v25
        with:
          vercel-token: ${{ secrets.VERCEL_TOKEN }}
          vercel-org-id: ${{ secrets.VERCEL_ORG_ID }}
          vercel-project-id: ${{ secrets.VERCEL_PROJECT_ID }}
          vercel-args: --prod
```

---

## 11. Security Checklist

- [ ] **Secrets**: Never committed. All in `.env` locally, Railway/Vercel secrets in prod.
- [ ] **GitHub tokens**: Encrypted with AES-256 before writing to PostgreSQL.
- [ ] **Webhook signatures**: Every incoming webhook verified via HMAC-SHA256 before processing.
- [ ] **JWT**: RS256 asymmetric signing. Access token 1h, refresh token 7d in Redis.
- [ ] **SQL injection**: SQLAlchemy ORM with parameterized queries only. No raw string interpolation.
- [ ] **CORS**: Allowlist of known frontend origins only.
- [ ] **Rate limiting**: Per-user Redis sliding window on `/analyze` endpoints.
- [ ] **Subprocess isolation**: Static analysis tools run in temporary directories with no network access.
- [ ] **Gemini diff truncation**: Max 32k tokens per request to prevent cost spikes.
- [ ] **GitHub permissions**: Request minimum required scopes (`repo`, `read:user`).
- [ ] **HTTPS**: Enforced at Vercel/Railway level. No HTTP in production.
- [ ] **Dependency audit**: `pip-audit` and `npm audit` in CI pipeline.

---

## 12. Testing Strategy

### Unit tests (backend)
- `test_rule_engine.py`: 20+ diff fixtures, assert correct category and severity for each
- `test_diff_parser.py`: edge cases — empty diff, binary files, renames, large diffs
- `test_risk_scoring.py`: boundary conditions in scoring algorithm
- `test_gemini_client.py`: mock Gemini API, test retry/timeout/truncation logic

### Integration tests (backend)
- `test_webhook_flow.py`: POST a real GitHub webhook payload → assert Celery task enqueued → run task → assert `pr_analyses` row created
- `test_analysis_pipeline.py`: end-to-end with mock GitHub API + mock Gemini → assert findings persisted correctly

### Frontend
- Component tests with Vitest + Testing Library
- `PRCard.spec.tsx`, `FindingsList.spec.tsx`

### Load testing
- Locust script: 100 concurrent webhook POSTs, assert p95 < 500ms response time
- Worker throughput: assert 50 PR analyses per minute sustainable

---

## 13. Deployment Guide

### Prerequisites
- Railway account (backend)
- Vercel account (frontend)
- GitHub OAuth App (Settings → Developer Settings → OAuth Apps)
- Gemini API key

### Local development

```bash
# 1. Start infrastructure
docker-compose up -d  # postgres + redis

# 2. Backend
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env  # fill in values
alembic upgrade head
uvicorn app.main:app --reload --port 8000 &
celery -A app.tasks.celery_app worker --loglevel=info

# 3. Frontend
cd frontend
npm install
cp .env.local.example .env.local  # fill in values
npm run dev
```

### Environment variables

**Backend**
```
DATABASE_URL=postgresql+asyncpg://user:pass@localhost/codepilot
REDIS_URL=redis://localhost:6379
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
GITHUB_WEBHOOK_SECRET=     # random 32-byte hex
JWT_PRIVATE_KEY=            # RS256 PEM
JWT_PUBLIC_KEY=
GEMINI_API_KEY=
ENCRYPTION_KEY=             # AES-256 key for token storage
```

**Frontend**
```
NEXT_PUBLIC_API_URL=https://your-railway-app.up.railway.app
NEXTAUTH_URL=https://your-vercel-app.vercel.app
NEXTAUTH_SECRET=
GITHUB_CLIENT_ID=
GITHUB_CLIENT_SECRET=
```

> **Free alternative:** the project also supports `ANALYSIS_MODE=inline` (analysis runs inside the API, no worker/Redis), which is what `render.yaml` and `docs/FREE_DEPLOYMENT.md` use.

### Railway deployment
1. Create two services: `codepilot-api` (web) and `codepilot-worker` (worker)
2. Both use same Docker image, different start commands
3. Web: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
4. Worker: `celery -A app.tasks.celery_app worker --loglevel=info`
5. Add PostgreSQL and Redis plugins in Railway dashboard

---

## 14. Resume Bullet Points

> These are accurate, specific, and interview-discussable. Adjust metrics after you have real data.

- Architected a **full-stack AI code review SaaS** (Next.js 15 + FastAPI + PostgreSQL) that analyzes GitHub Pull Requests using Gemini 1.5 Pro and static analysis tools (Bandit, Pylint, ESLint), surfacing risk scores and actionable findings automatically on PR open
- Designed an **async analysis pipeline** using Celery + Redis that processes PR diffs in parallel (static analysis + LLM) with HMAC-verified GitHub webhook ingestion, sub-60s end-to-end latency from PR creation to GitHub Check posted
- Built a **repository health scoring system** tracking five engineering metrics (PR frequency, bug density, test coverage, code complexity, security findings) over time, visualized as trend dashboards for engineering teams
- Implemented **production security controls**: RS256 JWT authentication, AES-256 encrypted GitHub token storage, per-user Redis rate limiting, and subprocess-isolated static analysis execution
- Wrote integration tests covering the full webhook→analysis→persistence pipeline; 80%+ backend test coverage with Pytest; deployed on Railway + Vercel via GitHub Actions CI/CD
