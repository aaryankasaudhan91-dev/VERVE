<p align="center">
  <img src=".github/repo-card.png" alt="VERVE: Campus hiring with verified skills and proctored tests." width="100%" />
</p>

# VERVE — Verified Employability & Recruitment Verification Engine

**VERVE** is a full-stack, multi-tenant campus placement, verified skill graph, EdTech upskilling, and AI-assisted proctoring platform built with **FastAPI + SQLite** on the backend and **React 19 + TypeScript + Vite** on the frontend.

It enforces strict tenant isolation (`college_id` derived server-side from verified sessions), deterministic rule-based eligibility and matching (no opaque AI rejections), tamper-evident SHA-256 audit logging, and **India DPDP Act 2023 / Rules 2025** readiness.

---

## Key Modules & Role Portals

### 1. Student Portal ([StudentPortal.tsx](frontend/src/components/StudentPortal.tsx))
- **Dual Onboarding & Multi-Tenant Isolation:** Supports T&P invite codes or verified college email domains (`college-nit-demo`, `college-ltce-demo`).
- **Editable Student Portfolio & Academic Record:** Manage College Admission Year (auto-syncing Batch Year), Contact Email, GitHub Profile, LinkedIn URL, multiple Projects, and PDF/Image Student Marksheets (`PUT /api/student/profile`).
- **Verified Skill Graph & Safe Imports:** Connect read-only revocable GitHub/LeetCode signals (`POST /api/student/connectors/import`) or submit lab/certificate/competition evidence, complete with status badges (`VERIFIED`, `ASSESSED`, `CLAIMED`, `EXPIRED`) and expiry tracking.
- **1-Click Verified PDF Resume & Portable Credentials:** Download a clean verified PDF resume (`GET /api/student/resume/pdf`), export **Open Badges 3.0 / W3C Verifiable Credentials** (`GET /api/student/credentials/vc`), and run consented cross-college record transfers (`POST /api/student/transfer`).
- **Campus Jobs & 1-Click Apply:** View and apply to T&P-approved Recruiter roles matching the student's **Branch** and **Admission Year** (`POST /api/student/drives/{drive_id}/apply`).
- **Gemini AI Socratic Coding Coach:** Pick a programming language (`Python`, `JavaScript`, `Java`, `C++`, `SQL`) and topic to generate tailored practice problems (`POST /api/student/practice/generate`). Submit code attempts with exact errors/expectations to receive **What Went Wrong**, **Conceptual Corrections**, **Guiding Questions**, and **Edge Cases & Tests** via Gemini (`GEMINI_API_KEY`) or deterministic fallback (`POST /api/student/practice/evaluate`).
- **Bilingual Concept-to-Interview Coach:** Practice Round 3 interviews in `Hinglish`, `Hindi`, `Marathi`, or `English` with Two-Track scoring (Track A Technical Logic + Track B Interview English coaching).
- **Privacy & DPDP Consent Dashboard:** Toggle recruiter discovery visibility, submit 30-day SLA data-correction grievances, or trigger right-to-erasure.

### 2. EdTech Learning Courses & Workshops ([CoursesPortal.tsx](frontend/src/components/CoursesPortal.tsx))
- **Student Course Catalog & Player:** Skill-gap recommendations with Warm Indigo tags, module syllabus sidebar, embedded video lessons, Markdown study notes, deterministic MCQ checkpoint quizzes, and a **Capstone Proof Check** (`>=70%` updates `skill_verifications` and `audit_logs`).
- **T&P Curriculum Studio:** Dedicated separate forms to create structured **Courses with Materials** (multiple video/notes modules + Capstone) or **Workshops** (`Virtual` online link or `In-Person` campus venue), plus cohort assignment by branch.

