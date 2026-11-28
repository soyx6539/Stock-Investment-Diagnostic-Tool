import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
} from "recharts";
import type { ScoreHistoryRow } from "@/lib/supabase";

interface Props {
  history: ScoreHistoryRow[];
}

interface ChartDatum {
  date: string;
  score: number;
  price: number | null;
}

export function HistoryChart({ history }: Props) {
  const data: ChartDatum[] = [...history]
    .reverse()
    .map((h) => ({
      date: h.score_date,
      score: h.total_score,
      price: h.price,
    }));

  const priceValues = data.map((d) => d.price).filter((v): v is number => v != null);
  const priceMin = priceValues.length ? Math.min(...priceValues) : 0;
  const priceMax = priceValues.length ? Math.max(...priceValues) : 100;
  const pricePad = (priceMax - priceMin) * 0.1 || 1;

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/50 p-4">
      <h2 className="text-sm font-semibold text-slate-200 mb-3">
        누적 점수 vs 종가 히스토리
      </h2>
      {data.length === 0 ? (
        <p className="text-sm text-slate-500 py-8 text-center">
          아직 누적된 기록이 없습니다. 진단 버튼을 눌러 점수를 저장하세요.
        </p>
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer>
            <ComposedChart data={data} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
              <defs>
                <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#38bdf8" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis
                dataKey="date"
                tick={{ fill: "#94a3b8", fontSize: 11 }}
                tickFormatter={(v: string) => v.slice(5)}
              />
              <YAxis
                yAxisId="score"
                domain={[0, 100]}
                tick={{ fill: "#38bdf8", fontSize: 11 }}
              />
              <YAxis
                yAxisId="price"
                orientation="right"
                domain={[priceMin - pricePad, priceMax + pricePad]}
                tick={{ fill: "#fb923c", fontSize: 11 }}
                tickFormatter={(v: number) => v.toFixed(0)}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#1e293b",
                  border: "1px solid #334155",
                  borderRadius: "8px",
                  fontSize: "12px",
                }}
                labelStyle={{ color: "#cbd5e1" }}
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", color: "#cbd5e1" }}
                formatter={(v: string) =>
                  v === "score" ? "점수" : v === "price" ? "종가" : v
                }
              />
              <ReferenceLine y={75} yAxisId="score" stroke="#10b981" strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={55} yAxisId="score" stroke="#f59e0b" strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={35} yAxisId="score" stroke="#94a3b8" strokeDasharray="4 4" strokeOpacity={0.5} />
              <Area
                yAxisId="score"
                type="monotone"
                dataKey="score"
                stroke="#38bdf8"
                strokeWidth={2}
                fill="url(#scoreGrad)"
                name="score"
              />
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="price"
                stroke="#fb923c"
                strokeWidth={2}
                dot={false}
                name="price"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
