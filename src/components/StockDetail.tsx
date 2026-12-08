import { useEffect } from "react";
import { AlertCircle, Info, Loader2, X } from "lucide-react";
import {
  getBand,
  type DiagnosticResult,
  type ScoreHistoryRow,
  type StockRow,
} from "@/lib/supabase";
import { formatPrice, formatTurnover, isLowLiquidity, koreanMarketName, turnoverThresholdLabel } from "@/lib/format";
import { ScoreWave } from "@/components/ScoreWave";
import { CategoryCards } from "@/components/CategoryCards";
import { HistoryChart } from "@/components/HistoryChart";
import { PriceChart } from "@/components/PriceChart";
import { HistoryTable } from "@/components/HistoryTable";
import { ChangeText, TickerAvatar } from "@/components/StockCard";

interface Props {
  stock: StockRow;
  diagnostic: DiagnosticResult | undefined;
  /** True while the first diagnosis for this ticker is still in flight. */
  loading: boolean;
  history: ScoreHistoryRow[];
  dark: boolean;
  onClose: () => void;
}

/**
 * 상세 점수 시트 — the M3E bottom-sheet/screen opened by any stock card.
 * Total score as a wavy gauge, then the six scoring signals as round cards,
 * then the raw metrics and the saved history. Everything the old inline detail
 * showed stays here.
 */
