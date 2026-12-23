"""Runs and grades practice code, mock drives and interview answers."""

from __future__ import annotations

import json
import random
import re
import secrets
import sqlite3
import time
from typing import Any

from . import sandbox
from .practice_content import APTITUDE, APTITUDE_MIX, CONCEPTS, PROBLEMS, ROLES, SQL_DATA, SQL_SETUP

MOCK_MINUTES = 45
PROBLEM_BY_ID = {p["id"]: p for p in PROBLEMS}
APTITUDE_BY_ID = {f"{topic}-{n}": (topic, *q) for topic, qs in APTITUDE.items() for n, q in enumerate(qs)}
EXAMPLES_SHOWN = 2


def _solve(problem: dict[str, Any], args: list[Any]) -> Any:
    scope: dict[str, Any] = {}
    exec(problem["solution"], scope)  # our own reference answer, never student code
    return json.loads(json.dumps(scope[problem["func"]](*json.loads(json.dumps(args)))))


def public_problem(problem: dict[str, Any]) -> dict[str, Any]:
    """What a student may see: no hidden tests and no solution."""
    out = {k: problem[k] for k in ("id", "title", "language", "topic", "difficulty", "prompt", "starter_code")}
    if problem["language"] == "Python":
        out["examples"] = [
            {"input": f"{problem['func']}({', '.join(map(repr, args))})", "output": repr(_solve(problem, args))}
            for args in problem["tests"][:EXAMPLES_SHOWN]
        ]
    else:
        columns, rows = _run_sql(problem["solution"], 0)
        out["examples"] = [{"input": "Result for the sample data", "output": "\n".join([" | ".join(columns)] + [" | ".join(map(str, r)) for r in rows])}]
    return out


def _run_sql(query: str, dataset: int) -> tuple[list[str], list[list[Any]]]:
    conn = sqlite3.connect(":memory:")
    try:
        conn.executescript(SQL_SETUP + SQL_DATA[dataset])
        allowed = {sqlite3.SQLITE_SELECT, sqlite3.SQLITE_READ, sqlite3.SQLITE_FUNCTION, sqlite3.SQLITE_RECURSIVE}
        conn.set_authorizer(lambda action, *_: sqlite3.SQLITE_OK if action in allowed else sqlite3.SQLITE_DENY)
        deadline = time.monotonic() + 2
        conn.set_progress_handler(lambda: int(time.monotonic() > deadline), 10_000)
        cur = conn.execute(query)
        rows = [[round(v, 6) if isinstance(v, float) else v for v in r] for r in cur.fetchmany(200)]
        return [c[0] for c in cur.description or []], rows
    finally:
        conn.close()


def _check_sql(problem: dict[str, Any], code: str) -> dict[str, Any]:
    tests = []
    for n in range(len(SQL_DATA)):
        _, want = _run_sql(problem["solution"], n)
        test: dict[str, Any] = {"hidden": n > 0, "input": "Sample data" if n == 0 else "A second set of rows", "expected": want, "passed": False}
        try:
            _, got = _run_sql(code, n)
            key = lambda rows: rows if problem["ordered"] else sorted(rows, key=repr)
            test.update(got=got, passed=key(got) == key(want))
        except (sqlite3.Error, sqlite3.Warning) as exc:
            msg = str(exc)
            if "not authorized" in msg:
                msg = "Only SELECT queries can run here."
            elif "interrupted" in msg:
                msg = "The query took too long. Check for a join without a condition."
            test["error"] = msg
        tests.append(test)
    return _summary(tests)


def _check_python(problem: dict[str, Any], code: str) -> dict[str, Any]:
    outcomes = sandbox.run_function_tests(code, problem["func"], problem["tests"])
    tests = []
    for n, (args, outcome) in enumerate(zip(problem["tests"], outcomes)):
        want = _solve(problem, args)
        got = outcome.get("got")
        same = "got" in outcome and got == want and isinstance(got, bool) == isinstance(want, bool)
        tests.append({"hidden": n >= EXAMPLES_SHOWN, "input": f"{problem['func']}({', '.join(map(repr, args))})", "expected": want, "passed": same, **outcome})
    return _summary(tests)


def _summary(tests: list[dict[str, Any]]) -> dict[str, Any]:
    return {"passed": sum(t["passed"] for t in tests), "total": len(tests), "tests": tests}


def check_code(problem: dict[str, Any], code: str) -> dict[str, Any]:
    """Run the code against every test. Raises SandboxSecurityError when it cannot run at all."""
    if not code.strip():
        raise sandbox.SandboxSecurityError("Write some code first.")
    return _check_sql(problem, code) if problem["language"] == "SQL" else _check_python(problem, code)


def student_view(result: dict[str, Any]) -> dict[str, Any]:
    """Show visible tests in full, and only the first failing hidden test."""
    shown, hidden_shown = [], False
    for t in result["tests"]:
        if t["hidden"]:
            if t["passed"] or hidden_shown:
                continue
            hidden_shown = True
        shown.append({k: (v if k in ("hidden", "passed", "input", "error") else repr(v)) for k, v in t.items()})
    return {"passed": result["passed"], "total": result["total"], "tests": shown}


def _mentions(text: str, words: list[str]) -> bool:
    return any(re.search(r"(?<!\w)" + re.escape(w.lower()), text) for w in words)


