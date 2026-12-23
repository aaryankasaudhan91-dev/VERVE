# VERVE — Verified Employability & Recruitment Verification Engine

**VERVE** is a full-stack, multi-tenant campus placement, verified skill graph, EdTech upskilling, and AI-assisted proctoring platform built with **FastAPI + SQLite** on the backend and **React 19 + TypeScript + Vite** on the frontend.

It enforces strict tenant isolation (`college_id` derived server-side from verified sessions), deterministic rule-based eligibility and matching (no opaque AI rejections), tamper-evident SHA-256 audit logging, and **India DPDP Act 2023 / Rules 2025** readiness.

---

## Key Modules & Role Portals

### 1. Student Portal ([StudentPortal.tsx](frontend/src/components/StudentPortal.tsx))
- **Sign-up and tenant isolation:** An email address from the college domain opens a student account. Any other email waits for a college admin.
- **Student profile:** Contact email, GitHub, LinkedIn, projects and marksheet (`PUT /api/student/profile`). Branch, CGPA and admission year come from the college and cannot be changed by the student.
- **Verified Skill Graph & Safe Imports:** Connect read-only revocable GitHub/LeetCode signals (`POST /api/student/connectors/import`) or submit lab/certificate/competition evidence (a file or link is required before faculty can verify a skill), complete with status badges (`VERIFIED`, `ASSESSED`, `CLAIMED`, `EXPIRED`) and expiry tracking.
- **Resume and portable credentials:** Download a verified PDF resume (`GET /api/student/resume/pdf`), export an **Open Badges 3.0 / W3C Verifiable Credential** (`GET /api/student/credentials/vc`), and record consent to move records to another college (`POST /api/student/transfer`).
- **Campus Jobs & 1-Click Apply:** View and apply to T&P-approved Recruiter roles matching the student's **Branch** and **Admission Year** (`POST /api/student/drives/{drive_id}/apply`).
- **Mock drive** ([MockDrive.tsx](frontend/src/components/MockDrive.tsx)): A 45-minute practice drive with 15 aptitude questions, 2 coding problems run against hidden tests, and 2 interview answers. The server marks it. A refresh does not lose the attempt, and the report shows what to work on (`/api/student/mock-drive`).
- **Coding practice** ([Practice.tsx](frontend/src/components/Practice.tsx)): `Python` and `SQL` problems that run against real tests. A wrong answer shows the failing test and a hint. Hints come from Gemini when `GEMINI_API_KEY` is set, and from the question bank otherwise.
- **Interview coach:** Answer in Hindi, Marathi, Hinglish or English. VERVE looks for the key points and shows how to say each one in English. It matches words and does not judge meaning.
- **Privacy:** Control recruiter visibility and saved GitHub/LeetCode usernames, download all data, or erase the account.

### 2. EdTech Learning Courses & Workshops ([CoursesPortal.tsx](frontend/src/components/CoursesPortal.tsx))
- **Student Course Catalog & Player:** Skill-gap recommendations with Warm Indigo tags, module syllabus sidebar, embedded video lessons, Markdown study notes, deterministic MCQ checkpoint quizzes, and a **Capstone** (requires a link to the work; the skill is verified only after faculty review).
- **Course builder:** Create a course with lessons and a final project, or an online or on-campus workshop. The college admin approves both. Courses can be assigned by branch.

### 3. VERVE ExamGuard — Proctored Assessment System ([ExamGuardWorkspace.tsx](frontend/src/components/ExamGuardWorkspace.tsx), [TpExamGuardPortal.tsx](frontend/src/components/TpExamGuardPortal.tsx))
- **Pre-Test Integrity Notice & Consent Gate:** Mandatory acknowledgment of rules, technical scope disclosure, and optional client-side webcam presence consent before timer or questions load.
- **Unified Enforcement (Practice & Secure Modes):** Enforces `requestFullscreen()`, tab visibility (`visibilitychange`), window focus (`window.blur`), clipboard (`copy`/`cut`/`paste`), context menu, and navigation locks.
- **Optional camera check:** Off by default. Runs in the browser and is never stored or sent. Warns when the camera is covered or disconnected, and, where the browser has face detection, when nobody or more than one person is visible.
- **Audio Alert & Unified 3-Strike Auto-Termination:** Plays a Web Audio warning beep on any violation and increments one overall warning counter; Strike 3 immediately terminates and submits (`AUTO_SUBMITTED_VIOLATION_LIMIT`).
- **Voluntary Early Exit:** Persistent **End Test** button cleanly closes the attempt (`VOLUNTARY_EXIT`).
- **Officer review:** Timeline of warnings, and a human decision to clear, flag or allow a retake. A placement test counts once, and the server enforces the time limit.

