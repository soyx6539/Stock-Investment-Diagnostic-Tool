import type { ScoreHistoryRow } from "@/lib/supabase";
import { getBand } from "@/lib/supabase";

interface Props {
  history: ScoreHistoryRow[];
}

export function HistoryTable({ history }: Props) {
  if (history.length === 0) {
    return (
      <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-4">
        <h2 className="text-sm font-semibold text-slate-200 mb-3">날짜별 기록</h2>
        <p className="text-sm text-slate-500 py-4 text-center">기록이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-4 overflow-x-auto">
      <h2 className="text-sm font-semibold text-slate-200 mb-3">날짜별 기록</h2>
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-slate-400 border-b border-slate-700">
            <th className="py-2 pr-3 font-medium">날짜</th>
            <th className="py-2 pr-3 font-medium text-right">점수</th>
            <th className="py-2 pr-3 font-medium text-right">신호</th>
            <th className="py-2 pr-3 font-medium text-right">종가</th>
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
                className="border-b border-slate-700/50 hover:bg-slate-700/20"
              >
                <td className="py-2 pr-3 text-slate-300 tabular-nums">
                  {h.score_date}
                </td>
                <td className="py-2 pr-3 text-right font-bold text-white tabular-nums">
                  {h.total_score}
                </td>
                <td className="py-2 pr-3 text-right">
                  <span className={`text-xs font-medium ${band.color}`}>
                    {band.label}
                  </span>
                </td>
                <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
                  {h.price != null ? `$${h.price.toFixed(2)}` : "-"}
                </td>
                <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
                  {h.rsi != null ? h.rsi.toFixed(1) : "-"}
                </td>
                <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
                  {h.mdd != null ? `${h.mdd.toFixed(1)}%` : "-"}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">
                  {h.daily_change_pct != null ? (
                    <span
                      className={
                        h.daily_change_pct >= 0
                          ? "text-emerald-400"
                          : "text-rose-400"
                      }
                    >
                      {h.daily_change_pct >= 0 ? "+" : ""}
                      {h.daily_change_pct.toFixed(2)}%
                    </span>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="py-2 pr-3 text-right text-slate-300 tabular-nums">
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
