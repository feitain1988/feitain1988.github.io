/* ============================================================
 * 火星基地 · starship.js —— SpaceX 星舰体系(Starbase + 在轨)
 *   · 主着陆场 (-52,50):烧结风化层硬地面 + 防喷溅堤 + 抬高
 *     发射台座(OLM,中央钢制导流锥)+ Mechazilla 捕获塔(筷子臂
 *     可开合/升降),台上只停船(上面级);它的一级助推器是早先
 *     回收的,立在西侧的助推器回收架 (-72,50) 上
 *     ※ 火星不用水冷喷淋:表面水瞬间沸腾结冰、水是生保与制燃料
 *       原料、稀薄大气声学问题小 —— 改用导流板+高台+烧结地面
 *   · 备用着陆场 (31,67):同制式简化版,助推器 + 待命星舰
 *     全栈在台,服务塔无筷子臂;与主用场同在北侧发射区(相距
 *     约 85 m),集中远离中央生活区与南侧能源带 —— 起降危险
 *     区统一放在北侧,是本站的选址安全原则
 *   · ISRU 燃料工厂 (-38,56):萨巴蒂尔反应制甲烷 + 电解制氧,
 *     CH₄/O₂ 储罐区,管线通往主着陆场(SpaceX 火星原位资源方案)
 *   · 火星轨道空间站(低火星轨道):燃料补给 + 居住/实验/对接枢纽,
 *     货船先在此靠泊加注
 *   · 金星货船:星舰货运版,火星→金星转移轨道往返,与金星
 *     轨道空间站「晨星」对接 + 集装箱转运
 * 地形整平盘在 utils.js FLATS;障碍登记在 dome.js ZONES。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  /* ---------- 星舰共用材质 / 几何辅助 / 本体 ----------
   * buildShipUnit 原本只活在 buildStarship 内部,着陆星舰另写了
   * 一份重复实现(还多了裙边与着陆腿)。现提升到模块作用域共用:
   * 台座上的船与着陆星舰从此是同一份定义,飞行 / 降落 / 停放三态
   * 外形永远一致。 */
  var mShip = new THREE.MeshStandardMaterial({ color: 0xd6dae0, metalness: 0.88, roughness: 0.34, envMapIntensity: 0.9 });
  var mShipDark = new THREE.MeshStandardMaterial({ color: 0x3c4148, metalness: 0.8, roughness: 0.45 });
  var mShield = new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.3, roughness: 0.62 });
  var mEngine = new THREE.MeshStandardMaterial({ color: 0x2e3238, metalness: 0.9, roughness: 0.32, side: THREE.DoubleSide });

  function tag(obj, station, label) {
    obj.userData.station = station;
    obj.userData.label = label;
    return obj;
  }
  function bx(parent, mat, x, y, z, w, h, d, opts) {
    var m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = !(opts && opts.noShadow);
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function cyl(parent, mat, rt, rb, h, x, y, z, seg) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 18), mat);
    m.position.set(x, y, z);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function strut(parent, a, b, r, mat) {
    var d = new THREE.Vector3().subVectors(b, a);
    var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 8), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    m.castShadow = true;
    parent.add(m);
    return m;
  }
  function raptor(parent, x, y, z, exitR, len) {
    var m = new THREE.Mesh(new THREE.CylinderGeometry(exitR * 0.32, exitR, len, 12, 1, true), mEngine);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }

  /* ---------- 星舰本体(原点在发动机平面,鼻朝 +Y) ---------- */
  function buildShipUnit(R, bodyH, noseH) {
    var g = new THREE.Group();
    var body = cyl(g, mShip, R, R, bodyH, 0, bodyH / 2, 0, 26);
    tag(body, 'starship', '🚀 星舰 · Starship');
    var pts = [];
    for (var i = 0; i <= 10; i++) {
      var tt = i / 10;
      pts.push(new THREE.Vector2(Math.max(0.03, R * (1 - 0.96 * Math.pow(tt, 1.8))), tt * noseH));
    }
    var nose = new THREE.Mesh(new THREE.LatheGeometry(pts, 26), mShip);
    nose.position.y = bodyH;
    nose.castShadow = true;
    g.add(tag(nose, 'starship', '🚀 星舰 · Starship'));
    /* 黑色防热盾(迎风面半幅) */
    var shield = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.03, bodyH * 0.94, 24, 1, true, 0, Math.PI), mShield);
    shield.position.y = bodyH / 2;
    g.add(shield);
    var noseShield = new THREE.Mesh(new THREE.SphereGeometry(R + 0.02, 20, 10, 0, Math.PI, Math.PI * 0.32, Math.PI * 0.4), mShield);
    noseShield.position.y = bodyH + noseH * 0.28;
    noseShield.scale.y = 1.6;
    g.add(noseShield);
    /* 后翼鳍 ×2 + 前翼鳍 ×2 */
    [-1, 1].forEach(function (s) {
      var fin = bx(g, mShip, 0, 1.15, s * (R + 0.72), 2.0, 2.3, 0.10);
      fin.rotation.x = s * 0.10;
      tag(fin, 'starship', '🚀 星舰 · Starship');
      bx(g, mShield, 0, 0.45, s * (R + 0.78), 2.0, 0.75, 0.12, { noShadow: true });
      var ff = bx(g, mShip, 0, bodyH + noseH * 0.30, s * (R + 0.30), 0.95, 1.05, 0.08);
      ff.rotation.x = s * 0.16;
    });
    /* 6 台猛禽:3 海平面(中心三角)+ 3 真空(大喷管环) */
    for (var a = 0; a < 3; a++) {
      var aa = a / 3 * Math.PI * 2 + 0.5;
      raptor(g, Math.cos(aa) * R * 0.34, -0.16, Math.sin(aa) * R * 0.34, 0.15, 0.34);
      raptor(g, Math.cos(aa + 0.35) * R * 0.58, -0.26, Math.sin(aa + 0.35) * R * 0.58, 0.30, 0.55);
    }
    cyl(g, mShipDark, 0.16, 0.16, 0.22, 0, bodyH + noseH + 0.02, 0, 10);
    /* 捕获点 ×2:Mechazilla 筷子臂的夹持硬点 —— 上段筒体两侧
     * (沿塔臂夹持方向的两个侧面),深色基座 + 橙色标记头,
     * 悬停时正对升降车筷子臂的夹头高度(bodyH×0.8) */
    [[-0.333, -0.944], [0.333, 0.944]].forEach(function (p) {
      var pin = bx(g, mShipDark, p[0] * (R + 0.12), bodyH * 0.8, p[1] * (R + 0.12), 0.30, 0.20, 0.30);
      pin.rotation.y = Math.atan2(p[0], p[1]);
      tag(pin, 'starship', '🚀 星舰 · 捕获点(筷子臂夹持)');
      var tip = bx(g, MARS.matBasic(null, { color: 0xff8c3a }), p[0] * (R + 0.30), bodyH * 0.8, p[1] * (R + 0.30), 0.16, 0.12, 0.16, { noShadow: true });
      tip.rotation.y = pin.rotation.y;
    });
    return g;
  }

  /* ---------- 超重助推器(33 台猛禽:实例化喷管) ---------- */
  var bellGeo = new THREE.CylinderGeometry(0.05, 0.155, 0.30, 10, 1, true);
  function buildBoosterUnit(R, H) {
    var g = new THREE.Group();
    var body = cyl(g, mShip, R, R, H, 0, H / 2, 0, 26);
    tag(body, 'starship', '🚀 超重助推器 · Super Heavy');
    var dome = new THREE.Mesh(new THREE.SphereGeometry(R, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), mShip);
    dome.position.y = H; dome.scale.y = 0.45; dome.castShadow = true;
    g.add(dome);
    [-1, 1].forEach(function (s) {
      bx(g, mShipDark, s * (R + 0.06), H - 0.9, 0, 0.10, 0.62, 0.78, { noShadow: true });   // 栅格翼
      bx(g, mShipDark, 0, H - 0.9, s * (R + 0.06), 0.78, 0.62, 0.10, { noShadow: true });
    });
    bx(g, mShipDark, R * 0.99, H * 0.45, 0, 0.10, H * 0.7, 0.34, { noShadow: true });       // 线槽
    cyl(g, mShipDark, R * 0.99, R * 1.0, 0.85, 0, 0.42, 0, 22);
    var bells = new THREE.InstancedMesh(bellGeo, mEngine, 33);
    var dummy = new THREE.Object3D();
    var bi = 0;
    function bell(x, z) { dummy.position.set(x, -0.20, z); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); bells.setMatrixAt(bi++, dummy.matrix); }
    for (var c = 0; c < 3; c++) bell(Math.cos(c * 2.1) * 0.34, Math.sin(c * 2.1) * 0.34);
    for (var m = 0; m < 10; m++) bell(Math.cos(m / 10 * Math.PI * 2) * 0.88, Math.sin(m / 10 * Math.PI * 2) * 0.88);
    for (var o = 0; o < 20; o++) bell(Math.cos(o / 20 * Math.PI * 2) * 1.45, Math.sin(o / 20 * Math.PI * 2) * 1.45);
    bells.instanceMatrix.needsUpdate = true;
    g.add(bells);
    return g;
  }

  MARS.buildStarship = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    scene.add(group);
    var S = { group: group };
    MARS.starshipState = { ship: 'fuel', cycle: 0 };
    var rng = MARS.rng(20261224);

    var mConc = MARS.matLambert(T.plate || null, { color: 0xb9b2a6, roughness: 0.95 });
    /* 烧结风化层:微波/太阳能把整平的火星土表层烧成硬壳,深褐玄武质感 */
    var mSinter = new THREE.MeshStandardMaterial({ color: 0x6e5a4a, metalness: 0.06, roughness: 0.88, envMapIntensity: 0.4 });
    var mRegolith = MARS.matLambert(null, { color: 0x8a6a4e, roughness: 1 });
    var mFrameS = new THREE.MeshStandardMaterial({ color: 0x9aa2ac, metalness: 0.85, roughness: 0.35 });

    /* tag / bx / cyl / strut / raptor / buildShipUnit /
     * buildBoosterUnit 已提升到模块作用域(见文件上方),
     * 与着陆星舰共用同一份定义 */

    /* ---------- 发射台座 OLM(抬高开放式:立柱+承力环,中央导流锥) ---------- */
    function buildMount(parent, r, h, station, label) {
      var g = new THREE.Group();
      parent.add(g);
      cyl(g, mShipDark, r * 1.32, r * 1.5, 0.55, 0, 0.275, 0, 8);            // 基座环梁
      for (var i = 0; i < 6; i++) {
        var a = i * Math.PI / 3;
        bx(g, mFrameS, Math.cos(a) * r * 1.05, 0.55 + h / 2, Math.sin(a) * r * 1.05, 0.34, h, 0.34);
      }
      var hoop = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.14, r * 1.14, 0.22, 20, 1, true), mShipDark);
      hoop.position.y = 0.55 + h * 0.52;
      g.add(hoop);
      var ring = cyl(g, mFrameS, r, r * 1.05, 0.55, 0, 0.55 + h + 0.275, 0, 20);   // 顶部承力环
      tag(ring, station, label);
      /* 钢制导流锥:尾焰撞锥面分流,不烧坪面(火星版,替代水冷喷淋) */
      var defl = new THREE.Mesh(new THREE.CylinderGeometry(0.25, r * 0.88, h + 0.35, 4), mShipDark);
      defl.position.y = 0.55 + (h + 0.35) / 2;
      defl.rotation.y = Math.PI / 4;
      defl.castShadow = true;
      g.add(tag(defl, station, label));
      bx(g, mShipDark, r * 0.9, 0.55 + h * 0.6, 0, 0.5, h * 0.7, 0.3);       // 快速断开臂 QD
      return 0.55 + h + 0.55;
    }
    /* ---------- Mechazilla 捕获塔 ---------- */
    function buildTower(tx, tz, H, faceX, faceZ, withArms, station, label) {
      var g = new THREE.Group();
      g.position.set(tx, MARS.terrainHeight(tx, tz), tz);
      var dx = faceX - tx, dz = faceZ - tz;
      g.rotation.y = Math.atan2(-dx, -dz);
      group.add(g);
      [-0.95, 0.95].forEach(function (lx) {
        [-0.95, 0.95].forEach(function (lz) {
          bx(g, mFrameS, lx, H / 2, lz, 0.30, H, 0.30);
        });
      });
      for (var y = 3; y < H; y += 4.2) {
        bx(g, mFrameS, 0, y, 0.95, 2.2, 0.16, 0.16, { noShadow: true });
        bx(g, mFrameS, 0, y, -0.95, 2.2, 0.16, 0.16, { noShadow: true });
        bx(g, mFrameS, 0.95, y, 0, 0.16, 0.16, 2.2, { noShadow: true });
        bx(g, mFrameS, -0.95, y, 0, 0.16, 0.16, 2.2, { noShadow: true });
      }
      var cab = bx(g, mShipDark, 0, H + 1.0, 0, 2.5, 2.0, 2.5);
      tag(cab, station, label);
      bx(g, mShipDark, 0, H / 2, 1.45, 0.85, H, 0.85, { noShadow: true });   // 升降井
      var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), MARS.matBasic(null, { color: 0xff4433 }));
      beacon.position.y = H + 2.25;
      g.add(beacon);
      S._beacons = S._beacons || [];
      S._beacons.push(beacon);
      var out = { group: g, carriage: null, armL: null, armR: null };
      if (withArms) {
        var car = new THREE.Group();
        car.position.y = H * 0.55;
        g.add(car);
        bx(car, mShipDark, 0, 0, -1.05, 3.4, 1.15, 0.75);
        /* 筷子臂几何(按真实 Mechazilla 捕获量级重算):塔心到台座
         * 中心 9.0 m,舰体捕获点在舰心侧方 ±2.02 m、距塔心 9.0 m。
         * 旧臂展只有 6.6 m,夹头停在离舰体半米的空中开合,永远
         * 碰不到捕获点 —— 这是"筷子夹火箭看着粗糙"的几何根源。
         * 新臂:转轴外移 ±1.45,臂长 8.8(越过舰心),夹头垫设在
         * 转轴前方 7.66 m 处正对捕获点,垫下带承力导轨:合拢时
         * 垫面贴住捕获点,舰体下沉 0.12 后捕获点底面正落在导轨
         * 顶面(y=-0.10)上,重量经导轨交给升降车 —— 和真实捕获
         * 里"提升销落在筷子臂导轨上"是同一套受力逻辑。 */
        [-1.45, 1.45].forEach(function (ax, ai) {
          var pivot = new THREE.Group();
          pivot.position.set(ax, 0, -1.35);
          car.add(pivot);
          var arm = bx(pivot, mFrameS, 0, 0, -4.4, 0.34, 0.46, 8.8);
          tag(arm, station, label);
          bx(pivot, mFrameS, 0, 0.33, -4.4, 0.16, 0.14, 8.8, { noShadow: true });   // 臂上弦(桁架感)
          var inw = -Math.sign(ax) * 0.42;   // 夹头朝舰体中线内偏,合拢时垫面正贴捕获点
          var pad = bx(pivot, mShipDark, inw, 0.05, -7.66, 0.52, 0.30, 1.6);
          tag(pad, station, label);
          bx(pivot, mShipDark, inw, -0.135, -7.66, 0.56, 0.07, 1.75, { noShadow: true });   // 承力导轨(顶面 y=-0.10)
          bx(pivot, MARS.matBasic(null, { color: 0xff8c3a }), inw, 0.05, -8.62, 0.30, 0.12, 0.30, { noShadow: true });   // 臂端标记
          if (ai === 0) out.armL = pivot; else out.armR = pivot;
        });
        out.carriage = car;
      }
      return out;
    }
    /* ---------- 防喷溅堤(环形土堤,留塔侧与道路缺口) ---------- */
    function buildBerms(cx, cz, r, gy, skipDir) {
      for (var i = 0; i < 14; i++) {
        var a = i / 14 * Math.PI * 2;
        var dirx = Math.cos(a), dirz = Math.sin(a);
        if (Math.abs(Math.atan2(dirz, dirx) - skipDir) < 0.42) continue;
        if (Math.abs(Math.atan2(dirz, dirx) - Math.atan2(-cz, -cx)) < 0.38) continue;   // 朝基地道路缺口
        var bx2 = cx + dirx * r, bz2 = cz + dirz * r;
        var seg = bx(group, mRegolith, bx2, MARS.terrainHeight(bx2, bz2) + 0.28, bz2, 3.8, 0.85, 1.15);
        seg.rotation.y = -a + Math.PI / 2;
        seg.castShadow = false;
        void gy;
      }
    }

    /* ================= 主着陆场 Starbase (-52,50) ================= */
    var MAIN = { x: -52, z: 50 }, T1 = { x: -43.5, z: 47 };   // 【外移】发射复合体整体向西北移 (-14,+12),与生活区拉开安全距离、给 Cybertruck 让出绕行通道
    var mainGY = MARS.terrainHeight(MAIN.x, MAIN.z);
    (function buildMainPad() {
      var g = new THREE.Group();
      g.position.set(MAIN.x, mainGY, MAIN.z);
      group.add(g);
      var apron = cyl(g, mSinter, 13, 13.8, 0.5, 0, 0.25, 0, 30);
      tag(apron, 'starbase', '🏗️ 主着陆场 · Starbase');
      var skirt = cyl(g, mRegolith, 13.4, 16.2, 1.7, 0, -0.6, 0, 30);   // 整平土台裙边,吃掉边缘高差
      skirt.castShadow = false;
      var scorch = new THREE.Mesh(new THREE.CircleGeometry(7.5, 30),
        new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false }));
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.y = 0.52;
      scorch.renderOrder = 1;
      scorch.raycast = function () { };
      g.add(scorch);
      var topY = buildMount(g, 2.6, 1.9, 'starbase', '🏗️ 主着陆场 · Starbase');
      var stack = new THREE.Group();
      stack.position.y = 0.5 + topY;
      g.add(stack);
      /* 台座上只停船:本次飞来的只有星舰(上面级),它的一级助推器
       * 是早先一次返回时回收的,立在西边的助推器回收架上(见
       * buildBoosterStand)—— 船与助推器分开回收,各回各的架 */
      var ship = buildShipUnit(1.9, 8.4, 4.8);
      stack.add(ship);
      /* 开场星舰着陆(landing.js)用:着陆期间藏起台座上的船腾出
       * 台座,移交时复位;mountTopY = 台座承力环顶面世界高度 */
      S.mainStack = stack;
      S.mainShip = ship;
      S.padPos = { x: MAIN.x, z: MAIN.z, gy: mainGY, mountTopY: mainGY + 0.5 + topY };
      /* 开场捕获回收(landing.js)用:捕获塔位置/地表高 + 舰体捕获点
       * 的本地高度(升降车按 捕获点世界高 对位) */
      S.towerPos = { x: T1.x, z: T1.z, gy: MARS.terrainHeight(T1.x, T1.z) };
      S.captureY = 8.4 * 0.8;   // 捕获点在星舰段(bodyH×0.8);降落的只有船,组原点即船底 → 6.72 m
      /* 两侧钢制导流板:承接导流锥分流的尾焰,导入坪外导流槽 */
      [-1, 1].forEach(function (sd) {
        var plate = bx(g, mShipDark, sd * 5.9, 0.60, 0, 6.6, 0.18, 2.7);
        plate.rotation.z = -sd * 0.30;
        tag(plate, 'starbase', '🏗️ 主着陆场 · Starbase');
        bx(g, mShipDark, sd * 9.3, 0.32, 0, 1.1, 0.65, 3.2, { noShadow: true });   // 导流槽侧墙
        bx(g, mSinter, sd * 9.3, 0.06, 0, 2.6, 0.12, 3.2, { noShadow: true });     // 导流槽底(烧结面)
      });
      /* 地面支持设备箱(推进剂地面接口/配电) */
      bx(g, mShipDark, -9.5, 0.85, 7.5, 3.2, 1.2, 1.8);
      bx(g, mFrameS, -9.5, 1.55, 7.5, 3.3, 0.18, 1.9, { noShadow: true });
      strut(g, new THREE.Vector3(-8.2, 0.7, 6.9), new THREE.Vector3(-3.4, 0.7, 1.4), 0.10, mFrameS);
      /* 泛光灯塔 ×3 + 主照明 */
      [[7, -7.5], [-6, -8.5], [9.5, 5]].forEach(function (p) {
        cyl(g, mShipDark, 0.07, 0.09, 6.4, p[0], 3.2, p[1], 8);
        var head = bx(g, MARS.matBasic(null, { color: 0xd8ecff }), p[0], 6.5, p[1], 0.85, 0.3, 0.3, { noShadow: true });
        head.lookAt(new THREE.Vector3(MAIN.x, mainGY + 1, MAIN.z));
      });
      var flood = new THREE.PointLight(0xcfe0ff, 120, 62, 1.6);
      flood.position.set(6, 8, -6);
      g.add(flood);
      S._stack = stack;
    })();
    var tower1 = buildTower(T1.x, T1.z, 29, MAIN.x, MAIN.z, true, 'starbase', '🏗️ Mechazilla 捕获塔');
    S._tower1 = tower1;
    buildBerms(MAIN.x, MAIN.z, 14.6, mainGY, Math.atan2(T1.z - MAIN.z, T1.x - MAIN.x));

    /* ================= 备用着陆场 (31,67) ================= */
    var BACK = { x: 31, z: 67 }, T2 = { x: 23.5, z: 70 };   // 随主台同向量外移,保持两台相对布局/间距/朝向
    var backGY = MARS.terrainHeight(BACK.x, BACK.z);
    (function buildBackPad() {
      var g = new THREE.Group();
      g.position.set(BACK.x, backGY, BACK.z);
      group.add(g);
      /* 【按主着陆场标准补齐 2026-12-02】此前备台是简配:坪面
       * R10.5、台座 (2.4,1.3)、无烧蚀焦痕、导流只有板没有槽、
       * 设备箱无盖无管线、泛光灯 2 座且无点光源、土堤 R12.2。
       * 现与主台同一套规格:烧结坪面 R13/13.8×0.5 + 土台裙边
       * 13.4/16.2×1.7 + 焦痕圈 R7.5 + 台座 buildMount(2.6,1.9)
       * (承力环顶与主台同高,整箭随台座抬升至 0.5+topY)+ 导流
       * 板/槽墙/槽底 + 设备箱(带盖)+ 推进剂管线支管 + 泛光灯塔
       * ×3(灯头对准台心)+ 主照明点光源 + 土堤 R14.6。29 m 无臂
       * 服务塔与整箭(助推器+星舰)保持不动 */
      var apron = cyl(g, mSinter, 13, 13.8, 0.5, 0, 0.25, 0, 30);
      tag(apron, 'pad2', '🛬 备用着陆场');
      var skirt2 = cyl(g, mRegolith, 13.4, 16.2, 1.7, 0, -0.6, 0, 30);
      skirt2.castShadow = false;
      var scorch2 = new THREE.Mesh(new THREE.CircleGeometry(7.5, 30),
        new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false }));
      scorch2.rotation.x = -Math.PI / 2;
      scorch2.position.y = 0.52;
      scorch2.renderOrder = 1;
      scorch2.raycast = function () { };
      g.add(scorch2);
      var topY = buildMount(g, 2.6, 1.9, 'pad2', '🛬 备用着陆场');
      var bst = buildBoosterUnit(1.9, 13);
      bst.position.y = 0.5 + topY;
      bst.traverse(function (o) { if (o.isMesh) { o.userData.station = 'pad2'; o.userData.label = '🛬 备用着陆场 · 待命助推器'; } });
      g.add(bst);
      /* 助推器顶上加一艘同制式星舰(助推器 + 星舰的整箭叠法):
       * 旧版只放助推器,看着像一枚没有头部的火箭 */
      var bship = buildShipUnit(1.9, 8.4, 4.8);
      bship.position.y = 13;
      bship.traverse(function (o) { if (o.isMesh) { o.userData.station = 'pad2'; o.userData.label = '🛬 备用着陆场 · 待命星舰'; } });
      bst.add(bship);
      /* 同制式:两侧钢制导流板 + 导流槽(侧墙/烧结槽底),与主台一致 */
      [-1, 1].forEach(function (sd) {
        var plate = bx(g, mShipDark, sd * 5.9, 0.60, 0, 6.6, 0.18, 2.7);
        plate.rotation.z = -sd * 0.30;
        tag(plate, 'pad2', '🛬 备用着陆场');
        bx(g, mShipDark, sd * 9.3, 0.32, 0, 1.1, 0.65, 3.2, { noShadow: true });   // 导流槽侧墙
        bx(g, mSinter, sd * 9.3, 0.06, 0, 2.6, 0.12, 3.2, { noShadow: true });     // 导流槽底(烧结面)
      });
      /* 地面支持设备箱(推进剂地面接口/配电)+ 管线支管到台座,与主台同位同规格 */
      bx(g, mShipDark, -9.5, 0.85, 7.5, 3.2, 1.2, 1.8);
      bx(g, mFrameS, -9.5, 1.55, 7.5, 3.3, 0.18, 1.9, { noShadow: true });
      strut(g, new THREE.Vector3(-8.2, 0.7, 6.9), new THREE.Vector3(-3.4, 0.7, 1.4), 0.10, mFrameS);
      /* 泛光灯塔 ×3(灯头对准台心)+ 主照明,与主台一致 */
      [[7, -7.5], [-6, -8.5], [9.5, 5]].forEach(function (p) {
        cyl(g, mShipDark, 0.07, 0.09, 6.4, p[0], 3.2, p[1], 8);
        var head = bx(g, MARS.matBasic(null, { color: 0xd8ecff }), p[0], 6.5, p[1], 0.85, 0.3, 0.3, { noShadow: true });
        head.lookAt(new THREE.Vector3(BACK.x, backGY + 1, BACK.z));
      });
      var flood2 = new THREE.PointLight(0xcfe0ff, 120, 62, 1.6);
      flood2.position.set(6, 8, -6);
      g.add(flood2);
    })();
    buildTower(T2.x, T2.z, 29, BACK.x, BACK.z, false, 'pad2', '🛬 备用着陆场 · 捕获塔');
    buildBerms(BACK.x, BACK.z, 14.6, backGY, Math.atan2(T2.z - BACK.z, T2.x - BACK.x));

    /* ================= 助推器回收架 (-72,50) =================
     * 主着陆场西侧约 20 m:一枚早先返回时回收的一级助推器,竖在
     * 固定架上待命检修。它只是带固定座的支架 —— 不是发射台:
     * 没有塔、没有筷子臂、不参与着陆流程,是常驻静态设施,着陆
     * 全程可见。本次飞来的只有船(上面级),船归台座、助推器归
     * 回收架,各回各家。 */
    var BST = { x: -72, z: 50 };
    var bstGY = MARS.terrainHeight(BST.x, BST.z);
    (function buildBoosterStand() {
      var g = new THREE.Group();
      g.position.set(BST.x, bstGY, BST.z);
      group.add(g);
      var LBL = '🚀 助推器回收架 · 早先回收的一级助推器';
      var plinth = cyl(g, mSinter, 3.0, 3.4, 0.5, 0, 0.25, 0, 24);
      tag(plinth, 'boosterstand', LBL);
      /* 四根立柱 + 承力盘 + 固定环:助推器坐在环里,抱箍锁死 */
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2 + Math.PI / 4;
        bx(g, mFrameS, Math.cos(a) * 1.85, 1.2, Math.sin(a) * 1.85, 0.30, 1.9, 0.30);
      }
      cyl(g, mFrameS, 2.3, 2.3, 0.18, 0, 1.95, 0, 24);
      var collar = new THREE.Mesh(new THREE.CylinderGeometry(2.08, 2.08, 0.4, 24, 1, true), mShipDark);
      collar.position.y = 2.15;
      collar.castShadow = true;
      g.add(tag(collar, 'boosterstand', LBL));
      var bst2 = buildBoosterUnit(1.9, 13);
      bst2.position.y = 2.45;   // 喷管底距承力盘留一点间隙
      bst2.traverse(function (o) { if (o.isMesh) { o.userData.station = 'boosterstand'; o.userData.label = LBL; } });
      g.add(bst2);
      /* 抱箍 ×4:扣在助推器筒体下段 */
      for (var j = 0; j < 4; j++) {
        var a2 = j * Math.PI / 2 + Math.PI / 4;
        bx(g, mShipDark, Math.cos(a2) * 1.98, 2.9, Math.sin(a2) * 1.98, 0.22, 0.5, 0.22, { noShadow: true });
      }
      /* 检修小平台 + 爬梯(支架标配) */
      bx(g, mFrameS, 2.9, 1.05, 0, 1.1, 0.10, 1.6, { noShadow: true });
      bx(g, mShipDark, 3.35, 0.55, 0, 0.08, 1.1, 0.5, { noShadow: true });
    })();

    /* ================= ISRU 燃料工厂 (-38,56) =================
     * SpaceX 火星方案:挖水冰 → 电解得 H₂+O₂;H₂+CO₂ 经萨巴蒂尔
     * 反应制 CH₄+H₂O(水回电解),O₂ 一部分液化储存 —— 星舰的
     * 甲烷/液氧推进剂全部原位生产,管线直供主着陆场。 */
    var ISRU = { x: -38, z: 56 };
    var isruGY = MARS.terrainHeight(ISRU.x, ISRU.z);
    (function buildISRU() {
      var g = new THREE.Group();
      g.position.set(ISRU.x, isruGY, ISRU.z);
      group.add(g);
      var LBL = '🏭 燃料工厂 · ISRU 推进剂生产';
      var deck = bx(g, mConc, 0, 0.13, 0, 11, 0.26, 7.5);
      tag(deck, 'isru', LBL);
      /* 萨巴蒂尔反应器(卧式压力容器) */
      var ves = new THREE.Group();
      ves.position.set(-1.6, 0, -1.2);
      g.add(ves);
      var vc = cyl(ves, mShip, 1.05, 1.05, 3.4, 0, 1.5, 0, 20);
      vc.rotation.z = Math.PI / 2;
      tag(vc, 'isru', LBL);
      [-1.7, 1.7].forEach(function (ex) {
        var cap = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 12), mShip);
        cap.position.set(ex, 1.5, 0); cap.scale.x = 0.55; cap.castShadow = true;
        ves.add(cap);
      });
      bx(ves, mShipDark, -0.9, 0.35, 0, 0.5, 0.75, 1.2);
      bx(ves, mShipDark, 0.9, 0.35, 0, 0.5, 0.75, 1.2);
      /* 反应塔 + 散热鳍片 */
      cyl(g, mShip, 0.65, 0.72, 4.4, 2.4, 2.2, -1.4, 16);
      var tcap = new THREE.Mesh(new THREE.SphereGeometry(0.65, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mShip);
      tcap.position.set(2.4, 4.4, -1.4);
      g.add(tcap);
      strut(g, new THREE.Vector3(0.3, 1.9, -1.25), new THREE.Vector3(1.9, 2.6, -1.4), 0.09, mFrameS);
      strut(g, new THREE.Vector3(0.3, 1.1, -1.25), new THREE.Vector3(1.9, 1.2, -1.4), 0.09, mFrameS);
      var mRad = new THREE.MeshStandardMaterial({ color: 0x4a2018, emissive: 0x8a2c10, emissiveIntensity: 0.55, roughness: 0.7 });
      for (var rp = 0; rp < 3; rp++) {
        var rad = bx(g, mRad, 3.6, 1.7, -2.2 + rp * 0.85, 0.08, 2.0, 0.62, { noShadow: true });
        rad.rotation.y = 0.35;
      }
      /* 电解制氧橇 ×2 + 状态灯 */
      [-0.6, 1.3].forEach(function (ex, ei) {
        var skid = bx(g, MARS.matLambert(T.hull || null, { color: 0xe8e6e0 }), ex, 0.82, 1.9, 1.7, 1.1, 0.95);
        tag(skid, 'isru', LBL);
        var strip = bx(g, MARS.matBasic(null, { color: 0x6cff9e }), ex, 1.42, 1.44, 1.2, 0.07, 0.5, { noShadow: true });
        strip.rotation.x = 0.0;
        if (ei === 0) S._isruLight = strip;
      });
      /* 水冰料斗 + 传送带 */
      var hop = cyl(g, mShipDark, 0.35, 1.15, 1.5, -3.9, 1.65, 1.7, 14);
      tag(hop, 'isru', LBL);
      cyl(g, mFrameS, 1.18, 1.18, 0.18, -3.9, 2.45, 1.7, 14);
      var conv = bx(g, mShipDark, -2.9, 1.15, 0.6, 0.35, 0.18, 2.6, { noShadow: true });
      conv.rotation.x = 0.5;
      /* 储罐区:球罐 ×4(CH₄ 西 / O₂ 东)+ 标签牌 */
      function tank(x, z, label, sub, color) {
        var tg = new THREE.Group();
        tg.position.set(x, 0, z);
        g.add(tg);
        var sph = new THREE.Mesh(new THREE.SphereGeometry(1.35, 20, 14), mShip);
        sph.position.y = 1.78; sph.castShadow = true;
        tg.add(tag(sph, 'isru', LBL));
        var ring = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.05, 8, 24), mShipDark);
        ring.rotation.x = Math.PI / 2; ring.position.y = 1.78;
        tg.add(ring);
        for (var li = 0; li < 3; li++) {
          var la = li / 3 * Math.PI * 2 + 0.4;
          strut(tg, new THREE.Vector3(Math.cos(la) * 0.8, 1.1, Math.sin(la) * 0.8),
            new THREE.Vector3(Math.cos(la) * 1.15, 0, Math.sin(la) * 1.15), 0.055, mFrameS);
        }
        var cv = document.createElement('canvas'); cv.width = 128; cv.height = 84;
        var cx2 = cv.getContext('2d');
        cx2.fillStyle = '#eef2ee'; cx2.fillRect(0, 0, 128, 84);
        cx2.strokeStyle = color; cx2.lineWidth = 6; cx2.strokeRect(3, 3, 122, 78);
        cx2.fillStyle = color; cx2.font = 'bold 40px Arial'; cx2.textAlign = 'center';
        cx2.fillText(label, 64, 46);
        cx2.font = 'bold 19px "PingFang SC","Microsoft YaHei",sans-serif';
        cx2.fillText(sub, 64, 72);
        var tx = new THREE.CanvasTexture(cv);
        tx.colorSpace = THREE.SRGBColorSpace;
        var plate = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.69),
          new THREE.MeshBasicMaterial({ map: tx }));
        plate.position.set(0, 1.55, -1.38);
        plate.rotation.y = Math.PI;
        tg.add(plate);
      }
      tank(-4.6, 3.5, 'CH₄', '甲烷', '#2a7a4a');
      tank(-2.2, 4.3, 'CH₄', '甲烷', '#2a7a4a');
      tank(2.5, 4.0, 'O₂', '液氧', '#2a5a9a');
      tank(4.8, 3.2, 'O₂', '液氧', '#2a5a9a');
      /* 铭牌:萨巴蒂尔(朝基地一侧) */
      var nv = document.createElement('canvas'); nv.width = 256; nv.height = 72;
      var nx = nv.getContext('2d');
      nx.fillStyle = '#10161c'; nx.fillRect(0, 0, 256, 72);
      nx.strokeStyle = '#3f7a8a'; nx.lineWidth = 3; nx.strokeRect(3, 3, 250, 66);
      nx.fillStyle = '#9fe8ff'; nx.font = 'bold 25px Arial'; nx.textAlign = 'center';
      nx.fillText('SABATIER · ISRU', 128, 34);
      nx.fillStyle = '#ffd98a'; nx.font = 'bold 19px "PingFang SC","Microsoft YaHei",sans-serif';
      nx.fillText('萨巴蒂尔反应 · 甲烷工厂', 128, 60);
      var ntx = new THREE.CanvasTexture(nv);
      ntx.colorSpace = THREE.SRGBColorSpace;
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.65),
        new THREE.MeshBasicMaterial({ map: ntx }));
      sign.position.set(-1.6, 1.62, -2.32);
      sign.rotation.y = Math.PI;
      g.add(tag(sign, 'isru', LBL));
      /* 通往主着陆场的推进剂管线(架空双管) */
      var pipeFrom = new THREE.Vector3(ISRU.x - 3.5, isruGY + 0.95, ISRU.z - 1.5);
      var pipeTo = new THREE.Vector3(MAIN.x + 3.2, mainGY + 0.95, MAIN.z + 1.2);
      for (var pp = 0; pp <= 3; pp++) {
        var pm = pipeFrom.clone().lerp(pipeTo, pp / 3);
        bx(group, mShipDark, pm.x, MARS.terrainHeight(pm.x, pm.z) + 0.42, pm.z, 0.22, 0.85, 0.22, { noShadow: true });
      }
      strut(group, pipeFrom, pipeTo, 0.085, mFrameS);
      strut(group, pipeFrom.clone().add(new THREE.Vector3(0, 0.22, 0)), pipeTo.clone().add(new THREE.Vector3(0, 0.22, 0)), 0.085, mFrameS);
      /* 小型太阳能板 + 状态桅杆 */
      var sp = bx(g, MARS.matLambert(T.solar || null, { color: 0x2a4a8a }), 4.4, 1.0, 1.6, 2.2, 0.08, 1.5, { noShadow: true });
      sp.rotation.z = -0.5;
      cyl(g, mShipDark, 0.05, 0.05, 2.6, -4.6, 1.3, -2.6, 8);
      S._isruBeacon = bx(g, MARS.matBasic(null, { color: 0x6cff9e }), -4.6, 2.68, -2.6, 0.12, 0.12, 0.12, { noShadow: true });
    })();

    /* ================= 在轨设施(天空,材质 fog:false 保清晰) ================= */
    var mSkySteel = new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.85, roughness: 0.35, fog: false });
    var mSkyDark = new THREE.MeshStandardMaterial({ color: 0x2c3038, metalness: 0.7, roughness: 0.5, fog: false });
    var mSkyPanel = new THREE.MeshStandardMaterial({ color: 0x2a4a8a, metalness: 0.6, roughness: 0.3, emissive: 0x0a1e4a, emissiveIntensity: 0.5, fog: false });
    var mSkyTank = new THREE.MeshStandardMaterial({ color: 0xe9e7e1, metalness: 0.4, roughness: 0.4, fog: false });

    /* ---- 火星轨道空间站 ----
     * 真实轨道:低火星轨道 300 km、轨道速度 3.41 km/s、周期约
     * 113 分钟。本站的常态形象是绕火星球运行的一颗亮点(见下方
     * buildOrbitPoint,像从地面看国际空间站过境);这座精细模型
     * 只在导览特写(集结于 DEPOT 示意)与太空视角(钉在亮点的实
     * 时轨道位置上)时出现,常态隐藏(与金星站「晨星」同一套做
     * 法),不再杵在基地旁边的低空。DEPOT 是特写集结位置,不是
     * 空间站的真实位置。 */
    var DEPOT = new THREE.Vector3(95, 78, -105);
    var depot = new THREE.Group();
    depot.position.copy(DEPOT);
    depot.visible = false;   // 常态隐藏;S.update 按 MARS.depotShow / MARS.depotCloseup 同步
    scene.add(depot);
    var depotBoom;
    (function buildDepot() {
      var LBL = '🛰️ 火星轨道空间站';
      var core = cyl(depot, mSkySteel, 1.15, 1.15, 10, 0, 0, 0, 16);
      core.rotation.z = Math.PI / 2;
      tag(core, 'depot', LBL);
      var hub = new THREE.Mesh(new THREE.SphereGeometry(1.5, 18, 12), mSkySteel);
      hub.castShadow = false;
      depot.add(tag(hub, 'depot', LBL));
      [-3.4, -1.2, 1.2, 3.4].forEach(function (tx2) {
        var tk = new THREE.Mesh(new THREE.SphereGeometry(1.55, 16, 12), mSkyTank);
        tk.position.set(tx2, -2.0, 0);
        depot.add(tag(tk, 'depot', LBL));
        strut(depot, new THREE.Vector3(tx2, -0.6, 0), new THREE.Vector3(tx2, -1.2, 0), 0.09, mSkyDark);
      });
      /* 太阳能翼阵:每侧双联板 + 长桁架(原单板扩建) */
      [-1, 1].forEach(function (sd) {
        bx(depot, mSkyDark, sd * 8.6, 0, 0, 6.4, 0.18, 0.18, { noShadow: true });
        [6.4, 10.6].forEach(function (wx) {
          var wing = bx(depot, mSkyPanel, sd * wx, 0, 0, 2.7, 0.08, 7.6, { noShadow: true });
          tag(wing, 'depot', '🛰️ 火星轨道空间站 · 太阳能翼阵');
        });
      });
      /* 对接口 ×2:−X 端给金星货船(靠泊加注),+X 端给星舰乘员往返 */
      var port = cyl(depot, mSkyDark, 0.5, 0.88, 1.0, -5.7, 0, 0, 14);
      port.rotation.z = Math.PI / 2;
      tag(port, 'depot', '🛰️ 火星轨道空间站 · 货船对接口');
      var port2 = cyl(depot, mSkyDark, 0.88, 0.5, 1.0, 5.7, 0, 0, 14);
      port2.rotation.z = Math.PI / 2;
      tag(port2, 'depot', '🛰️ 火星轨道空间站 · 星舰对接口');
      var dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 20), mSkySteel);
      dockRing.position.set(6.25, 0, 0);
      dockRing.rotation.y = Math.PI / 2;
      depot.add(tag(dockRing, 'depot', '🛰️ 火星轨道空间站 · 星舰对接口'));
      /* 居住舱:+Z 横舱,舷窗一排(常驻乘员 6 人) */
      var hab = cyl(depot, mSkySteel, 1.05, 1.05, 5.2, 1.9, 0, 2.6, 16);
      hab.rotation.x = Math.PI / 2;
      tag(hab, 'depot', '🛰️ 火星轨道空间站 · 居住舱');
      var habCap = new THREE.Mesh(new THREE.SphereGeometry(1.05, 16, 10), mSkySteel);
      habCap.position.set(1.9, 0, 5.2); habCap.scale.z = 0.55; habCap.castShadow = false;
      depot.add(tag(habCap, 'depot', '🛰️ 火星轨道空间站 · 居住舱'));
      for (var wi = 0; wi < 4; wi++) {
        bx(depot, MARS.matBasic(null, { color: 0xffe9a8, fog: false }), 1.9 + (wi - 1.5) * 0.42, 0.92, 2.6 + (wi % 2 ? 0.9 : -0.9), 0.26, 0.2, 0.1, { noShadow: true });
      }
      /* 实验舱:−Z 横舱 + 穹顶观察窗 + 舱外实验托盘 */
      var lab = cyl(depot, mSkySteel, 0.95, 0.95, 4.6, -1.9, 0, -2.3, 16);
      lab.rotation.x = Math.PI / 2;
      tag(lab, 'depot', '🛰️ 火星轨道空间站 · 实验舱');
      var cupola = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x9fd0ff, metalness: 0.2, roughness: 0.12, transparent: true, opacity: 0.75, fog: false }));
      cupola.position.set(-1.9, 0.85, -3.4);
      depot.add(tag(cupola, 'depot', '🛰️ 火星轨道空间站 · 实验舱观察窗'));
      bx(depot, mSkyDark, -1.9, -1.15, -4.2, 1.7, 0.14, 1.1, { noShadow: true });   // 舱外实验托盘
      /* 通信天线:顶部桅杆 + 抛物面高增益天线(对地深空链路)+ 全向杆 */
      cyl(depot, mSkyDark, 0.07, 0.07, 1.7, 0, 2.2, 0, 8);
      var dish = new THREE.Mesh(new THREE.SphereGeometry(1.05, 18, 8, 0, Math.PI * 2, 0, Math.PI * 0.34),
        new THREE.MeshStandardMaterial({ color: 0xe8eaee, metalness: 0.6, roughness: 0.35, side: THREE.DoubleSide, fog: false }));
      dish.position.set(0, 3.35, 0);
      dish.rotation.x = Math.PI;   // 碗口朝上(对地球方向示意)
      depot.add(tag(dish, 'depot', '🛰️ 火星轨道空间站 · 通信天线'));
      strut(depot, new THREE.Vector3(0, 3.0, 0), new THREE.Vector3(0, 3.75, 0), 0.03, mSkyDark);
      cyl(depot, mSkyDark, 0.025, 0.025, 1.3, 0.8, 1.9, 0.8, 6);
      depotBoom = new THREE.Group();
      depotBoom.position.set(-5.2, 1.25, 0);
      depot.add(depotBoom);
      bx(depotBoom, mSkyDark, -1.35, 0, 0, 2.7, 0.16, 0.16, { noShadow: true });
      var bl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffb03a, fog: false }));
      bl.position.set(-2.7, 0, 0);
      depotBoom.add(bl);
      S._depotBoom = depotBoom;
      [[-5.2, 0xff4433], [5.2, 0x51ff8a]].forEach(function (lp) {
        var nav = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8),
          new THREE.MeshBasicMaterial({ color: lp[1], fog: false }));
        nav.position.set(lp[0], 1.35, 0);
        depot.add(nav);
      });
      S._depotLight = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      S._depotLight.position.set(0, 1.8, 0);
      depot.add(S._depotLight);
    })();

    /* ---- 空间站轨道亮点(常态形象)----
     * 真实低火星轨道 300 km 按场景比例换算:火星球(mars.js 的
     * marsBall,球心 (0,-1530,-900)、半径 1900)对应火星真实半径
     * 3389.5 km,轨道半径 = (3389.5+300)/3389.5×1900 ≈ 2068。
     * 轨道面取「过球心且朝向基地」的基底:圆周最近点在基地上方
     * 约 253 m 处过境(亮点过顶);周期 113 分钟,按真实火星时间
     * (MARS.mt 的 simMs)推进,与火卫一星历同一套做法。视觉 =
     * 白色亮核 + 加色光晕(比星点更亮更大,和新版全天球星空区分),
     * 外加一条极淡的轨道圈,入轨段 / 太空视角向下看时能认出轨道。
     * 亮点可点击:透明热区球(半径 16)挂 station='depot',点它
     * 直达特写(ui.js)+ 打开空间站卡片。 */
    var ORB_C = new THREE.Vector3(0, -1530, -900);            // 火星球球心(与 mars.js marsBall 一致)
    var ORB_R = 2068;                                          // 300 km 轨道半径(场景比例)
    var ORB_PERIOD = 113 * 60;                                 // 周期 113 分钟(模拟秒)
    var ORB_PHASE = 0.9;
    var ORB_E1 = new THREE.Vector3(0, 1530, 900).normalize();  // 球心 → 基地方向(最近过境点方向)
    var ORB_E2 = new THREE.Vector3(0, ORB_E1.z, -ORB_E1.y);    // 与 E1 正交的轨道面内基底
    var orbPoint = new THREE.Group();
    scene.add(orbPoint);
    var orbHaloMat, orbCore, orbHalo;
    (function buildOrbitPoint() {
      var cv = document.createElement('canvas'); cv.width = cv.height = 64;
      var cx2 = cv.getContext('2d');
      var gr = cx2.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.25, 'rgba(210,230,255,0.55)');
      gr.addColorStop(1, 'rgba(180,210,255,0)');
      cx2.fillStyle = gr; cx2.fillRect(0, 0, 64, 64);
      var tx = new THREE.CanvasTexture(cv);
      var core = new THREE.Sprite(new THREE.SpriteMaterial({
        map: tx, color: 0xffffff, fog: false, depthWrite: false, transparent: true
      }));
      core.scale.set(5, 5, 1);
      core.raycast = function () { };
      orbPoint.add(core);
      orbCore = core;
      orbHaloMat = new THREE.SpriteMaterial({
        map: tx, color: 0xbfd9ff, fog: false, depthWrite: false, transparent: true,
        opacity: 0.5, blending: THREE.AdditiveBlending
      });
      var halo = new THREE.Sprite(orbHaloMat);
      halo.scale.set(15, 15, 1);
      halo.raycast = function () { };
      orbPoint.add(halo);
      orbHalo = halo;
      /* 点击热区:透明球,只负责被点中,不渲染任何像素 */
      var hit = new THREE.Mesh(new THREE.SphereGeometry(16, 10, 8),
        new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, fog: false }));
      hit.userData.station = 'depot';
      hit.userData.label = '🛰️ 火星轨道空间站 · 轨道亮点(300 km)';
      hit.userData.orbitPoint = true;
      orbPoint.add(hit);
      /* 轨道圈:极淡的整圈线,帮眼睛在深空里认出轨道走向 */
      var pts = [];
      for (var i = 0; i <= 128; i++) {
        var a = i / 128 * Math.PI * 2;
        pts.push(new THREE.Vector3(
          ORB_C.x + (ORB_E1.x * Math.cos(a) + ORB_E2.x * Math.sin(a)) * ORB_R,
          ORB_C.y + (ORB_E1.y * Math.cos(a) + ORB_E2.y * Math.sin(a)) * ORB_R,
          ORB_C.z + (ORB_E1.z * Math.cos(a) + ORB_E2.z * Math.sin(a)) * ORB_R
        ));
      }
      var ring = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x7fa8d8, transparent: true, opacity: 0.16, fog: false, depthWrite: false })
      );
      ring.raycast = function () { };
      scene.add(ring);
    })();
    function orbPosAt(simMs, out) {
      var a = ORB_PHASE + (simMs / 1000 / ORB_PERIOD) * Math.PI * 2;
      return out.copy(ORB_C)
        .addScaledVector(ORB_E1, Math.cos(a) * ORB_R)
        .addScaledVector(ORB_E2, Math.sin(a) * ORB_R);
    }
    orbPosAt((MARS.mt && MARS.mt.state) ? MARS.mt.state.simMs : 0, orbPoint.position);
    MARS.depotOrbitPos = orbPoint.position;   // 实时位置引用(货船锚点 / 调试探针用)

    /* ---- 金星 + 轨道空间站「晨星」 ----
     * 真实尺度:金星距火星约 1.2–3.35 亿 km(会合周期 ~334 天),
     * 直径 12,104 km 在火星看也只有 ~0.002°–0.006° 视角 —— 肉眼
     * 只是一颗很亮的星点;晨星站在低金星轨道(表面上空数百 km),
     * 从火星地面根本看不见。因此:
     *   · 天幕层只放一颗小亮点(远距离小球 + 微光晕,常驻可见);
     *   · 空间站整组默认隐藏,只在导览「金星轨道空间站」特写镜头
     *     里显示(MARS.venusCloseup,由 main.js 的 goTo 切换);
     *   · 特写里另有一颗大金星球铺在站体下方当背景 —— 那正是
     *     低金星轨道上回头看金星本体的真实观感。 */
    var VENUS = new THREE.Vector3(-430, 250, -530);
    var VST = new THREE.Vector3(-150, 92, -185);
    var venusMesh, venusBallCU, vStation, vRing;
    (function buildVenus() {
      var cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
      var x = cv.getContext('2d');
      var bands = ['#e8d3a2', '#dfc48d', '#e2cc97', '#d4b678', '#e6d09c', '#dbbd80', '#e0c88f'];
      for (var i = 0; i < bands.length; i++) {
        x.fillStyle = bands[i];
        x.fillRect(0, i * 256 / bands.length, 512, 256 / bands.length + 2);
      }
      x.globalAlpha = 0.16; x.fillStyle = '#fff4d6';
      for (var s2 = 0; s2 < 26; s2++) {
        x.beginPath();
        x.ellipse(rng() * 512, rng() * 256, 40 + rng() * 90, 5 + rng() * 9, 0.2, 0, Math.PI * 2);
        x.fill();
      }
      var tx = new THREE.CanvasTexture(cv);
      tx.colorSpace = THREE.SRGBColorSpace;
      /* 天幕亮点:距基地 ~730(本站单位),半径 1.7 → 视角约 0.27°,
       * 加一层微光晕,读起来就是一颗特别亮的星 */
      venusMesh = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12),
        new THREE.MeshBasicMaterial({ color: 0xfff0bc, fog: false }));
      venusMesh.position.copy(VENUS);
      venusMesh.raycast = function () { };
      scene.add(venusMesh);
      var haloCv = document.createElement('canvas'); haloCv.width = haloCv.height = 64;
      var hx = haloCv.getContext('2d');
      var hg = hx.createRadialGradient(32, 32, 2, 32, 32, 32);
      hg.addColorStop(0, 'rgba(255,240,190,0.85)');
      hg.addColorStop(0.35, 'rgba(255,230,160,0.28)');
      hg.addColorStop(1, 'rgba(255,230,160,0)');
      hx.fillStyle = hg; hx.fillRect(0, 0, 64, 64);
      var haloTx = new THREE.CanvasTexture(haloCv);
      var halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: haloTx, transparent: true, depthWrite: false, fog: false,
        blending: THREE.AdditiveBlending
      }));
      halo.scale.setScalar(11);
      halo.position.copy(VENUS);
      halo.raycast = function () { };
      scene.add(halo);
      /* 特写专用大金星球:只随空间站一起在特写镜头里出现 */
      venusBallCU = new THREE.Mesh(new THREE.SphereGeometry(58, 36, 24),
        new THREE.MeshStandardMaterial({
          map: tx, roughness: 1, metalness: 0, fog: false,
          emissive: 0x2a1f0d, emissiveMap: tx, emissiveIntensity: 0.9
        }));
      venusBallCU.position.set(VST.x - 72, VST.y - 62, VST.z - 70);
      venusBallCU.raycast = function () { };
      venusBallCU.visible = false;
      scene.add(venusBallCU);

      vStation = new THREE.Group();
      vStation.position.copy(VST);
      vStation.visible = false;   // 地面视角不可见,只在导览特写里显示
      scene.add(vStation);
      vStation.lookAt(DEPOT);   // +Z 对接口朝向火星来向
      var hubC = cyl(vStation, mSkySteel, 1.05, 1.05, 3.4, 0, 0, 0, 14);
      hubC.rotation.x = Math.PI / 2;
      tag(hubC, 'venus', '🪐 金星轨道空间站 · 晨星');
      var dock = cyl(vStation, mSkyDark, 0.45, 0.82, 1.1, 0, 0, 3.4, 14);
      dock.rotation.x = Math.PI / 2;
      tag(dock, 'venus', '🪐 金星轨道空间站 · 晨星');
      vRing = new THREE.Group();
      vStation.add(vRing);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(5.5, 0.55, 12, 38), mSkySteel);
      ring.castShadow = false;
      vRing.add(tag(ring, 'venus', '🪐 金星轨道空间站 · 晨星'));
      for (var sp2 = 0; sp2 < 4; sp2++) {
        var spoke = bx(vRing, mSkyDark, 0, 0, 0, 0.3, 10.4, 0.3, { noShadow: true });
        spoke.rotation.z = sp2 * Math.PI / 4;
      }
      [-7.6, 7.6].forEach(function (wx) {
        bx(vStation, mSkyDark, wx, 0, -1.5, 1.6, 0.16, 0.16, { noShadow: true });
        var wing = bx(vStation, mSkyPanel, wx, 0, -1.5, 3.0, 0.08, 8.4, { noShadow: true });
        tag(wing, 'venus', '🪐 金星轨道空间站 · 晨星');
      });
      S._vLight = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8),
        new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }));
      S._vLight.position.set(0, 0, -2.4);
      vStation.add(S._vLight);
    })();

    /* ================= 金星货船(星舰货运版) ================= */
    var cship = buildShipUnit(1.15, 4.2, 2.6);
    cship.scale.setScalar(1.35);
    cship.traverse(function (o) {
      if (o.isMesh) {
        o.userData.station = 'cargoship';
        o.userData.label = '🚀 金星货船 · 星舰货运版';
        var ms = Array.isArray(o.material) ? o.material : [o.material];
        ms.forEach(function (mm) { if (mm && mm.fog !== false) { mm = mm.clone(); mm.fog = false; o.material = mm; } });
      }
    });
    scene.add(cship);
    /* 货舱滑门(侧面,转运时上滑开启) */
    var bayDoor = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 0.07), mSkyDark);
    bayDoor.position.set(0, 2.3, 1.16);
    cship.add(bayDoor);
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x9fd0ff, transparent: true, opacity: 0, fog: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    var glow = new THREE.Mesh(new THREE.ConeGeometry(0.95, 3.0, 16, 1, true), glowMat);
    glow.position.y = -1.85;
    glow.raycast = function () { };
    cship.add(glow);
    /* 集装箱(场景级,转运时在船↔站之间滑移) */
    var container = new THREE.Group();
    var cbox = bx(container, new THREE.MeshStandardMaterial({ color: 0xd8722c, metalness: 0.4, roughness: 0.55, fog: false }), 0, 0, 0, 2.0, 1.05, 1.05);
    tag(cbox, 'cargoship', '🚀 金星货船 · 货运集装箱');
    bx(container, mSkyDark, 0, 0.56, 0, 2.04, 0.07, 1.09, { noShadow: true });
    bx(container, mSkyDark, 0, -0.56, 0, 2.04, 0.07, 1.09, { noShadow: true });
    scene.add(container);

    var UP = new THREE.Vector3(0, 1, 0);
    var vDir = DEPOT.clone().sub(VST).normalize();            // 晨星站 → 火星轨道空间站方向
    /* 火星端锚点不再钉在旧固定位置:靠泊/出航点以轨道亮点的实时
     * 位置为基准(见 S.update 每帧刷新),货船与空间站本尊交会 */
    var P = {
      depotDock: orbPoint.position.clone().addScaledVector(vDir, -11).add(new THREE.Vector3(0, -0.5, 0)),
      depotOut: orbPoint.position.clone().addScaledVector(vDir, -24).add(new THREE.Vector3(0, 8, 0)),
      venApproach: VST.clone().addScaledVector(vDir, 17).add(new THREE.Vector3(0, 3, 0)),
      venDock: VST.clone().addScaledVector(vDir, 11.2)
    };
    var P1 = P.depotOut.clone().add(P.venApproach).multiplyScalar(0.5).add(new THREE.Vector3(0, 72, 0));
    var F = { state: 'fuel', t: 0, doorK: 0, thrust: 0 };
    var _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion();
    function bezier(out, a, b, c, u) {
      var w0 = (1 - u) * (1 - u), w1 = 2 * (1 - u) * u, w2 = u * u;
      out.set(a.x * w0 + b.x * w1 + c.x * w2, a.y * w0 + b.y * w1 + c.y * w2, a.z * w0 + b.z * w1 + c.z * w2);
      return out;
    }
    function bezierTan(out, a, b, c, u) {
      out.set(0, 0, 0)
        .addScaledVector(_v2.copy(b).sub(a), 2 * (1 - u))
        .addScaledVector(_v2.copy(c).sub(b), 2 * u);
      return out;
    }
    function ease(u) { return u * u * (3 - 2 * u); }
    function aim(dir, dt, rate) {
      _q.setFromUnitVectors(UP, _v1.copy(dir).normalize());
      cship.quaternion.slerp(_q, Math.min(1, dt * rate));
    }
    function setShip(state, dur) { F.state = state; F.t = 0; F.dur = dur; MARS.starshipState.ship = state; }
    cship.position.copy(P.depotDock);

    /* ================= 帧更新 ================= */
    var tt = 0;
    S.update = function (dt, t) {
      tt += dt;
      /* Mechazilla:平时升降车缓行 + 筷子臂周期开合;
       * 开场捕获回收期间(MARS.landingCapture)改由 landing.js
       * 直接驱动:armOpen 1=全张开待命 / 0=合拢夹紧,
       * carriageY = 升降车本地高度(对准舰体捕获点) */
      if (tower1.carriage) {
        var capDrive = MARS.landingCapture;
        if (capDrive && capDrive.active) {
          tower1.carriage.position.y = capDrive.carriageY;
          /* 开合角:0.078 = 合拢夹紧(变换验算:夹头垫面与捕获点
           * 侧面贴合,纵向对位误差≈0),+0.324 = 全张开待命(夹头
           * 距舰心 4.1 m,舰体带捕获点从中滑入绰绰有余)。
           * 符号注意:臂沿 -z 伸出,左臂(负 x)要外张必须转正角 ——
           * 旧代码符号写反,"张开"时两臂尖端反而交叉成剪刀。 */
          var cOpen = 0.078 + capDrive.armOpen * 0.324;
          tower1.armL.rotation.y = cOpen;
          tower1.armR.rotation.y = -cOpen;
        } else {
          /* 待机:升降车低位停放 + 筷子臂张开(真实塔在两次捕获
           * 之间就是这个姿态),且新臂展 8.8 在低位张开时不会碰
           * 到台座上的船;姿态切换平滑过渡,不瞬跳。 */
          var parkY = 7 + Math.sin(tt * 0.11) * 1.2;
          var parkOpen = 0.30 + Math.sin(tt * 0.23) * 0.04;
          var pk = Math.min(1, dt * 0.6);
          tower1.carriage.position.y += (parkY - tower1.carriage.position.y) * pk;
          var curOpen = tower1.armL.rotation.y;
          var nOpen = curOpen + (parkOpen - curOpen) * pk;
          tower1.armL.rotation.y = nOpen;
          tower1.armR.rotation.y = -nOpen;
        }
      }
      /* 信标/状态灯闪烁 */
      if (S._beacons) S._beacons.forEach(function (b, bi) { b.visible = ((tt * 0.9 + bi * 0.4) % 1.5) < 0.95; });
      if (S._isruLight) S._isruLight.visible = (tt % 1.3) < 0.9;
      if (S._isruBeacon) S._isruBeacon.visible = (tt % 1.8) < 1.1;
      if (S._depotLight) S._depotLight.visible = (tt % 1.4) < 0.8;
      if (S._vLight) S._vLight.visible = ((tt + 0.6) % 1.4) < 0.8;
      /* 空间站轨道亮点:按真实火星时间沿 300 km 轨道运行(周期
       * 113 分钟,不走视锥活动门 —— 它在天上任何视角都该在动) */
      orbPosAt((MARS.mt && MARS.mt.state) ? MARS.mt.state.simMs : tt * 1000, orbPoint.position);
      if (orbHaloMat) orbHaloMat.opacity = 0.46 + Math.sin(tt * 2.4) * 0.10;
      /* 太空上升/环绕时站体模型在亮点位置现身:亮核与光晕让位,
         免得站体中心再叠一团光;离开太空视角即恢复常态亮点 */
      var ptOn = !MARS.depotShow;
      if (orbCore && orbCore.visible !== ptOn) orbCore.visible = ptOn;
      if (orbHalo && orbHalo.visible !== ptOn) orbHalo.visible = ptOn;
      /* 精细站体可见性:只在导览特写(MARS.depotCloseup)或太空
       * 上升/抵达(MARS.depotShow)时出现,其余时间隐藏 */
      var dShow = !!(MARS.depotShow || MARS.depotCloseup);
      if (depot.visible !== dShow) depot.visible = dShow;
      if (MARS.depotShow) {
        /* 太空视角:站体钉在轨道亮点的实时位置,随它一起在轨运
           行;DEPOT 低空集结位只属于导览特写,不再是站体常驻点 */
        depot.position.copy(orbPoint.position);
        depot.rotation.y += dt * 0.03;
      } else if (!MARS.actorGate || MARS.actorGate('depot', depot.position, 12, 80) || MARS.venusCloseup || dShow) {
        /* 特写集结位慢旋/浮动(视锥活动门:视野外 / 80 m 外冻结;
         * 特写豁免,免得飞过去时站体是停的)。整位写回 DEPOT,
         * 免得太空视角结束后站体还留在轨道坐标上 */
        depot.rotation.y += dt * 0.03;
        depot.position.set(DEPOT.x, DEPOT.y + Math.sin(tt * 0.24) * 0.6, DEPOT.z);
      }
      if (venusMesh) venusMesh.rotation.y += dt * 0.004;
      if (venusBallCU) venusBallCU.rotation.y += dt * 0.004;
      /* 晨星站 + 特写金星球:只在导览特写(MARS.venusCloseup)里可见 */
      var vcu = !!MARS.venusCloseup;
      if (vStation && vStation.visible !== vcu) vStation.visible = vcu;
      if (venusBallCU && venusBallCU.visible !== vcu) venusBallCU.visible = vcu;
      MARS.starshipState.venusCU = vcu;
      if (vRing) vRing.rotation.z += dt * 0.05;
      if (S._depotBoom) S._depotBoom.rotation.z = F.state === 'fuel'
        ? -0.42 + Math.sin(tt * 2) * 0.04 : 0.25;

      /* ---------- 货船航线状态机(视锥活动门:货船在视野外 /
       * 80 m 外时整段冻结,回视野从冻结处续飞;金星特写豁免) ---------- */
      if (F.state === 'fuel') {
        /* 靠泊中不冻结位置:货船每帧粘在亮点旁与空间站编队飞行,
         * 免得视锥门关着时它被留在旧锚点、和亮点分家 */
        P.depotDock.copy(orbPoint.position).addScaledVector(vDir, -11); P.depotDock.y -= 0.5;
        cship.position.copy(P.depotDock);
      }
      var fGate = !MARS.actorGate || MARS.actorGate('cship', cship.position, 6, 80) || !!MARS.venusCloseup;
      if (fGate) {
      /* 火星端锚点跟随轨道亮点:靠泊中的货船与亮点同速同向飞行
       * (编队交会),出发/返回的贝塞尔端点也随之平滑漂移 */
      P.depotDock.copy(orbPoint.position).addScaledVector(vDir, -11); P.depotDock.y -= 0.5;
      P.depotOut.copy(orbPoint.position).addScaledVector(vDir, -24); P.depotOut.y += 8;
      P1.copy(P.depotOut).add(P.venApproach).multiplyScalar(0.5); P1.y += 72;
      F.t += dt;
      var thrustTgt = 0.04;
      switch (F.state) {
        case 'fuel':
          cship.position.copy(P.depotDock);
          aim(UP, dt, 2);
          if (F.t > 12) setShip('depart', 6);
          break;
        case 'depart': {
          var k = ease(Math.min(1, F.t / F.dur));
          cship.position.lerpVectors(P.depotDock, P.depotOut, k);
          bezierTan(_v1, P.depotOut, P1, P.venApproach, 0);
          aim(_v1, dt, 1.6);
          thrustTgt = 0.5;
          if (F.t >= F.dur) setShip('transit', 44);
          break;
        }
        case 'transit': {
          var u = ease(Math.min(1, F.t / F.dur));
          bezier(cship.position, P.depotOut, P1, P.venApproach, u);
          bezierTan(_v1, P.depotOut, P1, P.venApproach, u);
          aim(_v1, dt, 2.2);
          cship.rotateY(Math.sin(tt * 0.3) * 0.0015);
          thrustTgt = 0.9;
          if (F.t >= F.dur) setShip('approach', 7);
          break;
        }
        case 'approach': {
          var k2 = ease(Math.min(1, F.t / F.dur));
          cship.position.lerpVectors(P.venApproach, P.venDock, k2);
          aim(_v1.copy(vDir).multiplyScalar(-1), dt, 2);
          thrustTgt = 0.4;
          if (F.t >= F.dur) setShip('transfer', 16);
          break;
        }
        case 'transfer':
          cship.position.copy(P.venDock);
          aim(_v1.copy(vDir).multiplyScalar(-1), dt, 2);
          if (F.t >= F.dur) setShip('departV', 6);
          break;
        case 'departV': {
          var k3 = ease(Math.min(1, F.t / F.dur));
          cship.position.lerpVectors(P.venDock, P.venApproach, k3);
          aim(_v1.copy(vDir), dt, 1.8);
          thrustTgt = 0.5;
          if (F.t >= F.dur) setShip('transitB', 44);
          break;
        }
        case 'transitB': {
          var u2 = ease(Math.min(1, F.t / F.dur));
          bezier(cship.position, P.venApproach, P1, P.depotOut, u2);
          bezierTan(_v1, P.venApproach, P1, P.depotOut, u2);
          aim(_v1, dt, 2.2);
          thrustTgt = 0.9;
          if (F.t >= F.dur) setShip('approachD', 7);
          break;
        }
        case 'approachD': {
          var k4 = ease(Math.min(1, F.t / F.dur));
          cship.position.lerpVectors(P.depotOut, P.depotDock, k4);
          aim(UP, dt, 1.4);
          thrustTgt = 0.4;
          if (F.t >= F.dur) { MARS.starshipState.cycle++; setShip('fuel', 12); }
          break;
        }
        default: setShip('fuel', 12);
      }
      F.thrust += (thrustTgt - F.thrust) * Math.min(1, dt * 3);
      glowMat.opacity = F.thrust * (0.75 + Math.sin(tt * 31) * 0.12);
      glow.scale.set(1, 0.7 + F.thrust * 0.9, 1);
      /* 货舱门 + 集装箱转运(仅 transfer 阶段) */
      var doorTgt = 0;
      if (F.state === 'transfer') doorTgt = (F.t > 1 && F.t < 15) ? 1 : 0;
      F.doorK += (doorTgt - F.doorK) * Math.min(1, dt * 2.2);
      bayDoor.position.y = 2.3 + F.doorK * 1.45;
      var bayW = cship.localToWorld(new THREE.Vector3(0, 0.9, 1.55));
      if (F.state === 'transfer' && F.t > 3 && F.t < 15) {
        var recvW = vStation.localToWorld(new THREE.Vector3(0, 0, 5.2));
        var ck;
        if (F.t < 9) ck = ease((F.t - 3) / 6);
        else if (F.t < 10.5) ck = 1;
        else ck = 1 - ease((F.t - 10.5) / 4.5);
        container.position.lerpVectors(bayW, recvW, ck);
        container.quaternion.slerpQuaternions(cship.quaternion, vStation.quaternion, ck);
      } else {
        container.position.copy(bayW);
        container.quaternion.copy(cship.quaternion);
      }
      }
    };

    return S;
  };

  /* ============================================================
   * 开场着陆星舰(landing.js 专用,接口与旧龙飞船对齐):
   *   本次飞来的只有船(上面级)—— 直接由 buildShipUnit 造,与
   *   主着陆场台座上停的那艘同一份定义(同尺寸 R1.9 / 筒体
   *   8.4 / 鼻锥 4.8、同材质、同捕获点),飞行 / 降落 / 停放三
   *   态外形完全一致,移交时互换无缝。它的一级助推器是早先一
   *   次返回时回收的,立在主着陆场西侧的助推器回收架上,不参
   *   与本次着陆。本函数只另加着陆专用件:锚在船底的猛禽尾焰
   *   (羽流 + 马赫环 + 火焰光)与罩住船体的等离子再入壳。筷
   *   子捕获不用着陆腿:旧版多写的尾裙 + 6 条着陆腿已整体删除。
   *   接口:group / setFlames / setPlasma / setLegs(空操作) /
   *   plasma / plasmaCore —— landing.js 按此驱动轨道 / 再入 /
   *   反推着陆。group 原点在船底发动机平面,鼻朝 +Y。
   * ============================================================ */
  MARS.buildLandingShip = function () {
    var group = new THREE.Group();
    var ship = { group: group };
    group.add(buildShipUnit(1.9, 8.4, 4.8));

    /* ---------- 猛禽反推羽流(锚定喷口平面,只向下生长) ----------
     * 旧版是两根以中点为原点的实心锥:半推力时整团火焰缩到
     * 喷口下方悬空、边缘是硬剪影,看着像塑料。真猛禽甲烷羽流
     * 的标志:根部贴喷口、近乎透明的淡蓝羽流在稀薄大气里边
     * 降边扩散渐隐;亮核里有一串激波钻石(马赫环);闪烁是细碎
     * 的湍流抖动而非整团缩放。几何原点一律挪到喷口平面
     * (y≈-0.3),scale.y 只向下伸长,任何推力下根部都贴着喷管。 */
    function plumeTexture() {
      var cv = document.createElement('canvas'); cv.width = 4; cv.height = 256;
      var cx = cv.getContext('2d');
      var gr = cx.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0.00, 'rgba(196,226,255,0.95)');
      gr.addColorStop(0.16, 'rgba(140,190,255,0.55)');
      gr.addColorStop(0.52, 'rgba(96,150,255,0.20)');
      gr.addColorStop(1.00, 'rgba(70,120,255,0)');
      cx.fillStyle = gr; cx.fillRect(0, 0, 4, 256);
      return new THREE.CanvasTexture(cv);
    }
    var plumeGroup = new THREE.Group();
    plumeGroup.position.y = -0.30;
    plumeGroup.visible = false;
    group.add(plumeGroup);
    /* 外层扩散羽流:上细下宽的开口锥,渐变贴图让末端渐隐 */
    var plumeMat = new THREE.MeshBasicMaterial({
      map: plumeTexture(), transparent: true, opacity: 0.8,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false
    });
    var plumeGeo = new THREE.CylinderGeometry(0.55, 2.05, 7.2, 18, 1, true);
    plumeGeo.translate(0, -3.6, 0);
    var plume = new THREE.Mesh(plumeGeo, plumeMat);
    plume.raycast = function () { };
    plumeGroup.add(plume);
    /* 亮核:短而亮的白蓝锥,同样锚定喷口 */
    var coreMat = new THREE.MeshBasicMaterial({
      color: 0xeaf6ff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    var coreGeo = new THREE.CylinderGeometry(0.34, 0.85, 3.4, 14, 1, true);
    coreGeo.translate(0, -1.7, 0);
    var core = new THREE.Mesh(coreGeo, coreMat);
    core.raycast = function () { };
    plumeGroup.add(core);
    /* 马赫钻石:亮核内沿轴排开的激波节点,越往下越小越暗 */
    var diaMat = new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    });
    var diamonds = [];
    for (var di = 0; di < 5; di++) {
      var dia = new THREE.Mesh(new THREE.SphereGeometry(0.30 - di * 0.035, 10, 8), diaMat);
      dia.position.y = -0.55 - di * 0.52;
      dia.scale.y = 0.55;
      dia.raycast = function () { };
      plumeGroup.add(dia);
      diamonds.push(dia);
    }
    var flameLight = new THREE.PointLight(0xa9ccff, 0, 46, 1.6);
    flameLight.position.set(0, -2.4, 0);
    group.add(flameLight);
    ship.flames = [{ out: plume, in: core }];

    /* ---------- 等离子再入壳(罩住船体,总高 13.2 m) ---------- */
    var plasmaMat = new THREE.MeshBasicMaterial({
      color: 0xff8c3a, transparent: true, opacity: 0.75,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    var plasma = new THREE.Mesh(new THREE.ConeGeometry(3.6, 12, 14, 1, true), plasmaMat);
    plasma.position.y = 4.6;
    plasma.visible = false;
    group.add(plasma);
    var plasmaCore = new THREE.Mesh(
      new THREE.SphereGeometry(3.1, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xffd9a0, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false
      })
    );
    plasmaCore.position.y = 2.6;
    plasmaCore.scale.y = 1.7;
    plasmaCore.visible = false;
    group.add(plasmaCore);
    ship.plasma = plasma;
    ship.plasmaCore = plasmaCore;

    /* ================= 控制 API(与旧龙飞船同名,landing.js 驱动)================= */
    var _rngFlame = MARS.rng(777);
    /* 筷子捕获没有着陆腿:setLegs 保留为空操作,landing.js 里的
     * 调用照旧、调用后什么也不发生 */
    ship.setLegs = function () { };
    var _flameT = 0;
    ship.setFlames = function (power) {
      power = MARS.clamp(power, 0, 1);
      _flameT += 1 / 60;
      var on = power > 0.01;
      plumeGroup.visible = on;
      if (!on) { flameLight.intensity = 0; return; }
      /* 平滑闪烁:两条正弦叠成的细碎湍流抖动,不再每帧随机跳变 */
      var fl = 1 + Math.sin(_flameT * 43.0) * 0.045 + Math.sin(_flameT * 29.0 + 1.7) * 0.035;
      var wide = 0.55 + power * 0.55;
      plume.scale.set(wide, (0.35 + power * 0.85) * fl, wide);
      var coreK = (0.30 + power * 0.80) * fl;
      core.scale.set(0.70 + power * 0.45, coreK, 0.70 + power * 0.45);
      plumeMat.opacity = 0.35 + power * 0.50;
      coreMat.opacity = 0.55 + power * 0.40;
      diaMat.opacity = 0.30 + power * 0.65;
      for (var i = 0; i < diamonds.length; i++) {
        diamonds[i].visible = power > 0.22;   // 低推力下激波钻石消失
        diamonds[i].position.y = (-0.55 - i * 0.52) * (0.35 + power * 0.80);
      }
      flameLight.intensity = power * 50 * fl;
    };
    ship.setPlasma = function (strength) {
      strength = MARS.clamp(strength, 0, 1);
      plasma.visible = plasmaCore.visible = strength > 0.01;
      var j = 0.92 + _rngFlame() * 0.16;
      plasma.scale.set(1 + strength * 0.08, j, 1 + strength * 0.08);
      plasmaMat.opacity = strength * 0.8;
      plasmaCore.material.opacity = strength * 0.55;
      plasma.rotation.y += 0.12;
    };
    return ship;
  };
})();
