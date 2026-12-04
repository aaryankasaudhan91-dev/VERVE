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
      gain.gain.setValueAtTime(0.14, now + i * 0.16);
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

function formatRiskBadge(riskLevel: string) {
  if (riskLevel === "LOW_RISK" || riskLevel === "CLEAN_LOW_RISK") {
    return "bg-emerald-50 text-[#0F766E] border border-emerald-200";
  }
  if (riskLevel === "LOW_RISK_WARNING" || riskLevel === "ELEVATED_RISK" || riskLevel === "ELEVATED_RISK_WARNING") {
    return "bg-amber-50 text-amber-800 border border-amber-200";
  }
  return "bg-rose-50 text-rose-800 border border-rose-200";
}

export const ExamGuardWorkspace: React.FC<ExamGuardWorkspaceProps> = ({ token, onSkillUpdated, onExamActiveChange }) => {
  const [assessments, setAssessments] = useState<any[]>([]);
  const [myAttempts, setMyAttempts] = useState<any[]>([]);
  const [consentTarget, setConsentTarget] = useState<any | null>(null);
  const [agreedNotice, setAgreedNotice] = useState(false);

  // Pre-start mode options
  const [webcamOptIn, setWebcamOptIn] = useState(false);
  const [accessibleAlt, setAccessibleAlt] = useState(false);
  const [accessibleReason, setAccessibleReason] = useState("Camera unavailable or accessibility accommodation");
  const [practiceTimerEnabled, setPracticeTimerEnabled] = useState(true);
  const [practiceFullscreenOptIn, setPracticeFullscreenOptIn] = useState(false);

  // Active attempt state
  const [attempt, setAttempt] = useState<any | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [markedReview, setMarkedReview] = useState<string[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(900);
  const [strikes, setStrikes] = useState<number>(0);
  const [warningModal, setWarningModal] = useState<{ strike: number; reason: string } | null>(null);
  const [practiceBanner, setPracticeBanner] = useState<string | null>(null);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [resultReport, setResultReport] = useState<any | null>(null);
  const [webcamStatus, setWebcamStatus] = useState<string>("Off");
  const [faceApiSupported, setFaceApiSupported] = useState<boolean>(true);
  const [lastSavedAt, setLastSavedAt] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");

  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const attemptRef = useRef<any | null>(null);
  attemptRef.current = attempt;
  const answersRef = useRef<Record<string, number>>({});
  answersRef.current = answers;
  const lastViolationAtRef = useRef<number>(0);
  const triggerViolationRef = useRef<((eventType: string, reasonText: string, metadata?: Record<string, any>) => void) | null>(null);

  const loadHubData = async () => {
    try {
      const [assRes, attRes] = await Promise.all([
        api.listExamGuardAssessments(token),
        api.listMyExamGuardAttempts(token).catch(() => ({ attempts: [] })),
      ]);
      setAssessments(assRes.assessments || []);
      setMyAttempts(attRes.attempts || []);
    } catch {
      // Ignore transient load error
    }
  };

  useEffect(() => {
    onExamActiveChange?.(Boolean(attempt && !resultReport));
    return () => onExamActiveChange?.(false);
  }, [attempt, resultReport, onExamActiveChange]);

  useEffect(() => {
    loadHubData();
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [token]);

  // Track fullscreen UI state
  useEffect(() => {
    const syncFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", syncFs);
    return () => document.removeEventListener("fullscreenchange", syncFs);
  }, []);

  // Countdown timer (only when timer_enabled / secondsLeft !== null)
  useEffect(() => {
    if (!attempt || resultReport || secondsLeft === null) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          clearInterval(timer);
          handleSubmit("COMPLETED");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [attempt, resultReport, secondsLeft !== null]);

  // Debounced automatic answer saving
  useEffect(() => {
    if (!attempt || resultReport) return;
    const handle = setTimeout(() => {
      api
        .saveExamGuardProgress(token, attempt.attempt_id, answers, markedReview)
        .then((res) => {
          if (res?.timed_out) {
            setResultReport(res);
            streamRef.current?.getTracks().forEach((t) => t.stop());
            if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
            loadHubData();
            return;
          }
          setLastSavedAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
        })
        .catch(() => {});
    }, 550);
    return () => clearTimeout(handle);
  }, [answers, markedReview, attempt, resultReport, token]);

  // Anti-cheating listeners during active attempt
  useEffect(() => {
    if (!attempt || resultReport) return;
    const mode = attempt.assessment?.mode || "SECURE";
    const monitoringEnabled = attempt.assessment?.monitoring_enabled !== false;
    const fullscreenRequired = Boolean(attempt.assessment?.fullscreen_required) && mode === "SECURE";
    if (!monitoringEnabled) {
      return;
    }

    const triggerViolation = async (eventType: string, reasonText: string, metadata: Record<string, any> = {}) => {
      if (!attemptRef.current) return;
      const nowMs = Date.now();
      if (nowMs - lastViolationAtRef.current < 1500) return;
      lastViolationAtRef.current = nowMs;

      if (mode === "PRACTICE") {
        setPracticeBanner(`Practice Notice: ${reasonText} (Non-punitive in Practice Mode.)`);
        api
          .logExamGuardEvent(token, attemptRef.current.attempt_id, "PRACTICE_FOCUS_REMINDER", {
            reason: reasonText,
            mode: "PRACTICE",
            ...metadata,
          })
          .catch(() => {});
        return;
      }

      playExamGuardAlertSound();
      try {
        const res = await api.logExamGuardEvent(token, attemptRef.current.attempt_id, eventType, {
          reason: reasonText,
          mode,
          ...metadata,
        });
        setStrikes(res.strike_count ?? 0);
        if (res.auto_submitted) {
          setWarningModal(null);
          setResultReport(res);
          streamRef.current?.getTracks().forEach((t) => t.stop());
          if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
          loadHubData();
        } else {
          setWarningModal({ strike: res.strike_count, reason: reasonText });
        }
      } catch {
        // Ignore transient network hiccup
      }
    };

    triggerViolationRef.current = triggerViolation;

    const onVisibility = () => {
      if (document.hidden) {
        triggerViolation("TAB_HIDDEN", "Browser tab switch detected via visibilitychange.", { visibility_state: document.visibilityState });
      }
    };
    const onBlur = () => {
      triggerViolation("WINDOW_BLUR", "Assessment window lost focus.", { action: "window_blur" });
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement && fullscreenRequired) {
        triggerViolation("FULLSCREEN_EXIT", "Exited fullscreen during secure assessment.", { action: "fullscreen_exit" });
      }
    };
    const onClipboard = (e: ClipboardEvent) => {
      if (mode === "SECURE") {
        e.preventDefault();
        triggerViolation("CLIPBOARD_BLOCKED", `Clipboard action (${e.type}) is restricted during secure assessments.`, { action: e.type });
      }
    };
    const onContext = (e: MouseEvent) => {
      if (mode === "SECURE") {
        e.preventDefault();
        triggerViolation("CONTEXT_MENU_BLOCKED", "Context menu is disabled during secure assessments.", { action: "contextmenu" });
      }
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      triggerViolation("NAVIGATION_ATTEMPT", "Attempted to leave or reload active assessment.");
      e.preventDefault();
      e.returnValue = "";
    };
    const onNavAttempt = () => {
      triggerViolation("NAVIGATION_ATTEMPT", "Tab navigation away from an active assessment is restricted. Use 'End Test' to exit cleanly.");
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreen);
    if (mode === "SECURE") {
      document.addEventListener("copy", onClipboard);
      document.addEventListener("cut", onClipboard);
      document.addEventListener("paste", onClipboard);
      document.addEventListener("contextmenu", onContext);
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    window.addEventListener("examguard-nav-blocked", onNavAttempt);

    return () => {
      triggerViolationRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreen);
      if (mode === "SECURE") {
        document.removeEventListener("copy", onClipboard);
        document.removeEventListener("cut", onClipboard);
        document.removeEventListener("paste", onClipboard);
        document.removeEventListener("contextmenu", onContext);
      }
      window.removeEventListener("beforeunload", onBeforeUnload);
      window.removeEventListener("examguard-nav-blocked", onNavAttempt);
    };
  }, [attempt, resultReport, token]);

  // Optional Webcam Face Presence & Multiple-Face Monitor (NO emotion recognition or eye-tracking)
  useEffect(() => {
    if (!attempt || resultReport || !streamRef.current) return;
    const video = videoRef.current;
    if (video && video.srcObject !== streamRef.current) {
      video.srcObject = streamRef.current;
      video.play().catch(() => {});
    }

    const detector = "FaceDetector" in window ? new (window as any).FaceDetector({ fastMode: true, maxDetectedFaces: 4 }) : null;
    setFaceApiSupported(Boolean(detector));

    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 24;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    let awayStreak = 0;

    const iv = setInterval(async () => {
      if (!attemptRef.current || !streamRef.current) return;
      const track = streamRef.current.getVideoTracks()[0];
      if (!track || track.readyState === "ended") {
        setWebcamStatus("Disconnected");
        triggerViolationRef.current?.("CAMERA_DISCONNECTED", "Webcam disconnected during assessment.", { action: "camera_ended" });
        return;
      }
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;

      if (detector) {
        try {
          const faces = await detector.detect(v);
          if (faces.length > 1) {
            awayStreak = 0;
            triggerViolationRef.current?.("MULTIPLE_FACES_DETECTED", `Multiple faces (${faces.length}) detected in camera frame — flagged for manual review.`, {
              face_count: faces.length,
            });
            return;
          }
          if (faces.length === 0) {
            awayStreak += 1;
            if (awayStreak >= 2) {
              awayStreak = 0;
              triggerViolationRef.current?.("NO_FACE_DETECTED", "No face detected in camera frame.", { face_count: 0 });
            }
            return;
          }
          awayStreak = 0;
          return;
        } catch {
          // Fall through to simple luminance presence check
        }
      }

      if (!ctx) return;
      ctx.drawImage(v, 0, 0, 32, 24);
      const pixels = ctx.getImageData(6, 4, 20, 16).data;
      let lumaSum = 0;
      const pxCount = pixels.length / 4;
      for (let i = 0; i < pixels.length; i += 4) {
        lumaSum += (pixels[i] + pixels[i + 1] + pixels[i + 2]) / 3;
      }
      const avgLuma = lumaSum / Math.max(1, pxCount);
      if (avgLuma < 10) {
        awayStreak += 1;
        if (awayStreak >= 2) {
          awayStreak = 0;
          triggerViolationRef.current?.("NO_FACE_DETECTED", "Camera feed appears covered or blank (face presence check).", { face_count: 0 });
        }
      } else {
        awayStreak = 0;
      }
    }, 1500);

    return () => clearInterval(iv);
  }, [attempt, resultReport, webcamStatus]);

  const openInstructions = (assessment: any) => {
    setConsentTarget(assessment);
    setAgreedNotice(false);
    setErrorMsg("");
    setAccessibleAlt(false);
    setWebcamOptIn(false); // Never auto-enable webcam without explicit student consent
    setPracticeTimerEnabled(true);
    setPracticeFullscreenOptIn(false);
  };

  const handleStartExam = async () => {
    if (!consentTarget || !agreedNotice) return;
    setErrorMsg("");
    const isPractice = consentTarget.mode === "PRACTICE";
    const wantFullscreen = isPractice ? practiceFullscreenOptIn : Boolean(consentTarget.fullscreen_required);
    if (wantFullscreen && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen().catch(() => {});
    }

    let finalWebcam = false;
    let finalAlt = accessibleAlt;
    let finalReason = accessibleAlt ? accessibleReason : "";

    if (!isPractice && webcamOptIn && !accessibleAlt) {
      if (navigator.mediaDevices?.getUserMedia) {
        try {
          // Video-only (explicitly no microphone/audio access)
          const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          streamRef.current = s;
          finalWebcam = true;
          setWebcamStatus("Active (Local Browser Only)");
        } catch {
          finalWebcam = false;
          finalAlt = true;
          finalReason = "Camera permission denied or hardware unavailable (accessible fallback)";
          setWebcamStatus("Unavailable (Accessible Fallback)");
        }
      } else {
        finalWebcam = false;
        finalAlt = true;
        finalReason = "Browser mediaDevices API unavailable (accessible fallback)";
        setWebcamStatus("Unavailable (Accessible Fallback)");
      }
    } else {
      setWebcamStatus(finalAlt ? "Accessible Non-Webcam Mode" : "Not Enabled");
    }

    try {
      const res = await api.startExamGuardAttempt(token, consentTarget.id, true, finalWebcam, {
        timer_enabled: isPractice ? practiceTimerEnabled : true,
        accessible_alternative_used: finalAlt,
        accessible_alternative_reason: finalReason,
      });
      if (finalAlt && !isPractice && finalReason.includes("unavailable")) {
        api.logExamGuardEvent(token, res.attempt_id, "CAMERA_UNAVAILABLE", { fallback_reason: finalReason }).catch(() => {});
      }
      setAttempt(res);
      setQuestions(res.questions || []);
      setCurrentIdx(0);
      setAnswers({});
      setMarkedReview([]);
      setStrikes(0);
      setPracticeBanner(null);
      setLastSavedAt("");
      setSecondsLeft(res.timer_enabled ? (res.remaining_seconds ?? (res.assessment?.duration_minutes || 15) * 60) : null);
      setResultReport(null);
      setConsentTarget(null);
      setAgreedNotice(false);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to start assessment.");
      streamRef.current?.getTracks().forEach((t) => t.stop());
    }
  };

  const handleResumeAttempt = async (attemptId: string) => {
    try {
      const res = await api.getExamGuardAttempt(token, attemptId);
      if (res.status !== "IN_PROGRESS") {
        setResultReport(res);
        return;
      }
      setAttempt(res);
      setQuestions(res.questions || []);
      setCurrentIdx(0);
      setAnswers(res.answers || {});
      setMarkedReview(res.marked_review || []);
      setStrikes(res.strike_count || 0);
      setSecondsLeft(res.timer_enabled ? (res.remaining_seconds ?? 60) : null);
      setResultReport(null);
      setWebcamStatus("Not Enabled");
    } catch (err: any) {
      setErrorMsg(err?.message || "Unable to resume attempt.");
    }
  };

  const handleSubmit = async (exitType: "COMPLETED" | "VOLUNTARY_EXIT") => {
    if (!attemptRef.current) return;
    try {
      const res = await api.submitExamGuardAttempt(token, attemptRef.current.attempt_id, answersRef.current, exitType);
      setResultReport(res);
      setShowEndConfirm(false);
      setShowSubmitConfirm(false);
      setWarningModal(null);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (res.skill_synced && onSkillUpdated) onSkillUpdated();
      loadHubData();
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to submit assessment.");
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  if (resultReport) {
    const diffEntries = Object.entries(resultReport.difficulty_breakdown || {});
    const freqEntries = Object.entries(resultReport.event_frequency || {});
    return (
      <div className="spatial-card p-6 max-w-4xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs font-bold uppercase text-[#0F766E]">VERVE ExamGuard · Result & Performance Report</div>
            <h3 className="text-xl font-bold text-slate-900">{resultReport.assessment_title || "Assessment Report"}</h3>
            <p className="text-xs text-slate-500">
              Mode: <strong>{resultReport.mode}</strong> · Status: <strong>{resultReport.status}</strong> · Time Spent:{" "}
              <strong>{resultReport.duration_seconds_used ?? 0}s</strong>
            </p>
          </div>
          <span className={`px-3 py-1 rounded-full text-xs font-bold ${formatRiskBadge(resultReport.risk_level)}`}>
            {resultReport.risk_level}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Score</div>
            <div className="text-2xl font-bold text-[#0F766E]">{resultReport.score_pct}%</div>
            <div className="text-[11px] text-slate-500">
              {resultReport.correct_count ?? 0} / {resultReport.total_questions ?? 0} correct
            </div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Result</div>
            <div className={`text-lg font-bold mt-1 ${resultReport.passed ? "text-[#0F766E]" : "text-amber-700"}`}>
              {resultReport.passed ? "Passed Benchmark" : "Below Benchmark"}
            </div>
            <div className="text-[11px] text-slate-500">Target: {resultReport.passing_score_pct ?? 70}%</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Logged Events</div>
            <div className="text-2xl font-bold text-slate-900">{resultReport.total_warnings ?? resultReport.strike_count ?? 0}</div>
            <div className="text-[11px] text-slate-500">Advisory signal only</div>
          </div>
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-semibold uppercase text-slate-500">Skill Profile Integration</div>
            <div className="text-sm font-bold text-[#4338CA] mt-1">
              {resultReport.skill_synced
                ? "Verified & Synced"
                : resultReport.skill_sync_pending_review
                ? "Pending Human Review"
                : resultReport.mode === "PRACTICE"
                ? "Practice Mode (Unscored)"
                : "Not Synced"}
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="font-bold text-slate-800">Integrity & Fairness Summary</div>
          <p className="text-slate-600">{resultReport.risk_summary}</p>
          {freqEntries.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {freqEntries.map(([evt, cnt]) => (
                <span key={evt} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-700">
                  {evt}: {String(cnt)}
                </span>
              ))}
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            Fairness Guarantee: Automated integrity indicators never automatically penalize or label a candidate. Any elevated flags undergo authorized human review.
          </p>
        </div>

        {diffEntries.length > 0 && (
          <div className="space-y-2">
            <h4 className="font-bold text-sm text-slate-900">Performance by Difficulty</h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {diffEntries.map(([diff, st]: [string, any]) => (
                <div key={diff} className="p-3 rounded-xl border border-slate-200 bg-white text-xs flex justify-between">
                  <span className="font-bold text-slate-800">{diff}</span>
                  <span className="text-[#0F766E] font-semibold">
                    {st.correct} / {st.total} ({Math.round((100 * st.correct) / Math.max(1, st.total))}%)
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {(resultReport.explanations || []).length > 0 && (
          <div className="space-y-2 pt-1">
            <h4 className="font-bold text-sm text-slate-900">Immediate Practice Answer Explanations</h4>
            {resultReport.explanations.map((ex: any, i: number) => (
              <div key={i} className="p-3.5 rounded-xl border border-slate-200 bg-white text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900">{ex.prompt}</span>
                  <span className={`px-2 py-0.5 rounded-full font-bold shrink-0 ${ex.is_correct ? "bg-emerald-50 text-[#0F766E]" : "bg-rose-50 text-rose-700"}`}>
                    {ex.is_correct ? "Correct" : "Needs Review"}
                  </span>
                </div>
                <div className="text-slate-600">
                  Your Answer: <strong>{ex.selected_option}</strong> · Correct Answer: <strong className="text-[#0F766E]">{ex.correct_option}</strong>
                </div>
                <div className="text-slate-600">{ex.explanation}</div>
              </div>
            ))}
          </div>
        )}

        <button
          onClick={() => {
            setAttempt(null);
            setResultReport(null);
          }}
          className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
        >
          Back to ExamGuard Hub
        </button>
      </div>
    );
  }

  if (attempt) {
    const q = questions[currentIdx];
    const isMarked = q && markedReview.includes(q.id);
    const isPractice = attempt.assessment?.mode === "PRACTICE";
    const monitoringOn = attempt.assessment?.monitoring_enabled !== false;
    const answeredCount = Object.keys(answers).length;

    return (
      <div className={`space-y-4 ${isPractice ? "" : "select-none"}`}>
        {/* Top ExamGuard Status Bar */}
        <div className="spatial-card p-4 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[#0F766E] text-xs font-bold">
              ExamGuard · {attempt.assessment?.mode} {!monitoringOn ? "(Monitoring Off)" : ""}
            </span>
            {!isPractice && monitoringOn && (
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${strikes === 0 ? "bg-slate-100 text-slate-700" : "bg-rose-100 text-rose-800"}`}>
                Warnings: {strikes} / 3
              </span>
            )}
            <span className="text-xs text-slate-500">Camera: {webcamStatus}</span>
            {streamRef.current && (
              <video ref={videoRef} autoPlay playsInline muted className="w-16 h-10 rounded-lg object-cover border border-emerald-300 bg-slate-900" />
            )}
            {lastSavedAt && <span className="text-[11px] text-emerald-700 font-medium">Auto-saved {lastSavedAt}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isFullscreen && (
              <button
                onClick={() => document.documentElement.requestFullscreen?.().catch(() => {})}
                className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Enter Fullscreen
              </button>
            )}
            <span className="font-mono text-sm font-bold text-slate-900 px-3 py-1 rounded-lg bg-slate-100">
              {secondsLeft !== null ? formatTime(secondsLeft) : "Untimed Practice"}
            </span>
            <button onClick={() => setShowEndConfirm(true)} className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-bold hover:bg-rose-50">
              End Test
            </button>
            <button onClick={() => setShowSubmitConfirm(true)} className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold hover:bg-emerald-800">
              Submit Test
            </button>
          </div>
        </div>

        {practiceBanner && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
            <span>{practiceBanner}</span>
            <button onClick={() => setPracticeBanner(null)} className="font-bold underline">Dismiss</button>
          </div>
        )}

        {streamRef.current && !faceApiSupported && (
          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600">
            Note: Your browser does not expose the native <code>FaceDetector</code> API; camera monitoring is running in basic frame-presence mode only (multi-face detection unavailable on this browser).
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Question Palette */}
          <div className="lg:col-span-3 spatial-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase text-slate-500">Question Navigation</div>
              <span className="text-xs font-semibold text-[#0F766E]">
                {answeredCount}/{questions.length}
              </span>
            </div>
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
            <div className="text-[11px] text-slate-500 space-y-1 pt-2 border-t border-slate-100">
              <div>Questions & answer options are randomized per attempt.</div>
            </div>
          </div>

          {/* Active Question Workspace */}
          {q && (
            <div className="lg:col-span-9 spatial-card p-6 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500">
                  Question {currentIdx + 1} of {questions.length} · {q.difficulty}
                </span>
                <button
                  onClick={() => setMarkedReview((prev) => (isMarked ? prev.filter((id) => id !== q.id) : [...prev, q.id]))}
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

        {/* Secure Mode Warning Modal */}
        {warningModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-amber-500">
              <div className="text-xs font-bold uppercase text-amber-700">ExamGuard Integrity Notice · Warning {warningModal.strike} of 3</div>
              <h3 className="text-lg font-bold text-slate-900">Focus / Environment Event Recorded</h3>
              <p className="text-sm text-slate-700">{warningModal.reason}</p>
              <div className="p-3 rounded-xl bg-amber-50 text-amber-900 text-xs font-semibold">
                {3 - warningModal.strike} {3 - warningModal.strike === 1 ? "warning remaining" : "warnings remaining"} before automatic test submission & human review triage. This event is reviewed by an authorized officer and is not an automatic penalty.
              </div>
              <button
                onClick={async () => {
                  if (attempt.assessment?.fullscreen_required && document.documentElement.requestFullscreen) {
                    await document.documentElement.requestFullscreen().catch(() => {});
                  }
                  setWarningModal(null);
                }}
                className="w-full py-2.5 rounded-xl bg-[#0F766E] text-white text-sm font-bold"
              >
                Acknowledge & Resume Assessment
              </button>
            </div>
          </div>
        )}

        {/* Voluntary Early Exit Confirmation */}
        {showEndConfirm && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
              <h3 className="text-lg font-bold text-slate-900">End Assessment Early?</h3>
              <p className="text-sm text-slate-600">
                Ending early submits your saved answers as <code>VOLUNTARY_EXIT</code>. Unfinished secure assessments do not sync to your Verified Skill Graph.
              </p>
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
              <h3 className="text-lg font-bold text-slate-900">Confirm Assessment Submission</h3>
              <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>Answered: <strong>{answeredCount}</strong> of <strong>{questions.length}</strong></div>
                <div>Unanswered: <strong>{questions.length - answeredCount}</strong></div>
                <div>Marked for Review: <strong>{markedReview.length}</strong></div>
              </div>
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
    <div className="space-y-5">
      <div className="spatial-card p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">VERVE ExamGuard — Practice & Secure Placement Assessments</h3>
          <p className="text-sm text-slate-500">
            Practice freely with non-punitive coaching, or complete secure placement assessments integrated with your Verified Skill Graph.
          </p>
        </div>
        <span className="px-3 py-1 rounded-full bg-emerald-50 text-[#0F766E] text-xs font-bold border border-emerald-200">
          Privacy-First · Human-Reviewed
        </span>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg("")} className="font-bold underline">Dismiss</button>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assessments.map((a) => (
          <div key={a.id} className="spatial-card p-5 space-y-3 flex flex-col justify-between">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${a.mode === "SECURE" ? "bg-indigo-50 text-[#4338CA] border border-indigo-200" : "bg-emerald-50 text-[#0F766E] border border-emerald-200"}`}>
                  {a.mode} MODE
                </span>
                <span className="text-xs text-slate-500">
                  {a.duration_minutes} mins · {a.question_count} Qs
                </span>
              </div>
              <h4 className="font-bold text-base text-slate-900">{a.title}</h4>
              <p className="text-xs text-slate-600">
                Target Skill: <strong>{a.target_skill}</strong> · Difficulty: <strong>{a.difficulty}</strong> · Pass: <strong>{a.passing_score_pct ?? 70}%</strong>
              </p>
              <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-500">
                <span>{a.monitoring_enabled === false ? "Monitoring Off" : a.mode === "PRACTICE" ? "Non-Punitive Focus Hints" : "Tab/Focus Monitoring"}</span>
                <span>·</span>
                <span>{a.fullscreen_required && a.mode === "SECURE" ? "Fullscreen Required" : "Fullscreen Optional"}</span>
              </div>
            </div>
            <button
              onClick={() => openInstructions(a)}
              className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold hover:bg-emerald-800"
            >
              Read Instructions & Start →
            </button>
          </div>
        ))}
      </div>

      {/* Student Past Attempts & Performance History */}
      {myAttempts.length > 0 && (
        <div className="spatial-card p-5 space-y-3">
          <h4 className="font-bold text-base text-slate-900">My Assessment Attempts & Reports ({myAttempts.length})</h4>
          <div className="space-y-2">
            {myAttempts.map((att) => (
              <div key={att.id} className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <div className="font-bold text-slate-900">{att.assessment_title}</div>
                  <div className="text-slate-500">
                    {att.mode} · Status: <strong>{att.status}</strong> · Score: <strong>{att.score_pct ?? "--"}%</strong> · Warnings: {att.strike_count}
                    {att.risk_level ? ` · ${att.risk_level}` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {att.status === "IN_PROGRESS" ? (
                    <button onClick={() => handleResumeAttempt(att.id)} className="px-3 py-1.5 rounded-lg bg-[#2563EB] text-white font-semibold">
                      Resume Attempt
                    </button>
                  ) : (
                    <span className={`px-2.5 py-1 rounded-full font-bold ${formatRiskBadge(att.risk_level || "LOW_RISK")}`}>
                      {att.review_status || "COMPLETED"}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Pre-Start Instructions, Consent & Accessible Alternative Modal */}
      {consentTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-[#0F766E]">
                Instructions & Integrity Disclosure · {consentTarget.mode} MODE
              </span>
              <span className="text-xs text-slate-500">{consentTarget.duration_minutes} mins · {consentTarget.question_count} Qs</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900">{consentTarget.title}</h3>
            {consentTarget.instructions && <p className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">{consentTarget.instructions}</p>}

            <div className="space-y-2 text-xs text-slate-700">
              <div className="font-bold text-slate-900">What is Monitored & Limitations:</div>
              <ul className="list-disc pl-5 space-y-1">
                {consentTarget.mode === "PRACTICE" ? (
                  <>
                    <li><strong>Flexible Practice:</strong> Non-punitive focus reminders only; never terminates your attempt.</li>
                    <li><strong>Immediate Learning:</strong> Randomized questions/options with full answer explanations right after submission.</li>
                  </>
                ) : (
                  <>
                    <li><strong>Browser Focus & Fullscreen:</strong> Tab switches (<code>visibilitychange</code>), window blur, fullscreen exits, and copy/cut/paste/context-menu events are logged.</li>
                    <li><strong>Human-Reviewed Risk Triage:</strong> Up to 3 warnings trigger automatic submission for human review—never an automated accusation or rejection.</li>
                  </>
                )}
                <li>
                  <strong>Honest Limitations & Privacy:</strong> Browser monitoring cannot prevent all forms of external cheating (e.g., separate devices). ExamGuard never accesses your microphone, never records or uploads video, and never uses emotion recognition or eye-movement tracking. Monitoring logs are retained for {consentTarget.retention_days ?? 90} days.
                </li>
              </ul>
            </div>

            {consentTarget.mode === "PRACTICE" ? (
              <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs text-slate-800">
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input type="checkbox" checked={practiceTimerEnabled} onChange={(e) => setPracticeTimerEnabled(e.target.checked)} />
                  Enable {consentTarget.duration_minutes}-minute countdown timer (uncheck for untimed practice)
                </label>
                <label className="flex items-center gap-2 cursor-pointer font-semibold">
                  <input type="checkbox" checked={practiceFullscreenOptIn} onChange={(e) => setPracticeFullscreenOptIn(e.target.checked)} />
                  Enter fullscreen mode (optional in Practice Mode)
                </label>
              </div>
            ) : (
              <div className="space-y-2">
                <label className="flex items-start gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={webcamOptIn}
                    disabled={accessibleAlt}
                    onChange={(e) => setWebcamOptIn(e.target.checked)}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Optional Webcam Face Presence & Multiple-Face Check (Informed Consent):</strong> Runs locally in your browser using video only (no audio, no recording, no upload).
                  </span>
                </label>

                <label className="flex items-start gap-2 p-3 rounded-xl bg-indigo-50/60 border border-indigo-200 text-xs text-indigo-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={accessibleAlt}
                    onChange={(e) => {
                      setAccessibleAlt(e.target.checked);
                      if (e.target.checked) setWebcamOptIn(false);
                    }}
                    className="mt-0.5"
                  />
                  <span>
                    <strong>Accessible Non-Webcam Alternative:</strong> Camera unavailable, unsuitable, or accessibility accommodation needed (proceed without webcam without penalty).
                  </span>
                </label>

                {accessibleAlt && (
                  <input
                    value={accessibleReason}
                    onChange={(e) => setAccessibleReason(e.target.value)}
                    placeholder="Optional accommodation note (e.g., No webcam available)"
                    className="w-full px-3 py-2 rounded-lg border border-indigo-200 text-xs"
                  />
                )}
              </div>
            )}

            <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input type="checkbox" checked={agreedNotice} onChange={(e) => setAgreedNotice(e.target.checked)} className="mt-0.5" />
              <span>I have read the instructions, monitoring disclosures, and privacy notice, and consent to begin.</span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button onClick={() => setConsentTarget(null)} className="px-4 py-2 rounded-lg border text-xs font-semibold">Cancel</button>
              <button
                disabled={!agreedNotice}
                onClick={handleStartExam}
                className="px-4 py-2 rounded-xl bg-[#0F766E] text-white text-xs font-bold disabled:opacity-40"
              >
                {consentTarget.mode === "SECURE" && consentTarget.fullscreen_required ? "Agree & Enter Fullscreen to Start" : "Agree & Start Assessment"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
