import os, json
import pytest
from fastapi.testclient import TestClient

# use a temp db per test session
@pytest.fixture(scope="session")
def client(tmp_path_factory):
    tmp = tmp_path_factory.mktemp("data")
    db_path = tmp / "test.db"
    os.environ["DATABASE_URL"] = f"sqlite:///{db_path.as_posix()}"
    os.environ["MODEL_PATH"] = str(tmp / "risk_model.joblib")
    os.environ["METRICS_PATH"] = str(tmp / "metrics.json")
    # reload settings/module state
    from app.config import get_settings
    get_settings.cache_clear()
    # reset engine
    import app.db as dbmod
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    dbmod.engine = create_engine(os.environ["DATABASE_URL"], connect_args={"check_same_thread": False})
    dbmod.SessionLocal = sessionmaker(bind=dbmod.engine, autoflush=False, autocommit=False)
    import app.main as mainmod
    mainmod.engine = dbmod.engine
    mainmod.Base.metadata.create_all(bind=dbmod.engine)
    with TestClient(mainmod.app) as c:
        yield c


def test_health(client):
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


def test_devices_seeded(client):
    r = client.get("/api/devices")
    assert r.status_code == 200
    data = r.json()
    assert len(data) >= 10


def test_simulate_fog_predict_feedback_flow(client):
    # simulate
    r = client.post("/api/simulate/edge", json={"count": 3, "scenario": "suspicious"})
    assert r.status_code == 200
    events = r.json()["events"]
    assert len(events) == 3
    uid = events[0]["event_uid"]

    # fog analyze
    r = client.post("/api/fog/analyze", json={"event_uid": uid})
    assert r.status_code == 200
    fog = r.json()
    assert "fog_state" in fog
    assert fog["fog_risk_score"] >= 0

    # predict
    r = client.post("/api/predict", json={"event_uid": uid, "current_state": fog["fog_state"]})
    assert r.status_code == 200
    pred = r.json()
    assert pred["predicted_state"] in ["L0","L1","L2","L3","L4"]
    assert "next_state" in pred
    assert "recommended_action" in pred
    pred_id = pred["id"]

    # markov matrix
    r = client.get("/api/markov/matrix")
    assert r.status_code == 200
    mat = r.json()
    assert "L0" in mat["matrix"]

    # feedback (verified)
    r = client.post("/api/feedback", json={"prediction_id": pred_id, "verdict": "confirmed", "observed_state": pred["predicted_state"], "analyst": "tester", "notes": "ok"})
    assert r.status_code == 200
    fb = r.json()
    assert fb["applied_to_markov"] is True

    # stats
    r = client.get("/api/dashboard/stats")
    assert r.status_code == 200
    stats = r.json()
    assert stats["total_devices"] >= 10
    assert stats["total_events"] >= 3


def test_markov_predict_endpoint(client):
    r = client.post("/api/markov/predict?current_state=L2")
    assert r.status_code == 200
    body = r.json()
    assert body["current_state"] == "L2"
    assert body["next_state"] in ["L0","L1","L2","L3","L4"]
    assert abs(sum(body["distribution"].values()) - 1.0) < 0.01
