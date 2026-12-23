import React, { useEffect, useRef, useState } from "react";
import { AuthUser, verveApi } from "./api/client";
import AboutUsPage from "./AboutUsPage";
import HomePage from "./HomePage";
import { AgentPanel } from "./components/AgentPanel";
import { ConfirmButton, Figures, Message, Meter, Notice, StatusPill, saveBlob, day } from "./components/ui";
import { RecruiterPortal } from "./components/RecruiterPortal";
import { StudentPortal, StudentSubRoute } from "./components/StudentPortal";
import { CoursesPortal } from "./components/CoursesPortal";
import { TpExamGuardPortal } from "./components/TpExamGuardPortal";
import { CollegeAdminPortal } from "./components/CollegeAdminPortal";

type PortalRoute =
  | "/"
  | "/about"
  | "/login"
  | "/register"
  | "/privacy"
  | "/terms"
  | "/security"
  | "/student/dashboard"
  | "/student/courses"
  | "/student/mock-drive"
  | "/tp/dashboard"
  | "/tp/courses"
  | "/recruiter/candidates"
  | "/evaluator/review/1"
  | "/admin/dashboard";

type RegisterType = "student" | "college" | "staff" | "recruiter";

const USER_ROLES = [
  { role: "STUDENT", label: "Student", email: "aarav.sharma@nitdemo.ac.in", hint: "Prove skills, practise, take a mock drive and apply for jobs." },
  { role: "TP_OFFICER", label: "T&P Officer", email: "rajesh.rao@nitdemo.ac.in", hint: "Approve jobs, decide what the agent drafts and export NAAC figures. Needs a 6-digit code." },
  { role: "COLLEGE_ADMIN", label: "College Admin", email: "admin@nitdemo.ac.in", hint: "Approve accounts and courses for the college. Needs a 6-digit code." },
  { role: "EVALUATOR", label: "Faculty Evaluator", email: "priya.nair@nitdemo.ac.in", hint: "Check the evidence students send for their skills." },
  { role: "RECRUITER", label: "Recruiter", email: "hiring@acmecloud.example", hint: "Post jobs and find students whose skills are proven." },
  { role: "SUPER_ADMIN", label: "Super Admin", email: "governance@verve.example", hint: "See every college and check the audit record. Needs a 6-digit code." }
];

const MOCK_DEV_PASSWORD = "Verve#Campus2026!";

const REGISTER_TYPES: Array<{ id: RegisterType; title: string; subtitle: string }> = [
  { id: "student", title: "Student", subtitle: "Join with your college email" },
  { id: "college", title: "College", subtitle: "Register your university or institute" },
  { id: "staff", title: "Faculty or staff", subtitle: "Join as a placement officer or evaluator" },
  { id: "recruiter", title: "Recruiter", subtitle: "Sign up your company for campus hiring" }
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
    badge: "Designed around the DPDP Act 2023",
    title: "Privacy policy",
    summary: "Your work, academic records and personal details belong to your college’s space. Recruiters see them only while you allow it.",
    sections: [
      {
        heading: "Your consent",
        body: "Students choose whether recruiters can see their profile, and can change that at any time from the Privacy tab."
      },
      {
        heading: "Each college stays separate",
        body: "Records are stored against one college, and your sign-in decides which college you can reach."
      },
      {
        heading: "Your copy, or no copy",
        body: "Students can export their data or request erasure of their account."
      }
    ]
  },
  {
    route: "/terms",
    tabLabel: "Terms",
    badge: "For everyone who uses VERVE",
    title: "Terms of service",
    summary: "Clear rules for students, colleges, faculty evaluators, and recruiters to ensure transparent, merit-driven campus hiring.",
    sections: [
      {
        heading: "Original work",
        body: "Submissions, project repositories, and lab evaluations must represent original work. Fabricated metrics or tampered records invalidate verification status."
      },
      {
        heading: "People decide",
        body: "Automated eligibility and skill checks provide plain-English explanations. Final academic exceptions and placement appeals are always reviewed by T&P officers or faculty."
      },
      {
        heading: "The right to ask again",
        body: "Any student marked ineligible for a campus drive sees exact unmet criteria and may submit a formal review request directly to their college placement cell."
      }
    ]
  },
  {
    route: "/security",
    tabLabel: "Security",
    badge: "How records are protected",
    title: "Security",
    summary: "Separate college records, a second sign-in step for officers, and an audit trail that shows changes.",
    sections: [
      {
        heading: "A record that shows tampering",
        body: "Key decisions, such as skill reviews and job approvals, are linked with SHA-256 hashes. Editing an old entry makes the check fail."
      },
      {
        heading: "A second step for officers",
        body: "Placement officers, college admins and super admins enter a 6-digit code before they reach their dashboards."
      },
      {
        heading: "No selling of data",
        body: "VERVE has no advertising and does not sell student data."
      }
    ]
  }
];

const ROUTES: PortalRoute[] = ["/", "/about", "/login", "/register", "/privacy", "/terms", "/security", "/student/dashboard", "/tp/dashboard", "/recruiter/candidates", "/evaluator/review/1", "/admin/dashboard"];
const HOMES: Record<string, PortalRoute> = {
  STUDENT: "/student/dashboard", TP_OFFICER: "/tp/dashboard", COLLEGE_ADMIN: "/tp/dashboard",
  EVALUATOR: "/evaluator/review/1", RECRUITER: "/recruiter/candidates", SUPER_ADMIN: "/admin/dashboard",
};

