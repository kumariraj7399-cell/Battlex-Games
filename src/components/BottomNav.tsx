import { Gift, Trophy, Home, MoreHorizontal } from 'lucide-react';
import type { AppView } from '../types';

interface BottomNavProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

export function BottomNav({ activeView, onNavigate }: BottomNavProps) {
  const items: Array<{ id: AppView; label: string; Icon: typeof Home }> = [
    { id: 'earn', label: 'Earn', Icon: Gift },
    { id: 'leaderboard', label: 'Leaderboard', Icon: Trophy },
    { id: 'home', label: 'Home', Icon: Home },
    { id: 'menu', label: 'Menu', Icon: MoreHorizontal },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 h-16 pb-safe bg-[#081730] border-t border-white/15 shadow-[0_-4px_20px_rgba(0,0,0,0.45)]"
    >
      <div className="max-w-3xl mx-auto h-full grid grid-cols-4 items-center">
        {items.map(({ id, label, Icon }) => {
          const isActive =
            activeView === id ||
            (id === 'home' && activeView === 'contests') ||
            (id === 'menu' &&
              ['matches', 'wallet', 'profile', 'notifications', 'support', 'manage'].includes(
                activeView,
              ));
          return (
            <button
              key={id}
              type="button"
              onClick={() => onNavigate(id)}
              className={`relative h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                isActive ? 'text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.5]' : 'stroke-[1.9]'}`} />
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {label}
              </span>
              {isActive && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-10 h-0.5 rounded-full bg-white" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
