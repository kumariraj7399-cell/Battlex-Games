import { LogOut, KeyRound, UserCheck, Save } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { UserProfile } from '../types';
import { AVATAR_OPTIONS, AvatarBadge } from './AvatarBadge';

interface ProfileViewProps {
  user: UserProfile | null;
  onUserUpdate: (user: UserProfile) => void;
  onLogout: () => void;
  onOpenAuth: () => void;
}

export function ProfileView({
  user,
  onUserUpdate,
  onLogout,
  onOpenAuth,
}: ProfileViewProps) {
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [mobile, setMobile] = useState(user?.mobile || '');
  const [gameName, setGameName] = useState(user?.gameName || 'Free Fire MAX');
  const [gameUid, setGameUid] = useState(user?.gameUid || '');
  const [avatarId, setAvatarId] = useState(user?.avatarId || 'crest-cyan');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    setFullName(user.fullName);
    setMobile(user.mobile);
    setGameName(user.gameName || 'Free Fire MAX');
    setGameUid(user.gameUid);
    setAvatarId(user.avatarId || 'crest-cyan');
  }, [user]);

  if (!user) {
    return (
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/40 p-8 text-center space-y-3">
        <UserCheck className="w-10 h-10 text-cyan-400 mx-auto" />
        <h2 className="font-display text-xl font-bold text-white">Player Profile</h2>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          Sign in to manage your Free Fire UID, player avatar, match statistics, and account security.
        </p>
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm"
        >
          Sign In / Register
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    setSaving(true);
    try {
      const res = await api.updateProfile({
        fullName,
        mobile,
        gameName,
        gameUid,
        avatarId,
      });
      onUserUpdate(res.user);
      setMsg({ ok: true, text: 'Profile updated successfully.' });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Update failed.' });
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const res = await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setMsg({ ok: true, text: res.message });
    } catch (err) {
      setMsg({ ok: false, text: err instanceof Error ? err.message : 'Password change failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Profile Summary Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0e2d66] to-[#081938] border border-cyan-400/50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AvatarBadge avatarId={user.avatarId} size="lg" />
          <div>
            <p className="text-xs font-mono text-cyan-300">
              {user.accountStatus} · Joined {user.registrationDate}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              {user.fullName}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 font-mono">
              @{user.username} · {user.gameName} UID {user.gameUid}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 self-start sm:self-center"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout</span>
        </button>
      </div>

      {/* Live Automatic Match & Coin Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Total Matches</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-0.5">
            {user.totalMatches}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Total Wins</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-emerald-700 mt-0.5">
            {user.totalWins}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Total Losses</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-rose-600 mt-0.5">
            {user.totalLosses}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Total Kills</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-slate-900 mt-0.5">
            {user.totalKills}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Total Earning</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-blue-700 mt-0.5">
            ₹{user.totalEarnings.toLocaleString()}
          </p>
        </div>
        <div className="rounded-2xl bg-white text-slate-900 border-2 border-cyan-400/80 p-4 text-center">
          <p className="text-xs text-slate-500 font-medium">Coin Balance</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-blue-700 mt-0.5">
            ₹{user.walletBalance.toLocaleString()}
          </p>
        </div>
      </div>

      {msg && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm border ${
            msg.ok
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Edit Profile */}
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4"
        >
          <h3 className="font-display text-base font-bold text-white">Edit Profile & Game ID</h3>

          <div>
            <p className="text-xs text-slate-300 mb-2">Choose Profile Avatar</p>
            <div className="flex flex-wrap gap-2">
              {AVATAR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAvatarId(opt.id)}
                  className={`p-1.5 rounded-full border-2 transition-all ${
                    avatarId === opt.id ? 'border-cyan-400 scale-105' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                  title={opt.label}
                >
                  <AvatarBadge avatarId={opt.id} size="sm" />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mobile Number</label>
              <input
                type="tel"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Primary Game</label>
              <input
                type="text"
                required
                value={gameName}
                onChange={(e) => setGameName(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Game UID</label>
              <input
                type="text"
                required
                pattern="\d{8,12}"
                value={gameUid}
                onChange={(e) => setGameUid(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div className="text-xs text-slate-400">
            Email: <span className="text-slate-200">{user.email}</span>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full min-h-[44px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </form>

        {/* Change Password */}
        <form
          onSubmit={handlePasswordChange}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-cyan-400" />
            <h3 className="font-display text-base font-bold text-white">Change Password</h3>
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-300 mb-1">New Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-[#10295c] hover:bg-[#153575] border border-cyan-400/50 text-cyan-200 font-semibold text-sm"
          >
            Update Password
          </button>
        </form>
      </div>
    </div>
  );
}
