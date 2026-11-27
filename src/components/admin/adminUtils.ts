import type { StaffPermission, StaffRoleTitle } from '../../types';

export type AdminSectionId =
  | 'dashboard'
  | 'users'
  | 'staff'
  | 'tournaments'
  | 'matches'
  | 'results'
  | 'wallet'
  | 'rewards'
  | 'leaderboard'
  | 'banners'
  | 'announcements'
  | 'notifications'
  | 'support'
  | 'referrals'
  | 'games'
  | 'settings'
  | 'reports'
  | 'security'
  | 'backup'
  | 'profile';

export const STAFF_ROLE_OPTIONS: StaffRoleTitle[] = [
  'Tournament Manager',
  'Match Manager',
  'Result Manager',
  'User Support',
  'User Manager',
  'Finance Record Viewer',
  'Notification Manager',
];

export const STAFF_PERMISSION_OPTIONS: Array<{ key: StaffPermission; label: string }> = [
  { key: 'view_only', label: 'View Only' },
  { key: 'add_records', label: 'Add Records' },
  { key: 'edit_records', label: 'Edit Records' },
  { key: 'approve_records', label: 'Approve Records' },
  { key: 'manage_tournaments', label: 'Manage Tournaments' },
  { key: 'manage_matches', label: 'Manage Matches' },
  { key: 'manage_results', label: 'Manage Results' },
  { key: 'manage_tickets', label: 'Manage Support Tickets' },
];

export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const escapeCell = (val: string | number | boolean | null | undefined): string => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
