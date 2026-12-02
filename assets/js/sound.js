/* ============================================================
 * 火星基地 · sound.js
 * 全部声音程序化合成(WebAudio,零外部音频文件):
 *
 * [1] 默认开启 + 自动解锁
 *   开关初始状态 = 开,按钮初始即开启态。AudioContext 在页面
 *   加载时就创建并尝试 resume —— 浏览器禁止无手势自动出声,
 *   所以开场最初用户还没碰屏幕时可能仍无声;第一次手势
 *   (pointerdown / touchstart / click / keydown)一到立即
 *   resume,从那一刻起声音默认开启,无需再点声音按钮。
 *   用户手动关掉后,on=false,手势不再自动打开(尊重手动关)。
 *
 * [2] 星舰着陆声(landing.js 驱动,严格同步)
 *   landing.js 每帧调用 MARS.sound.landingFrame({t, thrust,
 *   plasma, vel}):thrust/plasma 是它当帧实际传给 setFlames/
 *   setPlasma 的值(在 landing.js 里包了一层转发),vel 是 HUD
 *   遥测速度 —— 油门/风噪跟着飞船的真实变量走,不各播各的。
 *     · 离轨点火 t≈1.4–4.4(thrust 0.45):低沉发动机轰鸣
 *     · 再入 t≈5.0–8.8(plasma>0):气动呼啸(带通频率随速度)
 *       + 等离子噼啪(随机短促爆点,密度随 plasma)
 *     · 翻转反推 t≈8.8–18.4(thrust→1):猛禽全推力咆哮,最响
 *     · 悬停合拢 t≈18.4–23.0(thrust≈0.3):持续悬停轰鸣
 *     · 捕获 t≥23.0(thrust=0):发动机增益随 thrust 归零而停
 *     · 下放 t≈24.7–32.0:液压噪声层(窗口随帧传入,低音量带通噪声)
 *   一次性事件 landingEvent('clamp'|'seat'):筷子夹头贴合的
 *   金属卡扣声 / 落座闷响。finish/跳过走 landingEnd() 平滑收尾。
 *   全部增益用 setTargetAtTime 平滑,无爆音、无硬切。
 *
 * [3] 室内外场景背景音(main.js 每帧调 MARS.sound.update)
 *   按相机实际位置判定(dome.js 的 MARS.DOME_LIST 穹顶圆心/
 *   半径 + 相机高度;拱廊走 MARS.ZONES.corridors):
 *     · 室外:火星风声(原有合成:粉红化噪声→低通→双 LFO 阵风)
 *     · 室内:风声淡出 → 室内底噪(通风噪声 + 55/110Hz 生保嗡鸣)
 *   交叉淡入淡出走 windBus / roomBus 两条总线增益(约 1.5 s)。
 *   脚步声:巡逻居民/ARIA/EVA 的步态相位(creatures 的 _cd/_ar/
 *   _w2/_ev.phase,相位按实际位移推进,每 π 一个落脚点)触发
 *   程序化轻闷脚步,音量按与相机距离衰减(>13 m 不可闻);
 *   火星狗步频快、脚步轻;轮式机器人(小跑/BOOPER)按轮转里程
 *   出极轻的滚动哒声。附身时相机就在实体头上,距离≈0 自动满
 *   音量;FPV 漫游用 fpv.bob 步相触发自己的脚步。
 *   场景细节(只跟"正在发生的事",不生造):
 *     · 餐厅:阿铁常驻灶台翻炒 → 极轻油爆滋滋声 + 偶发餐具轻碰
 *     · 温室:雾培喷雾持续脉动 → 极轻水雾嘶声
 *     · 运动馆:球已静置、无人运动 → 不加任何声音
 * 开关按钮 #soundBtn 在 index.html;总线 master 统一过开关淡入淡出。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var ctx = null;
  var master = null;
  var on = true;              // [默认开] 用户手动 toggle 后以手动为准
  var noiseBuf = null;        // 2s 白噪声(脚步/噼啪/咆哮共用取样源)

  /* ---- 总线 ---- */
  var windBus = null;         // 室外风声
  var roomBus = null;         // 室内底噪
  var dineBus = null;         // 餐厅细节(滋滋/餐具)
  var greenBus = null;        // 温室水雾

  /* ---- 着陆合成 ---- */
  var engGain = null, roarGain = null, roarBP = null;
  var engOsc1 = null, engOsc2 = null;
  var reGain = null, reBP = null;
  var hydroGain = null;
  var crackleAmt = 0;         // 当前等离子噼啪密度(landingFrame 写,update 消费)
  var landingLive = false;    // 着陆声驱动中标志(结束由 landingEnd 清)

  /* ---- 场景状态(update 维护) ---- */
  var zoneKey = undefined;    // undefined=未判定 'out'=室外 其余=穹顶 key/'tube'
  var zoneTick = 0;
  var sizzleTick = 0, clinkTimer = 2.5;

  function makeNoiseBuffer() {
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }
  function loopNoise() {
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    return s;
  }
  function ramp(param, target, tc) {
    param.setTargetAtTime(target, ctx.currentTime, tc);
  }

  function buildGraph() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = makeNoiseBuffer();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    /* ================= 室外:火星风声(原有合成,挂到 windBus) ================= */
    windBus = ctx.createGain();
    windBus.gain.value = 1;
    windBus.connect(master);
    (function buildWind() {
      var len = ctx.sampleRate * 2;
      var buf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = buf.getChannelData(0);
      var last = 0;
      for (var i = 0; i < len; i++) {
        var w = Math.random() * 2 - 1;
        last = last * 0.72 + w * 0.28;      // 粉红化:一阶低通平滑
        d[i] = last * 2.4;
      }
      var src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      var lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 420;
      lp.Q.value = 0.6;
      var lfoF = ctx.createOscillator();
      lfoF.frequency.value = 0.05;
      var lfoFG = ctx.createGain();
      lfoFG.gain.value = 190;
      lfoF.connect(lfoFG);
      lfoFG.connect(lp.frequency);
      lfoF.start();
      var windGain = ctx.createGain();
      windGain.gain.value = 0.5;
      var lfoG = ctx.createOscillator();
      lfoG.frequency.value = 0.11;
      var lfoGG = ctx.createGain();
      lfoGG.gain.value = 0.26;
      lfoG.connect(lfoGG);
      lfoGG.connect(windGain.gain);
      lfoG.start();
      src.connect(lp);
      lp.connect(windGain);
      windGain.connect(windBus);
      src.start();
    })();

    /* ================= 室内:底噪(通风 + 生保嗡鸣,挂 roomBus) ================= */
    roomBus = ctx.createGain();
    roomBus.gain.value = 0;
    roomBus.connect(master);
    (function buildRoom() {
      var vent = loopNoise();
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 230;
      bp.Q.value = 0.45;
      var vg = ctx.createGain();
      vg.gain.value = 0.055;
      /* 通风气流的缓慢呼吸:增益 LFO */
      var lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      var lfoG = ctx.createGain();
      lfoG.gain.value = 0.016;
      lfo.connect(lfoG);
      lfoG.connect(vg.gain);
      lfo.start();
      vent.connect(bp);
      bp.connect(vg);
      vg.connect(roomBus);
      vent.start();
      /* 生保设备嗡鸣:55Hz + 110.5Hz 极低音量正弦 */
      var humGain = ctx.createGain();
      humGain.gain.value = 0.045;
      [55, 110.5].forEach(function (f) {
        var o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f;
        o.connect(humGain);
        o.start();
      });
      humGain.connect(roomBus);
    })();

    /* ================= 餐厅细节:油爆滋滋(阿铁在灶台) ================= */
    dineBus = ctx.createGain();
    dineBus.gain.value = 0;
    dineBus.connect(master);
    (function buildDine() {
      var s = loopNoise();
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 5200;
      var g = ctx.createGain();
      g.gain.value = 0.010;
      s.connect(hp);
      hp.connect(g);
      g.connect(dineBus);
      s.start();
      dineBus._sizzle = g;      // update 里随机微调,模拟油锅起伏
    })();

    /* ================= 温室细节:雾培水雾嘶声 ================= */
    greenBus = ctx.createGain();
    greenBus.gain.value = 0;
    greenBus.connect(master);
    (function buildGreen() {
      var s = loopNoise();
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 950;
      bp.Q.value = 0.8;
      var g = ctx.createGain();
      g.gain.value = 0.035;
      /* 喷雾脉动与 greenhouse.js 的 mist 脉动同频(2.2 rad/s ≈ 0.35Hz) */
      var lfo = ctx.createOscillator();
      lfo.frequency.value = 0.35;
      var lfoG = ctx.createGain();
      lfoG.gain.value = 0.014;
      lfo.connect(lfoG);
      lfoG.connect(g.gain);
      lfo.start();
      s.connect(bp);
      bp.connect(g);
      g.connect(greenBus);
      s.start();
    })();

    /* ================= 着陆:猛禽发动机(轰鸣 + 咆哮) ================= */
    var engBus = ctx.createGain();
    engBus.gain.value = 1;
    engBus.connect(master);
    var engLP = ctx.createBiquadFilter();
    engLP.type = 'lowpass';
    engLP.frequency.value = 260;
    engLP.Q.value = 0.7;
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    engOsc1 = ctx.createOscillator();
    engOsc1.type = 'sawtooth';
    engOsc1.frequency.value = 36;
    engOsc2 = ctx.createOscillator();
    engOsc2.type = 'sawtooth';
    engOsc2.frequency.value = 54.5;
    var engSub = ctx.createOscillator();
    engSub.type = 'sine';
    engSub.frequency.value = 28;
    var oscMix = ctx.createGain();
    oscMix.gain.value = 0.5;
    engOsc1.connect(oscMix);
    engOsc2.connect(oscMix);
    engSub.connect(oscMix);
    oscMix.connect(engLP);
    engLP.connect(engGain);
    engGain.connect(engBus);
    engOsc1.start();
    engOsc2.start();
    engSub.start();
    /* 燃烧咆哮:噪声 → 带通(频率随油门上移) */
    var roar = loopNoise();
    roarBP = ctx.createBiquadFilter();
    roarBP.type = 'bandpass';
    roarBP.frequency.value = 380;
    roarBP.Q.value = 0.6;
    roarGain = ctx.createGain();
    roarGain.gain.value = 0;
    roar.connect(roarBP);
    roarBP.connect(roarGain);
    roarGain.connect(engBus);
    roar.start();

    /* ================= 着陆:再入气动呼啸 ================= */
    var re = loopNoise();
    reBP = ctx.createBiquadFilter();
    reBP.type = 'bandpass';
    reBP.frequency.value = 600;
    reBP.Q.value = 0.9;
    reGain = ctx.createGain();
    reGain.gain.value = 0;
    re.connect(reBP);
    reBP.connect(reGain);
    reGain.connect(master);
    re.start();

    /* ================= 着陆:下放液压层 ================= */
    var hy = loopNoise();
    var hyBP = ctx.createBiquadFilter();
    hyBP.type = 'bandpass';
    hyBP.frequency.value = 780;
    hyBP.Q.value = 2.2;
    hydroGain = ctx.createGain();
    hydroGain.gain.value = 0;
    hy.connect(hyBP);
    hyBP.connect(hydroGain);
    hydroGain.connect(master);
    hy.start();
  }

  /* ---------- 开关 / 解锁 ---------- */
  function applyMaster() {
    if (!ctx || !master) return;
    var now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(on ? 0.17 : 0, now + (on ? 1.2 : 0.4));
  }
  function ensureCtx() {
    if (!ctx) buildGraph();
    if (ctx.state === 'suspended') {
      var p = ctx.resume();
      if (p && p.catch) p.catch(function () { /* 等下一次手势再试 */ });
    }
    if (ctx.state === 'running') applyMaster();
  }
  function setBtn() {
    var btn = document.getElementById('soundBtn');
    if (!btn) return;
    btn.innerHTML = (on ? '🔊' : '🔇') + '<span class="btn-label"> 环境声:' + (on ? '开' : '关') + '</span>';
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function toggle() {
    on = !on;
    ensureCtx();          // 点击本身就是手势:顺带把 ctx 唤醒
    applyMaster();
    setBtn();
    return on;
  }

  /* 页面加载即建 ctx 并尝试恢复;第一次手势到达时再恢复一次 ——
   * 浏览器只允许手势后出声,所以"默认开"的落地方式就是:开关
   * 状态默认开 + 首次触碰屏幕即解锁,不需要用户再点声音按钮。 */
  try { ensureCtx(); } catch (e) { /* 无 WebAudio 的环境静默降级 */ }
  if (ctx) {
    ctx.onstatechange = function () { if (ctx.state === 'running') applyMaster(); };
  }
  ['pointerdown', 'touchstart', 'click', 'keydown'].forEach(function (ev) {
    window.addEventListener(ev, function () { if (on) ensureCtx(); }, { passive: true });
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && on) ensureCtx();
  });

  /* ---------- 一次性合成音 ---------- */
  function burst(dur, filterType, freq, q, vol, decay) {
    if (!ctx || ctx.state !== 'running' || !on) return;
    var now = ctx.currentTime;
    var s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.playbackRate.value = 0.85 + Math.random() * 0.3;
    var f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = freq;
    f.Q.value = q;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + decay);
    s.connect(f);
    f.connect(g);
    g.connect(master);
    s.start(now, Math.random() * 1.2, dur + 0.05);
    s.stop(now + dur + 0.06);
  }
  function thump(freq, vol, decay) {
    if (!ctx || ctx.state !== 'running' || !on) return;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.55), now + decay);
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + decay);
    o.connect(g);
    g.connect(master);
    o.start(now);
    o.stop(now + decay + 0.02);
  }
  function ping(freq, vol, decay) {
    if (!ctx || ctx.state !== 'running' || !on) return;
    var now = ctx.currentTime;
    var o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = freq;
    var g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + decay);
    o.connect(g);
    g.connect(master);
    o.start(now);
    o.stop(now + decay + 0.02);
  }

  /* 脚步:轻闷噪声脚 + 低频落点(kind: human/robot/dog/self) */
  function footstep(vol, kind) {
    if (vol <= 0.004) return;
    if (kind === 'dog') {
      burst(0.05, 'bandpass', 540, 0.9, vol * 0.55, 0.05);
    } else if (kind === 'robot') {
      burst(0.07, 'bandpass', 330, 1.1, vol * 0.9, 0.07);
      thump(58, vol * 0.35, 0.06);
    } else {
      burst(0.09, 'bandpass', 250, 0.9, vol, 0.09);
      thump(66, vol * 0.6, 0.07);
    }
  }
  function distVol(d) {
    var k = MARS.clamp(1 - d / 13, 0, 1);
    return 0.5 * k * k;
  }

  /* ---------- 着陆驱动接口(landing.js 调用) ---------- */
  function landingFrame(st) {
    if (!ctx) return;
    landingLive = true;
    var th = MARS.clamp(st.thrust || 0, 0, 1);
    var pl = MARS.clamp(st.plasma || 0, 0, 1);
    var vel = st.vel || 0;
    /* 发动机:增益/咆哮/基频全部随油门走;捕获后 thrust=0 自动停 */
    ramp(engGain.gain, Math.pow(th, 1.25) * 0.55, 0.09);
    ramp(roarGain.gain, th * 0.30, 0.09);
    ramp(roarBP.frequency, 340 + th * 560, 0.1);
    ramp(engOsc1.frequency, 34 + th * 17, 0.12);
    ramp(engOsc2.frequency, 51 + th * 26, 0.12);
    /* 再入呼啸:强度随等离子 × 速度,带通频率随速度上移 */
    ramp(reGain.gain, pl * MARS.clamp(vel / 3000, 0, 1) * 0.42, 0.12);
    ramp(reBP.frequency, MARS.clamp(240 + vel * 0.42, 240, 2400), 0.12);
    crackleAmt = pl;
    /* 下放液压:仅捕获后下放段(窗口由 landing.js 随帧传入,与其时间轴同源) */
    var lo = (st.lowerStart != null) ? st.lowerStart : 24.7;
    var hi = (st.seated != null) ? st.seated : 32.0;
    var hydro = (st.t >= lo && st.t < hi) ? 0.045 + 0.012 * Math.sin(st.t * 2.4) : 0;
    ramp(hydroGain.gain, hydro, 0.25);
  }
  function landingEvent(kind) {
    if (!ctx) return;
    if (kind === 'clamp') {
      /* 筷子夹头贴合:金属卡扣(两声部金属 ping + 撞击噪声 + 低频顿挫) */
      ping(212, 0.20, 0.22);
      ping(317, 0.13, 0.16);
      burst(0.08, 'lowpass', 1300, 0.5, 0.30, 0.08);
      thump(64, 0.34, 0.28);
    } else if (kind === 'seat') {
      /* 落座台座:一声轻闷响 */
      thump(52, 0.42, 0.38);
      burst(0.14, 'lowpass', 300, 0.5, 0.20, 0.15);
    }
  }
  function landingEnd() {
    if (!ctx) return;
    landingLive = false;
    crackleAmt = 0;
    ramp(engGain.gain, 0, 0.18);
    ramp(roarGain.gain, 0, 0.18);
    ramp(reGain.gain, 0, 0.18);
    ramp(hydroGain.gain, 0, 0.18);
  }

  /* ---------- 场景判定 ---------- */
  function detectZone(cam) {
    var list = MARS.DOME_LIST;
    if (list) {
      for (var i = 0; i < list.length; i++) {
        var D = list[i];
        var dx = cam.position.x - D.x, dz = cam.position.z - D.z;
        /* 水平在穹顶半径内 + 相机低于穹顶上部(排除鸟瞰/环绕从穹顶上方飞过) */
        if (dx * dx + dz * dz < D.R * D.R && cam.position.y < D.R + 2.4) return D.key;
      }
    }
    var Z = MARS.ZONES;
    if (Z && Z.corridors && cam.position.y < 4.2) {
      for (var j = 0; j < Z.corridors.length; j++) {
        var s = Z.corridors[j];
        var vx = s.bx - s.ax, vz = s.bz - s.az;
        var L2 = vx * vx + vz * vz;
        var tt = L2 > 0 ? ((cam.position.x - s.ax) * vx + (cam.position.z - s.az) * vz) / L2 : 0;
        tt = MARS.clamp(tt, 0, 1);
        var px = s.ax + vx * tt - cam.position.x, pz = s.az + vz * tt - cam.position.z;
        if (px * px + pz * pz < (s.hw + 0.5) * (s.hw + 0.5)) return 'tube';
      }
    }
    return 'out';
  }

  /* ---------- 步行者脚步(步态相位落点检测) ---------- */
  var WALKERS = [
    { obj: 'a3', st: '_cd', kind: 'human' },     // 指挥长
    { obj: 'aria', st: '_ar', kind: 'robot' },   // ARIA 人形机器人
    { obj: 'a2', st: '_w2', kind: 'human' },     // 图书管理员
    { obj: 'eva', st: '_ev', kind: 'human' },    // EVA 宇航员(靴步,相位步长更长)
    { obj: 'dog', st: '_dg', kind: 'dog' }       // 火星狗
  ];
  WALKERS.forEach(function (w) { w.lastStep = -1; });
  /* 轮式机器人:按轮转里程出极轻滚动哒声 */
  var ROLLERS = [
    { obj: 'server', st: '_sv' },               // 送餐机器人小跑
    { obj: 'robot', st: '_rb' }                  // 居住穹顶机器人 BOOPER
  ];
  ROLLERS.forEach(function (r) { r.acc = 0; });

  function updateWalkers(dt, cam) {
    var C = MARS.creatures;
    if (!C) return;
    var i, w, o, st;
    for (i = 0; i < WALKERS.length; i++) {
      w = WALKERS[i];
      o = C[w.obj]; st = C[w.st];
      if (!o || !st) continue;
      var moving = st.moving || (w.kind === 'dog' && st.mode === 'walk');
      if (!moving) { w.lastStep = -1; continue; }
      var idx = Math.floor(st.phase / Math.PI);
      if (w.lastStep >= 0 && idx !== w.lastStep) {
        var dx = o.position.x - cam.position.x, dz = o.position.z - cam.position.z;
        var dy = o.position.y - cam.position.y;
        footstep(distVol(Math.sqrt(dx * dx + dz * dz + dy * dy)), w.kind);
      }
      w.lastStep = idx;
    }
    for (i = 0; i < ROLLERS.length; i++) {
      var r = ROLLERS[i];
      o = C[r.obj]; st = C[r.st];
      if (!o || !st) continue;
      var v = Math.abs(st.vel || 0);
      if (!st.moving || v < 0.03) { r.acc = 0; continue; }
      r.acc += v * dt;            // 轮转里程(m):每 0.55 m 一声极轻的滚动哒
      if (r.acc > 0.55) {
        r.acc = 0;
        var dx2 = o.position.x - cam.position.x, dz2 = o.position.z - cam.position.z;
        var rv = distVol(Math.sqrt(dx2 * dx2 + dz2 * dz2)) * 0.30;
        if (rv > 0.004) burst(0.03, 'bandpass', 1050, 1.4, rv, 0.03);
      }
    }
  }

  /* FPV 自己的脚步:fpv.bob 是步相(移动时才推进),每 π 一个落脚 */
  var fpvLastStep = -1;
  function updateSelfSteps() {
    var fpv = MARS.fpvRef;
    if (!fpv || !fpv.on) { fpvLastStep = -1; return; }
    var idx = Math.floor(fpv.bob / Math.PI);
    if (fpvLastStep >= 0 && idx !== fpvLastStep) footstep(0.5, 'self');
    fpvLastStep = idx;
  }

  /* ---------- 每帧更新(main.js 渲染循环调用) ---------- */
  function update(dt) {
    if (!ctx) return;
    var cam = MARS.camera;
    if (!cam) return;

    /* 等离子噼啪:密度由 landingFrame 写入,随机短促爆点 */
    if (crackleAmt > 0.25 && Math.random() < crackleAmt * dt * 9) {
      burst(0.03, 'highpass', 2600, 0.6, 0.05 + Math.random() * 0.10 * crackleAmt, 0.03);
    }

    /* 场景判定 4 Hz 足够(切换本身有约 1.5 s 交叉淡化,不怕判定迟半拍) */
    zoneTick += dt;
    if (zoneTick >= 0.25 || zoneKey === undefined) {
      zoneTick = 0;
      var z = detectZone(cam);
      if (z !== zoneKey) {
        zoneKey = z;
        var inside = z !== 'out';
        ramp(windBus.gain, inside ? 0 : 1, 0.55);
        ramp(roomBus.gain, inside ? 1 : 0, 0.55);
        ramp(dineBus.gain, z === 'dine' ? 1 : 0, 0.8);
        ramp(greenBus.gain, z === 'green' ? 1 : 0, 0.8);
      }
    }

    /* 餐厅油锅起伏:滋滋声增益随机微调 + 偶发餐具轻碰(仅餐厅内) */
    if (zoneKey === 'dine' && dineBus._sizzle) {
      sizzleTick += dt;
      if (sizzleTick > 0.4) {
        sizzleTick = 0;
        ramp(dineBus._sizzle.gain, 0.006 + Math.random() * 0.013, 0.2);
      }
      clinkTimer -= dt;
      if (clinkTimer <= 0) {
        clinkTimer = 2.5 + Math.random() * 4;
        ping(2300 + Math.random() * 1100, 0.016 + Math.random() * 0.014, 0.07);
        if (Math.random() < 0.4) ping(1900 + Math.random() * 800, 0.010, 0.06);
      }
    }

    updateWalkers(dt, cam);
    updateSelfSteps();
  }

  MARS.sound = {
    toggle: toggle,
    isOn: function () { return on; },
    update: update,
    landingFrame: landingFrame,
    landingEvent: landingEvent,
    landingEnd: landingEnd
  };

  var btn = document.getElementById('soundBtn');
  if (btn) btn.addEventListener('click', toggle);
  setBtn();   // 初始即开启态(与 index.html 的静态标记一致)
})();
