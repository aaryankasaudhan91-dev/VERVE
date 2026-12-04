import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";

interface TpExamGuardPortalProps {
  token: string;
}

type TpExamSection = "assessments" | "attempts" | "reports";

function riskBadgeClass(riskLevel: string) {
  if (riskLevel === "LOW_RISK" || riskLevel === "CLEAN_LOW_RISK") {
    return "bg-emerald-50 text-[#0F766E] border border-emerald-200";
  }
  if (riskLevel === "LOW_RISK_WARNING" || riskLevel === "ELEVATED_RISK" || riskLevel === "ELEVATED_RISK_WARNING") {
    return "bg-amber-50 text-amber-800 border border-amber-200";
  }
  return "bg-rose-50 text-rose-800 border border-rose-200";
}

export const TpExamGuardPortal: React.FC<TpExamGuardPortalProps> = ({ token }) => {
  const [section, setSection] = useState<TpExamSection>("assessments");
  const [reports, setReports] = useState<any[]>([]);
  const [attempts, setAttempts] = useState<any[]>([]);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [questionBank, setQuestionBank] = useState<any[]>([]);
  const [tpDrives, setTpDrives] = useState<any[]>([]);
  const [selectedReport, setSelectedReport] = useState<any | null>(null);
  const [reviewerNotes, setReviewerNotes] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [approveBranches, setApproveBranches] = useState<string[]>(["CSE", "IT", "AI-ML"]);
  const [approveYears, setApproveYears] = useState<number[]>([2022, 2023]);

  // Attempts filters
  const [attemptAssessmentFilter, setAttemptAssessmentFilter] = useState<string>("ALL");
  const [attemptStatusFilter, setAttemptStatusFilter] = useState<string>("ALL");

  // Create Assessment form
  const [title, setTitle] = useState("Cloud & SQL Readiness Assessment");
  const [mode, setMode] = useState<"PRACTICE" | "SECURE">("SECURE");
  const [targetSkill, setTargetSkill] = useState("SQL");
  const [difficulty, setDifficulty] = useState("Medium");
  const [duration, setDuration] = useState(20);
  const [passingScore, setPassingScore] = useState(70);
  const [retentionDays, setRetentionDays] = useState(90);
  const [monitoringEnabled, setMonitoringEnabled] = useState(true);
  const [fullscreenRequired, setFullscreenRequired] = useState(true);
  const [requireWebcam, setRequireWebcam] = useState(false);
  const [instructions, setInstructions] = useState("");
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [bankSkillFilter, setBankSkillFilter] = useState("ALL");
  const [bankDiffFilter, setBankDiffFilter] = useState("ALL");

  // Custom question builder
  const [customQuestions, setCustomQuestions] = useState<
    Array<{ prompt: string; options: string[]; correct_index: number; explanation: string; difficulty: string }>
  >([]);
  const [qPrompt, setQPrompt] = useState("");
  const [qOpt0, setQOpt0] = useState("");
  const [qOpt1, setQOpt1] = useState("");
  const [qOpt2, setQOpt2] = useState("");
  const [qOpt3, setQOpt3] = useState("");
  const [qCorrect, setQCorrect] = useState(0);
  const [qExplain, setQExplain] = useState("");
  const [qDiff, setQDiff] = useState("Medium");

  const loadData = async () => {
    const [repRes, attRes, assRes, bankRes, tpRes] = await Promise.all([
      api.listTpExamGuardReports(token),
      api.listTpExamGuardAttempts(token),
      api.listExamGuardAssessments(token),
      api.listExamGuardQuestionBank(token),
      api.tpDashboard(token),
    ]);
    setReports(repRes.reports || []);
    setAttempts(attRes.attempts || []);
    setAssessments(assRes.assessments || []);
    setQuestionBank(bankRes.questions || []);
    setTpDrives(tpRes.drives || []);
  };

  useEffect(() => {
    loadData();
  }, [token]);

  const handleAddCustomQuestion = () => {
    const opts = [qOpt0, qOpt1, qOpt2, qOpt3].map((s) => s.trim()).filter(Boolean);
    if (!qPrompt.trim() || opts.length < 2) {
      setStatusMsg("Enter a question prompt and at least 2 options to add a custom question.");
      return;
    }
    setCustomQuestions((prev) => [
      ...prev,
      {
        prompt: qPrompt.trim(),
        options: opts,
        correct_index: Math.min(qCorrect, opts.length - 1),
        explanation: qExplain.trim() || "Verified assessment rubric answer.",
        difficulty: qDiff,
      },
    ]);
    setQPrompt("");
    setQOpt0("");
    setQOpt1("");
    setQOpt2("");
    setQOpt3("");
    setQCorrect(0);
    setQExplain("");
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.createExamGuardAssessment(token, {
      title,
      mode,
      target_skill: targetSkill,
      duration_minutes: duration,
      passing_score_pct: passingScore,
      retention_days: retentionDays,
      monitoring_enabled: monitoringEnabled,
      fullscreen_required: fullscreenRequired,
      require_webcam_consent: requireWebcam,
      difficulty,
      instructions,
      question_ids: selectedBankIds,
      questions: customQuestions,
    });
    setStatusMsg(`Published ${mode} assessment "${title}" (${res.question_count} questions).`);
    setSelectedBankIds([]);
    setCustomQuestions([]);
    setInstructions("");
    await loadData();
  };

  const handleToggleMonitoring = async (assessment: any) => {
    const nextVal = !Boolean(assessment.monitoring_enabled);
    await api.updateExamGuardAssessment(token, assessment.id, { monitoring_enabled: nextVal });
    setStatusMsg(`Updated "${assessment.title}" — monitoring ${nextVal ? "ENABLED" : "DISABLED"}.`);
    await loadData();
  };

  const handleReview = async (decision: "REVIEWED" | "REVIEWED_CLEARED" | "REVIEWED_FLAGGED") => {
    if (!selectedReport) return;
    const res = await api.reviewTpExamGuardReport(token, selectedReport.id, decision, reviewerNotes);
    setSelectedReport(null);
    setReviewerNotes("");
    setStatusMsg(
      res.skill_synced
        ? `Report marked as ${decision}. Verified Skill Graph synced for student.`
        : `Integrity report marked as ${decision}.`
    );
    await loadData();
  };

  const filteredBank = questionBank.filter((q) => {
    if (bankSkillFilter !== "ALL" && q.skill.toLowerCase() !== bankSkillFilter.toLowerCase()) return false;
    if (bankDiffFilter !== "ALL" && q.difficulty.toLowerCase() !== bankDiffFilter.toLowerCase()) return false;
    return true;
  });

  const filteredAttempts = attempts.filter((a) => {
    if (attemptAssessmentFilter !== "ALL" && a.assessment_id !== attemptAssessmentFilter) return false;
    if (attemptStatusFilter !== "ALL" && a.status !== attemptStatusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-semibold flex justify-between items-center">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-xs underline">Dismiss</button>
        </div>
      )}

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

      {/* ExamGuard Sub-Navigation */}
      <div className="spatial-glass rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "assessments", label: `Create & Configure Assessments (${assessments.length})` },
            { id: "attempts", label: `Assessment Attempts (${attempts.length})` },
            { id: "reports", label: `Integrity Reports & Human Review (${reports.length})` },
          ].map((item) => (
            <button
              key={item.id}
              onClick={() => setSection(item.id as TpExamSection)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                section === item.id ? "bg-[#0F766E] text-white" : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="text-xs font-bold text-[#4338CA]">VERVE ExamGuard · Officer Console</span>
      </div>

      {section === "assessments" && (
        <div className="space-y-6">
          <form onSubmit={handleCreate} className="spatial-card p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Create ExamGuard Assessment</h3>
                <p className="text-xs text-slate-500">Configure mode, time limit, difficulty, monitoring rules, and select or author questions.</p>
              </div>
              <span className="text-xs font-semibold text-[#0F766E]">
                Selected Bank: {selectedBankIds.length} · Custom: {customQuestions.length}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Assessment Title" className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2" />
              <select value={mode} onChange={(e) => setMode(e.target.value as any)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="SECURE">SECURE Placement Assessment</option>
                <option value="PRACTICE">PRACTICE Assessment</option>
              </select>
              <input value={targetSkill} onChange={(e) => setTargetSkill(e.target.value)} placeholder="Target Skill (e.g., SQL)" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />

              <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="Easy">Difficulty: Easy</option>
                <option value="Medium">Difficulty: Medium</option>
                <option value="Hard">Difficulty: Hard</option>
                <option value="Mixed">Difficulty: Mixed</option>
              </select>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 shrink-0">Duration (m):</span>
                <input type="number" min={5} max={180} value={duration} onChange={(e) => setDuration(parseInt(e.target.value, 10) || 15)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 shrink-0">Pass %:</span>
                <input type="number" min={40} max={95} value={passingScore} onChange={(e) => setPassingScore(parseInt(e.target.value, 10) || 70)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-600 shrink-0">Retention (d):</span>
                <input type="number" min={7} max={365} value={retentionDays} onChange={(e) => setRetentionDays(parseInt(e.target.value, 10) || 90)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
            </div>

            <textarea
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Optional instructions shown to students before starting..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />

            <div className="flex flex-wrap gap-5 text-xs font-semibold text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={monitoringEnabled} onChange={(e) => setMonitoringEnabled(e.target.checked)} />
                Enable Browser Focus Monitoring
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={fullscreenRequired} onChange={(e) => setFullscreenRequired(e.target.checked)} />
                Require Fullscreen (Secure Mode)
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={requireWebcam} onChange={(e) => setRequireWebcam(e.target.checked)} />
                Offer Optional Informed-Consent Webcam Presence Check
              </label>
            </div>

            {/* Question Bank Selector */}
            <div className="p-4 rounded-xl border border-slate-200 bg-white space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-sm text-slate-900">Select Questions from Curated Bank</div>
                <div className="flex gap-2 text-xs">
                  <select value={bankSkillFilter} onChange={(e) => setBankSkillFilter(e.target.value)} className="px-2 py-1 rounded border border-slate-300">
                    <option value="ALL">All Skills</option>
                    <option value="Python">Python</option>
                    <option value="SQL">SQL</option>
                    <option value="FastAPI">FastAPI</option>
                    <option value="DSA">DSA</option>
                    <option value="Docker">Docker</option>
                    <option value="Aptitude">Aptitude</option>
                  </select>
                  <select value={bankDiffFilter} onChange={(e) => setBankDiffFilter(e.target.value)} className="px-2 py-1 rounded border border-slate-300">
                    <option value="ALL">All Difficulties</option>
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {filteredBank.map((q) => {
                  const checked = selectedBankIds.includes(q.id);
                  return (
                    <label key={q.id} className="flex items-start gap-2 p-2 rounded-lg border border-slate-100 hover:bg-slate-50 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setSelectedBankIds((prev) => (e.target.checked ? [...prev, q.id] : prev.filter((id) => id !== q.id)))
                        }
                        className="mt-0.5"
                      />
                      <div>
                        <span className="font-semibold text-slate-800">{q.prompt}</span>
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                          {q.skill} · {q.difficulty}
                        </span>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Custom Question Builder */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5">
              <div className="font-bold text-sm text-slate-900">Add Custom Question ({customQuestions.length} added)</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                <input value={qPrompt} onChange={(e) => setQPrompt(e.target.value)} placeholder="Question prompt..." className="px-3 py-2 rounded-lg border border-slate-300 md:col-span-2 bg-white" />
                <select value={qDiff} onChange={(e) => setQDiff(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 bg-white">
                  <option value="Easy">Easy</option>
                  <option value="Medium">Medium</option>
                  <option value="Hard">Hard</option>
                </select>
                <input value={qOpt0} onChange={(e) => setQOpt0(e.target.value)} placeholder="Option 1" className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
                <input value={qOpt1} onChange={(e) => setQOpt1(e.target.value)} placeholder="Option 2" className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
                <input value={qOpt2} onChange={(e) => setQOpt2(e.target.value)} placeholder="Option 3" className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
                <input value={qOpt3} onChange={(e) => setQOpt3(e.target.value)} placeholder="Option 4" className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
                <select value={qCorrect} onChange={(e) => setQCorrect(parseInt(e.target.value, 10))} className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white">
                  <option value={0}>Correct: Option 1</option>
                  <option value={1}>Correct: Option 2</option>
                  <option value={2}>Correct: Option 3</option>
                  <option value={3}>Correct: Option 4</option>
                </select>
                <input value={qExplain} onChange={(e) => setQExplain(e.target.value)} placeholder="Answer explanation..." className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white" />
              </div>
              <button type="button" onClick={handleAddCustomQuestion} className="px-3 py-1.5 rounded-lg border border-[#0F766E] text-[#0F766E] text-xs font-bold bg-white">
                + Add Custom Question
              </button>
            </div>

            <div className="flex justify-end">
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-bold">
                Publish Assessment
              </button>
            </div>
          </form>

          {/* Manage Published Assessments & Monitoring Toggles */}
          <div className="spatial-card p-6 space-y-3">
            <h3 className="text-base font-bold text-slate-900">Published Assessments & Monitoring Controls</h3>
            <div className="space-y-2">
              {assessments.map((a) => (
                <div key={a.id} className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{a.title}</div>
                    <div className="text-slate-500">
                      {a.mode} · Skill: {a.target_skill} · {a.difficulty} · {a.duration_minutes} mins · {a.question_count} Qs · Retention: {a.retention_days ?? 90}d
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-full font-bold ${a.monitoring_enabled ? "bg-emerald-50 text-[#0F766E]" : "bg-slate-100 text-slate-600"}`}>
                      Monitoring: {a.monitoring_enabled ? "ON" : "OFF"}
                    </span>
                    {a.college_id !== "" && (
                      <button
                        onClick={() => handleToggleMonitoring(a)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50"
                      >
                        {a.monitoring_enabled ? "Disable Monitoring" : "Enable Monitoring"}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {section === "attempts" && (
        <div className="spatial-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Student Assessment Attempts</h3>
              <p className="text-xs text-slate-500">Track completion status, scores, time used, and accessible alternative usage.</p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              <select value={attemptAssessmentFilter} onChange={(e) => setAttemptAssessmentFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300">
                <option value="ALL">All Assessments</option>
                {assessments.map((a) => (
                  <option key={a.id} value={a.id}>{a.title}</option>
                ))}
              </select>
              <select value={attemptStatusFilter} onChange={(e) => setAttemptStatusFilter(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-300">
                <option value="ALL">All Statuses</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="COMPLETED">COMPLETED</option>
                <option value="VOLUNTARY_EXIT">VOLUNTARY_EXIT</option>
                <option value="TIMED_OUT">TIMED_OUT</option>
                <option value="AUTO_SUBMITTED_VIOLATION_LIMIT">AUTO_SUBMITTED_VIOLATION_LIMIT</option>
              </select>
            </div>
          </div>

          {filteredAttempts.length === 0 ? (
            <p className="text-sm text-slate-500">No assessment attempts matching the selected filters.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredAttempts.map((att) => (
                <div key={att.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {att.student_name} ({att.roll_number} · {att.branch}) — {att.assessment_title}
                    </div>
                    <div className="text-slate-600">
                      Mode: <strong>{att.assessment_mode}</strong> · Status: <strong>{att.status}</strong> · Score: <strong>{att.score_pct ?? "--"}%</strong> · Warnings: {att.strike_count} · Duration: {att.duration_seconds_used ?? 0}s
                      {att.accessible_alternative_used ? " · Accessible Non-Webcam Mode" : ""}
                    </div>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full font-bold ${riskBadgeClass(att.risk_level || "LOW_RISK")}`}>
                    {att.risk_level || att.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {section === "reports" && (
        <div className="spatial-card p-6 space-y-4">
          <div>
            <h3 className="text-lg font-bold text-slate-900">ExamGuard Integrity Reports & Human Review Queue</h3>
            <p className="text-xs text-slate-500">
              Risk indicators are advisory only and never automatically reject students. Review suspicious events and record your human decision.
            </p>
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-slate-500">No completed or finalized assessment reports yet.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((r) => (
                <div key={r.id} className="p-4 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {r.student_name} ({r.roll_number}) — {r.assessment_title}
                    </div>
                    <div className="text-xs text-slate-600">
                      Score: {r.score_pct}% · Warnings: {r.total_warnings ?? r.total_strikes} · Risk Score: {r.risk_score ?? 0}/100 · Status: {r.attempt_status} · Review: <strong>{r.review_status}</strong>
                    </div>
                    {r.reviewer_notes && <div className="text-[11px] text-slate-500 mt-0.5">Reviewer Notes: {r.reviewer_notes}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${riskBadgeClass(r.risk_level)}`}>
                      {r.risk_level}
                    </span>
                    <button
                      onClick={() => {
                        setSelectedReport(r);
                        setReviewerNotes(r.reviewer_notes || "");
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
                    >
                      Inspect & Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {selectedReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" onClick={() => setSelectedReport(null)}>
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Integrity Report — {selectedReport.student_name}</h3>
                <p className="text-xs text-slate-500">{selectedReport.assessment_title} · Score: {selectedReport.score_pct}% · Status: {selectedReport.attempt_status}</p>
              </div>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${riskBadgeClass(selectedReport.risk_level)}`}>
                {selectedReport.risk_level} ({selectedReport.risk_score ?? 0}/100)
              </span>
            </div>

            <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">{selectedReport.summary}</p>

            {/* Event Frequency Breakdown */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">Event Frequency ({selectedReport.total_warnings ?? selectedReport.total_strikes} total)</div>
              <div className="flex flex-wrap gap-2">
                {Object.keys(selectedReport.event_frequency || {}).length === 0 ? (
                  <span className="text-xs text-slate-500">No events recorded.</span>
                ) : (
                  Object.entries(selectedReport.event_frequency).map(([etype, cnt]) => (
                    <span key={etype} className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 text-xs font-semibold">
                      {etype}: {String(cnt)}
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* Chronological Event Timeline */}
            <div className="space-y-1.5">
              <div className="text-xs font-bold text-slate-800">Chronological Event Timeline</div>
              <div className="max-h-48 overflow-y-auto space-y-1.5 border rounded-xl p-3 bg-slate-50">
                {(selectedReport.events || []).length === 0 ? (
                  <div className="text-xs text-slate-500">Zero suspicious events logged.</div>
                ) : (
                  selectedReport.events.map((ev: any, idx: number) => (
                    <div key={idx} className="text-xs border-b border-slate-200 pb-1.5 last:border-b-0">
                      <div className="flex justify-between">
                        <span className="font-bold text-slate-800">{ev.event_type} (Warning #{ev.strike_number})</span>
                        <span className="text-slate-500">{String(ev.created_at).slice(0, 19)}</span>
                      </div>
                      {ev.metadata?.reason && <div className="text-[11px] text-slate-600">{ev.metadata.reason}</div>}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-bold text-slate-800">Human Reviewer Notes</label>
              <textarea
                rows={2}
                value={reviewerNotes}
                onChange={(e) => setReviewerNotes(e.target.value)}
                placeholder="Add human reviewer notes and fairness rationale..."
                className="w-full p-2.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => setSelectedReport(null)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Close</button>
              <button onClick={() => handleReview("REVIEWED")} className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold">Mark Reviewed</button>
              <button onClick={() => handleReview("REVIEWED_CLEARED")} className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">Mark Cleared</button>
              <button onClick={() => handleReview("REVIEWED_FLAGGED")} className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold">Mark Flagged</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
