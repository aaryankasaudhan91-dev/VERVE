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
                admission_year INTEGER NOT NULL DEFAULT 2022,
                cgpa REAL NOT NULL,
                active_backlogs INTEGER NOT NULL DEFAULT 0,
                github_handle TEXT DEFAULT '',
                leetcode_handle TEXT DEFAULT '',
                github_consent INTEGER NOT NULL DEFAULT 1,
                leetcode_consent INTEGER NOT NULL DEFAULT 1,
                recruiter_visible INTEGER NOT NULL DEFAULT 1,
                is_minor INTEGER NOT NULL DEFAULT 0,
                parental_consent_verified INTEGER NOT NULL DEFAULT 0,
                contact_email TEXT DEFAULT '',
                linkedin_url TEXT DEFAULT '',
                projects_json TEXT DEFAULT '[]',
                marksheet_summary TEXT DEFAULT '',
                marksheet_filename TEXT DEFAULT '',
                marksheet_file_b64 TEXT DEFAULT ''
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
                assigned_evaluator_id TEXT DEFAULT '',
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
                status TEXT NOT NULL,
                description TEXT DEFAULT '',
                ctc_lpa REAL DEFAULT 0.0,
                work_mode TEXT DEFAULT 'Hybrid'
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
            CREATE TABLE IF NOT EXISTS drive_applications (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                drive_id TEXT NOT NULL REFERENCES placement_drives(id),
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS recruiter_invitations (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                recruiter_email TEXT NOT NULL,
                company_name TEXT NOT NULL,
                proposed_slot TEXT NOT NULL,
                reply_status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS college_skill_aliases (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                alias_name TEXT NOT NULL,
                canonical_skill TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS recruiter_interviews (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                drive_id TEXT NOT NULL REFERENCES placement_drives(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                round_name TEXT NOT NULL,
                scheduled_at TEXT NOT NULL,
                rubric_feedback TEXT DEFAULT '',
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS recruiter_offers (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                drive_id TEXT NOT NULL REFERENCES placement_drives(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                role_title TEXT NOT NULL,
                ctc_lpa REAL NOT NULL,
                status TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS company_role_templates (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                company_name TEXT NOT NULL,
                role_title TEXT NOT NULL,
                min_cgpa REAL NOT NULL,
                requirements_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS drive_retro_feedback (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                drive_id TEXT NOT NULL REFERENCES placement_drives(id),
                application_id TEXT DEFAULT '',
                recruiter_id TEXT NOT NULL,
                rubric_tags_json TEXT NOT NULL,
                outcome TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS grievance_tickets (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                category TEXT NOT NULL,
                status TEXT NOT NULL,
                sla_due_at TEXT NOT NULL,
                resolved_by TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS courses (
                id TEXT PRIMARY KEY,
                college_id TEXT DEFAULT '',
                title TEXT NOT NULL,
                target_skill TEXT NOT NULL,
                target_level REAL NOT NULL,
                duration_hours REAL NOT NULL,
                source TEXT NOT NULL,
                format_type TEXT DEFAULT 'Course',
                delivery_mode TEXT DEFAULT 'Virtual',
                venue_or_link TEXT DEFAULT '',
                approval_status TEXT NOT NULL DEFAULT 'APPROVED',
                description TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS course_lessons (
                id TEXT PRIMARY KEY,
                course_id TEXT NOT NULL REFERENCES courses(id),
                lesson_order INTEGER NOT NULL,
                title TEXT NOT NULL,
                is_capstone INTEGER NOT NULL DEFAULT 0,
                video_url TEXT NOT NULL,
                notes_md TEXT NOT NULL,
                quiz_json TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS course_enrollments (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                course_id TEXT NOT NULL REFERENCES courses(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                completed_lessons_json TEXT NOT NULL DEFAULT '[]',
                progress_pct REAL NOT NULL DEFAULT 0.0,
                course_completed INTEGER NOT NULL DEFAULT 0,
                skill_proof_verified INTEGER NOT NULL DEFAULT 0,
                enrolled_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS capstone_submissions (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                course_id TEXT NOT NULL REFERENCES courses(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                submission_text TEXT NOT NULL,
                score_pct REAL NOT NULL,
                passed INTEGER NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS exam_assessments (
                id TEXT PRIMARY KEY,
                college_id TEXT DEFAULT '',
                title TEXT NOT NULL,
                mode TEXT NOT NULL,
                target_skill TEXT NOT NULL,
                drive_id TEXT DEFAULT '',
                duration_minutes INTEGER NOT NULL DEFAULT 15,
                require_webcam_consent INTEGER NOT NULL DEFAULT 0,
                monitoring_enabled INTEGER NOT NULL DEFAULT 1,
                fullscreen_required INTEGER NOT NULL DEFAULT 1,
                passing_score_pct REAL NOT NULL DEFAULT 70.0,
                retention_days INTEGER NOT NULL DEFAULT 90,
                instructions TEXT DEFAULT '',
                difficulty TEXT NOT NULL DEFAULT 'Medium',
                created_by TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS exam_question_bank (
                id TEXT PRIMARY KEY,
                college_id TEXT DEFAULT '',
                skill TEXT NOT NULL,
                difficulty TEXT NOT NULL DEFAULT 'Medium',
                prompt TEXT NOT NULL,
                options_json TEXT NOT NULL,
                correct_index INTEGER NOT NULL,
                explanation TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS exam_questions (
                id TEXT PRIMARY KEY,
                assessment_id TEXT NOT NULL REFERENCES exam_assessments(id),
                prompt TEXT NOT NULL,
                options_json TEXT NOT NULL,
                correct_index INTEGER NOT NULL,
                explanation TEXT NOT NULL,
                difficulty TEXT NOT NULL DEFAULT 'Medium'
            );
            CREATE TABLE IF NOT EXISTS exam_attempts (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                assessment_id TEXT NOT NULL REFERENCES exam_assessments(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                status TEXT NOT NULL,
                consent_acknowledged INTEGER NOT NULL DEFAULT 0,
                webcam_opted_in INTEGER NOT NULL DEFAULT 0,
                accessible_alternative_used INTEGER NOT NULL DEFAULT 0,
                accessible_alternative_reason TEXT DEFAULT '',
                timer_enabled INTEGER NOT NULL DEFAULT 1,
                question_order_json TEXT NOT NULL,
                answers_json TEXT NOT NULL DEFAULT '{}',
                marked_review_json TEXT NOT NULL DEFAULT '[]',
                strike_count INTEGER NOT NULL DEFAULT 0,
                score_pct REAL DEFAULT NULL,
                started_at TEXT NOT NULL,
                expires_at TEXT DEFAULT '',
                submitted_at TEXT DEFAULT '',
                duration_seconds_used INTEGER DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS proctoring_events (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                attempt_id TEXT NOT NULL REFERENCES exam_attempts(id),
                assessment_id TEXT NOT NULL,
                student_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                strike_number INTEGER NOT NULL,
                metadata_json TEXT NOT NULL DEFAULT '{}',
                retention_expires_at TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS integrity_reports (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                attempt_id TEXT NOT NULL REFERENCES exam_attempts(id),
                assessment_id TEXT NOT NULL,
                student_id TEXT NOT NULL,
                total_strikes INTEGER NOT NULL,
                risk_level TEXT NOT NULL,
                risk_score INTEGER NOT NULL DEFAULT 0,
                event_frequency_json TEXT NOT NULL DEFAULT '{}',
                summary TEXT NOT NULL,
                review_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
                reviewer_notes TEXT DEFAULT '',
                reviewed_by TEXT DEFAULT '',
                reviewed_at TEXT DEFAULT '',
                skill_sync_pending_review INTEGER NOT NULL DEFAULT 0,
                retention_expires_at TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS exam_retention_policies (
                college_id TEXT PRIMARY KEY REFERENCES colleges(id),
                retention_days INTEGER NOT NULL DEFAULT 90,
                auto_purge_enabled INTEGER NOT NULL DEFAULT 1,
                updated_by TEXT DEFAULT '',
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS recruiter_profiles (
                user_id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                email TEXT DEFAULT '',
                company_name TEXT DEFAULT '',
                designation TEXT DEFAULT '',
                linkedin_url TEXT DEFAULT '',
                updated_at TEXT NOT NULL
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
            CREATE TABLE IF NOT EXISTS sessions (
                jti TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id),
                college_id TEXT NOT NULL REFERENCES colleges(id),
                role TEXT NOT NULL,
                expires_at INTEGER NOT NULL,
                revoked INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS consent_records (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                user_id TEXT NOT NULL REFERENCES users(id),
                purpose TEXT NOT NULL,
                granted INTEGER NOT NULL,
                parental_consent_verified INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS evidence_files (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL REFERENCES colleges(id),
                student_id TEXT NOT NULL REFERENCES student_profiles(id),
                filename TEXT NOT NULL,
                content_type TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256_digest TEXT NOT NULL,
                storage_key TEXT NOT NULL,
                created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS audit_logs (
                id TEXT PRIMARY KEY,
                college_id TEXT NOT NULL,
                actor_id TEXT NOT NULL,
                actor_role TEXT NOT NULL,
                action_type TEXT NOT NULL,
                target_entity TEXT NOT NULL,
                rule_version TEXT NOT NULL DEFAULT 'v1.0',
                ip_address TEXT NOT NULL DEFAULT '',
                details_json TEXT NOT NULL DEFAULT '{}',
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
        # Idempotent schema migrations for existing SQLite databases
        migrations = [
            ("exam_assessments", "monitoring_enabled", "INTEGER NOT NULL DEFAULT 1"),
            ("exam_assessments", "fullscreen_required", "INTEGER NOT NULL DEFAULT 1"),
            ("exam_assessments", "passing_score_pct", "REAL NOT NULL DEFAULT 70.0"),
            ("exam_assessments", "retention_days", "INTEGER NOT NULL DEFAULT 90"),
            ("exam_assessments", "instructions", "TEXT DEFAULT ''"),
            ("exam_attempts", "accessible_alternative_used", "INTEGER NOT NULL DEFAULT 0"),
            ("exam_attempts", "accessible_alternative_reason", "TEXT DEFAULT ''"),
            ("exam_attempts", "timer_enabled", "INTEGER NOT NULL DEFAULT 1"),
            ("exam_attempts", "expires_at", "TEXT DEFAULT ''"),
            ("exam_attempts", "duration_seconds_used", "INTEGER DEFAULT 0"),
            ("proctoring_events", "retention_expires_at", "TEXT DEFAULT ''"),
            ("integrity_reports", "risk_score", "INTEGER NOT NULL DEFAULT 0"),
            ("integrity_reports", "event_frequency_json", "TEXT NOT NULL DEFAULT '{}'"),
            ("integrity_reports", "reviewed_at", "TEXT DEFAULT ''"),
            ("integrity_reports", "skill_sync_pending_review", "INTEGER NOT NULL DEFAULT 0"),
            ("integrity_reports", "retention_expires_at", "TEXT DEFAULT ''"),
        ]
        for table_name, col_name, col_def in migrations:
            cols = {r[1] for r in conn.execute(f"PRAGMA table_info({table_name})").fetchall()}
            if col_name not in cols:
                conn.execute(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}")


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


def append_audit_log(
    conn: sqlite3.Connection,
    college_id: str,
    actor_id: str,
    actor_role: str,
    action_type: str,
    target_entity: str,
    details: dict[str, Any] | None = None,
    ip_address: str = "",
    rule_version: str = "v1.0",
) -> str:
    """Append-only institutional audit trail entry."""
    audit_id = f"aud-{secrets.token_hex(6)}"
    ts = datetime.now(timezone.utc).isoformat()
    conn.execute(
        """
        INSERT INTO audit_logs
        (id, college_id, actor_id, actor_role, action_type, target_entity, rule_version, ip_address, details_json, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (audit_id, college_id, actor_id, actor_role, action_type, target_entity, rule_version, ip_address, json.dumps(details or {}, sort_keys=True), ts),
    )
    return audit_id


def sign_file_url(file_id: str, college_id: str, ttl_seconds: int = 300) -> dict[str, Any]:
    """Generate short-lived HMAC-signed download parameters (default 5 minutes)."""
    expires = int(time.time()) + ttl_seconds
    msg = f"{file_id}:{college_id}:{expires}".encode("utf-8")
    sig = hmac.new(config.VERVE_TOKEN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return {"file_id": file_id, "expires": expires, "sig": sig}


def verify_file_signature(file_id: str, college_id: str, expires: int, sig: str) -> bool:
    if int(time.time()) > int(expires):
        return False
    msg = f"{file_id}:{college_id}:{int(expires)}".encode("utf-8")
    expected = hmac.new(config.VERVE_TOKEN_SECRET.encode("utf-8"), msg, hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig, expected)


def seed_synthetic_data(db_path: Path | None = None) -> None:
    """Seed mock accounts across isolated colleges with zero mock skills, drives, or metrics."""
    with get_conn(db_path) as conn:
        existing = conn.execute("SELECT COUNT(*) FROM colleges").fetchone()[0]
        if existing > 0:
            return

        now = datetime.now(timezone.utc).isoformat()
        colleges = [
            ("college-nit-demo", "NIT Demo Institute", "C-12849", "tnp@nitdemo.ac.in", "nitdemo.ac.in", "ACTIVE", now),
            ("college-ltce-demo", "LTCE Demo College", "C-22410", "tnp@ltce.edu.in", "ltce.edu.in", "ACTIVE", now),
            ("college-apex-tech", "Apex Institute of Tech", "U-04128", "placements@apextech.edu.in", "apextech.edu.in", "REVIEW_REQUIRED", now),
        ]
        conn.executemany(
            "INSERT INTO colleges (id, name, aishe_code, official_email, domain, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            colleges,
        )

        # Dev passphrase for seeded mock accounts
        dev_pass = os.environ.get("VERVE_SYNTHETIC_DEV_PASS", "Verve#Campus2026!")
        p_hash = hash_password(dev_pass)

        users = [
            ("user-student-aarav", "aarav.sharma@nitdemo.ac.in", "Aarav Sharma", p_hash, 0),
            ("user-student-ananya", "ananya.iyer@nitdemo.ac.in", "Ananya Iyer", p_hash, 0),
            ("user-student-rohan", "rohan.deshmukh@nitdemo.ac.in", "Rohan Deshmukh", p_hash, 0),
            ("user-student-sneha", "sneha.patil@nitdemo.ac.in", "Sneha Patil", p_hash, 0),
            ("user-student-kabir", "kabir.verma@nitdemo.ac.in", "Kabir Verma", p_hash, 0),
            ("user-student-diya", "diya.kulkarni@nitdemo.ac.in", "Diya Kulkarni", p_hash, 0),
            ("user-student-vikram", "vikram.joshi@nitdemo.ac.in", "Vikram Joshi", p_hash, 0),
            ("user-student-ishaan", "ishaan.mehta@nitdemo.ac.in", "Ishaan Mehta", p_hash, 0),
            ("user-ltce-1", "aditya.rao@ltce.edu.in", "Aditya Rao", p_hash, 0),
            ("user-ltce-2", "pooja.shah@ltce.edu.in", "Pooja Shah", p_hash, 0),
            ("user-ltce-3", "neha.kadam@ltce.edu.in", "Neha Kadam", p_hash, 0),
            ("user-ltce-4", "siddharth.nair@ltce.edu.in", "Siddharth Nair", p_hash, 0),
            ("user-tp-rajesh", "rajesh.rao@nitdemo.ac.in", "Demo T&P Officer", p_hash, 1),
            ("user-admin-nit", "admin@nitdemo.ac.in", "Demo College Admin", p_hash, 1),
            ("user-eval-priya", "priya.nair@nitdemo.ac.in", "Demo Faculty Evaluator", p_hash, 0),
            ("user-recruiter-acme", "hiring@acmecloud.example", "Demo Recruiter", p_hash, 0),
            ("user-superadmin", "governance@verve.example", "Demo Super Admin", p_hash, 1),
            ("user-student-apex", "meera.nair@apextech.edu.in", "Demo Tenant B Student", p_hash, 0),
        ]
        conn.executemany(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, ?)",
            users,
        )

        memberships = [
            ("mem-1", "user-student-aarav", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s2", "user-student-ananya", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s3", "user-student-rohan", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s4", "user-student-sneha", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s5", "user-student-kabir", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s6", "user-student-diya", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s7", "user-student-vikram", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-s8", "user-student-ishaan", "college-nit-demo", "STUDENT", "ACTIVE"),
            ("mem-l1", "user-ltce-1", "college-ltce-demo", "STUDENT", "ACTIVE"),
            ("mem-l2", "user-ltce-2", "college-ltce-demo", "STUDENT", "ACTIVE"),
            ("mem-l3", "user-ltce-3", "college-ltce-demo", "STUDENT", "ACTIVE"),
            ("mem-l4", "user-ltce-4", "college-ltce-demo", "STUDENT", "ACTIVE"),
            ("mem-2", "user-tp-rajesh", "college-nit-demo", "TP_OFFICER", "ACTIVE"),
            ("mem-7", "user-admin-nit", "college-nit-demo", "COLLEGE_ADMIN", "ACTIVE"),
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
            ("stu-aarav", "college-nit-demo", "user-student-aarav", "22CS001", "CSE", 2026, 8.9, 0, "aarav-dev", "aarav_lc", 1, 1),
            ("stu-ananya", "college-nit-demo", "user-student-ananya", "22CS014", "CSE", 2026, 9.2, 0, "ananya-ml", "ananya_lc", 1, 1),
            ("stu-rohan", "college-nit-demo", "user-student-rohan", "22IT022", "IT", 2026, 8.1, 0, "rohan-api", "rohan_lc", 1, 1),
            ("stu-sneha", "college-nit-demo", "user-student-sneha", "22AI009", "AI-ML", 2026, 8.6, 0, "sneha-data", "sneha_lc", 1, 0),
            ("stu-kabir", "college-nit-demo", "user-student-kabir", "22CS041", "CSE", 2026, 7.4, 0, "kabir-codes", "kabir_lc", 1, 1),
            ("stu-diya", "college-nit-demo", "user-student-diya", "22IT037", "IT", 2026, 7.8, 0, "diya-py", "", 1, 0),
            ("stu-vikram", "college-nit-demo", "user-student-vikram", "22AI018", "AI-ML", 2026, 6.8, 1, "vikram-j", "", 1, 0),
            ("stu-ishaan", "college-nit-demo", "user-student-ishaan", "22CS063", "CSE", 2026, 6.4, 1, "", "", 0, 0),
            ("stu-ltce-1", "college-ltce-demo", "user-ltce-1", "22LT001", "CSE", 2026, 8.5, 0, "aditya-ltce", "aditya_lc", 1, 1),
            ("stu-ltce-2", "college-ltce-demo", "user-ltce-2", "22LT002", "IT", 2026, 8.0, 0, "pooja-ltce", "", 1, 0),
            ("stu-ltce-3", "college-ltce-demo", "user-ltce-3", "22LT003", "AI-ML", 2026, 7.6, 0, "neha-ltce", "", 1, 0),
            ("stu-ltce-4", "college-ltce-demo", "user-ltce-4", "22LT004", "CSE", 2026, 6.9, 1, "", "", 0, 0),
            ("stu-meera", "college-apex-tech", "user-student-apex", "22CS002", "CSE", 2026, 8.3, 0, "", "", 0, 0),
        ]
        conn.executemany(
            """
            INSERT INTO student_profiles
            (id, college_id, user_id, roll_number, branch, batch_year, cgpa, active_backlogs, github_handle, leetcode_handle, github_consent, leetcode_consent)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            students,
        )

        # Seed 2 Active Placement Drives / Job Roles for college-nit-demo
        drives = [
            (
                "drv-backend-2026",
                "college-nit-demo",
                "Acme Cloud Systems",
                "Backend Developer",
                "2026-11-18",
                json.dumps({"version": "v1.0", "min_cgpa": 7.0, "max_backlogs": 0, "allowed_branches": ["CSE", "IT", "AI-ML"]}),
                json.dumps([
                    {"skill": "Python", "min_level": 3.5, "weight": 0.4},
                    {"skill": "FastAPI", "min_level": 3.0, "weight": 0.35},
                    {"skill": "SQL", "min_level": 3.0, "weight": 0.25},
                ]),
                "PUBLISHED",
            ),
            (
                "drv-data-2026",
                "college-nit-demo",
                "FinPulse Analytics",
                "Data Analyst",
                "2026-11-25",
                json.dumps({"version": "v1.0", "min_cgpa": 6.8, "max_backlogs": 0, "allowed_branches": ["CSE", "IT", "AI-ML"]}),
                json.dumps([
                    {"skill": "SQL", "min_level": 3.5, "weight": 0.45},
                    {"skill": "Python", "min_level": 3.0, "weight": 0.35},
                    {"skill": "Data Visualization", "min_level": 3.0, "weight": 0.20},
                ]),
                "PUBLISHED",
            ),
        ]
        conn.executemany(
            "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            drives,
        )

        # Seed realistic skill verifications (VERIFIED, ASSESSED, CLAIMED, EXPIRED)
        skills_seed = [
            ("sk-1", "college-nit-demo", "stu-aarav", "Python", "ESCO-PY-01", 4.5, "VERIFIED", "LIVE_CODING", 0.96, "Passed Round 2 FastAPI & Python test 18/20 + verified GitHub repo", "Prof. Priya Nair", "", now),
            ("sk-2", "college-nit-demo", "stu-aarav", "FastAPI", "ESCO-API-02", 4.2, "VERIFIED", "GITHUB_COMMITS", 0.94, "Production REST API with 42 commits & pytest suite", "Prof. Priya Nair", "", now),
            ("sk-3", "college-nit-demo", "stu-aarav", "SQL", "ESCO-SQL-03", 3.8, "ASSESSED", "LIVE_CODING", 0.88, "Indexed query optimization lab 17/20", "Auto-Grader", "", now),
            ("sk-4", "college-nit-demo", "stu-ananya", "Python", "ESCO-PY-01", 4.8, "VERIFIED", "LIVE_CODING", 0.98, "Top 5% in Mock Drive Round 2 + 120 LeetCode solved", "Prof. Priya Nair", "", now),
            ("sk-5", "college-nit-demo", "stu-ananya", "SQL", "ESCO-SQL-03", 4.4, "VERIFIED", "GITHUB_COMMITS", 0.92, "PostgreSQL analytics pipeline repo", "Prof. Priya Nair", "", now),
            ("sk-6", "college-nit-demo", "stu-ananya", "Data Visualization", "ESCO-DV-04", 4.0, "ASSESSED", "LAB_SUBMISSION", 0.85, "Interactive cohort dashboard lab", "Auto-Grader", "", now),
            ("sk-7", "college-nit-demo", "stu-rohan", "Python", "ESCO-PY-01", 3.7, "VERIFIED", "GITHUB_COMMITS", 0.90, "Async microservice repo on GitHub", "Prof. Priya Nair", "", now),
            ("sk-8", "college-nit-demo", "stu-rohan", "FastAPI", "ESCO-API-02", 3.4, "CLAIMED", "SELF_DECLARED", 0.50, "Declared coursework project; awaiting rubric review", "", "", now),
            ("sk-9", "college-nit-demo", "stu-sneha", "SQL", "ESCO-SQL-03", 4.1, "VERIFIED", "LIVE_CODING", 0.91, "Window functions & CTEs assessment 18/20", "Prof. Priya Nair", "", now),
            ("sk-10", "college-nit-demo", "stu-sneha", "Python", "ESCO-PY-01", 3.6, "EXPIRED", "LAB_SUBMISSION", 0.65, "2024 Pandas lab (expired; needs renewal)", "Auto-Grader", "", now),
            ("sk-11", "college-nit-demo", "stu-kabir", "Python", "ESCO-PY-01", 3.2, "ASSESSED", "LIVE_CODING", 0.82, "Round 2 coding 14/20", "Auto-Grader", "", now),
            ("sk-12", "college-nit-demo", "stu-diya", "SQL", "ESCO-SQL-03", 3.5, "VERIFIED", "LAB_SUBMISSION", 0.89, "Verified DBMS normalization & joins lab", "Prof. Priya Nair", "", now),
        ]
        conn.executemany(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, level, status, evidence_tier, confidence, evidence_summary, evaluator_name, assigned_evaluator_id, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            skills_seed,
        )

        # Seed 5-column Drive Stage Pipeline for Backend Developer (drv-backend-2026)
        apps_seed = [
            ("app-1", "college-nit-demo", "stu-kabir", "drv-backend-2026", "ELIGIBLE", now),
            ("app-2", "college-nit-demo", "stu-diya", "drv-backend-2026", "ELIGIBLE", now),
            ("app-3", "college-nit-demo", "stu-vikram", "drv-backend-2026", "ELIGIBLE", now),
            ("app-4", "college-nit-demo", "stu-rohan", "drv-backend-2026", "SHORTLISTED", now),
            ("app-5", "college-nit-demo", "stu-sneha", "drv-backend-2026", "SHORTLISTED", now),
            ("app-6", "college-nit-demo", "stu-aarav", "drv-backend-2026", "INTERVIEWING", now),
            ("app-7", "college-nit-demo", "stu-ananya", "drv-backend-2026", "OFFERED", now),
            ("app-8", "college-nit-demo", "stu-ishaan", "drv-backend-2026", "DECLINED", now),
        ]
        conn.executemany(
            "INSERT INTO drive_applications (id, college_id, student_id, drive_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
            apps_seed,
        )

        # Mock attempts are generated live when students complete mock drives

        # Seed 4 EdTech Learning Courses (each with 3 lessons + 1 Capstone Proof Check)
        courses_seed = [
            ("crs-sql-tuning", "", "SQL Indexing, Joins & Query Tuning", "SQL", 2.0, 4.0, "freeCodeCamp/NPTEL", "Master B-Tree indexes, composite keys, and query execution plans.", now),
            ("crs-docker-backend", "", "Docker & Containerizing Backend Apps", "Docker", 2.0, 3.5, "Industry Gap Workshop", "Build multi-stage Dockerfiles and compose production backend stacks.", now),
            ("crs-fastapi-prod", "", "Python & FastAPI Production APIs", "FastAPI", 2.0, 5.0, "NPTEL/Curated", "Design typed, async REST APIs with Pydantic validation and pytest.", now),
            ("crs-aptitude-sprint", "", "Quantitative & Logical Aptitude Sprint", "Aptitude", 2.0, 3.0, "Campus T&P", "High-speed quantitative, probability, and logical reasoning drills.", now),
        ]
        conn.executemany(
            "INSERT INTO courses (id, college_id, title, target_skill, target_level, duration_hours, source, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            courses_seed,
        )
        lessons_seed = []
        video_map = {
            "crs-sql-tuning": "https://www.youtube.com/embed/HXV3zeQKqGY",
            "crs-docker-backend": "https://www.youtube.com/embed/fqMOX6JJhGo",
            "crs-fastapi-prod": "https://www.youtube.com/embed/0sOvCWFmrtA",
            "crs-aptitude-sprint": "https://www.youtube.com/embed/rfscVS0vtbw",
        }
        for cid, _, title, skill, _, _, _, _, _ in courses_seed:
            for idx in (1, 2, 3):
                quiz = [
                    {"q": f"{skill} Lesson {idx} Q1: Primary purpose of {skill}?", "options": ["Performance & correctness", "UI styling", "Hardware BIOS"], "answer": 0, "rationale": f"{skill} directly improves backend/analytical reliability."},
                    {"q": f"{skill} Lesson {idx} Q2: Best practice?", "options": ["Skip validation", "Verify with tests", "Hardcode secrets"], "answer": 1, "rationale": "Automated verification ensures production readiness."},
                    {"q": f"{skill} Lesson {idx} Q3: Complexity target?", "options": ["O(log N) / optimal", "O(N^3)", "Undefined"], "answer": 0, "rationale": "Optimal complexity scales cleanly under load."},
                ]
                lessons_seed.append((
                    f"{cid}-l{idx}",
                    cid,
                    idx,
                    f"Module {idx}: {skill} Core Concepts",
                    0,
                    video_map[cid],
                    f"### {title} — Module {idx}\n\n- Understand core **{skill}** patterns.\n- Apply deterministic verification checks.\n- Avoid common production pitfalls.",
                    json.dumps(quiz),
                ))
            lessons_seed.append((
                f"{cid}-cap",
                cid,
                4,
                f"Capstone Proof Check: {skill}",
                1,
                video_map[cid],
                f"### Capstone Proof Check\n\nSubmit your solution or repository summary demonstrating **{skill}** proficiency (>=70% required to update your Verified Skill Graph).",
                json.dumps([]),
            ))
        conn.executemany(
            "INSERT INTO course_lessons (id, course_id, lesson_order, title, is_capstone, video_url, notes_md, quiz_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            lessons_seed,
        )

        # Seed 2 ExamGuard Assessments (1 Practice + 1 Secure Placement Assessment) + Curated Question Bank
        exam_assessments_seed = [
            (
                "exm-practice-dsa",
                "",
                "ExamGuard Practice: Python & DSA Timed Check",
                "PRACTICE",
                "Python",
                "",
                15,
                0,
                1,
                0,
                70.0,
                90,
                "Flexible practice mode with randomized questions, optional countdown timer, non-punitive focus reminders, and immediate answer explanations after submission.",
                "Medium",
                "system",
                now,
            ),
            (
                "exm-secure-backend",
                "college-nit-demo",
                "Secure Assessment: Acme Backend Developer Screening",
                "SECURE",
                "FastAPI",
                "drv-backend-2026",
                20,
                1,
                1,
                1,
                70.0,
                90,
                "Secure placement screening with fullscreen lock, tab-switch and focus monitoring, randomized questions/options, and optional informed-consent webcam presence check (accessible fallback supported).",
                "Medium-Hard",
                "user-tp-rajesh",
                now,
            ),
        ]
        conn.executemany(
            """
            INSERT INTO exam_assessments
            (id, college_id, title, mode, target_skill, drive_id, duration_minutes, require_webcam_consent,
             monitoring_enabled, fullscreen_required, passing_score_pct, retention_days, instructions, difficulty, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            exam_assessments_seed,
        )
        exam_questions_seed = [
            ("eq-p1", "exm-practice-dsa", "Which Python data structure gives O(1) average lookup for membership checks?", json.dumps(["list", "set / dict", "tuple", "linked list"]), 1, "Hash-table-backed `set` and `dict` support O(1) average-case lookup.", "Easy"),
            ("eq-p2", "exm-practice-dsa", "What happens when accessing `arr[len(arr)]` in Python?", json.dumps(["Returns None", "Returns last item", "Raises IndexError", "Wraps around"]), 2, "0-indexed arrays end at `len(arr) - 1`; `arr[len(arr)]` raises IndexError.", "Easy"),
            ("eq-p3", "exm-practice-dsa", "Which traversal yields sorted order on a Binary Search Tree?", json.dumps(["Preorder", "Inorder", "Postorder", "Level-order"]), 1, "Inorder (Left -> Root -> Right) visits BST keys in ascending order.", "Medium"),
            ("eq-p4", "exm-practice-dsa", "Why use a two-pointer sliding window on contiguous subarrays?", json.dumps(["Reduces O(N^2) to O(N)", "Sorts array in place", "Eliminates variables", "Avoids loops"]), 0, "Each pointer advances at most N times, achieving linear O(N) complexity.", "Medium"),
            ("eq-p5", "exm-practice-dsa", "What base case should every recursive DFS on a graph guard against?", json.dumps(["Float keys", "Cycles via a `visited` set", "Odd node counts", "String labels"]), 1, "Tracking `visited` nodes prevents infinite recursion on cyclic graphs.", "Medium"),
            ("eq-s1", "exm-secure-backend", "In FastAPI, what handles request body schema validation automatically?", json.dumps(["Jinja2", "Pydantic BaseModel", "SQLite cursor", "CSS Grid"]), 1, "Pydantic models parse, coerce, and validate incoming JSON payloads automatically.", "Easy"),
            ("eq-s2", "exm-secure-backend", "Which HTTP status code properly indicates unauthorized/missing credentials?", json.dumps(["200 OK", "302 Found", "401 Unauthorized", "500 Internal Server Error"]), 2, "401 Unauthorized signals invalid or missing authentication credentials.", "Easy"),
            ("eq-s3", "exm-secure-backend", "How do you prevent SQL injection in Python sqlite3 queries?", json.dumps(["String f-strings", "Parameterized `?` bindings", "Base64 encoding", "Client validation only"]), 1, "Parameterized `?` bindings separate SQL structure from untrusted input values.", "Medium"),
            ("eq-s4", "exm-secure-backend", "Why enforce tenant isolation (`college_id = claims['college_id']`) server-side?", json.dumps(["Faster CSS", "Prevents cross-tenant spoofing via query/headers", "Reduces JSON size", "Auto-scales RAM"]), 1, "Never trust client-supplied tenant IDs; always derive scope from verified JWT/session claims.", "Medium"),
            ("eq-s5", "exm-secure-backend", "Which database index best accelerates range queries (`WHERE created_at >= ?`)?", json.dumps(["Full-table scan", "B-Tree Index", "Unindexed TEXT blob", "JSON stringify"]), 1, "Balanced B-Tree indexes support O(log N) range scans and ordered lookups.", "Medium"),
        ]
        conn.executemany(
            "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
            exam_questions_seed,
        )
        question_bank_seed = [
            ("qb-py-1", "", "Python", "Easy", "What is the time complexity of `x in my_set` in Python on average?", json.dumps(["O(1)", "O(log N)", "O(N)", "O(N log N)"]), 0, "Python sets use open-addressing hash tables providing O(1) average lookup.", now),
            ("qb-py-2", "", "Python", "Medium", "Which tool ensures deterministic dependency resolution with `pyproject.toml`?", json.dumps(["uv / pip lockfile", "Manual copy-paste", "eval()", "print()"]), 0, "Lockfiles pin exact package hashes and versions across environments.", now),
            ("qb-py-3", "", "Python", "Hard", "Why does `def f(x, items=[]):` cause subtle state leaks in Python?", json.dumps(["Lists are immutable", "Default mutable arguments are evaluated once at function definition", "Python lacks garbage collection", "Tuples mutate automatically"]), 1, "Default mutable arguments persist across calls; use `items=None` instead.", now),
            ("qb-sql-1", "", "SQL", "Easy", "Which SQL clause filters aggregated groups after `GROUP BY`?", json.dumps(["WHERE", "HAVING", "ORDER BY", "DISTINCT"]), 1, "`HAVING` filters grouped rows after aggregation; `WHERE` filters individual rows before grouping.", now),
            ("qb-sql-2", "", "SQL", "Medium", "What does a composite index `(college_id, created_at)` optimize best?", json.dumps(["Queries filtering on `created_at` alone", "Queries filtering on `college_id` with range/sort on `created_at`", "Full-text regex searches", "Cross-database joins without keys"]), 1, "B-Tree composite indexes follow the leftmost-prefix rule (`college_id` then `created_at`).", now),
            ("qb-sql-3", "", "SQL", "Hard", "Which isolation anomaly is prevented by `SERIALIZABLE` or row-level locks?", json.dumps(["CSS flicker", "Write skew / lost update under concurrent transactions", "HTML escaping", "Port exhaustion"]), 1, "Serializable isolation or explicit locking prevents concurrent read-modify-write race conditions.", now),
            ("qb-api-1", "", "FastAPI", "Easy", "In FastAPI, what does `Depends(_require_roles(...))` enforce?", json.dumps(["Browser CSS theme", "Server-side authentication & RBAC authorization", "Database backup", "Client-side localStorage"]), 1, "FastAPI dependencies run before route handlers to enforce verified identity and role permissions.", now),
            ("qb-api-2", "", "FastAPI", "Medium", "Why must assessment scores be calculated exclusively on the backend?", json.dumps(["Frontend JSON is slower", "Clients can tamper with requests or inspect client-side bundles", "Browsers cannot add numbers", "HTTP forbids floats"]), 1, "Server-side grading keeps answer keys secret and prevents client-side score manipulation.", now),
            ("qb-dsa-1", "", "DSA", "Medium", "Which algorithm finds shortest paths in an unweighted graph in O(V + E)?", json.dumps(["DFS", "BFS", "Bellman-Ford", "Bubble Sort"]), 1, "Breadth-First Search explores nodes layer by layer, guaranteeing shortest paths in unweighted graphs.", now),
            ("qb-dsa-2", "", "DSA", "Hard", "What invariant makes binary search on a monotonic predicate valid?", json.dumps(["Random array order", "All False values precede all True values (or vice versa)", "Even array length", "Negative values only"]), 1, "Monotonicity guarantees a single transition boundary that binary search locates in O(log N).", now),
            ("qb-doc-1", "", "Docker", "Easy", "Why use multi-stage Docker builds for production services?", json.dumps(["To include compilers in final image", "To shrink final runtime image size and attack surface", "To disable caching", "To skip healthchecks"]), 1, "Multi-stage builds copy only runtime artifacts into a minimal final image.", now),
            ("qb-apt-1", "", "Aptitude", "Medium", "If a service handles 240 requests/sec and load increases by 25%, what is the new rate?", json.dumps(["280 req/s", "300 req/s", "320 req/s", "265 req/s"]), 1, "240 * 1.25 = 300 requests per second.", now),
        ]
        conn.executemany(
            "INSERT INTO exam_question_bank (id, college_id, skill, difficulty, prompt, options_json, correct_index, explanation, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            question_bank_seed,
        )
        conn.execute(
            "INSERT INTO exam_retention_policies (college_id, retention_days, auto_purge_enabled, updated_by, updated_at) VALUES (?, 90, 1, 'system', ?)",
            ("college-nit-demo", now),
        )
        conn.execute(
            "INSERT INTO exam_retention_policies (college_id, retention_days, auto_purge_enabled, updated_by, updated_at) VALUES (?, 90, 1, 'system', ?)",
            ("college-ltce-demo", now),
        )

        # Seed Demo Recruiter Profile
        conn.execute(
            "INSERT INTO recruiter_profiles (user_id, college_id, email, company_name, designation, linkedin_url, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            ("user-recruiter-acme", "college-nit-demo", "hiring@acmecloud.example", "Acme Cloud Systems", "Lead Technical Recruiter", "https://linkedin.com/in/acme-recruiter", now),
        )
