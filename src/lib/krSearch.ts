// Korean stock-name search for the add-stock form.
//
// The app stores Korean tickers the way Yahoo Finance writes them
// (`005930.KS` / `000660.KQ`), but people look up a stock by its name —
// "삼성전자", "하이닉스", "코덱스 200". `krStocks.json` is the full list of
// KOSPI · KOSDAQ listings and every listed ETF (code, name, market), ordered by
// market value so the name people mean comes first.
//
// It is loaded on demand: nothing here runs until the Korean add form opens.

export type KrMarket = "KS" | "KQ" | "ETF";

export interface KrStock {
  code: string;
  name: string;
  market: KrMarket;
}

/** `[code, name, market]` — the shape stored in `src/data/krStocks.json`. */
type KrStockTuple = [string, string, string];

const MARKET_LABEL: Record<KrMarket, string> = {
  KS: "코스피",
  KQ: "코스닥",
  ETF: "ETF",
};

export function krMarketLabel(market: KrMarket): string {
  return MARKET_LABEL[market] ?? market;
}

/** The Yahoo suffix the picker fills in: every ETF trades on 코스피. */
export function krSuffix(market: KrMarket): ".KS" | ".KQ" {
  return market === "KQ" ? ".KQ" : ".KS";
}

/** `005930` → `005930.KS`, `005930kq` → `005930.KQ`, `005930.KS` unchanged. */
export function krTickerOf(code: string, market: KrMarket): string {
  return `${code.toUpperCase()}${krSuffix(market)}`;
}

// Brand words that Korean users type for an ETF family whose official name is
// in Latin letters. Both the query and the names are folded through this map,
// so "코덱스", "KODEX" and "kodex" all land on the same key.
const BRAND_ALIASES: [string, string][] = [
  ["코덱스", "kodex"],
  ["타이거", "tiger"],
  ["에이스", "ace"],
  ["라이즈", "rise"],
  ["플러스", "plus"],
  ["하나로", "hanaro"],
  ["키움", "kiwoom"],
  ["아리랑", "arirang"],
  ["타임폴리오", "timefolio"],
  ["유니콘", "unicorn"],
  ["히어로즈", "heroes"],
  ["트렉스", "trex"],
  ["마이다스", "midas"],
  ["케이탑", "ktop"],
  ["파워", "power"],
  ["인버스", "inverse"],
  ["레버리지", "leverage"],
];

/** Lower-cased, space/punctuation-free, brand-folded search key. */
export function normalizeKrText(input: string): string {
  let t = input.toLowerCase().replace(/[\s\-·._/()[\],+&'"%]/g, "");
  for (const [ko, en] of BRAND_ALIASES) {
    if (t.includes(ko)) t = t.split(ko).join(en);
  }
  return t;
}

/** Words of the original name, normalized one by one (for "KODEX 삼성전자" ≈ "삼성"). */
function wordsOf(name: string): string[] {
  return name
    .split(/\s+/)
    .map((w) => normalizeKrText(w))
    .filter(Boolean);
}

export interface KrSearchResult {
  stock: KrStock;
  /** 0 = best. Exposed so the list can be inspected in tests. */
  score: number;
}

/**
 * Ranked matches for a query. Empty query returns nothing; one character is
 * enough (`삼`, `코`). Ties keep the dataset order, which is market value.
 */
export function searchKrStocks(
  query: string,
  all: KrStock[],
  limit = 10
): KrStock[] {
  const q = normalizeKrText(query);
  if (!q) return [];

  const hits: { stock: KrStock; score: number; index: number }[] = [];
  for (let index = 0; index < all.length; index++) {
    const stock = all[index];
    const name = normalizeKrText(stock.name);
    const code = stock.code.toLowerCase();

    let score = 9; // 9 = no match
    if (code === q) score = 0;
    else if (name === q) score = 1;
    else if (name.startsWith(q)) score = 2;
    else if (code.startsWith(q)) score = 3;
    else if (wordsOf(stock.name).some((w) => w.startsWith(q))) score = 4;
    else if (name.includes(q)) score = 5;
    else if (code.includes(q)) score = 6;

    if (score < 9) hits.push({ stock, score, index });
  }

  hits.sort((a, b) => a.score - b.score || a.index - b.index);
  return hits.slice(0, limit).map((h) => h.stock);
}

/** How many entries the query matches, ignoring `limit` (for the "외 N개" hint). */
export function countKrMatches(query: string, all: KrStock[]): number {
  const q = normalizeKrText(query);
  if (!q) return 0;
  let n = 0;
  for (const stock of all) {
    const name = normalizeKrText(stock.name);
    if (name.includes(q) || stock.code.toLowerCase().includes(q)) n++;
  }
  return n;
}

let cache: KrStock[] | null = null;
let loading: Promise<KrStock[]> | null = null;

/** The full list, fetched once and kept in memory. */
export function loadKrStocks(): Promise<KrStock[]> {
  if (cache) return Promise.resolve(cache);
  if (!loading) {
    loading = import("@/data/krStocks.json").then((mod) => {
      const rows = ((mod as unknown as { default: KrStockTuple[] }).default ??
        (mod as unknown as KrStockTuple[])) as KrStockTuple[];
      cache = rows.map(([code, name, market]) => ({
        code,
        name,
        market: market as KrMarket,
      }));
      return cache;
    });
  }
  return loading;
}

/** Synchronous snapshot, only for code paths that already awaited the load. */
export function krStocksLoaded(): KrStock[] | null {
  return cache;
}
