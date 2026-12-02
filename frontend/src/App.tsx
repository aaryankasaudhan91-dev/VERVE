import React, { useEffect, useState } from "react";
import { AuthUser, getApiBaseUrl, verveApi } from "./api/client";

type PortalRoute =
  | "/"
  | "/student/dashboard"
  | "/student/mock-drive"
  | "/tp/dashboard"
  | "/recruiter/candidates"
  | "/evaluator/review/1"
  | "/admin/dashboard";

interface StitchRouteMeta {
  route: PortalRoute;
  label: string;
  roleHint: string;
  stitchFile: string;
  screenId: string;
}

const STITCH_ROUTES: StitchRouteMeta[] = [
  { route: "/", label: "Public Home", roleHint: "Public", stitchFile: "/stitch/home.html", screenId: "8fdc8045" },
  { route: "/student/dashboard", label: "Student Dashboard", roleHint: "STUDENT", stitchFile: "/stitch/student_dashboard.html", screenId: "209acb73" },
  { route: "/student/mock-drive", label: "3-Round Mock Drive", roleHint: "STUDENT", stitchFile: "/stitch/student_mock_drive.html", screenId: "124c47f0" },
  { route: "/tp/dashboard", label: "T&P Officer", roleHint: "TP_OFFICER", stitchFile: "/stitch/tp_dashboard.html", screenId: "cb8e4bba" },
  { route: "/recruiter/candidates", label: "Recruiter Discovery", roleHint: "RECRUITER", stitchFile: "/stitch/recruiter_candidates.html", screenId: "00acab8b" },
  { route: "/evaluator/review/1", label: "Evaluator Review", roleHint: "EVALUATOR", stitchFile: "/stitch/evaluator_review.html", screenId: "6bda9155" },
  { route: "/admin/dashboard", label: "Super Admin & Ledger", roleHint: "SUPER_ADMIN", stitchFile: "/stitch/admin_dashboard.html", screenId: "c7958b8a" }
];

const SYNTHETIC_ACCOUNTS = [
  { label: "Student (NIT Demo)", email: "aarav.sharma@nitdemo.ac.in", role: "STUDENT" },
  { label: "Student (Apex Tech)", email: "meera.nair@apextech.edu.in", role: "STUDENT" },
  { label: "T&P Officer (MFA)", email: "rajesh.rao@nitdemo.ac.in", role: "TP_OFFICER" },
  { label: "Faculty Evaluator", email: "priya.nair@nitdemo.ac.in", role: "EVALUATOR" },
  { label: "Recruiter (Acme)", email: "hiring@acmecloud.example", role: "RECRUITER" },
  { label: "Super Admin (MFA)", email: "governance@verve.example", role: "SUPER_ADMIN" }
];

