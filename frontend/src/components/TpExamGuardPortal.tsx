import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";

interface TpExamGuardPortalProps {
  token: string;
}

export const TpExamGuardPortal: React.FC<TpExamGuardPortalProps> = ({ token }) => {
  const [reports, setReports] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [tpDrives, setTpDrives] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [reviewerNotes, setReviewerNotes] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [approveBranches, setApproveBranches] = useState<string[]>(["CSE", "IT", "AI-ML"]);
  const [approveYears, setApproveYears] = useState<number[]>([2022, 2023]);

  // Create Assessment form
  const [title, setTitle] = useState("Cloud & SQL Readiness Assessment");
  const [mode, setMode] = useState<"PRACTICE" | "SECURE">("SECURE");
  const [targetSkill, setTargetSkill] = useState("SQL");
  const [duration, setDuration] = useState(20);
  const [requireWebcam, setRequireWebcam] = useState(false);

  const loadData = async () => {
    const [repRes, assRes, tpRes] = await Promise.all([
      api.listTpExamGuardReports(token),
      api.listExamGuardAssessments(token),
      api.tpDashboard(token),
    ]);
    setReports(repRes.reports || []);
    setAssessments(assRes.assessments || []);
    setTpDrives(tpRes.drives || []);
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createExamGuardAssessment(token, {
      title,
      mode,
      target_skill: targetSkill,
      duration_minutes: duration,
      require_webcam_consent: requireWebcam,
      difficulty: "Medium",
    });
    setStatusMsg(`Created ${mode} assessment "${title}".`);
    await loadData();
  };

  const handleReview = async (decision: "REVIEWED_CLEARED" | "REVIEWED_FLAGGED") => {
    if (!selectedReport) return;
    await api.reviewTpExamGuardReport(token, selectedReport.id, decision, reviewerNotes);
    setSelectedReport(null);
    setReviewerNotes("");
    setStatusMsg(`Integrity report marked as ${decision}.`);
    await loadData();
  };

  return (
    <div className="space-y-6">
      {statusMsg && <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold">{statusMsg}</div>}

      {/* Recruiter Offer / Drive Approval Gate (only T&P-approved offers matching Branch & Admission Year are visible to students) */}
      <div className="spatial-card p-6 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Recruiter Job Offers — T&P Year & Branch Filter Gate</h3>
          <p className="text-xs text-slate-500">Select which Branches and College Admission Years can view and apply before approving a Recruiter offer.</p>
        </div>
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap gap-6 text-xs">
          <div className="space-y-1">
            <span className="font-bold text-slate-700 block">Allowed Branches:</span>
            <div className="flex flex-wrap gap-2">
              {["CSE", "IT", "AI-ML", "ECE"].map((br) => (
                <label key={br} className="flex items-center gap-1 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={approveBranches.includes(br)}
                    onChange={(e) =>
                      setApproveBranches((prev) => (e.target.checked ? [...prev, br] : prev.filter((x) => x !== br)))
                    }
                  />
                  {br}
                </label>
              ))}
            </div>
          </div>
          <div className="space-y-1">
            <span className="font-bold text-slate-700 block">Allowed Admission Years:</span>
            <div className="flex flex-wrap gap-2">
              {[2021, 2022, 2023, 2024, 2025].map((yr) => (
                <label key={yr} className="flex items-center gap-1 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={approveYears.includes(yr)}
                    onChange={(e) =>
                      setApproveYears((prev) => (e.target.checked ? [...prev, yr] : prev.filter((x) => x !== yr)))
                    }
                  />
                  {yr}
                </label>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-2">
          {tpDrives.map((d) => (
            <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-bold text-sm text-slate-900">{d.role_title} — {d.company_name}</div>
                <div className="text-xs text-slate-500">Slot: {d.slot_date} · Status: <strong>{d.status}</strong></div>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    await api.approveTpDrive(token, d.id, "APPROVE", approveBranches, approveYears);
                    setStatusMsg(`Approved "${d.role_title}" for [${approveBranches.join(", ")}] · Admission Years [${approveYears.join(", ")}]`);
                    await loadData();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold"
                >
                  {d.status === "PUBLISHED" ? "Update Year/Branch Filter" : "Approve for Students"}
                </button>
                {d.status !== "REJECTED" && (
                  <button
                    onClick={async () => {
                      await api.approveTpDrive(token, d.id, "REJECT");
                      setStatusMsg(`Rejected "${d.role_title}" — hidden from Students.`);
                      await loadData();
                    }}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold"
                  >
                    Reject
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <form onSubmit={handleCreate} className="spatial-card p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900">Create ExamGuard Assessment</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assessment Title" className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2" />
          <select value={mode} onChange={(e) => setMode(e.target.value as any)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm">
            <option value="SECURE">SECURE Placement Test</option>
            <option value="PRACTICE">PRACTICE Test</option>
          </select>
          <input value={targetSkill} onChange={(e) => setTargetSkill(e.target.value)} placeholder="Target Skill" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <input type="number" value={duration} onChange={(e) => setDuration(parseInt(e.target.value, 10) || 15)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 md:col-span-2">
            <input type="checkbox" checked={requireWebcam} onChange={(e) => setRequireWebcam(e.target.checked)} />
            Require Optional Webcam Consent Gate
          </label>
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-bold">Publish Assessment</button>
        </div>
        <div className="text-xs text-slate-500">Active Assessments: {assessments.map((a) => `${a.title} (${a.mode})`).join(" · ")}</div>
      </form>

      <div className="spatial-card p-6 space-y-4">
        <h3 className="text-lg font-bold text-slate-900">ExamGuard Integrity Reports & Human Review Queue</h3>
        {reports.length === 0 ? (
          <p className="text-sm text-slate-500">No completed or terminated assessment reports yet.</p>
        ) : (
          <div className="space-y-3">
            {reports.map((r) => (
              <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-sm text-slate-900">{r.student_name} ({r.roll_number}) — {r.assessment_title}</div>
                  <div className="text-xs text-slate-600">Score: {r.score_pct}% · Strikes: {r.total_strikes}/3 · Status: {r.attempt_status} · Review: {r.review_status}</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${r.risk_level === "CLEAN_LOW_RISK" ? "bg-emerald-50 text-[#0F766E]" : r.risk_level === "ELEVATED_RISK_WARNING" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-800"}`}>
                    {r.risk_level}
                  </span>
                  <button onClick={() => { setSelectedReport(r); setReviewerNotes(r.reviewer_notes || ""); }} className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">
                    Inspect Timeline
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setSelectedReport(null)}>
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-slate-900">Integrity Report Timeline — {selectedReport.student_name}</h3>
            <p className="text-xs text-slate-600">{selectedReport.summary}</p>
            <div className="max-h-48 overflow-y-auto space-y-1.5 border rounded-xl p-3 bg-slate-50">
              {(selectedReport.events || []).length === 0 ? (
                <div className="text-xs text-slate-500">Zero violation events logged.</div>
              ) : (
                selectedReport.events.map((ev: any, idx: number) => (
                  <div key={idx} className="text-xs flex justify-between border-b border-slate-200 pb-1">
                    <span className="font-bold text-slate-800">{ev.event_type} (Strike {ev.strike_number})</span>
                    <span className="text-slate-500">{ev.created_at.slice(0, 19)}</span>
                  </div>
                ))
              )}
            </div>
            <textarea rows={2} value={reviewerNotes} onChange={(e) => setReviewerNotes(e.target.value)} placeholder="Add human reviewer notes..." className="w-full p-2.5 rounded-lg border border-slate-300 text-xs" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setSelectedReport(null)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Close</button>
              <button onClick={() => handleReview("REVIEWED_CLEARED")} className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">Mark Cleared</button>
              <button onClick={() => handleReview("REVIEWED_FLAGGED")} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">Mark Flagged</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
