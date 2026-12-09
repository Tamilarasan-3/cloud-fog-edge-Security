# Cloud-Fog-Edge Closed-Loop Feedback Security Risk Prediction (MVP)

A working academic MVP that simulates Edge IoT telemetry, Fog preprocessing/risk detection, and Cloud analytics with ML risk classification (L0-L4), Markov next-state prediction, and a verified closed-loop feedback audit trail. Built for local demo and single-service Render deployment.

## Stack
- Frontend: React + Vite + JS + Recharts
- Backend: FastAPI + Uvicorn + SQLAlchemy + SQLite
- ML: scikit-learn (RandomForest baseline classifier) + Pandas/NumPy
- Prediction: 5-state Markov model (L0-L4) with Laplace smoothing
- Tests: pytest + HTTPX

## Quick start (Windows / PowerShell)
```powershell
cd "C:\security base"
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend/requirements.txt
npm install
# terminal 1 (backend)
uvicorn app.main:app --app-dir backend --reload --port 8000
# terminal 2 (frontend dev)
npm run dev
```
Open http://localhost:5173 (dev) or http://localhost:8000 (production build served by FastAPI).

## Production build (single service)
```powershell
npm run build
$env:PORT=8000
uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port $env:PORT
```
FastAPI serves `dist/` and the API under the same origin.

## Training / evaluation
```powershell
py backend/train_model.py
# optional: use a local CICIDS2017 CSV (not committed)
py backend/train_model.py --csv "C:\path\to\cicids2017.csv"
```
This generates `backend/data/synthetic_training.csv` (labelled), trains a classifier, saves `backend/models/risk_model.joblib`, and writes real test metrics to `backend/models/metrics.json`. Metrics shown in the UI come from this file (never fabricated).

## Tests
```powershell
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH="backend"
pytest backend/tests -q
npm run build
```

## Key endpoints
See Swagger: `/docs`. Main: `/api/health`, `/api/devices`, `/api/events`, `/api/simulate/edge`, `/api/fog/analyze`, `/api/cloud/analytics`, `/api/predict`, `/api/markov/predict`, `/api/feedback`, `/api/alerts`, `/api/ml/metrics`, `/api/dashboard/stats`.

## Safety & scope
- Responses are **simulated only** (no real firewall/device blocking).
- Risk categories L0-L4 are prototype mappings (see docs) and **not native CICIDS2017 labels**.
- The classifier is a scikit-learn baseline; a separate research-inspired ClassRBM component is documented as a conceptual extension, not claimed as an exact reproduction.
- Demo credentials are for local demo only; configure secrets via env vars.

## Deployment
Docker/Render instructions: `docs/deployment.md`. SQLite is ephemeral on many hosts; use a persistent disk or PostgreSQL for durable storage (see docs).
