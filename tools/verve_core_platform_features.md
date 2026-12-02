# VERVE — Core Platform Features

## 1. Student-Facing Features
1. **Auto-Populated Skill Profile & 1-Click Resume:**
   - Pulls read-only data (with revocable consent) from GitHub (repos, commits), LeetCode (solved problems), labs, projects, and certificates.
   - Generates recruiter-ready PDF resumes in one click — students never have to upload static PDFs.
2. **Safe Code Import & Evidence-Gated Skill Graph:**
   - Every skill is mapped to ESCO / O*NET / NSQF standards and carries an explicit state (`Declared`, `Evidence Submitted`, `Assessed`, `Verified`, `Expired`, `Disputed`), evidence links, and expiry countdown.
   - Supports non-repo evidence (lab work, competitions, certificates) so non-CS students are never disadvantaged.
   - Supports portable verifiable credentials (Open Badges 3.0 / W3C VC).
3. **3-Round Mock Drive & Personal Report:**
   - **Round 1 (Aptitude):** 30 unique questions per student via parametric templates.
   - **Round 2 (Machine Test):** 2 coding questions (10 marks each) executed in a sandboxed runner.
   - **Round 3 (AI Role Interview):** Role-specific questions with rubric-guided feedback (voice or text alternative).
   - **Personal Report:** Coach-style breakdown of score per round, weak topics, exact marks lost, and next steps.
4. **Target Companies & Gap-Bridging Learning Path:**
   - Displays best-fit target companies with a 2-part match indicator (`Verified Match %` + `Evidence Completeness %`).
   - Generates a prerequisite-ordered roadmap of practice sets and mini-projects that create **new verifiable proof**.
5. **My Drives, Deterministic Eligibility & Appeals:**
   - Shows upcoming drives, exact pass/fail reasons, 1-click apply, and a calm **Request T&P Review** appeal flow.
6. **My Privacy & Consent Dashboard:**
   - Plain-language score explanations, recruiter visibility preview, and 1-click revoke toggle for GitHub/LeetCode access (DPDP Act 2023 compliant).

---

## 2. T&P Officer & College Admin Features
1. **Cohort Skill Heatmap & Reports:**
   - Interactive heatmap of weak skills across batch, branch, and college, tracking before-vs-after workshop impact and downloadable PDF/Excel reports.
2. **Industry Skill-Gap Profiler Agent:**
   - Scans live tech job descriptions to detect rising skills (e.g., Docker, FastAPI), compares them against batch verified skills via the Batch Vulnerability Index, and alerts officers to schedule proactive training.
3. **Predictive Placement Analytics Agent (HITL-Gated):**
   - Forecasts batch placement readiness 6 months pre-season and proposes an early mentoring list for T&P Officer review — no student is labeled "at-risk" without human sign-off.
4. **Bulk Recruiter Mailing & Clash-Free Drive Auto-Allocation:**
   - 1-click bulk invitation mailing to the company database with reply tracking.
   - Email-reading agent parses company replies and proposes clash-free drive slots on a unified calendar for T&P confirmation.
5. **Versioned Eligibility Rules & Mock Drive Setup:**
   - Declarative rule builder (CGPA, branch, backlogs, verified skills) with version history and appeal/override logging.
   - Question bank manager for aptitude/coding tests and rubric reviewer for AI interviews.
6. **Fairness Check & 1-Click Accreditation Reporting Suite:**
   - Automated Four-Fifths + Fisher's Exact Test fairness monitoring across gender, category, and branch.
   - 1-click export of NAAC / NIRF-ready placement reports (placement numbers, salary stats, higher studies, branch-wise outcomes).

---

## 3. Recruiter, Evaluator & Platform Governance Features
1. **Evidence-Backed Talent Discovery (Recruiters):** Searchable eligible candidates filtered by verified skills with transparent reason codes and approved evidence summaries — no secret black-box scores.
2. **Split-Screen Evidence Review (Evaluators):** Rubric-based grading for repo walkthroughs, live modification tasks, and `DISPUTED` skill challenges.
3. **Multi-Tenant Governance & Tamper-Evident Audit Ledger (Super Admin):** Automated AISHE/domain college onboarding (with manual exception review), global taxonomy management, and SHA-256 hash-chained audit verification.