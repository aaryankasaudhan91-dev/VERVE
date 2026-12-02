import React, { useEffect, useState } from "react";
import { AuthUser, verveApi } from "./api/client";
import { HomePage } from "./pages/HomePage";
import { InfoPages } from "./pages/InfoPages";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import {
  AdminDashboardPage,
  EvaluatorReviewPage,
  RecruiterCandidatesPage,
  TpDashboardPage
} from "./pages/RolePortals";
import { MockDrivePage, StudentDashboardPage } from "./pages/StudentPages";
import { PortalRoute, RegisterType, USER_ROLES } from "./types";

const PUBLIC_NAV_ITEMS: Array<{ r: PortalRoute; label: string }> = [
  { r: "/", label: "Home" },
  { r: "/register", label: "Register" },
  { r: "/privacy", label: "Privacy" },
  { r: "/terms", label: "Terms" },
  { r: "/security", label: "Security" }
];

const ROLE_NAV_ITEMS: Record<AuthUser["role"], Array<{ r: PortalRoute; label: string }>> = {
  STUDENT: [
    { r: "/student/dashboard", label: "Readiness Studio" },
    { r: "/student/mock-drive", label: "Coding Arena" },
    { r: "/", label: "Showcase Home" },
    { r: "/privacy", label: "My Privacy" },
    { r: "/security", label: "Security" }
  ],
  TP_OFFICER: [
    { r: "/tp/dashboard", label: "T&P Command" },
    { r: "/", label: "Showcase Home" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/privacy", label: "Privacy" },
    { r: "/security", label: "Security" }
  ],
  COLLEGE_ADMIN: [
    { r: "/tp/dashboard", label: "College Command" },
    { r: "/", label: "Showcase Home" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/privacy", label: "Privacy" },
    { r: "/security", label: "Security" }
  ],
  EVALUATOR: [
    { r: "/evaluator/review/1", label: "Rubric Workbench" },
    { r: "/", label: "Showcase Home" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/security", label: "Security" }
  ],
  RECRUITER: [
    { r: "/recruiter/candidates", label: "Talent Radar" },
    { r: "/", label: "Showcase Home" },
    { r: "/privacy", label: "Privacy" },
    { r: "/terms", label: "Terms" }
  ],
  SUPER_ADMIN: [
    { r: "/admin/dashboard", label: "Audit & Tenants" },
    { r: "/", label: "Showcase Home" },
    { r: "/security", label: "Security Matrix" },
    { r: "/privacy", label: "Privacy Flow" },
    { r: "/terms", label: "Terms" }
  ]
};

const ROLE_NAV_GRAD: Record<AuthUser["role"], string> = {
  STUDENT: "from-emerald-400 to-cyan-500 text-slate-950",
  TP_OFFICER: "from-cyan-500 to-blue-600 text-white",
  COLLEGE_ADMIN: "from-blue-600 to-indigo-600 text-white",
  EVALUATOR: "from-emerald-400 to-amber-500 text-slate-950",
  RECRUITER: "from-violet-600 to-fuchsia-500 text-white",
  SUPER_ADMIN: "from-fuchsia-500 to-blue-600 text-white"
};

const PORTAL_ROUTES_SET = new Set<PortalRoute>([
  "/student/dashboard",
  "/student/mock-drive",
  "/tp/dashboard",
  "/recruiter/candidates",
  "/evaluator/review/1",
  "/admin/dashboard"
]);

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

  const [selectedRole, setSelectedRole] = useState<string>("STUDENT");
  const [email, setEmail] = useState("aarav.sharma@nitdemo.ac.in");
  const [password, setPassword] = useState("");
  const [mfaChallenge, setMfaChallenge] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [forgotMode, setForgotMode] = useState(false);
  const [authMsg, setAuthMsg] = useState("");
  const [authErr, setAuthErr] = useState("");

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
    dpdp_consent: true,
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

  const [portalData, setPortalData] = useState<any>(null);
  const [portalErr, setPortalErr] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [appealReason, setAppealReason] = useState("");
  const [mockCode, setMockCode] = useState("");
  const [textOnlyMock, setTextOnlyMock] = useState(false);
  const [newSkill, setNewSkill] = useState({
    skill: "",
    level: 3,
    evidence_tier: "MENTOR_ATTESTED",
    evidence_summary: ""
  });
  const [newDrive, setNewDrive] = useState({
    company_name: "",
    role_title: "",
    slot_date: "",
    min_cgpa: 6.5
  });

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

  const routeToRoleHome = (role: AuthUser["role"]) => {
    if (role === "STUDENT") setRoute("/student/dashboard");
    else if (role === "TP_OFFICER" || role === "COLLEGE_ADMIN") setRoute("/tp/dashboard");
    else if (role === "EVALUATOR") setRoute("/evaluator/review/1");
    else if (role === "RECRUITER") setRoute("/recruiter/candidates");
    else if (role === "SUPER_ADMIN") setRoute("/admin/dashboard");
  };

  const handleHomeNavigate = (
    targetRoute: PortalRoute,
    options?: { registerType?: RegisterType; role?: string }
  ) => {
    if (targetRoute === "/register" && options?.registerType) {
      setRegisterType(options.registerType);
      setRegStatus(null);
    }
    if (targetRoute === "/login") {
      if (user && (!options?.role || user.role === options.role)) {
        routeToRoleHome(user.role);
        return;
      }
      if (options?.role) {
        const matchedRole = USER_ROLES.find((r) => r.role === options.role);
        if (matchedRole) {
          setSelectedRole(matchedRole.role);
          setEmail(matchedRole.email);
          setMfaChallenge(null);
          setAuthErr("");
        }
      }
    }
    setRoute(targetRoute);
  };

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

  const handleLogout = async () => {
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
    setActionMsg("");
    setPortalErr("");
    setAuthMsg("Signed out and server session revoked.");
    setRoute("/");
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
        setRegStatus({ ok: true, text: `${res.message} • College ID: ${res.college_id}` });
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

  const isPortalView = Boolean(user && token && PORTAL_ROUTES_SET.has(route));
  const activeNavItems = user ? ROLE_NAV_ITEMS[user.role] : PUBLIC_NAV_ITEMS;
  const activeGrad = user ? ROLE_NAV_GRAD[user.role] : "from-emerald-400 via-cyan-500 to-blue-600 text-slate-950";

  /* SHELL B: LEFT VERTICAL APP-SHELL SIDEBAR FOR LOGGED-IN PORTAL VIEWS */
  if (isPortalView && user && token) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row prism-beam-bg text-[var(--verve-text)]">
        {/* Left Vertical Obsidian Sidebar */}
        <aside className="lg:w-64 bg-[#060918] text-white border-b lg:border-b-0 lg:border-r border-cyan-500/25 p-5 flex flex-col justify-between gap-6 shrink-0">
          <div className="space-y-6">
            <button onClick={() => setRoute("/")} className="flex items-center gap-3 text-left w-full">
              <div className="w-10 h-10 rounded-xl bg-white p-1 shrink-0">
                <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
              </div>
              <div>
                <div className="font-headline font-bold text-base tracking-tight">VERVE OS</div>
                <div className="font-mono text-[10px] text-cyan-300 flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${backendStatus === "online" ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
                  {user.college_id}
                </div>
              </div>
            </button>

            {/* User Identity Card */}
            <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10 space-y-1">
              <span className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-mono font-bold bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]}`}>
                {user.role}
              </span>
              <div className="font-headline font-bold text-sm truncate pt-1">{user.full_name}</div>
              <div className="font-mono text-[10px] text-slate-400 truncate">{user.college_name}</div>
            </div>

            {/* Role-Specific Vertical Nav */}
            <nav className="flex lg:flex-col flex-wrap gap-1.5">
              {activeNavItems.map((item) => {
                const active = route === item.r;
                return (
                  <button
                    key={`${item.r}-${item.label}`}
                    onClick={() => setRoute(item.r)}
                    className={`px-3.5 py-2.5 rounded-xl text-left text-xs font-headline font-bold transition-all ${
                      active
                        ? `bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]} shadow-lg`
                        : "text-slate-300 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex lg:flex-col gap-2 pt-4 border-t border-white/10">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold"
            >
              {darkMode ? "☀ Switch to Light" : "☾ Switch to Dark"}
            </button>
            <button
              onClick={handleLogout}
              className="w-full py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        </aside>

        {/* Portal Main Workspace */}
        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-5">
          {actionMsg && (
            <div className="p-3.5 rounded-2xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
              {actionMsg}
            </div>
          )}
          {portalErr && (
            <div className="p-3.5 rounded-2xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
              {portalErr}
            </div>
          )}

          {route === "/student/dashboard" && portalData && (
            <StudentDashboardPage
              token={token}
              user={user}
              portalData={portalData}
              newSkill={newSkill}
              setNewSkill={setNewSkill}
              appealReason={appealReason}
              setAppealReason={setAppealReason}
              setActionMsg={setActionMsg}
              refreshPortalData={refreshPortalData}
              onLogout={handleLogout}
              onNavigate={setRoute}
            />
          )}

          {route === "/student/mock-drive" && portalData && (
            <MockDrivePage
              token={token}
              mockCode={mockCode}
              setMockCode={setMockCode}
              textOnlyMock={textOnlyMock}
              setTextOnlyMock={setTextOnlyMock}
              setActionMsg={setActionMsg}
              onNavigate={setRoute}
            />
          )}

          {route === "/tp/dashboard" && portalData && (
            <TpDashboardPage
              token={token}
              portalData={portalData}
              newDrive={newDrive}
              setNewDrive={setNewDrive}
              setActionMsg={setActionMsg}
              refreshPortalData={refreshPortalData}
            />
          )}

          {route === "/recruiter/candidates" && portalData && <RecruiterCandidatesPage portalData={portalData} />}

          {route === "/evaluator/review/1" && portalData && (
            <EvaluatorReviewPage
              token={token}
              portalData={portalData}
              setActionMsg={setActionMsg}
              refreshPortalData={refreshPortalData}
            />
          )}

          {route === "/admin/dashboard" && portalData && (
            <AdminDashboardPage
              token={token}
              portalData={portalData}
              setActionMsg={setActionMsg}
              refreshPortalData={refreshPortalData}
            />
          )}
        </main>
      </div>
    );
  }

  /* SHELL A: FLOATING CENTERED CAPSULE DOCK FOR PUBLIC / AUTH ROUTES */
  return (
    <div className="min-h-screen flex flex-col prism-beam-bg text-[var(--verve-text)]">
      <div className="px-4 sm:px-6 pt-4 sticky top-0 z-50">
        <header className="max-w-5xl mx-auto prism-glass px-4 py-2 rounded-full flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setRoute("/")} className="flex items-center gap-2.5 text-left pl-1">
            <div className="w-9 h-9 rounded-full bg-white p-1 border border-cyan-500/40 shadow-sm">
              <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
            </div>
            <div className="leading-tight hidden sm:block">
              <div className="font-headline font-extrabold text-sm tracking-tight">VERVE</div>
              <div className="font-mono text-[9px] text-[var(--verve-text-muted)] flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${backendStatus === "online" ? "bg-emerald-500" : "bg-amber-500"}`} />
                {backendStatus}
              </div>
            </div>
          </button>

          <nav className="flex flex-wrap items-center gap-1">
            {activeNavItems.map((item) => {
              const active = route === item.r;
              return (
                <button
                  key={`${item.r}-${item.label}`}
                  onClick={() => setRoute(item.r)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-headline font-bold transition-all ${
                    active ? `bg-gradient-to-r ${activeGrad} shadow` : "text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface-elevated)]"
            >
              {darkMode ? "☀" : "☾"}
            </button>
            {user ? (
              <button
                onClick={() => routeToRoleHome(user.role)}
                className={`prism-glow-btn px-4 py-1.5 bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]} text-xs font-bold`}
              >
                Open Portal →
              </button>
            ) : (
              <button
                onClick={() => setRoute("/login")}
                className="prism-glow-btn px-4 py-1.5 bg-gradient-to-r from-cyan-500 via-blue-600 to-fuchsia-500 text-white text-xs font-bold"
              >
                Sign In
              </button>
            )}
          </div>
        </header>
      </div>

      <div className="flex-1 flex flex-col">
        {route === "/" ? (
          <HomePage onNavigate={handleHomeNavigate} />
        ) : route === "/login" ? (
          <LoginPage
            selectedRole={selectedRole}
            setSelectedRole={setSelectedRole}
            email={email}
            setEmail={setEmail}
            password={password}
            setPassword={setPassword}
            mfaChallenge={mfaChallenge}
            setMfaChallenge={setMfaChallenge}
            otpCode={otpCode}
            setOtpCode={setOtpCode}
            forgotMode={forgotMode}
            setForgotMode={setForgotMode}
            authMsg={authMsg}
            setAuthMsg={setAuthMsg}
            authErr={authErr}
            setAuthErr={setAuthErr}
            onLogin={handleLogin}
            onMfaVerify={handleMfaVerify}
            onForgotSubmit={async (targetEmail) => {
              const res = await verveApi.forgotPassword(targetEmail);
              setAuthMsg(res.message);
            }}
            onNavigate={setRoute}
          />
        ) : route === "/register" ? (
          <RegisterPage
            registerType={registerType}
            setRegisterType={setRegisterType}
            colleges={colleges}
            regStatus={regStatus}
            setRegStatus={setRegStatus}
            stuForm={stuForm}
            setStuForm={setStuForm}
            colForm={colForm}
            setColForm={setColForm}
            staffForm={staffForm}
            setStaffForm={setStaffForm}
            recForm={recForm}
            setRecForm={setRecForm}
            onSubmit={handleRegisterSubmit}
            onNavigate={setRoute}
          />
        ) : route === "/privacy" || route === "/terms" || route === "/security" ? (
          <InfoPages route={route} onNavigate={setRoute} />
        ) : (
          <div className="max-w-md mx-auto px-4 py-20 text-center">
            <div className="prism-neon-card p-8 space-y-4">
              <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
              <p className="text-xs text-[var(--verve-text-muted)]">Sign in to enter this workspace.</p>
              <button
                onClick={() => setRoute("/login")}
                className="prism-glow-btn px-6 py-3 bg-gradient-to-r from-cyan-500 to-fuchsia-500 text-white text-xs font-bold"
              >
                Go to Sign In →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
