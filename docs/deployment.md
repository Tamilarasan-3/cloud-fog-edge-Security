# Deployment (Render)

## Recommended: single Docker web service
This repo includes a root `Dockerfile` that builds the React frontend and serves it from FastAPI.

### Steps
1. Push the repo to GitHub (already configured: `Tamilarasan-3/cloud-fog-edge-Security`).
2. In Render: **New +** -> **Web Service** -> connect the GitHub repo.
3. Environment: **Docker**. Render will use `Dockerfile`.
4. Set env vars (Render dashboard):
   - `APP_ENV=production`
   - `SECRET_KEY` = generate a strong random value
   - `DEMO_USERNAME` = admin (or change)
   - `DEMO_PASSWORD` = strong password
   - `DATABASE_URL=sqlite:////app/backend/data/app.db` (or a managed Postgres URL)
   - `CORS_ORIGINS=https://<your-service>.onrender.com`
5. Health check path: `/api/health`.
6. Deploy. After deploy, verify:
   - `https://<service>.onrender.com/` loads dashboard
   - `https://<service>.onrender.com/api/health` returns ok
   - simulate/predict/feedback flows work

### Local Docker
```powershell
docker build -t sentinel-mvp .
docker run -p 8000:8000 -e PORT=8000 -e SECRET_KEY=dev-secret sentinel-mvp
# open http://localhost:8000
```

## SQLite persistence limitation
Render free web services have an **ephemeral filesystem**; SQLite data can be lost on redeploy/restart.
- For demo: acceptable.
- For persistence: add a Render Disk and point `DATABASE_URL` to a file on the disk (e.g. `sqlite:////var/data/app.db`), or use Render PostgreSQL and set `DATABASE_URL` to the Postgres connection string (SQLAlchemy supports it; install `psycopg[binary]` if using Postgres).

## Important
- Do not commit `.env` or secrets.
- `render.yaml` is provided as a reference; confirm values in Render UI.
- A real deployment URL can only be claimed after a live deploy is tested.
