import React, { useState } from "react";
import { PortalRoute, RegisterType } from "../types";

type PreviewRoleKey = "student" | "tpo" | "recruiter" | "faculty";

interface HomePageProps {
  onNavigate: (route: PortalRoute, options?: { registerType?: RegisterType; role?: string }) => void;
}

const ROLE_PREVIEWS: Record<
  PreviewRoleKey,
  {
    label: string;
    badge: string;
    grad: string;
    glow: string;
    title: string;
    bullets: Array<{ title: string; desc: string }>;
    ctaLabel: string;
    ctaTarget: { route: PortalRoute; role?: string };
    panelTitle: string;
    panelTag: string;
    scorePct: number;
    rows: Array<{ left: string; right: string; color?: string }>;
    footerNote: string;
  }
> = {
  student: {
    label: "Student",
    badge: "STUDENT PORTAL",
    grad: "from-emerald-400 via-cyan-500 to-blue-600",
    glow: "rgba(16, 185, 129, 0.25)",
    title: "Prove Your Craft With Real Execution, Not Resume Fluff",
    bullets: [
      { title: "Evidence-backed skill graph", desc: "Turn GitHub commits, lab work, and faculty rubrics into verified proof links." },
      { title: "3-round benchmark arena", desc: "Practice aptitude, live sandbox coding, and role interviews against real cutoffs." },
      { title: "Plain-English appeal rights", desc: "See exact rule checks for every drive and send review requests straight to T&P." }
    ],
    ctaLabel: "Explore Student Hub",
    ctaTarget: { route: "/login", role: "STUDENT" },
    panelTitle: "Readiness Telemetry",
    panelTag: "LIVE SYNC",
    scorePct: 92,
    rows: [
      { left: "Live Coding Sandbox", right: "1.0x Weight", color: "text-emerald-400" },
      { left: "Faculty Rubric Proof", right: "0.9x Weight", color: "text-cyan-400" },
      { left: "DPDP Connector Control", right: "Revocable", color: "text-violet-300" }
    ],
    footerNote: "1-Click Verified Resume • Zero Unverified Claims"
  },
  tpo: {
    label: "Placement Officer",
    badge: "T&P COMMAND",
    grad: "from-cyan-400 via-blue-600 to-indigo-600",
    glow: "rgba(6, 182, 212, 0.28)",
    title: "Zero-Conflict Drives & Instant NAAC/NIRF Readiness",
    bullets: [
      { title: "Clash-free drive timeline", desc: "Coordinate visiting companies and eligibility cutoffs without room or batch clashes." },
      { title: "HITL approvals queue", desc: "Approve or dismiss student appeals and early mentoring alerts with full traceability." },
      { title: "One-click NAAC export", desc: "Generate institutional placement coverage and outcome summaries directly from live data." }
    ],
    ctaLabel: "Open T&P Command Center",
    ctaTarget: { route: "/login", role: "TP_OFFICER" },
    panelTitle: "Campus Placement Engine",
    panelTag: "MFA SECURED",
    scorePct: 96,
    rows: [
      { left: "Drive Rule Engine", right: "Deterministic", color: "text-cyan-400" },
      { left: "Student Appeals Queue", right: "Human Sign-Off", color: "text-blue-300" },
      { left: "NAAC / NIRF Summary", right: "Live Export", color: "text-emerald-400" }
    ],
    footerNote: "Strict College-Level Tenant Isolation"
  },
  recruiter: {
    label: "Recruiter",
    badge: "TALENT DISCOVERY",
    grad: "from-violet-500 via-purple-600 to-fuchsia-500",
    glow: "rgba(232, 121, 249, 0.25)",
    title: "Shortlist Engineers Who Already Proved They Can Build",
    bullets: [
      { title: "2-part match transparency", desc: "Evaluate Verified Match % alongside Proof Completeness % on every candidate dossier." },
      { title: "Zero keyword inflation", desc: "Unverified self-claims are weighted 0.0x so genuine engineering depth rises to the top." },
      { title: "Tenant-authorized rosters", desc: "Browse verified campus cohorts with instant CGPA, branch, and skill stack filters." }
    ],
    ctaLabel: "Enter Recruiter Portal",
    ctaTarget: { route: "/login", role: "RECRUITER" },
    panelTitle: "Discovery Radar",
    panelTag: "PROOF-FIRST",
    scorePct: 89,
    rows: [
      { left: "Verified Skill Match", right: "Weighted %", color: "text-fuchsia-300" },
      { left: "Proof Completeness", right: "Audit Ratio", color: "text-violet-300" },
      { left: "Self-Declared Claims", right: "0.0x Weight", color: "text-slate-400" }
    ],
    footerNote: "Merit-First Hiring • Zero Resume Bias"
  },
  faculty: {
    label: "Faculty Evaluator",
    badge: "RUBRIC STUDIO",
    grad: "from-emerald-400 via-teal-500 to-amber-500",
    glow: "rgba(245, 158, 11, 0.22)",
    title: "Split-Screen Rubric Grading With Cryptographic Sign-Off",
    bullets: [
      { title: "Master-detail queue", desc: "Inspect student GitHub repos and project summaries side-by-side with rubric levels." },
      { title: "Immutable SHA-256 trail", desc: "Every verified score appends cleanly to the tamper-evident institutional ledger." },
      { title: "Actionable revision loop", desc: "Request additional proof cleanly whenever a submission needs deeper evidence." }
    ],
    ctaLabel: "Open Evaluator Workbench",
    ctaTarget: { route: "/login", role: "EVALUATOR" },
    panelTitle: "Evaluation Pipeline",
    panelTag: "RUBRIC 1.0–5.0",
    scorePct: 95,
    rows: [
      { left: "Pending Submission Queue", right: "Live Sync", color: "text-amber-300" },
      { left: "Proficiency Calibration", right: "Levels 1.0–5.0", color: "text-emerald-400" },
      { left: "Verification Sign-Off", right: "SHA-256 Chain", color: "text-cyan-300" }
    ],
    footerNote: "Immutable Faculty Verification Trail"
  }
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<PreviewRoleKey>("student");
  const current = ROLE_PREVIEWS[activeTab];

  return (
    <div className="w-full flex flex-col overflow-x-hidden">
      {/* 1. FLAGSHIP PRISM HERO STAGE */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 pt-8 pb-14 lg:py-16">
        <div className="relative rounded-[28px] bg-[#060918] text-white p-7 sm:p-10 lg:p-14 border border-cyan-500/30 shadow-[0_30px_90px_-24px_rgba(37,99,235,0.45)] overflow-hidden">
          {/* Ambient Logo-Matched Volumetric Glows */}
          <div
            className="pointer-events-none absolute -top-28 -left-20 w-96 h-96 rounded-full opacity-30 blur-3xl"
            style={{ background: "radial-gradient(circle, #34D399, transparent 70%)" }}
          />
          <div
            className="pointer-events-none absolute top-1/3 left-1/2 -translate-x-1/2 w-[520px] h-72 rounded-full opacity-20 blur-3xl"
            style={{ background: "radial-gradient(circle, #00E5FF, transparent 70%)" }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-16 w-96 h-96 rounded-full opacity-30 blur-3xl"
            style={{ background: "radial-gradient(circle, #E879F9, transparent 70%)" }}
          />

          <div className="relative grid lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Hero Left Copy */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/5 border border-cyan-400/35 backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-mono text-[11px] font-bold tracking-widest uppercase text-cyan-200">
                  VERIFIED EMPLOYABILITY ENGINE • DPDP 2023 READY
                </span>
              </div>

              <h1 className="font-headline font-bold text-4xl sm:text-5xl lg:text-[56px] leading-[1.05] tracking-tight">
                Campus hiring backed by real proof,{" "}
                <span className="prism-gradient-text">not paper resumes.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-2xl">
                Students prove engineering skill with live code and faculty rubrics, colleges run clash-free drives, and recruiters hire with transparent deterministic scores.
              </p>

              <div className="flex flex-wrap gap-3.5 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate("/register", { registerType: "college" })}
                  className="prism-glow-btn px-7 py-3.5 bg-gradient-to-r from-emerald-400 via-cyan-500 to-blue-600 text-slate-950 font-headline font-bold text-xs uppercase tracking-wider"
                >
                  Register Your College →
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/register", { registerType: "student" })}
                  className="sharp-btn px-7 py-3.5 bg-white/10 hover:bg-white/15 border-white/20 text-white font-headline font-bold text-xs uppercase tracking-wider"
                >
                  Join as Student
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/login")}
                  className="sharp-btn px-5 py-3.5 bg-gradient-to-r from-violet-600/30 to-fuchsia-500/30 border-fuchsia-400/40 text-fuchsia-200 font-headline font-bold text-xs uppercase tracking-wider"
                >
                  Portal Sign In
                </button>
              </div>

              {/* Trust Telemetry Chips */}
              <div className="pt-6 border-t border-white/10 grid grid-cols-3 gap-3 max-w-lg">
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="font-mono text-lg font-bold text-emerald-400">1.0x</div>
                  <div className="text-[11px] text-slate-300">Live Code Weight</div>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="font-mono text-lg font-bold text-cyan-300">0 AI</div>
                  <div className="text-[11px] text-slate-300">Rule Determinism</div>
                </div>
                <div className="p-3 rounded-xl bg-white/5 border border-white/10">
                  <div className="font-mono text-lg font-bold text-fuchsia-300">SHA-256</div>
                  <div className="text-[11px] text-slate-300">Audit Hash Chain</div>
                </div>
              </div>
            </div>

            {/* Hero Right: Tilted Logo-Inspired Parallelogram & Verification Engine Card */}
            <div className="lg:col-span-5 relative flex items-center justify-center">
              {/* Tilted Neon Parallelogram Frame echoing the VERVE logo */}
              <div
                className="hidden sm:block absolute inset-2 rounded-3xl border-2 border-cyan-400/40 pointer-events-none"
                style={{
                  transform: "skewX(-7deg) rotate(-2deg)",
                  background: "linear-gradient(135deg, rgba(0,229,255,0.08), rgba(124,58,237,0.08), rgba(232,121,249,0.10))"
                }}
              />

              <div className="relative w-full rounded-2xl bg-[#0D132B]/95 backdrop-blur-xl border border-cyan-400/40 p-6 shadow-2xl space-y-5 prism-float">
                {/* Header + Radial Gauge */}
                <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-white p-1.5 shadow-lg shrink-0">
                      <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
                    </div>
                    <div>
                      <div className="font-headline font-bold text-base text-white">Verification Engine</div>
                      <div className="font-mono text-[11px] text-cyan-300">Deterministic DAG • v2.4</div>
                    </div>
                  </div>
                  <div className="relative w-14 h-14 flex items-center justify-center shrink-0">
                    <svg className="w-14 h-14 -rotate-90" viewBox="0 0 36 36">
                      <path
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        fill="none"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="3.2"
                      />
                      <path
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                        fill="none"
                        stroke="url(#heroRingGrad)"
                        strokeDasharray="94, 100"
                        strokeLinecap="round"
                        strokeWidth="3.2"
                      />
                      <defs>
                        <linearGradient id="heroRingGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                          <stop offset="0%" stopColor="#34D399" />
                          <stop offset="50%" stopColor="#00E5FF" />
                          <stop offset="100%" stopColor="#E879F9" />
                        </linearGradient>
                      </defs>
                    </svg>
                    <span className="absolute font-mono text-xs font-bold text-white">94%</span>
                  </div>
                </div>

                {/* Tier Multipliers */}
                <div className="space-y-2">
                  <div className="flex justify-between text-[11px] font-mono text-slate-400 uppercase">
                    <span>Evidence Tier Multipliers</span>
                    <span className="text-emerald-400 font-bold">Live Rules</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 flex justify-between">
                      <span className="text-slate-200">Live Code</span>
                      <span className="font-bold text-emerald-300">1.0x</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-cyan-500/10 border border-cyan-400/30 flex justify-between">
                      <span className="text-slate-200">Mentor</span>
                      <span className="font-bold text-cyan-300">0.9x</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-400/30 flex justify-between">
                      <span className="text-slate-200">MCQ Test</span>
                      <span className="font-bold text-blue-300">0.75x</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-fuchsia-500/10 border border-fuchsia-400/30 flex justify-between">
                      <span className="text-slate-200">Declared</span>
                      <span className="font-bold text-fuchsia-300">0.0x</span>
                    </div>
                  </div>
                </div>

                {/* Semantic Badges */}
                <div className="flex flex-wrap gap-2">
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                    ✓ VERIFIED
                  </span>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-400/40">
                    ● ASSESSED
                  </span>
                  <span className="px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                    ◷ HITL REVIEW
                  </span>
                </div>

                {/* Cryptographic Footer Stamp */}
                <div className="p-3 rounded-xl bg-black/50 border border-white/10 flex items-center justify-between font-mono text-[11px]">
                  <span className="text-slate-300 truncate">Ledger: 9f4c82...e81d</span>
                  <span className="text-cyan-300 font-bold shrink-0">TAMPER-PROOF</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. THREE RICH EVIDENCE SHOWCASE CARDS (WITH MINI UI PREVIEWS) */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-10 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-600 dark:text-cyan-400">
              Proof-First Architecture
            </span>
            <h2 className="font-headline font-bold text-3xl mt-1">Real Evidence in Action</h2>
          </div>
          <span className="prism-skew-badge px-3 py-1 bg-gradient-to-r from-emerald-500/15 via-cyan-500/15 to-fuchsia-500/15 border border-cyan-500/30 font-mono text-xs font-bold">
            <span>3 VERIFIED PILLARS</span>
          </span>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {/* Card 1: Mint-Cyan Terminal Mockup */}
          <div className="prism-glass p-5 space-y-4 hover:-translate-y-1 transition-transform">
            <div className="rounded-xl bg-[#070B19] p-4 border border-emerald-400/30 font-mono text-[11px] space-y-2.5 text-slate-200">
              <div className="flex items-center justify-between">
                <div className="flex gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                </div>
                <span className="text-emerald-300 font-bold">1.0x SANDBOX</span>
              </div>
              <div className="text-cyan-200">$ verve verify --repo api-gateway</div>
              <div className="text-slate-400">AST Complexity: O(N log N) • Tests: 18/18</div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-11/12 bg-gradient-to-r from-emerald-400 to-cyan-400" />
              </div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-lg">Direct Code Capture</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Telemetry flows directly from institutional repositories and coding sandboxes—no copy-pasted resume claims.
              </p>
            </div>
          </div>

          {/* Card 2: Cobalt-Indigo Rubric Mockup */}
          <div className="prism-glass p-5 space-y-4 hover:-translate-y-1 transition-transform">
            <div className="rounded-xl bg-[#070B19] p-4 border border-blue-400/30 font-mono text-[11px] space-y-2.5 text-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-cyan-300 font-bold">FACULTY RUBRIC</span>
                <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 border border-blue-400/30">LV 4.5 / 5.0</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <div
                    key={n}
                    className={`py-1 text-center rounded ${
                      n <= 4 ? "bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold" : "bg-white/10 text-slate-400"
                    }`}
                  >
                    {n}.0
                  </div>
                ))}
              </div>
              <div className="text-slate-400 truncate">Signed: Prof. P. Nair • #SHA256-91A</div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-lg">Standardized Faculty Scoring</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Evaluators score projects on clear 1.0–5.0 rubrics. Every verification is signed into the institutional ledger.
              </p>
            </div>
          </div>

          {/* Card 3: Violet-Magenta Recruiter Dossier Mockup */}
          <div className="prism-glass p-5 space-y-4 hover:-translate-y-1 transition-transform">
            <div className="rounded-xl bg-[#070B19] p-4 border border-fuchsia-400/30 font-mono text-[11px] space-y-2.5 text-slate-200">
              <div className="flex items-center justify-between">
                <span className="text-fuchsia-300 font-bold">CANDIDATE #22CS041</span>
                <span className="px-2 py-0.5 rounded bg-fuchsia-500/20 text-fuchsia-200 border border-fuchsia-400/30">92% MATCH</span>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span>Verified Skill Match</span>
                  <span className="text-fuchsia-300">92%</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div className="h-full w-11/12 bg-gradient-to-r from-violet-500 to-fuchsia-400" />
                </div>
              </div>
              <div className="flex gap-1.5">
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px]">FastAPI</span>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px]">Docker</span>
                <span className="px-2 py-0.5 rounded bg-white/10 text-[10px]">SQL</span>
              </div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-lg">Bias-Free Talent Discovery</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Recruiters filter verified engineers by real proof completeness inside authorized college silos.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. CONNECTED 4-STAGE PRISM PIPELINE */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-12 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="font-mono text-xs font-bold uppercase tracking-widest text-violet-600 dark:text-violet-400">
            End-to-End Flow
          </span>
          <h2 className="font-headline font-bold text-3xl sm:text-4xl">From First Commit to Verified Offer</h2>
        </div>

        <div className="relative">
          {/* Glowing Connector Line on Desktop */}
          <div className="hidden lg:block absolute top-11 left-12 right-12 h-1 rounded-full bg-gradient-to-r from-emerald-400 via-cyan-400 via-blue-600 to-fuchsia-500 opacity-60" />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 relative">
            {[
              { num: "01", title: "Connect Work", desc: "Link repos, labs, and course proofs into your tenant profile.", tag: "Git / IDE", grad: "from-emerald-400 to-teal-500" },
              { num: "02", title: "Faculty Verify", desc: "Rubric-based faculty grading signed onto the SHA-256 chain.", tag: "Signed Hash", grad: "from-cyan-400 to-blue-500" },
              { num: "03", title: "Mock Arena", desc: "3-round benchmark drives pinpoint exact skill gaps early.", tag: "3-Round IDE", grad: "from-blue-600 to-violet-600" },
              { num: "04", title: "Fair Offers", desc: "Companies shortlist by verified match % with zero clashes.", tag: "Merit Hire", grad: "from-violet-600 to-fuchsia-500" }
            ].map((step) => (
              <div key={step.num} className="sharp-card p-6 space-y-4 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${step.grad} text-white font-mono font-bold text-lg flex items-center justify-center shadow-lg`}>
                    {step.num}
                  </div>
                  <h3 className="font-headline font-bold text-lg">{step.title}</h3>
                  <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">{step.desc}</p>
                </div>
                <div className="pt-3 border-t border-[var(--verve-border)] font-mono text-[11px] font-bold flex justify-between">
                  <span className="text-[var(--verve-text-muted)]">Stage</span>
                  <span className="prism-gradient-text">{step.tag}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE 4-ROLE PORTAL STUDIO */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-10">
        <div className="prism-neon-card p-6 sm:p-10 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-fuchsia-600 dark:text-fuchsia-400">
                Interactive Portal Preview
              </span>
              <h2 className="font-headline font-bold text-3xl mt-1">Four Specialized Workspaces</h2>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(ROLE_PREVIEWS) as PreviewRoleKey[]).map((key) => {
                const item = ROLE_PREVIEWS[key];
                const active = activeTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveTab(key)}
                    className={`px-4 py-2 rounded-xl text-xs font-headline font-bold transition-all border ${
                      active
                        ? `bg-gradient-to-r ${item.grad} text-white border-transparent shadow-lg`
                        : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)] hover:border-cyan-400/60"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-mono font-bold text-white bg-gradient-to-r ${current.grad}`}>
                {current.badge}
              </span>
              <h3 className="font-headline font-bold text-2xl sm:text-3xl leading-snug">{current.title}</h3>
              <ul className="space-y-3.5 text-sm">
                {current.bullets.map((b, i) => (
                  <li key={b.title} className="flex items-start gap-3">
                    <span className={`w-6 h-6 rounded-lg bg-gradient-to-br ${current.grad} text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5`}>
                      {i + 1}
                    </span>
                    <span>
                      <strong>{b.title}:</strong>{" "}
                      <span className="text-[var(--verve-text-muted)]">{b.desc}</span>
                    </span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => onNavigate(current.ctaTarget.route, { role: current.ctaTarget.role })}
                className={`prism-glow-btn px-6 py-3 bg-gradient-to-r ${current.grad} text-white font-headline text-xs font-bold uppercase tracking-wider`}
              >
                {current.ctaLabel} →
              </button>
            </div>

            <div className="lg:col-span-5">
              <div
                className="rounded-2xl bg-[#070B19] text-white p-6 border border-white/15 space-y-5 shadow-2xl"
                style={{ boxShadow: `0 22px 50px -18px ${current.glow}` }}
              >
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <div className="font-headline font-bold text-base">{current.panelTitle}</div>
                    <div className="font-mono text-[11px] text-slate-400">Live Role Telemetry</div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold bg-gradient-to-r ${current.grad} text-white`}>
                    {current.panelTag}
                  </span>
                </div>

                <div className="space-y-2.5 font-mono text-xs">
                  {current.rows.map((r) => (
                    <div key={r.left} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between">
                      <span className="text-slate-200">{r.left}</span>
                      <span className={`font-bold ${r.color || "text-white"}`}>{r.right}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between font-mono text-[11px] text-slate-400">
                    <span>Verification Confidence</span>
                    <span className="text-white font-bold">{current.scorePct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div className={`h-full rounded-full bg-gradient-to-r ${current.grad}`} style={{ width: `${current.scorePct}%` }} />
                  </div>
                </div>

                <div className="text-[11px] font-mono text-slate-400 text-center pt-1">
                  {current.footerNote}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. DPDP SOVEREIGNTY BANNER + FOOTER */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-10">
        <div className="relative rounded-3xl bg-gradient-to-r from-emerald-500 via-cyan-500 via-blue-600 to-fuchsia-500 p-[1.5px] shadow-2xl">
          <div className="rounded-[22.5px] bg-[#060918] text-white p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3 max-w-3xl">
              <span className="font-mono text-xs font-bold uppercase tracking-widest text-cyan-300">
                India DPDP Act 2023 • Sovereign Architecture
              </span>
              <h3 className="font-headline font-bold text-2xl sm:text-3xl leading-tight">
                Your code stays yours. Private by college. Zero data brokering.
              </h3>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300 font-mono">
                <span className="text-emerald-300">✓ Read-Only Connectors</span>
                <span className="text-cyan-300">✓ Row-Level Tenant Silos</span>
                <span className="text-fuchsia-300">✓ 1-Click Export &amp; Erasure</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate("/privacy")}
              className="sharp-btn px-6 py-3.5 bg-white text-slate-950 font-headline font-bold text-xs uppercase tracking-wider shrink-0"
            >
              Inspect Privacy Vault →
            </button>
          </div>
        </div>
      </section>

      <footer className="w-full border-t border-[var(--verve-border)] bg-[var(--verve-surface)] backdrop-blur-md py-8 px-4 sm:px-6 lg:px-10 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[var(--verve-text-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <img src="/verve-logo.svg" alt="VERVE" className="w-7 h-7 object-contain" />
            <span className="font-headline font-bold text-[var(--verve-text)]">VERVE</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold uppercase">
              DPDP 2023 Compliant
            </span>
          </div>
          <div className="flex items-center gap-6 font-semibold">
            <button type="button" onClick={() => onNavigate("/privacy")} className="hover:text-cyan-500 transition-colors">
              Privacy Vault
            </button>
            <button type="button" onClick={() => onNavigate("/terms")} className="hover:text-blue-500 transition-colors">
              Terms Charter
            </button>
            <button type="button" onClick={() => onNavigate("/security")} className="hover:text-fuchsia-500 transition-colors">
              Security Stack
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
