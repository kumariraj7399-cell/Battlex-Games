import { ChevronLeft, KeyRound, RotateCcw, Users } from 'lucide-react';
import { useState } from 'react';
import type { Tournament } from '../types';
import { CoinIcon } from './CoinIcon';

interface TournamentDetailsModalProps {
  tournament: Tournament | null;
  onClose: () => void;
  onJoin: (tournament: Tournament) => void;
  onOpenRoom: (tournament: Tournament) => void;
  onLeaveAndRefund: (tournament: Tournament) => Promise<void>;
}

export function TournamentDetailsModal({
  tournament,
  onClose,
  onJoin,
  onOpenRoom,
  onLeaveAndRefund,
}: TournamentDetailsModalProps) {
  const [leaving, setLeaving] = useState(false);

  if (!tournament) {
    return null;
  }

  const availableSlots = Math.max(0, tournament.totalSlots - tournament.joinedCount);
  const canJoin =
    !tournament.isUserJoined &&
    tournament.registrationStatus === 'Open' &&
    tournament.matchStatus !== 'Completed' &&
    tournament.matchStatus !== 'Cancelled' &&
    availableSlots > 0;
  const canLeave =
    tournament.isUserJoined &&
    tournament.matchStatus === 'Upcoming' &&
    !tournament.roomRevealed;

  const handleLeave = async () => {
    setLeaving(true);
    try {
      await onLeaveAndRefund(tournament);
    } finally {
      setLeaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Contest Details #${tournament.code}`}
    >
      <div className="w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-xl sm:rounded-2xl bg-[#f4f7fb] text-slate-900 shadow-2xl overflow-hidden flex flex-col">
        {/* Dark Navy Top Header matching Screenshot 6 */}
        <div className="h-14 px-3 bg-[#081730] text-white flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-white/10 flex items-center justify-center"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h2 className="font-display text-base sm:text-lg font-bold truncate">
            Contest Details #{tournament.code}
          </h2>
          <div className="w-[44px]" />
        </div>

        {/* Scrollable White/Light Detail Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="relative h-44 rounded-2xl overflow-hidden bg-slate-900 shadow">
            <img
              src={tournament.bannerUrl}
              alt={tournament.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#081730]/90 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-3 right-3 text-white">
              <p className="text-[11px] font-bold text-amber-300">
                {tournament.gameCategory} · {tournament.matchType.toUpperCase()}
              </p>
              <p className="font-display text-base font-extrabold">{tournament.name}</p>
            </div>
          </div>

          {/* Time Left Box */}
          <div className="rounded-xl bg-white border border-slate-200 shadow-sm px-4 py-3 text-center text-sm font-semibold text-slate-700 font-mono tabular-nums">
            Status: {tournament.matchStatus} · {availableSlots} / {tournament.totalSlots} Spots Open
          </div>

          {/* Blue Title */}
          <h3 className="font-display text-base sm:text-lg font-extrabold text-[#3693df] leading-snug">
            {tournament.name} - ID#{tournament.code}
          </h3>

          {/* Bordered Metric Grid matching Screenshot 6 */}
          <div className="space-y-2.5 text-center">
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white border border-slate-300 p-2.5 rounded-lg">
                <p className="text-xs text-slate-500">Team:</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5">{tournament.matchType}</p>
              </div>
              <div className="bg-white border border-slate-300 p-2.5 rounded-lg">
                <p className="text-xs text-slate-500">Mode:</p>
                <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 uppercase">
                  {tournament.gameMode}
                </p>
              </div>
              <div className="bg-white border border-slate-300 p-2.5 rounded-lg">
                <p className="text-xs text-slate-500">Map:</p>
                <p className="text-sm font-bold text-slate-900 mt-0.5 uppercase">
                  {tournament.mapName}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="bg-white border border-slate-300 p-2.5 rounded-lg flex items-center justify-center gap-1.5 text-sm">
                <span className="text-slate-500">Match Type:</span>
                <span className="font-bold text-slate-900">
                  {tournament.entryFee === 0 ? 'Free' : 'Paid'}
                </span>
              </div>
              <div className="bg-white border border-slate-300 p-2.5 rounded-lg flex items-center justify-center gap-1.5 text-sm">
                <span className="text-slate-500">Entry Fee:</span>
                <CoinIcon size={16} />
                <span className="font-mono font-bold text-slate-900">{tournament.entryFee}</span>
              </div>
            </div>

            <div className="bg-white border border-slate-300 p-2.5 rounded-lg text-sm">
              <span className="text-slate-500 mr-1.5">Match Schedule:</span>
              <span className="font-bold text-slate-900 font-mono tabular-nums">
                {tournament.matchDate} at {tournament.matchTime}
              </span>
            </div>
          </div>

          {/* Prize Details */}
          <div>
            <h4 className="font-display text-base font-bold text-[#3693df] mb-2">Prize Details</h4>
            <div className="bg-white border border-slate-300 rounded-lg p-3.5 space-y-1.5 text-sm font-semibold text-slate-800">
              {tournament.prizeDistribution.map((tier) => (
                <div key={tier.rank} className="flex items-center justify-between">
                  <span>{tier.rank}</span>
                  <span className="font-mono text-[#163868]">{tier.reward}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Rules & Participants */}
          <div className="bg-white border border-slate-300 rounded-lg p-3.5 space-y-2">
            <h4 className="font-display text-sm font-bold text-[#163868]">Rules & Instructions</h4>
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
              {tournament.rules.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <p className="text-xs text-slate-600 pt-1 border-t border-slate-200">
              {tournament.matchInstructions}
            </p>
          </div>

          <div className="bg-white border border-slate-300 rounded-lg p-3.5">
            <p className="text-xs font-bold text-[#163868] mb-2 inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" />
              Joined Players ({tournament.joinedCount}/{tournament.totalSlots})
            </p>
            {tournament.participants.length === 0 ? (
              <p className="text-xs text-slate-500">No players seated yet. Pick Team 1 now!</p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-36 overflow-y-auto text-xs">
                {tournament.participants.map((p, idx) => (
                  <div key={`${p.username}-${idx}`} className="py-1.5 flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      {p.username} · {p.teamName}
                    </span>
                    <span className="font-mono text-slate-500">{p.gameUidMasked}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Lime Green CTA matching Screenshot 6 */}
        <div className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0">
          {tournament.isUserJoined ? (
            <>
              <button
                type="button"
                onClick={() => onOpenRoom(tournament)}
                className="flex-1 min-h-[48px] rounded-xl bg-[#081730] hover:bg-[#10264a] text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <KeyRound className="w-4 h-4" />
                <span>View Room ID & Password</span>
              </button>
              {canLeave && (
                <button
                  type="button"
                  disabled={leaving}
                  onClick={handleLeave}
                  className="min-h-[48px] px-4 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 font-semibold text-xs inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{leaving ? '...' : 'Refund'}</span>
                </button>
              )}
            </>
          ) : canJoin ? (
            <button
              type="button"
              onClick={() => onJoin(tournament)}
              className="w-full min-h-[48px] rounded-xl bg-[#7ad300] hover:bg-[#6ec000] text-slate-950 font-extrabold text-base shadow-sm transition-colors"
            >
              Join Match
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[48px] rounded-xl bg-slate-200 text-slate-700 font-bold text-sm"
            >
              Match {tournament.matchStatus}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
