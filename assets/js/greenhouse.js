/* ============================================================
 * 火星基地 · greenhouse.js
 * 温室穹顶 green(22,-27)R7.5 —— 基地的粮仓(种植区):
 *   · 4 条土豆田(土垄床 / 水培托盘床交替 + 品种灯 + 喷淋管);
 *     植株由 MARS.botany 按真实结构组装:分株分叶(茎/复叶/叶脉
 *     PBR 叶面)、阶段错开(幼苗/生长/开花带花/结果带块茎)
 *   · 中央步道 + 门口收成箱 / 工具架 / 水箱
 *   · 后区:番茄攀援架(藤蔓 + 单叶 + 果穗)+ 一棵橘子树(枝 + 叶簇)
 *   · 环流通风扇 + 农情信息终端(点击出温室卡片)
 * 本地坐标系:组原点=穹顶心,局部 +z 朝向气闸门(枢纽方向)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var GX = 22, GZ = -27;            // 温室穹顶中心(与 dome.js DOMES 一致)
  var ENTER_AZ = 129.2 * Math.PI / 180;             // 门口世界方位角(朝枢纽,弧度)
  var GYAW = Math.atan2(Math.cos(ENTER_AZ), Math.sin(ENTER_AZ));  // 局部 +z → 门口

  MARS.buildGreenhouse = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    group.position.set(GX, F, GZ);
    group.rotation.y = GYAW;
    scene.add(group);
    var greenhouse = { group: group };

    var rng = MARS.rng(20261202);

    /* ---------- 材质 ---------- */
    var mHull = MARS.matLambert(T.hull);
    var mMetalDark = MARS.matLambert(T.metalDark);
    var mMetal = MARS.matLambert(T.metal);
    var mSoil = MARS.matLambert(T.soilDark);
    var mWood = MARS.matLambert(T.wood);
    var mPlate = MARS.matLambert(T.plate);
    var mGlow = MARS.matBasic(null, { color: 0x74d0ee });
    var mGrow = MARS.matBasic(null, { color: 0xff5fd0 });   // 品种灯(品红)
    var mOrange = MARS.matStd(null, { color: 0xe8943a, roughness: 0.42, envMapIntensity: 0.7 });
    var mMist = MARS.matBasic(null, { color: 0xd8f4ff, transparent: true, opacity: 0.22, depthWrite: false });
    var mWater = MARS.matLambert(null, { color: 0x4a90c4 });

    function tag(obj) {
      obj.userData.station = 'greenhouse';
      obj.userData.label = '温室穹顶 · 种植区 🌱';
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

    /* ================= 中央步道 ================= */
    (function buildWalkway() {
      for (var i = 0; i < 8; i++) {
        var z = -6.3 + i * 1.8;
        var plate = box(mPlate, 0, 0.015, z, 1.7, 0.03, 1.5, false);
        plate.rotation.y = (i % 2) * 0.04 - 0.02;
        group.add(plate);
      }
      [-0.92, 0.92].forEach(function (x) {
        group.add(box(mGlow, x, 0.028, 0, 0.05, 0.025, 13.4, false));
      });
    })();

    /* ================= 土豆田 ×4(土垄床 / 水培床交替)=================
     * 床体:白壳栽培床;偶数床 = 土壤垄行(中央土垄 + 两侧垄沟),
     * 奇数床 = 水培托盘(托盘面板 + 定植篮 + 营养液回流管)。
     * 植株由 MARS.botany.potatoPlant 按生长阶段组装(分株分叶:
     * 茎/复叶/花/块茎),每床 5 株阶段错开(幼苗/生长/开花/结果),
     * 高低错落。每床上方:品种灯条 + 喷淋管 + 喷头(原样保留)。
     */
    var BED_X = [-4.6, -2.4, 2.4, 4.6];
    var plants = [];      // 摇摆动画目标
    var mists = [];       // 喷雾动画目标
    var mNutrient = MARS.matStd(null, { color: 0x63c7b2, roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.55, envMapIntensity: 0.8 });
    var mPotDark = MARS.matStd(null, { color: 0x2e3134, roughness: 0.7, metalness: 0.2 });
    // 土垄:三角截面棱柱(挤出几何,沿床长方向)
    var ridgeGeo = (function () {
      var sh = new THREE.Shape();
      sh.moveTo(-0.27, 0); sh.lineTo(0.27, 0); sh.lineTo(0, 0.115); sh.closePath();
      var geo = new THREE.ExtrudeGeometry(sh, { depth: 5.5, bevelEnabled: false });
      geo.translate(0, 0, -2.75);
      return geo;
    })();
    var STAGE_ROT = [2, 0, 3, 1, 2];   // 每床 5 株的阶段轮换:开花/幼苗/结果/生长/开花
    BED_X.forEach(function (bx, bi) {
      var bed = new THREE.Group();
      bed.position.set(bx, 0, 0);
      group.add(bed);
      var hydro = bi % 2 === 1;

      // 床壁(白壳) + 端盖 + 底
      [-0.5, 0.5].forEach(function (sx) {
        bed.add(box(mHull, sx, 0, 0, 0.07, 0.44, 5.6));
      });
      [-2.78, 2.78].forEach(function (ez) {
        bed.add(box(mHull, 0, 0, ez, 1.07, 0.44, 0.07));
      });
      var plantY;
      if (!hydro) {
        // 基质(暗土)+ 中央土垄 + 两侧垄沟压痕
        var soil = box(mSoil, 0, 0.05, 0, 0.93, 0.34, 5.5, false);
        tag(soil);
        bed.add(soil);
        var ridge = new THREE.Mesh(ridgeGeo, mSoil);
        ridge.position.y = 0.385;
        ridge.receiveShadow = true;
        tag(ridge);
        bed.add(ridge);
        [-0.36, 0.36].forEach(function (fx) {
          bed.add(box(mSoil, fx, 0.378, 0, 0.20, 0.018, 5.5, false));
        });
        plantY = 0.485;      // 垄顶
      } else {
        // 水培托盘:托盘体 + 面板 + 营养液回流管(侧)+ 进液立管(端)
        var tray = box(mHull, 0, 0.05, 0, 0.93, 0.32, 5.5, false);
        tag(tray);
        bed.add(tray);
        bed.add(box(mMetal, 0, 0.375, 0, 0.95, 0.035, 5.56, false));
        var chan = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 5.5, 10), mNutrient);
        chan.rotation.x = Math.PI / 2;
        chan.position.set(0.40, 0.30, 0);
        bed.add(chan);
        var riser = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.30, 8), mMetal);
        riser.position.set(0.40, 0.22, -2.72);
        bed.add(riser);
        plantY = 0.40;       // 托盘面板面(定植篮另加高)
      }
      // 端头反光标 + 床号牌
      bed.add(box(mGlow, 0, 0.38, 2.83, 0.5, 0.05, 0.05, false));

      // 土豆植株 ×5(分株分叶,阶段错开)
      for (var p = 0; p < 5; p++) {
        var pz = -2.2 + p * 1.1;
        var px = (rng() - 0.5) * 0.16;
        var pzJ = pz + (rng() - 0.5) * 0.14;
        if (hydro) {
          // 定植篮:黑网篮扣在面板孔位上,植株从篮口长出
          var basket = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.070, 0.085, 12, 1, true), mPotDark);
          basket.position.set(px, plantY + 0.042, pzJ);
          bed.add(basket);
          var sponge = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.02, 10), mSoil);
          sponge.position.set(px, plantY + 0.082, pzJ);
          bed.add(sponge);
        }
        var stage = STAGE_ROT[(p + bi) % STAGE_ROT.length];
        var clu = MARS.botany.potatoPlant(rng, stage);
        // 水培结果株略沉:块茎落在托盘面板上,不悬空
        clu.position.set(px, hydro ? plantY + 0.085 - (stage === 3 ? 0.045 : 0) : plantY, pzJ);
        clu.rotation.y = rng() * Math.PI * 2;
        clu.traverse(function (o) { if (o.isMesh) tag(o); });
        bed.add(clu);
        plants.push({ g: clu, ph: bi * 0.7 + p * 0.9 });
      }

      // 品种灯条(品红) + 吊杆
      bed.add(box(mMetalDark, 0, 0.44, 0, 0.05, 1.42, 0.05));
      var bar = box(mGrow, 0, 1.88, 0, 0.08, 0.045, 4.9, false);
      bed.add(bar);
      // 喷淋管 + 喷头 + 喷雾球
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 5.3, 8), mMetal);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(0, 2.16, 0);
      bed.add(pipe);
      for (var n = 0; n < 4; n++) {
        var nz = -1.95 + n * 1.3;
        bed.add(box(mMetalDark, 0, 2.06, nz, 0.05, 0.12, 0.05, false));
        var mist = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mMist);
        mist.position.set(0, 1.9, nz);
        mist.scale.setScalar(0.6);
        bed.add(mist);
        mists.push({ m: mist, ph: bi * 1.1 + n * 0.55 });
      }
    });

    /* ================= 两盏生长补光 ================= */
    [-2.2, 2.2].forEach(function (x) {
      var light = new THREE.PointLight(0xff4fc0, 4, 8.5, 1.8);   // r159 物理光单位(坎德拉),生长补光
      light.position.set(x, 2.3, 0);
      group.add(light);
      greenhouse.lights = greenhouse.lights || [];
      greenhouse.lights.push(light);
    });

    /* ================= 番茄攀援架(后区) ================= */
    (function buildTrellis() {
      var tr = new THREE.Group();
      tr.position.set(0, 0, -5.55);
      group.add(tr);
      [-1.5, 1.5].forEach(function (x) {
        tr.add(box(mWood, x, 0, 0, 0.09, 2.3, 0.09));
      });
      tr.add(box(mWood, 0, 2.3, 0, 3.2, 0.08, 0.08));
      tr.add(box(mMetal, 0, 2.42, 0, 3.35, 0.05, 0.05, false));
      var vineRack = [];
      var mTomGreen = MARS.matStd(null, { color: 0x7aa83e, roughness: 0.5 });
      var mTomOrange = MARS.matStd(null, { color: 0xe07830, roughness: 0.45 });
      var mTomRed = MARS.matStd(null, { color: 0xd23c2a, roughness: 0.38, envMapIntensity: 0.7 });
      [-1.05, -0.35, 0.35, 1.05].forEach(function (x, vi) {
        // 藤蔓:沿架蜿蜒上爬的管状茎(样条管)+ 单叶错落 + 果穗
        var vine = new THREE.Group();
        tr.add(vine);
        var pts = [];
        for (var pi = 0; pi <= 5; pi++) {
          var py = 0.06 + pi * 0.45;
          pts.push(new THREE.Vector3(
            x + Math.sin(pi * 1.7 + vi * 2.1) * 0.07, py, Math.cos(pi * 2.3 + vi) * 0.045));
        }
        var curve = new THREE.CatmullRomCurve3(pts);
        var stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.015, 6),
          MARS.botany.mats.stem);
        stem.castShadow = true;
        tag(stem);
        vine.add(stem);
        for (var li = 0; li < 9; li++) {
          var lt = 0.10 + li * 0.105;
          var lp = curve.getPoint(lt);
          var leaf = MARS.botany.makeLeaf(0.15 + rng() * 0.06, 0.075,
            li % 4 === 0 ? MARS.botany.mats.leafDark : null);
          leaf.position.copy(lp);
          leaf.rotation.set(0.7 + rng() * 0.5, rng() * Math.PI * 2, 0);
          tag(leaf);
          vine.add(leaf);
        }
        // 果穗 ×3:一串 3~5 颗,红/橙/青按成熟度混搭,垂在藤侧
        [0.34, 0.55, 0.76].forEach(function (ct, ci) {
          if ((ci + vi) % 3 === 2 && ci === 2) return;   // 顶穗不是每株都有
          var cp = curve.getPoint(ct);
          var cluster = new THREE.Group();
          cluster.position.set(cp.x + 0.07, cp.y - 0.03, cp.z + 0.07);
          vine.add(cluster);
          var twig = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.09, 5),
            MARS.botany.mats.stem);
          twig.position.y = 0.03;
          cluster.add(twig);
          var nf = 3 + (rng() * 3 | 0);
          for (var fi = 0; fi < nf; fi++) {
            var fm = fi === 0 ? mTomRed : (fi === 1 ? mTomOrange : (rng() > 0.45 ? mTomRed : mTomGreen));
            var tom = new THREE.Mesh(new THREE.SphereGeometry(0.042 + rng() * 0.014, 12, 10), fm);
            var fa = fi / nf * Math.PI * 2;
            tom.position.set(Math.cos(fa) * 0.05, -0.03 - (fi % 2) * 0.045, Math.sin(fa) * 0.05);
            tom.castShadow = true;
            tag(tom);
            cluster.add(tom);
          }
        });
        vineRack.push(x);
      });
      greenhouse.vines = vineRack;
    })();

    /* ================= 橘子树(右后角) ================= */
    (function buildTree() {
      var tree = new THREE.Group();
      tree.position.set(3.4, 0, -4.4);
      group.add(tree);
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.5, 14), mMetalDark);
      pot.position.y = 0.25;
      pot.castShadow = true;
      tree.add(pot);
      var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.5, 10), mWood);
      trunk.position.y = 1.25;
      trunk.castShadow = true;
      tag(trunk);
      tree.add(trunk);
      // 三根侧枝伸向树冠簇心
      var crowns = [[0, 2.35, 0, 0.52], [0.36, 2.12, 0.24, 0.38], [-0.32, 2.22, -0.22, 0.40], [0.10, 1.98, -0.36, 0.32]];
      crowns.forEach(function (s, ci) {
        if (ci > 0) {
          var bFrom = new THREE.Vector3(0, 1.85, 0), bTo = new THREE.Vector3(s[0], s[1], s[2]);
          var bDir = bTo.clone().sub(bFrom);
          var branch = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.05, bDir.length(), 7), mWood);
          branch.position.copy(bFrom).add(bTo).multiplyScalar(0.5);
          branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), bDir.normalize());
          branch.castShadow = true;
          tree.add(branch);
        }
        // 树冠 = 单叶簇(分叶不糊团)+ 枝下垂果
        var cluster = MARS.botany.leafCluster(rng, { count: 15, radius: s[3], leafLen: 0.27 });
        cluster.position.set(s[0], s[1], s[2]);
        cluster.traverse(function (o) { if (o.isMesh) tag(o); });
        tree.add(cluster);
        var no = ci === 0 ? 3 : 2;
        for (var oi = 0; oi < no; oi++) {
          var org = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mOrange);
          org.position.set(s[0] + (rng() - 0.5) * s[3] * 1.1, s[1] - s[3] * 0.55 - rng() * 0.1, s[2] + (rng() - 0.5) * s[3] * 1.1);
          org.castShadow = true;
          tag(org);
          tree.add(org);
        }
      });
    })();

    /* ================= 水箱 + 水泵(门左) ================= */
    (function buildTank() {
      var tk = new THREE.Group();
      tk.position.set(-3.2, 0, 5.2);
      tk.rotation.y = 0.5;
      group.add(tk);
      var tank = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 1.35, 16), mMetal);
      tank.position.y = 0.85;
      tank.castShadow = true;
      tag(tank);
      tk.add(tank);
      var lid = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), mMetalDark);
      lid.position.y = 1.52;
      tk.add(lid);
      var band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.02, 6, 24), mGlow);
      band.geometry.rotateX(Math.PI / 2);
      band.position.y = 1.1;
      tk.add(band);
      // 液位窗
      tk.add(box(mWater, 0.41, 0.6, 0, 0.04, 0.7, 0.22, false));
      // 支腿
      [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]].forEach(function (p) {
        tk.add(box(mMetalDark, p[0], 0, p[1], 0.07, 0.18, 0.07, false));
      });
      // 泵 + 主管线(通向床区)
      tk.add(box(mMetalDark, -0.85, 0, 0.25, 0.5, 0.5, 0.4));
      var pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.4, 8), mMetal);
      pipe.rotation.z = Math.PI / 2;
      pipe.rotation.y = -0.5;
      pipe.position.set(-1.9, 0.35, 1.3);
      tk.add(pipe);
    })();

    /* ================= 工具架(门右) ================= */
    (function buildRack() {
      var rk = new THREE.Group();
      rk.position.set(3.3, 0, 5.3);
      rk.rotation.y = -0.55;
      group.add(rk);
      rk.add(box(mMetalDark, 0, 0, 0, 1.4, 0.08, 0.45));
      [-0.65, 0.65].forEach(function (x) {
        rk.add(box(mMetalDark, x, 0.08, 0, 0.07, 1.75, 0.07));
      });
      rk.add(box(mMetal, 0, 1.83, 0, 1.5, 0.07, 0.5));
      // 铲子 ×2 + 喷壶
      [-0.35, 0.1].forEach(function (x, i) {
        rk.add(box(mWood, x, 1.9, 0, 0.05, 0.9, 0.05, false));
        rk.add(box(mMetal, x, 1.86 + 0.02, 0, 0.13, 0.12, 0.02, false));
      });
      var can = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 10), mMetal);
      can.position.set(0.5, 2.0, 0);
      can.castShadow = true;
      tag(can);
      rk.add(can);
    })();

    /* ================= 收成箱(门口) ================= */
    (function buildCrates() {
      [[1.55, 6.15, 0.2, 0], [1.95, 6.35, 0.16, 0.7]].forEach(function (c) {
        var crate = new THREE.Mesh(MARS.sharedBox(), MARS.matLambert(T.crate));
        crate.scale.set(0.62, 0.5, 0.62);
        crate.position.set(c[0], 0.25, c[1]);
        crate.rotation.y = c[3];
        crate.castShadow = true;
        tag(crate);
        group.add(crate);
      });
    })();

    /* ================= 农情信息终端 ================= */
    var termCtx, termTex;
    (function buildTerminal() {
      var tm = new THREE.Group();
      tm.position.set(-1.6, 0, 4.6);
      tm.rotation.y = 0.75;
      group.add(tm);
      tm.add(box(mMetalDark, 0, 0, 0, 0.34, 0.95, 0.34));
      tm.add(box(mMetal, 0, 0.95, 0, 0.5, 0.08, 0.5, false));
      var cv = document.createElement('canvas');
      cv.width = 576; cv.height = 384;   // 【分辨率修复 2026-12-03】192×128+Nearest → ×3;drawTerm 入口 setTransform(×3)
      termCtx = cv.getContext('2d');
      termTex = new THREE.CanvasTexture(cv);
      termTex.magFilter = THREE.LinearFilter;
      termTex.anisotropy = 8;
      termTex.colorSpace = THREE.SRGBColorSpace;
      var scr = new THREE.Mesh(
        new THREE.PlaneGeometry(0.78, 0.52),
        new THREE.MeshBasicMaterial({ map: termTex })
      );
      scr.position.set(0, 1.42, 0.055);
      scr.rotation.x = -0.28;
      scr.castShadow = false;
      tag(scr);
      tm.add(scr);
      var shell = box(mMetalDark, 0, 1.13, 0.02, 0.9, 0.62, 0.03, false);   // 【纸薄化 2026-12-03】终端背壳 0.08 → 0.03
      shell.rotation.x = -0.28;
      tag(shell);
      tm.add(shell);
      // 支臂
      tm.add(box(mMetal, 0, 1.02, -0.14, 0.08, 0.3, 0.08, false));
    })();
    function drawTerm(t) {
      var g = termCtx, W = 192, H = 128;
      g.setTransform(3, 0, 0, 3, 0, 0);
      g.fillStyle = '#0a1410'; g.fillRect(0, 0, W, H);
      g.strokeStyle = '#1e3a30'; g.lineWidth = 2; g.strokeRect(2, 2, W - 4, H - 4);
      g.fillStyle = '#8ff0a4'; g.font = 'bold 15px Consolas,monospace';
      g.fillText('GREENHOUSE FARM', 12, 24);
      g.font = '11px Consolas,monospace';
      g.fillStyle = '#c8f4d4';
      var gh = MARS.greenhouseGrowth;
      g.fillText(gh ? ('土豆 ×20  ' + gh.stage + ' D-' + String(gh.dayInCycle).padStart(2, '0')) : '土豆 ×20 块  生长中', 12, 46);
      g.fillText('番茄 ×12 串  D-12', 12, 64);
      g.fillText('橘树 1 株  稳定', 12, 82);
      g.fillStyle = '#ffd98a';
      var blink = (t % 1.2) < 0.6 ? '_' : ' ';
      g.fillText('雾培循环 87% ' + blink, 12, 104);
      g.fillStyle = '#0d2620';
      for (var y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
      termTex.needsUpdate = true;
    }
    drawTerm(0);

    /* ================= 门内吊牌 ================= */
    (function buildSign() {
      var c = document.createElement('canvas'); c.width = 320; c.height = 56;
      var g = c.getContext('2d');
      g.fillStyle = '#0c1a12'; g.fillRect(0, 0, 320, 56);
      g.strokeStyle = '#8ff0a4'; g.lineWidth = 3; g.strokeRect(3, 3, 314, 50);
      g.fillStyle = '#8ff0a4'; g.font = 'bold 26px Consolas,monospace';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('GREENHOUSE · 种植穹顶', 160, 30);
      var tex = new THREE.CanvasTexture(c);
      tex.magFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      var sign = new THREE.Mesh(
        new THREE.PlaneGeometry(2.6, 0.46),
        new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide })
      );
      sign.position.set(0, 3.15, 5.45);
      sign.rotation.y = Math.PI;
      sign.castShadow = false;
      tag(sign);
      group.add(sign);
      // 吊杆
      group.add(box(mMetalDark, 0, 3.38, 5.45, 0.05, 0.5, 0.05, false));
    })();

    /* ================= 环流通风扇(后壁) ================= */
    var fanSpin;
    (function buildFan() {
      var fn = new THREE.Group();
      fn.position.set(0, 2.55, -6.75);
      group.add(fn);
      var ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 8, 20), mMetalDark);
      ring.castShadow = false;
      fn.add(ring);
      [[-0.42, 0], [0.42, 0], [0, -0.42], [0, 0.42]].forEach(function (p) {
        fn.add(box(mMetalDark, p[0], p[1] - 0.025, 0.05, 0.1, 0.05, 0.08, false));
      });
      fanSpin = new THREE.Group();
      fn.add(fanSpin);
      for (var i = 0; i < 3; i++) {
        var blade = box(mMetal, 0, 0, 0, 0.09, 0.34, 0.03, false);
        blade.position.y = 0.17;
        var hold = new THREE.Group();
        hold.rotation.z = i * Math.PI * 2 / 3;
        hold.add(blade);
        fanSpin.add(hold);
      }
      fn.add(box(mGlow, 0, -0.5, 0.06, 0.3, 0.03, 0.05, false));
    })();

    /* ================= 帧更新 ================= */
    var tt = 0, termT = 0, lastHarvestCycle = -1;
    greenhouse.update = function (dt, t) {
      tt = t;
      /* ---- 土豆生长周期(#5):45 Sol 一茬,按模拟 Sol 推进 ----
       * 发芽(0–5)→ 生长(5–20)→ 成熟(20–38)→ 收成(38–45),
       * 植株缩放随阶段长大;进入收成期时每茬提醒一次。 */
      var mtSt = (MARS.mt && MARS.mt.state) || null;
      if (mtSt) {
        var CYCLE = 45;
        var dayF = (mtSt.sol % CYCLE) + mtSt.ltst / 24;
        var gk, stage;
        if (dayF < 5) { stage = '发芽 🌱'; gk = 0.22 + 0.16 * (dayF / 5); }
        else if (dayF < 20) { stage = '生长 🌿'; gk = 0.38 + 0.42 * ((dayF - 5) / 15); }
        else if (dayF < 38) { stage = '成熟 🥔'; gk = 0.80 + 0.20 * ((dayF - 20) / 18); }
        else { stage = '收成 🧺'; gk = 1.0; }
        MARS.greenhouseGrowth = {
          stage: stage, dayInCycle: Math.floor(dayF) + 1,
          daysToHarvest: Math.max(0, Math.ceil(38 - dayF)), k: gk
        };
        var cyc = Math.floor(mtSt.sol / CYCLE);
        if (stage.indexOf('收成') === 0 && lastHarvestCycle !== cyc) {
          lastHarvestCycle = cyc;
          if (MARS.ui && MARS.ui.showTip) {
            MARS.ui.showTip('🥔 温室土豆收成日!第 ' + (cyc % 9 + 1) + ' 茬成熟,今晚加餐烤土豆', 6000);
          }
        }
        for (var gi = 0; gi < plants.length; gi++) {
          var gp = plants[gi];
          var indiv = 0.88 + (Math.sin(gp.ph * 12.9898) * 0.5 + 0.5) * 0.24;   // 个体差
          gp.g.scale.setScalar(Math.max(0.12, gk * indiv));
        }
      }
      // 作物摇摆
      for (var i = 0; i < plants.length; i++) {
        var p = plants[i];
        p.g.rotation.z = Math.sin(t * 1.15 + p.ph) * 0.05;
      }
      // 喷雾脉动
      for (var m = 0; m < mists.length; m++) {
        var s = mists[m];
        var k = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + s.ph));
        s.m.scale.setScalar(k);
        s.m.position.y = 1.9 - (1 - k) * 0.12;
      }
      // 生长灯微呼吸(基准强度与创建时的 4 坎德拉一致,±7% 浮动)
      if (greenhouse.lights) {
        for (var l = 0; l < greenhouse.lights.length; l++) {
          greenhouse.lights[l].intensity = 4 * (1 + Math.sin(t * 1.7 + l * 2.1) * 0.07);
        }
      }
      // 风扇
      if (fanSpin) fanSpin.rotation.z += dt * 5.2;
      // 信息终端 ~2fps
      termT += dt;
      if (termT > 0.5) { termT = 0; drawTerm(t); }
    };

    return greenhouse;
  };
})();
