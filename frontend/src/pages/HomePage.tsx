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
    title: string;
    bullets: Array<{ title: string; desc: string }>;
    ctaLabel: string;
    ctaTarget: { route: PortalRoute; registerType?: RegisterType; role?: string };
    panelTitle: string;
    panelTag: string;
    rows: Array<{ left: string; right: string; highlight?: boolean }>;
    footerNote: string;
  }
> = {
  student: {
    label: "1. Student",
    badge: "ROLE: STUDENT",
    grad: "from-emerald-500 to-cyan-500",
    title: "Get Hired On Merit, Not Resume Buzzwords",
    bullets: [
      {
        title: "Evidence-backed skill profile",
        desc: "Replaces paper resumes with verified project proofs, faculty rubrics, and execution telemetry."
      },
      {
        title: "3-round benchmark mock drives",
        desc: "Take simulated aptitude, live coding, and role interviews to see exact gaps before placements."
      },
      {
        title: "Plain-English eligibility & appeals",
        desc: "See exact rule reasons for every drive and request T&P review in one click."
      }
    ],
    ctaLabel: "Explore Student Portal",
    ctaTarget: { route: "/login", role: "STUDENT" },
    panelTitle: "Student Readiness Hub",
    panelTag: "LIVE SYNC",
    rows: [
      { left: "Skill & Proof Submissions", right: "Rubric Tracked", highlight: true },
      { left: "Eligibility & Appeals", right: "Plain Reasons", highlight: true },
      { left: "DPDP Consent Toggles", right: "Revocable" }
    ],
    footerNote: "1-Click Verified Resume & Practice Arena"
  },
  tpo: {
    label: "2. Placement Officer (TPO)",
    badge: "ROLE: PLACEMENT OFFICER",
    grad: "from-cyan-500 to-blue-600",
    title: "Zero-Conflict Drive Management & Instant Batch Shortlisting",
    bullets: [
      {
        title: "Clash-free drive scheduling",
        desc: "Keep visiting companies, rooms, and eligible student rosters organized without overlaps."
      },
      {
        title: "HITL approvals & mentoring",
        desc: "Review student eligibility appeals and early mentoring suggestions with human sign-off."
      },
      {
        title: "1-Click NAAC / NIRF summaries",
        desc: "Export live institutional placement rates and verified skill coverage directly from DB."
      }
    ],
    ctaLabel: "Open T&P Command Center",
    ctaTarget: { route: "/login", role: "TP_OFFICER" },
    panelTitle: "Placement Cell Engine",
    panelTag: "MFA PROTECTED",
    rows: [
      { left: "Drive Publishing", right: "Rule-Validated", highlight: true },
      { left: "HITL Appeals Queue", right: "Human Sign-Off", highlight: true },
      { left: "NAAC / NIRF Export", right: "Live DB Summary" }
    ],
    footerNote: "Strict College-Level Tenant Isolation"
  },
  recruiter: {
    label: "3. Recruiter",
    badge: "ROLE: RECRUITER",
    grad: "from-violet-600 to-fuchsia-500",
    title: "Hire Engineers Who Already Proved They Can Build",
    bullets: [
      {
        title: "2-part verified skill matching",
        desc: "Filter candidates by Verified Match % alongside Evidence Completeness %."
      },
      {
        title: "Zero unverified resume fluff",
        desc: "Self-declared claims receive 0.0x weight while live coding and mentor proofs carry full trust."
      },
      {
        title: "Faster technical shortlisting",
        desc: "Jump directly to architectural interviews with proof-backed student dossiers."
      }
    ],
    ctaLabel: "Sign In as Corporate Recruiter",
    ctaTarget: { route: "/login", role: "RECRUITER" },
    panelTitle: "Recruiter Discovery Spec",
    panelTag: "PROOF-FIRST",
    rows: [
      { left: "Verified Skill Match", right: "Weighted %", highlight: true },
      { left: "Evidence Completeness", right: "Verified Ratio", highlight: true },
      { left: "Unverified Claims", right: "0.0x Weight" }
    ],
    footerNote: "Authorized College Candidate Rosters"
  },
  faculty: {
    label: "4. Faculty Evaluator",
    badge: "ROLE: FACULTY EVALUATOR",
    grad: "from-emerald-500 to-amber-500",
    title: "Rubric-Driven Grading With Zero Institutional Friction",
    bullets: [
      {
        title: "Split-screen rubric workbench",
        desc: "Inspect submitted student repositories and score Levels 1.0–5.0 with clear feedback."
      },
      {
        title: "Cryptographic sign-offs",
        desc: "Every verified grade appends to the SHA-256 hash-chained audit ledger."
      },
      {
        title: "Clear revision requests",
        desc: "Flag incomplete evidence back to students with actionable guidance."
      }
    ],
    ctaLabel: "Access Faculty Workbench",
    ctaTarget: { route: "/login", role: "EVALUATOR" },
    panelTitle: "Evaluation Workflow",
    panelTag: "RUBRIC QUEUE",
    rows: [
      { left: "Submitted Evidence", right: "Live Queue", highlight: true },
      { left: "Rubric Grading", right: "Levels 1.0–5.0", highlight: true },
      { left: "Cryptographic Sign-Off", right: "SHA-256 Logged" }
    ],
    footerNote: "Immutable Faculty Verification Trail"
  }
};

