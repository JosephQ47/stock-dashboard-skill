const benchmark = '000300';
const sessions = Object.keys(market.quotes[benchmark].close).sort();
const asOf = sessions.at(-1);
const sectors = {
  '516110':'汽车', '159996':'家电', '516960':'机械', '516970':'基建',
  '159745':'建材', '159611':'电力', '516160':'新能源', '516180':'光伏', '159662':'交运'
};
const proxies = {
  byd:'516110', robot:'159996', lift:'516960', rail:'516970', pipe:'159745',
  wind:'516160', power:'159611', build:'516970', turbine:'516960'
};

function sectorCodes(row) {
  const codes = new Set(profile(row)[2].map(([key]) => proxies[key]));
  if (/光伏/.test(row.title)) codes.add('516180');
  if (/发电|电站|电厂/.test(row.title)) codes.add('159611');
  if (/高铁开通/.test(row.title)) codes.add('159662');
  if (/基础设施|管网/.test(row.title)) codes.add('516970');
  return [...codes];
}

function move(code, start, end) {
  const prices = market.quotes[code]?.close;
  if (!prices?.[start] || !prices[end] || start === end) return null;
  return (prices[end] / prices[start] - 1) * 100;
}

function signed(value, suffix = '%') {
  if (value === null) return '—';
  return (value > 0 ? '+' : '') + value.toFixed(2) + suffix;
}

function companyCodes(row) {
  return profile(row)[2].map(([key]) => issuers[key][1]);
}

