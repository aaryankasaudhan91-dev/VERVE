"""Backend environment configuration loaded from backend/.env."""

from __future__ import annotations

import os
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent


def load_env(path: Path = BACKEND_ROOT / ".env") -> None:
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, val = line.partition("=")
        os.environ.setdefault(key.strip(), val.strip().strip('"').strip("'"))


load_env()

BACKEND_HOST = os.environ.get("BACKEND_HOST", "127.0.0.1")
BACKEND_PORT = int(os.environ.get("BACKEND_PORT", "8000"))
FRONTEND_ORIGINS = [
    o.strip()
    for o in os.environ.get("FRONTEND_ORIGIN", "http://127.0.0.1:5173,http://localhost:5173").split(",")
    if o.strip()
]
DATABASE_PATH = Path(os.environ.get("DATABASE_PATH", "./verve.db"))
if not DATABASE_PATH.is_absolute():
    DATABASE_PATH = (BACKEND_ROOT / DATABASE_PATH).resolve()
VERVE_ENV = os.environ.get("VERVE_ENV", "development")
VERVE_TOKEN_SECRET = os.environ.get("VERVE_TOKEN_SECRET", "verve-dev-secret-change-in-prod-9f2c8a14")
DPDP_COMPLIANCE_MODE = os.environ.get("DPDP_COMPLIANCE_MODE", "strict")
