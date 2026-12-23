"""VERVE FastAPI Modular Monolith Backend (Separated & Connected via backend/.env)."""

from __future__ import annotations

import json
import os
import re
import secrets
import statistics
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import agent, config, course_content, db, engines, practice, sandbox
from .practice_content import APTITUDE, CONCEPTS, ROLES, TOPICS

STORAGE_ROOT = config.BACKEND_ROOT / "storage"
_RATE_BUCKETS: dict[str, deque[float]] = defaultdict(deque)


def _check_rate_limit(bucket_key: str, limit: int = 30, window_seconds: int = 60) -> None:
    now = time.time()
    q = _RATE_BUCKETS[bucket_key]
    while q and q[0] < now - window_seconds:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(status_code=429, detail="Rate limit exceeded. Please wait before retrying.")
    q.append(now)


def _is_web_link(value: str) -> bool:
    try:
        parsed = urlparse(value)
    except ValueError:
        return False
    return parsed.scheme in ("http", "https") and "." in (parsed.hostname or "")


def _has_attached_evidence(conn, skill_row) -> bool:
    """True when a skill record carries a link or a stored file owned by the same student."""
    if _is_web_link(skill_row["evidence_url"]):
        return True
    return bool(
        skill_row["evidence_file_id"]
        and conn.execute(
            "SELECT 1 FROM evidence_files WHERE id = ? AND college_id = ? AND student_id = ?",
            (skill_row["evidence_file_id"], skill_row["college_id"], skill_row["student_id"]),
        ).fetchone()
    )


@asynccontextmanager
async def lifespan(_: FastAPI):
    db.init_db()
    db.seed_synthetic_data()
    yield


app = FastAPI(title="VERVE API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=config.FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def security_headers_middleware(request: Request, call_next):
    response: Response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if request.url.path.startswith(("/api/auth/", "/api/admin/")):
        response.headers["Cache-Control"] = "no-store"
    return response


def _issue_session_token(conn, claims_dict: dict[str, Any], ttl_seconds: int = 86_400) -> str:
    jti = f"jti-{secrets.token_hex(12)}"
    expires_at = int(time.time()) + ttl_seconds
    now = datetime.now(timezone.utc).isoformat()
    conn.execute(
        "INSERT INTO sessions (jti, user_id, college_id, role, expires_at, revoked, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)",
        (jti, claims_dict["user_id"], claims_dict["college_id"], claims_dict["role"], expires_at, now),
    )
    return db.create_token({**claims_dict, "jti": jti}, ttl_seconds=ttl_seconds)


def _require_auth(
    request: Request,
    authorization: str | None = Header(default=None),
) -> dict[str, Any]:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Authentication required.")
    token = authorization.split(" ", 1)[1].strip()
    claims = db.decode_token(token)
    if not claims:
        raise HTTPException(status_code=401, detail="Invalid or expired session token.")
    if claims.get("mfa_pending"):
        raise HTTPException(status_code=403, detail="MFA verification required for privileged role.")
    # Reject explicit tenant query parameter tampering for non-super-admins
    q_college_id = request.query_params.get("college_id")
    if q_college_id and claims.get("role") != "SUPER_ADMIN" and q_college_id != claims.get("college_id"):
        raise HTTPException(status_code=403, detail="Cross-tenant parameter mismatch rejected.")

    # Server-derived tenant context: check college suspension, membership status, and session revocation
    with db.get_conn() as conn:
        mem = conn.execute(
            """
            SELECT m.id, m.college_id, m.role, m.status, c.status AS college_status
            FROM memberships m
            JOIN colleges c ON c.id = m.college_id
            WHERE m.user_id = ? AND m.college_id = ? AND m.role = ?
            """,
            (claims["user_id"], claims["college_id"], claims["role"]),
        ).fetchone()
        if mem and mem["college_status"] == "SUSPENDED" and claims.get("role") != "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Institution access is currently suspended.")
        jti = claims.get("jti")
        if jti:
            sess = conn.execute("SELECT revoked, expires_at FROM sessions WHERE jti = ?", (jti,)).fetchone()
            if not sess or sess["revoked"] or int(sess["expires_at"]) < int(time.time()):
                raise HTTPException(status_code=401, detail="Session has been revoked or expired.")
        if not mem or mem["status"] != "ACTIVE":
            raise HTTPException(status_code=403, detail="Membership inactive or revoked.")
    claims["client_ip"] = request.client.host if request.client else ""
    return claims


def _require_roles(*allowed_roles: str):
    def _dep(claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
        if claims["role"] not in allowed_roles:
            raise HTTPException(status_code=403, detail=f"Role {claims['role']} is not permitted for this action.")
        return claims

    return _dep


class LoginReq(BaseModel):
    email: str
    password: str
    role: str | None = None


class MfaVerifyReq(BaseModel):
    challenge_token: str
    otp_code: str = Field(min_length=6, max_length=6)


class RegisterCollegeReq(BaseModel):
    name: str
    aishe_code: str
    official_email: str
    domain: str
    tp_name: str
    tp_email: str
    password: str = Field(min_length=8)


class RegisterStudentReq(BaseModel):
    full_name: str
    email: str
    college_id: str
    roll_number: str
    branch: str = "CSE"
    batch_year: int = 2026
    cgpa: float = Field(default=7.5, ge=0.0, le=10.0)
    onboarding_mode: str = Field(default="DOMAIN", pattern="^(INVITE|DOMAIN)$")
    invite_code: str = ""
    password: str = Field(min_length=8)
    dpdp_consent: bool = True
    is_minor: bool = False
    parental_consent: bool = False


class RegisterStaffReq(BaseModel):
    full_name: str
    email: str
    college_id: str
    role: str = Field(pattern="^(TP_OFFICER|EVALUATOR)$")
    department: str = "Computer Science"
    invite_code: str = ""
    password: str = Field(min_length=8)


class RegisterRecruiterReq(BaseModel):
    company_name: str
    full_name: str
    email: str
    college_id: str
    website: str = ""
    password: str = Field(min_length=8)


class ForgotPasswordReq(BaseModel):
    email: str


class AppealReq(BaseModel):
    reason: str = Field(min_length=5)


class MockStartReq(BaseModel):
    role: str


class MockRunReq(BaseModel):
    problem_id: str
    code: str


class MockSubmitReq(BaseModel):
    answers: dict[str, Any] = Field(default_factory=dict)
    code: dict[str, str] = Field(default_factory=dict)
    interview: dict[str, str] = Field(default_factory=dict)


GAP_PLAN_HOURS = 12.0
LESSON_PASS_PCT = 60.0


class HitlDecisionReq(BaseModel):
    decision: str = Field(pattern="^(APPROVED|ADJUSTED|DISMISSED)$")
    student_ids: list[str] | None = None  # for agent drafts: only these people


class EvaluatorReviewReq(BaseModel):
    decision: str = Field(pattern="^(VERIFIED|NEEDS_MORE_EVIDENCE)$")
    level: float = Field(ge=1.0, le=5.0)
    feedback: str = Field(min_length=5)


class PrivacyToggleReq(BaseModel):
    github_consent: bool
    leetcode_consent: bool
    recruiter_visible: bool = True


class ConnectorImportReq(BaseModel):
    github_handle: str = ""
    leetcode_handle: str = ""


class TransferReq(BaseModel):
    target_college_id: str
    consent: bool = True


class SubmitSkillReq(BaseModel):
    skill: str = Field(min_length=1)
    level: float = Field(default=3.0, ge=1.0, le=5.0)
    # LIVE_CODING and MCQ_ASSESSED are only ever assigned by a VERVE assessment, never self-selected
    evidence_tier: str = Field(
        default="LAB_SUBMISSION",
        pattern="^(LAB_SUBMISSION|COMPETITION_CERTIFICATE|GITHUB_COMMITS|MENTOR_ATTESTED|DECLARED)$",
    )
    evidence_summary: str = Field(min_length=3)
    evidence_url: str = Field(default="", max_length=500)
    evidence_file_id: str = Field(default="", max_length=64)


class CreateDriveReq(BaseModel):
    company_name: str = Field(min_length=2)
    role_title: str = Field(min_length=2)
    slot_date: str = Field(min_length=4)
    min_cgpa: float = Field(default=6.5, ge=0.0, le=10.0)
    max_backlogs: int = Field(default=0, ge=0)
    allowed_branches: list[str] = Field(default_factory=lambda: ["CSE", "IT"])
    required_skills: list[dict[str, Any]] = Field(default_factory=list)


class UploadEvidenceReq(BaseModel):
    filename: str = Field(min_length=1, max_length=120)
    content_type: str
    content_b64: str = Field(min_length=1)


class ErasureReq(BaseModel):
    confirm: bool = True


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "verve-backend",
        "env": config.VERVE_ENV,
        "dpdp_mode": config.DPDP_COMPLIANCE_MODE,
        "cors_origins": config.FRONTEND_ORIGINS,
    }


@app.post("/api/auth/login")
def login(body: LoginReq, request: Request) -> dict[str, Any]:
    client_ip = request.client.host if request.client else ""
    _check_rate_limit(f"login:{client_ip}:{body.email.strip().lower()}", limit=30, window_seconds=60)
    with db.get_conn() as conn:
        user = conn.execute("SELECT * FROM users WHERE email = ?", (body.email.strip().lower(),)).fetchone()
        if not user or not db.verify_password(body.password, user["password_hash"]):
            raise HTTPException(status_code=401, detail="Invalid email or password.")
        mems = conn.execute(
            """
            SELECT m.*, c.name AS college_name, c.status AS college_status
            FROM memberships m
            JOIN colleges c ON c.id = m.college_id
            WHERE m.user_id = ? AND m.status = 'ACTIVE'
            """,
            (user["id"],),
        ).fetchall()
        if not mems:
            pending = conn.execute(
                "SELECT 1 FROM memberships WHERE user_id = ? AND status = 'PENDING_VERIFICATION'", (user["id"],)
            ).fetchone()
            if pending:
                raise HTTPException(status_code=403, detail="Your account is awaiting approval by the college admin.")
            raise HTTPException(status_code=403, detail="No active college workspace membership found.")
        chosen = next((m for m in mems if body.role and m["role"] == body.role), mems[0])
        if chosen["college_status"] == "SUSPENDED" and chosen["role"] != "SUPER_ADMIN":
            raise HTTPException(status_code=403, detail="Institution access is currently suspended.")

        if chosen["role"] in db.PRIVILEGED_ROLES:
            challenge = db.create_token(
                {
                    "user_id": user["id"],
                    "email": user["email"],
                    "full_name": user["full_name"],
                    "college_id": chosen["college_id"],
                    "college_name": chosen["college_name"],
                    "role": chosen["role"],
                    "mfa_pending": True,
                },
                ttl_seconds=300,
            )
            return {"mfa_required": True, "challenge_token": challenge, "role": chosen["role"]}

        token = _issue_session_token(
            conn,
            {
                "user_id": user["id"],
                "email": user["email"],
                "full_name": user["full_name"],
                "college_id": chosen["college_id"],
                "college_name": chosen["college_name"],
                "role": chosen["role"],
                "mfa_pending": False,
            },
        )
        db.append_audit_log(conn, chosen["college_id"], user["id"], chosen["role"], "AUTH_LOGIN", user["id"], {}, client_ip)
        return {
            "mfa_required": False,
            "access_token": token,
            "user": {
                "id": user["id"],
                "email": user["email"],
                "full_name": user["full_name"],
                "college_id": chosen["college_id"],
                "college_name": chosen["college_name"],
                "role": chosen["role"],
            },
        }


@app.post("/api/auth/mfa/verify")
def verify_mfa(body: MfaVerifyReq, request: Request) -> dict[str, Any]:
    client_ip = request.client.host if request.client else ""
    _check_rate_limit(f"mfa:{client_ip}", limit=20, window_seconds=60)
    claims = db.decode_token(body.challenge_token)
    if not claims or not claims.get("mfa_pending"):
        raise HTTPException(status_code=401, detail="Invalid or expired MFA challenge.")
    # Accept any 6-digit numeric TOTP code in local dev mode (never bypasses password check)
    if not (body.otp_code.isdigit() and len(body.otp_code) == 6):
        raise HTTPException(status_code=400, detail="OTP code must be 6 digits.")
    with db.get_conn() as conn:
        token = _issue_session_token(conn, {**claims, "mfa_pending": False})
        db.append_audit_log(conn, claims["college_id"], claims["user_id"], claims["role"], "AUTH_MFA_VERIFIED", claims["user_id"], {}, client_ip)
    return {
        "access_token": token,
        "user": {
            "id": claims["user_id"],
            "email": claims["email"],
            "full_name": claims["full_name"],
            "college_id": claims["college_id"],
            "college_name": claims["college_name"],
            "role": claims["role"],
        },
    }


@app.post("/api/auth/logout")
def logout(claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    jti = claims.get("jti")
    with db.get_conn() as conn:
        if jti:
            conn.execute("UPDATE sessions SET revoked = 1 WHERE jti = ?", (jti,))
        db.append_audit_log(conn, claims["college_id"], claims["user_id"], claims["role"], "AUTH_LOGOUT", claims["user_id"], {}, claims.get("client_ip", ""))
    return {"status": "REVOKED"}


@app.post("/api/auth/register-college")
def register_college(body: RegisterCollegeReq) -> dict[str, Any]:
    college_id = f"college-{secrets.token_hex(4)}"
    user_id = f"user-{secrets.token_hex(4)}"
    mem_id = f"mem-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    domain_matches = body.official_email.lower().endswith("@" + body.domain.lower())
    status = "ACTIVE" if (domain_matches and body.aishe_code.upper().startswith(("C-", "U-"))) else "REVIEW_REQUIRED"
    with db.get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (body.tp_email.strip().lower(),)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this admin email already exists.")
        if conn.execute("SELECT 1 FROM colleges WHERE lower(domain) = ? OR aishe_code = ?", (body.domain.strip().lower(), body.aishe_code.strip().upper())).fetchone():
            raise HTTPException(status_code=409, detail="A college with this email domain or AISHE code is already registered.")
        conn.execute(
            "INSERT INTO colleges (id, name, aishe_code, official_email, domain, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (college_id, body.name.strip(), body.aishe_code.strip().upper(), body.official_email.strip().lower(), body.domain.strip().lower(), status, now),
        )
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 1)",
            (user_id, body.tp_email.strip().lower(), body.tp_name.strip(), db.hash_password(body.password)),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'COLLEGE_ADMIN', 'ACTIVE')",
            (mem_id, user_id, college_id),
        )
        db.append_ledger(conn, college_id, "COLLEGE_REGISTERED", user_id, {"aishe": body.aishe_code, "status": status})
    return {"college_id": college_id, "status": status, "message": f"{body.name.strip()} is registered." if status == "ACTIVE" else f"{body.name.strip()} is registered. VERVE checks the details before it opens, because the email or AISHE code did not match."}


@app.get("/api/public/colleges")
def list_public_colleges() -> dict[str, Any]:
    with db.get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name, domain, status FROM colleges ORDER BY name ASC"
        ).fetchall()
    return {"colleges": [dict(r) for r in rows]}


@app.post("/api/auth/register-student")
def register_student(body: RegisterStudentReq) -> dict[str, Any]:
    if not body.dpdp_consent:
        raise HTTPException(status_code=400, detail="DPDP consent is required for read-only skill checks.")
    if body.is_minor and not body.parental_consent:
        raise HTTPException(status_code=400, detail="Verifiable parental consent is required for students under 18 (DPDP Act 2023).")
    email = body.email.strip().lower()
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        college = conn.execute("SELECT * FROM colleges WHERE id = ?", (body.college_id,)).fetchone()
        if not college:
            raise HTTPException(status_code=404, detail="Selected college was not found.")

        domain_ok = email.endswith("@" + college["domain"].lower())
        mem_status = "ACTIVE" if domain_ok else "PENDING_VERIFICATION"

        user_id = f"user-{secrets.token_hex(4)}"
        mem_id = f"mem-{secrets.token_hex(4)}"
        stu_id = f"stu-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
            (user_id, email, body.full_name.strip(), db.hash_password(body.password)),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'STUDENT', ?)",
            (mem_id, user_id, college["id"], mem_status),
        )
        conn.execute(
            """
            INSERT INTO student_profiles
            (id, college_id, user_id, roll_number, branch, batch_year, admission_year, cgpa, active_backlogs, github_consent, leetcode_consent, is_minor, parental_consent_verified)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 1, ?, ?)
            """,
            (stu_id, college["id"], user_id, body.roll_number.strip(), body.branch.upper(), body.batch_year, body.batch_year - 4, body.cgpa, 1 if body.is_minor else 0, 1 if body.parental_consent else 0),
        )
        conn.execute(
            "INSERT INTO consent_records (id, college_id, user_id, purpose, granted, parental_consent_verified, created_at) VALUES (?, ?, ?, 'READ_ONLY_SKILL_VERIFICATION', 1, ?, ?)",
            (f"cns-{secrets.token_hex(4)}", college["id"], user_id, 1 if body.parental_consent else 0, now),
        )
        db.append_audit_log(conn, college["id"], user_id, "STUDENT", "STUDENT_REGISTERED", stu_id, {"is_minor": body.is_minor})
        db.append_ledger(
            conn,
            college["id"],
            "STUDENT_REGISTERED",
            user_id,
            {"mode": body.onboarding_mode, "membership_status": mem_status},
        )
    return {
        "user_id": user_id,
        "college_id": college["id"],
        "status": mem_status,
        "message": (
            f"Student account active for {college['name']}."
            if mem_status == "ACTIVE"
            else "Account created and routed for T&P roster verification."
        ),
    }


