/* ============================================================
 * 火星小屋 · mars.js
 * 火星世界：地形 / 陨石坑 / 岩石 / 天空穹顶 / 星空 /
 *          太阳 / 地球（昏星）/ 火卫一 · 火卫二 / 沙尘 / 远山
 * 昼夜循环：world.applySun(ts) 由 main.js 每帧以真实火星时间驱动,
 *          天空渐变色 / 太阳亮核(火星日落偏蓝) / 星空亮度 /
 *          地球昏星可见度 全部随太阳高度角变化。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildMarsWorld = function (scene, renderer) {
    var T = MARS.tex;
    var rng = MARS.rng(20481024);
    var world = {};
    var group = new THREE.Group();
    scene.add(group);
    // 近景组：着陆动画的轨道阶段隐藏（只看深空+火星球）
    var near = new THREE.Group();
    group.add(near);
    world.near = near;

    /* ================= 地形 ================= */
    (function buildTerrain() {
      var SIZE = 260, SEG = 144;   // 144 段:顶点间距 ~1.8m,够画沙丘波纹
      var geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
      geo.rotateX(-Math.PI / 2);
      var pos = geo.attributes.position;
      var colors = new Float32Array(pos.count * 3);
      // MAYFLOWER:连续色带(杰泽罗铁锈色地表,低处偏暗红、高处亮尘)
      var ramp = [
        new THREE.Color(0x74371f),
        new THREE.Color(0x9c4e2c),
        new THREE.Color(0xbd6a3e),
        new THREE.Color(0xdd9660)
      ];
      var LIFT = new THREE.Color(0xffffff);   // 实拍地表照片作 map 时,顶点色只做大尺度明暗/色差,需提亮去饱和防双重压暗
      var DUST = new THREE.Color(0xc9a684);   // 压实土色(基地整平区顶点色渐变目标)
      for (var i = 0; i < pos.count; i++) {
        var x = pos.getX(i), z = pos.getZ(i);
        var h = MARS.terrainHeight(x, z);
        pos.setY(i, h);
        // 高度分档（-5..+7 → 0..3），并带随机抖动
        var t = MARS.clamp((h + 5) / 12, 0, 0.999);
        var bf = Math.min(2.999, Math.max(0, t * 3 + (rng() - 0.5) * 0.35));
        var bi = Math.floor(bf);
        var c = ramp[bi].clone().lerp(ramp[bi + 1], bf - bi);
        c.lerp(LIFT, 0.36).multiplyScalar(1.18);   // 提亮:照片本身带真实岩土色,顶点色退为高度色差
        c.r = Math.min(1, c.r); c.g = Math.min(1, c.g); c.b = Math.min(1, c.b);
        /* 地表微细节(烘进顶点色,贴合地形不起伏):
           · 沙丘波纹:两组不同方向的正弦条纹 × 噪声扰动,明暗 ±6%
           (原老着陆场(20,30)的烧蚀焦痕已随老着陆场拆除一并去除) */
        var rip = Math.sin(x * 0.52 + MARS.fbm(x * 0.045, z * 0.045, 2) * 10.0) * 0.6
          + Math.sin(z * 0.31 + x * 0.14) * 0.4;
        var det = 1 + rip * 0.055 + (rng() - 0.5) * 0.05;
        /* 基地压实土色:整平区略偏灰亮(碾压过的月壤感),按
           baseFlatFactor(与几何整平同源、带噪声边缘)渐隐到
           野外土色——俯瞰时基地像「整理过的地面」而不是一块
           边界分明的毯子 */
        var bfF = MARS.baseFlatFactor ? MARS.baseFlatFactor(x, z) : 1;
        if (bfF < 1) c.lerp(DUST, 0.13 * (1 - bfF));
        colors[i * 3] = c.r * det;
        colors[i * 3 + 1] = c.g * det;
        colors[i * 3 + 2] = c.b * det;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.computeVertexNormals();
      var mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        /* 实拍地表照片(毅力号 Mastcam-Z 全景裁切,textures.js 的 T.groundPhoto):
           照片本身作颜色 + 凹凸,顶点色只保留高度色差 */
        map: T.groundPhoto || null,
        bumpMap: T.groundPhoto || null,
        bumpScale: 0.5,
        flatShading: false,
        roughness: 1, metalness: 0
      });
      var terrain = new THREE.Mesh(geo, mat);
      terrain.receiveShadow = true;
      near.add(terrain);
      world.terrain = terrain;
    })();

    /* ================= Cybertruck 车辙(西南停车位后方两道胎印)=================
     * 巡逻车停在 (-24,25) 车头朝北,车辙从它后轮向南拖出 ~13m 后淡出:
     * 两条贴地暗带(宽 0.42m),逐段采样 terrainHeight 贴合地面,
     * 带 polygonOffset 防 z-fighting;远端随距离降低不透明度做不到单材质
     * 逐段变,故拆成近/远两段材质,远段更淡,模拟被风沙吹散。 */
    (function buildTracks() {
      var wheelX = [-25.08, -22.92];               // 后轮世界 x(车宽 ±1.08)
      function ribbon(x0, zFrom, zTo, opacity) {
        var pts = [];
        var N = 10;
        for (var i = 0; i <= N; i++) {
          var t = i / N, z = zFrom + (zTo - zFrom) * t;
          var x = x0 + Math.sin(t * 2.2) * 0.35 - t * 0.8;   // 轻微弧线,像开进来摆正
          pts.push([x, z]);
        }
        var posArr = [];
        for (var k = 0; k < N; k++) {
          var a = pts[k], b = pts[k + 1];
          var dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz);
          var nx = -dz / L * 0.21, nz = dx / L * 0.21;       // 法向半宽
          var y1 = MARS.terrainHeight(a[0], a[1]) + 0.035, y2 = MARS.terrainHeight(b[0], b[1]) + 0.035;
          posArr.push(a[0] - nx, y1, a[1] - nz, a[0] + nx, y1, a[1] + nz, b[0] + nx, y2, b[1] + nz);
          posArr.push(a[0] - nx, y1, a[1] - nz, b[0] + nx, y2, b[1] + nz, b[0] - nx, y2, b[1] - nz);
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
        g.computeVertexNormals();
        var m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({
          color: 0x5e2f1c, transparent: true, opacity: opacity,
          depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2
        }));
        m.renderOrder = 1;
        m.receiveShadow = true;
        near.add(m);
      }
      wheelX.forEach(function (x0) {
        ribbon(x0, 26.6, 33.5, 0.42);              // 近段:压痕深
        ribbon(x0, 33.5, 40.5, 0.20);              // 远段:被风沙吹淡
      });
    })();

    /* ================= 远山剪影（自然山脊,奥林帕斯风格）================= */
    (function buildMountains() {
      /* 大气透视:每条山脊按距离把本色向雾紫灰(0x9a7f8d)混合,
         越远越淡越偏蓝紫;再叠加场景雾,远近层次立刻分开 */
      var baseCol = new THREE.Color(0x7a4230);
      var hazeCol = new THREE.Color(0x9a7f8d);
      world.mtnMats = [];
      /* 每条山脊:沿走向拉长的锯齿棱线 + 三角截面,两端收窄(替代旧版五棱锥) */
      var ridges = [
        { x: -95, z: -105, w: 150, h: 46, a: 18 },
        { x: 70, z: -115, w: 110, h: 30, a: -25 },
        { x: 125, z: -60, w: 85, h: 22, a: 70 },
        { x: -130, z: 55, w: 120, h: 34, a: -60 },
        { x: -45, z: -135, w: 75, h: 18, a: 35 },
        { x: 115, z: 105, w: 95, h: 26, a: -15 }
      ];
      ridges.forEach(function (p) {
        var distC = Math.hypot(p.x, p.z);
        var hazeF = MARS.clamp((distC - 95) / 120, 0, 1) * 0.55;
        var mat = new THREE.MeshLambertMaterial({
          color: baseCol.clone().lerp(hazeCol, hazeF),
          flatShading: true, side: THREE.DoubleSide
        });
        world.mtnMats.push(mat);
        var N = 8, A = [], L = [], R = [];
        for (var i = 0; i <= N; i++) {
          var t = i / N;
          var taper = Math.pow(Math.sin(Math.PI * t), 0.75);        // 两端收窄
          var jag = (i === 0 || i === N) ? 0 : 0.55 + rng() * 0.45;  // 锯齿棱线
          var d = Math.max(p.w * 0.15 * taper, 0.5);                // 三角截面厚度
          var x = t * p.w - p.w / 2;
          A.push([x + (rng() - 0.5) * 4, p.h * taper * jag, (rng() - 0.5) * p.w * 0.06]);
          L.push([x, 0, -d + (rng() - 0.5) * 3]);
          R.push([x, 0, d + (rng() - 0.5) * 3]);
        }
        var pos = [];
        function tri(a, b, c) { pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); }
        for (var i = 0; i < N; i++) {
          tri(L[i], A[i], A[i + 1]); tri(L[i], A[i + 1], L[i + 1]);   // 北坡
          tri(R[i], A[i + 1], A[i]); tri(R[i + 1], R[i], A[i]);       // 南坡(反向绕序)
        }
        var g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        var m = new THREE.Mesh(g, mat);
        m.position.set(p.x, -6, p.z);
        m.rotation.y = p.a * Math.PI / 180;
        near.add(m);
      });
    })();

    /* ================= 岩石散布 ================= */
    (function buildRocks() {
      var geo = new THREE.DodecahedronGeometry(0.5, 0);
      var mat = new THREE.MeshStandardMaterial({ map: T.rock, flatShading: true, roughness: 1 });
      var N = 150;
      var inst = new THREE.InstancedMesh(geo, mat, N);
      var m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      var col = new THREE.Color();
      // 避让区:五座穹顶 / 发射场 / 太阳能 / 天线 / 储罐 / 巡逻车
      var AVOID = [
        { x: 0, z: 0, r: 30 },
        { x: -19.5, z: 13.5, r: 12 },   // 居住(随再规划修正,原为旧址 -25,10)
        { x: 25, z: 10, r: 10 },
        { x: 0, z: -36, r: 12 },        // 影院(随南移修正,原为旧址 0,-27)
        { x: 22, z: -27, r: 10 },   // 温室(hub 的 r30 只能盖住它一半)
        { x: 34, z: 17, r: 8 },
        { x: -29.8, z: -8.5, r: 11 },   // 运动馆(随再规划修正,原为旧址 -33,-16)
        { x: -52, z: 50, r: 16 },       // 主着陆场(外移后)
        { x: -38, z: 56, r: 11 },       // ISRU 燃料工厂(外移后)
        { x: -72, z: 50, r: 7 },        // 助推器回收架(外移后)
        { x: 31, z: 67, r: 16 },        // 备用着陆场(外移后;坪面按主台标准放大到 R13+裙边 16.2,避让半径与主台同为 16)
        { x: -24, z: 25, r: 8 },
        { x: -24, z: -57, r: 30 },  // 能源区整片(发电/储能/变电/核电)
        { x: 28, z: -56, r: 24 },   // 水系统与生命支持区整片
        { x: -46, z: -2, r: 10 },   // 维修车间
        { x: 28, z: -8, r: 10 }     // 科研实验室
      ];
      var placed = 0, guard = 0;
      while (placed < N && guard++ < 3000) {
        var x = (rng() * 2 - 1) * 118, z = (rng() * 2 - 1) * 118;
        var skip = false;
        for (var a = 0; a < AVOID.length; a++) {
          var av = AVOID[a];
          if (Math.hypot(x - av.x, z - av.z) < av.r) { skip = true; break; }
        }
        // 门前路径(栈桥口到巡逻车)留空
        if (Math.abs(x) < 6.5 && z > 16 && z < 33) skip = true;
        if (skip) continue;
        var y = MARS.terrainHeight(x, z);
        var s = 0.3 + rng() * rng() * 1.8;
        e.set(rng() * 0.6, rng() * Math.PI * 2, rng() * 0.6);
        q.setFromEuler(e);
        m4.compose(new THREE.Vector3(x, y + s * 0.28, z), q, new THREE.Vector3(s, s * (0.7 + rng() * 0.5), s));
        inst.setMatrixAt(placed, m4);
        col.setHex(0xffffff).multiplyScalar(0.75 + rng() * 0.45);
        inst.setColorAt(placed, col);
        placed++;
      }
      inst.castShadow = true; inst.receiveShadow = true;
      inst.count = placed;
      near.add(inst);
    })();

    /* ================= 天空穹顶（渐变 + 太阳光晕 + 火星蓝日落）================= */
    var sunDir = new THREE.Vector3(0.55, 0.42, -0.72).normalize();
    world.sunDir = sunDir;
    (function buildSky() {
      var skyMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uSun: { value: sunDir },
          uGlow: { value: 0 },                            // glowF:太阳贴地平线程度(applySun 驱动)
          uDayF: { value: 1 },                            // dayF:昼夜因子
          cHorizon: { value: new THREE.Color(0xd98d5c) }, // 地平线亮橙
          cMid: { value: new THREE.Color(0x8a4b36) },
          cTop: { value: new THREE.Color(0x241722) },    // 天顶暗紫黑
          cSunGlow: { value: new THREE.Color(0xfff1cf) },
          cSunset: { value: new THREE.Color(0x6f96c9) }, // 蓝色日落（真实火星现象）
          cScatter: { value: new THREE.Color(0xff5a26) }  // 日出日落散射橙红带
        },
        vertexShader: [
          'varying vec3 vW;',
          'void main(){',
          '  vW = (modelMatrix * vec4(position,1.)).xyz;',
          '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);',
          '}'
        ].join('\n'),
        fragmentShader: [
          'varying vec3 vW;',
          'uniform vec3 uSun;',
          'uniform float uGlow, uDayF;',
          'uniform vec3 cHorizon, cMid, cTop, cSunGlow, cSunset, cScatter;',
          'void main(){',
          '  vec3 d = normalize(vW);',
          '  float h = clamp(d.y, -1., 1.);',
          '  float s = max(dot(d, uSun), 0.);',
          // 地平线散射:太阳越贴地平线(uGlow↑),橙红带越宽越高
          '  float band = mix(0.35, 0.66, uGlow);',
          '  vec3 col = mix(cHorizon, cMid, smoothstep(0.0, band, h));',
          '  col = mix(col, cTop, smoothstep(mix(0.30, 0.44, uGlow), 0.85, h));',
          // 散射橙红带:贴地平线、朝太阳方位最强,日出日落时整圈泛红
          '  float horiz = pow(1. - abs(h), 3.);',
          '  col += cScatter * horiz * uGlow * (0.30 + 0.85 * pow(s, 2.)) * uDayF;',
          '  col += cSunGlow * pow(s, 120.) * 1.55;',  // 太阳亮核(更紧更亮)
          '  col += cSunset * pow(s, 6.) * (0.30 + uGlow * 1.25);', // 日落蓝晕(glowF 加重)
          '  col += vec3(.25,.12,.05) * pow(1.-abs(h), 6.) * .5;', // 地平线微亮
          '  gl_FragColor = vec4(col, 1.);',
          '}'
        ].join('\n')
      });
      var sky = new THREE.Mesh(new THREE.SphereGeometry(640, 32, 16), skyMat);
      group.add(sky);
      world.sky = sky;
      world.skyMat = skyMat;   // 供 applySun 昼夜驱动访问
    })();

    /* ================= 星空（大气稀薄，白天也可见）================= */
    (function buildStars() {
      var N = 900, arr = new Float32Array(N * 3), sz = new Float32Array(N);
      for (var i = 0; i < N; i++) {
        // 全天球均匀:轨道上各个方向都有星,只有火星本体挡住的那
        // 部分没有;地面视角里下半球的星被地形/星球本体遮挡,看不见
        // 基础半径 3800:星群每帧以相机为中心(world.update),并在
        // update 里按「相机到火星球心的距离」动态放大(scale):
        // 新版太空俯瞰相机离球心 4500–14000 m,固定 3800 时朝向
        // 火星的星点反而落在星球近表面(球心距−1900)之前、深度
        // 测试拦不住,盘面里透出星星=火星看着像透明的。动态半径
        // 恒把星点推到近表面之后(球体内部/后方),由火星球的深度
        // 写入挡住;上限钳在相机远裁面的 92%,防整群被远裁面裁掉
        var u = rng(), v = rng() * 2 - 1;
        var theta = u * Math.PI * 2, phi = Math.acos(v);
        var r = 3800;
        arr[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
        arr[i * 3 + 1] = Math.cos(phi) * r;
        arr[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
        sz[i] = 1 + rng() * 2.4;
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      g.setAttribute('size', new THREE.BufferAttribute(sz, 1));
      var m = new THREE.PointsMaterial({
        color: 0xe8ecff, size: 1.5, sizeAttenuation: false,
        transparent: true, opacity: 0.75, fog: false,
        depthWrite: false, depthTest: true   // 必须开深度测试:靠火星球/地形先写入的深度把身后的星挡掉(自身不写深度,免得星点互相遮挡)
      });
      var stars = new THREE.Points(g, m);
      stars.frustumCulled = false;   // 星群每帧跟随相机(world.update),关视锥剔除防整群被误剔
      group.add(stars);
      world.stars = stars;
    })();

    /* ================= 太阳 ================= */
    (function buildSun() {
      var m = new THREE.SpriteMaterial({ map: T.sunSprite, fog: false, depthWrite: false, transparent: true });
      var sun = new THREE.Sprite(m);
      sun.position.copy(sunDir).multiplyScalar(520);
      sun.scale.set(64, 64, 1);
      group.add(sun);
      world.sun = sun;
      /* 大光晕(伪泛光):低角度时散射光晕扩散,正午收紧;不引后期管线,省移动端性能 */
      var hm = new THREE.SpriteMaterial({
        map: T.poolGlow, color: 0xffd9a8, fog: false, depthWrite: false,
        transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending
      });
      var halo = new THREE.Sprite(hm);
      halo.position.copy(sunDir).multiplyScalar(512);
      halo.scale.set(210, 210, 1);
      group.add(halo);
      world.sunHalo = halo;
    })();

    /* ================= 地球（昏星彩蛋）================= */
    var earthSprite = null;
    (function buildEarth() {
      var m = new THREE.SpriteMaterial({ map: T.earthSprite, fog: false, depthWrite: false, transparent: true });
      earthSprite = new THREE.Sprite(m);
      // 停在太阳附近偏上（内行星视角）
      var dir = sunDir.clone().add(new THREE.Vector3(-0.16, 0.10, 0)).normalize();
      earthSprite.position.copy(dir).multiplyScalar(500);
      earthSprite.scale.set(14, 14, 1);
      earthSprite.userData.station = 'earth';
      earthSprite.userData.label = '地球 · 那颗淡蓝色的点';
      group.add(earthSprite);
      world.earth = earthSprite;
    })();

    /* ================= 火卫一 · 火卫二 ================= */
    var phobos, deimos;
    (function buildMoons() {
      function potato(rad, r) {
        var g = new THREE.IcosahedronGeometry(rad, 1);
        var v = g.attributes.position;
        for (var i = 0; i < v.count; i++) {
          var k = 1 + (MARS.rng(i * 3 + rad * 7)() * 2 - 1) * 0.28;
          v.setXYZ(i, v.getX(i) * k, v.getY(i) * k, v.getZ(i) * k);
        }
        g.computeVertexNormals();
        var mat = new THREE.MeshLambertMaterial({ color: 0x6e625a, flatShading: true });
        return new THREE.Mesh(g, mat);
      }
      phobos = potato(4.5);
      phobos.userData = {};
      group.add(phobos);
      deimos = potato(2.3);
      group.add(deimos);
      world.phobos = phobos; world.deimos = deimos;
    })();

    /* ================= 沙尘暴事件(#2)=================
     * 按火星季节(Ls)概率触发:南半球夏季(Ls 180–360,近日点季)
     * 是全球性沙尘暴高发期,概率最高;北半球春夏概率很低。
     * 以 2 Sol 为一块用确定性随机判定(同一 Sol 结果稳定,不闪烁),
     * factor 在 ~240 模拟秒内平滑涨落:能见度/阳光/沙尘浓度都由它驱动,
     * 太阳能与储能屏的联动在 base.js / main.js 读 MARS.dustStorm.factor。
     * 调试:?storm=1 强制沙尘暴。 */
    var stormForced = false;
    try { stormForced = new URLSearchParams(location.search).get('storm') === '1'; } catch (e) { }
    MARS.dustStorm = { active: false, factor: 0, target: 0, forced: stormForced };
    var stormAnnounced = false;
    function stormTargetFor(st) {
      if (stormForced) return 1;
      if (!st) return 0;
      var ls = st.ls;
      var p = 0.05;                                   // 北半球春夏:偶发局地扬沙
      if (ls >= 180) p = (ls >= 210 && ls <= 330) ? 0.34 : 0.22;   // 沙尘季
      var block = Math.floor(st.sol / 2);
      return MARS.rng(block * 7919 + 13)() < p ? 1 : 0;
    }

    /* ================= 火卫一星历(#4)=================
     * Phobos:轨道周期 7.654 h、近赤道轨道(倾角 1.1°)、顺行 ——
     * 从火星表面看它西升东落,约每 11.1 h 过一次天顶附近。
     * 用平均轨道根数从模拟时刻推算星下点经度 → 高度角/方位角
     * (与太阳同一套球面公式),取代旧版纯艺术化绕圈。
     * 历元相位取 J2000 的平均黄经近似值,精度供观赏与提醒用。 */
    MARS.phobos = { elevDeg: -90, azDeg: 0, nextRiseLtst: NaN, lastRiseSimMs: 0 };
    var PHOBOS_P = 7.654 * 3600;                      // 轨道周期(秒)
    var phobosPrevEl = -90;
    function phobosEphemeris(simMs) {
      var u = 2 * Math.PI * ((simMs - 946684800000) / 1000 / PHOBOS_P) + 0.8;  // 平近点角
      var lamE = ((u * 180 / Math.PI) % 360 + 360) % 360;   // 星下点东经
      var decl = 1.1 * Math.sin(u - 0.35);                  // 轨道倾角 → 赤纬摆动
      var lat = 18.4, H = 77.6 - lamE;                     // 时角(与太阳同式)
      var dR = Math.PI / 180;
      var sinEl = Math.sin(decl * dR) * Math.sin(lat * dR) +
        Math.cos(decl * dR) * Math.cos(lat * dR) * Math.cos(H * dR);
      var el = Math.asin(Math.max(-1, Math.min(1, sinEl))) / dR;
      var az = ((Math.atan2(Math.sin(H * dR),
        Math.cos(lat * dR) * Math.tan(decl * dR) - Math.sin(lat * dR) * Math.cos(H * dR)) / dR) % 360 + 360) % 360;
      // 下次升起:H 自当前值递减到 90°(升起穿越地平线)
      var Hm = ((H % 360) + 360) % 360;
      var dH = ((Hm - 90) % 360 + 360) % 360;
      var riseMs = simMs + dH / 360 * PHOBOS_P * 1000;
      var riseLtst = NaN;
      if (MARS.mt && MARS.mt._compute) {
        try { riseLtst = MARS.mt._compute(riseMs).ltst; } catch (e) { }
      }
      return { el: el, az: az, riseLtst: riseLtst, dir: new THREE.Vector3(
        Math.sin(az * dR) * Math.cos(el * dR), Math.sin(el * dR), -Math.cos(az * dR) * Math.cos(el * dR)) };
    }

    /* ================= 火卫二星历(与火卫一同法)=================
     * Deimos:轨道周期 30.312 h、近赤道轨道(倾角 ~0.9°)、顺行 ——
     * 从地面看东升西落(转得比火星自转慢),一夜之间挪不了多少。
     * 取代旧版纯艺术化绕圈,3D 模型与星空模式标注从此同源。 */
    MARS.deimos = { elevDeg: -90, azDeg: 0 };
    var DEIMOS_P = 30.312 * 3600;                     // 轨道周期(秒)
    function deimosEphemeris(simMs) {
      var u = 2 * Math.PI * ((simMs - 946684800000) / 1000 / DEIMOS_P) + 2.4;  // 平近点角
      var lamE = ((u * 180 / Math.PI) % 360 + 360) % 360;   // 星下点东经
      var decl = 0.93 * Math.sin(u - 0.35);                 // 轨道倾角 → 赤纬摆动
      var lat = 18.4, H = 77.6 - lamE;
      var dR = Math.PI / 180;
      var sinEl = Math.sin(decl * dR) * Math.sin(lat * dR) +
        Math.cos(decl * dR) * Math.cos(lat * dR) * Math.cos(H * dR);
      var el = Math.asin(Math.max(-1, Math.min(1, sinEl))) / dR;
      var az = ((Math.atan2(Math.sin(H * dR),
        Math.cos(lat * dR) * Math.tan(decl * dR) - Math.sin(lat * dR) * Math.cos(H * dR)) / dR) % 360 + 360) % 360;
      return { el: el, az: az, dir: new THREE.Vector3(
        Math.sin(az * dR) * Math.cos(el * dR), Math.sin(el * dR), -Math.cos(az * dR) * Math.cos(el * dR)) };
    }

    /* ================= 环境沙尘(避开各穹顶)================= */
    var dust, dustVel = [];
    function inAnyDome(x, z) {
      var L = MARS.LAYOUT;
      if (!L) return x * x + z * z < 576;
      return Math.hypot(x - L.hub.x, z - L.hub.z) < 23 ||
        Math.hypot(x - L.hab.x, z - L.hab.z) < 15.5 ||
        Math.hypot(x - L.lib.x, z - L.lib.z) < 13.5 ||
        Math.hypot(x - L.cin.x, z - L.cin.z) < 15.5 ||
        Math.hypot(x - L.green.x, z - L.green.z) < 14.5 ||   // 温室也不能飘沙
        Math.hypot(x - L.dine.x, z - L.dine.z) < 14.5 ||
        Math.hypot(x - L.gym.x, z - L.gym.z) < 15.5;         // 餐厅/运动馆同样避沙
    }
    (function buildDust() {
      /* 质感改造:粒子数 500 → 1500、贴图换成横向风蚀流纹
       * (dustStreak)、单颗更扁更薄、高度更贴地 —— 成片是贴地
       * 流淌的风沙带,不再是一团团蓬松的棉花球。平流速度/风向/
       * 尘暴加速等运动逻辑一律不动(见 world.update) */
      var N = 1500, arr = new Float32Array(N * 3);
      for (var i = 0; i < N; i++) {
        var dx = (rng() * 2 - 1) * 110;
        var dz = (rng() * 2 - 1) * 110;
        while (inAnyDome(dx, dz)) { dx += (dx >= 0 ? 26 : -26); dz += (dz >= 0 ? 26 : -26); }
        arr[i * 3] = dx;
        arr[i * 3 + 1] = 0.25 + Math.pow(rng(), 1.5) * 5.5;
        arr[i * 3 + 2] = dz;
        dustVel.push(0.2 + rng() * 0.8);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      var m = new THREE.PointsMaterial({
        map: T.dustStreak, color: 0xd98d5c, size: 1.5, transparent: true,
        opacity: 0.16, depthWrite: false, fog: true
      });
      dust = new THREE.Points(g, m);
      near.add(dust);
    })();

    /* ================= 悬浮细尘(常年漂浮的微粒层)=================
     * 与上面的粗沙尘分工:这层粒径更细、分布更贴近基地与穹顶,
     * 平时几乎看不见,逆光/日出日落(glowF 高)和沙尘暴时显形——
     * 密度与亮度在 world.update 里由 glowF + storm factor 驱动。
     * 穹顶内部也留少量(气闸带入的尘),不再整层避开穹顶。 */
    var fineDust, fineVel = [];
    (function buildFineDust() {
      var N = 1700, arr = new Float32Array(N * 3);
      for (var i = 0; i < N; i++) {
        arr[i * 3] = (rng() * 2 - 1) * 68;
        arr[i * 3 + 1] = 0.3 + rng() * 9;
        arr[i * 3 + 2] = (rng() * 2 - 1) * 68;
        fineVel.push(0.1 + rng() * 0.5);
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
      var m = new THREE.PointsMaterial({
        map: T.dustSprite, color: 0xe8b088, size: 0.34, transparent: true,
        opacity: 0.10, depthWrite: false, fog: true
      });
      fineDust = new THREE.Points(g, m);
      fineDust.frustumCulled = false;
      near.add(fineDust);
      world.fineDust = fineDust;
    })();

    /* ================= 远景火星球（着陆动画轨道阶段用）================= */
    var marsBall = null;
    (function buildMarsBall() {
      var m = new THREE.MeshLambertMaterial({ map: T.marsGlobe, fog: false, depthWrite: true });   // 球面必须用等距圆柱贴图,圆盘照片会裹出黑斑;fog 关:相机在数千米外,场景雾会把它整个吞成雾色;depthWrite 显式开:星空靠它写入的深度做遮挡,关掉火星立刻"透明"
      marsBall = new THREE.Mesh(new THREE.SphereGeometry(1900, 48, 32), m);
      marsBall.position.set(0, -1530, -900); // 大半沉在场景下方，从高空看是大弧面
      marsBall.visible = false;
      group.add(marsBall);
      world.marsBall = marsBall;
    })();

    /* ================= 俯瞰火星球（太空俯瞰视角用）=================
     * 半径 5000 的大球,球顶压在基地地形下约 5 m(已按真实地形
     * 函数逐点核过:全图最深的陨石坑底也还高出球面 1.4 m,球面
     * 绝不穿出地面):基地处球面贴在地形之下、向远处弯下去,
     * 高空俯视时呈现真实的星球弧度,基地只是球面上的一个小点。
     * 放进 near 组:着陆轨道段 near 隐
     * 藏时它一起消失,不会与轨道火星球同框。材质 fog:false ——
     * 高空相机距它以千米计,场景雾会把它吞掉。球体转过一个角度,
     * 让基地下方采样到贴图的中纬度带,避开等距圆柱贴图的极点
     * 捏褶区。 */
    var planetBall = null;
    (function buildPlanetBall() {
      var m = new THREE.MeshLambertMaterial({ map: T.marsGlobe, fog: false, depthWrite: true });
      planetBall = new THREE.Mesh(new THREE.SphereGeometry(5000, 48, 24), m);
      planetBall.position.set(0, -5005, 0);
      planetBall.rotation.set(0.4, 0, 1.05);
      planetBall.raycast = function () { };
      near.add(planetBall);
      world.planetBall = planetBall;
    })();

    /* ================= 昼夜循环(main.js 每帧驱动)=================
     * ts = MARS.mt.tick() 结果。skyMat 的 uSun uniform 持有 sunDir
     * 同一 Vector3 引用,故这里 copy 即对 shader 生效。
     */
    /* 昼间天空三色带:毅力号 Mastcam-Z 全景(PIA24264)实测采样——
       地平线奶油糖亮带 #b7966d / 中层 #9f7c57 / 天顶深褐灰 #64533d,
       火星白天天空本就比渲染惯例里暗、偏褐,按实拍走 */
    var NIGHT_H = new THREE.Color(0x231519), DAY_H = new THREE.Color(0xb7966d);
    var NIGHT_M = new THREE.Color(0x120c11), DAY_M = new THREE.Color(0x9f7c57);
    var NIGHT_T = new THREE.Color(0x050307), DAY_T = new THREE.Color(0x64533d);
    var SUNG_LOW = new THREE.Color(0xcfe0ff);    // 近地平线太阳偏蓝白(真实火星日落)
    var SUNG_HIGH = new THREE.Color(0xfff1cf);   // 正午暖白
    var HOR_SCATTER = new THREE.Color(0xe86a34); // 地平线散射橙红(applySun 复用,避免每帧分配)
    var SUNSET_BASE = new THREE.Color(0x6f96c9);
    var C_WHITE = new THREE.Color(0xffffff), C_SUNBLUE = new THREE.Color(0x9fc4ff);
    var _eDir = new THREE.Vector3();
    var _eOff = new THREE.Vector3(-0.16, 0.10, 0);

    world.applySun = function (ts) {
      if (!ts) return;
      var skyMat = world.skyMat, sun = world.sun, stars = world.stars;
      if (!skyMat || !sun || !stars) return;
      sunDir.copy(ts.dir);
      var d = ts.dayF, g = ts.glowF;
      var u = skyMat.uniforms;
      if (u.uGlow) u.uGlow.value = g;
      if (u.uDayF) u.uDayF.value = d;
      u.cHorizon.value.copy(NIGHT_H).lerp(DAY_H, d);
      // 日出日落时地平线本色再往散射橙红推一把(与 shader 里的散射带叠加)
      u.cHorizon.value.lerp(HOR_SCATTER, g * 0.38 * d);
      u.cMid.value.copy(NIGHT_M).lerp(DAY_M, d);
      u.cTop.value.copy(NIGHT_T).lerp(DAY_T, d);
      // 太阳亮核:近地平线转蓝白 + 蓝色日晕增强
      u.cSunGlow.value.copy(SUNG_LOW).lerp(SUNG_HIGH, MARS.clamp(d - g * 0.45, 0, 1));
      u.cSunset.value.copy(SUNSET_BASE).multiplyScalar(0.7 + g * 2.0);
      // 太阳盘(沙尘暴时被尘幕吞没)。以相机为中心、只保留方向:
      // 太阳相当于无穷远,入轨相机离原点约 1700 时若仍钉在原点
      // 520 处,方向与大小都会明显错位;地面视角下相机离原点很近,
      // 这样定位与旧效果一致
      sun.position.copy(sunDir).multiplyScalar(520);
      if (MARS.camera) sun.position.add(MARS.camera.position);
      sun.material.opacity = MARS.smoothstep(-7, 0.5, ts.elevDeg) *
        (1 - (MARS.dustStorm ? MARS.dustStorm.factor : 0) * 0.88);
      sun.material.color.copy(C_WHITE).lerp(C_SUNBLUE, g * 0.7);
      sun.visible = sun.material.opacity > 0.02;
      // 太阳大光晕:随散射增强而扩散变亮,沙尘暴时被尘幕压掉
      if (world.sunHalo) {
        var sfH = MARS.dustStorm ? MARS.dustStorm.factor : 0;
        world.sunHalo.position.copy(sunDir).multiplyScalar(512);
        if (MARS.camera) world.sunHalo.position.add(MARS.camera.position);   // 同太阳:以相机为中心,只保留方向
        world.sunHalo.material.opacity = (0.10 + g * 0.20) * MARS.smoothstep(-6, 1, ts.elevDeg) * (1 - sfH * 0.85);
        var hs = 190 + g * 130;
        world.sunHalo.scale.set(hs, hs, 1);
        world.sunHalo.visible = world.sunHalo.material.opacity > 0.015;
      }
      // 星空:大气稀薄,白天隐约可见,夜晚全亮
      stars.material.opacity = 0.22 + 0.78 * (1 - d);
      // 地球:内行星昏星,黄昏后出现在太阳落点附近
      _eDir.copy(sunDir).add(_eOff).normalize();
      earthSprite.position.copy(_eDir).multiplyScalar(500);
      if (MARS.camera) earthSprite.position.add(MARS.camera.position);   // 同太阳:以相机为中心,只保留方向
      earthSprite.userData._baseOp = 0.85 * (1 - MARS.smoothstep(4, 16, ts.elevDeg));
      earthSprite.visible = earthSprite.userData._baseOp > 0.05;
    };

    /* ================= 每帧更新 ================= */
    var t = 0;
    world.update = function (dt) {
      t += dt;
      /* ---- 沙尘暴因子推进(模拟时间尺度平滑涨落)---- */
      var mtSt = (MARS.mt && MARS.mt.state) || null;
      var ds = MARS.dustStorm;
      ds.target = stormTargetFor(mtSt);
      var sRate = dt * ((MARS.mt && MARS.mt.speed) || 1) / 240;
      ds.factor += MARS.clamp(ds.target - ds.factor, -sRate, sRate);
      ds.factor = MARS.clamp(ds.factor, 0, 1);
      ds.active = ds.factor > 0.5;
      if (ds.factor > 0.5 && !stormAnnounced) {
        stormAnnounced = true;
        if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🌪 沙尘暴来临!能见度骤降 · 太阳能中断 · 基地切换核电保底', 6000);
      } else if (ds.factor < 0.2 && stormAnnounced) {
        stormAnnounced = false;
        if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🌤 沙尘暴正在消散,太阳能阵列恢复追日', 4500);
      }
      if (dust) {
        /* 只改外观:尘暴时流纹带变长变浓,而不是圆团胀大成棉絮;
         * 风速/风向/强度推进逻辑不变 */
        dust.material.opacity = 0.16 + ds.factor * 0.40;
        dust.material.size = 1.5 + ds.factor * 0.9;
      }
      /* 悬浮细尘:逆光(glowF)时显形,沙尘暴时密度/粒径骤增 */
      if (fineDust) {
        var stNow = MARS.sunState;
        var glowNow = stNow ? stNow.glowF : 0;
        var dayNow = stNow ? stNow.dayF : 0;
        fineDust.material.opacity = (0.06 + glowNow * 0.13 + ds.factor * 0.30) * (0.35 + dayNow * 0.65);
        fineDust.material.size = 0.34 + ds.factor * 0.5;
        var fp = fineDust.geometry.attributes.position;
        var fWind = 1 + ds.factor * 3.5;
        for (var fi = 0; fi < fp.count; fi++) {
          var fx = fp.getX(fi) - fineVel[fi] * dt * 1.1 * fWind;
          if (fx < -68) fx = 68;
          fp.setX(fi, fx);
          fp.setY(fi, fp.getY(fi) + Math.sin(t * 0.9 + fi * 1.7) * dt * 0.07);
        }
        fp.needsUpdate = true;
      }
      // 火卫一:真实星历驱动(周期 7.654h,西升东落)
      if (mtSt) {
        var pe = phobosEphemeris(mtSt.simMs);
        MARS.phobos.elevDeg = pe.el;
        MARS.phobos.azDeg = pe.az;
        MARS.phobos.nextRiseLtst = pe.riseLtst;
        phobos.position.copy(pe.dir).multiplyScalar(460);
        phobos.visible = pe.el > -4;
        phobos.rotation.y += dt * 0.4;
        if (phobosPrevEl < 0 && pe.el >= 0) {          // 升起穿越地平线 → 提醒一次
          MARS.phobos.lastRiseSimMs = mtSt.simMs;
          if (MARS.ui && MARS.ui.showTip) {
            MARS.ui.showTip('🔭 火卫一正在西边升起!接下来约 4 小时横过天空,记得抬头', 6000);
          }
        }
        phobosPrevEl = pe.el;
      }
      // 火卫二:真实星历驱动(周期 30.312h,东升西落,慢)
      if (mtSt) {
        var de = deimosEphemeris(mtSt.simMs);
        MARS.deimos.elevDeg = de.el;
        MARS.deimos.azDeg = de.az;
        deimos.position.copy(de.dir).multiplyScalar(430);
        deimos.visible = de.el > -4;
        deimos.rotation.y += dt * 0.15;
      }
      // 沙尘缓慢西飘 + 上下浮动(闯入穹顶区的弹回东侧)
      var p = dust.geometry.attributes.position;
      for (var i = 0; i < p.count; i++) {
        var v = dustVel[i];
        var x = p.getX(i) - v * dt * 2.4 * (1 + MARS.dustStorm.factor * 3.2);   // 沙尘暴时风速骤增
        var z = p.getZ(i);
        if (x < -110) x = 110;
        if (inAnyDome(x, z)) x = Math.abs(x) + 26;   // 推到集群东侧外
        p.setX(i, x);
        p.setY(i, p.getY(i) + Math.sin(t * 1.4 + i) * dt * 0.12);
      }
      p.needsUpdate = true;
      // 地球微微闪烁（大气视宁度,基础可见度由 applySun 依太阳高度设定）
      var eb = earthSprite.userData._baseOp != null ? earthSprite.userData._baseOp : 0.78;
      earthSprite.material.opacity = Math.max(0, eb * (0.88 + Math.sin(t * 1.3) * 0.12));
      /* 星空跟随相机:恒星相当于无穷远,星群中心每帧对齐相机位置,
         星星永远包围观察者、铺满整个天空 —— 地面、上升途中、
         空间站旁、入轨阶段都一样,不会再缩成火星正上方的一团 */
      if (world.stars && MARS.camera) {
        world.stars.position.copy(MARS.camera.position);
        /* 星群半径动态放大(遮挡修复):星点到相机的距离必须大于
           「相机到火星近表面距离」(球心距 − 半径 1900),星点才会
           落在火星球体内部/后方、被球体深度挡住,盘面里不透星。
           地面/入轨近距离时 need 低于基础半径 3800,保持原样;
           太空俯瞰(球心距 4500–14000 m)时 need 达约 3200–12700,
           半径随之放大;上限 = 相机远裁面 × 0.92(地面 6000 /
           太空 20000),防星点越过远裁面被整体裁掉。scale 绕星群
           自身原点(=相机位置)缩放,点大小 sizeAttenuation=false
           不受影响,星星疏密/大小观感不变 */
        if (world.marsBall) {
          var dC = MARS.camera.position.distanceTo(world.marsBall.position);
          var need = dC - 1900 + 600;
          var farCap = (MARS.camera.far || 6000) * 0.92;
          var targetR = Math.max(3800, Math.min(need, farCap));
          world.stars.scale.setScalar(targetR / 3800);
        }
      }
    };

    return world;
  };
})();
