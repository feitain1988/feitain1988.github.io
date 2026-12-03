/* ============================================================
 * 火星小屋 · textures.js
 * 全部贴图用 Canvas 程序化生成；MAYFLOWER 改走写实路线:高分辨率连续噪声纹理 + 线性过滤
 * 零图片资源 → 整站只有 three.min.js 一个外部文件
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  var T = (MARS.tex = {});

  function canvas(size) {
    var c = document.createElement('canvas');
    c.width = c.height = size;
    return c;
  }
  function toTexture(c, opts) {
    opts = opts || {};
    var t = new THREE.CanvasTexture(c);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter; // MAYFLOWER 写实路线:连续纹理 + 各向异性
    t.anisotropy = 4;
    t.generateMipmaps = true;
    t.colorSpace = THREE.SRGBColorSpace;
    if (opts.wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    return t;
  }
  function px(ctx, x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  var rng = MARS.rng(20260330);

  /* ---- 火星土壤（4 档橙红噪点 + 深色碎石）---- */
  T.soil = (function () {
    var c = canvas(32), g = c.getContext('2d');
    var shades = ['#b4603a', '#a85535', '#c06a42', '#9a4c2e'];
    for (var y = 0; y < 32; y++) for (var x = 0; x < 32; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    for (var i = 0; i < 14; i++) { // 碎石
      var rx = (rng() * 30) | 0, ry = (rng() * 30) | 0;
      px(g, rx, ry, 2, 1, '#7a3a22');
    }
    return toTexture(c, { wrap: true });
  })();

  /* ---- 暗色土壤（坑底）---- */
  T.soilDark = (function () {
    var c = canvas(16), g = c.getContext('2d');
    var shades = ['#7e3c24', '#8a4429', '#733620'];
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    return toTexture(c, { wrap: true });
  })();

  /* ---- 岩石 ---- */
  T.rock = (function () {
    var c = canvas(16), g = c.getContext('2d');
    var shades = ['#6b4433', '#7a5040', '#5d3a2a', '#83604a'];
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    px(g, 3, 2, 2, 1, '#93705a'); px(g, 10, 9, 2, 2, '#93705a');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 房屋白墙（面板 + 铆钉）---- */
  T.hull = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#efe9dd'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#e0d9c8'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 8, 16, 1); // 横缝
    g.fillStyle = '#d4ccba'; g.fillRect(0, 15, 16, 1);
    // 铆钉
    var dots = [[2, 3], [13, 3], [2, 12], [13, 12]];
    dots.forEach(function (d) { px(g, d[0], d[1], 1, 1, '#c2b8a2'); });
    return toTexture(c, { wrap: true });
  })();

  /* ---- 金属面板 ---- */
  T.metal = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#8d8d92'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#9d9da3'; g.fillRect(0, 0, 16, 2);
    g.fillStyle = '#77777d'; g.fillRect(0, 14, 16, 2);
    px(g, 1, 4, 14, 1, '#84848a'); px(g, 1, 10, 14, 1, '#84848a');
    px(g, 4, 7, 1, 1, '#6d6d73'); px(g, 11, 7, 1, 1, '#6d6d73');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 深色金属 ---- */
  T.metalDark = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#4d4d52'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#5d5d63'; g.fillRect(0, 0, 16, 1);
    g.fillStyle = '#3d3d42'; g.fillRect(0, 15, 16, 1);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 太阳能板(带积灰:火星上没有干净的板面)---- */
  T.solar = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#1d3a6e'; g.fillRect(0, 0, 16, 16);
    g.strokeStyle = '#4a7ac8'; g.lineWidth = 1;
    for (var i = 0; i <= 16; i += 4) {
      g.beginPath(); g.moveTo(i + .5, 0); g.lineTo(i + .5, 16); g.stroke();
      g.beginPath(); g.moveTo(0, i + .5); g.lineTo(16, i + .5); g.stroke();
    }
    // 高光斜块(被灰盖住大半,只剩一点反光)
    g.fillStyle = '#33629f'; g.fillRect(4, 0, 3, 4); g.fillRect(12, 8, 3, 4);
    // 积灰:不均匀的尘色斑 + 细点,边缘和格线处更厚
    var dr = MARS.rng(31415);
    for (var i = 0; i < 46; i++) {
      g.fillStyle = 'rgba(201,138,94,' + (0.10 + dr() * 0.22).toFixed(2) + ')';
      g.fillRect((dr() * 15) | 0, (dr() * 15) | 0, 1 + (dr() * 3 | 0), 1);
    }
    g.fillStyle = 'rgba(216,164,110,.20)';
    g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1); g.fillRect(0, 7, 16, 1);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 积灰膜(透明底尘斑,贴在水平面上:太阳能板/飞船顶/裙环)---- */
  T.dustFilm = (function () {
    var c = canvas(64), g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    var dr = MARS.rng(60221023);
    // 大块软斑(径向渐变)
    for (var i = 0; i < 7; i++) {
      var bx = 8 + dr() * 48, by = 8 + dr() * 48, br = 9 + dr() * 16;
      var gr = g.createRadialGradient(bx, by, 1, bx, by, br);
      gr.addColorStop(0, 'rgba(206,150,102,' + (0.20 + dr() * 0.16).toFixed(2) + ')');
      gr.addColorStop(1, 'rgba(206,150,102,0)');
      g.fillStyle = gr; g.fillRect(bx - br, by - br, br * 2, br * 2);
    }
    // 细尘点
    for (var j = 0; j < 260; j++) {
      g.fillStyle = 'rgba(216,164,110,' + (0.08 + dr() * 0.25).toFixed(2) + ')';
      g.fillRect((dr() * 63) | 0, (dr() * 63) | 0, 1, 1);
    }
    var t = toTexture(c, { wrap: true });
    return t;
  })();

  /* ---- 暖光池 / 泛光光晕(径向渐变,加色混合用)---- */
  T.poolGlow = (function () {
    var c = canvas(64), g = c.getContext('2d');
    var gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, 'rgba(255,225,175,0.95)');
    gr.addColorStop(0.45, 'rgba(255,200,140,0.38)');
    gr.addColorStop(1, 'rgba(255,190,120,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return toTexture(c);
  })();

  /* ---- 着陆场烧蚀熏黑(径向焦痕,中心深、边缘散)---- */
  T.scorch = (function () {
    var c = canvas(128), g = c.getContext('2d');
    var gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(24,13,8,0.88)');
    gr.addColorStop(0.55, 'rgba(34,19,11,0.55)');
    gr.addColorStop(0.85, 'rgba(46,26,14,0.22)');
    gr.addColorStop(1, 'rgba(46,26,14,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    var dr = MARS.rng(1123);
    for (var i = 0; i < 300; i++) {   // 焦土颗粒,打破渐变的"画"感
      var a = dr() * Math.PI * 2, rr = Math.pow(dr(), 0.6) * 60;
      g.fillStyle = 'rgba(16,9,5,' + (0.12 + dr() * 0.3).toFixed(2) + ')';
      g.fillRect(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 1 + (dr() * 2 | 0), 1);
    }
    return toTexture(c);
  })();

  /* ---- 温室玻璃 ---- */
  T.glass = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 16, 16);
    g.fillStyle = '#9ed4c8'; g.globalAlpha = 0.55; g.fillRect(0, 0, 16, 16);
    g.globalAlpha = 1;
    g.strokeStyle = '#e8f5ef'; g.lineWidth = 2;
    g.strokeRect(1, 1, 14, 14);
    g.strokeStyle = '#ffffff88'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(2, 13); g.lineTo(13, 2); g.stroke();
    return toTexture(c, { wrap: true });
  })();

  /* ---- 屋顶（火星陶土瓦）---- */
  T.roof = (function () {
    var c = canvas(16), g = c.getContext('2d');
    var shades = ['#b5533a', '#a84833', '#c05f44'];
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    g.fillStyle = '#8e3f2c';
    for (var ry = 3; ry < 16; ry += 4) g.fillRect(0, ry, 16, 1);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 暖光窗（自发光）---- */
  T.window = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#ffcf8a'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#ffe2b0'; g.fillRect(2, 2, 12, 6); // 上半更亮
    g.fillStyle = '#f0b060'; g.fillRect(0, 7, 16, 1); g.fillRect(7, 0, 1, 16); // 十字窗棂
    return toTexture(c, { wrap: true });
  })();

  /* ---- 石板路 ---- */
  T.plate = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#c4a58c'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#b0907a'; g.fillRect(0, 0, 7, 7); g.fillRect(8, 8, 8, 8);
    g.fillStyle = '#9d8168'; g.fillRect(7, 0, 1, 16); g.fillRect(0, 7, 16, 1);
    px(g, 2, 10, 2, 1, '#d8bda6'); px(g, 12, 3, 2, 1, '#d8bda6');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 补给箱（橙白 + 警示纹 + MARS 字样）---- */
  T.crate = (function () {
    var c = canvas(32), g = c.getContext('2d');
    g.fillStyle = '#e8e2d5'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#d95f3b'; g.fillRect(0, 0, 32, 5); g.fillRect(0, 27, 32, 5);
    g.fillStyle = '#3a3a3a'; g.fillRect(0, 14, 32, 4);
    // MARS 像素字
    var M = [[0,0],[1,0],[2,0],[4,0],[5,0],[6,0],[0,1],[2,1],[4,1],[6,1],[0,2],[2,2],[3,2],[4,2],[6,2]];
    M.forEach(function (d) { px(g, 5 + d[0], 18 + d[1], 1, 1, '#3a3a3a'); });
    return toTexture(c);
  })();

  /* ---- 旗帜:星际联邦旗 (United Federation of Planets) ----
   * 【换旗 2026-12-03】按用户选定换成《星际迷航》星际联邦旗:
   * 联邦蓝底 + 中央白色徽记 —— 圆环内星空与主星,外环两枝
   * 橄榄枝(类联合国旗构图、带星星)。旗面比例 1.6:1 与旗杆上
   * 的旗布 (1.6×1.0) 一致,故单独用 256×160 画布矢量绘制,
   * 不走 16px 像素贴图,保证徽记在特写下可辨认。 */
  T.flag = (function () {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 160;
    var g = c.getContext('2d');
    var CX = 128, CY = 80;
    // 联邦蓝底 + 极淡的星点缀(底纹,不抢徽记)
    g.fillStyle = '#2b4396'; g.fillRect(0, 0, 256, 160);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    [[18, 22], [238, 30], [30, 132], [228, 126], [52, 66], [206, 92], [96, 18], [168, 140]].forEach(function (s) {
      g.fillRect(s[0], s[1], 2, 2);
    });
    function star5(cx, cy, r, color) {
      g.fillStyle = color;
      g.beginPath();
      for (var i = 0; i < 10; i++) {
        var rr = (i % 2 === 0) ? r : r * 0.42;
        var a = -Math.PI / 2 + i * Math.PI / 5;
        var x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.closePath(); g.fill();
    }
    function sparkle(cx, cy, r, color) {   // 四角主星(联邦徽记中央的大星芒)
      g.fillStyle = color;
      g.beginPath();
      g.moveTo(cx, cy - r); g.quadraticCurveTo(cx, cy, cx + r, cy);
      g.quadraticCurveTo(cx, cy, cx, cy + r); g.quadraticCurveTo(cx, cy, cx - r, cy);
      g.quadraticCurveTo(cx, cy, cx, cy - r);
      g.closePath(); g.fill();
    }
    // —— 橄榄枝:左右两枝沿圆弧上扬,叶为白色椭圆,底部交汇系结
    g.fillStyle = '#ffffff';
    [-1, 1].forEach(function (side) {
      for (var k = 0; k < 7; k++) {
        var t = k / 6;                       // 0=枝梢(近顶部) → 1=枝根(底部)
        var ang = Math.PI * (0.62 + 0.30 * t);   // 沿左侧/右侧圆弧自上而下
        var ex = CX + side * Math.cos(ang) * 52;
        var ey = CY - Math.sin(ang) * 52 * 0.92 + 26 * t;
        g.save();
        g.translate(ex, ey);
        g.rotate(side * (0.7 - 0.5 * t));
        g.beginPath();
        g.ellipse(0, 0, 8.5 - t * 2.5, 3.0, 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
      // 枝干弧线
      g.strokeStyle = '#ffffff'; g.lineWidth = 2.4;
      g.beginPath();
      g.arc(CX, CY + 4, 55, Math.PI * (side < 0 ? 0.58 : 0.08), Math.PI * (side < 0 ? 0.92 : 0.42), side < 0);
      g.stroke();
    });
    g.fillRect(CX - 7, CY + 52, 14, 3.4);    // 底部系结
    // —— 中央徽记:白色圆环 + 内圈星空
    g.strokeStyle = '#ffffff'; g.lineWidth = 3.4;
    g.beginPath(); g.arc(CX, CY, 40, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#22377c';
    g.beginPath(); g.arc(CX, CY, 38, 0, Math.PI * 2); g.fill();
    // 环内小星:沿内环一圈 + 散布
    for (var s2 = 0; s2 < 12; s2++) {
      var sa = s2 / 12 * Math.PI * 2 + 0.26;
      star5(CX + Math.cos(sa) * 29, CY + Math.sin(sa) * 29, 3.4, '#ffffff');
    }
    [[-14, -16], [16, -10], [-18, 8], [12, 16], [0, 24], [-6, -26]].forEach(function (s3) {
      star5(CX + s3[0], CY + s3[1], 2.4, 'rgba(255,255,255,0.9)');
    });
    // 轨道弧(徽记下部的行星轨道线)+ 中央主星芒
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.2;
    g.beginPath(); g.ellipse(CX, CY + 6, 27, 9.5, -0.32, 0, Math.PI * 2); g.stroke();
    sparkle(CX, CY - 4, 15, '#ffffff');
    star5(CX, CY - 4, 4.2, '#ffffff');
    return toTexture(c);
  })();

  /* ---- 天线反射面 ---- */
  T.dish = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#d8d3c8'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#c2bcad';
    for (var i = 2; i < 16; i += 4) { g.fillRect(i, 0, 1, 16); g.fillRect(0, i, 16, 1); }
    g.fillStyle = '#8f8a7d'; g.fillRect(0, 0, 16, 1); g.fillRect(0, 15, 16, 1);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 轮胎 ---- */
  T.wheel = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#2e2b28'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#4a4440';
    for (var x = 1; x < 16; x += 3) g.fillRect(x, 0, 1, 16);
    g.fillStyle = '#8d8d92'; g.fillRect(0, 0, 16, 2); g.fillRect(0, 14, 16, 2);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 仪器屏幕（科研穹顶终端）---- */
  T.screen = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#071511'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#2ee89a';
    g.fillRect(1, 2, 10, 1); g.fillRect(1, 5, 7, 1);
    g.fillRect(1, 8, 12, 1); g.fillRect(1, 11, 5, 1);
    g.fillStyle = '#8ffcc0'; g.fillRect(12, 12, 2, 2);
    g.fillStyle = '#0d2620'; g.fillRect(0, 15, 16, 1);
    return toTexture(c, { wrap: true });
  })();

  /* ---- Trunk（龙飞船货舱）格纹 ---- */
  T.trunk = (function () {
    var c = canvas(16), g = c.getContext('2d');
    g.fillStyle = '#a8a49c'; g.fillRect(0, 0, 16, 16);
    g.fillStyle = '#98948c';
    for (var i = 0; i < 16; i += 5) g.fillRect(i, 0, 2, 16);
    g.fillStyle = '#b8b4ac'; g.fillRect(0, 0, 16, 2);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 发动机热护底 ---- */
  T.shield = (function () {
    var c = canvas(16), g = c.getContext('2d');
    var shades = ['#2b2724', '#332e2a', '#231f1c'];
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    return toTexture(c, { wrap: true });
  })();

  /* ---- 星球纹理：远景火星球（轨道阶段看的那颗大星球）---- */
  T.marsBall = (function () {
    var c = canvas(256), g = c.getContext('2d');
    var rng2 = MARS.rng(77);
    // 底色
    g.fillStyle = '#a8502e'; g.fillRect(0, 0, 256, 256);
    for (var i = 0; i < 2200; i++) { // 大块噪斑
      var x = rng2() * 256, y = rng2() * 256, r = 2 + rng2() * 9;
      g.fillStyle = ['#b4603a', '#c06a42', '#93401f', '#7c3418'][(rng2() * 4) | 0];
      g.fillRect(x | 0, y | 0, r | 0, r | 0);
    }
    // 暗色玄武岩斑
    for (var j = 0; j < 30; j++) {
      var x2 = rng2() * 256, y2 = rng2() * 256, r2 = 5 + rng2() * 26;
      g.fillStyle = 'rgba(90,40,20,.5)';
      g.fillRect(x2 | 0, y2 | 0, r2 | 0, (r2 * .6) | 0);
    }
    // 极冠（顶部白）
    g.fillStyle = 'rgba(255,250,240,.85)';
    g.fillRect(0, 0, 256, 14);
    for (var k = 0; k < 60; k++) {
      g.fillRect((rng2() * 256) | 0, 10 + (rng2() * 10) | 0, 3 + (rng2() * 8) | 0, 4);
    }
    // 水手谷（一道斜暗缝）
    g.fillStyle = 'rgba(70,30,15,.55)';
    g.save(); g.translate(70, 140); g.rotate(-.4); g.fillRect(0, 0, 150, 12); g.restore();
    return toTexture(c);
  })();

  /* ---- 太阳 sprite ---- */
  T.sunSprite = (function () {
    var c = canvas(64), g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
    grad.addColorStop(0, 'rgba(255,252,240,1)');
    grad.addColorStop(0.25, 'rgba(255,240,210,.9)');
    grad.addColorStop(0.6, 'rgba(255,215,160,.28)');
    grad.addColorStop(1, 'rgba(255,200,140,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    return toTexture(c);
  })();

  /* ---- 地球 sprite（从火星看的"昏星"）---- */
  T.earthSprite = (function () {
    var c = canvas(64), g = c.getContext('2d');
    var grad = g.createRadialGradient(30, 26, 2, 32, 32, 26);
    grad.addColorStop(0, 'rgba(220,242,255,1)');
    grad.addColorStop(0.4, 'rgba(150,200,240,.95)');
    grad.addColorStop(0.7, 'rgba(90,150,220,.35)');
    grad.addColorStop(1, 'rgba(70,130,200,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    return toTexture(c);
  })();

  /* ---- 尘土粒子 sprite(细粒沙尘)----
   * 不再是平滑的径向渐变圆团(单颗看着像棉絮):上百颗微粒抱成
   * 一簇,边缘参差、内部疏密不均 —— 单颗是砂砾感,成片是扬尘 */
  T.dustSprite = (function () {
    var c = canvas(64), g = c.getContext('2d');
    for (var i = 0; i < 140; i++) {
      var a = Math.random() * Math.PI * 2;
      var r = Math.pow(Math.random(), 0.62) * 25;
      var x = 32 + Math.cos(a) * r, y = 32 + Math.sin(a) * r * 0.94;
      var s = 0.7 + Math.random() * 1.8;
      g.fillStyle = 'rgba(255,236,214,' + (0.22 + Math.random() * 0.62).toFixed(2) + ')';
      g.fillRect(x, y, s, s * (0.55 + Math.random() * 0.8));
    }
    return toTexture(c);
  })();

  /* ---- 风沙流纹 sprite(环境风沙层专用)----
   * 数道横向拉长的薄雾带:两端收尖、上下参差、带间夹细粒 ——
   * 随风平流时呈条纹/雾状流动,而不是一团团圆滚滚的棉花球 */
  T.dustStreak = (function () {
    var c = canvas(128), g = c.getContext('2d');
    for (var i = 0; i < 7; i++) {
      var y0 = 20 + Math.random() * 88;
      var len = 72 + Math.random() * 52;
      var x0 = 64 - len / 2 + (Math.random() * 16 - 8);
      var th = 2.2 + Math.random() * 5.5;
      var grad = g.createLinearGradient(x0, 0, x0 + len, 0);
      grad.addColorStop(0, 'rgba(255,233,206,0)');
      grad.addColorStop(0.22, 'rgba(255,233,206,.30)');
      grad.addColorStop(0.58, 'rgba(255,233,206,.46)');
      grad.addColorStop(1, 'rgba(255,233,206,0)');
      g.fillStyle = grad;
      for (var k = 0; k < 3; k++) {
        g.globalAlpha = 0.55 - k * 0.15;
        var hh = th * (1 + k * 0.9);
        g.fillRect(x0, y0 - hh / 2, len, hh);
      }
      g.globalAlpha = 1;
    }
    for (var j = 0; j < 46; j++) {
      var sx = 14 + Math.random() * 100, sy = 18 + Math.random() * 92;
      var ss = 0.7 + Math.random() * 1.6;
      g.fillStyle = 'rgba(255,236,214,' + (0.2 + Math.random() * 0.5).toFixed(2) + ')';
      g.fillRect(sx, sy, ss, ss * 0.6);
    }
    return toTexture(c);
  })();

  /* ---- 火焰粒子 sprite ---- */
  T.flameSprite = (function () {
    var c = canvas(32), g = c.getContext('2d');
    var grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
    grad.addColorStop(0, 'rgba(255,255,240,1)');
    grad.addColorStop(0.35, 'rgba(255,200,120,.85)');
    grad.addColorStop(0.7, 'rgba(255,140,60,.35)');
    grad.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = grad; g.fillRect(0, 0, 32, 32);
    return toTexture(c);
  })();

  /* ===================== 基地新版贴图 ===================== */

  /* ---- 基地金属地板(六边形蜂巢面板 + 铆钉)---- */
  T.hexFloor = (function () {
    var c = canvas(64), g = c.getContext('2d');
    g.fillStyle = '#8f9298'; g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#7d8087'; g.fillRect(0, 0, 64, 3);
    g.fillStyle = '#a0a3aa'; g.fillRect(0, 61, 64, 3);
    // 六边形轮廓(简化为两个偏移的菱形环)
    g.strokeStyle = '#5f6268'; g.lineWidth = 1;
    g.strokeRect(1.5, 3.5, 61, 57);
    g.strokeStyle = '#6c6f75';
    g.beginPath(); g.moveTo(32, 4); g.lineTo(58, 18); g.lineTo(58, 46); g.lineTo(32, 60); g.lineTo(6, 46); g.lineTo(6, 18); g.closePath(); g.stroke();
    g.beginPath(); g.moveTo(32, 14); g.lineTo(48, 23); g.lineTo(48, 41); g.lineTo(32, 50); g.lineTo(16, 41); g.lineTo(16, 23); g.closePath(); g.stroke();
    // 角点铆钉 + 中央警示点
    [[6, 18], [58, 18], [6, 46], [58, 46], [32, 4], [32, 60]].forEach(function (d) { px(g, d[0], d[1] - 1, 1, 1, '#4a4d52'); });
    px(g, 31, 31, 2, 2, '#c8843c');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 中央广场圆盘图案(环形文字 + 同心环)---- */
  T.floorRing = (function () {
    var S = 512, c = canvas(S), g = c.getContext('2d');
    var cx = S / 2;
    g.fillStyle = '#33383f'; g.fillRect(0, 0, S, S);
    // 同心环
    g.strokeStyle = '#49a8c9'; g.lineWidth = 3;
    [248, 236, 130, 118, 76].forEach(function (r) { g.beginPath(); g.arc(cx, cx, r, 0, Math.PI * 2); g.stroke(); });
    g.strokeStyle = '#2c3036'; g.lineWidth = 8;
    g.beginPath(); g.arc(cx, cx, 200, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cx, 160, 0, Math.PI * 2); g.stroke();
    // 环形文字
    function ringText(str, radius, size, color) {
      g.save();
      g.translate(cx, cx);
      g.fillStyle = color;
      g.font = 'bold ' + size + 'px Consolas, monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      var step = Math.PI * 2 / str.length;
      for (var i = 0; i < str.length; i++) {
        g.save();
        g.rotate(i * step);
        g.translate(0, -radius);
        g.fillText(str[i], 0, 0);
        g.restore();
      }
      g.restore();
    }
    ringText('MAYFLOWER · FIRST HUMAN SETTLEMENT OFF EARTH · ', 218, 26, '#8fd8f0');
    ringText('UTOPIA PLANITIA · EST. 2026 · PRESSURE OK · ', 152, 20, '#6fa8bd');
    // 中心:火箭图形
    g.fillStyle = '#8fd8f0';
    g.save(); g.translate(cx, cx);
    g.beginPath(); g.moveTo(0, -34); g.lineTo(14, 6); g.lineTo(6, 6); g.lineTo(6, 20); g.lineTo(-6, 20); g.lineTo(-6, 6); g.lineTo(-14, 6); g.closePath(); g.fill();
    g.fillStyle = '#c8843c';
    g.beginPath(); g.moveTo(-6, 22); g.lineTo(0, 40); g.lineTo(6, 22); g.closePath(); g.fill();
    g.restore();
    return toTexture(c);
  })();

  /* ---- 穹顶玻璃格线(透明底 + 青色网线,叠加在玻璃上)---- */
  T.domeLine = (function () {
    var c = canvas(128), g = c.getContext('2d');
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(150,220,255,0.55)'; g.lineWidth = 2;
    g.strokeRect(1, 1, 126, 126);
    g.strokeStyle = 'rgba(150,220,255,0.22)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.stroke();
    g.beginPath(); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke();
    // 角上小标记
    g.fillStyle = 'rgba(150,220,255,0.5)';
    px(g, 2, 2, 4, 4, 'rgba(160,230,255,.6)');
    px(g, 122, 122, 4, 4, 'rgba(160,230,255,.6)');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 拉丝不锈钢(Cybertruck 车身)---- */
  T.steel = (function () {
    var c = canvas(64), g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 64, 0);
    grad.addColorStop(0, '#aeb3ba'); grad.addColorStop(.5, '#c9ced6'); grad.addColorStop(1, '#9299a3');
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    // 拉丝纹理
    for (var i = 0; i < 90; i++) {
      var y = (rng() * 64) | 0, w = 8 + rng() * 30, x = (rng() * 64) | 0;
      g.fillStyle = rng() > .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.05)';
      g.fillRect(x, y, w, 1);
    }
    // 棱线高光
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 6, 64, 2);
    g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 52, 64, 2);
    // 薄灰:不锈钢在火星上也蒙尘,细点 + 下缘沉积
    for (var j = 0; j < 130; j++) {
      g.fillStyle = 'rgba(206,150,102,' + (0.05 + rng() * 0.13).toFixed(2) + ')';
      g.fillRect((rng() * 63) | 0, (rng() * 63) | 0, 1, 1);
    }
    g.fillStyle = 'rgba(206,150,102,.10)'; g.fillRect(0, 58, 64, 6);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 地毯(双色编织格)---- */
  T.carpet = (function () {
    var c = canvas(32), g = c.getContext('2d');
    g.fillStyle = '#8c4a3c'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#a05a48';
    for (var y = 0; y < 32; y += 8) for (var x = (y / 8 % 2) * 8; x < 32; x += 16) g.fillRect(x, y, 8, 8);
    g.fillStyle = '#703a2e';
    for (var j = 0; j < 40; j++) px(g, (rng() * 31) | 0, (rng() * 31) | 0, 1, 1, 'rgba(60,28,22,.5)');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 树叶(植被球体贴图,dome.js 地球树 / living.js 盆栽 / 温室作物共用)---- */
  T.leaf = (function () {
    var c = canvas(16), g = c.getContext('2d');
    var shades = ['#4f9e4f', '#439343', '#57aa57', '#3c8a3c'];
    for (var y = 0; y < 16; y++) for (var x = 0; x < 16; x++) {
      px(g, x, y, 1, 1, shades[(rng() * shades.length) | 0]);
    }
    // 高光叶 + 深斑
    px(g, 3, 4, 2, 1, '#6dbb6d'); px(g, 11, 9, 2, 1, '#6dbb6d');
    px(g, 6, 12, 1, 1, '#2e7a2e'); px(g, 13, 2, 1, 1, '#2e7a2e');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 书脊条(书带贴图,分 4 个色系)---- */
  function bookRow(seed, palette) {
    var c = canvas(64), g = c.getContext('2d');
    var r2 = MARS.rng(seed);
    var x = 0;
    g.fillStyle = '#2a2320'; g.fillRect(0, 0, 64, 64);
    while (x < 64) {
      var w = 3 + (r2() * 5 | 0);
      var col = palette[(r2() * palette.length) | 0];
      g.fillStyle = col;
      g.fillRect(x, 6, w, 56);
      // 书脊细节:上下压线 + 小标
      g.fillStyle = 'rgba(255,255,255,.25)';
      g.fillRect(x, 10, w, 2); g.fillRect(x, 54, w, 2);
      if (r2() > .5) px(g, x + 1, 26 + (r2() * 12 | 0), 1, 3, 'rgba(255,255,255,.35)');
      // 随机一本"倒放"
      x += w + (r2() > .8 ? 2 : 0);
    }
    // 阴影缝
    g.fillStyle = 'rgba(0,0,0,.35)';
    for (var k = 4; k < 64; k += 8) g.fillRect(k, 0, 1, 64);
    return toTexture(c, { wrap: true });
  }
  T.bookA = bookRow(11, ['#c94f3d', '#e0803a', '#d9b23f', '#8f3a2c', '#b5533a']);
  T.bookB = bookRow(22, ['#3d6fc9', '#3fa08f', '#7a4fc9', '#2c6e8f', '#4a8fd9']);
  T.bookC = bookRow(33, ['#8a5a3a', '#a8795a', '#6e4a34', '#c9a06f', '#7d5a42']);
  T.bookD = bookRow(44, ['#49a8c9', '#5ad0c9', '#7ac9e8', '#3a8f8a', '#c9e8f0']);

  /* ---- 木纹(书架 / 家具点缀)---- */
  T.wood = (function () {
    var c = canvas(32), g = c.getContext('2d');
    g.fillStyle = '#8a5a36'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#7a4c2c';
    for (var y = 2; y < 32; y += 6) g.fillRect(0, y, 32, 2);
    for (var i = 0; i < 26; i++) px(g, (rng() * 31) | 0, (rng() * 31) | 0, 2, 1, '#9c6a42');
    return toTexture(c, { wrap: true });
  })();

  /* ---- 气闸门(黄黑警示条)---- */
  T.hazard = (function () {
    var c = canvas(32), g = c.getContext('2d');
    g.fillStyle = '#d9b23f'; g.fillRect(0, 0, 32, 32);
    g.fillStyle = '#2a2a2a';
    for (var i = -32; i < 32; i += 16) {
      g.save(); g.translate(i, 0);
      g.beginPath(); g.moveTo(0, 32); g.lineTo(8, 32); g.lineTo(24, 0); g.lineTo(16, 0); g.closePath(); g.fill();
      g.restore();
    }
    return toTexture(c, { wrap: true });
  })();

  /* ---- 火星天空环境贴图(金属反射用,equirect)---- */
  T.env = (function () {
    var c = document.createElement('canvas');
    c.width = 256; c.height = 128;
    var g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, '#5a3a4a');      // 天顶暗紫
    grad.addColorStop(0.40, '#c9815a');    // 中层橙
    grad.addColorStop(0.50, '#e8a26a');   // 地平线亮橙
    grad.addColorStop(0.52, '#8a4227');   // 地面
    grad.addColorStop(1, '#5e2e1c');      // 地面深处
    g.fillStyle = grad; g.fillRect(0, 0, 256, 128);
    // 太阳亮斑(右前方向,与场景太阳一致)
    var sun = g.createRadialGradient(88, 44, 2, 88, 44, 26);
    sun.addColorStop(0, 'rgba(255,250,235,1)');
    sun.addColorStop(0.4, 'rgba(255,235,200,.6)');
    sun.addColorStop(1, 'rgba(255,235,200,0)');
    g.fillStyle = sun; g.fillRect(0, 0, 256, 128);
    // 地面噪声(反射不至于一马平川)
    var r3 = MARS.rng(555);
    for (var i = 0; i < 220; i++) {
      g.fillStyle = r3() > .5 ? 'rgba(0,0,0,.05)' : 'rgba(255,220,180,.05)';
      g.fillRect((r3() * 256) | 0, (66 + r3() * 60) | 0, 3 + r3() * 6, 2);
    }
    var t = new THREE.CanvasTexture(c);
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  /* ============================================================
   * MAYFLOWER 写实覆盖层(在场景构建前替换关键贴图)
   * · 土壤/岩石:256px 多倍频连续噪声(值噪声插值),铁锈色分层 + 玄武岩碎石 + 尘埃漂移纹
   * · regolithPrint:3D 打印风化层栖息舱的层纹(逐层堆叠 + 粗糙度变化 + 蒙尘渐变)
   * ============================================================ */
  function vnoise(size, cells, seed) {
    var r = MARS.rng(seed), grid = [], i;
    for (i = 0; i < cells * cells; i++) grid.push(r());
    var c = canvas(size), g = c.getContext('2d'), img = g.createImageData(size, size);
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var fx = x / size * cells, fy = y / size * cells;
      var x0 = Math.floor(fx) % cells, y0 = Math.floor(fy) % cells;
      var x1 = (x0 + 1) % cells, y1 = (y0 + 1) % cells;
      var tx = fx - Math.floor(fx), ty = fy - Math.floor(fy);
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      var v = grid[y0 * cells + x0] * (1 - tx) * (1 - ty) + grid[y0 * cells + x1] * tx * (1 - ty) +
              grid[y1 * cells + x0] * (1 - tx) * ty + grid[y1 * cells + x1] * tx * ty;
      var idx = (y * size + x) * 4;
      img.data[idx + 3] = 255; img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = Math.round(v * 255);
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  function blendSoil(base, dark, seed) {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    var layers = [[4, 0.50], [9, 0.30], [22, 0.20], [48, 0.13]];
    for (var li = 0; li < layers.length; li++) {
      var n = vnoise(S, layers[li][0], seed + li * 131);
      g.globalAlpha = layers[li][1]; g.globalCompositeOperation = 'overlay';
      g.drawImage(n, 0, 0);
    }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    var r = MARS.rng(seed + 999), i, x, y;
    for (i = 0; i < 260; i++) {           // 玄武岩碎石(深色棱角块)
      x = r() * S; y = r() * S;
      g.fillStyle = 'rgba(52,32,24,' + (0.25 + r() * 0.4).toFixed(2) + ')';
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1 + r() * 3, y + r() * 2); g.lineTo(x + r() * 2, y + 1 + r() * 3); g.closePath(); g.fill();
    }
    for (i = 0; i < 130; i++) {           // 亮尘斑(细尘沉积)
      x = r() * S; y = r() * S;
      g.fillStyle = 'rgba(232,178,128,' + (0.05 + r() * 0.10).toFixed(2) + ')';
      g.beginPath(); g.ellipse(x, y, 3 + r() * 9, 1.5 + r() * 3, r() * 3.2, 0, 6.3); g.fill();
    }
    g.fillStyle = dark;                   // 保持接口兼容(未用变量防 lint 误报)
    return toTexture(c, { wrap: true });
  }
  T.soil = blendSoil('#a55736', '#7a3a22', 7701);
  T.soilDark = blendSoil('#6e3520', '#4c2415', 8802);
  T.rock = blendSoil('#5d3b2b', '#3c2519', 9903);
  T.regolithPrint = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#9c5a38'; g.fillRect(0, 0, S, S);
    var r = MARS.rng(4242);
    for (var y = 0; y < S; y += 4) {       // 打印层纹:每层 4px,层间深浅与错位
      g.fillStyle = 'rgba(60,30,16,' + (0.10 + r() * 0.14).toFixed(2) + ')';
      g.fillRect(0, y + 3, S, 1);
      g.fillStyle = 'rgba(255,205,160,' + (0.05 + r() * 0.08).toFixed(2) + ')';
      g.fillRect(0, y, S, 1);
      for (var x = 0; x < S; x += 7) if (r() > 0.6) { g.fillStyle = 'rgba(70,38,20,.18)'; g.fillRect(x, y, 2, 3); }
    }
    var grad = g.createLinearGradient(0, 0, 0, S);   // 底部蒙尘更厚
    grad.addColorStop(0, 'rgba(226,170,120,0.05)');
    grad.addColorStop(1, 'rgba(226,170,120,0.30)');
    g.fillStyle = grad; g.fillRect(0, 0, S, S);
    return toTexture(c, { wrap: true });
  })();

  /* ---- 写实织物(服装用:细密经纬编织,浅底便于颜色染色)---- */
  T.fabric = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#e8e4de'; g.fillRect(0, 0, S, S);
    var r = MARS.rng(8181);
    for (var y = 0; y < S; y += 2) {
      g.fillStyle = (y % 4 === 0) ? 'rgba(0,0,0,0.055)' : 'rgba(255,255,255,0.05)';
      g.fillRect(0, y, S, 1);
    }
    for (var x = 0; x < S; x += 2) {
      g.fillStyle = (x % 4 === 0) ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.035)';
      g.fillRect(x, 0, 1, S);
    }
    for (var i = 0; i < 900; i++) {
      g.fillStyle = 'rgba(90,70,55,' + (0.02 + r() * 0.05).toFixed(2) + ')';
      g.fillRect((r() * S) | 0, (r() * S) | 0, 1 + (r() * 2 | 0), 1);
    }
    var tx = toTexture(c, { wrap: true });
    tx.repeat.set(3, 2);
    return tx;
  })();

  /* ---- EVA 宇航服绗缝布(菱格压线 + 轻微使用痕迹)---- */
  T.suitQuilt = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#f2efe8'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(120,112,100,0.35)'; g.lineWidth = 1.5;
    for (var d = -S; d < S * 2; d += 32) {
      g.beginPath(); g.moveTo(d, 0); g.lineTo(d + S, S); g.stroke();
      g.beginPath(); g.moveTo(d + S, 0); g.lineTo(d, S); g.stroke();
    }
    var r = MARS.rng(4243);
    for (var i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(160,120,85,' + (0.02 + r() * 0.05).toFixed(2) + ')';
      g.beginPath(); g.ellipse(r() * S, r() * S, 2 + r() * 7, 1 + r() * 3, r() * 3, 0, 6.3); g.fill();
    }
    var tx = toTexture(c, { wrap: true });
    tx.repeat.set(2, 2);
    return tx;
  })();

  /* ---- 头发丝纹理(居民细化:近白底 + 深浅发丝流向,材质 color 染色)----
   * 用作头发的 map + bumpMap:发丝顺长度方向成束,有高光丝与阴影丝,
   * 近看不再是光滑色块,而是一束束头发的质感。 */
  T.hairStrand = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#cfc8c2'; g.fillRect(0, 0, S, S);
    var r = MARS.rng(90210);
    for (var i = 0; i < 620; i++) {           // 发丝:竖向细线,明暗随机,长度不一
      var x = r() * S, y0 = r() * S * 0.4, len = 30 + r() * 90;
      var light = r();
      g.strokeStyle = light > 0.62 ? 'rgba(255,250,240,' + (0.16 + r() * 0.22).toFixed(2) + ')' :
        (light > 0.3 ? 'rgba(70,55,45,' + (0.10 + r() * 0.16).toFixed(2) + ')' :
          'rgba(20,14,10,' + (0.14 + r() * 0.20).toFixed(2) + ')');
      g.lineWidth = r() > 0.85 ? 1.6 : 1;
      g.beginPath();
      g.moveTo(x, y0);
      g.quadraticCurveTo(x + (r() - 0.5) * 7, y0 + len * 0.5, x + (r() - 0.5) * 4, y0 + len);
      g.stroke();
    }
    for (var j = 0; j < 26; j++) {            // 发束分隔:几道更深的纵向沟
      var gx = r() * S;
      g.fillStyle = 'rgba(30,20,14,0.20)';
      g.fillRect(gx, 0, 1.4, S);
    }
    var tx = toTexture(c, { wrap: true });
    tx.repeat.set(2, 1);
    return tx;
  })();

  /* ---- 皮肤微细节(居民细化:毛孔级噪点 + 轻微肤色起伏,只作 bumpMap)---- */
  T.skinDetail = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    var r = MARS.rng(60221);
    for (var i = 0; i < 5200; i++) {          // 毛孔:细小暗点 + 零星亮点
      var v = r();
      g.fillStyle = v > 0.5 ? 'rgba(58,58,58,' + (0.05 + r() * 0.13).toFixed(2) + ')' :
        'rgba(198,198,198,' + (0.05 + r() * 0.10).toFixed(2) + ')';
      g.fillRect((r() * S) | 0, (r() * S) | 0, 1, 1);
    }
    for (var j = 0; j < 40; j++) {            // 极淡的表情纹/法令纹方向的软沟
      g.strokeStyle = 'rgba(70,70,70,' + (0.04 + r() * 0.05).toFixed(2) + ')';
      g.lineWidth = 1;
      var x = r() * S, y = r() * S;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 8 + r() * 22, y + (r() - 0.5) * 6); g.stroke();
    }
    var tx = toTexture(c, { wrap: true });
    tx.repeat.set(2, 2);
    return tx;
  })();

  /* ---- 服装褶皱(居民细化:软褶 + 缝线阴影,只作 bumpMap 叠在 fabric 上)---- */
  T.wrinkle = (function () {
    var S = 256, c = canvas(S), g = c.getContext('2d');
    g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
    var r = MARS.rng(41717);
    for (var i = 0; i < 46; i++) {            // 随机软褶:亮脊 + 暗谷成对
      var x = r() * S, y = r() * S, len = 26 + r() * 80, ang = (r() - 0.5) * 1.1 + (r() > 0.6 ? Math.PI / 2 : 0);
      var dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
      g.strokeStyle = 'rgba(200,200,200,' + (0.10 + r() * 0.13).toFixed(2) + ')';
      g.lineWidth = 1.6 + r() * 2.2;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dx, y + dy); g.stroke();
      g.strokeStyle = 'rgba(52,52,52,' + (0.10 + r() * 0.14).toFixed(2) + ')';
      g.beginPath(); g.moveTo(x + 2.4, y + 1.4); g.lineTo(x + dx + 2.4, y + dy + 1.4); g.stroke();
    }
    for (var j = 0; j < 700; j++) {           // 布面颗粒,防褶皱浮在光面上
      g.fillStyle = 'rgba(' + (r() > 0.5 ? '210,210,210' : '60,60,60') + ',' + (0.04 + r() * 0.06).toFixed(2) + ')';
      g.fillRect((r() * S) | 0, (r() * S) | 0, 1.4, 1.4);
    }
    var tx = toTexture(c, { wrap: true });
    tx.repeat.set(2, 2);
    return tx;
  })();

  /* ============================================================
   * 真实素材层(写实升级:程序纹理 → NASA 实拍照片)
   * · ground.jpg / rock.jpg:毅力号 Mastcam-Z 首幅 360° 全景
   *   (NASA PIA24264,2021-02,杰泽罗撞击坑)中的地表/岩石区域裁切
   * · env.jpg / env_night.jpg:同一幅全景合成的等距柱状环境图
   *   (昼/夜两版),main.js 用它做 PMREM 环境光
   * · marsball.jpg:NASA PIA00407 水手谷半球镶嵌影像
   *   (轨道阶段的远景火星球)
   * · 天空昼间色带(地平线/中层/天顶)亦按该全景实测采样,
   *   写在 mars.js 的 DAY_H / DAY_M / DAY_T 里
   * 加载失败时把纹理图源换回程序画布兜底,场景不受影响。
   * ============================================================ */
  var _loader = new THREE.TextureLoader();
  function photoTex(path, fallback, opts) {
    opts = opts || {};
    var t = _loader.load(path, undefined, undefined, function () {
      if (fallback && fallback.image) { t.image = fallback.image; t.needsUpdate = true; }
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (opts.mirror) { t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; }
    else if (opts.wrap) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
    if (opts.equirect) t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  }
  /* 地表:实拍岩土照片(镜像平铺藏接缝),地形材质在 mars.js 里引用 */
  T.groundPhoto = photoTex('assets/img/ground.jpg', T.soil, { mirror: true });
  T.groundPhoto.repeat.set(30, 30);
  /* 岩石:实拍岩石区裁切,覆盖程序版(材质构建时引用同一纹理对象) */
  T.rock = photoTex('assets/img/rock.jpg', T.rock, { mirror: true });
  /* 远景火星球:真实半球镶嵌图,覆盖程序版。
   * 注意:这张 PIA00407 是「圆盘照片」(黑底上的半球正射视图),
   * 只能贴平面(居住穹顶的海报就是这么用的);直接贴到球面上,
   * 照片四角的黑色太空会被裹上球面 —— 全息台那颗火星的黑斑
   * 就是这么来的。贴球面必须用等距圆柱(2:1)全图,见 marsGlobe。 */
  T.marsBall = photoTex('assets/img/marsball.jpg', T.marsBall, {});
  /* 球面火星贴图(等距圆柱 1024×512):把圆盘照片按正射投影
   * 反算经纬度重采样到全图上 —— 正半球是照片原貌,背半球用
   * 镜像补齐(全息台/远景球是示意模型,镜像保证接缝连续、无
   * 黑斑;极冠、水手谷、大流沙等标志地貌都在正半球原样保留)。
   * 供全息台(dome.js)与轨道阶段远景球(mars.js)使用。 */
  T.marsGlobe = (function () {
    var W = 1024, H = 512;
    var c = canvas(W); c.height = H;
    var g = c.getContext('2d');
    g.fillStyle = '#a8502e'; g.fillRect(0, 0, W, H);   // 照片到位前的占位底色
    var tex = toTexture(c, { wrap: true });
    var img = new Image();
    img.onload = function () {
      var S = 1024;
      var dc = canvas(S);
      var dg = dc.getContext('2d');
      dg.drawImage(img, 0, 0, S, S);
      var src;
      try { src = dg.getImageData(0, 0, S, S).data; } catch (e) { return; }
      var out = g.createImageData(W, H);
      var od = out.data;
      var CX = S / 2, CY = S / 2, RAD = S * 0.492;   // 圆盘在照片中的圆心/半径
      for (var y = 0; y < H; y++) {
        var lat = (0.5 - y / H) * Math.PI;
        var sl = Math.sin(lat), cl = Math.cos(lat);
        for (var x = 0; x < W; x++) {
          var lon = (x / W - 0.5) * Math.PI * 2;
          if (lon > Math.PI / 2 || lon < -Math.PI / 2) {   // 背半球:镜像回正半球采样
            lon = (lon > 0 ? Math.PI : -Math.PI) - lon;
          }
          /* 正射投影:圆盘上一点 = (cosφ·sinλ, sinφ) */
          var px = CX + RAD * cl * Math.sin(lon);
          var py = CY - RAD * sl;
          var ix = px | 0, iy = py | 0;
          if (ix < 0) ix = 0; if (iy < 0) iy = 0;
          if (ix >= S) ix = S - 1; if (iy >= S) iy = S - 1;
          var si = (iy * S + ix) * 4, di = (y * W + x) * 4;
          var rr = src[si], gg = src[si + 1], bb = src[si + 2];
          if (rr + gg + bb < 24) { rr = 168; gg = 80; bb = 46; }  // 万一采到盘外黑边,用火星底色兜底
          od[di] = rr; od[di + 1] = gg; od[di + 2] = bb; od[di + 3] = 255;
        }
      }
      g.putImageData(out, 0, 0);
      tex.needsUpdate = true;
    };
    img.src = 'assets/img/marsball.jpg';
    return tex;
  })();
  /* 环境贴图(昼/夜):PMREM 输入,main.js 读取 */
  T.envPhoto = photoTex('assets/img/env.jpg', null, { equirect: true });
  T.envNightPhoto = photoTex('assets/img/env_night.jpg', null, { equirect: true });

  /* ---- 叶面 PBR 贴图(256px:主脉 + 羽状侧脉 + 叶肉渐变 + 斑驳)----
   * 供 MARS.botany 的单叶材质做 map + bumpMap:叶面有脉络、有起伏,
   * 不再是 T.leaf 那种纯色噪点糊在球上。UV 约定:u 跨叶宽(0=左缘,
   * 0.5=主脉,1=右缘),v 沿叶长(0=叶柄,1=叶尖)。 */
  T.leafVein = (function () {
    var c = canvas(256), g = c.getContext('2d');
    var grad = g.createLinearGradient(0, 256, 0, 0);
    grad.addColorStop(0, '#2c7030');
    grad.addColorStop(0.45, '#3d9c42');
    grad.addColorStop(1, '#5db654');
    g.fillStyle = grad; g.fillRect(0, 0, 256, 256);
    // 叶肉斑驳(深浅绿 + 微黄)
    var cols = ['rgba(24,84,28,0.20)', 'rgba(126,196,96,0.16)', 'rgba(196,220,120,0.10)', 'rgba(40,110,44,0.18)'];
    for (var i = 0; i < 1100; i++) {
      g.fillStyle = cols[(rng() * cols.length) | 0];
      g.fillRect((rng() * 254) | 0, (rng() * 254) | 0, 1 + (rng() * 3 | 0), 1 + (rng() * 2 | 0));
    }
    // 羽状侧脉:自主脉向两侧叶缘斜上分出,越近叶尖越密越淡
    g.lineCap = 'round';
    for (var s = -1; s <= 1; s += 2) {
      for (var k = 0; k < 9; k++) {
        var y0 = 238 - k * 26 - rng() * 6;
        var len = 96 - k * 6;
        g.strokeStyle = 'rgba(216,242,182,' + (0.52 - k * 0.04).toFixed(2) + ')';
        g.lineWidth = 2.4 - k * 0.18;
        g.beginPath();
        g.moveTo(128, y0);
        g.quadraticCurveTo(128 + s * len * 0.55, y0 - len * 0.30, 128 + s * len, y0 - len * 0.52);
        g.stroke();
        // 二级细脉
        g.strokeStyle = 'rgba(216,242,182,0.16)';
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(128 + s * len * 0.45, y0 - len * 0.20);
        g.lineTo(128 + s * len * 0.72, y0 - len * 0.44);
        g.stroke();
      }
    }
    // 主脉(叶柄 → 叶尖渐细)
    g.strokeStyle = 'rgba(226,246,196,0.9)';
    g.lineWidth = 5; g.beginPath(); g.moveTo(128, 258); g.lineTo(128, 120); g.stroke();
    g.lineWidth = 2.6; g.beginPath(); g.moveTo(128, 122); g.lineTo(128, 6); g.stroke();
    // 叶缘微暗
    var eg = g.createLinearGradient(0, 0, 256, 0);
    eg.addColorStop(0, 'rgba(18,64,22,0.35)'); eg.addColorStop(0.12, 'rgba(18,64,22,0)');
    eg.addColorStop(0.88, 'rgba(18,64,22,0)'); eg.addColorStop(1, 'rgba(18,64,22,0.35)');
    g.fillStyle = eg; g.fillRect(0, 0, 256, 256);
    return toTexture(c, {});
  })();

  /* ============================================================
   * MARS.botany —— 植株工厂(温室 / 地球树 / 盆栽共用)
   * 单叶:叶形轮廓(尖卵形)+ 沿主脉 V 形折叠 + 纵向拱起 + 叶尖
   * 下垂,叶面贴 T.leafVein(带叶脉的 PBR 材质);植株按分株分叶
   * 组装:茎(圆柱微倾)→ 复叶(叶柄 + 小叶)→ 花 / 块茎按阶段挂。
   * ============================================================ */
  var leafGeoCache = {};
  function leafGeometry(len, wid) {
    var key = len.toFixed(2) + 'x' + wid.toFixed(2);
    if (leafGeoCache[key]) return leafGeoCache[key];
    var shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.bezierCurveTo(wid * 0.92, len * 0.22, wid * 0.78, len * 0.68, 0, len);
    shape.bezierCurveTo(-wid * 0.78, len * 0.68, -wid * 0.92, len * 0.22, 0, 0);
    var geo = new THREE.ShapeGeometry(shape, 6);
    var pos = geo.attributes.position, uv = geo.attributes.uv;
    for (var i = 0; i < pos.count; i++) {
      var x = pos.getX(i), y = pos.getY(i), v = y / len;
      // 叶面起伏:V 折(叶缘向后折)+ 纵向拱 + 叶尖下垂
      pos.setZ(i, -Math.abs(x) * 0.42 + Math.sin(v * Math.PI) * len * 0.10 - v * v * len * 0.15);
      uv.setXY(i, x / wid * 0.5 + 0.5, v);
    }
    geo.computeVertexNormals();
    leafGeoCache[key] = geo;
    return geo;
  }
  function leafMaterial(tint) {
    return new THREE.MeshStandardMaterial({
      map: T.leafVein, bumpMap: T.leafVein, bumpScale: 0.5,
      color: tint, roughness: 0.58, metalness: 0.0,
      side: THREE.DoubleSide, envMapIntensity: 0.35
    });
  }
  var mLeafYoung = leafMaterial(0xd8f0a8);    // 嫩叶:黄绿
  var mLeafMid = leafMaterial(0xffffff);      // 成叶:贴图本色
  var mLeafDark = leafMaterial(0xa8c498);     // 老叶:沉绿
  var mStem = new THREE.MeshStandardMaterial({ color: 0x5d7a36, roughness: 0.85, metalness: 0.0 });
  var mStemDry = new THREE.MeshStandardMaterial({ color: 0x7a6a42, roughness: 0.9, metalness: 0.0 });
  var mTuber = new THREE.MeshStandardMaterial({
    color: 0xa87f52, roughness: 0.95, metalness: 0.0,
    bumpMap: T.soilDark, bumpScale: 0.4
  });
  var mTuberEye = new THREE.MeshStandardMaterial({ color: 0x6e4e2e, roughness: 1.0 });
  var mPetalW = new THREE.MeshStandardMaterial({ color: 0xf4f0fa, roughness: 0.6, side: THREE.DoubleSide });
  var mPetalP = new THREE.MeshStandardMaterial({ color: 0xc9b2e6, roughness: 0.6, side: THREE.DoubleSide });
  var mFlowerC = new THREE.MeshStandardMaterial({ color: 0xf2b134, roughness: 0.55 });

  function makeLeaf(len, wid, mat) {
    var m = new THREE.Mesh(leafGeometry(len, wid), mat || mLeafMid);
    m.castShadow = false;
    return m;
  }
  /* 一片复叶:短叶柄 + 5 枚小叶(顶生 1 + 两侧各 2),挂到 holder 上 */
  function compoundLeaf(holder, y, yaw, tilt, size, mat, r) {
    var h = new THREE.Group();
    h.position.y = y;
    h.rotation.y = yaw;
    holder.add(h);
    var rachis = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, size * 0.55, 5), mStem);
    rachis.position.set(0, size * 0.10, size * 0.24);
    rachis.rotation.x = Math.PI / 2 - 0.25;
    h.add(rachis);
    var defs = [
      [0, 0.52, 0.34, 1.0],                    // 顶生小叶(最大)
      [-0.30, 0.30, 0.30, 0.78], [0.30, 0.30, 0.30, 0.78],
      [-0.52, 0.10, 0.22, 0.58], [0.52, 0.10, 0.22, 0.58]
    ];
    defs.forEach(function (d) {
      var leaf = makeLeaf(size * d[3], size * d[3] * 0.46, mat);
      leaf.position.set(d[0] * size, d[1] * size, d[2] * size);
      leaf.rotation.set(tilt + (r() - 0.5) * 0.25, d[0] * 1.5, d[0] * -0.7);
      h.add(leaf);
    });
    return h;
  }
  /* 土豆花:5 瓣星形小花(白/淡紫)+ 黄色花心,带短梗 */
  function potatoFlower(r) {
    var g = new THREE.Group();
    var stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.07, 5), mStem);
    stalk.position.y = 0.035;
    g.add(stalk);
    var mat = r() > 0.5 ? mPetalW : mPetalP;
    for (var i = 0; i < 5; i++) {
      var petal = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), mat);
      var a = i / 5 * Math.PI * 2;
      petal.position.set(Math.cos(a) * 0.016, 0.075, Math.sin(a) * 0.016);
      petal.scale.set(1, 0.30, 0.62);
      petal.rotation.y = -a;
      petal.rotation.x = 0.5;
      g.add(petal);
    }
    var ctr = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), mFlowerC);
    ctr.position.y = 0.078;
    g.add(ctr);
    return g;
  }
  /* 半埋块茎:椭球 + 芽眼小点,露在土垄/托盘表面 */
  function tuber(r, s) {
    var g = new THREE.Group();
    var body = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), mTuber);
    body.scale.set(1, 0.72, 0.85);
    body.rotation.y = r() * Math.PI;
    body.castShadow = true;
    g.add(body);
    for (var i = 0; i < 4; i++) {
      var eye = new THREE.Mesh(new THREE.SphereGeometry(s * 0.10, 6, 5), mTuberEye);
      var a = r() * Math.PI * 2;
      eye.position.set(Math.cos(a) * s * 0.6, s * 0.45 + r() * s * 0.2, Math.sin(a) * s * 0.5);
      g.add(eye);
    }
    return g;
  }

  /* 土豆植株(按生长阶段组装):
   * stage 0 幼苗:2 短茎 + 嫩叶小复叶;1 生长:3 茎 + 复叶展开;
   * 2 成株开花:4 茎丛生 + 顶端花簇;3 结果:成株 + 基部块茎露头。
   * 返回组原点在植株基部(土面),高度约 0.15 / 0.34 / 0.52 / 0.55。 */
  function potatoPlant(r, stage) {
    var g = new THREE.Group();
    var heights = [0.15, 0.32, 0.48, 0.50];
    var H = heights[stage] * (0.85 + r() * 0.3);
    var stems = stage === 0 ? 2 : (stage === 1 ? 3 : 4);
    for (var si = 0; si < stems; si++) {
      var sh = H * (0.8 + r() * 0.35);
      var sg = new THREE.Group();
      var ang = si / stems * Math.PI * 2 + r() * 0.8;
      sg.position.set(Math.cos(ang) * 0.03, 0, Math.sin(ang) * 0.03);
      sg.rotation.set(Math.sin(ang) * 0.16, 0, Math.cos(ang) * 0.16);
      g.add(sg);
      var stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.017, sh, 6), mStem);
      stem.position.y = sh / 2;
      stem.castShadow = true;
      sg.add(stem);
      var leafMat = stage === 0 ? mLeafYoung : (si % 3 === 2 ? mLeafDark : mLeafMid);
      var nLeaf = stage === 0 ? 2 : 3;
      for (var li = 0; li < nLeaf; li++) {
        var ly = sh * (0.45 + 0.55 * (li / Math.max(1, nLeaf - 1)) * (0.8 + r() * 0.3));
        if (ly > sh) ly = sh;
        compoundLeaf(sg, ly, r() * Math.PI * 2, 0.55 + r() * 0.4,
          (stage === 0 ? 0.13 : 0.19) * (0.85 + r() * 0.3), leafMat, r);
      }
      if (stage >= 2 && si === 0) {           // 主茎顶端花簇
        for (var fi = 0; fi < 3; fi++) {
          var fl = potatoFlower(r);
          fl.position.set((r() - 0.5) * 0.10, sh + 0.01, (r() - 0.5) * 0.10);
          fl.rotation.y = r() * Math.PI;
          sg.add(fl);
        }
      }
    }
    if (stage >= 3) {                          // 基部块茎(半埋,芽眼朝上)
      var nt = 2 + (r() * 2 | 0);
      for (var ti = 0; ti < nt; ti++) {
        var tb = tuber(r, 0.045 + r() * 0.025);
        var ta = r() * Math.PI * 2, td = 0.07 + r() * 0.06;
        tb.position.set(Math.cos(ta) * td, 0.012, Math.sin(ta) * td);
        g.add(tb);
      }
    } else if (stage === 0) {                  // 幼苗:两片子叶状圆叶贴土
      for (var ci = 0; ci < 2; ci++) {
        var cl = makeLeaf(0.07, 0.05, mLeafYoung);
        cl.position.set((ci - 0.5) * 0.07, 0.03, (r() - 0.5) * 0.05);
        cl.rotation.set(1.15, ci * 2.2, 0);
        g.add(cl);
      }
    }
    return g;
  }

  /* 叶团:若干单叶按球面方向簇生(树冠 / 盆栽 / 藤蔓叶幕共用)。
   * opts: count 叶数, radius 簇半径, leafLen 叶长, mat 材质(可空混色) */
  function leafCluster(r, opts) {
    opts = opts || {};
    var g = new THREE.Group();
    var n = opts.count || 14, rad = opts.radius || 0.4, ll = opts.leafLen || 0.3;
    for (var i = 0; i < n; i++) {
      var th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1);
      var dir = new THREE.Vector3(
        Math.sin(ph) * Math.cos(th), Math.cos(ph) * 0.8 + 0.25, Math.sin(ph) * Math.sin(th)).normalize();
      var mat = opts.mat || (i % 4 === 0 ? mLeafDark : (i % 5 === 0 ? mLeafYoung : mLeafMid));
      var leaf = makeLeaf(ll * (0.8 + r() * 0.45), ll * 0.44, mat);
      leaf.position.copy(dir).multiplyScalar(rad * (0.55 + r() * 0.5));
      leaf.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      leaf.rotateX(0.55 + r() * 0.4);         // 叶尖外翻下垂
      leaf.rotateY((r() - 0.5) * 0.8);
      g.add(leaf);
    }
    return g;
  }

  MARS.botany = {
    makeLeaf: makeLeaf,
    leafCluster: leafCluster,
    potatoPlant: potatoPlant,
    tuber: tuber,
    mats: {
      leafYoung: mLeafYoung, leafMid: mLeafMid, leafDark: mLeafDark,
      stem: mStem, stemDry: mStemDry, tuber: mTuber
    }
  };
})();
