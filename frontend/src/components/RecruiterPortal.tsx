import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";

type RecruiterSubRoute = "dashboard" | "roles" | "candidates" | "pipeline" | "profile" | "settings";

interface RecruiterPortalProps {
  token: string;
  activeTab: RecruiterSubRoute;
  onSelectTab: (tab: RecruiterSubRoute) => void;
}

const RETRO_TAGS = [
  "Strong DSA, weak SQL indexing",
  "Clear API design",
  "Needs system-design practice",
  "Solid Python fundamentals",
  "Missing production test coverage",
];

const PIPELINE_COLUMNS = [
  { key: "ELIGIBLE", label: "Eligible", border: "border-t-slate-400", pill: "bg-slate-200 text-slate-800" },
  { key: "SHORTLISTED", label: "Shortlisted", border: "border-t-[#0F766E]", pill: "bg-emerald-100 text-emerald-800" },
  { key: "INTERVIEWING", label: "Interviewing", border: "border-t-[#4338CA]", pill: "bg-indigo-100 text-indigo-800" },
  { key: "OFFERED", label: "Offered", border: "border-t-[#059669]", pill: "bg-green-100 text-green-800" },
  { key: "DECLINED", label: "Declined", border: "border-t-[#BE123C]", pill: "bg-rose-100 text-rose-800" },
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
  const [statusMsg, setStatusMsg] = useState<string>("");

  const [companyName, setCompanyName] = useState("Acme Cloud Systems");
  const [roleTitle, setRoleTitle] = useState("Full-Stack Engineer");
  const [slotDate, setSlotDate] = useState("2026-12-10");
  const [roleMinCgpa, setRoleMinCgpa] = useState(7.0);
  const [reqSkill, setReqSkill] = useState("Python");
  const [roleDescription, setRoleDescription] = useState("Build scalable backend APIs, collaborate on distributed systems, and ship production-ready features.");
  const [roleCtc, setRoleCtc] = useState(14.0);
  const [workMode, setWorkMode] = useState("Hybrid");

  // Recruiter Profile fields
  const [recEmail, setRecEmail] = useState("hiring@acmecloud.example");
  const [recCompany, setRecCompany] = useState("Acme Cloud Systems");
  const [recDesignation, setRecDesignation] = useState("Lead Technical Recruiter");
  const [recLinkedin, setRecLinkedin] = useState("https://linkedin.com/in/acme-recruiter");
  const [recFullName, setRecFullName] = useState("Demo Recruiter");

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
        setRecDesignation(pRes.profile.designation || "");
        setRecLinkedin(pRes.profile.linkedin_url || "");
        setRecFullName(pRes.profile.full_name || "Demo Recruiter");
      }
      if (!selectedDriveId && dRes.drives?.length) {
        setSelectedDriveId(dRes.drives[0].id);
      }
    } catch (err: any) {
      setStatusMsg(err.message || "Failed to load recruiter data.");
    }
  };

  useEffect(() => {
    loadAll();
  }, [token]);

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

  const handleStageChange = async (studentId: string, stage: string) => {
    const drv = activeDrive?.id;
    if (!drv) return;
    await api.updateDriveStage(token, drv, studentId, stage);
    setStatusMsg(`Moved candidate to ${stage} (logged to audit trail).`);
    await loadAll();
  };

  const handleScheduleInterview = async (studentId: string) => {
    const drv = activeDrive?.id || "drv-backend-2026";
    await api.scheduleRecruiterInterview(token, {
      drive_id: drv,
      student_id: studentId,
      round_name: "Technical Round 1",
      scheduled_at: "2026-12-05T10:00:00Z",
    });
    await api.updateDriveStage(token, drv, studentId, "INTERVIEWING");
    setStatusMsg("Interview scheduled & stage moved to INTERVIEWING.");
    await loadAll();
  };

  const handleIssueOffer = async (studentId: string) => {
    const drv = activeDrive?.id || "drv-backend-2026";
    await api.issueRecruiterOffer(token, {
      drive_id: drv,
      student_id: studentId,
      role_title: activeDrive?.role_title || "Backend Developer",
      ctc_lpa: 14.5,
    });
    await api.updateDriveStage(token, drv, studentId, "OFFERED");
    setStatusMsg("Offer issued (14.5 LPA) & logged.");
    await loadAll();
  };

  const handleSubmitRetro = async () => {
    if (!retroCandidate) return;
    const drv = activeDrive?.id || "drv-backend-2026";
    await api.submitDriveRetro(token, drv, selectedRetroTags, "DECLINED");
    await api.updateDriveStage(token, drv, retroCandidate.student_id, "DECLINED");
    setRetroCandidate(null);
    setSelectedRetroTags([]);
    setStatusMsg("Post-Drive Retro saved & fed back into T&P Cohort Analytics.");
    await loadAll();
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.createRecruiterRole(token, {
      company_name: companyName,
      role_title: roleTitle,
      slot_date: slotDate,
      min_cgpa: roleMinCgpa,
      required_skills: [{ skill: reqSkill, min_level: 3.5, weight: 1.0 }],
      description: roleDescription,
      ctc_lpa: roleCtc,
      work_mode: workMode,
    });
    setStatusMsg(
      res.status === "PENDING_TP_APPROVAL"
        ? `Job Role "${roleTitle}" submitted for T&P Officer approval before students can view/apply.`
        : `Job Role "${roleTitle}" published.`
    );
    await loadAll();
    onSelectTab("dashboard");
  };

  const initials = (name: string) =>
    (name || "ST")
      .split(" ")
      .map((p) => p[0])
      .join("")
      .slice(0, 2)
      .toUpperCase();

  const statusChipClass = (status: string) => {
    if (status === "VERIFIED") return "bg-[#ECFDF5] text-[#065F46] border-emerald-200";
    if (status === "ASSESSED") return "bg-indigo-50 text-indigo-700 border-indigo-200";
    if (status === "EXPIRED") return "bg-amber-50 text-amber-700 border-amber-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  return (
    <div className="space-y-5">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-sm font-bold underline">Dismiss</button>
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="spatial-card p-5 shadow-sm">
              <div className="text-sm font-semibold uppercase text-slate-500">Active Drives</div>
              <div className="text-3xl font-bold text-slate-900 mt-1">{drivesData.drives.length}</div>
            </div>
            <div className="spatial-card p-5 shadow-sm">
              <div className="text-sm font-semibold uppercase text-slate-500">Eligible Candidates</div>
              <div className="text-3xl font-bold text-[#0F766E] mt-1">{candidates.length}</div>
            </div>
            <div className="spatial-card p-5 shadow-sm">
              <div className="text-sm font-semibold uppercase text-slate-500">Shortlisted</div>
              <div className="text-3xl font-bold text-[#4338CA] mt-1">{shortlistedCount}</div>
            </div>
            <div className="spatial-card p-5 shadow-sm">
              <div className="text-sm font-semibold uppercase text-slate-500">Offers Issued</div>
              <div className="text-3xl font-bold text-emerald-700 mt-1">{offeredCount || drivesData.offers.length}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-6 spatial-card p-5 shadow-sm space-y-3">
              <h3 className="font-bold text-slate-900">Active Campus Drives</h3>
              {drivesData.drives.map((d) => (
                <div key={d.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{d.role_title} — {d.company_name}</div>
                    <div className="text-sm text-slate-500">Slot: {d.slot_date} · Status: {d.status}</div>
                  </div>
                  <button
                    onClick={() => { setSelectedDriveId(d.id); onSelectTab("pipeline"); }}
                    className="px-3 py-1.5 text-sm font-semibold rounded-lg bg-[#0F766E] text-white hover:bg-emerald-800"
                  >
                    Open Pipeline
                  </button>
                </div>
              ))}
            </div>
            <div className="lg:col-span-6 spatial-card p-5 shadow-sm space-y-3">
              <h3 className="font-bold text-slate-900">Upcoming Interviews</h3>
              {drivesData.interviews.length === 0 ? (
                <p className="text-sm text-slate-500">No interviews scheduled yet. Schedule one from Talent Discovery or Drive Pipeline.</p>
              ) : (
                drivesData.interviews.map((iv) => (
                  <div key={iv.id} className="p-3 rounded-xl border border-slate-200 text-sm">
                    <div className="font-semibold text-slate-900">{iv.round_name} · {candidateMap[iv.student_id]?.full_name || iv.student_id}</div>
                    <div className="text-slate-500">{iv.scheduled_at} · {iv.status}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "roles" && (
        <form onSubmit={handleCreateRole} className="spatial-card p-6 max-w-4xl space-y-5 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-bold text-xl text-slate-900">Role & Requirement Builder</h3>
              <p className="text-sm text-slate-500">Define deterministic eligibility rules, required verified skills, and job description.</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-emerald-50 text-[#0F766E] text-xs font-bold border border-emerald-200">Rule v1.0</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Company Name</label>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Role Title</label>
              <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Work Mode</label>
              <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm">
                <option value="Hybrid">Hybrid</option>
                <option value="On-Site">On-Site</option>
                <option value="Remote">Remote</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Drive Slot Date</label>
              <input type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">Minimum CGPA</label>
              <input type="number" step="0.1" value={roleMinCgpa} onChange={(e) => setRoleMinCgpa(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1">CTC (LPA)</label>
              <input type="number" step="0.5" value={roleCtc} onChange={(e) => setRoleCtc(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Primary Required Verified Skill</label>
              <input value={reqSkill} onChange={(e) => setReqSkill(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-sm font-semibold text-slate-700 mb-1">Job Description & Responsibilities</label>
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
            <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-semibold hover:bg-emerald-800 shadow-sm">
              Publish Job Role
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
                <option value="ALL">All Branches</option>
                <option value="CSE">CSE</option>
                <option value="IT">IT</option>
                <option value="AI-ML">AI-ML</option>
                <option value="ECE">ECE</option>
              </select>
              <select value={yearFilter} onChange={(e) => setYearFilter(parseInt(e.target.value, 10))} className="px-3 py-1.5 rounded-lg border border-slate-300 text-sm">
                <option value={0}>All Admission Years</option>
                <option value={2021}>Adm 2021</option>
                <option value={2022}>Adm 2022</option>
                <option value={2023}>Adm 2023</option>
                <option value={2024}>Adm 2024</option>
                <option value={2025}>Adm 2025</option>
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
              className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${blindMode ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-white text-slate-700 border-slate-300"}`}
            >
              {blindMode ? "Skills-First Blind Mode: ON" : "Skills-First Blind Mode: OFF"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {allSkills.map((sk) => (
              <button
                key={sk}
                onClick={() => setSkillFilter(sk)}
                className={`px-3 py-1 rounded-lg text-sm font-semibold border ${skillFilter === sk ? "bg-[#0F766E] text-white border-[#0F766E]" : "bg-white text-slate-700 border-slate-200"}`}
              >
                {sk}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCandidates.map((c) => {
              const verifiedPct = Math.round((c.match?.verified_match_score ?? 0.82) * 100);
              const totalSkills = (c.verified_skills || []).length;
              const provenCount = (c.verified_skills || []).filter((s: any) => s.status === "VERIFIED" || s.status === "ASSESSED").length;
              return (
                <div key={c.student_id} className="rounded-2xl overflow-hidden bg-slate-950 text-white shadow-xl hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between border border-slate-800">
                  {/* Portrait / Visual Gradient Header */}
                  <div className="relative h-44 bg-slate-900 overflow-hidden flex items-center justify-center">
                    {blindMode ? (
                      <div className="w-20 h-20 rounded-full bg-white/15 backdrop-blur-md border border-white/30 flex items-center justify-center text-2xl font-bold tracking-wider text-white shadow-lg">
                        ID
                      </div>
                    ) : (
                      <img
                        src={`https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(c.full_name || c.student_id)}&backgroundColor=b6e3f4,c0aede,d1d4f9`}
                        alt={c.full_name}
                        className="w-full h-full object-cover object-top scale-105"
                      />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-slate-950/70 backdrop-blur-md border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                      {verifiedPct}% Match · {provenCount}/{Math.max(1, totalSkills)} Proven
                    </span>
                  </div>

                  {/* Card Body */}
                  <div className="p-5 pt-2 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-3">
                      <p className="text-sm font-medium text-slate-100 leading-relaxed">
                        “{(c.verified_skills?.[0]?.evidence_summary) || "Verified academic & coding evidence on file."}”
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {(c.verified_skills || []).slice(0, 3).map((s: any) => (
                          <span key={s.id} className="px-2 py-0.5 rounded bg-white/10 border border-white/15 text-xs font-semibold text-emerald-300">
                            {s.skill} · {s.status}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-white/15 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-sm text-white">
                            — {blindMode ? `Candidate #${c.roll_number}` : c.full_name}
                          </div>
                          <div className="text-xs text-rose-300/90 font-medium">
                            {c.branch} · Adm {c.admission_year || 2022} · CGPA {c.cgpa} {c.college_name ? `· ${c.college_name}` : ""}
                          </div>
                        </div>
                        <button onClick={() => setDrawerCandidate(c)} className="text-xs font-semibold text-emerald-400 hover:underline">
                          View Proof →
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        <button onClick={() => handleStageChange(c.student_id, "SHORTLISTED")} className="px-2.5 py-1 rounded-lg bg-[#0F766E] text-white text-xs font-semibold hover:bg-emerald-600">
                          Shortlist
                        </button>
                        <button onClick={() => handleScheduleInterview(c.student_id)} className="px-2.5 py-1 rounded-lg bg-[#4338CA] text-white text-xs font-semibold hover:bg-indigo-600">
                          Interview
                        </button>
                        <button onClick={() => handleIssueOffer(c.student_id)} className="px-2.5 py-1 rounded-lg border border-emerald-500/60 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/10">
                          Offer
                        </button>
                        <button onClick={() => setRetroCandidate(c)} className="px-2.5 py-1 rounded-lg border border-rose-500/60 text-rose-300 text-xs font-semibold hover:bg-rose-500/10">
                          Decline
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "pipeline" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Drive Stage Pipeline</h2>
              <p className="text-sm text-slate-500">Human-controlled stage transitions logged to the tamper-evident audit trail.</p>
            </div>
            <select value={selectedDriveId} onChange={(e) => setSelectedDriveId(e.target.value)} className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-800 shadow-sm">
              {drivesData.drives.map((d) => (
                <option key={d.id} value={d.id}>{d.role_title} — {d.company_name}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 spatial-card p-3.5 shadow-sm flex items-center justify-between">
              <div>
                <div className="text-sm font-bold uppercase text-slate-400">Eligibility Rule</div>
                <div className="text-sm font-semibold text-slate-800">Rule v1.0 · CGPA ≥ 7.0 · 0 Backlogs</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0F766E] text-sm font-bold">Deterministic</span>
            </div>
            <div className="md:col-span-3 spatial-card p-3.5 shadow-sm flex items-center">
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name or verified skill..."
                className="w-full text-sm bg-transparent outline-none text-slate-800"
              />
            </div>
            <div className="md:col-span-2 spatial-card p-3.5 shadow-sm flex items-center justify-center">
              <button
                onClick={() => setBlindMode(!blindMode)}
                className={`w-full py-1 px-2 rounded-lg text-sm font-semibold border ${blindMode ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-slate-50 text-slate-700 border-slate-200"}`}
              >
                {blindMode ? "Blind Mode: ON" : "Blind Mode: OFF"}
              </button>
            </div>
            <div className="md:col-span-3 spatial-card p-3.5 shadow-sm flex items-center justify-around text-center">
              <div>
                <div className="text-sm font-bold uppercase text-slate-400">Eligible</div>
                <div className="text-sm font-bold text-slate-900">{driveApps.length}</div>
              </div>
              <div>
                <div className="text-sm font-bold uppercase text-slate-400">Shortlisted</div>
                <div className="text-sm font-bold text-[#0F766E]">{shortlistedCount}</div>
              </div>
              <div>
                <div className="text-sm font-bold uppercase text-slate-400">Offers</div>
                <div className="text-sm font-bold text-[#059669]">{offeredCount}</div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 min-h-[calc(100vh-250px)]">
            {PIPELINE_COLUMNS.map((col) => {
              const stageApps = driveApps.filter((a) => {
                if (a.status !== col.key) return false;
                if (!searchQuery.trim()) return true;
                const cand = candidateMap[a.student_id];
                if (!cand) return false;
                const q = searchQuery.toLowerCase();
                return (cand.full_name || "").toLowerCase().includes(q) || (cand.verified_skills || []).some((s: any) => s.skill.toLowerCase().includes(q));
              });
              return (
                <div key={col.key} className={`rounded-2xl border border-slate-200 border-t-[3px] ${col.border} bg-[#F1F5F9] p-3 flex flex-col gap-3`}>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold uppercase tracking-wide text-slate-700">{col.label}</span>
                    <span className={`px-2 py-0.5 rounded-full text-sm font-bold ${col.pill}`}>{stageApps.length}</span>
                  </div>

                  {stageApps.length === 0 ? (
                    <div className="flex-1 rounded-xl border-2 border-dashed border-slate-300 flex items-center justify-center p-4 text-center text-sm text-slate-400">
                      No candidates in {col.label}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {stageApps.map((a) => {
                        const c = candidateMap[a.student_id] || { student_id: a.student_id, full_name: a.student_id, branch: "CSE", cgpa: 8.0, roll_number: "22CS", verified_skills: [] };
                        const verifiedPct = Math.round((c.match?.verified_match_score ?? 0.84) * 100);
                        const provenCount = (c.verified_skills || []).filter((s: any) => s.status === "VERIFIED" || s.status === "ASSESSED").length;
                        return (
                          <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm hover:shadow-md transition-all space-y-2.5">
                            <div className="flex items-center gap-2.5">
                              {blindMode ? (
                                <div className="w-9 h-9 rounded-full bg-emerald-100 text-[#0F766E] font-bold text-xs flex items-center justify-center shrink-0">
                                  ID
                                </div>
                              ) : (
                                <img
                                  src={`https://api.dicebear.com/9.x/notionists/svg?seed=${encodeURIComponent(c.full_name || c.student_id)}&backgroundColor=b6e3f4,c0aede,d1d4f9`}
                                  alt={c.full_name}
                                  className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-slate-900 truncate">
                                  {blindMode ? `Candidate #${c.roll_number}` : c.full_name}
                                </div>
                                <div className="text-sm text-slate-500">{c.branch} · CGPA {c.cgpa}</div>
                                {c.college_name && <div className="text-xs text-[#0F766E] font-medium truncate">{c.college_name}</div>}
                              </div>
                            </div>

                            <div className="space-y-1">
                              <div className="flex justify-between text-sm font-semibold text-slate-600">
                                <span>{verifiedPct}% Match</span>
                                <span>{provenCount}/{Math.max(1, (c.verified_skills || []).length)} Proven</span>
                              </div>
                              <div className="w-full h-1.5 rounded bg-slate-100 overflow-hidden">
                                <div className="h-full bg-[#0F766E]" style={{ width: `${verifiedPct}%` }} />
                              </div>
                            </div>

                            <div className="flex flex-wrap gap-1">
                              {(c.verified_skills || []).slice(0, 2).map((s: any) => (
                                <span key={s.id} className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] text-sm font-semibold">
                                  {s.skill}
                                </span>
                              ))}
                            </div>

                            <div className="p-2 rounded-lg bg-indigo-50/70 text-sm text-indigo-900 line-clamp-1">
                              {(c.verified_skills?.[0]?.evidence_summary) || "Verified coding & academic proof"}
                            </div>

                            <div className="flex items-center justify-between gap-1 pt-1 border-t border-slate-100">
                              <button onClick={() => setDrawerCandidate(c)} className="text-sm font-semibold text-[#0F766E] hover:underline">
                                View Proof
                              </button>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {col.key === "ELIGIBLE" && (
                                  <button onClick={() => handleStageChange(c.student_id, "SHORTLISTED")} className="px-2.5 py-1 rounded-lg bg-[#0F766E] text-white text-xs font-semibold whitespace-nowrap">
                                    Shortlist
                                  </button>
                                )}
                                {col.key === "SHORTLISTED" && (
                                  <button onClick={() => handleScheduleInterview(c.student_id)} className="px-2.5 py-1 rounded-lg bg-[#4338CA] text-white text-xs font-semibold whitespace-nowrap">
                                    Interview
                                  </button>
                                )}
                                {col.key === "INTERVIEWING" && (
                                  <button onClick={() => handleIssueOffer(c.student_id)} className="px-2.5 py-1 rounded-lg bg-[#059669] text-white text-xs font-semibold whitespace-nowrap">
                                    Offer
                                  </button>
                                )}
                                {col.key !== "DECLINED" && col.key !== "OFFERED" && (
                                  <button onClick={() => setRetroCandidate(c)} className="px-2 py-1 rounded-lg border border-rose-300 text-[#BE123C] text-xs font-semibold whitespace-nowrap">
                                    Decline
                                  </button>
                                )}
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
          onSubmit={async (e) => {
            e.preventDefault();
            await api.updateRecruiterProfile(token, {
              email: recEmail,
              company_name: recCompany,
              designation: recDesignation,
              linkedin_url: recLinkedin,
            });
            setStatusMsg("Recruiter profile updated!");
          }}
          className="spatial-card p-6 max-w-3xl space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-[#0F766E] font-bold text-lg flex items-center justify-center">
                {initials(recFullName)}
              </div>
              <div>
                <h3 className="font-bold text-xl text-slate-900">{recFullName}</h3>
                <p className="text-sm text-[#0F766E] font-semibold">{recDesignation} · {recCompany}</p>
              </div>
            </div>
            {recLinkedin && (
              <a
                href={recLinkedin.startsWith("http") ? recLinkedin : `https://${recLinkedin}`}
                target="_blank"
                rel="noreferrer"
                className="px-3.5 py-1.5 rounded-xl bg-indigo-50 border border-indigo-200 text-[#4338CA] text-xs font-bold hover:bg-indigo-100"
              >
                Open LinkedIn Profile →
              </a>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Work Email</label>
              <input type="email" value={recEmail} onChange={(e) => setRecEmail(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Company Name</label>
              <input value={recCompany} onChange={(e) => setRecCompany(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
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
            <span className="text-xs text-slate-500">Scoped to NIT Demo Institute (Tenant Isolated)</span>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-bold hover:bg-emerald-800">
              Save Recruiter Profile
            </button>
          </div>
        </form>
      )}

      {activeTab === "settings" && (
        <div className="spatial-card p-6 max-w-2xl space-y-4 shadow-sm">
          <h3 className="font-bold text-lg text-slate-900">Account & Portal Settings</h3>
          <div className="space-y-3 text-sm">
            <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Skills-First Blind Mode Default</div>
                <div className="text-xs text-slate-500">Mask candidate names & avatars by default in Talent Discovery</div>
              </div>
              <button
                onClick={() => setBlindMode(!blindMode)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${blindMode ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-slate-50 text-slate-700 border-slate-300"}`}
              >
                {blindMode ? "Enabled" : "Disabled"}
              </button>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 flex items-center justify-between">
              <div>
                <div className="font-semibold text-slate-900">Audit-Logged Stage Transitions</div>
                <div className="text-xs text-slate-500">Every shortlist, interview, and offer is recorded in the tamper-evident ledger</div>
              </div>
              <span className="px-2.5 py-1 rounded bg-emerald-50 text-[#0F766E] text-xs font-bold">Active</span>
            </div>
          </div>
        </div>
      )}

      {drawerCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setDrawerCandidate(null)}>
          <div className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {blindMode ? `Candidate #${drawerCandidate.roll_number}` : drawerCandidate.full_name}
              </h3>
              <button onClick={() => setDrawerCandidate(null)} className="text-sm font-bold text-slate-500">Close ✕</button>
            </div>
            <div className="text-sm text-slate-600">{drawerCandidate.branch} · CGPA {drawerCandidate.cgpa} {drawerCandidate.college_name ? `· ${drawerCandidate.college_name}` : ""}</div>

            {/* Full Applicant Profile (Email, GitHub, LinkedIn, Applied Drives, Projects, Marksheet) */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-800 uppercase">Applicant Profile & Links</div>
              {!blindMode && <div><strong>Email:</strong> {drawerCandidate.email}</div>}
              <div><strong>GitHub:</strong> {drawerCandidate.github_handle || "Not provided"}</div>
              <div><strong>LinkedIn:</strong> {drawerCandidate.linkedin_url || "Not provided"}</div>
              {drawerCandidate.marksheet_summary && <div><strong>Marksheet:</strong> {drawerCandidate.marksheet_summary}</div>}
              {drawerCandidate.marksheet_filename && (
                <div>
                  <strong>Marksheet File:</strong>{" "}
                  {drawerCandidate.marksheet_file_b64 ? (
                    <a
                      href={`data:application/octet-stream;base64,${drawerCandidate.marksheet_file_b64}`}
                      download={drawerCandidate.marksheet_filename}
                      className="text-[#0F766E] font-bold underline"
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
                  <strong>Applied Jobs:</strong>{" "}
                  {drawerCandidate.applied_drives.map((d: any) => `${d.role_title} (${d.status})`).join(", ")}
                </div>
              )}
            </div>

            {(drawerCandidate.projects || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="font-semibold text-sm text-slate-800">Student Projects</h4>
                {drawerCandidate.projects.map((p: any, idx: number) => (
                  <div key={idx} className="p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                    <div className="font-bold text-slate-900">{p.title} ({p.tech_stack})</div>
                    <div className="text-slate-600">{p.description}</div>
                    {p.repo_url && <div className="text-[#4338CA]">{p.repo_url}</div>}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-semibold text-sm text-slate-800">Verified Evidence Trail</h4>
              {(drawerCandidate.verified_skills || []).map((s: any) => (
                <div key={s.id} className="p-3 rounded-lg border border-slate-200 text-sm space-y-1">
                  <div className="font-bold text-slate-900">{s.skill} ({s.status})</div>
                  <div className="text-slate-600">{s.evidence_summary}</div>
                  <div className="text-slate-400">Tier: {s.evidence_tier} · Evaluator: {s.evaluator_name || "Auto"}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {retroCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={() => setRetroCandidate(null)}>
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg text-slate-900">Post-Drive Retro Feedback</h3>
            <p className="text-sm text-slate-600">Select 1–2 structured competency tags (anonymized & fed into T&P Cohort Analytics):</p>
            <div className="flex flex-wrap gap-2">
              {RETRO_TAGS.map((tag) => {
                const active = selectedRetroTags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() =>
                      setSelectedRetroTags((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))
                    }
                    className={`px-3 py-1.5 rounded-lg text-sm font-semibold border ${active ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-indigo-50 text-indigo-800 border-indigo-200"}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setRetroCandidate(null)} className="px-3 py-1.5 rounded-lg border text-sm font-semibold">Cancel</button>
              <button onClick={handleSubmitRetro} className="px-4 py-1.5 rounded-lg bg-[#0F766E] text-white text-sm font-semibold">
                Save Retro & Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
