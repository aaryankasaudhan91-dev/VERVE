import React, { useEffect, useState } from "react";
import { verveApi as api } from "../api/client";
import { CoursesPortal } from "./CoursesPortal";
import { ExamGuardWorkspace } from "./ExamGuardWorkspace";
import { MockDrive } from "./MockDrive";
import { Practice } from "./Practice";
import { Avatar, ConfirmButton, Figures, Message, Meter, Notice, SkillLevel, StatusPill, evidenceLabel, isProven, saveBlob, statusLabel, day } from "./ui";

export type StudentSubRoute = "dashboard" | "skills" | "practice" | "mock" | "examguard" | "courses" | "drives" | "privacy" | "profile";

interface StudentPortalProps {
  token: string;
  activeTab: StudentSubRoute;
  onSelectTab: (tab: StudentSubRoute) => void;
  onExamActiveChange?: (active: boolean) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({ token, activeTab, onSelectTab, onExamActiveChange }) => {
  const [dash, setDash] = useState<any | null>(null);
  const [msg, setMsg] = useState<Message>(null);
  const ok = (text: string) => setMsg({ ok: true, text });
  const fail = (err: any) => setMsg({ ok: false, text: err?.message || "Something went wrong. Please try again." });
  /** Run an action and always tell the student how it went. */
  const act = async (work: () => Promise<string | void>) => {
    try {
      const text = await work();
      if (text) ok(text);
    } catch (err) {
      fail(err);
    }
  };

  // Connector & manual proof state
  const [ghHandle, setGhHandle] = useState("");
  const [lcHandle, setLcHandle] = useState("");
  const [manualSkill, setManualSkill] = useState("");
  const [manualLevel, setManualLevel] = useState(3);
  const [manualTier, setManualTier] = useState("LAB_SUBMISSION");
  const [manualSummary, setManualSummary] = useState("");
  const [manualUrl, setManualUrl] = useState("");
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualBusy, setManualBusy] = useState(false);
  const [appealReasons, setAppealReasons] = useState<Record<string, string>>({});

  // Privacy & Transfer
  const [recruiterVisible, setRecruiterVisible] = useState(true);
  const [transferCollege, setTransferCollege] = useState("");
  const [colleges, setColleges] = useState<Array<{ id: string; name: string }>>([]);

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

  const loadDash = async () => {
    try {
      const res = await api.studentDashboard(token);
      setDash(res);
      setRecruiterVisible(Boolean(res.student?.recruiter_visible ?? 1));
      setContactEmail(res.student?.contact_email || res.student?.email || "");
      setProfileGithub(res.student?.github_handle || "");
      setGhHandle(res.student?.github_handle || "");
      setLcHandle(res.student?.leetcode_handle || "");
      setLinkedinUrl(res.student?.linkedin_url || "");
      setProjectsList(Array.isArray(res.student?.projects) ? res.student.projects : []);
      setMarksheetSummary(res.student?.marksheet_summary || "");
      setMarksheetFilename(res.student?.marksheet_filename || "");
    } catch (err: any) {
      fail(err);
    }
  };

  useEffect(() => {
    loadDash();
    api.listColleges().then((r) => setColleges(r.colleges || [])).catch(() => {});
  }, [token]);

  useEffect(() => setMsg(null), [activeTab]);

  const handleImportConnectors = (e: React.FormEvent) => {
    e.preventDefault();
    act(async () => {
      await api.importConnectors(token, ghHandle, lcHandle);
      await loadDash();
      return "Profiles saved. To get a skill checked, send a project link as evidence.";
    });
  };

