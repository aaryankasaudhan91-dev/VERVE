import React, { useState } from "react";
import { PortalRoute, RegisterType } from "../types";

type PreviewRoleKey = "student" | "tpo" | "recruiter" | "faculty";

interface HomePageProps {
  onNavigate: (route: PortalRoute, options?: { registerType?: RegisterType; role?: string }) => void;
}

const SIM_TIERS = [
  { id: "live", label: "Live Coding", weight: "1.0x", pct: 94, hash: "9f4c82a1...d80e", color: "from-emerald-400 to-cyan-400", badge: "text-emerald-300", note: "Deterministic sandbox AST + unit test execution verified." },
  { id: "mentor", label: "Faculty Rubric", weight: "0.9x", pct: 86, hash: "4b7e19c0...a21f", color: "from-cyan-400 to-blue-500", badge: "text-cyan-300", note: "Graded Lv 4.5/5.0 by faculty evaluator & SHA-256 signed." },
  { id: "mcq", label: "Proctored MCQ", weight: "0.75x", pct: 72, hash: "7c11d4f2...993b", color: "from-blue-500 to-violet-500", badge: "text-blue-300", note: "Timed conceptual benchmark calibrated against cutoff." },
  { id: "self", label: "Self-Declared", weight: "0.0x", pct: 0, hash: "UNVERIFIED_CLAIM", color: "from-fuchsia-500 to-rose-500", badge: "text-fuchsia-300", note: "Unverified resume keywords carry zero match weight until proven." }
];

const ROLE_WINDOWS: Record<
  PreviewRoleKey,
  {
    label: string;
    tag: string;
    grad: string;
    headline: string;
    desc: string;
    roleParam: string;
    metrics: Array<{ k: string; v: string }>;
    rows: Array<{ title: string; status: string }>;
  }
