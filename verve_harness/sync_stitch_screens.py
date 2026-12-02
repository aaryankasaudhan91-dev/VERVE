"""Sync all Stitch-generated Prism Ribbon HTML screens into stitch_exports/ and frontend/public/stitch/,
injecting /verve-logo.svg, dark-mode Prism Obsidian CSS, and parent navigation bridges."""

from __future__ import annotations

import json
import re
from pathlib import Path

STEPS_DIR = Path(
    r"C:/Users/Jitendra/.gemini/antigravity/brain/edb73b2f-ef3d-48fd-ae5f-6f5241265093/.system_generated/steps"
)
REPO_ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = REPO_ROOT / "stitch_exports"
FE_STITCH = REPO_ROOT / "frontend" / "public" / "stitch"

SCREENS = [
    (76, "home.html", "/", "f828f00c23c94e0a91aeced3f08a8f74", "VERVE Home Landing Page"),
    (95, "login.html", "/login", "74d6a4526eff40c7b47678ae830c47f1", "VERVE Unified Login & MFA"),
    (96, "register.html", "/register", "8ecc041ce5ee487f9c8630410d725f90", "VERVE Multi-Type Registration"),
    (97, "student_dashboard.html", "/student/dashboard", "e44406c974184a69a57ca2bc49c1610c", "VERVE Student Readiness Hub"),
    (98, "student_mock_drive.html", "/student/mock-drive", "fe47a47ad2a640f1b9744ad6a66b861f", "VERVE 3-Round Mock Drive & Coding Arena"),
    (99, "tp_dashboard.html", "/tp/dashboard", "a5f8dc05f9a84a058be2ccef659562ba", "VERVE Placement Officer Command Center"),
    (105, "recruiter_candidates.html", "/recruiter/candidates", "7bbb7cf6f81049d894166f1b640ac2bc", "VERVE Recruiter Talent Discovery"),
    (100, "evaluator_review.html", "/evaluator/review/1", "fd9536f10207451ca238eb05b2af4d0e", "VERVE Faculty Evaluator Workbench"),
    (101, "admin_dashboard.html", "/admin/dashboard", "d2c559eecf4e4a15b973458097a1710f", "VERVE Super Admin & Audit Ledger Console"),
]

LOGO_BADGE_HTML = (
    '<img src="/verve-logo.svg" alt="VERVE Logo" '
    'class="h-10 w-10 object-contain bg-white dark:bg-[#070B19] p-1 rounded-lg border border-cyan-500/40 shrink-0" />'
)

PRISM_DARK_STYLE = """<style id="verve-prism-override">
  html.dark body { background-color: #050814 !important; color: #f8fafc !important; }
  html.dark section.bg-white, html.dark div.bg-white, html.dark .bg-slate-50, html.dark .bg-ice {
    background-color: #0b1124 !important;
    color: #f8fafc !important;
  }
  html.dark .bg-slate-50\\/80, html.dark .bg-white\\/90, html.dark .bg-white\\/80 {
    background-color: rgba(11, 17, 36, 0.92) !important;
  }
  html.dark .text-slate-900, html.dark .text-slate-800, html.dark .text-obsidian { color: #f8fafc !important; }
  html.dark .text-slate-700, html.dark .text-slate-600 { color: #cbd5e1 !important; }
  html.dark .border-slate-200, html.dark .border-slate-200\\/80, html.dark .border-slate-300 {
    border-color: #26345a !important;
  }
  html.dark .bg-slate-100 { background-color: #121b38 !important; }
  html.dark .role-tab.bg-white { background-color: #121b38 !important; color: #e2e8f0 !important; }
</style>"""

HOME_NAV_BRIDGE = """<script id="verve-home-bridge">
(function () {
  var routesByHref = {
    '#college-register': { route: '/register', registerType: 'college' },
    '#student-portal': { route: '/register', registerType: 'student' },
    '#dpdp-audit': { route: '/privacy' },
    '#privacy': { route: '/privacy' },
    '#terms': { route: '/terms' },
    '#security': { route: '/security' },
    '#dpdp': { route: '/privacy' }
  };
  document.querySelectorAll('a').forEach(function (link) {
    var href = link.getAttribute('href') || '';
    var text = (link.textContent || '').trim().toLowerCase();
    var payload = routesByHref[href];
    if (!payload) {
      if (text.indexOf('engineering colleges') !== -1) payload = { route: '/register', registerType: 'college' };
      else if (text.indexOf('placement officers') !== -1) payload = { route: '/login', role: 'TP_OFFICER' };
      else if (text.indexOf('students & graduates') !== -1) payload = { route: '/login', role: 'STUDENT' };
      else if (text.indexOf('enterprise recruiters') !== -1) payload = { route: '/login', role: 'RECRUITER' };
      else if (text.indexOf('scoring') !== -1 || text.indexOf('rubric') !== -1 || text.indexOf('telemetry') !== -1 || text.indexOf('portal') !== -1) {
        payload = { route: '/login' };
      }
    }
    if (payload) {
      link.addEventListener('click', function (e) {
        e.preventDefault();
        if (window.parent && window.parent !== window) {
          window.parent.postMessage(Object.assign({ type: 'verve-navigate' }, payload), window.location.origin);
        }
      });
    }
  });
})();
</script>"""


def inject_logo_and_prism_theme(html: str, is_home: bool) -> str:
    html = re.sub(r"https://lh3\.googleusercontent\.com/aida/[^\"'\s>]+", "/verve-logo.svg", html)
    html = re.sub(r'<img([^>]*?)src="/verve-logo\.svg"([^>]*?)/>', LOGO_BADGE_HTML, html)
    if "/verve-logo.svg" not in html:
        html = html.replace("<body", '<body data-verve-logo="/verve-logo.svg"', 1)
    if "verve-prism-override" not in html:
        html = html.replace("</head>", PRISM_DARK_STYLE + "\n</head>", 1)
    if is_home and "verve-home-bridge" not in html:
        html = html.replace("</body>", HOME_NAV_BRIDGE + "\n</body>", 1)
    return html


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    FE_STITCH.mkdir(parents=True, exist_ok=True)
    screens_manifest = []

    for step, fname, route, sid, title in SCREENS:
        raw = json.loads((STEPS_DIR / str(step) / "output.txt").read_text(encoding="utf-8"))
        html = inject_logo_and_prism_theme(raw["html"], is_home=(fname == "home.html"))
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
        "projectId": "11129533776042906079",
        "designSystem": "assets/2202188952969076706",
        "logo": "/verve-logo.svg",
        "screens": screens_manifest,
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    (FE_STITCH / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
