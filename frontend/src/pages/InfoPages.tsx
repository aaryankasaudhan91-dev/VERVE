import React, { useState } from "react";
import { PortalRoute } from "../types";

interface InfoPagesProps {
  route: "/privacy" | "/terms" | "/security";
  onNavigate: (route: PortalRoute) => void;
}

const PRIVACY_ACCORDIONS = [
  {
    id: "consent",
    title: "1. Granular Read-Only Consent",
    pill: "Revocable Anytime",
    body: "Students explicitly choose whether to connect GitHub or LeetCode evidence. You can pause, enable, or revoke connector access with a single click from your Student Readiness Hub."
  },
  {
    id: "silos",
    title: "2. College-Isolated Data Silos",
    pill: "Zero Cross-Tenant Leaks",
    body: "Each institution operates in its own isolated tenant boundary enforced at the database layer. Student portfolios, academic records, and placement drives are never mixed across colleges."
  },
  {
    id: "erasure",
    title: "3. Right to Erasure & Portability",
    pill: "DPDP Act 2023",
    body: "Students and institutions can download a full JSON portability archive or trigger account erasure with verifiable deletion confirmation in the compliance log."
  }
];

const TERMS_CLAUSES = [
  {
    id: "evidence",
    stakeholder: "Students",
    title: "1. Authentic Skill Evidence",
    body: "Submissions, project repositories, and lab evaluations must represent original work. Fabricated metrics or tampered records immediately invalidate verification status."
  },
  {
    id: "hitl",
    stakeholder: "Faculty & T&P",
    title: "2. Human-in-the-Loop Decisions",
    body: "Automated eligibility and skill checks provide plain-English explanations. Final academic exceptions and placement appeals are always reviewed and signed off by T&P officers or faculty."
  },
  {
    id: "appeals",
    stakeholder: "All Campuses",
    title: "3. Student Appeal Rights",
    body: "Any student marked ineligible for a campus drive sees exact unmet criteria and may submit a formal review request directly to their college placement cell."
  },
  {
    id: "fairness",
    stakeholder: "Recruiters",
    title: "4. Merit-Only Discovery",
    body: "Recruiters filter candidates by verified skills and evidence completeness within authorized college tenants—never by opaque black-box scores."
  }
];

