import React, { useMemo, useState } from "react";
import { verveApi } from "../api/client";

/* ============================================================================
   1. T&P OFFICER EXECUTIVE COMMAND CENTER (/tp/dashboard) — Cobalt & Cyan
   ============================================================================ */
interface TpDashboardProps {
  token: string;
  portalData: any;
  newDrive: { company_name: string; role_title: string; slot_date: string; min_cgpa: number };
  setNewDrive: (val: any) => void;
  setActionMsg: (msg: string) => void;
  refreshPortalData: () => Promise<void>;
}

export const TpDashboardPage: React.FC<TpDashboardProps> = ({
  token,
  portalData,
  newDrive,
  setNewDrive,
  setActionMsg,
  refreshPortalData
}) => {
  const hitl = portalData.hitl_queue || [];
  const drives = portalData.drives || [];

  return (
    <div className="space-y-6">
      {/* Executive Command Ribbon + 4 KPI Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Total Students", val: portalData.kpis?.total_students ?? 0, bar: "from-emerald-500 to-cyan-500" },
          { label: "Published Drives", val: portalData.kpis?.total_drives ?? 0, bar: "from-cyan-500 to-blue-600" },
          { label: "Verified Coverage", val: `${portalData.kpis?.verified_skill_coverage_pct ?? 0}%`, bar: "from-blue-600 to-violet-600" },
          { label: "Pending HITL", val: portalData.kpis?.pending_hitl_count ?? 0, bar: "from-violet-600 to-fuchsia-500" }
        ].map((kpi) => (
          <div key={kpi.label} className="sharp-card p-5 space-y-2 relative overflow-hidden">
            <div className={`h-1.5 w-full rounded-full bg-gradient-to-r ${kpi.bar}`} />
            <div className="font-mono text-[11px] uppercase text-[var(--verve-text-muted)] pt-1">{kpi.label}</div>
            <div className="font-headline font-bold text-3xl">{kpi.val}</div>
          </div>
        ))}
      </div>

      {/* Full-Width Priority HITL Queue + NAAC Export Strip */}
      <div className="sharp-card border-t-4 border-t-blue-600 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--verve-border)] pb-4">
          <div>
            <span className="font-mono text-[11px] font-bold uppercase text-blue-600 dark:text-blue-400">
              Human-in-the-Loop Governance
            </span>
            <h2 className="font-headline font-bold text-xl">Priority Appeals &amp; Mentoring Approvals ({hitl.length})</h2>
          </div>
          <button
            onClick={async () => {
              const exp = await verveApi.naacExport(token);
              setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
            }}
            className="sharp-btn px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold"
          >
            Export NAAC / NIRF Summary
          </button>
        </div>

        {hitl.length === 0 ? (
          <p className="text-xs text-[var(--verve-text-muted)] py-2">No pending appeals or mentoring approvals in queue.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            {hitl.map((h: any) => (
              <div key={h.id} className="p-4 rounded-xl border border-[var(--status-pending-border)] bg-[var(--status-pending-bg)] text-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-headline font-bold text-sm">{h.title}</span>
                  <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-black/10">{h.status}</span>
                </div>
                <p className="text-[var(--verve-text-muted)] leading-relaxed">{h.driver_text}</p>
                {h.status === "PENDING" && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={async () => {
                        await verveApi.decideHitl(token, h.id, "APPROVED");
                        setActionMsg(`Approved ${h.id}`);
                        refreshPortalData();
                      }}
                      className="sharp-btn px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold"
                    >
                      Approve
                    </button>
                    <button
                      onClick={async () => {
                        await verveApi.decideHitl(token, h.id, "DISMISSED");
                        setActionMsg(`Dismissed ${h.id}`);
                        refreshPortalData();
                      }}
                      className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom 7 / 5 Asymmetric Split: Clash-Free Schedule Timeline + Publish Form */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 sharp-card border-t-4 border-t-cyan-500 p-6 space-y-4">
          <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
            Clash-Free Placement Drive Timeline ({drives.length})
          </h2>
          {drives.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
          ) : (
            <div className="space-y-3 border-l-2 border-cyan-500/40 ml-2 pl-4">
              {drives.map((d: any) => (
                <div key={d.id} className="p-3.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex items-center justify-between">
                  <div>
                    <div className="font-headline font-bold text-sm">{d.company_name}</div>
                    <div className="text-[var(--verve-text-muted)]">{d.role_title} · Min CGPA {d.min_cgpa ?? "—"}</div>
                  </div>
                  <span className="font-mono font-bold px-2.5 py-1 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                    {d.slot_date}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await verveApi.createDrive(token, newDrive);
            setActionMsg(`Published drive for ${newDrive.company_name}.`);
            setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
            refreshPortalData();
          }}
          className="lg:col-span-5 sharp-card border-t-4 border-t-violet-600 p-6 space-y-3.5"
        >
          <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
            Publish Placement Drive
          </h2>
          <div>
            <label className="block text-xs font-bold mb-1">Company Name</label>
            <input
              required
              placeholder="Acme Cloud Systems"
              value={newDrive.company_name}
              onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-lg bg-[var(--verve-surface-elevated)] text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Role Title</label>
            <input
              required
              placeholder="Backend Engineer"
              value={newDrive.role_title}
              onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-lg bg-[var(--verve-surface-elevated)] text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1">Slot Date</label>
              <input
                required
                type="date"
                value={newDrive.slot_date}
                onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                className="w-full px-3 py-2.5 border border-[var(--verve-border)] rounded-lg bg-[var(--verve-surface-elevated)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Min CGPA</label>
              <input
                required
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={newDrive.min_cgpa}
                onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                className="w-full px-3 py-2.5 border border-[var(--verve-border)] rounded-lg bg-[var(--verve-surface-elevated)] text-xs"
              />
            </div>
          </div>
          <button type="submit" className="w-full sharp-btn py-3 bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-bold">
            Publish Clash-Free Drive →
          </button>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
   2. RECRUITER TALENT DISCOVERY (/recruiter/candidates) — Violet & Magenta
   ============================================================================ */
export const RecruiterCandidatesPage: React.FC<{ portalData: any }> = ({ portalData }) => {
  const [search, setSearch] = useState("");
  const [minCgpa, setMinCgpa] = useState(0);
  const [onlyVerified, setOnlyVerified] = useState(false);

  const candidates = portalData.candidates || [];
  const filtered = useMemo(() => {
    return candidates.filter((c: any) => {
      const q = search.trim().toLowerCase();
      const matchesQ =
        !q ||
        String(c.full_name).toLowerCase().includes(q) ||
        String(c.branch).toLowerCase().includes(q) ||
        String(c.roll_number).toLowerCase().includes(q);
      const matchesCgpa = Number(c.cgpa || 0) >= minCgpa;
      const matchesVerified = !onlyVerified || (c.verified_skills?.length || 0) > 0;
      return matchesQ && matchesCgpa && matchesVerified;
    });
  }, [candidates, search, minCgpa, onlyVerified]);

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left 3-Col Sticky Filter Rail */}
      <aside className="lg:col-span-3 sharp-card border-t-4 border-t-violet-600 p-5 space-y-4 lg:sticky lg:top-20">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase text-fuchsia-600 dark:text-fuchsia-400">
            Proof-First Discovery
          </span>
          <h2 className="font-headline font-bold text-lg">Filter Candidates</h2>
        </div>

        <div>
          <label className="block text-xs font-bold mb-1">Search Name / Branch / Roll</label>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="e.g. CSE, Aarav..."
            className="w-full px-3 py-2 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs"
          />
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1">
            <span>Min CGPA</span>
            <span className="font-mono text-violet-600 dark:text-violet-400">{minCgpa.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min="0"
            max="9.5"
            step="0.5"
            value={minCgpa}
            onChange={(e) => setMinCgpa(Number(e.target.value))}
            className="w-full accent-violet-600"
          />
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold p-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
          <input type="checkbox" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} />
          Require 1+ Verified Skills
        </label>

        <div className="pt-2 border-t border-[var(--verve-border)] font-mono text-[11px] text-[var(--verve-text-muted)]">
          Showing {filtered.length} of {candidates.length} candidates
        </div>
      </aside>

      {/* Right 9-Col Candidate Dossier Cards */}
      <div className="lg:col-span-9 space-y-4">
        {filtered.length === 0 ? (
          <div className="sharp-card p-8 text-center text-xs text-[var(--verve-text-muted)]">
            No candidates match the selected filters in this college tenant.
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-4">
            {filtered.map((c: any) => {
              const initials = String(c.full_name || "ST")
                .split(" ")
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              const matchPct = c.match?.verified_match_pct ?? 0;
              return (
                <div key={c.student_id} className="sharp-card border-t-4 border-t-fuchsia-500 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-white font-headline font-bold text-sm flex items-center justify-center">
                        {initials}
                      </div>
                      <div>
                        <div className="font-headline font-bold text-sm">{c.full_name}</div>
                        <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">
                          #{c.roll_number} · {c.branch} · CGPA {c.cgpa}
                        </div>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full font-mono text-[11px] font-bold bg-violet-500/15 text-violet-700 dark:text-violet-300 border border-violet-500/30">
                      {matchPct}% Match
                    </span>
                  </div>

                  <div className="h-2 rounded-full bg-[var(--verve-surface-elevated)] overflow-hidden border border-[var(--verve-border)]">
                    <div className="h-full bg-gradient-to-r from-violet-600 to-fuchsia-500" style={{ width: `${matchPct}%` }} />
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      {c.verified_skills?.length || 0} Verified Skills
                    </span>
                    {(c.verified_skills || []).slice(0, 3).map((sk: any, idx: number) => (
                      <span key={idx} className="px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)]">
                        {typeof sk === "string" ? sk : sk.skill}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   3. FACULTY EVALUATOR SPLIT-SCREEN WORKBENCH (/evaluator/review/1) — Mint & Amber
   ============================================================================ */
interface EvaluatorReviewProps {
  token: string;
  portalData: any;
  setActionMsg: (msg: string) => void;
  refreshPortalData: () => Promise<void>;
}

export const EvaluatorReviewPage: React.FC<EvaluatorReviewProps> = ({
  token,
  portalData,
  setActionMsg,
  refreshPortalData
}) => {
  const queue = portalData.queue || [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rubricLevel, setRubricLevel] = useState<number>(4.0);
  const [feedback, setFeedback] = useState("Verified by faculty rubric.");

  const activeItem = queue.find((q: any) => q.id === selectedId) || queue[0] || null;

  return (
    <div className="grid lg:grid-cols-12 gap-6 items-start">
      {/* Left 4-Col Pending Queue */}
      <div className="lg:col-span-4 sharp-card border-t-4 border-t-amber-500 p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
          <h2 className="font-headline font-bold text-base">Verification Queue</h2>
          <span className="px-2 py-0.5 rounded font-mono text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            {queue.length} Pending
          </span>
        </div>

        {queue.length === 0 ? (
          <p className="text-xs text-[var(--verve-text-muted)] py-3">
            No student skill proofs waiting in the evaluation queue.
          </p>
        ) : (
          <div className="space-y-2">
            {queue.map((q: any) => {
              const selected = activeItem?.id === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setSelectedId(q.id)}
                  className={`w-full p-3.5 rounded-xl text-left border transition-all text-xs space-y-1 ${
                    selected
                      ? "bg-gradient-to-r from-emerald-500/15 to-amber-500/15 border-emerald-500 font-semibold"
                      : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)] hover:border-amber-500/50"
                  }`}
                >
                  <div className="font-bold text-sm">{q.full_name}</div>
                  <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">
                    #{q.roll_number} · {q.skill}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right 8-Col Active Evidence Inspector & Rubric Scorer */}
      <div className="lg:col-span-8 sharp-card border-t-4 border-t-emerald-500 p-6 space-y-5">
        {!activeItem ? (
          <div className="py-10 text-center space-y-2">
            <div className="font-headline font-bold text-lg">All Submissions Reviewed</div>
            <p className="text-xs text-[var(--verve-text-muted)]">
              When students submit new code or project evidence, it appears in the left queue for rubric grading.
            </p>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--verve-border)] pb-4">
              <div>
                <div className="font-mono text-[11px] uppercase text-emerald-600 dark:text-emerald-400 font-bold">
                  Active Evidence Inspector
                </div>
                <h2 className="font-headline font-bold text-xl">
                  {activeItem.full_name} (#{activeItem.roll_number}) · {activeItem.skill}
                </h2>
              </div>
              <span className="font-mono text-[11px] px-2.5 py-1 rounded bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)]">
                SHA-256 Sign-Off
              </span>
            </div>

            <div className="p-4 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] space-y-1.5">
              <div className="font-mono text-[11px] uppercase text-[var(--verve-text-muted)] font-bold">Submitted Proof</div>
              <p className="text-sm leading-relaxed">{activeItem.evidence_summary}</p>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold">Rubric Proficiency Level (1.0 – 5.0)</div>
              <div className="flex flex-wrap gap-2">
                {[1.0, 2.0, 3.0, 4.0, 5.0].map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setRubricLevel(lvl)}
                    className={`px-4 py-2 rounded-lg font-mono text-xs font-bold border transition-all ${
                      rubricLevel === lvl
                        ? "bg-gradient-to-r from-emerald-500 to-amber-500 text-white border-transparent shadow"
                        : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)]"
                    }`}
                  >
                    {lvl.toFixed(1)}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5">Faculty Evaluation Note</label>
              <input
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                onClick={async () => {
                  await verveApi.submitEvaluatorReview(token, activeItem.id, "VERIFIED", rubricLevel, feedback);
                  setActionMsg(`Verified ${activeItem.skill} for ${activeItem.full_name} (Level ${rubricLevel.toFixed(1)}).`);
                  refreshPortalData();
                }}
                className="sharp-btn px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white text-xs font-bold"
              >
                Mark Verified &amp; Sign Hash →
              </button>
              <button
                onClick={async () => {
                  await verveApi.submitEvaluatorReview(token, activeItem.id, "NEEDS_MORE_EVIDENCE", Math.min(2.0, rubricLevel), feedback || "Please attach additional proof.");
                  setActionMsg(`Requested more evidence for ${activeItem.skill}.`);
                  refreshPortalData();
                }}
                className="sharp-btn px-5 py-2.5 bg-[var(--verve-surface-elevated)] text-xs font-bold"
              >
                Needs More Evidence
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   4. SUPER ADMIN & CRYPTOGRAPHIC AUDIT LEDGER (/admin/dashboard) — Obsidian/Magenta
   ============================================================================ */
interface AdminDashboardProps {
  token: string;
  portalData: any;
  setActionMsg: (msg: string) => void;
  refreshPortalData: () => Promise<void>;
}

export const AdminDashboardPage: React.FC<AdminDashboardProps> = ({
  token,
  portalData,
  setActionMsg,
  refreshPortalData
}) => {
  const valid = Boolean(portalData.ledger_verification?.valid);
  const checked = portalData.ledger_verification?.checked_blocks ?? 0;

  return (
    <div className="space-y-6">
      {/* Top Dark Obsidian Ledger Command Strip */}
      <div className="rounded-2xl bg-[#070B19] text-white p-6 border border-fuchsia-500/40 shadow-2xl flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${valid ? "bg-emerald-400 animate-pulse" : "bg-rose-500"}`} />
            <span className="font-mono text-xs font-bold text-cyan-300 uppercase tracking-wider">
              SHA-256 CHAIN STATUS: {valid ? "VALID" : "TAMPERED"}
            </span>
          </div>
          <h2 className="font-headline font-bold text-2xl">
            Platform Governance &amp; Audit Console ({checked} Blocks Verified)
          </h2>
        </div>

        <button
          onClick={async () => {
            const v = await verveApi.verifyLedger(token);
            setActionMsg(`Ledger Verification: ${v.valid ? "VALID" : "TAMPERED"} (${v.checked_blocks} blocks checked)`);
          }}
          className="sharp-btn px-5 py-2.5 bg-gradient-to-r from-cyan-500 via-blue-600 to-fuchsia-500 text-white text-xs font-bold"
        >
          Verify Hash Chain Now
        </button>
      </div>

      {/* Bottom 6 / 6 Split: Hash Timeline + College Tenants Directory */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Hash Chain Timeline & Audit Logs */}
        <div className="lg:col-span-6 sharp-card border-t-4 border-t-fuchsia-500 p-6 space-y-4">
          <h3 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
            Linked Ledger Blocks
          </h3>
          {portalData.ledger_blocks?.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)]">
              No ledger events recorded yet. Events append automatically as skills are verified or drives published.
            </p>
          ) : (
            <div className="space-y-2.5 border-l-2 border-fuchsia-500/40 ml-2 pl-4">
              {portalData.ledger_blocks?.slice(0, 8).map((b: any) => (
                <div key={b.block_index} className="p-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px] flex justify-between gap-2">
                  <span className="font-bold text-fuchsia-600 dark:text-fuchsia-400">#{b.block_index} · {b.event_type}</span>
                  <span className="text-[var(--verve-text-muted)]">{String(b.block_hash).slice(0, 18)}...</span>
                </div>
              ))}
            </div>
          )}

          {portalData.audit_logs?.length > 0 && (
            <div className="pt-3 border-t border-[var(--verve-border)] space-y-2">
              <div className="text-xs font-bold">Append-Only Audit Logs ({portalData.audit_logs.length})</div>
              {portalData.audit_logs.slice(0, 5).map((log: any) => (
                <div key={log.id} className="p-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface)] font-mono text-[10px]">
                  {log.action_type} · {log.actor_role} · {log.target_entity}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Registered College Tenants */}
        <div className="lg:col-span-6 sharp-card border-t-4 border-t-blue-600 p-6 space-y-3">
          <h3 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
            Registered College Tenants ({portalData.colleges?.length || 0})
          </h3>
          {portalData.colleges?.map((c: any) => (
            <div key={c.id} className="p-3.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center gap-3">
              <div>
                <div className="font-headline font-bold text-sm">{c.name}</div>
                <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2 py-0.5 rounded font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                {c.status === "SUSPENDED" ? (
                  <button
                    onClick={async () => {
                      await verveApi.activateCollege(token, c.id);
                      setActionMsg(`Activated ${c.name}.`);
                      refreshPortalData();
                    }}
                    className="sharp-btn px-3 py-1 bg-emerald-600 text-white text-[10px] font-bold"
                  >
                    Activate
                  </button>
                ) : (
                  <button
                    onClick={async () => {
                      await verveApi.suspendCollege(token, c.id);
                      setActionMsg(`Suspended ${c.name} — active sessions revoked.`);
                      refreshPortalData();
                    }}
                    className="sharp-btn px-3 py-1 bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-[10px] font-bold"
                  >
                    Suspend
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
