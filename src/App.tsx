import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  TrendingUp,
  ArrowUp,
  Download,
} from "lucide-react";
import {
  supabase,
  EDGE_FUNCTION_URL,
  type StockRow,
  type ScoreHistoryRow,
  type DiagnosticResult,
} from "@/lib/supabase";
import { ScoreGauge } from "@/components/ScoreGauge";
import { CategoryCards } from "@/components/CategoryCards";
import { StockManager } from "@/components/StockManager";
import { MarketSelector } from "@/components/MarketSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HistoryChart } from "@/components/HistoryChart";
import { HistoryTable } from "@/components/HistoryTable";
import { useTheme } from "@/lib/theme";
import { useInstallPrompt } from "@/lib/useInstallPrompt";
import {
  formatPrice,
  koreanMarketName,
  marketOf,
  type Market,
} from "@/lib/format";

type DiagMap = Record<string, DiagnosticResult | "loading" | undefined>;

function App() {
  const { isDark, toggleTheme } = useTheme();
  const { canInstall, promptInstall } = useInstallPrompt();

  const [stocks, setStocks] = useState<StockRow[]>([]);
  // The app always opens on 🇺🇸 미국 (where SOXL lives); the pick is not
  // remembered across visits.
  const [market, setMarket] = useState<Market>("US");
  const [selectedTicker, setSelectedTicker] = useState<string>("");
  const [diagnostics, setDiagnostics] = useState<DiagMap>({});
  const [history, setHistory] = useState<ScoreHistoryRow[]>([]);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detailRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const pendingScroll = useRef(false);
  const attemptedTickers = useRef<Set<string>>(new Set());

  const loadStocks = useCallback(async () => {
    const { data, error } = await supabase
      .from("stocks")
      .select("*")
      .order("sort_order", { ascending: true });
    if (error) {
      setError(error.message);
      return;
    }
    setStocks(data ?? []);
  }, []);

  const fetchDiagnostic = useCallback(
    async (stock: StockRow, persist: boolean): Promise<DiagnosticResult> => {
      const params = new URLSearchParams({
        ticker: stock.ticker,
        is_leverage: String(stock.is_leverage),
        base_index: stock.base_index ?? "",
        persist: String(persist),
      });
      const res = await fetch(`${EDGE_FUNCTION_URL}?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? `진단 실패 (${res.status})`);
      }
      return (await res.json()) as DiagnosticResult;
    },
    []
  );

  const refreshStocks = useCallback(
    async (targets: StockRow[]) => {
      if (targets.length === 0) return;
      setRefreshingAll(true);
      setError(null);
      for (const s of targets) attemptedTickers.current.add(s.ticker);
      setDiagnostics((prev) => {
        const next: DiagMap = { ...prev };
        for (const s of targets) {
          if (next[s.ticker] == null) next[s.ticker] = "loading";
        }
        return next;
      });
      try {
        const results = await Promise.allSettled(
          targets.map((s) => fetchDiagnostic(s, true))
        );
        const updates: DiagMap = {};
        let firstError: string | null = null;
        results.forEach((r, i) => {
          const t = targets[i].ticker;
          if (r.status === "fulfilled") {
            updates[t] = r.value;
          } else {
            updates[t] = undefined;
            if (!firstError) {
              firstError =
                r.reason instanceof Error ? r.reason.message : "진단 실패";
            }
          }
        });
        setDiagnostics((prev) => ({ ...prev, ...updates }));
        if (firstError) setError(firstError);
      } finally {
        setRefreshingAll(false);
      }
    },
    [fetchDiagnostic]
  );

  // Initial load
  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

  const visibleStocks = useMemo(
    () => stocks.filter((s) => marketOf(s.ticker) === market),
    [stocks, market]
  );

  const counts = useMemo(
    () => ({
      US: stocks.filter((s) => marketOf(s.ticker) === "US").length,
      KR: stocks.filter((s) => marketOf(s.ticker) === "KR").length,
    }),
    [stocks]
  );

  // Diagnose the visible market's stocks once per session — never just because
  // another card was selected, and never twice for a stock already attempted.
  useEffect(() => {
    const pending = visibleStocks.filter(
      (s) => !attemptedTickers.current.has(s.ticker)
    );
    if (pending.length === 0) return;
    refreshStocks(pending);
  }, [visibleStocks, refreshStocks]);

  // Selecting a stock only re-reads saved history.

  useEffect(() => {
    if (!selectedTicker) return;
    const stockId = stocks.find((s) => s.ticker === selectedTicker)?.id;
    if (!stockId) return;
    supabase
      .from("score_history")
      .select(
        "id, stock_id, score_date, total_score, rsi, mdd, daily_change_pct, vix, price, category_breakdown, created_at"
      )
      .eq("stock_id", stockId)
      .order("score_date", { ascending: false })
      .limit(120)
      .then(({ data }) => setHistory(data ?? []));
  }, [selectedTicker, stocks]);

  useEffect(() => {
    if (!selectedTicker || !pendingScroll.current) return;
    pendingScroll.current = false;
    const raf = requestAnimationFrame(() => {
      detailRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [selectedTicker]);

  const collapseDetail = useCallback(() => {
    setSelectedTicker("");
    requestAnimationFrame(() => {
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const handleSelect = useCallback(
    (ticker: string) => {
      if (selectedTicker === ticker) {
        collapseDetail();
        return;
      }
      pendingScroll.current = true;
      setSelectedTicker(ticker);
    },
    [selectedTicker, collapseDetail]
  );

  const handleMarketChange = (next: Market) => {
    if (next === market) return;
    pendingScroll.current = false;
    setMarket(next);
    setSelectedTicker("");
    setHistory([]);
    requestAnimationFrame(() => {
      listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  // A stock from the other market must never stay open under this tab.
  useEffect(() => {
    if (!selectedTicker) return;
    if (marketOf(selectedTicker) === market) return;
    setSelectedTicker("");
    setHistory([]);
  }, [selectedTicker, market]);

  const selectedStock = stocks.find((s) => s.ticker === selectedTicker);
  const ma200Ticker =
    selectedStock?.is_leverage && selectedStock.base_index
      ? selectedStock.base_index
      : selectedTicker;
  const selectedMarketName = koreanMarketName(selectedTicker);
  const diagnostic =
    selectedTicker && diagnostics[selectedTicker] !== "loading"
      ? (diagnostics[selectedTicker] as DiagnosticResult | undefined)
      : undefined;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      <header className="app-header sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight sm:text-lg">
              주식 투자 진단기
            </h1>
            <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
              레버리지 진입 타이밍 &amp; 누적 점수 대시보드
            </p>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                aria-label="홈 화면에 앱 설치"
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">앱 설치</span>
              </button>
            )}

            <ThemeToggle isDark={isDark} onToggle={toggleTheme} />

            <button
              type="button"
              onClick={() => refreshStocks(visibleStocks)}
              disabled={refreshingAll || visibleStocks.length === 0}
              aria-label="지금 즉시 진단"
              className="flex items-center gap-2 rounded-lg bg-sky-600 px-2.5 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-sky-500 disabled:opacity-50 sm:px-4 sm:text-sm"
            >
              {refreshingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">지금 즉시 진단</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
            <div>
              <p className="font-medium">일부 종목 진단을 불러오지 못했습니다.</p>
              <p className="mt-1 text-rose-600 dark:text-rose-300/80">{error}</p>
              <p className="mt-1 text-xs text-rose-500 dark:text-rose-300/60">
                Yahoo Finance API가 일시적으로 차단되었을 수 있습니다. 잠시 후 다시 시도해 보세요.
              </p>
            </div>
          </div>
        )}

        {/* 🇺🇸 미국 / 🇰🇷 한국 market switch — the app opens on 미국 */}
        <MarketSelector
          market={market}
          counts={counts}
          onChange={handleMarketChange}
        />

        {/* Stock grid — always visible, 2 columns on phones / 3 from sm up */}
        <div ref={listRef} className="scroll-mt-20">
          <StockManager
            stocks={stocks}
            market={market}
            selectedTicker={selectedTicker}
            onSelect={handleSelect}
            onChanged={loadStocks}
            diagnostics={diagnostics}
          />
        </div>

        {!selectedStock && visibleStocks.length > 0 && (
          <p className="text-center text-xs text-slate-400 dark:text-slate-500">
            종목 카드를 누르면 아래에 상세 진단이 열립니다.
          </p>
        )}

        {selectedStock && (
          <div
            ref={detailRef}
            className="animate-fade-up scroll-mt-20 space-y-5 border-t border-slate-200 pt-5 dark:border-slate-800"
          >
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button
                type="button"
                onClick={collapseDetail}
                className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                접기
              </button>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {selectedStock.ticker}
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {selectedStock.name}
                </span>
                {selectedMarketName && (
                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    {selectedMarketName}
                  </span>
                )}
                {selectedStock.is_leverage && selectedStock.base_index && (
                  <span className="rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                    기초지수: {selectedStock.base_index}
                  </span>
                )}
              </div>
              {diagnostic && (
                <span className="ml-auto text-xs text-slate-400 dark:text-slate-500">
                  진단 기준일: {diagnostic.date}
                </span>
              )}
            </div>

            <div className="surface p-5 sm:p-6">
              <div className="flex flex-col items-center gap-6 lg:flex-row">
                <div className="flex-shrink-0">
                  {diagnostic ? (
                    <ScoreGauge score={diagnostic.total} />
                  ) : (
                    <div className="flex h-[150px] items-center justify-center">
                      <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
                    </div>
                  )}
                </div>
                <div className="grid w-full flex-1 grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                  <MetricCard
                    label="현재가"
                    value={
                      diagnostic
                        ? formatPrice(
                            diagnostic.metrics.price,
                            selectedStock.ticker
                          )
                        : "-"
                    }
                  />
                  <MetricCard
                    label="RSI(14)"
                    value={
                      diagnostic?.metrics.rsi != null
                        ? diagnostic.metrics.rsi.toFixed(1)
                        : "-"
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
                      diagnostic?.metrics.mdd != null
                        ? `${diagnostic.metrics.mdd.toFixed(1)}%`
                        : "-"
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
                    value={
                      diagnostic?.metrics.vix != null
                        ? diagnostic.metrics.vix.toFixed(1)
                        : "-"
                    }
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
                      selectedStock.is_leverage && selectedStock.base_index
                        ? `200일선 (${selectedStock.base_index})`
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
                        : selectedStock.is_leverage && selectedStock.base_index
                        ? "기초지수 기준"
                        : diagnostic.metrics.price > diagnostic.metrics.ma200
                        ? "↑ 위 (상승추세)"
                        : "↓ 아래 (하락추세)"
                    }
                  />
                </div>
              </div>
            </div>

            {diagnostic?.capped && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
                <AlertCircle className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>
                  200일선 아래(장기 하락추세) 종목이라 총점을 최대 49점
                  (<b>관망</b>)까지만 반영했습니다. 급락 직후 추격 매수보다 추세
                  회복을 먼저 확인하세요.
                </span>
              </div>
            )}

            {diagnostic ? (
              <div>
                <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                  항목별 점수 상세
                </h2>
                <CategoryCards breakdown={diagnostic.breakdown} />
              </div>
            ) : (
              <div className="surface flex items-center justify-center gap-2 p-6 text-sm text-slate-400 dark:text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                항목별 점수를 불러오는 중입니다…
              </div>
            )}

            <HistoryChart
              history={history}
              dark={isDark}
              ticker={selectedStock.ticker}
            />
            <HistoryTable history={history} ticker={selectedStock.ticker} />
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-400 dark:border-slate-800 dark:text-slate-500">
        본 대시보드는 투자 참고용이며, 투자 판단의 책임은 본인에게 있습니다.
      </footer>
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
    <div className="surface-inset p-3">
      <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${toneColor}`}>
        {value}
      </div>
      {hint && (
        <div className="mt-0.5 text-[11px] text-slate-400 dark:text-slate-500">
          {hint}
        </div>
      )}
    </div>
  );
}

export default App;
