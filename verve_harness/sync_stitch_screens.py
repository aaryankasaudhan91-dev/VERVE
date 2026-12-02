"""Sync all Stitch-generated HTML screens into stitch_exports/ and frontend/public/stitch/,
injecting /verve-logo.svg cleanly in sharp dark-slate logo badges across every screen."""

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

SCREENS = [
    (276, "home.html", "/", "ea4b5be0ae9b4ab7931734c99b30a438", "VERVE Home"),
    (280, "login.html", "/login", "00859dbc257647dfa41a6c48eb2ccc8d", "Unified Login & MFA"),
    (289, "register.html", "/register", "84400f1f11ee47c9bc2ab42162cea0a9", "Multi-Type Registration"),
    (277, "student_dashboard.html", "/student/dashboard", "3af996afa5d44db78ad94f34262d8a6f", "Student Dashboard"),
    (278, "student_mock_drive.html", "/student/mock-drive", "079c5a28493741c2bc9bd8c544f91e2c", "3-Round Practice & Mock Drive"),
    (279, "tp_dashboard.html", "/tp/dashboard", "f078981f7b0e4f33bba2255eaff31491", "Placement Officer Dashboard"),
    (307, "recruiter_candidates.html", "/recruiter/candidates", "1ce86aa5d28a46fd874890bca75321e6", "Recruiter Discovery"),
    (308, "evaluator_review.html", "/evaluator/review/1", "ea57c99ce877463383834358a41a391d", "Evaluator Split-Screen Review"),
    (309, "admin_dashboard.html", "/admin/dashboard", "2647db6049014c37953d3a3312b5d66e", "Super Admin & Audit Ledger"),
]

LOGO_BADGE_HTML = (
    '<img src="/verve-logo.svg" alt="VERVE Logo" '
    'class="h-9 w-9 object-contain bg-slate-950 p-1 border-2 border-[#0F172A] shrink-0" />'
)


def inject_logo_and_sharp_theme(html: str) -> str:
    html = re.sub(r"https://lh3\.googleusercontent\.com/aida/[^\"'\s>]+", "/verve-logo.svg", html)
    # Give /verve-logo.svg images a sharp dark-slate badge for crisp contrast
    html = re.sub(
        r'<img([^>]*?)src="/verve-logo\.svg"([^>]*?)/>',
        LOGO_BADGE_HTML,
        html,
    )
    # Ensure screens with inline SVG/material brand icon also display /verve-logo.svg
    if "/verve-logo.svg" not in html:
        html = re.sub(
            r'<span class="material-symbols-outlined[^"]*">verified</span>',
            LOGO_BADGE_HTML,
            html,
            count=1,
        )
    if "/verve-logo.svg" not in html:
        html = html.replace("<body", f"<body data-verve-logo=\"/verve-logo.svg\"", 1)
    # Enforce sharp corners & clean dark-mode support
    sharp_style = (
        '<style id="verve-sharp-override">'
        '*, *::before, *::after { border-radius: 2px !important; }'
        'html.dark body { background-color: #070a12 !important; color: #f8fafc !important; }'
        '</style>'
    )
    if "verve-sharp-override" not in html:
        html = html.replace("</head>", sharp_style + "</head>", 1)
    return html


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    FE_STITCH.mkdir(parents=True, exist_ok=True)
    screens_manifest = []

    for step, fname, route, sid, title in SCREENS:
        raw = json.loads((STEPS_DIR / str(step) / "output.txt").read_text(encoding="utf-8"))
        html = inject_logo_and_sharp_theme(raw["html"])
        (OUT_DIR / fname).write_text(html, encoding="utf-8")
        (FE_STITCH / fname).write_text(html, encoding="utf-8")
        screens_manifest.append(
            {
                "id": sid,
                "title": title,
                "route": route,
                "html_file": f"stitch_exports/{fname}",
                "bytes": len(html),
            }
        )
        print(f"Synced {fname} ({len(html)} bytes)")

    manifest = {
        "projectId": "15807083756262855677",
        "designSystem": "assets/1250507050200218961",
        "logo": "/verve-logo.svg",
        "screens": screens_manifest,
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (FE_STITCH / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
