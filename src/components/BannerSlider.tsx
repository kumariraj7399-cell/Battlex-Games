import { useEffect, useState } from 'react';
import { Shield } from 'lucide-react';
import type { BannerSlide } from '../types';

interface BannerSliderProps {
  slides: BannerSlide[];
  onBannerAction: (slide: BannerSlide) => void;
}

export function BannerSlider({ slides, onBannerAction }: BannerSliderProps) {
  const [index, setIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (slides.length <= 1) return;
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mediaQuery.matches) return;
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [slides.length]);

  if (slides.length === 0) return null;
  const current = slides[index] || slides[0];

  return (
    <section
      aria-label="Featured Promotions"
      className="relative rounded-2xl overflow-hidden bg-[#102240] border border-white/15 shadow-lg"
    >
      <div
        onClick={() => onBannerAction(current)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onBannerAction(current);
          }
        }}
        className="relative aspect-[16/9] sm:aspect-[21/8] w-full cursor-pointer group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
      >
        {!failedUrls[current.imageUrl] ? (
          <img
            src={current.imageUrl}
            alt={current.title}
            referrerPolicy="no-referrer"
            onError={() => setFailedUrls((prev) => ({ ...prev, [current.imageUrl]: true }))}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.02]"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#123166] to-[#081730] flex items-center justify-center">
            <Shield className="w-16 h-16 text-sky-400/40" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-[#061124]/95 via-[#061124]/45 to-transparent" />

        <div className="absolute top-3 left-3 sm:top-4 sm:left-5">
          <span className="inline-block px-2.5 py-1 rounded-md bg-amber-400 text-slate-950 font-display text-[10px] sm:text-xs font-extrabold tracking-wide shadow">
            {current.tag}
          </span>
        </div>

        <div className="absolute inset-x-0 bottom-0 p-3.5 sm:p-5 flex items-end justify-between gap-3">
          <div className="space-y-2 max-w-xl">
            <div>
              <h2 className="font-display text-lg sm:text-2xl font-extrabold text-white leading-tight text-balance">
                {current.title}
              </h2>
              <p className="text-[11px] sm:text-sm text-slate-200 mt-0.5 line-clamp-1">
                {current.subtitle}
              </p>
            </div>

            {current.redirectUrl && /^https?:\/\//i.test(current.redirectUrl) ? (
              <a
                href={current.redirectUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center min-h-[36px] px-4 py-1.5 rounded-full bg-[#6d3df2] hover:bg-[#5d2ee0] text-white font-semibold text-xs sm:text-sm transition-colors shadow-md"
              >
                {current.ctaLabel}
              </a>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onBannerAction(current);
                }}
                className="min-h-[36px] px-4 py-1.5 rounded-full bg-[#6d3df2] hover:bg-[#5d2ee0] text-white font-semibold text-xs sm:text-sm transition-colors shadow-md"
              >
                {current.ctaLabel}
              </button>
            )}
          </div>

          {/* Pagination Dots Bottom Right */}
          {slides.length > 1 && (
            <div className="flex items-center gap-1.5 pb-1 shrink-0">
              {slides.map((slide, idx) => (
                <button
                  key={slide.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIndex(idx);
                  }}
                  aria-label={`Slide ${idx + 1}`}
                  className={`rounded-full transition-all ${
                    idx === index
                      ? 'w-3 h-3 border-2 border-white bg-transparent'
                      : 'w-2 h-2 bg-white/60 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
