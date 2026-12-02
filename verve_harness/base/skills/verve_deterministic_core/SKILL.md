---
name: verve_deterministic_core
description: Implement VERVE deterministic eligibility, 2-part skill matching, exponential half-life decay, Four-Fifths + Fisher fairness check, SHA-256 ledger, and multi-tenant isolation.
---

# VERVE Deterministic Core Skill

1. **Zero AI Tokens in Business Rules:**
   - Eligibility Evaluator: deterministic AST/predicate checks for CGPA, branch, max backlogs, and verified skill floors with plain-language reason codes + appeal flag.
   - 2-Part Match Score: `coverage_i = min(verified_level_i / required_level_i, 1)`, `Weighted Match %`, paired separately with `Evidence Completeness %` and evidence-tier multipliers (`1.0` coding, `0.9` mentor, `0.75` MCQ, `0.0` declared).
   - Half-Life Decay: `Confidence(t) = C0 * exp(-lambda_s * dt)`, transitioning below `0.60` to `EXPIRED / NEEDS_REFRESH`.
   - Fairness Check: Four-Fifths Impact Ratio `< 0.80` AND Fisher's Exact Test `p < 0.05`.
   - Tamper-Evident Ledger: SHA-256 hash chain (`block_index`, `data_hash`, `previous_hash`, `block_hash`) verifiable in `O(N)`.
2. **Multi-Tenancy:**
   - Derive `college_id` strictly from authenticated server session/token memberships; reject mismatched client tenant IDs.
   - Enforce per-tenant isolation on every read/write and test cross-tenant leaks automatically.
