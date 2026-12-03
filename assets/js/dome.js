/* ============================================================
 * 火星基地 · dome.js
 * MAYFLOWER —— 人类第一个外星定居点(多穹顶集群):
 *   · 主枢纽穹顶 hub(0,0)R11  —— 全息台/地球树/环凳/信息屏/南气闸
 *   · 居住穹顶 hab(-19.5,13.5)R8.5 —— 由 living.js 填充
 *   · 图书穹顶 lib(25,10)R7   —— 由 library.js 填充
 *   · 影院穹顶 cin(0,-36)R8.5 —— 由 cinema.js 填充(南移 9m 让餐厅廊)
 *   · 温室穹顶 green(22,-27)R7.5 —— 由 greenhouse.js 填充(种植区)
 *   · 餐厅穹顶 dine(-10.5,-19.5)R7.5 —— 由 dining.js 填充(火星食堂)
 *   · 运动馆 gym(-29.8,-8.5)R8.5 —— 由 gym.js 填充(低重力运动馆,枢纽直达拱廊)
 *   · 实验室 lab(28,-8)R6.5 —— 由 lab.js 填充(工作区:样本分析/无尘室/冷藏库,
 *     与温室、图书馆直连拱廊 + 枢纽放射支廊;另有居住→维修车间气密连廊)
 *   · 十一条透明拱廊连接 + 22 个门框 + 南侧主气闸(栈桥)
 *   · 西侧三区再规划:hab/gym/dine 间距 6~7m,各有枢纽径向直达廊
 *   · 科技感穹壳:低反射玻璃 + 蜂窝地板 + 裙环灯带(无内部支撑架,空间通透)
 * 导出 MARS.ZONES(第一人称可行走区域)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var F = 0.62;                       // 室内地板面
  MARS.FLOOR_Y = F;

  /* 穹顶清单 */
  var DOMES = [
    { key: 'hub', x: 0, z: 0, R: 11 },
    { key: 'hab', x: -19.5, z: 13.5, R: 8.5 },
    { key: 'lib', x: 25, z: 10, R: 7 },
    { key: 'cin', x: 0, z: -36, R: 8.5 },
    { key: 'green', x: 22, z: -27, R: 7.5 },
    { key: 'dine', x: -10.5, z: -19.5, R: 7.5 },
    { key: 'gym', x: -29.8, z: -8.5, R: 8.5 },
    { key: 'lab', x: 28, z: -8, R: 6.5 }
  ];
  MARS.DOME_LIST = DOMES;   // sound.js 室内外判定读它(相机是否在穹顶内)

  /* 拱廊线段(世界坐标端点,含门框内缩) */
  var TUBES = [
    { ax: -8.67, az: 6.00, bx: -12.51, bz: 8.66 },   // hub → hab(再规划:径向短廊 ≈4.7m)
    { ax: 10.55, az: 4.05, bx: 18.35, bz: 6.65 },    // hub → lib
    { ax: 0, az: -10.55, bx: 0, bz: -27.5 },         // hub → cin(影院南移,廊随之延长)
    { ax: 6.66, az: -8.19, bx: 17.14, bz: -21.03 },  // hub → green(温室)
    { ax: -4.99, az: -9.27, bx: -6.95, bz: -12.91 }, // hub → dine(再规划:径向短廊 ≈4.1m,不再斜穿避难所上方)
    { ax: -10.14, az: -2.89, bx: -21.63, bz: -6.17 }, // hub → gym(再规划新增:运动馆枢纽直达 ≈12m,原 hab→gym 短廊取消)
    { ax: 10.15, az: -2.90, bx: 22.18, bz: -6.34 },   // hub → lab(放射支廊:枢纽换乘直达实验室)
    { ax: 24.12, az: -20.27, bx: 26.18, bz: -13.77 }, // green → lab(工作区高频直连:温室—实验室)
    { ax: 26.08, az: 3.54, bx: 27.01, bz: -2.03 },    // lib → lab(短直连)
    { ax: -27.01, az: 9.11, bx: -39.5, bz: -1.9 },    // hab → workshop(维修车间气密连廊)【门对位修复 2026-12-03:B 端原落在车间东墙实墙段(局部 z 3.72),与墙上门口(局部 z≈0.1)错位交叉;改到 (-39.5,-1.9)=车间局部 (6.5, 0.1),正对门口】
    { ax: -15.73, az: -24.23, bx: -16.96, bz: -25.34 } // dine → 辐射避难所(短颈对接:避难所已移至贴餐厅穹顶,入口塔与廊口密封直达,太阳风暴时不出室外即可进入)
  ];

  MARS.buildDome = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    scene.add(group);
    var dome = { group: group };

    /* ================= 气阀门注册表 =================
     * 拱廊两端 8 扇感应滑门(kind:'portal')+ 主气闸内门('inner')/
     * 外门('outer')。门对象:{x,z,kind,open(0..1),ctl(强制目标|null),
     * panelL/R,baseLX/RX,lampMat}。dome.update 每帧按感应/强制驱动
     * 开合;碰撞在 utils.js 的 hitObstacle 里读 ZONES.doors。
     * 规则:室内门对人/机器人/宠物都感应开启;气闸外门只认人/机器人
     * (宠物不触发、且永远被挡——宠物不出舱)。 */
    var doorList = [];
    var doorByKey = {};
    function registerDoor(d) {
      doorList.push(d);
      if (d.key) doorByKey[d.key] = d;
      return d;
    }
    MARS.setDoorCtl = function (key, val) {
      var d = doorByKey[key];
      if (d) d.ctl = val;
    };
    MARS.doorState = function (key) {
      var d = doorByKey[key];
      return d ? d.open : 0;
    };
    MARS.doorObj = function (key) { return doorByKey[key] || null; };
    /* 供 dome 之外建造的门登记使用(facilities.js 宇航服维护间:
     * 直达主区的感应门 + 维护间自带气阀的内/外阀门)—— 登记进同
     * 一张 doorList,仍由 dome.update 统一驱动、ZONES.doors 统一碰撞 */
    MARS.registerDoor = registerDoor;
    dome.doors = doorList;

    var mFrame = new THREE.MeshStandardMaterial({ color: 0xb8bec8, roughness: 0.24, metalness: 0.92 });
    var mFrameDark = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.42, metalness: 0.8 });

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
      return obj;
    }

    /* ================= 菲涅尔玻璃 =================
     * 视线越斜反射越强:正对时几乎全透(基础 alpha 0.055),
     * 掠射时 alpha 升到 ~0.6 并混入地平线天光色 + 太阳镜面高光——
     * 远看是镜面穹顶,凑近能看透内部。穹壳与拱廊管共用此工厂,
     * uniforms 在 dome.update 里跟真实太阳方向/昼夜联动。 */
    dome.glassMats = [];
    function makeGlassMat(tintHex) {
      var m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: {
          uTint: { value: new THREE.Color(tintHex) },
          uHorizon: { value: new THREE.Color(0xd98d5c) },
          uSunDir: { value: new THREE.Vector3(0.55, 0.42, -0.72) },
          uSunI: { value: 1.0 }
        },
        vertexShader: [
          'varying vec3 vN; varying vec3 vW;',
          'void main(){',
          '  vN = normalize(mat3(modelMatrix) * normal);',
          '  vec4 wp = modelMatrix * vec4(position, 1.0);',
          '  vW = wp.xyz;',
          '  gl_Position = projectionMatrix * viewMatrix * wp;',
          '}'
        ].join('\n'),
        fragmentShader: [
          'uniform vec3 uTint, uHorizon, uSunDir;',
          'uniform float uSunI;',
          'varying vec3 vN; varying vec3 vW;',
          'void main(){',
          '  vec3 N = normalize(vN);',
          '  if (!gl_FrontFacing) N = -N;',
          '  vec3 V = normalize(cameraPosition - vW);',
          '  float ndv = abs(dot(N, V));',
          '  float fres = pow(1.0 - ndv, 3.0);',
          '  vec3 R = reflect(-V, N);',
          '  float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 90.0);',
          '  vec3 col = uTint * 0.55 + uHorizon * fres * 0.60;',
          '  col += vec3(1.0, 0.96, 0.88) * spec * 1.35 * uSunI;',
          '  float alpha = mix(0.055, 0.60, fres) + spec * 0.30 * uSunI;',
          '  gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.85));',
          '}'
        ].join('\n')
      });
      dome.glassMats.push(m);
      return m;
    }
    dome.pools = [];    // 暖光池(地板加色光斑)
    dome.blooms = [];   // 吊灯光晕(伪泛光 sprite)
    dome.lampLights = [];   // 吊灯点光源(随昼夜调强)

    /* ================= 每座穹顶 ================= */
    DOMES.forEach(function (D) {
      var R = D.R;

      /* ---- 地基裙环 + 发光灯带 ---- */
      (function () {
        var skirt = new THREE.Mesh(
          new THREE.CylinderGeometry(R + 0.55, R + 0.85, 1.1, 48, 1, true),
          MARS.matLambert(T.regolithPrint || T.metal, { side: THREE.DoubleSide })
        );
        skirt.position.set(D.x, -0.12, D.z);
        skirt.castShadow = true; skirt.receiveShadow = true;
        group.add(skirt);
        var band = new THREE.Mesh(
          new THREE.CylinderGeometry(R + 0.56, R + 0.56, 0.16, 48, 1, true),
          MARS.matBasic(null, { color: 0x9fe0ff, side: THREE.DoubleSide })
        );
        band.position.set(D.x, 0.30, D.z);
        group.add(band);
        (dome.bands = dome.bands || []).push(band);
        /* 裙环积灰:上沿水平面蒙一圈尘膜(贴图斑驳,不是均匀色块) */
        var dustRing = new THREE.Mesh(
          new THREE.CylinderGeometry(R + 0.58, R + 0.72, 0.34, 48, 1, true),
          new THREE.MeshLambertMaterial({
            map: T.dustFilm, transparent: true, opacity: 0.85,
            depthWrite: false, side: THREE.DoubleSide
          })
        );
        dustRing.position.set(D.x, 0.36, D.z);
        dustRing.renderOrder = 2;
        dustRing.raycast = function () { };   // 纯视觉层,不拦截点击/悬停射线
        group.add(dustRing);
      })();

      /* ---- 蜂巢地板 ---- */
      (function () {
        var tex = T.hexFloor.clone();
        tex.needsUpdate = true;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(R / 1.8, R / 1.8);
        var floor = new THREE.Mesh(
          new THREE.CircleGeometry(R - 0.12, 48),
          new THREE.MeshLambertMaterial({ map: tex })
        );
        floor.rotation.x = -Math.PI / 2;
        floor.position.set(D.x, F, D.z);
        floor.receiveShadow = true;
        group.add(floor);
        // 边缘发光环
        var rim = new THREE.Mesh(
          new THREE.TorusGeometry(R - 0.34, 0.03, 6, 64),
          MARS.matBasic(null, { color: 0x74d0ee })
        );
        rim.geometry.rotateX(Math.PI / 2);
        rim.position.set(D.x, F + 0.03, D.z);
        group.add(rim);
      })();

      /* ---- 玻璃穹壳(菲涅尔:斜看镜面/正看透明 + 淡格线,温室用淡绿玻璃)---- */
      (function () {
        var geo = new THREE.SphereGeometry(R, 44, 24, 0, Math.PI * 2, 0, Math.PI / 2);
        var glass = new THREE.Mesh(geo, makeGlassMat(D.key === 'green' ? 0xa9e2c6 : 0xbfe4f5));
        glass.position.set(D.x, F, D.z);
        glass.renderOrder = 10;
        group.add(glass);
        var lineTex = T.domeLine.clone();
        lineTex.needsUpdate = true;
        lineTex.wrapS = lineTex.wrapT = THREE.RepeatWrapping;
        lineTex.repeat.set(R / 1.55, R / 3.4);
        var lines = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
          map: lineTex, transparent: true, opacity: 0.5,
          side: THREE.DoubleSide, depthWrite: false
        }));
        lines.position.set(D.x, F + 0.04, D.z);
        lines.scale.setScalar(1.003);
        lines.renderOrder = 11;
        group.add(lines);
      })();

      /* ---- 中央吊灯 + 室内主光 ---- */
      (function () {
        var lampY = F + (D.key === 'hub' ? 7.6 : R * 0.62);
        var apexY = F + R - 0.05;              // 骨架拆除后吊杆直接挂到玻璃穹顶内侧
        var rodLen = apexY - lampY;
        var rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, rodLen, 6), mFrameDark);
        rod.position.set(D.x, lampY + rodLen / 2, D.z);
        group.add(rod);
        var ring = new THREE.Mesh(
          new THREE.TorusGeometry(D.key === 'hub' ? 2.6 : 1.9, 0.09, 8, 40),
          MARS.matBasic(null, { color: 0xffe2b0 })
        );
        ring.geometry.rotateX(Math.PI / 2);
        ring.position.set(D.x, lampY, D.z);
        group.add(ring);
        /* 暖光池:r159 物理光单位 + decay 2 真衰减——光在地板中心最亮、
           向边缘平方衰减成一汪暖色光池,与穹外火星冷光形成冷暖对比。
           强度按 I = 照度 × h² 倒推(地面中心照度 ≈1.35),夜间在 update 里再放大。 */
        var lampH = D.key === 'hub' ? 7.6 : R * 0.62;
        var light = new THREE.PointLight(0xffd9a8, 1.35 * lampH * lampH, R * 2.9, 2);
        light.position.set(D.x, lampY + 0.4, D.z);
        group.add(light);
        dome.lampLights.push({ light: light, base: 1.35 * lampH * lampH });
        /* 光池光斑(加色径向渐变贴地):点光照亮的是 Lambert 地板,
           光斑再补一层柔和的暖色晕,池边过渡不生硬 */
        var pool = new THREE.Mesh(
          new THREE.CircleGeometry(R * 0.62, 36),
          new THREE.MeshBasicMaterial({
            map: T.poolGlow, color: 0xffbe78, transparent: true, opacity: 0.20,
            blending: THREE.AdditiveBlending, depthWrite: false
          })
        );
        pool.rotation.x = -Math.PI / 2;
        pool.position.set(D.x, F + 0.02, D.z);
        pool.renderOrder = 3;
        pool.raycast = function () { };   // 光斑不拦截射线(下面的全息台/地板照常可点)
        group.add(pool);
        dome.pools.push(pool);
        /* 吊灯光晕(伪泛光):一枚加色 sprite 挂在灯环处,夜间最明显 */
        var bloom = new THREE.Sprite(new THREE.SpriteMaterial({
          map: T.poolGlow, color: 0xffd9a0, transparent: true, opacity: 0.16,
          blending: THREE.AdditiveBlending, depthWrite: false
        }));
        bloom.position.set(D.x, lampY, D.z);
        bloom.scale.set(R * 0.85, R * 0.85, 1);
        bloom.raycast = function () { };
        group.add(bloom);
        dome.blooms.push(bloom);
      })();
    });

    /* ================= 主枢纽内部(hub)================= */
    var holoMars;
    (function buildHub() {
      var H = DOMES[0];
      /* 枢纽室内单独成组:主循环按相机距离整体显隐(远近分级),
         穹壳/地板/吊灯/门/气闸都在 group 里,不受影响 */
      var hubInterior = new THREE.Group();
      group.add(hubInterior);
      dome.hubInterior = hubInterior;
      /* —— 全息投影台 —— */
      var holo = new THREE.Group();
      holo.position.set(0, F, 0);
      hubInterior.add(holo);
      var base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 24), mFrameDark);
      base.position.y = 0.25;
      base.castShadow = true; base.receiveShadow = true;
      holo.add(base);
      var rim = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.045, 6, 32), MARS.matBasic(null, { color: 0x74d0ee }));
      rim.geometry.rotateX(Math.PI / 2);
      rim.position.y = 0.51;
      holo.add(rim);
      var coneMat = new THREE.MeshBasicMaterial({
        color: 0x8fe8ff, transparent: true, opacity: 0.10,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      var cone = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.4, 24, 1, true), coneMat);
      cone.position.y = 0.51 + 1.2;
      cone.rotation.x = Math.PI;
      holo.add(cone);
      /* 全息火星:必须用球面几何 + 等距圆柱贴图(T.marsGlobe)。
       * 旧版拿圆盘照片(黑底半球图)贴二十面体,照片四角的黑色
       * 太空被裹上球面,转到哪儿都有一块黑斑 —— 不是全息影像
       * 该有的样子,纯粹是贴图用错了投影。 */
      holoMars = new THREE.Mesh(
        new THREE.SphereGeometry(0.52, 40, 28),
        new THREE.MeshBasicMaterial({ map: T.marsGlobe, transparent: true, opacity: 0.92 })
      );
      holoMars.position.y = 0.51 + 2.1;
      holo.add(holoMars);
      /* 全息辉光壳:略大的背面球,青蓝加色薄晕 —— 全息投影的体积感 */
      var holoGlow = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 32, 22),
        new THREE.MeshBasicMaterial({
          color: 0x6fd4ff, transparent: true, opacity: 0.10,
          blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide
        })
      );
      holoGlow.position.y = 0.51 + 2.1;
      holoGlow.raycast = function () { };
      holo.add(holoGlow);
      dome.holoGlow = holoGlow;
      var holoRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.8, 0.02, 6, 40),
        MARS.matBasic(null, { color: 0x9fe0ff })
      );
      holoRing.geometry.rotateX(Math.PI / 2.6);
      holoRing.position.y = 0.51 + 2.1;
      holo.add(holoRing);
      tag(base, 'about', '基地全息台 · 关于我');
      tag(cone, 'about', '基地全息台 · 关于我');
      tag(holoMars, 'about', '基地全息台 · 关于我');
      dome.holoMars = holoMars;

      /* —— 中央图案圆盘 + 辐射灯带 —— */
      var disc = new THREE.Mesh(
        new THREE.CircleGeometry(4.6, 48),
        new THREE.MeshLambertMaterial({ map: T.floorRing })
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = F + 0.012;
      disc.receiveShadow = true;
      tag(disc, 'about', '基地全息台 · 关于我');
      hubInterior.add(disc);
      var dirs = [[0, 1], [1, 0], [0, -1], [-1, 0]];
      dirs.forEach(function (d) {
        var strip = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 6.2), MARS.matBasic(null, { color: 0x74d0ee }));
        strip.rotation.x = -Math.PI / 2;
        strip.rotation.z = Math.atan2(d[0], d[1]);
        strip.position.set(d[0] * 7.6, F + 0.011, d[1] * 7.6);
        hubInterior.add(strip);
      });

      /* —— 地球纪念树 —— */
      var tree = new THREE.Group();
      tree.position.set(-3.6, F, -3.4);
      hubInterior.add(tree);
      var bed = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 0.45, 18), mFrameDark);
      bed.position.y = 0.22;
      bed.castShadow = true; bed.receiveShadow = true;
      tree.add(bed);
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 2.2, 10), MARS.matLambert(T.wood));
      trunk.position.y = 1.5;
      trunk.castShadow = true;
      tree.add(trunk);
      // 树冠:侧枝 + 单叶簇(分叶不糊团,叶面带叶脉 PBR 材质)
      var treeRng = MARS.rng(77031);
      [[0, 3.0, 0, 0.95], [0.62, 2.75, 0.36, 0.66], [-0.58, 2.85, -0.32, 0.70], [0.16, 2.6, -0.62, 0.55]].forEach(function (s, ci) {
        if (ci > 0) {
          var bFrom = new THREE.Vector3(0, 2.2, 0), bTo = new THREE.Vector3(s[0], s[1], s[2]);
          var bDir = bTo.clone().sub(bFrom);
          var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, bDir.length(), 7), MARS.matLambert(T.wood));
          branch.position.copy(bFrom).add(bTo).multiplyScalar(0.5);
          branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.normalize());
          branch.castShadow = true;
          tree.add(branch);
        }
        var cluster = MARS.botany.leafCluster(treeRng, { count: 17, radius: s[3] * 0.8, leafLen: 0.34 });
        cluster.position.set(s[0], s[1], s[2]);
        tree.add(cluster);
      });

      /* —— 环凳 ×4 —— */
      [[5.6, 2.6], [-5.6, 2.6], [4.0, -4.3], [-4.0, -4.3]].forEach(function (p) {
        var b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.7), MARS.matLambert(T.metal));
        b.position.set(p[0], F + 0.46, p[1]);
        b.rotation.y = Math.atan2(-p[0], -p[1]);
        b.castShadow = true; b.receiveShadow = true;
        hubInterior.add(b);
        [-0.8, 0.8].forEach(function (o) {
          var leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.46, 0.44), mFrameDark);
          leg.position.set(p[0] + Math.cos(b.rotation.y) * o, F + 0.23, p[1] - Math.sin(b.rotation.y) * o);
          hubInterior.add(leg);
        });
      });

      /* —— 壁挂信息屏 ×2(动态基地状态)—— */
      var screenTexes = [];
      [40, 200].forEach(function (phiDeg) {
        var a = phiDeg * Math.PI / 180;
        var px = Math.cos(a) * 9.3, pz = Math.sin(a) * 9.3;
        var back = new THREE.Mesh(new THREE.BoxGeometry(4.3, 2.3, 0.04), mFrameDark);   // 【纸薄化 2026-12-03】信息屏背壳 0.12 → 0.04
        back.position.set(px * 1.06, F + 2.9, pz * 1.06);
        back.lookAt(0, F + 2.9, 0);
        hubInterior.add(back);
        var cv = document.createElement('canvas');
        cv.width = 1536; cv.height = 768;   // 【分辨率修复 2026-12-03】384×192 贴 4.0×2.0m 屏只有 96 px/m → ×4;绘制入口 setTransform(×4)
        var tex = new THREE.CanvasTexture(cv);
        tex.anisotropy = 8;
        tex.colorSpace = THREE.SRGBColorSpace;
        var scr = new THREE.Mesh(
          new THREE.PlaneGeometry(4.0, 2.0),
          new THREE.MeshBasicMaterial({ map: tex })
        );
        scr.position.set(px, F + 2.9, pz);
        scr.lookAt(0, F + 2.9, 0);
        hubInterior.add(scr);
        screenTexes.push({ ctx: cv.getContext('2d'), tex: tex });
      });
      dome.screens = screenTexes;
    })();

    /* ================= 气阀门扇工厂 =================
     * 双扇对开滑门:门板(金属板 + 青色观察窗条 + 底部警示条)沿本地
     * x 滑入门仓。开度 e∈[0,1] 时门板中心 = baseX ± travel*e。 */
    function makeDoorPanel(w, h) {
      var g = new THREE.Group();
      var plate = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14), MARS.matLambert(T.plate));
      plate.position.y = h / 2;
      plate.castShadow = true;
      g.add(plate);
      var win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.82, 0.20, 0.16), MARS.matBasic(null, { color: 0x9fe0ff }));
      win.position.y = h * 0.70;
      g.add(win);
      var warn = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, 0.16), MARS.matLambert(T.hazard));
      warn.position.y = 0.14;
      g.add(warn);
      return g;
    }

    /* ================= 门框(拱廊两端,带感应滑门)=================
     * 真开口:立柱 + 门楣拼框(不再用整块假洞),两侧门仓盒收纳滑开
     * 的门板;门顶状态灯随开合变色(绿=全开/琥珀=动作中/红=关闭)。 */
    function addPortal(x, z, yaw) {
      var p = new THREE.Group();
      p.position.set(x, F, z);
      p.rotation.y = yaw;
      group.add(p);
      [-1.36, 1.36].forEach(function (sx) {          // 立柱(开口宽 2.3)
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.0, 0.45), mFrame);
        col.position.set(sx, 1.5, 0);
        col.castShadow = true;
        p.add(col);
        var pocket = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.62, 0.52), mFrameDark);
        pocket.position.set(sx > 0 ? 2.05 : -2.05, 1.31, 0);
        pocket.castShadow = true;
        p.add(pocket);
      });
      var lintel = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.5, 0.45), mFrame);
      lintel.position.set(0, 2.75, 0);
      lintel.castShadow = true;
      p.add(lintel);
      // 顶部灯带 + 两侧立柱光条
      var top = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.1, 0.5), MARS.matBasic(null, { color: 0x9fe0ff }));
      top.position.set(0, 3.05, 0);
      p.add(top);
      [-1.6, 1.6].forEach(function (sx) {
        var edge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.5, 0.06), MARS.matBasic(null, { color: 0x74d0ee }));
        edge.position.set(sx, 1.35, 0.24);
        p.add(edge);
      });
      // 双扇滑门 + 状态灯
      var panelL = makeDoorPanel(1.19, 2.44);
      panelL.position.set(-0.595, 0.02, 0);
      p.add(panelL);
      var panelR = makeDoorPanel(1.19, 2.44);
      panelR.position.set(0.595, 0.02, 0);
      p.add(panelR);
      var lampMat = new THREE.MeshBasicMaterial({ color: 0xff5545 });
      var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.10, 0.10), lampMat);
      lamp.position.set(0, 3.16, 0.2);
      p.add(lamp);
      // 门口密封圈框(两面,与穿壳法兰垫圈同款 —— 全基地统一)
      [-0.26, 0.26].forEach(function (zo) {
        var gf = gasketFrame(2.3, 2.5);
        gf.position.set(0, 0.02, zo);
        p.add(gf);
      });
      registerDoor({
        x: x, z: z, kind: 'portal', key: null,
        open: 0, ctl: null, target: 0,
        panelL: panelL, panelR: panelR, baseLX: -0.595, baseRX: 0.595, travel: 1.24,
        lampMat: lampMat
      });
      return p;
    }

    /* ---------- 门口密封圈框(矩形门洞统一)----------
     * 与穿壳法兰的圆形垫圈同一材质(mSealDark)、同一条宽(0.1):
     * 拱廊门框、气闸内外门等矩形门洞在开口四周贴一圈密封条,
     * 门框两面都有 —— 全基地门口密封圈的样式/颜色/尺寸统一,
     * 不再有的门口有、有的门口没有。 */
    function gasketFrame(w, h) {
      var grp = new THREE.Group();
      [-1, 1].forEach(function (s) {
        var v = new THREE.Mesh(MARS.sharedBox(), mSealDark);
        v.scale.set(0.1, h, 0.08);
        v.position.set(s * (w / 2 + 0.02), h / 2, 0);
        v.receiveShadow = true;
        grp.add(v);
      });
      var tp = new THREE.Mesh(MARS.sharedBox(), mSealDark);
      tp.scale.set(w + 0.14, 0.1, 0.08);
      tp.position.set(0, h + 0.02, 0);
      tp.receiveShadow = true;
      grp.add(tp);
      var bt = new THREE.Mesh(MARS.sharedBox(), mSealDark);
      bt.scale.set(w + 0.14, 0.08, 0.08);
      bt.position.set(0, 0.01, 0);
      bt.receiveShadow = true;
      grp.add(bt);
      return grp;
    }

    /* ---------- 穿壳密封法兰 + 内侧舱壁框 ----------
     * 每条拱廊在穿过穹壳处套一圈密封法兰:套环抱住管体、内外两片
     * 环形压板夹住壳面、黑色密封圈贴管、环周螺栓收紧 —— 管子与
     * 穹壳之间不留可见缝隙;穹顶内侧的连接口再加一道舱壁门框
     * (门框在壳内面、感应门在其后,成完整的气密舱壁)。
     * 非穹顶端(维修车间外墙 / 避难所入口塔)只装法兰贴墙收口。 */
    var mSeal = MARS.matLambert(T.metal, { side: THREE.DoubleSide });
    var mSealDark = MARS.matLambert(T.metalDark, { side: THREE.DoubleSide });
    function addSealFlange(px, pz, yaw, tubeR, axisH) {
      var g = new THREE.Group();
      g.position.set(px, axisH, pz);
      g.rotation.y = yaw;
      group.add(g);
      var sleeve = new THREE.Mesh(new THREE.CylinderGeometry(tubeR + 0.18, tubeR + 0.18, 0.56, 24, 1, true), mSeal);
      sleeve.geometry.rotateX(Math.PI / 2);
      sleeve.castShadow = true;
      g.add(sleeve);
      [-0.29, 0.29].forEach(function (zo) {
        var plate = new THREE.Mesh(new THREE.RingGeometry(tubeR - 0.02, tubeR + 0.38, 24), mSeal);
        plate.position.z = zo;
        plate.castShadow = true;
        g.add(plate);
      });
      var gasket = new THREE.Mesh(new THREE.TorusGeometry(tubeR + 0.045, 0.05, 8, 28), mSealDark);
      g.add(gasket);
      var nB = tubeR > 2 ? 10 : 8;
      for (var bi = 0; bi < nB; bi++) {
        var ba = bi / nB * Math.PI * 2;
        var bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.64, 6), mSealDark);
        bolt.geometry.rotateX(Math.PI / 2);
        bolt.position.set(Math.cos(ba) * (tubeR + 0.25), Math.sin(ba) * (tubeR + 0.25), 0);
        g.add(bolt);
      }
    }
    function addBulkhead(px, pz, yaw) {
      /* 内侧舱壁围壁(coaming):粗环箍在壳内面绕住管口,与法兰内压板
       * 一起把穿壳口收成完整的气密舱壁;其后的感应门框即舱壁门框 */
      var ring = new THREE.Mesh(new THREE.TorusGeometry(1.92, 0.17, 10, 28), mFrame);
      ring.position.set(px, F + 0.55, pz);
      ring.rotation.y = yaw;
      ring.castShadow = true;
      group.add(ring);
    }
    function sealTubeEnd(ex, ez, yaw) {
      var best = null, bestScore = 1e9;
      for (var i = 0; i < DOMES.length; i++) {
        var D = DOMES[i];
        var d = Math.hypot(ex - D.x, ez - D.z);
        if (d < D.R + 0.6 && d > D.R - 3.2) {
          var sc = Math.abs(d - D.R);
          if (sc < bestScore) { bestScore = sc; best = { D: D, d: d }; }
        }
      }
      if (best) {
        var ux = (ex - best.D.x) / best.d, uz = (ez - best.D.z) / best.d;
        var cxp = best.D.x + ux * best.D.R, czp = best.D.z + uz * best.D.R;
        addSealFlange(cxp, czp, yaw, 1.62, F + 0.55);
        addBulkhead(cxp - ux * 0.36, czp - uz * 0.36, yaw);
      } else {
        addSealFlange(ex, ez, yaw, 1.62, F + 0.55);
      }
    }

    /* ================= 透明拱廊 ================= */
    TUBES.forEach(function (tb) {
      var dx = tb.bx - tb.ax, dz = tb.bz - tb.az;
      var len = Math.hypot(dx, dz);
      var yaw = Math.atan2(dx, dz);   // 管轴方向
      var cx = (tb.ax + tb.bx) / 2, cz = (tb.az + tb.bz) / 2;

      // 玻璃管(整圆,下半被地板盖住;与穹壳同一菲涅尔玻璃)
      var tubeGeo = new THREE.CylinderGeometry(1.62, 1.62, len + 0.9, 18, 1, true);
      var tube = new THREE.Mesh(tubeGeo, makeGlassMat(0xbfe4f5));
      tube.rotation.z = Math.PI / 2;
      tube.rotation.y = yaw + Math.PI / 2;   // 圆柱预转90°后必须补偿,管轴才对准走廊方向
      tube.position.set(cx, F + 0.55, cz);
      tube.renderOrder = 9;
      group.add(tube);
      // 格线
      var lineTex = T.domeLine.clone();
      lineTex.needsUpdate = true;
      lineTex.wrapS = lineTex.wrapT = THREE.RepeatWrapping;
      lineTex.repeat.set(Math.round(len / 1.6), 2);
      var tubeLines = new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({
        map: lineTex, transparent: true, opacity: 0.42,
        side: THREE.DoubleSide, depthWrite: false
      }));
      tubeLines.rotation.z = Math.PI / 2;
      tubeLines.rotation.y = yaw + Math.PI / 2;   // 与玻璃管同向
      tubeLines.position.set(cx, F + 0.55, cz);
      tubeLines.scale.set(1, 1.004, 1.004);
      tubeLines.renderOrder = 9;
      group.add(tubeLines);
      // 地板
      var floor = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.14, len + 0.9), MARS.matLambert(T.plate));
      floor.position.set(cx, F - 0.09, cz);
      floor.rotation.y = yaw;
      floor.receiveShadow = true;
      group.add(floor);
      // 环箍 + 两侧底部灯带
      var nRings = Math.max(2, Math.round(len / 1.6));
      for (var i = 0; i <= nRings; i++) {
        var t = i / nRings;
        var rx = tb.ax + dx * t, rz = tb.az + dz * t;
        var hoop = new THREE.Mesh(new THREE.TorusGeometry(1.63, 0.032, 6, 24), mFrame);
        hoop.rotation.x = 0;
        hoop.position.set(rx, F + 0.55, rz);
        hoop.rotation.y = yaw;
        hoop.castShadow = false;
        group.add(hoop);
      }
      [-1.15, 1.15].forEach(function (side) {
        var stripGeo = new THREE.BoxGeometry(0.09, 0.05, len + 0.9);
        var strip = new THREE.Mesh(stripGeo, MARS.matBasic(null, { color: 0x9fe0ff }));
        strip.position.set(cx + Math.cos(yaw) * side, F + 0.16, cz - Math.sin(yaw) * side);
        strip.rotation.y = yaw;
        group.add(strip);
      });
      // 两端门框
      addPortal(tb.ax, tb.az, yaw);
      addPortal(tb.bx, tb.bz, yaw + Math.PI);
      // 两端穿壳密封(法兰 + 内侧舱壁框)
      sealTubeEnd(tb.ax, tb.az, yaw);
      sealTubeEnd(tb.bx, tb.bz, yaw);
    });

    /* ================= 南侧主气闸 + 栈桥 ================= */
    var doorL, doorR, doorLightL, doorLightR;
    (function buildAirlock() {
      var air = new THREE.Group();
      air.position.set(0, 0, 11.6);
      group.add(air);
      // 通道筒体(z 11.6 中心,长 5.6 → 覆盖 8.8..14.4,玻璃壳 R11 → 出入口)
      var tube = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.15, 5.6, 24, 1, true), MARS.matLambert(T.metal, { side: THREE.DoubleSide }));
      tube.rotation.x = Math.PI / 2;
      tube.position.set(0, F + 1.35, 0);
      tube.castShadow = true;
      air.add(tube);
      var apad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.16, 5.6), MARS.matLambert(T.plate));
      apad.position.set(0, F - 0.1, 0);
      apad.receiveShadow = true;
      air.add(apad);
      [-1, 1].forEach(function (s) {
        var strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 5.0), MARS.matBasic(null, { color: 0x9fe0ff }));
        strip.position.set(s * 1.92, F + 2.35, 0);
        air.add(strip);
      });

      /* 内层主滑门(真开口框体 + 警示纹双扇,登记为气闸 inner 门) */
      var doorZ = -2.55;
      var frameParts = [];
      [-1.79, 1.79].forEach(function (sx) {          // 立柱(开口宽 3.0)
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.58, 4.3, 0.5), mFrame);
        col.position.set(sx, F + 2.15, doorZ + 0.42);
        col.castShadow = true;
        air.add(col);
        frameParts.push(col);
        var pocket = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.5, 0.56), mFrameDark);
        pocket.position.set(sx > 0 ? 2.55 : -2.55, F + 1.85, doorZ + 0.42);
        pocket.castShadow = true;
        air.add(pocket);
      });
      var lintelIn = new THREE.Mesh(new THREE.BoxGeometry(4.16, 0.9, 0.5), mFrame);
      lintelIn.position.set(0, F + 3.85, doorZ + 0.42);
      lintelIn.castShadow = true;
      air.add(lintelIn);
      frameParts.push(lintelIn);
      doorL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.3, 0.2), MARS.matLambert(T.hazard));
      doorL.position.set(-0.76, F + 1.85, doorZ);
      doorR = doorL.clone();
      doorR.position.x = 0.76;
      doorL.castShadow = doorR.castShadow = true;
      air.add(doorL, doorR);
      var lampMatInner = new THREE.MeshBasicMaterial({ color: 0xff5545 });
      doorLightL = lampMatInner; doorLightR = lampMatInner;
      [-1.58, 1.58].forEach(function (x) {
        var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), lampMatInner);
        lamp.position.set(x, F + 3.7, doorZ);
        air.add(lamp);
      });
      registerDoor({
        x: 0, z: 11.6 + doorZ, kind: 'inner', key: 'inner',
        open: 0, ctl: null, target: 0,
        panelL: doorL, panelR: doorR, baseLX: -0.76, baseRX: 0.76, travel: 1.5,
        lampMat: lampMatInner
      });
      // 内门密封圈框(两面,与穿壳法兰垫圈同款)
      [-0.29, 0.29].forEach(function (zo) {
        var gfI = gasketFrame(3.0, 3.3);
        gfI.position.set(0, F + 0.04, doorZ + 0.42 + zo);
        air.add(gfI);
      });
      /* 欢迎牌 */
      var signTex = (function () {
        var c = document.createElement('canvas'); c.width = 256; c.height = 48;
        var g = c.getContext('2d');
        g.fillStyle = '#101418'; g.fillRect(0, 0, 256, 48);
        g.fillStyle = '#8fd8f0'; g.font = 'bold 26px Consolas, monospace';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('MAYFLOWER', 128, 26);
        g.strokeStyle = '#8fd8f0'; g.lineWidth = 2; g.strokeRect(3, 3, 250, 42);
        var t = new THREE.CanvasTexture(c);
        t.magFilter = THREE.NearestFilter;
        return t;
      })();
      var sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 0.6),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      sign.position.set(0, F + 4.05, doorZ + 0.7);
      air.add(sign);
      frameParts.forEach(function (fp) { tag(fp, 'guide', '气闸大门 · 基地导览'); });
      tag(doorL, 'guide', '气闸大门 · 基地导览');
      tag(doorR, 'guide', '气闸大门 · 基地导览');
      tag(sign, 'guide', '气闸大门 · 基地导览');

      /* 外层门(真开口框体 + 双扇滑门,登记为气闸 outer 门)+ 栈桥坡道 */
      [-1.65, 1.65].forEach(function (sx) {          // 立柱(开口宽 2.8)
        var col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.8, 0.4), mFrame);
        col.position.set(sx, F + 1.9, 2.55);
        col.castShadow = true;
        air.add(col);
        tag(col, 'guide', '气闸大门 · 基地导览');
        var pocket = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.1, 0.52), mFrameDark);
        pocket.position.set(sx > 0 ? 2.3 : -2.3, F + 1.55, 2.55);
        pocket.castShadow = true;
        air.add(pocket);
      });
      var lintelOut = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.8, 0.4), mFrame);
      lintelOut.position.set(0, F + 3.4, 2.55);
      lintelOut.castShadow = true;
      air.add(lintelOut);
      tag(lintelOut, 'guide', '气闸大门 · 基地导览');
      var oPanelL = makeDoorPanel(1.44, 2.94);
      oPanelL.position.set(-0.71, F + 0.03, 2.55);
      air.add(oPanelL);
      var oPanelR = makeDoorPanel(1.44, 2.94);
      oPanelR.position.set(0.71, F + 0.03, 2.55);
      air.add(oPanelR);
      oPanelL.traverse(function (o) { if (o.isMesh) tag(o, 'guide', '气闸大门 · 基地导览'); });
      oPanelR.traverse(function (o) { if (o.isMesh) tag(o, 'guide', '气闸大门 · 基地导览'); });
      var lampMatOuter = new THREE.MeshBasicMaterial({ color: 0xff5545 });
      [-1.65, 1.65].forEach(function (sx) {
        var lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), lampMatOuter);
        lamp.position.set(sx, F + 3.62, 2.55);
        air.add(lamp);
      });
      registerDoor({
        x: 0, z: 11.6 + 2.55, kind: 'outer', key: 'outer',
        open: 0, ctl: null, target: 0,
        panelL: oPanelL, panelR: oPanelR, baseLX: -0.71, baseRX: 0.71, travel: 1.45,
        lampMat: lampMatOuter
      });
      // 外门密封圈框(两面,与穿壳法兰垫圈同款)
      [-0.24, 0.24].forEach(function (zo) {
        var gfO = gasketFrame(2.8, 2.9);
        gfO.position.set(0, F + 0.04, 2.55 + zo);
        air.add(gfO);
      });
      var ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 4.6), MARS.matLambert(T.plate));
      ramp.position.set(0, 0.36, 4.9);
      ramp.receiveShadow = true;
      air.add(ramp);
      var ramp2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 2.8), MARS.matLambert(T.plate));
      ramp2.position.set(0, 0.05, 8.4);
      ramp2.receiveShadow = true;
      air.add(ramp2);
      // 主气闸穿壳密封(与拱廊同标准):法兰套环抱住气闸筒体、压板夹住穹壳面
      addSealFlange(0, 11.0, 0, 2.15, F + 1.35);
    })();

    /* ================= 可行走区域(第一人称用)================= */
    MARS.TUBES = TUBES;   // 拱廊端点共享给小地图,消除双份定义
    MARS.ZONES = {
      circles: DOMES.map(function (D) {
        return { x: D.x, z: D.z, r: D.R - 0.7 };
      }),
      corridors: TUBES.map(function (t) {
        return { ax: t.ax, az: t.az, bx: t.bx, bz: t.bz, hw: 1.1 };
      }).concat([{ ax: 0, az: 8.8, bx: 0, bz: 17.0, hw: 1.85 }]),
      /* 增压区边界形状(utils.js regionInside 专用,与 corridors 的
       * 「可行走地面」口径分开):非穹顶增压空间(宇航服维护间等)
       * 由 facilities.js 往这里登记条带/旋转盒,补齐内外分界 */
      regionStrips: [],
      regionBoxes: [],
      outdoor: { x: 0, z: 0, r: 82 },   // 南延后勤保障区(能源区/水厂)纳入步行范围
      /* 家具障碍(#8 FPV 碰撞):{x,z,r,h} —— h=障碍高度(米)。
       * main.js 的碰撞只挡 h ≥ 0.8 的(高过膝盖迈不过去);
       * 矮障碍(环凳 0.55 / 茶几等)可以迈过,不挡路。
       * 坐标与 minimap 家具点位、living/library/cinema/greenhouse 布局一致。 */
      obstacles: [
        /* hub:全息台 / 地球树 / 环凳×4 / 信息屏墙 */
        { x: 0, z: 0, r: 1.55, h: 1.2 }, { x: -3.6, z: -3.4, r: 1.55, h: 2.6 },
        { x: 5.6, z: 2.6, r: 1.25, h: 0.55 }, { x: -5.6, z: 2.6, r: 1.25, h: 0.55 },
        { x: 4.0, z: -4.3, r: 1.25, h: 0.55 }, { x: -4.0, z: -4.3, r: 1.25, h: 0.55 },
        /* hab:沙发 / 床 / 工作台 / 电视墙 */
        { x: -22.9, z: 13.5, r: 1.9, h: 1.0 }, { x: -17.6, z: 17.1, r: 1.8, h: 0.9 },
        { x: -14.4, z: 11.2, r: 1.5, h: 1.1 }, { x: -24.0, z: 13.5, r: 1.2, h: 2.2 },
        /* lib:中央阅读桌 + 五排书架(东弧) */
        { x: 25, z: 10, r: 1.35, h: 0.95 },
        { x: 25 + Math.cos(-54 * Math.PI / 180) * 5.7, z: 10 + Math.sin(-54 * Math.PI / 180) * 5.7, r: 1.5, h: 2.0 },
        { x: 25 + Math.cos(-27 * Math.PI / 180) * 5.7, z: 10 + Math.sin(-27 * Math.PI / 180) * 5.7, r: 1.5, h: 2.0 },
        { x: 25 + Math.cos(0) * 5.7, z: 10, r: 1.5, h: 2.0 },
        { x: 25 + Math.cos(27 * Math.PI / 180) * 5.7, z: 10 + Math.sin(27 * Math.PI / 180) * 5.7, r: 1.5, h: 2.0 },
        { x: 25 + Math.cos(54 * Math.PI / 180) * 5.7, z: 10 + Math.sin(54 * Math.PI / 180) * 5.7, r: 1.5, h: 2.0 },
        /* cin:银幕 + 三排座椅(宽条用两圆近似)【2026-12-03 银幕内移后同步:幕面 -43.01 → -41.61】 */
        { x: 0, z: -42.4, r: 2.0, h: 3.0 },
        { x: -1.8, z: -40.2, r: 1.9, h: 1.0 }, { x: 1.8, z: -40.2, r: 1.9, h: 1.0 },
        { x: -1.8, z: -38.2, r: 1.9, h: 1.0 }, { x: 1.8, z: -38.2, r: 1.9, h: 1.0 },
        { x: -1.8, z: -36.2, r: 1.9, h: 1.0 }, { x: 1.8, z: -36.2, r: 1.9, h: 1.0 },
        /* green:四条栽培床 + 橘子树 + 水箱 */
        { x: 23.9, z: -25.5, r: 1.7, h: 1.0 }, { x: 20.1, z: -28.5, r: 1.7, h: 1.0 },
        { x: 25.6, z: -24.1, r: 1.7, h: 1.0 }, { x: 18.4, z: -29.9, r: 1.7, h: 1.0 },
        { x: 27.4, z: -28.3, r: 1.1, h: 2.2 }, { x: 25.5, z: -31.3, r: 1.3, h: 2.0 },
        /* dine:餐桌×4 + 出餐台 + 后厨操作台(世界坐标,由 dining.js 本地布局换算) */
        { x: -12.76, z: -17.37, r: 1.05, h: 0.85 }, { x: -7.48, z: -20.22, r: 1.05, h: 0.85 },
        { x: -13.32, z: -20.94, r: 1.05, h: 0.85 }, { x: -9.98, z: -23.18, r: 1.05, h: 0.85 },
        { x: -12.68, z: -23.55, r: 1.6, h: 1.0 }, { x: -15.60, z: -23.91, r: 0.8, h: 1.9 },
        { x: -13.42, z: -24.92, r: 1.5, h: 1.0 }, { x: -10.55, z: -26.45, r: 0.8, h: 2.05 },
        { x: -6.47, z: -22.35, r: 0.6, h: 1.3 },
        /* gym:攀岩墙 / 蹦床 / 篮架 / 储物柜 / 观众席 / 滑翔索立柱×2(世界坐标,与 gym.js 本地布局对应,GYAW=0) */
        { x: -29.8, z: -15.4, r: 2.8, h: 2.5 }, { x: -34.0, z: -9.5, r: 1.8, h: 0.9 },
        { x: -23.2, z: -8.5, r: 0.45, h: 3.0 }, { x: -35.5, z: -6.1, r: 1.7, h: 2.0 },
        { x: -36.15, z: -11.9, r: 1.5, h: 1.2 }, { x: -34.7, z: -2.6, r: 1.2, h: 1.2 },
        { x: -33.25, z: -4.3, r: 0.35, h: 3.4 }, { x: -26.35, z: -4.3, r: 0.35, h: 3.4 },
        /* 室外设施(与 base.js / rover.js 布局一致;此前室外 0 障碍,
         * EVA 巡逻与室外 FPV 都能穿模 —— 本次一并登记):
         * 补给箱×3 / 路灯×3 / 旗杆 / 邮箱 /
         * Cybertruck / 太阳能阵列 / 储能 / 天线 / 制氧站 / 反应堆×3 */
        { x: 15.5, z: 35.2, r: 0.62, h: 0.95 }, { x: 16.6, z: 36.2, r: 0.62, h: 0.95 },
        { x: 15.9, z: 35.8, r: 0.62, h: 0.95 },
        { x: 4.2, z: 20.5, r: 0.18, h: 3.2 }, { x: 13, z: 26, r: 0.18, h: 3.2 },
        { x: 28, z: 4, r: 0.18, h: 3.2 },
        { x: 6, z: 18, r: 0.15, h: 6.0 }, { x: 2.6, z: 19.5, r: 0.45, h: 1.4 },
        { x: -24, z: 25, r: 2.9, h: 1.8 },
        { x: 34, z: 17, r: 1.9, h: 7.0 },
        { x: 22, z: -39.5, r: 3.3, h: 2.9 },
        /* 后勤保障区(2026 布局重规划):能源区(西南南带)+ 水系统/生保区(东南南带) */
        { x: -30, z: -51, r: 4.8, h: 2.0 },   /* 能源区·太阳能阵列 */
        { x: -5, z: -52, r: 2.8, h: 2.3 },    /* 能源区·储能阵列 */
        { x: -5, z: -64, r: 2.6, h: 2.6 },    /* 能源区·变电/配电区 */
        { x: -38, z: -65, r: 3.1, h: 4.4 }, { x: -30, z: -65, r: 3.1, h: 4.4 },
        { x: -22, z: -65, r: 3.1, h: 4.4 },   /* 能源区·核电源站 ×3(防护堤内) */
        { x: 15, z: -45, r: 3.4, h: 2.6 },    /* 生命支持舱 */
        { x: 24, z: -63, r: 3.4, h: 3.4 },    /* 储水罐区 */
        { x: 26, z: -52, r: 2.8, h: 2.4 },    /* 水回收处理厂 */
        { x: 31, z: -57, r: 3.2, h: 3.0 },    /* 融冰净化厂 */
        { x: 42, z: -63, r: 3.0, h: 7.5 },    /* 水冰开采场·钻塔 */
        { x: 36, z: -59, r: 1.9, h: 1.9 },    /* 运水车 */
        /* 新设施:实验室(内)/ 维修车间 / 辐射避难所 / 宇航服维护间 */
        { x: 25.2, z: -5.2, r: 1.7, h: 1.1 }, { x: 30.8, z: -10.8, r: 1.7, h: 1.1 },
        { x: 28, z: -12.6, r: 1.6, h: 2.2 }, { x: 24.6, z: -11.4, r: 1.4, h: 2.4 },
        { x: -46, z: -2, r: 5.4, h: 4.2 },    /* 维修车间机库 */
        { x: -19.7, z: -27.8, r: 2.6, h: 1.6 },   /* 辐射避难所土埂(避难所贴餐厅穹顶、短颈廊直达;碰撞只算土埂,入口塔留给走廊通行) */
        /* 宇航服维护间(新址:枢纽南南西壳边,径向 -30°,中心
         * (-6.65,11.52),局部 +z 朝舱外):中央通道(直达门→除尘区→
         * 气阀舱)留空可达,两侧服架/保养台/墙体/气阀舱壁用小圈封锁;
         * 坐标由 facilities.js 局部布局按 (s=切向, d=径向) 换算 */
        { x: -8.29, z: 9.65, r: 1.0, h: 2.8 },    /* 维护间·服架 1(西墙) */
        { x: -8.94, z: 10.78, r: 1.0, h: 2.8 },   /* 维护间·服架 2(西墙) */
        { x: -4.57, z: 11.91, r: 0.95, h: 2.8 },  /* 维护间·保养台(东墙) */
        { x: -8.70, z: 9.76, r: 0.9, h: 2.8 },    /* 维护间·西墙(后段) */
        { x: -9.60, z: 11.32, r: 0.9, h: 2.8 },   /* 维护间·西墙(前段) */
        { x: -4.11, z: 12.41, r: 0.9, h: 2.8 },   /* 维护间·东墙(后段) */
        { x: -5.01, z: 13.97, r: 0.9, h: 2.8 },   /* 维护间·东墙(前段) */
        { x: -3.94, z: 10.83, r: 0.85, h: 2.8 },  /* 维护间·后墙东段(直达门旁) */
        { x: -7.41, z: 8.83, r: 0.85, h: 2.8 },   /* 维护间·后墙西段(直达门旁) */
        { x: -5.99, z: 14.27, r: 0.9, h: 2.8 },   /* 维护间·前墙东段(内阀旁) */
        { x: -9.36, z: 12.32, r: 0.9, h: 2.8 },   /* 维护间·前墙西段(内阀旁) */
        { x: -7.15, z: 14.99, r: 0.65, h: 2.6 },  /* 气阀舱·东壁 */
        { x: -9.40, z: 13.69, r: 0.65, h: 2.6 },  /* 气阀舱·西壁 */
        /* 星舰体系(starship.js):主着陆场全栈+捕获塔 / 备用场助推器+塔 / ISRU 工厂+罐区 */
        { x: -52, z: 50, r: 3.6, h: 26 }, { x: -43.5, z: 47, r: 1.7, h: 30 },
        { x: 38, z: -38, r: 3.4, h: 16 }, { x: 30.5, z: -35, r: 1.5, h: 15 },
        { x: -38, z: 56, r: 2.8, h: 5 }, { x: -41.4, z: 59.9, r: 2.6, h: 4 },
        { x: -34.4, z: 59.6, r: 2.6, h: 4 }
      ],
      /* 气阀门(动态障碍,utils.hitObstacle 读取):12 扇拱廊门 + 气闸内外门 */
      doors: doorList
    };

    /* ================= 帧更新 ================= */
    var t = 0, scrT = 0;
    var _glassHor = new THREE.Color(), _horDay = new THREE.Color(0xd98d5c), _horNight = new THREE.Color(0x2a1a20), _horScatter = new THREE.Color(0xe86a34);
    dome.update = function (dt) {
      t += dt;
      /* 菲涅尔玻璃 + 暖光池昼夜联动:太阳数据读 martiantime 的实时状态 */
      var ssD = MARS.sunState;
      if (ssD) {
        var dayD = ssD.dayF, sfD = MARS.dustStorm ? MARS.dustStorm.factor : 0;
        _glassHor.copy(_horNight).lerp(_horDay, dayD).lerp(_horScatter, ssD.glowF * 0.3 * dayD);
        (dome.glassMats || []).forEach(function (gm) {
          gm.uniforms.uSunDir.value.copy(ssD.dir);
          gm.uniforms.uSunI.value = dayD * (1 - sfD * 0.75);
          gm.uniforms.uHorizon.value.copy(_glassHor);
        });
        var nightBoost = 1 - dayD;   // 夜里暖光池对比最强,白天收敛
        (dome.pools || []).forEach(function (p) { p.material.opacity = 0.13 + nightBoost * 0.22; });
        (dome.blooms || []).forEach(function (b) { b.material.opacity = 0.10 + nightBoost * 0.20; });
        (dome.lampLights || []).forEach(function (L) { L.light.intensity = L.base * (0.82 + nightBoost * 0.55); });
      }
      holoMars.rotation.y += dt * 0.5;
      holoMars.position.y = 0.51 + 2.1 + Math.sin(t * 1.2) * 0.07;
      if (dome.holoGlow) dome.holoGlow.position.y = holoMars.position.y;   // 辉光壳跟随浮动
      // 地基灯带呼吸
      (dome.bands || []).forEach(function (b) {
        b.material.color.setHSL(0.54, 0.65, 0.55 + Math.sin(t * 0.8) * 0.08);
      });
      /* ---- 气阀门驱动:感应(2.4m 内有居民/访客)或强制(气闸顺序)----
       * 外门只认 person/robot:宠物凑近不触发,也永远过不去(碰撞层)。 */
      var actors = [];
      var cc = MARS.creatures;
      if (cc) {
        if (cc.aria) actors.push({ p: cc.aria.position, k: 'robot' });
        if (cc.robot) actors.push({ p: cc.robot.position, k: 'robot' });
        if (cc.dog) actors.push({ p: cc.dog.position, k: 'pet' });
        if (cc.eva) actors.push({ p: cc.eva.position, k: 'person' });
        if (cc.a3) actors.push({ p: cc.a3.position, k: 'person' });   // 指挥官换班后会走动,必须能感应开门
        if (cc.a2) actors.push({ p: cc.a2.position, k: 'person' });   // 女队员平时只在图书穹顶活动;被附身驾驶时也要能感应开门
        if (cc.server) actors.push({ p: cc.server.position, k: 'robot' });
        if (cc.chef) actors.push({ p: cc.chef.position, k: 'robot' });
      }
      if (MARS.fpvRef && MARS.fpvRef.on) actors.push({ p: MARS.fpvRef.pos, k: 'person' });
      doorList.forEach(function (d) {
        var target = 0;
        if (d.ctl !== null && d.ctl !== undefined) {
          target = d.ctl;
        } else {
          for (var ai = 0; ai < actors.length; ai++) {
            if (d.kind === 'outer' && actors[ai].k === 'pet') continue;
            var adx = actors[ai].p.x - d.x, adz = actors[ai].p.z - d.z;
            if (adx * adx + adz * adz < 2.4 * 2.4) { target = 1; break; }
          }
        }
        d.target = target;
        var rate = dt / 0.55;                       // 全开/全关约 0.55s
        d.open += MARS.clamp(target - d.open, -rate, rate);
        var e = d.open * d.open * (3 - 2 * d.open); // smoothstep 缓动
        d.panelL.position.x = d.baseLX - d.travel * e;
        d.panelR.position.x = d.baseRX + d.travel * e;
        if (d.lampMat) {
          d.lampMat.color.setHex(d.open > 0.9 ? 0x6cff9e :
            (d.open < 0.08 && target === 0 ? 0xff5545 : 0xffb03a));
        }
      });
      // 信息屏 ~4fps 刷新
      scrT += dt;
      if (scrT > 0.25) {
        scrT = 0;
        dome.screens.forEach(function (s, idx) {
          var g = s.ctx, W = 384, H = 192;
          g.setTransform(4, 0, 0, 4, 0, 0);
          var grad = g.createLinearGradient(0, 0, 0, H);
          grad.addColorStop(0, '#0c1822'); grad.addColorStop(1, '#101c14');
          g.fillStyle = grad; g.fillRect(0, 0, W, H);
          g.strokeStyle = '#1e3844'; g.lineWidth = 2; g.strokeRect(2, 2, W - 4, H - 4);
          g.fillStyle = '#8fd8f0'; g.font = 'bold 22px Consolas,monospace';
          g.fillText(idx === 0 ? 'BASE STATUS · 生命维持' : 'BASE STATUS · 能源', 18, 34);
          g.font = '15px Consolas,monospace';
          var jitter = function (v, j) { return v + (Math.sin(t * 3 + v) * j); };
          if (idx === 0) {
            /* 生命维持屏:气体读生保模型(MARS.lifeSupport,base.js 维护),
             * 水循环/储水/应急氧一并上屏 */
            var ls = MARS.lifeSupport;
            g.fillStyle = '#8ff0a4';
            g.fillText('O₂  ' + (ls ? ls.o2 : 20.9 + Math.sin(t) * 0.02).toFixed(2) + ' %', 18, 64);
            g.fillText('CO₂ ' + (ls ? ls.co2 : 0.04).toFixed(2) + ' %', 18, 90);
            g.fillText('PRESS ' + jitter(101.2, 0.3).toFixed(1) + ' kPa', 18, 116);
            if (ls) {
              g.fillText('H₂O 回收 ' + ls.recycle.toFixed(1) + ' % · 储水 ' +
                ls.waterLevel.toFixed(0) + ' % · 应急氧 ' + ls.o2Reserve.toFixed(0) + ' %', 18, 142);
            } else {
              g.fillText('H₂O 回收 97.4 %', 18, 142);
            }
            if (MARS.dustStorm && MARS.dustStorm.factor > 0.35) {
              g.fillStyle = '#ff9a5e';
              g.fillText('⚠ 沙尘暴 · 气闸锁闭建议', 18, 168);
            } else {
              g.fillStyle = '#8ff0a4';
              g.fillText('生保舱 · 水厂 运行正常', 18, 168);
            }
          } else {
            /* 能源屏:读 base.js 实时能源模型;每 6s 与「馈线负载」页轮换 */
            var en = MARS.energy;
            g.fillStyle = '#ffd98a';
            if (en && Math.floor(t / 6) % 2 === 1 && en.feeders) {
              g.font = 'bold 13px Consolas,monospace';
              g.fillText('馈线 FEEDERS · 能源区变电站', 18, 56);
              g.font = '11.5px Consolas,monospace';
              en.feeders.forEach(function (fd, fi) {
                var col = fi % 2, row = Math.floor(fi / 2);
                var fx = col === 0 ? 18 : 200, fy = 76 + row * 15;
                g.fillStyle = fd.on ? '#8ff0a4' : '#ff9a5e';
                g.fillText((fd.on ? '●' : '○') + ' ' + fd.name, fx, fy);
                g.fillStyle = '#ffd98a';
                g.fillText(fd.kw.toFixed(1) + ' kW', fx + 118, fy);
              });
              g.fillStyle = '#8fb8d8';
              g.fillText('电缆埋深 1.2 m · 检修井沿线布设', 18, 184);
            } else if (en) {
              g.fillText('核电 NUCLEAR ' + en.nuclearKW.toFixed(1) + ' kW', 18, 70);
              g.fillText('太阳能 SOLAR ' + en.solarKW.toFixed(1) + ' kW', 18, 98);
              g.fillText('负载 LOAD ' + en.loadKW.toFixed(1) + ' kW · 净 ' +
                (en.netKW >= 0 ? '+' : '') + en.netKW.toFixed(1), 18, 126);
              g.fillText('储能 SOC ' + en.soc.toFixed(0) + ' %', 18, 154);
              // SOC 条
              g.strokeStyle = '#3a5a2a'; g.lineWidth = 1;
              g.strokeRect(150, 143, 120, 10);
              g.fillStyle = en.soc > 30 ? '#8ff0a4' : '#ff9a5e';
              g.fillRect(151, 144, 118 * en.soc / 100, 8);
              if (en.stormMode) {
                g.fillStyle = '#ff9a5e';
                g.fillText('⚠ 沙尘暴 · 核电保底模式', 18, 180);
              }
            } else {
              g.fillText('能源模型启动中…', 18, 76);
            }
          }
          g.fillStyle = 'rgba(0,0,0,.10)';
          for (var y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
          s.tex.needsUpdate = true;
        });
      }
    };

    return dome;
  };
})();
