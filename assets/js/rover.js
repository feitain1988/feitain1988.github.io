/* ============================================================
 * 火星基地 · rover.js
 * 火星车 —— Cybertruck 电动载货皮卡(站长的地表货运主力):
 *   棱角分明的全不锈钢车身 + 一体贯穿式灯带 + Vault 货斗
 *   (敞盖装补给箱/氧气瓶/备件)+ 可开合驾驶门 + 完整座舱
 *   (双座椅/后排长椅/线控轭式方向盘/中控大屏)。
 *   座舱段是真空心的(地板+门槛+隔板拼装,不是实心挤出),
 *   驾驶员宇航员开着它跑巡查环线:主着陆场 → ISRU → 备用
 *   着陆场 → 通信站 → 制氧站 → 水回收厂 → 能源区 → 维修
 *   车间 → 回停车位;每站停车下车步行巡查一圈再上车赶往
 *   下一站(旧版只在原地反复上下车做预检,已改)。驾驶员可
 *   附身(站名 rover):他在车上时 WASD/鼠标直接开车,他在
 *   车下时 WASD 驾驶他本人步行。点击车身/驾驶员 → 专属卡片;
 *   点驾驶员还会触发随机台词(见 config.js DIALOGUES.rover)。
 * 局部坐标:+X 车头 / ±Z 两侧 / Y 上;整车停在 (-24,25) 车头朝北,
 * 驾驶侧(+Z 局部)朝东向基地,方便驾驶员从基地一侧上车。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildRover = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    scene.add(group);
    var rover = { group: group };
    MARS.roverState = { door: 0, driver: 'idle' };

    var mSteel = new THREE.MeshStandardMaterial({
      map: T.steel, color: 0xffffff, metalness: 0.85, roughness: 0.38, envMapIntensity: 0.9
    });
    var mSteelDark = new THREE.MeshStandardMaterial({ color: 0x646a72, metalness: 0.8, roughness: 0.45 });
    var mGlass = new THREE.MeshStandardMaterial({ color: 0x10161c, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.3 });
    var mInner = MARS.matStd(null, { color: 0x1d2026, roughness: 0.92 });
    var mSeatM = MARS.matStd(T.fabric || null, { color: 0x39424f, roughness: 0.95 });
    var mTire = MARS.matLambert(T.wheel);
    var mHead = MARS.matBasic(null, { color: 0xdfe9f2 });
    var mTail = MARS.matBasic(null, { color: 0xff3a2a });

    function tag(obj, label) {
      obj.userData.station = 'rover';
      obj.userData.label = label || '🚙 Cybertruck · 电动载货皮卡';
      return obj;
    }
    function box(mat, x, y, z, w, h, d, opts) {
      var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = !(opts && opts.noShadow);
      m.receiveShadow = true;
      group.add(m);
      return m;
    }
    /* 沿侧面轮廓两点拉一块斜板(风挡/车顶/后窗共用) */
    function panel(x1, y1, x2, y2, w, th, mat, z) {
      var len = Math.hypot(x2 - x1, y2 - y1);
      var m = new THREE.Mesh(new THREE.BoxGeometry(len, th, w), mat);
      m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z || 0);
      m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      return m;
    }
    function extrude(profilePts, depth) {
      var sh = new THREE.Shape();
      sh.moveTo(profilePts[0][0], profilePts[0][1]);
      for (var i = 1; i < profilePts.length; i++) sh.lineTo(profilePts[i][0], profilePts[i][1]);
      var geo = new THREE.ExtrudeGeometry(sh, { depth: depth, bevelEnabled: false });
      geo.translate(0, 0, -depth / 2);
      var m = new THREE.Mesh(geo, mSteel);
      m.castShadow = true; m.receiveShadow = true;
      group.add(m);
      return m;
    }

    /* ================= 车体:前段(机舱)+ 后段(货斗)挤出,座舱段空心 ================= */
    tag(extrude([[2.55, 0.30], [2.48, 0.58], [2.02, 0.94], [1.45, 0.94], [1.45, 0.30]], 2.02));
    tag(extrude([[-0.80, 0.30], [-0.80, 0.94], [-2.28, 0.94], [-2.55, 0.52], [-2.40, 0.30]], 2.02));
    /* 座舱段:地板盘 + 内饰地板 + 门槛梁 + 前后隔板 + 底盘 */
    box(mSteelDark, 0.325, 0.35, 0, 2.25, 0.10, 1.95);
    box(mInner, 0.325, 0.42, 0, 2.25, 0.04, 1.86, { noShadow: true });
    [-0.945, 0.945].forEach(function (z) { box(mSteel, 0.325, 0.62, z, 2.25, 0.64, 0.14); });
    box(mInner, 1.415, 0.62, 0, 0.07, 0.64, 1.78, { noShadow: true });
    box(mInner, -0.765, 0.62, 0, 0.07, 0.64, 1.78, { noShadow: true });
    box(mSteelDark, 0.325, 0.15, 0, 2.25, 0.26, 1.66);

    /* 座舱玻璃穹:风挡 / 车顶 / 后窗 + A/B/C 柱(峰线 1.74,近真实 Cybertruck 比例) */
    panel(2.02, 0.94, 1.02, 1.66, 1.86, 0.03, mGlass);
    panel(1.02, 1.66, 0.30, 1.74, 1.80, 0.045, mSteel);
    panel(0.30, 1.74, -0.72, 1.40, 1.80, 0.03, mGlass);
    [-0.94, 0.94].forEach(function (z) {
      var ap = panel(2.02, 0.94, 1.02, 1.66, 0.09, 0.05, mSteelDark); ap.position.z = z;
      var cp = panel(0.30, 1.74, -0.72, 1.40, 0.09, 0.05, mSteelDark); cp.position.z = z;
      box(mSteelDark, 0.30, 1.36, z * 1.02, 0.08, 0.68, 0.06);
    });
    /* 侧窗(后排,固定)+ 车门分缝线 */
    [-1.03, 1.03].forEach(function (z) {
      var rw = box(mGlass, -0.22, 1.44, z, 0.62, 0.34, 0.03, { noShadow: true });
      rw.rotation.z = -0.30;
      box(mInner, 0.03, 0.63, z * 1.005, 0.022, 0.62, 0.012, { noShadow: true });
      box(mInner, -0.79, 0.63, z * 1.005, 0.022, 0.62, 0.012, { noShadow: true });
    });

    /* ================= 车门(前门×2,铰链在前缘) ================= */
    function buildDoor(side) {   // side: +1 = +Z 侧(驾驶侧,朝基地)
      var hinge = new THREE.Group();
      hinge.position.set(0.98, 0, side * 1.03);
      group.add(hinge);
      var lower = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.62, 0.05), mSteel);
      lower.position.set(-0.47, 0.62, 0);
      lower.castShadow = true; lower.receiveShadow = true;
      hinge.add(tag(lower));
      var win = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.035), mGlass);
      win.position.set(-0.45, 1.30, 0);
      win.rotation.z = 0.10;
      hinge.add(tag(win));
      var frame = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.06, 0.055), mSteelDark);
      frame.position.set(-0.46, 1.00, 0);
      hinge.add(frame);
      var handle = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.035, 0.02), mInner);
      handle.position.set(-0.80, 0.92, side * 0.035);
      hinge.add(handle);
      var inner = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.55, 0.02), mInner);
      inner.position.set(-0.47, 0.60, -side * 0.035);
      hinge.add(inner);
      return hinge;
    }
    var doorDriver = buildDoor(1);
    buildDoor(-1);   // 副驾门(常关)
    /* 后门板(固定,带把手) */
    [-1.03, 1.03].forEach(function (z) {
      tag(box(mSteel, -0.39, 0.62, z, 0.76, 0.62, 0.045));
      box(mInner, -0.66, 0.92, z * 1.03, 0.18, 0.03, 0.015, { noShadow: true });
    });
    /* 后视镜 */
    [-1, 1].forEach(function (s) {
      box(mSteelDark, 1.00, 1.38, s * 1.10, 0.05, 0.04, 0.16, { noShadow: true });
      box(mGlass, 1.00, 1.36, s * 1.19, 0.04, 0.17, 0.10, { noShadow: true });
    });

    /* ================= 座舱内饰 ================= */
    box(mInner, 1.70, 1.00, 0, 0.36, 0.30, 1.88);                                    // 仪表台
    box(mInner, 0.62, 0.60, 0, 0.50, 0.14, 0.30, { noShadow: true });                // 中央扶手
    /* 中控大屏(自绘 UI:导航路线/电量/目的地) */
    var scrCanvas = document.createElement('canvas');
    scrCanvas.width = 768; scrCanvas.height = 504;   // 【分辨率修复 2026-12-03】256×168 → ×3(中控屏贴脸看,原 474px/m 但字小;×3 后细节锐利)
    (function drawScreen() {
      var x = scrCanvas.getContext('2d');
      x.setTransform(3, 0, 0, 3, 0, 0);
      x.fillStyle = '#0a141c'; x.fillRect(0, 0, 256, 168);
      x.strokeStyle = '#1e4a5a'; x.lineWidth = 2; x.strokeRect(4, 4, 248, 160);
      x.strokeStyle = '#3f7a8a'; x.lineWidth = 1;
      for (var gx = 36; gx < 150; gx += 28) { x.beginPath(); x.moveTo(gx, 10); x.lineTo(gx, 158); x.stroke(); }
      for (var gy = 32; gy < 160; gy += 28) { x.beginPath(); x.moveTo(10, gy); x.lineTo(146, gy); x.stroke(); }
      x.strokeStyle = '#7fe8ff'; x.lineWidth = 3; x.beginPath();
      x.moveTo(18, 140); x.lineTo(58, 108); x.lineTo(66, 66); x.lineTo(104, 52); x.lineTo(134, 26); x.stroke();
      x.fillStyle = '#ffb36b'; x.beginPath(); x.arc(134, 26, 5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#9fe8ff'; x.beginPath(); x.arc(18, 140, 4, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#e8f6ff'; x.font = 'bold 21px Arial'; x.fillText('86%', 168, 44);
      x.font = '11px Arial'; x.fillStyle = '#7fa8ba';
      x.fillText('电量 BATTERY', 168, 62);
      x.fillText('续航 887 km', 168, 80);
      x.fillStyle = '#6cff9e'; x.font = 'bold 15px Arial'; x.fillText('READY', 168, 108);
      x.fillStyle = '#7fa8ba'; x.font = '11px Arial';
      x.fillText('目的地:餐厅穹顶', 168, 128);
      x.fillText('货斗:补给 ×3', 168, 146);
      x.fillStyle = '#ffd98a'; x.font = 'bold 12px Arial'; x.fillText('MARS NAV · 杰泽罗', 12, 22);
    })();
    var scrTex = new THREE.CanvasTexture(scrCanvas);
    scrTex.anisotropy = 8;
    scrTex.colorSpace = THREE.SRGBColorSpace;
    var scrMat = new THREE.MeshBasicMaterial({ map: scrTex, color: 0x596068 });
    var screen = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.36), scrMat);
    screen.position.set(1.50, 1.10, 0);
    screen.rotation.y = -Math.PI / 2;   // 法线朝 -X(驾驶员)
    group.add(tag(screen));
    box(mInner, 1.53, 1.10, 0, 0.03, 0.42, 0.60, { noShadow: true });
    /* 轭式方向盘(驾驶位 +Z 侧,坐姿手臂可及) */
    var yoke = new THREE.Group();
    yoke.position.set(0.98, 1.02, 0.52);
    group.add(yoke);
    var yokeWheel = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.024, 8, 22, Math.PI * 1.25), mInner);
    yokeWheel.rotation.y = Math.PI / 2;
    yokeWheel.rotation.x = Math.PI * 0.87;
    yoke.add(yokeWheel);
    yoke.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, 0.20), mInner));
    var yokeCol = box(mInner, 1.24, 0.97, 0.52, 0.55, 0.05, 0.05, { noShadow: true });
    yokeCol.rotation.z = 0.18;
    /* 座椅 ×2 + 后排长椅(椅面顶 ~0.73,与驾驶员坐姿髋高对齐) */
    function seat(z) {
      var g = new THREE.Group(); g.position.set(0, 0, z); group.add(g);
      function b(mat, x, y, zz, w, h, d) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, zz); m.castShadow = true; g.add(m); return m;
      }
      b(mInner, 0.36, 0.53, 0, 0.42, 0.16, 0.44);
      b(mSeatM, 0.36, 0.665, 0, 0.56, 0.13, 0.54);
      var back = b(mSeatM, 0.10, 1.00, 0, 0.13, 0.58, 0.54); back.rotation.z = 0.13;
      var head = b(mSeatM, 0.04, 1.38, 0, 0.11, 0.17, 0.26); head.rotation.z = 0.13;
      return g;
    }
    seat(0.52); seat(-0.52);
    tag(box(mSeatM, -0.50, 0.665, 0, 0.52, 0.13, 1.72));
    var benchBack = box(mSeatM, -0.77, 0.98, 0, 0.13, 0.52, 1.72);
    benchBack.rotation.z = 0.13;

    /* ================= Vault 货斗(敞盖 + 货物) ================= */
    box(mInner, -1.61, 0.96, 0, 1.62, 0.05, 1.86, { noShadow: true });
    [-0.95, 0.95].forEach(function (z) { box(mSteel, -1.61, 1.14, z, 1.62, 0.36, 0.05); });
    box(mSteelDark, -2.44, 1.14, 0, 0.05, 0.36, 1.86);
    box(mInner, -2.47, 1.22, 0, 0.02, 0.05, 0.7, { noShadow: true });
    var tonneau = new THREE.Group();
    tonneau.position.set(-0.80, 1.33, 0);
    group.add(tonneau);
    var tPanel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.04, 1.80), mSteel);
    tPanel.position.set(-0.76, 0, 0);
    tPanel.castShadow = true;
    tonneau.add(tag(tPanel));
    tonneau.rotation.z = -0.60;                                                       // 盖板掀开,货物可见
    var crate1 = box(MARS.matLambert(T.crate), -1.22, 1.24, 0.38, 0.80, 0.52, 0.68);
    tag(crate1);
    var crate2 = box(MARS.matLambert(T.crate), -1.98, 1.19, -0.32, 0.68, 0.42, 0.58);
    crate2.rotation.y = 0.18;
    tag(crate2);
    var o2mat = MARS.matStd(null, { color: 0xe8f0ea, roughness: 0.35, metalness: 0.4 });
    var o2 = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.68, 14), o2mat);
    o2.position.set(-1.28, 1.32, -0.58); o2.castShadow = true;
    group.add(tag(o2));
    var o2cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), o2mat);
    o2cap.position.set(-1.28, 1.66, -0.58);
    group.add(o2cap);
    var barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.54, 14), mSteelDark);
    barrel.position.set(-2.02, 1.25, 0.52); barrel.castShadow = true;
    group.add(tag(barrel));
    var coil = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.05, 8, 20), mInner);
    coil.rotation.x = Math.PI / 2;
    coil.position.set(-1.22, 1.53, 0.38);
    group.add(coil);
    [-0.3, 0.3].forEach(function (dz) {
      box(mInner, -1.22, 1.51, 0.38 + dz, 0.84, 0.03, 0.06, { noShadow: true });
    });

    /* ================= 灯带 / 车轮 / 警示灯 ================= */
    var headBar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 1.88), mHead);
    headBar.position.set(2.52, 0.70, 0);
    group.add(tag(headBar));
    var tailBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.10, 1.88), mTail);
    tailBar.position.set(-2.57, 0.82, 0);
    group.add(tailBar);
    var wheelGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.36, 18);
    var coverGeo = new THREE.CylinderGeometry(0.37, 0.37, 0.385, 7);
    rover.wheels = [];
    [[1.72, 1.06], [1.72, -1.06], [-1.72, 1.06], [-1.72, -1.06]].forEach(function (p) {
      var pivot = new THREE.Group();
      pivot.position.set(p[0], 0.55, p[1]);
      var w = new THREE.Mesh(wheelGeo, mTire);
      w.rotation.x = Math.PI / 2;
      w.castShadow = true;
      pivot.add(w);
      var cover = new THREE.Mesh(coverGeo, mSteelDark);
      cover.rotation.x = Math.PI / 2;
      pivot.add(cover);
      group.add(pivot);
      rover.wheels.push(pivot);
      tag(box(mSteelDark, p[0], 1.00, p[1] * 0.97, 1.28, 0.09, 0.42, { noShadow: true }));
    });
    box(mSteelDark, 0.35, 1.78, 0, 0.5, 0.07, 0.28, { noShadow: true });
    var lightR = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.16), MARS.matBasic(null, { color: 0xff3a2a }));
    lightR.position.set(0.25, 1.86, 0); group.add(lightR);
    var lightB = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.16), MARS.matBasic(null, { color: 0x3a6cff }));
    lightB.position.set(0.47, 1.86, 0); group.add(lightB);
    rover.lightR = lightR; rover.lightB = lightB;

    /* ================= 摆放 + 关键点(世界坐标) ================= */
    var PX = -24, PZ = 25;
    var ground = MARS.terrainHeight(PX, PZ);
    group.position.set(PX, ground, PZ);
    group.rotation.y = Math.PI / 2;   // 车头朝北,驾驶侧(+Z 局部)朝东向基地
    group.updateMatrixWorld(true);
    function localPt(x, y, z) { return group.localToWorld(new THREE.Vector3(x, y, z)); }
    /* 关键点按当前车姿实时换算(车会开走,出厂快照作废):
       驾驶侧(+Z 局部)的世界方向 side=(sinθ, cosθ),车头方向
       fwd=(cosθ, −sinθ);老家 θ=π/2 时与原固定值逐项吻合
       (DOOR≈(-21.85,24.3),STAND≈(-21.35,26.6)) */
    function seatPos() { group.updateMatrixWorld(true); return localPt(0.36, 0.09, 0.52); }
    function doorPos() {
      group.updateMatrixWorld(true);
      var p = localPt(0.50, 0, 1.03), th = group.rotation.y;
      p.x += Math.sin(th) * 1.12 + Math.cos(th) * 0.20;
      p.z += Math.cos(th) * 1.12 - Math.sin(th) * 0.20;
      p.y = MARS.terrainHeight(p.x, p.z);
      return p;
    }
    function standPos() {
      var p = doorPos(), th = group.rotation.y;
      p.x += Math.sin(th) * 0.5 - Math.cos(th) * 2.3;
      p.z += Math.cos(th) * 0.5 + Math.sin(th) * 2.3;
      p.y = MARS.terrainHeight(p.x, p.z);
      return p;
    }
    var STAND_POS = standPos();

    /* ================= 驾驶员宇航员(白色 EVA 服,面朝局部 -Z,整体 0.92) ================= */
    var fig = new THREE.Group();
    fig.scale.setScalar(0.92);
    scene.add(fig);
    MARS.roverDriver = fig;
    var drv = {};
    (function buildDriver() {
      var mSuit = MARS.matStd(T.suitQuilt || null, { color: 0xf4f2ec, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.5 });
      var mSuit2 = MARS.matStd(null, { color: 0xd8d5cc, roughness: 0.6, metalness: 0.05 });
      var mVisor = new THREE.MeshStandardMaterial({ color: 0xd88f2a, roughness: 0.12, metalness: 1.0, envMapIntensity: 1.3, emissive: 0x6a3a08, emissiveIntensity: 0.35 });
      var mStripe = MARS.matStd(null, { color: 0xd94b3a, roughness: 0.55 });
      var mPack = MARS.matStd(null, { color: 0xe8e6e0, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.7 });
      var mTank = MARS.matStd(null, { color: 0xb9c2cc, roughness: 0.28, metalness: 0.85, envMapIntensity: 0.9 });
      var mBoot = MARS.matStd(null, { color: 0x8a8578, roughness: 0.8 });
      function sph(mat, r, x, y, z) {
        var m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
        m.position.set(x, y, z); m.castShadow = true; return m;
      }
      function cap(mat, r, len, x, y, z) {
        var m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 12), mat);
        m.position.set(x, y, z); m.castShadow = true; return m;
      }
      function bx(mat, x, y, z, w, h, d) {
        var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z); m.castShadow = true; return m;
      }
      var chest = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.58, 20), mSuit);
      chest.position.y = 1.06; chest.castShadow = true; fig.add(chest);
      var shDome = sph(mSuit, 0.225, 0, 1.345, 0); shDome.scale.set(1, 0.72, 0.9); fig.add(shDome);
      var pelv = sph(mSuit2, 0.195, 0, 0.72, 0); pelv.scale.set(0.92, 0.55, 0.72); fig.add(pelv);
      var helm = new THREE.Group(); helm.position.set(0, 1.51, 0); fig.add(helm);
      helm.add(sph(mSuit, 0.155, 0, 0, 0));
      var visor = new THREE.Mesh(new THREE.SphereGeometry(0.14, 22, 15, -Math.PI / 3.2, Math.PI / 1.6, Math.PI / 3.4, Math.PI / 2.6), mVisor);
      visor.position.set(0, 0.005, -0.024); visor.castShadow = true;
      helm.add(visor);
      var hLamp = sph(MARS.matBasic(null, { color: 0xcfe8ff }), 0.024, 0.12, 0.12, -0.09);
      hLamp.castShadow = false; helm.add(hLamp);
      var pack = new THREE.Group(); pack.position.set(0, 1.12, 0.29); fig.add(pack);
      pack.add(bx(mPack, 0, 0, 0, 0.42, 0.74, 0.22));
      pack.add(cap(mTank, 0.078, 0.13, -0.105, 0.28, 0.02));
      pack.add(cap(mTank, 0.078, 0.13, 0.105, 0.28, 0.02));
      drv.packLight = bx(MARS.matBasic(null, { color: 0x6cff9e }), 0.10, 0.24, 0.115, 0.05, 0.05, 0.02);
      pack.add(drv.packLight);
      var dcm = new THREE.Group(); dcm.position.set(0, 1.12, -0.235); dcm.rotation.x = 0.25; fig.add(dcm);
      dcm.add(bx(mSuit2, 0, 0, 0, 0.23, 0.16, 0.06));
      dcm.add(bx(MARS.matBasic(null, { color: 0x9fe8ff }), -0.055, 0.01, -0.036, 0.075, 0.045, 0.012));
      dcm.add(bx(MARS.matBasic(null, { color: 0xff5545 }), 0.055, 0.01, -0.036, 0.032, 0.032, 0.012));
      drv.arms = {};
      [-1, 1].forEach(function (s) {
        var sh = new THREE.Group(); sh.position.set(s * 0.285, 1.31, 0); fig.add(sh);
        sh.add(sph(mSuit, 0.094, 0, 0, 0));
        sh.add(cap(mSuit, 0.074, 0.16, 0, -0.17, 0));
        var el = new THREE.Group(); el.position.set(0, -0.33, 0); sh.add(el);
        el.add(cap(mSuit, 0.064, 0.15, 0, -0.15, 0));
        el.add(sph(mSuit2, 0.070, 0, -0.33, 0));
        sh.rotation.x = 0.10; el.rotation.x = 0.15;
        drv.arms[s < 0 ? 'L' : 'R'] = { sh: sh, el: el };
      });
      drv.legs = [];
      [-0.115, 0.115].forEach(function (ox) {
        var hip = new THREE.Group(); hip.position.set(ox, 0.74, 0); fig.add(hip);
        hip.add(cap(mSuit, 0.094, 0.18, 0, -0.17, 0));
        var knee = new THREE.Group(); knee.position.set(0, -0.37, 0); hip.add(knee);
        knee.add(cap(mSuit, 0.079, 0.16, 0, -0.16, 0));
        knee.add(bx(mBoot, 0, -0.36, -0.045, 0.105, 0.09, 0.27));
        if (ox < 0) hip.add(bx(mStripe, -0.088, -0.14, 0, 0.02, 0.16, 0.15));
        drv.legs.push({ hip: hip, knee: knee });
      });
      drv.head = helm;
      fig.traverse(function (o) {
        if (o.isMesh) { o.userData.station = 'rover'; o.userData.label = '🧑‍🚀 宇航员 · Cybertruck 驾驶员'; }
      });
      fig.position.copy(STAND_POS);
      fig.rotation.y = 1.03;
    })();
    /* 附身注册:驾驶员登记进 creatures 表(main.js ENT_DEF.rover
       以 obj='driver' 找到他),头部锚点供第一视角相机贴合 */
    fig.userData.head = drv.head;
    if (MARS.creatures) MARS.creatures.driver = fig;
    /* 实体碰撞登记:其他移动实体(EVA 巡逻终点就在车旁)不穿他身 */
    if (MARS.entityBodies) MARS.entityBodies.push({ p: fig.position, r: 0.30 });

    /* ================= 巡查环线 =================
     * 每站:停车点(x,z)+ 停车朝向 head(表达式按「车头指向目标」
     * 现算,θ 满足 fwd=(cosθ,−sinθ))+ 途中经点 via + 下车巡查
     * 点列 inspect[x,z,注视x,注视z,停留秒]。路线逐段用真实
     * 设施/穹顶坐标验算过净空(穹顶 R8.5+车宽余量 ≥10.6m),
     * 另有 collideTruck 兜底推离,不会穿穹顶/设施 */
    var STOPS = [
      { x: -42, z: 44, head: Math.atan2(-6, -10), via: [[-34, 38]], inspect: [[-46, 47, -52, 50, 3], [-40, 49, -52, 50, 2.5]] },          // 主着陆场瞭望点
      { x: -33, z: 51, head: Math.atan2(-5, -5), via: [[-38, 50]], inspect: [[-36, 54, -38, 56, 3], [-30, 55, -38, 56, 2.5]] },           // ISRU 燃料工厂
      { x: 36, z: 58, head: Math.atan2(-9, -5), via: [[-6, 58], [24, 60]], inspect: [[33, 62, 31, 67, 3], [40, 63, 31, 67, 2.5]] },      // 备用着陆场
      { x: 33, z: 24, head: Math.atan2(7, 1), via: [[38, 40]], inspect: [[31, 20, 34, 17, 3], [36, 21, 34, 17, 2.5]] },                   // 深空通信站
      { x: 30, z: -34, head: Math.atan2(5.5, -8), via: [[40, -4], [39, -22]], inspect: [[26, -37, 22, -39.5, 3], [32, -38, 22, -39.5, 2.5]] }, // 制氧站(东绕实验室/温室,逐段验算净空 ≥10.6)
      { x: 34, z: -46, head: Math.atan2(6, -8), via: [[36, -40]], inspect: [[30, -49, 26, -52, 3], [35, -51, 26, -52, 2.5]] },           // 水回收厂
      { x: -20, z: -45, head: Math.atan2(6, -10), via: [[16, -48], [-2, -47.5], [-14, -46]], inspect: [[-25, -48, -30, -51, 3], [-18, -49, -30, -51, 2.5]] }, // 能源区·太阳能阵列(南绕影院,避储能阵列)
      { x: -41, z: -5, head: Math.atan2(-3, -5), via: [[-38, -30], [-46, -14]], inspect: [[-44, -4, -46, -2, 3], [-38, -2, -46, -2, 2.5]] }, // 维修车间(西绕运动馆)
      { x: -24, z: 25, head: Math.PI / 2, via: [[-38, 10], [-32, 20]], inspect: [] }                                                        // 回家·停车位
    ];

    /* ================= 上车/下车/巡游状态机 ================= */
    var S = {
      state: 'idle', t: 0, dur: 0, next: 'idle',
      door: 0, doorTgt: 0, seatedK: 0,
      phase: 0, yaw: 1.03, moving: false,
      from: new THREE.Vector3(), to: new THREE.Vector3(), yFrom: 0, yTo: 0,
      head: Math.PI / 2, speed: 0, spin: 0, steerVis: 0,
      inCar: false, stopIdx: STOPS.length - 1, route: [], ri: 0,
      plan: 'rest', inspIdx: 0, inspDur: 0, faceX: 0, faceZ: 0, wasPoss: false
    };
    var POSE = {
      stand: { thigh: 0, knee: 0, shL: 0.10, elL: 0.15, shR: 0.10, elR: 0.15 },
      reach: { thigh: 0, knee: 0, shL: 0.10, elL: 0.15, shR: 0.98, elR: 0.30 },
      sit:   { thigh: 1.25, knee: -0.55, shL: 0.50, elL: 0.30, shR: 0.50, elR: 0.30 },
      drive: { thigh: 1.25, knee: -0.55, shL: 0.95, elL: 0.25, shR: 0.95, elR: 0.25 }
    };
    var cur = { thigh: 0, knee: 0, shL: 0.10, elL: 0.15, shR: 0.10, elR: 0.15 };
    var poseTgt = POSE.stand;
    function setState(name, dur) { S.state = name; S.t = 0; S.dur = dur || 0; }
    function startMove(to, dur, next) {
      S.from.copy(fig.position); S.to.copy(to);
      S.yFrom = fig.position.y; S.yTo = to.y;
      S.next = next;
      setState('move', dur);
    }
    function faceYaw(target, dt, rate) {
      var d = Math.atan2(Math.sin(target - S.yaw), Math.cos(target - S.yaw));
      S.yaw += d * Math.min(1, dt * (rate || 4));
      fig.rotation.y = S.yaw;
    }
    /* 驾驶员朝向随车姿走:门边面向车身 = 车体 θ;坐姿面向车头 = θ−π/2
       (老家 θ=π/2 时分别回到旧值 π/2 与 0) */
    function doorYaw() { return group.rotation.y; }
    function seatYaw() { return group.rotation.y - Math.PI / 2; }
    var YAW_STAND = 1.03;

    /* 车体碰撞兜底:穹顶圆(半径+3.0)+ 高障碍(半径+1.6)推离,
       路线本身已验净空,这里只防万一,不让车穿穹顶/设施 */
    function collideTruck(px, pz) {
      var Z = MARS.ZONES, i, dx, dz, d, min, c, o;
      if (Z) {
        for (i = 0; i < Z.circles.length; i++) {
          c = Z.circles[i]; min = c.r + 3.0;
          dx = px - c.x; dz = pz - c.z; d = Math.hypot(dx, dz);
          if (d < min && d > 0.001) { px = c.x + dx / d * min; pz = c.z + dz / d * min; }
        }
        for (i = 0; i < Z.obstacles.length; i++) {
          o = Z.obstacles[i]; if (o.h < 0.8) continue;
          min = o.r + 1.6;
          dx = px - o.x; dz = pz - o.z; d = Math.hypot(dx, dz);
          if (d < min && d > 0.001) { px = o.x + dx / d * min; pz = o.z + dz / d * min; }
        }
      }
      return [px, pz];
    }
    /* 驾驶员与座位刚性贴合(行车/对正/附身开车共用) */
    function glueDriver() {
      fig.position.copy(seatPos());
      S.yaw = S.head - Math.PI / 2;
      fig.rotation.y = S.yaw;
    }
    /* 行车一帧:向 desHead 转向、以 tgtSpeed 行驶;贴地随坡俯仰
       侧倾、轮滚动(前进 rotation.z 递减,推导同轮式机器人一节:
       车头 +X、轮轴 Z,前进时轮顶须向 +X 滚)、前轮转向可视 */
    function truckStep(dt, tgtSpeed, desHead) {
      var dA = Math.atan2(Math.sin(desHead - S.head), Math.cos(desHead - S.head));
      var turnCap = 0.30 + S.speed * 0.16;
      S.head += MARS.clamp(dA, -turnCap * dt, turnCap * dt);
      S.speed += MARS.clamp(tgtSpeed - S.speed, -3.2 * dt, 1.3 * dt);
      if (tgtSpeed === 0 && S.speed < 0.005) S.speed = 0;
      group.rotation.y = S.head;
      var nx = group.position.x + Math.cos(S.head) * S.speed * dt;
      var nz = group.position.z - Math.sin(S.head) * S.speed * dt;
      var cp = collideTruck(nx, nz);
      var moved = Math.hypot(cp[0] - group.position.x, cp[1] - group.position.z);
      group.position.x = cp[0]; group.position.z = cp[1];
      var fx = Math.cos(S.head), fz = -Math.sin(S.head);
      var sx = Math.sin(S.head), sz = Math.cos(S.head);
      var hC = MARS.terrainHeight(cp[0], cp[1]);
      var hF = MARS.terrainHeight(cp[0] + fx * 1.7, cp[1] + fz * 1.7);
      var hB = MARS.terrainHeight(cp[0] - fx * 1.7, cp[1] - fz * 1.7);
      var hS1 = MARS.terrainHeight(cp[0] + sx * 1.06, cp[1] + sz * 1.06);
      var hS2 = MARS.terrainHeight(cp[0] - sx * 1.06, cp[1] - sz * 1.06);
      group.position.y += (hC - group.position.y) * Math.min(1, dt * 7);
      group.rotation.z = MARS.clamp(Math.atan2(hF - hB, 3.4), -0.13, 0.13);
      group.rotation.x = MARS.clamp(-Math.atan2(hS1 - hS2, 2.12), -0.11, 0.11);
      S.spin -= moved / 0.55;
      S.steerVis += (MARS.clamp(dA, -0.42, 0.42) - S.steerVis) * Math.min(1, dt * 5);
      for (var wi = 0; wi < rover.wheels.length; wi++) {
        rover.wheels[wi].rotation.z = S.spin;
        if (wi < 2) rover.wheels[wi].rotation.y = S.steerVis;
      }
      glueDriver();
      S.moving = S.speed > 0.15;
    }
    function startDriveLeg() {
      S.stopIdx = (S.stopIdx + 1) % STOPS.length;
      var stop = STOPS[S.stopIdx];
      S.route = [];
      for (var i = 0; i < stop.via.length; i++) S.route.push(stop.via[i]);
      S.route.push([stop.x, stop.z]);
      S.ri = 0;
      setState('drive', 0);
    }
    function walkDur(to) {
      var d = Math.hypot(to.x - fig.position.x, to.z - fig.position.z);
      return MARS.clamp(d / 1.15, 0.9, 30);
    }
    function beginInspect() {
      var stop = STOPS[S.stopIdx];
      if (S.inspIdx >= stop.inspect.length) {
        var dp = doorPos();
        startMove(dp, walkDur(dp), 'reach');
        return;
      }
      var pt = stop.inspect[S.inspIdx];
      S.faceX = pt[2]; S.faceZ = pt[3]; S.inspDur = pt[4];
      var tp = new THREE.Vector3(pt[0], MARS.terrainHeight(pt[0], pt[1]), pt[1]);
      startMove(tp, walkDur(tp), 'inspPause');
    }

    rover.update = function (dt, t) {
      /* 视锥活动门:视野外 / 80 m 外整车冻结(车灯/车身/行进/载人
       * 流程全停),回到视野内从冻结处续行;被附身时豁免(操控者
       * 的相机就贴在他头上,不能冻住) */
      var POSD = MARS.possessKey === 'driver';
      if (!POSD && MARS.actorGate && !MARS.actorGate('rover', group.position, 2.5, 80)) return;
      var s = Math.sin(t * 4);
      lightR.material.color.setRGB(1, 0.22 + 0.1 * s, 0.16);
      lightB.material.color.setRGB(0.22 + 0.1 * -s, 0.42, 1);
      group.position.y = MARS.terrainHeight(group.position.x, group.position.z) + Math.max(0, Math.sin((t * 2.2) % (Math.PI * 2))) * 0.006 +
        Math.sin(t * 18) * 0.003 - S.seatedK * 0.015;   // 怠速微颤 + 坐人后车身微沉

      S.t += dt;
      S.moving = false;
      if (POSD) {
        /* ---- 附身接管:自主巡游冻结。在车上 → WASD/鼠标方向
           直接开车(朝操控者给的方向转向行驶,松键刹停);在车
           下 → WASD 驾驶他本人步行(共用碰撞)。退出附身后的
           交还见下方 wasPoss 边沿 ---- */
        S.wasPoss = true;
        var PD = MARS.possessDrive || { x: 0, z: 0 };
        var pdMag = Math.hypot(PD.x || 0, PD.z || 0);
        if (S.inCar) {
          poseTgt = POSE.drive; S.doorTgt = 0;
          if (pdMag > 0.08) truckStep(dt, 4.2 * Math.min(1, pdMag), Math.atan2(-PD.z, PD.x));
          else truckStep(dt, 0, S.head);
        } else {
          poseTgt = POSE.stand;
          if (pdMag > 0.08) {
            var opx = fig.position.x, opz = fig.position.z;
            MARS.moveActor(fig.position, PD.x * 1.55 * dt, PD.z * 1.55 * dt, MARS.BODY_R.person, { kind: 'person' });
            var omd = Math.hypot(fig.position.x - opx, fig.position.z - opz);
            S.phase += omd * Math.PI / 0.55;
            S.moving = omd > 0.0001;
            fig.position.y = MARS.terrainHeight(fig.position.x, fig.position.z) + (S.moving ? Math.abs(Math.sin(S.phase)) * 0.03 : 0);
            faceYaw(Math.atan2(-PD.x, -PD.z), dt, 6);
          }
        }
      } else {
      if (S.wasPoss) {
        /* 交还:在车上 → 坐稳后巡游状态机从当前站继续;在车下
           → 自己走回车边、上车、继续巡游(不瞬移) */
        S.wasPoss = false;
        if (S.inCar) setState('seated', 1.4);
        else { var rdp = doorPos(); startMove(rdp, walkDur(rdp), 'reach'); }
      }
      switch (S.state) {
        case 'idle':
          poseTgt = POSE.stand; S.doorTgt = 0;
          faceYaw(YAW_STAND + Math.sin(t * 0.35) * 0.14, dt, 2);
          if (S.t > 10) { var idp = doorPos(); startMove(idp, walkDur(idp), 'reach'); }
          break;
        case 'move': {
          var k = Math.min(1, S.t / S.dur);
          var e = k * k * (3 - 2 * k);
          var pvx = fig.position.x, pvz = fig.position.z;
          fig.position.lerpVectors(S.from, S.to, e);
          fig.position.y = S.yFrom + (S.yTo - S.yFrom) * e;
          var dx = S.to.x - S.from.x, dz = S.to.z - S.from.z;
          if (Math.hypot(dx, dz) > 0.3 && S.t < S.dur * 0.92) {
            S.moving = true;
            // 步相由实际位移推进(步长 0.55m):缓动启停时步频自动跟随,不滑步
            S.phase += Math.hypot(fig.position.x - pvx, fig.position.z - pvz) * Math.PI / 0.55;
            fig.position.y += Math.abs(Math.sin(S.phase)) * 0.030;   // 身体随步起伏
            faceYaw(Math.atan2(-dx, -dz), dt, 5);
          }
          if (k >= 1) {
            if (S.next === 'reach') setState('reach', 1.15);
            else if (S.next === 'inspPause') setState('inspPause', S.inspDur);
            else if (S.next === 'inspStart') beginInspect();
            else setState('idle', 0);
          }
          break;
        }
        case 'inspPause':
          /* 巡查点停留:站定注视被巡查的设施 */
          poseTgt = POSE.stand; S.doorTgt = 0;
          faceYaw(Math.atan2(-(S.faceX - fig.position.x), -(S.faceZ - fig.position.z)), dt, 4);
          if (S.t > S.dur) { S.inspIdx++; beginInspect(); }
          break;
        case 'reach':
          poseTgt = POSE.reach; S.doorTgt = 1;
          faceYaw(doorYaw(), dt, 5);
          if (S.t > S.dur) {
            var esp = seatPos();
            S.from.copy(fig.position); S.to.copy(esp);
            S.yFrom = fig.position.y; S.yTo = esp.y;
            setState('enter', 1.7);
          }
          break;
        case 'enter': {
          var k2 = Math.min(1, S.t / S.dur);
          var e2 = k2 * k2 * (3 - 2 * k2);
          fig.position.lerpVectors(S.from, S.to, e2);
          fig.position.y = S.yFrom + (S.yTo - S.yFrom) * e2;
          poseTgt = POSE.sit;
          S.seatedK = e2;
          faceYaw(seatYaw(), dt, 3.2);
          if (k2 >= 1) { S.inCar = true; setState('seated', 1.6); }
          break;
        }
        case 'seated':
          poseTgt = POSE.drive;
          S.doorTgt = S.t < 1.2 ? 1 : 0;      // 坐稳后顺手关门
          S.seatedK = Math.min(1, S.seatedK + dt * 2);
          faceYaw(seatYaw() + Math.sin(t * 0.45) * 0.10, dt, 2);
          glueDriver();
          if (S.t > S.dur) startDriveLeg();   // 通电预检毕 → 出发去下一站
          break;
        case 'drive': {
          poseTgt = POSE.drive; S.doorTgt = 0;
          var rt = S.route[S.ri];
          if (!rt) { setState('align', 0); break; }
          var tdx = rt[0] - group.position.x, tdz = rt[1] - group.position.z;
          var tdd = Math.hypot(tdx, tdz);
          var isFin = S.ri === S.route.length - 1;
          if (tdd < (isFin ? 0.45 : 2.3)) { S.ri++; break; }
          var desH = Math.atan2(-tdz, tdx);
          var dAh = Math.atan2(Math.sin(desH - S.head), Math.cos(desH - S.head));
          var tgtS = isFin ? MARS.clamp(tdd * 0.45, 0.25, 3.4) : 3.4;
          tgtS *= MARS.clamp(1.25 - Math.abs(dAh), 0.3, 1);   // 弯急自动收速
          truckStep(dt, tgtS, desH);
          break;
        }
        case 'align': {
          /* 到站:原地把车头对正本站朝向,刹停后下车 */
          poseTgt = POSE.drive; S.doorTgt = 0;
          var stopA = STOPS[S.stopIdx];
          truckStep(dt, 0, stopA.head);
          var dAa = Math.atan2(Math.sin(stopA.head - S.head), Math.cos(stopA.head - S.head));
          if (Math.abs(dAa) < 0.04 && S.speed < 0.05 && S.t > 0.6) {
            S.plan = stopA.inspect.length ? 'inspect' : 'rest';
            S.inspIdx = 0;
            setState('prepExit', 1.0);
          }
          break;
        }
        case 'prepExit':
          S.doorTgt = 1;
          glueDriver();
          if (S.t > S.dur) {
            var pdpx = doorPos();
            S.from.copy(fig.position); S.to.copy(pdpx);
            S.yFrom = fig.position.y; S.yTo = pdpx.y;
            setState('exit', 1.7);
          }
          break;
        case 'exit': {
          var k3 = Math.min(1, S.t / S.dur);
          var e3 = k3 * k3 * (3 - 2 * k3);
          fig.position.lerpVectors(S.from, S.to, e3);
          fig.position.y = S.yFrom + (S.yTo - S.yFrom) * e3;
          poseTgt = k3 > 0.55 ? POSE.stand : POSE.sit;
          S.seatedK = 1 - e3;
          faceYaw(doorYaw(), dt, 3.2);
          if (k3 >= 1) { S.inCar = false; setState('closeDoor', 1.05); }
          break;
        }
        case 'closeDoor':
          poseTgt = POSE.reach; S.doorTgt = 0;
          faceYaw(doorYaw(), dt, 5);
          if (S.t > S.dur) { var sdp = standPos(); startMove(sdp, walkDur(sdp), S.plan === 'inspect' ? 'inspStart' : 'idle'); }
          break;
        default:
          setState('idle', 0);
      }
      }
      /* 非行车状态:车身坡度角/前轮转角缓回正 */
      if (S.state !== 'drive' && S.state !== 'align' && !(POSD && S.inCar)) {
        group.rotation.x *= Math.max(0, 1 - dt * 3);
        group.rotation.z *= Math.max(0, 1 - dt * 3);
        S.steerVis *= Math.max(0, 1 - dt * 4);
        if (rover.wheels[0]) rover.wheels[0].rotation.y = S.steerVis;
        if (rover.wheels[1]) rover.wheels[1].rotation.y = S.steerVis;
      }

      /* 车门开合 + 通电预检联动(屏幕/灯带增亮、方向盘微转) */
      S.door += (S.doorTgt - S.door) * Math.min(1, dt * 2.4);
      doorDriver.rotation.y = S.door * 0.95;
      scrMat.color.setScalar(0.35 + S.seatedK * 0.75);
      mHead.color.setRGB(0.72 + 0.45 * S.seatedK, 0.78 + 0.45 * S.seatedK, 0.85 + 0.5 * S.seatedK);
      yoke.rotation.x = (S.state === 'drive' || S.state === 'align' || (POSD && S.inCar))
        ? S.steerVis * 0.9
        : Math.sin(t * 0.5) * 0.28 * S.seatedK;
      /* 关节姿态混合 + 步行摆动叠加 */
      var blend = Math.min(1, dt * 5.5);
      for (var key in cur) cur[key] += (poseTgt[key] - cur[key]) * blend;
      var sw = S.moving ? Math.sin(S.phase) : 0;
      var swK = S.moving ? 1 : 0;
      drv.legs[0].hip.rotation.x = cur.thigh + sw * 0.48 * swK;
      drv.legs[1].hip.rotation.x = cur.thigh - sw * 0.48 * swK;
      drv.legs[0].knee.rotation.x = cur.knee - Math.max(0, -sw) * 0.55 * swK;
      drv.legs[1].knee.rotation.x = cur.knee - Math.max(0, sw) * 0.55 * swK;
      drv.arms.L.sh.rotation.x = cur.shL - sw * 0.26 * swK;
      drv.arms.R.sh.rotation.x = cur.shR + sw * 0.26 * swK;
      drv.arms.L.el.rotation.x = cur.elL;
      drv.arms.R.el.rotation.x = cur.elR;
      drv.head.rotation.y = S.state === 'seated'
        ? Math.sin(t * 0.6) * 0.35
        : Math.sin(t * 0.42 + 1.7) * 0.30;
      drv.head.rotation.x = S.state === 'seated' ? 0.06 + Math.sin(t * 0.8) * 0.04 : Math.sin(t * 0.5) * 0.05;
      if (drv.packLight) drv.packLight.visible = (t % 1.8) < 1.2;
      MARS.roverState.door = S.door;
      MARS.roverState.driver = S.state;
    };

    return rover;
  };
})();
