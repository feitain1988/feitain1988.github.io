/* ============================================================
 * 火星小屋 · utils.js
 * 公共工具：确定性随机 / 值噪声 / 缓动 / 几何辅助
 * 全站无 ES module，全部挂 window.MARS 命名空间
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  /* ---------- 确定性随机 (mulberry32) ---------- */
  MARS.rng = function (seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  /* ---------- 数学工具 ---------- */
  MARS.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  MARS.lerp = function (a, b, t) { return a + (b - a) * t; };
  /* smoothstep: 边界 0..1 内平滑 */
  MARS.smoothstep = function (a, b, t) {
    t = MARS.clamp((t - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  MARS.easeOutCubic = function (t) { t = MARS.clamp(t, 0, 1); return 1 - Math.pow(1 - t, 3); };
  MARS.easeInOutQuad = function (t) {
    t = MARS.clamp(t, 0, 1);
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  };
  MARS.easeOutExpo = function (t) {
    t = MARS.clamp(t, 0, 1);
    return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
  };

  /* ---------- 2D 值噪声 + fbm（用于地形高度）---------- */
  function hash2(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return h - Math.floor(h);
  }
  function vnoise(x, y) {
    var xi = Math.floor(x), yi = Math.floor(y);
    var xf = x - xi, yf = y - yi;
    var u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    var a = hash2(xi, yi), b = hash2(xi + 1, yi);
    var c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  MARS.fbm = function (x, y, octaves) {
    var v = 0, amp = 0.5, f = 1;
    for (var i = 0; i < (octaves || 3); i++) {
      v += amp * vnoise(x * f, y * f);
      f *= 2; amp *= 0.5;
    }
    return v; // 0..~1
  };

  /* ---------- 地形高度函数（地形 mesh 和贴地摆放共用）----------
   * 坐标系: y 向上。地形中心 (0,0) 附近被压平作为基地。
   * 陨石坑: [{x,z,r,d}...] 位置半径深度
   * 返回某点的地表高度 y。
   */
  var CRATERS = [
    { x: -34, z: 18, r: 14, d: 3.2 },
    { x: 30, z: -30, r: 11, d: 2.4 },
    { x: 52, z: 34, r: 17, d: 3.6 },
    { x: -48, z: -44, r: 9, d: 2.0 },
    { x: -8, z: 44, r: 10, d: 1.8 }
  ];
  /* 整平盘:星舰着陆场/ISRU 工厂选址,地形在此压平到 h(高度为原始地形实测值) */
  var FLATS = [
    { x: -52, z: 50, r: 17, h: 3.44 },    // 主着陆场 Starbase(西北,外移后;h 为新址原始地形实测值)
    { x: 31, z: 67, r: 15, h: 1.10 },     // 备用着陆场(随主台同向量外移,保持相对布局)
    { x: -38, z: 56, r: 12, h: 3.10 }     // ISRU 燃料工厂(主着陆场东侧)
  ];
  /* 基地整平的「柔和压平系数」(0=全平,1=原始地形):
   * 过渡带从旧版的 40→62 拉长到 40→108(smootherstep 缓坡),
   * 边界再叠一层低频噪声起伏(±13m,38m 内淡入为 0),圆心土坎
   * 变成不规则的缓坡裙边。mars.js 的顶点色压实土色渐变与
   * drone/巡逻/步行采样共用此函数,几何与颜色边缘同源 */
  MARS.baseFlatFactor = function (x, z) {
    var dist = Math.sqrt(x * x + z * z);
    if (dist <= 40) return 0;
    var wob = (MARS.fbm(x * 0.018 + 31, z * 0.018 - 17, 2) - 0.5) * 26
      * MARS.smoothstep(38, 70, dist);
    var t = MARS.clamp((dist + wob - 40) / 68, 0, 1);
    return t * t * t * (t * (t * 6 - 15) + 10);   // smootherstep
  };
  MARS.terrainHeight = function (x, z) {
    // 基础起伏
    var h = MARS.fbm(x * 0.021 + 10, z * 0.021 - 4, 4) * 9 - 3.2;
    h += MARS.fbm(x * 0.09, z * 0.09, 2) * 0.7; // 细碎噪
    // 边缘抬升（视觉收边，像起伏丘陵）
    var dist = Math.sqrt(x * x + z * z);
    if (dist > 92) h += (dist - 92) * 0.16;
    /* 中心压平:48m 内与旧版 smoothstep(40,62) 严格一致(全部
     * 穹顶/固定设施的地面高度一寸不变);48→75m 渐变到柔和压平
     * 系数——土坎被拉成缓坡裙边,俯瞰不再像一张方毯铺在地表上。
     * 48m 外的设施(南带能源/水区、岩石、巡逻路径)都逐点采样
     * 本函数,高度变化自动跟随,不会悬空也不会沉地 */
    var flatOld = MARS.smoothstep(40, 62, dist);
    var flat = flatOld + (MARS.baseFlatFactor(x, z) - flatOld) * MARS.smoothstep(48, 75, dist);
    h *= flat;
    // 陨石坑
    for (var i = 0; i < CRATERS.length; i++) {
      var c = CRATERS[i];
      var dx = x - c.x, dz = z - c.z;
      var d = Math.sqrt(dx * dx + dz * dz);
      if (d < c.r) {
        var k = 1 - d / c.r;
        h -= c.d * k * k; // 平滑碗形
      }
    }
    // 整平盘(发射场/工厂地坪,边缘平滑过渡)
    for (var fi = 0; fi < FLATS.length; fi++) {
      var f = FLATS[fi];
      var fdx = x - f.x, fdz = z - f.z;
      var fd = Math.sqrt(fdx * fdx + fdz * fdz);
      if (fd < f.r) {
        var fk = 1 - MARS.smoothstep(f.r * 0.55, f.r, fd);
        h = h * (1 - fk) + f.h * fk;
      }
    }
    return h;
  };
  MARS.craters = CRATERS;

  /* ---------- 体素几何辅助 ---------- */
  var _box = null, _unitBox = null;
  MARS.sharedBox = function () {
    if (!_box) _box = new THREE.BoxGeometry(1, 1, 1);
    return _box;
  };

  /**
   * 创建一个体素块（Box）。y 参数是「底部」离地高度，内部换算为中心。
   * mat: THREE 材质; x,y,z: 中心 x/z + 底 y; w,h,d: 尺寸
   */
  MARS.vox = function (mat, x, y, z, w, h, d, opts) {
    opts = opts || {};
    var m = new THREE.Mesh(MARS.sharedBox(), mat);
    m.scale.set(w, h, d);
    m.position.set(x, y + h / 2, z);
    m.castShadow = opts.castShadow !== false;
    m.receiveShadow = opts.receiveShadow !== false;
    return m;
  };

  /* 需要独立 UV 缩放的长条体素（屋顶/路沿），克隆几何避免共享 */
  MARS.voxUV = function (mat, x, y, z, w, h, d, uvScale, opts) {
    opts = opts || {};
    var g = new THREE.BoxGeometry(w, h, d);
    var uv = g.attributes.uv, i;
    for (i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (w * (uvScale || 0.5)), uv.getY(i) * (h * (uvScale || 0.5)));
    }
    var m = new THREE.Mesh(g, mat);
    m.position.set(x, y + h / 2, z);
    m.castShadow = opts.castShadow !== false;
    m.receiveShadow = opts.receiveShadow !== false;
    return m;
  };

  /* 材质工厂（带缓存）：贴图 + Lambert / Basic */
  var _matCache = {};
  MARS.matLambert = function (tex, opts) {
    opts = opts || {};
    var key = 's' + (tex ? tex.uuid : 'c' + (opts.color || '')) + (opts.emissive || '') + (opts.roughness||'') + (opts.metalness||'') +
      (opts.emissiveIntensity != null ? 'e' + opts.emissiveIntensity : '') +
      (opts.transparent ? 't' + opts.opacity : '') + (opts.side || '');
    if (!_matCache[key]) {
      var p = {};
      if (tex) p.map = tex;
      if (opts.color) p.color = opts.color;
      if (opts.emissive) p.emissive = opts.emissive;
      if (opts.emissiveIntensity) p.emissiveIntensity = opts.emissiveIntensity;
      if (opts.transparent) { p.transparent = true; p.opacity = opts.opacity != null ? opts.opacity : 1; }
      if (opts.side) p.side = opts.side;
      p.roughness = opts.roughness != null ? opts.roughness : 0.85;
      p.metalness = opts.metalness != null ? opts.metalness : 0.0;
      p.envMapIntensity = opts.envMapIntensity != null ? opts.envMapIntensity : 0.5;
      _matCache[key] = new THREE.MeshStandardMaterial(p);
    }
    return _matCache[key];
  };
  MARS.matBasic = function (tex, opts) {
    opts = opts || {};
    var key = 'B' + (tex ? tex.uuid : 'c' + (opts.color || '')) +
      (opts.transparent ? 't' + opts.opacity : '') + (opts.side || '');
    if (!_matCache[key]) {
      var p = {};
      if (tex) p.map = tex;
      if (opts.color) p.color = opts.color;
      if (opts.transparent) { p.transparent = true; p.opacity = opts.opacity != null ? opts.opacity : 1; }
      if (opts.side) p.side = opts.side;
      _matCache[key] = new THREE.MeshBasicMaterial(p);
    }
    return _matCache[key];
  };


  /* PBR 材质工厂(写实渲染):Standard 材质 + 缓存,供人物/机器人等主角模型使用 */
  var _stdCache = {};
  MARS.matStd = function (tex, opts) {
    opts = opts || {};
    var key = 'p' + (tex ? tex.uuid : 'c' + (opts.color || '')) +
      'r' + (opts.roughness != null ? opts.roughness : '') +
      'm' + (opts.metalness != null ? opts.metalness : '') +
      'e' + (opts.envMapIntensity != null ? opts.envMapIntensity : '') +
      (opts.emissive || '') + (opts.transparent ? 't' + opts.opacity : '') + (opts.side || '');
    if (!_stdCache[key]) {
      var p = { roughness: opts.roughness != null ? opts.roughness : 0.7,
                metalness: opts.metalness != null ? opts.metalness : 0.0,
                envMapIntensity: opts.envMapIntensity != null ? opts.envMapIntensity : 0.7 };
      if (tex) p.map = tex;
      if (opts.color != null) p.color = opts.color;
      if (opts.emissive) { p.emissive = opts.emissive; p.emissiveIntensity = opts.emissiveIntensity != null ? opts.emissiveIntensity : 1; }
      if (opts.transparent) { p.transparent = true; p.opacity = opts.opacity != null ? opts.opacity : 1; }
      if (opts.side) p.side = opts.side;
      _stdCache[key] = new THREE.MeshStandardMaterial(p);
    }
    return _stdCache[key];
  };

  /* 调色板（火星色系）*/
  MARS.PAL = {
    soilA: 0xb4603a, soilB: 0x9a4c2e, soilC: 0xd07a4a,
    sky1: 0xd98d5c, sky2: 0x8a4b36, sky3: 0x2b1a22,
    warm: 0xffcf8a, hull: 0xf2efe9, roof: 0xb5533a, roof2: 0x8e3f2c,
    metal: 0x8d8d92, metalDark: 0x4d4d52,
    glass: 0x9ed4c8, leaf: 0x4f9e4f, leafDark: 0x3c7a3c,
    path: 0xc4a58c, rock: 0x6b4433
  };

  /* ============================================================
   * 全站共用碰撞与移动求解(修复 NPC/FPV 穿模的系统性问题)
   * 障碍来源统一一处:MARS.ZONES.obstacles(dome.js 登记,含室内家具
   * 与室外设施,仅 h ≥ 0.8 的挡路)+ MARS.ZONES.doors(动态气阀门,
   * 关着时挡路;外层气闸门对宠物 kind='pet' 永远挡路——宠物不出舱)。
   * opts: { kind:'person'|'robot'|'pet', passDoor: 放行的门对象 }
   * ============================================================ */
  MARS.BODY_R = { person: 0.30, robot: 0.32, pet: 0.28 };
  /* 动态实体身体(creatures.js 建模后登记):{p: 实体组 position 的
   * 引用, r: 身体半径}。hitObstacle 一并查它 —— 此前只有静态障碍
   * 与门,移动实体彼此不可见,狗能径直穿过 ARIA 的身体。现在所有
   * 会走动的实体(狗/宇航员/指挥官/女队员/ARIA/各机器人)互相都
   * 是障碍:moveActor 的滑墙/推出逻辑对实体同样生效(返回带 x/z/r
   * 的伪障碍即可),效果是绕行而非穿身。opts.self = 移动者自己的
   * position 引用,跳过自身。 */
  MARS.entityBodies = [];
  MARS.hitObstacle = function (x, z, bodyR, opts) {
    var Z = MARS.ZONES;
    if (!Z) return null;
    var i, o, dx, dz, rr;
    if (Z.obstacles) {
      for (i = 0; i < Z.obstacles.length; i++) {
        o = Z.obstacles[i];
        if (o.h < 0.8) continue;
        dx = x - o.x; dz = z - o.z; rr = o.r + bodyR;
        if (dx * dx + dz * dz < rr * rr) return o;
      }
    }
    var bodies = MARS.entityBodies;
    for (i = 0; i < bodies.length; i++) {
      var eb = bodies[i];
      if (opts && opts.self && eb.p === opts.self) continue;
      dx = x - eb.p.x; dz = z - eb.p.z; rr = eb.r + bodyR;
      if (dx * dx + dz * dz < rr * rr) return { x: eb.p.x, z: eb.p.z, r: eb.r };
    }
    if (Z.doors) {
      var kind = (opts && opts.kind) || 'person';
      for (i = 0; i < Z.doors.length; i++) {
        var d = Z.doors[i];
        if (opts && opts.passDoor === d) continue;
        var blocked = (d.kind === 'outer' && kind === 'pet') ? true : d.open < 0.5;
        if (!blocked) continue;
        dx = x - d.x; dz = z - d.z; rr = 1.05 + bodyR;
        if (dx * dx + dz * dz < rr * rr) return d;
      }
    }
    return null;
  };
  /* 尝试把 pos 沿 (dx,dz) 移动:整步不行就分轴滑墙,再不行沿障碍
   * 切线推出(绕行)。返回 true=位置有变化,false=完全被挡。 */
  MARS.moveActor = function (pos, dx, dz, bodyR, opts) {
    if (!dx && !dz) return true;
    /* 实体间碰撞:把自己的 position 作为 self 传下去,hitObstacle
     * 查动态实体时跳过自身、挡住其他所有实体 */
    if (!opts) opts = {};
    if (!opts.self) {
      opts = { kind: opts.kind, passDoor: opts.passDoor, self: pos };
    }
    /* 内外分界:每种走法(整步/分轴滑墙/推出)都还要过 crossBlocked
     * —— 跨增压区边界只能经门,巡逻与附身驾驶同一套(见下) */
    var cross = function (tx, tz) { return MARS.crossBlocked(pos.x, pos.z, tx, tz, opts); };
    var nx = pos.x + dx, nz = pos.z + dz;
    if (!MARS.hitObstacle(nx, nz, bodyR, opts) && !cross(nx, nz)) { pos.x = nx; pos.z = nz; return true; }
    if (!MARS.hitObstacle(nx, pos.z, bodyR, opts) && !cross(nx, pos.z)) { pos.x = nx; return true; }
    if (!MARS.hitObstacle(pos.x, nz, bodyR, opts) && !cross(pos.x, nz)) { pos.z = nz; return true; }
    var o = MARS.hitObstacle(nx, nz, bodyR, opts);
    if (o) {
      var ox = nx - o.x, oz = nz - o.z;
      var od = Math.hypot(ox, oz) || 0.001;
      var orad = (o.r != null ? o.r : 1.05) + bodyR + 0.02;
      var px = o.x + ox / od * orad, pz = o.z + oz / od * orad;
      if (!MARS.hitObstacle(px, pz, bodyR, opts) && !cross(px, pz)) { pos.x = px; pos.z = pz; return true; }
    }
    return false;
  };

  /* ============================================================
   * 内外分界(增压区)碰撞 —— 修复「附身驾驶穿走廊管壁/穹壳」
   * 此前 hitObstacle 只有家具圈/门圈/实体:穹顶壳与走廊管壁从
   * 没进过任何碰撞注册表,巡逻靠路点不出界、看不出来;附身驾驶
   * (possessStep,与巡逻共用 moveActor)却能径直穿走廊管壁到
   * 室外(用户实测:附身狗从走廊穿墙出去;气阀外门反而挡得住,
   * 因为门圈存在且外门对宠物永久封锁)。
   * 现在把增压区做成显式区域 regionInside:穹顶圆(ZONES.circles
   * 还原到壳面 R-0.25)+ 走廊条带(MARS.TUBES,半宽 1.35)+ 主
   * 气闸条带(止于外门)+ 维护间条带/盒(ZONES.regionStrips /
   * regionBoxes,facilities.js 登记)。条带用「限长胶囊」:端点
   * 外延 ≤0.35m,保证区域止于门面、翻转点落在门旁。
   * crossBlocked:一步之内区域归属翻转(内→外或外→内),就必须
   * 落在某扇「对该移动者可通行」的门 1.35m 内(门已开 ≥0.5,
   * 或正是 passDoor 放行的那扇;外门对宠物永不算可通行),否
   * 则挡下。于是任何实体——巡逻/AI/附身驾驶——都只能经门
   * 进出增压区,管壁与穹壳再无缺口。FPV 漫游在 main.js 里也
   * 调用同一 crossBlocked,口径一致。
   * ============================================================ */
  function stripInside(x, z, s, hw) {
    var vx = s.bx - s.ax, vz = s.bz - s.az;
    var L = Math.hypot(vx, vz), L2 = L * L;
    var t = ((x - s.ax) * vx + (z - s.az) * vz) / L2;
    var tc = MARS.clamp(t, 0, 1);
    if (Math.abs(t - tc) * L > 0.35) return false;
    var px = s.ax + vx * tc, pz = s.az + vz * tc;
    return (x - px) * (x - px) + (z - pz) * (z - pz) < hw * hw;
  }
  MARS.regionInside = function (x, z) {
    var Z = MARS.ZONES;
    if (!Z) return false;
    var i, dx, dz;
    for (i = 0; i < Z.circles.length; i++) {
      var c = Z.circles[i], rr = c.r + 0.45;   // ZONES 圆是 R-0.7 的可行走圆,还原到壳面 R-0.25
      dx = x - c.x; dz = z - c.z;
      if (dx * dx + dz * dz < rr * rr) return true;
    }
    var T = MARS.TUBES || [];
    for (i = 0; i < T.length; i++) if (stripInside(x, z, T[i], 1.35)) return true;
    if (stripInside(x, z, { ax: 0, az: 8.8, bx: 0, bz: 14.15 }, 2.05)) return true;   // 主气闸筒(止于外门 z=14.15)
    var rs = Z.regionStrips || [];
    for (i = 0; i < rs.length; i++) if (stripInside(x, z, rs[i], rs[i].hw)) return true;
    var rb = Z.regionBoxes || [];
    for (i = 0; i < rb.length; i++) {
      var b = rb[i];
      dx = x - b.cx; dz = z - b.cz;
      var lx = dx * b.cos - dz * b.sin;
      var lz = dx * b.sin + dz * b.cos;
      if (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd) return true;
    }
    return false;
  };
  MARS.crossBlocked = function (x0, z0, x1, z1, opts) {
    var Z = MARS.ZONES;
    if (!Z) return false;
    if (MARS.regionInside(x0, z0) === MARS.regionInside(x1, z1)) return false;
    var kind = (opts && opts.kind) || 'person';
    var doors = Z.doors || [];
    var mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    for (var i = 0; i < doors.length; i++) {
      var d = doors[i];
      var pass = (opts && opts.passDoor === d) ||
        (d.open >= 0.5 && !(d.kind === 'outer' && kind === 'pet'));
      if (!pass) continue;
      var dx = mx - d.x, dz = mz - d.z;
      if (dx * dx + dz * dz < 1.35 * 1.35) return false;
      dx = x1 - d.x; dz = z1 - d.z;
      if (dx * dx + dz * dz < 1.35 * 1.35) return false;
    }
    return true;
  };
  /* 是否在基地增压区内(任一穹顶圆 / 拱廊 / 气闸通道内)——
   * EVA 进舱后脚底高度从地形切到室内地板用 */
  MARS.insideBase = function (x, z) {
    var Z = MARS.ZONES;
    if (!Z) return false;
    var i, c, dx, dz;
    for (i = 0; i < Z.circles.length; i++) {
      c = Z.circles[i]; dx = x - c.x; dz = z - c.z;
      if (dx * dx + dz * dz < (c.r + 1.6) * (c.r + 1.6)) return true;
    }
    for (i = 0; i < Z.corridors.length; i++) {
      var s = Z.corridors[i];
      var vx = s.bx - s.ax, vz = s.bz - s.az, L2 = vx * vx + vz * vz;
      var t = ((x - s.ax) * vx + (z - s.az) * vz) / L2;
      t = MARS.clamp(t, 0, 1);
      var px = s.ax + vx * t, pz = s.az + vz * t;
      if ((x - px) * (x - px) + (z - pz) * (z - pz) < (s.hw + 0.9) * (s.hw + 0.9)) return true;
    }
    return false;
  };

  /* DOM 帮助 */
  MARS.$ = function (sel) { return document.querySelector(sel); };
  MARS.setText = function (el, text) { if (el) el.textContent = text; };
})();
