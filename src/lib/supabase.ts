import { createClient } from "@supabase/supabase-js";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export const EDGE_FUNCTION_URL = `${supabaseUrl}/functions/v1/stock-diagnostic`;

export interface StockRow {
  id: string;
  ticker: string;
  name: string;
  is_leverage: boolean;
  base_index: string | null;
  sort_order: number;
  created_at: string;
}

export interface ScoreHistoryRow {
  id: string;
  stock_id: string;
  score_date: string;
  total_score: number;
  rsi: number | null;
  mdd: number | null;
  daily_change_pct: number | null;
  vix: number | null;
  price: number | null;
  category_breakdown: Record<string, number>;
  created_at: string;
}

export interface ScoreBreakdown {
  trend: number;
  rsi: number;
  dailyDrop: number;
  mddVolume: number;
  bollinger: number;
  vix: number;
}

export interface DiagnosticResult {
  ticker: string;
  total: number;
  /** True when the 200-day MA cap lowered the raw point sum. */
  capped?: boolean;
  breakdown: ScoreBreakdown;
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
    /** 최근 20거래일 평균 일 거래대금 (한국: 원, 미국: 달러). 배포 전 응답에는 없을 수 있다. */
    avgTurnover20d?: number | null;
    /** true면 20일 평균 거래대금이 시장 하한(한국 5억 원 / 미국 $5M) 미만. */
    lowLiquidity?: boolean | null;
  };
  date: string;
}

export interface ScoreBand {
  label: string;
  /** Text color that reads on both the light and dark theme. */
  color: string;
  /** Soft pill: tinted background + border. */
  badge: string;
  /** Solid fill for bars and dots. */
  bg: string;
  /** Border tint. */
  border: string;
  /** Raw color for SVG strokes (gauges, charts). */
  hex: string;
  description: string;
}

export function getBand(score: number): ScoreBand {
  if (score >= 75)
    return {
      label: "적극 진입",
      color: "text-emerald-600 dark:text-emerald-300",
      badge:
        "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
      bg: "bg-emerald-500",
      border: "border-emerald-500/40",
      hex: "#10b981",
      description: "강력한 진입 적기 신호",
    };
  if (score >= 55)
    return {
      label: "소액 분할",
      color: "text-amber-600 dark:text-amber-300",
      badge:
        "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
      bg: "bg-amber-500",
      border: "border-amber-500/40",
      hex: "#f59e0b",
      description: "분할 매수 고려 구간",
    };
  if (score >= 35)
    return {
      label: "관망",
      color: "text-slate-600 dark:text-slate-300",
      badge:
        "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-600/40 dark:bg-slate-500/15 dark:text-slate-300",
      bg: "bg-slate-500",
      border: "border-slate-400/40",
      hex: "#64748b",
      description: "추가 관찰 필요",
    };
  return {
    label: "진입 보류",
    color: "text-rose-600 dark:text-rose-300",
    badge:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
    bg: "bg-rose-500",
    border: "border-rose-500/40",
    hex: "#f43f5e",
    description: "아직 진입 시기 아님",
  };
}

export const CATEGORIES: {
  key: keyof ScoreBreakdown;
  label: string;
  max: number;
  /** One-line plain-Korean summary shown under each card's progress bar. */
  desc: string;
}[] = [
  {
    key: "trend",
    label: "추세·이동평균선",
    max: 25,
    desc:
      "기준지수가 200일선 위면 15점, 5일선이 20일선 위로 올라서면(정배열) +10점. 정배열이 아니면 20일선 ±3% 안쪽 눌림일 때 5점.",
  },
  {
    key: "rsi",
    label: "RSI 과매도 탈출",
    max: 25,
    desc:
      "기준지수 RSI(14)가 30 이하면 25점, 30을 막 넘어서면(과매도 탈출) 25점, 30~40은 15점, 40~70은 5점, 70 이상은 0점.",
  },
  {
    key: "dailyDrop",
    label: "급락 후 진정·반등",
    max: 15,
    desc:
      "전일이 -3% 이상 급락한 다음 날, 당일 양봉이거나 전일 종가 이상이면 점수. 낙폭 -3%대 5점, -5%대 10점, -10% 이하 15점. 급락 당일은 0점.",
  },
  {
    key: "mddVolume",
    label: "고점대비 낙폭·거래량",
    max: 15,
    desc:
      "최근 60일 고점 대비 -10% 이하 3점, -20% 이하 8점, -30% 이하면 10점. -30% 이하에서 거래량이 20일 평균보다 많으면 15점. 음봉은 최대 3점.",
  },
  {
    key: "bollinger",
    label: "볼린저밴드 하단 복귀",
    max: 10,
    desc:
      "기준지수가 볼린저밴드(20,2) 하단을 밑돌다가 당일 하단 위로 다시 올라오면 10점. 하단 아래에 머무는 동안은 0점(하락 지속).",
  },
  {
    key: "vix",
    label: "VIX 공포지수 피크아웃",
    max: 10,
    desc:
      "VIX가 25 이상에서 전일보다 떨어지면 10점(피크아웃), 25 이상 7점, 20~25는 5점. 20 미만이어도 최근 10일 고점이 25 이상이면 8점.",
  },
];
