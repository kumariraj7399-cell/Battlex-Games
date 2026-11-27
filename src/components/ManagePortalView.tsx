import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  ClipboardList,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Gamepad2,
  Gift,
  Headphones,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  RefreshCw,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Trophy,
  UserCog,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { api, getAuthToken, setAuthToken, type ManageOverviewResponse } from '../api/client';
import type { AppInteriorConfig, StaffPermission, UserProfile } from '../types';
import { AdminArenaTab } from './admin/AdminArenaTab';
import { AdminAuthScreen } from './admin/AdminAuthScreen';
import { AdminContentTab } from './admin/AdminContentTab';
import { AdminDashboardTab } from './admin/AdminDashboardTab';
import { AdminSettingsSecurityTab } from './admin/AdminSettingsSecurityTab';
import { AdminUsersStaffTab } from './admin/AdminUsersStaffTab';
import type { AdminSectionId } from './admin/adminUtils';

interface ManagePortalViewProps {
  user: UserProfile | null;
  appConfig: AppInteriorConfig;
  onDataChanged: () => Promise<void>;
  onInteriorUpdated: (cfg: AppInteriorConfig) => void;
  onExitToApp: () => void;
  onUserLoggedOut?: () => void;
}

interface SidebarItem {
  id: AdminSectionId;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
  requiredPerm?: StaffPermission;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'User Management', icon: Users },
  { id: 'staff', label: 'Staff Management', icon: Shield, adminOnly: true },
  { id: 'tournaments', label: 'Tournament Management', icon: Trophy },
  { id: 'matches', label: 'Match Management', icon: ClipboardList },
  { id: 'results', label: 'Result & Winner', icon: Award },
  { id: 'wallet', label: 'Wallet & Transactions', icon: Wallet },
  { id: 'rewards', label: 'Rewards & Points', icon: Gift },
  { id: 'leaderboard', label: 'Leaderboard', icon: BarChart3 },
  { id: 'banners', label: 'Banner Management', icon: ImageIcon, adminOnly: true },
  { id: 'announcements', label: 'Announcements', icon: Megaphone },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'support', label: 'Customer Support', icon: Headphones },
  { id: 'referrals', label: 'Referral Management', icon: Share2 },
  { id: 'games', label: 'Game Management', icon: Gamepad2, adminOnly: true },
  { id: 'settings', label: 'App Settings', icon: Settings, adminOnly: true },
  { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
  { id: 'security', label: 'Security & Logs', icon: ShieldCheck },
  { id: 'backup', label: 'Backup & Restore', icon: Database, adminOnly: true },
  { id: 'profile', label: 'Admin Profile', icon: UserCog },
];

