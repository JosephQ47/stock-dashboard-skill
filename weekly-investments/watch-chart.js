function watchChart(row, through) {
  const figure = document.createElement('figure');
  figure.className = 'watch-chart';
  const calendar = Object.keys(market.quotes['000300'].close).sort();
  const baseline = row.baseline || calendar.findLast(day => day < row.date);
  if (!baseline) return figure;
  const days = [...new Set([baseline, ...calendar, ...Object.keys(row.history || {})])]
    .filter(day => baseline <= day && day <= through).sort();
  const observations = days.map(day => day === baseline ? {stock:0,index:0} : row.history?.[day]);
  const values = observations.flatMap(point => point ? [point.stock, point.index] : []);
  const extent = Math.max(1, ...values.map(Math.abs));
  const limit = Math.ceil(extent);
  const fifth = row.decision?.date || days.filter(day => day > row.date)[4];
  const mark = days.indexOf(fifth);
  const outcome = row.decision?.date <= through ? row.decision.status : '待判定';
  const caption = screenNode('figcaption','累计涨跌对比');
  const legend = screenNode('p','');
  legend.className = 'watch-chart-legend';
  legend.append(screenNode('span',row.name),screenNode('span','沪深 300'));
  const canvas = document.createElement('canvas');
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label', row.name + '与沪深 300 的累计涨跌折线图，可用下方日期选择查看数值');
  const label = screenNode('label','查看交易日 ');
  const select = document.createElement('select');
  days.forEach((day,i) => select.add(new Option(day + (i === mark ? ' · 第 5 日' : ''),i)));
  select.selectedIndex = days.length-1;
  label.append(select);
  const output = screenNode('output','');
  output.className = 'chart-reading';
  output.setAttribute('aria-live','polite');
  const stocksValue = screenNode('strong','');
  const indexValue = screenNode('strong','');
  const stockMetric = screenNode('span','');
  const indexMetric = screenNode('span','');
  stockMetric.append(screenNode('small',row.name),stocksValue);
  indexMetric.append(screenNode('small','沪深 300'),indexValue);
  output.append(stockMetric,indexMetric);
  const display = value => (value > 0 ? '+' : '') + value.toFixed(2) + '%';
  figure.append(caption, output, legend, canvas);
  if (mark >= 0) figure.append(screenNode('p',fifth + ' · 第 5 个交易日 · ' + outcome));
  figure.append(label,screenNode('small','公告前一交易日收盘为 0%'));

  function draw() {
    if (!canvas.clientWidth) return;
    const width = canvas.clientWidth;
    const height = 170;
    const scale = Math.min(devicePixelRatio || 1, 3);
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);
    const style = getComputedStyle(figure);
    const color = key => style.getPropertyValue(key).trim();
    const x = i => 38 + (width-52)*i/Math.max(1, days.length-1);
    const y = v => 12 + (limit-v)*130/(2*limit);
    function line(x1,y1,x2,y2) {
      ctx.beginPath();
      ctx.moveTo(x1,y1);
      ctx.lineTo(x2,y2);
      ctx.stroke();
    }
    ctx.font = '11px system-ui';
    ctx.fillStyle = color('--muted');
    ctx.strokeStyle = color('--line');
    for (const level of [limit,0,-limit]) {
      line(x(0),y(level),width-14,y(level));
      ctx.fillText(level+'%',0,y(level)+4,35);
    }
    ctx.fillText(baseline.slice(5),x(0),160);
    ctx.textAlign = 'right';
    ctx.fillText(through.slice(5),width-14,160);
    if (mark >= 0) {
      ctx.strokeStyle = color('--chart-mark');
      ctx.setLineDash([3,3]);
      line(x(mark),12,x(mark),142);
      ctx.setLineDash([]);
      ctx.textAlign = x(mark) > width-60 ? 'right' : 'left';
      ctx.fillStyle = color('--chart-mark');
      ctx.fillText('第 5 日',x(mark)+(x(mark)>width-60?-4:4),23);
    }
    for (const [key, token, dash] of [['index','--chart-index',[5,4]],['stock','--accent',[]]]) {
      ctx.strokeStyle = ctx.fillStyle = color(token);
      ctx.lineWidth = 2;
      ctx.setLineDash(dash);
      ctx.beginPath();
      observations.forEach((p,i) => {
        if (!p) return;
        if (i && observations[i-1]) ctx.lineTo(x(i),y(p[key]));
        else ctx.moveTo(x(i),y(p[key]));
      });
      ctx.stroke();
      for (const i of new Set([Number(select.value),mark])) {
        if (!observations[i]) continue;
        ctx.beginPath();
        ctx.arc(x(i),y(observations[i][key]),3.5,0,2*Math.PI);
        ctx.fill();
      }
    }
  }
  function inspect() {
    const p = observations[select.value];
    stocksValue.textContent = p ? display(p.stock) : '暂无数据';
    indexValue.textContent = p ? display(p.index) : '暂无数据';
    draw();
  }
  select.onchange = inspect;
  // Draw on opening and on the next layout pass after a width change.
  canvas.redraw = draw;
  inspect();
  return figure;
}

const watchChartResize = new ResizeObserver(entries => {
  for (const {target} of entries) {
    if (target.isConnected) target.redraw();
    else watchChartResize.unobserve(target);
  }
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  document.querySelectorAll('.watch-chart canvas').forEach(canvas => canvas.redraw());
});
