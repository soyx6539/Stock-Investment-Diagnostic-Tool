import { CATEGORIES, type ScoreBreakdown } from "@/lib/supabase";

interface Props {
  breakdown: ScoreBreakdown;
}

export function CategoryCards({ breakdown }: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {CATEGORIES.map((cat) => {
        const val = breakdown[cat.key];
        const pct = Math.max(0, Math.min(100, (val / cat.max) * 100));
        const full = val >= cat.max;
        const partial = val > 0 && !full;
        return (
          <div
            key={cat.key}
            className="surface p-4 transition hover:border-slate-300 dark:hover:border-slate-700"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-medium text-slate-600 dark:text-slate-300">
                {cat.label}
              </span>
              <span
                className={`text-sm font-bold tabular-nums ${
                  full
                    ? "text-emerald-600 dark:text-emerald-400"
                    : partial
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}
              >
                {val} / {cat.max}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  full ? "bg-emerald-500" : partial ? "bg-amber-500" : "bg-slate-300 dark:bg-slate-600"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
              {cat.desc}
            </p>
          </div>
        );
      })}
    </div>
  );
}
