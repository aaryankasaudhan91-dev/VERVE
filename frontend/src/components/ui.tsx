import React, { useEffect, useState } from "react";

const STATUS: Record<string, [string, string]> = {
  VERIFIED: ["Verified", "verified"],
  ASSESSED: ["Assessed", "assessed"],
  EVIDENCE_SUBMITTED: ["In review", "pending"],
  NEEDS_MORE_EVIDENCE: ["Needs more proof", "expired"],
  CLAIMED: ["Claimed", "declared"],
  DECLARED: ["Claimed", "declared"],
  EXPIRED: ["Expired", "expired"],
  DISPUTED: ["Disputed", "disputed"],
  PUBLISHED: ["Published", "verified"],
  PENDING_TP_APPROVAL: ["Awaiting T&P", "pending"],
  REJECTED: ["Rejected", "disputed"],
  PENDING: ["Pending", "pending"],
  APPROVED: ["Approved", "verified"],
  DISMISSED: ["Dismissed", "declared"],
  ELIGIBLE: ["Eligible", "declared"],
  APPLIED: ["Applied", "assessed"],
  SHORTLISTED: ["Shortlisted", "assessed"],
  INTERVIEWING: ["Interviewing", "assessed"],
  OFFERED: ["Offered", "verified"],
  DECLINED: ["Declined", "disputed"],
  ACTIVE: ["Active", "verified"],
  REVIEW_REQUIRED: ["Needs review", "pending"],
  SUSPENDED: ["Suspended", "disputed"],
  REVOKED: ["Revoked", "disputed"],
  PENDING_VERIFICATION: ["Awaiting approval", "pending"],
  PENDING_ADMIN_APPROVAL: ["Awaiting approval", "pending"],
  DISABLED: ["Disabled", "declared"],
  PENDING_REVIEW: ["Not reviewed", "pending"],
  REVIEWED_CLEARED: ["Cleared", "verified"],
  REVIEWED_FLAGGED: ["Flagged", "disputed"],
  RETAKE_ALLOWED: ["Retake allowed", "assessed"],
  CLEAN_LOW_RISK: ["No warnings", "verified"],
  ELEVATED_RISK_WARNING: ["Has warnings", "pending"],
  HIGH_PRIORITY_MANUAL_REVIEW: ["Needs review", "disputed"],
  IN_PROGRESS: ["In progress", "pending"],
  COMPLETED: ["Submitted", "verified"],
  VOLUNTARY_EXIT: ["Ended early", "declared"],
  AUTO_SUBMITTED_VIOLATION_LIMIT: ["Stopped after 3 warnings", "disputed"]
};

const EVIDENCE: Record<string, string> = {
  LIVE_CODING: "Live coding",
  MENTOR_ATTESTED: "Mentor attested",
  GITHUB_COMMITS: "Project work",
  LAB_SUBMISSION: "Lab submission",
  COMPETITION_CERTIFICATE: "Certificate",
  MCQ_ASSESSED: "Assessment",
  SELF_DECLARED: "Self declared",
  DECLARED: "Self declared"
};

export const isProven = (s: { status: string }) => s.status === "VERIFIED" || s.status === "ASSESSED";

export const evidenceLabel = (tier: string) => EVIDENCE[tier] || tier;

export const statusLabel = (status: string) => STATUS[status]?.[0] || status;

export const StatusPill: React.FC<{ status: string }> = ({ status }) => (
  <span className={`pill pill-${STATUS[status]?.[1] || "declared"}`}>{statusLabel(status)}</span>
);

export const Meter: React.FC<{ value: number; label: string }> = ({ value, label }) => (
  <div className="meter" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
    <span style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
  </div>
);

/** Five slanted steps, matching the frame in the VERVE logo. */
export const SkillLevel: React.FC<{ level: number; proven: boolean }> = ({ level, proven }) => (
  <div
    className="level"
    role="img"
    aria-label={`Level ${level} of 5`}
    style={{ "--level-on": proven ? "#10b981" : "#9aa1bd" } as React.CSSProperties}
  >
    {[1, 2, 3, 4, 5].map((n) => <i key={n} className={level >= n - 0.25 ? "on" : ""} />)}
  </div>
);

const TONES = ["bg-[#1d4ed8]", "bg-[#047857]", "bg-[#6d28d9]", "bg-[#0e7490]", "bg-[#17153b]"];

