# VERVE — Security, Privacy & Compliance Guide

**Core Security Principle:** Multi-tenancy, evidence integrity, and student privacy are enforced at the **server and database layers**—never by hiding UI elements in the frontend.

---

## 1. Multi-Tenant Isolation (Defense-in-Depth)
Every college operates as an isolated tenant (`college_id`). A single bug in an API route must never expose College A's student records to College B.

1. **Server-Derived Tenant Context:** On every authenticated request, derive `college_id` strictly from the user's validated active membership in PostgreSQL. Ignore or reject any `college_id` supplied in URL parameters or request payloads that does not match the active session.
2. **PostgreSQL Row-Level Security (RLS):**
   - Every tenant-owned table includes a `NOT NULL` `college_id` column.
   - At the start of every request transaction, execute:
     ```sql
     SET LOCAL app.current_college_id = '<authenticated_college_uuid>';
     ```
   - Enforce RLS policies on all tenant-owned tables:
     ```sql
     CREATE POLICY tenant_isolation_policy ON student_profiles
     USING (college_id = current_setting('app.current_college_id')::uuid);
     ```
3. **Tenant-Scoped Object Storage:** Partition S3-compatible buckets by tenant (`/{college_id}/students/{student_id}/...`). Never make buckets public.

---

## 2. Authentication, MFA & Access Control (RBAC)
- **Password & Session Hygiene:** Hash passwords with `Argon2id` or `bcrypt` (cost $\ge 12$). Use short-lived JWT access tokens with secure `HttpOnly`, `SameSite=Lax`, `Secure` refresh cookies and server-side session revocation.
- **Mandatory MFA for Privileged Roles:** Enforce Multi-Factor Authentication (TOTP/OTP) for `Platform Super Admin`, `College Admin`, and `T&P Officer`.
- **No Auth Shortcuts:** Never ship hardcoded demo bypasses or weak default passwords (`Password123!`) in staging or production.
- **RBAC + Resource-Level Checks:** Role permissions alone are insufficient—always verify resource ownership:
  - *Students:* Own profile, evidence, assessment attempts, applications, and offers only.
  - *Evaluators:* Assigned cohorts, walkthroughs, and `DISPUTED` skill reviews only.
  - *Recruiters:* Applicants who applied to or are explicitly authorized for their assigned drives only.
  - *Super Admin:* No routine browsing of private student data; support access must be time-limited, justified, and logged.
- **Immediate Revocation:** Suspending a college or revoking a membership immediately invalidates active sessions and blocks API access.

---

## 3. File Upload, API & Sandboxed Code Execution Security
### A. File Uploads & Downloads
- Validate MIME types, magic bytes, and strict file size limits on upload.
- Scan all uploaded resumes, certificates, and project artifacts for malware before persisting.
- Serve private files exclusively via **short-lived pre-signed URLs** (e.g., 5-minute expiry) after verifying tenant and resource permissions.

### B. Round 2 Coding Machine Test Sandbox
Executing untrusted student code is a high-risk attack vector. Run all submissions inside an **ephemeral, isolated sandbox** (e.g., locked-down Docker/Firecracker microVM or Judge0):
- **Zero Network Access:** Disable outbound and inbound networking inside the runner.
- **Strict Resource Limits:** Enforce hard CPU time limits, memory caps (e.g., 256 MB), process/fork limits, and read-only root filesystems.
- **Hidden Test Isolation:** Never expose hidden test inputs or expected outputs to the student's runtime environment or client payload.

### C. API Hardening
- Enforce strict rate limiting (via Redis) on login, OTP, college registration, and AI endpoints.
- Apply `Helmet` security headers, strict CORS allowlists, and schema validation (Zod/Pydantic) on all request bodies.
- Store all API keys, DB credentials, and OAuth secrets in a secrets manager—never in source code or `.env` commits.

---

## 4. AI Security & Data Boundaries
- **Zero Cross-Tenant AI Leakage:** Never pass College A's student records into LLM prompts or `pgvector` similarity searches for College B. Always apply `college_id` filters *before* vector retrieval.
- **No Unauthorized Model Training:** Do not train shared AI models on private college data without explicit institutional governance, consent, and de-identification.
- **Prompt Injection Defense:** Treat all student resumes, GitHub READMEs, and recruiter emails as untrusted input. Separate system instructions from user data, enforce strict JSON schema validation on LLM outputs, and never let an LLM execute SQL, modify eligibility rules, or grant permissions.
- **Circuit Breakers & Cost Controls:** Enforce Redis-backed circuit breakers (e.g., 5 consecutive failures → 60s cooldown) and per-tenant daily AI usage quotas.

---

## 5. India DPDP Act 2023 + Rules 2025 Compliance
- **Notice & Explicit Consent:** Present clear, plain-language consent notices before linking GitHub/LeetCode or sharing profiles with recruiters. Record every grant and revocation in `consent_records`.
- **Read-Only, Revocable Code Access:** Request least-privilege, read-only OAuth scopes for GitHub. Revoking consent immediately deletes stored OAuth tokens and halts syncing.
- **Under-18 Protections:** If any enrolled student is under 18, enforce **verifiable parental consent** and **zero behavioral monitoring or targeted profiling**.
- **Data Minimization & Retention:** Collect only placement-relevant data. Enforce automated retention/deletion schedules for resumes, code submissions, and consented recordings, while preserving `audit_logs` and `ledger_records` for institutional accountability.
- **Breach Notification & Incident Response:** Maintain documented incident response procedures, encrypted automated backups with tested restoration, and timely breach notification workflows.

---

## 6. Tamper-Evident Audit Trail
- **Append-Only `audit_logs`:** Record actor ID, role, `college_id`, action type, target entity, policy/rule version, model/prompt version, timestamp, and IP address for all sensitive events (role changes, eligibility rule edits, HITL approvals/overrides, skill verifications, and data exports).
- **SHA-256 Hash-Chained `ledger_records`:** Chain critical verification, eligibility, and credential events (`block_index`, `data_hash`, `previous_hash`, `block_hash`) so any unauthorized database tampering is detected immediately via `GET /api/ledger/verify`.
- **No Deletion on Deactivation:** Deactivating a student or suspending a college must never delete historical audit or ledger records.

---

## 7. Mandatory Automated Security Test Suite (CI/CD Gate)
Before onboarding any additional college or deploying to production, automated tests must verify:
- [ ] **Cross-Tenant Isolation:** College A user cannot read, update, export, or infer College B records by tampering with URLs, IDs, or payloads.
- [ ] **Peer Isolation:** Student A cannot access Student B's private evidence, mock drive reports, or applications.
- [ ] **Scope Enforcement:** Evaluators only access assigned students; Recruiters only access authorized drives and in-scope applicants.
- [ ] **Revocation:** A suspended college or revoked membership loses access immediately.
- [ ] **Signed URL Expiry:** Expired or tampered file download URLs are rejected.
- [ ] **Sandbox Escape Prevention:** Coding runner blocks network calls, fork bombs, and excessive memory allocation.
- [ ] **Ledger Integrity:** `GET /api/ledger/verify` passes on clean chains and fails immediately when a test row is altered.