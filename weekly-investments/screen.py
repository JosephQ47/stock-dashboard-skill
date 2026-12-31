"""Screen the A-share universe using funded events and reported business segments."""
import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from functools import lru_cache
from statistics import median

from analyze import ROOT, read
from market import NOW, get, prices
from watch import update_watch

API = "https://datacenter-web.eastmoney.com/api/data/v1/get"
OUTPUT = ROOT / "screen-data.js"
FUNDING = re.compile(r"(?:约\s*)?\d[\d,.]*\s*(?:万亿元|亿元|万元|元)")
PUBLIC = re.compile("中央预算内投资|超长期特别国债|中央财政|中央预算|财政资金|专项债")
MARKETS = {"SH", "SZ", "BJ"}


def rows(report, fields, condition, sort, page=1):
    result = get(API, reportName=report, columns=fields, filter=condition,
                 sortColumns=sort, sortTypes=1, pageNumber=page, pageSize=500)["result"]
    return result["data"], int(result["pages"])


def all_rows(report, fields, condition, sort):
    first, count = rows(report, fields, condition, sort)
    with ThreadPoolExecutor(max_workers=4) as pool:
        return first + [row for data, _ in pool.map(
            lambda n: rows(report, fields, condition, sort, n), range(2, count + 1)) for row in data]


def funded_events(records, as_of):
    for row in sorted(records, key=lambda r: r["date"], reverse=True):
        age = (date.fromisoformat(as_of) - date.fromisoformat(row["date"])).days
        if not -4 <= age <= 60 or row["stage"] != "资金下达":
            continue
        text = row["title"] + "。" + row["detail"] + "。" + row["amount"]
        if not FUNDING.search(text):
            continue
        if row.get("fund") == "两新2027-首批设备更新":
            names = r"电梯"
        elif row.get("fund") == "两新2027-首批消费品换新":
            names = r"新能源.*(?:车|整车)|纯电动乘用车|扫地机器|清洁机器"
        elif PUBLIC.search(text):
            # Match only products named in the disclosure, using reported product categories.
            names = "|".join(term for term in ("电梯", "清洁机器人", "新能源乘用车", "工业机器人",
                                              "农机", "医疗设备", "污水处理设备", "轨道检测设备")
                             if term in text)
        else:
            continue
        if names:
            yield row, re.compile(names)


def eligible_finance(report, as_of):
    return (report.get("NOTICE_DATE", "9999")[:10] <= as_of
            and (date.fromisoformat(as_of) - date.fromisoformat(report["REPORTDATE"][:10])).days <= 200
            and all(report.get(key) is not None and report[key] > 0
                    for key in ("PARENT_NETPROFIT", "YSTZ", "SJLTZ", "MGJYXJJE")))


def universe(as_of):
    vals = all_rows("RPT_VALUEANALYSIS_DET", "SECUCODE,SECURITY_CODE,SECURITY_NAME_ABBR,PE_TTM,PB_MRQ,BOARD_NAME",
                    f"(TRADE_DATE='{as_of}')", "SECURITY_CODE")
    stocks = {r["SECURITY_CODE"]: r for r in vals if r["SECUCODE"].split(".")[-1] in MARKETS}
    if len(stocks) < 4500:
        raise ValueError(f"Incomplete A-share universe: {len(stocks)}")
    peers = defaultdict(list)
    for r in stocks.values():
        if r.get("PE_TTM") and r["PE_TTM"] > 0:
            peers[r["BOARD_NAME"]].append(r["PE_TTM"])
    medians = {name: median(group) for name, group in peers.items() if len(group) >= 8}
    return stocks, medians


FINANCE_FIELDS = "SECURITY_CODE,REPORTDATE,NOTICE_DATE,PARENT_NETPROFIT,YSTZ,SJLTZ,MGJYXJJE"


