import { Copy, Check, Users } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { ReferralRecord, UserProfile, WalletTransaction } from '../types';

interface EarnViewProps {
  user: UserProfile | null;
  referrals?: ReferralRecord[];
  transactions?: WalletTransaction[];
  onUserUpdate: (user: UserProfile) => void;
  onRefreshSummary: () => Promise<void>;
  onOpenAuth: () => void;
}

export function EarnView({
  user,
  onUserUpdate,
  onRefreshSummary,
  onOpenAuth,
}: EarnViewProps) {
  const [friendCode, setFriendCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-8 text-center space-y-3">
        <Users className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Refer & Earn</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in to get your username Refer Code.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const referCode = user.username;

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(referCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleApplyReferral = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.applyReferral(friendCode);
      onUserUpdate(res.user);
      await onRefreshSummary();
      setFriendCode('');
      setMsg({ ok: true, text: 'Refer code applied successfully.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to apply code.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-4">
      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
            msg.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-6 space-y-5">
        <div className="text-center space-y-1">
          <p className="text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            Refer Code
          </p>
          <h2 className="font-display text-xl font-bold text-white">Your Refer Code</h2>
        </div>

        <div className="rounded-xl bg-[#061024] border border-cyan-400/45 p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] text-slate-400">Refer Code (Username)</p>
            <p className="font-mono text-lg font-bold text-cyan-300 truncate">{referCode}</p>
          </div>
          <button
            type="button"
            onClick={copyReferral}
            className="min-h-[42px] px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        {!user.referredBy ? (
          <form onSubmit={handleApplyReferral} className="flex items-center gap-2 pt-1">
            <input
              type="text"
              required
              value={friendCode}
              onChange={(e) => setFriendCode(e.target.value)}
              placeholder="Enter friend's refer code"
              className="flex-1 h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[44px] px-4 rounded-xl bg-[#1666f3] hover:bg-[#1255cf] text-white font-bold text-xs whitespace-nowrap"
            >
              Apply
            </button>
          </form>
        ) : (
          <p className="text-xs text-center text-slate-300">
            Applied Refer Code: <span className="font-mono text-cyan-300">{user.referredBy}</span>
          </p>
        )}
      </div>
    </div>
  );
}
