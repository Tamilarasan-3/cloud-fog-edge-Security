import json
from pathlib import Path
from functools import lru_cache
from typing import Dict, Any
import numpy as np
from joblib import load
from .config import get_settings

# import trainer from backend/train_model.py
import importlib.util, sys
_TRAINER_PATH = Path(__file__).resolve().parents[1] / "train_model.py"
_spec = importlib.util.spec_from_file_location("train_model", _TRAINER_PATH)
trainer = importlib.util.module_from_spec(_spec)
sys.modules.setdefault("train_model", trainer)
_spec.loader.exec_module(trainer)

LABELS = trainer.LABELS
LABEL_NAMES = trainer.LABEL_NAMES
FEATURES = trainer.FEATURES


def ensure_model():
    settings = get_settings()
    model_path = Path(settings.model_path)
    metrics_path = Path(settings.metrics_path)
    if not model_path.exists() or not metrics_path.exists():
        trainer.train_and_save(None, model_path.parent)
    return model_path, metrics_path


@lru_cache(maxsize=1)
def _load():
    model_path, metrics_path = ensure_model()
    bundle = load(model_path)
    metrics = json.loads(Path(metrics_path).read_text(encoding="utf-8"))
    return bundle, metrics


def reload_model():
    _load.cache_clear()
    return _load()


def extract_features(payload: Dict[str, Any]) -> Dict[str, float]:
    # Normalize/derive features from an event-like payload.
    failed = float(payload.get("failed_logins", 0) or 0)
    packets = float(payload.get("packet_count", 0) or 0)
    bytes_ = float(payload.get("byte_count", 0) or 0)
    duration = float(payload.get("duration", 0) or 0.0)
    dst_port = float(payload.get("dst_port", 0) or 0)
    src_port = float(payload.get("src_port", 0) or 0)
    proto = str(payload.get("protocol", "TCP")).upper()
    exposed = float(payload.get("exposed_services", 1) or 1)
    anomaly = float(payload.get("anomaly_score", 0.0) or 0.0)
    patch = float(payload.get("patch_age_days", 30) or 30)
    sens = float(payload.get("data_sensitivity", 2) or 2)
    bpp = bytes_ / packets if packets > 0 else 0.0
    pps = packets / duration if duration > 0 else float(packets)
    return {
        "failed_logins": failed,
        "packet_count": packets,
        "byte_count": bytes_,
        "duration": duration,
        "dst_port": dst_port,
        "src_port_is_privileged": 1.0 if 0 < src_port < 1024 else 0.0,
        "protocol_tcp": 1.0 if proto == "TCP" else 0.0,
        "protocol_udp": 1.0 if proto == "UDP" else 0.0,
        "exposed_services": exposed,
        "anomaly_score": anomaly,
        "patch_age_days": patch,
        "data_sensitivity": sens,
        "bytes_per_packet": bpp,
        "packets_per_second": pps,
    }


def heuristic_score(features: Dict[str, float]) -> tuple[str, float, Dict[str, float]]:
    # Transparent fallback/feature scoring used also by Fog; returns (state, score0-100, probs).
    score = 0.0
    score += min(features["failed_logins"] / 20, 1) * 25
    score += min(features["packets_per_second"] / 2000, 1) * 20
    score += min(features["bytes_per_packet"] / 2000, 1) * 10
    score += min(features["anomaly_score"], 1) * 25
    score += min(features["exposed_services"] / 10, 1) * 8
    score += min(features["patch_age_days"] / 365, 1) * 7
    score += min(features["data_sensitivity"] / 5, 1) * 5
    if features["dst_port"] in (22, 23, 445, 3389):
        score += 5
    score = max(0.0, min(100.0, score))
    # map to state
    if score < 20: state = "L0"
    elif score < 40: state = "L1"
    elif score < 60: state = "L2"
    elif score < 80: state = "L3"
    else: state = "L4"
    # soft probs around the state
    probs = {l: 0.01 for l in LABELS}
    probs[state] = 0.8
    idx = LABELS.index(state)
    for nidx in [idx-1, idx+1]:
        if 0 <= nidx < len(LABELS):
            probs[LABELS[nidx]] += 0.09
    s = sum(probs.values())
    probs = {k: round(v/s, 4) for k,v in probs.items()}
    return state, round(score,2), probs


def predict(payload: Dict[str, Any]) -> Dict[str, Any]:
    bundle, _ = _load()
    model = bundle["model"]
    feat_names = bundle["features"]
    feats = extract_features(payload)
    import pandas as _pd
    X = _pd.DataFrame([[feats[name] for name in feat_names]], columns=feat_names)
    pred = model.predict(X)[0]
    if hasattr(model, "predict_proba"):
        proba = model.predict_proba(X)[0]
        classes = list(model.classes_)
        prob_map = {lab: float(proba[classes.index(lab)]) if lab in classes else 0.0 for lab in LABELS}
    else:
        _, _, prob_map = heuristic_score(feats)
        pred = max(prob_map, key=prob_map.get)
    total = sum(prob_map.values()) or 1.0
    prob_map = {k: round(v/total, 4) for k, v in prob_map.items()}
    confidence = float(prob_map.get(pred, max(prob_map.values())))
    _, risk_score, _ = heuristic_score(feats)
    return {
        "model_name": "RandomForestClassifier",
        "predicted_state": pred,
        "predicted_label": LABEL_NAMES[pred],
        "confidence": round(confidence, 4),
        "probabilities": prob_map,
        "risk_score": risk_score,
        "features": feats,
    }


def get_metrics() -> Dict[str, Any]:
    _, metrics = _load()
    return metrics

