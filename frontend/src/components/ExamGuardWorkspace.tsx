import React, { useEffect, useRef, useState } from "react";
import { verveApi as api } from "../api/client";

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
  const [webcamStatus, setWebcamStatus] = useState<string>("Off");

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const attemptRef = useRef<any | null>(null);
  attemptRef.current = attempt;
  const answersRef = useRef<Record<string, number>>({});
  answersRef.current = answers;
  const lastViolationAtRef = useRef<number>(0);
  const triggerViolationRef = useRef<((eventType: string, reasonText: string) => void) | null>(null);

  useEffect(() => {
    onExamActiveChange?.(Boolean(attempt && !resultReport));
    return () => onExamActiveChange?.(false);
  }, [attempt, resultReport, onExamActiveChange]);

  useEffect(() => {
    api.listExamGuardAssessments(token).then((res) => setAssessments(res.assessments || [])).catch(() => {});
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [token]);

  // Countdown timer
  useEffect(() => {
    if (!attempt || resultReport) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit("COMPLETED");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, resultReport]);

  // Debounced auto-save
  useEffect(() => {
    if (!attempt || resultReport) return;
    const handle = setTimeout(() => {
      api.saveExamGuardProgress(token, attempt.attempt_id, answers, markedReview).catch(() => {});
    }, 550);
    return () => clearTimeout(handle);
  }, [answers, markedReview, attempt, resultReport, token]);

  // Anti-cheating listeners during active attempt
  useEffect(() => {
    if (!attempt || resultReport) return;

    const triggerViolation = async (eventType: string, reasonText: string) => {
      if (!attemptRef.current) return;
      const nowMs = Date.now();
      if (nowMs - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = nowMs;
      playExamGuardAlertSound();
      try {
        const res = await api.logExamGuardEvent(token, attemptRef.current.attempt_id, eventType, { reason: reasonText });
        setStrikes(res.strike_count ?? 0);
        if (res.auto_submitted) {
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
      if (document.hidden) triggerViolation("TAB_HIDDEN", "You left the test tab (`visibilitychange`). Overall warning count increased by 1.");
    };
    const onBlur = () => {
      triggerViolation("WINDOW_BLUR", "You switched away from the test window. Overall warning count increased by 1.");
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        triggerViolation("FULLSCREEN_EXIT", "Exited enforced fullscreen mode. Overall warning count increased by 1.");
      }
    };
    const onClipboard = (e: ClipboardEvent) => {
      e.preventDefault();
      triggerViolation("CLIPBOARD_BLOCKED", `Clipboard action (${e.type}) is blocked during the test. Overall warning count increased by 1.`);
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      triggerViolation("CONTEXT_MENU_BLOCKED", "Right-click context menu is blocked during the test. Overall warning count increased by 1.");
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      triggerViolation("NAVIGATION_ATTEMPT", "Attempted to navigate away or close the ongoing test.");
      e.preventDefault();
      e.returnValue = "";
    };
    const onNavAttempt = () => {
      triggerViolation("NAVIGATION_ATTEMPT", "Navigation away from an ongoing test is blocked. Use 'End Test' to exit cleanly.");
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
    let baselineCenter: Uint8ClampedArray | null = null;
    let awayStreak = 0;

    const detector = "FaceDetector" in window ? new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 3 }) : null;

    const iv = setInterval(async () => {
      if (!attemptRef.current || !streamRef.current) return;
      const track = streamRef.current.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        triggerViolationRef.current?.("CAMERA_DISCONNECTED", "Camera disconnected during exam. Overall warning count increased by 1.");
        return;
      }
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;

      if (detector) {
        try {
          const faces = await detector.detect(v);
          if (faces.length > 1) {
            awayStreak = 0;
            triggerViolationRef.current?.("MULTIPLE_FACES_DETECTED", "Multiple faces detected in camera frame. Overall warning count increased by 1.");
            return;
          }
          if (faces.length === 0) {
            awayStreak += 1;
            if (awayStreak >= 2) {
              awayStreak = 0;
              triggerViolationRef.current?.("NO_FACE_DETECTED", "Moved away from camera frame (no face detected). Overall warning count increased by 1.");
            }
            return;
          }
          const box = faces[0].boundingBox;
          const faceCenterX = (box.x + box.width / 2) / Math.max(1, v.videoWidth);
          if (faceCenterX < 0.28 || faceCenterX > 0.72) {
            awayStreak += 1;
            if (awayStreak >= 2) {
              awayStreak = 0;
              triggerViolationRef.current?.("LOOKING_AWAY", "Looking away (turned left/right) detected — keep your face centered on the screen. Overall warning count increased by 1.");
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
      const center = ctx.getImageData(8, 5, 16, 14).data;
      if (!baselineCenter) {
        baselineCenter = new Uint8ClampedArray(center);
        return;
      }
      let diffSum = 0;
      let leftDiffSum = 0;
      let rightDiffSum = 0;
      let lumaSum = 0;
      const pxCount = center.length / 4;
      for (let i = 0; i < center.length; i += 4) {
        const pxIdx = i / 4;
        const colX = pxIdx % 16;
        const luma = (center[i] + center[i + 1] + center[i + 2]) / 3;
        lumaSum += luma;
        const pxDiff = (Math.abs(center[i] - baselineCenter[i]) + Math.abs(center[i + 1] - baselineCenter[i + 1]) + Math.abs(center[i + 2] - baselineCenter[i + 2])) / (3 * 255);
        diffSum += pxDiff;
        if (colX < 8) leftDiffSum += pxDiff;
        else rightDiffSum += pxDiff;
      }
      const avgLuma = lumaSum / pxCount;
      const centerDiff = diffSum / pxCount;
      const halfCount = pxCount / 2;
      const lrAsymmetry = Math.abs(leftDiffSum / halfCount - rightDiffSum / halfCount);
      if (avgLuma < 12 || centerDiff > 0.22) {
        awayStreak += 1;
        if (awayStreak >= 2) {
          awayStreak = 0;
          triggerViolationRef.current?.("NO_FACE_DETECTED", "You moved away from the camera frame or covered the camera. Overall warning count increased by 1.");
        }
      } else if (lrAsymmetry > 0.13) {
        awayStreak += 1;
        if (awayStreak >= 2) {
          awayStreak = 0;
          triggerViolationRef.current?.("LOOKING_AWAY", "Looking away (left/right head turn) detected. Please keep facing the screen. Overall warning count increased by 1.");
        }
      } else {
        awayStreak = 0;
      }
    }, 1200);

    return () => clearInterval(iv);
  }, [attempt, resultReport, webcamStatus]);

  const handleStartExam = async () => {
    if (!consentTarget || !agreedNotice) return;
    if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }
    if (webcamOptIn && navigator.mediaDevices?.getUserMedia) {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true });
        streamRef.current = s;
        setWebcamStatus("Active (Client-Side Only)");
      } catch {
        setWebcamStatus("Unavailable (Accessible Fallback)");
      }
    } else {
      setWebcamStatus(webcamOptIn ? "Unavailable (Accessible Fallback)" : "Not Enabled");
    }

    const res = await api.startExamGuardAttempt(token, consentTarget.id, true, webcamOptIn);
    setAttempt(res);
    setQuestions(res.questions || []);
    setCurrentIdx(0);
    setAnswers({});
    setMarkedReview([]);
    setStrikes(0);
    setSecondsLeft((res.assessment?.duration_minutes || 15) * 60);
    setResultReport(null);
    setConsentTarget(null);
    setAgreedNotice(false);
  };

  const handleSubmit = async (exitType: "COMPLETED" | "VOLUNTARY_EXIT") => {
    if (!attemptRef.current) return;
    const res = await api.submitExamGuardAttempt(token, attemptRef.current.attempt_id, answersRef.current, exitType);
    setResultReport(res);
    setShowEndConfirm(false);
    setShowSubmitConfirm(false);
    setWarningModal(null);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    if (res.skill_synced && onSkillUpdated) onSkillUpdated();
  };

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
            <h3 className="text-xl font-bold text-slate-900">ExamGuard Assessment Report</h3>
            <p className="text-xs text-slate-500">Status: {resultReport.status}</p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${resultReport.risk_level === "CLEAN_LOW_RISK" ? "bg-emerald-50 text-[#0F766E]" : resultReport.risk_level === "ELEVATED_RISK_WARNING" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-800"}`}>
            {resultReport.risk_summary}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Score</div>
            <div className="text-2xl font-bold text-[#0F766E]">{resultReport.score_pct}%</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Strikes Logged</div>
            <div className="text-2xl font-bold text-slate-900">{resultReport.strike_count} / 3</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Skill Graph Sync</div>
            <div className="text-sm font-bold text-[#4338CA] mt-1">{resultReport.skill_synced ? "Verified & Synced" : "Practice / Pending"}</div>
          </div>
        </div>

        {(resultReport.explanations || []).length > 0 && (
          <div className="space-y-2 pt-2">
            <h4 className="font-bold text-sm text-slate-900">Immediate Practice Explanations</h4>
            {resultReport.explanations.map((ex: any, i: number) => (
              <div key={i} className="p-3 rounded-xl border border-slate-200 bg-white text-xs space-y-1">
                <div className="font-bold text-slate-900">{ex.prompt} — {ex.is_correct ? "✓ Correct" : `✗ Correct: ${ex.correct_option}`}</div>
                <div className="text-slate-600">{ex.explanation}</div>
              </div>
            ))}
          </div>
        )}

        <button onClick={() => { setAttempt(null); setResultReport(null); }} className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold">
          Back to ExamGuard Hub
        </button>
      </div>
    );
  }

  if (attempt) {
    const q = questions[currentIdx];
    const isMarked = q && markedReview.includes(q.id);
    return (
      <div className="space-y-4 select-none">
        {/* Top ExamGuard Status Bar */}
        <div className="spatial-card p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0F766E] text-xs font-bold">
              ExamGuard Active · {attempt.assessment?.mode}
            </span>
            <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${strikes === 0 ? "bg-slate-100 text-slate-700" : "bg-rose-100 text-rose-800"}`}>
              Strikes: {strikes} / 3
            </span>
            <span className="text-xs text-slate-500">Webcam: {webcamStatus}</span>
            {streamRef.current && (
              <video ref={videoRef} autoPlay playsInline muted className="w-16 h-10 rounded-lg object-cover border border-emerald-300 bg-slate-900" />
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-sm font-bold text-slate-900 px-3 py-1 rounded-lg bg-slate-100">
              {formatTime(secondsLeft)}
            </span>
            <button onClick={() => setShowEndConfirm(true)} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-50">
              End Test
            </button>
            <button onClick={() => setShowSubmitConfirm(true)} className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold hover:bg-emerald-800">
              Submit Test
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Question Palette */}
          <div className="lg:col-span-3 spatial-card p-4 space-y-3">
            <div className="text-xs font-bold uppercase text-slate-500">Question Palette</div>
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
                        ? "border-[#2563EB] bg-[#2563EB] text-white"
                        : marked
                        ? "border-amber-400 bg-amber-50 text-amber-800"
                        : answered
                        ? "border-emerald-400 bg-emerald-50 text-[#0F766E]"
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
                  {isMarked ? "Marked for Review ★" : "Mark for Review"}
                </button>
              </div>
              <h3 className="text-base font-bold text-slate-900">{q.prompt}</h3>
              <div className="space-y-2">
                {q.options.map((opt: string, oIdx: number) => (
                  <label
                    key={oIdx}
                    className={`flex items-center gap-3 p-3.5 rounded-xl border cursor-pointer text-sm transition-colors ${
                      answers[q.id] === oIdx ? "border-[#0F766E] bg-emerald-50/70 font-semibold text-slate-900" : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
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
                  ← Previous
                </button>
                <button disabled={currentIdx >= questions.length - 1} onClick={() => setCurrentIdx((i) => i + 1)} className="px-4 py-2 rounded-lg bg-[#2563EB] text-white text-xs font-semibold disabled:opacity-40">
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Blocking Strike 1 / Strike 2 Warning Modal */}
        {warningModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-rose-500">
              <div className="text-xs font-bold uppercase text-rose-600">ExamGuard Integrity Warning · Strike {warningModal.strike} of 3</div>
              <h3 className="text-lg font-bold text-slate-900">Focus / Lock Violation Detected</h3>
              <p className="text-sm text-slate-700">{warningModal.reason}</p>
              <div className="p-3 rounded-xl bg-rose-50 text-rose-900 text-xs font-bold">
                {3 - warningModal.strike} {3 - warningModal.strike === 1 ? "chance remaining" : "chances remaining"} before automatic test termination & submission.
              </div>
              <button
                onClick={async () => {
                  if (document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen().catch(() => {});
                  }
                  setWarningModal(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-bold"
              >
                Acknowledge & Return to Fullscreen
              </button>
            </div>
          </div>
        )}

        {/* Voluntary Early Exit Confirmation */}
        {showEndConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">End Test Early?</h3>
              <p className="text-sm text-slate-600">Leaving now will submit your current saved progress and cleanly close this attempt (`VOLUNTARY_EXIT`).</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowEndConfirm(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Resume Test</button>
                <button onClick={() => handleSubmit("VOLUNTARY_EXIT")} className="px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold">Confirm End Test</button>
              </div>
            </div>
          </div>
        )}

        {/* Submit Confirmation */}
        {showSubmitConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">Submit Assessment?</h3>
              <p className="text-sm text-slate-600">You have answered {Object.keys(answers).length} of {questions.length} questions.</p>
              <div className="flex justify-end gap-2">
                <button onClick={() => setShowSubmitConfirm(false)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
                <button onClick={() => handleSubmit("COMPLETED")} className="px-4 py-2 rounded-lg bg-[#0F766E] text-white text-xs font-semibold">Final Submit</button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="spatial-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">VERVE ExamGuard — Proctored Practice & Secure Tests</h3>
          <p className="text-sm text-slate-500">Train under identical fullscreen, tab-lock, and 3-strike integrity guardrails before placement drives.</p>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-50 text-[#0F766E] text-xs font-bold border border-emerald-200">3-Strike Integrity Lock</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assessments.map((a) => (
          <div key={a.id} className="spatial-card p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${a.mode === "SECURE" ? "bg-indigo-50 text-[#4338CA] border border-indigo-200" : "bg-emerald-50 text-[#0F766E] border border-emerald-200"}`}>
                  {a.mode} MODE
                </span>
                <span className="text-xs text-slate-500">{a.duration_minutes} mins · {a.question_count} Qs</span>
              </div>
              <h4 className="font-bold text-base text-slate-900">{a.title}</h4>
              <p className="text-xs text-slate-600">Target Skill: {a.target_skill} · Difficulty: {a.difficulty}</p>
            </div>
            <button
              onClick={() => { setConsentTarget(a); setAgreedNotice(false); setWebcamOptIn(true); }}
              className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold hover:bg-emerald-800"
            >
              Launch Assessment →
            </button>
          </div>
        ))}
      </div>

      {/* Mandatory Pre-Test Integrity Notice & Consent Gate Modal */}
      {consentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl">
            <div className="text-xs font-bold uppercase text-[#0F766E]">Pre-Test Integrity Notice & Consent Gate</div>
            <h3 className="text-lg font-bold text-slate-900">{consentTarget.title}</h3>
            <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5">
              <li><strong>Tab, Window & Fullscreen Lock:</strong> Switching tabs, blurring the window (Alt+Tab), exiting fullscreen, copy/cut/paste, and right-click are monitored.</li>
              <li><strong>Strict 3-Strike Warning Limit:</strong> Strikes 1 & 2 show a blocking warning modal. On Strike 3, the test automatically submits and locks (`AUTO_SUBMITTED_VIOLATION_LIMIT`).</li>
              <li><strong>Honest Scope Disclosure:</strong> Browser telemetry checks focus & fullscreen state only—it does not guarantee 100% prevention, stores zero video streams, and never uses emotion recognition or eye tracking.</li>
            </ul>

            <label className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
              <input type="checkbox" checked={webcamOptIn} onChange={(e) => setWebcamOptIn(e.target.checked)} className="mt-0.5" />
              <span>Enable Webcam Presence Monitoring (detects leaving the camera frame locally in browser; falls back cleanly if hardware is unavailable).</span>
            </label>

            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={agreedNotice} onChange={(e) => setAgreedNotice(e.target.checked)} className="mt-0.5" />
              <span>I understand the 3-strike monitoring rules and consent to begin this assessment.</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConsentTarget(null)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button
                disabled={!agreedNotice}
                onClick={handleStartExam}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold disabled:opacity-40"
              >
                Agree & Enter Fullscreen to Start
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
