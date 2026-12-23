import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";
import { Avatar, Meter, StatusPill } from "./ui";

type AdminTab = "students" | "members" | "courses";

interface CollegeAdminPortalProps {
  token: string;
}

export const CollegeAdminPortal: React.FC<CollegeAdminPortalProps> = ({ token }) => {
  const [tab, setTab] = useState<AdminTab>("students");
  const [students, setStudents] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [courses, setCourses] = useState<any[]>([]);
  const [roleFilter, setRoleFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");

  const loadOverview = async () => {
    try {
      const res = await api.collegeAdminOverview(token);
      setStudents(res.students_progress || []);
      setMembers(res.members || []);
      setCourses(res.courses || []);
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
    <div className="flex flex-col flex-1 min-h-[calc(100vh-56px)] spatial-workspace w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 gap-4">
      {/* Top Navigation Pills */}
      <div className="spatial-glass rounded-2xl px-2 py-1.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "students", label: "Students" },
            { id: "members", label: "Accounts" },
            { id: "courses", label: "Courses" },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setTab(item.id as AdminTab)}
              className={`px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors ${
                tab === item.id ? "bg-[#17153b] text-white" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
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
              <div className="text-xs font-semibold text-slate-500">Total Students</div>
              <div className="figure mt-4">{students.length}</div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold text-slate-500">Verified Skills</div>
              <div className="figure mt-4 text-emerald-700">
                {students.reduce((acc, s) => acc + (s.verified_skills_count || 0), 0)}
              </div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold text-slate-500">Course Enrollments</div>
              <div className="figure mt-4">
                {students.reduce((acc, s) => acc + (s.courses_enrolled || 0), 0)}
              </div>
            </div>
            <div className="spatial-card p-5">
              <div className="text-xs font-semibold text-slate-500">Job Applications</div>
              <div className="figure mt-4">
                {students.reduce((acc, s) => acc + (s.applications_count || 0), 0)}
              </div>
            </div>
          </div>

          <div className="spatial-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-lg text-slate-900">Student progress</h3>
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
                <div key={s.student_id} className="well space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar name={s.full_name || "Student"} />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-slate-900 truncate">{s.full_name}</div>
                        <div className="text-xs text-slate-500">{s.roll_number} · {s.branch} · Adm {s.admission_year}</div>
                      </div>
                    </div>
                    <StatusPill status={s.membership_status} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs font-semibold text-slate-600">
                      <span>Course Progress</span>
                      <span>{s.avg_course_progress_pct}%</span>
                    </div>
                    <Meter value={s.avg_course_progress_pct} label="Course progress" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-slate-700 pt-1">
                    <div>CGPA: <strong>{s.cgpa}</strong></div>
                    <div>Proven Skills: <strong className="text-emerald-700">{s.verified_skills_count}</strong></div>
                    <div>Courses: <strong>{s.courses_enrolled}</strong></div>
                    <div>Applied: <strong className="text-indigo-700">{s.applications_count}</strong></div>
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
              <h3 className="font-bold text-lg text-slate-900">Accounts</h3>
              <p className="text-xs text-slate-500">Approve or suspend students, faculty, placement officers and recruiters.</p>
            </div>
            <div className="flex gap-1.5">
              {[
                { id: "ALL", label: "All" },
                { id: "STUDENT", label: "Students" },
                { id: "EVALUATOR", label: "College Faculty" },
                { id: "TP_OFFICER", label: "T&P Officers" },
                { id: "RECRUITER", label: "Recruiters" },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setRoleFilter(r.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${roleFilter === r.id ? "bg-[var(--verve-primary)] text-white border-[var(--verve-primary)]" : "bg-white text-slate-700 border-slate-200"}`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            {filteredMembers.map((m) => (
              <div key={m.membership_id} className="p-4 rounded-xl border border-transparent bg-slate-50 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-slate-900">{m.full_name}</div>
                  <div className="text-xs text-slate-500">{m.email} · {m.role === "TP_OFFICER" ? "Placement officer" : m.role === "EVALUATOR" ? "Faculty" : m.role.charAt(0) + m.role.slice(1).toLowerCase().replace("_", " ")}</div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusPill status={m.status} />
                  {m.status !== "ACTIVE" && (
                    <button onClick={() => handleValidateMember(m.membership_id, "ACTIVE")} className="px-3 py-1.5 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-bold">
                      Approve
                    </button>
                  )}
                  {m.status === "ACTIVE" && (
                    <button onClick={() => handleValidateMember(m.membership_id, "SUSPENDED")} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold">
                      Suspend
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
            <h3 className="font-bold text-lg text-slate-900">Courses and workshops</h3>
            <p className="text-xs text-slate-500">Approve, disable or delete what the placement officer has published.</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {courses.map((c) => (
              <div key={c.id} className="p-4 rounded-xl border border-transparent bg-slate-50 space-y-3 flex flex-col justify-between">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900">{c.title}</span>
                    <span className={`px-2 py-0.5 rounded-md text-xs font-semibold ${c.approval_status === "APPROVED" ? "bg-emerald-50 text-emerald-700" : c.approval_status === "DISABLED" ? "bg-slate-100 text-slate-600" : "bg-amber-50 text-amber-800"}`}>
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
                    <button onClick={() => handleControlCourse(c.id, "APPROVE")} className="px-3 py-1 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-bold">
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
    </div>
  );
};
