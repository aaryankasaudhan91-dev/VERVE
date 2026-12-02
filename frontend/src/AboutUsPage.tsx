import React, { useEffect, useRef, useState } from "react";

interface AboutUsPageProps {
  onNavigate: (route: "/" | "/login" | "/register" | "/privacy" | "/terms" | "/security", registerType?: "student" | "college") => void;
}

interface StoryChapter {
  id: string;
  num: string;
  tag: string;
  title: string;
  subtitle: string;
  body: string;
  highlights: string[];
  accentBorder: string;
  badgeBg: string;
  textAccent: string;
  rotateY: number;
  rotateX: number;
  stageTitle: string;
  stageBadge: string;
  stageLayers: Array<{ label: string; detail: string; chipClass: string }>;
}

const CHAPTERS: StoryChapter[] = [
  {
    id: "problem",
    num: "01",
    tag: "THE PROBLEM WE SOLVE",
    title: "Paper resumes hide real engineering capability.",
    subtitle: "Campus hiring needed proof, not keyword-stuffed PDFs.",
    body: "Students build real software in labs, repositories, and assessments, yet traditional campus recruitment reduces years of work to unverified bullet points. VERVE replaces self-declared claims with structured, faculty-reviewed and telemetry-backed skill proof.",
    highlights: [
      "Self-declared claims carry 0.0x match weight until verified.",
      "Live coding and lab rubrics carry 0.9x–1.0x deterministic weight.",
      "Every eligibility check explains exact met and unmet rules."
    ],
    accentBorder: "border-t-4 border-t-emerald-600",
    badgeBg: "bg-emerald-600 text-white",
    textAccent: "text-emerald-700",
    rotateY: -8,
    rotateX: 4,
    stageTitle: "Proof Over Paper",
    stageBadge: "EVIDENCE WEIGHTS",
    stageLayers: [
      { label: "Live Coding Sandbox", detail: "1.0x Multiplier · Isolated Execution", chipClass: "bg-emerald-50 text-emerald-800 border-emerald-300" },
      { label: "Faculty Rubric Sign-Off", detail: "0.9x Multiplier · Audited Review", chipClass: "bg-sky-50 text-sky-800 border-sky-300" },
      { label: "Unverified PDF Claims", detail: "0.0x Multiplier · Zero Inflation", chipClass: "bg-slate-100 text-slate-700 border-slate-300" }
    ]
  },
  {
    id: "engine",
    num: "02",
    tag: "DETERMINISTIC CORE",
    title: "Transparent math instead of black-box scores.",
    subtitle: "Zero AI hallucinations on eligibility or shortlisting.",
    body: "High-stakes campus placements demand explainable rules. VERVE separates deterministic verification engines from optional guidance: rule-graph eligibility checks, two-part match scoring, confidence half-life decay, and prerequisite-ordered skill roadmaps.",
    highlights: [
      "Deterministic rule evaluation with plain-language fail reasons.",
      "Two-part match score: Verified Skill % + Proof Checked %.",
      "Student appeal workflow routed straight to college T&P officers."
    ],
    accentBorder: "border-t-4 border-t-sky-600",
    badgeBg: "bg-sky-600 text-white",
    textAccent: "text-sky-700",
    rotateY: 6,
    rotateX: -3,
    stageTitle: "Deterministic Core",
    stageBadge: "RULE ENGINE STACK",
    stageLayers: [
      { label: "Rule-Graph Eligibility", detail: "Exact CGPA, Branch & Floor Checks", chipClass: "bg-sky-50 text-sky-800 border-sky-300" },
      { label: "2-Part Weighted Match", detail: "Skill Depth + Proof Completeness", chipClass: "bg-indigo-50 text-indigo-800 border-indigo-300" },
      { label: "Half-Life Skill Decay", detail: "Time-Aware Confidence Refresh", chipClass: "bg-violet-50 text-violet-800 border-violet-300" }
    ]
  },
  {
    id: "security",
    num: "03",
    tag: "PRIVACY & SECURITY",
    title: "College-isolated by architecture, DPDP-ready by default.",
    subtitle: "Enforced in the database and server—never hidden in the UI.",
    body: "Each university operates inside a strict tenant boundary enforced with server-derived college context, Row-Level Security policies, mandatory MFA for privileged officers, short-lived signed file URLs, and a SHA-256 hash-chained audit ledger.",
    highlights: [
      "Tenant-isolated storage, sessions, and API boundaries.",
      "India DPDP Act 2023 consent log, data export, and right to erasure.",
      "Append-only audit logs and tamper-evident SHA-256 ledger."
    ],
    accentBorder: "border-t-4 border-t-violet-600",
    badgeBg: "bg-violet-600 text-white",
    textAccent: "text-violet-700",
    rotateY: -5,
    rotateX: -5,
    stageTitle: "Defense-in-Depth Vault",
    stageBadge: "DPDP 2023 + RLS",
    stageLayers: [
      { label: "PostgreSQL RLS Silos", detail: "Per-College Tenant Isolation", chipClass: "bg-violet-50 text-violet-800 border-violet-300" },
      { label: "MFA + Revocable Sessions", detail: "Immediate Suspension Enforcement", chipClass: "bg-rose-50 text-rose-800 border-rose-300" },
      { label: "SHA-256 Audit Chain", detail: "Tamper-Evident Institutional Log", chipClass: "bg-emerald-50 text-emerald-800 border-emerald-300" }
    ]
  },
  {
    id: "stakeholders",
    num: "04",
    tag: "ONE UNIFIED CAMPUS",
    title: "Dedicated workspaces for every campus stakeholder.",
    subtitle: "Distinct role boundaries, zero cross-role confusion.",
    body: "From students building verified portfolios to faculty evaluators grading against rubrics, T&P officers coordinating drives, and recruiters filtering by real engineering proof—every role gets a focused, color-coded portal.",
    highlights: [
      "Student (Emerald), T&P Officer (Sky), College Admin (Indigo).",
      "Faculty Evaluator (Amber), Recruiter (Violet), Super Admin (Rose).",
      "Human-in-the-loop authority on all final placement decisions."
    ],
    accentBorder: "border-t-4 border-t-amber-500",
    badgeBg: "bg-amber-600 text-white",
    textAccent: "text-amber-700",
    rotateY: 8,
    rotateX: 5,
    stageTitle: "6 Role Portals",
    stageBadge: "HUMAN-IN-THE-LOOP",
    stageLayers: [
      { label: "Student & Evaluator", detail: "Emerald Proof + Amber Rubric", chipClass: "bg-amber-50 text-amber-800 border-amber-300" },
      { label: "T&P & College Admin", detail: "Sky Drives + Indigo Governance", chipClass: "bg-sky-50 text-sky-800 border-sky-300" },
      { label: "Recruiter & Super Admin", detail: "Violet Hiring + Rose Audit", chipClass: "bg-violet-50 text-violet-800 border-violet-300" }
    ]
  }
];

