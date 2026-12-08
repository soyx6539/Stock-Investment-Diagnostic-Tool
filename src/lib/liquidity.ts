// 20일 평균 거래대금 for a ticker, as the UI needs it.
//
// The Edge Function answers with `metrics.avgTurnover20d` once its liquidity
// patch is deployed, and that value is authoritative. Until then the same
// number is worked out in the browser from the daily candles the chart already
// loads (`mode=chart` — the deployed branch returns volume too), using the same
// rule: mean(close × volume) over the last 20 completed trading days.
//
// The result is cached per ticker for the session, so a card, the detail sheet
// and the chart share one lookup.

import { useEffect, useState } from "react";
import { avgTurnover20d, loadCandles } from "@/lib/candles";

const turnoverCache = new Map<string, number | null>();

/**
 * `undefined` while the figure is unknown (still loading, or not attempted),
 * `null` when it could not be worked out, otherwise the average daily turnover.
 */
export type Turnover = number | null | undefined;

async function computeTurnover(ticker: string): Promise<number | null> {
  const cached = turnoverCache.get(ticker);
  if (cached !== undefined) return cached;
  try {
    const value = avgTurnover20d(await loadCandles(ticker));
    turnoverCache.set(ticker, value);
    return value;
  } catch {
    turnoverCache.set(ticker, null);
    return null;
  }
}

/**
 * Average daily turnover for `ticker`.
 *
 * `edgeValue` (from the diagnostic response) wins when the Edge Function
 * supplies it; otherwise the candles are read once and the value is computed
 * here. Cards call this for every visible stock, so the fetch is lazily and
 * politely queued inside `loadCandles`.
 */
export function useTurnover(ticker: string, edgeValue?: number | null): Turnover {
  const [value, setValue] = useState<Turnover>(() => {
    if (edgeValue != null) return edgeValue;
    const cached = turnoverCache.get(ticker);
    return cached === undefined ? undefined : cached;
  });

  useEffect(() => {
    if (edgeValue != null) {
      turnoverCache.set(ticker, edgeValue);
      setValue(edgeValue);
      return;
    }
    const cached = turnoverCache.get(ticker);
    if (cached !== undefined) {
      setValue(cached);
      return;
    }
    let alive = true;
    setValue(undefined);
    computeTurnover(ticker).then((next) => {
      if (alive) setValue(next);
    });
    return () => {
      alive = false;
    };
  }, [ticker, edgeValue]);

  return value;
}
