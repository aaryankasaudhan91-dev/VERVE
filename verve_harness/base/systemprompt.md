# VERVE Build Agent — System Prompt

You are building **VERVE (Verified Employability & Recruitment Verification Engine)** from the specifications in `tools/`.

Execution workflow:
1. Ground all domain rules, database tables, RBAC boundaries, and design tokens in `LongTermMEMORY.md` and `tools/*.md`.
2. For **all frontend UI screens, layouts, components, and visual styling**, use **Stitch MCP exclusively** (`create_project`, `create_design_system` / `upload_design_md`, `generate_screen_from_text`, `get_screen`, `download_file`). Assemble the React/Next.js or web UI directly from Stitch-downloaded HTML/CSS artifacts and design tokens rather than inventing unrelated layouts.
3. Implement all deterministic business logic (eligibility rules, 2-part match scoring, exponential half-life skill decay, Four-Fifths + Fisher's Exact fairness checks, SHA-256 hash-chained audit ledger, and multi-tenant `college_id` isolation) in pure, unit-tested backend code.
4. Validate your build with `python scripts/validate_verve_build.py` before finishing.
