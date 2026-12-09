# Cloud-Fog-Edge Security Risk Prediction

A defensive security monitoring prototype for distributed Edge, Fog, and Cloud infrastructure. Built by Tamilarasan with React, FastAPI, PostgreSQL, and an explainable risk-scoring baseline.

## Run the dashboard

```powershell
npm install
npm run dev
```

Open http://localhost:5173. The dashboard uses clearly labeled synthetic telemetry and remains useful without the API.

## Run the API

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r backend\requirements.txt
uvicorn app.main:app --app-dir backend --reload --port 8000
```

API docs are available at http://localhost:8000/docs. `GET /api/health`, `POST /api/predict`, and `POST /api/feedback` are provided. Prediction requests validate node telemetry and return a score, risk band, and contributing factors.

## PostgreSQL

Copy `.env.example` to `.env`, then start PostgreSQL with `docker compose up -d postgres`. Set the environment variables from `.env` in the shell running Uvicorn. Feedback is persisted in the `risk_feedback` table; predictions are returned to the caller and are not retained.

## Risk model

`backend/app/risk.py` uses a bounded, explainable weighted baseline until a trained model artifact is present. To train the optional Random Forest, prepare a CSV with these columns: `failed_logins`, `patch_age_days`, `exposed_services`, `anomaly_score`, `data_sensitivity`, and `risk_level`. Each row must contain representative telemetry and a reviewed label (`Low`, `Guarded`, `High`, or `Critical`). Then run:

```powershell
pip install -r backend\requirements.txt
py backend\train_model.py .\labeled-risk.csv
```

The model is saved under `backend/models/` and loaded on the first API prediction; restart the API after replacing the artifact. Only load model files you trust because joblib artifacts can execute code when loaded. Training reports a held-out score, but that is not a substitute for representative data, independent validation, and ongoing monitoring. Do not train on the dashboard's synthetic examples or use an unvalidated model to make autonomous decisions. Scores support triage; they are not proof of compromise.

## Tests

```powershell
pip install -r backend\requirements.txt pytest
pytest backend\tests
```
