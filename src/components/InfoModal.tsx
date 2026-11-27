import { X } from 'lucide-react';
import type { AppInteriorConfig } from '../types';
import type { InfoDocType } from './MenuView';

interface InfoModalProps {
  doc: InfoDocType | null;
  appConfig?: AppInteriorConfig;
  onClose: () => void;
}

const DOC_CONTENT: Record<InfoDocType, { title: string; sections: Array<{ h: string; p: string }> }> = {
  rules: {
    title: 'Rules & Regulations',
    sections: [
      {
        h: '1. Fair Play & Free Fire MAX Policy',
        p: 'All matches must be played on mobile devices using Free Fire MAX. Using modified clients, aimbots, wallhacks, or third-party overlays results in permanent account ban.',
      },
      {
        h: '2. POV / Screen Recording',
        p: 'Every player must keep their match POV screen recording saved for at least 24 hours after match completion in case staff requests device verification.',
      },
      {
        h: '3. Room Entry & Timeliness',
        p: 'Room ID and Password unlock 5–15 minutes before the scheduled start time strictly for confirmed participants. Sharing room credentials externally causes immediate disqualification.',
      },
      {
        h: '4. Refunds & Cancellations',
        p: 'If a lobby is cancelled by Battles Game staff due to technical issues or insufficient slots, 100% of entry coins are automatically refunded to your wallet.',
      },
    ],
  },
  faq: {
    title: 'Frequently Asked Questions',
    sections: [
      {
        h: 'When do I get Room ID & Password?',
        p: 'Room credentials unlock 5–15 minutes before match start inside the Contest Room screen strictly for registered players.',
      },
      {
        h: 'How do I pick my Team & Position?',
        p: 'Tap Join on any contest, select your Team and Position checkbox on the slot grid, enter your InGameName and InGameId, and confirm.',
      },
      {
        h: 'What coins does the wallet use?',
        p: 'Battles Game currently uses virtual demo coins so you can test tournament entries, refunds, and leaderboards safely.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    sections: [
      {
        h: 'Data Collection',
        p: 'Battles Game collects only your player profile details (full name, username, email, mobile number, and Game UID) necessary to verify tournament participation and prevent duplicate entries.',
      },
      {
        h: 'Credential & Room Protection',
        p: 'Passwords are salted and hashed server-side using scrypt. Public participant lists mask your Game UID, and Room ID/Password records are gated behind server-side participant verification.',
      },
    ],
  },
  terms: {
    title: 'Terms & Conditions',
    sections: [
      {
        h: 'Demo Coins Wallet Notice',
        p: 'The current wallet uses virtual demo coins for tournament simulation. Any transition to real-currency operations requires licensed payment gateways, age verification, and regional compliance.',
      },
      {
        h: 'Moderation Authority',
        p: 'Tournament referees and administrators retain final authority on match disputes, POV checks, and prize distribution.',
      },
    ],
  },
  about: {
    title: 'About Battles Game',
    sections: [
      {
        h: 'Competitive Mobile Esports Hub',
        p: 'Battles Game is built for competitive mobile gamers seeking structured Battle Royale, Clash Squad, and Lone Wolf tournaments with transparent slot tracking, protected room access, and verified leaderboards.',
      },
    ],
  },
};

export function InfoModal({ doc, appConfig, onClose }: InfoModalProps) {
  if (!doc) {
    return null;
  }
  const content = DOC_CONTENT[doc];
  const customBody =
    doc === 'rules'
      ? appConfig?.rulesText?.trim()
      : doc === 'privacy'
        ? appConfig?.privacyPolicy?.trim()
        : doc === 'terms'
          ? appConfig?.termsConditions?.trim()
          : doc === 'about'
            ? appConfig?.aboutUs?.trim()
            : '';

  const resolvedTitle =
    doc === 'about' && appConfig?.appName ? `About ${appConfig.appName}` : content.title;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
    >
      <div className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#081833] border border-white/20 text-slate-100 shadow-2xl overflow-hidden max-h-[88vh] flex flex-col">
        <div className="px-5 py-4 bg-[#081730] border-b border-white/10 flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-white">{resolvedTitle}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document"
            className="min-w-[40px] min-h-[40px] rounded-xl hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto space-y-4">
          {customBody ? (
            <div className="text-xs sm:text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {customBody}
            </div>
          ) : (
            content.sections.map((sec) => (
              <div key={sec.h}>
                <h3 className="font-display text-sm font-bold text-[#489cf2]">{sec.h}</h3>
                <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">{sec.p}</p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
