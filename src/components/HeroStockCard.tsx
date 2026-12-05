import { ArrowUpRight, Loader2 } from "lucide-react";
import { getBand, type DiagnosticResult, type StockRow } from "@/lib/supabase";
import { formatPrice } from "@/lib/format";
import { ChangeText, TickerAvatar } from "@/components/StockCard";

interface Props {
  stock: StockRow;
  diagnostic: DiagnosticResult | "loading" | undefined;
  onSelect: () => void;
}

/**
 * 대표 종목 히어로 카드 — SOXL sits above the grid at full width, with the
 * score read as one large number and a thick progress bar underneath, the way
 * the approved M3E mockup lays it out.
 */
export function HeroStockCard({ stock, diagnostic, onSelect }: Props) {
  const loading = diagnostic === "loading";
  const d = diagnostic && diagnostic !== "loading" ? diagnostic : undefined;
  const score = d?.total ?? null;
  const band = score != null ? getBand(score) : null;
  const price = d?.metrics.price ?? null;
  const change = d?.metrics.dailyChangePct ?? null;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`대표 종목 ${stock.ticker} ${stock.name}${score != null ? `, ${score}점 ${band?.label}` : ""}`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className="m3e-card cursor-pointer p-4 focus-visible:ring-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <TickerAvatar stock={stock} size="lg" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-[19px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">
                {stock.ticker}
              </span>
              {stock.is_leverage && stock.base_index && (
                <span className="rounded-full border border-brand-100 bg-brand-50 px-1.5 py-px text-[10px] font-semibold leading-tight text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200">
                  기초 {stock.base_index}
                </span>
              )}
            </div>
            <div className="mt-0.5 line-clamp-2 text-[12px] leading-snug text-slate-500 dark:text-slate-400">
              {stock.name}
            </div>
          </div>
        </div>

        <div className="flex flex-shrink-0 flex-col items-end gap-1.5">
          {loading ? (
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
          ) : score != null ? (
            <div className="flex items-baseline">
              <span className="text-[34px] font-extrabold leading-none tabular-nums tracking-tight text-brand-700 dark:text-brand-300">
                {score}
              </span>
              <span className="ml-1 text-[11px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                /100
              </span>
            </div>
          ) : (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">점수 대기</span>
          )}
          {band && <span className={`m3e-pill ${band.badge}`}>{band.label}</span>}
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="text-[24px] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 dark:text-white">
            {price != null ? formatPrice(price, stock.ticker) : "—"}
          </span>
          <ChangeText value={change} className="text-[12px]" />
        </div>
        <span className="flex items-center gap-0.5 text-[11px] font-semibold text-brand-600 dark:text-brand-300">
          상세 진단
          <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
        <div
          className="h-full rounded-full transition-[width] duration-700 ease-emphasized"
          style={{
            width: `${score != null ? Math.max(0, Math.min(100, score)) : 0}%`,
            backgroundImage: "linear-gradient(90deg, #93B4FF, #2563EB)",
          }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
    </div>
  );
}
