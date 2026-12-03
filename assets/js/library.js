/* ============================================================
 * 火星基地 · library.js
 * 图书穹顶 lib(25,10)R7:
 *   五排书架沿东侧弧排列(局部 +z 面向读者)
 *   每层书带可点击 → 弹出该架书目卡片 → 电子书直跳
 *   中央阅读角:圆桌 + 扶手椅 ×2 + 落地灯(暖光)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var LX = 25, LZ = 10;   // 图书穹顶中心

  MARS.buildLibrary = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    scene.add(group);
    var library = { group: group };

    var mFrame = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.45, metalness: 0.75 });
    var mWood = MARS.matLambert(T.wood);
    var bookMats = [
      MARS.matLambert(T.bookA),
      MARS.matLambert(T.bookB),
      MARS.matLambert(T.bookC),
      MARS.matLambert(T.bookD)
    ];

    function tag(obj, shelf, row) {
      obj.userData.station = 'bookshelf';
      obj.userData.shelf = shelf;
      obj.userData.row = row;
      obj.userData.label = '书架 · ' + (MARS.BOOKS[shelf] ? MARS.BOOKS[shelf].name : '图书');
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

    /* ================= 弧排书架 ×5(东侧弧)================= */
    var SHELF_R = 5.7;   // 【移回穹内 2026-12-03】原 6.15:书架高 2.75、背板径向 6.43,顶檐角距心 6.67,而 R7 穹壳在 2.85 高处只允许径向 6.39——书架上角穿出玻璃(全项目核查发现的同类问题)。内移到 5.7:顶檐角 6.23 ≤ 6.39,背板顶角 6.17 ≤ 6.44,全部回到穹内
    var ANGS = [-54, -27, 0, 27, 54];      // 世界方位角(度,0=东)
    var ROWS = 3;
    library.shelfMeshes = [];

    ANGS.forEach(function (deg, si) {
      var a = deg * Math.PI / 180;
      var cx = LX + Math.cos(a) * SHELF_R;
      var cz = LZ + Math.sin(a) * SHELF_R;
      var shelf = new THREE.Group();
      shelf.position.set(cx, F, cz);
      shelf.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));  // 局部 +z 朝穹顶心
      group.add(shelf);

      var SW = 0.55, SH = 2.75;
      shelf.add(box(mWood, 0, 0, -SW / 2 + 0.06, 3.1, SH, 0.1));    // 背板
      shelf.add(box(mWood, -1.5, 0, 0, 0.1, SH, SW));                // 左侧板
      shelf.add(box(mWood, 1.5, 0, 0, 0.1, SH, SW));                 // 右侧板
      shelf.add(box(mWood, 0, SH - 0.12, 0, 3.1, 0.12, SW));          // 顶板
      shelf.add(box(mFrame, 0, SH, 0, 3.24, 0.1, SW + 0.08));         // 金属顶檐
      // 层板 + 书带
      for (var row = 0; row < ROWS; row++) {
        var rowY = 0.35 + row * 0.82;
        shelf.add(box(mWood, 0, rowY - 0.06, 0, 2.95, 0.07, SW));
        var bandMat = bookMats[(si + row) % bookMats.length];
        var segWs = [1.0, 0.85, 0.9];
        var segXs = [-1.0, 0.05, 0.95];
        for (var s = 0; s < 3; s++) {
          var band = box(bandMat, segXs[s], rowY, 0.02, segWs[s], 0.62, SW - 0.22);
          if (row === 1 && s === 1) band.rotation.z = 0.05;
          tag(band, si, row);
          shelf.add(band);
          library.shelfMeshes.push(band);
        }
        var lamp = box(MARS.matBasic(null, { color: 0xffd9a0 }), 0, rowY - 0.075, 0.24, 2.7, 0.015, 0.03, false);
        shelf.add(lamp);
      }
      [[-1.4], [1.4]].forEach(function (p) {
        shelf.add(box(mFrame, p[0], 0, 0, 0.14, 0.08, SW));
      });
    });

    /* ================= 中央阅读角 ================= */
    (function buildReading() {
      // 圆桌 + 摊开的书
      var table = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 18), mWood);
      table.position.set(LX, F + 0.56, LZ);
      table.castShadow = true;
      group.add(table);
      group.add(box(mFrame, LX, F, LZ, 0.1, 0.56, 0.1));
      var openBook = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.03, 0.24), MARS.matLambert(null, { color: 0xf2eee2 }));
      openBook.position.set(LX, F + 0.61, LZ);
      openBook.rotation.y = 0.5;
      group.add(openBook);
      // 扶手椅 ×2(面向桌子)
      [[LX - 1.35, LZ - 0.6, 0.9], [LX + 1.3, LZ + 0.7, -2.3]].forEach(function (cfg) {
        var chair = new THREE.Group();
        chair.position.set(cfg[0], F, cfg[1]);
        chair.rotation.y = cfg[2];
        group.add(chair);
        var mChair = MARS.matLambert(null, { color: 0x8a5a3c });
        chair.add(box(mChair, 0, 0.2, 0, 0.85, 0.35, 0.85));
        chair.add(box(mChair, 0, 0.55, -0.42, 0.85, 0.6, 0.22));
        chair.add(box(MARS.matLambert(null, { color: 0xa06e48 }), 0, 0.57, -0.32, 0.72, 0.14, 0.1));
        [[-0.38, -0.38], [0.38, -0.38], [-0.38, 0.38], [0.38, 0.38]].forEach(function (p) {
          chair.add(box(mFrame, p[0], 0, p[1], 0.07, 0.2, 0.07));
        });
      });
      // 落地灯
      var lx = LX - 0.5, lz = LZ + 1.5;
      group.add(box(mFrame, lx, F, lz, 0.08, 1.75, 0.08));
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.4, 12, 1, true), MARS.matLambert(null, { color: 0xf2e8d8 }));
      shade.position.set(lx, F + 1.9, lz);
      shade.castShadow = true;
      group.add(shade);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), MARS.matBasic(null, { color: 0xffe9c0 }));
      bulb.position.set(lx, F + 1.8, lz);
      group.add(bulb);
      var libLight = new THREE.PointLight(0xffd9a0, 4, 11, 1.8);   // r159 物理光单位(坎德拉)
      libLight.position.set(lx, F + 2.0, lz);
      group.add(libLight);
    })();

    /* ================= 阅读区地毯 ================= */
    (function buildZone() {
      var rug = new THREE.Mesh(new THREE.CircleGeometry(3.2, 8), MARS.matLambert(T.carpet));
      rug.rotation.x = -Math.PI / 2;
      rug.rotation.z = Math.PI / 8;
      rug.position.set(LX, F + 0.015, LZ);
      rug.receiveShadow = true;
      group.add(rug);
    })();

    return library;
  };
})();
