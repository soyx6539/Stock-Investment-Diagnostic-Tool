import { MARKETS, type Market } from "@/lib/format";

interface Props {
  market: Market;
  counts: Record<Market, number>;
  onChange: (market: Market) => void;
}

/**
 * 🇺🇸 미국 / 🇰🇷 한국 segment control at the top of the first screen.
 * M3E capsule: one pill slides to the chosen side instead of the buttons
 * repainting, so the switch reads as a single object moving.
 */
export function MarketSelector({ market, counts, onChange }: Props) {
  const activeIndex = market === "KR" ? 1 : 0;
  return (
    <div role="tablist" aria-label="시장 선택" className="m3e-tabbar max-w-md">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-sm transition-transform duration-300 ease-spring dark:bg-slate-800"
        style={{ transform: `translateX(${activeIndex * 100}%)` }}
      />
      {MARKETS.map((m) => {
        const active = market === m.key;
        const count = counts[m.key] ?? 0;
        return (
          <button
            key={m.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(m.key)}
            className={`relative z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold transition-colors duration-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/25 ${
              active
                ? "text-brand-700 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <span aria-hidden className="text-base leading-none">
              {m.flag}
            </span>
            <span>{m.label}</span>
            <span
              className={`rounded-full px-1.5 py-px text-[11px] font-medium tabular-nums transition-colors ${
                active
                  ? "bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200"
                  : "bg-slate-200/80 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {count}
            </span>
          </button>
        );
      })}
    </div>
  );
}
