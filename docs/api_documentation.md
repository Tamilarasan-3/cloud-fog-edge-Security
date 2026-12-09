# API Documentation

Base URL (local): `http://localhost:8000`  
Swagger UI: `http://localhost:8000/docs`

## Auth
- `POST /api/auth/login` - demo login `{username,password}` -> `{token,username,role}`

## Health
- `GET /api/health`

## Devices / Edge
- `GET /api/devices`
- `GET /api/devices/{device_id}`
- `POST /api/simulate/edge` body `{count, scenario}` scenario=`normal|suspicious|mixed`

## Events
- `GET /api/events?limit=100&device_id=`
- `GET /api/events/{event_uid}`

## Fog
- `POST /api/fog/analyze` body `{event_uid}`
- `POST /api/fog/analyze-pending?limit=20`
- `GET /api/fog/summary`

## Prediction / Cloud
- `POST /api/predict` body `PredictRequest` (event_uid or manual features)
- `GET /api/predictions?limit=100`

## Markov
- `GET /api/markov/matrix`
- `POST /api/markov/predict?current_state=L0`

## Feedback / Closed Loop
- `POST /api/feedback` body `{prediction_id, verdict, observed_state, analyst, notes}`
- `GET /api/feedback`

## Alerts
- `GET /api/alerts?status=open`
- `PATCH /api/alerts/{alert_id}` body `{status}`

## ML / Analytics
- `GET /api/ml/metrics`
- `POST /api/ml/train` (retrain synthetic/demo baseline)
- `GET /api/cloud/analytics`
- `GET /api/dashboard/stats`
- `GET /api/audit`

## Example
```bash
curl -X POST http://localhost:8000/api/simulate/edge -H "Content-Type: application/json" -d "{\"count\":3,\"scenario\":\"suspicious\"}"
```
