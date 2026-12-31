// The model cannot introduce securities or source URLs. Each profile points to a filing.
const issuers = {
  byd: ['比亚迪', '002594', '新能源乘用车', '2026-03-28/1225045351.PDF'],
  robot: ['石头科技', '688169', '家庭清洁机器人', '2026-04-23/1225147552.PDF'],
  lift: ['上海机电', '600835', '电梯销售、更新与维保', '2026-03-21/1225021828.PDF'],
  rail: ['日月明', '300906', '轨道测量及检测设备', '2026-08-28/1225519016.PDF'],
  pipe: ['伟星新材', '002372', '排水排污管材', '2025-04-16/1223102793.PDF'],
  wind: ['金风科技', '002202', '风机制造与服务', 'enpage/002202_1.pdf'],
  power: ['龙源电力', '001289', '风电开发和运营', '2026-04-01/1225067210.PDF'],
  build: ['中国电建', '601669', '能源及基础设施工程承包', '2026-04-24/1225174689.PDF'],
  turbine: ['东方电气', '600875', '发电机组及配套设备', '2026-04-01/1225068291.PDF']
};

// Industry, market transmission, company hypotheses, evidence to track, downside, career.
const paths = {
  household: ['消费换新', '补贴降低到手价，短期可能让换购集中到活动期。若补贴结束后销量仍高于往年，才更支持需求扩张的判断。',
    [['byd','符合地方细则的车型若增加交付，可能提高产线利用率。'],['robot','合规机型若进入补贴渠道，可能带动国内零售量。']],
    '按月对照乘用车零售量、清洁机器人销量与成交均价，季报再看国内毛利率。','提前消费或厂家同步降价，可能让销量增加而利润停滞。','渠道运营、售后服务、机器人测试。先看当地经销商扩店和售后网点招聘。'],
  lift: ['设备更新 · 电梯', '公共资金能降低业主共同出资的门槛。项目进入地方清单后，招标、安装、验收依次带来业务机会。',
    [['lift','若拿到旧梯改造合同，可获得设备和安装收入，后续还有维保续约机会。']],
    '每月查当地招标台数、中标单价和品牌，半年报核对更新业务与应收账款。','整批资金覆盖多个行业。业主表决延迟、低价竞争或回款慢都会影响兑现。','旧梯勘察、安装调试、维保。对照本地中标单位和岗位所需作业资格。'],
  credit: ['贷款贴息', '贴息降低实际借款成本。只有原本犹豫的企业因此新增设备采购，才会扩大供应商的订单。',
    [],'查经办银行适用条件、设备贷款实际投放，再按季看制造业设备采购与资本开支。','已有贷款享受贴息也能节约成本，但新增采购可能有限。','企业融资服务、设备销售、项目申报。查看经办银行和设备商是否增设岗位。'],
  rail: ['轨道交通', '线路开通后，需求从施工逐渐转向日常检测与维护。单条线路对全国设备需求的影响取决于后续采购规模。',
    [['rail','轨道精测设备有维护场景，需等具体线路招标确认供应关系。']],
    '跟踪铁路局检测设备招标数量、维保周期和中标单价，再看企业服务收入。','既有设备可跨线复用，新增里程未必带来等比例采购。','轨道检测、仪器校准、现场服务。查铁路局及检测服务商岗位。'],
  award: ['轨道测量设备', '中标确认了采购对象。该包件对一家公司的影响比对整个铁路板块更直接。',
    [['rail','公告列明中标人为江西日月明测控科技股份有限公司。后续交付验收决定收入确认进度。']],
    '把包件金额与公司上年营收比较，继续查合同、验收时间及经营现金流。','包件范围有限，采购金额还要扣除生产、交付和服务成本。','仪器调试、精密测量和现场培训。可查中标方项目交付岗位。'],
  urban: ['市政管网', '改造工程可能拉动管材、施工和检测需求。材料清单与采购规格决定有哪些企业能参与。',
    [['pipe','若设计采用适配的塑料管材，供货商才有竞标空间。']],
    '查施工图材料表、管径和材质、采购米数及供货名单，后续跟踪付款节奏。','工程可能采用混凝土或金属管材，整包工程价也包含大量施工费用。','管线测绘、工程造价、施工管理。先看项目所在地和承包单位。'],
  wind: ['风电设备与运营', '新增风场从核准到采购有时间差。设备商先看招标，运营商要等并网售电。',
    [['wind','新增机组招标可能扩大竞标机会，实际份额取决于机型与报价。']],
    '逐月看风机招标容量、每千瓦价格和中标份额，投产后看利用小时与结算电价。','招标价格下滑可能抵消销量增长，弃风或接网延误会压低发电收益。','风资源评估、吊装调试、运行维护。建设期看工程岗，并网后看长期驻场岗。'],
  storage: ['抽水蓄能', '抽蓄机组投运能增加电网调节能力。设备订单通常在建设期签订，投产后更值得观察检修和服务。',
    [['turbine','同类机组的技改和检修可带来服务需求，需要查原设备厂商及维保合同。']],
    '跟踪可用率、抽发电量与检修计划，再查同类项目主机招标及服务收入。','投产时主设备可能已交付，后续维护也可能由业主自营。','继电保护、调度自动化、机组检修。看电站运维主体及轮班、驻场要求。'],
  solar: ['光伏电站', '电站投产后，新增价值主要来自发电和运维。组件采购通常已经完成。',
    [['build','电站建设与交付涉及工程结算，需核对承包主体及上市公司合并范围。']],
    '跟踪等效利用小时、限电率和结算电价，承包方另看竣工结算与回款。','并网容量不能保证实际消纳，电价走低会压缩运营收益。','电站巡检、逆变器维护、发电数据分析。可查业主的运维外包采购。'],
  water: ['水利工程', '大坝封顶后，后续渠道和灌区配套可能产生新标段，原承建方进入阶段结算。',
    [['build','水利施工与配套工程属于相关业务，需查具体标段由哪家法人承接。']],
    '查灌区配套招标、工程验收、支付比例和合同资产周转情况。','配套工程若延迟，灌溉效益和施工收款时间都可能后移。','水工设计、工程监理、灌区自动化。关注配套标段的技术要求。'],
  thermal: ['火电工程', '主体施工推进可能拉动辅机安装、环保改造和调试服务。主机合同通常签得更早。',
    [['turbine','发电设备商有交付及技术服务机会，先查主机供货清单。']],
    '查锅炉、汽轮机和发电机供应商、交付节点与试运行日期。','主设备可能早已定标，施工提速对本期新增订单影响有限。','热控、设备安装、环保调试。区分施工单位短期项目岗与电厂运行岗。'],
  overseas: ['海外工程', '工程进入交付阶段，影响集中在承包商结算、尾款和后续服务。当地售电收益通常归运营方。',
    [['build','海外工程承包具有业务关联，需核验签约法人、合同份额和结算币种。']],
    '跟踪验收证书、质保金释放时间、境外应收款及汇率变动。','客户付款延期、汇兑损失或追加施工成本都会影响利润。','国际商务、合同索赔、现场调试。重点查语言要求、驻外周期和轮休安排。'],
  other: ['项目跟踪', '目前线索不足以锁定具体供应商。先看参与条件、资金来源和后续招标范围。',[],
    '查正式批复、实际签约额、采购清单及中标主体。','项目推介或意向额度可能分批落地，实际投资规模存在变数。','项目尽调、投标管理、工程咨询。先查业主单位和项目地点。']
};

