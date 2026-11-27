import { Gift, Copy, Check, Award, Users, CalendarCheck2 } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { ReferralRecord, UserProfile, WalletTransaction } from '../types';

interface EarnViewProps {
  user: UserProfile | null;
  referrals: ReferralRecord[];
  transactions: WalletTransaction[];
  onUserUpdate: (user: UserProfile) => void;
  onRefreshSummary: () => Promise<void>;
  onOpenAuth: () => void;
}

export function EarnView({
  user,
  referrals,
  transactions,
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
        <Gift className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Earn Daily Rewards & Referrals</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in to claim daily login check-in bonuses, share your referral code, and unlock achievement rewards.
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

  const today = new Date().toISOString().slice(0, 10);
  const claimedToday = user.dailyRewardLastClaimed === today;
  const bonusHistory = transactions.filter((t) => t.type === 'bonus');

  const achievements = [
    {
      key: 'first_match',
      title: 'First Arena Entry',
      desc: 'Join at least 1 tournament lobby',
      reward: 30,
      eligible: user.totalMatches >= 1,
    },
    {
      key: 'three_matches',
      title: 'Active Contender',
      desc: 'Participate in 3 tournaments',
      reward: 60,
      eligible: user.totalMatches >= 3,
    },
    {
      key: 'first_win',
      title: 'First Victory',
      desc: 'Record 1 verified tournament win',
      reward: 100,
      eligible: user.totalWins >= 1,
    },
  ];

  const copyReferral = async () => {
    try {
      await navigator.clipboard.writeText(user.referralCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleDailyClaim = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.claimDailyLogin();
      onUserUpdate(res.user);
      await onRefreshSummary();
      setMsg({ ok: true, text: `Claimed +${res.reward} AP daily login reward!` });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to claim.' });
    } finally {
      setBusy(false);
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
      setMsg({ ok: true, text: 'Referral applied! +50 AP credited to both players.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to apply code.' });
    } finally {
      setBusy(false);
    }
  };

  const handleClaimAchievement = async (key: string) => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await api.claimAchievement(key);
      onUserUpdate(res.user);
      await onRefreshSummary();
      setMsg({ ok: true, text: 'Achievement reward credited to your wallet!' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Unable to claim achievement.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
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

      {/* Daily Check-in + Referral Program */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5">
                <CalendarCheck2 className="w-4 h-4" />
                Daily Login Reward
              </p>
              <h3 className="font-display text-xl font-bold text-slate-900 mt-1">
                Claim +25 AP Today
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Check in once daily to earn bonus reward points for upcoming tournament entries.
              </p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] text-slate-500">Reward Points</p>
              <p className="font-mono tabular-nums font-bold text-blue-700 text-lg">
                {user.rewardPoints} AP
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={claimedToday || busy}
            onClick={handleDailyClaim}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-blue-700 to-cyan-600 hover:from-blue-800 hover:to-cyan-700 text-white font-bold text-sm disabled:opacity-50"
          >
            {claimedToday ? 'Already Claimed Today' : 'Claim +25 AP Daily Bonus'}
          </button>
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-4">
          <div>
            <p className="text-xs font-semibold text-cyan-300 inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              Refer & Earn Program
            </p>
            <h3 className="font-display text-lg font-bold text-white mt-0.5">
              Invite Friends · +50 AP Each
            </h3>
          </div>

          <div className="rounded-xl bg-[#061024] border border-cyan-400/40 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-slate-400">Your Referral Code</p>
              <p className="font-mono text-base font-bold text-cyan-300">{user.referralCode}</p>
            </div>
            <button
              type="button"
              onClick={copyReferral}
              className="min-h-[40px] px-3.5 rounded-lg bg-cyan-400/15 hover:bg-cyan-400/25 text-cyan-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Copied' : 'Copy Code'}</span>
            </button>
          </div>

          {!user.referredBy ? (
            <form onSubmit={handleApplyReferral} className="flex items-center gap-2">
              <input
                type="text"
                required
                value={friendCode}
                onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
                placeholder="Enter friend's code"
                className="flex-1 h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs whitespace-nowrap"
              >
                Apply Code
              </button>
            </form>
          ) : (
            <p className="text-xs text-slate-300">
              Redeemed referral code: <span className="font-mono text-cyan-300">{user.referredBy}</span>
            </p>
          )}
        </div>
      </div>

      {/* Achievement Rewards */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-cyan-400" />
          <h3 className="font-display text-base font-bold text-white">Achievement Rewards</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {achievements.map((ach) => {
            const claimed = user.claimedAchievements.includes(ach.key);
            return (
              <div
                key={ach.key}
                className="rounded-xl bg-[#061024] border border-cyan-400/25 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="font-semibold text-white text-sm">{ach.title}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{ach.desc}</p>
                  <p className="font-mono text-xs font-bold text-cyan-300 mt-2">+{ach.reward} AP</p>
                </div>
                <button
                  type="button"
                  disabled={claimed || !ach.eligible || busy}
                  onClick={() => handleClaimAchievement(ach.key)}
                  className="min-h-[40px] w-full rounded-lg bg-cyan-400/20 hover:bg-cyan-400/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold disabled:opacity-45"
                >
                  {claimed ? 'Claimed' : ach.eligible ? 'Claim Reward' : 'Locked'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Referral & Bonus History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5">
          <h3 className="font-display text-base font-bold text-white mb-3">Referral History</h3>
          {referrals.length === 0 ? (
            <p className="text-xs text-slate-400">Share your referral code to invite squadmates.</p>
          ) : (
            <div className="divide-y divide-cyan-400/15">
              {referrals.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-white font-medium">{r.referredUsername}</span>
                  <span className="font-mono text-emerald-300">+{r.bonusAwarded} AP</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5">
          <h3 className="font-display text-base font-bold text-white mb-3">Bonus History</h3>
          {bonusHistory.length === 0 ? (
            <p className="text-xs text-slate-400">No bonus credits yet.</p>
          ) : (
            <div className="divide-y divide-cyan-400/15 max-h-48 overflow-y-auto">
              {bonusHistory.map((b) => (
                <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-200 truncate pr-2">{b.title}</span>
                  <span className="font-mono text-emerald-300 shrink-0">+{b.amount} AP</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
