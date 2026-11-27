import { Bell, ChevronLeft, LogIn, Shield } from 'lucide-react';
import type { AppView, UserProfile } from '../types';
import { AvatarBadge } from './AvatarBadge';
import { CoinIcon } from './CoinIcon';

interface HeaderProps {
  user: UserProfile | null;
  unreadCount: number;
  activeView: AppView;
  appName?: string;
  appLogoUrl?: string;
  subTitle?: string;
  onBack?: () => void;
  onNavigate: (view: AppView) => void;
  onOpenAuth: () => void;
}

export function Header({
  user,
  unreadCount,
  activeView,
  appName,
  appLogoUrl,
  subTitle,
  onBack,
  onNavigate,
  onOpenAuth,
}: HeaderProps) {
  const isRootTab = activeView === 'home' || activeView === 'earn' || activeView === 'leaderboard';
  const brandTitle = appName?.trim() || 'Battles Game';
  const isPrivileged = user && (user.role === 'super_admin' || user.role === 'admin' || user.role === 'staff');

  const resolvedTitle =
    subTitle ||
    (activeView === 'menu'
      ? 'Menu'
      : activeView === 'matches'
        ? 'My Matches'
        : activeView === 'wallet'
          ? 'Wallet'
          : activeView === 'profile'
            ? 'My Profile'
            : activeView === 'notifications'
              ? 'Notification'
              : activeView === 'support'
                ? 'Contact Us'
                : activeView === 'manage'
                  ? 'Admin Control Panel'
                  : brandTitle);

  return (
    <header className="sticky top-0 z-40 h-14 bg-[#081730]/95 backdrop-blur-md border-b border-white/10 shadow-md">
      <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-3">
        {!isRootTab ? (
          <>
            <button
              type="button"
              onClick={onBack || (() => onNavigate('home'))}
              aria-label="Go back"
              className="min-w-[44px] min-h-[44px] -ml-2 rounded-xl hover:bg-white/10 flex items-center justify-center text-white transition-colors shrink-0"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <h1 className="font-display text-base sm:text-lg font-bold text-white truncate text-center flex-1">
              {resolvedTitle}
            </h1>
            <div className="min-w-[44px] shrink-0 flex items-center justify-end gap-1.5">
              {isPrivileged && activeView !== 'manage' && (
                <button
                  type="button"
                  onClick={() => onNavigate('manage')}
                  aria-label="Open Admin Panel"
                  className="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-200 text-xs font-bold inline-flex items-center gap-1"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Admin</span>
                </button>
              )}
              {user && activeView !== 'wallet' && (
                <button
                  type="button"
                  onClick={() => onNavigate('wallet')}
                  aria-label="Wallet"
                  className="px-2 py-1 rounded-full bg-[#10264a] border border-white/15 flex items-center gap-1 text-xs font-mono font-bold text-white"
                >
                  <CoinIcon size={16} />
                  <span className="tabular-nums">{user.walletBalance}</span>
                </button>
              )}
            </div>
          </>
        ) : (
          <>
            {/* Home / Root Bar */}
            <button
              type="button"
              onClick={() => (user ? onNavigate('profile') : onNavigate('home'))}
              className="flex items-center gap-2.5 min-h-[44px] shrink-0 text-left rounded-xl pr-1"
            >
              {appLogoUrl ? (
                <img
                  src={appLogoUrl}
                  alt={brandTitle}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border-2 border-amber-400/80 bg-slate-900 shrink-0"
                />
              ) : (
                <AvatarBadge avatarId={user?.avatarId || 'crest-cyan'} size="sm" />
              )}
              <span className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap">
                {brandTitle}
              </span>
            </button>

            <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300">
              {(
                [
                  { id: 'home', label: 'Home' },
                  { id: 'matches', label: 'My Matches' },
                  { id: 'leaderboard', label: 'Leaderboard' },
                  { id: 'earn', label: 'Earn' },
                  { id: 'support', label: 'Support' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                    activeView === item.id
                      ? 'border-white text-white font-semibold'
                      : 'border-transparent hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              {isPrivileged && (
                <button
                  type="button"
                  onClick={() => onNavigate('manage')}
                  aria-label="Admin Panel"
                  className="min-h-[38px] px-2.5 sm:px-3 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/60 text-amber-200 font-bold text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </button>
              )}

              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('wallet')}
                    aria-label="Open Wallet"
                    className="min-h-[38px] px-3 rounded-full bg-[#13294d] hover:bg-[#193563] border border-white/20 flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white transition-colors whitespace-nowrap"
                  >
                    <CoinIcon size={18} />
                    <span className="font-mono tabular-nums">{user.walletBalance}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigate('notifications')}
                    aria-label={`Notifications (${unreadCount} unread)`}
                    className="relative w-10 h-10 rounded-full bg-white hover:bg-slate-100 text-[#081730] flex items-center justify-center shadow-sm transition-colors shrink-0"
                  >
                    <Bell className="w-5 h-5 fill-[#081730]" />
                    {unreadCount > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white font-mono text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {unreadCount > 9 ? '9+' : unreadCount}
                      </span>
                    )}
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#489cf2] hover:bg-[#388ce3] text-white font-semibold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('notifications')}
                    aria-label="Rules and Notifications"
                    className="w-10 h-10 rounded-full bg-white hover:bg-slate-100 text-[#081730] flex items-center justify-center shadow-sm shrink-0"
                  >
                    <Bell className="w-5 h-5 fill-[#081730]" />
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
}
