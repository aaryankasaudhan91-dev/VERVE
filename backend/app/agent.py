"""Placement agent: reads live drives and evidence, drafts the next actions, and waits for a person.

It never changes a student's application, interview or course by itself. Every draft goes to the
approvals queue and `execute` runs only after a placement officer approves it. The rules are fixed
and explainable; no language model scores or ranks students.
"""

from __future__ import annotations

import json
import secrets
import sqlite3
from datetime import date, datetime, timedelta, timezone
from typing import Any

from . import db, engines

SHORTLIST_MIN_MATCH = 50.0
INTERVIEW_NOTICE_DAYS = 3
INTERVIEW_SLOT_MINUTES = 30
INTERVIEWS_PER_DAY = 12
AGENT_CATEGORIES = ("AGENT_SHORTLIST", "AGENT_INTERVIEW", "AGENT_TRAINING")


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_students(conn: sqlite3.Connection, college_id: str) -> dict[str, dict[str, Any]]:
    students = {
        r["id"]: dict(r)
        for r in conn.execute(
            "SELECT s.*, u.full_name FROM student_profiles s JOIN users u ON u.id = s.user_id WHERE s.college_id = ?",
            (college_id,),
        ).fetchall()
    }
    rows: dict[str, list[Any]] = {}
    for r in conn.execute("SELECT * FROM skill_verifications WHERE college_id = ?", (college_id,)).fetchall():
        rows.setdefault(r["student_id"], []).append(r)
    for sid, stu in students.items():
        stu["skill_map"] = engines.build_skill_map(rows.get(sid, []))
    return students


def _in_scope(student: dict[str, Any], rules: dict[str, Any]) -> bool:
    branches = [str(b).upper() for b in (rules.get("allowed_branches") or [])]
    years = [int(y) for y in (rules.get("allowed_admission_years") or [])]
    return (not branches or student["branch"].upper() in branches) and (
        not years or int(student.get("admission_year") or 2022) in years
    )


def _hold_reason(conn: sqlite3.Connection, college_id: str, student: dict[str, Any], drive: Any, match_pct: float) -> str:
    """Why the agent will not suggest this applicant; empty when it will."""
    rules = json.loads(drive["rules_json"] or "{}")
    elig = engines.evaluate_eligibility(
        {"cgpa": student["cgpa"], "backlogs": student["active_backlogs"], "branch": student["branch"]},
        student["skill_map"],
        rules,
    )
    excepted = conn.execute(
        "SELECT 1 FROM eligibility_appeals WHERE college_id = ? AND student_id = ? AND drive_id = ? AND status = 'APPROVED'",
        (college_id, student["id"], drive["id"]),
    ).fetchone()
    if not elig["eligible"] and not excepted:
        return "does not meet the job rules"
    if match_pct < SHORTLIST_MIN_MATCH:
        return f"{match_pct:g}% match, below {SHORTLIST_MIN_MATCH:g}%"
    return ""


def _match(student: dict[str, Any], drive: Any) -> float:
    return engines.compute_two_part_match(student["skill_map"], json.loads(drive["requirements_json"] or "[]"))["verified_match_pct"]


def _interview_slots(conn: sqlite3.Connection, college_id: str, drive: Any, count: int) -> list[str]:
    """Free half-hour slots from 10:00 on the drive date, or a few days from now if that has passed."""
    earliest = date.today() + timedelta(days=INTERVIEW_NOTICE_DAYS)
    try:
        day = max(earliest, date.fromisoformat(str(drive["slot_date"])[:10]))
    except ValueError:
        day = earliest
    taken = {
        str(r["scheduled_at"])[:16]
        for r in conn.execute(
            "SELECT scheduled_at FROM recruiter_interviews WHERE college_id = ? AND drive_id = ?", (college_id, drive["id"])
        ).fetchall()
    }
    slots: list[str] = []
    while len(slots) < count:
        start = datetime(day.year, day.month, day.day, 10, 0)
        for i in range(INTERVIEWS_PER_DAY):
            slot = (start + timedelta(minutes=i * INTERVIEW_SLOT_MINUTES)).isoformat(timespec="minutes")
            if slot not in taken and len(slots) < count:
                slots.append(slot)
        day += timedelta(days=1)
    return [f"{s}:00Z" for s in slots]


