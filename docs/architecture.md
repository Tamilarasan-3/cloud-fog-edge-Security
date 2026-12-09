# Architecture

## Overview
A single deployable web app demonstrating a Cloud-Fog-Edge security risk prediction loop.

```mermaid
flowchart LR
  subgraph Edge[Edge Layer]
    D1[IoT Devices\n10 simulated nodes]
    EG[Edge Event Generator]
    D1 --> EG
  end
  subgraph Fog[Fog Layer]
    FV[Validation & Preprocess]
    FR[Fog Risk Scoring]
    FA[Local Alerting]
    FV --> FR --> FA
  end
  subgraph Cloud[Cloud Layer]
    API[FastAPI API]
    DB[(SQLite / SQLAlchemy)]
    ML[ML Classifier\nRandomForest L0-L4]
    MK[Markov Predictor\n5-state transition matrix]
    FB[Feedback & Audit]
    API <--> DB
    API --> ML
    API --> MK
    API --> FB
  end
  subgraph UI[React SOC Dashboard]
    U[Analyst Browser]
  end

  EG -->|network events| FV
  FA -->|analyzed events/alerts| API
  U <-->|REST / same origin| API
  FB -->|verified outcomes update counts| MK
```

## Data Flow
1. **Edge** generates normal/suspicious network events (device, IPs, ports, protocol, packets, bytes, duration, failed logins).
2. **Fog** validates/preprocesses features, computes local risk score, raises local alerts.
3. **Cloud** stores events, runs ML classifier (L0-L4), runs Markov next-state prediction, recommends a simulated action.
4. **Response** is simulated only (NO_ACTION/MONITOR/ALERT/RATE_LIMIT/ISOLATE).
5. **Feedback**: analyst records verified outcome; system updates Markov transition counts and logs an audit trail. Classifier is not auto-retrained on unverified feedback.

## Components
- `backend/app/main.py` - FastAPI app, endpoints, SPA serving
- `backend/app/simulation.py` - Edge/Fog simulation
- `backend/app/ml.py` - feature extraction, prediction, model loading
- `backend/app/markov.py` - transition matrix, smoothing, updates
- `backend/train_model.py` - reproducible training pipeline
- `backend/app/models.py` - SQLAlchemy tables
- `src/App.jsx` - React dashboard
