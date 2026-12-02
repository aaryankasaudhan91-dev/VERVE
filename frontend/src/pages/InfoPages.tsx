import React, { useState } from "react";
import { PortalRoute } from "../types";

interface InfoPagesProps {
  route: "/privacy" | "/terms" | "/security";
  onNavigate: (route: PortalRoute) => void;
}

export const InfoPages: React.FC<InfoPagesProps> = ({ route, onNavigate }) => {
  const [simGh, setSimGh] = useState(true);
  const [simLc, setSimLc] = useState(false);

  const switcher = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button type="button" onClick={() => onNavigate("/")} className="sharp-btn px-4 py-2 text-xs font-bold bg-[var(--verve-surface)]">
        ← Home
      </button>
      <div className="flex gap-1.5 p-1 rounded-full bg-[var(--verve-surface)] border border-[var(--verve-border)]">
        {[
          { r: "/privacy" as const, label: "Privacy Flow", grad: "from-emerald-400 to-cyan-500 text-slate-950" },
          { r: "/terms" as const, label: "Terms Magazine", grad: "from-blue-600 to-indigo-600 text-white" },
          { r: "/security" as const, label: "Security Matrix", grad: "from-violet-600 to-fuchsia-500 text-white" }
        ].map((t) => (
          <button
            key={t.r}
            type="button"
            onClick={() => onNavigate(t.r)}
            className={`px-4 py-1.5 rounded-full text-xs font-headline font-bold transition-all ${
              route === t.r ? `bg-gradient-to-r ${t.grad} shadow` : "text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );

  /* LAYOUT 1: /privacy — Interactive Data Flow + Consent Simulator */
  if (route === "/privacy") {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7 w-full">
        {switcher}

        <div className="prism-glass p-7 sm:p-9 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
              INDIA DPDP ACT 2023 • DATA FLOW ARCHITECTURE
            </span>
            <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400 font-bold">Zero Brokering</span>
          </div>

          <h1 className="font-headline font-extrabold text-3xl sm:text-4xl">
            How Your Data Moves Inside <span className="prism-gradient-text">VERVE</span>
          </h1>

          {/* 3-Node Connected Flow Diagram */}
          <div className="grid md:grid-cols-3 gap-4 items-center">
            <div className="p-5 rounded-2xl bg-[#060918] text-white border border-emerald-400/40 space-y-2">
              <div className="font-mono text-[10px] text-emerald-300 font-bold">NODE 01 • SOURCE</div>
              <div className="font-headline font-bold text-base">Your Code &amp; Projects</div>
              <p className="text-xs text-slate-300">GitHub commits and lab submissions stay under your explicit consent toggle.</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#060918] text-white border border-cyan-400/40 space-y-2">
              <div className="font-mono text-[10px] text-cyan-300 font-bold">NODE 02 • GUARDRAIL</div>
              <div className="font-headline font-bold text-base">Read-Only Verification</div>
              <p className="text-xs text-slate-300">No write scopes, no keystroke logging, and instant 1-click revocation anytime.</p>
            </div>
            <div className="p-5 rounded-2xl bg-[#060918] text-white border border-blue-500/40 space-y-2">
              <div className="font-mono text-[10px] text-blue-300 font-bold">NODE 03 • STORAGE</div>
              <div className="font-headline font-bold text-base">Isolated College Silo</div>
              <p className="text-xs text-slate-300">Row-level isolation guarantees zero cross-college mixing or unauthorized sharing.</p>
            </div>
          </div>
        </div>

        {/* Interactive Consent Simulator + Matrix */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 prism-neon-card p-6 space-y-4">
            <div className="font-mono text-xs font-bold uppercase text-cyan-600 dark:text-cyan-400">
              Interactive Consent Preview
            </div>
            <p className="text-xs text-[var(--verve-text-muted)]">
              In your Student Studio, you control each external evidence connector independently:
            </p>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setSimGh((v) => !v)}
                className="w-full p-3.5 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs font-bold"
              >
                <span>GitHub Read-Only Evidence</span>
                <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] ${simGh ? "bg-emerald-500 text-slate-950" : "bg-slate-500/30"}`}>
                  {simGh ? "GRANTED" : "REVOKED"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSimLc((v) => !v)}
                className="w-full p-3.5 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs font-bold"
              >
                <span>LeetCode Contest Telemetry</span>
                <span className={`px-2.5 py-0.5 rounded-full font-mono text-[10px] ${simLc ? "bg-emerald-500 text-slate-950" : "bg-slate-500/30"}`}>
                  {simLc ? "GRANTED" : "REVOKED"}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 prism-glass p-6 space-y-3">
            <div className="font-mono text-xs font-bold uppercase text-emerald-600 dark:text-emerald-400">
              Portability &amp; Erasure Rights
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--status-verified-bg)] border border-[var(--status-verified-border)] text-xs">
              <div className="font-bold text-[var(--status-verified-text)]">✓ Full JSON Portability Export</div>
              <p className="text-[var(--verve-text-muted)] mt-1">Download all verified skill records and consent logs in one click.</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-[var(--status-disputed-bg)] border border-[var(--status-disputed-border)] text-xs">
              <div className="font-bold text-[var(--status-disputed-text)]">✓ Permanent Account Erasure</div>
              <p className="text-[var(--verve-text-muted)] mt-1">Anonymizes personal identifiers and revokes active tokens immediately.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* LAYOUT 2: /terms — Editorial 2-Column Magazine Charter */
  if (route === "/terms") {
    const clauses = [
      { n: "01", tag: "Students", title: "Authentic Skill Evidence", body: "Submissions, project repositories, and lab evaluations must represent original engineering work. Tampered metrics invalidate verification status." },
      { n: "02", tag: "Faculty & T&P", title: "Human-in-the-Loop Decisions", body: "Automated checks explain rules in plain English. Final academic exceptions and placement appeals always remain with human T&P officers." },
      { n: "03", tag: "Campus Fairness", title: "Transparent Appeal Rights", body: "Students marked ineligible for a drive see the exact unmet rule and can submit a formal review appeal directly to their placement cell." },
      { n: "04", tag: "Recruiters", title: "Merit-First Discovery", body: "Recruiters shortlist candidates using verified skill proofs and completeness ratios within authorized college tenants." }
    ];

    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7 w-full">
        {switcher}

        <div className="border-b-2 border-[var(--verve-border)] pb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="font-mono text-xs font-bold uppercase tracking-widest text-blue-600 dark:text-blue-400">
              VERVE CHARTER • EDITION 2.4
            </span>
            <h1 className="font-headline font-extrabold text-4xl sm:text-5xl mt-1">Platform Terms &amp; Rules</h1>
          </div>
          <div className="px-4 py-2 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-mono text-xs font-bold">
            Human Authority Always Prevails
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {clauses.map((c) => (
            <article key={c.n} className="prism-glass p-6 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-headline font-extrabold text-4xl prism-gradient-text">{c.n}</span>
                <span className="px-3 py-1 rounded-full text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                  {c.tag}
                </span>
              </div>
              <h2 className="font-headline font-bold text-xl">{c.title}</h2>
              <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{c.body}</p>
            </article>
          ))}
        </div>
      </div>
    );
  }

  /* LAYOUT 3: /security — Dark Obsidian Concentric Defense Matrix */
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-7 w-full">
      {switcher}

      <div className="rounded-3xl bg-[#040714] text-white p-7 sm:p-10 border border-fuchsia-500/40 shadow-2xl space-y-8 relative overflow-hidden">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40">
              CRYPTOGRAPHIC SECURITY MATRIX
            </span>
            <h1 className="font-headline font-extrabold text-3xl sm:text-4xl">Zero-Trust Tenant &amp; Ledger Defense</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Every institution operates behind row-level tenant checks, mandatory 6-digit MFA for privileged accounts, and an append-only SHA-256 hash chain.
            </p>
          </div>

          {/* Concentric Defense SVG Emblem */}
          <div className="lg:col-span-5 flex justify-center">
            <svg viewBox="0 0 200 200" className="w-44 h-44">
              <circle cx="100" cy="100" r="88" fill="none" stroke="rgba(232,121,249,0.35)" strokeWidth="2" strokeDasharray="6 6" />
              <circle cx="100" cy="100" r="64" fill="none" stroke="rgba(124,58,237,0.55)" strokeWidth="2.5" />
              <circle cx="100" cy="100" r="40" fill="none" stroke="rgba(0,229,255,0.8)" strokeWidth="3" />
              <text x="100" y="96" textAnchor="middle" fill="#00E5FF" fontSize="13" fontWeight="bold" fontFamily="monospace">SHA-256</text>
              <text x="100" y="114" textAnchor="middle" fill="#E879F9" fontSize="10" fontFamily="monospace">VERIFIED</text>
            </svg>
          </div>
        </div>

        <div className="grid md:grid-cols-3 gap-4">
          <div className="p-5 rounded-2xl bg-white/5 border border-cyan-400/35 space-y-1.5">
            <div className="font-mono text-[11px] text-cyan-300 font-bold">RING 01 • MFA PERIMETER</div>
            <div className="font-headline font-bold">6-Digit OTP + Session Revoke</div>
            <p className="text-xs text-slate-300">Suspending a tenant invalidates active sessions immediately.</p>
          </div>
          <div className="p-5 rounded-2xl bg-white/5 border border-violet-400/35 space-y-1.5">
            <div className="font-mono text-[11px] text-violet-300 font-bold">RING 02 • ROW ISOLATION</div>
            <div className="font-headline font-bold">Cross-College Fail-Closed</div>
            <p className="text-xs text-slate-300">Queries bind strictly to server-derived college tenant IDs.</p>
          </div>
          <div className="p-5 rounded-2xl bg-white/5 border border-fuchsia-400/35 space-y-1.5">
            <div className="font-mono text-[11px] text-fuchsia-300 font-bold">RING 03 • HASH LEDGER</div>
            <div className="font-headline font-bold">Chained Audit Records</div>
            <p className="text-xs text-slate-300">Tampering any historical block breaks chain verification.</p>
          </div>
        </div>
      </div>
    </div>
  );
};
