import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2, RotateCw } from "lucide-react";
import { EDGE_FUNCTION_URL } from "@/lib/supabase";
import { formatPrice, formatPriceAxis, isKoreanTicker } from "@/lib/format";

/**
 * Toss-style daily candlestick chart (OHLC) with MA5 / MA20 / MA40, over a
 * 30 / 60 / 120 trading-day window.
 *
 * The candles are drawn as plain SVG rather than through Recharts: a candle
 * needs a wick (low→high) and a body (open→close) in the same slot, and the
 * body width has to shrink fluidly as the window grows (30 → 120 bars). Owning
 * the geometry also keeps the crosshair readout pixel-aligned with the candles.
 *
 * The Edge Function returns ~1 year of daily bars (about 250 trading days), so
 * the moving averages are computed over the whole series and only then sliced —
 * the 40-day line is continuous from the very first point of the 120-day window
 * instead of starting a month in.
 */

interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface ChartDatum extends Candle {
  ma5: number | null;
  ma20: number | null;
  ma40: number | null;
}

type Period = 30 | 60 | 120;

const PERIODS: Period[] = [30, 60, 120];
const DEFAULT_PERIOD: Period = 60;

/** Chart box geometry — shared by the SVG plot and the crosshair overlay. */
const CHART_H = 244;
const PAD_TOP = 8;
const X_AXIS_H = 20;
const PLOT_H = CHART_H - PAD_TOP - X_AXIS_H;

/** One ticker's bars stay warm for this long, so reopening a sheet is instant. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const candleCache = new Map<string, { at: number; candles: Candle[] }>();

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Accepts the OHLC payload; if an older Edge Function deployment still answers
 * with closes only, the bar is rebuilt from the previous close so the chart
 * keeps working (and simply looks like the close-based chart until the deploy
 * lands).
 */
function toCandles(raw: unknown, prevClose: number | null): Candle[] {
  if (!Array.isArray(raw)) return [];
  const out: Candle[] = [];
  let last: number | null = prevClose;
  for (const item of raw) {
    const row = item as Record<string, unknown>;
    if (typeof row.date !== "string") continue;
    const close = num(row.close);
    if (close == null) continue;
    const open = num(row.open) ?? last ?? close;
    const high = num(row.high) ?? Math.max(open, close);
    const low = num(row.low) ?? Math.min(open, close);
    out.push({
      date: row.date,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
    });
    last = close;
  }
  return out;
}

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
  const candles = toCandles(body?.candles, null);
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

/** A tick step (1 / 2 / 2.5 / 5 × 10^n) whose label count lands near `target`. */
function niceStep(span: number, target: number): number {
  if (!Number.isFinite(span) || span <= 0) return 1;
  const mag = Math.pow(10, Math.floor(Math.log10(span / target)));
  let best: { step: number; score: number } | null = null;
  for (const m of [1, 2, 2.5, 5, 10]) {
    const step = m * mag;
    const count = span / step;
    if (count < 2) continue;
    // Prefer a label count close to the target, and avoid crowding the axis.
    const score = Math.abs(count - target) + (count < 3 ? 2 : 0);
    if (!best || score < best.score) best = { step, score };
  }
  return best ? best.step : mag;
}

