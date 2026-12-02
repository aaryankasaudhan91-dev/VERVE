# VERVE — Database Architecture & Schema

VERVE uses a focused **4-layer data stack** centered on **PostgreSQL 16** (replacing MongoDB from older prototypes to guarantee database-level multi-tenant Row-Level Security, ACID state machines, and relational auditability).

---

## 1. The 4-Layer Data Stack

| Layer | Technology | Role in VERVE | Tenant Isolation |
| :--- | :--- | :--- | :--- |
| **Primary Relational DB** | **PostgreSQL 16** | System of record for tenants, RBAC, Skill Graph, mock drives, eligibility rules, HITL approvals, and audit logs. | Shared DB + `college_id` + **Row-Level Security (RLS)** |
| **Vector / Semantic Search** | **`pgvector`** *(in PostgreSQL)* | Embeddings for ESCO/O*NET/NSQF skill alias mapping, live JD profiling, and learning resource retrieval. | Global taxonomy + tenant-filtered retrieval |
| **Cache, Queues & State** | **Redis** *(+ Celery / BullMQ)* | Async jobs (GitHub/LeetCode sync, sandboxed code runs, bulk mailing, NAAC exports), AI circuit breakers, OTPs, rate limits. | Tenant-namespaced keys |
| **Object / Blob Storage** | **S3-Compatible** *(S3 / R2 / MinIO)* | Private encrypted storage for certificates, project artifacts, 1-click PDF resumes, and consented recordings. | Private buckets partitioned by `/{college_id}/` + signed URLs |

---

## 2. PostgreSQL Table & Entity Map

Every tenant-owned table includes a mandatory `college_id` foreign key and composite indexes (`(college_id, id)` or `(college_id, created_at)`).

### A. Multi-Tenancy, Onboarding & Identity
- `colleges` *(Global)*: Institution identity, AISHE code, affiliation, status (`PENDING_EMAIL`, `VALIDATING`, `ACTIVE`, `REVIEW_REQUIRED`, `SUSPENDED`, `REJECTED`), tenant config.
- `college_domains` *(Tenant)*: Verified institutional email domains approved for student onboarding.
- `users` *(Global)*: Global login identities (email, password hash, MFA status) supporting multi-workspace memberships.
- `memberships` *(Tenant)*: Links `user_id` to `college_id` with role and status (`INVITED`, `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `REVOKED`).
- `invitations` *(Tenant)*: Single-use/controlled-use expiring invite tokens and T&P roster verification records.

### B. Student Profiles & Evidence-Gated Verified Skill Graph
- `student_profiles` & `academic_records` *(Tenant)*: Institution-approved branch, batch, CGPA, backlogs, encrypted read-only GitHub/LeetCode tokens, 1-click resume metadata.
- `skills` & `skill_relationships` *(Global + local aliases)*: Versioned ESCO/O*NET/NSQF DAG taxonomy with `pgvector` embeddings.
- `student_skill_claims` *(Tenant)*: Self-declared or AI-extracted skills — kept strictly separate from verified records.
- `evidence_items` *(Tenant)*: Provenance metadata for GitHub commits, LeetCode stats, labs, certificates, and S3 object keys.
- `skill_verifications` *(Tenant)*: Authoritative skill state (`DECLARED`, `EVIDENCE_SUBMITTED`, `ASSESSED`, `VERIFIED`, `NEEDS_MORE_EVIDENCE`, `EXPIRED`, `DISPUTED`), confidence score, verification method, rubric version, and decay/expiry timestamp.

### C. 3-Round Mock Drives & Gap-Bridging
- `assessments` *(Global / Tenant)*: Parametric aptitude templates, coding problems with hidden test cases, and role interview rubrics.
- `assessment_attempts` *(Tenant)*: Student attempts across all 3 rounds, sandbox execution outputs, scores per round, and Personal Reports.
- `learning_resources` *(Global / Tenant)*: Curated courses, practice sets, and evidence-producing mini-projects mapped to `skill_id` and estimated hours.
- `learning_progress` *(Tenant)*: Student gap-bridging roadmaps, task completions, and post-learning score gains.

### D. Placement Orchestration
- `companies` & `job_roles` *(Global / Tenant-Authorized)*: Central company registry plus role requirements, must-have skill floors, and weights.
- `placement_drives` *(Tenant)*: College drives, clash-free calendar slots, bulk mail tracking, and lifecycle state (`DRAFT`, `REVIEW`, `PUBLISHED`, `CLOSED`, `CANCELLED`).
- `eligibility_rules` *(Tenant)*: Versioned declarative rules (CGPA, branch, backlogs, verified skills).
- `applications` & `eligibility_evaluations` *(Tenant)*: Student applications paired with deterministic rule outputs (rule version, inputs, pass/fail reason codes, appeals, and T&P overrides).
- `shortlists`, `interviews`, `offers` *(Tenant)*: Explainable rankings, interview schedules/feedback, offer issuance, acceptance, and NAAC/NIRF outcome metrics.

### E. Governance, HITL Approvals & Compliance
- `hitl_approvals` *(Tenant)*: T&P review queue for early mentoring flags, auto-allocated drive slots, shortlist recommendations, and overrides.
- `audit_logs` *(Tenant / Global)*: Append-only record of sensitive actions, role/rule changes, exports, and AI agent invocations (agent name, model/prompt version, actor ID, policy version).
- `ledger_records` *(Tenant / Global)*: SHA-256 hash-chained tamper-evident ledger (`block_index`, `data_hash`, `previous_hash`, `block_hash`).
- `consent_records` *(Tenant)*: India DPDP Act 2023 consent and revocation logs (including verifiable parental consent for under-18s).
- `fairness_audits` *(Tenant)*: Four-Fifths disparate impact ratios and Fisher's Exact Test results across gender, category, and branch.

---

## 3. Multi-Tenant Isolation Enforcement
1. **Server-Derived Context:** Derive `college_id` strictly from authenticated server memberships; ignore or reject mismatched frontend tenant IDs.
2. **PostgreSQL RLS:** Execute `SET LOCAL app.current_college_id = '<tenant_uuid>';` per request transaction so RLS policies enforce `USING (college_id = current_setting('app.current_college_id')::uuid)`.
3. **Automated Leak Tests:** Run CI/CD tests proving College A cannot read/modify College B, Student A cannot view Student B, and Recruiters only see applicants for authorized drives.