# Presentation Outline

## 1. Title
Cloud-Fog-Edge Closed-Loop Feedback Security Risk Prediction Method
- Tamilarasan

## 2. Problem
- Distributed IoT/edge environments increase attack surface.
- Need fast local detection (Fog) + global analytics (Cloud) + adaptive prediction.

## 3. Architecture
- Edge: 10 simulated IoT devices generate network events.
- Fog: validate, preprocess, local risk score, alert.
- Cloud: store, ML classify (L0-L4), Markov next-state, dashboard.
- (Show Mermaid diagram from docs/architecture.md)

## 4. Method
- States L0-L4 (Normal -> Compromised).
- RandomForest baseline (transparent metrics).
- Markov transition matrix with smoothing.
- Closed loop: event -> predict -> simulate response -> analyst feedback -> update transitions.

## 5. Demo Flow
1. Login to SOC dashboard.
2. Simulate normal/suspicious events.
3. Run Fog analysis.
4. Show ML prediction + next-state probability.
5. Simulate response (safe).
6. Submit feedback; show before/after transition effect.
7. Show ML metrics/confusion matrix.

## 6. Results
- Working end-to-end MVP.
- Real held-out test metrics displayed.
- Auditable feedback updates.

## 7. Limitations & Future Work
- Synthetic data / baseline model / first-order Markov / ephemeral SQLite.
- Future: ClassRBM reproduction study, real datasets, Postgres, real streaming.

## 8. Conclusion
Demonstrates a practical closed-loop security risk prediction pipeline for Cloud-Fog-Edge systems.
