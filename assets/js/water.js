/* ============================================================
 * 火星基地 · water.js —— 水系统与生命支持区(后勤保障区东翼)
 * 与能源区在基地南带成片,北接温室/制氧站,构成后勤保障带:
 *   · 水冰开采场 (42,-63) —— 钻塔/钻杆架/冰芯传送带/冰堆
 *   · 融冰净化厂 (31,-57) —— 融冰罐/过滤塔/净化罐列
 *   · 储水罐区   (24,-63) —— 3 立罐 + 1 卧罐
 *   · 水回收处理厂 (26,-52) —— 回收罐列 + 回收率屏(读 MARS.lifeSupport)
 *   · 生命支持舱 (15,-45) —— MOXIE 放大版制氧/CO₂ 回收/空气净化/
 *                            温湿度控制/应急氧储备罐组
 *   · 运水车 (36,-59) —— 罐车(静置待装)
 * 水/气管网走向见 config.js MARS.PIPES(埋地,地表标识在 base.js)。
 * 数据模型 MARS.lifeSupport 由 base.js 帧更新维护,本文件只读。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildWater = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    scene.add(group);
    var water = { group: group };

    var mHull = MARS.matStd(T.hullPanel, { roughness: 0.42, metalness: 0.55 });
    var mMetal = MARS.matStd(T.metal, { roughness: 0.35, metalness: 0.85 });
    var mMetalDark = MARS.matStd(T.metalDark, { roughness: 0.5, metalness: 0.7 });
    var mTank = MARS.matStd(T.tankWhite, { roughness: 0.38, metalness: 0.3 });
    var mPlate = MARS.matStd(T.plate, { roughness: 0.6, metalness: 0.5 });
    var mPipe = MARS.matStd(T.metal, { roughness: 0.3, metalness: 0.9 });
    var mIce = new THREE.MeshStandardMaterial({ color: 0xcfe8f2, roughness: 0.32, metalness: 0.05 });
    var mWaterBlue = MARS.matBasic(null, { color: 0x55c8ff });

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
      return obj;
    }
    function vox(mat, x, y, z, w, h, d, opts) { return MARS.vox(mat, x, y, z, w, h, d, opts); }
    function cyl(mat, x, y, z, rT, rB, h, seg) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg || 20), mat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    function pipe(x1, z1, x2, z2, r, y) {
      var dx = x2 - x1, dz = z2 - z1;
      var len = Math.hypot(dx, dz);
      var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), mPipe);
      m.rotation.z = Math.PI / 2;
      m.rotation.y = Math.atan2(dx, dz) + Math.PI / 2;
      m.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      m.castShadow = true;
      return m;
    }
    function sign(x, z, yaw, station, label) {
      var g = new THREE.Group();
      var y = MARS.terrainHeight(x, z);
      g.position.set(x, y, z);
      g.rotation.y = yaw;
      g.add(vox(mMetalDark, 0, 0, 0, 0.07, 1.05, 0.07, { castShadow: false }));
      var b = vox(MARS.matLambert(T.hazard), 0, 0.52, 0, 1.25, 0.52, 0.05, { castShadow: false });
      tag(b, station, label);
      g.add(b);
      group.add(g);
      return g;
    }
    function zonePad(x, z, w, d) {
      var y = MARS.terrainHeight(x, z);
      var m = new THREE.Mesh(MARS.sharedBox(), mPlate);
      m.scale.set(w, 0.14, d);
      m.position.set(x, y + 0.05, z);
      m.receiveShadow = true;
      m.raycast = function () { };
      group.add(m);
    }

    /* ============ 1. 生命支持舱 (15,-45) → station: lifesupport ============ */
    (function buildLifeSupport() {
      var X = 15, Z = -45;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '🫁 生命支持舱 · 生保区';
      var pad = vox(mPlate, 0, 0.02, 0, 8.6, 0.22, 6.4);
      pad.receiveShadow = true;
      tag(pad, 'lifesupport', LBL);
      g.add(pad);
      // 主舱:卧式圆筒(压力舱)+ 两端封头 + 顶部设备脊
      var body = cyl(mHull, 0, 1.55, 0, 1.35, 1.35, 6.2, 24);
      body.rotation.z = Math.PI / 2;
      body.castShadow = true;
      tag(body, 'lifesupport', LBL);
      g.add(body);
      [-3.1, 3.1].forEach(function (ex) {
        var cap = new THREE.Mesh(new THREE.SphereGeometry(1.35, 20, 12), mHull);
        cap.position.set(ex, 1.55, 0);
        cap.scale.x = 0.45;
        cap.castShadow = true;
        g.add(cap);
      });
      // 支腿
      [-2.2, 0, 2.2].forEach(function (lx) {
        g.add(vox(mMetalDark, lx, 0.24, -1.0, 0.22, 0.75, 0.22));
        g.add(vox(mMetalDark, lx, 0.24, 1.0, 0.22, 0.75, 0.22));
      });
      // 顶部设备脊:MOXIE 放大版进气箱(带格栅)+ CO₂ 回收罐 + 净化风机
      var moxie = vox(mMetalDark, -1.7, 2.95, 0, 1.7, 0.85, 1.5);
      tag(moxie, 'lifesupport', LBL);
      g.add(moxie);
      for (var gi = 0; gi < 4; gi++) {
        g.add(vox(mMetal, -2.35 + gi * 0.42, 3.12, 0.78, 0.16, 0.5, 0.06, { castShadow: false }));
      }
      var co2 = cyl(mTank, 0.4, 3.35, 0, 0.55, 0.55, 1.1, 16);
      tag(co2, 'lifesupport', LBL);
      g.add(co2);
      var fan = cyl(mMetal, 2.1, 3.3, 0, 0.5, 0.5, 0.5, 16);
      fan.rotation.x = Math.PI / 2;
      g.add(fan);
      water._lsFan = fan;
      // 舷窗带(暖光)
      for (var wi = 0; wi < 4; wi++) {
        var win = vox(MARS.matBasic(null, { color: 0xffd9a0 }), -2.2 + wi * 1.45, 1.72, 1.32, 0.55, 0.4, 0.06, { castShadow: false });
        win.raycast = function () { };
        g.add(win);
      }
      // 应急氧储备罐组(舱后 4 只立罐,绿标)
      for (var oi = 0; oi < 4; oi++) {
        var ot = cyl(mTank, -2.4 + oi * 1.6, 1.35, -2.6, 0.62, 0.62, 2.3, 16);
        tag(ot, 'lifesupport', LBL);
        g.add(ot);
        var domeT = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mTank);
        domeT.position.set(-2.4 + oi * 1.6, 2.5, -2.6);
        g.add(domeT);
        g.add(vox(MARS.matBasic(null, { color: 0x8ff0a4 }), -2.4 + oi * 1.6, 1.9, -1.95, 0.3, 0.3, 0.05, { castShadow: false }));
      }
      // 与制氧站的联络管(北向短管,接既有制氧站工艺链)
      g.add(pipe(2.8, 0.8, 5.6, 3.4, 0.09, 0.55));
      sign(X + 4.6, Z + 3.2, Math.PI * 0.8, 'lifesupport', LBL);
    })();

    /* ============ 2. 水回收处理厂 (26,-52) → station: recovery ============ */
    var recScreen = null;
    (function buildRecovery() {
      var X = 26, Z = -52;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '♻️ 水回收处理厂';
      zonePad(X, Z, 7.6, 6);
      // 处理罐列:灰水罐(暗)/ 净化罐(白)/ 净水罐(白蓝标)
      var kinds = [
        { dx: -2.2, mat: mMetalDark }, { dx: 0, mat: mTank }, { dx: 2.2, mat: mTank }
      ];
      kinds.forEach(function (k, i) {
        var t = cyl(k.mat, k.dx, 1.15, -0.8, 0.95, 0.95, 2.3, 20);
        tag(t, 'recovery', LBL);
        g.add(t);
        var top = new THREE.Mesh(new THREE.SphereGeometry(0.95, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), k.mat);
        top.position.set(k.dx, 2.3, -0.8);
        top.castShadow = true;
        g.add(top);
        if (i === 2) g.add(vox(mWaterBlue, k.dx, 1.5, 0.18, 0.5, 0.28, 0.05, { castShadow: false }));
      });
      // 泵房小箱 + 管桥
      var pump = vox(mHull, -1.2, 0.24, 1.6, 2.6, 1.3, 1.6);
      tag(pump, 'recovery', LBL);
      g.add(pump);
      g.add(pipe(-2.2, 0.1, 2.2, 0.1, 0.07, 2.0));
      // 回收率屏(读 MARS.lifeSupport.recycle / waterLevel)
      var cv = document.createElement('canvas');
      cv.width = 768; cv.height = 432;   // 【分辨率修复 2026-12-03】256×144 贴 1.7m 屏只有 150 px/m → ×3;绘制处 setTransform(×3)
      var tex = new THREE.CanvasTexture(cv);
      tex.anisotropy = 8;
      tex.colorSpace = THREE.SRGBColorSpace;
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.95),
        new THREE.MeshBasicMaterial({ map: tex }));
      scr.position.set(1.6, 1.35, 2.42);
      scr.rotation.y = Math.PI;
      tag(scr, 'recovery', LBL);
      g.add(scr);
      g.add(vox(mMetalDark, 1.6, 0.24, 2.45, 1.9, 2.2, 0.05));   // 【纸薄化 2026-12-03】回收屏背板 0.12 → 0.05,前脸贴回屏面(2.42)
      recScreen = { cv: cv, tex: tex, acc: 1 };
      sign(X - 4.4, Z + 3.4, Math.PI * 0.85, 'recovery', LBL);
    })();

    /* ============ 3. 融冰净化厂 (31,-57) → station: waterworks ============ */
    (function buildMeltPlant() {
      var X = 31, Z = -57;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '🏭 融冰净化厂 · 水厂';
      zonePad(X, Z, 8.6, 7);
      // 融冰罐(大,带加热带)
      var melt = cyl(mTank, -2.4, 1.5, -1, 1.5, 1.5, 3.0, 24);
      tag(melt, 'waterworks', LBL);
      g.add(melt);
      var mt = new THREE.Mesh(new THREE.SphereGeometry(1.5, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2), mTank);
      mt.position.set(-2.4, 3.0, -1);
      mt.castShadow = true;
      g.add(mt);
      [0.7, 1.5, 2.3].forEach(function (hy) {
        var band = cyl(MARS.matLambert(T.hazard), -2.4, hy, -1, 1.53, 1.53, 0.16, 24);
        band.castShadow = false;
        g.add(band);
      });
      // 过滤塔(细高,三段)
      var ft = new THREE.Group();
      ft.position.set(0.6, 0.24, -1.4);
      g.add(ft);
      [0, 1, 2].forEach(function (si) {
        var seg = cyl(si === 1 ? mMetalDark : mTank, 0, 0.75 + si * 1.35, 0, 0.62, 0.62, 1.3, 18);
        tag(seg, 'waterworks', LBL);
        ft.add(seg);
      });
      // 净化罐 ×2
      [2.6, 3.9].forEach(function (ox) {
        var pt = cyl(mTank, ox - 1.2, 1.05, 1.6, 0.85, 0.85, 1.9, 18);
        tag(pt, 'waterworks', LBL);
        g.add(pt);
      });
      // 厂内工艺管:融冰罐 → 过滤塔 → 净化罐
      g.add(pipe(-1.1, -1, 0.2, -1.3, 0.08, 2.2));
      g.add(pipe(1.1, -0.9, 1.5, 1.2, 0.08, 1.6));
      sign(X + 4.8, Z + 3.8, Math.PI * 0.85, 'waterworks', LBL);
    })();

    /* ============ 4. 储水罐区 (24,-63) → station: watertanks ============ */
    (function buildTanks() {
      var X = 24, Z = -63;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '🛢️ 储水罐区';
      zonePad(X, Z, 9.5, 6.5);
      [-3, 0, 3].forEach(function (ox, i) {
        var t = cyl(mTank, ox, 1.6, -0.8, 1.25, 1.25, 3.2, 22);
        tag(t, 'watertanks', LBL);
        g.add(t);
        var top = new THREE.Mesh(new THREE.SphereGeometry(1.25, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), mTank);
        top.position.set(ox, 3.2, -0.8);
        top.castShadow = true;
        g.add(top);
        // 液位窗(蓝,高度随储水量在 update 里缩放)
        var win = vox(mWaterBlue, ox, 0.5, 0.48, 0.34, 2.2, 0.05, { castShadow: false });
        win.raycast = function () { };
        g.add(win);
        (water._tankWins = water._tankWins || []).push(win);
      });
      // 卧罐(缓冲)
      var ht = cyl(mTank, 0, 1.05, 2.2, 0.85, 0.85, 5.6, 18);
      ht.rotation.z = Math.PI / 2;
      tag(ht, 'watertanks', LBL);
      g.add(ht);
      [-2, 2].forEach(function (lx) {
        g.add(vox(mMetalDark, lx, 0.24, 2.2, 0.3, 0.5, 1.1));
      });
      sign(X - 5.4, Z + 3.6, Math.PI * 0.9, 'watertanks', LBL);
    })();

    /* ============ 5. 水冰开采场 (42,-63) → station: drill ============ */
    (function buildDrill() {
      var X = 42, Z = -63;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '⛏️ 水冰开采场 · 钻井';
      zonePad(X, Z, 10, 8);
      // 钻塔:四腿桁架收分到顶台 + 顶轮
      var rig = new THREE.Group();
      rig.position.set(0, 0.24, -1);
      g.add(rig);
      var legPairs = [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]];
      legPairs.forEach(function (lp) {
        var leg = vox(mMetal, lp[0] * 0.82, 0, lp[1] * 0.82, 0.14, 6.4, 0.14);
        leg.rotation.z = lp[0] > 0 ? 0.055 : -0.055;
        leg.rotation.x = lp[1] > 0 ? -0.055 : 0.055;
        tag(leg, 'drill', LBL);
        rig.add(leg);
      });
      [1.6, 3.4, 5.2].forEach(function (hy) {
        var s = 2.6 - hy * 0.09;
        var ringF = vox(mMetalDark, 0, hy, 0, s, 0.1, s, { castShadow: false });
        rig.add(ringF);
      });
      var top2 = vox(mMetalDark, 0, 6.4, 0, 1.1, 0.5, 1.1);
      tag(top2, 'drill', LBL);
      rig.add(top2);
      // 钻杆(垂入井口)+ 井口盘
      var rod = cyl(mMetal, 0, 3.4, -1, 0.09, 0.09, 4.6, 10);
      g.add(rod);
      water._drillRod = rod;
      var collar = cyl(mMetalDark, 0, 0.32, -1, 0.55, 0.7, 0.3, 16);
      g.add(collar);
      // 钻杆架(备用杆横排)
      var rack = new THREE.Group();
      rack.position.set(-3.4, 0.24, 1.8);
      rack.rotation.y = 0.5;
      g.add(rack);
      rack.add(vox(mMetalDark, 0, 0, 0, 3.2, 0.5, 0.3));
      for (var ri = 0; ri < 5; ri++) {
        var rp = cyl(mPipe, -1.3 + ri * 0.65, 0.62, 0, 0.07, 0.07, 2.6, 8);
        rp.rotation.x = Math.PI / 2;
        rack.add(rp);
      }
      // 冰芯传送带:井口 → 西(向融冰厂方向),斜置辊道 + 冰块
      var belt = new THREE.Group();
      belt.position.set(-2.2, 0.24, -1);
      belt.rotation.y = Math.PI / 2 + 0.35;
      g.add(belt);
      var bed = vox(mMetalDark, 0, 0.55, 0, 0.7, 0.14, 5.6);
      tag(bed, 'drill', LBL);
      belt.add(bed);
      water._iceBlocks = [];
      for (var bi = 0; bi < 4; bi++) {
        var ib = vox(mIce, 0, 0.72, -2.2 + bi * 1.4, 0.5, 0.34, 0.8, { castShadow: false });
        belt.add(ib);
        water._iceBlocks.push(ib);
      }
      [-2.6, 2.6].forEach(function (lz) {
        belt.add(vox(mMetalDark, -0.3, 0, lz, 0.12, 0.55, 0.12, { castShadow: false }));
        belt.add(vox(mMetalDark, 0.3, 0, lz, 0.12, 0.55, 0.12, { castShadow: false }));
      });
      // 冰块堆(开采暂存)
      [[3.4, 1.8], [4.2, 2.6], [3.8, 1.0], [4.4, 1.8]].forEach(function (ip, i2) {
        var blk = vox(mIce, ip[0], 0.24 + (i2 === 3 ? 0.45 : 0), ip[1], 0.7, 0.45, 0.7, { castShadow: false });
        blk.rotation.y = i2 * 0.4;
        g.add(blk);
      });
      // 设备箱(动力/控制)
      var ctl = vox(mHull, 2.8, 0.24, -2.8, 1.8, 1.25, 1.1);
      tag(ctl, 'drill', LBL);
      g.add(ctl);
      sign(X - 5.6, Z + 4.4, Math.PI * 0.8, 'drill', LBL);
    })();

    /* ============ 6. 运水车 (36,-59) → station: waterworks ============ */
    (function buildHauler() {
      var X = 36, Z = -59;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      g.rotation.y = -0.5;
      group.add(g);
      var LBL = '🚛 运水车 · 水厂';
      // 底盘 + 6 轮
      g.add(vox(mMetalDark, 0, 0.42, 0, 3.6, 0.3, 1.5));
      [[-1.2, -0.82], [0, -0.82], [1.2, -0.82], [-1.2, 0.82], [0, 0.82], [1.2, 0.82]].forEach(function (wp) {
        var w = cyl(mMetalDark, wp[0], 0.42, wp[1], 0.42, 0.42, 0.24, 14);
        w.rotation.x = Math.PI / 2;
        g.add(w);
      });
      // 罐体(卧式)+ 驾驶室
      var tank = cyl(mTank, -0.3, 1.35, 0, 0.78, 0.78, 2.9, 20);
      tank.rotation.z = Math.PI / 2;
      tag(tank, 'waterworks', LBL);
      g.add(tank);
      var cab = vox(mHull, 1.75, 0.72, 0, 0.85, 0.95, 1.4);
      tag(cab, 'waterworks', LBL);
      g.add(cab);
      g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 2.16, 1.28, 0, 0.06, 0.4, 1.1, { castShadow: false }));
    })();

    /* ============ 帧更新:回收率屏 / 罐液位 / 风机 / 冰块流 ============ */
    var wt = 0;
    water.update = function (dt) {
      wt += dt;
      var ls = MARS.lifeSupport;
      if (recScreen) {
        recScreen.acc += dt;
        if (recScreen.acc > 0.5) {
          recScreen.acc = 0;
          var c = recScreen.cv.getContext('2d');
          c.setTransform(3, 0, 0, 3, 0, 0);
          c.fillStyle = '#0a1410'; c.fillRect(0, 0, 256, 144);
          c.fillStyle = '#55c8ff'; c.font = 'bold 17px Consolas,monospace';
          c.fillText('WATER RECOVERY', 14, 28);
          c.fillStyle = '#8ff0a4'; c.font = '15px Consolas,monospace';
          if (ls) {
            c.fillText('回收率 ' + ls.recycle.toFixed(1) + ' %', 14, 58);
            c.fillText('储水位 ' + ls.waterLevel.toFixed(0) + ' %', 14, 82);
            c.fillText('冰芯库存 ' + ls.iceKg + ' kg', 14, 106);
          }
          c.fillStyle = '#5d7a68'; c.font = '12px Consolas,monospace';
          c.fillText('灰水 → 净化 → 回用', 14, 130);
          recScreen.tex.needsUpdate = true;
        }
      }
      if (ls && water._tankWins) {
        var h = 0.35 + (ls.waterLevel / 100) * 1.95;
        water._tankWins.forEach(function (w) {
          w.scale.y = h;
          w.position.y = 0.5 + h / 2;   // 底边锚定,液位只涨顶
        });
      }
      if (water._lsFan) water._lsFan.rotation.z = wt * 2.4;
      if (water._drillRod) water._drillRod.rotation.y = wt * 1.5;
      if (water._iceBlocks) {
        water._iceBlocks.forEach(function (ib, i) {
          ib.position.z = -2.2 + ((wt * 0.35 + i * 1.4) % 4.6);
        });
      }
    };
    return water;
  };
})();
