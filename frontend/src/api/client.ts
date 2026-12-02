const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  college_id: string;
  college_name: string;
  role: "STUDENT" | "TP_OFFICER" | "COLLEGE_ADMIN" | "EVALUATOR" | "RECRUITER" | "SUPER_ADMIN";
}

async function request<T>(path: string, options: RequestInit = {}, token?: string | null): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {})
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const verveApi = {
  health: () => request<{ status: string; env: string; dpdp_mode: string }>("/api/health"),
  login: (email: string, password: string) =>
    request<{ mfa_required: boolean; challenge_token?: string; access_token?: string; user?: AuthUser; role?: string }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password }) }
    ),
  verifyMfa: (challenge_token: string, otp_code: string) =>
    request<{ access_token: string; user: AuthUser }>("/api/auth/mfa/verify", {
      method: "POST",
      body: JSON.stringify({ challenge_token, otp_code })
    }),
  registerCollege: (payload: {
    name: string;
    aishe_code: string;
    official_email: string;
    domain: string;
    tp_name: string;
    tp_email: string;
    password: string;
  }) => request<{ college_id: string; status: string; message: string }>("/api/auth/register-college", {
    method: "POST",
    body: JSON.stringify(payload)
  }),
  studentDashboard: (token: string) => request<any>("/api/student/dashboard", {}, token),
  submitAppeal: (token: string, driveId: string, reason: string) =>
    request<any>(`/api/student/drives/${driveId}/appeal`, { method: "POST", body: JSON.stringify({ reason }) }, token),
  submitMockDrive: (token: string, code: string, text_only_mode: boolean) =>
    request<any>("/api/student/mock-drive/submit", { method: "POST", body: JSON.stringify({ code, text_only_mode }) }, token),
  updatePrivacyConsent: (token: string, github_consent: boolean, leetcode_consent: boolean) =>
    request<any>("/api/student/privacy/consent", { method: "POST", body: JSON.stringify({ github_consent, leetcode_consent }) }, token),
  generateResume: (token: string) => request<any>("/api/student/resume", {}, token),
  tpDashboard: (token: string) => request<any>("/api/tp/dashboard", {}, token),
  decideHitl: (token: string, hitlId: string, decision: "APPROVED" | "ADJUSTED" | "DISMISSED") =>
    request<any>(`/api/tp/hitl/${hitlId}/decide`, { method: "POST", body: JSON.stringify({ decision }) }, token),
  naacExport: (token: string) => request<any>("/api/tp/naac-export", {}, token),
  recruiterCandidates: (token: string, minCgpa = 6.5, verifiedOnly = true) =>
    request<any>(`/api/recruiter/candidates?min_cgpa=${minCgpa}&verified_only=${verifiedOnly}`, {}, token),
  evaluatorQueue: (token: string) => request<any>("/api/evaluator/queue", {}, token),
  submitEvaluatorReview: (token: string, verificationId: string, decision: "VERIFIED" | "NEEDS_MORE_EVIDENCE", level: number, feedback: string) =>
    request<any>(`/api/evaluator/review/${verificationId}`, { method: "POST", body: JSON.stringify({ decision, level, feedback }) }, token),
  adminDashboard: (token: string) => request<any>("/api/admin/dashboard", {}, token)
};
