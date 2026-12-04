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
                    json={"skill": "Python", "level": 4.0, "evidence_tier": "LIVE_CODING", "evidence_summary": "Unit-tested lab code"},
                    headers={"Authorization": f"Bearer {tok_a}"},
                ).json()
                assert client.get(f"/api/student/skills/{sk_a['id']}", headers={"Authorization": f"Bearer {tok_a}"}).status_code == 200
                assert client.get(f"/api/student/skills/{sk_a['id']}", headers={"Authorization": f"Bearer {tok_b}"}).status_code == 404

                # 2. Sandbox escape prevention: reject network/subprocess/eval code, allow safe code
                bad_net = client.post(
                    "/api/student/mock-drive/submit",
                    json={"code": "import socket\nsocket.socket()", "language": "python"},
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                assert bad_net.status_code == 400
                bad_proc = client.post(
                    "/api/student/mock-drive/submit",
                    json={"code": "import subprocess\nsubprocess.run(['ls'])", "language": "python"},
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
                assert bad_proc.status_code == 400
                ok_code = client.post(
                    "/api/student/mock-drive/submit",
                    json={
                        "code": "import threading\nclass TokenBucket:\n    def __init__(self, cap, rate):\n        self.lock = threading.Lock()\n    def allow_request(self):\n        with self.lock:\n            return True\n",
                        "language": "python",
                    },
                    headers={"Authorization": f"Bearer {tok_a}"},
                )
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

                # 7. Student MVP & Phase 2 endpoints: PDF resume, 30-Q mock drive, VC export, transfer, connector import
                tok_b2 = client.post("/api/auth/login", json={"email": "peerb@nitdemo.ac.in", "password": "PeerPass#2026"}).json()["access_token"]
                assert client.get("/api/student/resume/pdf", headers={"Authorization": f"Bearer {tok_b2}"}).headers.get("content-type") == "application/pdf"
                qs = client.get("/api/student/mock-drive/questions?role=Backend+Engineer", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(qs["round1_aptitude"]) == 30
                assert len(qs["round2_coding"]) == 2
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
                coach = client.post("/api/student/mock-drive/bilingual-coach", json={"practice_language": "Hinglish", "explanation": "Index fast hota hai"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert coach["track_a_technical_logic_score"] > 0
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
                assert client.post(f"/api/courses/{cid}/lessons/{lid}/complete", json={"answers": [0, 1, 0]}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                cap = client.post(f"/api/courses/{cid}/capstone", json={"submission_text": "Built indexed PostgreSQL query tuning pipeline with EXPLAIN ANALYZE."}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert cap["passed"] is True and cap["skill_graph_updated"] is True
                assert client.post("/api/tp/courses", json={"title": "Campus Docker Bootcamp", "target_skill": "Docker", "duration_hours": 3.0}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200

                # 14. Gemini Socratic Practice Endpoints
                pgen = client.post("/api/student/practice/generate", json={"language": "Python", "topic": "DSA", "count": 2}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(pgen["questions"]) == 2
                peval = client.post("/api/student/practice/evaluate", json={"language": "Python", "question_prompt": "Solve array", "code": "def solve(nums):\n    pass\n", "error_text": "IndexError"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert "what_went_wrong" in peval and len(peval["guiding_questions"]) >= 1

                # 15. VERVE ExamGuard Anti-Cheating & Proctored Assessment System
                ex_list = client.get("/api/examguard/assessments", headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert len(ex_list["assessments"]) >= 2
                practice_ex = next(a for a in ex_list["assessments"] if a["mode"] == "PRACTICE")
                secure_ex = next(a for a in ex_list["assessments"] if a["mode"] == "SECURE")

                # 15a. Consent required before starting
                assert client.post(f"/api/examguard/assessments/{secure_ex['id']}/start", json={"consent_acknowledged": False}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 400

                # 15b. Practice Mode: optional timer, non-punitive warnings (no auto-termination), immediate explanations, no skill sync
                p_start = client.post(
                    f"/api/examguard/assessments/{practice_ex['id']}/start",
                    json={"consent_acknowledged": True, "webcam_opted_in": False, "timer_enabled": False},
                    headers={"Authorization": f"Bearer {tok_b2}"},
                ).json()
                assert p_start["timer_enabled"] is False
                p_att = p_start["attempt_id"]
                for _ in range(3):
                    pev = client.post(f"/api/examguard/attempts/{p_att}/event", json={"event_type": "TAB_HIDDEN"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                    assert pev["auto_submitted"] is False and pev["non_punitive"] is True
                p_sub = client.post(
                    f"/api/examguard/attempts/{p_att}/submit",
                    json={"answers": {p_start["questions"][0]["id"]: 0}, "exit_type": "COMPLETED", "score_pct": 100.0},
                    headers={"Authorization": f"Bearer {tok_b2}"},
                ).json()
                assert p_sub["status"] == "COMPLETED" and p_sub["skill_synced"] is False and len(p_sub["explanations"]) == len(p_start["questions"])

                # 15c. Secure Mode: 3-strike auto-submission & manual review triage
                st1 = client.post(
                    f"/api/examguard/assessments/{secure_ex['id']}/start",
                    json={"consent_acknowledged": True, "webcam_opted_in": False, "accessible_alternative_used": True, "accessible_alternative_reason": "No camera"},
                    headers={"Authorization": f"Bearer {tok_b2}"},
                ).json()
                att1 = st1["attempt_id"]
                assert st1["accessible_alternative_used"] is True
                assert client.post(f"/api/examguard/attempts/{att1}/save", json={"answers": {st1["questions"][0]["id"]: 0}, "marked_review": []}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 200
                assert client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "TAB_HIDDEN"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["strike_count"] == 1
                assert client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "WINDOW_BLUR"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["strike_count"] == 2
                s3 = client.post(f"/api/examguard/attempts/{att1}/event", json={"event_type": "FULLSCREEN_EXIT"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert s3["auto_submitted"] is True and s3["status"] == "AUTO_SUBMITTED_VIOLATION_LIMIT"
                assert s3["risk_level"] == "MANUAL_REVIEW_REQUIRED" and s3["event_frequency"]["TAB_HIDDEN"] == 1

                # 15d. Voluntary Early Exit (End Test) does not sync skill
                st2 = client.post(f"/api/examguard/assessments/{secure_ex['id']}/start", json={"consent_acknowledged": True, "webcam_opted_in": False}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                vol = client.post(f"/api/examguard/attempts/{st2['attempt_id']}/submit", json={"answers": {}, "exit_type": "VOLUNTARY_EXIT"}, headers={"Authorization": f"Bearer {tok_b2}"}).json()
                assert vol["status"] == "VOLUNTARY_EXIT" and vol["skill_synced"] is False

                # 15e. Student RBAC & Anti-Tampering: student cannot create assessments, read TPO reports, or review reports
                assert client.post("/api/examguard/assessments", json={"title": "Hacked", "mode": "SECURE"}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 403
                assert client.get("/api/tp/examguard/reports", headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 403

                # 15f. TPO Question Bank, Custom Assessment Creation, Monitoring Toggle, Attempts & Report Review
                qbank = client.get("/api/examguard/question-bank?skill=SQL", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert len(qbank["questions"]) >= 2
                custom_ass = client.post(
                    "/api/examguard/assessments",
                    json={
                        "title": "SQL Placement Check",
                        "mode": "SECURE",
                        "target_skill": "SQL",
                        "duration_minutes": 15,
                        "difficulty": "Medium",
                        "monitoring_enabled": True,
                        "question_ids": [qbank["questions"][0]["id"]],
                        "questions": [{"prompt": "1+1=?", "options": ["2", "3"], "correct_index": 0, "explanation": "Basic math", "difficulty": "Easy"}],
                    },
                    headers={"Authorization": f"Bearer {tp_tok}"},
                ).json()
                assert custom_ass["question_count"] == 2
                assert client.patch(f"/api/examguard/assessments/{custom_ass['id']}", json={"monitoring_enabled": False}, headers={"Authorization": f"Bearer {tp_tok}"}).json()["monitoring_enabled"] is False
                assert client.patch(f"/api/examguard/assessments/{custom_ass['id']}", json={"monitoring_enabled": True}, headers={"Authorization": f"Bearer {tp_tok}"}).json()["monitoring_enabled"] is True

                tp_atts = client.get("/api/tp/examguard/attempts", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert len(tp_atts["attempts"]) >= 3
                reps = client.get("/api/tp/examguard/reports", headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert len(reps["reports"]) >= 3
                rep_id = reps["reports"][0]["id"]
                assert client.post(f"/api/tp/examguard/reports/{rep_id}/review", json={"review_status": "REVIEWED_FLAGGED", "reviewer_notes": "Confirmed 3 warnings"}, headers={"Authorization": f"Bearer {tp_tok}"}).status_code == 200
                assert client.post(f"/api/tp/examguard/reports/{rep_id}/review", json={"review_status": "REVIEWED_FLAGGED"}, headers={"Authorization": f"Bearer {tok_b2}"}).status_code == 403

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
                assert app_res.status_code == 200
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
                assert client.put("/api/student/profile", json={"contact_email": "peerb.work@nitdemo.ac.in", "admission_year": 2023, "projects": []}, headers={"Authorization": f"Bearer {tok_b2}"}).json()["admission_year"] == 2023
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
                tp_crs = client.post("/api/tp/courses", json={"title": "Admin Controlled Course", "target_skill": "SQL", "format_type": "Course"}, headers={"Authorization": f"Bearer {tp_tok}"}).json()
                assert tp_crs["approval_status"] == "PENDING_ADMIN_APPROVAL"
                assert client.post(f"/api/college-admin/courses/{tp_crs['id']}/control", json={"action": "APPROVE"}, headers={"Authorization": f"Bearer {ca_tok}"}).json()["approval_status"] == "APPROVED"
                assert client.post(f"/api/college-admin/courses/{tp_crs['id']}/control", json={"action": "DELETE"}, headers={"Authorization": f"Bearer {ca_tok}"}).json()["status"] == "DELETED"
        finally:
            main_mod.STORAGE_ROOT = orig_storage


def test_examguard_risk_engine_skill_sync_and_governance():
    # 1. Deterministic Risk Rules
    clean = engines.evaluate_examguard_integrity([], "SECURE", "COMPLETED", True)
    assert clean["risk_level"] == "LOW_RISK" and clean["risk_score"] == 0

    one_tab = engines.evaluate_examguard_integrity([{"event_type": "TAB_HIDDEN"}], "SECURE", "COMPLETED", True)
    assert one_tab["risk_level"] == "LOW_RISK_WARNING" and one_tab["requires_manual_review"] is False

    rep_tabs = engines.evaluate_examguard_integrity(
        [{"event_type": "TAB_HIDDEN"}, {"event_type": "TAB_HIDDEN"}], "SECURE", "COMPLETED", True
    )
    assert rep_tabs["risk_level"] == "ELEVATED_RISK" and rep_tabs["event_frequency"]["TAB_HIDDEN"] == 2

    multi_face = engines.evaluate_examguard_integrity(
        [{"event_type": "MULTIPLE_FACES_DETECTED"}], "SECURE", "COMPLETED", True
    )
    assert multi_face["risk_level"] == "MANUAL_REVIEW_REQUIRED" and multi_face["requires_manual_review"] is True

    # 2. Full End-to-End Integration: Randomization, Deferred Skill Sync, Timeout, Retention, Admin Oversight
    from app import main as main_mod

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        config.DATABASE_PATH = tmp_path / "verve_examguard.db"
        orig_storage = main_mod.STORAGE_ROOT
        main_mod.STORAGE_ROOT = tmp_path / "storage"
        try:
            with TestClient(app) as client:
                dev_pass = os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")
                stu_tok = client.post("/api/auth/login", json={"email": "aarav.sharma@nitdemo.ac.in", "password": dev_pass}).json()["access_token"]
                tp_ch = client.post("/api/auth/login", json={"email": "rajesh.rao@nitdemo.ac.in", "password": dev_pass}).json()["challenge_token"]
                tp_tok = client.post("/api/auth/mfa/verify", json={"challenge_token": tp_ch, "otp_code": "654321"}).json()["access_token"]
                ca_ch = client.post("/api/auth/login", json={"email": "admin@nitdemo.ac.in", "password": dev_pass}).json()["challenge_token"]
                ca_tok = client.post("/api/auth/mfa/verify", json={"challenge_token": ca_ch, "otp_code": "654321"}).json()["access_token"]
                sa_ch = client.post("/api/auth/login", json={"email": "governance@verve.example", "password": dev_pass}).json()["challenge_token"]
                sa_tok = client.post("/api/auth/mfa/verify", json={"challenge_token": sa_ch, "otp_code": "654321"}).json()["access_token"]

                # Create a deterministic 1-question Secure Docker Assessment with unique option text
                created = client.post(
                    "/api/examguard/assessments",
                    json={
                        "title": "Docker Security Gate",
                        "mode": "SECURE",
                        "target_skill": "Docker",
                        "duration_minutes": 10,
                        "difficulty": "Hard",
                        "monitoring_enabled": True,
                        "fullscreen_required": True,
                        "questions": [
                            {
                                "prompt": "Best Docker practice for small images?",
                                "options": ["Multi-stage builds", "Root shell", "Plaintext secrets", "Single 5GB layer"],
                                "correct_index": 0,
                                "explanation": "Multi-stage builds minimize final image size.",
                                "difficulty": "Hard",
                            }
                        ],
                    },
                    headers={"Authorization": f"Bearer {tp_tok}"},
                ).json()
                aid = created["id"]

                # Start attempt & solve correctly while logging 2 TAB_HIDDEN events -> ELEVATED_RISK (holds skill sync)
                st = client.post(
                    f"/api/examguard/assessments/{aid}/start",
                    json={"consent_acknowledged": True, "webcam_opted_in": False},
                    headers={"Authorization": f"Bearer {stu_tok}"},
                ).json()
                q = st["questions"][0]
                correct_shuffled_idx = q["options"].index("Multi-stage builds")
                assert client.post(f"/api/examguard/attempts/{st['attempt_id']}/event", json={"event_type": "TAB_HIDDEN"}, headers={"Authorization": f"Bearer {stu_tok}"}).status_code == 200
                assert client.post(f"/api/examguard/attempts/{st['attempt_id']}/event", json={"event_type": "TAB_HIDDEN"}, headers={"Authorization": f"Bearer {stu_tok}"}).status_code == 200
                sub = client.post(
                    f"/api/examguard/attempts/{st['attempt_id']}/submit",
                    json={"answers": {q["id"]: correct_shuffled_idx}, "exit_type": "COMPLETED", "score_pct": 0.0, "risk_level": "LOW_RISK"},
                    headers={"Authorization": f"Bearer {stu_tok}"},
                ).json()
                assert sub["score_pct"] == 100.0
                assert sub["risk_level"] == "ELEVATED_RISK"
                assert sub["skill_synced"] is False and sub["skill_sync_pending_review"] is True

                # Human review clears report -> deferred skill sync completes!
                rev = client.post(
                    f"/api/tp/examguard/reports/{sub['report_id']}/review",
                    json={"review_status": "REVIEWED_CLEARED", "reviewer_notes": "Verified legitimate network popup"},
                    headers={"Authorization": f"Bearer {tp_tok}"},
                ).json()
                assert rev["skill_synced"] is True
                dash = client.get("/api/student/dashboard", headers={"Authorization": f"Bearer {stu_tok}"}).json()
                assert any(sk["skill"] == "Docker" and sk["evaluator_name"] == "VERVE ExamGuard" for sk in dash["skills"])

                # Student attempts history & cross-student isolation
                my_atts = client.get("/api/examguard/my-attempts", headers={"Authorization": f"Bearer {stu_tok}"}).json()
                assert len(my_atts["attempts"]) >= 1
                other_tok = client.post("/api/auth/login", json={"email": "ananya.iyer@nitdemo.ac.in", "password": dev_pass}).json()["access_token"]
                assert client.get(f"/api/examguard/attempts/{st['attempt_id']}", headers={"Authorization": f"Bearer {other_tok}"}).status_code == 404

                # Server-side time expiration enforcement
                st_exp = client.post(
                    f"/api/examguard/assessments/{aid}/start",
                    json={"consent_acknowledged": True, "webcam_opted_in": False},
                    headers={"Authorization": f"Bearer {stu_tok}"},
                ).json()
                with db.get_conn() as conn:
                    conn.execute("UPDATE exam_attempts SET expires_at = '2020-01-01T00:00:00+00:00' WHERE id = ?", (st_exp["attempt_id"],))
                late_save = client.post(
                    f"/api/examguard/attempts/{st_exp['attempt_id']}/save",
                    json={"answers": {}},
                    headers={"Authorization": f"Bearer {stu_tok}"},
                ).json()
                assert late_save["timed_out"] is True and late_save["status"] == "TIMED_OUT"

                # College Admin & Super Admin ExamGuard governance + retention purge
                ca_eg = client.get("/api/college-admin/examguard/overview", headers={"Authorization": f"Bearer {ca_tok}"}).json()
                assert ca_eg["metrics"]["total_attempts"] >= 2
                pol = client.post("/api/college-admin/examguard/retention", json={"retention_days": 30, "auto_purge_enabled": True}, headers={"Authorization": f"Bearer {ca_tok}"}).json()
                assert pol["retention_days"] == 30
                with db.get_conn() as conn:
                    conn.execute("UPDATE proctoring_events SET retention_expires_at = '2020-01-01T00:00:00+00:00' WHERE attempt_id = ?", (st["attempt_id"],))
                purged = client.post("/api/college-admin/examguard/retention/purge", headers={"Authorization": f"Bearer {ca_tok}"}).json()
                assert purged["purged_events"] >= 2

                sa_dash = client.get("/api/admin/dashboard", headers={"Authorization": f"Bearer {sa_tok}"}).json()
                assert sa_dash["examguard_summary"]["total_attempts"] >= 2
        finally:
            main_mod.STORAGE_ROOT = orig_storage
