import os
from datetime import datetime, timezone

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from .risk import RiskInput, predict_risk

app = FastAPI(title="Sentinel Risk API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)

DATABASE_URL = os.getenv("DATABASE_URL", "")
engine = create_engine(DATABASE_URL, pool_pre_ping=True) if DATABASE_URL else None


class PredictionRequest(BaseModel):
    node_id: str = Field(min_length=1, max_length=80)
    layer: str = Field(pattern="^(Edge|Fog|Cloud)$")
    failed_logins: int = Field(ge=0, le=10000)
    patch_age_days: int = Field(ge=0, le=3650)
    exposed_services: int = Field(ge=0, le=1000)
    anomaly_score: float = Field(ge=0, le=1)
    data_sensitivity: int = Field(ge=1, le=5)


class FeedbackRequest(BaseModel):
    prediction_id: str = Field(min_length=1, max_length=80)
    outcome: str = Field(pattern="^(true_positive|false_positive|resolved)$")
    note: str = Field(default="", max_length=500)


@app.on_event("startup")
def initialize_database() -> None:
    if engine is None:
        return
    with engine.begin() as connection:
        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS risk_feedback (
                id BIGSERIAL PRIMARY KEY,
                prediction_id VARCHAR(80) NOT NULL,
                outcome VARCHAR(32) NOT NULL,
                note VARCHAR(500) NOT NULL DEFAULT '',
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        """))


@app.get("/api/health")
def health() -> dict[str, str]:
    database = "not_configured"
    if engine is not None:
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            database = "connected"
        except SQLAlchemyError:
            database = "unavailable"
    return {"status": "ok", "database": database}


@app.post("/api/predict")
def create_prediction(request: PredictionRequest) -> dict:
    result = predict_risk(RiskInput(
        failed_logins=request.failed_logins,
        patch_age_days=request.patch_age_days,
        exposed_services=request.exposed_services,
        anomaly_score=request.anomaly_score,
        data_sensitivity=request.data_sensitivity,
    ))
    return {
        "prediction_id": f"{request.layer.lower()}-{request.node_id}-{int(datetime.now(timezone.utc).timestamp())}",
        "node_id": request.node_id,
        "layer": request.layer,
        **result,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/feedback", status_code=201)
def submit_feedback(request: FeedbackRequest) -> dict[str, str]:
    if engine is None:
        raise HTTPException(status_code=503, detail="Database is not configured")
    try:
        with engine.begin() as connection:
            connection.execute(text("""
                INSERT INTO risk_feedback (prediction_id, outcome, note)
                VALUES (:prediction_id, :outcome, :note)
            """), request.model_dump())
    except SQLAlchemyError as error:
        raise HTTPException(status_code=503, detail="Could not persist feedback") from error
    return {"status": "recorded", "prediction_id": request.prediction_id}
