"""VERVE Deterministic Core Engines (0 AI Tokens).

Implements:
1. Exponential Half-Life Skill Decay
2. Deterministic AST/Predicate Eligibility Engine with plain-language reason codes
3. Hard-Floor + Capped Weighted 2-Part Match Score (Verified Match % + Evidence Completeness %)
4. 0/1 Precedence-Constrained Knapsack + Topological Sort Gap-Bridging Engine
5. Industry Batch Vulnerability Index
6. Four-Fifths (80%) Rule + Exact Fisher's Exact Test Fairness Monitor
7. SHA-256 Hash-Chained Tamper-Evident Audit Ledger
"""

from __future__ import annotations

import hashlib
import json
import math
from dataclasses import dataclass
from typing import Any

EVIDENCE_TIER_MULTIPLIERS: dict[str, float] = {
    "LIVE_CODING": 1.0,
    "MENTOR_ATTESTED": 0.9,
    "GITHUB_COMMITS": 0.9,
    "LAB_SUBMISSION": 0.85,
    "COMPETITION_CERTIFICATE": 0.85,
    "MCQ_ASSESSED": 0.75,
    "DECLARED": 0.0,
}

CONFIDENCE_REFRESH_THRESHOLD = 0.60


def compute_half_life_confidence(c0: float, lambda_s: float, delta_days: float) -> dict[str, Any]:
    """Exponential confidence decay: C(t) = C0 * exp(-lambda_s * dt)."""
    c0_clamped = max(0.0, min(1.0, float(c0)))
    dt = max(0.0, float(delta_days))
    confidence = round(c0_clamped * math.exp(-float(lambda_s) * dt), 4)
    needs_refresh = confidence < CONFIDENCE_REFRESH_THRESHOLD
    return {
        "confidence": confidence,
        "needs_refresh": needs_refresh,
        "recommended_status": "EXPIRED" if needs_refresh else "VERIFIED",
    }


def build_skill_map(rows: list[Any]) -> dict[str, dict[str, Any]]:
    """One entry per skill, so a newer pending claim never hides an already proven record."""

    def rank(item: dict[str, Any]) -> tuple[bool, float]:
        proven = item["status"] in ("VERIFIED", "ASSESSED")
        return proven, float(item["level"]) * EVIDENCE_TIER_MULTIPLIERS.get(item["tier"], 0.0)

    best: dict[str, dict[str, Any]] = {}
    for r in rows:
        item = {"status": r["status"], "level": r["level"], "tier": r["evidence_tier"], "confidence": r["confidence"]}
        if r["skill"] not in best or rank(item) > rank(best[r["skill"]]):
            best[r["skill"]] = item
    return best


def evaluate_eligibility(
    student: dict[str, Any],
    verified_skills: dict[str, dict[str, Any]],
    rules: dict[str, Any],
) -> dict[str, Any]:
    """Deterministic, zero-LLM eligibility evaluation with plain-language explanations."""
    reasons: list[dict[str, str]] = []
    passed: list[str] = []

    min_cgpa = float(rules.get("min_cgpa", 0.0))
    student_cgpa = float(student.get("cgpa", 0.0))
    if student_cgpa < min_cgpa:
        reasons.append({
            "code": "CGPA_BELOW_THRESHOLD",
            "message": (
                f"Not eligible for this drive yet — requires {min_cgpa:.1f} CGPA "
                f"(your institutional record shows {student_cgpa:.2f}). "
                "Think this is outdated? Request a T&P review."
            ),
        })
    else:
        passed.append(f"CGPA {student_cgpa:.2f} >= {min_cgpa:.1f}")

    max_backlogs = int(rules.get("max_backlogs", 0))
    student_backlogs = int(student.get("backlogs", 0))
    if student_backlogs > max_backlogs:
        reasons.append({
            "code": "ACTIVE_BACKLOGS_EXCEEDED",
            "message": (
                f"Requires at most {max_backlogs} active backlog(s) "
                f"(your record shows {student_backlogs}). Request a T&P review if cleared."
            ),
        })
    else:
        passed.append(f"Backlogs {student_backlogs} <= {max_backlogs}")

    allowed_branches = [b.upper() for b in (rules.get("allowed_branches") or [])]
    student_branch = str(student.get("branch", "")).upper()
    if allowed_branches and student_branch not in allowed_branches:
        reasons.append({
            "code": "BRANCH_NOT_INCLUDED",
            "message": (
                f"Drive is currently scoped to {', '.join(allowed_branches)} "
                f"(your branch is {student_branch}). You can submit an appeal with verified skills."
            ),
        })
    elif allowed_branches:
        passed.append(f"Branch {student_branch} permitted")

    required_skills: dict[str, float] = rules.get("required_verified_skills") or {}
    for skill_name, min_level in required_skills.items():
        sk = verified_skills.get(skill_name)
        if not sk or sk.get("status") not in ("VERIFIED", "ASSESSED"):
            reasons.append({
                "code": f"SKILL_UNVERIFIED_{skill_name.upper()}",
                "message": (
                    f"{skill_name} requires verified proof at level {min_level:g}/5 "
                    "before applying. Complete a verification task or request review."
                ),
            })
        elif float(sk.get("level", 0.0)) < float(min_level):
            reasons.append({
                "code": f"SKILL_LEVEL_{skill_name.upper()}",
                "message": (
                    f"{skill_name} verified at level {float(sk.get('level', 0.0)):g}/5, "
                    f"while this role requires {float(min_level):g}/5."
                ),
            })
        else:
            passed.append(f"{skill_name} L{float(sk['level']):g} verified")

    eligible = len(reasons) == 0
    return {
        "eligible": eligible,
        "rule_version": rules.get("version", "v1.0"),
        "passed_checks": passed,
        "fail_reasons": reasons,
        "can_appeal": not eligible,
    }


