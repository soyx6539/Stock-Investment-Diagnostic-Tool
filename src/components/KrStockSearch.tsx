import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Loader2, Search } from "lucide-react";
import {
  countKrMatches,
  krMarketLabel,
  krTickerOf,
  loadKrStocks,
  searchKrStocks,
  type KrStock,
} from "@/lib/krSearch";

interface Props {
  /** Called when a candidate is tapped or picked with Enter. */
  onPick: (stock: KrStock) => void;
  /** The candidate currently filled into the form, if any. */
  selected: KrStock | null;
  /** The user typed something different, so the form's pick is no longer valid. */
  onClear: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
  /** Enter with the list closed and a pick made — saves the form. */
  onSubmit?: () => void;
}

const BADGE: Record<string, string> = {
  KS: "border-brand-200 bg-brand-50 text-brand-700 dark:border-brand-500/30 dark:bg-brand-500/10 dark:text-brand-300",
  KQ: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/30 dark:bg-violet-500/10 dark:text-violet-300",
  ETF: "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300",
};

/**
 * 종목명 검색 + 자동완성 드롭다운.
 *
 * The Korean add form asks for a name, not a code: typing `삼성` lists
 * 삼성전자 / 삼성SDI … with code and market, and tapping one fills the form.
 * A 6자리 코드 (`005930`) still works — the code search runs on the same list.
 */
export function KrStockSearch({
  onPick,
  selected,
  onClear,
  disabled,
  autoFocus,
  onSubmit,
}: Props) {
  const [all, setAll] = useState<KrStock[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState(selected?.name ?? "");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  useEffect(() => {
    let alive = true;
    loadKrStocks()
      .then((list) => alive && setAll(list))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // Keep the field in step when the form clears or fills from elsewhere.
  useEffect(() => {
    setQuery(selected?.name ?? "");
  }, [selected]);

  const results = useMemo(
    () => (all ? searchKrStocks(query, all, 10) : []),
    [all, query]
  );
  const total = useMemo(
    () => (all ? countKrMatches(query, all) : 0),
    [all, query]
  );

  useEffect(() => setActive(0), [query]);

  // Tapping anywhere else closes the list without changing the pick.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
    };
  }, [open]);

  const showList = open && query.trim().length > 0 && !failed;

  const pick = (stock: KrStock) => {
    onPick(stock);
    setQuery(stock.name);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      if (showList && results[active]) {
        e.preventDefault();
        pick(results[active]);
      } else if (selected && onSubmit) {
        e.preventDefault();
        onSubmit();
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={
          showList && results[active] ? `${listId}-${results[active].code}` : undefined
        }
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        disabled={disabled}
        placeholder="종목명 검색 (예: 삼성전자, SK하이닉스, KODEX)"
        value={query}
        onChange={(e) => {
          const v = e.target.value;
          setQuery(v);
          setOpen(true);
          if (selected && v.trim() !== selected.name) onClear();
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="field w-full pl-8"
      />

      {selected && (
        <div className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2">
          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
            선택됨
          </span>
        </div>
      )}

      {showList && (
        <div
          id={listId}
          role="listbox"
          aria-label="종목 후보"
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white py-1 shadow-lg dark:border-slate-700 dark:bg-slate-900"
        >
          {!all && !failed && (
            <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              종목 목록을 불러오는 중…
            </div>
          )}
          {failed && (
            <div className="px-3 py-3 text-xs text-rose-600 dark:text-rose-400">
              종목 목록을 불러오지 못했습니다. 6자리 코드로 직접 입력해 주세요.
            </div>
          )}
          {all && results.length === 0 && (
            <div className="px-3 py-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-600 dark:text-slate-300">
                ‘{query.trim()}’
              </span>
              과 일치하는 종목이 없습니다. 코드로 직접 입력해 보세요.
            </div>
          )}
          {results.map((s, i) => (
            <button
              key={s.code}
              id={`${listId}-${s.code}`}
              type="button"
              role="option"
              aria-selected={i === active}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(s)}
              className={`flex w-full items-center gap-2 px-3 py-2.5 text-left transition ${
                i === active
                  ? "bg-brand-50 dark:bg-brand-500/10"
                  : "bg-transparent hover:bg-slate-50 dark:hover:bg-slate-800/60"
              }`}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold text-slate-900 dark:text-white">
                  {s.name}
                </span>
                <span className="block tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {krTickerOf(s.code, s.market)}
                </span>
              </span>
              <span
                className={`flex-shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium leading-tight ${
                  BADGE[s.market] ?? BADGE.KS
                }`}
              >
                {krMarketLabel(s.market)}
              </span>
            </button>
          ))}
          {results.length > 0 && total > results.length && (
            <div className="px-3 py-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              상위 {results.length}개 · 전체 {total}개 일치
            </div>
          )}
        </div>
      )}
    </div>
  );
}
