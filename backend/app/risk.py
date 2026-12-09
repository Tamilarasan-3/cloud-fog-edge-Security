from dataclasses import dataclass
from functools import lru_cache
import os
from pathlib import Path

import joblib


FEATURE_NAMES = (
    "failed_logins",
    "patch_age_days",
    "exposed_services",
    "anomaly_score",
    "data_sensitivity",
)
MODEL_PATH = Path(os.getenv("RISK_MODEL_PATH", Path(__file__).parent.parent / "models" / "risk_model.joblib"))


@dataclass(frozen=True)
class RiskInput:
    failed_logins: int
    patch_age_days: int
    exposed_services: int
    anomaly_score: float
    data_sensitivity: int


@lru_cache(maxsize=1)
def _load_model() -> dict | None:
    if not MODEL_PATH.is_file():
        return None
    return joblib.load(MODEL_PATH)


def predict_risk(values: RiskInput) -> dict[str, int | str | list[str]]:
    """Explainable baseline score; replace with a validated model when labeled data exists."""
    normalized = {
        "failed_logins": min(max(values.failed_logins, 0), 30) / 30,
        "patch_age_days": min(max(values.patch_age_days, 0), 90) / 90,
        "exposed_services": min(max(values.exposed_services, 0), 20) / 20,
        "anomaly_score": min(max(values.anomaly_score, 0), 1),
        "data_sensitivity": min(max(values.data_sensitivity, 1), 5) / 5,
    }
    score = round(100 * (
        0.23 * normalized["failed_logins"]
        + 0.20 * normalized["patch_age_days"]
        + 0.18 * normalized["exposed_services"]
        + 0.27 * normalized["anomaly_score"]
        + 0.12 * normalized["data_sensitivity"]
    ))
    level = "Critical" if score >= 75 else "High" if score >= 55 else "Guarded" if score >= 30 else "Low"
    drivers = [
        label for key, label in (
            ("failed_logins", "Repeated authentication failures"),
            ("patch_age_days", "Stale security patches"),
            ("exposed_services", "Internet-facing services"),
            ("anomaly_score", "Unusual activity pattern"),
            ("data_sensitivity", "Sensitive data exposure"),
        ) if normalized[key] >= 0.6
    ]
    method = "baseline"
    artifact = _load_model()
    if artifact is not None:
        model = artifact["model"]
        features = [[getattr(values, name) for name in FEATURE_NAMES]]
        probabilities = model.predict_proba(features)[0]
        predicted_level = model.classes_[probabilities.argmax()]
        score_by_level = {"Low": 15, "Guarded": 42, "High": 65, "Critical": 88}
        score = round(sum(
            probability * score_by_level[label]
            for label, probability in zip(model.classes_, probabilities)
        ))
        level = str(predicted_level)
        method = "trained_model"
    return {
        "score": score,
        "level": level,
        "drivers": drivers or ["No dominant risk driver"],
        "method": method,
    }
