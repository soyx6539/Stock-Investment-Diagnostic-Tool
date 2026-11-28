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

function smaSeries(values: number[], period: number): (number | null)[] {
  const out: (number | null)[] = [];
  for (let i = 0; i < values.length; i++) {
    if (i < period - 1) {
      out.push(null);
    } else {
      let sum = 0;
      for (let j = i - period + 1; j <= i; j++) sum += values[j];
      out.push(sum / period);
    }
  }
  return out;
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
  };
  date: string;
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

  // 3) Daily drop on the stock itself (15 pts)
  let dailyChangePct: number | null = null;
  if (stockCloses.length >= 2) {
    const prev = stockCloses[stockCloses.length - 2];
    dailyChangePct = ((lastPrice - prev) / prev) * 100;
    if (dailyChangePct <= -10) breakdown.dailyDrop = 15;
    else if (dailyChangePct <= -5) breakdown.dailyDrop = 10;
    else if (dailyChangePct <= -3) breakdown.dailyDrop = 5;
  }

  // 4) MDD (60-day high) + volume (15 pts)
  let mdd: number | null = null;
  const stockLast = stockCandles[stockCandles.length - 1];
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
    const isGreenCandle = stockLast.close > stockLast.open;
    if (mdd <= -30 && volIncrease > 1 && isGreenCandle) breakdown.mddVolume = 15;
    else if (mdd <= -30) breakdown.mddVolume = 10;
    else if (mdd <= -20) breakdown.mddVolume = 8;
    else if (mdd <= -10) breakdown.mddVolume = 3;
  }

  // 5) Bollinger Band (20,2) lower return (10 pts)
  const bb = bollinger(idxCloses, 20, 2);
  const prevIdx = idxCloses[idxCloses.length - 2];
  if (bb.lower != null) {
    if (prevIdx < bb.lower && lastIdxClose >= bb.lower) breakdown.bollinger = 10;
    else if (lastIdxClose <= bb.lower * 1.01) breakdown.bollinger = 6;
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

  const total =
    breakdown.trend +
    breakdown.rsi +
    breakdown.dailyDrop +
    breakdown.mddVolume +
    breakdown.bollinger +
    breakdown.vix;

  return {
    total,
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

    if (req.method === "GET") {
      ticker = url.searchParams.get("ticker");
      baseIndex = url.searchParams.get("base_index");
      isLeverage = url.searchParams.get("is_leverage") === "true";
      persist = url.searchParams.get("persist") === "true";
    } else if (req.method === "POST") {
      const body = await req.json();
      ticker = body.ticker;
      baseIndex = body.base_index ?? null;
      isLeverage = !!body.is_leverage;
      persist = !!body.persist;
    }

    if (!ticker) {
      return new Response(
        JSON.stringify({ error: "ticker is required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const indexTicker = isLeverage && baseIndex ? baseIndex : ticker;
    const [indexCandles, stockCandles, vixCandles] = await Promise.all([
      fetchCandles(indexTicker),
      fetchCandles(ticker),
      fetchCandles("^VIX", "6mo"),
    ]);

    const result = computeScore(indexCandles, stockCandles, vixCandles);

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
