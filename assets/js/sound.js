/* ============================================================
 * 火星基地 · sound.js
 * 程序化环境声(WebAudio 合成,零外部音频文件):
 *   · 火星风声 —— 白噪声 → 低通滤波,滤波截止频率与增益被两路慢速 LFO
 *     随机调制,听感是忽强忽弱的阵风(火星大气稀薄,风声偏低沉呼啸)
 *   · 舱内底噪 —— 55Hz + 110Hz 极低音量正弦,模拟生保设备运转的嗡鸣
 * 默认静音,绝不自动播放:AudioContext 只在用户点击开关后才创建/恢复。
 * 开关按钮 #soundBtn 在 index.html,样式与 #fpvBtn 同系(右下角)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var ctx = null;        // 首次开启时才建(自动播放策略:必须源于用户手势)
  var master = null;     // 总增益,开关时做淡入淡出,避免爆音
  var on = false;

  function buildGraph() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();

    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);

    /* ---- 风声:2 秒白噪声循环 → 低通 → 阵风增益 ---- */
    var len = ctx.sampleRate * 2;
    var buf = ctx.createBuffer(1, len, ctx.sampleRate);
    var d = buf.getChannelData(0);
    var last = 0;
    for (var i = 0; i < len; i++) {
      /* 粉红化一点:一阶低通平滑白噪声,去掉刺耳高频,更像远处风啸 */
      var w = Math.random() * 2 - 1;
      last = last * 0.72 + w * 0.28;
      d[i] = last * 2.4;
    }
    var src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    var lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 420;
    lp.Q.value = 0.6;

    /* 截止频率慢速游走(0.05Hz):风声的"音色呼吸" */
    var lfoF = ctx.createOscillator();
    lfoF.frequency.value = 0.05;
    var lfoFG = ctx.createGain();
    lfoFG.gain.value = 190;
    lfoF.connect(lfoFG);
    lfoFG.connect(lp.frequency);
    lfoF.start();

    var windGain = ctx.createGain();
    windGain.gain.value = 0.5;
    /* 阵风包络(0.11Hz,与频率 LFO 不同频 → 组合出不重复的强弱变化) */
    var lfoG = ctx.createOscillator();
    lfoG.frequency.value = 0.11;
    var lfoGG = ctx.createGain();
    lfoGG.gain.value = 0.26;
    lfoG.connect(lfoGG);
    lfoGG.connect(windGain.gain);
    lfoG.start();

    src.connect(lp);
    lp.connect(windGain);
    windGain.connect(master);
    src.start();

    /* ---- 舱内底噪:双正弦低鸣,音量极低,只给风声垫一个"室内感" ---- */
    var humGain = ctx.createGain();
    humGain.gain.value = 0.05;
    [55, 110.5].forEach(function (f) {
      var o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(humGain);
      o.start();
    });
    humGain.connect(master);
  }

  function setBtn() {
    var btn = document.getElementById('soundBtn');
    if (!btn) return;
    btn.textContent = on ? '🔊 环境声:开' : '🔇 环境声:关';
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
  }

  function toggle() {
    if (!ctx) buildGraph();
    if (ctx.state === 'suspended') ctx.resume();
    on = !on;
    var now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(on ? 0.17 : 0, now + (on ? 1.2 : 0.4));
    setBtn();
    return on;
  }

  MARS.sound = { toggle: toggle, isOn: function () { return on; } };

  var btn = document.getElementById('soundBtn');
  if (btn) btn.addEventListener('click', toggle);
})();
