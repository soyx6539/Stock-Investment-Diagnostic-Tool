# Project memory

## Product intent & audience

- Stock investment timing diagnostic dashboard ("주식 투자 진단기") for individual investors trading leveraged ETFs (SOXL, TQQQ) and individual stocks (NVDA, TSLA).
- Purpose: identify leverage entry timing via a 100-point scoring system and track cumulative score history over time.
- Korean-language UI; mobile + PC responsive.

## Brand personality & voice

- Practical, data-driven, investor-focused tone.
- Korean UI labels and category names; concise status terminology (적극 진입 / 소액 분할 / 관망 / 진입 보류).

## Visual design & UX direction

- Dark mode primary; clean financial dashboard aesthetic.
- Components: score gauge at top, 6 category score cards with progress bars, summary stat cards (price, RSI, MDD, daily change, VIX, 200-day MA position), history chart (score area + close price line overlay), date-based record table.
- Traffic-light color system: green (75–100), yellow (55–74), gray (35–54), red (0–34).
- Charts via Recharts; icons via lucide-react.
- Stock management UI: add/remove tickers, optional underlying index field for leveraged ETFs.
- "지금 즉시 진단" manual refresh button always available.

## Decisions, constraints & rationale

- Backend: Supabase Edge Function fetches Yahoo Finance unofficial API (OHLCV + VIX) and calculates scores server-side; Supabase stores daily scores (one record per stock per day, dedup enforced).
- Scoring logic (100 pts total): Trend/MA 25, RSI(14) oversold exit 25, daily sharp drop 15, MDD+volume 15, Bollinger Band(20,2) lower return 10, VIX peak-out 10.
- Default stock: SOXL with underlying index SOXX; non-leveraged stocks use self-indicators.
- Server-side cron (node-cron / Korea 07:10) not available in current environment; manual diagnose button substitutes. External scheduler (e.g., GitHub Actions cron calling the edge function) is the suggested path for automation.
- Tech stack: React + TypeScript + Tailwind + Recharts; `@/` path alias for imports.

## Open questions & assumptions

- Automation: will user set up external cron (GitHub Actions) or accept manual-only?
- Data reliability: Yahoo Finance unofficial API may rate-limit or change; no fallback defined yet.
- Score history retention period and chart time-range defaults not specified.
- Assumed better-sqlite3/JSON storage from original spec was replaced by Supabase; confirm persistence approach is acceptable long-term.