def run(conn: sqlite3.Connection, college_id: str, actor_id: str) -> dict[str, Any]:
    """Look at every open drive and draft what should happen next."""
    drives = conn.execute(
        "SELECT * FROM placement_drives WHERE college_id = ? AND status = 'PUBLISHED' ORDER BY slot_date", (college_id,)
    ).fetchall()
    students = _load_students(conn, college_id)
    applications: dict[str, list[Any]] = {}
    for a in conn.execute("SELECT * FROM drive_applications WHERE college_id = ?", (college_id,)).fetchall():
        applications.setdefault(a["drive_id"], []).append(a)
    # Only a waiting or dismissed draft blocks the same draft; an approved one has already been carried out.
    seen_keys = {
        json.loads(r["payload_json"] or "{}").get("key")
        for r in conn.execute(
            "SELECT payload_json FROM hitl_approvals WHERE college_id = ? AND status IN ('PENDING', 'DISMISSED')", (college_id,)
        ).fetchall()
    }
    # A person already in a waiting draft for the same work is not drafted twice.
    waiting: set[tuple[str, str, str]] = set()
    for r in conn.execute(
        "SELECT category, payload_json FROM hitl_approvals WHERE college_id = ? AND status = 'PENDING'", (college_id,)
    ).fetchall():
        p = json.loads(r["payload_json"] or "{}")
        for person in p.get("people", []):
            waiting.add((r["category"], p.get("drive_id") or p.get("course_id") or "", person["student_id"]))

    steps = [f"Read {len(drives)} open jobs and the proven skills of {len(students)} students."]
    created: list[str] = []

    def propose(category: str, target: str, title: str, why: str, action: str, payload: dict[str, Any]) -> None:
        key = engines.sha256_json({"c": category, "t": target, "s": sorted(p["student_id"] for p in payload["people"])})
        if key in seen_keys:
            return
        hitl_id = f"hitl-{secrets.token_hex(4)}"
        conn.execute(
            "INSERT INTO hitl_approvals (id, college_id, category, title, driver_text, recommendation, reviewer_initials, status, appeal_id, payload_json, created_at) VALUES (?, ?, ?, ?, ?, ?, 'TP', 'PENDING', '', ?, ?)",
            (hitl_id, college_id, category, title, why, action, json.dumps({**payload, "key": key}), _now()),
        )
        created.append(hitl_id)

    for drive in drives:
        label = f"{drive['role_title']} at {drive['company_name']}"
        picks: list[dict[str, Any]] = []
        held: list[str] = []
        for a in applications.get(drive["id"], []):
            stu = students.get(a["student_id"])
            if not stu or a["status"] not in ("APPLIED", "ELIGIBLE"):
                continue
            pct = _match(stu, drive)
            reason = _hold_reason(conn, college_id, stu, drive, pct)
            if reason:
                held.append(f"{stu['full_name']} ({reason})")
            elif ("AGENT_SHORTLIST", drive["id"], stu["id"]) not in waiting:
                picks.append({"student_id": stu["id"], "name": stu["full_name"], "note": f"{pct:g}% match"})
        picks.sort(key=lambda p: -float(p["note"].split("%")[0]))
        steps.append(
            f"{label}: {len(picks)} new to shortlist" + (f". Left out {', '.join(held)}." if held else ".")
        )
        if picks:
            propose(
                "AGENT_SHORTLIST", drive["id"], f"Shortlist {len(picks)} for {label}",
                f"They meet every job rule and have at least a {SHORTLIST_MIN_MATCH:g}% match from checked evidence.",
                "Move them to Shortlisted", {"drive_id": drive["id"], "people": picks},
            )

        booked = {
            r["student_id"]
            for r in conn.execute(
                "SELECT student_id FROM recruiter_interviews WHERE college_id = ? AND drive_id = ?", (college_id, drive["id"])
            ).fetchall()
        }
        to_meet = [
            students[a["student_id"]]
            for a in applications.get(drive["id"], [])
            if a["status"] == "SHORTLISTED"
            and a["student_id"] in students
            and a["student_id"] not in booked
            and ("AGENT_INTERVIEW", drive["id"], a["student_id"]) not in waiting
        ]
        if to_meet:
            to_meet.sort(key=lambda s: -_match(s, drive))
            slots = _interview_slots(conn, college_id, drive, len(to_meet))
            people = [
                {"student_id": s["id"], "name": s["full_name"], "note": slot[:16].replace("T", " "), "scheduled_at": slot}
                for s, slot in zip(to_meet, slots)
            ]
            steps.append(f"{label}: {len(people)} shortlisted without an interview, so I drafted times.")
            propose(
                "AGENT_INTERVIEW", drive["id"], f"Book {len(people)} interviews for {label}",
                "They are shortlisted but have no interview time.",
                "Book these times", {"drive_id": drive["id"], "people": people},
            )

    # Training: skills open jobs ask for, that students in scope cannot prove yet, where a course exists
    courses = conn.execute(
        "SELECT * FROM courses WHERE college_id IN ('', ?) AND approval_status = 'APPROVED' ORDER BY college_id DESC, target_level DESC",
        (college_id,),
    ).fetchall()
    enrolled = {
        (r["course_id"], r["student_id"])
        for r in conn.execute("SELECT course_id, student_id FROM course_enrollments WHERE college_id = ?", (college_id,)).fetchall()
    }
    missing: dict[str, set[str]] = {}
    for drive in drives:
        rules = json.loads(drive["rules_json"] or "{}")
        scope = [s for s in students.values() if _in_scope(s, rules)]
        for req in json.loads(drive["requirements_json"] or "[]"):
            lacking = {s["id"] for s in scope if s["skill_map"].get(req["skill"], {}).get("status") not in ("VERIFIED", "ASSESSED")}
            missing.setdefault(req["skill"], set()).update(lacking)
    for skill, ids in sorted(missing.items(), key=lambda kv: (-len(kv[1]), kv[0])):
        if not ids:
            continue
        course = next((c for c in courses if c["target_skill"].lower() == skill.lower()), None)
        if not course:
            steps.append(f"{skill}: {len(ids)} students cannot prove it and there is no course for it yet.")
            continue
        people = [
            {"student_id": i, "name": students[i]["full_name"], "note": students[i]["branch"]}
            for i in sorted(ids, key=lambda i: students[i]["full_name"])
            if (course["id"], i) not in enrolled and ("AGENT_TRAINING", course["id"], i) not in waiting
        ]
        if people:
            steps.append(f"{skill}: {len(ids)} students cannot prove it, so I drafted a course assignment.")
            propose(
                "AGENT_TRAINING", course["id"], f"Assign “{course['title']}” to {len(people)} students",
                f"Open jobs ask for {skill} and these students have no checked evidence for it.",
                "Assign the course", {"course_id": course["id"], "people": people},
            )

    if not created:
        steps.append("Nothing new to approve.")
    db.append_ledger(conn, college_id, "PLACEMENT_AGENT_RUN", actor_id, {"drafts": created, "drives_read": len(drives)})
    return {"steps": steps, "created": len(created)}


