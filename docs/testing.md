# Testing

## Automated tests
```powershell
cd "C:\security base"
.\.venv\Scripts\Activate.ps1
$env:PYTHONPATH="backend"
pytest backend/tests -q
```

Covers: health, device seeding, simulate -> fog analyze -> predict -> markov matrix -> feedback update -> dashboard stats, and markov predict endpoint.

## Manual acceptance checklist
1. Start backend and frontend (or production single service).
2. Open dashboard and login (admin/admin123).
3. Overview shows device/alert/risk cards.
4. Edge Devices page lists >=10 devices.
5. Generate normal/suspicious events (Overview or Events page).
6. Fog Monitoring: analyze pending events; see risk scores/reasons.
7. Events: Analyze+Predict an event; see L0-L4 prediction.
8. Threat Prediction: run manual prediction; see next-state probabilities and recommended simulated action.
9. Markov page: view 5x5 matrix and next-state distribution.
10. Feedback: submit confirmed/corrected feedback for a prediction; see before/after next-state and transition counts update.
11. ML Performance: view real test metrics and confusion matrix.
12. Refresh browser: data persists in local SQLite.
13. `/docs` loads Swagger.

## Build verification
```powershell
npm run build
```

## Notes
- Metrics are produced by `backend/train_model.py` on a held-out test split from synthetic labelled data (or imported CICIDS CSV).
- No real network/device actions are executed.
