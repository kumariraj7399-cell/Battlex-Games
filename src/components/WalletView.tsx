import { ArrowLeft, CheckCircle2, Clock, ExternalLink, RefreshCw, ShieldAlert, Wallet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import type {
  PaymentOrderRecord,
  PublicPaymentGatewayInfo,
  UserProfile,
  WalletTransaction,
} from '../types';

interface WalletViewProps {
  user: UserProfile | null;
  transactions: WalletTransaction[];
  paymentGateway?: PublicPaymentGatewayInfo;
  onUserUpdate: (user: UserProfile, tx?: WalletTransaction) => void;
  onRefreshSummary?: () => Promise<void>;
  onOpenAuth: () => void;
}

const RECHARGE_CHIPS = [20, 50, 100, 200, 500, 1000] as const;
const REDEEM_PRESETS = [50, 60, 70, 80, 100, 150, 200] as const;

export function WalletView({
  user,
  transactions,
  paymentGateway,
  onUserUpdate,
  onRefreshSummary,
  onOpenAuth,
}: WalletViewProps) {
  const [screen, setScreen] = useState<'overview' | 'recharge' | 'withdraw'>('overview');
  const [topUpAmount, setTopUpAmount] = useState<string>('20');
  const [selectedRedeem, setSelectedRedeem] = useState<number>(50);
  const [customWithdraw, setCustomWithdraw] = useState<string>('50');
  const [withdrawDest, setWithdrawDest] = useState('');
  const [loadingTopUp, setLoadingTopUp] = useState(false);
  const [loadingWithdraw, setLoadingWithdraw] = useState(false);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [activeOrder, setActiveOrder] = useState<PaymentOrderRecord | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const checkOrderStatus = useCallback(
    async (orderId: string, silent = false) => {
      if (!silent) setCheckingStatus(true);
      try {
        const res = await api.getDepositOrderStatus(orderId);
        setActiveOrder(res.order);
        if (res.order.status === 'Completed') {
          onUserUpdate(res.user, res.transaction);
          setFeedback({
            type: 'ok',
            msg: `Payment verified by gateway! ₹${res.order.amount} added to your wallet.`,
          });
        } else if (res.order.status === 'Failed' || res.order.status === 'Expired') {
          setFeedback({
            type: 'err',
            msg: `Payment ${res.order.status.toLowerCase()}. No balance was credited.`,
          });
        } else if (!silent) {
          setFeedback({
            type: 'err',
            msg: 'Payment is still Pending. Waiting for return confirmation from the Payment Gateway.',
          });
        }
      } catch (err) {
        if (!silent) {
          setFeedback({
            type: 'err',
            msg: err instanceof Error ? err.message : 'Unable to check payment status.',
          });
        }
      } finally {
        if (!silent) setCheckingStatus(false);
      }
    },
    [onUserUpdate],
  );

  // Handle browser return redirect from Payment Gateway (/?view=wallet&payment_order=ORD...)
  useEffect(() => {
    if (!user) return;
    const params = new URLSearchParams(window.location.search);
    const returnedOrderId = params.get('payment_order');
    if (returnedOrderId) {
      setScreen('recharge');
      params.delete('payment_order');
      params.delete('view');
      const nextQuery = params.toString();
      window.history.replaceState(
        {},
        '',
        nextQuery ? `${window.location.pathname}?${nextQuery}` : window.location.pathname,
      );
      void checkOrderStatus(returnedOrderId, false);
    }
  }, [user, checkOrderStatus]);

  // Poll automatically every 3.5s while a gateway order is Pending return callback
  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'Pending') return;
    const timer = window.setInterval(() => {
      void checkOrderStatus(activeOrder.id, true);
    }, 3500);
    return () => window.clearInterval(timer);
  }, [activeOrder, checkOrderStatus]);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-8 text-center space-y-3">
        <Wallet className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Wallet</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in to view your Deposit Balance, Win Balance, and Wallet history.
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

  const totalWithdrawn = transactions
    .filter((t) => t.type === 'withdrawal' && t.status !== 'Rejected')
    .reduce((sum, t) => sum + t.amount, 0);
  const winBalance = Math.max(0, Math.min(user.walletBalance, user.totalEarnings - totalWithdrawn));
  const depositBalance = Math.max(0, user.walletBalance - winBalance);

  const parsedTopUp = Number(topUpAmount);
  const parsedWithdraw = Number(customWithdraw);
  const depositHistory = transactions.filter((t) => t.type === 'deposit');
  const withdrawHistory = transactions.filter((t) => t.type === 'withdrawal');
  const minDep = Math.max(10, paymentGateway?.minDeposit || 10);
  const maxDep = Math.max(minDep, paymentGateway?.maxDeposit || 50000);
  const gatewayReady = Boolean(paymentGateway?.configured);

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!gatewayReady) {
      setFeedback({
        type: 'err',
        msg: 'Payment Gateway is not configured by Admin yet. Please ask Admin to add the API Token.',
      });
      return;
    }
    if (!Number.isFinite(parsedTopUp) || parsedTopUp < minDep || parsedTopUp > maxDep) {
      setFeedback({ type: 'err', msg: `Deposit amount must be between ₹${minDep} and ₹${maxDep}.` });
      return;
    }
    setLoadingTopUp(true);
    try {
      const res = await api.initiateDeposit(Math.trunc(parsedTopUp));
      setActiveOrder(res.order);
      onUserUpdate(res.user, res.transaction);
      if (onRefreshSummary) {
        void onRefreshSummary();
      }
      setFeedback({
        type: 'ok',
        msg: res.order.gatewayPaymentUrl
          ? `Order ${res.order.id} created! Complete payment on ${paymentGateway?.displayName || 'Payment Gateway'}. Balance updates only after gateway return confirmation.`
          : `Order ${res.order.id} created (Pending). Balance will credit automatically once the Payment Gateway sends return confirmation.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Could not initiate deposit.' });
    } finally {
      setLoadingTopUp(false);
    }
  };

  const handleWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const amt = Math.trunc(parsedWithdraw);
    if (!Number.isFinite(amt) || amt < 50) {
      setFeedback({ type: 'err', msg: 'Minimum withdrawal is ₹50.' });
      return;
    }
    if (!withdrawDest.trim() || withdrawDest.trim().length < 4) {
      setFeedback({ type: 'err', msg: 'Please enter your valid UPI ID.' });
      return;
    }
    setLoadingWithdraw(true);
    try {
      const res = await api.requestWithdrawal({
        amount: amt,
        destination: withdrawDest.trim(),
      });
      onUserUpdate(res.user, res.transaction);
      setWithdrawDest('');
      setFeedback({
        type: 'ok',
        msg: `Withdrawal request for ₹${amt} INR submitted for review.`,
      });
    } catch (err) {
      setFeedback({ type: 'err', msg: err instanceof Error ? err.message : 'Withdrawal failed.' });
    } finally {
      setLoadingWithdraw(false);
    }
  };

  const selectRedeemPreset = (amt: number) => {
    setSelectedRedeem(amt);
    setCustomWithdraw(String(amt));
    setFeedback(null);
  };

  return (
    <div className="max-w-lg mx-auto space-y-5">
      {screen !== 'overview' && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setScreen('overview');
              setFeedback(null);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-[#0d1f3d] hover:bg-[#142c54] border border-white/15 text-slate-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Wallet</span>
          </button>
          <span className="font-display text-sm font-bold text-white">
            {screen === 'recharge' ? 'Recharge' : 'Redeem Won Coins'}
          </span>
        </div>
      )}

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

      {screen === 'overview' && (
        <div className="space-y-6 pt-2">
          <div className="text-center space-y-3">
            <div className="space-y-2">
              <p className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums">
                Total Balance = {user.walletBalance.toLocaleString()}
              </p>
              <div className="w-32 h-1 rounded-full bg-[#5b6ef5] mx-auto" />
            </div>

            <div className="flex items-center justify-center gap-6 pt-1 text-sm sm:text-base font-medium tabular-nums">
              <span className="text-[#28c76f]">Deposit Balance: {depositBalance.toLocaleString()}</span>
              <span className="text-[#28c76f]">Win Balance: {winBalance.toLocaleString()}</span>
            </div>
          </div>

          <div className="space-y-3.5 px-1">
            <button
              type="button"
              onClick={() => {
                setScreen('recharge');
                setFeedback(null);
              }}
              className="w-full min-h-[50px] rounded-xl bg-[#27ae60] hover:bg-[#219653] text-white font-semibold text-base shadow-md transition-colors"
            >
              Buy More
            </button>

            <button
              type="button"
              onClick={() => {
                setScreen('withdraw');
                setFeedback(null);
              }}
              className="w-full min-h-[50px] rounded-xl bg-[#eb4d4b] hover:bg-[#d63b39] text-white font-semibold text-base shadow-md transition-colors"
            >
              Withdraw
            </button>
          </div>

          <div className="pt-4 space-y-4">
            <h3 className="font-display text-xl font-bold text-white text-center">
              Wallet history
            </h3>

            {transactions.length === 0 ? (
              <p className="text-center text-sm text-slate-400 py-4">
                No transactions found
              </p>
            ) : (
              <div className="rounded-2xl bg-[#0d1f3d] border border-white/10 divide-y divide-white/10 overflow-hidden">
                {transactions.map((tx) => (
                  <div
                    key={tx.id}
                    className="px-4 py-3.5 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{tx.title}</p>
                      <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
                        {tx.referenceId} ·{' '}
                        <span
                          className={
                            tx.status === 'Completed'
                              ? 'text-emerald-300'
                              : tx.status === 'Pending'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }
                        >
                          {tx.status}
                        </span>{' '}
                        · {new Date(tx.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold whitespace-nowrap shrink-0 ${
                        tx.status === 'Pending'
                          ? 'text-amber-300'
                          : tx.status === 'Rejected'
                            ? 'text-slate-400 line-through'
                            : tx.direction === 'credit'
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                      }`}
                    >
                      {tx.direction === 'credit' ? '+' : '-'}₹{tx.amount}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {screen === 'recharge' && (
        <div className="space-y-6">
          <div className="text-center py-1">
            <p className="text-sm font-medium text-slate-200">Total Balance</p>
            <p className="font-mono tabular-nums text-3xl font-bold text-white mt-1">
              ₹ {user.walletBalance.toLocaleString()}
            </p>
          </div>

          {!gatewayReady && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 p-4 flex items-start gap-3 text-xs sm:text-sm text-amber-100">
              <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">Payment Gateway Not Configured</p>
                <p className="text-amber-200/90 mt-0.5">
                  Admin has not added the Payment Gateway API Token yet. Balance can only be added through a verified Payment Gateway return call.
                </p>
              </div>
            </div>
          )}

          {activeOrder && (
            <div
              className={`rounded-2xl border p-4 space-y-3 ${
                activeOrder.status === 'Completed'
                  ? 'bg-emerald-500/15 border-emerald-400/40'
                  : activeOrder.status === 'Pending'
                    ? 'bg-amber-500/15 border-amber-400/40'
                    : 'bg-rose-500/15 border-rose-400/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {activeOrder.status === 'Completed' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-300" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-300" />
                  )}
                  <div>
                    <p className="text-sm font-bold text-white">
                      Order {activeOrder.id} · ₹{activeOrder.amount}
                    </p>
                    <p className="text-[11px] font-mono text-slate-300">
                      Status: {activeOrder.status}
                      {activeOrder.gatewayTxnId ? ` · Txn: ${activeOrder.gatewayTxnId}` : ''}
                    </p>
                  </div>
                </div>
              </div>

              {activeOrder.status === 'Pending' && (
                <div className="space-y-2.5">
                  <p className="text-xs text-amber-100">
                    Waiting for return call from {paymentGateway?.displayName || 'Payment Gateway'}. Wallet balance will NOT credit until gateway verification succeeds.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {activeOrder.gatewayPaymentUrl && (
                      <a
                        href={activeOrder.gatewayPaymentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Pay ₹{activeOrder.amount} on Gateway</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={checkingStatus}
                      onClick={() => void checkOrderStatus(activeOrder.id, false)}
                      className="min-h-[42px] px-4 rounded-xl bg-[#0d1f3d] hover:bg-[#142c54] border border-white/20 text-white font-semibold text-xs inline-flex items-center gap-1.5"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
                      <span>{checkingStatus ? 'Checking...' : 'Check Gateway Return Status'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={handleTopUp}
            className="rounded-2xl bg-white text-slate-900 p-5 shadow-lg space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-slate-900">Amount</h3>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                {paymentGateway?.displayName || 'Payment Gateway'}
              </span>
            </div>

            <div className="border-b border-slate-200 pb-2 flex items-center gap-2">
              <span className="text-2xl font-bold text-slate-900">₹</span>
              <input
                type="number"
                min={minDep}
                max={maxDep}
                required
                value={topUpAmount}
                onChange={(e) => setTopUpAmount(e.target.value)}
                placeholder={`${minDep} ~ ${maxDep}`}
                className="w-full text-2xl font-mono tabular-nums font-semibold text-slate-900 placeholder:text-slate-400 bg-transparent focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
              <span>Minimum: ₹{minDep}</span>
              <span>Maximum: ₹{maxDep}</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-1">
              {RECHARGE_CHIPS.map((amt) => {
                const selected = parsedTopUp === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setTopUpAmount(String(amt))}
                    className={`min-h-[44px] rounded-xl font-mono tabular-nums text-sm font-bold transition-colors ${
                      selected
                        ? 'bg-[#1666f3] text-white'
                        : 'bg-[#ebf3ff] hover:bg-[#dceaff] text-slate-900'
                    }`}
                  >
                    ₹{amt}
                  </button>
                );
              })}
            </div>

            <button
              type="submit"
              disabled={
                loadingTopUp ||
                !gatewayReady ||
                !Number.isFinite(parsedTopUp) ||
                parsedTopUp < minDep ||
                parsedTopUp > maxDep
              }
              className="w-full min-h-[48px] rounded-xl bg-[#1666f3] hover:bg-[#1255cf] text-white font-bold text-base shadow-sm disabled:opacity-50"
            >
              {loadingTopUp
                ? 'Connecting Gateway...'
                : gatewayReady
                  ? `Pay via ${paymentGateway?.displayName || 'Gateway'}`
                  : 'Gateway Not Configured'}
            </button>
          </form>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-white text-center pb-2 border-b border-white/75">
              Deposits History
            </h3>

            {depositHistory.length === 0 ? (
              <p className="text-center text-sm font-semibold text-slate-200 py-4">
                Sorry, no data found
              </p>
            ) : (
              <div className="space-y-2">
                {depositHistory.map((tx) => (
                  <div
                    key={tx.id}
                    className="rounded-xl bg-[#0d1f3d] border border-white/15 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">{tx.title}</p>
                      <p className="text-xs text-slate-400 font-mono">
                        {tx.referenceId} ·{' '}
                        <span
                          className={
                            tx.status === 'Completed'
                              ? 'text-emerald-300'
                              : tx.status === 'Pending'
                                ? 'text-amber-300'
                                : 'text-rose-300'
                          }
                        >
                          {tx.status}
                        </span>{' '}
                        · {new Date(tx.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span
                      className={`font-mono tabular-nums font-bold shrink-0 ${
                        tx.status === 'Completed'
                          ? 'text-emerald-300'
                          : tx.status === 'Pending'
                            ? 'text-amber-300'
                            : 'text-rose-300'
                      }`}
                    >
                      {tx.status === 'Completed' ? `+₹${tx.amount}` : `₹${tx.amount}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {screen === 'withdraw' && (
        <div className="space-y-5">
          <form
            onSubmit={handleWithdraw}
            className="rounded-2xl bg-[#0d1f3d] border border-white/15 p-4 space-y-3"
          >
            <div className="flex items-center justify-between text-xs sm:text-sm">
              <span className="text-slate-300">Available Balance (Win: ₹{winBalance.toLocaleString()})</span>
              <span className="font-mono font-bold text-white text-base">
                ₹{user.walletBalance.toLocaleString()}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">
                  Winning Amount (Minimum ₹50)
                </label>
                <input
                  type="number"
                  min={50}
                  max={50000}
                  required
                  value={customWithdraw}
                  onChange={(e) => {
                    setCustomWithdraw(e.target.value);
                    setSelectedRedeem(Number(e.target.value) || 0);
                  }}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-white/15 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-[#7c5cff]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-300 mb-1">Your UPI ID</label>
                <input
                  type="text"
                  required
                  value={withdrawDest}
                  onChange={(e) => setWithdrawDest(e.target.value)}
                  placeholder="yourname@upi"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-white/15 text-sm text-white focus:outline-none focus:border-[#7c5cff]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={
                loadingWithdraw ||
                user.walletBalance < 50 ||
                !Number.isFinite(parsedWithdraw) ||
                parsedWithdraw < 50
              }
              className="w-full min-h-[44px] rounded-xl bg-[#7c5cff] hover:bg-[#6a48f5] text-white font-bold text-sm disabled:opacity-50"
            >
              {loadingWithdraw
                ? 'Submitting...'
                : `Withdraw ${Number.isFinite(parsedWithdraw) && parsedWithdraw >= 50 ? parsedWithdraw : 50} INR (Min ₹50)`}
            </button>
          </form>

          <div className="space-y-3">
            {REDEEM_PRESETS.map((amt) => {
              const isSelected = selectedRedeem === amt;
              return (
                <button
                  key={amt}
                  type="button"
                  onClick={() => selectRedeemPreset(amt)}
                  className={`w-full rounded-2xl bg-[#0d1f3d] px-4 py-3.5 flex items-center justify-between gap-3 border transition-colors text-left ${
                    isSelected
                      ? 'border-[#8b5cf6] ring-1 ring-[#8b5cf6]/50'
                      : 'border-white/15 hover:border-white/35'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-full bg-white flex items-center justify-center shrink-0 shadow-sm">
                      <span className="font-display font-extrabold text-[11px] tracking-tight">
                        <span className="text-[#002970]">pay</span>
                        <span className="text-[#00baf2]">tm</span>
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-base font-bold text-white leading-tight">
                        UPI
                      </p>
                      <p className="text-xs text-slate-300 mt-0.5">Redeem Won Coins</p>
                    </div>
                  </div>
                  <span className="font-display font-extrabold text-base sm:text-lg text-[#8b5cf6] whitespace-nowrap shrink-0">
                    {amt} INR
                  </span>
                </button>
              );
            })}
          </div>

          {withdrawHistory.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="font-display text-sm font-bold text-white">Withdrawal Requests</h4>
              {withdrawHistory.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl bg-[#0d1f3d] border border-white/15 px-4 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">{tx.title}</p>
                    <p className="text-slate-400 font-mono">
                      {tx.referenceId} · {tx.status}
                    </p>
                  </div>
                  <span className="font-mono font-bold text-rose-300 shrink-0">-₹{tx.amount}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
