// Market helpers and price formatting.
//
// The app serves two markets from the same tables: US tickers (`SOXL`, `SOXX`)
// and Korean tickers, which Yahoo Finance writes with a `.KS` (코스피) or
// `.KQ` (코스닥) suffix (`005930.KS`). Nothing is stored on the DB side for
// this, so the suffix alone decides the market and the currency.

export type Market = "US" | "KR";

export const MARKETS: { key: Market; flag: string; label: string }[] = [
  { key: "US", flag: "🇺🇸", label: "미국" },
  { key: "KR", flag: "🇰🇷", label: "한국" },
];

/** Korean tickers end with `.KS` (코스피) or `.KQ` (코스닥). */
export function isKoreanTicker(ticker: string | null | undefined): boolean {
  if (!ticker) return false;
  const t = ticker.trim().toUpperCase();
  return t.endsWith(".KS") || t.endsWith(".KQ");
}

export function marketOf(ticker: string | null | undefined): Market {
  return isKoreanTicker(ticker) ? "KR" : "US";
}

export function koreanMarketName(ticker: string | null | undefined): string {
  const t = (ticker ?? "").trim().toUpperCase();
  if (t.endsWith(".KQ")) return "코스닥";
  if (t.endsWith(".KS")) return "코스피";
  return "";
}

/** `005930.KS` → `005930` (the code the user knows from the 증권 앱). */
export function koreanCode(ticker: string | null | undefined): string {
  return (ticker ?? "").trim().toUpperCase().replace(/\.(KS|KQ)$/, "");
}

/**
 * The single price formatter used everywhere a price is shown.
 * Korean stocks: `179,100원` (no decimals). Everything else: `$36.57`.
 */
export function formatPrice(
  price: number | null | undefined,
  ticker: string | null | undefined
): string {
  if (price == null || !Number.isFinite(price)) return "-";
  if (isKoreanTicker(ticker)) {
    return `${Math.round(price).toLocaleString("ko-KR")}원`;
  }
  return `$${price.toFixed(2)}`;
}

/**
 * Compact price for chart axes, where the full `179,100원` would not fit.
 * Korean: `17.9만` / `123만`; US: `36`.
 */
export function formatPriceAxis(
  value: number | null | undefined,
  ticker: string | null | undefined
): string {
  if (value == null || !Number.isFinite(value)) return "";
  if (!isKoreanTicker(ticker)) return value.toFixed(0);
  const abs = Math.abs(value);
  if (abs >= 10000) {
    const man = value / 10000;
    return `${Math.abs(man) >= 100 ? Math.round(man).toLocaleString("ko-KR") : man.toFixed(1)}만`;
  }
  return Math.round(value).toLocaleString("ko-KR");
}

/** Column/chart label that carries the currency unit. */
export function priceLabel(ticker: string | null | undefined): string {
  return isKoreanTicker(ticker) ? "종가(원)" : "종가";
}

/**
 * 유동성 하한 — 최근 20거래일 평균 일 거래대금.
 * 한국(.KS/.KQ) 5억 원, 미국 $5M 미만이면 저유동성. Edge Function·평일 스캔과 같은 값.
 */
export const MIN_AVG_TURNOVER_20D = { KR: 500_000_000, US: 5_000_000 } as const;

export function minTurnoverOf(ticker: string | null | undefined): number {
  return isKoreanTicker(ticker) ? MIN_AVG_TURNOVER_20D.KR : MIN_AVG_TURNOVER_20D.US;
}

/**
 * 20일 평균 일 거래대금을 한눈에 읽히는 크기로: `1,234억원` / `3,200만원` / `$123.4M`.
 * 거래대금은 가격과 달리 자릿수가 커서 억/만, B/M 단위로 줄여 쓴다.
 */
export function formatTurnover(
  value: number | null | undefined,
  ticker: string | null | undefined
): string {
  if (value == null || !Number.isFinite(value)) return "-";
  if (isKoreanTicker(ticker)) {
    if (value >= 100_000_000) {
      const eok = value / 100_000_000;
      return `${eok >= 100 ? Math.round(eok).toLocaleString("ko-KR") : eok.toFixed(1)}억원`;
    }
    if (value >= 10_000) return `${Math.round(value / 10_000).toLocaleString("ko-KR")}만원`;
    return `${Math.round(value).toLocaleString("ko-KR")}원`;
  }
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `$${Math.round(value / 1_000).toLocaleString("en-US")}K`;
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

/** 저유동성 기준을 사람이 읽는 문장으로: `5억 원` / `$5M`. */
export function turnoverThresholdLabel(ticker: string | null | undefined): string {
  return isKoreanTicker(ticker) ? "5억 원" : "$5M";
}

/**
 * 저유동성 여부. Edge Function이 lowLiquidity를 주면 그 값을 쓰고,
 * 아직 없는 응답이면 avgTurnover20d로 같은 기준을 직접 적용한다.
 */
export function isLowLiquidity(
  turn: number | null | undefined,
  ticker: string | null | undefined,
  flag?: boolean | null
): boolean {
  if (typeof flag === "boolean") return flag;
  if (turn == null || !Number.isFinite(turn)) return false;
  return turn < minTurnoverOf(ticker);
}

/** `005930` → `005930.KS` (or `.KQ`), `005930.ks` → `005930.KS`. */
export function normalizeKoreanTicker(raw: string, suffix: ".KS" | ".KQ"): string {
  const t = raw.trim().toUpperCase().replace(/\s+/g, "");
  if (/^\d{6}$/.test(t)) return `${t}${suffix}`;
  if (/^\d{6}\.(KS|KQ)$/.test(t)) return t;
  return t;
}

/** Names for the codes the add-form offers as examples. */
export const KOREAN_TICKER_EXAMPLES: {
  code: string;
  suffix: ".KS" | ".KQ";
  name: string;
}[] = [
  { code: "005930", suffix: ".KS", name: "삼성전자" },
  { code: "000660", suffix: ".KS", name: "SK하이닉스" },
  { code: "069500", suffix: ".KS", name: "KODEX 200" },
  { code: "035420", suffix: ".KS", name: "NAVER" },
  { code: "005380", suffix: ".KS", name: "현대차" },
  { code: "247540", suffix: ".KQ", name: "에코프로비엠" },
];

const KOREAN_NAMES: Record<string, string> = {
  ...Object.fromEntries(KOREAN_TICKER_EXAMPLES.map((e) => [e.code, e.name])),
  "000270": "기아",
  "005490": "POSCO홀딩스",
  "051910": "LG화학",
  "006400": "삼성SDI",
  "207940": "삼성바이오로직스",
  "068270": "셀트리온",
  "373220": "LG에너지솔루션",
  "105560": "KB금융",
  "055550": "신한지주",
  "012330": "현대모비스",
  "034020": "두산에너빌리티",
  "012450": "한화에어로스페이스",
  "329180": "HD현대중공업",
  "035720": "카카오",
  "005935": "삼성전자우",
  "122630": "KODEX 레버리지",
  "233740": "KODEX 코스닥150레버리지",
  "252670": "KODEX 200선물인버스2X",
};

/** Best-effort Korean name for a 6-digit code, used to prefill the name field. */
export function koreanNameOf(code: string): string | undefined {
  return KOREAN_NAMES[code.trim().toUpperCase()];
}
