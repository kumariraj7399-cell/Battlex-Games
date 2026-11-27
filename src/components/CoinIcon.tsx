export function CoinIcon({ size = 18 }: { size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className="inline-flex items-center justify-center rounded-full bg-gradient-to-b from-amber-300 to-amber-500 border border-amber-200 text-amber-950 font-bold leading-none shrink-0 shadow-sm"
      aria-hidden="true"
    >
      <span style={{ fontSize: Math.max(9, Math.round(size * 0.58)) }}>₹</span>
    </span>
  );
}
