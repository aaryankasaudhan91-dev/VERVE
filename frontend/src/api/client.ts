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
  const res = await fetch(`${API_BASE_URL}${path}`, { ...options, headers }).catch(() => {
    throw new Error("Cannot reach the VERVE server. Check that it is running, then try again.");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token) {
      localStorage.removeItem("verve_token");
      localStorage.removeItem("verve_user");
      window.dispatchEvent(new CustomEvent("verve-session-expired"));
    }
    // Validation errors arrive as a list with one entry per field
    const detail = Array.isArray(data.detail) ? data.detail.map((d: any) => `${String(d.loc?.slice(-1)[0] ?? "").replace(/_/g, " ")}: ${d.msg}`).join(". ") : data.detail;
    throw new Error(detail || `Request failed (${res.status})`);
  }
  return data as T;
}

export const verveApi = {
  health: () => request<{ status: string; env: string; dpdp_mode: string }>("/api/health"),
  listColleges: () =>
    request<{ colleges: Array<{ id: string; name: string; domain: string; status: string }> }>("/api/public/colleges"),
  login: (email: string, password: string, role?: string) =>
    request<{ mfa_required: boolean; challenge_token?: string; access_token?: string; user?: AuthUser; role?: string }>(
      "/api/auth/login",
      { method: "POST", body: JSON.stringify({ email, password, role }) }
    ),
  verifyMfa: (challenge_token: string, otp_code: string) =>
    request<{ access_token: string; user: AuthUser }>("/api/auth/mfa/verify", {
      method: "POST",
      body: JSON.stringify({ challenge_token, otp_code })
    }),
  logout: (token: string) => request<{ status: string }>("/api/auth/logout", { method: "POST" }, token),
  forgotPassword: (email: string) =>
    request<{ status: string; message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email })
    }),
  registerCollege: (payload: {
    name: string;
    aishe_code: string;
    official_email: string;
    domain: string;
    tp_name: string;
    tp_email: string;
    password: string;
  }) =>
    request<{ college_id: string; status: string; message: string }>("/api/auth/register-college", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  registerStudent: (payload: {
    full_name: string;
    email: string;
    college_id: string;
    roll_number: string;
    branch: string;
    batch_year: number;
    cgpa: number;
    onboarding_mode: "INVITE" | "DOMAIN";
    invite_code: string;
    password: string;
    dpdp_consent: boolean;
    is_minor?: boolean;
    parental_consent?: boolean;
  }) =>
    request<{ user_id: string; college_id: string; status: string; message: string }>("/api/auth/register-student", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  registerStaff: (payload: {
    full_name: string;
    email: string;
    college_id: string;
    role: "TP_OFFICER" | "EVALUATOR";
    department: string;
    invite_code: string;
    password: string;
  }) =>
    request<{ user_id: string; role: string; status: string; message: string }>("/api/auth/register-staff", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  registerRecruiter: (payload: {
    company_name: string;
    full_name: string;
    email: string;
    college_id: string;
    website: string;
    password: string;
  }) =>
    request<{ user_id: string; college_id: string; status: string; message: string }>("/api/auth/register-recruiter", {
      method: "POST",
      body: JSON.stringify(payload)
    }),
  studentDashboard: (token: string) => request<any>("/api/student/dashboard", {}, token),
  submitStudentSkill: (
    token: string,
    skill: string,
    level: number,
    evidence_tier: string,
    evidence_summary: string,
    evidence_url = "",
    evidence_file_id = ""
  ) =>
    request<any>(
      "/api/student/skills",
      { method: "POST", body: JSON.stringify({ skill, level, evidence_tier, evidence_summary, evidence_url, evidence_file_id }) },
      token
    ),
  uploadEvidence: (token: string, filename: string, content_type: string, content_b64: string) =>
    request<{ file_id: string }>(
      "/api/student/evidence/upload",
      { method: "POST", body: JSON.stringify({ filename, content_type, content_b64 }) },
      token
    ),
  downloadFile: async (token: string, path: string): Promise<Blob> => {
    const res = await fetch(`${API_BASE_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error("Could not download the file. Refresh the page and try again.");
    return res.blob();
  },
  submitAppeal: (token: string, driveId: string, reason: string) =>
    request<any>(`/api/student/drives/${driveId}/appeal`, { method: "POST", body: JSON.stringify({ reason }) }, token),
  applyToDrive: (token: string, driveId: string) =>
    request<any>(`/api/student/drives/${driveId}/apply`, { method: "POST" }, token),
  updateStudentProfile: (
    token: string,
    payload: {
      contact_email: string;
      github_handle: string;
      linkedin_url: string;
      projects: Array<{ title: string; tech_stack: string; repo_url: string; description: string }>;
      marksheet_summary: string;
      marksheet_filename?: string;
      marksheet_file_b64?: string;
    }
  ) => request<any>("/api/student/profile", { method: "PUT", body: JSON.stringify(payload) }, token),
  importConnectors: (token: string, github_handle: string, leetcode_handle: string) =>
    request<any>("/api/student/connectors/import", { method: "POST", body: JSON.stringify({ github_handle, leetcode_handle }) }, token),
  mockDrive: (token: string) => request<any>("/api/student/mock-drive", {}, token),
  startMockDrive: (token: string, role: string) =>
    request<any>("/api/student/mock-drive/start", { method: "POST", body: JSON.stringify({ role }) }, token),
  runMockCode: (token: string, driveId: string, problem_id: string, code: string) =>
    request<any>(`/api/student/mock-drive/${driveId}/run`, { method: "POST", body: JSON.stringify({ problem_id, code }) }, token),
  submitMockDrive: (token: string, driveId: string, payload: { answers: Record<string, number>; code: Record<string, string>; interview: Record<string, string> }) =>
    request<any>(`/api/student/mock-drive/${driveId}/submit`, { method: "POST", body: JSON.stringify(payload) }, token),
  mockAttempt: (token: string, attemptId: string) => request<any>(`/api/student/attempts/${attemptId}`, {}, token),
  coachTopics: (token: string) => request<any>("/api/student/coach/topics", {}, token),
  coachAnswer: (token: string, topic: string, answer: string) =>
    request<any>("/api/student/coach", { method: "POST", body: JSON.stringify({ topic, answer }) }, token),
  updatePrivacyConsent: (token: string, github_consent: boolean, leetcode_consent: boolean, recruiter_visible = true) =>
    request<any>("/api/student/privacy/consent", { method: "POST", body: JSON.stringify({ github_consent, leetcode_consent, recruiter_visible }) }, token),
  exportVerifiableCredential: (token: string) => request<any>("/api/student/credentials/vc", {}, token),
  requestTransfer: (token: string, target_college_id: string) =>
    request<any>("/api/student/transfer", { method: "POST", body: JSON.stringify({ target_college_id, consent: true }) }, token),
  exportPrivacyData: (token: string) => request<any>("/api/student/privacy/export", {}, token),
  requestErasure: (token: string) =>
    request<any>("/api/student/privacy/erasure", { method: "POST", body: JSON.stringify({ confirm: true }) }, token),
  generateResume: (token: string) => request<any>("/api/student/resume", {}, token),
  tpDashboard: (token: string) => request<any>("/api/tp/dashboard", {}, token),
  createDrive: (token: string, payload: { company_name: string; role_title: string; slot_date: string; min_cgpa: number }) =>
    request<any>("/api/tp/drives", { method: "POST", body: JSON.stringify(payload) }, token),
  approveTpDrive: (token: string, driveId: string, decision: "APPROVE" | "REJECT", allowed_branches?: string[], allowed_admission_years?: number[]) =>
    request<any>(`/api/tp/drives/${driveId}/approve`, { method: "POST", body: JSON.stringify({ decision, allowed_branches, allowed_admission_years }) }, token),
  runAgent: (token: string) => request<{ steps: string[]; created: number }>("/api/tp/agent/run", { method: "POST" }, token),
  decideHitl: (token: string, hitlId: string, decision: "APPROVED" | "ADJUSTED" | "DISMISSED", student_ids?: string[]) =>
    request<any>(`/api/tp/hitl/${hitlId}/decide`, { method: "POST", body: JSON.stringify({ decision, student_ids }) }, token),
  naacExport: (token: string) => request<any>("/api/tp/naac-export", {}, token),
  importRosterCsv: (token: string, csv_text: string) =>
    request<any>("/api/tp/roster/import-csv", { method: "POST", body: JSON.stringify({ csv_text }) }, token),
  inviteStaff: (token: string, email: string, full_name: string, role: "TP_OFFICER" | "EVALUATOR") =>
    request<any>("/api/tp/staff/invite", { method: "POST", body: JSON.stringify({ email, full_name, role }) }, token),
  scanIndustryJd: (token: string, jd_text: string) =>
    request<any>("/api/tp/industry-gap/scan", { method: "POST", body: JSON.stringify({ jd_text }) }, token),
  bulkInviteRecruiters: (token: string, invitations: Array<{ recruiter_email: string; company_name: string; proposed_slot: string }>) =>
    request<any>("/api/tp/drives/bulk-invite", { method: "POST", body: JSON.stringify({ invitations }) }, token),
  getTpCalendar: (token: string) => request<any>("/api/tp/calendar", {}, token),
  getTpMockDriveReports: (token: string) => request<any>("/api/tp/mock-drive/reports", {}, token),
  erpSisSync: (token: string, records: Array<{ student_id: string; cgpa: number; active_backlogs: number }>) =>
    request<any>("/api/tp/integrations/erp-sync", { method: "POST", body: JSON.stringify({ records }) }, token),
  addSkillAlias: (token: string, alias_name: string, canonical_skill: string) =>
    request<any>("/api/tp/integrations/skill-aliases", { method: "POST", body: JSON.stringify({ alias_name, canonical_skill }) }, token),
  universityAggregate: (token: string) => request<any>("/api/admin/university/aggregate", {}, token),
  recruiterCandidates: (token: string, minCgpa = 0.0, verifiedOnly = true) =>
    request<any>(`/api/recruiter/candidates?min_cgpa=${minCgpa}&verified_only=${verifiedOnly}`, {}, token),
  getRecruiterProfile: (token: string) => request<any>("/api/recruiter/profile", {}, token),
  updateRecruiterProfile: (token: string, payload: { email: string; company_name: string; designation: string; linkedin_url: string }) =>
    request<any>("/api/recruiter/profile", { method: "PUT", body: JSON.stringify(payload) }, token),
  createRecruiterRole: (token: string, payload: { company_name: string; role_title: string; slot_date: string; min_cgpa: number; required_skills: any[]; description?: string; ctc_lpa?: number; work_mode?: string }) =>
    request<any>("/api/recruiter/roles", { method: "POST", body: JSON.stringify(payload) }, token),
  scheduleRecruiterInterview: (token: string, payload: { drive_id: string; student_id: string; round_name: string; scheduled_at: string; rubric_feedback?: string }) =>
    request<any>("/api/recruiter/interviews", { method: "POST", body: JSON.stringify(payload) }, token),
  issueRecruiterOffer: (token: string, payload: { drive_id: string; student_id: string; role_title: string; ctc_lpa: number }) =>
    request<any>("/api/recruiter/offers", { method: "POST", body: JSON.stringify(payload) }, token),
  createRoleTemplate: (token: string, payload: { company_name: string; role_title: string; min_cgpa: number; required_skills: any[] }) =>
    request<any>("/api/recruiter/templates", { method: "POST", body: JSON.stringify(payload) }, token),
  listRoleTemplates: (token: string) => request<any>("/api/recruiter/templates", {}, token),
  inviteRecruiterMember: (token: string, email: string, full_name: string) =>
    request<any>("/api/recruiter/team/invite", { method: "POST", body: JSON.stringify({ email, full_name }) }, token),
  listRecruiterDrives: (token: string) => request<any>("/api/recruiter/drives", {}, token),
  updateDriveStage: (token: string, driveId: string, student_id: string, stage: string) =>
    request<any>(`/api/recruiter/drives/${driveId}/stage`, { method: "POST", body: JSON.stringify({ student_id, stage }) }, token),
  submitDriveRetro: (token: string, driveId: string, rubric_tags: string[], outcome: string) =>
    request<any>(`/api/recruiter/drives/${driveId}/retro`, { method: "POST", body: JSON.stringify({ rubric_tags, outcome }) }, token),
  listCourses: (token: string) => request<any>("/api/courses", {}, token),
  getCourseDetail: (token: string, courseId: string) => request<any>(`/api/courses/${courseId}`, {}, token),
  enrollInCourse: (token: string, courseId: string, branch?: string) =>
    request<any>(`/api/courses/${courseId}/enroll`, { method: "POST", body: JSON.stringify(branch ? { branch } : {}) }, token),
  completeCourseLesson: (token: string, courseId: string, lessonId: string, answers: number[]) =>
    request<any>(`/api/courses/${courseId}/lessons/${lessonId}/complete`, { method: "POST", body: JSON.stringify({ answers }) }, token),
  submitCourseCapstone: (token: string, courseId: string, submission_text: string) =>
    request<any>(`/api/courses/${courseId}/capstone`, { method: "POST", body: JSON.stringify({ submission_text }) }, token),
  createTpCourse: (
    token: string,
    payload: {
      title: string;
      target_skill: string;
      duration_hours: number;
      description: string;
      format_type?: string;
      delivery_mode?: string;
      venue_or_link?: string;
      lessons?: Array<{ title: string; video_url: string; notes_md: string }>;
    }
  ) => request<any>("/api/tp/courses", { method: "POST", body: JSON.stringify(payload) }, token),
  practiceOptions: (token: string) => request<{ topics: Record<string, string[]> }>("/api/student/practice/options", {}, token),
  practiceQuestions: (token: string, language: string, topic: string) =>
    request<any>("/api/student/practice/generate", { method: "POST", body: JSON.stringify({ language, topic }) }, token),
  checkPractice: (token: string, question_id: string, code: string) =>
    request<any>("/api/student/practice/evaluate", { method: "POST", body: JSON.stringify({ question_id, code }) }, token),
  questionBank: (token: string) => request<any>("/api/tp/question-bank", {}, token),
  listExamGuardAssessments: (token: string) => request<any>("/api/examguard/assessments", {}, token),
  createExamGuardAssessment: (
    token: string,
    payload: { title: string; mode: "PRACTICE" | "SECURE"; target_skill: string; duration_minutes: number; require_webcam_consent: boolean; difficulty: string; questions: any[] }
  ) => request<any>("/api/examguard/assessments", { method: "POST", body: JSON.stringify(payload) }, token),
  startExamGuardAttempt: (token: string, assessmentId: string, consent_acknowledged: boolean, webcam_opted_in: boolean) =>
    request<any>(`/api/examguard/assessments/${assessmentId}/start`, { method: "POST", body: JSON.stringify({ consent_acknowledged, webcam_opted_in }) }, token),
  saveExamGuardProgress: (token: string, attemptId: string, answers: Record<string, number>, marked_review: string[]) =>
    request<any>(`/api/examguard/attempts/${attemptId}/save`, { method: "POST", body: JSON.stringify({ answers, marked_review }) }, token),
  logExamGuardEvent: (token: string, attemptId: string, event_type: string, metadata: any = {}) =>
    request<any>(`/api/examguard/attempts/${attemptId}/event`, { method: "POST", body: JSON.stringify({ event_type, metadata }) }, token),
  submitExamGuardAttempt: (token: string, attemptId: string, answers: Record<string, number>, exit_type: "COMPLETED" | "VOLUNTARY_EXIT" = "COMPLETED") =>
    request<any>(`/api/examguard/attempts/${attemptId}/submit`, { method: "POST", body: JSON.stringify({ answers, exit_type }) }, token),
  listTpExamGuardReports: (token: string) => request<any>("/api/tp/examguard/reports", {}, token),
  reviewTpExamGuardReport: (token: string, reportId: string, review_status: "REVIEWED_CLEARED" | "REVIEWED_FLAGGED" | "RETAKE_ALLOWED", reviewer_notes: string) =>
    request<any>(`/api/tp/examguard/reports/${reportId}/review`, { method: "POST", body: JSON.stringify({ review_status, reviewer_notes }) }, token),
  collegeAdminOverview: (token: string) => request<any>("/api/college-admin/overview", {}, token),
  validateCollegeMember: (token: string, membershipId: string, status: "ACTIVE" | "SUSPENDED") =>
    request<any>(`/api/college-admin/members/${membershipId}/validate`, { method: "POST", body: JSON.stringify({ status }) }, token),
  controlCollegeCourse: (token: string, courseId: string, action: "APPROVE" | "DISABLE" | "DELETE") =>
    request<any>(`/api/college-admin/courses/${courseId}/control`, { method: "POST", body: JSON.stringify({ action }) }, token),
  evaluatorQueue: (token: string) => request<any>("/api/evaluator/queue", {}, token),
  submitEvaluatorReview: (token: string, verificationId: string, decision: "VERIFIED" | "NEEDS_MORE_EVIDENCE", level: number, feedback: string) =>
    request<any>(`/api/evaluator/review/${verificationId}`, { method: "POST", body: JSON.stringify({ decision, level, feedback }) }, token),
  adminDashboard: (token: string) => request<any>("/api/admin/dashboard", {}, token),
  verifyLedger: (token: string) => request<any>("/api/ledger/verify", {}, token),
  suspendCollege: (token: string, collegeId: string) =>
    request<any>(`/api/admin/colleges/${collegeId}/suspend`, { method: "POST" }, token),
  activateCollege: (token: string, collegeId: string) =>
    request<any>(`/api/admin/colleges/${collegeId}/activate`, { method: "POST" }, token)
};