export default function AboutUsPage({ onNavigate }: AboutUsPageProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [heroTilt, setHeroTilt] = useState({ rx: 3, ry: -5 });
  const sectionRefs = useRef<Array<HTMLElement | null>>([]);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100));
      setScrollProgress(pct);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const idx = Number(entry.target.getAttribute("data-chapter-index"));
            if (!Number.isNaN(idx)) {
              setActiveIndex(idx);
            }
          }
        });
      },
      { rootMargin: "-30% 0px -45% 0px", threshold: 0.1 }
    );

    sectionRefs.current.forEach((el) => {
      if (el) observer.observe(el);
    });
    return () => observer.disconnect();
  }, []);

  const activeChapter = CHAPTERS[activeIndex] || CHAPTERS[0];

  const handleHeroMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setHeroTilt({ rx: Number((-ny * 10).toFixed(2)), ry: Number((nx * 12).toFixed(2)) });
  };

  return (
    <div className="w-full relative pb-20">
      {/* Top Scroll Progress Rail */}
      <div className="sticky top-[57px] z-40 w-full bg-[var(--verve-surface)]/85 backdrop-blur-md border-b border-[var(--verve-border)]">
        <div
          className="h-1 bg-gradient-to-r from-emerald-500 via-sky-500 via-violet-500 to-amber-500 transition-all duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-mono font-bold text-[var(--verve-text-muted)]">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>ABOUT VERVE · CHAPTER {activeChapter.num} / 04</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CHAPTERS.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => sectionRefs.current[idx]?.scrollIntoView({ behavior: "smooth", block: "center" })}
                className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold border transition-all ${
                  idx === activeIndex
                    ? `${ch.badgeBg} border-transparent`
                    : "bg-[var(--verve-surface)] border-[var(--verve-border)] text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"
                }`}
              >
                {ch.num}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Hero 3D Interactive Stage */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12 pb-16 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-gradient-to-r from-emerald-50 via-sky-50 to-violet-50 border border-emerald-300/80 text-[11px] font-mono font-bold uppercase text-slate-800">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            VERVE · VERIFIED EMPLOYABILITY ENGINE
          </div>
          <h1 className="font-headline font-bold text-4xl sm:text-5xl leading-[1.08] tracking-tight">
            Built so every student is judged by{" "}
            <span className="bg-gradient-to-r from-emerald-100 via-sky-100 to-violet-100 border border-emerald-200 px-2 py-0.5 text-emerald-950 inline-block">
              what they can prove.
            </span>
          </h1>
          <p className="text-base sm:text-lg text-[var(--verve-text-muted)] leading-relaxed">
            Scroll through how VERVE unites students, faculty evaluators, placement cells, and recruiters on one tamper-evident, privacy-first campus hiring architecture.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => sectionRefs.current[0]?.scrollIntoView({ behavior: "smooth", block: "center" })}
              className="sharp-btn px-5 py-3 bg-emerald-600 text-white text-xs font-headline font-bold uppercase tracking-wider"
            >
              Start 3D Walkthrough ↓
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/register", "college")}
              className="sharp-btn px-5 py-3 bg-[var(--verve-surface)] text-xs font-headline font-bold uppercase tracking-wider"
            >
              Register College
            </button>
          </div>
        </div>

        {/* Interactive Mouse + Scroll 3D Layered Card Deck */}
        <div
          className="lg:col-span-6 verve-3d-stage"
          onMouseMove={handleHeroMouseMove}
          onMouseLeave={() => setHeroTilt({ rx: 3, ry: -5 })}
        >
          <div
            className="verve-3d-preserve relative p-6 sm:p-8 sharp-card border-t-4 border-t-emerald-600"
            style={{
              transform: `rotateX(${heroTilt.rx}deg) rotateY(${heroTilt.ry}deg)`
            }}
          >
            <div className="verve-3d-layer-1 flex items-center justify-between border-b border-[var(--verve-border)] pb-4 mb-5">
              <div className="flex items-center gap-3">
                <img
                  src="/verve-logo.svg"
                  alt="VERVE"
                  className="w-10 h-10 bg-[var(--verve-surface)] p-1 rounded-md border border-[var(--verve-border)]"
                />
                <div>
                  <div className="font-headline font-bold text-base">VERVE Architecture Stack</div>
                  <div className="font-mono text-[11px] text-[var(--verve-text-muted)]">Interactive 3D Layer Preview</div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-600 text-white font-mono text-[10px] font-bold">
                ZERO MOCK DATA
              </span>
            </div>

            <div className="space-y-3 verve-3d-layer-2">
              <div className="p-3.5 rounded-md border border-emerald-300 bg-emerald-50/80 flex items-center justify-between">
                <div>
                  <div className="font-headline font-bold text-sm text-emerald-950">Layer 1 · Evidence &amp; Sandboxed Code</div>
                  <div className="text-xs text-emerald-800">Verified skill submissions &amp; isolated Round-2 execution</div>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-700">1.0x</span>
              </div>
              <div className="p-3.5 rounded-md border border-sky-300 bg-sky-50/80 flex items-center justify-between">
                <div>
                  <div className="font-headline font-bold text-sm text-sky-950">Layer 2 · Deterministic Rule Engine</div>
                  <div className="text-xs text-sky-800">Plain-English eligibility, floors &amp; appeal routing</div>
                </div>
                <span className="font-mono text-xs font-bold text-sky-700">0 AI Bias</span>
              </div>
              <div className="p-3.5 rounded-md border border-violet-300 bg-violet-50/80 flex items-center justify-between">
                <div>
                  <div className="font-headline font-bold text-sm text-violet-950">Layer 3 · RLS Silos &amp; SHA-256 Ledger</div>
                  <div className="text-xs text-violet-800">College-isolated tenants + DPDP Act 2023 compliance</div>
                </div>
                <span className="font-mono text-xs font-bold text-violet-700">Audited</span>
              </div>
            </div>

            <div className="verve-3d-layer-3 mt-5 pt-4 border-t border-[var(--verve-border)] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--verve-text-muted)]">
              <span>Move pointer or scroll below to inspect each layer</span>
              <span className="font-bold text-amber-700">3D Depth Active</span>
            </div>
          </div>
        </div>
      </section>

      {/* Scrollytelling Split Stage */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 grid lg:grid-cols-12 gap-10 items-start">
        {/* Left: Scrolling Story Chapters */}
        <div className="lg:col-span-6 space-y-12">
          {CHAPTERS.map((ch, idx) => {
            const isActive = idx === activeIndex;
            return (
              <article
                key={ch.id}
                data-chapter-index={idx}
                ref={(el) => {
                  sectionRefs.current[idx] = el;
                }}
                onClick={() => setActiveIndex(idx)}
                className={`sharp-card ${ch.accentBorder} p-6 sm:p-8 space-y-4 cursor-pointer transition-all duration-300 ${
                  isActive ? "scale-[1.01] opacity-100" : "opacity-75 hover:opacity-100"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-1 rounded-md font-mono text-[11px] font-bold uppercase ${ch.badgeBg}`}>
                    Chapter {ch.num} · {ch.tag}
                  </span>
                  <span className={`font-mono text-xs font-bold ${ch.textAccent}`}>
                    {isActive ? "Active View" : "Scroll / Click"}
                  </span>
                </div>
                <h2 className="font-headline font-bold text-2xl sm:text-3xl leading-tight">{ch.title}</h2>
                <p className={`text-sm font-semibold ${ch.textAccent}`}>{ch.subtitle}</p>
                <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{ch.body}</p>
                <ul className="space-y-2 pt-2">
                  {ch.highlights.map((h) => (
                    <li key={h} className="text-xs p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-medium">
                      {h}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>

        {/* Right: Sticky 3D Transforming Architecture Visual */}
        <div className="lg:col-span-6 lg:sticky lg:top-32 verve-3d-stage">
          <div
            className={`verve-3d-preserve sharp-card ${activeChapter.accentBorder} p-6 sm:p-8 space-y-6`}
            style={{
              transform: `rotateY(${activeChapter.rotateY}deg) rotateX(${activeChapter.rotateX}deg)`
            }}
          >
            <div className="verve-3d-layer-1 flex items-center justify-between border-b border-[var(--verve-border)] pb-4">
              <div>
                <div className={`font-mono text-xs font-bold uppercase ${activeChapter.textAccent}`}>
                  Stage {activeChapter.num} · {activeChapter.stageBadge}
                </div>
                <h3 className="font-headline font-bold text-2xl mt-1">{activeChapter.stageTitle}</h3>
              </div>
              <span className={`w-10 h-10 rounded-md flex items-center justify-center font-mono font-bold text-sm ${activeChapter.badgeBg}`}>
                {activeChapter.num}
              </span>
            </div>

            <div className="space-y-3 verve-3d-layer-2">
              {activeChapter.stageLayers.map((layer, layerIdx) => (
                <div
                  key={layer.label}
                  className={`p-4 rounded-md border border-b-[3px] flex items-center justify-between gap-3 transition-all duration-300 ${layer.chipClass}`}
                  style={{
                    transform: `translateZ(${(3 - layerIdx) * 8}px)`
                  }}
                >
                  <div>
                    <div className="font-headline font-bold text-sm">{layer.label}</div>
                    <div className="text-xs opacity-90 mt-0.5">{layer.detail}</div>
                  </div>
                  <span className="font-mono text-[11px] font-bold shrink-0">L{layerIdx + 1}</span>
                </div>
              ))}
            </div>

            <div className="verve-3d-layer-3 pt-4 border-t border-[var(--verve-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate("/privacy")}
                  className="underline font-bold text-emerald-700"
                >
                  Privacy Policy
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/terms")}
                  className="underline font-bold text-sky-700"
                >
                  Terms
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate("/security")}
                  className="underline font-bold text-violet-700"
                >
                  Security
                </button>
              </div>
              <span className="font-mono text-[11px] text-[var(--verve-text-muted)]">
                Scroll Progress: {Math.round(scrollProgress)}%
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-12">
        <div className="sharp-card border-t-4 border-t-emerald-600 bg-gradient-to-r from-emerald-50/70 via-white to-sky-50/70 p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="font-mono text-xs font-bold uppercase text-emerald-700">Ready to Get Started</div>
            <h2 className="font-headline font-bold text-2xl sm:text-3xl">
              Bring evidence-backed hiring to your campus.
            </h2>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Onboard your institution in minutes or join as a student, faculty evaluator, or corporate recruiter.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onNavigate("/register", "college")}
              className="sharp-btn px-5 py-3 bg-sky-600 text-white text-xs font-headline font-bold uppercase"
            >
              Register College →
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/register", "student")}
              className="sharp-btn px-5 py-3 bg-emerald-600 text-white text-xs font-headline font-bold uppercase"
            >
              Join as Student
            </button>
            <button
              type="button"
              onClick={() => onNavigate("/login")}
              className="sharp-btn px-5 py-3 bg-[var(--verve-surface)] text-xs font-headline font-bold uppercase"
            >
              Sign In
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
