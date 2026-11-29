# CodePilot AI — Complete Beginner Roadmap
### From idea to deployed product, step by step

---

## How to use this guide

Work through each Phase in order.
Each skill has:
- What it is, in plain English
- Why you need it for THIS project
- Where to learn it free (with certification where available)
- What to build to prove you learned it

Do not skip ahead. Every phase is a dependency of the next.

---

## Phase 0 — Tools Setup (Day 1)
> Before any learning, get your machine ready.

### Checklist
- [ ] Install **VS Code** — https://code.visualstudio.com
- [ ] Install **Python 3.12** — https://python.org/downloads
- [ ] Install **Node.js 20 LTS** — https://nodejs.org
- [ ] Install **Git** — https://git-scm.com
- [ ] Install **Docker Desktop** — https://docker.com/products/docker-desktop
- [ ] Create a **GitHub account** — https://github.com (you already have tanay-g-09 ✓)
- [ ] Create a **Google account** for Gemini API — https://aistudio.google.com
- [ ] Install VS Code extensions: Python, Pylance, ESLint, Tailwind CSS IntelliSense, GitLens

**Time: half a day**

---

## Phase 1 — Git & GitHub (Days 2–4)
> Every professional project lives in Git. You need this before you write a single line of CodePilot code.

### What it is
Git tracks every change you make to your code. GitHub is where you store and share it.

### Why you need it
CodePilot connects TO GitHub — you need to understand what repos, branches, commits, and pull requests actually are before you build a tool that analyses them.

### Free course with certificate
**GitHub Skills** (official, free, browser-based, gives a completion badge)
https://skills.github.com

Complete these modules in order:
1. Introduction to GitHub
2. Communicate using Markdown
3. Review pull requests
4. Resolve merge conflicts

### Also watch
CS50's Git lecture (you already trust this format):
https://cs50.harvard.edu/web/2020/weeks/1

### Practice task
1. Create a new repo called `codepilot-learning`
2. Make three branches, commit a Python file to each, open a Pull Request
3. Look at the "Files changed" tab — this is exactly what CodePilot will analyse

**Time: 3 days**

---

## Phase 2 — Python Fundamentals (Days 5–12)
> The entire backend of CodePilot is Python.

### What it is
Python is the language the backend API, the analysis pipeline, and the Celery task queue are all written in.

### Why you need it
You need to read and modify `rule_engine.py`, `gemini_client.py`, and all the FastAPI routers. Without Python basics, the code is unreadable.

### Free course with certificate
**CS50P — Introduction to Programming with Python** (Harvard, free, certificate on edX)
https://cs50.harvard.edu/python

