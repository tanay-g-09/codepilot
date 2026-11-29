# Free deployment (no card, no monthly cost)

| Part | Where | Why |
|---|---|---|
| Frontend (Next.js) | **Vercel Hobby** | Free plan, no billing cycle |
| Backend (FastAPI + analysis) | **Render free web service** | Free; analyses run inside it (`ANALYSIS_MODE=inline`) so no worker or Redis is needed |
| Database | **Neon free Postgres** | Free plan with 1 GB per project. (Don't use Render's free Postgres — it is deleted after 30 days.) |
| Keep-awake | **UptimeRobot / cron-job.org** (free) | Render free services sleep after 15 minutes without traffic |
| AI review (optional) | **Google AI Studio free key** | Without a key everything works except the AI summary |

Do **not** add a payment card to any of these. Render's docs say free services are simply suspended, not billed, when limits are hit and no card is on file.

## Steps

### 1. Neon (database)
1. Sign up at neon.com, create a project (any name/region).
2. Click **Connect** and copy the connection string. Use the **direct** (non-pooled) one — the host must *not* contain `-pooler`.
3. Paste it as-is later. The app converts `postgresql://…?sslmode=require` into the form it needs automatically.

### 2. GitHub OAuth app (production)
GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**. Callback URL: `https://<your-project>.vercel.app/callback` (you can pick the Vercel name first, or edit the app after step 4). Generate a client secret.

### 3. Render (backend)
1. Sign up at render.com with GitHub. **New → Blueprint** → pick your repo. Render reads `render.yaml`.
2. Fill in the prompted variables (see comments in `render.yaml`). Generate each random secret with `python -c "import secrets; print(secrets.token_hex(32))"`.
3. Deploy. The first start runs the database migrations automatically. Open `https://<service>.onrender.com/health` — it should say `ok`.
4. If you guessed `APP_URL`/`FRONTEND_URL` wrongly, fix them under the service's **Environment** tab (they must match exactly, with no trailing slash).

### 4. Vercel (frontend)
1. Import the repo at vercel.com, set **Root Directory** = `frontend`.
2. Environment variables: `NEXT_PUBLIC_API_URL` = `https://<service>.onrender.com/api/v1` and `NEXT_PUBLIC_GITHUB_CLIENT_ID` = the OAuth app's Client ID. Deploy.
3. If you changed the Vercel URL, update the OAuth callback URL and Render's `FRONTEND_URL`.

### 5. Keep the backend awake
Create a free monitor (UptimeRobot or cron-job.org) that requests `https://<service>.onrender.com/health` every 5–10 minutes. `/health` does not touch the database, so the database can still sleep and save its free compute hours.
One always-awake service uses about 744 of Render's 750 free hours in a 31-day month, so it fits — but only for **one** service per Render workspace.

### 6. Use it
Sign in → Connect Repository → Sync → open a PR → Analyze. New PRs on connected repos are analyzed automatically via the webhook.

## Honest limits
- Free tiers can change. Render says free instances are for hobby/testing, not production.
- If Render restarts the service during an analysis, that analysis is marked failed on startup; click **Re-run Analysis**.
- Without the keep-awake monitor the first request after 15 idle minutes takes about a minute, and GitHub webhooks sent during that time may time out.
- Neon computes sleep after 5 idle minutes; the first query afterwards takes a moment.
- Vercel Hobby is meant for personal/non-commercial use.
