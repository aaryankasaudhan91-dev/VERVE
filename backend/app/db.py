"""Multi-tenant database layer, auth/MFA helpers, and synthetic pilot seeding."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from . import config, engines

PRIVILEGED_ROLES = {"SUPER_ADMIN", "COLLEGE_ADMIN", "TP_OFFICER"}


@contextmanager
def get_conn(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(db_path or config.DATABASE_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def hash_password(password: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return base64.b64encode(salt).decode() + "$" + base64.b64encode(dk).decode()


def verify_password(password: str, stored: str) -> bool:
    try:
        s_b64, dk_b64 = stored.split("$", 1)
        salt = base64.b64decode(s_b64)
        expected = base64.b64decode(dk_b64)
        actual = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def create_token(payload: dict[str, Any], ttl_seconds: int = 86_400) -> str:
    data = {**payload, "exp": int(time.time()) + ttl_seconds}
    raw = json.dumps(data, sort_keys=True, separators=(",", ":")).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(config.VERVE_TOKEN_SECRET.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def decode_token(token: str) -> dict[str, Any] | None:
    try:
        b64, sig = token.split(".", 1)
        expected = hmac.new(config.VERVE_TOKEN_SECRET.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            return None
        padded = b64 + "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def init_db(db_path: Path | None = None) -> None:
    with get_conn(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS colleges (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                aishe_code TEXT NOT NULL UNIQUE,
                official_email TEXT NOT NULL,
                domain TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL UNIQUE,
                full_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                mfa_enabled INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS memberships (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id),
                college_id TEXT NOT NULL REFERENCES colleges(id),
                role TEXT NOT NULL,
                status TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS student_profiles (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                user_id TEXT NOT NULL REFERENCES users(id),
                roll_number TEXT NOT NULL,
                branch TEXT NOT NULL,
                batch_year INTEGER NOT NULL,
                cgpa REAL NOT NULL,
                active_backlogs INTEGER NOT NULL DEFAULT 0,
                github_handle TEXT DEFAULT '',
                leetcode_handle TEXT DEFAULT '',
                github_consent INTEGER NOT NULL DEFAULT 1,
                leetcode_consent INTEGER NOT NULL DEFAULT 1
            );
            CREATE TABLE IF NOT EXISTS skill_verifications (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                skill TEXT NOT NULL,
                esco_code TEXT NOT NULL,
                status TEXT NOT NULL,
                level REAL NOT NULL,
                confidence REAL NOT NULL,
                evidence_tier TEXT NOT NULL,
                evidence_summary TEXT NOT NULL,
                evaluator_name TEXT DEFAULT '',
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS placement_drives (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                company_name TEXT NOT NULL,
                role_title TEXT NOT NULL,
                slot_date TEXT NOT NULL,
                rules_json TEXT NOT NULL,
                requirements_json TEXT NOT NULL,
                status TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS hitl_approvals (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                category TEXT NOT NULL,
                title TEXT NOT NULL,
                driver_text TEXT NOT NULL,
                recommendation TEXT NOT NULL,
                reviewer_initials TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS eligibility_appeals (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                drive_id TEXT NOT NULL REFERENCES placement_drives(id),
                reason TEXT NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS mock_attempts (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                round1_aptitude INTEGER NOT NULL,
                round2_coding REAL NOT NULL,
                round3_interview REAL NOT NULL,
                text_only_mode INTEGER NOT NULL DEFAULT 0,
                submitted_code TEXT NOT NULL,
                report_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS ledger_records (
                block_index INTEGER PRIMARY KEY AUTOINCREMENT,
                college_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                event_type TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                data_hash TEXT NOT NULL,
                previous_hash TEXT NOT NULL,
                block_hash TEXT NOT NULL
            );
            """
        )