> = {
  student: {
    label: "Student Studio",
    tag: "MINT → CYAN",
    grad: "from-emerald-400 to-cyan-500",
    headline: "Turn Code & Labs Into Verified Campus Proof",
    desc: "Submit GitHub repositories, check exact drive eligibility rules in plain English, and train in the 3-round mock arena.",
    roleParam: "STUDENT",
    metrics: [
      { k: "Readiness", v: "92%" },
      { k: "Verified Proofs", v: "6 Skills" },
      { k: "DPDP Consent", v: "Active" }
    ],
    rows: [
      { title: "FastAPI Distributed Rate Limiter (1.0x)", status: "VERIFIED" },
      { title: "PostgreSQL RLS Multi-Tenant Schema (0.9x)", status: "VERIFIED" },
      { title: "3-Round Coding Arena Attempt #4", status: "SCORED 91/100" }
    ]
  },
  tpo: {
    label: "Placement Cell (TPO)",
    tag: "CYAN → COBALT",
    grad: "from-cyan-400 to-blue-600",
    headline: "Coordinate Drives With Zero Clashes & Instant NAAC Export",
    desc: "Publish eligibility-enforced drives, resolve student appeals with human sign-off, and export live NAAC/NIRF placement summaries.",
    roleParam: "TP_OFFICER",
    metrics: [
      { k: "Coverage", v: "88%" },
      { k: "Active Drives", v: "14" },
      { k: "HITL Queue", v: "2 Pending" }
    ],
    rows: [
      { title: "Acme Cloud • Backend Engineer (Min CGPA 7.0)", status: "PUBLISHED" },
      { title: "Appeal #AP-204 • CGPA Update Review", status: "HUMAN SIGN-OFF" },
      { title: "NAAC Criterion-5 Outcome Export", status: "READY" }
    ]
  },
  recruiter: {
    label: "Recruiter Radar",
    tag: "VIOLET → MAGENTA",
    grad: "from-violet-600 to-fuchsia-500",
    headline: "Discover Engineers Ranked by Proof, Not Paper Buzzwords",
    desc: "Filter verified college cohorts by Verified Match %, Proof Completeness %, CGPA, and tech stack inside authorized tenants.",
    roleParam: "RECRUITER",
    metrics: [
      { k: "Match Ratio", v: "94%" },
      { k: "Self-Claims", v: "0.0x" },
      { k: "Tenant Scope", v: "Isolated" }
    ],
    rows: [
      { title: "Aarav Sharma (#22CS001) • CSE • 94% Match", status: "SHORTLIST" },
      { title: "Diya Nair (#22CS099) • CSE • 89% Match", status: "SHORTLIST" },
      { title: "Unverified PDF Keywords Filtered Out", status: "0.0x WEIGHT" }
    ]
  },
  faculty: {
    label: "Faculty Workbench",
    tag: "MINT → AMBER",
    grad: "from-emerald-400 to-amber-500",
    headline: "Grade Capstone & Lab Evidence With Cryptographic Integrity",
    desc: "Inspect student proof summaries side-by-side with 1.0–5.0 rubric selectors and append signed verdicts to the SHA-256 ledger.",
    roleParam: "EVALUATOR",
    metrics: [
      { k: "Rubric Scale", v: "1.0–5.0" },
      { k: "Ledger", v: "SHA-256" },
      { k: "Queue", v: "Live" }
    ],
    rows: [
      { title: "Docker Microservices Lab • Lv 4.5 Assigned", status: "SIGNED" },
      { title: "React TypeScript Dashboard • Pending", status: "INSPECT" },
      { title: "Append-Only Hash Block #104", status: "VERIFIED" }
    ]
  }
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [simId, setSimId] = useState<string>("live");
  const [activeWin, setActiveWin] = useState<PreviewRoleKey>("student");

  const activeSim = SIM_TIERS.find((t) => t.id === simId) || SIM_TIERS[0];
  const winData = ROLE_WINDOWS[activeWin];

  return (
    <div className="w-full flex flex-col">
      {/* 1. MONUMENTAL CENTERED EDITORIAL HERO */}
      <section className="relative max-w-6xl mx-auto w-full px-4 sm:px-6 pt-10 pb-12 text-center space-y-6 overflow-hidden">
        {/* Giant Outlined Logo-Matched Watermark */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 top-2 font-headline font-extrabold text-[110px] sm:text-[170px] lg:text-[220px] leading-none tracking-tighter verve-outline-watermark opacity-70"
        >
          VERVE
        </div>

        <div className="relative z-10 flex flex-col items-center space-y-6 pt-4">
          {/* Tilted Parallelogram Neon Pill echoing the Logo Frame */}
          <div className="prism-skew-badge px-4 py-1.5 bg-[#060918] text-white border border-cyan-400/50 shadow-[0_0_24px_rgba(0,229,255,0.28)]">
            <span className="font-mono text-[11px] font-bold tracking-widest uppercase flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              PROOF-FIRST CAMPUS HIRING • INDIA DPDP 2023
            </span>
          </div>

          <h1 className="font-headline font-extrabold text-4xl sm:text-6xl lg:text-[66px] leading-[1.03] tracking-tight max-w-4xl">
            Prove What You Build.{" "}
            <span className="prism-gradient-text">Hire Without Guesswork.</span>
          </h1>

          <p className="text-base sm:text-lg text-[var(--verve-text-muted)] max-w-2xl leading-relaxed">
            A deterministic employability OS where student code is verified by faculty rubrics, campus drives run clash-free, and every match is backed by cryptographic proof.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3.5 pt-1">
            <button
              type="button"
              onClick={() => onNavigate("/register", { registerType: "college" })}
              className="prism-glow-btn px-8 py-3.5 bg-gradient-to-r from-emerald-400 via-cyan-500 to-blue-600 text-slate-950 font-headline font-bold text-xs uppercase tracking-wider"
            >
              Launch Campus Tenant →
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/register", { registerType: "student" })}
              className="sharp-btn px-7 py-3.5 bg-[var(--verve-surface)] font-headline font-bold text-xs uppercase tracking-wider"
            >
              Join as Student
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/login")}
              className="sharp-btn px-6 py-3.5 bg-gradient-to-r from-violet-600/15 to-fuchsia-500/15 border-fuchsia-500/40 font-headline font-bold text-xs uppercase tracking-wider"
            >
              Sign In
            </button>
          </div>
        </div>
      </section>

      {/* 2. ASYMMETRIC BENTO MOSAIC WITH LIVE INTERACTIVE SIMULATOR */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 pb-14">
        <div className="grid lg:grid-cols-12 gap-5">
          {/* Bento Tile 1 (Span 7, Dark Obsidian Interactive Simulator) */}
          <div className="lg:col-span-7 rounded-3xl bg-[#060918] text-white p-6 sm:p-7 border border-cyan-500/35 shadow-2xl space-y-5 relative overflow-hidden">
            <div
              className="pointer-events-none absolute -top-20 -right-20 w-64 h-64 rounded-full opacity-25 blur-3xl"
              style={{ background: "radial-gradient(circle, #00E5FF, transparent 70%)" }}
            />
            <div className="relative flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
                  Interactive Rule Simulator
                </div>
                <h2 className="font-headline font-bold text-xl">Click a Proof Tier to Inspect Match Impact</h2>
              </div>
              <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-white/10 border border-white/15">
                0 AI Tokens
              </span>
            </div>

            <div className="relative grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SIM_TIERS.map((t) => {
                const active = simId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSimId(t.id)}
                    className={`p-3 rounded-2xl text-left border transition-all ${
                      active
                        ? `bg-gradient-to-br ${t.color} text-slate-950 border-transparent font-bold shadow-lg`
                        : "bg-white/5 border-white/10 text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <div className="font-mono text-base font-extrabold">{t.weight}</div>
                    <div className="text-[11px] mt-0.5 truncate">{t.label}</div>
                  </button>
                );
              })}
            </div>

            <div className="relative p-4 rounded-2xl bg-white/5 border border-white/10 space-y-3">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className={activeSim.badge + " font-bold"}>{activeSim.label.toUpperCase()} ({activeSim.weight})</span>
                <span className="text-white font-bold">Effective Score: {activeSim.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                <div className={`h-full rounded-full bg-gradient-to-r ${activeSim.color} transition-all duration-300`} style={{ width: `${activeSim.pct}%` }} />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-300">{activeSim.note}</span>
                <span className="font-mono text-cyan-300">Hash: {activeSim.hash}</span>
              </div>
            </div>
          </div>

          {/* Bento Tile 2 & 3 (Span 5 Stacked Prism Cards) */}
          <div className="lg:col-span-5 grid grid-rows-2 gap-5">
            <div className="rounded-3xl bg-gradient-to-br from-emerald-400 via-cyan-500 to-blue-600 text-slate-950 p-6 flex flex-col justify-between shadow-xl">
              <div className="flex items-center justify-between font-mono text-xs font-bold uppercase">
                <span>2-Part Scoring</span>
                <span>Capped Match</span>
              </div>
              <div>
                <div className="font-headline font-extrabold text-4xl">Match % + Proof %</div>
                <p className="text-xs font-semibold opacity-85 mt-1">
                  Every candidate card separates verified capability from unassessed skill gaps.
                </p>
              </div>
            </div>

            <div className="prism-neon-card p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between font-mono text-xs font-bold">
                <span className="text-fuchsia-600 dark:text-fuchsia-400 uppercase">Cryptographic Trust</span>
                <span>SHA-256 Chain</span>
              </div>
              <div>
                <div className="font-headline font-bold text-2xl">Tamper-Evident Institutional Ledger</div>
                <p className="text-xs text-[var(--verve-text-muted)] mt-1">
                  Faculty sign-offs, drive approvals, and tenant actions form an immutable hash chain.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. INTERACTIVE OS WINDOW: VERTICAL ROLE SWITCHER + MACOS MOCKUP */}
      <section className="max-w-6xl mx-auto w-full px-4 sm:px-6 pb-16 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-violet-600 dark:text-violet-400">
              Inside VERVE Prism OS
            </span>
            <h2 className="font-headline font-bold text-3xl mt-1">Every Stakeholder Gets a Dedicated Workspace</h2>
          </div>
        </div>

        <div className="prism-glass p-5 sm:p-7 grid lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Vertical Selector */}
          <div className="lg:col-span-4 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              {(Object.keys(ROLE_WINDOWS) as PreviewRoleKey[]).map((key) => {
                const item = ROLE_WINDOWS[key];
                const active = activeWin === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveWin(key)}
                    className={`w-full p-4 rounded-2xl text-left border transition-all ${
                      active
                        ? `bg-gradient-to-r ${item.grad} text-white border-transparent shadow-lg`
                        : "bg-[var(--verve-surface-elevated)] border-[var(--verve-border)] hover:border-cyan-400/50"
                    }`}
                  >
                    <div className={`font-mono text-[10px] font-bold uppercase ${active ? "text-white/85" : "text-[var(--verve-text-muted)]"}`}>
                      {item.tag}
                    </div>
                    <div className="font-headline font-bold text-base mt-0.5">{item.label}</div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onNavigate("/login", { role: winData.roleParam })}
              className={`prism-glow-btn w-full py-3 bg-gradient-to-r ${winData.grad} text-white font-headline font-bold text-xs uppercase tracking-wider`}
            >
              Open {winData.label} →
            </button>
          </div>

          {/* Right Dark Window Frame */}
          <div className="lg:col-span-8 rounded-2xl bg-[#060918] text-white border border-white/15 overflow-hidden flex flex-col justify-between shadow-2xl">
            <div className="px-5 py-3 bg-[#0C1229] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-fuchsia-400" />
                <span className="ml-2 font-mono text-xs text-slate-300">verve://workspace/{activeWin}</span>
              </div>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-gradient-to-r ${winData.grad} text-white`}>
                {winData.tag}
              </span>
            </div>

            <div className="p-6 space-y-6 flex-1">
              <div>
                <h3 className="font-headline font-bold text-2xl">{winData.headline}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 leading-relaxed">{winData.desc}</p>
              </div>

              <div className="grid grid-cols-3 gap-3">
                {winData.metrics.map((m) => (
                  <div key={m.k} className="p-3.5 rounded-xl bg-white/5 border border-white/10">
                    <div className="font-mono text-[10px] uppercase text-slate-400">{m.k}</div>
                    <div className="font-headline font-bold text-xl mt-0.5 text-cyan-300">{m.v}</div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {winData.rows.map((r) => (
                  <div key={r.title} className="p-3 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-3 font-mono text-xs">
                    <span className="text-slate-200 truncate">{r.title}</span>
                    <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-400/30 text-[10px] shrink-0 font-bold">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. COMPACT FOOTER */}
      <footer className="max-w-6xl mx-auto w-full px-4 sm:px-6 pb-10">
        <div className="prism-glass px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-[var(--verve-text-muted)]">
          <div className="flex items-center gap-3">
            <img src="/verve-logo.svg" alt="VERVE" className="w-7 h-7 object-contain" />
            <span className="font-headline font-bold text-[var(--verve-text)]">VERVE Prism OS</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[10px] font-bold">
              DPDP 2023
            </span>
          </div>
          <div className="flex items-center gap-5 font-semibold">
            <button type="button" onClick={() => onNavigate("/privacy")} className="hover:text-cyan-500">Privacy</button>
            <button type="button" onClick={() => onNavigate("/terms")} className="hover:text-blue-500">Terms</button>
            <button type="button" onClick={() => onNavigate("/security")} className="hover:text-fuchsia-500">Security</button>
          </div>
        </div>
      </footer>
    </div>
  );
};
