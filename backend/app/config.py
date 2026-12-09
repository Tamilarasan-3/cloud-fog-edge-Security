import os
from functools import lru_cache
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]

class Settings:
    def __init__(self):
        # lightweight .env loader
        env_path = BASE_DIR / ".env"
        if env_path.exists():
            for line in env_path.read_text(encoding="utf-8").splitlines():
                line=line.strip()
                if not line or line.startswith('#') or '=' not in line: continue
                k,v = line.split('=',1)
                os.environ.setdefault(k.strip(), v.strip())
        self.app_env = os.getenv("APP_ENV", "development")
        self.secret_key = os.getenv("SECRET_KEY", "change-me-demo-secret")
        self.demo_username = os.getenv("DEMO_USERNAME", "admin")
        self.demo_password = os.getenv("DEMO_PASSWORD", "admin123")
        self.database_url = os.getenv("DATABASE_URL", f"sqlite:///{(BASE_DIR / 'backend' / 'data' / 'app.db').as_posix()}")
        self.cors_origins = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000")
        self.model_path = os.getenv("MODEL_PATH", str(BASE_DIR / "backend" / "models" / "risk_model.joblib"))
        self.metrics_path = os.getenv("METRICS_PATH", str(BASE_DIR / "backend" / "models" / "metrics.json"))
        self.port = int(os.getenv("PORT", "8000"))

@lru_cache
def get_settings() -> Settings:
    return Settings()
