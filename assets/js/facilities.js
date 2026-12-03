/* ============================================================
 * 火星基地 · facilities.js —— 专项设施三件(布局重规划新增)
 *   · 维修车间 + 3D 打印制造舱 (-46,-2) —— 机库式建筑:机修工位/
 *     零件架/3D 打印机组/维修升降台,经气密连廊连居住穹顶;
 *     Cybertruck 与无人机在此检修补给(车本体逻辑在 rover.js)
 *   · 辐射避难所 (-19.7,-27.8) —— 半地下加厚防护:地上只见出入口塔与
 *     一道低矮覆土埂,主体在地下(覆土 3 m + 水墙),太阳风暴/强辐射
 *     事件时全员下撤,独立生命支持 + 应急物资可撑 7 天;现贴餐厅
 *     穹顶西南侧,入口塔转向餐厅、以短颈气密走廊与餐厅直连 ——
 *     风暴时不用出室外、不用穿宇航服即可进入(土埂不被走廊压)
 *   · 宇航服维护间 (-5.6,19.8) —— 卡在主气闸与舱外之间的必经站:
 *     一条气密连廊把维护间门口与气闸栈桥西沿焊成一体,出/回舱
 *     动线被强制编排成 —— 出舱:气闸 → 连廊 → 维护间(服检/取用
 *     外勤服)→ 舱外;回舱:舱外 → 维护间(气幕除尘 + 负压抽尘、
 *     脱服上架)→ 连廊 → 气闸 → 主区。EVA 巡逻路线双向都真的
 *     停进维护间(creatures.js 路点),不再是栈桥旁的孤立小屋;
 *     宇航服保养架、备用服存放,门口高氯酸盐粉尘警示牌
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildFacilities = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    scene.add(group);
    var fac = { group: group };

    var mHull = MARS.matStd(T.hullPanel, { roughness: 0.42, metalness: 0.55 });
    var mMetal = MARS.matStd(T.metal, { roughness: 0.35, metalness: 0.85 });
    var mMetalDark = MARS.matStd(T.metalDark, { roughness: 0.5, metalness: 0.7 });
    var mPlate = MARS.matStd(T.plate, { roughness: 0.6, metalness: 0.5 });
    var mSoil = MARS.matLambert(T.soilDark);

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
      return obj;
    }
    function vox(mat, x, y, z, w, h, d, opts) { return MARS.vox(mat, x, y, z, w, h, d, opts); }
    function cyl(mat, x, y, z, rT, rB, h, seg) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, seg || 18), mat);
      m.position.set(x, y, z);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }
    function groundPad(x, z, w, d) {
      var y = MARS.terrainHeight(x, z);
      var m = new THREE.Mesh(MARS.sharedBox(), mPlate);
      m.scale.set(w, 0.14, d);
      m.position.set(x, y + 0.05, z);
      m.receiveShadow = true;
      m.raycast = function () { };
      group.add(m);
    }

    /* ============ 1. 维修车间 + 3D 打印制造舱 (-46,-2) ============ */
    (function buildWorkshop() {
      var X = -46, Z = -2;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      group.add(g);
      var LBL = '🔧 维修车间 · 制造舱';
      groundPad(X, Z, 15, 11);
      // 机库主体:三壁 + 拱顶,东侧敞开大门(连廊口在东墙)
      var back = vox(mHull, 0, 0.24, -4.2, 13, 3.6, 0.35);
      back.castShadow = true;
      tag(back, 'workshop', LBL);
      g.add(back);
      [-6.3, 6.3].forEach(function (ox) {
        var side = vox(mHull, ox, 0.24, 0, 0.35, 3.6, 8.8);
        side.castShadow = true;
        tag(side, 'workshop', LBL);
        g.add(side);
      });
      var roofGeo = new THREE.CylinderGeometry(6.9, 6.9, 9.4, 20, 1, true, Math.PI / 2, Math.PI);
      roofGeo.rotateX(Math.PI / 2);   // 烘焙:轴转 Z 向,弧面落在上半 → 拱顶
      var roof = new THREE.Mesh(roofGeo, mHull);
      roof.position.set(0, 3.84, 0);
      roof.scale.set(1, 0.36, 1);     // 压扁成浅拱(升起 ≈2.5m)
      roof.castShadow = true;
      tag(roof, 'workshop', LBL);
      g.add(roof);
      // 东墙(连廊侧):墙体 + 门洞暗框(拱廊门框由 dome.js 生成)
      var east1 = vox(mHull, 6.5, 0.24, -3.4, 0.35, 3.6, 3.4);
      tag(east1, 'workshop', LBL);
      g.add(east1);
      var east2 = vox(mHull, 6.5, 0.24, 3.6, 0.35, 3.6, 3.2);
      tag(east2, 'workshop', LBL);
      g.add(east2);
      g.add(vox(mMetalDark, 6.5, 0.24, 0.1, 0.2, 3.1, 3.6, { castShadow: false }));
      // 大门卷帘(南段半开)+ 门楣灯带
      var shutter = vox(mMetalDark, 3.4, 2.2, 4.42, 5.4, 1.7, 0.14);
      tag(shutter, 'workshop', LBL);
      g.add(shutter);
      g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, 3.95, 4.42, 12.4, 0.12, 0.1, { castShadow: false }));
      // —— 机修工位(西侧):工作台 + 工具墙 + 吊臂
      var wt2 = new THREE.Group();
      wt2.position.set(-4.4, 0.31, -2.6);
      g.add(wt2);
      var wtop = vox(mMetalDark, 0, 0.82, 0, 3.4, 0.08, 1.1);
      tag(wtop, 'workshop', LBL);
      wt2.add(wtop);
      [-1.55, 1.55].forEach(function (ox) { wt2.add(vox(mMetal, ox, 0, -0.4, 0.1, 0.82, 0.1)); wt2.add(vox(mMetal, ox, 0, 0.4, 0.1, 0.82, 0.1)); });
      wt2.add(vox(mHull, 0, 1.75, -0.52, 3.4, 1.1, 0.08));   // 工具墙板
      var toolCols = [0xff8a5e, 0xffd98a, 0x9fe0ff, 0x8ff0a4, 0xd8dde3, 0xff8a5e, 0x9fe0ff, 0xffd98a];
      toolCols.forEach(function (c, i) {
        wt2.add(vox(new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0.4 }),
          -1.45 + i * 0.41, 1.45 + (i % 2) * 0.35, -0.44, 0.14, 0.4, 0.06, { castShadow: false }));
      });
      // 待修部件:轮毂 + 机械臂段
      var hubW = cyl(mMetalDark, -0.9, 1.05, 0.1, 0.3, 0.3, 0.18, 16);
      hubW.rotation.x = Math.PI / 2;
      wt2.add(hubW);
      wt2.add(vox(mMetal, 0.7, 0.9, 0, 1.1, 0.16, 0.22));
      // —— 零件架(北壁):三层货架 + 零件箱
      var rack = new THREE.Group();
      rack.position.set(0.5, 0.31, -3.55);
      g.add(rack);
      [-2.6, 2.6].forEach(function (ox) { rack.add(vox(mMetal, ox, 0, 0, 0.12, 2.3, 0.7)); });
      [0.5, 1.25, 2.0].forEach(function (hy) {
        var shelf = vox(mMetalDark, 0, hy, 0, 5.4, 0.07, 0.75);
        tag(shelf, 'workshop', LBL);
        rack.add(shelf);
        for (var bi = 0; bi < 5; bi++) {
          if ((bi + Math.round(hy * 2)) % 3 === 0) continue;
          rack.add(vox(bi % 2 ? mHull : MARS.matLambert(T.hazard), -2.1 + bi * 1.05, hy + 0.07, 0, 0.8, 0.42, 0.55, { castShadow: false }));
        }
      });
      // —— 3D 打印机组(南侧):3 台框架式打印机,打印头往复
      fac._printers = [];
      for (var pi = 0; pi < 3; pi++) {
        var pr = new THREE.Group();
        pr.position.set(-3.6 + pi * 2.2, 0.31, 2.6);
        g.add(pr);
        [-0.55, 0.55].forEach(function (ox) {
          pr.add(vox(mMetalDark, ox, 0, -0.45, 0.09, 1.5, 0.09));
          pr.add(vox(mMetalDark, ox, 0, 0.45, 0.09, 1.5, 0.09));
        });
        pr.add(vox(mMetalDark, 0, 1.5, 0, 1.2, 0.09, 1.0));
        var bedp = vox(mMetal, 0, 0.35, 0, 1.0, 0.06, 0.85);
        tag(bedp, 'workshop', '🖨️ 3D 打印制造舱 · 车间');
        pr.add(bedp);
        var part = vox(new THREE.MeshStandardMaterial({ color: 0xd8734a, roughness: 0.6 }),
          0, 0.41, 0, 0.4, 0.05 + pi * 0.1, 0.4, { castShadow: false });
        pr.add(part);
        var head = vox(mHull, 0, 1.18, 0, 0.22, 0.3, 0.22);
        pr.add(head);
        fac._printers.push({ head: head, part: part, ph: pi * 2.1, h0: part.scale.y });
      }
      // —— 维修升降台(中央):剪式台 + 检修中的小型探测车骨架
      var lift = new THREE.Group();
      lift.position.set(1.8, 0.31, -0.6);
      g.add(lift);
      var ltop = vox(mMetalDark, 0, 0.95, 0, 2.6, 0.12, 1.5);
      tag(ltop, 'workshop', LBL);
      lift.add(ltop);
      lift.add(vox(mMetal, -0.8, 0, 0, 0.14, 0.95, 1.2));
      lift.add(vox(mMetal, 0.8, 0, 0, 0.14, 0.95, 1.2));
      var frame = vox(mHull, 0, 1.35, 0, 1.9, 0.5, 1.1);
      tag(frame, 'workshop', LBL);
      lift.add(frame);
      [[-0.8, -0.62], [0.8, -0.62], [-0.8, 0.62], [0.8, 0.62]].forEach(function (wp) {
        var w = cyl(mMetalDark, wp[0], 1.15, wp[1], 0.28, 0.28, 0.16, 12);
        w.rotation.x = Math.PI / 2;
        lift.add(w);
      });
      // 无人机停机坪(门外东南小坪 + 备用四旋翼)
      var dpad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 20), mPlate);
      var dpy = MARS.terrainHeight(X + 5.5, Z + 6.5);
      dpad.position.set(X + 5.5, dpy + 0.04, Z + 6.5);
      dpad.receiveShadow = true;
      group.add(dpad);
      var dr = new THREE.Group();
      dr.position.set(X + 5.5, dpy + 0.35, Z + 6.5);
      group.add(dr);
      var dbody = vox(mHull, 0, 0, 0, 0.5, 0.18, 0.5);
      tag(dbody, 'workshop', '🛸 检修无人机 · 车间停机坪');
      dr.add(dbody);
      [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].forEach(function (rp) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16), mMetalDark);
        ring.geometry.rotateX(Math.PI / 2);
        ring.position.set(rp[0], 0.08, rp[1]);
        dr.add(ring);
      });
      fac._droneProp = dr;
      // 车间牌
      var sp = vox(mMetalDark, 5.2, 0.31, 4.6, 0.07, 1.05, 0.07, { castShadow: false });
      g.add(sp);
      var sb = vox(MARS.matLambert(T.hazard), 5.2, 0.83, 4.6, 1.3, 0.55, 0.05, { castShadow: false });
      tag(sb, 'workshop', LBL);
      g.add(sb);
    })();

    /* ============ 2. 辐射避难所 (-19.7,-27.8):半地下,贴餐厅穹顶短颈直连 ============ */
    (function buildShelter() {
      var X = -19.7, Z = -27.82;
      var g = new THREE.Group();
      var gy = MARS.terrainHeight(X, Z);
      g.position.set(X, gy, Z);
      g.rotation.y = 0.835;   // 入口塔(局部 +z 侧)转向餐厅穹顶心,塔门正对短颈走廊口(dome.js TUBES 末条)
      group.add(g);
      var LBL = '☢️ 辐射避难所 · 地下层';
      // 覆土埂(低矮防护土埂:Ø≈5m、高≈0.9m,不再是埋人的大土包;
      // 真正的 3m 覆土屏蔽在地下层上方,这里只是地表表达)
      var mound = new THREE.Mesh(new THREE.SphereGeometry(3.4, 22, 14), mSoil);
      mound.scale.set(0.74, 0.25, 0.74);
      mound.position.y = 0.05;
      mound.castShadow = true; mound.receiveShadow = true;
      tag(mound, 'shelter', LBL);
      g.add(mound);
      // 出入口塔:立在土埂北侧边缘的平地上(门槛高出地面约 0.2m,
      // 一级踏步进出;塔身接地、井筒向下通地下层,不埋不悬空)
      var tower = new THREE.Group();
      tower.position.set(0, 0.12, 3.1);
      g.add(tower);
      var shaft = vox(mHull, 0, -0.55, 0, 1.7, 1.9, 1.3);
      shaft.castShadow = true;
      tag(shaft, 'shelter', LBL);
      tower.add(shaft);
      var doorM = vox(mMetalDark, 0, 0.1, 0.68, 1.05, 1.65, 0.1);
      tag(doorM, 'shelter', LBL);
      tower.add(doorM);
      tower.add(vox(MARS.matBasic(null, { color: 0x6cff9e }), 0.38, 1.0, 0.74, 0.1, 0.1, 0.05, { castShadow: false }));
      tower.add(vox(MARS.matLambert(T.hazard), 0, 1.78, 0.68, 1.2, 0.16, 0.05, { castShadow: false }));
      var vent = cyl(mMetal, 0.55, 1.9, -0.3, 0.16, 0.16, 0.55, 10);
      tower.add(vent);
      var capV = cyl(mMetalDark, 0.55, 2.42, -0.3, 0.26, 0.26, 0.1, 10);
      tower.add(capV);
      fac._shelterBeaconMat = new THREE.MeshBasicMaterial({ color: 0xff5545 });
      var bc = new THREE.Mesh(MARS.sharedBox(), fac._shelterBeaconMat);
      bc.scale.set(0.14, 0.14, 0.14);
      bc.position.set(-0.55, 2.05, -0.3);
      bc.raycast = function () { };
      tower.add(bc);
      // 应急物资箱(塔旁,橙色)+ 辐射监测杆
      var crate = vox(new THREE.MeshStandardMaterial({ color: 0xd8734a, roughness: 0.6 }), 1.7, 0, 3.1, 0.9, 0.6, 0.7);
      tag(crate, 'shelter', LBL);
      g.add(crate);
      var pole = vox(mMetalDark, -2.6, 0, 2.2, 0.07, 1.6, 0.07, { castShadow: false });
      g.add(pole);
      var det = vox(mHull, -2.6, 1.45, 2.2, 0.3, 0.22, 0.18, { castShadow: false });
      tag(det, 'shelter', LBL);
      g.add(det);
      // 通往枢纽方向的踏石(室外备用避难路线:自塔旁向北,沿餐厅西侧指枢纽;主通道是短颈走廊)
      for (var si = 0; si < 4; si++) {
        var sx = X + 1.1 - si * 0.1, sz = Z + 4.6 + si * 2.2;
        var st = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.1, 7), mPlate);
        st.position.set(sx, MARS.terrainHeight(sx, sz) + 0.05, sz);
        st.receiveShadow = true;
        st.raycast = function () { };
        group.add(st);
      }
    })();

    /* ============ 3. 宇航服维护间 (-5.6,19.8):气密连廊直连主气闸栈桥 ============ */
    (function buildSuitRoom() {
      var X = -5.6, Z = 19.8;
      var g = new THREE.Group();
      g.position.set(X, MARS.terrainHeight(X, Z), Z);
      g.rotation.y = Math.PI / 2 + 0.35;   // 门面朝主气闸出口方向
      group.add(g);
      var LBL = '🧑‍🚀 宇航服维护间 · 除尘气闸';
      groundPad(X, Z, 6.4, 5.4);
      // 主体箱房:三壁 + 平顶(正面敞开为除尘间)
      var back = vox(mHull, 0, 0.24, -1.9, 5.6, 2.9, 0.3);
      back.castShadow = true;
      tag(back, 'suitroom', LBL);
      g.add(back);
      [-2.65, 2.65].forEach(function (ox) {
        var side = vox(mHull, ox, 0.24, 0, 0.3, 2.9, 4.1);
        side.castShadow = true;
        tag(side, 'suitroom', LBL);
        g.add(side);
      });
      var roofS = vox(mMetalDark, 0, 3.14, 0, 5.9, 0.18, 4.4);
      tag(roofS, 'suitroom', LBL);
      g.add(roofS);
      g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, 2.98, 2.06, 5.6, 0.09, 0.08, { castShadow: false }));
      // —— 除尘间(正面):气幕门框 + 顶部风幕机 + 地面抽尘格栅
      var frame = new THREE.Group();
      frame.position.set(0, 0.24, 1.95);
      g.add(frame);
      [-1.05, 1.05].forEach(function (ox) {
        frame.add(vox(mMetal, ox, 0, 0, 0.14, 2.5, 0.14));
      });
      var airBar = vox(mMetalDark, 0, 2.5, 0, 2.3, 0.3, 0.2);
      tag(airBar, 'suitroom', LBL);
      frame.add(airBar);
      fac._dustLamps = [];
      [-0.7, 0, 0.7].forEach(function (ox) {
        var lm = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var dot = new THREE.Mesh(MARS.sharedBox(), lm);
        dot.scale.set(0.1, 0.1, 0.06);
        dot.position.set(ox, 2.32, 0.12);
        dot.raycast = function () { };
        frame.add(dot);
        fac._dustLamps.push(lm);
      });
      var grate = vox(mMetalDark, 0, 0.26, 1.95, 2.0, 0.05, 1.1, { castShadow: false });
      g.add(grate);
      // —— 宇航服保养架(内壁):2 套备用服挂架(简化宇航服形)
      [-1.5, 0.2].forEach(function (ox, i) {
        var rack = new THREE.Group();
        rack.position.set(ox, 0.31, -1.45);
        g.add(rack);
        rack.add(vox(mMetal, 0, 0, 0, 0.9, 0.06, 0.3));
        rack.add(vox(mMetal, -0.35, 0, 0, 0.07, 1.95, 0.07));
        rack.add(vox(mMetal, 0.35, 0, 0, 0.07, 1.95, 0.07));
        // 服体:躯干 + 头盔 + 背包 + 四肢(陈列姿态)
        var suit = new THREE.Group();
        suit.position.set(0, 0.15, 0.05);
        rack.add(suit);
        var torso = vox(mHull, 0, 0.85, 0, 0.52, 0.72, 0.34);
        tag(torso, 'suitroom', LBL);
        suit.add(torso);
        var helm = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12),
          new THREE.MeshStandardMaterial({ color: 0xf5c542, roughness: 0.15, metalness: 0.7 }));
        helm.position.set(0, 1.5, 0.02);
        helm.castShadow = true;
        suit.add(helm);
        suit.add(vox(mHull, 0, 0.9, -0.26, 0.46, 0.85, 0.16));   // PLSS 背包
        [-0.34, 0.34].forEach(function (ax) {
          suit.add(vox(mHull, ax, 0.82, 0, 0.15, 0.62, 0.17));
        });
        [-0.14, 0.14].forEach(function (lx2) {
          suit.add(vox(mHull, lx2, 0.06, 0, 0.17, 0.78, 0.19));
        });
        if (i === 1) suit.rotation.y = 0.2;
      });
      // 保养工作台 + 工具/备件
      var bt = vox(mMetalDark, 1.75, 0.31, -1.2, 1.5, 0.8, 0.7);
      tag(bt, 'suitroom', LBL);
      g.add(bt);
      g.add(vox(mHull, 1.5, 1.11, -1.3, 0.5, 0.25, 0.4, { castShadow: false }));
      g.add(vox(new THREE.MeshStandardMaterial({ color: 0xd8734a, roughness: 0.6 }), 2.05, 1.11, -1.1, 0.35, 0.2, 0.3, { castShadow: false }));
      // 高氯酸盐粉尘警示牌(门口)
      var wp = vox(mMetalDark, -2.2, 0.24, 2.6, 0.07, 1.0, 0.07, { castShadow: false });
      g.add(wp);
      var wb = vox(MARS.matLambert(T.hazard), -2.2, 0.68, 2.6, 1.15, 0.5, 0.05, { castShadow: false });
      tag(wb, 'suitroom', LBL);
      g.add(wb);
      /* —— 气密连廊:维护间门口 → 主气闸栈桥西沿(世界坐标,独立于
       * 维护间旋转组)—— 此前维护间与气闸之间隔着约 2m 裸露地面,
       * 看着像孤立小屋、动线也不成立;现在用一条带窗矮连廊把门口
       * (-3.62,19.10)与栈桥西沿 (-1.45,19.62) 焊成一体:出气闸
       * 横穿栈桥即进连廊、推门就是除尘间,回舱反之。连廊不登记
       * 障碍(中线可通行),维护间的通行口径由 dome.js 障碍圈改
       * 为「后部保养区封锁、前部除尘区可达」配合。 */
      (function buildLink() {
        var ax = -3.62, az = 19.10, bx = -1.45, bz = 19.62;
        var dx = bx - ax, dz = bz - az;
        var len = Math.hypot(dx, dz);
        var yaw = Math.atan2(dx, dz);
        var cx = (ax + bx) / 2, cz = (az + bz) / 2;
        var link = new THREE.Group();
        link.position.set(cx, MARS.terrainHeight(cx, cz), cz);
        link.rotation.y = yaw;
        group.add(link);
        var floorL = vox(mPlate, 0, 0.02, 0, 1.9, 0.12, len + 0.7);
        floorL.raycast = function () { };
        link.add(floorL);
        [-0.92, 0.92].forEach(function (ox) {
          var wall = vox(mHull, ox, 0.14, 0, 0.14, 2.0, len + 0.3);
          tag(wall, 'suitroom', LBL);
          link.add(wall);
          link.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), ox, 1.42, 0, 0.16, 0.3, len - 0.5, { castShadow: false }));   // 观察窗带
        });
        var roofL = vox(mMetalDark, 0, 2.14, 0, 2.1, 0.14, len + 0.5);
        tag(roofL, 'suitroom', LBL);
        link.add(roofL);
        link.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, 2.02, 0, 1.4, 0.06, 0.1, { castShadow: false }));   // 廊内灯带
        // 栈桥端门框(与除尘门框呼应的一对立柱 + 状态灯)
        [-0.85, 0.85].forEach(function (ox) {
          link.add(vox(mMetal, ox, 0.14, len / 2 + 0.1, 0.12, 2.0, 0.12));
        });
        var lm2 = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var dot2 = new THREE.Mesh(MARS.sharedBox(), lm2);
        dot2.scale.set(0.1, 0.1, 0.06);
        dot2.position.set(0, 2.3, len / 2 + 0.1);
        dot2.raycast = function () { };
        link.add(dot2);
        fac._dustLamps.push(lm2);
      })();
    })();

    var ft = 0;
    fac.update = function (dt) {
      ft += dt;
      if (fac._printers) {
        fac._printers.forEach(function (p) {
          p.head.position.x = Math.sin(ft * 1.3 + p.ph) * 0.38;
          p.part.scale.y = p.h0 + (Math.sin(ft * 0.22 + p.ph) * 0.5 + 0.5) * 0.35;
        });
      }
      if (fac._shelterBeaconMat) {
        var storm = MARS.dustStorm && MARS.dustStorm.factor > 0.3;
        fac._shelterBeaconMat.color.setHex(storm ? 0xff3524 : (((ft % 1.6) < 0.8) ? 0xff5545 : 0x5e1f18));
      }
      if (fac._dustLamps) {
        // 除尘气幕灯:待机呼吸绿;EVA 真停进维护间除尘区(世界
        // (-4.52,19.41) 1.4m 内,creatures.js 双向路点)时转入工
        // 作态 —— 青白快闪,表示气幕/抽尘正在运行
        var busy = false;
        var evObj = MARS.creatures && MARS.creatures.eva;
        if (evObj) {
          var bdx = evObj.position.x + 4.52, bdz = evObj.position.z - 19.41;
          busy = (bdx * bdx + bdz * bdz) < 1.96;
        }
        if (busy) {
          var fast = (Math.sin(ft * 9) > 0) ? 0xcffaff : 0x37c8dc;
          fac._dustLamps.forEach(function (m) { m.color.setHex(fast); });
        } else {
          var on = (Math.sin(ft * 1.2) > -0.2);
          fac._dustLamps.forEach(function (m) { m.color.setHex(on ? 0x6cff9e : 0x2a5e3a); });
        }
      }
    };
    return fac;
  };
})();
