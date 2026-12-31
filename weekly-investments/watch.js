const watchBox = document.getElementById('watch-pool');

function showMarketBrief() {
  const closes = Object.entries(market.quotes['000300'].close).sort(([a],[b]) => a.localeCompare(b)).slice(-21);
  if (closes.length < 2) return;
  const brief = document.getElementById('market-brief');
  const canvas = document.getElementById('brief-trend');
  const date = document.getElementById('brief-date');
  const [day, close] = closes.at(-1);
  const values = closes.map(([,value]) => value);
  const change = 100 * (close / values[0] - 1);
  document.getElementById('brief-close').textContent = close.toLocaleString('zh-CN',
    {minimumFractionDigits:2,maximumFractionDigits:2});
  date.textContent = day + ' 收盘';
  date.dateTime = day;
  document.getElementById('brief-window').textContent = '近 ' + (closes.length-1) +
    ' 个交易日 ' + (change > 0 ? '+' : '') + change.toFixed(2) + '%';
  brief.hidden = false;
  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 3);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    const context = canvas.getContext('2d');
    context.scale(ratio, ratio);
    const min = Math.min(...values);
    const range = Math.max(...values) - min || 1;
    const points = values.map((value,index) => [3+(width-6)*index/(values.length-1),
      6+(height-12)*(1-(value-min)/range)]);
    const gradient = context.createLinearGradient(0,0,0,height);
    const accent = getComputedStyle(brief).getPropertyValue('--accent').trim();
    gradient.addColorStop(0,accent + '38');
    gradient.addColorStop(1,'rgba(89, 155, 249, 0)');
    context.beginPath();
    points.forEach(([x,y],index) => index ? context.lineTo(x,y) : context.moveTo(x,y));
    context.lineTo(points.at(-1)[0],height);
    context.lineTo(points[0][0],height);
    context.fillStyle = gradient;
    context.fill();
    context.beginPath();
    points.forEach(([x,y],index) => index ? context.lineTo(x,y) : context.moveTo(x,y));
    context.strokeStyle = accent;
    context.lineWidth = 2;
    context.stroke();
    context.beginPath();
    context.arc(...points.at(-1),3,0,Math.PI*2);
    context.fillStyle = accent;
    context.fill();
  }
  const observer = new ResizeObserver(draw);
  observer.observe(canvas);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', draw);
}
showMarketBrief();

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
