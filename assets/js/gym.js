/* ============================================================
 * 火星基地 · gym.js
 * 低重力运动馆 gym(-29.8,-8.5)R8.5 —— 枢纽径向直达拱廊(再规划后不再借道居住穹顶):
 *   · 南墙攀岩墙(岩点/安全绳/缓冲垫)+ 攀岩手在墙上攀爬
 *   · 西区蹦床/弹跳区(围网)+ 蹦床女孩低重力弹跳
 *   · 东侧低重力篮球场(3.4m 高筐/计分牌/观众席)+ 投手循环投篮
 *   · 北侧翼装滑翔索(双立柱 + 钢索)+ 飞人系绳滑翔
 *   · 储物柜 / 器械区(哑铃架/动感单车)/ 休息区(长椅/饮水/绿植)
 * 运动员与篮球在 creatures.js(可点击/会说话);本文件只建馆体与
 * 器械,update 里驱动蹦床床面下陷(读 MARS.gymState.bounceK)与
 * 计分牌(读 MARS.gymState.score)。
 * 本地坐标系:组原点=穹顶心,局部 +z 朝向气闸门(居住穹顶方向),GYAW=0
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var GX = -29.8, GZ = -8.5;           // 运动馆中心(与 dome.js DOMES / config LAYOUT 一致)

  MARS.buildGym = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    group.position.set(GX, F, GZ);
    scene.add(group);
    var gym = { group: group };

    var rng = MARS.rng(20261212);

    /* ---------- 材质 ---------- */
    var mHull = MARS.matLambert(T.hull);
    var mMetalDark = MARS.matLambert(T.metalDark);
    var mMetal = MARS.matLambert(T.metal);
    var mGlow = MARS.matBasic(null, { color: 0x74d0ee });
    var mWarm = MARS.matBasic(null, { color: 0xffc98a });
    var mSteel = new THREE.MeshStandardMaterial({ color: 0xc9ced6, roughness: 0.25, metalness: 0.9 });
    var mWall = MARS.matStd(T.regolithPrint || null, { color: 0xb98a68, roughness: 0.9 });
    var mMat = MARS.matStd(null, { color: 0x365a7a, roughness: 0.95 });       // 缓冲垫/床面
    var mNet = new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });
    var mGlass = new THREE.MeshPhysicalMaterial({ color: 0xcfe8f2, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.35, envMapIntensity: 1.1 });
    var mLeaf = MARS.matLambert(T.leaf);
    var mWater = MARS.matLambert(null, { color: 0x4a90c4 });

    function tag(obj) {
      obj.userData.station = 'gym';
      obj.userData.label = '🏋️ 低重力运动馆 · MARS GYM';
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

    /* ================= 入口步道(门口 → 馆内) ================= */
    (function buildWalkway() {
      for (var i = 0; i < 3; i++) {
        group.add(box(mMat, 0, 0.012, 7.3 - i * 1.7, 1.7, 0.025, 1.45, false));
      }
      [-0.92, 0.92].forEach(function (x) {
        group.add(box(mGlow, x, 0.026, 5.6, 0.05, 0.022, 4.6, false));
      });
    })();

    /* ================= 篮球场(东侧):地板/篮架/计分牌/观众席 ================= */
    var scoreCtx, scoreTex;
    (function buildCourt() {
      // 地板:Canvas 画线(边线/中圈/三分弧),深色橡胶地
      var cv = document.createElement('canvas');
      cv.width = 512; cv.height = 320;
      var g = cv.getContext('2d');
      g.fillStyle = '#31424e'; g.fillRect(0, 0, 512, 320);
      var r = MARS.rng(777);
      for (var i = 0; i < 500; i++) {
        g.fillStyle = 'rgba(255,255,255,' + (0.02 + r() * 0.03).toFixed(2) + ')';
        g.fillRect((r() * 512) | 0, (r() * 320) | 0, 2, 2);
      }
      g.strokeStyle = '#e8f2f8'; g.lineWidth = 4;
      g.strokeRect(14, 14, 484, 292);
      g.beginPath(); g.moveTo(256, 14); g.lineTo(256, 306); g.stroke();
      g.beginPath(); g.arc(256, 160, 52, 0, Math.PI * 2); g.stroke();
      g.beginPath(); g.arc(498, 160, 120, Math.PI * 0.62, Math.PI * 1.38); g.stroke();  // 三分弧(筐在右端)
      g.strokeRect(418, 100, 80, 120);                                                  // 禁区
      var ct = new THREE.CanvasTexture(cv);
      ct.colorSpace = THREE.SRGBColorSpace;
      ct.anisotropy = 4;
      var court = new THREE.Mesh(new THREE.PlaneGeometry(8.0, 5.0),
        new THREE.MeshLambertMaterial({ map: ct }));
      court.rotation.x = -Math.PI / 2;
      court.rotation.z = Math.PI;               // 筐端(+u)对准本地 +x
      court.position.set(3.1, 0.018, 0);
      court.receiveShadow = true;
      tag(court);
      group.add(court);

      // 篮架:立柱 + 伸臂 + 透明篮板 + 筐环 + 球网(筐高 3.4m:低重力专用高筐)
      var hoop = new THREE.Group();
      hoop.position.set(6.62, 0, 0);
      group.add(hoop);
      hoop.add(cyl(mMetalDark, 0.09, 0.11, 3.6, 0.28, 0, 0, 12));
      hoop.add(box(mMetalDark, 0.28, 3.42, 0, 0.75, 0.09, 0.09, false));
      var board = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.05, 1.5), mGlass);
      board.position.set(-0.12, 3.62, 0);
      board.castShadow = true;
      tag(board);
      hoop.add(board);
      hoop.add(box(mGlow, -0.145, 3.30, 0, 0.02, 0.05, 1.06, false));   // 篮板内框发光沿
      var rim = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.016, 8, 24),
        MARS.matStd(null, { color: 0xd95f3b, roughness: 0.4, metalness: 0.4 }));
      rim.geometry.rotateX(Math.PI / 2);
      rim.position.set(-0.44, 3.38, 0);
      rim.castShadow = true;
      tag(rim);
      hoop.add(rim);
      var net = new THREE.Mesh(new THREE.CylinderGeometry(0.228, 0.15, 0.34, 10, 3, true),
        new THREE.MeshBasicMaterial({ color: 0xf2f2f2, wireframe: true, transparent: true, opacity: 0.55 }));
      net.position.set(-0.44, 3.19, 0);
      hoop.add(net);
      gym.net = net;

      // 计分牌:吊在球场上方,双面
      var sc = document.createElement('canvas');
      sc.width = 1024; sc.height = 448;   // 【分辨率修复 2026-12-03】512×224 贴 2.5m 计分牌 → ×2;drawScore 入口 setTransform(×2)
      scoreCtx = sc.getContext('2d');
      scoreTex = new THREE.CanvasTexture(sc);
      scoreTex.anisotropy = 8;
      scoreTex.colorSpace = THREE.SRGBColorSpace;
      var sb = new THREE.Group();
      sb.position.set(3.0, 0, -0.6);
      group.add(sb);
      sb.add(box(mMetalDark, 0, 4.62, 0, 0.05, 0.75, 0.05, false));    // 吊杆
      var sbBody = box(mMetalDark, 0, 3.62, 0, 2.5, 1.0, 0.035);   // 【纸薄化 2026-12-03】计分牌体 0.10 → 0.035
      tag(sbBody);
      sb.add(sbBody);
      [0.022, -0.022].forEach(function (zo) {
        var face = new THREE.Mesh(new THREE.PlaneGeometry(2.34, 0.86),
          new THREE.MeshBasicMaterial({ map: scoreTex }));
        face.position.set(0, 4.12, zo);
        if (zo < 0) face.rotation.y = Math.PI;
        sb.add(face);
      });
      gym.scoreFaces = sb;
    })();
    function drawScore() {
      var g = scoreCtx, W = 512, H = 224;
      g.setTransform(2, 0, 0, 2, 0, 0);
      g.fillStyle = '#0a141c'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#2e6a86'; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
      g.fillStyle = '#8fd8f0'; g.font = 'bold 30px Consolas,monospace';
      g.textAlign = 'center';
      g.fillText('低重力篮球 · LOW-G HOOPS', W / 2, 44);
      g.font = '16px Consolas,monospace';
      g.fillStyle = '#ffb36b';
      var sol = (MARS.mt && MARS.mt.state) ? MARS.mt.state.sol : '-----';
      g.fillText('SOL ' + sol + ' · 筐高 3.4m · 重力 0.38G', W / 2, 74);
      g.fillStyle = '#ffe9c0'; g.font = 'bold 92px Consolas,monospace';
      g.fillText(String((MARS.gymState && MARS.gymState.score) || 0), W / 2, 168);
      g.font = '17px Consolas,monospace';
      g.fillStyle = '#8ff0a4';
      g.fillText('投手本场得分 · 每进一球 +2', W / 2, 202);
      scoreTex.needsUpdate = true;
    }
    drawScore();

    /* 观众席:东南弧三级台阶 + 坐垫 */
    (function buildBleachers() {
      var bl = new THREE.Group();
      bl.position.set(4.6, 0, -5.4);
      bl.rotation.y = -0.65;
      group.add(bl);
      for (var s = 0; s < 3; s++) {
        var step = box(mHull, 0, s * 0.34, -s * 0.52, 3.6, 0.34, 0.55);
        tag(step);
        bl.add(step);
        for (var k = -1; k <= 1; k++) {
          bl.add(box(MARS.matLambert(null, { color: [0xc9332e, 0x2a9d8f, 0xe8b23f][(k + 1 + s) % 3] }),
            k * 1.05, s * 0.34 + 0.34, -s * 0.52 + 0.02, 0.52, 0.07, 0.4, false));
        }
      }
    })();

    /* ================= 攀岩墙(南墙):墙板/岩点/安全绳/缓冲垫 ================= */
    (function buildClimbWall() {
      var wall = box(mWall, 0, 0, -6.92, 6.6, 4.9, 0.32);
      wall.rotation.x = -0.045;
      tag(wall);
      group.add(wall);
      group.add(box(mMat, 0, 0, -5.85, 5.8, 0.13, 1.7, false));        // 缓冲垫
      var holdCols = [0xd94b3a, 0xe8b23f, 0x2a9d8f, 0x3f6fc9, 0xe56b9f, 0xf2ede2];
      for (var i = 0; i < 46; i++) {
        var hold = new THREE.Mesh(new THREE.IcosahedronGeometry(0.045 + rng() * 0.035, 0),
          MARS.matStd(null, { color: holdCols[(rng() * holdCols.length) | 0], roughness: 0.6 }));
        hold.position.set(-3.0 + rng() * 6.0, 0.35 + rng() * 4.3, -6.70 + rng() * 0.03);
        hold.scale.z = 0.55;
        hold.castShadow = true;
        group.add(hold);
      }
      // 安全绳:自墙顶垂下,系在攀岩手一侧
      var rope = cyl(MARS.matStd(null, { color: 0xe8b23f, roughness: 0.8 }), 0.014, 0.014, 4.4, 0.85, 0.45, -6.55, 6);
      group.add(rope);
      // 墙顶横幅
      var bc = document.createElement('canvas');
      bc.width = 1024; bc.height = 128;   // 【分辨率修复 2026-12-03】横幅 4.6m 宽,×2 清晰化
      var bg2 = bc.getContext('2d');
      bg2.setTransform(2, 0, 0, 2, 0, 0);
      bg2.fillStyle = '#17303c'; bg2.fillRect(0, 0, 512, 64);
      bg2.fillStyle = '#ffd98a'; bg2.font = 'bold 30px Consolas,monospace';
      bg2.textAlign = 'center'; bg2.textBaseline = 'middle';
      bg2.fillText('0.38G · MARS GRAVITY LEAGUE', 256, 34);
      var btex = new THREE.CanvasTexture(bc);
      btex.colorSpace = THREE.SRGBColorSpace;
      var banner = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.58),
        new THREE.MeshBasicMaterial({ map: btex }));
      banner.position.set(0, 4.42, -6.68);
      tag(banner);
      group.add(banner);
    })();

    /* ================= 蹦床/弹跳区(西区):框/床面/围网 ================= */
    var trampMat;
    (function buildTrampoline() {
      var tr = new THREE.Group();
      tr.position.set(-4.2, 0, -1);
      group.add(tr);
      tr.add(cyl(mMetalDark, 1.78, 1.86, 0.5, 0, 0, 0, 26));
      var pad = cyl(MARS.matStd(null, { color: 0xc9332e, roughness: 0.85 }), 1.80, 1.80, 0.09, 0, 0.47, 0, 26);
      tag(pad);
      tr.add(pad);
      trampMat = cyl(mMat, 1.46, 1.46, 0.05, 0, 0.50, 0, 26);
      tr.add(trampMat);
      var netC = new THREE.Mesh(new THREE.CylinderGeometry(1.84, 1.84, 1.25, 20, 1, true), mNet);
      netC.position.y = 1.18;
      netC.raycast = function () { };
      tr.add(netC);
      for (var i = 0; i < 4; i++) {
        var a = i / 4 * Math.PI * 2 + 0.4;
        tr.add(cyl(mSteel, 0.025, 0.025, 1.35, Math.cos(a) * 1.80, 0.5, Math.sin(a) * 1.80, 8));
      }
      gym.trampMat = trampMat;
    })();

    /* ================= 翼装滑翔索(北侧):双立柱 + 钢索 ================= */
    (function buildFlightLine() {
      [-3.4, 3.4].forEach(function (x) {
        var pole = new THREE.Group();
        pole.position.set(x, 0, 4.2);
        group.add(pole);
        var p1 = cyl(mSteel, 0.05, 0.06, 3.55, 0, 0, 0, 10);
        tag(p1);
        pole.add(p1);
        pole.add(box(mMetalDark, 0, 0, 0, 0.7, 0.08, 0.7, false));
        var brace = cyl(mSteel, 0.03, 0.03, 1.6, x > 0 ? 0.42 : -0.42, 0, 0, 8);
        brace.rotation.z = x > 0 ? 0.65 : -0.65;
        pole.add(brace);
      });
      var cable = cyl(mSteel, 0.014, 0.014, 6.9, 0, 3.50, 4.2, 6);
      cable.rotation.z = Math.PI / 2;
      group.add(cable);
      group.add(box(mWarm, 0, 3.30, 4.2, 0.5, 0.07, 0.16, false));      // 索道中点标记灯
    })();

    /* ================= 储物柜 + 器械区(西墙) ================= */
    (function buildLockers() {
      var lk = new THREE.Group();
      lk.position.set(-5.7, 0, 2.4);   // 【移回穹内 2026-12-03】原 (-6.55,3.4):柜组中心距心 7.38,末端柜外角达 8.68 > 壳 R8.5、且柜顶(1.9 高)处玻璃只允许 8.29——末柜穿出玻璃。内移到 (-5.7,2.4):最远角(长凳端)≈7.93、柜顶角≈7.5,全部留 0.35+ 余量;仍靠西墙、不挡哑铃架(-6.35,-3.4)/单车(-4.9,5.9)/滑索柱
      lk.rotation.y = Math.PI / 2 - 0.35;
      group.add(lk);
      for (var i = 0; i < 5; i++) {
        var cab = box(mHull, (i - 2) * 0.62, 0, 0, 0.56, 1.9, 0.42);
        tag(cab);
        lk.add(cab);
        lk.add(box(mMetalDark, (i - 2) * 0.62, 1.52, 0.22, 0.3, 0.05, 0.02, false));  // 通风口
        lk.add(box(mGlow, (i - 2) * 0.62 + 0.18, 0.95, 0.22, 0.045, 0.045, 0.02, false)); // 锁扣灯
      }
      lk.add(box(MARS.matLambert(T.wood), 0, 0, 0.75, 2.9, 0.07, 0.42));  // 换鞋长凳
      lk.add(box(mMetalDark, 0, 0, 0.75, 0.08, 0.42, 0.08, false));
    })();
    (function buildEquipment() {
      // 哑铃架:斜架 + 4 对哑铃(球+杆)
      var rk = new THREE.Group();
      rk.position.set(-6.35, 0, -3.4);
      rk.rotation.y = Math.PI / 2;
      group.add(rk);
      rk.add(box(mMetalDark, 0, 0.15, 0, 1.7, 0.06, 0.4, false));
      rk.add(box(mMetalDark, 0, 0.55, 0, 1.7, 0.06, 0.4, false));
      for (var i = 0; i < 4; i++) {
        [-0.28, 0.28].forEach(function (zo) {
          var db = new THREE.Group();
          db.position.set(-0.6 + i * 0.4, i % 2 ? 0.68 : 0.28, zo);
          rk.add(db);
          var bar = cyl(mSteel, 0.016, 0.016, 0.34, 0, 0, 0, 8);
          bar.rotation.x = Math.PI / 2;
          db.add(bar);
          [-0.15, 0.15].forEach(function (off) {
            var w = new THREE.Mesh(new THREE.SphereGeometry(0.055 + i * 0.008, 10, 8), mMetalDark);
            w.position.set(0, 0.0, off);
            w.castShadow = true;
            db.add(w);
          });
        });
      }
      tag(rk.children[0]);
      // 动感单车:轮 + 车架 + 座 + 把
      var bk = new THREE.Group();
      bk.position.set(-4.9, 0, 5.9);
      bk.rotation.y = 0.8;
      group.add(bk);
      var wheel = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.035, 8, 22), mMetalDark);
      wheel.position.set(0, 0.32, 0.28);
      wheel.castShadow = true;
      bk.add(wheel);
      bk.add(cyl(mSteel, 0.025, 0.025, 0.55, 0, 0.25, 0.05, 8));
      bk.add(box(mMetalDark, 0, 0.78, -0.18, 0.24, 0.06, 0.16, false));   // 座
      bk.add(box(mSteel, 0, 0.88, 0.30, 0.4, 0.04, 0.05, false));         // 把
      bk.add(box(mMetalDark, 0, 0, 0, 0.06, 0.10, 0.95, false));         // 底梁
      tag(bk.children[3]);
      // 瑜伽垫卷 ×3(休息区旁)
      [[-5.9, -5.2, 0x2a9d8f], [-5.55, -5.45, 0xe56b9f], [-5.2, -5.2, 0xe8b23f]].forEach(function (m) {
        var roll = cyl(MARS.matStd(null, { color: m[2], roughness: 0.9 }), 0.09, 0.09, 0.62, m[0], 0, m[1], 12);
        group.add(roll);
      });
    })();

    /* ================= 休息区(西南角):长椅/饮水/绿植 ================= */
    (function buildRest() {
      var rs = new THREE.Group();
      rs.position.set(-3.9, 0, -6.1);
      rs.rotation.y = 0.5;
      group.add(rs);
      [0, 1.15].forEach(function (x) {
        var bench = box(MARS.matLambert(T.wood), x - 0.55, 0.42, 0, 0.95, 0.07, 0.4);
        tag(bench);
        rs.add(bench);
        rs.add(box(mMetalDark, x - 0.55, 0, 0, 0.07, 0.42, 0.34, false));
      });
      var disp = box(mHull, 1.55, 0, 0.1, 0.5, 1.2, 0.45);
      tag(disp);
      rs.add(disp);
      rs.add(box(mWater, 1.55, 0.74, 0.34, 0.26, 0.38, 0.03, false));
      rs.add(cyl(mWater, 0.15, 0.15, 0.46, 1.55, 1.2, 0.1, 12));
      var pot = cyl(mMetalDark, 0.26, 0.20, 0.38, -1.5, 0, 0.1, 12);
      rs.add(pot);
      [[0, 0.85, 0, 0.30], [0.18, 0.7, 0.1, 0.22], [-0.17, 0.74, -0.08, 0.24]].forEach(function (s) {
        var blob = new THREE.Mesh(new THREE.IcosahedronGeometry(s[3], 1), mLeaf);
        blob.position.set(-1.5 + s[0], s[1], 0.1 + s[2]);
        blob.castShadow = true;
        rs.add(blob);
      });
    })();

    /* ================= 门内吊牌 ================= */
    (function buildSign() {
      var c = document.createElement('canvas'); c.width = 384; c.height = 56;
      var g = c.getContext('2d');
      g.fillStyle = '#101a12'; g.fillRect(0, 0, 384, 56);
      g.strokeStyle = '#8ff0a4'; g.lineWidth = 3; g.strokeRect(3, 3, 378, 50);
      g.fillStyle = '#8ff0a4'; g.font = 'bold 25px Consolas,monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('GYM · 低重力运动馆 0.38G', 192, 30);
      var tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      var sign = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.44),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
      sign.position.set(0, 3.05, 6.55);
      sign.rotation.y = Math.PI;
      tag(sign);
      group.add(sign);
      group.add(box(mMetalDark, 0, 3.28, 6.55, 0.05, 0.45, 0.05, false));
    })();

    /* ================= 帧更新 ================= */
    var scoreShown = -1, scoreT = 0;
    gym.update = function (dt, t) {
      // 蹦床床面:随蹦床女孩的落点下陷回弹(creatures 写 MARS.gymState.bounceK)
      if (gym.trampMat) {
        var bk = MARS.gymState ? MARS.gymState.bounceK : 0;
        gym.trampMat.position.y = 0.525 - bk * 0.15;
        gym.trampMat.scale.set(1 + bk * 0.03, 1, 1 + bk * 0.03);
      }
      // 球网被球穿过后轻晃
      if (gym.net) gym.net.rotation.x = Math.sin(t * 1.7) * 0.02;
      // 计分牌:分数变化时重绘(节流 0.4s)
      scoreT += dt;
      var cur = MARS.gymState ? MARS.gymState.score : 0;
      if (scoreT > 0.4 && cur !== scoreShown) {
        scoreT = 0; scoreShown = cur;
        drawScore();
      }
    };

    return gym;
  };
})();
