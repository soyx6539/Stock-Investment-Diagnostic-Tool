import { useId } from "react";

interface Props {
  score: number;
  /** Extra note under the wave (band description). */
  caption?: string;
}

const W = 320;
const H = 96;
const TOP = 22;
const BOTTOM = 86;

/** Height of the wave's centre line for a score: 0 sits at the floor, 100 at the top. */
function levelOf(score: number) {
  const clamped = Math.max(0, Math.min(100, score));
  return BOTTOM - (clamped / 100) * (BOTTOM - TOP);
}

function wavePoints(level: number, amp: number, phase: number, steps = 64) {
  const pts: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y =
      level +
      Math.sin(t * Math.PI * 4 + phase) * amp +
      Math.sin(t * Math.PI * 2 + phase) * (amp * 0.55);
    pts.push([t * W, y]);
  }
  return pts;
}

/** Filled area from a wave line down to the floor (the chart silhouette). */
function areaPath(pts: [number, number][]) {
  return (
    `M 0 ${H} ` +
    pts.map(([x, y]) => `L ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ") +
    ` L ${W} ${H} Z`
  );
}

function linePath(pts: [number, number][]) {
  return pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(" ");
}

/**
 * M3E 총점 게이지: a wavy SVG band whose crest height is the score, with a
 * marker floating on the wave at the score's position. Reads as a shape rather
 * than a dial, which is what the Material 3 Expressive mockup asks for.
 */
export function ScoreWave({ score, caption }: Props) {
  const uid = useId().replace(/:/g, "");
  const gid = `wave-${uid}`;
  const cid = `waveclip-${uid}`;

  const level = levelOf(score);
  const main = wavePoints(level, 5.5, -Math.PI / 2);
  const back = wavePoints(level + 12, 7, -Math.PI / 2 + 1.1);

  const mx = 8 + (Math.max(0, Math.min(100, score)) / 100) * (W - 16);
  const my =
    level +
    Math.sin((mx / W) * Math.PI * 4 - Math.PI / 2) * 5.5 +
    Math.sin((mx / W) * Math.PI * 2 - Math.PI / 2) * 5.5 * 0.55;

  return (
    <div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="m3e-wave h-auto w-full"
          role="img"
          aria-label={`총점 ${score}점 (100점 만점)`}
        >
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--wave-top, #7FA8FF)" }} />
              <stop offset="100%" style={{ stopColor: "var(--wave-bottom, #2563EB)" }} />
            </linearGradient>
            <clipPath id={cid}>
              <rect x="0" y="0" width={W} height={H} rx="16" ry="16" />
            </clipPath>
          </defs>

          <g clipPath={`url(#${cid})`}>
            {/* track — a neutral bed so the cobalt wave reads as the filled part */}
            <rect
              x="0"
              y="0"
              width={W}
              height={H}
              className="fill-slate-100 dark:fill-slate-800/60"
            />
            <g className="animate-wave-rise">
              {/* back wave for depth */}
              <path
                d={areaPath(back)}
                className="fill-brand-200/50 dark:fill-brand-500/15"
              />
              {/* main wave */}
              <path d={areaPath(main)} fill={`url(#${gid})`} />
              <path
                d={linePath(main)}
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity="0.55"
                strokeWidth="1.5"
              />
            </g>
          </g>

          {/* score marker riding the wave */}
          <g className="animate-pop-in">
            <circle cx={mx} cy={my} r="14" className="fill-white dark:fill-slate-100" />
            <circle
              cx={mx}
              cy={my}
              r="14"
              fill="none"
              className="stroke-brand-600/25 dark:stroke-brand-300/40"
              strokeWidth="1.5"
            />
            <text
              x={mx}
              y={my + 4.5}
              textAnchor="middle"
              fontSize="12"
              fontWeight="800"
              className="fill-brand-800 dark:fill-brand-900"
            >
              {Math.round(score)}
            </text>
          </g>
        </svg>
      </div>
      <div className="mt-1 flex justify-between px-0.5 text-[10px] font-medium tabular-nums text-slate-400 dark:text-slate-500">
        <span>0</span>
        <span>50</span>
        <span>100</span>
      </div>
      {caption && (
        <p className="mt-2 text-[12px] leading-relaxed text-slate-500 dark:text-slate-400">
          {caption}
        </p>
      )}
    </div>
  );
}