def execute(conn: sqlite3.Connection, college_id: str, actor_id: str, row: Any, student_ids: list[str] | None) -> dict[str, Any]:
    """Carry out an approved draft, re-checking each person because things may have changed since."""
    payload = json.loads(row["payload_json"] or "{}")
    chosen = [p for p in payload.get("people", []) if student_ids is None or p["student_id"] in student_ids]
    done: list[str] = []
    skipped: list[str] = []
    students = _load_students(conn, college_id)
    drive = None
    if payload.get("drive_id"):
        drive = conn.execute(
            "SELECT * FROM placement_drives WHERE id = ? AND college_id = ? AND status = 'PUBLISHED'",
            (payload["drive_id"], college_id),
        ).fetchone()

    for p in chosen:
        sid = p["student_id"]
        stu = students.get(sid)
        ok = False
        if stu and row["category"] == "AGENT_TRAINING":
            exists = conn.execute(
                "SELECT 1 FROM course_enrollments WHERE college_id = ? AND course_id = ? AND student_id = ?",
                (college_id, payload["course_id"], sid),
            ).fetchone()
            course = conn.execute("SELECT 1 FROM courses WHERE id = ?", (payload["course_id"],)).fetchone()
            if course and not exists:
                conn.execute(
                    "INSERT INTO course_enrollments (id, college_id, course_id, student_id, completed_lessons_json, progress_pct, course_completed, skill_proof_verified, enrolled_at) VALUES (?, ?, ?, ?, '[]', 0.0, 0, 0, ?)",
                    (f"enr-{secrets.token_hex(4)}", college_id, payload["course_id"], sid, _now()),
                )
                ok = True
        elif stu and drive:
            app_row = conn.execute(
                "SELECT id, status FROM drive_applications WHERE college_id = ? AND drive_id = ? AND student_id = ?",
                (college_id, drive["id"], sid),
            ).fetchone()
            if row["category"] == "AGENT_SHORTLIST" and app_row and app_row["status"] in ("APPLIED", "ELIGIBLE"):
                if not _hold_reason(conn, college_id, stu, drive, _match(stu, drive)):
                    conn.execute("UPDATE drive_applications SET status = 'SHORTLISTED' WHERE id = ?", (app_row["id"],))
                    ok = True
            elif row["category"] == "AGENT_INTERVIEW" and app_row and app_row["status"] == "SHORTLISTED":
                conn.execute(
                    "INSERT INTO recruiter_interviews (id, college_id, drive_id, student_id, round_name, scheduled_at, rubric_feedback, status, created_at) VALUES (?, ?, ?, ?, 'Technical Round 1', ?, '', 'SCHEDULED', ?)",
                    (f"int-{secrets.token_hex(4)}", college_id, drive["id"], sid, p["scheduled_at"], _now()),
                )
                conn.execute("UPDATE drive_applications SET status = 'INTERVIEWING' WHERE id = ?", (app_row["id"],))
                ok = True
        (done if ok else skipped).append(p["name"])
    db.append_ledger(
        conn, college_id, "PLACEMENT_AGENT_ACTION", actor_id,
        {"hitl_id": row["id"], "category": row["category"], "done": len(done), "skipped": len(skipped)},
    )
    return {"done": done, "skipped": skipped}
