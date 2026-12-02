import React from "react";
import { PortalRoute, RegisterType } from "../types";

const TRACKS: Array<{
  id: RegisterType;
  label: string;
  roleTitle: string;
  grad: string;
}> = [
  { id: "student", label: "Student", roleTitle: "STUDENT PASSPORT", grad: "from-emerald-400 via-teal-500 to-cyan-500" },
  { id: "college", label: "College / T&P", roleTitle: "INSTITUTION TENANT", grad: "from-cyan-400 via-sky-500 to-blue-600" },
  { id: "staff", label: "Faculty / Staff", roleTitle: "EVALUATOR / STAFF", grad: "from-blue-600 via-indigo-600 to-violet-600" },
  { id: "recruiter", label: "Recruiter", roleTitle: "CORPORATE PARTNER", grad: "from-violet-600 via-purple-600 to-fuchsia-500" }
];

interface RegisterPageProps {
  registerType: RegisterType;
  setRegisterType: (val: RegisterType) => void;
  colleges: Array<{ id: string; name: string; domain: string; status: string }>;
  regStatus: { ok: boolean; text: string } | null;
  setRegStatus: (val: { ok: boolean; text: string } | null) => void;
  stuForm: any;
  setStuForm: (val: any) => void;
  colForm: any;
  setColForm: (val: any) => void;
  staffForm: any;
  setStaffForm: (val: any) => void;
  recForm: any;
  setRecForm: (val: any) => void;
  onSubmit: (e: React.FormEvent) => void;
  onNavigate: (route: PortalRoute) => void;
}

