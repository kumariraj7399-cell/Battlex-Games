import { Trophy, Medal } from 'lucide-react';
import { useState } from 'react';
import type { LeaderboardEntry } from '../types';

interface LeaderboardViewProps {
  leaderboard: {
    Global: LeaderboardEntry[];
    Weekly: LeaderboardEntry[];
    Monthly: LeaderboardEntry[];
  };
  currentUsername?: string;
}

export function LeaderboardView({ leaderboard, currentUsername }: LeaderboardViewProps) {
  const [scope, setScope] = useState<'Global' | 'Weekly' | 'Monthly'>('Global');
  const entries = leaderboard[scope] || [];
  const topThree = entries.slice(0, 3);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-white">Top Players Leaderboard</h2>
          <p className="text-xs sm:text-sm text-slate-300">
            All registered players ranked automatically by top wallet balance, wins, losses, kills, and total winnings.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-[#0b1b3a] border border-cyan-400/30 self-start">
          {(['Global', 'Weekly', 'Monthly'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setScope(tab)}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                scope === tab
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {entries.length === 0 ? (
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-8 text-center text-sm text-slate-300">
          No registered players ranked yet. All player balances, wins, losses, and winnings appear here automatically.
        </div>
      ) : (
        <>
          {/* Top 3 Podium Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {topThree.map((entry) => (
              <div
                key={`${scope}-${entry.rank}-${entry.username}`}
                className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 flex items-center justify-between gap-3 shadow-md"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-mono font-bold text-sm shrink-0 ${
                      entry.rank === 1
                        ? 'bg-amber-400 text-slate-950'
                        : entry.rank === 2
                          ? 'bg-slate-200 text-slate-900'
                          : 'bg-orange-200 text-slate-900'
                    }`}
                  >
                    #{entry.rank}
                  </div>
                  <div className="min-w-0">
                    <p className="font-display font-bold text-slate-900 truncate">{entry.username}</p>
                    <p className="text-xs font-mono text-slate-500">
                      {entry.totalWins}W · {entry.totalLosses}L · {entry.totalKills}K
                    </p>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono tabular-nums font-bold text-blue-700 text-sm inline-flex items-center gap-1">
                    <Trophy className="w-3.5 h-3.5 text-amber-500" />
                    ₹{(entry.walletBalance ?? 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500">
                    Won ₹{(entry.totalEarnings ?? 0).toLocaleString()} · {entry.totalMatches}M
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Full Live Leaderboard Table */}
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-cyan-400/20 bg-[#0e2450] text-slate-300">
                    <th className="py-3 px-4 font-semibold">Rank</th>
                    <th className="py-3 px-4 font-semibold">Player</th>
                    <th className="py-3 px-4 font-semibold text-right">Balance</th>
                    <th className="py-3 px-4 font-semibold text-right">Total Won</th>
                    <th className="py-3 px-4 font-semibold text-right">Matches</th>
                    <th className="py-3 px-4 font-semibold text-right">Wins</th>
                    <th className="py-3 px-4 font-semibold text-right">Losses</th>
                    <th className="py-3 px-4 font-semibold text-right">Kills</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-cyan-400/15">
                  {entries.map((row) => {
                    const isMe = currentUsername && row.username.toLowerCase() === currentUsername.toLowerCase();
                    return (
                      <tr
                        key={`${scope}-${row.rank}-${row.username}`}
                        className={isMe ? 'bg-cyan-400/10' : 'hover:bg-white/5'}
                      >
                        <td className="py-3 px-4 font-mono tabular-nums font-bold text-cyan-300">
                          #{row.rank}
                        </td>
                        <td className="py-3 px-4 font-semibold text-white">
                          <span className="inline-flex items-center gap-1.5">
                            {row.rank <= 3 && <Medal className="w-3.5 h-3.5 text-amber-400" />}
                            {row.username}
                            {isMe && <span className="text-xs text-cyan-300 font-normal">(You)</span>}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right font-bold text-emerald-300">
                          ₹{(row.walletBalance ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right font-semibold text-cyan-300">
                          ₹{(row.totalEarnings ?? 0).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                          {row.totalMatches}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right text-emerald-300">
                          {row.totalWins}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right text-rose-300">
                          {row.totalLosses ?? 0}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-right text-slate-200">
                          {row.totalKills ?? 0}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
