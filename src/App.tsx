import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  RefreshCw,
  Loader2,
  AlertCircle,
  TrendingUp,
  Download,
  Activity,
} from "lucide-react";
import {
  supabase,
  EDGE_FUNCTION_URL,
  type StockRow,
  type ScoreHistoryRow,
  type DiagnosticResult,
} from "@/lib/supabase";
import { StockManager } from "@/components/StockManager";
import { StockDetail } from "@/components/StockDetail";
import { MarketSelector } from "@/components/MarketSelector";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useTheme } from "@/lib/theme";
import { useInstallPrompt } from "@/lib/useInstallPrompt";
import { marketOf, type Market } from "@/lib/format";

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

  const collapseDetail = useCallback(() => setSelectedTicker(""), []);

  const handleSelect = useCallback(
    (ticker: string) => {
      if (selectedTicker === ticker) {
        collapseDetail();
        return;
      }
      setHistory([]);
      setSelectedTicker(ticker);
    },
    [selectedTicker, collapseDetail]
  );

  const handleMarketChange = (next: Market) => {
    if (next === market) return;
    setMarket(next);
    setSelectedTicker("");
    setHistory([]);
  };

  // A stock from the other market must never stay open under this tab.
  useEffect(() => {
    if (!selectedTicker) return;
    if (marketOf(selectedTicker) === market) return;
    setSelectedTicker("");
    setHistory([]);
  }, [selectedTicker, market]);

  const selectedStock = stocks.find((s) => s.ticker === selectedTicker);
  const diagnostic =
    selectedTicker && diagnostics[selectedTicker] !== "loading"
      ? (diagnostics[selectedTicker] as DiagnosticResult | undefined)
      : undefined;

  // Header VIX chip: every stock shares the market-wide VIX reading, so the
  // first loaded diagnostic (any market) supplies it. Reading across markets
  // keeps the chip from blanking out while the other tab's stocks load.
  const vix = useMemo(() => {
    for (const s of stocks) {
      const d = diagnostics[s.ticker];
      if (d && d !== "loading" && d.metrics.vix != null) return d.metrics.vix;
    }
    return null;
  }, [stocks, diagnostics]);

  const vixLabel =
    vix == null ? null : vix >= 25 ? "공포 고조" : vix >= 20 ? "불안" : "안정";

  return (
    <div className="min-h-screen bg-canvas text-slate-900 transition-colors duration-200 dark:bg-slate-950 dark:text-slate-100">
      <header className="app-header sticky top-0 z-20 border-b border-slate-200/70 bg-white/85 backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-5xl items-center gap-2.5 px-4 py-2.5">
          <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[0.9rem] bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
            <TrendingUp className="h-5 w-5" strokeWidth={2.4} />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-extrabold leading-tight tracking-tight sm:text-lg">
              나만의 투자 진단기
            </h1>
            <p className="hidden truncate text-[11px] text-slate-500 dark:text-slate-400 sm:block">
              레버리지 진입 타이밍 &amp; 누적 점수 대시보드
            </p>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            {canInstall && (
              <button
                type="button"
                onClick={promptInstall}
                aria-label="홈 화면에 앱 설치"
                className="flex h-9 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-[12px] font-semibold text-slate-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
              className="flex h-9 items-center gap-1.5 rounded-full bg-brand-600 px-2.5 text-[12px] font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50 sm:px-4 sm:text-[13px]"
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

      <main className="mx-auto max-w-5xl space-y-4 px-4 pb-24 pt-4">
        {error && (
          <div className="flex items-start gap-2 rounded-squircle border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-300">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0" />
            <div>
              <p className="font-medium">일부 종목 진단을 불러오지 못했습니다.</p>
              <p className="mt-1 text-rose-600 dark:text-rose-300/80">{error}</p>
              <p className="mt-1 text-xs text-rose-500 dark:text-rose-300/60">
                Yahoo Finance API가 일시적으로 차단되었을 수 있습니다. 잠시 후 다시 시도해
                보세요.
              </p>
            </div>
          </div>
        )}

        {/* VIX chip + market volatility wording, as in the M3E mockup */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-brand-100 bg-brand-50/70 px-3 py-1.5 dark:border-brand-500/25 dark:bg-brand-500/10">
            <Activity className="h-3.5 w-3.5 text-brand-600 dark:text-brand-300" />
            <span className="text-[11px] font-bold tracking-wide text-brand-700 dark:text-brand-200">
              VIX
            </span>
            <span className="text-[13px] font-bold tabular-nums text-brand-800 dark:text-brand-100">
              {vix != null ? vix.toFixed(2) : "—"}
            </span>
          </span>
          <span className="text-[12px] font-medium text-slate-500 dark:text-slate-400">
            {vixLabel ? `시장 변동성 ${vixLabel}` : "시장 변동성 확인 중"}
          </span>
        </div>

        {/* 🇺🇸 미국 / 🇰🇷 한국 market switch — the app opens on 미국 */}
        <MarketSelector market={market} counts={counts} onChange={handleMarketChange} />

        <StockManager
          stocks={stocks}
          market={market}
          selectedTicker={selectedTicker}
          onSelect={handleSelect}
          onChanged={loadStocks}
          diagnostics={diagnostics}
        />

        {!selectedStock && visibleStocks.length > 0 && (
          <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
            종목 카드를 누르면 상세 진단이 열립니다.
          </p>
        )}
      </main>

      <footer className="border-t border-slate-200/70 py-6 text-center text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
        본 대시보드는 투자 참고용이며, 투자 판단의 책임은 본인에게 있습니다.
      </footer>

      {selectedStock && (
        <StockDetail
          stock={selectedStock}
          diagnostic={diagnostic}
          loading={diagnostics[selectedTicker] === "loading"}
          history={history}
          dark={isDark}
          onClose={collapseDetail}
        />
      )}
    </div>
  );
}

export default App;
