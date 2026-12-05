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
import {
  formatPrice,
  formatPriceAxis,
  isKoreanTicker,
  priceLabel,
} from "@/lib/format";

interface Props {
  history: ScoreHistoryRow[];
  dark: boolean;
  /** Ticker whose prices are charted — decides $ vs 원 formatting. */
  ticker: string;
}

interface ChartDatum {
  date: string;
  score: number;
  price: number | null;
}

export function HistoryChart({ history, dark, ticker }: Props) {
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

  // Recharts takes colors as props (SVG attributes), so the palette is picked
  // here instead of through dark: classes.
  const c = dark
    ? {
        grid: "#1e293b",
        axis: "#94a3b8",
        score: "#60A5FA",
        price: "#fb923c",
        tooltipBg: "#0f172a",
        tooltipBorder: "#334155",
        tooltipLabel: "#e2e8f0",
        tooltipValue: "#e2e8f0",
        legend: "#cbd5e1",
        band75: "#10b981",
        band55: "#f59e0b",
        band35: "#94a3b8",
      }
    : {
        grid: "#e2e8f0",
        axis: "#64748b",
        score: "#2563EB",
        price: "#ea580c",
        tooltipBg: "#ffffff",
        tooltipBorder: "#e2e8f0",
        tooltipLabel: "#0f172a",
        tooltipValue: "#334155",
        legend: "#475569",
        band75: "#059669",
        band55: "#d97706",
        band35: "#94a3b8",
      };

  return (
    <div className="surface p-4">
      <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
        누적 점수 vs 종가 히스토리
      </h2>
      {data.length === 0 ? (
        <p className="py-8 text-center text-sm text-slate-400 dark:text-slate-500">
          아직 누적된 기록이 없습니다. 진단 버튼을 눌러 점수를 저장하세요.
        </p>
      ) : (
        <div style={{ width: "100%", height: 300 }}>
          <ResponsiveContainer>
            <ComposedChart data={data} margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
              <defs>
                <linearGradient id="scoreGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={c.score} stopOpacity={dark ? 0.35 : 0.22} />
                  <stop offset="100%" stopColor={c.score} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={c.grid} />
              <XAxis
                dataKey="date"
                tick={{ fill: c.axis, fontSize: 11 }}
                tickFormatter={(v: string) => v.slice(5)}
                tickLine={false}
              />
              <YAxis
                yAxisId="score"
                domain={[0, 100]}
                tick={{ fill: c.score, fontSize: 11 }}
                tickLine={false}
                width={32}
              />
              <YAxis
                yAxisId="price"
                orientation="right"
                domain={[priceMin - pricePad, priceMax + pricePad]}
                tick={{ fill: c.price, fontSize: 11 }}
                tickFormatter={(v: number) => formatPriceAxis(v, ticker)}
                tickLine={false}
                width={isKoreanTicker(ticker) ? 52 : 40}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: c.tooltipBg,
                  border: `1px solid ${c.tooltipBorder}`,
                  borderRadius: "10px",
                  fontSize: "12px",
                  boxShadow: dark ? "none" : "0 6px 18px rgba(15,23,42,0.08)",
                }}
                labelStyle={{ color: c.tooltipLabel, fontWeight: 600 }}
                itemStyle={{ color: c.tooltipValue }}
                formatter={(value, name) =>
                  name === "price"
                    ? [formatPrice(Number(value), ticker), priceLabel(ticker)]
                    : [`${value}점`, "점수"]
                }
              />
              <Legend
                wrapperStyle={{ fontSize: "12px", color: c.legend }}
                formatter={(v: string) =>
                  v === "score"
                    ? "점수"
                    : v === "price"
                    ? priceLabel(ticker)
                    : v
                }
              />
              <ReferenceLine y={75} yAxisId="score" stroke={c.band75} strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={55} yAxisId="score" stroke={c.band55} strokeDasharray="4 4" strokeOpacity={0.5} />
              <ReferenceLine y={35} yAxisId="score" stroke={c.band35} strokeDasharray="4 4" strokeOpacity={0.5} />
              <Area
                yAxisId="score"
                type="monotone"
                dataKey="score"
                stroke={c.score}
                strokeWidth={2}
                fill="url(#scoreGrad)"
                name="score"
                dot={false}
              />
              <Line
                yAxisId="price"
                type="monotone"
                dataKey="price"
                stroke={c.price}
                strokeWidth={2}
                dot={false}
                name="price"
                connectNulls
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}
