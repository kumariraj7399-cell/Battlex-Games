import { useState } from 'react';
import {
  Activity,
  Award,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Gamepad2,
  LifeBuoy,
  ShieldAlert,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import type { ManageOverviewResponse } from '../../api/client';
import { fmtDate, type AdminSectionId } from './adminUtils';

interface AdminDashboardTabProps {
  data: ManageOverviewResponse;
  onNavigateSection: (sec: AdminSectionId) => void;
}

export function AdminDashboardTab({ data, onNavigateSection }: AdminDashboardTabProps) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const { kpis, analytics } = data;
  const series = analytics[period];
  const maxVal = Math.max(1, ...series.users, ...series.tournaments);

  const statCards: Array<{
    label: string;
    value: number;
    icon: typeof Users;
    accent: string;
    section?: AdminSectionId;
  }> = [
    { label: 'Total Registered Users', value: kpis.totalUsers, icon: Users, accent: 'text-cyan-400', section: 'users' },
    { label: 'Active Users', value: kpis.activeUsers, icon: UserCheck, accent: 'text-emerald-400', section: 'users' },
    { label: 'Blocked / Restricted', value: kpis.blockedUsers, icon: ShieldAlert, accent: 'text-rose-400', section: 'users' },
    { label: 'Total Staff Members', value: kpis.totalStaff, icon: UserPlus, accent: 'text-amber-400', section: 'staff' },
    { label: 'Total Tournaments', value: kpis.totalTournaments, icon: Trophy, accent: 'text-cyan-400', section: 'tournaments' },
    { label: 'Ongoing Tournaments', value: kpis.ongoingTournaments, icon: Activity, accent: 'text-emerald-400', section: 'tournaments' },
    { label: 'Upcoming Tournaments', value: kpis.upcomingTournaments, icon: CalendarClock, accent: 'text-sky-400', section: 'tournaments' },
    { label: 'Completed Tournaments', value: kpis.completedTournaments, icon: CheckCircle2, accent: 'text-emerald-300', section: 'tournaments' },
    { label: 'Cancelled Tournaments', value: kpis.cancelledTournaments, icon: XCircle, accent: 'text-rose-300', section: 'tournaments' },
    { label: 'Registered Players', value: kpis.totalRegisteredPlayers, icon: Gamepad2, accent: 'text-cyan-300', section: 'tournaments' },
    { label: 'Total Matches', value: kpis.totalMatches, icon: ClipboardList, accent: 'text-indigo-300', section: 'matches' },
    { label: 'Total Winners', value: kpis.totalWinners, icon: Award, accent: 'text-amber-300', section: 'results' },
    { label: 'Pending Results', value: kpis.pendingResults, icon: Activity, accent: 'text-amber-400', section: 'results' },
    { label: 'Support Tickets', value: kpis.totalTickets, icon: LifeBuoy, accent: 'text-cyan-400', section: 'support' },
  ];

  // Build SVG polyline points for User Growth
  const polyPoints = series.users
    .map((val, idx) => {
      const x = series.users.length <= 1 ? 150 : 20 + (idx / (series.users.length - 1)) * 260;
      const y = 96 - (val / maxVal) * 76;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => card.section && onNavigateSection(card.section)}
              className="rounded-xl bg-[#0b1b3a] hover:bg-[#10254f] border border-cyan-400/20 p-3.5 text-left transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <Icon className={`w-4 h-4 ${card.accent} shrink-0`} />
                <span className="font-mono text-xl font-bold text-white tabular-nums">
                  {card.value}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-2 leading-tight">{card.label}</p>
            </button>
          );
        })}
      </div>

      {/* Analytics Charts (Daily / Weekly / Monthly) */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Tournament Performance &amp; User Growth Analytics
            </h3>
            <p className="text-xs text-slate-400">
              Live statistics across registrations, matches, and player growth
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#061024] border border-white/10 self-start">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  period === p ? 'bg-cyan-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Tournament Bar Chart */}
          <div className="rounded-xl bg-[#061024] border border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">Tournament Volume ({period})</span>
              <span className="text-cyan-300 font-mono tabular-nums">
                {kpis.totalTournaments} total
              </span>
            </div>
            <svg viewBox="0 0 300 115" className="w-full h-36" role="img" aria-label="Tournament performance chart">
              <line x1="15" y1="98" x2="285" y2="98" stroke="#1e293b" strokeWidth="1" />
              {series.tournaments.map((val, idx) => {
                const count = series.tournaments.length;
                const slotW = 260 / Math.max(1, count);
                const barW = Math.min(26, slotW * 0.55);
                const x = 20 + idx * slotW + (slotW - barW) / 2;
                const barH = Math.max(4, (val / maxVal) * 76);
                const y = 98 - barH;
                return (
                  <g key={series.labels[idx]}>
                    <rect x={x} y={y} width={barW} height={barH} rx="4" fill="#22d3ee" opacity="0.85" />
                    <text
                      x={x + barW / 2}
                      y={y - 4}
                      textAnchor="middle"
                      fill="#cbd5e1"
                      fontSize="9"
                      fontFamily="monospace"
                    >
                      {val}
                    </text>
                    <text
                      x={x + barW / 2}
                      y="110"
                      textAnchor="middle"
                      fill="#94a3b8"
                      fontSize="8.5"
                    >
                      {series.labels[idx]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* User Growth Trend Line */}
          <div className="rounded-xl bg-[#061024] border border-white/10 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-white">User Growth ({period})</span>
              <span className="text-emerald-300 font-mono tabular-nums">
                {kpis.totalUsers} users
              </span>
            </div>
            <svg viewBox="0 0 300 115" className="w-full h-36" role="img" aria-label="User growth chart">
              <line x1="15" y1="98" x2="285" y2="98" stroke="#1e293b" strokeWidth="1" />
              <polyline
                fill="none"
                stroke="#34d399"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polyPoints}
              />
              {series.users.map((val, idx) => {
                const x = series.users.length <= 1 ? 150 : 20 + (idx / (series.users.length - 1)) * 260;
                const y = 96 - (val / maxVal) * 76;
                return (
                  <g key={series.labels[idx]}>
                    <circle cx={x} cy={y} r="3.5" fill="#34d399" />
                    <text x={x} y="110" textAnchor="middle" fill="#94a3b8" fontSize="8.5">
                      {series.labels[idx]}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* 4-Column Recent Feed Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Recent User Registrations */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">Recent User Registrations</h4>
            <button
              type="button"
              onClick={() => onNavigateSection('users')}
              className="text-xs text-cyan-300 hover:underline"
            >
              View All
            </button>
          </div>
          {data.users.length === 0 ? (
            <p className="text-xs text-slate-400">No registered users yet.</p>
          ) : (
            <div className="divide-y divide-white/10 text-xs">
              {data.users.slice(-5).reverse().map((u) => (
                <div key={u.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">@{u.username}</p>
                    <p className="text-slate-400">{u.email}</p>
                  </div>
                  <span className="font-mono text-slate-300">{u.registrationDate}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Tournament Registrations */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">Recent Tournament Entries</h4>
            <button
              type="button"
              onClick={() => onNavigateSection('tournaments')}
              className="text-xs text-cyan-300 hover:underline"
            >
              Manage
            </button>
          </div>
          {data.registrations.length === 0 ? (
            <p className="text-xs text-slate-400">No tournament entries yet.</p>
          ) : (
            <div className="divide-y divide-white/10 text-xs">
              {data.registrations.slice(0, 5).map((r) => (
                <div key={r.id} className="py-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">
                      {r.playerUsername} · #{r.tournamentCode}
                    </p>
                    <p className="text-slate-400">{r.tournamentName}</p>
                  </div>
                  <span className="font-mono text-emerald-300">₹{r.entryFee}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Admin & Staff Activities */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">Recent Activities</h4>
            <button
              type="button"
              onClick={() => onNavigateSection('security')}
              className="text-xs text-cyan-300 hover:underline"
            >
              Audit Logs
            </button>
          </div>
          {data.auditLogs.length === 0 ? (
            <p className="text-xs text-slate-400">No admin or staff activity recorded yet.</p>
          ) : (
            <div className="divide-y divide-white/10 text-xs">
              {data.auditLogs.slice(0, 5).map((a) => (
                <div key={a.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {a.action} · {a.target}
                    </p>
                    <p className="text-slate-400 truncate">
                      {a.actorUsername} ({a.module})
                    </p>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">{fmtDate(a.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Support Tickets */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold text-white">Recent Support Tickets</h4>
            <button
              type="button"
              onClick={() => onNavigateSection('support')}
              className="text-xs text-cyan-300 hover:underline"
            >
              Open Desk
            </button>
          </div>
          {data.tickets.length === 0 ? (
            <p className="text-xs text-slate-400">No support tickets yet.</p>
          ) : (
            <div className="divide-y divide-white/10 text-xs">
              {data.tickets.slice(0, 5).map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {t.id} · {t.subject}
                    </p>
                    <p className="text-slate-400">@{t.username}</p>
                  </div>
                  <span className="font-mono text-cyan-300 shrink-0">{t.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
