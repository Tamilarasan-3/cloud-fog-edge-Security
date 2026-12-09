import uuid
import random
from datetime import datetime, timezone
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from .models import Device, NetworkEvent, Alert, Prediction, AuditLog
from .ml import extract_features, heuristic_score

DEVICE_SEED = [
    ("edge-cam-01","Edge Camera 01","camera","Building A Gate","10.10.1.11"),
    ("edge-cam-02","Edge Camera 02","camera","Building A Lobby","10.10.1.12"),
    ("edge-sensor-01","Temp Sensor 01","sensor","Warehouse","10.10.2.11"),
    ("edge-sensor-02","Temp Sensor 02","sensor","Warehouse","10.10.2.12"),
    ("edge-plc-01","PLC Controller 01","plc","Plant Line 1","10.10.3.11"),
    ("edge-plc-02","PLC Controller 02","plc","Plant Line 2","10.10.3.12"),
    ("edge-gw-01","IoT Gateway 01","gateway","Floor 1","10.10.4.11"),
    ("edge-gw-02","IoT Gateway 02","gateway","Floor 2","10.10.4.12"),
    ("edge-kiosk-01","Kiosk 01","kiosk","Reception","10.10.5.11"),
    ("edge-meter-01","Smart Meter 01","meter","Utility Room","10.10.6.11"),
]

SCENARIOS = {
    "normal": dict(failed=(0,2), packets=(5,120), bytes_per=(60,900), dur=(0.05,20), dst=[80,443,53,123,1883,8080], anomaly=(0.0,0.2), hint="normal"),
    "suspicious": dict(failed=(5,60), packets=(100,4000), bytes_per=(80,1800), dur=(0.01,60), dst=[21,22,23,445,3389,8080,5000], anomaly=(0.5,0.99), hint="suspicious"),
}


def seed_devices(db: Session):
    if db.execute(select(func.count(Device.id))).scalar_one() > 0:
        return
    now = datetime.now(timezone.utc)
    for did, name, dtype, loc, ip in DEVICE_SEED:
        db.add(Device(device_id=did, name=name, device_type=dtype, location=loc, ip_address=ip, status="online", last_seen=now))
    db.commit()


def _rand(a,b):
    return a + random.random()*(b-a)


def generate_event(db: Session, scenario: str = "mixed", device_id: str | None = None) -> NetworkEvent:
    seed_devices(db)
    devices = db.execute(select(Device)).scalars().all()
    dev = None
    if device_id:
        dev = db.execute(select(Device).where(Device.device_id==device_id)).scalars().first()
    if not dev:
        dev = random.choice(devices)
    mode = scenario
    if scenario == "mixed":
        mode = "suspicious" if random.random() < 0.35 else "normal"
    cfg = SCENARIOS["suspicious"] if mode == "suspicious" else SCENARIOS["normal"]
    packets = random.randint(*cfg["packets"])
    bpp = random.randint(*cfg["bytes_per"])
    ev = NetworkEvent(
        event_uid=str(uuid.uuid4()),
        device_id=dev.device_id,
        timestamp=datetime.now(timezone.utc),
        src_ip=dev.ip_address,
        dst_ip=f"198.51.100.{random.randint(2,200)}",
        src_port=random.randint(1024,65535),
        dst_port=random.choice(cfg["dst"]),
        protocol=random.choice(["TCP","UDP"]),
        packet_count=packets,
        byte_count=packets*bpp,
        duration=round(_rand(*cfg["dur"]),3),
        flags=random.choice(["SYN","ACK","SYN-ACK","PSH","RST"]),
        failed_logins=random.randint(*cfg["failed"]),
        label_hint=cfg["hint"],
        layer="edge",
    )
    dev.last_seen = ev.timestamp
    db.add(ev)
    db.commit()
    db.refresh(ev)
    return ev


def fog_analyze_event(db: Session, event: NetworkEvent) -> dict:
    # derive a few extra context features for analysis
    payload = {
        "failed_logins": event.failed_logins,
        "packet_count": event.packet_count,
        "byte_count": event.byte_count,
        "duration": event.duration,
        "dst_port": event.dst_port,
        "src_port": event.src_port,
        "protocol": event.protocol,
        "exposed_services": 3 if event.dst_port in (22,23,445,3389,8080) else 1,
        "anomaly_score": 0.75 if event.label_hint == "suspicious" else min(0.35, (event.failed_logins/50) + (event.packet_count/10000)),
        "patch_age_days": 45,
        "data_sensitivity": 3,
    }
    feats = extract_features(payload)
    state, score, probs = heuristic_score(feats)
    reasons = []
    if event.failed_logins >= 5: reasons.append("repeated failed logins")
    if feats["packets_per_second"] > 500: reasons.append("high packet rate")
    if event.dst_port in (22,23,445,3389): reasons.append("sensitive service port targeted")
    if feats["anomaly_score"] >= 0.6: reasons.append("elevated anomaly score")
    if not reasons: reasons.append("within normal baseline")
    event.layer = "fog"
    event.fog_risk_score = score
    event.fog_reason = "; ".join(reasons)
    db.add(event)
    # create alert for suspicious
    alert = None
    if state in ("L2","L3","L4"):
        severity = "critical" if state in ("L3","L4") else "high"
        alert = Alert(event_uid=event.event_uid, device_id=event.device_id, severity=severity, state=state,
                      title=f"Suspicious activity {state}", message=event.fog_reason, status="open", source_layer="fog")
        db.add(alert)
    db.add(AuditLog(actor="system", action="fog_analyze", entity_type="event", entity_id=event.event_uid,
                    details={"state":state,"score":score,"reasons":reasons}))
    db.commit()
    if alert: db.refresh(alert)
    db.refresh(event)
    return {"event_uid": event.event_uid, "fog_state": state, "fog_risk_score": score, "reasons": reasons, "alert_created": bool(alert), "alert": serialize_alert(alert) if alert else None}


def serialize_event(e: NetworkEvent) -> dict:
    return {
        "id": e.id, "event_uid": e.event_uid, "device_id": e.device_id, "timestamp": e.timestamp.isoformat(),
        "src_ip": e.src_ip, "dst_ip": e.dst_ip, "src_port": e.src_port, "dst_port": e.dst_port,
        "protocol": e.protocol, "packet_count": e.packet_count, "byte_count": e.byte_count, "duration": e.duration,
        "flags": e.flags, "failed_logins": e.failed_logins, "label_hint": e.label_hint, "layer": e.layer,
        "fog_risk_score": e.fog_risk_score, "fog_reason": e.fog_reason,
    }


def serialize_alert(a: Alert) -> dict:
    return {"id": a.id, "event_uid": a.event_uid, "device_id": a.device_id, "created_at": a.created_at.isoformat(),
            "severity": a.severity, "state": a.state, "title": a.title, "message": a.message, "status": a.status, "source_layer": a.source_layer}
