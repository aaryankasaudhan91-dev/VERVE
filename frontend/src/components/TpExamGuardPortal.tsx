import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";
import { ConfirmButton, Message, Notice, StatusPill, statusLabel, day } from "./ui";

const BRANCHES = ["CSE", "IT", "AI-ML", "ECE"];
const YEARS = [2021, 2022, 2023, 2024, 2025];
const field = "px-3 py-2 rounded-lg border border-slate-300 text-sm";

type Question = { prompt: string; options: string[]; correct_index: number | null; explanation: string };
const blankQuestion = (): Question => ({ prompt: "", options: ["", "", "", ""], correct_index: null, explanation: "" });

const EVENTS: Record<string, string> = {
  TAB_HIDDEN: "Left the test tab",
  WINDOW_BLUR: "Switched to another window",
  FULLSCREEN_EXIT: "Left fullscreen",
  CLIPBOARD_BLOCKED: "Tried to copy or paste",
  CONTEXT_MENU_BLOCKED: "Right-clicked",
  NAVIGATION_ATTEMPT: "Tried to leave the page",
  NO_FACE_DETECTED: "Not visible on camera, or camera covered",
  MULTIPLE_FACES_DETECTED: "More than one person on camera",
  CAMERA_DISCONNECTED: "Camera disconnected",
};

const Picks: React.FC<{ label: string; all: Array<string | number>; value: Array<string | number>; onChange: (v: any[]) => void }> = ({ label, all, value, onChange }) => (
  <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
    <legend className="float-left mr-3 text-[var(--verve-text-muted)]">{label}</legend>
    {all.map((x) => (
      <label key={x} className="flex items-center gap-1.5 cursor-pointer">
        <input type="checkbox" checked={value.includes(x)} onChange={(e) => onChange(e.target.checked ? [...value, x] : value.filter((v) => v !== x))} />
        {x}
      </label>
    ))}
  </fieldset>
);

