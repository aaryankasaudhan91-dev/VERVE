"""Automated tests for VERVE deterministic engines, MFA/auth, and cross-tenant isolation."""

from __future__ import annotations

import json
import os
import sys
import tempfile
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import config, db, engines  # noqa: E402
from app.main import app  # noqa: E402


def _setup_temp_db(tmp_path: Path):
    config.DATABASE_PATH = tmp_path / "test_verve.db"
    db.init_db(config.DATABASE_PATH)
    db.seed_synthetic_data(config.DATABASE_PATH)


def test_deterministic_eligibility_edge_cases():
    skills = {"Python": {"status": "VERIFIED", "level": 4.0, "tier": "LIVE_CODING"}}
    rules = {
        "version": "v1.2",
        "min_cgpa": 7.0,
        "max_backlogs": 0,
        "allowed_branches": ["CSE", "IT"],
        "required_verified_skills": {"Python": 3.0},
    }
    # Below CGPA boundary -> ineligible with plain-language message & appeal
    res_low = engines.evaluate_eligibility({"cgpa": 6.84, "backlogs": 0, "branch": "CSE"}, skills, rules)
    assert res_low["eligible"] is False
    assert res_low["can_appeal"] is True
    assert "requires 7.0 CGPA" in res_low["fail_reasons"][0]["message"]

    # Exact boundary -> eligible
    res_exact = engines.evaluate_eligibility({"cgpa": 7.0, "backlogs": 0, "branch": "CSE"}, skills, rules)
    assert res_exact["eligible"] is True
    assert res_exact["fail_reasons"] == []

    # Backlog policy failure
    res_backlog = engines.evaluate_eligibility({"cgpa": 8.0, "backlogs": 1, "branch": "CSE"}, skills, rules)
    assert res_backlog["eligible"] is False
    assert res_backlog["fail_reasons"][0]["code"] == "ACTIVE_BACKLOGS_EXCEEDED"


def test_two_part_match_and_decay_and_fairness():
    # Declared unverified skill contributes 0.0
    skills = {
        "Python": {"status": "VERIFIED", "level": 4.0, "tier": "LIVE_CODING"},
        "Docker": {"status": "DECLARED", "level": 4.0, "tier": "DECLARED"},
    }
    reqs = [
        {"skill": "Python", "required_level": 4.0, "weight": 2.0, "must_have_floor": 3.0},
        {"skill": "Docker", "required_level": 4.0, "weight": 2.0, "must_have_floor": 0.0},
    ]
    match = engines.compute_two_part_match(skills, reqs)
    assert match["verified_match_pct"] == 50.0
    assert match["evidence_completeness_pct"] == 50.0
    assert match["floors_passed"] is True

    # Half-life decay drops below 0.60 -> EXPIRED
    decayed = engines.compute_half_life_confidence(1.0, 0.002, 365)
    assert decayed["confidence"] < 0.60
    assert decayed["recommended_status"] == "EXPIRED"

    # Fairness check: large disparate impact triggers alert only when <0.80 and p<0.05
    fair = engines.compute_fairness_audit([
        {"group": "A", "total": 100, "selected": 80},
        {"group": "B", "total": 100, "selected": 30},
    ])
    assert fair["status"] == "ALERT"


