const screenBox = document.getElementById('daily-screen');
const screenNode = (tag, content) => {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
};

function screenLink(href, label) {
  const link = screenNode('a',label);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

if (typeof dailyScreen === 'undefined' || !dailyScreen.asOf) {
  screenBox.append(screenNode('p','等待首批全 A 股数据。'));
} else {
  const ready = dailyScreen.stocks.filter(row => row.sessions >= 5);
  const pending = dailyScreen.stocks.filter(row => row.sessions < 5);
  const status = screenNode('p', ready.length ? ready.length + ' 条通过全部条件' : '今日暂无正式入选');
  status.className = 'screen-verdict';
  const facts = screenNode('p', dailyScreen.asOf + ' 收盘');
  facts.className = 'section-date';
  const totals = screenNode('dl','');
  totals.className = 'screen-totals';
  for (const [label,value] of [['覆盖沪深北 A 股',dailyScreen.universe],['通过估值与业绩',dailyScreen.financial],['仍在观察',pending.length]]) {
    const group = screenNode('div','');
    group.append(screenNode('dt',label),screenNode('dd',value.toLocaleString('zh-CN')));
    totals.append(group);
  }
  screenBox.append(status,facts,totals);
  if (market.checked > (dailyScreen.checked || dailyScreen.asOf) || dailyScreen.asOf < Object.keys(market.quotes['000300'].close).at(-1)) {
    screenBox.append(screenNode('p','筛选数据滞后，正在显示上次完成的结果。'));
  }
  if (dailyScreen.missing) screenBox.append(screenNode('p',dailyScreen.missing + ' 只匹配股缺少可对齐行情。'));
  const rules = document.createElement('details');
  rules.append(screenNode('summary','查看入选条件'),
    screenNode('p','近 60 日已下达且披露金额的公开资金，匹配公司财报中收入占比至少 5% 的产品。滚动市盈率为正、至多 30 倍且不高于同行中位数。最近披露期归母利润、每股经营现金流为正，累计营收和利润同比均增长。公告前 5 日及公告日前收盘至今，相对沪深 300 的涨幅均不超过 3 个百分点。公告后满 5 个交易日才可入选。按市盈率与同行中位数的比值排序。'),
    screenNode('p','政策资金为整批口径。产品匹配表示公司业务可能受到需求传导。价格筛选用于排除已经明显走强的样本。当前政策覆盖取决于公开公告及可识别的产品，财报和估值来自东方财富。'));
  screenBox.append(rules);
  for (const [title, group] of [['今日研究名单',ready],['等待公告后满 5 个交易日',pending]]) {
    if (!group.length) continue;
    screenBox.append(screenNode('h3',title));
    for (const row of group) {
      const card = document.createElement('details');
      card.className = 'screen-company';
      const summary = screenNode('summary','');
      const company = screenNode('span','');
      company.append(screenNode('strong',row.name),screenNode('small',row.code + ' · ' + row.segment));
      const metric = screenNode('span','');
      metric.className = 'screen-pe';
      metric.append(screenNode('strong',row.pe + ' 倍'),screenNode('small','滚动市盈率'));
      summary.append(company,metric);
      card.append(summary,
        screenNode('p','资金与业务｜' + row.disclosure + '，' + row.amount + '。' + row.segment +
          '占公司披露收入 ' + row.share + '%（' + row.segmentDate + '）。'),
        screenNode('p','估值｜滚动市盈率 ' + row.pe + ' 倍，' + row.industry + '中位数 ' + row.median + ' 倍。'),
        screenNode('p','业绩｜截至 ' + row.period + '，累计营收同比 +' + row.sales + '%，归母利润同比 +' +
          row.profit + '%，每股经营现金流 ' + row.cash + ' 元。'),
        screenNode('p','市场｜公告前 5 日超额 ' + signed(row.pre,'') + ' 个百分点。自公告日前收盘以来超额 ' +
          signed(row.gap,'') + ' 个百分点。公告日之后已有 ' + row.sessions + ' 个完整交易日。'),
        screenNode('p',/汽车|车载/.test(row.segment)
          ? '验证线索｜先看符合地方政策的车型终端销量，再看客户排产、该产品新订单与毛利率。补贴若只让订单提前，后续增量可能回落。'
          : '验证线索｜跟踪地方实施清单、采购或销售量，公司下一期相关业务收入和现金回款。'));
      const links = screenNode('p','');
      links.append(screenLink(row.url,'资金公告 ↗'),'　',
        screenLink('https://data.eastmoney.com/gzfx/detail/' + row.code + '.html','估值来源 ↗'),'　',
        screenLink('https://data.eastmoney.com/notices/stock/' + row.code + '.html','公司财报 ↗'));
      card.append(links);
      screenBox.append(card);
    }
  }
}

