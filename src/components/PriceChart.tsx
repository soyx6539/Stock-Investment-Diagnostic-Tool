import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertCircle, Loader2, RotateCw } from "lucide-react";
import { EDGE_FUNCTION_URL } from "@/lib/supabase";
import {
  formatPrice,
  formatPriceAxis,
  isKoreanTicker,
} from "@/lib/format";

/**
 * Toss-style price chart: close price plus MA5 / MA20 / MA40, with 30 / 60 /
 * 120 trading-day windows.
 *
 * The Edge Function returns ~1 year of daily closes (about 250 trading days),
 * so the moving averages are computed over that whole series and only then
 * sliced — the 40-day line is continuous from the very first point of the
 * 120-day window instead of starting a month in.
 */

interface Candle {
  date: string;
  close: number;
}

interface ChartDatum {
  date: string;
  close: number;
  ma5: number | null;
  ma20: number | null;
  ma40: number | null;
}

type Period = 30 | 60 | 120;

const PERIODS: Period[] = [30, 60, 120];
const DEFAULT_PERIOD: Period = 60;

/** One ticker's candles stay warm for this long, so reopening a sheet is instant. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const candleCache = new Map<string, { at: number; candles: Candle[] }>();

async function loadCandles(ticker: string): Promise<Candle[]> {
  const hit = candleCache.get(ticker);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.candles;

  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  const params = new URLSearchParams({ ticker, mode: "chart" });
  const res = await fetch(`${EDGE_FUNCTION_URL}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${anonKey}`,
      apikey: anonKey,
      "Content-Type": "application/json",
    },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ?? `차트 조회 실패 (${res.status})`);
  }
  const body = await res.json();
  const raw: unknown = body?.candles;
  const candles: Candle[] = Array.isArray(raw)
    ? raw
        .map((c) => c as { date?: unknown; close?: unknown })
        .filter(
          (c) => typeof c.date === "string" && typeof c.close === "number"
        )
        .map((c) => ({ date: c.date as string, close: c.close as number }))
    : [];
  if (candles.length === 0) throw new Error("차트 데이터가 비어 있습니다.");
  candleCache.set(ticker, { at: Date.now(), candles });
  return candles;
}

/** Simple moving average over the full series; `null` until enough closes exist. */
function movingAverage(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) sum -= values[i - period];
    out.push(i >= period - 1 ? sum / period : null);
  }
  return out;
}

function dateLabel(iso: string): string {
  // 2026-12-04 → 12.04
  return iso.length >= 10 ? `${iso.slice(5, 7)}.${iso.slice(8, 10)}` : iso;
}

interface SeriesMeta {
  key: "close" | "ma5" | "ma20" | "ma40";
  label: string;
  color: string;
}

function palette(dark: boolean) {
  return dark
    ? {
        grid: "#1E293B",
        axis: "#64748B",
        close: "#60A5FA",
        closeFillTop: "rgba(96,165,250,0.22)",
        closeFillBottom: "rgba(96,165,250,0)",
        ma5: "#FBBF24",
        ma20: "#34D399",
        ma40: "#A78BFA",
        cursor: "#475569",
        tooltipBg: "rgba(15,23,42,0.96)",
        tooltipBorder: "#334155",
        tooltipTitle: "#E2E8F0",
        tooltipMuted: "#94A3B8",
        dotRing: "#0F172A",
      }
    : {
        grid: "#EEF2F7",
        axis: "#94A3B8",
        close: "#2563EB",
        closeFillTop: "rgba(37,99,235,0.16)",
        closeFillBottom: "rgba(37,99,235,0)",
        ma5: "#F59E0B",
        ma20: "#10B981",
        ma40: "#8B5CF6",
        cursor: "#CBD5E1",
        tooltipBg: "rgba(255,255,255,0.98)",
        tooltipBorder: "#E2E8F0",
        tooltipTitle: "#0F172A",
        tooltipMuted: "#64748B",
        dotRing: "#FFFFFF",
      };
}

interface Props {
  ticker: string;
  dark: boolean;
}

