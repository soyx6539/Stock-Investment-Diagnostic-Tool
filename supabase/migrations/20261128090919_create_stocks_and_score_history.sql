/*
# Create stocks and score_history tables (single-tenant, no auth)

1. New Tables
- `stocks`: 등록된 종목 목록. ticker(심볼), name(표시 이름), is_leverage(레버리지 여부), base_index(레버리지인 경우 기초지수 티커, 일반 종목은 null), sort_order(정렬 순서), created_at.
- `score_history`: 매일 누적 저장된 진단 점수 기록. stock_id(FK), score_date(YYYY-MM-DD), total_score(0~100), rsi, mdd, daily_change_pct, vix, category_breakdown(JSONB: 각 항목별 획득 점수), price(해당일 종가), created_at.

2. 제약 조건
- `stocks.ticker` UNIQUE.
- `score_history` (stock_id, score_date) UNIQUE — 종목별 하루 1건.
- FK: score_history.stock_id -> stocks.id ON DELETE CASCADE.

3. Security
- Enable RLS on both tables.
- Grant CRUD to anon + authenticated (no-auth single-tenant app, data intentionally shared).
- Policies: anon + authenticated full CRUD with USING(true)/WITH CHECK(true) — intentionally public.

4. Notes
- 기본 종목 SOXL (기초지수 SOXX)은 시드 데이터로 INSERT.
*/

CREATE TABLE IF NOT EXISTS stocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ticker text NOT NULL UNIQUE,
  name text NOT NULL,
  is_leverage boolean NOT NULL DEFAULT false,
  base_index text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE stocks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON stocks TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_stocks" ON stocks;
CREATE POLICY "anon_select_stocks" ON stocks FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_stocks" ON stocks;
CREATE POLICY "anon_insert_stocks" ON stocks FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_stocks" ON stocks;
CREATE POLICY "anon_update_stocks" ON stocks FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_stocks" ON stocks;
CREATE POLICY "anon_delete_stocks" ON stocks FOR DELETE
TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS score_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stock_id uuid NOT NULL REFERENCES stocks(id) ON DELETE CASCADE,
  score_date date NOT NULL,
  total_score int NOT NULL DEFAULT 0,
  rsi numeric,
  mdd numeric,
  daily_change_pct numeric,
  vix numeric,
  price numeric,
  category_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (stock_id, score_date)
);

ALTER TABLE score_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON score_history TO anon, authenticated;

DROP POLICY IF EXISTS "anon_select_score_history" ON score_history;
CREATE POLICY "anon_select_score_history" ON score_history FOR SELECT
TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "anon_insert_score_history" ON score_history;
CREATE POLICY "anon_insert_score_history" ON score_history FOR INSERT
TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "anon_update_score_history" ON score_history;
CREATE POLICY "anon_update_score_history" ON score_history FOR UPDATE
TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "anon_delete_score_history" ON score_history;
CREATE POLICY "anon_delete_score_history" ON score_history FOR DELETE
TO anon, authenticated USING (true);

-- 기본 종목 SOXL 시드 (고정 id로 삽입, rebuild 시에도 동일)
INSERT INTO stocks (ticker, name, is_leverage, base_index, sort_order)
VALUES ('SOXL', 'SOXL (Direxion Semiconductor 3x)', true, 'SOXX', 0)
ON CONFLICT (ticker) DO NOTHING;

CREATE INDEX IF NOT EXISTS idx_score_history_stock_date ON score_history (stock_id, score_date DESC);