export const InfoPages: React.FC<InfoPagesProps> = ({ route, onNavigate }) => {
  const [openAcc, setOpenAcc] = useState<string>("consent");

  const headerNav = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <button
        type="button"
        onClick={() => onNavigate("/")}
        className="sharp-btn px-3.5 py-2 text-xs font-bold bg-[var(--verve-surface)]"
      >
        ← Back to Home
      </button>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onNavigate("/privacy")}
          className={`sharp-btn px-3.5 py-2 text-xs font-bold ${
            route === "/privacy" ? "bg-gradient-to-r from-emerald-500 to-cyan-500 text-white" : "bg-[var(--verve-surface)]"
          }`}
        >
          Privacy Vault
        </button>
        <button
          type="button"
          onClick={() => onNavigate("/terms")}
          className={`sharp-btn px-3.5 py-2 text-xs font-bold ${
            route === "/terms" ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white" : "bg-[var(--verve-surface)]"
          }`}
        >
          Terms Charter
        </button>
        <button
          type="button"
          onClick={() => onNavigate("/security")}
          className={`sharp-btn px-3.5 py-2 text-xs font-bold ${
            route === "/security" ? "bg-gradient-to-r from-violet-600 to-fuchsia-500 text-white" : "bg-[var(--verve-surface)]"
          }`}
        >
          Security Stack
        </button>
      </div>
    </div>
  );

  /* LAYOUT 1: /privacy — Mint-Cyan DPDP Vault with Consent Matrix & Accordions */
  if (route === "/privacy") {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8 w-full">
        {headerNav}

        <div className="prism-frame-card p-6 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
              INDIA DPDP ACT 2023 · SOVEREIGN CONSENT VAULT
            </span>
            <span className="font-mono text-xs text-cyan-600 dark:text-cyan-400 font-bold">ap-south-1 (Mumbai)</span>
          </div>
          <h1 className="font-headline font-bold text-3xl sm:text-4xl">Privacy Policy &amp; Data Consent</h1>
          <p className="text-sm text-[var(--verve-text-muted)] max-w-3xl leading-relaxed">
            Your code, academic records, and personal data stay strictly inside your college silo. Nothing is sold, brokered, or trained on without explicit, revocable consent.
          </p>
        </div>

        {/* 3-Pillar Visual Strip */}
        <div className="grid md:grid-cols-3 gap-4">
          <div className="sharp-card border-t-4 border-t-emerald-500 p-5 space-y-2">
            <div className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">PILLAR 01</div>
            <div className="font-headline font-bold text-base">Read-Only Connectors</div>
            <p className="text-xs text-[var(--verve-text-muted)]">GitHub &amp; LeetCode tokens never request write permissions.</p>
          </div>
          <div className="sharp-card border-t-4 border-t-cyan-500 p-5 space-y-2">
            <div className="font-mono text-xs font-bold text-cyan-600 dark:text-cyan-400">PILLAR 02</div>
            <div className="font-headline font-bold text-base">Hermetic College Silos</div>
            <p className="text-xs text-[var(--verve-text-muted)]">Row-level isolation separates every institution’s student roster.</p>
          </div>
          <div className="sharp-card border-t-4 border-t-blue-600 p-5 space-y-2">
            <div className="font-mono text-xs font-bold text-blue-600 dark:text-blue-400">PILLAR 03</div>
            <div className="font-headline font-bold text-base">1-Click Erasure &amp; Export</div>
            <p className="text-xs text-[var(--verve-text-muted)]">Export your full JSON record or erase your account anytime.</p>
          </div>
        </div>

        {/* Interactive Accordions + Side-by-Side Comparison Matrix */}
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-3">
            <h2 className="font-headline font-bold text-lg">Plain-English Consent Controls</h2>
            {PRIVACY_ACCORDIONS.map((item) => {
              const open = openAcc === item.id;
              return (
                <div key={item.id} className="sharp-card overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenAcc(open ? "" : item.id)}
                    className="w-full p-4 flex items-center justify-between text-left gap-3 hover:bg-[var(--verve-surface-elevated)] transition-colors"
                  >
                    <span className="font-headline font-bold text-sm">{item.title}</span>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30 shrink-0">
                      {item.pill}
                    </span>
                  </button>
                  {open && (
                    <div className="px-4 pb-4 pt-1 text-xs text-[var(--verve-text-muted)] leading-relaxed border-t border-[var(--verve-border)]">
                      {item.body}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-5 sharp-card p-5 space-y-4 border-l-4 border-l-emerald-500">
            <div className="font-mono text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
              Data Collection Matrix
            </div>
            <div className="space-y-2 text-xs">
              <div className="p-3 rounded-lg bg-[var(--status-verified-bg)] border border-[var(--status-verified-border)]">
                <div className="font-bold text-[var(--status-verified-text)] mb-1">What VERVE Stores</div>
                <p className="text-[var(--verve-text-muted)]">Verified project links, faculty rubric scores, consent timestamps, and institutional academic eligibility.</p>
              </div>
              <div className="p-3 rounded-lg bg-[var(--status-disputed-bg)] border border-[var(--status-disputed-border)]">
                <div className="font-bold text-[var(--status-disputed-text)] mb-1">What VERVE Never Touches</div>
                <p className="text-[var(--verve-text-muted)]">Zero behavioral keystroke spying, zero ad tracking, zero third-party data brokering, zero minor profiling.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* LAYOUT 2: /terms — Cobalt-Indigo Sticky TOC Rail + Stakeholder Rulebook Charter */
  if (route === "/terms") {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8 w-full">
        {headerNav}

        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Left Sticky TOC Rail */}
          <aside className="lg:col-span-4 sharp-card border-t-4 border-t-blue-600 p-6 space-y-4 lg:sticky lg:top-20">
            <span className="inline-block px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-blue-600/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
              PLATFORM CHARTER v2.4
            </span>
            <h1 className="font-headline font-bold text-2xl">Terms of Service</h1>
            <p className="text-xs text-[var(--verve-text-muted)] leading-relaxed">
              Clear, fair rules for students, colleges, faculty evaluators, and visiting recruiters.
            </p>
            <nav className="space-y-1.5 pt-2 border-t border-[var(--verve-border)]">
              {TERMS_CLAUSES.map((c) => (
                <a
                  key={c.id}
                  href={`#clause-${c.id}`}
                  className="block px-3 py-2 rounded-lg text-xs font-semibold hover:bg-[var(--verve-surface-elevated)] border border-transparent hover:border-[var(--verve-border)] transition-colors"
                >
                  {c.title}
                </a>
              ))}
            </nav>
            <div className="p-3.5 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white text-xs space-y-1">
              <div className="font-mono text-[10px] uppercase opacity-80 font-bold">Human Authority Guarantee</div>
              <p className="leading-relaxed">
                AI never auto-rejects a student. All eligibility overrides and academic appeals belong to human T&amp;P officers.
              </p>
            </div>
          </aside>

          {/* Right Clause Cards */}
          <div className="lg:col-span-8 space-y-4">
            {TERMS_CLAUSES.map((c) => (
              <section
                id={`clause-${c.id}`}
                key={c.id}
                className="sharp-card p-6 space-y-2.5 border-l-4 border-l-blue-600"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline font-bold text-lg">{c.title}</h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-500/15 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                    {c.stakeholder}
                  </span>
                </div>
                <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{c.body}</p>
              </section>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* LAYOUT 3: /security — Dark Obsidian Violet-Magenta Cryptographic Stack */
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8 w-full">
      {headerNav}

      <div className="rounded-2xl bg-[#070B19] text-white p-7 sm:p-10 border border-fuchsia-500/35 shadow-2xl space-y-8 relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 right-0 w-96 h-96 rounded-full opacity-20 blur-3xl"
          style={{ background: "radial-gradient(circle, #E879F9, transparent 70%)" }}
        />
        <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div className="space-y-2 max-w-2xl">
            <span className="px-3 py-1 rounded-full text-[11px] font-mono font-bold bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/40">
              CRYPTOGRAPHIC INTEGRITY · ZERO BROKERING
            </span>
            <h1 className="font-headline font-bold text-3xl sm:text-4xl">Security Architecture</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Built with row-level tenant isolation, 6-digit MFA for privileged officers, and an append-only SHA-256 chained audit ledger.
            </p>
          </div>
          <div className="px-4 py-3 rounded-xl bg-white/5 border border-cyan-400/30 font-mono text-xs space-y-1">
            <div className="text-cyan-300 font-bold">CHAIN INTEGRITY: VERIFIED</div>
            <div className="text-slate-400">SHA-256 · HMAC · RLS</div>
          </div>
        </div>

        {/* 3-Layer Defense Stack */}
        <div className="relative grid md:grid-cols-3 gap-4">
          <div className="p-5 rounded-xl bg-white/5 border border-cyan-400/30 space-y-2">
            <div className="font-mono text-[11px] text-cyan-300 font-bold">LAYER 01 · PERIMETER</div>
            <div className="font-headline font-bold text-base">6-Digit MFA &amp; Session Revocation</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              T&amp;P Officers, College Admins, and Super Admins must complete 2-step MFA. Suspending a tenant revokes active tokens immediately.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white/5 border border-violet-400/30 space-y-2">
            <div className="font-mono text-[11px] text-violet-300 font-bold">LAYER 02 · ISOLATION</div>
            <div className="font-headline font-bold text-base">Row-Level Tenant Silos</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Every query checks institutional tenant ownership so cross-college reads or mutations fail closed by default.
            </p>
          </div>
          <div className="p-5 rounded-xl bg-white/5 border border-fuchsia-400/30 space-y-2">
            <div className="font-mono text-[11px] text-fuchsia-300 font-bold">LAYER 03 · IMMUTABILITY</div>
            <div className="font-headline font-bold text-base">SHA-256 Hash-Chained Ledger</div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Faculty rubric verdicts, HITL approvals, and drive sign-offs are chained cryptographically so tampering is instantly flagged.
            </p>
          </div>
        </div>

        {/* Visual Hash Chain Strip */}
        <div className="relative p-4 rounded-xl bg-black/40 border border-white/10">
          <div className="font-mono text-[11px] text-slate-400 mb-3 uppercase tracking-wider">
            Sample Tamper-Evident Block Linkage
          </div>
          <div className="grid sm:grid-cols-3 gap-3 font-mono text-[11px]">
            <div className="p-3 rounded-lg bg-[#0D132B] border border-cyan-500/40">
              <div className="text-cyan-300 font-bold">BLOCK #01 · GENESIS</div>
              <div className="text-slate-400 truncate">hash: 8f2a9c...41e0</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0D132B] border border-violet-500/40">
              <div className="text-violet-300 font-bold">BLOCK #02 · RUBRIC_SIGN</div>
              <div className="text-slate-400 truncate">prev: 8f2a9c... → 3c7d1a...</div>
            </div>
            <div className="p-3 rounded-lg bg-[#0D132B] border border-fuchsia-500/40">
              <div className="text-fuchsia-300 font-bold">BLOCK #03 · HITL_APPROVE</div>
              <div className="text-slate-400 truncate">prev: 3c7d1a... → 9e4b22...</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
