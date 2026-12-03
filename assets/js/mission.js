/* ============================================================
 * 火星基地 · mission.js
 * Mission Control 任务控制中心:全屏仪表盘,把全站已经在算的
 * 实时状态集中到一处展示 —— 不新造任何数据:
 *   能源      ← MARS.energy(base.js 能源模型:核电/太阳能/负载/SOC/馈线)
 *   水与生保  ← MARS.lifeSupport(base.js 生保模型:储水/回收/O₂/CO₂/应急氧/冰芯)
 *   火星时间  ← MARS.mt.state(Mars24 引擎:LTST/SOL/MTC/Ls/太阳)
 *   环境      ← MARS.dustStorm(mars.js 沙尘暴)+ MARS.phobos(火卫一星历)
 *   通信      ← MARS.comm(base.js 深空通信站实时导出)
 *   星舰/轨道 ← MARS.starshipState(starship.js 货船状态机)+ 着陆场静态编制
 *   告警      ← 由以上实时值按阈值派生(沙尘暴/SOC/储水/通信收拢)
 * 入口:① 视角栏「🎛️ 主控台」按钮 ② 枢纽两块壁挂信息屏(点击,
 *   dome.js 打了 station='mission',ui.js 拦截后调到这里)
 *   ③ 导览卡 / 关于卡里的 [data-mc-open] 按钮。
 * 快捷操作:点任意按钮先关仪表盘,再 MARS.goTo 飞过去;时间流速
 *   按钮直接转点时钟面板的 #mcSpeed(同一状态源,不另存一份)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var layer = null;      // 仪表盘 DOM(打开时创建,关闭时移除)
  var timer = null;      // 刷新定时器
  var v = {};            // data-v 值节点缓存

  function f1(n) { return (n == null || !isFinite(n)) ? '—' : n.toFixed(1); }
  function f2(n) { return (n == null || !isFinite(n)) ? '—' : n.toFixed(2); }
  function f0(n) { return (n == null || !isFinite(n)) ? '—' : Math.round(n) + ''; }
  function sgn(n) { return (n >= 0 ? '+' : '') + f1(n); }

  /* Ls → 北半球季节(杰泽罗 18.4°N) */
  function seasonOf(ls) {
    if (ls < 90) return '北半球春季';
    if (ls < 180) return '北半球夏季';
    if (ls < 270) return '北半球秋季 · 沙尘季';
    return '北半球冬季 · 沙尘季';
  }
  /* 太阳时段(与时钟面板 phaseOf 同口径的简化版) */
  function phaseOf(elev, ltst) {
    if (elev >= 6) return '白昼';
    if (elev >= -1) return ltst < 12 ? '日出' : '日落';
    if (elev >= -12) return '晨昏蒙影';
    return '夜晚';
  }
  /* 金星货船状态机 → 中文(状态名与 starship.js 的 setShip 一一对应) */
  var SHIP_LABEL = {
    fuel: '靠泊火星轨道空间站 · 加注推进剂',
    depart: '离站出发 · 驶向转移轨道入口',
    transit: '转移轨道滑行 → 金星',
    approach: '接近晨星站 · 减速对接中',
    transfer: '已对接晨星站 · 集装箱转运中',
    departV: '离开晨星站 · 空箱返航',
    transitB: '返航转移轨道滑行 → 火星',
    approachD: '接近火星轨道空间站 · 准备靠泊'
  };

  /* ---------------- DOM 构建 ---------------- */
  function row(label, key, unit) {
    return '<div class="mc-row"><span class="mc-k">' + label + '</span>' +
      '<span class="mc-val"><b data-v="' + key + '">—</b>' +
      (unit ? '<i>' + unit + '</i>' : '') + '</span></div>';
  }
  function panel(cls, icon, title, en, inner) {
    return '<section class="mc-panel ' + (cls || '') + '"><h3>' +
      '<span aria-hidden="true">' + icon + '</span> ' + title +
      '<em>' + en + '</em></h3>' + inner + '</section>';
  }
  function buildLayer() {
    var d = document.createElement('div');
    d.className = 'mc-layer';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', 'Mission Control 任务控制中心');
    var actions =
      '<button type="button" class="mc-act" data-mc-goto="energyzone">⚡ 能源区</button>' +
      '<button type="button" class="mc-act" data-mc-goto="solar">☀️ 太阳能阵列</button>' +
      '<button type="button" class="mc-act" data-mc-goto="reactor">⚛️ 核电站</button>' +
      '<button type="button" class="mc-act" data-mc-goto="watertanks">🛢️ 储水罐区</button>' +
      '<button type="button" class="mc-act" data-mc-goto="lifesupport">🫁 生命支持舱</button>' +
      '<button type="button" class="mc-act" data-mc-goto="starbase">🏗️ 主着陆场</button>' +
      '<button type="button" class="mc-act" data-mc-goto="depot">🛰️ 火星轨道空间站</button>' +
      '<button type="button" class="mc-act" data-mc-goto="cargoship">🚀 金星货船</button>' +
      '<button type="button" class="mc-act" data-mc-goto="venus">🪐 晨星站</button>' +
      '<button type="button" class="mc-act" data-mc-goto="cinema">🎬 影院</button>' +
      '<button type="button" class="mc-act" data-mc-act="speed">⏱ 切换时间流速</button>';
    d.innerHTML =
      '<div class="mc-bar">' +
        '<span class="mc-title">🎛️ MISSION CONTROL · 任务控制中心</span>' +
        '<span class="mc-bar-clock"><b data-v="barLtst">--:--:--</b><i>LTST</i>' +
        '<b data-v="barSol">SOL —</b></span>' +
        '<button type="button" class="c-btn" data-mc-close>✕ 关闭</button>' +
      '</div>' +
      '<div class="mc-body">' +
        '<div class="mc-alerts" data-v="alerts"></div>' +
        '<div class="mc-grid">' +
          panel('mc-p-time', '🕐', '火星时间', 'MARS TIME',
            '<div class="mc-big"><b data-v="ltst">--:--:--</b><i>LTST · 基地当地真太阳时</i></div>' +
            row('火星日', 'sol', '') + row('火星协调时 MTC', 'mtc', '') +
            row('太阳黄经 Ls', 'ls', '') + row('季节', 'season', '') +
            row('太阳高度', 'sunEl', '') + row('时段', 'phase', '') +
            row('时间流速', 'speed', '')) +
          panel('mc-p-energy', '⚡', '能源', 'POWER',
            row('核电 Kilopower ×3', 'nuclear', 'kW') +
            row('太阳能阵列', 'solar', 'kW') +
            row('全站负载', 'load', 'kW') +
            row('净功率', 'net', 'kW') +
            '<div class="mc-bar-row"><span class="mc-k">储能 SOC</span>' +
              '<span class="mc-meter"><span class="mc-meter-fill" data-v="socFill"></span></span>' +
              '<span class="mc-val"><b data-v="soc">—</b><i>%</i></span></div>' +
            row('储能余量(220 kWh)', 'socKwh', 'kWh') +
            row('供电模式', 'powMode', '')) +
          panel('', '💧', '水与生命支持', 'WATER & LIFE SUPPORT',
            '<div class="mc-bar-row"><span class="mc-k">储水位</span>' +
              '<span class="mc-meter mc-meter-water"><span class="mc-meter-fill" data-v="waterFill"></span></span>' +
              '<span class="mc-val"><b data-v="water">—</b><i>%</i></span></div>' +
            row('储水量(总 48 t)', 'waterT', 't') +
            row('水回收率', 'recycle', '%') +
            row('氧气 O₂', 'o2', '%') +
            row('二氧化碳 CO₂', 'co2', '') +
            row('应急氧储备', 'o2res', '%') +
            row('冰芯库存', 'ice', 'kg')) +
          panel('', '🌪️', '环境', 'ENVIRONMENT',
            row('沙尘暴强度', 'storm', '') +
            row('太阳高度 / 方位', 'sunPos', '') +
            row('火卫一高度', 'phobosEl', '') +
            row('火卫一下次升起', 'phobosRise', 'LTST')) +
          panel('', '📡', '深空通信', 'DEEP SPACE COMMS',
            row('链路模式', 'commMode', '') +
            row('信号强度', 'commSig', '%') +
            row('发射窗口', 'commTx', '') +
            row('下次轨道器过境', 'commNext', 'LTST')) +
          panel('mc-p-orbit', '🚀', '星舰与轨道', 'STARSHIP & ORBIT',
            row('星舰(主着陆场)', 'shipPad', '') +
            row('超重助推器', 'booster', '') +
            row('备用着陆场', 'pad2', '') +
            row('火星轨道空间站', 'depot', '') +
            row('金星货船', 'freighter', '') +
            row('货船已完成航次', 'cycles', '') +
            row('晨星站(金星轨道)', 'venus', '')) +
          panel('mc-p-feed', '🔌', '馈线负载', 'FEEDERS · 能源区变电站',
            '<div class="mc-feeders" data-v="feeders"></div>') +
        '</div>' +
        '<div class="mc-actions"><span class="mc-actions-title">快捷操作 · 前往</span>' + actions + '</div>' +
      '</div>';
    d.addEventListener('click', function (e) {
      if (e.target === d) return;   // 层本身不拦截(内容已铺满,无"点空白关闭"区)
      var closeBtn = e.target.closest('[data-mc-close]');
      if (closeBtn) { closeMission(); return; }
      var actBtn = e.target.closest('[data-mc-act]');
      if (actBtn) {
        if (actBtn.getAttribute('data-mc-act') === 'speed') {
          var sp = document.getElementById('mcSpeed');
          if (sp) sp.click();          // 与时钟面板同一状态源
          refresh();
        }
        return;
      }
      var goBtn = e.target.closest('[data-mc-goto]');
      if (goBtn) {
        var id = goBtn.getAttribute('data-mc-goto');
        closeMission();
        if (MARS.goTo) MARS.goTo(id);
      }
    });
    return d;
  }

  /* ---------------- 数据刷新(只读站内已有实时模型)---------------- */
  function set(key, txt) { var n = v[key]; if (n) n.textContent = txt; }
  function refresh() {
    if (!layer) return;
    var st = MARS.mt && MARS.mt.state;
    var en = MARS.energy, ls = MARS.lifeSupport;
    var ds = MARS.dustStorm, ph = MARS.phobos, cm = MARS.comm;
    var ss = MARS.sunState;

    /* 时间 */
    if (st) {
      set('barLtst', MARS.mt.fmtHMS(st.ltst));
      set('barSol', 'SOL ' + st.sol);
      set('ltst', MARS.mt.fmtHMS(st.ltst));
      set('sol', 'SOL ' + st.sol);
      set('mtc', MARS.mt.fmtHM(st.mtc));
      set('ls', Math.round(st.ls) + '°');
      set('season', seasonOf(st.ls));
      set('sunEl', (st.elevDeg >= 0 ? '+' : '') + Math.round(st.elevDeg) + '°');
      set('phase', phaseOf(st.elevDeg, st.ltst));
    }
    set('speed', '×' + ((MARS.mt && MARS.mt.speed) || 1) +
      ((MARS.mt && MARS.mt.openingBoost) ? ' · 开场加速中' : ' · 与真实火星同步'));

    /* 能源 */
    if (en) {
      set('nuclear', f1(en.nuclearKW));
      set('solar', f1(en.solarKW));
      set('load', f1(en.loadKW));
      set('net', sgn(en.netKW));
      set('soc', f0(en.soc));
      set('socKwh', f0(en.soc / 100 * 220));
      set('powMode', en.stormMode ? '沙尘暴保底 · 核电主母线' : '正常并网 · 核电打底 + 太阳能补充');
      if (v.socFill) {
        v.socFill.style.width = MARS.clamp(en.soc, 0, 100) + '%';
        v.socFill.style.background = en.soc > 30 ? '#8ff0a4' : '#ff9a5e';
      }
      if (v.feeders && en.feeders) {
        var fh = '';
        en.feeders.forEach(function (fd) {
          fh += '<div class="mc-feed"><span class="mc-feed-dot' + (fd.on ? '' : ' off') + '">●</span>' +
            '<span class="mc-feed-name">' + fd.name + '</span>' +
            '<span class="mc-feed-kw">' + f1(fd.kw) + ' kW</span></div>';
        });
        if (v.feeders._h !== fh) { v.feeders.innerHTML = fh; v.feeders._h = fh; }
      }
    }

    /* 水与生保 */
    if (ls) {
      set('water', f0(ls.waterLevel));
      set('waterT', f1(ls.waterLevel / 100 * 48));
      set('recycle', f1(ls.recycle));
      set('o2', f2(ls.o2));
      set('co2', f2(ls.co2) + ' % · ≈' + f0(ls.co2 * 10000) + ' ppm');
      set('o2res', f0(ls.o2Reserve));
      set('ice', f0(ls.iceKg));
      if (v.waterFill) {
        v.waterFill.style.width = MARS.clamp(ls.waterLevel, 0, 100) + '%';
        v.waterFill.style.background = ls.waterLevel > 30 ? '#7fd8ff' : '#ff9a5e';
      }
    }

    /* 环境 */
    if (ds) {
      var fpct = Math.round(ds.factor * 100);
      set('storm', ds.factor > 0.6 ? '强沙尘暴 · ' + fpct + '%'
        : ds.factor > 0.35 ? '沙尘暴进行中 · ' + fpct + '%'
        : ds.factor > 0.05 ? '局地扬沙 · ' + fpct + '%'
        : '无沙尘暴 · 能见度良好');
    }
    if (ss) set('sunPos', Math.round(ss.elevDeg) + '° / ' + Math.round(ss.azDeg) + '°');
    if (ph) {
      set('phobosEl', ph.elevDeg > 0 ? '+' + Math.round(ph.elevDeg) + '° · 在天空' : Math.round(ph.elevDeg) + '° · 地平线下');
      set('phobosRise', isFinite(ph.nextRiseLtst) ? MARS.mt.fmtHM(ph.nextRiseLtst) : '—');
    }

    /* 通信 */
    if (cm) {
      set('commMode', cm.mode === 'pass' ? cm.sat + ' 过境中继'
        : cm.mode === 'stow' ? '天线收拢避尘' : '直连地球深空网');
      set('commSig', f0(cm.strength * 100));
      set('commTx', cm.tx ? '开启 · 正在上行' : '待机 · 接收中');
      set('commNext', MARS.mt ? MARS.mt.fmtHM(cm.nextLtst) : '—');
    }

    /* 星舰与轨道(地面编制为场景固定状态;货船读状态机实时值) */
    set('shipPad', '台座待发 · ISRU 推进剂直供');
    set('booster', '西侧回收架 · 待命检修');
    set('pad2', '整箭待命 · 与主用场互为备份');
    set('depot', '在轨运行 · 300 km · 3.41 km/s · 周期 113 分钟');
    var sst = MARS.starshipState;
    if (sst) {
      set('freighter', SHIP_LABEL[sst.ship] || sst.ship);
      set('cycles', sst.cycle + ' 航次');
    }
    set('venus', '货船航线终点 · 对接转运');

    /* 告警:全部由上面的实时值派生 */
    var alerts = [];
    if (ds && ds.factor > 0.6) alerts.push({ lv: 'crit', t: '🌪 强沙尘暴:太阳能中断,核电保底供电;EVA 与无人机已回舱,通信天线收拢避尘' });
    else if (ds && ds.factor > 0.35) alerts.push({ lv: 'warn', t: '🌪 沙尘暴进行中:太阳能出力下降,储能与核电补位' });
    if (en && en.soc < 30) alerts.push({ lv: 'warn', t: '🔋 储能 SOC 偏低(' + f0(en.soc) + '%):夜间与沙尘暴时段请留意负载' });
    if (en && en.netKW < 0) alerts.push({ lv: 'warn', t: '⚡ 当前净功率为负:储能正在放电补位' });
    if (ls && ls.waterLevel < 30) alerts.push({ lv: 'warn', t: '💧 储水位偏低(' + f0(ls.waterLevel) + '%):开采与回收正在补入' });
    if (ls && ls.o2Reserve < 75) alerts.push({ lv: 'warn', t: '🫁 应急氧储备偏低(' + f0(ls.o2Reserve) + '%):制氧站补给中' });
    if (cm && cm.mode === 'stow' && !(ds && ds.factor > 0.6)) alerts.push({ lv: 'warn', t: '📡 通信天线已收拢避尘:链路走低增益系统,下次过境见通信面板' });
    if (ph && ph.elevDeg > -1 && ph.elevDeg < 40) alerts.push({ lv: 'info', t: '🔭 火卫一正在天空:高度 ' + Math.round(ph.elevDeg) + '°,西升东落' });
    if (!alerts.length) alerts.push({ lv: 'ok', t: '✅ 全站系统正常 · 无活动告警' });
    if (v.alerts) {
      var ah = alerts.map(function (a) {
        return '<div class="mc-alert ' + a.lv + '">' + a.t + '</div>';
      }).join('');
      if (v.alerts._h !== ah) { v.alerts.innerHTML = ah; v.alerts._h = ah; }
    }
  }

  /* ---------------- 开 / 关 ---------------- */
  function openMission() {
    if (layer) return;
    /* 着陆交接前不开放(与全站提示总闸同一口径) */
    if (!document.body.classList.contains('explore')) return;
    if (MARS.closeProfile) MARS.closeProfile();
    if (MARS.closeAssistant) MARS.closeAssistant();
    if (MARS.ui) {
      if (MARS.ui.cinemaLayer) MARS.ui.closeCinema();
      if (MARS.ui.closeCard) MARS.ui.closeCard();
      if (MARS.ui.hideEntityMenu) MARS.ui.hideEntityMenu();
    }
    layer = buildLayer();
    v = {};
    var nodes = layer.querySelectorAll('[data-v]');
    for (var i = 0; i < nodes.length; i++) v[nodes[i].getAttribute('data-v')] = nodes[i];
    document.body.appendChild(layer);
    document.body.classList.add('mc-on');
    /* 下一帧再加 .on,让淡入过渡跑起来(与放映层同例) */
    requestAnimationFrame(function () { if (layer) layer.classList.add('on'); });
    refresh();
    timer = setInterval(refresh, 500);
  }
  function closeMission() {
    if (!layer) return;
    if (timer) { clearInterval(timer); timer = null; }
    var l = layer;
    layer = null; v = {};
    l.classList.remove('on');
    setTimeout(function () { l.remove(); }, 300);
    document.body.classList.remove('mc-on');
  }
  MARS.openMissionControl = openMission;
  MARS.closeMissionControl = closeMission;

  /* ---------------- 入口接线 ---------------- */
  var openBtn = document.getElementById('mcOpenBtn');
  if (openBtn) openBtn.addEventListener('click', openMission);
  /* 卡片内 [data-mc-open] 按钮(导览 / 关于):事件委托到 document,
     卡片是 ui.js 克隆出来的,委托才接得住 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-mc-open]') : null;
    if (b) openMission();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && layer) closeMission();
  });
})();
