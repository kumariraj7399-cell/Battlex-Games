import { Shield, Crosshair, Flame, Zap, Crown, Swords } from 'lucide-react';

export const AVATAR_OPTIONS = [
  { id: 'crest-cyan', label: 'Cyan Shield', bg: 'from-cyan-500 to-blue-600' },
  { id: 'striker-indigo', label: 'Royal Striker', bg: 'from-blue-500 to-indigo-700' },
  { id: 'blaze-amber', label: 'Apex Flame', bg: 'from-amber-500 to-orange-600' },
  { id: 'viper-emerald', label: 'Viper Surge', bg: 'from-emerald-500 to-teal-700' },
  { id: 'crown-gold', label: 'Champion Crest', bg: 'from-sky-400 to-blue-700' },
  { id: 'blade-slate', label: 'Steel Blade', bg: 'from-slate-600 to-slate-800' },
] as const;

export function AvatarBadge({
  avatarId,
  size = 'md',
}: {
  avatarId: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const opt = AVATAR_OPTIONS.find((a) => a.id === avatarId) || AVATAR_OPTIONS[0];
  const dims =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-16 h-16' : 'w-10 h-10';
  const iconSize = size === 'sm' ? 15 : size === 'lg' ? 28 : 18;

  const renderIcon = () => {
    switch (opt.id) {
      case 'striker-indigo':
        return <Crosshair size={iconSize} className="text-white" />;
      case 'blaze-amber':
        return <Flame size={iconSize} className="text-white" />;
      case 'viper-emerald':
        return <Zap size={iconSize} className="text-white" />;
      case 'crown-gold':
        return <Crown size={iconSize} className="text-white" />;
      case 'blade-slate':
        return <Swords size={iconSize} className="text-white" />;
      default:
        return <Shield size={iconSize} className="text-white" />;
    }
  };

  return (
    <div
      className={`${dims} rounded-full bg-gradient-to-br ${opt.bg} flex items-center justify-center border border-cyan-300/60 shrink-0 shadow-sm`}
    >
      {renderIcon()}
    </div>
  );
}
