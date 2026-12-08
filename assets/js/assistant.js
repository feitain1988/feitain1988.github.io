/* ============================================================
 * 火星基地 · assistant.js
 * 基地助手(规则版 · 第一步):不接任何 AI 接口、不联网、
 * 不花钱 —— 预设问答 + 关键词匹配,直接读站内已有的实时
 * 模型回答,还能带访客去各个地方(MARS.goTo)。
 *   数据源(全部只读,与主控台同一批):
 *     时间   ← MARS.mt.state / fmtHMS / fmtHM / speed
 *     能源   ← MARS.energy(核电/太阳能/负载/SOC/馈线)
 *     水生保 ← MARS.lifeSupport(储水/回收/O₂/CO₂/应急氧/冰芯)
 *     环境   ← MARS.dustStorm + MARS.phobos + MARS.sunState
 *     通信   ← MARS.comm
 *     飞船   ← MARS.starshipState(货船状态机)+ 着陆场编制
 *     温室   ← MARS.greenhouseGrowth(土豆周期)
 *     影院   ← MARS.cinemaState.playing
 *     导航   ← MARS.POI + MARS.goTo
 * 入口:① 视角栏「🤖 助手」按钮 ② 关于卡 / 导览卡里的
 *   [data-assistant-open](document 委托,卡片是克隆出来的)。
 * 对话只存在内存里,不落盘、不上传;关掉面板即结束本次会话。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var layer = null;
  var msgsEl = null, inputEl = null;

  function f1(n) { return (n == null || !isFinite(n)) ? '—' : (+n).toFixed(1); }
  function f2(n) { return (n == null || !isFinite(n)) ? '—' : (+n).toFixed(2); }
  function f0(n) { return (n == null || !isFinite(n)) ? '—' : Math.round(n) + ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function seasonOf(ls) {
    if (ls < 90) return '北半球春季';
    if (ls < 180) return '北半球夏季';
    if (ls < 270) return '北半球秋季 · 沙尘季';
    return '北半球冬季 · 沙尘季';
  }
  function phaseOf(elev, ltst) {
    if (elev >= 6) return '白昼';
    if (elev >= -1) return ltst < 12 ? '日出时段' : '日落时段';
    if (elev >= -12) return '晨昏蒙影';
    return '夜晚';
  }
  var SHIP_LABEL = {
    fuel: '正靠泊在火星轨道空间站加注推进剂',
    depart: '刚离开火星轨道空间站,正驶向转移轨道入口',
    transit: '正在转移轨道上滑行,飞往金星',
    approach: '正在接近金星轨道空间站「晨星」,减速对接中',
    transfer: '已对接晨星站,正在转运集装箱',
    departV: '已离开晨星站,带着空箱返航',
    transitB: '正在返航转移轨道上滑行,飞回火星',
    approachD: '正在接近火星轨道空间站,准备靠泊'
  };

  /* ---------------- 导航地名表(关键词 → POI id) ----------------
   * id 必须与 config.js 的 MARS.POI 一致;keys 按长优先匹配,
   * 避免「能源区」被「能源」截胡、「备用着陆场」被「着陆场」截胡。 */
  var PLACES = [
    { id: 'energyzone', name: '能源区', keys: ['能源区'] },
    { id: 'pad2', name: '备用着陆场', keys: ['备用着陆场', '备用场'] },
    { id: 'starbase', name: '主着陆场 · 星舰基地', keys: ['主着陆场', '着陆场', '发射场', '星舰基地'] },
    { id: 'boosterstand', name: '助推器回收架', keys: ['助推器回收架', '助推器'] },
    { id: 'starship', name: '星舰', keys: ['星舰'] },
    { id: 'venus', name: '金星轨道空间站 · 晨星', keys: ['晨星站', '晨星', '金星站', '金星轨道站'] },
    { id: 'depot', name: '火星轨道空间站', keys: ['轨道空间站', '空间站', '火星站'] },
    { id: 'cargoship', name: '金星货船', keys: ['货船', '金星货船'] },
    { id: 'isru', name: '燃料工厂 · ISRU', keys: ['燃料工厂', 'isru', '萨巴蒂尔'] },
    { id: 'lifesupport', name: '生命支持舱', keys: ['生命支持舱', '生保舱', '生命支持', '生保'] },
    { id: 'watertanks', name: '储水罐区', keys: ['储水罐区', '储水罐', '水罐区'] },
    { id: 'waterworks', name: '融冰净化厂', keys: ['融冰净化厂', '净化厂', '水厂'] },
    { id: 'recovery', name: '水回收处理厂', keys: ['水回收', '回收厂', '回收处理厂'] },
    { id: 'drill', name: '水冰开采场', keys: ['水冰开采', '开采场', '钻井', '冰场'] },
    { id: 'reactor', name: '核电源站', keys: ['核电源站', '核电站', '反应堆', '核电'] },
    { id: 'substation', name: '变电/配电区', keys: ['变电', '配电', '变电站'] },
    { id: 'storage', name: '储能阵列', keys: ['储能阵列', '储能', '电池墙'] },
    { id: 'solar', name: '太阳能阵列', keys: ['太阳能阵列', '太阳能板', '光伏'] },
    { id: 'oxygen', name: '制氧站', keys: ['制氧站', '制氧'] },
    { id: 'antenna', name: '深空通信站', keys: ['通信站', '深空天线', '天线'] },
    { id: 'suitroom', name: '宇航服维护间', keys: ['宇航服维护间', '维护间', '气闸', '气阀', '宇航服'] },
    { id: 'shelter', name: '辐射避难所', keys: ['避难所', '辐射避难'] },
    { id: 'workshop', name: '维修车间', keys: ['维修车间', '车间', '制造舱', '3d打印', '3D打印'] },
    { id: 'lab', name: '科研实验室', keys: ['实验室', '科研'] },
    { id: 'gym', name: '低重力运动馆', keys: ['运动馆', '健身房', '体育馆', '健身'] },
    { id: 'dining', name: '餐厅', keys: ['餐厅', '食堂', '吃饭'] },
    { id: 'greenhouse', name: '温室', keys: ['温室', '种植区', '土豆田'] },
    { id: 'cinema', name: '影院', keys: ['影院', '电影院', '放映室'] },
    { id: 'library', name: '图书室', keys: ['图书室', '图书馆', '书架', '图书'] },
    { id: 'living', name: '居住区', keys: ['居住区', '客厅', '居住'] },
    { id: 'works', name: '工作台', keys: ['工作台', '作品'] },
    { id: 'bed', name: '床铺角', keys: ['床铺', '睡觉'] },
    { id: 'plaza', name: '中央枢纽', keys: ['中央枢纽', '枢纽', '大厅', '广场'] },
    { id: 'rover', name: 'Cybertruck', keys: ['cybertruck', '皮卡', '巡逻车'] },
    { id: 'ingenuity', name: '机智号展区', keys: ['机智号', '直升机'] }
  ];
  function findPlace(text) {
    var best = null, bestLen = 0;
    PLACES.forEach(function (p) {
      p.keys.forEach(function (k) {
        if (text.indexOf(k.toLowerCase()) >= 0 && k.length > bestLen) { best = p; bestLen = k.length; }
      });
    });
    return best;
  }
  function poiName(id) {
    if (MARS.POI) for (var i = 0; i < MARS.POI.length; i++) if (MARS.POI[i].id === id) return MARS.POI[i].name;
    return id;
  }

  /* ---------------- 回答生成(只读实时模型) ---------------- */
  function ansTime() {
    var st = MARS.mt && MARS.mt.state;
    if (!st) return '火星时钟还没启动,稍等一下再问我。';
    var spd = (MARS.mt.speed || 1);
    return '现在是火星当地 <b>' + MARS.mt.fmtHMS(st.ltst) + '</b>（LTST 基地当地真太阳时），' +
      'SOL ' + st.sol + '，火星协调时 MTC ' + MARS.mt.fmtHM(st.mtc) + '。' +
      '太阳黄经 Ls ' + Math.round(st.ls) + '°，' + seasonOf(st.ls) + '；' +
      '太阳高度 ' + (st.elevDeg >= 0 ? '+' : '') + Math.round(st.elevDeg) + '°，正处在' + phaseOf(st.elevDeg, st.ltst) + '。' +
      '时间流速 ×' + spd + (MARS.mt.openingBoost ? '（开场加速中）' : spd === 1 ? '，与真实火星同步——一个火星日是 24 小时 39 分' : '') + '。';
  }
  function ansEnergy() {
    var en = MARS.energy;
    if (!en) return '能源模型还没启动,稍等一下再问我。';
    var verdict = en.soc < 30 ? 'SOC 偏低,夜间和沙尘暴时段要留意负载。'
      : en.netKW < 0 ? '眼下在用储能放电补位,属于正常调峰。'
      : '供电宽裕,储能还在充电。';
    return '能源状态：核电 <b>' + f1(en.nuclearKW) + ' kW</b>（3 台 Kilopower 稳定输出）' +
      '＋太阳能 <b>' + f1(en.solarKW) + ' kW</b>，全站负载 ' + f1(en.loadKW) + ' kW，' +
      '净功率 <b>' + (en.netKW >= 0 ? '+' : '') + f1(en.netKW) + ' kW</b>。' +
      '储能 SOC <b>' + f0(en.soc) + '%</b>（约 ' + f0(en.soc / 100 * 220) + ' / 220 kWh）。' +
      (en.stormMode ? '当前是沙尘暴保底模式：太阳能受限,核电扛起主母线。' : '当前正常并网：核电打底＋太阳能补充。') + verdict;
  }
  function ansWater() {
    var ls = MARS.lifeSupport;
    if (!ls) return '水系统模型还没启动,稍等一下再问我。';
    return '储水位 <b>' + f0(ls.waterLevel) + '%</b>，约 ' + f1(ls.waterLevel / 100 * 48) + ' 吨（总储量 48 吨，够全基地约两周）。' +
      '水回收率 ' + f1(ls.recycle) + '%，冰芯库存 ' + f0(ls.iceKg) + ' kg——开采场钻冰、净化厂处理、回收厂循环,水账是正的。' +
      (ls.waterLevel < 30 ? '不过水位偏低了,我盯着呢。' : '');
  }
  function ansOxygen() {
    var ls = MARS.lifeSupport;
    if (!ls) return '生保模型还没启动,稍等一下再问我。';
    return '空气没问题：O₂ <b>' + f2(ls.o2) + '%</b>，CO₂ ' + f2(ls.co2) + '%（约 ' + f0(ls.co2 * 10000) + ' ppm），' +
      '应急氧储备 ' + f0(ls.o2Reserve) + '%——主制氧全停也能撑全员 72 小时。制氧站和生命支持舱互为备份,双保险。';
  }
  function ansDust() {
    var ds = MARS.dustStorm;
    if (!ds) return '环境监测还没启动,稍等一下再问我。';
    var pct = Math.round(ds.factor * 100);
    if (ds.factor > 0.6) return '⚠ <b>强沙尘暴进行中</b>（强度 ' + pct + '%）：太阳能已中断,基地靠核电保底；EVA 和无人机都回舱了,通信天线收拢避尘。这种天就别出舱了。';
    if (ds.factor > 0.35) return '🌪 <b>沙尘暴进行中</b>（强度 ' + pct + '%）：太阳能出力在下降,储能和核电正在补位,室内活动不受影响。';
    if (ds.factor > 0.05) return '有点局地扬沙（强度 ' + pct + '%），算不上沙尘暴，能见度还行，出舱活动照常。';
    return '没有沙尘暴，能见度良好。杰泽罗今天是个适合出舱的好天气。';
  }
  function ansPhobos() {
    var ph = MARS.phobos, st = MARS.mt && MARS.mt.state;
    if (!ph || !st) return '火卫一星历还没算出来,稍等一下再问我。';
    var rise = isFinite(ph.nextRiseLtst) ? MARS.mt.fmtHM(ph.nextRiseLtst) : '—';
    if (ph.elevDeg > 0) return '火卫一正在天上：高度 +' + Math.round(ph.elevDeg) + '°。它绕火星只要 7.65 小时，在地面看是<b>西升东落</b>，跟太阳正好反着来。下次升起 LTST ' + rise + '。';
    return '火卫一现在在地平线下（高度 ' + Math.round(ph.elevDeg) + '°），下次升起是 LTST <b>' + rise + '</b>。它升起很快，值得抬头看一眼——西升东落，约 4 小时横过整个天空。';
  }
  function ansSky() {
    var sk = MARS.skyState, st = MARS.mt && MARS.mt.state;
    if (!sk || !sk.earth || !st) return '星历还没算出来,稍等一下再问我。';
    var e = sk.earth;
    var bits = [];
    if (st.elevDeg > 3) bits.push('不过现在是白天（太阳高度 +' + Math.round(st.elevDeg) + '°），星星都看不见——打开星空模式点「跳到今晚」就能直接到夜里。');
    else if (e.el > 0) bits.push('现在就能看见：它在' + (e.el > 40 ? '高空' : '地平线以上 ' + Math.round(e.el) + '° 处') + '，亮度 ' + e.mag.toFixed(1) + ' 等，是天上最亮的星之一。');
    else bits.push('它现在在地平线下（' + Math.round(e.el) + '°），这会儿看不见，得等它' + (e.ew === '晨星' ? '在黎明前升起来' : '在日落后挂到西边天上') + '。');
    var others = [];
    sk.bodies.forEach(function (b) {
      if (b.kind === 'planet' && b.id !== 'earth' && b.el > 0) others.push(b.name + '（' + b.mag.toFixed(1) + ' 等）');
    });
    if (others.length) bits.push('同时在天上的行星还有：' + others.join('、') + '。');
    var ph = MARS.phobos;
    if (ph && ph.elevDeg > 0) bits.push('火卫一也正在天上（高度 +' + Math.round(ph.elevDeg) + '°），正以约 4 小时横过天空的速度往东跑。');
    return '从火星看，<b>地球是一颗亮蓝色的' + (e.ew || '晨星') + '</b>——它离太阳的角距永远不超过 47°，只在黎明或黄昏出现。' +
      '此刻它距火星 ' + (e.distKm >= 1e8 ? (e.distKm / 1e8).toFixed(2) + ' 亿' : Math.round(e.distKm / 1e4) + ' 万') + ' km，' +
      '无线电单程要走 ' + f1(e.lightMin) + ' 分钟。' + bits.join('') +
      '想抬头看真天，打开星空模式：行星和星座都按真实星历标出来，点名字就能看向它。';
  }
  function ansComm() {
    var cm = MARS.comm;
    if (!cm) return '通信状态还没建立,稍等一下再问我。';
    var mode = cm.mode === 'pass' ? cm.sat + ' 正在过境中继'
      : cm.mode === 'stow' ? '天线已收拢避尘，走低增益系统' : '直连地球深空网';
    return '通信链路：' + mode + '，信号强度 ' + f0(cm.strength * 100) + '%，' +
      (cm.tx ? '发射窗口开着，正在上行。' : '当前待机接收中。') +
      '下一颗轨道器过境 LTST ' + (MARS.mt ? MARS.mt.fmtHM(cm.nextLtst) : '—') + '。' +
      '提醒一句：信号到地球单程约 13 分钟，这是光速的锅，谁也改不了。';
  }
  function ansShip() {
    var ss = MARS.starshipState;
    var freighter = ss ? (SHIP_LABEL[ss.ship] || ss.ship) : '状态读取中';
    var cyc = ss ? ss.cycle : 0;
    return '先分清三处：<b>主着陆场</b>台座上停着星舰（上面级）单独待发，它的超重助推器立在西侧回收架上待命检修；' +
      '<b>备用着陆场</b>是整箭（助推器＋星舰）在台待命，和主用场互为备份。' +
      '跑火星↔金星航线的<b>货船</b>现在：' + freighter + '，已完成 ' + cyc + ' 个航次。想看哪艘，说一声我带你飞过去。';
  }
  function ansDepot() {
    var ss = MARS.starshipState;
    return '火星轨道空间站在真实的低火星轨道上运行：高度 <b>300 km</b>、速度 3.41 km/s、周期 113 分钟。' +
      '从地面看它只是一颗移动的亮点（就像在地球看国际空间站过境）；点它或让我带你去，可以看站体特写。' +
      '金星货船现在' + (ss ? (SHIP_LABEL[ss.ship] || '') : '在航线上') + '。';
  }
  function ansGreenhouse() {
    var gh = MARS.greenhouseGrowth;
    if (!gh) return '温室数据还没刷新,稍等一下再问我。';
    return '温室土豆正处在<b>' + esc(gh.stage) + '</b>阶段：45 Sol 一茬，现在是本茬第 ' + gh.dayInCycle + ' 天' +
      (gh.daysToHarvest > 0 ? '，离收成还有约 ' + gh.daysToHarvest + ' 天。' : '，正赶上收成，今晚加餐烤土豆。') +
      '四条栽培床土培水培交替，番茄和橘子树也在后区长着。';
  }
  function ansCinema() {
    var playing = MARS.cinemaState && MARS.cinemaState.playing;
    return playing
      ? '影院<b>正在放映中</b>——放映亭的光束亮着，3D 银幕上是放映画面。想换片子就去影院点银幕，在放映层里操作你的飞牛影视库。'
      : '影院现在待机，银幕上是海报屏。去影院点一下银幕或座椅，就能打开放映室，接入你的飞牛影视库选片放映。';
  }
  function ansOverview() {
    var en = MARS.energy, ls = MARS.lifeSupport, ds = MARS.dustStorm, cm = MARS.comm;
    var bits = [];
    if (en) bits.push('能源 SOC ' + f0(en.soc) + '%、净功率 ' + (en.netKW >= 0 ? '+' : '') + f1(en.netKW) + ' kW');
    if (ls) bits.push('储水 ' + f0(ls.waterLevel) + '%、O₂ ' + f2(ls.o2) + '%');
    if (ds) bits.push(ds.factor > 0.35 ? '沙尘暴进行中（' + Math.round(ds.factor * 100) + '%）' : '无沙尘暴');
    if (cm) bits.push('通信' + (cm.mode === 'pass' ? '由 ' + cm.sat + ' 过境中继' : cm.mode === 'stow' ? '天线收拢避尘' : '直连地球') + '、信号 ' + f0(cm.strength * 100) + '%');
    var alert = '';
    if (ds && ds.factor > 0.6) alert = ' 唯一要紧的是强沙尘暴——其余系统都在扛。';
    else if (en && en.soc < 30) alert = ' 留意一下储能 SOC 偏低。';
    else if (ls && ls.waterLevel < 30) alert = ' 留意一下储水位偏低。';
    else alert = ' 没有活动告警，全站正常。';
    return '基地整体状态一句话：' + bits.join('；') + '。' + alert + '想细看哪一项，直接问我，或者打开主控台看全量仪表盘。';
  }
  function ansCrew() {
    return '基地里常住的：<b>指挥官</b>（站长，和 ARIA 在枢纽全息台轮班迎宾）、基地女孩（居住区沙发上的追剧担当）、女队员（图书管理员）、' +
      'EVA 宇航员（穿宇航服在舱外全域巡逻）、ARIA 人形助手、BOOPER 家政机器人、阿铁厨师和小跑送餐机器人，还有士气官火星狗。' +
      '点任意一位，都能看卡片或进入它的第一视角。想了解站长本人，可以打开指挥官档案。';
  }
  function ansHelp() {
    return '我是规则版助手：不联网、不调 AI 接口，只读基地自己的实时数据回答。你可以这样问我——<br>' +
      '· 状态类：「现在几点？」「能源怎么样？」「水和氧气够吗？」「有沙尘暴吗？」「飞船在哪？」「通信怎么样？」「土豆长得怎么样？」「基地怎么样？」<br>' +
      '· 带路类：「带我去能源区」「去着陆场」「看看图书馆」——全基地几十个地点都认。<br>' +
      '· 观星类：「今晚能看到地球吗？」「星空怎么样？」——地球晨星、火卫一、行星位置都按真实星历现算，还能打开星空模式抬头看。<br>' +
      '· 闲聊类：「你是谁？」「指挥官是谁？」「基地里都有谁？」<br>' +
      '点下面的快捷问题也能直接问。';
  }

  /* ---------------- 意图匹配 ----------------
   * 顺序很重要:先带路(动词+地名),再具体状态,最后兜底。 */
  var GO_VERBS = ['带我去', '带我', '领我', '去', '前往', '参观', '看看', '瞧瞧', '飞到', '飞去', '跳到', '导览', '逛逛', '逛一下'];
  function replyFor(raw) {
    var text = (raw || '').trim();
    var low = text.toLowerCase();
    if (!text) return null;

    /* 带路:有动词 + 有地名 → 导航 */
    var place = findPlace(low);
    var hasGoVerb = GO_VERBS.some(function (v) { return low.indexOf(v) >= 0; });
    if (place && hasGoVerb) {
      return {
        html: '好，这就带你去<b>' + esc(place.name) + '</b>。镜头会平滑飞过去，到了之后拖动可以环绕看，滚轮/双指缩放。',
        actions: [{ type: 'goto', id: place.id, label: '📍 前往' + place.name }]
      };
    }
    /* 只报地名(短句) → 当作想去,给按钮确认 */
    if (place && text.length <= 8) {
      return {
        html: '你说的是<b>' + esc(place.name) + '</b>？点下面按钮我就带你飞过去；想问它状态的话，换个问法比如「' + esc(place.name) + '怎么样」。',
        actions: [{ type: 'goto', id: place.id, label: '📍 前往' + place.name }]
      };
    }

    if (/你好|您好|hello|hi\b|早上好|下午好|晚上好|在吗/.test(low)) {
      return { html: '你好，我是基地助手，Mayflower 的智能控制/向导。基地状态我都盯着呢——想知道什么，或者想去哪儿逛逛，直接跟我说。' };
    }
    if (/谢谢|多谢|thanks|thank/.test(low)) return { html: '不客气。增压正常，氧气充足，有事随时喊我。' };
    if (/再见|拜拜|bye/.test(low)) return { html: '再见，祝你在火星逛得开心。出舱记得穿好宇航服——这句是真提醒。' };
    if (/你是谁|你叫什么|介绍一下你自己|介绍你自己/.test(low)) {
      return { html: '我是<b>基地助手</b>，Mayflower 的智能控制/向导（规则版）：我不联网、不调任何 AI 接口，回答全部来自基地自己的实时模型——能源、水氧、火星时间、沙尘暴、通信、飞船航线，都是现算的真数据。我还能带你飞去基地任何地方。' };
    }
    if (/能做什么|能干什么|你会什么|有什么功能|帮助|help|菜单/.test(low)) return { html: ansHelp() };
    if (/指挥官是谁|站长是谁|站长|指挥官/.test(low) && !place) {
      return {
        html: '指挥官是 Mayflower 的站长，本站的建造者，和 ARIA 轮班在中央枢纽全息台迎宾。想看他的完整档案（项目、感兴趣、去哪找他），点下面按钮。',
        actions: [{ type: 'profile', label: '🪪 打开指挥官档案' }, { type: 'goto', id: 'plaza', label: '📍 去中央枢纽' }]
      };
    }
    if (/都有谁|居民|成员|谁在|介绍一下大家|基地里有谁/.test(low)) return { html: ansCrew() };

    if (/几点|时间|现在.*点|sol|火星日|日期|季节|太阳.*高|天亮|天黑|日出|日落/.test(low)) return { html: ansTime() };
    if (/基地怎么样|整体|状态|情况|汇报|一切正常|还好吗|运行/.test(low) && !/能源|水|氧/.test(low)) return { html: ansOverview(), actions: [{ type: 'mission', label: '🎛️ 打开主控台看全量数据' }] };
    if (/沙尘|天气|能见度|风暴|扬沙/.test(low)) return { html: ansDust(), actions: [{ type: 'goto', id: 'energyzone', label: '📍 去能源区看看影响' }] };
    if (/火卫|卫星.*升|月亮/.test(low)) return { html: ansPhobos(), actions: [{ type: 'sky', label: '🌌 打开星空模式' }] };
    if (/星空|夜空|星星|星座|晨星|昏星|观星|抬头|能看到地球|看见地球|看得到地球|地球.*(在哪|天上|位置|升)/.test(low)) {
      return { html: ansSky(), actions: [{ type: 'sky', label: '🌌 打开星空模式' }] };
    }
    if (/通信|信号|地球|联系|延迟|过境|天线/.test(low) && !hasGoVerb) return { html: ansComm(), actions: [{ type: 'goto', id: 'antenna', label: '📍 去深空通信站' }] };
    if (/飞船在哪|船在哪|星舰在哪|货船在哪|飞船|星舰|货船|着陆场.*状态|发射/.test(low) && !hasGoVerb) {
      return { html: ansShip(), actions: [{ type: 'goto', id: 'starbase', label: '📍 去主着陆场' }, { type: 'goto', id: 'cargoship', label: '📍 追金星货船' }] };
    }
    if (/空间站|轨道/.test(low) && !hasGoVerb) return { html: ansDepot(), actions: [{ type: 'goto', id: 'depot', label: '📍 看空间站特写' }] };
    if (/金星|晨星/.test(low) && !hasGoVerb) {
      return { html: '晨星站是金星轨道上的空间站，货船航线的终点。从基地地面看不见它（金星在天上只是一颗亮星），导览特写才能凑近看。' + ansShip(), actions: [{ type: 'goto', id: 'venus', label: '📍 看晨星站特写' }] };
    }
    if (/能源|电量|用电|供电|没电|断电|soc|核电|太阳能|发电|储能|负载/.test(low)) {
      return { html: ansEnergy(), actions: [{ type: 'goto', id: 'energyzone', label: '📍 去能源区' }, { type: 'mission', label: '🎛️ 主控台能源面板' }] };
    }
    if (/水/.test(low) && /氧|o2|空气|呼吸/.test(low)) {
      return { html: ansWater() + '<br>' + ansOxygen(), actions: [{ type: 'goto', id: 'watertanks', label: '📍 去储水罐区' }, { type: 'goto', id: 'lifesupport', label: '📍 去生命支持舱' }] };
    }
    if (/氧气|o2|氧|二氧化碳|co2|空气|呼吸|生保|生命支持/.test(low)) {
      return { html: ansOxygen(), actions: [{ type: 'goto', id: 'lifesupport', label: '📍 去生命支持舱' }] };
    }
    if (/水|储水|缺水|回收率|冰/.test(low)) {
      return { html: ansWater(), actions: [{ type: 'goto', id: 'watertanks', label: '📍 去储水罐区' }] };
    }
    if (/土豆|温室|植物|种|收成|番茄|橘子|吃/.test(low) && !hasGoVerb) {
      return { html: ansGreenhouse(), actions: [{ type: 'goto', id: 'greenhouse', label: '📍 去温室' }] };
    }
    if (/电影|影院|放映|看片|影视/.test(low) && !hasGoVerb) {
      return { html: ansCinema(), actions: [{ type: 'goto', id: 'cinema', label: '📍 去影院' }] };
    }
    if (/主控台|仪表盘|mission/.test(low)) {
      return { html: '主控台是全站状态的集中仪表盘：能源、水氧、环境、通信、星舰轨道、馈线负载和告警都在里面，每 0.5 秒刷新。', actions: [{ type: 'mission', label: '🎛️ 打开主控台' }] };
    }
    if (/档案|个人介绍|站长介绍/.test(low)) {
      return { html: '指挥官档案里有站长的介绍、项目和联系方式。', actions: [{ type: 'profile', label: '🪪 打开指挥官档案' }] };
    }
    if (/导览|参观|逛| tour|带我转转|转转|到处看看/.test(low)) {
      return {
        html: '没问题。基地一枢纽七功能区加一整片后勤带，你挑个地方，我直接带你飞过去：',
        actions: [
          { type: 'goto', id: 'plaza', label: '🏛️ 中央枢纽' }, { type: 'goto', id: 'living', label: '🛋️ 居住区' },
          { type: 'goto', id: 'library', label: '📚 图书室' }, { type: 'goto', id: 'cinema', label: '🎬 影院' },
          { type: 'goto', id: 'greenhouse', label: '🌱 温室' }, { type: 'goto', id: 'energyzone', label: '⚡ 能源区' },
          { type: 'goto', id: 'starbase', label: '🏗️ 主着陆场' }, { type: 'goto', id: 'depot', label: '🛰️ 轨道空间站' }
        ]
      };
    }
    /* 地名兜底:提到了地方但没匹配上面的状态问法 → 给状态+带路 */
    if (place) {
      return {
        html: '关于<b>' + esc(place.name) + '</b>，我可以带你过去实地看；它的实时状态大多能在主控台里查到。你想先去看看，还是先问我具体状态？',
        actions: [{ type: 'goto', id: place.id, label: '📍 前往' + place.name }, { type: 'mission', label: '🎛️ 打开主控台' }]
      };
    }
    return {
      html: '这个问题超出我的预设问答了——我是规则版助手，只会回答基地状态和带路这两类事，答不上来不会瞎编。你可以试试：「能源怎么样？」「现在几点？」「飞船在哪？」「带我去图书馆」，或者点下面的快捷问题。'
    };
  }

  /* ---------------- 对话 UI ---------------- */
  var QUICK = [
    '现在几点？', '能源怎么样？', '水和氧气够吗？', '基地怎么样？',
    '飞船在哪？', '有沙尘暴吗？', '通信怎么样？', '土豆长得怎么样？',
    '今晚能看到地球吗？', '带我去能源区', '带我去着陆场', '带我去图书馆', '带我参观一下', '你能做什么？'
  ];

  function buildLayer() {
    var d = document.createElement('div');
    d.className = 'ai-layer';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', '基地助手');
    var chips = QUICK.map(function (q) {
      return '<button type="button" class="ai-chip" data-ai-ask="' + esc(q) + '">' + esc(q) + '</button>';
    }).join('');
    d.innerHTML =
      '<div class="ai-bar">' +
        '<span class="ai-title">🤖 BASE ASSISTANT · 基地助手</span>' +
        '<span class="ai-bar-sub">规则版 · 读基地实时数据</span>' +
        '<button type="button" class="c-btn" data-ai-close>✕ 关闭</button>' +
      '</div>' +
      '<div class="ai-body">' +
        '<div class="ai-msgs" data-ai-msgs></div>' +
        '<div class="ai-quick" aria-label="快捷问题">' + chips + '</div>' +
        '<form class="ai-inputbar" data-ai-form>' +
          '<input type="text" data-ai-input maxlength="120" autocomplete="off" ' +
            'placeholder="问基地状态，或说「带我去能源区」…" aria-label="向基地助手提问">' +
          '<button type="submit" class="ai-send">发送</button>' +
        '</form>' +
      '</div>';
    d.addEventListener('click', function (e) {
      if (e.target.closest('[data-ai-close]')) { closeAssistant(); return; }
      var ask = e.target.closest('[data-ai-ask]');
      if (ask) { askQuestion(ask.getAttribute('data-ai-ask')); return; }
      var act = e.target.closest('[data-ai-act]');
      if (act) {
        var type = act.getAttribute('data-ai-act');
        var id = act.getAttribute('data-ai-id');
        closeAssistant();
        if (type === 'goto' && MARS.goTo) MARS.goTo(id);
        else if (type === 'mission' && MARS.openMissionControl) MARS.openMissionControl();
        else if (type === 'profile' && MARS.openProfile) MARS.openProfile();
        else if (type === 'sky' && MARS.enterSkyMode) MARS.enterSkyMode();
      }
    });
    d.querySelector('[data-ai-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var val = inputEl ? inputEl.value : '';
      if (inputEl) inputEl.value = '';
      askQuestion(val);
    });
    return d;
  }

  function scrollToEnd() {
    if (msgsEl) requestAnimationFrame(function () { msgsEl.scrollTop = msgsEl.scrollHeight; });
  }
  function addMsg(who, html, actions) {
    if (!msgsEl) return;
    var m = document.createElement('div');
    m.className = 'ai-msg ' + who;
    var bubble = document.createElement('div');
    bubble.className = 'ai-bubble';
    bubble.innerHTML = html;
    m.appendChild(bubble);
    if (actions && actions.length) {
      var row = document.createElement('div');
      row.className = 'ai-actions';
      actions.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ai-act';
        b.setAttribute('data-ai-act', a.type === 'goto' ? 'goto' : a.type);
        if (a.id) b.setAttribute('data-ai-id', a.id);
        b.textContent = a.label;
        row.appendChild(b);
      });
      m.appendChild(row);
    }
    msgsEl.appendChild(m);
    scrollToEnd();
  }
  function askQuestion(raw) {
    var text = (raw || '').trim();
    if (!text || !layer) return;
    addMsg('user', esc(text));
    var r = replyFor(text);
    if (!r) return;
    /* 轻微延迟,读起来像在查数据(数据本身是同步现读的) */
    setTimeout(function () { if (layer) addMsg('bot', r.html, r.actions); }, 180);
  }

  /* ---------------- 开 / 关 ---------------- */
  function openAssistant() {
    if (layer) return;
    if (!document.body.classList.contains('explore')) return;
    if (MARS.closeMissionControl) MARS.closeMissionControl();
    if (MARS.closeProfile) MARS.closeProfile();
    if (MARS.ui) {
      if (MARS.ui.cinemaLayer) MARS.ui.closeCinema();
      if (MARS.ui.closeCard) MARS.ui.closeCard();
      if (MARS.ui.hideEntityMenu) MARS.ui.hideEntityMenu();
    }
    layer = buildLayer();
    msgsEl = layer.querySelector('[data-ai-msgs]');
    inputEl = layer.querySelector('[data-ai-input]');
    document.body.appendChild(layer);
    document.body.classList.add('ai-on');
    requestAnimationFrame(function () { if (layer) layer.classList.add('on'); });
    /* 每次打开都是新建的对话层(关掉即结束会话,不落盘),
       所以每次都重新打招呼,不会出现重开后一片空白 */
    addMsg('bot', '你好，我是<b>基地助手</b> 👋 我盯着全站的实时数据：能源、水氧、火星时间、沙尘暴、通信和飞船航线都能问我；想去哪儿，说「带我去能源区」就行。下面有快捷问题，点一下就能问。');
    setTimeout(function () { if (inputEl) { try { inputEl.focus({ preventScroll: true }); } catch (e) { inputEl.focus(); } } }, 350);
  }
  function closeAssistant() {
    if (!layer) return;
    var l = layer;
    layer = null; msgsEl = null; inputEl = null;
    l.classList.remove('on');
    setTimeout(function () { l.remove(); }, 300);
    document.body.classList.remove('ai-on');
  }
  MARS.openAssistant = openAssistant;
  MARS.closeAssistant = closeAssistant;

  /* ---------------- 入口接线 ---------------- */
  var openBtn = document.getElementById('assistantOpenBtn');
  if (openBtn) openBtn.addEventListener('click', openAssistant);
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-assistant-open]') : null;
    if (b) openAssistant();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && layer) closeAssistant();
  });
})();
