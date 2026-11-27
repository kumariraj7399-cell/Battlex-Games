import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Copy,
  CreditCard,
  Database,
  Download,
  FileSpreadsheet,
  Gamepad2,
  KeyRound,
  Lock,
  Palette,
  Plus,
  Printer,
  Save,
  Settings,
  Shield,
  ShieldAlert,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { api, type ManageOverviewResponse } from '../../api/client';
import { syncAppInteriorToFirestore } from '../../firebase';
import type { AppInteriorConfig, GameTileConfig, MatchType, PaymentGatewayProvider } from '../../types';
import { exportRowsToCsv, fmtDate } from './adminUtils';

interface AdminSettingsSecurityTabProps {
  section: 'games' | 'settings' | 'reports' | 'security' | 'backup' | 'profile';
  data: ManageOverviewResponse;
  appConfig: AppInteriorConfig;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onInteriorUpdated: (cfg: AppInteriorConfig) => void;
  onToast: (msg: string) => void;
}

type ReportType =
  | 'Users'
  | 'Tournaments'
  | 'Results'
  | 'Transactions'
  | 'Rewards'
  | 'Support'
  | 'Staff Activity';

type DateRangePreset = 'All' | 'Daily' | 'Weekly' | 'Monthly' | 'Custom';

export function AdminSettingsSecurityTab({
  section,
  data,
  appConfig,
  isAdmin,
  onRefresh,
  onInteriorUpdated,
  onToast,
}: AdminSettingsSecurityTabProps) {
  // Games & Settings shared draft
  const [draft, setDraft] = useState<AppInteriorConfig>(appConfig);
  const [savingCfg, setSavingCfg] = useState(false);

  // Add Game Category form
  const [newGameCat, setNewGameCat] = useState('');
  const [newGamePoster, setNewGamePoster] = useState('');
  const [newGameImg, setNewGameImg] = useState('/src/assets/images/banner_tournament_promo_1795758301675.jpg');
  const [newGameDesc, setNewGameDesc] = useState('');

  // Reports state
  const [reportType, setReportType] = useState<ReportType>('Tournaments');
  const [rangePreset, setRangePreset] = useState<DateRangePreset>('All');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  // Security logs subtab
  const [secTab, setSecTab] = useState<'admin' | 'staff' | 'logins' | 'sessions' | 'alerts'>('admin');

  // Backup restore state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [pendingRestore, setPendingRestore] = useState<{ filename: string; snapshot: unknown } | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  // Admin / Staff Profile state
  const [profUsername, setProfUsername] = useState(data.actor.username);
  const [profAvatar, setProfAvatar] = useState(data.actor.avatarUrl || '');
  const [currPass, setCurrPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [twoFaEnabled, setTwoFaEnabled] = useState(data.actor.twoFactorEnabled);
  const [twoFaPin, setTwoFaPin] = useState('');
  const [profBusy, setProfBusy] = useState(false);

  // Payment Gateway config state
  const [pgEnabled, setPgEnabled] = useState(Boolean(data.paymentGateway?.enabled));
  const [pgProvider, setPgProvider] = useState<PaymentGatewayProvider>(data.paymentGateway?.provider || 'upi_gateway');
  const [pgDisplayName, setPgDisplayName] = useState(data.paymentGateway?.displayName || 'UPI Payment Gateway');
  const [pgApiToken, setPgApiToken] = useState('');
  const [pgApiSecret, setPgApiSecret] = useState('');
  const [pgCreateOrderUrl, setPgCreateOrderUrl] = useState(data.paymentGateway?.createOrderUrl || '');
  const [pgCheckStatusUrl, setPgCheckStatusUrl] = useState(data.paymentGateway?.checkStatusUrl || '');
  const [pgMinDeposit, setPgMinDeposit] = useState(data.paymentGateway?.minDeposit || 10);
  const [pgMaxDeposit, setPgMaxDeposit] = useState(data.paymentGateway?.maxDeposit || 50000);
  const [pgBusy, setPgBusy] = useState(false);

  useEffect(() => {
    setDraft(appConfig);
  }, [appConfig]);

  useEffect(() => {
    setProfUsername(data.actor.username);
    setProfAvatar(data.actor.avatarUrl || '');
    setTwoFaEnabled(data.actor.twoFactorEnabled);
  }, [data.actor]);

  useEffect(() => {
    if (data.paymentGateway) {
      setPgEnabled(data.paymentGateway.enabled);
      setPgProvider(data.paymentGateway.provider);
      setPgDisplayName(data.paymentGateway.displayName);
      setPgCreateOrderUrl(data.paymentGateway.createOrderUrl);
      setPgCheckStatusUrl(data.paymentGateway.checkStatusUrl);
      setPgMinDeposit(data.paymentGateway.minDeposit);
      setPgMaxDeposit(data.paymentGateway.maxDeposit);
    }
  }, [data.paymentGateway]);

  const handleSavePaymentGateway = async () => {
    setPgBusy(true);
    try {
      await api.updatePaymentGateway({
        enabled: pgEnabled,
        provider: pgProvider,
        displayName: pgDisplayName.trim() || 'UPI Payment Gateway',
        apiToken: pgApiToken.trim() || undefined,
        apiSecret: pgApiSecret.trim() || undefined,
        createOrderUrl: pgCreateOrderUrl.trim(),
        checkStatusUrl: pgCheckStatusUrl.trim(),
        minDeposit: Math.max(10, Number(pgMinDeposit) || 10),
        maxDeposit: Math.max(100, Number(pgMaxDeposit) || 50000),
      });
      setPgApiToken('');
      setPgApiSecret('');
      onToast('Payment Gateway API settings saved securely.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save payment gateway settings.');
    } finally {
      setPgBusy(false);
    }
  };

  const saveConfigPatch = async (patch: Partial<AppInteriorConfig>, message: string) => {
    setSavingCfg(true);
    try {
      const res = await api.updateInterior(patch);
      onInteriorUpdated(res.appConfig);
      void syncAppInteriorToFirestore(res.appConfig);
      onToast(message);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save configuration.');
    } finally {
      setSavingCfg(false);
    }
  };

  // =========================================================================
  // GAME MANAGEMENT
  // =========================================================================
  if (section === 'games') {
    const updateTile = (idx: number, patch: Partial<GameTileConfig>) => {
      setDraft((prev) => ({
        ...prev,
        gameTiles: prev.gameTiles.map((g, i) => (i === idx ? { ...g, ...patch } : g)),
      }));
    };

    const toggleTileMatchType = (idx: number, mt: MatchType) => {
      const tile = draft.gameTiles[idx];
      const current = tile.tournamentTypes && tile.tournamentTypes.length > 0
        ? tile.tournamentTypes
        : (['Solo', 'Duo', 'Squad'] as MatchType[]);
      const exists = current.includes(mt);
      const next = exists ? current.filter((x) => x !== mt) : [...current, mt];
      updateTile(idx, { tournamentTypes: next.length > 0 ? next : [mt] });
    };

    const handleAddCategory = () => {
      const cat = newGameCat.trim().toUpperCase();
      if (!cat) {
        onToast('Enter a category code/name first.');
        return;
      }
      if (draft.gameTiles.some((g) => g.category.toUpperCase() === cat)) {
        onToast('That game category already exists.');
        return;
      }
      const nextTiles: GameTileConfig[] = [
        ...draft.gameTiles,
        {
          category: cat,
          posterTitle: newGamePoster.trim() || `${cat} TOURNAMENT`,
          bottomLabel: cat,
          imageUrl: newGameImg.trim() || '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
          gradientClass: 'from-cyan-600/75 via-slate-900/55 to-slate-950/90',
          description: newGameDesc.trim(),
          status: 'Active',
          tournamentTypes: ['Solo', 'Duo', 'Squad'],
          uidRequired: true,
        },
      ];
      setDraft((p) => ({ ...p, gameTiles: nextTiles }));
      setNewGameCat('');
      setNewGamePoster('');
      setNewGameDesc('');
      onToast('Category staged. Click "Save Game Categories" to publish live.');
    };

    return (
      <div className="space-y-5 text-xs">
        {/* Add New Game Category */}
        {isAdmin && (
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-cyan-400" />
              Add New Game Category
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={newGameCat}
                onChange={(e) => setNewGameCat(e.target.value)}
                placeholder="Category Label (e.g. BR DUO)"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
              <input
                type="text"
                value={newGamePoster}
                onChange={(e) => setNewGamePoster(e.target.value)}
                placeholder="Poster Title"
                className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
              <input
                type="text"
                value={newGameImg}
                onChange={(e) => setNewGameImg(e.target.value)}
                placeholder="Poster Image URL (https://... or /...)"
                className="sm:col-span-2 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={newGameDesc}
                onChange={(e) => setNewGameDesc(e.target.value)}
                placeholder="Category description & room format notes (optional)"
                className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
              <button
                type="button"
                onClick={handleAddCategory}
                className="h-10 px-4 rounded-xl bg-[#10295c] hover:bg-[#163675] border border-cyan-400/40 text-cyan-200 font-semibold shrink-0"
              >
                + Stage Category
              </button>
            </div>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveConfigPatch(
              { gameTiles: draft.gameTiles },
              'Game categories, logos & match rules saved live!',
            );
          }}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Gamepad2 className="w-4 h-4 text-cyan-400" />
              Game Categories &amp; Posters ({draft.gameTiles.length})
            </h3>
            {isAdmin && (
              <button
                type="submit"
                disabled={savingCfg}
                className="h-10 px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingCfg ? 'Saving...' : 'Save Game Categories'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {draft.gameTiles.map((tile, idx) => {
              const allowedTypes =
                tile.tournamentTypes && tile.tournamentTypes.length > 0
                  ? tile.tournamentTypes
                  : (['Solo', 'Duo', 'Squad'] as MatchType[]);
              return (
                <div
                  key={`${tile.category}-${idx}`}
                  className="rounded-xl bg-[#061024] border border-white/10 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start gap-3">
                    <img
                      src={tile.imageUrl}
                      alt={tile.posterTitle}
                      referrerPolicy="no-referrer"
                      className="w-24 h-16 rounded-lg object-cover border border-white/15 shrink-0 bg-slate-900"
                    />
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-cyan-300 font-bold truncate">
                          {tile.category}
                        </span>
                        <div className="flex items-center gap-2">
                          <select
                            value={tile.status || 'Active'}
                            onChange={(e) =>
                              updateTile(idx, { status: e.target.value as 'Active' | 'Inactive' })
                            }
                            className="h-7 px-2 rounded-lg bg-[#0b1b3a] border border-white/15 text-[11px] text-white"
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                          </select>
                          {isAdmin && draft.gameTiles.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  gameTiles: p.gameTiles.filter((_, i) => i !== idx),
                                }))
                              }
                              aria-label={`Remove ${tile.category}`}
                              className="p-1 text-rose-300 hover:text-rose-200"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="text"
                        value={tile.imageUrl}
                        onChange={(e) => updateTile(idx, { imageUrl: e.target.value })}
                        placeholder="Image URL (https://... or /...)"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-white/15 text-white"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={tile.posterTitle}
                      onChange={(e) => updateTile(idx, { posterTitle: e.target.value })}
                      placeholder="Poster Title"
                      className="h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-white/15 text-white"
                    />
                    <input
                      type="text"
                      value={tile.bottomLabel}
                      onChange={(e) => updateTile(idx, { bottomLabel: e.target.value })}
                      placeholder="Bottom Label"
                      className="h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-white/15 text-white"
                    />
                  </div>

                  <input
                    type="text"
                    value={tile.description || ''}
                    onChange={(e) => updateTile(idx, { description: e.target.value })}
                    placeholder="Category description..."
                    className="w-full h-8 px-2.5 rounded-lg bg-[#0b1b3a] border border-white/15 text-white"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
                    <div className="flex items-center gap-2.5">
                      <span className="text-slate-400">Types:</span>
                      {(['Solo', 'Duo', 'Squad'] as const).map((mt) => (
                        <label key={mt} className="inline-flex items-center gap-1 text-slate-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowedTypes.includes(mt)}
                            onChange={() => toggleTileMatchType(idx, mt)}
                          />
                          <span>{mt}</span>
                        </label>
                      ))}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={tile.uidRequired !== false}
                        onChange={(e) => updateTile(idx, { uidRequired: e.target.checked })}
                      />
                      <span>UID Required</span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // APP SETTINGS & INTERIOR THEME
  // =========================================================================
  if (section === 'settings') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void saveConfigPatch(draft, 'All App Settings, Interior Colors & Policies updated live!');
        }}
        className="space-y-5 text-xs"
      >
        {/* General Branding & Toggles */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <Settings className="w-4 h-4 text-cyan-400" />
              General App Settings &amp; Controls
            </h3>
            {isAdmin && (
              <button
                type="submit"
                disabled={savingCfg}
                className="h-10 px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {savingCfg ? 'Saving...' : 'Save App Settings'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">App Name</label>
              <input
                type="text"
                value={draft.appName}
                onChange={(e) => setDraft((p) => ({ ...p, appName: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">App Version</label>
              <input
                type="text"
                value={draft.appVersion || '1.0.28'}
                onChange={(e) => setDraft((p) => ({ ...p, appVersion: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">App Description</label>
              <input
                type="text"
                value={draft.appDescription || ''}
                onChange={(e) => setDraft((p) => ({ ...p, appDescription: e.target.value }))}
                placeholder="Esports Tournament Arena"
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">App Logo URL</label>
              <div className="flex items-center gap-2">
                {draft.appLogoUrl && (
                  <img
                    src={draft.appLogoUrl}
                    alt="Logo"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-cyan-400/40 shrink-0"
                  />
                )}
                <input
                  type="text"
                  value={draft.appLogoUrl}
                  onChange={(e) => setDraft((p) => ({ ...p, appLogoUrl: e.target.value }))}
                  placeholder="https://.../logo.png"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">App Icon URL (Square)</label>
              <div className="flex items-center gap-2">
                {draft.appIconUrl && (
                  <img
                    src={draft.appIconUrl}
                    alt="Icon"
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-xl object-cover border border-cyan-400/40 shrink-0"
                  />
                )}
                <input
                  type="text"
                  value={draft.appIconUrl || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, appIconUrl: e.target.value }))}
                  placeholder="https://.../icon.png"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
                />
              </div>
            </div>
          </div>

          {/* Access Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="rounded-xl bg-[#061024] border border-white/10 p-3 flex items-center justify-between cursor-pointer">
              <div>
                <p className="font-semibold text-white">Maintenance Mode</p>
                <p className="text-[11px] text-slate-400">Pause user tournament joins &amp; show banner</p>
              </div>
              <input
                type="checkbox"
                checked={Boolean(draft.maintenanceMode)}
                onChange={(e) => setDraft((p) => ({ ...p, maintenanceMode: e.target.checked }))}
              />
            </label>
            <label className="rounded-xl bg-[#061024] border border-white/10 p-3 flex items-center justify-between cursor-pointer">
              <div>
                <p className="font-semibold text-white">User Registration</p>
                <p className="text-[11px] text-slate-400">Allow new player sign-ups</p>
              </div>
              <input
                type="checkbox"
                checked={draft.registrationEnabled !== false}
                onChange={(e) => setDraft((p) => ({ ...p, registrationEnabled: e.target.checked }))}
              />
            </label>
            <label className="rounded-xl bg-[#061024] border border-white/10 p-3 flex items-center justify-between cursor-pointer">
              <div>
                <p className="font-semibold text-white">User Login</p>
                <p className="text-[11px] text-slate-400">Allow player logins</p>
              </div>
              <input
                type="checkbox"
                checked={draft.loginEnabled !== false}
                onChange={(e) => setDraft((p) => ({ ...p, loginEnabled: e.target.checked }))}
              />
            </label>
          </div>
        </div>

        {/* Home & Login Interior Theme */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Palette className="w-4 h-4 text-cyan-400" />
            Home &amp; Login / Register Interior Colors
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Home Background Color</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.homeBgColor}
                  onChange={(e) => setDraft((p) => ({ ...p, homeBgColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg bg-transparent border border-white/15 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft.homeBgColor}
                  onChange={(e) => setDraft((p) => ({ ...p, homeBgColor: e.target.value }))}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Login Screen Background</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.loginBgColor}
                  onChange={(e) => setDraft((p) => ({ ...p, loginBgColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg bg-transparent border border-white/15 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft.loginBgColor}
                  onChange={(e) => setDraft((p) => ({ ...p, loginBgColor: e.target.value }))}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Login Button &amp; Heading Accent</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={draft.loginAccentColor}
                  onChange={(e) => setDraft((p) => ({ ...p, loginAccentColor: e.target.value }))}
                  className="w-10 h-10 rounded-lg bg-transparent border border-white/15 cursor-pointer"
                />
                <input
                  type="text"
                  value={draft.loginAccentColor}
                  onChange={(e) => setDraft((p) => ({ ...p, loginAccentColor: e.target.value }))}
                  className="flex-1 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Login Heading Line 1</label>
              <input
                type="text"
                value={draft.loginHeadingLine1}
                onChange={(e) => setDraft((p) => ({ ...p, loginHeadingLine1: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Login Heading Line 2</label>
              <input
                type="text"
                value={draft.loginHeadingLine2}
                onChange={(e) => setDraft((p) => ({ ...p, loginHeadingLine2: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Login Screen Logo URL</label>
              <input
                type="text"
                value={draft.loginLogoUrl}
                onChange={(e) => setDraft((p) => ({ ...p, loginLogoUrl: e.target.value }))}
                placeholder="https://.../login-logo.png"
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
          </div>
        </div>

        {/* Support Channels & Social Links */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-white">
            Support Contact &amp; Social Media Links
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Support Email / Contact</label>
              <input
                type="text"
                value={draft.supportContact || ''}
                onChange={(e) => setDraft((p) => ({ ...p, supportContact: e.target.value }))}
                placeholder="support@battlesgame.app"
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Support Timing</label>
              <input
                type="text"
                value={draft.supportTiming || ''}
                onChange={(e) => setDraft((p) => ({ ...p, supportTiming: e.target.value }))}
                placeholder="10:00 AM – 10:00 PM IST"
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Telegram Link</label>
              <input
                type="text"
                value={draft.telegramLink || ''}
                onChange={(e) => setDraft((p) => ({ ...p, telegramLink: e.target.value }))}
                placeholder="https://t.me/..."
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">WhatsApp Link</label>
              <input
                type="text"
                value={draft.whatsappLink || ''}
                onChange={(e) => setDraft((p) => ({ ...p, whatsappLink: e.target.value }))}
                placeholder="https://wa.me/..."
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Instagram Link</label>
              <input
                type="text"
                value={draft.instagramLink || ''}
                onChange={(e) => setDraft((p) => ({ ...p, instagramLink: e.target.value }))}
                placeholder="https://instagram.com/..."
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">YouTube Link</label>
              <input
                type="text"
                value={draft.youtubeLink || ''}
                onChange={(e) => setDraft((p) => ({ ...p, youtubeLink: e.target.value }))}
                placeholder="https://youtube.com/..."
                className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
          </div>
        </div>

        {/* Legal & Info Documents */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-white">
            Legal &amp; Policy Content (Shown in User Menu)
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 mb-1">Rules &amp; Regulations</label>
              <textarea
                rows={4}
                value={draft.rulesText || ''}
                onChange={(e) => setDraft((p) => ({ ...p, rulesText: e.target.value }))}
                placeholder="Enter official tournament rules..."
                className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">About Us</label>
              <textarea
                rows={4}
                value={draft.aboutUs || ''}
                onChange={(e) => setDraft((p) => ({ ...p, aboutUs: e.target.value }))}
                placeholder="About Battles Game..."
                className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Privacy Policy</label>
              <textarea
                rows={4}
                value={draft.privacyPolicy || ''}
                onChange={(e) => setDraft((p) => ({ ...p, privacyPolicy: e.target.value }))}
                placeholder="Privacy policy text..."
                className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 mb-1">Terms &amp; Conditions</label>
              <textarea
                rows={4}
                value={draft.termsConditions || ''}
                onChange={(e) => setDraft((p) => ({ ...p, termsConditions: e.target.value }))}
                placeholder="Terms and conditions text..."
                className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white"
              />
            </div>
          </div>
          {isAdmin && (
            <button
              type="submit"
              disabled={savingCfg}
              className="h-11 px-6 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold inline-flex items-center gap-2 disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              {savingCfg ? 'Saving All Settings...' : 'Save All App Settings & Interior'}
            </button>
          )}
        </div>

        {/* Payment Gateway API Token & Return Callback Configuration */}
        {isAdmin && (
          <div className="rounded-2xl bg-[#0b1b3a] border border-emerald-400/35 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
                  <CreditCard className="w-4 h-4 text-emerald-400" />
                  Payment Gateway &amp; API Token Settings
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Players can only add money via this gateway. Wallet balance is never credited until a verified return call arrives from the gateway.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  data.paymentGateway?.enabled && data.paymentGateway?.hasApiToken
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                    : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                }`}
              >
                {data.paymentGateway?.enabled && data.paymentGateway?.hasApiToken
                  ? 'Active & Token Configured'
                  : 'Inactive / Token Required'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="rounded-xl bg-[#061024] border border-white/10 p-3 flex items-center justify-between cursor-pointer">
                <div>
                  <p className="font-semibold text-white">Enable Payment Gateway</p>
                  <p className="text-[11px] text-slate-400">Allow player Add Money deposits</p>
                </div>
                <input
                  type="checkbox"
                  checked={pgEnabled}
                  onChange={(e) => setPgEnabled(e.target.checked)}
                />
              </label>

              <div>
                <label className="block text-slate-300 mb-1">Gateway Provider</label>
                <select
                  value={pgProvider}
                  onChange={(e) => setPgProvider(e.target.value as PaymentGatewayProvider)}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
                >
                  <option value="upi_gateway">UPI Gateway / XPay / Pay0</option>
                  <option value="cashfree">Cashfree Payment Gateway</option>
                  <option value="razorpay">Razorpay Payment Gateway</option>
                  <option value="custom_webhook">Custom API / Webhook Gateway</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Gateway Display Name</label>
                <input
                  type="text"
                  value={pgDisplayName}
                  onChange={(e) => setPgDisplayName(e.target.value)}
                  placeholder="UPI Payment Gateway"
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300">Gateway API Token / Key</label>
                  {data.paymentGateway?.hasApiToken && (
                    <span className="font-mono text-[10px] text-emerald-300">
                      Saved: {data.paymentGateway.apiTokenMasked}
                      {data.paymentGateway.envTokenActive ? ' (ENV)' : ''}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={pgApiToken}
                  onChange={(e) => setPgApiToken(e.target.value)}
                  placeholder={
                    data.paymentGateway?.hasApiToken
                      ? 'Leave blank to keep existing token, or paste new token'
                      : 'Paste your Payment Gateway API Token'
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-slate-300">API / Webhook Secret (Optional HMAC)</label>
                  {data.paymentGateway?.hasApiSecret && (
                    <span className="font-mono text-[10px] text-emerald-300">
                      Saved: {data.paymentGateway.apiSecretMasked}
                    </span>
                  )}
                </div>
                <input
                  type="password"
                  value={pgApiSecret}
                  onChange={(e) => setPgApiSecret(e.target.value)}
                  placeholder={
                    data.paymentGateway?.hasApiSecret
                      ? 'Leave blank to keep existing secret'
                      : 'Paste Gateway Secret / Webhook Key'
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Create Order API URL (Optional https://)</label>
                <input
                  type="url"
                  value={pgCreateOrderUrl}
                  onChange={(e) => setPgCreateOrderUrl(e.target.value)}
                  placeholder="https://api.yourgateway.com/api/create-order"
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-300 mb-1">Check Order Status API URL (Optional https://)</label>
                <input
                  type="url"
                  value={pgCheckStatusUrl}
                  onChange={(e) => setPgCheckStatusUrl(e.target.value)}
                  placeholder="https://api.yourgateway.com/api/check-order-status"
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-300 mb-1">Minimum Deposit (₹10+)</label>
                <input
                  type="number"
                  min={10}
                  max={10000}
                  value={pgMinDeposit}
                  onChange={(e) => setPgMinDeposit(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Maximum Deposit (₹)</label>
                <input
                  type="number"
                  min={100}
                  max={100000}
                  value={pgMaxDeposit}
                  onChange={(e) => setPgMaxDeposit(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </div>
            </div>

            {/* Copyable Callback / Return URLs for Provider Dashboard */}
            <div className="rounded-xl bg-[#061024] border border-white/10 p-3.5 space-y-2">
              <p className="text-[11px] font-semibold text-cyan-300">
                Paste these Return / Webhook URLs in your Payment Gateway Dashboard:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0b1b3a] px-3 py-2 border border-white/10">
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400">Webhook Return URL (POST)</p>
                    <p className="font-mono text-[11px] text-white truncate">
                      {typeof window !== 'undefined' ? `${window.location.origin}/api/wallet/gateway/webhook` : '/api/wallet/gateway/webhook'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const u = `${window.location.origin}/api/wallet/gateway/webhook`;
                      void navigator.clipboard?.writeText(u);
                      onToast('Webhook URL copied!');
                    }}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-cyan-300 shrink-0"
                    title="Copy Webhook URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0b1b3a] px-3 py-2 border border-white/10">
                  <div className="min-w-0">
                    <p className="text-[10px] text-slate-400">Browser Redirect Return URL (GET/POST)</p>
                    <p className="font-mono text-[11px] text-white truncate">
                      {typeof window !== 'undefined' ? `${window.location.origin}/api/wallet/gateway/return` : '/api/wallet/gateway/return'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const u = `${window.location.origin}/api/wallet/gateway/return`;
                      void navigator.clipboard?.writeText(u);
                      onToast('Return URL copied!');
                    }}
                    className="p-1.5 rounded bg-white/10 hover:bg-white/20 text-cyan-300 shrink-0"
                    title="Copy Return URL"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={pgBusy}
                onClick={handleSavePaymentGateway}
                className="h-10 px-5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-2 disabled:opacity-60"
              >
                <KeyRound className="w-4 h-4" />
                {pgBusy ? 'Saving Gateway...' : 'Save Payment Gateway API Token'}
              </button>
              {data.paymentGateway?.hasApiToken && !data.paymentGateway?.envTokenActive && (
                <button
                  type="button"
                  disabled={pgBusy}
                  onClick={async () => {
                    setPgBusy(true);
                    try {
                      await api.updatePaymentGateway({ clearApiToken: true, clearApiSecret: true, enabled: false });
                      onToast('Gateway API token cleared.');
                      await onRefresh();
                    } finally {
                      setPgBusy(false);
                    }
                  }}
                  className="h-10 px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold"
                >
                  Clear Token &amp; Disable
                </button>
              )}
            </div>
          </div>
        )}
      </form>
    );
  }

  // =========================================================================
  // REPORTS & EXPORT
  // =========================================================================
  if (section === 'reports') {
    const inDateRange = (iso?: string | null): boolean => {
      if (rangePreset === 'All' || !iso) return true;
      const t = new Date(iso).getTime();
      if (Number.isNaN(t)) return true;
      const now = Date.now();
      if (rangePreset === 'Daily') return now - t <= 24 * 60 * 60 * 1000;
      if (rangePreset === 'Weekly') return now - t <= 7 * 24 * 60 * 60 * 1000;
      if (rangePreset === 'Monthly') return now - t <= 30 * 24 * 60 * 60 * 1000;
      if (rangePreset === 'Custom') {
        const d = iso.slice(0, 10);
        if (customStart && d < customStart) return false;
        if (customEnd && d > customEnd) return false;
      }
      return true;
    };

    const buildDataset = (): {
      headers: string[];
      rows: Array<Array<string | number>>;
    } => {
      if (reportType === 'Users') {
        const list = data.users.filter((u) => inDateRange(u.registrationDate));
        return {
          headers: ['ID', 'Username', 'Full Name', 'Email', 'Mobile', 'UID', 'Wallet', 'Status', 'Registered'],
          rows: list.map((u) => [
            u.id,
            u.username,
            u.fullName,
            u.email,
            u.mobile,
            u.gameUid,
            u.walletBalance,
            u.accountStatus,
            u.registrationDate,
          ]),
        };
      }
      if (reportType === 'Tournaments') {
        const list = data.tournaments.filter((t) => inDateRange(t.createdAt || t.matchDate));
        return {
          headers: ['Code', 'Name', 'Category', 'Type', 'Entry Fee', 'Prize Pool', 'Slots', 'Status', 'Date'],
          rows: list.map((t) => [
            t.code,
            t.name,
            t.gameCategory,
            t.matchType,
            t.entryFee,
            t.prizePool,
            `${t.joinedCount}/${t.totalSlots}`,
            t.matchStatus,
            `${t.matchDate} ${t.matchTime}`,
          ]),
        };
      }
      if (reportType === 'Results') {
        const list = data.results.filter((r) => inDateRange(r.createdAt));
        return {
          headers: ['Tournament', 'Player', 'UID', 'Pos', 'Kills', 'Total Pts', 'Winner', 'Status', 'Dispute'],
          rows: list.map((r) => [
            r.tournamentName,
            r.playerUsername,
            r.playerUid,
            r.position,
            r.kills,
            r.totalPoints,
            r.winnerFlag ? 'Yes' : 'No',
            r.status,
            r.disputeStatus,
          ]),
        };
      }
      if (reportType === 'Transactions') {
        const list = data.transactions.filter((tx) => inDateRange(tx.createdAt));
        return {
          headers: ['ID', 'User ID', 'Type', 'Direction', 'Amount', 'Title', 'Status', 'Date'],
          rows: list.map((tx) => [
            tx.id,
            tx.userId,
            tx.type,
            tx.direction,
            tx.amount,
            tx.title,
            tx.status,
            tx.createdAt,
          ]),
        };
      }
      if (reportType === 'Rewards') {
        const list = data.rewards.filter((rw) => inDateRange(rw.createdAt));
        return {
          headers: ['ID', 'Reward', 'Tournament', 'Winner', 'Points', 'Status', 'Created'],
          rows: list.map((rw) => [
            rw.id,
            rw.name,
            rw.tournamentName,
            rw.winnerUsername,
            rw.points,
            rw.status,
            rw.createdAt,
          ]),
        };
      }
      if (reportType === 'Support') {
        const list = data.tickets.filter((tk) => inDateRange(tk.createdAt));
        return {
          headers: ['ID', 'Username', 'Category', 'Subject', 'Status', 'Assigned Staff', 'Created'],
          rows: list.map((tk) => [
            tk.id,
            tk.username,
            tk.category,
            tk.subject,
            tk.status,
            tk.assignedStaffName || 'Unassigned',
            tk.createdAt,
          ]),
        };
      }
      const staffLogs = data.auditLogs.filter(
        (l) => l.actorType === 'staff' && inDateRange(l.createdAt),
      );
      return {
        headers: ['Time', 'Staff Email', 'Username', 'Module', 'Action', 'Target', 'Details'],
        rows: staffLogs.map((l) => [
          l.createdAt,
          l.actorEmail,
          l.actorUsername,
          l.module,
          l.action,
          l.target,
          l.details,
        ]),
      };
    };

    const dataset = buildDataset();

    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-cyan-400" />
              Reports &amp; Data Export
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  exportRowsToCsv(
                    `battles-${reportType.toLowerCase().replace(/\s+/g, '-')}-${new Date().toISOString().slice(0, 10)}.csv`,
                    dataset.headers,
                    dataset.rows,
                  );
                  onToast(`Exported ${dataset.rows.length} ${reportType} rows to CSV.`);
                }}
                className="h-9 px-3.5 rounded-xl bg-cyan-400 text-slate-950 font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV ({dataset.rows.length})
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3.5 rounded-xl bg-[#10295c] border border-white/15 text-white font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" /> Print Report
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            >
              <option value="Users">User Report</option>
              <option value="Tournaments">Tournament Report</option>
              <option value="Results">Match Result Report</option>
              <option value="Transactions">Transaction Report</option>
              <option value="Rewards">Reward Report</option>
              <option value="Support">Support Ticket Report</option>
              <option value="Staff Activity">Staff Activity Report</option>
            </select>
            <select
              value={rangePreset}
              onChange={(e) => setRangePreset(e.target.value as DateRangePreset)}
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            >
              <option value="All">All Time</option>
              <option value="Daily">Last 24 Hours (Daily)</option>
              <option value="Weekly">Last 7 Days (Weekly)</option>
              <option value="Monthly">Last 30 Days (Monthly)</option>
              <option value="Custom">Custom Date Range</option>
            </select>
            {rangePreset === 'Custom' && (
              <>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white font-mono"
                />
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 overflow-hidden">
          <div className="overflow-x-auto max-h-[460px]">
            <table className="w-full text-left">
              <thead className="bg-[#061024] text-slate-400 uppercase text-[10px]">
                <tr>
                  {dataset.headers.map((h) => (
                    <th key={h} className="py-3 px-3 whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {dataset.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={dataset.headers.length}
                      className="py-8 text-center text-slate-400"
                    >
                      No records found for this report filter.
                    </td>
                  </tr>
                ) : (
                  dataset.rows.slice(0, 100).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-white/5">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="py-2.5 px-3 text-slate-200 whitespace-nowrap">
                          {String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // ACTIVITY LOGS & SECURITY
  // =========================================================================
  if (section === 'security') {
    const adminLogs = data.auditLogs.filter((l) => l.actorType !== 'staff');
    const staffLogs = data.auditLogs.filter((l) => l.actorType === 'staff');
    const failedLogins = data.loginHistory.filter((l) => !l.success);

    return (
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'admin', label: `Admin Activity (${adminLogs.length})` },
              { id: 'staff', label: `Staff Activity (${staffLogs.length})` },
              { id: 'logins', label: `Login History (${data.loginHistory.length})` },
              { id: 'sessions', label: `Active Sessions (${data.activeSessions.length})` },
              { id: 'alerts', label: `Suspicious Alerts (${failedLogins.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSecTab(t.id)}
              className={`h-9 px-3.5 rounded-xl font-semibold transition-colors ${
                secTab === t.id
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-[#0b1b3a] border border-white/10 text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {(secTab === 'admin' || secTab === 'staff') && (
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 divide-y divide-white/10 max-h-[520px] overflow-y-auto">
            {(secTab === 'admin' ? adminLogs : staffLogs).length === 0 ? (
              <p className="p-6 text-center text-slate-400">No activity logs recorded yet.</p>
            ) : (
              (secTab === 'admin' ? adminLogs : staffLogs).map((log) => (
                <div key={log.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">
                      <span className="text-cyan-300">[{log.module}]</span> {log.action} · {log.target}
                    </p>
                    <p className="text-slate-400">
                      {log.actorUsername} ({log.actorEmail}) — {log.details}
                    </p>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">{fmtDate(log.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        )}

        {(secTab === 'logins' || secTab === 'alerts') && (
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 divide-y divide-white/10 max-h-[520px] overflow-y-auto">
            {(secTab === 'alerts' ? failedLogins : data.loginHistory).length === 0 ? (
              <p className="p-6 text-center text-slate-400">
                {secTab === 'alerts' ? 'No suspicious failed logins detected.' : 'No login events recorded yet.'}
              </p>
            ) : (
              (secTab === 'alerts' ? failedLogins : data.loginHistory).map((l) => (
                <div key={l.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    {l.success ? (
                      <Shield className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="font-semibold text-white">
                        {l.email} ({l.role}) ·{' '}
                        <span className={l.success ? 'text-emerald-300' : 'text-rose-300'}>
                          {l.success ? 'Success' : 'Failed'}
                        </span>
                      </p>
                      <p className="text-slate-400">
                        IP: {l.ip} {l.reason ? `· Reason: ${l.reason}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-slate-400 shrink-0">{fmtDate(l.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        )}

        {secTab === 'sessions' && (
          <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 divide-y divide-white/10">
            {data.activeSessions.length === 0 ? (
              <p className="p-6 text-center text-slate-400">No active sessions tracked.</p>
            ) : (
              data.activeSessions.map((s) => (
                <div key={s.id} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold text-white">
                      {s.username} ({s.email}) · <span className="text-cyan-300 uppercase">{s.role}</span>
                    </p>
                    <p className="text-slate-400 font-mono">
                      IP: {s.ip} · Started: {fmtDate(s.createdAt)}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        api.revokeSession(s.id).then(() => {
                          onToast('Session revoked.');
                          void onRefresh();
                        })
                      }
                      className="h-8 px-3 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 font-semibold shrink-0"
                    >
                      Revoke Session
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // BACKUP & RESTORE
  // =========================================================================
  if (section === 'backup') {
    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || '')) as { appConfig?: unknown };
          if (!parsed || typeof parsed !== 'object' || !parsed.appConfig) {
            onToast('Invalid backup JSON file: missing appConfig root key.');
            return;
          }
          setPendingRestore({ filename: file.name, snapshot: parsed });
        } catch {
          onToast('Unable to parse JSON backup file.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    };

    const confirmRestore = async () => {
      if (!pendingRestore) return;
      setBackupBusy(true);
      try {
        await api.restoreBackupJson(pendingRestore.snapshot);
        setPendingRestore(null);
        onToast('Database snapshot restored successfully!');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Restore failed.');
      } finally {
        setBackupBusy(false);
      }
    };

    return (
      <div className="space-y-5 text-xs">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            Database Backup &amp; Restore
          </h3>
          <p className="text-slate-300">
            Export a full JSON snapshot for instant restoration or download a 27-table MySQL (.sql) dump for external migration.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true);
                try {
                  await api.downloadBackup('json');
                  onToast('Downloaded full JSON backup.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'JSON backup failed.');
                } finally {
                  setBackupBusy(false);
                }
              }}
              className="min-h-[52px] px-4 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>Download Full JSON</span>
            </button>

            <button
              type="button"
              disabled={backupBusy}
              onClick={async () => {
                setBackupBusy(true);
                try {
                  await api.downloadBackup('sql');
                  onToast('Downloaded 27-table MySQL (.sql) backup.');
                } catch (err) {
                  onToast(err instanceof Error ? err.message : 'SQL backup failed.');
                } finally {
                  setBackupBusy(false);
                }
              }}
              className="min-h-[52px] px-4 rounded-xl bg-[#10295c] hover:bg-[#173675] border border-cyan-400/35 text-cyan-200 font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Database className="w-4 h-4" />
              <span>Export MySQL (.sql)</span>
            </button>

            <button
              type="button"
              disabled={!isAdmin || backupBusy}
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[52px] px-4 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" />
              <span>Restore from JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>
        </div>

        {pendingRestore && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-2xl bg-[#0b1b3a] border border-amber-400/50 p-5 space-y-4">
              <div className="flex items-center gap-2.5 text-amber-300">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <h4 className="font-display text-base font-bold text-white">Confirm Database Restore</h4>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Restore application data from <strong>{pendingRestore.filename}</strong>? Your current Admin credentials and active session are preserved automatically.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingRestore(null)}
                  className="h-10 px-4 rounded-xl bg-[#061024] border border-white/15 text-slate-300 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={backupBusy}
                  onClick={confirmRestore}
                  className="h-10 px-4 rounded-xl bg-amber-400 text-slate-950 font-bold"
                >
                  {backupBusy ? 'Restoring...' : 'Confirm Restore'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // ADMIN / STAFF PROFILE & PASSWORD / 2FA
  // =========================================================================
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfBusy(true);
    try {
      await api.updateAdminProfile({
        username: profUsername.trim(),
        avatarUrl: profAvatar.trim(),
        currentPassword: newPass ? currPass : undefined,
        newPassword: newPass || undefined,
        twoFactorEnabled: twoFaEnabled,
        twoFactorPin: twoFaPin.trim() || undefined,
      });
      setCurrPass('');
      setNewPass('');
      setTwoFaPin('');
      onToast('Profile & security settings updated.');
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setProfBusy(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5 text-xs">
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 flex items-center gap-4">
        {data.actor.avatarUrl ? (
          <img
            src={data.actor.avatarUrl}
            alt={data.actor.username}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-full object-cover border-2 border-cyan-400 shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-full bg-cyan-400/20 border-2 border-cyan-400 flex items-center justify-center shrink-0">
            <UserCog className="w-8 h-8 text-cyan-300" />
          </div>
        )}
        <div>
          <p className="font-mono text-cyan-300 uppercase font-bold">
            {data.actor.role.replace('_', ' ')}
            {data.actor.roleTitle ? ` · ${data.actor.roleTitle}` : ''}
          </p>
          <h3 className="font-display text-lg font-bold text-white">{data.actor.username}</h3>
          <p className="text-slate-300">{data.actor.email}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Last Login: {fmtDate(data.actor.lastLoginAt)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSaveProfile}
        className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4"
      >
        <h4 className="font-display text-base font-bold text-white">Account, Password &amp; 2FA PIN</h4>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-slate-300 mb-1">Display Username</label>
            <input
              type="text"
              required
              minLength={3}
              value={profUsername}
              onChange={(e) => setProfUsername(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
          </div>
          <div>
            <label className="block text-slate-300 mb-1">Avatar Image URL</label>
            <input
              type="text"
              value={profAvatar}
              onChange={(e) => setProfAvatar(e.target.value)}
              placeholder="https://.../avatar.jpg"
              className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-white/10 space-y-3">
          <p className="font-semibold text-white inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-cyan-400" /> Change Password (Optional)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              value={currPass}
              onChange={(e) => setCurrPass(e.target.value)}
              placeholder="Current Password"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
            <input
              type="password"
              minLength={6}
              value={newPass}
              onChange={(e) => setNewPass(e.target.value)}
              placeholder="New Password (min 6 chars)"
              className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white"
            />
          </div>
        </div>

        <div className="pt-2 border-t border-white/10 space-y-2.5">
          <label className="inline-flex items-center gap-2 text-white font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={twoFaEnabled}
              onChange={(e) => setTwoFaEnabled(e.target.checked)}
            />
            <KeyRound className="w-3.5 h-3.5 text-amber-400" />
            <span>Enable 2FA Verification PIN on Login</span>
          </label>
          {twoFaEnabled && (
            <input
              type="password"
              inputMode="numeric"
              value={twoFaPin}
              onChange={(e) => setTwoFaPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder={
                data.actor.twoFactorEnabled
                  ? 'Leave blank to keep current PIN, or enter new 4–6 digit PIN'
                  : 'Set 4–6 digit 2FA PIN'
              }
              className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-amber-400/35 text-white font-mono"
            />
          )}
        </div>

        <button
          type="submit"
          disabled={profBusy}
          className="h-11 px-5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold inline-flex items-center gap-2 disabled:opacity-60"
        >
          <Save className="w-4 h-4" />
          {profBusy ? 'Updating...' : 'Save Profile & Security'}
        </button>
      </form>
    </div>
  );
}