export function ManagePortalView({
  user,
  appConfig,
  onDataChanged,
  onInteriorUpdated,
  onExitToApp,
  onUserLoggedOut,
}: ManagePortalViewProps) {
  const [overview, setOverview] = useState<ManageOverviewResponse | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeSection, setActiveSection] = useState<AdminSectionId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 4000);
  }, []);

  const loadOverview = useCallback(async () => {
    if (!getAuthToken()) {
      setOverview(null);
      setCheckingAuth(false);
      return;
    }
    try {
      const res = await api.getManageOverview();
      setOverview(res);
    } catch {
      setOverview(null);
    } finally {
      setCheckingAuth(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview, user?.id, user?.role]);

  const handleRefreshAll = async () => {
    setRefreshing(true);
    try {
      await loadOverview();
      await onDataChanged();
    } finally {
      setRefreshing(false);
    }
  };

  const handleAdminLogout = async () => {
    try {
      await api.adminLogout();
    } catch {
      // ignore if token already expired
    }
    setAuthToken(null);
    setOverview(null);
    onUserLoggedOut?.();
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen bg-[#061024] text-slate-200 flex items-center justify-center p-6">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/30 px-6 py-4 text-sm font-medium">
          Verifying Admin &amp; Staff Session...
        </div>
      </div>
    );
  }

  if (!overview) {
    return (
      <AdminAuthScreen
        appName={appConfig.appName}
        onAuthenticated={async () => {
          await loadOverview();
          await onDataChanged();
        }}
        onExitToApp={onExitToApp}
      />
    );
  }

  const actor = overview.actor;
  const isAdmin = actor.role === 'super_admin' || actor.role === 'admin';

  const visibleSidebarItems = SIDEBAR_ITEMS.filter((item) => {
    if (item.adminOnly && !isAdmin) return false;
    return true;
  });

  const currentItem =
    visibleSidebarItems.find((i) => i.id === activeSection) || visibleSidebarItems[0];

  const selectSection = (id: AdminSectionId) => {
    const allowed = visibleSidebarItems.some((i) => i.id === id);
    if (allowed) {
      setActiveSection(id);
      setMobileMenuOpen(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#061024] text-slate-100 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left 256px Sidebar (20 Sections + Logout = 21 Items) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-[#081730] border-r border-cyan-400/20 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {appConfig.appLogoUrl ? (
              <img
                src={appConfig.appLogoUrl}
                alt={appConfig.appName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-cyan-400/50 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-cyan-400/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5 text-cyan-400" />
              </div>
            )}
            <div className="min-w-0">
              <p className="font-display text-sm font-bold text-white truncate">
                {appConfig.appName}
              </p>
              <p className="text-[10px] font-mono text-cyan-300 uppercase truncate">
                {actor.role.replace('_', ' ')} Panel
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close sidebar"
            className="lg:hidden p-1.5 rounded-lg text-slate-300 hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleSidebarItems.map((item) => {
            const Icon = item.icon;
            const active = currentItem.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectSection(item.id)}
                className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 text-left transition-colors ${
                  active
                    ? 'bg-cyan-400 text-slate-950 shadow-sm'
                    : 'text-slate-300 hover:bg-[#0e2247] hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-slate-950' : 'text-cyan-400'}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 shrink-0">
          <button
            type="button"
            onClick={handleAdminLogout}
            className="w-full min-h-[40px] px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-xs font-bold flex items-center gap-2.5"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#081730]/95 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl bg-[#0b1b3a] border border-white/15 flex items-center justify-center text-white"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {currentItem.label}
              </h1>
              <p className="text-[11px] font-mono text-cyan-300 truncate">
                {actor.role.replace('_', ' ').toUpperCase()}
                {actor.roleTitle ? ` · ${actor.roleTitle}` : ''} · {actor.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRefreshAll}
              disabled={refreshing}
              className="h-9 px-3 rounded-xl bg-[#0b1b3a] hover:bg-[#102652] border border-white/15 text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-400 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onExitToApp}
              className="h-9 px-3 rounded-xl bg-cyan-400/15 hover:bg-cyan-400/25 border border-cyan-400/40 text-xs font-semibold text-cyan-200 inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>User App</span>
            </button>
          </div>
        </header>

        <div className="p-4 sm:p-6 space-y-5 max-w-[1440px] w-full mx-auto">
          {toast && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-2.5 text-xs text-emerald-200 font-medium">
              {toast}
            </div>
          )}

          {currentItem.id === 'dashboard' && (
            <AdminDashboardTab data={overview} onNavigateSection={selectSection} />
          )}

          {(currentItem.id === 'users' || currentItem.id === 'staff') && (
            <AdminUsersStaffTab
              section={currentItem.id}
              data={overview}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
              onToast={showToast}
            />
          )}

          {(currentItem.id === 'tournaments' ||
            currentItem.id === 'matches' ||
            currentItem.id === 'results' ||
            currentItem.id === 'wallet' ||
            currentItem.id === 'rewards' ||
            currentItem.id === 'leaderboard') && (
            <AdminArenaTab
              section={currentItem.id}
              data={overview}
              appConfig={appConfig}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
              onToast={showToast}
            />
          )}

          {(currentItem.id === 'banners' ||
            currentItem.id === 'announcements' ||
            currentItem.id === 'notifications' ||
            currentItem.id === 'support' ||
            currentItem.id === 'referrals') && (
            <AdminContentTab
              section={currentItem.id}
              data={overview}
              appConfig={appConfig}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
              onInteriorUpdated={onInteriorUpdated}
              onToast={showToast}
            />
          )}

          {(currentItem.id === 'games' ||
            currentItem.id === 'settings' ||
            currentItem.id === 'reports' ||
            currentItem.id === 'security' ||
            currentItem.id === 'backup' ||
            currentItem.id === 'profile') && (
            <AdminSettingsSecurityTab
              section={currentItem.id}
              data={overview}
              appConfig={appConfig}
              isAdmin={isAdmin}
              onRefresh={handleRefreshAll}
              onInteriorUpdated={onInteriorUpdated}
              onToast={showToast}
            />
          )}
        </div>
      </div>
    </div>
  );
}
