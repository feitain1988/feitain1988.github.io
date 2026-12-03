/* ============================================================
 * 火星基地 · lab.js —— 科研实验室穹顶内部(28,-8) R6.5
 * 工作区核心:与温室(样本来源)、图书馆各有一条直连拱廊,枢纽
 * 放射支廊直达。内部分区:
 *   · 地质/生物样本分析区 —— 双实验台(显微镜/离心机/试剂架/样本盒)
 *   · 无尘室 —— 玻璃隔间 + 风淋门 + 洁净工作台(西北角)
 *   · 样本冷藏库 —— 沿南壁的冷藏柜列(-80°C 深冷/岩芯冷藏)
 *   · 中央全息星图台(杰泽罗采样点分布)+ 环形数据屏
 * 穹壳/地板/拱廊由 dome.js 按 DOMES/TUBES 统一生成,本文件只填充。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildLab = function (scene) {
    var T = MARS.tex;
    var LX = 28, LZ = -8, F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    scene.add(group);
    var lab = { group: group };

    var mMetal = MARS.matStd(T.metal, { roughness: 0.35, metalness: 0.85 });
    var mMetalDark = MARS.matStd(T.metalDark, { roughness: 0.5, metalness: 0.7 });
    var mHull = MARS.matStd(T.hullPanel, { roughness: 0.42, metalness: 0.55 });
    var mWhite = new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.5, metalness: 0.2 });
    var mGlass = new THREE.MeshPhysicalMaterial({
      color: 0xcfeef8, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.22
    });

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
      return obj;
    }
    function vox(mat, x, y, z, w, h, d, opts) { return MARS.vox(mat, x, y, z, w, h, d, opts); }
    function L2W(g, lx, lz) { g.position.set(LX + lx, F, LZ + lz); }

    var LBL = '🔬 科研实验室';

    /* ---------- 实验台 ×2(分析区,东西向) ---------- */
    function bench(lx, lz, yaw) {
      var g = new THREE.Group();
      L2W(g, lx, lz);
      g.rotation.y = yaw;
      group.add(g);
      var top = vox(mWhite, 0, 0.86, 0, 3.4, 0.08, 1.2);
      top.castShadow = true;
      tag(top, 'lab', LBL);
      g.add(top);
      [-1.5, 1.5].forEach(function (ox) {
        g.add(vox(mMetalDark, ox, 0, -0.45, 0.12, 0.86, 0.12));
        g.add(vox(mMetalDark, ox, 0, 0.45, 0.12, 0.86, 0.12));
      });
      // 试剂架(后排):横杆 + 彩色试剂瓶
      g.add(vox(mMetal, 0, 1.5, -0.48, 3.2, 0.06, 0.3));
      var bottleCols = [0x7fd0ff, 0xffb03a, 0x8ff0a4, 0xff8a7a, 0xc9a0ff, 0x7fd0ff, 0xffd98a, 0x8ff0a4];
      bottleCols.forEach(function (c, i) {
        var b = vox(new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.1 }),
          -1.4 + i * 0.4, 1.53, -0.48, 0.16, 0.34, 0.16, { castShadow: false });
        g.add(b);
      });
      // 显微镜(左):立柱 + 镜筒 + 载物台
      var mic = new THREE.Group();
      mic.position.set(-1.1, 0.94, 0.1);
      g.add(mic);
      mic.add(vox(mMetalDark, 0, 0, 0, 0.3, 0.05, 0.24));
      mic.add(vox(mMetalDark, -0.08, 0.05, 0, 0.07, 0.4, 0.07));
      var tubeM = vox(mMetal, 0.02, 0.3, 0, 0.09, 0.34, 0.09);
      tubeM.rotation.z = -0.35;
      mic.add(tubeM);
      // 离心机(右):圆筒 + 顶盖
      var cen = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.3, 18), mHull);
      cen.position.set(0.9, 1.09, 0);
      cen.castShadow = true;
      g.add(cen);
      var lid = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.05, 18), mMetalDark);
      lid.position.set(0.9, 1.26, 0);
      g.add(lid);
      lab._centrifuge = lid;
      // 样本盒排(中):岩芯管 + 密封盒
      for (var si = 0; si < 4; si++) {
        var core = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.5, 10),
          new THREE.MeshStandardMaterial({ color: 0xb0562f, roughness: 0.8 }));
        core.rotation.z = Math.PI / 2;
        core.position.set(-0.35 + (si % 2) * 0.2, 0.97 + Math.floor(si / 2) * 0.11, 0.32);
        g.add(core);
      }
      // 台面数据屏
      var scr = vox(MARS.matBasic(null, { color: 0x9fe0ff }), 1.55, 1.0, -0.3, 0.02, 0.42, 0.6, { castShadow: false });   // 【纸薄化 2026-12-03】台面数据屏 0.05 → 0.02
      scr.rotation.z = -0.12;
      g.add(scr);
      return g;
    }
    bench(-2.8, 2.8, Math.PI / 4);
    bench(2.8, -2.8, Math.PI / 4 + Math.PI);

    /* ---------- 无尘室(西北角):玻璃隔间 + 风淋门 + 洁净台 ---------- */
    (function cleanroom() {
      var g = new THREE.Group();
      L2W(g, -3.4, -3.4);
      group.add(g);
      var LBL2 = '🧫 无尘室 · 实验室';
      // 玻璃围壁(留东南开口)+ 顶
      var w1 = vox(mGlass, 0, 0, -1.4, 3.0, 2.5, 0.06, { castShadow: false });
      tag(w1, 'lab', LBL2);
      g.add(w1);
      var w2 = vox(mGlass, -1.5, 0, 0, 0.06, 2.5, 2.9, { castShadow: false });
      tag(w2, 'lab', LBL2);
      g.add(w2);
      var roof = vox(mGlass, 0, 2.5, 0, 3.0, 0.06, 2.9, { castShadow: false });
      g.add(roof);
      // 风淋门框(开口侧,带警示条)
      g.add(vox(MARS.matLambert(T.hazard), 1.5, 0, 0.9, 0.08, 0.18, 1.6, { castShadow: false }));
      g.add(vox(mMetal, 1.5, 2.2, 0.9, 0.08, 0.3, 1.6));
      // 洁净工作台 + 台内样本盘
      var ct = vox(mWhite, 0, 0.8, -0.6, 2.2, 0.08, 0.9);
      tag(ct, 'lab', LBL2);
      g.add(ct);
      [-0.9, 0.9].forEach(function (ox) { g.add(vox(mMetalDark, ox, 0, -0.6, 0.1, 0.8, 0.8)); });
      for (var i = 0; i < 6; i++) {
        g.add(vox(new THREE.MeshStandardMaterial({ color: 0xd8b28a, roughness: 0.7 }),
          -0.75 + i * 0.3, 0.88, -0.6, 0.18, 0.07, 0.5, { castShadow: false }));
      }
      // 顶部 FFU 风机滤网(发光格栅)
      var ffu = vox(MARS.matBasic(null, { color: 0xd8f4ff }), 0, 2.42, -0.4, 1.8, 0.05, 1.4, { castShadow: false });
      ffu.raycast = function () { };
      g.add(ffu);
    })();

    /* ---------- 样本冷藏库(南壁柜列) ---------- */
    (function coldStorage() {
      var g = new THREE.Group();
      L2W(g, 0, -4.6);
      group.add(g);
      var LBL3 = '🧊 样本冷藏库 · 实验室';
      for (var i = 0; i < 3; i++) {
        var cab = vox(i === 1 ? mMetalDark : mHull, -1.7 + i * 1.7, 0, 0, 1.5, 2.2, 0.8);
        cab.castShadow = true;
        tag(cab, 'lab', LBL3);
        g.add(cab);
        // 柜门观察窗 + 温度灯
        g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), -1.7 + i * 1.7, 1.35, 0.42, 0.7, 0.6, 0.04, { castShadow: false }));
        var tl = vox(MARS.matBasic(null, { color: 0x55c8ff }), -1.7 + i * 1.7 + 0.55, 1.95, 0.42, 0.12, 0.12, 0.04, { castShadow: false });
        tl.raycast = function () { };
        g.add(tl);
      }
      // 库牌
      g.add(vox(MARS.matLambert(T.hazard), 0, 2.28, 0, 2.2, 0.22, 0.06, { castShadow: false }));
    })();

    /* ---------- 中央:采样点全息台 + 数据环屏 ---------- */
    (function holo() {
      var g = new THREE.Group();
      L2W(g, 0.4, 0.6);
      group.add(g);
      var baseC = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.0, 0.5, 24), mMetalDark);
      baseC.position.y = 0.25;
      baseC.castShadow = true;
      tag(baseC, 'lab', LBL);
      g.add(baseC);
      var disc = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.05, 24),
        MARS.matBasic(null, { color: 0x2a9fd8 }));
      disc.position.y = 0.53;
      g.add(disc);
      // 全息采样点(杰泽罗三角洲示意:浮空光点群)
      lab._holoPts = [];
      var rng = MARS.rng(41);
      for (var i = 0; i < 14; i++) {
        var p = new THREE.Mesh(MARS.sharedBox(),
          new THREE.MeshBasicMaterial({ color: i % 3 ? 0x7fd0ff : 0xffb03a }));
        var a = rng() * Math.PI * 2, rr = 0.15 + rng() * 0.55;
        p.scale.set(0.05, 0.05, 0.05);
        p.position.set(Math.cos(a) * rr, 0.85 + rng() * 0.4, Math.sin(a) * rr);
        p.raycast = function () { };
        g.add(p);
        lab._holoPts.push({ m: p, y: p.position.y, ph: rng() * 6 });
      }
    })();

    /* ---------- 零散:样本转运箱 / 气瓶架 / 座椅 ---------- */
    (function extras() {
      var g = new THREE.Group();
      L2W(g, 3.6, 3.4);
      g.rotation.y = -0.7;
      group.add(g);
      for (var i = 0; i < 3; i++) {
        var bx = vox(i === 1 ? MARS.matLambert(T.hazard) : mHull, i * 0.75 - 0.75, (i === 2 ? 0.42 : 0), 0, 0.68, 0.42, 0.5);
        tag(bx, 'lab', LBL);
        g.add(bx);
      }
      var g2 = new THREE.Group();
      L2W(g2, -4.6, 0.8);
      g2.rotation.y = Math.PI / 2;
      group.add(g2);
      for (var j = 0; j < 3; j++) {
        var bt = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 1.1, 12),
          new THREE.MeshStandardMaterial({ color: [0x8a94a0, 0x5f8f5a, 0x8a94a0][j], roughness: 0.4, metalness: 0.6 }));
        bt.position.set(j * 0.45 - 0.45, 0.55, 0);
        bt.castShadow = true;
        g2.add(bt);
      }
      // 实验椅 ×3(台边)
      [[-1.2, 1.6, 2.6], [1.8, -1.4, -0.6], [-3.9, -2.2, 0.8]].forEach(function (sp) {
        var sg = new THREE.Group();
        L2W(sg, sp[0], sp[1]);
        sg.rotation.y = sp[2];
        group.add(sg);
        sg.add(vox(mMetalDark, 0, 0.55, 0, 0.5, 0.07, 0.48));
        sg.add(vox(mMetalDark, 0, 0, -0.22, 0.08, 0.55, 0.44));
        sg.add(vox(mMetal, 0, 0, 0, 0.09, 0.55, 0.09));
      });
    })();

    var lt = 0;
    lab.update = function (dt) {
      lt += dt;
      if (lab._centrifuge) lab._centrifuge.rotation.y = lt * 7;
      if (lab._holoPts) {
        lab._holoPts.forEach(function (p) {
          p.m.position.y = p.y + Math.sin(lt * 1.4 + p.ph) * 0.05;
        });
      }
    };
    return lab;
  };
})();