def compute_two_part_match(
    student_skills: dict[str, dict[str, Any]],
    role_requirements: list[dict[str, Any]],
) -> dict[str, Any]:
    """Compute (Verified Match %, Evidence Completeness %) with hard floors & evidence multipliers."""
    if not role_requirements:
        return {
            "verified_match_pct": 0.0,
            "evidence_completeness_pct": 0.0,
            "floors_passed": True,
            "floor_failures": [],
            "skill_breakdown": [],
            "disclaimer": "Relative skill-coverage indicator only — never a probability of being hired.",
        }

    total_weight = 0.0
    weighted_sum = 0.0
    assessed_count = 0
    floor_failures: list[str] = []
    breakdown: list[dict[str, Any]] = []

    for req in role_requirements:
        skill = req["skill"]
        req_level = max(0.1, float(req.get("required_level", req.get("min_level", 3.0))))
        weight = max(0.1, float(req.get("weight", 1.0)))
        must_have_floor = float(req.get("must_have_floor", 0.0))

        sk = student_skills.get(skill) or {"status": "UNASSESSED", "level": 0.0, "tier": "DECLARED"}
        status = sk.get("status", "UNASSESSED")
        tier = sk.get("tier", "DECLARED")
        multiplier = EVIDENCE_TIER_MULTIPLIERS.get(tier, 0.0) if status in ("VERIFIED", "ASSESSED") else 0.0
        effective_level = float(sk.get("level", 0.0)) * multiplier

        if status in ("VERIFIED", "ASSESSED"):
            assessed_count += 1

        coverage = min(effective_level / req_level, 1.0)
        total_weight += weight
        weighted_sum += weight * coverage

        if must_have_floor > 0 and effective_level < must_have_floor:
            floor_failures.append(
                f"{skill} effective level {effective_level:.1f} < must-have floor {must_have_floor:.1f}"
            )

        breakdown.append({
            "skill": skill,
            "status": status,
            "evidence_tier": tier,
            "multiplier": multiplier,
            "effective_level": round(effective_level, 2),
            "required_level": req_level,
            "coverage_pct": round(coverage * 100.0, 1),
            "weight": weight,
        })

    verified_match_pct = round(100.0 * (weighted_sum / total_weight), 1) if total_weight > 0 else 0.0
    evidence_completeness_pct = round(100.0 * (assessed_count / len(role_requirements)), 1)

    return {
        "verified_match_pct": verified_match_pct,
        "evidence_completeness_pct": evidence_completeness_pct,
        "floors_passed": len(floor_failures) == 0,
        "floor_failures": floor_failures,
        "skill_breakdown": breakdown,
        "disclaimer": "Relative skill-coverage indicator only — never a probability of being hired.",
    }


