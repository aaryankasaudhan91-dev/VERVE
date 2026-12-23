import React from "react";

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
  PENDING_VERIFICATION: ["Awaiting approval", "pending"]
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
