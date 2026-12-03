import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";
import { CoursesPortal } from "./CoursesPortal";
import { ExamGuardWorkspace } from "./ExamGuardWorkspace";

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

  const loadDash = async () => {
    try {
      const res = await api.studentDashboard(token);
      setDash(res);
      setRecruiterVisible(Boolean(res.student?.recruiter_visible ?? 1));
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
    const res = await api.importConnectors(token, ghHandle, lcHandle);
    setStatusMsg(`Imported ${res.imported_count ?? 1} verified profile signals.`);
    await loadDash();
  };

  const handleManualUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.submitStudentSkill(token, manualSkill, 3.5, manualTier, manualSummary || "Verified coursework project");
    setManualSummary("");
    setStatusMsg(`Submitted ${manualSkill} evidence for review.`);
    await loadDash();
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
    await api.applyToDrive(token, driveId);
    setStatusMsg("1-Click Application submitted!");
    await loadDash();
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
  const verifiedCount = skills.filter((s) => s.status === "VERIFIED" || s.status === "ASSESSED").length;
  const avatarUrl = `https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(student.full_name || "Aarav")}&backgroundColor=b6e3f4,c0aede,d1d4f9`;

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="space-y-5">
          {/* Student Hero Profile + 4 Bento KPIs */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 spatial-card p-5 flex items-center gap-4">
              <img src={avatarUrl} alt={student.full_name} className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0" />
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900 truncate">{student.full_name || "Student"}</h2>
                <p className="text-sm text-slate-500">{student.branch} · Batch {student.batch_year} · {student.roll_number}</p>
                <div className="flex flex-wrap gap-2 mt-2">
                  <button onClick={handleDownloadPdfResume} className="px-3 py-1 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-emerald-800">
                    1-Click PDF Resume
                  </button>
                  <button onClick={handleExportVc} className="px-3 py-1 rounded-lg border border-indigo-300 text-[#4338CA] text-xs font-semibold hover:bg-indigo-50">
                    Export W3C VC
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-3 gap-4">
              <div className="spatial-card p-5">
                <div className="text-xs font-semibold uppercase text-slate-500">CGPA</div>
                <div className="text-3xl font-bold text-slate-900 mt-1">{student.cgpa ?? 0}</div>
              </div>
              <div className="spatial-card p-5">
                <div className="text-xs font-semibold uppercase text-slate-500">Proven Skills</div>
                <div className="text-3xl font-bold text-[#0F766E] mt-1">{verifiedCount}/{skills.length}</div>
              </div>
              <div className="spatial-card p-5">
                <div className="text-xs font-semibold uppercase text-slate-500">Active Drives</div>
                <div className="text-3xl font-bold text-[#4338CA] mt-1">{drives.length}</div>
              </div>
            </div>
          </div>

          {vcOutput && (
            <div className="spatial-card p-4 bg-indigo-50/70 border border-indigo-200 text-xs text-indigo-950 overflow-x-auto">
              <div className="font-bold mb-1">Open Badges 3.0 / W3C Verifiable Credential</div>
              <pre>{JSON.stringify(vcOutput, null, 2)}</pre>
            </div>
          )}

          {/* Skill Graph Bento Grid */}
          <div className="spatial-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-lg text-slate-900">Verified Skill Graph & Evidence Trails</h3>
              <button onClick={() => onSelectTab("practice")} className="text-xs font-bold text-[#0F766E] hover:underline">
                Practice with Gemini Coach →
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {skills.map((sk) => (
                <div key={sk.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">{sk.skill}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0F766E] text-xs font-bold">{sk.status}</span>
                  </div>
                  <p className="text-xs text-slate-600">{sk.evidence_summary}</p>
                  <div className="text-[11px] text-slate-400">
                    Tier: {sk.evidence_tier} · Expires: {sk.expires_at ? sk.expires_at.slice(0, 10) : "2027-06-01"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeTab === "skills" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleImportConnectors} className="spatial-card p-6 space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Safe Code Import (Read-Only Connectors)</h3>
            <p className="text-sm text-slate-500">Import commits and solved problems via revocable read-only permissions.</p>
            <div className="space-y-3">
              <input value={ghHandle} onChange={(e) => setGhHandle(e.target.value)} placeholder="GitHub Handle" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={lcHandle} onChange={(e) => setLcHandle(e.target.value)} placeholder="LeetCode Handle" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-emerald-800">
              Sync GitHub & LeetCode
            </button>
          </form>

          <form onSubmit={handleManualUpload} className="spatial-card p-6 space-y-4">
            <h3 className="font-bold text-lg text-slate-900">Manual Lab / Certificate Upload</h3>
            <p className="text-sm text-slate-500">Non-coding coursework, labs, and competitions are equally supported.</p>
            <div className="space-y-3">
              <input value={manualSkill} onChange={(e) => setManualSkill(e.target.value)} placeholder="Skill Name (e.g., SQL, Docker)" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <select value={manualTier} onChange={(e) => setManualTier(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="LAB_SUBMISSION">Lab Submission</option>
                <option value="COMPETITION_CERTIFICATE">Competition / Hackathon Certificate</option>
                <option value="GITHUB_COMMITS">Project Walkthrough</option>
              </select>
              <textarea rows={2} value={manualSummary} onChange={(e) => setManualSummary(e.target.value)} placeholder="Evidence summary or link..." className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#4338CA] text-white text-sm font-semibold hover:bg-indigo-800">
              Submit Evidence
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
                <h3 className="font-bold text-xl text-slate-900">Gemini AI Socratic Coding Practice</h3>
                <p className="text-sm text-slate-500">Choose your language & topic. Paste your error or attempt to get logic checks, guiding questions, and edge cases before answers.</p>
              </div>
              <span className="px-3 py-1 rounded-full bg-indigo-50 text-[#4338CA] text-xs font-bold border border-indigo-200">Gemini Socratic Coach</span>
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
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-emerald-800 disabled:opacity-60"
              >
                {generatingQuestions ? "Generating..." : "Generate Practice Questions"}
              </button>
            </div>

            {generatingQuestions && (
              <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-md w-full p-8 text-center space-y-5 shadow-2xl border border-emerald-200">
                  <div className="relative w-16 h-16 mx-auto">
                    <div className="absolute inset-0 rounded-full border-4 border-emerald-100" />
                    <div className="absolute inset-0 rounded-full border-4 border-t-[#0F766E] border-r-[#4338CA] animate-spin" />
                    <div className="absolute inset-3 rounded-full bg-gradient-to-br from-[#0F766E] to-[#4338CA] flex items-center justify-center text-white font-bold text-xs">
                      AI
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#4338CA]">Gemini Socratic Coach</div>
                    <h4 className="text-lg font-bold text-slate-900">Generating {practiceLang} Questions...</h4>
                    <p className="text-xs text-slate-500">
                      Crafting {practiceTopic} problems, starter templates, and edge cases via Gemini AI.
                    </p>
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full w-2/3 rounded-full bg-gradient-to-r from-[#0F766E] to-[#4338CA] animate-pulse" />
                  </div>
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
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${activeQIdx === idx ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-white text-slate-700 border-slate-200"}`}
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
                    <label className="block text-xs font-bold uppercase text-slate-500">Your Code Attempt ({practiceLang})</label>
                    <textarea
                      rows={8}
                      value={codeAttempt}
                      onChange={(e) => setCodeAttempt(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-300 font-mono text-xs bg-slate-950 text-emerald-200"
                    />
                  </div>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 mb-1">Exact Error / Observed Output</label>
                      <textarea
                        rows={3}
                        value={errorTrace}
                        onChange={(e) => setErrorTrace(e.target.value)}
                        placeholder="Paste traceback or wrong output (e.g., IndexError: list index out of range)..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase text-slate-500 mb-1">What Did You Expect & Why?</label>
                      <input
                        value={expectedOutput}
                        onChange={(e) => setExpectedOutput(e.target.value)}
                        placeholder="e.g., Expected sliding window to return 4..."
                        className="w-full p-2.5 rounded-xl border border-slate-300 text-xs"
                      />
                    </div>
                    <button onClick={handleEvaluatePractice} className="w-full px-4 py-2.5 rounded-xl bg-[#4338CA] text-white text-sm font-semibold hover:bg-indigo-800">
                      Check Logic & Ask Guiding Questions (Gemini AI)
                    </button>
                  </div>
                </div>

                {socraticFeedback && (
                  <div className="p-5 rounded-2xl border border-indigo-200 bg-indigo-50/70 space-y-3 text-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-950">
                        {socraticFeedback.is_correct ? "Logic Check Passed — Verify Edge Cases" : "Bug Found — Let's Fix Your Mental Model"}
                      </span>
                      <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white text-indigo-700 border border-indigo-200">
                        Engine: {socraticFeedback.source}
                      </span>
                    </div>
                    <div>
                      <strong className="text-rose-800">What Went Wrong:</strong>{" "}
                      <span className="text-slate-800">{socraticFeedback.what_went_wrong}</span>
                    </div>
                    <div>
                      <strong className="text-[#0F766E]">What to Correct:</strong>{" "}
                      <span className="text-slate-800">{socraticFeedback.what_to_correct}</span>
                    </div>
                    <div>
                      <strong className="text-[#4338CA]">Guiding Questions (Think First!):</strong>
                      <ul className="list-disc pl-5 mt-1 space-y-1 text-slate-800">
                        {(socraticFeedback.guiding_questions || []).map((gq: string, i: number) => (
                          <li key={i}>{gq}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <strong className="text-slate-900">Edge Cases & Tests to Run Yourself:</strong>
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
            <h3 className="font-bold text-lg text-slate-900">Bilingual Concept-to-Interview Coach (Round 3 Practice)</h3>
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
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
              >
                Coach Me
              </button>
            </div>
            {bilingualRes && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs space-y-1">
                <div><strong>Track A Technical Logic Score:</strong> {bilingualRes.track_a_technical_logic_score}/10</div>
                <div><strong>Interview English Phrasing:</strong> {bilingualRes.track_b_interview_english_coaching?.how_to_phrase_in_interview}</div>
              </div>
            )}
          </div>

          <ExamGuardWorkspace token={token} onSkillUpdated={loadDash} onExamActiveChange={onExamActiveChange} />
        </div>
      )}

      {activeTab === "examguard" && <ExamGuardWorkspace token={token} onSkillUpdated={loadDash} onExamActiveChange={onExamActiveChange} />}

      {activeTab === "courses" && <CoursesPortal token={token} role="STUDENT" />}

      {activeTab === "drives" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {drives.map((d) => (
            <div key={d.id} className="spatial-card p-5 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-bold text-slate-900">{d.role_title} — {d.company_name}</div>
                  <div className="text-xs text-slate-500">Slot: {d.slot_date}</div>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${d.eligibility?.eligible ? "bg-emerald-50 text-[#0F766E]" : "bg-rose-50 text-rose-700"}`}>
                  {d.eligibility?.eligible ? "Eligible" : "Ineligible"}
                </span>
              </div>
              {!d.eligibility?.eligible && (d.eligibility?.failed_rules || []).length > 0 && (
                <div className="text-xs text-rose-700">Failed Rules: {d.eligibility.failed_rules.join(", ")}</div>
              )}
              <div className="flex gap-2">
                <button
                  disabled={Boolean(d.application)}
                  onClick={() => handleApplyDrive(d.id)}
                  className="px-3 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {d.application ? `Applied (${d.application.status})` : "1-Click Apply"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {activeTab === "privacy" && (
        <div className="spatial-card p-6 max-w-2xl space-y-4">
          <h3 className="font-bold text-lg text-slate-900">My Privacy & DPDP Consent Dashboard</h3>
          <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
            <div>
              <div className="font-semibold text-sm text-slate-900">Recruiter Discovery Visibility</div>
              <div className="text-xs text-slate-500">Control whether authorized recruiters can view your verified skills</div>
            </div>
            <button onClick={handleToggleConsent} className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${recruiterVisible ? "bg-[#0F766E] text-white" : "bg-slate-200 text-slate-700"}`}>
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
              className="px-3 py-1.5 rounded-lg bg-[#4338CA] text-white text-xs font-semibold"
            >
              Transfer Records
            </button>
          </div>
        </div>
      )}

      {activeTab === "profile" && (
        <div className="spatial-card p-6 max-w-2xl flex items-center gap-5">
          <img src={avatarUrl} alt={student.full_name} className="w-24 h-24 rounded-2xl object-cover border border-slate-200" />
          <div className="space-y-1">
            <h3 className="font-bold text-xl text-slate-900">{student.full_name}</h3>
            <p className="text-sm text-slate-600">{student.email}</p>
            <p className="text-sm text-[#0F766E] font-semibold">{student.branch} · CGPA {student.cgpa} · Batch {student.batch_year}</p>
          </div>
        </div>
      )}
    </div>
  );
};
