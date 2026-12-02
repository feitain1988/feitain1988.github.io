/* ============================================================
 * 火星基地 · base.js —— 室外设施层
 * 四穹顶集群之外的基地外场:
 *   · 老着陆场 (20, 30) —— 早期停机坪(八角平台+信标,历史着陆点) → base.padY
 *   · 深空通信站 (34, 17) —— 双轴跟踪抛物面天线 → station: comms
 *   · 制氧站 (22,-39.5) —— 固体氧化物电解制氧 + 储氧罐 → station: oxygen
 *   · 【能源区】(南带西段,后勤保障区)—— 发电/储能/变电集中布局:
 *       太阳能阵列 (-30,-51) / 储能阵列 (-5,-52) / 变电配电区 (-5,-64)
 *       核电源站 (−38/−30/−22, −65) —— 3×Kilopower,防护堤 + 警示区围护
 *     选址:生活区以南下风带,与最近穹顶(餐厅)保持 30 m 级安全距离;
 *     地下电缆(埋深 1.2 m)经变电站向全基地馈电,走向见 config.js
 *     的 MARS.GRID(能源屏馈线页 / 小地图电网图层共用同一数据源)
 *   · 旗杆 / 邮箱(mailbox) / 路灯 / 补给箱 / 地下管线标识
 * 坐标与 config.js 的 MARS.POI 保持一致
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildBase = function (scene) {
    var T = MARS.tex;
    var rng = MARS.rng(20261201);
    var group = new THREE.Group();
    scene.add(group);
    var base = { group: group };

    /* ---------- 材质 ---------- */
    var mMetal = MARS.matLambert(T.metal);
    var mMetalDark = MARS.matLambert(T.metalDark);
    var mHull = MARS.matLambert(T.hull);
    var mPlate = MARS.matLambert(T.plate);
    var mSolar = MARS.matLambert(T.solar);
    var mDish = MARS.matLambert(T.dish, { side: THREE.DoubleSide });
    var mCrate = MARS.matLambert(T.crate);
    var mBeacon = MARS.matBasic(null, { color: 0xff4433 });
    var mBeaconBlue = MARS.matBasic(null, { color: 0x55c8ff });
    var mGlowCyan = MARS.matBasic(null, { color: 0x9fe0ff });

    /* 金属骨架(与穹顶一致的科技感) */
    var mFrame = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.24, metalness: 0.92 });

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
      return obj;
    }
    function vox() { return MARS.vox.apply(null, arguments); }

    /* ============================================================
     * 1. 着陆场 (20, 30) —— 八角停机坪 + H 标线 + 信标灯
     * ============================================================ */
    var PAD_X = 20, PAD_Z = 30;
    (function buildPad() {
      var s = MARS.terrainHeight(PAD_X, PAD_Z);
      var g = new THREE.Group();
      g.position.set(PAD_X, s, PAD_Z);
      group.add(g);

      // 八角平台
      var deck = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.6, 0.3, 8), mPlate);
      deck.position.y = 0.15;
      deck.rotation.y = Math.PI / 8;
      deck.receiveShadow = true;
      g.add(deck);
      base.padY = s + 0.3;

      // 发光边环(嵌在平台面, 呼应穹顶灯带)
      var rim = new THREE.Mesh(new THREE.TorusGeometry(4.9, 0.05, 6, 48), mGlowCyan);
      rim.geometry.rotateX(Math.PI / 2);
      rim.position.y = 0.31;
      g.add(rim);

      // 烧蚀熏黑:早期飞船反推焰在平台外圈地表烧出的一圈焦痕(径向渐变贴地)
      var scorch = new THREE.Mesh(
        new THREE.CircleGeometry(8.4, 40),
        new THREE.MeshBasicMaterial({ map: T.scorch, transparent: true, depthWrite: false })
      );
      scorch.rotation.x = -Math.PI / 2;
      scorch.position.y = 0.06;
      scorch.renderOrder = 1;
      scorch.raycast = function () { };   // 纯视觉层
      g.add(scorch);

      // 中央 H 标线
      var bar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.04, 0.42), mGlowCyan);
      bar.position.y = 0.32;
      g.add(bar);
      [-1.05, 1.05].forEach(function (x) {
        var leg = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 2.0), mGlowCyan);
        leg.position.set(x, 0.32, 0);
        g.add(leg);
      });

      // 四角信标(闪烁)
      base._padBeacons = [];
      for (var i = 0; i < 4; i++) {
        var a = i * Math.PI / 2 + Math.PI / 4;
        var px = Math.cos(a) * 5.0, pz = Math.sin(a) * 5.0;
        var post = vox(mMetalDark, px, 0.3, pz, 0.22, 0.5, 0.22);
        g.add(post);
        var lamp = vox(mBeacon, px, 0.8, pz, 0.2, 0.2, 0.2, { castShadow: false });
        g.add(lamp);
        base._padBeacons.push({ m: lamp, off: i * 0.35 });
      }

      // 地锚缆桩 ×4(视觉细节)
      for (var k = 0; k < 4; k++) {
        var b = k * Math.PI / 2;
        var hook = vox(mMetal, Math.cos(b) * 6.4, 0, Math.sin(b) * 6.4, 0.4, 0.28, 0.4);
        hook.rotation.y = b;
        g.add(hook);
      }
    })();

    /* ============================================================
     * 2. 太阳能阵列 (-30,-51) —— 能源区发电区,双排追踪板 + 集中桁架
     *    双轴追日:base.update 依据真实太阳方位/高度驱动(panel.yaw + deck.tilt),
     *    夜间自动收纳放平。选址/朝向:杰泽罗纬度 18.4°N,阵列基线
     *    东西向展开、倾角基准按纬度角 18° 朝南(赤道向)优化年均采光,
     *    双轴跟踪在此基准上再实时对日。
     * ============================================================ */
    base._solar = [];
    (function buildSolar() {
      var sx = -30, sz = -51;
      var g = new THREE.Group();
      g.position.set(sx, MARS.terrainHeight(sx, sz), sz);
      group.add(g);

      // 桁架主梁
      var beam = vox(mMetal, 0, 0, 0, 9.2, 0.3, 0.5);
      tag(beam, 'solar', '⚡ 太阳能阵列 · 能源区');
      g.add(beam);
      [-4.2, 0, 4.2].forEach(function (o) {
        g.add(vox(mMetalDark, o, 0.3, 0, 0.36, 0.6, 0.6, { castShadow: false }));
      });

      // 6 块双排追日板(初始面向西南方正午太阳,随后交给追日逻辑)
      for (var i = 0; i < 3; i++) for (var j = 0; j < 2; j++) {
        var panel = new THREE.Group();
        panel.position.set((i - 1) * 3.1, 0.9, (j - 0.5) * 2.75);
        panel.add(vox(mMetal, 0, -0.1, 0.2, 0.14, 1.0, 0.14));   // 支柱
        var deck = new THREE.Group();
        deck.position.set(0, 0.80, -0.18);                        // 转轴 = 板面中心
        panel.add(deck);
        var plateMesh = vox(mSolar, 0, -0.05, 0, 2.7, 0.1, 2.0);   // 电池板
        tag(plateMesh, 'solar', '⚡ 太阳能阵列 · 能源区');
        deck.add(plateMesh);
        deck.add(vox(mHull, 0, -0.06, -0.02, 2.84, 0.08, 2.14, { castShadow: false })); // 框架
        /* 积灰膜:贴在板面上的一层斑驳尘膜(子物体随 deck 追日转动——
           板面角度变,尘膜受光跟着变,反光不再是均匀的"新板"感) */
        var dustTop = new THREE.Mesh(
          new THREE.PlaneGeometry(2.62, 1.92),
          new THREE.MeshLambertMaterial({ map: T.dustFilm, transparent: true, opacity: 0.9, depthWrite: false })
        );
        dustTop.rotation.x = -Math.PI / 2;
        dustTop.position.y = 0.056;   // 板体局部 y 跨 -0.05..+0.05,尘膜贴在上表面外 6mm
        dustTop.renderOrder = 2;
        dustTop.raycast = function () { };
        deck.add(dustTop);
        var edge = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.03, 0.05), mGlowCyan);
        edge.position.set(0, 0.48, -0.82);                       // 板缘微光
        deck.add(edge);
        panel.rotation.y = 0;                                    // 方位角
        deck.rotation.x = -0.55;                                 // 仰角(南倾)
        g.add(panel);
        base._solar.push({ panel: panel, deck: deck, yaw: 0 });
      }

      // 阵列配电箱(地下电缆在此汇入能源区变电站)
      var jbox = vox(mMetalDark, 5.4, 0, 1.4, 0.55, 0.85, 0.4);
      tag(jbox, 'solar', '⚡ 太阳能阵列 · 能源区');
      g.add(jbox);
      g.add(vox(MARS.matBasic(null, { color: 0x6cff9e }), 5.4, 0.85, 1.4, 0.12, 0.12, 0.12, { castShadow: false }));
    })();

    /* ============================================================
     * 3. 深空通信站 (34, 17) —— station: comms
     *    5.4m 抛物面天线,方位-俯仰双轴转台:中继轨道器过境时
     *    全程跟踪锁定(馈源亮灯 + 上行光束),无过境时直连地球,
     *    沙尘暴收拢朝天。链路状态导出 MARS.comm → 时钟面板。
     * ============================================================ */
    var ANT_X = 34, ANT_Z = 17;
    var antAz = null, antEl = null, antFeedMat = null;
    var antLampMats = [];
    var antCur = { az: 120, el: 32 };
    var antAim = { az: 120, el: 32 };   // 瞄准点(3° 死区更新,见 update)
    MARS.comm = { sat: 'MRO', mode: 'earth', strength: 0, tx: false, nextLtst: 0 };
    (function buildAntenna() {
      var g = new THREE.Group();
      g.position.set(ANT_X, MARS.terrainHeight(ANT_X, ANT_Z), ANT_Z);
      group.add(g);
      var LBL = '📡 深空通信天线 · 卫星通信站';
      var mConc = MARS.matLambert(null, { color: 0x9a938a, roughness: 0.95 });
      function cyl(mat, rt, rb, h, x, y, z, seg) {
        var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 14), mat);
        m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
        g.add(m); return m;
      }
      function strut(parent, a, b, r, mat) {
        var d = new THREE.Vector3().subVectors(b, a);
        var m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), 6), mat);
        m.position.copy(a).addScaledVector(d, 0.5);
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
        m.castShadow = true;
        parent.add(m); return m;
      }

      /* 八角基座台 + 混凝土墩 + 方位轴承座 */
      var pad = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.0, 0.35, 8), mPlate);
      pad.position.y = 0.175; pad.receiveShadow = true;
      g.add(tag(pad, 'comms', LBL));
      cyl(mConc, 0.95, 1.1, 0.5, 0, 0.6, 0, 16);
      var ped = vox(mMetalDark, 0, 0.85, 0, 1.25, 1.15, 1.25);
      g.add(tag(ped, 'comms', LBL));
      cyl(mFrame, 0.52, 0.52, 0.3, 0, 2.12, 0, 16);
      /* 爬梯(基座侧面) */
      [0.16, -0.16].forEach(function (dz) { g.add(vox(mMetal, 0.68, 0.4, dz, 0.05, 1.6, 0.05, { castShadow: false })); });
      for (var rg = 0; rg < 5; rg++) g.add(vox(mMetal, 0.68, 0.55 + rg * 0.32, 0, 0.04, 0.04, 0.36, { castShadow: false }));

      /* 方位转台 → 叉架 → 俯仰组 */
      antAz = new THREE.Group();
      antAz.position.y = 2.28;
      g.add(antAz);
      var turn = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.68, 0.16, 18), mFrame);
      turn.position.y = 0.08; turn.castShadow = true;
      antAz.add(tag(turn, 'comms', LBL));
      [-0.88, 0.88].forEach(function (ax) {
        var arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.55, 0.34), mFrame);
        arm.position.set(ax, 0.85, 0); arm.castShadow = true;
        antAz.add(tag(arm, 'comms', LBL));
      });
      var axle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.0, 10), mMetalDark);
      axle.rotation.z = Math.PI / 2;
      axle.position.y = 1.6;
      antAz.add(axle);
      /* 航空障碍灯(转台背顶,base.update 里闪烁) */
      var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), mBeacon);
      beacon.position.set(0, 1.78, -0.55);
      antAz.add(beacon);
      base._antBeacon = beacon;

      antEl = new THREE.Group();
      antEl.position.y = 1.6;
      antAz.add(antEl);
      /* 抛物面碟(车削曲面,口径 5.4m,焦距 2.6m,开口朝局部 +Z) */
      var pts = [];
      for (var pi = 0; pi <= 14; pi++) {
        var rr = pi / 14 * 2.7;
        pts.push(new THREE.Vector2(rr, rr * rr / (4 * 2.6)));
      }
      var dishFace = new THREE.Group();
      dishFace.rotation.x = Math.PI / 2;
      dishFace.position.z = -0.15;
      antEl.add(dishFace);
      var dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 30), mDish);
      dish.castShadow = true; dish.receiveShadow = true;
      dishFace.add(tag(dish, 'comms', LBL));
      var rim = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.045, 8, 44), mFrame);
      rim.position.z = 0.55;
      antEl.add(rim);
      var dring = new THREE.Mesh(new THREE.TorusGeometry(2.62, 0.022, 6, 44), mGlowCyan);
      dring.position.z = 0.55;
      antEl.add(dring);
      /* 碟背:轮毂 + 加强筋 + 配重 */
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.55, 14), mMetalDark);
      hub.rotation.x = Math.PI / 2; hub.position.z = -0.38; hub.castShadow = true;
      antEl.add(hub);
      [0, Math.PI / 2].forEach(function (a) {
        var rib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 4.6, 0.09), mMetal);
        rib.position.z = -0.28;
        rib.rotation.z = a;
        antEl.add(rib);
      });
      var counter = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.52, 0.42), mMetalDark);
      counter.position.set(0, -0.2, -0.78); counter.castShadow = true;
      antEl.add(counter);
      /* 馈源:四条支撑腿 + 馈源喇叭 + 副反射面 + 状态灯 */
      [[1.91, 1.91], [1.91, -1.91], [-1.91, 1.91], [-1.91, -1.91]].forEach(function (p) {
        strut(antEl, new THREE.Vector3(p[0], p[1], 0.52), new THREE.Vector3(0, 0, 1.80), 0.035, mMetal);
      });
      var feed = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.13, 0.34, 12), mFrame);
      feed.rotation.x = Math.PI / 2; feed.position.z = 1.82; feed.castShadow = true;
      antEl.add(tag(feed, 'comms', LBL));
      var sub = new THREE.Mesh(new THREE.CircleGeometry(0.30, 20), mDish);
      sub.position.z = 1.42; sub.rotation.y = Math.PI;
      antEl.add(sub);
      antFeedMat = new THREE.MeshBasicMaterial({ color: 0xffb03a });
      var feedGlow = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), antFeedMat);
      feedGlow.position.z = 2.02;
      antEl.add(feedGlow);
      /* 信号光束不渲染:无线电不可见,画光锥像激光不真实(用户要求
         删除);发射状态只由馈源灯 + 时钟面板通信行表达 */

      /* 地面设备柜(收进天线障碍半径内)+ 状态灯组 + 线缆槽 */
      var cab = vox(mMetalDark, -1.5, 0.35, 0.9, 1.05, 1.25, 0.65);
      cab.rotation.y = 0.5;
      g.add(tag(cab, 'comms', LBL));
      antLampMats = [];
      [-0.28, 0, 0.28].forEach(function (ox, li) {
        var lm = new THREE.MeshBasicMaterial({ color: 0x223322 });
        var lamp = new THREE.Mesh(MARS.sharedBox(), lm);
        lamp.scale.set(0.09, 0.09, 0.09);
        lamp.position.set(-1.5 + ox * Math.cos(0.5), 1.66, 0.9 - ox * Math.sin(0.5));
        g.add(lamp);
        antLampMats.push(lm);
        void li;
      });
      var duct = vox(mMetalDark, -0.82, 0.36, 0.48, 1.15, 0.07, 0.18, { castShadow: false });
      duct.rotation.y = 0.55;
      g.add(duct);
    })();

    /* ============================================================
     * 5. 旗杆
     * ============================================================ */
    (function buildFlag() {
      var fx = 6, fz = 18;
      var g = new THREE.Group();
      g.position.set(fx, MARS.terrainHeight(fx, fz), fz);
      group.add(g);
      g.add(vox(mMetal, 0, 0, 0, 0.12, 6.2, 0.12));
      g.add(vox(MARS.matBasic(null, { color: 0xffd75e }), 0, 6.2, 0, 0.22, 0.22, 0.22, { castShadow: false }));
      var flag = vox(MARS.matLambert(T.flag), 0.9, 5.1, 0, 1.6, 1.0, 0.05);
      g.add(flag);
      base._flag = flag;
    })();

    /* ============================================================
     * 6. 邮箱 (气闸栈桥旁) —— station: mailbox
     * ============================================================ */
    (function buildMailbox() {
      var g = new THREE.Group();
      var px = 2.6, pz = 19.5;
      g.position.set(px, MARS.terrainHeight(px, pz), pz);
      group.add(g);
      g.add(vox(mMetal, 0, 0, 0, 0.15, 1.15, 0.15));
      var box = vox(MARS.matLambert(null, { color: 0xc23b2e }), 0, 1.15, 0.12, 0.6, 0.5, 0.8);
      g.add(box);
      var boxTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.3, 0.8, 10, 1, false, 0, Math.PI),
        MARS.matLambert(null, { color: 0xa33227 })
      );
      boxTop.rotation.z = Math.PI / 2;
      boxTop.rotation.y = Math.PI / 2;
      boxTop.position.set(0, 1.4, 0.12);
      g.add(boxTop);
      var mboxFlag = vox(mBeacon, 0.44, 1.5, 0.12, 0.06, 0.42, 0.06, { castShadow: false });
      g.add(mboxFlag);
      base._mailFlag = mboxFlag;
      tag(box, 'mailbox', '邮箱 · 给我留言');
      tag(boxTop, 'mailbox', '邮箱 · 给我留言');
    })();

    /* ============================================================
     * 7. 路灯(栈桥→着陆场 一路;原栈桥→储罐一路已随储罐拆除)
     * ============================================================ */
    (function buildLamps() {
      [[4.2, 20.5], [13, 26], [28, 4]].forEach(function (p) {
        var g = new THREE.Group();
        g.position.set(p[0], MARS.terrainHeight(p[0], p[1]), p[1]);
        group.add(g);
        g.add(vox(mMetalDark, 0, 0, 0, 0.16, 3.2, 0.16));
        g.add(vox(mMetal, 0, 3.1, 0, 0.36, 0.14, 0.36, { castShadow: false }));
        g.add(vox(MARS.matBasic(T.window), 0, 3.34, 0, 0.36, 0.32, 0.36, { castShadow: false }));
        g.add(vox(mMetalDark, 0, 3.7, 0, 0.44, 0.12, 0.44, { castShadow: false }));
      });
      // 路灯点光只给一盏(性能)
      [[4.2, 20.5]].forEach(function (p) {
        var light = new THREE.PointLight(0xffd9a0, 6, 11, 1.7);   // r159 物理光单位(坎德拉),夜间踏石路照明
        light.position.set(p[0], 3.1, p[1]);
        group.add(light);
      });
    })();

    /* ============================================================
     * 8. 补给箱堆(着陆场旁)
     * ============================================================ */
    (function buildCrates() {
      [[15.5, 35.2, 0.2], [16.6, 36.2, 0.55], [15.9, 35.8, 1.05]].forEach(function (c) {
        var box = vox(mCrate, c[0], MARS.terrainHeight(c[0], c[1]) + 0.02, c[1], 0.95, 0.95, 0.95);
        box.rotation.y = c[2];
        group.add(box);
      });
    })();

    /* ============================================================
     * 9. 地下管线标识(电缆 + 水/气管线,全部埋地)
     *   能源区重规划后,输电电缆与水/气管线一律埋地敷设(电缆埋深
     *   1.2 m、覆沙 + 警示带;水管埋深 1.5 m 防冻胀),地表只留:
     *     · 检修井/阀门井:齐平地面的圆形井盖(节点处大井 + 沿线小井)
     *     · 标识桩:0.55 m 矮桩,桩顶色带区分系统(电=琥珀/水=蓝/气=绿)
     *   走向数据源 = config.js 的 MARS.GRID / MARS.PIPES(与小地图
     *   电网/管网图层、能源屏馈线页共用,不会各画各的)。
     * ============================================================ */
    (function buildGridMarkers() {
      var mWell = MARS.matLambert(T.metalDark);
      var seen = {};
      function well(x, z, big, dotColor) {
        var key = Math.round(x * 2) + ',' + Math.round(z * 2) + (big ? 'B' : 'S');
        if (seen[key]) return;
        seen[key] = true;
        var y = MARS.terrainHeight(x, z);
        var r = big ? 0.55 : 0.34;
        var cover = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.07, 18), mWell);
        cover.position.set(x, y + 0.035, z);
        cover.receiveShadow = true;
        group.add(cover);
        var dot = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 10),
          MARS.matBasic(null, { color: dotColor }));
        dot.position.set(x, y + 0.08, z);
        dot.raycast = function () { };
        group.add(dot);
      }
      function post(x, z, color) {
        var y = MARS.terrainHeight(x, z);
        var p = vox(mMetalDark, x, y, z, 0.09, 0.55, 0.09, { castShadow: false });
        group.add(p);
        var band = vox(MARS.matBasic(null, { color: color }), x, y + 0.42, z, 0.11, 0.10, 0.11, { castShadow: false });
        band.raycast = function () { };
        group.add(band);
      }
      function markLine(pts, color, nodeColor) {
        for (var i = 0; i < pts.length - 1; i++) {
          var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1];
          var len = Math.hypot(bx - ax, bz - az);
          var n = Math.max(1, Math.floor(len / 9));
          for (var k = 0; k <= n; k++) {
            var t = k / n;
            var x = ax + (bx - ax) * t, z = az + (bz - az) * t;
            if (k === 0 || k === n) well(x, z, true, nodeColor);
            else { well(x, z, false, nodeColor); post(x + 0.5, z + 0.5, color); }
          }
        }
      }
      if (MARS.GRID) {
        MARS.GRID.feeders.forEach(function (f) { markLine(f.path, 0xffb03a, 0xffb03a); });
        well(MARS.GRID.substation[0], MARS.GRID.substation[1], true, 0xffb03a);
      }
      if (MARS.PIPES) {
        MARS.PIPES.water.forEach(function (pl) { markLine(pl, 0x55c8ff, 0x55c8ff); });
        MARS.PIPES.air.forEach(function (pl) { markLine(pl, 0x8ff0a4, 0x8ff0a4); });
        MARS.PIPES.grey.forEach(function (pl) { markLine(pl, 0x9aa4ae, 0x9aa4ae); });
      }
    })();

    /* ============================================================
     * 11. 制氧站 (22,-39.5) —— 固体氧化物电解制氧 → station: oxygen
     *     MOXIE 放大版:进气风扇 + 电解主机 + 双储氧罐 + 输氧管
     * ============================================================ */
    (function buildOxygen() {
      var OX = 22, OZ = -39.5;
      var g = new THREE.Group();
      g.position.set(OX, MARS.terrainHeight(OX, OZ), OZ);
      group.add(g);
      var mHaz = MARS.matLambert(T.hazard);
      var mTank = MARS.matLambert(T.hull);
      var mO2Green = MARS.matBasic(null, { color: 0x6cff9e });

      // 八角平台 + 警示缘
      var deck = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.35, 0.26, 8), mPlate);
      deck.position.y = 0.13;
      deck.receiveShadow = true;
      tag(deck, 'oxygen', '制氧站 · 呼吸保障 💨');
      g.add(deck);
      for (var k = 0; k < 4; k++) {
        var ka = k * Math.PI / 2 + Math.PI / 4;
        var curb = vox(mHaz, Math.cos(ka) * 2.65, 0.22, Math.sin(ka) * 2.65, 1.0, 0.16, 0.3);
        curb.rotation.y = -ka;
        g.add(curb);
      }

      // 主机(横置罐体 + 鞍座 + 散热鳍 + 进气风扇)
      var mod = new THREE.Group();
      mod.position.set(0, 0, 0.35);
      g.add(mod);
      var shell = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 2.9, 18), mHull);
      shell.rotation.z = Math.PI / 2;
      shell.position.y = 1.5;
      shell.castShadow = true;
      tag(shell, 'oxygen', '制氧站 · 呼吸保障 💨');
      mod.add(shell);
      [-0.95, 0.95].forEach(function (x) {
        mod.add(vox(mMetalDark, x, 0.26, 0, 0.5, 1.15, 1.3));
      });
      [-1.48, 1.48].forEach(function (x) {
        var fl = new THREE.Mesh(new THREE.TorusGeometry(0.94, 0.07, 8, 22), mMetalDark);
        fl.rotation.y = Math.PI / 2;
        fl.position.set(x, 1.5, 0);
        mod.add(fl);
      });
      for (var f = 0; f < 5; f++) {
        mod.add(vox(mMetalDark, -0.9 + f * 0.45, 2.34, 0, 0.3, 0.24, 1.1, { castShadow: false }));
      }
      // 进气风扇(西端)
      var intake = new THREE.Group();
      intake.position.set(-1.66, 1.5, 0);
      mod.add(intake);
      intake.add(new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 22), mMetalDark));
      var fan = new THREE.Group();
      fan.position.x = -0.04;
      intake.add(fan);
      for (var b = 0; b < 4; b++) {
        var piv = new THREE.Group();
        piv.rotation.x = b * Math.PI / 2;
        var blade = vox(mMetal, 0, 0, 0, 0.05, 0.44, 0.11, { castShadow: false });
        blade.position.y = 0.21;
        piv.add(blade);
        fan.add(piv);
      }
      intake.add(vox(mMetalDark, 0.1, -0.13, -0.13, 0.18, 0.26, 0.26, { castShadow: false }));

      // 双储氧罐(白罐 + 绿环 + O₂ 标牌)
      var o2Tex = (function () {
        var c = document.createElement('canvas'); c.width = 96; c.height = 64;
        var x = c.getContext('2d');
        x.fillStyle = '#e8f4ee'; x.fillRect(0, 0, 96, 64);
        x.strokeStyle = '#2a7a4a'; x.lineWidth = 4; x.strokeRect(4, 4, 88, 56);
        x.fillStyle = '#1a6a3a'; x.font = 'bold 38px Arial';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('O₂', 48, 34);
        var t = new THREE.CanvasTexture(c);
        t.magFilter = THREE.NearestFilter;
        t.colorSpace = THREE.SRGBColorSpace;
        return t;
      })();
      [[-1.15, -1.7], [1.15, -1.7]].forEach(function (p) {
        var tank = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 2.1, 16), mTank);
        tank.position.set(p[0], 1.45, p[1]);
        tank.castShadow = true;
        tag(tank, 'oxygen', '制氧站 · 呼吸保障 💨');
        g.add(tank);
        var cap = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mTank);
        cap.position.set(p[0], 2.5, p[1]);
        g.add(cap);
        var band = new THREE.Mesh(new THREE.CylinderGeometry(0.545, 0.545, 0.3, 16), mO2Green);
        band.position.set(p[0], 1.9, p[1]);
        g.add(band);
        var label = new THREE.Mesh(
          new THREE.PlaneGeometry(0.55, 0.38),
          new THREE.MeshBasicMaterial({ map: o2Tex })
        );
        label.position.set(p[0], 1.32, p[1] + 0.53);
        g.add(label);
        g.add(vox(mMetalDark, p[0], 0, p[1], 0.16, 0.4, 0.16, { castShadow: false }));
      });
      // 集气管(主机 → 储氧罐)
      var mani = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.05, 8), mMetal);
      mani.rotation.z = Math.PI / 2;
      mani.position.set(0, 1.9, -1.7);
      g.add(mani);
      var mani2 = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 8), mMetal);
      mani2.rotation.x = Math.PI / 2;
      mani2.position.set(0, 1.9, -0.55);
      g.add(mani2);
      // 输氧管(北出,通往温室穹顶)
      g.add(vox(mMetal, 1.9, 0.26, 0.35, 0.16, 1.3, 0.16));
      var run = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 2.4, 8), mMetal);
      run.rotation.x = Math.PI / 2;
      run.position.set(1.9, 0.42, 1.7);
      g.add(run);
      var flange = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 8, 16), mMetalDark);
      flange.rotation.x = Math.PI / 2;
      flange.position.set(1.9, 0.42, 2.85);
      g.add(flange);

      // 排气羽流(半透明白,脉动)
      var vaporMat = new THREE.MeshBasicMaterial({ color: 0xe8f4ff, transparent: true, opacity: 0.26, depthWrite: false });
      var vapor = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), vaporMat);
      vapor.position.set(0, 2.72, 0.35);
      g.add(vapor);

      // 状态桅杆(三色呼吸灯 + 运行屏)
      var mast = new THREE.Group();
      mast.position.set(2.0, 0.26, 1.45);
      g.add(mast);
      mast.add(vox(mMetalDark, 0, 0, 0, 0.12, 2.6, 0.12));
      var lamps = [];
      [2.2, 2.5, 2.8].forEach(function (y, li) {
        var lm = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var lamp = new THREE.Mesh(MARS.sharedBox(), lm);
        lamp.scale.set(0.14, 0.14, 0.14);
        lamp.position.set(0, y, 0.1);
        mast.add(lamp);
        lamps.push(lamp);
      });
      var sc = document.createElement('canvas'); sc.width = 160; sc.height = 112;
      var sctx = sc.getContext('2d');
      var stex = new THREE.CanvasTexture(sc);
      stex.magFilter = THREE.NearestFilter;
      stex.colorSpace = THREE.SRGBColorSpace;
      var scrPlate = new THREE.Mesh(
        new THREE.PlaneGeometry(0.74, 0.52),
        new THREE.MeshBasicMaterial({ map: stex })
      );
      scrPlate.position.set(0.02, 1.55, 0.14);
      scrPlate.rotation.y = 0.35;
      tag(scrPlate, 'oxygen', '制氧站 · 呼吸保障 💨');
      mast.add(scrPlate);
      function drawScr(t) {
        var x = sctx, W = 160, H = 112;
        x.fillStyle = '#06140c'; x.fillRect(0, 0, W, H);
        x.strokeStyle = '#1e3a30'; x.lineWidth = 2; x.strokeRect(2, 2, W - 4, H - 4);
        x.fillStyle = '#6cff9e'; x.font = 'bold 13px Consolas,monospace';
        x.fillText('O₂ PLANT · 制氧站', 10, 22);
        x.font = '12px Consolas,monospace';
        x.fillStyle = '#8ff0a4';
        x.fillText('产出 ' + (2.4 + Math.sin(t * 0.7) * 0.15).toFixed(2) + ' kg/h', 10, 46);
        x.fillText('纯度 99.6 % · 增压 OK', 10, 64);
        x.fillText('CO₂ → 电解 → O₂', 10, 82);
        x.fillStyle = ((t % 1.4) < 0.7) ? '#6cff9e' : '#2a5a3a';
        x.fillRect(10, 94, 10, 10);
        x.fillStyle = '#ffd98a';
        x.fillText('RUNNING · 24h', 26, 103);
        stex.needsUpdate = true;
      }
      drawScr(0);

      base._o2 = { fan: fan, vapor: vapor, lamps: lamps, drawScr: drawScr };
    })();

    /* ============================================================
     * 12. 储能阵列 (-5,-52) —— 能源区储能区,电池墙 + 逆变器 → station: storage
     *     核电/太阳能充电;屏显 SOC 单体电量条(动画)
     * ============================================================ */
    (function buildStorage() {
      var SX = -5, SZ = -52;
      var g = new THREE.Group();
      g.position.set(SX, MARS.terrainHeight(SX, SZ), SZ);
      group.add(g);

      // 底座平台 + 前缘警示块
      var deck = vox(mPlate, 0, 0.02, 0, 4.6, 0.22, 3.0);
      deck.receiveShadow = true;
      tag(deck, 'storage', '储能阵列 · 电力保障 🔋');
      g.add(deck);
      [-1.5, 1.5].forEach(function (x) {
        g.add(vox(MARS.matLambert(T.hazard), x, 0.24, 1.42, 0.8, 0.14, 0.22));
      });

      // 电池机柜 ×3(排成一列,正面朝西向基地)
      var screens = [], glowMats = [];
      [-1.05, 0, 1.05].forEach(function (z, i) {
        var rack = new THREE.Group();
        rack.position.set(0.4, 0.24, z);
        g.add(rack);
        var body = vox(mHull, 0, 0, 0, 0.78, 2.05, 1.05);
        body.castShadow = true;
        tag(body, 'storage', '储能阵列 · 电力保障 🔋');
        rack.add(body);
        var c = document.createElement('canvas'); c.width = 128; c.height = 192;
        var ctx = c.getContext('2d');
        var tex = new THREE.CanvasTexture(c);
        tex.magFilter = THREE.NearestFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        var scr = new THREE.Mesh(
          new THREE.PlaneGeometry(0.88, 1.45),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        scr.rotation.y = -Math.PI / 2;
        scr.position.set(-0.4, 1.15, 0);
        tag(scr, 'storage', '储能阵列 · 电力保障 🔋');
        rack.add(scr);
        screens.push({ ctx: ctx, tex: tex, i: i });
        var gm = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var strip = new THREE.Mesh(MARS.sharedBox(), gm);
        strip.scale.set(0.84, 0.06, 1.1);
        strip.position.set(0, 2.08, 0);
        rack.add(strip);
        glowMats.push(gm);
        rack.add(vox(mMetalDark, 0, 2.14, 0, 0.6, 0.08, 0.9, { castShadow: false }));
      });

      // 逆变器/变压器柜(东侧)
      var inv = new THREE.Group();
      inv.position.set(1.5, 0.24, 0);
      g.add(inv);
      var box1 = vox(mMetalDark, 0, 0, 0, 1.15, 1.35, 1.6);
      box1.castShadow = true;
      tag(box1, 'storage', '储能阵列 · 电力保障 🔋');
      inv.add(box1);
      for (var f2 = 0; f2 < 4; f2++) {
        inv.add(vox(mMetal, -0.42, 0.25 + f2 * 0.3, 0, 0.18, 0.16, 1.4, { castShadow: false }));
      }
      inv.add(vox(MARS.matBasic(null, { color: 0xffb03a }), 0.24, 1.4, 0.72, 0.14, 0.14, 0.14, { castShadow: false }));

      // 接地线缆柱(地下储能线在此接入变电站方向)
      g.add(vox(mMetalDark, -1.9, 0.24, -1.35, 0.14, 0.9, 0.14));
      g.add(vox(MARS.matBasic(null, { color: 0x55c8ff }), -1.9, 1.14, -1.35, 0.1, 0.1, 0.1, { castShadow: false }));

      function drawScr(t) {
        screens.forEach(function (s) {
          var x = s.ctx, W = 128, H = 192;
          /* SOC 读能源模型真值(base.update 积分),机柜间留 ±1.5% 个体差 */
          var soc = MARS.clamp((MARS.energy ? MARS.energy.soc : 66) + (s.i - 1) * 1.5, 5, 100);
          x.fillStyle = '#0a1410'; x.fillRect(0, 0, W, H);
          x.strokeStyle = '#1e3a30'; x.lineWidth = 2; x.strokeRect(2, 2, W - 4, H - 4);
          x.fillStyle = '#6cff9e'; x.font = 'bold 14px Consolas,monospace';
          x.fillText('RACK-' + (s.i + 1), 10, 22);
          x.font = '11px Consolas,monospace';
          x.fillStyle = '#8ff0a4';
          x.fillText('SOC ' + soc.toFixed(0) + ' %', 10, 42);
          for (var c = 0; c < 8; c++) {
            var cellY = 56 + c * 16;
            x.strokeStyle = '#2a5a3a'; x.lineWidth = 1; x.strokeRect(10, cellY, 92, 10);
            var fill = MARS.clamp((soc - c * 12) / 12, 0, 1);
            if (fill > 0) {
              x.fillStyle = (c > 5 && fill < 0.5) ? '#ffb03a' : '#6cff9e';
              x.fillRect(11, cellY + 1, 90 * fill, 8);
            }
            x.fillStyle = '#8ff0a4'; x.font = '9px Consolas,monospace';
            x.fillText('C' + (c + 1), 108, cellY + 9);
          }
          x.fillStyle = '#ffd98a'; x.font = '10px Consolas,monospace';
          var en2 = MARS.energy;
          if (en2 && en2.stormMode) { x.fillStyle = '#ff9a5e'; x.fillText('核电保底 NUCLEAR', 10, 186); }
          else if (en2 && en2.netKW > 0.5) x.fillText('CHARGING ▲', 10, 186);
          else if (en2 && en2.netKW < -0.5) x.fillText('DISCHARGING ▼', 10, 186);
          else x.fillText('STANDBY ■', 10, 186);
          s.tex.needsUpdate = true;
        });
      }
      drawScr(0);

      base._sto = { drawScr: drawScr, glowMats: glowMats };
    })();

    /* ============================================================
     * 13. 核电源站 (−38 / −30 / −22, −65) —— 能源区核电区,3 × Kilopower 10 kW(e)
     *     KRUSTY 构型:热管堆芯 + 月壤中子屏蔽环 + 4 台 Stirling 转换器 + 顶部蘑菇伞散热器
     *     选址依据(能源区重规划):迁入基地南带下风区,与最近穹顶(餐厅)
     *     直线距离 ≈37 m(边缘净距 ≈28 m),外围再筑一圈风化层防护堤
     *     (高 1.1 m,兼挡辐射散射与沙尘)+ 警示区围栏,只留北侧检修口;
     *     一字排开,台间距 8m(散热伞互不遮挡)
     *     供电:3×10 kW = 30 kW 连续(720 kWh/天) —— 基地主电源;太阳能降为白天补充,储能调峰
     * ============================================================ */
    (function buildReactor() {
      var RX = -30, RZ = -65, PITCH = 8;
      var mRegolith = MARS.matLambert(null, { color: 0x8a6a4e });   // 月壤屏蔽袋
      var mBeaconY = MARS.matBasic(null, { color: 0xffc23a });
      var mRadGlow = new THREE.MeshBasicMaterial({ color: 0x7a2a14, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
      var mSign = MARS.matLambert(T.hazard);
      var RT = { units: [] };
      var LBL = '⚛️ 核电源站 · Kilopower ×3';

      function cyl(mat, rt, rb, h, x, y, z, seg) {
        var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 16), mat);
        m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m;
      }
      [-1, 0, 1].forEach(function (k) {
        var ux = RX + k * PITCH, uz = RZ;
        var g = new THREE.Group();
        g.position.set(ux, MARS.terrainHeight(ux, uz), uz);
        group.add(g);
        // 八边形金属基座
        var deck = cyl(mPlate, 2.75, 3.0, 0.25, 0, 0.125, 0, 8);
        deck.rotation.y = Math.PI / 8; deck.castShadow = false;
        g.add(tag(deck, 'reactor', LBL));
        // 月壤中子屏蔽环:两层叠放的圆环沙袋(torus),比方块更像一堵围住堆芯的屏蔽墙
        [[2.05, 0.40, 0.64], [2.0, 0.34, 1.22]].forEach(function (sb) {
          var bag = new THREE.Mesh(new THREE.TorusGeometry(sb[0], sb[1], 10, 28), mRegolith);
          bag.rotation.x = Math.PI / 2;
          bag.position.y = sb[2];
          bag.castShadow = true; bag.receiveShadow = true;
          g.add(tag(bag, 'reactor', LBL));
        });
        // 堆芯 + 铍反射层顶盖
        g.add(tag(cyl(mMetalDark, 0.52, 0.52, 1.25, 0, 0.875, 0, 16), 'reactor', LBL));
        g.add(tag(cyl(mFrame, 0.40, 0.52, 0.18, 0, 1.59, 0, 16), 'reactor', LBL));
        // 4 × Stirling 转换器(从堆芯顶部向外上方 38° 放射)
        for (var s = 0; s < 4; s++) {
          var stir = new THREE.Group();
          stir.position.y = 1.62;
          stir.rotation.y = -(s * Math.PI / 2 + Math.PI / 4);
          g.add(stir);
          var arm = cyl(mHull, 0.20, 0.20, 1.35, 0.41, 0.53, 0, 10);
          arm.rotation.z = -0.66;
          stir.add(tag(arm, 'reactor', LBL));
          var cap = cyl(mFrame, 0.27, 0.20, 0.30, 0.88, 1.14, 0, 10);
          cap.rotation.z = -0.66;
          stir.add(tag(cap, 'reactor', LBL));
          stir.add(tag(cyl(mMetalDark, 0.06, 0.06, 1.23, 0.88, 1.92, 0, 8), 'reactor', LBL));  // 转换器顶 → 伞底(局部 y 1.3~2.53)
        }
        // 中心柱 + 蘑菇伞散热器(伞缘暗红发光环 + 底面废热光,任何角度都看得到"在发热")
        g.add(tag(cyl(mFrame, 0.14, 0.14, 2.45, 0, 2.78, 0, 10), 'reactor', LBL));
        var rad = cyl(mMetal, 0.55, 1.95, 0.75, 0, 3.95, 0, 24);
        g.add(tag(rad, 'reactor', LBL));
        var rim = new THREE.Mesh(new THREE.TorusGeometry(1.94, 0.07, 6, 32), mRadGlow);
        rim.rotation.x = Math.PI / 2; rim.position.y = 3.58;
        g.add(rim);
        var glow = new THREE.Mesh(new THREE.CircleGeometry(1.9, 32), mRadGlow);
        glow.rotation.x = Math.PI / 2; glow.position.y = 3.57;
        g.add(glow);
        // 顶部黄色警示信标
        var beacon = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mBeaconY);
        beacon.position.y = 4.42;
        g.add(beacon);
        // 4 块电离辐射警示牌(基座外缘)
        for (var w = 0; w < 4; w++) {
          var wa = w * Math.PI / 2 + Math.PI / 4;
          var sx = Math.cos(wa) * 2.55, sz = Math.sin(wa) * 2.55;
          var post = vox(mMetalDark, sx, 0.25, sz, 0.06, 0.9, 0.06, { castShadow: false });
          g.add(post);
          var plate = vox(mSign, sx, 0.95, sz, 0.55, 0.55, 0.05, { castShadow: false });
          plate.rotation.y = -wa + Math.PI / 2;
          g.add(tag(plate, 'reactor', LBL));
        }
        // 废热红光(夜间最醒目)
        var heat = new THREE.PointLight(0xff6a3a, 3.0, 10, 1.8);
        heat.position.set(0, 2.9, 0);
        g.add(heat);
        RT.units.push({ beacon: beacon, glowMat: mRadGlow, light: heat, k: k });
      });
      /* ---- 防护堤 + 警示区:风化层土堤围住三台机组(北侧留检修口),
         堤外一圈警示桩 + 辐射警示牌,地面压出警示环线 ---- */
      (function buildBerm() {
        var bg = new THREE.Group();
        var gy = MARS.terrainHeight(RX, RZ);
        bg.position.set(RX, gy, RZ);
        group.add(bg);
        var mBerm = MARS.matLambert(T.soilDark);
        function bermSeg(x, z, w, d) {
          var m = vox(mBerm, x, 0, z, w, 1.1, d);
          m.scale.y = 1;
          bg.add(m);
          var capTop = vox(mBerm, x, 1.1, z, w * 0.55, 0.35, d * 0.55, { castShadow: false });
          bg.add(capTop);
        }
        bermSeg(0, -5.6, 25.5, 1.6);          // 南堤
        bermSeg(-12.4, 0, 1.6, 12.8);         // 西堤
        bermSeg(12.4, 0, 1.6, 12.8);          // 东堤
        bermSeg(-8.6, 5.6, 9.4, 1.6);         // 北堤西段(中间留 5.6m 检修口)
        bermSeg(8.6, 5.6, 9.4, 1.6);          // 北堤东段
        // 警示桩环(堤外 1.6m,黄黑桩 + 红色信标)
        base._bermBeacons = [];
        for (var bi = 0; bi < 10; bi++) {
          var ba = bi / 10 * Math.PI * 2;
          var bx2 = Math.cos(ba) * 14.6, bz2 = Math.sin(ba) * 7.6;
          if (Math.abs(bx2) < 3.4 && bz2 > 5) continue;   // 检修口不设桩
          bg.add(vox(mMetalDark, bx2, 0, bz2, 0.09, 0.85, 0.09, { castShadow: false }));
          var bl = vox(mBeacon, bx2, 0.85, bz2, 0.13, 0.13, 0.13, { castShadow: false });
          tag(bl, 'reactor', LBL);
          bg.add(bl);
          base._bermBeacons.push({ m: bl, off: bi * 0.4 });
        }
        // 警示区说明牌(检修口旁)
        var signPost = vox(mMetalDark, -3.6, 0, 6.4, 0.08, 1.15, 0.08, { castShadow: false });
        bg.add(signPost);
        var sign = vox(mSign, -3.6, 0.62, 6.4, 1.5, 0.62, 0.05, { castShadow: false });
        tag(sign, 'reactor', LBL);
        bg.add(sign);
      })();
      base._reactor = RT;
    })();

    /* ============================================================
     * 14. 变电/配电区 (-5,-64) —— 能源区的心脏 → station: substation
     *     核电/太阳能/储能三路进线在此汇流,经变压器与开关柜分成
     *     13 条馈线(见 MARS.GRID)埋地送往全基地;柜面状态灯 = 馈线
     *     通断的实体指示(与能源屏馈线页同一数据)。
     * ============================================================ */
    (function buildSubstation() {
      var SX = -5, SZ = -64;
      var g = new THREE.Group();
      g.position.set(SX, MARS.terrainHeight(SX, SZ), SZ);
      group.add(g);
      var LBL = '🔌 变电/配电区 · 能源区';
      var pad = vox(mPlate, 0, 0.02, 0, 7.6, 0.22, 6.4);
      pad.receiveShadow = true;
      tag(pad, 'substation', LBL);
      g.add(pad);
      // 主变压器 ×2:箱体 + 散热翅片 + 顶部套管
      base._subLamps = [];
      [-1.9, 0.6].forEach(function (ox, ti) {
        var tr = new THREE.Group();
        tr.position.set(ox, 0.24, -1.6);
        g.add(tr);
        var bodyT = vox(mMetalDark, 0, 0, 0, 2.0, 1.5, 1.3);
        bodyT.castShadow = true;
        tag(bodyT, 'substation', LBL);
        tr.add(bodyT);
        for (var f = 0; f < 5; f++) {
          tr.add(vox(mMetal, -0.85 + f * 0.42, 0.18, 0.68, 0.10, 1.1, 0.10, { castShadow: false }));
        }
        [-0.6, 0, 0.6].forEach(function (bx3) {
          tr.add(vox(mFrame, bx3, 1.5, 0, 0.12, 0.5, 0.12, { castShadow: false }));
          tr.add(vox(MARS.matLambert(T.hazard), bx3, 1.98, 0, 0.2, 0.1, 0.2, { castShadow: false }));
        });
        var lampM = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var lamp = new THREE.Mesh(MARS.sharedBox(), lampM);
        lamp.scale.set(0.14, 0.14, 0.14);
        lamp.position.set(0.8, 1.62, 0.4);
        tr.add(lamp);
        base._subLamps.push(lampM);
      });
      // 开关柜排(南侧):4 柜 + 柜面状态灯
      for (var ci = 0; ci < 4; ci++) {
        var cab = vox(ci === 0 ? mHull : mMetalDark, -2.7 + ci * 1.35, 0.24, 1.9, 1.15, 1.7, 0.7);
        cab.castShadow = true;
        tag(cab, 'substation', LBL);
        g.add(cab);
        var lm2 = new THREE.MeshBasicMaterial({ color: 0x6cff9e });
        var lamp2 = new THREE.Mesh(MARS.sharedBox(), lm2);
        lamp2.scale.set(0.11, 0.11, 0.11);
        lamp2.position.set(-2.7 + ci * 1.35 + 0.35, 1.62, 1.62);
        g.add(lamp2);
        base._subLamps.push(lm2);
      }
      // 母线构架:双门柱 + 横梁 + 悬垂绝缘子串
      [-3.2, 3.2].forEach(function (px) {
        g.add(vox(mFrame, px, 0.24, -0.4, 0.16, 3.1, 0.16));
      });
      var beamS = vox(mFrame, 0, 3.34, -0.4, 6.6, 0.16, 0.16);
      tag(beamS, 'substation', LBL);
      g.add(beamS);
      [-2.2, 0, 2.2].forEach(function (ix) {
        g.add(vox(mHull, ix, 2.62, -0.4, 0.14, 0.72, 0.14, { castShadow: false }));
      });
      // 区牌
      var sp = vox(mMetalDark, 3.4, 0.24, 2.6, 0.07, 1.05, 0.07, { castShadow: false });
      g.add(sp);
      var sb = vox(MARS.matLambert(T.hazard), 3.4, 0.72, 2.6, 1.3, 0.55, 0.05, { castShadow: false });
      tag(sb, 'substation', LBL);
      g.add(sb);
    })();

    /* ============================================================
     * 15. 能源区场坪 (-24,-57 一带) —— 分区铺装/检修通道/区牌/预留区
     *     功能分区:发电区(西:太阳能 + 核电)/ 储能区(东北)/
     *     变电配电区(东南)/ 扩建预留(东缘);十字检修通道贯通,
     *     通道两侧矮灯柱,夜间勾出能源区轮廓。
     * ============================================================ */
    (function buildEnergyZone() {
      var g = new THREE.Group();
      group.add(g);
      var LBL = '⚡ 能源区 · 后勤保障区';
      function flat(x, z, w, d, mat, lift) {
        var y = MARS.terrainHeight(x, z);
        var m = new THREE.Mesh(MARS.sharedBox(), mat || mPlate);
        m.scale.set(w, 0.14, d);
        m.position.set(x, y + (lift || 0.05), z);
        m.receiveShadow = true;
        m.raycast = function () { };
        g.add(m);
        return m;
      }
      // 检修通道:东西向主通道 + 南北向支通道(碎石压实面)
      flat(-22, -59, 58, 2.6);
      flat(-14, -57, 2.6, 22);
      flat(-5, -58, 12, 2.2);
      // 发电区 / 储能区 / 变电区各自的设备基坪
      flat(-30, -51, 13, 6.5);
      flat(-30, -65, 27, 8.5);
      flat(-5, -52, 8.5, 6);
      flat(-5, -64, 9.5, 8);
      // 扩建预留区(东缘):整平空地 + 四角界桩 + 预留牌(留足扩建空间)
      var res = flat(8.5, -56, 9, 15, MARS.matLambert(T.soilDark), 0.04);
      tag(res, 'energyzone', LBL);
      [[4.2, -63], [12.8, -63], [4.2, -49], [12.8, -49]].forEach(function (cp) {
        var y = MARS.terrainHeight(cp[0], cp[1]);
        g.add(vox(MARS.matLambert(T.hazard), cp[0], y, cp[1], 0.16, 0.7, 0.16, { castShadow: false }));
      });
      // 通道矮灯柱(双排,夜间暖光点)
      base._zoneLamps = [];
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xffc98a });
      for (var li = 0; li < 7; li++) {
        var lx = -46 + li * 8, lz = -59;
        [-1.7, 1.7].forEach(function (off) {
          var y = MARS.terrainHeight(lx, lz + off);
          g.add(vox(mMetalDark, lx, y, lz + off, 0.08, 0.5, 0.08, { castShadow: false }));
          var bulb = new THREE.Mesh(MARS.sharedBox(), lampMat);
          bulb.scale.set(0.13, 0.09, 0.13);
          bulb.position.set(lx, y + 0.55, lz + off);
          bulb.raycast = function () { };
          g.add(bulb);
          base._zoneLamps.push(bulb);
        });
      }
      // 能源区主牌(北口,面朝基地)
      var mp = new THREE.Group();
      var my = MARS.terrainHeight(-14, -45.5);
      mp.position.set(-14, my, -45.5);
      mp.rotation.y = Math.PI;
      group.add(mp);
      [-1.5, 1.5].forEach(function (ox) {
        var postM = vox(mFrame, ox, 0, 0, 0.14, 1.9, 0.14);
        mp.add(postM);
      });
      var boardCv = document.createElement('canvas');
      boardCv.width = 512; boardCv.height = 128;
      var bx2 = boardCv.getContext('2d');
      bx2.fillStyle = '#101418'; bx2.fillRect(0, 0, 512, 128);
      bx2.strokeStyle = '#ffb03a'; bx2.lineWidth = 5; bx2.strokeRect(5, 5, 502, 118);
      bx2.fillStyle = '#ffd98a'; bx2.font = 'bold 44px "PingFang SC","Microsoft YaHei",sans-serif';
      bx2.textAlign = 'center';
      bx2.fillText('能源区 ENERGY ZONE', 256, 56);
      bx2.font = '24px "PingFang SC","Microsoft YaHei",sans-serif';
      bx2.fillStyle = '#9fd0ff';
      bx2.fillText('发电 · 储能 · 变电配电 —— 非请勿入', 256, 98);
      var boardTex = new THREE.CanvasTexture(boardCv);
      boardTex.colorSpace = THREE.SRGBColorSpace;
      var board = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9),
        new THREE.MeshBasicMaterial({ map: boardTex, side: THREE.DoubleSide }));
      board.position.y = 1.35;
      tag(board, 'energyzone', LBL);
      mp.add(board);
    })();

    /* ============================================================
     * 16. 帧更新
     * ============================================================ */
    var tt = 0;
    base.update = function (dt) {
      tt += dt;
      /* ===== 能源实时模型(#3):核电 + 太阳能 + 负载 → SOC 积分 =====
       * 核电:3×Kilopower ≈30 kW 恒定(±1% 热工波动);
       * 太阳能:6 块板峰值 12 kW,随太阳高度角正弦变化,沙尘暴时被尘幕吞掉→0;
       * 负载:生保/制氧/温控基线 + 夜间加热 + 温室生长灯;
       * SOC:以模拟时间积分净功率 / 220 kWh 容量,钳在 12–100%。 */
      var en = MARS.energy || (MARS.energy = {
        nuclearKW: 30, solarKW: 0, loadKW: 24, netKW: 0, soc: 92, stormMode: false
      });
      var ssE = MARS.sunState;
      var sfE = MARS.dustStorm ? MARS.dustStorm.factor : 0;
      en.nuclearKW = 30 * (0.995 + 0.005 * Math.sin(tt * 0.45));
      var sunK = (ssE && ssE.elevDeg > 0) ? Math.pow(Math.sin(ssE.elevDeg * Math.PI / 180), 0.85) : 0;
      en.solarKW = 12 * sunK * (1 - sfE * 0.995);
      if (sfE > 0.6) en.solarKW = 0;
      en.loadKW = 22.5 + Math.sin(tt * 0.23) * 1.3 +
        (ssE && ssE.dayF < 0.25 ? 2.6 : 0) + 1.8;
      en.netKW = en.nuclearKW + en.solarKW - en.loadKW;
      var simDt = dt * ((MARS.mt && MARS.mt.speed) || 1);
      en.soc = MARS.clamp(en.soc + en.netKW * (simDt / 3600) / 220 * 100, 12, 100);
      en.stormMode = sfE > 0.4;
      /* 馈线负载(能源屏馈线页 + 变电站柜灯共用):各线按份额分摊
       * 总负载并带小幅波动;备用场线长期待机(低载),全部保持接通 */
      if (MARS.GRID) {
        en.feeders = [];
        MARS.GRID.feeders.forEach(function (f, fi) {
          if (!f.share) return;
          var kw = en.loadKW * f.share * (0.92 + 0.08 * Math.sin(tt * 0.4 + fi * 1.7));
          en.feeders.push({ id: f.id, name: f.name, kw: kw, on: true });
        });
      }
      /* ===== 生命支持模型:水/气闭环(生保屏 + 水厂屏共用)=====
       * 储水由开采/净化补入、由穹顶消耗与回收决定;回收率随回收厂
       * 负荷小幅波动;O₂/CO₂ 维持目标带;应急氧储备缓慢呼吸。 */
      var ls = MARS.lifeSupport || (MARS.lifeSupport = {
        waterLevel: 76, recycle: 97.4, o2: 20.9, co2: 0.04, o2Reserve: 88, iceKg: 0
      });
      ls.waterLevel = MARS.clamp(ls.waterLevel +
        (0.55 + 0.35 * Math.sin(tt * 0.05)) * (simDt / 3600) * 0.9, 18, 98);
      ls.recycle = 97.4 + Math.sin(tt * 0.21) * 0.35;
      ls.o2 = 20.9 + Math.sin(tt * 0.16) * 0.05;
      ls.co2 = 0.04 + Math.sin(tt * 0.13 + 2) * 0.006;
      ls.o2Reserve = MARS.clamp(ls.o2Reserve + Math.sin(tt * 0.03) * 0.002, 70, 100);
      ls.iceKg = 1240 + Math.floor((tt % 240) / 240 * 60);   // 冰芯库存示意(钻进推进)
      // ===== 太阳能板双轴追日(真实太阳方位/高度)=====
      var ss = MARS.sunState;
      if (base._solar && base._solar.length && ss) {
        var stormStow = MARS.dustStorm && MARS.dustStorm.factor > 0.6;
        var up = ss.elevDeg > 0.5 && !stormStow;
        var tYaw = up ? Math.PI - ss.azDeg * Math.PI / 180 : null;
        var tTilt = up ? Math.min(1.45, Math.PI / 2 - ss.elevDeg * Math.PI / 180) : 0.06;   // 沙尘暴:放平收纳防磨损
        var k = Math.min(1, dt * 3);
        for (var sIdx = 0; sIdx < base._solar.length; sIdx++) {
          var s = base._solar[sIdx];
          // 仰角跟踪/夜间收纳
          s.deck.rotation.x += (tTilt - s.deck.rotation.x) * k;
          // 方位跟踪(注意跨北向的绕圈)
          if (up) {
            var dy = tYaw - s.yaw;
            dy = Math.atan2(Math.sin(dy), Math.cos(dy));
            s.yaw += dy * k;
            s.panel.rotation.y = s.yaw;
          }
        }
      }
      // ===== 深空通信站:天线基本固定对地球 / 过境只作数据 / 沙尘暴收拢 =====
      // 过境表由模拟时钟决定论推算:周期 2.27h、窗口 0.22h,四颗轨道器轮换;
      // 信号强度随过境高度角弧线起伏,发射子窗口内馈源亮灯(不画光束)。
      // 天线指向与过境数据解耦:大天线只对地球,过境中继走低增益系统。
      if (antAz && antEl) {
        var stC = MARS.mt && MARS.mt.state;
        var stormC = MARS.dustStorm ? MARS.dustStorm.factor : 0;
        var mode = 'earth', sat = 'MRO', sig = 0, tx = false, nextLtst = 0;
        if (stC) {
          var totalH = stC.msd * 24, PER = 2.27, WIN = 0.22;
          var ph = totalH % PER, idx = Math.floor(totalH / PER);
          var SATS = ['MRO', 'MAVEN', '天问一号', '希望号'];
          sat = SATS[idx % 4];
          nextLtst = (stC.ltst + (PER - ph)) % 24;
          if (stormC > 0.55) {
            mode = 'stow'; sig = 0.04;                          // 收拢朝天避尘
          } else if (ph < WIN) {
            mode = 'pass';                                      // 仅数据:信号弧线 + 发射子窗口
            var u = ph / WIN;
            sig = Math.pow(Math.sin(Math.PI * u), 0.7) * (1 - stormC * 0.6);
            tx = (u % 0.25) < 0.15;
          } else {
            var eElS = 30 * Math.sin(Math.PI * (stC.ltst - 5.5) / 13);
            if (eElS > 2) { sig = 0.16 + 0.08 * Math.sin(Math.PI * (stC.ltst - 5.5) / 13); }
            else { sig = 0.05; }
            tx = (totalH % 0.5) < 0.03 && eElS > 2;             // 直连地球的周期上行突发
          }
        } else {
          sig = 0.1;
        }
        /* 天线指向:基本固定对地球。地球方向由直连公式给出(方位随
         * LTST 每小时约 15°,慢);3° 死区 —— 目标与瞄准点相差超过
         * 3° 才更新瞄准点,伺服再以限速缓慢跟过去:×1 下天线看着
         * 就是静止的,偶尔才极小幅挪一下。沙尘暴收拢不走死区。 */
        var eAz = 120, eEl = 32;                                // 无时钟兜底:固定一处
        if (stC) {
          eAz = (205 + stC.ltst * 15) % 360;
          var eElR = 30 * Math.sin(Math.PI * (stC.ltst - 5.5) / 13);
          eEl = eElR > 2 ? eElR : 14;
        }
        if (mode === 'stow') {
          antAim.el = 80;
        } else {
          var dAimAz = ((eAz - antAim.az + 540) % 360) - 180;
          if (Math.abs(dAimAz) > 3 || Math.abs(eEl - antAim.el) > 3) {
            antAim.az = eAz; antAim.el = eEl;
          }
        }
        /* 伺服平滑:方位走最短弧,俯仰限速 */
        var dAz = ((antAim.az - antCur.az + 540) % 360) - 180;
        antCur.az += MARS.clamp(dAz, -14 * dt, 14 * dt);
        antCur.el += MARS.clamp(antAim.el - antCur.el, -10 * dt, 10 * dt);
        antAz.rotation.y = Math.PI - antCur.az * Math.PI / 180;
        antEl.rotation.x = -antCur.el * Math.PI / 180;
        /* 馈源灯 + 设备柜状态灯(信号光束已删除:无线电不可见) */
        if (antFeedMat) {
          antFeedMat.color.setHex(mode === 'pass' ? 0x51ff8a
            : mode === 'stow' ? ((tt % 1) < 0.5 ? 0xff4433 : 0x551512) : 0xffb03a);
        }
        if (antLampMats.length === 3) {
          antLampMats[0].color.setHex(sig > 0.3 ? 0x51ff8a : sig > 0.08 ? 0xffb03a : 0x223322);
          antLampMats[1].color.setHex(tx ? 0x7fd8ff : 0x1a2e3a);
          antLampMats[2].color.setHex(mode === 'stow' ? ((tt % 1) < 0.5 ? 0xff4433 : 0x551512) : 0x223322);
        }
        var cm = MARS.comm;
        cm.sat = sat; cm.mode = mode; cm.strength = MARS.clamp(sig, 0, 1);
        cm.tx = tx; cm.nextLtst = nextLtst;
      }
      // 天线塔顶信标
      if (base._antBeacon) base._antBeacon.visible = (tt % 1.6) < 1.0;
      // 着陆场信标交替闪
      if (base._padBeacons) {
        base._padBeacons.forEach(function (b) {
          b.m.visible = ((tt + b.off) % 1.4) < 0.85;
        });
      }
      // 核电区防护堤警示信标(慢闪,夜间标出警示区边界)
      if (base._bermBeacons) {
        base._bermBeacons.forEach(function (b) {
          b.m.visible = ((tt * 0.7 + b.off) % 1.6) < 0.9;
        });
      }
      // 变电站柜面状态灯:常绿 = 馈线接通;沙尘暴时一盏转琥珀慢闪(保底模式巡检)
      if (base._subLamps) {
        base._subLamps.forEach(function (m, i) {
          if (en.stormMode && i === 2) m.color.setHex(((tt % 1.2) < 0.6) ? 0xffb03a : 0x6b4a1a);
          else m.color.setHex(0x6cff9e);
        });
      }
      // 邮箱小旗 / 基地旗 摆动
      if (base._flag) base._flag.rotation.y = Math.sin(tt * 1.3) * 0.16;
      if (base._mailFlag) base._mailFlag.rotation.z = Math.sin(tt * 2.6) * 0.12;
      // ===== 制氧站 =====
      var o2 = base._o2;
      if (o2) {
        if (o2.fan) o2.fan.rotation.x += dt * 6.4;
        if (o2.vapor) {
          var vp = 0.55 + 0.45 * Math.sin(tt * 1.4);
          o2.vapor.scale.setScalar(vp);
          o2.vapor.position.y = 2.78 + (1 - vp) * 0.2;
        }
        if (o2.lamps) {
          o2.lamps.forEach(function (l, i) {
            l.material.color.setHex(((tt * 0.9 + i * 0.35) % 1.6) < 1.0 ? 0x6cff9e : 0x1a3a26);
          });
        }
        o2.scrT = (o2.scrT || 0) + dt;
        if (o2.scrT > 0.5) { o2.scrT = 0; o2.drawScr(tt); }
      }
      // ===== 储能阵列 =====
      var sto = base._sto;
      if (sto) {
        if (sto.glowMats) {
          sto.glowMats.forEach(function (m, i) {
            m.color.setHex(Math.sin(tt * 2 + i * 1.3) > -0.3 ? 0x6cff9e : 0x2a5a3a);
          });
        }
        sto.scrT = (sto.scrT || 0) + dt;
        if (sto.scrT > 0.5) { sto.scrT = 0; sto.drawScr(tt); }
      }
      // ===== 核电源站:散热器底面废热红光缓慢呼吸;黄色警示信标错相闪烁 =====
      var rt = base._reactor;
      if (rt) {
        rt.units.forEach(function (u, i) {
          u.beacon.visible = ((tt * 0.8 + i * 0.33) % 1.5) < 0.9;
        });
        rt.units[0].glowMat.opacity = 0.62 + Math.sin(tt * 0.9) * 0.16;
        rt.units[0].light.intensity = 2.6 + Math.sin(tt * 0.9) * 0.6;
      }
    };

    return base;
  };
})();
