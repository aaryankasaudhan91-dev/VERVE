import React from "react";
import { AuthUser, verveApi } from "../api/client";
import { PortalRoute } from "../types";

interface StudentDashboardProps {
  token: string;
  user: AuthUser;
  portalData: any;
  newSkill: { skill: string; level: number; evidence_tier: string; evidence_summary: string };
  setNewSkill: (val: any) => void;
  appealReason: string;
  setAppealReason: (val: string) => void;
  setActionMsg: (msg: string) => void;
  refreshPortalData: () => Promise<void>;
  onLogout: () => void;
  onNavigate: (route: PortalRoute) => void;
}

const TIER_BADGES: Record<string, string> = {
  LIVE_CODING: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40",
  MENTOR_ATTESTED: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40",
  MCQ_ASSESSED: "bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/40",
  DECLARED: "bg-slate-500/15 text-slate-600 dark:text-slate-300 border-slate-400/40"
};

export const StudentDashboardPage: React.FC<StudentDashboardProps> = ({
  token,
  user,
  portalData,
  newSkill,
  setNewSkill,
  appealReason,
  setAppealReason,
  setActionMsg,
  refreshPortalData,
  onLogout,
  onNavigate
}) => {
  const skills = portalData.skills || [];
  const drives = portalData.drives || [];
  const verifiedCount = skills.filter((s: any) => s.status === "VERIFIED").length;
  const readinessPct = skills.length ? Math.min(98, Math.round((verifiedCount / skills.length) * 70 + 28)) : 35;

  return (
    <div className="space-y-6">
      {/* Row 1: Bento Readiness Hero Stage */}
      <div className="prism-neon-card p-6 sm:p-8">
        <div className="grid lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                STUDENT READINESS STUDIO
              </span>
              <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                Roll #{portalData.student?.roll_number} • CGPA {portalData.student?.cgpa} • {user.college_name}
              </span>
            </div>
            <h1 className="font-headline font-bold text-2xl sm:text-3xl">
              Welcome back, <span className="prism-gradient-text">{user.full_name}</span>
            </h1>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                onClick={async () => {
                  const r = await verveApi.generateResume(token);
                  setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                }}
                className="prism-glow-btn px-4 py-2.5 bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-xs font-bold"
              >
                1-Click Verified Resume
              </button>
              <button
                onClick={() => onNavigate("/student/mock-drive")}
                className="prism-glow-btn px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold"
              >
                Open 3-Round Coding Arena →
              </button>
              <button
                onClick={async () => {
                  const cur = Boolean(portalData.student?.github_consent);
                  await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                  setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                  refreshPortalData();
                }}
                className="sharp-btn px-3.5 py-2.5 bg-[var(--verve-surface-elevated)] text-xs font-bold"
              >
                {portalData.student?.github_consent ? "GitHub Sync: ON (Revoke)" : "Enable GitHub Sync"}
              </button>
            </div>
          </div>

          {/* Radial SVG Gauge + DPDP Quick Controls */}
          <div className="lg:col-span-5 p-4 rounded-2xl bg-[#060918] text-white border border-cyan-500/35 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                <svg className="w-16 h-16 -rotate-90" viewBox="0 0 36 36">
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="3.4"
                  />
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="url(#stuRing)"
                    strokeDasharray={`${readinessPct}, 100`}
                    strokeLinecap="round"
                    strokeWidth="3.4"
                  />
                  <defs>
                    <linearGradient id="stuRing" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#34D399" />
                      <stop offset="100%" stopColor="#00E5FF" />
                    </linearGradient>
                  </defs>
                </svg>
                <span className="absolute font-mono text-xs font-bold text-white">{readinessPct}%</span>
              </div>
              <div className="text-xs space-y-0.5">
                <div className="font-headline font-bold">Placement Readiness</div>
                <div className="text-cyan-300 font-mono">{verifiedCount}/{skills.length} verified proofs</div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                onClick={async () => {
                  const data = await verveApi.exportPrivacyData(token);
                  setActionMsg(`DPDP Export ready: ${data.skills.length} skill records, ${data.consent_records.length} consent events.`);
                }}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-bold"
              >
                Export DPDP JSON
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm("This will permanently anonymize your profile, erase skill proofs, and revoke this account. Continue?")) {
                    return;
                  }
                  await verveApi.requestErasure(token);
                  onLogout();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold"
              >
                Request Erasure
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2: Asymmetric 7 / 5 Bento Grid */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Skill Constellation Cards */}
        <div className="lg:col-span-7 prism-glass p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
            <div>
              <h2 className="font-headline font-bold text-lg">Verified Skill Graph ({skills.length})</h2>
              <p className="text-xs text-[var(--verve-text-muted)]">Weights: Live 1.0x • Mentor 0.9x • MCQ 0.75x • Declared 0.0x</p>
            </div>
            <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">EVIDENCE GRAPH</span>
          </div>

          {skills.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)] py-3">
              No skills or proofs recorded yet. Submit a skill below to route it to your faculty evaluator.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3.5">
              {skills.map((s: any) => {
                const lvlPct = Math.min(100, Math.round((Number(s.level || 1) / 5) * 100));
                return (
                  <div key={s.id} className="p-4 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-headline font-bold text-sm">{s.skill}</span>
                      <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded-md bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                        Lv {s.level}/5
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--verve-surface)] overflow-hidden">
                      <div className="h-full bg-gradient-to-r from-emerald-400 to-cyan-500" style={{ width: `${lvlPct}%` }} />
                    </div>
                    <p className="text-xs text-[var(--verve-text-muted)] line-clamp-2">{s.evidence_summary}</p>
                    <div className="flex items-center justify-between pt-1">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${TIER_BADGES[s.evidence_tier] || TIER_BADGES.DECLARED}`}>
                        {s.evidence_tier || "EVIDENCE"}
                      </span>
                      <span className="font-mono text-[10px] font-bold">{s.status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
              setActionMsg(`Submitted ${newSkill.skill} for verification.`);
              setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
              refreshPortalData();
            }}
            className="pt-4 border-t border-[var(--verve-border)] space-y-3"
          >
            <div className="text-xs font-bold uppercase tracking-wider font-mono text-emerald-600 dark:text-emerald-400">
              + Submit New Skill Proof
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Skill (e.g. FastAPI, Docker, Python)"
                value={newSkill.skill}
                onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                className="px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-xs"
              />
              <select
                value={newSkill.evidence_tier}
                onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                className="px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-xs"
              >
                <option value="LIVE_CODING">Live Coding (1.0x)</option>
                <option value="MENTOR_ATTESTED">Mentor Attested (0.9x)</option>
                <option value="MCQ_ASSESSED">MCQ Assessed (0.75x)</option>
                <option value="DECLARED">Declared Only (0.0x)</option>
              </select>
            </div>
            <div className="flex flex-wrap sm:flex-nowrap gap-2.5">
              <input
                required
                placeholder="Evidence summary or GitHub repository URL"
                value={newSkill.evidence_summary}
                onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                className="flex-1 px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-xs"
              />
              <button type="submit" className="prism-glow-btn px-5 py-2.5 bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-xs font-bold shrink-0">
                Submit Proof
              </button>
            </div>
          </form>
        </div>

        {/* Right 5 Cols: Placement Drives */}
        <div className="lg:col-span-5 prism-glass p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
            <h2 className="font-headline font-bold text-lg">Campus Placement Drives ({drives.length})</h2>
            <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400">2-PART MATCH</span>
          </div>

          {drives.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)] py-3">
              No placement drives have been published by your T&amp;P office yet.
            </p>
          ) : (
            <div className="space-y-3">
              {drives.map((d: any) => (
                <div key={d.id} className="p-4 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-3">
                  <div className="flex justify-between items-start gap-2">
                    <div>
                      <div className="font-headline font-bold text-sm">{d.company_name}</div>
                      <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                    </div>
                    <span className="font-mono font-bold px-2.5 py-0.5 rounded-lg bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                      {d.slot_date}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div>
                      <div className="flex justify-between font-mono text-[11px] mb-1">
                        <span>Verified Match</span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">{d.match.verified_match_pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--verve-surface)] overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-emerald-400 to-cyan-500" style={{ width: `${d.match.verified_match_pct}%` }} />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between font-mono text-[11px] mb-1">
                        <span>Proof Checked</span>
                        <span className="font-bold text-blue-600 dark:text-blue-400">{d.match.evidence_completeness_pct}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--verve-surface)] overflow-hidden">
                        <div className="h-full bg-gradient-to-r from-cyan-500 to-violet-600" style={{ width: `${d.match.evidence_completeness_pct}%` }} />
                      </div>
                    </div>
                  </div>

                  {!d.eligibility.eligible ? (
                    <div className="space-y-2 pt-2 border-t border-[var(--verve-border)]">
                      <div className="text-[var(--status-disputed-text)] font-semibold">
                        {d.eligibility.fail_reasons[0]?.message}
                      </div>
                      <div className="flex gap-2">
                        <input
                          placeholder="Reason for T&P eligibility review..."
                          value={appealReason}
                          onChange={(e) => setAppealReason(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-lg bg-[var(--verve-surface)] text-xs"
                        />
                        <button
                          onClick={async () => {
                            const res = await verveApi.submitAppeal(token, d.id, appealReason);
                            setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                          }}
                          className="prism-glow-btn px-3 py-1.5 bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white text-xs font-bold shrink-0"
                        >
                          Request Review
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 rounded-lg bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] border border-[var(--status-verified-border)] font-semibold">
                      ✓ Eligible — All institutional drive rules satisfied
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface MockDriveProps {
  token: string;
  mockCode: string;
  setMockCode: (val: string) => void;
  textOnlyMock: boolean;
  setTextOnlyMock: (val: boolean) => void;
  setActionMsg: (msg: string) => void;
  onNavigate: (route: PortalRoute) => void;
}

export const MockDrivePage: React.FC<MockDriveProps> = ({
  token,
  mockCode,
  setMockCode,
  textOnlyMock,
  setTextOnlyMock,
  setActionMsg,
  onNavigate
}) => {
  return (
    <div className="space-y-6">
      <div className="prism-glass p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <span>✓</span> 01 Aptitude
          </div>
          <span className="text-[var(--verve-text-muted)] font-mono">→</span>
          <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 via-blue-600 to-violet-600 text-white text-xs font-bold shadow-lg">
            <span>●</span> 02 Live Coding Sandbox
          </div>
          <span className="text-[var(--verve-text-muted)] font-mono">→</span>
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] text-xs font-semibold text-[var(--verve-text-muted)]">
            03 Role Interview
          </div>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
            <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
            Text-Only Interview Mode
          </label>
          <button
            type="button"
            onClick={() => onNavigate("/student/dashboard")}
            className="sharp-btn px-3.5 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
          >
            ← Back to Hub
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-4 prism-glass p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/35">
                1.0x LIVE SANDBOX
              </span>
              <span className="font-mono text-[11px] text-[var(--verve-text-muted)]">2.0s • 256 MB</span>
            </div>
            <h2 className="font-headline font-bold text-xl">Round 2 Coding Challenge</h2>
            <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">
              Submit deterministic solution code for automated AST and sandbox scoring. Attempts update your practice benchmark directly.
            </p>
            <div className="p-4 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] font-mono text-[11px] space-y-1.5">
              <div className="font-bold text-cyan-600 dark:text-cyan-400">Sample Input / Output</div>
              <div>Input: tokens=5, rate=2/sec</div>
              <div>Output: [ALLOW, ALLOW, THROTTLE]</div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-violet-500/10 border border-violet-500/30 text-xs space-y-1">
            <div className="font-bold text-violet-700 dark:text-violet-300">Accessibility Mode</div>
            <p className="text-[var(--verve-text-muted)]">
              Enable Text-Only Interview Mode to replace audio prompts in Round 3 with written prompts.
            </p>
          </div>
        </div>

        <div className="lg:col-span-8 rounded-2xl bg-[#060918] text-slate-100 border border-cyan-500/35 shadow-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 bg-[#0C1229] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400" />
              <span className="ml-2 text-cyan-300 font-bold">solution.py</span>
            </div>
            <span className="font-mono text-[11px] text-emerald-300">● Enclave Determinism Active</span>
          </div>

          <div className="p-5 flex-1">
            <textarea
              rows={12}
              value={mockCode}
              onChange={(e) => setMockCode(e.target.value)}
              placeholder="# Write your solution code here..."
              className="w-full h-full min-h-[260px] p-4 rounded-xl border border-white/10 bg-[#040712] text-cyan-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div className="px-5 py-4 bg-[#0C1229] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] text-slate-400">
              Mode: {textOnlyMock ? "Text-Only Interview Enabled" : "Standard Interactive Mode"}
            </span>
            <button
              onClick={async () => {
                const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
              }}
              className="prism-glow-btn px-6 py-2.5 bg-gradient-to-r from-cyan-400 via-blue-600 to-violet-600 text-white text-xs font-bold"
            >
              Submit Solution to Sandbox →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
