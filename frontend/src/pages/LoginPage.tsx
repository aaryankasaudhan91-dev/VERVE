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
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 w-full flex-1 flex items-center">
      <div className="w-full prism-neon-card overflow-hidden grid lg:grid-cols-12">
        {/* Left Deep Obsidian Neon Prism Vault */}
        <div className="lg:col-span-5 bg-[#060918] text-white p-7 sm:p-9 flex flex-col justify-between relative overflow-hidden">
          <div
            className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #00E5FF, transparent 70%)" }}
          />
          <div
            className="pointer-events-none absolute -bottom-24 -right-24 w-80 h-80 rounded-full opacity-25 blur-3xl"
            style={{ background: "radial-gradient(circle, #E879F9, transparent 70%)" }}
          />

          <div className="relative space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="p-2 rounded-2xl bg-white shadow-xl border border-cyan-400/50">
                  <img src="/verve-logo.svg" alt="VERVE" className="w-10 h-10 object-contain" />
                </div>
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-widest text-cyan-300 font-bold">
                    Identity Gateway
                  </div>
                  <h1 className="font-headline font-bold text-xl">VERVE Access Vault</h1>
                </div>
              </div>
              <span className="prism-skew-badge px-2.5 py-1 bg-gradient-to-r from-cyan-500/20 to-fuchsia-500/20 border border-cyan-400/40 font-mono text-[10px] font-bold text-cyan-200">
                <span>6 PORTALS</span>
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                1. Choose Workspace Role
              </div>
              <div className="grid grid-cols-2 gap-2">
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
                      className={`px-3 py-2.5 rounded-xl text-left text-xs font-bold border transition-all flex items-center gap-2 ${
                        active
                          ? `bg-gradient-to-r ${item.accent} text-white border-white/30 shadow-lg scale-[1.01]`
                          : "bg-white/5 text-slate-300 border-white/10 hover:bg-white/10 hover:border-cyan-400/40"
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full shrink-0 ${active ? "bg-white" : item.dot}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 space-y-2.5 backdrop-blur-md">
              <div className="flex items-center justify-between">
                <span className="font-headline font-bold text-xs text-white">{activeRole.label} Demo Account</span>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-200 border border-cyan-400/30">
                  1-Click Fill
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{activeRole.hint}</p>
              <div className="pt-2 border-t border-white/10 font-mono text-[11px] text-slate-300 space-y-1">
                <div>Email: <span className="text-cyan-300">{activeRole.email}</span></div>
                <div>Pass: <span className="text-fuchsia-300">{MOCK_DEV_PASSWORD}</span></div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(activeRole.email);
                  setPassword(MOCK_DEV_PASSWORD);
                  setAuthErr("");
                }}
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-bold text-white transition-colors"
              >
                Fill {activeRole.label} Credentials
              </button>
            </div>
          </div>

          <div className="relative pt-5 mt-6 border-t border-white/10 flex items-center justify-between text-xs">
            <span className="text-slate-400">Need a new account?</span>
            <button
              type="button"
              onClick={() => onNavigate("/register")}
              className="font-bold text-cyan-300 hover:text-cyan-200 underline underline-offset-4"
            >
              Register Now →
            </button>
          </div>
        </div>

        {/* Right Frosted Glass Auth Terminal */}
        <div className="lg:col-span-7 bg-[var(--verve-surface)] p-7 sm:p-10 flex flex-col justify-center space-y-6">
          {/* Visual Auth Step Strip */}
          <div className="flex items-center justify-between gap-3 border-b border-[var(--verve-border)] pb-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-wider font-bold prism-gradient-text">
                {forgotMode ? "Account Recovery" : mfaChallenge ? "Step 2 • 6-Digit MFA Challenge" : "Step 1 • Tenant Authentication"}
              </div>
              <h2 className="font-headline font-bold text-2xl sm:text-3xl mt-0.5">
                {forgotMode ? "Reset Password" : mfaChallenge ? "Enter Security Code" : `Sign In (${activeRole.label})`}
              </h2>
            </div>
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-6 rounded-full bg-gradient-to-r ${activeRole.accent}`} />
              <span className={`h-2 w-6 rounded-full ${mfaChallenge ? `bg-gradient-to-r ${activeRole.accent}` : "bg-[var(--verve-border)]"}`} />
            </div>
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
                <label className="block text-xs font-bold mb-1.5">Registered Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-4 py-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  className={`prism-glow-btn px-6 py-3 bg-gradient-to-r ${activeRole.accent} text-white text-xs font-bold`}
                >
                  Send Reset Link
                </button>
                <button
                  type="button"
                  onClick={() => setForgotMode(false)}
                  className="sharp-btn px-5 py-3 bg-[var(--verve-surface-elevated)] text-xs font-bold"
                >
                  Back to Sign In
                </button>
              </div>
            </form>
          ) : !mfaChallenge ? (
            <form onSubmit={onLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-bold mb-1.5">Institutional or Work Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@college.ac.in"
                  className="w-full px-4 py-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-bold">Password</label>
                  <button
                    type="button"
                    onClick={() => setForgotMode(true)}
                    className="text-xs font-semibold text-cyan-600 dark:text-cyan-400 hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-4 py-3 rounded-xl border border-[var(--verve-border)] bg-[var(--verve-surface-elevated)] text-sm focus:outline-none focus:border-cyan-500"
                  required
                />
              </div>
              <button
                type="submit"
                className={`w-full prism-glow-btn py-3.5 bg-gradient-to-r ${activeRole.accent} text-white text-sm font-bold tracking-wide`}
              >
                Sign In to {activeRole.label} Portal →
              </button>
            </form>
          ) : (
            <form onSubmit={onMfaVerify} className="space-y-5">
              <div className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-xs leading-relaxed">
                Privileged campus roles require a 6-digit verification code before opening the portal.
              </div>
              <input
                type="text"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value)}
                maxLength={6}
                placeholder="• • • • • •"
                className="w-full px-4 py-4 rounded-2xl border-2 border-cyan-500/50 bg-[var(--verve-surface-elevated)] font-mono text-2xl tracking-[0.5em] text-center focus:outline-none focus:border-cyan-400"
                required
              />
              <div className="flex gap-3">
                <button
                  type="submit"
                  className={`flex-1 prism-glow-btn py-3.5 bg-gradient-to-r ${activeRole.accent} text-white text-sm font-bold`}
                >
                  Verify &amp; Enter Portal →
                </button>
                <button
                  type="button"
                  onClick={() => setMfaChallenge(null)}
                  className="sharp-btn px-5 py-3.5 bg-[var(--verve-surface-elevated)] text-xs font-bold"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {authErr && (
            <div className="p-3.5 rounded-xl border border-[var(--status-disputed-border)] bg-[var(--status-disputed-bg)] text-[var(--status-disputed-text)] text-xs font-semibold">
              {authErr}
            </div>
          )}
          {authMsg && (
            <div className="p-3.5 rounded-xl border border-[var(--status-verified-border)] bg-[var(--status-verified-bg)] text-[var(--status-verified-text)] text-xs font-semibold">
              {authMsg}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
