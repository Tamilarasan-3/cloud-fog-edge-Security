import csv
from pathlib import Path

import app.risk as risk
from app.risk import FEATURE_NAMES, RiskInput, predict_risk
from train_model import train


def test_score_is_bounded_and_explained():
    result = predict_risk(RiskInput(100, 180, 40, 1.4, 8))
    assert 0 <= result["score"] <= 100
    assert result["level"] == "Critical"
    assert "Repeated authentication failures" in result["drivers"]


def test_low_risk_has_fallback_driver():
    result = predict_risk(RiskInput(0, 0, 0, 0, 1))
    assert result["level"] == "Low"
    assert result["drivers"] == ["No dominant risk driver"]


def test_training_csv_creates_model_used_for_prediction(tmp_path, monkeypatch):
    csv_path = tmp_path / "labeled-risk.csv"
    model_path = tmp_path / "risk_model.joblib"
    with csv_path.open("w", newline="", encoding="utf-8") as source:
        writer = csv.writer(source)
        writer.writerow([*FEATURE_NAMES, "risk_level"])
        for index in range(12):
            writer.writerow([index % 3, index, 0, index / 100, 1, "Low"])
            writer.writerow([20 + index, 70 + index, 8, 0.9, 5, "Critical"])

    train(Path(csv_path), model_path)
    monkeypatch.setattr(risk, "MODEL_PATH", model_path)
    risk._load_model.cache_clear()

    result = predict_risk(RiskInput(24, 75, 9, 0.92, 5))

    assert result["method"] == "trained_model"
    assert result["level"] == "Critical"
