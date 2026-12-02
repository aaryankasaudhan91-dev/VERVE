# Tool Guidance

- **Stitch MCP (`stitch`):**
  1. Create one VERVE project (`create_project`), configure the Emerald Trust Light-first Design System (`create_design_system` + `update_design_system` with `#0F766E` customColor, LIGHT mode, ROUND_EIGHT, PLUS_JAKARTA_SANS / INTER).
  2. Generate key desktop web screens via `generate_screen_from_text` passing `projectId`, `deviceType="DESKTOP"`, and the created `designSystem` asset resource name (`assets/...`).
  3. Fetch each screen (`get_screen`) and download its generated HTML (`html_code.name`) and screenshot (`screenshot.name`) via `download_file`.
- **Verification Script:** Run `python scripts/validate_verve_build.py` against the web output directory to verify tokens, Stitch screen provenance, and deterministic rules.
