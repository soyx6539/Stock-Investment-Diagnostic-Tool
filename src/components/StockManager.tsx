import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  X,
  Loader2,
  ChevronDown,
  ArrowUpRight,
  Sparkles,
} from "lucide-react";
import {
  supabase,
  getBand,
  type StockRow,
  type DiagnosticResult,
} from "@/lib/supabase";
import { MiniGauge } from "@/components/MiniGauge";
import {
  KOREAN_TICKER_EXAMPLES,
  formatPrice,
  koreanMarketName,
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
  const [isLeverage, setIsLeverage] = useState(false);
  const [baseIndex, setBaseIndex] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) tickerRef.current?.focus();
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
  }, [market]);

  const visible = useMemo(
    () => stocks.filter((s) => marketOf(s.ticker) === market),
    [stocks, market]
  );

  const handleAdd = async () => {
    setError(null);
    const raw = ticker.trim().toUpperCase();
    if (!raw) {
      setError(korean ? "종목 코드를 입력하세요." : "티커를 입력하세요.");
      return;
    }
    const t = korean ? normalizeKoreanTicker(raw, suffix) : raw;
    if (korean && !/^\d{6}\.(KS|KQ)$/.test(t)) {
      setError("6자리 코드(예: 005930) 또는 005930.KS 형식으로 입력하세요.");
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
    setAdding(false);
    onChanged();
  };

  const handleDelete = async (id: string) => {
    await supabase.from("stocks").delete().eq("id", id);
    onChanged();
  };

  const fillExample = (code: string, s: ".KS" | ".KQ", exampleName: string) => {
    setAdding(true);
    setTicker(code);
    setName(exampleName);
    setSuffix(s);
    setError(null);
    requestAnimationFrame(() => tickerRef.current?.focus());
  };

  const sorted = [...visible].sort((a, b) => {
    const da = diagnostics[a.ticker];
    const db = diagnostics[b.ticker];
    const sa = da && da !== "loading" ? da.total : -1;
    const sb = db && db !== "loading" ? db.total : -1;
    return sb - sa;
  });

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            관리 종목
          </h2>
          <span className="text-xs text-slate-400 dark:text-slate-500">
            {visible.length}개
            {visible.length !== stocks.length && ` · 전체 ${stocks.length}개`}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          {adding ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <Plus className="h-3.5 w-3.5" />
          )}
          종목 추가
        </button>
      </div>

      {adding && (
        <div className="surface mb-3 space-y-2 p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="flex gap-1.5">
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
                      onClick={() => setSuffix(opt.key)}
                      aria-pressed={suffix === opt.key}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                        suffix === opt.key
                          ? "border-sky-500 bg-sky-50 text-sky-700 dark:border-sky-500 dark:bg-sky-500/15 dark:text-sky-300"
                          : "border-slate-300 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <input
              placeholder={
                korean ? "표시 이름 (예: 삼성전자 · 선택)" : "표시 이름 (선택)"
              }
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>

          {korean ? (
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1 font-medium">
                <Sparkles className="h-3 w-3 text-sky-500" />
                예시
              </span>
              {KOREAN_TICKER_EXAMPLES.map((ex) => (
                <button
                  key={ex.code}
                  type="button"
                  onClick={() => fillExample(ex.code, ex.suffix, ex.name)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 tabular-nums text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:text-sky-300"
                >
                  {ex.code}{ex.suffix} {ex.name}
                </button>
              ))}
            </div>
          ) : (
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              미국 티커는 그대로 입력하세요. (예: SOXL, TQQQ, QQQ)
            </p>
          )}

          <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
            <input
              type="checkbox"
              checked={isLeverage}
              onChange={(e) => setIsLeverage(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500 dark:border-slate-600 dark:bg-slate-800"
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
          <div className="flex gap-2 pt-0.5">
            <button
              type="button"
              onClick={handleAdd}
              disabled={saving}
              className="flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              저장
            </button>
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              취소
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {sorted.map((s) => {
          const d = diagnostics[s.ticker];
          const isSelected = selectedTicker === s.ticker;
          const score = d && d !== "loading" ? d.total : null;
          const band = score != null ? getBand(score) : null;
          const change = d && d !== "loading" ? d.metrics.dailyChangePct : null;
          const price = d && d !== "loading" ? d.metrics.price : null;
          const krMarket = koreanMarketName(s.ticker);

          return (
            <div
              key={s.id}
              role="button"
              tabIndex={0}
              aria-pressed={isSelected}
              onClick={() => onSelect(s.ticker)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(s.ticker);
                }
              }}
              className={`group relative cursor-pointer rounded-xl border p-3 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${
                isSelected
                  ? "border-sky-500 bg-sky-50 shadow-sm ring-1 ring-sky-500/30 dark:border-sky-500 dark:bg-sky-500/10 dark:shadow-none"
                  : "border-slate-200 bg-white shadow-sm hover:border-slate-300 hover:shadow dark:border-slate-800 dark:bg-slate-900 dark:shadow-none dark:hover:border-slate-700"
              }`}
            >
              <div className="flex items-start justify-between gap-1">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span className="text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">
                      {s.ticker}
                    </span>
                    {krMarket && (
                      <span className="rounded border border-slate-200 bg-slate-100 px-1 py-px text-[10px] font-medium leading-tight text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        {krMarket}
                      </span>
                    )}
                    {s.is_leverage && s.base_index && (
                      <span className="rounded border border-slate-200 bg-slate-100 px-1 py-px text-[10px] font-medium leading-tight text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
                        기초 {s.base_index}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {s.name}
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {isSelected && (
                    <ArrowUpRight className="h-3.5 w-3.5 text-sky-500" />
                  )}
                  {s.ticker !== "SOXL" && (
                    <button
                      type="button"
                      aria-label={`${s.ticker} 삭제`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(s.id);
                      }}
                      className="rounded p-0.5 text-slate-300 opacity-70 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100 dark:text-slate-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="mt-2.5 flex items-end justify-between gap-1">
                {d === "loading" ? (
                  <div className="flex items-center gap-1.5 pb-1 text-[11px] text-slate-400 dark:text-slate-500">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    진단 중
                  </div>
                ) : score != null ? (
                  <MiniGauge score={score} size={48} />
                ) : (
                  <span className="pb-1 text-[11px] text-slate-400 dark:text-slate-500">
                    점수 대기
                  </span>
                )}

                <div className="text-right">
                  <div className="text-[13px] font-semibold tabular-nums text-slate-900 dark:text-white">
                    {price != null ? formatPrice(price, s.ticker) : "-"}
                  </div>
                  <div
                    className={`text-[11px] font-medium tabular-nums ${
                      change == null
                        ? "text-slate-400 dark:text-slate-500"
                        : change >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {change != null
                      ? `${change >= 0 ? "+" : ""}${change.toFixed(2)}%`
                      : "—"}
                  </div>
                </div>
              </div>

              {band && (
                <div
                  className={`mt-2 truncate rounded-full border px-2 py-0.5 text-center text-[10px] font-semibold ${band.badge}`}
                >
                  {band.label}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {visible.length === 0 && (
        <div className="surface px-4 py-7 text-center">
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {korean
              ? "아직 등록된 한국 종목이 없습니다."
              : "아직 등록된 미국 종목이 없습니다."}
          </p>
          <p className="mt-1 text-xs text-slate-400 dark:text-slate-500">
            {korean
              ? "6자리 코드만 입력하면 코스피(.KS)·코스닥(.KQ)을 자동으로 붙여 드립니다."
              : "미국 티커를 그대로 추가하면 됩니다. (예: SOXL, TQQQ)"}
          </p>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="mt-3 inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500"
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
                  onClick={() => fillExample(ex.code, ex.suffix, ex.name)}
                  className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] tabular-nums text-slate-600 transition hover:border-sky-300 hover:text-sky-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300 dark:hover:border-sky-500/50 dark:hover:text-sky-300"
                >
                  {ex.code}
                  {ex.suffix} <span className="font-medium">{ex.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
