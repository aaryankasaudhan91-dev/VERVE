# VERVE — Special Differentiators Specification

This document specifies the three high-impact differentiators locked into **VERVE** to maximize campus adoption, student inclusion, and closed-loop employability outcomes.

---

## 1. Closed-Loop "Post-Drive Retro" Feedback Engine
**Problem Solved:** Campus rejections are normally a black box—students receive silent rejections and T&P teams never learn *why* their batch struggled with a specific recruiter.

### How It Works
1. **1-Tap Recruiter Rubric Tags:** When a recruiter shortlists or declines a candidate in `/recruiter/drives/:id`, they select 1–2 structured competency tags (e.g., *"Strong DSA, weak SQL indexing"*, *"Clear API design"*, *"Needs system-design practice"*) instead of writing free-text essays.
2. **Anonymized Drive Aggregation:** After a drive closes, VERVE aggregates all structured tags across the drive (preserving individual candidate privacy) and computes the top 3 recurring skill bottlenecks.
3. **Automatic Heatmap & Training Loop:**
   - Feeds directly into the T&P **Cohort Skill Heatmap** (`/tp/analytics`) with a *"Post-Drive Retro"* badge.
   - Generates a concrete T&P action card (e.g., *"62% of declined candidates in Drive X missed SQL indexing → Schedule SQL Workshop for next batch"*).
   - Surfaces constructive, non-stigmatizing takeaways on the student's **Personal Learning Path**.

### Schema & UI Additions
- **PostgreSQL Table:** `drive_retro_feedback (id, college_id, drive_id, application_id, recruiter_id, rubric_tags JSONB, outcome, created_at)` with RLS enforced on `college_id`.
- **UI Colors:** Rubric tags rendered in **Warm Indigo** (`#4338CA` / `#818CF8`) on Recruiter cards and **Gentle Orange / Emerald** trend pills on the T&P Heatmap.

---

## 2. Bilingual Concept-to-Interview Coach
**Problem Solved:** With polytechnic and Tier-2/3 employability lagging significantly behind metro CS/IT averages, many technically capable students fail interviews due to English fluency anxiety rather than a lack of engineering skill.

### How It Works
1. **Optional Language Toggle in Round 3 Mock Interviews:** Inside `/student/mock-drive` (Round 3), students can toggle **Bilingual Practice Mode** (Hindi, Marathi, or Hinglish alongside English).
2. **Two-Track Evaluation (Fairness by Design):**
   - **Track A — Technical Logic Score:** Evaluates the student's core technical reasoning independently of English polish.
   - **Track B — Interview English Coaching:** Translates and refines the student's own technical explanation into crisp, structured interview English (showing *"What you explained"* → *"How to phrase it in a technical interview"*).
3. **Accessibility First:** Works seamlessly in both **Voice** and **Text-Only Alternative** modes so students with slow internet or quiet-space constraints are never penalized.

### Schema & Prompt Boundaries
- **PostgreSQL Column:** Add `practice_language` and `bilingual_coaching_notes JSONB` to `assessment_attempts`.
- **Strict Boundary:** Used strictly for practice and coaching inside Mock Drives; never used to infer personality or penalize accents.

---

## 3. Built-In "DPDP May 2027 Readiness Pack" for Colleges
**Problem Solved:** India's DPDP Act 2023 and DPDP Rules 2025 place educational institutions on a strict compliance deadline of **May 13, 2027**, with heavy penalties for safeguard failures. Most colleges lack the tooling to manage student consent, under-18 rules, and grievance SLAs.

### How It Works
1. **Standalone, Itemized Consent Notices:** Separates placement data consent (GitHub read-only sync, recruiter profile sharing, mock interview storage) from general Terms & Conditions.
2. **Immutable Consent Receipts:** Every grant or 1-click revocation writes a timestamped, purpose-linked receipt to `consent_records` and chains critical events into `ledger_records`.
3. **Rule 10 Under-18 Guardrail:** Automatically checks student DOB during onboarding; if under 18, gates activation behind **verifiable parental/guardian consent** and locks out all behavioral monitoring.
4. **30-Day Grievance & Appeal Tracker:** Tracks student data-correction requests, eligibility appeals, and privacy grievances with SLA countdown timers for the College Admin / Data Protection Officer.
5. **1-Click Compliance Export:** Generates a college-ready **DPDP Readiness Audit Pack (PDF)** from `/tp/governance` summarizing active consents, revocations, retention schedules, and tenant isolation status.

### Schema Additions
- **PostgreSQL Table:** Extend `consent_records` with `purpose_code`, `notice_version`, `is_minor`, `parental_consent_verified`, and add `grievance_tickets (id, college_id, student_id, category, status, sla_due_at, resolved_by, created_at)`.