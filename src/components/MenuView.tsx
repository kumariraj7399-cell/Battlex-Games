import {
  User,
  Wallet,
  BarChart3,
  Trophy,
  Bell,
  Headphones,
  HelpCircle,
  Info,
  Lock,
  ShieldCheck,
  Power,
  ChevronRight,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { AppView, UserProfile } from '../types';
import { CoinIcon } from './CoinIcon';

export type InfoDocType = 'rules' | 'privacy' | 'terms' | 'about' | 'faq';

interface MenuViewProps {
  user: UserProfile | null;
  onNavigate: (view: AppView) => void;
  onOpenInfo: (doc: InfoDocType) => void;
  onUserUpdate: (user: UserProfile) => void;
  onLogout: () => void;
  onOpenAuth: () => void;
}

export function MenuView({
  user,
  onNavigate,
  onOpenInfo,
  onUserUpdate,
  onLogout,
  onOpenAuth,
}: MenuViewProps) {
  const [noticeBusy, setNoticeBusy] = useState(false);

  const toggleNotice = async () => {
    if (!user) {
      onOpenAuth();
      return;
    }
    setNoticeBusy(true);
    try {
      const res = await api.updateProfile({
        importanceNoticeEnabled: !user.importanceNoticeEnabled,
      });
      onUserUpdate(res.user);
    } finally {
      setNoticeBusy(false);
    }
  };

  const primaryRows: Array<{
    label: string;
    Icon: typeof User;
    action: () => void;
  }> = [
    { label: 'My Profile', Icon: User, action: () => onNavigate('profile') },
    { label: 'My Wallet', Icon: Wallet, action: () => onNavigate('wallet') },
    { label: 'My Statistics', Icon: BarChart3, action: () => onNavigate('matches') },
    { label: 'Top Players', Icon: Trophy, action: () => onNavigate('leaderboard') },
    { label: 'Notifications', Icon: Bell, action: () => onNavigate('notifications') },
    { label: 'Contact Us', Icon: Headphones, action: () => onNavigate('support') },
  ];

  const secondaryRows: Array<{
    label: string;
    Icon: typeof HelpCircle;
    action: () => void;
  }> = [
    { label: 'FAQ', Icon: HelpCircle, action: () => onOpenInfo('faq') },
    { label: 'About Us', Icon: Info, action: () => onOpenInfo('about') },
    { label: 'Privacy Policy', Icon: Lock, action: () => onOpenInfo('privacy') },
    { label: 'Terms & Conditions', Icon: ShieldCheck, action: () => onOpenInfo('terms') },
  ];

  return (
    <div className="-mx-3 sm:-mx-6 -my-4 sm:-my-6 px-4 sm:px-6 py-6 bg-[#f3f6fb] text-slate-900 min-h-[calc(100vh-7.5rem)]">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Centered Avatar with Yellow Ring + Blue Username matching Screenshot 1 */}
        <div className="flex flex-col items-center text-center pt-1">
          <div className="w-24 h-24 rounded-full p-1.5 bg-[#f7ca18] border-4 border-[#0f172a] shadow-md flex items-center justify-center">
            <div className="w-full h-full rounded-full bg-[#3a84f0] flex items-center justify-center">
              <User className="w-10 h-10 text-white fill-white" />
            </div>
          </div>
          <h2 className="font-display text-xl font-extrabold text-[#1e88e5] mt-3">
            {user ? user.username : 'Guest Player'}
          </h2>
          {!user && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="mt-2 min-h-[38px] px-4 rounded-full bg-[#1e88e5] text-white text-xs font-bold shadow-sm"
            >
              Sign In / Register
            </button>
          )}
        </div>

        {/* 3-Column White Stats Card matching Screenshot 1 */}
        <div className="rounded-2xl bg-white shadow-sm border border-slate-100 py-4 px-2 grid grid-cols-3 divide-x divide-slate-200 text-center">
          <div>
            <p className="font-display text-xl font-extrabold text-[#1e88e5] tabular-nums">
              {user?.totalMatches ?? 0}
            </p>
            <p className="text-xs text-slate-500 font-medium mt-0.5">Matches Played</p>
          </div>
          <div>
            <p className="font-display text-xl font-extrabold text-[#1e88e5] tabular-nums">
              {user?.totalKills ?? 0}
            </p>
            <p className="text-xs text-slate-500 font-medium mt-0.5">Total Kills</p>
          </div>
          <div>
            <p className="font-display text-xl font-extrabold text-[#1e88e5] tabular-nums inline-flex items-center justify-center gap-1">
              <CoinIcon size={18} />
              <span>{user?.totalEarnings ?? 0}</span>
            </p>
            <p className="text-xs text-slate-500 font-medium mt-0.5">Total Earning</p>
          </div>
        </div>

        {/* Menu List Cards matching Screenshots 1 & 2 */}
        <div className="space-y-2.5">
          {primaryRows.map(({ label, Icon, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-white hover:bg-slate-50 shadow-sm border border-slate-100 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <Icon className="w-5 h-5 text-[#1e88e5] shrink-0" />
                <span className="text-sm sm:text-base font-medium text-slate-800">{label}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}

          {/* Importance Notice Toggle Row (Screenshot 2) */}
          <div className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-white shadow-sm border border-slate-100 flex items-center justify-between gap-3">
            <span className="flex items-center gap-3.5">
              <Bell className="w-5 h-5 text-[#1e88e5] shrink-0" />
              <span className="text-sm sm:text-base font-medium text-slate-800">
                Importance Notice
              </span>
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={user?.importanceNoticeEnabled ?? true}
              disabled={noticeBusy}
              onClick={toggleNotice}
              className={`w-12 h-7 rounded-full p-1 transition-colors flex items-center ${
                (user?.importanceNoticeEnabled ?? true) ? 'bg-[#1e88e5] justify-end' : 'bg-slate-300 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow" />
            </button>
          </div>

          {secondaryRows.map(({ label, Icon, action }) => (
            <button
              key={label}
              type="button"
              onClick={action}
              className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-white hover:bg-slate-50 shadow-sm border border-slate-100 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <Icon className="w-5 h-5 text-[#1e88e5] shrink-0" />
                <span className="text-sm sm:text-base font-medium text-slate-800">{label}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          ))}

          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="w-full min-h-[54px] px-4 py-3 rounded-xl bg-white hover:bg-rose-50 shadow-sm border border-slate-100 flex items-center justify-between gap-3 text-left transition-colors"
            >
              <span className="flex items-center gap-3.5">
                <Power className="w-5 h-5 text-[#1e88e5] shrink-0" />
                <span className="text-sm sm:text-base font-medium text-slate-800">Logout</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
