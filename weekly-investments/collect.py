"""Collect newly disclosed domestic policy and project milestones from official lists."""
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin, urlsplit

import requests
from bs4 import BeautifulSoup
from requests.adapters import HTTPAdapter
from urllib3.util.retry import Retry
from publish import DOMAINS, PREFIX, STORE, publish

SITES = {
    "国家发展改革委": ["https://www.ndrc.gov.cn/xxgk/zcfb/tz/", "https://www.ndrc.gov.cn/xxgk/zcfb/pifu/", "https://www.ndrc.gov.cn/"],
    "财政部": ["https://www.mof.gov.cn/zhengwuxinxi/caizhengxinwen/", "https://www.mof.gov.cn/zhengwuxinxi/zhengcefabu/"],
    "国家能源集团": ["https://www.chnenergy.com.cn/", "https://www.chnenergy.com.cn/gjnyjtww/newCE0302/newlistcom.shtml"],
    "中国电建": ["https://www.powerchina.cn/index.html"],
}
STAGES = [
    ("候选人公示", "中标候选"), ("中标确定", "中标|成交结果"), ("全容量投产", "全容量投产"),
    ("首台投产", "首台.*投产"), ("投产运营", "投产|投运|通车|开通运营|并网"),
    ("工程开工", "开工|开建"), ("工程进展", "封顶|贯通|竣工|截流|验收"),
    ("融资完成", "定增|募集资金|融资成功"), ("项目核准", "核准|项目.*批复"),
    ("资金下达", "下达.*资金|下达.*预算|下达.*投资|资金.*下达"), ("项目推介", "推介.*项目"),
    ("政策发布", "贴息|以旧换新|设备更新|促内需|投资.*实施方案"),
]
ARTICLE = re.compile(r"/(?:t\d{8}_\w+|(?:art_)?[0-9a-f]{32})\.s?html?$", re.I)
DATE = re.compile(r"20\d\d[-/]\d\d[-/]\d\d")
AMOUNT = re.compile(r"(项目总投资|总投资|中标价|募集资金总额|募集资金)(?:为|约为|约|达)?\s*([\d,]+(?:\.\d+)?)\s*(亿元|万元|元)")
FIELDS = [("清洁能源","风电|光伏|抽水蓄能|水电站"),("铁路交通","铁路|高铁"),("水利建设","水库|灌区|水利"),("城市更新","管网|小区改造"),("设备与消费更新","设备更新|以旧换新|贴息"),("电力建设","电厂|机组|电网")]


def fetch(session, url):
    response = session.get(url, timeout=(8, 20))
    response.raise_for_status()
    try:
        html = response.content.decode("utf-8-sig")
    except UnicodeDecodeError:
        html = response.content.decode("gb18030")
    return BeautifulSoup(html, "html.parser")


def classify(title):
    if re.search(r"(拟|计划|预计|有望|将于).{0,12}(开工|投产|投运|并网|通车|定增|募集)|募资计划|定增预案", title):
        return "计划披露"
    if re.search("解读|答记者问|一图|评论|会议|拟中标|招标失败", title):
        return None
    return next((stage for stage, pattern in STAGES if re.search(pattern, title)), None)


