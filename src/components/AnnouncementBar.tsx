import { Megaphone } from 'lucide-react';
import type { AnnouncementItem } from '../types';

interface AnnouncementBarProps {
  announcements: AnnouncementItem[];
  onReadRules: () => void;
}

export function AnnouncementBar({ announcements, onReadRules }: AnnouncementBarProps) {
  const tickerText =
    announcements.length > 0
      ? announcements.map((a) => a.message).join('   ·   ')
      : 'CLICK HERE TO READ RULES !! Keep POV Screen Recording for 24 hours after every match.';

  return (
    <button
      type="button"
      onClick={onReadRules}
      aria-label="Read tournament rules and announcements"
      className="w-full rounded-xl bg-[#102240] hover:bg-[#142a4e] border border-white/10 overflow-hidden flex items-stretch text-left transition-colors shadow-sm"
    >
      <div className="w-12 sm:w-14 bg-[#273c5e] flex items-center justify-center shrink-0 border-r border-white/10">
        <Megaphone className="w-5 h-5 text-white" />
      </div>
      <div className="flex-1 py-3 px-3 overflow-hidden">
        <div className="animate-marquee text-xs sm:text-sm font-medium text-slate-100 whitespace-nowrap">
          <span className="pr-12">{tickerText}</span>
          <span aria-hidden="true" className="pr-12">
            {tickerText}
          </span>
        </div>
      </div>
    </button>
  );
}