const assessment = row => research[row.project + '|' + row.url];

function profile(row) {
  const text = row.title + row.detail;
  if (row.project === '雄忻高铁雄保段-GZ02') return paths.award;
  if (row.project === '龙源电力-2026定增') return [
    '风电 · 股权融资', '募集资金补充项目资本金。项目投产前，新增股份可能先摊薄每股收益；投产后的发电利润决定能否抵消摊薄。',
    [['power','公告确认其完成融资。海南和宁夏两地共用一笔募集款，需跟踪各自投入进度。'], ...paths.wind[2]],
    '半年查募集资金使用进度、投产容量，季度对照发电量、平均电价和每股收益。',
    '建设延期、海上施工成本上升或电价下行，都会拉长回收期。', paths.wind[5]
  ];
  if (/境外|加蓬|毛里塔尼亚/.test(row.scope + text)) return paths.overseas;
  if (/贴息/.test(text)) return paths.credit;
  if (/首批设备更新|电梯/.test(row.title)) return paths.lift;
  if (row.project === '两新-2027' || row.project === '2027消费品换新首批' ||
      /新能源乘用车|清洁机器人/.test(text)) return paths.household;
  if (/推介/.test(row.stage)) return paths.other;
  if (/抽蓄|抽水蓄能/.test(text)) return paths.storage;
  if (/风电/.test(text)) {
    if (/投产|并网/.test(row.stage)) return [
      '风电 · 运行维护','并网后要核对已投运容量与规划容量。新增运维需求取决于服务合同，设备可能早已采购。',
      [['wind','同类机组存在维护需求，需查实际机型、整机厂与质保期限。']],
      '看剩余机组投运进度、利用小时和风机可利用率。','若质保期内由原厂服务，第三方新订单可能很少。',paths.wind[5]
    ];
    return paths.wind;
  }
  if (/光伏/.test(text)) return paths.solar;
  if (/水库|灌区/.test(text) && /封顶/.test(text)) return paths.water;
  if (/煤电|铜陵电厂/.test(text)) return paths.thermal;
  if (/高铁|轨道测量/.test(text)) return paths.rail;
  if (/排水/.test(text)) return paths.urban;
  if (/小区/.test(text)) return [paths.urban[0], '先查改造明细，才能区分电梯、管道或其他施工需求。', [], '查正式中标人、合同范围与工期。','候选报价可能变化，现有公示无法确认设备品牌。',paths.urban[5]];
  return paths.other;
}

