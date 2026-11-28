import type { ScoreHistoryRow } from "@/lib/supabase";
import { getBand } from "@/lib/supabase";
import { formatPrice, priceLabel } from "@/lib/format";

interface Props {
  history: ScoreHistoryRow[];
  /** Ticker whose prices are listed — decides $ vs 원 formatting. */
  ticker: string;
}

export function HistoryTable({ history, ticker }: Props) {
  if (history.length === 0) {
    return (
      <div className="surface p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
          날짜별 기록
        </h2>
        <p className="py-4 text-center text-sm text-slate-400 dark:text-slate-500">
          기록이 없습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="surface overflow-x-auto p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
        날짜별 기록
      </h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <th className="py-2 pr-3 font-medium">날짜</th>
            <th className="py-2 pr-3 font-medium text-right">점수</th>
            <th className="py-2 pr-3 font-medium text-right">신호</th>
            <th className="py-2 pr-3 font-medium text-right">
              {priceLabel(ticker)}
            </th>
            <th className="py-2 pr-3 font-medium text-right">RSI</th>
            <th className="py-2 pr-3 font-medium text-right">MDD</th>
            <th className="py-2 pr-3 font-medium text-right">전일대비</th>
            <th className="py-2 pr-3 font-medium text-right">VIX</th>
          </tr>
        </thead>
        <tbody>
          {history.map((h) => {
            const band = getBand(h.total_score);
            return (
              <tr
                key={h.id}
                className="border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50 dark:border-slate-800/60 dark:hover:bg-slate-800/40"
              >
                <td className="py-2 pr-3 tabular-nums text-slate-600 dark:text-slate-300">
                  {h.score_date}
                </td>
                <td className="py-2 pr-3 text-right font-bold tabular-nums text-slate-900 dark:text-white">
                  {h.total_score}
                </td>
                <td className={`py-2 pr-3 text-right text-xs font-semibold ${band.color}`}>
                  {band.label}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                  {h.price != null ? formatPrice(h.price, ticker) : "-"}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                  {h.rsi != null ? h.rsi.toFixed(1) : "-"}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                  {h.mdd != null ? `${h.mdd.toFixed(1)}%` : "-"}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {h.daily_change_pct != null ? (
                    <span
                      className={
                        h.daily_change_pct >= 0
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-rose-600 dark:text-rose-400"
                      }
                    >
                      {h.daily_change_pct >= 0 ? "+" : ""}
                      {h.daily_change_pct.toFixed(2)}%
                    </span>
                  ) : (
                    <span className="text-slate-400 dark:text-slate-500">-</span>
                  )}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                  {h.vix != null ? h.vix.toFixed(1) : "-"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