# Skills that are normally learned first. Kept short and conservative on purpose.
SKILL_PREREQUISITES: dict[str, list[str]] = {
    "FastAPI": ["Python"],
    "Django": ["Python"],
    "Flask": ["Python"],
    "Data Visualization": ["Python"],
    "Pandas": ["Python"],
    "Machine Learning": ["Python"],
    "Deep Learning": ["Machine Learning"],
    "React": ["JavaScript"],
    "Node.js": ["JavaScript"],
    "Spring Boot": ["Java"],
    "Kubernetes": ["Docker"],
}
HOURS_PER_LEVEL = 2.0
PROOF_TIER = "LAB_SUBMISSION"  # what a finished course or project normally earns
ROADMAP_MAX_ITEMS = 12


def build_gap_resources(
    student_skills: dict[str, dict[str, Any]],
    drives: list[dict[str, Any]],
    courses: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Turn the open drives into gap tasks with real hours, prerequisites and match gain.

    Hours come from the matching course, otherwise from how many levels are missing.
    Gain is the average rise in verified match across the drives the student can see.
    """
    course_by_skill = {str(c["target_skill"]).lower(): c for c in courses}
    targets: dict[str, float] = {}
    for d in drives:
        for req in d["requirements"]:
            level = float(req.get("required_level", req.get("min_level", 3.0)))
            targets[req["skill"]] = max(targets.get(req["skill"], 0.0), level)

    queue = list(targets)
    while queue:  # pull in prerequisites the drives do not mention themselves
        for pre in SKILL_PREREQUISITES.get(queue.pop(), []):
            if pre not in targets:
                targets[pre] = 2.0
                queue.append(pre)

    def proven_level(skill: str) -> float:
        sk = student_skills.get(skill) or {}
        return float(sk.get("level", 0.0)) if sk.get("status") in ("VERIFIED", "ASSESSED") else 0.0

    items = []
    for skill, target in targets.items():
        have = proven_level(skill)
        if have >= target:
            continue
        reached = {**student_skills, skill: {"status": "VERIFIED", "level": target, "tier": PROOF_TIER}}
        gains = []
        helps = []
        for d in drives:
            before = compute_two_part_match(student_skills, d["requirements"])["verified_match_pct"]
            gain = max(0.0, compute_two_part_match(reached, d["requirements"])["verified_match_pct"] - before)
            gains.append(gain)
            if gain > 0:
                helps.append(d["role_title"])
        course = course_by_skill.get(skill.lower())
        items.append({
            "id": f"gap-{skill.lower().replace(' ', '-')}",
            "skill": skill,
            "title": f"Prove {skill} at level {target:g}",
            "hours": float(course["duration_hours"]) if course else round((target - have) * HOURS_PER_LEVEL * 2) / 2 or 0.5,
            "hours_source": "course" if course else "estimate",
            "course_id": course["id"] if course else "",
            "course_title": course["title"] if course else "",
            "match_gain_pct": round(sum(gains) / len(gains), 1) if gains else 0.0,
            "helps_with": helps,
            "target_level": target,
            "prerequisites": [
                f"gap-{p.lower().replace(' ', '-')}" for p in SKILL_PREREQUISITES.get(skill, []) if proven_level(p) < targets[p]
            ],
        })
    return items


def knapsack_gap_roadmap(resources: list[dict[str, Any]], max_hours: float = 12.0) -> list[dict[str, Any]]:
    """Pick the tasks with the highest total match gain that fit the hours, prerequisites first (exact)."""
    by_id = {r["id"]: r for r in resources}
    ordered: list[dict[str, Any]] = []
    visited: set[str] = set()

    def visit(rid: str) -> None:
        if rid in visited or rid not in by_id:
            return
        visited.add(rid)
        for pre in by_id[rid].get("prerequisites") or []:
            visit(pre)
        ordered.append(by_id[rid])

    for r in sorted(resources, key=lambda r: -float(r["match_gain_pct"]) / max(0.5, float(r["hours"]))):
        visit(r["id"])
    ordered = ordered[:ROADMAP_MAX_ITEMS]  # any prefix of this order still contains its prerequisites

    # Grow every valid set one task at a time; a task joins only if its prerequisites are already in
    plans: list[tuple[frozenset[str], float, float]] = [(frozenset(), 0.0, 0.0)]
    for item in ordered:
        needs = [p for p in item.get("prerequisites") or [] if p in by_id]
        for ids, hours, gain in list(plans):
            if hours + float(item["hours"]) <= max_hours and all(p in ids for p in needs):
                plans.append((ids | {item["id"]}, hours + float(item["hours"]), gain + float(item["match_gain_pct"])))
    best, _, best_gain = max(plans, key=lambda p: (round(p[2], 2), -p[1]))
    return [r for r in ordered if r["id"] in best] if best_gain > 0 else []


def compute_batch_vulnerability(demand_share: float, growth_velocity: float, batch_verified_rate: float) -> float:
    """Vulnerability_s = DemandShare_s * (1 + GrowthVelocity_s) * (1 - BatchVerifiedRate_s)."""
    return round(float(demand_share) * (1.0 + float(growth_velocity)) * (1.0 - float(batch_verified_rate)), 4)


def fisher_exact_two_sided(a: int, b: int, c: int, d: int) -> float:
    """Exact two-sided Fisher's Exact Test p-value using math.comb (zero external deps)."""
    row1 = a + b
    row2 = c + d
    col1 = a + c
    total = row1 + row2
    if total == 0:
        return 1.0

    def hypergeom(x: int) -> float:
        return (math.comb(row1, x) * math.comb(row2, col1 - x)) / math.comb(total, col1)

    p_obs = hypergeom(a)
    lo = max(0, col1 - row2)
    hi = min(row1, col1)
    p_val = sum(hypergeom(x) for x in range(lo, hi + 1) if hypergeom(x) <= p_obs + 1e-12)
    return min(1.0, round(p_val, 6))


def compute_fairness_audit(groups: list[dict[str, Any]]) -> dict[str, Any]:
    """Four-Fifths (80%) Rule + Fisher's Exact Test across cohort groups."""
    if not groups:
        return {
            "reference_group": None,
            "min_impact_ratio": 1.0,
            "groups": [],
            "alerts": [],
            "status": "NO_DATA",
        }
    enriched = []
    for g in groups:
        total = max(1, int(g["total"]))
        selected = int(g["selected"])
        rate = selected / total
        enriched.append({**g, "selection_rate": round(rate, 4)})

    highest = max(enriched, key=lambda x: x["selection_rate"])
    highest_rate = highest["selection_rate"] or 1e-9
    total_selected = sum(int(g["selected"]) for g in enriched)
    total_all = sum(int(g["total"]) for g in enriched)

    alerts = []
    for g in enriched:
        ratio = round(g["selection_rate"] / highest_rate, 4) if highest_rate > 0 else 1.0
        g["impact_ratio"] = ratio
        # Compare group vs rest of cohort
        a = int(g["selected"])
        b = int(g["total"]) - a
        c = total_selected - a
        d = (total_all - int(g["total"])) - c
        p_val = fisher_exact_two_sided(a, b, c, d)
        g["fisher_p"] = p_val
        high_severity = ratio < 0.80 and p_val < 0.05
        g["high_severity_alert"] = high_severity
        if high_severity:
            alerts.append(f"{g['group']}: Impact Ratio {ratio:.2f} < 0.80 and p={p_val:.4f} < 0.05")

    return {
        "reference_group": highest["group"],
        "min_impact_ratio": min(g["impact_ratio"] for g in enriched) if enriched else 1.0,
        "groups": enriched,
        "alerts": alerts,
        "status": "ALERT" if alerts else "PASSING",
    }


def sha256_json(payload: Any) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), default=str)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def verify_ledger_chain(blocks: list[dict[str, Any]]) -> dict[str, Any]:
    """O(N) verification of SHA-256 hash-chained audit ledger."""
    expected_prev = "0" * 64
    for idx, blk in enumerate(blocks):
        if blk.get("previous_hash") != expected_prev:
            return {"valid": False, "checked_blocks": idx + 1, "broken_at_index": blk.get("block_index")}
        recomputed_data = sha256_json(blk.get("payload"))
        if blk.get("data_hash") != recomputed_data:
            return {"valid": False, "checked_blocks": idx + 1, "broken_at_index": blk.get("block_index")}
        recomputed_block = sha256_json({
            "block_index": blk["block_index"],
            "timestamp": blk["timestamp"],
            "college_id": blk["college_id"],
            "event_type": blk["event_type"],
            "actor_id": blk["actor_id"],
            "data_hash": blk["data_hash"],
            "previous_hash": blk["previous_hash"],
        })
        if blk.get("block_hash") != recomputed_block:
            return {"valid": False, "checked_blocks": idx + 1, "broken_at_index": blk.get("block_index")}
        expected_prev = blk["block_hash"]
    return {"valid": True, "checked_blocks": len(blocks), "merkle_head": expected_prev}