function researchTerms(row) {
  const [industry,, companies,,, jobs] = profile(row);
  return [industry, jobs, ...companies.map(([key]) => issuers[key].slice(0,3).join(' '))].join(' ');
}

function renderResearch(note, row) {
  const [industry, thesis, companies, metrics, risk, jobs] = profile(row);
  const ai = assessment(row);
  note.append(element('strong',industry),element('p',thesis));
  if (ai && /^如果.{8,100}。$/.test(ai.hypothesis) && !/买入|卖出|股票|股价|必然|保证|[0-9]/.test(ai.hypothesis)) {
    note.append(element('small',ai.reviewed ? 'AI 推演 · 已复核，待数据验证' : 'AI 筛选的经营假设 · 待验证'),element('p',ai.hypothesis));
  } else {
    note.append(element('small', ai ? '已分析 · 以下为业务资料匹配' : '行业资料匹配 · AI 分析待更新'));
  }
  for (const [key, reason] of companies) {
    const [name, code, business, path] = issuers[key];
    const link = element('a',name + ' ' + code + ' ↗');
    Object.assign(link, {href:'https://static.cninfo.com.cn/finalpage/' + path, target:'_blank', rel:'noopener'});
    const block = element('div','','issuer');
    const level = key === 'power' ? '融资主体' : row.project === '雄忻高铁雄保段-GZ02' ? '已中标' : '业务相关 · 待核实';
    block.append(link, element('small',level), element('p',business + '。' + reason));
    addValuation(block, code);
    note.append(block);
  }
  if (!companies.length) note.append(element('p','目前缺少足够线索锁定具体 A 股公司。'));
  note.append(marketPanel(row));
  for (const [label, content] of [['后续看什么',metrics],['什么会削弱判断',risk],['择业线索',jobs]]) {
    note.append(element('strong',label),element('p',content));
  }
}

function renderOutlook(items) {
  const box = el('outlook');
  box.hidden = view !== 'invest' || !items.length;
  box.replaceChildren();
  if (box.hidden) return;
  const broad = items.filter(row => /政策发布|资金下达/.test(row.stage));
  const operating = items.filter(row => /投产|运营|并网/.test(row.stage));
  box.append(element('summary','市场概览与估值'));
  box.append(element('p','当前结果中有 ' + broad.length + ' 项政策或资金安排，' + operating.length + ' 项进入投产、并网或运营阶段。'));
  const signals = [];
  if (items.some(row => row.fund === '两新2027-首批消费品换新')) {
    signals.push('消费端看新能源车、清洁机器人。地方规则落地后，先看销量，再看折扣和渠道库存。若销量涨、均价跌，利润改善可能落空。');
  }
  if (items.some(row => row.fund === '两新2027-首批设备更新')) {
    signals.push('设备端看电梯等更新需求。地方招标量比全国资金总额更能说明某家厂商的订单机会。');
  }
  if (operating.length && items.some(row => row.stage === '融资完成' && row.field === '清洁能源')) {
    signals.push('能源端同时出现融资和投产。前者可跟踪未来采购，后者应看发电量与结算电价，两类信号兑现的时间不同。');
  }
  for (const signal of signals) box.append(element('p',signal,'signal'));
  box.append(element('p', broad.length
    ? '短期看政策力度是否超出预期。若相关板块相对沪深 300 走强，再看一到两个季度内销量、订单和利润能否同步改善。只有盈利改善扩展到多个行业，才更支持大盘受益的判断。'
    : '当前结果以项目进度为主，影响更集中在具体地区和企业。要推断全国景气度，还需对照同行订单和行业总量。'));
  watchlist(box,items);
  box.append(element('small','公司链接指向业务披露，项目参与情况以原始公告为准。'));
  const ready = items.filter(row => assessment(row)).length;
  box.append(element('small','已完成 AI 分析 ' + ready + ' / ' + items.length + ' 项 · 模型依据标题、金额及摘要推演，企业与岗位按业务资料匹配。'));
}
