#!/usr/bin/env python3
"""Rebuild src/data/krStocks.json (한국 종목명 자동완성 데이터).

Why: the add-stock form searches Korean listings by name, so the app carries the
full KOSPI · KOSDAQ company list plus every listed ETF. The data comes from
NAVER 금융's public JSON endpoints (KRX KIND blocks scripted downloads):

  * https://m.stock.naver.com/api/stocks/marketValue/KOSPI?page=N&pageSize=100
  * https://m.stock.naver.com/api/stocks/marketValue/KOSDAQ?page=N&pageSize=100
  * https://finance.naver.com/api/sise/etfItemList.nhn   (EUC-KR)

Each row becomes ["<6자리 코드>", "<종목명>", "KS" | "KQ" | "ETF"], ordered by
market value so search ties list the name people usually mean first. ETFs are
all KOSPI-listed, hence "ETF" -> `.KS`. ETNs (360 items) are left out: Yahoo
Finance does not quote them, so the app could not diagnose them.

Usage:  python3 scripts/fetch-kr-stocks.py     (needs network; ~40 s)

Run it when new listings matter — the app reads the JSON bundled at build time.
"""

import gzip
import json
import os
import re
import time
import urllib.request

UA = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124 Safari/537.36"
    )
}
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "data", "krStocks.json")


def get(url, encoding="utf-8"):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read().decode(encoding, "replace")


def market_value(raw):
    try:
        return int(str(raw).replace(",", ""))
    except (TypeError, ValueError):
        return 0


def fetch_listed():
    rows = []
    for market in ("KOSPI", "KOSDAQ"):
        page, seen = 1, 0
        while True:
            url = (
                f"https://m.stock.naver.com/api/stocks/marketValue/{market}"
                f"?page={page}&pageSize=100"
            )
            data = json.loads(get(url))
            stocks = data.get("stocks") or []
            if not stocks:
                break
            seen += len(stocks)
            for s in stocks:
                if s.get("stockEndType") != "stock":
                    continue  # ETFs come from the ETF endpoint, ETNs are skipped
                rows.append(
                    [
                        s["itemCode"].strip().upper(),
                        s["stockName"].strip(),
                        "KS" if market == "KOSPI" else "KQ",
                        market_value(s.get("marketValue")),
                    ]
                )
            if seen >= (data.get("totalCount") or 0) or page > 80:
                break
            page += 1
            time.sleep(0.15)
    return rows


def fetch_etfs():
    data = json.loads(get("https://finance.naver.com/api/sise/etfItemList.nhn", "cp949"))
    return [
        [
            str(e["itemcode"]).strip().upper(),
            str(e["itemname"]).strip(),
            "ETF",
            market_value(e.get("marketValue")),
        ]
        for e in data["result"]["etfItemList"]
    ]


def dedup(rows):
    best = {}
    for row in rows:
        cur = best.get(row[0])
        if cur is None or row[3] > cur[3]:
            best[row[0]] = row
    return list(best.values())


def main():
    stocks = fetch_listed()
    etfs = fetch_etfs()
    etf_codes = {e[0] for e in etfs}
    stocks = [s for s in dedup(stocks) if s[0] not in etf_codes]
    etfs = dedup(etfs)
    everything = sorted(stocks + etfs, key=lambda x: -x[3])

    compact = [[c, n, m] for c, n, m, _ in everything if re.fullmatch(r"[0-9A-Z]{6}", c)]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w") as f:
        json.dump(compact, f, ensure_ascii=False, separators=(",", ":"))

    raw = os.path.getsize(OUT)
    gz = len(gzip.compress(open(OUT, "rb").read(), 9))
    print(f"{OUT}: {len(compact)} entries (주식 {len(stocks)}, ETF {len(etfs)})")
    print(f"{raw / 1024:.1f} KB raw, {gz / 1024:.1f} KB gzipped")


if __name__ == "__main__":
    main()
