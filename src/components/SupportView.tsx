import {
  Headphones,
  MessageCircle,
  Send,
  Clock,
  Mail,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import type { AppInteriorConfig, SupportTicket, UserProfile } from '../types';

interface SupportViewProps {
  user: UserProfile | null;
  tickets: SupportTicket[];
  appConfig?: AppInteriorConfig;
  onTicketCreated: (ticket: SupportTicket) => void;
  onOpenAuth: () => void;
}

const FAQS = [
  {
    q: 'When are Room ID and Password released?',
    a: 'Room credentials are published 15 minutes before match start and are visible exclusively to registered participants inside the Match Room screen.',
  },
  {
    q: 'Can I get a refund if I cancel my tournament slot?',
    a: 'Yes. You can leave any Upcoming tournament before room credentials are published and receive an instant 100% demo points refund.',
  },
  {
    q: 'How are match winners and kill rewards verified?',
    a: 'Match staff review lobby scoreboards and player UIDs after match completion before publishing results and crediting prize points.',
  },
  {
    q: 'Why does the wallet use Demo Points (AP)?',
    a: 'Battles Game uses virtual coins for tournament simulation. Any real-currency gateway requires full KYC and regional regulatory compliance.',
  },
];

export function SupportView({
  user,
  tickets,
  appConfig,
  onTicketCreated,
  onOpenAuth,
}: SupportViewProps) {
  const [category, setCategory] = useState('Match Dispute');
  const [subject, setSubject] = useState('');
  const [matchCode, setMatchCode] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const supportTiming = appConfig?.supportTiming?.trim() || '10:00 AM – 10:00 PM IST';
  const supportContact = appConfig?.supportContact?.trim() || 'support@battlesgame.app';
  const telegramHref =
    appConfig?.telegramLink && /^https?:\/\//i.test(appConfig.telegramLink)
      ? appConfig.telegramLink
      : 'https://t.me/battlesgame_support';
  const whatsappHref =
    appConfig?.whatsappLink && /^https?:\/\//i.test(appConfig.whatsappLink)
      ? appConfig.whatsappLink
      : 'https://wa.me/910000000000';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await api.createSupportTicket({
        category,
        subject,
        matchCode,
        message,
      });
      onTicketCreated(res.ticket);
      setSubject('');
      setMatchCode('');
      setMessage('');
      setFeedback({ ok: true, text: `Support ticket ${res.ticket.id} submitted.` });
    } catch (err) {
      setFeedback({ ok: false, text: err instanceof Error ? err.message : 'Unable to submit ticket.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Support Channels */}
      <div className="rounded-2xl bg-gradient-to-br from-[#0e2d66] to-[#081938] border border-cyan-400/50 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-white inline-flex items-center gap-2">
              <Headphones className="w-6 h-6 text-cyan-400" />
              Customer Support
            </h2>
            <p className="text-xs sm:text-sm text-slate-300 mt-1">
              Submit match complaints, technical reports, or connect with our support desk.
            </p>
          </div>
          <div className="text-xs text-cyan-200 space-y-1">
            <p className="inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-cyan-400" />
              Support Timing: {supportTiming}
            </p>
            <p className="flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-cyan-400" />
              {supportContact}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <a
            href={telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0b1b3a] hover:bg-[#102652] border border-cyan-400/40 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <Send className="w-4 h-4 text-cyan-400" />
            <span>Telegram Support Desk</span>
          </a>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#0b1b3a] hover:bg-[#102652] border border-emerald-400/40 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
          >
            <MessageCircle className="w-4 h-4 text-emerald-400" />
            <span>WhatsApp Support Desk</span>
          </a>
        </div>
      </div>

      {/* Ticket Form & Ticket History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3.5"
        >
          <h3 className="font-display text-base font-bold text-white">
            Create Support Ticket / Submit Complaint
          </h3>

          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs border ${
                feedback.ok
                  ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-500/15 border-rose-400/40 text-rose-200'
              }`}
            >
              {feedback.text}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
              >
                <option value="Match Dispute">Match Dispute</option>
                <option value="Cheating Report">Cheating / Hacker Report</option>
                <option value="Wallet & Points">Wallet & Points</option>
                <option value="Room Issue">Room Access Issue</option>
                <option value="Account Help">Account Help</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Match ID (Optional)</label>
              <input
                type="text"
                value={matchCode}
                onChange={(e) => setMatchCode(e.target.value.toUpperCase())}
                placeholder="AP-1042"
                className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white font-mono focus:outline-none focus:border-cyan-400"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Subject</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of your issue"
              className="w-full h-11 px-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-300 mb-1">Complaint / Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Describe what happened, including player UIDs or timestamps..."
              className="w-full p-3.5 rounded-xl bg-[#061024] border border-cyan-400/30 text-sm text-white focus:outline-none focus:border-cyan-400"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[46px] rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-sm disabled:opacity-60"
          >
            {submitting ? 'Submitting Ticket...' : user ? 'Submit Support Ticket' : 'Sign In to Submit Ticket'}
          </button>
        </form>

        {/* Ticket History */}
        <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-white">Ticket History</h3>
          {!user ? (
            <p className="text-xs text-slate-400">Sign in to track your support tickets.</p>
          ) : tickets.length === 0 ? (
            <p className="text-xs text-slate-400">You have not submitted any tickets yet.</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl bg-[#061024] border border-cyan-400/20 p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-cyan-300 font-semibold">
                      {t.id} · {t.category}
                    </span>
                    <span className="font-semibold text-slate-200">{t.status}</span>
                  </div>
                  <p className="font-semibold text-white text-sm">{t.subject}</p>
                  <p className="text-xs text-slate-300">{t.message}</p>
                  {t.reply && (
                    <div className="mt-2 pt-2 border-t border-cyan-400/15 text-xs text-emerald-200">
                      <span className="font-semibold">Staff Reply:</span> {t.reply}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Frequently Asked Questions */}
      <div className="rounded-2xl bg-[#0b1b3a] border border-cyan-400/35 overflow-hidden">
        <div className="p-4 border-b border-cyan-400/20">
          <h3 className="font-display text-base font-bold text-white">Frequently Asked Questions</h3>
        </div>
        <div className="divide-y divide-cyan-400/15">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={idx}>
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left text-sm font-semibold text-white hover:bg-white/5"
                >
                  <span>{item.q}</span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-cyan-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <p className="px-4 pb-4 text-xs sm:text-sm text-slate-300">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
