import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";

type RecruiterSubRoute = "dashboard" | "roles" | "candidates" | "pipeline";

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

export const RecruiterPortal: React.FC<RecruiterPortalProps> = ({ token, activeTab, onSelectTab }) => {
  const [candidates, setCandidates] = useState<any[]>([]);
  const [drivesData, setDrivesData] = useState<{ drives: any[]; interviews: any[]; offers: any[]; applications: any[] }>({
    drives: [],
    interviews: [],
    offers: [],
    applications: [],
  });
  const [selectedDriveId, setSelectedDriveId] = useState<string>("");
  const [skillFilter, setSkillFilter] = useState<string>("ALL");
  const [branchFilter, setBranchFilter] = useState<string>("ALL");
  const [minCgpa, setMinCgpa] = useState<number>(0);
  const [blindMode, setBlindMode] = useState<boolean>(false);
  const [drawerCandidate, setDrawerCandidate] = useState<any | null>(null);
  const [retroCandidate, setRetroCandidate] = useState<any | null>(null);
  const [selectedRetroTags, setSelectedRetroTags] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string>("");

  // Role builder form
  const [companyName, setCompanyName] = useState("Acme Cloud Systems");
  const [roleTitle, setRoleTitle] = useState("Full-Stack Engineer");
  const [slotDate, setSlotDate] = useState("2026-12-10");
  const [roleMinCgpa, setRoleMinCgpa] = useState(7.0);
  const [reqSkill, setReqSkill] = useState("Python");

  const loadAll = async () => {
    try {
      const [cRes, dRes] = await Promise.all([
        api.recruiterCandidates(token, 0, false),
        api.listRecruiterDrives(token),
      ]);
      setCandidates(cRes.candidates || []);
      setDrivesData({
        drives: dRes.drives || [],
        interviews: dRes.interviews || [],
        offers: dRes.offers || [],
        applications: dRes.applications || [],
      });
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

  const allSkills = useMemo(() => {
    const set = new Set<string>();
    candidates.forEach((c) => (c.verified_skills || []).forEach((s: any) => set.add(s.skill)));
    return ["ALL", ...Array.from(set)];
  }, [candidates]);

  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      if (c.cgpa < minCgpa) return false;
      if (branchFilter !== "ALL" && c.branch !== branchFilter) return false;
      if (skillFilter !== "ALL") {
        const hasSkill = (c.verified_skills || []).some((s: any) => s.skill === skillFilter);
        if (!hasSkill) return false;
      }
      return true;
    });
  }, [candidates, minCgpa, branchFilter, skillFilter]);

  const shortlistedCount = drivesData.applications.filter((a) => a.status === "SHORTLISTED").length;

  const handleStageChange = async (studentId: string, stage: string) => {
    const drv = selectedDriveId || drivesData.drives[0]?.id;
    if (!drv) return;
    await api.updateDriveStage(token, drv, studentId, stage);
    setStatusMsg(`Updated candidate stage to ${stage} (logged to audit trail).`);
    await loadAll();
  };

  const handleScheduleInterview = async (studentId: string) => {
    const drv = selectedDriveId || drivesData.drives[0]?.id || "drv-backend-2026";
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
    const drv = selectedDriveId || drivesData.drives[0]?.id || "drv-backend-2026";
    await api.issueRecruiterOffer(token, {
      drive_id: drv,
      student_id: studentId,
      role_title: drivesData.drives.find((d) => d.id === drv)?.role_title || "Backend Developer",
      ctc_lpa: 14.5,
    });
    await api.updateDriveStage(token, drv, studentId, "OFFERED");
    setStatusMsg("Offer issued (14.5 LPA) & logged.");
    await loadAll();
  };

  const handleSubmitRetro = async () => {
    if (!retroCandidate) return;
    const drv = selectedDriveId || drivesData.drives[0]?.id || "drv-backend-2026";
    await api.submitDriveRetro(token, drv, selectedRetroTags, "DECLINED");
    await api.updateDriveStage(token, drv, retroCandidate.student_id, "DECLINED");
    setRetroCandidate(null);
    setSelectedRetroTags([]);
    setStatusMsg("Post-Drive Retro saved & fed back into T&P Cohort Analytics.");
    await loadAll();
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createRecruiterRole(token, {
      company_name: companyName,
      role_title: roleTitle,
      slot_date: slotDate,
      min_cgpa: roleMinCgpa,
      required_skills: [{ skill: reqSkill, min_level: 3.5, weight: 1.0 }],
    });
    setStatusMsg(`Job Role "${roleTitle}" published.`);
    await loadAll();
    onSelectTab("candidates");
  };

  const statusChipClass = (status: string) => {
    if (status === "VERIFIED") return "bg-emerald-50 text-emerald-700 border-emerald-200";
    if (status === "ASSESSED") return "bg-indigo-50 text-indigo-700 border-indigo-200";
    if (status === "EXPIRED") return "bg-amber-50 text-amber-700 border-amber-200";
    return "bg-slate-100 text-slate-700 border-slate-200";
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg("")} className="text-xs font-bold underline">Dismiss</button>
        </div>
      )}

      {activeTab === "dashboard" && (
        <div className="space-y-6">
          <div className="bento-grid">
            <div className="bento-card bento-span-3 col-span-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Active Drives</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{drivesData.drives.length}</div>
            </div>
            <div className="bento-card bento-span-3 col-span-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Eligible Candidates</div>
              <div className="text-2xl font-bold text-emerald-700 mt-1">{candidates.length}</div>
            </div>
            <div className="bento-card bento-span-3 col-span-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Shortlisted</div>
              <div className="text-2xl font-bold text-indigo-700 mt-1">{shortlistedCount}</div>
            </div>
            <div className="bento-card bento-span-3 col-span-3">
              <div className="text-xs font-semibold uppercase text-slate-500">Offers Issued</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{drivesData.offers.length}</div>
            </div>
          </div>

          <div className="bento-grid">
            <div className="bento-card bento-span-6 space-y-3">
              <h3 className="font-bold text-slate-900">Active Campus Drives</h3>
              {drivesData.drives.map((d) => (
                <div key={d.id} className="p-3 rounded-lg border border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm text-slate-900">{d.role_title} — {d.company_name}</div>
                    <div className="text-xs text-slate-500">Slot: {d.slot_date} · Status: {d.status}</div>
                  </div>
                  <button
                    onClick={() => { setSelectedDriveId(d.id); onSelectTab("pipeline"); }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
                  >
                    Open Pipeline
                  </button>
                </div>
              ))}
            </div>
            <div className="bento-card bento-span-6 space-y-3">
              <h3 className="font-bold text-slate-900">Upcoming Interviews</h3>
              {drivesData.interviews.length === 0 ? (
                <p className="text-xs text-slate-500">No interviews scheduled yet. Schedule one from Talent Discovery.</p>
              ) : (
                drivesData.interviews.map((iv) => (
                  <div key={iv.id} className="p-3 rounded-lg border border-slate-200 text-xs">
                    <div className="font-semibold text-slate-900">{iv.round_name} · Student {iv.student_id}</div>
                    <div className="text-slate-500">{iv.scheduled_at} · {iv.status}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === "roles" && (
        <form onSubmit={handleCreateRole} className="bento-card max-w-2xl space-y-4">
          <h3 className="font-bold text-lg text-slate-900">Role & Requirement Builder</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Company Name</label>
              <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Role Title</label>
              <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Drive Slot Date</label>
              <input type="date" value={slotDate} onChange={(e) => setSlotDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Minimum CGPA</label>
              <input type="number" step="0.1" value={roleMinCgpa} onChange={(e) => setRoleMinCgpa(parseFloat(e.target.value) || 0)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1">Primary Required Verified Skill</label>
              <input value={reqSkill} onChange={(e) => setReqSkill(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>
          <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800">
            Publish Job Role
          </button>
        </form>
      )}

      {activeTab === "candidates" && (
        <div className="space-y-4">
          <div className="bento-card flex flex-wrap items-center gap-3 justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <select value={selectedDriveId} onChange={(e) => setSelectedDriveId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
                {drivesData.drives.map((d) => (
                  <option key={d.id} value={d.id}>{d.role_title} ({d.company_name})</option>
                ))}
              </select>
              <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
                <option value="ALL">All Branches</option>
                <option value="CSE">CSE</option>
                <option value="IT">IT</option>
                <option value="AI-ML">AI-ML</option>
              </select>
              <input
                type="number"
                step="0.5"
                placeholder="Min CGPA"
                value={minCgpa || ""}
                onChange={(e) => setMinCgpa(parseFloat(e.target.value) || 0)}
                className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
              />
            </div>
            <button
              onClick={() => setBlindMode(!blindMode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${blindMode ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-300"}`}
            >
              {blindMode ? "Skills-First Blind Mode: ON" : "Skills-First Blind Mode: OFF"}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {allSkills.map((sk) => (
              <button
                key={sk}
                onClick={() => setSkillFilter(sk)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border ${skillFilter === sk ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-200"}`}
              >
                {sk}
              </button>
            ))}
          </div>

          <div className="bento-grid">
            {filteredCandidates.map((c) => {
              const verifiedPct = Math.round((c.match?.verified_match_score ?? 0.78) * 100);
              const totalSkills = (c.verified_skills || []).length;
              const provenCount = (c.verified_skills || []).filter((s: any) => s.status === "VERIFIED" || s.status === "ASSESSED").length;
              return (
                <div key={c.student_id} className="bento-card bento-span-6 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="font-bold text-slate-900">
                        {blindMode ? `Candidate #${c.roll_number}` : c.full_name}
                      </div>
                      <div className="text-xs text-slate-500">{c.branch} · CGPA {c.cgpa} · {c.roll_number}</div>
                    </div>
                    <button onClick={() => setDrawerCandidate(c)} className="text-xs font-semibold text-emerald-700 hover:underline">
                      Evidence Drawer →
                    </button>
                  </div>

                  {/* 2-Part Match Score */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">Verified Match: {verifiedPct}%</span>
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                        {provenCount}/{Math.max(1, totalSkills)} Skills Proven
                      </span>
                    </div>
                    <div className="w-full h-2 rounded bg-slate-100 overflow-hidden">
                      <div className="h-full bg-emerald-600" style={{ width: `${verifiedPct}%` }} />
                    </div>
                  </div>

                  {/* Semantic Status Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {(c.verified_skills || []).map((s: any) => (
                      <span key={s.id} className={`px-2 py-0.5 rounded border text-[11px] font-semibold ${statusChipClass(s.status)}`}>
                        {s.skill} · {s.status} ({s.level}/5)
                      </span>
                    ))}
                  </div>

                  {/* Explainable Reason Strip */}
                  <div className="p-2.5 rounded-lg bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
                    <span className="font-semibold">Why this match:</span>{" "}
                    {(c.verified_skills?.[0]?.evidence_summary) || "Verified academic & coding evidence on file."}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button onClick={() => handleStageChange(c.student_id, "SHORTLISTED")} className="px-2.5 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800">
                      Shortlist
                    </button>
                    <button onClick={() => handleScheduleInterview(c.student_id)} className="px-2.5 py-1.5 rounded-lg bg-indigo-700 text-white text-xs font-semibold hover:bg-indigo-800">
                      Schedule Interview
                    </button>
                    <button onClick={() => handleIssueOffer(c.student_id)} className="px-2.5 py-1.5 rounded-lg border border-emerald-700 text-emerald-700 text-xs font-semibold hover:bg-emerald-50">
                      Issue Offer
                    </button>
                    <button onClick={() => setRetroCandidate(c)} className="px-2.5 py-1.5 rounded-lg border border-amber-600 text-amber-700 text-xs font-semibold hover:bg-amber-50">
                      Decline with Retro Tag
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === "pipeline" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900">Drive Stage Pipeline Board</h3>
            <select value={selectedDriveId} onChange={(e) => setSelectedDriveId(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold">
              {drivesData.drives.map((d) => (
                <option key={d.id} value={d.id}>{d.role_title} ({d.company_name})</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {["ELIGIBLE", "SHORTLISTED", "INTERVIEWING", "OFFERED", "DECLINED"].map((stage) => {
              const stageApps = drivesData.applications.filter((a) => a.drive_id === selectedDriveId && a.status === stage);
              return (
                <div key={stage} className="bento-card space-y-2">
                  <div className="text-xs font-bold uppercase text-slate-600">{stage} ({stageApps.length})</div>
                  {stageApps.map((a) => (
                    <div key={a.id} className="p-2 rounded border border-slate-200 text-xs bg-slate-50">
                      <div className="font-semibold text-slate-800">{a.student_id}</div>
                      <div className="text-[11px] text-slate-500">Status: {a.status}</div>
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Slide-over Evidence Drawer */}
      {drawerCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex justify-end" onClick={() => setDrawerCandidate(null)}>
          <div className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-2xl space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-bold text-lg text-slate-900">
                {blindMode ? `Candidate #${drawerCandidate.roll_number}` : drawerCandidate.full_name}
              </h3>
              <button onClick={() => setDrawerCandidate(null)} className="text-xs font-bold text-slate-500">Close ✕</button>
            </div>
            <div className="text-xs text-slate-600">{drawerCandidate.branch} · CGPA {drawerCandidate.cgpa}</div>
            <div className="space-y-2">
              <h4 className="font-semibold text-sm text-slate-800">Verified Evidence Trail</h4>
              {(drawerCandidate.verified_skills || []).map((s: any) => (
                <div key={s.id} className="p-3 rounded-lg border border-slate-200 text-xs space-y-1">
                  <div className="font-bold text-slate-900">{s.skill} ({s.status})</div>
                  <div className="text-slate-600">{s.evidence_summary}</div>
                  <div className="text-slate-400">Tier: {s.evidence_tier} · Evaluator: {s.evaluator_name || "Auto"}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Post-Drive Retro Modal */}
      {retroCandidate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4" onClick={() => setRetroCandidate(null)}>
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-bold text-lg text-slate-900">Post-Drive Retro Feedback</h3>
            <p className="text-xs text-slate-600">Select 1–2 structured competency tags (anonymized & fed into T&P Cohort Analytics):</p>
            <div className="flex flex-wrap gap-2">
              {RETRO_TAGS.map((tag) => {
                const active = selectedRetroTags.includes(tag);
                return (
                  <button
                    key={tag}
                    onClick={() =>
                      setSelectedRetroTags((prev) => (active ? prev.filter((t) => t !== tag) : [...prev, tag]))
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${active ? "bg-indigo-700 text-white border-indigo-700" : "bg-indigo-50 text-indigo-800 border-indigo-200"}`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setRetroCandidate(null)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">Cancel</button>
              <button onClick={handleSubmitRetro} className="px-4 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold">
                Save Retro & Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
