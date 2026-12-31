const el = id => document.getElementById(id);
const records = ledger.records;
const week = el('week');
const stage = el('stage');
const query = el('query');
const iso = date => date.toISOString().slice(0, 10);
function shift(day, delta) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + delta);
  return iso(date);
}
function monday(day) {
  return shift(day, -(new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7);
}
function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}
const today = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit'
}).format(new Date());
const currentWeek = monday(today);
const weeks = [...new Set([currentWeek, ...records.map(row => monday(row.date))])].sort().reverse();
for (const start of weeks) {
  const label = (start === currentWeek ? '本周 · ' : '') + start + ' — ' + shift(start, 6).slice(5);
  week.add(new Option(label, start));
}
const checks = Object.entries(ledger.checks);
el('checked').textContent = checks.length ? '最近巡检 ' + checks.map(([,s]) => s.attempt).sort().at(-1) : '等待首次巡检';
for (const [name, state] of checks) {
  el('checks').append(element('p', name + ' · ' + state.status + ' · ' + state.attempt +
    (state.status !== '已检查' && state.success ? '（上次完成 ' + state.success + '）' : '')));
}
let field = '';
let view = location.hash === '#invest' ? 'invest' : location.hash === '#work' ? 'work' : 'all';
const views = document.querySelectorAll('[data-view]');
for (const button of views) {
  button.setAttribute('aria-pressed', String(button.dataset.view === view));
  button.onclick = () => {
    view = button.dataset.view;
    history.replaceState(null, '', '#' + view);
    for (const option of views) option.setAttribute('aria-pressed', String(option === button));
    render();
  };
}
const selectedRows = () => records.filter(row => monday(row.date) === week.value);

function relevant(row) {
  const subject = row.title + row.detail;
  if (view === 'life') return !row.scope.includes('境外') && /贴息|换新|住宅|电梯|小区|排水|灌区|高铁开通/.test(subject);
  
  return true;
}

function readerNote(row) {
  const topic = row.title + row.detail;
  if (row.stage === '计划披露') return ['关注项目落地时间的人', '目前披露的是计划。等正式开工、发行结果或投产公告，再确认实际进度。'];
  if (/排水管网/.test(row.title)) return ['附近居民和沿街经营者', '先查施工路段和交通导改通知，判断是否影响门店出入或通勤。页面列出的招标控制价是报价上限。'];
  if (/消费品|换新/.test(row.title)) return ['近期考虑购买新能源车或家庭清洁机器人的人', '买之前查所在城市的活动入口、品类、发票日期和补贴余额。全国资金下达后，各地开放申领的时间可能不同。'];
  if (/贴息/.test(topic)) return ['准备申请相关贷款的个人或经营者', '先问经办银行你的贷款用途、起息日期是否符合条件，再用贴息后的实际利息比较成本。'];
  if (/首批设备更新/.test(row.title)) return ['需要更新设备的单位、老旧电梯小区的业主', '这笔钱支持项目实施。关心自家电梯，可以向物业或街道查本小区是否进了当地清单，再看施工和分摊方案。'];
  if (row.stage === '融资完成') return ['关注这家企业或给项目供货的人', '募集完成说明建设资金有了来源。想判断谁能拿到订单，接着看设备招标、中标单位和合同金额。'];
  if (/候选/.test(row.stage)) return ['工程所在小区的居民和参与投标的企业', '名单说明评标已有结果。要确认谁来施工、合同值多少，下一份值得看的文件是正式中标公告。'];
  if (/中标/.test(row.stage)) return ['跟踪相关订单的供应商和当地居民', '先看标段和中标单位。居民可继续查开工及施工范围；供应商判断收入何时兑现，还要看交付验收和回款。'];
  if (/铁路|高铁/.test(topic) && /运营|通车/.test(row.stage)) return ['住在沿线或经常往返两地的人', '线路已可用于出行。用实际出发站和目的站查班次、票价与换乘时间，才能判断日常通勤能省多少时间。'];
  if (/境外/.test(row.scope)) return ['关注承建企业海外业务的人', '工程节点有助于判断交付进度。若想估算对公司的影响，还得找合同份额、结算条款和财报中的回款披露。'];
  if (/水库|灌区/.test(topic)) return ['灌区农户和下游居民', '工程有了实物进展。要知道哪片农田何时能用上水，接着看渠道配套、蓄水验收和供水范围。'];
  if (/投产|投运|并网|商业运行/.test(row.stage+row.title)) return ['关注当地供电或电力企业经营的人', '机组进入运行阶段后，可以跟踪发电量、利用小时和结算电价。这条公告本身没有给出居民电费调整信息。'];
  if (/推介/.test(row.stage)) return ['寻找项目的企业或服务商', '项目正在找合作方。先查参与方式、资金要求和报名期限，再跟踪实际签约及出资情况。'];
  if (/开工|核准|工程/.test(row.stage)) return ['项目当地居民和相关行业从业者', '核准、开工和投运各有时间点。想判断对工作或生活的影响，可关注具体标段、施工安排和预计投用日期。'];
  return ['工作、消费或居住地涉及该项目的人', '先用公告中的地点、对象和实施时间对照自己的情况。若三项都没关联，可以把它作为行业动态浏览。'];
}

