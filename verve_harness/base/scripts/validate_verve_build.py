"""Deterministic validator for VERVE web build artifacts and design tokens."""

from __future__ import annotations

import json
import sys
from pathlib import Path

REQUIRED_TOKENS = (
    "--verve-primary: #0f766e",
    "--verve-secondary: #4338ca",
    "--verve-bg: #f8fafc",
    "--status-verified-bg",
    "--status-assessed-bg",
    "--status-pending-bg",
    "--status-declared-bg",
    "--status-expired-bg",
    "--status-disputed-bg",
)


def validate_build(root: Path) -> list[str]:
    errors: list[str] = []
    tokens = root / "frontend" / "tokens.css"
    if not tokens.is_file():
        errors.append(f"missing {tokens}")
    else:
        css = tokens.read_text(encoding="utf-8").lower()
        for tok in REQUIRED_TOKENS:
            if tok.lower() not in css:
                errors.append(f"tokens.css missing required token: {tok}")

    manifest = root / "stitch_exports" / "manifest.json"
    if not manifest.is_file():
        errors.append(f"missing Stitch export manifest: {manifest}")
    else:
        data = json.loads(manifest.read_text(encoding="utf-8"))
        screens = data.get("screens") or []
        if not screens:
            errors.append("stitch_exports/manifest.json has no Stitch-generated screens")
        for s in screens:
            html_rel = s.get("html_file", "")
            if not html_rel or not (root / html_rel).is_file():
                errors.append(f"missing downloaded Stitch HTML for screen {s.get('id')}: {html_rel}")

    fe_env = root / "frontend" / ".env"
    be_env = root / "backend" / ".env"
    if not fe_env.is_file() or "VITE_API_BASE_URL=" not in fe_env.read_text(encoding="utf-8"):
        errors.append("frontend/.env missing VITE_API_BASE_URL")
    if not be_env.is_file() or "FRONTEND_ORIGIN=" not in be_env.read_text(encoding="utf-8"):
        errors.append("backend/.env missing FRONTEND_ORIGIN")

    return errors


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.cwd()
    errs = validate_build(target)
    if errs:
        for e in errs:
            print(f"ERROR: {e}")
        sys.exit(1)
    print("OK: VERVE build validated (tokens + Stitch exports present)")
