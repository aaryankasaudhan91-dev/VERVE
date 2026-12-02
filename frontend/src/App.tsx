import React, { useEffect, useMemo, useState } from "react";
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

interface NavItem {
  r: PortalRoute;
  label: string;
  section: "workspace" | "platform";
  desc: string;
}

const ALL_VALID_ROUTES: PortalRoute[] = [
  "/",
  "/login",
  "/register",
  "/privacy",
  "/terms",
  "/security",
  "/student/dashboard",
  "/student/mock-drive",
  "/tp/dashboard",
  "/recruiter/candidates",
  "/evaluator/review/1",
  "/admin/dashboard"
];

function parseInitialRoute(): PortalRoute {
  const path = window.location.pathname as PortalRoute;
  return ALL_VALID_ROUTES.includes(path) ? path : "/";
}

const PUBLIC_NAV_ITEMS: NavItem[] = [
  { r: "/", label: "Home", section: "platform", desc: "Platform overview & live rule simulator" },
  { r: "/register", label: "Register", section: "platform", desc: "Onboard student, college, staff, or recruiter" },
  { r: "/privacy", label: "Privacy", section: "platform", desc: "DPDP Act 2023 data flow & consent" },
  { r: "/terms", label: "Terms", section: "platform", desc: "Platform charter & student appeal rules" },
  { r: "/security", label: "Security", section: "platform", desc: "MFA, RLS tenant isolation & SHA-256 chain" }
];

const ROLE_WORKSPACE_ITEMS: Record<AuthUser["role"], NavItem[]> = {
  STUDENT: [
    { r: "/student/dashboard", label: "Readiness Studio", section: "workspace", desc: "Verified skills, drives & DPDP controls" },
    { r: "/student/mock-drive", label: "Coding Arena", section: "workspace", desc: "3-round benchmark & deterministic sandbox" }
  ],
  TP_OFFICER: [
    { r: "/tp/dashboard", label: "T&P Command", section: "workspace", desc: "HITL approvals, drives & NAAC export" }
  ],
  COLLEGE_ADMIN: [
    { r: "/tp/dashboard", label: "College Command", section: "workspace", desc: "Institutional drives, appeals & NAAC export" }
  ],
  EVALUATOR: [
    { r: "/evaluator/review/1", label: "Rubric Workbench", section: "workspace", desc: "Inspect student proofs & grade 1.0–5.0" }
  ],
  RECRUITER: [
    { r: "/recruiter/candidates", label: "Talent Radar", section: "workspace", desc: "Filter candidates by verified skill match" }
  ],
  SUPER_ADMIN: [
    { r: "/admin/dashboard", label: "Audit & Tenants", section: "workspace", desc: "Verify SHA-256 ledger & manage colleges" }
  ]
};

const PLATFORM_TRUST_ITEMS: NavItem[] = [
  { r: "/", label: "Showcase Home", section: "platform", desc: "Public landing page & rule simulator" },
  { r: "/privacy", label: "Privacy Vault", section: "platform", desc: "DPDP Act 2023 consent & portability" },
  { r: "/terms", label: "Terms Charter", section: "platform", desc: "Rules & human authority guarantee" },
  { r: "/security", label: "Security Matrix", section: "platform", desc: "Zero-trust defense & ledger rings" }
];

const ROLE_NAV_GRAD: Record<AuthUser["role"], string> = {
  STUDENT: "from-emerald-400 to-cyan-500 text-slate-950",
  TP_OFFICER: "from-cyan-500 to-blue-600 text-white",
  COLLEGE_ADMIN: "from-blue-600 to-indigo-600 text-white",
  EVALUATOR: "from-emerald-400 to-amber-500 text-slate-950",
  RECRUITER: "from-violet-600 to-fuchsia-500 text-white",
  SUPER_ADMIN: "from-fuchsia-500 to-blue-600 text-white"
};

const ROUTE_TITLES: Record<PortalRoute, string> = {
  "/": "Showcase Home",
  "/login": "Sign In & MFA",
  "/register": "Onboarding Studio",
  "/privacy": "Privacy Vault",
  "/terms": "Terms Charter",
  "/security": "Security Matrix",
  "/student/dashboard": "Readiness Studio",
  "/student/mock-drive": "Coding Arena",
  "/tp/dashboard": "T&P Command Center",
  "/recruiter/candidates": "Talent Radar",
  "/evaluator/review/1": "Rubric Workbench",
  "/admin/dashboard": "Audit & Tenant Console"
};

