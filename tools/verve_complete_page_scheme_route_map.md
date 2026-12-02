# VERVE — Complete Page Scheme & Route Map

Every portal shares a consistent App Shell (Top Navbar with Workspace Switcher, Theme Toggle, Notifications + Collapsible Role-Aware Sidebar) styled with the **Emerald Trust & Warm Slate** Light/Dark design system.

---

## 1. Public & Legal Pages
| Page | Route | Key Features & Color Highlights |
| :--- | :--- | :--- |
| **Home Page** | `/` | Hero (*"Placements backed by proof, not PDFs"*), Deep Emerald CTAs, 4-step loop visual, interactive role preview tabs, DPDP trust banner. |
| **Register College** | `/register-college` | Institution form (AISHE, official email, domains, T&P details) + live validation status pill (`ACTIVE` Emerald / `REVIEW_REQUIRED` Amber). |
| **Login & MFA** | `/login`, `/forgot-password` | Email/password login, OTP/MFA verification for privileged roles, password recovery. |
| **Student / Staff Join** | `/join` | Dual onboarding via T&P invite link/code or approved college email domain + registration number roster check. |
| **Workspace Selector** | `/select-workspace` | Shown for users with multiple college/company memberships. |
| **Privacy Policy** | `/privacy` | Centered reading surface with Soft Teal *"Plain-English Summary"* boxes covering DPDP Act 2023, tenant isolation, and read-only consent. |
| **Terms & Conditions** | `/terms` | Clear stakeholder rules, evidence honesty, AI assistance vs. human authority, and appeal rights. |

---

## 2. Shared Account Pages
| Page | Route | Key Features & Color Highlights |
| :--- | :--- | :--- |
| **Unified Profile** | `/profile` | Role-adaptive identity header, institution-locked academic summary (with *"Request T&P update"* link), GitHub/LeetCode status, **1-Click Resume** & *"Preview Recruiter View"*. |
| **Settings** | `/settings` | Light/Dark/System theme preview cards, MFA & active sessions, notification toggles, **Text-Only Alternative for Voice Mock Interviews**, and Tenant Settings tab (College Admin). |

---

## 3. Student Portal Pages
| Page | Route | Key Features & Color Highlights |
| :--- | :--- | :--- |
| **Student Dashboard** | `/student/dashboard` | Warm Indigo *"Next Best Step"* banner, 3 readiness summary cards, upcoming eligible drives, and named mentor/evaluator feedback. |
| **Skill Profile & 1-Click Resume** | `/student/profile` | Auto-populated profile from GitHub/LeetCode/labs/certs, AI claim review/correction, 1-click PDF resume preview & download. |
| **Verified Skill Graph** | `/student/skills` | Safe Code Import bar + interactive Skill Graph using the full Multicolor Semantic Palette + evidence drawer with appeal button. |
| **3-Round Mock Drive** | `/student/mock-drive` | 3-stage stepper (30Q Aptitude → Dark Slate 2Q Coding Runner → Role AI Interview) + coach-style Personal Report. |
| **Target Companies & Gap Path** | `/student/learning` | 2-part match bars (`Verified Match %` + `Unassessed Gap`) + prerequisite-ordered roadmap with Indigo *"Builds Verified Proof"* badges. |
| **My Drives & Eligibility** | `/student/drives` | Eligible (Emerald) vs. Ineligible (Soft Rose with plain-language reason) drive cards + 1-click apply + **Request T&P Review** drawer. |
| **Applications & Offers** | `/student/applications` | Horizontal milestone tracker (`Applied → Eligible → Shortlisted → Interviewing → Offered`), interview calendar, offer accept/decline. |
| **My Privacy & Consent** | `/student/privacy` | Plain-language *"Why this score?"* accordions, recruiter visibility controls, and 1-click GitHub/LeetCode revoke switches. |

---

## 4. College Admin / T&P Officer Portal Pages
| Page | Route | Key Features & Color Highlights |
| :--- | :--- | :--- |
| **T&P Dashboard** | `/tp/dashboard` | 4 core metric cards (Placement Rate, Verified Skill Coverage, Gap Closure, Pending HITL) + Pending Amber action strip. |
| **Cohort Skill Heatmap** | `/tp/analytics` | Calm Orange-to-Emerald matrix of weak skills across batch/branch + 1-click *"Schedule Batch Workshop"* action. |
| **Industry Skill-Gap Profiler** | `/tp/industry-gaps` | Indigo (*Live JD Demand*) vs. Emerald (*Batch Verified*) comparison chart ranked by Batch Vulnerability Index. |
| **HITL Approvals & Mentoring** | `/tp/approvals` | Pending Amber review cards for early mentoring lists, eligibility appeals, and shortlist overrides with Approve / Adjust / Dismiss buttons. |
| **Drive Calendar** | `/tp/drives` | Clash-free calendar (Confirmed drives in Emerald; email-parsed auto-slot proposals in Amber awaiting 1-click confirmation). |
| **Bulk Recruiter Mailing** | `/tp/outreach` | Reusable invite templates, company directory, 1-click bulk dispatch, and live reply tracking. |
| **Eligibility Rules & Mock Setup** | `/tp/rules-setup` | Versioned rule builder (`v1.2`) + aptitude/coding question bank manager + AI interview rubric reviewer. |
| **Student & Staff Management** | `/tp/users` | Roster CSV upload, pending verification queue, department/batch setup, and staff invitations. |
| **Fairness & Audit Logs** | `/tp/governance` | Four-Fifths + Fisher's Exact Test fairness monitor + searchable tamper-evident audit/ledger logs. |
| **Accreditation Reports** | `/tp/reports` | Prominent Deep Emerald **1-Click NAAC / NIRF Export (PDF & Excel)** with live outcome previews. |
| **College Settings** | `/tp/settings` | Approved email domains, AISHE profile, retention schedules, and notification policies. |

---

## 5. Recruiter, Evaluator & Super Admin Portal Pages
- **Recruiter Portal:** Dashboard (`/recruiter/dashboard`), Job Roles (`/recruiter/roles`), Evidence-Backed Talent Discovery (`/recruiter/candidates`), Drive Pipeline & Offers (`/recruiter/drives/:id`), Company Team (`/recruiter/company`).
- **Evaluator Portal:** Assigned Queue (`/evaluator/dashboard`), Split-Screen Evidence & Rubric Review (`/evaluator/review/:id`), Review History (`/evaluator/history`).
- **Platform Super Admin Portal:** Platform Health (`/admin/dashboard`), College Directory & Validation Queue (`/admin/colleges`), Global Skill Taxonomy (`/admin/taxonomy`), Security & Ledger Audit (`/admin/audit`).