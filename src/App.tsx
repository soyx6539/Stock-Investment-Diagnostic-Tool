import { useCallback, useEffect, useState } from "react";
import { RefreshCw, Loader2, AlertCircle, TrendingUp, ArrowLeft } from "lucide-react";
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
import { HistoryChart } from "@/components/HistoryChart";
import { HistoryTable } from "@/components/HistoryTable";

type DiagMap = Record<string, DiagnosticResult | "loading" | undefined>;

function App() {
  const [stocks, setStocks] = useState<StockRow[]>([]);
  const [selectedTicker, setSelectedTicker] = useState<string>("");
  const [diagnostics, setDiagnostics] = useState<DiagMap>({});
  const [history, setHistory] = useState<ScoreHistoryRow[]>([]);
  const [refreshingAll, setRefreshingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const refreshAll = useCallback(async () => {
    if (stocks.length === 0) return;
    setRefreshingAll(true);
    setError(null);
    setDiagnostics((prev) => {
      const next: DiagMap = {};
      for (const s of stocks) next[s.ticker] = prev[s.ticker] ?? "loading";
      return next;
    });
    try {
      const results = await Promise.allSettled(
        stocks.map((s) => fetchDiagnostic(s, true))
      );
      const next: DiagMap = {};
      let firstError: string | null = null;
      results.forEach((r, i) => {
        const t = stocks[i].ticker;
        if (r.status === "fulfilled") {
          next[t] = r.value;
        } else {
          next[t] = undefined;
          if (!firstError) {
            firstError =
              r.reason instanceof Error ? r.reason.message : "진단 실패";
          }
        }
      });
      setDiagnostics(next);
      if (firstError) setError(firstError);
      if (selectedTicker) {
        const stockId = stocks.find((s) => s.ticker === selectedTicker)?.id;
        if (stockId) {
          const { data } = await supabase
            .from("score_history")
            .select(
              "id, stock_id, score_date, total_score, rsi, mdd, daily_change_pct, vix, price, category_breakdown, created_at"
            )
            .eq("stock_id", stockId)
            .order("score_date", { ascending: false })
            .limit(120);
          setHistory(data ?? []);
        }
      }
    } finally {
      setRefreshingAll(false);
    }
  }, [stocks, fetchDiagnostic, selectedTicker]);

  // Initial: load stocks, then fetch all diagnostics
  useEffect(() => {
    loadStocks();
  }, [loadStocks]);

  useEffect(() => {
    if (stocks.length > 0) {
      refreshAll();
    }
  }, [stocks.length, refreshAll]);

  // Load history when selecting a stock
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

  const selectedStock = stocks.find((s) => s.ticker === selectedTicker);
  const diagnostic =
    selectedTicker && diagnostics[selectedTicker] !== "loading"
      ? (diagnostics[selectedTicker] as DiagnosticResult | undefined)
      : undefined;

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-slate-800 bg-slate-900/90 backdrop-blur">
        <div className="mx-auto max-w-5xl px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <TrendingUp className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">
                주식 투자 진단기
              </h1>
              <p className="text-xs text-slate-400">
                레버리지 진입 타이밍 &amp; 누적 점수 대시보드
              </p>
            </div>
          </div>
          <button
            onClick={refreshAll}
            disabled={refreshingAll || stocks.length === 0}
            className="flex items-center gap-2 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-4 py-2 text-sm font-medium text-white transition"
          >
            {refreshingAll ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            지금 즉시 진단
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 space-y-5">
        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
            <AlertCircle className="h-5 w-5 flex-shrink-0 mt-0.5" />
            <div>
              <p className="font-medium">일부 종목 진단을 불러오지 못했습니다.</p>
              <p className="mt-1 text-rose-300/80">{error}</p>
              <p className="mt-1 text-xs text-rose-300/60">
                Yahoo Finance API가 일시적으로 차단되었을 수 있습니다. 잠시 후 다시 시도해 보세요.
              </p>
            </div>
          </div>
        )}

        {selectedStock ? (
          <>
            {/* Detail view — list is hidden */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSelectedTicker("")}
                className="flex items-center gap-1 rounded-lg bg-slate-800 hover:bg-slate-700 px-3 py-1.5 text-xs font-medium text-slate-300 transition"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                목록으로
              </button>
              <div className="flex items-center gap-2 text-sm">
                <span className="font-semibold text-white">
                  {selectedStock.ticker}
                </span>
                <span className="text-slate-400">{selectedStock.name}</span>
                {selectedStock.is_leverage && (
                  <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">
                    기초지수: {selectedStock.base_index}
                  </span>
                )}
              </div>
              {diagnostic && (
                <span className="ml-auto text-xs text-slate-500">
                  진단 기준일: {diagnostic.date}
                </span>
              )}
            </div>

            {/* Score gauge + summary */}
            <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-6">
              <div className="flex flex-col lg:flex-row items-center gap-6">
                <div className="flex-shrink-0">
                  {diagnostic ? (
                    <ScoreGauge score={diagnostic.total} />
                  ) : (
                    <div className="flex h-[150px] items-center justify-center">
                      <Loader2 className="h-8 w-8 animate-spin text-sky-500" />
                    </div>
                  )}
                </div>
                <div className="flex-1 w-full grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <MetricCard
                    label="현재가"
                    value={
                      diagnostic
                        ? `$${diagnostic.metrics.price.toFixed(2)}`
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
                    label="200일선"
                    value={
                      diagnostic?.metrics.ma200 != null
                        ? `$${diagnostic.metrics.ma200.toFixed(2)}`
                        : "-"
                    }
                    hint={
                      diagnostic?.metrics.ma200 != null
                        ? diagnostic.metrics.price > diagnostic.metrics.ma200
                          ? "↑ 위 (상승추세)"
                          : "↓ 아래 (하락추세)"
                        : undefined
                    }
                  />
                </div>
              </div>
            </div>

            {/* Category breakdown */}
            {diagnostic && (
              <div>
                <h2 className="text-sm font-semibold text-slate-200 mb-3">
                  항목별 점수 상세
                </h2>
                <CategoryCards breakdown={diagnostic.breakdown} />
              </div>
            )}

            {/* History chart */}
            <HistoryChart history={history} />

            {/* History table */}
            <HistoryTable history={history} />
          </>
        ) : (
          <>
            {/* List view — stock manager with mini gauges */}
            <StockManager
              stocks={stocks}
              selectedTicker={selectedTicker}
              onSelect={setSelectedTicker}
              onChanged={loadStocks}
              diagnostics={diagnostics}
            />
            {stocks.length === 0 && (
              <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-12 text-center">
                <p className="text-slate-400">
                  위에서{" "}
                  <span className="text-sky-400 font-medium">종목 추가</span>{" "}
                  버튼을 눌러 첫 종목을 등록하세요.
                </p>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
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
      ? "text-emerald-400"
      : tone === "down"
      ? "text-rose-400"
      : tone === "warn"
      ? "text-amber-400"
      : "text-white";
  return (
    <div className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-3">
      <div className="text-xs text-slate-400">{label}</div>
      <div className={`mt-1 text-lg font-bold tabular-nums ${toneColor}`}>
        {value}
      </div>
      {hint && <div className="text-[11px] text-slate-500 mt-0.5">{hint}</div>}
    </div>
  );
}

export default App;