def append_ledger(
    conn: sqlite3.Connection,
    college_id: str,
    event_type: str,
    actor_id: str,
    payload: dict[str, Any],
) -> dict[str, Any]:
    last = conn.execute(
        "SELECT block_index, block_hash FROM ledger_records ORDER BY block_index DESC LIMIT 1"
    ).fetchone()
    prev_hash = last["block_hash"] if last else "0" * 64
    next_index = (last["block_index"] + 1) if last else 1
    ts = datetime.now(timezone.utc).isoformat()
    data_hash = engines.sha256_json(payload)
    block_hash = engines.sha256_json({
        "block_index": next_index,
        "timestamp": ts,
        "college_id": college_id,
        "event_type": event_type,
        "actor_id": actor_id,
        "data_hash": data_hash,
        "previous_hash": prev_hash,
    })
    conn.execute(
        """
        INSERT INTO ledger_records
        (block_index, college_id, timestamp, event_type, actor_id, payload_json, data_hash, previous_hash, block_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (next_index, college_id, ts, event_type, actor_id, json.dumps(payload, sort_keys=True), data_hash, prev_hash, block_hash),
    )
    return {"block_index": next_index, "block_hash": block_hash, "data_hash": data_hash}


def seed_synthetic_data(db_path: Path | None = None) -> None:
    """Seed synthetic multi-tenant data for two isolated colleges (no real PII)."""
    with get_conn(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) FROM colleges").fetchone()[0]
        if existing > 0:
            return

        now = datetime.now(timezone.utc).isoformat()
        colleges = [
            ("college-nit-demo", "NIT Demo Institute", "C-12849", "tnp@nitdemo.ac.in", "nitdemo.ac.in", "ACTIVE", now),
            ("college-apex-tech", "Apex Institute of Tech", "U-04128", "placements@apextech.edu.in", "apextech.edu.in", "REVIEW_REQUIRED", now),
        ]
        conn.executemany(
            "INSERT INTO colleges (id, name, aishe_code, official_email, domain, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            colleges,
        )

        # Synthetic non-trivial dev passphrase (never Password123!)
        dev_pass = os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")
        p_hash = hash_password(dev_pass)

        users = [
            ("user-student-aarav", "aarav.sharma@nitdemo.ac.in", "Aarav Sharma", p_hash, 0),
            ("user-tp-rajesh", "rajesh.rao@nitdemo.ac.in", "Dr. Rajesh Rao", p_hash, 1),
            ("user-eval-priya", "priya.nair@nitdemo.ac.in", "Dr. Priya Nair", p_hash, 0),
            ("user-recruiter-acme", "hiring@acmecloud.example", "Vikram Mehta (Acme Cloud)", p_hash, 0),
            ("user-superadmin", "governance@verve.example", "VERVE Governance Lead", p_hash, 1),
            ("user-student-apex", "meera.nair@apextech.edu.in", "Meera Nair", p_hash, 0),
        ]
        conn.executemany(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, ?)",
            users,
        )

        memberships = [
            ("mem-1", "user-student-aarav", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-2", "user-tp-rajesh", "college-nit-demo", "TP_OFFICER", "ACTIVE"),
            ("mem-3", "user-eval-priya", "college-nit-demo", "EVALUATOR", "ACTIVE"),
            ("mem-4", "user-recruiter-acme", "college-nit-demo", "RECRUITER", "ACTIVE"),
            ("mem-5", "user-superadmin", "college-nit-demo", "SUPER_ADMIN", "ACTIVE"),
            ("mem-6", "user-student-apex", "college-apex-tech", "STUDENT", "ACTIVE"),
        ]
        conn.executemany(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, ?, ?)",
            memberships,
        )

        students = [
            ("stu-aarav", "college-nit-demo", "user-student-aarav", "22CS041", "CSE", 2026, 6.84, 0, "aarav-dev-demo", "aarav_lc", 1, 1),
            ("stu-meera", "college-apex-tech", "user-student-apex", "22CS102", "CSE", 2026, 8.70, 0, "meera-apex-demo", "meera_lc", 1, 1),
        ]
        conn.executemany(
            """
            INSERT INTO student_profiles
            (id, college_id, user_id, roll_number, branch, batch_year, cgpa, active_backlogs, github_handle, leetcode_handle, github_consent, leetcode_consent)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            students,
        )

        skills = [
            ("sk-1", "college-nit-demo", "stu-aarav", "Python", "ESCO-2512.2", "VERIFIED", 4.5, 0.96, "LIVE_CODING", "GitHub Raft Consensus PR (14 commits) + OS Lab 98/100", "Dr. Priya Nair", now),
            ("sk-2", "college-nit-demo", "stu-aarav", "SQL", "ESCO-2521.1", "ASSESSED", 4.0, 0.88, "MCQ_ASSESSED", "Database Internals Assessment (88%)", "Dr. Priya Nair", now),
            ("sk-3", "college-nit-demo", "stu-aarav", "FastAPI", "ESCO-2512.4", "EVIDENCE_SUBMITTED", 3.0, 0.72, "MENTOR_ATTESTED", "Async endpoints lab code submitted for faculty rubric sign-off", "Dr. Priya Nair", now),
            ("sk-4", "college-nit-demo", "stu-aarav", "Docker", "ESCO-2511.4", "DECLARED", 2.0, 0.0, "DECLARED", "Self-added during onboarding — needs compose lab proof", "", now),
            ("sk-5", "college-nit-demo", "stu-aarav", "React", "ESCO-2514.3", "EXPIRED", 3.0, 0.52, "MENTOR_ATTESTED", "Frontend lab verified >365 days ago (confidence decayed below 0.60)", "Dr. Priya Nair", now),
            ("sk-6", "college-nit-demo", "stu-aarav", "System Design", "ESCO-2512.1", "DISPUTED", 3.5, 0.65, "MENTOR_ATTESTED", "Caching assignment rubric clarification requested", "Dr. Priya Nair", now),
            ("sk-apex-1", "college-apex-tech", "stu-meera", "Python", "ESCO-2512.2", "VERIFIED", 5.0, 0.99, "LIVE_CODING", "Apex Tenant Private Verification Record", "Apex Evaluator", now),
        ]
        conn.executemany(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, status, level, confidence, evidence_tier, evidence_summary, evaluator_name, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            skills,
        )

        drives = [
            (
                "drv-zerodha",
                "college-nit-demo",
                "Zerodha",
                "Systems & Backend Engineer (SDE-1)",
                "2026-11-12",
                json.dumps({"version": "v1.2", "min_cgpa": 6.5, "max_backlogs": 0, "allowed_branches": ["CSE", "IT"], "required_verified_skills": {"Python": 3.0}}),
                json.dumps([
                    {"skill": "Python", "required_level": 4.0, "weight": 3.0, "must_have_floor": 3.0},
                    {"skill": "SQL", "required_level": 4.0, "weight": 2.0, "must_have_floor": 2.0},
                    {"skill": "FastAPI", "required_level": 3.0, "weight": 2.0, "must_have_floor": 0.0},
                ]),
                "PUBLISHED",
            ),
            (
                "drv-razorpay",
                "college-nit-demo",
                "Razorpay",
                "Backend Platform Engineer",
                "2026-11-18",
                json.dumps({"version": "v1.4", "min_cgpa": 6.5, "max_backlogs": 0, "allowed_branches": ["CSE", "IT", "ECE"], "required_verified_skills": {"Python": 3.0}}),
                json.dumps([
                    {"skill": "Python", "required_level": 4.0, "weight": 3.0, "must_have_floor": 3.0},
                    {"skill": "FastAPI", "required_level": 3.5, "weight": 2.5, "must_have_floor": 0.0},
                    {"skill": "Docker", "required_level": 3.0, "weight": 2.0, "must_have_floor": 0.0},
                ]),
                "PUBLISHED",
            ),
            (
                "drv-cred",
                "college-nit-demo",
                "CRED",
                "Infrastructure Platform Engineer",
                "2026-11-22",
                json.dumps({"version": "v1.1", "min_cgpa": 7.0, "max_backlogs": 0, "allowed_branches": ["CSE", "IT"], "required_verified_skills": {"Python": 3.0}}),
                json.dumps([
                    {"skill": "Python", "required_level": 4.0, "weight": 2.5, "must_have_floor": 3.0},
                    {"skill": "Docker", "required_level": 4.0, "weight": 2.5, "must_have_floor": 0.0},
                ]),
                "PUBLISHED",
            ),
            (
                "drv-apex-only",
                "college-apex-tech",
                "Apex Private Partner",
                "Data Engineer",
                "2026-11-25",
                json.dumps({"version": "v1.0", "min_cgpa": 7.0, "max_backlogs": 0, "allowed_branches": ["CSE"], "required_verified_skills": {"Python": 3.0}}),
                json.dumps([{"skill": "Python", "required_level": 4.0, "weight": 3.0, "must_have_floor": 3.0}]),
                "PUBLISHED",
            ),
        ]
        conn.executemany(
            "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            drives,
        )

        hitls = [
            ("hitl-1", "college-nit-demo", "MENTORING", "Suggested Early Mentoring: Rohan Verma (#22CS089)", "SHAP driver: System Design & Docker proof missing; closing gap lifts backend shortlist match +28%.", "Allocate Prof. K. Menon + 4-day Docker micro-lab", "RR", "PENDING", now),
            ("hitl-2", "college-nit-demo", "APPEAL", "Eligibility Appeal: Aarav Sharma (#22CS041) for CRED", "CGPA 6.84 vs 7.00 cutoff, backed by verified Python L4.5 (1.0x Live Coding) & SQL L4.", "Grant T&P Discretionary Review under Senate Bylaw 4.2", "VK", "PENDING", now),
            ("hitl-3", "college-nit-demo", "DRIVE_SLOT", "Auto-Allocated Slot: Microsoft vs Goldman Sachs (Nov 14)", "18 dual-eligible CSE students overlapped in Round 2.", "Stagger Microsoft 09:00-12:30 and Goldman Sachs 14:00-18:00 (0 clash)", "RR", "PENDING", now),
        ]
        conn.executemany(
            "INSERT INTO hitl_approvals (id, college_id, category, title, driver_text, recommendation, reviewer_initials, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            hitls,
        )

        append_ledger(conn, "college-nit-demo", "TENANT_PROVISIONED", "user-superadmin", {"college": "college-nit-demo", "aishe": "C-12849"})
        append_ledger(conn, "college-nit-demo", "SKILL_VERIFIED", "user-eval-priya", {"student_id": "stu-aarav", "skill": "Python", "level": 4.5})
        append_ledger(conn, "college-apex-tech", "TENANT_PROVISIONED", "user-superadmin", {"college": "college-apex-tech", "aishe": "U-04128"})