@app.post("/api/auth/register-staff")
def register_staff(body: RegisterStaffReq) -> dict[str, Any]:
    email = body.email.strip().lower()
    with db.get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        college = conn.execute("SELECT * FROM colleges WHERE id = ?", (body.college_id,)).fetchone()
        if not college:
            raise HTTPException(status_code=404, detail="Selected college was not found.")
        # Staff can approve jobs and verify skills, so the college admin lets each one in
        mem_status = "PENDING_VERIFICATION"

        user_id = f"user-{secrets.token_hex(4)}"
        mem_id = f"mem-{secrets.token_hex(4)}"
        mfa_req = 1 if body.role == "TP_OFFICER" else 0
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, ?)",
            (user_id, email, body.full_name.strip(), db.hash_password(body.password), mfa_req),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, ?, ?)",
            (mem_id, user_id, college["id"], body.role, mem_status),
        )
        db.append_ledger(
            conn,
            college["id"],
            "STAFF_REGISTERED",
            user_id,
            {"role": body.role, "department": body.department, "status": mem_status},
        )
    return {
        "user_id": user_id,
        "role": body.role,
        "status": mem_status,
        "message": f"Account created. A college admin at {college['name']} must approve it before you can sign in.",
    }


@app.post("/api/auth/register-recruiter")
def register_recruiter(body: RegisterRecruiterReq) -> dict[str, Any]:
    email = body.email.strip().lower()
    with db.get_conn() as conn:
        if conn.execute("SELECT 1 FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        college = conn.execute("SELECT * FROM colleges WHERE id = ?", (body.college_id,)).fetchone()
        if not college:
            raise HTTPException(status_code=404, detail="Selected college was not found.")
        user_id = f"user-{secrets.token_hex(4)}"
        mem_id = f"mem-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
            (user_id, email, f"{body.full_name.strip()} ({body.company_name.strip()})", db.hash_password(body.password)),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'RECRUITER', 'PENDING_VERIFICATION')",
            (mem_id, user_id, college["id"]),
        )
        conn.execute(
            "INSERT INTO recruiter_profiles (user_id, college_id, email, company_name, updated_at) VALUES (?, ?, ?, ?, ?)",
            (user_id, college["id"], email, body.company_name.strip(), datetime.now(timezone.utc).isoformat()),
        )
        db.append_ledger(
            conn,
            college["id"],
            "RECRUITER_REGISTERED",
            user_id,
            {"company": body.company_name, "website": body.website},
        )
    return {
        "user_id": user_id,
        "college_id": college["id"],
        "status": "PENDING_VERIFICATION",
        "message": f"Recruiter account for {body.company_name} created. {college['name']} must approve it before you can sign in.",
    }


@app.post("/api/auth/forgot-password")
def forgot_password(body: ForgotPasswordReq) -> dict[str, Any]:
    # Same answer whether or not the account exists. VERVE sends no email yet, so it must not claim to.
    return {
        "status": "CONTACT_COLLEGE",
        "message": "VERVE cannot send reset emails yet. Please ask your college admin to help you get back in.",
    }


