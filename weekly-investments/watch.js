const watchBox = document.getElementById('watch-pool');
if (typeof watchData !== 'undefined') {
  const chooseDay = document.getElementById('watch-day');
  const rowsBox = document.getElementById('watch-results');
  const archive = document.getElementById('watch-archive');
  const list = watchData.cohort;
  const first = watchData.selection || watchData.snapshots[list[0].date];
  if (first?.matched != null) {
    const rules = document.getElementById('watch-selection-counts');
    rules.textContent = first.asOf + ' 首轮复核：' + first.universe.toLocaleString('zh-CN') +
      ' 只 A 股 → ' + first.financial + ' 只通过估值与业绩 → ' + first.matched +
      ' 只匹配资金支持的产品 → ' + first.selected + ' 只通过初始行情检查。';
    if (first.matched === first.selected) rules.append(' 这一步没有额外淘汰。');
  }
  const allDays = new Set(Object.keys(watchData.snapshots));
  for (const row of list) {
    for (const day of Object.keys(row.history || {})) allDays.add(day);
  }
  const days = [...allDays].sort().reverse();
  for (const day of days) chooseDay.add(new Option(day + (day === days[0] ? ' · 最新' : ''), day));
  const format = value => (value > 0 ? '+' : '') + value.toFixed(2);
  const status = (row, day) => row.decision?.date <= day ? row.decision.status :
    (row.history?.[day] ? '观察中' : '待补行情');

  function displayWatch() {
    const day = chooseDay.value;
    for (const canvas of rowsBox.querySelectorAll('canvas')) watchChartResize.unobserve(canvas);
    rowsBox.replaceChildren();
    for (const row of list) {
      const info = row.history?.[day];
      const label = status(row, day);
      const card = document.createElement('details');
      card.className = 'watch-company';
      const summary = screenNode('summary', '');
      const identity = screenNode('span', '');
      identity.append(screenNode('strong',row.name), screenNode('small',row.code + ' · ' + label));
      const value = screenNode('span', '');
      value.className = 'watch-return';
      value.append(screenNode('strong',info ? format(info.excess) : '—'), screenNode('small','超额 · 百分点'));
      summary.append(identity,value);
      card.append(summary);
      const benchmarkDays = Object.keys(market.quotes['000300'].close).filter(d => row.date < d && d <= day).length;
      card.append(screenNode('p', '公告后已过 ' + benchmarkDays + ' 个交易日' + (benchmarkDays >= 5 && label !== '正式入选' && label !== '淘汰'
        ? ' · 到期，等待完整数据判定' : '')));
      if (info) card.append(screenNode('p','自公告日前收盘起，个股 ' + format(info.stock) + '%，沪深 300 ' +
        format(info.index) + '%，超额 ' + format(info.excess) + ' 个百分点。'));
      card.addEventListener('toggle', () => {
        if (!card.open || card.querySelector('figure')) return;
        const chart = watchChart(row, day);
        summary.after(chart);
        const canvas = chart.querySelector('canvas');
        if (canvas) watchChartResize.observe(canvas);
      });
      card.append(screenNode('p','首批观察依据｜' + row.segment + '占披露收入 ' + row.share +
        '%。当时滚动 PE ' + row.pe + ' 倍，同行中位数 ' + row.median +
        ' 倍。营收同比 +' + row.sales + '%，归母利润同比 +' + row.profit +
        '%，每股经营现金流 ' + row.cash + ' 元。'));
      if (row.decision?.date <= day) {
        const reasons = document.createElement('ul');
        for (const reason of row.decision.reasons) reasons.append(screenNode('li',reason));
        card.append(screenNode('p','第 5 个交易日判定 · ' + row.decision.date), reasons);
      }
      card.append(screenLink(row.url,'资金公告 ↗'));
      rowsBox.append(card);
    }
    archive.replaceChildren();
    const snapshot = watchData.snapshots[day];
    if (!snapshot) {
      archive.append(screenNode('p','该日只有观察池行情，暂无归档的全市场筛选。'));
      return;
    }
    archive.append(screenNode('p',day + ' 收盘 · ' + snapshot.universe.toLocaleString('zh-CN') +
      ' 只沪深北 A 股 · ' + snapshot.financial + ' 只通过估值与业绩门槛'));
    if (!snapshot.stocks.length) archive.append(screenNode('p','该日没有符合条件的候选。'));
    for (const row of snapshot.stocks) {
      const card = document.createElement('details');
      card.className = 'screen-company';
      card.append(screenNode('summary',row.name + ' ' + row.code + ' · ' +
        (row.sessions >= 5 ? '通过当日筛选' : '当日仍在观察')),
        screenNode('p', row.segment + '占披露收入 ' + row.share + '%。滚动 PE ' + row.pe +
          ' 倍，同行中位数 ' + row.median + ' 倍。营收同比 +' + row.sales + '%，归母利润同比 +' + row.profit + '%。'),
        screenNode('p','当日累计超额 ' + format(row.gap) + ' 个百分点。'),
        screenLink(row.url,'资金公告 ↗'));
      archive.append(card);
    }
  }
  chooseDay.onchange = displayWatch;
  displayWatch();
} else {
  watchBox.append(screenNode('p','观察池数据暂未加载，请刷新页面。'));
}
