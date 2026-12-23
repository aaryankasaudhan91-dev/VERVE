"""Automated tests for VERVE deterministic engines, MFA/auth, and cross-tenant isolation."""

from __future__ import annotations

import base64
import json
import os
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app import config, db, engines, practice  # noqa: E402
from app import main as main_module  # noqa: E402
from app.main import app  # noqa: E402
from app.practice_content import APTITUDE, CONCEPTS  # noqa: E402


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
            # Verify seeded synthetic students & skills exist
            assert conn.execute("SELECT COUNT(*) FROM skill_verifications").fetchone()[0] >= 12
            assert conn.execute("SELECT COUNT(*) FROM placement_drives").fetchone()[0] >= 2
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
            assert dash_a["student"]["full_name"] == "Aarav Sharma"
            assert len(dash_a["skills"]) == 3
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
            assert st_res.json()["status"] == "PENDING_VERIFICATION"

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
            assert r_res.json()["status"] == "PENDING_VERIFICATION"

            # 6. Forgot password endpoint
            fp = client.post("/api/auth/forgot-password", json={"email": "kiran@minimaltech.ac.in"})
            assert fp.status_code == 200
            assert fp.json()["status"] == "CONTACT_COLLEGE"


def test_security_privacy_compliance_controls():
    import base64
    from app import main as main_mod

    with tempfile.TemporaryDirectory(dir=BACKEND_DIR) as tmp_dir:
        tmp_path = Path(tmp_dir)
        _setup_temp_db(tmp_path)
        orig_storage = main_mod.STORAGE_ROOT
        main_mod.STORAGE_ROOT = tmp_path / "storage"
        dev_pass = os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")

        try:
            with TestClient(app) as client:
                # 0. Security headers & query-param tenant tampering rejection
                health_res = client.get("/api/health")
                assert health_res.headers.get("X-Content-Type-Options") == "nosniff"
                assert health_res.headers.get("X-Frame-Options") == "DENY"

                # Log in Student A (NIT Demo)
                s_a = client.post("/api/auth/login", json={"email": "aarav.sharma@nitdemo.ac.in", "password": dev_pass}).json()
                tok_a = s_a["access_token"]

                tamper_q = client.get(
                    "/api/student/dashboard?college_id=college-apex-tech",
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                assert tamper_q.status_code == 403

                # 1. Peer isolation: Register Student B in same college, verify A cannot read B's skill/attempt
                reg_b = client.post(
                    "/api/auth/register-student",
                    json={
                        "full_name": "Peer Student B",
                        "email": "peerb@nitdemo.ac.in",
                        "college_id": "college-nit-demo",
                        "roll_number": "22CS099",
                        "branch": "CSE",
                        "batch_year": 2026,
                        "cgpa": 8.1,
                        "onboarding_mode": "DOMAIN",
                        "password": "PeerPass#2026",
                        "dpdp_consent": True,
                    },
                )
                assert reg_b.status_code == 200
                tok_b = client.post("/api/auth/login", json={"email": "peerb@nitdemo.ac.in", "password": "PeerPass#2026"}).json()["access_token"]

                sk_a = client.post(
                    "/api/student/skills",
                    json={"skill": "Python", "level": 4.0, "evidence_tier": "LAB_SUBMISSION", "evidence_summary": "Unit-tested lab code", "evidence_url": "https://github.com/aarav-dev/lab"},
                    headers={"Authorization": f"Bearer {tok_a}"},
                ).json()
                assert client.get(f"/api/student/skills/{sk_a['id']}", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 200
                assert client.get(f"/api/student/skills/{sk_a['id']}", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404

                # 2. Sandbox escape prevention: reject network/subprocess/eval code, allow safe code
                mock = client.post("/api/student/mock-drive/start", json={"role": "Backend Developer"}, headers={"Authorization": f"Bearer {tok_a}"}).json()
                for bad in ("import socket\nsocket.socket()", "import subprocess\nsubprocess.run(['ls'])", "().__class__", "import typing\ntyping.sys"):
                    run = client.post(f"/api/student/mock-drive/{mock['drive_id']}/run", json={"problem_id": mock["coding"][0]["id"], "code": bad}, headers={"Authorization": f"Bearer {tok_a}"})
                    assert run.status_code == 400 and "cannot be used here" in run.json()["detail"]
                assert client.post(f"/api/student/mock-drive/{mock['drive_id']}/submit", json={}, headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404
                ok_code = client.post(f"/api/student/mock-drive/{mock['drive_id']}/submit", json={}, headers={"Authorization": f"Bearer {tok_a}"})
                assert ok_code.status_code == 200
                att_id = ok_code.json()["attempt_id"]
                assert client.get(f"/api/student/attempts/{att_id}", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404

                # 3. Signed URL upload, expiry & tamper rejection, and executable rejection
                exe_up = client.post(
                    "/api/student/evidence/upload",
                    json={"filename": "bad.pdf", "content_type": "application/pdf", "content_b64": base64.b64encode(b"MZ_FAKE_EXE").decode()},
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                assert exe_up.status_code == 400

                pdf_bytes = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n"
                good_up = client.post(
                    "/api/student/evidence/upload",
                    json={"filename": "proof.pdf", "content_type": "application/pdf", "content_b64": base64.b64encode(pdf_bytes).decode()},
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                assert good_up.status_code == 200
                dl_url = good_up.json()["download_url"]
                assert client.get(dl_url, headers={"Authorization": f"Bearer {tok_a}"}).status_code == 200
                # Peer student cannot download Student A's file
                assert client.get(dl_url, headers={"Authorization": f"Bearer {tok_b}"}).status_code == 403
                # Tampered signature or expired URL rejected
                assert client.get(dl_url[:-4] + "0000", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 403
                assert client.get(
                    f"/api/files/download?file_id={good_up.json()['file_id']}&expires=1&sig={good_up.json()['sig']}",
                    headers={"Authorization": f"Bearer {tok_a}"},
                ).status_code == 403

                # 4. DPDP under-18 parental consent, consent history, export & erasure preserving audit/ledger
                minor_fail = client.post(
                    "/api/auth/register-student",
                    json={
                        "full_name": "Minor Student",
                        "email": "minor@nitdemo.ac.in",
                        "college_id": "college-nit-demo",
                        "roll_number": "26CS001",
                        "branch": "CSE",
                        "batch_year": 2029,
                        "cgpa": 8.0,
                        "onboarding_mode": "DOMAIN",
                        "password": "MinorPass#2026",
                        "dpdp_consent": True,
                        "is_minor": True,
                        "parental_consent": False,
                    },
                )
                assert minor_fail.status_code == 400

                client.post(
                    "/api/student/privacy/consent",
                    json={"github_consent": False, "leetcode_consent": True},
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                hist = client.get("/api/student/privacy/consent-history", headers={"Authorization": f"Bearer {tok_a}"}).json()
                assert len(hist["records"]) >= 2
                exp = client.get("/api/student/privacy/export", headers={"Authorization": f"Bearer {tok_a}"})
                assert exp.status_code == 200
                assert exp.json()["profile"]["email"] == "aarav.sharma@nitdemo.ac.in"

                # Erasure revokes Student A's session & deletes skills while preserving audit_logs + ledger_records
                erase = client.post("/api/student/privacy/erasure", json={"confirm": True}, headers={"Authorization": f"Bearer {tok_a}"})
                assert erase.status_code == 200
                assert client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 401

                # 5. Immediate revocation on college suspension & session logout
                assert client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 200
                sa_login = client.post("/api/auth/login", json={"email": "governance@verve.example", "password": dev_pass}).json()
                sa_tok = client.post(
                    "/api/auth/mfa/verify",
                    json={"challenge_token": sa_login["challenge_token"], "otp_code": "654321"},
                ).json()["access_token"]

                # Clean ledger verifies True
                assert client.get("/api/ledger/verify", headers={"Authorization": f"Bearer {sa_tok}"}).json()["valid"] is True

                # Suspend college -> Student B immediately blocked
                assert client.post("/api/admin/colleges/college-nit-demo/suspend", headers={"Authorization": f"Bearer {sa_tok}"}).status_code == 200
                assert client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 403
                # Reactivate & logout Super Admin session -> revoked session rejected
                assert client.post("/api/admin/colleges/college-nit-demo/activate", headers={"Authorization": f"Bearer {sa_tok}"}).status_code == 200
                assert client.post("/api/auth/logout", headers={"Authorization": f"Bearer {sa_tok}"}).status_code == 200
                assert client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {sa_tok}"}).status_code == 401

                # 6. Tamper detection on ledger_records
                sa_login2 = client.post("/api/auth/login", json={"email": "governance@verve.example", "password": dev_pass}).json()
                sa_tok2 = client.post(
                    "/api/auth/mfa/verify",
                    json={"challenge_token": sa_login2["challenge_token"], "otp_code": "111222"},
                ).json()["access_token"]
                with db.get_conn() as conn:
                    conn.execute("UPDATE ledger_records SET event_type = 'TAMPERED_EVENT' WHERE block_index = 1")
                tamper_chk = client.get("/api/ledger/verify", headers={"Authorization": f"Bearer {sa_tok2}"}).json()
                assert tamper_chk["valid"] is False

                # 7. Student MVP & Phase 2 endpoints: PDF resume, VC export, transfer, connector import
                tok_b2 = client.post("/api/auth/login", json={"email": "peerb@nitdemo.ac.in", "password": "PeerPass#2026"}).json()["access_token"]
                assert client.get("/api/student/resume/pdf", headers={"Authorization": f"Bearer {tok_b2}"}).headers.get("content-type") == "application/pdf"
                vc = client.get("/api/student/credentials/vc", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert "OpenBadgeCredential" in vc["type"]
                tr = client.post("/api/student/transfer", json={"target_college_id": "college-apex-tech", "consent": True}, headers={"Authorization": f"Bearer {tok_b2}"})
                assert tr.status_code == 200
                imp = client.post("/api/student/connectors/import", json={"github_handle": "peerb-dev", "leetcode_handle": "peerb_lc"}, headers={"Authorization": f"Bearer {tok_b2}"})
                assert imp.status_code == 200

                # 8. T&P Officer & College Admin MVP + Phase 2 endpoints
                tp_reg = client.post("/api/auth/login", json={"email": "rajesh.rao@nitdemo.ac.in", "password": dev_pass})
                assert tp_reg.status_code == 200
                tp_tok = client.post("/api/auth/mfa/verify", json={"challenge_token": tp_reg.json()["challenge_token"], "otp_code": "654321"}).json()["access_token"]
                csv_res = client.post("/api/tp/roster/import-csv", json={"csv_text": "name,email,branch,cgpa\nRiya Sharma,riya@nitdemo.ac.in,CSE,8.6"}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert csv_res.status_code == 200 and csv_res.json()["imported"] == 1
                inv_res = client.post("/api/tp/staff/invite", json={"email": "eval2@nitdemo.ac.in", "full_name": "Eval Two", "role": "EVALUATOR"}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert inv_res.status_code == 200
                gap_res = client.post("/api/tp/industry-gap/scan", json={"jd_text": "Looking for Docker and Kubernetes engineers"}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert gap_res.status_code == 200 and "Docker" in gap_res.json()["detected_skills"]
                blk_res = client.post("/api/tp/drives/bulk-invite", json={"invitations": [{"recruiter_email": "hr@acme.io", "company_name": "Acme", "proposed_slot": "2026-11-01"}]}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert blk_res.status_code == 200 and blk_res.json()["sent_count"] == 1
                assert client.get("/api/tp/calendar", headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.get("/api/tp/naac-export/csv", headers={"Authorization": f"Bearer {tp_tok}"}).headers.get("content-type", "").startswith("text/csv")
                assert client.post("/api/tp/integrations/skill-aliases", json={"alias_name": "Py3", "canonical_skill": "Python"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.get("/api/admin/university/aggregate", headers={"Authorization": f"Bearer {sa_tok2}"}).status_code == 200

                # 9. Recruiter & Company Admin MVP + Phase 2 endpoints
                rec_role = client.post("/api/recruiter/roles", json={"company_name": "Acme", "role_title": "SDE-1", "slot_date": "2026-11-15", "min_cgpa": 7.0, "required_skills": [{"skill": "Python", "min_level": 3.0, "weight": 1.0}]}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert rec_role.status_code == 200
                drv_id = rec_role.json()["id"]
                cands = client.get("/api/recruiter/candidates", headers={"Authorization": f"Bearer {tp_tok}"})
                assert cands.status_code == 200 and len(cands.json()["candidates"]) >= 1
                stu_id = cands.json()["candidates"][0]["student_id"]
                assert client.post("/api/recruiter/interviews", json={"drive_id": drv_id, "student_id": stu_id, "round_name": "Tech 1", "scheduled_at": "2026-11-20T10:00:00Z"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.post("/api/recruiter/offers", json={"drive_id": drv_id, "student_id": stu_id, "role_title": "SDE-1", "ctc_lpa": 14.5}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                rec_inv = client.post("/api/recruiter/team/invite", json={"email": "recruiter2@acme.io", "full_name": "Recruiter Two"}, headers={"Authorization": f"Bearer {tp_tok}"})
                assert rec_inv.status_code == 403 or rec_inv.status_code == 200

                # 10. Platform Super Admin MVP + Phase 2 endpoints
                assert client.get("/api/admin/system-health", headers={"Authorization": f"Bearer {sa_tok2}"}).status_code == 200
                assert client.post("/api/admin/colleges/college-nit-demo/validate", json={"decision": "APPROVE"}, headers={"Authorization": f"Bearer {sa_tok2}"}).status_code == 200
                assert client.post("/api/admin/taxonomy", json={"framework": "ESCO", "version": "v1.2", "skill": "Python", "code": "ESCO-PY-01"}, headers={"Authorization": f"Bearer {sa_tok2}"}).status_code == 200
                assert client.post("/api/admin/support-access", json={"college_id": "college-nit-demo", "reason": "Audit check", "ttl_minutes": 15}, headers={"Authorization": f"Bearer {sa_tok2}"}).status_code == 200

                # 11. Shared Features: Unified Profile, Settings, Workspace Switcher
                assert client.get("/api/user/profile", headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.patch("/api/user/settings", json={"text_only_mock_mode": True}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.post("/api/auth/switch-workspace", json={"college_id": "college-apex-tech"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 403

                # 12. Special Differentiators: Post-Drive Retro, Bilingual Coach, DPDP 2027 Readiness Pack
                assert client.post(f"/api/recruiter/drives/{drv_id}/retro", json={"rubric_tags": ["Weak SQL indexing", "Strong DSA"], "outcome": "DECLINED"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                retro_sum = client.get(f"/api/tp/drives/{drv_id}/retro-summary", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert retro_sum["total_feedback"] == 1 and retro_sum["badge"] == "Post-Drive Retro"
                coach = client.post("/api/student/coach", json={"topic": "index", "answer": "Index se rows jaldi milti hain"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert coach["covered"] == 1 and coach["points"][0]["covered"]
                assert client.post("/api/student/grievances", json={"category": "DATA_CORRECTION"}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                assert client.get("/api/tp/grievances", headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.get("/api/tp/dpdp-readiness-pack/pdf", headers={"Authorization": f"Bearer {tp_tok}"}).headers.get("content-type") == "application/pdf"

                # 13. EdTech Learning Courses & Capstone Proof Check
                crs_list = client.get("/api/courses", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(crs_list["courses"]) >= 4
                cid = crs_list["courses"][0]["id"]
                assert client.post(f"/api/courses/{cid}/enroll", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                detail = client.get(f"/api/courses/{cid}", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                lid = detail["lessons"][0]["id"]
                quiz = detail["lessons"][0]["quiz"]
                assert quiz and all(set(q) == {"q", "options"} for q in quiz) and "quiz_json" not in detail["lessons"][0]
                with db.get_conn() as conn:
                    key = [q["answer"] for q in json.loads(conn.execute("SELECT quiz_json FROM course_lessons WHERE id = ?", (lid,)).fetchone()[0])]

                def answer(a: list) -> Any:
                    return client.post(f"/api/courses/{cid}/lessons/{lid}/complete", json={"answers": a}, headers={"Authorization": f"Bearer {tok_b2}"})

                assert answer([]).status_code == 400 and answer([key[0], None, key[2]]).status_code == 400
                failed = answer([(k + 1) % 4 for k in key]).json()
                assert failed["quiz_score_pct"] == 0 and not failed["passed"] and failed["progress_pct"] == 0 and failed["reasons"] == []
                done = answer(key).json()
                assert done["passed"] and done["quiz_score_pct"] == 100 and done["progress_pct"] == 25
                cap = client.post(f"/api/courses/{cid}/capstone", json={"submission_text": "Built indexed PostgreSQL query tuning pipeline: https://github.com/peerb/sql-tuning"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert cap["status"] == "EVIDENCE_SUBMITTED"
                assert client.post("/api/tp/courses", json={"title": "Campus Docker Bootcamp", "target_skill": "Docker", "duration_hours": 3.0}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200

                # 14. Gemini Socratic Practice Endpoints
                pgen = client.post("/api/student/practice/generate", json={"language": "Python", "topic": "Backend logic"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(pgen["questions"]) == 3 and all("solution" not in q and "tests" not in q for q in pgen["questions"])
                peval = client.post("/api/student/practice/evaluate", json={"question_id": pgen["questions"][0]["id"], "code": pgen["questions"][0]["starter_code"]}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert not peval["is_correct"] and peval["hints"] and peval["solution"] == ""

                # 15. VERVE ExamGuard Anti-Cheating & Proctored Assessment System
                ex_list = client.get("/api/examguard/assessments", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(ex_list["assessments"]) >= 2
                ex_id = next(a["id"] for a in ex_list["assessments"] if a["mode"] == "PRACTICE")
                assert client.post(f"/api/examguard/assessments/{ex_id}/start", json={"consent_acknowledged": False}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 400
                st1 = client.post(f"/api/examguard/assessments/{ex_id}/start", json={"consent_acknowledged": True, "webcam_opted_in": False}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                att1 = st1["attempt_id"]
                assert client.post(f"/api/examguard/attempts/{att1}/save", json={"answers": {st1["questions"][0]["id"]: 0}, "marked_review": []}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                # Strike 1 & 2 -> warning; Strike 3 -> auto-terminate
                assert client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "TAB_HIDDEN"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["strike_count"] == 1
                assert client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "WINDOW_BLUR"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["strike_count"] == 2
                s3 = client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "FULLSCREEN_EXIT"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert s3["auto_submitted"] is True and s3["status"] == "AUTO_SUBMITTED_VIOLATION_LIMIT"
                # Voluntary Early Exit (End Test)
                st2 = client.post(f"/api/examguard/assessments/{ex_id}/start", json={"consent_acknowledged": True, "webcam_opted_in": False}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                vol = client.post(f"/api/examguard/attempts/{st2['attempt_id']}/submit", json={"answers": {}, "exit_type": "VOLUNTARY_EXIT"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert vol["status"] == "VOLUNTARY_EXIT"
                # TPO Integrity Reports & Review
                reps = client.get("/api/tp/examguard/reports", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert len(reps["reports"]) >= 2
                rep_id = reps["reports"][0]["id"]
                assert client.post(f"/api/tp/examguard/reports/{rep_id}/review", json={"review_status": "REVIEWED_FLAGGED", "reviewer_notes": "Confirmed 3 strikes"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200

                # 16. Student Profile Portfolio + Marksheet + Recruiter Job Application Visibility
                prof_up = client.put(
                    "/api/student/profile",
                    json={
                        "contact_email": "peerb.work@nitdemo.ac.in",
                        "github_handle": "peerb-github",
                        "linkedin_url": "https://linkedin.com/in/peerb",
                        "projects": [{"title": "VERVE Ledger", "tech_stack": "FastAPI, React", "repo_url": "https://github.com/peerb/verve", "description": "Audit chain"}],
                        "marksheet_summary": "Sem 1-6 SGPA 8.4",
                        "marksheet_filename": "sem6_marksheet.pdf",
                    },
                    headers={"Authorization": f"Bearer {tok_b2}"},
                )
                assert prof_up.status_code == 200
                app_res = client.post(f"/api/student/drives/{drv_id}/apply", headers={"Authorization": f"Bearer {tok_b2}"})
                # The role needs verified Python, which this student has not proven
                assert app_res.status_code == 403
                rec_view = client.get("/api/recruiter/candidates?verified_only=false", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                peer_card = [c for c in rec_view["candidates"] if c["email"] == "peerb.work@nitdemo.ac.in"]
                assert len(peer_card) == 1 and peer_card[0]["linkedin_url"] == "https://linkedin.com/in/peerb" and len(peer_card[0]["projects"]) == 1

                # 17. Recruiter Profile (Email, Company Name, Designation, LinkedIn)
                assert client.put("/api/recruiter/profile", json={"email": "hr@acme.io", "company_name": "Acme Cloud", "designation": "VP Talent", "linkedin_url": "https://linkedin.com/in/vp-acme"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                rprof = client.get("/api/recruiter/profile", headers={"Authorization": f"Bearer {tp_tok}"}).json()["profile"]
                assert rprof["company_name"] == "Acme Cloud" and rprof["designation"] == "VP Talent" and rprof["linkedin_url"] == "https://linkedin.com/in/vp-acme"

                # 18. T&P Approval Gate: Recruiter-created role stays PENDING_TP_APPROVAL until T&P Officer approves
                rec_login = client.post("/api/auth/login", json={"email": "hiring@acmecloud.example", "password": dev_pass}).json()
                rec_tok = rec_login["access_token"]
                pend_role = client.post("/api/recruiter/roles", json={"company_name": "PendingCorp", "role_title": "AI Intern", "slot_date": "2026-12-20", "min_cgpa": 6.5, "required_skills": []}, headers={"Authorization": f"Bearer {rec_tok}"}).json()
                assert pend_role["status"] == "PENDING_TP_APPROVAL"
                assert client.post(f"/api/student/drives/{pend_role['id']}/apply", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 404
                assert client.post(f"/api/tp/drives/{pend_role['id']}/approve", json={"decision": "APPROVE"}, headers={"Authorization": f"Bearer {tp_tok}"}).json()["status"] == "PUBLISHED"
                assert client.post(f"/api/student/drives/{pend_role['id']}/apply", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200

                # 19. Student Admission Year + T&P Branch/Year Drive Filter
                own_year = client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {tok_b2}"}).json()["student"]["admission_year"]
                # A student cannot change the year that decides which jobs they see
                assert client.put("/api/student/profile", json={"contact_email": "peerb.work@nitdemo.ac.in", "admission_year": 2019, "projects": []}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["admission_year"] == own_year
                with db.get_conn() as conn:
                    conn.execute("UPDATE student_profiles SET admission_year = 2023 WHERE contact_email = 'peerb.work@nitdemo.ac.in'")
                yr_role = client.post("/api/recruiter/roles", json={"company_name": "YearCorp", "role_title": "SDE 2022 Only", "slot_date": "2026-12-22", "min_cgpa": 6.5, "required_skills": []}, headers={"Authorization": f"Bearer {rec_tok}"}).json()
                assert client.post(f"/api/tp/drives/{yr_role['id']}/approve", json={"decision": "APPROVE", "allowed_branches": ["CSE"], "allowed_admission_years": [2022]}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.post(f"/api/student/drives/{yr_role['id']}/apply", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 403
                assert client.post(f"/api/tp/drives/{yr_role['id']}/approve", json={"decision": "APPROVE", "allowed_branches": ["CSE"], "allowed_admission_years": [2022, 2023]}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.post(f"/api/student/drives/{yr_role['id']}/apply", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                assert len(client.get("/api/recruiter/candidates?verified_only=false&admission_year=2023&branch=CSE", headers={"Authorization": f"Bearer {rec_tok}"}).json()["candidates"]) >= 1

                # 20. College Admin Dedicated Portal (Monitor Students, Validate Student/Faculty/T&P, Control T&P Courses)
                ca_login = client.post("/api/auth/login", json={"email": "admin@nitdemo.ac.in", "password": dev_pass}).json()
                ca_tok = client.post("/api/auth/mfa/verify", json={"challenge_token": ca_login["challenge_token"], "otp_code": "654321"}).json()["access_token"]
                ov = client.get("/api/college-admin/overview", headers={"Authorization": f"Bearer {ca_tok}"}).json()
                assert len(ov["students_progress"]) >= 8 and len(ov["members"]) >= 3
                tp_crs = client.post("/api/tp/courses", json={"title": "Admin Controlled Course", "target_skill": "SQL", "format_type": "Course", "lessons": [{"title": "Joins", "video_url": "https://youtu.be/HXV3zeQKqGY?t=5"}]}, headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert tp_crs["approval_status"] == "PENDING_ADMIN_APPROVAL"
                assert client.post(f"/api/college-admin/courses/{tp_crs['id']}/control", json={"action": "APPROVE"}, headers={"Authorization": f"Bearer {ca_tok}"}).json()["approval_status"] == "APPROVED"
                assert client.post(f"/api/college-admin/courses/{tp_crs['id']}/control", json={"action": "DELETE"}, headers={"Authorization": f"Bearer {ca_tok}"}).json()["status"] == "DELETED"
        finally:
            main_mod.STORAGE_ROOT = orig_storage


def _auth(client, email, password=None):
    password = password or os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")
    res = client.post("/api/auth/login", json={"email": email, "password": password}).json()
    if res.get("mfa_required"):
        res = client.post("/api/auth/mfa/verify", json={"challenge_token": res["challenge_token"], "otp_code": "123456"}).json()
    return {"Authorization": f"Bearer {res['access_token']}"}


@contextmanager
def _client(monkeypatch):
    with tempfile.TemporaryDirectory(dir=BACKEND_DIR) as tmp_dir:
        _setup_temp_db(Path(tmp_dir))
        monkeypatch.setattr(main_module, "STORAGE_ROOT", Path(tmp_dir) / "storage")
        with TestClient(app) as client:
            yield client


def _drive_for(client, stu, drive_id):
    return next(d for d in client.get("/api/student/dashboard", headers=stu).json()["drives"] if d["id"] == drive_id)


def test_skill_needs_evidence_before_verification(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "aarav.sharma@nitdemo.ac.in")
        other = _auth(client, "ananya.iyer@nitdemo.ac.in")
        faculty = _auth(client, "priya.nair@nitdemo.ac.in")
        claim = {"skill": "Docker", "level": 3.5, "evidence_tier": "LAB_SUBMISSION", "evidence_summary": "Compose stack"}
        verify = {"decision": "VERIFIED", "level": 4, "feedback": "Reviewed the work"}

        assert client.post("/api/student/skills", headers=stu, json=claim).status_code == 400
        assert client.post("/api/student/skills", headers=stu, json={**claim, "evidence_url": "javascript:alert(1)"}).status_code == 400
        assert client.post("/api/student/skills", headers=stu, json={**claim, "evidence_tier": "LIVE_CODING", "evidence_url": "https://github.com/a/b"}).status_code == 422

        up = client.post("/api/student/evidence/upload", headers=stu, json={"filename": "lab.txt", "content_type": "text/plain", "content_b64": base64.b64encode(b"docker lab").decode()}).json()
        # Another student cannot attach a file they do not own
        assert client.post("/api/student/skills", headers=other, json={**claim, "evidence_file_id": up["file_id"]}).status_code == 404
        with_file = client.post("/api/student/skills", headers=stu, json={**claim, "evidence_file_id": up["file_id"]}).json()
        item = next(q for q in client.get("/api/evaluator/queue", headers=faculty).json()["queue"] if q["id"] == with_file["id"])
        assert item["has_evidence"] is True
        assert client.get(item["evidence_download_url"], headers=faculty).content == b"docker lab"
        assert client.post(f"/api/evaluator/review/{with_file['id']}", headers=faculty, json=verify).status_code == 200

        # Records without proof (for example, declared-only claims) can never be verified
        bare = client.post("/api/student/skills", headers=stu, json={**claim, "skill": "Rust", "evidence_tier": "DECLARED"}).json()
        assert client.post(f"/api/evaluator/review/{bare['id']}", headers=faculty, json=verify).status_code == 409


def test_capstone_waits_for_faculty(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "kabir.verma@nitdemo.ac.in")
        faculty = _auth(client, "priya.nair@nitdemo.ac.in")
        url = "/api/courses/crs-docker-backend/capstone"
        client.post("/api/courses/crs-docker-backend/enroll", headers=stu)
        assert client.post(url, headers=stu, json={"submission_text": "asdf asdf asdf asdf asdf"}).status_code == 400
        cap = client.post(url, headers=stu, json={"submission_text": "Multi-stage build (https://github.com/kabir/stack)."}).json()
        assert client.post(url, headers=stu, json={"submission_text": "again https://github.com/kabir/stack"}).status_code == 409

        def docker():
            return next(s for s in client.get("/api/student/dashboard", headers=stu).json()["skills"] if s["skill"] == "Docker")

        assert docker()["status"] == "EVIDENCE_SUBMITTED"
        assert docker()["evidence_url"] == "https://github.com/kabir/stack"
        client.post(f"/api/evaluator/review/{cap['skill_id']}", headers=faculty, json={"decision": "VERIFIED", "level": 4, "feedback": "Builds and runs"})
        assert docker()["status"] == "VERIFIED"


def test_demo_story_ineligible_to_shortlisted(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "aarav.sharma@nitdemo.ac.in")
        tp = _auth(client, "rajesh.rao@nitdemo.ac.in")
        faculty = _auth(client, "priya.nair@nitdemo.ac.in")
        rec = _auth(client, "hiring@acmecloud.example")
        role = client.post("/api/recruiter/roles", headers=rec, json={"company_name": "Acme", "role_title": "Platform Engineer", "slot_date": "2027-01-15", "min_cgpa": 7, "required_skills": [{"skill": "Docker", "min_level": 3.0, "weight": 1.0}]}).json()
        client.post(f"/api/tp/drives/{role['id']}/approve", headers=tp, json={"decision": "APPROVE"})

        before = _drive_for(client, stu, role["id"])
        assert before["eligibility"]["eligible"] is False
        blocked = client.post(f"/api/student/drives/{role['id']}/apply", headers=stu)
        assert blocked.status_code == 403 and "Docker requires verified proof" in blocked.json()["detail"]

        proof = {"skill": "Docker", "level": 3.5, "evidence_tier": "GITHUB_COMMITS", "evidence_summary": "Compose stack", "evidence_url": "https://github.com/aarav-dev/stack"}
        sk = client.post("/api/student/skills", headers=stu, json=proof).json()
        client.post(f"/api/evaluator/review/{sk['id']}", headers=faculty, json={"decision": "VERIFIED", "level": 4, "feedback": "Reviewed repo"})
        # A newer pending claim must not hide the verified record
        client.post("/api/student/skills", headers=stu, json=proof)

        after = _drive_for(client, stu, role["id"])
        assert after["eligibility"]["eligible"] is True
        assert after["match"]["verified_match_pct"] > before["match"]["verified_match_pct"]
        assert client.post(f"/api/student/drives/{role['id']}/apply", headers=stu).json()["status"] == "APPLIED"
        moved = client.post(f"/api/recruiter/drives/{role['id']}/stage", headers=rec, json={"student_id": "stu-aarav", "stage": "SHORTLISTED"})
        assert moved.json()["stage"] == "SHORTLISTED"
        assert client.get("/api/ledger/verify", headers=tp).json()["valid"] is True


def test_appeal_lets_tp_grant_an_exception(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "ishaan.mehta@nitdemo.ac.in")
        tp = _auth(client, "rajesh.rao@nitdemo.ac.in")
        base = "/api/student/drives/drv-data-2026"
        assert client.post(f"{base}/apply", headers=stu).status_code == 403
        assert client.post(f"{base}/appeal", headers=stu, json={"reason": "Backlog cleared last week"}).status_code == 200
        assert client.post(f"{base}/appeal", headers=stu, json={"reason": "Backlog cleared last week"}).status_code == 409
        assert client.post(f"{base}/apply", headers=stu).status_code == 403
        hitl = client.get("/api/tp/dashboard", headers=tp).json()["hitl_queue"][0]
        client.post(f"/api/tp/hitl/{hitl['id']}/decide", headers=tp, json={"decision": "APPROVED"})
        assert _drive_for(client, stu, "drv-data-2026")["appeal_status"] == "APPROVED"
        assert client.post(f"{base}/apply", headers=stu).status_code == 200


def test_recruiter_needs_college_approval(monkeypatch):
    with _client(monkeypatch) as client:
        admin = _auth(client, "admin@nitdemo.ac.in")
        reg = {"company_name": "NewCo", "full_name": "Sam", "email": "sam@newco.example", "college_id": "college-nit-demo", "password": "LongEnough#1"}
        assert client.post("/api/auth/register-recruiter", json=reg).json()["status"] == "PENDING_VERIFICATION"
        login = client.post("/api/auth/login", json={"email": reg["email"], "password": reg["password"]})
        assert login.status_code == 403 and "awaiting approval" in login.json()["detail"]
        member = next(m for m in client.get("/api/college-admin/overview", headers=admin).json()["members"] if m["email"] == reg["email"])
        client.post(f"/api/college-admin/members/{member['membership_id']}/validate", headers=admin, json={"status": "ACTIVE"})
        rec = _auth(client, reg["email"], reg["password"])
        listed = client.get("/api/recruiter/candidates", headers=rec)
        assert listed.status_code == 200
        assert all(isinstance(pct, (int, float)) for c in listed.json()["candidates"] for pct in c["drive_matches"].values())
        invite = client.post("/api/recruiter/team/invite", headers=rec, json={"email": "pal@newco.example"})
        assert invite.json()["status"] == "PENDING_VERIFICATION"


def test_mock_reports_and_workspace_switch(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "aarav.sharma@nitdemo.ac.in")
        tp = _auth(client, "rajesh.rao@nitdemo.ac.in")
        mock = client.post("/api/student/mock-drive/start", headers=stu, json={"role": "Data Analyst"}).json()
        client.post(f"/api/student/mock-drive/{mock['drive_id']}/submit", headers=stu, json={})
        report = client.get("/api/tp/mock-drive/reports", headers=tp).json()["reports"][0]
        assert report["target_role"] == "Data Analyst" and report["round1_score"] == 0 and report["student_name"] == "Aarav Sharma"

        with db.get_conn() as conn:
            conn.execute("INSERT INTO memberships (id, user_id, college_id, role, status) VALUES ('mem-x1', 'user-student-aarav', 'college-ltce-demo', 'STUDENT', 'ACTIVE')")
            conn.execute("INSERT INTO memberships (id, user_id, college_id, role, status) VALUES ('mem-x2', 'user-student-aarav', 'college-apex-tech', 'TP_OFFICER', 'ACTIVE')")
        switched = client.post("/api/auth/switch-workspace", headers=stu, json={"college_id": "college-ltce-demo"}).json()
        assert client.get("/api/courses", headers={"Authorization": f"Bearer {switched['access_token']}"}).status_code == 200
        # Switching must not skip MFA for a privileged role
        assert client.post("/api/auth/switch-workspace", headers=stu, json={"college_id": "college-apex-tech"}).status_code == 403


def test_init_db_upgrades_existing_database():
    with tempfile.TemporaryDirectory(dir=BACKEND_DIR) as tmp_dir:
        _setup_temp_db(Path(tmp_dir))
        with db.get_conn() as conn:
            conn.execute("ALTER TABLE skill_verifications DROP COLUMN evidence_url")
            conn.execute("ALTER TABLE hitl_approvals DROP COLUMN appeal_id")
        db.init_db()
        with db.get_conn() as conn:
            assert conn.execute("SELECT evidence_url FROM skill_verifications LIMIT 1").fetchone()[0] == ""
            conn.execute("SELECT appeal_id FROM hitl_approvals").fetchall()


def test_agent_drafts_and_officer_decides(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "aarav.sharma@nitdemo.ac.in")
        tp = _auth(client, "rajesh.rao@nitdemo.ac.in")
        assert client.post("/api/tp/agent/run", headers=stu).status_code == 403
        client.post("/api/student/drives/drv-data-2026/apply", headers=stu)

        run = client.post("/api/tp/agent/run", headers=tp).json()
        assert run["created"] >= 3
        assert any("Vikram Joshi (does not meet the job rules)" in s for s in run["steps"])
        queue = client.get("/api/tp/dashboard", headers=tp).json()["hitl_queue"]
        by_cat = {h["category"]: h for h in queue if h["category"].startswith("AGENT_")}
        shortlist, interviews = by_cat["AGENT_SHORTLIST"], by_cat["AGENT_INTERVIEW"]
        assert [p["student_id"] for p in shortlist["people"]] == ["stu-aarav"]
        assert {p["student_id"] for p in interviews["people"]} == {"stu-rohan", "stu-sneha"}
        # Drafting changes nothing, and running again does not duplicate
        assert _drive_for(client, stu, "drv-data-2026")["application"]["status"] == "APPLIED"
        assert client.post("/api/tp/agent/run", headers=tp).json()["created"] == 0

        decide = lambda h, **b: client.post(f"/api/tp/hitl/{h['id']}/decide", headers=tp, json={"decision": "APPROVED", **b})
        assert decide(shortlist).json()["done"] == ["Aarav Sharma"]
        assert _drive_for(client, stu, "drv-data-2026")["application"]["status"] == "SHORTLISTED"
        assert decide(shortlist).status_code == 409
        # The officer can keep only some people
        assert decide(interviews, student_ids=[]).status_code == 400
        assert decide(interviews, student_ids=["stu-rohan"]).json()["done"] == ["Rohan Deshmukh"]
        assert decide(by_cat["AGENT_TRAINING"]).json()["done"]
        assert client.get("/api/ledger/verify", headers=tp).json()["valid"] is True


def test_gap_plan_uses_real_hours_and_prerequisites():
    drives = [{"role_title": "Backend", "requirements": [{"skill": "FastAPI", "min_level": 3, "weight": 0.6}, {"skill": "Python", "min_level": 3, "weight": 0.4}]}]
    courses = [{"id": "c1", "title": "APIs", "target_skill": "FastAPI", "duration_hours": 5}]
    items = engines.build_gap_resources({}, drives, courses)
    plan = engines.knapsack_gap_roadmap(items, 12)
    assert [p["skill"] for p in plan] == ["Python", "FastAPI"]
    assert plan[1]["hours"] == 5 and plan[1]["match_gain_pct"] > plan[0]["match_gain_pct"] > 0
    # FastAPI alone would fit in 5 hours, but Python has to come first
    assert engines.knapsack_gap_roadmap(items, 5) == []
    # The best total wins over the best rate
    pick = [{"id": "a", "hours": 1, "match_gain_pct": 5}, {"id": "b", "hours": 4, "match_gain_pct": 12}]
    assert [p["id"] for p in engines.knapsack_gap_roadmap(pick, 4)] == ["b"]


def test_question_bank_is_sound():
    for problem in practice.PROBLEMS:
        best = practice.check_code(problem, problem["solution"])
        assert best["passed"] == best["total"], problem["id"]
        assert practice.check_code(problem, problem["starter_code"])["passed"] == 0, problem["id"]
    for questions in APTITUDE.values():
        for q, options, answer, why in questions:
            assert len(set(options)) == 4 and 0 <= answer < 4 and why, q
    for cid, concept in CONCEPTS.items():
        # The suggested wording must itself count as a full answer
        said = practice.check_answer(cid, " ".join(say for _, _, say in concept["points"]))
        assert said["covered"] == said["total"], (cid, said["points"])
    # Typing out the sample rows by hand fails on the second set of data
    assert practice.check_code(practice.PROBLEM_BY_ID["sql-no-applications"], "SELECT 'Chitra'")["passed"] == 1


def test_mock_drive_grades_real_answers(monkeypatch):
    with _client(monkeypatch) as client:
        stu = _auth(client, "aarav.sharma@nitdemo.ac.in")
        assert client.post("/api/student/mock-drive/start", headers=stu, json={"role": "Astronaut"}).status_code == 400
        mock = client.post("/api/student/mock-drive/start", headers=stu, json={"role": "Software Engineer"}).json()
        assert len(mock["aptitude"]) == 15 and all(set(q) == {"id", "topic", "question", "options"} for q in mock["aptitude"])
        assert all("solution" not in p and "tests" not in p for p in mock["coding"]) and "points" not in mock["interview"][0]
        # Leaving the page does not lose the drive
        assert client.get("/api/student/mock-drive", headers=stu).json()["unfinished"]["drive_id"] == mock["drive_id"]

        url = f"/api/student/mock-drive/{mock['drive_id']}"
        by_id = practice.APTITUDE_BY_ID
        answers = {q["id"]: q["options"].index(by_id[q["id"]][2][by_id[q["id"]][3]]) for q in mock["aptitude"]}
        code = {p["id"]: practice.PROBLEM_BY_ID[p["id"]]["solution"] for p in mock["coding"]}
        run = client.post(f"{url}/run", headers=stu, json={"problem_id": mock["coding"][0]["id"], "code": code[mock["coding"][0]["id"]]}).json()
        assert run["passed"] == run["total"] and not any(t["hidden"] for t in run["tests"])
        spoken = {q["id"]: " ".join(say for _, _, say in CONCEPTS[q["id"]]["points"]) + " For example, in my project." for q in mock["interview"]}
        report = client.post(f"{url}/submit", headers=stu, json={"answers": answers, "code": code, "interview": spoken}).json()["report"]
        assert report["aptitude"]["score"] == 15 and report["coding"]["score"] == 20 and report["interview"]["score"] >= 18
        assert client.post(f"{url}/submit", headers=stu, json={}).status_code == 409
        done = client.get("/api/student/mock-drive", headers=stu).json()
        assert done["unfinished"] is None and done["attempts"][0]["total_pct"] == report["total_pct"]

        blank = client.post("/api/student/mock-drive/start", headers=stu, json={"role": "Data Analyst"}).json()
        empty = client.post(f"/api/student/mock-drive/{blank['drive_id']}/submit", headers=stu, json={"answers": {q["id"]: None for q in blank["aptitude"]}}).json()["report"]
        assert empty["total"] == 0 and all(r["chosen"] is None for r in empty["aptitude"]["review"])


def test_placement_test_counts_once(monkeypatch):
    with _client(monkeypatch) as client:
        stu, tp = _auth(client, "kabir.verma@nitdemo.ac.in"), _auth(client, "rajesh.rao@nitdemo.ac.in")
        make = lambda **b: client.post("/api/examguard/assessments", headers=tp, json={"title": "Docker screen", "mode": "SECURE", "target_skill": "Docker", "duration_minutes": 20, **b})
        good = {"prompt": "What is an image?", "options": ["A template", "A running copy"], "correct_index": 0}
        assert make().status_code == 400 and make(questions=[{**good, "options": ["x", "x"]}]).status_code == 400
        assert make(questions=[{k: v for k, v in good.items() if k != "correct_index"}]).status_code == 400
        assert client.get("/api/tp/question-bank", headers=stu).status_code == 403
        exam = make(questions=[good]).json()["id"]
        start = lambda: client.post(f"/api/examguard/assessments/{exam}/start", headers=stu, json={"consent_acknowledged": True})
        first = start().json()
        q = first["questions"][0]
        right = {q["id"]: q["options"].index("A template")}
        client.post(f"/api/examguard/attempts/{first['attempt_id']}/save", headers=stu, json={"answers": right, "marked_review": []})
        # Reloading the page continues the same attempt, with the options in the same order
        again = start().json()
        assert again["attempt_id"] == first["attempt_id"] and again["answers"] == right and again["questions"] == first["questions"]
        done = client.post(f"/api/examguard/attempts/{first['attempt_id']}/submit", headers=stu, json={"answers": right}).json()
        assert done["score_pct"] == 100 and done["skill_synced"]
        assert start().status_code == 409
        client.post(f"/api/tp/examguard/reports/{done['report_id']}/review", headers=tp, json={"review_status": "RETAKE_ALLOWED"})
        late = start().json()
        with db.get_conn() as conn:
            conn.execute("UPDATE exam_attempts SET started_at = '2026-01-01T00:00:00+00:00' WHERE id = ?", (late["attempt_id"],))
        q = late["questions"][0]
        assert client.post(f"/api/examguard/attempts/{late['attempt_id']}/submit", headers=stu, json={"answers": {q["id"]: 0}}).json()["score_pct"] == 0
        skills = client.get("/api/student/dashboard", headers=stu).json()["skills"]
        assert len([k for k in skills if k["skill"] == "Docker"]) == 1


def test_recruiter_sees_only_own_company(monkeypatch):
    with _client(monkeypatch) as client:
        rec, tp, stu = (_auth(client, e) for e in ("hiring@acmecloud.example", "rajesh.rao@nitdemo.ac.in", "ananya.iyer@nitdemo.ac.in"))
        assert {d["company_name"] for d in client.get("/api/recruiter/drives", headers=rec).json()["drives"]} == {"Acme Cloud Systems"}
        assert client.post("/api/recruiter/drives/drv-data-2026/stage", headers=rec, json={"student_id": "stu-ananya", "stage": "OFFERED"}).status_code == 404
        # Renaming the company in the profile must not open another company's jobs
        client.put("/api/recruiter/profile", headers=rec, json={"email": "a@b.example", "company_name": "FinPulse Analytics"})
        assert len(client.get("/api/recruiter/drives", headers=rec).json()["drives"]) == 1

        offer = {"drive_id": "drv-backend-2026", "student_id": "stu-ananya", "role_title": "Backend Developer", "ctc_lpa": 14}
        assert client.post("/api/recruiter/offers", headers=rec, json={**offer, "ctc_lpa": 0}).status_code == 400
        assert client.post("/api/recruiter/offers", headers=rec, json=offer).status_code == 200
        assert client.post("/api/recruiter/offers", headers=rec, json=offer).status_code == 409
        when = {"drive_id": "drv-backend-2026", "student_id": "stu-ananya", "scheduled_at": "2027-01-05T11:30"}
        assert client.post("/api/recruiter/interviews", headers=rec, json={**when, "scheduled_at": ""}).status_code == 400
        client.post("/api/recruiter/interviews", headers=rec, json=when)
        app_row = _drive_for(client, stu, "drv-backend-2026")["application"]
        assert app_row["offer"]["ctc_lpa"] == 14 and app_row["interview"]["scheduled_at"] == "2027-01-05T11:30"
        summary = client.get("/api/tp/naac-export", headers=tp).json()
        assert summary["placed_students"] == 1 and summary["median_ctc_lpa"] == 14


def test_faculty_feedback_and_erasure(monkeypatch):
    with _client(monkeypatch) as client:
        stu, faculty = _auth(client, "aarav.sharma@nitdemo.ac.in"), _auth(client, "priya.nair@nitdemo.ac.in")
        up = client.post("/api/student/evidence/upload", headers=stu, json={"filename": "lab.txt", "content_type": "text/plain", "content_b64": base64.b64encode(b"x").decode()}).json()
        sk = client.post("/api/student/skills", headers=stu, json={"skill": "Go", "level": 3, "evidence_tier": "LAB_SUBMISSION", "evidence_summary": "Lab", "evidence_file_id": up["file_id"]}).json()
        client.post(f"/api/evaluator/review/{sk['id']}", headers=faculty, json={"decision": "NEEDS_MORE_EVIDENCE", "level": 2, "feedback": "Add your test results"})
        seen = next(k for k in client.get("/api/student/dashboard", headers=stu).json()["skills"] if k["skill"] == "Go")
        assert seen["reviewer_feedback"] == "Add your test results"
        stored = [f for f in main_module.STORAGE_ROOT.rglob("*") if f.is_file()]
        assert stored
        client.put("/api/student/profile", headers=stu, json={"contact_email": "me@home.example", "projects": []})
        assert client.post("/api/student/privacy/erasure", headers=stu, json={"confirm": True}).status_code == 200
        assert not any(f.exists() for f in stored)
        with db.get_conn() as conn:
            assert conn.execute("SELECT contact_email FROM student_profiles WHERE id = 'stu-aarav'").fetchone()[0] == ""


def test_course_needs_real_lessons(monkeypatch):
    with _client(monkeypatch) as client:
        tp = _auth(client, "rajesh.rao@nitdemo.ac.in")
        make = lambda lessons: client.post("/api/tp/courses", headers=tp, json={"title": "SQL", "target_skill": "SQL", "format_type": "Course", "lessons": lessons})
        assert make([]).status_code == 400 and make([{"title": "Empty"}]).status_code == 400
        assert make([{"title": "Bad link", "video_url": "javascript:alert(1)"}]).status_code == 400
        made = make([{"title": "Watch", "video_url": "https://www.youtube.com/watch?t=3&v=HXV3zeQKqGY"}, {"title": "Read", "notes_md": "Notes"}]).json()
        lessons = client.get(f"/api/courses/{made['id']}", headers=tp).json()["lessons"]
        assert [l["video_url"] for l in lessons] == ["https://www.youtube.com/embed/HXV3zeQKqGY", "", ""]


def test_sign_up_rules(monkeypatch):
    with _client(monkeypatch) as client:
        college = {"name": "ABC", "aishe_code": "C-9", "official_email": "a@abc.example", "domain": "abc.example", "tp_name": "K", "tp_email": "k@abc.example", "password": "LongPass#1"}
        assert client.post("/api/auth/register-college", json=college).status_code == 200
        assert client.post("/api/auth/register-college", json=college).status_code == 409
        student = {"full_name": "S", "email": "s@gmail.example", "college_id": "college-nit-demo", "roll_number": "1", "password": "LongPass#1", "onboarding_mode": "INVITE", "invite_code": "ANYTHING"}
        assert client.post("/api/auth/register-student", json=student).json()["status"] == "PENDING_VERIFICATION"
