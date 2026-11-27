import { Shield, KeyRound } from 'lucide-react';
import { useState } from 'react';
import type { Tournament } from '../types';
import { CoinIcon } from './CoinIcon';

interface TournamentCardProps {
  tournament: Tournament;
  onOpenDetails: (tournament: Tournament) => void;
  onJoinClick: (tournament: Tournament) => void;
  onOpenRoom: (tournament: Tournament) => void;
}

export function TournamentCard({
  tournament,
  onOpenDetails,
  onJoinClick,
  onOpenRoom,
}: TournamentCardProps) {
  const [imgError, setImgError] = useState(false);
  const availableSlots = Math.max(0, tournament.totalSlots - tournament.joinedCount);
  const fillPercent = Math.min(
    100,
    Math.round((tournament.joinedCount / Math.max(1, tournament.totalSlots)) * 100),
  );

  const canJoin =
    !tournament.isUserJoined &&
    tournament.registrationStatus === 'Open' &&
    tournament.matchStatus !== 'Completed' &&
    tournament.matchStatus !== 'Cancelled' &&
    availableSlots > 0;

  return (
    <article
      onClick={() => onOpenDetails(tournament)}
      className="rounded-2xl bg-white text-slate-900 shadow-lg overflow-hidden flex flex-col cursor-pointer transition-transform duration-200 hover:-translate-y-0.5"
    >
      {/* Top Full-Bleed Contest Banner */}
      <div className="relative h-40 bg-slate-900 overflow-hidden">
        {!imgError ? (
          <img
            src={tournament.bannerUrl}
            alt={tournament.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#0e2d66] to-[#081730] flex items-center justify-center">
            <Shield className="w-10 h-10 text-sky-400/50" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#081730]/90 via-[#081730]/25 to-transparent" />
        <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between text-[11px] font-bold text-white">
          <span className="px-2 py-0.5 rounded bg-black/55 backdrop-blur-sm">
            FREE FIRE MAX
          </span>
          <span className="px-2 py-0.5 rounded bg-[#489cf2] text-white">
            {tournament.matchType.toUpperCase()}
          </span>
        </div>
        <div className="absolute bottom-2.5 left-3 right-3 text-white">
          <p className="font-display text-sm sm:text-base font-extrabold tracking-wide uppercase drop-shadow">
            {tournament.gameCategory} TOURNAMENT
          </p>
        </div>
      </div>

      {/* White Card Details matching Screenshot 9 */}
      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <h3 className="font-display text-base font-extrabold text-[#163868] leading-snug">
            {tournament.name} #{tournament.code}
          </h3>
          <p className="text-xs text-slate-600 mt-1 font-medium font-mono tabular-nums">
            Time : {tournament.matchDate} at {tournament.matchTime}
          </p>
        </div>

        {/* Row 1: PRIZE POOL | PER KILL | ENTRY FEE */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">PRIZE POOL</p>
            <p className="font-mono tabular-nums text-sm font-extrabold text-slate-900 inline-flex items-center justify-center gap-1 mt-0.5">
              <CoinIcon size={16} />
              {tournament.prizePool}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">PER KILL</p>
            <p className="font-mono tabular-nums text-sm font-extrabold text-slate-900 inline-flex items-center justify-center gap-1 mt-0.5">
              <CoinIcon size={16} />
              {tournament.perKillReward}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">ENTRY FEE</p>
            <p className="font-mono tabular-nums text-sm font-extrabold text-slate-900 inline-flex items-center justify-center gap-1 mt-0.5">
              <CoinIcon size={16} />
              {tournament.entryFee}
            </p>
          </div>
        </div>

        {/* Row 2: TYPE | ENTRY PER PLAYER | MAP */}
        <div className="grid grid-cols-3 gap-2 pt-1 text-center border-t border-slate-100">
          <div>
            <p className="text-[11px] font-semibold text-slate-500">TYPE</p>
            <p className="text-xs font-extrabold text-slate-900 mt-0.5 uppercase">
              {tournament.gameMode}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">ENTRY PER PLAYER</p>
            <p className="font-mono tabular-nums text-xs font-extrabold text-slate-900 mt-0.5">
              {tournament.entryFee}
            </p>
          </div>
          <div>
            <p className="text-[11px] font-semibold text-slate-500">MAP</p>
            <p className="text-xs font-extrabold text-slate-900 mt-0.5 uppercase">
              {tournament.mapName}
            </p>
          </div>
        </div>

        {tournament.winnerInfo && (
          <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
            {tournament.winnerInfo}
          </p>
        )}

        {/* Bottom Progress + Join Button */}
        <div className="mt-auto pt-2 flex items-center justify-between gap-3">
          <div className="flex-1 min-w-0">
            <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden mb-1.5">
              <div
                className="h-full rounded-full bg-amber-400 transition-all duration-300"
                style={{ width: `${fillPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-semibold font-mono tabular-nums">
              <span className="text-amber-600">Only {availableSlots} Spot Left</span>
              <span className="text-slate-700">
                {tournament.joinedCount}/{tournament.totalSlots}
              </span>
            </div>
          </div>

          {tournament.isUserJoined ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenRoom(tournament);
              }}
              className="min-h-[38px] px-4 rounded-lg bg-[#0c2650] hover:bg-[#143770] text-white text-xs font-bold inline-flex items-center gap-1 shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Room</span>
            </button>
          ) : canJoin ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJoinClick(tournament);
              }}
              className="min-h-[38px] px-5 rounded-lg bg-[#489cf2] hover:bg-[#348be6] text-white text-xs sm:text-sm font-bold shrink-0 shadow-sm"
            >
              Join
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails(tournament);
              }}
              className="min-h-[38px] px-4 rounded-lg bg-slate-200 text-slate-700 text-xs font-bold shrink-0"
            >
              {tournament.matchStatus === 'Completed' ? 'Result' : 'Closed'}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