  const handleManualUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    if (!manualUrl.trim() && !manualFile) {
      setMsg({ ok: false, text: "Attach a file or paste a link. Skills cannot be reviewed without proof." });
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
      await api.submitStudentSkill(token, manualSkill.trim(), manualLevel, manualTier, manualSummary, manualUrl.trim(), fileId);
      setManualSummary("");
      setManualUrl("");
      setManualFile(null);
      form.reset();
      setManualSkill("");
      await loadDash();
      ok(`${manualSkill} was sent to faculty for review.`);
    } catch (err: any) {
      fail(err);
    } finally {
      setManualBusy(false);
    }
  };

  const handleDownloadPdfResume = () => act(async () => saveBlob(await api.downloadFile(token, "/api/student/resume/pdf"), "verve-resume.pdf"));

  const handleExportVc = () =>
    act(async () => {
      const vc = await api.exportVerifiableCredential(token);
      saveBlob(new Blob([JSON.stringify(vc, null, 2)], { type: "application/json" }), "verve-credential.json");
      return "Credential downloaded. It follows the Open Badges 3.0 format, so other apps can read it.";
    });

  const handleApplyDrive = (driveId: string) =>
    act(async () => {
      await api.applyToDrive(token, driveId);
      await loadDash();
      return "Application sent.";
    });

  const handleAppeal = (driveId: string) =>
    act(async () => {
      await api.submitAppeal(token, driveId, (appealReasons[driveId] || "").trim());
      setAppealReasons((prev) => ({ ...prev, [driveId]: "" }));
      await loadDash();
      return "Review request sent to your placement office.";
    });

  const handleConsent = (change: { github?: boolean; leetcode?: boolean; recruiter?: boolean }) =>
    act(async () => {
      await api.updatePrivacyConsent(
        token,
        change.github ?? Boolean(dash.student.github_consent),
        change.leetcode ?? Boolean(dash.student.leetcode_consent),
        change.recruiter ?? recruiterVisible
      );
      await loadDash();
      return "Your choice is saved.";
    });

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
      <Notice msg={msg} onClose={() => setMsg(null)} />

      {activeTab === "dashboard" && !dash && !msg && <p className="tile text-sm text-[var(--verve-text-muted)]">Loading your dashboard…</p>}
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
                  {sk.reviewer_feedback && <p className="text-sm"><span className="font-semibold">Faculty said:</span> {sk.reviewer_feedback}</p>}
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
                      <td><span className="block font-bold">{d.role_title}</span><span className="text-[var(--verve-text-muted)]">{d.company_name}, {day(d.slot_date)}</span></td>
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
              <label className="block text-sm font-semibold">Skill
                <input required value={manualSkill} onChange={(e) => setManualSkill(e.target.value)} placeholder="SQL, Docker…" list="known-skills" className="mt-1 font-normal w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </label>
              <datalist id="known-skills">{[...new Set(drives.flatMap((d) => (d.requirements || []).map((r: any) => r.skill)))].map((k) => <option key={k} value={k} />)}</datalist>
              <label className="block text-sm font-semibold">Level you think you are at. Faculty decide the final one.
                <select value={manualLevel} onChange={(e) => setManualLevel(Number(e.target.value))} className="mt-1 font-normal w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  <option value={1}>1, just started</option><option value={2}>2, can follow a tutorial</option><option value={3}>3, can build something alone</option><option value={4}>4, used it in a full project</option><option value={5}>5, can teach it</option>
                </select>
              </label>
              <select aria-label="Kind of evidence" value={manualTier} onChange={(e) => setManualTier(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="LAB_SUBMISSION">Lab Submission</option>
                <option value="COMPETITION_CERTIFICATE">Competition / Hackathon Certificate</option>
                <option value="GITHUB_COMMITS">Project Walkthrough</option>
              </select>
              <textarea required minLength={3} rows={2} aria-label="What the evidence shows" value={manualSummary} onChange={(e) => setManualSummary(e.target.value)} placeholder="What did you build, and what does it prove?" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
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
              <input value={ghHandle} onChange={(e) => setGhHandle(e.target.value)} aria-label="GitHub username" placeholder="GitHub username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              <input value={lcHandle} onChange={(e) => setLcHandle(e.target.value)} aria-label="LeetCode username" placeholder="LeetCode username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-semibold hover:bg-[var(--verve-primary-hover)]">
              Save profiles
            </button>
          </form>
        </div>
      )}

      {activeTab === "practice" && <Practice token={token} />}

      {activeTab === "mock" && <MockDrive token={token} />}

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
          {dash && drives.length === 0 && <p className="tile text-sm text-[var(--verve-text-muted)]">No jobs are open to your branch and year right now.</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {drives.map((d) => (
              <div key={d.id} className="spatial-card p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-base text-slate-900">{d.role_title}, {d.company_name}</div>
                      <div className="text-xs text-slate-500">
                        {day(d.slot_date)}, {(d.work_mode || "Hybrid").toLowerCase()}{d.ctc_lpa ? `, ${d.ctc_lpa} LPA` : ""}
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
                        <span className="text-slate-500">{Math.round(d.match?.evidence_completeness_pct ?? 0)}% of skills proven</span>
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
                {d.application?.interview && (
                  <p className="well text-sm"><span className="font-bold">{d.application.interview.round_name}:</span> {new Date(d.application.interview.scheduled_at).toLocaleString("en-IN", { dateStyle: "full", timeStyle: "short" })}</p>
                )}
                {d.application?.offer && (
                  <p className="well text-sm"><span className="font-bold">You have an offer:</span> {d.application.offer.role_title}, {d.application.offer.ctc_lpa} LPA</p>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    disabled={Boolean(d.application) || (!d.eligibility?.eligible && d.appeal_status !== "APPROVED")}
                    onClick={() => handleApplyDrive(d.id)}
                    className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-xs font-bold hover:bg-[var(--verve-primary-hover)] disabled:opacity-50"
                  >
                    {!d.application ? "Apply" : d.application.status === "APPLIED" ? "Applied" : `Your status: ${statusLabel(d.application.status).toLowerCase()}`}
                  </button>
                  {d.application && <span className="text-xs font-semibold text-emerald-700">Profile shared with recruiter</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "privacy" && !dash && <p className="tile text-sm text-[var(--verve-text-muted)]">Loading your choices…</p>}
      {activeTab === "privacy" && dash && (
        <div className="grid lg:grid-cols-2 gap-4 items-start">
          <section className="tile space-y-2">
            <h2 className="font-bold text-xl">What you share</h2>
            {([
              ["Recruiters can see me", "Turn this off to hide your profile from recruiter search.", recruiterVisible, (v: boolean) => handleConsent({ recruiter: v })],
              ["Keep my GitHub username", "Turning this off also removes the saved username.", Boolean(student.github_consent), (v: boolean) => handleConsent({ github: v })],
              ["Keep my LeetCode username", "Turning this off also removes the saved username.", Boolean(student.leetcode_consent), (v: boolean) => handleConsent({ leetcode: v })],
            ] as Array<[string, string, boolean, (v: boolean) => void]>).map(([label, help, on, set]) => (
              <label key={label} className="flex items-center justify-between gap-4 py-3 border-t border-[var(--verve-border)] cursor-pointer">
                <span><span className="block font-semibold text-sm">{label}</span><span className="block text-sm text-[var(--verve-text-muted)]">{help}</span></span>
                <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="w-5 h-5 shrink-0" />
              </label>
            ))}
          </section>
          <section className="tile space-y-5">
            <h2 className="font-bold text-xl">Your data</h2>
            <div className="space-y-2">
              <p className="text-sm">Download everything VERVE holds about you.</p>
              <button
                onClick={() => act(async () => saveBlob(new Blob([JSON.stringify(await api.exportPrivacyData(token), null, 2)], { type: "application/json" }), "my-verve-data.json"))}
                className="btn btn-quiet"
              >
                Download my data
              </button>
            </div>
            <form
              className="space-y-2 pt-4 border-t border-[var(--verve-border)]"
              onSubmit={(e) => {
                e.preventDefault();
                act(async () => {
                  const res = await api.requestTransfer(token, transferCollege);
                  return `Your consent to move to ${res.target_college_name} is recorded. The two colleges complete the move.`;
                });
              }}
            >
              <label className="block text-sm">Moving to another college? Record your consent to send your records there.
                <select required value={transferCollege} onChange={(e) => setTransferCollege(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                  <option value="">Choose a college</option>
                  {colleges.filter((c) => c.id !== student.college_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <button type="submit" disabled={!transferCollege} className="btn btn-quiet disabled:opacity-50">Record my consent</button>
            </form>
            <div className="space-y-2 pt-4 border-t border-[var(--verve-border)]">
              <p className="text-sm">Erase your account. Your skills, files and profile are deleted and you are signed out. This cannot be undone. The audit record keeps an entry without your name.</p>
              <ConfirmButton
                ask="Erase everything? Click again"
                onConfirm={() => act(async () => {
                  await api.requestErasure(token);
                  localStorage.removeItem("verve_token");
                  localStorage.removeItem("verve_user");
                  window.location.reload();
                })}
                className="btn btn-quiet !text-[var(--status-disputed-text)]"
              >
                Erase my account
              </ConfirmButton>
            </div>
          </section>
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
                {student.college_name ? `${student.college_name} · ` : ""}{student.branch} · CGPA {student.cgpa} · {student.admission_year} to {student.batch_year}
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              act(async () => {
              await api.updateStudentProfile(token, {
                contact_email: contactEmail,
                github_handle: profileGithub,
                linkedin_url: linkedinUrl,
                projects: projectsList,
                marksheet_summary: marksheetSummary,
                marksheet_filename: marksheetFilename,
                marksheet_file_b64: marksheetB64,
              });
              await loadDash();
              return "Profile saved.";
              });
            }}
            className="spatial-card p-6 space-y-5"
          >
            <div>
              <h4 className="font-bold text-lg text-slate-900">Profile details</h4>
              <p className="text-sm text-slate-500">Your branch, CGPA and years come from your college. Ask the placement office if they are wrong.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Email Address</label>
                <input type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">GitHub username</label>
                <input value={profileGithub} onChange={(e) => setProfileGithub(e.target.value)} placeholder="username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">LinkedIn URL</label>
                <input type="url" value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/username" className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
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
                  if (!projTitle.trim()) return setMsg({ ok: false, text: "Give the project a title first." });
                  setProjectsList((prev) => [...prev, { title: projTitle, tech_stack: projTech, repo_url: projUrl, description: projDesc }]);
                  setProjTitle("");
                  setProjTech("");
                  setProjUrl("");
                  setProjDesc("");
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                Add project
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
                    if (file.size > 2 * 1024 * 1024) {
                      e.target.value = "";
                      setMsg({ ok: false, text: "The marksheet must be 2 MB or smaller." });
                      return;
                    }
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
                {marksheetFilename && <span className="text-xs font-semibold text-emerald-700">{marksheetB64 ? "Ready to save" : "Saved"}: {marksheetFilename}</span>}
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
