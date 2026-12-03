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
 *   · 宇航服维护间 (0,13.3) —— 枢纽主区的增压前厅:贴枢纽
 *     南侧正中壳边(原气密门旧址、主入口轴线),后墙直达门经穿壳短颈直接开进枢纽主区;它唯一
 *     的对外出口是自带的气阀(前墙内阀 + 气阀舱 + 外阀)。动线
 *     被强制编排成 —— 出舱:主区 → 直达门 → 维护间(服检/穿服)
 *     → 内阀 → 气阀舱 → 外阀 → 舱外;回舱镜像:外阀 → 气阀舱
 *     → 内阀 → 维护间(气幕除尘 + 负压抽尘、脱服上架)→ 直达门
 *     → 主区。EVA 巡逻路线双向都真走这条线(creatures.js 气阀
 *     互锁路点);宇航服保养架、备用服存放,气阀旁高氯酸盐警示牌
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
    /* 密封圈统一材质:与 dome.js 穿壳法兰垫圈(mSealDark)完全同
     * 材质 —— 全基地门口的密封圈都用它,颜色/条宽一致,不再有的
     * 门口有、有的门口没有 */
    var mGasket = MARS.matLambert(T.metalDark);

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
      // 【碰撞密封 2026-12-03】车间内部登记为加压区域(utils 区域模型):玻璃墙/后墙/卷帘面全部不可穿,只能走东门进出(EVA 驾驶员巡查正是走东门,路线不受影响);与维护间同一套内外分界
      if (MARS.ZONES && MARS.ZONES.regionBoxes) MARS.ZONES.regionBoxes.push({ cx: X, cz: Z, yaw: 0, hw: 6.2, hd: 4.2 });
      groundPad(X, Z, 15, 11);
      // 机库主体:三壁 + 拱顶,东侧大门(连廊口在东墙)
      // 【透明封闭 + 门对位 2026-12-03】①原为开放式三壁敞口:围护(后墙/
      // 两侧墙/东墙段/拱顶)全换透明玻璃板(与穹顶同观感:淡蓝透明、双面),
      // 封闭但从外面能看清内部;南面(+z)补一整面玻璃墙,卷帘门保留在
      // 玻璃外侧作车库门。②门对位:连廊口在东墙局部 z≈0.1,原 x=6.3 内
      // 衬墙是一整面实墙、把门洞完全堵死,且门洞处又压了一块 3.1×3.6
      // 的实心暗板——门和走廊全交叉。现内衬墙在门洞段(z -1.7..1.9)断
      // 开、实心暗板改成门楣梁(门洞净高 2.5),连廊门(dome.js TUBES 的
      // B 端已同步改到局部 z 0.1)正对门洞,进出顺畅。
      var mGlassW = new THREE.MeshStandardMaterial({
        color: 0x9fc8e8, transparent: true, opacity: 0.22, roughness: 0.08,
        metalness: 0.1, side: THREE.DoubleSide, depthWrite: false
      });
      var back = vox(mGlassW, 0, 0.24, -4.2, 13, 3.6, 0.35, { castShadow: false });
      back.renderOrder = 9;
      tag(back, 'workshop', LBL);
      g.add(back);
      var sideW = vox(mGlassW, -6.3, 0.24, 0, 0.35, 3.6, 8.8, { castShadow: false });
      sideW.renderOrder = 9;
      tag(sideW, 'workshop', LBL);
      g.add(sideW);
      [-3.05, 3.15].forEach(function (cz) {   // 东内衬墙:门洞两侧两段(段长 2.7 / 2.5)
        var seg = vox(mGlassW, 6.3, 0.24, cz, 0.35, 3.6, cz < 0 ? 2.7 : 2.5, { castShadow: false });
        seg.renderOrder = 9;
        tag(seg, 'workshop', LBL);
        g.add(seg);
      });
      var roofGeo = new THREE.CylinderGeometry(6.9, 6.9, 9.4, 20, 1, true, Math.PI / 2, Math.PI);
      roofGeo.rotateX(Math.PI / 2);   // 烘焙:轴转 Z 向,弧面落在上半 → 拱顶
      var roof = new THREE.Mesh(roofGeo, mGlassW);
      roof.position.set(0, 3.84, 0);
      roof.scale.set(1, 0.36, 1);     // 压扁成浅拱(升起 ≈2.5m)
      roof.renderOrder = 9;
      tag(roof, 'workshop', LBL);
      g.add(roof);
      // 东墙(连廊侧):玻璃墙段 + 门楣梁(门洞 z -1.7..1.9 敞开,门扇由 dome.js 连廊口生成)
      var east1 = vox(mGlassW, 6.5, 0.24, -3.4, 0.35, 3.6, 3.4, { castShadow: false });
      east1.renderOrder = 9;
      tag(east1, 'workshop', LBL);
      g.add(east1);
      var east2 = vox(mGlassW, 6.5, 0.24, 3.6, 0.35, 3.6, 3.2, { castShadow: false });
      east2.renderOrder = 9;
      tag(east2, 'workshop', LBL);
      g.add(east2);
      g.add(vox(mMetalDark, 6.5, 2.5, 0.1, 0.2, 0.84, 3.6, { castShadow: false }));   // 门楣梁(原实心暗板堵门 → 只留洞口上方一段)
      // 南面玻璃墙(整面封闭,卷帘门在其外侧)
      var frontG = vox(mGlassW, 0, 0.24, 4.36, 13.0, 3.6, 0.08, { castShadow: false });
      frontG.renderOrder = 9;
      tag(frontG, 'workshop', LBL);
      g.add(frontG);
      // 门洞密封圈框(车间内侧面,与全基地统一:垫圈同材质/条宽)
      [-1.62, 1.82].forEach(function (oz) {
        g.add(vox(mGasket, 6.36, 0.26, oz, 0.08, 3.0, 0.1, { castShadow: false }));
      });
      g.add(vox(mGasket, 6.36, 3.28, 0.1, 0.08, 0.1, 3.54, { castShadow: false }));
      g.add(vox(mGasket, 6.36, 0.26, 0.1, 0.08, 0.08, 3.54, { castShadow: false }));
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
      dr.position.set(X + 5.5, dpy + 0.08, Z + 6.5);   // 【落到实处 2026-12-03】原组高 dpy+0.35、机身无起落架,整架悬空 0.27 停在坪面上方;现落在停机坪顶面(+0.08)并补 4 条起落架腿,机身架在腿上
      group.add(dr);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(function (lp) {
        dr.add(vox(mMetalDark, lp[0], 0, lp[1], 0.05, 0.14, 0.05, { castShadow: false }));
      });
      var dbody = vox(mHull, 0, 0.14, 0, 0.5, 0.18, 0.5);
      tag(dbody, 'workshop', '🛸 检修无人机 · 车间停机坪');
      dr.add(dbody);
      [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]].forEach(function (rp) {
        var ring = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 6, 16), mMetalDark);
        ring.geometry.rotateX(Math.PI / 2);
        ring.position.set(rp[0], 0.22, rp[1]);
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
      // 塔门密封圈框(与全基地统一:法兰垫圈同材质/条宽 0.1)
      [-0.56, 0.56].forEach(function (ox) {
        tower.add(vox(mGasket, ox, 0.12, 0.75, 0.1, 1.7, 0.08, { castShadow: false }));
      });
      tower.add(vox(mGasket, 0, 1.82, 0.75, 1.22, 0.1, 0.08, { castShadow: false }));
      tower.add(vox(mGasket, 0, 0.04, 0.75, 1.22, 0.08, 0.08, { castShadow: false }));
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

    /* ============ 3. 宇航服维护间 (0,13.3):直连枢纽主区 + 自带气阀 ============
     * 【迁址 2026-12-03】自枢纽南南西偏位(-6.65,11.52)迁到主区南侧
     * 正中——原气密门所在的正南轴线(x=0),主入口回归正中。
     * 局部系:原点=房间中心,地板面 LF=0.62 与枢纽同高;+z 朝舱外
     * (正南径向出枢纽),-z 朝枢纽。后墙(z=-1.9)正中开直达门,
     * 经穿壳短颈直接进枢纽主区;前墙(z=+2.05)正中是气阀内阀门,
     * 其外接气阀舱(z 2.05..4.45),舱外端是气阀外阀门 —— 对外
     * 出口只有这道气阀。三扇门都登记进 dome 的门注册表
     * (MARS.registerDoor):直达门 kind 'portal' 感应开合,内/外阀
     * kind 'inner'/'outer',由 EVA 的气阀互锁顺序强制驱动。 */
    (function buildSuitRoom() {
      var UX = 0, UZ = 1;                       // 径向外向单位向量(枢纽→维护间):正南
      var X = 13.3 * UX, Z = 13.3 * UZ;         // (0, 13.3) —— 原气密门轴线
      var LF = 0.62;                            // 室内地板面(与枢纽 F 同高)
      var g = new THREE.Group();
      g.position.set(X, 0, Z);
      g.rotation.y = 0;
      group.add(g);
      var LBL = '🧑‍🚀 宇航服维护间 · 直连主区 / 气阀出舱';
      // 地坪(随房间转向的整板,覆盖短颈→气阀舱→门外台阶)
      var pad = vox(mPlate, 0, 0.0, 1.3, 7.0, 0.12, 9.4);
      pad.raycast = function () { };
      g.add(pad);
      // 地基裙 + 室内地板(与枢纽地板同高,直达门无门槛高差)
      g.add(vox(mMetalDark, 0, 0.10, 0, 5.9, 0.52, 4.3));
      var flr = vox(mPlate, 0, LF - 0.12, 0.6, 6.0, 0.12, 7.6, { castShadow: false });
      flr.receiveShadow = true;
      g.add(flr);
      // —— 后墙(枢纽侧):正中直达门洞(宽 2.3),两侧墙段 + 门楣
      [-1.975, 1.975].forEach(function (ox) {
        var bw = vox(mHull, ox, LF, -1.9, 1.65, 2.9, 0.3);
        bw.castShadow = true;
        tag(bw, 'suitroom', LBL);
        g.add(bw);
      });
      var linB = vox(mHull, 0, LF + 2.5, -1.9, 2.3, 0.4, 0.3);
      tag(linB, 'suitroom', LBL);
      g.add(linB);
      // —— 两侧墙
      [-2.65, 2.65].forEach(function (ox) {
        var side = vox(mHull, ox, LF, 0.075, 0.3, 2.9, 4.15);
        side.castShadow = true;
        tag(side, 'suitroom', LBL);
        g.add(side);
      });
      // —— 前墙(舱外侧):正中气阀内阀门洞(宽 2.2),两侧墙段 + 门楣
      [-1.95, 1.95].forEach(function (ox) {
        var fw = vox(mHull, ox, LF, 2.05, 1.7, 2.9, 0.3);
        fw.castShadow = true;
        tag(fw, 'suitroom', LBL);
        g.add(fw);
      });
      var linF = vox(mHull, 0, LF + 2.44, 2.05, 2.2, 0.46, 0.3);
      tag(linF, 'suitroom', LBL);
      g.add(linF);
      // —— 平顶 + 灯带
      var roofS = vox(mMetalDark, 0, LF + 2.9, 0.075, 5.9, 0.18, 4.55);
      tag(roofS, 'suitroom', LBL);
      g.add(roofS);
      g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, LF + 2.72, 0, 5.6, 0.09, 0.08, { castShadow: false }));
      /* —— 穿壳短颈:后墙 → 枢纽穹壳(径向 11.25 → 10.35):两片侧板
       * + 顶板围成方筒,壳面交界处一圈法兰框收口(与拱廊穿壳同
       * 标准);直达门装在短颈内口(见下方 buildDoor 登记) */
      [-1.25, 1.25].forEach(function (ox) {
        g.add(vox(mHull, ox, LF, -2.5, 0.16, 2.5, 0.95));
      });
      g.add(vox(mMetalDark, 0, LF + 2.5, -2.5, 2.66, 0.16, 0.95));
      [-1.36, 1.36].forEach(function (ox) {
        g.add(vox(mMetal, ox, LF, -2.32, 0.18, 2.66, 0.14));
      });
      g.add(vox(mMetal, 0, LF + 2.56, -2.32, 2.9, 0.18, 0.14));
      g.add(vox(mMetal, 0, LF - 0.06, -2.32, 2.9, 0.14, 0.14));
      // 短颈壳口密封圈(与法兰垫圈同材质/条宽,绕颈口一圈)
      [-1.19, 1.19].forEach(function (ox) {
        g.add(vox(mGasket, ox, LF, -2.30, 0.1, 2.56, 0.08, { castShadow: false }));
      });
      g.add(vox(mGasket, 0, LF + 2.58, -2.30, 2.48, 0.1, 0.08, { castShadow: false }));
      g.add(vox(mGasket, 0, LF, -2.30, 2.48, 0.08, 0.08, { castShadow: false }));
      // —— 除尘区(内阀内侧):气幕门框 + 顶部风幕机 + 地面抽尘格栅
      var frame = new THREE.Group();
      frame.position.set(0, LF, 1.15);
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
      var grate = vox(mMetalDark, 0, LF + 0.01, 1.15, 2.0, 0.05, 1.1, { castShadow: false });
      g.add(grate);
      // —— 宇航服保养架(西墙):2 套备用服挂架,服面朝室内(+x)
      [-0.8, 0.55].forEach(function (oz, i) {
        var rack = new THREE.Group();
        rack.position.set(-2.08, LF + 0.07, oz);
        rack.rotation.y = Math.PI / 2;   // 架体局部 +z 转向 +x(朝室内)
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
      // 保养工作台(东墙) + 工具/备件
      var bt = vox(mMetalDark, 2.0, LF + 0.07, -0.7, 0.7, 0.8, 1.5);
      tag(bt, 'suitroom', LBL);
      g.add(bt);
      g.add(vox(mHull, 1.95, LF + 0.87, -0.85, 0.4, 0.25, 0.5, { castShadow: false }));
      g.add(vox(new THREE.MeshStandardMaterial({ color: 0xd8734a, roughness: 0.6 }), 2.05, LF + 0.87, -0.45, 0.3, 0.2, 0.35, { castShadow: false }));
      // 高氯酸盐粉尘警示牌(气阀舱外台阶旁)
      var wp = vox(mMetalDark, 2.35, 0.02, 5.35, 0.07, 1.5, 0.07, { castShadow: false });
      g.add(wp);
      var wb = vox(MARS.matLambert(T.hazard), 2.35, 0.85, 5.35, 1.15, 0.5, 0.05, { castShadow: false });
      tag(wb, 'suitroom', LBL);
      g.add(wb);
      /* —— 气阀舱:前墙外接的双阀气闸(局部 z 2.05..4.45,宽 2.6):
       * 内阀在前墙洞口、外阀在舱外端,舱内站位居中;舱外两级台阶
       * 下到地面。这是维护间唯一的对外出口。 */
      [-1.3, 1.3].forEach(function (ox) {
        var cw = vox(mHull, ox, LF, 3.25, 0.24, 2.6, 2.4);
        cw.castShadow = true;
        tag(cw, 'suitroom', LBL);
        g.add(cw);
      });
      var croof = vox(mMetalDark, 0, LF + 2.6, 3.25, 2.85, 0.16, 2.65);
      tag(croof, 'suitroom', LBL);
      g.add(croof);
      g.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, LF + 2.44, 3.25, 1.5, 0.07, 0.1, { castShadow: false }));   // 舱内灯带
      [-1.16, 1.16].forEach(function (ox) {
        var ew = vox(mHull, ox, LF, 4.45, 0.48, 2.6, 0.24);
        ew.castShadow = true;
        tag(ew, 'suitroom', LBL);
        g.add(ew);
      });
      var linO = vox(mHull, 0, LF + 2.32, 4.45, 1.9, 0.28, 0.24);
      tag(linO, 'suitroom', LBL);
      g.add(linO);
      // 舱外台阶:地板面 0.62 → 地面(两级)
      g.add(vox(mPlate, 0, 0.30, 4.95, 2.6, 0.14, 0.95, { castShadow: false }));
      g.add(vox(mPlate, 0, 0.08, 5.55, 2.9, 0.14, 0.95, { castShadow: false }));

      /* —— 三扇门(世界系门组,登记进 dome 门注册表统一驱动)——
       * 门组局部 +x = 切向(门板滑动方向),与 dome.update 的驱动
       * 方式一致(panel.position.x = baseLX ∓ travel·e)。每扇门
       * 两面都带与穿壳法兰同款的密封圈框(mGasket,条宽 0.1)——
       * 与全基地其他门口统一。 */
      function gasketFrameF(w, h) {
        var grp = new THREE.Group();
        [-1, 1].forEach(function (s) {
          var v = vox(mGasket, s * (w / 2 + 0.02), 0, 0, 0.1, h, 0.08, { castShadow: false });
          grp.add(v);
        });
        grp.add(vox(mGasket, 0, h + 0.02, 0, w + 0.14, 0.1, 0.08, { castShadow: false }));
        grp.add(vox(mGasket, 0, 0, 0, w + 0.14, 0.08, 0.08, { castShadow: false }));
        return grp;
      }
      function makePanel(w, h, hazard) {
        var p = new THREE.Group();
        p.add(vox(mPlate, 0, 0, 0, w, h, 0.14));
        p.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, h * 0.68, 0, w * 0.82, 0.2, 0.16, { castShadow: false }));
        if (hazard) p.add(vox(MARS.matLambert(T.hazard), 0, 0.02, 0, w, 0.16, 0.16, { castShadow: false }));
        return p;
      }
      function buildDoor(dRadial, kind, key, openW, panelW, panelH, hazard, pocketDrop) {
        var dg = new THREE.Group();
        dg.position.set(dRadial * UX, LF, dRadial * UZ);
        dg.rotation.y = 0;
        group.add(dg);
        var postX = openW / 2 + 0.21;
        [-postX, postX].forEach(function (ox) {
          var col = vox(mMetal, ox, 0, 0, 0.42, panelH + 0.56, 0.45);
          col.castShadow = true;
          tag(col, 'suitroom', LBL);
          dg.add(col);
          var pkX = ox > 0 ? postX + 0.72 : -(postX + 0.72);
          dg.add(vox(mMetalDark, pkX, -pocketDrop, 0, 1.3, panelH + 0.18 + pocketDrop, 0.52));
        });
        var lin = vox(mMetal, 0, panelH + 0.31, 0, openW + 0.85, 0.5, 0.45);
        tag(lin, 'suitroom', LBL);
        dg.add(lin);
        dg.add(vox(MARS.matBasic(null, { color: 0x9fe0ff }), 0, panelH + 0.6, 0, openW + 0.4, 0.09, 0.45, { castShadow: false }));
        [-0.26, 0.26].forEach(function (zo) {
          var gf = gasketFrameF(openW, panelH + 0.06);
          gf.position.set(0, 0.02, zo);
          dg.add(gf);
        });
        var panelL = makePanel(panelW, panelH, hazard);
        panelL.position.set(-panelW / 2, 0.02, 0);
        dg.add(panelL);
        var panelR = makePanel(panelW, panelH, hazard);
        panelR.position.set(panelW / 2, 0.02, 0);
        dg.add(panelR);
        var lampMat = new THREE.MeshBasicMaterial({ color: 0xff5545 });
        var lamp = new THREE.Mesh(MARS.sharedBox(), lampMat);
        lamp.scale.set(0.34, 0.1, 0.1);
        lamp.position.set(0, panelH + 0.66, 0.3);
        lamp.raycast = function () { };
        dg.add(lamp);
        if (MARS.registerDoor) {
          MARS.registerDoor({
            x: dRadial * UX, z: dRadial * UZ, kind: kind, key: key,
            open: 0, ctl: null, target: 0,
            panelL: panelL, panelR: panelR,
            baseLX: -panelW / 2, baseRX: panelW / 2, travel: panelW + 0.05,
            lampMat: lampMat
          });
        }
        return dg;
      }
      buildDoor(11.35, 'portal', null, 2.3, 1.19, 2.44, false, 0);      // 直达门:维护间 ↔ 枢纽主区
      buildDoor(15.35, 'inner', 'suitIn', 2.2, 1.14, 2.44, true, 0);    // 气阀内阀:维护间 ↔ 气阀舱
      buildDoor(17.75, 'outer', 'suitOut', 2.0, 1.04, 2.44, true, LF);  // 气阀外阀:气阀舱 ↔ 舱外(门仓落到地面)
      /* 可行走区登记:枢纽内 → 直达门 → 维护间 → 气阀舱的中央通道
       * (insideBase / FPV 地面判定共用 ZONES.corridors) */
      if (MARS.ZONES && MARS.ZONES.corridors) {
        MARS.ZONES.corridors.push({ ax: 5 * UX, az: 5 * UZ, bx: 17.75 * UX, bz: 17.75 * UZ, hw: 1.15 });
      }
      /* 增压区边界登记(utils.js regionInside):维护间盒体 + 通道
       * 条带(止于外阀门面)—— 维护间四壁与气阀舱壁从此进碰撞
       * 注册表,内外只能经三扇门进出 */
      if (MARS.ZONES) {
        if (MARS.ZONES.regionStrips) {
          MARS.ZONES.regionStrips.push({ ax: 5 * UX, az: 5 * UZ, bx: 17.75 * UX, bz: 17.75 * UZ, hw: 1.4 });
        }
        if (MARS.ZONES.regionBoxes) {
          MARS.ZONES.regionBoxes.push({
            cx: X, cz: Z, cos: 1, sin: 0,
            hw: 2.85, hd: 3.0
          });
        }
      }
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
        // (0,14.45) 1.4m 内,creatures.js 双向路点)时转入工
        // 作态 —— 青白快闪,表示气幕/抽尘正在运行
        var busy = false;
        var evObj = MARS.creatures && MARS.creatures.eva;
        if (evObj) {
          var bdx = evObj.position.x - 0, bdz = evObj.position.z - 14.45;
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
