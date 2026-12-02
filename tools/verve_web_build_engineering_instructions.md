# VERVE — Web Build & Engineering Instructions

Follow these non-negotiable engineering and product rules while building the VERVE web application.

---

## 1. Architecture & Codebase Discipline
- **Modular Monolith First:** Build one responsive Web App (`React / Next.js + TypeScript + Tailwind CSS` frontend; `Python FastAPI` or `Node/Express + FastAPI` hybrid backend; `PostgreSQL 16`). Do **not** split into microservices or build Electron desktop / Capacitor mobile shells for the MVP.
- **Strict Separation of Concerns:** Keep UI components, API clients, deterministic business rules, and AI agents cleanly separated. Never put eligibility logic, scoring math, or access-control checks in the frontend.
- **Explicit State Machines:** Validate all backend state transitions (`College`, `Membership`, `Student Skill`, `Drive`, `Application`, `Offer`) — never rely on scattered boolean flags.
- **Async Background Jobs:** Offload GitHub/LeetCode sync, sandboxed coding execution, LLM extraction, bulk mailing, and NAAC/NIRF exports to Redis queues with clear UI progress states.

---

## 2. Multi-Tenancy & Security (Non-Negotiable)
- **Never Trust Frontend Tenant IDs:** Derive `college_id` strictly from authenticated server memberships on every request.
- **Enforce PostgreSQL RLS:** Set `SET LOCAL app.current_college_id` per transaction on every tenant-owned query.
- **Workspace Switcher & MFA:** Require workspace selection for multi-membership users and enforce MFA for `Super Admin`, `College Admin`, and `T&P Officer`.
- **No Auth Shortcuts:** Never ship hardcoded demo bypasses or weak default passwords (`Password123!`) in staging/production.
- **Private File Storage:** Serve resumes, certificates, and recordings exclusively via short-lived pre-signed URLs after tenant and resource checks.

---

## 3. UI/UX & Humanized Frontend Rules
- **Light-First Theme with Dark Mode Toggle:** Implement the Emerald Trust & Warm Slate CSS variables (`tokens.css`) with Light Mode as default.
- **Zero Black-Box Numbers:** Always show 2-part match indicators (`Verified Match %` + `Evidence Completeness %`), multicolor semantic skill badges, evidence links, and plain-language eligibility reason codes.
- **Built-In Appeals & HITL Gates:** Include a visible *"Request Review / Appeal"* action on extracted skills, eligibility results, and assessments. Never auto-display "At-Risk" labels on Student Dashboards.
- **1-Click Core Workflows:** Keep 1-Click Resume Generation, 1-Click Bulk Mailing, and 1-Click NAAC/NIRF Export frictionless.

---

## 4. AI & Privacy Boundaries
- **Deterministic Code First (0 AI Tokens):** Eligibility checks, MCQ scoring, capped weighted matching, and Four-Fifths + Fisher's Exact fairness checks must run in pure, unit-tested code.
- **Schema-Validated LLM Outputs:** Enforce Pydantic/Zod JSON schemas on all LLM calls and log model/prompt versions.
- **Prohibited Signals:** Never use facial expressions, voice emotion, or AI-code-detection scores. Never mix College A's private records into College B's LLM context or vector search.
- **DPDP Act 2023:** Provide *My Privacy & Consent* with 1-click GitHub/LeetCode revocation, verifiable parental consent for under-18s, and synthetic data for public demos.

---

## 5. Testing & Verification
- **Test Tenant Isolation in Phase 1:** Automate cross-tenant leak tests before building advanced dashboards.
- **Unit-Test Eligibility Edge Cases:** Test CGPA boundaries, backlog policies, branch rules, missing values, and logged overrides.