### 3. VERVE ExamGuard — Proctored Assessment System ([ExamGuardWorkspace.tsx](frontend/src/components/ExamGuardWorkspace.tsx), [TpExamGuardPortal.tsx](frontend/src/components/TpExamGuardPortal.tsx))
- **Pre-Test Integrity Notice & Consent Gate:** Mandatory acknowledgment of rules, technical scope disclosure, and optional client-side webcam presence consent before timer or questions load.
- **Unified Enforcement (Practice & Secure Modes):** Enforces `requestFullscreen()`, tab visibility (`visibilitychange`), window focus (`window.blur`), clipboard (`copy`/`cut`/`paste`), context menu, and navigation locks.
- **Webcam Presence & Head-Turn Detection:** Client-side video monitoring (`NO_FACE_DETECTED`, `MULTIPLE_FACES_DETECTED`, `LOOKING_AWAY` left/right head turn, `CAMERA_DISCONNECTED`) with zero video stream storage.
- **Audio Alert & Unified 3-Strike Auto-Termination:** Plays a Web Audio warning beep on any violation and increments one overall warning counter; Strike 3 immediately terminates and submits (`AUTO_SUBMITTED_VIOLATION_LIMIT`).
- **Voluntary Early Exit:** Persistent **End Test** button cleanly closes the attempt (`VOLUNTARY_EXIT`).
- **TPO Integrity Reports & Review:** Rule-based risk levels (`CLEAN_LOW_RISK`, `ELEVATED_RISK_WARNING`, `HIGH_PRIORITY_MANUAL_REVIEW`), chronological event timelines, and human review sign-off (`REVIEWED_CLEARED` / `REVIEWED_FLAGGED`).

### 4. Recruiter Portal ([RecruiterPortal.tsx](frontend/src/components/RecruiterPortal.tsx))
- **Role & Requirement Builder:** Create job roles (`POST /api/recruiter/roles`) with CTC, Work Mode, Job Description, CGPA/Branch rules, and required skills. Recruiter-created roles enter `PENDING_TP_APPROVAL` until approved by a T&P Officer.
- **Evidence-Backed Talent Discovery:** Filter candidates by Branch, College Admission Year, Minimum CGPA, and Verified Skills, or toggle **Skills-First Blind Mode**. Candidate cards display College Name, 2-Part Match (`Verified Match %` + `Skills Proven`), semantic skill chips, explainable reason strips, and a slide-over **Applicant Profile & Evidence Drawer** (Email, GitHub, LinkedIn, Applied Jobs, Projects, Student Marksheet download).
- **5-Column Bento Drive Pipeline Board:** Human-controlled stage transitions (`ELIGIBLE → SHORTLISTED → INTERVIEWING → OFFERED → DECLINED`) with interview scheduling, offer issuance, and **Closed-Loop Post-Drive Retro** 1-tap feedback tags.
- **Recruiter Profile:** Editable Work Email, Company Name, Designation, and LinkedIn Profile URL (`GET/PUT /api/recruiter/profile`).

### 5. T&P Officer Portal ([App.tsx](frontend/src/App.tsx), [TpExamGuardPortal.tsx](frontend/src/components/TpExamGuardPortal.tsx))
- **Recruiter Offer Approval Gate:** Approve or reject Recruiter job roles and configure allowed **Branches** and **Admission Years** (`POST /api/tp/drives/{drive_id}/approve`).
- **Cohort Analytics & Operations:** Branch/skill heatmaps, JD Industry Skill-Gap scanner, bulk recruiter invitations & slot calendar, HITL approval queue, Four-Fifths fairness audit, ERP/SIS sync, skill aliases, and 1-click **NAAC / NIRF CSV** & **DPDP Readiness Pack PDF** exports.

### 6. College Admin Dedicated Governance Portal ([CollegeAdminPortal.tsx](frontend/src/components/CollegeAdminPortal.tsx))
- **Monitor Students Progress:** Track student CGPA, verified skills count, enrolled courses & avg completion %, exams taken, and job applications.
- **Verify & Validate Accounts:** Approve or suspend `STUDENT`, College Faculty (`EVALUATOR`), and `TP_OFFICER` memberships (`POST /api/college-admin/members/{id}/validate`).
- **Control T&P Courses & Workshops:** Approve, disable, or delete T&P-created courses and workshops (`POST /api/college-admin/courses/{id}/control`).

