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
  };
  date: string;
}

export interface ScoreBand {
  label: string;
  color: string;
  bg: string;
  border: string;
  description: string;
}

export function getBand(score: number): ScoreBand {
  if (score >= 75)
    return {
      label: "적극 진입",
      color: "text-emerald-300",
      bg: "bg-emerald-500",
      border: "border-emerald-500/40",
      description: "강력한 진입 적기 신호",
    };
  if (score >= 55)
    return {
      label: "소액 분할",
      color: "text-amber-300",
      bg: "bg-amber-500",
      border: "border-amber-500/40",
      description: "분할 매수 고려 구간",
    };
  if (score >= 35)
    return {
      label: "관망",
      color: "text-slate-300",
      bg: "bg-slate-500",
      border: "border-slate-500/40",
      description: "추가 관찰 필요",
    };
  return {
    label: "진입 보류",
    color: "text-rose-300",
    bg: "bg-rose-500",
    border: "border-rose-500/40",
    description: "아직 진입 시기 아님",
  };
}

export const CATEGORIES: {
  key: keyof ScoreBreakdown;
  label: string;
  max: number;
}[] = [
  { key: "trend", label: "추세·이동평균선", max: 25 },
  { key: "rsi", label: "RSI 과매도 탈출", max: 25 },
  { key: "dailyDrop", label: "전일 대비 급락", max: 15 },
  { key: "mddVolume", label: "고점대비 낙폭·거래량", max: 15 },
  { key: "bollinger", label: "볼린저밴드 하단 복귀", max: 10 },
  { key: "vix", label: "VIX 공포지수 피크아웃", max: 10 },
];
