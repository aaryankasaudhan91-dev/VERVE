# VERVE — End-to-End User Workflows

## 1. College Admin Onboarding (Creating a Tenant)
1. **Register Institution:** Submit college name, AISHE code, university affiliation, official website, official email, approved student email domain(s), and T&P officer details.
2. **Email & Institution Validation:** Verify email ownership (OTP/link) and run automated duplicate + AISHE/domain consistency checks.
   - *Pass:* Status becomes `ACTIVE` → `college_id` provisioned automatically.
   - *Conflict/Uncertain:* Routed to `REVIEW_REQUIRED` for Platform Super Admin manual review.
3. **Activate Workspace:** First College Admin sets password + MFA, configures departments/batches, uploads the authorized student roster, and invites T&P Officers and Faculty Evaluators.

---

## 2. Student Workflow (Continuous Placement-Readiness Loop)
1. **Join College Tenant (Dual Onboarding):**
   - *Method A (Invite):* Open T&P invitation link/code, verify email, enter registration number.
   - *Method B (College Domain):* Select college, verify approved college email domain, enter registration number.
   - System matches against the T&P roster → Membership becomes `ACTIVE` (unmatched students route to `PENDING_VERIFICATION`).
2. **Auto-Populated Skill Profile & Safe Code Import:**
   - Grant explicit, revocable read-only consent to link GitHub, LeetCode, projects, labs, and certificates (no PDF resume upload required).
   - Review and correct AI-extracted skill claims (`DECLARED` / `EVIDENCE_SUBMITTED` — never automatically `VERIFIED`).
3. **3-Round Mock Drive & Verification:**
   - Pick a target role and complete Round 1 (30Q Aptitude), Round 2 (2Q Sandboxed Coding), and Round 3 (Role AI Interview).
   - Receive a coach-style **Personal Report** and update the **Verified Skill Graph**.
4. **Target Companies & Gap-Bridging:**
   - View best-fit companies with 2-part match scores (`Verified Match %` + `Evidence Completeness %`).
   - Complete prerequisite-ordered practice sets and mini-projects that generate new verifiable proof.
5. **1-Click Resume, Drives, Eligibility & Offers:**
   - Generate a recruiter-ready resume in 1 click.
   - Check deterministic drive eligibility with exact pass/fail reasons (and submit an appeal if needed), apply, track interviews, and accept/decline offers.
6. **My Privacy & Consent:** View plain-language score explanations, control recruiter visibility, and revoke GitHub/LeetCode access anytime.

---

## 3. T&P Officer Workflow
1. **Cohort Readiness & Proactive Training:** Review the Cohort Skill Heatmap and Industry Skill-Gap Profiler alerts; schedule pre-season workshops.
2. **HITL Reviews:** Review Predictive Analytics mentoring suggestions (never auto-labeling students "at-risk"), student eligibility appeals, and shortlist overrides.
3. **Bulk Outreach & Drive Auto-Allocation:** Send 1-click bulk company invitations, track replies, and confirm clash-free drive slots proposed by the email-parsing agent.
4. **Eligibility Rules & Mock Drive Setup:** Configure versioned eligibility rules once per drive; manage aptitude/coding banks and AI interview rubrics.
5. **Fairness Check & NAAC/NIRF Export:** Review Four-Fifths + Fisher's Exact fairness alerts and export 1-click accreditation reports (PDF/Excel).

---

## 4. Recruiter / Company Workflow
1. **Company Registration:** Register centrally, get verified, and receive authorization for specific college drives.
2. **Define Role Requirements:** Set mandatory eligibility criteria, required verified skills, must-have floors, and skill weights.
3. **Evidence-Backed Talent Discovery:** Filter eligible applicants by verified skills with transparent reason codes and approved evidence summaries.
4. **Shortlist, Interview & Offer:** Review explainable shortlists (human retains final decision authority), submit rubric feedback, schedule rounds, and issue offers.

---

## 5. Faculty / Skill Evaluator Workflow
1. **Assigned Queue:** View only assigned students, project walkthroughs, viva tasks, and `DISPUTED` skill challenges.
2. **Rubric Evaluation:** Review evidence against published rubrics (never using AI-code detectors) and submit verified status + feedback.

---

## 6. Platform Super Admin Workflow
1. **Tenant Governance:** Approve/reject `REVIEW_REQUIRED` colleges and manage tenant statuses (`ACTIVE` / `SUSPENDED`).
2. **Platform Operations:** Maintain global skill taxonomy, monitor shared AI health/circuit breakers, and verify audit ledger integrity (no routine browsing of private student records).