interface Props {
  score: number;
  size?: number;
}

export function MiniGauge({ score, size = 64 }: Props) {
  const radius = size * 0.4;
  const circumference = Math.PI * radius;
  const pct = Math.min(score, 100) / 100;
  const dash = circumference * pct;
  const color =
    score >= 75
      ? "#10b981"
      : score >= 55
      ? "#f59e0b"
      : score >= 35
      ? "#94a3b8"
      : "#f43f5e";
  const w = size;
  const h = size * 0.55;
  const cx = w / 2;
  const cy = h - 4;

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <path
        d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
        fill="none"
        stroke="#334155"
        strokeWidth={size * 0.07}
        strokeLinecap="round"
      />
      <path
        d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
        fill="none"
        stroke={color}
        strokeWidth={size * 0.07}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
        style={{ transition: "stroke-dasharray 0.6s ease" }}
      />
      <text
        x={cx}
        y={cy - size * 0.18}
        textAnchor="middle"
        fill="white"
        fontSize={size * 0.26}
        fontWeight="700"
        className="tabular-nums"
      >
        {score}
      </text>
    </svg>
  );
}