export const Avatar: React.FC<{ name: string; className?: string }> = ({ name, className = "w-10 h-10 text-sm" }) => {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(" ").filter(Boolean);
  const initials = ((words[0]?.[0] || "") + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
  const tone = TONES[[...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % TONES.length];
  return (
    <span aria-hidden="true" className={`${tone} ${className} text-white font-bold rounded-xl inline-flex items-center justify-center shrink-0`}>
      {initials || "?"}
    </span>
  );
};

/** One panel of figures, split by hairlines. */
export const Figures: React.FC<{ items: Array<{ label: string; value: React.ReactNode; note?: string }> }> = ({ items }) => (
  <dl className="tile !p-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 ruled-cols">
    {items.map((it) => (
      <div key={it.label} className="px-4 py-3.5 flex flex-col gap-2">
        <dt className="text-sm text-[var(--verve-text-muted)]">{it.label}</dt>
        <dd>
          <div className="figure !text-4xl">{it.value}</div>
          <div className="text-xs text-[var(--verve-text-muted)] mt-1.5 min-h-4">{it.note}</div>
        </dd>
      </div>
    ))}
  </dl>
);

export type Message = { ok: boolean; text: string } | null;

/** The result of the last action: green when it worked, red when it did not. */
export const Notice: React.FC<{ msg: Message; onClose: () => void }> = ({ msg, onClose }) =>
  msg && (
    <div
      role={msg.ok ? "status" : "alert"}
      className={`px-4 py-2.5 rounded-2xl border text-sm flex items-center justify-between gap-4 ${
        msg.ok
          ? "border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)]"
          : "border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
      }`}
    >
      <span>{msg.text}</span>
      <button onClick={onClose} className="text-xs font-bold underline shrink-0">Dismiss</button>
    </div>
  );

/** For actions that are hard to undo: the first click asks, the second one acts. */
export const ConfirmButton: React.FC<{ onConfirm: () => void; className?: string; ask?: string; disabled?: boolean; children: React.ReactNode }> = ({ onConfirm, className, ask = "Click again to confirm", disabled, children }) => {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = window.setTimeout(() => setArmed(false), 4000);
    return () => window.clearTimeout(t);
  }, [armed]);
  return (
    <button
      type="button"
      disabled={disabled}
      className={className}
      onClick={() => {
        if (armed) onConfirm();
        setArmed(!armed);
      }}
    >
      {armed ? ask : children}
    </button>
  );
};

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** Code box where Tab indents instead of leaving the field. */
export const CodeEditor: React.FC<{ value: string; onChange: (v: string) => void; label: string }> = ({ value, onChange, label }) => (
  <textarea
    aria-label={label}
    rows={12}
    spellCheck={false}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    onKeyDown={(e) => {
      if (e.key !== "Tab" || e.shiftKey) return;
      e.preventDefault();
      const el = e.currentTarget;
      const at = el.selectionStart;
      onChange(value.slice(0, at) + "    " + value.slice(el.selectionEnd));
      requestAnimationFrame(() => el.setSelectionRange(at + 4, at + 4));
    }}
    className="w-full p-3 rounded-xl border border-slate-300 font-mono text-sm leading-relaxed !bg-slate-950 !text-slate-100"
  />
);

/** What the tests did with the code. */
export const TestResults: React.FC<{ tests: any[]; passed: number; total: number }> = ({ tests, passed, total }) => (
  <div className="space-y-2">
    <p className="text-sm font-bold">{passed} of {total} tests passed</p>
    <ul className="space-y-2">
      {tests.map((t, i) => (
        <li key={i} className="well text-sm space-y-1">
          <div className="flex justify-between gap-3">
            <span className="font-semibold">{t.hidden ? "Hidden test" : `Example ${i + 1}`}</span>
            <span className={`font-bold ${t.passed ? "text-[var(--status-verified-text)]" : "text-[var(--status-disputed-text)]"}`}>{t.passed ? "Passed" : "Failed"}</span>
          </div>
          <pre className="whitespace-pre-wrap break-words text-xs">{t.input}{"\n"}Expected: {t.expected}{t.error ? `\n${t.error}` : `\nYour code gave: ${t.got}`}</pre>
        </li>
      ))}
    </ul>
  </div>
);

/** Points found in an interview answer, with wording to use for the missing ones. */
export const AnswerPoints: React.FC<{ points: any[] }> = ({ points }) => (
  <ul className="space-y-2">
    {points.map((p) => (
      <li key={p.point} className="well text-sm">
        <div className="flex justify-between gap-3">
          <span className="font-semibold">{p.point}</span>
          <span className={`font-bold shrink-0 ${p.covered ? "text-[var(--status-verified-text)]" : "text-[var(--status-expired-text)]"}`}>{p.covered ? "Covered" : "Missing"}</span>
        </div>
        <p className="mt-1 text-[var(--verve-text-muted)]">In English: “{p.say}”</p>
      </li>
    ))}
  </ul>
);

/** "2027-01-13" as "13 Jan 2027". */
export const day = (iso: string) => {
  const d = new Date(`${iso}T00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};