def parse(page, url, name, rows, since, today):
    def meta(key):
        tag = page.find("meta", attrs={"name": key})
        return tag.get("content", "").strip() if tag else ""
    title = meta("ArticleTitle") or (page.title.get_text(strip=True) if page.title else "")
    stage = classify(title)
    if not stage:
        return None
    stamp = page.select_one(".newsc_part1 .tit")
    date_match = DATE.search(meta("PubDate") or (stamp.get_text() if stamp else ""))
    body = page.select_one(".article_con .TRS_Editor,.my_doccontent,.article-body,.newsc_part1 .tet,.TRS_Editor")
    if not date_match:
        raise ValueError("missing publication date")
    day = date_match[0].replace("/", "-")
    if not since <= day <= today:
        return None
    if not body:
        raise ValueError("missing article body")
    paragraphs = [p.get_text(" ", strip=True) for p in body.select("p")]
    intro = next((p for p in paragraphs if len(p)>24 and not p.endswith(("：",":"))), "")
    if not intro:
        raise ValueError("missing article text")
    text = title + " " + intro
    code = re.search(r"项目代码[：:]\s*([\d-]{16,})", body.get_text(" ", strip=True))
    aliases = set()
    for row in rows:
        project_key = row["project"]
        names = [project_key]
        if "-" in project_key:
            names.append(project_key.split("-")[-1])
        if any(len(alias) >= 5 and alias in text for alias in names):
            aliases.add(project_key)
    # Prefer a bounded project name. Keep distinct phases and lots separate.
    named = re.search(r"^(.{3,45}?(?:项目|工程|电站|风电场)(?:[一二三四]期|第[一二三四]标段)?)", title)
    project = named[1] if named else title
    if len(aliases) == 1 and not re.search(r"第?[一二三四五六七八九十0-9]+(?:标段|期|批)", title):
        project = next(iter(aliases))
    if code:
        project = code[1]
    field = next((f for f, p in FIELDS if re.search(p,text)), "其他投资")
    item = dict(date=day, project=project, event=title, stage=stage, title=title, field=field,
                owner=name+"（披露）", scope="部门披露" if name in ("财政部","国家发展改革委") else "央企披露",
                detail=intro[:145] + ("…" if len(intro)>145 else ""), amount="金额请查原文", url=url)
    figures = set(AMOUNT.findall(intro))
    if len(figures)==1:
        kind, number, unit = figures.pop()
        qualifier = "约" if re.search(kind + "约", intro) else ""
        kind = {"总投资": "项目总投资", "募集资金总额": "募集资金"}.get(kind, kind)
        item.update(amount=qualifier+number+" "+unit+" · "+kind, fund=project+"-"+kind)
    return item


def run():
    data = json.loads(STORE.read_text(encoding="utf8")[len(PREFIX):].rstrip().removesuffix(";"))
    now = datetime.now(timezone(timedelta(hours=8))).date()
    rows = data["records"].copy()
    known = {u for row in rows for u in [row["url"], *row.get("links", [])]}
    batch = dict(date=now.isoformat(), checks={}, records=[])
    with requests.Session() as session:
        session.headers["User-Agent"] = "Mozilla/5.0 (compatible; WeeklyInvestmentReader/1.0)"
        session.mount("https://", HTTPAdapter(max_retries=Retry(total=2,backoff_factor=0.5,status_forcelist=[429,502,503,504])))
        for name, urls in SITES.items():
            failures = completed = 0
            seen = set()
            last = data["checks"].get(name, {}).get("success")
            since = (datetime.fromisoformat(last).date()-timedelta(days=3) if last else now-timedelta(days=7)).isoformat()
            for url in urls:
                try:
                    page = fetch(session,url)
                    articles = {}
                    for a in page.select("a[href]"):
                        href = urljoin(url,a["href"]).replace("http://","https://",1).split("#")[0]
                        host = urlsplit(href).hostname or ""
                        if (host == DOMAINS[name] or host.endswith("."+DOMAINS[name])) and ARTICLE.search(urlsplit(href).path):
                            articles.setdefault(href,[]).append(a.get("title") or a.get_text(strip=True))
                    if not articles:
                        raise ValueError("no article links in list")
                    for href, labels in articles.items():
                        month = re.search(r"/(20\d{4})/", href)
                        if month and month[1] < since[:7].replace("-", ""):
                            continue
                        if href in known or href in seen or not any(classify(s) for s in labels):
                            continue
                        seen.add(href)
                        try:
                            item = parse(fetch(session,href), href, name, rows, since, now.isoformat())
                            if item:
                                rows.append(item)
                                batch["records"].append(item)
                        except (ValueError, requests.RequestException) as err:
                            print(name,href,type(err).__name__,file=sys.stderr)
                            failures += 1
                    completed += 1
                except (ValueError,requests.RequestException) as err:
                    print(name,url,str(err),file=sys.stderr)
                    failures += 1
            batch["checks"][name] = ("部分完成" if completed else "访问失败") if failures else "已检查"
    publish(batch)
    for name, status in batch["checks"].items():
        if status != "已检查":
            print(f"::warning::{name} {status}，已保留历史记录")
    print(batch["checks"], "新增候选", len(batch["records"]))


if __name__ == "__main__":
    run()
