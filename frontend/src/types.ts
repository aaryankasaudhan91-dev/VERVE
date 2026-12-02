export type PortalRoute =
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

export type RegisterType = "student" | "college" | "staff" | "recruiter";

export interface RoleMeta {
  role: "STUDENT" | "TP_OFFICER" | "COLLEGE_ADMIN" | "EVALUATOR" | "RECRUITER" | "SUPER_ADMIN";
  label: string;
  email: string;
  hint: string;
  accent: string;
  dot: string;
}

export const USER_ROLES: RoleMeta[] = [
  {
    role: "STUDENT",
    label: "Student",
    email: "aarav.sharma@nitdemo.ac.in",
    hint: "Submit skill evidence, view campus drives, and run practice checks.",
    accent: "from-emerald-500 to-cyan-500",
    dot: "bg-emerald-400"
  },
  {
    role: "TP_OFFICER",
    label: "T&P Officer",
    email: "rajesh.rao@nitdemo.ac.in",
    hint: "Publish drives, review appeals, and export NAAC summaries (6-digit MFA).",
    accent: "from-cyan-500 to-blue-600",
    dot: "bg-cyan-400"
  },
  {
    role: "COLLEGE_ADMIN",
    label: "College Admin",
    email: "admin@nitdemo.ac.in",
    hint: "Manage institution domains, staff onboarding, and drives (6-digit MFA).",
    accent: "from-blue-600 to-indigo-600",
    dot: "bg-blue-400"
  },
  {
    role: "EVALUATOR",
    label: "Faculty Evaluator",
    email: "priya.nair@nitdemo.ac.in",
    hint: "Review submitted student skill proofs using clear rubrics.",
    accent: "from-emerald-500 to-amber-500",
    dot: "bg-amber-400"
  },
  {
    role: "RECRUITER",
    label: "Recruiter",
    email: "hiring@acmecloud.example",
    hint: "Discover verified candidates within authorized college tenants.",
    accent: "from-violet-600 to-fuchsia-500",
    dot: "bg-violet-400"
  },
  {
    role: "SUPER_ADMIN",
    label: "Super Admin",
    email: "governance@verve.example",
    hint: "Inspect registered colleges and SHA-256 audit ledger integrity (6-digit MFA).",
    accent: "from-fuchsia-500 to-pink-600",
    dot: "bg-fuchsia-400"
  }
];

export const MOCK_DEV_PASSWORD = "Verve#Campus2026!";