function palette(dark: boolean) {
  return dark
    ? {
        grid: "#1E293B",
        axis: "#64748B",
        up: "#FF5B6A",
        down: "#4A8DFF",
        flat: "#94A3B8",
        ma5: "#FBBF24",
        ma20: "#34D399",
        ma40: "#A78BFA",
        cursor: "#475569",
        pillBg: "#334155",
        pillText: "#F8FAFC",
        tooltipBg: "rgba(15,23,42,0.96)",
        tooltipBorder: "#334155",
        tooltipTitle: "#E2E8F0",
        tooltipMuted: "#94A3B8",
      }
    : {
        grid: "#EEF2F7",
        axis: "#94A3B8",
        up: "#F04452",
        down: "#3182F6",
        flat: "#94A3B8",
        ma5: "#F59E0B",
        ma20: "#10B981",
        ma40: "#8B5CF6",
        cursor: "#CBD5E1",
        pillBg: "#0F172A",
        pillText: "#FFFFFF",
        tooltipBg: "rgba(255,255,255,0.98)",
        tooltipBorder: "#E2E8F0",
        tooltipTitle: "#0F172A",
        tooltipMuted: "#64748B",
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
  // Crosshair readout. Kept in state here (not in the SVG chart) so a finger
  // tap, a drag and a mouse hover all behave the same.
  const [pointer, setPointer] = useState<{ idx: number; x: number } | null>(null);
  const [plotW, setPlotW] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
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
    setPointer(null);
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

  /** Track the plot's pixel width so candle slots can flex with the window. */
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => setPlotW(el.clientWidth);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, error]);

  const retry = useCallback(() => {
    candleCache.delete(ticker);
    setReloadKey((k) => k + 1);
  }, [ticker]);

  const c = palette(dark);
  const kr = isKoreanTicker(ticker);
  const yAxisWidth = kr ? 46 : 38;
  const plotAreaW = Math.max(0, plotW - yAxisWidth);

  const series = useMemo<ChartDatum[]>(() => {
    if (candles.length === 0) return [];
    const closes = candles.map((row) => row.close);
    const ma5 = movingAverage(closes, 5);
    const ma20 = movingAverage(closes, 20);
    const ma40 = movingAverage(closes, 40);
    return candles.map((row, i) => ({
      ...row,
      ma5: ma5[i],
      ma20: ma20[i],
      ma40: ma40[i],
    }));
  }, [candles]);

  const rows = useMemo(
    () => (series.length <= period ? series : series.slice(-period)),
    [series, period]
  );

  const focusedIndex =
    pointer != null && pointer.idx >= 0 && pointer.idx < rows.length
      ? pointer.idx
      : rows.length - 1;
  const focus = rows[focusedIndex] as ChartDatum | undefined;
  const prev = focusedIndex > 0 ? rows[focusedIndex - 1] : undefined;
  const changePct =
    focus && prev && prev.close !== 0
      ? ((focus.close - prev.close) / prev.close) * 100
      : null;
  const hovering = pointer != null && focus != null;

  /** Padded min/max that covers every wick and MA point, with round tick labels. */
  const { dMin, dMax, ticks } = useMemo(() => {
    const values: number[] = [];
    for (const row of rows) {
      values.push(row.low, row.high);
      for (const key of ["ma5", "ma20", "ma40"] as const) {
        const v = row[key];
        if (v != null && Number.isFinite(v)) values.push(v);
      }
    }
    if (values.length === 0) {
      return { dMin: 0, dMax: 100, ticks: [25, 50, 75] };
    }
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const span = hi - lo;
    const pad = span > 0 ? span * 0.07 : Math.abs(hi) * 0.01 || 1;
    const min = lo - pad;
    const max = hi + pad;
    // The axis is padded to the data (not snapped out to round numbers), so the
    // candles use the full height; the labels are round values inside it.
    const step = niceStep(max - min, 5);
    const out: number[] = [];
    for (
      let v = Math.ceil(min / step) * step, guard = 0;
      v <= max + step * 1e-6 && guard < 12;
      v += step, guard++
    ) {
      out.push(Number(v.toFixed(6)));
    }
    return { dMin: min, dMax: max, ticks: out };
  }, [rows]);

  const step = rows.length > 0 ? plotAreaW / rows.length : 0;
  const centerX = useCallback((i: number) => (i + 0.5) * step, [step]);
  const yOf = useCallback(
    (value: number) => {
      const span = dMax - dMin || 1;
      return PAD_TOP + (1 - (value - dMin) / span) * PLOT_H;
    },
    [dMin, dMax]
  );

  /** Body width follows the slot: fat at 30 bars, still visible at 120. */
  const bodyW = Math.max(1.5, Math.min(step * 0.66, 15));
  const wickW = Math.max(1, Math.min(1.4, step * 0.18));

  /** Maps a pointer x onto the nearest trading day inside the plot area. */
  const trackPointer = useCallback(
    (clientX: number) => {
      const el = wrapRef.current;
      if (!el || rows.length === 0 || plotAreaW <= 0) return;
      const rect = el.getBoundingClientRect();
      const left = rect.left;
      const right = rect.left + plotAreaW;
      if (clientX < left - 12 || clientX > right + 12) return;
      const x = Math.min(Math.max(clientX, left), right);
      const ratio = (x - left) / plotAreaW;
      const idx = Math.floor(ratio * rows.length);
      setPointer({
        idx: Math.min(Math.max(idx, 0), rows.length - 1),
        x: x - rect.left,
      });
    },
    [rows.length, plotAreaW]
  );

  const maPath = useCallback(
    (key: "ma5" | "ma20" | "ma40") => {
      let d = "";
      let started = false;
      rows.forEach((row, i) => {
        const v = row[key];
        if (v == null || !Number.isFinite(v)) {
          started = false;
          return;
        }
        d += `${started ? "L" : "M"}${centerX(i).toFixed(2)} ${yOf(v).toFixed(2)}`;
        started = true;
      });
      return d;
    },
    [rows, centerX, yOf]
  );

  /** 4 evenly spread date labels (first / last pinned to the plot edges). */
  const xLabels = useMemo(() => {
    if (rows.length === 0 || plotAreaW <= 0) return [];
    const count = Math.min(4, rows.length);
    const idxs = Array.from({ length: count }, (_, k) =>
      Math.round((k * (rows.length - 1)) / Math.max(1, count - 1))
    );
    return idxs.map((i, k) => ({
      idx: i,
      text: dateLabel(rows[i].date),
      anchor: k === 0 ? "start" : k === count - 1 ? "end" : "middle",
      x: k === 0 ? 0 : k === count - 1 ? plotAreaW : centerX(i),
    }));
  }, [rows, plotAreaW, centerX]);

  const focusColor =
    focus == null
      ? c.flat
      : focus.close > focus.open
        ? c.up
        : focus.close < focus.open
          ? c.down
          : c.flat;

  const maLegend = [
    { key: "ma5" as const, label: "5일", color: c.ma5 },
    { key: "ma20" as const, label: "20일", color: c.ma20 },
    { key: "ma40" as const, label: "40일", color: c.ma40 },
  ];

  return (
    <section className="surface p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">
            일봉 · 이동평균선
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
                        ? "text-rose-600 dark:text-rose-400"
                        : "text-blue-600 dark:text-blue-400"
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
                  setPointer(null);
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

      {/* 선택한 날의 시·고·저·종 + 이동평균 범례 */}
      <div className="mt-3 space-y-1.5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] tabular-nums">
          {(
            [
              ["시가", focus?.open, "text-slate-500 dark:text-slate-400"],
              ["고가", focus?.high, "text-slate-500 dark:text-slate-400"],
              ["저가", focus?.low, "text-slate-500 dark:text-slate-400"],
            ] as const
          ).map(([label, value, cls]) => (
            <span key={label} className="inline-flex items-baseline gap-1">
              <span className="font-medium text-slate-400 dark:text-slate-500">{label}</span>
              <span className={`font-bold ${cls}`}>
                {value != null ? formatPrice(value, ticker) : "—"}
              </span>
            </span>
          ))}
          <span className="inline-flex items-baseline gap-1">
            <span className="font-medium text-slate-400 dark:text-slate-500">종가</span>
            <span
              className="font-bold"
              style={{
                color:
                  focus == null
                    ? undefined
                    : focus.close > focus.open
                      ? c.up
                      : focus.close < focus.open
                        ? c.down
                        : undefined,
              }}
            >
              {focus ? formatPrice(focus.close, ticker) : "—"}
            </span>
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {maLegend.map((m) => {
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
                  {m.label}선
                </span>
                <span className="font-bold text-slate-800 dark:text-slate-100">
                  {value != null ? formatPrice(value, ticker) : "—"}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div className="relative mt-2.5">
        {loading && (
          <div className="flex h-[244px] flex-col items-center justify-center gap-2 rounded-2xl bg-slate-50/70 dark:bg-slate-950/30">
            <Loader2 className="h-4 w-4 animate-spin text-brand-500" />
            <span className="text-[11px] text-slate-400 dark:text-slate-500">
              일봉 차트를 불러오는 중…
            </span>
          </div>
        )}

        {!loading && error && (
          <div className="flex h-[244px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-200 px-4 text-center dark:border-slate-700">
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
          <div
            ref={wrapRef}
            style={{ width: "100%", height: CHART_H }}
            className="relative touch-pan-y select-none"
            onPointerMove={(e) => trackPointer(e.clientX)}
            onPointerDown={(e) => trackPointer(e.clientX)}
            onPointerLeave={(e) => {
              // A finger lifting off must keep the readout; a mouse leaving clears it.
              if (e.pointerType !== "touch") setPointer(null);
            }}
            onPointerCancel={() => setPointer(null)}
          >
            <svg
              width="100%"
              height={CHART_H}
              role="img"
              aria-label={`${ticker} 일봉 차트`}
            >
              {/* 가로 보조선 + 우측 가격축 (세로 격자 없음) */}
              {ticks.map((t) => {
                const y = yOf(t);
                if (y < PAD_TOP - 0.5 || y > PAD_TOP + PLOT_H + 0.5) return null;
                return (
                  <g key={t}>
                    <line
                      x1={0}
                      x2={plotAreaW}
                      y1={y}
                      y2={y}
                      stroke={c.grid}
                      strokeWidth={1}
                    />
                    <text
                      x={plotAreaW + 5}
                      y={y}
                      dy="0.32em"
                      fill={c.axis}
                      fontSize={10}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatPriceAxis(t, ticker)}
                    </text>
                  </g>
                );
              })}

              {/* 캔들 — 양봉 빨강 / 음봉 파랑, 도지도 1.2px 선으로 남긴다 */}
              {rows.map((row, i) => {
                const up = row.close > row.open;
                const down = row.close < row.open;
                const color = up ? c.up : down ? c.down : c.flat;
                const x = centerX(i);
                const yHigh = yOf(row.high);
                const yLow = yOf(row.low);
                const bodyTop = yOf(Math.max(row.open, row.close));
                const bodyBottom = yOf(Math.min(row.open, row.close));
                const bodyH = Math.max(1.2, bodyBottom - bodyTop);
                return (
                  <g key={row.date}>
                    <line
                      x1={x}
                      x2={x}
                      y1={yHigh}
                      y2={yLow}
                      stroke={color}
                      strokeWidth={wickW}
                      shapeRendering="crispEdges"
                    />
                    <rect
                      x={x - bodyW / 2}
                      y={bodyTop}
                      width={bodyW}
                      height={bodyH}
                      fill={color}
                      shapeRendering="crispEdges"
                    />
                  </g>
                );
              })}

              {/* 이동평균선 — 캔들 위에 얇게 */}
              {maLegend.map((m) => {
                const d = maPath(m.key);
                if (!d) return null;
                return (
                  <path
                    key={m.key}
                    d={d}
                    fill="none"
                    stroke={m.color}
                    strokeWidth={1.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    opacity={0.95}
                  />
                );
              })}

              {/* 날짜축 */}
              {xLabels.map((l) => (
                <text
                  key={`${l.idx}-${l.text}`}
                  x={l.x}
                  y={CHART_H - 5}
                  textAnchor={l.anchor}
                  fill={c.axis}
                  fontSize={10}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {l.text}
                </text>
              ))}

              {/* 크로스헤어: 세로선 + 그날 종가 가로선 + 우측 가격 표시 */}
              {pointer && focus && plotAreaW > 0 && (() => {
                const x = centerX(focusedIndex);
                const y = yOf(focus.close);
                return (
                  <g pointerEvents="none">
                    <line
                      x1={x}
                      x2={x}
                      y1={PAD_TOP}
                      y2={PAD_TOP + PLOT_H}
                      stroke={c.cursor}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <line
                      x1={0}
                      x2={plotAreaW}
                      y1={y}
                      y2={y}
                      stroke={c.cursor}
                      strokeWidth={1}
                      strokeDasharray="3 3"
                    />
                    <g>
                      <rect
                        x={plotAreaW + 1}
                        y={y - 8}
                        width={yAxisWidth - 2}
                        height={16}
                        rx={3}
                        fill={c.pillBg}
                      />
                      <text
                        x={plotAreaW + 1 + (yAxisWidth - 2) / 2}
                        y={y}
                        dy="0.32em"
                        textAnchor="middle"
                        fill={c.pillText}
                        fontSize={9.5}
                        fontWeight={700}
                        style={{ fontVariantNumeric: "tabular-nums" }}
                      >
                        {formatPriceAxis(focus.close, ticker)}
                      </text>
                    </g>
                  </g>
                );
              })()}
            </svg>

            {/* Crosshair readout card, drawn in HTML so it can flip near the edge */}
            {pointer && focus && (() => {
              const x = centerX(focusedIndex);
              const flip = x > plotAreaW - 130;
              return (
                <div
                  className="pointer-events-none absolute z-[3]"
                  style={{
                    left: x,
                    top: 2,
                    transform: flip
                      ? "translateX(calc(-100% - 10px))"
                      : "translateX(10px)",
                  }}
                >
                  <Readout
                    datum={focus}
                    ticker={ticker}
                    colors={c}
                    directionColor={focusColor}
                  />
                </div>
              );
            })()}
          </div>
        )}
      </div>

      <p className="mt-1.5 break-keep text-[10.5px] leading-relaxed text-slate-400 dark:text-slate-500">
        최근 {Math.min(period, rows.length) || period}거래일 일봉 · 양봉 빨강 / 음봉
        파랑 · 이동평균은 종가 기준(5·20·40일) · 차트를 터치하거나 마우스를 올리면
        그날의 시가·고가·저가·종가가 보입니다.
      </p>
    </section>
  );
}

interface ReadoutProps {
  datum: ChartDatum;
  ticker: string;
  colors: ReturnType<typeof palette>;
  directionColor: string;
}

/** Floating card listing the hovered day's OHLC and each moving average. */
function Readout({ datum, ticker, colors, directionColor }: ReadoutProps) {
  const priceRows = [
    { label: "시가", value: datum.open },
    { label: "고가", value: datum.high },
    { label: "저가", value: datum.low },
    { label: "종가", value: datum.close },
  ];
  const maRows: { key: "ma5" | "ma20" | "ma40"; label: string; color: string }[] = [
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
        {priceRows.map((r) => (
          <div key={r.label} className="flex items-center gap-1.5 whitespace-nowrap">
            <span style={{ color: colors.tooltipMuted }}>{r.label}</span>
            <span
              className="ml-auto pl-2 font-bold tabular-nums"
              style={{
                color: r.label === "종가" ? directionColor : colors.tooltipTitle,
              }}
            >
              {formatPrice(r.value, ticker)}
            </span>
          </div>
        ))}
        <div style={{ borderTop: `1px solid ${colors.tooltipBorder}` }} className="!mt-1.5 pt-1" />
        {maRows.map((r) => (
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
