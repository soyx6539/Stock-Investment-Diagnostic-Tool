import { useEffect, useRef, useState } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import { supabase, type StockRow } from "@/lib/supabase";

interface Props {
  stocks: StockRow[];
  selectedTicker: string;
  onSelect: (ticker: string) => void;
  onChanged: () => void;
}

export function StockManager({
  stocks,
  selectedTicker,
  onSelect,
  onChanged,
}: Props) {
  const [adding, setAdding] = useState(false);
  const [ticker, setTicker] = useState("");
  const [name, setName] = useState("");
  const [isLeverage, setIsLeverage] = useState(false);
  const [baseIndex, setBaseIndex] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const tickerRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (adding) tickerRef.current?.focus();
  }, [adding]);

  const handleAdd = async () => {
    setError(null);
    const t = ticker.trim().toUpperCase();
    if (!t) {
      setError("티커를 입력하세요.");
      return;
    }
    setSaving(true);
    const { error: e } = await supabase.from("stocks").insert({
      ticker: t,
      name: name.trim() || t,
      is_leverage: isLeverage,
      base_index: isLeverage ? baseIndex.trim().toUpperCase() || null : null,
      sort_order: stocks.length,
    });
    setSaving(false);
    if (e) {
      setError(e.message.includes("duplicate") ? "이미 등록된 티커입니다." : e.message);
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

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-semibold text-slate-200">관리 종목</h2>
        <button
          onClick={() => setAdding((v) => !v)}
          className="flex items-center gap-1 rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
        >
          <Plus className="h-3.5 w-3.5" />
          종목 추가
        </button>
      </div>

      {adding && (
        <div className="mb-3 rounded-lg border border-slate-700 bg-slate-900/60 p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <input
              ref={tickerRef}
              placeholder="티커 (예: TQQQ)"
              value={ticker}
              onChange={(e) => setTicker(e.target.value)}
              className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
            <input
              placeholder="표시 이름 (선택)"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={isLeverage}
              onChange={(e) => setIsLeverage(e.target.checked)}
              className="rounded border-slate-600 bg-slate-800 text-sky-500 focus:ring-sky-500"
            />
            레버리지 종목 (기초지수 연동)
          </label>
          {isLeverage && (
            <input
              placeholder="기초지수 티커 (예: SOXX, QQQ)"
              value={baseIndex}
              onChange={(e) => setBaseIndex(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          )}
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              disabled={saving}
              className="flex items-center gap-1 rounded-lg bg-sky-600 hover:bg-sky-500 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              저장
            </button>
            <button
              onClick={() => setAdding(false)}
              className="rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
            >
              취소
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {stocks.map((s) => (
          <div
            key={s.id}
            className={`group flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm transition cursor-pointer ${
              selectedTicker === s.ticker
                ? "border-sky-500 bg-sky-500/15 text-sky-300"
                : "border-slate-700 bg-slate-800 text-slate-300 hover:border-slate-600"
            }`}
            onClick={() => onSelect(s.ticker)}
          >
            <span className="font-medium">{s.ticker}</span>
            {s.is_leverage && (
              <span className="rounded bg-slate-700 px-1.5 py-0.5 text-[10px] text-slate-400">
                {s.base_index}
              </span>
            )}
            {s.ticker !== "SOXL" && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(s.id);
                }}
                className="opacity-0 group-hover:opacity-100 transition text-slate-500 hover:text-rose-400"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ))}
        {stocks.length === 0 && (
          <p className="text-sm text-slate-500">등록된 종목이 없습니다.</p>
        )}
      </div>
    </div>
  );
}
