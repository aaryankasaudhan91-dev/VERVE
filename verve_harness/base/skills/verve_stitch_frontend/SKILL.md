---
name: verve_stitch_frontend
description: Design and export all VERVE frontend screens exclusively using Google Stitch MCP with the Emerald Trust & Warm Slate design system.
---

# VERVE Stitch-Only Frontend Skill

1. **Create Stitch Project & Design System:**
   - Call `stitch:create_project` with title `"VERVE — Verified Employability & Recruitment Verification Engine"`.
   - Call `stitch:create_design_system` (then `stitch:update_design_system` to bind to the project) with:
     - `colorMode`: `LIGHT`
     - `customColor`: `#0F766E` (Deep Emerald)
     - `overridePrimaryColor`: `#0F766E`, `overrideSecondaryColor`: `#4338CA` (Warm Indigo), `overrideNeutralColor`: `#F8FAFC`
     - `headlineFont`: `PLUS_JAKARTA_SANS`, `bodyFont`: `INTER`, `labelFont`: `INTER`, `roundness`: `ROUND_EIGHT`
2. **Generate Core Portal Screens via `stitch:generate_screen_from_text` (`DESKTOP`):**
   - Landing & Public Trust Page (`/`)
   - Student Portal: Dashboard, Verified Skill Graph, 3-Round Mock Drive & Gap Path (`/student/*`)
   - T&P Officer Portal: Cohort Skill Heatmap, HITL Approvals & NAAC/NIRF Export (`/tp/*`)
   - Recruiter Portal: Evidence-Backed Talent Discovery (`/recruiter/*`)
   - Evaluator & Super Admin Portal (`/evaluator/*`, `/admin/*`)
3. **Export Stitch Artifacts:**
   - Call `stitch:get_screen` and `stitch:download_file` for each screen's `html_code.name` and `screenshot.name`.
   - Save downloaded HTML under `stitch_exports/` and assemble the interactive VERVE web frontend directly from those Stitch-designed layouts and `tokens.css` variables.
