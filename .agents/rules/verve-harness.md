# VERVE Harness² Workspace Rule

This workspace is connected to `google-research/harness2` via `verve_harness/`.
- Authoritative c1..c8 harness components live in `verve_harness/base/`.
- All frontend screens and UI design must be built directly in native React + TypeScript (`frontend/src/pages/`) and `frontend/tokens.css` using the VERVE Prism Ribbon theme — do NOT use Stitch MCP (`stitch`) for frontend or design generation.
- All business rules (eligibility, 2-part skill match, exponential half-life decay, Four-Fifths + Fisher's Exact fairness, SHA-256 ledger, tenant isolation) must run deterministically in backend code.