export default function App() {
  const [route, setRoute] = useState<PortalRoute>("/");
  const [darkMode, setDarkMode] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">("checking");
  const [backendInfo, setBackendInfo] = useState<string>("");
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [token, setToken] = useState<string | null>(() => localStorage.getItem("verve_token"));
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem("verve_user");
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  });

  // Auth / MFA form state
  const [email, setEmail] = useState("aarav.sharma@nitdemo.ac.in");
  const [password, setPassword] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("482910");
  const [authMsg, setAuthMsg] = useState<string>("");

  // Live portal data
  const [portalData, setPortalData] = useState<any>(null);
  const [portalErr, setPortalErr] = useState<string>("");
  const [actionMsg, setActionMsg] = useState<string>("");
  const [appealReason, setAppealReason] = useState("Verified Python L4.5 and SQL L4 evidence ready for review.");
  const [mockCode, setMockCode] = useState(
    "import threading, time\nclass TokenBucket:\n    def __init__(self, cap, rate):\n        self.lock = threading.Lock()\n    def allow_request(self):\n        with self.lock:\n            return True"
  );
  const [textOnlyMock, setTextOnlyMock] = useState(false);

  // Sync theme class on documentElement and iframe
  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  // Health probe via VITE_API_BASE_URL
  useEffect(() => {
    verveApi
      .health()
      .then((res) => {
        setBackendStatus("online");
        setBackendInfo(`${res.env} · DPDP ${res.dpdp_mode}`);
      })
      .catch(() => {
        setBackendStatus("offline");
        setBackendInfo("Backend unreachable");
      });
  }, []);

  // Load live backend data for current portal whenever token or route changes
  const refreshPortalData = async () => {
    setPortalErr("");
    if (!token) {
      setPortalData(null);
      return;
    }
    try {
      if (route === "/student/dashboard" || route === "/student/mock-drive") {
        setPortalData(await verveApi.studentDashboard(token));
      } else if (route === "/tp/dashboard") {
        setPortalData(await verveApi.tpDashboard(token));
      } else if (route === "/recruiter/candidates") {
        setPortalData(await verveApi.recruiterCandidates(token));
      } else if (route === "/evaluator/review/1") {
        setPortalData(await verveApi.evaluatorQueue(token));
      } else if (route === "/admin/dashboard") {
        setPortalData(await verveApi.adminDashboard(token));
      } else {
        setPortalData(null);
      }
    } catch (err: any) {
      setPortalErr(err.message || "Unable to fetch portal data.");
    }
  };

  useEffect(() => {
    refreshPortalData();
  }, [route, token]);

  const activeMeta = STITCH_ROUTES.find((r) => r.route === route) || STITCH_ROUTES[0];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg("");
    try {
      const res = await verveApi.login(email, password);
      if (res.mfa_required && res.challenge_token) {
        setMfaChallenge(res.challenge_token);
        setAuthMsg(`MFA required for ${res.role}. Enter 6-digit OTP to complete sign-in.`);
      } else if (res.access_token && res.user) {
        localStorage.setItem("verve_token", res.access_token);
        localStorage.setItem("verve_user", JSON.stringify(res.user));
        setToken(res.access_token);
        setUser(res.user);
        setMfaChallenge(null);
        setAuthMsg(`Signed in to ${res.user.college_name} as ${res.user.role}.`);
      }
    } catch (err: any) {
      setAuthMsg(err.message);
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    setAuthMsg("");
    try {
      const res = await verveApi.verifyMfa(mfaChallenge, otpCode);
      localStorage.setItem("verve_token", res.access_token);
      localStorage.setItem("verve_user", JSON.stringify(res.user));
      setToken(res.access_token);
      setUser(res.user);
      setMfaChallenge(null);
      setAuthMsg(`MFA verified for ${res.user.full_name} (${res.user.role}).`);
    } catch (err: any) {
      setAuthMsg(err.message);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("verve_token");
    localStorage.removeItem("verve_user");
    setToken(null);
    setUser(null);
    setPortalData(null);
    setAuthMsg("Signed out.");
  };

  const syncIframeTheme = (iframe: HTMLIFrameElement | null) => {
    try {
      iframe?.contentDocument?.documentElement.classList.toggle("dark", darkMode);
    } catch {
      // ignore cross-origin if any
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--verve-bg)] text-[var(--verve-text)]">
      {/* Connected Harness + Env + Stitch Navigation Strip */}
      <div className="sticky top-0 z-50 border-b border-[var(--verve-border)] bg-[var(--verve-surface)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--verve-primary-subtle)] text-[var(--verve-primary)] font-headline font-bold text-xs border border-[var(--status-verified-border)]">
            <span className="material-symbols-outlined text-[16px]">verified</span>
            VERVE · Stitch MCP UI
          </span>
          <span className="text-xs text-[var(--verve-text-muted)] hidden sm:inline">
            API: <code className="font-mono">{getApiBaseUrl()}</code>{" "}
            <span
              className={`ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                backendStatus === "online"
                  ? "bg-[var(--status-verified-bg)] text-[var(--status-verified-text)]"
                  : "bg-[var(--status-pending-bg)] text-[var(--status-pending-text)]"
              }`}
            >
              {backendStatus === "online" ? `Online (${backendInfo})` : backendStatus}
            </span>
          </span>
        </div>

        {/* Route Switcher across Stitch-generated portals */}
        <nav className="flex flex-wrap items-center gap-1">
          {STITCH_ROUTES.map((item) => {
            const active = route === item.route;
            return (
              <button
                key={item.route}
                onClick={() => setRoute(item.route)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? "bg-[var(--verve-primary)] text-white"
                    : "text-[var(--verve-text-muted)] hover:bg-[var(--verve-surface-elevated)]"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDarkMode((d) => !d)}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--verve-border)] text-xs font-medium hover:bg-[var(--verve-surface-elevated)]"
            title="Toggle Light / Dark Theme"
          >
            {darkMode ? "Light Mode" : "Dark Mode"}
          </button>
          <button
            onClick={() => setDrawerOpen((o) => !o)}
            className="px-3 py-1.5 rounded-lg bg-[var(--verve-secondary)] text-white text-xs font-semibold hover:opacity-95"
          >
            {user ? `${user.full_name} (${user.role})` : "Live Backend & Sign In"}
          </button>
        </div>
      </div>

      {/* Main Content: Stitch MCP-designed Screen + Live API Drawer */}
      <div className="flex-1 relative flex">
        <iframe
          key={activeMeta.stitchFile}
          src={activeMeta.stitchFile}
          title={activeMeta.label}
          onLoad={(e) => syncIframeTheme(e.currentTarget)}
          className="w-full min-h-[calc(100vh-52px)] border-0 bg-[var(--verve-bg)]"
        />

        {drawerOpen && (
          <aside className="fixed right-0 top-[53px] bottom-0 w-full max-w-md z-50 bg-[var(--verve-surface)] border-l border-[var(--verve-border)] overflow-y-auto p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
              <div>
                <h2 className="font-headline font-bold text-base">Live Backend &amp; Tenant Session</h2>
                <p className="text-xs text-[var(--verve-text-muted)]">
                  Connected via <code>VITE_API_BASE_URL</code> · Stitch Screen <code>{activeMeta.screenId}</code>
                </p>
              </div>
              <button
                onClick={() => setDrawerOpen(false)}
                className="px-2 py-1 text-xs rounded border border-[var(--verve-border)]"
              >
                Close
              </button>
            </div>

            {/* Auth / MFA Box */}
            {!user ? (
              <div className="p-4 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex flex-col gap-3">
                <div className="text-xs font-semibold">Sign In (Server-Derived Tenant + MFA)</div>
                <div className="flex flex-wrap gap-1.5">
                  {SYNTHETIC_ACCOUNTS.map((acc) => (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => setEmail(acc.email)}
                      className="px-2 py-1 rounded text-[11px] bg-[var(--verve-surface)] border border-[var(--verve-border)] hover:border-[var(--verve-primary)]"
                    >
                      {acc.label}
                    </button>
                  ))}
                </div>
                {!mfaChallenge ? (
                  <form onSubmit={handleLogin} className="flex flex-col gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Institutional email"
                      className="px-3 py-2 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface)] text-xs"
                      required
                    />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter account password"
                      className="px-3 py-2 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface)] text-xs"
                      required
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold"
                    >
                      Sign In
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleMfaVerify} className="flex flex-col gap-2">
                    <input
                      type="text"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      placeholder="6-digit MFA OTP"
                      maxLength={6}
                      className="px-3 py-2 rounded-lg border border-[var(--verve-border)] bg-[var(--verve-surface)] text-xs font-mono"
                      required
                    />
                    <button
                      type="submit"
                      className="px-3 py-2 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold"
                    >
                      Verify MFA OTP
                    </button>
                  </form>
                )}
                {authMsg && <p className="text-xs text-[var(--verve-secondary)]">{authMsg}</p>}
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold">{user.full_name}</div>
                  <div>
                    {user.role} · Tenant: <code>{user.college_id}</code>
                  </div>
                </div>
                <button
                  onClick={handleLogout}
                  className="px-2.5 py-1 rounded bg-white/80 text-slate-900 font-semibold"
                >
                  Sign Out
                </button>
              </div>
            )}

            {actionMsg && (
              <div className="p-2.5 rounded-lg bg-[var(--status-assessed-bg)] text-[var(--status-assessed-text)] border border-[var(--status-assessed-border)] text-xs">
                {actionMsg}
              </div>
            )}
            {portalErr && (
              <div className="p-2.5 rounded-lg bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] border border-[var(--status-disputed-border)] text-xs">
                {portalErr}
              </div>
            )}

            {/* Live Portal Interactive Actions */}
            {token && (route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                  <div className="text-xs font-bold">Verified Skill Graph ({portalData.skills?.length || 0} nodes)</div>
                  {portalData.skills?.map((s: any) => (
                    <div key={s.id} className="flex items-center justify-between text-xs py-1 border-b border-[var(--verve-border)] last:border-0">
                      <span>{s.skill} (L{s.level})</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--verve-surface-elevated)]">
                        {s.status}
                      </span>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={async () => {
                        const r = await verveApi.generateResume(token);
                        setActionMsg(`1-Click Resume generated: ${r.verified_skills.length} verified skills (${r.watermark})`);
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold"
                    >
                      1-Click Resume
                    </button>
                    <button
                      onClick={async () => {
                        const cur = Boolean(portalData.student?.github_consent);
                        await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                        setActionMsg(`DPDP GitHub Consent updated to ${!cur}`);
                        refreshPortalData();
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--verve-border)] text-xs font-semibold"
                    >
                      {portalData.student?.github_consent ? "Revoke GitHub" : "Grant GitHub"}
                    </button>
                  </div>
                </div>

                {route === "/student/dashboard" && (
                  <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                    <div className="text-xs font-bold">Deterministic Eligibility &amp; Appeals</div>
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="text-xs p-2 rounded-lg bg-[var(--verve-surface-elevated)] flex flex-col gap-1">
                        <div className="font-semibold">{d.company_name} · {d.role_title}</div>
                        <div>
                          Verified Match: <b>{d.match.verified_match_pct}%</b> · Evidence Completeness: <b>{d.match.evidence_completeness_pct}%</b>
                        </div>
                        {d.eligibility.eligible ? (
                          <span className="text-[var(--status-verified-text)] font-semibold">Eligible</span>
                        ) : (
                          <>
                            <span className="text-[var(--status-disputed-text)]">
                              {d.eligibility.fail_reasons[0]?.message}
                            </span>
                            <input
                              value={appealReason}
                              onChange={(e) => setAppealReason(e.target.value)}
                              className="px-2 py-1 rounded border border-[var(--verve-border)] bg-[var(--verve-surface)] text-[11px]"
                            />
                            <button
                              onClick={async () => {
                                const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                setActionMsg(`Appeal ${res.appeal_id} submitted to T&P HITL Queue.`);
                              }}
                              className="px-2 py-1 rounded bg-[var(--verve-secondary)] text-white text-[11px] font-semibold"
                            >
                              Request T&amp;P Review
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {route === "/student/mock-drive" && (
                  <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                    <div className="text-xs font-bold">Round 2 Coding Submission (Live Rubric)</div>
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                      Text-Only Round 3 Accessibility Mode
                    </label>
                    <textarea
                      rows={5}
                      value={mockCode}
                      onChange={(e) => setMockCode(e.target.value)}
                      className="p-2 rounded border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-[11px]"
                    />
                    <button
                      onClick={async () => {
                        const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                        setActionMsg(`Mock Drive Scored: Round 2 = ${res.report.round2_coding.score}/100`);
                      }}
                      className="px-3 py-2 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold"
                    >
                      Submit to Backend Sandbox Scorer
                    </button>
                  </div>
                )}
              </div>
            )}

            {token && route === "/tp/dashboard" && portalData && (
              <div className="flex flex-col gap-3">
                <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">HITL Approvals Queue</span>
                    <button
                      onClick={async () => {
                        const exp = await verveApi.naacExport(token);
                        setActionMsg(`NAAC/NIRF Exported: ${exp.placed_students}/${exp.total_graduating} (${exp.placement_rate_pct}%)`);
                      }}
                      className="px-2.5 py-1 rounded bg-[var(--verve-primary)] text-white text-[11px] font-semibold"
                    >
                      1-Click NAAC Export
                    </button>
                  </div>
                  {portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-2 rounded-lg bg-[var(--status-pending-bg)] border border-[var(--status-pending-border)] text-xs flex flex-col gap-1">
                      <div className="font-semibold text-[var(--status-pending-text)]">{h.title}</div>
                      <div className="text-[11px]">{h.driver_text}</div>
                      <div className="flex items-center gap-1.5 pt-1">
                        <span className="text-[10px] font-bold">Status: {h.status}</span>
                        {h.status === "PENDING" && (
                          <>
                            <button
                              onClick={async () => {
                                await verveApi.decideHitl(token, h.id, "APPROVED");
                                setActionMsg(`HITL ${h.id} approved and sealed to ledger.`);
                                refreshPortalData();
                              }}
                              className="px-2 py-0.5 rounded bg-[var(--verve-primary)] text-white text-[10px]"
                            >
                              Approve
                            </button>
                            <button
                              onClick={async () => {
                                await verveApi.decideHitl(token, h.id, "DISMISSED");
                                setActionMsg(`HITL ${h.id} dismissed.`);
                                refreshPortalData();
                              }}
                              className="px-2 py-0.5 rounded border border-[var(--verve-border)] bg-white text-[10px]"
                            >
                              Dismiss
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                  <div className="text-xs pt-1">
                    Fairness Monitor: <b>{portalData.fairness_audit?.status}</b> (Min Impact Ratio{" "}
                    <b>{portalData.fairness_audit?.min_impact_ratio}</b>)
                  </div>
                </div>
              </div>
            )}

            {token && route === "/recruiter/candidates" && portalData && (
              <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                <div className="text-xs font-bold">Authorized Tenant Candidates ({portalData.candidates?.length || 0})</div>
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-2 rounded-lg bg-[var(--verve-surface-elevated)] text-xs">
                    <div className="font-semibold">{c.full_name} ({c.roll_number}) · CGPA {c.cgpa}</div>
                    <div>Verified Match: <b>{c.match.verified_match_pct}%</b> · Evidence Completeness: <b>{c.match.evidence_completeness_pct}%</b></div>
                  </div>
                ))}
              </div>
            )}

            {token && route === "/evaluator/review/1" && portalData && (
              <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                <div className="text-xs font-bold">Assigned Verification Queue ({portalData.queue?.length || 0})</div>
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-2 rounded-lg bg-[var(--verve-surface-elevated)] text-xs flex flex-col gap-1">
                    <div className="font-semibold">{q.full_name} · {q.skill} ({q.status})</div>
                    <div className="text-[11px]">{q.evidence_summary}</div>
                    <button
                      onClick={async () => {
                        await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Rubric verified via faculty sign-off.");
                        setActionMsg(`Verified ${q.skill} for ${q.full_name} and sealed to SHA-256 ledger.`);
                        refreshPortalData();
                      }}
                      className="px-2 py-1 rounded bg-[var(--verve-primary)] text-white text-[11px] font-semibold"
                    >
                      Mark Verified (Rubric L4.0)
                    </button>
                  </div>
                ))}
              </div>
            )}

            {token && route === "/admin/dashboard" && portalData && (
              <div className="p-3 rounded-xl border border-[var(--verve-border)] flex flex-col gap-2">
                <div className="text-xs font-bold">
                  SHA-256 Ledger Integrity:{" "}
                  <span className="text-[var(--status-verified-text)]">
                    {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks} blocks)
                  </span>
                </div>
                {portalData.ledger_blocks?.slice(0, 5).map((b: any) => (
                  <div key={b.block_index} className="p-2 rounded bg-[var(--verve-surface-elevated)] text-[11px] font-mono">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 14)}...
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