export function PriceChart({ ticker, dark }: Props) {
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>(DEFAULT_PERIOD);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setActiveIndex(null);
    loadCandles(ticker)
      .then((rows) => {
        if (cancelled || !alive.current) return;
        setCandles(rows);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled || !alive.current) return;
        setCandles([]);
        setError(err instanceof Error ? err.message : "차트를 불러오지 못했습니다.");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ticker, reloadKey]);

  const retry = useCallback(() => {
    candleCache.delete(ticker);
    setReloadKey((k) => k + 1);
  }, [ticker]);

  const c = palette(dark);
  const kr = isKoreanTicker(ticker);

  const series = useMemo<ChartDatum[]>(() => {
    if (candles.length === 0) return [];
    const closes = candles.map((row) => row.close);
    const ma5 = movingAverage(closes, 5);
    const ma20 = movingAverage(closes, 20);
    const ma40 = movingAverage(closes, 40);
    return candles.map((row, i) => ({
      date: row.date,
      close: row.close,
      ma5: ma5[i],
      ma20: ma20[i],
      ma40: ma40[i],
    }));
  }, [candles]);

  const rows = useMemo(
    () => (series.length <= period ? series : series.slice(-period)),
    [series, period]
  );

  const meta: SeriesMeta[] = [
    { key: "close", label: kr ? "종가" : "주가", color: c.close },
    { key: "ma5", label: "5일", color: c.ma5 },
    { key: "ma20", label: "20일", color: c.ma20 },
    { key: "ma40", label: "40일", color: c.ma40 },
  ];

  const focusedIndex =
    activeIndex != null && activeIndex >= 0 && activeIndex < rows.length
      ? activeIndex
      : rows.length - 1;
  const focus = rows[focusedIndex] as ChartDatum | undefined;
  const prev = focusedIndex > 0 ? rows[focusedIndex - 1] : undefined;
  const changePct =
    focus && prev && prev.close !== 0
      ? ((focus.close - prev.close) / prev.close) * 100
      : null;
  const hovering = activeIndex != null && focus != null;

  const domain = useMemo<[number, number]>(() => {
    const values: number[] = [];
    for (const row of rows) {
      for (const key of ["close", "ma5", "ma20", "ma40"] as const) {
        const v = row[key];
        if (v != null && Number.isFinite(v)) values.push(v);
      }
    }
    if (values.length === 0) return [0, 100];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const pad = (max - min) * 0.08 || Math.abs(max) * 0.02 || 1;
    return [min - pad, max + pad];
  }, [rows]);

  const handleMove = useCallback(
    (state: { activeTooltipIndex?: unknown }) => {
      setActiveIndex(toIndex(state));
    },
    []
  );

  return (
    <section className="surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            주가 · 이동평균선
          </h2>
          {focus ? (
            <>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className="text-[22px] font-extrabold leading-none tabular-nums tracking-tight text-slate-900 dark:text-white">
                  {formatPrice(focus.close, ticker)}
                </span>
                {changePct != null && (
                  <span
                    className={`text-[12px] font-bold tabular-nums ${
                      changePct >= 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-rose-600 dark:text-rose-400"
                    }`}
                  >
                    {changePct >= 0 ? "▲" : "▼"} {Math.abs(changePct).toFixed(2)}%
                  </span>
                )}
              </div>
              <div className="mt-1 text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                {focus.date.replace(/-/g, ".")}
                {hovering ? " · 선택한 날짜" : " 종가"}
              </div>
            </>
          ) : (
            <div className="mt-2 h-[30px] w-28 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          )}
        </div>

        <div
          role="tablist"
          aria-label="차트 기간"
          className="flex flex-shrink-0 rounded-full border border-slate-200/80 bg-slate-100/80 p-0.5 dark:border-slate-700/60 dark:bg-slate-800/70"
        >
          {PERIODS.map((p) => {
            const on = p === period;
            return (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setPeriod(p);
                  setActiveIndex(null);
                }}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition ${
                  on
                    ? "bg-white text-brand-700 shadow-sm dark:bg-slate-950 dark:text-brand-300"
                    : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {p}일
              </button>
            );
          })}
        </div>
      </div>

      {/* 범례 + 현재값 (호버 중에는 그 날짜의 값) */}
      <div className="mt-3 flex flex-wrap gap-1.5">
        {meta.map((m) => {
          const value = focus ? focus[m.key] : null;
          return (
            <span
              key={m.key}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white px-2 py-[3px] text-[11px] tabular-nums dark:border-slate-700/70 dark:bg-slate-900"
            >
              <span
                className="h-1.5 w-1.5 flex-shrink-0 rounded-full"
                style={{ backgroundColor: m.color }}
              />
              <span className="font-medium text-slate-500 dark:text-slate-400">
                {m.label}
              </span>
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {value != null ? formatPrice(value, ticker) : "—"}
              </span>
            </span>
          );
        })}
      </div>

      <div className="relative mt-2.5">
        {loading && (
          <div className="flex h-[228px] flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50/70 dark:bg-slate-950/30">
            <Loader2 className="h-4 w-4 animate-spin text-brand-500" />
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              주가 차트를 불러오는 중…
            </span>
          </div>
        )}

        {!loading && error && (
          <div className="flex h-[228px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 px-4 text-center dark:border-slate-700">
            <AlertCircle className="h-5 w-5 text-slate-300 dark:text-slate-600" />
            <p className="text-[11.5px] leading-relaxed text-slate-400 dark:text-slate-500">
              {error}
            </p>
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition hover:border-brand-200 hover:text-brand-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            >
              <RotateCw className="h-3 w-3" /> 다시 시도
            </button>
          </div>
        )}

        {!loading && !error && rows.length > 0 && (
          <div style={{ width: "100%", height: 228 }}>
            <ResponsiveContainer>
              <ComposedChart
                data={rows}
                margin={{ top: 6, right: 0, left: 0, bottom: 0 }}
                onMouseMove={handleMove}
                onMouseLeave={() => setActiveIndex(null)}
              >
                <defs>
                  <linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={c.closeFillTop} />
                    <stop offset="100%" stopColor={c.closeFillBottom} />
                  </linearGradient>
                </defs>

                {/* 세로 격자 없이 아주 연한 가로선만 */}
                <CartesianGrid
                  vertical={false}
                  stroke={c.grid}
                  strokeDasharray="0"
                />

                <XAxis
                  dataKey="date"
                  tickFormatter={dateLabel}
                  tick={{ fill: c.axis, fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={34}
                  tickMargin={6}
                  interval="preserveStartEnd"
                  height={18}
                />
                <YAxis
                  orientation="right"
                  domain={domain}
                  tick={{ fill: c.axis, fontSize: 10 }}
                  tickFormatter={(v: number) => formatPriceAxis(v, ticker)}
                  tickLine={false}
                  axisLine={false}
                  width={kr ? 48 : 38}
                  tickCount={4}
                />

                <Tooltip
                  cursor={{ stroke: c.cursor, strokeWidth: 1, strokeDasharray: "3 3" }}
                  content={<PriceTooltip ticker={ticker} colors={c} />}
                  wrapperStyle={{ outline: "none", zIndex: 5 }}
                  isAnimationActive={false}
                />

                <Area
                  type="monotone"
                  dataKey="close"
                  stroke={c.close}
                  strokeWidth={2.2}
                  fill="url(#priceFill)"
                  dot={false}
                  activeDot={{
                    r: 3.5,
                    fill: c.close,
                    stroke: c.dotRing,
                    strokeWidth: 2,
                  }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="ma5"
                  stroke={c.ma5}
                  strokeWidth={1.3}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="ma20"
                  stroke={c.ma20}
                  strokeWidth={1.3}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="ma40"
                  stroke={c.ma40}
                  strokeWidth={1.3}
                  dot={false}
                  activeDot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <p className="mt-1.5 break-keep text-[10.5px] leading-relaxed text-slate-400 dark:text-slate-500">
        최근 {Math.min(period, rows.length) || period}거래일 기준 · 이동평균은 종가
        기준(5·20·40일) · 차트를 터치하거나 마우스를 올리면 그날의 값이 보입니다.
      </p>
    </section>
  );
}

/** Recharts hands back `activeTooltipIndex` as number | string | undefined. */
function toIndex(state: { activeTooltipIndex?: unknown } | null | undefined): number | null {
  const raw = state?.activeTooltipIndex;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw === "string") {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

interface TooltipRow {
  key: "close" | "ma5" | "ma20" | "ma40";
  label: string;
  color: string;
}

interface PriceTooltipProps {
  active?: boolean;
  payload?: { payload?: ChartDatum }[];
  ticker: string;
  colors: ReturnType<typeof palette>;
}

function PriceTooltip({ active, payload, ticker, colors }: PriceTooltipProps) {
  const datum = payload?.[0]?.payload;
  if (!active || !datum) return null;
  const rows: TooltipRow[] = [
    { key: "close", label: isKoreanTicker(ticker) ? "종가" : "주가", color: colors.close },
    { key: "ma5", label: "5일선", color: colors.ma5 },
    { key: "ma20", label: "20일선", color: colors.ma20 },
    { key: "ma40", label: "40일선", color: colors.ma40 },
  ];
  return (
    <div
      className="rounded-xl border px-2.5 py-2 text-[11px] shadow-lg"
      style={{
        backgroundColor: colors.tooltipBg,
        borderColor: colors.tooltipBorder,
        backdropFilter: "blur(6px)",
      }}
    >
      <div
        className="mb-1 text-[10.5px] font-semibold tabular-nums"
        style={{ color: colors.tooltipTitle }}
      >
        {datum.date.replace(/-/g, ".")}
      </div>
      <div className="space-y-0.5">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: r.color }}
            />
            <span style={{ color: colors.tooltipMuted }}>{r.label}</span>
            <span
              className="ml-auto pl-2 font-bold tabular-nums"
              style={{ color: colors.tooltipTitle }}
            >
              {datum[r.key] != null ? formatPrice(datum[r.key], ticker) : "—"}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
