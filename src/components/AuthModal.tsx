import { CheckCircle2, UserCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, setAuthToken } from '../api/client';
import { ensureFirebasePlayerDocs, signInWithGooglePopup } from '../firebase';
import type { AppInteriorConfig, UserProfile } from '../types';
import type { InfoDocType } from './MenuView';

const SAVED_ACCOUNTS_KEY = 'bg_saved_accounts';

export interface SavedAccountHint {
  username: string;
  email: string;
  fullName: string;
  avatarId: string;
  authType: 'google' | 'password';
}

function readSavedAccounts(): SavedAccountHint[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedAccountHint =>
          Boolean(item) &&
          typeof item.email === 'string' &&
          typeof item.username === 'string' &&
          (item.authType === 'google' || item.authType === 'password'),
      )
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function saveAccountHint(user: UserProfile, authType: 'google' | 'password'): SavedAccountHint[] {
  const hint: SavedAccountHint = {
    username: user.username,
    email: user.email,
    fullName: user.fullName || user.username,
    avatarId: user.avatarId || 'crest-cyan',
    authType,
  };
  const existing = readSavedAccounts().filter(
    (entry) => entry.email.toLowerCase() !== user.email.toLowerCase(),
  );
  const next = [hint, ...existing].slice(0, 5);
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

function removeSavedAccountHint(emailToRemove: string): SavedAccountHint[] {
  const next = readSavedAccounts().filter(
    (entry) => entry.email.toLowerCase() !== emailToRemove.toLowerCase(),
  );
  try {
    window.localStorage.setItem(SAVED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

interface AuthModalProps {
  isOpen: boolean;
  fullScreenGate?: boolean;
  appConfig?: AppInteriorConfig;
  onClose: () => void;
  onAuthenticated: (user: UserProfile) => void;
  onOpenInfo?: (doc: InfoDocType) => void;
  onOpenAdmin?: () => void;
}

export function AuthModal({
  isOpen,
  fullScreenGate = false,
  appConfig,
  onClose,
  onAuthenticated,
  onOpenInfo,
  onOpenAdmin,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [referralCode, setReferralCode] = useState('');

  const [error, setError] = useState('');
  const [forgotNote, setForgotNote] = useState(false);
  const [loading, setLoading] = useState(false);
  const [createdUser, setCreatedUser] = useState<UserProfile | null>(null);
  const [savedAccounts, setSavedAccounts] = useState<SavedAccountHint[]>(() => readSavedAccounts());

  useEffect(() => {
    if (isOpen) {
      setSavedAccounts(readSavedAccounts());
      setPassword('');
      setError('');
      setForgotNote(false);
    }
  }, [isOpen]);

  if (!isOpen) {
    return null;
  }

  const loginBg = appConfig?.loginBgColor || '#d4d6dc';
  const accentColor = appConfig?.loginAccentColor || '#6200ee';
  const headingLine1 = appConfig?.loginHeadingLine1 || 'Welcome to,';
  const headingLine2 = appConfig?.loginHeadingLine2 || 'Login';
  const loginLogoUrl = appConfig?.loginLogoUrl || '';
  const appName = appConfig?.appName || 'Battles Game';

  const handleGoogleAuth = async () => {
    setError('');
    setLoading(true);
    try {
      const fbUser = await signInWithGooglePopup();
      const idToken = await fbUser.getIdToken();
      const res = await api.googleLogin(idToken);
      setAuthToken(res.token);
      setSavedAccounts(saveAccountHint(res.user, 'google'));
      await ensureFirebasePlayerDocs(fbUser, res.user);
      if (res.isNewUser) {
        setCreatedUser(res.user);
      } else {
        onAuthenticated(res.user);
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await api.login({ identifier, password });
        setAuthToken(res.token);
        setSavedAccounts(saveAccountHint(res.user, 'password'));
        onAuthenticated(res.user);
        onClose();
      } else {
        const combinedName = `${firstName.trim()} ${lastName.trim()}`.trim();
        const res = await api.register({
          fullName: combinedName,
          username: username.trim(),
          email: email.trim(),
          mobile: mobile.replace(/\D/g, ''),
          password,
          referralCode: referralCode.trim() || undefined,
        });
        setAuthToken(res.token);
        setSavedAccounts(saveAccountHint(res.user, 'password'));
        setCreatedUser(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmCreatedAccount = () => {
    if (!createdUser) return;
    const confirmed = createdUser;
    setCreatedUser(null);
    onAuthenticated(confirmed);
    onClose();
  };

  const switchMode = (nextMode: 'login' | 'register') => {
    setMode(nextMode);
    setError('');
    setForgotNote(false);
  };

  const outerClass = fullScreenGate
    ? 'fixed inset-0 z-50 flex items-center justify-center overflow-y-auto'
    : 'fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center sm:p-4';

  const cardClass = fullScreenGate
    ? 'relative w-full min-h-full flex flex-col items-center justify-center py-6 px-4'
    : 'relative w-full h-full sm:h-auto sm:max-h-[94vh] sm:max-w-[430px] text-slate-900 sm:rounded-3xl shadow-2xl overflow-y-auto flex flex-col';

  return (
    <div
      className={outerClass}
      style={fullScreenGate ? { backgroundColor: loginBg } : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={`${appName} Login and Register`}
    >
      <div
        className={cardClass}
        style={!fullScreenGate ? { backgroundColor: loginBg } : undefined}
      >
        <div className="w-full max-w-[420px] flex flex-col">
          {/* Top Dismiss Button only when modal is opened manually */}
          {!fullScreenGate && !createdUser && (
            <div className="flex justify-end px-4 pt-3">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close authentication screen"
                className="min-w-[40px] min-h-[40px] rounded-full hover:bg-black/10 flex items-center justify-center text-slate-700 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          )}

          {createdUser ? (
            <div className="px-6 sm:px-8 py-10 flex flex-col items-center text-center space-y-5">
              <div
                className="w-20 h-20 rounded-full flex items-center justify-center shadow-lg"
                style={{ backgroundColor: accentColor }}
              >
                <CheckCircle2 className="w-11 h-11 text-white" />
              </div>
              <div className="space-y-2">
                <h2
                  className="font-display text-2xl sm:text-[28px] font-bold leading-tight"
                  style={{ color: accentColor }}
                >
                  Account Created Successfully!
                </h2>
                <p className="text-sm text-slate-700 font-medium">
                  Welcome to <span className="font-bold text-slate-950">{appName}</span>, @{createdUser.username}!
                </p>
                <p className="text-xs text-slate-600">
                  Your player profile is ready with ₹{createdUser.walletBalance} welcome coins. Tap OK to explore BR Full Map, BR Survival &amp; all tournament modes.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConfirmCreatedAccount}
                className="w-full h-[54px] rounded-full text-white font-semibold text-[16px] shadow-lg transition-transform active:scale-[0.98]"
                style={{ backgroundColor: accentColor }}
              >
                OK
              </button>
            </div>
          ) : (
            <div className="px-4 sm:px-8 pb-8 pt-2 flex-1 flex flex-col justify-center">
              {/* Optional Custom Logo + Heading */}
              <div className="mb-7 space-y-3">
                {loginLogoUrl && (
                  <img
                    src={loginLogoUrl}
                    alt={appName}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-2xl object-cover shadow-md border-2 border-white"
                  />
                )}
                <h2
                  className="font-display text-[30px] sm:text-[32px] font-bold leading-[1.15]"
                  style={{ color: accentColor }}
                >
                  {headingLine1}
                  <br />
                  {mode === 'login' ? headingLine2 : 'Register'}
                </h2>
              </div>

              {appConfig?.maintenanceMode && (
                <div className="mb-4 rounded-2xl bg-amber-100 border border-amber-300 px-4 py-2.5 text-xs font-medium text-amber-900">
                  Maintenance Mode is currently active. Tournament entries are temporarily paused.
                </div>
              )}

              {mode === 'login' && appConfig?.loginEnabled === false && (
                <div className="mb-4 rounded-2xl bg-rose-100 border border-rose-300 px-4 py-2.5 text-xs font-medium text-rose-800">
                  Player login is currently paused by the administrator.
                </div>
              )}

              {mode === 'register' && appConfig?.registrationEnabled === false && (
                <div className="mb-4 rounded-2xl bg-rose-100 border border-rose-300 px-4 py-2.5 text-xs font-medium text-rose-800">
                  New player registration is currently paused by the administrator.
                </div>
              )}

              {error && (
                <div className="mb-4 rounded-2xl bg-rose-100 border border-rose-300 px-4 py-2.5 text-xs font-medium text-rose-800">
                  {error}
                </div>
              )}

              {forgotNote && mode === 'login' && (
                <div className="mb-4 rounded-2xl bg-purple-100 border border-purple-300 px-4 py-2.5 text-xs text-purple-900">
                  Use Google Sign-In below for instant verified access, or contact Support after signing in.
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'login' ? (
                  <>
                    {savedAccounts.length > 0 && (
                      <div className="space-y-2 pb-1">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 px-1">
                          Saved Accounts
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {savedAccounts.map((acc) => (
                            <div
                              key={acc.email}
                              className="inline-flex items-center gap-1 rounded-full bg-white shadow-[0_2px_8px_rgba(0,0,0,0.08)] pl-2.5 pr-1.5 py-1 border border-slate-200"
                            >
                              <button
                                type="button"
                                disabled={loading}
                                onClick={() => {
                                  if (acc.authType === 'google') {
                                    void handleGoogleAuth();
                                  } else {
                                    setIdentifier(acc.email);
                                    setError('');
                                  }
                                }}
                                className="inline-flex items-center gap-2 text-left text-xs font-semibold text-slate-800 hover:text-slate-950"
                              >
                                <UserCheck className="w-3.5 h-3.5 shrink-0" style={{ color: accentColor }} />
                                <span className="max-w-[140px] truncate">@{acc.username}</span>
                                <span className="text-[10px] font-normal text-slate-500">
                                  ({acc.authType === 'google' ? 'Google' : 'ID'})
                                </span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove saved account ${acc.username}`}
                                onClick={() => setSavedAccounts(removeSavedAccountHint(acc.email))}
                                className="w-5 h-5 rounded-full hover:bg-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-700"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="Email / Mobile Number / Username"
                      className="w-full h-[52px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none focus:ring-2"
                    />

                    <div className="relative flex items-center rounded-full bg-[#e4e6eb] shadow-[0_3px_10px_rgba(0,0,0,0.06)] overflow-hidden">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="flex-1 h-[52px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[2px_0_8px_rgba(0,0,0,0.05)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="px-5 h-[52px] text-[13px] font-semibold text-slate-900 transition-colors shrink-0"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>

                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={() => setForgotNote((prev) => !prev)}
                        className="text-[13px] font-medium text-slate-500 hover:text-slate-900 transition-colors"
                      >
                        Forget Password?
                      </button>
                    </div>

                    <div className="pt-2">
                      <button
                        type="submit"
                        disabled={loading}
                        style={{ backgroundColor: accentColor }}
                        className="w-full h-[52px] rounded-full text-white font-medium text-[16px] shadow-lg transition-all active:scale-[0.99] disabled:opacity-60"
                      >
                        {loading ? 'Signing in...' : 'Login'}
                      </button>
                    </div>

                    <div className="pt-4 text-center space-y-4">
                      <p className="text-[13px] font-medium text-slate-800">or Login with</p>

                      <div className="flex justify-center">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={handleGoogleAuth}
                          aria-label="Continue with Google"
                          className="w-14 h-14 rounded-full bg-white hover:bg-slate-50 shadow-[0_6px_18px_rgba(0,0,0,0.12)] flex items-center justify-center transition-transform active:scale-95 disabled:opacity-60"
                        >
                          <svg className="w-7 h-7" viewBox="0 0 24 24" aria-hidden="true">
                            <path
                              fill="#4285F4"
                              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                            />
                            <path
                              fill="#34A853"
                              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                            />
                            <path
                              fill="#FBBC05"
                              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                            />
                            <path
                              fill="#EA4335"
                              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                            />
                          </svg>
                        </button>
                      </div>

                      <p className="text-[11px] font-medium text-slate-600 pt-1">
                        {appName} {appConfig?.appVersion ? `· v${appConfig.appVersion}` : ''}
                      </p>
                      <p className="text-[13px] text-slate-800">
                        Don&apos;t have account?{' '}
                        <button
                          type="button"
                          onClick={() => switchMode('register')}
                          className="font-bold text-slate-950 transition-colors"
                        >
                          Sign Up
                        </button>
                      </p>
                      {onOpenAdmin && (
                        <button
                          type="button"
                          onClick={onOpenAdmin}
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 underline-offset-2 hover:underline"
                        >
                          Admin / Staff Login
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <input
                      type="text"
                      required
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First Name"
                      className="w-full h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                    />

                    <input
                      type="text"
                      required
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last Name"
                      className="w-full h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                    />

                    <input
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="Username"
                      className="w-full h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                    />

                    <div className="flex items-center gap-2.5">
                      <input
                        type="text"
                        value={countryCode}
                        onChange={(e) => setCountryCode(e.target.value)}
                        aria-label="Country code"
                        className="w-[74px] h-[50px] px-3 rounded-full bg-white text-center text-[14px] font-medium text-slate-900 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none shrink-0"
                      />
                      <input
                        type="tel"
                        required
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="Mobile Number"
                        className="flex-1 h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                      />
                    </div>

                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email"
                      className="w-full h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                    />

                    <div className="relative flex items-center rounded-full bg-white shadow-[0_3px_10px_rgba(0,0,0,0.06)]">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        className="flex-1 h-[50px] pl-6 pr-3 rounded-full bg-transparent text-[14px] text-slate-800 placeholder:text-slate-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="pr-5 pl-2 h-[50px] text-[13px] font-semibold text-slate-900 transition-colors shrink-0"
                      >
                        {showPassword ? 'Hide' : 'Show'}
                      </button>
                    </div>

                    <input
                      type="text"
                      value={referralCode}
                      onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                      placeholder="Referral Code (Optional)"
                      className="w-full h-[50px] px-6 rounded-full bg-white text-[14px] text-slate-800 placeholder:text-slate-400 shadow-[0_3px_10px_rgba(0,0,0,0.06)] focus:outline-none"
                    />

                    <p className="text-center text-[13px] text-slate-800 leading-relaxed pt-2">
                      By Registering. I agree to ours
                      <br />
                      <button
                        type="button"
                        onClick={() => onOpenInfo?.('terms')}
                        className="font-bold text-slate-950 underline-offset-2 hover:underline"
                      >
                        Terms and Conditions
                      </button>{' '}
                      and{' '}
                      <button
                        type="button"
                        onClick={() => onOpenInfo?.('privacy')}
                        className="font-bold text-slate-950 underline-offset-2 hover:underline"
                      >
                        Privacy policy
                      </button>
                    </p>

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={loading}
                        style={{ backgroundColor: accentColor }}
                        className="w-full h-[52px] rounded-full text-white font-medium text-[16px] shadow-lg transition-all active:scale-[0.99] disabled:opacity-60"
                      >
                        {loading ? 'Creating account...' : 'Sign Up'}
                      </button>
                    </div>

                    <p className="text-center text-[13px] text-slate-800 pt-2">
                      Already have account?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode('login')}
                        className="font-bold text-amber-600 transition-colors"
                      >
                        Login
                      </button>
                    </p>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