def screen():
    market = read(ROOT / "market-data.js")
    benchmark = market["quotes"]["000300"]["close"]
    days = sorted(benchmark)
    as_of = days[-1]
    events = list(funded_events(read(ROOT / "records.js")["records"], as_of))
    stocks, medians = universe(as_of)
    reports = all_rows("RPT_LICO_FN_CPD", FINANCE_FIELDS,
                       '(ISNEW="1")(SECURITY_TYPE_CODE="058001001")', "SECURITY_CODE")
    current_reports = {r["SECURITY_CODE"]: r for r in reports}
    if len(current_reports.keys() & stocks.keys()) < 4500:
        raise ValueError("Incomplete financial statement coverage")
    financial = {}
    for r in reports:
        code = r["SECURITY_CODE"]
        stock = stocks.get(code)
        if not stock or "ST" in stock["SECURITY_NAME_ABBR"] or not stock.get("PE_TTM"):
            continue
        if 0 < stock["PE_TTM"] <= min(30, medians.get(stock["BOARD_NAME"], 0)) and eligible_finance(r, as_of):
            financial[code] = r

    def segments(codes):
        clause = ",".join(f'"{code}"' for code in codes)
        return all_rows("RPT_F10_FN_MAINOP", "SECURITY_CODE,REPORT_DATE,ITEM_NAME,MBI_RATIO",
                        f'(IS_NEW="1")(MAINOP_TYPE="2")(SECURITY_CODE in ({clause}))',
                        "SECURITY_CODE")

    codes = list(financial)
    matches = {}
    with ThreadPoolExecutor(max_workers=3) as pool:
        for group in pool.map(segments, [codes[i:i+40] for i in range(0, len(codes), 40)] if events else []):
            for seg in group:
                if (seg.get("MBI_RATIO") or 0) < .05 or not seg["ITEM_NAME"]:
                    continue
                for row, pattern in events:
                    code = seg["SECURITY_CODE"]
                    if pattern.search(seg["ITEM_NAME"]):
                        key = (code, row.get("fund") or row["url"])
                        if key not in matches or seg["MBI_RATIO"] > matches[key][1]["MBI_RATIO"]:
                            matches[key] = (row, seg)

    picked = []
    missing = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        tasks = {code: pool.submit(prices, code, stocks[code]["SECUCODE"].split(".")[-1])
                 for code in {code for code, _ in matches}}
        for (code, _), (event, seg) in matches.items():
            try:
                close = tasks[code].result()["close"]
            except Exception as error:
                print(f"::warning::{code} quote unavailable: {error}")
                missing.append(code)
                continue
            after = [d for d in days if d > event["date"]]
            before = [d for d in days if d < event["date"]]
            if len(before) < 6 or not close.get(as_of):
                missing.append(code)
                continue
            start = before[-1]
            pre = before[-6]
            if not close.get(start) or not close.get(pre):
                missing.append(code)
                continue
            pre_gap = (close[start]/close[pre]-benchmark[start]/benchmark[pre])*100
            gap = (close[as_of]/close[start]-benchmark[as_of]/benchmark[start])*100
            if pre_gap > 3 or gap > 3:
                continue
            stock = stocks[code]
            report = financial[code]
            picked.append(dict(code=code, name=stock["SECURITY_NAME_ABBR"], industry=stock["BOARD_NAME"],
                               pe=round(stock["PE_TTM"], 2), median=round(medians[stock["BOARD_NAME"]], 2),
                               sales=round(report["YSTZ"], 2), profit=round(report["SJLTZ"], 2),
                               cash=round(report["MGJYXJJE"], 2), period=report["REPORTDATE"][:10],
                               market=stock["SECUCODE"].split(".")[-1], segmentDate=seg["REPORT_DATE"][:10],
                               segment=seg["ITEM_NAME"], share=round(seg["MBI_RATIO"]*100, 1),
                               disclosure=event["title"], date=event["date"], amount=event["amount"], url=event["url"],
                               sessions=len(after), gap=round(gap, 2), pre=round(pre_gap, 2)))
    picked.sort(key=lambda r: (r["sessions"] < 5, r["pe"]/r["median"], -r["share"], r["code"]))
    result = dict(asOf=as_of, checked=NOW.date().isoformat(), universe=len(stocks), financial=len(financial), events=len(events),
                  matched=len({code for code, _ in matches}), selected=len({r["code"] for r in picked}),
                  missing=len(set(missing)), stocks=picked)
    temp = OUTPUT.with_suffix(".tmp")
    temp.write_text("const dailyScreen = " + json.dumps(result, ensure_ascii=False, allow_nan=False) + ";\n", encoding="utf8")
    temp.replace(OUTPUT)

    @lru_cache
    def at_day(day):
        if day == as_of and all(r.get("NOTICE_DATE", "9999")[:10] <= day
                                for r in current_reports.values()):
            return stocks, medians, current_reports
        from watch import WATCH
        tracked = ",".join(f'"{row["code"]}"' for row in read(WATCH)["cohort"])
        statements = all_rows("RPT_LICO_FN_CPD", FINANCE_FIELDS,
                              f"(SECURITY_CODE in ({tracked}))(NOTICE_DATE<='{day}')",
                              "SECURITY_CODE")
        available = {}
        for report in statements:
            code = report["SECURITY_CODE"]
            previous = available.get(code)
            if previous is None or (report["REPORTDATE"], report["NOTICE_DATE"]) > (
                    previous["REPORTDATE"], previous["NOTICE_DATE"]):
                available[code] = report
        return (*(universe(day) if day != as_of else (stocks, medians)), available)

    update_watch(benchmark, result, at_day, eligible_finance)
    print({key: len(value) if key == "stocks" else value for key, value in result.items()})


if __name__ == "__main__":
    screen()
