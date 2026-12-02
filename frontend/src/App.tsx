import React, { useEffect, useState } from "react";
import { AuthUser, verveApi } from "./api/client";

type PortalRoute =
  | "/"
  | "/login"
  | "/register"
  | "/privacy"
  | "/terms"
  | "/security"
  | "/student/dashboard"
  | "/student/mock-drive"
  | "/tp/dashboard"
  | "/recruiter/candidates"
  | "/evaluator/review/1"
  | "/admin/dashboard";

type RegisterType = "student" | "college" | "staff" | "recruiter";

interface PortalRouteMeta {
  route: PortalRoute;
  label: string;
  pageFile: string;
  screenId: string;
}

const PORTAL_ROUTES: PortalRouteMeta[] = [
  { route: "/", label: "Home", pageFile: "/stitch/home.html", screenId: "ea4b5be0" },
  { route: "/login", label: "Login", pageFile: "/stitch/login.html", screenId: "00859dbc" },
  { route: "/register", label: "Register", pageFile: "/stitch/register.html", screenId: "84400f1f" },
  { route: "/student/dashboard", label: "Student", pageFile: "/stitch/student_dashboard.html", screenId: "3af996af" },
  { route: "/student/mock-drive", label: "Practice", pageFile: "/stitch/student_mock_drive.html", screenId: "079c5a28" },
  { route: "/tp/dashboard", label: "Placement Cell", pageFile: "/stitch/tp_dashboard.html", screenId: "f078981f" },
  { route: "/recruiter/candidates", label: "Recruiter", pageFile: "/stitch/recruiter_candidates.html", screenId: "1ce86aa5" },
  { route: "/evaluator/review/1", label: "Evaluator", pageFile: "/stitch/evaluator_review.html", screenId: "ea57c99c" },
  { route: "/admin/dashboard", label: "Admin", pageFile: "/stitch/admin_dashboard.html", screenId: "2647db60" }
];

const USER_ROLES = [
  { role: "STUDENT", label: "Student", email: "aarav.sharma@nitdemo.ac.in", hint: "Submit skill evidence, view campus drives, and run practice checks." },
  { role: "TP_OFFICER", label: "T&P Officer", email: "rajesh.rao@nitdemo.ac.in", hint: "Publish drives, review appeals, and export NAAC summaries (6-digit MFA)." },
  { role: "COLLEGE_ADMIN", label: "College Admin", email: "admin@nitdemo.ac.in", hint: "Manage institution domains, staff onboarding, and drives (6-digit MFA)." },
  { role: "EVALUATOR", label: "Faculty Evaluator", email: "priya.nair@nitdemo.ac.in", hint: "Review submitted student skill proofs using clear rubrics." },
  { role: "RECRUITER", label: "Recruiter", email: "hiring@acmecloud.example", hint: "Discover verified candidates within authorized college tenants." },
  { role: "SUPER_ADMIN", label: "Super Admin", email: "governance@verve.example", hint: "Inspect registered colleges and SHA-256 audit ledger integrity (6-digit MFA)." }
];

const MOCK_DEV_PASSWORD = "Verve#Campus2026!";

const REGISTER_TYPES: Array<{ id: RegisterType; title: string; subtitle: string; tag: string }> = [
  { id: "student", title: "1. Student", subtitle: "Join with a college invite code or student email", tag: "Instant / Roster Check" },
  { id: "college", title: "2. College / T&P", subtitle: "Register your university or institute", tag: "AISHE & Domain Check" },
  { id: "staff", title: "3. Faculty / Staff", subtitle: "Join as T&P staff or project evaluator", tag: "Invite Key Required" },
  { id: "recruiter", title: "4. Recruiter", subtitle: "Sign up your company for campus hiring", tag: "Company Access" }
];

interface InfoPageContent {
  route: "/privacy" | "/terms" | "/security";
  tabLabel: string;
  badge: string;
  title: string;
  summary: string;
  sections: Array<{ heading: string; body: string }>;
}

const INFO_PAGES: InfoPageContent[] = [
  {
    route: "/privacy",
    tabLabel: "Privacy Policy",
    badge: "INDIA DPDP ACT 2023 COMPLIANT",
    title: "Privacy Policy & Data Consent",
    summary: "Your code, academic records, and personal data stay strictly inside your college silo. Nothing is sold or shared without explicit, revocable consent.",
    sections: [
      {
        heading: "1. Granular Read-Only Consent",
        body: "Students choose whether to connect GitHub or LeetCode evidence. You can pause, enable, or revoke connector access at any time from your dashboard."
      },
      {
        heading: "2. College-Isolated Data Silos",
        body: "Each institution operates in its own isolated tenant boundary. Student portfolios and placement records are never mixed across colleges."
      },
      {
        heading: "3. Right to Erasure & Portability",
        body: "Students and institutions can request full data export or account erasure with verifiable deletion confirmation in the compliance log."
      }
    ]
  },
  {
    route: "/terms",
    tabLabel: "Terms",
    badge: "PLATFORM RULES & FAIRNESS",
    title: "Terms of Service",
    summary: "Clear rules for students, colleges, faculty evaluators, and recruiters to ensure transparent, merit-driven campus hiring.",
    sections: [
      {
        heading: "1. Authentic Skill Evidence",
        body: "Submissions, project repositories, and lab evaluations must represent original work. Fabricated metrics or tampered records invalidate verification status."
      },
      {
        heading: "2. Human-in-the-Loop Decisions",
        body: "Automated eligibility and skill checks provide plain-English explanations. Final academic exceptions and placement appeals are always reviewed by T&P officers or faculty."
      },
      {
        heading: "3. Student Appeal Rights",
        body: "Any student marked ineligible for a campus drive sees exact unmet criteria and may submit a formal review request directly to their college placement cell."
      }
    ]
  },
  {
    route: "/security",
    tabLabel: "Security",
    badge: "CRYPTOGRAPHIC INTEGRITY",
    title: "Security Architecture",
    summary: "Built with tenant-isolated storage, multi-factor authentication for privileged roles, and tamper-evident audit trails.",
    sections: [
      {
        heading: "1. Tamper-Evident Audit Ledger",
        body: "Critical verification sign-offs, faculty rubric grades, and drive approvals are chained with SHA-256 hashes so unauthorized edits are immediately detectable."
      },
      {
        heading: "2. Row-Level Tenant Isolation & MFA",
        body: "Placement officers, college admins, and super admins must complete 6-digit MFA verification before accessing institutional dashboards or exporting reports."
      },
      {
        heading: "3. Zero Third-Party Data Brokering",
        body: "VERVE never sells candidate telemetry to external ad networks or data brokers. Recruiters only view verified skill proofs for authorized campus drives."
      }
    ]
  }
];