const PORTAL_ROUTES_SET = new Set<PortalRoute>([
  "/student/dashboard",
  "/student/mock-drive",
  "/tp/dashboard",
  "/recruiter/candidates",
  "/evaluator/review/1",
  "/admin/dashboard"
]);

function NavIcon({ route }: { route: PortalRoute }) {
  if (route === "/") {
    return (
      <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12l9-8 9 8v8a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-8z" />
      </svg>
    );
  }
  if (route === "/student/mock-drive") {
    return (
      <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l3 3-3 3m5 0h3M5 20h14a2 2 0 002-2V6a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
      </svg>
    );
  }
  if (route === "/privacy" || route === "/security") {
    return (
      <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 4v5c0 5-3.5 8.5-7 9-3.5-.5-7-4-7-9V7l7-4z" />
      </svg>
    );
  }
  if (route === "/terms") {
    return (
      <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 6a2 2 0 012-2h4a2 2 0 012 2v4a2 2 0 01-2 2H6a2 2 0 01-2-2V6zm10 0a2 2 0 012-2h2a2 2 0 012 2v4a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h4a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zm10 0a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
  );
}

export default function App() {
  const [route, setRouteState] = useState<PortalRoute>(() => parseInitialRoute());
  const [darkMode, setDarkMode] = useState(false);
  const [backendStatus, setBackendStatus] = useState<"checking" | "online" | "offline">("checking");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");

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

  const setRoute = (nextRoute: PortalRoute) => {
    setRouteState(nextRoute);
    setMobileMenuOpen(false);
    setPaletteOpen(false);
    if (window.location.pathname !== nextRoute) {
      window.history.pushState({}, "", nextRoute);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      setRouteState(parseInitialRoute());
      setMobileMenuOpen(false);
      setPaletteOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        setPaletteQuery("");
      } else if (e.key === "Escape") {
        setPaletteOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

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
  const workspaceItems = user ? ROLE_WORKSPACE_ITEMS[user.role] : [];
  const publicCapsuleItems: NavItem[] = user
    ? [...workspaceItems, ...PLATFORM_TRUST_ITEMS]
    : PUBLIC_NAV_ITEMS;

  const activeGrad = user
    ? ROLE_NAV_GRAD[user.role]
    : "from-emerald-400 via-cyan-500 to-blue-600 text-slate-950";

  const quickJumpItems = useMemo(() => {
    const base = user
      ? [...ROLE_WORKSPACE_ITEMS[user.role], ...PLATFORM_TRUST_ITEMS]
      : [...PUBLIC_NAV_ITEMS, { r: "/login" as PortalRoute, label: "Sign In", section: "platform" as const, desc: "Sign in to any of the 6 role portals" }];
    const q = paletteQuery.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.desc.toLowerCase().includes(q) ||
        item.r.toLowerCase().includes(q)
    );
  }, [user, paletteQuery]);

  const commandPaletteModal = paletteOpen ? (
    <div
      className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-sm flex items-start justify-center pt-20 px-4"
      onClick={() => setPaletteOpen(false)}
    >
      <div
        className="w-full max-w-lg prism-neon-card p-4 space-y-3 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--verve-border)] pb-3">
          <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-600 dark:text-cyan-300">
            JUMP
          </span>
          <input
            autoFocus
            value={paletteQuery}
            onChange={(e) => setPaletteQuery(e.target.value)}
            placeholder="Jump to a page or portal..."
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setPaletteOpen(false)}
            className="font-mono text-[11px] px-2 py-0.5 rounded border border-[var(--verve-border)] text-[var(--verve-text-muted)]"
          >
            ESC
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto space-y-1">
          {quickJumpItems.length === 0 ? (
            <div className="py-6 text-center text-xs text-[var(--verve-text-muted)]">No matching routes found.</div>
          ) : (
            quickJumpItems.map((item) => {
              const isCurrent = route === item.r;
              return (
                <button
                  key={`cmd-${item.r}-${item.label}`}
                  type="button"
                  onClick={() => setRoute(item.r)}
                  className={`w-full px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-left transition-all ${
                    isCurrent
                      ? `bg-gradient-to-r ${activeGrad} shadow`
                      : "hover:bg-[var(--verve-surface-elevated)]"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <NavIcon route={item.r} />
                    <div className="min-w-0">
                      <div className="font-headline font-bold text-xs truncate">{item.label}</div>
                      <div className={`text-[11px] truncate ${isCurrent ? "opacity-85" : "text-[var(--verve-text-muted)]"}`}>
                        {item.desc}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono text-[10px] opacity-75 shrink-0">{item.r}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  ) : null;

  /* SHELL B: GROUPED LEFT SIDEBAR + MOBILE DRAWER + BREADCRUMB BAR FOR SIGNED-IN PORTALS */
  if (isPortalView && user && token) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row prism-beam-bg text-[var(--verve-text)]">
        {commandPaletteModal}

        {/* Mobile Top Bar */}
        <div className="lg:hidden sticky top-0 z-40 bg-[#060918]/95 backdrop-blur-md text-white border-b border-cyan-500/25 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-xl bg-white/10 border border-white/15"
              aria-label="Toggle navigation"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <div className="w-8 h-8 rounded-lg bg-white p-1">
              <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
            </div>
            <div className="leading-tight">
              <div className="font-headline font-bold text-xs">{ROUTE_TITLES[route]}</div>
              <div className="font-mono text-[10px] text-cyan-300">{user.role}</div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 text-[11px] font-mono"
            >
              ⌘K
            </button>
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="px-2.5 py-1.5 rounded-lg bg-white/10 text-xs"
            >
              {darkMode ? "☀" : "☾"}
            </button>
          </div>
        </div>

        {/* Left Vertical Obsidian Sidebar (Desktop fixed + Mobile toggleable) */}
        <aside
          className={`${
            mobileMenuOpen ? "flex" : "hidden"
          } lg:flex lg:w-72 bg-[#060918] text-white border-b lg:border-b-0 lg:border-r border-cyan-500/25 p-5 flex-col justify-between gap-6 shrink-0 lg:sticky lg:top-0 lg:h-screen overflow-y-auto`}
        >
          <div className="space-y-6">
            <button onClick={() => setRoute("/")} className="flex items-center gap-3 text-left w-full group">
              <div className="w-10 h-10 rounded-xl bg-white p-1 shrink-0 group-hover:scale-105 transition-transform">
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

            {/* Grouped Nav: Workspace */}
            <div className="space-y-1.5">
              <div className="px-2 font-mono text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                Workspace
              </div>
              <nav className="flex flex-col gap-1">
                {workspaceItems.map((item) => {
                  const active = route === item.r;
                  return (
                    <button
                      key={`ws-${item.r}`}
                      onClick={() => setRoute(item.r)}
                      className={`px-3.5 py-2.5 rounded-xl text-left text-xs font-headline font-bold transition-all flex items-center gap-2.5 ${
                        active
                          ? `bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]} shadow-lg`
                          : "text-slate-300 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <NavIcon route={item.r} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Grouped Nav: Platform & Trust */}
            <div className="space-y-1.5">
              <div className="px-2 font-mono text-[10px] uppercase tracking-widest text-slate-400 font-bold">
                Platform &amp; Trust
              </div>
              <nav className="flex flex-col gap-1">
                {PLATFORM_TRUST_ITEMS.map((item) => {
                  const active = route === item.r;
                  return (
                    <button
                      key={`pf-${item.r}`}
                      onClick={() => setRoute(item.r)}
                      className={`px-3.5 py-2 rounded-xl text-left text-xs font-semibold transition-all flex items-center gap-2.5 ${
                        active
                          ? "bg-white/15 text-white"
                          : "text-slate-400 hover:bg-white/10 hover:text-white"
                      }`}
                    >
                      <NavIcon route={item.r} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-4 border-t border-white/10">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-mono flex items-center justify-between text-slate-300"
            >
              <span>Quick Jump</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10">Ctrl+K</span>
            </button>
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="w-full py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-xs font-bold"
            >
              {darkMode ? "☀ Light Mode" : "☾ Dark Mode"}
            </button>
            <button
              onClick={handleLogout}
              className="w-full py-2 px-3 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 text-xs font-bold"
            >
              Sign Out
            </button>
          </div>
        </aside>

        {/* Portal Main Workspace with Breadcrumb Strip */}
        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full mx-auto space-y-5">
          <div className="prism-glass px-4 py-2.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 font-mono">
              <button
                type="button"
                onClick={() => setRoute("/")}
                className="text-[var(--verve-text-muted)] hover:text-[var(--verve-text)] font-bold"
              >
                VERVE
              </button>
              <span className="text-[var(--verve-text-muted)]">/</span>
              <span className="text-[var(--verve-text-muted)]">{user.role}</span>
              <span className="text-[var(--verve-text-muted)]">/</span>
              <span className="font-bold prism-gradient-text">{ROUTE_TITLES[route]}</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="sharp-btn px-3 py-1 bg-[var(--verve-surface-elevated)] font-mono text-[11px] font-bold"
              >
                ⌘K Quick Jump
              </button>
              <button
                type="button"
                onClick={refreshPortalData}
                className="sharp-btn px-3 py-1 bg-[var(--verve-surface-elevated)] text-[11px] font-bold"
              >
                ↻ Sync
              </button>
            </div>
          </div>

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

  /* SHELL A: FLOATING CENTERED CAPSULE DOCK + MOBILE DRAWER FOR PUBLIC / AUTH ROUTES */
  return (
    <div className="min-h-screen flex flex-col prism-beam-bg text-[var(--verve-text)]">
      {commandPaletteModal}

      <div className="px-4 sm:px-6 pt-4 sticky top-0 z-50">
        <header className="max-w-6xl mx-auto prism-glass px-4 py-2 rounded-full flex items-center justify-between gap-3">
          <button onClick={() => setRoute("/")} className="flex items-center gap-2.5 text-left pl-1 shrink-0">
            <div className="w-9 h-9 rounded-full bg-white p-1 border border-cyan-500/40 shadow-sm">
              <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
            </div>
            <div className="leading-tight">
              <div className="font-headline font-extrabold text-sm tracking-tight">VERVE</div>
              <div className="font-mono text-[9px] text-[var(--verve-text-muted)] flex items-center gap-1">
                <span className={`w-1.5 h-1.5 rounded-full ${backendStatus === "online" ? "bg-emerald-500" : "bg-amber-500"}`} />
                {backendStatus}
              </div>
            </div>
          </button>

          {/* Desktop Center Navigation Pills */}
          <nav className="hidden md:flex items-center gap-1 overflow-x-auto">
            {publicCapsuleItems.map((item) => {
              const active = route === item.r;
              return (
                <button
                  key={`cap-${item.r}-${item.label}`}
                  onClick={() => setRoute(item.r)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-headline font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                    active ? `bg-gradient-to-r ${activeGrad} shadow` : "text-[var(--verve-text-muted)] hover:text-[var(--verve-text)]"
                  }`}
                >
                  <NavIcon route={item.r} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex sharp-btn px-2.5 py-1.5 text-[11px] font-mono font-bold bg-[var(--verve-surface-elevated)]"
              title="Quick Jump (Ctrl+K)"
            >
              ⌘K
            </button>
            <button
              onClick={() => setDarkMode((d) => !d)}
              className="sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface-elevated)]"
              title="Toggle theme"
            >
              {darkMode ? "☀" : "☾"}
            </button>
            {user ? (
              <>
                <button
                  onClick={() => routeToRoleHome(user.role)}
                  className={`prism-glow-btn px-4 py-1.5 bg-gradient-to-r ${ROLE_NAV_GRAD[user.role]} text-xs font-bold`}
                >
                  Portal →
                </button>
                <button
                  onClick={handleLogout}
                  className="hidden sm:inline-flex sharp-btn px-3 py-1.5 text-xs font-bold bg-[var(--verve-surface-elevated)]"
                >
                  Sign Out
                </button>
              </>
            ) : route === "/login" ? (
              <button
                onClick={() => setRoute("/register")}
                className="prism-glow-btn px-4 py-1.5 bg-gradient-to-r from-emerald-400 to-cyan-500 text-slate-950 text-xs font-bold"
              >
                Create Account
              </button>
            ) : (
              <button
                onClick={() => setRoute("/login")}
                className="prism-glow-btn px-4 py-1.5 bg-gradient-to-r from-cyan-500 via-blue-600 to-fuchsia-500 text-white text-xs font-bold"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden sharp-btn p-2 bg-[var(--verve-surface-elevated)]"
              aria-label="Open menu"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </div>
        </header>

        {/* Mobile Capsule Dropdown */}
        {mobileMenuOpen && (
          <div className="md:hidden max-w-6xl mx-auto mt-2 prism-glass p-3 rounded-2xl space-y-1">
            {publicCapsuleItems.map((item) => {
              const active = route === item.r;
              return (
                <button
                  key={`mob-${item.r}-${item.label}`}
                  onClick={() => setRoute(item.r)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-headline font-bold flex items-center gap-2.5 ${
                    active ? `bg-gradient-to-r ${activeGrad}` : "hover:bg-[var(--verve-surface-elevated)]"
                  }`}
                >
                  <NavIcon route={item.r} />
                  <span>{item.label}</span>
                </button>
              );
            })}
            {user && (
              <button
                onClick={handleLogout}
                className="w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-bold bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)]"
              >
                Sign Out ({user.full_name})
              </button>
            )}
          </div>
        )}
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
