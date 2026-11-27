import { CheckCheck, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { NotificationItem, UserProfile } from '../types';

interface NotificationsViewProps {
  user: UserProfile | null;
  notifications: NotificationItem[];
  onRefreshSummary: () => Promise<void>;
  onOpenAuth: () => void;
}

export function NotificationsView({
  user,
  notifications,
  onRefreshSummary,
  onOpenAuth,
}: NotificationsViewProps) {
  const [filter, setFilter] = useState<'all' | 'unread' | 'read'>('all');

  const visible = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'read') return n.read;
    return true;
  });

  const handleMarkOne = async (id: string) => {
    await api.markNotificationRead(id);
    await onRefreshSummary();
  };

  const handleMarkAll = async () => {
    await api.markAllNotificationsRead();
    await onRefreshSummary();
  };

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      {/* Official Rules Card matching Screenshot 4 */}
      <div className="rounded-2xl bg-white text-slate-900 p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-center gap-2 text-center font-display text-base sm:text-lg font-extrabold text-slate-900">
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
          <span>HACKERS & POV RULES UPDATE</span>
          <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
        </div>

        <div className="space-y-3 text-sm text-slate-800 leading-relaxed">
          <p>
            <strong>POV / Screen Recording:</strong> Every player must keep their match POV / screen recording saved for at least 24 hours after match completion.
          </p>
          <p>
            <strong>Device & Verification Check:</strong> If staff requests POV or device verification within 24 hours, players must submit footage from the exact device used in the match.
          </p>
          <p>
            <strong>Free Fire MAX Only:</strong> Play strictly on Free Fire MAX. Modified clients, scripts, or unfair files lead to a permanent ban with no unban chance.
          </p>
          <p>
            <strong>Room Credentials Security:</strong> Room ID and Password are visible only to registered participants 5–15 minutes prior to match launch.
          </p>
        </div>
      </div>

      {/* Personal Notifications Feed */}
      {!user ? (
        <div className="rounded-2xl bg-[#102240] border border-white/15 p-6 text-center space-y-3">
          <p className="text-sm text-slate-200">
            Sign in to see your personal room releases, reward credits, and match reminders.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[42px] px-5 rounded-xl bg-[#489cf2] text-white font-bold text-sm"
          >
            Sign In / Register
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#102240] border border-white/15">
              {(['all', 'unread', 'read'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilter(tab)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold capitalize ${
                    filter === tab ? 'bg-[#489cf2] text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
            {notifications.some((n) => !n.read) && (
              <button
                type="button"
                onClick={handleMarkAll}
                className="min-h-[36px] px-3 rounded-xl bg-[#102240] border border-white/15 text-sky-300 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <CheckCheck className="w-4 h-4" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>

          {visible.length === 0 ? (
            <div className="rounded-2xl bg-[#102240] border border-white/15 p-6 text-center text-sm text-slate-300">
              No personal notifications in this filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 rounded-2xl bg-white text-slate-900 overflow-hidden shadow">
              {visible.map((item) => (
                <div
                  key={item.id}
                  className={`p-4 flex items-start justify-between gap-3 ${
                    item.read ? 'opacity-75' : 'bg-sky-50/70'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#1e88e5]">
                      {item.category} · {new Date(item.createdAt).toLocaleString()}
                    </p>
                    <h3 className="font-display text-sm font-bold text-slate-900 mt-0.5">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-700 mt-1">{item.message}</p>
                  </div>
                  {!item.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkOne(item.id)}
                      className="min-h-[34px] px-3 rounded-lg bg-[#489cf2] text-white text-xs font-semibold shrink-0"
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
