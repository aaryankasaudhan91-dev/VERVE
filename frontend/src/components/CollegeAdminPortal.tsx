import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";

type AdminTab = "students" | "members" | "courses" | "examguard";

interface CollegeAdminPortalProps {
  token: string;
}

export const CollegeAdminPortal: React.FC<CollegeAdminPortalProps> = ({ token }) => {
  const [tab, setTab] = useState<AdminTab>("students");
  const [students, setStudents] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [examOverview, setExamOverview] = useState<any | null>(null);
  const [examReports, setExamReports] = useState<any[]>([]);
  const [retentionDays, setRetentionDays] = useState<number>(90);
  const [autoPurge, setAutoPurge] = useState<boolean>(true);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [reviewerNotes, setReviewerNotes] = useState<string>("");
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");

  const loadOverview = async () => {
    try {
      const [res, egRes, repRes] = await Promise.all([
        api.collegeAdminOverview(token),
        api.collegeAdminExamGuardOverview(token).catch(() => null),
        api.listTpExamGuardReports(token).catch(() => ({ reports: [] })),
      ]);
      setStudents(res.students_progress || []);
      setMembers(res.members || []);
      setCourses(res.courses || []);
      if (egRes) {
        setExamOverview(egRes);
        setRetentionDays(Number(egRes.retention_policy?.retention_days || 90));
        setAutoPurge(Boolean(egRes.retention_policy?.auto_purge_enabled ?? 1));
      }
      setExamReports(repRes?.reports || []);
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to load College Admin overview.");
    }
  };

  useEffect(() => {
    loadOverview();
  }, [token]);

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      if (branchFilter !== "ALL" && s.branch !== branchFilter) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const hit =
          (s.full_name || "").toLowerCase().includes(q) ||
          (s.roll_number || "").toLowerCase().includes(q) ||
          (s.email || "").toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [students, branchFilter, searchTerm]);

  const filteredMembers = useMemo(() => {
    if (roleFilter === "ALL") return members;
    return members.filter((m) => m.role === roleFilter);
  }, [members, roleFilter]);

  const handleValidateMember = async (membershipId: string, status: "ACTIVE" | "SUSPENDED") => {
    await api.validateCollegeMember(token, membershipId, status);
    setStatusMsg(`Member updated to ${status}.`);
    await loadOverview();
  };

  const handleControlCourse = async (courseId: string, action: "APPROVE" | "DISABLE" | "DELETE") => {
    await api.controlCollegeCourse(token, courseId, action);
    setStatusMsg(`Course / Workshop action completed: ${action}.`);
    await loadOverview();
  };

  return (
    <div className="flex flex-col flex-1 min-h-[calc(100vh-56px)] spatial-workspace p-4 md:p-6 gap-5">
      {/* Top Navigation Pills */}
      <div className="spatial-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "students", label: "Monitor Students Progress" },
            { id: "members", label: "Verify & Validate (Student / Faculty / T&P)" },
            { id: "courses", label: "Control T&P Courses & Workshops" },
            { id: "examguard", label: "ExamGuard Governance & Integrity" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as AdminTab)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                tab === item.id ? "bg-[#0F766E] text-white shadow-sm" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-xs font-bold text-[#0F766E]">College Admin Governance</span>
      </div>

      {statusMsg && (
        <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {/* 1. Monitor Students Progress */}
      {tab === "students" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Total Students</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{students.length}</div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Verified Skills</div>
              <div className="text-3xl font-bold text-[#0F766E] mt-1">
                {students.reduce((acc, s) => acc + (s.verified_skills_count || 0), 0)}
              </div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Course Enrollments</div>
              <div className="text-3xl font-bold text-[#4338CA] mt-1">
                {students.reduce((acc, s) => acc + (s.courses_enrolled || 0), 0)}
              </div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Job Applications</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">
                {students.reduce((acc, s) => acc + (s.applications_count || 0), 0)}
              </div>
            </div>
          </div>

          <div className="spatial-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-lg text-slate-900">Student Academic, Skill & Course Progress</h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search student, roll no, or email..."
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs w-56"
                />
                <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
                  <option value="ALL">All Branches</option>
                  <option value="CSE">CSE</option>
                  <option value="IT">IT</option>
                  <option value="AI-ML">AI-ML</option>
                  <option value="ECE">ECE</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStudents.map((s) => (
                <div key={s.student_id} className="p-4 rounded-2xl border border-slate-200/80 bg-white/95 shadow-sm hover:shadow-md transition-all space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={`https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(s.full_name || s.student_id)}&backgroundColor=b6e3f4,c0aede,d1d4f9`}
                        alt={s.full_name}
                        className="w-10 h-10 rounded-xl object-cover border border-slate-200 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{s.full_name}</div>
                        <div className="text-xs text-slate-500">{s.roll_number} · {s.branch} · Adm {s.admission_year}</div>
                      </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${s.membership_status === "ACTIVE" ? "bg-emerald-50 text-[#0F766E]" : "bg-rose-50 text-rose-700"}`}>
                      {s.membership_status}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px] font-semibold text-slate-600">
                      <span>Course Progress</span>
                      <span>{s.avg_course_progress_pct}%</span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#0F766E] transition-all duration-300" style={{ width: `${s.avg_course_progress_pct}%` }} />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl">
                    <div>CGPA: <strong>{s.cgpa}</strong></div>
                    <div>Proven Skills: <strong className="text-[#0F766E]">{s.verified_skills_count}</strong></div>
                    <div>Courses: <strong>{s.courses_enrolled}</strong></div>
                    <div>ExamGuard: <strong className="text-[#4338CA]">{s.exams_taken ?? 0}</strong></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. Verify & Validate Students, College Faculty & T&P Officers */}
      {tab === "members" && (
        <div className="spatial-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-lg text-slate-900">Verify & Validate Campus Accounts</h3>
              <p className="text-xs text-slate-500">Approve or suspend Student, College Faculty (Evaluator), and T&P Officer access.</p>
            </div>
            <div className="flex gap-1.5">
              {[
                { id: "ALL", label: "All" },
                { id: "STUDENT", label: "Students" },
                { id: "EVALUATOR", label: "College Faculty" },
                { id: "TP_OFFICER", label: "T&P Officers" },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRoleFilter(r.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${roleFilter === r.id ? "bg-[#0F766E] text-white border-[#0F766E]" : "bg-white text-slate-700 border-slate-200"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredMembers.map((m) => (
              <div key={m.membership_id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-slate-900">{m.full_name}</div>
                  <div className="text-xs text-slate-500">{m.email} · Role: <strong>{m.role}</strong> · Status: <strong>{m.status}</strong></div>
                </div>
                <div className="flex gap-2">
                  {m.status !== "ACTIVE" && (
                    <button onClick={() => handleValidateMember(m.membership_id, "ACTIVE")} className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold">
                      Verify & Activate
                    </button>
                  )}
                  {m.status === "ACTIVE" && (
                    <button onClick={() => handleValidateMember(m.membership_id, "SUSPENDED")} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold">
                      Suspend Access
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Control Workshops & Courses created by T&P Officer */}
      {tab === "courses" && (
        <div className="spatial-card p-6 space-y-4">
          <div>
            <h3 className="font-bold text-lg text-slate-900">Control T&P Courses & Workshops</h3>
            <p className="text-xs text-slate-500">Approve, disable, or delete Courses and Workshops created by the T&P Officer.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-3 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">{c.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${c.approval_status === "APPROVED" ? "bg-emerald-50 text-[#0F766E]" : c.approval_status === "DISABLED" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>
                      {c.approval_status || "APPROVED"}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {c.format_type || "Course"} ({c.delivery_mode || "Virtual"}) · Skill: {c.target_skill} · {c.duration_hours} hrs · Enrolled: {c.enrollments_count}
                  </div>
                  <div className="text-xs text-slate-600">{c.description}</div>
                </div>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  {c.approval_status !== "APPROVED" && (
                    <button onClick={() => handleControlCourse(c.id, "APPROVE")} className="px-3 py-1 rounded-lg bg-[#0F766E] text-white text-xs font-bold">
                      Approve & Publish
                    </button>
                  )}
                  {c.approval_status !== "DISABLED" && (
                    <button onClick={() => handleControlCourse(c.id, "DISABLE")} className="px-3 py-1 rounded-lg border border-amber-400 text-amber-800 text-xs font-bold">
                      Disable
                    </button>
                  )}
                  {c.college_id !== "" && (
                    <button onClick={() => handleControlCourse(c.id, "DELETE")} className="px-3 py-1 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold">
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. ExamGuard Governance, Retention Policy & Integrity Reports */}
      {tab === "examguard" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Assessments</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{examOverview?.metrics?.total_assessments ?? 0}</div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Total Attempts</div>
              <div className="text-3xl font-bold text-[#0F766E] mt-1">{examOverview?.metrics?.total_attempts ?? 0}</div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Pending Reviews</div>
              <div className="text-3xl font-bold text-amber-700 mt-1">{examOverview?.metrics?.pending_reviews ?? 0}</div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold uppercase text-slate-500">Stored Events</div>
              <div className="text-3xl font-bold text-[#4338CA] mt-1">{examOverview?.metrics?.stored_events_count ?? 0}</div>
            </div>
          </div>

          <div className="spatial-card p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-bold text-lg text-slate-900">Monitoring Data Retention & Privacy Governance</h3>
                <p className="text-xs text-slate-500">
                  Configure retention windows for raw proctoring events (7–365 days) and purge expired monitoring telemetry.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-2 font-semibold text-slate-700">
                Retention Period (Days):
                <input
                  type="number"
                  min={7}
                  max={365}
                  value={retentionDays}
                  onChange={(e) => setRetentionDays(parseInt(e.target.value, 10) || 90)}
                  className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300"
                />
              </label>
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input type="checkbox" checked={autoPurge} onChange={(e) => setAutoPurge(e.target.checked)} />
                Auto-Purge Expired Events
              </label>
              <button
                onClick={async () => {
                  await api.updateExamGuardRetention(token, retentionDays, autoPurge);
                  setStatusMsg(`Updated ExamGuard retention policy to ${retentionDays} days.`);
                  await loadOverview();
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white font-bold"
              >
                Save Policy
              </button>
              <button
                onClick={async () => {
                  const res = await api.purgeExpiredExamGuardEvents(token);
                  setStatusMsg(`Purged ${res.purged_events} expired proctoring event(s).`);
                  await loadOverview();
                }}
                className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-bold"
              >
                Purge Expired Events Now
              </button>
            </div>
          </div>

          <div className="spatial-card p-6 space-y-3">
            <h3 className="font-bold text-lg text-slate-900">Campus ExamGuard Integrity Audit Queue ({examReports.length})</h3>
            {examReports.length === 0 ? (
              <p className="text-xs text-slate-500">No ExamGuard integrity reports recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {examReports.map((r) => (
                  <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-sm text-slate-900">{r.student_name} ({r.roll_number}) — {r.assessment_title}</div>
                      <div className="text-slate-600">
                        Score: {r.score_pct}% · Warnings: {r.total_warnings ?? r.total_strikes} · Risk: <strong>{r.risk_level}</strong> · Review: <strong>{r.review_status}</strong>
                      </div>
                    </div>
                    <button
                      onClick={() => { setSelectedReport(r); setReviewerNotes(r.reviewer_notes || ""); }}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold"
                    >
                      Audit Report
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setSelectedReport(null)}>
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900">College Admin Integrity Audit — {selectedReport.student_name}</h3>
            <p className="text-xs text-slate-600">{selectedReport.summary}</p>
            <div className="flex flex-wrap gap-2">
              {Object.entries(selectedReport.event_frequency || {}).map(([k, v]) => (
                <span key={k} className="px-2 py-1 rounded bg-slate-100 text-xs font-semibold">{k}: {String(v)}</span>
              ))}
            </div>
            <textarea rows={2} value={reviewerNotes} onChange={(e) => setReviewerNotes(e.target.value)} placeholder="Admin audit notes..." className="w-full p-2.5 rounded-lg border border-slate-300 text-xs" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedReport(null)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Close</button>
              <button
                onClick={async () => {
                  await api.reviewTpExamGuardReport(token, selectedReport.id, "REVIEWED_CLEARED", reviewerNotes);
                  setSelectedReport(null);
                  setStatusMsg("Audit marked REVIEWED_CLEARED.");
                  await loadOverview();
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold"
              >
                Mark Cleared
              </button>
              <button
                onClick={async () => {
                  await api.reviewTpExamGuardReport(token, selectedReport.id, "REVIEWED_FLAGGED", reviewerNotes);
                  setSelectedReport(null);
                  setStatusMsg("Audit marked REVIEWED_FLAGGED.");
                  await loadOverview();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold"
              >
                Mark Flagged
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
