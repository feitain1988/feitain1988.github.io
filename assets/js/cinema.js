/* ============================================================
 * 火星基地 · cinema.js
 * 影院穹顶 cin(0,-36)R8.5:
 *   北弧大银幕(动态:待机海报 / 放映中)+ 弧形深色背墙 +
 *   三排阶梯座椅(面向北,靠背在南)+ 中央红毯 + 放映亭光束。
 *   点击银幕或座椅 → 影院卡片(对接飞牛影视在线放映)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var CX = 0, CZ = -36;   // 影院穹顶中心

  /* 全局放映状态(ui.js 打开放映层时置 true) */
  MARS.cinemaState = { playing: false };

  MARS.buildCinema = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    scene.add(group);
    var cinema = { group: group };

    var mFrame = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.45, metalness: 0.75 });
    var mFrameDark = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.5, metalness: 0.7 });

    function tag(obj) {
      obj.userData.station = 'cinema';
      obj.userData.label = '影院 · 开始放映';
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

    var SCREEN_Z = CZ - 7.35;   // 银幕面位置(幕面微前于背墙)

    /* ================= 北弧背墙 + 舞台 ================= */
    (function buildWall() {
      // 北弧墙板(cylθ=180° 中心,跨 66°)
      var thS = (180 - 33) * Math.PI / 180;
      var wall = new THREE.Mesh(
        new THREE.CylinderGeometry(7.9, 7.9, 4.6, 32, 1, true, thS, 66 * Math.PI / 180),
        MARS.matLambert(null, { color: 0x17141a, side: THREE.DoubleSide })
      );
      wall.position.set(CX, F + 2.3, CZ);
      group.add(wall);
      // 舞台
      group.add(box(mFrameDark, 0, F, SCREEN_Z - 0.55, 9.6, 0.42, 1.2));
      group.add(box(MARS.matLambert(null, { color: 0x2a2226 }), 0, F + 0.42, SCREEN_Z - 0.35, 9.6, 0.45, 1.5));
      // 侧柱 + 灯带 + 顶部格栅
      [-4.9, 4.9].forEach(function (x) {
        group.add(box(mFrame, CX + x, F, SCREEN_Z + 0.25, 0.5, 5.0, 0.7));
        group.add(box(MARS.matBasic(null, { color: 0x74d0ee }), CX + x, F + 2.4, SCREEN_Z + 0.62, 0.14, 1.6, 0.1, false));
      });
      group.add(box(mFrameDark, 0, F + 4.9, SCREEN_Z + 0.2, 10.0, 0.35, 0.9));
    })();

    /* ================= 银幕 =================
     * 【放大 2026-12-02】用户嫌小:银幕放大到占满北弧前墙 —— 前墙
     * 立面由两侧柱(±4.9)与顶部格栅(底沿 F+4.9)围成,墙板高 4.6。
     * 新银幕 9.4×4.3:左右缘 ±4.7 与侧柱内缘(±4.65)齐平、由侧柱
     * 当天然边框;竖向 F+0.25…F+4.55(下沿藏在舞台后,实际可见
     * F+0.87…F+4.55),顶沿距格栅留 0.35、距墙顶留 0.05。幕面 z
     * 不动(SCREEN_Z+0.34):幕角平面距 sqrt(4.7²+7.01²)=8.44 <
     * 穹壳 R8.5 不穿玻璃;幕面在弧形墙板之前(墙面在 x=±4.7 处
     * 的 z 已退到幕后 0.6+),不穿墙。背板同步放大 9.8×4.6。
     * 画布 256×144 → 320×144:与新幕面宽高比(2.19)基本一致,
     * 海报/字幕不变形(drawScreen 的 W 同步改 320,海报火星球
     * 等绝对坐标元素 x +64 保持原构图位置)。 */
    var screenMesh;
    (function buildScreen() {
      group.add(box(MARS.matLambert(null, { color: 0x0a0a0c }), 0, F + 0.2, SCREEN_Z + 0.29, 9.8, 4.6, 0.06));   // 【纸薄化 2026-12-03】背板 0.45 → 0.06:银幕是纸一样薄的面板,只留薄背板当前框;前脸位置不变(SCREEN_Z+0.32,幕面 +0.34)
      var cv = document.createElement('canvas');
      /* 【分辨率修复 2026-12-03】320×144 + NearestFilter 贴 9.4m 银幕
       * 只有 34 px/m,海报字全是锯齿块。座位距幕 3~7m,升到
       * 1920×864(204 px/m):drawScreen 仍按 320×144 虚拟坐标绘制,
       * 入口 setTransform(×6) 放大;过滤 Linear + 各向异性 8 */
      cv.width = 1920; cv.height = 864;
      var ctx = cv.getContext('2d');
      var tex = new THREE.CanvasTexture(cv);
      tex.magFilter = THREE.LinearFilter;
      tex.anisotropy = 8;
      tex.colorSpace = THREE.SRGBColorSpace;
      screenMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(9.4, 4.3),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      screenMesh.position.set(0, F + 2.4, SCREEN_Z + 0.34);
      group.add(screenMesh);
      tag(screenMesh);
      cinema.screen = { ctx: ctx, tex: tex, canvas: cv };
    })();

    /* ================= 放映亭 + 光束(南门内侧上空)================= */
    var beamMat, beam;
    (function buildBeam() {
      group.add(box(mFrame, 0, F + 4.5, -30.6, 1.5, 1.1, 1.3));
      group.add(box(MARS.matBasic(null, { color: 0xffe9c0 }), 0, F + 4.5, -29.9, 0.9, 0.6, 0.1, false));
      beamMat = new THREE.MeshBasicMaterial({
        color: 0xfff2d0, transparent: true, opacity: 0.10,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      var len = 12.0;
      beam = new THREE.Mesh(new THREE.ConeGeometry(2.2, len, 4, 1, true), beamMat);
      beam.rotation.x = Math.PI / 2;
      beam.position.set(0, F + 4.9, -36.6);
      beam.scale.set(1, 1, 0.6);
      beam.visible = false;
      group.add(beam);
      var projLight = new THREE.PointLight(0x9ec4e8, 0.0, 16, 1.6);
      projLight.position.set(0, F + 3.4, SCREEN_Z + 1.5);
      group.add(projLight);
      cinema.projLight = projLight;
    })();

    /* ================= 阶梯座椅(3 排 ×5,面向北)================= */
    (function buildSeats() {
      var mSeat = MARS.matLambert(null, { color: 0x8f3a46 });
      var mSeatDark = MARS.matLambert(null, { color: 0x703038 });
      var ROWS = [
        { z: -40.2, h: 0 },    // 前排(离幕近)【修复:影院穹顶南移 (0,-27)→(0,-36) 时座排/放映亭/壁灯/红毯漏改,曾整体留在旧址、后排与壁灯已出穹顶密封罩;现统一 -9 南移】
        { z: -38.2, h: 0.45 },   // 【阶梯坡度 2026-12-02】原每排只抬 0.3,看着仍是平地排排坐;改为真实影院式累进抬高:中排 +0.45、后排 +0.95(平台顶 F+0.12 / F+0.57 / F+1.07),前低后高成明确坡面,后排视线越过前排头顶。座位数量(3×5)/朝向(向北)/排距(2.0)不变,只改高度;后排靠背顶 F+1.98,仍在放映光束(F+4.9)与穹顶之下,不挡光束、不挡南门走道
        { z: -36.2, h: 0.95 }
      ];
      ROWS.forEach(function (row) {
        group.add(box(MARS.matLambert(T.metalDark), 0, F, row.z, 9.2, row.h + 0.12, 1.7, false));
        for (var i = 0; i < 5; i++) {
          var x = (i - 2) * 1.5;
          var y = F + row.h + 0.12;
          var seat = box(mSeat, x, y, row.z, 0.95, 0.16, 0.9);
          group.add(seat);
          tag(seat);
          var back = box(mSeatDark, x, y + 0.16, row.z + 0.4, 0.95, 0.75, 0.18);
          group.add(back);
          tag(back);
          group.add(box(mFrameDark, x - 0.55, y, row.z, 0.12, 0.3, 0.85));
          group.add(box(mFrameDark, x + 0.55, y, row.z, 0.12, 0.3, 0.85));
          group.add(box(MARS.matBasic(null, { color: 0x74d0ee }), x, y + 0.92, row.z + 0.36, 0.3, 0.03, 0.03, false));
        }
      });
      // 侧壁灯 ×3 对
      [[-5.3, 1], [5.3, -1]].forEach(function (w) {
        for (var k = 0; k < 3; k++) {
          var scone = box(MARS.matBasic(null, { color: 0x74d0ee }), w[0], F + 1.7 + k * 0.9, -31.5 - k * 2.3, 0.08, 0.45, 0.12, false);
          group.add(scone);
        }
      });
    })();

    /* ================= 入口红毯 + 指示牌 ================= */
    (function buildCarpet() {
      var carpet = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 10.5), MARS.matLambert(null, { color: 0x8f3a46 }));
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(0, F + 0.02, -34.9);
      carpet.receiveShadow = true;
      group.add(carpet);
      group.add(box(MARS.matBasic(null, { color: 0x8f3a46 }), 2.6, F, -30.2, 0.1, 1.5, 0.5, false));
      group.add(box(MARS.matBasic(null, { color: 0xffe9c0 }), 2.47, F + 0.95, -30.2, 0.05, 0.38, 0.36, false));
    })();

    /* ================= 银幕画面动态绘制 ================= */
    function drawScreen(t) {
      var g = cinema.screen.ctx, W = 320, H = 144;
      g.setTransform(6, 0, 0, 6, 0, 0);   // 320×144 虚拟坐标 → 1920×864 画布
      if (!MARS.cinemaState.playing) {
        var grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#101a30'); grad.addColorStop(1, '#2a1420');
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        for (var i = 0; i < 70; i++) {
          var sx = (i * 61 + 13) % W, sy = (i * 37 + 7) % (H - 40);
          g.fillStyle = i % 6 ? '#6a7a9a' : '#d8e8ff';
          g.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2 + i));
          g.fillRect(sx, sy, 0.5, 0.5);   // 高清画布下星点收细
        }
        g.globalAlpha = 1;
        g.fillStyle = '#c0582e';
        g.beginPath(); g.arc(272, 96, 34, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#a84828';
        g.fillRect(250, 88, 44, 8); g.fillRect(262, 106, 30, 6);
        g.fillStyle = '#8fd8f0';
        g.font = 'bold 24px Consolas, monospace';
        g.textAlign = 'center';
        g.fillText('MARS CINEMA', W / 2, 58);
        g.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.2);
        g.fillStyle = '#ffe9c0';
        g.font = '12px Consolas, monospace';
        g.fillText('▶ 点击银幕 · 接入影视库放映', W / 2, 84);
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(0,0,0,.05)';
        for (var y = 0; y < H; y += 4) g.fillRect(0, y, W, 0.5);
      } else {
        var flick = 0.92 + 0.08 * Math.sin(t * 30) * Math.random();
        g.fillStyle = 'rgb(' + (235 * flick | 0) + ',' + (235 * flick | 0) + ',' + (240 * flick | 0) + ')';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#0a0a0c';
        g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14);
        for (var k = 0; k < 90; k++) {
          g.fillStyle = 'rgba(0,0,0,.06)';
          g.fillRect(Math.random() * W, Math.random() * H, 0.8, 0.8);
        }
        g.fillStyle = '#101418';
        g.font = 'bold 16px Consolas, monospace';
        g.textAlign = 'center';
        g.fillText('NOW PLAYING · 正在放映', W / 2, H / 2 + 5);
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      cinema.screen.tex.needsUpdate = true;
    }

    /* ================= 帧更新 ================= */
    var acc = 0;
    cinema.update = function (dt, t) {
      acc += dt;
      if (acc > 0.13) { acc = 0; drawScreen(t); }
      var playing = MARS.cinemaState.playing;
      beam.visible = playing;
      if (playing) {
        beamMat.opacity = 0.10 + Math.sin(t * 24) * 0.015;
        cinema.projLight.intensity = 12 + Math.sin(t * 17) * 1.5;   // r159 物理光单位(坎德拉)
        cinema.projLight.color.setHSL(0.08 + 0.05 * Math.sin(t * 0.7), 0.5, 0.7);
      } else {
        cinema.projLight.intensity = 1.5 + 0.4 * Math.sin(t * 2.2);   // r159 物理光单位(坎德拉)
      }
    };

    return cinema;
  };
})();
