import { useState } from 'react';
import type { Tournament } from '../types';
import { TournamentCard } from './TournamentCard';

interface ContestsListViewProps {
  categoryTitle: string;
  tournaments: Tournament[];
  initialTab?: 'Ongoing' | 'Upcoming' | 'Resulted';
  onOpenDetails: (tournament: Tournament) => void;
  onJoinClick: (tournament: Tournament) => void;
  onOpenRoom: (tournament: Tournament) => void;
}

export function ContestsListView({
  categoryTitle,
  tournaments,
  initialTab = 'Upcoming',
  onOpenDetails,
  onJoinClick,
  onOpenRoom,
}: ContestsListViewProps) {
  const [tab, setTab] = useState<'Ongoing' | 'Upcoming' | 'Resulted'>(initialTab);

  const filtered = tournaments.filter((t) => {
    if (tab === 'Ongoing') return t.matchStatus === 'Ongoing';
    if (tab === 'Upcoming') return t.matchStatus === 'Upcoming';
    return t.matchStatus === 'Completed' || t.matchStatus === 'Cancelled';
  });

  return (
    <div className="space-y-4">
      {/* 3-Tab Sub-Header matching screenshot */}
      <div className="-mx-3 sm:-mx-6 -mt-4 sm:-mt-6 bg-[#081730] border-b border-white/10 px-4">
        <div className="max-w-4xl mx-auto grid grid-cols-3">
          {(['Ongoing', 'Upcoming', 'Resulted'] as const).map((item) => {
            const active = tab === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`relative min-h-[46px] text-sm font-semibold transition-colors ${
                  active ? 'text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <span>{item}</span>
                {active && (
                  <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-24 h-0.5 bg-white rounded-full" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl bg-[#102240] border border-white/15 p-8 text-center space-y-2 mt-4">
          <p className="font-display text-base font-bold text-white">
            No {tab.toLowerCase()} contests in {categoryTitle}
          </p>
          <p className="text-xs sm:text-sm text-slate-300">
            Switch tabs above or browse another game mode from Home.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
          {filtered.map((tournament) => (
            <TournamentCard
              key={tournament.id}
              tournament={tournament}
              onOpenDetails={onOpenDetails}
              onJoinClick={onJoinClick}
              onOpenRoom={onOpenRoom}
            />
          ))}
        </div>
      )}
    </div>
  );
}
