import { MARKETS, type Market } from "@/lib/format";

interface Props {
  market: Market;
  counts: Record<Market, number>;
  onChange: (market: Market) => void;
}

/** 🇺🇸 미국 / 🇰🇷 한국 segment control at the top of the first screen. */
export function MarketSelector({ market, counts, onChange }: Props) {
  return (
    <div
      role="tablist"
      aria-label="시장 선택"
      className="grid w-full max-w-sm grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 dark:border-slate-800 dark:bg-slate-900"
    >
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
            className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
              active
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <span aria-hidden className="text-base leading-none">
              {m.flag}
            </span>
            <span>{m.label}</span>
            <span
              className={`rounded-full px-1.5 py-px text-[11px] font-medium tabular-nums ${
                active
                  ? "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300"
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
