"""Sync Stitch-downloaded HTML screens into stitch_exports/ and frontend/public/stitch/,
injecting the custom VERVE SVG logo (/verve-logo.svg) and sharp minimalist polish."""

from __future__ import annotations

import json
import re
from pathlib import Path

STEPS_DIR = Path(
    r"C:/Users/rajku/.gemini/antigravity/brain/d93632b5-76c1-4614-bdb1-ab49c2c1da03/.system_generated/steps"
)
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "stitch_exports"
FE_STITCH = REPO_ROOT / "frontend" / "public" / "stitch"

LOGO_IMG = '<img src="/verve-logo.svg" alt="VERVE Logo" class="h-8 w-auto object-contain bg-slate-950 p-1 border border-slate-900 shrink-0" />'

SCREENS = [
    (276, "home.html", "/", "ea4b5be0ae9b4ab7931734c99b30a438", "VERVE Home"),
    (280, "login.html", "/login", "00859dbc257647dfa41a6c48eb2ccc8d", "Unified Login & MFA"),
    (289, "register.html", "/register", "84400f1f11ee47c9bc2ab42162cea0a9", "Multi-Type Registration"),
    (277, "student_dashboard.html", "/student/dashboard", "3af996afa5d44db78ad94f34262d8a6f", "Student Dashboard"),
    (278, "student_mock_drive.html", "/student/mock-drive", "079c5a28493741c2bc9bd8c544f91e2c", "3-Round Practice & Mock Drive"),
    (279, "tp_dashboard.html", "/tp/dashboard", "f078981f7b0e4f33bba2255eaff31491", "Placement Officer Dashboard"),
]


def inject_logo_and_sharp_theme(html: str) -> str:
    # Replace any external Stitch placeholder logo URL with /verve-logo.svg
    html = re.sub(r"https://lh3\.googleusercontent\.com/aida/[^\"'\s>]+", "/verve-logo.svg", html)
    # Also replace inline icon-only VERVE brand squares if /verve-logo.svg is not yet present in header/aside
    if "/verve-logo.svg" not in html:
        html = html.replace(
            '<span class="material-symbols-outlined text-[20px]">verified</span>',
            '<img src="/verve-logo.svg" alt="VERVE" class="h-7 w-auto object-contain" />',
            1,
        )
    return html


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    FE_STITCH.mkdir(parents=True, exist_ok=True)
    existing_manifest = json.loads((OUT_DIR / "manifest.json").read_text(encoding="utf-8")) if (OUT_DIR / "manifest.json").is_file() else {}
    by_route = {s["route"]: s for s in (existing_manifest.get("screens") or [])}

    for step, fname, route, sid, title in SCREENS:
        raw = json.loads((STEPS_DIR / str(step) / "output.txt").read_text(encoding="utf-8"))
        html = inject_logo_and_sharp_theme(raw["html"])
        (OUT_DIR / fname).write_text(html, encoding="utf-8")
        (FE_STITCH / fname).write_text(html, encoding="utf-8")
        by_route[route] = {
            "id": sid,
            "title": title,
            "route": route,
            "html_file": f"stitch_exports/{fname}",
            "bytes": len(html),
        }
        print(f"Synced {fname} ({len(html)} bytes)")

    manifest = {
        "projectId": "15807083756262855677",
        "designSystem": "assets/1250507050200218961",
        "screens": list(by_route.values()),
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (FE_STITCH / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
