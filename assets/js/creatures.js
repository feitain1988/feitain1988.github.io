/* ============================================================
  * 火星基地 · creatures.js
  * 基地居民(舱内常压环境 → 日常便装,不穿 EVA 服):
 *   女孩(1.19m)—— 坐在沙发上看 MARS TV 动画片(晃腿,偶尔举遥控器换台)
 *   女队员(1.61m)—— 在图书室书架前踱步、停下看书翻页
 *   指挥官(成年男人,1.75m)—— 中央枢纽全息台旁挥臂迎客(开场运镜终点),重心转移/点头
 *   火星狗   —— 金毛寻回犬;趴在地毯上摇尾巴/抬头/喘气,隔一阵起身绕客厅一圈再趴下
  *   BOOPER   —— 家政机器人,双履带底盘+托盘,端着土豆绕沙发区巡逻
  *   ARIA     —— 人形机器人助手,全息台讲解员(hub 内路径点巡逻:到点扫视+手势讲解,核心灯呼吸)
 *               (station: 'robot',点击开人物卡)
 * 【步态与轮式动力学(本轮)】所有步行者的步相一律由「实际位移」推进
 * (步长定标,脚步与地面同步、不滑步):EVA/指挥官/ARIA 髋膝双枢轴
 * 摆腿(摆动期屈膝)+ 双臂反摆 + 身体随步起伏/侧摆;EVA 带速度规划
 * (起步加速/到点刹车),穿气闸时高抬腿跨门槛(stepK)。轮式机器人
 * (BOOPER/小跑)速度带加速度收敛,轮毂转角 = 位移/轮径,转向侧倾、
 * 加速俯仰、颠簸随速;阿铁原地转身时双轮差速反转 + 机身轻晃。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildCreatures = function (scene) {
    var F = MARS.FLOOR_Y;
    var group = new THREE.Group();
    scene.add(group);
    var creatures = { group: group };

    var mAccent = MARS.matStd(null, { color: 0xe07840, roughness: 0.5, metalness: 0.1 });
    var mEye2 = MARS.matStd(null, { color: 0x1c1c1c, roughness: 0.3 });
    var mEyeW = MARS.matBasic(null, { color: 0xffffff });           // 眼睛高光
    /* 火星狗(金毛寻回犬配色) */
    var mDog = MARS.matStd(null, { color: 0xd9a05a, roughness: 0.95 });
    var mDogDark = MARS.matStd(null, { color: 0xb8813e, roughness: 0.95 });
    var mDogCream = MARS.matStd(null, { color: 0xf2e4c8, roughness: 0.95 });     // 胸腹/吻部/眉斑/爪
    var mNose = MARS.matStd(null, { color: 0x241a14, roughness: 0.25, envMapIntensity: 1.0 });
    var mTongue = MARS.matStd(null, { color: 0xe8788a, roughness: 0.4 });
    var mCollar = MARS.matStd(null, { color: 0xd94b3a, roughness: 0.6 });

    function box(mat, x, y, z, w, h, d) {
      var m = new THREE.Mesh(MARS.sharedBox(), mat);
      m.scale.set(w, h, d);
      m.position.set(x, y + h / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      return m;
    }
    /* 椭球:球体按 (sx,sy,sz) 缩放,用来拼有机体态(狗) */
    function ell(mat, r, sx, sy, sz, x, y, z) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), mat);
      m.scale.set(sx, sy, sz);
      m.position.set(x, y, z);
      m.castShadow = true;
      return m;
    }
    /* 平滑限幅插值 */
    function smooth(v) { v = MARS.clamp(v, 0, 1); return v * v * (3 - 2 * v); }
    function lerp(a, b, k) { return a + (b - a) * k; }
    /* 小件工厂:球 / 胶囊 / 竖圆柱(宇航员与狗共用) */
    function sph(mat, r, x, y, z) {
      var m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), mat);
      m.position.set(x, y, z); m.castShadow = true; return m;
    }
    function cap(mat, r, len, x, y, z) {
      var m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 20), mat);
      m.position.set(x, y, z); m.castShadow = true; return m;
    }
    function cylV(mat, rt, rb, h, x, y, z) {
      var m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 20), mat);
      m.position.set(x, y, z); m.castShadow = true; return m;
    }

    /* ---------- 居民工厂(真人比例,日常便装,面朝局部 -z)----------
     * 基地舱内为常压环境,居民不穿 EVA 服:裸头+五官+日常服装
     * kind: 'man' 成年男人 1.75m | 'woman' 成年女人 1.61m(马尾) | 'girl' 女孩 1.19m(双马尾,头大)
     * pose: 'sit'(组原点=臀部) | 'stand' | 'wave'(组原点=脚底)
     * skin / hair / top / pants: 肤色 / 发色 / 上衣 / 裤子,三人各不相同
     * 材质补光:皮肤 emissive=自身肤色 ×0.45,让脸在背光/夜间不会黑成一团
     *   (全局环境光只有 0x3a2620×0.5,脸朝向远离点光时正面完全没有光)
     * 动画兼容接口: userData.head(颈枢轴) / rightArm / leftArm(肩枢轴) / legs[](腿枢轴:
     *   坐姿=膝枢轴[小腿+鞋], 站姿=髋枢轴[整条腿]) / book(2号)
     */
    /* ================================================================
     * 指挥官写实贴图组(2026-12-03 三次·写实化):上一版头虽是真几何,
     * 但皮肤是单色平滑材质(塑料感)、眼白是基础材质平白球 + 大
     * 虹膜(卡通大眼)、眉毛胶囊过粗、发壳只有光滑一层。本块程序
     * 生成整套贴图(闭包缓存,只生成一次),供下方 mCmd* 材质用:
     *  · face 漫反射(1024×512,球面 UV):基底肤色 + 多尺度斑驳 +
     *    毛孔噪点 + 分区染色(颊/鼻泛红、眼下淡影、胡茬区灰影、
     *    额头提亮、耳廓泛红)——脸正面在 u=0.75,分区坐标已按
     *    three 球面 UV 公式 + 雕刻方向离线核对
     *  · rough 粗糙度:T 区(额/鼻/下巴)更光滑、面颊更哑光
     *  · bump 毛孔级凹凸 + 极淡额纹/法令纹
     *  · hair 近黑发丝流向图(深浅丝束 + 零星灰丝),map+bump 兼用
     *  · iris 虹膜放射纤维 + 角膜缘深环,中心挖空露出真瞳孔片
     * ================================================================ */
    var cmdTexCache = null;
    function cmdTextures() {
      if (cmdTexCache) return cmdTexCache;
      var seed = 20261203;
      function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
      function mkC(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
      function glow(g, W, x, y, r, rgb, a) {   // 径向渐变软斑(u 方向 wrap 安全)
        for (var k = -1; k <= 1; k++) {
          var gr = g.createRadialGradient(x + k * W, y, 0, x + k * W, y, r);
          gr.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
          gr.addColorStop(1, 'rgba(' + rgb + ',0)');
          g.fillStyle = gr;
          g.fillRect(x + k * W - r, y - r, r * 2, r * 2);
        }
      }
      var W = 1024, H = 512, i, x, y;
      /* ---- 漫反射:基底 + 斑驳 + 毛孔 + 分区染色 ---- */
      var cD = mkC(W, H), g = cD.getContext('2d');
      g.fillStyle = '#d6a075'; g.fillRect(0, 0, W, H);
      for (i = 0; i < 260; i++) {          // 大尺度肤色起伏
        glow(g, W, rnd() * W, rnd() * H, 40 + rnd() * 110, rnd() > 0.5 ? '233,182,140' : '176,118,80', 0.04 + rnd() * 0.04);
      }
      for (i = 0; i < 700; i++) {          // 中尺度斑驳(微红/微褐)
        glow(g, W, rnd() * W, rnd() * H, 6 + rnd() * 24, rnd() > 0.45 ? '199,110,84' : '168,110,76', 0.03 + rnd() * 0.045);
      }
      for (i = 0; i < 24000; i++) {        // 毛孔噪点
        g.fillStyle = rnd() > 0.45 ? 'rgba(120,70,44,' + (0.04 + rnd() * 0.08).toFixed(2) + ')' :
          'rgba(255,222,192,' + (0.03 + rnd() * 0.06).toFixed(2) + ')';
        g.fillRect(rnd() * W, rnd() * H, 1.2, 1.2);
      }
      /* 分区染色(坐标 = 雕刻方向 → 球面 UV,离线核对) */
      glow(g, W, 643, 293, 100, '203,102,74', 0.13);   // 右颊血色
      glow(g, W, 893, 293, 100, '203,102,74', 0.13);   // 左颊
      glow(g, W, 768, 298, 58, '206,110,80', 0.10);    // 鼻
      glow(g, W, 768, 150, 130, '240,200,158', 0.07);  // 额头提亮
      glow(g, W, 712, 250, 46, '118,82,78', 0.10);     // 眼下淡影
      glow(g, W, 825, 250, 46, '118,82,78', 0.10);
      glow(g, W, 768, 418, 150, '94,72,60', 0.10);     // 胡茬区灰影(下巴/下颌)
      glow(g, W, 768, 350, 62, '94,72,60', 0.07);      // 唇上胡茬影
      glow(g, W, 660, 392, 82, '150,105,78', 0.06);    // 下颌侧
      glow(g, W, 876, 392, 82, '150,105,78', 0.06);
      glow(g, W, 512, 280, 44, '205,105,80', 0.12);    // 耳廓泛红
      glow(g, W, 0, 280, 44, '205,105,80', 0.12);
      var lg = g.createLinearGradient(0, 448, 0, 512); // 颈根压暗
      lg.addColorStop(0, 'rgba(120,80,55,0)'); lg.addColorStop(1, 'rgba(120,80,55,0.13)');
      g.fillStyle = lg; g.fillRect(0, 448, W, 64);
      /* ---- 粗糙度:T 区更滑、面颊更哑光 ---- */
      var cR = mkC(W, H), gr2 = cR.getContext('2d');
      gr2.fillStyle = 'rgb(142,142,142)'; gr2.fillRect(0, 0, W, H);
      for (i = 0; i < 9000; i++) {
        var v = 118 + (rnd() * 52) | 0;
        gr2.fillStyle = 'rgba(' + v + ',' + v + ',' + v + ',0.16)';
        gr2.fillRect(rnd() * W, rnd() * H, 1.6, 1.6);
      }
      glow(gr2, W, 768, 155, 125, '102,102,102', 0.55);
      glow(gr2, W, 768, 300, 60, '98,98,98', 0.55);
      glow(gr2, W, 768, 420, 80, '118,118,118', 0.4);
      glow(gr2, W, 643, 293, 105, '163,163,163', 0.5);
      glow(gr2, W, 893, 293, 105, '163,163,163', 0.5);
      /* ---- 凹凸:毛孔 + 极淡额纹/法令纹 ---- */
      var cB = mkC(W, H), gb = cB.getContext('2d');
      gb.fillStyle = '#808080'; gb.fillRect(0, 0, W, H);
      for (i = 0; i < 30000; i++) {
        gb.fillStyle = rnd() > 0.5 ? 'rgba(42,42,42,' + (0.08 + rnd() * 0.14).toFixed(2) + ')' :
          'rgba(208,208,208,' + (0.05 + rnd() * 0.08).toFixed(2) + ')';
        gb.fillRect(rnd() * W, rnd() * H, 1.1, 1.1);
      }
      gb.strokeStyle = 'rgba(64,64,64,0.055)'; gb.lineWidth = 2;
      [188, 201, 214].forEach(function (yy) {
        gb.beginPath(); gb.moveTo(688, yy); gb.quadraticCurveTo(768, yy - 5, 848, yy); gb.stroke();
      });
      gb.strokeStyle = 'rgba(64,64,64,0.05)';
      gb.beginPath(); gb.moveTo(726, 322); gb.quadraticCurveTo(716, 348, 724, 368); gb.stroke();
      gb.beginPath(); gb.moveTo(810, 322); gb.quadraticCurveTo(820, 348, 812, 368); gb.stroke();
      /* ---- 发丝:近黑底 + 深浅丝束 + 零星灰丝 ---- */
      var S2 = 512, cH = mkC(S2, S2), gh = cH.getContext('2d');
      gh.fillStyle = '#17120e'; gh.fillRect(0, 0, S2, S2);
      for (i = 0; i < 2500; i++) {
        x = rnd() * S2; y = rnd() * S2 * 0.7 - 30;
        var len = 60 + rnd() * 170, tone = rnd();
        gh.strokeStyle = tone > 0.94 ? 'rgba(150,142,132,' + (0.16 + rnd() * 0.16).toFixed(2) + ')' :
          (tone > 0.55 ? 'rgba(56,46,38,' + (0.20 + rnd() * 0.25).toFixed(2) + ')' :
            (tone > 0.25 ? 'rgba(30,24,19,' + (0.25 + rnd() * 0.3).toFixed(2) + ')' :
              'rgba(4,3,2,' + (0.3 + rnd() * 0.3).toFixed(2) + ')'));
        gh.lineWidth = rnd() > 0.88 ? 2 : 1;
        gh.beginPath(); gh.moveTo(x, y);
        gh.quadraticCurveTo(x + (rnd() - 0.5) * 9, y + len * 0.5, x + (rnd() - 0.5) * 5, y + len);
        gh.stroke();
      }
      for (i = 0; i < 34; i++) {           // 发束分隔沟
        gh.fillStyle = 'rgba(0,0,0,' + (0.10 + rnd() * 0.12).toFixed(2) + ')';
        gh.fillRect(rnd() * S2, 0, 1.5 + rnd() * 3, S2);
      }
      /* ---- 虹膜:放射纤维 + 角膜缘深环,中心挖空 ---- */
      var S3 = 256, cI = mkC(S3, S3), gi = cI.getContext('2d');
      var cx = S3 / 2, cy = S3 / 2;
      var rg = gi.createRadialGradient(cx, cy, 8, cx, cy, 127);
      rg.addColorStop(0, '#5a3a1e'); rg.addColorStop(0.45, '#3a2412');
      rg.addColorStop(0.8, '#20130a'); rg.addColorStop(0.95, '#120a05'); rg.addColorStop(1, '#0a0503');
      gi.fillStyle = rg; gi.beginPath(); gi.arc(cx, cy, 127, 0, 6.3); gi.fill();
      for (i = 0; i < 850; i++) {
        var an = rnd() * Math.PI * 2, r0 = 30 + rnd() * 14, r1 = 96 + rnd() * 26, ft = rnd();
        gi.strokeStyle = ft > 0.7 ? 'rgba(196,142,80,' + (0.10 + rnd() * 0.22).toFixed(2) + ')' :
          (ft > 0.35 ? 'rgba(128,84,40,' + (0.10 + rnd() * 0.2).toFixed(2) + ')' :
            'rgba(16,9,4,' + (0.12 + rnd() * 0.22).toFixed(2) + ')');
        gi.lineWidth = rnd() > 0.8 ? 2 : 1;
        gi.beginPath();
        gi.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0);
        gi.quadraticCurveTo(cx + Math.cos(an + 0.05) * (r0 + r1) / 2, cy + Math.sin(an + 0.05) * (r0 + r1) / 2,
          cx + Math.cos(an + (rnd() - 0.5) * 0.09) * r1, cy + Math.sin(an + (rnd() - 0.5) * 0.09) * r1);
        gi.stroke();
      }
      gi.strokeStyle = 'rgba(14,8,4,0.55)'; gi.lineWidth = 5;      // 瞳孔括约肌领圈
      gi.beginPath(); gi.arc(cx, cy, 47, 0, 6.3); gi.stroke();
      gi.globalCompositeOperation = 'destination-out';             // 中心挖空 → 露出真瞳孔
      gi.beginPath(); gi.arc(cx, cy, 34, 0, 6.3); gi.fill();
      gi.globalCompositeOperation = 'source-over';
      function toTex(c, srgb) {
        var t = new THREE.CanvasTexture(c);
        t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
        if (srgb) t.colorSpace = THREE.SRGBColorSpace;
        return t;
      }
      cmdTexCache = {
        face: toTex(cD, true), rough: toTex(cR, false), bump: toTex(cB, false),
        hair: toTex(cH, true), iris: toTex(cI, true)
      };
      cmdTexCache.hair.wrapT = THREE.RepeatWrapping;
      return cmdTexCache;
    }

    function astronaut(pose, skin, hair, top, pants, kind) {
      kind = kind || 'man';
      /* 指挥官 = 站长本人(用户自愿提供自拍参照):圆脸/短黑发/
       * 浓直眉/宽鼻/唇边与下巴淡胡茬,仅 wave+man 这一位生效 */
      var isCmd = (kind === 'man' && pose === 'wave');
      var g = new THREE.Group();
      var S  = kind === 'girl' ? 0.68 : (kind === 'woman' ? 0.92 : 1.0);
      var HB = kind === 'girl' ? 1.15 : 1.0;
      skin = skin || 0xe8b48c; hair = hair || 0x241a12; top = top || 0x9aa3b2; pants = pants || 0x3d4e6e;
      var T = MARS.tex;
      /* 皮肤:Physical 材质模拟次表面散射感 —— sheen 暖色绒光(光在皮肤
       * 表层散射的柔边)+ 自发光暖调托底 + 毛孔 bump;耳/鼻尖/脸颊另用
       * mSkinWarm(更透的玫瑰色)点缀薄皮肤处的透光感 */
      var mSkin = new THREE.MeshPhysicalMaterial({
        color: skin, roughness: 0.46, metalness: 0.0, envMapIntensity: 0.5,
        sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xff9a7a),
        clearcoat: 0.05, clearcoatRoughness: 0.6,
        emissive: skin, emissiveIntensity: 0.14,
        bumpMap: T.skinDetail || null, bumpScale: 0.45
      });
      var mSkinWarm = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(skin).lerp(new THREE.Color(0xd96a55), 0.38),
        roughness: 0.42, metalness: 0.0, envMapIntensity: 0.5,
        sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff8a6a),
        emissive: 0xc25a44, emissiveIntensity: 0.16
      });
      /* 头发:发丝流向贴图(色染)+ bump,近看是成束的发丝不是色块 */
      var mHair = new THREE.MeshStandardMaterial({
        map: T.hairStrand || null, bumpMap: T.hairStrand || null, bumpScale: 0.55,
        color: hair, roughness: 0.58, metalness: 0.05, envMapIntensity: 0.65
      });
      /* 服装:fabric 编织 + 褶皱 bump(软褶/缝线),合身不再是光面 */
      var mTop = new THREE.MeshStandardMaterial({
        map: T.fabric || null, bumpMap: T.wrinkle || null, bumpScale: 0.6,
        color: top, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.3
      });
      var mPants = new THREE.MeshStandardMaterial({
        map: T.fabric || null, bumpMap: T.wrinkle || null, bumpScale: 0.6,
        color: pants, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3
      });
      var mBelt = MARS.matStd(null, { color: 0x2e2620, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.5 });
      var mShoe = MARS.matStd(null, { color: 0x2b2f36, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.6 });
      var mLip = MARS.matStd(null, { color: 0xa85f52, roughness: 0.45, metalness: 0.0 });
      var mIris = MARS.matStd(null, { color: 0x2e2018, roughness: 0.15, metalness: 0.0, envMapIntensity: 1.0 });
      var legs = [];
      var knees = null;      // 站姿才有膝枢轴(步态摆腿时屈膝),坐姿为 null
      var sitting = pose === 'sit';
      var TY = sitting ? 0.00 : 0.82;

      /* —— 躯干:车削轮廓(36 段平滑)+ 椭圆截面(宽>深,真人体态)—— */
      var torso = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0.02, 0.00),
        new THREE.Vector2(0.132, 0.012),
        new THREE.Vector2(0.156, 0.10),
        new THREE.Vector2(0.176, 0.22),
        new THREE.Vector2(0.200, 0.34),
        new THREE.Vector2(0.222, 0.44),
        new THREE.Vector2(0.232, 0.52),
        new THREE.Vector2(0.214, 0.565),
        new THREE.Vector2(0.152, 0.612),
        new THREE.Vector2(0.094, 0.64),
        new THREE.Vector2(0.058, 0.648)
      ], 36), mTop);
      torso.scale.set(kind === 'man' ? 1.0 : (kind === 'woman' ? 0.93 : 0.90), 1.0, 0.80);
      torso.position.y = TY;
      torso.castShadow = true; torso.receiveShadow = true;
      g.add(torso);
      var pelvis = sph(mPants, 0.136, 0, TY + 0.03, 0);
      pelvis.scale.set(kind === 'woman' ? 1.13 : 1.06, 0.78, 0.86);
      g.add(pelvis);
      var collar = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.020, 10, 24), mTop);
      collar.geometry.rotateX(Math.PI / 2);
      collar.position.set(0, TY + 0.622, 0); collar.castShadow = true;
      g.add(collar);
      /* 腰带(站姿/挥手姿):皮带环 + 金属扣,衣服立刻有了版型分界 */
      if (!sitting) {
        var belt = new THREE.Mesh(new THREE.TorusGeometry(0.148, 0.020, 8, 28), mBelt);
        belt.geometry.rotateX(Math.PI / 2);
        belt.scale.set(1.0, 1.0, 0.80);
        belt.position.set(0, TY + 0.085, 0); belt.castShadow = true;
        g.add(belt);
        var buckle = sph(mShoe, 0.020, 0, TY + 0.085, -0.122);
        buckle.scale.set(1.3, 0.8, 0.4);
        g.add(buckle);
      }
      /* 女队员衬衫门襟扣 ×3(顺胸廓弧度下行) */
      if (kind === 'woman') {
        [0.30, 0.40, 0.50].forEach(function (by) {
          var btn = sph(mShoe, 0.009, 0, TY + by, -0.175 - (0.50 - by) * 0.10);
          btn.castShadow = false;
          g.add(btn);
        });
      }
      /* 指挥官制服胸袋(左胸,配橙色肩章的制服细节) */
      if (kind === 'man' && pose === 'wave') {
        var pocket = box(mTop, -0.105, TY + 0.36, -0.168, 0.085, 0.10, 0.018);
        pocket.rotation.x = 0.10;
        g.add(pocket);
      }
      [-1, 1].forEach(function (s) {
        var sh = sph(mTop, 0.098, s * 0.205, TY + 0.50, 0);
        sh.scale.set(1.0, 0.9, 0.9);
        g.add(sh);
      });

      /* —— 腿:大腿/膝/小腿/鞋全曲面 —— */
      function makeShoe(parent, x, y, z) {
        var shoe = sph(mShoe, 0.086, x, y, z);
        shoe.scale.set(0.80, 0.55, 1.55);
        parent.add(shoe);
        var toe = sph(mShoe, 0.062, x, y - 0.012, z - 0.085);
        toe.scale.set(0.85, 0.6, 1.0);
        parent.add(toe);
        var sole = sph(mBelt, 0.084, x, y - 0.040, z - 0.02);
        sole.scale.set(0.82, 0.22, 1.58);
        parent.add(sole);
        return shoe;
      }
      if (sitting) {
        [-0.10, 0.10].forEach(function (ox) {
          var hip = new THREE.Group(); hip.position.set(ox, 0, 0); g.add(hip);
          var thigh = cap(mPants, 0.096, 0.24, 0, 0.00, -0.15);
          thigh.rotation.x = Math.PI / 2;
          hip.add(thigh);
          var knee = new THREE.Group(); knee.position.set(0, -0.01, -0.31); hip.add(knee);
          knee.add(sph(mPants, 0.089, 0, 0, 0));
          knee.add(cap(mPants, 0.076, 0.22, 0, -0.19, 0));
          makeShoe(knee, 0, -0.415, -0.035);
          legs.push(knee);
        });
      } else {
        knees = [];
        [-0.105, 0.105].forEach(function (ox) {
          var hip = new THREE.Group(); hip.position.set(ox, TY, 0); g.add(hip);
          hip.add(cap(mPants, 0.100, 0.22, 0, -0.17, 0));
          var knee = new THREE.Group(); knee.position.set(0, -0.36, 0); hip.add(knee);
          knee.add(sph(mPants, 0.089, 0, 0, 0));
          knee.add(cap(mPants, 0.078, 0.22, 0, -0.17, 0));
          knee.add(sph(mShoe, 0.058, 0, -0.34, 0));
          makeShoe(knee, 0, -0.412, -0.03);
          legs.push(hip); knees.push(knee);
        });
      }

      /* ================================================================
       * 指挥官整头重建(2026-12-03 二次):废弃上一版「球面脸壳贴图」
       * 方案(把肖像画贴到球壳上,侧面一看就是贴图),整头改为真 3D
       * 几何:颅面由雕刻函数 cmdSculpt 把单位球逐顶点位移成站长脸型
       * (宽圆脸/颊骨/饱满下颌/下巴前突/额面微平/脑后微平),眉/眼/
       * 鼻/唇/痣全部按雕刻曲面逐点标定的深度落位成立体件,胡茬是
       * 数百根真实小锥体(InstancedMesh)长在下颌曲面上,短发是按
       * 发际线参数化的雕刻发壳 + 刘海发束 + 鬓角。从任何角度看
       * 都是几何,不是贴图。曲面标定离线验算过(眼/眉/鼻/唇锚点)。
       * 【三次·写实化 2026-12-03】几何骨架保留,卡通感改从材质与
       * 比例下手:头颅换三图写实皮肤(见 cmdTextures/mCmdSkin),
       * 眼睛重做为角膜+纤维虹膜+真瞳孔并按真人收敛大小,眉毛改
       * 五段细发胶囊并下移贴眉弓,鼻唇按自拍微调宽厚,发壳改双层
       * + 发丝流向图 + 头顶发束。五官仍是立体几何,不是贴图脸。
       * ================================================================ */
      var CMD_WX = [[-1, 0.30], [-0.92, 0.60], [-0.78, 0.84], [-0.60, 0.97], [-0.42, 1.02], [-0.18, 1.075], [0.05, 1.045], [0.30, 1.01], [0.55, 0.97], [0.80, 0.86], [1, 0.60]];
      var CMD_WZ = [[-1, 0.34], [-0.90, 0.72], [-0.70, 0.97], [-0.45, 1.00], [-0.15, 0.99], [0.15, 1.00], [0.45, 0.97], [0.75, 0.88], [1, 0.58]];
      function cmdSstep(x, e0, e1) {
        var t = (x - e0) / (e1 - e0);
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        return t * t * (3 - 2 * t);
      }
      function cmdProf(pts, y) {
        if (y <= pts[0][0]) return pts[0][1];
        if (y >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
        for (var i = 0; i < pts.length - 1; i++) {
          if (y >= pts[i][0] && y <= pts[i + 1][0]) {
            var t = (y - pts[i][0]) / (pts[i + 1][0] - pts[i][0]);
            t = t * t * (3 - 2 * t);
            return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t;
          }
        }
        return pts[pts.length - 1][1];
      }
      /* 单位方向 (nx,ny,nz)(面朝 -z)→ 雕刻后头面点(以颅心为原点) */
      function cmdSculpt(nx, ny, nz) {
        var x = nx * 0.130 * cmdProf(CMD_WX, ny);
        var y = ny * 0.131 * (ny < 0 ? 1 + 0.10 * cmdSstep(ny, -0.4, -0.9) : 1);
        var z = nz * 0.124 * cmdProf(CMD_WZ, ny);
        if (nz < 0) {   // 额面微平:真人额头不是球面
          var band = cmdSstep(ny, 0.30, 0.50) * (1 - cmdSstep(ny, 0.70, 0.90));
          z *= 1 - 0.05 * band;
        }
        if (nz > 0) z *= 1 - 0.07 * cmdSstep(nz, 0.5, 0.9);   // 脑后微平
        var t, bump = 0;
        t = Math.max(0, Math.abs(nx) * 0.677 - ny * 0.226 - nz * 0.700); bump += 0.0055 * Math.pow(t, 6);   // 颧骨
        t = Math.max(0, Math.abs(nx) * 0.823 - ny * 0.566 - nz * 0.051); bump += 0.0045 * Math.pow(t, 6);   // 下颌角饱满
        t = Math.max(0, -ny * 0.857 - nz * 0.514); bump += 0.006 * Math.pow(t, 4);                          // 下巴前突
        return [x + nx * bump, y + ny * bump, z + nz * bump];
      }
      /* 雕刻颅面网格:单位球 64×48 逐顶点位移,单网格成头(无拼接缝) */
      function buildCmdHead() {
        var geo = new THREE.SphereGeometry(1, 64, 48);
        var pa = geo.attributes.position;
        var v = new THREE.Vector3();
        for (var i = 0; i < pa.count; i++) {
          v.fromBufferAttribute(pa, i).normalize();
          var p = cmdSculpt(v.x, v.y, v.z);
          pa.setXYZ(i, p[0], p[1], p[2]);
        }
        geo.computeVertexNormals();
        var mesh = new THREE.Mesh(geo, mCmdSkin);
        mesh.position.set(0, 0.135 * HB, 0);
        mesh.castShadow = true;
        head.add(mesh);
      }
      var mCrease = MARS.matStd(null, { color: 0x4a3423, roughness: 0.8 });        // 双眼皮折痕/唇角阴影
      var mNostril = MARS.matStd(null, { color: 0x241610, roughness: 0.9 });       // 鼻孔
      var mMole = MARS.matStd(null, { color: 0x2a1a10, roughness: 0.7 });          // 唇边痣
      /* 指挥官写实材质组(只给指挥官,其余居民仍走上方共享材质):
       * 头 = 三图皮肤(漫反射/粗糙度/凹凸)+ sheen 模拟次表面散射的
       * 暖色绒光,自发光压到 0.05 保住明暗建模,不再是塑料玩具感;
       * 小件(鼻/睑/颈)用同色系带毛孔 bump 的素材质;眼/唇/发见下 */
      var mCmdSkin = null, mCmdSkinP = null, mCmdSkinW = null, mCmdLipM = null,
        mCmdBrow = null, mCmdHairM = null, mCmdHairD = null, mCmdEyeBall = null,
        mCmdIrisM = null, mCmdPupilM = null, mCmdCornea = null;
      if (isCmd) {
        var CT = cmdTextures();
        mCmdSkin = new THREE.MeshPhysicalMaterial({
          map: CT.face, roughnessMap: CT.rough, bumpMap: CT.bump, bumpScale: 0.5,
          color: 0xffffff, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.38,
          sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a),
          clearcoat: 0.04, clearcoatRoughness: 0.7,
          emissive: 0xd6a075, emissiveIntensity: 0.05
        });
        mCmdSkinP = new THREE.MeshPhysicalMaterial({
          color: skin, roughness: 0.5, metalness: 0.0, envMapIntensity: 0.42,
          sheen: 0.55, sheenRoughness: 0.55, sheenColor: new THREE.Color(0xff9a7a),
          bumpMap: CT.bump, bumpScale: 0.35,
          emissive: skin, emissiveIntensity: 0.06
        });
        mCmdSkinW = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(skin).lerp(new THREE.Color(0xd96a55), 0.38),
          roughness: 0.46, metalness: 0.0, envMapIntensity: 0.42,
          sheen: 0.7, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff8a6a),
          bumpMap: CT.bump, bumpScale: 0.35,
          emissive: 0xc25a44, emissiveIntensity: 0.09
        });
        mCmdLipM = new THREE.MeshPhysicalMaterial({
          color: 0x9a5a48, roughness: 0.36, metalness: 0.0, envMapIntensity: 0.5,
          clearcoat: 0.4, clearcoatRoughness: 0.45,
          sheen: 0.3, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff8a70),
          emissive: 0x5a2c20, emissiveIntensity: 0.10
        });
        mCmdBrow = new THREE.MeshStandardMaterial({
          map: CT.hair, bumpMap: CT.hair, bumpScale: 0.4,
          color: 0xbfb8b0, roughness: 0.62, metalness: 0.0, envMapIntensity: 0.4
        });
        mCmdHairM = new THREE.MeshPhysicalMaterial({
          map: CT.hair, bumpMap: CT.hair, bumpScale: 0.5,
          color: 0xffffff, roughness: 0.46, metalness: 0.0, envMapIntensity: 0.7,
          sheen: 0.45, sheenRoughness: 0.42, sheenColor: new THREE.Color(0x9a8a7a),
          side: THREE.DoubleSide
        });
        if ('anisotropy' in mCmdHairM) { mCmdHairM.anisotropy = 0.55; mCmdHairM.anisotropyRotation = Math.PI / 2; }
        mCmdHairD = mCmdHairM.clone(); mCmdHairD.color = new THREE.Color(0x6a6a6a); mCmdHairD.roughness = 0.58;
        mCmdEyeBall = new THREE.MeshPhysicalMaterial({
          color: 0xf3ede1, roughness: 0.08, metalness: 0.0, envMapIntensity: 1.3,
          clearcoat: 1.0, clearcoatRoughness: 0.05,
          emissive: 0x241d16, emissiveIntensity: 0.35
        });
        mCmdIrisM = new THREE.MeshStandardMaterial({
          map: CT.iris, transparent: true, roughness: 0.22, metalness: 0.0, envMapIntensity: 0.9
        });
        mCmdPupilM = MARS.matStd(null, { color: 0x060505, roughness: 0.35, envMapIntensity: 0.6 });
        mCmdCornea = new THREE.MeshPhysicalMaterial({
          color: 0xffffff, transparent: true, opacity: 0.15, depthWrite: false,
          roughness: 0.03, metalness: 0.0, envMapIntensity: 1.6,
          clearcoat: 1.0, clearcoatRoughness: 0.03
        });
      }
      /* 指挥官一侧眼+眉(写实版):眼球按真人收敛(更小、更扁,不再
       * 圆瞪);虹膜 = 贴合眼球曲面的纤维贴图穹片(中心挖空)+ 其后
       * 真瞳孔片,外覆透明角膜穹顶(独立高光 + 微微前凸,湿润感来
       * 自它);上眼睑压低盖住虹膜上缘、下睑微抬,眼裂呈杏仁形;
       * 眉 = 五段细发胶囊沿眉骨弧度收分(内粗外细,半径不到旧版
       * 一半),眉位按自拍下移贴近眉弓,深度按新眉位曲面重算 */
      function buildCmdEyeSide(s) {
        var ex = s * 0.044;
        var eyeW = sph(mCmdEyeBall, 0.0168, ex, 0.150, -0.1090);
        eyeW.scale.set(1.06, 0.80, 0.62); eyeW.castShadow = false;
        head.add(eyeW);
        /* 虹膜穹片:与眼球同曲率的球冠,UV 按平面投影重映射到虹膜图 */
        var irisGeo = new THREE.SphereGeometry(0.0168, 28, 10, 0, Math.PI * 2, 0, 0.53);
        irisGeo.rotateX(-Math.PI / 2);
        var ip = irisGeo.attributes.position, iuv = irisGeo.attributes.uv;
        for (var ii = 0; ii < ip.count; ii++) {
          iuv.setXY(ii, 0.5 + ip.getX(ii) / 0.0172, 0.5 + ip.getY(ii) / 0.0172);
        }
        var iris = new THREE.Mesh(irisGeo, mCmdIrisM);
        iris.scale.set(1.06, 0.80, 0.62);
        iris.position.set(ex, 0.150, -0.1095);
        iris.castShadow = false; iris.renderOrder = 1;
        head.add(iris);
        var pupil = new THREE.Mesh(new THREE.CircleGeometry(0.0026, 24), mCmdPupilM);
        pupil.rotation.y = Math.PI;
        pupil.position.set(ex, 0.150, -0.1193); pupil.castShadow = false;
        head.add(pupil);
        /* 角膜:透明穹顶,前面比眼球凸出约 2.4mm(模型尺度),高光独立 */
        var corneaGeo = new THREE.SphereGeometry(0.0125, 24, 12, 0, Math.PI * 2, 0, 0.95);
        corneaGeo.rotateX(-Math.PI / 2);
        var cornea = new THREE.Mesh(corneaGeo, mCmdCornea);
        cornea.position.set(ex, 0.150, -0.1093); cornea.castShadow = false;
        cornea.renderOrder = 2;
        head.add(cornea);
        var glint = sph(mEyeW, 0.0019, ex + 0.0032, 0.1535, -0.1224);
        glint.castShadow = false;
        head.add(glint);
        var lidUp = sph(mCmdSkinP, 0.0180, ex, 0.1570, -0.1105);
        lidUp.scale.set(1.10, 0.56, 0.60);
        lidUp.rotation.x = -0.10; lidUp.rotation.y = -s * 0.08;
        head.add(lidUp);
        var crease = cap(mCrease, 0.0016, 0.023, ex, 0.1638, -0.1125);
        crease.rotation.z = Math.PI / 2; crease.rotation.y = -s * 0.12;
        crease.castShadow = false;
        head.add(crease);
        var lidLo = sph(mCmdSkinW, 0.0155, ex, 0.1406, -0.1115);
        lidLo.scale.set(1.02, 0.38, 0.55); lidLo.castShadow = false;
        head.add(lidLo);
        var lash = cap(mLash, 0.0022, 0.020, ex, 0.1528, -0.1188);
        lash.rotation.z = Math.PI / 2; lash.castShadow = false;
        head.add(lash);
        /* 眉:五段收分 [x, y, z, 半径, 外倾角, 绕脸角](深度已离线重算) */
        var browSegs = [
          [0.020, 0.1728, -0.1127, 0.0070, 0.128, 0.05],
          [0.034, 0.1746, -0.1098, 0.0066, 0.043, 0.12],
          [0.048, 0.1752, -0.1060, 0.0058, -0.077, 0.22],
          [0.061, 0.1742, -0.1012, 0.0048, -0.215, 0.34],
          [0.072, 0.1718, -0.0971, 0.0038, -0.30, 0.46]
        ];
        browSegs.forEach(function (bs) {
          var seg = cap(mCmdBrow, bs[3], 0.011, s * bs[0], bs[1], bs[2]);
          seg.rotation.z = Math.PI / 2 + s * bs[4];
          seg.rotation.y = -s * bs[5];
          seg.castShadow = false;
          head.add(seg);
        });
      }
      /* 指挥官眉弓:眉骨横脊,随新眉位整体下移,中段 + 两侧斜段贴合头面弧度 */
      function buildCmdRidge() {
        var rc = cap(mCmdSkinP, 0.0125, 0.024, 0, 0.1688, -0.1138);
        rc.rotation.z = Math.PI / 2; rc.scale.set(1, 1, 0.55);
        head.add(rc);
        [-1, 1].forEach(function (s) {
          var rs = cap(mCmdSkinP, 0.0120, 0.018, s * 0.047, 0.1698, -0.1075);
          rs.rotation.z = Math.PI / 2; rs.rotation.y = -s * 0.30; rs.scale.set(1, 1, 0.55);
          head.add(rs);
        });
      }
      /* 指挥官鼻:鼻梁斜桥 + 宽鼻头 + 鼻翼 + 鼻孔 + 鼻小柱,全立体;
       * 写实化:按自拍鼻翼再放宽,鼻头/鼻翼用暖透材质(薄皮肤透光) */
      function buildCmdNose() {
        var dorsum = cap(mCmdSkinP, 0.0095, 0.036, 0, 0.1255, -0.1185);
        dorsum.rotation.x = 0.34;
        head.add(dorsum);
        var tip = sph(mCmdSkinW, 0.0155, 0, 0.0995, -0.1255);
        tip.scale.set(1.30, 0.92, 1.02);
        head.add(tip);
        [-1, 1].forEach(function (s) {
          var ala = sph(mCmdSkinW, 0.0104, s * 0.0212, 0.0905, -0.1175);
          ala.scale.set(1.0, 0.82, 1.18);
          head.add(ala);
          var nos = sph(mNostril, 0.0043, s * 0.0116, 0.0842, -0.1200);
          nos.scale.set(1.25, 0.5, 0.9); nos.rotation.y = -s * 0.35; nos.castShadow = false;
          head.add(nos);
        });
        var col = cap(mCmdSkinW, 0.0038, 0.006, 0, 0.0868, -0.1210);
        col.rotation.x = 0.7; col.castShadow = false;
        head.add(col);
      }
      /* 指挥官唇:宽口/上唇/饱满下唇/唇线/唇角/人中脊 + 左唇边痣;
       * 写实化:口宽按自拍再放宽,上唇收薄,唇色改低饱和润唇材质 */
      function buildCmdLips() {
        var lipUp = sph(mCmdLipM, 0.0175, 0, 0.0708, -0.1075);
        lipUp.scale.set(1.80, 0.32, 0.62); lipUp.castShadow = false;
        head.add(lipUp);
        var lipLo = sph(mCmdLipM, 0.0160, 0, 0.0588, -0.1005);
        lipLo.scale.set(1.58, 0.52, 0.70); lipLo.castShadow = false;
        head.add(lipLo);
        var line = cap(mLash, 0.0024, 0.036, 0, 0.0648, -0.1130);
        line.rotation.z = Math.PI / 2; line.castShadow = false;
        head.add(line);
        [-1, 1].forEach(function (s) {
          var corner = sph(mLash, 0.0026, s * 0.0325, 0.0650, -0.1035);
          corner.scale.set(1, 0.8, 0.6); corner.castShadow = false;
          head.add(corner);
          var phil = cap(mCmdSkinP, 0.0028, 0.006, s * 0.0058, 0.0790, -0.1138);
          phil.rotation.x = 0.12; phil.castShadow = false;
          head.add(phil);
        });
        var mole = sph(mMole, 0.0032, 0.052, 0.082, -0.1062);
        mole.scale.set(1, 1, 0.55); mole.castShadow = false;
        head.add(mole);
      }
      /* 指挥官胡茬:数百根真实小锥体长在雕刻曲面上(下巴/下颌密、
       * 颊下疏、唇上淡),逐根按曲面法线定向、长度随机(定种子,
       * 每次打开一致)。不是贴图、不是半透明色块。 */
      function buildCmdStubble() {
        var seed = 1234567;
        function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
        var stubGeo = new THREE.ConeGeometry(0.0010, 0.0038, 5);
        stubGeo.translate(0, 0.0014, 0);
        var stubMat = new THREE.MeshStandardMaterial({ color: 0x2c2019, roughness: 1.0, metalness: 0 });
        var inst = new THREE.InstancedMesh(stubGeo, stubMat, 900);
        var mtx = new THREE.Matrix4(), qt = new THREE.Quaternion();
        var up = new THREE.Vector3(0, 1, 0), nv = new THREE.Vector3(), pv = new THREE.Vector3(), sv = new THREE.Vector3();
        var placed = 0, guard = 0;
        while (placed < 780 && guard++ < 30000) {
          var ny, ph, dens, band = false;
          if (rnd() < 0.22) { ny = -0.485 + rnd() * 0.08; ph = (rnd() * 2 - 1) * 0.55; dens = 0.5; band = true; }
          else {
            ny = -0.99 + rnd() * 0.57; ph = (rnd() * 2 - 1) * 1.85;
            dens = (Math.abs(ph) < 0.9 && ny < -0.55) ? 0.85 : (ny < -0.5 ? 0.45 : 0.3);
          }
          if (rnd() > dens) continue;
          var s2 = Math.sqrt(Math.max(0, 1 - ny * ny));
          var p = cmdSculpt(s2 * Math.sin(ph), ny, -s2 * Math.cos(ph));
          var hx = p[0], hy = p[1] + 0.135, hz = p[2];
          if (band && Math.abs(hx) > 0.028) continue;
          var ex = hx / 0.037, ey = (hy - 0.0648) / 0.0145;
          if (ex * ex + ey * ey < 1) continue;                       // 避开唇部
          if (hy > 0.0805 && Math.abs(hx) < 0.028) continue;        // 避开鼻下
          nv.set(p[0] / 0.0188, p[1] / 0.0188, p[2] / 0.0146);      // 椭球面法线近似
          nv.x += (rnd() - 0.5) * 0.35; nv.z += (rnd() - 0.5) * 0.35;
          nv.normalize();
          qt.setFromUnitVectors(up, nv);
          pv.set(hx + nv.x * 0.0004, hy + nv.y * 0.0004, hz + nv.z * 0.0004);
          sv.set(1, 0.7 + rnd() * 0.65, 1);
          inst.setMatrixAt(placed++, mtx.compose(pv, qt, sv));
        }
        inst.count = placed;
        inst.instanceMatrix.needsUpdate = true;
        inst.castShadow = false; inst.receiveShadow = false;
        head.add(inst);
      }
      /* 指挥官短发:发际线参数化的雕刻发壳(前额平直刘海线、鬓角
       * 微收、两侧贴头下压到耳上、脑后收至颈上)+ 发际线一排刘海
       * 发束 + 耳前鬓角,全部 3D 几何 */
      function cmdThetaEdge(phi) {
        var a = phi > Math.PI ? Math.PI * 2 - phi : phi;
        var pts = [[0, 1.00], [0.5, 0.94], [1.2, 1.30], [1.5708, 1.50], [2.2, 1.42], [3.1416, 1.28]];
        var th = cmdProf(pts, a);
        if (a < 1.0) th += (0.018 * Math.sin(a * 26) + 0.010 * Math.sin(a * 57 + 1.3)) * (1 - a);   // 发际线自然微锯齿
        return th;
      }
      function cmdHairPoint(phi, th, sc, lf) {
        sc = sc || 1.028; lf = (lf === undefined ? 0.0035 : lf);
        var st = Math.sin(th);
        var d = [st * Math.sin(phi), Math.cos(th), -st * Math.cos(phi)];
        var p = cmdSculpt(d[0], d[1], d[2]);
        return [p[0] * sc + d[0] * lf, p[1] * sc + d[1] * lf + 0.135, p[2] * sc + d[2] * lf];
      }
      /* 指挥官短发(写实版):双层发壳(外层发丝流向图 + 内层深色错相
       * 壳,发际线处有真实厚度与层次)+ 前发际线细发束加密 + 头顶
       * 顺流向的短发束 + 鬓角,不再是光滑单壳 */
      function buildCmdHair() {
        var NU = 96, NV = 16;
        function makeShell(sc, lf, uOff, mat, shadow) {
          var pos = [], uvA = [], idx = [];
          for (var i = 0; i <= NV; i++) {
            for (var j = 0; j <= NU; j++) {
              var phi = j / NU * Math.PI * 2;
              var hp = cmdHairPoint(phi, cmdThetaEdge(phi) * i / NV, sc, lf);
              pos.push(hp[0], hp[1], hp[2]);
              uvA.push(j / NU * 6 + uOff, i / NV * 1.5);
            }
          }
          for (var a = 0; a < NV; a++) {
            for (var b = 0; b < NU; b++) {
              var q = a * (NU + 1) + b, r = q + 1, c = q + NU + 1, d2 = c + 1;
              idx.push(q, r, d2, q, d2, c);
            }
          }
          var geo = new THREE.BufferGeometry();
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvA, 2));
          geo.setIndex(idx);
          geo.computeVertexNormals();
          var mesh = new THREE.Mesh(geo, mat);
          mesh.castShadow = !!shadow;
          return mesh;
        }
        head.add(makeShell(1.014, 0.0015, 2.7, mCmdHairD, false));   // 内层:深色错相
        head.add(makeShell(1.028, 0.0035, 0, mCmdHairM, true));      // 外层:发丝图
        var seed = 987654;
        function rnd2() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
        /* 刘海发束:沿前发际线一排细发束,发梢参差(定种子) */
        for (var k = 0; k <= 29; k++) {
          var phi2 = -0.98 + k * (1.96 / 29);
          var thE = cmdThetaEdge(phi2 < 0 ? phi2 + Math.PI * 2 : phi2) + 0.02;
          var base = cmdHairPoint(phi2, thE);
          var st2 = Math.sin(thE);
          var tx = Math.cos(thE) * Math.sin(phi2), ty = -st2, tz = -Math.cos(thE) * Math.cos(phi2);
          var L = 0.011 + rnd2() * 0.008;
          var strand = cap(mCmdHairM, 0.0038, L, base[0] + tx * L * 0.3, base[1] + ty * L * 0.3, base[2] + tz * L * 0.3);
          var dirV = new THREE.Vector3(tx + st2 * Math.sin(phi2) * 0.3, ty + Math.cos(thE) * 0.3, tz - st2 * Math.cos(phi2) * 0.3).normalize();
          strand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dirV);
          strand.castShadow = false;
          head.add(strand);
        }
        /* 头顶发束:顺头发生长方向(自前上向后)贴壳短束,打破光面 */
        var upV = new THREE.Vector3(0, 1, 0);
        for (var t2 = 0; t2 < 22; t2++) {
          var phi3 = -1.15 + rnd2() * 2.3;
          var th3 = cmdThetaEdge(phi3 < 0 ? phi3 + Math.PI * 2 : phi3) * (0.35 + rnd2() * 0.4);
          var pA = cmdHairPoint(phi3, th3), pB = cmdHairPoint(phi3, th3 + 0.07);
          var dirT = new THREE.Vector3(pB[0] - pA[0], pB[1] - pA[1], pB[2] - pA[2]).normalize();
          var L2 = 0.016 + rnd2() * 0.012;
          var tuft = cap(mCmdHairM, 0.0040, L2, pA[0] + dirT.x * L2 * 0.3, pA[1] + dirT.y * L2 * 0.3 + 0.0012, pA[2] + dirT.z * L2 * 0.3);
          tuft.quaternion.setFromUnitVectors(upV, dirT);
          tuft.castShadow = false;
          head.add(tuft);
        }
        /* 鬓角:耳前一小束短发贴着颊侧 */
        [-1, 1].forEach(function (s) {
          var sb = cap(mCmdHairM, 0.0058, 0.020, s * 0.1335, 0.1345, -0.016);
          sb.scale.set(0.5, 1, 0.9); sb.rotation.x = 0.10;
          head.add(sb);
        });
      }

      /* —— 头:卵形颅 + 下颌 + 立体五官 + 发型 —— */
      var head = new THREE.Group();
      head.position.set(0, TY + 0.70, 0);
      g.add(head);
      head.add(cylV(isCmd ? mCmdSkinP : mSkin, 0.050, 0.062, 0.17, 0, 0.0, 0));
      if (isCmd) {
        buildCmdHead();   // 指挥官:整头雕刻网格(脸型/颧骨/下颌/下巴一体成型)
      } else {
        var skull = sph(mSkin, 0.125 * HB, 0, 0.135 * HB, 0);
        skull.scale.set(0.94, 1.10, 0.99);
        head.add(skull);
        var jaw = sph(mSkin, 0.096 * HB, 0, 0.052 * HB, -0.016 * HB);
        jaw.scale.set(0.88, 0.78, 0.92);
        head.add(jaw);
      }
      var mPupil = MARS.matStd(null, { color: 0x0a0a0a, roughness: 0.2 });
      var mLash = MARS.matStd(null, { color: 0x1a1210, roughness: 0.6 });
      var mBlush = new THREE.MeshStandardMaterial({
        color: 0xd97a5e, roughness: 0.7, transparent: true, opacity: 0.30,
        emissive: 0xb34a34, emissiveIntensity: 0.12, depthWrite: false
      });
      /* 五官一律直接挂 head:指挥官走 buildCmd* 立体五官,其余居民
       * 走下方通用件。旧「脸壳贴图 + 隐藏五官」逻辑已整段删除。 */
      var FP = head;
      [-1, 1].forEach(function (s) {
        if (isCmd) {
          buildCmdEyeSide(s);   // 指挥官:立体眼睑/虹膜/浓直眉(曲面标定)
        } else {
          var eyeW = sph(mEyeW, 0.0175 * HB, s * 0.044 * HB, 0.150 * HB, -0.104 * HB);
          eyeW.scale.set(1, 1, 0.55); eyeW.castShadow = false;
          FP.add(eyeW);
          var iris = sph(mIris, 0.0095 * HB, s * 0.044 * HB, 0.150 * HB, -0.118 * HB);
          iris.castShadow = false;
          FP.add(iris);
          var pupil = sph(mPupil, 0.0048 * HB, s * 0.044 * HB, 0.150 * HB, -0.1255 * HB);
          pupil.castShadow = false;
          FP.add(pupil);
          var glint = sph(mEyeW, 0.0028 * HB, s * 0.044 * HB + 0.004 * HB, 0.155 * HB, -0.1275 * HB);
          glint.castShadow = false;
          FP.add(glint);
          /* 上睫毛线:沿眼球上缘的一道细弧,眼睛立刻有了神 */
          var lash = cap(mLash, 0.0032 * HB, 0.020 * HB, s * 0.044 * HB, 0.1655 * HB, -0.113 * HB);
          lash.rotation.z = Math.PI / 2;
          lash.castShadow = false;
          FP.add(lash);
          var brow = cap(mHair, 0.0065 * HB, 0.020 * HB, s * 0.045 * HB, 0.184 * HB, -0.110 * HB);
          brow.rotation.z = Math.PI / 2;
          FP.add(brow);
          /* 颧骨:面颊最宽处的微微隆起,侧光下脸型立刻立体 */
          var cheek = sph(mSkin, 0.031 * HB, s * 0.070 * HB, 0.104 * HB, -0.080 * HB);
          cheek.scale.set(1.0, 0.72, 0.72);
          FP.add(cheek);
          /* 腮红:极淡的玫瑰色(次表面散射的血色感),女队员/女孩更明显 */
          if (kind !== 'man') {
            var blush = sph(mBlush, 0.026 * HB, s * 0.066 * HB, 0.098 * HB, -0.094 * HB);
            blush.scale.set(1.0, 0.7, 0.4); blush.castShadow = false;
            head.add(blush);
          }
        }
        var ear = sph(isCmd ? mCmdSkinW : mSkinWarm, 0.027 * HB, s * (isCmd ? 0.1330 : 0.117 * HB), 0.115 * HB, 0.002 * HB);
        ear.scale.set(0.45, 1.0, 0.75);
        head.add(ear);
        var earIn = sph(isCmd ? mCmdSkinW : mSkinWarm, 0.013 * HB, s * (isCmd ? 0.1420 : 0.126 * HB), 0.115 * HB, -0.002 * HB);
        earIn.scale.set(0.3, 0.8, 0.6); earIn.castShadow = false;
        head.add(earIn);
      });
      if (isCmd) {
        buildCmdRidge();    // 眉弓(贴合曲面的三段横脊)
        buildCmdNose();     // 鼻梁/宽鼻头/鼻翼/鼻孔/鼻小柱
        buildCmdLips();     // 宽口/双唇/唇线/唇角/人中/唇边痣
        buildCmdStubble();  // 胡茬:数百根真实小锥体长在下颌曲面上
      } else {
        /* 眉弓:眉骨的一道横脊,眼窝有了深度 */
        var browRidge = cap(mSkin, 0.013 * HB, 0.088 * HB, 0, 0.172 * HB, -0.098 * HB);
        browRidge.rotation.z = Math.PI / 2;
        browRidge.scale.set(1, 1, 0.62);
        FP.add(browRidge);
        /* 鼻:鼻梁(斜桥)+ 鼻尖 + 鼻翼,鼻尖/鼻翼用暖肤色(薄皮肤透光) */
        var noseBridge = cap(mSkin, 0.0085 * HB, 0.034 * HB, 0, 0.130 * HB, -0.110 * HB);
        noseBridge.rotation.x = 0.30;
        FP.add(noseBridge);
        var nose = sph(mSkinWarm, 0.0145 * HB, 0, 0.100 * HB, -0.122 * HB);
        nose.scale.set(0.85, 1.05, 0.95);
        FP.add(nose);
        [-1, 1].forEach(function (s) {
          var ala = sph(mSkinWarm, 0.0082 * HB, s * 0.0135 * HB, 0.091 * HB, -0.116 * HB);
          ala.castShadow = false;
          FP.add(ala);
        });
        /* 唇:上唇(薄)+ 下唇(厚,更润)+ 唇线,告别一整块色斑 */
        var lipUp = sph(mLip, 0.0175 * HB, 0, 0.0705 * HB, -0.108 * HB);
        lipUp.scale.set(1.28, 0.30, 0.55); lipUp.castShadow = false;
        FP.add(lipUp);
        var lipLo = sph(mLip, 0.0155 * HB, 0, 0.0585 * HB, -0.106 * HB);
        lipLo.scale.set(1.05, 0.44, 0.62); lipLo.castShadow = false;
        FP.add(lipLo);
        var mouthLine = cap(mLash, 0.0026 * HB, 0.020 * HB, 0, 0.0645 * HB, -0.1135 * HB);
        mouthLine.rotation.z = Math.PI / 2;
        mouthLine.castShadow = false;
        FP.add(mouthLine);
        /* 下巴:颌底的圆润收尾,和下颌椭球衔接成完整的下半脸 */
        var chin = sph(mSkin, 0.027 * HB, 0, 0.026 * HB, -0.058 * HB);
        chin.scale.set(0.92, 0.72, 0.82);
        head.add(chin);
      }
      /* 指挥官喉结(成年男性特征) */
      if (kind === 'man') {
        var adam = sph(mSkin, 0.011, 0, -0.055, -0.048);
        adam.scale.set(0.8, 1.0, 0.6); adam.castShadow = false;
        head.add(adam);
      }
      if (isCmd) {
        buildCmdHair();   // 指挥官:发际线参数化雕刻发壳 + 刘海发束 + 鬓角
      } else {
      var hairMesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.133 * HB, 28, 18, 0, Math.PI * 2, 0, kind === 'woman' ? 1.78 : 1.66), mHair);
      hairMesh.position.set(0, 0.134 * HB, 0.014 * HB);
      hairMesh.rotation.x = 0.40;
      hairMesh.scale.set(0.97, 1.10, 1.0);
      hairMesh.castShadow = true;
      head.add(hairMesh);
      }
      if (kind === 'woman') {
        var tail = cap(mHair, 0.034, 0.17, 0, 0.03, 0.140);
        tail.rotation.x = 0.42;
        head.add(tail);
        head.add(sph(mHair, 0.036, 0, -0.085, 0.185));
      }
      if (kind === 'girl') {
        [-1, 1].forEach(function (s) {
          head.add(sph(mHair, 0.052 * HB, s * 0.126 * HB, 0.128 * HB, 0.012 * HB));
          var pig = cap(mHair, 0.030, 0.10, s * 0.152 * HB, 0.005, 0.028 * HB);
          pig.rotation.z = s * 0.50;
          head.add(pig);
        });
      }

      /* —— 手臂:肩/袖/上臂/肘/前臂/带拇指的手 —— */
      function makeArm(side) {
        var arm = new THREE.Group();
        arm.position.set(side * 0.255, TY + 0.515, 0);
        arm.add(sph(mTop, 0.099, 0, 0, 0));
        arm.add(cap(mTop, 0.079, 0.09, 0, -0.09, 0));
        arm.add(cap(mSkin, 0.057, 0.15, 0, -0.235, 0));
        arm.add(sph(mSkin, 0.059, 0, -0.345, 0));
        arm.add(cap(mSkin, 0.050, 0.17, 0, -0.475, 0));
        /* 袖口:前臂末端的一圈收口,长袖的版型细节 */
        var cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.011, 8, 18), mTop);
        cuff.geometry.rotateX(Math.PI / 2);
        cuff.position.set(0, -0.385, 0); cuff.castShadow = true;
        arm.add(cuff);
        var hand = sph(mSkin, 0.060, 0, -0.635, 0);
        hand.scale.set(0.85, 1.18, 0.95);
        arm.add(hand);
        var thumb = cap(mSkin, 0.016, 0.030, -side * 0.048, -0.60, -0.022);
        thumb.rotation.z = side * 0.6;
        arm.add(thumb);
        /* 四指:指节胶囊微微内扣,指长依次递减(中指最长) */
        [[-0.036, 0.052], [-0.012, 0.060], [0.012, 0.056], [0.035, 0.044]].forEach(function (fg) {
          var fin = cap(mSkin, 0.0105, fg[1] - 0.021, fg[0], -0.635 - fg[1] / 2 - 0.018, -0.006);
          fin.rotation.x = 0.16;
          fin.castShadow = false;
          arm.add(fin);
        });
        return arm;
      }
      var leftArm = makeArm(-1), rightArm = makeArm(1);
      g.add(leftArm); g.add(rightArm);

      if (pose === 'stand') {
        leftArm.rotation.x = 0.85; rightArm.rotation.x = 0.85;
        var bookG = new THREE.Group();
        var cover = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.335, 0.052),
          MARS.matStd(null, { color: 0x7a4a3a, roughness: 0.7 }));
        cover.castShadow = true;
        bookG.add(cover);
        var pages = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.315, 0.056),
          MARS.matStd(null, { color: 0xf2ecdc, roughness: 0.95 }));
        pages.position.z = 0.004;
        bookG.add(pages);
        bookG.position.set(0, TY + 0.14, -0.40);
        bookG.rotation.x = 0.85;
        g.add(bookG);
        g.userData.book = bookG;
      } else if (pose === 'sport') {
        leftArm.rotation.x = 0.08; rightArm.rotation.x = 0.08;   // 运动馆运动员:空手自然垂
      } else if (pose === 'wave') {
        leftArm.rotation.z = 0.10;
        rightArm.rotation.z = 2.42; rightArm.rotation.x = 0.15;
        g.add(box(mAccent, -0.245, TY + 0.50, 0, 0.085, 0.045, 0.13));
        g.add(box(mAccent, 0.245, TY + 0.50, 0, 0.085, 0.045, 0.13));
      } else {
        leftArm.rotation.x = 0.55; leftArm.rotation.z = 0.14;
        var remote = new THREE.Group();
        remote.position.set(0, -0.63, -0.03); remote.rotation.x = 0.2;
        var rBody = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.135, 0.026), mShoe);
        rBody.castShadow = true; remote.add(rBody);
        var rBtn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.018, 0.012), mAccent);
        rBtn.position.set(0, 0.048, -0.017); remote.add(rBtn);
        rightArm.add(remote);
      }

      g.scale.set(S, S, S);
      g.userData.head = head;
      g.userData.leftArm = leftArm;
      g.userData.rightArm = rightArm;
      g.userData.legs = legs;
      g.userData.knees = knees;
      return g;
    }
    /* ---------- 女孩:居住穹顶沙发上看动画片(面朝电视,-x)---------- */
    var a1 = astronaut('sit', 0xe8b48c, 0x241a12, 0xf2b134, 0x3f5a8a, 'girl');   // 黑发双马尾·黄T恤·牛仔蓝
    /* 座深 0.66 → 座前缘 x=-23.23。女孩大腿 0.22m,坐在座面中段时小腿会垂直扎进座体;
       挪到 x=-23.06(座沿)后小腿 x∈[-23.34,-23.22] 刚好垂在座前缘外,臀部骨盆仍在座面上。
       脚底 F+0.32 悬空(1.19m 小孩坐 0.6m 高沙发本就够不到地)→ 动画做晃腿
       【修复】居住穹顶再规划 (-25,10)→(-19.5,13.5) 时此处绝对坐标漏改,
       女孩被留在了旧址室外空地(无防护服);现按同一相对座位平移 (+5.5,+3.5) */
    /* 【可驾驶化 2026-12-03】坐姿模型骨骼是坐姿专用(髋部无枢轴),
       没法直接站起来走。此前她是 move=false 定点岗位,附身后 WASD
       不动,用户报障。现加一具同参数的站立模型('sport' 空手站姿)
       做孪生:creatures.a1 改为包装组,坐姿/站立两具模型都是它的
       子级,包装组持有位置/朝向(附身相机、碰撞登记、状态机都只
       认包装组)。被驾驶时:包装组滑到沙发前南侧站位并切换为站立
       模型(屈膝起身 0.45s),驾驶/待命/归队都走站立模型;退出附身
       后她自己走回站位、坐回沙发切回坐姿模型。站位 (-23.55,16.05)
       验算:距沙发障碍圆 (-22.9,13.5,r1.9) 2.68 > 1.9+0.30 ✓、
       距电视墙障碍 (-24.0,13.5,r1.2) 2.64 > 1.2+0.30 ✓、在地毯
       范围内、距狗趴位 (-21.6,15.7) 1.96 > 0.24+0.30 ✓ */
    var a1s = astronaut('sport', 0xe8b48c, 0x241a12, 0xf2b134, 0x3f5a8a, 'girl');
    a1s.visible = false;
    var a1w = new THREE.Group();
    a1w.position.set(-23.06, F + 0.645, 14.25);
    a1w.rotation.y = Math.PI / 2;
    a1.position.set(0, 0, 0);
    a1.rotation.y = 0;
    a1w.add(a1);
    a1w.add(a1s);
    a1w.userData.head = a1.userData.head;   // 附身相机锚点:随坐/站切换指向当前模型的头(update 里维护)
    group.add(a1w);
    creatures.a1 = a1w;
    var A1U = a1.userData, A1SU = a1s.userData;   // 坐姿/站立两套骨骼句柄
    var A1_SEAT = { x: -23.06, y: F + 0.645, z: 14.25, yaw: Math.PI / 2 };
    var A1_STAND = { x: -23.55, z: 16.05 };

    /* ---------- 女队员:图书穹顶书架前看书 ---------- */
    var a2 = astronaut('stand', 0xd9a06a, 0x4a3220, 0xf0eadb, 0x6b4a33, 'woman');  // 棕色马尾·米白衬衫·棕长裤
    var libA = 27 * Math.PI / 180;
    a2.position.set(25 + Math.cos(libA) * 5.0, F, 10 + Math.sin(libA) * 5.0);
    a2.rotation.y = Math.atan2(-Math.cos(libA), -Math.sin(libA));  // 模型面朝局部 -z → 面朝书架(离心理性朝外)
    group.add(a2);
    creatures.a2 = a2;

    /* ---------- 火星狗(金毛寻回犬;面朝局部 -z,组原点=地面)----------
     * 层级:dog → torso(躯干中心,y=躯干离地高) → [胸/腹/臀椭球, neck→head, tail, 4×两段式腿]
     * 两套姿态(趴 / 站)用 k∈[0,1] 对各枢轴角度插值;走路在对角步态上叠加摆动。
     * 犬只尺寸:站姿肩高 ≈0.5m / 头高 ≈0.76m / 体长 ≈0.9m(真实金毛量级)
     */
    var dog = new THREE.Group();
    var HOME = { x: -21.6, z: 15.7, yaw: Math.PI / 2 + 0.35 };   // 地毯南侧趴位,面朝电视微侧向南
    dog.position.set(HOME.x, F, HOME.z);
    dog.rotation.y = HOME.yaw;
    group.add(dog);

    var STAND_Y = 0.43, LIE_Y = 0.20;       // 躯干中心离地:站 / 趴(趴时胸底 ≈0.016 贴地)
    var torso = new THREE.Group();
    torso.position.y = LIE_Y;
    dog.add(torso);

    // 躯干:Lathe 车削一根连贯的体态(前胸→胸深→腰收→臀圆→臀后),截面略窄于高
    //   Lathe 局部 y 轴 = 体长轴,rotation.x=+π/2 后 y→+z(后方);(-y 前端 → -z 前方)
    var bodyGeo = new THREE.LatheGeometry([
      new THREE.Vector2(0.03, -0.52),    // 前胸
      new THREE.Vector2(0.13, -0.46),
      new THREE.Vector2(0.175, -0.34),   // 胸部最饱满
      new THREE.Vector2(0.172, -0.20),
      new THREE.Vector2(0.155, -0.06),
      new THREE.Vector2(0.142, 0.08),    // 腰
      new THREE.Vector2(0.150, 0.20),
      new THREE.Vector2(0.158, 0.32),    // 臀
      new THREE.Vector2(0.125, 0.44),
      new THREE.Vector2(0.03, 0.50)      // 臀后
    ], 28);
    var body = new THREE.Mesh(bodyGeo, mDog);
    body.scale.set(0.9, 1.0, 1.06);
    body.rotation.x = Math.PI / 2;
    body.castShadow = true;
    torso.add(body);
    torso.add(ell(mDogCream, 0.12, 0.78, 0.55, 1.4, 0, -0.12, -0.08));  // 胸腹奶白(贴腹面,露出下半)
    torso.add(ell(mDogCream, 0.09, 0.9, 0.9, 0.6, 0, -0.04, -0.50));   // 前胸奶白围嘴

    // 颈(枢轴=颈根) → 头
    var neck = new THREE.Group(); neck.position.set(0, 0.12, -0.32); torso.add(neck);
    neck.add(ell(mDog, 0.105, 1.0, 1.0, 1.3, 0, 0.09, -0.06));        // 颈
    var collar = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.018, 8, 18), mCollar);
    collar.position.set(0, 0.075, -0.05); collar.rotation.x = 0.65; collar.castShadow = true;
    neck.add(collar);                                                 // 红项圈
    var head = new THREE.Group(); head.position.set(0, 0.19, -0.14); neck.add(head);
    head.add(ell(mDog, 0.125, 0.95, 0.95, 1.0, 0, 0, 0));             // 头骨
    head.add(ell(mDog, 0.078, 0.78, 0.72, 1.2, 0, -0.035, -0.12));    // 吻部(奶白)
    head.add(ell(mDog, 0.05, 0.9, 0.7, 1.0, 0, 0.055, -0.10));        // 额段过渡
    head.add(sph(mNose, 0.03, 0, 0.0, -0.21));                        // 鼻头
    var tongue = ell(mTongue, 0.032, 0.7, 0.35, 1.5, 0, -0.08, -0.19); head.add(tongue); // 舌
    var ears = [];
    [-1, 1].forEach(function (s) {
      head.add(sph(mEye2, 0.02, s * 0.063, 0.038, -0.098));           // 眼
      head.add(sph(mEyeW, 0.0065, s * 0.069, 0.046, -0.115));         // 眼高光
      head.add(ell(mDogCream, 0.024, 1.0, 0.7, 0.8, s * 0.063, 0.078, -0.085)); // 眉斑
      var ear = new THREE.Group(); ear.position.set(s * 0.112, 0.07, 0.03); head.add(ear);
      ear.add(ell(mDogDark, 0.062, 0.48, 1.55, 0.95, s * 0.03, -0.07, 0.0));  // 垂耳(扁长)
      ears.push(ear);                                                 // 耳根枢轴
    });

    // 尾(枢轴=尾根;站姿上翘 / 趴姿垂地,rotation.y 左右摇)
    var tail = new THREE.Group(); tail.position.set(0, 0.10, 0.40); torso.add(tail);
    tail.add(ell(mDog, 0.055, 1.0, 1.0, 2.4, 0, 0, 0.14));            // 尾主体
    tail.add(ell(mDogCream, 0.05, 0.95, 0.95, 1.4, 0, 0, 0.33));     // 尾尖浅色(蓬松)

    // 四腿:两段式 up(肩/髋枢轴) → lo(肘/膝枢轴) → 爪。站姿时爪底 ≈ 地面
    function makeLeg(sx, z, isFront) {
      var up = new THREE.Group(); up.position.set(sx, isFront ? 0.06 : 0.09, z); torso.add(up);
      if (!isFront) up.add(ell(mDog, 0.075, 0.70, 1.15, 1.1, 0, -0.10, -0.03));  // 后腿大腿肌肉(贴躯干)
      up.add(cap(isFront ? mDog : mDogDark, isFront ? 0.052 : 0.05,
        isFront ? 0.20 : 0.12, 0, isFront ? -0.15 : -0.19, 0));
      var lo = new THREE.Group(); lo.position.set(0, isFront ? -0.26 : -0.29, 0); up.add(lo);
      lo.add(cap(mDog, 0.04, 0.17, 0, -0.10, 0));                     // 前臂 / 小腿
      lo.add(ell(mDogCream, 0.048, 0.95, 0.55, 1.35, 0, -0.20, -0.02)); // 爪(奶白)
      return { up: up, lo: lo, front: isFront };
    }
    var DOG_LEGS = [
      makeLeg(-0.105, -0.22, true), makeLeg(0.105, -0.22, true),    // 前左 / 前右
      makeLeg(-0.14, 0.26, false), makeLeg(0.14, 0.26, false)      // 后左 / 后右
    ];
    /* 两套姿态:各枢轴 rotation.x。
       趴:前腿前伸贴地(上臂水平向前、前臂斜下到地)、后腿折叠(大腿前折、小腿后伸贴地)、低头、尾垂地
       站:四腿垂直、抬头、尾上翘 */
    var POSE_LIE = { neck: -0.45, tail: 0.75, fUp: 1.35, fLo: -0.75, hUp: 1.30, hLo: -2.00 };
    var POSE_STAND = { neck: 0.20, tail: -0.90 };
    function poseDog(k, ph, w) {
      neck.rotation.x = lerp(POSE_LIE.neck, POSE_STAND.neck, k);
      tail.rotation.x = lerp(POSE_LIE.tail, POSE_STAND.tail, k);
      DOG_LEGS.forEach(function (lg, i) {
        var swing = Math.sin(ph + ((i === 0 || i === 3) ? 0 : Math.PI));   // 对角步态 FL+HR 同相
        lg.up.rotation.x = lerp(lg.front ? POSE_LIE.fUp : POSE_LIE.hUp, 0, k) + swing * 0.45 * w;
        lg.lo.rotation.x = lerp(lg.front ? POSE_LIE.fLo : POSE_LIE.hLo, 0, k) - Math.max(0, -swing) * 0.6 * w;
      });
      torso.position.y = lerp(LIE_Y, STAND_Y, k) + Math.abs(Math.sin(ph)) * 0.012 * w;
    }
    /* 散步路线:居住穹顶一圈 → 穿感应门去中央枢纽串门 → 原路回来趴下。
     * 路点逐段验算过(避开沙发/床/工作台,经 -18.5,9.8 绕行);移动走
     * 共用碰撞 moveActor。宠物只走室内门——气闸外门不认它,它也不往
     * 那边去,火星地表只有穿宇航服的人和机器人能踏足。 */
    var DOG_WAY = [
      { x: -19.9, z: 15.5 },    // 床前空地(避开床铺障碍盘)
      { x: -16.8, z: 14.5 },    // 东南(穹顶心附近)
      { x: -18.3, z: 10.7 },     // 西南空地
      { x: -20.1, z: 10.9 },     // 沙发南侧
      { x: -16.3, z: 14.0 },    // 往门口
      { x: -13.0, z: 13.3 },     // 绕开工作台
      { x: -12.5, z: 8.7 },     // 门:居住侧(新廊口)
      { x: -8.67, z: 6.00 },   // 门:枢纽侧
      { x: 0, z: 3.5, pause: 4 },   // 枢纽南串门(在指挥官旁边闻一闻)
      { x: -8.67, z: 6.00 },   // 门:回程
      { x: -12.51, z: 8.66 },    // 门:居住侧
      { x: -13.0, z: 13.3 },     // 绕开工作台(回程)
      { x: -16.3, z: 14.0 },
      { x: HOME.x, z: HOME.z }  // 回趴位
    ];
    poseDog(0, 0, 0);
    creatures.dog = dog;
    creatures.dogHead = head;
    creatures.tail = tail;

    /* ---------- BOOPER 家政机器人(居住穹顶巡逻,端土豆)---------- */
    var mBodyW = MARS.matStd(null, { color: 0xf2f0eb, roughness: 0.30, metalness: 0.12, envMapIntensity: 0.95 });
    var mBodyG = MARS.matStd(null, { color: 0x9aa0a8, roughness: 0.38, metalness: 0.72, envMapIntensity: 0.9 });
    var mAcc2 = MARS.matStd(null, { color: 0xe07840, roughness: 0.48, metalness: 0.15 });
    var mFace = MARS.matStd(null, { color: 0x11181f, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.25 });
    var mEye = MARS.matBasic(null, { color: 0x74d0ee });
    var mBeacon2 = MARS.matBasic(null, { color: 0xff4433 });
    var mPotato = MARS.matStd(null, { color: 0xd8b06a, roughness: 0.95 });
    var mTray = MARS.matStd(MARS.tex && MARS.tex.wood ? MARS.tex.wood : null, { roughness: 0.6, metalness: 0.35 });

    var robot = new THREE.Group();
    robot.position.set(-21.0, F + 0.02, 10.7);   // = 巡逻首站(沙发东北);曾漏随居住穹顶再规划平移,出生点落在穹顶外
    robot.rotation.y = 1.9;                          // 初始朝南,别扭
    group.add(robot);
    creatures.robot = robot;

    (function buildRobot() {
      var mRubber = MARS.matStd(null, { color: 0x2e3236, roughness: 0.92, metalness: 0.05 });
      // 履带舱:胶囊形橡胶履带 + 带辐条的轮毂组(转角与位移同步,滚动可见)
      var robotWheels = [];
      [-0.23, 0.23].forEach(function (sx) {
        var pod = cap(mRubber, 0.105, 0.34, sx, 0.115, 0);
        pod.rotation.x = Math.PI / 2;
        robot.add(pod);
        [-0.17, 0.17].forEach(function (wz) {
          var wheelG = new THREE.Group();
          wheelG.position.set(sx + (sx > 0 ? 0.105 : -0.105), 0.115, wz);
          var hubGeo = new THREE.CylinderGeometry(0.082, 0.082, 0.05, 20);
          hubGeo.rotateZ(Math.PI / 2);
          var hubMesh = new THREE.Mesh(hubGeo, mBodyG);
          hubMesh.castShadow = true;
          wheelG.add(hubMesh);
          for (var sp = 0; sp < 3; sp++) {
            var spoke = new THREE.Mesh(MARS.sharedBox(), mRubber);
            spoke.scale.set(0.058, 0.148, 0.030);
            spoke.rotation.x = sp * Math.PI / 3;
            wheelG.add(spoke);
          }
          robot.add(wheelG);
          robotWheels.push(wheelG);
        });
      });
      creatures.robotWheels = robotWheels;
      // 流线车体:收腰圆柱 + 顶盖半球 + 橙色腰线环
      var chassis = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.315, 0.30, 28), mBodyW);
      chassis.position.y = 0.36;
      chassis.castShadow = true; chassis.receiveShadow = true;
      chassis.userData.station = 'robot';
      chassis.userData.label = '🤖 BOOPER · 家政机器人';
      robot.add(chassis);
      var domeTop = sph(mBodyW, 0.27, 0, 0.51, 0);
      domeTop.scale.set(1, 0.45, 1);
      robot.add(domeTop);
      var waist = new THREE.Mesh(new THREE.TorusGeometry(0.295, 0.018, 8, 32), mAcc2);
      waist.geometry.rotateX(Math.PI / 2);
      waist.position.y = 0.40;
      robot.add(waist);
      // 头(组):球壳 + 玻璃面罩 + 发光眼 + 天线信标
      var rHead = new THREE.Group();
      rHead.position.set(0, 0.60, 0);
      robot.add(rHead);
      rHead.add(cylV(mBodyG, 0.055, 0.065, 0.10, 0, -0.04, 0));
      var headShell = sph(mBodyW, 0.19, 0, 0.06, 0);
      headShell.scale.set(1.05, 0.84, 0.95);
      headShell.userData.station = 'robot';
      headShell.userData.label = '🤖 BOOPER · 家政机器人';
      rHead.add(headShell);
      var visor = sph(mFace, 0.168, 0, 0.065, 0.032);
      visor.scale.set(1.0, 0.62, 0.92);
      rHead.add(visor);
      var eyeL = sph(mEye, 0.028, -0.060, 0.075, 0.168);
      var eyeR = sph(mEye, 0.060, 0.075, 0.168);
      eyeL.castShadow = eyeR.castShadow = false;
      rHead.add(eyeL); rHead.add(eyeR);
      rHead.add(cylV(mBodyG, 0.008, 0.008, 0.15, 0.12, 0.26, -0.04));
      var beacon = sph(mBeacon2, 0.030, 0.12, 0.36, -0.04);
      beacon.castShadow = false;
      rHead.add(beacon);
      // 双臂托盘:斜臂圆柱 + 圆形托盘 + 土豆
      [-1, 1].forEach(function (s) {
        var armC = cylV(mBodyG, 0.026, 0.026, 0.30, s * 0.20, 0.44, 0.20);
        armC.rotation.x = -0.5;
        robot.add(armC);
      });
      var tray = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.035, 24), mTray);
      tray.position.set(0, 0.60, 0.38);
      tray.castShadow = true;
      tray.userData.station = 'robot';
      tray.userData.label = '🤖 BOOPER · 家政机器人(刚挖的土豆)';
      robot.add(tray);
      [[-0.12, 0.03], [0.10, -0.05]].forEach(function (p) {
        var po = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 2), mPotato);
        po.position.set(p[0], 0.665, 0.38 + p[1]);
        po.castShadow = true;
        robot.add(po);
      });
      creatures.robotHead = rHead;
      creatures.robotEyes = [eyeL, eyeR];
      creatures.robotBeacon = beacon;
    })();
    /* ---------- 指挥官(成年男人):中央枢纽全息台旁挥臂迎客 ---------- */
    var a3 = astronaut('wave', 0xd6a075, 0x17120e, 0x4a5666, 0x333a44, 'man');  // 【站长本人定制 2026-12-03】按站长自拍调:暖调肤色·纯黑短发·圆脸浓眉(见 astronaut 内 isCmd 分支)·深灰蓝制服(橙肩章)
    a3.position.set(2.3, F, 2.9);
    a3.rotation.y = Math.PI + 0.34;   // 模型面朝局部 -z,转体后面向南侧/访客
    group.add(a3);
    creatures.a3 = a3;

    /* ---------- ARIA 人形机器人助手(全息台旁讲解员)---------- */
    var mShell = MARS.matStd(null, { color: 0xf4f3ef, roughness: 0.27, metalness: 0.18, envMapIntensity: 1.0 });
    var mDark2 = MARS.matStd(null, { color: 0x2f363c, roughness: 0.38, metalness: 0.72, envMapIntensity: 0.9 });
    var mJoint = MARS.matStd(null, { color: 0x1d2226, roughness: 0.32, metalness: 0.82, envMapIntensity: 0.9 });
    var mCore = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.9 });

    var aria = new THREE.Group();
    aria.position.set(-1.9, F, -1.2);
    aria.rotation.y = 0.57;          // 面朝南侧访客方向,全息台就在身前
    group.add(aria);
    creatures.aria = aria;

    (function buildAria() {
      // 双腿:髋/膝双枢轴(步态摆腿 + 摆动期屈膝,不再是整腿钉死平移)
      // 几何与旧版逐件对位:大腿心 0.68 / 膝球 0.50 / 小腿心 0.30 / 足心 0.048
      var ariaLegs = [];
      [-0.13, 0.13].forEach(function (sx) {
        var hip = new THREE.Group(); hip.position.set(sx, 0.90, 0); aria.add(hip);
        hip.add(cap(mShell, 0.076, 0.22, 0, -0.22, 0));
        var knee = new THREE.Group(); knee.position.set(0, -0.40, 0); hip.add(knee);
        knee.add(sph(mJoint, 0.076, 0, 0, 0));
        knee.add(cap(mShell, 0.062, 0.24, 0, -0.20, 0));
        var foot = sph(mDark2, 0.088, 0, -0.452, 0.035);
        foot.scale.set(0.85, 0.52, 1.55);
        knee.add(foot);
        ariaLegs.push({ hip: hip, knee: knee });
      });
      creatures.ariaLegs = ariaLegs;
      var pelvisA = sph(mDark2, 0.17, 0, 0.92, 0);
      pelvisA.scale.set(1.16, 0.74, 0.86);
      aria.add(pelvisA);
      aria.add(cylV(mDark2, 0.125, 0.148, 0.17, 0, 1.05, 0));
      // 躯干:车削科技感轮廓(胸廓→收腰)+ 背部电池 + 胸口核心灯
      var torsoA = new THREE.Mesh(new THREE.LatheGeometry([
        new THREE.Vector2(0.02, 0.00),
        new THREE.Vector2(0.158, 0.015),
        new THREE.Vector2(0.186, 0.11),
        new THREE.Vector2(0.202, 0.21),
        new THREE.Vector2(0.178, 0.31),
        new THREE.Vector2(0.118, 0.375),
        new THREE.Vector2(0.05, 0.395)
      ], 32), mShell);
      torsoA.scale.set(1.0, 1.0, 0.80);
      torsoA.position.y = 1.10;
      torsoA.castShadow = true;
      aria.add(torsoA);
      var batt = cylV(mDark2, 0.095, 0.095, 0.27, 0, 1.30, -0.165);
      aria.add(batt);
      aria.add(box(mAccent, 0, 1.36, -0.265, 0.15, 0.045, 0.03));
      var coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.014, 8, 24), mJoint);
      coreRing.position.set(0, 1.315, 0.166);
      aria.add(coreRing);
      var core = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.018, 20), mCore);
      core.geometry.rotateX(Math.PI / 2);
      core.position.set(0, 1.315, 0.169);
      aria.add(core);
      creatures.ariaCore = core;
      // 双臂(肩枢轴):球形肩/肘关节 + 胶囊臂段 + 圆润手
      var armL = new THREE.Group(); armL.position.set(-0.265, 1.44, 0);
      var armR = new THREE.Group(); armR.position.set(0.265, 1.44, 0);
      [armL, armR].forEach(function (a) {
        aria.add(a);
        a.add(sph(mDark2, 0.086, 0, 0, 0));
        a.add(cap(mShell, 0.056, 0.19, 0, -0.165, 0));
        a.add(sph(mJoint, 0.061, 0, -0.325, 0));
        a.add(cap(mShell, 0.050, 0.17, 0, -0.465, 0.005));
        var hand = sph(mDark2, 0.056, 0, -0.625, 0.012);
        hand.scale.set(0.82, 1.2, 0.92);
        a.add(hand);
        /* 仿生手指:四指 + 拇指,讲解手势不再是一团圆球 */
        [[-0.032, 0.046], [-0.011, 0.054], [0.011, 0.050], [0.031, 0.040]].forEach(function (fg) {
          var fin = cap(mDark2, 0.0095, fg[1] - 0.019, fg[0], -0.625 - fg[1] / 2 - 0.016, 0.014);
          fin.rotation.x = 0.14;
          fin.castShadow = false;
          a.add(fin);
        });
        var thA = cap(mDark2, 0.011, 0.026, (a === armL ? 0.042 : -0.042), -0.60, 0.028);
        thA.rotation.z = a === armL ? -0.55 : 0.55;
        a.add(thA);
      });
      creatures.ariaArmL = armL;
      creatures.ariaArmR = armR;
      // 头(组):卵形头壳 + 仿生硅胶面盘(真眼球/鼻/唇/腮红)+ 波波头短发
      // —— 本轮"更像真人":摘掉玻璃面甲与发光点眼,换成有五官的人脸;
      // 天线信标与核心灯保留,仍是那位机器人讲解员 ARIA。
      var aHead = new THREE.Group();
      aHead.position.set(0, 1.54, 0);
      aria.add(aHead);
      aHead.add(cylV(mJoint, 0.048, 0.056, 0.09, 0, 0.0, 0));
      var aSkull = sph(mShell, 0.117, 0, 0.105, 0);
      aSkull.scale.set(0.92, 1.06, 0.98);
      aHead.add(aSkull);
      var mFaceSkin = new THREE.MeshPhysicalMaterial({
        color: 0xeccfb2, roughness: 0.42, metalness: 0.0, envMapIntensity: 0.55,
        sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xff9a7a),
        emissive: 0xd9a184, emissiveIntensity: 0.10,
        bumpMap: MARS.tex.skinDetail || null, bumpScale: 0.4
      });
      var facePlate = sph(mFaceSkin, 0.104, 0, 0.100, 0.052);
      facePlate.scale.set(0.86, 0.98, 0.62);
      aHead.add(facePlate);
      /* 眼睛做成组(眼白+虹膜+瞳孔+高光):眨眼动画 scale.y 压整组 */
      function ariaEye(sx) {
        var eg = new THREE.Group();
        eg.position.set(sx * 0.042, 0.120, 0.100);
        var w = sph(mEyeW, 0.0165, 0, 0, 0.004); w.scale.set(1, 1, 0.6); w.castShadow = false;
        eg.add(w);
        var ir = sph(MARS.matStd(null, { color: 0x4a3220, roughness: 0.15, envMapIntensity: 1.0 }), 0.0088, 0, 0, 0.013);
        ir.castShadow = false;
        eg.add(ir);
        var pu = sph(MARS.matStd(null, { color: 0x0a0a0a, roughness: 0.2 }), 0.0042, 0, 0, 0.0175);
        pu.castShadow = false;
        eg.add(pu);
        var gl = sph(mEyeW, 0.0026, 0.004, 0.005, 0.0195); gl.castShadow = false;
        eg.add(gl);
        aHead.add(eg);
        return eg;
      }
      var eL2 = ariaEye(-1), eR2 = ariaEye(1);
      var mHairA = new THREE.MeshStandardMaterial({
        map: MARS.tex.hairStrand || null, bumpMap: MARS.tex.hairStrand || null, bumpScale: 0.5,
        color: 0x3a2618, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.65
      });
      [-1, 1].forEach(function (s) {
        var browA = cap(mHairA, 0.0032, 0.020, s * 0.043, 0.152, 0.104);
        browA.rotation.z = Math.PI / 2; browA.castShadow = false;
        aHead.add(browA);
        var blushA = sph(new THREE.MeshStandardMaterial({
          color: 0xd97a5e, roughness: 0.7, transparent: true, opacity: 0.26,
          emissive: 0xb34a34, emissiveIntensity: 0.10, depthWrite: false
        }), 0.024, s * 0.058, 0.080, 0.092);
        blushA.scale.set(1.0, 0.7, 0.4); blushA.castShadow = false;
        aHead.add(blushA);
        /* 波波头侧发:贴着脸颊垂到下颌的发束 */
        var lock = cap(mHairA, 0.020, 0.085, s * 0.104, 0.015, 0.012);
        lock.rotation.z = s * 0.10;
        aHead.add(lock);
      });
      var noseA = sph(mFaceSkin, 0.011, 0, 0.088, 0.112);
      noseA.scale.set(0.8, 1.15, 0.9);
      aHead.add(noseA);
      var mLipA = MARS.matStd(null, { color: 0xb06a58, roughness: 0.4 });
      var lipUpA = sph(mLipA, 0.016, 0, 0.056, 0.106);
      lipUpA.scale.set(1.25, 0.30, 0.55); lipUpA.castShadow = false;
      aHead.add(lipUpA);
      var lipLoA = sph(mLipA, 0.014, 0, 0.045, 0.104);
      lipLoA.scale.set(1.02, 0.42, 0.6); lipLoA.castShadow = false;
      aHead.add(lipLoA);
      /* 波波头:发盖罩住头顶与后脑,发尾齐下颌(天线从发间穿出) */
      var hairA = new THREE.Mesh(
        new THREE.SphereGeometry(0.127, 28, 18, 0, Math.PI * 2, 0, 1.95), mHairA);
      hairA.position.set(0, 0.106, 0.010);
      hairA.rotation.x = 0.30;
      hairA.scale.set(0.99, 1.06, 1.03);
      hairA.castShadow = true;
      aHead.add(hairA);
      aHead.add(cylV(mDark2, 0.007, 0.007, 0.13, 0.086, 0.245, -0.02));
      var beacon2 = sph(mBeacon2, 0.026, 0.086, 0.325, -0.02);
      beacon2.castShadow = false;
      aHead.add(beacon2);
      creatures.ariaHead = aHead;
      creatures.ariaEyes = [eL2, eR2];
      creatures.ariaBeacon = beacon2;
    })();
    /* ---------- EVA 出舱宇航员(#1):全域外勤 ----------
     * 与舱内三人的便装形成对比:白色 EVA 硬式宇航服 + 金色面罩 +
     * PLSS 生命保障背包(双氧罐)+ 胸前控制单元 + 红色条纹(队长标识)。
     * 沿全域巡逻路线行走:主/备用发射场、ISRU、机智号展区、通信站、
     * 制氧站、水区、能源区(太阳能/储能/核电)、维修车间,最后经维护
     * 间气阀回舱(进主区先在维护间除尘脱服);到点停下检查/张望;
     * 面朝局部 -z(与真人模型同式)。 */
    var eva = new THREE.Group();
    group.add(eva);
    creatures.eva = eva;
    (function buildEva() {
      var mSuit = MARS.matStd(MARS.tex.suitQuilt || null, { color: 0xf4f2ec, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.5 });
      var mSuit2 = MARS.matStd(null, { color: 0xd8d5cc, roughness: 0.6, metalness: 0.05 });
      var mVisor = new THREE.MeshStandardMaterial({ color: 0xd88f2a, roughness: 0.12, metalness: 1.0, envMapIntensity: 1.3, emissive: 0x6a3a08, emissiveIntensity: 0.35 });
      var mStripe = MARS.matStd(null, { color: 0xd94b3a, roughness: 0.55 });
      var mPack = MARS.matStd(null, { color: 0xe8e6e0, roughness: 0.42, metalness: 0.25, envMapIntensity: 0.7 });
      var mTankE = MARS.matStd(null, { color: 0xb9c2cc, roughness: 0.28, metalness: 0.85, envMapIntensity: 0.9 });
      var mBoot = MARS.matStd(null, { color: 0x8a8578, roughness: 0.8 });
      var evaLegs = [], evaArms = {};
      // 躯干(硬式上躯干:锥形圆柱 + 肩部圆顶)+ 骨盆
      var chest = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.255, 0.60, 24), mSuit);
      chest.position.y = 1.05; chest.castShadow = true; eva.add(chest);
      var shDome = sph(mSuit, 0.232, 0, 1.345, 0);
      shDome.scale.set(1, 0.72, 0.9);
      eva.add(shDome);
      var pelv = sph(mSuit2, 0.20, 0, 0.70, 0);
      pelv.scale.set(0.92, 0.55, 0.72);
      eva.add(pelv);
      // 头盔:球壳 + 金色面罩曲面 + 侧灯
      var helm = new THREE.Group(); helm.position.set(0, 1.52, 0); eva.add(helm);
      helm.add(sph(mSuit, 0.158, 0, 0, 0));
      var visor = new THREE.Mesh(new THREE.SphereGeometry(0.142, 24, 16, -Math.PI / 3.2, Math.PI / 1.6, Math.PI / 3.4, Math.PI / 2.6), mVisor);
      visor.position.set(0, 0.005, -0.026); visor.castShadow = true;
      helm.add(visor);
      [-1, 1].forEach(function (s) {
        var pod = cylV(mSuit2, 0.045, 0.045, 0.11, s * 0.165, 0.0, 0);
        pod.rotation.z = Math.PI / 2;
        helm.add(pod);
      });
      var hLamp = sph(MARS.matBasic(null, { color: 0xcfe8ff }), 0.026, 0.125, 0.125, -0.095);
      hLamp.castShadow = false;
      helm.add(hLamp);
      // PLSS 背包:主箱 + 双氧罐(胶囊)+ 天线 + 状态灯
      var pack = new THREE.Group(); pack.position.set(0, 1.12, 0.30); eva.add(pack);
      var packMain = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.78, 0.24), mPack);
      packMain.castShadow = true;
      pack.add(packMain);
      pack.add(cap(mTankE, 0.082, 0.14, -0.11, 0.30, 0.02));
      pack.add(cap(mTankE, 0.082, 0.14, 0.11, 0.30, 0.02));
      var packBase = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.10, 0.20), mSuit2);
      packBase.position.y = -0.42;
      pack.add(packBase);
      var pLight = box(MARS.matBasic(null, { color: 0x6cff9e }), 0.105, 0.255, 0.125, 0.05, 0.05, 0.02);
      pack.add(pLight);
      pack.add(cylV(mSuit2, 0.009, 0.009, 0.5, -0.19, 0.60, 0));
      // 胸前控制单元 DCM
      var dcm = new THREE.Group(); dcm.position.set(0, 1.12, -0.245); dcm.rotation.x = 0.25; eva.add(dcm);
      var dcmBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.17, 0.07), mSuit2);
      dcmBody.castShadow = true;
      dcm.add(dcmBody);
      dcm.add(box(MARS.matBasic(null, { color: 0x9fe8ff }), -0.09, 0.005, -0.045, 0.08, 0.05, 0.012));
      dcm.add(box(MARS.matBasic(null, { color: 0xff5545 }), 0.038, 0.005, -0.045, 0.035, 0.035, 0.012));
      dcm.add(box(MARS.matBasic(null, { color: 0xffc23a }), 0.038, -0.06, -0.045, 0.035, 0.035, 0.012));
      // 手臂(肩 + 肘双枢轴):球肩 + 上臂 + 红环 + 前臂 + 手套
      [-1, 1].forEach(function (s) {
        var arm = new THREE.Group(); arm.position.set(s * 0.29, 1.30, 0); eva.add(arm);
        arm.add(sph(mSuit, 0.096, 0, 0, 0));
        arm.add(cap(mSuit, 0.076, 0.19, 0, -0.19, 0));
        arm.add(cap(mStripe, 0.079, 0.028, 0, -0.345, 0));
        var el = new THREE.Group(); el.position.set(0, -0.36, 0); arm.add(el);
        el.add(cap(mSuit, 0.066, 0.17, 0, -0.14, 0));
        el.add(sph(mSuit2, 0.071, 0, -0.305, 0));
        evaArms[s < 0 ? 'L' : 'R'] = { sh: arm, el: el };
        arm.rotation.x = 0.12;
        el.rotation.x = 0.18;
      });
      // 腿(髋 + 膝双枢轴):大腿 + 膝球 + 小腿 + 圆润月尘靴
      [-0.12, 0.12].forEach(function (ox) {
        var hip = new THREE.Group(); hip.position.set(ox, 0.72, 0); eva.add(hip);
        hip.add(cap(mSuit, 0.096, 0.21, 0, -0.19, 0));
        var knee = new THREE.Group(); knee.position.set(0, -0.395, 0); hip.add(knee);
        knee.add(sph(mSuit2, 0.094, 0, 0, 0));
        knee.add(cap(mSuit, 0.081, 0.19, 0, -0.15, 0));
        var boot = sph(mBoot, 0.092, 0, -0.29, -0.035);
        boot.scale.set(0.88, 0.58, 1.62);
        knee.add(boot);
        if (ox < 0) hip.add(box(mStripe, -0.085, -0.325, -0.088, 0.17, 0.05, 0.02));
        evaLegs.push({ hip: hip, knee: knee });
      });
      eva.userData.head = helm;
      eva.userData.legs = evaLegs;
      eva.userData.leftArm = evaArms.L;
      eva.userData.rightArm = evaArms.R;
      eva.userData.packLight = pLight;
      eva.position.set(-14, MARS.terrainHeight(-14, 30), 30);
    })();
    /* ---------- 餐厅机器人:厨师阿铁 + 送餐小跑 ----------
     * 餐厅穹顶 dine(-10.5,-19.5);dineW() 把 dining.js 的本地坐标换算成
     * 世界坐标(同一 GYAW 约定:局部 +z 朝门口/枢纽方向)。
     * 阿铁驻守后厨灶台前颠勺,定时转身向出餐台上菜;小跑端着餐罩
     * 在出餐台 ↔ 四张餐桌之间往返送餐(装餐/送达时餐罩显隐)。 */
    var DINE_G = Math.atan2(3.64, 6.77);
    function dineW(lx, lz) {
      return {
        x: -10.5 + lx * Math.cos(DINE_G) + lz * Math.sin(DINE_G),
        z: -19.5 - lx * Math.sin(DINE_G) + lz * Math.cos(DINE_G)
      };
    }
    var mSteelC = new THREE.MeshStandardMaterial({ color: 0xd6dbe2, roughness: 0.18, metalness: 0.95, envMapIntensity: 1.1 });
    var mApron = MARS.matStd(MARS.tex.fabric || null, { color: 0xf6f1e6, roughness: 0.92 });
    var mHat = MARS.matStd(MARS.tex.fabric || null, { color: 0xffffff, roughness: 0.9 });

    /* ----- 厨师机器人阿铁(面朝局部 +z 建模,驻守时转身朝灶台) ----- */
    var chef = new THREE.Group();
    var chefPos = dineW(-1.2, -5.55);
    chef.position.set(chefPos.x, F, chefPos.z);
    chef.rotation.y = DINE_G + Math.PI;   // 背对餐区,面朝后厨灶台
    group.add(chef);
    creatures.chef = chef;
    (function buildChef() {
      var skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.285, 0.13, 24), mBodyG);
      skirt.position.y = 0.065; skirt.castShadow = true;
      chef.add(skirt);
      // 裙边下的一对驱动轮(带辐条):转身时差速反转,轮动与转速同步
      var chefWheels = [];
      [-0.27, 0.27].forEach(function (wx) {
        var wg = new THREE.Group(); wg.position.set(wx, 0.07, 0);
        var wgeo = new THREE.CylinderGeometry(0.07, 0.07, 0.045, 18);
        wgeo.rotateZ(Math.PI / 2);
        var wm = new THREE.Mesh(wgeo, mJoint);
        wm.castShadow = true;
        wg.add(wm);
        for (var sp = 0; sp < 3; sp++) {
          var sk = new THREE.Mesh(MARS.sharedBox(), mBodyW);
          sk.scale.set(0.052, 0.118, 0.026);
          sk.rotation.x = sp * Math.PI / 3;
          wg.add(sk);
        }
        chef.add(wg);
        chefWheels.push({ g: wg, side: wx < 0 ? -1 : 1 });
      });
      creatures.chefWheels = chefWheels;
      var cTorso = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.245, 0.52, 24), mBodyW);
      cTorso.position.y = 0.39; cTorso.castShadow = true;
      chef.add(cTorso);
      var apronM = new THREE.Mesh(new THREE.CylinderGeometry(0.252, 0.262, 0.40, 20, 1, true, -0.72, 1.44), mApron);
      apronM.position.y = 0.37;
      chef.add(apronM);
      var cShoulders = sph(mBodyW, 0.21, 0, 0.645, 0);
      cShoulders.scale.set(1.15, 0.5, 0.85);
      chef.add(cShoulders);
      var scarf = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 20), mAcc2);
      scarf.geometry.rotateX(Math.PI / 2);
      scarf.position.y = 0.665;
      chef.add(scarf);
      function chefArm(side) {
        var a = new THREE.Group();
        a.position.set(side * 0.275, 0.615, 0);
        a.add(sph(mBodyW, 0.076, 0, 0, 0));
        a.add(cap(mBodyW, 0.051, 0.15, 0, -0.145, 0));
        a.add(sph(mBodyG, 0.052, 0, -0.295, 0));
        a.add(cap(mBodyG, 0.046, 0.13, 0, -0.41, 0));
        a.add(sph(mBodyG, 0.052, 0, -0.525, 0));
        chef.add(a);
        return a;
      }
      var cArmL = chefArm(-1), cArmR = chefArm(1);
      var spatula = box(mSteelC, -0.015, -0.56, 0.10, 0.03, 0.20, 0.03, false);
      spatula.rotation.x = 0.5;
      cArmR.add(spatula);
      var panH = box(mSteelC, -0.012, -0.54, 0.08, 0.025, 0.16, 0.025, false);
      panH.rotation.x = 0.4;
      cArmL.add(panH);
      var pan = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.035, 20), mBodyG);
      pan.position.set(0, -0.635, 0.16); pan.castShadow = true;
      cArmL.add(pan);
      creatures.chefArmL = cArmL;
      creatures.chefArmR = cArmR;
      var cHead = new THREE.Group();
      cHead.position.set(0, 0.70, 0);
      chef.add(cHead);
      cHead.add(cylV(mBodyG, 0.048, 0.056, 0.08, 0, 0.0, 0));
      var cSkull = sph(mBodyW, 0.156, 0, 0.105, 0);
      cSkull.scale.set(1.0, 0.92, 0.95);
      cHead.add(cSkull);
      var cVisor = sph(mFace, 0.140, 0, 0.108, 0.022);
      cVisor.scale.set(0.96, 0.60, 0.94);
      cHead.add(cVisor);
      var ceL = sph(mEye, 0.026, -0.055, 0.115, 0.132);
      var ceR = sph(mEye, 0.055, 0.115, 0.132);
      ceL.castShadow = ceR.castShadow = false;
      cHead.add(ceL); cHead.add(ceR);
      var hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.158, 0.158, 0.09, 20), mHat);
      hatBand.position.y = 0.265; hatBand.castShadow = true;
      cHead.add(hatBand);
      var hatTop = sph(mHat, 0.168, 0, 0.335, 0);
      hatTop.scale.set(1, 0.60, 1);
      cHead.add(hatTop);
      creatures.chefHead = cHead;
      creatures.chefEyes = [ceL, ceR];
    })();
    /* ----- 送餐机器人小跑(面朝局部 +z;托盘 + 餐罩) ----- */
    var server = new THREE.Group();
    var srvPos = dineW(0, -3.2);
    server.position.set(srvPos.x, F + 0.02, srvPos.z);
    server.rotation.y = DINE_G;
    group.add(server);
    creatures.server = server;
    (function buildServer() {
      // 底盘:中央基座 + 两侧大驱动轮(带辐条,转角与位移同步)
      var baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.23, 0.10, 24), mBodyG);
      baseDisc.position.y = 0.10; baseDisc.castShadow = true;
      server.add(baseDisc);
      var glowRing = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.016, 8, 28), mEye);
      glowRing.geometry.rotateX(Math.PI / 2);
      glowRing.position.y = 0.15;
      server.add(glowRing);
      var serverWheels = [];
      [-0.245, 0.245].forEach(function (wx) {
        var wg = new THREE.Group(); wg.position.set(wx, 0.105, 0);
        var wgeo = new THREE.CylinderGeometry(0.105, 0.105, 0.05, 20);
        wgeo.rotateZ(Math.PI / 2);
        var wm = new THREE.Mesh(wgeo, mJoint);
        wm.castShadow = true;
        wg.add(wm);
        var hubS = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.056, 12), mBodyG);
        hubS.geometry.rotateZ(Math.PI / 2);
        wg.add(hubS);
        for (var sp = 0; sp < 3; sp++) {
          var sk2 = new THREE.Mesh(MARS.sharedBox(), mBodyW);
          sk2.scale.set(0.058, 0.175, 0.032);
          sk2.rotation.x = sp * Math.PI / 3;
          wg.add(sk2);
        }
        server.add(wg);
        serverWheels.push(wg);
      });
      creatures.serverWheels = serverWheels;
      server.add(cylV(mBodyG, 0.10, 0.125, 0.36, 0, 0.27, 0));
      var sBody = sph(mBodyW, 0.245, 0, 0.60, 0);
      sBody.scale.set(1.06, 0.98, 0.86);
      server.add(sBody);
      var sBand = new THREE.Mesh(new THREE.CylinderGeometry(0.256, 0.256, 0.05, 24, 1, true), mAcc2);
      sBand.position.y = 0.70;
      server.add(sBand);
      var sScreen = box(mFace, -0.15, 0.53, 0.185, 0.30, 0.14, 0.02);
      server.add(sScreen);
      [-0.25, 0.25].forEach(function (sx) {
        server.add(cylV(mBodyG, 0.024, 0.024, 0.26, sx, 0.80, 0.05));
      });
      var trayS = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.03, 24), mSteelC);
      trayS.position.set(0, 0.945, 0.05);
      trayS.castShadow = true;
      server.add(trayS);
      var cloche = new THREE.Mesh(new THREE.SphereGeometry(0.20, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), mSteelC);
      cloche.position.set(0, 0.96, 0.05);
      cloche.castShadow = true;
      cloche.visible = false;
      server.add(cloche);
      creatures.serverCloche = cloche;
      var sHead = new THREE.Group();
      sHead.position.set(0, 1.02, 0);
      server.add(sHead);
      var sSkull = sph(mBodyW, 0.138, 0, 0.045, 0);
      sSkull.scale.set(1.06, 0.86, 1.0);
      sHead.add(sSkull);
      var sFace = sph(mFace, 0.122, 0, 0.048, 0.034);
      sFace.scale.set(0.98, 0.62, 0.94);
      sHead.add(sFace);
      var seL = sph(mEye, 0.022, -0.048, 0.055, 0.122);
      var seR = sph(mEye, 0.048, 0.055, 0.122);
      seL.castShadow = seR.castShadow = false;
      sHead.add(seL); sHead.add(seR);
      sHead.add(cylV(mBodyG, 0.007, 0.007, 0.12, 0.088, 0.175, -0.02));
      var sBeacon = sph(mBeacon2, 0.026, 0.088, 0.25, -0.02);
      sBeacon.castShadow = false;
      sHead.add(sBeacon);
      creatures.serverHead = sHead;
      creatures.serverEyes = [seL, seR];
      creatures.serverBeacon = sBeacon;
    })();
    /* ---------- 运动馆静态道具(低重力运动馆 gym(-29.8,-8.5))----------
     * 4 名运动员(攀岩手 / 蹦床女孩 / 投手 / 翼装飞人)已按用户
     * 要求移除;器械(攀岩墙 / 蹦床 / 球场 / 滑索,见 gym.js)与
     * 这里的篮球、滑索小车 + 吊带作为静态道具保留原位。
     * MARS.gymState 保留给 gym.js 读(蹦床下陷恒 0、计分恒 0)。 */
    MARS.gymState = { bounceK: 0, score: 0 };
    var ball = new THREE.Mesh(new THREE.SphereGeometry(0.121, 20, 14),
      MARS.matStd(null, { color: 0xd8702e, roughness: 0.72 }));
    ball.castShadow = true;
    ball.position.set(-26.95, F + 0.12, -7.85);
    group.add(ball);
    creatures.ball = ball;
    (function buildZiplineGear() {
      var trolley = box(mBodyG, 0, 0, 0, 0.30, 0.12, 0.18);
      trolley.position.set(-29.8, F + 3.42, -4.3);
      group.add(trolley);
      creatures.gymTrolley = trolley;
      var strap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1, 6), mBodyG);
      strap.position.set(-29.8, F + 2.92, -4.3);
      strap.scale.y = 0.9;
      strap.castShadow = true;
      group.add(strap);
      creatures.gymStrap = strap;
    })();

    /* ---------- 点击标签:居民全员 + ARIA ---------- */
    function tagAll(g, station, label) {
      g.traverse(function (o) {
        if (o.isMesh) { o.userData.station = station; o.userData.label = label; }
      });
    }
    tagAll(a1w, 'astro1', '👧 基地女孩 · 动画片铁粉');
    tagAll(a2, 'astro2', '👩 女队员 · 图书管理员');
    tagAll(a3, 'astro3', '👨‍🚀 指挥官 · 基地迎宾官');
    tagAll(aria, 'humanoid', '🤖 ARIA · 人形助手');
    tagAll(dog, 'dog', '🐕 火星狗 · 基地士气官');
    tagAll(eva, 'eva', '🧑‍🚀 EVA 出舱宇航员 · 全域巡逻外勤');
    tagAll(chef, 'chef', '👨‍🍳 厨师机器人 · 阿铁');
    tagAll(server, 'server', '🍽️ 送餐机器人 · 小跑');
    ball.userData.station = 'gym';
    ball.userData.label = '🏀 低重力篮球 · 运动馆';

    /* 实体间碰撞登记(utils.js hitObstacle 查 MARS.entityBodies):
       * 所有会走动的实体把自己的 position 引用 + 身体半径登记进来,
       * 移动求解时彼此都是障碍,不再穿身而过(狗穿过 ARIA 即此因)。
       * 半径与 BODY_R 同量级;女孩坐着时也在表里(别人绕开沙发上的她) */
    MARS.entityBodies = [
      { p: a1w.position, r: 0.24 },     // 基地女孩(小孩体型)
      { p: a2.position, r: 0.30 },      // 女队员
      { p: a3.position, r: 0.30 },      // 指挥官
      { p: aria.position, r: 0.30 },    // ARIA
      { p: eva.position, r: 0.32 },     // EVA(带 PLSS 背包)
      { p: dog.position, r: 0.30 },     // 火星狗
      { p: robot.position, r: 0.34 },   // BOOPER(履带底盘+托盘)
      { p: chef.position, r: 0.30 },    // 阿铁(裙边底盘 Ø0.57)
      { p: server.position, r: 0.30 }   // 小跑
    ];

    /* 实体第一视角附身的进/出状态修复(main.js 视角系统调用):
       * 进入:EVA 正在过气闸互锁顺序时拒绝接管(门序会被打断);
       * 退出:把各状态机放回"从当前位置续巡逻"。女队员严禁再把
       * 位置折算回书架弧参数——旧写法下一帧被弧线公式按 off 重算
       * position.set,人会从被开到的地方直接瞬移回图书穹顶;改置
       * returning,update 里排穿门队列从当前位置一步步走回弧上,
       * 到达时 off 与实际位置本来就一致,才恢复弧线巡逻。 */
    creatures.possessEnter = function (key) {
      if (key === 'eva' && creatures._ev && creatures._ev.lockStage >= 0) return false;
      return true;
    };
    creatures.possessExit = function (key) {
      if (key === 'a1' && creatures._g1) {
        /* 女孩:此前 possessExit 唯独漏了 a1,归队只能靠 update 里
         * 单帧的 exitKey 边沿在 gateA1 打开时被接住;现同步置
         * return(与 a2/阿铁同例),退出交接不再依赖边沿时序 */
        var G1x = creatures._g1;
        if (G1x.mode === 'drive' || G1x.mode === 'stand') G1x.mode = 'return';
        G1x.stuckT = 0;
      }
      if (key === 'a2' && creatures._w2) {
        var W2x = creatures._w2;
        W2x.returning = true; W2x.retQueue = null;
        W2x.wait = 0; W2x.moving = false;
        if (W2x.yaw === undefined) W2x.yaw = creatures.a2.rotation.y;
      }
      if (key === 'dog' && creatures._dg) {
        var DGx = creatures._dg;
        DGx.blocked = false;
        /* 只处理"退出时还在驾驶借用态"的情况:转散步/起身续巡逻;
           没开过、狗正按自己节奏躺卧散步的,退出不打扰它,更不硬置
           k=1 造成姿态瞬跳 */
        if (DGx.mode === 'pause') DGx.mode = DGx.k >= 0.99 ? 'walk' : 'rise';
      }
      if (key === 'eva' && creatures._ev) {
        creatures._ev.wait = Math.max(creatures._ev.wait, 1.0);
        creatures._ev.vel = 0;
      }
      if (key === 'robot' && creatures._rb) { creatures._rb.wait = 0.6; creatures._rb.vel = 0; }
      if (key === 'server' && creatures._sv) {
        creatures._sv.wait = 0.6; creatures._sv.vel = 0; creatures._sv.atKind = null;
      }
      if (key === 'a3' && creatures._cd) creatures._cd.moving = false;
      if (key === 'aria' && creatures._ar) creatures._ar.moving = false;
      if (key === 'chef' && creatures._cf) creatures._cf.returning = true;   // 阿铁:退出附身后自己开回灶台
    };

    /* #7 点狗互动:被点后兴奋摇尾 3.5s(尾速/幅度拉满 + 抬头) */
    creatures.petDog = function () {
      var DG = creatures._dg;
      if (DG) DG.wagT = 3.5;
      if (MARS.ui && MARS.ui.showTip) { /* 台词由 ui.js 统一播 */ }
    };

    /* ================= 帧更新 ================= */
    creatures.update = function (dt, t) {
      var dtc = Math.min(dt, 0.05);   // 切后台回来 dt 可能很大,钳住避免动画跳变
      /* ---- 实体第一视角「附身」接管(main.js 视角系统设置)----
       * MARS.possessKey = 被附身者 key(全员:a1/a2/a3/aria/eva/dog/
       * robot/chef/server),MARS.possessDrive = 玩家输入方向(世界
       * 系,模长 ≤1)。
       * 【2026-12-03 附身礼仪改版】附身期间运动权限完全归操控者:
       * 被附身者不再按自己的巡逻/值守状态机走动——有输入时由
       * possessStep/轮式分支按玩家方向驾驶(共用碰撞 moveActor:
       * 不穿墙/家具/关着的门/其他实体),没输入时原地静止待命
       * (各分支的 POSK 待命段:姿态收回站立、计时冻结)。松开
       * 按键不恢复巡逻;只有退出附身(Esc/按钮,POSK 清空)才交
       * 还:exitKey 在 POSK 变化的那一帧指出刚被交还的实体,各
       * 状态机据此清暂停、把路点对准最近一站,从当前位置一步
       * 步走回自己的路线(possessExit 同步置归队标志,绝不用参
       * 数公式重算位置,不瞬移)。 */
      var POSK = MARS.possessKey || null;
      var PDRV = MARS.possessDrive || { x: 0, z: 0 };
      var DRIVE_ON = Math.hypot(PDRV.x || 0, PDRV.z || 0) >= 0.08;
      function driving(key) { return POSK === key && DRIVE_ON; }
      /* 退出附身边沿:上一帧的被附身者与这一帧不同(退出或切换)
       * → exitKey 指出刚交还控制权的实体,只触发一帧 */
      var exitKey = null;
      if (creatures._posPrev && creatures._posPrev !== POSK) exitKey = creatures._posPrev;
      creatures._posPrev = POSK;
      function possessStep(st, group, bodyR, kind, flip, speed, stepLen) {
        var mx = PDRV.x || 0, mz = PDRV.z || 0;
        if (Math.hypot(mx, mz) < 0.08) { st.moving = false; return false; }
        var px = group.position.x, pz = group.position.z;
        MARS.moveActor(group.position, mx * speed * dtc, mz * speed * dtc,
          bodyR, { kind: kind });
        var md = Math.hypot(group.position.x - px, group.position.z - pz);
        var tYaw = flip ? Math.atan2(-mx, -mz) : Math.atan2(mx, mz);
        var dYaw = Math.atan2(Math.sin(tYaw - st.yaw), Math.cos(tYaw - st.yaw));
        st.yaw += dYaw * Math.min(1, dtc * 5);
        group.rotation.y = st.yaw;
        if (stepLen && md > 0.0001) st.phase += md * Math.PI / stepLen;
        st.moving = md > 0.0001;
        return st.moving;
      }
      /* ---- 视锥活动门(main.js 的 MARS.actorGate,4 Hz 判定)----
       * 视野外 / 超距的实体整段跳过:状态机不推进、姿态停在最后
       * 一帧,回到视野内从冻结处续行(巡逻位置不瞬移)。豁免:
       * 正被附身者(POSK)、气闸互锁中的 EVA(lockStage ≥ 0)。
       * 餐厅机器人(阿铁 / 小跑)用更严的门 gateDine:相机距餐饮
       * 穹顶圆心(-10.5,-19.5)20 m 内且穹顶在视野内才动,否则保持
       * 建模待机姿态(阿铁在灶台前、小跑在餐桌旁)。 */
      var GATE = MARS.actorGate || function () { return true; };
      if (!creatures._dineC) creatures._dineC = new THREE.Vector3(-10.5, F + 2, -19.5);
      var gateA1 = POSK === 'a1' || (creatures._g1 && creatures._g1.mode !== 'sit') ||
        GATE('a1', creatures.a1.position, 1.2, 80);   // 女孩起身/归队途中不冻结:必须走完坐回沙发
      var gateA2 = POSK === 'a2' || GATE('a2', creatures.a2.position, 1.2, 80);
      var gateShift = POSK === 'a3' || POSK === 'aria' ||
        GATE('a3', creatures.a3.position, 1.2, 80) || GATE('aria', creatures.aria.position, 1.2, 80);
      var gateDog = POSK === 'dog' || GATE('dog', creatures.dog.position, 1.0, 80);
      var gateEVA = POSK === 'eva' || (creatures._ev && creatures._ev.lockStage >= 0) ||
        GATE('eva', creatures.eva.position, 1.2, 80);
      var gateBot = POSK === 'robot' || GATE('robot', creatures.robot.position, 1.2, 80);
      var gateDine = POSK === 'chef' || POSK === 'server' ||
        (creatures._cf && creatures._cf.returning) ||
        GATE('dining', creatures._dineC, 9, 20);   // 阿铁归队途中不冻结:必须开回灶台

      if (gateA1) {
      /* ---- 1号 女孩:沙发看电视 ⇄ 被附身驾驶 ----
       * 状态机 sit(坐沙发) → tostand(起身) → drive(驾驶) ⇄ stand
       * (附身待命:原地静止) → return(退出附身后自己走回站位) →
       * tosit(坐回) → sit。附身期间绝不自己走动(新附身礼仪);
       * 坐姿动画只在 sit 跑,站立步态只在 drive/return 跑 */
      var G1 = creatures._g1;
      if (!G1) G1 = creatures._g1 = { mode: 'sit', yaw: A1_SEAT.yaw, phase: 0, amp: 0, moving: false, tt: 0 };
      function g1WalkPose() {
        G1.amp += ((G1.moving ? 1 : 0) - G1.amp) * Math.min(1, dtc * 7);
        var amp = G1.amp;
        a1w.position.y = F + Math.abs(Math.sin(G1.phase)) * 0.016 * amp;
        A1SU.legs[0].rotation.x = Math.sin(G1.phase) * 0.40 * amp;
        A1SU.legs[1].rotation.x = Math.sin(G1.phase + Math.PI) * 0.40 * amp;
        if (A1SU.knees) {
          A1SU.knees[0].rotation.x = -Math.pow(Math.max(0, Math.cos(G1.phase)), 1.4) * 0.55 * amp;
          A1SU.knees[1].rotation.x = -Math.pow(Math.max(0, Math.cos(G1.phase + Math.PI)), 1.4) * 0.55 * amp;
        }
        A1SU.leftArm.rotation.x = 0.08 + Math.sin(G1.phase + Math.PI) * 0.22 * amp;
        A1SU.rightArm.rotation.x = 0.08 + Math.sin(G1.phase) * 0.22 * amp;
        A1SU.head.rotation.x *= 0.9; A1SU.head.rotation.y *= 0.9;
      }
      function g1Crouch(bend) {   // 起身/坐下过渡:屈髋屈膝(站立模型)
        A1SU.legs[0].rotation.x = 1.05 * bend; A1SU.legs[1].rotation.x = 1.05 * bend;
        if (A1SU.knees) { A1SU.knees[0].rotation.x = -1.45 * bend; A1SU.knees[1].rotation.x = -1.45 * bend; }
        A1SU.leftArm.rotation.x = 0.08 + 0.30 * bend; A1SU.rightArm.rotation.x = 0.08 + 0.30 * bend;
      }
      if (exitKey === 'a1' && (G1.mode === 'drive' || G1.mode === 'stand')) G1.mode = 'return';
      if (driving('a1')) {
        if (G1.mode === 'sit') {           // 起身:切站立模型,滑到站位
          a1.visible = false; a1s.visible = true;
          a1w.userData.head = A1SU.head;
          G1.mode = 'tostand'; G1.tt = 0;
        } else if (G1.mode === 'tosit') {  // 坐下途中反悔:倒放回站立
          G1.mode = 'tostand'; G1.tt = 1 - G1.tt;
        } else if (G1.mode === 'stand' || G1.mode === 'return') {
          G1.mode = 'drive';
        }
      }
      if (G1.mode === 'sit') {
        /* 晃腿(1.19m 小孩坐 0.6m 高沙发脚够不到地)+ 头随电视 + 每 6s 举遥控器换台 */
        var U1 = A1U;
        U1.head.rotation.y = Math.sin(t * 0.7) * 0.12;
        U1.head.rotation.x = Math.sin(t * 0.4) * 0.04;
        var kick = Math.sin(t * 2.6);
        U1.legs[0].rotation.x = kick * 0.32;
        U1.legs[1].rotation.x = Math.sin(t * 2.6 + 0.55) * 0.32;
        var cycle = t % 6;
        var lift = cycle > 4.6 ? Math.sin((cycle - 4.6) / 1.4 * Math.PI) : 0;
        U1.rightArm.rotation.x = lift * 0.8;              // 朝电视方向举遥控(前方 -z)
        U1.rightArm.rotation.z = lift * 0.25;
        U1.leftArm.rotation.x = 0.55 + kick * 0.06;        // 搭在膝上的左手随腿微动
        G1.moving = false;
      } else if (G1.mode === 'tostand') {
        G1.tt += dtc / 0.45;
        var k1 = Math.min(1, G1.tt);
        a1w.position.set(
          A1_SEAT.x + (A1_STAND.x - A1_SEAT.x) * k1,
          A1_SEAT.y + (F - A1_SEAT.y) * k1,
          A1_SEAT.z + (A1_STAND.z - A1_SEAT.z) * k1);
        g1Crouch(1 - k1);
        G1.moving = false;
        if (k1 >= 1) {
          A1SU.legs[0].rotation.x = 0; A1SU.legs[1].rotation.x = 0;
          if (A1SU.knees) { A1SU.knees[0].rotation.x = 0; A1SU.knees[1].rotation.x = 0; }
          G1.mode = driving('a1') ? 'drive' : (POSK === 'a1' ? 'stand' : 'return');
        }
      } else if (G1.mode === 'drive') {
        if (POSK === 'a1' && !DRIVE_ON) G1.mode = 'stand';   // 松开按键:原地待命,不自走
        else {
          possessStep(G1, a1w, MARS.BODY_R.person, 'person', true, 1.35, 0.50);
          g1WalkPose();
        }
        if (G1.mode === 'stand') { G1.moving = false; g1WalkPose(); }
      } else if (G1.mode === 'stand') {
        G1.moving = false;
        g1WalkPose();   // amp 衰减,步态收回站立
      } else if (G1.mode === 'return') {
        if (POSK === 'a1') { G1.mode = 'stand'; G1.moving = false; g1WalkPose(); }   // 归队途中被重新附身:立即停下听令
        else if (shiftWalk(G1, a1w, A1_STAND.x, A1_STAND.z, 0.95, MARS.BODY_R.person, 'person', true)) {
          G1.mode = 'tosit'; G1.tt = 0; G1.moving = false; G1.stuckT = 0;
        }
        if (G1.mode === 'return') {
          /* 防卡死看门狗(修「退出女孩视角后卡住」):归队被家具/
           * 宠物/机器人彻底堵住、shiftWalk 连续 3s 无实际位移时,
           * 若离站位已 <2.4m 就直接进 tosit(坐下插值无碰撞、距离
           * 短),保证状态机必然收敛回 sit,不再原地踏步到天荒地
           * 老;离得远则清零重试(长途归队经门洞的短暂受阻不误判) */
          if (G1.moving) G1.stuckT = 0; else G1.stuckT = (G1.stuckT || 0) + dtc;
          if (G1.stuckT > 3) {
            if (Math.hypot(A1_STAND.x - a1w.position.x, A1_STAND.z - a1w.position.z) < 2.4) {
              G1.mode = 'tosit'; G1.tt = 0; G1.moving = false; G1.stuckT = 0;
            } else G1.stuckT = 0;
          }
          if (G1.mode === 'return') g1WalkPose();
        }
      } else if (G1.mode === 'tosit') {
        G1.tt += dtc / 0.45;
        var k2 = Math.min(1, G1.tt);
        a1w.position.set(
          A1_STAND.x + (A1_SEAT.x - A1_STAND.x) * k2,
          F + (A1_SEAT.y - F) * k2,
          A1_STAND.z + (A1_SEAT.z - A1_STAND.z) * k2);
        var dy2 = Math.atan2(Math.sin(A1_SEAT.yaw - G1.yaw), Math.cos(A1_SEAT.yaw - G1.yaw));
        G1.yaw += dy2 * Math.min(1, dtc * 6);
        a1w.rotation.y = G1.yaw;
        g1Crouch(k2);
        G1.moving = false;
        if (k2 >= 1) {
          a1s.visible = false; a1.visible = true;
          a1w.userData.head = A1U.head;
          a1w.position.set(A1_SEAT.x, A1_SEAT.y, A1_SEAT.z);
          a1w.rotation.y = A1_SEAT.yaw;
          G1.yaw = A1_SEAT.yaw;
          G1.mode = 'sit';
        }
      }

      }

      if (gateA2) {
      /* ---- 2号 女队员:沿书架弧(切向 ±0.55m)踱步,停下看书翻页,再走回去 ---- */
      var U2 = creatures.a2.userData, W2 = creatures._w2;
      if (!W2) W2 = creatures._w2 = { off: 0, dir: 1, wait: 2.5, phase: 0, amp: 0, moving: false, returning: false, retQueue: null, retOff: 0 };
      if (W2.yaw === undefined) W2.yaw = creatures.a2.rotation.y;
      /* 退出附身才归队:只置 returning,绝不在这里动 off 或
         position——归队靠走,不靠重算(附身期间松开按键不归队) */
      if (exitKey === 'a2' && !W2.returning) { W2.returning = true; W2.retQueue = null; W2.wait = 0; }
      /* 安全网:人只要不在弧上(偏离当前弧点 >0.4m),弧线公式就无权
         写她的位置,一律先走 returning 归队分支把人走回去 */
      if (POSK !== 'a2' && !W2.returning) {
        var _arcA0 = libA + W2.off;
        var _arcDx = creatures.a2.position.x - (25 + Math.cos(_arcA0) * 5.0);
        var _arcDz = creatures.a2.position.z - (10 + Math.sin(_arcA0) * 5.0);
        if (_arcDx * _arcDx + _arcDz * _arcDz > 0.16) { W2.returning = true; W2.retQueue = null; W2.wait = 0; }
      }
      if (POSK === 'a2') {
        /* 附身中:驾驶或原地待命,巡逻/归队一律冻结 */
        W2.returning = false; W2.retQueue = null;
        if (driving('a2')) {
          var p2m = possessStep(W2, creatures.a2, MARS.BODY_R.person, 'person', true, 1.7, 0.60);
          W2.amp += ((p2m ? 1 : 0) - W2.amp) * Math.min(1, dtc * 7);
          creatures.a2.position.y = F + Math.abs(Math.sin(W2.phase)) * 0.018 * W2.amp;
          U2.legs[0].rotation.x = Math.sin(W2.phase) * 0.38 * W2.amp;
          U2.legs[1].rotation.x = Math.sin(W2.phase + Math.PI) * 0.38 * W2.amp;
          U2.head.rotation.x *= 0.9; U2.head.rotation.y *= 0.9;
          U2.rightArm.rotation.x = 0.35 + Math.sin(W2.phase) * 0.20 * W2.amp;
          U2.leftArm.rotation.x = 0.35 + Math.sin(W2.phase + Math.PI) * 0.20 * W2.amp;   // 修复顺拐:臂与同侧腿反相
        } else {
          /* 附身待命:原地静止,端着书站着,步态幅收回 */
          W2.moving = false;
          W2.amp += (0 - W2.amp) * Math.min(1, dtc * 7);
          creatures.a2.position.y = F + Math.abs(Math.sin(W2.phase)) * 0.018 * W2.amp;
          U2.legs[0].rotation.x = Math.sin(W2.phase) * 0.38 * W2.amp;
          U2.legs[1].rotation.x = Math.sin(W2.phase + Math.PI) * 0.38 * W2.amp;
          U2.head.rotation.x *= 0.9; U2.head.rotation.y *= 0.9;
          U2.rightArm.rotation.x = 0.85; U2.leftArm.rotation.x = 0.85;
          if (U2.book) U2.book.rotation.z = Math.sin(t * 1.6) * 0.04;
        }
      } else if (W2.returning) {
        /* 归队步行:从当前位置寻路回书架弧——按所在区域先排穿门
           队列(与巡逻路线共用同一组门点),最后一段走向弧上离她
           最近的点;全程 shiftWalk 共用碰撞推进,脚步落地才算数。
           走到弧上时 off 才被设为 retOff:此刻 position 与该弧点
           相距 <0.14m(shiftWalk 到点阈值),是"对齐"不是"瞬移" */
        if (!W2.retQueue) {
          var _angR = Math.atan2(creatures.a2.position.z - 10, creatures.a2.position.x - 25);
          var _dAngR = Math.atan2(Math.sin(_angR - libA), Math.cos(_angR - libA));
          W2.retOff = MARS.clamp(_dAngR, -0.11, 0.11);
          var _rtx = 25 + Math.cos(libA + W2.retOff) * 5.0;
          var _rtz = 10 + Math.sin(libA + W2.retOff) * 5.0;
          var _rq = [], _rpx = creatures.a2.position.x;
          if (_rpx < -12) { _rq.push({ x: -12.51, z: 8.66 }, { x: -8.67, z: 6.00 }, { x: 10.55, z: 4.05 }, { x: 18.35, z: 6.65 }); }
          else if (_rpx < 10) { _rq.push({ x: 10.55, z: 4.05 }, { x: 18.35, z: 6.65 }); }
          else if (_rpx < 17.5) { _rq.push({ x: 18.35, z: 6.65 }); }
          _rq.push({ x: _rtx, z: _rtz });
          W2.retQueue = _rq;
        }
        var _rqp = W2.retQueue[0];
        if (!_rqp || shiftWalk(W2, creatures.a2, _rqp.x, _rqp.z, 0.85, MARS.BODY_R.person, 'person', true)) {
          W2.retQueue.shift(); W2.retStuck = 0;
          if (!W2.retQueue.length) {
            W2.returning = false; W2.retQueue = null;
            W2.off = W2.retOff; W2.wait = 1.2; W2.moving = false;
          }
        }
        /* 防卡死看门狗:某个队列点被家具/实体堵死、连续 4s 无实际
         * 位移时跳过该点;若是最后一个弧点且人已在 1.2m 内,按当
         * 前实际角度收尾(off 对齐实际位置,不瞬移),状态机必然
         * 退出 returning,不无限期卡在归队里 */
        if (W2.retQueue && W2.retQueue.length) {
          if (W2.moving) W2.retStuck = 0; else W2.retStuck = (W2.retStuck || 0) + dtc;
          if (W2.retStuck > 4) {
            W2.retStuck = 0;
            var _rqh = W2.retQueue[0];
            if (W2.retQueue.length === 1 && _rqh &&
              Math.hypot(_rqh.x - creatures.a2.position.x, _rqh.z - creatures.a2.position.z) < 1.2) {
              var _angF = Math.atan2(creatures.a2.position.z - 10, creatures.a2.position.x - 25);
              W2.retOff = MARS.clamp(Math.atan2(Math.sin(_angF - libA), Math.cos(_angF - libA)), -0.11, 0.11);
              W2.retQueue = null; W2.returning = false;
              W2.off = W2.retOff; W2.wait = 1.2; W2.moving = false;
            } else if (W2.retQueue.length > 1) {
              W2.retQueue.shift();
            }
          }
        }
        W2.amp += ((W2.moving ? 1 : 0) - W2.amp) * Math.min(1, dtc * 7);
        creatures.a2.position.y = F + Math.abs(Math.sin(W2.phase)) * 0.018 * W2.amp;
        U2.legs[0].rotation.x = Math.sin(W2.phase) * 0.38 * W2.amp;
        U2.legs[1].rotation.x = Math.sin(W2.phase + Math.PI) * 0.38 * W2.amp;
        U2.head.rotation.x *= 0.9; U2.head.rotation.y *= 0.9;
        U2.rightArm.rotation.x = 0.35 + Math.sin(W2.phase) * 0.20 * W2.amp;
        U2.leftArm.rotation.x = 0.35 + Math.sin(W2.phase + Math.PI) * 0.20 * W2.amp;   // 修复顺拐:臂与同侧腿反相
      } else if (W2.wait > 0) {
        W2.wait -= dtc; W2.moving = false;
      } else {
        W2.moving = true;
        W2.off += W2.dir * 0.30 * dtc / 5.0;             // 0.30 m/s,弧半径 5.0 → 角速度
        if (Math.abs(W2.off) >= 0.11) {                  // 到端点:停 4.5~7.5s 看书再折返
          W2.off = W2.dir * 0.11; W2.dir *= -1; W2.wait = 4.5 + Math.random() * 3;
        }
      }
      if (POSK !== 'a2' && !W2.returning) {
      W2.amp += ((W2.moving ? 1 : 0) - W2.amp) * Math.min(1, dtc * 7);   // 走路幅度平滑启停
      if (W2.moving) W2.phase += dtc * 6.5;
      var libAng = libA + W2.off;
      creatures.a2.position.set(25 + Math.cos(libAng) * 5.0,
        F + Math.abs(Math.sin(W2.phase)) * 0.018 * W2.amp, 10 + Math.sin(libAng) * 5.0);
      creatures.a2.rotation.y = Math.atan2(-Math.cos(libAng), -Math.sin(libAng));
      U2.legs[0].rotation.x = Math.sin(W2.phase) * 0.38 * W2.amp;
      U2.legs[1].rotation.x = Math.sin(W2.phase + Math.PI) * 0.38 * W2.amp;
      U2.head.rotation.x = 0.22 * (1 - W2.amp);          // 停下看书低头,走路抬头
      U2.head.rotation.y = Math.sin(t * 0.35 + 2) * 0.14 * (1 - W2.amp) + Math.sin(t * 0.9) * 0.08 * W2.amp;
      var pg = t % 5, pageK = (!W2.moving && pg < 1.3) ? Math.sin(pg / 1.3 * Math.PI) : 0;
      U2.rightArm.rotation.x = 0.85 - pageK * 0.5;       // 停下时每 5s 抬右手翻一页
      U2.rightArm.rotation.z = -pageK * 0.6;
      U2.leftArm.rotation.x = 0.85 + Math.sin(t * 1.3) * 0.02;
      if (U2.book) U2.book.rotation.z = Math.sin(t * 1.6) * 0.04 - pageK * 0.18;
      }

      }

      if (gateShift) {
      /* ---- 换班系统:指挥官 ⇄ ARIA 轮换值守全息台 ----
       * 值班岗 = 迎宾位 (2.3,2.9),每班 60s。在岗者表演本职:
       * 指挥官挥手迎客 / ARIA 扫视讲解;离岗者各忙各的:ARIA 跨穹顶
       * 巡逻(原有路线),指挥官去居住穹顶串门、地球树旁休息。
       * 换班流程:在岗者先退到让位点 (0.2,5.2),接班者穿门回岗,
       * 到岗即完成交接(提示条播报)。移动全走共用碰撞 moveActor,
       * 回岗路线经门点排队(doorQueue),不会直穿穹顶壁/家具。 */
      var SH = creatures._sh;
      if (!SH) SH = creatures._sh = { duty: 'cmd', timer: 60, swapping: false };
      var POST = { x: 2.3, z: 2.9 };
      var ASIDE = { x: 0.2, z: 5.2 };
      var U3 = creatures.a3.userData;
      var ah = creatures.ariaHead;
      var CD = creatures._cd;
      if (!CD) CD = creatures._cd = { mode: 'duty', i: 0, wait: 0, yaw: Math.PI + 0.34, phase: 0, moving: false, queue: [], waveT: 0, waveDur: 3.2, armCam: false, armEnt: false };
      var AR = creatures._ar;
      if (!AR) AR = creatures._ar = { i: 0, wait: 2.0, yaw: 0.57, phase: 0, moving: false, mode: 'patrol', queue: [] };
      var CMD_WAY = [
        { x: 0, z: 3.5, pause: 2.5 },       // 枢纽南小站
        { x: -8.67, z: 6.00, pause: 0 },   // 门:枢纽 → 居住
        { x: -12.51, z: 8.66, pause: 0 },    // 门:居住侧
        { x: -13.0, z: 13.3, pause: 0 },     // 绕开工作台
        { x: -16.3, z: 14.0, pause: 4.0 },  // 看 BOOPER 和火星狗干活
        { x: -13.0, z: 13.3, pause: 0 },
        { x: -12.51, z: 8.66, pause: 0 },
        { x: -8.67, z: 6.00, pause: 0 },
        { x: -6.0, z: -2.6, pause: 4.0 },   // 地球树旁歇脚
        { x: -2.0, z: 2.6, pause: 0 }
      ];
      var ARIA_WAY = [
        { x: -1.9, z: -1.2, pause: 6.0 },   // 讲解位:全息台后(出发点,停留最久)
        { x: 2.4, z: -2.4, pause: 3.0 },    // 全息台东南
        { x: 3.4, z: 0.6, pause: 3.0 },     // 东侧
        { x: 8.2, z: 0.9, pause: 0 },       // 往东门(避开东南环凳)
        { x: 10.55, z: 4.05, pause: 0 },    // 门:枢纽 → 图书
        { x: 18.35, z: 6.65, pause: 0 },    // 门:图书侧
        { x: 22.8, z: 8.6, pause: 4.0 },    // 图书穹顶巡视
        { x: 18.35, z: 6.65, pause: 0 },    // 门:回程
        { x: 10.55, z: 4.05, pause: 0 },    // 门:枢纽侧
        { x: 0.0, z: 3.5, pause: 3.5 },     // 南侧(全息台南)
        { x: -8.67, z: 6.00, pause: 0 },   // 门:枢纽 → 居住
        { x: -12.51, z: 8.66, pause: 0 },    // 门:居住侧
        { x: -13.0, z: 13.3, pause: 0 },     // 绕开工作台
        { x: -16.3, z: 14.0, pause: 4.0 },  // 居住穹顶(看 BOOPER/火星狗)
        { x: -13.0, z: 13.3, pause: 0 },     // 绕开工作台(回程)
        { x: -12.51, z: 8.66, pause: 0 },    // 门:回程
        { x: -8.67, z: 6.00, pause: 0 },   // 门:枢纽侧
        { x: -7.6, z: 5.2, pause: 0 },      // 沿北墙回(避开西北环凳)
        { x: -2.6, z: 2.2, pause: 3.0 },    // 西南
        { x: -3.3, z: -0.7, pause: 3.0 }    // 西侧(地球树旁)
      ];

      /* 通用步行:朝 (tx,tz) 迈一步,到点返回 true。
       * flip=true 表示模型面朝局部 -z(真人),false 为 +z(ARIA)。
       * 步相由「实际位移」推进(一步长:真人 0.60m / ARIA 0.52m):
       * 脚步与地面严格同步,被门/家具挡住时步相自动停住,不滑步。 */
      function shiftWalk(st, group, tx, tz, speed, bodyR, kind, flip) {
        var dx = tx - group.position.x, dz = tz - group.position.z;
        var dist = Math.hypot(dx, dz);
        if (dist < 0.14) { st.moving = false; return true; }
        st.moving = true;
        var step = Math.min(dist, speed * dtc);
        var px = group.position.x, pz = group.position.z;
        MARS.moveActor(group.position, dx / dist * step, dz / dist * step,
          bodyR, { kind: kind });
        var tYaw = flip ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
        var dYaw = Math.atan2(Math.sin(tYaw - st.yaw), Math.cos(tYaw - st.yaw));
        st.yaw += dYaw * Math.min(1, dtc * 5);
        group.rotation.y = st.yaw;
        var md = Math.hypot(group.position.x - px, group.position.z - pz);
        if (md > 0.0001) st.phase += md * Math.PI / (kind === 'person' ? 0.60 : 0.52);
        return false;
      }
      /* 步态摆腿:髋摆幅 hipA + 摆动期屈膝 kneeA(脚离地时才弯),
       * s=+1 模型面朝 -z(真人/EVA),s=-1 面朝 +z(ARIA) */
      function gaitLegs(legs, knees, phase, hipA, kneeA, s) {
        for (var li = 0; li < 2; li++) {
          var lp = phase + li * Math.PI;
          if (legs[li]) legs[li].rotation.x = s * Math.sin(lp) * hipA;
          var kn = knees && knees[li];
          if (kn) kn.rotation.x = -s * Math.pow(Math.max(0, Math.cos(lp)), 1.4) * kneeA;
        }
      }
      /* 从侧穹顶回枢纽的穿门队列(门坐标与巡逻路线共用同一组) */
      function doorQueue(x, post) {
        if (x > 12) return [{ x: 18.35, z: 6.65 }, { x: 10.55, z: 4.05 }, post];
        if (x < -12) return [{ x: -12.51, z: 8.66 }, { x: -8.67, z: 6.00 }, post];
        return [post];
      }
      function queueStep(st, group, speed, bodyR, kind, flip) {
        if (!st.queue || !st.queue.length) return true;
        var q = st.queue[0];
        if (shiftWalk(st, group, q.x, q.z, speed, bodyR, kind, flip)) {
          st.queue.shift();
          return st.queue.length === 0;
        }
        return false;
      }
      function faceYaw(st, group, tx, tz, flip, rate) {
        var dx = tx - group.position.x, dz = tz - group.position.z;
        var tYaw = flip ? Math.atan2(-dx, -dz) : Math.atan2(dx, dz);
        var dYaw = Math.atan2(Math.sin(tYaw - st.yaw), Math.cos(tYaw - st.yaw));
        st.yaw += dYaw * Math.min(1, dtc * (rate || 3));
        group.rotation.y = st.yaw;
      }

      /* ---------- 指挥官动画 ---------- */
      function cmdDutyAnim() {   // 在岗:平时正常站姿值守;迎宾触发时才挥一次手(触发逻辑在状态机前)
        var a3h = U3.head;
        a3h.rotation.y = Math.sin(t * 0.5 + 0.7) * 0.10;
        /* 挥手包络:waveT>0 的 3.2s 内起手(0.18)→挥动→落手(0.22),其余时间 wEnv=0 站姿 */
        var wEnv = 0, wProg = 0;
        if (CD.waveT > 0) {
          wProg = 1 - CD.waveT / CD.waveDur;
          wEnv = Math.max(0, Math.min(1, wProg / 0.18) * Math.min(1, (1 - wProg) / 0.22));
        }
        U3.rightArm.rotation.z = (1 - wEnv) * -0.12 + wEnv * (2.42 + Math.sin(t * 7.2) * 0.25);
        U3.rightArm.rotation.x = (1 - wEnv) * 0.05 + wEnv * 0.15;
        U3.leftArm.rotation.z = 0.10;
        U3.leftArm.rotation.x = (1 - wEnv) * (0.35 + Math.sin(t * 1.1) * 0.04) + wEnv * 0.05;
        creatures.a3.position.y = F + Math.sin(t * 1.5) * 0.008;
        creatures.a3.rotation.z = Math.sin(t * 0.9) * 0.025;
        var nod = wEnv * Math.sin(Math.min(1, wProg) * Math.PI) ;   // 挥手中段点一次头
        a3h.rotation.x = Math.sin(t * 0.8) * 0.03 + nod * 0.08;
        U3.legs[0].rotation.x *= 0.85; U3.legs[1].rotation.x *= 0.85;
        if (U3.knees) { U3.knees[0].rotation.x *= 0.85; U3.knees[1].rotation.x *= 0.85; }
        creatures.a3.rotation.z *= 0.85;
      }
      function cmdIdleAnim() {   // 休息:双臂放下,张望
        creatures.a3.rotation.z = 0;
        creatures.a3.position.y = F;
        U3.head.rotation.y = Math.sin(t * 0.4 + 2) * 0.30;
        U3.head.rotation.x = Math.sin(t * 0.7) * 0.04;
        U3.rightArm.rotation.z += (-0.12 - U3.rightArm.rotation.z) * Math.min(1, dtc * 6);
        U3.rightArm.rotation.x = 0.10 + Math.sin(t * 1.1) * 0.03;
        U3.leftArm.rotation.z = 0.10;
        U3.leftArm.rotation.x = 0.10 + Math.sin(t * 1.1 + 1) * 0.03;
        U3.legs[0].rotation.x *= 0.85; U3.legs[1].rotation.x *= 0.85;
        if (U3.knees) { U3.knees[0].rotation.x *= 0.85; U3.knees[1].rotation.x *= 0.85; }
        creatures.a3.rotation.z *= 0.85;
      }
      function cmdWalkAnim() {
        creatures.a3.rotation.z = Math.sin(CD.phase) * 0.022;   // 重心左右移
        creatures.a3.position.y = F + Math.abs(Math.sin(CD.phase)) * 0.022;
        gaitLegs(U3.legs, U3.knees, CD.phase, 0.42, 0.52, 1);
        U3.rightArm.rotation.z += (-0.12 - U3.rightArm.rotation.z) * Math.min(1, dtc * 6);
        U3.rightArm.rotation.x = Math.sin(CD.phase) * 0.24;
        U3.leftArm.rotation.z = 0.10;
        U3.leftArm.rotation.x = Math.sin(CD.phase + Math.PI) * 0.24;   // 【修复顺拐】双臂与同侧腿反相、与对侧腿同相(原同侧同相,像木偶)
        U3.head.rotation.y *= 0.9; U3.head.rotation.x *= 0.9;
      }

      /* ---------- ARIA 动画 ---------- */
      function ariaExplainAnim() {   // 讲解:转向全息台扫视 + 每 12s 抬手指向
        var fYaw = Math.atan2(-creatures.aria.position.x, -creatures.aria.position.z);
        var fdYaw = Math.atan2(Math.sin(fYaw - AR.yaw), Math.cos(fYaw - AR.yaw));
        AR.yaw += fdYaw * Math.min(1, dtc * 3);
        creatures.aria.rotation.y = AR.yaw;
        ah.rotation.y = Math.sin(t * 0.42 + 1.7) * 0.55;
        ah.rotation.x = Math.sin(t * 0.9 + 0.3) * 0.05;
        var gc = t % 12;
        var gEnv = gc < 4.5 ? Math.min(1, gc / 0.9) * Math.min(1, (4.5 - gc) / 0.9) : 0;
        creatures.ariaArmR.rotation.x = gEnv * 1.2 + Math.sin(t * 0.7) * 0.04;
        creatures.ariaArmR.rotation.z = -gEnv * 0.35;
        creatures.ariaArmL.rotation.x = Math.sin(t * 0.55 + 2) * 0.06;
        creatures.ariaArmL.rotation.z = 0;
        creatures.aria.position.y = F + Math.sin(t * 1.3 + 1) * 0.004;   // 站定时仅呼吸级微浮,脚掌着地
        creatures.aria.rotation.z *= 0.8;
        if (creatures.ariaLegs) {
          creatures.ariaLegs[0].hip.rotation.x *= 0.85;
          creatures.ariaLegs[1].hip.rotation.x *= 0.85;
          creatures.ariaLegs[0].knee.rotation.x *= 0.85;
          creatures.ariaLegs[1].knee.rotation.x *= 0.85;
        }
      }
      function ariaWalkAnim() {
        ah.rotation.y *= 0.92;
        ah.rotation.x = Math.sin(t * 0.9 + 0.3) * 0.03;
        // 真步态:髋摆 + 摆动期屈膝 + 双臂反摆 + 身体随步起伏/侧摆,脚掌着地不悬浮
        var ph = AR.phase;
        if (creatures.ariaLegs) {
          for (var li = 0; li < 2; li++) {
            var lp = ph + li * Math.PI;
            creatures.ariaLegs[li].hip.rotation.x = -Math.sin(lp) * 0.36;
            creatures.ariaLegs[li].knee.rotation.x = Math.pow(Math.max(0, Math.cos(lp)), 1.4) * 0.55;
          }
        }
        creatures.ariaArmR.rotation.x = -Math.sin(ph) * 0.26;
        creatures.ariaArmR.rotation.z = 0;
        creatures.ariaArmL.rotation.x = Math.sin(ph) * 0.26;
        creatures.ariaArmL.rotation.z = 0;
        creatures.aria.position.y = F + Math.abs(Math.sin(ph)) * 0.018;
        creatures.aria.rotation.z = Math.sin(ph) * 0.020;
      }
      function ariaIdleAnim() {   // 让位待命:面向岗位,轻扫视
        faceYaw(AR, creatures.aria, POST.x, POST.z, false, 3);
        ah.rotation.y = Math.sin(t * 0.5 + 1) * 0.35;
        ah.rotation.x = Math.sin(t * 0.8) * 0.04;
        creatures.ariaArmR.rotation.x = Math.sin(t * 0.6) * 0.05;
        creatures.ariaArmR.rotation.z = 0;
        creatures.ariaArmL.rotation.x = Math.sin(t * 0.6 + 1) * 0.05;
        creatures.ariaArmL.rotation.z = 0;
        creatures.aria.position.y = F + Math.sin(t * 1.3) * 0.004;
        creatures.aria.rotation.z *= 0.8;   // 步态侧摆回正
        if (creatures.ariaLegs) {
          creatures.ariaLegs[0].hip.rotation.x *= 0.85;
          creatures.ariaLegs[1].hip.rotation.x *= 0.85;
          creatures.ariaLegs[0].knee.rotation.x *= 0.85;
          creatures.ariaLegs[1].knee.rotation.x *= 0.85;
        }
      }

      /* ---------- 交接完成 ---------- */
      function completeSwap(who) {
        if (!SH.swapping) return;
        SH.swapping = false;
        SH.duty = who;
        SH.timer = 60;
        if (who === 'cmd') {
          AR.mode = 'patrol'; AR.wait = 0.5;
          var best = 0, bd = 1e9;
          for (var wi = 0; wi < ARIA_WAY.length; wi++) {
            var wd = Math.hypot(ARIA_WAY[wi].x - creatures.aria.position.x,
              ARIA_WAY[wi].z - creatures.aria.position.z);
            if (wd < bd) { bd = wd; best = wi; }
          }
          AR.i = best;
          if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🔄 换班完成:指挥官接班值守全息台,ARIA 去巡逻啦', 5000);
        } else {
          CD.mode = 'stroll'; CD.wait = 0; CD.i = 0;
          if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🔄 换班完成:ARIA 接班值守全息台,指挥官去休息啦', 5000);
        }
      }

      /* ---------- 换班触发 ---------- */
      if (!SH.swapping) {
        SH.timer -= dtc;
        if (SH.timer <= 0) {
          SH.swapping = true;
          if (SH.duty === 'cmd') {
            CD.mode = 'aside';
            AR.mode = 'toPost';
            AR.queue = doorQueue(creatures.aria.position.x, POST);
          } else {
            AR.mode = 'aside';
            CD.mode = 'toPost';
            CD.queue = doorQueue(creatures.a3.position.x, POST);
          }
          if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🔄 全息台换班中……', 3500);
        }
      }

      /* ---------- 迎宾挥手触发(2026-12-03 改) ----------
       * 挥手不再按 t%10 周期无限重复。触发源(边沿+迟滞,离开后才重新布防):
       * ① 镜头从远处(>18m)拉近到全息台 12m 内 —— 开场运镜推近、
       *    环绕拉近、FPV 走近都算;② 任一居民/机器人从外面走进岗位
       *    5.5m 内。只在指挥官值班(mode==='duty')时触发,挥 3.2s 后
       *    落手回站姿;附身期间不触发(操控者就是他本人) */
      if (CD.waveT > 0) CD.waveT = Math.max(0, CD.waveT - dtc);
      if (POSK !== 'a3' && CD.mode === 'duty' && CD.waveT <= 0) {
        var camP = MARS.camera && MARS.camera.position;
        if (camP) {
          var camD = Math.hypot(camP.x - POST.x, camP.z - POST.z);
          if (camD > 18) CD.armCam = true;
          else if (camD < 12 && CD.armCam) { CD.waveT = CD.waveDur; CD.armCam = false; }
        }
        var entNear = false;
        var greeters = [creatures.aria, creatures.a2, creatures.dog, creatures.eva, creatures.robot, creatures.server];
        for (var gi = 0; gi < greeters.length; gi++) {
          var gp = greeters[gi] && greeters[gi].position;
          if (gp && Math.hypot(gp.x - POST.x, gp.z - POST.z) < 5.5) { entNear = true; break; }
        }
        if (!entNear) CD.armEnt = true;
        else if (CD.armEnt) { CD.waveT = CD.waveDur; CD.armEnt = false; }
      }

      /* ---------- 指挥官状态机 ---------- */
      if (exitKey === 'a3') {
        /* 退出附身交还:清掉串门暂停;串门路点对准最近一站再续行;
           值班回岗走穿门队列,不朝岗位直穿穹顶壁 */
        CD.wait = 0;
        if (CD.mode === 'stroll') {
          var _cBest = 0, _cBd = 1e9;
          for (var _ci = 0; _ci < CMD_WAY.length; _ci++) {
            var _cd2 = Math.hypot(CMD_WAY[_ci].x - creatures.a3.position.x, CMD_WAY[_ci].z - creatures.a3.position.z);
            if (_cd2 < _cBd) { _cBd = _cd2; _cBest = _ci; }
          }
          CD.i = _cBest;
        }
        if (CD.mode === 'duty') CD.queue = doorQueue(creatures.a3.position.x, POST);
      }
      if (POSK === 'a3') {
        /* 附身中:驾驶或原地待命;值班/串门/换班走动一律冻结
           (换班计时照常走,轮到换班时对方来接,本人在原地等) */
        if (driving('a3')) {
          if (possessStep(CD, creatures.a3, MARS.BODY_R.person, 'person', true, 1.7, 0.60)) cmdWalkAnim();
          else cmdIdleAnim();
        } else { CD.moving = false; cmdIdleAnim(); }
      } else if (CD.mode === 'duty') {
        var cpd = Math.hypot(POST.x - creatures.a3.position.x, POST.z - creatures.a3.position.z);
        if (cpd > 0.22) {
          if (CD.queue && CD.queue.length) queueStep(CD, creatures.a3, 0.85, MARS.BODY_R.person, 'person', true);
          else shiftWalk(CD, creatures.a3, POST.x, POST.z, 0.8, MARS.BODY_R.person, 'person', true);
          cmdWalkAnim();
        } else {
          CD.moving = false;
          var cdYawT = Math.PI + 0.34;
          var cdDy = Math.atan2(Math.sin(cdYawT - CD.yaw), Math.cos(cdYawT - CD.yaw));
          CD.yaw += cdDy * Math.min(1, dtc * 4);
          creatures.a3.rotation.y = CD.yaw;
          cmdDutyAnim();
        }
      } else if (CD.mode === 'aside') {
        if (shiftWalk(CD, creatures.a3, ASIDE.x, ASIDE.z, 0.8, MARS.BODY_R.person, 'person', true)) {
          faceYaw(CD, creatures.a3, POST.x, POST.z, true, 3);
          cmdIdleAnim();
        } else cmdWalkAnim();
      } else if (CD.mode === 'toPost') {
        if (queueStep(CD, creatures.a3, 0.85, MARS.BODY_R.person, 'person', true)) {
          CD.mode = 'duty';
          completeSwap('cmd');
          cmdIdleAnim();
        } else cmdWalkAnim();
      } else {   // stroll:离岗串门
        if (CD.wait > 0) {
          CD.wait -= dtc;
          CD.moving = false;
          cmdIdleAnim();
        } else {
          var cwp = CMD_WAY[CD.i];
          if (shiftWalk(CD, creatures.a3, cwp.x, cwp.z, 0.75, MARS.BODY_R.person, 'person', true)) {
            CD.wait = cwp.pause;
            CD.i = (CD.i + 1) % CMD_WAY.length;
            cmdIdleAnim();
          } else cmdWalkAnim();
        }
      }

      /* ---------- ARIA 状态机:巡逻(原有) / 回岗 / 让位 / 值班 ---------- */
      if (exitKey === 'aria') {
        /* 退出附身交还:清掉巡逻讲解暂停;巡逻路点对准最近一站再
           续行;值班回岗走穿门队列,不朝岗位直穿穹顶壁 */
        AR.wait = 0;
        if (AR.mode === 'patrol') {
          var _aBest = 0, _aBd = 1e9;
          for (var _ai = 0; _ai < ARIA_WAY.length; _ai++) {
            var _ad2 = Math.hypot(ARIA_WAY[_ai].x - creatures.aria.position.x, ARIA_WAY[_ai].z - creatures.aria.position.z);
            if (_ad2 < _aBd) { _aBd = _ad2; _aBest = _ai; }
          }
          AR.i = _aBest;
        }
        if (AR.mode === 'duty') AR.queue = doorQueue(creatures.aria.position.x, POST);
      }
      if (POSK === 'aria') {
        /* 附身中:驾驶或原地待命;巡逻/回岗/值班走动一律冻结 */
        if (driving('aria') && possessStep(AR, creatures.aria, MARS.BODY_R.robot, 'robot', false, 1.5, 0.52)) {
          ariaWalkAnim();
        } else {
          AR.moving = false;
          ah.rotation.y *= 0.92; ah.rotation.x *= 0.92;
          creatures.ariaArmR.rotation.x *= 0.9; creatures.ariaArmL.rotation.x *= 0.9;
          creatures.ariaArmR.rotation.z = 0; creatures.ariaArmL.rotation.z = 0;
          creatures.aria.position.y = F;
          creatures.aria.rotation.z *= 0.8;
          if (creatures.ariaLegs) {
            creatures.ariaLegs[0].hip.rotation.x *= 0.85;
            creatures.ariaLegs[1].hip.rotation.x *= 0.85;
            creatures.ariaLegs[0].knee.rotation.x *= 0.85;
            creatures.ariaLegs[1].knee.rotation.x *= 0.85;
          }
        }
      } else if (AR.mode === 'duty') {
        var apd = Math.hypot(POST.x - creatures.aria.position.x, POST.z - creatures.aria.position.z);
        if (apd > 0.22) {
          if (AR.queue && AR.queue.length) queueStep(AR, creatures.aria, 0.85, MARS.BODY_R.robot, 'robot', false);
          else shiftWalk(AR, creatures.aria, POST.x, POST.z, 0.8, MARS.BODY_R.robot, 'robot', false);
          ariaWalkAnim();
        } else {
          AR.moving = false;
          ariaExplainAnim();
        }
      } else if (AR.mode === 'aside') {
        if (shiftWalk(AR, creatures.aria, ASIDE.x, ASIDE.z, 0.8, MARS.BODY_R.robot, 'robot', false)) {
          ariaIdleAnim();
        } else ariaWalkAnim();
      } else if (AR.mode === 'toPost') {
        if (queueStep(AR, creatures.aria, 0.85, MARS.BODY_R.robot, 'robot', false)) {
          AR.mode = 'duty';
          completeSwap('aria');
          ariaIdleAnim();
        } else ariaWalkAnim();
      } else if (AR.wait > 0) {   // patrol 停留讲解
        AR.wait -= dtc;
        AR.moving = false;
        ariaExplainAnim();
      } else {                    // patrol 行进
        var awp = ARIA_WAY[AR.i];
        var adx = awp.x - creatures.aria.position.x, adz = awp.z - creatures.aria.position.z;
        var aDist = Math.hypot(adx, adz);
        if (aDist < 0.09) {
          AR.wait = awp.pause;
          AR.i = (AR.i + 1) % ARIA_WAY.length;
          AR.moving = false;
        } else {
          AR.moving = true;
          var astep = Math.min(aDist, 0.55 * dtc);          // 巡逻速度 0.55 m/s(与火星狗散步同速)
          var apx = creatures.aria.position.x, apz = creatures.aria.position.z;
          MARS.moveActor(creatures.aria.position,
            adx / aDist * astep, adz / aDist * astep,
            MARS.BODY_R.robot, { kind: 'robot' });          // 共用碰撞:家具/关着的门都会挡
          var atYaw = Math.atan2(adx, adz);                 // 面朝局部 +z → 与 BOOPER 同式
          var adYaw = Math.atan2(Math.sin(atYaw - AR.yaw), Math.cos(atYaw - AR.yaw));
          AR.yaw += adYaw * Math.min(1, dtc * 5);
          creatures.aria.rotation.y = AR.yaw;
          // 步相由实际位移推进(一步 0.52m);被门挡住时步相停住,不原地踏步
          var amd = Math.hypot(creatures.aria.position.x - apx, creatures.aria.position.z - apz);
          if (amd > 0.0001) AR.phase += amd * Math.PI / 0.52;
          ariaWalkAnim();
        }
      }
      creatures.ariaCore.material.opacity = 0.55 + Math.sin(t * 2.6) * 0.35;
      var aBlink = (t % 4.6) < 0.13 ? 0.12 : 1;
      creatures.ariaEyes[0].scale.y = aBlink;
      creatures.ariaEyes[1].scale.y = aBlink;
      creatures.ariaBeacon.visible = (t % 1.6) < 1.0;
      }

      if (gateDog) {
      /* ---- 火星狗:趴着歇(摇尾/抬头/喘气) → 起身 → 绕客厅散步 → 回趴位趴下,循环 ---- */
      var DG = creatures._dg;
      if (!DG) DG = creatures._dg = { mode: 'lie', timer: 6, k: 0, i: 0, yaw: HOME.yaw, phase: 0, w: 0 };
      if (exitKey === 'dog') {
        /* 退出附身交还:驾驶中借用的 'pause' 立即交还——已站稳就
           转散步且路点对准最近一站,从被开到的地方自己走回散步
           路线;起身没起完(k<1)先走 rise 把身起完再散步,不硬置 k */
        DG.timer = 0; DG.blocked = false;
        if (DG.k >= 0.99) {
          DG.mode = 'walk';
          var _gBest = 0, _gBd = 1e9;
          for (var _gi = 0; _gi < DOG_WAY.length; _gi++) {
            var _gd2 = Math.hypot(DOG_WAY[_gi].x - dog.position.x, DOG_WAY[_gi].z - dog.position.z);
            if (_gd2 < _gBd) { _gBd = _gd2; _gBest = _gi; }
          }
          DG.i = _gBest;
        } else DG.mode = 'rise';
      }
      if (POSK === 'dog') {
        if (driving('dog')) {
          /* 附身驾驶:先起身(k→1),再按玩家方向散步;mode 借 'pause'
             让下方公共段(尾巴/头/耳朵)走站立张望分支,w 在本块自管 */
          DG.k += (1 - DG.k) * Math.min(1, dtc * 2.5);
          DG.blocked = false;
          if (possessStep(DG, dog, MARS.BODY_R.pet, 'pet', true, 1.8, 0)) DG.phase += dtc * 9;
          DG.w += ((DG.moving ? 1 : 0) - DG.w) * Math.min(1, dtc * 6);
          DG.mode = 'pause'; DG.timer = 2;
        } else {
          /* 附身待命:保持当前姿态原地不动——趴着就继续趴着,站着
             就站着张望;lie/rise/walk/pause 的计时与模式一律冻结,
             退出附身后才从 exitKey 分支续上原来的节奏 */
          DG.moving = false; DG.blocked = false;
          DG.w += (0 - DG.w) * Math.min(1, dtc * 6);
          if (DG.mode === 'walk' || DG.mode === 'pause') DG.mode = 'pause', DG.timer = Math.max(DG.timer, 2);
        }
      } else if (DG.mode === 'lie') {
        DG.timer -= dtc;
        if (DG.timer <= 0) DG.mode = 'rise';
      } else if (DG.mode === 'rise') {
        DG.k += dtc / 0.9;
        if (DG.k >= 1) { DG.k = 1; DG.mode = 'walk'; DG.i = 0; }
      } else if (DG.mode === 'pause') {                 // 串门停留(站着张望)
        DG.timer -= dtc;
        if (DG.timer <= 0) DG.mode = 'walk';
      } else if (DG.mode === 'walk') {
        var wp = DOG_WAY[DG.i];
        var ddx = wp.x - dog.position.x, ddz = wp.z - dog.position.z, dDist = Math.hypot(ddx, ddz);
        if (dDist < 0.08) {
          var pauseHere = wp.pause || 0;
          DG.i++;
          if (DG.i >= DOG_WAY.length) DG.mode = 'lieDown';
          else if (pauseHere > 0) { DG.mode = 'pause'; DG.timer = pauseHere; }
        } else {
          /* 散步线与 BOOPER 巡逻线有交叉:离机器人 0.45m 内停下让它先过(狗知道躲履带) */
          var rx = creatures.robot.position.x - dog.position.x, rz = creatures.robot.position.z - dog.position.z;
          var blocked = DG.blocked = rx * rx + rz * rz < 0.45 * 0.45;
          if (!blocked) {
            var step = Math.min(dDist, 0.55 * dtc);
            var dMoved = MARS.moveActor(dog.position, ddx / dDist * step, ddz / dDist * step,
              MARS.BODY_R.pet, { kind: 'pet' });          // 共用碰撞:家具/门都挡,门会感应开
            if (dMoved) {
              var tYaw = Math.atan2(-ddx, -ddz);              // 模型面朝局部 -z
              var dYaw = Math.atan2(Math.sin(tYaw - DG.yaw), Math.cos(tYaw - DG.yaw));
              DG.yaw += dYaw * Math.min(1, dtc * 5);
              DG.phase += dtc * 9;                            // 步频
            }
          }
        }
      } else {                                            // lieDown:先转身朝电视,再趴下
        var dY2 = Math.atan2(Math.sin(HOME.yaw - DG.yaw), Math.cos(HOME.yaw - DG.yaw));
        DG.yaw += dY2 * Math.min(1, dtc * 4);
        if (Math.abs(dY2) < 0.15) {
          DG.k -= dtc / 0.9;
          if (DG.k <= 0) { DG.k = 0; DG.mode = 'lie'; DG.timer = 7 + Math.random() * 5; }
        }
      }
      if (!driving('dog')) DG.w += (((DG.mode === 'walk' && !DG.blocked) ? 1 : 0) - DG.w) * Math.min(1, dtc * 6);
      if (DG.mode !== 'walk') DG.phase += dtc * 4 * DG.w;  // 起身/趴下过程腿继续收拢
      dog.rotation.y = DG.yaw;
      poseDog(smooth(DG.k), DG.phase, DG.w);
      // 呼吸(躯干)
      var br = Math.sin(t * 2.2);
      torso.scale.set(1 + br * 0.01, 1 + br * 0.018, 1);
      // 尾巴:趴着摇得欢,走路时小幅;被访客点中(petDog)后兴奋加速大摇
      if (DG.wagT > 0) DG.wagT -= dtc;
      var wagK = DG.wagT > 0 ? Math.min(1, DG.wagT) : 0;
      tail.rotation.y = Math.sin(t * (DG.mode === 'lie' ? 8.5 : 5) * (1 + wagK * 1.6)) *
        ((DG.mode === 'lie' ? 0.55 : 0.3) + wagK * 0.45);
      if (wagK > 0) neck.rotation.x += wagK * 0.35;   // 被点时抬头看你
      // 头:趴着时周期性抬头张望/歪头;走路时小幅左右看
      if (DG.mode === 'lie') {
        var dc = t % 9;
        var upA = dc > 6 ? Math.sin((dc - 6) / 3 * Math.PI) : 0;
        neck.rotation.x += upA * 0.45;
        head.rotation.y = Math.sin(t * 0.5) * 0.25 + upA * Math.sin(t * 1.3) * 0.2;
        head.rotation.z = Math.sin(t * 0.9 + 1) * 0.08;  // 歪头
      } else {
        head.rotation.y = Math.sin(t * 1.1) * 0.12;
        head.rotation.z = 0;
      }
      // 耳朵:偶尔抖一下
      var ePulse = (t % 6) < 0.5 ? 1 : 0;
      ears[0].rotation.z = -(0.55 + Math.sin(t * 22) * 0.12 * ePulse);
      ears[1].rotation.z = 0.55 + Math.sin(t * 22 + 1) * 0.12 * ePulse;
      // 舌头喘气
      tongue.scale.y = 0.35 * (1 + Math.sin(t * 5.5) * 0.3);

      }

      if (gateEVA) {
      /* ---- EVA 出舱宇航员:全域巡逻 + 经维护间气阀进出舱 ----
       * 全域大环线:维护间气阀出舱 → 西北主发射场(台座/捕获塔/
       * ISRU)→ 北侧横穿 → 备用着陆场 → 机智号展区 → 深空通信站
       * → 东侧南下(实验室/温室东侧)→ 制氧站 → 水区(回收/融冰/
       * 储水罐)→ 南带能源区(储能/变电/核电/太阳能)→ 西侧北上
       * (维修车间/居住穹顶西侧)→ 回到维护间气阀前。进出主区只走
       * 宇航服维护间这一条线(维护间直连枢纽主区、对外出口是它
       * 自带的气阀):回舱 —— 外阀 → 气阀舱 → 内阀 → 维护间除尘
       * 脱服 → 直达门进枢纽;出舱镜像 —— 直达门 → 维护间服检穿
       * 服 → 内阀 → 气阀舱 → 外阀 → 舱外。全程走共用碰撞
       * moveActor;路点与线段均按穹顶 R + 设施占地避让,不穿穹
       * 顶/不穿墙。带 lock 的路点走维护间气阀互锁顺序(suitEnter/
       * suitExit,evSuitLockStages),两阀由 MARS.setDoorCtl 强制
       * 驱动、互锁保持(一阀开时另一阀被强制关闭),阶段内
       * passDoor 放行正在通过的那扇。重力步态:腿摆幅小、步频慢。 */
      var EV = creatures._ev;
      if (!EV) EV = creatures._ev = { i: 0, wait: 3.0, yaw: 2.6, phase: 0, moving: false, lockStage: -1, stages: null, vel: 0, bob: 0, stepK: 0 };
      var EVA_WAY = [
        { x: -14.0, z: 30.0, pause: 0 },     // 出发点(居住穹顶西北外)
        { x: -30.0, z: 42.0, pause: 0 },     // 往主发射场
        { x: -46.0, z: 42.0, pause: 4.0 },   // 主发射台东南(查台座/捕获塔)
        { x: -58.0, z: 44.0, pause: 3.0 },   // 主发射台西
        { x: -52.0, z: 40.0, pause: 0 },     // 台南侧通过(避开台座与捕获塔)
        { x: -38.0, z: 44.0, pause: 0 },
        { x: -33.0, z: 49.0, pause: 3.0 },   // ISRU 燃料工厂东南
        { x: -10.0, z: 56.0, pause: 0 },     // 北侧横穿
        { x: 16.0, z: 60.0, pause: 0 },
        { x: 27.0, z: 61.0, pause: 4.0 },    // 备用着陆场西南
        { x: 36.0, z: 60.0, pause: 3.0 },    // 备用着陆场东南
        { x: 36.0, z: 48.0, pause: 0 },      // 南下
        { x: 30.0, z: 46.0, pause: 3.0 },    // 机智号展区北
        { x: 38.0, z: 32.0, pause: 0 },      // 展区东侧通过
        { x: 40.0, z: 17.0, pause: 3.5 },    // 深空通信站东(查天线)
        { x: 34.0, z: 10.5, pause: 3.0 },    // 通信站南(查基座)
        { x: 37.0, z: -2.0, pause: 0 },      // 实验室东侧南下
        { x: 34.5, z: -20.0, pause: 0 },     // 温室东侧
        { x: 28.0, z: -36.0, pause: 3.0 },   // 制氧站北
        { x: 30.0, z: -47.0, pause: 3.0 },   // 水回收处理厂北
        { x: 40.0, z: -50.0, pause: 0 },     // 水区东侧通过
        { x: 40.0, z: -58.0, pause: 3.0 },   // 水冰开采场西
        { x: 34.0, z: -64.0, pause: 0 },     // 储水罐区东侧通过(绕融冰厂南)
        { x: 24.0, z: -58.0, pause: 3.0 },   // 储水罐区北
        { x: 8.0, z: -56.0, pause: 0 },      // 南带横穿(影院南侧)
        { x: -5.0, z: -57.0, pause: 3.0 },   // 储能阵列 / 变电区北
        { x: -18.0, z: -58.0, pause: 0 },    // 核电区北侧通过(防护堤外)
        { x: -30.0, z: -56.0, pause: 3.5 },  // 核电源站北(警示线外查反应堆)
        { x: -36.0, z: -52.0, pause: 0 },    // 太阳能阵列西侧通过
        { x: -36.0, z: -47.0, pause: 0 },
        { x: -30.0, z: -45.0, pause: 3.0 },  // 太阳能阵列北
        { x: -16.0, z: -46.0, pause: 0 },    // 北上
        { x: -28.0, z: -32.0, pause: 0 },    // 餐厅/避难所西侧通过
        { x: -41.0, z: -7.0, pause: 3.0 },   // 维修车间东南
        { x: -32.0, z: 12.0, pause: 0 },     // 居住穹顶西侧北上
        { x: -28.0, z: 24.0, pause: 0 },     // 巡逻车西侧通过
        { x: -24.0, z: 31.0, pause: 0 },     // 巡逻车北侧通过
        { x: -16.0, z: 28.0, pause: 0 },
        { x: -8.0, z: 25.5, pause: 0 },      // 转向维护间气阀(枢纽正南主入口)
        { x: 0, z: 20.8, pause: 0 },         // 维护间气阀外(待进舱)
        { x: 0, z: 14.45, pause: 5.0, lock: 'suitEnter' },  // ★经气阀进维护间:气幕除尘 + 抽尘脱服(除尘灯转工作态)
        { x: 0, z: 6.5, pause: 5.0 },        // 经直达门进枢纽主区(维护间与主区直连)
        { x: 0, z: 14.45, pause: 4.5 },      // ★出舱先回维护间:服检 + 穿服取装备(除尘灯转工作态)
        { x: 0, z: 20.8, pause: 0, lock: 'suitExit' },    // 经维护间气阀出舱
        { x: -8.0, z: 25.5, pause: 0 },      // 离开主入口,出发巡逻
        { x: -16.0, z: 28.0, pause: 0 },
        { x: -24.0, z: 31.0, pause: 0 }      // 绕巡逻车北侧 → 回到出发点
      ];
      var EU = creatures.eva.userData;
      function evMoveTo(x, z, passKey) {
        var dx = x - eva.position.x, dz = z - eva.position.z;
        var dist = Math.hypot(dx, dz);
        if (dist < 0.12) { EV.moving = false; return true; }
        EV.moving = true;
        // 速度规划:巡航 0.62 m/s,起步缓加速、临近目标刹车收速,不再匀速平移;
        // 穿气闸(带 pass)时巡航降到 0.44,一步一步跨门槛
        var cruise = passKey ? 0.44 : 0.62;
        var tgt = cruise * MARS.clamp(dist / 0.85, 0.22, 1);
        EV.vel += MARS.clamp(tgt - EV.vel, -1.15 * dtc, 0.8 * dtc);
        var st = Math.min(dist, EV.vel * dtc);
        var px = eva.position.x, pz = eva.position.z;
        MARS.moveActor(eva.position, dx / dist * st, dz / dist * st,
          MARS.BODY_R.person, { kind: 'person', passDoor: passKey ? MARS.doorObj(passKey) : null });
        var tYaw = Math.atan2(-dx, -dz);               // 模型面朝局部 -z
        var dYaw = Math.atan2(Math.sin(tYaw - EV.yaw), Math.cos(tYaw - EV.yaw));
        EV.yaw += dYaw * Math.min(1, dtc * 4);
        eva.rotation.y = EV.yaw;
        // 步相由实际位移推进:常态步长 0.72m(0.38G 大步幅、慢节奏);
        // 跨门槛阶段步长收短,抬腿幅度由 stepK 加高(见 evAnimWalk)
        var md = Math.hypot(eva.position.x - px, eva.position.z - pz);
        if (md > 0.0001) EV.phase += md * Math.PI / (0.72 - EV.stepK * 0.24);
        return false;
      }
      function evAnimWalk() {
        var ph = EV.phase, sk = EV.stepK;
        var hipA = 0.46 + sk * 0.12, kneeA = 0.55 + sk * 0.80;
        for (var li = 0; li < 2; li++) {
          var leg = EU.legs[li];
          if (!leg || !leg.hip) continue;
          var lp = ph + li * Math.PI;
          leg.hip.rotation.x = Math.sin(lp) * hipA;
          if (leg.knee) leg.knee.rotation.x = -Math.pow(Math.max(0, Math.cos(lp)), 1.4) * kneeA;
        }
        var sw = Math.sin(ph);
        if (EU.leftArm && EU.leftArm.sh) {
          EU.leftArm.sh.rotation.x = 0.12 - sw * 0.24;   // 【修复顺拐】肩摆与同侧腿反相,肘屈跟随本臂后摆
          EU.rightArm.sh.rotation.x = 0.12 + sw * 0.24;
          EU.leftArm.el.rotation.x = 0.18 + Math.max(0, sw) * 0.18;
          EU.rightArm.el.rotation.x = 0.18 + Math.max(0, -sw) * 0.18;
        }
        EU.head.rotation.y *= 0.9; EU.head.rotation.x *= 0.9;
        // 身体随步起伏:每步一浮一沉(低重力滞空段拉长)+ 微前倾 + 重心侧摆;
        // 跨门槛时浮幅加大,先迈步跨过再起步行走
        EV.bob = (0.5 - 0.5 * Math.cos(2 * ph)) * (0.034 + sk * 0.022);
        eva.rotation.z = Math.sin(ph) * 0.026;
        eva.rotation.x = -(0.040 + Math.sin(2 * ph) * 0.010);
      }
      function evAnimIdle() {
        for (var li = 0; li < 2; li++) {
          var leg = EU.legs[li];
          if (!leg || !leg.hip) continue;
          leg.hip.rotation.x *= 0.85;
          if (leg.knee) leg.knee.rotation.x *= 0.85;
        }
        EV.bob *= 0.82;
        EV.vel *= Math.max(0, 1 - dtc * 5);
        eva.rotation.z *= 0.85;
        eva.rotation.x *= 0.85;
        var ec = t % 9;
        var eEnv = (ec > 5.5 && ec < 7.5) ? Math.sin((ec - 5.5) / 2 * Math.PI) : 0;
        if (EU.leftArm && EU.leftArm.sh) {
          EU.leftArm.sh.rotation.x = 0.12 + Math.sin(t * 0.9) * 0.04;
          EU.leftArm.el.rotation.x = 0.18;
          EU.rightArm.el.rotation.x = 0.18 + eEnv * 0.30;
          EU.rightArm.sh.rotation.x = 0.12 + eEnv * 0.95;
        }
        // 停留检查:缓慢左右张望,每 9s 抬右手看胸前表盘
        EU.head.rotation.y = Math.sin(t * 0.45 + 0.5) * 0.5;
        EU.head.rotation.x = eEnv * 0.38;
      }
      /* 维护间气阀互锁顺序(维护间自带气阀,键 suitIn/suitOut):
       * 双阀互锁 —— 开一阀前先把另一阀强制关闭(hold 阶段),
       * 顺序走完两阀都释放回感应(null)。坐标沿维护间径向轴
       * (正南 x=0 轴线):外阀前 (0,19.05) / 气阀舱中 (0,16.55) /
       * 除尘区即终点 (tx,tz)。suitEnter 终点=除尘区;suitExit
       * 起点=除尘区、终点=舱外待行点。 */
      function evSuitLockStages(kind, tx, tz) {
        if (kind === 'suitEnter') return [
          { move: [0, 19.05] },
          { door: 'suitIn', to: 0, waitClosed: 0.99 },
          { door: 'suitOut', to: 1, waitOpen: 0.9 },
          { move: [0, 16.55], pass: 'suitOut' },
          { door: 'suitOut', to: 0, waitClosed: 0.05 },
          { door: 'suitIn', to: 1, waitOpen: 0.9 },
          { move: [tx, tz], pass: 'suitIn' },
          { door: 'suitIn', to: null },
          { door: 'suitOut', to: null }
        ];
        return [
          { move: [0, 14.45] },
          { door: 'suitOut', to: 0, waitClosed: 0.99 },
          { door: 'suitIn', to: 1, waitOpen: 0.9 },
          { move: [0, 16.55], pass: 'suitIn' },
          { door: 'suitIn', to: 0, waitClosed: 0.05 },
          { door: 'suitOut', to: 1, waitOpen: 0.9 },
          { move: [tx, tz], pass: 'suitOut' },
          { door: 'suitOut', to: null },
          { door: 'suitIn', to: null }
        ];
      }
      var evwp = EVA_WAY[EV.i];
      // 跨门槛系数:正穿气闸门(带 pass 的 move 阶段)时渐入高抬腿,出门后渐回常态
      var stepTgt = (EV.lockStage >= 0 && EV.stages && EV.stages[EV.lockStage] && EV.stages[EV.lockStage].pass) ? 1 : 0;
      EV.stepK += (stepTgt - EV.stepK) * Math.min(1, dtc * 3.5);
      if (exitKey === 'eva' && EV.lockStage < 0) EV.wait = 0;   // 退出附身交还:清掉路点暂停,从当前位置直奔当前巡逻点续行
      if (POSK === 'eva') {
        /* 附身中:驾驶或原地待命;巡逻一律冻结(互锁阶段本就不可附身) */
        if (driving('eva')) {
          /* 借 evMoveTo 的速度规划(起步缓加速/临近刹车)朝玩家方向走;
             脚底高度由块尾公共段处理 */
          evMoveTo(eva.position.x + (PDRV.x || 0) * 3, eva.position.z + (PDRV.z || 0) * 3, null);
          if (EV.moving) evAnimWalk(); else evAnimIdle();
        } else { EV.moving = false; EV.vel = 0; evAnimIdle(); }
      } else if (EV.lockStage >= 0) {
        var stage = EV.stages[EV.lockStage];
        if (!stage) {                     // 阶段走完 → 等同到达带 lock 的路点
          EV.lockStage = -1; EV.stages = null;
          EV.wait = evwp.pause; EV.i = (EV.i + 1) % EVA_WAY.length; EV.moving = false;
        } else if (stage.move) {
          if (evMoveTo(stage.move[0], stage.move[1], stage.pass)) EV.lockStage++;
          if (EV.moving) evAnimWalk(); else evAnimIdle();
        } else {                          // door 阶段:发指令并等门到位
          MARS.setDoorCtl(stage.door, stage.to);
          var ov = MARS.doorState(stage.door);
          if (stage.to === null) EV.lockStage++;
          else if (stage.waitOpen != null && ov >= stage.waitOpen) EV.lockStage++;
          else if (stage.waitClosed != null && ov <= stage.waitClosed) EV.lockStage++;
          EV.moving = false;
          evAnimIdle();
        }
      } else if (EV.wait > 0) {
        EV.wait -= dtc; EV.moving = false;
        evAnimIdle();
      } else if (evwp.lock) {
        EV.stages = evSuitLockStages(evwp.lock, evwp.x, evwp.z);   // 唯一互锁线:维护间气阀(旧主气闸顺序已随气闸拆除一并删除)
        EV.lockStage = 0;
      } else {
        if (evMoveTo(evwp.x, evwp.z, null)) {
          EV.wait = evwp.pause; EV.i = (EV.i + 1) % EVA_WAY.length;
        }
        if (EV.moving) evAnimWalk(); else evAnimIdle();
      }
      /* 脚底高度:舱外贴地形,进气闸/穹顶后切到室内地板(平滑过渡);
       * 步态起伏 EV.bob 内外一致(走路就是走路,不再只有舱外那点弹跳) */
      var evIn = MARS.insideBase(eva.position.x, eva.position.z);
      var evGroundY = evIn ? F : MARS.terrainHeight(eva.position.x, eva.position.z);
      eva.position.y += (evGroundY + EV.bob - eva.position.y) * Math.min(1, dtc * 10);
      if (EU.packLight) EU.packLight.visible = (t % 1.8) < 1.2;   // PLSS 状态灯呼吸闪

      }

      if (gateBot) {
      /* ---- BOOPER:绕沙发区巡逻(避开地毯/床/楼梯),到点张望 ----
       * 轮式动力学:速度带加速度收敛(起步缓启、到点刹停),轮毂转角
       * 由实际位移推进(转速与车速严格同步),转向时机身侧倾、加速/
       * 刹车时俯仰,颠簸幅度随速度走——不再匀速平移。 */
      var RB = creatures._rb;
      if (!RB) RB = creatures._rb = { i: 0, at: 0, wait: 0.5, yaw: 1.9, tt: 0, vel: 0, wheelL: 0, wheelR: 0, bump: 0, roll: 0, pitch: 0, acc: 0 };
      var WAY = [
        { x: -21.0, z: 10.7, pause: 2.2 },    // 沙发东北
        { x: -17.1, z: 11.5, pause: 2.8 },    // 东侧(夹层下)
        { x: -16.7, z: 15.1, pause: 2.2 },   // 东南
        { x: -20.5, z: 17.2, pause: 3.0 }    // 南带(顺便看狗)
      ];
      RB.tt += dt;
      if (exitKey === 'robot') {
        /* 退出附身交还:路点对准最近一站,自己开回巡逻路线 */
        RB.wait = 0;
        var _rBest = 0, _rBd = 1e9;
        for (var _ri = 0; _ri < WAY.length; _ri++) {
          var _rd2 = Math.hypot(WAY[_ri].x - robot.position.x, WAY[_ri].z - robot.position.z);
          if (_rd2 < _rBd) { _rBd = _rd2; _rBest = _ri; }
        }
        RB.i = _rBest;
      }
      if (POSK === 'robot') {
        /* 附身中:与巡逻同套轮式动力学(加速度收敛/轮转同步/转向
           侧倾/刹车俯仰),方向与推力读玩家输入;无输入时滑行停稳
           原地张望,巡逻一律冻结,退出附身后才续巡逻 */
        RB.wait = 0;
        var rMx = PDRV.x || 0, rMz = PDRV.z || 0;
        if (driving('robot') && Math.hypot(rMx, rMz) > 0.08) {
          var rPrevVel = RB.vel;
          RB.vel += MARS.clamp(1.35 - RB.vel, -1.5 * dtc, 1.1 * dtc);
          RB.acc = (RB.vel - rPrevVel) / Math.max(dtc, 0.001);
          var rpx2 = robot.position.x, rpz2 = robot.position.z;
          MARS.moveActor(robot.position, rMx * RB.vel * dtc, rMz * RB.vel * dtc,
            MARS.BODY_R.robot, { kind: 'robot' });
          var rmd2 = Math.hypot(robot.position.x - rpx2, robot.position.z - rpz2);
          var rtYaw = Math.atan2(rMx, rMz);
          var rdYaw = Math.atan2(Math.sin(rtYaw - RB.yaw), Math.cos(rtYaw - RB.yaw));
          var rYawStep = rdYaw * Math.min(1, dtc * 6);
          /* 轮转:前进为正(+= 位移/轮径,与阿铁同号);转弯差速:
             Δθ = 位移/轮径 − side·Δyaw·(半轮距/轮径),内侧慢外侧快 */
          RB.wheelL += rmd2 / 0.082 + rYawStep * (0.335 / 0.082);
          RB.wheelR += rmd2 / 0.082 - rYawStep * (0.335 / 0.082);
          if (creatures.robotWheels) {
            for (var rwi = 0; rwi < creatures.robotWheels.length; rwi++) {
              var rw2 = creatures.robotWheels[rwi];
              rw2.rotation.x = rw2.position.x < 0 ? RB.wheelL : RB.wheelR;
            }
          }
          RB.yaw += rYawStep;
          robot.rotation.y = RB.yaw;
          var rYawRate = rYawStep / Math.max(dtc, 0.001);
          RB.roll += (MARS.clamp(-rYawRate * RB.vel * 0.30, -0.055, 0.055) - RB.roll) * Math.min(1, dtc * 6);
          RB.pitch += (MARS.clamp(-RB.acc * 0.016, -0.040, 0.040) - RB.pitch) * Math.min(1, dtc * 6);
          robot.rotation.z = RB.roll;
          robot.rotation.x = RB.pitch;
          creatures.robotHead.rotation.y *= 0.9;
          RB.bump += rmd2 * 14;
          robot.position.y = F + 0.02 + Math.abs(Math.sin(RB.bump)) * 0.010 * Math.min(1, RB.vel / 0.35);
          RB.moving = rmd2 > 0.0001;
        } else {
          RB.vel *= Math.max(0, 1 - dtc * 4);
          RB.roll *= Math.max(0, 1 - dtc * 5);
          RB.pitch *= Math.max(0, 1 - dtc * 5);
          robot.rotation.z = RB.roll;
          robot.rotation.x = RB.pitch;
          robot.position.y = F + 0.02;
          creatures.robotHead.rotation.y = Math.sin(RB.tt * 0.9) * 0.55;
          creatures.robotHead.rotation.x = Math.sin(RB.tt * 2.1) * 0.05;
          RB.moving = false;
        }
      } else if (RB.wait > 0) {
        RB.wait -= dt;
        // 停车张望:在南带停顿时扭头看火星狗,其余点缓慢扫视
        if (RB.at === 3 && creatures.dog) {
          var ddx = creatures.dog.position.x - robot.position.x;
          var ddz = creatures.dog.position.z - robot.position.z;
          var ang = Math.atan2(ddx, ddz) - RB.yaw;
          ang = Math.atan2(Math.sin(ang), Math.cos(ang));
          creatures.robotHead.rotation.y = MARS.clamp(ang, -1.0, 1.0);
        } else {
          creatures.robotHead.rotation.y = Math.sin(RB.tt * 0.9) * 0.55;
        }
        creatures.robotHead.rotation.x = Math.sin(RB.tt * 2.1) * 0.05; // 轻微点头
        robot.position.y = F + 0.02;
        // 停稳:余速衰减,侧倾/俯仰回正(轮子随余速停稳,不再瞬间定住)
        RB.vel *= Math.max(0, 1 - dtc * 4);
        RB.roll *= Math.max(0, 1 - dtc * 5);
        RB.pitch *= Math.max(0, 1 - dtc * 5);
        robot.rotation.z = RB.roll;
        robot.rotation.x = RB.pitch;
      } else {
        var wp = WAY[RB.i];
        var rdx = wp.x - robot.position.x, rdz = wp.z - robot.position.z;
        var rDist = Math.hypot(rdx, rdz);
        if (rDist < 0.09) {
          RB.wait = wp.pause;
          RB.at = RB.i;
          RB.i = (RB.i + 1) % WAY.length;
        } else {
          var prevVel = RB.vel;
          var tgtV = 0.62 * MARS.clamp(rDist / 0.55, 0.15, 1);   // 临近路点自动刹车
          RB.vel += MARS.clamp(tgtV - RB.vel, -1.5 * dtc, 1.1 * dtc);
          RB.acc = (RB.vel - prevVel) / Math.max(dtc, 0.001);
          var rpx = robot.position.x, rpz = robot.position.z;
          var step = Math.min(rDist, RB.vel * dtc);
          MARS.moveActor(robot.position, rdx / rDist * step, rdz / rDist * step,
            MARS.BODY_R.robot, { kind: 'robot' });   // 共用碰撞:东南→南带一段擦床沿,靠它绕行
          var rmd = Math.hypot(robot.position.x - rpx, robot.position.z - rpz);
          var tYaw = Math.atan2(rdx, rdz);
          var dYaw = tYaw - RB.yaw;
          dYaw = Math.atan2(Math.sin(dYaw), Math.cos(dYaw));
          var yawStep = dYaw * Math.min(1, dtc * 6);
          // 轮毂转角 = 位移 / 轮径(前进为正)+ 转弯差速(半轮距 0.335)
          RB.wheelL += rmd / 0.082 + yawStep * (0.335 / 0.082);
          RB.wheelR += rmd / 0.082 - yawStep * (0.335 / 0.082);
          if (creatures.robotWheels) {
            for (var wi = 0; wi < creatures.robotWheels.length; wi++) {
              var rw3 = creatures.robotWheels[wi];
              rw3.rotation.x = rw3.position.x < 0 ? RB.wheelL : RB.wheelR;
            }
          }
          RB.yaw += yawStep;
          robot.rotation.y = RB.yaw;
          var yawRate = yawStep / Math.max(dtc, 0.001);
          // 转向侧倾(向弯心压)+ 加速后仰/刹车前倾,都经平滑不突变
          var rollT = MARS.clamp(-yawRate * RB.vel * 0.30, -0.055, 0.055);
          var pitchT = MARS.clamp(-RB.acc * 0.016, -0.040, 0.040);
          RB.roll += (rollT - RB.roll) * Math.min(1, dtc * 6);
          RB.pitch += (pitchT - RB.pitch) * Math.min(1, dtc * 6);
          robot.rotation.z = RB.roll;
          robot.rotation.x = RB.pitch;
          creatures.robotHead.rotation.y *= 0.9;             // 行进时头回正
          RB.bump += rmd * 14;                               // 颠簸相位由位移推进
          robot.position.y = F + 0.02 + Math.abs(Math.sin(RB.bump)) * 0.010 * Math.min(1, RB.vel / 0.35);
          /* 防卡死看门狗:被家具/实体堵死、连续 4s 无实际位移就跳过本站续巡逻 */
          if (rmd > 0.0001) RB.stuckT = 0; else RB.stuckT = (RB.stuckT || 0) + dtc;
          if (RB.stuckT > 4) { RB.stuckT = 0; RB.wait = wp.pause; RB.at = RB.i; RB.i = (RB.i + 1) % WAY.length; }
        }
      }
      // 电子眼眨眼(共享 mesh 的 scale.y)
      var blink = (RB.tt % 3.8) < 0.14 ? 0.12 : 1;
      creatures.robotEyes[0].scale.y = blink;
      creatures.robotEyes[1].scale.y = blink;
      // 天线信标呼吸
      creatures.robotBeacon.visible = (RB.tt % 1.2) < 0.7;

      }

      if (gateDine) {
      /* ---- 厨师机器人阿铁:灶台前翻炒,每 17s 转身向出餐台上菜一次 ----
       * 朝向在「灶台向 (DINE_G+π)」与「出餐台向 (DINE_G)」间平滑转;
       * 炒菜时右臂画圈翻炒、左手偶尔颠锅;上菜时双臂前伸端盘。
       * 【2026-12-03 可驾驶化】此前阿铁是 move=false 定点岗位(同女孩
       * 的报障):现附身可驾驶——POSK 段按玩家方向开(轮转由实际位移
       * 推进),无输入原地待命(不翻炒、不转身上菜);退出附身后
       * returning 段自己开回灶台,到岗才恢复下方翻炒循环 */
      var CF = creatures._cf;
      if (!CF) CF = creatures._cf = { yaw: DINE_G + Math.PI, prevYaw: DINE_G + Math.PI, rock: 0, phase: 0, moving: false, returning: false };
      if (POSK === 'chef' || CF.returning) {
        var cfHome = POSK === 'chef';
        if (cfHome) CF.returning = false;
        var cfPx = chef.position.x, cfPz = chef.position.z;
        if (cfHome) {
          if (driving('chef')) possessStep(CF, chef, MARS.BODY_R.robot, 'robot', false, 1.25, 0);
        } else if (shiftWalk(CF, chef, chefPos.x, chefPos.z, 0.95, MARS.BODY_R.robot, 'robot', false)) {
          CF.returning = false;
        }
        var cfMd = Math.hypot(chef.position.x - cfPx, chef.position.z - cfPz);
        CF.moving = cfMd > 0.0001;
        /* 防卡死看门狗:归队被堵死、连续 4s 无实际位移就放弃归队,
         * 原地恢复值守循环,不无限期卡在 returning 里 */
        if (!cfHome && CF.returning) {
          if (CF.moving) CF.stuckT = 0; else CF.stuckT = (CF.stuckT || 0) + dtc;
          if (CF.stuckT > 4) { CF.returning = false; CF.stuckT = 0; }
        }
        if (creatures.chefWheels) {
          var cfDyaw = Math.atan2(Math.sin(CF.yaw - CF.prevYaw), Math.cos(CF.yaw - CF.prevYaw));
          for (var cwi2 = 0; cwi2 < creatures.chefWheels.length; cwi2++) {
            var cw2 = creatures.chefWheels[cwi2];
            cw2.g.rotation.x += cfMd / 0.07 - cw2.side * cfDyaw * (0.27 / 0.07);   // 轮转 = 位移 / 轮径(前进为正)+ 转弯差速(与原地转身公式同号)
          }
        }
        /* 待命/行驶姿态:双臂收回身前,头回正,机身侧倾回正 */
        creatures.chefArmR.rotation.x += (-0.35 - creatures.chefArmR.rotation.x) * Math.min(1, dtc * 6);
        creatures.chefArmR.rotation.z *= 0.9;
        creatures.chefArmL.rotation.x += (-0.35 - creatures.chefArmL.rotation.x) * Math.min(1, dtc * 6);
        creatures.chefHead.rotation.x *= 0.9; creatures.chefHead.rotation.y *= 0.9;
        chef.rotation.z *= 0.85;
        CF.prevYaw = CF.yaw;
        var cBlinkP = (t % 4.1) < 0.13 ? 0.12 : 1;
        creatures.chefEyes[0].scale.y = cBlinkP;
        creatures.chefEyes[1].scale.y = cBlinkP;
      } else {
      var cfCycle = t % 17;
      var cfPlate = cfCycle > 12.5 && cfCycle < 15.5;
      var cfYawT = cfPlate ? DINE_G : DINE_G + Math.PI;
      var cfDy = Math.atan2(Math.sin(cfYawT - CF.yaw), Math.cos(cfYawT - CF.yaw));
      CF.yaw += cfDy * Math.min(1, dtc * 2.5);
      chef.rotation.y = CF.yaw;
      // 原地转身的轮式感:双轮差速反转(转角与转速同步)+ 机身随转速轻晃
      var cfYawRate = dtc > 0 ? Math.atan2(Math.sin(CF.yaw - CF.prevYaw), Math.cos(CF.yaw - CF.prevYaw)) / dtc : 0;
      CF.prevYaw = CF.yaw;
      if (creatures.chefWheels) {
        for (var cwi = 0; cwi < creatures.chefWheels.length; cwi++) {
          var cw = creatures.chefWheels[cwi];
          cw.g.rotation.x += -cw.side * cfYawRate * (0.27 / 0.07) * dtc;
        }
      }
      var cfRockT = MARS.clamp(cfYawRate * 0.05, -0.045, 0.045);
      CF.rock += (cfRockT - CF.rock) * Math.min(1, dtc * 7);
      chef.rotation.z = CF.rock;
      var cfPk = MARS.clamp(Math.min((cfCycle - 12.5) / 0.8, (15.5 - cfCycle) / 0.8, 1), 0, 1);
      if (!cfPlate) cfPk = 0;
      var stirX = -0.85 + Math.sin(t * 2.6) * 0.16;
      var stirZ = Math.cos(t * 2.6) * 0.14;
      creatures.chefArmR.rotation.x = lerp(stirX, -0.95, cfPk);
      creatures.chefArmR.rotation.z = stirZ * (1 - cfPk);
      var tossC = t % 9;
      var toss = tossC < 0.55 ? Math.sin(tossC / 0.55 * Math.PI) * 0.45 : 0;
      creatures.chefArmL.rotation.x = lerp(-0.55 - toss, -0.95, cfPk);
      creatures.chefHead.rotation.x = lerp(0.26, 0.02, cfPk);
      creatures.chefHead.rotation.y = Math.sin(t * 0.5) * 0.10 * (1 - cfPk);
      var cBlink = (t % 4.1) < 0.13 ? 0.12 : 1;
      creatures.chefEyes[0].scale.y = cBlink;
      creatures.chefEyes[1].scale.y = cBlink;
      }

      /* ---- 送餐机器人小跑:出餐台装餐 → 逐桌送餐 → 回出餐台,循环 ----
       * 路点为 dining 本地坐标经 dineW 换算;装餐完成餐罩出现,
       * 送达一桌餐罩消失。移动走共用碰撞(餐桌障碍已登记)。 */
      var SV = creatures._sv;
      if (!SV) SV = creatures._sv = { i: 0, wait: 1.0, yaw: DINE_G, phase: 0, moving: false, carrying: false, atKind: null, vel: 0, wheelL: 0, wheelR: 0, roll: 0, pitch: 0, acc: 0 };
      var SV_PASS = dineW(0, -3.2);
      var SERVER_WAY = [
        { p: SV_PASS, pause: 2.2, kind: 'pass' },
        { p: dineW(-1.55, 0.8), pause: 2.8, kind: 'table' },
        { p: SV_PASS, pause: 2.2, kind: 'pass' },
        { p: dineW(1.55, 0.8), pause: 2.8, kind: 'table' },
        { p: SV_PASS, pause: 2.2, kind: 'pass' },
        { p: dineW(-0.5, -2.0), pause: 2.8, kind: 'table' },
        { p: SV_PASS, pause: 2.2, kind: 'pass' },
        { p: dineW(0.9, -2.2), pause: 2.8, kind: 'table' }
      ];
      if (exitKey === 'server') {
        /* 退出附身交还:路点对准最近一站,自己开回送餐路线 */
        SV.wait = 0;
        var _sBest = 0, _sBd = 1e9;
        for (var _si = 0; _si < SERVER_WAY.length; _si++) {
          var _sd2 = Math.hypot(SERVER_WAY[_si].p.x - server.position.x, SERVER_WAY[_si].p.z - server.position.z);
          if (_sd2 < _sBd) { _sBd = _sd2; _sBest = _si; }
        }
        SV.i = _sBest;
      }
      if (POSK === 'server') {
        /* 附身中:与 BOOPER 同套轮式动力学;餐罩状态保持不变;
           无输入时滑行停稳原地待命,送餐一律冻结,退出后才续行 */
        SV.wait = 0;
        var sMx = PDRV.x || 0, sMz = PDRV.z || 0;
        if (driving('server') && Math.hypot(sMx, sMz) > 0.08) {
          var sPrevVel2 = SV.vel;
          SV.vel += MARS.clamp(1.30 - SV.vel, -1.6 * dtc, 1.2 * dtc);
          SV.acc = (SV.vel - sPrevVel2) / Math.max(dtc, 0.001);
          var spx2 = server.position.x, spz2 = server.position.z;
          MARS.moveActor(server.position, sMx * SV.vel * dtc, sMz * SV.vel * dtc,
            MARS.BODY_R.robot, { kind: 'robot' });
          var smd2 = Math.hypot(server.position.x - spx2, server.position.z - spz2);
          SV.phase += smd2 * 14;
          var sYawT2 = Math.atan2(sMx, sMz);
          var sDy2 = Math.atan2(Math.sin(sYawT2 - SV.yaw), Math.cos(sYawT2 - SV.yaw));
          var sYawStep2 = sDy2 * Math.min(1, dtc * 5);
          /* 轮转:前进为正(+= 位移/轮径);转弯差速(半轮距 0.245):
             内侧轮减、外侧轮加,与阿铁差速公式同号 */
          SV.wheelL += smd2 / 0.105 + sYawStep2 * (0.245 / 0.105);
          SV.wheelR += smd2 / 0.105 - sYawStep2 * (0.245 / 0.105);
          if (creatures.serverWheels) {
            for (var swi2 = 0; swi2 < creatures.serverWheels.length; swi2++) {
              var swg2 = creatures.serverWheels[swi2];
              swg2.rotation.x = swg2.position.x < 0 ? SV.wheelL : SV.wheelR;
            }
          }
          SV.yaw += sYawStep2;
          server.rotation.y = SV.yaw;
          var sYawRate2 = sYawStep2 / Math.max(dtc, 0.001);
          SV.roll += (MARS.clamp(-sYawRate2 * SV.vel * 0.30, -0.055, 0.055) - SV.roll) * Math.min(1, dtc * 6);
          SV.pitch += (MARS.clamp(-SV.acc * 0.015, -0.040, 0.040) - SV.pitch) * Math.min(1, dtc * 6);
          server.rotation.z = SV.roll;
          server.rotation.x = SV.pitch;
          creatures.serverHead.rotation.y *= 0.9;
          SV.moving = smd2 > 0.0001;
        } else {
          SV.vel *= Math.max(0, 1 - dtc * 4);
          SV.roll *= Math.max(0, 1 - dtc * 5);
          SV.pitch *= Math.max(0, 1 - dtc * 5);
          server.rotation.z = SV.roll;
          server.rotation.x = SV.pitch;
          creatures.serverHead.rotation.y = Math.sin(t * 0.8) * 0.30;
          SV.moving = false;
        }
      } else if (SV.wait > 0) {
        SV.wait -= dtc;
        SV.moving = false;
        creatures.serverHead.rotation.y = Math.sin(t * 0.8) * 0.30;
        // 刹停收尾:余速衰减,倾角回正
        SV.vel *= Math.max(0, 1 - dtc * 4);
        SV.roll *= Math.max(0, 1 - dtc * 5);
        SV.pitch *= Math.max(0, 1 - dtc * 5);
        server.rotation.z = SV.roll;
        server.rotation.x = SV.pitch;
        if (SV.wait <= 0) {
          if (SV.atKind === 'pass') SV.carrying = true;
          if (SV.atKind === 'table') SV.carrying = false;
        }
      } else {
        var swp = SERVER_WAY[SV.i];
        var sdx = swp.p.x - server.position.x, sdz = swp.p.z - server.position.z;
        var sDist = Math.hypot(sdx, sdz);
        if (sDist < 0.09) {
          SV.wait = swp.pause;
          SV.atKind = swp.kind;
          SV.i = (SV.i + 1) % SERVER_WAY.length;
          SV.moving = false;
        } else {
          SV.moving = true;
          // 与 BOOPER 同套轮式动力学:加速/刹车收敛 + 轮转同步 + 转向侧倾
          var sPrevVel = SV.vel;
          var sTgtV = 0.7 * MARS.clamp(sDist / 0.5, 0.15, 1);
          SV.vel += MARS.clamp(sTgtV - SV.vel, -1.6 * dtc, 1.2 * dtc);
          SV.acc = (SV.vel - sPrevVel) / Math.max(dtc, 0.001);
          var spx = server.position.x, spz = server.position.z;
          var sstep = Math.min(sDist, SV.vel * dtc);
          MARS.moveActor(server.position, sdx / sDist * sstep, sdz / sDist * sstep,
            MARS.BODY_R.robot, { kind: 'robot' });
          var smd = Math.hypot(server.position.x - spx, server.position.z - spz);
          SV.phase += smd * 14;
          var sYawT = Math.atan2(sdx, sdz);
          var sDy = Math.atan2(Math.sin(sYawT - SV.yaw), Math.cos(sYawT - SV.yaw));
          var sYawStep = sDy * Math.min(1, dtc * 5);
          // 轮转 = 位移 / 轮径(前进为正)+ 转弯差速(半轮距 0.245)
          SV.wheelL += smd / 0.105 + sYawStep * (0.245 / 0.105);
          SV.wheelR += smd / 0.105 - sYawStep * (0.245 / 0.105);
          if (creatures.serverWheels) {
            for (var swi = 0; swi < creatures.serverWheels.length; swi++) {
              var swg3 = creatures.serverWheels[swi];
              swg3.rotation.x = swg3.position.x < 0 ? SV.wheelL : SV.wheelR;
            }
          }
          SV.yaw += sYawStep;
          server.rotation.y = SV.yaw;
          var sYawRate = sYawStep / Math.max(dtc, 0.001);
          var sRollT = MARS.clamp(-sYawRate * SV.vel * 0.30, -0.055, 0.055);
          var sPitchT = MARS.clamp(-SV.acc * 0.015, -0.040, 0.040);
          SV.roll += (sRollT - SV.roll) * Math.min(1, dtc * 6);
          SV.pitch += (sPitchT - SV.pitch) * Math.min(1, dtc * 6);
          server.rotation.z = SV.roll;
          server.rotation.x = SV.pitch;
          creatures.serverHead.rotation.y *= 0.9;
          /* 防卡死看门狗:被餐桌/实体堵死、连续 4s 无实际位移就跳过本站续送餐 */
          if (smd > 0.0001) SV.stuckT = 0; else SV.stuckT = (SV.stuckT || 0) + dtc;
          if (SV.stuckT > 4) { SV.stuckT = 0; SV.wait = 0.5; SV.atKind = null; SV.i = (SV.i + 1) % SERVER_WAY.length; }
        }
      }
      server.position.y = F + (SV.moving ? Math.abs(Math.sin(SV.phase)) * 0.006 * Math.min(1, SV.vel / 0.35) : 0);
      if (creatures.serverCloche) creatures.serverCloche.visible = SV.carrying;
      var sBlink = (t % 3.9) < 0.13 ? 0.12 : 1;
      creatures.serverEyes[0].scale.y = sBlink;
      creatures.serverEyes[1].scale.y = sBlink;
      creatures.serverBeacon.visible = (t % 1.4) < 0.8;
      }
    };

    /* 暴露给小地图画实时位置 */
    MARS.creatures = creatures;
    return creatures;
  };
})();
