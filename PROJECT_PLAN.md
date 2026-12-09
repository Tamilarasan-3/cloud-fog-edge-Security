# Project Plan (1-day MVP)

## Goal
Working demo of Cloud-Fog-Edge closed-loop security risk prediction with real, testable flows.

## Phases
1. **Scaffold & config**: project structure, env, gitignore, deps, DB models, seed devices.
2. **Core backend**: Edge simulation, Fog analysis, Cloud storage/analytics, risk classifier + training script, Markov predictor, feedback/audit APIs.
3. **Frontend**: React SOC dashboard pages wired to real APIs (overview, devices, fog, cloud, events, prediction, markov, feedback, ML metrics, settings).
4. **Quality**: pytest tests, build, bugfix, Docker/Render config.
5. **Docs & delivery**: architecture/methodology/api/testing/deployment/report/presentation, git push, deploy guidance.

## MVP cuts (documented)
- Classifier uses sklearn (RandomForest) as reliable baseline; ClassRBM described as research-inspired extension (not exact reproduction).
- Synthetic labelled dataset generated for demo; CICIDS2017 import supported.
- Feedback updates Markov transition stats (verified outcomes) + audit; classifier not auto-retrained on unverified feedback.
- SQLite default; Postgres path documented.
- Auth is a simple demo login (no external IdP).

## Acceptance mapping
Simulate events -> Fog analysis -> Cloud storage -> L0-L4 prediction -> Markov next-state -> simulated response -> analyst feedback -> transition stats update -> metrics visible -> refresh persists (SQLite).
