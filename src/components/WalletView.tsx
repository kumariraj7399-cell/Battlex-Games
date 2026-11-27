import { Wallet, PlusCircle, ArrowDownToLine, ShieldCheck, History } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { UserProfile, WalletTransaction } from '../types';

interface WalletViewProps {
  user: UserProfile | null;
  transactions: WalletTransaction[];
  onUserUpdate: (user: UserProfile, tx?: WalletTransaction) => void;
  onOpenAuth: () => void;
}

export function WalletView({
  user,
  transactions,
  onUserUpdate,
  onOpenAuth,
}: WalletViewProps) {
  const [filter, setFilter] = useState<'all' | 'entry' | 'refund' | 'bonus' | 'deposit' | 'withdrawal'>('all');
  const [topUpAmount, setTopUpAmount] = useState(100);
  const [withdrawAmount, setWithdrawAmount] = useState(50);
  const [withdrawDest, setWithdrawDest] = useState('');
  const [loadingTopUp, setLoadingTopUp] = useState(false);
  const [loadingWithdraw, setLoadingWithdraw] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-8 text-center space-y-3">
        <Wallet className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Player Demo Wallet</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in or register to view your Adept Points balance, tournament entry ledger, refunds, and bonus history.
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

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!Number.isFinite(topUpAmount) || topUpAmount < 10) {
      setFeedback({ type: 'err', msg: 'Minimum deposit is ₹10.' });
      return;
    }
    setLoadingTopUp(true);
    try {
      const res = await api.depositDemoPoints(Math.trunc(topUpAmount));
      onUserUpdate(res.user, res.transaction);
      setFeedback({ type: 'ok', msg: `₹${Math.trunc(topUpAmount)} deposited to your wallet.` });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Deposit failed.' });
    } finally {
      setLoadingTopUp(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!Number.isFinite(withdrawAmount) || withdrawAmount < 50) {
      setFeedback({ type: 'err', msg: 'Minimum winning withdrawal is ₹50.' });
      return;
    }
    setLoadingWithdraw(true);
    try {
      const res = await api.requestWithdrawal({
        amount: Math.trunc(withdrawAmount),
        destination: withdrawDest,
      });
      onUserUpdate(res.user, res.transaction);
      setWithdrawDest('');
      setFeedback({
        type: 'ok',
        msg: 'Winning withdrawal request submitted for verification review.',
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setLoadingWithdraw(false);
    }
  };

  const filteredTx =
    filter === 'all' ? transactions : transactions.filter((t) => t.type === filter);

  return (
    <div className="space-y-6">
      {/* Wallet Info Banner */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-slate-300">
          <p className="font-semibold text-white">Tournament Wallet Limits</p>
          <p className="mt-0.5">
            Minimum deposit is <span className="font-bold text-white">₹10</span> and minimum winning withdrawal amount is <span className="font-bold text-white">₹50</span>.
          </p>
        </div>
      </div>

      {/* 3 Balance Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-[#0e2d66] to-[#081938] border border-cyan-400/60 p-5">
          <p className="text-xs text-cyan-200 font-medium">Total Balance</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-white mt-1">
            ₹{(user.walletBalance + user.rewardPoints).toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-5">
          <p className="text-xs text-slate-500 font-medium">Available Balance</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-blue-700 mt-1">
            ₹{user.walletBalance.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-5">
          <p className="text-xs text-slate-500 font-medium">Bonus / Reward Coins</p>
          <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            ₹{user.rewardPoints.toLocaleString()}
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Deposit & Winning Withdrawal Request */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleTopUp}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <PlusCircle className="w-5 h-5 text-cyan-400" />
              <h3 className="font-display text-base font-bold text-white">Deposit Coins</h3>
            </div>
            <span className="text-[11px] font-mono text-cyan-300">Min ₹10</span>
          </div>
          <div className="grid grid-cols-4 gap-2">
            {[10, 50, 100, 500].map((amt) => (
              <button
                key={amt}
                type="button"
                onClick={() => setTopUpAmount(amt)}
                className={`min-h-[42px] rounded-xl font-mono tabular-nums text-xs font-bold border transition-colors ${
                  topUpAmount === amt
                    ? 'bg-cyan-400 text-slate-950 border-cyan-400'
                    : 'bg-[#061024] text-slate-200 border-cyan-400/25 hover:border-cyan-400/60'
                }`}
              >
                +₹{amt}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min={10}
              max={50000}
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(Number(e.target.value))}
              className="flex-1 h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={loadingTopUp || topUpAmount < 10}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap disabled:opacity-60"
            >
              {loadingTopUp ? 'Adding...' : 'Deposit (Min ₹10)'}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleWithdraw}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ArrowDownToLine className="w-5 h-5 text-cyan-400" />
              <h3 className="font-display text-base font-bold text-white">Winning Withdrawal</h3>
            </div>
            <span className="text-[11px] font-mono text-emerald-300">Min ₹50</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Winning Amount (Min ₹50)</label>
              <input
                type="number"
                min={50}
                max={Math.max(50, user.walletBalance)}
                value={withdrawAmount}
                onChange={(e) => setWithdrawAmount(Number(e.target.value))}
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">UPI ID / Payout Handle</label>
              <input
                type="text"
                required
                value={withdrawDest}
                onChange={(e) => setWithdrawDest(e.target.value)}
                placeholder="name@upi or handle"
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={loadingWithdraw || user.walletBalance < 50 || withdrawAmount < 50}
            className="w-full min-h-[44px] rounded-xl bg-[#10295c] hover:bg-[#153575] border border-cyan-400/50 text-cyan-200 font-semibold text-xs sm:text-sm disabled:opacity-50"
          >
            {loadingWithdraw ? 'Submitting...' : 'Withdraw Winning (Min ₹50)'}
          </button>
        </form>
      </div>

      {/* Transaction History */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 overflow-hidden">
        <div className="p-4 border-b border-cyan-400/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-cyan-400" />
            <h3 className="font-display text-base font-bold text-white">Wallet Ledger</h3>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'entry', label: 'Entries' },
                { id: 'refund', label: 'Refunds' },
                { id: 'bonus', label: 'Bonuses' },
                { id: 'deposit', label: 'Deposits' },
                { id: 'withdrawal', label: 'Withdrawals' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === tab.id
                    ? 'bg-cyan-400 text-slate-950'
                    : 'bg-[#061024] text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            No transactions recorded in this category yet.
          </div>
        ) : (
          <div className="divide-y divide-cyan-400/15">
            {filteredTx.map((tx) => (
              <div
                key={tx.id}
                className="px-4 py-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-white truncate">{tx.title}</p>
                  <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                    {tx.referenceId} · {tx.status} · {new Date(tx.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <span
                  className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                    tx.direction === 'credit' ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {tx.direction === 'credit' ? '+' : '-'}
                  {tx.amount} AP
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
