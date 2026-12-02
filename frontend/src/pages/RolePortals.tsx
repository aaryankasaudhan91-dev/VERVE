import React, { useMemo, useState } from "react";
import { verveApi } from "../api/client";

/* ============================================================================
   1. T&P OFFICER EXECUTIVE COMMAND (/tp/dashboard) — Kanban + NAAC Banner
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
  const pending = hitl.filter((h: any) => h.status === "PENDING");
  const resolved = hitl.filter((h: any) => h.status !== "PENDING");

  return (
    <div className="space-y-6">
      <div className="rounded-3xl bg-[#060918] text-white p-6 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
            Accreditation &amp; Placement Command
          </span>
          <h2 className="font-headline font-bold text-2xl mt-0.5">
            {portalData.kpis?.total_students ?? 0} Students • {portalData.kpis?.verified_skill_coverage_pct ?? 0}% Verified Coverage
          </h2>
        </div>
        <button
          onClick={async () => {
            const exp = await verveApi.naacExport(token);
            setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
          }}
          className="prism-glow-btn px-5 py-2.5 bg-gradient-to-r from-cyan-400 to-blue-600 text-white text-xs font-bold"
        >
          Export NAAC / NIRF Summary
        </button>
      </div>

      {/* Kanban HITL Columns */}
      <div className="grid md:grid-cols-2 gap-5">
        <div className="prism-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-2.5">
            <span className="font-headline font-bold text-base">Pending Approvals</span>
            <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300">
              {pending.length}
            </span>
          </div>
          {pending.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals in queue.</p>
          ) : (
            pending.map((h: any) => (
              <div key={h.id} className="p-4 rounded-2xl bg-[var(--status-pending-bg)] border border-[var(--status-pending-border)] text-xs space-y-2">
                <div className="font-bold">{h.title}</div>
                <p className="text-[var(--verve-text-muted)]">{h.driver_text}</p>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      await verveApi.decideHitl(token, h.id, "APPROVED");
                      setActionMsg(`Approved ${h.id}`);
                      refreshPortalData();
                    }}
                    className="sharp-btn px-3 py-1 bg-emerald-600 text-white text-xs font-bold"
                  >
                    Approve
                  </button>
                  <button
                    onClick={async () => {
                      await verveApi.decideHitl(token, h.id, "DISMISSED");
                      setActionMsg(`Dismissed ${h.id}`);
                      refreshPortalData();
                    }}
                    className="sharp-btn px-3 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="prism-glass p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-2.5">
            <span className="font-headline font-bold text-base">Decided Archive</span>
            <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">
              {resolved.length}
            </span>
          </div>
          {resolved.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)]">Approved or dismissed items appear here.</p>
          ) : (
            resolved.map((h: any) => (
              <div key={h.id} className="p-3.5 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] text-xs flex justify-between gap-2">
                <span className="font-semibold truncate">{h.title}</span>
                <span className="font-mono text-[10px] font-bold">{h.status}</span>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Drives List + Publisher */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 prism-glass p-6 space-y-3">
          <h3 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-2.5">
            Published Placement Drives ({drives.length})
          </h3>
          {drives.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
          ) : (
            drives.map((d: any) => (
              <div key={d.id} className="p-3.5 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] text-xs flex items-center justify-between">
                <div>
                  <div className="font-headline font-bold text-sm">{d.company_name}</div>
                  <div className="text-[var(--verve-text-muted)]">{d.role_title} • Min CGPA {d.min_cgpa ?? "—"}</div>
                </div>
                <span className="font-mono font-bold px-2.5 py-1 rounded-full bg-cyan-500/15 text-cyan-700 dark:text-cyan-300">{d.slot_date}</span>
              </div>
            ))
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
          className="lg:col-span-5 prism-neon-card p-6 space-y-3"
        >
          <h3 className="font-headline font-bold text-lg">Publish New Drive</h3>
          <input
            required
            placeholder="Company Name"
            value={newDrive.company_name}
            onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface-elevated)] text-xs"
          />
          <input
            required
            placeholder="Role Title"
            value={newDrive.role_title}
            onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
            className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface-elevated)] text-xs"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              required
              type="date"
              value={newDrive.slot_date}
              onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
              className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface-elevated)] text-xs"
            />
            <input
              required
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={newDrive.min_cgpa}
              onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface-elevated)] text-xs"
            />
          </div>
          <button type="submit" className="w-full prism-glow-btn py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold">
            Publish Drive →
          </button>
        </form>
      </div>
    </div>
  );
};

