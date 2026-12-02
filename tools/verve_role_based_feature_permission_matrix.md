# VERVE — Role-Based Feature & Permission Matrix

VERVE enforces **Role-Based Access Control (RBAC)** combined with **tenant isolation (`college_id`)** and **resource-level ownership checks** (assigned students, authorized drives, company ownership).

---

## 1. Feature & Permission Matrix

| Feature / Capability | Platform Super Admin | College Admin | T&P Officer | Faculty / Evaluator | Student | Recruiter / Company |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Manage Colleges & Global Taxonomy** | Full | Own Settings | No | No | No | No |
| **Manage College Users & Roster** | Support Only *(logged)* | Full | Students / Import | No | Own Account | Company Team *(Company Admin)* |
| **Student Academic Records** | No Routine Access | Full | Full | Assigned Only | Own *(read-only + request update)* | Authorized Applicants Only |
| **Skill Profile, Evidence & 1-Click Resume** | No Routine Access | Full View | Full View | Assigned Only | Manage Own | Approved Summary Only |
| **3-Round Mock Drive & Gap Roadmap** | Platform Config | Full | Manage Banks & Rubrics | Review / Grade | Attempt Own | No |
| **Placement Drives & Bulk Mailing** | No Routine Access | Full | Full | No | View / Apply | Assigned Drives Only |
| **Eligibility Rules & Appeals** | Platform Policy | Full | Full / Logged Override | No | View Reason / Appeal | Relevant Role Rules |
| **HITL Approvals & Early Mentoring** | No | Full | Full | Dispute Queue | No | No |
| **Shortlisting, Interviews & Offers** | No | Full | Full | Assigned Interviews | Own Status & Offers | Assigned Drive Applicants |
| **Fairness Monitor & NAAC/NIRF Export** | Platform Health | College Reports | College Reports | Assigned Stats | Own Progress | Hiring Funnel Only |
| **Audit Logs & Tamper-Evident Ledger** | Full Platform | College Scope | College Scope | Own Reviews | Own Privacy & Consent | Own Company Actions |

---

## 2. Strict Access-Control Boundaries
- **Super Admin Support Access:** Time-limited, justified, and logged — never routine browsing of private student records.
- **Evaluator Scope:** Strictly limited to assigned cohorts, project walkthroughs, or disputed skill reviews.
- **Recruiter Scope:** Strictly limited to applicants who applied to or are explicitly authorized for their assigned drives.
- **Student Scope:** Can only read/manage their own profile, evidence, assessment attempts, applications, and offers.
- **Immediate Revocation:** Suspended or revoked memberships lose access immediately, including active sessions.