function quoteLink(code) {
  const name = code === benchmark ? '沪深300' : sectors[code] ? sectors[code] + 'ETF' :
    Object.values(issuers).find(([,ticker]) => ticker === code)[0];
  const link = element('a',name);
  const exchange = code.startsWith('6') || code.startsWith('5') || code === benchmark ? 'sh' : 'sz';
  link.href = 'https://quote.eastmoney.com/' + exchange + code + '.html';
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function addValuation(block, code) {
  const v = market.values[code];
  if (!v) {
    block.append(element('small','估值暂缺'));
    return;
  }
  const line = element('div','','valuation');
  const link = element('a', '估值 · ' + v.date + ' ↗');
  Object.assign(link, {href:'https://data.eastmoney.com/gzfx/detail/' + code + '.html',target:'_blank',rel:'noopener'});
  line.append(link);
  for (const [key,label] of [['pe','滚动市盈率'],['pb','市净率']]) {
    const rank = v[key+'Rank'];
    const value = v[key] ? v[key].toFixed(2) + ' 倍' : '无有效正值';
    line.append(element('div', label + ' ' + value + (rank == null ? '' : ' · 历史分位 ' + rank + '%')));
    if (rank != null) {
      const bar = element('meter','');
      bar.max = 100;
      bar.value = rank;
      bar.setAttribute('aria-label',label + '历史分位');
      line.append(bar);
    }
  }
  if (v.peRank != null && v.pbRank != null && Math.abs(v.peRank-v.pbRank)>45) {
    line.append(element('small','两项估值位置分歧较大，先核对利润波动、净资产收益率和一次性损益。'));
  }
  block.append(line);
}

function marketPanel(row) {
  const box = element('section','','reaction');
  const index = sessions.findLastIndex(day => day <= row.date);
  const start = sessions[index];
  const elapsed = sessions.length - index - 1;
  box.append(element('strong','公告前后 · 对比沪深 300'));
  if (index < 0 || row.date > asOf) {
    box.append(element('p',row.date > asOf ? '等待披露日收盘更新。' : '公告早于当前行情覆盖区间。'));
    return box;
  }
  const choose = element('select','');
  choose.setAttribute('aria-label','选择公告后的比较区间');
  for (const n of [0,1,5,20]) {
    const option = new Option(n ? '后 ' + n + ' 日' : '至最新',n);
    option.disabled = n > elapsed;
    choose.add(option);
  }
  const output = element('div','');
  const codes = [benchmark,...sectorCodes(row),...companyCodes(row)];
  function draw() {
    const days = Number(choose.value) || elapsed;
    const end = sessions[index+days];
    const base = move(benchmark,start,end);
    output.replaceChildren(element('small', start + ' 收盘 → ' + end + ' 收盘 · ' + days + ' 个交易日'));
    const table = element('table','');
    const header = table.createTHead().insertRow();
    for (const text of ['标的','此前5日','公告后','超额¹']) header.append(element('th',text));
    const body = table.createTBody();
    for (const code of codes) {
      const tr = body.insertRow();
      const name = tr.insertCell();
      name.append(quoteLink(code),element('small',code));
      const after = move(code,start,end);
      const excess = after === null || base === null || code === benchmark ? null : after-base;
      tr.insertCell().textContent = signed(move(code,sessions[index-5],start));
      tr.insertCell().textContent = signed(after);
      const gap = tr.insertCell();
      gap.textContent = signed(excess,'');
      if (excess !== null) gap.className = excess >= 0 ? 'ahead' : 'behind';
    }
    output.append(table,element('small','¹ 公告后涨幅减沪深 300 涨幅，单位为百分点。ETF 代表相近板块。'));
    if (!days) output.append(element('p','还没有公告后的完整交易日，暂缓判断。'));
    else if (days < 5) output.append(element('p','目前只能看初步反应。满 5 日后再看超额表现能否延续，满 20 日后对照订单或销量。'));
    else {
      for (const code of companyCodes(row)) {
        const change = move(code,start,end);
        if (change == null || base == null) continue;
        const firstWeek = move(code,start,sessions[index+5]);
        const early = firstWeek == null ? null : firstWeek - move(benchmark,start,sessions[index+5]);
        const view = change < base ? (early > 0 ? '早期超额已回吐，关注兑现进度。' : '尚未跑赢基准，需核实公司实际参与程度。') :
          '已跑赢基准，部分预期可能已反映，需验证盈利能否跟上。';
        const p = element('p','');
        p.append(quoteLink(code),' · ' + view);
        output.append(p);
      }
    }
  }
  choose.onchange = draw;
  box.append(choose,output);
  draw();
  return box;
}

function watchlist(box, items) {
  const codes = [...new Set(items.flatMap(companyCodes))];
  box.append(element('h3','估值与市场反应 · ' + asOf));
  const included = new Set(items.map(row => row.project));
  const events = selectedRows().filter(row => included.has(row.project) && row.date < asOf && companyCodes(row).length)
    .sort((a,b) => b.date.localeCompare(a.date));
  const seen = new Set();
  for (const event of events) {
    const start = sessions.findLast(day => day <= event.date);
    const base = move(benchmark,start,asOf);
    if (base == null) continue;
    for (const [key] of profile(event)[2]) {
      const code = issuers[key][1];
      if (seen.has(code) || !codes.includes(code)) continue;
      const stock = move(code,start,asOf);
      const sector = move(proxies[key],start,asOf);
      if (stock == null || sector == null) continue;
      seen.add(code);
      const line = element('p','','signal');
      const gap = stock - base;
      const breadth = sector - base;
      const reading = gap > 0 && breadth > 0 ? '个股和板块同步跑赢' :
        gap > 0 ? '个股走强，板块尚未跟上' : breadth > 0 ? '板块跑赢，个股落后' : '个股和板块均未跑赢';
      line.append(quoteLink(code),' · ' + start.slice(5) + ' 收盘以来，' + reading,
        element('small','相对沪深 300　个股 ' + signed(gap,'') + ' ｜ ' +
          sectors[proxies[key]] + 'ETF ' + signed(breadth,'') + ' 个百分点'));
      box.append(line);
    }
  }
  if (seen.size) box.append(element('small','每家公司取筛选项目中最近已有后续收盘的披露日。新公告尚未收盘时，以上表现只对应更早的消息。'));
  const candidates = codes.filter(code => market.values[code]?.date === asOf && market.values[code].peRank != null)
    .sort((a,b) => market.values[a].peRank-market.values[b].peRank);
  const low = candidates.filter(code => market.values[code].peRank <= 33.33);
  if (low.length) {
    const p = element('p','滚动市盈率处于自身近 750 个交易日较低三分之一的公司有 ');
    low.forEach((code,i) => {
      if (i) p.append('、');
      p.append(quoteLink(code),'（' + market.values[code].pe + ' 倍）');
    });
    p.append('。低分位也可能来自利润周期高点，先核对订单和现金流。');
    box.append(p);
  }
  box.append(element('small','行情取自腾讯或东方财富，股票及 ETF 使用前复权日线，沪深 300 为价格指数。以披露日收盘为起点，休市取上次收盘，此前 5 日含起点。盘中反应可能已计入起点。'));
  box.append(element('small','估值取东方财富最近 750 个交易日，分位为不高于当前值的有效正值占比。切换历史周仍展示最新估值。同期涨跌还受财报和市场风格影响。'));
  if (market.failures.length) box.append(element('p','本次更新不完整，已保留旧数据 · ' + market.failures.join('、')));
}