/* ============================================================================
   2. RECRUITER DISCOVERY (/recruiter/candidates) — Top Bar + 3-Col Bento Grid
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
      return matchesQ && Number(c.cgpa || 0) >= minCgpa && (!onlyVerified || (c.verified_skills?.length || 0) > 0);
    });
  }, [candidates, search, minCgpa, onlyVerified]);

  return (
    <div className="space-y-6">
      <div className="prism-glass p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search candidates by name, branch, roll..."
          className="flex-1 min-w-[220px] px-4 py-2.5 rounded-full border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs"
        />
        <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
          <label className="flex items-center gap-2">
            <span>Min CGPA: {minCgpa.toFixed(1)}</span>
            <input type="range" min="0" max="9.5" step="0.5" value={minCgpa} onChange={(e) => setMinCgpa(Number(e.target.value))} className="accent-fuchsia-500" />
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={onlyVerified} onChange={(e) => setOnlyVerified(e.target.checked)} />
            Verified Skills Only
          </label>
          <span className="font-mono text-[11px] text-fuchsia-600 dark:text-fuchsia-400">{filtered.length} Found</span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="prism-glass p-10 text-center text-xs text-[var(--verve-text-muted)]">
          No candidates match the active filters in this tenant.
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map((c: any) => {
            const matchPct = c.match?.verified_match_pct ?? 0;
            return (
              <div key={c.student_id} className="prism-neon-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-headline font-bold text-base">{c.full_name}</div>
                    <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">#{c.roll_number} • {c.branch} • {c.cgpa}</div>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white font-mono text-xs font-bold">
                    {matchPct}%
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {c.verified_skills?.length || 0} Verified
                  </span>
                  {(c.verified_skills || []).slice(0, 3).map((sk: any, idx: number) => (
                    <span key={idx} className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)]">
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
  );
};

/* ============================================================================
   3. FACULTY EVALUATOR (/evaluator/review/1) — Top Queue Carousel + Rubric Dial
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
    <div className="space-y-6">
      <div className="prism-glass p-4 flex flex-wrap items-center gap-2">
        <span className="font-mono text-xs font-bold uppercase text-amber-600 dark:text-amber-400 mr-2">
          Queue ({queue.length}):
        </span>
        {queue.length === 0 ? (
          <span className="text-xs text-[var(--verve-text-muted)]">All submissions reviewed.</span>
        ) : (
          queue.map((q: any) => (
            <button
              key={q.id}
              type="button"
              onClick={() => setSelectedId(q.id)}
              className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-all ${
                activeItem?.id === q.id
                  ? "bg-gradient-to-r from-emerald-400 to-amber-500 text-slate-950 border-transparent shadow"
                  : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)]"
              }`}
            >
              {q.full_name} • {q.skill}
            </button>
          ))
        )}
      </div>

      <div className="prism-neon-card p-6 sm:p-8 space-y-5">
        {!activeItem ? (
          <div className="py-10 text-center text-sm text-[var(--verve-text-muted)]">
            No pending proofs awaiting faculty review.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--verve-border)] pb-4">
              <div>
                <div className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">EVIDENCE INSPECTOR</div>
                <h2 className="font-headline font-bold text-2xl">{activeItem.full_name} (#{activeItem.roll_number}) • {activeItem.skill}</h2>
              </div>
              <span className="px-3 py-1 rounded-full font-mono text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                SHA-256 Sign-Off
              </span>
            </div>
            <div className="p-4 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] text-sm">
              {activeItem.evidence_summary}
            </div>
            <div className="flex flex-wrap gap-2">
              {[1.0, 2.0, 3.0, 4.0, 5.0].map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setRubricLevel(lvl)}
                  className={`px-5 py-2.5 rounded-full font-mono text-xs font-bold border ${
                    rubricLevel === lvl
                      ? "bg-gradient-to-r from-emerald-400 to-amber-500 text-slate-950 border-transparent shadow-lg"
                      : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)]"
                  }`}
                >
                  Level {lvl.toFixed(1)}
                </button>
              ))}
            </div>
            <input
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs"
            />
            <div className="flex flex-wrap gap-3">
              <button
                onClick={async () => {
                  await verveApi.submitEvaluatorReview(token, activeItem.id, "VERIFIED", rubricLevel, feedback);
                  setActionMsg(`Verified ${activeItem.skill} for ${activeItem.full_name}.`);
                  refreshPortalData();
                }}
                className="prism-glow-btn px-6 py-2.5 bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-xs font-bold"
              >
                Mark Verified →
              </button>
              <button
                onClick={async () => {
                  await verveApi.submitEvaluatorReview(token, activeItem.id, "NEEDS_MORE_EVIDENCE", Math.min(2.0, rubricLevel), feedback || "Please attach additional proof.");
                  setActionMsg(`Requested more evidence for ${activeItem.skill}.`);
                  refreshPortalData();
                }}
                className="sharp-btn px-5 py-2.5 bg-[var(--verve-surface-elevated)] text-xs font-bold"
              >
                Needs Evidence
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   4. SUPER ADMIN (/admin/dashboard) — Horizontal Hash Chain + Tenant Table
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
      <div className="rounded-3xl bg-[#060918] text-white p-6 border border-fuchsia-500/40 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="font-mono text-xs font-bold text-cyan-300">
            ● CHAIN INTEGRITY: {valid ? "VALID" : "TAMPERED"} ({checked} BLOCKS)
          </div>
          <h2 className="font-headline font-bold text-2xl mt-1">Cryptographic Ledger &amp; Tenant Governance</h2>
        </div>
        <button
          onClick={async () => {
            const v = await verveApi.verifyLedger(token);
            setActionMsg(`Ledger Verification: ${v.valid ? "VALID" : "TAMPERED"} (${v.checked_blocks} blocks checked)`);
          }}
          className="prism-glow-btn px-5 py-2.5 bg-gradient-to-r from-cyan-400 via-blue-600 to-fuchsia-500 text-white text-xs font-bold"
        >
          Verify Chain Now
        </button>
      </div>

      {/* Horizontal Connected Block Chain */}
      <div className="prism-glass p-5 space-y-3">
        <div className="font-headline font-bold text-base">Recent Hash-Chained Blocks</div>
        {portalData.ledger_blocks?.length === 0 ? (
          <p className="text-xs text-[var(--verve-text-muted)]">No ledger events recorded yet.</p>
        ) : (
          <div className="flex flex-wrap gap-3">
            {portalData.ledger_blocks?.slice(0, 6).map((b: any) => (
              <div key={b.block_index} className="p-3.5 rounded-2xl bg-[#060918] text-white border border-fuchsia-500/40 font-mono text-[11px] min-w-[210px] space-y-1">
                <div className="text-fuchsia-300 font-bold">#{b.block_index} • {b.event_type}</div>
                <div className="text-slate-400 truncate">{String(b.block_hash).slice(0, 20)}...</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tenant Directory */}
      <div className="prism-glass p-6 space-y-3">
        <h3 className="font-headline font-bold text-lg">Registered College Tenants ({portalData.colleges?.length || 0})</h3>
        <div className="grid md:grid-cols-2 gap-3">
          {portalData.colleges?.map((c: any) => (
            <div key={c.id} className="p-4 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] text-xs flex justify-between items-center gap-3">
              <div>
                <div className="font-headline font-bold text-sm">{c.name}</div>
                <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">@{c.domain} • AISHE {c.aishe_code}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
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