export const HomePage: React.FC<HomePageProps> = ({ onNavigate }) => {
  const [activeTab, setActiveTab] = useState<PreviewRoleKey>("student");
  const currentRole = ROLE_PREVIEWS[activeTab];

  return (
    <div className="w-full flex flex-col">
      {/* 1. Asymmetric Hero with Tilted Prism Architecture Card */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-12 lg:py-20">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--verve-surface)] border border-cyan-500/40 text-[11px] font-mono font-bold tracking-wider uppercase">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>CAMPUS HIRING BACKED BY PROOF • INDIA DPDP 2023 READY</span>
            </div>

            <h1 className="font-headline font-bold text-4xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight">
              Campus hiring backed by real proof,{" "}
              <span className="prism-gradient-text">not paper resumes.</span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--verve-text-muted)] leading-relaxed max-w-2xl">
              Students show what they can actually build, colleges coordinate drives without clashes, and companies see clear deterministic reasons for every match.
            </p>

            <div className="flex flex-col sm:flex-row gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => onNavigate("/register", { registerType: "college" })}
                className="sharp-btn px-7 py-3.5 bg-gradient-to-r from-emerald-500 via-cyan-500 to-blue-600 text-white font-headline font-bold text-xs uppercase tracking-wider"
              >
                Register Your College →
              </button>
              <button
                type="button"
                onClick={() => onNavigate("/register", { registerType: "student" })}
                className="sharp-btn px-7 py-3.5 bg-[var(--verve-surface)] font-headline font-bold text-xs uppercase tracking-wider"
              >
                Join as Student
              </button>
            </div>

            <div className="pt-5 border-t border-[var(--verve-border)] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-mono font-bold">
              <span className="text-emerald-600 dark:text-emerald-400">● 100% Deterministic DAG</span>
              <span className="text-cyan-600 dark:text-cyan-400">● Zero Resume Lies</span>
              <span className="text-fuchsia-600 dark:text-fuchsia-400">● College-Isolated Silos</span>
            </div>
          </div>

          {/* Right: Prism-Framed Verification Architecture Card */}
          <div className="lg:col-span-5 relative">
            <div className="hidden sm:block absolute -inset-2 rounded-2xl bg-gradient-to-br from-cyan-400/25 via-blue-600/20 to-fuchsia-500/25 blur-xl pointer-events-none" />
            <div className="prism-frame-card p-6 sm:p-7 space-y-5 relative">
              <div className="flex items-start justify-between border-b border-[var(--verve-border)] pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] p-1.5 flex items-center justify-center">
                    <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
                  </div>
                  <div>
                    <div className="font-headline font-bold text-base">Verification Architecture</div>
                    <div className="text-xs text-[var(--verve-text-muted)]">Deterministic Scoring • Tenant Isolated</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-md bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-mono text-[10px] font-bold uppercase">
                  LIVE ENGINE
                </span>
              </div>

              <div className="p-4 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] space-y-2.5">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="font-headline uppercase tracking-wider">Evidence Tier Weights</span>
                  <span className="font-mono text-cyan-600 dark:text-cyan-400">0 AI Tokens</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
                  <div className="flex justify-between px-2.5 py-1.5 rounded bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                    <span>Live Coding</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">1.0x</span>
                  </div>
                  <div className="flex justify-between px-2.5 py-1.5 rounded bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                    <span>Mentor Proof</span>
                    <span className="font-bold text-cyan-600 dark:text-cyan-400">0.9x</span>
                  </div>
                  <div className="flex justify-between px-2.5 py-1.5 rounded bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                    <span>MCQ Assessed</span>
                    <span className="font-bold text-blue-600 dark:text-blue-400">0.75x</span>
                  </div>
                  <div className="flex justify-between px-2.5 py-1.5 rounded bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                    <span>Self-Declared</span>
                    <span className="font-bold text-[var(--verve-text-muted)]">0.0x</span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] space-y-1">
                <div className="flex justify-between items-center text-xs font-bold">
                  <span className="font-headline uppercase tracking-wider">Explainable Eligibility</span>
                  <span className="font-mono text-violet-600 dark:text-violet-400">Rule Graph</span>
                </div>
                <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">
                  Every drive check explains exact met and unmet rules in plain English, with direct T&amp;P appeal support.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <span className="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] border border-[var(--status-verified-border)]">
                  Verified
                </span>
                <span className="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-[var(--status-pending-bg)] text-[var(--status-pending-text)] border border-[var(--status-pending-border)]">
                  In Review
                </span>
                <span className="px-2.5 py-1 rounded text-[11px] font-mono font-bold bg-[var(--status-declared-bg)] text-[var(--status-declared-text)] border border-[var(--status-declared-border)]">
                  Needs Proof
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-[#070B19] text-slate-200 border border-cyan-500/30 flex items-center justify-between text-[11px] font-mono">
                <span>SHA-256 Hash-Chained Audit Ledger</span>
                <span className="text-cyan-300 font-bold">VERIFIED</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Real Evidence in Action — 3 Spectrum Visual Showcase Cards */}
      <section className="w-full border-y border-[var(--verve-border)] bg-[var(--verve-surface)]/75 backdrop-blur-sm py-14 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto grid md:grid-cols-3 gap-6">
          <div className="sharp-card border-t-4 border-t-emerald-500 p-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#070B19] text-slate-100 font-mono text-[11px] space-y-2 border border-emerald-500/30">
              <div className="flex justify-between text-emerald-300 font-bold">
                <span>LAB TELEMETRY</span>
                <span>1.0x TRUST</span>
              </div>
              <div className="text-slate-300">git commit -m "rate-limiter"</div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-4/5 bg-gradient-to-r from-emerald-400 to-cyan-400" />
              </div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-base">Direct Code Capture</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Telemetry is captured straight from institutional repositories and lab evaluations, preventing copy-paste claims.
              </p>
            </div>
          </div>

          <div className="sharp-card border-t-4 border-t-blue-600 p-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#070B19] text-slate-100 font-mono text-[11px] space-y-2 border border-cyan-500/30">
              <div className="flex justify-between text-cyan-300 font-bold">
                <span>FACULTY RUBRIC</span>
                <span>LV 4.5 / 5.0</span>
              </div>
              <div className="text-slate-300">Signed by Prof. P. Nair · SHA-256</div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-11/12 bg-gradient-to-r from-cyan-400 to-blue-500" />
              </div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-base">Standardized Faculty Scoring</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Professors grade using transparent criteria. Every rubric sign-off is cryptographically logged in the audit chain.
              </p>
            </div>
          </div>

          <div className="sharp-card border-t-4 border-t-fuchsia-500 p-5 space-y-4">
            <div className="p-4 rounded-xl bg-[#070B19] text-slate-100 font-mono text-[11px] space-y-2 border border-fuchsia-500/30">
              <div className="flex justify-between text-fuchsia-300 font-bold">
                <span>RECRUITER PORTAL</span>
                <span>92% MATCH</span>
              </div>
              <div className="text-slate-300">Verified Match + Proof Completeness</div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className="h-full w-10/12 bg-gradient-to-r from-violet-500 to-fuchsia-400" />
              </div>
            </div>
            <div>
              <h3 className="font-headline font-bold text-base">Bias-Free Corporate Hiring</h3>
              <p className="text-xs text-[var(--verve-text-muted)] mt-1 leading-relaxed">
                Recruiters filter by verified capabilities within authorized college tenants instead of keyword-stuffed PDFs.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. 4-Step Pipeline */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-14 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--verve-border)] pb-5">
          <div>
            <span className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400 uppercase tracking-widest">
              Workflow Simplicity
            </span>
            <h2 className="font-headline font-bold text-3xl mt-1">How It Works</h2>
          </div>
          <p className="text-sm text-[var(--verve-text-muted)] max-w-md">
            From code submission to verified campus offer in 4 transparent, auditable stages.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { num: "01", title: "Connect Work", desc: "Sync GitHub repos, lab work, and contest evidence directly into your tenant profile.", tag: "Git / IDE / Lab", border: "border-t-emerald-500", numColor: "text-emerald-600 dark:text-emerald-400" },
            { num: "02", title: "Verify Skills", desc: "Faculty review submissions against rubrics with tamper-evident SHA-256 sign-offs.", tag: "Signed Hash", border: "border-t-cyan-500", numColor: "text-cyan-600 dark:text-cyan-400" },
            { num: "03", title: "Fix Skill Gaps", desc: "Take 3-round mock drives to uncover weak topics and close eligibility cutoffs.", tag: "3-Round Arena", border: "border-t-blue-600", numColor: "text-blue-600 dark:text-blue-400" },
            { num: "04", title: "Fair Placements", desc: "Recruiters shortlist by verified match % with zero resume inflation or schedule clashes.", tag: "Merit Offer", border: "border-t-fuchsia-500", numColor: "text-fuchsia-600 dark:text-fuchsia-400" }
          ].map((step) => (
            <div key={step.num} className={`sharp-card border-t-4 ${step.border} p-5 flex flex-col justify-between space-y-5`}>
              <div className="space-y-2.5">
                <div className="font-mono text-2xl font-bold tracking-tight flex items-center justify-between">
                  <span className={step.numColor}>{step.num}</span>
                </div>
                <h3 className="font-headline font-bold text-base uppercase">{step.title}</h3>
                <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">{step.desc}</p>
              </div>
              <div className="pt-3 border-t border-[var(--verve-border)] font-mono text-[11px] font-bold flex justify-between">
                <span className="text-[var(--verve-text-muted)]">Stage</span>
                <span className={step.numColor}>{step.tag}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 4. Interactive 4-Role Switcher */}
      <section className="w-full border-y border-[var(--verve-border)] bg-[var(--verve-surface)]/75 backdrop-blur-sm py-14 px-4 sm:px-6 lg:px-10">
        <div className="max-w-7xl mx-auto space-y-6">
          <div>
            <span className="font-mono text-xs font-bold text-violet-600 dark:text-violet-400 uppercase tracking-widest">
              Tailored for Every Stakeholder
            </span>
            <h2 className="font-headline font-bold text-3xl mt-1">One Platform, Four Specialized Portals</h2>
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
                  className={`sharp-btn px-4 py-2.5 text-xs font-headline font-bold uppercase tracking-wider ${
                    active ? `bg-gradient-to-r ${item.grad} text-white` : "bg-[var(--verve-surface)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="sharp-card p-6 sm:p-8 grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="border-b border-[var(--verve-border)] pb-3">
                <span className="font-mono text-xs font-bold uppercase text-cyan-600 dark:text-cyan-400">
                  {currentRole.badge}
                </span>
                <h3 className="font-headline font-bold text-2xl mt-1">{currentRole.title}</h3>
              </div>
              <ul className="space-y-3 text-sm">
                {currentRole.bullets.map((b, idx) => (
                  <li key={b.title} className="flex items-start gap-3">
                    <span className={`w-6 h-6 rounded-md bg-gradient-to-r ${currentRole.grad} text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5`}>
                      {idx + 1}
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
                onClick={() => onNavigate(currentRole.ctaTarget.route, { role: currentRole.ctaTarget.role })}
                className={`sharp-btn px-5 py-2.5 bg-gradient-to-r ${currentRole.grad} text-white font-headline text-xs font-bold uppercase`}
              >
                {currentRole.ctaLabel} →
              </button>
            </div>

            <div className="lg:col-span-5 p-5 rounded-xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] space-y-4">
              <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                <span className="font-mono text-xs font-bold">{currentRole.panelTitle}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-gradient-to-r ${currentRole.grad} text-white`}>
                  {currentRole.panelTag}
                </span>
              </div>
              <div className="space-y-2 font-mono text-xs">
                {currentRole.rows.map((r) => (
                  <div key={r.left} className="flex justify-between items-center p-2.5 rounded-lg bg-[var(--verve-surface)] border border-[var(--verve-border)]">
                    <span>{r.left}</span>
                    <span className={r.highlight ? "font-bold text-cyan-600 dark:text-cyan-400" : "font-bold"}>
                      {r.right}
                    </span>
                  </div>
                ))}
              </div>
              <div className="text-[11px] font-mono text-[var(--verve-text-muted)] text-center pt-1">
                {currentRole.footerNote}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Dark Obsidian DPDP Sovereignty Banner + Footer */}
      <section className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-10 py-14">
        <div className="rounded-2xl bg-[#070B19] text-white p-7 sm:p-10 border border-cyan-500/35 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-3xl">
            <span className="font-mono text-xs font-bold uppercase tracking-wider text-cyan-300">
              Data Sovereignty Commitment
            </span>
            <h3 className="font-headline font-bold text-2xl sm:text-3xl leading-tight">
              Your code stays yours. Private by college. Compliant with India DPDP Act 2023.
            </h3>
            <div className="grid sm:grid-cols-3 gap-3 pt-2 text-xs text-slate-300">
              <div>● Zero third-party data brokering</div>
              <div>● Hermetic tenant college isolation</div>
              <div>● 1-click DPDP export &amp; erasure</div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("/privacy")}
            className="sharp-btn px-6 py-3.5 bg-white text-slate-900 font-headline font-bold text-xs uppercase tracking-wider shrink-0"
          >
            Read Full Privacy Promise →
          </button>
        </div>
      </section>

      <footer className="w-full border-t border-[var(--verve-border)] bg-[var(--verve-surface)] py-8 px-4 sm:px-6 lg:px-10 mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-xs text-[var(--verve-text-muted)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30 font-mono text-[11px] font-bold uppercase">
              DPDP Act 2023 Compliant
            </span>
            <span>Institutional Isolation Guarantee</span>
            <span>•</span>
            <span>VERVE Platform</span>
          </div>
          <div className="flex items-center gap-6 font-semibold">
            <button type="button" onClick={() => onNavigate("/privacy")} className="hover:text-[var(--verve-text)]">
              Privacy Policy
            </button>
            <button type="button" onClick={() => onNavigate("/terms")} className="hover:text-[var(--verve-text)]">
              Terms
            </button>
            <button type="button" onClick={() => onNavigate("/security")} className="hover:text-[var(--verve-text)]">
              Security
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
