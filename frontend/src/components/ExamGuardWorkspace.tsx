import React, { useEffect, useRef, useState } from "react";
import { verveApi as api } from "../api/client";
import { Message, Notice, StatusPill } from "./ui";

interface ExamGuardWorkspaceProps {
  token: string;
  onSkillUpdated?: () => void;
  onExamActiveChange?: (active: boolean) => void;
}

function playExamGuardAlertSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [880, 660].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      gain.gain.setValueAtTime(0.18, now + i * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.16 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.15);
    });
  } catch {
    // Audio playback fallback
  }
}

export const ExamGuardWorkspace: React.FC<ExamGuardWorkspaceProps> = ({ token, onSkillUpdated, onExamActiveChange }) => {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [consentTarget, setConsentTarget] = useState<any | null>(null);
  const [agreedNotice, setAgreedNotice] = useState(false);
  const [webcamOptIn, setWebcamOptIn] = useState(false);

  // Active attempt state
  const [attempt, setAttempt] = useState<any | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedReview, setMarkedReview] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(900);
  const [strikes, setStrikes] = useState<number>(0);
  const [warningModal, setWarningModal] = useState<{ strike: number; reason: string } | null>(null);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [resultReport, setResultReport] = useState<any | null>(null);
  const [msg, setMsg] = useState<Message>(null);
  const [saveError, setSaveError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [webcamStatus, setWebcamStatus] = useState<string>("Off");

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const attemptRef = useRef<any | null>(null);
  attemptRef.current = attempt;
  const answersRef = useRef<Record<string, number>>({});
  answersRef.current = answers;
  const endsAtRef = useRef<number>(0);
  const finishedRef = useRef(false);
  const lastViolationAtRef = useRef<number>(0);
  const triggerViolationRef = useRef<((eventType: string, reasonText: string) => void) | null>(null);

  useEffect(() => {
    onExamActiveChange?.(Boolean(attempt && !resultReport));
    return () => onExamActiveChange?.(false);
  }, [attempt, resultReport, onExamActiveChange]);

  const loadList = () => api.listExamGuardAssessments(token).then((res) => setAssessments(res.assessments || [])).catch((e) => setMsg({ ok: false, text: e.message }));

  useEffect(() => {
    loadList();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [token]);

  // Countdown against the clock, so a sleeping laptop does not gain time
  useEffect(() => {
    if (!attempt || resultReport) return;
    const timer = setInterval(() => {
      const left = Math.max(0, Math.round((endsAtRef.current - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        clearInterval(timer);
        submitRef.current("COMPLETED");
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, resultReport]);

  // Debounced auto-save
  useEffect(() => {
    if (!attempt || resultReport) return;
    const handle = setTimeout(() => {
      api.saveExamGuardProgress(token, attempt.attempt_id, answers, markedReview)
        .then(() => setSaveError(false))
        .catch(() => setSaveError(true));
    }, 550);
    return () => clearTimeout(handle);
  }, [answers, markedReview, attempt, resultReport, token]);

  // Anti-cheating listeners during active attempt
  useEffect(() => {
    if (!attempt || resultReport) return;

    const triggerViolation = async (eventType: string, reasonText: string) => {
      if (!attemptRef.current || finishedRef.current) return;
      const nowMs = Date.now();
      if (nowMs - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = nowMs;
      playExamGuardAlertSound();
      try {
        const res = await api.logExamGuardEvent(token, attemptRef.current.attempt_id, eventType, { reason: reasonText });
        setStrikes(res.strike_count ?? 0);
        if (finishedRef.current) return;
        if (res.auto_submitted) {
          finishedRef.current = true;
          setWarningModal(null);
          setResultReport(res);
          streamRef.current?.getTracks().forEach((t) => t.stop());
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        } else {
          setWarningModal({ strike: res.strike_count, reason: reasonText });
        }
      } catch {
        // Ignore network hiccup
      }
    };

    triggerViolationRef.current = triggerViolation;

    const onVisibility = () => {
      if (document.hidden) triggerViolation("TAB_HIDDEN", "You left the test tab.");
    };
    const onBlur = () => {
      triggerViolation("WINDOW_BLUR", "You switched to another window.");
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        triggerViolation("FULLSCREEN_EXIT", "You left fullscreen.");
      }
    };
    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerViolation("CLIPBOARD_BLOCKED", "Copy, cut and paste are not allowed during the test.");
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      triggerViolation("CONTEXT_MENU_BLOCKED", "Right-click is not allowed during the test.");
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      triggerViolation("NAVIGATION_ATTEMPT", "You tried to close or leave the page.");
      e.preventDefault();
      e.returnValue = "";
    };
    const onNavAttempt = () => {
      triggerViolation("NAVIGATION_ATTEMPT", "You tried to open another page. Use End test if you want to stop.");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("copy", onClipboard);
    document.addEventListener("cut", onClipboard);
    document.addEventListener("paste", onClipboard);
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("examguard-nav-blocked", onNavAttempt);

    return () => {
      triggerViolationRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("copy", onClipboard);
      document.removeEventListener("cut", onClipboard);
      document.removeEventListener("paste", onClipboard);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("examguard-nav-blocked", onNavAttempt);
    };
  }, [attempt, resultReport, token]);

  // Periodic Webcam Face / Presence Monitor (triggers NO_FACE_DETECTED when moving away from camera)
  useEffect(() => {
    if (!attempt || resultReport || !streamRef.current) return;
    const video = videoRef.current;
    if (video && video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
      video.play().catch(() => {});
    }
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let awayStreak = 0;

    const detector = "FaceDetector" in window ? new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 3 }) : null;

    const iv = setInterval(async () => {
      if (!attemptRef.current || !streamRef.current) return;
      const track = streamRef.current.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        triggerViolationRef.current?.("CAMERA_DISCONNECTED", "Your camera was disconnected.");
        return;
      }
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;

      if (detector) {
        try {
          const faces = await detector.detect(v);
          if (faces.length > 1) {
            awayStreak = 0;
            triggerViolationRef.current?.("MULTIPLE_FACES_DETECTED", "More than one person is in the camera view.");
            return;
          }
          if (faces.length === 0) {
            awayStreak += 1;
            if (awayStreak >= 2) {
              awayStreak = 0;
              triggerViolationRef.current?.("NO_FACE_DETECTED", "You are not in the camera view.");
            }
            return;
          }
          awayStreak = 0;
          return;
        } catch {
          // Fall through to canvas presence heuristic if FaceDetector fails
        }
      }

      if (!ctx) return;
      ctx.drawImage(v, 0, 0, 32, 24);
      // Without face detection in the browser, only a covered or dark camera is checked.
      // Guessing from movement or light would give honest students warnings.
      const px = ctx.getImageData(0, 0, 32, 24).data;
      let light = 0;
      for (let i = 0; i < px.length; i += 4) light += (px[i] + px[i + 1] + px[i + 2]) / 3;
      awayStreak = light / (px.length / 4) < 12 ? awayStreak + 1 : 0;
      if (awayStreak >= 3) {
        awayStreak = 0;
        triggerViolationRef.current?.("NO_FACE_DETECTED", "Your camera is covered or the picture is dark.");
      }
    }, 1200);

    return () => clearInterval(iv);
  }, [attempt, resultReport, webcamStatus]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const handleStartExam = async () => {
    if (!consentTarget || !agreedNotice || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen().catch(() => {});
      if (webcamOptIn && navigator.mediaDevices?.getUserMedia) {
        try {
          streamRef.current = await navigator.mediaDevices.getUserMedia({ video: true });
          setWebcamStatus("on");
        } catch {
          setWebcamStatus("not available");
        }
      } else {
        setWebcamStatus("off");
      }
      const res = await api.startExamGuardAttempt(token, consentTarget.id, true, Boolean(streamRef.current));
      finishedRef.current = false;
      endsAtRef.current = Date.now() + res.seconds_left * 1000;
      setSecondsLeft(res.seconds_left);
      setQuestions(res.questions || []);
      setCurrentIdx(0);
      setAnswers(res.answers || {});
      setMarkedReview(res.marked_review || []);
      setStrikes(res.strike_count || 0);
      setResultReport(null);
      setSaveError(false);
      setAttempt(res);
    } catch (e: any) {
      stopCamera();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      setMsg({ ok: false, text: e.message });
      loadList();
    } finally {
      setConsentTarget(null);
      setAgreedNotice(false);
      setBusy(false);
    }
  };

  const handleSubmit = async (exitType: "COMPLETED" | "VOLUNTARY_EXIT") => {
    if (!attemptRef.current || finishedRef.current) return;
    finishedRef.current = true;
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.submitExamGuardAttempt(token, attemptRef.current.attempt_id, answersRef.current, exitType);
      setResultReport(res);
      setWarningModal(null);
      stopCamera();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (res.skill_synced && onSkillUpdated) onSkillUpdated();
    } catch (e: any) {
      finishedRef.current = false;
      setMsg({ ok: false, text: `Your test was not submitted. ${e.message}` });
    } finally {
      setShowEndConfirm(false);
      setShowSubmitConfirm(false);
      setBusy(false);
    }
  };
  const submitRef = useRef(handleSubmit);
  submitRef.current = handleSubmit;

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (resultReport) {
    return (
      <div className="spatial-card p-6 max-w-3xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div>
            <h3 className="text-xl font-bold text-slate-900">Your result</h3>
            <p className="text-sm text-slate-500">{resultReport.risk_summary}</p>
          </div>
          <StatusPill status={resultReport.status} />
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">Score</div>
            <div className="text-2xl font-bold text-emerald-700">{resultReport.score_pct}%</div>
            <div className="text-xs text-slate-500">{resultReport.correct_count} of {resultReport.total_questions} right</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">Warnings</div>
            <div className="text-2xl font-bold text-slate-900">{resultReport.strike_count} / 3</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold text-slate-500">Added to your skills</div>
            <div className="text-sm font-bold text-indigo-700 mt-1">{resultReport.skill_synced ? "Yes, as an assessed skill" : resultReport.explanations?.length ? "No, this was practice" : "No, 70% is needed"}</div>
          </div>
        </div>

        {(resultReport.explanations || []).length > 0 && (
          <div className="space-y-2 pt-2">
            <h4 className="font-bold text-sm text-slate-900">Answers explained</h4>
            {resultReport.explanations.map((ex: any, i: number) => (
              <div key={i} className="p-3 rounded-xl border border-transparent bg-slate-50 text-xs space-y-1">
                <div className="font-bold text-slate-900">{ex.prompt} {ex.is_correct ? "You got this right." : `Right answer: ${ex.correct_option}.`}</div>
                <div className="text-slate-600">{ex.explanation}</div>
              </div>
            ))}
          </div>
        )}

        <button onClick={() => { setAttempt(null); setResultReport(null); loadList(); }} className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-semibold">
          Back to tests
        </button>
      </div>
    );
  }

  if (attempt) {
    const q = questions[currentIdx];
    const isMarked = q && markedReview.includes(q.id);
    return (
      <div className="space-y-4 select-none">
        <Notice msg={msg} onClose={() => setMsg(null)} />
        {/* Top ExamGuard Status Bar */}
        <div className="spatial-card p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
              {attempt.assessment?.title}
            </span>
            <span className={`px-2.5 py-1 rounded-md text-xs font-semibold ${strikes === 0 ? "bg-slate-100 text-slate-700" : "bg-rose-100 text-rose-800"}`}>
              Warnings: {strikes} of 3
            </span>
            <span className="text-xs text-slate-500">Camera {webcamStatus}{saveError ? ". Answers are not saving, check your connection" : ""}</span>
            {streamRef.current && (
              <video ref={videoRef} autoPlay playsInline muted className="w-16 h-10 rounded-lg object-cover border border-emerald-300 bg-slate-900" />
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold text-slate-900 px-3 py-1 rounded-lg bg-slate-100">
              {formatTime(secondsLeft)}
            </span>
            <button onClick={() => setShowEndConfirm(true)} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-50">
              End test
            </button>
            <button onClick={() => setShowSubmitConfirm(true)} className="px-3.5 py-1.5 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-bold hover:bg-[var(--verve-primary-hover)]">
              Submit test
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Question Palette */}
          <div className="lg:col-span-3 spatial-card p-4 space-y-3">
            <div className="text-xs font-bold text-slate-500">Questions</div>
            <div className="grid grid-cols-5 gap-2">
              {questions.map((item, idx) => {
                const answered = answers[item.id] !== undefined;
                const marked = markedReview.includes(item.id);
                return (
                  <button
                    key={item.id}
                    onClick={() => setCurrentIdx(idx)}
                    className={`py-2 rounded-lg text-xs font-bold border ${
                      currentIdx === idx
                        ? "border-slate-900 bg-slate-900 text-white"
                        : marked
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : answered
                        ? "border-emerald-400 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Question Workspace */}
          {q && (
            <div className="lg:col-span-9 spatial-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">Question {currentIdx + 1} of {questions.length} · {q.difficulty}</span>
                <button
                  onClick={() =>
                    setMarkedReview((prev) => (isMarked ? prev.filter((id) => id !== q.id) : [...prev, q.id]))
                  }
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${isMarked ? "bg-amber-100 border-amber-400 text-amber-900" : "border-slate-200 text-slate-600"}`}
                >
                  {isMarked ? "Marked for review" : "Mark for review"}
                </button>
              </div>
              <h3 className="text-base font-bold text-slate-900">{q.prompt}</h3>
              <div className="space-y-2">
                {q.options.map((opt: string, oIdx: number) => (
                  <label
                    key={oIdx}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                      answers[q.id] === oIdx ? "border-[var(--verve-primary)] bg-emerald-50/70 font-semibold text-slate-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <input
                      type="radio"
                      name={`q-${q.id}`}
                      checked={answers[q.id] === oIdx}
                      onChange={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                    />
                    <span>{opt}</span>
                  </label>
                ))}
              </div>
              <div className="flex justify-between pt-2">
                <button disabled={currentIdx === 0} onClick={() => setCurrentIdx((i) => i - 1)} className="px-4 py-2 rounded-lg border text-xs font-semibold disabled:opacity-40">
                  Previous
                </button>
                <button disabled={currentIdx >= questions.length - 1} onClick={() => setCurrentIdx((i) => i + 1)} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-40">
                  Next
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Blocking Strike 1 / Strike 2 Warning Modal */}
        {warningModal && !resultReport && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-rose-500">
              <div className="text-xs font-bold text-rose-600">Warning {warningModal.strike} of 3</div>
              <h3 className="text-lg font-bold text-slate-900">You left the test</h3>
              <p className="text-sm text-slate-700">{warningModal.reason}</p>
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 text-xs font-bold">
                {3 - warningModal.strike === 1 ? "One more warning submits the test for you." : "The third warning submits the test for you."}
              </div>
              <button
                onClick={async () => {
                  if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen().catch(() => {});
                  }
                  setWarningModal(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[var(--verve-primary)] text-white text-sm font-bold"
              >
                Return to the test
              </button>
            </div>
          </div>
        )}

        {/* Voluntary Early Exit Confirmation */}
        {showEndConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">End the test early?</h3>
              <p className="text-sm text-slate-600">Your answers so far will be submitted and the test will close.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowEndConfirm(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Keep going</button>
                <button onClick={() => handleSubmit("VOLUNTARY_EXIT")} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">End test</button>
              </div>
            </div>
          </div>
        )}

        {/* Submit Confirmation */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Submit your test?</h3>
              <p className="text-sm text-slate-600">You have answered {Object.keys(answers).length} of {questions.length} questions.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowSubmitConfirm(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
                <button onClick={() => handleSubmit("COMPLETED")} className="px-4 py-2 rounded-lg bg-[var(--verve-primary)] text-white text-xs font-semibold">Submit</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Notice msg={msg} onClose={() => setMsg(null)} />
      <div className="spatial-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">Tests</h3>
          <p className="text-sm text-slate-500">Tests run in fullscreen. Leaving the tab counts as a warning, and the third warning submits the test.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assessments.map((a) => (
          <div key={a.id} className="spatial-card p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`px-2.5 py-0.5 rounded-md text-xs font-semibold ${a.mode === "SECURE" ? "bg-indigo-50 text-indigo-700 border border-indigo-200" : "bg-emerald-50 text-emerald-700 border border-emerald-200"}`}>
                  {a.mode === "SECURE" ? "Placement test" : "Practice"}
                </span>
                <span className="text-xs text-slate-500">{a.duration_minutes} min, {a.question_count} questions</span>
              </div>
              <h4 className="font-bold text-base text-slate-900">{a.title}</h4>
              <p className="text-xs text-slate-600">Skill: {a.target_skill}. Difficulty: {a.difficulty.toLowerCase()}.</p>
            </div>
            <button
              onClick={() => { setConsentTarget(a); setAgreedNotice(false); setWebcamOptIn(false); }}
              disabled={a.locked || a.question_count === 0}
              className="disabled:opacity-50 px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-xs font-bold hover:bg-[var(--verve-primary-hover)]"
            >
              {a.locked ? "Already taken" : "Start"}
            </button>
          </div>
        ))}
      </div>

      {/* Mandatory Before you start Modal */}
      {consentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="text-xs font-bold text-emerald-700">Before you start</div>
            <h3 className="text-lg font-bold text-slate-900">{consentTarget.title}</h3>
            <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5">
              <li>Stay on this page in fullscreen. Switching tab or window, copying, pasting and right-clicking each give a warning.</li>
              <li>The third warning submits your test. A placement officer reviews what happened, and a person makes the decision.</li>
              {consentTarget.mode === "SECURE" && <li>This placement test counts once. Score 70% or more to add {consentTarget.target_skill} to your skills.</li>}
              <li>If the page closes, open the test again to continue with the time that is left.</li>
            </ul>

            <label className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={webcamOptIn} onChange={(e) => setWebcamOptIn(e.target.checked)} className="mt-0.5" />
              <span>Use my camera to check that I am present. This is optional. The video stays in this browser and is never saved or sent.</span>
            </label>

            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={agreedNotice} onChange={(e) => setAgreedNotice(e.target.checked)} className="mt-0.5" />
              <span>I understand these rules and agree to start.</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConsentTarget(null)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button
                disabled={!agreedNotice || busy}
                onClick={handleStartExam}
                className="px-4 py-2 rounded-xl bg-[var(--verve-primary)] text-white text-xs font-bold disabled:opacity-40"
              >
                {busy ? "Starting…" : "Start in fullscreen"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
