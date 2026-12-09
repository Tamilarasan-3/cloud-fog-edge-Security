# Final Report (MVP)

## Title
Cloud-Fog-Edge Closed-Loop Feedback Security Risk Prediction Method

## Abstract
This project delivers a working academic MVP of a distributed security monitoring system across Edge, Fog, and Cloud layers. It simulates IoT network telemetry, performs Fog-level preprocessing and local risk detection, classifies cloud-side risk into five prototype states (L0-L4) using a machine-learning baseline, predicts next risk state with a Markov model, recommends safe simulated responses, and closes the loop using analyst-verified feedback to update transition statistics.

## Problem Statement
Edge/Fog/Cloud systems face evolving attacks; isolated detection lacks context and adaptation. A lightweight, explainable, closed-loop approach is needed for rapid risk assessment and response prioritization.

## Objectives
- Build an end-to-end Edge-Fog-Cloud security demo.
- Predict current risk (L0-L4) and next risk state.
- Visualize operations in a SOC dashboard.
- Incorporate verified feedback into Markov transitions.

## Methodology
See `docs/research_methodology.md`. Key elements: synthetic/CICIDS-mappable data, RandomForest baseline, 5-state Markov chain with Laplace smoothing, simulated response actions, audit logging.

## Implementation
- React/Vite dashboard, FastAPI backend, SQLite/SQLAlchemy.
- 10 simulated IoT devices; normal/suspicious event generation.
- Fog scoring + alerting; Cloud prediction + analytics.
- Feedback endpoint updates Markov counts for verified outcomes.

## Results
Model metrics are generated from an actual held-out test split by `backend/train_model.py` and displayed in the ML Performance page (no fabricated values). Typical synthetic-demo run yields high accuracy due to separable synthetic patterns; real-world CICIDS performance will vary.

## Limitations
- Synthetic default data is simpler than real traffic.
- Classifier is a sklearn baseline, not an exact ClassRBM reproduction.
- Markov model is first-order; assumes next state depends mainly on current state.
- Feedback updates Markov counts, not classifier weights.
- SQLite on ephemeral hosts is non-persistent.
- Responses are simulated only.

## Future Enhancements
- Validated ClassRBM / deep sequence model with proper benchmarking.
- Real CICIDS2017/ToN-IoT evaluation and cross-validation.
- Persistent Postgres + auth/RBAC.
- Streaming ingestion (MQTT/Kafka) and real edge agents.
- Online learning with guarded, reviewed feedback.

## Conclusion
The MVP demonstrates the full closed-loop Cloud-Fog-Edge risk prediction concept with working software, transparent metrics, and safe simulated response handling.
