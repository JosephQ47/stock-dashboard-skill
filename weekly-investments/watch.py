"""Keep the original six candidates and their point-in-time observations."""
import json
from concurrent.futures import ThreadPoolExecutor

from analyze import ROOT, read
from market import prices

WATCH = ROOT / "watch-data.js"


def relative(close, benchmark, start, end):
    if start not in close or end not in close:
        return None
    stock = 100 * (close[end] / close[start] - 1)
    index = 100 * (benchmark[end] / benchmark[start] - 1)
    return dict(stock=round(stock, 2), index=round(index, 2), excess=round(stock-index, 2))


def decision(stock, observation, previous, finance, pe, peer, eligible_finance, day):
    reasons = []
    if previous is None or observation is None or finance is None or peer is None or pe is None:
        return None
    if previous["excess"] > 3:
        reasons.append(f'公告前 5 日超额 {previous["excess"]:+.2f} 个百分点，超过 3 个百分点')
    if observation["excess"] > 3:
        reasons.append(f'第 5 日窗口超额 {observation["excess"]:+.2f} 个百分点，超过 3 个百分点')
    if not 0 < pe <= 30:
        reasons.append(f'滚动市盈率 {pe:.2f} 倍，超出正值至 30 倍的区间')
    if pe > peer:
        reasons.append(f'滚动市盈率 {pe:.2f} 倍，高于同行中位数 {peer:.2f} 倍')
    for key, name in (("PARENT_NETPROFIT", "归母净利润"), ("YSTZ", "营收同比"),
                      ("SJLTZ", "归母利润同比"), ("MGJYXJJE", "每股经营现金流")):
        if finance.get(key) is None:
            return None
        if finance[key] <= 0:
            reasons.append(f'{name}为 {finance[key]:+.2f}，未达到正值')
    if not reasons and not eligible_finance(finance, day):
        return None
    return dict(date=day, status="淘汰" if reasons else "正式入选",
                reasons=reasons or [f'资金已下达，相关产品占已披露收入 {stock["share"]}%',
                                    f'PE {pe:.2f} 倍，同行中位数 {peer:.2f} 倍，营收及归母利润同比增长，经营现金流为正',
                                    f'公告前超额 {previous["excess"]:+.2f}、第 5 日窗口超额 {observation["excess"]:+.2f} 个百分点，均未超过 3'])


def update_watch(benchmark, result, at_day, eligible_finance):
    data = read(WATCH)
    days = sorted(benchmark)
    with ThreadPoolExecutor(max_workers=4) as pool:
        jobs = [pool.submit(prices, row["code"], row["market"]) for row in data["cohort"]]
        for row, job in zip(data["cohort"], jobs):
            window = [d for d in days if d > row["date"]]
            before = [d for d in days if d < row["date"]]
            if len(before) < 6:
                continue
            try:
                close = job.result()["close"]
            except Exception as error:
                print(f'::warning::{row["code"]} observation unavailable: {error}')
                continue
            history = row.setdefault("history", {})
            start = before[-1]
            row["baseline"] = start
            pre = relative(close, benchmark, before[-6], start)
            for day in (d for d in days if d >= row["date"] and d not in history):
                observation = relative(close, benchmark, start, day)
                if observation is not None:
                    history[day] = observation
            if len(window) >= 5 and "decision" not in row:
                fifth = window[4]
                stocks, medians, reports = at_day(fifth)
                stock = stocks.get(row["code"], {})
                outcome = decision(row, history.get(fifth), pre, reports.get(row["code"]),
                                   stock.get("PE_TTM"), medians.get(stock.get("BOARD_NAME")),
                                   eligible_finance, fifth)
                if outcome:
                    row["decision"] = outcome
    data["marketDate"] = result["asOf"]
    if result["asOf"] == data["cohort"][0]["date"] and "selection" not in data:
        data["selection"] = {key: result[key] for key in ("asOf", "universe", "financial", "matched", "selected")}
    data["snapshots"][result["asOf"]] = result
    temp = WATCH.with_suffix(".tmp")
    temp.write_text("const watchData = " + json.dumps(data, ensure_ascii=False, allow_nan=False) + ";\n", encoding="utf8")
    temp.replace(WATCH)
