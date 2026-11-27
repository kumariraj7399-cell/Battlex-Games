import { useEffect, useState } from 'react';
import {
  Bell,
  Image as ImageIcon,
  Megaphone,
  MessageSquare,
  Plus,
  Save,
  Search,
  Share2,
  Trash2,
} from 'lucide-react';
import { api, type ManageOverviewResponse } from '../../api/client';
import { syncAppInteriorToFirestore } from '../../firebase';
import type { AppInteriorConfig, BannerSlide, SupportTicket } from '../../types';
import { fmtDate } from './adminUtils';

interface AdminContentTabProps {
  section: 'banners' | 'announcements' | 'notifications' | 'support' | 'referrals';
  data: ManageOverviewResponse;
  appConfig: AppInteriorConfig;
  isAdmin: boolean;
  onRefresh: () => Promise<void>;
  onInteriorUpdated: (cfg: AppInteriorConfig) => void;
  onToast: (msg: string) => void;
}

export function AdminContentTab({
  section,
  data,
  appConfig,
  isAdmin,
  onRefresh,
  onInteriorUpdated,
  onToast,
}: AdminContentTabProps) {
  // Banners draft
  const [bannersDraft, setBannersDraft] = useState<BannerSlide[]>(appConfig.banners);
  const [savingBanners, setSavingBanners] = useState(false);

  // Announcements state
  const [annCategory, setAnnCategory] = useState('Admin');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annPublished, setAnnPublished] = useState(true);

  // Notifications state
  const [ntfCat, setNtfCat] = useState('Tournament');
  const [ntfTitle, setNtfTitle] = useState('');
  const [ntfMsg, setNtfMsg] = useState('');
  const [ntfScope, setNtfScope] = useState<'all' | 'selected'>('all');
  const [ntfSelectedUsers, setNtfSelectedUsers] = useState<string[]>([]);
  const [ntfSchedule, setNtfSchedule] = useState('');

  // Support state
  const [tktSearch, setTktSearch] = useState('');
  const [tktFilter, setTktFilter] = useState('All');
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [staffMap, setStaffMap] = useState<Record<string, string>>({});
  const [statusMap, setStatusMap] = useState<Record<string, SupportTicket['status']>>({});

  // Referral settings state
  const [refEnabled, setRefEnabled] = useState(data.referralSettings.enabled);
  const [refBonusA, setRefBonusA] = useState(data.referralSettings.referrerBonus);
  const [refBonusB, setRefBonusB] = useState(data.referralSettings.refereeBonus);
  const [refRules, setRefRules] = useState(data.referralSettings.rulesText);

  useEffect(() => {
    setBannersDraft(appConfig.banners);
  }, [appConfig.banners]);

  useEffect(() => {
    setRefEnabled(data.referralSettings.enabled);
    setRefBonusA(data.referralSettings.referrerBonus);
    setRefBonusB(data.referralSettings.refereeBonus);
    setRefRules(data.referralSettings.rulesText);
  }, [data.referralSettings]);

  // =========================================================================
  // BANNERS MANAGEMENT
  // =========================================================================
  if (section === 'banners') {
    const updateSlide = (idx: number, patch: Partial<BannerSlide>) => {
      setBannersDraft((prev) => prev.map((b, i) => (i === idx ? { ...b, ...patch } : b)));
    };
    const addSlide = () => {
      setBannersDraft((prev) => [
        ...prev,
        {
          id: `ban-${Date.now().toString().slice(-5)}`,
          tag: 'SPECIAL EVENT',
          title: 'New Tournament Banner',
          subtitle: 'Tap for event details',
          imageUrl: '/src/assets/images/banner_tournament_promo_1795758301675.jpg',
          ctaLabel: 'More details',
          actionType: 'earn',
          order: prev.length + 1,
          active: true,
        },
      ]);
    };
    const removeSlide = (idx: number) => {
      setBannersDraft((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSaveBanners = async (e: React.FormEvent) => {
      e.preventDefault();
      setSavingBanners(true);
      try {
        const res = await api.updateInterior({ banners: bannersDraft });
        onInteriorUpdated(res.appConfig);
        void syncAppInteriorToFirestore(res.appConfig);
        onToast('Home banners saved & published.');
        await onRefresh();
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Failed to save banners.');
      } finally {
        setSavingBanners(false);
      }
    };

    return (
      <form onSubmit={handleSaveBanners} className="space-y-4 text-xs">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-cyan-400" />
              Home Slider Banners ({bannersDraft.length})
            </h3>
            <div className="flex gap-2">
              <button type="button" onClick={addSlide} className="h-9 px-3 rounded-lg bg-[#10295c] border border-cyan-400/30 text-cyan-200 font-semibold inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Banner
              </button>
              {isAdmin && (
                <button type="submit" disabled={savingBanners} className="h-9 px-4 rounded-lg bg-cyan-400 text-slate-950 font-bold inline-flex items-center gap-1.5 disabled:opacity-60">
                  <Save className="w-3.5 h-3.5" /> {savingBanners ? 'Saving...' : 'Save Banners'}
                </button>
              )}
            </div>
          </div>

          <div className="space-y-3">
            {bannersDraft.map((ban, idx) => (
              <div key={ban.id} className="rounded-xl bg-[#061024] border border-white/10 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-cyan-300 font-bold">Banner #{idx + 1}</span>
                    <label className="inline-flex items-center gap-1.5 text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={ban.active !== false} onChange={(e) => updateSlide(idx, { active: e.target.checked })} />
                      <span>Active</span>
                    </label>
                  </div>
                  <button type="button" onClick={() => removeSlide(idx)} className="text-rose-300 hover:text-rose-200 inline-flex items-center gap-1">
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <img src={ban.imageUrl} alt={ban.title} referrerPolicy="no-referrer" className="w-full sm:w-40 h-24 rounded-lg object-cover border border-white/10 shrink-0" />
                  <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input type="text" value={ban.imageUrl} onChange={(e) => updateSlide(idx, { imageUrl: e.target.value })} placeholder="Image URL (https://...)" className="sm:col-span-2 h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                    <input type="number" value={ban.order ?? idx + 1} onChange={(e) => updateSlide(idx, { order: Number(e.target.value) })} placeholder="Display Order" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white font-mono" />
                    <input type="text" value={ban.title} onChange={(e) => updateSlide(idx, { title: e.target.value })} placeholder="Banner Title" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                    <input type="text" value={ban.tag} onChange={(e) => updateSlide(idx, { tag: e.target.value })} placeholder="Badge Tag" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                    <select value={ban.actionType} onChange={(e) => updateSlide(idx, { actionType: e.target.value as BannerSlide['actionType'] })} className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white">
                      <option value="earn">Redirect: Earn</option>
                      <option value="support">Redirect: Support</option>
                      <option value="tournament">Redirect: Tournament</option>
                    </select>
                    <input type="text" value={ban.subtitle} onChange={(e) => updateSlide(idx, { subtitle: e.target.value })} placeholder="Subtitle" className="sm:col-span-2 h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                    <input type="text" value={ban.ctaLabel} onChange={(e) => updateSlide(idx, { ctaLabel: e.target.value })} placeholder="CTA Label" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                    <input type="text" value={ban.startDate || ''} onChange={(e) => updateSlide(idx, { startDate: e.target.value })} placeholder="Start YYYY-MM-DD" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white font-mono" />
                    <input type="text" value={ban.endDate || ''} onChange={(e) => updateSlide(idx, { endDate: e.target.value })} placeholder="End YYYY-MM-DD" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white font-mono" />
                    <input type="text" value={ban.redirectUrl || ''} onChange={(e) => updateSlide(idx, { redirectUrl: e.target.value })} placeholder="Redirect URL (optional)" className="h-9 px-3 rounded-lg bg-[#0b1b3a] border border-white/15 text-white" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    );
  }

  // =========================================================================
  // ANNOUNCEMENTS MANAGEMENT
  // =========================================================================
  if (section === 'announcements') {
    return (
      <div className="space-y-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              await api.createAnnouncement({
                category: annCategory,
                title: annTitle,
                message: annMessage,
                published: annPublished,
              });
              setAnnTitle('');
              setAnnMessage('');
              onToast('Announcement saved.');
              await onRefresh();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Failed to create announcement.');
            }
          }}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-cyan-400" />
            Create Announcement
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={annCategory} onChange={(e) => setAnnCategory(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="Admin">Admin</option>
              <option value="Notice">Notice</option>
              <option value="Rules">Rules</option>
              <option value="Update">Update</option>
              <option value="Important">Important</option>
              <option value="Running">Running</option>
            </select>
            <input type="text" required value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement Title" className="sm:col-span-2 h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          <textarea required rows={3} value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} placeholder="Ticker and rules notice message..." className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-slate-300 cursor-pointer">
              <input type="checkbox" checked={annPublished} onChange={(e) => setAnnPublished(e.target.checked)} />
              <span>Publish immediately</span>
            </label>
            <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">Post Announcement</button>
          </div>
        </form>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 divide-y divide-white/10">
          {data.announcements.map((a) => (
            <div key={a.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="font-mono text-cyan-300">{a.category} · {a.published !== false ? 'Published' : 'Unpublished'} · {fmtDate(a.createdAt)}</p>
                <p className="font-bold text-white text-sm">{a.title}</p>
                <p className="text-slate-300 mt-0.5">{a.message}</p>
              </div>
              <div className="flex gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => api.updateAnnouncement(a.id, { published: a.published === false }).then(() => { onToast('Announcement visibility updated.'); void onRefresh(); })}
                  className="px-3 py-1.5 rounded-lg bg-[#061024] border border-white/15 text-slate-200"
                >
                  {a.published !== false ? 'Unpublish' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() => api.deleteAnnouncement(a.id).then(() => { onToast('Announcement deleted.'); void onRefresh(); })}
                  className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // NOTIFICATIONS MANAGEMENT
  // =========================================================================
  if (section === 'notifications') {
    return (
      <div className="space-y-6 text-xs">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            try {
              const res = await api.sendNotification({
                category: ntfCat,
                title: ntfTitle,
                message: ntfMsg,
                targetScope: ntfScope,
                targetUserIds: ntfScope === 'selected' ? ntfSelectedUsers : undefined,
                scheduledAt: ntfSchedule || undefined,
              });
              setNtfTitle('');
              setNtfMsg('');
              onToast(`Notification sent to ${res.sentCount} user(s).`);
              await onRefresh();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Failed to send notification.');
            }
          }}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3"
        >
          <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
            <Bell className="w-4 h-4 text-cyan-400" />
            Send Push / In-App Notification
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select value={ntfCat} onChange={(e) => setNtfCat(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="Tournament">Tournament Notification</option>
              <option value="Match Starting">Match Starting Alert</option>
              <option value="Result">Result Announcement</option>
              <option value="Winner">Winner Announcement</option>
              <option value="New Update">New Update Notice</option>
              <option value="Reward">Reward Notification</option>
              <option value="Support">Support Notice</option>
            </select>
            <select value={ntfScope} onChange={(e) => setNtfScope(e.target.value as 'all' | 'selected')} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
              <option value="all">Send to All Users ({data.users.length})</option>
              <option value="selected">Send to Selected Users</option>
            </select>
            <input type="text" value={ntfSchedule} onChange={(e) => setNtfSchedule(e.target.value)} placeholder="Schedule time (optional)" className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>

          {ntfScope === 'selected' && (
            <div className="rounded-xl bg-[#061024] border border-white/10 p-3 max-h-36 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-2">
              {data.users.map((u) => (
                <label key={u.id} className="flex items-center gap-2 text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ntfSelectedUsers.includes(u.id)}
                    onChange={() =>
                      setNtfSelectedUsers((prev) =>
                        prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id],
                      )
                    }
                  />
                  <span className="truncate">@{u.username}</span>
                </label>
              ))}
            </div>
          )}

          <input type="text" required value={ntfTitle} onChange={(e) => setNtfTitle(e.target.value)} placeholder="Notification Title" className="w-full h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          <textarea required rows={3} value={ntfMsg} onChange={(e) => setNtfMsg(e.target.value)} placeholder="Notification Message..." className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          <button type="submit" className="h-10 px-5 rounded-xl bg-cyan-400 text-slate-950 font-bold">
            Dispatch Notification
          </button>
        </form>

        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-2">
          <h4 className="font-display text-sm font-bold text-white">Recent Dispatched Notifications ({data.notifications.length})</h4>
          <div className="max-h-72 overflow-y-auto divide-y divide-white/10">
            {data.notifications.slice(0, 40).map((n) => (
              <div key={n.id} className="py-2 flex justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">[{n.category}] {n.title}</p>
                  <p className="text-slate-400">{n.message}</p>
                </div>
                <span className="font-mono text-slate-400 shrink-0">{fmtDate(n.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CUSTOMER SUPPORT DESK
  // =========================================================================
  if (section === 'support') {
    const filteredTickets = data.tickets.filter((t) => {
      const q = tktSearch.trim().toLowerCase();
      const matchQ = !q || t.id.toLowerCase().includes(q) || t.username.toLowerCase().includes(q) || t.userId.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q);
      const matchStatus = tktFilter === 'All' || t.status === tktFilter;
      return matchQ && matchStatus;
    });

    return (
      <div className="space-y-4 text-xs">
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input type="text" value={tktSearch} onChange={(e) => setTktSearch(e.target.value)} placeholder="Search Ticket ID, username, user ID..." className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
          </div>
          <select value={tktFilter} onChange={(e) => setTktFilter(e.target.value)} className="h-10 px-3 rounded-xl bg-[#061024] border border-white/15 text-white">
            <option value="All">All Tickets ({data.tickets.length})</option>
            <option value="Open">Open</option>
            <option value="In Review">In Review</option>
            <option value="Resolved">Resolved</option>
            <option value="Closed">Closed</option>
          </select>
        </div>

        <div className="space-y-3">
          {filteredTickets.length === 0 ? (
            <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/20 p-6 text-center text-slate-400">
              No matching support tickets.
            </div>
          ) : (
            filteredTickets.map((t) => (
              <div key={t.id} className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-cyan-300 font-bold">
                    {t.id} · @{t.username} · {t.category} {t.matchCode ? `· Match ${t.matchCode}` : ''}
                  </span>
                  <span className="font-semibold text-white">
                    {t.status} {t.assignedStaffName ? `· Assigned: ${t.assignedStaffName}` : ''}
                  </span>
                </div>
                <p className="font-semibold text-white text-sm">{t.subject}</p>
                <p className="text-slate-300">{t.message}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    value={staffMap[t.id] ?? t.assignedStaffId ?? ''}
                    onChange={(e) => setStaffMap((p) => ({ ...p, [t.id]: e.target.value }))}
                    className="h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                  >
                    <option value="">Assign Staff Member...</option>
                    {data.staffMembers.map((s) => (
                      <option key={s.id} value={s.id}>{s.username} ({s.roleTitle})</option>
                    ))}
                  </select>
                  <select
                    value={statusMap[t.id] ?? t.status}
                    onChange={(e) => setStatusMap((p) => ({ ...p, [t.id]: e.target.value as SupportTicket['status'] }))}
                    className="h-9 px-2.5 rounded-lg bg-[#061024] border border-white/15 text-white"
                  >
                    <option value="Open">Open</option>
                    <option value="In Review">In Review</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                  <input
                    type="text"
                    value={notesMap[t.id] ?? t.adminNotes ?? ''}
                    onChange={(e) => setNotesMap((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Internal admin note..."
                    className="h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={replyMap[t.id] ?? t.reply ?? ''}
                    onChange={(e) => setReplyMap((p) => ({ ...p, [t.id]: e.target.value }))}
                    placeholder="Write official reply to player..."
                    className="flex-1 h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      api
                        .replySupportTicket(t.id, {
                          status: statusMap[t.id] ?? 'Resolved',
                          reply: replyMap[t.id] ?? t.reply ?? 'Reviewed by Battles Game support.',
                          assignedStaffId: staffMap[t.id] ?? t.assignedStaffId ?? undefined,
                          adminNotes: notesMap[t.id] ?? t.adminNotes ?? undefined,
                        })
                        .then(() => {
                          onToast(`Updated ticket ${t.id}.`);
                          void onRefresh();
                        })
                    }
                    className="h-9 px-4 rounded-lg bg-cyan-400 text-slate-950 font-bold inline-flex items-center justify-center gap-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Save &amp; Reply
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // REFERRAL MANAGEMENT
  // =========================================================================
  return (
    <div className="space-y-6 text-xs">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api.updateReferralSettings({
              enabled: refEnabled,
              referrerBonus: refBonusA,
              refereeBonus: refBonusB,
              rulesText: refRules,
            });
            onToast('Referral program settings saved.');
            await onRefresh();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Failed to save referral settings.');
          }
        }}
        className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-5 space-y-3"
      >
        <h3 className="font-display text-base font-bold text-white inline-flex items-center gap-2">
          <Share2 className="w-4 h-4 text-cyan-400" />
          Referral Program Settings
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
          <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
            <input type="checkbox" checked={refEnabled} onChange={(e) => setRefEnabled(e.target.checked)} />
            <span>Enable Referral Bonuses</span>
          </label>
          <div>
            <label className="block text-slate-400 mb-1">Referrer Bonus (₹)</label>
            <input type="number" min={0} value={refBonusA} onChange={(e) => setRefBonusA(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
          </div>
          <div>
            <label className="block text-slate-400 mb-1">New User Bonus (₹)</label>
            <input type="number" min={0} value={refBonusB} onChange={(e) => setRefBonusB(Number(e.target.value))} className="w-full h-9 px-3 rounded-lg bg-[#061024] border border-white/15 text-white font-mono" />
          </div>
        </div>
        <textarea rows={2} value={refRules} onChange={(e) => setRefRules(e.target.value)} className="w-full p-3 rounded-xl bg-[#061024] border border-white/15 text-white" />
        {isAdmin && (
          <button type="submit" className="h-9 px-5 rounded-lg bg-cyan-400 text-slate-950 font-bold">
            Save Referral Settings
          </button>
        )}
      </form>

      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/25 p-4 space-y-2">
        <h4 className="font-display text-sm font-bold text-white">Referral History ({data.referrals.length})</h4>
        {data.referrals.length === 0 ? (
          <p className="text-slate-400">No referral redemptions recorded yet.</p>
        ) : (
          <div className="divide-y divide-white/10">
            {data.referrals.map((r) => (
              <div key={r.id} className="py-2 flex justify-between">
                <span className="text-white">
                  {r.referrerUsername || r.referrerUserId} invited <strong>@{r.referredUsername}</strong>
                </span>
                <span className="font-mono text-emerald-300">+₹{r.bonusAwarded} · {fmtDate(r.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
