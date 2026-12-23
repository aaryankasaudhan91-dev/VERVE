import React, { useState } from "react";
import { verveApi } from "../api/client";
import { StatusPill } from "./ui";

interface AgentPanelProps {
  token: string;
  queue: any[];
  onChange: (message: string) => void;
}

const ORDER = ["APPEAL", "AGENT_SHORTLIST", "AGENT_INTERVIEW", "AGENT_TRAINING"];

/** The placement officer's queue: the agent's drafts and student requests, each waiting for a decision. */
export const AgentPanel: React.FC<AgentPanelProps> = ({ token, queue, onChange }) => {
  const [steps, setSteps] = useState<string[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [removed, setRemoved] = useState<Record<string, string[]>>({});
  const waiting = queue.filter((h) => h.status === "PENDING").sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category));
  const decided = queue.filter((h) => h.status !== "PENDING");

  const attempt = async (key: string, work: () => Promise<void>) => {
    setBusy(key);
    setError("");
    try {
      await work();
    } catch (e: any) {
      setError(e?.message || "That did not work. Try again.");
    } finally {
      setBusy("");
    }
  };

  const run = () => attempt("run", async () => {
    const res = await verveApi.runAgent(token);
    setSteps(res.steps);
    onChange(res.created ? `The agent drafted ${res.created} ${res.created === 1 ? "action" : "actions"} for you to check.` : "The agent found nothing new to do.");
  });

  const decide = (h: any, decision: "APPROVED" | "DISMISSED") => attempt(h.id, async () => {
    const ids = h.people?.length ? h.people.map((p: any) => p.student_id).filter((id: string) => !removed[h.id]?.includes(id)) : undefined;
    const res = await verveApi.decideHitl(token, h.id, decision, decision === "APPROVED" ? ids : undefined);
    const skipped = res.skipped?.length ? ` Skipped ${res.skipped.join(", ")} because something changed since the draft.` : "";
    onChange(decision === "DISMISSED" ? `Dismissed: ${h.title}.` : `Approved: ${h.title}.${res.done ? ` Done for ${res.done.length}.` : ""}${skipped}`);
  });

  const toggle = (id: string, student: string) =>
    setRemoved((r) => ({ ...r, [id]: r[id]?.includes(student) ? r[id].filter((s) => s !== student) : [...(r[id] || []), student] }));

  return (
    <section className="tile !p-0">
      <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--verve-border)]">
        <div>
          <h2 className="font-bold text-lg">Waiting for your decision ({waiting.length})</h2>
          <p className="text-sm text-[var(--verve-text-muted)]">The placement agent drafts the next steps. Nothing happens until you approve.</p>
        </div>
        <button onClick={run} disabled={busy !== ""} className="btn btn-primary">{busy === "run" ? "Reading open jobs…" : "Run the agent"}</button>
      </div>

      {error && <p role="alert" className="px-5 py-3 text-sm text-[var(--status-disputed-text)] bg-[var(--status-disputed-bg)]">{error}</p>}

      {steps.length > 0 && (
        <div className="px-5 py-4 bg-[var(--verve-surface-elevated)] border-b border-[var(--verve-border)]">
          <h3 className="font-bold text-sm mb-2">What the agent looked at</h3>
          <ol className="text-sm space-y-1 list-decimal pl-5 text-[var(--verve-text-muted)]">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
        </div>
      )}

      {waiting.length === 0 && <p className="p-5 text-sm text-[var(--verve-text-muted)]">Nothing is waiting. Run the agent to look for shortlists, interviews and training to set up.</p>}

      <div className="divide-y divide-[var(--verve-border)]">
        {waiting.map((h) => {
          const people: any[] = h.people || [];
          const kept = people.length - (removed[h.id]?.length || 0);
          return (
            <article key={h.id} className="p-5 grid lg:grid-cols-[1fr_auto] gap-x-8 gap-y-4">
              <div className="space-y-3 min-w-0">
                <div>
                  <h3 className="font-bold">{h.title}</h3>
                  <p className="text-sm text-[var(--verve-text-muted)] mt-0.5">{h.category === "APPEAL" ? `Student’s reason: ${h.driver_text}` : h.driver_text}</p>
                </div>
                {people.length > 0 && (
                  <ul className="grid sm:grid-cols-2 xl:grid-cols-3 gap-x-6">
                    {people.map((p) => (
                      <li key={p.student_id} className="border-t border-[var(--verve-border)]">
                        <label className="flex items-center gap-2.5 py-2 text-sm cursor-pointer">
                          <input type="checkbox" checked={!removed[h.id]?.includes(p.student_id)} onChange={() => toggle(h.id, p.student_id)} />
                          <span className="font-semibold flex-1">{p.name}</span>
                          <span className="text-[var(--verve-text-muted)]">{p.note}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex lg:flex-col gap-2 lg:w-44">
                <button onClick={() => decide(h, "APPROVED")} disabled={busy !== "" || (people.length > 0 && kept === 0)} className="btn btn-primary">{people.length ? h.recommendation : "Approve"}</button>
                <button onClick={() => decide(h, "DISMISSED")} disabled={busy !== ""} className="btn btn-quiet">Dismiss</button>
              </div>
            </article>
          );
        })}
      </div>

      {decided.length > 0 && (
        <details className="border-t border-[var(--verve-border)] px-5 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">Already decided ({decided.length})</summary>
          <ul className="mt-2 divide-y divide-[var(--verve-border)]">
            {decided.map((h) => <li key={h.id} className="py-2 flex items-center justify-between gap-4"><span>{h.title}</span><StatusPill status={h.status} /></li>)}
          </ul>
        </details>
      )}
    </section>
  );
};
