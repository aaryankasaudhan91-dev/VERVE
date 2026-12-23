import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";
import { AnswerPoints, CodeEditor, Message, Notice, TestResults } from "./ui";

const field = "px-3 py-2 rounded-lg border border-slate-300 text-sm";

const CodingPractice: React.FC<{ token: string }> = ({ token }) => {
  const [topics, setTopics] = useState<Record<string, string[]>>({});
  const [language, setLanguage] = useState("Python");
  const [topic, setTopic] = useState("");
  const [questions, setQuestions] = useState<any[]>([]);
  const [active, setActive] = useState(0);
  const [code, setCode] = useState<Record<string, string>>({});
  const [results, setResults] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message>(null);

  useEffect(() => {
    api.practiceOptions(token)
      .then((r) => {
        setTopics(r.topics);
        setTopic(r.topics.Python?.[0] || "");
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [token]);

  // Questions always match the chosen language and topic
  useEffect(() => {
    if (!topic) return;
    let current = true;
    api.practiceQuestions(token, language, topic)
      .then((r) => {
        if (!current) return;
        setQuestions(r.questions);
        setActive(0);
      })
      .catch((e) => current && setMsg({ ok: false, text: e.message }));
    return () => {
      current = false;
    };
  }, [token, language, topic]);

  const q = questions[active];
  const result = q && results[q.id];

  const check = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.checkPractice(token, q.id, code[q.id] ?? q.starter_code);
      setResults((prev) => ({ ...prev, [q.id]: res }));
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="tile space-y-5">
      <div>
        <h2 className="font-bold text-xl">Coding practice</h2>
        <p className="text-sm text-[var(--verve-text-muted)]">Your code runs against real tests. When it fails, you get the failing test and a hint, not the answer.</p>
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <div className="flex flex-wrap gap-3">
        <label className="text-sm font-semibold flex items-center gap-2">Language
          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              setTopic(topics[e.target.value][0]);
            }}
            className={field}
          >
            {Object.keys(topics).map((l) => <option key={l}>{l}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold flex items-center gap-2">Topic
          <select value={topic} onChange={(e) => setTopic(e.target.value)} className={field}>
            {(topics[language] || []).map((t) => <option key={t}>{t}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-wrap gap-2">
        {questions.map((item, i) => (
          <button key={item.id} onClick={() => setActive(i)} aria-pressed={i === active} className={`btn !py-2 ${i === active ? "btn-primary" : "btn-quiet"}`}>
            {item.title}{results[item.id]?.is_correct ? " (solved)" : ""}
          </button>
        ))}
      </div>
      {q && (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-4">
            <Problem q={q} />
            <CodeEditor label={`Your ${q.language} code`} value={code[q.id] ?? q.starter_code} onChange={(v) => setCode((prev) => ({ ...prev, [q.id]: v }))} />
            <button onClick={check} disabled={busy} className="btn btn-primary disabled:opacity-60">{busy ? "Running your code…" : "Check my code"}</button>
          </div>
          <div className="space-y-4" aria-live="polite">
            {!result && <p className="well text-sm text-[var(--verve-text-muted)]">Results appear here after you check your code.</p>}
            {result && (
              <>
                <h3 className="font-bold text-lg">{result.is_correct ? "Correct. Every test passed." : result.error ? "Your code did not run" : "Not quite yet"}</h3>
                {result.error && <pre className="well text-sm whitespace-pre-wrap">{result.error}</pre>}
                {result.tests.length > 0 && <TestResults {...result} />}
                {result.hints.length > 0 && (
                  <div className="text-sm space-y-1">
                    <h4 className="font-bold">Think about</h4>
                    <ul className="list-disc pl-5 space-y-1">{result.hints.map((h: string) => <li key={h}>{h}</li>)}</ul>
                  </div>
                )}
                {result.solution && (
                  <details className="text-sm">
                    <summary className="font-semibold cursor-pointer">See another way to solve it</summary>
                    <pre className="well mt-2 text-xs overflow-x-auto">{result.solution}</pre>
                  </details>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
};

export const Problem: React.FC<{ q: any }> = ({ q }) => (
  <div className="space-y-3">
    <div>
      <h3 className="font-bold text-lg">{q.title}</h3>
      <p className="text-xs text-[var(--verve-text-muted)]">{q.language}, {q.difficulty.toLowerCase()}</p>
    </div>
    <p className="text-sm leading-relaxed">{q.prompt}</p>
    {q.examples.map((e: any) => (
      <pre key={e.input} className="well text-xs whitespace-pre-wrap">{e.input}{"\n"}{q.language === "SQL" ? e.output : `Answer: ${e.output}`}</pre>
    ))}
  </div>
);

const InterviewCoach: React.FC<{ token: string }> = ({ token }) => {
  const [topics, setTopics] = useState<any[]>([]);
  const [topic, setTopic] = useState("");
  const [answer, setAnswer] = useState("");
  const [result, setResult] = useState<any | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Message>(null);

  useEffect(() => {
    api.coachTopics(token)
      .then((r) => {
        setTopics(r.topics);
        setTopic(r.topics[0]?.id || "");
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [token]);

  const question = topics.find((t) => t.id === topic)?.question;

  return (
    <section className="tile space-y-5">
      <div>
        <h2 className="font-bold text-xl">Say it in your language, then in English</h2>
        <p className="text-sm text-[var(--verve-text-muted)]">Answer in Hindi, Marathi, Hinglish or English. VERVE looks for the key points and shows how to say each one in an interview. It matches words, so read the feedback as a checklist, not a judgement.</p>
      </div>
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setMsg(null);
            try {
              setResult(await api.coachAnswer(token, topic, answer));
            } catch (err: any) {
              setResult(null);
              setMsg({ ok: false, text: err.message });
            } finally {
              setBusy(false);
            }
          }}
        >
          <select
            aria-label="Interview question"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setAnswer("");
              setResult(null);
            }}
            className={`${field} w-full`}
          >
            {topics.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <p className="font-bold">{question}</p>
          <textarea aria-label="Your answer" rows={6} value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Jaise aap dost ko samjhaoge, waise likho…" className={`${field} w-full`} />
          <button type="submit" disabled={busy || !answer.trim()} className="btn btn-primary disabled:opacity-60">{busy ? "Checking…" : "Check my answer"}</button>
        </form>
        <div className="space-y-3" aria-live="polite">
          {result ? (
            <>
              <h3 className="font-bold text-lg">{result.covered} of {result.total} key points covered</h3>
              <AnswerPoints points={result.points} />
            </>
          ) : (
            <p className="well text-sm text-[var(--verve-text-muted)]">Your checklist appears here.</p>
          )}
        </div>
      </div>
    </section>
  );
};

export const Practice: React.FC<{ token: string }> = ({ token }) => (
  <div className="space-y-4">
    <CodingPractice token={token} />
    <InterviewCoach token={token} />
  </div>
);
