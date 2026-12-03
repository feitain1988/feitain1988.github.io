/* ============================================================
 * 火星基地 · minimap.js
 * 左下角导航地图(多穹顶集群版):
 *   俯视雷达图(六穹顶轮廓 / 拱廊 / 家具点位 / 外部设施)+
 *   实时相机位置与视野扇形 / 第一人称朝向 +
 *   悬停显示名称,点击标记传送视角(调用 MARS.goTo)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.minimap = {
    init: function (opts) {
      var ui = this;
      ui.camera = opts.camera;
      ui.ctrl = opts.ctrl;
      ui.wrap = document.getElementById('minimap');
      ui.canvas = document.getElementById('minimapCanvas');
      if (!ui.wrap || !ui.canvas) return;
      ui.ctx = ui.canvas.getContext('2d');
      ui.S = 196;
      ui.canvas.width = ui.S * 2;
      ui.canvas.height = ui.S * 2;
      ui.canvas.style.width = ui.S + 'px';
      ui.canvas.style.height = ui.S + 'px';
      ui.ctx.scale(2, 2);
      ui.sc = ui.S / 2 / 40;         // 世界 ±40 → 半幅
      ui.gridLayer = false;          // 电网图层(⚡ 按钮切换)
      ui.pipeLayer = false;          // 管网图层(💧 按钮切换)
      ui.hover = -1;
      ui._mouse = { x: -99, y: -99 };
      ui._t = 1;

      ui.wrap.addEventListener('mousemove', function (e) {
        var r = ui.canvas.getBoundingClientRect();
        ui._mouse.x = e.clientX - r.left;
        ui._mouse.y = e.clientY - r.top;
        var h = ui.hitTest(ui._mouse.x, ui._mouse.y);
        if (h !== ui.hover) {
          ui.hover = h;
          ui.canvas.style.cursor = h >= 0 ? 'pointer' : 'default';
        }
      });
      ui.wrap.addEventListener('mouseleave', function () {
        ui.hover = -1;
        ui.canvas.style.cursor = 'default';
      });
      ui.wrap.addEventListener('click', function (e) {
        var r = ui.canvas.getBoundingClientRect();
        var h = ui.hitTest(e.clientX - r.left, e.clientY - r.top);
        if (h >= 0 && MARS.goTo) {
          MARS.goTo(MARS.POI[h].id);
          MARS.ui.showTip('📍 前往 ' + MARS.POI[h].name, 1800);
        }
      });
    },

    hitTest: function (px, py) {
      var ui = this;
      var cx = ui.S / 2, cy = ui.S / 2;
      var best = -1, bestD = 13;
      MARS.POI.forEach(function (p, i) {
        var mx = cx + p.x * ui.sc, my = cy + p.z * ui.sc;
        var dx = mx - cx, dy = my - cy, dd = Math.hypot(dx, dy);
        if ((mx < 4 || mx > ui.S - 4 || my < 4 || my > ui.S - 4) && dd > 0) {
          mx = cx + dx / dd * 86; my = cy + dy / dd * 86;   // 与绘制一致的边缘钳制
        }
        var d = Math.hypot(mx - px, my - py);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    },

    /* 图层开关(index.html 的 ⚡/💧 按钮调用):任一图层开启时
     * 地图自动缩放至 ±80 以容纳南带能源区/水厂,关闭后缩回 ±40 */
    toggleLayer: function (which) {
      var ui = this;
      if (which === 'grid') ui.gridLayer = !ui.gridLayer;
      if (which === 'pipes') ui.pipeLayer = !ui.pipeLayer;
      return { grid: ui.gridLayer, pipes: ui.pipeLayer };
    },

    update: function (dt) {
      var ui = this;
      if (!ui.ctx || !ui.camera) return;
      ui._t += dt;
      var scT = ui.S / 2 / ((ui.gridLayer || ui.pipeLayer) ? 80 : 40);
      ui.sc += (scT - ui.sc) * Math.min(1, dt * 3.5);
      if (ui._t < 0.066) return;
      ui._t = 0;

      var g = ui.ctx, S = ui.S, cx = S / 2, cy = S / 2, sc = ui.sc;
      var L = MARS.LAYOUT;
      var fpvOn = document.body.classList.contains('fpv');

      /* 背景 + 网格 */
      g.clearRect(0, 0, S, S);
      g.fillStyle = '#0a0f14e0';
      g.fillRect(0, 0, S, S);
      g.strokeStyle = '#16222a'; g.lineWidth = 0.5;
      for (var i = 0; i <= S; i += 24.5) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(S, i); g.stroke();
      }

      function P(x, z) { return [cx + x * sc, cy + z * sc]; }
      /* 图外设施点钳制(与 POI 层同规则):点位超出画布时沿其方位
       * 钳到边缘圈(半径 86),返回 [x, y, 是否被钳制] —— 发射复合
       * 体外移到西北后已在默认 ±40 视野之外,不钳制就整个画到画布
       * 外看不见;切到 ±80 图层视野内时坐标回落图内,自动按真实
       * 位置绘制(clamped=false)。 */
      function PC(x, z) {
        var p = P(x, z);
        var dx = p[0] - cx, dy = p[1] - cy, dd = Math.hypot(dx, dy);
        if ((p[0] < 4 || p[0] > S - 4 || p[1] < 4 || p[1] > S - 4) && dd > 0) {
          return [cx + dx / dd * 86, cy + dy / dd * 86, true];
        }
        return [p[0], p[1], false];
      }

      /* ---- 外部设施 ---- */
      // (老着陆场已拆除;龙飞船/毅力号展品亦已删除:东侧展区只剩机智号,由 POI 点标示)
      // 太阳能 6 板一排(能源区发电区)
      g.fillStyle = '#33629f';
      for (var si = 0; si < 6; si++) for (var sj = 0; sj < 2; sj++) {
        var sp2 = P(-30 + (si - 2.5) * 1.5, -51 + (sj - 0.5) * 2.1);
        g.fillRect(sp2[0] - 2.5, sp2[1] - 1.6, 5, 3.2);
      }
      // 天线
      var ant = P(34, 17);
      g.beginPath(); g.arc(ant[0], ant[1], 3, 0, Math.PI * 2);
      g.fillStyle = '#d8d3c8'; g.fill();
      g.strokeStyle = '#8fd8f0'; g.lineWidth = 1;
      g.beginPath(); g.arc(ant[0], ant[1], 5.5, 0, Math.PI * 2); g.stroke();
      // 通信站锁定轨道器时:扩散信号环(base.js 的 MARS.comm)
      if (MARS.comm && MARS.comm.strength > 0.45) {
        g.beginPath(); g.arc(ant[0], ant[1], 5.5 + ((performance.now() / 700) % 1) * 4.5, 0, Math.PI * 2);
        g.strokeStyle = '#8fd8f088'; g.stroke();
      }
      // (运动馆旁燃料储罐 ×2 已拆除:与 ISRU 罐区冗余且贴馆不安全)
      // 储能机柜 ×3(能源区储能区)
      g.fillStyle = '#ffd98a';
      [-1.05, 0, 1.05].forEach(function (o) {
        var bp = P(-4.6, -52 + o);
        g.fillRect(bp[0] - 1.1, bp[1] - 1.75, 2.2, 3.5);
      });
      // 变电站(能源区):方块 + 母线
      var sbp = P(-5, -64);
      g.fillStyle = '#ffb03a'; g.fillRect(sbp[0] - 3, sbp[1] - 3, 6, 6);
      g.strokeStyle = '#ffb03a'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(sbp[0] - 4, sbp[1]); g.lineTo(sbp[0] + 4, sbp[1]); g.stroke();
      // 制氧站(双储氧罐 + 外环)
      var ox = P(22, -39.5);
      g.fillStyle = '#8ff0a4';
      [-0.55, 0.55].forEach(function (o) {
        g.beginPath(); g.arc(ox[0] + o * 2.4, ox[1], 2.2, 0, Math.PI * 2); g.fill();
      });
      g.strokeStyle = '#8ff0a4'; g.lineWidth = 1;
      g.beginPath(); g.arc(ox[0], ox[1], 6.5, 0, Math.PI * 2); g.stroke();
      // 核电源站 ×3(能源区核电区,防护堤内一字排开)+ 堤环
      var bermC = P(-30, -65);
      g.strokeStyle = '#ff9a3c66'; g.lineWidth = 1.5;
      g.strokeRect(bermC[0] - 13 * sc, bermC[1] - 6.4 * sc, 26 * sc, 12.8 * sc);
      [-8, 0, 8].forEach(function (o) {
        var rp = P(-30 + o, -65);
        g.beginPath(); g.arc(rp[0], rp[1], 2.4, 0, Math.PI * 2);
        g.fillStyle = '#ff9a3c'; g.fill();
        g.strokeStyle = '#ff9a3c99'; g.lineWidth = 1.5;
        g.beginPath(); g.arc(rp[0], rp[1], 4.4, 0, Math.PI * 2); g.stroke();
      });
      // 生命支持舱 + 水系统(后勤保障区东翼)
      var lsp = P(15, -45);
      g.fillStyle = '#8ff0a4'; g.fillRect(lsp[0] - 3.5, lsp[1] - 2, 7, 4);
      g.fillStyle = '#55c8ff';
      [[24, -63.8], [24, -63], [24, -62.2]].forEach(function (tp3) {
        var q = P(tp3[0], tp3[1]); g.beginPath(); g.arc(q[0], q[1], 2.2, 0, Math.PI * 2); g.fill();
      });
      var mpp = P(31, -57);
      g.fillRect(mpp[0] - 3, mpp[1] - 2.4, 6, 4.8);
      var drp = P(42, -63);
      g.strokeStyle = '#55c8ff'; g.lineWidth = 1.2;
      g.strokeRect(drp[0] - 2.6, drp[1] - 3.4, 5.2, 6.8);
      g.fillStyle = '#55c8ff'; g.fillRect(drp[0] - 1, drp[1] - 1, 2, 2);
      var rcp = P(26, -52);
      g.beginPath(); g.arc(rcp[0], rcp[1], 2.4, 0, Math.PI * 2); g.fill();
      // 维修车间 / 辐射避难所 / 宇航服维护间
      var wsp = P(-46, -2);
      g.fillStyle = '#ffd98a'; g.fillRect(wsp[0] - 4, wsp[1] - 3, 8, 6);
      var shp = P(-19.7, -27.8);
      g.fillStyle = '#ff8a7a';
      g.beginPath(); g.arc(shp[0], shp[1], 3, 0, Math.PI * 2); g.fill();
      var srp = P(-6.65, 11.52);
      g.fillStyle = '#8ff0a4'; g.fillRect(srp[0] - 2.4, srp[1] - 2, 4.8, 4);
      // 维护间连通:后侧短颈直连枢纽主区 + 前侧气阀舱伸向舱外(图上也要连通)
      var lk1 = P(-5.2, 9.01), lk2 = P(-6.65, 11.52), lk3 = P(-8.88, 15.38);
      g.strokeStyle = '#8ff0a4'; g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(lk1[0], lk1[1]); g.lineTo(lk2[0], lk2[1]); g.lineTo(lk3[0], lk3[1]); g.stroke();
      // 星舰主着陆场(西北,-52,50)+ 捕获塔 / 备用着陆场(东北,31,67,同在北侧发射区)
      // 坐标与 starship.js 的 MAIN/T1/BACK 一致(外移后新址);默认视野
      // (±40)下三者都在图外,经 PC 钳到边缘圈以小圈示意方位,不再整个
      // 丢失 —— 之前图内只剩老停机坪的圈,看着像主着陆场还留在老位置。
      var bp1 = PC(-52, 50);
      g.beginPath(); g.arc(bp1[0], bp1[1], bp1[2] ? 6 : 13 * sc, 0, Math.PI * 2);
      g.fillStyle = '#4a4238cc'; g.fill();
      g.strokeStyle = '#ffb36b'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#d8dce2'; g.fillRect(bp1[0] - 2, bp1[1] - 2, 4, 4);
      var tw1 = PC(-43.5, 47);
      g.fillStyle = '#8fd8f0'; g.fillRect(tw1[0] - 1.6, tw1[1] - 1.6, 3.2, 3.2);
      var bp2 = PC(31, 67);
      g.beginPath(); g.arc(bp2[0], bp2[1], bp2[2] ? 6 : 13 * sc, 0, Math.PI * 2);   // 备台坪面已按主台标准放大到 R13(原 R10.5),圈径与主台一致
      g.fillStyle = '#4a4238cc'; g.fill();
      g.strokeStyle = '#ffb36b'; g.lineWidth = 1.2; g.stroke();
      g.fillStyle = '#d8dce2'; g.fillRect(bp2[0] - 2, bp2[1] - 2, 4, 4);
      // ISRU 燃料工厂:厂房 + 罐区(CH₄ 绿 / O₂ 蓝);图外钳制时只画厂房方块示意方位
      var ip = PC(-38, 56);
      g.fillStyle = '#ffd98a'; g.fillRect(ip[0] - 3, ip[1] - 2, 6, 4);
      if (!ip[2]) {
        g.fillStyle = '#8ff0a4';
        [[-42.6, 59.5], [-40.2, 60.3]].forEach(function (tp2) { var q = P(tp2[0], tp2[1]); g.beginPath(); g.arc(q[0], q[1], 2.0, 0, Math.PI * 2); g.fill(); });
        g.fillStyle = '#9fd0ff';
        [[-35.5, 60], [-33.2, 59.2]].forEach(function (tp2) { var q = P(tp2[0], tp2[1]); g.beginPath(); g.arc(q[0], q[1], 2.0, 0, Math.PI * 2); g.fill(); });
      }
      // Cybertruck
      var rv = P(-24, 25);
      g.save();
      g.translate(rv[0], rv[1]); g.rotate(0.78);
      g.fillStyle = '#c9ced6'; g.fillRect(-4.5, -2, 9, 4);
      g.restore();
      // 门前石板路(虚线;原通往老着陆场的一段已随老着陆场拆除)
      g.strokeStyle = '#6e5a4acc'; g.lineWidth = 1.4;
      g.setLineDash([2, 2]);
      g.beginPath();
      var p0 = P(0, 19), p1 = P(0, 23);
      g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]);
      g.stroke();
      var q1 = P(-19, 27), q2 = P(-24, 25);
      g.beginPath();
      g.moveTo(p1[0], p1[1]); g.lineTo(q1[0], q1[1]); g.lineTo(q2[0], q2[1]);
      g.stroke();
      g.setLineDash([]);

      /* ---- 八座穹顶 ---- */
      ['hab', 'lib', 'cin', 'green', 'dine', 'gym', 'hub', 'lab'].forEach(function (k) {
        var D = L[k];
        var c = P(D.x, D.z);
        // 地基外圈
        g.beginPath(); g.arc(c[0], c[1], (D.R + 0.8) * sc, 0, Math.PI * 2);
        g.fillStyle = '#1a2530'; g.fill();
        g.strokeStyle = '#3a4a54'; g.lineWidth = 1; g.stroke();
        // 玻璃穹顶
        g.beginPath(); g.arc(c[0], c[1], D.R * sc, 0, Math.PI * 2);
        g.fillStyle = '#12303acc'; g.fill();
        g.strokeStyle = '#74d0ee'; g.lineWidth = 1.3; g.stroke();
      });

      /* ---- 拱廊 ×6(端点取自 dome.js 的 MARS.TUBES,单一数据源)---- */
      g.strokeStyle = '#5fb8d8'; g.lineWidth = 4.5;
      g.lineCap = 'round';
      (MARS.TUBES || []).forEach(function (tb) {
        var a = P(tb.ax, tb.az), b = P(tb.bx, tb.bz);
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      });
      // 南气闸
      var g1 = P(0, 9), g2 = P(0, 17.2);
      g.strokeStyle = '#8f9aa4'; g.lineWidth = 6;
      g.beginPath(); g.moveTo(g1[0], g1[1]); g.lineTo(g2[0], g2[1]); g.stroke();
      g.lineCap = 'butt';

      /* ---- 可切换图层:电网(⚡)/ 管网(💧)----
       * 走向数据源与 3D 地表标识同源(config.js MARS.GRID / MARS.PIPES)。
       * 图层开启时地图已自动缩至 ±80(见 update 开头),南带全域可见。 */
      function drawRoute(pts, color, width, dash) {
        g.strokeStyle = color; g.lineWidth = width;
        g.setLineDash(dash || []);
        g.beginPath();
        pts.forEach(function (pt, i2) {
          var q = P(pt[0], pt[1]);
          if (i2 === 0) g.moveTo(q[0], q[1]); else g.lineTo(q[0], q[1]);
        });
        g.stroke();
        g.setLineDash([]);
      }
      if (ui.gridLayer && MARS.GRID) {
        MARS.GRID.feeders.forEach(function (f) {
          drawRoute(f.path, 'rgba(255,176,58,0.75)', 1.4);
          var nq = P(f.node[0], f.node[1]);
          g.fillStyle = '#ffb03a';
          g.fillRect(nq[0] - 2, nq[1] - 2, 4, 4);
        });
        var sq = P(MARS.GRID.substation[0], MARS.GRID.substation[1]);
        g.strokeStyle = '#ffb03a'; g.lineWidth = 1.4;
        g.strokeRect(sq[0] - 4.5, sq[1] - 4.5, 9, 9);
        g.fillStyle = '#ffb03a'; g.font = 'bold 9px sans-serif';
        g.fillText('能源区', sq[0] - 34, sq[1] + 3);
      }
      if (ui.pipeLayer && MARS.PIPES) {
        MARS.PIPES.water.forEach(function (pl) { drawRoute(pl, 'rgba(85,200,255,0.8)', 1.4); });
        MARS.PIPES.air.forEach(function (pl) { drawRoute(pl, 'rgba(143,240,164,0.8)', 1.4); });
        MARS.PIPES.grey.forEach(function (pl) { drawRoute(pl, 'rgba(154,164,174,0.65)', 1.1, [3, 3]); });
        g.fillStyle = '#55c8ff'; g.font = 'bold 9px sans-serif';
        var wq = P(33, -57);
        g.fillText('水厂·生保区', wq[0] + 6, wq[1] + 3);
      }

      /* ---- 内部家具点位 ---- */
      function dot(x, z, r, color) {
        var p = P(x, z);
        g.beginPath(); g.arc(p[0], p[1], r, 0, Math.PI * 2);
        g.fillStyle = color; g.fill();
      }
      // hub:全息台 / 树 / 环凳
      dot(0, 0, 3, '#74d0ee');
      dot(-3.6, -3.4, 2.2, '#4f9e4f');
      [[5.6, 2.6], [-5.6, 2.6], [4.0, -4.3], [-4.0, -4.3]].forEach(function (b) { dot(b[0], b[1], 1.6, '#8f9aa4'); });
      // hab:电视墙线 / 沙发 / 床 / 工作台 / 狗
      var hb = P(L.hab.x, L.hab.z);
      g.strokeStyle = '#c9ced6'; g.lineWidth = 2;
      g.beginPath(); g.arc(hb[0], hb[1], 7.0 * sc, Math.PI * 1.19, Math.PI * 1.81); g.stroke();   // 西弧电视墙
      dot(-22.9, 13.5, 3, '#b5794a');       // 沙发
      dot(-21.6, 15.7, 1.5, '#d9a05a');  // 狗
      dot(-17.6, 17.1, 2.6, '#e8e2d2');  // 床
      dot(-14.4, 11.2, 2.2, '#9fe0ff');   // 工作台
      // BOOPER 家政机器人(实时位置,方块标记)
      if (MARS.creatures && MARS.creatures.robot) {
        var mrb = MARS.creatures.robot;
        var rc = P(mrb.position.x, mrb.position.z);
        g.fillStyle = '#74d0ee';
        g.fillRect(rc[0] - 1.7, rc[1] - 1.7, 3.4, 3.4);
        g.strokeStyle = '#0a1d26'; g.lineWidth = 0.7;
        g.strokeRect(rc[0] - 1.7, rc[1] - 1.7, 3.4, 3.4);
      }
      /* 居民点不在这里画 —— 移到 POI 层之后单独成层(见下方),
         避免指挥官圆点被同位置的 POI 蓝点盖住(#9 分层) */
      // lib:书架 ×5(东弧)+ 阅读角
      [-54, -27, 0, 27, 54].forEach(function (deg) {
        var a = deg * Math.PI / 180;
        dot(25 + Math.cos(a) * 6.15, 10 + Math.sin(a) * 6.15, 2.4, '#d9b26a');
      });
      dot(25, 10, 2, '#8a5a3c');
      // cin:银幕线 + 座排
      var sc1 = P(-4.3, -43.3), sc2 = P(4.3, -43.3);
      g.strokeStyle = '#9fe0ff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(sc1[0], sc1[1]); g.lineTo(sc2[0], sc2[1]); g.stroke();
      g.fillStyle = '#8f3a46';
      [-40.2, -38.2, -36.2].forEach(function (z) {
        var p1 = P(-3.6, z), p2 = P(3.6, z);
        g.fillRect(p1[0], p1[1] - 1.2, p2[0] - p1[0], 2.4);
      });
      // green:温室栽培床 ×4 + 番茄架 + 橘子树
      [[23.9, -25.5], [20.1, -28.5], [25.6, -24.1], [18.4, -29.9]].forEach(function (b) {
        dot(b[0], b[1], 2, '#4f9e4f');
      });
      dot(25.5, -31.3, 1.6, '#d94b3a');   // 番茄架
      dot(27.4, -28.3, 1.5, '#e8943a');   // 橘子树
      // dine:餐桌 ×4 + 出餐台 + 后厨(世界坐标与 dining.js 本地布局对应)
      [[-12.76, -17.38], [-7.48, -20.21], [-13.32, -20.94], [-9.98, -23.19]].forEach(function (b) {
        dot(b[0], b[1], 2, '#e8b47a');
      });
      dot(-12.67, -23.58, 2.2, '#c9ced6');   // 出餐台/后厨带
      dot(-14.07, -23.60, 1.5, '#ffffff'); // 厨师机器人阿铁(驻守位)
      // gym:攀岩墙(南)/ 蹦床(西)/ 球场(东)/ 滑翔索(北)
      dot(-29.8, -15.4, 2.2, '#b98a68');
      dot(-34.0, -9.5, 2.0, '#c9332e');
      dot(-26.7, -8.5, 2.6, '#e8b23f');
      dot(-29.8, -4.3, 2.0, '#8ff0a4');
      // 送餐机器人小跑(实时位置,方块标记,与 BOOPER 同款)
      if (MARS.creatures && MARS.creatures.server) {
        var msv = MARS.creatures.server;
        var sc3 = P(msv.position.x, msv.position.z);
        g.fillStyle = '#ffb36b';
        g.fillRect(sc3[0] - 1.7, sc3[1] - 1.7, 3.4, 3.4);
        g.strokeStyle = '#0a1d26'; g.lineWidth = 0.7;
        g.strokeRect(sc3[0] - 1.7, sc3[1] - 1.7, 3.4, 3.4);
      }

      /* ---- POI 标记(底层)---- */
      MARS.POI.forEach(function (p, i) {
        var pt = P(p.x, p.z);
        /* 图外 POI(在轨设施/地图边缘外):沿方向钳到边缘圈,天空类画菱形 */
        var pdx = pt[0] - cx, pdy = pt[1] - cy, pd = Math.hypot(pdx, pdy);
        if ((pt[0] < 4 || pt[0] > S - 4 || pt[1] < 4 || pt[1] > S - 4) && pd > 0) {
          pt = [cx + pdx / pd * 86, cy + pdy / pd * 86];
        }
        if (p.kind === 'sky') {
          g.save();
          g.translate(pt[0], pt[1]);
          g.rotate(Math.PI / 4);
          g.fillStyle = ui.hover === i ? '#ffe9c0' : '#8fd8f0';
          g.fillRect(-2.6, -2.6, 5.2, 5.2);
          g.restore();
          if (ui.hover === i) {
            g.fillStyle = '#ffe9c0';
            g.font = '9px "PingFang SC","Microsoft YaHei",sans-serif';
            g.textAlign = 'center';
            g.fillText(p.name, pt[0], pt[1] - 9.5);
          }
          return;
        }
        if (p.id === 'crew' && ui.hover !== i) {
          /* 指挥官 POI 与真人圆点同坐标:底层只画空心环,实心点交给居民层 */
          g.beginPath(); g.arc(pt[0], pt[1], 3.4, 0, Math.PI * 2);
          g.strokeStyle = '#ffcf8a99'; g.lineWidth = 1; g.stroke();
          return;
        }
        if (ui.hover === i) {
          g.beginPath(); g.arc(pt[0], pt[1], 7, 0, Math.PI * 2);
          g.strokeStyle = '#ffe9c0'; g.lineWidth = 1.5; g.stroke();
          g.fillStyle = '#ffe9c0';
          g.font = '9px "PingFang SC","Microsoft YaHei",sans-serif';
          g.textAlign = 'center';
          g.fillText(p.name, pt[0], pt[1] - 9.5);
        } else {
          g.beginPath(); g.arc(pt[0], pt[1], 2.1, 0, Math.PI * 2);
          g.fillStyle = p.kind === 'in' ? '#9fe0ff' : '#ffb36b';
          g.fill();
        }
      });

      /* ---- 居民层(顶层):真人/机器人/EVA 实时位置,描边环与 POI 点分层 ---- */
      if (MARS.creatures) {
        var CR2 = MARS.creatures;
        [[CR2.a1, '#ffe9c0'], [CR2.a2, '#ffe9c0'], [CR2.aria, '#c9a0ff'], [CR2.eva, '#ffffff']].forEach(function (m) {
          if (!m[0]) return;
          var cp = P(m[0].position.x, m[0].position.z);
          g.beginPath(); g.arc(cp[0], cp[1], 1.9, 0, Math.PI * 2);
          g.fillStyle = m[1]; g.fill();
          g.strokeStyle = '#0a1d26'; g.lineWidth = 0.7; g.stroke();
        });
        if (CR2.a3) {   // 指挥官:金色外环强调,压在 POI 环之上,一眼可辨
          var c3 = P(CR2.a3.position.x, CR2.a3.position.z);
          g.beginPath(); g.arc(c3[0], c3[1], 2.1, 0, Math.PI * 2);
          g.fillStyle = '#ffcf8a'; g.fill();
          g.strokeStyle = '#ffb36b'; g.lineWidth = 1.1; g.stroke();
        }
      }

      /* ---- 相机位置 + 视野扇形 / FPV 朝向 ---- */
      var cam = ui.camera.position;
      var ang;
      if (fpvOn) {
        ang = Math.atan2(-Math.sin(ui.camera.rotation.y), -Math.cos(ui.camera.rotation.y));
        // camera 前方 (−sin yaw, −cos yaw),地图上 x→x, z→y:ang = atan2(dz, dx)
      } else {
        var tg = ui.ctrl.target;
        ang = Math.atan2(tg.z - cam.z, tg.x - cam.x);
      }
      var cc = P(cam.x, cam.z);
      // 视野扇形
      g.beginPath();
      g.moveTo(cc[0], cc[1]);
      g.arc(cc[0], cc[1], fpvOn ? 13 : 17, ang - 0.42, ang + 0.42);
      g.closePath();
      g.fillStyle = '#ffe9c030';
      g.fill();
      // 箭头
      g.save();
      g.translate(cc[0], cc[1]);
      g.rotate(ang);
      g.beginPath();
      g.moveTo(7, 0); g.lineTo(-4, -4); g.lineTo(-4, 4);
      g.closePath();
      g.fillStyle = fpvOn ? '#8ff0a4' : '#ffe9c0';
      g.fill();
      g.strokeStyle = '#0a0f14'; g.lineWidth = 1; g.stroke();
      g.restore();

      /* ---- 雷达扫描线 ---- */
      var sweep = (performance.now() / 1400) % (Math.PI * 2);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 40 * sc, sweep, sweep + 0.5);
      g.closePath();
      g.fillStyle = 'rgba(116,208,238,.14)';
      g.fill();
    }
  };
})();
