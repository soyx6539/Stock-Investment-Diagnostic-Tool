// Stock Timing Diagnostic Edge Function
// Fetches Yahoo Finance OHLCV + VIX and computes a 100-point entry-timing score.
import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface Candle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface YahooChartResp {
  chart?: {
    result?: Array<{
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: number[];
          high?: number[];
          low?: number[];
          close?: number[];
          volume?: number[];
        }>;
      };
      meta?: { regularMarketPrice?: number };
    }>;
    error?: { code?: string; description?: string };
  };
}

async function fetchCandles(ticker: string, range = "2y"): Promise<Candle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    ticker
  )}?range=${range}&interval=1d`;
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
    },
  });
  if (!res.ok) throw new Error(`Yahoo Finance fetch failed for ${ticker}: ${res.status}`);
  const data: YahooChartResp = await res.json();
  if (data.chart?.error) throw new Error(`Yahoo error: ${data.chart.error.description}`);
  const result = data.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    throw new Error(`No chart data for ${ticker}`);
  }
  const ts = result.timestamp;
  const q = result.indicators.quote[0];
  const candles: Candle[] = [];
  for (let i = 0; i < ts.length; i++) {
    const close = q.close?.[i];
    const open = q.open?.[i];
    const high = q.high?.[i];
    const low = q.low?.[i];
    const volume = q.volume?.[i];
    if (close == null || open == null || high == null || low == null) continue;
    candles.push({
      date: new Date(ts[i] * 1000).toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume: volume ?? 0,
    });
  }
  return candles;
}

function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) sum += values[i];
  return sum / period;
}

function rsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

function bollinger(closes: number[], period = 20, mult = 2) {
  if (closes.length < period) return { upper: null, middle: null, lower: null };
  const slice = closes.slice(closes.length - period);
  const mid = slice.reduce((a, b) => a + b, 0) / period;
  const variance = slice.reduce((a, b) => a + (b - mid) ** 2, 0) / period;
  const sd = Math.sqrt(variance);
  return { upper: mid + mult * sd, middle: mid, lower: mid - mult * sd };
}

interface ScoreResult {
  total: number;
  /** True when the 200-day MA cap lowered the raw point sum. */
  capped: boolean;
  breakdown: {
    trend: number;
    rsi: number;
    dailyDrop: number;
    mddVolume: number;
    bollinger: number;
    vix: number;
  };
  metrics: {
    price: number;
    rsi: number | null;
    mdd: number | null;
    dailyChangePct: number | null;
    vix: number | null;
    ma5: number | null;
    ma20: number | null;
    ma60: number | null;
    ma200: number | null;
    bbLower: number | null;
    bbUpper: number | null;
    /** 최근 20거래일 평균 일 거래대금 (종가 x 거래량). KR: 원, US: 달러. */
    avgTurnover20d: number | null;
    /** true when the 20-day average turnover is under the market's floor. */
    lowLiquidity: boolean | null;
  };
  date: string;
}

// 유동성 하한 — 최근 20거래일 평균 일 거래대금.
// 한국(.KS/.KQ) 5억 원, 미국 $5M 미만이면 저유동성으로 본다.
const MIN_KR_AVG_TURNOVER_20D = 500_000_000;
const MIN_US_AVG_TURNOVER_20D = 5_000_000;

function isKoreanTicker(ticker: string): boolean {
  const t = ticker.trim().toUpperCase();
  return t.endsWith(".KS") || t.endsWith(".KQ");
}

/**
 * 최근 20거래일 평균 일 거래대금 = mean(close * volume).
 * 21개 이상이면 오늘 봉을 뺀 직전 20봉(slice(-21, -1))을 쓴다 — 평일 스캔
 * (`run_diagnostic.py`의 avg_turnover_20d)과 같은 기준.
 */
function avgTurnover20d(candles: Candle[], days = 20): number | null {
  const recent = candles.length >= days + 1 ? candles.slice(-(days + 1), -1) : candles;
  const valid = recent.filter((c) => Number.isFinite(c.close) && Number.isFinite(c.volume));
  if (valid.length === 0) return null;
  const sum = valid.reduce((a, c) => a + c.close * c.volume, 0);
  return sum / valid.length;
}

function computeScore(
  indexCandles: Candle[],
  stockCandles: Candle[],
  vixCandles: Candle[]
): ScoreResult {
  const idxCloses = indexCandles.map((c) => c.close);
  const stockCloses = stockCandles.map((c) => c.close);
  const lastPrice = stockCloses[stockCloses.length - 1];
  const today = stockCandles[stockCandles.length - 1].date;

  const ma5 = sma(idxCloses, 5);
  const ma20 = sma(idxCloses, 20);
  const ma60 = sma(idxCloses, 60);
  const ma200 = sma(idxCloses, 200);
  const lastIdxClose = idxCloses[idxCloses.length - 1];

  const breakdown = {
    trend: 0,
    rsi: 0,
    dailyDrop: 0,
    mddVolume: 0,
    bollinger: 0,
    vix: 0,
  };

  // 1) Trend / MA (25 pts)
  if (ma200 != null && lastIdxClose > ma200) breakdown.trend += 15;
  if (ma5 != null && ma20 != null && ma60 != null) {
    // pullback: price near MA20/MA60 after being above (5d>20d golden cross)
    if (ma5 > ma20) breakdown.trend += 10;
    else if (lastIdxClose > ma60 && Math.abs(lastIdxClose - ma20) / ma20 < 0.03) {
      breakdown.trend += 5; // near 20-line pullback
    }
  }

  // 2) RSI(14) on index (25 pts)
  const rsiVal = rsi(idxCloses, 14);
  const prevRsi = (() => {
    if (idxCloses.length < 16) return null;
    const g = idxCloses.slice(0, -1);
    return rsi(g, 14);
  })();
  if (rsiVal != null) {
    if (rsiVal <= 30) breakdown.rsi = 25;
    else if (rsiVal <= 40) breakdown.rsi = 15;
    else if (rsiVal < 70) breakdown.rsi = 5;
    // breakout from oversold: prev <=30 and now >30
    if (prevRsi != null && prevRsi <= 30 && rsiVal > 30) breakdown.rsi = 25;
  }

  // 3) Daily drop — only after the fall has stopped (15 pts)
  // A crash day is never an entry (falling knife). Points are paid for the day
  // *after* a -3% or worse drop, and only when that day stops falling
  // (a green candle, or a close at/above the previous close).
  let dailyChangePct: number | null = null;
  let prevDailyChangePct: number | null = null;
  const stockLast = stockCandles[stockCandles.length - 1];
  const isGreenCandle = stockLast.close > stockLast.open;
  if (stockCloses.length >= 2) {
    const prev = stockCloses[stockCloses.length - 2];
    dailyChangePct = ((lastPrice - prev) / prev) * 100;
    if (stockCloses.length >= 3) {
      const prevPrev = stockCloses[stockCloses.length - 3];
      prevDailyChangePct = ((prev - prevPrev) / prevPrev) * 100;
    }
  }
  if (dailyChangePct != null && dailyChangePct > -3) {
    const stabilized = isGreenCandle || dailyChangePct >= 0;
    if (prevDailyChangePct != null && prevDailyChangePct <= -3 && stabilized) {
      if (prevDailyChangePct <= -10) breakdown.dailyDrop = 15;
      else if (prevDailyChangePct <= -5) breakdown.dailyDrop = 10;
      else breakdown.dailyDrop = 5;
    }
  }

  // 4) MDD (60-day high) + volume (15 pts) — green candle only
  let mdd: number | null = null;
  const recent60 = stockCandles.slice(-61);
  if (recent60.length > 1) {
    const high60 = Math.max(...recent60.slice(0, -1).map((c) => c.high));
    mdd = ((lastPrice - high60) / high60) * 100;
    const volToday = stockLast.volume;
    const vol20 = sma(
      stockCandles.slice(-21, -1).map((c) => c.volume),
      20
    );
    const volIncrease = vol20 != null && vol20 > 0 ? volToday / vol20 : 1;
    if (isGreenCandle) {
      if (mdd <= -30 && volIncrease > 1) breakdown.mddVolume = 15;
      else if (mdd <= -30) breakdown.mddVolume = 10;
      else if (mdd <= -20) breakdown.mddVolume = 8;
      else if (mdd <= -10) breakdown.mddVolume = 3;
    } else if (mdd <= -20) {
      // Still falling: a red candle earns at most 3 points here.
      breakdown.mddVolume = 3;
    }
  }

  // 5) Bollinger Band (20,2) lower return (10 pts) — a return above the lower
  // band is required; merely sitting below it is a breakdown, not a signal.
  const bb = bollinger(idxCloses, 20, 2);
  const prevIdx = idxCloses.length >= 2 ? idxCloses[idxCloses.length - 2] : null;
  if (bb.lower != null && prevIdx != null) {
    if (prevIdx < bb.lower && lastIdxClose >= bb.lower) breakdown.bollinger = 10;
  }

  // 6) VIX peak out (10 pts)
  let vixVal: number | null = null;
  if (vixCandles.length > 0) {
    vixVal = vixCandles[vixCandles.length - 1].close;
    const prevVix = vixCandles[vixCandles.length - 2]?.close ?? null;
    const recentHigh = Math.max(...vixCandles.slice(-10).map((c) => c.close));
    if (vixVal >= 25 && prevVix != null && vixVal < prevVix) breakdown.vix = 10;
    else if (vixVal >= 25) breakdown.vix = 7;
    else if (vixVal >= 20) breakdown.vix = 5;
    else if (recentHigh >= 25 && vixVal < recentHigh) breakdown.vix = 8;
  }

  const rawTotal =
    breakdown.trend +
    breakdown.rsi +
    breakdown.dailyDrop +
    breakdown.mddVolume +
    breakdown.bollinger +
    breakdown.vix;

  // Long-term downtrend (below the 200-day MA): never more than 49 (관망).
  const belowMa200 = ma200 != null && lastIdxClose <= ma200;
  const total = belowMa200 ? Math.min(rawTotal, 49) : rawTotal;

  // Liquidity (not scored — displayed only): 20-day average daily turnover.
  const avgTurnover = avgTurnover20d(stockCandles, 20);

  return {
    total,
    capped: total < rawTotal,
    breakdown,
    metrics: {
      price: lastPrice,
      rsi: rsiVal,
      mdd,
      dailyChangePct,
      vix: vixVal,
      ma5,
      ma20,
      ma60,
      ma200,
      bbLower: bb.lower,
      bbUpper: bb.upper,
      avgTurnover20d: avgTurnover,
      // Filled in by the handler, which knows the ticker (market) being scored.
      lowLiquidity: null,
    },
    date: today,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    let ticker: string | null = null;
    let baseIndex: string | null = null;
    let isLeverage = false;
    let persist = false;
    let mode: string | null = null;

    if (req.method === "GET") {
      ticker = url.searchParams.get("ticker");
      baseIndex = url.searchParams.get("base_index");
      isLeverage = url.searchParams.get("is_leverage") === "true";
      persist = url.searchParams.get("persist") === "true";
      mode = url.searchParams.get("mode") ?? url.searchParams.get("action");
    } else if (req.method === "POST") {
      const body = await req.json();
      ticker = body.ticker;
      baseIndex = body.base_index ?? null;
      isLeverage = !!body.is_leverage;
      persist = !!body.persist;
      mode = body.mode ?? body.action ?? null;
    }

    if (!ticker) {
      return new Response(
        JSON.stringify({ error: "ticker is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Chart mode — daily OHLC history for the candlestick chart in the detail
    // sheet. Scoring is untouched: this branch returns before computeScore and
    // never writes to the database. ~1 year of daily bars is enough for the
    // frontend to draw MA5/MA20/MA40 continuously even at the start of a
    // 120-trading-day window (120 + 39 lookback days).
    if (mode === "chart" || mode === "candles") {
      const candles = await fetchCandles(ticker, "1y");
      const bars = candles.map((c) => ({
        date: c.date,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      }));
      return new Response(
        JSON.stringify({
          ticker,
          range: "1y",
          interval: "1d",
          count: bars.length,
          asOf: bars.length ? bars[bars.length - 1].date : null,
          candles: bars,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const indexTicker = isLeverage && baseIndex ? baseIndex : ticker;
    const [indexCandles, stockCandles, vixCandles] = await Promise.all([
      fetchCandles(indexTicker),
      fetchCandles(ticker),
      fetchCandles("^VIX", "6mo"),
    ]);

    const result = computeScore(indexCandles, stockCandles, vixCandles);

    // 유동성 판정 — 시장(한국/미국)마다 하한이 다르다.
    const minTurnover = isKoreanTicker(ticker)
      ? MIN_KR_AVG_TURNOVER_20D
      : MIN_US_AVG_TURNOVER_20D;
    result.metrics.lowLiquidity =
      result.metrics.avgTurnover20d != null
        ? result.metrics.avgTurnover20d < minTurnover
        : null;

    // Optionally persist to score_history + ensure stock row exists
    if (persist) {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (supabaseUrl && serviceKey) {
        const supabase = createClient(supabaseUrl, serviceKey);
        const { data: stockRow } = await supabase
          .from("stocks")
          .select("id")
          .eq("ticker", ticker)
          .maybeSingle();
        if (stockRow) {
          await supabase.from("score_history").upsert(
            {
              stock_id: stockRow.id,
              score_date: result.date,
              total_score: result.total,
              rsi: result.metrics.rsi,
              mdd: result.metrics.mdd,
              daily_change_pct: result.metrics.dailyChangePct,
              vix: result.metrics.vix,
              price: result.metrics.price,
              category_breakdown: result.breakdown,
            },
            { onConflict: "stock_id,score_date" }
          );
        }
      }
    }

    return new Response(JSON.stringify({ ticker, ...result }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