def test_cross_tenant_isolation_and_mfa_and_ledger():
    with tempfile.TemporaryDirectory(dir=BACKEND_DIR) as tmp_dir:
        _setup_temp_db(Path(tmp_dir))
        dev_pass = os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")

        with db.get_conn() as conn:
            # Verify initial seed has zero mock data
            assert conn.execute("SELECT COUNT(*) FROM skill_verifications").fetchone()[0] == 0
            assert conn.execute("SELECT COUNT(*) FROM placement_drives").fetchone()[0] == 0
            assert conn.execute("SELECT COUNT(*) FROM hitl_approvals").fetchone()[0] == 0
            # Create one isolated drive inside College B solely for cross-tenant test
            conn.execute(
                "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    "drv-apex-only",
                    "college-apex-tech",
                    "Tenant B Drive",
                    "Data Engineer",
                    "2026-11-25",
                    json.dumps({"version": "v1.0", "min_cgpa": 0.0, "max_backlogs": 0, "allowed_branches": ["CSE"], "required_verified_skills": {}}),
                    json.dumps([]),
                    "PUBLISHED",
                ),
            )

        with TestClient(app) as client:
            # 1. Student in College A (NIT Demo) logs in
            r_a = client.post("/api/auth/login", json={"email": "aarav.sharma@nitdemo.ac.in", "password": dev_pass})
            assert r_a.status_code == 200
            tok_a = r_a.json()["access_token"]

            # 2. Student in College B (Apex) logs in
            r_b = client.post("/api/auth/login", json={"email": "meera.nair@apextech.edu.in", "password": dev_pass})
            assert r_b.status_code == 200
            tok_b = r_b.json()["access_token"]

            # Verify tenant data never crosses boundaries (even if client tries to pass spoofed header)
            dash_a = client.get(
                "/api/student/dashboard",
                headers={"Authorization": f"Bearer {tok_a}", "X-College-Id": "college-apex-tech"},
            ).json()
            assert dash_a["college_id"] == "college-nit-demo"
            assert dash_a["student"]["full_name"] == "Demo Student"
            assert dash_a["skills"] == []
            assert all(d["id"] != "drv-apex-only" for d in dash_a["drives"])

            dash_b = client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {tok_b}"}).json()
            assert dash_b["college_id"] == "college-apex-tech"
            assert dash_b["student"]["full_name"] == "Demo Tenant B Student"
            assert any(d["id"] == "drv-apex-only" for d in dash_b["drives"])

            # Student A cannot appeal a College B drive
            leak_attempt = client.post(
                "/api/student/drives/drv-apex-only/appeal",
                json={"reason": "Cross tenant attempt"},
                headers={"Authorization": f"Bearer {tok_a}"},
            )
            assert leak_attempt.status_code == 404

            # 3. Privileged role (T&P Officer) enforces MFA challenge before token issuance
            tp_login = client.post("/api/auth/login", json={"email": "rajesh.rao@nitdemo.ac.in", "password": dev_pass})
            assert tp_login.status_code == 200
            assert tp_login.json()["mfa_required"] is True
            mfa_res = client.post(
                "/api/auth/mfa/verify",
                json={"challenge_token": tp_login.json()["challenge_token"], "otp_code": "482910"},
            )
            assert mfa_res.status_code == 200
            tp_tok = mfa_res.json()["access_token"]
            assert client.get("/api/tp/dashboard", headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200

            # 4. Super Admin verifies SHA-256 hash-chained ledger integrity
            sa_login = client.post("/api/auth/login", json={"email": "governance@verve.example", "password": dev_pass}).json()
            sa_tok = client.post(
                "/api/auth/mfa/verify",
                json={"challenge_token": sa_login["challenge_token"], "otp_code": "112233"},
            ).json()["access_token"]
            admin_dash = client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {sa_tok}"}).json()
            assert admin_dash["ledger_verification"]["valid"] is True


def test_multi_type_registrations_and_login():
    with tempfile.TemporaryDirectory(dir=BACKEND_DIR) as tmp_dir:
        _setup_temp_db(Path(tmp_dir))
        with TestClient(app) as client:
            # 1. Public colleges list
            cols = client.get("/api/public/colleges").json()["colleges"]
            assert len(cols) >= 2

            # 2. College registration
            c_res = client.post(
                "/api/auth/register-college",
                json={
                    "name": "Minimal Tech College",
                    "aishe_code": "C-99881",
                    "official_email": "tnp@minimaltech.ac.in",
                    "domain": "minimaltech.ac.in",
                    "tp_name": "Dr. Anita Roy",
                    "tp_email": "anita@minimaltech.ac.in",
                    "password": "StrongPass#2026",
                },
            )
            assert c_res.status_code == 200
            new_college_id = c_res.json()["college_id"]
            assert c_res.json()["status"] == "ACTIVE"

            # 3. Student registration + immediate login
            s_res = client.post(
                "/api/auth/register-student",
                json={
                    "full_name": "Kiran Patel",
                    "email": "kiran@minimaltech.ac.in",
                    "college_id": new_college_id,
                    "roll_number": "26CS011",
                    "branch": "CSE",
                    "batch_year": 2026,
                    "cgpa": 8.5,
                    "onboarding_mode": "DOMAIN",
                    "invite_code": "",
                    "password": "StudentPass#2026",
                    "dpdp_consent": True,
                },
            )
            assert s_res.status_code == 200
            assert s_res.json()["status"] == "ACTIVE"
            s_login = client.post("/api/auth/login", json={"email": "kiran@minimaltech.ac.in", "password": "StudentPass#2026"})
            assert s_login.status_code == 200
            assert s_login.json()["user"]["college_id"] == new_college_id

            # 4. Staff (Evaluator) registration
            st_res = client.post(
                "/api/auth/register-staff",
                json={
                    "full_name": "Prof. Rohan Sen",
                    "email": "rohan@minimaltech.ac.in",
                    "college_id": new_college_id,
                    "role": "EVALUATOR",
                    "department": "CSE",
                    "invite_code": "STAFF-99",
                    "password": "StaffPass#2026",
                },
            )
            assert st_res.status_code == 200
            assert st_res.json()["status"] == "ACTIVE"

            # 5. Recruiter registration
            r_res = client.post(
                "/api/auth/register-recruiter",
                json={
                    "company_name": "SharpCloud Inc",
                    "full_name": "Riya Verma",
                    "email": "riya@sharpcloud.example",
                    "college_id": new_college_id,
                    "website": "https://sharpcloud.example",
                    "password": "RecruitPass#2026",
                },
            )
            assert r_res.status_code == 200
            assert r_res.json()["status"] == "ACTIVE"

            # 6. Forgot password endpoint
            fp = client.post("/api/auth/forgot-password", json={"email": "kiran@minimaltech.ac.in"})
            assert fp.status_code == 200
            assert fp.json()["status"] == "SENT"
