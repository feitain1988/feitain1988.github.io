/* ============================================================
 * 火星基地 · main.js
 * 场景组装 / 光照 / 双相机模式:
 *   · 环绕模式(拖拽/滚轮 + goTo 传送)
 *   · 第一人称 FPV(WASD 行走 + 指针锁定鼠标视角 + 碰撞)
 * 渲染循环 / landing→explore 状态机 / 出错兜底
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  function fatal(msg) {
    console.error('[MarsBase]', msg);
    var pages = document.getElementById('pages');
    if (pages) {
      pages.classList.add('fallback');
      var warn = document.createElement('p');
      warn.className = 'plain-sub';
      warn.style.color = '#e88';
      warn.textContent = '⚠ 3D 场景未能启动(' + msg + ')。以下是纯文字版内容。';
      pages.insertBefore(warn, pages.firstChild);
    }
  }

  try {
    if (!window.THREE) throw new Error('three.min.js 未加载');

    /* ---------------- 渲染器 / 场景 / 相机 ---------------- */
    /* URL 参数全站只解析这一次(keep/probe/goto/intro/cam/look 都从 QS 取) */
    var QS = new URLSearchParams(location.search);
    var container = document.getElementById('world');
    var KEEP = QS.get('keep') === '1';
    var renderer = new THREE.WebGLRenderer({
      antialias: true, powerPreference: 'high-performance',
      preserveDrawingBuffer: KEEP
    });
    /* ---------------- 画质系统(自适应 + 手动档,全站唯一一套)----------------
       像素比上限桌面/触屏均 1.5 —— 高分屏全分辨率渲染 3D 场景极耗 GPU,
       1.5 画质损失几乎看不出,帧率余量明显更好。
       自动档阶梯(0 最好 → 5 最省):先逐级降渲染像素比
       1.5 → 1.25 → 1.0 → 0.85,还不够再降阴影贴图 1024 → 512 → 关阴影;
       渲染循环里每约 2 s 按滚动帧率评估一档(降快升慢 + 迟滞,见循环处)。
       手动档锁定不自动升降:高 = 阶梯 0;均衡 = 像素比 ≤1.0 + 阴影 512;
       省电 = 像素比 0.85 + 关阴影。选择存 localStorage('marsQuality'),
       下次打开直接按上次的档生效(自动档每次从最高阶梯起步再按帧率降)。 */
    var IS_TOUCH = ('ontouchstart' in window) ||
      (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var Q_TIERS = [
      { dpr: 1.5, shadow: 1024 },
      { dpr: 1.25, shadow: 1024 },
      { dpr: 1.0, shadow: 1024 },
      { dpr: 0.85, shadow: 1024 },
      { dpr: 0.85, shadow: 512 },
      { dpr: 0.85, shadow: 0 }
    ];
    var Q_MANUAL = {
      high: { dpr: 1.5, shadow: 1024 },
      balanced: { dpr: 1.0, shadow: 512 },
      eco: { dpr: 0.85, shadow: 0 }
    };
    var Q_LABEL = { auto: '自动', high: '高', balanced: '均衡', eco: '省电' };
    var qMode = 'auto';
    try {
      var qSaved = localStorage.getItem('marsQuality');
      if (qSaved === 'auto' || Q_MANUAL[qSaved]) qMode = qSaved;
    } catch (e) { /* 隐私模式等读不到就用自动档 */ }
    var qTier = 0;                 // 自动档当前阶梯
    var qFps = 0;                  // 最近一个评估窗的帧率(画质菜单显示)
    var qGoodStreak = 0;           // 连续帧率有富余的评估窗数(升档要攒够)
    var qLastChangeT = -99;        // 上次升/降档时刻(主循环 T;升档冷却用)
    function qEffective() { return qMode === 'auto' ? Q_TIERS[qTier] : Q_MANUAL[qMode]; }
    var curDPR = Math.min(window.devicePixelRatio || 1, qEffective().dpr);
    var qShadow = qEffective().shadow;   // 当前生效阴影贴图边长(0 = 关)
    renderer.setPixelRatio(curDPR);
    renderer.setSize(innerWidth, innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    var scene = new THREE.Scene();
    MARS.scene = scene;   // 调试 / 自动化探针访问
    /* 大气透视:雾距比旧版(200/650)收紧——基地本体(≤60m)几乎不受影响,
       远山(140~190m)明显没入雾紫,远近层次拉开;沙尘暴时再收到 16/120 */
    scene.fog = new THREE.Fog(0xb7966d, 110, 620);
    // 火星天空环境贴图:让不锈钢 / 金属框架 / 玻璃有真实反射
    if (MARS.tex.env) scene.environment = MARS.tex.env;
    /* 写实环境光:毅力号实拍全景 → PMREM 环境贴图(昼/夜两套,渲染循环里
       按 dayF 分档切换);照片未加载完前先用上面的程序环境贴图兜底 */
    var pmrem = new THREE.PMREMGenerator(renderer);
    var envRTDay = null, envRTNight = null;

    var camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 6000);
    MARS.camera = camera;   // mars.js 的星空/太阳/地球精灵以相机为中心定位时用(恒星与日地相当于无穷远,只保留方向)

    /* ---------------- 世界 + 穹顶集群 + 居民 ---------------- */
    var world = MARS.buildMarsWorld(scene, renderer);
    MARS.worldRef = world;   // sky.js 星空模式要临时藏起常驻随机星野,走这里拿 world
    var dome = MARS.buildDome(scene);
    var living = MARS.buildLiving(scene);
    var library = MARS.buildLibrary(scene);
    var cinema = MARS.buildCinema(scene);
    var greenhouse = MARS.buildGreenhouse(scene);
    var dining = MARS.buildDining(scene);
    var gym = MARS.buildGym(scene);
    var lab = MARS.buildLab ? MARS.buildLab(scene) : null;
    var creatures = MARS.buildCreatures(scene);
    var rover = MARS.buildRover(scene);
    var drone = MARS.buildDrone ? MARS.buildDrone(scene) : null;
    var starship = MARS.buildStarship ? MARS.buildStarship(scene) : null;
    var base = MARS.buildBase(scene);
    var water = MARS.buildWater ? MARS.buildWater(scene) : null;
    var facilities = MARS.buildFacilities ? MARS.buildFacilities(scene) : null;
    /* 开场着陆星舰（只有船，landing.js 驱动；着陆结束即隐去，台座上的船复位） */
    var landShip = MARS.buildLandingShip ? MARS.buildLandingShip() : null;
    if (landShip) scene.add(landShip.group);

    /* ---------------- 灯光 ---------------- */
    var sunDir = world.sunDir;
    var sunLight = new THREE.DirectionalLight(0xffe8cc, 2.0);
    sunLight.position.copy(sunDir).multiplyScalar(150);
    /* 柔和阴影:PCFSoft + 阴影图边长由画质档决定(高/自动起步 1024,
       均衡 512,省电关阴影);normalBias 压掉低角度时的阴影痤疮,
       让长影边缘干净柔和。太阳是全站唯一投阴影的光源,关阴影只需
       关它的 castShadow,阴影 pass 整遍跳过 */
    sunLight.castShadow = qShadow > 0;
    sunLight.shadow.mapSize.set(qShadow || 1024, qShadow || 1024);
    sunLight.shadow.camera.left = -62; sunLight.shadow.camera.right = 62;
    sunLight.shadow.camera.top = 62; sunLight.shadow.camera.bottom = -62;
    sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 400;
    sunLight.shadow.bias = -0.0003;
    sunLight.shadow.normalBias = 0.05;
    sunLight.shadow.radius = 6;
    scene.add(sunLight);
    scene.add(sunLight.target);
    var hemi = new THREE.HemisphereLight(0xc07a50, 0x6e3422, 0.5);
    scene.add(hemi);
    var amb = new THREE.AmbientLight(0x3a2620, 0.5);
    scene.add(amb);

    /* ---- 画质生效 + 入口 UI(小地图旁图标组里的 ⚙️ 按钮与菜单)----
       applyQuality 只动渲染像素比与太阳阴影,不碰场景/相机/火星时间,
       切换不重置任何状态。菜单里实时显示帧率与实际像素比,
       手机上点开就能验证自适应有没有在干活。 */
    var qBtn = document.getElementById('btnQuality');
    var qMenu = document.getElementById('qualityMenu');
    var qStatEl = document.getElementById('qualityStat');
    var qNowEl = document.getElementById('qualityNow');
    var qModeLabel = document.getElementById('qualityModeLabel');
    function refreshQualityUI() {
      if (qModeLabel) qModeLabel.textContent = Q_LABEL[qMode];
      if (qBtn) qBtn.setAttribute('aria-label', '画质设置,当前' + Q_LABEL[qMode] + '档');
      if (qStatEl) {
        qStatEl.textContent = '帧率 ' + (qFps ? Math.round(qFps) : '--') +
          ' fps · 像素比 ' + curDPR.toFixed(2);
      }
      if (qNowEl) {
        qNowEl.textContent = '当前生效:' + Q_LABEL[qMode] + '档 · 像素比 ' +
          curDPR.toFixed(2) + ' · 阴影 ' + (qShadow ? qShadow : '关') +
          (qMode === 'auto' ? ' · 阶梯 ' + (qTier + 1) + '/' + Q_TIERS.length : ' · 已锁定');
      }
      if (qMenu) {
        var opts = qMenu.querySelectorAll('[data-quality]');
        for (var i = 0; i < opts.length; i++) {
          var on = opts[i].getAttribute('data-quality') === qMode;
          opts[i].classList.toggle('on', on);
          opts[i].setAttribute('aria-checked', String(on));
        }
      }
    }
    function applyQuality() {
      var eff = qEffective();
      var nd = Math.min(window.devicePixelRatio || 1, eff.dpr);
      if (nd !== curDPR) { curDPR = nd; renderer.setPixelRatio(curDPR); }
      if (eff.shadow !== qShadow) {
        qShadow = eff.shadow;
        if (qShadow > 0) {
          sunLight.castShadow = true;
          if (sunLight.shadow.mapSize.x !== qShadow) {
            sunLight.shadow.mapSize.set(qShadow, qShadow);
            /* 贴图尺寸变了要扔掉旧阴影图,下一帧按新尺寸重建 */
            if (sunLight.shadow.map) { sunLight.shadow.map.dispose(); sunLight.shadow.map = null; }
          }
        } else {
          sunLight.castShadow = false;
        }
      }
      refreshQualityUI();
    }
    function setQualityMode(mode) {
      if (mode !== 'auto' && !Q_MANUAL[mode]) return;
      if (mode === 'auto' && qMode !== 'auto') {
        /* 手动 → 自动:从不高于当前生效组合的阶梯接手(均衡 1.0/512
           接阶梯 5 档 0.85/512),帧率有富余再逐级升回来,不跳变 */
        var eff = qEffective();
        qTier = Q_TIERS.length - 1;
        for (var i = 0; i < Q_TIERS.length; i++) {
          if (Q_TIERS[i].dpr <= eff.dpr && Q_TIERS[i].shadow <= eff.shadow) { qTier = i; break; }
        }
      }
      qMode = mode;
      qGoodStreak = 0;
      qLastChangeT = (typeof T === 'number' ? T : 0);   // 切档后升档冷却重新计,避免刚切自动就往上窜
      try { localStorage.setItem('marsQuality', qMode); } catch (e) {}
      applyQuality();
    }
    /* 对外只读状态 + 切档入口(探针/调试;菜单走同一条路) */
    MARS.quality = {
      get mode() { return qMode; },
      get tier() { return qTier; },
      get fps() { return Math.round(qFps); },
      get dpr() { return curDPR; },
      get shadow() { return qShadow; },
      setMode: setQualityMode
    };
    if (qBtn && qMenu) {
      /* 与小地图图层钮同例:pointerdown + click 双通道去重,
         移动端 WebKit 偶发吞合成 click 时点按仍必达 */
      var qLastEvt = -1e9;
      function qToggle(e) {
        if (e.timeStamp - qLastEvt < 400) return;
        qLastEvt = e.timeStamp;
        var open = qMenu.hidden;
        qMenu.hidden = !open;
        qBtn.setAttribute('aria-expanded', String(open));
        qBtn.classList.toggle('on', open);
        if (open) refreshQualityUI();
      }
      qBtn.addEventListener('pointerdown', qToggle);
      qBtn.addEventListener('click', qToggle);
      var qOpts = qMenu.querySelectorAll('[data-quality]');
      for (var qi = 0; qi < qOpts.length; qi++) {
        (function (opt) {
          var last = -1e9;
          function pick(e) {
            if (e.timeStamp - last < 400) return;
            last = e.timeStamp;
            setQualityMode(opt.getAttribute('data-quality'));
            /* 菜单保持打开:切完立刻能看帧率/像素比变成多少,点菜单外关闭 */
          }
          opt.addEventListener('pointerdown', pick);
          opt.addEventListener('click', pick);
        })(qOpts[qi]);
      }
      document.addEventListener('pointerdown', function (e) {
        if (qMenu.hidden) return;
        if (qMenu.contains(e.target) || qBtn.contains(e.target)) return;
        qMenu.hidden = true;
        qBtn.setAttribute('aria-expanded', 'false');
        qBtn.classList.remove('on');
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !qMenu.hidden) {
          qMenu.hidden = true;
          qBtn.setAttribute('aria-expanded', 'false');
          qBtn.classList.remove('on');
        }
      });
    }
    refreshQualityUI();

    /* ---------------- 火星时间引擎(真实 MTC + 太阳位置)---------------- */
    var mt = MARS.mt || null;
    var C_SUN_HIGH = new THREE.Color(0xffe8cc), C_SUN_LOW = new THREE.Color(0xff9a5e);
    var C_FOG_DAY = new THREE.Color(0xb7966d), C_FOG_NIGHT = new THREE.Color(0x150d0c);
    var C_FOG_STORM = new THREE.Color(0xa8642f);   // 沙尘暴尘幕色
    var _sunCol = new THREE.Color();
    var lastSun = null;

    var state = { mode: 'landing' };
    var shBucketCur = -1;   // 阴影视锥分档缓存(见渲染循环)
    var dom = renderer.domElement;

    /* ================= 环绕相机控制 ================= */
    var ctrl = {
      target: new THREE.Vector3(0, 3.2, 0),
      tTarget: new THREE.Vector3(0, 3.2, 0),
      theta: 0.72, phi: 1.30, radius: 58,
      tTheta: 0.72, tPhi: 1.30, tRadius: 58,
      minR: 6, maxR: 130,
      minPhi: 0.12, maxPhi: Math.PI * 0.495
    };
    function syncControlFromCamera() {
      ctrl.tTarget.copy(ctrl.target);
      var off = camera.position.clone().sub(ctrl.target);
      ctrl.radius = ctrl.tRadius = MARS.clamp(off.length(), ctrl.minR, ctrl.maxR);
      ctrl.phi = ctrl.tPhi = MARS.clamp(Math.acos(MARS.clamp(off.y / ctrl.radius, -1, 1)), ctrl.minPhi, ctrl.maxPhi);
      ctrl.theta = ctrl.tTheta = Math.atan2(off.x, off.z);
    }
    function applyCamera() {
      ctrl.target.lerp(ctrl.tTarget, 0.07);
      ctrl.theta += (ctrl.tTheta - ctrl.theta) * 0.09;
      ctrl.phi += (ctrl.tPhi - ctrl.phi) * 0.09;
      ctrl.radius += (ctrl.tRadius - ctrl.radius) * 0.09;
      var sp = Math.sin(ctrl.phi), cp = Math.cos(ctrl.phi);
      camera.position.set(
        ctrl.target.x + ctrl.radius * sp * Math.sin(ctrl.theta),
        ctrl.target.y + ctrl.radius * cp,
        ctrl.target.z + ctrl.radius * sp * Math.cos(ctrl.theta)
      );
      camera.lookAt(ctrl.target);
    }

    /* ================= 视锥活动门(性能)=================
     * 所有会动的东西(居民 / 狗 / 机器人 / 无人机 / 漫游车 /
     * 货船…)更新前先过这道门:在相机视锥内且距相机 ≤ range
     * (默认 80 m)才更新,否则整段冻结在上一姿态,回到视野内
     * 从冻结处继续(状态机不推进 = 巡逻不瞬移)。4 Hz 统一刷
     * 新(与远近分级同一节拍):每拍只算一次视锥,各实体按 key
     * 缓存当拍结论。豁免由调用方处理(被附身者、气闸互锁中
     * 的 EVA、着陆/开场动画驱动的东西);时钟 / 小地图 / 能量
     * 面板等界面更新不走这道门。 */
    var gateFrustum = new THREE.Frustum();
    var gateProjMtx = new THREE.Matrix4();
    var gateSphere = new THREE.Sphere();
    var gateCache = {};
    var gateTick = 0, gateTimer = 1;   // 初值 1:首帧即刷新一次
    var gateDebug = { dining: false, a2: false, dog: false, eva: false };
    function refreshGate() {
      camera.updateMatrixWorld();
      gateProjMtx.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      gateFrustum.setFromProjectionMatrix(gateProjMtx);
    }
    refreshGate();
    MARS.actorGate = function (key, pos, radius, range) {
      var c = gateCache[key];
      if (c && c.tick === gateTick) return c.active;
      var rr = range || 80;
      var dx = camera.position.x - pos.x, dy = camera.position.y - pos.y, dz = camera.position.z - pos.z;
      var active = false;
      if (dx * dx + dy * dy + dz * dz <= rr * rr) {
        gateSphere.center.copy(pos);
        gateSphere.radius = radius || 1.2;
        active = gateFrustum.intersectsSphere(gateSphere);
      }
      gateCache[key] = { tick: gateTick, active: active };
      if (Object.prototype.hasOwnProperty.call(gateDebug, key)) gateDebug[key] = active;
      return active;
    };

    /* ================= 第一人称(FPV)================= */
    var EYE = 1.62;
    var fpv = {
      on: false,
      pos: new THREE.Vector3(0, MARS.FLOOR_Y + EYE, 6),
      yaw: 0, pitch: -0.05,
      walkY: MARS.FLOOR_Y,
      keys: {},
      bob: 0
    };

    /* 可站立检测:返回地面高度,不可站立返回 null */
    function groundAt(x, z) {
      var Z = MARS.ZONES;
      if (!Z) return null;
      for (var i = 0; i < Z.circles.length; i++) {
        var c = Z.circles[i];
        var dx = x - c.x, dz = z - c.z;
        if (dx * dx + dz * dz < c.r * c.r) return MARS.FLOOR_Y;
      }
      for (var j = 0; j < Z.corridors.length; j++) {
        var s = Z.corridors[j];
        var vx = s.bx - s.ax, vz = s.bz - s.az;
        var L2 = vx * vx + vz * vz;
        var t = ((x - s.ax) * vx + (z - s.az) * vz) / L2;
        t = Math.max(0, Math.min(1, t));
        var px = s.ax + vx * t, pz = s.az + vz * t;
        if ((x - px) * (x - px) + (z - pz) * (z - pz) < s.hw * s.hw) return MARS.FLOOR_Y;
      }
      if (x * x + z * z < Z.outdoor.r * Z.outdoor.r) return MARS.terrainHeight(x, z);
      return null;
    }

    /* 碰撞:统一走 utils 的共用检测(室内家具 + 室外设施 + 气阀门)。
       h ≥ 0.8m 的障碍挡路(沙发/书架/补给箱/龙飞船…),矮障碍可迈过;
       关着的气阀门也挡路——走到门前感应自动开,稍等即可通过。 */
    function collideAt(x, z) {
      return !!MARS.hitObstacle(x, z, 0.35, { kind: 'person' });
    }

    function enterFPV() {
      if (intro) endIntro(true);
      if (state.mode !== 'explore' || fpv.on) return;
      if (possess.on) exitPossess(true);   // 附身/鸟瞰与漫游互斥(函数声明提升,定义在下方视角系统段)
      exitTop();
      exitSpace();
      exitSky();
      // 落点:环绕注视点(站不住则退回枢纽南门内侧)
      var gx = ctrl.tTarget.x, gz = ctrl.tTarget.z;
      if (groundAt(gx, gz) === null) { gx = 0; gz = 4.5; }
      fpv.walkY = MARS.FLOOR_Y;
      fpv.pos.set(gx, MARS.FLOOR_Y + EYE, gz);
      fpv.yaw = ctrl.theta;      // 保持当前朝向
      fpv.pitch = -0.04;
      fpv.on = true;
      viewMode = 'fpv'; syncViewBar();
      document.body.classList.add('fpv');
      MARS.ui.showTip('🚶 第一人称:WASD 移动 · Shift 疾跑 · 鼠标转头 · ESC/V 退出', 4000);
      if (dom.requestPointerLock) {
        try { dom.requestPointerLock(); } catch (e) { /* 拖拽模式兜底 */ }
      }
    }
    function exitFPV() {
      if (!fpv.on) return;
      fpv.on = false;
      document.body.classList.remove('fpv');
      if (document.exitPointerLock && document.pointerLockElement) document.exitPointerLock();
      // 环绕相机从头顶接管,看向前方
      var s = Math.sin(fpv.yaw), c = Math.cos(fpv.yaw);
      ctrl.tTarget.set(fpv.pos.x - s * 5, Math.max(1.0, fpv.pos.y - 1.0), fpv.pos.z - c * 5);
      ctrl.target.copy(ctrl.tTarget);
      ctrl.tRadius = 12; ctrl.tPhi = 1.2;
      ctrl.theta = ctrl.tTheta = fpv.yaw;
      ctrl.phi = ctrl.tPhi = 1.2;
      ctrl.radius = 24;
      camera.position.set(
        ctrl.target.x + 24 * Math.sin(1.2) * Math.sin(fpv.yaw),
        ctrl.target.y + 24 * Math.cos(1.2),
        ctrl.target.z + 24 * Math.sin(1.2) * Math.cos(fpv.yaw)
      );
      syncControlFromCamera();
      if (viewMode === 'fpv') viewMode = 'orbit';
      syncViewBar();
    }
    MARS.enterFPV = enterFPV;
    MARS.exitFPV = exitFPV;
    MARS.fpvRef = fpv;   // dome.js 的门感应扫描读它(访客=person,可开外门)

    /* FPV 输入 */
    window.addEventListener('keydown', function (e) {
      if (intro && state.mode === 'explore') endIntro(true);   // 任意按键跳过开场运镜
      if (state.mode !== 'explore') return;
      fpv.keys[e.code] = true;
      if (e.code === 'KeyV') { e.preventDefault(); fpv.on ? exitFPV() : enterFPV(); }
      /* 视角快捷键:Esc 退出附身;1/2/3/4/5 切视角(在输入框里打字时不抢) */
      if (e.code === 'Escape' && possess.on) { exitPossess(); return; }
      if (e.code === 'Escape' && spaceMode) { startSpaceDescent(); return; }   // 太空视角 Esc = 平滑下降返回地面
      if (e.code === 'Escape' && skyMode) { setView('orbit'); return; }        // 星空模式 Esc = 回到环绕视角
      var inField = e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA');
      if (!inField) {
        if (e.code === 'Digit1' || e.code === 'Numpad1') setView('orbit');
        else if (e.code === 'Digit2' || e.code === 'Numpad2') setView('fpv');
        else if (e.code === 'Digit3' || e.code === 'Numpad3') setView('entity');
        else if (e.code === 'Digit4' || e.code === 'Numpad4') setView('top');
        else if (e.code === 'Digit5' || e.code === 'Numpad5') setView('space');
        else if (e.code === 'Digit6' || e.code === 'Numpad6') setView('sky');
      }
    });
    window.addEventListener('keyup', function (e) { fpv.keys[e.code] = false; });
    document.addEventListener('pointerlockchange', function () {
      if (!document.pointerLockElement && fpv.on) exitFPV();
    });
    dom.addEventListener('mousemove', function (e) {
      if (!fpv.on) return;
      if (document.pointerLockElement === dom) {
        fpv.yaw -= e.movementX * 0.0024;
        fpv.pitch = MARS.clamp(fpv.pitch - e.movementY * 0.0022, -1.35, 1.35);
      }
    });

    /* ---- 手机 FPV(#6):虚拟摇杆 + 触摸拖动转视角 ----
     * 摇杆在 index.html 的 #joystick(仅 FPV + 触屏时 CSS 显示);
     * 转视角:FPV 中在画面上单指拖动 = 鼠标指针锁定的触屏等价物。 */
    fpv.joy = { x: 0, y: 0 };
    (function bindJoystick() {
      var joy = document.getElementById('joystick');
      var knob = document.getElementById('joyKnob');
      if (!joy || !knob) return;
      var jid = null;
      function setKnob(dx, dy) {
        knob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
      }
      function handle(e) {
        var rect = joy.getBoundingClientRect();
        var cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
        var dx = e.clientX - cx, dy = e.clientY - cy;
        var len = Math.hypot(dx, dy), max = rect.width / 2 - 6;
        if (len > max) { dx *= max / len; dy *= max / len; }
        fpv.joy.x = dx / max; fpv.joy.y = dy / max;
        setKnob(dx, dy);
      }
      joy.addEventListener('pointerdown', function (e) {
        jid = e.pointerId;
        try { joy.setPointerCapture(jid); } catch (err) { }
        handle(e);
        e.preventDefault();
      });
      joy.addEventListener('pointermove', function (e) { if (e.pointerId === jid) handle(e); });
      function release(e) {
        if (e.pointerId !== jid) return;
        jid = null; fpv.joy.x = 0; fpv.joy.y = 0; setKnob(0, 0);
      }
      joy.addEventListener('pointerup', release);
      joy.addEventListener('pointercancel', release);
    })();
    var lookDrag = false, lookX = 0, lookY = 0;
    dom.addEventListener('pointerdown', function (e) {
      if (fpv.on && e.pointerType === 'touch') { lookDrag = true; lookX = e.clientX; lookY = e.clientY; }
    });
    dom.addEventListener('pointermove', function (e) {
      if (!fpv.on || !lookDrag || e.pointerType !== 'touch') return;
      fpv.yaw -= (e.clientX - lookX) * 0.0052;
      fpv.pitch = MARS.clamp(fpv.pitch - (e.clientY - lookY) * 0.0048, -1.35, 1.35);
      lookX = e.clientX; lookY = e.clientY;
    });
    window.addEventListener('pointerup', function () { lookDrag = false; });
    window.addEventListener('pointercancel', function () { lookDrag = false; });

    function updateFPV(dt) {
      var f = 0, r = 0;
      if (fpv.keys['KeyW'] || fpv.keys['ArrowUp']) f++;
      if (fpv.keys['KeyS'] || fpv.keys['ArrowDown']) f--;
      if (fpv.keys['KeyD'] || fpv.keys['ArrowRight']) r++;
      if (fpv.keys['KeyA'] || fpv.keys['ArrowLeft']) r--;
      if (fpv.joy && (fpv.joy.x || fpv.joy.y)) { f += -fpv.joy.y; r += fpv.joy.x; }
      if (f || r) {
        var sp = (fpv.keys['ShiftLeft'] || fpv.keys['ShiftRight']) ? 6.8 : 3.6;
        var s = Math.sin(fpv.yaw), c = Math.cos(fpv.yaw);
        var mx = -s * f + c * r;
        var mz = -c * f - s * r;
        var len = Math.hypot(mx, mz);
        var mag = Math.min(1, len);              // 摇杆推幅 → 速度比例
        mx /= len; mz /= len;
        var step = sp * dt * mag;
        var nx = fpv.pos.x + mx * step;
        var nz = fpv.pos.z + mz * step;
        if (groundAt(nx, fpv.pos.z) !== null && !collideAt(nx, fpv.pos.z) &&
          !MARS.crossBlocked(fpv.pos.x, fpv.pos.z, nx, fpv.pos.z, { kind: 'person' })) fpv.pos.x = nx;   // 分轴滑墙 + 家具碰撞 + 内外分界(与实体同一套:只能经门进出增压区)
        if (groundAt(fpv.pos.x, nz) !== null && !collideAt(fpv.pos.x, nz) &&
          !MARS.crossBlocked(fpv.pos.x, fpv.pos.z, fpv.pos.x, nz, { kind: 'person' })) fpv.pos.z = nz;
        fpv.bob += dt * sp * 1.9;
      }
      var gy = groundAt(fpv.pos.x, fpv.pos.z);
      if (gy === null) gy = MARS.FLOOR_Y;
      fpv.walkY += (gy + EYE - fpv.walkY) * Math.min(1, dt * 10);
      fpv.pos.y = fpv.walkY + Math.sin(fpv.bob) * 0.035;
      camera.position.copy(fpv.pos);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(fpv.pitch, fpv.yaw, 0);
    }

    /* ================= 视角系统:环绕 / 漫游 / 实体第一视角 / 鸟瞰 / 太空俯瞰 =================
     * viewMode 是六种视角的唯一状态源:左上角 #viewBar 按钮与快捷键
     * 1–6 都走 setView;enterFPV/exitFPV/enterPossess/exitPossess/
     * enterTop/exitTop/enterSpace/exitSpace/enterSky/exitSky 各自维护
     * 进出并回写 viewMode,按钮高亮与实际视角永远一致。六种视角互斥,切换时
     * 先退出当前再进入目标。 */
    var viewMode = 'orbit';
    var viewBarBtns = document.querySelectorAll('#viewBar [data-view]');
    function syncViewBar() {
      for (var i = 0; i < viewBarBtns.length; i++) {
        var b = viewBarBtns[i];
        var on = b.getAttribute('data-view') === viewMode;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      }
    }

    /* ---- 鸟瞰:高空俯视看清各区布局。本质仍是环绕相机,只是把极角
       钳在近垂直区间、距离放宽到 175m;拖动转方位、滚轮/双指缩放
       照常。退出时恢复环绕的钳制范围。 ---- */
    var topMode = false;
    var CTRL_SAVE = null;
    function enterTop() {
      if (topMode) return;
      topMode = true;
      CTRL_SAVE = { minPhi: ctrl.minPhi, maxPhi: ctrl.maxPhi, minR: ctrl.minR, maxR: ctrl.maxR };
      ctrl.minPhi = 0.05; ctrl.maxPhi = 0.50; ctrl.minR = 25; ctrl.maxR = 175;
      ctrl.tTarget.set(0, 0, 0);
      ctrl.tPhi = 0.14;
      ctrl.tRadius = 118;
      viewMode = 'top'; syncViewBar();
      MARS.ui.showTip('🦅 鸟瞰视角:拖动旋转方位 · 滚轮/双指缩放 · 按 1 回到环绕视角', 4200);
    }
    function exitTop() {
      if (!topMode) return;
      topMode = false;
      if (CTRL_SAVE) {
        ctrl.minPhi = CTRL_SAVE.minPhi; ctrl.maxPhi = CTRL_SAVE.maxPhi;
        ctrl.minR = CTRL_SAVE.minR; ctrl.maxR = CTRL_SAVE.maxR;
        CTRL_SAVE = null;
      }
      if (ctrl.tPhi < 0.6) ctrl.tPhi = 1.15;
      if (viewMode === 'top') { viewMode = 'orbit'; syncViewBar(); }
    }

    /* ---- 太空视角:不再是瞬切高空,而是一段从地面逐渐上升、
       直至火星轨道高度的飞行。按 5 / 点「太空俯瞰」启动上升:
       镜头从当前机位沿三次贝塞尔曲线全程单调爬升(控制点高度
       按起点→终点高度等比内插,不先降后升),飞向一个能把整个
       火星球体框进画面的轨道观景点 —— 与开场星舰入轨段
       (PH0/PH1)同一套构图:按当前 fov/宽高比反推相机到球心
       距离,火星盘面占画面下部,轨道空间站只作为盘面附近的一
       个小亮点/小目标留在视野里,不再是环绕焦点。全程约 15 s,
       慢-快-慢缓动,途中 #spaceAlt 显示高度读数。到达后转为以
       火星球心方向为中心的环绕控制:拖动绕星球旋转、滚轮/双
       指缩放 4500–14000 m。按 1 / 再按 5 / Esc 启动约 18 s 的
       平滑下降,沿曲线飞回进入前保存的地面环绕机位
       (SPACE_HOME),不瞬切。飞行中拖动/滚轮/双指输入被屏蔽,
       setView 只接受 orbit/space(互相反向:上升中按 1/5/Esc
       转下降,下降中按 5 转上升)。exitSpace 仍是硬退出,供
       goTo / focusPoint / FPV / 附身等内部调用方即时接管镜头
       时使用。太空全程隐藏 planetBall(半径 5000 的俯瞰球会
       挡住火星球)与天空穹顶(相机在它之外会多出一块圆盘),
       与入轨段同理;下降落地 / 硬退出时恢复。雾距由渲染循环
       按 spaceMode + 相机离地距离渐变放远,相机远平面也在太
       空期间临时放宽(竖屏时观景点距球心可达 8000 m+)。 ---- */
    var spaceMode = false;
    var spaceFlight = null;      // {phase:'up'|'down', t, dur, p0..p3, l0, l1, look}
    var SPACE_HOME = null;       // 进入太空视角前的地面环绕状态快照(下降目的地)
    /* 空间站在 300 km 真实轨道上运行(starship.js 的
       MARS.depotOrbitPos,周期 113 分钟),SPACE_STATION 是它的
       本地镜像,进入太空视角时、上升途中持续从亮点刷新 —— 它
       只用来定观景点方向(让空间站留在盘面附近入画),不再是
       飞行终点或环绕中心。旧的低空点 (95,78,-105) 只是导览特
       写的集结示意位,不再作为太空视角的目的地。 */
    var SPACE_STATION = new THREE.Vector3(95, 78, -105);
    if (MARS.depotOrbitPos) SPACE_STATION.copy(MARS.depotOrbitPos);
    /* 火星球(mars.js marsBall):球心与半径,太空俯瞰的构图基准 */
    var SPACE_BC = new THREE.Vector3(0, -1530, -900);
    var SPACE_BR = 1900;
    var SPACE_LOOK = SPACE_BC.clone();   // 当前观景点的注视点(球心沿画面上方偏移,盘面落进画面下部)
    var spaceAltEl = document.getElementById('spaceAlt');
    var spaceAltTimer = 0;
    MARS.spaceRef = {              // 调试/探针用(与 possessRef/fpvRef 同例)
      isOn: function () { return spaceMode; },
      flight: function () { return spaceFlight; },
      station: SPACE_STATION
    };
    function spEase(u) { return u * u * u * (u * (u * 6 - 15) + 10); }   // smootherstep:慢-快-慢
    var _spPos = new THREE.Vector3(), _spLook = new THREE.Vector3();
    function spBezier(out, p0, p1, p2, p3, u) {
      var v = 1 - u;
      var w0 = v * v * v, w1 = 3 * v * v * u, w2 = 3 * v * u * u, w3 = u * u * u;
      out.set(
        p0.x * w0 + p1.x * w1 + p2.x * w2 + p3.x * w3,
        p0.y * w0 + p1.y * w1 + p2.y * w2 + p3.y * w3,
        p0.z * w0 + p1.z * w1 + p2.z * w2 + p3.z * w3
      );
      return out;
    }
    /* 观景点:与开场入轨段(PH0/PH1)同一套构图 —— 相机落在
       「球心 → 空间站」方向延长线上、按当前 fov/宽高比反推的
       距离处(rho = 盘面目标角半径,取占画面下部约 2/3 与当前
       宽高比能框全两者较小值),注视点沿画面上方偏移 drop,
       整颗火星盘面落进画面下部;空间站(轨道半径 2068,仅比球
       半径大 168)天然贴在盘面边缘附近入画,只是一个小亮点。
       方向 y 分量钳在 ≥0.30:空间站转到星球下方时相机不跟着
       钻到地表之下,仍从上方看整颗星球(此时站体在星球背面,
       物理上看不见,绕过来即重新入画)。 */
    var _mvDir = new THREE.Vector3(), _mvUp = new THREE.Vector3();
    function marsViewPos(outPos, outLook) {
      _mvDir.copy(SPACE_STATION).sub(SPACE_BC).normalize();
      if (_mvDir.y < 0.30) {
        _mvDir.y = 0.30;
        if (Math.hypot(_mvDir.x, _mvDir.z) < 0.2) _mvDir.z += 0.95;   // 站体恰在球心正下方时保住朝向基地方向
        _mvDir.normalize();
      }
      var vHalf = camera.fov * Math.PI / 360;
      var hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
      var rho = Math.min(0.335, Math.min(vHalf, hHalf) * 0.94);
      var distC = SPACE_BR / Math.sin(rho);            // 相机到球心距离
      outPos.copy(SPACE_BC).addScaledVector(_mvDir, distC);
      _mvUp.set(0, 1, 0).addScaledVector(_mvDir, -_mvDir.y);
      if (_mvUp.lengthSq() < 0.01) _mvUp.set(1, 0, 0).addScaledVector(_mvDir, -_mvDir.x);
      _mvUp.normalize();
      var drop = distC * Math.tan(vHalf - rho);        // 注视点抬到球心上方:星球落进画面下部(与入轨段同式)
      outLook.copy(SPACE_BC).addScaledVector(_mvUp, drop);
      return outPos;
    }
    function enterSpace() {
      if (spaceMode && !spaceFlight) return;                    // 已在轨道观景点环绕
      if (spaceFlight && spaceFlight.phase === 'up') return;   // 已在上升
      if (!SPACE_HOME) {
        SPACE_HOME = {
          target: ctrl.target.clone(), tTarget: ctrl.tTarget.clone(),
          theta: ctrl.theta, tTheta: ctrl.tTheta, phi: ctrl.phi, tPhi: ctrl.tPhi,
          radius: ctrl.radius, tRadius: ctrl.tRadius,
          minPhi: ctrl.minPhi, maxPhi: ctrl.maxPhi, minR: ctrl.minR, maxR: ctrl.maxR
        };
        CTRL_SAVE = { minPhi: ctrl.minPhi, maxPhi: ctrl.maxPhi, minR: ctrl.minR, maxR: ctrl.maxR };
      }
      spaceMode = true;
      MARS.depotShow = true;   // 太空全程:站体模型在轨道亮点处现身 —— 在观景点它只是盘面旁的一个小目标(常态它只是轨道上的一颗亮点)
      if (world.marsBall) world.marsBall.visible = true;   // 太空俯瞰全程:火星球体显示(它平时只在着陆轨道段出现)
      if (world.planetBall) world.planetBall.visible = false;   // 俯瞰球(半径 5000)会整个挡住火星球,太空期间藏起(与入轨段藏 near 同理)
      if (world.sky) world.sky.visible = false;   // 天空穹顶只罩着基地(半径 640),太空机位在它之外,免得在星球旁多出一块渐变圆盘(与入轨段同理)
      camera.far = 20000; camera.updateProjectionMatrix();   // 观景点距球心可达 8000 m+,远平面临时放宽,落地恢复 6000
      if (MARS.depotOrbitPos) SPACE_STATION.copy(MARS.depotOrbitPos);   // 观景点方向 = 亮点此刻的在轨方向
      viewMode = 'space'; syncViewBar();
      var dest = marsViewPos(new THREE.Vector3(), SPACE_LOOK);
      var p0 = camera.position.clone();
      var y0 = p0.y;
      var p1 = p0.clone();                                       // 先向基地轴线收拢着爬升
      p1.x *= 0.45; p1.z *= 0.45;
      p1.y = MARS.lerp(y0, dest.y, 0.30);                        // 控制点高度按起点→终点等比内插:全程单调上升,不先降后升
      var p2 = dest.clone().lerp(SPACE_BC, 0.45);                // 再沿球心→观景点走廊弧线飞出、减速停靠
      p2.y = MARS.lerp(y0, dest.y, 0.75);
      spaceFlight = {
        phase: 'up', t: 0, dur: 15, y0: y0,
        p0: p0, p1: p1, p2: p2, p3: dest,
        l0: ctrl.target.clone(), l1: SPACE_LOOK.clone(), look: ctrl.target.clone()
      };
      spaceAltTimer = 1;                                         // 首帧即刷高度读数
      if (spaceAltEl) spaceAltEl.classList.add('on');
      MARS.ui.showTip('🚀 正在上升至火星轨道 · 全程约 15 秒 · 抵达后可看整颗火星 · 途中按 1 / 5 / Esc 可随时下降返回', 5600);
    }
    function startSpaceDescent() {
      if (!spaceMode || !SPACE_HOME) return;
      if (spaceFlight && spaceFlight.phase === 'down') return;  // 已在下降
      var home = SPACE_HOME;
      var sp = Math.sin(home.phi), dest = new THREE.Vector3(
        home.target.x + home.radius * sp * Math.sin(home.theta),
        home.target.y + home.radius * Math.cos(home.phi),
        home.target.z + home.radius * sp * Math.cos(home.theta)
      );
      var p0 = camera.position.clone();
      var p1 = p0.clone().add(dest).multiplyScalar(0.5);         // 中途抬高成弧线,不贴地平飞
      p1.y = Math.max(p0.y, dest.y) + 110;
      var p2 = dest.clone(); p2.y += 55;                         // 末段从上方缓缓落回机位
      spaceFlight = {
        phase: 'down', t: 0, dur: 18,
        p0: p0, p1: p1, p2: p2, p3: dest,
        l0: (spaceFlight ? spaceFlight.look : ctrl.target).clone(),
        l1: home.tTarget.clone(), look: (spaceFlight ? spaceFlight.look : ctrl.target).clone()
      };
      spaceAltTimer = 1;
      if (spaceAltEl) spaceAltEl.classList.add('on');
      MARS.ui.showTip('🛬 正在下降返回地面 · 全程约 18 秒', 4200);
    }
    function finishSpaceAscent() {
      spaceFlight = null;
      if (spaceAltEl) spaceAltEl.classList.remove('on');
      /* 环绕中心 = 观景点注视点(球心沿画面上方偏移处,与上升终点
         的看向一致,接管不跳帧);缩放 4500 m(盘面近满框)–14000 m
         (整颗星球带大片星空);极角放宽到略过赤道面,可绕着星球
         转到侧面/上方看,最小半径已扣除注视点偏移,相机不会钻
         进星球内部 */
      ctrl.minPhi = 0.05; ctrl.maxPhi = 1.66; ctrl.minR = 4500; ctrl.maxR = 14000;
      ctrl.target.copy(SPACE_LOOK); ctrl.tTarget.copy(SPACE_LOOK);
      syncControlFromCamera();
      viewMode = 'space'; syncViewBar();
      MARS.ui.showTip('🔴 已抵达火星轨道:整颗火星尽收眼底,轨道空间站只是盘面旁的一个小亮点 · 拖动绕星球环绕 · 滚轮/双指缩放 · 按 1 / 5 / Esc 下降返回地面', 6800);
    }
    function finishSpaceDescent() {
      var home = SPACE_HOME;
      spaceFlight = null;
      spaceMode = false;
      MARS.depotShow = false;   // 回到地面:集结站体重新隐藏,天上只剩轨道亮点
      if (world.marsBall) world.marsBall.visible = false;   // 回到地面:火星球体重新隐藏(与着陆交接后的常态一致)
      if (world.planetBall) world.planetBall.visible = true;   // 俯瞰球恢复(地面/高空俯视的星球弧度靠它)
      if (world.sky) world.sky.visible = true;   // 天空穹顶恢复
      camera.far = 6000; camera.updateProjectionMatrix();   // 远平面恢复地面值
      if (spaceAltEl) spaceAltEl.classList.remove('on');
      if (home) {
        ctrl.minPhi = home.minPhi; ctrl.maxPhi = home.maxPhi;
        ctrl.minR = home.minR; ctrl.maxR = home.maxR;
        ctrl.target.copy(home.target); ctrl.tTarget.copy(home.tTarget);
        ctrl.theta = home.theta; ctrl.tTheta = home.tTheta;
        ctrl.phi = home.phi; ctrl.tPhi = home.tPhi;
        ctrl.radius = home.radius; ctrl.tRadius = home.tRadius;
      }
      SPACE_HOME = null; CTRL_SAVE = null;
      viewMode = 'orbit'; syncViewBar();
      MARS.ui.showTip('↩ 已回到地面环绕视角', 3000);
    }
    function updateSpaceFlight(dt) {
      var f = spaceFlight;
      if (!f) return;
      if (f.phase === 'up' && MARS.depotOrbitPos) {
        /* 上升途中归航:空间站在轨运行,观景点方向随亮点实时位置
           每帧刷新(15 s 内亮点只走约 0.8°,修正平滑;时间倍率调
           高时也跟得住);控制点高度同步按起点→当前终点高度等比
           内插重算,贝塞尔高度全程单调,不先降后升 */
        SPACE_STATION.copy(MARS.depotOrbitPos);
        marsViewPos(f.p3, SPACE_LOOK);
        f.l1.copy(SPACE_LOOK);
        f.p1.y = MARS.lerp(f.y0, f.p3.y, 0.30);
        f.p2.copy(f.p3).lerp(SPACE_BC, 0.45);
        f.p2.y = MARS.lerp(f.y0, f.p3.y, 0.75);
      }
      f.t += dt;
      var u = MARS.clamp(f.t / f.dur, 0, 1);
      spBezier(_spPos, f.p0, f.p1, f.p2, f.p3, spEase(u));
      var lu = MARS.clamp((u - 0.08) / 0.84, 0, 1);              // 视线略滞后于位移:先看基地缩小,再锁定火星盘面
      lu = lu * lu * (3 - 2 * lu);
      _spLook.lerpVectors(f.l0, f.l1, lu);
      f.look.copy(_spLook);
      camera.position.copy(_spPos);
      camera.lookAt(_spLook);
      ctrl.target.copy(_spLook); ctrl.tTarget.copy(_spLook);
      spaceAltTimer += dt;
      if (spaceAltEl && spaceAltTimer > 0.12) {
        spaceAltTimer = 0;
        var alt = Math.max(0, Math.round(camera.position.y));
        spaceAltEl.textContent = f.phase === 'up'
          ? '🚀 高度 ' + alt + ' m · 上升至火星轨道'
          : '🛬 高度 ' + alt + ' m · 下降返回地面';
      }
      if (u >= 1) {
        if (f.phase === 'up') finishSpaceAscent(); else finishSpaceDescent();
      }
    }
    function exitSpace() {
      if (!spaceMode && !spaceFlight) return;
      spaceFlight = null;
      spaceMode = false;
      MARS.depotShow = false;
      if (world.marsBall) world.marsBall.visible = false;   // 瞬切离开太空视角:火星球体同样收起
      if (world.planetBall) world.planetBall.visible = true;   // 俯瞰球 / 天空穹顶 / 远平面一并恢复
      if (world.sky) world.sky.visible = true;
      camera.far = 6000; camera.updateProjectionMatrix();
      SPACE_HOME = null;
      if (spaceAltEl) spaceAltEl.classList.remove('on');
      if (CTRL_SAVE) {
        ctrl.minPhi = CTRL_SAVE.minPhi; ctrl.maxPhi = CTRL_SAVE.maxPhi;
        ctrl.minR = CTRL_SAVE.minR; ctrl.maxR = CTRL_SAVE.maxR;
        CTRL_SAVE = null;
      }
      if (ctrl.tPhi < 0.6) ctrl.tPhi = 1.15;
      if (viewMode === 'space') { viewMode = 'orbit'; syncViewBar(); }
    }

    /* ---- 星空模式:站在基地南侧空地(6,24)抬头看天。相机位置
       固定在观测点(进入时约 2.2 s 平滑飞过去),朝向由拖动控制:
       yaw = −方位角、pitch = 高度角(与 FPV 同一约定),滚轮/双指
       改 fov 变焦(30–70)。标注/面板/3D 星表在 sky.js(MARS.skyUI),
       这里只管相机与视角状态;退出时按进入前快照恢复环绕机位
       (与 exitSpace 同例)。初始朝向:地球在天上就先看地球,其次
       火卫一,都没有就朝太阳落点方向(西)看暮光。 ---- */
    var skyMode = false;
    var SKY_HOME = null;
    var skyPos = new THREE.Vector3(6, 0, 24);       // y 进入时按地形重算
    var skyYaw = 0, skyPitch = 0.6, skyYawT = 0, skyPitchT = 0.6;
    var skyTrans = null;                            // {t, dur, from:Vector3}
    var skyFov = 58;
    function skyLookTarget(azDeg, elDeg) {
      var azR = -azDeg * Math.PI / 180;
      /* 就近等价角:避免从当前朝向绕远路转一圈 */
      while (azR - skyYawT > Math.PI) azR -= Math.PI * 2;
      while (azR - skyYawT < -Math.PI) azR += Math.PI * 2;
      skyYawT = azR;
      skyPitchT = MARS.clamp(elDeg * Math.PI / 180, -0.05, 1.45);
    }
    MARS.skyCam = {
      isOn: function () { return skyMode; },
      lookAt: function (azDeg, elDeg) { if (skyMode) skyLookTarget(azDeg, elDeg); }
    };
    function enterSky() {
      if (skyMode) return;
      if (intro) endIntro(true);
      if (fpv.on) exitFPV();
      if (possess.on) exitPossess(true);
      exitTop();
      exitSpace();
      if (MARS.ui.closeCard) MARS.ui.closeCard();
      if (MARS.ui.hideEntityMenu) MARS.ui.hideEntityMenu();
      SKY_HOME = {
        target: ctrl.target.clone(), tTarget: ctrl.tTarget.clone(),
        theta: ctrl.theta, tTheta: ctrl.tTheta, phi: ctrl.phi, tPhi: ctrl.tPhi,
        radius: ctrl.radius, tRadius: ctrl.tRadius, fov: camera.fov
      };
      skyMode = true;
      skyPos.set(6, (MARS.terrainHeight ? MARS.terrainHeight(6, 24) : 0) + 1.7, 24);
      /* 起始朝向 = 当前相机朝向(过渡不跳),目标朝向 = 第一个看点 */
      var dir = new THREE.Vector3();
      camera.getWorldDirection(dir);
      skyPitch = skyPitchT = Math.asin(MARS.clamp(dir.y, -1, 1));
      skyYaw = skyYawT = Math.atan2(-dir.x, -dir.z);
      var ss = MARS.skyState;
      if (ss && ss.earth && ss.earth.el > -2) skyLookTarget(ss.earth.az, Math.max(ss.earth.el, 6));
      else if (MARS.phobos && MARS.phobos.elevDeg > 0) skyLookTarget(MARS.phobos.azDeg, MARS.phobos.elevDeg);
      else if (lastSun) skyLookTarget(lastSun.azDeg, 26);
      skyTrans = { t: 0, dur: 2.2, from: camera.position.clone() };
      skyFov = camera.fov;
      viewMode = 'sky'; syncViewBar();
      document.body.classList.add('sky-on');
      if (MARS.skyUI) MARS.skyUI.activate();
      MARS.ui.showTip('🌌 星空模式:拖动画面环视天空 · 滚轮拉近 · 点右侧面板或天上的标注,直接看向那颗星', 5600);
    }
    function exitSky() {
      if (!skyMode) return;
      skyMode = false;
      skyTrans = null;
      if (MARS.skyUI) MARS.skyUI.deactivate();
      document.body.classList.remove('sky-on');
      camera.fov = SKY_HOME ? SKY_HOME.fov : 58;
      camera.updateProjectionMatrix();
      if (SKY_HOME) {
        var home = SKY_HOME;
        ctrl.target.copy(home.target); ctrl.tTarget.copy(home.tTarget);
        ctrl.theta = home.theta; ctrl.tTheta = home.tTheta;
        ctrl.phi = home.phi; ctrl.tPhi = home.tPhi;
        ctrl.radius = home.radius; ctrl.tRadius = home.tRadius;
        var sp = Math.sin(home.phi);
        camera.position.set(
          home.target.x + home.radius * sp * Math.sin(home.theta),
          home.target.y + home.radius * Math.cos(home.phi),
          home.target.z + home.radius * sp * Math.cos(home.theta)
        );
        SKY_HOME = null;
      }
      if (viewMode === 'sky') { viewMode = 'orbit'; syncViewBar(); }
    }
    function updateSkyCam(dt) {
      var k = Math.min(1, dt * 6);
      skyYaw += (skyYawT - skyYaw) * k;
      skyPitch += (skyPitchT - skyPitch) * k;
      if (skyTrans) {
        skyTrans.t += dt;
        var u = MARS.clamp(skyTrans.t / skyTrans.dur, 0, 1);
        var e = u * u * (3 - 2 * u);
        camera.position.lerpVectors(skyTrans.from, skyPos, e);
        if (u >= 1) skyTrans = null;
      } else {
        camera.position.copy(skyPos);
      }
      if (Math.abs(camera.fov - skyFov) > 0.05) {
        camera.fov += (skyFov - camera.fov) * Math.min(1, dt * 8);
        camera.updateProjectionMatrix();
      }
      camera.rotation.order = 'YXZ';
      camera.rotation.set(skyPitch, skyYaw, 0);
    }
    MARS.enterSkyMode = function () { setView('sky'); };
    MARS.exitSkyMode = exitSky;

    /* ---- 实体第一视角(附身):相机钉在被选中实体的头部高度与朝向,
       跟随其实时移动;WASD/方向键/虚拟摇杆接管驾驶——输入经
       MARS.possessDrive 交给 creatures.js 的附身分支(共用碰撞,不
       穿墙穿物、不穿其他实体);【2026-12-03 改】附身期间实体完全
       听操控者:松开按键只是原地停下待命,不再自动恢复巡逻走动;
       只有 Esc/按钮退出附身后,它才从当前位置自己走回巡逻路线。
       flip:模型面朝局部 -z(真人/狗)= true,+z(机器人)= false;
       eye/fwd:估算眼高与相机前置量(头部对象校验通过时改用真实
       头部坐标,见 updatePossess)。
       【2026-12-03 全员可驾驶】此前女孩(坐沙发)与阿铁(守灶台)
       是 move=false 的定点岗位,附身后按 WASD 纹丝不动,用户报
       障。现全部实体可驾驶:女孩被驾驶时起身离座、退出后自己
       走回沙发坐下;阿铁被驾驶时离灶、退出后自己开回灶台。
       【附身礼仪 2026-12-03】附身期间运动权限完全归操控者:实体
       不再按巡逻/值守状态机自行走动,松开按键就原地静止待命,
       只有退出附身(Esc/按钮)后才恢复巡逻/归队(creatures.js)。 ---- */
    var ENT_DEF = {
      astro1:   { obj: 'a1',     name: '基地女孩',            eye: 1.02, fwd: 0.26, flip: true,  move: true,  head: function () { return creatures.a1.userData.head; } },
      astro2:   { obj: 'a2',     name: '女队员 · 图书管理员', eye: 1.42, fwd: 0.24, flip: true,  move: true,  head: function () { return creatures.a2.userData.head; } },
      astro3:   { obj: 'a3',     name: '指挥官',              eye: 1.52, fwd: 0.24, flip: true,  move: true,  head: function () { return creatures.a3.userData.head; } },
      humanoid: { obj: 'aria',   name: 'ARIA · 人形助手',     eye: 1.50, fwd: 0.24, flip: false, move: true,  head: function () { return creatures.ariaHead; } },
      robot:    { obj: 'robot',  name: 'BOOPER · 家政机器人', eye: 0.74, fwd: 0.26, flip: false, move: true,  head: function () { return creatures.robotHead; } },
      dog:      { obj: 'dog',    name: '火星狗',              eye: 0.55, fwd: 0.34, flip: true,  move: true,  head: function () { return creatures.dogHead; } },
      eva:      { obj: 'eva',    name: 'EVA 出舱宇航员',      eye: 1.55, fwd: 0.26, flip: true,  move: true,  head: function () { return creatures.eva.userData.head; } },
      rover:    { obj: 'driver', name: '宇航员 · 巡逻车驾驶员', eye: 1.50, fwd: 0.26, flip: true,  move: true,  head: function () { return MARS.roverDriver ? MARS.roverDriver.userData.head : null; } },
      chef:     { obj: 'chef',   name: '阿铁 · 厨师机器人',   eye: 0.84, fwd: 0.26, flip: false, move: true,  head: function () { return creatures.chefHead; } },
      server:   { obj: 'server', name: '小跑 · 送餐机器人',   eye: 1.08, fwd: 0.26, flip: false, move: true,  head: function () { return creatures.serverHead; } }
    };
    var possess = { on: false, station: null, def: null, obj: null, yawOff: 0, lookYaw: null, pitch: -0.02, lastStation: null };
    MARS.possessDrive = { x: 0, z: 0 };
    MARS.possessKey = null;
    var possessName = document.getElementById('possessName');
    var _hv = new THREE.Vector3();

    function enterPossess(station) {
      var def = ENT_DEF[station];
      if (!def || state.mode !== 'explore') return false;
      var obj = creatures[def.obj];
      if (!obj) return false;
      if (creatures.possessEnter && !creatures.possessEnter(def.obj)) {
        MARS.ui.showTip('🧑‍🚀 EVA 正在通过维护间气阀互锁门,等他过完门再来进入他的视角', 3400);
        return false;
      }
      if (intro) endIntro(true);
      if (fpv.on) exitFPV();
      exitTop();
      exitSpace();
      exitSky();
      if (possess.on) exitPossess(true);
      if (MARS.ui.closeCard) MARS.ui.closeCard();
      if (MARS.ui.hideEntityMenu) MARS.ui.hideEntityMenu();
      possess.on = true;
      possess.station = station;
      possess.def = def;
      possess.obj = obj;
      possess.yawOff = 0;
      possess.lookYaw = obj.rotation.y + (def.flip ? 0 : Math.PI);   // 相机朝向独立初始化(与实体朝向解耦,见 updatePossess)
      possess.pitch = -0.02;
      possess.lastStation = station;
      MARS.possessKey = def.obj;
      MARS.possessDrive.x = 0; MARS.possessDrive.z = 0;
      document.body.classList.add('possess');
      if (possessName) possessName.textContent = '🎥 第一视角 · ' + def.name;
      viewMode = 'entity'; syncViewBar();
      MARS.ui.showTip('🎥 已进入' + def.name + '的第一视角:WASD / 方向键驾驶(松开即停,附身期间它不会自己走动) · 拖动画面转头 · Esc 退出后恢复巡逻', 4600);
      return true;
    }
    function exitPossess(silent) {
      if (!possess.on) return;
      var def = possess.def, obj = possess.obj;
      possess.on = false;
      possess.lookYaw = null;
      MARS.possessKey = null;
      MARS.possessDrive.x = 0; MARS.possessDrive.z = 0;
      if (creatures.possessExit) creatures.possessExit(def.obj);
      document.body.classList.remove('possess');
      /* 环绕相机从实体身后上方接管,看着它自己回去继续巡逻 */
      ctrl.tTarget.set(obj.position.x, Math.max(1.2, obj.position.y + 1.3), obj.position.z);
      ctrl.target.copy(ctrl.tTarget);
      ctrl.tTheta = obj.rotation.y + (def.flip ? 0 : Math.PI) + 0.7;
      ctrl.theta = ctrl.tTheta;
      ctrl.tPhi = ctrl.phi = 1.15;
      ctrl.tRadius = 11;
      ctrl.radius = 16;
      camera.position.set(
        ctrl.target.x + 16 * Math.sin(1.15) * Math.sin(ctrl.theta),
        ctrl.target.y + 16 * Math.cos(1.15),
        ctrl.target.z + 16 * Math.sin(1.15) * Math.cos(ctrl.theta)
      );
      syncControlFromCamera();
      viewMode = 'orbit'; syncViewBar();
      if (!silent) MARS.ui.showTip('↩ 已退出第一视角 · ' + def.name + '会自己回去继续巡逻', 3200);
    }
    MARS.enterPossess = enterPossess;
    MARS.exitPossess = exitPossess;
    MARS.possessRef = possess;
    var possessExitBtn = document.getElementById('possessExit');
    if (possessExitBtn) possessExitBtn.addEventListener('click', function () { exitPossess(); });

    function updatePossess() {
      var def = possess.def, obj = possess.obj;
      var f = 0, r = 0;
      if (fpv.keys['KeyW'] || fpv.keys['ArrowUp']) f++;
      if (fpv.keys['KeyS'] || fpv.keys['ArrowDown']) f--;
      if (fpv.keys['KeyD'] || fpv.keys['ArrowRight']) r++;
      if (fpv.keys['KeyA'] || fpv.keys['ArrowLeft']) r--;
      if (fpv.joy && (fpv.joy.x || fpv.joy.y)) { f += -fpv.joy.y; r += fpv.joy.x; }
      /* 【修「按 W 视角转圈」2026-12-03】相机偏航与实体朝向解耦:
       * lookYaw 是附身期间独立维护的相机朝向(enterPossess 按实体
       * 当前朝向初始化,之后只有拖动能改),不再每帧从 obj.rotation.y
       * 反推。旧写法是闭环:possessStep 把实体朝驱动方向转 → 相机
       * 跟着实体转 → 驱动方向又由相机算 → 实体再转……只要实体朝
       * 向被状态机/碰撞/模型标定差半拍改写,闭环就正反馈成原地转
       * 圈、W 不再是前进。现在实体只负责朝相机看的方向走,它的
       * 转身不再反过来转相机,W 永远朝屏幕前方 */
      var lookYaw = (possess.lookYaw !== null && possess.lookYaw !== undefined)
        ? possess.lookYaw
        : obj.rotation.y + (def.flip ? 0 : Math.PI) + possess.yawOff;
      var s = Math.sin(lookYaw), c = Math.cos(lookYaw);
      if (def.move) {
        var mx = -s * f + c * r, mz = -c * f - s * r;
        var len = Math.hypot(mx, mz);
        if (len > 1) { mx /= len; mz /= len; }
        MARS.possessDrive.x = mx; MARS.possessDrive.z = mz;
      } else {
        MARS.possessDrive.x = 0; MARS.possessDrive.z = 0;
      }
      /* 相机锚点:优先用头部对象的真实世界坐标(真人模型换装后仍准);
         校验不过时(EVA 换上 NASA 模型后旧 head 已脱离场景)退回眼高估算 */
      var ax = obj.position.x, ay = obj.position.y + def.eye, az = obj.position.z, fwd = def.fwd;
      var headObj = null;
      try { headObj = def.head(); } catch (e) { headObj = null; }
      if (headObj) {
        headObj.updateWorldMatrix(true, false);
        _hv.setFromMatrixPosition(headObj.matrixWorld);
        var hdx = _hv.x - obj.position.x, hdz = _hv.z - obj.position.z;
        if (hdx * hdx + hdz * hdz < 0.36 && _hv.y > obj.position.y + 0.3 && _hv.y < obj.position.y + 2.2) {
          ax = _hv.x; ay = _hv.y + 0.03; az = _hv.z; fwd = 0.14;
        }
      }
      camera.position.set(ax - s * fwd, ay, az - c * fwd);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(possess.pitch, lookYaw, 0);
    }

    /* 附身转头:在画布上拖动(鼠标/单指触摸)= 转头,与 FPV 触屏拖动同手感 */
    var pDrag = false, pX = 0, pY = 0;
    dom.addEventListener('pointerdown', function (e) {
      if (!possess.on) return;
      pDrag = true; pX = e.clientX; pY = e.clientY;
    });
    dom.addEventListener('pointermove', function (e) {
      if (!possess.on || !pDrag) return;
      var k = e.pointerType === 'touch' ? 0.0052 : 0.0038;
      if (possess.lookYaw === null || possess.lookYaw === undefined) {
        possess.lookYaw = possess.obj.rotation.y + (possess.def.flip ? 0 : Math.PI) + possess.yawOff;
      }
      possess.lookYaw -= (e.clientX - pX) * k;   // 拖动改的是独立相机朝向,不再经实体中转
      possess.pitch = MARS.clamp(possess.pitch - (e.clientY - pY) * k * 0.92, -1.25, 1.25);
      pX = e.clientX; pY = e.clientY;
    });
    window.addEventListener('pointerup', function () { pDrag = false; });
    window.addEventListener('pointercancel', function () { pDrag = false; });

    /* ---- 视角切换总入口(视角栏按钮 / 快捷键 1–5 共用)---- */
    function setView(mode) {
      if (state.mode !== 'explore') return;
      if (intro) endIntro(true);
      /* 太空飞行途中只接受 orbit/space(互相反向),其他视角等落地/到站后再切 */
      if (spaceFlight && mode !== 'space' && mode !== 'orbit') {
        MARS.ui.showTip(spaceFlight.phase === 'up'
          ? '🚀 上升中 · 按 1 / 5 / Esc 可改为下降返回'
          : '🛬 下降中 · 马上就到地面', 2600);
        return;
      }
      if (skyMode && mode !== 'sky') exitSky();   // 离开星空模式:先恢复环绕机位再进目标视角
      if (mode === 'sky') {
        if (!skyMode) enterSky();
        return;
      }
      if (mode === 'fpv') {
        if (fpv.on) return;
        if (possess.on) exitPossess(true);
        exitTop();
        exitSpace();
        enterFPV();
      } else if (mode === 'entity') {
        if (possess.on) return;
        if (!possess.lastStation) {
          MARS.ui.showTip('👆 先点选一个人或机器人,在弹出菜单里选「进入第一视角」', 4200);
          return;
        }
        enterPossess(possess.lastStation);
      } else if (mode === 'top') {
        if (topMode) return;
        if (fpv.on) exitFPV();
        if (possess.on) exitPossess(true);
        exitSpace();
        enterTop();
      } else if (mode === 'space') {
        if (spaceFlight && spaceFlight.phase === 'down') { enterSpace(); return; }   // 下降中再按 5:从当前位置反向重新上升
        if (spaceFlight) { startSpaceDescent(); return; }       // 上升中再按 5:与按 1 / Esc 相同,从当前机位平滑反向下降
        if (spaceMode) { startSpaceDescent(); return; }          // 已在轨道环绕时再按 5:平滑下降返回地面
        if (fpv.on) exitFPV();
        if (possess.on) exitPossess(true);
        exitTop();
        enterSpace();
      } else {
        /* orbit:太空视角(飞行中/太空环绕中)按 1 = 平滑下降返回,不瞬切 */
        if (spaceMode) { startSpaceDescent(); return; }
        if (fpv.on) exitFPV();
        if (possess.on) exitPossess(true);
        exitTop();
        exitSpace();
        viewMode = 'orbit'; syncViewBar();
      }
    }
    MARS.setView = setView;
    for (var vbi = 0; vbi < viewBarBtns.length; vbi++) {
      viewBarBtns[vbi].addEventListener('click', function () {
        setView(this.getAttribute('data-view'));
      });
    }

    /* 双击 / 双 tap 聚焦(ui.js 调用):镜头飞到命中点近处看细节 */
    MARS.focusPoint = function (p) {
      if (!p || state.mode !== 'explore') return;
      if (fpv.on) exitFPV();
      if (possess.on) exitPossess(true);
      exitTop();
      exitSpace();
      exitSky();
      ctrl.tTarget.set(p.x, MARS.clamp(p.y, 0.4, 12), p.z);
      ctrl.tRadius = 11;
      viewMode = 'orbit'; syncViewBar();
      MARS.ui.showTip('🎯 已聚焦 · 拖动环绕 / 滚轮缩放看细节', 2600);
    };

    /* ---------------- 视角传送(小地图 / 导览卡共用)---------------- */
    MARS.goTo = function (id) {
      var poi = null;
      for (var i = 0; i < MARS.POI.length; i++) {
        if (MARS.POI[i].id === id) { poi = MARS.POI[i]; break; }
      }
      if (!poi) return;
      if (fpv.on) exitFPV();
      if (possess.on) exitPossess(true);
      exitTop();
      exitSpace();
      exitSky();
      viewMode = 'orbit'; syncViewBar();
      /* 金星轨道空间站:地面视角不可见(starship.js 默认隐藏整组),
       * 只有导览飞到这里才切进特写镜头并显示站体;飞往任何其他
       * POI 时自动退出特写、重新隐藏。 */
      MARS.venusCloseup = (id === 'venus');
      /* 火星轨道空间站同理:常态只是绕火星球运行的一颗亮点,精细
       * 站体只在导览特写里出现(角标注明真实轨道数据);飞往任何
       * 其他 POI 时退出特写、重新隐藏。 */
      MARS.depotCloseup = (id === 'depot');
      var cuBadge = document.getElementById('closeupBadge');
      if (cuBadge) {
        cuBadge.textContent = MARS.depotCloseup
          ? '🔭 特写镜头 · 非实际位置 —— 空间站真实轨道:300 km · 3.41 km/s · 周期 113 分钟'
          : '🔭 特写镜头 · 非地面视角比例';
        cuBadge.classList.toggle('on', MARS.venusCloseup || MARS.depotCloseup);
      }
      if (MARS.venusCloseup) {
        MARS.ui.showTip('🔭 特写镜头 · 非地面视角比例 —— 从基地地面看,金星只是一个小亮点,晨星站不可见', 5200);
      }
      if (MARS.depotCloseup) {
        MARS.ui.showTip('🔭 特写镜头 —— 空间站本体在 300 km 真实轨道上只是一颗移动亮点,这里是它的集结特写', 5200);
      }
      ctrl.tTarget.set(poi.look[0], poi.look[1], poi.look[2]);
      ctrl.tRadius = poi.radius;
      var d = poi.theta - ctrl.theta;
      d = ((d % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI;
      ctrl.tTheta = ctrl.theta + d;
      ctrl.tPhi = 1.15;
    };

    /* ---------------- 环绕输入:拖拽 / 滚轮 / 双指 ---------------- */
    var drag = false, lastX = 0, lastY = 0, pinchDist = 0;
    dom.addEventListener('pointerdown', function (e) {
      if (intro) endIntro(true);   // 点击画面跳过开场运镜
      drag = true; lastX = e.clientX; lastY = e.clientY;
      try { dom.setPointerCapture(e.pointerId); } catch (err) { }
    });
    dom.addEventListener('pointermove', function (e) {
      if (!drag || state.mode !== 'explore' || fpv.on || possess.on || spaceFlight) return;
      var dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (skyMode) {   // 星空模式:拖动 = 转头环视(与 FPV 触屏拖动同手感)
        skyYawT -= dx * 0.0042;
        skyPitchT = MARS.clamp(skyPitchT - dy * 0.0036, -0.05, 1.45);
        return;
      }
      ctrl.tTheta -= dx * 0.0042;
      ctrl.tPhi = MARS.clamp(ctrl.tPhi - dy * 0.0036, ctrl.minPhi, ctrl.maxPhi);
    });
    window.addEventListener('pointerup', function () { drag = false; });
    dom.addEventListener('wheel', function (e) {
      if (intro) endIntro(true);   // 滚轮跳过开场运镜
      if (state.mode !== 'explore' || fpv.on || possess.on || spaceFlight) return;
      e.preventDefault();
      if (skyMode) { skyFov = MARS.clamp(skyFov * (1 + e.deltaY * 0.0011), 30, 70); return; }   // 星空模式:滚轮变焦
      ctrl.tRadius = MARS.clamp(ctrl.tRadius * (1 + e.deltaY * 0.0011), ctrl.minR, ctrl.maxR);
    }, { passive: false });
    dom.addEventListener('touchmove', function (e) {
      if (state.mode !== 'explore' || fpv.on || possess.on || spaceFlight || e.touches.length !== 2) return;
      e.preventDefault();
      var d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      if (pinchDist) {
        if (skyMode) skyFov = MARS.clamp(skyFov * (pinchDist / d), 30, 70);   // 星空模式:双指变焦
        else ctrl.tRadius = MARS.clamp(ctrl.tRadius * (pinchDist / d), ctrl.minR, ctrl.maxR);
      }
      pinchDist = d;
    }, { passive: false });
    dom.addEventListener('touchend', function () { pinchDist = 0; });

    /* ---------------- 开场运镜:着陆后镜头缓缓拉近指挥官 ---------------- */
    var intro = null;
    var _introLook = new THREE.Vector3();
    var INTRO_TO = new THREE.Vector3(4.6, 2.9, 9.0);   // 终点机位(hub 内,指挥官东南侧)
    var _a3Head = new THREE.Vector3();
    function a3HeadWorld(out) {                        // 动态取指挥官头盔世界坐标(模型改尺寸也不怕)
      var a3 = creatures.a3;
      if (!a3 || !a3.userData.head) return out.set(0, 2.2, 0);
      a3.userData.head.getWorldPosition(out);
      return out;
    }
    function startIntro() {
      if (!creatures.a3) return false;
      intro = {
        t: 0, hold: 0.55, dur: 5.6,
        fromPos: camera.position.clone(),
        fromLook: ctrl.target.clone(),
        toPos: INTRO_TO,
        toLook: a3HeadWorld(new THREE.Vector3())
      };
      document.body.classList.add('intro');   // 运镜期间 showTip 总闸保持关闭(见 ui.js)
      MARS.ui.showTip('🧑‍🚀 指挥官在中央枢纽向你招手 · 点击画面可跳过运镜', 6000);
      return true;
    }
    function endIntro(jump) {
      if (!intro) return;
      if (jump) camera.position.copy(intro.toPos);
      a3HeadWorld(_a3Head);
      ctrl.target.copy(_a3Head);
      ctrl.tTarget.copy(ctrl.target);
      syncControlFromCamera();
      intro = null;
      document.body.classList.remove('intro');   // 运镜结束,showTip 总闸打开(其后的操作提示正常弹)
      /* 迎宾时刻:镜头已拉近到指挥官面前(自然飞抵与点击跳过同路,
       * 跳过也是瞬间切到迎宾特写)—— 指挥官开口欢迎:预录语音由
       * sound.js 播放(只播一次、跟随环境声开关),头顶气泡同步
       * 显示同一句台词,时长盖住 5.8 s 语音 */
      if (MARS.sound && MARS.sound.playWelcome) MARS.sound.playWelcome();
      if (MARS.ui && MARS.ui.sayLine) MARS.ui.sayLine('astro3', '👨‍🚀 指挥官', '欢迎我尊贵的朋友们来到五月花号火星基地', 6600);
    }
    function updateIntro(dt) {
      intro.t += dt;
      var u = MARS.clamp((intro.t - intro.hold) / intro.dur, 0, 1);
      var e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;   // easeInOutCubic
      camera.position.lerpVectors(intro.fromPos, intro.toPos, e);
      _introLook.lerpVectors(intro.fromLook, intro.toLook, Math.min(1, e * 1.15));
      camera.lookAt(_introLook);
      if (u >= 1) {
        endIntro(false);
        MARS.ui.showTip('🖱 拖拽旋转 · 滚轮缩放 · 点击设施 · 左侧视角栏可切换视角', 10000);
      }
    }

    /* ---------------- UI 装配 ---------------- */
    /* 真实 3D 模型层(NASA 官方 GLB,异步替换/陈列;失败自动保留程序版) */
    if (MARS.loadRealModels) MARS.loadRealModels({ scene: scene, creatures: creatures });

    MARS.ui.init({ camera: camera, dom: dom });
    /* earth sprite 自带 userData.station,会被下面的 traverse 自动收进来,无需单列 */
    var clickables = [dome.group, living.group, library.group, cinema.group,
      greenhouse.group, dining.group, gym.group, creatures.group, rover.group, base.group];
    scene.traverse(function (o) {
      if (o.userData && o.userData.station) clickables.push(o);
    });
    MARS.ui.register(clickables);
    MARS.minimap.init({ camera: camera, ctrl: ctrl });
    // 小地图图层开关:⚡电网 / 💧管网(走向与能源屏馈线页同源)。
    // 点按走 pointerdown + click 双通道去重:移动端 WebKit/WKWebView 上
    // 个别点按的合成 click 会被手势识别吞掉(表现为"选中后再点关不掉"),
    // pointerdown 必达;同一次点按随后到达的 click 按时间戳去重,只翻转一次。
    // 键盘 Enter/空格只有 click、鼠标两通道都有,都只生效一次。
    [['btnGridLayer', 'grid'], ['btnPipeLayer', 'pipes']].forEach(function (pair) {
      var btn = document.getElementById(pair[0]);
      if (!btn) return;
      var lastEvt = -1e9;
      function onToggle(e) {
        if (e.timeStamp - lastEvt < 400) return;
        lastEvt = e.timeStamp;
        var st = MARS.minimap.toggleLayer(pair[1]);
        btn.classList.toggle('on', pair[1] === 'grid' ? st.grid : st.pipes);
        btn.setAttribute('aria-pressed', String(pair[1] === 'grid' ? st.grid : st.pipes));
      }
      btn.addEventListener('pointerdown', onToggle);
      btn.addEventListener('click', onToggle);
    });
    /* ---------------- 状态机 ---------------- */
    var errors = [];
    window.addEventListener('error', function (e) {
      errors.push(String(e.message || e));
    });
    var PROBE = QS.get('probe') === '1';
    var landing = MARS.playLanding({
      scene: scene, camera: camera, renderer: renderer,
      world: world, base: base, ship: landShip, starship: starship,
      onDone: function () {
        state.mode = 'explore';
        cullStaggerStart = T;   // 分级翻转错峰窗口从交接这一刻起算(见 updateCulling)
        mmTimer = -0.9;         // 小地图首绘推迟到交接后约 1 s:不与 UI 淡入、首批分级翻转挤在同一帧
        syncControlFromCamera();
        document.body.classList.add('explore');
        // 调试/直达:?goto=兴趣点 id(greenhouse / works / oxygen …),着陆后镜头直接飞过去
        var goParam = QS.get('goto');
        if (goParam && MARS.goTo) {
          MARS.goTo(goParam);
          MARS.ui.showTip('🖱 拖拽旋转 · 滚轮缩放 · 点击设施 · 左侧视角栏可切换视角', 10000);
        } else if (QS.get('intro') !== '0' && startIntro()) {
          /* 开场运镜进行中;结束时自动提示操作技巧 */
        } else {
          MARS.ui.showTip('🖱 拖拽旋转 · 滚轮缩放 · 点击设施 · 左侧视角栏可切换视角', 10000);
        }
        /* 调试:?cam=x,y,z&look=x,y,z 直接钉机位(近景截图/验收用;不受环绕 minR 限制,与 goto 同用时后设覆盖) */
        var qs = QS;
        var camP = qs.get('cam'), lookP = qs.get('look');
        if (camP && lookP) {
          var cv = camP.split(',').map(Number), lv = lookP.split(',').map(Number);
          var ok3 = function (a) { return a.length === 3 && a.every(isFinite); };
          if (ok3(cv) && ok3(lv)) {
            ctrl.minR = 0.3;
            ctrl.target.set(lv[0], lv[1], lv[2]); ctrl.tTarget.copy(ctrl.target);
            var camOff = new THREE.Vector3(cv[0], cv[1], cv[2]).sub(ctrl.target);
            ctrl.radius = ctrl.tRadius = Math.max(0.3, camOff.length());
            ctrl.phi = ctrl.tPhi = MARS.clamp(Math.acos(MARS.clamp(camOff.y / ctrl.radius, -1, 1)), ctrl.minPhi, ctrl.maxPhi);
            ctrl.theta = ctrl.tTheta = Math.atan2(camOff.x, camOff.z);
          }
        }
        if (PROBE) {
          /* 探针每秒刷新 title(不只写一次),自动化用 dump-dom 时能看到最新状态 */
          var writeProbe = function () {
            var d = window.__MARS_DEBUG;
            var dg = MARS.creatures && MARS.creatures._dg;
            document.title = 'PROBE:' + JSON.stringify({
              state: d ? d.state : 'n/a',
              sceneObjects: d ? d.scene.children.length : -1,
              zones: !!(MARS.ZONES && MARS.ZONES.circles),
              poi: (MARS.POI || []).length,
              fpvApi: typeof MARS.enterFPV,
              view: viewMode,
              spc: spaceFlight ? (spaceFlight.phase + Math.round(spaceFlight.t)) : (spaceMode ? 'mars' : 'off'),
              sky: skyMode ? 'on' : 'off',
              earth: (MARS.skyState && MARS.skyState.earth) ? (Math.round(MARS.skyState.earth.el) + 'deg/' + MARS.skyState.earth.mag.toFixed(1) + 'mag/' + (MARS.skyState.earth.ew || '')) : 'off',
              camY: Math.round(camera.position.y),
              possess: possess.on ? possess.station : '',
              minimap: typeof (MARS.minimap && MARS.minimap.update),
              mt: !!(window.MARS && MARS.mt),
              sun: lastSun ? (Math.round(lastSun.elevDeg) + 'deg Ls' + Math.round(lastSun.ls) + ' MTC' + MARS.mt.fmtHM(lastSun.mtc)) : 'off',
              robot: !!(MARS.creatures && MARS.creatures.robot),
              crew: !!(MARS.creatures && MARS.creatures.a3 && MARS.creatures.aria),
              eva: !!(MARS.creatures && MARS.creatures.eva),
              energy: MARS.energy ? ('N' + MARS.energy.nuclearKW.toFixed(1) + '/S' + MARS.energy.solarKW.toFixed(1) + '/SOC' + MARS.energy.soc.toFixed(0)) : 'off',
              comm: MARS.comm ? (MARS.comm.mode + '/' + Math.round(MARS.comm.strength * 100) + (MARS.comm.tx ? '/tx' : '')) : 'off',
              truck: MARS.roverState ? (MARS.roverState.driver + '/door' + Math.round(MARS.roverState.door * 100)) : 'off',
              ship: MARS.starshipState ? (MARS.starshipState.ship + '/c' + MARS.starshipState.cycle) : 'off',
              venusCU: MARS.starshipState ? (MARS.starshipState.venusCU ? 1 : 0) : 'off',
              landship: landShip ? (landShip.group.visible ? 'fly' : 'parked') : 'off',
              storm: MARS.dustStorm ? MARS.dustStorm.factor.toFixed(2) : 'off',
              models: MARS.realModels ? ('eva' + (MARS.realModels.eva ? 1 : 0) + '/ing' + (MARS.realModels.ingenuity ? 1 : 0) + (MARS.realModels.error ? '/err' + MARS.realModels.error : '')) : 'off',
              vis: 'glass' + (dome.glassMats ? dome.glassMats.length : 0) +
                '/pool' + (dome.pools ? dome.pools.length : 0) +
                '/fine' + (world.fineDust ? world.fineDust.geometry.attributes.position.count : 0) +
                '/halo' + (world.sunHalo ? 1 : 0) +
                '/sh' + sunLight.shadow.mapSize.x + '/drone' + (drone ? 1 : 0),
              phobos: MARS.phobos ? (Math.round(MARS.phobos.elevDeg) + 'deg') : 'off',
              growth: MARS.greenhouseGrowth ? MARS.greenhouseGrowth.stage : 'off',
              leap: MARS.mt && MARS.mt.leapConfig ? MARS.mt.leapConfig.taiUtc : 'off',
              perf: 'q:' + qMode + '/t' + qTier + '/dpr' + curDPR + '/sh' + qShadow + '/fps' + Math.round(qFps) + '/degIn' + interiorZones.filter(function (z) { return z.far; }).length + '/degAct' + cullActors.filter(function (a) { return a.far; }).length,
              gate: 'din' + (gateDebug.dining ? 1 : 0) + '/a2' + (gateDebug.a2 ? 1 : 0) + '/dog' + (gateDebug.dog ? 1 : 0) + '/eva' + (gateDebug.eva ? 1 : 0),
              obstacles: (MARS.ZONES && MARS.ZONES.obstacles) ? MARS.ZONES.obstacles.length : 0,
              doors: (MARS.ZONES && MARS.ZONES.doors) ? MARS.ZONES.doors.length : 0,
              lock: (typeof MARS.doorState === 'function') ? (Math.round(MARS.doorState('suitOut') * 100) + '/' + Math.round(MARS.doorState('suitIn') * 100)) : 'off',
              evaPos: (MARS.creatures && MARS.creatures.eva) ? (Math.round(MARS.creatures.eva.position.x * 10) / 10 + ',' + Math.round(MARS.creatures.eva.position.z * 10) / 10) : 'n/a',
              ariaPos: (MARS.creatures && MARS.creatures.aria) ? (Math.round(MARS.creatures.aria.position.x * 10) / 10 + ',' + Math.round(MARS.creatures.aria.position.z * 10) / 10) : 'n/a',
              dog: dg ? (dg.mode + ' k=' + dg.k.toFixed(2) + ' i=' + dg.i) : 'n/a',
              shift: (MARS.creatures && MARS.creatures._sh) ? (MARS.creatures._sh.duty + (MARS.creatures._sh.swapping ? '/swap' : '') + '/' + (MARS.creatures._cd ? MARS.creatures._cd.mode : '?') + '/' + (MARS.creatures._ar ? MARS.creatures._ar.mode : '?')) : 'off',
              dine: !!(dining && dining.group),
              server: (MARS.creatures && MARS.creatures.server) ? (Math.round(MARS.creatures.server.position.x * 10) / 10 + ',' + Math.round(MARS.creatures.server.position.z * 10) / 10 + (MARS.creatures._sv && MARS.creatures._sv.carrying ? '/carry' : '')) : 'n/a',
              chef: !!(MARS.creatures && MARS.creatures.chef),
              intro: window.__MARS_DEBUG ? (window.__MARS_DEBUG.intro >= 0 ? Math.round(window.__MARS_DEBUG.intro * 10) / 10 : 'done') : 'n/a',
              animT: Math.round(T * 10) / 10,
              errors: errors.slice(0, 5)
            });
          };
          setTimeout(function () { writeProbe(); setInterval(writeProbe, 1000); }, 1200);
        }
      }
    });

    /* ---------------- resize ---------------- */
    window.addEventListener('resize', function () {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      /* 设备像素比可能随窗口跨屏/缩放变化:按当前画质档重算实际像素比 */
      applyQuality();
      renderer.setSize(innerWidth, innerHeight);
    });

    /* ---------------- 渲染循环 ---------------- */
    var clock = new THREE.Clock();
    var T = 0;
    var hoverTimer = 0;
    var mmTimer = 0;              // 小地图节流计时(10 Hz)

    /* ---- 远近分级(降质不隐藏):不做景深模糊后期(那是额外一遍渲染,
       只会更费 GPU);也不再整组隐藏——稍远的东西直接消失观感差。
       改为两档降质,任何东西都不整个隐藏:
       · 穹顶内景远档:保持可见,全部网格关 castShadow(省阴影 pass)+
         隐藏包围球半径 <0.3m 的小摆件;大件家具/玻璃壳/地板始终可见。
       · 居民远档:精细网格换低模替身(居民组内的子物体,随其位置与
         朝向一起动),近档恢复精细网格。
       圆心/半径与 dome.js DOMES 布局一致。 */
    var interiorZones = [
      { g: dome.hubInterior, x: 0, z: 0, r: 11 },        // 枢纽(全息台/纪念树/环凳/信息屏)
      { g: living.group, x: -19.5, z: 13.5, r: 8.5 },        // 居住
      { g: library.group, x: 25, z: 10, r: 7 },          // 图书
      { g: cinema.group, x: 0, z: -36, r: 8.5 },         // 影院
      { g: greenhouse.group, x: 22, z: -27, r: 7.5 },    // 温室
      { g: dining.group, x: -10.5, z: -19.5, r: 7.5 },       // 餐厅
      { g: gym.group, x: -29.8, z: -8.5, r: 8.5 },          // 运动馆
      { g: lab ? lab.group : null, x: 28, z: -8, r: 6.5 } // 实验室
    ];
    /* 初始化:每个内景区记下全部网格(远档关 castShadow 用)与小摆件
       清单(包围球半径只在此时算一次;_cs0 记原始 castShadow 以便恢复) */
    var _sv = new THREE.Vector3();
    scene.updateMatrixWorld(true);
    interiorZones.forEach(function (zn) {
      zn.far = false; zn.meshes = []; zn.small = [];
      if (!zn.g) return;
      zn.g.traverse(function (o) {
        if (!o.isMesh) return;
        zn.meshes.push(o);
        if (o.userData._cs0 === undefined) o.userData._cs0 = o.castShadow;
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        o.getWorldScale(_sv);
        var r = o.geometry.boundingSphere.radius * Math.max(_sv.x, Math.max(_sv.y, _sv.z));
        if (r < 0.3) zn.small.push(o);
      });
    });
    function applyZoneFar(zn) {
      var i, m;
      for (i = 0; i < zn.meshes.length; i++) { m = zn.meshes[i]; if (m.castShadow) m.castShadow = false; }
      for (i = 0; i < zn.small.length; i++) {
        m = zn.small[i];
        if (m.userData._smVis === undefined) m.userData._smVis = m.visible;
        if (m.visible) m.visible = false;
      }
    }
    function applyZoneNear(zn) {
      var i, m;
      for (i = 0; i < zn.meshes.length; i++) { m = zn.meshes[i]; if (m.castShadow !== m.userData._cs0) m.castShadow = m.userData._cs0; }
      for (i = 0; i < zn.small.length; i++) {
        m = zn.small[i];
        if (m.userData._smVis !== undefined) { m.visible = m.userData._smVis; delete m.userData._smVis; }
      }
    }
    /* 居民/机器人名单(key 与 creatures 键、MARS.possessKey 同名);
       EVA 出舱宇航员不在名单——一直在室外,永远全画质。
       ball/gymTrolley/gymStrap 本身就是低模道具,不分级(proxy 恒 null)。 */
    var cullActors = [];
    ['a1', 'a2', 'a3', 'aria', 'dog', 'robot', 'chef', 'server',
     'ball', 'gymTrolley', 'gymStrap'].forEach(function (k) {
      if (creatures[k]) cullActors.push({ key: k, g: creatures[k], far: false, proxy: null });
    });
    /* 替身主色:取居民身上体积最大的网格的材质色(衣服/宇航服/毛色) */
    function actorMainColor(g) {
      var best = null, bestV = -1, bb = new THREE.Box3(), sz = new THREE.Vector3();
      g.traverse(function (o) {
        if (!o.isMesh || !o.material || !o.material.color) return;
        bb.setFromObject(o); bb.getSize(sz);
        var v = sz.x * sz.y * sz.z;
        if (v > bestV) { bestV = v; best = o.material.color; }
      });
      return best ? best.getHex() : 0xcccccc;
    }
    /* 低模替身:按包围盒实际身高在居民组内建(本地坐标,随组一起动)。
       人形=双腿胶囊+身体胶囊+头球;狗=压扁横向胶囊+头球;机器人=方盒身+方盒头 */
    function buildProxy(ac) {
      var g = ac.g;
      var mat = MARS.matLambert(null, { color: actorMainColor(g) });
      var bb = new THREE.Box3().setFromObject(g), sz = bb.getSize(new THREE.Vector3());
      var wp = g.getWorldPosition(new THREE.Vector3());
      var sc = g.scale.y || 1;
      var H = sz.y / sc, minY = (bb.min.y - wp.y) / sc;
      var proxy = new THREE.Group();
      proxy.name = 'degProxy';
      var m;
      function part(geo, x, y, z) {
        var p = new THREE.Mesh(geo, mat);
        p.position.set(x, y, z);
        p.castShadow = true;
        proxy.add(p);
        return p;
      }
      if (ac.key === 'dog') {
        var dk = H / 0.76;
        m = part(new THREE.CapsuleGeometry(0.15 * dk, 0.42 * dk, 3, 10), 0, minY + H * 0.46, 0);
        m.rotation.x = Math.PI / 2; m.scale.z = 0.78;      // 横置 + 竖向压扁
        part(new THREE.SphereGeometry(0.11 * dk, 10, 8), 0, minY + H * 0.66, -(sz.z / sc) * 0.34);
      } else if (ac.key === 'robot') {
        part(new THREE.BoxGeometry(sz.x / sc * 0.82, H * 0.60, sz.z / sc * 0.82), 0, minY + H * 0.44, 0);
        part(new THREE.BoxGeometry(sz.x / sc * 0.52, H * 0.24, sz.z / sc * 0.52), 0, minY + H * 0.86, 0);
      } else {
        var k = H / 1.72;
        part(new THREE.CapsuleGeometry(0.055 * k, 0.50 * k, 3, 8), -0.09 * k, minY + 0.40 * k, 0);
        part(new THREE.CapsuleGeometry(0.055 * k, 0.50 * k, 3, 8), 0.09 * k, minY + 0.40 * k, 0);
        part(new THREE.CapsuleGeometry(0.165 * k, 0.60 * k, 4, 10), 0, minY + 1.02 * k, 0);
        part(new THREE.SphereGeometry(0.105 * k, 10, 8), 0, minY + 1.58 * k, 0);
      }
      proxy.visible = false;
      g.add(proxy);
      ac.proxy = proxy;
    }
    cullActors.forEach(function (ac) {
      if (ac.key !== 'ball' && ac.key !== 'gymTrolley' && ac.key !== 'gymStrap') buildProxy(ac);
    });
    function applyActorFar(ac) {
      var ch = ac.g.children, i, c;
      for (i = 0; i < ch.length; i++) {
        c = ch[i];
        if (c === ac.proxy) continue;
        if (c.userData._dgVis === undefined) c.userData._dgVis = c.visible;
        if (c.visible) c.visible = false;
      }
      ac.proxy.visible = true;
    }
    function applyActorNear(ac) {
      var ch = ac.g.children, i, c;
      for (i = 0; i < ch.length; i++) {
        c = ch[i];
        if (c === ac.proxy) continue;
        if (c.userData._dgVis !== undefined) { c.visible = c.userData._dgVis; delete c.userData._dgVis; }
      }
      if (ac.proxy) ac.proxy.visible = false;
    }
    var cullTimer = 0;
    var cullStaggerStart = -99;   // 着陆交接时刻(主循环 T);交接后 10s 内分级翻转错峰,见下
    function updateCulling() {
      var cx = camera.position.x, cz = camera.position.z, i, zn, dx, dz, d;
      /* 交接错峰:分级翻转先在拉长后的下降段里预摊 —— 着陆期间
       * 本函数照常按真实相机(台座机位 → PH6 摇镜)逐拍运行,远近
       * 档随镜头移动陆续翻转,不再全攒到交接一刻;交接后再留
       * 10 s 错峰窗(覆盖 0.55s 停顿 + 5.6s 开场运镜全程并留余量)
       * 每拍最多翻 2 个,其余顺延到后续拍,免得翻转挤在同一帧、
       * 或在运镜后半段窗口一关就集体翻转造成卡顿 */
      var maxFlips = (T - cullStaggerStart < 10) ? 2 : 99;
      var flips = 0;
      for (i = 0; i < interiorZones.length; i++) {
        zn = interiorZones[i];
        if (!zn.g) continue;
        dx = cx - zn.x; dz = cz - zn.z;
        d = Math.sqrt(dx * dx + dz * dz);
        /* 迟滞:远于 R+14 进远档,近于 R+10 回近档,边界不闪烁;
           相机在穹顶内时 d<R,天然永远近档 */
        if (!zn.far && d > zn.r + 14) { if (flips < maxFlips) { zn.far = true; flips++; applyZoneFar(zn); } }
        else if (zn.far && d < zn.r + 10) { if (flips < maxFlips) { zn.far = false; flips++; applyZoneNear(zn); } }
        else if (zn.far) applyZoneFar(zn);          // 远档每拍重申,防动态新增/被改回
      }
      for (i = 0; i < cullActors.length; i++) {
        var ac = cullActors[i];
        if (!ac.proxy) continue;                    // 低模道具不分级
        if (MARS.possessKey === ac.key) {            // 正被附身者永远全画质
          if (ac.far) { ac.far = false; applyActorNear(ac); }
          continue;
        }
        d = ac.g.position.distanceTo(camera.position);
        /* 迟滞:远于 22m 换替身,近于 20m 恢复精细(交接错峰同样适用) */
        if (!ac.far && d > 22) { if (flips < maxFlips) { ac.far = true; flips++; applyActorFar(ac); } }
        else if (ac.far && d < 20) { if (flips < maxFlips) { ac.far = false; flips++; applyActorNear(ac); } }
        else if (ac.far) applyActorFar(ac);
      }
    }

    /* ---- 自适应画质采样状态(阶梯/模式见文件头画质系统)---- */
    var fpsFrames = 0, fpsTime = 0;
    window.__MARS_DEBUG = {
      renderer: renderer, scene: scene, camera: camera,
      ctrl: ctrl, fpv: fpv, world: world, dome: dome, living: living,
      library: library, cinema: cinema, creatures: creatures,
      greenhouse: greenhouse, dining: dining,
      rover: rover, base: base, landShip: landShip, landing: landing, starship: starship,
      get intro() { return intro ? intro.t : -1; },
      get state() { return state.mode; }
    };
    window.__MARS_END_INTRO = function () { endIntro(true); };   // 调试/自动化用
    (function loop() {
      requestAnimationFrame(loop);
      var rawDt = clock.getDelta();   // 真实帧时长(画质帧率采样用,不钳制)
      var dt = Math.min(rawDt, 0.066);
      if (document.hidden) return;
      T += dt;

      /* ---- 视锥活动门 4 Hz 刷新(与远近分级同一节拍) ---- */
      gateTimer += dt;
      if (gateTimer >= 0.25) { gateTimer = 0; gateTick++; refreshGate(); }

      /* ---- 真实火星时间 → 太阳位置 / 光照 / 天空 / 雾 ---- */
      if (mt) {
        var ts = mt.tick(dt);
        lastSun = ts;
        MARS.sunState = ts;
        sunLight.position.copy(ts.dir).multiplyScalar(150);
        sunLight.intensity = 2.0 * ts.dayF;
        sunLight.visible = ts.dayF > 0.01;
        // 太阳色:近地平线暖橙,高角度暖白
        sunLight.color.copy(_sunCol.copy(C_SUN_LOW).lerp(C_SUN_HIGH, MARS.clamp((ts.elevDeg - 4) / 28, 0, 1)));
        hemi.intensity = 0.07 + 0.43 * ts.dayF;
        amb.intensity = 0.12 + 0.38 * ts.dayF;
        scene.fog.color.copy(C_FOG_NIGHT).lerp(C_FOG_DAY, ts.dayF);
        if (world.applySun) world.applySun(ts);
        /* PMREM 照片环境:纹理就绪后各生成一次;昼/夜按 dayF 分档切换,
           避免夜里金属/玻璃还反射着白天的天空 */
        if (!envRTDay && MARS.tex.envPhoto && MARS.tex.envPhoto.version > 0) {
          try { envRTDay = pmrem.fromEquirectangularTexture(MARS.tex.envPhoto); } catch (e) { envRTDay = null; }
        }
        if (!envRTNight && MARS.tex.envNightPhoto && MARS.tex.envNightPhoto.version > 0) {
          try { envRTNight = pmrem.fromEquirectangularTexture(MARS.tex.envNightPhoto); } catch (e) { envRTNight = null; }
        }
        var wantEnv = (ts.dayF < 0.22 && envRTNight) ? envRTNight.texture
          : (envRTDay ? envRTDay.texture : null);
        if (wantEnv && scene.environment !== wantEnv) scene.environment = wantEnv;
      }

      /* ---- 阴影视锥随太阳高度分档:低角度时长影拖出几十米,
         正交盒从 ±62 扩到 ±88 才装得下,高角度时收紧换回阴影分辨率 ---- */
      if (mt && lastSun) {
        var shB = lastSun.elevDeg < 15 ? 2 : (lastSun.elevDeg < 30 ? 1 : 0);
        if (shB !== shBucketCur) {
          shBucketCur = shB;
          var shE = [62, 76, 90][shB];
          var sc = sunLight.shadow.camera;
          sc.left = -shE; sc.right = shE; sc.top = shE; sc.bottom = -shE;
          sc.far = 400 + shB * 70;
          sc.updateProjectionMatrix();
        }
      }

      /* ---- 沙尘暴(#2):能见度/光照随 storm factor 联动 ---- */
      var stormF = MARS.dustStorm ? MARS.dustStorm.factor : 0;
      if (stormF > 0.003) {
        scene.fog.near = MARS.lerp(110, 16, stormF);
        scene.fog.far = MARS.lerp(620, 120, stormF);
        scene.fog.color.lerp(C_FOG_STORM, stormF * 0.55);
        sunLight.intensity *= (1 - 0.85 * stormF);
        hemi.intensity *= (1 - 0.35 * stormF);
      } else {
        scene.fog.near = 110; scene.fog.far = 620;
      }
      /* 太空视角:雾距随相机离基地的距离渐变放远(升空时平滑展
       * 开、下降落回时平滑收回)。按距离而非高度 y:轨道观景点
       * 相机 y 可以不高但离基地数千米,按 y 算会把盘面旁的空
       * 间站模型整个吞成雾色;far 放到 16000,站体在约 3700 m
       * 外仍清晰(火星球本身 fog:false,不受雾影响) */
      if (spaceMode) {
        var sfk = MARS.clamp((camera.position.length() - 80) / 1200, 0, 1);
        scene.fog.near = MARS.lerp(110, 300, sfk);
        scene.fog.far = MARS.lerp(620, 16000, sfk);
      }

      world.update(dt);
      base.update(dt);
      dome.update(dt);
      living.update(dt, T);
      cinema.update(dt, T);
      greenhouse.update(dt, T);
      dining.update(dt, T);
      gym.update(dt, T);
      if (lab) lab.update(dt);
      if (water) water.update(dt);
      if (facilities) facilities.update(dt);
      creatures.update(dt, T);
      rover.update(dt, T);
      if (drone) drone.update(dt, T);
      if (starship) starship.update(dt, T);

      if (state.mode === 'landing' && landing && landing.update) {
        landing.update(dt);
      } else {
        if (fpv.on) {
          updateFPV(dt);
        } else if (possess.on) {
          updatePossess();
        } else if (skyMode) {
          updateSkyCam(dt);           // 星空模式:固定观测点 + 拖动转头环视
        } else if (spaceFlight) {
          updateSpaceFlight(dt);      // 太空上升/下降飞行:手动驱动相机沿曲线飞
        } else if (intro) {
          updateIntro(dt);            // 开场运镜:手动控制相机缓缓飞向指挥官
        } else {
          applyCamera();
        }
        if (++hoverTimer % 3 === 0 && !MARS.ui.isTouch && !possess.on) MARS.ui.checkHover();
        if (state.mode === 'explore') {
          /* 小地图 10 Hz 节流:攒满 0.1s 再更新,dt 传累计值保证动画时基不变 */
          mmTimer += dt;
          if (mmTimer >= 0.1) { MARS.minimap.update(mmTimer); mmTimer = 0; }
        }
      }

      /* ---- 声音场景更新:室内外背景音切换 + 脚步声(sound.js)---- */
      if (MARS.sound && MARS.sound.update) MARS.sound.update(dt);

      /* ---- 远近分级(4 Hz):穹顶内景 / 居民按相机距离显隐 ---- */
      cullTimer += dt;
      if (cullTimer >= 0.25) { cullTimer = 0; updateCulling(); }

      /* ---- 自适应画质:真实帧时长滚动采样,每约 2 s 评估一档 ----
         降要快:<45 fps 立刻降一阶(<30 fps 一次降两阶),评估窗本身
         就是降档冷却;升要慢:>58 fps 连续 3 个评估窗(约 6 s)且距
         上次变档 ≥8 s 才升一阶。45/58 迟滞带内不动,画质不来回跳。
         开场头 4 s 是模型/着色器编译期,不据此降档。手动档只采样
         显示帧率,不自动升降。切后台的大帧(>0.5 s)不计入采样。 */
      if (rawDt > 0 && rawDt < 0.5) {
        fpsFrames++;
        fpsTime += Math.min(rawDt, 0.25);
      }
      if (fpsTime >= 2) {
        qFps = fpsFrames / fpsTime;
        fpsFrames = 0; fpsTime = 0;
        if (qMode === 'auto' && T > 4) {
          if (qFps < 45 && qTier < Q_TIERS.length - 1) {
            qTier = Math.min(Q_TIERS.length - 1, qTier + (qFps < 30 ? 2 : 1));
            qLastChangeT = T;
            qGoodStreak = 0;
            applyQuality();
          } else if (qFps > 58 && qTier > 0) {
            qGoodStreak++;
            if (qGoodStreak >= 3 && T - qLastChangeT >= 8) {
              qTier--;
              qLastChangeT = T;
              qGoodStreak = 0;
              applyQuality();
            }
          } else {
            qGoodStreak = 0;
          }
        }
        if (qMenu && !qMenu.hidden) refreshQualityUI();   // 菜单开着时帧率读数跟上
      }

      renderer.render(scene, camera);
    })();
  } catch (err) {
    fatal(err && err.message ? err.message : String(err));
  }
})();
