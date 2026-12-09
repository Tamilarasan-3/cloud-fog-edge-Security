# Research Methodology

## Problem Statement
Distributed Cloud-Fog-Edge environments generate high-volume, heterogeneous security telemetry. Static thresholding misses evolving attack progression. This project demonstrates a closed-loop method that classifies current risk, predicts next risk state, applies a safe simulated response, and incorporates verified analyst feedback.

## Objectives
- Simulate Edge/Fog/Cloud telemetry and processing.
- Classify current security state into prototype risk levels (L0-L4).
- Predict next likely state using a Markov transition model.
- Close the loop with analyst feedback and auditable transition updates.
- Provide a real-time SOC-style dashboard.

## Risk States (Prototype Mapping)
| State | Meaning | Example mapping (transparent) |
|---|---|---|
| L0 | Normal | BENIGN |
| L1 | Scanning/Recon | PortScan, Patator |
| L2 | Possible exploitation | Web brute force/XSS |
| L3 | Attack in progress | DoS/DDoS/Bot/SQLi |
| L4 | Compromised/critical impact | Infiltration/Heartbleed |

**Note:** L0-L4 are prototype risk categories for this MVP, not native CICIDS2017 labels. Mapping is documented in `backend/train_model.py`.

## Algorithms
### ML Classifier (implemented baseline)
- RandomForestClassifier (scikit-learn), class-balanced, trained on synthetic labelled data by default; supports CICIDS2017 CSV import.
- Features: failed logins, packet/byte counts, duration, ports/protocol indicators, anomaly score, exposed services, patch age, data sensitivity, bytes/packet, packets/sec.
- Evaluation: stratified train/test split, accuracy/precision/recall/F1/confusion matrix from actual held-out test data.

### ClassRBM (research reference)
The source methodology references ClassRBM. A full, validated ClassRBM reproduction is non-trivial within a one-day MVP; this project implements a reliable sklearn baseline and documents ClassRBM as a research-inspired extension. No claim of exact ClassRBM reproduction is made.

### Markov Next-State Prediction
- States: L0-L4.
- `P(next | current) = count(current,next) / sum(count(current,*))` with Laplace smoothing.
- Verified feedback increments observed transition counts (audit logged).

### Closed Loop
Event -> Fog analysis -> Cloud classification -> Markov next-state -> simulated response -> analyst verdict/observed outcome -> Markov update (verified only) -> audit trail.

## Safety & Ethics
All responses are simulated. No real firewall rules, device isolation, or destructive actions. Demo auth only; secrets via env vars.
