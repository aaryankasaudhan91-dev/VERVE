# VERVE — 8-Week Pilot Roadmap & Legacy Merge Strategy

## 1. Legacy Repository Merge Strategy (EPN + Synapse LOS v2.0)

### Base Repository: `EPN` (PostgreSQL 16 + HITL + Ledger)
- **Salvage:** PostgreSQL 16 migrations (`backend/src/db/`), SHA-256 hash-chained tamper-evident ledger (`services/ledger.js`), HITL approval workflow (`routes/approvals.js`, `ApprovalCard.tsx`), audit middleware (`middleware/auditLogger.js`), agent orchestrator + circuit breaker pattern, and Docker/Nginx setup.
- **Refactor:** Add multi-tenant `college_id` + PostgreSQL RLS to all tables; replace open registration and flat roles with AISHE/domain college onboarding and 7 placement roles; upgrade `knowledge_graph` into the Evidence-Gated Verified Skill Graph; move in-memory circuit breakers to Redis.
- **Drop:** Auto-exposed student risk badges, `Parent` role/dashboard, hardcoded demo credentials (`Password123!`), and K-12 worksheets/flashcards.

### Cherry-Picked Assets: `Synapse LOS v2.0`
- **Salvage:** Multi-provider AI Agent Router (Groq/Gemini) + zero-budget deterministic scoring rule, Cohort Heatmap UI (`InsightsHub.tsx`), and interactive MCQ Taker (`CourseHub.tsx`) for Round 1 Aptitude.
- **Drop:** MongoDB Atlas, Electron Desktop & Capacitor Mobile shells, camera/mic cognitive monitoring, `SOSToolkit.tsx`, K-12 CBSE/NEP syllabus, and offline localStorage queuing for assessments.

---

## 2. 8-Week Single-College Pilot Roadmap

| Timeline | Phase | Core Deliverables | Exit Condition |
| :--- | :--- | :--- | :--- |
| **Week 1** | **Foundation & Design** | Lock PostgreSQL 16 multi-tenant schema + RLS policies, ESCO/O*NET skill taxonomy (5–10 core skills), Light/Dark `tokens.css`, and role wireframes. | Schema, taxonomy, and UI tokens approved. |
| **Week 2** | **Identity & Tenants** | College registration (AISHE/domain validation), dual student onboarding (invite + domain + roster check), RBAC, MFA, and automated cross-tenant leak tests. | College A/B isolation tests pass in CI. |
| **Week 3** | **Evidence & Profile** | Read-only GitHub/LeetCode OAuth importer, `pgvector` skill mapping, AI extraction + student correction UI, Evidence-Gated Skill Graph, and 1-Click Resume. | Extraction precision/recall measured on test set. |
| **Week 4** | **3-Round Mock Drive** | Parametric 30Q Aptitude engine, sandboxed 2Q Coding runner with hidden tests, Role AI Interview (voice + text alternative), and Personal Report. | End-to-end repeatable verification works. |
| **Week 5** | **Gap-Bridging & Roles** | Recruiter role builder (must-have floors + weights), 2-part explainable matching, and Knapsack/DAG Gap-Bridging roadmap. | Explainable match & gap reports verified. |
| **Week 6** | **Eligibility & Drives** | Deterministic versioned eligibility engine + appeals, drive creation, bulk recruiter mailing, and clash-free drive calendar. | All eligibility boundary & edge-case tests pass. |
| **Week 7** | **T&P Intelligence & HITL** | Cohort Skill Heatmap, Industry Skill-Gap Profiler, HITL approval queue (early mentoring + overrides), Fairness Monitor, and 1-Click NAAC/NIRF export. | Full T&P and Recruiter workflows operational. |
| **Week 8** | **Hardening & Pilot** | Security/privacy review (DPDP Act 2023), SHA-256 ledger verification, synthetic demo seeding, user testing, and single-college pilot launch. | Pilot baseline metrics and risk review complete. |