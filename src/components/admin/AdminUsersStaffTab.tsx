import { useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Plus,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { api, type ManageOverviewResponse } from '../../api/client';
import type {
  LoginHistoryEntry,
  MatchResultRecord,
  ReferralRecord,
  RegistrationRecord,
  StaffMember,
  StaffPermission,
  StaffRoleTitle,
  SupportTicket,
  UserProfile,
  WalletTransaction,
} from '../../types';
import {
  exportRowsToCsv,
  fmtDate,
  STAFF_PERMISSION_OPTIONS,
  STAFF_ROLE_OPTIONS,
} from './adminUtils';

interface AdminUsersStaffTabProps {
  section: 'users' | 'staff';
  data: ManageOverviewResponse;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AdminUsersStaffTab({
  section,
  data,
  isAdmin,
  onRefresh,
  onToast,
}: AdminUsersStaffTabProps) {
  // Users state
  const [userSearch, setUserSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [selectedUserDetail, setSelectedUserDetail] = useState<{
    user: UserProfile;
    registrations: RegistrationRecord[];
    transactions: WalletTransaction[];
    tickets: SupportTicket[];
    referrals: ReferralRecord[];
    results: MatchResultRecord[];
    loginHistory: LoginHistoryEntry[];
  } | null>(null);
  const [editUserDraft, setEditUserDraft] = useState<{
    fullName: string;
    mobile: string;
    gameName: string;
    gameUid: string;
    accountStatus: UserProfile['accountStatus'];
    adminNotes: string;
  } | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserProfile | null>(null);

  // Staff state
  const [stUsername, setStUsername] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPassword, setStPassword] = useState('');
  const [stAvatarUrl, setStAvatarUrl] = useState('');
  const [stRoleTitle, setStRoleTitle] = useState<StaffRoleTitle>('Tournament Manager');
  const [stPerms, setStPerms] = useState<StaffPermission[]>(['view_only', 'manage_tournaments']);
  const [stStatus, setStStatus] = useState<'Active' | 'Inactive'>('Active');

  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [editStaffPerms, setEditStaffPerms] = useState<StaffPermission[]>([]);
  const [editStaffRole, setEditStaffRole] = useState<StaffRoleTitle>('Tournament Manager');
  const [editStaffStatus, setEditStaffStatus] = useState<'Active' | 'Inactive' | 'Blocked'>('Active');
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [deleteConfirmStaff, setDeleteConfirmStaff] = useState<StaffMember | null>(null);

  const filteredUsers = data.users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    const matchesQuery =
      !q ||
      u.username.toLowerCase().includes(q) ||
      u.id.toLowerCase().includes(q) ||
      u.gameUid.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.mobile.toLowerCase().includes(q) ||
      u.fullName.toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'All' || u.accountStatus === statusFilter;
    return matchesQuery && matchesStatus;
  });

  const openUserInspector = async (u: UserProfile) => {
    try {
      const detail = await api.getUserFullHistory(u.id);
      setSelectedUserDetail(detail);
      setEditUserDraft({
        fullName: detail.user.fullName,
        mobile: detail.user.mobile,
        gameName: detail.user.gameName,
        gameUid: detail.user.gameUid,
        accountStatus: detail.user.accountStatus,
        adminNotes: detail.user.adminNotes || '',
      });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to load user profile.');
    }
  };

  const handleSaveUserEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedUserDetail || !editUserDraft) return;
    try {
      await api.updateManageUser(selectedUserDetail.user.id, editUserDraft);
      onToast(`Updated @${selectedUserDetail.user.username}.`);
      setSelectedUserDetail(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update user.');
    }
  };

  const handleQuickUserStatus = async (u: UserProfile, accountStatus: UserProfile['accountStatus']) => {
    try {
      await api.updateManageUser(u.id, { accountStatus });
      onToast(`Set @${u.username} status to ${accountStatus}.`);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deleteConfirmUser) return;
    try {
      await api.deleteManageUser(deleteConfirmUser.id);
      onToast(`Deleted @${deleteConfirmUser.username} (audit logged).`);
      setDeleteConfirmUser(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete user.');
    }
  };

  const handleExportUsersCsv = () => {
    exportRowsToCsv(
      `battles-game-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Username', 'Full Name', 'Email', 'Mobile', 'Game UID', 'Balance', 'Matches', 'Wins', 'Status', 'Registered'],
      filteredUsers.map((u) => [
        u.id,
        u.username,
        u.fullName,
        u.email,
        u.mobile,
        u.gameUid,
        u.walletBalance,
        u.totalMatches,
        u.totalWins,
        u.accountStatus,
        u.registrationDate,
      ]),
    );
    onToast('Exported users CSV.');
  };

  const toggleCreatePerm = (perm: StaffPermission) => {
    setStPerms((prev) => (prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]));
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createStaffMember({
        username: stUsername.trim(),
        email: stEmail.trim(),
        password: stPassword,
        avatarUrl: stAvatarUrl.trim() || undefined,
        roleTitle: stRoleTitle,
        permissions: stPerms.length > 0 ? stPerms : ['view_only'],
        status: stStatus,
      });
      setStUsername('');
      setStEmail('');
      setStPassword('');
      setStAvatarUrl('');
      onToast('Staff member created with Gmail & Password credentials.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add staff member.');
    }
  };

  const openEditStaff = (s: StaffMember) => {
    setEditingStaff(s);
    setEditStaffPerms(s.permissions);
    setEditStaffRole(s.roleTitle);
    setEditStaffStatus(s.status);
    setEditStaffPassword('');
  };

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    try {
      await api.updateStaffMember(editingStaff.id, {
        roleTitle: editStaffRole,
        permissions: editStaffPerms,
        status: editStaffStatus,
        password: editStaffPassword.trim() || undefined,
      });
      onToast(`Updated staff ${editingStaff.staffCode}.`);
      setEditingStaff(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update staff.');
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteConfirmStaff) return;
    try {
      await api.deleteStaffMember(deleteConfirmStaff.id);
      onToast(`Removed staff access for ${deleteConfirmStaff.email}.`);
      setDeleteConfirmStaff(null);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete staff.');
    }
  };

  if (section === 'users') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search username, ID, UID, email, or mobile..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#061024] border border-white/15 text-xs text-white"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-xs text-white"
            >
              <option value="All">All Statuses</option>
              <option value="Verified">Verified</option>
              <option value="Active">Active</option>
              <option value="Restricted">Restricted</option>
              <option value="Suspended">Suspended</option>
              <option value="Blocked">Blocked</option>
            </select>
          </div>
          <button
            type="button"
            onClick={handleExportUsersCsv}
            className="h-10 px-4 rounded-xl bg-[#10295c] hover:bg-[#173a7d] border border-cyan-400/40 text-cyan-200 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            <span>Export CSV ({filteredUsers.length})</span>
          </button>
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#061024] text-slate-300 border-b border-white/10">
                <tr>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4">UID &amp; Contact</th>
                  <th className="py-3 px-4">Wallet / Stats</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-400">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-white/[0.02]">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-white">@{u.username}</p>
                        <p className="text-slate-400">{u.fullName}</p>
                        <p className="font-mono text-[10px] text-slate-500">{u.id}</p>
                      </td>
                      <td className="py-3 px-4">
                        <p className="font-mono text-cyan-300">UID: {u.gameUid}</p>
                        <p className="text-slate-300">{u.email}</p>
                        <p className="text-slate-400 font-mono">{u.mobile}</p>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums">
                        <p className="text-emerald-300 font-bold">₹{u.walletBalance}</p>
                        <p className="text-slate-400">
                          {u.totalMatches}M · {u.totalWins}W · {u.totalKills}K
                        </p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                            u.accountStatus === 'Verified' || u.accountStatus === 'Active'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : u.accountStatus === 'Suspended' || u.accountStatus === 'Restricted'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openUserInspector(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#061024] border border-cyan-400/30 text-cyan-200 hover:bg-cyan-400/10 inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Inspect</span>
                          </button>
                          {u.accountStatus === 'Blocked' || u.accountStatus === 'Suspended' ? (
                            <button
                              type="button"
                              onClick={() => handleQuickUserStatus(u, 'Verified')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 inline-flex items-center gap-1"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              <span>Unblock</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleQuickUserStatus(u, 'Blocked')}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 inline-flex items-center gap-1"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              <span>Block</span>
                            </button>
                          )}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmUser(u)}
                              aria-label={`Delete ${u.username}`}
                              className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Full User Profile & History Modal */}
        {selectedUserDetail && editUserDraft && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto">
            <div className="w-full max-w-3xl rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-5 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <h3 className="font-display text-lg font-bold text-white">
                    @{selectedUserDetail.user.username} — Player Record
                  </h3>
                  <p className="text-xs text-slate-400 font-mono">
                    {selectedUserDetail.user.id} · Registered {selectedUserDetail.user.registrationDate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedUserDetail(null)}
                  className="p-2 rounded-lg hover:bg-white/10 text-slate-300"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveUserEdit} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-300 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={editUserDraft.fullName}
                    onChange={(e) => setEditUserDraft((p) => (p ? { ...p, fullName: e.target.value } : p))}
                    className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Mobile</label>
                  <input
                    type="text"
                    value={editUserDraft.mobile}
                    onChange={(e) => setEditUserDraft((p) => (p ? { ...p, mobile: e.target.value } : p))}
                    className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Game UID</label>
                  <input
                    type="text"
                    value={editUserDraft.gameUid}
                    onChange={(e) => setEditUserDraft((p) => (p ? { ...p, gameUid: e.target.value } : p))}
                    className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 mb-1">Account Status</label>
                  <select
                    value={editUserDraft.accountStatus}
                    onChange={(e) =>
                      setEditUserDraft((p) =>
                        p ? { ...p, accountStatus: e.target.value as UserProfile['accountStatus'] } : p,
                      )
                    }
                    className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white"
                  >
                    <option value="Verified">Verified</option>
                    <option value="Active">Active</option>
                    <option value="Restricted">Restricted</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Blocked">Blocked</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 mb-1">Admin Internal Notes</label>
                  <textarea
                    rows={2}
                    value={editUserDraft.adminNotes}
                    onChange={(e) => setEditUserDraft((p) => (p ? { ...p, adminNotes: e.target.value } : p))}
                    placeholder="Add moderation notes, POV verification logs, or remarks..."
                    className="w-full p-2.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                  />
                </div>
                <div className="sm:col-span-2 flex justify-end">
                  <button
                    type="submit"
                    className="h-9 px-4 rounded-lg bg-cyan-400 text-slate-950 font-bold"
                  >
                    Save Player Changes
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#061024] border border-white/10 p-3 space-y-2">
                  <p className="font-semibold text-cyan-300">
                    Matches Joined ({selectedUserDetail.registrations.length})
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {selectedUserDetail.registrations.length === 0 ? (
                      <p className="text-slate-500">No tournament entries.</p>
                    ) : (
                      selectedUserDetail.registrations.map((r) => (
                        <div key={r.id} className="flex justify-between text-slate-300">
                          <span>#{r.tournamentCode} · {r.tournamentName}</span>
                          <span className="font-mono">{r.status}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl bg-[#061024] border border-white/10 p-3 space-y-2">
                  <p className="font-semibold text-emerald-300">
                    Wallet &amp; Winnings ({selectedUserDetail.transactions.length})
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {selectedUserDetail.transactions.length === 0 ? (
                      <p className="text-slate-500">No wallet transactions.</p>
                    ) : (
                      selectedUserDetail.transactions.slice(0, 12).map((t) => (
                        <div key={t.id} className="flex justify-between text-slate-300">
                          <span className="truncate">{t.title}</span>
                          <span className={`font-mono ${t.direction === 'credit' ? 'text-emerald-300' : 'text-rose-300'}`}>
                            {t.direction === 'credit' ? '+' : '-'}₹{t.amount}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation */}
        {deleteConfirmUser && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#0b1b3a] border border-rose-400/50 p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-white">Delete User Account?</h3>
              <p className="text-xs text-slate-300">
                Permanently remove @{deleteConfirmUser.username} ({deleteConfirmUser.email})? This action is written to the Admin Security Audit Log.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirmUser(null)}
                  className="px-4 py-2 rounded-lg bg-[#061024] text-xs text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDeleteUser}
                  className="px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-bold"
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // STAFF MANAGEMENT SECTION
  const staffLoginLogs = data.loginHistory.filter((l) => l.actorType === 'staff');
  const staffAuditLogs = data.auditLogs.filter((a) => a.actorType === 'staff');

  return (
    <div className="space-y-6">
      {isAdmin ? (
        <form
          onSubmit={handleCreateStaff}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-cyan-400" />
              Create Staff ID, Gmail &amp; Password
            </h3>
            <span className="text-[11px] font-mono text-cyan-300">
              {data.staffMembers.length} Staff Accounts
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <input
              type="text"
              required
              minLength={3}
              value={stUsername}
              onChange={(e) => setStUsername(e.target.value)}
              placeholder="Staff Username"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <input
              type="email"
              required
              value={stEmail}
              onChange={(e) => setStEmail(e.target.value)}
              placeholder="Staff Gmail / Email"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <input
              type="password"
              required
              minLength={6}
              value={stPassword}
              onChange={(e) => setStPassword(e.target.value)}
              placeholder="Login Password (min 6)"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <input
              type="text"
              value={stAvatarUrl}
              onChange={(e) => setStAvatarUrl(e.target.value)}
              placeholder="Profile Photo URL (optional)"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Staff Role</label>
              <select
                value={stRoleTitle}
                onChange={(e) => setStRoleTitle(e.target.value as StaffRoleTitle)}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              >
                {STAFF_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Initial Account Status</label>
              <select
                value={stStatus}
                onChange={(e) => setStStatus(e.target.value as 'Active' | 'Inactive')}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              >
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs text-slate-300 mb-2 font-semibold">
              Assign Granular Permissions (8 Controls)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              {STAFF_PERMISSION_OPTIONS.map((opt) => (
                <label
                  key={opt.key}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer ${
                    stPerms.includes(opt.key)
                      ? 'bg-cyan-400/15 border-cyan-400/50 text-cyan-200'
                      : 'bg-[#061024] border-white/10 text-slate-300'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={stPerms.includes(opt.key)}
                    onChange={() => toggleCreatePerm(opt.key)}
                    className="rounded text-cyan-400"
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          </div>

          <button
            type="submit"
            className="h-10 px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        </form>
      ) : (
        <div className="rounded-2xl bg-[#0b1b3a] border border-amber-400/30 p-4 text-xs text-amber-200 flex items-center gap-2">
          <Shield className="w-4 h-4 shrink-0" />
          <span>Only Super Admin or Admin can create staff accounts or modify permissions.</span>
        </div>
      )}

      {/* Staff List */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
          <h4 className="font-display text-sm font-bold text-white">Staff Directory &amp; Performance</h4>
        </div>
        {data.staffMembers.length === 0 ? (
          <p className="p-6 text-center text-xs text-slate-400">
            No staff accounts added yet. Use the form above to create a Staff Gmail ID &amp; Password.
          </p>
        ) : (
          <div className="divide-y divide-white/10">
            {data.staffMembers.map((st) => {
              const actionsCount = staffAuditLogs.filter((a) => a.actorEmail === st.email).length;
              const ticketsHandled = data.tickets.filter((t) => t.assignedStaffId === st.id).length;
              return (
                <div key={st.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="flex items-start gap-3">
                    {st.avatarUrl ? (
                      <img
                        src={st.avatarUrl}
                        alt={st.username}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-full object-cover border border-cyan-400/40 shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-[#061024] border border-cyan-400/30 flex items-center justify-center font-bold text-cyan-300 shrink-0">
                        {st.username.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white">{st.username}</span>
                        <span className="font-mono text-cyan-300">{st.staffCode}</span>
                        <span className="px-2 py-0.5 rounded bg-white/10 text-slate-200">{st.roleTitle}</span>
                        <span
                          className={`px-2 py-0.5 rounded font-semibold ${
                            st.status === 'Active'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : st.status === 'Inactive'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {st.status}
                        </span>
                      </div>
                      <p className="text-slate-300">{st.email}</p>
                      <p className="text-[11px] text-slate-400">
                        Permissions: {st.permissions.join(', ')} · Actions: {actionsCount} · Assigned Tickets: {ticketsHandled} · Last Login: {fmtDate(st.lastLoginAt)}
                      </p>
                    </div>
                  </div>
                  {isAdmin && (
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditStaff(st)}
                        className="px-3 py-1.5 rounded-lg bg-[#061024] border border-cyan-400/30 text-cyan-200 inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          api
                            .updateStaffMember(st.id, { status: st.status === 'Blocked' ? 'Active' : 'Blocked' })
                            .then(() => {
                              onToast(`Staff ${st.staffCode} ${st.status === 'Blocked' ? 'unblocked' : 'blocked'}.`);
                              void onRefresh();
                            })
                        }
                        className="px-3 py-1.5 rounded-lg bg-amber-500/20 text-amber-200 inline-flex items-center gap-1"
                      >
                        {st.status === 'Blocked' ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                        <span>{st.status === 'Blocked' ? 'Unblock' : 'Block'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteConfirmStaff(st)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Staff Login & Activity Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-2.5">
          <h4 className="font-display text-sm font-bold text-white">Staff Login History</h4>
          {staffLoginLogs.length === 0 ? (
            <p className="text-xs text-slate-400">No staff logins recorded yet.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-white/10 text-xs">
              {staffLoginLogs.slice(0, 20).map((l) => (
                <div key={l.id} className="py-2 flex justify-between gap-2">
                  <div>
                    <p className={l.success ? 'text-white font-semibold' : 'text-rose-300 font-semibold'}>
                      {l.email} ({l.success ? 'Success' : l.reason || 'Failed'})
                    </p>
                    <p className="text-slate-400 font-mono">IP: {l.ip}</p>
                  </div>
                  <span className="font-mono text-slate-400">{fmtDate(l.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-2.5">
          <h4 className="font-display text-sm font-bold text-white">Staff Activity History</h4>
          {staffAuditLogs.length === 0 ? (
            <p className="text-xs text-slate-400">No staff activity recorded yet.</p>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-white/10 text-xs">
              {staffAuditLogs.slice(0, 20).map((a) => (
                <div key={a.id} className="py-2 flex justify-between gap-2">
                  <div>
                    <p className="text-white font-semibold">
                      {a.action} · {a.target}
                    </p>
                    <p className="text-slate-400">
                      {a.actorEmail} · {a.details}
                    </p>
                  </div>
                  <span className="font-mono text-slate-400">{fmtDate(a.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit Staff Modal */}
      {editingStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveStaffEdit}
            className="w-full max-w-lg rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Edit Staff · {editingStaff.staffCode} ({editingStaff.email})
              </h3>
              <button type="button" onClick={() => setEditingStaff(null)} className="text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Role</label>
                <select
                  value={editStaffRole}
                  onChange={(e) => setEditStaffRole(e.target.value as StaffRoleTitle)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                >
                  {STAFF_ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Status</label>
                <select
                  value={editStaffStatus}
                  onChange={(e) => setEditStaffStatus(e.target.value as 'Active' | 'Inactive' | 'Blocked')}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                >
                  <option value="Active">Active</option>
                  <option value="Inactive">Inactive</option>
                  <option value="Blocked">Blocked</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Reset Staff Password (optional)</label>
              <input
                type="password"
                value={editStaffPassword}
                onChange={(e) => setEditStaffPassword(e.target.value)}
                placeholder="Leave blank to keep existing password"
                className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              {STAFF_PERMISSION_OPTIONS.map((opt) => (
                <label key={opt.key} className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#061024] border border-white/10 text-slate-200">
                  <input
                    type="checkbox"
                    checked={editStaffPerms.includes(opt.key)}
                    onChange={() =>
                      setEditStaffPerms((prev) =>
                        prev.includes(opt.key) ? prev.filter((p) => p !== opt.key) : [...prev, opt.key],
                      )
                    }
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStaff(null)} className="px-4 py-2 rounded-lg bg-[#061024] text-slate-300">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-cyan-400 text-slate-950 font-bold">
                Save Staff
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteConfirmStaff && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#0b1b3a] border border-rose-400/50 p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-white">Revoke Staff Access?</h3>
            <p className="text-xs text-slate-300">
              Delete staff account {deleteConfirmStaff.username} ({deleteConfirmStaff.email})? Active sessions will be immediately terminated.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmStaff(null)} className="px-4 py-2 rounded-lg bg-[#061024] text-xs text-slate-300">
                Cancel
              </button>
              <button type="button" onClick={handleConfirmDeleteStaff} className="px-4 py-2 rounded-lg bg-rose-500 text-white text-xs font-bold">
                Delete Staff
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
