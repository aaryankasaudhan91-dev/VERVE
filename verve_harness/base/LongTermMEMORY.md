# VERVE Long-Term Domain Memory

- **Theme:** Light-first **Emerald Trust & Warm Slate** (`#0F766E` Deep Emerald primary, `#4338CA` Warm Indigo AI accent, `#F8FAFC` Warm Alabaster canvas, `#FFFFFF` crisp `#E2E8F0`-bordered cards) + Dark Mode toggle (`#14B8A6`, `#818CF8`, `#0B1120`).
- **Multicolor Semantic Status Palette:**
  - Verified / Eligible: `#ECFDF5` / `#065F46` / `#A7F3D0`
  - Assessed / In Progress: `#EFF6FF` / `#1E40AF` / `#BFDBFE`
  - Pending HITL / Submitted: `#FFFBEB` / `#92400E` / `#FDE68A`
  - Declared (Unverified): `#F1F5F9` / `#334155` / `#CBD5E1`
  - Expired / Needs Refresh: `#FFF7ED` / `#9A3412` / `#FED7AA`
  - Disputed / Ineligible: `#FEF2F2` / `#9F1239` / `#FECDD3`
- **Core Formulas:**
  - Decay: `Confidence(t) = C0 * exp(-lambda_s * dt)`
  - Capped Weighted Match: `coverage_i = min(verified_level_i / required_level_i, 1)`, `Weighted Match (%) = 100 * sum(w_i * coverage_i) / sum(w_i)` paired with `Evidence Completeness %`
  - Evidence Multipliers: Live Coding `1.0`, Mentor Attested `0.9`, MCQ `0.75`, Declared `0.0`
  - Batch Vulnerability: `DemandShare_s * (1 + GrowthVelocity_s) * (1 - BatchVerifiedRate_s)`
  - Fairness Alert: `Impact Ratio < 0.80` AND Fisher's Exact `p < 0.05`
- **6 Portal Areas:** Public/Legal (`/`, `/register-college`, `/login`, `/join`, `/select-workspace`, `/privacy`, `/terms`), Shared (`/profile`, `/settings`), Student (`/student/*`), T&P Officer & College Admin (`/tp/*`), Recruiter (`/recruiter/*`), Evaluator (`/evaluator/*`), Super Admin (`/admin/*`).
