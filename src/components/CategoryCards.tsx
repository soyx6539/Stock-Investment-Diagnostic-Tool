import { CATEGORIES, type ScoreBreakdown } from "@/lib/supabase";

interface Props {
  breakdown: ScoreBreakdown;
}

export function CategoryCards({ breakdown }: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {CATEGORIES.map((cat) => {
        const val = breakdown[cat.key];
        const pct = (val / cat.max) * 100;
        const full = val >= cat.max;
        const partial = val > 0 && !full;
        return (
          <div
            key={cat.key}
            className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-4 transition hover:border-slate-600"
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-slate-200">
                {cat.label}
              </span>
              <span
                className={`text-sm font-bold tabular-nums ${
                  full
                    ? "text-emerald-400"
                    : partial
                    ? "text-amber-400"
                    : "text-slate-500"
                }`}
              >
                {val} / {cat.max}
              </span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-700 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  full ? "bg-emerald-500" : partial ? "bg-amber-500" : "bg-slate-600"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
