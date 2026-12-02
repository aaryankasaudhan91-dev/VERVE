# VERVE — Product Requirements Document (PRD)

**Project Name:** VERVE — Verified Employability & Recruitment Verification Engine  
**Domain:** EdTech / Multi-Tenant Campus Placement Intelligence (Quasar 5.0)  
**Core Mandate:** Move campus placements from static PDF resumes and spreadsheet-based filtering to a continuous, evidence-first, explainable, and auditable employability ecosystem.

---

## 1. Problem Statement
Colleges and Training & Placement (T&P) departments currently run placement processes using static PDF resumes, manual spreadsheet eligibility filters, and reactive training that starts after the hiring season has already begun. This results in:
- Unverified skill claims that are difficult for recruiters to trust or compare.
- Uncoordinated recruitment drives with date clashes and fragmented communication.
- Late training interventions that leave students unprepared for target roles.
- Lower placement conversion because campus placement is fundamentally a **matching and verification problem**, not a volume problem.

> **Research Note:** The supplied problem brief cites India Skills Report 2026 figures (overall graduate employability 56.35%, CS/IT ~78–80%, polytechnic 32.92%) and notes that AI skills remain among the hardest for employers to source. Before external publication, exact report definitions, sample methodology, and page references must be verified, and employability estimates must not be presented as campus placement rates.

---

## 2. Product Vision & Closed-Loop Engine
VERVE establishes a continuous placement-readiness loop:

$$\text{Student Evidence} \rightarrow \text{Verified Skill Graph} \rightarrow \text{Gap-Bridging \& Mock Drives} \rightarrow \text{Explainable Placement Orchestration}$$

Each college operates as an isolated tenant (`college_id`) on shared SaaS infrastructure, scaling cleanly from a **single-college pilot** to **university-wide** and **multi-college networks**.

---

## 3. Non-Negotiable Product Principles
1. **Evidence-Gated Verification:** A skill is never marked `Verified` without supporting proof (practical coding tests, hidden test cases, repo walkthroughs, rubric reviews, or mentor attestation). Self-declared claims and raw GitHub links remain unverified until assessed.
2. **Explainable & Auditable Decisions:** Every eligibility result, skill match, and shortlist displays exact rules, evidence links, and plain-language reason codes. Sensitive actions are logged to an append-only, tamper-evident audit ledger.
3. **Human-in-the-Loop (HITL) Authority:** AI assists with extraction, gap analysis, practice interviews, and scheduling, but **never** autonomously rejects candidates or labels students "at-risk" without T&P Officer or Recruiter sign-off.
4. **Multi-Tenant Isolation:** One college = one isolated tenant. Private college records never leak across tenants and are never mixed into another college's AI prompts or vector searches.
5. **Privacy & DPDP Compliance by Design:** Explicit, revocable read-only code consent and full compliance with the India DPDP Act 2023 + Rules 2025 (including verifiable parental consent and zero behavioral monitoring for under-18 students).

---

## 4. Pilot MVP Scope
For the first institutional pilot, prove one complete end-to-end loop reliably rather than building disconnected screens:
- **1 college tenant** (architecture multi-tenant from Day 1).
- **5–10 core skills** across **1–2 job families** (e.g., Backend Developer, Data Analyst).
- Auto-populated student profile (read-only GitHub/LeetCode/projects) + **1-Click Resume**.
- **3-Round Mock Drive** (30Q Aptitude, 2Q Sandboxed Coding, Role AI Interview) + Personal Report.
- **Gap-Bridging Roadmap** + **Deterministic Eligibility Engine** + **Explainable Shortlist**.
- **T&P Dashboard** (Cohort Skill Heatmap, HITL Approval Queue, Fairness Check, 1-Click NAAC/NIRF Export).

---

## 5. Pilot Success Metrics
Measure all outcomes against the college's existing baseline process:
- **Evidence Coverage:** Share of student skill claims backed by assessable proof.
- **Verification Turnaround:** Time from evidence submission to verified status.
- **Skill-Gap Closure Rate:** Share of priority gaps improved after recommended learning and reassessment.
- **Eligibility Rule Accuracy:** Agreement between deterministic rule-engine outputs and authorized manual review.
- **Shortlist Relevance:** Recruiter feedback on whether recommended candidates meet role requirements.
- **Drive Coordination Time:** Reduction in time spent configuring and managing placement drives.
- **Fairness Impact Ratios:** Demographic parity checks across gender, category, and branch.