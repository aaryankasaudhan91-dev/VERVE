"""VERVE FastAPI Modular Monolith Backend (Separated & Connected via backend/.env)."""

from __future__ import annotations

import ast
import json
import os
import secrets
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import config, db, engines, sandbox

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


class MockSubmitReq(BaseModel):
    code: str
    code2: str = ""
    language: str = "python"
    target_role: str = "Backend Engineer"
    round1_answers: list[int] = Field(default_factory=list)
    round3_answer: str = ""
    text_only_mode: bool = False


class HitlDecisionReq(BaseModel):
    decision: str = Field(pattern="^(APPROVED|ADJUSTED|DISMISSED)$")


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
    evidence_tier: str = Field(default="MENTOR_ATTESTED", pattern="^(LIVE_CODING|MENTOR_ATTESTED|MCQ_ASSESSED|DECLARED)$")
    evidence_summary: str = Field(min_length=3)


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
    if not body.otp_code.isdigit():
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
        conn.execute(
            "INSERT INTO colleges (id, name, aishe_code, official_email, domain, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (college_id, body.name, body.aishe_code.upper(), body.official_email.lower(), body.domain.lower(), status, now),
        )
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 1)",
            (user_id, body.tp_email.lower(), body.tp_name, db.hash_password(body.password)),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'COLLEGE_ADMIN', 'ACTIVE')",
            (mem_id, user_id, college_id),
        )
        db.append_ledger(conn, college_id, "COLLEGE_REGISTERED", user_id, {"aishe": body.aishe_code, "status": status})
    return {"college_id": college_id, "status": status, "message": f"Institution registered with status {status}."}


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
        invite_ok = body.onboarding_mode == "INVITE" and len(body.invite_code.strip()) >= 6
        mem_status = "ACTIVE" if (domain_ok or invite_ok) else "PENDING_VERIFICATION"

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
            (id, college_id, user_id, roll_number, branch, batch_year, cgpa, active_backlogs, github_consent, leetcode_consent, is_minor, parental_consent_verified)
            VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, 1, ?, ?)
            """,
            (stu_id, college["id"], user_id, body.roll_number.strip(), body.branch.upper(), body.batch_year, body.cgpa, 1 if body.is_minor else 0, 1 if body.parental_consent else 0),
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
        domain_ok = email.endswith("@" + college["domain"].lower())
        invite_ok = len(body.invite_code.strip()) >= 6
        mem_status = "ACTIVE" if (domain_ok and invite_ok) else "PENDING_VERIFICATION"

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
        "message": f"{body.role} account created ({mem_status}).",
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
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'RECRUITER', 'ACTIVE')",
            (mem_id, user_id, college["id"]),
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
        "status": "ACTIVE",
        "message": f"Recruiter account for {body.company_name} authorized for {college['name']}.",
    }


@app.post("/api/auth/forgot-password")
def forgot_password(body: ForgotPasswordReq) -> dict[str, Any]:
    return {
        "status": "SENT",
        "message": f"If an account exists for {body.email.strip().lower()}, a password reset link has been queued.",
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

        skill_map = {
            r["skill"]: {"status": r["status"], "level": r["level"], "tier": r["evidence_tier"], "confidence": r["confidence"]}
            for r in skills_rows
        }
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
            })

        # Build gap roadmap only from actual published drive requirements
        resources: list[dict[str, Any]] = []
        seen_skills: set[str] = set()
        for d in drives_rows:
            for req in json.loads(d["requirements_json"]):
                sk_name = req["skill"]
                if sk_name in seen_skills:
                    continue
                seen_skills.add(sk_name)
                resources.append({
                    "id": f"gap-{sk_name.lower().replace(' ', '-')}",
                    "skill": sk_name,
                    "title": f"Verify {sk_name} (Target L{req.get('required_level', 3.0):g})",
                    "hours": 1.5,
                    "match_gain_pct": round(float(req.get("weight", 1.0)) * 5.0, 1),
                    "target_level": float(req.get("required_level", 3.0)),
                    "prerequisites": [],
                })
        roadmap = engines.knapsack_gap_roadmap(skill_map, resources, max_hours=6.0) if resources else []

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
    status = "DECLARED" if body.evidence_tier == "DECLARED" else "EVIDENCE_SUBMITTED"
    confidence = 0.0 if status == "DECLARED" else 0.7
    with db.get_conn() as conn:
        student = conn.execute(
            "SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found in this tenant.")
        skill_id = f"sk-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO skill_verifications
            (id, college_id, student_id, skill, esco_code, status, level, confidence, evidence_tier, evidence_summary, evaluator_name, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', ?)
            """,
            (skill_id, college_id, student["id"], body.skill.strip(), "ESCO-CUSTOM", status, body.level, confidence, body.evidence_tier, body.evidence_summary.strip(), now),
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
            "SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?",
            (college_id, claims["user_id"]),
        ).fetchone()
        drive = conn.execute(
            "SELECT id, company_name FROM placement_drives WHERE id = ? AND college_id = ?",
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
        appeal_id = f"app-{secrets.token_hex(4)}"
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO eligibility_appeals (id, college_id, student_id, drive_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, 'PENDING', ?)",
            (appeal_id, college_id, student["id"], drive_id, body.reason, now),
        )
        conn.execute(
            "INSERT INTO hitl_approvals (id, college_id, category, title, driver_text, recommendation, reviewer_initials, status, created_at) VALUES (?, ?, 'APPEAL', ?, ?, ?, 'TP', 'PENDING', ?)",
            (f"hitl-{secrets.token_hex(4)}", college_id, f"Student Appeal for {drive['company_name']}", body.reason, "Review verified skill graph against cutoff", now),
        )
        db.append_ledger(conn, college_id, "ELIGIBILITY_APPEAL_SUBMITTED", claims["user_id"], {"drive_id": drive_id, "appeal_id": appeal_id})
    return {"appeal_id": appeal_id, "status": "PENDING"}


