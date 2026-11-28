import { getBand } from "@/lib/supabase";

interface Props {
  score: number;
}

export function ScoreGauge({ score }: Props) {
  const band = getBand(score);
  const radius = 80;
  const circumference = Math.PI * radius;
  const pct = Math.min(score, 100) / 100;
  const dash = circumference * pct;

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width="200" height="110" viewBox="0 0 200 110" role="img" aria-label={`진단 점수 ${score}점`}>
          <path
            d={`M 20 100 A ${radius} ${radius} 0 0 1 180 100`}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-700"
            strokeWidth="14"
            strokeLinecap="round"
          />
          <path
            d={`M 20 100 A ${radius} ${radius} 0 0 1 180 100`}
            fill="none"
            stroke={band.hex}
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${dash} ${circumference}`}
            style={{ transition: "stroke-dasharray 0.8s ease, stroke 0.3s ease" }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-end pb-1">
          <span className="text-4xl font-bold text-slate-900 tabular-nums dark:text-white">
            {score}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">/ 100점</span>
        </div>
      </div>
      <div className={`mt-2 text-lg font-semibold ${band.color}`}>{band.label}</div>
      <div className="text-sm text-slate-500 dark:text-slate-400">{band.description}</div>
    </div>
  );
}
