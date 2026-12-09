from datetime import datetime
from typing import Optional, Dict, Any, List
from pydantic import BaseModel, Field

class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=128)

class LoginResponse(BaseModel):
    token: str
    username: str
    role: str

class DeviceOut(BaseModel):
    device_id: str
    name: str
    device_type: str
    location: str
    ip_address: str
    status: str
    last_seen: datetime

class EventIn(BaseModel):
    device_id: str
    src_ip: str
    dst_ip: str = "10.0.0.5"
    src_port: int = Field(ge=0, le=65535)
    dst_port: int = Field(ge=0, le=65535)
    protocol: str = "TCP"
    packet_count: int = Field(ge=0, le=1000000)
    byte_count: int = Field(ge=0, le=100000000)
    duration: float = Field(ge=0, le=86400)
    flags: str = "SYN"
    failed_logins: int = Field(ge=0, le=10000, default=0)
    label_hint: str = "normal"

class EventOut(EventIn):
    id: int
    event_uid: str
    timestamp: datetime
    layer: str
    fog_risk_score: float
    fog_reason: str

class SimulateRequest(BaseModel):
    count: int = Field(default=5, ge=1, le=100)
    scenario: str = Field(default="mixed")  # normal|suspicious|mixed

class AnalyzeRequest(BaseModel):
    event_uid: str

class PredictRequest(BaseModel):
    event_uid: Optional[str] = None
    device_id: str = "manual-device"
    failed_logins: int = Field(ge=0, le=10000, default=0)
    packet_count: int = Field(ge=0, le=1000000, default=10)
    byte_count: int = Field(ge=0, le=100000000, default=1000)
    duration: float = Field(ge=0, le=86400, default=1.0)
    dst_port: int = Field(ge=0, le=65535, default=443)
    src_port: int = Field(ge=0, le=65535, default=12345)
    protocol: str = "TCP"
    exposed_services: int = Field(ge=0, le=100, default=1)
    anomaly_score: float = Field(ge=0, le=1, default=0.1)
    patch_age_days: int = Field(ge=0, le=3650, default=30)
    data_sensitivity: int = Field(ge=1, le=5, default=2)
    current_state: Optional[str] = None

class FeedbackRequest(BaseModel):
    prediction_id: int
    verdict: str = Field(pattern="^(confirmed|false_positive|corrected)$")
    observed_state: str = Field(pattern="^L[0-4]$")
    analyst: str = Field(default="admin", min_length=1, max_length=64)
    notes: str = Field(default="", max_length=1000)

class AlertUpdate(BaseModel):
    status: str = Field(pattern="^(open|acknowledged|resolved)$")
