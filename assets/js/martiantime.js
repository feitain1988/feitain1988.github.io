/* ============================================================
 * 火星基地 · martiantime.js
 * 真实火星时间引擎(NASA GISS Mars24 算法,Allison & McEwen 2000)
 *   · MSD 火星日计数 / MTC 火星协调时(本初子午线平太阳时)
 *   · Ls 太阳黄经 → 太阳赤纬 δs / 时差 EOT(±50 分钟,比地球猛)
 *   · 基地坐标:杰泽罗撞击坑·毅力号着陆区 18.4°N 77.6°E
 *   → 当地真太阳时 LTST / 太阳高度角 / 方位角
 * 时间默认 ×1 实时(与真实火星同步,一个火星日 = 24h39m 地球时间);
 * 点击右上角面板的速度按钮可循环切换 ×1 / ×60 / ×600(加速看昼夜变化)。
 * 开场着陆例外:无 ?t= 时开场时刻每次打开随机(清晨/上午/正午/午后/
 * 黄昏/入夜/深夜等时段随机落点,光照/天空/太阳位置随之而变),且
 * 着陆期 ×60 加速(时间肉眼可见地流逝),交接探索后恢复用户流速。
 * 调试参数:?t=night|dawn|noon|dusk|小时数 定起始当地时刻(指定时
 *          以参数为准,不随机);?speed=1|60|600 定流速(默认 ×1 实时)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  var DEG = Math.PI / 180;

  /* ---------- 常量 ---------- */
  var LAT = 18.4;                    // 基地纬度(°N,杰泽罗撞击坑)
  var LON_E = 77.6;                 // 基地东经(毅力号着陆区)
  var LON_W = 360 - LON_E;           // Mars24 用西经 Λ
  /* 闰秒:集中配置在 config.js 的 MARS.LEAP(全站只改那一处);
     这里只做兜底,配置缺失时报警而不是静默用错值 */
  var TAI_UTC = (MARS.LEAP && isFinite(MARS.LEAP.taiUtc)) ? MARS.LEAP.taiUtc : 37;
  if (!MARS.LEAP) console.warn('[MarsTime] MARS.LEAP 闰秒配置缺失,已回退 TAI−UTC=37;请检查 config.js');
  var SOL_SEC = 88775.244147;        // 1 火星日 = 86400×1.0274912517 s
  var SPEEDS = [1, 60, 600];   // 默认 ×1 与真实火星同步

  /* Mars24 摄动项 (Ai, τi, φi) */
  var PBS_T = [
    [0.0071, 2.2353, 49.409], [0.0057, 2.7543, 168.173],
    [0.0039, 1.1177, 191.837], [0.0037, 15.7866, 21.736],
    [0.0021, 2.1354, 15.704], [0.0020, 2.4694, 95.528],
    [0.0018, 32.8493, 49.095]
  ];

  function sind(x) { return Math.sin(x * DEG); }
  function cosd(x) { return Math.cos(x * DEG); }
  function mod(x, m) { return ((x % m) + m) % m; }

  var _dir = null;                   // 复用向量,避免每帧分配

  /* ---------- 核心计算:Mars24 全套 ----------
   * simMs:模拟中的 Unix 毫秒(UTC);latDeg/lonWDeg 供自测覆盖
   * 返回 { msd, mtc, ltst, ls, decl, eotH, elevDeg, azDeg, dir, dayF, glowF, sol }
   */
  function compute(simMs, latDeg, lonWDeg, taiUtc) {
    var lat = latDeg != null ? latDeg : LAT;
    var lonW = lonWDeg != null ? lonWDeg : LON_W;
    var tai = taiUtc != null ? taiUtc : TAI_UTC;               // 闰秒(供历史算例覆盖)

    var tSec = simMs / 1000;                                  // Unix 秒(UTC)
    var jdTT = 2440587.5 + tSec / 86400 + (tai + 32.184) / 86400;  // JDTT
    var d2000 = jdTT - 2451545.0;                             // ΔtJ2000

    /* -- 轨道参数 -- */
    var M = mod(19.3871 + 0.52402073 * d2000, 360);
    var aFMS = mod(270.3871 + 0.524038496 * d2000, 360);
    var pbs = 0;
    for (var i = 0; i < 7; i++) {
      pbs += PBS_T[i][0] * cosd(0.985626 * d2000 / PBS_T[i][1] + PBS_T[i][2]);
    }
    var vM = (10.691 + 3.0e-7 * d2000) * sind(M) + 0.623 * sind(2 * M)
      + 0.050 * sind(3 * M) + 0.005 * sind(4 * M) + 0.0005 * sind(5 * M) + pbs;
    var Ls = mod(aFMS + vM, 360);

    /* -- 时差 EOT(度) -- */
    var eot = 2.861 * sind(2 * Ls) - 0.071 * sind(4 * Ls) + 0.002 * sind(6 * Ls) - vM;

    /* -- MSD / MTC -- */
    var msd = (tSec + tai) / SOL_SEC + 34127.2954262;
    var mtc = mod(msd, 1) * 24;                               // 火星协调时(时)

    /* -- 当地时间 -- */
    var lmst = mod(mtc - lonW / 15, 24);
    var ltst = mod(lmst + eot / 15, 24);                      // 当地真太阳时

    /* -- 太阳位置 -- */
    var lamS = mod(mtc * 15 + eot + 180, 360);                // 副太阳点西经 Λs
    var decl = Math.asin(0.42565 * sind(Ls)) / DEG + 0.25 * sind(Ls);   // δs(度)
    var H = lonW - lamS;                                      // 时角(晨正午前为正)
    var cosZ = sind(decl) * sind(lat) + cosd(decl) * cosd(lat) * cosd(H);
    var elevDeg = 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / DEG;  // 高度角
    var azDeg = mod(Math.atan2(sind(H), cosd(lat) * Math.tan(decl * DEG) - sind(lat) * cosd(H)) / DEG, 360);

    /* -- 场景方向(北=-z,东=+x) + 光照因子 -- */
    if (!_dir) _dir = new THREE.Vector3();
    _dir.set(
      sind(azDeg) * cosd(elevDeg),
      sind(elevDeg),
      -cosd(azDeg) * cosd(elevDeg)
    ).normalize();

    return {
      simMs: simMs, msd: msd, mtc: mtc, ltst: ltst, ls: Ls,
      decl: decl, eotH: eot / 15, elevDeg: elevDeg, azDeg: azDeg,
      dir: _dir,
      dayF: MARS.smoothstep(-4, 14, elevDeg),                 // 0 夜 → 1 白昼
      glowF: Math.pow(MARS.clamp(1 - Math.abs(elevDeg - 2) / 13, 0, 1), 1.4), // 地平线蓝晕
      sol: Math.floor(msd)
    };
  }

  /* ---------- 模拟时钟状态 ---------- */
  var simMs = Date.now();
  var speed = SPEEDS[0];
  /* 开场随机时刻:无 ?t= 时,开场 LTST 每次打开随机(见 parseParams
   * 的时段表),着陆期间时钟 ×60 加速推进 —— 时间在下降过程里肉眼
   * 可见地流逝、光照随太阳位置变化;交接探索后 endOpening() 恢复
   * 用户流速。?t= / ?speed= 指定了一律优先,不随机、不强制加速。 */
  var openingBoost = false;

  /* URL 参数:?t= 起始当地时刻 / ?speed= 流速 */
  (function parseParams() {
    try {
      var q = new URLSearchParams(location.search);
      var t = q.get('t');
      var userSpeed = false;
      if (t) {
        var named = { night: 1.5, dawn: 6.2, noon: 12, dusk: 18.2 };
        var h = named[t] != null ? named[t] : parseFloat(t);
        if (isFinite(h)) {
          var st = compute(simMs);
          var delta = mod(h - st.ltst, 24);                   // 需要前进的当地小时
          simMs += delta / 24 * SOL_SEC * 1000;               // 换算成地球毫秒
        }
      }
      var sp = parseInt(q.get('speed'), 10);
      if (SPEEDS.indexOf(sp) >= 0) { speed = sp; userSpeed = true; }
      if (!t) {
        /* 开场时刻随机(2026-12-03 用户要求):每次打开从时段表里随机
         * 抽一个当地时刻落点(带 ±0.45h 抖动,避免每次都是整点感),
         * 日出/正午/黄昏/夜晚等不同时段随机出现 —— 太阳位置、光照、
         * 天空颜色全部由 Mars24 真实太阳位置驱动,自动跟着变。
         * ?t= 指定时走上面的分支,以参数为准,不进这里。 */
        var slots = [6.3, 8.1, 10.2, 12.4, 14.6, 16.8, 18.3, 20.4, 22.6, 1.4, 3.6];
        var target = slots[Math.floor(Math.random() * slots.length)] + (Math.random() - 0.5) * 0.9;
        var st2 = compute(simMs);
        var dT = mod(target - st2.ltst, 24);
        simMs += dT / 24 * SOL_SEC * 1000;
        if (q.get('skip') !== '1' && !userSpeed) openingBoost = true;  // 着陆期 ×60,交接后恢复
      }
    } catch (e) { /* 静默,不影响 3D */ }
  })();

  /* ---------- DOM ---------- */
  var elTime = null, elSol, elMtc, elSun, elLs, elSpeed, elAlert, elComm;
  var domTried = false;
  var uiT = 1;

  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtHMS(h) {
    h = mod(h, 24);
    var m = (h % 1) * 60, s = (m % 1) * 60;
    return pad2(Math.floor(h)) + ':' + pad2(Math.floor(m)) + ':' + pad2(Math.floor(s));
  }
  function fmtHM(h) {
    h = mod(h, 24);
    return pad2(Math.floor(h)) + ':' + pad2(Math.floor((h % 1) * 60));
  }
  function seasonOf(ls) {
    if (ls < 90) return '北半球·春';
    if (ls < 180) return '北半球·夏';
    if (ls < 270) return '北半球·秋';
    return '北半球·冬';
  }
  function phaseOf(elevDeg, ltst) {
    if (elevDeg > 20) return '☀ 白天 DAY';
    if (elevDeg > 0) return ltst < 12 ? '🌅 清晨 DAWN' : '🌇 黄昏 DUSK';
    if (elevDeg > -12) return '🌆 暮光 TWILIGHT';
    return '🌌 夜晚 NIGHT';
  }

  function speedLabel() {
    if (openingBoost) return '⏩ ×60 开场';
    return speed === 1 ? '⏱ ×1 实时' : '⏩ ×' + speed;
  }

  function bindDom() {
    if (domTried) return;
    domTried = true;
    elTime = document.getElementById('mcTime');
    elSol = document.getElementById('mcSol');
    elMtc = document.getElementById('mcMtc');
    elSun = document.getElementById('mcSun');
    elLs = document.getElementById('mcLs');
    elAlert = document.getElementById('mcAlert');
    elComm = document.getElementById('mcComm');
    elSpeed = document.getElementById('mcSpeed');
    if (elSpeed) {
      elSpeed.textContent = speedLabel();
      elSpeed.addEventListener('click', function () {
        speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
        elSpeed.textContent = speedLabel();
        if (MARS.ui && MARS.ui.showTip) {
          MARS.ui.showTip(speed === 1
            ? '🛰 时间流速 ×1 —— 与真实火星同步,一个火星日 24 小时 39 分'
            : '⏩ 时间流速 ×' + speed + ',一个火星日约 ' +
              (SOL_SEC / speed / 60).toFixed(1) + ' 地球分钟跑完', 2600);
        }
        uiT = 1;   // 立即刷新
      });
    }
  }

  function updateDom(st) {
    if (!elTime) return;
    elTime.textContent = fmtHMS(st.ltst);
    elSol.textContent = 'SOL ' + st.sol;
    elMtc.textContent = 'MTC ' + fmtHM(st.mtc);
    elSun.textContent = phaseOf(st.elevDeg, st.ltst) + ' · ☀' +
      (st.elevDeg >= 0 ? '+' : '') + Math.round(st.elevDeg) + '°';
    elLs.textContent = 'Ls ' + Math.round(st.ls) + '° · ' + seasonOf(st.ls);
    /* 通信链路行:深空通信站状态(base.js 的 MARS.comm 实时导出) */
    if (elComm) {
      var cm = MARS.comm;
      if (cm) {
        var pct = Math.round(cm.strength * 100);
        if (cm.mode === 'pass') elComm.textContent = '📡 ' + cm.sat + ' 过境中 · 信号 ' + pct + '%';
        else if (cm.mode === 'stow') elComm.textContent = '📡 沙尘暴收拢 · 下次过境 ' + fmtHM(cm.nextLtst);
        else elComm.textContent = '📡 信号 ' + pct + '% · 下次过境 ' + fmtHM(cm.nextLtst);
      }
    }
    /* 提醒行:沙尘暴优先,其次火卫一升起(星历由 mars.js 实时算) */
    if (elAlert) {
      var txt = '', cls = 'mclk-alert';
      if (MARS.dustStorm && MARS.dustStorm.factor > 0.35) {
        txt = '🌪 沙尘暴进行中 · 太阳能中断,核电保底';
        cls += ' warn';
      } else if (MARS.phobos && MARS.phobos.elevDeg > -1 && MARS.phobos.elevDeg < 40) {
        txt = '🔭 火卫一在天空 · 高度 ' + Math.round(MARS.phobos.elevDeg) + '°';
      } else if (MARS.phobos && isFinite(MARS.phobos.nextRiseLtst)) {
        txt = '🔭 火卫一下次升起 LTST ' + fmtHM(MARS.phobos.nextRiseLtst);
      }
      elAlert.textContent = txt;
      elAlert.className = cls + (txt ? ' on' : '');
    }
  }

  /* ---------- 导出 ---------- */
  var state = null;
  MARS.mt = {
    LAT: LAT, LON_E: LON_E, LON_W: LON_W,
    get speed() { return speed; },
    set speed(v) { if (SPEEDS.indexOf(v) >= 0) speed = v; },
    get openingBoost() { return openingBoost; },
    /* 着陆交接时由 landing.js 调用:结束开场 ×60 加速,恢复用户流速 */
    endOpening: function () {
      if (!openingBoost) return;
      openingBoost = false;
      if (elSpeed) elSpeed.textContent = speedLabel();
    },
    /* 把模拟时刻向前跳到下一个 LTST h 时(星空模式「跳到今晚」用):
     * 只前进不后退;距目标不足 0.05h 视为已过,跳到明天同一时刻 */
    jumpToLtst: function (h) {
      var st = compute(simMs);
      var delta = mod(h - st.ltst, 24);
      if (delta < 0.05) delta += 24;
      simMs += delta / 24 * SOL_SEC * 1000;
      state = compute(simMs);
      this.state = state;
      return state;
    },
    state: null,

    /* 每帧推进;dt 秒。返回完整太阳状态 */
    tick: function (dt) {
      simMs += dt * 1000 * speed * (openingBoost ? 60 : 1);
      state = compute(simMs);
      this.state = state;
      bindDom();
      uiT += dt;
      if (uiT > 0.15) { uiT = 0; updateDom(state); }
      return state;
    },

    /* 供 main.js 的 probe / 调试台调用 */
    fmtHM: fmtHM, fmtHMS: fmtHMS,

    /* Mars24 官方算例自检(2000-01-06 00:00 UTC,当年 TAI−UTC=32s):
     * MST=23:59:39, Ls=277.18758, δs=−25.22825, Λs=174.726, 方位角=191.039° */
    _selfTest: function () {
      var r = compute(947116800000, 0, 0, 32);
      var ok = function (name, got, want, tol) {
        var d = Math.abs(got - want);
        return name + ': ' + (d <= tol ? 'PASS' : 'FAIL') +
          ' (got ' + got.toFixed(5) + ' want ' + want + ')';
      };
      return [
        ok('MST(h)', r.mtc, 23.99425, 0.001),
        ok('Ls(deg)', r.ls, 277.18758, 0.02),
        ok('decl(deg)', r.decl, -25.22825, 0.05),
        ok('elev@base0', r.elevDeg, 90 - 154.26182, 0.2),
        ok('azimuth(deg)', r.azDeg, 191.03905, 0.2)
      ].join(' | ');
    },

    /* 闰秒配置自检:用集中配置复算当前时刻,并校验历史算例仍用
     * 当年值(32s)通过 —— 配置被误改时在这里报警(控制台 + 返回值) */
    leapConfig: MARS.LEAP || null,
    _leapCheck: function () {
      var msgs = [];
      if (!MARS.LEAP) msgs.push('FAIL: MARS.LEAP 缺失');
      else {
        if (!isFinite(MARS.LEAP.taiUtc) || MARS.LEAP.taiUtc < 30 || MARS.LEAP.taiUtc > 45) {
          msgs.push('FAIL: taiUtc=' + MARS.LEAP.taiUtc + ' 超出合理范围(30–45)');
        } else msgs.push('PASS: taiUtc=' + MARS.LEAP.taiUtc + ' 自 ' + MARS.LEAP.effectiveFrom);
        if (TAI_UTC !== MARS.LEAP.taiUtc) msgs.push('FAIL: 引擎值与配置不一致');
      }
      var hist = this._selfTest();
      if (hist.indexOf('FAIL') >= 0) msgs.push('FAIL: Mars24 历史算例未通过 → ' + hist);
      else msgs.push('PASS: Mars24 历史算例(2000, TAI−UTC=32)');
      var out = msgs.join(' | ');
      if (out.indexOf('FAIL') >= 0) console.warn('[MarsTime 闰秒自检] ' + out);
      return out;
    },

    _compute: compute
  };
  /* 启动即自检一次(仅报警,不阻断) */
  try { MARS.mt._leapCheck(); } catch (e) { console.warn('[MarsTime] 闰秒自检异常', e); }
})();
