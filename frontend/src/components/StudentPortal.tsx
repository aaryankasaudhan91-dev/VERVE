import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";
import { CoursesPortal } from "./CoursesPortal";
import { ExamGuardWorkspace } from "./ExamGuardWorkspace";
import { Avatar, Figures, Meter, SkillLevel, StatusPill, evidenceLabel, isProven, statusLabel } from "./ui";

export type StudentSubRoute = "dashboard" | "skills" | "practice" | "examguard" | "courses" | "drives" | "privacy" | "profile";

interface StudentPortalProps {
  token: string;
  activeTab: StudentSubRoute;
  onSelectTab: (tab: StudentSubRoute) => void;
  onExamActiveChange?: (active: boolean) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ token, activeTab, onSelectTab, onExamActiveChange }) => {
  const [dash, setDash] = useState<any | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("");

  // Connector & manual proof state
  const [ghHandle, setGhHandle] = useState("aarav-dev");
  const [lcHandle, setLcHandle] = useState("aarav_lc");
  const [manualSkill, setManualSkill] = useState("Docker");
  const [manualTier, setManualTier] = useState("LAB_SUBMISSION");
  const [manualSummary, setManualSummary] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});

  // Gemini Socratic Coding Practice state
  const [practiceLang, setPracticeLang] = useState("Python");
  const [practiceTopic, setPracticeTopic] = useState("DSA & Algorithms");
  const [practiceQuestions, setPracticeQuestions] = useState<any[]>([]);
  const [activeQIdx, setActiveQIdx] = useState(0);
  const [codeAttempt, setCodeAttempt] = useState("def solve(nums):\n    pass\n");
  const [errorTrace, setErrorTrace] = useState("");
  const [expectedOutput, setExpectedOutput] = useState("");
  const [socraticFeedback, setSocraticFeedback] = useState<any | null>(null);
  const [generatingQuestions, setGeneratingQuestions] = useState(false);
  const [evaluatingPractice, setEvaluatingPractice] = useState(false);

  // Bilingual Coach + Mock Drive
  const [bilingualLang, setBilingualLang] = useState("Hinglish");
  const [bilingualInput, setBilingualInput] = useState("");
  const [bilingualRes, setBilingualRes] = useState<any | null>(null);

  // Privacy & Transfer
  const [recruiterVisible, setRecruiterVisible] = useState(true);
  const [transferCollege, setTransferCollege] = useState("college-ltce-demo");
  const [vcOutput, setVcOutput] = useState<any | null>(null);

  // Editable Student Profile (Projects, GitHub, LinkedIn, Email, Marksheet)
  const [contactEmail, setContactEmail] = useState("");
  const [profileGithub, setProfileGithub] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [projectsList, setProjectsList] = useState<Array<{ title: string; tech_stack: string; repo_url: string; description: string }>>([]);
  const [projTitle, setProjTitle] = useState("");
  const [projTech, setProjTech] = useState("");
  const [projUrl, setProjUrl] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [marksheetSummary, setMarksheetSummary] = useState("");
  const [marksheetFilename, setMarksheetFilename] = useState("");
  const [marksheetB64, setMarksheetB64] = useState("");
  const [admissionYear, setAdmissionYear] = useState<number>(2022);

  const loadDash = async () => {
    try {
      const res = await api.studentDashboard(token);
      setDash(res);
      setRecruiterVisible(Boolean(res.student?.recruiter_visible ?? 1));
      setContactEmail(res.student?.contact_email || res.student?.email || "");
      setProfileGithub(res.student?.github_handle || "");
      setLinkedinUrl(res.student?.linkedin_url || "");
      setAdmissionYear(Number(res.student?.admission_year || 2022));
      setProjectsList(Array.isArray(res.student?.projects) ? res.student.projects : []);
      setMarksheetSummary(res.student?.marksheet_summary || "");
      setMarksheetFilename(res.student?.marksheet_filename || "");
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to load student dashboard.");
    }
  };

  useEffect(() => {
    loadDash();
  }, [token]);

  const handleGenerateQuestions = async () => {
    setGeneratingQuestions(true);
    setStatusMsg("");
    try {
      const res = await api.generatePracticeQuestions(token, practiceLang, practiceTopic, 3);
      setPracticeQuestions(res.questions || []);
      setActiveQIdx(0);
      if (res.questions?.[0]?.starter_code) {
        setCodeAttempt(res.questions[0].starter_code);
      }
      setSocraticFeedback(null);
      setStatusMsg(`Generated ${res.questions?.length || 0} ${practiceLang} practice questions (${res.source}).`);
    } catch (err: any) {
      setStatusMsg(err?.message?.includes("fetch") ? "Backend server (port 8000) is offline. Start FastAPI backend to generate AI questions." : (err.message || "Failed to generate practice questions."));
    } finally {
      setGeneratingQuestions(false);
    }
  };

  const handleEvaluatePractice = async () => {
    const q = practiceQuestions[activeQIdx];
    setEvaluatingPractice(true);
    try {
      const res = await api.evaluatePracticeSocratic(token, {
        language: practiceLang,
        question_prompt: q?.prompt || practiceTopic,
        code: codeAttempt,
        error_text: errorTrace,
        expected_behavior: expectedOutput,
      });
      setSocraticFeedback(res);
    } catch (err: any) {
      setStatusMsg(err.message || "Evaluation error.");
    } finally {
      setEvaluatingPractice(false);
    }
  };

  const handleImportConnectors = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.importConnectors(token, ghHandle, lcHandle);
    setStatusMsg("Profile handles saved. Submit a project link as evidence to get a skill verified.");
    await loadDash();
  };

  const handleManualUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    if (!manualUrl.trim() && !manualFile) {
      setStatusMsg("Attach a file or paste a link. Skills cannot be reviewed without proof.");
      return;
    }
    setManualBusy(true);
    try {
      let fileId = "";
      if (manualFile) {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(new Error("Could not read the selected file."));
          reader.readAsDataURL(manualFile);
        });
        fileId = (await api.uploadEvidence(token, manualFile.name, manualFile.type, dataUrl.split(",")[1] || "")).file_id;
      }
      await api.submitStudentSkill(token, manualSkill, 3.5, manualTier, manualSummary, manualUrl.trim(), fileId);
      setManualSummary("");
      setManualUrl("");
      setManualFile(null);
      form.reset();
      setStatusMsg(`Submitted ${manualSkill} evidence for faculty review.`);
      await loadDash();
    } catch (err: any) {
      setStatusMsg(err.message || "Could not submit evidence.");
    } finally {
      setManualBusy(false);
    }
  };

  const handleDownloadPdfResume = async () => {
    const resp = await fetch("http://127.0.0.1:8000/api/student/resume/pdf", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "verve_verified_resume.pdf";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportVc = async () => {
    const vc = await api.exportVerifiableCredential(token);
    setVcOutput(vc);
    setStatusMsg("Generated Open Badges 3.0 / W3C Verifiable Credential.");
  };

  const handleApplyDrive = async (driveId: string) => {
    try {
      await api.applyToDrive(token, driveId);
      setStatusMsg("Application sent.");
      await loadDash();
    } catch (err: any) {
      setStatusMsg(err.message || "Could not submit the application.");
    }
  };

  const handleAppeal = async (driveId: string) => {
    try {
      await api.submitAppeal(token, driveId, (appealReasons[driveId] || "").trim());
      setAppealReasons((prev) => ({ ...prev, [driveId]: "" }));
      setStatusMsg("Review request sent to your T&P office.");
      await loadDash();
    } catch (err: any) {
      setStatusMsg(err.message || "Could not send the review request.");
    }
  };

  const handleToggleConsent = async () => {
    const next = !recruiterVisible;
    await api.updatePrivacyConsent(token, true, true, next);
    setRecruiterVisible(next);
    setStatusMsg(`Recruiter visibility updated to ${next ? "VISIBLE" : "HIDDEN"}.`);
  };

  const student = dash?.student || {};
  const skills: any[] = dash?.skills || [];
  const drives: any[] = dash?.drives || [];
  const verifiedCount = skills.filter((s) => isProven(s)).length;
  const proven = skills.filter(isProven);
  const openDrives = drives.filter((d) => !d.application);
  const nextDrive = [...openDrives].sort((a, b) => Number(b.eligibility?.eligible) - Number(a.eligibility?.eligible) || (b.match?.verified_match_pct ?? 0) - (a.match?.verified_match_pct ?? 0))[0];
  const plan: any[] = dash?.gap_roadmap || [];
  const planHours = plan.reduce((sum, g) => sum + Number(g.hours), 0);
  const bestMatch = Math.max(0, ...drives.map((d) => d.match?.verified_match_pct ?? 0));

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {activeTab === "dashboard" && !dash && !statusMsg && <p className="tile text-sm text-[var(--verve-text-muted)]">Loading your dashboard…</p>}
      {activeTab === "dashboard" && dash && (
        <div className="bento">
          <section className="tile flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Avatar name={student.full_name || "Student"} className="w-14 h-14 text-lg" />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold leading-tight">{student.full_name || "Student"}</h1>
                <p className="text-sm text-[var(--verve-text-muted)] mt-0.5">{student.college_name}, {student.branch}, class of {student.batch_year}, {student.roll_number}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleDownloadPdfResume} className="btn btn-primary">Download resume</button>
              <button onClick={handleExportVc} className="btn btn-quiet">Export credential</button>
            </div>
          </section>

          <Figures items={[
            { label: "Skills proven", value: `${verifiedCount}/${skills.length}`, note: skills.length > verifiedCount ? `${skills.length - verifiedCount} not checked yet` : "all checked" },
            { label: "Best match", value: `${Math.round(bestMatch)}%`, note: "among open jobs" },
            { label: "CGPA", value: student.cgpa ?? 0, note: "college record" },
            { label: "Backlogs", value: student.active_backlogs ?? 0, note: "active" },
            { label: "Open jobs", value: drives.length, note: `${drives.filter((d) => d.eligibility?.eligible).length} you can apply to` },
            { label: "Applied", value: drives.filter((d) => d.application).length, note: "applications" }
          ]} />

          {vcOutput && (
            <section className="tile text-xs overflow-x-auto">
              <h2 className="font-bold text-sm mb-2">Open Badges 3.0 credential</h2>
              <pre>{JSON.stringify(vcOutput, null, 2)}</pre>
            </section>
          )}

          <section className={`tile space-y-4 ${nextDrive ? "c8" : ""}`}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-bold text-xl">Your skills and their evidence</h2>
              <button onClick={() => onSelectTab("skills")} className="btn btn-quiet !py-2">Add evidence</button>
            </div>
            {skills.length === 0 && <p className="text-sm text-[var(--verve-text-muted)]">No skills yet. Add a project link or a lab file to get your first one checked.</p>}
            <div className="grid sm:grid-cols-2 gap-x-6">
              {skills.map((sk) => (
                <article key={sk.id} className="py-4 space-y-2.5 border-t border-[var(--verve-border)]">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-bold">{sk.skill}</h3>
                    <StatusPill status={sk.status} />
                  </div>
                  <SkillLevel level={sk.level} proven={isProven(sk)} />
                  <p className="text-sm leading-relaxed">{sk.evidence_summary}</p>
                  <p className="text-xs text-[var(--verve-text-muted)]">
                    {evidenceLabel(sk.evidence_tier)}, level {sk.level}{sk.evaluator_name ? `, checked by ${sk.evaluator_name}` : ""}{sk.expires_at ? `, valid until ${new Date(sk.expires_at).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}` : ""}
                  </p>
                </article>
              ))}
            </div>
          </section>

          {nextDrive && <div className="c4 flex flex-col gap-4">
            <section className="tile tile-ink flex flex-col gap-5 flex-1">
                <>
                  <div>
                    <h2 className="font-bold text-2xl leading-tight">{nextDrive.role_title}</h2>
                    <p className="text-sm text-white/80 mt-1">{nextDrive.company_name}</p>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm"><span>Your match</span><span className="font-bold">{nextDrive.match?.verified_match_pct ?? 0}%</span></div>
                    <Meter value={nextDrive.match?.verified_match_pct ?? 0} label="Your match" />
                  </div>
                  <p className="text-sm text-white/90">
                    {nextDrive.eligibility?.eligible ? "You meet every rule for this job." : nextDrive.eligibility?.fail_reasons?.[0]?.message}
                  </p>
                  <button onClick={() => onSelectTab("drives")} className="btn btn-light self-start">{nextDrive.eligibility?.eligible ? "View and apply" : "See what is missing"}</button>
                </>
            </section>
          </div>}

          <section className="tile c7 space-y-3">
            <div>
              <h2 className="font-bold text-lg">Your study plan</h2>
              <p className="text-sm text-[var(--verve-text-muted)]">
                {plan.length ? `${planHours} hours of work, picked to raise your matches the most within ${dash?.gap_plan_hours ?? 12} hours. Do them in this order.` : drives.length ? "Nothing left that would raise your matches." : "Your plan appears when a job opens."}
              </p>
            </div>
            {plan.length > 0 && (
              <div className="overflow-x-auto">
                <table className="sheet">
                  <thead><tr><th>Skill</th><th>How</th><th className="num">Hours</th><th className="num">Average match</th><th><span className="sr-only">Action</span></th></tr></thead>
                  <tbody>
                    {plan.map((g, n) => (
                      <tr key={g.id}>
                        <td className="font-bold whitespace-nowrap">{n + 1}. {g.skill} to level {g.target_level}</td>
                        <td className="text-[var(--verve-text-muted)]">{g.course_title || "Project or lab evidence"}</td>
                        <td className="num">{g.hours}{g.hours_source === "estimate" ? " est." : ""}</td>
                        <td className="num">+{g.match_gain_pct}%</td>
                        <td className="num">
                          <button
                            onClick={() => { if (g.course_id) return onSelectTab("courses"); setManualSkill(g.skill); onSelectTab("skills"); }}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            {g.course_id ? "Open courses" : "Add evidence"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="tile c5 space-y-3">
            <h2 className="font-bold text-lg">Open jobs</h2>
            <div className="overflow-x-auto">
              <table className="sheet">
                <thead><tr><th>Job</th><th>Status</th><th className="num">Match</th></tr></thead>
                <tbody>
                  {drives.length === 0 && <tr><td colSpan={3} className="text-[var(--verve-text-muted)]">No jobs are open to you yet.</td></tr>}
                  {drives.map((d) => (
                    <tr key={d.id}>
                      <td><span className="block font-bold">{d.role_title}</span><span className="text-[var(--verve-text-muted)]">{d.company_name}, {d.slot_date}</span></td>
                      <td>{d.application ? statusLabel(d.application.status) : d.eligibility?.eligible ? "You can apply" : "Not eligible yet"}</td>
                      <td className="num">{Math.round(d.match?.verified_match_pct ?? 0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {activeTab === "skills" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          <form onSubmit={handleManualUpload} className="spatial-card p-6 space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Add evidence for a skill</h3>
            <p className="text-sm text-slate-500">Projects, labs, coursework and competitions all count.</p>
            <div className="space-y-3">
              <input value={manualSkill} onChange={(e) => setManualSkill(e.target.value)} placeholder="Skill Name (e.g., SQL, Docker)" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <select value={manualTier} onChange={(e) => setManualTier(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="LAB_SUBMISSION">Lab Submission</option>
                <option value="COMPETITION_CERTIFICATE">Competition / Hackathon Certificate</option>
                <option value="GITHUB_COMMITS">Project Walkthrough</option>
              </select>
              <textarea required minLength={3} rows={2} value={manualSummary} onChange={(e) => setManualSummary(e.target.value)} placeholder="What did you build, and what does it prove?" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input type="url" value={manualUrl} onChange={(e) => setManualUrl(e.target.value)} placeholder="Link to proof (https://github.com/...)" aria-label="Link to proof" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input type="file" accept=".pdf,.png,.jpg,.jpeg,.txt" aria-label="Evidence file" onChange={(e) => setManualFile(e.target.files?.[0] || null)} className="w-full text-sm text-slate-600" />
              <p className="text-xs text-slate-500">A link or a file (PDF, image or text, up to 2 MB) is required.</p>
            </div>
            <button type="submit" disabled={manualBusy} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50">
              {manualBusy ? "Submitting..." : "Send for review"}
            </button>
          </form>

          <form onSubmit={handleImportConnectors} className="spatial-card p-6 space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Your coding profiles</h3>
            <p className="text-sm text-slate-500">Saved to your profile so reviewers and recruiters can find your work.</p>
            <div className="space-y-3">
              <input value={ghHandle} onChange={(e) => setGhHandle(e.target.value)} placeholder="GitHub Handle" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={lcHandle} onChange={(e) => setLcHandle(e.target.value)} placeholder="LeetCode Handle" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-semibold hover:bg-[var(--verve-primary-hover)]">
              Save handles
            </button>
          </form>
        </div>
      )}

      {activeTab === "practice" && (
        <div className="space-y-5">
          {/* Gemini Socratic Coding Coach */}
          <div className="spatial-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-xl text-slate-900">Coding practice</h3>
                <p className="text-sm text-slate-500">Pick a language and topic. You get hints and questions about your code, not the answer.</p>
              </div>
              
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select value={practiceLang} onChange={(e) => setPracticeLang(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
                <option value="Python">Python</option>
                <option value="JavaScript">JavaScript</option>
                <option value="Java">Java</option>
                <option value="C++">C++</option>
                <option value="SQL">SQL</option>
              </select>
              <select value={practiceTopic} onChange={(e) => setPracticeTopic(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
                <option value="DSA & Algorithms">DSA & Algorithms</option>
                <option value="Backend APIs">Backend APIs</option>
                <option value="SQL Indexing">SQL Indexing & Joins</option>
                <option value="Arrays & Sliding Window">Arrays & Sliding Window</option>
              </select>
              <button
                disabled={generatingQuestions}
                onClick={handleGenerateQuestions}
                className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-semibold hover:bg-[var(--verve-primary-hover)] disabled:opacity-60"
              >
                {generatingQuestions ? "Writing questions..." : "Get questions"}
              </button>
            </div>

            {generatingQuestions && (
              <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
                <div className="tile max-w-sm w-full !p-8 text-center space-y-4" role="status">
                  <div className="w-10 h-10 mx-auto rounded-full border-4 border-slate-200 border-t-indigo-600 animate-spin" />
                  <h4 className="text-lg font-bold">Writing your {practiceLang} questions</h4>
                  <p className="text-sm text-slate-500">This usually takes a few seconds.</p>
                </div>
              </div>
            )}

            {practiceQuestions.length > 0 && (
              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap gap-2">
                  {practiceQuestions.map((q, idx) => (
                    <button
                      key={q.id || idx}
                      onClick={() => {
                        setActiveQIdx(idx);
                        if (q.starter_code) setCodeAttempt(q.starter_code);
                        setSocraticFeedback(null);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${activeQIdx === idx ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-200"}`}
                    >
                      Q{idx + 1}: {q.title}
                    </button>
                  ))}
                </div>

                {practiceQuestions[activeQIdx] && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                    <div className="font-bold text-sm text-slate-900">{practiceQuestions[activeQIdx].title}</div>
                    <p className="text-sm text-slate-700">{practiceQuestions[activeQIdx].prompt}</p>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-500">Your Code Attempt ({practiceLang})</label>
                    <textarea
                      rows={8}
                      value={codeAttempt}
                      onChange={(e) => setCodeAttempt(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs bg-slate-950 text-emerald-200"
                    />
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">Exact Error / Observed Output</label>
                      <textarea
                        rows={3}
                        value={errorTrace}
                        onChange={(e) => setErrorTrace(e.target.value)}
                        placeholder="Paste traceback or wrong output (e.g., IndexError: list index out of range)..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 mb-1">What Did You Expect & Why?</label>
                      <input
                        value={expectedOutput}
                        onChange={(e) => setExpectedOutput(e.target.value)}
                        placeholder="e.g., Expected sliding window to return 4..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <button onClick={handleEvaluatePractice} className="w-full px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800">
                      Check my code
                    </button>
                  </div>
                </div>

                {socraticFeedback && (
                  <div className="p-5 rounded-2xl border border-indigo-200 bg-indigo-50/70 space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-950">
                        {socraticFeedback.is_correct ? "The logic holds. Now try the edge cases." : "Not quite yet"}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200">
                        Source: {socraticFeedback.source}
                      </span>
                    </div>
                    <div>
                      <strong className="text-rose-800">What went wrong:</strong>{" "}
                      <span className="text-slate-800">{socraticFeedback.what_went_wrong}</span>
                    </div>
                    <div>
                      <strong className="text-emerald-700">What to correct:</strong>{" "}
                      <span className="text-slate-800">{socraticFeedback.what_to_correct}</span>
                    </div>
                    <div>
                      <strong className="text-indigo-700">Think about:</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-800">
                        {(socraticFeedback.guiding_questions || []).map((gq: string, i: number) => (
                          <li key={i}>{gq}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <strong className="text-slate-900">Try these tests:</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-1 text-xs text-slate-700">
                        {(socraticFeedback.edge_cases_and_tests || []).map((ec: string, i: number) => (
                          <li key={i}>{ec}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bilingual Concept-to-Interview Coach */}
          <div className="spatial-card p-6 space-y-3">
            <h3 className="font-bold text-lg text-slate-900">Say it in your language, then in English</h3>
            <div className="flex flex-wrap gap-3">
              <select value={bilingualLang} onChange={(e) => setBilingualLang(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="Hinglish">Hinglish</option>
                <option value="Hindi">Hindi</option>
                <option value="Marathi">Marathi</option>
                <option value="English">English</option>
              </select>
              <input
                value={bilingualInput}
                onChange={(e) => setBilingualInput(e.target.value)}
                placeholder="Explain your technical concept in your preferred language..."
                className="flex-1 min-w-[240px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
              <button
                onClick={async () => {
                  const res = await fetch("http://127.0.0.1:8000/api/student/mock-drive/bilingual-coach", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
                    body: JSON.stringify({ practice_language: bilingualLang, explanation: bilingualInput }),
                  }).then((r) => r.json());
                  setBilingualRes(res);
                }}
                className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-semibold"
              >
                Help me phrase it
              </button>
            </div>
            {bilingualRes && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div><strong>Technical logic:</strong> {bilingualRes.track_a_technical_logic_score}/10</div>
                <div><strong>How to say it in the interview:</strong> {bilingualRes.track_b_interview_english_coaching?.how_to_phrase_in_interview}</div>
              </div>
            )}
          </div>

          <ExamGuardWorkspace token={token} onSkillUpdated={loadDash} onExamActiveChange={onExamActiveChange} />
        </div>
      )}

      {activeTab === "examguard" && <ExamGuardWorkspace token={token} onSkillUpdated={loadDash} onExamActiveChange={onExamActiveChange} />}

      {activeTab === "courses" && <CoursesPortal token={token} role="STUDENT" />}

      {activeTab === "drives" && (
        <div className="space-y-4">
          <div className="spatial-card p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Jobs open to your campus</h3>
              <p className="text-sm text-slate-500">When you apply, the recruiter sees your proven skills and your profile.</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">{drives.length} open</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drives.map((d) => (
              <div key={d.id} className="spatial-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-base text-slate-900">{d.role_title}, {d.company_name}</div>
                      <div className="text-xs text-slate-500">
                        {d.slot_date} · {d.work_mode || "Hybrid"} {d.ctc_lpa ? `· ${d.ctc_lpa} LPA` : ""}
                      </div>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${d.eligibility?.eligible ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                      {d.eligibility?.eligible ? "Eligible" : "Not eligible"}
                    </span>
                  </div>
                  {d.description && <p className="text-xs text-slate-600 leading-relaxed">{d.description}</p>}
                  {(d.requirements || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {d.requirements.map((req: any, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-semibold">
                          {req.skill}, level {req.min_level ?? req.required_level ?? 3}
                        </span>
                      ))}
                    </div>
                  )}
                  {(d.requirements || []).length > 0 && (
                    <div className="space-y-1.5 py-1">
                      <div className="flex justify-between text-sm">
                        <span>Match <strong>{d.match?.verified_match_pct ?? 0}%</strong></span>
                        <span className="text-slate-500">{d.match?.evidence_completeness_pct ?? 0}% of skills proven</span>
                      </div>
                      <Meter value={d.match?.verified_match_pct ?? 0} label="Match" />
                    </div>
                  )}
                  {!d.eligibility?.eligible && (
                    <ul className="text-xs text-rose-700 font-medium space-y-1">
                      {(d.eligibility?.fail_reasons || []).map((r: any) => <li key={r.code}>{r.message}</li>)}
                    </ul>
                  )}
                  {!d.eligibility?.eligible && !d.application && d.appeal_status === "PENDING" && (
                    <div className="text-xs font-semibold text-amber-800">Review request pending with T&P.</div>
                  )}
                  {!d.eligibility?.eligible && !d.application && d.appeal_status === "APPROVED" && (
                    <div className="text-xs font-semibold text-emerald-700">T&P approved your review request. You can apply.</div>
                  )}
                  {!d.eligibility?.eligible && !d.application && !["PENDING", "APPROVED"].includes(d.appeal_status) && (
                    <div className="flex gap-2">
                      <input
                        value={appealReasons[d.id] || ""}
                        onChange={(e) => setAppealReasons((prev) => ({ ...prev, [d.id]: e.target.value }))}
                        placeholder="Why should T&P review this?"
                        aria-label="Reason for T&P review"
                        className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      <button
                        disabled={(appealReasons[d.id] || "").trim().length < 5}
                        onClick={() => handleAppeal(d.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        Request Review
                      </button>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    disabled={Boolean(d.application) || (!d.eligibility?.eligible && d.appeal_status !== "APPROVED")}
                    onClick={() => handleApplyDrive(d.id)}
                    className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-xs font-bold hover:bg-[var(--verve-primary-hover)] disabled:opacity-50"
                  >
                    {d.application ? `Applied: ${statusLabel(d.application.status).toLowerCase()}` : "Apply"}
                  </button>
                  {d.application && <span className="text-xs font-semibold text-emerald-700">Profile shared with recruiter</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "privacy" && (
        <div className="spatial-card p-6 max-w-2xl space-y-4">
          <h3 className="font-bold text-lg text-slate-900">Your privacy</h3>
          <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="font-semibold text-sm text-slate-900">Recruiters can see me</div>
              <div className="text-xs text-slate-500">Turn this off to hide your profile from recruiter search</div>
            </div>
            <button onClick={handleToggleConsent} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${recruiterVisible ? "bg-[var(--verve-primary)] text-white" : "bg-slate-200 text-slate-700"}`}>
              {recruiterVisible ? "Visible" : "Hidden"}
            </button>
          </div>
          <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between gap-2">
            <input value={transferCollege} onChange={(e) => setTransferCollege(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs flex-1" />
            <button
              onClick={async () => {
                await api.requestTransfer(token, transferCollege);
                setStatusMsg(`Consented record transfer initiated to ${transferCollege}.`);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
            >
              Transfer Records
            </button>
          </div>
        </div>
      )}

      {activeTab === "profile" && (
        <div className="space-y-5 max-w-4xl">
          <div className="spatial-card p-6 flex flex-wrap items-center gap-5">
            <Avatar name={student.full_name || "Student"} className="w-20 h-20 text-2xl !rounded-2xl" />
            <div>
              <h3 className="font-bold text-xl text-slate-900">{student.full_name}</h3>
              <p className="text-sm text-slate-600">{contactEmail || student.email}</p>
              <p className="text-sm text-emerald-700 font-semibold">
                {student.college_name ? `${student.college_name} · ` : ""}{student.branch} · CGPA {student.cgpa} · Adm {student.admission_year || admissionYear} (Batch {student.batch_year})
              </p>
            </div>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.updateStudentProfile(token, {
                contact_email: contactEmail,
                github_handle: profileGithub,
                linkedin_url: linkedinUrl,
                admission_year: admissionYear,
                projects: projectsList,
                marksheet_summary: marksheetSummary,
                marksheet_filename: marksheetFilename,
                marksheet_file_b64: marksheetB64,
              });
              setStatusMsg("Profile saved! Your Admission Year, portfolio & marksheet are updated.");
              await loadDash();
            }}
            className="spatial-card p-6 space-y-5"
          >
            <h4 className="font-bold text-lg text-slate-900">Profile details</h4>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">College Admission Year</label>
                <select value={admissionYear} onChange={(e) => setAdmissionYear(parseInt(e.target.value, 10))} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-semibold">
                  {[2021, 2022, 2023, 2024, 2025, 2026].map((yr) => (
                    <option key={yr} value={yr}>{yr} (Batch {yr + 4})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Email Address</label>
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">GitHub Profile / Handle</label>
                <input value={profileGithub} onChange={(e) => setProfileGithub(e.target.value)} placeholder="https://github.com/username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">LinkedIn URL</label>
                <input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
            </div>

            {/* Projects Builder */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-bold text-sm text-slate-900">Projects ({projectsList.length})</div>
              {projectsList.map((p, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-3">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{p.title} <span className="text-xs font-normal text-indigo-700">({p.tech_stack})</span></div>
                    <div className="text-xs text-slate-600">{p.description}</div>
                    {p.repo_url && <div className="text-xs text-emerald-700">{p.repo_url}</div>}
                  </div>
                  <button
                    type="button"
                    onClick={() => setProjectsList((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-xs font-bold text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-2">
                <input value={projTitle} onChange={(e) => setProjTitle(e.target.value)} placeholder="Project Title" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                <input value={projTech} onChange={(e) => setProjTech(e.target.value)} placeholder="Tech Stack (e.g., React, FastAPI)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                <input value={projUrl} onChange={(e) => setProjUrl(e.target.value)} placeholder="GitHub / Live URL" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                <input value={projDesc} onChange={(e) => setProjDesc(e.target.value)} placeholder="Short Description" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!projTitle.trim()) return;
                  setProjectsList((prev) => [...prev, { title: projTitle, tech_stack: projTech, repo_url: projUrl, description: projDesc }]);
                  setProjTitle("");
                  setProjTech("");
                  setProjUrl("");
                  setProjDesc("");
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                + Add Project
              </button>
            </div>

            {/* Student Marksheet */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="font-bold text-sm text-slate-900">Marksheet</div>
              <input
                value={marksheetSummary}
                onChange={(e) => setMarksheetSummary(e.target.value)}
                placeholder="Semester marksheet summary (e.g., Sem 1–6 SGPA: 8.7, Zero Backlogs)"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
              />
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setMarksheetFilename(file.name);
                    const reader = new FileReader();
                    reader.onload = () => {
                      const res = String(reader.result || "");
                      setMarksheetB64(res.split(",")[1] || res);
                    };
                    reader.readAsDataURL(file);
                  }}
                  className="text-xs"
                />
                {marksheetFilename && <span className="text-xs font-semibold text-emerald-700">Uploaded: {marksheetFilename}</span>}
              </div>
            </div>

            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-bold hover:bg-[var(--verve-primary-hover)]">
              Save profile
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
