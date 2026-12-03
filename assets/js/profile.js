/* ============================================================
 * 火星基地 · profile.js
 * 指挥官档案:介绍站长的静态内容面板(全屏层,版式与 mission.js
 * 主控台同例)。内容只用已知事实,不编造个人细节:
 *   身份 —— 五月花号(Mayflower)火星基地指挥官 / 站长
 *   项目 —— Mayflower(火星之家二代,即本站)、Mars Base One
 *           (火星之家一代,像素风,乌托邦平原 · 祝融号着陆区)
 *   联系 —— GitHub feitain1988;站内留言 / 关注走已有卡片
 * 入口:① 视角栏「🪪 档案」按钮 ② 关于卡 / 导览卡里的
 *   [data-profile-open] ③ 指挥官卡(点枢纽里的指挥官打开)里的
 *   [data-profile-open] 按钮 —— 后两者靠 document 事件委托,
 *   因为卡片是 ui.js 克隆出来的。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var layer = null;      // 档案层 DOM(打开时创建,关闭时移除)

  function row(label, val) {
    return '<div class="pf-row"><span class="pf-k">' + label + '</span>' +
      '<span class="pf-val">' + val + '</span></div>';
  }
  function panel(icon, title, en, inner) {
    return '<section class="pf-panel"><h3>' +
      '<span aria-hidden="true">' + icon + '</span> ' + title +
      '<em>' + en + '</em></h3>' + inner + '</section>';
  }

  function buildLayer() {
    var d = document.createElement('div');
    d.className = 'pf-layer';
    d.setAttribute('role', 'dialog');
    d.setAttribute('aria-label', '指挥官档案');
    d.innerHTML =
      '<div class="pf-bar">' +
        '<span class="pf-title">🪪 COMMANDER FILE · 指挥官档案</span>' +
        '<button type="button" class="c-btn" data-pf-close>✕ 关闭</button>' +
      '</div>' +
      '<div class="pf-body"><div class="pf-wrap">' +

        /* ---- 身份头 ---- */
        '<div class="pf-head">' +
          '<div class="pf-portrait"><img src="assets/img/commander.webp" alt="指挥官肖像——按站长本人照片绘制:短黑发、圆脸、浓眉,深灰蓝制服配橙色肩章"></div>' +
          '<div class="pf-id">' +
            '<h2>指挥官<em>COMMANDER · MAYFLOWER</em></h2>' +
            '<p class="pf-role">五月花号火星基地 站长 / 指挥官 —— 本站的建造者,也是你进站后第一个迎接你的人。</p>' +
            row('驻地', '火星 · 杰泽罗撞击坑 —— Mayflower 基地') +
            row('岗位', '中央枢纽迎宾值守 · 与 ARIA 轮班') +
            row('状态', '在岗 · 增压正常,氧气充足') +
          '</div>' +
        '</div>' +

        /* ---- 简介 ---- */
        panel('👋', '简介', 'ABOUT',
          '<p>喜欢把真实的天文数据做成能走进去的网页:这座基地的火星时间、太阳高度、火卫一升起都按真实历算运行,能源、水和氧气则由一套实时模型驱动——你在主控台里看到的每个数字,都是算出来的,不是贴上去的。</p>' +
          '<p>白天维护各区、太阳能阵列和制氧站,晚上在图书室读书、在影院看老电影,偶尔开着 Cybertruck 去隔壁陨石坑串门,顺便给温室的土豆除除草。</p>') +

        /* ---- 项目 ---- */
        panel('🛠️', '项目', 'PROJECTS',
          '<div class="pf-proj">' +
            '<div class="pf-proj-ic" aria-hidden="true">🚀</div>' +
            '<div class="pf-proj-body">' +
              '<h4>Mayflower · 火星之家(二代)</h4>' +
              '<p>写实风格的 3D 火星基地,也就是你现在所在的这一站:星舰由 Mechazilla 筷子臂捕获回收,七个功能区由枢纽相连,全站能源 / 水氧 / 通信 / 火星时间实时运行,还有飞牛影视影院和 Mission Control 主控台。</p>' +
              '<button type="button" class="mc-button" data-pf-card="guide">🚪 基地导览</button>' +
            '</div>' +
          '</div>' +
          '<div class="pf-proj">' +
            '<div class="pf-proj-ic" aria-hidden="true">🛰️</div>' +
            '<div class="pf-proj-body">' +
              '<h4>Mars Base One · 火星之家(一代)</h4>' +
              '<p>像素风格的 3D 个人网站,Mayflower 的前身:五座透明建筑落在乌托邦平原 · 祝融号着陆区,同样跑着 NASA Mars24 火星时间引擎——从一代起,「数据要真」就是这个系列的规矩。</p>' +
            '</div>' +
          '</div>') +

        /* ---- 感兴趣 ---- */
        panel('✨', '感兴趣', 'INTERESTS',
          '<div class="pf-chips">' +
            '<span class="pf-chip">🚀 火星与深空探索</span>' +
            '<span class="pf-chip">🪐 真实天文历算</span>' +
            '<span class="pf-chip">🧑‍💻 交互式 3D 网页</span>' +
            '<span class="pf-chip">🎬 科幻电影</span>' +
            '<span class="pf-chip">📚 读书</span>' +
            '<span class="pf-chip">🥔 在温室种土豆</span>' +
          '</div>') +

        /* ---- 找到我 ---- */
        panel('📡', '去哪找我', 'FIND ME',
          '<div class="pf-row"><span class="pf-k">GitHub</span>' +
            '<span class="pf-val"><a class="pf-link" href="https://github.com/feitain1988" target="_blank" rel="noopener">github.com/feitain1988</a> —— 两个火星之家项目的代码都在这</span></div>' +
          '<div class="pf-find-btns">' +
            '<button type="button" class="mc-button" data-pf-card="mailbox">📮 给我留言</button>' +
            '<button type="button" class="mc-button" data-pf-card="contact">📡 关注页</button>' +
          '</div>' +
          '<p class="pf-note">天线对准地球方向,信号延迟十几分钟,信总是会到的。</p>') +

      '</div></div>';
    d.addEventListener('click', function (e) {
      var closeBtn = e.target.closest('[data-pf-close]');
      if (closeBtn) { closeProfile(); return; }
      var cardBtn = e.target.closest('[data-pf-card]');
      if (cardBtn) {
        var st = cardBtn.getAttribute('data-pf-card');
        closeProfile();
        if (MARS.ui && MARS.ui.openCard) MARS.ui.openCard(st);
      }
    });
    return d;
  }

  /* ---------------- 开 / 关 ---------------- */
  function openProfile() {
    if (layer) return;
    /* 着陆交接前不开放(与全站提示总闸同一口径) */
    if (!document.body.classList.contains('explore')) return;
    if (MARS.closeMissionControl) MARS.closeMissionControl();
    if (MARS.closeAssistant) MARS.closeAssistant();
    if (MARS.ui) {
      if (MARS.ui.cinemaLayer) MARS.ui.closeCinema();
      if (MARS.ui.closeCard) MARS.ui.closeCard();
      if (MARS.ui.hideEntityMenu) MARS.ui.hideEntityMenu();
    }
    layer = buildLayer();
    document.body.appendChild(layer);
    document.body.classList.add('pf-on');
    /* 下一帧再加 .on,让淡入过渡跑起来(与放映层 / 主控台同例) */
    requestAnimationFrame(function () { if (layer) layer.classList.add('on'); });
  }
  function closeProfile() {
    if (!layer) return;
    var l = layer;
    layer = null;
    l.classList.remove('on');
    setTimeout(function () { l.remove(); }, 300);
    document.body.classList.remove('pf-on');
  }
  MARS.openProfile = openProfile;
  MARS.closeProfile = closeProfile;

  /* ---------------- 入口接线 ---------------- */
  var openBtn = document.getElementById('profileOpenBtn');
  if (openBtn) openBtn.addEventListener('click', openProfile);
  /* 卡片内 [data-profile-open] 按钮(关于 / 导览 / 指挥官卡):
     事件委托到 document,卡片是 ui.js 克隆出来的,委托才接得住 */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-profile-open]') : null;
    if (b) openProfile();
  });
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && layer) closeProfile();
  });
})();