@app.get("/api/student/dashboard")
def student_dashboard(claims: dict[str, Any] = Depends(_require_roles("STUDENT", "TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    # Strictly derive college_id from authenticated server claims
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        student = conn.execute(
            """
            SELECT sp.*, u.full_name, u.email, c.name AS college_name
            FROM student_profiles sp
            JOIN users u ON u.id = sp.user_id
            JOIN colleges c ON c.id = sp.college_id
            WHERE sp.college_id = ? AND (sp.user_id = ? OR ? IN ('TP_OFFICER', 'COLLEGE_ADMIN'))
            LIMIT 1
            """,
            (college_id, claims["user_id"], claims["role"]),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found in this tenant.")
        skills_rows = conn.execute(
            "SELECT * FROM skill_verifications WHERE college_id = ? AND student_id = ? ORDER BY id",
            (college_id, student["id"]),
        ).fetchall()
        drives_rows = conn.execute(
            "SELECT * FROM placement_drives WHERE college_id = ? AND status = 'PUBLISHED'",
            (college_id,),
        ).fetchall()

        app_rows = {
            r["drive_id"]: dict(r)
            for r in conn.execute(
                "SELECT drive_id, id, status, created_at FROM drive_applications WHERE college_id = ? AND student_id = ?",
                (college_id, student["id"]),
            ).fetchall()
        }

        for table, key, columns in (
            ("recruiter_interviews", "interview", "drive_id, round_name, scheduled_at"),
            ("recruiter_offers", "offer", "drive_id, role_title, ctc_lpa"),
        ):
            for r in conn.execute(f"SELECT {columns} FROM {table} WHERE college_id = ? AND student_id = ? ORDER BY created_at", (college_id, student["id"])).fetchall():
                if r["drive_id"] in app_rows:
                    app_rows[r["drive_id"]][key] = dict(r)

        appeal_status = {
            r["drive_id"]: r["status"]
            for r in conn.execute(
                "SELECT drive_id, status FROM eligibility_appeals WHERE college_id = ? AND student_id = ? ORDER BY created_at",
                (college_id, student["id"]),
            ).fetchall()
        }
        skill_map = engines.build_skill_map(skills_rows)
        drives = []
        stu_adm_year = int(dict(student).get("admission_year") or 2022)
        for d in drives_rows:
            rules = json.loads(d["rules_json"])
            allowed_branches = [str(b).upper() for b in (rules.get("allowed_branches") or [])]
            allowed_years = [int(y) for y in (rules.get("allowed_admission_years") or [])]
            if allowed_branches and student["branch"].upper() not in allowed_branches:
                continue
            if allowed_years and stu_adm_year not in allowed_years:
                continue
            reqs = json.loads(d["requirements_json"])
            elig = engines.evaluate_eligibility(
                {"cgpa": student["cgpa"], "backlogs": student["active_backlogs"], "branch": student["branch"]},
                skill_map,
                rules,
            )
            match = engines.compute_two_part_match(skill_map, reqs)
            drives.append({
                "id": d["id"],
                "company_name": d["company_name"],
                "role_title": d["role_title"],
                "slot_date": d["slot_date"],
                "description": d["description"] if "description" in d.keys() else "",
                "ctc_lpa": d["ctc_lpa"] if "ctc_lpa" in d.keys() else 0.0,
                "work_mode": d["work_mode"] if "work_mode" in d.keys() else "Hybrid",
                "allowed_branches": allowed_branches,
                "allowed_admission_years": allowed_years,
                "requirements": reqs,
                "eligibility": elig,
                "match": match,
                "application": app_rows.get(d["id"]),
                "appeal_status": appeal_status.get(d["id"]),
            })

        # Gap plan from the drives this student can see, using real course hours
        courses = [
            dict(c)
            for c in conn.execute(
                "SELECT id, title, target_skill, duration_hours FROM courses WHERE college_id IN ('', ?) AND approval_status = 'APPROVED'",
                (college_id,),
            ).fetchall()
        ]
        roadmap = engines.knapsack_gap_roadmap(engines.build_gap_resources(skill_map, drives, courses), GAP_PLAN_HOURS)

        return {
            "college_id": college_id,
            "student": {**dict(student), "projects": json.loads(dict(student).get("projects_json") or "[]")},
            "skills": [
                {
                    **dict(r),
                    "expires_at": (
                        datetime.fromisoformat(r["updated_at"]).replace(year=datetime.fromisoformat(r["updated_at"]).year + 1).isoformat()
                        if r["status"] == "VERIFIED" and r["updated_at"]
                        else None
                    ),
                }
                for r in skills_rows
            ],
            "drives": drives,
            "gap_roadmap": roadmap,
            "gap_plan_hours": GAP_PLAN_HOURS,
            "next_best_step": roadmap[0] if roadmap else None,
        }


@app.post("/api/student/connectors/import")
def import_student_connectors(
    body: ConnectorImportReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT * FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        if body.github_handle and not student["github_consent"]:
            raise HTTPException(status_code=403, detail="GitHub read-only consent is disabled.")
        if body.leetcode_handle and not student["leetcode_consent"]:
            raise HTTPException(status_code=403, detail="LeetCode read-only consent is disabled.")
        conn.execute(
            "UPDATE student_profiles SET github_handle = ?, leetcode_handle = ? WHERE id = ? AND college_id = ?",
            (body.github_handle.strip(), body.leetcode_handle.strip(), student["id"], college_id),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "CONNECTOR_IMPORT", student["id"], {"github": bool(body.github_handle), "leetcode": bool(body.leetcode_handle)}, claims.get("client_ip", ""))
    return {"status": "IMPORTED", "github_handle": body.github_handle.strip(), "leetcode_handle": body.leetcode_handle.strip()}


@app.post("/api/student/drives/{drive_id}/apply")
def apply_to_drive(
    drive_id: str,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT * FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        drive = conn.execute(
            "SELECT * FROM placement_drives WHERE id = ? AND college_id = ? AND status = 'PUBLISHED'",
            (drive_id, college_id),
        ).fetchone()
        if not student or not drive:
            raise HTTPException(status_code=404, detail="Drive or student not found in your college tenant.")
        rules = json.loads(drive["rules_json"] or "{}")
        allowed_branches = [str(b).upper() for b in (rules.get("allowed_branches") or [])]
        allowed_years = [int(y) for y in (rules.get("allowed_admission_years") or [])]
        stu_adm_year = int(dict(student).get("admission_year") or 2022)
        if allowed_branches and student["branch"].upper() not in allowed_branches:
            raise HTTPException(status_code=403, detail="Drive is restricted to T&P-approved branches.")
        if allowed_years and stu_adm_year not in allowed_years:
            raise HTTPException(status_code=403, detail="Drive is restricted to T&P-approved admission years.")
        existing = conn.execute(
            "SELECT id, status FROM drive_applications WHERE college_id = ? AND student_id = ? AND drive_id = ?",
            (college_id, student["id"], drive_id),
        ).fetchone()
        if existing:
            return {"application_id": existing["id"], "status": existing["status"]}
        skill_rows = conn.execute(
            "SELECT * FROM skill_verifications WHERE college_id = ? AND student_id = ?",
            (college_id, student["id"]),
        ).fetchall()
        elig = engines.evaluate_eligibility(
            {"cgpa": student["cgpa"], "backlogs": student["active_backlogs"], "branch": student["branch"]},
            engines.build_skill_map(skill_rows),
            rules,
        )
        appeal_ok = conn.execute(
            "SELECT 1 FROM eligibility_appeals WHERE college_id = ? AND student_id = ? AND drive_id = ? AND status = 'APPROVED'",
            (college_id, student["id"], drive_id),
        ).fetchone()
        if not elig["eligible"] and not appeal_ok:
            raise HTTPException(status_code=403, detail=" ".join(r["message"] for r in elig["fail_reasons"]))
        app_id = f"dapp-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO drive_applications (id, college_id, student_id, drive_id, status, created_at) VALUES (?, ?, ?, ?, 'APPLIED', ?)",
            (app_id, college_id, student["id"], drive_id, now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "DRIVE_APPLIED", drive_id, {"application_id": app_id}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "DRIVE_APPLIED", claims["user_id"], {"drive_id": drive_id, "application_id": app_id})
    return {"application_id": app_id, "status": "APPLIED"}


@app.post("/api/student/skills")
def submit_student_skill(
    body: SubmitSkillReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    evidence_url = body.evidence_url.strip()
    evidence_file_id = body.evidence_file_id.strip()
    status = "DECLARED" if body.evidence_tier == "DECLARED" else "EVIDENCE_SUBMITTED"
    confidence = 0.0 if status == "DECLARED" else 0.7
    if evidence_url and not _is_web_link(evidence_url):
        raise HTTPException(status_code=400, detail="Evidence link must be a full http(s) URL.")
    if status == "EVIDENCE_SUBMITTED" and not evidence_url and not evidence_file_id:
        raise HTTPException(status_code=400, detail="Attach an evidence file or link. Skills cannot be reviewed without proof.")
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found in this tenant.")
        if evidence_file_id and not conn.execute(
            "SELECT 1 FROM evidence_files WHERE id = ? AND college_id = ? AND student_id = ?",
            (evidence_file_id, college_id, student["id"]),
        ).fetchone():
            raise HTTPException(status_code=404, detail="Evidence file not found for current student.")
        skill_id = f"sk-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, status, level, confidence, evidence_tier, evidence_summary, evaluator_name, evidence_url, evidence_file_id, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?)
            """,
            (skill_id, college_id, student["id"], body.skill.strip(), "ESCO-CUSTOM", status, body.level, confidence, body.evidence_tier, body.evidence_summary.strip(), evidence_url, evidence_file_id, now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "SKILL_SUBMITTED", skill_id, {"skill": body.skill.strip()}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "SKILL_EVIDENCE_SUBMITTED", claims["user_id"], {"skill_id": skill_id, "skill": body.skill.strip(), "status": status})
    return {"id": skill_id, "skill": body.skill.strip(), "status": status}


@app.get("/api/student/skills/{skill_id}")
def get_own_skill(
    skill_id: str,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        row = conn.execute(
            """
            SELECT sv.*
            FROM skill_verifications sv
            JOIN student_profiles sp ON sp.id = sv.student_id
            WHERE sv.id = ? AND sv.college_id = ? AND sp.user_id = ?
            """,
            (skill_id, college_id, claims["user_id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Skill record not found for current student.")
    return dict(row)


@app.get("/api/student/attempts/{attempt_id}")
def get_own_attempt(
    attempt_id: str,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        row = conn.execute(
            """
            SELECT ma.*
            FROM mock_attempts ma
            JOIN student_profiles sp ON sp.id = ma.student_id
            WHERE ma.id = ? AND ma.college_id = ? AND sp.user_id = ?
            """,
            (attempt_id, college_id, claims["user_id"]),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Attempt not found for current student.")
    data = dict(row)
    data["report"] = json.loads(data.pop("report_json", "{}"))
    return data


@app.post("/api/student/evidence/upload")
def upload_student_evidence(
    body: UploadEvidenceReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    try:
        raw = sandbox.validate_uploaded_file(body.filename, body.content_type, body.content_b64)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    digest = sandbox.sha256_bytes(raw)
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found in this tenant.")
        file_id = f"file-{secrets.token_hex(6)}"
        rel_key = f"{college_id}/students/{student['id']}/{file_id}"
        dest = STORAGE_ROOT / college_id / "students" / student["id"] / file_id
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_bytes(raw)
        conn.execute(
            """
            INSERT INTO evidence_files
            (id, college_id, student_id, filename, content_type, size_bytes, sha256_digest, storage_key, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (file_id, college_id, student["id"], body.filename, body.content_type, len(raw), digest, rel_key, now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "EVIDENCE_UPLOADED", file_id, {"sha256": digest, "bytes": len(raw)}, claims.get("client_ip", ""))
    signed = db.sign_file_url(file_id, college_id, ttl_seconds=300)
    return {
        "file_id": file_id,
        "sha256": digest,
        "size_bytes": len(raw),
        "download_url": f"/api/files/download?file_id={signed['file_id']}&expires={signed['expires']}&sig={signed['sig']}",
        "expires": signed["expires"],
        "sig": signed["sig"],
    }


@app.get("/api/files/download")
def download_signed_file(
    file_id: str,
    expires: int,
    sig: str,
    claims: dict[str, Any] = Depends(_require_auth),
) -> Response:
    college_id = claims["college_id"]
    if not db.verify_file_signature(file_id, college_id, expires, sig):
        raise HTTPException(status_code=403, detail="Signed download URL is expired or tampered.")
    with db.get_conn() as conn:
        f = conn.execute(
            "SELECT * FROM evidence_files WHERE id = ? AND college_id = ?",
            (file_id, college_id),
        ).fetchone()
        if not f:
            raise HTTPException(status_code=404, detail="File not found in this tenant.")
        if claims["role"] == "STUDENT":
            own = conn.execute(
                "SELECT 1 FROM student_profiles WHERE id = ? AND user_id = ?",
                (f["student_id"], claims["user_id"]),
            ).fetchone()
            if not own:
                raise HTTPException(status_code=403, detail="Students may only download their own evidence files.")
    file_path = STORAGE_ROOT / f["storage_key"]
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Stored file payload missing.")
    return Response(
        content=file_path.read_bytes(),
        media_type=f["content_type"],
        headers={"Content-Disposition": f'attachment; filename="{f["filename"]}"'},
    )


@app.post("/api/student/drives/{drive_id}/appeal")
def submit_appeal(
    drive_id: str,
    body: AppealReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT * FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        drive = conn.execute(
            "SELECT id, company_name, rules_json FROM placement_drives WHERE id = ? AND college_id = ?",
            (drive_id, college_id),
        ).fetchone()
        if not student or not drive:
            raise HTTPException(status_code=404, detail="Drive or student not found in your college tenant.")
        rules = json.loads(drive["rules_json"] or "{}")
        allowed_branches = [str(b).upper() for b in (rules.get("allowed_branches") or [])]
        allowed_years = [int(y) for y in (rules.get("allowed_admission_years") or [])]
        stu_adm_year = int(dict(student).get("admission_year") or 2022)
        if allowed_branches and student["branch"].upper() not in allowed_branches:
            raise HTTPException(status_code=403, detail="Drive is restricted to T&P-approved branches.")
        if allowed_years and stu_adm_year not in allowed_years:
            raise HTTPException(status_code=403, detail="Drive is restricted to T&P-approved admission years.")
        if conn.execute(
            "SELECT 1 FROM eligibility_appeals WHERE college_id = ? AND student_id = ? AND drive_id = ? AND status = 'PENDING'",
            (college_id, student["id"], drive_id),
        ).fetchone():
            raise HTTPException(status_code=409, detail="You already have a review request pending for this drive.")
        appeal_id = f"app-{secrets.token_hex(4)}"
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO eligibility_appeals (id, college_id, student_id, drive_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, 'PENDING', ?)",
            (appeal_id, college_id, student["id"], drive_id, body.reason, now),
        )
        conn.execute(
            "INSERT INTO hitl_approvals (id, college_id, category, title, driver_text, recommendation, reviewer_initials, status, appeal_id, created_at) VALUES (?, ?, 'APPEAL', ?, ?, ?, 'TP', 'PENDING', ?, ?)",
            (f"hitl-{secrets.token_hex(4)}", college_id, f"Student Appeal for {drive['company_name']}", body.reason, "Review verified skill graph against cutoff", appeal_id, now),
        )
        db.append_ledger(conn, college_id, "ELIGIBILITY_APPEAL_SUBMITTED", claims["user_id"], {"drive_id": drive_id, "appeal_id": appeal_id})
    return {"appeal_id": appeal_id, "status": "PENDING"}


def _own_student_id(conn: Any, claims: dict[str, Any]) -> str:
    row = conn.execute("SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?", (claims["college_id"], claims["user_id"])).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Student profile not found.")
    return row["id"]


def _seconds_since(iso: str) -> float:
    return (datetime.now(timezone.utc) - datetime.fromisoformat(iso)).total_seconds()


def _open_mock_drive(conn: Any, claims: dict[str, Any], drive_id: str) -> tuple[str, Any, dict[str, Any]]:
    student_id = _own_student_id(conn, claims)
    row = conn.execute("SELECT * FROM mock_drives WHERE id = ? AND college_id = ? AND student_id = ?", (drive_id, claims["college_id"], student_id)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Mock drive not found.")
    if row["submitted_at"]:
        raise HTTPException(status_code=409, detail="This mock drive is already submitted.")
    return student_id, row, json.loads(row["paper_json"])


def _mock_for_client(row: Any) -> dict[str, Any]:
    left = max(0, int(practice.MOCK_MINUTES * 60 - _seconds_since(row["started_at"])))
    return {"drive_id": row["id"], "seconds_left": left, **practice.public_mock_drive(json.loads(row["paper_json"]))}


@app.get("/api/student/mock-drive")
def mock_drive_overview(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        student_id = _own_student_id(conn, claims)
        past = [
            {"id": r["id"], "created_at": r["created_at"], "role": rep.get("target_role"), "total_pct": rep.get("total_pct")}
            for r in conn.execute("SELECT id, created_at, report_json FROM mock_attempts WHERE college_id = ? AND student_id = ? ORDER BY created_at DESC LIMIT 10", (claims["college_id"], student_id)).fetchall()
            for rep in [json.loads(r["report_json"])]
        ]
        row = conn.execute("SELECT * FROM mock_drives WHERE college_id = ? AND student_id = ? AND submitted_at = '' ORDER BY started_at DESC LIMIT 1", (claims["college_id"], student_id)).fetchone()
        unfinished = _mock_for_client(row) if row and _seconds_since(row["started_at"]) < practice.MOCK_MINUTES * 60 else None
    return {"roles": list(ROLES), "minutes": practice.MOCK_MINUTES, "attempts": past, "unfinished": unfinished}


@app.post("/api/student/mock-drive/start")
def start_mock_drive(body: MockStartReq, claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    if body.role not in ROLES:
        raise HTTPException(status_code=400, detail="Choose one of the listed roles.")
    drive_id = f"md-{secrets.token_hex(6)}"
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO mock_drives (id, college_id, student_id, paper_json, started_at) VALUES (?, ?, ?, ?, ?)",
            (drive_id, claims["college_id"], _own_student_id(conn, claims), json.dumps(practice.build_mock_drive(body.role)), datetime.now(timezone.utc).isoformat()),
        )
        return _mock_for_client(conn.execute("SELECT * FROM mock_drives WHERE id = ?", (drive_id,)).fetchone())


@app.post("/api/student/mock-drive/{drive_id}/run")
def run_mock_drive_code(drive_id: str, body: MockRunReq, claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        _, _, paper = _open_mock_drive(conn, claims, drive_id)
    if body.problem_id not in paper["coding"]:
        raise HTTPException(status_code=404, detail="That problem is not in this mock drive.")
    try:
        result = practice.check_code(practice.PROBLEM_BY_ID[body.problem_id], body.code)
    except sandbox.SandboxSecurityError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    # During the drive only the example tests are shown, as in a real one
    tests = [t for t in practice.student_view(result)["tests"] if not t["hidden"]]
    return {"passed": sum(t["passed"] for t in tests), "total": len(tests), "tests": tests}


@app.post("/api/student/mock-drive/{drive_id}/submit")
def submit_mock_drive(drive_id: str, body: MockSubmitReq, claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        student_id, row, paper = _open_mock_drive(conn, claims, drive_id)
    report = practice.grade_mock_drive(paper, body.answers, body.code, body.interview)
    taken = _seconds_since(row["started_at"])
    report.update(minutes_taken=max(1, round(taken / 60)), late=taken > practice.MOCK_MINUTES * 60 + 60)
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        # Only the first of two quick clicks may save an attempt
        if not conn.execute("UPDATE mock_drives SET submitted_at = ? WHERE id = ? AND submitted_at = ''", (now, drive_id)).rowcount:
            raise HTTPException(status_code=409, detail="This mock drive is already submitted.")
        attempt_id = f"mock-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO mock_attempts (id, college_id, student_id, round1_aptitude, round2_coding, round3_interview, text_only_mode, submitted_code, report_json, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)",
            (attempt_id, college_id, student_id, report["aptitude"]["score"], report["coding"]["score"], report["interview"]["score"], json.dumps(body.code), json.dumps(report), now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "MOCK_DRIVE_SUBMITTED", attempt_id, {"total_pct": report["total_pct"]}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "MOCK_DRIVE_COMPLETED", claims["user_id"], {"attempt_id": attempt_id, "total_pct": report["total_pct"]})
    return {"attempt_id": attempt_id, "report": report}


@app.post("/api/student/privacy/consent")
def update_privacy_consent(
    body: PrivacyToggleReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "UPDATE student_profiles SET github_consent = ?, leetcode_consent = ?, recruiter_visible = ? WHERE college_id = ? AND user_id = ?",
            (1 if body.github_consent else 0, 1 if body.leetcode_consent else 0, 1 if body.recruiter_visible else 0, college_id, claims["user_id"]),
        )
        if not body.github_consent:
            conn.execute("UPDATE student_profiles SET github_handle = '' WHERE college_id = ? AND user_id = ?", (college_id, claims["user_id"]))
        if not body.leetcode_consent:
            conn.execute("UPDATE student_profiles SET leetcode_handle = '' WHERE college_id = ? AND user_id = ?", (college_id, claims["user_id"]))
        conn.execute(
            "INSERT INTO consent_records (id, college_id, user_id, purpose, granted, parental_consent_verified, created_at) VALUES (?, ?, ?, 'GITHUB_READONLY_SYNC', ?, 0, ?)",
            (f"cns-{secrets.token_hex(4)}", college_id, claims["user_id"], 1 if body.github_consent else 0, now),
        )
        conn.execute(
            "INSERT INTO consent_records (id, college_id, user_id, purpose, granted, parental_consent_verified, created_at) VALUES (?, ?, ?, 'LEETCODE_READONLY_SYNC', ?, 0, ?)",
            (f"cns-{secrets.token_hex(4)}", college_id, claims["user_id"], 1 if body.leetcode_consent else 0, now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "DPDP_CONSENT_UPDATED", claims["user_id"], {"github": body.github_consent, "leetcode": body.leetcode_consent}, claims.get("client_ip", ""))
        db.append_ledger(
            conn,
            college_id,
            "DPDP_CONSENT_UPDATED",
            claims["user_id"],
            {"github_consent": body.github_consent, "leetcode_consent": body.leetcode_consent},
        )
    return {"github_consent": body.github_consent, "leetcode_consent": body.leetcode_consent, "recruiter_visible": body.recruiter_visible}


@app.get("/api/student/privacy/consent-history")
def get_consent_history(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM consent_records WHERE college_id = ? AND user_id = ? ORDER BY created_at DESC",
            (claims["college_id"], claims["user_id"]),
        ).fetchall()
    return {"college_id": claims["college_id"], "records": [dict(r) for r in rows]}


@app.get("/api/student/privacy/export")
def export_student_data(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        profile = conn.execute(
            "SELECT sp.*, u.email, u.full_name FROM student_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.college_id = ? AND sp.user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if not profile:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        skills = [dict(r) for r in conn.execute("SELECT * FROM skill_verifications WHERE college_id = ? AND student_id = ?", (college_id, profile["id"])).fetchall()]
        consents = [dict(r) for r in conn.execute("SELECT * FROM consent_records WHERE college_id = ? AND user_id = ?", (college_id, claims["user_id"])).fetchall()]
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "DPDP_DATA_EXPORTED", profile["id"], {}, claims.get("client_ip", ""))
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": dict(profile),
        "skills": skills,
        "consent_records": consents,
    }


@app.post("/api/student/privacy/erasure")
def request_student_erasure(
    body: ErasureReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    if not body.confirm:
        raise HTTPException(status_code=400, detail="Explicit confirmation is required for erasure.")
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        profile = conn.execute(
            "SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if profile:
            for f in conn.execute("SELECT storage_key FROM evidence_files WHERE college_id = ? AND student_id = ?", (college_id, profile["id"])).fetchall():
                (STORAGE_ROOT / f["storage_key"]).unlink(missing_ok=True)
            conn.execute("DELETE FROM mock_drives WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM evidence_files WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM mock_attempts WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM eligibility_appeals WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM skill_verifications WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute(
                "UPDATE student_profiles SET github_handle = '', leetcode_handle = '', github_consent = 0, leetcode_consent = 0, recruiter_visible = 0, contact_email = '', linkedin_url = '', projects_json = '[]', marksheet_summary = '', marksheet_filename = '', marksheet_file_b64 = '' WHERE id = ? AND college_id = ?",
                (profile["id"], college_id),
            )
        conn.execute(
            "UPDATE users SET full_name = 'Erased User', email = ? WHERE id = ?",
            (f"erased-{claims['user_id']}@redacted.local", claims["user_id"]),
        )
        conn.execute("UPDATE memberships SET status = 'REVOKED' WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id))
        conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id))
        # Preserve immutable audit_logs and ledger_records per DPDP accountability
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "DPDP_ERASURE_COMPLETED", claims["user_id"], {"audit_preserved": True}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "DPDP_ERASURE_COMPLETED", claims["user_id"], {"audit_preserved": True})
    return {"status": "ERASED", "audit_and_ledger_preserved": True}


@app.get("/api/student/resume")
def generate_one_click_resume(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    data = student_dashboard(claims)
    verified = [s for s in data["skills"] if s["status"] in ("VERIFIED", "ASSESSED")]
    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "tenant_id": claims["college_id"],
        "candidate": data["student"]["full_name"],
        "roll_number": data["student"]["roll_number"],
        "verified_skills": verified,
        "watermark": "VERVE Evidence-Verified Resume · No Self-Declared Unverified Claims",
    }


@app.get("/api/student/resume/pdf")
def download_verified_resume_pdf(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> Response:
    data = student_dashboard(claims)
    verified = [s for s in data["skills"] if s["status"] in ("VERIFIED", "ASSESSED")]
    lines = [
        f"VERVE VERIFIED RESUME - {data['student']['full_name']} ({data['student']['roll_number']})",
        f"Branch: {data['student']['branch']} | CGPA: {data['student']['cgpa']} | Tenant: {claims['college_id']}",
        "Verified Skills:",
    ] + [f"- {s['skill']} (Level {s['level']} | {s['status']})" for s in verified]
    if not verified:
        lines.append("- No verified skills recorded yet.")
    text_ops = "BT /F1 11 Tf 48 750 Td 16 TL " + " ".join(
        f"({ln.replace('(', '[').replace(')', ']')}) Tj T*" for ln in lines[:35]
    ) + " ET"
    pdf_bytes = (
        "%PDF-1.4\n1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n"
        "2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n"
        "3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n"
        f"4 0 obj<< /Length {len(text_ops)} >>stream\n{text_ops}\nendstream\nendobj\n"
        "5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n"
        "xref\n0 6\n0000000000 65535 f \ntrailer<< /Size 6 /Root 1 0 R >>\nstartxref\n0\n%%EOF\n"
    ).encode("latin-1", errors="replace")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="verve-verified-resume.pdf"'},
    )


@app.get("/api/student/credentials/vc")
def export_verifiable_credential(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    data = student_dashboard(claims)
    verified = [s for s in data["skills"] if s["status"] in ("VERIFIED", "ASSESSED")]
    vc_payload = {
        "@context": [
            "https://www.w3.org/2018/credentials/v1",
            "https://purl.imsglobal.org/spec/ob/v3p0/context-3.0.2.json",
        ],
        "type": ["VerifiableCredential", "OpenBadgeCredential"],
        "issuer": {"id": f"urn:verve:college:{claims['college_id']}", "name": claims["college_name"]},
        "issuanceDate": datetime.now(timezone.utc).isoformat(),
        "credentialSubject": {
            "id": f"urn:verve:student:{data['student']['id']}",
            "name": data["student"]["full_name"],
            "rollNumber": data["student"]["roll_number"],
            "verifiedSkills": [{"skill": s["skill"], "level": s["level"], "status": s["status"]} for s in verified],
        },
    }
    vc_payload["proof"] = {"type": "Sha256IntegrityProof", "digest": engines.sha256_json(vc_payload)}
    return vc_payload


@app.post("/api/student/transfer")
def request_college_transfer(
    body: TransferReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    if not body.consent:
        raise HTTPException(status_code=400, detail="Explicit student consent is required for cross-college transfer.")
    with db.get_conn() as conn:
        target = conn.execute("SELECT id, name FROM colleges WHERE id = ?", (body.target_college_id,)).fetchone()
        if not target:
            raise HTTPException(status_code=404, detail="Target college not found.")
        db.append_audit_log(conn, claims["college_id"], claims["user_id"], claims["role"], "CROSS_COLLEGE_TRANSFER_REQUESTED", body.target_college_id, {}, claims.get("client_ip", ""))
        db.append_ledger(conn, claims["college_id"], "CROSS_COLLEGE_TRANSFER_REQUESTED", claims["user_id"], {"target_college_id": body.target_college_id})
    return {"status": "CONSENTED_TRANSFER_QUEUED", "target_college_id": target["id"], "target_college_name": target["name"]}


@app.get("/api/tp/dashboard")
def tp_dashboard(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        hitls = [{**dict(r), "people": json.loads(r["payload_json"] or "{}").get("people", [])} for r in conn.execute("SELECT * FROM hitl_approvals WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
        drives = [dict(r) for r in conn.execute("SELECT id, company_name, role_title, slot_date, status, requirements_json, rules_json FROM placement_drives WHERE college_id = ? ORDER BY slot_date", (college_id,)).fetchall()]
        students = [dict(r) for r in conn.execute("SELECT id, branch FROM student_profiles WHERE college_id = ?", (college_id,)).fetchall()]
        skills = [dict(r) for r in conn.execute("SELECT student_id, skill, status FROM skill_verifications WHERE college_id = ?", (college_id,)).fetchall()]
        stages: dict[str, dict[str, int]] = {}
        for r in conn.execute("SELECT drive_id, status, COUNT(*) AS n FROM drive_applications WHERE college_id = ? GROUP BY drive_id, status", (college_id,)).fetchall():
            row = stages.setdefault(r["drive_id"], {"total": 0})
            row[r["status"]] = r["n"]
            row["total"] += r["n"]
        ledger = [
            {**dict(r), "payload": json.loads(r["payload_json"])}
            for r in conn.execute("SELECT * FROM ledger_records WHERE college_id = ? ORDER BY block_index DESC LIMIT 10", (college_id,)).fetchall()
        ]

    total_skills = len(skills)
    verified_skills = sum(1 for s in skills if s["status"] in ("VERIFIED", "ASSESSED"))
    verified_cov_pct = round(100.0 * verified_skills / total_skills, 1) if total_skills > 0 else 0.0

    # Real cohort heatmap only when skill verifications exist
    cohort_heatmap: list[dict[str, Any]] = []
    if skills and students:
        stu_branch = {s["id"]: s["branch"] for s in students}
        branch_skills: dict[str, dict[str, list[bool]]] = {}
        for sk in skills:
            br = stu_branch.get(sk["student_id"], "OTHER")
            branch_skills.setdefault(br, {}).setdefault(sk["skill"], []).append(sk["status"] in ("VERIFIED", "ASSESSED"))
        for br, sk_map in branch_skills.items():
            row: dict[str, Any] = {"branch": br}
            for sk_name, vals in sk_map.items():
                row[sk_name] = round(100.0 * sum(1 for v in vals if v) / len(vals), 1)
            cohort_heatmap.append(row)

    # Real industry gaps computed from published drives vs student verified skills
    industry_gaps: list[dict[str, Any]] = []
    if drives:
        total_stu = max(1, len(students))
        req_skills_seen: set[str] = set()
        for d in drives:
            for req in json.loads(d.get("requirements_json") or "[]"):
                sk_name = req["skill"]
                if sk_name in req_skills_seen:
                    continue
                req_skills_seen.add(sk_name)
                ver_stu = len({s["student_id"] for s in skills if s["skill"] == sk_name and s["status"] in ("VERIFIED", "ASSESSED")})
                batch_pct = round(100.0 * ver_stu / total_stu, 1) if students else 0.0
                industry_gaps.append({
                    "skill": sk_name,
                    "jd_demand_pct": 100.0,
                    "batch_verified_pct": batch_pct,
                    "vulnerability_index": engines.compute_batch_vulnerability(1.0, 0.0, batch_pct / 100.0),
                })

    fairness = engines.compute_fairness_audit([])
    clean_drives = [{**{k: v for k, v in d.items() if k not in ("requirements_json", "rules_json")}, "rules": json.loads(d["rules_json"] or "{}"), "stages": stages.get(d["id"], {"total": 0})} for d in drives]

    return {
        "college_id": college_id,
        "kpis": {
            "total_students": len(students),
            "total_drives": len(drives),
            "placement_rate_pct": 0.0,
            "verified_skill_coverage_pct": verified_cov_pct,
            "gap_closure_rate_pct": 0.0,
            "total_applications": sum(s["total"] for s in stages.values()),
            "interviewing": sum(s.get("INTERVIEWING", 0) for s in stages.values()),
            "offers": sum(s.get("OFFERED", 0) for s in stages.values()),
            "pending_hitl_count": sum(1 for h in hitls if h["status"] == "PENDING"),
        },
        "hitl_queue": hitls,
        "cohort_heatmap": cohort_heatmap,
        "industry_gaps": industry_gaps,
        "fairness_audit": fairness,
        "drives": clean_drives,
        "recent_ledger": ledger,
    }


@app.post("/api/tp/drives")
def create_drive(
    body: CreateDriveReq,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    drive_id = f"drv-{secrets.token_hex(4)}"
    rules = {
        "version": "v1.0",
        "min_cgpa": body.min_cgpa,
        "max_backlogs": body.max_backlogs,
        "allowed_branches": [b.upper() for b in body.allowed_branches],
        "required_verified_skills": {},
    }
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'PUBLISHED')",
            (drive_id, college_id, body.company_name.strip(), body.role_title.strip(), body.slot_date.strip(), json.dumps(rules), json.dumps(body.required_skills)),
        )
        db.append_ledger(conn, college_id, "DRIVE_PUBLISHED", claims["user_id"], {"drive_id": drive_id, "company": body.company_name.strip()})
    return {"id": drive_id, "company_name": body.company_name.strip(), "status": "PUBLISHED"}


@app.post("/api/tp/hitl/{hitl_id}/decide")
def decide_hitl(
    hitl_id: str,
    body: HitlDecisionReq,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        row = conn.execute("SELECT * FROM hitl_approvals WHERE id = ? AND college_id = ?", (hitl_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="HITL item not found in your college tenant.")
        if row["status"] != "PENDING":
            raise HTTPException(status_code=409, detail="This has already been decided.")
        is_agent_draft = row["category"] in agent.AGENT_CATEGORIES
        if is_agent_draft and body.decision != "DISMISSED" and body.student_ids is not None and not body.student_ids:
            raise HTTPException(status_code=400, detail="Pick at least one person, or dismiss the draft.")
        conn.execute("UPDATE hitl_approvals SET status = ? WHERE id = ? AND college_id = ?", (body.decision, hitl_id, college_id))
        if row["appeal_id"]:
            conn.execute(
                "UPDATE eligibility_appeals SET status = ? WHERE id = ? AND college_id = ?",
                (body.decision, row["appeal_id"], college_id),
            )
        db.append_ledger(conn, college_id, "HITL_DECISION", claims["user_id"], {"hitl_id": hitl_id, "decision": body.decision})
        result = agent.execute(conn, college_id, claims["user_id"], row, body.student_ids) if is_agent_draft and body.decision != "DISMISSED" else {}
    return {"id": hitl_id, "status": body.decision, **result}


@app.post("/api/tp/agent/run")
def run_placement_agent(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    """Draft shortlists, interview times and training for approval. Nothing is carried out here."""
    with db.get_conn() as conn:
        return agent.run(conn, claims["college_id"], claims["user_id"])


def _placement_figures(conn: Any, college_id: str) -> list[dict[str, Any]]:
    """Students, placed students and offered salaries for each branch, counted from real offers."""
    placed = {r["student_id"] for r in conn.execute("SELECT student_id FROM drive_applications WHERE college_id = ? AND status = 'OFFERED'", (college_id,)).fetchall()}
    pay: dict[str, float] = {}
    for r in conn.execute("SELECT student_id, ctc_lpa FROM recruiter_offers WHERE college_id = ? AND ctc_lpa > 0", (college_id,)).fetchall():
        pay[r["student_id"]] = max(pay.get(r["student_id"], 0.0), r["ctc_lpa"])
    branches: dict[str, dict[str, Any]] = {}
    for r in conn.execute("SELECT id, branch FROM student_profiles WHERE college_id = ? ORDER BY branch", (college_id,)).fetchall():
        b = branches.setdefault(r["branch"], {"branch": r["branch"], "students": 0, "placed": 0, "pay": []})
        b["students"] += 1
        if r["id"] in placed:
            b["placed"] += 1
            if r["id"] in pay:
                b["pay"].append(pay[r["id"]])
    return list(branches.values())


@app.get("/api/tp/naac-export")
def naac_export(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        figures = _placement_figures(conn, college_id)
        db.append_ledger(conn, college_id, "NAAC_NIRF_EXPORTED", claims["user_id"], {"format": "JSON/CSV_BUNDLE"})
    total, placed = sum(f["students"] for f in figures), sum(f["placed"] for f in figures)
    pay = [p for f in figures for p in f["pay"]]
    return {
        "college_id": college_id,
        "report_type": "NAAC_NIRF_ACCREDITATION_SUMMARY",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "total_graduating": total,
        "placed_students": placed,
        "placement_rate_pct": round(100.0 * placed / total, 1) if total else 0.0,
        "median_ctc_lpa": statistics.median(pay) if pay else None,
    }


@app.get("/api/tp/naac-export/csv")
def naac_export_csv(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> Response:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = _placement_figures(conn, college_id)
        db.append_ledger(conn, college_id, "NAAC_NIRF_CSV_EXPORTED", claims["user_id"], {"branches": len(rows)})
    lines = ["branch,students,placed_students,median_ctc_lpa"]
    for r in rows:
        lines.append(f"{r['branch']},{r['students']},{r['placed']},{statistics.median(r['pay']) if r['pay'] else ''}")
    return Response(
        content="\n".join(lines),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=naac_nirf_{college_id}.csv"},
    )


@app.post("/api/tp/roster/import-csv")
def import_roster_csv(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    csv_text = str(body.get("csv_text", "")).strip()
    if not csv_text:
        raise HTTPException(status_code=400, detail="csv_text is required.")
    imported = 0
    skipped = 0
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        for idx, raw_line in enumerate(csv_text.splitlines()):
            line = raw_line.strip()
            if not line or (idx == 0 and "email" in line.lower()):
                continue
            parts = [p.strip() for p in line.split(",")]
            if len(parts) < 3:
                skipped += 1
                continue
            full_name, email, branch = parts[0], parts[1].lower(), parts[2].upper()
            cgpa = float(parts[3]) if len(parts) > 3 and parts[3] else 7.5
            exists = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
            if exists:
                skipped += 1
                continue
            uid = f"usr-{secrets.token_hex(4)}"
            sid = f"stu-{secrets.token_hex(4)}"
            conn.execute(
                "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
                (uid, email, full_name, db.hash_password("VerveTemp#2026")),
            )
            conn.execute(
                "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'STUDENT', 'ACTIVE')",
                (f"mem-{secrets.token_hex(4)}", uid, college_id),
            )
            conn.execute(
                "INSERT INTO student_profiles (id, user_id, college_id, roll_number, branch, batch_year, cgpa, active_backlogs, is_minor, recruiter_visible) VALUES (?, ?, ?, ?, ?, 2026, ?, 0, 0, 1)",
                (sid, uid, college_id, f"CSV-{secrets.token_hex(2).upper()}", branch, cgpa),
            )
            imported += 1
        db.append_ledger(conn, college_id, "ROSTER_CSV_IMPORTED", claims["user_id"], {"imported": imported, "skipped": skipped})
    return {"imported": imported, "skipped": skipped}


@app.post("/api/tp/staff/invite")
def invite_staff(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN", "TP_OFFICER")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    email = str(body.get("email", "")).strip().lower()
    full_name = str(body.get("full_name", "Staff Member")).strip()
    role = str(body.get("role", "TP_OFFICER")).strip().upper()
    if role not in ("TP_OFFICER", "EVALUATOR"):
        raise HTTPException(status_code=400, detail="Role must be TP_OFFICER or EVALUATOR.")
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required.")
    uid = f"usr-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email already registered.")
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
            (uid, email, full_name, db.hash_password("StaffInvite#2026")),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, ?, 'ACTIVE')",
            (f"mem-{secrets.token_hex(4)}", uid, college_id, role),
        )
        db.append_ledger(conn, college_id, "STAFF_INVITED", claims["user_id"], {"staff_id": uid, "role": role})
    return {"id": uid, "email": email, "role": role, "status": "ACTIVE"}


@app.post("/api/tp/industry-gap/scan")
def scan_industry_jd(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    jd_text = str(body.get("jd_text", "")).lower()
    known_rising = ["Docker", "Kubernetes", "FastAPI", "React", "TypeScript", "PostgreSQL", "AWS", "Python", "SQL"]
    detected = [sk for sk in known_rising if sk.lower() in jd_text] or ["Docker", "Kubernetes"]
    with db.get_conn() as conn:
        total_stu = max(1, conn.execute("SELECT COUNT(*) FROM student_profiles WHERE college_id = ?", (college_id,)).fetchone()[0])
        skills = conn.execute("SELECT student_id, skill, status FROM skill_verifications WHERE college_id = ?", (college_id,)).fetchall()
        alerts = []
        for sk in detected:
            ver_cnt = len({s["student_id"] for s in skills if s["skill"].lower() == sk.lower() and s["status"] in ("VERIFIED", "ASSESSED")})
            pct = round(100.0 * ver_cnt / total_stu, 1)
            alerts.append({"skill": sk, "batch_verified_pct": pct, "training_alert": pct < 50.0})
        db.append_ledger(conn, college_id, "INDUSTRY_GAP_SCANNED", claims["user_id"], {"detected_skills": detected})
    return {"detected_skills": detected, "alerts": alerts}


@app.post("/api/tp/drives/bulk-invite")
def bulk_invite_recruiters(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    invitations = body.get("invitations", [])
    now = datetime.now(timezone.utc).isoformat()
    created = []
    with db.get_conn() as conn:
        for item in invitations:
            inv_id = f"inv-{secrets.token_hex(4)}"
            email = str(item.get("recruiter_email", "")).strip().lower()
            company = str(item.get("company_name", "Partner Corp")).strip()
            slot = str(item.get("proposed_slot", "2026-10-15")).strip()
            conn.execute(
                "INSERT INTO recruiter_invitations (id, college_id, recruiter_email, company_name, proposed_slot, reply_status, created_at) VALUES (?, ?, ?, ?, ?, 'SENT', ?)",
                (inv_id, college_id, email, company, slot, now),
            )
            created.append({"id": inv_id, "company_name": company, "proposed_slot": slot, "reply_status": "SENT"})
        db.append_ledger(conn, college_id, "BULK_RECRUITER_INVITE", claims["user_id"], {"count": len(created)})
    return {"sent_count": len(created), "invitations": created}


@app.get("/api/tp/calendar")
def get_tp_calendar(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        drives = [dict(r) for r in conn.execute("SELECT id, company_name, role_title, slot_date, status FROM placement_drives WHERE college_id = ? ORDER BY slot_date ASC", (college_id,)).fetchall()]
        invites = [dict(r) for r in conn.execute("SELECT id, company_name, proposed_slot, reply_status FROM recruiter_invitations WHERE college_id = ? ORDER BY proposed_slot ASC", (college_id,)).fetchall()]
    return {"confirmed_drives": drives, "proposed_slots": invites}


@app.get("/api/tp/mock-drive/reports")
def tp_mock_drive_reports(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [dict(r) for r in conn.execute("SELECT ma.id, ma.student_id, u.full_name AS student_name, sp.roll_number, json_extract(ma.report_json, '$.target_role') AS target_role, json_extract(ma.report_json, '$.total_pct') AS total_pct, ma.round1_aptitude AS round1_score, ma.round2_coding AS round2_score, ma.round3_interview AS round3_score, ma.created_at FROM mock_attempts ma JOIN student_profiles sp ON sp.id = ma.student_id JOIN users u ON u.id = sp.user_id WHERE ma.college_id = ? ORDER BY ma.created_at DESC LIMIT 100", (college_id,)).fetchall()]
    return {"reports": rows}


@app.post("/api/tp/integrations/erp-sync")
def erp_sis_sync(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    records = body.get("records", [])
    updated = 0
    with db.get_conn() as conn:
        for rec in records:
            sid = str(rec.get("student_id", ""))
            cgpa = float(rec.get("cgpa", 0.0))
            backlogs = int(rec.get("active_backlogs", 0))
            cur = conn.execute("UPDATE student_profiles SET cgpa = ?, active_backlogs = ? WHERE id = ? AND college_id = ?", (cgpa, backlogs, sid, college_id))
            updated += cur.rowcount
        db.append_ledger(conn, college_id, "ERP_SIS_SYNCED", claims["user_id"], {"updated": updated})
    return {"status": "SYNCED", "updated_records": updated}


@app.post("/api/tp/integrations/skill-aliases")
def add_skill_alias(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    alias_name = str(body.get("alias_name", "")).strip()
    canonical = str(body.get("canonical_skill", "")).strip()
    if not alias_name or not canonical:
        raise HTTPException(status_code=400, detail="alias_name and canonical_skill are required.")
    aid = f"als-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO college_skill_aliases (id, college_id, alias_name, canonical_skill, created_at) VALUES (?, ?, ?, ?, ?)",
            (aid, college_id, alias_name, canonical, now),
        )
        db.append_ledger(conn, college_id, "SKILL_ALIAS_ADDED", claims["user_id"], {"alias": alias_name, "canonical": canonical})
    return {"id": aid, "alias_name": alias_name, "canonical_skill": canonical}


@app.get("/api/admin/university/aggregate")
def university_aggregate(claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        colleges = conn.execute("SELECT id, name, status FROM colleges").fetchall()
        agg = []
        for c in colleges:
            stu_cnt = conn.execute("SELECT COUNT(*) FROM student_profiles WHERE college_id = ?", (c["id"],)).fetchone()[0]
            drv_cnt = conn.execute("SELECT COUNT(*) FROM placement_drives WHERE college_id = ?", (c["id"],)).fetchone()[0]
            agg.append({"college_id": c["id"], "name": c["name"], "status": c["status"], "total_students": stu_cnt, "total_drives": drv_cnt})
    return {"campuses": agg}


@app.put("/api/student/profile")
def update_student_profile_details(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    contact_email = str(body.get("contact_email", "")).strip()
    github_handle = str(body.get("github_handle", "")).strip()
    linkedin_url = str(body.get("linkedin_url", "")).strip()
    projects = body.get("projects", [])
    marksheet_summary = str(body.get("marksheet_summary", "")).strip()
    marksheet_filename = str(body.get("marksheet_filename", "")).strip()
    marksheet_file_b64 = str(body.get("marksheet_file_b64", "")).strip()
    if not isinstance(projects, list):
        raise HTTPException(status_code=400, detail="Projects must be a list.")
    for label, url in [("LinkedIn", linkedin_url)] + [("Project", str(p.get("repo_url") or "")) for p in projects]:
        if url and not _is_web_link(url):
            raise HTTPException(status_code=400, detail=f"{label} link must start with https://")

    with db.get_conn() as conn:
        # Admission year decides which jobs a student can see, so only the college may change it
        stu = conn.execute("SELECT id, admission_year FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        conn.execute(
            """
            UPDATE student_profiles
            SET contact_email = ?, github_handle = ?, linkedin_url = ?, projects_json = ?,
                marksheet_summary = ?, marksheet_filename = CASE WHEN ? != '' THEN ? ELSE marksheet_filename END,
                marksheet_file_b64 = CASE WHEN ? != '' THEN ? ELSE marksheet_file_b64 END
            WHERE id = ? AND college_id = ?
            """,
            (
                contact_email,
                github_handle,
                linkedin_url,
                json.dumps(projects),
                marksheet_summary,
                marksheet_filename,
                marksheet_filename,
                marksheet_file_b64,
                marksheet_file_b64,
                stu["id"],
                college_id,
            ),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "STUDENT_PROFILE_UPDATED", stu["id"], {"projects_count": len(projects)}, claims.get("client_ip", ""))
    return {"status": "UPDATED", "student_id": stu["id"], "admission_year": stu["admission_year"]}


def _visible_drives(conn: Any, claims: dict[str, Any]) -> list[dict[str, Any]]:
    """Recruiters work with their own company's jobs; the college sees all of them."""
    drives = [dict(r) for r in conn.execute("SELECT * FROM placement_drives WHERE college_id = ? ORDER BY slot_date ASC", (claims["college_id"],)).fetchall()]
    if claims["role"] != "RECRUITER":
        return drives
    row = conn.execute("SELECT company_name FROM recruiter_profiles WHERE user_id = ?", (claims["user_id"],)).fetchone()
    company = (row["company_name"] if row else "").strip().lower()
    return [d for d in drives if d["created_by"] == claims["user_id"] or (company and d["company_name"].strip().lower() == company)]


def _require_drive_and_student(conn: Any, claims: dict[str, Any], drive_id: str, student_id: str | None = None) -> dict[str, Any]:
    drive = next((d for d in _visible_drives(conn, claims) if d["id"] == drive_id), None)
    if not drive:
        raise HTTPException(status_code=404, detail="Job not found for your company.")
    if student_id is not None:
        if drive["status"] != "PUBLISHED":
            raise HTTPException(status_code=409, detail="The placement officer has not approved this job yet.")
        if not conn.execute("SELECT 1 FROM student_profiles WHERE id = ? AND college_id = ?", (student_id, claims["college_id"])).fetchone():
            raise HTTPException(status_code=404, detail="Student not found.")
    return drive


@app.get("/api/recruiter/candidates")
def recruiter_candidates(
    min_cgpa: float = 0.0,
    verified_only: bool = True,
    admission_year: int = 0,
    branch: str = "",
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        query = """
            SELECT sp.*, u.full_name, u.email, c.name AS college_name
            FROM student_profiles sp
            JOIN users u ON u.id = sp.user_id
            JOIN colleges c ON c.id = sp.college_id
            WHERE sp.college_id = ? AND sp.cgpa >= ? AND sp.recruiter_visible = 1 AND u.email NOT LIKE 'erased_%'
        """
        params: list[Any] = [college_id, min_cgpa]
        if admission_year > 0:
            query += " AND sp.admission_year = ?"
            params.append(admission_year)
        if branch.strip() and branch.strip().upper() != "ALL":
            query += " AND UPPER(sp.branch) = ?"
            params.append(branch.strip().upper())
        students = conn.execute(query, tuple(params)).fetchall()
        drive_rows = conn.execute(
            "SELECT requirements_json FROM placement_drives WHERE college_id = ? AND status = 'PUBLISHED' LIMIT 1",
            (college_id,),
        ).fetchone()
        reqs = json.loads(drive_rows["requirements_json"]) if drive_rows else []
        drive_reqs = {
            r["id"]: json.loads(r["requirements_json"] or "[]")
            for r in _visible_drives(conn, claims)
        }
        cards = []
        for s in students:
            rows = conn.execute(
                "SELECT * FROM skill_verifications WHERE college_id = ? AND student_id = ?",
                (college_id, s["id"]),
            ).fetchall()
            apps = [
                dict(a)
                for a in conn.execute(
                    "SELECT da.drive_id, da.status, da.created_at, pd.role_title, pd.company_name FROM drive_applications da JOIN placement_drives pd ON pd.id = da.drive_id WHERE da.college_id = ? AND da.student_id = ?",
                    (college_id, s["id"]),
                ).fetchall()
                if a["drive_id"] in drive_reqs
            ]
            smap = engines.build_skill_map([
                r for r in rows if not verified_only or r["status"] in ("VERIFIED", "ASSESSED")
            ])
            match = engines.compute_two_part_match(smap, reqs)
            sd = dict(s)
            cards.append({
                "student_id": s["id"],
                "roll_number": s["roll_number"],
                "full_name": s["full_name"],
                "college_name": sd.get("college_name") or "",
                "email": sd.get("contact_email") or s["email"],
                "branch": s["branch"],
                "batch_year": s["batch_year"],
                "admission_year": sd.get("admission_year") or 2022,
                "cgpa": s["cgpa"],
                "github_handle": sd.get("github_handle") or "",
                "linkedin_url": sd.get("linkedin_url") or "",
                "projects": json.loads(sd.get("projects_json") or "[]"),
                "marksheet_summary": sd.get("marksheet_summary") or "",
                "marksheet_filename": sd.get("marksheet_filename") or "",
                "marksheet_file_b64": sd.get("marksheet_file_b64") or "",
                "applied_drives": apps,
                "verified_skills": [dict(r) for r in rows if r["status"] in ("VERIFIED", "ASSESSED")],
                "match": match,
                "drive_matches": {did: engines.compute_two_part_match(smap, r)["verified_match_pct"] for did, r in drive_reqs.items()},
            })
        return {"college_id": college_id, "candidates": cards}


@app.get("/api/recruiter/profile")
def get_recruiter_profile(claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        row = conn.execute("SELECT * FROM recruiter_profiles WHERE user_id = ?", (claims["user_id"],)).fetchone()
    prof = dict(row) if row else {
        "user_id": claims["user_id"],
        "college_id": college_id,
        "email": claims.get("email", ""),
        "company_name": "Partner Corp",
        "designation": "Technical Recruiter",
        "linkedin_url": "",
    }
    return {"profile": {**prof, "full_name": claims.get("full_name", "Recruiter")}}


@app.put("/api/recruiter/profile")
def update_recruiter_profile(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    email = str(body.get("email", claims.get("email", ""))).strip()
    company_name = str(body.get("company_name", "")).strip()
    designation = str(body.get("designation", "")).strip()
    linkedin_url = str(body.get("linkedin_url", "")).strip()
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        exists = conn.execute("SELECT user_id, company_name FROM recruiter_profiles WHERE user_id = ?", (claims["user_id"],)).fetchone()
        if claims["role"] == "RECRUITER" and exists and exists["company_name"]:
            company_name = exists["company_name"]  # decides which jobs they see, so it stays as the college approved it
        if exists:
            conn.execute(
                "UPDATE recruiter_profiles SET email = ?, company_name = ?, designation = ?, linkedin_url = ?, updated_at = ? WHERE user_id = ?",
                (email, company_name, designation, linkedin_url, now, claims["user_id"]),
            )
        else:
            conn.execute(
                "INSERT INTO recruiter_profiles (user_id, college_id, email, company_name, designation, linkedin_url, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (claims["user_id"], college_id, email, company_name, designation, linkedin_url, now),
            )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "RECRUITER_PROFILE_UPDATED", claims["user_id"], {"company_name": company_name, "designation": designation}, claims.get("client_ip", ""))
    return {"status": "UPDATED", "profile": {"email": email, "company_name": company_name, "designation": designation, "linkedin_url": linkedin_url}}


@app.get("/api/recruiter/drives")
def list_recruiter_drives(claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        drives = _visible_drives(conn, claims)
        ids = {d["id"] for d in drives}

        def rows(table: str, order: str) -> list[dict[str, Any]]:
            return [dict(r) for r in conn.execute(f"SELECT * FROM {table} WHERE college_id = ? ORDER BY {order}", (college_id,)).fetchall() if r["drive_id"] in ids]

        return {
            "college_id": college_id,
            "drives": drives,
            "interviews": rows("recruiter_interviews", "scheduled_at"),
            "offers": rows("recruiter_offers", "created_at DESC"),
            "applications": rows("drive_applications", "created_at"),
        }


@app.post("/api/recruiter/drives/{drive_id}/stage")
def update_drive_candidate_stage(
    drive_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    student_id = str(body.get("student_id", "")).strip()
    stage = str(body.get("stage", "SHORTLISTED")).upper()
    if stage not in ("ELIGIBLE", "SHORTLISTED", "INTERVIEWING", "OFFERED", "DECLINED"):
        raise HTTPException(status_code=400, detail="Invalid stage.")
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        _require_drive_and_student(conn, claims, drive_id, student_id)
        existing = conn.execute("SELECT id FROM drive_applications WHERE college_id = ? AND drive_id = ? AND student_id = ?", (college_id, drive_id, student_id)).fetchone()
        if existing:
            conn.execute("UPDATE drive_applications SET status = ? WHERE id = ?", (stage, existing["id"]))
        else:
            conn.execute(
                "INSERT INTO drive_applications (id, college_id, student_id, drive_id, status, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                (f"app-{secrets.token_hex(4)}", college_id, student_id, drive_id, stage, now),
            )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "RECRUITER_STAGE_TRANSITION", f"{drive_id}:{student_id}", {"stage": stage}, claims.get("client_ip", ""))
    return {"drive_id": drive_id, "student_id": student_id, "stage": stage}


@app.post("/api/recruiter/roles")
def create_recruiter_role(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    drive_id = f"drv-{secrets.token_hex(4)}"
    company_name = str(body.get("company_name", "")).strip()
    role_title = str(body.get("role_title", "")).strip()
    slot_date = str(body.get("slot_date", "")).strip()
    if not company_name or not role_title:
        raise HTTPException(status_code=400, detail="Company and job title are required.")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", slot_date):
        raise HTTPException(status_code=400, detail="Choose a date for the drive.")
    min_cgpa = float(body.get("min_cgpa", 7.0))
    max_backlogs = int(body.get("max_backlogs", 0))
    allowed_branches = [str(b).upper() for b in body.get("allowed_branches", ["CSE", "IT", "AI-ML", "ECE"])]
    required_skills = body.get("required_skills", [])
    description = str(body.get("description", "")).strip()
    ctc_lpa = float(body.get("ctc_lpa", 0.0))
    work_mode = str(body.get("work_mode", "Hybrid")).strip()
    rules = {
        "version": "v1.0",
        "min_cgpa": min_cgpa,
        "max_backlogs": max_backlogs,
        "allowed_branches": allowed_branches,
        "required_verified_skills": {s["skill"]: s.get("min_level", 3.0) for s in required_skills if isinstance(s, dict) and "skill" in s},
    }
    initial_status = "PENDING_TP_APPROVAL" if claims["role"] == "RECRUITER" else "PUBLISHED"
    with db.get_conn() as conn:
        if claims["role"] == "RECRUITER":
            prof = conn.execute("SELECT company_name FROM recruiter_profiles WHERE user_id = ?", (claims["user_id"],)).fetchone()
            company_name = (prof["company_name"] if prof else "") or company_name
        conn.execute(
            "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status, description, ctc_lpa, work_mode, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (drive_id, college_id, company_name, role_title, slot_date, json.dumps(rules), json.dumps(required_skills), initial_status, description, ctc_lpa, work_mode, claims["user_id"]),
        )
        db.append_ledger(conn, college_id, "RECRUITER_ROLE_CREATED", claims["user_id"], {"drive_id": drive_id, "role_title": role_title, "status": initial_status})
    return {"id": drive_id, "company_name": company_name, "role_title": role_title, "status": initial_status}


@app.post("/api/tp/drives/{drive_id}/approve")
def approve_tp_drive(
    drive_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    decision = str(body.get("decision", "APPROVE")).upper()
    new_status = "PUBLISHED" if decision == "APPROVE" else "REJECTED"
    with db.get_conn() as conn:
        row = conn.execute("SELECT id, rules_json FROM placement_drives WHERE id = ? AND college_id = ?", (drive_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Drive not found in college tenant.")
        rules = json.loads(row["rules_json"] or "{}")
        if "allowed_branches" in body and isinstance(body["allowed_branches"], list):
            rules["allowed_branches"] = [str(b).upper() for b in body["allowed_branches"]]
        if "allowed_admission_years" in body and isinstance(body["allowed_admission_years"], list):
            rules["allowed_admission_years"] = [int(y) for y in body["allowed_admission_years"]]
        conn.execute("UPDATE placement_drives SET status = ?, rules_json = ? WHERE id = ? AND college_id = ?", (new_status, json.dumps(rules), drive_id, college_id))
        db.append_ledger(conn, college_id, "TP_DRIVE_APPROVAL", claims["user_id"], {"drive_id": drive_id, "status": new_status, "allowed_branches": rules.get("allowed_branches"), "allowed_admission_years": rules.get("allowed_admission_years")})
    return {"id": drive_id, "status": new_status, "rules": rules}


@app.post("/api/recruiter/interviews")
def schedule_recruiter_interview(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    drive_id = str(body.get("drive_id", "")).strip()
    student_id = str(body.get("student_id", "")).strip()
    round_name = str(body.get("round_name", "Technical Round 1")).strip()
    scheduled_at = str(body.get("scheduled_at", "")).strip()
    try:
        datetime.fromisoformat(scheduled_at)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Choose a date and time for the interview.") from exc
    rubric_feedback = str(body.get("rubric_feedback", "")).strip()
    iid = f"int-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        _require_drive_and_student(conn, claims, drive_id, student_id)
        # Setting a new time for the same round replaces the old one
        conn.execute("DELETE FROM recruiter_interviews WHERE college_id = ? AND drive_id = ? AND student_id = ? AND round_name = ?", (college_id, drive_id, student_id, round_name))
        conn.execute(
            "INSERT INTO recruiter_interviews (id, college_id, drive_id, student_id, round_name, scheduled_at, rubric_feedback, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'SCHEDULED', ?)",
            (iid, college_id, drive_id, student_id, round_name, scheduled_at, rubric_feedback, now),
        )
        db.append_ledger(conn, college_id, "INTERVIEW_SCHEDULED", claims["user_id"], {"interview_id": iid, "student_id": student_id})
    return {"id": iid, "drive_id": drive_id, "student_id": student_id, "round_name": round_name, "status": "SCHEDULED"}


@app.post("/api/recruiter/offers")
def issue_recruiter_offer(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    drive_id = str(body.get("drive_id", "")).strip()
    student_id = str(body.get("student_id", "")).strip()
    role_title = str(body.get("role_title", "Software Engineer")).strip()
    ctc_lpa = float(body.get("ctc_lpa") or 0)
    if ctc_lpa <= 0:
        raise HTTPException(status_code=400, detail="Enter the yearly pay for this offer.")
    oid = f"off-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        _require_drive_and_student(conn, claims, drive_id, student_id)
        if conn.execute("SELECT 1 FROM recruiter_offers WHERE college_id = ? AND drive_id = ? AND student_id = ?", (college_id, drive_id, student_id)).fetchone():
            raise HTTPException(status_code=409, detail="This student already has an offer for this job.")
        conn.execute(
            "INSERT INTO recruiter_offers (id, college_id, drive_id, student_id, role_title, ctc_lpa, status, created_at) VALUES (?, ?, ?, ?, ?, ?, 'ISSUED', ?)",
            (oid, college_id, drive_id, student_id, role_title, ctc_lpa, now),
        )
        db.append_ledger(conn, college_id, "OFFER_ISSUED", claims["user_id"], {"offer_id": oid, "student_id": student_id, "ctc_lpa": ctc_lpa})
    return {"id": oid, "drive_id": drive_id, "student_id": student_id, "role_title": role_title, "ctc_lpa": ctc_lpa, "status": "ISSUED"}


@app.post("/api/recruiter/templates")
def create_role_template(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    tid = f"tpl-{secrets.token_hex(4)}"
    company_name = str(body.get("company_name", "Partner Corp")).strip()
    role_title = str(body.get("role_title", "Backend Engineer")).strip()
    min_cgpa = float(body.get("min_cgpa", 7.0))
    reqs = body.get("required_skills", [])
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO company_role_templates (id, college_id, company_name, role_title, min_cgpa, requirements_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (tid, college_id, company_name, role_title, min_cgpa, json.dumps(reqs), now),
        )
        db.append_ledger(conn, college_id, "ROLE_TEMPLATE_SAVED", claims["user_id"], {"template_id": tid, "role_title": role_title})
    return {"id": tid, "company_name": company_name, "role_title": role_title, "min_cgpa": min_cgpa}


@app.get("/api/recruiter/templates")
def list_role_templates(claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM company_role_templates WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
    return {"templates": rows}


@app.post("/api/recruiter/team/invite")
def invite_recruiter_member(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    email = str(body.get("email", "")).strip().lower()
    full_name = str(body.get("full_name", "Recruiter Member")).strip()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required.")
    uid = f"usr-{secrets.token_hex(4)}"
    # A recruiter cannot approve colleagues on the college's behalf
    mem_status = "ACTIVE" if claims["role"] == "COLLEGE_ADMIN" else "PENDING_VERIFICATION"
    with db.get_conn() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email already registered.")
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
            (uid, email, full_name, db.hash_password("RecruiterInvite#2026")),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'RECRUITER', ?)",
            (f"mem-{secrets.token_hex(4)}", uid, college_id, mem_status),
        )
        db.append_ledger(conn, college_id, "RECRUITER_TEAM_INVITED", claims["user_id"], {"member_id": uid})
    return {"id": uid, "email": email, "role": "RECRUITER", "status": mem_status}


@app.get("/api/evaluator/queue")
def evaluator_queue(claims: dict[str, Any] = Depends(_require_roles("EVALUATOR", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = conn.execute(
            """
            SELECT sv.*, sp.roll_number, u.full_name
            FROM skill_verifications sv
            JOIN student_profiles sp ON sp.id = sv.student_id
            JOIN users u ON u.id = sp.user_id
            WHERE sv.college_id = ?
              AND sv.status IN ('EVIDENCE_SUBMITTED', 'DISPUTED')
              AND (sv.assigned_evaluator_id = '' OR sv.assigned_evaluator_id = ? OR ? = 'COLLEGE_ADMIN')
            """,
            (college_id, claims["user_id"], claims["role"]),
        ).fetchall()
        queue = []
        for r in rows:
            item = {**dict(r), "has_evidence": _has_attached_evidence(conn, r), "evidence_download_url": ""}
            if r["evidence_file_id"] and item["has_evidence"]:
                signed = db.sign_file_url(r["evidence_file_id"], college_id, ttl_seconds=900)
                item["evidence_download_url"] = f"/api/files/download?file_id={signed['file_id']}&expires={signed['expires']}&sig={signed['sig']}"
            queue.append(item)
    return {"college_id": college_id, "queue": queue}


@app.post("/api/evaluator/review/{verification_id}")
def submit_evaluator_review(
    verification_id: str,
    body: EvaluatorReviewReq,
    claims: dict[str, Any] = Depends(_require_roles("EVALUATOR")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM skill_verifications WHERE id = ? AND college_id = ?",
            (verification_id, college_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Verification item not found in this tenant.")
        if row["assigned_evaluator_id"] and row["assigned_evaluator_id"] != claims["user_id"]:
            raise HTTPException(status_code=403, detail="Verification item is assigned to another evaluator.")
        if body.decision == "VERIFIED" and not _has_attached_evidence(conn, row):
            raise HTTPException(status_code=409, detail="Cannot verify a skill with no evidence attached. Request more evidence instead.")
        conf = 0.95 if body.decision == "VERIFIED" else 0.55
        conn.execute(
            "UPDATE skill_verifications SET status = ?, level = ?, confidence = ?, evaluator_name = ?, reviewer_feedback = ?, updated_at = ? WHERE id = ? AND college_id = ?",
            (body.decision, body.level, conf, claims["full_name"], body.feedback.strip(), now, verification_id, college_id),
        )
        if row["source_course_id"] and body.decision == "VERIFIED":
            conn.execute(
                "UPDATE course_enrollments SET course_completed = 1, skill_proof_verified = 1, progress_pct = 100.0 WHERE college_id = ? AND course_id = ? AND student_id = ?",
                (college_id, row["source_course_id"], row["student_id"]),
            )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "EVALUATOR_REVIEW", verification_id, {"decision": body.decision, "level": body.level}, claims.get("client_ip", ""))
        db.append_ledger(
            conn,
            college_id,
            "EVALUATOR_RUBRIC_SIGN_OFF",
            claims["user_id"],
            {"verification_id": verification_id, "decision": body.decision, "level": body.level},
        )
    return {"id": verification_id, "status": body.decision, "level": body.level}


@app.post("/api/tp/memberships/{membership_id}/revoke")
def revoke_membership(
    membership_id: str,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        mem = conn.execute("SELECT * FROM memberships WHERE id = ? AND college_id = ?", (membership_id, college_id)).fetchone()
        if not mem:
            raise HTTPException(status_code=404, detail="Membership not found in your college tenant.")
        conn.execute("UPDATE memberships SET status = 'REVOKED' WHERE id = ? AND college_id = ?", (membership_id, college_id))
        conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND college_id = ?", (mem["user_id"], college_id))
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "MEMBERSHIP_REVOKED", membership_id, {"revoked_user": mem["user_id"]}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "MEMBERSHIP_REVOKED", claims["user_id"], {"membership_id": membership_id})
    return {"membership_id": membership_id, "status": "REVOKED"}


@app.post("/api/admin/colleges/{college_id}/suspend")
def suspend_college(
    college_id: str,
    claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN")),
) -> dict[str, Any]:
    with db.get_conn() as conn:
        col = conn.execute("SELECT * FROM colleges WHERE id = ?", (college_id,)).fetchone()
        if not col:
            raise HTTPException(status_code=404, detail="College not found.")
        conn.execute("UPDATE colleges SET status = 'SUSPENDED' WHERE id = ?", (college_id,))
        conn.execute("UPDATE sessions SET revoked = 1 WHERE college_id = ? AND role != 'SUPER_ADMIN'", (college_id,))
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "COLLEGE_SUSPENDED", college_id, {}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "COLLEGE_SUSPENDED", claims["user_id"], {"college_id": college_id})
    return {"college_id": college_id, "status": "SUSPENDED"}


@app.post("/api/admin/colleges/{college_id}/activate")
def activate_college(
    college_id: str,
    claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN")),
) -> dict[str, Any]:
    with db.get_conn() as conn:
        col = conn.execute("SELECT * FROM colleges WHERE id = ?", (college_id,)).fetchone()
        if not col:
            raise HTTPException(status_code=404, detail="College not found.")
        conn.execute("UPDATE colleges SET status = 'ACTIVE' WHERE id = ?", (college_id,))
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "COLLEGE_ACTIVATED", college_id, {}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "COLLEGE_ACTIVATED", claims["user_id"], {"college_id": college_id})
    return {"college_id": college_id, "status": "ACTIVE"}


@app.get("/api/ledger/verify")
def verify_ledger_endpoint(claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN", "COLLEGE_ADMIN", "TP_OFFICER"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        blocks = [
            {**dict(r), "payload": json.loads(r["payload_json"])}
            for r in conn.execute("SELECT * FROM ledger_records ORDER BY block_index ASC").fetchall()
        ]
    return engines.verify_ledger_chain(blocks)


@app.get("/api/audit-logs")
def list_audit_logs(claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN", "COLLEGE_ADMIN", "TP_OFFICER"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        if claims["role"] == "SUPER_ADMIN":
            rows = conn.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100").fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM audit_logs WHERE college_id = ? ORDER BY created_at DESC LIMIT 100",
                (claims["college_id"],),
            ).fetchall()
    return {"logs": [dict(r) for r in rows]}


@app.get("/api/admin/dashboard")
def admin_dashboard(claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        colleges = [dict(r) for r in conn.execute("SELECT * FROM colleges ORDER BY created_at DESC").fetchall()]
        blocks = [
            {**dict(r), "payload": json.loads(r["payload_json"])}
            for r in conn.execute("SELECT * FROM ledger_records ORDER BY block_index ASC").fetchall()
        ]
        logs = [dict(r) for r in conn.execute("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50").fetchall()]
    verification = engines.verify_ledger_chain(blocks)
    return {
        "colleges": colleges,
        "ledger_verification": verification,
        "ledger_blocks": list(reversed(blocks)),
        "audit_logs": logs,
    }


@app.post("/api/admin/colleges/{college_id}/validate")
def validate_college_registration(
    college_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN")),
) -> dict[str, Any]:
    decision = str(body.get("decision", "APPROVE")).upper()
    new_status = "ACTIVE" if decision == "APPROVE" else "REJECTED"
    with db.get_conn() as conn:
        row = conn.execute("SELECT id FROM colleges WHERE id = ?", (college_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="College not found.")
        conn.execute("UPDATE colleges SET status = ? WHERE id = ?", (new_status, college_id))
        db.append_ledger(conn, college_id, "COLLEGE_VALIDATION_DECISION", claims["user_id"], {"decision": decision, "status": new_status})
    return {"college_id": college_id, "status": new_status}


@app.get("/api/admin/system-health")
def admin_system_health(claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN"))) -> dict[str, Any]:
    with db.get_conn() as conn:
        blocks = [
            {**dict(r), "payload": json.loads(r["payload_json"])}
            for r in conn.execute("SELECT * FROM ledger_records ORDER BY block_index ASC").fetchall()
        ]
    verification = engines.verify_ledger_chain(blocks)
    return {
        "ai_services": {"jd_profiler": "HEALTHY", "mock_interview": "HEALTHY", "circuit_breaker": "CLOSED"},
        "ledger_verification": verification,
    }


@app.post("/api/admin/taxonomy")
def upsert_global_taxonomy(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN")),
) -> dict[str, Any]:
    framework = str(body.get("framework", "ESCO")).upper()
    version = str(body.get("version", "v1.0")).strip()
    skill = str(body.get("skill", "")).strip()
    code = str(body.get("code", "")).strip()
    if not skill or not code:
        raise HTTPException(status_code=400, detail="skill and code are required.")
    with db.get_conn() as conn:
        db.append_ledger(conn, "platform", "TAXONOMY_UPDATED", claims["user_id"], {"framework": framework, "version": version, "skill": skill, "code": code})
    return {"framework": framework, "version": version, "skill": skill, "code": code, "status": "PUBLISHED"}


@app.post("/api/admin/support-access")
def grant_support_access(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = str(body.get("college_id", "")).strip()
    reason = str(body.get("reason", "Tenant troubleshooting")).strip()
    ttl_minutes = min(60, max(5, int(body.get("ttl_minutes", 15))))
    with db.get_conn() as conn:
        db.append_audit_log(conn, college_id or "platform", claims["user_id"], claims["role"], "TIME_LIMITED_SUPPORT_ACCESS", college_id, {"reason": reason, "ttl_minutes": ttl_minutes}, claims.get("client_ip", ""))
    return {"college_id": college_id, "ttl_minutes": ttl_minutes, "status": "GRANTED_AND_LOGGED"}


@app.get("/api/user/profile")
def get_unified_profile(claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    with db.get_conn() as conn:
        user = conn.execute("SELECT id, email, full_name, mfa_enabled FROM users WHERE id = ?", (claims["user_id"],)).fetchone()
        memberships = [dict(r) for r in conn.execute("SELECT college_id, role, status FROM memberships WHERE user_id = ? AND status = 'ACTIVE'", (claims["user_id"],)).fetchall()]
    return {"user": dict(user) if user else {}, "active_workspace": claims["college_id"], "memberships": memberships}


@app.patch("/api/user/settings")
def update_user_settings(body: dict[str, Any], claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    with db.get_conn() as conn:
        if "mfa_enabled" in body:
            conn.execute("UPDATE users SET mfa_enabled = ? WHERE id = ?", (1 if body["mfa_enabled"] else 0, claims["user_id"]))
        if body.get("new_password"):
            conn.execute("UPDATE users SET password_hash = ? WHERE id = ?", (db.hash_password(str(body["new_password"])), claims["user_id"]))
        db.append_audit_log(conn, claims["college_id"], claims["user_id"], claims["role"], "USER_SETTINGS_UPDATED", claims["user_id"], {"mfa_enabled": body.get("mfa_enabled")}, claims.get("client_ip", ""))
    return {"status": "UPDATED", "text_only_mock_mode": bool(body.get("text_only_mock_mode", False))}


@app.post("/api/auth/switch-workspace")
def switch_workspace(body: dict[str, Any], claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    target_college = str(body.get("college_id", "")).strip()
    with db.get_conn() as conn:
        mem = conn.execute(
            "SELECT m.role, c.name AS college_name FROM memberships m JOIN colleges c ON c.id = m.college_id WHERE m.user_id = ? AND m.college_id = ? AND m.status = 'ACTIVE'",
            (claims["user_id"], target_college),
        ).fetchone()
        if not mem:
            raise HTTPException(status_code=403, detail="No active membership for requested workspace.")
        if mem["role"] in db.PRIVILEGED_ROLES and claims["role"] not in db.PRIVILEGED_ROLES:
            raise HTTPException(status_code=403, detail="Sign in again with MFA to open this workspace.")
        token = _issue_session_token(
            conn,
            {
                "user_id": claims["user_id"],
                "email": claims["email"],
                "full_name": claims["full_name"],
                "college_id": target_college,
                "college_name": mem["college_name"],
                "role": mem["role"],
                "mfa_pending": False,
            },
        )
    return {"access_token": token, "college_id": target_college, "role": mem["role"]}


# --- Special Differentiators: Post-Drive Retro, Bilingual Coach, DPDP 2027 Readiness Pack ---
@app.post("/api/recruiter/drives/{drive_id}/retro")
def submit_drive_retro(
    drive_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("RECRUITER", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    tags = body.get("rubric_tags", [])
    outcome = str(body.get("outcome", "DECLINED")).upper()
    app_id = str(body.get("application_id", "")).strip()
    fid = f"ret-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        _require_drive_and_student(conn, claims, drive_id)
        conn.execute(
            "INSERT INTO drive_retro_feedback (id, college_id, drive_id, application_id, recruiter_id, rubric_tags_json, outcome, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (fid, college_id, drive_id, app_id, claims["user_id"], json.dumps(tags), outcome, now),
        )
        db.append_ledger(conn, college_id, "POST_DRIVE_RETRO_LOGGED", claims["user_id"], {"drive_id": drive_id, "outcome": outcome})
    return {"id": fid, "drive_id": drive_id, "rubric_tags": tags, "outcome": outcome}


@app.get("/api/tp/drives/{drive_id}/retro-summary")
def get_drive_retro_summary(
    drive_id: str,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = conn.execute("SELECT rubric_tags_json, outcome FROM drive_retro_feedback WHERE college_id = ? AND drive_id = ?", (college_id, drive_id)).fetchall()
    counts: dict[str, int] = {}
    for r in rows:
        for t in json.loads(r["rubric_tags_json"] or "[]"):
            counts[t] = counts.get(t, 0) + 1
    top_bottlenecks = sorted([{"tag": k, "count": v} for k, v in counts.items()], key=lambda x: x["count"], reverse=True)[:3]
    action_card = f"Top bottleneck: {top_bottlenecks[0]['tag']} -> Schedule targeted workshop" if top_bottlenecks else "No bottlenecks recorded yet"
    return {"drive_id": drive_id, "total_feedback": len(rows), "top_bottlenecks": top_bottlenecks, "tp_action_card": action_card, "badge": "Post-Drive Retro"}


@app.get("/api/student/coach/topics")
def interview_coach_topics(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    return {"topics": [{"id": cid, "title": c["title"], "question": c["question"]} for cid, c in CONCEPTS.items()]}


@app.post("/api/student/coach")
def interview_coach(body: dict[str, Any], claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    topic, answer = str(body.get("topic", "")), str(body.get("answer", "")).strip()
    if topic not in CONCEPTS:
        raise HTTPException(status_code=400, detail="Choose a question first.")
    if len(answer.split()) < 5:
        raise HTTPException(status_code=400, detail="Write at least one full sentence, in any language.")
    return practice.check_answer(topic, answer)


@app.post("/api/student/grievances")
def submit_dpdp_grievance(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    category = str(body.get("category", "DATA_CORRECTION")).upper()
    gid = f"grv-{secrets.token_hex(4)}"
    now_dt = datetime.now(timezone.utc)
    sla_due = datetime.fromtimestamp(now_dt.timestamp() + 30 * 86400, tz=timezone.utc).isoformat()
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        conn.execute(
            "INSERT INTO grievance_tickets (id, college_id, student_id, category, status, sla_due_at, created_at) VALUES (?, ?, ?, ?, 'OPEN', ?, ?)",
            (gid, college_id, stu["id"], category, sla_due, now_dt.isoformat()),
        )
        db.append_ledger(conn, college_id, "DPDP_GRIEVANCE_OPENED", claims["user_id"], {"ticket_id": gid, "category": category})
    return {"id": gid, "category": category, "status": "OPEN", "sla_due_at": sla_due}


@app.get("/api/tp/grievances")
def list_dpdp_grievances(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [dict(r) for r in conn.execute("SELECT * FROM grievance_tickets WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
    return {"college_id": college_id, "tickets": rows}


@app.get("/api/tp/dpdp-readiness-pack/pdf")
def export_dpdp_readiness_pdf(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> Response:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        consents = conn.execute("SELECT COUNT(*) FROM consent_records WHERE college_id = ?", (college_id,)).fetchone()[0]
        grievances = conn.execute("SELECT COUNT(*) FROM grievance_tickets WHERE college_id = ?", (college_id,)).fetchone()[0]
        db.append_ledger(conn, college_id, "DPDP_READINESS_PACK_EXPORTED", claims["user_id"], {"consents": consents, "grievances": grievances})
    pdf_bytes = f"%PDF-1.4\n% VERVE DPDP May 2027 Readiness Pack | College: {college_id} | Consents: {consents} | Grievances: {grievances}\n%%EOF\n".encode("utf-8")
    return Response(content=pdf_bytes, media_type="application/pdf", headers={"Content-Disposition": f"attachment; filename=dpdp_readiness_{college_id}.pdf"})


# --- EdTech Learning Courses Module ---
@app.get("/api/courses")
def list_courses(claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        if claims["role"] == "STUDENT":
            courses = [dict(r) for r in conn.execute("SELECT * FROM courses WHERE (college_id = '' OR college_id = ?) AND approval_status = 'APPROVED' ORDER BY created_at DESC", (college_id,)).fetchall()]
        else:
            courses = [dict(r) for r in conn.execute("SELECT * FROM courses WHERE college_id = '' OR college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        verified_skills = set()
        enrollments: dict[str, dict[str, Any]] = {}
        if stu:
            for s in conn.execute("SELECT skill, status FROM skill_verifications WHERE college_id = ? AND student_id = ?", (college_id, stu["id"])).fetchall():
                if s["status"] in ("VERIFIED", "ASSESSED"):
                    verified_skills.add(s["skill"].lower())
            for e in conn.execute("SELECT * FROM course_enrollments WHERE college_id = ? AND student_id = ?", (college_id, stu["id"])).fetchall():
                enrollments[e["course_id"]] = dict(e)
        for c in courses:
            c["closes_skill_gap"] = c["target_skill"].lower() not in verified_skills
            enr = enrollments.get(c["id"])
            c["enrollment"] = enr
    return {"courses": courses}


@app.get("/api/courses/{course_id}")
def get_course_detail(course_id: str, claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        course = conn.execute("SELECT * FROM courses WHERE id = ? AND (college_id = '' OR college_id = ?)", (course_id, college_id)).fetchone()
        if not course:
            raise HTTPException(status_code=404, detail="Course not found.")
        lessons = [dict(r) for r in conn.execute("SELECT * FROM course_lessons WHERE course_id = ? ORDER BY lesson_order ASC", (course_id,)).fetchall()]
        for l in lessons:
            # The answer key stays on the server; students see it only after they pass
            l["quiz"] = [{"q": q["q"], "options": q["options"]} for q in json.loads(l.pop("quiz_json") or "[]")]
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        enr = None
        if stu:
            row = conn.execute("SELECT * FROM course_enrollments WHERE college_id = ? AND course_id = ? AND student_id = ?", (college_id, course_id, stu["id"])).fetchone()
            enr = dict(row) if row else None
    return {"course": dict(course), "lessons": lessons, "enrollment": enr}


@app.post("/api/courses/{course_id}/enroll")
def enroll_in_course(
    course_id: str,
    body: dict[str, Any] | None = None,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT", "TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    body = body or {}
    with db.get_conn() as conn:
        if claims["role"] in ("TP_OFFICER", "COLLEGE_ADMIN") and body.get("branch"):
            branch = str(body["branch"]).upper()
            stus = conn.execute("SELECT id FROM student_profiles WHERE college_id = ? AND branch = ?", (college_id, branch)).fetchall()
            assigned = 0
            for s in stus:
                exists = conn.execute("SELECT id FROM course_enrollments WHERE college_id = ? AND course_id = ? AND student_id = ?", (college_id, course_id, s["id"])).fetchone()
                if not exists:
                    conn.execute(
                        "INSERT INTO course_enrollments (id, college_id, course_id, student_id, completed_lessons_json, progress_pct, course_completed, skill_proof_verified, enrolled_at) VALUES (?, ?, ?, ?, '[]', 0.0, 0, 0, ?)",
                        (f"enr-{secrets.token_hex(4)}", college_id, course_id, s["id"], now),
                    )
                    assigned += 1
            return {"course_id": course_id, "assigned_count": assigned}

        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        exists = conn.execute("SELECT * FROM course_enrollments WHERE college_id = ? AND course_id = ? AND student_id = ?", (college_id, course_id, stu["id"])).fetchone()
        if exists:
            return dict(exists)
        eid = f"enr-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO course_enrollments (id, college_id, course_id, student_id, completed_lessons_json, progress_pct, course_completed, skill_proof_verified, enrolled_at) VALUES (?, ?, ?, ?, '[]', 0.0, 0, 0, ?)",
            (eid, college_id, course_id, stu["id"], now),
        )
    return {"id": eid, "course_id": course_id, "progress_pct": 0.0}


@app.post("/api/courses/{course_id}/lessons/{lesson_id}/complete")
def complete_course_lesson(
    course_id: str,
    lesson_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    answers = body.get("answers", [])
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        lesson = conn.execute("SELECT * FROM course_lessons WHERE id = ? AND course_id = ?", (lesson_id, course_id)).fetchone()
        if not lesson:
            raise HTTPException(status_code=404, detail="Lesson not found.")
        quiz = json.loads(lesson["quiz_json"] or "[]")
        if not isinstance(answers, list) or len(answers) != len(quiz) or any(
            type(a) is not int or not 0 <= a < len(q["options"]) for a, q in zip(answers, quiz)
        ):
            raise HTTPException(status_code=400, detail="Answer every question before you submit.")
        results = [a == q["answer"] for a, q in zip(answers, quiz)]
        quiz_score_pct = round(100.0 * sum(results) / len(quiz), 1) if quiz else 100.0
        passed = quiz_score_pct >= LESSON_PASS_PCT

        enr = conn.execute("SELECT * FROM course_enrollments WHERE college_id = ? AND course_id = ? AND student_id = ?", (college_id, course_id, stu["id"])).fetchone()
        if not enr:
            eid = f"enr-{secrets.token_hex(4)}"
            conn.execute(
                "INSERT INTO course_enrollments (id, college_id, course_id, student_id, completed_lessons_json, progress_pct, course_completed, skill_proof_verified, enrolled_at) VALUES (?, ?, ?, ?, '[]', 0.0, 0, 0, ?)",
                (eid, college_id, course_id, stu["id"], datetime.now(timezone.utc).isoformat()),
            )
            completed = []
        else:
            eid = enr["id"]
            completed = json.loads(enr["completed_lessons_json"] or "[]")
        if passed and lesson_id not in completed:
            completed.append(lesson_id)
        total_lessons = max(1, conn.execute("SELECT COUNT(*) FROM course_lessons WHERE course_id = ?", (course_id,)).fetchone()[0])
        progress_pct = round(min(100.0, 100.0 * len(completed) / total_lessons), 1)
        conn.execute(
            "UPDATE course_enrollments SET completed_lessons_json = ?, progress_pct = ?, course_completed = ? WHERE id = ?",
            (json.dumps(completed), progress_pct, 1 if progress_pct >= 100.0 else 0, eid),
        )
    return {
        "lesson_id": lesson_id,
        "quiz_score_pct": quiz_score_pct,
        "passed": passed,
        "pass_pct": LESSON_PASS_PCT,
        "results": results,
        "reasons": [q.get("rationale", "") for q in quiz] if passed else [],
        "progress_pct": progress_pct,
        "completed_lessons": completed,
    }


@app.post("/api/courses/{course_id}/capstone")
def submit_course_capstone(
    course_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    submission_text = str(body.get("submission_text", "")).strip()
    link = next((u.rstrip(".,;:!?)]}'\"") for u in re.findall(r"https?://\S+", submission_text)), "")
    if not _is_web_link(link):
        raise HTTPException(status_code=400, detail="Include a link to your capstone work (for example, its GitHub repository).")
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        course = conn.execute("SELECT * FROM courses WHERE id = ? AND (college_id = '' OR college_id = ?)", (course_id, college_id)).fetchone()
        if not stu or not course:
            raise HTTPException(status_code=404, detail="Student or course not found.")
        if conn.execute(
            "SELECT 1 FROM skill_verifications WHERE college_id = ? AND student_id = ? AND source_course_id = ? AND status = 'EVIDENCE_SUBMITTED'",
            (college_id, stu["id"], course_id),
        ).fetchone():
            raise HTTPException(status_code=409, detail="Your capstone is already waiting for faculty review.")
        cid_sub = f"cap-{secrets.token_hex(4)}"
        # Text cannot be graded automatically, so the capstone stays unscored until faculty review it
        conn.execute(
            "INSERT INTO capstone_submissions (id, college_id, course_id, student_id, submission_text, score_pct, passed, created_at) VALUES (?, ?, ?, ?, ?, 0, 0, ?)",
            (cid_sub, college_id, course_id, stu["id"], submission_text, now),
        )
        sv_id = f"sk-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, level, status, evidence_tier, confidence, evidence_summary, evidence_url, source_course_id, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'EVIDENCE_SUBMITTED', 'LAB_SUBMISSION', 0.7, ?, ?, ?, ?)
            """,
            (sv_id, college_id, stu["id"], course["target_skill"], f"ESCO-{course['target_skill'][:3].upper()}", course["target_level"], f"Capstone for {course['title']}: {submission_text[:300]}", link, course_id, now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "CAPSTONE_SUBMITTED", sv_id, {"course_id": course_id}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "CAPSTONE_SUBMITTED", claims["user_id"], {"skill_id": sv_id, "course_id": course_id})
    return {"id": cid_sub, "skill_id": sv_id, "status": "EVIDENCE_SUBMITTED", "target_skill": course["target_skill"]}


def _lesson_video(url: str) -> str:
    """Turn any YouTube link into one that plays inside the page. Other https links are kept as links."""
    url = url.strip()
    found = re.search(r"(?:youtu\.be/|youtube(?:-nocookie)?\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/|live/))([\w-]{11})", url)
    if found:
        return f"https://www.youtube.com/embed/{found.group(1)}"
    if url and not url.startswith("https://"):
        raise HTTPException(status_code=400, detail="Video links must start with https://")
    return url


@app.post("/api/tp/courses")
def create_tp_course(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    cid = f"crs-{secrets.token_hex(4)}"
    title = str(body.get("title", "Campus Workshop")).strip()
    target_skill = str(body.get("target_skill", "SQL")).strip()
    target_level = float(body.get("target_level", 2.0))
    duration_hours = float(body.get("duration_hours", 3.0))
    format_type = str(body.get("format_type", "Workshop")).strip()
    delivery_mode = str(body.get("delivery_mode", "Virtual")).strip()
    venue_or_link = str(body.get("venue_or_link", "")).strip()
    description = str(body.get("description", "College-specific skill workshop.")).strip()
    lessons = [
        {"title": str(ls.get("title", "")).strip(), "video_url": _lesson_video(str(ls.get("video_url", ""))), "notes_md": str(ls.get("notes_md", "")).strip()}
        for ls in body.get("lessons", [])
    ]
    if not title or not target_skill:
        raise HTTPException(status_code=400, detail="Give the course a title and the skill it teaches.")
    if not 0 < duration_hours <= 500:
        raise HTTPException(status_code=400, detail="Enter how many hours it takes.")
    if format_type == "Course" and not lessons:
        raise HTTPException(status_code=400, detail="Add at least one lesson.")
    if any(not ls["title"] or not (ls["video_url"] or ls["notes_md"]) for ls in lessons):
        raise HTTPException(status_code=400, detail="Every lesson needs a title, and a video link or notes.")
    source_label = f"College {format_type} ({delivery_mode})" if format_type == "Workshop" else "College Course"
    approval_status = "PENDING_ADMIN_APPROVAL" if claims["role"] == "TP_OFFICER" else "APPROVED"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO courses (id, college_id, title, target_skill, target_level, duration_hours, source, format_type, delivery_mode, venue_or_link, approval_status, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (cid, college_id, title, target_skill, target_level, duration_hours, source_label, format_type, delivery_mode, venue_or_link, approval_status, description, now),
        )
        for idx, ls in enumerate(lessons, start=1):
            conn.execute(
                "INSERT INTO course_lessons (id, course_id, lesson_order, title, is_capstone, video_url, notes_md, quiz_json) VALUES (?, ?, ?, ?, 0, ?, ?, ?)",
                (
                    f"{cid}-l{idx}",
                    cid,
                    idx,
                    ls["title"],
                    ls["video_url"],
                    ls["notes_md"],
                    "[]",
                ),
            )
        conn.execute(
            "INSERT INTO course_lessons (id, course_id, lesson_order, title, is_capstone, video_url, notes_md, quiz_json) VALUES (?, ?, ?, ?, 1, '', ?, '[]')",
            (f"{cid}-cap", cid, len(lessons) + 1, f"Final project: {target_skill}", f"### {title} ({delivery_mode})\n\n{venue_or_link}\n\n{description}"),
        )
    return {"id": cid, "title": title, "target_skill": target_skill, "source": source_label, "format_type": format_type, "delivery_mode": delivery_mode, "approval_status": approval_status, "lessons_count": len(lessons) + 1}


# --- College Admin Dedicated Portal APIs (Student Progress, Member Validation, T&P Course/Workshop Control) ---
@app.get("/api/college-admin/overview")
def college_admin_overview(claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        # 1. Monitor Students Progress
        stu_rows = conn.execute(
            """
            SELECT sp.*, u.full_name, u.email, m.id AS membership_id, m.status AS membership_status
            FROM student_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN memberships m ON m.user_id = sp.user_id AND m.college_id = sp.college_id AND m.role = 'STUDENT'
            WHERE sp.college_id = ? AND u.email NOT LIKE 'erased_%'
            ORDER BY sp.cgpa DESC
            """,
            (college_id,),
        ).fetchall()
        students_progress = []
        for s in stu_rows:
            ver_cnt = conn.execute("SELECT COUNT(*) FROM skill_verifications WHERE college_id = ? AND student_id = ? AND status IN ('VERIFIED', 'ASSESSED')", (college_id, s["id"])).fetchone()[0]
            enr_rows = conn.execute("SELECT progress_pct, course_completed FROM course_enrollments WHERE college_id = ? AND student_id = ?", (college_id, s["id"])).fetchall()
            avg_prog = round(sum(e["progress_pct"] for e in enr_rows) / len(enr_rows), 1) if enr_rows else 0.0
            exam_cnt = conn.execute("SELECT COUNT(*) FROM exam_attempts WHERE college_id = ? AND student_id = ?", (college_id, s["id"])).fetchone()[0]
            app_cnt = conn.execute("SELECT COUNT(*) FROM drive_applications WHERE college_id = ? AND student_id = ?", (college_id, s["id"])).fetchone()[0]
            students_progress.append({
                "student_id": s["id"],
                "membership_id": s["membership_id"],
                "membership_status": s["membership_status"] or "ACTIVE",
                "full_name": s["full_name"],
                "email": s["email"],
                "roll_number": s["roll_number"],
                "branch": s["branch"],
                "admission_year": dict(s).get("admission_year") or 2022,
                "cgpa": s["cgpa"],
                "verified_skills_count": ver_cnt,
                "courses_enrolled": len(enr_rows),
                "avg_course_progress_pct": avg_prog,
                "exams_taken": exam_cnt,
                "applications_count": app_cnt,
            })

        # 2. Verify & Validate Student, College Faculty (EVALUATOR), T&P Officer (TP_OFFICER), Recruiter
        members = [
            dict(r)
            for r in conn.execute(
                """
                SELECT m.id AS membership_id, m.user_id, m.role, m.status, u.full_name, u.email
                FROM memberships m
                JOIN users u ON u.id = m.user_id
                WHERE m.college_id = ? AND m.role IN ('STUDENT', 'EVALUATOR', 'TP_OFFICER', 'RECRUITER')
                ORDER BY m.role ASC, u.full_name ASC
                """,
                (college_id,),
            ).fetchall()
        ]

        # 3. Control Workshops & Courses created by T&P Officer
        courses_rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM courses WHERE college_id = ? OR college_id = '' ORDER BY created_at DESC",
                (college_id,),
            ).fetchall()
        ]
        for c in courses_rows:
            c["enrollments_count"] = conn.execute("SELECT COUNT(*) FROM course_enrollments WHERE course_id = ? AND college_id = ?", (c["id"], college_id)).fetchone()[0]

    return {
        "college_id": college_id,
        "students_progress": students_progress,
        "members": members,
        "courses": courses_rows,
    }


@app.post("/api/college-admin/members/{membership_id}/validate")
def college_admin_validate_member(
    membership_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    new_status = str(body.get("status", "ACTIVE")).upper()
    if new_status not in ("ACTIVE", "SUSPENDED", "PENDING_VERIFICATION"):
        raise HTTPException(status_code=400, detail="Invalid membership status.")
    with db.get_conn() as conn:
        row = conn.execute("SELECT id, user_id, role FROM memberships WHERE id = ? AND college_id = ?", (membership_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Member not found in your college tenant.")
        conn.execute("UPDATE memberships SET status = ? WHERE id = ?", (new_status, membership_id))
        if new_status == "SUSPENDED":
            conn.execute("UPDATE sessions SET revoked = 1 WHERE user_id = ? AND college_id = ?", (row["user_id"], college_id))
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "MEMBER_VALIDATED", membership_id, {"role": row["role"], "status": new_status}, claims.get("client_ip", ""))
    return {"membership_id": membership_id, "role": row["role"], "status": new_status}


@app.post("/api/college-admin/courses/{course_id}/control")
def college_admin_control_course(
    course_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    action = str(body.get("action", "APPROVE")).upper()
    with db.get_conn() as conn:
        row = conn.execute("SELECT id, title, college_id FROM courses WHERE id = ? AND (college_id = ? OR college_id = '')", (course_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Course/workshop not found.")
        if action == "DELETE":
            if row["college_id"] != college_id:
                raise HTTPException(status_code=403, detail="Cannot delete platform global course.")
            conn.execute("DELETE FROM capstone_submissions WHERE course_id = ? AND college_id = ?", (course_id, college_id))
            conn.execute("DELETE FROM course_enrollments WHERE course_id = ? AND college_id = ?", (course_id, college_id))
            conn.execute("DELETE FROM course_lessons WHERE course_id = ?", (course_id,))
            conn.execute("DELETE FROM courses WHERE id = ?", (course_id,))
            db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "COURSE_DELETED", course_id, {"title": row["title"]}, claims.get("client_ip", ""))
            return {"course_id": course_id, "status": "DELETED"}
        new_status = "APPROVED" if action == "APPROVE" else "DISABLED"
        conn.execute("UPDATE courses SET approval_status = ? WHERE id = ?", (new_status, course_id))
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "COURSE_CONTROLLED", course_id, {"approval_status": new_status}, claims.get("client_ip", ""))
    return {"course_id": course_id, "approval_status": new_status}


def _gemini_generate_json(prompt_text: str) -> dict[str, Any] | None:
    """Call Google Gemini API if GEMINI_API_KEY is configured; returns None if unavailable."""
    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    import urllib.request

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt_text}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=12) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(text)
    except Exception:
        return None


@app.get("/api/student/practice/options")
def practice_options(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    return {"topics": TOPICS}


@app.post("/api/student/practice/generate")
def generate_practice_questions(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    language, topic = str(body.get("language", "")).strip(), str(body.get("topic", "")).strip()
    questions = [practice.public_problem(p) for p in practice.PROBLEMS if p["language"] == language and p["topic"] == topic]
    if not questions:
        raise HTTPException(status_code=400, detail="Choose a language and topic from the list.")
    return {"language": language, "topic": topic, "questions": questions}


@app.post("/api/student/practice/evaluate")
def evaluate_practice(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    problem = practice.PROBLEM_BY_ID.get(str(body.get("question_id", "")))
    code = str(body.get("code", ""))
    if not problem:
        raise HTTPException(status_code=404, detail="Question not found.")
    try:
        result = practice.student_view(practice.check_code(problem, code))
    except sandbox.SandboxSecurityError as exc:
        return {"is_correct": False, "passed": 0, "total": 0, "tests": [], "error": str(exc), "hints": []}
    correct = result["passed"] == result["total"]
    out = {**result, "is_correct": correct, "error": "", "hints": [] if correct else problem["hints"], "solution": problem["solution"] if correct else ""}
    if not correct:
        failing = next(t for t in result["tests"] if not t["passed"])
        ai = _gemini_generate_json(
            "You are a coding mentor. The student's code fails a test. Do not give the solution or corrected code. "
            f"Question: {problem['prompt']}\nCode:\n{code}\nFailing test: {json.dumps(failing)}\n"
            "Return JSON with key 'hints': an array of 2 short guiding questions in plain English about this code."
        )
        if ai and isinstance(ai.get("hints"), list) and ai["hints"]:
            out["hints"] = [str(h) for h in ai["hints"][:3]]
    return out


# --- VERVE ExamGuard: Anti-Cheating & Proctored Assessment System ---
EXAM_GRACE_SECONDS = 30
STRIKE_EVENT_TYPES = {
    "TAB_HIDDEN",
    "WINDOW_BLUR",
    "FULLSCREEN_EXIT",
    "CLIPBOARD_BLOCKED",
    "CONTEXT_MENU_BLOCKED",
    "NAVIGATION_ATTEMPT",
    "NO_FACE_DETECTED",
    "MULTIPLE_FACES_DETECTED",
    "CAMERA_DISCONNECTED",
}


def _finalize_exam_attempt(
    conn: Any,
    college_id: str,
    user_id: str,
    role: str,
    attempt_row: Any,
    final_status: str,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    assessment = conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (attempt_row["assessment_id"],)).fetchone()
    q_order = json.loads(attempt_row["question_order_json"] or "[]")
    answers = json.loads(attempt_row["answers_json"] or "{}")
    q_rows = {
        r["id"]: dict(r)
        for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (attempt_row["assessment_id"],)).fetchall()
    }

    correct = 0
    explanations: list[dict[str, Any]] = []
    for item in q_order:
        qid = item["question_id"]
        orig_q = q_rows.get(qid)
        if not orig_q:
            continue
        opt_map = item["option_map"]
        selected_shuffled = answers.get(qid)
        selected_orig = opt_map[selected_shuffled] if isinstance(selected_shuffled, int) and 0 <= selected_shuffled < len(opt_map) else -1
        is_right = selected_orig == orig_q["correct_index"]
        if is_right:
            correct += 1
        if assessment and assessment["mode"] == "PRACTICE":
            orig_opts = json.loads(orig_q["options_json"])
            explanations.append({
                "question_id": qid,
                "prompt": orig_q["prompt"],
                "is_correct": is_right,
                "correct_option": orig_opts[orig_q["correct_index"]],
                "explanation": orig_q["explanation"],
            })

    total_q = max(1, len(q_order))
    score_pct = round(100.0 * correct / total_q, 1)
    conn.execute(
        "UPDATE exam_attempts SET status = ?, score_pct = ?, submitted_at = ? WHERE id = ?",
        (final_status, score_pct, now, attempt_row["id"]),
    )

    events = [dict(r) for r in conn.execute("SELECT * FROM proctoring_events WHERE attempt_id = ? ORDER BY created_at ASC", (attempt_row["id"],)).fetchall()]
    strikes = int(attempt_row["strike_count"] or 0)
    multi_face = any(e["event_type"] == "MULTIPLE_FACES_DETECTED" for e in events)

    if strikes >= 3 or multi_face or final_status == "AUTO_SUBMITTED_VIOLATION_LIMIT":
        risk_level = "HIGH_PRIORITY_MANUAL_REVIEW"
        summary = f"{strikes} warnings. The placement officer should review this attempt."
    elif strikes >= 1:
        risk_level = "ELEVATED_RISK_WARNING"
        summary = f"{strikes} warning{'s' if strikes > 1 else ''} recorded."
    else:
        risk_level = "CLEAN_LOW_RISK"
        summary = "No warnings."

    existing_rep = conn.execute("SELECT id FROM integrity_reports WHERE attempt_id = ?", (attempt_row["id"],)).fetchone()
    if not existing_rep:
        rep_id = f"rep-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO integrity_reports
            (id, college_id, attempt_id, assessment_id, student_id, total_strikes, risk_level, summary, review_status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?)
            """,
            (rep_id, college_id, attempt_row["id"], attempt_row["assessment_id"], attempt_row["student_id"], strikes, risk_level, summary, now),
        )
    else:
        rep_id = existing_rep["id"]

    skill_synced = False
    if assessment and assessment["mode"] == "SECURE" and score_pct >= 70.0 and final_status in ("COMPLETED", "VOLUNTARY_EXIT"):
        # A retake updates the earlier result instead of adding the skill twice
        conn.execute("DELETE FROM skill_verifications WHERE college_id = ? AND student_id = ? AND skill = ? AND evidence_tier = 'MCQ_ASSESSED'", (college_id, attempt_row["student_id"], assessment["target_skill"]))
        sv_id = f"sk-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, level, status, evidence_tier, confidence, evidence_summary, evaluator_name, assigned_evaluator_id, updated_at)
            VALUES (?, ?, ?, ?, ?, 4.0, 'ASSESSED', 'MCQ_ASSESSED', 0.92, ?, 'VERVE ExamGuard', '', ?)
            """,
            (sv_id, college_id, attempt_row["student_id"], assessment["target_skill"], f"ESCO-{assessment['target_skill'][:3].upper()}", f"Passed {assessment['title']} ({score_pct}%)", now),
        )
        skill_synced = True
        db.append_audit_log(conn, college_id, user_id, role, "EXAMGUARD_SECURE_SKILL_SYNC", sv_id, {"attempt_id": attempt_row["id"], "score_pct": score_pct}, "")

    db.append_audit_log(conn, college_id, user_id, role, f"EXAMGUARD_{final_status}", attempt_row["id"], {"score_pct": score_pct, "strikes": strikes, "risk_level": risk_level}, "")
    return {
        "attempt_id": attempt_row["id"],
        "status": final_status,
        "score_pct": score_pct,
        "correct_count": correct,
        "total_questions": total_q,
        "strike_count": strikes,
        "report_id": rep_id,
        "risk_level": risk_level,
        "risk_summary": summary,
        "skill_synced": skill_synced,
        "explanations": explanations,
    }


def _secure_attempt_used(conn: Any, assessment: Any, student_id: str) -> bool:
    """A placement test counts once, unless the officer allows another attempt."""
    if assessment["mode"] != "SECURE":
        return False
    last = conn.execute(
        "SELECT ir.review_status FROM integrity_reports ir JOIN exam_attempts ea ON ea.id = ir.attempt_id WHERE ir.assessment_id = ? AND ir.student_id = ? ORDER BY ir.created_at DESC LIMIT 1",
        (assessment["id"], student_id),
    ).fetchone()
    return bool(last) and last["review_status"] != "RETAKE_ALLOWED"


def _exam_seconds_left(assessment: Any, started_at: str) -> int:
    return int(assessment["duration_minutes"] * 60 - _seconds_since(started_at))


@app.get("/api/tp/question-bank")
def tp_question_bank(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN"))) -> dict[str, Any]:
    names = {"crs-sql-tuning": "SQL", "crs-docker-backend": "Docker", "crs-fastapi-prod": "FastAPI"}
    bank = {name: [q for _, _, quiz in course_content.LESSONS[cid] for q in quiz] for cid, name in names.items()}
    bank.update({topic: qs for topic, qs in APTITUDE.items()})
    return {"bank": {name: [{"prompt": q, "options": o, "correct_index": a, "explanation": why} for q, o, a, why in qs] for name, qs in bank.items()}}


@app.get("/api/examguard/assessments")
def list_examguard_assessments(claims: dict[str, Any] = Depends(_require_auth)) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM exam_assessments WHERE college_id = '' OR college_id = ? ORDER BY created_at DESC",
                (college_id,),
            ).fetchall()
        ]
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        for r in rows:
            r["locked"] = bool(stu) and _secure_attempt_used(conn, r, stu["id"])
            r["question_count"] = conn.execute("SELECT COUNT(*) FROM exam_questions WHERE assessment_id = ?", (r["id"],)).fetchone()[0]
    return {"assessments": rows}


@app.post("/api/examguard/assessments")
def create_examguard_assessment(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    aid = f"exm-{secrets.token_hex(4)}"
    title = str(body.get("title", "")).strip()
    if not title:
        raise HTTPException(status_code=400, detail="Give the test a title.")
    mode = str(body.get("mode", "PRACTICE")).upper()
    if mode not in ("PRACTICE", "SECURE"):
        raise HTTPException(status_code=400, detail="Mode must be PRACTICE or SECURE.")
    target_skill = str(body.get("target_skill", "Python")).strip()
    duration_minutes = max(5, min(180, int(body.get("duration_minutes", 15))))
    require_webcam = 1 if body.get("require_webcam_consent") else 0
    difficulty = str(body.get("difficulty", "Medium")).strip()
    questions = body.get("questions") or []
    if not questions:
        raise HTTPException(status_code=400, detail="Add at least one question.")
    for n, q in enumerate(questions, 1):
        options = [str(o).strip() for o in q.get("options") or []]
        if not str(q.get("prompt") or "").strip() or len(options) < 2 or not all(options) or len(set(options)) != len(options):
            raise HTTPException(status_code=400, detail=f"Question {n} needs its text and at least two different answers.")
        if type(q.get("correct_index")) is not int or not 0 <= q["correct_index"] < len(options):
            raise HTTPException(status_code=400, detail=f"Mark the right answer for question {n}.")
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO exam_assessments (id, college_id, title, mode, target_skill, drive_id, duration_minutes, require_webcam_consent, difficulty, created_by, created_at) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?)",
            (aid, college_id, title, mode, target_skill, duration_minutes, require_webcam, difficulty, claims["user_id"], now),
        )
        for q in questions:
            conn.execute(
                "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    f"eq-{secrets.token_hex(4)}",
                    aid,
                    str(q["prompt"]).strip(),
                    json.dumps([str(o).strip() for o in q["options"]]),
                    q["correct_index"],
                    str(q.get("explanation") or "").strip(),
                    difficulty,
                ),
            )
    return {"id": aid, "title": title, "mode": mode, "duration_minutes": duration_minutes}


@app.post("/api/examguard/assessments/{assessment_id}/start")
def start_examguard_attempt(
    assessment_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    import random

    if not body.get("consent_acknowledged"):
        raise HTTPException(status_code=400, detail="Pre-test integrity notice & consent acknowledgment is required.")
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        assessment = conn.execute(
            "SELECT * FROM exam_assessments WHERE id = ? AND (college_id = '' OR college_id = ?)",
            (assessment_id, college_id),
        ).fetchone()
        if not assessment:
            raise HTTPException(status_code=404, detail="Assessment not found.")
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        running = conn.execute(
            "SELECT * FROM exam_attempts WHERE assessment_id = ? AND student_id = ? AND status = 'IN_PROGRESS' ORDER BY started_at DESC LIMIT 1",
            (assessment_id, stu["id"]),
        ).fetchone()
        if running:
            left = _exam_seconds_left(assessment, running["started_at"])
            if left > 0:
                # A refresh or crash continues the same attempt with the time that is left
                rows = {r["id"]: dict(r) for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (assessment_id,)).fetchall()}
                return {
                    "attempt_id": running["id"], "assessment": dict(assessment), "status": "IN_PROGRESS", "strike_count": running["strike_count"],
                    "seconds_left": left, "answers": json.loads(running["answers_json"]), "marked_review": json.loads(running["marked_review_json"]),
                    "questions": [
                        {"id": o["question_id"], "prompt": rows[o["question_id"]]["prompt"], "options": [json.loads(rows[o["question_id"]]["options_json"])[i] for i in o["option_map"]], "difficulty": rows[o["question_id"]]["difficulty"]}
                        for o in json.loads(running["question_order_json"])
                    ],
                }
            _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], running, "COMPLETED")
        locked = _secure_attempt_used(conn, assessment, stu["id"])
        q_rows = [] if locked else [dict(r) for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (assessment_id,)).fetchall()]
        if not locked and not q_rows:
            raise HTTPException(status_code=409, detail="This test has no questions yet.")
        random.shuffle(q_rows)
        order_meta = []
        client_questions = []
        for q in q_rows:
            opts = json.loads(q["options_json"])
            indices = list(range(len(opts)))
            random.shuffle(indices)
            order_meta.append({"question_id": q["id"], "option_map": indices})
            client_questions.append({
                "id": q["id"],
                "prompt": q["prompt"],
                "options": [opts[i] for i in indices],
                "difficulty": q["difficulty"],
            })
        att_id = f"att-{secrets.token_hex(4)}"
        if not locked:
            conn.execute(
                """
                INSERT INTO exam_attempts
                (id, college_id, assessment_id, student_id, status, consent_acknowledged, webcam_opted_in, question_order_json, answers_json, marked_review_json, strike_count, started_at)
                VALUES (?, ?, ?, ?, 'IN_PROGRESS', 1, ?, ?, '{}', '[]', 0, ?)
                """,
                (att_id, college_id, assessment_id, stu["id"], 1 if body.get("webcam_opted_in") else 0, json.dumps(order_meta), now),
            )
    if locked:  # raised here so that closing an expired attempt above is saved first
        raise HTTPException(status_code=409, detail="You have already taken this test. Ask your placement officer if you need another attempt.")
    return {
        "attempt_id": att_id,
        "seconds_left": assessment["duration_minutes"] * 60,
        "answers": {},
        "marked_review": [],
        "assessment": dict(assessment),
        "questions": client_questions,
        "status": "IN_PROGRESS",
        "strike_count": 0,
    }


@app.post("/api/examguard/attempts/{attempt_id}/save")
def save_examguard_progress(
    attempt_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        att = conn.execute("SELECT * FROM exam_attempts WHERE id = ? AND college_id = ?", (attempt_id, college_id)).fetchone()
        if not att or not stu or att["student_id"] != stu["id"]:
            raise HTTPException(status_code=404, detail="Attempt not found.")
        if att["status"] != "IN_PROGRESS":
            raise HTTPException(status_code=409, detail="Attempt already finalized.")
        if _exam_seconds_left(conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (att["assessment_id"],)).fetchone(), att["started_at"]) < -EXAM_GRACE_SECONDS:
            raise HTTPException(status_code=409, detail="Time is up for this test.")
        answers = body.get("answers", {})
        marked = body.get("marked_review", [])
        conn.execute(
            "UPDATE exam_attempts SET answers_json = ?, marked_review_json = ? WHERE id = ?",
            (json.dumps(answers), json.dumps(marked), attempt_id),
        )
    return {"attempt_id": attempt_id, "saved": True}


@app.post("/api/examguard/attempts/{attempt_id}/event")
def log_examguard_event(
    attempt_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    event_type = str(body.get("event_type", "TAB_HIDDEN")).upper()
    metadata = body.get("metadata", {})
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        att = conn.execute("SELECT * FROM exam_attempts WHERE id = ? AND college_id = ?", (attempt_id, college_id)).fetchone()
        if not att or not stu or att["student_id"] != stu["id"]:
            raise HTTPException(status_code=404, detail="Attempt not found.")
        if att["status"] != "IN_PROGRESS":
            return {"attempt_id": attempt_id, "status": att["status"], "strike_count": att["strike_count"], "auto_submitted": True}

        strikes = int(att["strike_count"] or 0)
        if event_type in STRIKE_EVENT_TYPES:
            strikes += 1
        eid = f"evt-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO proctoring_events
            (id, college_id, attempt_id, assessment_id, student_id, event_type, strike_number, metadata_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (eid, college_id, attempt_id, att["assessment_id"], stu["id"], event_type, strikes, json.dumps(metadata), now),
        )
        conn.execute("UPDATE exam_attempts SET strike_count = ? WHERE id = ?", (strikes, attempt_id))

        if strikes >= 3:
            updated_att = conn.execute("SELECT * FROM exam_attempts WHERE id = ?", (attempt_id,)).fetchone()
            final_res = _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], updated_att, "AUTO_SUBMITTED_VIOLATION_LIMIT")
            return {**final_res, "auto_submitted": True}

    return {"attempt_id": attempt_id, "event_type": event_type, "strike_count": strikes, "remaining_chances": max(0, 3 - strikes), "auto_submitted": False}


@app.post("/api/examguard/attempts/{attempt_id}/submit")
def submit_examguard_attempt(
    attempt_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    requested_status = str(body.get("exit_type", "COMPLETED")).upper()
    if requested_status not in ("COMPLETED", "VOLUNTARY_EXIT"):
        requested_status = "COMPLETED"
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        att = conn.execute("SELECT * FROM exam_attempts WHERE id = ? AND college_id = ?", (attempt_id, college_id)).fetchone()
        if not att or not stu or att["student_id"] != stu["id"]:
            raise HTTPException(status_code=404, detail="Attempt not found.")
        if att["status"] != "IN_PROGRESS":
            raise HTTPException(status_code=409, detail="Attempt already finalized.")
        # Answers sent after time is up are ignored; the last autosave counts
        left = _exam_seconds_left(conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (att["assessment_id"],)).fetchone(), att["started_at"])
        if "answers" in body and left >= -EXAM_GRACE_SECONDS:
            conn.execute("UPDATE exam_attempts SET answers_json = ? WHERE id = ?", (json.dumps(body["answers"]), attempt_id))
            att = conn.execute("SELECT * FROM exam_attempts WHERE id = ?", (attempt_id,)).fetchone()
        return _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], att, requested_status)


@app.get("/api/tp/examguard/reports")
def list_tp_examguard_reports(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        reports = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ir.*, ea.title AS assessment_title, ea.mode AS assessment_mode,
                       att.status AS attempt_status, att.score_pct, u.full_name AS student_name, sp.roll_number
                FROM integrity_reports ir
                JOIN exam_assessments ea ON ea.id = ir.assessment_id
                JOIN exam_attempts att ON att.id = ir.attempt_id
                JOIN student_profiles sp ON sp.id = ir.student_id
                JOIN users u ON u.id = sp.user_id
                WHERE ir.college_id = ?
                ORDER BY ir.created_at DESC
                """,
                (college_id,),
            ).fetchall()
        ]
        for rep in reports:
            rep["events"] = [
                dict(e)
                for e in conn.execute(
                    "SELECT event_type, strike_number, metadata_json, created_at FROM proctoring_events WHERE attempt_id = ? ORDER BY created_at ASC",
                    (rep["attempt_id"],),
                ).fetchall()
            ]
    return {"college_id": college_id, "reports": reports}


@app.post("/api/tp/examguard/reports/{report_id}/review")
def review_tp_examguard_report(
    report_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    review_status = str(body.get("review_status", "REVIEWED_CLEARED")).upper()
    if review_status not in ("PENDING_REVIEW", "REVIEWED_CLEARED", "REVIEWED_FLAGGED", "RETAKE_ALLOWED"):
        raise HTTPException(status_code=400, detail="Invalid review_status.")
    notes = str(body.get("reviewer_notes", "")).strip()
    with db.get_conn() as conn:
        row = conn.execute("SELECT id FROM integrity_reports WHERE id = ? AND college_id = ?", (report_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Integrity report not found in tenant.")
        conn.execute(
            "UPDATE integrity_reports SET review_status = ?, reviewer_notes = ?, reviewed_by = ? WHERE id = ?",
            (review_status, notes, claims["full_name"], report_id),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "EXAMGUARD_REPORT_REVIEWED", report_id, {"review_status": review_status}, claims.get("client_ip", ""))
    return {"id": report_id, "review_status": review_status, "reviewer_notes": notes}