def check_answer(concept_id: str, answer: str) -> dict[str, Any]:
    """Look for the points a good answer covers. This matches words; it does not judge meaning."""
    concept = CONCEPTS[concept_id]
    text = " ".join(answer.lower().split())
    words = len(text.split())
    points = [{"point": p, "covered": _mentions(text, kws), "say": say} for p, kws, say in concept["points"]]
    covered = sum(p["covered"] for p in points)
    has_example = _mentions(text, ["for example", "for instance", "e.g", "such as", "in my project", "jaise", "maan lo", "udaharan", "जैसे", "उदाहरण", "उदा"])
    score = 8 * covered / len(points) + (1 if words >= 40 else 0) + (1 if has_example else 0)
    if words < 15:
        score = min(score, 4)
    return {
        "id": concept_id, "title": concept["title"], "question": concept["question"], "answer": answer.strip(), "words": words,
        "points": points, "covered": covered, "total": len(points), "has_example": has_example, "score": round(score if covered else 0, 1),
    }


def build_mock_drive(role: str) -> dict[str, Any]:
    """Pick the questions for one attempt. Stored on the server with the answer key left out of the client copy."""
    rng = random.Random(secrets.randbits(64))
    aptitude = []
    for topic, count in APTITUDE_MIX.items():
        for n in rng.sample(range(len(APTITUDE[topic])), count):
            order = list(range(len(APTITUDE[topic][n][1])))
            rng.shuffle(order)
            aptitude.append({"id": f"{topic}-{n}", "order": order})
    coding: list[str] = []
    for language in ROLES[role]["coding"]:
        coding.append(rng.choice([p["id"] for p in PROBLEMS if p["language"] == language and p["id"] not in coding]))
    interview = [rng.choice(ROLES[role]["concepts"]), rng.choice(["project", "teamwork"])]
    return {"role": role, "aptitude": aptitude, "coding": coding, "interview": interview}


def public_mock_drive(paper: dict[str, Any]) -> dict[str, Any]:
    aptitude = []
    for item in paper["aptitude"]:
        topic, question, options, _, _ = APTITUDE_BY_ID[item["id"]]
        aptitude.append({"id": item["id"], "topic": topic, "question": question, "options": [options[i] for i in item["order"]]})
    return {
        "role": paper["role"], "aptitude": aptitude,
        "coding": [public_problem(PROBLEM_BY_ID[p]) for p in paper["coding"]],
        "interview": [{"id": c, "question": CONCEPTS[c]["question"]} for c in paper["interview"]],
    }


def grade_mock_drive(paper: dict[str, Any], answers: dict[str, Any], code: dict[str, Any], interview: dict[str, Any]) -> dict[str, Any]:
    review, topics = [], {}
    for item in paper["aptitude"]:
        topic, question, options, correct, why = APTITUDE_BY_ID[item["id"]]
        picked = answers.get(item["id"])
        chosen = item["order"][picked] if type(picked) is int and 0 <= picked < len(options) else None
        right = chosen == correct
        tally = topics.setdefault(topic, {"topic": topic, "correct": 0, "total": 0})
        tally["total"] += 1
        tally["correct"] += right
        review.append({"question": question, "topic": topic, "chosen": options[chosen] if chosen is not None else None, "correct_option": options[correct], "is_correct": right, "why": why})

    coding = []
    for pid in paper["coding"]:
        problem = PROBLEM_BY_ID[pid]
        entry: dict[str, Any] = {"id": pid, "title": problem["title"], "language": problem["language"], "score": 0.0, "passed": 0, "total": 0, "solution": problem["solution"]}
        submitted = str(code.get(pid) or "")
        if not submitted.strip() or submitted.strip() == problem["starter_code"].strip():
            entry["error"] = "Not attempted."
        else:
            try:
                result = check_code(problem, submitted)
                entry.update(student_view(result), score=round(10 * result["passed"] / result["total"], 1))
            except sandbox.SandboxSecurityError as exc:
                entry["error"] = str(exc)
        coding.append(entry)

    spoken = [check_answer(c, str(interview.get(c) or "")) for c in paper["interview"]]
    rounds = {
        "aptitude": {"score": sum(r["is_correct"] for r in review), "out_of": len(review), "topics": list(topics.values()), "review": review},
        "coding": {"score": round(sum(c["score"] for c in coding), 1), "out_of": 10 * len(coding), "problems": coding},
        "interview": {"score": round(sum(s["score"] for s in spoken), 1), "out_of": 10 * len(spoken), "answers": spoken},
    }
    total, out_of = sum(r["score"] for r in rounds.values()), sum(r["out_of"] for r in rounds.values())
    work_on = [f"{t['topic']}: {t['correct']} of {t['total']} right" for t in topics.values() if t["correct"] < 0.6 * t["total"]]
    work_on += [f"Coding: {c['title']}" for c in coding if c["score"] < 10]
    work_on += [f"Interview: {p['point'][0].lower()}{p['point'][1:]}" for s in spoken for p in s["points"] if not p["covered"]][:4]
    return {"target_role": paper["role"], **rounds, "total": round(total, 1), "out_of": out_of, "total_pct": round(100 * total / out_of), "work_on": work_on}