export const RegisterPage: React.FC<RegisterPageProps> = ({
  registerType,
  setRegisterType,
  colleges,
  regStatus,
  setRegStatus,
  stuForm,
  setStuForm,
  colForm,
  setColForm,
  staffForm,
  setStaffForm,
  recForm,
  setRecForm,
  onSubmit,
  onNavigate
}) => {
  const activeTrack = TRACKS.find((t) => t.id === registerType) || TRACKS[0];

  const previewName =
    registerType === "student"
      ? stuForm.full_name || "Aarav / Your Name"
      : registerType === "college"
      ? colForm.name || "Your Institute Name"
      : registerType === "staff"
      ? staffForm.full_name || "Faculty / Staff Name"
      : recForm.company_name || "Company Name";

  const previewSub =
    registerType === "student"
      ? `${stuForm.branch || "CSE"} • Roll ${stuForm.roll_number || "22CS099"} • CGPA ${stuForm.cgpa || "0.0"}`
      : registerType === "college"
      ? `AISHE ${colForm.aishe_code || "C-00000"} • @${colForm.domain || "domain.ac.in"}`
      : registerType === "staff"
      ? `${staffForm.role} • ${staffForm.department}`
      : `${recForm.full_name || "Hiring Lead"} • ${recForm.email || "talent@company"}`;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 w-full">
      <div className="grid lg:grid-cols-12 gap-7 items-start">
        {/* LEFT STICKY LIVE DIGITAL PASSPORT PREVIEW */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-5">
          <div className="rounded-3xl bg-[#060918] text-white p-7 border border-cyan-500/35 shadow-2xl space-y-6 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-30 blur-3xl"
              style={{ background: "radial-gradient(circle, #00E5FF, transparent 70%)" }}
            />

            <div className="relative flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-white p-1">
                  <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
                </div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-cyan-300">
                  Live Passport Preview
                </span>
              </div>
              <span className={`prism-skew-badge px-2.5 py-0.5 bg-gradient-to-r ${activeTrack.grad} text-white font-mono text-[10px] font-bold`}>
                <span>{activeTrack.roleTitle}</span>
              </span>
            </div>

            <div className="relative p-5 rounded-2xl bg-white/5 border border-white/15 space-y-3">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${activeTrack.grad} flex items-center justify-center font-headline font-bold text-lg text-white shadow-lg`}>
                  {String(previewName).slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="font-headline font-bold text-lg truncate">{previewName}</div>
                  <div className="font-mono text-[11px] text-slate-300 truncate">{previewSub}</div>
                </div>
              </div>
              <div className="pt-3 border-t border-white/10 flex items-center justify-between font-mono text-[10px] text-slate-400">
                <span>TENANT SILO: ISOLATED</span>
                <span className="text-emerald-300 font-bold">DPDP 2023 READY</span>
              </div>
            </div>

            <div className="relative space-y-2 text-xs text-slate-300">
              <div className="font-bold text-white">What Happens After Sign-Up:</div>
              <div>● Official domains or invite codes activate instantly.</div>
              <div>● All records stay isolated inside your chosen college.</div>
              <div>● Already have an account?{" "}
                <button type="button" onClick={() => onNavigate("/login")} className="text-cyan-300 underline font-bold">
                  Sign In →
                </button>
              </div>
            </div>
          </div>
        </aside>

        {/* RIGHT SEGMENTED WIZARD FORM */}
        <form onSubmit={onSubmit} className="lg:col-span-7 prism-glass p-6 sm:p-8 space-y-5">
          {/* Segmented Track Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-1.5 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)]">
            {TRACKS.map((t) => {
              const active = registerType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setRegisterType(t.id);
                    setRegStatus(null);
                  }}
                  className={`py-2 px-3 rounded-xl text-xs font-headline font-bold transition-all ${
                    active ? `bg-gradient-to-r ${t.grad} text-white shadow-md` : "text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>

          {registerType === "student" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--verve-border)] pb-3">
                <h2 className="font-headline font-bold text-xl">Student Onboarding</h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStuForm({ ...stuForm, onboarding_mode: "DOMAIN" })}
                    className={`px-3 py-1 rounded-full text-xs font-bold border border-[var(--verve-border)] ${
                      stuForm.onboarding_mode === "DOMAIN" ? "bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 border-transparent" : ""
                    }`}
                  >
                    College Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setStuForm({ ...stuForm, onboarding_mode: "INVITE" })}
                    className={`px-3 py-1 rounded-full text-xs font-bold border border-[var(--verve-border)] ${
                      stuForm.onboarding_mode === "INVITE" ? "bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 border-transparent" : ""
                    }`}
                  >
                    Invite Code
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Full Name</label>
                  <input required value={stuForm.full_name} onChange={(e) => setStuForm({ ...stuForm, full_name: e.target.value })} placeholder="Diya Nair" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Select College</label>
                  <select value={stuForm.college_id} onChange={(e) => setStuForm({ ...stuForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} (@{c.domain})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">College Email</label>
                  <input required type="email" value={stuForm.email} onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })} placeholder="student@nitdemo.ac.in" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Roll / Registration No.</label>
                  <input required value={stuForm.roll_number} onChange={(e) => setStuForm({ ...stuForm, roll_number: e.target.value })} placeholder="22CS099" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Branch</label>
                  <input required value={stuForm.branch} onChange={(e) => setStuForm({ ...stuForm, branch: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Current CGPA</label>
                  <input required type="number" step="0.01" min="0" max="10" value={stuForm.cgpa} onChange={(e) => setStuForm({ ...stuForm, cgpa: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
              </div>

              {stuForm.onboarding_mode === "INVITE" && (
                <div>
                  <label className="block text-xs font-bold mb-1">T&amp;P Invite Code</label>
                  <input required value={stuForm.invite_code} onChange={(e) => setStuForm({ ...stuForm, invite_code: e.target.value })} placeholder="NIT-2026-CSE" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                <input required minLength={8} type="password" value={stuForm.password} onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 text-xs p-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                  <input type="checkbox" checked={stuForm.dpdp_consent} onChange={(e) => setStuForm({ ...stuForm, dpdp_consent: e.target.checked })} className="mt-0.5" />
                  <span>I agree to read-only skill checks and know I can revoke GitHub/LeetCode access anytime (DPDP Act 2023).</span>
                </label>
                <label className="flex items-start gap-2.5 text-xs p-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                  <input type="checkbox" checked={stuForm.is_minor} onChange={(e) => setStuForm({ ...stuForm, is_minor: e.target.checked })} className="mt-0.5" />
                  <span>Student is under 18 years old (enforces verifiable parental consent &amp; zero behavioral profiling).</span>
                </label>
                {stuForm.is_minor && (
                  <label className="flex items-start gap-2.5 text-xs p-3 rounded-xl border border-amber-400 bg-amber-50 text-amber-950 cursor-pointer">
                    <input type="checkbox" checked={stuForm.parental_consent} onChange={(e) => setStuForm({ ...stuForm, parental_consent: e.target.checked })} className="mt-0.5" />
                    <span><b>Verifiable Parental Consent:</b> Parent/guardian explicitly consents under DPDP Rules 2025.</span>
                  </label>
                )}
              </div>
            </>
          )}

          {registerType === "college" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">Institution Tenant Setup</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">College / University Name</label>
                  <input required value={colForm.name} onChange={(e) => setColForm({ ...colForm, name: e.target.value })} placeholder="ABC Institute of Technology" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">AISHE Code</label>
                  <input required value={colForm.aishe_code} onChange={(e) => setColForm({ ...colForm, aishe_code: e.target.value })} placeholder="C-44102" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Approved Email Domain</label>
                  <input required value={colForm.domain} onChange={(e) => setColForm({ ...colForm, domain: e.target.value })} placeholder="abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Official Placement Email</label>
                  <input required type="email" value={colForm.official_email} onChange={(e) => setColForm({ ...colForm, official_email: e.target.value })} placeholder="tnp@abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">T&amp;P Head Name</label>
                  <input required value={colForm.tp_name} onChange={(e) => setColForm({ ...colForm, tp_name: e.target.value })} placeholder="Dr. Kavita Rao" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Admin Login Email</label>
                  <input required type="email" value={colForm.tp_email} onChange={(e) => setColForm({ ...colForm, tp_email: e.target.value })} placeholder="kavita@abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Admin Password (8+ characters, MFA enabled)</label>
                <input required minLength={8} type="password" value={colForm.password} onChange={(e) => setColForm({ ...colForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          {registerType === "staff" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">Faculty Evaluator &amp; Staff Onboarding</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Full Name</label>
                  <input required value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} placeholder="Prof. Arjun Kulkarni" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Staff Role</label>
                  <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    <option value="EVALUATOR">Faculty / Skill Evaluator</option>
                    <option value="TP_OFFICER">T&amp;P Officer (MFA)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Select College</label>
                  <select value={staffForm.college_id} onChange={(e) => setStaffForm({ ...staffForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Official Email</label>
                  <input required type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="faculty@nitdemo.ac.in" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Department</label>
                  <input required value={staffForm.department} onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Staff Invite Key</label>
                  <input required value={staffForm.invite_code} onChange={(e) => setStaffForm({ ...staffForm, invite_code: e.target.value })} placeholder="STAFF-2026" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                <input required minLength={8} type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          {registerType === "recruiter" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">Corporate Recruiter Onboarding</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Company Name</label>
                  <input required value={recForm.company_name} onChange={(e) => setRecForm({ ...recForm, company_name: e.target.value })} placeholder="CloudScale Systems" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Your Name</label>
                  <input required value={recForm.full_name} onChange={(e) => setRecForm({ ...recForm, full_name: e.target.value })} placeholder="Riya Deshmukh" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Work Email</label>
                  <input required type="email" value={recForm.email} onChange={(e) => setRecForm({ ...recForm, email: e.target.value })} placeholder="talent@cloudscale.example" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Target Campus</label>
                  <select value={recForm.college_id} onChange={(e) => setRecForm({ ...recForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Company Website</label>
                <input value={recForm.website} onChange={(e) => setRecForm({ ...recForm, website: e.target.value })} placeholder="https://cloudscale.example" className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                <input required minLength={8} type="password" value={recForm.password} onChange={(e) => setRecForm({ ...recForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          <button type="submit" className={`w-full prism-glow-btn py-3.5 bg-gradient-to-r ${activeTrack.grad} text-white text-sm font-bold`}>
            Activate {activeTrack.label} Account →
          </button>

          {regStatus && (
            <div
              className={`p-3.5 rounded-2xl border text-xs font-semibold ${
                regStatus.ok
                  ? "border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)]"
                  : "border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
              }`}
            >
              {regStatus.text}{" "}
              {regStatus.ok && (
                <button type="button" onClick={() => onNavigate("/login")} className="underline ml-2 font-bold">
                  Sign in now →
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </div>
  );
};
