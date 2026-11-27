import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail, ShieldCheck, UserCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, setAuthToken } from '../../api/client';
import { signInWithGooglePopup } from '../../firebase';

interface AdminAuthScreenProps {
  appName: string;
  onAuthenticated: () => Promise<void>;
  onExitToApp: () => void;
}

const REMEMBER_EMAIL_KEY = 'battles_admin_remember_email';

export function AdminAuthScreen({ appName, onAuthenticated, onExitToApp }: AdminAuthScreenProps) {
  const [statusLoading, setStatusLoading] = useState(true);
  const [setupComplete, setSetupComplete] = useState(true);
  const [defaultEmail, setDefaultEmail] = useState('kumariraj7399@gmail.com');

  const [mode, setMode] = useState<'login' | 'setup' | 'forgot'>('login');
  const [username, setUsername] = useState('SuperAdmin');
  const [identifier, setIdentifier] = useState(() => {
    try {
      return window.localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(window.localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [twoFactorPin, setTwoFactorPin] = useState('');
  const [requires2FA, setRequires2FA] = useState(false);

  // Forgot password fields
  const [resetPasscode, setResetPasscode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    api
      .getAdminAuthStatus()
      .then((s) => {
        setSetupComplete(s.superAdminSetupComplete);
        setDefaultEmail(s.defaultEmail);
        if (!s.superAdminSetupComplete) {
          setMode('setup');
          setIdentifier(s.defaultEmail);
        } else if (!identifier) {
          setIdentifier(s.defaultEmail);
        }
      })
      .catch(() => {
        // Fallback cleanly
      })
      .finally(() => setStatusLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistRememberEmail = (emailVal: string) => {
    try {
      if (rememberMe && emailVal.trim()) {
        window.localStorage.setItem(REMEMBER_EMAIL_KEY, emailVal.trim());
      } else {
        window.localStorage.removeItem(REMEMBER_EMAIL_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.setupSuperAdmin({
        username: username.trim(),
        email: identifier.trim(),
        password,
        twoFactorPin: twoFactorPin.trim() || undefined,
      });
      persistRememberEmail(identifier);
      setAuthToken(res.token);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize Super Admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.adminLogin({
        identifier: identifier.trim(),
        password,
        twoFactorCode: requires2FA ? twoFactorPin.trim() : undefined,
      });
      if (res.requires2FA) {
        setRequires2FA(true);
        setInfo('2FA is active on this account. Enter your 4–6 digit PIN to complete sign-in.');
        setBusy(false);
        return;
      }
      if (res.token) {
        persistRememberEmail(identifier);
        setAuthToken(res.token);
        await onAuthenticated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleOwnerLogin = async () => {
    setError('');
    setBusy(true);
    try {
      const fbUser = await signInWithGooglePopup();
      const idToken = await fbUser.getIdToken();
      const res = await api.adminGoogleLogin(idToken);
      setAuthToken(res.token);
      await onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Admin sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotResetWithGoogle = async () => {
    if (newPassword.length < 6) {
      setError('Enter a new password of at least 6 characters first.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const fbUser = await signInWithGooglePopup();
      const idToken = await fbUser.getIdToken();
      const res = await api.adminForgotPassword({ idToken, newPassword });
      setInfo(res.message);
      setMode('login');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotResetWithPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await api.adminForgotPassword({
        email: identifier.trim(),
        passcode: resetPasscode,
        newPassword,
      });
      setInfo(res.message);
      setMode('login');
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Passcode reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#061024] text-slate-100 flex flex-col justify-center items-center px-4 py-8">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onExitToApp}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white min-h-[36px] px-2.5 rounded-lg bg-[#0b1b3a] border border-white/10"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to {appName}</span>
          </button>
          <span className="text-[11px] font-mono text-cyan-300 uppercase tracking-wider">
            Admin &amp; Staff Security
          </span>
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-6 shadow-2xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-cyan-400/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-white">
                {mode === 'setup'
                  ? 'Super Admin Setup'
                  : mode === 'forgot'
                    ? 'Reset Admin Password'
                    : 'Admin & Staff Login'}
              </h1>
              <p className="text-xs text-slate-300">
                {mode === 'setup'
                  ? `Claim Super Admin Gmail (${defaultEmail}) & set password`
                  : 'Sign in with Gmail ID or Username + Password'}
              </p>
            </div>
          </div>

          {statusLoading && (
            <p className="text-xs text-slate-400 py-2">Checking security configuration...</p>
          )}

          {error && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-400/40 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {info && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-200">
              {info}
            </div>
          )}

          {!statusLoading && mode === 'setup' && (
            <form onSubmit={handleSetup} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Admin Username</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Super Admin Gmail ID</label>
                <input
                  type="email"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="kumariraj7399@gmail.com"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">Create Password (min 6 chars)</label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose strong password"
                    className="w-full h-11 pl-3.5 pr-11 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2 top-1.5 p-2 text-slate-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Optional 2FA Security PIN (4–6 digits)
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={twoFactorPin}
                  onChange={(e) => setTwoFactorPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Leave blank to skip 2FA"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm disabled:opacity-60"
              >
                {busy ? 'Creating Super Admin...' : 'Claim Super Admin & Enter Panel'}
              </button>
            </form>
          )}

          {!statusLoading && mode === 'login' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">
                  Gmail ID or Username (Admin / Staff)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="kumariraj7399@gmail.com"
                    className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full h-11 pl-10 pr-11 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2 top-1.5 p-2 text-slate-400 hover:text-white"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {requires2FA && (
                <div>
                  <label className="block text-xs text-amber-300 mb-1">
                    2FA Verification PIN (4–6 digits)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-amber-400 absolute left-3.5 top-3.5" />
                    <input
                      type="password"
                      required
                      inputMode="numeric"
                      value={twoFactorPin}
                      onChange={(e) => setTwoFactorPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 2FA PIN"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#061024] border border-amber-400/50 text-sm text-white font-mono focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs">
                <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-600 bg-[#061024] text-cyan-400"
                  />
                  <span>Remember email</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setMode('forgot');
                    setError('');
                    setInfo('');
                  }}
                  className="text-cyan-300 hover:text-cyan-200 font-medium"
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm disabled:opacity-60"
              >
                {busy ? 'Verifying Credentials...' : requires2FA ? 'Verify 2FA & Sign In' : 'Login to Control Panel'}
              </button>

              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <p className="text-[11px] text-center text-slate-400">
                  Or verify instantly with authorized Google Account
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleOwnerLogin}
                  className="w-full min-h-[42px] rounded-xl bg-[#061024] hover:bg-[#0d1e42] border border-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-2"
                >
                  <UserCheck className="w-4 h-4 text-cyan-400" />
                  <span>Continue with Google (Admin / Staff)</span>
                </button>
              </div>
            </form>
          )}

          {!statusLoading && mode === 'forgot' && (
            <form onSubmit={handleForgotResetWithPasscode} className="space-y-3.5">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Admin Gmail</label>
                <input
                  type="email"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-300 mb-1">New Password (min 6 chars)</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={handleForgotResetWithGoogle}
                className="w-full min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs"
              >
                Verify Owner Gmail with Google &amp; Reset Password
              </button>
              <div className="pt-2 border-t border-white/10 space-y-2">
                <label className="block text-[11px] text-slate-400">
                  Or enter Server Passcode (if configured):
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={resetPasscode}
                    onChange={(e) => setResetPasscode(e.target.value)}
                    placeholder="ADMIN_PASSCODE"
                    className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-xs text-white"
                  />
                  <button
                    type="submit"
                    disabled={busy || !resetPasscode}
                    className="px-4 rounded-xl bg-[#10295c] text-cyan-200 text-xs font-semibold disabled:opacity-50"
                  >
                    Reset
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMode(setupComplete ? 'login' : 'setup');
                  setError('');
                }}
                className="w-full text-xs text-slate-400 hover:text-white pt-1"
              >
                Back to Login
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
