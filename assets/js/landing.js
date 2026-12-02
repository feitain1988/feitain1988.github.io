/* ============================================================
 * 火星小屋 · landing.js
 * 星舰着陆动画（网站加载动画）—— Mechazilla 筷子夹取回收：
 *   PH0 引导自检 → PH1 轨道：远处火星球 + 星舰推进点火离轨
 *   → PH2 再入：腹部朝下 + 等离子火光 + 屏幕震动
 *   → PH3 末段翻转反推：翻转后不对台座直落，先下降到捕获塔
 *   外侧待命点，再横移滑进张开的筷子臂之间悬停（无着陆腿；
 *   编排照真实 Mechazilla 捕获的末段平移进位）
 *   → PH4 筷子捕获：两根筷子臂快速靠拢→慢速贴合，夹头垫贴住
 *   星舰两侧捕获点；捕获确认后发动机关机，舰体下沉把重量
 *   压到臂上承力导轨，舰重交给机械臂
 *   → PH5 下放固定：升降车带着星舰缓缓下放到发射台座上落座，
 *   机械臂张开释放 → PH6 摇镜移交漫游模式（移交时台座上的
 *   船复位,着陆船隐去——两者同一份构图,切换无缝）
 * 塔臂/升降车由本文件经 MARS.landingCapture 驱动（starship.js
 * 的帧更新消费），HUD 遥测含机械臂状态与捕获载荷。支持跳过。
 * (龙飞船/毅力号展品已删除,不再有静态展品参与本流程。)
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  var $ = MARS.$;

  MARS.playLanding = function (ctx) {
    /* ctx: {scene, camera, renderer, world, base, ship, starship, onDone} */
    var scene = ctx.scene, camera = ctx.camera;
    var world = ctx.world, ship = ctx.ship, starship = ctx.starship;
    var L = { skipped: false, done: false };

    var hud = $('#hud'), phaseEl = $('#hudPhase'), bootEl = $('#hudBoot'),
        statusEl = $('#hudStatus'), altEl = $('#hudAlt'), velEl = $('#hudVel'),
        fuelEl = $('#hudFuel'), armEl = $('#hudArm'), loadEl = $('#hudLoad'),
        skipBtn = $('#skipBtn');

    /* ---------- 着陆声转发(sound.js)----------
     * 包一层 ship.setFlames / setPlasma:记录当帧实际下发的
     * 油门/等离子值,L.update 末尾原样喂给 MARS.sound.landingFrame,
     * 声音的推力/风噪严格跟随画面用的同一组变量,不另起时间轴。 */
    var flameNow = 0, plasmaNow = 0;
    if (ship) {
      var _setFlames0 = ship.setFlames, _setPlasma0 = ship.setPlasma;
      ship.setFlames = function (p) { flameNow = p; _setFlames0(p); };
      ship.setPlasma = function (s) { plasmaNow = s; _setPlasma0(s); };
    }
    function sndFrame() {
      if (MARS.sound && MARS.sound.landingFrame) {
        MARS.sound.landingFrame({
          t: t, thrust: flameNow, plasma: plasmaNow, vel: hudState.vel,
          lowerStart: T.lowerStart, seated: T.seated   // 液压声窗口跟时间轴走,不在 sound.js 里写死
        });
      }
    }
    function sndEvent(kind) {
      if (MARS.sound && MARS.sound.landingEvent) MARS.sound.landingEvent(kind);
    }

    /* ---------- 主着陆场台座 + 捕获塔 ---------- */
    var PAD = (starship && starship.padPos) ? starship.padPos
      : { x: -38, z: 38, gy: MARS.terrainHeight(-38, 38), mountTopY: MARS.terrainHeight(-38, 38) + 3.5 };
    /* 筷子捕获不用着陆腿:发动机平面直接坐上承力环(原点抬高 0.12 防穿模) */
    var seatPos = new THREE.Vector3(PAD.x, PAD.mountTopY + 0.12, PAD.z);
    /* 捕获悬停点:台座正上方 2.3 m —— 筷子臂在此夹住捕获点 */
    var hoverPos = new THREE.Vector3(PAD.x, PAD.mountTopY + 2.3, PAD.z);
    /* 舰体捕获点的本地高度与捕获塔地表高(升降车对位用) */
    /* 捕获点在船底以上 6.72 m(星舰段 bodyH×0.8;本次飞来的只有船) */
    var CAPTURE_Y = (starship && starship.captureY) ? starship.captureY : 6.72;
    var towerGY = (starship && starship.towerPos) ? starship.towerPos.gy : PAD.gy;
    if (starship && starship.mainStack) starship.mainStack.visible = false;

    /* ---------- 闪光遮罩（白闪/黑幕）---------- */
    var flash = document.createElement('div');
    flash.style.cssText = 'position:fixed;inset:0;z-index:25;pointer-events:none;' +
      'background:#000;opacity:1;transition:opacity .6s;';
    document.body.appendChild(flash);

    /* ---------- 触地尘暴粒子 ---------- */
    var DUST_N = 320;
    var dustGeo = new THREE.BufferGeometry();
    var dustPos = new Float32Array(DUST_N * 3);
    var dustVel = new Float32Array(DUST_N * 3);
    var dustLife = new Float32Array(DUST_N); // -1 = 待命
    for (var i = 0; i < DUST_N; i++) { dustPos[i * 3 + 1] = -999; dustLife[i] = -1; }
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    var dustMat = new THREE.PointsMaterial({
      map: MARS.tex.dustSprite, color: 0xcf8050, size: 2.8, transparent: true,
      opacity: 0.62, depthWrite: false
    });
    var dustPts = new THREE.Points(dustGeo, dustMat);
    dustPts.frustumCulled = false;
    scene.add(dustPts);

    var rngD = MARS.rng(66666);
    function burstDust(origin, count, speed) {
      var spawned = 0;
      for (var i = 0; i < DUST_N && spawned < count; i++) {
        if (dustLife[i] < 0) {
          var a = rngD() * Math.PI * 2;
          var sp = speed * (0.35 + rngD() * 0.9);
          dustPos[i * 3] = origin.x + Math.cos(a) * rngD() * 1.5;
          dustPos[i * 3 + 1] = origin.y + rngD() * 0.4;
          dustPos[i * 3 + 2] = origin.z + Math.sin(a) * rngD() * 1.5;
          dustVel[i * 3] = Math.cos(a) * sp;
          dustVel[i * 3 + 1] = speed * (0.06 + rngD() * 0.3);
          dustVel[i * 3 + 2] = Math.sin(a) * sp;
          dustLife[i] = 1.6 + rngD() * 2.2;
          spawned++;
        }
      }
    }
    function updateDust(dt) {
      for (var i = 0; i < DUST_N; i++) {
        if (dustLife[i] < 0) continue;
        dustLife[i] -= dt;
        if (dustLife[i] < 0) { dustPos[i * 3 + 1] = -999; continue; }
        dustPos[i * 3] += dustVel[i * 3] * dt;
        dustPos[i * 3 + 1] += dustVel[i * 3 + 1] * dt;
        dustPos[i * 3 + 2] += dustVel[i * 3 + 2] * dt;
        dustVel[i * 3 + 1] -= dt * 1.2; // 轻微重力
        if (dustPos[i * 3 + 1] < 0.15) { dustPos[i * 3 + 1] = 0.15; dustVel[i * 3 + 1] = 0; dustVel[i * 3] *= 0.96; dustVel[i * 3 + 2] *= 0.96; }
      }
      dustGeo.attributes.position.needsUpdate = true;
    }

    /* ---------- 时间轴常量（秒）---------- */
    /* 大气层内的垂直回收段(再入结束 8.8s 起)整体再放慢约
     * ×1.45:下降 6.4s + 横移进位 3.2s + 合拢 4.6s + 关机交接
     * 1.7s + 下放 7.3s + 释放 2.3s —— 带动力垂直下降要读得出
     * "受控、沉重、从容",不是自由落体;离轨/再入段(8.8s 前)
     * 不动。拉长出的时间同时是基地侧的预热窗口:着色器分两段
     * 预编译(下降开始 8.8s + 合拢开始 18.4s 各一次,后一次兜住
     * 降落途中才换上的 GLB 材质)、GLB 模型等候、PH6 摇镜途中
     * LOD 分级随真实相机逐拍翻转,交接不堆活。开场总长约 39 s。 */
    var T = {
      bootEnd: 1.2,
      orbitEnd: 4.6,      // 轨道阶段结束（离轨完成 + 白闪）
      flashEnd: 5.0,      // 白闪结束 → 真实场景
      reentryEnd: 8.8,    // 再入结束 → 末段翻转 + 地面机位
      alignStart: 15.2,   // 下降到位 → 横移进位开始
      captureStart: 18.4, // 悬停到位 → 筷子臂开始合拢
      captured: 23.0,     // 夹紧确认 + 发动机关机
      lowerStart: 24.7,   // 机械臂带舰下放开始
      seated: 32.0,       // 落座台座
      released: 34.3,     // 机械臂张开释放 · 固定完成
      handoff: 38.6       // 移交漫游
    };

    /* ---------- HUD 文案（星舰任务）---------- */
    var BOOT_LINES = [
      '> 飞行计算机自检 .......... OK',
      '> 制导系统对准杰泽罗 ....... OK',
      '> 热防护盾 / 翼鳍作动 ....... OK',
      '> 猛禽发动机 ×6 ............ 预热',
      '> Mechazilla 筷子臂 ........ 待命',
      '> 乘员（你）.............. 已就位'
    ];
    var PHASES = [
      [0.0, '轨道离轨 · DEORBIT'],
      [T.orbitEnd, '再入大气 · ENTRY'],
      [T.reentryEnd, '翻转反推 · FLIP & BURN'],
      [T.alignStart, '对准捕获塔 · ALIGN TO TOWER'],
      [T.captureStart, '筷子合拢 · CHOPSTICKS CLOSING'],
      [T.captured, '捕获确认 · CAPTURED'],
      [T.lowerStart, '下放台座 · LOWERING'],
      [T.seated, '台座固定 · SECURED']
    ];
    var STATUS_QUEUE = [
      [1.25, '目的地：杰泽罗撞击坑 · 主着陆场捕获塔', ''],
      [4.55, '星舰离轨完成', ''],
      [5.05, '腹部朝下再入大气层', ''],
      [8.85, '末段翻转 · 猛禽反推点火', ''],
      [9.8, '对准 Mechazilla 捕获塔 · 筷子臂张开待命', ''],
      [15.45, '横移进位 · 滑入筷子臂之间', ''],
      [17.3, '悬停对准 · 等待捕获窗口', ''],
      [18.65, '机械臂合拢 · 夹住星舰捕获点', ''],
      [23.15, '捕获确认 · 发动机关机 · 舰重交给筷子臂', 'big'],
      [24.9, '机械臂下放 · 缓缓送往发射台座', ''],
      [32.2, '台座固定完成 · 星舰回收成功', 'big'],
      [35.7, '欢迎回家 · WELCOME TO MAYFLOWER', 'big']
    ];

    /* ---------- 遥测数字 ---------- */
    var hudState = { alt: 250000, vel: 5400, fuel: 100, arm: '待命', load: 0 };
    /* 高度基准(全程统一):舰体原点 = 发动机平面,seatPos = 落座时
     * 原点在台座承力环上的高度 —— alt = 渲染 Y − seatPos.y 即
     * 「舰底高出落座位多少米」,落座归零、含台座高、不含舰体中心
     * 偏移。PH2 起每帧直接取星舰实际渲染 Y,不另起时间曲线。 */
    function fmt(n, unit) {
      if (unit === 'km') return (n / 1000).toFixed(0) + ' <small>km</small>';
      return n.toFixed(0) + ' <small>m</small>';
    }

    /* ---------- 相机辅助 ---------- */
    var camTarget = new THREE.Vector3();
    /* 轨道段构图辅助(相机—飞船—球心近似共线,飞船剪影贴在星球
     * 盘面上横穿):_orbA = 球心→相机方向,_orbL = 横穿方向(水平
     * 且与 _orbA 垂直),_orbUp = 画面上方在世界中的方向(与
     * _orbA 垂直的"上")。_qNose 把 lookAt 的 +Z 朝向转成星舰
     * 的 +Y 鼻朝约定(与旧 rotation.set(π/2,0,0) 等价)。 */
    var _orbA = new THREE.Vector3(0.25, 0.55, 0.80).normalize();
    var _orbL = new THREE.Vector3(-_orbA.z, 0, _orbA.x).normalize();
    var _orbUp = new THREE.Vector3(0, 1, 0).addScaledVector(_orbA, -_orbA.y).normalize();
    var _aimObj = new THREE.Object3D();
    var _orbDir = new THREE.Vector3();
    var _orbTmp = new THREE.Vector3();
    var _qNose = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

    /* ---------- 阶段状态 ---------- */
    var t = 0, bootIdx = 0, phaseIdx = -1, statusIdx = 0;
    var nearShown = false;
    var shakePower = 0;

    var savedExploreCam = { pos: new THREE.Vector3(40, 13, 52), look: new THREE.Vector3(0, 3.2, 0) };
    /* PH3 起的地面机位:主着陆场东南侧拉远到约 51 m —— 飞船
     * (13.2 m)、整座 29 m 捕获塔与两根筷子臂同时入画且留有余量,
     * 看的是"反推悬停、对准、被夹住"的全景而不是贴脸特写;
     * 基地在镜头身后。PH3–PH5 全程同一机位平滑跟随,不跳切。 */
    var padCamPos = new THREE.Vector3(PAD.x + 36, PAD.gy + 5.0, PAD.z + 36);

    hud.classList.add('on');
    skipBtn.style.display = '';

    /* ================= 跳过 ================= */
    function skip() {
      if (L.done) return;
      L.skipped = true;
      finish(true);
    }
    skipBtn.addEventListener('click', skip);
    L.skip = skip;

    /* GLB 模型是否全部落定:每种模型或已换上真模型、或已确认
     * 加载失败(保留程序模型),两种都算就位;加载器整体缺失也算
     * 就位(没有可等的东西)。models.js 的 realModels 是唯一状态源。 */
    function modelsSettled() {
      var rm = MARS.realModels;
      if (!rm) return true;
      var failed = rm.failed || [];
      for (var j = 0; j < failed.length; j++) if (failed[j].kind === 'loader') return true;
      var kinds = ['eva', 'librarian', 'ingenuity'];
      for (var i = 0; i < kinds.length; i++) {
        if (rm[kinds[i]]) continue;
        var isFailed = false;
        for (var k = 0; k < failed.length; k++) if (failed[k].kind === kinds[i]) isFailed = true;
        if (!isFailed) return false;
      }
      return true;
    }

    /* ================= 收尾（正常结束或跳过共用）================= */
    function finish(fast) {
      if (L.done) return;
      L.done = true;
      /* 开场黄昏 ×60 加速结束:火星钟恢复用户选定流速 */
      if (MARS.mt && MARS.mt.endOpening) MARS.mt.endOpening();
      /* 塔臂驱动交还 starship.js 的待命巡游动画 */
      MARS.landingCapture = null;
      /* 着陆声收尾:发动机/呼啸/液压平滑归零(正常结束与跳过同路) */
      if (MARS.sound && MARS.sound.landingEnd) MARS.sound.landingEnd();
      /* 着陆船隐去 + 台座船复位：台座上恢复待发星舰(只有船,
       * 与着陆船同一份构图),探索模式构图与着陆前一致；
       * 助推器回收架等静态设施不受影响 */
      if (ship) {
        ship.setFlames(0);
        ship.setPlasma(0);
        ship.plasma.visible = ship.plasmaCore.visible = false;
        ship.group.visible = false;
      }
      if (starship && starship.mainStack) starship.mainStack.visible = true;
      // 世界就位
      world.near.visible = true;
      world.marsBall.visible = false;
      if (world.sky) world.sky.visible = true;
      // 清粒子
      for (var i = 0; i < DUST_N; i++) { dustLife[i] = -1; dustPos[i * 3 + 1] = -999; }
      dustGeo.attributes.position.needsUpdate = true;
      if (!fast) {
        burstDust(new THREE.Vector3(PAD.x, PAD.gy + 0.6, PAD.z), 140, 5);
      }
      // HUD 淡出
      hud.classList.add('done');
      document.body.classList.remove('shaking', 'shaking-hard');
      flash.style.opacity = 0;
      // 相机交给漫游初始位
      camera.position.copy(savedExploreCam.pos);
      camera.lookAt(savedExploreCam.look);
      /* 交接门(仅正常播完):GLB 模型(宇航员 / Michelle / 机智号)
       * 全部落定(加载成功或已确认失败)才把控制权交给漫游 ——
       * 下落段放慢后,模型通常早在捕获前就已就位;万一网络慢,
       * 最多再等 6 s,绝不让访客干等。跳过着陆不走这道门。 */
      function doHandoff() {
        hud.classList.remove('on');
        if (ctx.onDone) ctx.onDone();
      }
      if (fast) {
        setTimeout(doHandoff, 150);
      } else {
        var hw0 = performance.now();
        (function handoffPoll() {
          var waited = performance.now() - hw0;
          if ((modelsSettled() && waited >= 1400) || waited >= 6000) doHandoff();
          else setTimeout(handoffPoll, 200);
        })();
      }
    }

    /* ================= 主更新（由 main 每帧调用）================= */
    L.update = function (dt) {
      if (L.done) { updateDust(dt); return; }
      t += dt;

      /* ---- boot 行 ---- */
      if (t < T.bootEnd && bootIdx < BOOT_LINES.length) {
        if (t > 0.12 * (bootIdx + 1)) {
          bootIdx++;
          bootEl.textContent = BOOT_LINES.slice(0, bootIdx).join('\n');
        }
      }
      /* ---- 阶段标签 ---- */
      for (var p = PHASES.length - 1; p >= 0; p--) {
        if (t >= PHASES[p][0]) { if (phaseIdx !== p) { phaseIdx = p; MARS.setText(phaseEl, PHASES[p][1]); } break; }
      }
      /* ---- 状态大字 ---- */
      while (statusIdx < STATUS_QUEUE.length && t >= STATUS_QUEUE[statusIdx][0]) {
        var s = STATUS_QUEUE[statusIdx];
        statusEl.textContent = s[1];
        statusEl.className = 'hud-status on ' + (s[2] || '');
        clearTimeout(statusEl._hide);
        statusEl._hide = setTimeout(function () { statusEl.classList.remove('on'); }, 1900);
        statusIdx++;
      }

      /* ---- 捕获塔驱动（经 MARS.landingCapture 交给 starship.js 消费）---- */
      function driveTower(armOpen, shipY, snap) {
        /* 兜底钳制:升降车只许在塔身有效行程内(塔本地 1~27 m,
         * 塔高 29 m)—— 无论上层传什么高度,升降车 + 筷子臂都
         * 永远不许脱离塔身飞到天上 */
        var targetY = MARS.clamp((shipY + CAPTURE_Y) - towerGY, 1, 27);
        if (!L._capInit) {
          L._capInit = true;
          L._capY = (starship && starship._tower1 && starship._tower1.carriage)
            ? starship._tower1.carriage.position.y : targetY;
        }
        L._capY = snap ? targetY : L._capY + (targetY - L._capY) * Math.min(1, dt * 1.6);
        MARS.landingCapture = { active: true, armOpen: armOpen, carriageY: L._capY };
      }

      /* ================= PH0+PH1 轨道 ================= */
      if (t < T.flashEnd) {
        world.near.visible = false;
        world.marsBall.visible = true;
        /* 天空穹顶只罩着基地(半径 640),太空机位在它之外:藏掉,
         * 免得它在星球旁多出一块渐变圆盘 */
        if (world.sky) world.sky.visible = false;
        // 黑幕淡入
        flash.style.opacity = MARS.clamp(1 - t / 1.1, 0, 1);
        var u = MARS.smoothstep(T.bootEnd, T.orbitEnd, t);
        /* 构图:整个火星球框进画面下部,星舰剪影贴在盘面上横穿。
         * rho = 星球的目标角半径,取"占画面下部约 2/3"与"当前
         * 宽高比能框全"两者较小值,相机距离由 rho 反推 —— 桌面
         * 与竖屏手机都完整可见,白闪切换前星球始终清晰在框内。
         * 旧机位只盯着飞船,球心偏出画面 ~88°,星球基本看不见。 */
        var vHalf = camera.fov * Math.PI / 360;
        var hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
        var rho = Math.min(0.335, Math.min(vHalf, hHalf) * 0.94);
        var distC = 1900 / Math.sin(rho);            // 相机到球心距离
        var BC = world.marsBall.position;            // 球心 (0,-1530,-900)
        var sLat = MARS.lerp(-430, 340, u);          // 飞船横穿盘面的行程
        var shipDist = distC - 170;                  // 飞船在相机与球心之间
        ship.group.position.set(
          BC.x + _orbA.x * shipDist + _orbL.x * sLat,
          BC.y + _orbA.y * shipDist + _orbL.y * sLat,
          BC.z + _orbA.z * shipDist + _orbL.z * sLat
        );
        // 姿态:鼻朝行进方向(横穿 + 微微朝向星球),尾焰拖在身后
        _orbDir.copy(_orbL).addScaledVector(_orbA, -0.18).normalize();
        _aimObj.position.copy(ship.group.position);
        _aimObj.lookAt(_orbTmp.copy(ship.group.position).add(_orbDir));
        ship.group.quaternion.copy(_aimObj.quaternion).multiply(_qNose);
        ship.setLegs(0);
        ship.setPlasma(0);
        ship.setFlames(t > 1.4 && t < 4.4 ? 0.45 : 0);
        // 相机:与飞船同线,只跟 94% 横移 —— 飞船在盘面上缓缓漂移
        camera.position.set(
          BC.x + _orbA.x * distC + _orbL.x * sLat * 0.94,
          BC.y + _orbA.y * distC + _orbL.y * sLat * 0.94,
          BC.z + _orbA.z * distC + _orbL.z * sLat * 0.94
        );
        // 注视点抬到球心上方:星球落进画面下部,球底贴近下缘
        var drop = distC * Math.tan(vHalf - rho);
        camTarget.set(
          BC.x + _orbUp.x * drop,
          BC.y + _orbUp.y * drop,
          BC.z + _orbUp.z * drop
        );
        camera.lookAt(camTarget);
        // HUD 遥测
        hudState.alt = MARS.lerp(250000, 95000, u);
        hudState.vel = MARS.lerp(5400, 3900, u);
        hudState.fuel = MARS.lerp(100, 86, u);
        hudState.arm = '待命';
        hudState.load = 0;

        /* ---- 4.6 离轨完成 → 白闪切真实场景 ---- */
        if (t >= T.orbitEnd && !L._flashed) {
          L._flashed = true;
          flash.style.transition = 'none';
          flash.style.background = '#fff8ea';
          flash.style.opacity = 1;
          setTimeout(function () { flash.style.transition = 'opacity .5s'; flash.style.opacity = 0; }, 120);
        }
      }

      /* ================= PH2 再入（真实场景高空，腹部朝下）================= */
      else if (t < T.reentryEnd) {
        if (!nearShown) {
          nearShown = true;
          world.near.visible = true;
          world.marsBall.visible = false;
          if (world.sky) world.sky.visible = true;
          bootEl.textContent = '';
        }
        var u2 = MARS.smoothstep(T.flashEnd, T.reentryEnd, t);
        // 星舰高空俯冲：从 (46, 880, -230) → (-2, 250, 58)（向主着陆场上方收敛）
        ship.group.position.set(
          MARS.lerp(46, -2, u2),
          MARS.lerp(880, 250, MARS.easeOutCubic(u2)),
          MARS.lerp(-230, 58, u2)
        );
        // 姿态：腹部朝下倾斜（belly flop）+ 轻微滚转
        var roll = Math.sin(t * 0.8) * 0.06;
        ship.group.rotation.set(-1.12 + roll * 0.4, 0, 0.10 * Math.sin(t * 0.5));
        // 等离子：升到峰值再随速度下降；尾巴故意拖过再入结束点
        // (褪完时刻 9.35，晚于翻转点火)——与 PH3 的猛禽火焰重叠
        // 交接，衔接处任何一帧都至少有等离子或火焰其一可见
        var pl = MARS.smoothstep(5.0, 6.2, t) * (1 - MARS.smoothstep(7.8, 9.35, t));
        ship.setPlasma(pl);
        ship.setFlames(0);
        ship.setLegs(0);
        // 相机：后上方跟随（比旧版拉远约 1.7 倍，俯冲全景而非贴身追拍）
        camera.position.set(
          ship.group.position.x + 44,
          ship.group.position.y + 15,
          ship.group.position.z + 74
        );
        camera.lookAt(ship.group.position);
        shakePower = MARS.smoothstep(5.2, 6.0, t) * (1 - MARS.smoothstep(8.2, 8.8, t));
        /* 高度按本帧实际渲染 Y 仿射映射:舰 Y 走 easeOutCubic,
         * 高度便是同一条曲线、同一时刻到达(旧版用 smoothstep 的
         * u2 独立插值,与舰体 Y 的 easeOutCubic 对不上,数字滞后于
         * 画面)。下限 250 − seatPos.y 与 PH3 的统一基准衔接。 */
        hudState.alt = (250 - seatPos.y) + (ship.group.position.y - 250) / 630 * (40000 - 250 + seatPos.y);
        hudState.vel = MARS.lerp(3900, 900, u2);
        hudState.fuel = MARS.lerp(86, 72, u2);
        hudState.arm = '待命';
        hudState.load = 0;
      }

      /* ================= PH3 末段翻转 + 反推对准捕获塔（地面机位）=================
       * driveTower(armOpen, shipY, snap)：经 MARS.landingCapture 驱动
       * 捕获塔——升降车高度对准舰体捕获点（shipY + CAPTURE_Y），
       * armOpen 1 = 筷子臂全张开、0 = 合拢夹紧。对准段平滑跟随
       * （snap=false），捕获/下放段与舰体刚性同步（snap=true）。
       * 例外:飞船离悬停点 >30 m 时升降车停在待机高度不跟随，
       * 且 driveTower 内有 1~27 m 行程钳制，升降车永不离塔。 */
      else if (t < T.captureStart) {
        /* 着色器预热第一段(地面机位切入的第一帧):把全场材质先
         * 编译一遍 —— 下落段拉长出的时间就是基地侧的预热窗口,
         * 免得移交主厅的第一帧现编译着色器卡顿。第二段在合拢
         * 开始时(PH4a 首帧)再编译一次,兜住下降途中才异步换上
         * 的 GLB 模型材质。两次都只发生在编排好的时刻,不逐帧
         * 做,不拖慢下落本身。 */
        if (!L._prewarmed) {
          L._prewarmed = true;
          try { if (ctx.renderer && ctx.renderer.compile) ctx.renderer.compile(scene, camera); } catch (e) { /* 预热失败不挡着陆 */ }
        }
        var u3 = MARS.smoothstep(T.reentryEnd, T.captureStart, t);
        // 翻转：腹部姿态 → 竖直（前 2.0s 完成著名的 flip 机动，随下降段一同放慢）
        var flip = MARS.smoothstep(T.reentryEnd, T.reentryEnd + 2.0, t);
        ship.group.rotation.set(MARS.lerp(-1.12, 0, flip), 0, MARS.lerp(0.10 * Math.sin(t * 0.5), 0, flip));
        /* 轨迹(照真实 Mechazilla 捕获的末段走法):先下降到捕获塔
         * 外侧的待命点(离塔更远一侧、与悬停点同高),再横移滑进
         * 两根张开的筷子臂之间 —— 真实捕获里飞行器是"平移进位"
         * 而不是直落到塔口,直落穿臂既不真实也穿帮。 */
        var u3a = MARS.smoothstep(T.reentryEnd, T.alignStart, t);    // 下降段（6.4s：反推减速、缓慢下降）
        var u3b = MARS.smoothstep(T.alignStart, T.captureStart, t);  // 横移进位段（3.2s：平移滑入臂间）
        var apX = hoverPos.x + 2.45, apZ = hoverPos.z - 0.86;        // 外侧待命点(沿塔→台座轴线外推 2.6 m)
        var dX = MARS.lerp(-2, apX, MARS.easeOutCubic(u3a));
        var dY = MARS.lerp(250, hoverPos.y, MARS.easeInOutQuad(u3a));
        var dZ = MARS.lerp(58, apZ, MARS.easeOutCubic(u3a));
        var slide = MARS.easeInOutQuad(u3b);
        ship.group.position.set(
          MARS.lerp(dX, hoverPos.x, slide),
          dY,
          MARS.lerp(dZ, hoverPos.z, slide)
        );
        // 等离子尾巴延续 PH2 的同一条褪去曲线拖到 9.35 才归零：
        // 火焰点亮之前它还没褪完，交接不断档（PH3 起不再硬清零）
        ship.setPlasma(1 - MARS.smoothstep(7.8, 9.35, t));
        // 筷子捕获不需要着陆腿：全程收拢
        ship.setLegs(0);
        /* 猛禽点火要干脆：真实猛禽点火一亮就是亮的，不随 2.0 s
         * 翻转慢慢爬——翻转开始后 0.35 s 内火焰先冲到 0.68 的
         * 明显可见推力，其后随翻转进度补到满推（取两者较大值，
         * 单调不回落）。收推力从下降到位前 0.6 s 起、到悬停到位
         * 止，曲线形状与放慢前一致，只是随时间轴一同拉伸。 */
        var ignite = MARS.smoothstep(T.reentryEnd, T.reentryEnd + 0.35, t);
        var fire = Math.max(flip, ignite * 0.68) * (1 - MARS.smoothstep(T.alignStart - 0.6, T.captureStart, t) * 0.55);
        if (u3b > 0 && u3b < 1) fire *= 1 - 0.22 * Math.sin(u3b * Math.PI);
        ship.setFlames(fire);
        // 筷子臂张开待命;升降车高度分段处理:飞船离悬停点还远
        // (上方 30 m 外)时停在待机高度 ~7 m 张臂待命,不跟飞船
        // 高度 —— 旧版全程跟随,飞船在 250 m 时升降车连筷子臂
        // 一起被顶到天上脱离塔身;进入 30 m 内再平滑过渡到
        // 跟随捕获点高度(另有 driveTower 内的行程钳制兜底)
        var overY = ship.group.position.y - hoverPos.y;
        var parkShipY = towerGY + 7 - CAPTURE_Y;   // 令升降车目标 = 7 m 的等效 shipY
        var towerShipY = ship.group.position.y;
        if (overY >= 30) {
          towerShipY = parkShipY;
        } else if (overY > 0) {
          var bk = overY / 30;
          var blend = 1 - bk * bk * (3 - 2 * bk);
          towerShipY = parkShipY + (ship.group.position.y - parkShipY) * blend;
        }
        driveTower(MARS.lerp(0.35, 1, MARS.smoothstep(9.4, 11.8, t)), towerShipY, false);
        // 引擎吹尘（越接近台面越猛，尘从台座/坪面扬起）
        if (ship.group.position.y < PAD.mountTopY + 26 && (t % 0.09) < dt) {
          burstDust(new THREE.Vector3(ship.group.position.x, PAD.gy + 0.55, ship.group.position.z),
            (1 + (250 - ship.group.position.y) / 60) | 0, 3 + fire * 5);
        }
        // 相机：地面固定机位（看星舰从天而降、对准捕获塔悬停）
        camera.position.copy(padCamPos);
        camTarget.set(
          ship.group.position.x,
          MARS.lerp(60, PAD.gy + 5, MARS.smoothstep(9.0, T.captureStart, t)) * 0.55 + ship.group.position.y * 0.45,
          ship.group.position.z
        );
        camera.lookAt(camTarget);
        shakePower = MARS.smoothstep(9.0, 10.2, t) * 0.25 * (1 - MARS.smoothstep(T.captureStart - 1.2, T.captureStart - 0.2, t));
        hudState.alt = ship.group.position.y - seatPos.y;   // 直接取本帧渲染 Y:下降段与舰体同一条 easeInOutQuad 曲线,横移段 Y 不变、高度便不变(旧版用整段 smoothstep 独立插值,横移时舰已悬停数字却还在往下掉)
        hudState.vel = MARS.lerp(210, 0, u3);
        hudState.fuel = MARS.lerp(72, 22, u3);
        hudState.arm = t < 11.8 ? '张开中' : '张开待命';
        hudState.load = 0;
      }

      /* ================= PH4a 筷子合拢捕获（悬停夹紧）================= */
      else if (t < T.captured) {
        /* 着色器预热第二段(合拢首帧,只做一次):下降途中异步换上
         * 的 GLB 模型材质在这里补编译 —— 拉长后的下降段把两次
         * 编译摊开在相隔约 10 s 的两个编排时刻,交接帧不再现编译 */
        if (!L._prewarmed2) {
          L._prewarmed2 = true;
          try { if (ctx.renderer && ctx.renderer.compile) ctx.renderer.compile(scene, camera); } catch (e) { /* 预热失败不挡着陆 */ }
        }
        var uc = MARS.smoothstep(T.captureStart, T.captured, t);
        // 悬停微调：小幅浮动随合拢进度收敛，舰体保持对准塔臂
        ship.group.position.set(
          hoverPos.x,
          hoverPos.y + Math.sin(t * 2.2) * 0.05 * (1 - uc),
          hoverPos.z
        );
        ship.group.rotation.set(0, 0, 0);
        ship.setLegs(0);
        // 悬停维持推力（带轻微抖动）—— 真实捕获里发动机一直开着，直到夹紧确认才关机
        ship.setFlames(0.30 + Math.sin(t * 13) * 0.05);
        /* 筷子臂合拢分两段(真实臂的动作节奏):先快速靠拢到离捕获
         * 点一步之遥,再慢速贴合夹紧 —— 一段匀速合到底看着像
         * 夹子玩具,贴合段放慢才有"对准、接触、受力"的重量感。 */
        var closeK = uc < 0.68
          ? MARS.easeOutCubic(uc / 0.68) * 0.88
          : 0.88 + MARS.easeInOutQuad((uc - 0.68) / 0.32) * 0.12;
        driveTower(1 - closeK, ship.group.position.y, true);
        camera.position.copy(padCamPos);
        camTarget.set(ship.group.position.x, ship.group.position.y + 4.6, ship.group.position.z);
        camera.lookAt(camTarget);
        // 夹头贴合瞬间:一下短促的接触顿挫(金属相接的"哐")
        if (uc >= 0.985 && !L._clamped) { L._clamped = true; shakePower = 0.17; sndEvent('clamp'); }
        else shakePower = 0.06;
        hudState.alt = ship.group.position.y - seatPos.y;
        hudState.vel = 0;
        hudState.fuel = MARS.lerp(22, 19, uc);
        hudState.arm = uc < 0.68 ? '合拢中' : (uc < 0.97 ? '贴合捕获点' : '夹紧捕获点');
        // 夹头贴合后段，捕获载荷开始由臂体感知
        hudState.load = Math.round(38 * MARS.smoothstep(0.75, 1, uc));
      }

      /* ================= PH4b 捕获确认（关机 · 舰重交接）================= */
      else if (t < T.lowerStart) {
        var uh = (t - T.captured) / (T.lowerStart - T.captured);
        // 发动机关机，舰体下沉 0.12 把全部重量压到筷子臂上
        ship.group.position.set(hoverPos.x, hoverPos.y - 0.12 * MARS.easeOutCubic(uh), hoverPos.z);
        ship.group.rotation.set(0, 0, 0);
        ship.setFlames(0);
        driveTower(0, ship.group.position.y, true);
        camera.position.copy(padCamPos);
        camTarget.set(ship.group.position.x, ship.group.position.y + 4.6, ship.group.position.z);
        camera.lookAt(camTarget);
        shakePower = Math.max(0, 0.1 - uh * 0.1);
        hudState.alt = ship.group.position.y - seatPos.y;
        hudState.vel = 0;
        hudState.fuel = 19;
        hudState.arm = '已夹紧';
        hudState.load = Math.round(MARS.lerp(38, 92, uh));
      }

      /* ================= PH5a 机械臂下放（带舰落座台座）================= */
      else if (t < T.seated) {
        var ul = MARS.smoothstep(T.lowerStart, T.seated, t);
        var lowY = MARS.lerp(hoverPos.y - 0.12, seatPos.y, MARS.easeInOutQuad(ul));
        ship.group.position.set(seatPos.x, lowY, seatPos.z);
        ship.group.rotation.set(0, 0, 0);
        ship.setFlames(0);
        // 升降车与舰体同速下放：捕获点始终贴在夹头里
        driveTower(0, lowY, true);
        camera.position.copy(padCamPos);
        camTarget.set(seatPos.x, lowY + 4.4, seatPos.z);
        camera.lookAt(camTarget);
        shakePower = 0;
        hudState.alt = lowY - seatPos.y;
        hudState.vel = 0;
        hudState.fuel = 19;
        hudState.arm = '下放中';
        hudState.load = 92 + Math.round(Math.sin(t * 3) * 1);
      }

      /* ================= PH5b 落座固定（臂释放 · 载荷卸到台座）================= */
      else if (t < T.released) {
        if (!L._seated) {
          L._seated = true;
          burstDust(new THREE.Vector3(PAD.x + 2, PAD.gy + 0.6, PAD.z - 4), 160, 6);
          shakePower = 0.3;
          sndEvent('seat');
        }
        var ur = MARS.smoothstep(T.seated, T.released, t);
        ship.group.position.copy(seatPos);
        ship.group.rotation.set(0, 0, 0);
        ship.setFlames(0);
        // 台座承重后筷子臂张开释放，升降车停在原高度
        driveTower(ur * 0.55, seatPos.y, true);
        camera.position.copy(padCamPos);
        camTarget.set(seatPos.x, seatPos.y + 4.4, seatPos.z);
        camera.lookAt(camTarget);
        shakePower = Math.max(0, shakePower - dt * 0.8);
        hudState.alt = 0;
        hudState.vel = 0;
        hudState.fuel = 19;
        hudState.arm = ur < 1 ? '固定中' : '已固定';
        hudState.load = Math.round(MARS.lerp(92, 0, MARS.smoothstep(0.3, 1, ur)));
      }

      /* ================= PH6 移交（摇镜掠过穹顶基地）================= */
      else {
        ship.group.position.copy(seatPos);
        ship.group.rotation.set(0, 0, 0);
        ship.setFlames(0);
        driveTower(0.55, seatPos.y, true);
        hudState.arm = '已固定';
        hudState.load = 0;
        var u5 = MARS.smoothstep(T.released, T.handoff, t);
        var arc = 1 - Math.cos(u5 * Math.PI * 0.5); // 缓出弧线
        camera.position.set(
          MARS.lerp(padCamPos.x, savedExploreCam.pos.x, arc),
          MARS.lerp(padCamPos.y, savedExploreCam.pos.y, arc) + Math.sin(u5 * Math.PI) * 2.4,
          MARS.lerp(padCamPos.z, savedExploreCam.pos.z, arc)
        );
        camTarget.set(
          MARS.lerp(PAD.x + 2, savedExploreCam.look.x, u5),
          MARS.lerp(PAD.gy + 5, savedExploreCam.look.y, u5),
          MARS.lerp(PAD.z - 4, savedExploreCam.look.z, u5)
        );
        camera.lookAt(camTarget);
        shakePower = 0;
        hudState.fuel = 13;
        if (t >= T.handoff) finish(false);
      }

      /* ---- 屏幕震动（CSS 类）---- */
      document.body.classList.toggle('shaking', shakePower > 0.12 && shakePower < 0.3);
      document.body.classList.toggle('shaking-hard', shakePower >= 0.3);

      /* ---- HUD 数字:每帧写入(旧版 5 Hz 节流,数字每 0.2 s 才跳
       * 一次,平滑飞行的舰配上台阶状数字,看着就是不同步;五个小
       * 元素的文本写入逐帧做开销可忽略) ---- */
      altEl.innerHTML = hudState.alt >= 100000 ? fmt(hudState.alt, 'km') : fmt(hudState.alt, 'm');
      velEl.innerHTML = hudState.vel >= 1000
        ? (hudState.vel / 1000).toFixed(1) + ' <small>km/s</small>'
        : hudState.vel.toFixed(0) + ' <small>m/s</small>';
      fuelEl.textContent = Math.max(10, Math.round(hudState.fuel)) + '%';
      if (armEl) armEl.textContent = hudState.arm;
      if (loadEl) loadEl.innerHTML = Math.max(0, hudState.load) + ' <small>t</small>';

      /* 着陆声:把本帧的油门/等离子/速度喂给 sound.js(与画面同源) */
      sndFrame();

      updateDust(dt);
    };

    /* 播放只认 url 参数:?skip=1 跳过;其余情况(?skip=0 或无参数)一律从头播放。
       旧版的永久跳过标记 marsSkip 不再读取,并在此清掉,
       免得老访客浏览器里一直留着这个失效标记、每次打开都被直接送进基地。 */
    try { localStorage.removeItem('marsSkip'); } catch (e) {}
    var q = new URLSearchParams(location.search);
    if (q.get('skip') === '1') {
      setTimeout(function () { skip(); }, 60);
    }

    return L;
  };
})();