export const TpExamGuardPortal: React.FC<{ token: string }> = ({ token }) => {
  const [drives, setDrives] = useState<any[]>([]);
  const [rules, setRules] = useState<Record<string, { branches: string[]; years: number[] }>>({});
  const [reports, setReports] = useState<any[]>([]);
  const [mocks, setMocks] = useState<any[]>([]);
  const [tests, setTests] = useState<any[]>([]);
  const [bank, setBank] = useState<Record<string, any[]>>({});
  const [msg, setMsg] = useState<Message>(null);
  const [selected, setSelected] = useState<any | null>(null);
  const [notes, setNotes] = useState("");

  const [title, setTitle] = useState("");
  const [mode, setMode] = useState<"PRACTICE" | "SECURE">("SECURE");
  const [skill, setSkill] = useState("");
  const [minutes, setMinutes] = useState(20);
  const [questions, setQuestions] = useState<Question[]>([blankQuestion()]);

  const load = async () => {
    const [rep, list, dash, mock] = await Promise.all([api.listTpExamGuardReports(token), api.listExamGuardAssessments(token), api.tpDashboard(token), api.getTpMockDriveReports(token)]);
    setReports(rep.reports);
    setTests(list.assessments);
    setDrives(dash.drives);
    setMocks(mock.reports);
    setRules(Object.fromEntries(dash.drives.map((d: any) => [d.id, { branches: d.rules.allowed_branches || BRANCHES, years: d.rules.allowed_admission_years || YEARS }])));
  };
  const act = async (work: () => Promise<string>) => {
    try {
      const text = await work();
      await load();
      setMsg({ ok: true, text });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
  };

  useEffect(() => {
    load().catch((e) => setMsg({ ok: false, text: e.message }));
    api.questionBank(token).then((r) => setBank(r.bank)).catch(() => {});
  }, [token]);

  const setQ = (i: number, part: Partial<Question>) => setQuestions(questions.map((q, n) => (n === i ? { ...q, ...part } : q)));
  const filled = questions.filter((q) => q.prompt.trim() || q.options.some((o) => o.trim()));

  const review = (status: "REVIEWED_CLEARED" | "REVIEWED_FLAGGED" | "RETAKE_ALLOWED") =>
    act(async () => {
      await api.reviewTpExamGuardReport(token, selected.id, status, notes);
      setSelected(null);
      return `${selected.student_name}: ${statusLabel(status).toLowerCase()}.`;
    });

  return (
    <div className="space-y-4">
      <Notice msg={msg} onClose={() => setMsg(null)} />

      <section className="tile space-y-3">
        <div>
          <h2 className="font-bold text-xl">Jobs from recruiters</h2>
          <p className="text-sm text-[var(--verve-text-muted)]">Choose who can see each job, then approve it.</p>
        </div>
        {drives.length === 0 && <p className="text-sm text-[var(--verve-text-muted)]">No jobs yet.</p>}
        {[...drives].sort((a, b) => Number(b.status === "PENDING_TP_APPROVAL") - Number(a.status === "PENDING_TP_APPROVAL")).map((d) => {
          const r = rules[d.id];
          const missing = !r || r.branches.length === 0 || r.years.length === 0;
          return (
            <div key={d.id} className="py-4 border-t border-[var(--verve-border)] flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2"><span className="font-bold">{d.role_title}, {d.company_name}</span><StatusPill status={d.status} /><span className="text-sm text-[var(--verve-text-muted)]">{day(d.slot_date)}</span></div>
                {r && <Picks label="Branches" all={BRANCHES} value={r.branches} onChange={(branches) => setRules({ ...rules, [d.id]: { ...r, branches } })} />}
                {r && <Picks label="Joined in" all={YEARS} value={r.years} onChange={(years) => setRules({ ...rules, [d.id]: { ...r, years } })} />}
              </div>
              <div className="flex gap-2">
                <button
                  disabled={missing}
                  title={missing ? "Choose at least one branch and one year" : undefined}
                  onClick={() => act(async () => {
                    await api.approveTpDrive(token, d.id, "APPROVE", r.branches, r.years);
                    return `${d.role_title} is open to ${r.branches.join(", ")} students who joined in ${[...r.years].sort().join(", ")}.`;
                  })}
                  className="btn btn-primary !py-2 disabled:opacity-50"
                >
                  {d.status === "PUBLISHED" ? "Save who can apply" : "Approve"}
                </button>
                {d.status !== "REJECTED" && (
                  <ConfirmButton
                    ask="Hide from students?"
                    onConfirm={() => act(async () => {
                      await api.approveTpDrive(token, d.id, "REJECT");
                      return `${d.role_title} is rejected. Students cannot see it.`;
                    })}
                    className="btn btn-quiet !py-2"
                  >
                    Reject
                  </ConfirmButton>
                )}
              </div>
            </div>
          );
        })}
      </section>

      <form
        className="tile space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          const unmarked = filled.findIndex((q) => q.correct_index === null);
          if (unmarked >= 0) return setMsg({ ok: false, text: `Mark the right answer for question ${questions.indexOf(filled[unmarked]) + 1}.` });
          act(async () => {
            await api.createExamGuardAssessment(token, {
              title, mode, target_skill: skill, duration_minutes: minutes, require_webcam_consent: false, difficulty: "Medium",
              // Empty answer boxes are dropped, so the right answer's position is worked out again
              questions: filled.map((q) => {
                const options = q.options.map((o) => o.trim()).filter(Boolean);
                return { ...q, options, correct_index: options.indexOf(q.options[q.correct_index!].trim()) };
              }),
            });
            setTitle("");
            setQuestions([blankQuestion()]);
            return `${title} is published with ${filled.length} ${filled.length === 1 ? "question" : "questions"}.`;
          });
        }}
      >
        <div>
          <h2 className="font-bold text-xl">Create a test</h2>
          <p className="text-sm text-[var(--verve-text-muted)]">A placement test counts once and adds the skill at 70% or more. A practice test can be repeated.</p>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="text-sm font-semibold">Title<input required value={title} onChange={(e) => setTitle(e.target.value)} className={`${field} mt-1 w-full font-normal`} /></label>
          <label className="text-sm font-semibold">Kind<select value={mode} onChange={(e) => setMode(e.target.value as any)} className={`${field} mt-1 w-full font-normal`}><option value="SECURE">Placement test</option><option value="PRACTICE">Practice test</option></select></label>
          <label className="text-sm font-semibold">Skill it checks<input required value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="SQL" className={`${field} mt-1 w-full font-normal`} /></label>
          <label className="text-sm font-semibold">Minutes<input required type="number" min={5} max={180} value={minutes || ""} onChange={(e) => setMinutes(parseInt(e.target.value, 10) || 0)} className={`${field} mt-1 w-full font-normal`} /></label>
        </div>
        <label className="text-sm font-semibold flex flex-wrap items-center gap-2">
          Add ready-made questions
          <select
            value=""
            onChange={(e) => {
              const have = new Set(filled.map((q) => q.prompt));
              setQuestions([...filled, ...bank[e.target.value].filter((q) => !have.has(q.prompt))]);
              if (!skill) setSkill(e.target.value);
            }}
            className={`${field} font-normal`}
          >
            <option value="">Choose a subject</option>
            {Object.entries(bank).map(([name, qs]) => <option key={name} value={name}>{name} ({qs.length})</option>)}
          </select>
        </label>
        <div className="space-y-4">
          {questions.map((q, i) => (
            <fieldset key={i} className="well space-y-3">
              <div className="flex items-center justify-between gap-3">
                <legend className="font-bold text-sm">Question {i + 1}</legend>
                {questions.length > 1 && <button type="button" onClick={() => setQuestions(questions.filter((_, n) => n !== i))} className="text-sm font-semibold text-indigo-600 hover:underline">Remove</button>}
              </div>
              <input aria-label={`Question ${i + 1}`} value={q.prompt} onChange={(e) => setQ(i, { prompt: e.target.value })} placeholder="Type the question" className={`${field} w-full`} />
              <div className="grid sm:grid-cols-2 gap-2">
                {q.options.map((o, n) => (
                  <div key={n} className="flex items-center gap-2">
                    <input type="radio" name={`right-${i}`} aria-label={`Answer ${n + 1} is right`} disabled={!o.trim()} checked={q.correct_index === n} onChange={() => setQ(i, { correct_index: n })} />
                    <input aria-label={`Question ${i + 1}, answer ${n + 1}`} value={o} onChange={(e) => setQ(i, { options: q.options.map((x, k) => (k === n ? e.target.value : x)), ...(q.correct_index === n && !e.target.value.trim() ? { correct_index: null } : {}) })} placeholder={`Answer ${n + 1}`} className={`${field} w-full`} />
                  </div>
                ))}
              </div>
              <p className="text-xs text-[var(--verve-text-muted)]">Select the circle next to the right answer.</p>
            </fieldset>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setQuestions([...questions, blankQuestion()])} className="btn btn-quiet">Add a question</button>
          <button type="submit" disabled={filled.length === 0} className="btn btn-primary disabled:opacity-50">Publish test</button>
        </div>
      </form>

      <section className="tile space-y-3">
        <h2 className="font-bold text-xl">Published tests</h2>
        <div className="overflow-x-auto">
          <table className="sheet">
            <thead><tr><th>Test</th><th>Kind</th><th>Skill</th><th className="num">Questions</th><th className="num">Minutes</th></tr></thead>
            <tbody>{tests.map((t) => <tr key={t.id}><td className="font-bold">{t.title}</td><td>{t.mode === "SECURE" ? "Placement" : "Practice"}</td><td>{t.target_skill}</td><td className="num">{t.question_count}</td><td className="num">{t.duration_minutes}</td></tr>)}</tbody>
          </table>
        </div>
      </section>

      <section className="tile space-y-3">
        <h2 className="font-bold text-xl">Test results to review</h2>
        {reports.length === 0 ? <p className="text-sm text-[var(--verve-text-muted)]">No finished tests yet.</p> : (
          <div className="overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Student</th><th>Test</th><th className="num">Score</th><th className="num">Warnings</th><th>Result</th><th>Review</th><th><span className="sr-only">Action</span></th></tr></thead>
              <tbody>
                {reports.map((r) => (
                  <tr key={r.id}>
                    <td><span className="block font-bold">{r.student_name}</span><span className="text-[var(--verve-text-muted)]">{r.roll_number}</span></td>
                    <td>{r.assessment_title}</td>
                    <td className="num">{r.score_pct}%</td>
                    <td className="num">{r.total_strikes}</td>
                    <td><StatusPill status={r.attempt_status} /></td>
                    <td><StatusPill status={r.review_status} /></td>
                    <td className="num"><button onClick={() => { setSelected(r); setNotes(r.reviewer_notes || ""); }} className="font-semibold text-indigo-600 hover:underline">Review</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="tile space-y-3">
        <h2 className="font-bold text-xl">Mock drives</h2>
        {mocks.length === 0 ? <p className="text-sm text-[var(--verve-text-muted)]">No student has finished a mock drive yet.</p> : (
          <div className="overflow-x-auto">
            <table className="sheet">
              <thead><tr><th>Student</th><th>Role</th><th className="num">Aptitude</th><th className="num">Coding</th><th className="num">Interview</th><th className="num">Total</th></tr></thead>
              <tbody>{mocks.map((m) => <tr key={m.id}><td className="font-bold">{m.student_name}</td><td>{m.target_role}</td><td className="num">{m.round1_score} of 15</td><td className="num">{m.round2_score} of 20</td><td className="num">{m.round3_score} of 20</td><td className="num">{m.total_pct ?? 0}%</td></tr>)}</tbody>
            </table>
          </div>
        )}
      </section>

      {selected && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" className="tile max-w-xl w-full space-y-4" onClick={(e) => e.stopPropagation()}>
            <div>
              <h3 className="font-bold text-lg">{selected.student_name}, {selected.assessment_title}</h3>
              <p className="text-sm text-[var(--verve-text-muted)]">{selected.score_pct}%. {selected.summary}</p>
            </div>
            <ul className="well max-h-48 overflow-y-auto text-sm space-y-1.5">
              {selected.events.length === 0 && <li>Nothing unusual was recorded.</li>}
              {selected.events.map((ev: any, i: number) => (
                <li key={i} className="flex justify-between gap-3"><span>{EVENTS[ev.event_type] || ev.event_type}</span><span className="text-[var(--verve-text-muted)]">{new Date(ev.created_at).toLocaleTimeString("en-IN")}</span></li>
              ))}
            </ul>
            <textarea rows={2} aria-label="Your notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Your notes" className={`${field} w-full`} />
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => setSelected(null)} className="btn btn-quiet !py-2">Close</button>
              {selected.assessment_mode === "SECURE" && <button onClick={() => review("RETAKE_ALLOWED")} className="btn btn-quiet !py-2">Allow a retake</button>}
              <button onClick={() => review("REVIEWED_FLAGGED")} className="btn btn-quiet !py-2 !text-[var(--status-disputed-text)]">Flag</button>
              <button onClick={() => review("REVIEWED_CLEARED")} className="btn btn-primary !py-2">Clear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
