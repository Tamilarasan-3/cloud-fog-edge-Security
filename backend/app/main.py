import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, Depends, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from sqlalchemy import select, func, desc

from .config import get_settings
from .db import Base, engine, get_db
from .models import Device, NetworkEvent, Prediction, Alert, Feedback, TransitionCount, AuditLog
from .schemas import LoginRequest, SimulateRequest, AnalyzeRequest, PredictRequest, FeedbackRequest, AlertUpdate
from .simulation import seed_devices, generate_event, fog_analyze_event, serialize_event, serialize_alert
from . import ml, markov

settings = get_settings()

app = FastAPI(title="Cloud-Fog-Edge Security Risk Prediction API", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    Path(settings.model_path).parent.mkdir(parents=True, exist_ok=True)
    Path(settings.database_url.replace("sqlite:///", "")).parent.mkdir(parents=True, exist_ok=True) if settings.database_url.startswith("sqlite") else None
    Base.metadata.create_all(bind=engine)
    with Session(engine) as db:
        seed_devices(db)
        markov.ensure_transition_table(db)
    # ensure model/metrics exist (train if missing)
    try:
        ml.ensure_model()
    except Exception:
        # training may take a moment; if it fails we still serve with heuristic
        pass


def log_audit(db: Session, actor: str, action: str, entity_type: str, entity_id: str, details: dict):
    db.add(AuditLog(actor=actor, action=action, entity_type=entity_type, entity_id=str(entity_id), details=details))
    db.commit()


# ---------- Auth (simple demo) ----------
@app.post("/api/auth/login")
def login(payload: LoginRequest):
    if payload.username == settings.demo_username and payload.password == settings.demo_password:
        token = f"demo-token-{payload.username}"  # demo only
        return {"token": token, "username": payload.username, "role": "analyst", "demo": True}
    raise HTTPException(status_code=401, detail="Invalid credentials")


@app.get("/api/health")
def health():
    db_ok = True
    try:
        with Session(engine) as db:
            db.execute(select(func.count(Device.id)))
    except Exception:
        db_ok = False
    return {"status": "ok" if db_ok else "degraded", "time": datetime.now(timezone.utc).isoformat(), "database": db_ok, "env": settings.app_env}


# ---------- Devices / Edge ----------
@app.get("/api/devices")
def list_devices(db: Session = Depends(get_db)):
    seed_devices(db)
    devices = db.execute(select(Device).order_by(Device.device_id)).scalars().all()
    out = []
    for d in devices:
        ev_count = db.execute(select(func.count(NetworkEvent.id)).where(NetworkEvent.device_id==d.device_id)).scalar_one()
        out.append({"device_id": d.device_id, "name": d.name, "device_type": d.device_type, "location": d.location,
                    "ip_address": d.ip_address, "status": d.status, "last_seen": d.last_seen.isoformat(), "event_count": ev_count})
    return out


@app.get("/api/devices/{device_id}")
def get_device(device_id: str, db: Session = Depends(get_db)):
    d = db.execute(select(Device).where(Device.device_id==device_id)).scalars().first()
    if not d: raise HTTPException(404, "Device not found")
    events = db.execute(select(NetworkEvent).where(NetworkEvent.device_id==device_id).order_by(desc(NetworkEvent.timestamp)).limit(20)).scalars().all()
    return {"device": {"device_id": d.device_id, "name": d.name, "device_type": d.device_type, "location": d.location,
            "ip_address": d.ip_address, "status": d.status, "last_seen": d.last_seen.isoformat()}, "recent_events": [serialize_event(e) for e in events]}


@app.post("/api/simulate/edge")
def simulate_edge(payload: SimulateRequest, db: Session = Depends(get_db)):
    events = [serialize_event(generate_event(db, scenario=payload.scenario)) for _ in range(payload.count)]
    log_audit(db, "system", "simulate_edge", "simulation", "batch", {"count": payload.count, "scenario": payload.scenario})
    return {"generated": len(events), "scenario": payload.scenario, "events": events}


# ---------- Events ----------
@app.get("/api/events")
def list_events(limit: int = 100, device_id: Optional[str] = None, db: Session = Depends(get_db)):
    limit = max(1, min(limit, 500))
    q = select(NetworkEvent).order_by(desc(NetworkEvent.timestamp)).limit(limit)
    if device_id: q = q.where(NetworkEvent.device_id==device_id)
    rows = db.execute(q).scalars().all()
    return [serialize_event(e) for e in rows]


@app.get("/api/events/{event_uid}")
def get_event(event_uid: str, db: Session = Depends(get_db)):
    e = db.execute(select(NetworkEvent).where(NetworkEvent.event_uid==event_uid)).scalars().first()
    if not e: raise HTTPException(404, "Event not found")
    preds = db.execute(select(Prediction).where(Prediction.event_uid==event_uid).order_by(desc(Prediction.created_at))).scalars().all()
    return {"event": serialize_event(e), "predictions": [serialize_prediction(p) for p in preds]}


# ---------- Fog ----------
@app.post("/api/fog/analyze")
def fog_analyze(payload: AnalyzeRequest, db: Session = Depends(get_db)):
    e = db.execute(select(NetworkEvent).where(NetworkEvent.event_uid==payload.event_uid)).scalars().first()
    if not e: raise HTTPException(404, "Event not found")
    return fog_analyze_event(db, e)


@app.post("/api/fog/analyze-pending")
def fog_analyze_pending(limit: int = 20, db: Session = Depends(get_db)):
    # analyze events that haven't been fog-processed (layer == edge)
    limit = max(1, min(limit, 200))
    rows = db.execute(select(NetworkEvent).where(NetworkEvent.layer=="edge").order_by(desc(NetworkEvent.timestamp)).limit(limit)).scalars().all()
    results = [fog_analyze_event(db, e) for e in rows]
    return {"analyzed": len(results), "results": results}


@app.get("/api/fog/summary")
def fog_summary(db: Session = Depends(get_db)):
    total = db.execute(select(func.count(NetworkEvent.id))).scalar_one()
    analyzed = db.execute(select(func.count(NetworkEvent.id)).where(NetworkEvent.layer!="edge")).scalar_one()
    suspicious = db.execute(select(func.count(NetworkEvent.id)).where(NetworkEvent.fog_risk_score >= 40)).scalar_one()
    avg = db.execute(select(func.avg(NetworkEvent.fog_risk_score)).where(NetworkEvent.layer!="edge")).scalar_one() or 0
    recent = db.execute(select(NetworkEvent).where(NetworkEvent.layer!="edge").order_by(desc(NetworkEvent.timestamp)).limit(10)).scalars().all()
    return {"total_events": total, "analyzed_events": analyzed, "pending_events": total-analyzed,
            "suspicious_events": suspicious, "average_fog_risk": round(float(avg),2), "recent": [serialize_event(e) for e in recent]}


# ---------- Prediction / Cloud ----------
def recommend_action(state: str) -> str:
    return {"L0":"NO_ACTION","L1":"MONITOR","L2":"ALERT","L3":"RATE_LIMIT","L4":"ISOLATE"}.get(state, "MONITOR")

def action_effect(state: str) -> str:
    return {
        "NO_ACTION": "No action taken. Traffic allowed.",
        "MONITOR": "Monitoring increased (simulated). Thresholds tightened for device.",
        "ALERT": "SOC alert raised (simulated notification dispatched).",
        "RATE_LIMIT": "Rate limiting applied (simulated). New connections throttled.",
        "ISOLATE": "Device isolated to quarantine VLAN (SIMULATED ONLY - no real network change).",
    }.get(state, "No action.")


def serialize_prediction(p: Prediction) -> dict:
    return {"id": p.id, "event_uid": p.event_uid, "device_id": p.device_id, "created_at": p.created_at.isoformat(),
            "model_name": p.model_name, "predicted_state": p.predicted_state, "predicted_label": p.predicted_label,
            "confidence": p.confidence, "probabilities": p.probabilities, "current_state": p.current_state,
            "next_state": p.next_state, "next_state_probability": p.next_state_probability,
            "next_state_distribution": p.next_state_distribution, "recommended_action": p.recommended_action,
            "action_taken": p.action_taken, "status": p.status}


@app.post("/api/predict")
def predict(payload: PredictRequest, db: Session = Depends(get_db)):
    event = None
    data = payload.model_dump()
    if payload.event_uid:
        event = db.execute(select(NetworkEvent).where(NetworkEvent.event_uid==payload.event_uid)).scalars().first()
        if not event: raise HTTPException(404, "Event not found")
        # enrich from event
        data.update({"device_id": event.device_id, "failed_logins": event.failed_logins, "packet_count": event.packet_count,
                     "byte_count": event.byte_count, "duration": event.duration, "dst_port": event.dst_port,
                     "src_port": event.src_port, "protocol": event.protocol,
                     "anomaly_score": 0.75 if event.label_hint=="suspicious" else max(0.05, event.fog_risk_score/100),
                     "exposed_services": 3 if event.dst_port in (22,23,445,3389,8080) else 1})
    result = ml.predict(data)
    current_state = payload.current_state or result["predicted_state"]
    if current_state not in markov.STATES:
        current_state = result["predicted_state"]
    next_state, next_prob, dist = markov.predict_next(current_state, db)
    action = recommend_action(result["predicted_state"])
    pred = Prediction(
        event_uid=event.event_uid if event else (payload.event_uid or "manual"),
        device_id=data.get("device_id","manual-device"),
        model_name=result["model_name"],
        predicted_state=result["predicted_state"],
        predicted_label=result["predicted_label"],
        confidence=result["confidence"],
        probabilities=result["probabilities"],
        current_state=current_state,
        next_state=next_state,
        next_state_probability=next_prob,
        next_state_distribution=dist,
        recommended_action=action,
        action_taken=action,
        status="open",
    )
    db.add(pred)
    # alert on high
    if result["predicted_state"] in ("L2","L3","L4"):
        sev = "critical" if result["predicted_state"] in ("L3","L4") else "high"
        db.add(Alert(event_uid=pred.event_uid, device_id=pred.device_id, severity=sev, state=result["predicted_state"],
                     title=f"ML risk {result['predicted_state']} - {result['predicted_label']}",
                     message=f"Model predicted {result['predicted_state']} ({result['confidence']*100:.1f}% confidence). Action: {action}.",
                     status="open", source_layer="cloud"))
    db.commit(); db.refresh(pred)
    log_audit(db, "system", "predict", "prediction", pred.id, {"state":pred.predicted_state,"next":next_state,"action":action})
    return {**serialize_prediction(pred), "risk_score": result["risk_score"], "action_effect": action_effect(action),
            "markov_limitations": markov.explain_limitations()}


@app.get("/api/predictions")
def list_predictions(limit: int = 100, db: Session = Depends(get_db)):
    rows = db.execute(select(Prediction).order_by(desc(Prediction.created_at)).limit(max(1,min(limit,500)))).scalars().all()
    return [serialize_prediction(p) for p in rows]


# ---------- Markov ----------
@app.get("/api/markov/matrix")
def markov_matrix(db: Session = Depends(get_db)):
    return {"states": markov.STATES, "matrix": markov.get_matrix(db), "counts": markov.get_raw_counts(db),
            "smoothing": markov.SMOOTHING, "limitations": markov.explain_limitations()}


@app.post("/api/markov/predict")
def markov_predict(current_state: str = "L0", db: Session = Depends(get_db)):
    if current_state not in markov.STATES: raise HTTPException(400, "Invalid state")
    nxt, prob, dist = markov.predict_next(current_state, db)
    return {"current_state": current_state, "next_state": nxt, "next_state_probability": prob,
            "distribution": dist, "limitations": markov.explain_limitations()}


# ---------- Feedback / closed loop ----------
@app.post("/api/feedback")
def submit_feedback(payload: FeedbackRequest, db: Session = Depends(get_db)):
    pred = db.execute(select(Prediction).where(Prediction.id==payload.prediction_id)).scalars().first()
    if not pred: raise HTTPException(404, "Prediction not found")
    before = markov.get_matrix(db)
    applied = False
    # Only update Markov stats from verified outcomes (confirmed or corrected, not false_positive noise unless explicit)
    if payload.verdict in ("confirmed", "corrected"):
        markov.update_transition(db, pred.current_state, payload.observed_state, weight=1.0)
        applied = True
    fb = Feedback(prediction_id=pred.id, event_uid=pred.event_uid, analyst=payload.analyst,
                  verdict=payload.verdict, observed_state=payload.observed_state, notes=payload.notes, applied_to_markov=applied)
    db.add(fb)
    pred.status = "reviewed"
    # store audit
    after = markov.get_matrix(db)
    db.add(AuditLog(actor=payload.analyst, action="feedback_submit", entity_type="prediction", entity_id=str(pred.id),
                    details={"verdict": payload.verdict, "observed_state": payload.observed_state,
                             "applied_to_markov": applied, "from_state": pred.current_state,
                             "predicted_state": pred.predicted_state, "before": before.get(pred.current_state),
                             "after": after.get(pred.current_state)}))
    db.commit(); db.refresh(fb)
    # recompute next-state using updated matrix for "after" view
    new_next, new_prob, new_dist = markov.predict_next(pred.current_state, db)
    return {"feedback_id": fb.id, "applied_to_markov": applied, "prediction_id": pred.id,
            "before_next_state": pred.next_state, "before_next_probability": pred.next_state_probability,
            "after_next_state": new_next, "after_next_probability": new_prob,
            "after_distribution": new_dist, "message": "Feedback recorded. Markov transition stats updated from verified outcome." if applied else "Feedback recorded. Markov not updated for false_positive verdict (no verified transition)."}


@app.get("/api/feedback")
def list_feedback(limit: int = 100, db: Session = Depends(get_db)):
    rows = db.execute(select(Feedback).order_by(desc(Feedback.created_at)).limit(max(1,min(limit,500)))).scalars().all()
    return [{"id":f.id,"prediction_id":f.prediction_id,"event_uid":f.event_uid,"created_at":f.created_at.isoformat(),
             "analyst":f.analyst,"verdict":f.verdict,"observed_state":f.observed_state,"notes":f.notes,"applied_to_markov":f.applied_to_markov} for f in rows]


# ---------- Alerts ----------
@app.get("/api/alerts")
def list_alerts(status: Optional[str] = None, limit: int = 100, db: Session = Depends(get_db)):
    q = select(Alert).order_by(desc(Alert.created_at)).limit(max(1,min(limit,500)))
    if status: q = q.where(Alert.status==status)
    return [serialize_alert(a) for a in db.execute(q).scalars().all()]


@app.patch("/api/alerts/{alert_id}")
def update_alert(alert_id: int, payload: AlertUpdate, db: Session = Depends(get_db)):
    a = db.execute(select(Alert).where(Alert.id==alert_id)).scalars().first()
    if not a: raise HTTPException(404, "Alert not found")
    a.status = payload.status
    db.commit(); db.refresh(a)
    log_audit(db, "analyst", "alert_update", "alert", a.id, {"status": a.status})
    return serialize_alert(a)


# ---------- ML metrics ----------
@app.get("/api/ml/metrics")
def ml_metrics():
    try:
        return ml.get_metrics()
    except Exception as e:
        raise HTTPException(500, f"Metrics unavailable: {e}")


@app.post("/api/ml/train")
def ml_train():
    # retrain from synthetic/default data (safe, local). Does NOT use unverified feedback.
    from . import ml as _ml; import importlib.util; 
    metrics = _ml.trainer.train_and_save(None, Path(settings.model_path).parent)
    ml.reload_model()
    return {"status":"trained","metrics": {"accuracy":metrics["accuracy"],"f1_weighted":metrics["f1_weighted"],"rows_total":metrics["rows_total"],"data_source":metrics["data_source"]}}


# ---------- Cloud analytics / dashboard ----------
@app.get("/api/cloud/analytics")
def cloud_analytics(db: Session = Depends(get_db)):
    by_state = {}
    for s in markov.STATES:
        by_state[s] = db.execute(select(func.count(Prediction.id)).where(Prediction.predicted_state==s)).scalar_one()
    timeline = []
    # last 24 events grouped simply by order (MVP)
    rows = db.execute(select(NetworkEvent).order_by(desc(NetworkEvent.timestamp)).limit(30)).scalars().all()
    for e in reversed(rows):
        timeline.append({"time": e.timestamp.strftime("%H:%M:%S"), "risk": e.fog_risk_score, "device": e.device_id, "hint": e.label_hint})
    return {"risk_distribution": by_state, "timeline": timeline, "total_predictions": sum(by_state.values())}


@app.get("/api/dashboard/stats")
def dashboard_stats(db: Session = Depends(get_db)):
    seed_devices(db)
    total_devices = db.execute(select(func.count(Device.id))).scalar_one()
    online = db.execute(select(func.count(Device.id)).where(Device.status=="online")).scalar_one()
    total_events = db.execute(select(func.count(NetworkEvent.id))).scalar_one()
    suspicious = db.execute(select(func.count(NetworkEvent.id)).where(NetworkEvent.label_hint=="suspicious")).scalar_one()
    normal = total_events - suspicious
    critical_alerts = db.execute(select(func.count(Alert.id)).where(Alert.severity=="critical", Alert.status!="resolved")).scalar_one()
    open_alerts = db.execute(select(func.count(Alert.id)).where(Alert.status!="resolved")).scalar_one()
    latest_pred = db.execute(select(Prediction).order_by(desc(Prediction.created_at)).limit(1)).scalars().first()
    fog_pending = db.execute(select(func.count(NetworkEvent.id)).where(NetworkEvent.layer=="edge")).scalar_one()
    return {
        "total_devices": total_devices,
        "online_devices": online,
        "offline_devices": total_devices - online,
        "total_events": total_events,
        "normal_events": normal,
        "suspicious_events": suspicious,
        "critical_alerts": critical_alerts,
        "open_alerts": open_alerts,
        "current_risk_level": latest_pred.predicted_state if latest_pred else "L0",
        "current_risk_label": latest_pred.predicted_label if latest_pred else "Normal",
        "predicted_next_state": latest_pred.next_state if latest_pred else "L0",
        "predicted_next_probability": latest_pred.next_state_probability if latest_pred else 0.0,
        "cloud_status": "healthy",
        "fog_status": "healthy" if fog_pending < 100 else "degraded",
        "edge_status": "healthy" if online == total_devices else "degraded",
        "fog_pending": fog_pending,
    }


@app.get("/api/audit")
def list_audit(limit: int = 100, db: Session = Depends(get_db)):
    rows = db.execute(select(AuditLog).order_by(desc(AuditLog.created_at)).limit(max(1,min(limit,500)))).scalars().all()
    return [{"id":a.id,"created_at":a.created_at.isoformat(),"actor":a.actor,"action":a.action,"entity_type":a.entity_type,"entity_id":a.entity_id,"details":a.details} for a in rows]


# ---------- Static frontend (production) ----------
DIST_DIR = Path(__file__).resolve().parents[2] / "dist"

if DIST_DIR.exists():
    app.mount("/assets", StaticFiles(directory=DIST_DIR / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        # serve API/docs/openapi normally (already matched above); this catches frontend routes
        if full_path.startswith("api") or full_path.startswith("docs") or full_path.startswith("openapi"):
            raise HTTPException(404, "Not found")
        file_path = DIST_DIR / full_path
        if full_path and file_path.exists() and file_path.is_file():
            return FileResponse(file_path)
        index = DIST_DIR / "index.html"
        if index.exists():
            return FileResponse(index)
        raise HTTPException(404, "Frontend not built")
else:
    @app.get("/")
    def root():
        return {"message": "API running. Build frontend (npm run build) or use Vite dev server.", "docs": "/docs"}


