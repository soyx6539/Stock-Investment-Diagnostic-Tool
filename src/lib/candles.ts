// Daily OHLCV candles for one ticker, shared by the price chart and the
// liquidity (20일 평균 거래대금) display.
//
// The Edge Function's `mode=chart` branch returns ~1 year of daily bars for the
// ticker, including volume. Nothing else in the app needs a second source, so
// both the candlestick chart and the liquidity figure read from this one cache
// instead of hitting the function twice for the same stock.
//
// Requests are queued four at a time: a market tab holds ~25 cards, and firing
// every chart request at once would put ~25 Yahoo lookups on the Edge Function
// at the same moment on top of the diagnostics already loading.

import { EDGE_FUNCTION_URL } from "@/lib/supabase";

export interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  /** 0 when the source did not report volume for that day. */
  volume: number;
}

/** One ticker's bars stay warm for this long, so reopening a sheet is instant. */
const CACHE_TTL_MS = 5 * 60 * 1000;
const candleCache = new Map<string, { at: number; candles: Candle[] }>();
const inFlight = new Map<string, Promise<Candle[]>>();

const MAX_CONCURRENT = 4;
let active = 0;
const waiting: (() => void)[] = [];

async function acquireSlot(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active++;
    return;
  }
  await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
}

function releaseSlot(): void {
  active = Math.max(0, active - 1);
  const next = waiting.shift();
  if (next) next();
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/**
 * Accepts the OHLCV payload; if an older Edge Function deployment still answers
 * with closes only, the bar is rebuilt from the previous close so the chart
 * keeps working (and simply looks like the close-based chart until the deploy
 * lands).
 */
function toCandles(raw: unknown): Candle[] {
  if (!Array.isArray(raw)) return [];
  const out: Candle[] = [];
  let last: number | null = null;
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
      volume: num(row.volume) ?? 0,
    });
    last = close;
  }
  return out;
}

async function requestCandles(ticker: string): Promise<Candle[]> {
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
  const candles = toCandles(body?.candles);
  if (candles.length === 0) throw new Error("차트 데이터가 비어 있습니다.");
  candleCache.set(ticker, { at: Date.now(), candles });
  return candles;
}

/** Drop the cached bars for a ticker (used by the chart's retry button). */
export function clearCandles(ticker: string): void {
  candleCache.delete(ticker);
}

/** Cached daily bars for a ticker; concurrent callers share one request. */
export async function loadCandles(ticker: string): Promise<Candle[]> {
  const hit = candleCache.get(ticker);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.candles;

  const running = inFlight.get(ticker);
  if (running) return running;

  const promise = (async () => {
    await acquireSlot();
    try {
      return await requestCandles(ticker);
    } finally {
      releaseSlot();
    }
  })();

  inFlight.set(ticker, promise);
  try {
    return await promise;
  } finally {
    inFlight.delete(ticker);
  }
}

/**
 * 최근 20거래일 평균 일 거래대금 = mean(close × volume).
 * 21개 이상이면 오늘 봉을 뺀 직전 20봉을 쓴다 — Edge Function과 평일 스캔
 * (`run_diagnostic.py`)이 쓰는 것과 같은 기준.
 */
export function avgTurnover20d(candles: Candle[], days = 20): number | null {
  const recent = candles.length >= days + 1 ? candles.slice(-(days + 1), -1) : candles;
  const valid = recent.filter((c) => Number.isFinite(c.close) && Number.isFinite(c.volume));
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, c) => a + c.close * c.volume, 0);
  return sum / valid.length;
}