function card(row) {
  const article = element('article', '', 'card');
  const meta = element('div', '', 'meta');
  meta.append(element('time', row.date), element('span', row.stage, 'tag'), element('span', row.scope + ' / ' + row.field));
  const bottom = element('div', '', 'bottom');
  const source = element('a', '原始公告 ↗');
  source.href = row.url;
  source.target = '_blank';
  source.rel = 'noopener';
  source.setAttribute('aria-label', row.title + '，查看原始公告');
  bottom.append(element('strong', row.amount), source);
  const [audience, takeaway] = readerNote(row);
  const conclusion = view === 'invest' ? profile(row)[1] : view === 'work' ? profile(row)[5] : takeaway;
  const excerpt = conclusion.match(/^[^。！？]+[。！？]?/)?.[0] || conclusion;
  article.append(meta, element('h3', row.title), element('p',excerpt,'disclosure-conclusion'), bottom);
  const expanded = element('details','','disclosure-details');
  expanded.append(element('summary',view === 'invest' ? '查看投资分析与行情' : '查看披露详情'),
    element('small',row.owner),element('p',row.detail));
  const note = element('section', '', 'reader-note');
  if (view === 'invest') {
    renderResearch(note, row);
  } else if (view === 'work') {
    note.append(element('strong','可以搜哪些岗位？'), element('p',profile(row)[5]));
    note.append(element('small','岗位方向依据项目阶段推断，实际招聘以企业发布为准。'));
  } else {
    note.append(element('strong','和我有什么关系？'), element('small',audience),element('p',takeaway));
  }
  expanded.append(note);
  const history = records.filter(item => item.project === row.project && item.date <= shift(week.value, 6))
    .sort((a,b) => a.date.localeCompare(b.date));
  if (history.length > 1 || history.some(item => item.links?.length)) {
    const details = element('details', '');
    details.append(element('summary', '项目进展与来源（' + history.length + ' 个节点）'));
    const amounts = new Map();
    for (const item of history) {
      const line = element('p', item.date + ' · ' + item.stage + ' · ' + item.title);
      if (item.fund) {
        const prior = amounts.get(item.fund);
        line.append(element('small', prior === item.amount ? '　沿用此前披露金额' :
          '　' + (prior ? '同一口径更新为 ' : '') + item.amount));
        amounts.set(item.fund, item.amount);
      }
      for (const [i, url] of [item.url, ...item.links || []].entries()) {
        const link = element('a', i ? ' 同步披露 ↗' : ' 原文 ↗');
        Object.assign(link, {href:url, target:'_blank', rel:'noopener'});
        line.append(link);
      }
      details.append(line);
      if (view === 'invest' && item !== row && assessment(item)) {
        details.append(element('p', '当期假设 · ' + assessment(item).hypothesis));
      }
      if (view === 'invest' && item !== row) details.append(marketPanel(item));
    }
    expanded.append(details);
  }
  article.append(expanded);
  return article;
}
function render() {
  const rows = selectedRows();
  const term = query.value.trim().toLowerCase();
  const matches = rows.filter(row =>
    relevant(row) && (!field || field === row.field) && (!stage.value || stage.value === row.stage) &&
    [row.title, row.owner, row.detail, row.field, row.scope, row.amount, researchTerms(row)].join(' ').toLowerCase().includes(term)
  ).sort((a,b) => b.date.localeCompare(a.date));
  const projects = new Map();
  for (const item of matches) {
    if (!projects.has(item.project)) projects.set(item.project, item);
  }
  el('count').textContent = projects.size + ' 个项目或专项 · ' + matches.length + ' 条披露';
  renderOutlook([...projects.values()]);
  el('feed').replaceChildren(...[...projects.values()].map(card));
  if (!matches.length) el('feed').append(element('p', rows.length ? '当前筛选没有匹配记录。' : '本周尚无已核对的记录，可切换周次查看往期。', 'empty'));
  const counts = new Map();
  for (const row of rows) counts.set(row.field, (counts.get(row.field) || 0) + 1);
  const fields = el('fields');
  fields.replaceChildren();
  for (const [name, n] of [...counts].sort((a,b) => b[1] - a[1])) {
    const button = element('button', name, 'field');
    button.setAttribute('aria-pressed', String(field === name));
    const bar = element('b', '');
    bar.style.width = n / rows.length * 100 + '%';
    button.append(element('span', String(n)), bar);
    button.onclick = () => { field = field === name ? '' : name; render();
      [...fields.children].find(item => item.textContent.startsWith(name))?.focus(); };
    fields.append(button);
  }
}
function changeWeek() {
  field = '';
  query.value = '';
  stage.replaceChildren(new Option('全部阶段', ''));
  for (const name of new Set(selectedRows().map(row => row.stage))) stage.add(new Option(name, name));
  render();
}
week.onchange = changeWeek;
stage.onchange = render;
query.oninput = render;
changeWeek();
