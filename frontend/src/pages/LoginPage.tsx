import React from "react";
import { MOCK_DEV_PASSWORD, PortalRoute, USER_ROLES } from "../types";

interface LoginPageProps {
  selectedRole: string;
  setSelectedRole: (role: string) => void;
  email: string;
  setEmail: (email: string) => void;
  password: string;
  setPassword: (pw: string) => void;
  mfaChallenge: string | null;
  setMfaChallenge: (val: string | null) => void;
  otpCode: string;
  setOtpCode: (val: string) => void;
  forgotMode: boolean;
  setForgotMode: (val: boolean) => void;
  authMsg: string;
  setAuthMsg: (val: string) => void;
  authErr: string;
  setAuthErr: (val: string) => void;
  onLogin: (e: React.FormEvent) => void;
  onMfaVerify: (e: React.FormEvent) => void;
  onForgotSubmit: (email: string) => Promise<void>;
  onNavigate: (route: PortalRoute) => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  selectedRole,
  setSelectedRole,
  email,
  setEmail,
  password,
  setPassword,
  mfaChallenge,
  setMfaChallenge,
  otpCode,
  setOtpCode,
  forgotMode,
  setForgotMode,
  authMsg,
  authErr,
  setAuthErr,
  onLogin,
  onMfaVerify,
  onForgotSubmit,
  onNavigate
}) => {
  const activeRole = USER_ROLES.find((r) => r.role === selectedRole) || USER_ROLES[0];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 w-full flex-1 flex flex-col justify-center space-y-6">
      {/* Top Horizontal 6-Role Morphing Selector */}
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--verve-surface)] border border-[var(--verve-border)] font-mono text-[11px] font-bold">
          <span className={`w-2 h-2 rounded-full ${activeRole.dot}`} />
          <span>SELECT WORKSPACE IDENTITY</span>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {USER_ROLES.map((item) => {
            const active = selectedRole === item.role;
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => {
                  setSelectedRole(item.role);
                  setEmail(item.email);
                  setMfaChallenge(null);
                  setAuthErr("");
                }}
                className={`px-3.5 py-2 rounded-full text-xs font-headline font-bold border transition-all flex items-center gap-2 ${
                  active
                    ? `bg-gradient-to-r ${item.accent} text-white border-transparent shadow-lg scale-105`
                    : "bg-[var(--verve-surface)] border-[var(--verve-border)] hover:border-cyan-400/60"
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${active ? "bg-white" : item.dot}`} />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Centered Floating Neon Portal Card */}
      <div className="prism-neon-card p-7 sm:p-10 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--verve-border)] pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white p-1.5 border border-cyan-500/40 shadow-md shrink-0">
              <img src="/verve-logo.svg" alt="VERVE" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-widest font-bold prism-gradient-text">
                {forgotMode ? "Password Recovery" : mfaChallenge ? "Step 2 • 6-Digit MFA" : `${activeRole.label} Portal`}
              </div>
              <h1 className="font-headline font-bold text-2xl">
                {forgotMode ? "Reset Your Password" : mfaChallenge ? "Verify Security Code" : "Sign In to VERVE"}
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setEmail(activeRole.email);
              setPassword(MOCK_DEV_PASSWORD);
              setAuthErr("");
            }}
            className="sharp-btn px-3.5 py-2 bg-[var(--verve-surface-elevated)] text-xs font-mono font-bold hover:border-cyan-400"
          >
            ⚡ Quick-Fill {activeRole.label}
          </button>
        </div>

        {/* Role Context Hint Strip */}
        <div className="p-3.5 rounded-2xl bg-[var(--verve-surface-elevated)] border border-[var(--verve-border)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="text-[var(--verve-text-muted)]">{activeRole.hint}</span>
          <span className="font-mono text-[11px] font-bold">
            {activeRole.email} • {MOCK_DEV_PASSWORD}
          </span>
        </div>

        {forgotMode ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onForgotSubmit(email);
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-bold mb-1.5">Registered Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                required
              />
            </div>
            <div className="flex gap-3">
              <button type="submit" className={`prism-glow-btn px-6 py-3 bg-gradient-to-r ${activeRole.accent} text-white text-xs font-bold`}>
                Send Reset Link
              </button>
              <button type="button" onClick={() => setForgotMode(false)} className="sharp-btn px-5 py-3 bg-[var(--verve-surface-elevated)] text-xs font-bold">
                Cancel
              </button>
            </div>
          </form>
        ) : !mfaChallenge ? (
          <form onSubmit={onLogin} className="space-y-4">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@college.ac.in"
                  className="w-full px-4 py-3 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-bold">Password</label>
                  <button type="button" onClick={() => setForgotMode(true)} className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline">
                    Forgot?
                  </button>
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full px-4 py-3 rounded-2xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className={`w-full prism-glow-btn py-3.5 bg-gradient-to-r ${activeRole.accent} text-white text-sm font-bold tracking-wide`}
            >
              Enter {activeRole.label} Workspace →
            </button>
          </form>
        ) : (
          <form onSubmit={onMfaVerify} className="space-y-4">
            <p className="text-xs text-[var(--verve-text-muted)]">
              Enter your 6-digit security verification code to unlock privileged institutional access.
            </p>
            <input
              type="text"
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              maxLength={6}
              placeholder="000000"
              className="w-full px-4 py-4 rounded-2xl border-2 border-cyan-500/50 bg-[var(--verve-surface-elevated)] font-mono text-3xl tracking-[0.6em] text-center focus:outline-none focus:border-cyan-400"
              required
            />
            <div className="flex gap-3">
              <button type="submit" className={`flex-1 prism-glow-btn py-3.5 bg-gradient-to-r ${activeRole.accent} text-white text-sm font-bold`}>
                Verify &amp; Continue →
              </button>
              <button type="button" onClick={() => setMfaChallenge(null)} className="sharp-btn px-5 py-3.5 bg-[var(--verve-surface-elevated)] text-xs font-bold">
                Back
              </button>
            </div>
          </form>
        )}

        {authErr && (
          <div className="p-3.5 rounded-2xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
            {authErr}
          </div>
        )}
        {authMsg && (
          <div className="p-3.5 rounded-2xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
            {authMsg}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--verve-border)] flex items-center justify-between text-xs">
          <span className="text-[var(--verve-text-muted)]">New student, college, or recruiter?</span>
          <button type="button" onClick={() => onNavigate("/register")} className="font-bold text-cyan-600 dark:text-cyan-400 hover:underline">
            Create an Account →
          </button>
        </div>
      </div>
    </div>
  );
};
