import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";

interface CoursesPortalProps {
  token: string;
  role: string;
}

export const CoursesPortal: React.FC<CoursesPortalProps> = ({ token, role }) => {
  const isTp = role === "TP_OFFICER" || role === "COLLEGE_ADMIN";
  const [courses, setCourses] = useState<any[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [courseDetail, setCourseDetail] = useState<any | null>(null);
  const [activeLessonIdx, setActiveLessonIdx] = useState<number>(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<string>("");
  const [capstoneText, setCapstoneText] = useState<string>("");
  const [skillUpdatedBanner, setSkillUpdatedBanner] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [skillFilter, setSkillFilter] = useState<string>("ALL");

  // T&P Workshop vs Course Forms
  const [tpFormTab, setTpFormTab] = useState<"course" | "workshop">("course");
  const [assignBranch, setAssignBranch] = useState<string>("CSE");
  // Course Form + Materials
  const [crsTitle, setCrsTitle] = useState<string>("");
  const [crsSkill, setCrsSkill] = useState<string>("Python");
  const [crsHours, setCrsHours] = useState<number>(4.0);
  const [crsDesc, setCrsDesc] = useState<string>("");
  const [crsModules, setCrsModules] = useState<Array<{ title: string; video_url: string; notes_md: string }>>([
    { title: "Module 1: Core Foundations & Setup", video_url: "https://www.youtube.com/embed/rfscVS0vtbw", notes_md: "Read core syntax, lab guide, and starter checklist." },
  ]);
  const [modTitle, setModTitle] = useState<string>("");
  const [modVideo, setModVideo] = useState<string>("");
  const [modNotes, setModNotes] = useState<string>("");
  // Workshop Form
  const [wsTitle, setWsTitle] = useState<string>("");
  const [wsSkill, setWsSkill] = useState<string>("Docker");
  const [wsHours, setWsHours] = useState<number>(3.5);
  const [wsMode, setWsMode] = useState<string>("Virtual");
  const [wsVenue, setWsVenue] = useState<string>("");
  const [wsDesc, setWsDesc] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string>("");

  const loadCourses = async () => {
    const res = await api.listCourses(token);
    setCourses(res.courses || []);
  };

  useEffect(() => {
    loadCourses();
  }, [token]);

  const openCourse = async (cid: string) => {
    setActiveCourseId(cid);
    setActiveLessonIdx(0);
    setQuizAnswers({});
    setQuizResult("");
    setSkillUpdatedBanner("");
    const detail = await api.getCourseDetail(token, cid);
    setCourseDetail(detail);
  };

  const handleEnroll = async (cid: string) => {
    await api.enrollInCourse(token, cid);
    await loadCourses();
    await openCourse(cid);
  };

  const handleCompleteLesson = async (lesson: any) => {
    if (!activeCourseId) return;
    const answers = (lesson.quiz || []).map((_: any, i: number) => quizAnswers[i] ?? 0);
    const res = await api.completeCourseLesson(token, activeCourseId, lesson.id, answers);
    setQuizResult(`Checkpoint graded: ${res.quiz_score_pct}% · Course progress: ${res.progress_pct}%`);
    const detail = await api.getCourseDetail(token, activeCourseId);
    setCourseDetail(detail);
    await loadCourses();
  };

  const handleCapstoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourseId) return;
    const res = await api.submitCourseCapstone(token, activeCourseId, capstoneText);
    if (res.skill_graph_updated) {
      setSkillUpdatedBanner(`Skill Graph Updated! ${res.target_skill} is now ASSESSED (${res.score_pct}%).`);
    }
    const detail = await api.getCourseDetail(token, activeCourseId);
    setCourseDetail(detail);
    await loadCourses();
  };

  const handleAssignCohort = async (cid: string) => {
    const res = await api.enrollInCourse(token, cid, assignBranch);
    setStatusMsg(`Assigned course to ${res.assigned_count ?? 0} students in ${assignBranch}.`);
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crsTitle.trim()) return;
    await api.createTpCourse(token, {
      title: crsTitle,
      target_skill: crsSkill,
      duration_hours: crsHours,
      format_type: "Course",
      delivery_mode: "Self-Paced",
      description: crsDesc || "Self-paced institutional course with video & study materials.",
      lessons: crsModules,
    });
    setCrsTitle("");
    setCrsDesc("");
    setStatusMsg(`Course "${crsTitle}" with ${crsModules.length} material module(s) published!`);
    await loadCourses();
  };

  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsTitle.trim()) return;
    await api.createTpCourse(token, {
      title: wsTitle,
      target_skill: wsSkill,
      duration_hours: wsHours,
      format_type: "Workshop",
      delivery_mode: wsMode,
      venue_or_link: wsVenue,
      description: wsDesc || `Workshop (${wsMode})`,
    });
    setWsTitle("");
    setWsVenue("");
    setWsDesc("");
    setStatusMsg(`Workshop (${wsMode}) published successfully!`);
    await loadCourses();
  };

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (sourceFilter !== "ALL" && !c.source.toLowerCase().includes(sourceFilter.toLowerCase())) return false;
      if (skillFilter !== "ALL" && c.target_skill !== skillFilter) return false;
      return true;
    });
  }, [courses, sourceFilter, skillFilter]);

  if (activeCourseId && courseDetail) {
    const lessons = courseDetail.lessons || [];
    const lesson = lessons[activeLessonIdx] || lessons[0];
    const completedList: string[] = courseDetail.enrollment ? JSON.parse(courseDetail.enrollment.completed_lessons_json || "[]") : [];
    const nonCapstoneDone = lessons.filter((l: any) => !l.is_capstone).every((l: any) => completedList.includes(l.id));

    return (
      <div className="space-y-4">
        <button onClick={() => setActiveCourseId(null)} className="text-xs font-bold text-emerald-700 hover:underline">
          ← Back to Course Catalog
        </button>

        {skillUpdatedBanner && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold">
            {skillUpdatedBanner}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 bento-card space-y-2">
            <h3 className="font-bold text-slate-900">{courseDetail.course.title}</h3>
            <div className="text-xs text-slate-500">Target: {courseDetail.course.target_skill} · {courseDetail.course.duration_hours} hrs</div>
            <div className="space-y-1.5 pt-2">
              {lessons.map((l: any, idx: number) => {
                const done = completedList.includes(l.id);
                const locked = l.is_capstone && !nonCapstoneDone;
                return (
                  <button
                    key={l.id}
                    disabled={locked}
                    onClick={() => { setActiveLessonIdx(idx); setQuizResult(""); }}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold border flex items-center justify-between ${
                      activeLessonIdx === idx ? "bg-emerald-700 text-white border-emerald-700" : "bg-white text-slate-700 border-slate-200"
                    } ${locked ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    <span>{l.title}</span>
                    <span>{done ? "✓" : locked ? "🔒" : ""}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-8 bento-card space-y-4">
            {lesson && (
              <>
                <h4 className="font-bold text-lg text-slate-900">{lesson.title}</h4>
                {!lesson.is_capstone ? (
                  <>
                    <div className="aspect-video w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                      <iframe src={lesson.video_url} title={lesson.title} className="w-full h-full border-0" allowFullScreen />
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                      {lesson.notes_md}
                    </div>
                    <div className="space-y-3 pt-2">
                      <h5 className="font-bold text-sm text-slate-900">Checkpoint Quiz</h5>
                      {(lesson.quiz || []).map((q: any, qIdx: number) => (
                        <div key={qIdx} className="p-3 rounded-lg border border-slate-200 space-y-1.5 text-xs">
                          <div className="font-semibold text-slate-900">{q.q}</div>
                          {(q.options || []).map((opt: string, oIdx: number) => (
                            <label key={oIdx} className="flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name={`q-${qIdx}`}
                                checked={(quizAnswers[qIdx] ?? -1) === oIdx}
                                onChange={() => setQuizAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>
                      ))}
                      {quizResult && <div className="text-xs font-semibold text-emerald-700">{quizResult}</div>}
                      <button onClick={() => handleCompleteLesson(lesson)} className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800">
                        Submit Checkpoint & Complete Lesson
                      </button>
                    </div>
                  </>
                ) : (
                  <form onSubmit={handleCapstoneSubmit} className="space-y-3">
                    <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
                      {lesson.notes_md}
                    </div>
                    <textarea
                      rows={4}
                      value={capstoneText}
                      onChange={(e) => setCapstoneText(e.target.value)}
                      placeholder="Paste your GitHub repo link or describe your capstone implementation (min 10 chars)..."
                      className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                    />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-semibold hover:bg-emerald-800">
                      Submit Capstone Proof Check
                    </button>
                  </form>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {statusMsg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">{statusMsg}</div>}

      {isTp ? (
        <div className="space-y-6">
          <div className="bento-card space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">T&P Curriculum Studio</h3>
                <p className="text-xs text-slate-500">Use separate dedicated forms to publish structured Courses with study materials OR live Workshops.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTpFormTab("course")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${tpFormTab === "course" ? "bg-[#0F766E] text-white border-[#0F766E]" : "bg-white text-slate-700 border-slate-300"}`}
                >
                  Create Course (With Materials)
                </button>
                <button
                  type="button"
                  onClick={() => setTpFormTab("workshop")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${tpFormTab === "workshop" ? "bg-[#4338CA] text-white border-[#4338CA]" : "bg-white text-slate-700 border-slate-300"}`}
                >
                  Create Workshop (Virtual / In-Person)
                </button>
              </div>
            </div>

            {tpFormTab === "course" ? (
              <form onSubmit={handleCreateCourse} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input value={crsTitle} onChange={(e) => setCrsTitle(e.target.value)} placeholder="Course Title (e.g., System Design Essentials)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <input value={crsSkill} onChange={(e) => setCrsSkill(e.target.value)} placeholder="Target Skill (e.g., Python, SQL)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <input type="number" step="0.5" value={crsHours} onChange={(e) => setCrsHours(parseFloat(e.target.value) || 4)} placeholder="Total Hours" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <input value={crsDesc} onChange={(e) => setCrsDesc(e.target.value)} placeholder="Course description & learning outcomes..." className="px-3 py-2 rounded-lg border border-slate-300 text-xs md:col-span-3" />
                </div>

                {/* Course Materials & Modules Builder */}
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="font-bold text-xs uppercase text-slate-700">Course Materials & Lessons ({crsModules.length})</div>
                  {crsModules.map((m, idx) => (
                    <div key={idx} className="p-3 rounded-lg bg-white border border-slate-200 flex items-start justify-between gap-2 text-xs">
                      <div>
                        <div className="font-bold text-slate-900">{idx + 1}. {m.title}</div>
                        <div className="text-[#4338CA]">Video: {m.video_url}</div>
                        <div className="text-slate-600">Notes / Material: {m.notes_md}</div>
                      </div>
                      <button type="button" onClick={() => setCrsModules((prev) => prev.filter((_, i) => i !== idx))} className="text-rose-600 font-bold hover:underline">
                        Remove
                      </button>
                    </div>
                  ))}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
                    <input value={modTitle} onChange={(e) => setModTitle(e.target.value)} placeholder="Module / Lesson Title" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    <input value={modVideo} onChange={(e) => setModVideo(e.target.value)} placeholder="Video URL (YouTube / NPTEL link)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white" />
                    <textarea rows={2} value={modNotes} onChange={(e) => setModNotes(e.target.value)} placeholder="Study Notes (Markdown) & Reference PDF/Docs links..." className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white md:col-span-2" />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!modTitle.trim()) return;
                      setCrsModules((prev) => [
                        ...prev,
                        {
                          title: modTitle,
                          video_url: modVideo || "https://www.youtube.com/embed/HXV3zeQKqGY",
                          notes_md: modNotes || "Study notes & practice checklist.",
                        },
                      ]);
                      setModTitle("");
                      setModVideo("");
                      setModNotes("");
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#4338CA] text-white text-xs font-semibold"
                  >
                    + Add Course Material Module
                  </button>
                </div>

                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#0F766E] text-white text-xs font-bold hover:bg-emerald-800">
                  Publish Full Course ({crsModules.length} Modules + Capstone)
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreateWorkshop} className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input value={wsTitle} onChange={(e) => setWsTitle(e.target.value)} placeholder="Workshop Title" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <input value={wsSkill} onChange={(e) => setWsSkill(e.target.value)} placeholder="Target Skill (e.g., Docker)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <input type="number" step="0.5" value={wsHours} onChange={(e) => setWsHours(parseFloat(e.target.value) || 2)} placeholder="Duration (hrs)" className="px-3 py-2 rounded-lg border border-slate-300 text-xs" />
                  <select value={wsMode} onChange={(e) => setWsMode(e.target.value)} className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold">
                    <option value="Virtual">Virtual (Online Session)</option>
                    <option value="In-Person">In-Person (Campus Venue)</option>
                  </select>
                  <input value={wsVenue} onChange={(e) => setWsVenue(e.target.value)} placeholder={wsMode === "Virtual" ? "Meet / Zoom URL" : "Seminar Hall / Lab Room"} className="px-3 py-2 rounded-lg border border-slate-300 text-xs md:col-span-2" />
                  <input value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} placeholder="Workshop agenda & prerequisites..." className="px-3 py-2 rounded-lg border border-slate-300 text-xs md:col-span-2" />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#4338CA] text-white text-xs font-bold hover:bg-indigo-800">
                    Publish {wsMode} Workshop
                  </button>
                </div>
              </form>
            )}
          </div>
          <div className="bento-grid">
            {courses.map((c) => (
              <div key={c.id} className="bento-card bento-span-6 space-y-2">
                <div className="font-bold text-slate-900">{c.title}</div>
                <div className="text-xs text-slate-500">Target: {c.target_skill} · {c.duration_hours} hrs · {c.source}</div>
                <div className="flex items-center gap-2 pt-2">
                  <select value={assignBranch} onChange={(e) => setAssignBranch(e.target.value)} className="px-2 py-1 rounded border text-xs">
                    <option value="CSE">CSE</option>
                    <option value="IT">IT</option>
                    <option value="AI-ML">AI-ML</option>
                  </select>
                  <button onClick={() => handleAssignCohort(c.id)} className="px-3 py-1 rounded-lg bg-indigo-700 text-white text-xs font-semibold">
                    Assign to Cohort
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bento-card flex flex-wrap items-center gap-3 justify-between">
            <h2 className="font-bold text-lg text-slate-900">Recommended to Close Your Skill Gaps</h2>
            <div className="flex flex-wrap gap-2">
              <select value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
                <option value="ALL">All Skills</option>
                <option value="SQL">SQL</option>
                <option value="Docker">Docker</option>
                <option value="FastAPI">FastAPI</option>
                <option value="Aptitude">Aptitude</option>
              </select>
              <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
                <option value="ALL">All Sources</option>
                <option value="NPTEL">NPTEL</option>
                <option value="freeCodeCamp">freeCodeCamp</option>
                <option value="Workshop">College Workshop</option>
              </select>
            </div>
          </div>

          <div className="bento-grid">
            {filteredCourses.map((c) => {
              const pct = c.enrollment?.progress_pct ?? 0;
              const completed = Boolean(c.enrollment?.course_completed);
              const proofVerified = Boolean(c.enrollment?.skill_proof_verified);
              return (
                <div key={c.id} className="bento-card bento-span-6 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{c.title}</div>
                      <div className="text-xs text-slate-500">{c.source} · {c.duration_hours} hrs</div>
                    </div>
                    {c.closes_skill_gap && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-semibold">
                        Closes {c.target_skill} Gap
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{c.description}</p>
                  <div className="w-full h-2 rounded bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600">Course Completed: <strong>{completed ? "Yes" : "No"}</strong></span>
                    <span className="text-emerald-700">Skill Proof Verified: <strong>{proofVerified ? "Yes" : "Pending Capstone"}</strong></span>
                  </div>
                  <button onClick={() => (c.enrollment ? openCourse(c.id) : handleEnroll(c.id))} className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800">
                    {c.enrollment ? "Continue Course →" : "Enroll & Start"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