Work through all 10 weeks. Pay special attention to:
- Week 4: Libraries (you'll use these constantly)
- Week 6: File I/O (diff parsing reads text)
- Week 8: Object-Oriented Programming (all models use classes)
- Week 9: Exceptions and error handling (every router has try/except)

### Also complete
**Python for Everybody** (University of Michigan, free audit on Coursera, paid cert optional)
https://www.coursera.org/specializations/python
Chapters 1–8 are enough.

### Practice task
Write a Python script that:
1. Reads a `.txt` file line by line
2. Counts lines that start with `+` (added) and `-` (removed)
3. Prints a summary
This is literally a tiny version of `diff_parser.py`.

**Time: 8 days**

---

## Phase 3 — Databases & SQL (Days 13–18)
> CodePilot stores every PR, finding, and health score in PostgreSQL.

### What it is
A database stores data permanently. SQL is the language to query it.

### Why you need it
You need to understand the schema in `models/pr_models.py`, write queries, and read Alembic migrations. Without this, you cannot debug data issues.

### Free course with certificate
**CS50 SQL** (Harvard, free, certificate on edX)
https://cs50.harvard.edu/sql

Complete all 7 weeks. Focus on:
- Week 0: Querying (SELECT, WHERE, ORDER BY)
- Week 1: Relating tables (JOINs — used everywhere in CodePilot)
- Week 2: Designing schemas (you will extend the schema)
- Week 3: Indexes (CodePilot has indexes on repo_id, pr_id, severity)

### Also read
SQLAlchemy ORM quick-start (the library CodePilot uses):
https://docs.sqlalchemy.org/en/20/orm/quickstart.html

### Practice task
1. Install PostgreSQL locally (or use `docker-compose up -d` from the project)
2. Connect with DBeaver (free GUI: https://dbeaver.io)
3. Run `alembic upgrade head` in the project
4. Write 5 SQL queries manually against the CodePilot schema — e.g. "find all completed analyses with risk_score > 70"

**Time: 6 days**

---

## Phase 4 — Web APIs & HTTP (Days 19–23)
> CodePilot is a web API. You need to understand how the internet works.

### What it is
An API is a way for two programs to talk to each other over the internet using HTTP requests (GET, POST, DELETE).

### Why you need it
Every button click in the CodePilot frontend makes an HTTP request to the FastAPI backend. The GitHub webhook is an HTTP POST. Without this, you cannot understand the data flow.

### Free course with certificate
**CS50 Web Programming** (Harvard, free, certificate on edX)
https://cs50.harvard.edu/web

Focus on:
- Week 3: Django (different framework but same concepts — requests, responses, routing)
- Week 6: APIs (REST, JSON, fetch)
- Week 7: Testing APIs

### Also complete
**FastAPI official tutorial** (free, no cert but essential):
https://fastapi.tiangolo.com/tutorial
Read "First Steps" through "Dependencies" — these are exactly the patterns CodePilot uses.

### Practice task
1. Open `http://localhost:8000/docs` when the backend is running
2. Use the Swagger UI to call `POST /api/v1/auth/github` manually
3. Use curl or Postman to hit `GET /api/v1/repos` with a Bearer token

**Time: 5 days**

---

## Phase 5 — React & Next.js (Days 24–33)
> The entire frontend is Next.js (which is built on React).

### What it is
React lets you build interactive web UIs from reusable components. Next.js adds routing, server-side rendering, and a production build system on top.

### Why you need it
Every page in CodePilot — the login, the dashboard, the PR detail view — is a Next.js page. You need to modify and extend these.

### Free course with certificate
**Meta Front-End Developer Certificate** (Coursera, auditable free, Meta certification paid but cheap)
https://www.coursera.org/professional-certificates/meta-front-end-developer
Courses 1–5 cover HTML/CSS/JS/React — exactly what you need.

### Also complete
**Next.js official interactive tutorial** (free, browser-based):
https://nextjs.org/learn
Do the entire App Router course — CodePilot uses App Router.

### Watch
Fireship's "Next.js in 100 seconds":
https://www.youtube.com/watch?v=Sklc_fQBmcs
Then his full Next.js 14 tutorial for practical patterns.

### Practice task
1. Look at `frontend/app/dashboard/page.tsx`
2. Add a new column to the repo list: "Last synced" showing `last_synced_at`
3. Style it with a TailwindCSS class

**Time: 10 days**

---

## Phase 6 — Docker & Dev Infrastructure (Days 34–38)
> CodePilot uses Docker to run PostgreSQL, Redis, and the backend consistently.

### What it is
Docker packages your app and all its dependencies into a container that runs the same way on any machine.

### Why you need it
`docker-compose up -d` is the first command you run. You need to understand what it's doing to debug it when it breaks.

### Free course with certificate
**Docker's official "Get Started" course** (free, browser-based):
https://docs.docker.com/get-started

**Play with Docker** (free, browser-based sandbox — no install needed):
https://labs.play-with-docker.com

### Also watch
TechWorld with Nana — Docker Tutorial for Beginners:
https://www.youtube.com/watch?v=3c-iBn73dDE
She's the best at making Docker understandable.

### Practice task
1. Open `docker-compose.yml` in the project
2. Add a third service: `pgadmin` (PostgreSQL GUI) with the official `dpage/pgadmin4` image
3. Connect it to the existing `postgres` service

**Time: 5 days**

---

## Phase 7 — AI / LLM Fundamentals (Days 39–46)
> The core feature of CodePilot is Gemini AI reviewing code.

### What it is
Large Language Models (LLMs) like Gemini are AI systems that generate text based on a prompt. Prompt engineering is the skill of writing prompts that get useful, structured output.

### Why you need it
`gemini_client.py` sends a carefully structured prompt and parses JSON back. If the AI gives bad reviews, you need to improve the prompt. That requires understanding how LLMs work.

### Free course with certificate
**Google AI Essentials** (Google, free certificate on Coursera)
https://www.coursera.org/learn/google-ai-essentials

**Prompt Engineering for Developers** (DeepLearning.AI + OpenAI, free)
https://www.deeplearning.ai/short-courses/chatgpt-prompt-engineering-for-developers
This is the most directly applicable course to CodePilot's Gemini prompts.

**Google Gemini API Quickstart** (free, code-along):
https://ai.google.dev/gemini-api/docs/quickstart

### Also read
Google's own prompt engineering guide:
https://ai.google.dev/gemini-api/docs/prompting-intro

### Practice task
1. Get a Gemini API key from https://aistudio.google.com
2. Write a Python script (outside the project) that sends a small diff to Gemini
3. Ask it to respond in JSON with "summary" and "risk_level"
4. Parse the response and print it
This is exactly what `gemini_client.py` does — you're rewriting it from scratch to understand it.

**Time: 8 days**

---

## Phase 8 — Running the Project (Days 47–52)
> Now you have enough knowledge to run and understand every piece of CodePilot.

### Step-by-step startup sequence

1. Clone the repo
   ```
   git clone https://github.com/tanay-g-09/codepilot-ai
   cd codepilot-ai
   ```

2. Start infrastructure
   ```
   docker-compose up -d
   ```

3. Set up backend
   ```
   cd backend
   python -m venv .venv
   source .venv/bin/activate        # Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   cp .env.example .env
   # Fill in .env (see below)
   alembic upgrade head
   ```

4. Fill in `.env` values
   - Go to https://github.com/settings/developers → New OAuth App
   - Homepage URL: http://localhost:3000
   - Callback URL: http://localhost:3000/callback
   - Copy Client ID and Secret into `.env`
   - Get Gemini key from https://aistudio.google.com/app/apikey
   - Generate webhook secret: `openssl rand -hex 32`
   - Generate encryption key: `openssl rand -hex 32`

5. Start backend API
   ```
   uvicorn app.main:app --reload --port 8000
   ```

6. Start Celery worker (new terminal)
   ```
   celery -A app.tasks.analysis_tasks.celery_app worker --loglevel=info -Q analysis
   ```

7. Set up frontend (new terminal)
   ```
   cd frontend
   npm install
   # Create .env.local:
   # NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1
   # NEXT_PUBLIC_GITHUB_CLIENT_ID=your_client_id
   npm run dev
   ```

8. Open http://localhost:3000 and sign in

9. Connect a repo you own on GitHub

10. Open a Pull Request on that repo and watch it get analysed automatically

**Time: 6 days (includes debugging)**

---

## Phase 9 — Extend the Project (Days 53–70)
> This is where your CV goes from "I ran someone's code" to "I built features."

### Beginner extensions (do these first)

**Extension 1: ESLint integration**
Add JavaScript/TypeScript static analysis alongside Bandit.
File to modify: `backend/app/services/analyzer/rule_engine.py`
Learn: https://eslint.org/docs/latest/use/getting-started

**Extension 2: Better risk score explanation**
Add a "why this score" breakdown panel in the PR detail page.
File to modify: `frontend/components/pr/AISummaryPanel.tsx`

**Extension 3: Email digest**
Send a weekly email summary using SendGrid free tier.
New file: `backend/app/tasks/email_tasks.py`
Learn: https://docs.sendgrid.com/for-developers/sending-email/quickstart-python

### Intermediate extensions

**Extension 4: Vector search (Phase 4 from the roadmap)**
Add pgvector to PostgreSQL and embed every PR diff so you can search "find all PRs that changed authentication logic."
Learn: https://github.com/pgvector/pgvector

**Extension 5: GitHub App (instead of OAuth App)**
Replace the current OAuth App with a proper GitHub App so any repo can install CodePilot without needing your personal token.
Learn: https://docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/about-creating-github-apps

**Time: 18 days**

---

## Phase 10 — Deploy (Days 71–76)
> Put it on the internet so you can share a live link.

### Frontend → Vercel (free tier)
1. Push code to GitHub
2. Go to https://vercel.com → New Project → Import your repo
3. Set environment variables in the Vercel dashboard
4. Vercel auto-deploys on every push to main

### Backend → free: Render + Neon (see `docs/FREE_DEPLOYMENT.md`)
The project includes a `render.yaml` and an inline analysis mode, so you do not need a worker or Redis. The Railway steps below also work but are not free.

#### Alternative: Railway (free trial, then ~$5/month)
1. Go to https://railway.app → New Project → Deploy from GitHub
2. Create two services from the same repo: API and Worker
3. Add PostgreSQL and Redis plugins from the Railway dashboard
4. Set environment variables
5. API start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
6. Worker start command: `celery -A app.tasks.analysis_tasks.celery_app worker --loglevel=info -Q analysis`

### Learn deployment
**CS50 Web — Week 8 (Scalability and Security)**:
https://cs50.harvard.edu/web/2020/weeks/8

**Time: 6 days**

---

## Summary: Certifications you will earn

| Certificate | Provider | Cost | Time |
|---|---|---|---|
| GitHub Skills badges | GitHub | Free | 3 days |
| CS50P (Python) | Harvard / edX | Free (cert $199 optional) | 8 days |
| CS50 SQL | Harvard / edX | Free (cert $199 optional) | 6 days |
| CS50 Web | Harvard / edX | Free (cert $199 optional) | ongoing |
| Google AI Essentials | Google / Coursera | Free (cert free) | 5 days |
| Prompt Engineering | DeepLearning.AI | Free | 2 days |
| Meta Front-End (partial) | Meta / Coursera | Free audit | 10 days |

The CS50 certificates are the most valuable ones to put on a CV in India for FAANG applications.
The Google AI Essentials certificate is free and directly relevant to the AI part of CodePilot.

---

## One rule

**Do not move to the next phase until you can explain the current one out loud.**

If someone asks "what is a foreign key?" and you cannot answer without looking it up, go back to Phase 3.
That is the level of understanding you need for an interview at Google or Amazon.