/** The page named in the address bar, sent to the signed-in person's own workspace when it is a workspace page. */
const routeFromAddress = (): PortalRoute => {
  const wanted = window.location.hash.slice(1) as PortalRoute;
  if (!ROUTES.includes(wanted)) return "/";
  if (ROUTES.indexOf(wanted) < 7) return wanted;
  const raw = localStorage.getItem("verve_user");
  return raw ? HOMES[JSON.parse(raw).role] : wanted;
};

/** Remembers the open tab, so a refresh comes back to the same place. */
function useTab<T extends string>(key: string, start: T) {
  const [tab, setTab] = useState<T>(() => (sessionStorage.getItem(key) as T) || start);
  useEffect(() => sessionStorage.setItem(key, tab), [key, tab]);
  return [tab, setTab] as const;
}

const plain = (code: string) => {
  const words = String(code || "").replace(/_/g, " ").toLowerCase();
  return (words.charAt(0).toUpperCase() + words.slice(1)).replace(/\btp\b/gi, "T&P").replace(/\bmfa\b/gi, "MFA").replace(/\bnaac nirf\b/gi, "NAAC figures").replace(/^Auth /, "Sign-in: ");
};

export default function App() {
  const [route, setRoute] = useState<PortalRoute>(routeFromAddress);
  const [recruiterTab, setRecruiterTab] = useTab<"dashboard" | "roles" | "candidates" | "pipeline" | "profile" | "settings">("verve-rec-tab", "dashboard");
  const [studentTab, setStudentTab] = useTab<StudentSubRoute>("verve-stu-tab", "dashboard");
  const [examGuardActive, setExamGuardActive] = useState(false);
  const [tpTab, setTpTab] = useTab<"overview" | "examguard" | "courses">("verve-tp-tab", "overview");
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
  const [regStatus, setRegStatus] = useState<{ ok: boolean; text: string; canSignIn?: boolean } | null>(null);
  const [stuForm, setStuForm] = useState({
    full_name: "",
    email: "",
    college_id: "college-nit-demo",
    roll_number: "",
    branch: "CSE",
    batch_year: new Date().getFullYear() + 1,
    cgpa: "" as number | "",
    onboarding_mode: "DOMAIN" as "INVITE" | "DOMAIN",
    invite_code: "",
    password: "",
    dpdp_consent: false,
    is_minor: false,
    parental_consent: false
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
  const [actionMsg, setActionMsg] = useState<Message>(null);
  const [naac, setNaac] = useState<any | null>(null);
  const [reviews, setReviews] = useState<Record<string, { level: number; feedback: string }>>({});
  const [busy, setBusy] = useState(false);
  const [newDrive, setNewDrive] = useState({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });

  const examRef = useRef(false);
  examRef.current = examGuardActive;
  /** True when a running test must stay open. The test page shows its own warning. */
  const heldByTest = () => {
    if (examRef.current) window.dispatchEvent(new CustomEvent("examguard-nav-blocked"));
    return examRef.current;
  };
  const go = (target: PortalRoute) => {
    if (!heldByTest()) setRoute(target);
  };

  // Keep the address in step with the page, so refresh and the back button work
  useEffect(() => {
    if (window.location.hash.slice(1) !== route && !(route === "/" && !window.location.hash)) window.location.hash = route;
    const onAddress = () => {
      if (heldByTest()) window.location.hash = route;
      else setRoute(routeFromAddress());
    };
    window.addEventListener("hashchange", onAddress);
    return () => window.removeEventListener("hashchange", onAddress);
  }, [route]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    const onExpired = () => {
      setToken(null);
      setUser(null);
      setExamGuardActive(false);
      setAuthErr("Your session has ended. Please sign in again.");
      setRoute("/login");
    };
    window.addEventListener("verve-session-expired", onExpired);
    return () => window.removeEventListener("verve-session-expired", onExpired);
  }, []);

  const loadColleges = () => {
    verveApi
      .listColleges()
      .then((res) => setColleges(res.colleges || []))
      .catch(() => {});
  };

  useEffect(() => {
    const check = () => verveApi.health().then(() => setBackendStatus("online")).catch(() => setBackendStatus("offline"));
    check();
    const timer = window.setInterval(check, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (backendStatus === "online") loadColleges();
  }, [backendStatus]);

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

  /** Run an action, say how it went, then refresh the page. */
  const act = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    try {
      const text = await work();
      await refreshPortalData();
      setActionMsg({ ok: true, text });
    } catch (err: any) {
      setActionMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    refreshPortalData();
  }, [route, token]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [route]);

  useEffect(() => {
    if (!authMsg && !actionMsg?.ok) return;
    const timer = window.setTimeout(() => {
      setAuthMsg("");
      setActionMsg((m) => (m?.ok ? null : m));
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [authMsg, actionMsg]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthMsg("");
    setAuthErr("");
    try {
      const res = await verveApi.login(email, password, selectedRole);
      if (res.mfa_required && res.challenge_token) {
        setMfaChallenge(res.challenge_token);
        setOtpCode("");
      } else if (res.access_token && res.user) {
        localStorage.setItem("verve_token", res.access_token);
        localStorage.setItem("verve_user", JSON.stringify(res.user));
        setToken(res.access_token);
        setUser(res.user);
        setMfaChallenge(null);
        setPassword("");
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
      setPassword("");
      routeToRoleHome(res.user.role);
    } catch (err: any) {
      setAuthErr(err.message || "Invalid MFA code.");
    }
  };

  const routeToRoleHome = (role: AuthUser["role"]) => {
    go(HOMES[role]);
  };

  const handleLogout = async () => {
    if (heldByTest()) return;
    if (token) {
      try {
        await verveApi.logout(token);
      } catch {
        // ignore if already expired
      }
    }
    localStorage.removeItem("verve_token");
    localStorage.removeItem("verve_user");
    setToken(null);
    setUser(null);
    setPortalData(null);
    setActionMsg(null);
    setPortalErr("");
    setNaac(null);
    setStudentTab("dashboard");
    setRecruiterTab("dashboard");
    setTpTab("overview");
    setRoute("/");
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegStatus(null);
    try {
      if (registerType === "student") {
        const res = await verveApi.registerStudent({ ...stuForm, cgpa: Number(stuForm.cgpa) });
        setRegStatus({ ok: true, text: res.status === "ACTIVE" ? "Your account is ready." : "Account created. Your email is not from this college, so a college admin must approve it before you can sign in.", canSignIn: res.status === "ACTIVE" });
      } else if (registerType === "college") {
        const res = await verveApi.registerCollege(colForm);
        setRegStatus({ ok: true, text: res.message, canSignIn: res.status === "ACTIVE" });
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
      return (
      <main className="w-full max-w-6xl mx-auto px-4 sm:px-6 py-6">
        <div className="bento">
          <section className="tile c5 space-y-5">
            <h2 className="font-bold text-lg">I am signing in as</h2>
            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Role">
              {USER_ROLES.map((item) => (
                <button
                  key={item.role}
                  type="button"
                  aria-pressed={selectedRole === item.role}
                  onClick={() => {
                    setSelectedRole(item.role);
                    setEmail(item.email);
                    setMfaChallenge(null);
                    setForgotMode(false);
                    setPassword("");
                    setAuthMsg("");
                    setAuthErr("");
                  }}
                  className={`px-3.5 py-3 text-left text-sm font-semibold rounded-xl transition-colors ${
                    selectedRole === item.role ? "bg-[#17153b] text-white" : "bg-[var(--verve-surface-elevated)] hover:bg-[var(--verve-primary-subtle)]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <div className="well text-sm space-y-2">
              <div className="font-bold">Demo account</div>
              <p className="text-[var(--verve-text-muted)] leading-relaxed">{activeRoleMeta.hint}</p>
              <p className="break-all">{activeRoleMeta.email}</p>
              <button
                type="button"
                onClick={() => {
                  setEmail(activeRoleMeta.email);
                  setPassword(MOCK_DEV_PASSWORD);
                  setAuthErr("");
                }}
                className="btn btn-quiet !py-2"
              >
                Use demo account
              </button>
            </div>
            <p className="text-sm text-[var(--verve-text-muted)]">
              New here?{" "}
              <button onClick={() => setRoute("/register")} className="font-semibold text-indigo-600 hover:underline">Create an account</button>
            </p>
          </section>

          <section className="tile c7 !p-7 sm:!p-10 space-y-6">
            <div className="flex items-center gap-4">
              <img src="/verve-logo.svg" alt="" className="w-16 h-14 object-contain" />
              <h1 className="font-bold text-3xl">
                {forgotMode ? "Reset your password" : mfaChallenge ? "Enter your 6-digit code" : "Sign in to VERVE"}
              </h1>
            </div>

              {forgotMode ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    setAuthErr("");
                    try {
                      setAuthMsg((await verveApi.forgotPassword(email)).message);
                    } catch (err: any) {
                      setAuthErr(err.message);
                    }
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
                      Ask for help
                    </button>
                    <button type="button" onClick={() => { setForgotMode(false); setAuthMsg(""); setAuthErr(""); }} className="sharp-btn px-4 py-2.5 bg-[var(--verve-surface)] text-xs font-bold">
                      Back to sign in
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
                      <button type="button" onClick={() => { setForgotMode(true); setAuthErr(""); }} className="text-xs underline text-[var(--verve-text-muted)]">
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
                  <button type="submit" className={`w-full sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold`}>
                    Sign in as {activeRoleMeta.label.replace(/^[A-Z](?!&)/, (c) => c.toLowerCase())}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleMfaVerify} className="space-y-4">
                  <p className="text-xs text-[var(--verve-text-muted)]">
                    This account needs a second step. This demo does not send codes, so any 6 digits work.
                  </p>
                  <input
                    type="text"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    maxLength={6}
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                    autoFocus
                    aria-label="6-digit code"
                    placeholder="Enter 6-digit code"
                    className="w-full px-4 py-3 border border-[var(--verve-border)] rounded-md bg-[var(--verve-surface-elevated)] font-mono text-lg tracking-widest text-center"
                    required
                  />
                  <div className="flex gap-3">
                    <button type="submit" className="flex-1 sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold">
                      Continue
                    </button>
                    <button type="button" onClick={() => setMfaChallenge(null)} className="sharp-btn px-4 py-3 bg-[var(--verve-surface)] text-xs font-bold">
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {authErr && (
                <div className="p-3 rounded-xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
                  {authErr}
                </div>
              )}
              {authMsg && (
                <div className="p-3 rounded-xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
                  {authMsg}
                </div>
              )}
          </section>
        </div>
      </main>
    );
  };

  const renderRegisterWorkspace = () => {
  return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img src="/verve-logo.svg" alt="VERVE" className="w-16 h-14 object-contain" />
            <div>
              <h1 className="font-headline font-bold text-2xl sm:text-3xl">Create your account</h1>
              <p className="text-sm text-[var(--verve-text-muted)]">Choose who you are. The form changes to match.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRoute("/login")}
            className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]"
          >
            Already have an account? Sign in
          </button>
        </div>

            {/* 4 Distinct Multicolor Registration Types */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {REGISTER_TYPES.map((t) => {
                const active = registerType === t.id;
  return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setRegisterType(t.id);
                      setRegStatus(null);
                    }}
                    className={`p-4 text-left border rounded-2xl transition-colors ${
                      active
                        ? "bg-[#17153b] text-white border-[#17153b]"
                        : "bg-[var(--verve-surface)] border-[var(--verve-border)] hover:border-indigo-300"
                    }`}
                  >
                    <div className="font-headline font-bold text-base ">{t.title}</div>
                    <div className={`text-xs mt-1 ${active ? "text-white/90" : "text-[var(--verve-text-muted)]"}`}>{t.subtitle}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid md:grid-cols-12 gap-6 items-start">
              <form onSubmit={handleRegisterSubmit} className={`md:col-span-8 sharp-card p-6 sm:p-8 space-y-4`}>
                {registerType === "student" && (
                  <>
                    <h2 className="font-headline font-bold text-lg pb-1">Student account</h2>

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
                        <select value={stuForm.branch} onChange={(e) => setStuForm({ ...stuForm, branch: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          {["CSE", "IT", "AI-ML", "ECE"].map((b) => <option key={b}>{b}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Year you graduate</label>
                        <input required type="number" min="2024" max="2035" value={stuForm.batch_year || ""} onChange={(e) => setStuForm({ ...stuForm, batch_year: Number(e.target.value) })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Current CGPA</label>
                        <input required type="number" step="0.01" min="0" max="10" value={stuForm.cgpa} onChange={(e) => setStuForm({ ...stuForm, cgpa: e.target.value === "" ? "" : Number(e.target.value) })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold mb-1">Create Password (8+ characters)</label>
                      <input required minLength={8} type="password" value={stuForm.password} onChange={(e) => setStuForm({ ...stuForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>

                    <label className="flex items-start gap-2 text-xs p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                      <input required type="checkbox" checked={stuForm.dpdp_consent} onChange={(e) => setStuForm({ ...stuForm, dpdp_consent: e.target.checked })} className="mt-0.5" />
                      <span>I agree that my college can store and check my skill records. I can change what I share at any time.</span>
                    </label>
                    <label className="flex items-start gap-2 text-xs p-3 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] cursor-pointer">
                      <input type="checkbox" checked={stuForm.is_minor} onChange={(e) => setStuForm({ ...stuForm, is_minor: e.target.checked })} className="mt-0.5" />
                      <span>I am under 18.</span>
                    </label>
                    {stuForm.is_minor && (
                      <label className="flex items-start gap-2 text-xs p-3 rounded-md border border-amber-400 bg-amber-50 text-amber-950 cursor-pointer">
                        <input required type="checkbox" checked={stuForm.parental_consent} onChange={(e) => setStuForm({ ...stuForm, parental_consent: e.target.checked })} className="mt-0.5" />
                        <span>My parent or guardian agrees to this account.</span>
                      </label>
                    )}
                  </>
                )}

                {registerType === "college" && (
                  <>
                    <h2 className="font-headline font-bold text-lg pb-1">College account</h2>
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
                      <label className="block text-xs font-bold mb-1">Admin password (8 or more characters)</label>
                      <input required minLength={8} type="password" value={colForm.password} onChange={(e) => setColForm({ ...colForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                  </>
                )}

                {registerType === "staff" && (
                  <>
                    <h2 className="font-headline font-bold text-lg pb-1">Faculty or staff account</h2>
                    <div className="grid sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-bold mb-1">Full Name</label>
                        <input required value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} placeholder="Prof. Arjun Kulkarni" className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                      </div>
                      <div>
                        <label className="block text-xs font-bold mb-1">Staff Role</label>
                        <select value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as "TP_OFFICER" | "EVALUATOR" })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm">
                          <option value="EVALUATOR">Faculty / Skill Evaluator</option>
                          <option value="TP_OFFICER">Placement officer</option>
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
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Password (8+ characters)</label>
                      <input required minLength={8} type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} className="w-full px-3 py-2 border-2 border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm" />
                    </div>
                  </>
                )}

                {registerType === "recruiter" && (
                  <>
                    <h2 className="font-headline font-bold text-lg pb-1">Recruiter account</h2>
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

                <button type="submit" className={`w-full sharp-btn py-3 bg-[var(--verve-primary)] text-white text-sm font-bold`}>
                  Create account
                </button>

                {regStatus && (
                  <div
                    className={`p-3 rounded-xl border text-sm font-semibold ${
                      regStatus.ok
                        ? "border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)]"
                        : "border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
                    }`}
                  >
                    {regStatus.text}{" "}
                    {regStatus.canSignIn && (
                      <button type="button" onClick={() => setRoute("/login")} className="underline ml-2 font-bold">
                        Sign in now
                      </button>
                    )}
                  </div>
                )}
              </form>

              {/* Right: Plain-English Guide */}
              <div className="md:col-span-4 sharp-card  p-6 space-y-4">
                <div className="font-bold text-lg">What happens next</div>
                <ol className="space-y-3 text-xs leading-relaxed">
                  <li className="well text-sm">
                    <b>We check your college.</b> An email address from your college opens a student account straight away.
                  </li>
                  <li className="well text-sm">
                    <b>Some accounts wait for approval.</b> A college admin approves staff and recruiters before they can sign in.
                  </li>
                  <li className="well text-sm">
                    <b>You start with evidence.</b> Students add their first skill and send it to faculty.
                  </li>
                </ol>
              </div>
            </div>
      </div>
    );
  };

  const renderInfoPage = (pageRoute: "/privacy" | "/terms" | "/security") => {
    const page = INFO_PAGES.find((p) => p.route === pageRoute) || INFO_PAGES[0];
  return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setRoute("/")}
            className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]"
          >
            Back to home
          </button>
          <div className="flex flex-wrap gap-2">
            {INFO_PAGES.map((item) => {
              return (
                <button
                  key={item.route}
                  type="button"
                  onClick={() => setRoute(item.route)}
                  className={`sharp-btn px-3 py-1.5 text-xs font-bold ${
                    item.route === page.route ? "bg-[#17153b] text-white" : "bg-[var(--verve-surface)]"
                  }`}
                >
                  {item.tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        <div className={`sharp-card p-6 sm:p-8 space-y-6`}>
          <div className="border-b border-[var(--verve-border)] pb-4 space-y-2">
            <span className={`text-sm font-semibold text-[var(--verve-text-muted)]`}>
              {page.badge}
            </span>
            <h1 className="font-headline font-bold text-2xl sm:text-3xl">{page.title}</h1>
            <p className="text-sm text-[var(--verve-text-muted)] leading-relaxed">{page.summary}</p>
          </div>

          <div className="space-y-4">
            {page.sections.map((sec) => (
              <div key={sec.heading} className={`p-4 rounded-md border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] space-y-1.5`}>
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
            <h1 className="font-headline font-bold text-2xl">Please sign in</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in or create an account to open your workspace.
            </p>
            <button onClick={() => setRoute("/login")} className="sharp-btn px-5 py-2.5 bg-[var(--verve-primary)] text-white text-xs font-bold">
              Go to sign in
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="space-y-4 w-full">
        <div className="flex flex-wrap items-end justify-between gap-3 px-1">
          <div>
            <h1 className="font-bold text-3xl">{user.role === "EVALUATOR" ? "Evidence to review" : user.role === "SUPER_ADMIN" ? "Colleges and records" : "Placement overview"}</h1>
            <p className="text-sm text-[var(--verve-text-muted)] mt-1">{user.full_name}{user.role === "SUPER_ADMIN" ? "" : `, ${user.college_name}`}</p>
          </div>
          <button onClick={refreshPortalData} className="btn btn-quiet !py-2">Refresh</button>
        </div>

        <Notice msg={actionMsg} onClose={() => setActionMsg(null)} />
        {portalErr && (
          <div className="p-3 rounded-xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {portalErr}
          </div>
        )}

        {route === "/tp/dashboard" && portalData && (
          <div className="space-y-4">
            <div className="bento">
              <Figures items={[
                { label: "Waiting for you", value: portalData.kpis?.pending_hitl_count ?? 0, note: "decisions" },
                { label: "Students", value: portalData.kpis?.total_students ?? 0, note: "in your college" },
                { label: "Applications", value: portalData.kpis?.total_applications ?? 0, note: "across all jobs" },
                { label: "Interviewing", value: portalData.kpis?.interviewing ?? 0, note: "students" },
                { label: "Offers", value: portalData.kpis?.offers ?? 0, note: "students" },
                { label: "Checked skills", value: `${Math.round(portalData.kpis?.verified_skill_coverage_pct ?? 0)}%`, note: "of all recorded skills" }
              ]} />
              <AgentPanel token={token} queue={portalData.hitl_queue || []} onChange={(m) => { setActionMsg({ ok: true, text: m }); refreshPortalData(); }} />
              {portalData.industry_gaps?.length > 0 && (
                <section className="tile space-y-4">
                  <div>
                    <h2 className="font-bold text-lg">Skills companies want, and who can prove them</h2>
                    <p className="text-sm text-[var(--verve-text-muted)]">Share of your students with checked evidence, lowest first</p>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
                    {[...portalData.industry_gaps].sort((a: any, b: any) => a.batch_verified_pct - b.batch_verified_pct).slice(0, 6).map((g: any) => (
                      <div key={g.skill}>
                        <div className="flex justify-between text-sm mb-1.5"><span className="font-semibold">{g.skill}</span><span>{g.batch_verified_pct}%</span></div>
                        <Meter value={g.batch_verified_pct} label={`Students with proven ${g.skill}`} />
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            <div>
              <div className="tile space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="font-bold text-lg">Placement drives ({portalData.drives?.length || 0})</h2>
                  <div className="flex gap-2">
                    <button disabled={busy} onClick={() => act(async () => { setNaac(await verveApi.naacExport(token)); return "NAAC figures are ready below."; })} className="btn btn-quiet !py-2">NAAC figures</button>
                    <button disabled={busy} onClick={() => act(async () => { saveBlob(await verveApi.downloadFile(token, "/api/tp/naac-export/csv"), "naac-placements.csv"); return "Downloaded naac-placements.csv."; })} className="btn btn-quiet !py-2">Download CSV</button>
                  </div>
                </div>
                {naac && (
                  <dl className="well grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                    {([["Graduating students", naac.total_graduating], ["Placed", naac.placed_students], ["Placement rate", `${naac.placement_rate_pct}%`], ["Median pay", naac.median_ctc_lpa === null ? "No offers yet" : `${naac.median_ctc_lpa} LPA`]] as const).map(([k, v]) => (
                      <div key={k}><dt className="text-[var(--verve-text-muted)]">{k}</dt><dd className="font-bold text-lg">{v}</dd></div>
                    ))}
                  </dl>
                )}
                {portalData.drives?.length === 0 ? (
                  <p className="text-sm text-[var(--verve-text-muted)]">No placement drives published yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="sheet">
                      <thead><tr><th>Job</th><th>Company</th><th>Date</th><th>Status</th><th className="num">Applied</th><th className="num">Shortlisted</th><th className="num">Interviewing</th><th className="num">Offered</th></tr></thead>
                      <tbody>
                        {portalData.drives?.map((d: any) => (
                          <tr key={d.id}>
                            <td className="font-bold">{d.role_title}</td>
                            <td>{d.company_name}</td>
                            <td className="whitespace-nowrap">{day(d.slot_date)}</td>
                            <td><StatusPill status={d.status} /></td>
                            <td className="num">{d.stages?.total ?? 0}</td>
                            <td className="num">{d.stages?.SHORTLISTED ?? 0}</td>
                            <td className="num">{d.stages?.INTERVIEWING ?? 0}</td>
                            <td className="num">{d.stages?.OFFERED ?? 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    act(async () => {
                      await verveApi.createDrive(token, newDrive);
                      setNewDrive({ company_name: "", role_title: "", slot_date: "", min_cgpa: 6.5 });
                      return `${newDrive.role_title} at ${newDrive.company_name} is published.`;
                    });
                  }}
                  className="pt-3 border-t border-[var(--verve-border)] space-y-2.5"
                >
                  <div className="text-sm font-bold">Add a placement drive</div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                    <label className="text-sm">Company<input
                      required
                      value={newDrive.company_name}
                      onChange={(e) => setNewDrive({ ...newDrive, company_name: e.target.value })}
                      className="mt-1 w-full px-3 py-2 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-sm"
                    /></label>
                    <label className="text-sm">Job title<input
                      required
                      value={newDrive.role_title}
                      onChange={(e) => setNewDrive({ ...newDrive, role_title: e.target.value })}
                      className="mt-1 w-full px-3 py-2 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-sm"
                    /></label>
                    <label className="text-sm">Date<input
                      required
                      type="date"
                      min={new Date().toLocaleDateString("en-CA")}
                      value={newDrive.slot_date}
                      onChange={(e) => setNewDrive({ ...newDrive, slot_date: e.target.value })}
                      className="mt-1 w-full px-3 py-2 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-sm"
                    /></label>
                    <label className="text-sm">Lowest CGPA allowed<input
                      required
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      value={newDrive.min_cgpa}
                      onChange={(e) => setNewDrive({ ...newDrive, min_cgpa: Number(e.target.value) })}
                      className="mt-1 w-full px-3 py-2 border border-[var(--verve-border)] rounded-xl bg-[var(--verve-surface)] text-sm"
                    /></label>
                  </div>
                  <button type="submit" className={`sharp-btn px-4 py-2 bg-[var(--verve-primary)] text-white text-xs font-bold`}>
                    Publish drive
                  </button>
                </form>
              </div>
            </div>
          </div>
        )}

        {route === "/evaluator/review/1" && portalData && (
          <div className={`sharp-card p-6 space-y-4`}>
            <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
              Waiting for review ({portalData.queue?.length || 0})
            </h2>
            {portalData.queue?.length === 0 ? (
              <p className="text-sm text-[var(--verve-text-muted)]">
                Nothing to review right now.
              </p>
            ) : (
              <div className="space-y-3">
                {portalData.queue?.map((q: any) => (
                  <div key={q.id} className="p-4 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm grid md:grid-cols-2 gap-x-8 gap-y-4">
                    <div>
                      <div className="font-bold text-sm">{q.skill}, {q.full_name} ({q.roll_number})</div>
                      <div className="text-[var(--verve-text-muted)]">{q.evidence_summary}</div>
                      <div className="mt-1">Student says level {q.level}</div>
                      <div className="flex gap-3 pt-1 font-bold">
                        {q.evidence_url && (
                          <a href={q.evidence_url} target="_blank" rel="noopener noreferrer" className="underline break-all">{q.evidence_url}</a>
                        )}
                        {q.evidence_download_url && (
                          <button
                            onClick={() => act(async () => {
                              const blob = await verveApi.downloadFile(token, q.evidence_download_url);
                              const type = blob.type.split("/")[1]?.split(";")[0] || "";
                              saveBlob(blob, `${q.roll_number}-${q.skill}.${{ plain: "txt", jpeg: "jpg" }[type] || type || "file"}`);
                              return "Evidence downloaded.";
                            })}
                            className="underline"
                          >
                            Download evidence file
                          </button>
                        )}
                        {!q.has_evidence && <span>No evidence attached, so this cannot be verified.</span>}
                      </div>
                    </div>
                    {(() => {
                      const draft = reviews[q.id] || { level: Math.min(5, Math.max(1, Math.round(q.level))), feedback: "" };
                      const edit = (part: Partial<typeof draft>) => setReviews({ ...reviews, [q.id]: { ...draft, ...part } });
                      const send = (decision: "VERIFIED" | "NEEDS_MORE_EVIDENCE") => act(async () => {
                        await verveApi.submitEvaluatorReview(token, q.id, decision, draft.level, draft.feedback.trim());
                        return decision === "VERIFIED" ? `${q.skill} is verified at level ${draft.level} for ${q.full_name}.` : `${q.full_name} was asked for more evidence.`;
                      });
                      const ready = draft.feedback.trim().length >= 5 && !busy;
                      return (
                        <div className="space-y-2">
                          <label className="flex items-center gap-2 font-semibold">Level you confirm
                            <select value={draft.level} onChange={(e) => edit({ level: Number(e.target.value) })} className="px-3 py-1.5 rounded-lg border border-slate-300 font-normal">{[1, 2, 3, 4, 5].map((l) => <option key={l}>{l}</option>)}</select>
                          </label>
                          <textarea rows={2} aria-label={`Feedback for ${q.full_name}`} value={draft.feedback} onChange={(e) => edit({ feedback: e.target.value })} placeholder="What did you check? The student sees this." className="w-full px-3 py-2 rounded-lg border border-slate-300" />
                          <div className="flex flex-wrap gap-2">
                            <button disabled={!q.has_evidence || !ready} onClick={() => send("VERIFIED")} className="btn btn-primary !py-2 disabled:opacity-50">Verify skill</button>
                            <button disabled={!ready} onClick={() => send("NEEDS_MORE_EVIDENCE")} className="btn btn-quiet !py-2 disabled:opacity-50">Ask for more</button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {route === "/admin/dashboard" && portalData && (
          <div className="grid md:grid-cols-12 gap-4 items-start">
            <div className={`md:col-span-6 sharp-card p-6 space-y-3`}>
              <h2 className="font-headline font-bold text-lg border-b border-[var(--verve-border)] pb-3">
                Colleges ({portalData.colleges?.length || 0})
              </h2>
              {portalData.colleges?.map((c: any) => (
                <div key={c.id} className="p-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm flex justify-between items-center gap-2">
                  <div>
                    <div className="font-bold">{c.name}</div>
                    <div className="font-mono text-[var(--verve-text-muted)]">@{c.domain}, AISHE {c.aishe_code}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill status={c.status} />
                    {c.status !== "ACTIVE" ? (
                      <button
                        onClick={() => act(async () => { await verveApi.activateCollege(token, c.id); return `${c.name} is active.`; })}
                        className={`sharp-btn px-2 py-0.5 bg-[var(--verve-primary)] text-white text-xs font-bold`}
                      >
                        Activate
                      </button>
                    ) : (
                      <ConfirmButton
                        ask="Sign everyone out?"
                        onConfirm={() => act(async () => { await verveApi.suspendCollege(token, c.id); return `${c.name} is suspended and everyone there is signed out.`; })}
                        className="sharp-btn px-2 py-0.5 bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-bold"
                      >
                        Suspend
                      </ConfirmButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
            <div className={`md:col-span-6 sharp-card p-6 space-y-3`}>
              <div className="flex items-center justify-between border-b border-[var(--verve-border)] pb-3">
                <h2 className="font-headline font-bold text-lg">
                  Audit record: {portalData.ledger_verification?.valid ? "intact" : "changed"} ({portalData.ledger_verification?.checked_blocks ?? 0} entries)
                </h2>
                <button
                  onClick={() => act(async () => {
                    const v = await verveApi.verifyLedger(token);
                    if (!v.valid) throw new Error("The audit record was changed after it was written.");
                    return `The audit record is intact. ${v.checked_blocks} entries checked.`;
                  })}
                  className={`sharp-btn px-2.5 py-1 bg-[var(--verve-primary)] text-white text-xs font-bold`}
                >
                  Check now
                </button>
              </div>
              {portalData.ledger_blocks?.length === 0 ? (
                <p className="text-sm text-[var(--verve-text-muted)]">
                  Nothing recorded yet. Entries appear when people verify skills or publish jobs.
                </p>
              ) : (
                portalData.ledger_blocks?.slice(0, 8).map((b: any) => (
                  <div key={b.block_index} className="p-2.5 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] font-mono text-xs">
                    {b.block_index}. {plain(b.event_type)} <span className="text-[var(--verve-text-muted)]">{String(b.block_hash).slice(0, 12)}</span>
                  </div>
                ))
              )}
              {portalData.audit_logs?.length > 0 && (
                <div className="pt-2 border-t border-[var(--verve-border)] space-y-1.5">
                  <div className="text-xs font-bold">Recent activity ({portalData.audit_logs.length})</div>
                  {portalData.audit_logs.slice(0, 5).map((log: any) => (
                    <div key={log.id} className="p-2 rounded border border-[var(--verve-border)] bg-[var(--verve-surface)] font-mono text-xs">
                      {plain(log.action_type)}, {plain(log.actor_role).toLowerCase()}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col verve-light-bg text-[var(--verve-text)]">
      <header className="sticky top-0 z-40 px-3 sm:px-6 pt-3">
        <div className="spatial-glass max-w-[1232px] mx-auto rounded-2xl pl-3 pr-2.5 py-1.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <div className="flex items-center gap-1 sm:gap-5">
            <button onClick={() => go("/")} className="flex items-center gap-2.5" aria-label="VERVE home">
              <img src="/verve-logo.svg" alt="" className="w-16 h-[52px] object-contain" />
            </button>
            <nav className="flex items-center">
              {([["/", "Home"], ["/about", "About"]] as const).map(([target, label]) => (
                <button
                  key={target}
                  onClick={() => go(target)}
                  aria-current={route === target ? "page" : undefined}
                  className={`px-3 py-2 text-sm font-semibold rounded-lg ${route === target ? "text-indigo-600" : "text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"}`}
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            {backendStatus === "offline" && <span className="pill pill-disputed">Server offline</span>}
            <button onClick={() => setDarkMode((d) => !d)} className="px-3 py-2 text-sm font-semibold rounded-lg text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]">
              {darkMode ? "Light" : "Dark"}
            </button>
            {user ? (
              <>
                <button onClick={() => routeToRoleHome(user.role)} className="btn btn-primary !py-2 !px-4">My workspace</button>
                <button onClick={handleLogout} className="btn btn-quiet !py-2 !px-4">Sign out</button>
              </>
            ) : (
              <button onClick={() => setRoute("/login")} className="btn btn-primary !py-2 !px-4">Sign in</button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 relative flex flex-col">
        {route === "/" ? (
          <HomePage
            onRegister={(type) => {
              setRegisterType(type);
              setRegStatus(null);
              setRoute("/register");
            }}
            onLogin={() => (user ? routeToRoleHome(user.role) : setRoute("/login"))}
            onInfo={setRoute}
          />
        ) : route === "/about" ? (
          <AboutUsPage
            onNavigate={(target, regType) => {
              if (target === "/register" && regType) {
                setRegisterType(regType);
                setRegStatus(null);
              }
              setRoute(target);
            }}
          />
        ) : route === "/login" ? (
          renderLoginWorkspace()
        ) : route === "/register" ? (
          renderRegisterWorkspace()
        ) : route === "/privacy" || route === "/terms" || route === "/security" ? (
          renderInfoPage(route)
        ) : (route === "/student/courses" || route === "/tp/courses") && user && token ? (
          <div className="p-6 max-w-6xl mx-auto w-full">
            <CoursesPortal token={token} role={user.role} />
          </div>
        ) : user?.role === "STUDENT" && token ? (
          <div className="flex flex-col flex-1 min-h-[calc(100vh-56px)] spatial-workspace w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 gap-4">
            <div className="spatial-glass rounded-2xl px-2 py-1.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: "dashboard", label: "Dashboard" },
                  { id: "skills", label: "Skills" },
                  { id: "practice", label: "Practice" },
                  { id: "mock", label: "Mock drive" },
                  { id: "examguard", label: "Tests" },
                  { id: "courses", label: "Courses" },
                  { id: "drives", label: "Jobs" },
                  { id: "privacy", label: "Privacy" },
                  { id: "profile", label: "Profile" },
                ].map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      if (!heldByTest()) setStudentTab(item.id as StudentSubRoute);
                    }}
                    className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                      studentTab === item.id ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
            <main className="flex-1">
              <StudentPortal token={token} activeTab={studentTab} onSelectTab={setStudentTab} onExamActiveChange={setExamGuardActive} />
            </main>
          </div>
        ) : user?.role === "RECRUITER" && token ? (
          <div className="flex flex-col flex-1 min-h-[calc(100vh-56px)] spatial-workspace w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 gap-4">
            <div className="spatial-glass rounded-2xl px-2 py-1.5 flex flex-wrap items-center gap-1.5">
              {[
                { id: "dashboard", label: "Dashboard" },
                { id: "roles", label: "Post a job" },
                { id: "candidates", label: "Candidates" },
                { id: "pipeline", label: "Pipeline" },
                { id: "profile", label: "Profile" },
                { id: "settings", label: "Settings" },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setRecruiterTab(item.id as any)}
                  className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                    recruiterTab === item.id ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
            <main className="flex-1">
              <RecruiterPortal token={token} activeTab={recruiterTab} onSelectTab={setRecruiterTab} />
            </main>
          </div>
        ) : user?.role === "COLLEGE_ADMIN" && token ? (
          <CollegeAdminPortal token={token} />
        ) : user?.role === "TP_OFFICER" && token ? (
          <div className="flex flex-col flex-1 min-h-[calc(100vh-56px)] spatial-workspace w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 gap-4">
            <div className="spatial-glass rounded-2xl px-2 py-1.5 flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => { setTpTab("overview"); if (route === "/tp/courses") setRoute("/tp/dashboard"); }}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${tpTab === "overview" ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                Overview
              </button>
              <button
                onClick={() => { setTpTab("examguard"); if (route === "/tp/courses") setRoute("/tp/dashboard"); }}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${tpTab === "examguard" ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                Job approvals and tests
              </button>
              <button
                onClick={() => setTpTab("courses")}
                className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${tpTab === "courses" ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"}`}
              >
                Courses
              </button>
            </div>
            <main className="flex-1">
              {tpTab === "examguard" ? (
                <TpExamGuardPortal token={token} />
              ) : tpTab === "courses" ? (
                <CoursesPortal token={token} role={user.role} />
              ) : (
                renderPortalWorkspace()
              )}
            </main>
          </div>
        ) : (
          <main className="w-full max-w-7xl mx-auto px-3 sm:px-6 py-6">{renderPortalWorkspace()}</main>
        )}
      </div>
    </div>
  );
}