export function StockDetail({ stock, diagnostic, loading, history, dark, onClose }: Props) {
  const band = diagnostic ? getBand(diagnostic.total) : null;
  const ma200Ticker =
    stock.is_leverage && stock.base_index ? stock.base_index : stock.ticker;
  const krMarket = koreanMarketName(stock.ticker);
  const turnover = diagnostic?.metrics.avgTurnover20d ?? null;
  const lowLiquidity = diagnostic
    ? isLowLiquidity(turnover, stock.ticker, diagnostic.metrics.lowLiquidity)
    : false;
  const turnoverThreshold = turnoverThresholdLabel(stock.ticker);

  // Lock the page behind the sheet and let Escape close it.
  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${stock.ticker} 상세 진단`}
    >
      <button
        type="button"
        aria-label="상세 닫기"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-slate-900/40 backdrop-blur-[2px] animate-fade-in"
      />

      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-squircle-lg bg-canvas shadow-sheet animate-sheet-up dark:bg-slate-950 sm:rounded-squircle-lg sm:border sm:border-slate-200/80 dark:sm:border-slate-800">
        {/* header */}
        <div className="sticky top-0 z-10 border-b border-slate-200/70 bg-white/90 px-4 py-3 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/90">
          <div className="flex items-start gap-3">
            <TickerAvatar stock={stock} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[18px] font-extrabold leading-tight tracking-tight text-slate-900 dark:text-white">
                  {stock.ticker}
                </span>
                {krMarket && (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-1.5 py-px text-[10px] font-medium leading-tight text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    {krMarket}
                  </span>
                )}
                {stock.is_leverage && stock.base_index && (
                  <span className="rounded-full border border-brand-100 bg-brand-50 px-1.5 py-px text-[10px] font-semibold leading-tight text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/15 dark:text-brand-200">
                    기초 {stock.base_index}
                  </span>
                )}
                {lowLiquidity && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-1.5 py-px text-[10px] font-semibold leading-tight text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                    저유동성
                  </span>
                )}
              </div>
              <div className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                {stock.name}
              </div>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="text-[17px] font-bold tabular-nums text-slate-900 dark:text-white">
                  {diagnostic ? formatPrice(diagnostic.metrics.price, stock.ticker) : "—"}
                </span>
                <ChangeText
                  value={diagnostic?.metrics.dailyChangePct}
                  className="text-[11px]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/25 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* body */}
        <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 pb-10 pt-4">
          {/* 총점 + 물결 게이지 */}
          <div className="rounded-squircle border border-slate-200/80 bg-white p-4 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1 text-[12px] font-medium text-slate-500 dark:text-slate-400">
                  총점
                  <Info className="h-3.5 w-3.5 text-slate-300 dark:text-slate-600" />
                </div>
                {diagnostic ? (
                  <div className="mt-0.5 flex items-baseline">
                    <span className="text-[36px] font-extrabold leading-none tabular-nums tracking-tight text-brand-700 dark:text-brand-300">
                      {diagnostic.total}
                    </span>
                    <span className="ml-1 text-[12px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
                      /100
                    </span>
                  </div>
                ) : loading ? (
                  <div className="mt-2 flex items-center gap-2 text-[13px] text-slate-400 dark:text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    진단 중…
                  </div>
                ) : (
                  <div className="mt-1 text-[12px] leading-relaxed text-slate-400 dark:text-slate-500">
                    아직 진단 결과가 없습니다. 오른쪽 위 <b>지금 즉시 진단</b>을 눌러 주세요.
                  </div>
                )}
              </div>
              {band && <span className={`m3e-pill ${band.badge}`}>{band.label}</span>}
            </div>

            <div className="mt-3">
              {diagnostic ? (
                <ScoreWave score={diagnostic.total} caption={band?.description} />
              ) : (
                <div className="h-[104px] animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800" />
              )}
            </div>

            {diagnostic && (
              <p className="mt-2 text-[11px] text-slate-400 dark:text-slate-500">
                진단 기준일 {diagnostic.date}
              </p>
            )}
          </div>

          {diagnostic?.capped && (
            <div className="flex items-start gap-2 rounded-squircle border border-amber-200 bg-amber-50 px-4 py-3 text-[12px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>
                200일선 아래(장기 하락추세) 종목이라 총점을 최대 49점 (<b>관망</b>)까지만
                반영했습니다. 급락 직후 추격 매수보다 추세 회복을 먼저 확인하세요.
              </span>
            </div>
          )}

          {/* 핵심 지표 */}
          <section>
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-slate-700 dark:text-slate-200">
              20일 평균 거래대금
            </h2>
            <div className="rounded-squircle border border-slate-200/70 bg-white px-4 py-3 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:shadow-none">
              <div className="flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    최근 20거래일 하루 평균
                  </div>
                  <div
                    className={`mt-0.5 text-[20px] font-extrabold leading-none tabular-nums ${
                      lowLiquidity
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {turnover != null ? formatTurnover(turnover, stock.ticker) : "-"}
                  </div>
                </div>
                <span
                  className={`m3e-pill flex-shrink-0 ${
                    turnover == null
                      ? "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/40 dark:bg-slate-500/15 dark:text-slate-300"
                      : lowLiquidity
                      ? "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                      : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                  }`}
                >
                  {turnover == null ? "확인 중" : lowLiquidity ? "저유동성" : "유동성 충분"}
                </span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
                기준: {turnoverThreshold} 미만이면 저유동성 (최근 20거래일 종가 × 거래량 평균).
                점수에는 반영하지 않고 참고용으로만 표시합니다.
              </p>
              {lowLiquidity && (
                <p className="mt-2 flex items-start gap-1.5 rounded-2xl bg-amber-50 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                  <span>
                    호가가 얇아 원하는 수량만큼 바로 사고팔기 어려울 수 있습니다. 시장가 대신
                    분할 지정가 주문을 쓰고, 체결 가격이 현재가에서 크게 벗어나지 않는지
                    확인하세요.
                  </span>
                </p>
              )}
            </div>
          </section>

          {/* 핵심 지표 */}
          <section>
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-slate-700 dark:text-slate-200">
              핵심 지표
            </h2>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              <MetricCard
                label="현재가"
                value={diagnostic ? formatPrice(diagnostic.metrics.price, stock.ticker) : "-"}
              />
              <MetricCard
                label="RSI(14)"
                value={
                  diagnostic?.metrics.rsi != null ? diagnostic.metrics.rsi.toFixed(1) : "-"
                }
                hint={
                  diagnostic?.metrics.rsi != null
                    ? diagnostic.metrics.rsi <= 30
                      ? "과매도"
                      : diagnostic.metrics.rsi >= 70
                      ? "과매수"
                      : "중립"
                    : undefined
                }
              />
              <MetricCard
                label="고점대비 낙폭"
                value={
                  diagnostic?.metrics.mdd != null ? `${diagnostic.metrics.mdd.toFixed(1)}%` : "-"
                }
                tone={
                  diagnostic?.metrics.mdd != null && diagnostic.metrics.mdd < -20
                    ? "warn"
                    : undefined
                }
              />
              <MetricCard
                label="전일 대비"
                value={
                  diagnostic?.metrics.dailyChangePct != null
                    ? `${diagnostic.metrics.dailyChangePct >= 0 ? "+" : ""}${diagnostic.metrics.dailyChangePct.toFixed(2)}%`
                    : "-"
                }
                tone={
                  diagnostic?.metrics.dailyChangePct != null
                    ? diagnostic.metrics.dailyChangePct < 0
                      ? "down"
                      : "up"
                    : undefined
                }
              />
              <MetricCard
                label="VIX"
                value={diagnostic?.metrics.vix != null ? diagnostic.metrics.vix.toFixed(1) : "-"}
                hint={
                  diagnostic?.metrics.vix != null
                    ? diagnostic.metrics.vix >= 25
                      ? "공포 고조"
                      : diagnostic.metrics.vix >= 20
                      ? "불안"
                      : "안정"
                    : undefined
                }
              />
              <MetricCard
                label={
                  stock.is_leverage && stock.base_index
                    ? `200일선 (${stock.base_index})`
                    : "200일선"
                }
                value={
                  diagnostic?.metrics.ma200 != null
                    ? formatPrice(diagnostic.metrics.ma200, ma200Ticker)
                    : "-"
                }
                hint={
                  diagnostic?.metrics.ma200 == null
                    ? undefined
                    : stock.is_leverage && stock.base_index
                    ? "기초지수 기준"
                    : diagnostic.metrics.price > diagnostic.metrics.ma200
                    ? "↑ 위 (상승추세)"
                    : "↓ 아래 (하락추세)"
                }
              />
            </div>
          </section>

          {/* 항목별 점수 */}
          <section>
            <h2 className="mb-2 px-1 text-[13px] font-semibold text-slate-700 dark:text-slate-200">
              항목별 점수 상세
            </h2>
            {diagnostic ? (
              <CategoryCards breakdown={diagnostic.breakdown} />
            ) : (
              <div className="flex items-center justify-center gap-2 rounded-squircle border border-slate-200/80 bg-white p-6 text-[13px] text-slate-400 shadow-card dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                항목별 점수를 불러오는 중입니다…
              </div>
            )}
          </section>

          <PriceChart ticker={stock.ticker} dark={dark} />
          <HistoryChart history={history} dark={dark} ticker={stock.ticker} />
          <HistoryTable history={history} ticker={stock.ticker} />

          <p className="px-1 text-center text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
            진단 점수는 참고용이며, 투자 판단의 최종 책임은 투자자 본인에게 있습니다.
          </p>
        </div>
      </div>
    </div>
  );
}

interface MetricCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: "up" | "down" | "warn";
}

function MetricCard({ label, value, hint, tone }: MetricCardProps) {
  const toneColor =
    tone === "up"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "down"
      ? "text-rose-600 dark:text-rose-400"
      : tone === "warn"
      ? "text-amber-600 dark:text-amber-400"
      : "text-slate-900 dark:text-white";
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
      <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-0.5 text-[16px] font-bold tabular-nums ${toneColor}`}>{value}</div>
      {hint && (
        <div className="mt-0.5 truncate text-[10px] text-slate-400 dark:text-slate-500">{hint}</div>
      )}
    </div>
  );
}
