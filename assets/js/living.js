/* ============================================================
 * 火星基地 · living.js
 * 居住穹顶 hab(-19.5,13.5)R8.5:
 *   西弧电视墙 + MARS TV 动态节目 + 沙发/茶几/地毯/落地灯
 *   北弧床铺角(床/床头柜/海报)+ 二层夹层工作台(楼梯登临,双屏 → 作品)
  *   宠物狗与基地女孩在沙发区(creatures.js 放置)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  var HX = -19.5, HZ = 13.5, HR = 8.5;   // 居住穹顶中心/半径
  var MEZZ = 2.30;                    // 二层夹层面离地板高度

  MARS.buildLiving = function (scene) {
    var T = MARS.tex;
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    scene.add(group);
    var living = { group: group };

    var mFrameDark = new THREE.MeshStandardMaterial({ color: 0x5a5f66, roughness: 0.5, metalness: 0.7 });
    var mWood = MARS.matLambert(T.wood);
    var mGlow = MARS.matBasic(null, { color: 0x74d0ee });

    function tag(obj, station, label) {
      obj.userData.station = station;
      obj.userData.label = label;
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

    /* ================= 西弧电视墙 ================= */
    (function buildTVWall() {
      /* 【删除电视背板 2026-12-03】原弧形背板(半径 7.3、θ 238°~302°
       * 的整块墙板 + 墙顶檐 + 灯带)南端正压在 hab→维修车间连廊的
       * 穹顶门口上:门口方向 θ≈240°、壳面半径 8.5,背板在半径 7.3
       * 处整块横在门口内侧,人到门口先撞板、门也露不全。用户点名
       * 去掉:背板/顶檐/灯带整组删除,电视(曲面框+屏)原位保留,
       * 直接以穹壳为背景壁挂。删除后门口 θ≈240° 方向从穹心到壳面
       * 再无遮挡,连廊门感应开启与通行恢复正常(门的碰撞/感应走
       * ZONES.doors,与背板无关;电视本体障碍 {-24.0,13.5,r1.2}
       * 只管电视正前方,不覆盖门口) */

      // 电视(屏朝东 +x)
      /* 【删除电视柜 2026-12-03】原电视柜(木质,0.55×0.5×2.7)顶面
       * F+0.5,柜体前面在 HX-6.425;电视放大后屏下沿降到 F+0.13、
       * 屏面中心在 HX-6.44 —— 柜子正好横挡在屏幕下部中央约
       * 0.37m 高一条,女孩在沙发上看屏幕永远缺一块。用户点名去
       * 掉这块「木板」:整柜删除,电视改为纯壁挂。验算删除后视线:
       * 沙发座面眼高约 F+1.0 → 屏下沿 F+0.13 的视线在茶几
       * (顶 F+0.4, x=HX-5.0)上方约 0.57m 处通过,不挡;屏前
       * 2.2m 走道内无其他物件遮挡,屏幕完整可见 */
      var tvGroup = new THREE.Group();
      tvGroup.position.set(HX - 6.55, F + 1.45, HZ);
      tvGroup.rotation.y = Math.PI / 2;
      group.add(tvGroup);
      /* 曲面屏(2026-12 改):平面几何沿水平方向弯成圆弧,中央凹进、
         两侧边缘朝观众探出,即屏幕向内弯。
         【修复】原边框盒的宽/深参数与 tvGroup 的 90° 旋转不匹配,实际生成了一块
         沿东西向的薄板:横穿屏幕中线、顶端还高出屏幕 0.76m —— 就是电视顶上
         「卡着的东西」;现边框与屏幕同为曲面片,居中对齐,不再有凸出物
         【放大 2026-12-02】用户嫌小:线性尺寸翻倍 —— 屏 2.3×1.32 → 4.6×2.64
         (对角线 5.30 m ≈ 209 寸,远超 120 寸),框 2.5×1.5 → 5.0×3.0;
         曲率半径同步翻倍 4 → 8 m,弯曲张角不变(等比放大不变形);
         tvGroup 位置/朝向不动。验算:框顶 F+2.95 < 电视墙板顶 F+3.4;
         框宽 5.0 在墙板 64° 弧面内(张角约 42°);框缘距穹心约 7.0 <
         墙面半径 7.3,不穿墙;屏缘最前突到 HX-6.10,与沙发(HX-3.4)
         之间留 2.2 m,不挡走道与门 */
      function bendGeo(w, h) {
        var geo = new THREE.PlaneGeometry(w, h, 48, 1);
        var pos = geo.attributes.position;
        var RC = 8.0;
        for (var vi = 0; vi < pos.count; vi++) {
          var vx = pos.getX(vi);
          pos.setZ(vi, RC - Math.sqrt(RC * RC - vx * vx));
        }
        geo.computeVertexNormals();
        return geo;
      }
      var tvFrame = new THREE.Mesh(bendGeo(5.0, 3.0),
        MARS.matLambert(T.metalDark, { side: THREE.DoubleSide }));
      tvFrame.position.set(0, 0, 0);
      tvGroup.add(tvFrame);
      /* —— 动态电视画面 ——
       * 【分辨率修复 2026-12-03】原画布 128×72 + NearestFilter 贴在
       * 4.6×2.64m 的屏上:35 px/m,字全是马赛克,还带雪花噪点感。
       * 观看距离:沙发约 2.7m、走近可到 0.5m —— 按近看清晰的标
       * 准升到 1920×1080(417 px/m);drawTV 仍按 128×72 虚拟坐标
       * 绘制,入口统一 setTransform(×15) 放大,字号/图形自动锐利。
       * 过滤改 Linear + 各向异性 8,斜看/近看都不糊 */
      var tvCanvas = document.createElement('canvas');
      tvCanvas.width = 1920; tvCanvas.height = 1080;
      var tvCtx = tvCanvas.getContext('2d');
      var tvTex = new THREE.CanvasTexture(tvCanvas);
      tvTex.magFilter = THREE.LinearFilter;
      tvTex.anisotropy = 8;
      tvTex.colorSpace = THREE.SRGBColorSpace;
      var tvScreen = new THREE.Mesh(
        bendGeo(4.6, 2.64),
        new THREE.MeshBasicMaterial({ map: tvTex })
      );
      /* 【纸薄化 2026-12-03】屏与框本就是曲面片(零厚),再把屏的前置量
       * 0.11 → 0.05:整机侧面看只剩一道薄边,框缘比屏缘高 0.014 正好
       * 形成一圈细窄边框唇,不再有「厚板」感 */
      tvScreen.position.set(0, 0, 0.05);
      tvGroup.add(tvScreen);
      /* 电视屏发光 → 用一盏弱蓝光照亮沙发上女孩的脸(屏幕本身是 Basic 材质不发光,
         没有这盏灯时她脸部正面没有任何光源,只剩 0x3a2620 的环境光,看起来是黑的) */
      var tvLight = new THREE.PointLight(0x8fc8e8, 2.6, 6, 1.6);
      tvLight.position.set(HX - 6.3, F + 1.45, HZ);
      group.add(tvLight);
      living.tv = { ctx: tvCtx, tex: tvTex, canvas: tvCanvas };
    })();

    /* ================= 沙发区(面朝电视,即朝西)================= */
    (function buildDen() {
      // 沙发(三人)
      var sofa = new THREE.Group();
      var sx = HX - 3.4, sz = HZ;
      sofa.position.set(sx, F, sz);
      sofa.rotation.y = -Math.PI / 2;   // 面朝 -x(电视)
      group.add(sofa);
      var mSofa = MARS.matLambert(null, { color: 0xb5794a });
      var mSofaDark = MARS.matLambert(null, { color: 0x96613a });
      /* 座深 0.66(真人沙发 0.55~0.65):原 1.05 太深,女孩大腿只有 0.22m,
         小腿会从座面中段垂直扎进座体内部(物理穿插) */
      sofa.add(box(mSofa, 0, 0.18, 0, 3.0, 0.42, 0.66));            // 座
      sofa.add(box(mSofa, 0, 0.6, -0.42, 3.0, 0.78, 0.26));         // 靠背
      sofa.add(box(mSofaDark, -1.55, 0.18, -0.09, 0.28, 0.52, 0.74)); // 左扶手
      sofa.add(box(mSofaDark, 1.55, 0.18, -0.09, 0.28, 0.52, 0.74));  // 右扶手
      [-0.75, 0.75].forEach(function (c) {
        sofa.add(box(mSofaDark, c, 0.6, -0.24, 1.36, 0.18, 0.28));   // 靠垫
      });
      [[-1.4, -0.27], [1.4, -0.27], [-1.4, 0.27], [1.4, 0.27]].forEach(function (p) {
        sofa.add(box(mFrameDark, p[0], 0, p[1], 0.14, 0.18, 0.14));
      });
      living.sofaPos = new THREE.Vector3(sx, F + 0.52, sz);

      // 茶几 + 马克杯
      group.add(box(mWood, HX - 5.0, F, HZ, 0.85, 0.4, 1.4));
      var mug = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.16, 10), MARS.matLambert(null, { color: 0xd9d3c5 }));
      mug.position.set(HX - 5.0, F + 0.48, HZ - 0.25);
      mug.castShadow = true;
      group.add(mug);

      // 地毯(扩大到南侧,把狗的趴位也盖住;不碰东侧夹层楼梯与床)
      var carpet = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.4), MARS.matLambert(T.carpet));
      carpet.rotation.x = -Math.PI / 2;
      carpet.position.set(HX - 3.6, F + 0.02, HZ + 0.9);
      carpet.receiveShadow = true;
      group.add(carpet);
      living.dogSpot = new THREE.Vector3(HX - 2.1, F + 0.03, HZ + 2.2);

      // 落地灯(挪到地毯外东北角,避开狗的趴位)
      var lampX = HX - 1.6, lampZ = HZ + 3.2;
      group.add(box(mFrameDark, lampX, F, lampZ, 0.09, 1.7, 0.09));
      var shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 12, 1, true), MARS.matLambert(null, { color: 0xf2e8d8 }));
      shade.position.set(lampX, F + 1.9, lampZ);
      shade.castShadow = true;
      group.add(shade);
      var bulb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), MARS.matBasic(null, { color: 0xffe9c0 }));
      bulb.position.set(lampX, F + 1.78, lampZ);
      group.add(bulb);
      var lampLight = new THREE.PointLight(0xffcf96, 4, 8, 1.8);   // r159 物理光单位(坎德拉),落地灯照亮沙发区
      lampLight.position.set(lampX, F + 1.85, lampZ);
      group.add(lampLight);

      // 盆栽
      var plant = new THREE.Group();
      plant.position.set(HX - 6.5, F, HZ + 2.6);
      group.add(plant);
      var pot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 0.4, 12), MARS.matLambert(null, { color: 0xc98a5a }));
      pot.position.y = 0.2;
      pot.castShadow = true;
      plant.add(pot);
      // 盆栽重做:5 根细茎自盆心散开,顶端单叶簇(分叶 + 叶脉 PBR)
      var potRng = MARS.rng(4242);
      for (var psi = 0; psi < 5; psi++) {
        var pa = psi / 5 * Math.PI * 2 + potRng() * 0.6;
        var pTop = new THREE.Vector3(Math.cos(pa) * 0.20, 0.78 + potRng() * 0.22, Math.sin(pa) * 0.20);
        var pDir = pTop.clone().sub(new THREE.Vector3(0, 0.36, 0));
        var pStem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.016, pDir.length(), 5), MARS.botany.mats.stem);
        pStem.position.copy(new THREE.Vector3(0, 0.36, 0)).add(pTop).multiplyScalar(0.5);
        pStem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pDir.normalize());
        plant.add(pStem);
        var pLeaf = MARS.botany.makeLeaf(0.21 + potRng() * 0.06, 0.10);
        pLeaf.position.copy(pTop);
        pLeaf.rotation.set(0.6 + potRng() * 0.5, pa + Math.PI / 2, 0);
        plant.add(pLeaf);
      }
      var crown = MARS.botany.leafCluster(potRng, { count: 11, radius: 0.26, leafLen: 0.23 });
      crown.position.set(0, 0.92, 0);
      plant.add(crown);
    })();

    /* ================= 北弧床铺角 ================= */
    (function buildBed() {
      var bed = new THREE.Group();
      bed.position.set(HX + 1.9, F, HZ + 3.6);
      bed.rotation.y = -Math.PI / 2;   // 床头板(局部 -x)→ 转朝 -z 北弧
      group.add(bed);
      bed.add(box(mWood, 0, 0.12, 0, 2.1, 0.3, 1.35));
      var mattress = box(MARS.matLambert(null, { color: 0xe8e2d2 }), 0, 0.42, 0, 2.0, 0.22, 1.2);
      bed.add(mattress);
      bed.add(box(MARS.matLambert(null, { color: 0x5a8fb5 }), 0, 0.64, -0.05, 1.1, 0.1, 1.25, false)); // 被子
      bed.add(box(MARS.matLambert(null, { color: 0xf2eee2 }), -0.68, 0.65, 0, 0.5, 0.12, 0.9, false)); // 枕头
      bed.add(box(mWood, -1.12, 0.12, 0, 0.16, 0.85, 1.4));  // 床头板
      // 床头柜 + 台灯
      group.add(box(mWood, HX + 1.9, F, HZ + 5.3, 0.55, 0.5, 0.55));
      var nLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.22, 10), MARS.matLambert(null, { color: 0xffe9c0 }));
      nLamp.position.set(HX + 1.9, F + 0.62, HZ + 5.3);
      group.add(nLamp);
      var bedLight = new THREE.PointLight(0xffe0b8, 3, 7, 1.8);   // r159 物理光单位(坎德拉)
      bedLight.position.set(HX + 1.9, F + 0.75, HZ + 5.3);
      group.add(bedLight);
      // 北弧海报
      var poster = new THREE.Mesh(
        new THREE.PlaneGeometry(1.5, 1.0),
        new THREE.MeshBasicMaterial({ map: T.marsBall })
      );
      poster.position.set(HX + 0.8, F + 2.0, HZ - 7.0);
      poster.lookAt(HX + 0.8, F + 2.0, HZ);
      group.add(poster);
    })();

    /* ================= 二层夹层 + 楼梯(东南扇区) =================
     * 环形扇区平台(内 2.7 / 外 7.3,方位 -60°..+6°,面高 F+2.30)
     * 外弧/径向扶手 + 支撑柱;南侧切向楼梯 11 级登临。
     * 第一人称漫步仍在一层,镜头可飞上二层看工作台。
     */
    (function buildMezzanine() {
      var A0 = -60, A1 = 6;                     // 扇区方位角(度)
      var R_IN = 2.7, R_OUT = 7.3;
      var arc = (A1 - A0) * Math.PI / 180;
      var mDeck = MARS.matLambert(T.plate, { side: THREE.DoubleSide });

      function pol(deg, r) {
        var a = deg * Math.PI / 180;
        return [HX + Math.cos(a) * r, HZ + Math.sin(a) * r];
      }
      function arcTorus(r, tube, y, mat) {
        var t = new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 48, arc), mat);
        t.geometry.rotateX(Math.PI / 2);
        t.position.set(HX, y, HZ);
        t.rotation.y = -A0 * Math.PI / 180;
        t.castShadow = false;
        return t;
      }
      function post(px, pz, h, y0, r) {
        var p = new THREE.Mesh(new THREE.CylinderGeometry(r || 0.032, r || 0.032, h, 8), mFrameDark);
        p.position.set(px, (y0 || F) + h / 2, pz);
        p.castShadow = false;
        return p;
      }
      function tagW(obj) { return tag(obj, 'works', '二层工作台 · 我的作品'); }

      // —— 平台(环形扇区薄板)——
      var ring = new THREE.Mesh(
        new THREE.RingGeometry(R_IN, R_OUT, 30, 1, -A1 * Math.PI / 180, arc),
        mDeck
      );
      ring.geometry.rotateX(-Math.PI / 2);
      ring.position.set(HX, F + MEZZ, HZ);
      ring.receiveShadow = true;
      tagW(ring);
      group.add(ring);
      // 外/内弧包边 + 顶缘灯带
      group.add(arcTorus(R_OUT, 0.085, F + MEZZ - 0.075, MARS.matLambert(T.metalDark)));
      group.add(arcTorus(R_IN, 0.085, F + MEZZ - 0.075, MARS.matLambert(T.metalDark)));
      group.add(arcTorus(R_OUT - 0.02, 0.02, F + MEZZ + 0.015, mGlow));

      // —— 外弧栏杆 ——
      group.add(arcTorus(R_OUT, 0.035, F + MEZZ + 0.85, mFrameDark));
      group.add(arcTorus(R_OUT, 0.016, F + MEZZ + 0.82, mGlow));
      for (var a = A0; a <= A1; a += 11) {
        var pp = pol(a, R_OUT);
        group.add(post(pp[0], pp[1], 0.85, F + MEZZ));
      }

      // —— 径向边扶手(-60° 全长;+6° 只装内半段,外半段留给楼梯口)——
      [[A0, 4.6, 5.0, [3.2, 5.0, 6.9]], [A1, 2.5, 3.95, [2.95, 4.95]]].forEach(function (cfg) {
        var deg = cfg[0], len = cfg[1], rc = cfg[2];
        var c = pol(deg, rc);
        var rail = new THREE.Mesh(MARS.sharedBox(), mFrameDark);
        rail.scale.set(len, 0.035, 0.035);
        rail.position.set(c[0], F + MEZZ + 0.85, c[1]);
        rail.rotation.y = -deg * Math.PI / 180;
        group.add(rail);
        var gl = new THREE.Mesh(MARS.sharedBox(), mGlow);
        gl.scale.set(len, 0.016, 0.016);
        gl.position.set(c[0], F + MEZZ + 0.82, c[1]);
        gl.rotation.y = -deg * Math.PI / 180;
        group.add(gl);
        cfg[3].forEach(function (rq) {
          var q = pol(deg, rq);
          group.add(post(q[0], q[1], 0.85, F + MEZZ));
        });
      });

      // —— 支撑柱 ——
      [[-56, 3.6], [-40, 6.5], [-30, 3.6], [-14, 6.5], [-4, 3.6], [2, 6.5]].forEach(function (s) {
        var c = pol(s[0], s[1]);
        group.add(post(c[0], c[1], MEZZ, F, 0.07));
      });

      // —— 南侧切向楼梯(自方位 30° 登至 +5.5° 平台边缘)——
      (function stairs() {
        var B = pol(30, 6.35), T = pol(5.5, 6.35);
        var dx = T[0] - B[0], dz = T[1] - B[1];
        var L = Math.hypot(dx, dz);
        var TOP = MEZZ + 0.015;
        var STEPS = 11, RISE = TOP / STEPS, TREAD = L / STEPS;
        var ry = Math.atan2(-dz, dx);
        for (var i = 0; i < STEPS; i++) {
          var t = (i + 0.5) / STEPS;
          var st = new THREE.Mesh(MARS.sharedBox(), mDeck);
          st.scale.set(TREAD * 1.04, 0.12, 1.06);
          st.position.set(B[0] + dx * t, F + RISE * (i + 1) - 0.06, B[1] + dz * t);
          st.rotation.y = ry;
          st.castShadow = true; st.receiveShadow = true;
          tagW(st);
          group.add(st);
        }
        // 侧梁 ×2(倾斜)
        var nx = -dz / L, nz = dx / L;      // 外侧法线
        var slope = Math.atan2(TOP, L);
        var slant = Math.hypot(L, TOP);
        [-0.55, 0.55].forEach(function (o) {
          var sg = new THREE.Mesh(MARS.sharedBox(), mFrameDark);
          sg.scale.set(slant + 0.2, 0.14, 0.07);
          sg.position.set((B[0] + T[0]) / 2 + nx * o, F + TOP / 2, (B[1] + T[1]) / 2 + nz * o);
          sg.rotation.order = 'YZX';
          sg.rotation.y = ry;
          sg.rotation.z = slope;
          group.add(sg);
        });
        // 外侧扶手立柱 + 斜光带
        [0.06, 0.34, 0.62, 0.9].forEach(function (t2) {
          group.add(post(B[0] + dx * t2 + nx * 0.55, B[1] + dz * t2 + nz * 0.55,
            0.92, F + TOP * t2 - 0.06, 0.028));
        });
        var hb = new THREE.Mesh(MARS.sharedBox(), mGlow);
        hb.scale.set(slant + 0.2, 0.04, 0.04);
        hb.position.set((B[0] + T[0]) / 2 + nx * 0.55, F + TOP / 2 + 0.9, (B[1] + T[1]) / 2 + nz * 0.55);
        hb.rotation.order = 'YZX';
        hb.rotation.y = ry;
        hb.rotation.z = slope;
        group.add(hb);
        // 楼梯支撑
        [0.3, 0.75].forEach(function (t3) {
          group.add(post(B[0] + dx * t3, B[1] + dz * t3, TOP * t3 - 0.16, F, 0.06));
        });
      })();

      // —— 工作区顶光 ——
      var wl = new THREE.PointLight(0xffe2c0, 4, 7, 1.8);   // r159 物理光单位(坎德拉)
      wl.position.set(HX + 5.1, F + MEZZ + 1.35, HZ - 2.3);
      group.add(wl);
    })();

    /* ================= 东南工作台(→ 作品)================= */
    (function buildDesk() {
      var dx = HX + 5.1, dz = HZ - 2.3;
      var desk = new THREE.Group();
      desk.position.set(dx, F + MEZZ, dz);
      desk.rotation.y = 0.42;          // 面朝东弧
      group.add(desk);
      desk.add(box(mWood, 0, 0.62, 0, 0.9, 0.08, 2.4));
      [[-0.3, -1.05], [-0.3, 1.05], [0.3, -1.05], [0.3, 1.05]].forEach(function (p) {
        desk.add(box(mFrameDark, p[0], 0, p[1], 0.07, 0.62, 0.07));
      });
      [-0.55, 0.55].forEach(function (o) {
        var mon = new THREE.Group();
        mon.position.set(0.18, 0.7, o);
        mon.rotation.y = -o * 0.55;
        mon.add(box(MARS.matLambert(T.metalDark), 0, 0, 0, 0.03, 0.55, 0.95, false));   // 【纸薄化 2026-12-03】工作台显示器 0.07 → 0.03
        var scr = new THREE.Mesh(
          new THREE.PlaneGeometry(0.86, 0.46),
          new THREE.MeshBasicMaterial({ map: T.hexFloor })
        );
        scr.position.set(0.02, 0.02, 0);
        scr.rotation.y = Math.PI / 2;
        mon.add(scr);
        mon.add(box(mFrameDark, 0, -0.14, 0, 0.16, 0.16, 0.16, false));
        mon.add(box(mFrameDark, 0, -0.05, 0, 0.05, 0.1, 0.05, false));
        desk.add(mon);
      });
      desk.add(box(MARS.matLambert(null, { color: 0x2a2e33 }), -0.18, 0.7, 0, 0.3, 0.02, 0.8, false));
      desk.add(box(mFrameDark, 0.1, 0.7, 1.05, 0.06, 0.34, 0.06, false));
      var dLampShade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 8, 1, true), MARS.matLambert(null, { color: 0x4fc3d9 }));
      dLampShade.position.set(0.1, 1.07, 1.05);
      desk.add(dLampShade);
      var cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), MARS.matLambert(null, { color: 0xd94b3a }));
      cup.position.set(-0.2, 0.78, -0.85);
      desk.add(cup);
      // 工作椅(桌子内侧,面朝桌)
      var chair = new THREE.Group();
      chair.position.set(dx - 1.18, F + MEZZ, dz + 0.53);
      chair.rotation.y = 3.56;
      group.add(chair);
      chair.add(box(MARS.matLambert(null, { color: 0x3a3f45 }), -0.02, 0.42, 0, 0.5, 0.06, 0.5));
      chair.add(box(MARS.matLambert(null, { color: 0x3a3f45 }), 0.28, 0.48, 0, 0.08, 0.62, 0.5));
      var seatCushion = box(MARS.matLambert(null, { color: 0x5a8fb5 }), -0.02, 0.48, 0, 0.52, 0.08, 0.52);
      chair.add(seatCushion);
      chair.add(box(mFrameDark, 0, 0.06, 0, 0.4, 0.06, 0.4, false));
      chair.add(box(mFrameDark, 0, 0.12, 0, 0.07, 0.3, 0.07, false));
      // 可点击标记
      desk.children.forEach(function (c) { tag(c, 'works', '工作台 · 我的作品'); });
      tag(chair.children[0], 'works', '工作台 · 我的作品');
      tag(seatCushion, 'works', '工作台 · 我的作品');
      chair.children.slice(3).forEach(function (c) { tag(c, 'works', '工作台 · 我的作品'); });
    })();

    /* ================= 电视节目动态绘制 ================= */
    var tvTimer = 0;
    function drawTV(t) {
      var g = living.tv.ctx, W = 128, H = 72;
      g.setTransform(15, 0, 0, 15, 0, 0);   // 128×72 虚拟坐标 → 1920×1080 画布
      var shows = 3;
      var cur = Math.floor(t / 7) % shows;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
      if (cur === 0) {
        /* 天气预报 */
        var grad = g.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, '#c97a4a'); grad.addColorStop(1, '#7a3a24');
        g.fillStyle = grad; g.fillRect(0, 0, W, H);
        /* 太阳:圆盘 + 光芒线 —— 原来是 3 个纯色方块拼的十字,贴在
         * 4.6m 屏上活像一块方补丁,已重画 */
        g.fillStyle = '#fff2c8';
        g.beginPath(); g.arc(91, 21, 6.5, 0, Math.PI * 2); g.fill();
        g.strokeStyle = '#fff2c8'; g.lineWidth = 1.1;
        for (var ri = 0; ri < 8; ri++) {
          var ra = ri * Math.PI / 4 + 0.4;
          g.beginPath();
          g.moveTo(91 + Math.cos(ra) * 8.6, 21 + Math.sin(ra) * 8.6);
          g.lineTo(91 + Math.cos(ra) * 11.6, 21 + Math.sin(ra) * 11.6);
          g.stroke();
        }
        g.fillStyle = '#5a2e1c';
        g.beginPath(); g.moveTo(0, 54); g.lineTo(26, 40); g.lineTo(52, 52); g.lineTo(80, 38); g.lineTo(128, 50); g.lineTo(128, 72); g.lineTo(0, 72); g.fill();
        g.fillStyle = '#ffe9c0'; g.font = 'bold 10px monospace';
        g.fillText('UTOPIA PLANITIA', 6, 12);
        g.fillStyle = '#8ff0a4'; g.font = 'bold 9px monospace';
        g.fillText('SUNNY  SAND 12%', 6, 66);
      } else if (cur === 1) {
        /* 滚动新闻 */
        g.fillStyle = '#101820'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#d94b3a'; g.fillRect(0, 0, W, 16);
        g.fillStyle = '#fff'; g.font = 'bold 9px monospace';
        g.fillText('MARS TV NEWS', 6, 11);
        g.fillStyle = '#8fd8f0'; g.font = '8px monospace';
        var line = MARS.NEWS[Math.floor(t / 3) % MARS.NEWS.length];
        g.fillText(line.slice(0, 15), 6, 32);
        g.fillText(line.slice(15, 30), 6, 42);
        g.fillText(line.slice(30, 45), 6, 52);
        /* 右侧画中画小窗:带框 + 天气实况图 + 数据条 —— 原来是两块
         * 无内容的纯色大方块(12×12 / 16×16 虚拟单位 ≈ 0.43m /
         * 0.58m),是屏幕上最像「补丁」的两块,已重画 */
        g.fillStyle = '#0d141c'; g.fillRect(92, 24, 30, 30);
        g.strokeStyle = '#8fd8f0'; g.lineWidth = 0.8; g.strokeRect(92, 24, 30, 30);
        var pg = g.createLinearGradient(0, 26, 0, 44);
        pg.addColorStop(0, '#c97a4a'); pg.addColorStop(1, '#7a3a24');
        g.fillStyle = pg; g.fillRect(94, 26, 26, 18);
        g.fillStyle = '#fff2c8';
        g.beginPath(); g.arc(112, 32, 3, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#5a2e1c';
        g.beginPath(); g.moveTo(94, 40); g.lineTo(102, 34); g.lineTo(110, 39); g.lineTo(120, 36); g.lineTo(120, 44); g.lineTo(94, 44); g.fill();
        g.fillStyle = '#8ff0a4'; g.fillRect(94, 47, 18, 2);
        g.fillStyle = '#e8b47a'; g.fillRect(94, 50.5, 12, 2);
        g.fillStyle = '#6cff9e'; g.fillRect(0, 62, W, 3);
      } else {
        /* 火卫一之夜 */
        g.fillStyle = '#0a0d18'; g.fillRect(0, 0, W, H);
        for (var i = 0; i < 40; i++) {
          var sx = (i * 37 + ((t * 8) | 0) * 5) % W;
          var sy = (i * 23) % 54;
          g.fillStyle = i % 5 ? '#8fa8d8' : '#e8f0ff';
          g.globalAlpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2 + i));
          g.fillRect(sx, sy, 0.35, 0.35);   // 高清画布下星点收细(原 1 单位 = 15px 方块)
        }
        g.globalAlpha = 1;
        /* 火卫一:不规则圆体 + 环形山 + 夜半球压暗 —— 原来是一块
         * 22×22 的纯色大方块(≈0.79m)浮在夜空正中,是三个节目里
         * 最大的一块「补丁」,已重画 */
        g.fillStyle = '#8a7a68';
        g.beginPath(); g.arc(59, 31, 11, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(52, 36, 7.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#6e625a';
        g.beginPath(); g.arc(55, 27, 2.6, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(63, 34, 1.8, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(58, 38, 1.3, 0, Math.PI * 2); g.fill();
        g.save();
        g.beginPath(); g.arc(59, 31, 11, 0, Math.PI * 2); g.arc(52, 36, 7.5, 0, Math.PI * 2); g.clip();
        g.fillStyle = 'rgba(10,13,24,.5)'; g.fillRect(62, 18, 20, 28);
        g.restore();
        g.fillStyle = '#ffe9c0'; g.font = 'bold 9px monospace';
        g.fillText('PHOBOS RISE 21:14', 8, 62);
        g.fillStyle = '#8fd8f0'; g.font = '8px monospace';
        g.fillText('TONIGHT ONLY', 8, 12);
      }
      g.fillStyle = 'rgba(0,0,0,.05)';
      for (var y = 0; y < H; y += 3) g.fillRect(0, y, W, 0.4);   // 扫描线只留极淡质感,不再是糊字的来源之一
      g.setTransform(1, 0, 0, 1, 0, 0);
      living.tv.tex.needsUpdate = true;
    }

    /* ================= 帧更新 ================= */
    living.update = function (dt, t) {
      tvTimer += dt;
      if (tvTimer > 0.12) { tvTimer = 0; drawTV(t); }
    };

    return living;
  };
})();