export default function App() {
  const [route, setRoute] = useState<PortalRoute>("/");
  const [darkMode, setDarkMode] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">("checking");

  const [registerType, setRegisterType] = useState<RegisterType>("student");
  const [colleges, setColleges] = useState<Array<{ id: string; name: string; domain: string; status: string }>>([]);

  const [token, setToken] = useState<string | null>(() => localStorage.getItem("verve_token"));
  const [user, setUser] = useState<AuthUser | null>(() => {
    const raw = localStorage.getItem("verve_user");
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  });

  // Login / MFA / Forgot Password state
  const [selectedRole, setSelectedRole] = useState<string>("STUDENT");
  const [email, setEmail] = useState("aarav.sharma@nitdemo.ac.in");
  const [password, setPassword] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [authMsg, setAuthMsg] = useState("");
  const [authErr, setAuthErr] = useState("");

  // Registration forms state
  const [regStatus, setRegStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [stuForm, setStuForm] = useState({
    full_name: "",
    email: "",
    college_id: "college-nit-demo",
    roll_number: "",
    branch: "CSE",
    batch_year: 2026,
    cgpa: 0,
    onboarding_mode: "DOMAIN" as "INVITE" | "DOMAIN",
    invite_code: "",
    password: "",
    dpdp_consent: true
  });
  const [colForm, setColForm] = useState({
    name: "",
    aishe_code: "",
    official_email: "",
    domain: "",
    tp_name: "",
    tp_email: "",
    password: ""
  });
  const [staffForm, setStaffForm] = useState({
    full_name: "",
    email: "",
    college_id: "college-nit-demo",
    role: "EVALUATOR" as "TP_OFFICER" | "EVALUATOR",
    department: "Computer Science",
    invite_code: "",
    password: ""
  });
  const [recForm, setRecForm] = useState({
    company_name: "",
    full_name: "",
    email: "",
    college_id: "college-nit-demo",
    website: "",
    password: ""
  });

  // Live portal data state (no hardcoded mock payloads)
  const [portalData, setPortalData] = useState<any>(null);
  const [portalErr, setPortalErr] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [mockCode, setMockCode] = useState("");
  const [textOnlyMock, setTextOnlyMock] = useState(false);
  const [newSkill, setNewSkill] = useState({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
  const [newDrive, setNewDrive] = useState({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  const loadColleges = () => {
    verveApi
      .listColleges()
      .then((res) => setColleges(res.colleges || []))
      .catch(() => {});
  };

  useEffect(() => {
    verveApi
      .health()
      .then(() => setBackendStatus("online"))
      .catch(() => setBackendStatus("offline"));
    loadColleges();
  }, []);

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
      setPortalErr(err.message || "Please sign in with the matching role to view live workspace data.");
    }
  };

  useEffect(() => {
    refreshPortalData();
  }, [route, token]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [route]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.type !== "verve-navigate") return;

      if (data.route === "/register") {
        if (data.registerType === "student" || data.registerType === "college" || data.registerType === "staff" || data.registerType === "recruiter") {
          setRegisterType(data.registerType);
          setRegStatus(null);
        }
        if (data.staffRole === "TP_OFFICER" || data.staffRole === "EVALUATOR") {
          setStaffForm((prev) => ({ ...prev, role: data.staffRole }));
        }
        setRoute("/register");
      } else if (data.route === "/login") {
        if (user && (!data.role || user.role === data.role)) {
          routeToRoleHome(user.role);
          return;
        }
        if (data.role) {
          const matchedRole = USER_ROLES.find((r) => r.role === data.role);
          if (matchedRole) {
            setSelectedRole(matchedRole.role);
            setEmail(matchedRole.email);
            setMfaChallenge(null);
            setAuthErr("");
          }
        }
        setRoute("/login");
      } else if (data.route === "/privacy" || data.route === "/terms" || data.route === "/security" || data.route === "/") {
        setRoute(data.route);
      }
    };

    window.addEventListener("message", handleMessage);
    const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return () => window.removeEventListener("message", handleMessage);
  }, [user]);

  const activeMeta = PORTAL_ROUTES.find((r) => r.route === route) || PORTAL_ROUTES[0];

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg("");
    setAuthErr("");
    try {
      const res = await verveApi.login(email, password, selectedRole);
      if (res.mfa_required && res.challenge_token) {
        setMfaChallenge(res.challenge_token);
        setAuthMsg(`Step 2: Enter your 6-digit MFA code for ${res.role}.`);
      } else if (res.access_token && res.user) {
        localStorage.setItem("verve_token", res.access_token);
        localStorage.setItem("verve_user", JSON.stringify(res.user));
        setToken(res.access_token);
        setUser(res.user);
        setMfaChallenge(null);
        setAuthMsg(`Welcome back, ${res.user.full_name} (${res.user.role}).`);
        routeToRoleHome(res.user.role);
      }
    } catch (err: any) {
      setAuthErr(err.message || "Sign-in failed.");
    }
  };

  const handleMfaVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mfaChallenge) return;
    setAuthErr("");
    try {
      const res = await verveApi.verifyMfa(mfaChallenge, otpCode);
      localStorage.setItem("verve_token", res.access_token);
      localStorage.setItem("verve_user", JSON.stringify(res.user));
      setToken(res.access_token);
      setUser(res.user);
      setMfaChallenge(null);
      setAuthMsg(`MFA verified for ${res.user.full_name}.`);
      routeToRoleHome(res.user.role);
    } catch (err: any) {
      setAuthErr(err.message || "Invalid MFA code.");
    }
  };

  const routeToRoleHome = (role: AuthUser["role"]) => {
    if (role === "STUDENT") setRoute("/student/dashboard");
    else if (role === "TP_OFFICER" || role === "COLLEGE_ADMIN") setRoute("/tp/dashboard");
    else if (role === "EVALUATOR") setRoute("/evaluator/review/1");
    else if (role === "RECRUITER") setRoute("/recruiter/candidates");
    else if (role === "SUPER_ADMIN") setRoute("/admin/dashboard");
  };

  const handleLogout = () => {
    localStorage.removeItem("verve_token");
    localStorage.removeItem("verve_user");
    setToken(null);
    setUser(null);
    setPortalData(null);
    setActionMsg("");
    setPortalErr("");
    setAuthMsg("Signed out.");
    setRoute("/");
  };

  const syncIframeTheme = (iframe: HTMLIFrameElement | null) => {
    try {
      iframe?.contentDocument?.documentElement.classList.toggle("dark", darkMode);
    } catch {
      // ignore
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegStatus(null);
    try {
      if (registerType === "student") {
        const res = await verveApi.registerStudent(stuForm);
        setRegStatus({ ok: true, text: `${res.message} (Status: ${res.status})` });
      } else if (registerType === "college") {
        const res = await verveApi.registerCollege(colForm);
        setRegStatus({ ok: true, text: `${res.message} · College ID: ${res.college_id}` });
        loadColleges();
      } else if (registerType === "staff") {
        const res = await verveApi.registerStaff(staffForm);
        setRegStatus({ ok: true, text: res.message });
      } else if (registerType === "recruiter") {
        const res = await verveApi.registerRecruiter(recForm);
        setRegStatus({ ok: true, text: res.message });
      }
    } catch (err: any) {
      setRegStatus({ ok: false, text: err.message || "Registration failed." });
    }
  };

  const renderLoginWorkspace = () => {
    const activeRoleMeta = USER_ROLES.find((r) => r.role === selectedRole) || USER_ROLES[0];
    const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/verve-logo.svg" alt="VERVE" className="w-11 h-11 bg-slate-950 p-1.5 border-2 border-[var(--verve-border)]" />
            <div>
              <h1 className="font-headline font-bold text-2xl sm:text-3xl">Sign in to VERVE</h1>
              <p className="text-sm text-[var(--verve-text-muted)]">Choose your role and enter your credentials.</p>
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-12 gap-6 items-start">
            {/* Left: Simple Role Selector */}
            <div className="md:col-span-5 sharp-card p-6 space-y-4">
              <div className="font-mono text-xs font-bold uppercase text-[var(--verve-text-muted)]">1. Select Your Role</div>
              <div className="grid grid-cols-2 gap-2">
                {USER_ROLES.map((item) => {
                  const active = selectedRole === item.role;
                  const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
                    <button
                      key={item.role}
                      type="button"
                      onClick={() => {
                        setSelectedRole(item.role);
                        setEmail(item.email);
                        setMfaChallenge(null);
                        setAuthErr("");
                      }}
                      className={`px-3 py-2.5 text-left text-xs font-bold border-2 border-[var(--verve-border)] transition-colors ${
                        active ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface-elevated)] hover:bg-[var(--verve-surface)]"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
              <div className="p-3 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface-elevated)] text-xs leading-relaxed space-y-2">
                <div>
                  <div className="font-bold mb-0.5">{activeRoleMeta.label} Mock Account</div>
                  <div className="text-[var(--verve-text-muted)]">{activeRoleMeta.hint}</div>
                </div>
                <div className="pt-2 border-t border-[var(--verve-border)] font-mono text-[11px] space-y-1">
                  <div>Email: <b>{activeRoleMeta.email}</b></div>
                  <div>Pass: <b>{MOCK_DEV_PASSWORD}</b></div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEmail(activeRoleMeta.email);
                    setPassword(MOCK_DEV_PASSWORD);
                    setAuthErr("");
                  }}
                  className="sharp-btn px-3 py-1 bg-[var(--verve-surface)] text-[11px] font-bold"
                >
                  Fill Mock Account
                </button>
              </div>
              <div className="pt-2 border-t border-[var(--verve-border)]/30 text-xs flex flex-wrap gap-2">
                <span className="text-[var(--verve-text-muted)]">New here?</span>
                <button
                  onClick={() => {
                    setRoute("/register");
                  }}
                  className="font-bold underline text-[var(--verve-primary)]"
                >
                  Create Student, College, Staff, or Recruiter Account →
                </button>
              </div>
            </div>

            {/* Right: Clean Minimal Login / MFA / Forgot Card */}
            <div className="md:col-span-7 sharp-card p-6 sm:p-8 space-y-5">
              <div className="flex items-center justify-between border-b-2 border-[var(--verve-border)] pb-3">
                <span className="font-headline font-bold text-lg">
                  {forgotMode ? "Reset Password" : mfaChallenge ? "Step 2: 6-Digit MFA Code" : `Sign In (${activeRoleMeta.label})`}
                </span>
                <span className="font-mono text-[11px] px-2 py-0.5 bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] border border-[var(--status-verified-border)]">
                  Tenant Isolated
                </span>
              </div>

              {forgotMode ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const res = await verveApi.forgotPassword(email);
                    setAuthMsg(res.message);
                  }}
                  className="space-y-4"
                >
                  <div>
                    <label className="block text-xs font-bold mb-1">Account Email</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full px-3.5 py-2.5 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm"
                      required
                    />
                  </div>
                  <div className="flex gap-3">
                    <button type="submit" className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Send Reset Link
                    </button>
                    <button type="button" onClick={() => setForgotMode(false)} className="sharp-btn px-4 py-2.5 bg-[var(--verve-surface)] text-xs font-bold">
                      Back to Sign In
                    </button>
                  </div>
                </form>
              ) : !mfaChallenge ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold mb-1">Email Address</label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@college.ac.in"
                      className="w-full px-3.5 py-2.5 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm"
                      required
                    />
                  </div>
                  <div>
                    <div className="flex justify-between items-center mb-1">
                      <label className="text-xs font-bold">Password</label>
                      <button type="button" onClick={() => setForgotMode(true)} className="text-xs underline text-[var(--verve-text-muted)]">
                        Forgot password?
                      </button>
                    </div>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm"
                      required
                    />
                  </div>
                  <button type="submit" className="w-full sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold">
                    Sign In as {activeRoleMeta.label} →
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMfaVerify} className="space-y-4">
                  <p className="text-xs text-[var(--verve-text-muted)]">
                    Privileged roles require a 6-digit security verification code before entering the portal.
                  </p>
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    className="w-full px-4 py-3 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface-elevated)] font-mono text-lg tracking-widest text-center"
                    required
                  />
                  <div className="flex gap-3">
                    <button type="submit" className="flex-1 sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold">
                      Verify Code &amp; Continue →
                    </button>
                    <button type="button" onClick={() => setMfaChallenge(null)} className="sharp-btn px-4 py-3 bg-[var(--verve-surface)] text-xs font-bold">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {authErr && (
                <div className="p-3 border-2 border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
                  {authErr}
                </div>
              )}
              {authMsg && (
                <div className="p-3 border-2 border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
                  {authMsg}
                </div>
              )}
            </div>
          </div>
      </div>
    );
  };

  const renderRegisterWorkspace = () => {
    const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/verve-logo.svg" alt="VERVE" className="w-11 h-11 bg-slate-950 p-1.5 border-2 border-[var(--verve-border)]" />
            <div>
              <h1 className="font-headline font-bold text-2xl sm:text-3xl">Create Your VERVE Account</h1>
              <p className="text-sm text-[var(--verve-text-muted)]">Pick your account type below — simple setup for every user.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRoute("/login")}
            className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]"
          >
            Already have an account? Sign In →
          </button>
        </div>

            {/* 4 Distinct Registration Types */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {REGISTER_TYPES.map((t) => {
                const active = registerType === t.id;
                const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRegisterType(t.id);
                      setRegStatus(null);
                    }}
                    className={`p-4 text-left border border-b-[3px] rounded-md transition-all ${
                      active
                        ? "bg-[var(--verve-primary)] text-white border-emerald-900/40 border-b-emerald-950/60 -translate-y-0.5"
                        : "bg-[var(--verve-surface)] border-[var(--verve-border)] border-b-[var(--verve-bevel)] hover:bg-[var(--verve-surface-elevated)] hover:-translate-y-0.5"
                    }`}
                  >
                    <div className="font-mono text-[10px] uppercase font-bold opacity-80">{t.tag}</div>
                    <div className="font-headline font-bold text-base mt-1">{t.title}</div>
                    <div className={`text-xs mt-1 ${active ? "text-white/90" : "text-[var(--verve-text-muted)]"}`}>{t.subtitle}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleRegisterSubmit} className="md:col-span-8 sharp-card p-6 sm:p-8 space-y-4">
                {registerType === "student" && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--verve-border)] pb-3">
                      <h2 className="font-headline font-bold text-lg">Student Registration</h2>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setStuForm({ ...stuForm, onboarding_mode: "DOMAIN" })}
                          className={`px-2.5 py-1 text-xs font-bold border border-[var(--verve-border)] ${stuForm.onboarding_mode === "DOMAIN" ? "bg-[var(--verve-primary)] text-white" : ""}`}
                        >
                          College Email
                        </button>
                        <button
                          type="button"
                          onClick={() => setStuForm({ ...stuForm, onboarding_mode: "INVITE" })}
                          className={`px-2.5 py-1 text-xs font-bold border border-[var(--verve-border)] ${stuForm.onboarding_mode === "INVITE" ? "bg-[var(--verve-primary)] text-white" : ""}`}
                        >
                          T&amp;P Invite Code
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">Full Name</label>
                        <input required value={stuForm.full_name} onChange={(e) => setStuForm({ ...stuForm, full_name: e.target.value })} placeholder="Diya Nair" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Select College</label>
                        <select value={stuForm.college_id} onChange={(e) => setStuForm({ ...stuForm, college_id: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>{c.name} (@{c.domain})</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">College Email</label>
                        <input required type="email" value={stuForm.email} onChange={(e) => setStuForm({ ...stuForm, email: e.target.value })} placeholder="student@nitdemo.ac.in" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Roll / Registration No.</label>
                        <input required value={stuForm.roll_number} onChange={(e) => setStuForm({ ...stuForm, roll_number: e.target.value })} placeholder="22CS099" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Branch</label>
                        <input required value={stuForm.branch} onChange={(e) => setStuForm({ ...stuForm, branch: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Current CGPA</label>
                        <input required type="number" step="0.01" min="0" max="10" value={stuForm.cgpa} onChange={(e) => setStuForm({ ...stuForm, cgpa: Number(e.target.value) })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                    </div>

                    {stuForm.onboarding_mode === "INVITE" && (
                      <div>
                        <label className="block text-xs font-bold mb-1">T&amp;P Invite Code</label>
                        <input required value={stuForm.invite_code} onChange={(e) => setStuForm({ ...stuForm, invite_code: e.target.value })} placeholder="NIT-2026-CSE" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                      </div>
                    )}

                    <div>
                      <label className="block text-xs font-bold mb-1">Create Password (8+ characters)</label>
                      <input required minLength={8} type="password" value={stuForm.password} onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>

                    <label className="flex items-start gap-2 text-xs p-3 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                      <input type="checkbox" checked={stuForm.dpdp_consent} onChange={(e) => setStuForm({ ...stuForm, dpdp_consent: e.target.checked })} className="mt-0.5" />
                      <span>I agree to read-only skill checks and know I can turn off GitHub/LeetCode access anytime (DPDP Act 2023).</span>
                    </label>
                  </>
                )}

                {registerType === "college" && (
                  <>
                    <h2 className="font-headline font-bold text-lg border-b-2 border-[var(--verve-border)] pb-3">College / Institution Onboarding</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">College / University Name</label>
                        <input required value={colForm.name} onChange={(e) => setColForm({ ...colForm, name: e.target.value })} placeholder="ABC Institute of Technology" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">AISHE Code</label>
                        <input required value={colForm.aishe_code} onChange={(e) => setColForm({ ...colForm, aishe_code: e.target.value })} placeholder="C-44102" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Approved Email Domain</label>
                        <input required value={colForm.domain} onChange={(e) => setColForm({ ...colForm, domain: e.target.value })} placeholder="abctech.ac.in" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Official Placement Email</label>
                        <input required type="email" value={colForm.official_email} onChange={(e) => setColForm({ ...colForm, official_email: e.target.value })} placeholder="tnp@abctech.ac.in" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">College Admin / T&amp;P Head Name</label>
                        <input required value={colForm.tp_name} onChange={(e) => setColForm({ ...colForm, tp_name: e.target.value })} placeholder="Dr. Kavita Rao" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Admin Login Email</label>
                        <input required type="email" value={colForm.tp_email} onChange={(e) => setColForm({ ...colForm, tp_email: e.target.value })} placeholder="kavita@abctech.ac.in" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Admin Password (8+ characters, MFA enabled)</label>
                      <input required minLength={8} type="password" value={colForm.password} onChange={(e) => setColForm({ ...colForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                  </>
                )}

                {registerType === "staff" && (
                  <>
                    <h2 className="font-headline font-bold text-lg border-b-2 border-[var(--verve-border)] pb-3">Faculty Evaluator &amp; T&amp;P Staff Registration</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">Full Name</label>
                        <input required value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} placeholder="Prof. Arjun Kulkarni" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Staff Role</label>
                        <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as "TP_OFFICER" | "EVALUATOR" })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          <option value="EVALUATOR">Faculty / Skill Evaluator</option>
                          <option value="TP_OFFICER">T&amp;P Officer (MFA)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Select College</label>
                        <select value={staffForm.college_id} onChange={(e) => setStaffForm({ ...staffForm, college_id: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Official Email</label>
                        <input required type="email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} placeholder="faculty@nitdemo.ac.in" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Department</label>
                        <input required value={staffForm.department} onChange={(e) => setStaffForm({ ...staffForm, department: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Staff Invite Key</label>
                        <input required value={staffForm.invite_code} onChange={(e) => setStaffForm({ ...staffForm, invite_code: e.target.value })} placeholder="STAFF-2026" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm font-mono" />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                      <input required minLength={8} type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                  </>
                )}

                {registerType === "recruiter" && (
                  <>
                    <h2 className="font-headline font-bold text-lg border-b-2 border-[var(--verve-border)] pb-3">Recruiter / Company Registration</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">Company Name</label>
                        <input required value={recForm.company_name} onChange={(e) => setRecForm({ ...recForm, company_name: e.target.value })} placeholder="CloudScale Systems" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Your Name</label>
                        <input required value={recForm.full_name} onChange={(e) => setRecForm({ ...recForm, full_name: e.target.value })} placeholder="Riya Deshmukh" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Work Email</label>
                        <input required type="email" value={recForm.email} onChange={(e) => setRecForm({ ...recForm, email: e.target.value })} placeholder="talent@cloudscale.example" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Target Campus</label>
                        <select value={recForm.college_id} onChange={(e) => setRecForm({ ...recForm, college_id: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          {colleges.map((c) => (
                            <option key={c.id} value={c.id}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Company Website</label>
                      <input value={recForm.website} onChange={(e) => setRecForm({ ...recForm, website: e.target.value })} placeholder="https://cloudscale.example" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                      <input required minLength={8} type="password" value={recForm.password} onChange={(e) => setRecForm({ ...recForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                  </>
                )}

                <button type="submit" className="w-full sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold">
                  Complete Registration →
                </button>

                {regStatus && (
                  <div
                    className={`p-3 border-2 text-xs font-semibold ${
                      regStatus.ok
                        ? "border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)]"
                        : "border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
                    }`}
                  >
                    {regStatus.text}{" "}
                    {regStatus.ok && (
                      <button type="button" onClick={() => setRoute("/login")} className="underline ml-2 font-bold">
                        Sign in now →
                      </button>
                    )}
                  </div>
                )}
              </form>

              {/* Right: Plain-English Guide */}
              <div className="md:col-span-4 sharp-card p-6 space-y-4">
                <div className="font-mono text-xs font-bold uppercase text-[var(--verve-primary)]">What Happens Next</div>
                <ol className="space-y-3 text-xs leading-relaxed">
                  <li className="p-2.5 border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)]">
                    <b>1. Instant College Check:</b> Official domains (`@nitdemo.ac.in`) or valid invite codes activate right away.
                  </li>
                  <li className="p-2.5 border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)]">
                    <b>2. Separate College Silo:</b> Each college’s student data stays strictly inside its own isolated tenant.
                  </li>
                  <li className="p-2.5 border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)]">
                    <b>3. Clear Decisions:</b> Every eligibility check and skill score shows exact plain-English reasons.
                  </li>
                </ol>
              </div>
            </div>
      </div>
    );
  };

  const renderInfoPage = (pageRoute: "/privacy" | "/terms" | "/security") => {
    const page = INFO_PAGES.find((p) => p.route === pageRoute) || INFO_PAGES[0];
    const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setRoute("/")}
            className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]"
          >
            ← Back to Home
          </button>
          <div className="flex flex-wrap gap-2">
            {INFO_PAGES.map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => setRoute(item.route)}
                className={`sharp-btn px-3 py-1.5 text-xs font-bold ${
                  item.route === page.route ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"
                }`}
              >
                {item.tabLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="sharp-card p-6 sm:p-8 space-y-6">
          <div className="border-b-2 border-[var(--verve-border)] pb-4 space-y-2">
            <span className="inline-block font-mono text-[11px] font-bold px-2.5 py-0.5 bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] border border-[var(--status-verified-border)]">
              {page.badge}
            </span>
            <h1 className="font-headline font-bold text-2xl sm:text-3xl">{page.title}</h1>
            <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{page.summary}</p>
          </div>

          <div className="space-y-4">
            {page.sections.map((sec) => (
              <div key={sec.heading} className="p-4 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] space-y-1.5">
                <h2 className="font-headline font-bold text-base">{sec.heading}</h2>
                <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="sharp-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with one of the mock accounts or register a new account to open your live workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to Sign In →
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        <div className="sharp-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="font-mono text-[11px] uppercase text-[var(--verve-primary)] font-bold">
              {user.role} · {user.college_name}
            </div>
            <h1 className="font-headline font-bold text-2xl">{user.full_name}</h1>
            <p className="text-xs text-[var(--verve-text-muted)] font-mono">{user.email} · Tenant: {user.college_id}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(user.role === "STUDENT") && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/dashboard" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Dashboard
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${route === "/student/mock-drive" ? "bg-[var(--verve-primary)] text-white" : "bg-[var(--verve-surface)]"}`}
                >
                  Practice Drive
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button onClick={handleLogout} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]">
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3 rounded-md border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3 rounded-md border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {(route === "/student/dashboard" || route === "/student/mock-drive") && portalData && (
          <div className="space-y-6">
            {route === "/student/dashboard" ? (
              <div className="grid md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                    <h2 className="font-headline font-bold text-lg">Skills &amp; Proof ({portalData.skills?.length || 0})</h2>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          const r = await verveApi.generateResume(token);
                          setActionMsg(`1-Click Resume generated (${r.verified_skills.length} verified skills).`);
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        1-Click Resume
                      </button>
                      <button
                        onClick={async () => {
                          const cur = Boolean(portalData.student?.github_consent);
                          await verveApi.updatePrivacyConsent(token, !cur, Boolean(portalData.student?.leetcode_consent));
                          setActionMsg(`GitHub consent ${!cur ? "enabled" : "revoked"}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        {portalData.student?.github_consent ? "Revoke GitHub" : "Enable GitHub"}
                      </button>
                    </div>
                  </div>

                  {portalData.skills?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No skills or proofs recorded yet. Submit a skill below to send it to your faculty evaluator.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {portalData.skills?.map((s: any) => (
                        <div key={s.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold">{s.skill} (Level {s.level})</div>
                            <div className="text-[var(--verve-text-muted)]">{s.evidence_summary}</div>
                          </div>
                          <span className="px-2 py-0.5 text-[10px] font-mono font-bold border border-[var(--verve-border)]">{s.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      await verveApi.submitStudentSkill(token, newSkill.skill, newSkill.level, newSkill.evidence_tier, newSkill.evidence_summary);
                      setActionMsg(`Submitted ${newSkill.skill} for verification.`);
                      setNewSkill({ skill: "", level: 3, evidence_tier: "MENTOR_ATTESTED", evidence_summary: "" });
                      refreshPortalData();
                    }}
                    className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                  >
                    <div className="text-xs font-bold">Submit Skill Proof</div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        required
                        placeholder="Skill (e.g. Python)"
                        value={newSkill.skill}
                        onChange={(e) => setNewSkill({ ...newSkill, skill: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      />
                      <select
                        value={newSkill.evidence_tier}
                        onChange={(e) => setNewSkill({ ...newSkill, evidence_tier: e.target.value })}
                        className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                      >
                        <option value="LIVE_CODING">Live Coding</option>
                        <option value="MENTOR_ATTESTED">Mentor Attested</option>
                        <option value="MCQ_ASSESSED">MCQ Assessed</option>
                        <option value="DECLARED">Declared Only</option>
                      </select>
                    </div>
                    <input
                      required
                      placeholder="Evidence summary or repository link"
                      value={newSkill.evidence_summary}
                      onChange={(e) => setNewSkill({ ...newSkill, evidence_summary: e.target.value })}
                      className="w-full px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Submit Skill Evidence
                    </button>
                  </form>
                </div>

                <div className="md:col-span-6 sharp-card p-6 space-y-4">
                  <div className="border-b border-[var(--verve-border)] pb-3 flex items-center justify-between">
                    <h2 className="font-headline font-bold text-lg">Placement Drives ({portalData.drives?.length || 0})</h2>
                    <span className="font-mono text-xs text-[var(--verve-text-muted)]">
                      Roll #{portalData.student?.roll_number} · CGPA {portalData.student?.cgpa}
                    </span>
                  </div>
                  {portalData.drives?.length === 0 ? (
                    <p className="text-xs text-[var(--verve-text-muted)] py-3">
                      No placement drives have been published by your T&amp;P office yet.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {portalData.drives?.map((d: any) => (
                        <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-2">
                          <div className="flex justify-between font-bold">
                            <span>{d.company_name} · {d.role_title}</span>
                            <span className="font-mono">{d.slot_date}</span>
                          </div>
                          <div>Match: <b>{d.match.verified_match_pct}%</b> · Proof Checked: <b>{d.match.evidence_completeness_pct}%</b></div>
                          {!d.eligibility.eligible && (
                            <div className="space-y-2 pt-1">
                              <div className="text-[var(--status-disputed-text)]">{d.eligibility.fail_reasons[0]?.message}</div>
                              <div className="flex gap-2">
                                <input
                                  placeholder="Reason for T&P eligibility review..."
                                  value={appealReason}
                                  onChange={(e) => setAppealReason(e.target.value)}
                                  className="flex-1 px-2.5 py-1.5 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                                />
                                <button
                                  onClick={async () => {
                                    const res = await verveApi.submitAppeal(token, d.id, appealReason);
                                    setActionMsg(`Review request ${res.appeal_id} sent to T&P.`);
                                  }}
                                  className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
                                >
                                  Request Review
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Practice Code Submission</h2>
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={textOnlyMock} onChange={(e) => setTextOnlyMock(e.target.checked)} />
                    Text-Only Interview Mode
                  </label>
                </div>
                <textarea
                  rows={8}
                  value={mockCode}
                  onChange={(e) => setMockCode(e.target.value)}
                  placeholder="Write your solution code here..."
                  className="w-full p-3 rounded-md border border-[var(--verve-border)] bg-slate-900 text-slate-100 font-mono text-xs"
                />
                <button
                  onClick={async () => {
                    const res = await verveApi.submitMockDrive(token, mockCode, textOnlyMock);
                    setActionMsg(`Practice attempt ${res.attempt_id} recorded: ${res.report.round2_coding.score}/100`);
                  }}
                  className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                >
                  Submit Solution
                </button>
              </div>
            )}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-4 gap-4">
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Students</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_students ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Published Drives</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.total_drives ?? 0}</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Verified Coverage</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.verified_skill_coverage_pct ?? 0}%</div>
              </div>
              <div className="sharp-card p-4">
                <div className="text-[11px] font-mono text-[var(--verve-text-muted)] uppercase">Pending Approvals</div>
                <div className="font-headline font-bold text-2xl mt-1">{portalData.kpis?.pending_hitl_count ?? 0}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                  <h2 className="font-headline font-bold text-lg">Approvals Queue ({portalData.hitl_queue?.length || 0})</h2>
                  <button
                    onClick={async () => {
                      const exp = await verveApi.naacExport(token);
                      setActionMsg(`NAAC Summary Exported: ${exp.placed_students}/${exp.total_graduating} students (${exp.placement_rate_pct}%).`);
                    }}
                    className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                  >
                    Export NAAC
                  </button>
                </div>
                {portalData.hitl_queue?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No pending appeals or approvals.</p>
                ) : (
                  portalData.hitl_queue?.map((h: any) => (
                    <div key={h.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--status-pending-bg)] text-xs space-y-2">
                      <div className="font-bold">{h.title}</div>
                      <div>{h.driver_text}</div>
                      {h.status === "PENDING" ? (
                        <div className="flex gap-2">
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "APPROVED");
                              setActionMsg(`Approved ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold"
                          >
                            Approve
                          </button>
                          <button
                            onClick={async () => {
                              await verveApi.decideHitl(token, h.id, "DISMISSED");
                              setActionMsg(`Dismissed ${h.id}`);
                              refreshPortalData();
                            }}
                            className="sharp-btn px-2.5 py-1 bg-[var(--verve-surface)] text-xs font-bold"
                          >
                            Dismiss
                          </button>
                        </div>
                      ) : (
                        <span className="font-mono text-[11px] font-bold">Status: {h.status}</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="md:col-span-6 sharp-card p-6 space-y-4">
                <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                  Placement Drives ({portalData.drives?.length || 0})
                </h2>
                {portalData.drives?.length === 0 ? (
                  <p className="text-xs text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="space-y-2">
                    {portalData.drives?.map((d: any) => (
                      <div key={d.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between">
                        <div>
                          <div className="font-bold">{d.company_name}</div>
                          <div className="text-[var(--verve-text-muted)]">{d.role_title}</div>
                        </div>
                        <span className="font-mono">{d.slot_date}</span>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await verveApi.createDrive(token, newDrive);
                    setActionMsg(`Published drive for ${newDrive.company_name}.`);
                    setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                    refreshPortalData();
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-xs font-bold">Publish Placement Drive</div>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      placeholder="Company Name"
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      placeholder="Role Title"
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="date"
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                    <input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="px-3 py-2 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface)] text-xs"
                    />
                  </div>
                  <button type="submit" className="sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold">
                    Publish Drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/recruiter/candidates" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Candidates in Tenant ({portalData.candidates?.length || 0})
            </h2>
            {portalData.candidates?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">No candidates found in this college tenant.</p>
            ) : (
              <div className="grid sm:grid-cols-2 gap-4">
                {portalData.candidates?.map((c: any) => (
                  <div key={c.student_id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs space-y-1.5">
                    <div className="font-bold text-sm">{c.full_name} · #{c.roll_number}</div>
                    <div className="text-[var(--verve-text-muted)]">Branch: {c.branch} · CGPA: {c.cgpa}</div>
                    <div>Verified Skills: <b>{c.verified_skills?.length || 0}</b> · Match: <b>{c.match?.verified_match_pct ?? 0}%</b></div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className="sharp-card p-6 space-y-4">
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Faculty Evaluation Queue ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-xs text-[var(--verve-text-muted)]">
                No student skill proofs waiting in the evaluation queue.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-sm">{q.full_name} (#{q.roll_number}) · {q.skill}</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "VERIFIED", 4.0, "Verified by faculty rubric.");
                          setActionMsg(`Verified ${q.skill} for ${q.full_name}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-primary)] text-white text-xs font-bold"
                      >
                        Mark Verified
                      </button>
                      <button
                        onClick={async () => {
                          await verveApi.submitEvaluatorReview(token, q.id, "NEEDS_MORE_EVIDENCE", 2.0, "Please attach additional proof.");
                          setActionMsg(`Requested more evidence for ${q.skill}.`);
                          refreshPortalData();
                        }}
                        className="sharp-btn px-3 py-1.5 bg-[var(--verve-surface)] text-xs font-bold"
                      >
                        Needs Evidence
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Registered Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-xs flex justify-between items-center">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain} · AISHE {c.aishe_code}</div>
                  </div>
                  <span className="px-2 py-0.5 font-mono text-[10px] font-bold border border-[var(--verve-border)]">{c.status}</span>
                </div>
              ))}
            </div>
            <div className="md:col-span-6 sharp-card p-6 space-y-3">
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Audit Ledger: {portalData.ledger_verification?.valid ? "VALID" : "TAMPERED"} ({portalData.ledger_verification?.checked_blocks ?? 0} blocks)
              </h2>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-xs text-[var(--verve-text-muted)]">
                  No ledger events recorded yet. Events are appended automatically as users verify skills or publish drives.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 10).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-[11px]">
                    #{b.block_index} · {b.event_type} · {String(b.block_hash).slice(0, 16)}...
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--verve-bg)] text-[var(--verve-text)]">
      {/* Sharp Minimalist Top Navbar with Custom SVG Logo Everywhere */}
      <header className="sticky top-0 z-50 border-b border-[var(--verve-border)] bg-[var(--verve-surface)] px-4 py-2 flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => setRoute("/")} className="flex items-center gap-2.5 text-left">
          <img
            src="/verve-logo.svg"
            alt="VERVE Logo"
            className="w-9 h-9 object-contain bg-slate-950 p-1 rounded-md border border-[var(--verve-border)] border-b-2 border-b-[var(--verve-bevel)]"
          />
          <div className="leading-tight">
            <div className="font-headline font-bold text-sm tracking-tight">VERVE</div>
            <div className="font-mono text-[10px] text-[var(--verve-text-muted)]">
              API {backendStatus === "online" ? "Connected" : backendStatus}
            </div>
          </div>
        </button>

        {/* Clean Route Switcher - Home Only */}
        <nav className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => setRoute("/")}
            className={`px-3 py-1.5 text-xs font-headline font-bold rounded-md border transition-all ${
              route === "/"
                ? "border-emerald-800/40 border-b-[3px] border-b-emerald-950/60 bg-[var(--verve-primary)] text-white"
                : "border-transparent text-[var(--verve-text-muted)] hover:border-[var(--verve-border)] hover:text-[var(--verve-text)]"
            }`}
          >
            Home
          </button>
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setDarkMode((d) => !d)}
            className="sharp-btn px-2.5 py-1.5 text-xs font-bold bg-[var(--verve-surface-elevated)]"
          >
            {darkMode ? "Light" : "Dark"}
          </button>
          {user ? (
            <>
              <button
                onClick={() => routeToRoleHome(user.role)}
                className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
              >
                {user.full_name} ({user.role})
              </button>
              <button
                onClick={handleLogout}
                className="sharp-btn px-2.5 py-1.5 text-xs font-bold bg-[var(--verve-surface)]"
              >
                Sign Out
              </button>
            </>
          ) : (
            <button
              onClick={() => setRoute("/login")}
              className="sharp-btn px-3 py-1.5 bg-[var(--verve-secondary)] text-white text-xs font-bold"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 relative flex flex-col">
        {route === "/" ? (
          <iframe
            key={activeMeta.pageFile}
            src={activeMeta.pageFile}
            title={activeMeta.label}
            onLoad={(e) => syncIframeTheme(e.currentTarget)}
            className="w-full min-h-[calc(100vh-58px)] border-0 bg-[var(--verve-bg)]"
          />
        ) : route === "/login" ? (
          renderLoginWorkspace()
        ) : route === "/register" ? (
          renderRegisterWorkspace()
        ) : route === "/privacy" || route === "/terms" || route === "/security" ? (
          renderInfoPage(route)
        ) : (
          renderPortalWorkspace()
        )}
      </div>
    </div>
  );
}
