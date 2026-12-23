import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";
import { Message, Notice, Avatar, Meter, SkillLevel, StatusPill, evidenceLabel, isProven, statusLabel, day } from "./ui";

type RecruiterSubRoute = "dashboard" | "roles" | "candidates" | "pipeline" | "profile" | "settings";

interface RecruiterPortalProps {
  token: string;
  activeTab: RecruiterSubRoute;
  onSelectTab: (tab: RecruiterSubRoute) => void;
}

const RETRO_TAGS = [
  "Needs stronger coding basics",
  "Needs more SQL practice",
  "Needs system design practice",
  "Could not explain the project",
  "Interview answers were unclear",
  "Another candidate fits better",
];

const PIPELINE_COLUMNS = [
  { key: "APPLIED", label: "Applied" },
  { key: "SHORTLISTED", label: "Shortlisted" },
  { key: "INTERVIEWING", label: "Interviewing" },
  { key: "OFFERED", label: "Offered" },
  { key: "DECLINED", label: "Declined" },
];

export const RecruiterPortal: React.FC<RecruiterPortalProps> = ({ token, activeTab, onSelectTab }) => {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [drivesData, setDrivesData] = useState<{ drives: any[]; interviews: any[]; offers: any[]; applications: any[] }>({
    drives: [],
    interviews: [],
    offers: [],
    applications: [],
  });
  const [selectedDriveId, setSelectedDriveId] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [skillFilter, setSkillFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [yearFilter, setYearFilter] = useState<number>(0);
  const [minCgpa, setMinCgpa] = useState<number>(0);
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [drawerCandidate, setDrawerCandidate] = useState<any | null>(null);
  const [retroCandidate, setRetroCandidate] = useState<any | null>(null);
  const [selectedRetroTags, setSelectedRetroTags] = useState<string[]>([]);
  const [msg, setMsg] = useState<Message>(null);
  const [loaded, setLoaded] = useState(false);
  const [interviewFor, setInterviewFor] = useState<any | null>(null);
  const [interviewAt, setInterviewAt] = useState("");
  const [interviewRound, setInterviewRound] = useState("Technical Round 1");
  const [offerFor, setOfferFor] = useState<any | null>(null);
  const [offerPay, setOfferPay] = useState(0);
  const [busy, setBusy] = useState(false);
  /** Run an action and always say how it went. */
  const act = async (work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    try {
      const text = await work();
      await loadAll();
      setMsg({ ok: true, text });
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const [companyName, setCompanyName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [slotDate, setSlotDate] = useState("");
  const [roleMinCgpa, setRoleMinCgpa] = useState(7.0);
  const [reqSkills, setReqSkills] = useState<Array<{ skill: string; level: number }>>([{ skill: "", level: 3 }]);
  const [roleDescription, setRoleDescription] = useState("");
  const [roleCtc, setRoleCtc] = useState(0);
  const [workMode, setWorkMode] = useState("Hybrid");

  // Recruiter Profile fields
  const [recEmail, setRecEmail] = useState("");
  const [recCompany, setRecCompany] = useState("");
  const [recDesignation, setRecDesignation] = useState("");
  const [recLinkedin, setRecLinkedin] = useState("");
  const [recFullName, setRecFullName] = useState("");

  const loadAll = async () => {
    try {
      const [cRes, dRes, pRes] = await Promise.all([
        api.recruiterCandidates(token, 0, false),
        api.listRecruiterDrives(token),
        api.getRecruiterProfile(token),
      ]);
      setCandidates(cRes.candidates || []);
      setDrivesData({
        drives: dRes.drives || [],
        interviews: dRes.interviews || [],
        offers: dRes.offers || [],
        applications: dRes.applications || [],
      });
      if (pRes?.profile) {
        setRecEmail(pRes.profile.email || "");
        setRecCompany(pRes.profile.company_name || "");
        setCompanyName(pRes.profile.company_name || "");
        setRecDesignation(pRes.profile.designation || "");
        setRecLinkedin(pRes.profile.linkedin_url || "");
        setRecFullName(pRes.profile.full_name || "");
      }
      if (!selectedDriveId && dRes.drives?.length) {
        setSelectedDriveId(dRes.drives[0].id);
      }
      setLoaded(true);
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    }
  };

  useEffect(() => {
    loadAll();
  }, [token]);

  useEffect(() => setMsg(null), [activeTab]);

  const candidateMap = useMemo(() => {
    const map: Record<string, any> = {};
    candidates.forEach((c) => {
      map[c.student_id] = c;
    });
    return map;
  }, [candidates]);

  const allSkills = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => (c.verified_skills || []).forEach((s: any) => set.add(s.skill)));
    return ["ALL", ...Array.from(set)];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (c.cgpa < minCgpa) return false;
      if (branchFilter !== "ALL" && c.branch !== branchFilter) return false;
      if (yearFilter > 0 && Number(c.admission_year || 2022) !== yearFilter) return false;
      if (skillFilter !== "ALL" && !(c.verified_skills || []).some((s: any) => s.skill === skillFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = (c.full_name || "").toLowerCase().includes(q);
        const skillMatch = (c.verified_skills || []).some((s: any) => s.skill.toLowerCase().includes(q));
        if (!nameMatch && !skillMatch) return false;
      }
      return true;
    });
  }, [candidates, minCgpa, branchFilter, yearFilter, skillFilter, searchQuery]);

  const activeDrive = drivesData.drives.find((d) => d.id === selectedDriveId) || drivesData.drives[0];
  const driveApps = drivesData.applications.filter((a) => a.drive_id === (activeDrive?.id || ""));
  const shortlistedCount = driveApps.filter((a) => a.status === "SHORTLISTED").length;
  const offeredCount = driveApps.filter((a) => a.status === "OFFERED").length;

  const publishedOnly = activeDrive?.status === "PUBLISHED";

  const handleStageChange = (studentId: string, stage: string) =>
    act(async () => {
      await api.updateDriveStage(token, activeDrive.id, studentId, stage);
      return `Moved to ${statusLabel(stage).toLowerCase()} for ${activeDrive.role_title}.`;
    });

  const handleScheduleInterview = (e: React.FormEvent) => {
    e.preventDefault();
    act(async () => {
      await api.scheduleRecruiterInterview(token, { drive_id: activeDrive.id, student_id: interviewFor.student_id, round_name: interviewRound.trim(), scheduled_at: interviewAt });
      await api.updateDriveStage(token, activeDrive.id, interviewFor.student_id, "INTERVIEWING");
      setInterviewFor(null);
      return "Interview set. The student can see the date and time.";
    });
  };

  const handleIssueOffer = (e: React.FormEvent) => {
    e.preventDefault();
    act(async () => {
      await api.issueRecruiterOffer(token, { drive_id: activeDrive.id, student_id: offerFor.student_id, role_title: activeDrive.role_title, ctc_lpa: offerPay });
      await api.updateDriveStage(token, activeDrive.id, offerFor.student_id, "OFFERED");
      setOfferFor(null);
      return `Offer of ${offerPay} LPA sent. The student can see it now.`;
    });
  };

  const handleSubmitRetro = () =>
    act(async () => {
      await api.submitDriveRetro(token, activeDrive.id, selectedRetroTags, "DECLINED");
      await api.updateDriveStage(token, activeDrive.id, retroCandidate.student_id, "DECLINED");
      setRetroCandidate(null);
      setSelectedRetroTags([]);
      return "Declined, and your reasons are saved.";
    });

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    const wanted = reqSkills.filter((r) => r.skill.trim());
    act(async () => {
      const res = await api.createRecruiterRole(token, {
        company_name: companyName,
        role_title: roleTitle,
        slot_date: slotDate,
        min_cgpa: roleMinCgpa,
        required_skills: wanted.map((r) => ({ skill: r.skill.trim(), min_level: r.level, weight: Number((1 / wanted.length).toFixed(4)) })),
        description: roleDescription,
        ctc_lpa: roleCtc,
        work_mode: workMode,
      });
      setRoleTitle("");
      setRoleDescription("");
      setReqSkills([{ skill: "", level: 3 }]);
      return res.status === "PENDING_TP_APPROVAL" ? `${roleTitle} was sent to the placement officer. Students see it after approval.` : `${roleTitle} is published.`;
    });
  };

  /** The next sensible steps for a candidate, given where they are now. */
  const stageActions = (c: any, status?: string) => {
    const main = "btn btn-primary !py-1.5 !px-2.5 disabled:opacity-50";
    const link = "px-1 py-1.5 text-sm font-semibold text-indigo-600 hover:underline disabled:opacity-50";
    const off = busy || !publishedOnly;
    return (
      <>
        {(!status || status === "ELIGIBLE" || status === "APPLIED" || status === "DECLINED") && <button disabled={off} onClick={() => handleStageChange(c.student_id, "SHORTLISTED")} className={main}>{status === "DECLINED" ? "Shortlist again" : "Shortlist"}</button>}
        {status === "SHORTLISTED" && <button disabled={off} onClick={() => openInterview(c)} className={main}>Set interview</button>}
        {status === "INTERVIEWING" && <button disabled={off} onClick={() => openOffer(c)} className={main}>Make offer</button>}
        {status === "INTERVIEWING" && <button disabled={off} onClick={() => openInterview(c)} className={link}>Interview time</button>}
        {status === "OFFERED" && <StatusPill status="OFFERED" />}
        <button onClick={() => setDrawerCandidate(c)} className={link}>Evidence</button>
        {status && status !== "DECLINED" && status !== "OFFERED" && <button disabled={off} onClick={() => setRetroCandidate(c)} className="px-1 py-1.5 text-sm font-semibold text-rose-700 hover:underline disabled:opacity-50">Decline</button>}
      </>
    );
  };

  const openInterview = (c: any) => {
    setInterviewRound("Technical Round 1");
    setInterviewAt(activeDrive?.slot_date >= today ? `${activeDrive.slot_date}T10:00` : "");
    setInterviewFor(c);
  };
  const openOffer = (c: any) => {
    setOfferPay(activeDrive?.ctc_lpa || 0);
    setOfferFor(c);
  };

  const today = new Date().toLocaleDateString("en-CA");
  const matchFor = (c: any): number => Math.round(c.drive_matches?.[activeDrive?.id] ?? 0);
  const driveRules = JSON.parse(activeDrive?.rules_json || "{}");
  // Numbered by position in the list, so a hidden name cannot be looked up by roll number
  const nameOf = (c: any) => (blindMode ? `Candidate ${candidates.findIndex((x) => x.student_id === c.student_id) + 1}` : c.full_name);

  return (
    <div className="space-y-5">
      <Notice msg={msg} onClose={() => setMsg(null)} />
      {!loaded && !msg && <p className="tile text-sm text-[var(--verve-text-muted)]">Loading…</p>}

      {activeTab === "dashboard" && (
        <div className="bento">
          <section className="tile tile-ink c5 flex flex-col justify-between gap-8">
            <div>
              <h1 className="font-bold text-2xl leading-tight">{activeDrive?.role_title || "Post your first job"}</h1>
              <p className="text-sm text-white/80 mt-1">{activeDrive ? `${activeDrive.company_name}, ${day(activeDrive.slot_date)}` : "Your college contact approves it before students can apply."}</p>
            </div>
            <button onClick={() => onSelectTab(activeDrive ? "pipeline" : "roles")} className="btn btn-light self-start">{activeDrive ? "Open pipeline" : "Post a job"}</button>
          </section>
          <section className="tile c3 half-sm flex flex-col justify-between gap-6">
            <h2 className="font-semibold text-[var(--verve-text-muted)]">Students you can view</h2>
            <div className="figure">{candidates.length}</div>
          </section>
          <section className="tile c2 half-sm flex flex-col justify-between gap-6">
            <h2 className="font-semibold text-[var(--verve-text-muted)]">Shortlisted</h2>
            <div className="figure">{drivesData.applications.filter((a) => a.status === "SHORTLISTED").length}</div>
          </section>
          <section className="tile c2 half-sm flex flex-col justify-between gap-6">
            <h2 className="font-semibold text-[var(--verve-text-muted)]">Offers</h2>
            <div className="figure">{drivesData.applications.filter((a) => a.status === "OFFERED").length}</div>
          </section>

          <section className="tile c7 space-y-3">
            <h2 className="font-bold text-xl">Your campus drives</h2>
            {drivesData.drives.map((d) => (
              <div key={d.id} className="well flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2.5"><span className="font-bold">{d.role_title}</span><StatusPill status={d.status} /></div>
                  <div className="text-sm text-[var(--verve-text-muted)] mt-0.5">{d.company_name}, {day(d.slot_date)}</div>
                </div>
                <button onClick={() => { setSelectedDriveId(d.id); onSelectTab("pipeline"); }} className="btn btn-quiet !py-2">Pipeline</button>
              </div>
            ))}
          </section>
          <section className="tile c5 space-y-3">
            <h2 className="font-bold text-xl">Upcoming interviews</h2>
            {drivesData.interviews.length === 0 ? (
              <p className="text-sm text-[var(--verve-text-muted)]">None yet. Shortlist someone in the pipeline, then set up an interview.</p>
            ) : (
              drivesData.interviews.map((iv) => (
                <div key={iv.id} className="well text-sm">
                  <div className="font-bold">{candidateMap[iv.student_id] ? nameOf(candidateMap[iv.student_id]) : "A student who hid their profile"}</div>
                  <div className="text-[var(--verve-text-muted)] mt-0.5">{iv.round_name}, {new Date(iv.scheduled_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</div>
                </div>
              ))
            )}
          </section>
        </div>
      )}

      {activeTab === "roles" && (
        <form onSubmit={handleCreateRole} className="spatial-card p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-bold text-xl text-slate-900">Post a job</h3>
              <p className="text-sm text-slate-500">The placement officer approves it before students can apply.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Company</label>
              <input required value={companyName} readOnly={Boolean(recCompany)} title={recCompany ? "Your company, as approved by the college" : undefined} onChange={(e) => setCompanyName(e.target.value)} className="read-only:opacity-70 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Job title</label>
              <input required placeholder="Backend Developer" value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Where</label>
              <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="Hybrid">Hybrid</option>
                <option value="On-Site">On-Site</option>
                <option value="Remote">Remote</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Drive date</label>
              <input required type="date" min={today} value={slotDate} onChange={(e) => setSlotDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Minimum CGPA</label>
              <input required type="number" step="0.1" min="0" max="10" value={roleMinCgpa} onChange={(e) => setRoleMinCgpa(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Yearly pay (LPA)</label>
              <input required type="number" step="0.1" min="0.1" value={roleCtc || ""} onChange={(e) => setRoleCtc(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div className="md:col-span-3">
              <div className="text-sm font-semibold text-slate-700 mb-1">Skills they must prove</div>
              <div className="space-y-2">
                {reqSkills.map((r, i) => (
                  <div key={i} className="flex flex-wrap gap-2">
                    <input required={i === 0} aria-label={`Skill ${i + 1}`} list="skills-seen" placeholder="Python" value={r.skill} onChange={(e) => setReqSkills(reqSkills.map((x, n) => (n === i ? { ...x, skill: e.target.value } : x)))} className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-slate-300 text-sm" />
                    <select aria-label={`Level for skill ${i + 1}`} value={r.level} onChange={(e) => setReqSkills(reqSkills.map((x, n) => (n === i ? { ...x, level: Number(e.target.value) } : x)))} className="px-3 py-2 rounded-lg border border-slate-300 text-sm">
                      {[1, 2, 3, 4, 5].map((l) => <option key={l} value={l}>Level {l} or above</option>)}
                    </select>
                    {reqSkills.length > 1 && <button type="button" onClick={() => setReqSkills(reqSkills.filter((_, n) => n !== i))} className="btn btn-quiet !py-2">Remove</button>}
                  </div>
                ))}
                <datalist id="skills-seen">{allSkills.filter((k) => k !== "ALL").map((k) => <option key={k} value={k} />)}</datalist>
                {reqSkills.length < 6 && <button type="button" onClick={() => setReqSkills([...reqSkills, { skill: "", level: 3 }])} className="text-sm font-semibold text-indigo-600 hover:underline">Add another skill</button>}
              </div>
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">What the job involves</label>
              <textarea
                rows={3}
                value={roleDescription}
                onChange={(e) => setRoleDescription(e.target.value)}
                placeholder="Describe role responsibilities, tech stack, and interview process..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-60">
              Send for approval
            </button>
          </div>
        </form>
      )}

      {activeTab === "candidates" && (
        <div className="space-y-4">
          <div className="spatial-card p-4 flex flex-wrap items-center gap-3 justify-between shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <select value={selectedDriveId} onChange={(e) => setSelectedDriveId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-semibold">
                {drivesData.drives.map((d) => (
                  <option key={d.id} value={d.id}>{d.role_title} ({d.company_name})</option>
                ))}
              </select>
              <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm">
                <option value="ALL">All branches</option>
                <option value="CSE">CSE</option>
                <option value="IT">IT</option>
                <option value="AI-ML">AI-ML</option>
                <option value="ECE">ECE</option>
              </select>
              <select value={yearFilter} onChange={(e) => setYearFilter(parseInt(e.target.value, 10))} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm">
                <option value={0}>Every joining year</option>
                <option value={2021}>Joined 2021</option>
                <option value={2022}>Joined 2022</option>
                <option value={2023}>Joined 2023</option>
                <option value={2024}>Joined 2024</option>
                <option value={2025}>Joined 2025</option>
              </select>
              <input
                type="number"
                step="0.5"
                placeholder="Min CGPA"
                value={minCgpa || ""}
                onChange={(e) => setMinCgpa(parseFloat(e.target.value) || 0)}
                className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm"
              />
            </div>
            <button
              onClick={() => setBlindMode(!blindMode)}
              className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${blindMode ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}`}
            >
              {blindMode ? "Show names" : "Hide names"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {allSkills.map((sk) => (
              <button
                key={sk}
                onClick={() => setSkillFilter(sk)}
                className={`px-3 py-1 rounded-lg text-sm font-semibold border ${skillFilter === sk ? "bg-[var(--verve-primary)] text-white border-[var(--verve-primary)]" : "bg-white text-slate-700 border-slate-200"}`}
              >
                {sk === "ALL" ? "All skills" : sk}
              </button>
            ))}
          </div>

          {loaded && !publishedOnly && <p className="tile text-sm">{activeDrive ? "This job is not approved yet, so you cannot move candidates." : "Post a job first. Then you can shortlist candidates for it."}</p>}
          {loaded && filteredCandidates.length === 0 && <p className="tile text-sm text-[var(--verve-text-muted)]">No students match these filters.</p>}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...filteredCandidates].sort((a, b) => matchFor(b) - matchFor(a)).map((c) => {
              const pct = matchFor(c);
              return (
                <article key={c.student_id} className="tile flex flex-col gap-5">
                  <div className="flex items-center gap-3">
                    <Avatar name={blindMode ? "#" : c.full_name} className="w-12 h-12" />
                    <div className="min-w-0">
                      <h3 className="font-bold text-lg leading-tight truncate">{nameOf(c)}</h3>
                      <p className="text-sm text-[var(--verve-text-muted)]">{c.branch}, CGPA {c.cgpa}</p>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm"><span>Match for this job</span><span className="font-bold">{pct}%</span></div>
                    <Meter value={pct} label="Match for this job" />
                  </div>
                  <ul className="flex-1 space-y-3">
                    {(c.verified_skills || []).slice(0, 3).map((s: any) => (
                      <li key={s.id} className="space-y-1.5">
                        <div className="flex justify-between gap-3 text-sm"><span className="font-semibold">{s.skill}</span><span className="text-[var(--verve-text-muted)]">{evidenceLabel(s.evidence_tier)}</span></div>
                        <SkillLevel level={s.level} proven={isProven(s)} />
                      </li>
                    ))}
                    {(c.verified_skills || []).length === 0 && <li className="text-sm text-[var(--verve-text-muted)]">No proven skills yet.</li>}
                  </ul>
                  <div className="flex flex-wrap items-center gap-1.5 pt-4 border-t border-[var(--verve-border)]">
                    {stageActions(c, driveApps.find((a) => a.student_id === c.student_id)?.status)}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "pipeline" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Pipeline</h2>
              <p className="text-sm text-slate-500">You move each candidate. Every move is recorded.</p>
            </div>
            <select value={selectedDriveId} onChange={(e) => setSelectedDriveId(e.target.value)} className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 shadow-sm">
              {drivesData.drives.map((d) => (
                <option key={d.id} value={d.id}>{d.role_title}, {d.company_name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 spatial-card p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-sm text-slate-500">Rule</div>
                <div className="text-sm font-semibold text-slate-800">{`CGPA ${driveRules.min_cgpa ?? "any"} or above, ${driveRules.max_backlogs ? `up to ${driveRules.max_backlogs} backlogs` : "no backlogs"}`}</div>
              </div>
            </div>
            <div className="md:col-span-3 spatial-card p-3.5 shadow-sm flex items-center">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or skill" aria-label="Search by name or skill"
                className="w-full text-sm bg-transparent outline-none text-slate-800"
              />
            </div>
            <div className="md:col-span-2 spatial-card p-3.5 shadow-sm flex items-center justify-center">
              <button
                onClick={() => setBlindMode(!blindMode)}
                className={`w-full py-1 px-2 rounded-lg text-sm font-semibold border ${blindMode ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-200"}`}
              >
                {blindMode ? "Show names" : "Hide names"}
              </button>
            </div>
            <div className="md:col-span-3 spatial-card p-3.5 shadow-sm flex items-center justify-around text-center">
              <div>
                <div className="text-sm text-slate-500">Everyone</div>
                <div className="text-sm font-bold text-slate-900">{driveApps.length}</div>
              </div>
              <div>
                <div className="text-sm text-slate-500">Shortlisted</div>
                <div className="text-sm font-bold text-emerald-700">{shortlistedCount}</div>
              </div>
              <div>
                <div className="text-sm text-slate-500">Offers</div>
                <div className="text-sm font-bold text-emerald-700">{offeredCount}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 min-h-[calc(100vh-250px)]">
            {PIPELINE_COLUMNS.map((col) => {
              const stageApps = driveApps.filter((a) => {
                if ((a.status === "ELIGIBLE" ? "APPLIED" : a.status) !== col.key) return false;
                if (!searchQuery.trim()) return true;
                const cand = candidateMap[a.student_id];
                if (!cand) return false;
                const q = searchQuery.toLowerCase();
                return (cand.full_name || "").toLowerCase().includes(q) || (cand.verified_skills || []).some((s: any) => s.skill.toLowerCase().includes(q));
              });
              return (
                <div key={col.key} className={`rounded-2xl border border-slate-200 bg-[var(--plane)] p-3 flex flex-col gap-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-slate-700">{col.label}</span>
                    <span className={`px-2 py-0.5 rounded-md text-sm font-bold bg-[var(--verve-surface)]`}>{stageApps.length}</span>
                  </div>

                  {stageApps.length === 0 ? (
                    <div className="flex-1 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center p-4 text-center text-sm text-slate-400">
                      No one here
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {stageApps.map((a) => {
                        const c = candidateMap[a.student_id] || { student_id: a.student_id, full_name: "Profile hidden", branch: "Hidden by the student", cgpa: "", verified_skills: [], hidden: true };
                        const verifiedPct = matchFor(c);
                        const provenCount = (c.verified_skills || []).filter((s: any) => s.status === "VERIFIED" || s.status === "ASSESSED").length;
                        return (
                          <div key={a.id} className="rounded-xl border border-transparent bg-slate-50 p-3.5 shadow-sm hover:shadow-md transition-all space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              <Avatar name={blindMode ? "#" : c.full_name} className="w-9 h-9 text-xs" />
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 truncate">
                                  {nameOf(c)}
                                </div>
                                <div className="text-sm text-slate-500">{c.hidden ? c.branch : `${c.branch}, CGPA ${c.cgpa}`}</div>
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-sm font-semibold text-slate-600">
                                <span>{verifiedPct}% match</span>
                                <span>{provenCount} proven</span>
                              </div>
                              <Meter value={verifiedPct} label="Match" />
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {(c.verified_skills || []).slice(0, 2).map((s: any) => (
                                <span key={s.id} className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-sm font-semibold">
                                  {s.skill}
                                </span>
                              ))}
                            </div>

                            <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {stageActions(c, a.status)}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "profile" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            act(async () => {
              await api.updateRecruiterProfile(token, { email: recEmail, company_name: recCompany, designation: recDesignation, linkedin_url: recLinkedin });
              return "Profile saved.";
            });
          }}
          className="spatial-card p-6 max-w-3xl space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="shrink-0">
                <Avatar name={recFullName} className="w-14 h-14 text-lg" />
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-900">{recFullName}</h3>
                <p className="text-sm text-emerald-700 font-semibold">{[recDesignation, recCompany].filter(Boolean).join(", ")}</p>
              </div>
            </div>
            {recLinkedin && (
              <a
                href={recLinkedin.startsWith("http") ? recLinkedin : `https://${recLinkedin}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
              >
                Open LinkedIn
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Work Email</label>
              <input type="email" value={recEmail} onChange={(e) => setRecEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Company (set by the college)</label>
              <input value={recCompany} readOnly title="Set when the college approved you" className="opacity-70 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Designation</label>
              <input value={recDesignation} onChange={(e) => setRecDesignation(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">LinkedIn Profile URL</label>
              <input value={recLinkedin} onChange={(e) => setRecLinkedin(e.target.value)} placeholder="https://linkedin.com/in/..." className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-500">The college sees these details</span>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-bold hover:bg-[var(--verve-primary-hover)]">
              Save profile
            </button>
          </div>
        </form>
      )}

      {activeTab === "settings" && (
        <div className="spatial-card p-6 max-w-2xl space-y-4 shadow-sm">
          <h3 className="font-bold text-lg text-slate-900">Settings</h3>
          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Hide names</div>
                <div className="text-xs text-slate-500">Look at skills first, without names or initials</div>
              </div>
              <button
                onClick={() => setBlindMode(!blindMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${blindMode ? "bg-slate-900 text-white border-slate-900" : "bg-slate-50 text-slate-700 border-slate-300"}`}
              >
                {blindMode ? "On" : "Off"}
              </button>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Decisions are recorded</div>
                <div className="text-xs text-slate-500">Shortlists, interviews and offers go into the audit record</div>
              </div>
              <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-700 text-xs font-bold">Always on</span>
            </div>
          </div>
        </div>
      )}

      {drawerCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setDrawerCandidate(null)}>
          <div className="w-full max-w-md bg-[var(--verve-surface)] h-full p-6 overflow-y-auto shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {nameOf(drawerCandidate)}
              </h3>
              <button onClick={() => setDrawerCandidate(null)} className="text-sm font-bold text-slate-500">Close</button>
            </div>
            <div className="text-sm text-slate-600">{drawerCandidate.branch} · CGPA {drawerCandidate.cgpa} {drawerCandidate.college_name ? `· ${drawerCandidate.college_name}` : ""}</div>

            {/* Full Applicant Profile (Email, GitHub, LinkedIn, Applied Drives, Projects, Marksheet) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-800">Profile</div>
              {!blindMode && <div><strong>Email:</strong> {drawerCandidate.email}</div>}
              {!blindMode && <div><strong>GitHub:</strong> {drawerCandidate.github_handle || "Not given"}</div>}
              {!blindMode && <div><strong>LinkedIn:</strong> {drawerCandidate.linkedin_url || "Not given"}</div>}
              {blindMode && <div>Name, email and links are hidden.</div>}
              {drawerCandidate.marksheet_summary && <div><strong>Marksheet:</strong> {drawerCandidate.marksheet_summary}</div>}
              {!blindMode && drawerCandidate.marksheet_filename && (
                <div>
                  <strong>Marksheet File:</strong>{" "}
                  {drawerCandidate.marksheet_file_b64 ? (
                    <a
                      href={`data:application/octet-stream;base64,${drawerCandidate.marksheet_file_b64}`}
                      download={drawerCandidate.marksheet_filename}
                      className="text-emerald-700 font-bold underline"
                    >
                      Download {drawerCandidate.marksheet_filename}
                    </a>
                  ) : (
                    drawerCandidate.marksheet_filename
                  )}
                </div>
              )}
              {(drawerCandidate.applied_drives || []).length > 0 && (
                <div className="pt-1">
                  <strong>Your jobs:</strong>{" "}
                  {drawerCandidate.applied_drives.map((d: any) => `${d.role_title} (${statusLabel(d.status).toLowerCase()})`).join(", ")}
                </div>
              )}
            </div>

            {(drawerCandidate.projects || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="font-semibold text-sm text-slate-800">Projects</h4>
                {drawerCandidate.projects.map((p: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                    <div className="font-bold text-slate-900">{p.title} ({p.tech_stack})</div>
                    <div className="text-slate-600">{p.description}</div>
                    {!blindMode && p.repo_url && <div className="text-indigo-700">{p.repo_url}</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-semibold text-sm text-slate-800">Evidence</h4>
              {(drawerCandidate.verified_skills || []).map((s: any) => (
                <div key={s.id} className="p-3 rounded-lg border border-slate-200 text-sm space-y-1">
                  <div className="font-bold text-slate-900">{s.skill}, {statusLabel(s.status).toLowerCase()}</div>
                  <div className="text-slate-600">{s.evidence_summary}</div>
                  <div className="text-slate-500">{evidenceLabel(s.evidence_tier)}, checked by {s.evaluator_name || "the auto-grader"}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {(interviewFor || offerFor) && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form role="dialog" aria-modal="true" onSubmit={interviewFor ? handleScheduleInterview : handleIssueOffer} className="tile max-w-md w-full space-y-4">
            <div>
              <h3 className="font-bold text-lg">{interviewFor ? "Set the interview" : "Make an offer"}</h3>
              <p className="text-sm text-[var(--verve-text-muted)]">{nameOf(interviewFor || offerFor)}, {activeDrive?.role_title}</p>
            </div>
            {interviewFor ? (
              <>
                <label className="block text-sm font-semibold">Round
                  <input required value={interviewRound} onChange={(e) => setInterviewRound(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" />
                </label>
                <label className="block text-sm font-semibold">Date and time
                  <input required type="datetime-local" min={`${today}T00:00`} value={interviewAt} onChange={(e) => setInterviewAt(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" />
                </label>
              </>
            ) : (
              <label className="block text-sm font-semibold">Yearly pay in LPA
                <input required type="number" min="0.1" step="0.1" value={offerPay || ""} onChange={(e) => setOfferPay(parseFloat(e.target.value) || 0)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" />
              </label>
            )}
            <Notice msg={msg && !msg.ok ? msg : null} onClose={() => setMsg(null)} />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => { setInterviewFor(null); setOfferFor(null); }} className="btn btn-quiet">Cancel</button>
              <button type="submit" disabled={busy} className="btn btn-primary disabled:opacity-60">{interviewFor ? "Save interview" : "Send offer"}</button>
            </div>
          </form>
        </div>
      )}

      {retroCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={() => setRetroCandidate(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg text-slate-900">Why are you declining?</h3>
            <p className="text-sm text-slate-600">Pick at least one reason. The placement cell uses these to plan training.</p>
            <div className="flex flex-wrap gap-2">
              {RETRO_TAGS.map((tag) => {
                const active = selectedRetroTags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() =>
                      setSelectedRetroTags((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))
                    }
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${active ? "bg-slate-900 text-white border-slate-900" : "bg-indigo-50 text-indigo-800 border-indigo-200"}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setRetroCandidate(null)} className="px-3 py-1.5 rounded-lg border text-sm font-semibold">Cancel</button>
              <button disabled={busy || selectedRetroTags.length === 0} onClick={handleSubmitRetro} className="disabled:opacity-50 px-4 py-1.5 rounded-lg bg-[var(--verve-primary)] text-white text-sm font-semibold">
                Save and decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