### 4. Recruiter Portal ([RecruiterPortal.tsx](frontend/src/components/RecruiterPortal.tsx))
- **Role & Requirement Builder:** Create job roles (`POST /api/recruiter/roles`) with CTC, Work Mode, Job Description, CGPA/Branch rules, and required skills. Recruiter-created roles enter `PENDING_TP_APPROVAL` until approved by a T&P Officer.
- **Evidence-Backed Talent Discovery:** Filter candidates by Branch, College Admission Year, Minimum CGPA, and Verified Skills, or toggle **Skills-First Blind Mode**. Candidate cards display College Name, 2-Part Match (`Verified Match %` + `Skills Proven`), semantic skill chips, explainable reason strips, and a slide-over **Applicant Profile & Evidence Drawer** (Email, GitHub, LinkedIn, Applied Jobs, Projects, Student Marksheet download).
- **5-Column Bento Drive Pipeline Board:** Human-controlled stage transitions (`ELIGIBLE → SHORTLISTED → INTERVIEWING → OFFERED → DECLINED`) with interview scheduling, offer issuance, and **Closed-Loop Post-Drive Retro** 1-tap feedback tags.
- **Recruiter profile and scope:** Recruiters see and act on their own company's jobs only. The company name is fixed when the college approves the account.

### 5. T&P Officer Portal ([App.tsx](frontend/src/App.tsx), [TpExamGuardPortal.tsx](frontend/src/components/TpExamGuardPortal.tsx))
- **Recruiter Offer Approval Gate:** Approve or reject Recruiter job roles and configure allowed **Branches** and **Admission Years** (`POST /api/tp/drives/{drive_id}/approve`).
- **Operations:** Placement agent that drafts shortlists, interview times and training for the officer to approve, skill gaps across open jobs, test builder with a question bank, mock drive results, and NAAC figures counted from real offers.

### 6. College Admin Dedicated Governance Portal ([CollegeAdminPortal.tsx](frontend/src/components/CollegeAdminPortal.tsx))
- **Monitor Students Progress:** Track student CGPA, verified skills count, enrolled courses & avg completion %, exams taken, and job applications.
- **Verify & Validate Accounts:** Approve or suspend `STUDENT`, College Faculty (`EVALUATOR`), `TP_OFFICER`, and `RECRUITER` memberships (new staff and recruiters stay pending until approved) (`POST /api/college-admin/members/{id}/validate`).
- **Control T&P Courses & Workshops:** Approve, disable, or delete T&P-created courses and workshops (`POST /api/college-admin/courses/{id}/control`).

### 7. Faculty Evaluator & Platform Super Admin
- **Faculty Evaluator (`EVALUATOR`):** Scoped review queue (`EVIDENCE_SUBMITTED` / `DISPUTED` only) and rubric-based verification (`GET /api/evaluator/queue`, `POST /api/evaluator/review/{id}`).
- **Platform Super Admin (`SUPER_ADMIN`):** College registration validation queue, tenant suspension/reactivation, system health, tamper-evident ledger chain verification (`GET /api/ledger/verify`), global ESCO/O*NET/NSQF taxonomy, and logged time-limited support access.

---

## Directory Layout

- `backend/` — Python FastAPI application (`app/main.py`, `app/db.py`, `app/engines.py`, `app/practice.py`, `app/sandbox.py`, `app/config.py`) and test suite (`tests/test_verve_backend.py`).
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
   # Optional: enables Gemini hints in coding practice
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

- **Backend Integration & Compliance Tests:**
  ```powershell
  cd backend
  pytest -v
  ```
- **Frontend TypeScript Check & Production Build:**
  ```powershell
  cd frontend
  npm run build
  ```
