import React, { useEffect, useRef, useState } from "react";
import { AuthUser, verveApi } from "./api/client";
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

const PORTAL_META: Record<string, { label: string; grad: string }> = {
  "/student/dashboard": { label: "Student Readiness Hub", grad: "from-emerald-500 to-cyan-500" },
  "/student/mock-drive": { label: "3-Round Coding Arena", grad: "from-cyan-500 to-violet-600" },
  "/tp/dashboard": { label: "T&P Executive Command Center", grad: "from-blue-600 to-cyan-500" },
  "/recruiter/candidates": { label: "Recruiter Talent Discovery", grad: "from-violet-600 to-fuchsia-500" },
  "/evaluator/review/1": { label: "Faculty Rubric Workbench", grad: "from-emerald-500 to-amber-500" },
  "/admin/dashboard": { label: "Super Admin & Audit Console", grad: "from-fuchsia-500 to-blue-600" }
};

const PUBLIC_NAV_ITEMS: Array<{ r: PortalRoute; label: string }> = [
  { r: "/", label: "Home" },
  { r: "/register", label: "Register" },
  { r: "/privacy", label: "Privacy" },
  { r: "/terms", label: "Terms" },
  { r: "/security", label: "Security" }
];

const ROLE_NAV_ITEMS: Record<AuthUser["role"], Array<{ r: PortalRoute; label: string }>> = {
  STUDENT: [
    { r: "/", label: "Home" },
    { r: "/student/dashboard", label: "Readiness Hub" },
    { r: "/student/mock-drive", label: "Coding Arena" },
    { r: "/privacy", label: "My Privacy" },
    { r: "/security", label: "Security" }
  ],
  TP_OFFICER: [
    { r: "/", label: "Home" },
    { r: "/tp/dashboard", label: "Command Center" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/privacy", label: "Privacy" },
    { r: "/security", label: "Security" }
  ],
  COLLEGE_ADMIN: [
    { r: "/", label: "Home" },
    { r: "/tp/dashboard", label: "College Command" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/privacy", label: "Privacy" },
    { r: "/security", label: "Security" }
  ],
  EVALUATOR: [
    { r: "/", label: "Home" },
    { r: "/evaluator/review/1", label: "Rubric Workbench" },
    { r: "/terms", label: "Terms & Rules" },
    { r: "/security", label: "Security" }
  ],
  RECRUITER: [
    { r: "/", label: "Home" },
    { r: "/recruiter/candidates", label: "Talent Discovery" },
    { r: "/privacy", label: "Privacy & DPDP" },
    { r: "/terms", label: "Terms" }
  ],
  SUPER_ADMIN: [
    { r: "/", label: "Home" },
    { r: "/admin/dashboard", label: "Audit & Tenants" },
    { r: "/security", label: "Security Stack" },
    { r: "/privacy", label: "Privacy Vault" },
    { r: "/terms", label: "Terms" }
  ]
};

const ROLE_NAV_GRAD: Record<AuthUser["role"], string> = {
  STUDENT: "from-emerald-500 to-cyan-500",
  TP_OFFICER: "from-cyan-500 to-blue-600",
  COLLEGE_ADMIN: "from-blue-600 to-indigo-600",
  EVALUATOR: "from-emerald-500 to-amber-500",
  RECRUITER: "from-violet-600 to-fuchsia-500",
  SUPER_ADMIN: "from-fuchsia-500 to-blue-600"
};

export default function App() {
  const [route, setRoute] = useState<PortalRoute>("/");
  const [darkMode, setDarkMode] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">("checking");
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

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

  // Live portal data state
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

  const syncIframeTheme = (iframe: HTMLIFrameElement | null) => {
    try {
      iframe?.contentDocument?.documentElement.classList.toggle("dark", darkMode);
    } catch {
      // ignore cross-origin restrictions if any
    }
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
    syncIframeTheme(iframeRef.current);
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

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || data.type !== "verve-navigate") return;

      if (data.route === "/register") {
        if (
          data.registerType === "student" ||
          data.registerType === "college" ||
          data.registerType === "staff" ||
          data.registerType === "recruiter"
        ) {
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
    return () => window.removeEventListener("message", handleMessage);
  }, [user]);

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

  const renderPortalWorkspace = () => {
    if (!user || !token) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
          <div className="prism-frame-card p-8 space-y-4">
            <h1 className="font-headline font-bold text-2xl">Sign In Required</h1>
            <p className="text-sm text-[var(--verve-text-muted)]">
              Sign in with a demo account or register a new institution/user to open your live workspace.
            </p>
            <button
              onClick={() => setRoute("/login")}
              className="sharp-btn px-6 py-3 bg-gradient-to-r from-cyan-500 via-blue-600 to-violet-600 text-white text-xs font-bold"
            >
              Go to Sign In Vault →
            </button>
          </div>
        </div>
      );
    }

    const meta = PORTAL_META[route] || { label: "VERVE Workspace", grad: "from-cyan-500 to-blue-600" };

    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6 w-full">
        {/* Role Workspace Top Strip */}
        <div className="sharp-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-2 h-10 rounded-full bg-gradient-to-b ${meta.grad}`} />
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider font-bold text-[var(--verve-text-muted)]">
                {meta.label} · {user.college_name}
              </div>
              <div className="font-headline font-bold text-lg">
                {user.full_name} <span className="font-mono text-xs text-[var(--verve-text-muted)]">({user.role})</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {user.role === "STUDENT" && (
              <>
                <button
                  onClick={() => setRoute("/student/dashboard")}
                  className={`sharp-btn px-3.5 py-1.5 text-xs font-bold ${
                    route === "/student/dashboard"
                      ? "bg-gradient-to-r from-emerald-500 to-cyan-500 text-white"
                      : "bg-[var(--verve-surface)]"
                  }`}
                >
                  Readiness Hub
                </button>
                <button
                  onClick={() => setRoute("/student/mock-drive")}
                  className={`sharp-btn px-3.5 py-1.5 text-xs font-bold ${
                    route === "/student/mock-drive"
                      ? "bg-gradient-to-r from-cyan-500 to-violet-600 text-white"
                      : "bg-[var(--verve-surface)]"
                  }`}
                >
                  Coding Arena
                </button>
              </>
            )}
            <button onClick={refreshPortalData} className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface)]">
              Refresh
            </button>
            <button
              onClick={handleLogout}
              className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
            >
              Sign Out
            </button>
          </div>
        </div>

        {actionMsg && (
          <div className="p-3.5 rounded-xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {actionMsg}
          </div>
        )}
        {portalErr && (
          <div className="p-3.5 rounded-xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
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
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col verve-light-bg text-[var(--verve-text)]">
      {/* Top 3px Prism Ribbon Accent Line */}
      <div className="prism-topbar-line w-full sticky top-0 z-50" />

      {/* Glassmorphic Prism Navbar */}
      <header className="sticky top-[3px] z-50 border-b border-[var(--verve-border)] bg-[var(--verve-surface)]/90 backdrop-blur-md px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => setRoute("/")} className="flex items-center gap-2.5 text-left group">
          <img
            src="/verve-logo.svg"
            alt="VERVE Logo"
            className="w-10 h-10 object-contain bg-[var(--verve-surface)] p-1 rounded-lg border border-cyan-500/35 shadow-sm group-hover:border-fuchsia-500/50 transition-colors"
          />
          <div className="leading-tight">
            <div className="font-headline font-bold text-sm tracking-tight flex items-center gap-1.5">
              <span>VERVE</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-gradient-to-r from-cyan-500/15 to-fuchsia-500/15 text-cyan-700 dark:text-cyan-300 border border-cyan-500/30">
                PRISM
              </span>
            </div>
            <div className="font-mono text-[10px] text-[var(--verve-text-muted)]">
              API {backendStatus === "online" ? "Connected" : backendStatus}
            </div>
          </div>
        </button>

        {/* Account-Adaptive Top Navigation Pills */}
        <nav className="flex flex-wrap items-center gap-1.5">
          {(user ? ROLE_NAV_ITEMS[user.role] : PUBLIC_NAV_ITEMS).map((item) => {
            const active = route === item.r;
            const activeGrad = user ? ROLE_NAV_GRAD[user.role] : "from-cyan-500 via-blue-600 to-violet-600";
            return (
              <button
                key={`${item.r}-${item.label}`}
                onClick={() => setRoute(item.r)}
                className={`px-3 py-1.5 text-xs font-headline font-bold rounded-lg border transition-all ${
                  active
                    ? `bg-gradient-to-r ${activeGrad} text-white border-transparent shadow-sm`
                    : "border-transparent text-[var(--verve-text-muted)] hover:border-[var(--verve-border)] hover:text-[var(--verve-text)]"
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
            className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface-elevated)]"
          >
            {darkMode ? "Light" : "Dark"}
          </button>
          {user ? (
            <>
              <button
                onClick={() => routeToRoleHome(user.role)}
                className={`sharp-btn px-3.5 py-1.5 bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]} text-white text-xs font-bold`}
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
              className="sharp-btn px-4 py-1.5 bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold"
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
            ref={iframeRef}
            key="/stitch/home.html"
            src="/stitch/home.html"
            title="Home"
            onLoad={(e) => syncIframeTheme(e.currentTarget)}
            className="w-full min-h-[calc(100vh-61px)] border-0 bg-[var(--verve-bg)]"
          />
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
          renderPortalWorkspace()
        )}
      </div>
    </div>
  );
}