### 7. Faculty Evaluator & Platform Super Admin
- **Faculty Evaluator (`EVALUATOR`):** Scoped review queue (`EVIDENCE_SUBMITTED` / `DISPUTED` only) and rubric-based verification (`GET /api/evaluator/queue`, `POST /api/evaluator/review/{id}`).
- **Platform Super Admin (`SUPER_ADMIN`):** College registration validation queue, tenant suspension/reactivation, system health, tamper-evident ledger chain verification (`GET /api/ledger/verify`), global ESCO/O*NET/NSQF taxonomy, and logged time-limited support access.

---

## Directory Layout

- `backend/` — Python FastAPI application (`app/main.py`, `app/db.py`, `app/engines.py`, `app/sandbox.py`, `app/config.py`) and test suite (`tests/test_verve_backend.py`).
- `frontend/` — React 19 + TypeScript + Vite app (`src/App.tsx`, `src/api/client.ts`, `src/components/`, `tokens.css`, `public/stitch/`).
- `tools/` — Product specifications, design system docs, compliance guides, and special differentiator specs.
- `verve_harness/` & `harness2/` — Benchmark harness adapter and token/build validation scripts.

---

## Environment Configuration

1. **`backend/.env`** (copy from `backend/.env.example`):
   ```env
   BACKEND_HOST=127.0.0.1
   BACKEND_PORT=8000
   FRONTEND_ORIGIN=http://127.0.0.1:5173,http://localhost:5173
   DATABASE_PATH=./verve.db
   VERVE_ENV=development
   VERVE_TOKEN_SECRET=verve-dev-secret-change-in-prod-9f2c8a14
   DPDP_COMPLIANCE_MODE=strict
   # Optional: enables live Gemini 2.5 Flash Socratic Practice Coach
   GEMINI_API_KEY=
   ```
   > **Security Note:** Always keep `GEMINI_API_KEY` in `backend/.env` only—never in `frontend/.env`.

2. **`frontend/.env`** (copy from `frontend/.env.example`):
   ```env
   VITE_API_BASE_URL=http://127.0.0.1:8000
   ```

---

## Running Locally

### 1. Install Dependencies & Seed Database
```powershell
cd backend
pip install -r requirements.txt
python -c "from app import db; db.init_db(); db.seed_synthetic_data(); print('DB ready')"
```

### 2. Start Backend Server
```powershell
cd backend
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Start Frontend Dev Server
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://127.0.0.1:5173`** in your browser.

---

## Demo Accounts (Seeded Tenants)

Default synthetic password (overrideable via `VERVE_SYNTHETIC_DEV_PASS`): **`Verve#Campus2026!`**

| Role | Email | College Tenant | MFA |
| --- | --- | --- | --- |
| Student | `aarav.sharma@nitdemo.ac.in` | NIT Demo Institute (`college-nit-demo`) | No |
| T&P Officer | `rajesh.rao@nitdemo.ac.in` | NIT Demo Institute (`college-nit-demo`) | Yes (any 6-digit OTP in dev) |
| College Admin | `admin@nitdemo.ac.in` | NIT Demo Institute (`college-nit-demo`) | Yes |
| Faculty Evaluator | `priya.nair@nitdemo.ac.in` | NIT Demo Institute (`college-nit-demo`) | No |
| Recruiter | `hiring@acmecloud.example` | NIT Demo Institute (`college-nit-demo`) | No |
| Super Admin | `governance@verve.example` | Platform | Yes |
| Student (Tenant 2) | `aditya.rao@ltce.edu.in` | LTCE Demo College (`college-ltce-demo`) | No |

---

## Verification & Testing

- **Backend Integration & Compliance Tests (5 test suites):**
  ```powershell
  cd backend
  pytest -v
  ```
- **Frontend TypeScript Check & Production Build:**
  ```powershell
  cd frontend
  npm run build
  ```
