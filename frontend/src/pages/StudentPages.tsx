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
      {/* 4-Tile KPI Mosaic */}
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 p-5 shadow-lg">
          <div className="font-mono text-[10px] font-bold uppercase opacity-80">Readiness Index</div>
          <div className="font-headline font-extrabold text-3xl mt-1">{readinessPct}%</div>
          <div className="text-xs font-semibold mt-1">{verifiedCount}/{skills.length} verified skills</div>
        </div>
        <div className="prism-glass p-5">
          <div className="font-mono text-[10px] font-bold uppercase text-[var(--verve-text-muted)]">Academic Profile</div>
          <div className="font-headline font-bold text-2xl mt-1">CGPA {portalData.student?.cgpa ?? "0.0"}</div>
          <div className="font-mono text-xs text-cyan-600 dark:text-cyan-400 mt-1">Roll #{portalData.student?.roll_number}</div>
        </div>
        <div className="prism-glass p-5">
          <div className="font-mono text-[10px] font-bold uppercase text-[var(--verve-text-muted)]">Campus Drives</div>
          <div className="font-headline font-bold text-2xl mt-1">{drives.length} Active</div>
          <div className="text-xs text-[var(--verve-text-muted)] mt-1">{user.college_name}</div>
        </div>
        <div className="prism-glass p-5 flex flex-col justify-between">
          <div className="font-mono text-[10px] font-bold uppercase text-[var(--verve-text-muted)]">Quick Actions</div>
          <div className="flex flex-wrap gap-1.5 mt-2">
            <button
              onClick={async () => {
                const r = await verveApi.generateResume(token);
                setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
              }}
              className="px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-[11px] font-bold"
            >
              Resume
            </button>
            <button
              onClick={() => onNavigate("/student/mock-drive")}
              className="px-3 py-1.5 rounded-full bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-[11px] font-bold"
            >
              Arena →
            </button>
          </div>
        </div>
      </div>

      {/* Main Split: Skill Pip Matrix + Circular-Ring Drive Cards */}
      <div className="grid xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 prism-glass p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--verve-border)] pb-3">
            <h2 className="font-headline font-bold text-lg">Skill Proficiency Matrix ({skills.length})</h2>
            <div className="flex gap-2">
              <button
                onClick={async () => {
                  const cur = Boolean(portalData.student?.github_consent);
                  await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                  setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                  refreshPortalData();
                }}
                className="sharp-btn px-3 py-1 bg-[var(--verve-surface-elevated)] text-[11px] font-bold"
              >
                {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const data = await verveApi.exportPrivacyData(token);
                  setActionMsg(`DPDP Export ready: ${data.skills.length} skill records.`);
                }}
                className="sharp-btn px-3 py-1 bg-[var(--verve-surface-elevated)] text-[11px] font-bold"
              >
                Export DPDP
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
                className="sharp-btn px-3 py-1 bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-[11px] font-bold"
              >
                Erasure
              </button>
            </div>
          </div>

          {skills.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)] py-3">
              No skills recorded yet. Submit a proof below to send it to your faculty evaluator.
            </p>
          ) : (
            <div className="space-y-3">
              {skills.map((s: any) => {
                const lvl = Math.round(Number(s.level || 1));
                return (
                  <div key={s.id} className="p-4 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1 min-w-[200px]">
                      <div className="flex items-center gap-2">
                        <span className="font-headline font-bold text-sm">{s.skill}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                          {s.evidence_tier}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--verve-text-muted)]">{s.evidence_summary}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex gap-1" title={`Level ${s.level}/5`}>
                        {[1, 2, 3, 4, 5].map((p) => (
                          <span
                            key={p}
                            className={`w-4 h-2 rounded-full ${
                              p <= lvl ? "bg-gradient-to-r from-emerald-400 to-cyan-500" : "bg-[var(--verve-border)]"
                            }`}
                          />
                        ))}
                      </div>
                      <span className="font-mono text-[10px] font-bold px-2.5 py-1 rounded-full bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                        {s.status}
                      </span>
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
            className="pt-4 border-t border-[var(--verve-border)] space-y-2.5"
          >
            <div className="font-mono text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400">
              + Submit Skill Proof
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              <input
                required
                placeholder="Skill (e.g. FastAPI, Docker)"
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
                placeholder="Repository link or proof summary"
                value={newSkill.evidence_summary}
                onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                className="flex-1 px-3.5 py-2.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-xs"
              />
              <button type="submit" className="prism-glow-btn px-5 py-2.5 bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-xs font-bold shrink-0">
                Submit →
              </button>
            </div>
          </form>
        </div>

        {/* Right 5 Cols: Drive Cards with Circular Match Rings */}
        <div className="xl:col-span-5 prism-glass p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
            <h2 className="font-headline font-bold text-lg">Placement Drives ({drives.length})</h2>
            <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400 font-bold">ELIGIBILITY</span>
          </div>

          {drives.length === 0 ? (
            <p className="text-xs text-[var(--verve-text-muted)] py-3">
              No placement drives published by your T&amp;P office yet.
            </p>
          ) : (
            <div className="space-y-3">
              {drives.map((d: any) => (
                <div key={d.id} className="p-4 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="font-headline font-bold text-sm">{d.company_name}</div>
                      <div className="text-[var(--verve-text-muted)]">{d.role_title} • {d.slot_date}</div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">{d.match.verified_match_pct}%</div>
                      <div className="text-[10px] text-[var(--verve-text-muted)]">Proof {d.match.evidence_completeness_pct}%</div>
                    </div>
                  </div>

                  {!d.eligibility.eligible ? (
                    <div className="space-y-2 pt-2 border-t border-[var(--verve-border)]">
                      <div className="text-[var(--status-disputed-text)] font-semibold">{d.eligibility.fail_reasons[0]?.message}</div>
                      <div className="flex gap-2">
                        <input
                          placeholder="Appeal reason..."
                          value={appealReason}
                          onChange={(e) => setAppealReason(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-xs"
                        />
                        <button
                          onClick={async () => {
                            const res = await verveApi.submitAppeal(token, d.id, appealReason);
                            setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                          }}
                          className="prism-glow-btn px-3 py-1.5 bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white text-xs font-bold shrink-0"
                        >
                          Appeal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 rounded-xl bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] border border-[var(--status-verified-border)] font-semibold">
                      ✓ Eligible for drive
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
    <div className="space-y-5">
      <div className="rounded-3xl bg-[#060918] text-white p-5 border border-cyan-500/35 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs font-bold">
          <span className="px-3 py-1.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">✓ 01 Aptitude</span>
          <span className="text-slate-500">→</span>
          <span className="px-3.5 py-1.5 rounded-full bg-gradient-to-r from-cyan-400 to-violet-600 text-white shadow">● 02 Live IDE Sandbox</span>
          <span className="text-slate-500">→</span>
          <span className="px-3 py-1.5 rounded-full bg-white/5 text-slate-400 border border-white/10">03 Role Interview</span>
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs px-3 py-1.5 rounded-full bg-white/5 border border-white/15 cursor-pointer">
            <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
            Text-Only Interview Mode
          </label>
          <button type="button" onClick={() => onNavigate("/student/dashboard")} className="sharp-btn px-3.5 py-1.5 bg-white/10 border-white/20 text-xs font-bold">
            ← Hub
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-4 prism-glass p-6 space-y-4">
          <span className="px-2.5 py-0.5 rounded-full font-mono text-[10px] font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/35">
            1.0x DETERMINISTIC SANDBOX
          </span>
          <h2 className="font-headline font-bold text-xl">Round 2 Challenge</h2>
          <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">
            Implement deterministic solution code below. Submission scores AST depth and test case compliance directly without LLM guessing.
          </p>
          <div className="p-3.5 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] font-mono text-[11px] space-y-1">
            <div className="font-bold text-cyan-600 dark:text-cyan-400">Constraints</div>
            <div>Time: 2.0s • Memory: 256 MB</div>
            <div>Sample: tokens=5 → [ALLOW, ALLOW, THROTTLE]</div>
          </div>
        </div>

        <div className="lg:col-span-8 rounded-3xl bg-[#040714] text-slate-100 border border-cyan-500/35 shadow-2xl overflow-hidden flex flex-col">
          <div className="px-5 py-3 bg-[#0A0F22] border-b border-white/10 flex items-center justify-between font-mono text-xs">
            <span className="text-cyan-300 font-bold">solution.py</span>
            <span className="text-emerald-300">● Sandbox Ready</span>
          </div>
          <div className="p-4 flex gap-3 flex-1">
            <div className="select-none font-mono text-[11px] text-slate-500 text-right leading-relaxed pt-3 pl-1">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <div key={n}>{String(n).padStart(2, "0")}</div>
              ))}
            </div>
            <textarea
              rows={11}
              value={mockCode}
              onChange={(e) => setMockCode(e.target.value)}
              placeholder="# Write your solution code here..."
              className="flex-1 p-3 rounded-2xl border border-white/10 bg-[#060918] text-cyan-100 font-mono text-xs leading-relaxed focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div className="px-5 py-3.5 bg-[#0A0F22] border-t border-white/10 flex items-center justify-between">
            <span className="font-mono text-[11px] text-slate-400">{textOnlyMock ? "Text-Only Interview: ON" : "Standard Mode"}</span>
            <button
              onClick={async () => {
                const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
              }}
              className="prism-glow-btn px-6 py-2.5 bg-gradient-to-r from-cyan-400 via-blue-600 to-violet-600 text-white text-xs font-bold"
            >
              Submit to Sandbox →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
