# VERVE Non-Negotiable Guardrails

- **Stitch-Only Frontend Design:** Never invent ungrounded UI themes or neon sci-fi dark defaults. When designing or updating any VERVE web screen, load the `verve_stitch_frontend` skill.
- **Deterministic Core First:** Never place eligibility filtering, scoring math, fairness stats, or tenant checks in frontend code or LLM prompts. When implementing backend engines or schemas, load the `verve_deterministic_core` skill.
- **Evidence-Gated Verification:** Self-declared skills and raw GitHub links remain `DECLARED` or `EVIDENCE_SUBMITTED` — never automatically `VERIFIED`.
- **Humanized Microcopy:** Never display `"AT-RISK"` on student dashboards; use *"Suggested Early Mentoring List"* in T&P HITL queues. Replace raw error codes with plain-language explanations and a visible appeal link.
- **Multi-Tenant Isolation:** Derive `college_id` strictly from authenticated server memberships; never trust client-sent tenant IDs.
- **Prohibited AI Signals:** Never build or call facial expression, voice emotion, or AI-code-detection classifiers.
