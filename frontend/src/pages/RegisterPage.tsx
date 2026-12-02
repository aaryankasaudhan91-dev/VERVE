import React from "react";
import { PortalRoute, RegisterType } from "../types";

const TRACKS: Array<{
  id: RegisterType;
  num: string;
  title: string;
  subtitle: string;
  tag: string;
  grad: string;
  ring: string;
  badge: string;
}> = [
  {
    id: "student",
    num: "01",
    title: "Student",
    subtitle: "Join via college domain or invite key",
    tag: "Mint · Roster Check",
    grad: "from-emerald-500 to-teal-500",
    ring: "border-emerald-500",
    badge: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/40"
  },
  {
    id: "college",
    num: "02",
    title: "College / T&P",
    subtitle: "Onboard your university or institute",
    tag: "Cyan · AISHE Check",
    grad: "from-cyan-500 to-sky-600",
    ring: "border-cyan-500",
    badge: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/40"
  },
  {
    id: "staff",
    num: "03",
    title: "Faculty / Staff",
    subtitle: "Join as T&P staff or rubric evaluator",
    tag: "Cobalt · Invite Key",
    grad: "from-blue-600 to-indigo-600",
    ring: "border-blue-600",
    badge: "bg-blue-600/15 text-blue-700 dark:text-blue-300 border-blue-500/40"
  },
  {
    id: "recruiter",
    num: "04",
    title: "Recruiter",
    subtitle: "Sign up your company for hiring",
    tag: "Violet · Company Access",
    grad: "from-violet-600 to-fuchsia-500",
    ring: "border-violet-600",
    badge: "bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/40"
  }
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

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-8 w-full">
      {/* Top Blueprint Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--verve-border)] pb-5">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[var(--verve-surface)] border border-[var(--verve-border)]">
            <span className="w-2 h-2 rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-fuchsia-500" />
            4-TRACK SPECTRUM ONBOARDING
          </div>
          <h1 className="font-headline font-bold text-3xl tracking-tight">Create Your VERVE Account</h1>
          <p className="text-sm text-[var(--verve-text-muted)]">
            Select one of the four onboarding tracks aligned to your role in campus verification.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate("/login")}
          className="sharp-btn px-4 py-2 text-xs font-bold bg-[var(--verve-surface)]"
        >
          Already registered? Sign In →
        </button>
      </div>

      {/* Horizontal 4-Corner Track Cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
              className={`p-4 rounded-xl text-left border transition-all relative overflow-hidden ${
                active
                  ? `bg-gradient-to-br ${t.grad} text-white border-transparent shadow-lg -translate-y-0.5`
                  : `bg-[var(--verve-surface)] border-[var(--verve-border)] hover:border-cyan-400/50 hover:-translate-y-0.5`
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <span className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${active ? "bg-black/25 text-white" : t.badge} border`}>
                  {t.num}
                </span>
                <span className={`font-mono text-[10px] uppercase font-bold ${active ? "text-white/90" : "text-[var(--verve-text-muted)]"}`}>
                  {t.tag}
                </span>
              </div>
              <div className="font-headline font-bold text-base">{t.title}</div>
              <div className={`text-xs mt-1 ${active ? "text-white/90" : "text-[var(--verve-text-muted)]"}`}>{t.subtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Reversed Layout: Left Vertical Onboarding Stepper + Right Multi-Section Form */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Vertical Onboarding Timeline */}
        <aside className="lg:col-span-4 sharp-card p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
            <span className="font-mono text-xs font-bold uppercase tracking-wider">Verification Pipeline</span>
            <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${activeTrack.badge}`}>
              {activeTrack.title}
            </span>
          </div>

          <ol className="relative border-l-2 border-cyan-500/40 ml-2.5 space-y-5 pl-5">
            <li>
              <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-emerald-500 border-2 border-[var(--verve-surface)]" />
              <div className="text-xs font-bold">1. Instant Domain or Invite Check</div>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Approved domains (such as <span className="font-mono">@nitdemo.ac.in</span>) or valid T&amp;P invite codes activate immediately.
              </p>
            </li>
            <li>
              <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-cyan-500 border-2 border-[var(--verve-surface)]" />
              <div className="text-xs font-bold">2. Hermetic College Silo</div>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Every student portfolio and placement drive stays strictly scoped to its institution tenant.
              </p>
            </li>
            <li>
              <span className="absolute -left-[9px] w-4 h-4 rounded-full bg-fuchsia-500 border-2 border-[var(--verve-surface)]" />
              <div className="text-xs font-bold">3. Plain-English Explainability</div>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Every eligibility rule and skill score prints human-readable reasons with T&amp;P appeal support.
              </p>
            </li>
          </ol>
        </aside>

        {/* Right: Structured Registration Form */}
        <form onSubmit={onSubmit} className={`lg:col-span-8 sharp-card border-t-4 ${activeTrack.ring} p-6 sm:p-8 space-y-5`}>
          {registerType === "student" && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--verve-border)] pb-3">
                <h2 className="font-headline font-bold text-xl">Student Registration</h2>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setStuForm({ ...stuForm, onboarding_mode: "DOMAIN" })}
                    className={`px-3 py-1 rounded-md text-xs font-bold border border-[var(--verve-border)] ${
                      stuForm.onboarding_mode === "DOMAIN" ? "bg-emerald-600 text-white border-emerald-600" : ""
                    }`}
                  >
                    College Email
                  </button>
                  <button
                    type="button"
                    onClick={() => setStuForm({ ...stuForm, onboarding_mode: "INVITE" })}
                    className={`px-3 py-1 rounded-md text-xs font-bold border border-[var(--verve-border)] ${
                      stuForm.onboarding_mode === "INVITE" ? "bg-emerald-600 text-white border-emerald-600" : ""
                    }`}
                  >
                    T&amp;P Invite Code
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Full Name</label>
                  <input required value={stuForm.full_name} onChange={(e) => setStuForm({ ...stuForm, full_name: e.target.value })} placeholder="Diya Nair" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Select College</label>
                  <select value={stuForm.college_id} onChange={(e) => setStuForm({ ...stuForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} (@{c.domain})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">College Email</label>
                  <input required type="email" value={stuForm.email} onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })} placeholder="student@nitdemo.ac.in" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Roll / Registration No.</label>
                  <input required value={stuForm.roll_number} onChange={(e) => setStuForm({ ...stuForm, roll_number: e.target.value })} placeholder="22CS099" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Branch</label>
                  <input required value={stuForm.branch} onChange={(e) => setStuForm({ ...stuForm, branch: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Current CGPA</label>
                  <input required type="number" step="0.01" min="0" max="10" value={stuForm.cgpa} onChange={(e) => setStuForm({ ...stuForm, cgpa: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
              </div>

              {stuForm.onboarding_mode === "INVITE" && (
                <div>
                  <label className="block text-xs font-bold mb-1">T&amp;P Invite Code</label>
                  <input required value={stuForm.invite_code} onChange={(e) => setStuForm({ ...stuForm, invite_code: e.target.value })} placeholder="NIT-2026-CSE" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold mb-1">Create Password (8+ characters)</label>
                <input required minLength={8} type="password" value={stuForm.password} onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 text-xs p-3 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                  <input type="checkbox" checked={stuForm.dpdp_consent} onChange={(e) => setStuForm({ ...stuForm, dpdp_consent: e.target.checked })} className="mt-0.5" />
                  <span>I agree to read-only skill checks and know I can turn off GitHub/LeetCode access anytime (DPDP Act 2023).</span>
                </label>
                <label className="flex items-start gap-2.5 text-xs p-3 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                  <input type="checkbox" checked={stuForm.is_minor} onChange={(e) => setStuForm({ ...stuForm, is_minor: e.target.checked })} className="mt-0.5" />
                  <span>Student is under 18 years old (enforces verifiable parental consent &amp; zero behavioral profiling).</span>
                </label>
                {stuForm.is_minor && (
                  <label className="flex items-start gap-2.5 text-xs p-3 rounded-lg border border-amber-400 bg-amber-50 text-amber-950 cursor-pointer">
                    <input type="checkbox" checked={stuForm.parental_consent} onChange={(e) => setStuForm({ ...stuForm, parental_consent: e.target.checked })} className="mt-0.5" />
                    <span><b>Verifiable Parental Consent:</b> Parent/guardian explicitly consents to institutional verification under DPDP Rules 2025.</span>
                  </label>
                )}
              </div>
            </>
          )}

          {registerType === "college" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">College / Institution Onboarding</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">College / University Name</label>
                  <input required value={colForm.name} onChange={(e) => setColForm({ ...colForm, name: e.target.value })} placeholder="ABC Institute of Technology" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">AISHE Code</label>
                  <input required value={colForm.aishe_code} onChange={(e) => setColForm({ ...colForm, aishe_code: e.target.value })} placeholder="C-44102" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Approved Email Domain</label>
                  <input required value={colForm.domain} onChange={(e) => setColForm({ ...colForm, domain: e.target.value })} placeholder="abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Official Placement Email</label>
                  <input required type="email" value={colForm.official_email} onChange={(e) => setColForm({ ...colForm, official_email: e.target.value })} placeholder="tnp@abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">College Admin / T&amp;P Head Name</label>
                  <input required value={colForm.tp_name} onChange={(e) => setColForm({ ...colForm, tp_name: e.target.value })} placeholder="Dr. Kavita Rao" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Admin Login Email</label>
                  <input required type="email" value={colForm.tp_email} onChange={(e) => setColForm({ ...colForm, tp_email: e.target.value })} placeholder="kavita@abctech.ac.in" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Admin Password (8+ characters, MFA enabled)</label>
                <input required minLength={8} type="password" value={colForm.password} onChange={(e) => setColForm({ ...colForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          {registerType === "staff" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">Faculty Evaluator &amp; T&amp;P Staff Registration</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Full Name</label>
                  <input required value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} placeholder="Prof. Arjun Kulkarni" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Staff Role</label>
                  <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    <option value="EVALUATOR">Faculty / Skill Evaluator</option>
                    <option value="TP_OFFICER">T&amp;P Officer (MFA)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Select College</label>
                  <select value={staffForm.college_id} onChange={(e) => setStaffForm({ ...staffForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Official Email</label>
                  <input required type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="faculty@nitdemo.ac.in" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Department</label>
                  <input required value={staffForm.department} onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Staff Invite Key</label>
                  <input required value={staffForm.invite_code} onChange={(e) => setStaffForm({ ...staffForm, invite_code: e.target.value })} placeholder="STAFF-2026" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                <input required minLength={8} type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          {registerType === "recruiter" && (
            <>
              <h2 className="font-headline font-bold text-xl border-b border-[var(--verve-border)] pb-3">Recruiter / Company Registration</h2>
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1">Company Name</label>
                  <input required value={recForm.company_name} onChange={(e) => setRecForm({ ...recForm, company_name: e.target.value })} placeholder="CloudScale Systems" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Your Name</label>
                  <input required value={recForm.full_name} onChange={(e) => setRecForm({ ...recForm, full_name: e.target.value })} placeholder="Riya Deshmukh" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Work Email</label>
                  <input required type="email" value={recForm.email} onChange={(e) => setRecForm({ ...recForm, email: e.target.value })} placeholder="talent@cloudscale.example" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Target Campus</label>
                  <select value={recForm.college_id} onChange={(e) => setRecForm({ ...recForm, college_id: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                    {colleges.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Company Website</label>
                <input value={recForm.website} onChange={(e) => setRecForm({ ...recForm, website: e.target.value })} placeholder="https://cloudscale.example" className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                <input required minLength={8} type="password" value={recForm.password} onChange={(e) => setRecForm({ ...recForm, password: e.target.value })} className="w-full px-3.5 py-2.5 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
              </div>
            </>
          )}

          <button type="submit" className={`w-full sharp-btn py-3.5 bg-gradient-to-r ${activeTrack.grad} text-white text-sm font-bold`}>
            Complete {activeTrack.title} Registration →
          </button>

          {regStatus && (
            <div
              className={`p-3.5 rounded-lg border text-xs font-semibold ${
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
