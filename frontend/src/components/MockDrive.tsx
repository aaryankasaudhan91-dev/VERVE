import React, { useEffect, useRef, useState } from "react";
import { verveApi as api } from "../api/client";
import { Problem } from "./Practice";
import { AnswerPoints, CodeEditor, ConfirmButton, Message, Meter, Notice, TestResults } from "./ui";

type Work = { answers: Record<string, number>; code: Record<string, string>; interview: Record<string, string> };
const EMPTY: Work = { answers: {}, code: {}, interview: {} };
const STEPS = ["Aptitude", "Coding", "Interview"];

// Work is kept in this tab, so switching pages or a refresh does not lose it
const load = (id: string): Work => {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(`verve-mock-${id}`) || "{}") };
  } catch {
    return EMPTY;
  }
};

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export const MockDrive: React.FC<{ token: string }> = ({ token }) => {
  const [info, setInfo] = useState<any | null>(null);
  const [role, setRole] = useState("");
  const [drive, setDrive] = useState<any | null>(null);
  const [endsAt, setEndsAt] = useState(0);
  const [left, setLeft] = useState(0);
  const [work, setWork] = useState<Work>(EMPTY);
  const [step, setStep] = useState(0);
  const [runs, setRuns] = useState<Record<string, any>>({});
  const [report, setReport] = useState<any | null>(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Message>(null);
  const sending = useRef(false);

  const fail = (e: any) => setMsg({ ok: false, text: e.message });

  const refresh = () => api.mockDrive(token).then(setInfo).catch(fail);
  useEffect(() => {
    refresh();
  }, [token]);

  const open = (d: any) => {
    setReport(null);
    setRuns({});
    setStep(0);
    setWork(load(d.drive_id));
    setLeft(d.seconds_left);
    setEndsAt(Date.now() + d.seconds_left * 1000);
    setDrive(d);
  };

  const update = (part: Partial<Work>) => {
    const next = { ...work, ...part };
    setWork(next);
    sessionStorage.setItem(`verve-mock-${drive.drive_id}`, JSON.stringify(next));
  };

  const submit = async () => {
    if (sending.current) return;
    sending.current = true;
    setBusy("submit");
    setMsg(null);
    try {
      const res = await api.submitMockDrive(token, drive.drive_id, work);
      sessionStorage.removeItem(`verve-mock-${drive.drive_id}`);
      setReport(res.report);
      setDrive(null);
      window.scrollTo({ top: 0 });
      await refresh();
    } catch (e) {
      fail(e);
    } finally {
      sending.current = false;
      setBusy("");
    }
  };
  const submitRef = useRef(submit);
  submitRef.current = submit;

  useEffect(() => {
    if (!drive) return;
    const t = window.setInterval(() => {
      const s = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) {
        window.clearInterval(t);
        submitRef.current();
      }
    }, 1000);
    return () => window.clearInterval(t);
  }, [drive, endsAt]);

  if (report) return <Report report={report} onBack={() => setReport(null)} />;

  if (drive) {
    const done = [
      `${Object.keys(work.answers).length} of ${drive.aptitude.length}`,
      `${drive.coding.filter((p: any) => (work.code[p.id] ?? p.starter_code).trim() !== p.starter_code.trim()).length} of ${drive.coding.length}`,
      `${drive.interview.filter((q: any) => (work.interview[q.id] || "").trim()).length} of ${drive.interview.length}`,
    ];
    return (
      <div className="space-y-4">
        <section className="tile !py-3 flex flex-wrap items-center justify-between gap-3 sticky top-[84px] z-30">
          <div className="flex flex-wrap gap-2">
            {STEPS.map((name, i) => (
              <button key={name} onClick={() => setStep(i)} aria-pressed={step === i} className={`btn !py-2 ${step === i ? "btn-primary" : "btn-quiet"}`}>{name} <span className="font-normal ml-1.5">{done[i]}</span></button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <span role="timer" aria-label="Time left" className={`font-bold text-lg tabular-nums ${left < 300 ? "text-[var(--status-disputed-text)]" : ""}`}>{clock(left)}</span>
            <ConfirmButton onConfirm={submit} disabled={busy === "submit"} ask="Submit everything?" className="btn btn-primary !py-2 disabled:opacity-60">{busy === "submit" ? "Marking…" : "Finish"}</ConfirmButton>
          </div>
        </section>
        <Notice msg={msg} onClose={() => setMsg(null)} />

        {step === 0 && (
          <section className="tile space-y-8">
            {drive.aptitude.map((q: any, n: number) => (
              <fieldset key={q.id} className="space-y-2">
                <legend className="font-bold mb-2">{n + 1}. {q.question} <span className="font-normal text-xs text-[var(--verve-text-muted)]">{q.topic}</span></legend>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((o: string, i: number) => (
                    <label key={o} className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-sm ${work.answers[q.id] === i ? "border-indigo-600 bg-[var(--verve-primary-subtle)] font-semibold" : "border-[var(--verve-border)]"}`}>
                      <input type="radio" name={q.id} checked={work.answers[q.id] === i} onChange={() => update({ answers: { ...work.answers, [q.id]: i } })} />
                      {o}
                    </label>
                  ))}
                </div>
              </fieldset>
            ))}
          </section>
        )}

        {step === 1 && drive.coding.map((p: any) => (
          <section key={p.id} className="tile grid lg:grid-cols-2 gap-6 items-start">
            <Problem q={p} />
            <div className="space-y-3">
              <CodeEditor label={`Your answer to ${p.title}`} value={work.code[p.id] ?? p.starter_code} onChange={(v) => update({ code: { ...work.code, [p.id]: v } })} />
              <button
                disabled={busy === p.id}
                onClick={async () => {
                  setBusy(p.id);
                  try {
                    const r = await api.runMockCode(token, drive.drive_id, p.id, work.code[p.id] ?? p.starter_code);
                    setRuns((prev) => ({ ...prev, [p.id]: r }));
                  } catch (e: any) {
                    setRuns((prev) => ({ ...prev, [p.id]: { error: e.message } }));
                  } finally {
                    setBusy("");
                  }
                }}
                className="btn btn-quiet disabled:opacity-60"
              >
                {busy === p.id ? "Running…" : "Run the examples"}
              </button>
              {runs[p.id]?.error && <pre className="well text-sm whitespace-pre-wrap">{runs[p.id].error}</pre>}
              {runs[p.id]?.tests && <TestResults {...runs[p.id]} />}
              <p className="text-xs text-[var(--verve-text-muted)]">Hidden tests also run when you finish.</p>
            </div>
          </section>
        ))}

        {step === 2 && (
          <section className="tile space-y-8">
            {drive.interview.map((q: any, n: number) => (
              <label key={q.id} className="block space-y-2">
                <span className="block font-bold">{n + 1}. {q.question}</span>
                <textarea rows={7} value={work.interview[q.id] || ""} onChange={(e) => update({ interview: { ...work.interview, [q.id]: e.target.value } })} placeholder="Answer as you would say it aloud. Give an example." className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                <span className="block text-xs text-[var(--verve-text-muted)]">{(work.interview[q.id] || "").trim().split(/\s+/).filter(Boolean).length} words. Aim for 40 or more.</span>
              </label>
            ))}
          </section>
        )}

        <div className="flex justify-between">
          <button disabled={step === 0} onClick={() => setStep(step - 1)} className="btn btn-quiet disabled:opacity-40">Back</button>
          {step < 2 && <button onClick={() => { setStep(step + 1); window.scrollTo({ top: 0 }); }} className="btn btn-primary">Next: {STEPS[step + 1].toLowerCase()}</button>}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <div className="bento">
        <section className="tile c7 space-y-5">
          <div>
            <h2 className="font-bold text-2xl">Mock drive</h2>
            <p className="text-sm text-[var(--verve-text-muted)] mt-1">A full practice placement drive in {info?.minutes ?? 45} minutes. It never affects your job applications.</p>
          </div>
          <table className="sheet">
            <thead><tr><th>Round</th><th>What you do</th><th className="num">Marks</th></tr></thead>
            <tbody>
              <tr><td className="font-bold">Aptitude</td><td>15 questions on numbers, reasoning, English and computer science</td><td className="num">15</td></tr>
              <tr><td className="font-bold">Coding</td><td>2 problems, run against real tests</td><td className="num">20</td></tr>
              <tr><td className="font-bold">Interview</td><td>2 written answers, checked for key points</td><td className="num">20</td></tr>
            </tbody>
          </table>
          {info?.unfinished ? (
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => open(info.unfinished)} className="btn btn-primary">Continue your {info.unfinished.role} drive</button>
              <span className="text-sm text-[var(--verve-text-muted)]">About {Math.ceil(info.unfinished.seconds_left / 60)} minutes left</span>
            </div>
          ) : (
            <form
              className="flex flex-wrap items-end gap-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy("start");
                setMsg(null);
                try {
                  open(await api.startMockDrive(token, role));
                } catch (err) {
                  fail(err);
                } finally {
                  setBusy("");
                }
              }}
            >
              <label className="text-sm font-semibold">Which job are you preparing for?
                <select required value={role} onChange={(e) => setRole(e.target.value)} className="block mt-1 px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  <option value="">Choose a role</option>
                  {(info?.roles || []).map((r: string) => <option key={r}>{r}</option>)}
                </select>
              </label>
              <button type="submit" disabled={!role || busy === "start"} className="btn btn-primary disabled:opacity-50">{busy === "start" ? "Starting…" : "Start the clock"}</button>
            </form>
          )}
        </section>
        <section className="tile c5 space-y-3">
          <h2 className="font-bold text-lg">Your past drives</h2>
          {info && info.attempts.length === 0 && <p className="text-sm text-[var(--verve-text-muted)]">None yet. Your first score will show here.</p>}
          {info?.attempts.map((a: any) => (
            <button key={a.id} onClick={() => api.mockAttempt(token, a.id).then((r) => setReport(r.report)).catch(fail)} className="well w-full text-left space-y-2 hover:bg-[var(--verve-primary-subtle)]">
              <span className="flex justify-between text-sm"><span className="font-bold">{a.role}</span><span>{a.total_pct ?? 0}%</span></span>
              <Meter value={a.total_pct ?? 0} label="Score" />
              <span className="block text-xs text-[var(--verve-text-muted)]">{new Date(a.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>
            </button>
          ))}
        </section>
      </div>
    </div>
  );
};

const Report: React.FC<{ report: any; onBack: () => void }> = ({ report, onBack }) => {
  // Attempts saved by an older version have no detail to show
  if (!report.aptitude) return (
    <section className="tile space-y-4"><p>This attempt was saved by an earlier version and has no details.</p><button onClick={onBack} className="btn btn-quiet">Back</button></section>
  );
  const rounds = [["Aptitude", report.aptitude], ["Coding", report.coding], ["Interview", report.interview]] as const;
  return (
    <div className="space-y-4">
      <section className="tile space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-bold text-2xl">{report.target_role} mock drive</h2>
            <p className="text-sm text-[var(--verve-text-muted)]">Finished in {report.minutes_taken} {report.minutes_taken === 1 ? "minute" : "minutes"}{report.late ? ", after the time limit" : ""}</p>
          </div>
          <div className="text-right"><div className="figure">{report.total_pct}%</div><div className="text-sm text-[var(--verve-text-muted)]">{report.total} of {report.out_of} marks</div></div>
        </div>
        <div className="grid sm:grid-cols-3 gap-5">
          {rounds.map(([name, r]) => (
            <div key={name} className="space-y-2">
              <div className="flex justify-between text-sm"><span className="font-semibold">{name}</span><span>{r.score} of {r.out_of}</span></div>
              <Meter value={(100 * r.score) / r.out_of} label={name} />
            </div>
          ))}
        </div>
        {report.work_on.length > 0 && (
          <div>
            <h3 className="font-bold mb-2">Work on these next</h3>
            <ul className="list-disc pl-5 text-sm space-y-1">{report.work_on.map((w: string) => <li key={w}>{w}</li>)}</ul>
          </div>
        )}
        <button onClick={onBack} className="btn btn-primary">Back to mock drives</button>
      </section>

      <section className="tile space-y-4">
        <h3 className="font-bold text-xl">Aptitude answers</h3>
        <div className="overflow-x-auto">
          <table className="sheet">
            <thead><tr><th>Question</th><th>You chose</th><th>Right answer</th><th>Why</th></tr></thead>
            <tbody>
              {report.aptitude.review.map((r: any) => (
                <tr key={r.question}>
                  <td className="font-semibold">{r.question}</td>
                  <td className={r.is_correct ? "text-[var(--status-verified-text)]" : "text-[var(--status-disputed-text)]"}>{r.chosen ?? "Left blank"}</td>
                  <td>{r.correct_option}</td>
                  <td className="text-[var(--verve-text-muted)]">{r.why}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tile space-y-6">
        <h3 className="font-bold text-xl">Coding</h3>
        {report.coding.problems.map((c: any) => (
          <div key={c.id} className="space-y-3">
            <h4 className="font-bold">{c.title}: {c.score} of 10</h4>
            {c.error && <p className="well text-sm">{c.error}</p>}
            {c.tests && <TestResults tests={c.tests} passed={c.passed} total={c.total} />}
            <details className="text-sm"><summary className="font-semibold cursor-pointer">See a solution</summary><pre className="well mt-2 text-xs overflow-x-auto">{c.solution}</pre></details>
          </div>
        ))}
      </section>

      <section className="tile space-y-6">
        <div>
          <h3 className="font-bold text-xl">Interview answers</h3>
          <p className="text-sm text-[var(--verve-text-muted)]">Marked by looking for key points, length and an example. It cannot judge how well you speak.</p>
        </div>
        {report.interview.answers.map((a: any) => (
          <div key={a.id} className="space-y-3">
            <h4 className="font-bold">{a.question} {a.score} of 10</h4>
            <p className="text-sm">{a.answer || "Left blank"}</p>
            <AnswerPoints points={a.points} />
          </div>
        ))}
      </section>
    </div>
  );
};
