/* ============================================================
 * 火星基地 · sound.js
 * 全部环境/着陆音效已换成真实录音(经 decodeAudioData 解码为
 * AudioBuffer 后走原有 WebAudio 通路:增益/滤波/交叉淡化/
 * 开关逻辑全部保留);仅轮式机器人滚动哒声仍为程序化合成。
 * 真实录音:
 *   · 室外风声 assets/audio/mars-wind.mp3 —— 毅力号在杰泽罗
 *     实录火星风(20 s 循环),替代合成粉红噪声风声。
 *   · 发动机 assets/audio/rocket-engine.mp3 —— 土星五号发射
 *     实录轰鸣(12 s 循环),音量/速率跟随油门,替代合成轰鸣。
 *   · 脚步 assets/audio/footsteps-gravel.mp3 —— 碎石路真实脚步
 *     (2 s),按步态触发短片段、按距离衰减,替代合成闷响。
 *   · 无人机 assets/audio/drone-patrol.mp3 —— 毅力号实录机智号
 *     直升机在火星飞行声(10 s 循环,低沉 84 Hz 桨叶嗡鸣,本身
 *     含蓄),巡逻无人机飞行时循环播放,跟随无人机位置、按与
 *     相机距离衰减,停靠时静默。
 *   · 液压 assets/audio/hydraulics.mp3 —— Freesound CC0 液压
 *     实录(11 s 循环),星舰被筷子捕获后下放阶段播放(增益窗口
 *     仍由 landingFrame 随时间轴驱动),替代合成液压噪声层。
 *   · 餐厅 assets/audio/restaurant-sizzle.mp3 —— 煎锅滋滋实录
 *     (8 s 循环),相机在餐厅穹顶内时经 dineBus 播放,替代合成
 *     滋滋声与随机餐具轻碰声(录音在场时不再叠合成碗碟声)。
 *   · 温室 assets/audio/greenhouse-mist.mp3 —— Freesound CC0
 *     喷雾实录(3.6 s 循环),相机在温室穹顶内时经 greenBus 播放
 *     (增益带 0.35 Hz 脉动,与喷雾球脉动同频),替代合成水雾嘶声。
 *   · 气闸门 assets/audio/airlock-open.mp3 / airlock-close.mp3
 *     —— 气闸门与拱廊感应门开/关各一段实录(开:气压嘶声+伺服+
 *     锁扣;关:伺服+滑动+重关门声)。update 每帧轮询 ZONES.doors
 *     的 target 跳变:由关→开播开门声、由开→关播关门声,音量按
 *     门与相机距离衰减(22 m 外不可闻),每门 0.8 s 防抖。
 *   · 再入 assets/audio/reentry-howl.mp3 —— 大风呼啸实录
 *     (12 s 循环),再入等离子段经原 reBP/reGain 链播放(增益
 *     与带通频率仍随等离子强度 × 速度驱动),替代合成呼啸;
 *     原合成等离子噼啪层一并撤除,再入段只剩呼啸本体。
 *   · 夹紧 assets/audio/clamp-clunk.mp3 —— 金属撞击实录
 *     (1.9 s),筷子夹住星舰瞬间由 landingEvent('clamp') 触发。
 *   · 落座 assets/audio/seating-thud.mp3 —— 重物落地闷响实录
 *     (1.6 s),星舰坐上台座瞬间由 landingEvent('seat') 触发。
 *     两段一次性录音在建图时预解码,未就绪/失败时回退原合成声。
 * 仍为合成(尚无录音):仅轮式机器人滚动哒声。上述新录音同样
 * 走 loadBuffer 解码,失败时自动回退到各自原来的合成音源,不静默。
 * 指令长迎宾语音 assets/audio/commander-welcome.mp3 不变,
 * 由 playWelcome 管理(开场拉近迎宾位播一次,跟随开关)。
 *
 * [1] 默认开启 + 自动解锁
 *   开关初始状态 = 开,按钮初始即开启态。AudioContext 在页面
 *   加载时就创建并尝试 resume —— 浏览器禁止无手势自动出声,
 *   所以开场最初用户还没碰屏幕时可能仍无声;第一次手势
 *   (pointerdown / touchstart / click / keydown)一到立即
 *   resume,从那一刻起声音默认开启,无需再点声音按钮。
 *   用户手动关掉后,on=false,手势不再自动打开(尊重手动关)。
 *   录音在建图时异步 fetch + decodeAudioData,解码完成即起播
 *   循环源;解码/拉取失败时自动回退到原合成音源,不静默。
 *
 * [2] 星舰着陆声(landing.js 驱动,严格同步)
 *   landing.js 每帧调用 MARS.sound.landingFrame({t, thrust,
 *   plasma, vel}):thrust/plasma 是它当帧实际传给 setFlames/
 *   setPlasma 的值,vel 是 HUD 遥测速度。
 *     · 离轨/翻转/悬停:真实发动机录音循环,增益随 thrust^1.25,
 *       playbackRate 随油门 0.92–1.10 微调;捕获后 thrust=0 停。
 *     · 再入 t≈5.0–8.8(plasma>0):真实大风呼啸录音循环
 *       (增益/带通频率仍随等离子 × 速度驱动,同原合成链)
 *     · 下放 t≈24.7–32.0:真实液压录音循环(增益窗口同前)
 *   一次性事件 landingEvent('clamp'|'seat'):真实录音触发
 *   (金属夹紧声 / 落座闷响),未解码完成时回退原合成声。
 *   finish/跳过走 landingEnd() 平滑收尾。
 *
 * [3] 室内外场景背景音(main.js 每帧调 MARS.sound.update)
 *   按相机实际位置判定(dome.js 的 MARS.DOME_LIST + corridors):
 *     · 室外:真实火星风录音循环
 *     · 室内:风声淡出,无持续底噪(用户嫌吵,已移除室内嗡鸣)
 *   风声淡入淡出走 windBus 总线增益(约 1.5 s)。
 *   脚步声:步态相位触发真实碎石脚步片段,音量按距离衰减
 *   (>13 m 不可闻);狗/机器人以速率与音量区分;轮式机器人
 *   滚动哒声仍为合成。FPV 用 fpv.bob 步相触发自己的脚步。
 *   场景细节(真实录音):餐厅滋滋、温室水雾;运动馆无声。
 *   气闸门/感应门开闭声同走 update:轮询门 target 跳变触发
 *   对应开/关录音,按门到相机的距离衰减,跟随环境声总开关。
 *   无人机巡逻声同走 update:真实机智号录音循环挂 droneGain,
 *   每帧按 MARS.drone 与相机的距离设增益(45 m 外不可闻),
 *   userData.docked(沙尘暴返航停靠)时目标增益为 0。
 *   大气层门控:太空没有空气传声 —— 风声/餐厅/温室/无人机经
 *   atmoBus 总线、脚步/滚动/门声经 atmoLevel 镜像,统一按
 *   「太空俯瞰中 或 相机离地过远」在 update 里淡出到 0、回
 *   地面淡回;着陆全程(landingLive)与指令长语音不受影响。
 * 开关按钮 #soundBtn 在 index.html;总线 master 统一过开关淡入淡出。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var ctx = null;
  var master = null;
  var on = true;              // [默认开] 用户手动 toggle 后以手动为准
  var noiseBuf = null;        // 2s 白噪声(噼啪/液压/细节合成共用取样源)

  /* ---- 真实录音 AudioBuffer(decodeAudioData 异步填充) ---- */
  var windBuffer = null, engineBuffer = null, footstepBuffer = null, droneBuffer = null;
  var airlockOpenBuffer = null, airlockCloseBuffer = null;   // 气闸门开/关录音(触发时建源播放)
  var clampBuffer = null, seatBuffer = null;                 // 夹紧/落座一次性录音(landingEvent 触发时建源播放)
  var engineSrc = null;       // 发动机循环源(landingFrame 调其 playbackRate)
  var droneGain = null;       // 无人机巡逻声增益(update 按距离调)

  /* ---- 总线 ---- */
  var windBus = null;         // 室外风声
  var dineBus = null;         // 餐厅细节(滋滋/餐具)
  var greenBus = null;        // 温室水雾
  var atmoBus = null;         // 大气层总线:风声/餐厅/温室/无人机都经它再进 master;增益由 update 按太空模式+相机离地距离调(太空无大气→0)
  var atmoLevel = 1;          // atmoBus 的 JS 侧平滑镜像(脚步/滚动/门声等一次性音效在触发处乘它);update 里对目标做吸附,太空时精确为 0 而非渐近小值
  var atmoTargetCur = 1;      // 最近一帧的大气层门控目标(调试探针 MARS.sound.debug 读)

  /* ---- 着陆合成 ---- */
  var engGain = null, roarGain = null, roarBP = null;
  var engOsc1 = null, engOsc2 = null;
  var reGain = null, reBP = null;
  var hydroGain = null;
  var landingLive = false;    // 着陆声驱动中标志(结束由 landingEnd 清)

  /* ---- 指令长迎宾语音(预录语音,一次性) ---- */
  var welcomeAudio = null;    // Audio 元素(懒建 + 预加载)
  var welcomeDone = false;    // 已播/已消费:全程只给一次机会
  var welcomeRetry = false;   // 自动播放被浏览器拦下时,等首次手势补播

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
  /* 拉取并解码一段录音为 AudioBuffer;失败回调 null(调用方回退合成) */
  function loadBuffer(url, cb) {
    try {
      fetch(url).then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.arrayBuffer();
      }).then(function (ab) {
        return ctx.decodeAudioData(ab);
      }).then(function (buf) { cb(buf); }).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }
  function loopBuffer(buf) {
    var s = ctx.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    return s;
  }

  function buildGraph() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    noiseBuf = makeNoiseBuffer();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    /* 大气层总线:所有地面环境声先过它再进 master —— 相机升到
     * 太空(太空俯瞰/离地过远)时 update 把它淡到 0,回地面淡回 1 */
    atmoBus = ctx.createGain();
    atmoBus.gain.value = 1;
    atmoBus.connect(master);

    /* ================= 室外:火星风声(真实录音循环,挂 windBus) ================= */
    windBus = ctx.createGain();
    windBus.gain.value = 1;
    windBus.connect(atmoBus);
    (function buildWind() {
      var windGain = ctx.createGain();
      /* 【混音平衡 2026-12-02】风声只做底噪:0.85 → 0.34(约 −8 dB)。
       * 此前风声与发动机同为 0.85 名义增益,风声录音本身响度又高,
       * 着陆时把发动机盖住了;现风声退为 subtle 背景,着陆时发动
       * 机(见 landingFrame,全油门 1.6)比风声高约 13 dB 稳居主角。
       * 真实录音与合成回退共用这一级增益,两条链一起变小 */
      windGain.gain.value = 0.34;
      windGain.connect(windBus);
      loadBuffer('assets/audio/mars-wind.mp3', function (buf) {
        if (!buf) { buildSynthWind(windGain); return; }
        windBuffer = buf;
        var src = loopBuffer(buf);
        /* 极轻低通只为柔化 20 s 循环接缝,不改变录音本体声色 */
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3200;
        lp.Q.value = 0.3;
        src.connect(lp);
        lp.connect(windGain);
        src.start();
      });
      function buildSynthWind(out) {
        var len = ctx.sampleRate * 2;
        var b = ctx.createBuffer(1, len, ctx.sampleRate);
        var d = b.getChannelData(0);
        var last = 0;
        for (var i = 0; i < len; i++) {
          var w = Math.random() * 2 - 1;
          last = last * 0.72 + w * 0.28;
          d[i] = last * 2.4;
        }
        var s = ctx.createBufferSource();
        s.buffer = b;
        s.loop = true;
        var lp2 = ctx.createBiquadFilter();
        lp2.type = 'lowpass';
        lp2.frequency.value = 420;
        lp2.Q.value = 0.6;
        var g = ctx.createGain();
        g.gain.value = 0.5;
        s.connect(lp2); lp2.connect(g); g.connect(out);
        s.start();
      }
    })();

    /* 室内无持续底噪:进穹顶后只有风声淡出 + 场景细节音
     * (餐厅滋滋/温室水雾)+ 脚步声,不再有任何嗡鸣循环。 */

    /* 脚步录音预解码(触发时直接建源播放,无拉取延迟) */
    loadBuffer('assets/audio/footsteps-gravel.mp3', function (buf) {
      if (buf) footstepBuffer = buf;
    });

    /* 气闸门开/关录音预解码(门 target 跳变时触发,无拉取延迟;
     * 未解码完成/失败时 playAirlock 回退合成声) */
    loadBuffer('assets/audio/airlock-open.mp3', function (buf) {
      if (buf) airlockOpenBuffer = buf;
    });
    loadBuffer('assets/audio/airlock-close.mp3', function (buf) {
      if (buf) airlockCloseBuffer = buf;
    });

    /* 夹紧/落座一次性录音预解码(landingEvent 触发时直接建源
     * 播放,无拉取延迟;未解码完成/失败时回退原合成声) */
    loadBuffer('assets/audio/clamp-clunk.mp3', function (buf) {
      if (buf) clampBuffer = buf;
    });
    loadBuffer('assets/audio/seating-thud.mp3', function (buf) {
      if (buf) seatBuffer = buf;
    });

    /* ================= 无人机巡逻:机智号实录循环(增益由 update 按距离调) ================= */
    droneGain = ctx.createGain();
    droneGain.gain.value = 0;
    droneGain.connect(atmoBus);
    loadBuffer('assets/audio/drone-patrol.mp3', function (buf) {
      if (!buf) { buildSynthDrone(droneGain); return; }
      droneBuffer = buf;
      var src = loopBuffer(buf);
      src.connect(droneGain);
      src.start();
    });
    function buildSynthDrone(out) {
      /* 回退合成:84 Hz 基频 + 谐波的低沉嗡鸣,11 Hz 慢颤音模拟桨叶拍频 */
      var g = ctx.createGain(); g.gain.value = 0.5;
      [84, 168, 252].forEach(function (f, i) {
        var o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f;
        var og = ctx.createGain(); og.gain.value = i === 0 ? 0.6 : (i === 1 ? 0.25 : 0.1);
        o.connect(og); og.connect(g); o.start();
      });
      var lfo = ctx.createOscillator(); lfo.frequency.value = 11;
      var lfoG = ctx.createGain(); lfoG.gain.value = 0.12;
      lfo.connect(lfoG); lfoG.connect(g.gain); lfo.start();
      g.connect(out);
    }

    /* ================= 餐厅细节:油爆滋滋(阿铁在灶台) ================= */
    dineBus = ctx.createGain();
    dineBus.gain.value = 0;
    dineBus.connect(atmoBus);
    (function buildDine() {
      loadBuffer('assets/audio/restaurant-sizzle.mp3', function (buf) {
        if (!buf) { buildSynthDine(); return; }
        /* 真实煎锅滋滋循环:恒定增益,不设 _sizzle —— update 的
         * 合成滋滋起伏微调与随机餐具轻碰只对回退合成链生效,
         * 录音在场时不再叠碗碟声(任务要求一并替代) */
        var src = loopBuffer(buf);
        var g = ctx.createGain();
        g.gain.value = 0.5;
        src.connect(g);
        g.connect(dineBus);
        src.start();
        dineBus._real = g;
      });
      function buildSynthDine() {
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
      }
    })();

    /* ================= 温室细节:雾培水雾嘶声 ================= */
    greenBus = ctx.createGain();
    greenBus.gain.value = 0;
    greenBus.connect(atmoBus);
    (function buildGreen() {
      loadBuffer('assets/audio/greenhouse-mist.mp3', function (buf) {
        if (!buf) { buildSynthGreen(); return; }
        /* 真实喷雾录音循环:增益带 0.35 Hz 脉动,与 greenhouse.js
         * 喷雾球的视觉脉动同频(2.2 rad/s),喷雾感不丢 */
        var src = loopBuffer(buf);
        var g = ctx.createGain();
        g.gain.value = 0.45;
        var lfo = ctx.createOscillator();
        lfo.frequency.value = 0.35;
        var lfoG = ctx.createGain();
        lfoG.gain.value = 0.12;
        lfo.connect(lfoG);
        lfoG.connect(g.gain);
        lfo.start();
        src.connect(g);
        g.connect(greenBus);
        src.start();
      });
      function buildSynthGreen() {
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
      }
    })();

    /* ================= 着陆:发动机(土星五号实录循环,增益随油门) ================= */
    var engBus = ctx.createGain();
    engBus.gain.value = 1;
    engBus.connect(master);
    engGain = ctx.createGain();
    engGain.gain.value = 0;
    /* 轻低通压住录音高频嘶声,保留轰鸣主体;增益节点即油门音量 */
    var engLP = ctx.createBiquadFilter();
    engLP.type = 'lowpass';
    engLP.frequency.value = 1400;
    engLP.Q.value = 0.4;
    engLP.connect(engGain);
    engGain.connect(engBus);
    loadBuffer('assets/audio/rocket-engine.mp3', function (buf) {
      if (!buf) { buildSynthEngine(engLP); return; }
      engineBuffer = buf;
      engineSrc = loopBuffer(buf);
      engineSrc.connect(engLP);
      engineSrc.start();
    });
    /* 兼容占位:landingFrame 仍会写 roar/osc 参数,给它们无声的落点 */
    roarBP = ctx.createBiquadFilter();
    roarBP.type = 'bandpass';
    roarBP.frequency.value = 380;
    roarGain = ctx.createGain();
    roarGain.gain.value = 0;
    roarGain.connect(engBus);
    engOsc1 = ctx.createOscillator();
    engOsc1.frequency.value = 36;
    engOsc2 = ctx.createOscillator();
    engOsc2.frequency.value = 54.5;
    function buildSynthEngine(out) {
      var o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 36;
      var o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 54.5;
      var sub = ctx.createOscillator(); sub.type = 'sine'; sub.frequency.value = 28;
      var mix = ctx.createGain(); mix.gain.value = 0.5;
      o1.connect(mix); o2.connect(mix); sub.connect(mix); mix.connect(out);
      o1.start(); o2.start(); sub.start();
      engOsc1 = o1; engOsc2 = o2;
    }

    /* ================= 着陆:再入气动呼啸(真实大风呼啸录音循环) =================
     * reGain/reBP 仍是 landingFrame 驱动的增益/带通窗口(再入段
     * 才有值,频率随速度上移),录音常转、靠增益开合,与原合成
     * 噪声链行为完全一致;解码失败时回退原合成噪声源。 */
    reBP = ctx.createBiquadFilter();
    reBP.type = 'bandpass';
    reBP.frequency.value = 600;
    reBP.Q.value = 0.9;
    reGain = ctx.createGain();
    reGain.gain.value = 0;
    reBP.connect(reGain);
    reGain.connect(master);
    loadBuffer('assets/audio/reentry-howl.mp3', function (buf) {
      var src = buf ? loopBuffer(buf) : loopNoise();
      src.connect(reBP);
      src.start();
    });

    /* ================= 着陆:下放液压层(真实液压录音循环) =================
     * hydroGain 仍是 landingFrame 驱动的增益窗口(下放段才有值),
     * 录音常转、靠增益开合,与原合成链行为完全一致。 */
    hydroGain = ctx.createGain();
    hydroGain.gain.value = 0;
    hydroGain.connect(master);
    loadBuffer('assets/audio/hydraulics.mp3', function (buf) {
      if (!buf) { buildSynthHydro(hydroGain); return; }
      var src = loopBuffer(buf);
      src.connect(hydroGain);
      src.start();
    });
    function buildSynthHydro(out) {
      var hy = loopNoise();
      var hyBP = ctx.createBiquadFilter();
      hyBP.type = 'bandpass';
      hyBP.frequency.value = 780;
      hyBP.Q.value = 2.2;
      hy.connect(hyBP);
      hyBP.connect(out);
      hy.start();
    }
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
    /* 迎宾语音跟随开关:关声时若正在播,立即停(一次性台词不续播) */
    if (!on && welcomeAudio && !welcomeAudio.paused) {
      try { welcomeAudio.pause(); } catch (e) { /* 忽略 */ }
    }
    return on;
  }

  /* ---------- 指令长迎宾语音 ----------
   * main.js 在开场运镜拉近到指令长迎宾位(endIntro)时调用一次。
   * 规则:全程只播一次;环境声关着就不播(机会一并消费,不在
   * 之后补播);若触发时浏览器还没收到过任何手势、play() 被
   * 自动播放策略拦下,则挂一次性手势监听,用户第一次点/触/
   * 按键时补播 —— 那时镜头正停在指令长面前,时机仍然对得上。 */
  function getWelcomeAudio() {
    if (!welcomeAudio) {
      welcomeAudio = new Audio('assets/audio/commander-welcome.mp3');
      welcomeAudio.preload = 'auto';
      welcomeAudio.volume = 0.95;
    }
    return welcomeAudio;
  }
  function attemptWelcome() {
    if (welcomeDone) return;
    if (!on) { welcomeDone = true; return; }   // 关声:不播,机会消费
    var a = getWelcomeAudio();
    try { a.currentTime = 0; } catch (e) { /* 未加载完时忽略 */ }
    var p = null;
    try { p = a.play(); } catch (e) { welcomeDone = true; return; }
    if (p && p.then) {
      p.then(function () { welcomeDone = true; welcomeRetry = false; }, function () {
        /* 被自动播放策略拦下:不消费,等首次手势补播一次 */
        if (!welcomeDone && !welcomeRetry) {
          welcomeRetry = true;
          var retry = function () {
            ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
              window.removeEventListener(ev, retry);
            });
            welcomeRetry = false;
            attemptWelcome();
          };
          ['pointerdown', 'touchstart', 'keydown'].forEach(function (ev) {
            window.addEventListener(ev, retry, { passive: true });
          });
        } else {
          welcomeDone = true;   // 其他原因失败(解码/网络):不再重试
        }
      });
    } else {
      welcomeDone = true;
    }
  }
  function playWelcome() { attemptWelcome(); }
  /* 页面加载即预加载录音,迎宾时刻零等待(元素创建不算手势,
   * 只拉取解码缓存,不会出声) */
  try { getWelcomeAudio().load(); } catch (e) { /* 无音频环境静默降级 */ }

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

  /* 脚步:真实碎石脚步片段(kind: human/robot/dog/self)
   * 2 s 录音内含多步,每次触发随机取一段 0.3–0.4 s 播放,避免
   * 整段循环感;速率/音量按 kind 区分,音量已由 distVol 按距离
   * 衰减。录音未解码完成时回退到原合成闷响,不丢步声。 */
  function footstep(vol, kind) {
    vol *= atmoLevel;         // 太空里没有空气传声:地面音效一并静默(着陆/语音不走这里)
    if (vol <= 0.004) return;
    if (!ctx || ctx.state !== 'running' || !on) return;
    if (!footstepBuffer) {
      if (kind === 'dog') burst(0.05, 'bandpass', 540, 0.9, vol * 0.55, 0.05);
      else if (kind === 'robot') { burst(0.07, 'bandpass', 330, 1.1, vol * 0.9, 0.07); thump(58, vol * 0.35, 0.06); }
      else { burst(0.09, 'bandpass', 250, 0.9, vol, 0.09); thump(66, vol * 0.6, 0.07); }
      return;
    }
    var rate = 1, gainScale = 1, dur = 0.38;
    if (kind === 'dog') { rate = 1.35; gainScale = 0.5; dur = 0.22; }
    else if (kind === 'robot') { rate = 0.88; gainScale = 0.9; dur = 0.34; }
    else { rate = 0.95 + Math.random() * 0.12; gainScale = 1; }
    var now = ctx.currentTime;
    var s = ctx.createBufferSource();
    s.buffer = footstepBuffer;
    s.playbackRate.value = rate;
    var g = ctx.createGain();
    var v = Math.max(0.001, vol * gainScale * 1.6);
    g.gain.setValueAtTime(v, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    s.connect(g);
    g.connect(master);
    var maxOff = Math.max(0, footstepBuffer.duration - dur - 0.05);
    var off = Math.random() * maxOff;
    try { s.start(now, off, dur + 0.05); } catch (e) { s.start(now); }
    s.stop(now + dur + 0.06);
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
    /* 发动机(真实录音):增益随油门走,捕获后 thrust=0 自动停;
     * playbackRate 随油门微调转速感(0.92–1.10),回退合成时
     * 同一 engGain 也驱动合成链,行为一致。
     * 【混音平衡 2026-12-02】全油门增益 0.85 → 1.6(约 +5.5 dB):
     * 入轨段(th≈0.45)约 0.59、着陆悬停/捕获段(th≈1)达 1.6,
     * 经 master 0.17 后到输出约 0.10 / 0.27,明显盖过已降为底噪
     * 的风声(0.34×0.17≈0.06);与再入呼啸(≤0.42×0.17≈0.07)、
     * 液压(≤0.06×0.17≈0.01)同时满格时总峰值仍 <0.36,离削波
     * 有充足余量,不会破音 */
    ramp(engGain.gain, Math.pow(th, 1.25) * 1.6, 0.09);
    if (engineSrc) ramp(engineSrc.playbackRate, 0.92 + th * 0.18, 0.12);
    if (roarGain) ramp(roarGain.gain, 0, 0.09);
    if (roarBP) ramp(roarBP.frequency, 340 + th * 560, 0.1);
    if (engOsc1) ramp(engOsc1.frequency, 34 + th * 17, 0.12);
    if (engOsc2) ramp(engOsc2.frequency, 51 + th * 26, 0.12);
    /* 再入呼啸:强度随等离子 × 速度,带通频率随速度上移 */
    ramp(reGain.gain, pl * MARS.clamp(vel / 3000, 0, 1) * 0.42, 0.12);
    ramp(reBP.frequency, MARS.clamp(240 + vel * 0.42, 240, 2400), 0.12);
    /* 下放液压:仅捕获后下放段(窗口由 landing.js 随帧传入,与其时间轴同源) */
    var lo = (st.lowerStart != null) ? st.lowerStart : 24.7;
    var hi = (st.seated != null) ? st.seated : 32.0;
    var hydro = (st.t >= lo && st.t < hi) ? 0.045 + 0.012 * Math.sin(st.t * 2.4) : 0;
    ramp(hydroGain.gain, hydro, 0.25);
  }
  /* 一次性录音播放(夹紧/落座):经 master 总线,自动跟随环境声开关 */
  function playOneShot(buf, vol) {
    if (ctx.state !== 'running' || !on) return;
    var s = ctx.createBufferSource();
    s.buffer = buf;
    var g = ctx.createGain();
    g.gain.value = vol;
    s.connect(g);
    g.connect(master);
    s.start(ctx.currentTime);
  }
  function landingEvent(kind) {
    if (!ctx) return;
    if (kind === 'clamp') {
      /* 筷子夹住星舰:真实金属撞击录音;未解码完成/失败时回退
       * 原合成金属卡扣(两声部金属 ping + 撞击噪声 + 低频顿挫) */
      if (clampBuffer) { playOneShot(clampBuffer, 0.9); return; }
      ping(212, 0.20, 0.22);
      ping(317, 0.13, 0.16);
      burst(0.08, 'lowpass', 1300, 0.5, 0.30, 0.08);
      thump(64, 0.34, 0.28);
    } else if (kind === 'seat') {
      /* 星舰落座台座:真实重物落地闷响录音;回退原合成闷响 */
      if (seatBuffer) { playOneShot(seatBuffer, 0.95); return; }
      thump(52, 0.42, 0.38);
      burst(0.14, 'lowpass', 300, 0.5, 0.20, 0.15);
    }
  }
  function landingEnd() {
    if (!ctx) return;
    landingLive = false;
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
    { obj: 'a1', st: '_g1', kind: 'human' },     // 基地女孩(被附身驾驶起身走动时)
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
        var rv = distVol(Math.sqrt(dx2 * dx2 + dz2 * dz2)) * 0.30 * atmoLevel;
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

    /* 大气层门控:太空没有大气,地面环境声在太空里必须全灭 ——
     * 风声/餐厅/温室/无人机经 atmoBus 总线淡出,脚步/轮式滚动/
     * 气闸门声在触发处乘 JS 侧镜像 atmoLevel。判定:太空俯瞰中
     * (上升/环绕阶段强制 0;下降途中放行高度判定,让风声随接近
     * 地面渐回)或相机离基地 220 m 起淡出、500 m 全灭(鸟瞰最高
     * 约 175 m 不受影响)。着陆全程豁免:landingLive 期间不动
     * (发动机声与着陆段风声维持原逻辑,指令长语音本就不走这
     * 条链)。回地面后目标回到 1,约 1.5 s 淡入。
     * [2026-12-02 复查加固] 此前只有 atmoBus 一道关:子总线
     * (windBus 等)在太空里区域判定恒为 'out'、目标一直挂 1,
     * 全靠 atmoBus 单点拦截;且 atmoLevel 是渐近逼近、永不精确
     * 到 0,一次性音效乘它后仍有残值。现改为双重门控:子总线
     * 每帧按「区域目标 × atmoTarget」设增益(与 atmoBus 串联
     * 相乘,任一关断都全灭),atmoLevel 对目标吸附归零,关门
     * 时间常数也比开门短(太空静默优先,回地面仍平滑淡入)。 */
    var atmoTarget = 1;
    if (!landingLive) {
      atmoTarget = 1 - MARS.clamp((cam.position.length() - 220) / 280, 0, 1);
      var sr = MARS.spaceRef;
      if (sr && sr.isOn()) {
        var fl = sr.flight();
        if (!fl || fl.phase === 'up') atmoTarget = 0;
      }
    }
    atmoTargetCur = atmoTarget;
    atmoLevel += (atmoTarget - atmoLevel) * Math.min(1, dt * 1.4);
    if (Math.abs(atmoTarget - atmoLevel) < 0.02) atmoLevel = atmoTarget;   // 吸附:太空里精确 0、地面精确 1,不留渐近残值
    if (atmoBus) ramp(atmoBus.gain, atmoTarget, atmoTarget < 0.5 ? 0.25 : 0.6);   // 关门快(0.25)、开门慢(0.6)

    /* 场景判定 4 Hz 足够(切换本身有约 1.5 s 交叉淡化,不怕判定迟半拍) */
    zoneTick += dt;
    if (zoneTick >= 0.25 || zoneKey === undefined) {
      zoneTick = 0;
      zoneKey = detectZone(cam);
    }
    /* 子总线双重门控(每帧):区域目标先乘大气层门控再下发 ——
     * 地面 atmoTarget=1 时与旧行为完全一致(室外风 1 / 室内 0 /
     * 餐厅温室只在对应穹顶内为 1);太空里 atmoTarget=0,三个子
     * 总线与 atmoBus 同时归 0,双保险;下降回地面随 atmoTarget
     * 回升自动恢复,不依赖 zone 变化事件触发 */
    if (windBus) ramp(windBus.gain, zoneKey !== 'out' ? 0 : atmoTarget, 0.55);
    if (dineBus) ramp(dineBus.gain, zoneKey === 'dine' ? atmoTarget : 0, 0.8);
    if (greenBus) ramp(greenBus.gain, zoneKey === 'green' ? atmoTarget : 0, 0.8);

    /* 餐厅油锅起伏(仅合成回退链:_sizzle 只在录音加载失败时存在;
     * 真实滋滋录音在场时本段整体跳过,也不再叠合成餐具轻碰声) */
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
    updateDrone(cam);
    updateDoors(cam);
  }

  /* ---------- 气闸门 / 感应门开闭声 ----------
   * dome.update 每帧先于 sound.update 运行并写好每扇门的 target
   * (1=要开,0=要关,含气闸 ctl 强制顺序),这里只认 target 跳变:
   * 0→1 播开门录音,1→0 播关门录音,与门板开始滑动同一帧触发。
   * 音量按门(x,z,门洞高约 1.6 m)到相机的距离平方衰减,22 m 外
   * 不可闻;每扇门 0.8 s 防抖,站在感应边缘反复横跳不会连发。
   * 录音未解码/加载失败时回退合成:开=气压嘶声+锁扣轻响,
   * 关=滑动嘶声+沉重落锁。master 总线即环境声开关,自动跟随。 */
  function playAirlock(opening, vol) {
    vol *= atmoLevel;         // 同 footstep:太空俯瞰时门声不可闻(本身也有 22 m 距离门)
    if (vol <= 0.004) return;
    if (!ctx || ctx.state !== 'running' || !on) return;
    var buf = opening ? airlockOpenBuffer : airlockCloseBuffer;
    if (!buf) {
      if (opening) { burst(0.4, 'highpass', 1600, 0.6, vol * 0.5, 0.4); ping(1240, vol * 0.25, 0.12); }
      else { burst(0.3, 'bandpass', 700, 0.8, vol * 0.5, 0.3); thump(58, vol * 0.7, 0.22); }
      return;
    }
    var s = ctx.createBufferSource();
    s.buffer = buf;
    var g = ctx.createGain();
    g.gain.value = Math.min(1, vol);
    s.connect(g);
    g.connect(master);
    s.start(ctx.currentTime);
  }
  function updateDoors(cam) {
    var Z = MARS.ZONES;
    if (!Z || !Z.doors || !ctx) return;
    var now = ctx.currentTime;
    for (var i = 0; i < Z.doors.length; i++) {
      var d = Z.doors[i];
      var tgt = (d.target != null) ? d.target : (d.open > 0.5 ? 1 : 0);
      if (d._sndTgt === undefined) { d._sndTgt = tgt; d._sndLast = 0; continue; }
      if (tgt !== d._sndTgt) {
        d._sndTgt = tgt;
        if (now - (d._sndLast || 0) > 0.8) {
          d._sndLast = now;
          var dx = d.x - cam.position.x, dz = d.z - cam.position.z;
          var dy = 1.6 - cam.position.y;
          var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          var k = MARS.clamp(1 - dist / 22, 0, 1);
          playAirlock(tgt === 1, 0.95 * k * k);
        }
      }
    }
  }

  /* 无人机巡逻声:跟随 MARS.drone 实时位置,45 m 内按距离衰减
   * (平方律,近了响远了轻);停靠中(沙尘暴返航)目标增益为 0。
   * 增益走 ramp 平滑,无人机进出听距不会突跳。目标增益再乘
   * atmoLevel:droneGain 本就挂 atmoBus(第一道关),这里是 JS
   * 侧第二道关,太空俯瞰里双重归零。 */
  function updateDrone(cam) {
    if (!droneGain) return;
    var target = 0;
    var D = MARS.drone;
    if (D && !(D.userData && D.userData.docked)) {
      var dx = D.position.x - cam.position.x;
      var dy = D.position.y - cam.position.y;
      var dz = D.position.z - cam.position.z;
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var k = MARS.clamp(1 - d / 45, 0, 1);
      target = 0.55 * k * k;
      /* 【漏音修复 2026-12-03】此前无人机声只有距离衰减、没有室内
       * 隔音:航线有两段贴着居住穹顶上空过(最近点距穹心约 5~10m),
       * 人在生活区里会以接近室外的音量反复听到巡逻嗡鸣,却看不
       * 见声源——用户报的「生活区不停重复的声音」就是它。风声有
       * zone 门控、餐厅/温室声只在各自穹顶响,唯独无人机漏了:
       * 相机在任一穹顶/走廊内(zoneKey !== 'out')时按穹壳隔音
       * 压到 12%,只剩隐约可闻的闷响;室外不变 */
      if (zoneKey !== undefined && zoneKey !== 'out') target *= 0.12;
    }
    ramp(droneGain.gain, target * atmoLevel, 0.3);
  }

  MARS.sound = {
    toggle: toggle,
    isOn: function () { return on; },
    /* 调试/探针用(与 spaceRef/possessRef 同例):太空静默验证时
     * 读门控目标/镜像/两道总线的实际增益,确认太空里都归 0 */
    debug: function () {
      return {
        atmoTarget: atmoTargetCur, atmoLevel: atmoLevel,
        atmoBus: atmoBus ? atmoBus.gain.value : null,
        windBus: windBus ? windBus.gain.value : null,
        landingLive: landingLive
      };
    },
    update: update,
    landingFrame: landingFrame,
    landingEvent: landingEvent,
    landingEnd: landingEnd,
    playWelcome: playWelcome,
    welcomeDone: function () { return welcomeDone; }
  };

  var btn = document.getElementById('soundBtn');
  if (btn) btn.addEventListener('click', toggle);
  setBtn();   // 初始即开启态(与 index.html 的静态标记一致)
})();
