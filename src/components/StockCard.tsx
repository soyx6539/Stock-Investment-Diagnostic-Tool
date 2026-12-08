import { Loader2, X } from "lucide-react";
import { getBand, type DiagnosticResult, type StockRow } from "@/lib/supabase";
import { useTurnover } from "@/lib/liquidity";
import {
  formatPrice,
  formatTurnover,
  isLowLiquidity,
  koreanMarketName,
  marketOf,
  turnoverThresholdLabel,
} from "@/lib/format";

interface Props {
  stock: StockRow;
  diagnostic: DiagnosticResult | "loading" | undefined;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
}

/** Small squircle "logo" — brand initials keep the card identifiable without assets. */
export function TickerAvatar({
  stock,
  size = "sm",
}: {
  stock: StockRow;
  size?: "sm" | "lg";
}) {
  const label =
    marketOf(stock.ticker) === "KR"
      ? (stock.name || stock.ticker).trim().charAt(0)
      : stock.ticker.replace(/[^A-Z0-9]/g, "").slice(0, 2);
  const box = size === "lg" ? "h-12 w-12 rounded-squircle text-[13px]" : "h-9 w-9 rounded-[0.9rem] text-[11px]";
  return (
    <span
      aria-hidden
      className={`${box} flex flex-shrink-0 items-center justify-center bg-gradient-to-br from-brand-50 to-brand-100 font-extrabold tracking-tight text-brand-700 dark:from-brand-500/20 dark:to-brand-500/10 dark:text-brand-200`}
    >
      {label}
    </span>
  );
}

/** ▲/▼ + percentage, colored by direction. */
export function ChangeText({
  value,
  className = "",
}: {
  value: number | null | undefined;
  className?: string;
}) {
  if (value == null) {
    return <span className={`tabular-nums text-slate-400 dark:text-slate-500 ${className}`}>—</span>;
  }
  const up = value >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 font-semibold tabular-nums ${
        up ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"
      } ${className}`}
    >
      <span aria-hidden className="text-[9px] leading-none">
        {up ? "▲" : "▼"}
      </span>
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

/**
 * Compact M3E stock card for the 2-column (mobile) / 3-column (desktop) grid.
 * Ticker · name, price, 100점 score and the band pill all live on this card;
 * tapping it opens the detail sheet.
 */
export function StockCard({ stock, diagnostic, selected, onSelect, onDelete }: Props) {
  const loading = diagnostic === "loading";
  const d = diagnostic && diagnostic !== "loading" ? diagnostic : undefined;
  const score = d?.total ?? null;
  const band = score != null ? getBand(score) : null;
  const price = d?.metrics.price ?? null;
  const change = d?.metrics.dailyChangePct ?? null;
  const krMarket = koreanMarketName(stock.ticker);
  const turnover = useTurnover(stock.ticker, d?.metrics.avgTurnover20d ?? null);
  const lowLiquidity = isLowLiquidity(turnover, stock.ticker, d?.metrics.lowLiquidity);
  const liquidityHint = `20일 평균 거래대금 ${formatTurnover(turnover, stock.ticker)} · 기준 ${turnoverThresholdLabel(
    stock.ticker
  )} 미만`;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${stock.ticker} ${stock.name}${score != null ? `, ${score}점 ${band?.label}` : ""}${
        lowLiquidity ? ", 저유동성" : ""
      }`}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={`m3e-card group cursor-pointer p-3 focus-visible:ring-4 ${
        selected ? "m3e-card-selected" : ""
      }`}
    >
      <div className="flex items-start gap-2">
        <TickerAvatar stock={stock} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-bold leading-tight tracking-tight text-slate-900 dark:text-white">
            {stock.ticker}
          </div>
          <div className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
            {stock.name !== stock.ticker ? stock.name : "\u00A0"}
          </div>
        </div>
        {stock.ticker !== "SOXL" && (
          <button
            type="button"
            aria-label={`${stock.ticker} 삭제`}
            onClick={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            onKeyDown={(e) => e.stopPropagation()}
            className="-mr-1 -mt-1 rounded-full p-1 text-slate-300 transition hover:bg-rose-50 hover:text-rose-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 dark:text-slate-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-1">
        {loading ? (
          <div className="flex items-center gap-1.5 pb-0.5 text-[11px] text-slate-400 dark:text-slate-500">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            진단 중
          </div>
        ) : (
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold tabular-nums leading-tight text-slate-900 dark:text-white">
              {price != null ? formatPrice(price, stock.ticker) : "—"}
            </div>
            <ChangeText value={change} className="mt-0.5 text-[11px]" />
          </div>
        )}

        <div className="flex flex-shrink-0 items-baseline">
          {score != null ? (
            <>
              <span className="text-[22px] font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
                {score}
              </span>
              <span className="ml-0.5 text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                /100
              </span>
            </>
          ) : (
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              {loading ? "" : "점수 대기"}
            </span>
          )}
        </div>
      </div>

      <div className="m3e-progress mt-2.5">
        <div
          className="m3e-progress-fill"
          style={{
            width: `${score != null ? Math.max(0, Math.min(100, score)) : 0}%`,
            backgroundImage: "linear-gradient(90deg, #93B4FF, #2563EB)",
          }}
        />
      </div>

      <div className="mt-2.5 flex items-center justify-between gap-1">
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          {krMarket && (
            <span className="rounded-full border border-slate-200 bg-slate-50 px-1.5 py-px text-[10px] font-medium leading-tight text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              {krMarket}
            </span>
          )}
          {lowLiquidity && (
            <span
              title={liquidityHint}
              aria-label={liquidityHint}
              className="whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-semibold leading-tight text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
            >
              저유동성
            </span>
          )}
          {stock.is_leverage && stock.base_index && (
            <span className="truncate rounded-full border border-slate-200 bg-slate-50 px-1.5 py-px text-[10px] font-medium leading-tight text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              기초 {stock.base_index}
            </span>
          )}
        </div>
        {band ? (
          <span className={`m3e-pill flex-shrink-0 ${band.badge}`}>{band.label}</span>
        ) : (
          <span className="text-[10px] text-slate-300 dark:text-slate-600">—</span>
        )}
      </div>
    </div>
  );
}
