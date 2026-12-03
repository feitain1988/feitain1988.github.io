/* ============================================================
 * 火星基地 · dining.js
 * 餐厅穹顶 dine(-10.5,-19.5)R7.5 —— 火星食堂(室内布局与温室镜像):
 *   · 4 张圆餐桌(餐椅 / 餐盘 / 杯子 / 餐具 / 吊灯)
 *   · 出餐台(保温灯 + 餐罩 + 蒸汽)+ 后厨操作台(灶台/冰箱/置物架)
 *   · 门口菜单牌(今日菜单,随 Sol 更新)+ 饮水站 + 吊牌
 *   · 厨师机器人与送餐机器人在 creatures.js(可点击/会说话)
 * 本地坐标系:组原点=穹顶心,局部 +z 朝向气闸门(枢纽方向)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var DX = -10.5, DZ = -19.5;           // 餐厅穹顶中心(与 dome.js DOMES 一致)
  var ENTER = { dx: 3.64, dz: 6.77 };               // 门口相对中心(朝枢纽)
  var GYAW = Math.atan2(ENTER.dx, ENTER.dz);        // 局部 +z → 门口

  MARS.buildDining = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    group.position.set(DX, F, DZ);
    group.rotation.y = GYAW;
    scene.add(group);
    var dining = { group: group };

    var rng = MARS.rng(20261211);

    /* ---------- 材质 ---------- */
    var mHull = MARS.matLambert(T.hull);
    var mMetalDark = MARS.matLambert(T.metalDark);
    var mMetal = MARS.matLambert(T.metal);
    var mWood = MARS.matLambert(T.wood);
    var mPlate = MARS.matLambert(T.plate);
    var mGlow = MARS.matBasic(null, { color: 0x74d0ee });
    var mWarm = MARS.matBasic(null, { color: 0xffc98a });          // 保温灯/吊灯
    var mCeramic = MARS.matLambert(null, { color: 0xf2ede2 });     // 餐盘
    var mFood = MARS.matLambert(null, { color: 0xc96a2e });        // 炖菜
    var mFood2 = MARS.matLambert(null, { color: 0x7fae4c });       // 配菜
    var mSteel = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.25, metalness: 0.9 });
    var mSteam = MARS.matBasic(null, { color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false });
    var mLeaf = MARS.matLambert(T.leaf);
    var mWater = MARS.matLambert(null, { color: 0x4a90c4 });

    function tag(obj) {
      obj.userData.station = 'dining';
      obj.userData.label = '餐厅穹顶 · 火星食堂 🍽️';
      return obj;
    }
    function box(mat, x, y, z, w, h, d, cast) {
      var m = new THREE.Mesh(MARS.sharedBox(), mat);
      m.scale.set(w, h, d);
      m.position.set(x, y + h / 2, z);
      m.castShadow = cast !== false;
      m.receiveShadow = true;
      return m;
    }
    function cyl(mat, rt, rb, h, x, y, z, seg) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg || 18), mat);
      m.position.set(x, y + h / 2, z);
      m.castShadow = true; m.receiveShadow = true;
      return m;
    }

    /* ================= 中央步道(门口 → 餐区) ================= */
    (function buildWalkway() {
      for (var i = 0; i < 4; i++) {
        var plate = box(mPlate, 0, 0.015, 5.9 - i * 1.8, 1.7, 0.03, 1.5, false);
        plate.rotation.y = (i % 2) * 0.03 - 0.015;
        group.add(plate);
      }
      [-0.92, 0.92].forEach(function (x) {
        group.add(box(mGlow, x, 0.028, 3.4, 0.05, 0.025, 6.4, false));
      });
    })();

    /* ================= 圆餐桌 ×4(餐椅/餐具/吊灯) ================= */
    var TABLES = [
      { x: -3.0, z: 0.8 }, { x: 3.0, z: 0.8 },
      { x: -1.8, z: -2.6 }, { x: 2.2, z: -3.0 }
    ];
    var pendants = [];
    TABLES.forEach(function (tb, ti) {
      var tg = new THREE.Group();
      tg.position.set(tb.x, 0, tb.z);
      group.add(tg);
      // 桌腿 + 底座 + 桌面
      tg.add(cyl(mMetalDark, 0.09, 0.09, 0.72, 0, 0.06, 0));
      tg.add(cyl(mMetalDark, 0.42, 0.48, 0.06, 0, 0, 0));
      var top = cyl(mWood, 0.82, 0.82, 0.055, 0, 0.72, 0, 26);
      tag(top);
      tg.add(top);
      tg.add(cyl(mCeramic, 0.84, 0.84, 0.018, 0, 0.70, 0, 26));   // 桌布色台面衬
      // 中央共餐:炖锅 + 配菜碟
      var pot = cyl(mSteel, 0.20, 0.16, 0.13, 0, 0.775, 0, 16);
      tag(pot);
      tg.add(pot);
      var stew = cyl(mFood, 0.17, 0.17, 0.02, 0, 0.885, 0, 16);
      tg.add(stew);
      // 餐椅 ×3 + 餐位(餐盘/杯/餐具)
      for (var s = 0; s < 3; s++) {
        var a = (s / 3) * Math.PI * 2 + ti * 0.7 + 0.4;
        var cx = Math.cos(a), sz = Math.sin(a);
        // 餐椅:座 + 靠背 + 立柱,面朝桌面
        var chair = new THREE.Group();
        chair.position.set(cx * 1.22, 0, sz * 1.22);
        chair.rotation.y = Math.atan2(-cx, -sz);
        chair.add(box(mWood, 0, 0.42, 0, 0.44, 0.05, 0.42));
        chair.add(box(mWood, 0, 0.47, 0.20, 0.44, 0.52, 0.05));
        chair.add(box(mMetalDark, 0, 0, 0, 0.07, 0.42, 0.07, false));
        tag(chair.children[0]);
        tg.add(chair);
        // 餐位:餐盘 + 杯 + 刀叉(小盒)
        var px = cx * 0.55, pz = sz * 0.55;
        var plate = cyl(mCeramic, 0.145, 0.11, 0.022, px, 0.775, pz, 14);
        tg.add(plate);
        var food = cyl(s % 2 ? mFood : mFood2, 0.10, 0.10, 0.018, px, 0.797, pz, 12);
        tg.add(food);
        var cup = cyl(mCeramic, 0.045, 0.038, 0.09, px + sz * 0.20, 0.775, pz - cx * 0.20, 10);
        tg.add(cup);
        tg.add(box(mSteel, px - sz * 0.19, 0.778, pz + cx * 0.19, 0.018, 0.008, 0.13, false));
      }
      // 吊灯:吊杆 + 灯罩 + 暖光球(纯视觉,主光由穹顶吊灯提供)
      var pg = new THREE.Group();
      pg.position.set(tb.x, 0, tb.z);
      group.add(pg);
      // 【吊杆接壳 2026-12-03】原杆长 1.5、顶端停在半空(距壳还有 2m+);按每张桌的径向位置把杆延长到穹壳,吊灯真正挂住
      pg.add(cyl(mMetalDark, 0.02, 0.02, Math.sqrt(56.25 - (tb.x * tb.x + tb.z * tb.z)) - 2.92, 0, 2.9, 0, 6));
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.26, 18, 1, true), mMetalDark);
      shade.position.y = 2.86;
      shade.castShadow = true;
      pg.add(shade);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), mWarm);
      bulb.position.y = 2.76;
      pg.add(bulb);
      pendants.push({ g: pg, ph: ti * 1.7 });
    });

    /* ================= 出餐台(餐厅 ↔ 后厨) ================= */
    var steams = [];
    (function buildPass() {
      var ps = new THREE.Group();
      ps.position.set(0, 0, -4.6);
      group.add(ps);
      var counter = box(mHull, 0, 0, 0, 6.4, 0.92, 0.9);
      tag(counter);
      ps.add(counter);
      ps.add(box(mSteel, 0, 0.92, 0, 6.5, 0.05, 1.0));            // 不锈钢台面
      ps.add(box(mGlow, 0, 0.30, 0.46, 6.0, 0.05, 0.03, false));  // 台前灯带
      // 保温灯架:双立柱 + 横梁 + 3 盏暖灯
      [-3.0, 3.0].forEach(function (x) { ps.add(box(mMetalDark, x, 0.97, -0.2, 0.06, 0.85, 0.06, false)); });
      ps.add(box(mMetalDark, 0, 1.80, -0.2, 6.1, 0.06, 0.06, false));
      [-2.0, 0, 2.0].forEach(function (x, i) {
        ps.add(box(mWarm, x, 1.62, -0.2, 0.5, 0.07, 0.18, false));
        // 待取餐:餐罩(半球)+ 蒸汽
        var cloche = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mSteel);
        cloche.position.set(x, 0.975, 0.08);
        cloche.castShadow = true;
        tag(cloche);
        ps.add(cloche);
        ps.add(cyl(mSteel, 0.03, 0.03, 0.03, x, 1.185, 0.08, 8));
        for (var k = 0; k < 2; k++) {
          var st = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mSteam);
          st.position.set(x + (k - 0.5) * 0.09, 1.32 + k * 0.13, 0.08);
          st.raycast = function () { };
          ps.add(st);
          steams.push({ m: st, ph: i * 1.3 + k * 0.8 });
        }
      });
    })();

    /* ================= 后厨(操作台/灶台/冰箱/置物架) ================= */
    (function buildKitchen() {
      var kt = new THREE.Group();
      kt.position.set(0, 0, -6.15);
      group.add(kt);
      /* 【移回穹内 2026-12-03】后厨整排柜子原先穿出玻璃:操作台长 8.2
       * 时两端后角距心 7.73 > 壳 R7.5,落地置物架角 7.77、冰箱顶角
       * 7.41(高 2.05 处玻璃只许 7.22)。后厨深度不能动(厨师阿铁站在
       * 操作台与出餐台之间,台前移会吞掉工位),改法:操作台缩短到
       * 6.6(后角 7.33 ≤ 台高处允许 7.45)、冰箱内收 3.9→3.55(顶角
       * 7.0 ≤ 7.22)、置物架改成台面架(见下)。灶眼/炖锅/砧板/水槽
       * 相对位置不变 */
      var bench = box(mHull, 0, 0, 0, 6.6, 0.9, 0.8);
      tag(bench);
      kt.add(bench);
      kt.add(box(mSteel, 0, 0.90, 0, 6.7, 0.04, 0.9));
      // 灶台:4 个灶眼 + 一口炖锅(厨师机器人面前)
      [-1.75, -1.15].forEach(function (x) {
        kt.add(cyl(mMetalDark, 0.17, 0.17, 0.025, x, 0.945, 0, 14));
      });
      var bigPot = cyl(mSteel, 0.26, 0.22, 0.30, -1.45, 0.945, 0, 16);
      tag(bigPot);
      kt.add(bigPot);
      kt.add(cyl(mFood, 0.22, 0.22, 0.02, -1.45, 1.235, 0, 14));
      // 砧板 + 蔬菜(番茄/土豆)
      kt.add(box(mWood, 0.4, 0.945, 0, 0.55, 0.03, 0.38, false));
      [[0.28, 0xd94b3a], [0.45, 0xd8b06a], [0.58, 0xd94b3a]].forEach(function (v) {
        var ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6),
          MARS.matLambert(null, { color: v[1] }));
        ball.position.set(v[0], 1.03, 0.02);
        ball.castShadow = true;
        kt.add(ball);
      });
      // 水槽
      kt.add(box(mMetalDark, 1.7, 0.90, 0, 0.8, 0.10, 0.55, false));
      kt.add(box(mSteel, 1.7, 1.02, -0.18, 0.06, 0.22, 0.06, false));
      // 冰箱(带状态灯)【内收 2026-12-03:3.9 → 3.25:原顶角距心 7.41、内收到 3.55 后顶角仍 7.26,高 2.05 处玻璃只许 7.22;收到 3.25 后最远顶角 7.14,留 0.08 余量】
      var fridge = box(mHull, 3.25, 0, 0, 0.95, 2.05, 0.85);
      tag(fridge);
      kt.add(fridge);
      kt.add(box(mGlow, 2.9, 1.78, 0.44, 0.07, 0.07, 0.02, false));
      // 置物架 + 罐子(食材)【改台面架 2026-12-03:原落地架在后厨西端,顶角距心 7.77 穿出玻璃;改成架在操作台西段台面上的立架(总高 0.94+1.0,顶角 7.07 ≤ 允许 7.24),罐子照旧三层】
      var shelf = new THREE.Group();
      shelf.position.set(-2.4, 0.94, -0.15);
      kt.add(shelf);
      [-0.45, 0.45].forEach(function (x) { shelf.add(box(mMetalDark, x, 0, 0, 0.06, 1.0, 0.5, false)); });
      [0.25, 0.55, 0.85].forEach(function (y) {
        shelf.add(box(mMetal, 0, y, 0, 1.0, 0.04, 0.5, false));
        for (var j = 0; j < 3; j++) {
          var jar = cyl(MARS.matLambert(null, { color: [0xd8b06a, 0xc96a2e, 0x7fae4c][j] }),
            0.075, 0.075, 0.20, -0.3 + j * 0.3, y + 0.04, 0, 10);
          shelf.add(jar);
        }
      });
      // 挂杆 + 平底锅 ×2
      kt.add(box(mMetal, -0.4, 1.86, 0.42, 1.4, 0.04, 0.04, false));
      [-0.75, -0.15].forEach(function (x) {
        var pan = cyl(mMetalDark, 0.14, 0.11, 0.035, x, 1.52, 0.42, 14);
        kt.add(pan);
        kt.add(box(mMetalDark, x, 1.66, 0.42, 0.03, 0.16, 0.03, false));
      });
    })();

    /* ================= 饮水站(餐区侧) ================= */
    (function buildWater() {
      var w = new THREE.Group();
      w.position.set(4.9, 0, -0.6);
      w.rotation.y = -0.9;
      group.add(w);
      var body = box(mHull, 0, 0, 0, 0.55, 1.25, 0.5);
      tag(body);
      w.add(body);
      w.add(box(mWater, 0, 0.78, 0.26, 0.3, 0.42, 0.03, false));   // 水位窗
      w.add(cyl(mWater, 0.16, 0.16, 0.5, 0, 1.25, 0, 12));          // 顶部水桶
      w.add(box(mGlow, -0.1, 0.62, 0.26, 0.06, 0.06, 0.02, false));
    })();

    /* ================= 绿植角(门口) ================= */
    (function buildPlant() {
      var p = new THREE.Group();
      p.position.set(3.6, 0, 5.2);
      group.add(p);
      p.add(cyl(mMetalDark, 0.30, 0.24, 0.42, 0, 0, 0, 12));
      [[0, 0.95, 0, 0.34], [0.22, 0.78, 0.12, 0.24], [-0.2, 0.82, -0.1, 0.26]].forEach(function (s) {
        var blob = new THREE.Mesh(new THREE.IcosahedronGeometry(s[3], 1), mLeaf);
        blob.position.set(s[0], s[1], s[2]);
        blob.castShadow = true;
        p.add(blob);
      });
    })();

    /* ================= 菜单牌(门口,今日菜单) ================= */
    var menuCtx, menuTex;
    (function buildMenu() {
      var mn = new THREE.Group();
      mn.position.set(-3.3, 0, 4.4);
      mn.rotation.y = 0.55;
      group.add(mn);
      mn.add(box(mMetalDark, 0, 0, 0, 0.08, 1.05, 0.08, false));
      mn.add(box(mMetalDark, 0, 0, 0, 0.5, 0.05, 0.3, false));
      var cv = document.createElement('canvas');
      cv.width = 768; cv.height = 576;   // 【分辨率修复 2026-12-03】256×192+Nearest → ×3,近看菜单字清晰;drawMenu 入口 setTransform(×3)
      menuCtx = cv.getContext('2d');
      menuTex = new THREE.CanvasTexture(cv);
      menuTex.magFilter = THREE.LinearFilter;
      menuTex.anisotropy = 8;
      menuTex.colorSpace = THREE.SRGBColorSpace;
      var board = box(mMetalDark, 0, 1.02, 0, 1.06, 0.82, 0.025, false);   // 【纸薄化 2026-12-03】菜单牌背板 0.05 → 0.025
      mn.add(board);
      var scr = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.74),
        new THREE.MeshBasicMaterial({ map: menuTex }));
      scr.position.set(0, 1.44, 0.016);
      tag(scr);
      mn.add(scr);
    })();
    function drawMenu() {
      var g = menuCtx, W = 256, H = 192;
      g.setTransform(3, 0, 0, 3, 0, 0);
      g.fillStyle = '#171008'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#8a6a3a'; g.lineWidth = 3; g.strokeRect(3, 3, W - 6, H - 6);
      g.fillStyle = '#ffd98a'; g.font = 'bold 21px Consolas,monospace';
      g.textAlign = 'center';
      g.fillText('今日菜单 · MENU', W / 2, 32);
      g.font = '15px Consolas,monospace';
      g.fillStyle = '#f4e8d4';
      var sol = (MARS.mt && MARS.mt.state) ? MARS.mt.state.sol : '-----';
      g.fillText('SOL ' + sol + ' · 火星食堂', W / 2, 58);
      g.textAlign = 'left';
      g.fillText('主菜  土豆炖番茄', 24, 92);
      g.fillText('配菜  雾培生菜沙拉', 24, 118);
      g.fillText('汤    橘皮土豆浓汤', 24, 144);
      g.fillStyle = '#ffb36b';
      g.fillText('厨师长:阿铁 · 送餐:小跑', 24, 172);
      menuTex.needsUpdate = true;
    }
    drawMenu();

    /* ================= 门内吊牌 ================= */
    (function buildSign() {
      var c = document.createElement('canvas'); c.width = 320; c.height = 56;
      var g = c.getContext('2d');
      g.fillStyle = '#1a120a'; g.fillRect(0, 0, 320, 56);
      g.strokeStyle = '#ffd98a'; g.lineWidth = 3; g.strokeRect(3, 3, 314, 50);
      g.fillStyle = '#ffd98a'; g.font = 'bold 26px Consolas,monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('DINING · 餐厅穹顶', 160, 30);
      var tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.46),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      sign.position.set(0, 3.15, 5.45);
      sign.rotation.y = Math.PI;
      sign.castShadow = false;
      tag(sign);
      group.add(sign);
      group.add(box(mMetalDark, 0, 3.38, 5.45, 0.05, 0.5, 0.05, false));
    })();

    /* ================= 帧更新 ================= */
    var menuT = 0;
    dining.update = function (dt, t) {
      // 蒸汽:缓缓升腾 + 涨缩
      for (var i = 0; i < steams.length; i++) {
        var s = steams[i];
        var k = 0.5 + 0.5 * Math.sin(t * 1.8 + s.ph);
        s.m.scale.setScalar(0.7 + k * 0.7);
        s.m.position.y = 1.30 + k * 0.16;
        s.m.material.opacity = 0.10 + k * 0.08;
      }
      // 吊灯微摆
      for (var p = 0; p < pendants.length; p++) {
        pendants[p].g.rotation.z = Math.sin(t * 0.7 + pendants[p].ph) * 0.012;
        pendants[p].g.rotation.x = Math.cos(t * 0.55 + pendants[p].ph) * 0.010;
      }
      // 菜单牌 ~1fps(跟 Sol 走)
      menuT += dt;
      if (menuT > 1) { menuT = 0; drawMenu(); }
    };

    return dining;
  };
})();

