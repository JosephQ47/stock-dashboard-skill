"""Daily adjusted closes and point-in-time valuation snapshots for the public dashboard."""
import json
import math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests

FILE = Path(__file__).with_name("market-data.js")
STOCKS = "002594 688169 600835 300906 002372 002202 001289 601669 600875".split()
FUNDS = "516110 159996 516960 516970 159745 159611 516160 516180 159662".split()
NOW = datetime.now(timezone(timedelta(hours=8)))
END = (NOW.date() - timedelta(days=int(NOW.hour < 16))).isoformat()


def get(url, **params):
    response = requests.get(url, params=params, timeout=(6, 15))
    response.raise_for_status()
    return response.json()


def prices(code, exchange=None):
    exchange = exchange or ("SH" if code.startswith(("6", "5")) or code == "000300" else "SZ")
    symbol = exchange.lower() + code
    try:
        data = get("https://web.ifzq.gtimg.cn/appstock/app/fqkline/get",
                   param=f"{symbol},day,,,640,qfq")["data"][symbol]
        lines = data.get("qfqday") or data["day"]
        origin = "腾讯"
    except (requests.RequestException, KeyError, ValueError, TypeError):
        data = get("https://push2his.eastmoney.com/api/qt/stock/kline/get",
                   secid=f"{int(exchange == 'SH')}.{code}", klt=101, fqt=1, lmt=640, end=20500101,
                   fields1="f1,f2,f3", fields2="f51,f52,f53")["data"]
        lines = [s.split(",") for s in data["klines"]]
        origin = "东方财富"
    series = {day: float(close) for day, _, close, *_ in lines if day <= END}
    if len(series) < 30 or any(not math.isfinite(v) or v <= 0 for v in series.values()):
        raise ValueError("Invalid close series")
    return {"close": dict(sorted(series.items())), "source": origin}


def valuation(code):
    rows = get("https://datacenter-web.eastmoney.com/api/data/v1/get",
               reportName="RPT_VALUEANALYSIS_DET", columns="TRADE_DATE,PE_TTM,PB_MRQ,SECURITY_CODE",
               filter=f'(SECURITY_CODE="{code}")', sortColumns="TRADE_DATE",
               sortTypes="-1", pageSize=750)["result"]["data"]
    rows = [r for r in rows if r["TRADE_DATE"][:10] <= END and r["SECURITY_CODE"] == code]
    current = rows[0]
    result = {"date": current["TRADE_DATE"][:10]}
    for field, key in [("PE_TTM", "pe"), ("PB_MRQ", "pb")]:
        values = [r[field] for r in rows if r[field] and r[field] > 0]
        value = current[field]
        if value and value > 0:
            result[key] = round(value, 2)
            if len(values) >= 120:
                result[key+"Rank"] = round(100 * sum(x <= value for x in values) / len(values), 1)
            result[key+"Count"] = len(values)
    return result


def update():
    previous = json.loads(FILE.read_text("utf8").split(" = ", 1)[1].strip().rstrip(";")) if FILE.exists() else {}
    quotes = previous.get("quotes", {})
    values = previous.get("values", {})
    failures = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        tasks = [(pool.submit(fn, code), code, target) for fn, codes, target in
                 [(prices, STOCKS + FUNDS + ["000300"], quotes), (valuation, STOCKS, values)]
                 for code in codes]
        for future, code, target in tasks:
            try:
                item = future.result()
                def last(snapshot):
                    return snapshot.get("date") or max(snapshot.get("close", {}), default="")
                if last(item) < last(target.get(code, {})):
                    raise ValueError("Provider returned older data")
                target[code] = item
            except (ValueError, KeyError, IndexError, TypeError, requests.RequestException) as error:
                failures.append(code + ("估值" if target is values else "行情"))
                print(f"::warning::{failures[-1]} {error}")
    if "000300" not in quotes:
        raise RuntimeError("No benchmark available")
    snapshot = dict(quotes=quotes, values=values, failures=failures, checked=NOW.date().isoformat())
    temp = FILE.with_suffix(".tmp")
    temp.write_text("const market = " + json.dumps(snapshot, ensure_ascii=False, allow_nan=False,
                    separators=(",", ":")) + ";\n", encoding="utf8")
    temp.replace(FILE)
    print(len(quotes), "price series,", len(values), "valuations", failures)


if __name__ == "__main__":
    update()