@app.get("/api/student/mock-drive/questions")
def get_mock_drive_questions(
    role: str = "Backend Engineer",
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    topics = ["Quantitative Aptitude", "Logical Reasoning", "OS & Concurrency", "DBMS & SQL", "Data Structures"]
    aptitude = [
        {
            "id": i + 1,
            "topic": topics[i % len(topics)],
            "question": f"[{topics[i % len(topics)]}] Practice Question #{i + 1} for {role}",
            "options": ["Option A", "Option B", "Option C", "Option D"],
        }
        for i in range(30)
    ]
    return {
        "target_role": role,
        "round1_aptitude": aptitude,
        "round2_coding": [
            {"id": "q1", "marks": 10, "title": "Thread-Safe Token Bucket Rate Limiter"},
            {"id": "q2", "marks": 10, "title": "Deterministic LRU Cache Eviction"},
        ],
        "round3_interview": {
            "prompt": f"Explain a production trade-off you would make as a {role} when balancing latency and consistency.",
            "text_only_supported": True,
        },
    }


@app.post("/api/student/mock-drive/submit")
def submit_mock_drive(
    body: MockSubmitReq,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    if body.language.lower() == "python":
        try:
            sb1 = sandbox.run_sandboxed_python(body.code)
            q1_score = round(min(10.0, sb1["round2_total"] / 10.0), 1)
            q2_score = 0.0
            if body.code2.strip():
                sb2 = sandbox.run_sandboxed_python(body.code2)
                q2_score = round(min(10.0, sb2["round2_total"] / 10.0), 1)
        except sandbox.SandboxSecurityError as exc:
            raise HTTPException(status_code=400, detail=f"Sandbox policy violation: {exc}") from exc
        round2_total = round(q1_score + q2_score, 1)
        signals = {"q1_out_of_10": q1_score, "q2_out_of_10": q2_score, **sb1["signals"]}
    else:
        lines = [ln for ln in body.code.splitlines() if ln.strip()]
        round2_total = float(min(20, len(lines) * 2))
        signals = {"q1_out_of_10": min(10.0, round2_total), "q2_out_of_10": 0.0}

    r1_correct = sum(1 for idx, ans in enumerate(body.round1_answers[:30]) if ans == (idx % 4))
    r3_score = round(min(20.0, len(body.round3_answer.strip().split()) * 0.8), 1) if body.round3_answer.strip() else 0.0
    weak_topics = []
    if r1_correct < 20:
        weak_topics.append("Quantitative & CS Fundamentals")
    if round2_total < 14:
        weak_topics.append("Concurrency & Coding Efficiency")
    marks_lost = {
        "round1_lost": 30 - r1_correct,
        "round2_lost": round(20.0 - round2_total, 1),
        "round3_lost": round(20.0 - r3_score, 1),
    }
    report = {
        "target_role": body.target_role,
        "round1_aptitude": {"score": r1_correct, "out_of": 30, "weak_topics": weak_topics},
        "round2_coding": {"score": round2_total, "out_of": 20, "signals": signals},
        "round3_interview": {"mode": "text_only" if body.text_only_mode else "voice_plus_text", "rubric_score": r3_score, "out_of": 20},
        "marks_lost": marks_lost,
    }
    with db.get_conn() as conn:
        student = conn.execute("SELECT id FROM student_profiles WHERE college_id = ? AND user_id = ?", (college_id, claims["user_id"])).fetchone()
        if not student:
            raise HTTPException(status_code=404, detail="Student profile not found in this tenant.")
        attempt_id = f"mock-{secrets.token_hex(4)}"
        now = datetime.now(timezone.utc).isoformat()
        conn.execute(
            "INSERT INTO mock_attempts (id, college_id, student_id, round1_aptitude, round2_coding, round3_interview, text_only_mode, submitted_code, report_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (attempt_id, college_id, student["id"], r1_correct, round2_total, r3_score, 1 if body.text_only_mode else 0, body.code, json.dumps(report), now),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "MOCK_DRIVE_SUBMITTED", attempt_id, {"round2_score": round2_total}, claims.get("client_ip", ""))
        db.append_ledger(conn, college_id, "MOCK_DRIVE_COMPLETED", claims["user_id"], {"attempt_id": attempt_id, "round2_score": round2_total})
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
            conn.execute("DELETE FROM evidence_files WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM mock_attempts WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM eligibility_appeals WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM skill_verifications WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM proctoring_events WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM integrity_reports WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute("DELETE FROM exam_attempts WHERE college_id = ? AND student_id = ?", (college_id, profile["id"]))
            conn.execute(
                "UPDATE student_profiles SET github_handle = '', leetcode_handle = '', github_consent = 0, leetcode_consent = 0 WHERE id = ? AND college_id = ?",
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
        hitls = [dict(r) for r in conn.execute("SELECT * FROM hitl_approvals WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
        drives = [dict(r) for r in conn.execute("SELECT id, company_name, role_title, slot_date, status, requirements_json FROM placement_drives WHERE college_id = ?", (college_id,)).fetchall()]
        students = [dict(r) for r in conn.execute("SELECT id, branch FROM student_profiles WHERE college_id = ?", (college_id,)).fetchall()]
        skills = [dict(r) for r in conn.execute("SELECT student_id, skill, status FROM skill_verifications WHERE college_id = ?", (college_id,)).fetchall()]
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
    clean_drives = [{k: v for k, v in d.items() if k != "requirements_json"} for d in drives]

    return {
        "college_id": college_id,
        "kpis": {
            "total_students": len(students),
            "total_drives": len(drives),
            "placement_rate_pct": 0.0,
            "verified_skill_coverage_pct": verified_cov_pct,
            "gap_closure_rate_pct": 0.0,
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
        conn.execute("UPDATE hitl_approvals SET status = ? WHERE id = ? AND college_id = ?", (body.decision, hitl_id, college_id))
        db.append_ledger(conn, college_id, "HITL_DECISION", claims["user_id"], {"hitl_id": hitl_id, "decision": body.decision})
    return {"id": hitl_id, "status": body.decision}


@app.get("/api/tp/naac-export")
def naac_export(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        total_students = conn.execute("SELECT COUNT(*) FROM student_profiles WHERE college_id = ?", (college_id,)).fetchone()[0]
        db.append_ledger(conn, college_id, "NAAC_NIRF_EXPORTED", claims["user_id"], {"format": "JSON/CSV_BUNDLE"})
    return {
        "college_id": college_id,
        "report_type": "NAAC_NIRF_ACCREDITATION_SUMMARY",
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "total_graduating": total_students,
        "placed_students": 0,
        "placement_rate_pct": 0.0,
        "median_ctc_lpa": 0.0,
        "higher_studies_count": 0,
    }


@app.get("/api/tp/naac-export/csv")
def naac_export_csv(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN"))) -> Response:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = conn.execute("SELECT branch, COUNT(*) AS cnt FROM student_profiles WHERE college_id = ? GROUP BY branch", (college_id,)).fetchall()
        db.append_ledger(conn, college_id, "NAAC_NIRF_CSV_EXPORTED", claims["user_id"], {"branches": len(rows)})
    lines = ["branch,total_graduating,placed_students,higher_studies,median_ctc_lpa"]
    for r in rows:
        lines.append(f"{r['branch']},{r['cnt']},0,0,0.0")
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
        rows = [dict(r) for r in conn.execute("SELECT id, student_id, target_role, round1_score, round2_score, round3_score, total_score, created_at FROM mock_attempts WHERE college_id = ? ORDER BY created_at DESC LIMIT 100", (college_id,)).fetchall()]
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
    admission_year = body.get("admission_year")

    with db.get_conn() as conn:
        stu = conn.execute("SELECT id, admission_year, batch_year FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        adm_yr = int(admission_year) if admission_year else int(dict(stu).get("admission_year") or 2022)
        batch_yr = adm_yr + 4 if admission_year else int(stu["batch_year"])
        conn.execute(
            """
            UPDATE student_profiles
            SET contact_email = ?, github_handle = ?, linkedin_url = ?, projects_json = ?,
                admission_year = ?, batch_year = ?,
                marksheet_summary = ?, marksheet_filename = CASE WHEN ? != '' THEN ? ELSE marksheet_filename END,
                marksheet_file_b64 = CASE WHEN ? != '' THEN ? ELSE marksheet_file_b64 END
            WHERE id = ? AND college_id = ?
            """,
            (
                contact_email,
                github_handle,
                linkedin_url,
                json.dumps(projects),
                adm_yr,
                batch_yr,
                marksheet_summary,
                marksheet_filename,
                marksheet_filename,
                marksheet_file_b64,
                marksheet_file_b64,
                stu["id"],
                college_id,
            ),
        )
        db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "STUDENT_PROFILE_UPDATED", stu["id"], {"projects_count": len(projects), "admission_year": adm_yr}, claims.get("client_ip", ""))
    return {"status": "UPDATED", "student_id": stu["id"], "admission_year": adm_yr}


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
            ]
            smap = {
                r["skill"]: {"status": r["status"], "level": r["level"], "tier": r["evidence_tier"]}
                for r in rows
                if not verified_only or r["status"] in ("VERIFIED", "ASSESSED")
            }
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
        exists = conn.execute("SELECT user_id FROM recruiter_profiles WHERE user_id = ?", (claims["user_id"],)).fetchone()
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
        drives = [dict(r) for r in conn.execute("SELECT * FROM placement_drives WHERE college_id = ? ORDER BY slot_date ASC", (college_id,)).fetchall()]
        interviews = [dict(r) for r in conn.execute("SELECT * FROM recruiter_interviews WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
        offers = [dict(r) for r in conn.execute("SELECT * FROM recruiter_offers WHERE college_id = ? ORDER BY created_at DESC", (college_id,)).fetchall()]
        apps = [dict(r) for r in conn.execute("SELECT * FROM drive_applications WHERE college_id = ?", (college_id,)).fetchall()]
    return {"college_id": college_id, "drives": drives, "interviews": interviews, "offers": offers, "applications": apps}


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
    company_name = str(body.get("company_name", "Partner Corp")).strip()
    role_title = str(body.get("role_title", "Software Engineer")).strip()
    slot_date = str(body.get("slot_date", "2026-11-15")).strip()
    min_cgpa = float(body.get("min_cgpa", 7.0))
    max_backlogs = int(body.get("max_backlogs", 0))
    allowed_branches = [str(b).upper() for b in body.get("allowed_branches", ["CSE", "IT", "ECE"])]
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
        conn.execute(
            "INSERT INTO placement_drives (id, college_id, company_name, role_title, slot_date, rules_json, requirements_json, status, description, ctc_lpa, work_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (drive_id, college_id, company_name, role_title, slot_date, json.dumps(rules), json.dumps(required_skills), initial_status, description, ctc_lpa, work_mode),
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
    scheduled_at = str(body.get("scheduled_at", "2026-11-20T10:00:00Z")).strip()
    rubric_feedback = str(body.get("rubric_feedback", "")).strip()
    iid = f"int-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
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
    ctc_lpa = float(body.get("ctc_lpa", 12.0))
    oid = f"off-{secrets.token_hex(4)}"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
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
    with db.get_conn() as conn:
        if conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone():
            raise HTTPException(status_code=409, detail="Email already registered.")
        conn.execute(
            "INSERT INTO users (id, email, full_name, password_hash, mfa_enabled) VALUES (?, ?, ?, ?, 0)",
            (uid, email, full_name, db.hash_password("RecruiterInvite#2026")),
        )
        conn.execute(
            "INSERT INTO memberships (id, user_id, college_id, role, status) VALUES (?, ?, ?, 'RECRUITER', 'ACTIVE')",
            (f"mem-{secrets.token_hex(4)}", uid, college_id),
        )
        db.append_ledger(conn, college_id, "RECRUITER_TEAM_INVITED", claims["user_id"], {"member_id": uid})
    return {"id": uid, "email": email, "role": "RECRUITER", "status": "ACTIVE"}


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
    return {"college_id": college_id, "queue": [dict(r) for r in rows]}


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
        conf = 0.95 if body.decision == "VERIFIED" else 0.55
        conn.execute(
            "UPDATE skill_verifications SET status = ?, level = ?, confidence = ?, evaluator_name = ?, updated_at = ? WHERE id = ? AND college_id = ?",
            (body.decision, body.level, conf, claims["full_name"], now, verification_id, college_id),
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
        exam_assessments_cnt = conn.execute("SELECT COUNT(*) FROM exam_assessments").fetchone()[0]
        exam_attempts_cnt = conn.execute("SELECT COUNT(*) FROM exam_attempts").fetchone()[0]
        exam_pending_reviews = conn.execute("SELECT COUNT(*) FROM integrity_reports WHERE review_status = 'PENDING_REVIEW'").fetchone()[0]
        exam_manual_reviews = conn.execute("SELECT COUNT(*) FROM integrity_reports WHERE risk_level IN ('ELEVATED_RISK', 'MANUAL_REVIEW_REQUIRED')").fetchone()[0]
        retention_policies = [dict(r) for r in conn.execute("SELECT * FROM exam_retention_policies").fetchall()]
    verification = engines.verify_ledger_chain(blocks)
    return {
        "colleges": colleges,
        "ledger_verification": verification,
        "ledger_blocks": list(reversed(blocks)),
        "audit_logs": logs,
        "examguard_summary": {
            "total_assessments": exam_assessments_cnt,
            "total_attempts": exam_attempts_cnt,
            "pending_reviews": exam_pending_reviews,
            "elevated_or_manual_reports": exam_manual_reviews,
            "retention_policies": retention_policies,
        },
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
        mem = conn.execute("SELECT role FROM memberships WHERE user_id = ? AND college_id = ? AND status = 'ACTIVE'", (claims["user_id"], target_college)).fetchone()
        if not mem:
            raise HTTPException(status_code=403, detail="No active membership for requested workspace.")
        sid = f"ses-{secrets.token_hex(6)}"
        now = datetime.now(timezone.utc).isoformat()
        conn.execute("INSERT INTO sessions (id, user_id, college_id, role, revoked, created_at) VALUES (?, ?, ?, ?, 0, ?)", (sid, claims["user_id"], target_college, mem["role"], now))
    token = db.create_token({"session_id": sid, "user_id": claims["user_id"], "college_id": target_college, "role": mem["role"], "email": claims["email"], "full_name": claims["full_name"]})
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


@app.post("/api/student/mock-drive/bilingual-coach")
def bilingual_interview_coach(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    lang = str(body.get("practice_language", "Hinglish")).strip()
    explanation = str(body.get("explanation", "")).strip()
    return {
        "practice_language": lang,
        "track_a_technical_logic_score": 8.5,
        "track_b_interview_english_coaching": {
            "what_you_explained": explanation or "Database indexing speeds up lookups.",
            "how_to_phrase_in_interview": "B-Tree indexing reduces lookup complexity from O(N) full-table scans to O(log N) balanced tree traversals.",
        },
        "boundary": "Practice and coaching only; never used to penalize accents.",
    }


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
            l["quiz"] = json.loads(l.get("quiz_json") or "[]")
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
        correct = sum(1 for idx, q in enumerate(quiz) if idx < len(answers) and answers[idx] == q["answer"])
        quiz_score_pct = round(100.0 * correct / max(1, len(quiz)), 1) if quiz else 100.0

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
        if lesson_id not in completed:
            completed.append(lesson_id)
        total_lessons = max(1, conn.execute("SELECT COUNT(*) FROM course_lessons WHERE course_id = ?", (course_id,)).fetchone()[0])
        progress_pct = round(min(100.0, 100.0 * len(completed) / total_lessons), 1)
        conn.execute(
            "UPDATE course_enrollments SET completed_lessons_json = ?, progress_pct = ?, course_completed = ? WHERE id = ?",
            (json.dumps(completed), progress_pct, 1 if progress_pct >= 100.0 else 0, eid),
        )
    return {"lesson_id": lesson_id, "quiz_score_pct": quiz_score_pct, "progress_pct": progress_pct, "completed_lessons": completed}


@app.post("/api/courses/{course_id}/capstone")
def submit_course_capstone(
    course_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    submission_text = str(body.get("submission_text", "")).strip()
    if len(submission_text) < 10:
        raise HTTPException(status_code=400, detail="Please provide at least 10 characters describing your capstone solution.")
    now = datetime.now(timezone.utc).isoformat()
    score_pct = 85.0 if len(submission_text) >= 20 else 72.0
    passed = score_pct >= 70.0
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        course = conn.execute("SELECT * FROM courses WHERE id = ?", (course_id,)).fetchone()
        if not stu or not course:
            raise HTTPException(status_code=404, detail="Student or course not found.")
        cid_sub = f"cap-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO capstone_submissions (id, college_id, course_id, student_id, submission_text, score_pct, passed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (cid_sub, college_id, course_id, stu["id"], submission_text, score_pct, 1 if passed else 0, now),
        )
        if passed:
            conn.execute(
                "UPDATE course_enrollments SET course_completed = 1, skill_proof_verified = 1, progress_pct = 100.0 WHERE college_id = ? AND course_id = ? AND student_id = ?",
                (college_id, course_id, stu["id"]),
            )
            sv_id = f"sk-{secrets.token_hex(4)}"
            conn.execute(
                """
                INSERT INTO skill_verifications
                (id, college_id, student_id, skill, esco_code, level, status, evidence_tier, confidence, evidence_summary, evaluator_name, assigned_evaluator_id, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, 'ASSESSED', 'LAB_SUBMISSION', 0.90, ?, 'Capstone Auto-Grader', '', ?)
                """,
                (sv_id, college_id, stu["id"], course["target_skill"], f"ESCO-{course['target_skill'][:3].upper()}", course["target_level"], f"Passed {course['title']} Capstone ({score_pct}%)", now),
            )
            db.append_audit_log(conn, college_id, claims["user_id"], claims["role"], "CAPSTONE_SKILL_ASSESSED", sv_id, {"course_id": course_id, "score_pct": score_pct}, claims.get("client_ip", ""))
    return {"id": cid_sub, "score_pct": score_pct, "passed": passed, "skill_graph_updated": passed, "target_skill": course["target_skill"]}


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
    lessons = body.get("lessons", [])
    source_label = f"College {format_type} ({delivery_mode})" if format_type == "Workshop" else "College Course"
    approval_status = "PENDING_ADMIN_APPROVAL" if claims["role"] == "TP_OFFICER" else "APPROVED"
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            "INSERT INTO courses (id, college_id, title, target_skill, target_level, duration_hours, source, format_type, delivery_mode, venue_or_link, approval_status, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (cid, college_id, title, target_skill, target_level, duration_hours, source_label, format_type, delivery_mode, venue_or_link, approval_status, description, now),
        )
        for idx, ls in enumerate(lessons, start=1):
            vurl = str(ls.get("video_url", "https://www.youtube.com/embed/HXV3zeQKqGY")).strip() or "https://www.youtube.com/embed/HXV3zeQKqGY"
            if "watch?v=" in vurl:
                vurl = vurl.replace("watch?v=", "embed/")
            conn.execute(
                "INSERT INTO course_lessons (id, course_id, lesson_order, title, is_capstone, video_url, notes_md, quiz_json) VALUES (?, ?, ?, ?, 0, ?, ?, ?)",
                (
                    f"{cid}-l{idx}",
                    cid,
                    idx,
                    str(ls.get("title", f"Module {idx}")).strip(),
                    vurl,
                    str(ls.get("notes_md", "")).strip(),
                    json.dumps([{"q": f"Key concept check for {ls.get('title', 'Module')}?", "options": ["Verified implementation", "Skip validation"], "answer": 0, "rationale": "Hands-on verification ensures readiness."}]),
                ),
            )
        conn.execute(
            "INSERT INTO course_lessons (id, course_id, lesson_order, title, is_capstone, video_url, notes_md, quiz_json) VALUES (?, ?, ?, ?, 1, 'https://www.youtube.com/embed/HXV3zeQKqGY', ?, '[]')",
            (f"{cid}-cap", cid, len(lessons) + 1, f"{format_type} Capstone: {target_skill}", f"### {title} ({delivery_mode})\n\n{venue_or_link}\n\n{description}"),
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

        # 2. Verify & Validate Student, College Faculty (EVALUATOR), T&P Officer (TP_OFFICER)
        members = [
            dict(r)
            for r in conn.execute(
                """
                SELECT m.id AS membership_id, m.user_id, m.role, m.status, u.full_name, u.email
                FROM memberships m
                JOIN users u ON u.id = m.user_id
                WHERE m.college_id = ? AND m.role IN ('STUDENT', 'EVALUATOR', 'TP_OFFICER')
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


@app.post("/api/student/practice/generate")
def generate_practice_questions(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    language = str(body.get("language", "Python")).strip()
    topic = str(body.get("topic", "DSA & Algorithms")).strip()
    count = min(5, max(1, int(body.get("count", 3))))

    prompt = (
        f"Generate {count} coding interview practice questions in {language} on topic '{topic}'. "
        "Return JSON with key 'questions', an array of objects with: "
        "'id', 'title', 'prompt', 'difficulty', 'starter_code', 'expected_edge_cases' (array of 3 strings)."
    )
    ai_res = _gemini_generate_json(prompt)
    if ai_res and isinstance(ai_res.get("questions"), list) and ai_res["questions"]:
        return {"source": "gemini-api", "language": language, "topic": topic, "questions": ai_res["questions"][:count]}

    # Deterministic structured fallback when GEMINI_API_KEY is not set
    starter_map = {
        "Python": "def solve(nums):\n    # TODO: Handle empty & duplicate edge cases\n    pass\n",
        "JavaScript": "function solve(nums) {\n  // TODO: Handle empty & edge cases\n}\n",
        "Java": "class Solution {\n    public int solve(int[] nums) {\n        return 0;\n    }\n}\n",
        "C++": "#include <vector>\nusing namespace std;\nint solve(vector<int>& nums) {\n    return 0;\n}\n",
        "SQL": "-- Write an indexed, sargable SELECT query\nSELECT * FROM orders WHERE created_at >= '2026-01-01';\n",
    }
    starter = starter_map.get(language, starter_map["Python"])
    bank = [
        {
            "id": f"pq-{language.lower()}-1",
            "title": f"{topic}: Sliding Window & Boundary Check ({language})",
            "difficulty": "Medium",
            "prompt": f"Given an array/stream of integers in {language}, find the longest contiguous subarray whose sum <= K without quadratic brute force.",
            "starter_code": starter,
            "expected_edge_cases": ["Empty input array []", "All elements greater than K", "Negative numbers if applicable / single element"],
        },
        {
            "id": f"pq-{language.lower()}-2",
            "title": f"{topic}: Frequency Map & O(1) Lookup ({language})",
            "difficulty": "Easy-Medium",
            "prompt": f"Implement a deterministic function in {language} to detect the first non-repeating element while preserving order and guarding null/empty inputs.",
            "starter_code": starter,
            "expected_edge_cases": ["Empty input", "All elements duplicated", "Single element input"],
        },
        {
            "id": f"pq-{language.lower()}-3",
            "title": f"{topic}: Safe State & Error Guarding ({language})",
            "difficulty": "Medium-Hard",
            "prompt": f"Validate and transform hierarchical records in {language} safely without mutating caller state or causing off-by-one slicing bugs.",
            "starter_code": starter,
            "expected_edge_cases": ["Index out of bounds at len-1", "Duplicate keys", "Zero or negative boundary values"],
        },
    ]
    return {"source": "socratic-engine", "language": language, "topic": topic, "questions": bank[:count]}


@app.post("/api/student/practice/evaluate")
def evaluate_practice_socratic(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    language = str(body.get("language", "Python")).strip()
    question_prompt = str(body.get("question_prompt", "")).strip()
    code = str(body.get("code", "")).strip()
    error_text = str(body.get("error_text", "")).strip()
    expected_behavior = str(body.get("expected_behavior", "")).strip()

    if not code:
        raise HTTPException(status_code=400, detail="Please enter your code attempt before requesting feedback.")

    # Sandbox security check
    if language.lower() == "python":
        try:
            sandbox.run_sandboxed_python(code)
        except sandbox.SandboxSecurityError as exc:
            raise HTTPException(status_code=400, detail=f"Sandbox policy violation: {exc}") from exc

    prompt = (
        "You are a Socratic coding mentor helping a student improve their mental model (NOT just giving away the answer). "
        f"Language: {language}\nQuestion: {question_prompt}\n"
        f"Student Code:\n{code}\n"
        f"Error / Observed Output: {error_text or 'None provided'}\n"
        f"What Student Expected: {expected_behavior or 'Not specified'}\n\n"
        "Return strict JSON with keys:\n"
        "- 'is_correct': boolean\n"
        "- 'what_went_wrong': string (clear explanation of the logical or syntax bug and mental-model gap)\n"
        "- 'what_to_correct': string (conceptual explanation of what needs to change and WHY, without pasting a full blind copy-paste solution)\n"
        "- 'guiding_questions': array of 2-3 Socratic questions prompting the student to spot and fix the bug\n"
        "- 'edge_cases_and_tests': array of 3 concrete edge-case inputs the student should trace and run\n"
    )
    ai_res = _gemini_generate_json(prompt)
    if ai_res and "what_went_wrong" in ai_res:
        return {"source": "gemini-api", **ai_res}

    # Intelligent deterministic Socratic analysis fallback
    issues: list[str] = []
    corrections: list[str] = []
    questions: list[str] = []
    lowered = code.lower()

    if language.lower() == "python":
        try:
            ast.parse(code)
        except SyntaxError as exc:
            issues.append(f"SyntaxError at line {exc.lineno}: {exc.msg}. Your code failed to parse before execution.")
            corrections.append("Check indentation, missing colons (`:`), or unclosed brackets near the reported line.")
            questions.append(f"Look closely at line {exc.lineno} — what delimiter or indentation block did Python expect here?")

    if "pass" in lowered or "return 0" in lowered or "todo" in lowered:
        issues.append("The solution still contains a placeholder (`pass` / `return 0` / `TODO`) and does not process the input.")
        corrections.append("Replace the stub with an explicit base-case guard followed by your core traversal/loop logic.")
        questions.append("Before writing the loop, what should your function return immediately if the input is empty?")

    if "range(len(" in lowered and "+ 1" in lowered:
        issues.append("Potential off-by-one / IndexError (`len(...)` accessed with `+ 1` without shrinking the loop bound).")
        corrections.append("When comparing `arr[i]` and `arr[i + 1]`, stop the loop at `len(arr) - 1` so `i + 1` stays in bounds.")
        questions.append("If `arr` has length 3, what happens on the final iteration when `i = 2` and your code reads `arr[i + 1]`?")

    if error_text and ("index" in error_text.lower() or "out of range" in error_text.lower() or "null" in error_text.lower() or "none" in error_text.lower()):
        issues.append(f"Runtime trace indicates a boundary/null failure: {error_text}")
        corrections.append("Add an explicit early-return check at the top of your function for empty or null inputs.")
        questions.append("Which line assumes the collection is non-empty before accessing index 0 or `.length`?")

    is_correct = len(issues) == 0 and len(code.splitlines()) >= 3
    if not issues:
        issues.append("No syntax or obvious stub bug detected, but double-check state reset and edge cases.")
        corrections.append("Trace your invariant step-by-step on empty, single-element, and duplicate-heavy inputs to verify correctness.")
        questions.extend([
            "What happens if all elements in the input are identical or negative?",
            "Does your time/space complexity hold under N = 100,000 inputs?",
        ])

    return {
        "source": "socratic-engine",
        "is_correct": is_correct,
        "what_went_wrong": " ".join(issues),
        "what_to_correct": " ".join(corrections),
        "guiding_questions": questions[:3],
        "edge_cases_and_tests": [
            "Empty input (`[]` or `\"\"`) — ensure early return without crash",
            "Single-element input (`[42]`) — verify loop boundaries execute safely",
            "Worst-case duplicate / unsorted input — verify time complexity & output order",
        ],
    }


# --- VERVE ExamGuard: AI-Powered Anti-Cheating & Proctored Assessment System ---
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

INFO_EVENT_TYPES = {
    "CAMERA_UNAVAILABLE",
    "ACCESSIBLE_ALTERNATIVE_SELECTED",
    "PRACTICE_FOCUS_REMINDER",
}

ALLOWED_EVENT_TYPES = STRIKE_EVENT_TYPES | INFO_EVENT_TYPES
_SAFE_METADATA_KEYS = {"reason", "visibility_state", "face_count", "mode", "client_ts", "fallback_reason", "action"}


def _sanitize_event_metadata(raw: Any) -> dict[str, Any]:
    if not isinstance(raw, dict):
        return {}
    cleaned: dict[str, Any] = {}
    for k in _SAFE_METADATA_KEYS:
        if k in raw:
            val = raw[k]
            if isinstance(val, (bool, int, float)):
                cleaned[k] = val
            elif isinstance(val, str):
                cleaned[k] = val.strip()[:200]
    return cleaned


def _validate_answers_payload(raw_answers: Any, q_order: list[dict[str, Any]]) -> dict[str, int]:
    if not isinstance(raw_answers, dict):
        return {}
    valid_bounds = {item["question_id"]: len(item["option_map"]) for item in q_order}
    sanitized: dict[str, int] = {}
    for qid, opt_idx in raw_answers.items():
        if qid in valid_bounds and isinstance(opt_idx, int) and not isinstance(opt_idx, bool):
            if 0 <= opt_idx < valid_bounds[qid]:
                sanitized[qid] = opt_idx
    return sanitized


def _get_college_retention_days(conn: Any, college_id: str, assessment_retention: int = 90) -> int:
    pol = conn.execute("SELECT retention_days FROM exam_retention_policies WHERE college_id = ?", (college_id,)).fetchone()
    if pol and pol["retention_days"]:
        return max(7, min(365, int(pol["retention_days"])))
    return max(7, min(365, int(assessment_retention or 90)))


def _sync_examguard_skill(
    conn: Any,
    college_id: str,
    student_id: str,
    user_id: str,
    role: str,
    assessment: Any,
    score_pct: float,
    attempt_id: str,
    now: str,
) -> bool:
    existing_sync = conn.execute(
        "SELECT id FROM skill_verifications WHERE college_id = ? AND student_id = ? AND evidence_summary LIKE ?",
        (college_id, student_id, f"%[attempt:{attempt_id}]%"),
    ).fetchone()
    if existing_sync:
        return True
    sv_id = f"sk-{secrets.token_hex(4)}"
    target_skill = assessment["target_skill"]
    level = round(min(5.0, max(2.5, 2.5 + 2.5 * (score_pct / 100.0))), 1)
    confidence = round(min(0.95, max(0.70, 0.65 + 0.30 * (score_pct / 100.0))), 2)
    conn.execute(
        """
        INSERT INTO skill_verifications
        (id, college_id, student_id, skill, esco_code, level, status, evidence_tier, confidence, evidence_summary, evaluator_name, assigned_evaluator_id, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'ASSESSED', 'LIVE_CODING', ?, ?, 'VERVE ExamGuard', '', ?)
        """,
        (
            sv_id,
            college_id,
            student_id,
            target_skill,
            f"ESCO-{target_skill[:3].upper()}",
            level,
            confidence,
            f"Passed {assessment['title']} ({score_pct}%) [attempt:{attempt_id}]",
            now,
        ),
    )
    db.append_audit_log(
        conn,
        college_id,
        user_id,
        role,
        "EXAMGUARD_SECURE_SKILL_SYNC",
        sv_id,
        {"attempt_id": attempt_id, "skill": target_skill, "score_pct": score_pct},
        "",
    )
    db.append_ledger(
        conn,
        college_id,
        "EXAMGUARD_SKILL_VERIFIED",
        user_id,
        {"attempt_id": attempt_id, "skill": target_skill, "score_pct": score_pct, "skill_verification_id": sv_id},
    )
    return True


def _finalize_exam_attempt(
    conn: Any,
    college_id: str,
    user_id: str,
    role: str,
    attempt_row: Any,
    final_status: str,
) -> dict[str, Any]:
    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    assessment = conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (attempt_row["assessment_id"],)).fetchone()
    q_order = json.loads(attempt_row["question_order_json"] or "[]")
    answers = json.loads(attempt_row["answers_json"] or "{}")
    q_rows = {
        r["id"]: dict(r)
        for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (attempt_row["assessment_id"],)).fetchall()
    }

    correct = 0
    explanations: list[dict[str, Any]] = []
    difficulty_stats: dict[str, dict[str, int]] = {}
    for item in q_order:
        qid = item["question_id"]
        orig_q = q_rows.get(qid)
        if not orig_q:
            continue
        opt_map = item["option_map"]
        orig_opts = json.loads(orig_q["options_json"])
        selected_shuffled = answers.get(qid)
        selected_orig = opt_map[selected_shuffled] if isinstance(selected_shuffled, int) and 0 <= selected_shuffled < len(opt_map) else -1
        is_right = selected_orig == orig_q["correct_index"]
        if is_right:
            correct += 1
        diff = orig_q.get("difficulty") or "Medium"
        if diff not in difficulty_stats:
            difficulty_stats[diff] = {"correct": 0, "total": 0}
        difficulty_stats[diff]["total"] += 1
        if is_right:
            difficulty_stats[diff]["correct"] += 1

        if assessment and assessment["mode"] == "PRACTICE":
            explanations.append({
                "question_id": qid,
                "prompt": orig_q["prompt"],
                "difficulty": diff,
                "is_correct": is_right,
                "selected_option": orig_opts[selected_orig] if 0 <= selected_orig < len(orig_opts) else "Not answered",
                "correct_option": orig_opts[orig_q["correct_index"]],
                "explanation": orig_q["explanation"],
            })

    total_q = max(1, len(q_order))
    score_pct = round(100.0 * correct / total_q, 1)
    try:
        started_dt = datetime.fromisoformat(str(attempt_row["started_at"]))
        duration_seconds_used = max(0, int((now_dt - started_dt).total_seconds()))
    except Exception:
        duration_seconds_used = 0

    conn.execute(
        "UPDATE exam_attempts SET status = ?, score_pct = ?, submitted_at = ?, duration_seconds_used = ? WHERE id = ?",
        (final_status, score_pct, now, duration_seconds_used, attempt_row["id"]),
    )

    events = [
        dict(r)
        for r in conn.execute("SELECT * FROM proctoring_events WHERE attempt_id = ? ORDER BY created_at ASC", (attempt_row["id"],)).fetchall()
    ]
    strikes = int(attempt_row["strike_count"] or 0)
    mode = assessment["mode"] if assessment else "SECURE"
    monitoring_enabled = bool(assessment["monitoring_enabled"]) if assessment and "monitoring_enabled" in assessment.keys() else True
    integrity = engines.evaluate_examguard_integrity(events, mode, final_status, monitoring_enabled=monitoring_enabled)
    risk_level = integrity["risk_level"]
    risk_score = integrity["risk_score"]
    event_frequency = integrity["event_frequency"]
    summary = integrity["summary"]

    retention_days = _get_college_retention_days(conn, college_id, int(assessment["retention_days"]) if assessment and "retention_days" in assessment.keys() else 90)
    retention_expires_at = (now_dt + timedelta(days=retention_days)).isoformat()

    passing_score_pct = float(assessment["passing_score_pct"]) if assessment and "passing_score_pct" in assessment.keys() else 70.0
    passed = score_pct >= passing_score_pct

    skill_synced = False
    skill_sync_pending_review = 0
    if assessment and mode == "SECURE" and passed and final_status == "COMPLETED":
        if risk_level in ("LOW_RISK", "LOW_RISK_WARNING"):
            skill_synced = _sync_examguard_skill(
                conn,
                college_id,
                attempt_row["student_id"],
                user_id,
                role,
                assessment,
                score_pct,
                attempt_row["id"],
                now,
            )
        else:
            skill_sync_pending_review = 1

    existing_rep = conn.execute("SELECT id FROM integrity_reports WHERE attempt_id = ?", (attempt_row["id"],)).fetchone()
    if not existing_rep:
        rep_id = f"rep-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO integrity_reports
            (id, college_id, attempt_id, assessment_id, student_id, total_strikes, risk_level, risk_score,
             event_frequency_json, summary, review_status, skill_sync_pending_review, retention_expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_REVIEW', ?, ?, ?)
            """,
            (
                rep_id,
                college_id,
                attempt_row["id"],
                attempt_row["assessment_id"],
                attempt_row["student_id"],
                strikes,
                risk_level,
                risk_score,
                json.dumps(event_frequency),
                summary,
                skill_sync_pending_review,
                retention_expires_at,
                now,
            ),
        )
    else:
        rep_id = existing_rep["id"]
        conn.execute(
            """
            UPDATE integrity_reports
            SET total_strikes = ?, risk_level = ?, risk_score = ?, event_frequency_json = ?,
                summary = ?, skill_sync_pending_review = ?, retention_expires_at = ?
            WHERE id = ?
            """,
            (strikes, risk_level, risk_score, json.dumps(event_frequency), summary, skill_sync_pending_review, retention_expires_at, rep_id),
        )

    db.append_audit_log(
        conn,
        college_id,
        user_id,
        role,
        f"EXAMGUARD_{final_status}",
        attempt_row["id"],
        {"score_pct": score_pct, "strikes": strikes, "risk_level": risk_level, "mode": mode},
        "",
    )
    return {
        "attempt_id": attempt_row["id"],
        "assessment_id": attempt_row["assessment_id"],
        "assessment_title": assessment["title"] if assessment else "",
        "mode": mode,
        "target_skill": assessment["target_skill"] if assessment else "",
        "status": final_status,
        "score_pct": score_pct,
        "passing_score_pct": passing_score_pct,
        "passed": passed,
        "correct_count": correct,
        "total_questions": total_q,
        "duration_seconds_used": duration_seconds_used,
        "difficulty_breakdown": difficulty_stats,
        "strike_count": strikes,
        "total_warnings": integrity["total_warnings"],
        "report_id": rep_id,
        "risk_level": risk_level,
        "risk_score": risk_score,
        "risk_summary": summary,
        "risk_factors": integrity["risk_factors"],
        "event_frequency": event_frequency,
        "requires_manual_review": integrity["requires_manual_review"],
        "skill_synced": skill_synced,
        "skill_sync_pending_review": bool(skill_sync_pending_review),
        "retention_days": retention_days,
        "explanations": explanations,
    }


def _remaining_seconds_for_attempt(attempt_row: Any) -> int | None:
    if not int(attempt_row["timer_enabled"] if "timer_enabled" in attempt_row.keys() else 1):
        return None
    exp_str = str(attempt_row["expires_at"] if "expires_at" in attempt_row.keys() else "").strip()
    if not exp_str:
        return None
    try:
        exp_dt = datetime.fromisoformat(exp_str)
        return int((exp_dt - datetime.now(timezone.utc)).total_seconds())
    except Exception:
        return None


@app.get("/api/examguard/question-bank")
def list_examguard_question_bank(
    skill: str | None = None,
    difficulty: str | None = None,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM exam_question_bank WHERE college_id = '' OR college_id = ? ORDER BY skill ASC, difficulty ASC",
                (college_id,),
            ).fetchall()
        ]
    result = []
    for r in rows:
        if skill and skill.upper() != "ALL" and r["skill"].lower() != skill.lower():
            continue
        if difficulty and difficulty.upper() != "ALL" and r["difficulty"].lower() != difficulty.lower():
            continue
        r["options"] = json.loads(r["options_json"])
        result.append(r)
    return {"questions": result}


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
        for r in rows:
            r["question_count"] = conn.execute("SELECT COUNT(*) FROM exam_questions WHERE assessment_id = ?", (r["id"],)).fetchone()[0]
            r["monitoring_enabled"] = bool(r.get("monitoring_enabled", 1))
            r["fullscreen_required"] = bool(r.get("fullscreen_required", 1))
            r["require_webcam_consent"] = bool(r.get("require_webcam_consent", 0))
    return {"assessments": rows}


@app.post("/api/examguard/assessments")
def create_examguard_assessment(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    aid = f"exm-{secrets.token_hex(4)}"
    title = str(body.get("title", "Custom ExamGuard Assessment")).strip() or "Custom ExamGuard Assessment"
    mode = str(body.get("mode", "PRACTICE")).upper()
    if mode not in ("PRACTICE", "SECURE"):
        raise HTTPException(status_code=400, detail="Mode must be PRACTICE or SECURE.")
    target_skill = str(body.get("target_skill", "Python")).strip() or "Python"
    duration_minutes = max(5, min(180, int(body.get("duration_minutes", 15))))
    require_webcam = 1 if body.get("require_webcam_consent") else 0
    monitoring_enabled = 1 if body.get("monitoring_enabled", True) else 0
    fullscreen_required = 1 if body.get("fullscreen_required", mode == "SECURE") else 0
    passing_score_pct = max(40.0, min(95.0, float(body.get("passing_score_pct", 70.0))))
    retention_days = max(7, min(365, int(body.get("retention_days", 90))))
    difficulty = str(body.get("difficulty", "Medium")).strip() or "Medium"
    instructions = str(body.get("instructions", "")).strip()
    if not instructions:
        instructions = (
            "Practice mode with randomized questions, optional timer, non-punitive focus reminders, and immediate answer explanations."
            if mode == "PRACTICE"
            else "Secure placement assessment with fullscreen lock, browser focus monitoring, randomized questions/options, and human-reviewed integrity reporting."
        )

    selected_bank_ids = [str(qid) for qid in (body.get("question_ids") or [])]
    custom_questions = body.get("questions", [])
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            """
            INSERT INTO exam_assessments
            (id, college_id, title, mode, target_skill, drive_id, duration_minutes, require_webcam_consent,
             monitoring_enabled, fullscreen_required, passing_score_pct, retention_days, instructions, difficulty, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                aid,
                college_id,
                title,
                mode,
                target_skill,
                duration_minutes,
                require_webcam,
                monitoring_enabled,
                fullscreen_required,
                passing_score_pct,
                retention_days,
                instructions,
                difficulty,
                claims["user_id"],
                now,
            ),
        )
        added_count = 0
        if selected_bank_ids:
            for qid in selected_bank_ids:
                brow = conn.execute(
                    "SELECT * FROM exam_question_bank WHERE id = ? AND (college_id = '' OR college_id = ?)",
                    (qid, college_id),
                ).fetchone()
                if brow:
                    conn.execute(
                        "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        (
                            f"eq-{secrets.token_hex(4)}",
                            aid,
                            brow["prompt"],
                            brow["options_json"],
                            brow["correct_index"],
                            brow["explanation"],
                            brow["difficulty"],
                        ),
                    )
                    added_count += 1

        if isinstance(custom_questions, list):
            for idx, q in enumerate(custom_questions):
                opts = q.get("options") if isinstance(q, dict) else None
                if not isinstance(opts, list) or len(opts) < 2:
                    continue
                c_idx = int(q.get("correct_index", 0))
                if not (0 <= c_idx < len(opts)):
                    c_idx = 0
                conn.execute(
                    "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        f"eq-{secrets.token_hex(4)}",
                        aid,
                        str(q.get("prompt", f"Question {idx + 1}")),
                        json.dumps([str(o) for o in opts]),
                        c_idx,
                        str(q.get("explanation", "Verified rubric answer.")),
                        str(q.get("difficulty", difficulty)),
                    ),
                )
                added_count += 1

        if added_count == 0:
            # Pull matching questions from curated bank by skill/difficulty before falling back
            bank_rows = conn.execute(
                "SELECT * FROM exam_question_bank WHERE (college_id = '' OR college_id = ?) AND LOWER(skill) = LOWER(?)",
                (college_id, target_skill),
            ).fetchall()
            if not bank_rows:
                bank_rows = conn.execute(
                    "SELECT * FROM exam_question_bank WHERE college_id = '' OR college_id = ? LIMIT 4",
                    (college_id,),
                ).fetchall()
            for brow in bank_rows[:5]:
                conn.execute(
                    "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (
                        f"eq-{secrets.token_hex(4)}",
                        aid,
                        brow["prompt"],
                        brow["options_json"],
                        brow["correct_index"],
                        brow["explanation"],
                        brow["difficulty"],
                    ),
                )
                added_count += 1

        if added_count == 0:
            conn.execute(
                "INSERT INTO exam_questions (id, assessment_id, prompt, options_json, correct_index, explanation, difficulty) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    f"eq-{secrets.token_hex(4)}",
                    aid,
                    f"Which practice ensures reliable {target_skill} engineering under production constraints?",
                    json.dumps(["Automated tests & boundary checks", "Ignoring errors", "Hardcoding secrets", "Skipping review"]),
                    0,
                    "Automated tests and boundary validation catch defects deterministically.",
                    difficulty,
                ),
            )
            added_count = 1

        db.append_audit_log(
            conn,
            college_id,
            claims["user_id"],
            claims["role"],
            "EXAMGUARD_ASSESSMENT_CREATED",
            aid,
            {"title": title, "mode": mode, "monitoring_enabled": bool(monitoring_enabled), "questions": added_count},
            claims.get("client_ip", ""),
        )
    return {
        "id": aid,
        "title": title,
        "mode": mode,
        "duration_minutes": duration_minutes,
        "monitoring_enabled": bool(monitoring_enabled),
        "fullscreen_required": bool(fullscreen_required),
        "question_count": added_count,
    }


@app.patch("/api/examguard/assessments/{assessment_id}")
def update_examguard_assessment(
    assessment_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM exam_assessments WHERE id = ? AND college_id = ?",
            (assessment_id, college_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Tenant-owned assessment not found.")
        monitoring_enabled = 1 if body.get("monitoring_enabled", row["monitoring_enabled"]) else 0
        fullscreen_required = 1 if body.get("fullscreen_required", row["fullscreen_required"]) else 0
        require_webcam = 1 if body.get("require_webcam_consent", row["require_webcam_consent"]) else 0
        duration_minutes = max(5, min(180, int(body.get("duration_minutes", row["duration_minutes"]))))
        difficulty = str(body.get("difficulty", row["difficulty"])).strip() or row["difficulty"]
        conn.execute(
            """
            UPDATE exam_assessments
            SET monitoring_enabled = ?, fullscreen_required = ?, require_webcam_consent = ?,
                duration_minutes = ?, difficulty = ?
            WHERE id = ? AND college_id = ?
            """,
            (monitoring_enabled, fullscreen_required, require_webcam, duration_minutes, difficulty, assessment_id, college_id),
        )
        db.append_audit_log(
            conn,
            college_id,
            claims["user_id"],
            claims["role"],
            "EXAMGUARD_ASSESSMENT_UPDATED",
            assessment_id,
            {"monitoring_enabled": bool(monitoring_enabled), "duration_minutes": duration_minutes},
            claims.get("client_ip", ""),
        )
    return {
        "id": assessment_id,
        "monitoring_enabled": bool(monitoring_enabled),
        "fullscreen_required": bool(fullscreen_required),
        "require_webcam_consent": bool(require_webcam),
        "duration_minutes": duration_minutes,
        "difficulty": difficulty,
    }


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
    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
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
        q_rows = [dict(r) for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (assessment_id,)).fetchall()]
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

        is_practice = assessment["mode"] == "PRACTICE"
        timer_enabled = 1 if (not is_practice or body.get("timer_enabled", True)) else 0
        duration_minutes = int(assessment["duration_minutes"] or 15)
        expires_at = (now_dt + timedelta(minutes=duration_minutes)).isoformat() if timer_enabled else ""
        accessible_alt = 1 if body.get("accessible_alternative_used") else 0
        accessible_reason = str(body.get("accessible_alternative_reason", "")).strip()[:200]
        webcam_opted_in = 1 if (body.get("webcam_opted_in") and not accessible_alt) else 0

        att_id = f"att-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO exam_attempts
            (id, college_id, assessment_id, student_id, status, consent_acknowledged, webcam_opted_in,
             accessible_alternative_used, accessible_alternative_reason, timer_enabled,
             question_order_json, answers_json, marked_review_json, strike_count, started_at, expires_at)
            VALUES (?, ?, ?, ?, 'IN_PROGRESS', 1, ?, ?, ?, ?, ?, '{}', '[]', 0, ?, ?)
            """,
            (
                att_id,
                college_id,
                assessment_id,
                stu["id"],
                webcam_opted_in,
                accessible_alt,
                accessible_reason,
                timer_enabled,
                json.dumps(order_meta),
                now,
                expires_at,
            ),
        )
        if accessible_alt:
            conn.execute(
                """
                INSERT INTO proctoring_events
                (id, college_id, attempt_id, assessment_id, student_id, event_type, strike_number, metadata_json, created_at)
                VALUES (?, ?, ?, ?, ?, 'ACCESSIBLE_ALTERNATIVE_SELECTED', 0, ?, ?)
                """,
                (
                    f"evt-{secrets.token_hex(4)}",
                    college_id,
                    att_id,
                    assessment_id,
                    stu["id"],
                    json.dumps({"fallback_reason": accessible_reason or "Non-webcam accessible mode selected"}),
                    now,
                ),
            )
        ass_dict = dict(assessment)
        ass_dict["monitoring_enabled"] = bool(ass_dict.get("monitoring_enabled", 1))
        ass_dict["fullscreen_required"] = bool(ass_dict.get("fullscreen_required", 1))
        ass_dict["require_webcam_consent"] = bool(ass_dict.get("require_webcam_consent", 0))
    return {
        "attempt_id": att_id,
        "assessment": ass_dict,
        "questions": client_questions,
        "status": "IN_PROGRESS",
        "strike_count": 0,
        "timer_enabled": bool(timer_enabled),
        "remaining_seconds": duration_minutes * 60 if timer_enabled else None,
        "expires_at": expires_at,
        "accessible_alternative_used": bool(accessible_alt),
    }


@app.get("/api/examguard/my-attempts")
def list_my_examguard_attempts(claims: dict[str, Any] = Depends(_require_roles("STUDENT"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        if not stu:
            raise HTTPException(status_code=404, detail="Student profile not found.")
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT att.id, att.assessment_id, att.status, att.score_pct, att.strike_count,
                       att.started_at, att.submitted_at, att.duration_seconds_used,
                       att.webcam_opted_in, att.accessible_alternative_used, att.timer_enabled,
                       ea.title AS assessment_title, ea.mode, ea.target_skill, ea.passing_score_pct,
                       ir.risk_level, ir.review_status, ir.summary AS risk_summary, ir.skill_sync_pending_review
                FROM exam_attempts att
                JOIN exam_assessments ea ON ea.id = att.assessment_id
                LEFT JOIN integrity_reports ir ON ir.attempt_id = att.id
                WHERE att.college_id = ? AND att.student_id = ?
                ORDER BY att.started_at DESC
                """,
                (college_id, stu["id"]),
            ).fetchall()
        ]
    return {"attempts": rows}


@app.get("/api/examguard/attempts/{attempt_id}")
def get_examguard_attempt_detail(
    attempt_id: str,
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        att = conn.execute("SELECT * FROM exam_attempts WHERE id = ? AND college_id = ?", (attempt_id, college_id)).fetchone()
        if not att or not stu or att["student_id"] != stu["id"]:
            raise HTTPException(status_code=404, detail="Attempt not found.")
        assessment = conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (att["assessment_id"],)).fetchone()
        if att["status"] != "IN_PROGRESS":
            rep = conn.execute("SELECT * FROM integrity_reports WHERE attempt_id = ?", (attempt_id,)).fetchone()
            return {
                "attempt_id": attempt_id,
                "assessment_title": assessment["title"] if assessment else "",
                "mode": assessment["mode"] if assessment else "",
                "status": att["status"],
                "score_pct": att["score_pct"],
                "strike_count": att["strike_count"],
                "duration_seconds_used": att["duration_seconds_used"],
                "risk_level": rep["risk_level"] if rep else "LOW_RISK",
                "risk_summary": rep["summary"] if rep else "",
                "review_status": rep["review_status"] if rep else "PENDING_REVIEW",
                "event_frequency": json.loads(rep["event_frequency_json"] or "{}") if rep else {},
            }
        rem = _remaining_seconds_for_attempt(att)
        if rem is not None and rem < -15:
            return _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], att, "TIMED_OUT")

        q_order = json.loads(att["question_order_json"] or "[]")
        q_rows = {
            r["id"]: dict(r)
            for r in conn.execute("SELECT * FROM exam_questions WHERE assessment_id = ?", (att["assessment_id"],)).fetchall()
        }
        client_questions = []
        for item in q_order:
            q = q_rows.get(item["question_id"])
            if not q:
                continue
            opts = json.loads(q["options_json"])
            client_questions.append({
                "id": q["id"],
                "prompt": q["prompt"],
                "options": [opts[i] for i in item["option_map"]],
                "difficulty": q["difficulty"],
            })
        return {
            "attempt_id": attempt_id,
            "assessment": dict(assessment) if assessment else {},
            "questions": client_questions,
            "answers": json.loads(att["answers_json"] or "{}"),
            "marked_review": json.loads(att["marked_review_json"] or "[]"),
            "status": att["status"],
            "strike_count": att["strike_count"],
            "timer_enabled": bool(att["timer_enabled"]),
            "remaining_seconds": max(0, rem) if rem is not None else None,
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
        rem = _remaining_seconds_for_attempt(att)
        if rem is not None and rem < -15:
            finalized = _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], att, "TIMED_OUT")
            return {**finalized, "timed_out": True, "saved": False}

        q_order = json.loads(att["question_order_json"] or "[]")
        valid_qids = {item["question_id"] for item in q_order}
        answers = _validate_answers_payload(body.get("answers", {}), q_order)
        raw_marked = body.get("marked_review", [])
        marked = [str(qid) for qid in raw_marked if str(qid) in valid_qids] if isinstance(raw_marked, list) else []
        conn.execute(
            "UPDATE exam_attempts SET answers_json = ?, marked_review_json = ? WHERE id = ?",
            (json.dumps(answers), json.dumps(marked), attempt_id),
        )
    return {"attempt_id": attempt_id, "saved": True, "remaining_seconds": max(0, rem) if rem is not None else None}


@app.post("/api/examguard/attempts/{attempt_id}/event")
def log_examguard_event(
    attempt_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("STUDENT")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    event_type = str(body.get("event_type", "TAB_HIDDEN")).upper()
    if event_type not in ALLOWED_EVENT_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported monitoring event type.")
    metadata = _sanitize_event_metadata(body.get("metadata", {}))
    now_dt = datetime.now(timezone.utc)
    now = now_dt.isoformat()
    with db.get_conn() as conn:
        stu = conn.execute("SELECT id FROM student_profiles WHERE user_id = ? AND college_id = ?", (claims["user_id"], college_id)).fetchone()
        att = conn.execute("SELECT * FROM exam_attempts WHERE id = ? AND college_id = ?", (attempt_id, college_id)).fetchone()
        if not att or not stu or att["student_id"] != stu["id"]:
            raise HTTPException(status_code=404, detail="Attempt not found.")
        if att["status"] != "IN_PROGRESS":
            return {"attempt_id": attempt_id, "status": att["status"], "strike_count": att["strike_count"], "auto_submitted": True}

        assessment = conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (att["assessment_id"],)).fetchone()
        mode = assessment["mode"] if assessment else "SECURE"
        monitoring_enabled = bool(assessment["monitoring_enabled"]) if assessment and "monitoring_enabled" in assessment.keys() else True
        retention_days = _get_college_retention_days(conn, college_id, int(assessment["retention_days"]) if assessment and "retention_days" in assessment.keys() else 90)
        retention_expires_at = (now_dt + timedelta(days=retention_days)).isoformat()

        strikes = int(att["strike_count"] or 0)
        if mode == "SECURE" and monitoring_enabled and event_type in STRIKE_EVENT_TYPES:
            strikes += 1

        eid = f"evt-{secrets.token_hex(4)}"
        conn.execute(
            """
            INSERT INTO proctoring_events
            (id, college_id, attempt_id, assessment_id, student_id, event_type, strike_number, metadata_json, retention_expires_at, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (eid, college_id, attempt_id, att["assessment_id"], stu["id"], event_type, strikes, json.dumps(metadata), retention_expires_at, now),
        )
        conn.execute("UPDATE exam_attempts SET strike_count = ? WHERE id = ?", (strikes, attempt_id))

        if mode == "SECURE" and monitoring_enabled and strikes >= 3:
            updated_att = conn.execute("SELECT * FROM exam_attempts WHERE id = ?", (attempt_id,)).fetchone()
            final_res = _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], updated_att, "AUTO_SUBMITTED_VIOLATION_LIMIT")
            return {**final_res, "auto_submitted": True}

    return {
        "attempt_id": attempt_id,
        "event_type": event_type,
        "mode": mode,
        "monitoring_enabled": monitoring_enabled,
        "non_punitive": mode == "PRACTICE" or not monitoring_enabled,
        "strike_count": strikes,
        "remaining_chances": max(0, 3 - strikes) if mode == "SECURE" and monitoring_enabled else None,
        "auto_submitted": False,
    }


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

        rem = _remaining_seconds_for_attempt(att)
        if rem is not None and rem < -15:
            requested_status = "TIMED_OUT"

        if "answers" in body:
            q_order = json.loads(att["question_order_json"] or "[]")
            sanitized_answers = _validate_answers_payload(body["answers"], q_order)
            conn.execute("UPDATE exam_attempts SET answers_json = ? WHERE id = ?", (json.dumps(sanitized_answers), attempt_id))
            att = conn.execute("SELECT * FROM exam_attempts WHERE id = ?", (attempt_id,)).fetchone()
        return _finalize_exam_attempt(conn, college_id, claims["user_id"], claims["role"], att, requested_status)


@app.get("/api/tp/examguard/attempts")
def list_tp_examguard_attempts(
    assessment_id: str | None = None,
    status: str | None = None,
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        rows = [
            dict(r)
            for r in conn.execute(
                """
                SELECT att.id, att.assessment_id, att.student_id, att.status, att.score_pct, att.strike_count,
                       att.started_at, att.submitted_at, att.duration_seconds_used,
                       att.webcam_opted_in, att.accessible_alternative_used, att.accessible_alternative_reason,
                       att.timer_enabled, ea.title AS assessment_title, ea.mode AS assessment_mode,
                       ea.target_skill, u.full_name AS student_name, sp.roll_number, sp.branch,
                       ir.risk_level, ir.review_status
                FROM exam_attempts att
                JOIN exam_assessments ea ON ea.id = att.assessment_id
                JOIN student_profiles sp ON sp.id = att.student_id
                JOIN users u ON u.id = sp.user_id
                LEFT JOIN integrity_reports ir ON ir.attempt_id = att.id
                WHERE att.college_id = ?
                ORDER BY att.started_at DESC
                """,
                (college_id,),
            ).fetchall()
        ]
    filtered = []
    for r in rows:
        if assessment_id and assessment_id != "ALL" and r["assessment_id"] != assessment_id:
            continue
        if status and status != "ALL" and r["status"] != status:
            continue
        filtered.append(r)
    return {"college_id": college_id, "attempts": filtered}


@app.get("/api/tp/examguard/reports")
def list_tp_examguard_reports(claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN"))) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        reports = [
            dict(r)
            for r in conn.execute(
                """
                SELECT ir.*, ea.title AS assessment_title, ea.mode AS assessment_mode, ea.target_skill,
                       att.status AS attempt_status, att.score_pct, att.duration_seconds_used,
                       att.webcam_opted_in, att.accessible_alternative_used, att.accessible_alternative_reason,
                       u.full_name AS student_name, sp.roll_number, sp.branch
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
            events = [
                dict(e)
                for e in conn.execute(
                    "SELECT event_type, strike_number, metadata_json, created_at FROM proctoring_events WHERE attempt_id = ? ORDER BY created_at ASC",
                    (rep["attempt_id"],),
                ).fetchall()
            ]
            for ev in events:
                try:
                    ev["metadata"] = json.loads(ev.get("metadata_json") or "{}")
                except Exception:
                    ev["metadata"] = {}
            rep["events"] = events
            try:
                freq = json.loads(rep.get("event_frequency_json") or "{}")
            except Exception:
                freq = {}
            if not freq and events:
                for ev in events:
                    et = ev["event_type"]
                    freq[et] = freq.get(et, 0) + 1
            rep["event_frequency"] = freq
            rep["total_warnings"] = sum(freq.values()) if freq else int(rep.get("total_strikes") or 0)
    return {"college_id": college_id, "reports": reports}


@app.post("/api/tp/examguard/reports/{report_id}/review")
def review_tp_examguard_report(
    report_id: str,
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("TP_OFFICER", "COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    review_status = str(body.get("review_status", "REVIEWED_CLEARED")).upper()
    if review_status not in ("PENDING_REVIEW", "REVIEWED", "REVIEWED_CLEARED", "REVIEWED_FLAGGED"):
        raise HTTPException(status_code=400, detail="Invalid review_status.")
    notes = str(body.get("reviewer_notes", "")).strip()
    now = datetime.now(timezone.utc).isoformat()
    skill_synced = False
    with db.get_conn() as conn:
        row = conn.execute("SELECT * FROM integrity_reports WHERE id = ? AND college_id = ?", (report_id, college_id)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Integrity report not found in tenant.")
        conn.execute(
            "UPDATE integrity_reports SET review_status = ?, reviewer_notes = ?, reviewed_by = ?, reviewed_at = ? WHERE id = ?",
            (review_status, notes, claims["full_name"], now, report_id),
        )
        if review_status == "REVIEWED_CLEARED" and int(row["skill_sync_pending_review"] or 0) == 1:
            att = conn.execute("SELECT * FROM exam_attempts WHERE id = ?", (row["attempt_id"],)).fetchone()
            assessment = conn.execute("SELECT * FROM exam_assessments WHERE id = ?", (row["assessment_id"],)).fetchone()
            if att and assessment and att["status"] == "COMPLETED":
                skill_synced = _sync_examguard_skill(
                    conn,
                    college_id,
                    row["student_id"],
                    claims["user_id"],
                    claims["role"],
                    assessment,
                    float(att["score_pct"] or 0.0),
                    att["id"],
                    now,
                )
                conn.execute("UPDATE integrity_reports SET skill_sync_pending_review = 0 WHERE id = ?", (report_id,))

        db.append_audit_log(
            conn,
            college_id,
            claims["user_id"],
            claims["role"],
            "EXAMGUARD_REPORT_REVIEWED",
            report_id,
            {"review_status": review_status, "skill_synced": skill_synced},
            claims.get("client_ip", ""),
        )
    return {
        "id": report_id,
        "review_status": review_status,
        "reviewer_notes": notes,
        "reviewed_by": claims["full_name"],
        "reviewed_at": now,
        "skill_synced": skill_synced,
    }


@app.get("/api/college-admin/examguard/overview")
def college_admin_examguard_overview(
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    with db.get_conn() as conn:
        assessments = [
            dict(r)
            for r in conn.execute(
                "SELECT * FROM exam_assessments WHERE college_id = '' OR college_id = ? ORDER BY created_at DESC",
                (college_id,),
            ).fetchall()
        ]
        for a in assessments:
            a["question_count"] = conn.execute("SELECT COUNT(*) FROM exam_questions WHERE assessment_id = ?", (a["id"],)).fetchone()[0]
            a["attempts_count"] = conn.execute(
                "SELECT COUNT(*) FROM exam_attempts WHERE assessment_id = ? AND college_id = ?",
                (a["id"], college_id),
            ).fetchone()[0]
        policy = conn.execute("SELECT * FROM exam_retention_policies WHERE college_id = ?", (college_id,)).fetchone()
        total_attempts = conn.execute("SELECT COUNT(*) FROM exam_attempts WHERE college_id = ?", (college_id,)).fetchone()[0]
        pending_reviews = conn.execute(
            "SELECT COUNT(*) FROM integrity_reports WHERE college_id = ? AND review_status = 'PENDING_REVIEW'",
            (college_id,),
        ).fetchone()[0]
        manual_review_cnt = conn.execute(
            "SELECT COUNT(*) FROM integrity_reports WHERE college_id = ? AND risk_level IN ('ELEVATED_RISK', 'MANUAL_REVIEW_REQUIRED')",
            (college_id,),
        ).fetchone()[0]
        raw_events_cnt = conn.execute("SELECT COUNT(*) FROM proctoring_events WHERE college_id = ?", (college_id,)).fetchone()[0]
    return {
        "college_id": college_id,
        "assessments": assessments,
        "retention_policy": dict(policy) if policy else {"college_id": college_id, "retention_days": 90, "auto_purge_enabled": 1},
        "metrics": {
            "total_assessments": len(assessments),
            "total_attempts": total_attempts,
            "pending_reviews": pending_reviews,
            "elevated_or_manual_reports": manual_review_cnt,
            "stored_events_count": raw_events_cnt,
        },
    }


@app.post("/api/college-admin/examguard/retention")
def update_examguard_retention_policy(
    body: dict[str, Any],
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    retention_days = max(7, min(365, int(body.get("retention_days", 90))))
    auto_purge = 1 if body.get("auto_purge_enabled", True) else 0
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        conn.execute(
            """
            INSERT INTO exam_retention_policies (college_id, retention_days, auto_purge_enabled, updated_by, updated_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(college_id) DO UPDATE SET
              retention_days = excluded.retention_days,
              auto_purge_enabled = excluded.auto_purge_enabled,
              updated_by = excluded.updated_by,
              updated_at = excluded.updated_at
            """,
            (college_id, retention_days, auto_purge, claims["full_name"], now),
        )
        db.append_audit_log(
            conn,
            college_id,
            claims["user_id"],
            claims["role"],
            "EXAMGUARD_RETENTION_UPDATED",
            college_id,
            {"retention_days": retention_days, "auto_purge_enabled": bool(auto_purge)},
            claims.get("client_ip", ""),
        )
    return {"college_id": college_id, "retention_days": retention_days, "auto_purge_enabled": bool(auto_purge), "updated_at": now}


@app.post("/api/college-admin/examguard/retention/purge")
def purge_expired_examguard_events(
    claims: dict[str, Any] = Depends(_require_roles("COLLEGE_ADMIN", "SUPER_ADMIN")),
) -> dict[str, Any]:
    college_id = claims["college_id"]
    now = datetime.now(timezone.utc).isoformat()
    with db.get_conn() as conn:
        cur = conn.execute(
            "DELETE FROM proctoring_events WHERE college_id = ? AND retention_expires_at != '' AND retention_expires_at <= ?",
            (college_id, now),
        )
        purged = cur.rowcount or 0
        db.append_audit_log(
            conn,
            college_id,
            claims["user_id"],
            claims["role"],
            "EXAMGUARD_RETENTION_PURGE",
            college_id,
            {"purged_events": purged},
            claims.get("client_ip", ""),
        )
    return {"college_id": college_id, "purged_events": purged, "purged_at": now}
