import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X, Loader2, ChevronDown } from "lucide-react";
import { supabase, type StockRow, type DiagnosticResult } from "@/lib/supabase";
import { KrStockSearch } from "@/components/KrStockSearch";
import { StockCard } from "@/components/StockCard";
import { HeroStockCard } from "@/components/HeroStockCard";
import { krMarketLabel, krSuffix, krTickerOf, type KrStock } from "@/lib/krSearch";
import {
  KOREAN_TICKER_EXAMPLES,
  koreanNameOf,
  marketOf,
  normalizeKoreanTicker,
  type Market,
} from "@/lib/format";

interface Props {
  /** Every managed stock; the component filters by `market`. */
  stocks: StockRow[];
  market: Market;
  selectedTicker: string;
  onSelect: (ticker: string) => void;
  onChanged: () => void;
  diagnostics: Record<string, DiagnosticResult | "loading" | undefined>;
}

export function StockManager({
  stocks,
  market,
  selectedTicker,
  onSelect,
  onChanged,
  diagnostics,
}: Props) {
  const korean = market === "KR";

  const [adding, setAdding] = useState(false);
  const [ticker, setTicker] = useState("");
  const [name, setName] = useState("");
  const [suffix, setSuffix] = useState<".KS" | ".KQ">(".KS");
  /** The candidate picked from the 종목명 list — the form's source of truth in search mode. */
  const [picked, setPicked] = useState<KrStock | null>(null);
  /** Korean form mode: search by name (default) or type the code by hand. */
  const [manual, setManual] = useState(false);
  const [isLeverage, setIsLeverage] = useState(false);
  const [baseIndex, setBaseIndex] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding && (manual || !korean)) tickerRef.current?.focus();
  }, [adding, manual, korean]);

  // Escape closes the add sheet.
  useEffect(() => {
    if (!adding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAdding(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adding]);

  // Switching market closes the add form so its fields never point at the
  // other market's ticker format.
  useEffect(() => {
    setAdding(false);
    setError(null);
    setTicker("");
    setName("");
    setBaseIndex("");
    setIsLeverage(false);
    setPicked(null);
    setManual(false);
  }, [market]);

  const visible = useMemo(
    () => stocks.filter((s) => marketOf(s.ticker) === market),
    [stocks, market]
  );

  const handleAdd = async () => {
    setError(null);
    const raw = ticker.trim().toUpperCase();
    if (!raw) {
      setError(
        korean
          ? "종목명을 검색해 목록에서 고르거나, 코드를 직접 입력하세요."
          : "티커를 입력하세요."
      );
      return;
    }
    const t = korean ? normalizeKoreanTicker(raw, suffix) : raw;
    if (korean && !/^[0-9A-Z]{6}\.(KS|KQ)$/.test(t)) {
      setError("목록에서 종목을 고르거나 6자리 코드(예: 005930)를 입력하세요.");
      return;
    }
    setSaving(true);
    const fallbackName = korean
      ? koreanNameOf(t.replace(/\.(KS|KQ)$/, "")) ?? t
      : t;
    const { error: e } = await supabase.from("stocks").insert({
      ticker: t,
      name: name.trim() || fallbackName,
      is_leverage: isLeverage,
      base_index: isLeverage ? baseIndex.trim().toUpperCase() || null : null,
      sort_order: stocks.length,
    });
    setSaving(false);
    if (e) {
      setError(
        e.message.includes("duplicate") ? "이미 등록된 티커입니다." : e.message
      );
      return;
    }
    setTicker("");
    setName("");
    setIsLeverage(false);
    setBaseIndex("");
    setPicked(null);
    setAdding(false);
    onChanged();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("stocks").delete().eq("id", id);
    onChanged();
  };

  /** Tapping a search result fills code + name in one go. */
  const pickStock = (stock: KrStock) => {
    setPicked(stock);
    setTicker(krTickerOf(stock.code, stock.market));
    setSuffix(krSuffix(stock.market));
    setName(stock.name);
    setError(null);
  };

  const clearPick = () => {
    setPicked(null);
    setTicker("");
    setName("");
    setError(null);
  };

  const fillExample = (code: string, s: ".KS" | ".KQ", exampleName: string) => {
    const exampleMarket = s === ".KQ" ? "KQ" : exampleName.includes("KODEX") ? "ETF" : "KS";
    setManual(false);
    pickStock({ code, name: exampleName, market: exampleMarket });
  };

  const sorted = [...visible].sort((a, b) => {
    const da = diagnostics[a.ticker];
    const db = diagnostics[b.ticker];
    const sa = da && da !== "loading" ? da.total : -1;
    const sb = db && db !== "loading" ? db.total : -1;
    return sb - sa;
  });

  // SOXL is the reason the app exists, so on the US tab it always leads as
  // the full-width hero card instead of taking a slot in the grid.
  const hero = market === "US" ? sorted.find((s) => s.ticker === "SOXL") : undefined;
  const gridStocks = hero ? sorted.filter((s) => s.id !== hero.id) : sorted;

  return (
    <section className="pb-2">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[14px] font-bold text-slate-800 dark:text-slate-100">
            관리 종목
          </h2>
          <span className="text-[11px] text-slate-400 dark:text-slate-500">
            {visible.length}개
            {visible.length !== stocks.length && ` · 전체 ${stocks.length}개`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-brand-700 shadow-sm transition hover:border-brand-200 hover:bg-brand-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand-600/25 dark:border-slate-800 dark:bg-slate-900 dark:text-brand-300 dark:hover:border-brand-500/40 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          추가
        </button>
      </div>

      {hero && (
        <div className="mb-3">
          <HeroStockCard
            stock={hero}
            diagnostic={diagnostics[hero.ticker]}
            onSelect={() => onSelect(hero.ticker)}
          />
        </div>
      )}

      <div className="m3e-stagger grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {gridStocks.map((s) => (
          <StockCard
            key={s.id}
            stock={s}
            diagnostic={diagnostics[s.ticker]}
            selected={selectedTicker === s.ticker}
            onSelect={() => onSelect(s.ticker)}
            onDelete={() => handleDelete(s.id)}
          />
        ))}
      </div>

      {visible.length === 0 && (
        <div className="surface px-4 py-7 text-center">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {korean ? "아직 등록된 한국 종목이 없습니다." : "아직 등록된 미국 종목이 없습니다."}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {korean
              ? "종목명(예: 삼성전자)을 검색해 고르면 코스피·코스닥 코드가 자동으로 들어갑니다."
              : "미국 티커를 그대로 추가하면 됩니다. (예: SOXL, TQQQ)"}
          </p>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="mt-3 inline-flex items-center gap-1 rounded-full bg-brand-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700"
          >
            <Plus className="h-3.5 w-3.5" />
            {korean ? "한국 종목 추가" : "미국 종목 추가"}
          </button>
          {korean && (
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {KOREAN_TICKER_EXAMPLES.map((ex) => (
                <button
                  key={ex.code}
                  type="button"
                  onClick={() => {
                    setAdding(true);
                    fillExample(ex.code, ex.suffix, ex.name);
                  }}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] tabular-nums text-slate-600 transition hover:border-brand-300 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-brand-500/50 dark:hover:text-brand-300"
                >
                  {ex.code}
                  {ex.suffix} <span className="font-medium">{ex.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* M3E FAB — the primary way to add a stock on a phone */}
      <button
        type="button"
        onClick={() => setAdding(true)}
        aria-label="종목 추가"
        className="m3e-fab"
      >
        <Plus className="h-7 w-7" strokeWidth={2.4} />
      </button>

      {adding && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="종목 추가"
        >
          <button
            type="button"
            aria-label="닫기"
            onClick={() => setAdding(false)}
            className="absolute inset-0 cursor-default bg-slate-900/40 backdrop-blur-[2px] animate-fade-in"
          />
          <div className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-squircle-lg bg-white p-4 shadow-sheet animate-sheet-up dark:bg-slate-900 sm:rounded-squircle-lg sm:border sm:border-slate-200/80 dark:sm:border-slate-800">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-bold text-slate-900 dark:text-white">
                {korean ? "한국 종목 추가" : "미국 종목 추가"}
              </h2>
              <button
                type="button"
                onClick={() => setAdding(false)}
                aria-label="닫기"
                className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {korean && !manual ? (
                  <KrStockSearch
                    autoFocus
                    onPick={pickStock}
                    selected={picked}
                    onClear={clearPick}
                    onSubmit={handleAdd}
                  />
                ) : (
                  <div className="flex min-w-0 gap-1.5">
                    <input
                      ref={tickerRef}
                      placeholder={korean ? "종목 코드 (예: 005930)" : "티커 (예: TQQQ)"}
                      inputMode={korean ? "numeric" : "text"}
                      autoCapitalize="characters"
                      value={ticker}
                      onChange={(e) => setTicker(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAdd();
                      }}
                      className="field min-w-0 flex-1"
                    />
                    {korean && (
                      <div className="flex flex-shrink-0 gap-1">
                        {(
                          [
                            { key: ".KS", label: "코스피" },
                            { key: ".KQ", label: "코스닥" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            onClick={() => {
                              setSuffix(opt.key);
                              setTicker((t) => t.replace(/\.(KS|KQ)$/i, "") + opt.key);
                            }}
                            aria-pressed={suffix === opt.key}
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                              suffix === opt.key
                                ? "border-brand-600 bg-brand-50 text-brand-700 dark:border-brand-500 dark:bg-brand-500/15 dark:text-brand-200"
                                : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                <input
                  placeholder={korean ? "표시 이름 (기본: 종목명)" : "표시 이름 (선택)"}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="field"
                />
              </div>

              {korean && (
                <div className="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    {manual
                      ? "코드를 직접 입력합니다. 코스피·코스닥을 골라 주세요."
                      : "이름 1~2자를 치면 후보가 뜨고, 고르면 종목 코드가 자동으로 채워집니다."}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setManual((v) => !v);
                      if (!manual) clearPick();
                      setError(null);
                    }}
                    className="self-start rounded-md font-semibold text-brand-700 underline decoration-dotted underline-offset-2 transition hover:text-brand-600 dark:text-brand-300 dark:hover:text-brand-200"
                  >
                    {manual ? "종목명으로 검색" : "코드로 직접 입력"}
                  </button>
                </div>
              )}

              {korean && picked && (
                <div className="flex items-center gap-1.5 rounded-2xl border border-brand-200 bg-brand-50/70 px-2.5 py-1.5 text-[11px] text-slate-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-slate-200">
                  <span className="font-semibold">{picked.name}</span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {krTickerOf(picked.code, picked.market)}
                  </span>
                  <span className="rounded-full border border-brand-200 bg-white px-1.5 py-px text-[10px] font-semibold text-brand-700 dark:border-brand-500/30 dark:bg-slate-900 dark:text-brand-300">
                    {krMarketLabel(picked.market)}
                  </span>
                  <button
                    type="button"
                    onClick={clearPick}
                    aria-label="선택 해제"
                    className="ml-auto rounded-full p-0.5 text-slate-400 transition hover:bg-white hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              )}

              {!korean && (
                <p className="text-[11px] text-slate-400 dark:text-slate-500">
                  미국 티커는 그대로 입력하세요. (예: SOXL, TQQQ, QQQ)
                </p>
              )}

              <label className="flex items-center gap-2 text-[13px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={isLeverage}
                  onChange={(e) => setIsLeverage(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-600/30 dark:border-slate-600 dark:bg-slate-800"
                />
                레버리지 종목 (기초지수 연동)
              </label>
              {isLeverage && (
                <input
                  placeholder="기초지수 티커 (예: SOXX, QQQ)"
                  value={baseIndex}
                  onChange={(e) => setBaseIndex(e.target.value)}
                  className="field w-full"
                />
              )}
              {error && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>
              )}
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAdd}
                  disabled={saving || !ticker.trim()}
                  className={`flex items-center gap-1 rounded-full bg-brand-600 px-4 py-2 text-[12px] font-semibold text-white shadow-sm transition hover:bg-brand-700 disabled:opacity-50 ${
                    picked ? "ring-4 ring-brand-600/15" : ""
                  }`}
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  저장
                </button>
                <button
                  type="button"
                  onClick={() => setAdding(false)}
                  className="rounded-full border border-slate-200 bg-white px-4 py-2 text-[12px] font-semibold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  취소
                </button>
                <span className="ml-auto flex items-center gap-1 self-center text-[11px] text-slate-400 dark:text-slate-500">
                  <ChevronDown className="h-3 w-3" />
                  {korean ? "코스피·코스닥 자동" : "Supabase에 저장"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
