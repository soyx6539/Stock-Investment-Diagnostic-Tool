import {
  TrendingUp,
  Gauge,
  ArrowDownRight,
  BarChart3,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { CATEGORIES, type ScoreBreakdown } from "@/lib/supabase";

interface Props {
  breakdown: ScoreBreakdown;
}

/** One icon per scoring signal, so the six cards are told apart at a glance. */
const ICONS: Record<keyof ScoreBreakdown, LucideIcon> = {
  trend: TrendingUp,
  rsi: Gauge,
  dailyDrop: ArrowDownRight,
  mddVolume: BarChart3,
  bollinger: Waves,
  vix: Zap,
};

export function CategoryCards({ breakdown }: Props) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {CATEGORIES.map((cat) => {
        const val = breakdown[cat.key];
        const pct = Math.max(0, Math.min(100, (val / cat.max) * 100));
        const full = val >= cat.max;
        const Icon = ICONS[cat.key];
        return (
          <div
            key={cat.key}
            className="rounded-squircle border border-slate-200/80 bg-white p-4 shadow-card transition-[transform,box-shadow,border-color] duration-300 ease-spring hover:-translate-y-0.5 hover:border-brand-200 hover:shadow-card-hover dark:border-slate-800 dark:bg-slate-900 dark:shadow-none dark:hover:border-brand-500/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-2xl transition-colors ${
                    full
                      ? "bg-brand-600 text-white dark:bg-brand-500"
                      : "bg-brand-50 text-brand-600 dark:bg-brand-500/15 dark:text-brand-300"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2.2} />
                </span>
                <span className="min-w-0 text-[13px] font-semibold leading-snug text-slate-700 dark:text-slate-200">
                  {cat.label}
                </span>
              </div>
              <span className="flex-shrink-0 text-right">
                <span
                  className={`text-[17px] font-extrabold tabular-nums ${
                    full
                      ? "text-brand-700 dark:text-brand-300"
                      : val > 0
                      ? "text-slate-900 dark:text-white"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                >
                  {val}
                </span>
                <span className="ml-0.5 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                  / {cat.max}
                </span>
              </span>
            </div>

            <div className="m3e-progress mt-3">
              <div
                className={`m3e-progress-fill ${
                  val > 0
                    ? "bg-gradient-to-r from-brand-400 to-brand-600"
                    : "bg-transparent"
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>

            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              {cat.desc}
            </p>
          </div>
        );
      })}
    </div>
  );
}
