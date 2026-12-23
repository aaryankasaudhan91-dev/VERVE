import React, { useEffect, useMemo, useState } from "react";
import { verveApi as api } from "../api/client";
import { Message, Notice, StatusPill } from "./ui";

interface CoursesPortalProps {
  token: string;
  role: string;
}

/** Shows the light markdown used in lesson notes: headings, bullets and bold. */
const LessonNotes: React.FC<{ text: string }> = ({ text }) => (
  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700 space-y-1.5">
    {text.split("\n").filter((line) => line.trim()).map((line, i) => {
      const parts = line.replace(/^(#+|-)\s+/, "").split("**").map((part, j) => (j % 2 ? <strong key={j}>{part}</strong> : part));
      return line.startsWith("#") ? <p key={i} className="font-bold">{parts}</p> : line.startsWith("- ") ? <p key={i} className="pl-3 border-l-2 border-slate-300">{parts}</p> : <p key={i}>{parts}</p>;
    })}
  </div>
);

export const CoursesPortal: React.FC<CoursesPortalProps> = ({ token, role }) => {
  const isTp = role === "TP_OFFICER" || role === "COLLEGE_ADMIN";
  const [courses, setCourses] = useState<any[]>([]);
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [courseDetail, setCourseDetail] = useState<any | null>(null);
  const [activeLessonIdx, setActiveLessonIdx] = useState<number>(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [quizResult, setQuizResult] = useState<any | null>(null);
  const [quizError, setQuizError] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [capstoneText, setCapstoneText] = useState<string>("");
  const [skillUpdatedBanner, setSkillUpdatedBanner] = useState<string>("");
  const [sourceFilter, setSourceFilter] = useState<string>("ALL");
  const [skillFilter, setSkillFilter] = useState<string>("ALL");

  // T&P Workshop vs Course Forms
  const [tpFormTab, setTpFormTab] = useState<"course" | "workshop">("course");
  const [assignBranch, setAssignBranch] = useState<string>("CSE");
  // Course Form + Materials
  const [crsTitle, setCrsTitle] = useState<string>("");
  const [crsSkill, setCrsSkill] = useState<string>("");
  const [crsHours, setCrsHours] = useState<number>(4.0);
  const [crsDesc, setCrsDesc] = useState<string>("");
  const [crsModules, setCrsModules] = useState([{ title: "", video_url: "", notes_md: "" }]);
  // Workshop Form
  const [wsTitle, setWsTitle] = useState<string>("");
  const [wsSkill, setWsSkill] = useState<string>("");
  const [wsHours, setWsHours] = useState<number>(3.5);
  const [wsMode, setWsMode] = useState<string>("Virtual");
  const [wsVenue, setWsVenue] = useState<string>("");
  const [wsDesc, setWsDesc] = useState<string>("");
  const [msg, setMsg] = useState<Message>(null);
  const act = async (work: () => Promise<string | void>) => {
    try {
      const text = await work();
      if (text) setMsg({ ok: true, text });
    } catch (err: any) {
      setMsg({ ok: false, text: err.message });
    }
  };

  const loadCourses = async () => {
    const res = await api.listCourses(token);
    setCourses(res.courses || []);
  };

  useEffect(() => {
    act(loadCourses);
  }, [token]);

  const openLesson = (idx: number) => {
    setActiveLessonIdx(idx);
    setQuizAnswers({});
    setQuizResult(null);
    setQuizError("");
  };

  const openCourse = (cid: string) =>
    act(async () => {
      const detail = await api.getCourseDetail(token, cid);
      openLesson(0);
      setSkillUpdatedBanner("");
      setMsg(null);
      setCourseDetail(detail);
      setActiveCourseId(cid);
    });

  const handleEnroll = (cid: string) =>
    act(async () => {
      await api.enrollInCourse(token, cid);
      await loadCourses();
      await openCourse(cid);
    });

  const handleCompleteLesson = async (lesson: any) => {
    if (!activeCourseId || submitting) return;
    const quiz: any[] = lesson.quiz || [];
    if (quiz.some((_, i) => quizAnswers[i] === undefined)) {
      setQuizError("Answer every question before you submit.");
      return;
    }
    setQuizError("");
    setSubmitting(true);
    try {
      setQuizResult(await api.completeCourseLesson(token, activeCourseId, lesson.id, quiz.map((_, i) => quizAnswers[i])));
    } catch (err: any) {
      setQuizError(err.message || "Could not submit your answers. Try again.");
      return;
    } finally {
      setSubmitting(false);
    }
    const detail = await api.getCourseDetail(token, activeCourseId);
    setCourseDetail(detail);
    await loadCourses();
  };

  const handleCapstoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourseId) return;
    try {
      const res = await api.submitCourseCapstone(token, activeCourseId, capstoneText);
      setCapstoneText("");
      setSkillUpdatedBanner(`Capstone submitted. ${res.target_skill} will be added to your skills once faculty verify it.`);
    } catch (err: any) {
      setSkillUpdatedBanner(err.message || "Could not submit the capstone.");
      return;
    }
    const detail = await api.getCourseDetail(token, activeCourseId);
    setCourseDetail(detail);
    await loadCourses();
  };

  const handleAssignCohort = async (cid: string) => {
    act(async () => {
      const res = await api.enrollInCourse(token, cid, assignBranch);
      return `Assigned to ${res.assigned_count ?? 0} students in ${assignBranch}.`;
    });
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!crsTitle.trim()) return;
    act(async () => {
    const res = await api.createTpCourse(token, {
      title: crsTitle,
      target_skill: crsSkill,
      duration_hours: crsHours,
      format_type: "Course",
      delivery_mode: "Self-Paced",
      description: crsDesc || `Self-paced course on ${crsSkill}.`,
      lessons: crsModules,
    });
    setCrsTitle("");
    setCrsDesc("");
    setCrsSkill("");
    setCrsModules([{ title: "", video_url: "", notes_md: "" }]);
    await loadCourses();
    return res.approval_status === "APPROVED" ? `${crsTitle} is published.` : `${crsTitle} was sent to the college admin for approval.`;
    });
  };

  const handleCreateWorkshop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wsTitle.trim()) return;
    act(async () => {
    const res = await api.createTpCourse(token, {
      title: wsTitle,
      target_skill: wsSkill,
      duration_hours: wsHours,
      format_type: "Workshop",
      delivery_mode: wsMode,
      venue_or_link: wsVenue,
      description: wsDesc || `${wsMode} workshop on ${wsSkill}.`,
    });
    setWsTitle("");
    setWsVenue("");
    setWsDesc("");
    await loadCourses();
    return res.approval_status === "APPROVED" ? `${wsTitle} is published.` : `${wsTitle} was sent to the college admin for approval.`;
    });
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
          Back to courses
        </button>

        {skillUpdatedBanner && (
          <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-900 text-sm font-semibold">
            {skillUpdatedBanner}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <aside className="lg:col-span-4 tile space-y-2">
            <h3 className="font-bold text-slate-900">{courseDetail.course.title}</h3>
            <div className="text-xs text-slate-500">{courseDetail.course.target_skill}, {courseDetail.course.duration_hours} hours</div>
            <div className="space-y-1.5 pt-2">
              {lessons.map((l: any, idx: number) => {
                const done = completedList.includes(l.id);
                const locked = l.is_capstone && !nonCapstoneDone;
                return (
                  <button
                    key={l.id}
                    disabled={locked}
                    onClick={() => openLesson(idx)}
                    className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold border flex items-center justify-between ${
                      activeLessonIdx === idx ? "bg-[var(--verve-primary)] text-white border-emerald-700" : "bg-white text-slate-700 border-slate-200"
                    } ${locked ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    <span>{l.title}</span>
                    <span>{done ? "Done" : locked ? "Locked" : ""}</span>
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="lg:col-span-8 tile space-y-4">
            {lesson && (
              <>
                <h4 className="font-bold text-lg text-slate-900">{lesson.title}</h4>
                {!lesson.is_capstone ? (
                  <>
                    {lesson.video_url?.startsWith("https://www.youtube.com/embed/") ? (
                      <div className="aspect-video w-full rounded-lg overflow-hidden border border-slate-200 bg-slate-900">
                        <iframe src={lesson.video_url} title={lesson.title} className="w-full h-full border-0" allowFullScreen />
                      </div>
                    ) : lesson.video_url && (
                      <a href={lesson.video_url} target="_blank" rel="noopener noreferrer" className="btn btn-quiet">Open the video</a>
                    )}
                    <LessonNotes text={lesson.notes_md || ""} />
                    <div className="space-y-3 pt-2">
                      {(lesson.quiz || []).length > 0 && (
                        <div className="flex items-baseline justify-between gap-3">
                          <h5 className="font-bold text-sm text-slate-900">Quiz</h5>
                          <span className="text-xs text-slate-500 tabular-nums">{Object.keys(quizAnswers).length} of {lesson.quiz.length} answered</span>
                        </div>
                      )}
                      {(lesson.quiz || []).map((q: any, qIdx: number) => (
                        <fieldset key={`${lesson.id}-${qIdx}`} disabled={!!quizResult || submitting} className="p-3 rounded-lg border border-slate-200 space-y-1.5 text-xs">
                          <legend className="float-left w-full font-semibold text-slate-900 mb-1.5">{q.q}</legend>
                          {(q.options || []).map((opt: string, oIdx: number) => (
                            <label key={oIdx} className="clear-both flex items-center gap-2 cursor-pointer">
                              <input
                                type="radio"
                                name={`${lesson.id}-q-${qIdx}`}
                                checked={quizAnswers[qIdx] === oIdx}
                                onChange={() => setQuizAnswers((p) => ({ ...p, [qIdx]: oIdx }))}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                          {quizResult && (
                            <p className={`pt-1 font-semibold ${quizResult.results?.[qIdx] ? "text-[var(--status-verified-text)]" : "text-[var(--status-disputed-text)]"}`}>
                              {quizResult.results?.[qIdx] ? "Correct." : "Not correct."} <span className="font-normal">{quizResult.reasons?.[qIdx]}</span>
                            </p>
                          )}
                        </fieldset>
                      ))}
                      <div role="status" className="text-sm font-semibold">
                        {quizError && <span className="text-[var(--status-disputed-text)]">{quizError}</span>}
                        {quizResult && (
                          <span className={quizResult.passed ? "text-[var(--status-verified-text)]" : "text-[var(--status-disputed-text)]"}>
                            {quizResult.passed
                              ? `Lesson complete. You scored ${Math.round(quizResult.quiz_score_pct)}%. Course progress: ${Math.round(quizResult.progress_pct)}%.`
                              : `You scored ${Math.round(quizResult.quiz_score_pct)}%. You need ${Math.round(quizResult.pass_pct)}% to complete this lesson.`}
                          </span>
                        )}
                      </div>
                      {!quizResult ? (
                        <button onClick={() => handleCompleteLesson(lesson)} disabled={submitting} className="btn btn-primary">
                          {submitting ? "Checking..." : (lesson.quiz || []).length > 0 ? "Submit answers" : "Mark lesson complete"}
                        </button>
                      ) : quizResult.passed ? (
                        activeLessonIdx < lessons.length - 1 && <button onClick={() => openLesson(activeLessonIdx + 1)} disabled={lessons[activeLessonIdx + 1].is_capstone && !nonCapstoneDone} className="btn btn-primary">Next lesson</button>
                      ) : (
                        <button onClick={() => openLesson(activeLessonIdx)} className="btn btn-primary">Try again</button>
                      )}
                    </div>
                  </>
                ) : (
                  <form onSubmit={handleCapstoneSubmit} className="space-y-3">
                    <div className="p-3 rounded-lg bg-indigo-50 border border-indigo-200 text-xs text-indigo-900">
                      Submit a link to your work with a short description. Faculty review it before the skill is marked verified.
                    </div>
                    <textarea
                      rows={4}
                      value={capstoneText}
                      onChange={(e) => setCapstoneText(e.target.value)}
                      required
                      placeholder="Paste your GitHub repo link and describe what you built..."
                      className="w-full p-3 rounded-lg border border-slate-300 text-sm"
                    />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-[var(--verve-primary)] text-white text-sm font-semibold hover:bg-[var(--verve-primary-hover)]">
                      Submit Capstone for Faculty Review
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
      <Notice msg={msg} onClose={() => setMsg(null)} />

      {isTp ? (
        <div className="space-y-6">
          <div className="tile space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-lg text-slate-900">Courses and workshops</h3>
                <p className="text-xs text-slate-500">Publish a course with study material, or a live workshop.</p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setTpFormTab("course")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${tpFormTab === "course" ? "bg-[var(--verve-primary)] text-white border-[var(--verve-primary)]" : "bg-white text-slate-700 border-slate-300"}`}
                >
                  New course
                </button>
                <button
                  type="button"
                  onClick={() => setTpFormTab("workshop")}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border ${tpFormTab === "workshop" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300"}`}
                >
                  New workshop
                </button>
              </div>
            </div>

            {tpFormTab === "course" ? (
              <form onSubmit={handleCreateCourse} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="text-sm font-semibold">Course title<input value={crsTitle} onChange={(e) => setCrsTitle(e.target.value)} required className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold">Skill it teaches<input value={crsSkill} onChange={(e) => setCrsSkill(e.target.value)} required placeholder="SQL" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold">Hours<input required type="number" step="0.5" min="0.5" max="500" value={crsHours || ""} onChange={(e) => setCrsHours(parseFloat(e.target.value) || 0)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold md:col-span-3">What students will learn<input value={crsDesc} onChange={(e) => setCrsDesc(e.target.value)}  className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                </div>
                {crsModules.map((m, idx) => {
                  const edit = (part: Partial<typeof m>) => setCrsModules((prev) => prev.map((x, i) => (i === idx ? { ...x, ...part } : x)));
                  return (
                    <fieldset key={idx} className="well space-y-3">
                      <div className="flex justify-between gap-3">
                        <legend className="font-bold text-sm">Lesson {idx + 1}</legend>
                        {crsModules.length > 1 && <button type="button" onClick={() => setCrsModules((prev) => prev.filter((_, i) => i !== idx))} className="text-sm font-semibold text-indigo-600 hover:underline">Remove</button>}
                      </div>
                      <div className="grid md:grid-cols-2 gap-3">
                        <label className="text-sm font-semibold">Title<input value={m.title} onChange={(e) => edit({ title: e.target.value })} required className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                        <label className="text-sm font-semibold">Video link<input value={m.video_url} onChange={(e) => edit({ video_url: e.target.value })} type="url" required={!m.notes_md.trim()} placeholder="https://www.youtube.com/watch?v=…" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                        <label className="text-sm font-semibold md:col-span-2">Notes<textarea rows={3} value={m.notes_md} onChange={(e) => edit({ notes_md: e.target.value })} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                      </div>
                    </fieldset>
                  );
                })}
                <p className="text-sm text-[var(--verve-text-muted)]">Every course ends with a final project that faculty review.</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setCrsModules((prev) => [...prev, { title: "", video_url: "", notes_md: "" }])} className="btn btn-quiet">Add a lesson</button>
                  <button type="submit" className="btn btn-primary">{role === "TP_OFFICER" ? "Send for approval" : "Publish course"}</button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCreateWorkshop} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="text-sm font-semibold">Workshop title<input value={wsTitle} onChange={(e) => setWsTitle(e.target.value)} required className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold">Skill it teaches<input value={wsSkill} onChange={(e) => setWsSkill(e.target.value)} required placeholder="Docker" className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold">Hours<input required type="number" step="0.5" min="0.5" max="500" value={wsHours || ""} onChange={(e) => setWsHours(parseFloat(e.target.value) || 0)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold">Where<select value={wsMode} onChange={(e) => setWsMode(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal"><option value="Virtual">Online</option><option value="In-Person">On campus</option></select></label>
                  <label className="text-sm font-semibold md:col-span-2">{wsMode === "Virtual" ? "Meeting link" : "Room"}<input required value={wsVenue} onChange={(e) => setWsVenue(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                  <label className="text-sm font-semibold md:col-span-3">Date, time and what to bring<input value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} required className="mt-1 w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-normal" /></label>
                </div>
                <button type="submit" className="btn btn-primary">{role === "TP_OFFICER" ? "Send for approval" : "Publish workshop"}</button>
              </form>
            )}
          </div>
          <div className="bento">
            {courses.map((c) => (
              <div key={c.id} className="tile c6 space-y-2">
                <div className="font-bold text-slate-900">{c.title}</div>
                <div className="text-xs text-slate-500">{c.target_skill}, {c.duration_hours} hours, {c.source}</div>
                {c.approval_status && c.approval_status !== "APPROVED" ? <StatusPill status={c.approval_status} /> : <div className="flex items-center gap-2 pt-2">
                  <select aria-label="Branch" value={assignBranch} onChange={(e) => setAssignBranch(e.target.value)} className="px-2 py-1 rounded border text-xs">
                    <option value="CSE">CSE</option>
                    <option value="IT">IT</option>
                    <option value="AI-ML">AI-ML</option>
                    <option value="ECE">ECE</option>
                  </select>
                  <button onClick={() => handleAssignCohort(c.id)} className="px-3 py-1 rounded-lg bg-indigo-700 text-white text-xs font-semibold">
                    Assign to this branch
                  </button>
                </div>}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="tile flex flex-wrap items-center gap-3 justify-between">
            <h2 className="font-bold text-lg text-slate-900">Courses for your skill gaps</h2>
            <div className="flex flex-wrap gap-2">
              <select aria-label="Skill" value={skillFilter} onChange={(e) => setSkillFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
                <option value="ALL">All skills</option>
                {[...new Set(courses.map((c) => c.target_skill))].map((k) => <option key={k}>{k}</option>)}
              </select>
              <select aria-label="Source" value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
                <option value="ALL">All sources</option>
                <option value="NPTEL">NPTEL</option>
                <option value="freeCodeCamp">freeCodeCamp</option>
                <option value="Workshop">College workshop</option>
              </select>
            </div>
          </div>

          <div className="bento">
            {filteredCourses.map((c) => {
              const pct = c.enrollment?.progress_pct ?? 0;
              const completed = Boolean(c.enrollment?.course_completed);
              const proofVerified = Boolean(c.enrollment?.skill_proof_verified);
              return (
                <div key={c.id} className="tile c6 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-900">{c.title}</div>
                      <div className="text-xs text-slate-500">{c.source}, {c.duration_hours} hours</div>
                    </div>
                    {c.closes_skill_gap && (
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-semibold">
                        Helps with {c.target_skill}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600">{c.description}</p>
                  <div className="w-full h-2 rounded bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-600" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600">Completed: <strong>{completed ? "Yes" : "No"}</strong></span>
                    <span className="text-emerald-700">Skill proven: <strong>{proofVerified ? "Yes" : "Not yet"}</strong></span>
                  </div>
                  <button onClick={() => (c.enrollment ? openCourse(c.id) : handleEnroll(c.id))} className="px-3 py-1.5 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold hover:bg-[var(--verve-primary-hover)]">
                    {c.enrollment ? "Continue" : "Start"}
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
