/* ============================================================
 * 火星基地 · sky.js
 * 星空模式(视角栏第 6 种视角「🌌 星空」,main.js 负责相机):
 * 夜里站在基地南侧空地抬头看火星的夜空 —— 和地球不一样:
 *   · 地球是一颗亮蓝色的晨星/昏星(内行星视角,距日角距 <47°),
 *     位置/星等/地火距离/单程光行时全部按真实星历现算;
 *   · 火卫一约 4 小时横过天空(星历在 mars.js,这里读它的状态),
 *     火卫二周期 30.3 小时,慢得多;
 *   · 水星/金星/木星/土星按 JPL 开普勒轨道根数(Table 1,
 *     1800–2050 有效)以模拟时刻实时计算火星心位置;
 *   · 恒星是 J2000 亮星表(约 130 颗)+ 20 个星座的连线 ——
 *     从火星看星座与地球相同,但北天极落在天鹅座方向,
 *     没有北极星(地球的北极星偏在极点外约 37°)。
 * 坐标变换:IAU 火星自转极(α0/δ0/W)+ 杰泽罗站心系,与站内
 * Mars24 太阳位置交叉校验过(高度角误差 <0.25°,方位角在
 * 高度 <60° 时 <0.5°;近天顶处方位本身病态,不作数)。
 * 本文件只读 MARS.mt.state / MARS.phobos / MARS.deimos /
 * MARS.sunState,3D 标记与标注只在星空模式激活时创建/显示;
 * MARS.skyState 每秒刷新一次(供基地助手与探针读地球状态)。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  var DEG = Math.PI / 180;
  var LAT = 18.4, LON_E = 77.6;                       // 杰泽罗·毅力号着陆区
  var TAI_UTC = (MARS.LEAP && isFinite(MARS.LEAP.taiUtc)) ? MARS.LEAP.taiUtc : 37;
  var AU_KM = 149597870.7, LIGHT_MIN_PER_AU = 8.316746;

  function mod(x, m) { return ((x % m) + m) % m; }
  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function norm3(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function rot3(v, ax, angDeg) {
    var a = angDeg * DEG, c = Math.cos(a), s = Math.sin(a), d = dot3(ax, v);
    return [
      v[0] * c + (ax[1] * v[2] - ax[2] * v[1]) * s + ax[0] * d * (1 - c),
      v[1] * c + (ax[2] * v[0] - ax[0] * v[2]) * s + ax[1] * d * (1 - c),
      v[2] * c + (ax[0] * v[1] - ax[1] * v[0]) * s + ax[2] * d * (1 - c)
    ];
  }
  /* ICRF 单位矢量 → 本站高度角/方位角(度)+ 场景方向(与
   * martiantime 的 dir 同约定:北=-z,东=+x,归一化) */
  function altAzOf(fr, b) {
    var el = Math.asin(clamp(dot3(b, fr.up), -1, 1)) / DEG;
    var az = mod(Math.atan2(dot3(b, fr.east), dot3(b, fr.north)) / DEG, 360);
    return {
      el: el, az: az,
      dir: [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG)]
    };
  }
  /* 火星自转参考系(IAU 2009 根数):自转极 + 本初子午线方向
   * → 站心 up/north/east 三轴(均为 ICRF 单位矢量) */
  function marsFrame(simMs) {
    var jdTT = 2440587.5 + simMs / 86400000 + (TAI_UTC + 32.184) / 86400;
    var d = jdTT - 2451545.0, T = d / 36525;
    var a0 = (317.68143 - 0.1061 * T) * DEG, d0 = (52.88650 - 0.0609 * T) * DEG;
    var W = 176.630 + 350.89198226 * d;
    var pole = [Math.cos(d0) * Math.cos(a0), Math.cos(d0) * Math.sin(a0), Math.sin(d0)];
    var node = norm3(cross3([0, 0, 1], pole));
    var mer = rot3(rot3(node, pole, W), pole, LON_E);
    var up = rot3(mer, norm3(cross3(pole, mer)), -LAT);
    var pn = dot3(pole, up);
    var north = norm3([pole[0] - pn * up[0], pole[1] - pn * up[1], pole[2] - pn * up[2]]);
    return { T: T, pole: pole, node: node, up: up, north: north, east: norm3(cross3(north, up)) };
  }
  /* 绕自转极的极角(自 node 起算):只用来判行星在太阳东/西侧
   * (晨星/昏星),不作绝对赤经用 */
  function poleAngle(fr, b) {
    var y = norm3(cross3(fr.pole, fr.node));
    return mod(Math.atan2(dot3(b, y), dot3(b, fr.node)) / DEG, 360);
  }

  /* ---------- 行星星历:JPL 开普勒根数(Table 1) ---------- */
  var PLANETS = [
    { id: 'mercury', name: '水星', en: 'MERCURY', color: '#c9b8a3', V: -0.42, a: 0.38709927, e: 0.20563593, I: 7.00497902, L: 252.25032350, lp: 77.45779628, om: 48.33076593, da: 0.00000037, de: 0.00001906, dI: -0.00594749, dL: 149472.67411175, dlp: 0.16047689, dom: -0.12534081 },
    { id: 'venus', name: '金星', en: 'VENUS', color: '#f2dfae', V: -4.40, a: 0.72333566, e: 0.00677672, I: 3.39467605, L: 181.97909950, lp: 131.60246718, om: 76.67984255, da: 0.00000390, de: -0.00004107, dI: -0.00078890, dL: 58517.81538729, dlp: 0.00268329, dom: -0.27769418 },
    { id: 'earth', name: '地球', en: 'EARTH', color: '#7db8ff', V: -3.86, a: 1.00000261, e: 0.01671123, I: -0.00001531, L: 100.46457166, lp: 102.93768193, om: 0.0, da: 0.00000562, de: -0.00004392, dI: -0.01294668, dL: 35999.37244981, dlp: 0.32327364, dom: 0.0 },
    { id: 'jupiter', name: '木星', en: 'JUPITER', color: '#e8cf9f', V: -9.40, a: 5.20288700, e: 0.04838624, I: 1.30439695, L: 34.39644051, lp: 14.72847983, om: 100.47390909, da: -0.00011607, de: -0.00013253, dI: -0.00183714, dL: 3034.74612775, dlp: 0.21252668, dom: 0.20469106 },
    { id: 'saturn', name: '土星', en: 'SATURN', color: '#dcc794', V: -8.88, a: 9.53667594, e: 0.05386179, I: 2.48599187, L: 49.95424423, lp: 92.59887831, om: 113.66242448, da: -0.00125060, de: -0.00050991, dI: 0.00193609, dL: 1222.49362201, dlp: -0.41897216, dom: -0.28867794 }
  ];
  var MARS_ELEM = { a: 1.52371034, e: 0.09339410, I: 1.84969142, L: -4.55343205, lp: -23.94362959, om: 49.55953891, da: 0.00001847, de: 0.00007882, dI: -0.00813131, dL: 19140.30268499, dlp: 0.44441088, dom: -0.29257343 };
  var EPS = 23.439281 * DEG;   // J2000 黄赤交角(黄道→赤道旋转)
  function helioEq(p, T) {
    var a = p.a + p.da * T, e = p.e + p.de * T, I = (p.I + p.dI * T) * DEG;
    var L = mod(p.L + p.dL * T, 360), lp = p.lp + p.dlp * T, omD = p.om + p.dom * T, om = omD * DEG;
    var w = (lp - omD) * DEG, M = mod(L - lp, 360) * DEG;
    var E = M;
    for (var k = 0; k < 10; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    var xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    var cw = Math.cos(w), sw = Math.sin(w), co = Math.cos(om), so = Math.sin(om), ci = Math.cos(I), si = Math.sin(I);
    var x = (cw * co - sw * so * ci) * xp + (-sw * co - cw * so * ci) * yp;
    var y = (cw * so + sw * co * ci) * xp + (-sw * so + cw * co * ci) * yp;
    var z = (sw * si) * xp + (cw * si) * yp;
    return [x, y * Math.cos(EPS) - z * Math.sin(EPS), y * Math.sin(EPS) + z * Math.cos(EPS)];
  }

  /* 全部天体在 simMs 时刻的站心位置。返回:
   * { sun:{el,az}, bodies:[{id,name,en,kind,el,az,dir,mag,distAU,
   *   lightMin,phase,elong,ew,color}], stars 见 starAltAz } */
  function bodiesAt(simMs) {
    var fr = marsFrame(simMs);
    var mH = helioEq(MARS_ELEM, fr.T);
    var rM = Math.hypot(mH[0], mH[1], mH[2]);
    var sunU = norm3([-mH[0], -mH[1], -mH[2]]);
    var sun = altAzOf(fr, sunU);
    var sunPA = poleAngle(fr, sunU);
    var out = [];
    for (var i = 0; i < PLANETS.length; i++) {
      var p = PLANETS[i];
      var pH = helioEq(p, fr.T);
      var rel = [pH[0] - mH[0], pH[1] - mH[1], pH[2] - mH[2]];
      var dist = Math.hypot(rel[0], rel[1], rel[2]);
      var u = norm3(rel);
      var aa = altAzOf(fr, u);
      var rH = Math.hypot(pH[0], pH[1], pH[2]);
      var phase = Math.acos(clamp((rH * rH + dist * dist - rM * rM) / (2 * rH * dist), -1, 1)) / DEG;
      var mag = p.V + 5 * Math.log10(rH * dist);
      if (p.id === 'venus') mag += 0.0103 * phase + 0.000057 * phase * phase - 0.00000013 * phase * phase * phase;
      if (p.id === 'mercury') mag += 0.038 * phase - 0.000273 * phase * phase + 0.000002 * phase * phase * phase;
      if (p.id === 'earth') mag += 0.002 * phase;
      var dRA = mod(poleAngle(fr, u) - sunPA + 540, 360) - 180;
      out.push({
        id: p.id, name: p.name, en: p.en, kind: 'planet', color: p.color,
        el: aa.el, az: aa.az, dir: aa.dir, mag: mag,
        distAU: dist, distKm: dist * AU_KM, lightMin: dist * LIGHT_MIN_PER_AU,
        phase: phase,
        elong: Math.acos(clamp(dot3(u, sunU), -1, 1)) / DEG,
        /* 内行星:在太阳西侧(极角更小)→ 先于太阳升起 = 晨星;
           在太阳东侧 → 太阳落后还挂着 = 昏星 */
        ew: (p.id === 'earth' || p.id === 'venus' || p.id === 'mercury')
          ? (dRA < 0 ? '晨星' : '昏星') : null
      });
    }
    /* 两颗卫星:星历在 mars.js(与 3D 模型同源),这里只读状态 */
    function moonRow(id, name, en, st, color, note) {
      if (!st || !isFinite(st.elevDeg)) return null;
      var el = st.elevDeg, az = st.azDeg || 0;
      return {
        id: id, name: name, en: en, kind: 'moon', color: color,
        el: el, az: az, note: note, mag: null,
        dir: [Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG)]
      };
    }
    var ph = moonRow('phobos', '火卫一', 'PHOBOS', MARS.phobos, '#b8a898', '周期 7.65 h · 西升东落 · 约 4 小时横过天空');
    if (ph) out.push(ph);
    var de = moonRow('deimos', '火卫二', 'DEIMOS', MARS.deimos, '#9a8f83', '周期 30.3 h · 远而慢,整夜挪不了多少');
    if (de) out.push(de);
    return { sun: sun, bodies: out, frame: fr };
  }

  /* ---------- 亮星表(J2000 赤经/赤纬)+ 星座连线 ----------
   * stars: [赤经°, 赤纬°, 星等, 中文名, 英文名];lines 为星序号对。
   * 恒星视差在地火之间可忽略:从火星看的星空与地球同一套坐标,
   * 只是自转极指向不同(由 marsFrame 处理)。 */
  var CONS = [
    { id: 'uma', name: '大熊座 · 北斗', en: 'URSA MAJOR', stars: [
      [165.93, 61.75, 1.8, '天枢', 'Dubhe'], [165.46, 56.38, 2.4, '天璇', 'Merak'],
      [178.46, 53.69, 2.4, '天玑', 'Phecda'], [183.86, 57.03, 3.3, '天权', 'Megrez'],
      [193.51, 55.96, 1.8, '玉衡', 'Alioth'], [200.98, 54.93, 2.3, '开阳', 'Mizar'],
      [206.89, 49.31, 1.9, '摇光', 'Alkaid']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 0], [3, 4], [4, 5], [5, 6]] },
    { id: 'umi', name: '小熊座', en: 'URSA MINOR', stars: [
      [37.95, 89.26, 2.0, '北极星', 'Polaris'], [263.01, 86.59, 4.4, '', 'Yildun'],
      [252.90, 82.04, 4.2, '', 'ε UMi'], [236.02, 77.79, 4.3, '', 'ζ UMi'],
      [222.68, 74.16, 2.1, '帝星', 'Kochab'], [230.18, 71.83, 3.0, '', 'Pherkad']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 3]] },
    { id: 'cas', name: '仙后座', en: 'CASSIOPEIA', stars: [
      [2.29, 59.15, 2.3, '王良四', 'Caph'], [10.13, 56.54, 2.2, '王良一', 'Schedar'],
      [14.18, 60.72, 2.5, '策', 'γ Cas'], [21.45, 60.24, 2.7, '', 'Ruchbah'],
      [28.60, 63.67, 3.4, '', 'Segin']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4]] },
    { id: 'cep', name: '仙王座', en: 'CEPHEUS', stars: [
      [319.64, 62.59, 2.4, '天钩五', 'Alderamin'], [322.16, 70.56, 3.2, '', 'Alfirk'],
      [354.79, 77.63, 3.2, '', 'Errai'], [337.29, 58.42, 4.1, '造父一', 'δ Cep'],
      [332.63, 58.20, 3.4, '', 'ζ Cep']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
    { id: 'and', name: '仙女座', en: 'ANDROMEDA', stars: [
      [2.10, 29.09, 2.1, '壁宿一', 'Alpheratz'], [9.86, 30.86, 3.3, '', 'δ And'],
      [17.43, 35.62, 2.1, '奎宿七', 'Mirach'], [30.97, 42.33, 2.3, '天大将军一', 'Almach']],
      lines: [[0, 1], [1, 2], [2, 3]] },
    { id: 'peg', name: '飞马座', en: 'PEGASUS', stars: [
      [346.19, 15.21, 2.5, '室宿一', 'Markab'], [345.94, 28.08, 2.4, '室宿二', 'Scheat'],
      [2.10, 29.09, 2.1, '壁宿一', 'Alpheratz'], [3.31, 15.18, 2.8, '壁宿二', 'Algenib']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 0]] },
    { id: 'per', name: '英仙座', en: 'PERSEUS', stars: [
      [51.08, 49.86, 1.8, '天船三', 'Mirfak'], [47.04, 40.96, 2.1, '大陵五', 'Algol'],
      [46.00, 53.50, 2.9, '', 'γ Per'], [55.70, 47.79, 3.0, '', 'δ Per'],
      [46.30, 38.84, 3.4, '', 'ρ Per']],
      lines: [[2, 0], [0, 3], [0, 1], [1, 4]] },
    { id: 'aur', name: '御夫座', en: 'AURIGA', stars: [
      [79.17, 46.00, 0.1, '五车二', 'Capella'], [89.88, 44.95, 1.9, '五车三', 'Menkalinan'],
      [89.93, 37.21, 2.6, '', 'Mahasim'], [81.57, 28.61, 1.7, '五车五', 'Elnath'],
      [74.25, 33.17, 2.7, '五车一', 'Hassaleh']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0]] },
    { id: 'tau', name: '金牛座', en: 'TAURUS', stars: [
      [69.00, 16.51, 0.9, '毕宿五', 'Aldebaran'], [81.57, 28.61, 1.7, '五车五', 'Elnath'],
      [56.58, 24.11, 2.9, '昴宿六', 'Alcyone'], [64.95, 15.63, 3.7, '', 'γ Tau'],
      [65.60, 17.54, 3.8, '', 'δ Tau'], [67.15, 19.18, 3.5, '', 'ε Tau'],
      [67.16, 15.87, 3.4, '', 'θ Tau']],
      lines: [[5, 4], [4, 3], [3, 6], [3, 0], [0, 1]] },
    { id: 'ori', name: '猎户座', en: 'ORION', stars: [
      [88.79, 7.41, 0.5, '参宿四', 'Betelgeuse'], [81.28, 6.35, 1.6, '参宿五', 'Bellatrix'],
      [85.19, -1.94, 1.9, '参宿一', 'Alnitak'], [84.05, -1.20, 1.7, '参宿二', 'Alnilam'],
      [83.00, -0.30, 2.2, '参宿三', 'Mintaka'], [86.94, -9.67, 2.1, '参宿六', 'Saiph'],
      [78.63, -8.20, 0.2, '参宿七', 'Rigel'], [83.78, 9.93, 3.3, '觜宿一', 'Meissa']],
      lines: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6], [0, 7], [1, 7]] },
    { id: 'cma', name: '大犬座', en: 'CANIS MAJOR', stars: [
      [101.29, -16.72, -1.5, '天狼', 'Sirius'], [104.66, -28.97, 1.5, '弧矢七', 'Adhara'],
      [107.10, -26.39, 2.4, '', 'Wezen'], [100.82, -17.99, 2.8, '', 'Aludra'],
      [95.68, -20.14, 1.8, '', 'Mirzam']],
      lines: [[0, 4], [0, 2], [2, 1], [2, 3]] },
    { id: 'cmi', name: '小犬座', en: 'CANIS MINOR', stars: [
      [114.83, 5.22, 0.3, '南河三', 'Procyon'], [111.79, 8.29, 2.9, '南河二', 'Gomeisa']],
      lines: [[0, 1]] },
    { id: 'gem', name: '双子座', en: 'GEMINI', stars: [
      [113.65, 31.89, 1.6, '北河二', 'Castor'], [116.33, 28.03, 1.1, '北河三', 'Pollux'],
      [99.43, 16.40, 1.9, '井宿三', 'Alhena'], [105.03, 21.98, 3.5, '', 'Wasat'],
      [100.90, 25.13, 2.9, '', 'Mebsuta'], [95.74, 22.51, 2.9, '', 'Tejat']],
      lines: [[0, 1], [0, 4], [4, 5], [1, 3], [3, 2]] },
    { id: 'leo', name: '狮子座', en: 'LEO', stars: [
      [152.09, 11.97, 1.4, '轩辕十四', 'Regulus'], [151.83, 16.76, 3.5, '', 'η Leo'],
      [154.99, 19.84, 2.1, '轩辕十二', 'Algieba'], [168.53, 20.52, 2.6, '', 'Zosma'],
      [168.55, 15.43, 3.3, '', 'Chertan'], [177.26, 14.57, 2.1, '五帝座一', 'Denebola'],
      [146.99, 23.77, 2.9, '', 'Ras Elased']],
      lines: [[0, 1], [1, 2], [2, 6], [0, 4], [4, 3], [3, 5], [4, 5]] },
    { id: 'vir', name: '室女座', en: 'VIRGO', stars: [
      [201.30, -11.16, 1.0, '角宿一', 'Spica'], [190.42, -1.45, 2.7, '太微左垣二', 'Porrima'],
      [195.54, 10.96, 2.8, '太微右垣二', 'Vindemiatrix'], [184.98, -0.67, 3.9, '', 'Zaniah'],
      [177.50, 1.76, 3.6, '', 'Zavijava']],
      lines: [[0, 1], [1, 3], [3, 4], [1, 2]] },
    { id: 'boo', name: '牧夫座', en: 'BOÖTES', stars: [
      [213.92, 19.18, -0.1, '大角', 'Arcturus'], [208.67, 18.40, 2.7, '', 'Muphrid'],
      [225.49, 40.39, 3.5, '', 'Nekkar'], [218.02, 38.30, 3.0, '', 'Seginus'],
      [221.25, 27.07, 2.4, '', 'Izar'], [217.80, 30.37, 3.6, '', 'ρ Boo'],
      [228.91, 33.31, 3.5, '', 'δ Boo']],
      lines: [[0, 1], [0, 4], [4, 5], [5, 3], [3, 2], [2, 6], [6, 4]] },
    { id: 'lib', name: '天秤座', en: 'LIBRA', stars: [
      [229.25, -9.38, 2.6, '氐宿四', 'Zubeneschamali'], [222.72, -16.04, 2.8, '氐宿一', 'Zubenelgenubi'],
      [233.02, -8.49, 3.3, '', 'σ Lib']],
      lines: [[0, 1], [0, 2]] },
    { id: 'sco', name: '天蝎座', en: 'SCORPIUS', stars: [
      [241.36, -19.81, 2.6, '', 'Acrab'], [239.71, -22.62, 2.3, '', 'Dschubba'],
      [239.62, -26.11, 2.9, '', 'π Sco'], [245.25, -25.59, 2.9, '', 'σ Sco'],
      [247.35, -26.43, 1.1, '心宿二', 'Antares'], [248.97, -28.22, 2.8, '', 'τ Sco'],
      [252.54, -34.29, 2.3, '', 'ε Sco'], [253.61, -38.05, 3.0, '', 'μ Sco'],
      [253.46, -42.36, 3.6, '', 'ζ Sco'], [265.40, -39.02, 2.4, '', 'κ Sco'],
      [266.90, -40.13, 3.0, '', 'ι Sco'], [263.40, -37.10, 1.6, '尾宿八', 'Shaula'],
      [262.69, -37.30, 2.7, '尾宿七', 'Lesath']],
      lines: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 8], [8, 9], [9, 10], [10, 11], [11, 12]] },
    { id: 'sgr', name: '人马座 · 茶壶', en: 'SAGITTARIUS', stars: [
      [276.04, -34.38, 1.8, '箕宿三', 'Kaus Australis'], [275.25, -29.83, 2.7, '', 'Kaus Media'],
      [276.99, -25.42, 2.8, '', 'Kaus Borealis'], [271.45, -30.42, 2.9, '', 'Alnasl'],
      [283.82, -26.30, 2.0, '建一', 'Nunki'], [285.65, -29.88, 2.6, '', 'Ascella'],
      [281.41, -26.99, 3.2, '', 'φ Sgr'], [284.36, -27.67, 3.3, '', 'τ Sgr']],
      lines: [[1, 0], [1, 3], [1, 2], [2, 6], [6, 4], [4, 7], [7, 5], [5, 0], [6, 5]] },
    { id: 'cyg', name: '天鹅座', en: 'CYGNUS', stars: [
      [310.36, 45.28, 1.3, '天津四', 'Deneb'], [305.56, 40.26, 2.2, '天津一', 'Sadr'],
      [311.55, 33.97, 2.5, '', 'Gienah'], [296.24, 45.13, 2.9, '', 'δ Cyg'],
      [292.68, 27.96, 3.1, '辇道增七', 'Albireo']],
      lines: [[0, 1], [1, 2], [1, 4], [0, 3]] },
    { id: 'lyr', name: '天琴座', en: 'LYRA', stars: [
      [279.23, 38.78, 0.0, '织女', 'Vega'], [281.03, 39.67, 3.9, '', 'ε Lyr'],
      [276.04, 37.61, 4.3, '', 'ζ Lyr'], [282.52, 33.36, 3.5, '', 'Sheliak'],
      [284.74, 32.69, 3.3, '', 'γ Lyr'], [282.47, 36.90, 4.3, '', 'δ Lyr']],
      lines: [[0, 1], [0, 2], [2, 3], [3, 4], [4, 5], [5, 2]] },
    { id: 'aql', name: '天鹰座', en: 'AQUILA', stars: [
      [297.70, 8.87, 0.8, '牛郎 · 河鼓二', 'Altair'], [296.57, 10.61, 2.7, '河鼓三', 'Tarazed'],
      [298.83, 6.41, 3.7, '河鼓一', 'Alshain'], [302.83, -0.82, 3.2, '', 'θ Aql']],
      lines: [[1, 0], [0, 2], [0, 3]] },
    { id: 'cru', name: '南十字座', en: 'CRUX', stars: [
      [186.65, -63.10, 0.8, '十字架二', 'Acrux'], [191.93, -59.69, 1.3, '十字架三', 'Mimosa'],
      [187.79, -57.11, 1.6, '十字架一', 'Gacrux'], [183.79, -58.75, 2.8, '', 'δ Cru']],
      lines: [[0, 2], [1, 3]] },
    { id: 'cen', name: '半人马座', en: 'CENTAURUS', stars: [
      [219.90, -60.83, -0.3, '南门二', 'α Cen'], [210.96, -60.37, 0.6, '马腹一', 'Hadar']],
      lines: [[0, 1]] },
    { id: 'car', name: '船底座', en: 'CARINA', stars: [
      [95.99, -52.70, -0.7, '老人星', 'Canopus']],
      lines: [] },
    { id: 'eri', name: '波江座', en: 'ERIDANUS', stars: [
      [24.43, -57.24, 0.5, '水委一', 'Achernar']],
      lines: [] },
    { id: 'psa', name: '南鱼座', en: 'PISCIS AUSTRINUS', stars: [
      [344.41, -29.62, 1.2, '北落师门', 'Fomalhaut']],
      lines: [] }
  ];
  /* 展开成平铺星表:每颗星带 ICRF 单位矢量与所属星座序号 */
  var STARS = [];
  CONS.forEach(function (c, ci) {
    c.stars.forEach(function (s, si) {
      var ra = s[0] * DEG, dec = s[1] * DEG;
      STARS.push({
        ci: ci, si: si, mag: s[2], cn: s[3], en: s[4],
        u: [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)],
        el: -90, az: 0, dir: null
      });
    });
  });
  function starAltAz(fr) {
    for (var i = 0; i < STARS.length; i++) {
      var aa = altAzOf(fr, STARS[i].u);
      STARS[i].el = aa.el; STARS[i].az = aa.az; STARS[i].dir = aa.dir;
    }
  }
  /* 星座形心(成员星方向平均):面板排序与标注/瞄准用 */
  function conCentroid(c) {
    var x = 0, y = 0, z = 0, first = -1;
    for (var i = 0; i < STARS.length; i++) {
      if (CONS[STARS[i].ci] !== c) continue;
      if (first < 0) first = i;
      if (STARS[i].dir) { x += STARS[i].dir[0]; y += STARS[i].dir[1]; z += STARS[i].dir[2]; }
    }
    var l = Math.hypot(x, y, z);
    if (!l || first < 0) return null;
    var d = [x / l, y / l, z / l];
    return {
      el: Math.asin(clamp(d[1], -1, 1)) / DEG,
      az: mod(Math.atan2(d[0], -d[2]) / DEG, 360)
    };
  }

  /* ---------- 共享状态(助手 / 探针读这里;1 Hz 后台刷新) ---------- */
  var skyState = {
    active: false, bodies: [], sun: null, earth: null, updated: 0,
    refresh: function () {
      var st = MARS.mt && MARS.mt.state;
      if (!st) return;
      var r = bodiesAt(st.simMs);
      starAltAz(r.frame);
      this.bodies = r.bodies; this.sun = r.sun; this.updated = st.simMs;
      for (var i = 0; i < r.bodies.length; i++) if (r.bodies[i].id === 'earth') this.earth = r.bodies[i];
    }
  };
  MARS.skyState = skyState;
  setInterval(function () { try { skyState.refresh(); } catch (e) { } }, 1000);

  /* ---------- 显示设置 ---------- */
  var showLabels = true, showLines = true;
  var R_SKY = 560;                 // 标记球半径(天空穹顶 640 之内)

  /* ---------- 3D 标记层(首次激活时建,挂在场景里跟随相机) ---------- */
  var built = false, group = null, starPts = null, starBright = null,
    lineSeg = null, sprites = {}, labelLayer = null, panel = null;
  function dotTexture(color, hard) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    var grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, color);
    grad.addColorStop(hard ? 0.35 : 0.18, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalAlpha = 1;
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
    /* 中心亮核 */
    var core = g.createRadialGradient(32, 32, 0, 32, 32, hard ? 7 : 10);
    core.addColorStop(0, 'rgba(255,255,255,0.95)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = core; g.fillRect(0, 0, 64, 64);
    var t = new THREE.CanvasTexture(c);
    return t;
  }
  function buildScene() {
    if (built || !MARS.scene || !window.THREE) return;
    built = true;
    group = new THREE.Group();
    group.visible = false;
    group.renderOrder = 5;
    MARS.scene.add(group);

    /* 恒星点:位置每帧按星历重算;颜色按星等预烘焙 */
    function starPoints(list, size) {
      var n = list.length;
      var pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
      var c = new THREE.Color();
      for (var i = 0; i < n; i++) {
        var b = clamp((3.6 - list[i].mag) / 4.6, 0.16, 1);
        c.setRGB(0.82 * b + 0.18 * b, 0.88 * b + 0.14 * b, b);
        /* 微色差:少数星偏暖(红巨星参宿四/心宿二/大角) */
        if (list[i].en === 'Betelgeuse' || list[i].en === 'Antares' || list[i].en === 'Arcturus' || list[i].en === 'Aldebaran') {
          c.setRGB(b, 0.62 * b, 0.38 * b);
        }
        col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      }
      var g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      var m = new THREE.PointsMaterial({
        size: size, sizeAttenuation: false, vertexColors: true,
        transparent: true, opacity: 0.95, fog: false, depthWrite: false
      });
      var pts = new THREE.Points(g, m);
      pts.frustumCulled = false;
      pts.userData.list = list;
      group.add(pts);
      return pts;
    }
    starPts = starPoints(STARS, 2.1);
    starBright = starPoints(STARS.filter(function (s) { return s.mag <= 1.3; }), 4.2);

    /* 星座连线 */
    var segCount = 0;
    CONS.forEach(function (c) { segCount += c.lines.length; });
    var lpos = new Float32Array(segCount * 6);
    var lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lpos, 3));
    lineSeg = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({
      color: 0x6fa8d8, transparent: true, opacity: 0.5, fog: false, depthWrite: false
    }));
    lineSeg.frustumCulled = false;
    group.add(lineSeg);

    /* 行星 / 卫星标记精灵 */
    var defs = [
      { id: 'mercury', size: 9 }, { id: 'venus', size: 17 }, { id: 'earth', size: 19 },
      { id: 'jupiter', size: 15 }, { id: 'saturn', size: 11 },
      { id: 'phobos', size: 8 }, { id: 'deimos', size: 6 }
    ];
    defs.forEach(function (d) {
      var body = null;
      for (var i = 0; i < PLANETS.length; i++) if (PLANETS[i].id === d.id) body = PLANETS[i];
      var color = body ? body.color : '#b8a898';
      var sm = new THREE.SpriteMaterial({
        map: dotTexture(color, d.id === 'earth'), fog: false,
        depthWrite: false, transparent: true
      });
      var sp = new THREE.Sprite(sm);
      sp.scale.set(d.size, d.size, 1);
      sp.visible = false;
      group.add(sp);
      sprites[d.id] = sp;
    });
    /* 地球专属蓝晕:晨星/昏星要一眼认出来 */
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: dotTexture('#4d9fff', false), fog: false, depthWrite: false,
      transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending
    }));
    glow.scale.set(46, 46, 1);
    glow.visible = false;
    group.add(glow);
    sprites.earthGlow = glow;
  }

  /* ---------- HTML 标注层 ---------- */
  function buildLabels() {
    if (labelLayer) return;
    labelLayer = document.createElement('div');
    labelLayer.id = 'skyLabels';
    labelLayer.setAttribute('aria-hidden', 'true');
    document.body.appendChild(labelLayer);
  }
  function makeLabel(cls, html) {
    var d = document.createElement('div');
    d.className = 'sky-label ' + cls;
    d.innerHTML = html;
    d.style.display = 'none';
    labelLayer.appendChild(d);
    return d;
  }
  var bodyLabels = {}, starLabels = [], conLabels = [], dirLabels = [];
  function ensureLabels() {
    buildLabels();
    if (!bodyLabels.earth) {
      ['mercury', 'venus', 'earth', 'jupiter', 'saturn', 'phobos', 'deimos'].forEach(function (id) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sky-label sky-body-label' + (id === 'earth' ? ' earth' : '');
        b.style.display = 'none';
        b.setAttribute('data-sky-aim', id);
        labelLayer.appendChild(b);
        bodyLabels[id] = b;
      });
      STARS.forEach(function (s) {
        /* 标注 1.3 等以上的亮星;北极星例外:它在火星天上偏离极点
           37°,是星空模式的一个谈资,单独标出来 */
        if ((s.mag > 1.3 && s.en !== 'Polaris') || !s.cn) return;
        starLabels.push({ s: s, el: makeLabel('sky-star-label', '') });
      });
      CONS.forEach(function (c) {
        if (!c.lines.length) return;
        conLabels.push({ c: c, el: makeLabel('sky-con-label', c.name) });
      });
      [['北', 0], ['东', 90], ['南', 180], ['西', 270]].forEach(function (d) {
        dirLabels.push({ az: d[1], el: makeLabel('sky-dir-label', d[0]) });
      });
      labelLayer.addEventListener('click', function (e) {
        var b = e.target.closest ? e.target.closest('[data-sky-aim]') : null;
        if (!b) return;
        aimBody(b.getAttribute('data-sky-aim'));
      });
    }
  }
  function aimBody(id) {
    for (var i = 0; i < skyState.bodies.length; i++) {
      var b = skyState.bodies[i];
      if (b.id === id) { aimAt(b.az, b.el); return; }
    }
  }
  function aimAt(az, el) {
    if (MARS.skyCam && MARS.skyCam.lookAt) MARS.skyCam.lookAt(az, el);
  }

  /* ---------- 信息面板 ---------- */
  var COMPASS = ['北', '北偏东', '东北', '东偏北', '东', '东偏南', '东南', '南偏东', '南', '南偏西', '西南', '西偏南', '西', '西偏北', '西北', '北偏西'];
  function compass(az) { return COMPASS[Math.round(mod(az, 360) / 22.5) % 16]; }
  function f1(n) { return (n == null || !isFinite(n)) ? '—' : (+n).toFixed(1); }
  function buildPanel() {
    if (panel) return;
    panel = document.createElement('div');
    panel.className = 'sky-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '星空模式信息面板');
    panel.innerHTML =
      '<div class="sky-head">' +
        '<span class="sky-title">🌌 星空模式 · NIGHT SKY</span>' +
        '<button type="button" class="c-btn" data-sky-close>✕ 退出</button>' +
      '</div>' +
      '<div class="sky-now" data-sky-now>—</div>' +
      '<div class="sky-warn" data-sky-warn></div>' +
      '<h4 class="sky-h">今晚看点 <em>TONIGHT · 点一行看向它</em></h4>' +
      '<div class="sky-list" data-sky-list></div>' +
      '<h4 class="sky-h">头顶的星座 <em>CONSTELLATIONS</em></h4>' +
      '<div class="sky-cons" data-sky-cons></div>' +
      '<div class="sky-ctrls">' +
        '<button type="button" class="sky-chip on" data-sky-tog="labels">🏷 标注</button>' +
        '<button type="button" class="sky-chip on" data-sky-tog="lines">✦ 星座连线</button>' +
        '<button type="button" class="sky-chip" data-sky-jump>🌙 跳到今晚</button>' +
        '<button type="button" class="sky-chip" data-sky-speed>⏱ 时间流速</button>' +
      '</div>' +
      '<p class="sky-note">行星位置按 JPL 开普勒轨道根数、以当前火星时刻实时计算;恒星为 J2000 亮星表。' +
      '从火星看,星座和地球上是同一套,只是整片天绕着另一个极点转——北天极在天鹅座方向,没有北极星;地球的北极星偏在极点外约 37°,只能绕着极点画圈。' +
      '拖动画面环视天空,滚轮/双指可拉近(变焦)。</p>';
    document.body.appendChild(panel);
    panel.addEventListener('click', function (e) {
      var t = e.target;
      if (t.closest('[data-sky-close]')) { if (MARS.setView) MARS.setView('orbit'); return; }
      var tog = t.closest('[data-sky-tog]');
      if (tog) {
        var k = tog.getAttribute('data-sky-tog');
        if (k === 'labels') showLabels = !showLabels; else showLines = !showLines;
        tog.classList.toggle('on', k === 'labels' ? showLabels : showLines);
        return;
      }
      if (t.closest('[data-sky-jump]')) {
        var sunEl = MARS.sunState ? MARS.sunState.elevDeg : 99;
        if (sunEl < -3) {
          if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🌌 已经是夜里了,不用跳 —— 抬头看吧', 3000);
        } else if (MARS.mt && MARS.mt.jumpToLtst) {
          MARS.mt.jumpToLtst(21.0);
          if (MARS.ui && MARS.ui.showTip) MARS.ui.showTip('🌙 已跳到今晚 21:00 LTST —— 抬头看看,地球应该在天上', 4200);
        }
        return;
      }
      if (t.closest('[data-sky-speed]')) {
        var sp = document.getElementById('mcSpeed');
        if (sp) sp.click();
        return;
      }
      var row = t.closest('[data-aim-body]');
      if (row) { aimBody(row.getAttribute('data-aim-body')); return; }
      var chip = t.closest('[data-aim-con]');
      if (chip) {
        var c = CONS[+chip.getAttribute('data-aim-con')];
        var cen = c && conCentroid(c);
        if (cen) aimAt(cen.az, Math.max(cen.el, 8));
      }
    });
  }
  function bodyRow(b) {
    var up = b.el >= 0;
    var stTxt = up ? '在天上' : (b.el >= -6 ? '地平线附近' : '地平线下');
    var stCls = up ? 'up' : (b.el >= -6 ? 'edge' : 'down');
    var sub = '';
    if (b.kind === 'planet') {
      sub = (b.mag != null ? b.mag.toFixed(1) + ' 等' : '') +
        ' · 距火星 ' + (b.distKm >= 1e8 ? (b.distKm / 1e8).toFixed(2) + ' 亿 km' : Math.round(b.distKm / 1e4) + ' 万 km') +
        ' · 光行时 ' + f1(b.lightMin) + ' 分钟';
      if (b.id === 'earth') sub += ' · 它就是今晚最亮的那颗蓝星';
    } else {
      sub = b.note || '';
      if (b.id === 'phobos' && MARS.phobos && isFinite(MARS.phobos.nextRiseLtst) && MARS.mt) {
        sub += ' · 下次升起 LTST ' + MARS.mt.fmtHM(MARS.phobos.nextRiseLtst);
      }
    }
    return '<div class="sky-row" data-aim-body="' + b.id + '" role="button" tabindex="0">' +
      '<span class="sky-dot" style="background:' + b.color + '"></span>' +
      '<span class="sky-nm"><b>' + b.name + (b.ew ? ' · ' + b.ew : '') + '</b><i>' + b.en + '</i></span>' +
      '<span class="sky-pos">' + (up || b.el >= -6
        ? '高度 ' + (b.el >= 0 ? '+' : '') + Math.round(b.el) + '° · ' + compass(b.az)
        : '高度 ' + Math.round(b.el) + '°') + '</span>' +
      '<span class="sky-st ' + stCls + '">' + stTxt + '</span>' +
      '<span class="sky-sub">' + sub + '</span></div>';
  }
  var panelT = 0, panelSig = '';
  function refreshPanel() {
    if (!panel || !skyState.bodies.length) return;
    /* 内容签名没变就不重建列表 DOM(每 0.5s 无谓重建会吃掉正落在
       行上的点击);LTST 秒数不进签名,分钟级变化才重建 */
    var sig = skyState.bodies.map(function (b) { return b.id + Math.round(b.el); }).join(',') +
      '|' + CONS.map(function (c) { var cen = conCentroid(c); return cen ? Math.round(cen.el) : 'x'; }).join(',');
    if (sig === panelSig && panel.classList.contains('on')) {
      var st0 = MARS.mt && MARS.mt.state;
      var nowEl0 = panel.querySelector('[data-sky-now]');
      if (st0 && nowEl0) nowEl0.innerHTML = 'LTST <b>' + MARS.mt.fmtHMS(st0.ltst) + '</b> · SOL ' + st0.sol +
        ' · 太阳高度 <b>' + (st0.elevDeg >= 0 ? '+' : '') + Math.round(st0.elevDeg) + '°</b> · Ls ' + Math.round(st0.ls) + '°';
      return;
    }
    panelSig = sig;
    var st = MARS.mt && MARS.mt.state;
    var nowEl = panel.querySelector('[data-sky-now]');
    if (st && nowEl) {
      nowEl.innerHTML = 'LTST <b>' + MARS.mt.fmtHMS(st.ltst) + '</b> · SOL ' + st.sol +
        ' · 太阳高度 <b>' + (st.elevDeg >= 0 ? '+' : '') + Math.round(st.elevDeg) + '°</b>' +
        ' · Ls ' + Math.round(st.ls) + '°';
    }
    var warn = panel.querySelector('[data-sky-warn]');
    if (warn && st) {
      if (st.elevDeg > 3) {
        warn.style.display = '';
        warn.textContent = '☀️ 现在还是白天,星星都被阳光盖住了。点下面「🌙 跳到今晚」,或者把时间流速调快,等太阳落下去。';
      } else if (st.elevDeg > -6) {
        warn.style.display = '';
        warn.textContent = '🌆 暮光时分:太阳刚落下,最亮的行星已经先冒出来了——地球和金星通常是第一批。';
      } else warn.style.display = 'none';
    }
    var list = panel.querySelector('[data-sky-list]');
    if (list) {
      var sorted = skyState.bodies.slice().sort(function (a, b) { return b.el - a.el; });
      list.innerHTML = sorted.map(bodyRow).join('');
    }
    var cons = panel.querySelector('[data-sky-cons]');
    if (cons) {
      var arr = [];
      CONS.forEach(function (c, i) {
        if (!c.lines.length) return;
        var cen = conCentroid(c);
        if (cen) arr.push({ i: i, c: c, el: cen.el });
      });
      arr.sort(function (a, b) { return b.el - a.el; });
      cons.innerHTML = arr.map(function (a) {
        return '<button type="button" class="sky-con-chip' + (a.el < 0 ? ' below' : '') +
          '" data-aim-con="' + a.i + '">' + a.c.name +
          '<i>' + (a.el >= 0 ? ' +' + Math.round(a.el) + '°' : ' ' + Math.round(a.el) + '°') + '</i></button>';
      }).join('');
    }
  }

  /* ---------- 每帧:3D 标记跟随 + 标注投影 ---------- */
  var _v = null;
  function project(dir, camPos) {
    _v.set(camPos.x + dir[0] * R_SKY, camPos.y + dir[1] * R_SKY, camPos.z + dir[2] * R_SKY);
    _v.project(MARS.camera);
    return _v;
  }
  function placeLabel(el, v, show) {
    if (!show || v.z > 1 || v.z < -1) { el.style.display = 'none'; return; }
    el.style.display = '';
    el.style.left = ((v.x * 0.5 + 0.5) * innerWidth) + 'px';
    el.style.top = ((-v.y * 0.5 + 0.5) * innerHeight) + 'px';
  }
  function updateFrame() {
    if (!group || !MARS.camera) return;
    var cam = MARS.camera;
    group.position.copy(cam.position);
    var dayF = MARS.sunState ? MARS.sunState.dayF : 0;
    var nightF = 1 - dayF;
    skyState.refresh();   // 内部已算 bodies + 全部恒星的 alt/az/dir

    /* 星点位置 */
    [starPts, starBright].forEach(function (pts) {
      if (!pts) return;
      var list = pts.userData.list, pos = pts.geometry.attributes.position;
      for (var i = 0; i < list.length; i++) {
        var d = list[i].dir;
        pos.setXYZ(i, d[0] * R_SKY, d[1] * R_SKY, d[2] * R_SKY);
      }
      pos.needsUpdate = true;
      pts.material.opacity = (pts === starBright ? 1 : 0.9) * clamp(0.12 + nightF * 0.95, 0, 1);
    });
    /* 连线位置 */
    if (lineSeg) {
      var lp = lineSeg.geometry.attributes.position, k = 0;
      var starByKey = {};
      STARS.forEach(function (s) { starByKey[s.ci + ':' + s.si] = s; });
      CONS.forEach(function (c, ci) {
        c.lines.forEach(function (ln) {
          var a = starByKey[ci + ':' + ln[0]], b = starByKey[ci + ':' + ln[1]];
          if (!a || !b) return;
          lp.setXYZ(k, a.dir[0] * (R_SKY - 4), a.dir[1] * (R_SKY - 4), a.dir[2] * (R_SKY - 4)); k++;
          lp.setXYZ(k, b.dir[0] * (R_SKY - 4), b.dir[1] * (R_SKY - 4), b.dir[2] * (R_SKY - 4)); k++;
        });
      });
      lp.needsUpdate = true;
      lineSeg.visible = showLines;
      lineSeg.material.opacity = 0.5 * clamp(0.1 + nightF, 0, 1);
    }
    /* 行星/卫星精灵 */
    skyState.bodies.forEach(function (b) {
      var sp = sprites[b.id];
      if (!sp) return;
      sp.position.set(b.dir[0] * (R_SKY - 6), b.dir[1] * (R_SKY - 6), b.dir[2] * (R_SKY - 6));
      var vis = b.el > -2.5;
      sp.visible = vis;
      if (vis) sp.material.opacity = clamp(0.35 + nightF * 0.75, 0, 1);
      if (b.id === 'earth' && sprites.earthGlow) {
        sprites.earthGlow.position.copy(sp.position);
        sprites.earthGlow.visible = vis;
        if (vis) sprites.earthGlow.material.opacity = 0.5 * clamp(0.3 + nightF * 0.85, 0, 1);
      }
    });

    /* 标注投影 */
    if (!_v) _v = new THREE.Vector3();
    var showL = showLabels;
    skyState.bodies.forEach(function (b) {
      var el = bodyLabels[b.id];
      if (!el) return;
      if (showL && b.el > -1) {
        var html = '<b>' + b.name + (b.ew ? ' · ' + b.ew : '') + '</b>' +
          (b.mag != null ? '<i>' + b.mag.toFixed(1) + ' 等</i>' : '');
        if (el._html !== html) { el._html = html; el.innerHTML = html; }   // 文案没变就不重写,免得每帧重建节点吃掉点击
      }
      placeLabel(el, project(b.dir, cam.position), showL && b.el > -1);
    });
    starLabels.forEach(function (o) {
      if (showL && o.s.el > 2) o.el.textContent = o.s.cn;
      placeLabel(o.el, o.s.dir ? project(o.s.dir, cam.position) : _v.set(0, 0, 2), showL && o.s.el > 2);
    });
    conLabels.forEach(function (o) {
      var cen = showL && showLines ? conCentroid(o.c) : null;
      var dir = null;
      if (cen && cen.el > 4) {
        dir = [Math.sin(cen.az * DEG) * Math.cos(cen.el * DEG), Math.sin(cen.el * DEG), -Math.cos(cen.az * DEG) * Math.cos(cen.el * DEG)];
      }
      placeLabel(o.el, dir ? project(dir, cam.position) : _v.set(0, 0, 2), !!dir);
    });
    dirLabels.forEach(function (o) {
      var az = o.az * DEG;
      var dir = [Math.sin(az) * Math.cos(2 * DEG), Math.sin(2 * DEG), -Math.cos(az) * Math.cos(2 * DEG)];
      placeLabel(o.el, project(dir, cam.position), showL);
    });
  }

  /* ---------- 激活 / 关闭(main.js 的 enterSky/exitSky 调用) ---------- */
  var rafId = null;
  function loop() {
    if (!skyState.active) { rafId = null; return; }
    updateFrame();
    var now = performance.now();
    if (now - panelT > 500) { panelT = now; refreshPanel(); }
    rafId = requestAnimationFrame(loop);
  }
  MARS.skyUI = {
    activate: function () {
      buildScene();
      ensureLabels();
      buildPanel();
      if (group) group.visible = true;
      /* 常驻随机星野是装饰,星空模式用真星表,先藏起来免得对不上 */
      var w = MARS.worldRef;
      if (w && w.stars) w.stars.visible = false;
      if (labelLayer) labelLayer.style.display = '';
      if (panel) { panel.classList.add('on'); refreshPanel(); }
      skyState.active = true;
      if (!rafId) rafId = requestAnimationFrame(loop);
      var st = MARS.mt && MARS.mt.state;
      if (st && st.elevDeg > 3 && MARS.ui && MARS.ui.showTip) {
        MARS.ui.showTip('☀️ 现在是白天,星星看不见 —— 星空面板里点「🌙 跳到今晚」直接跳到夜里', 5200);
      }
    },
    deactivate: function () {
      skyState.active = false;
      if (group) group.visible = false;
      var w = MARS.worldRef;
      if (w && w.stars) w.stars.visible = true;
      if (labelLayer) labelLayer.style.display = 'none';
      if (panel) panel.classList.remove('on');
    },
    isActive: function () { return skyState.active; }
  };

  /* 导览卡 / 关于卡的 [data-sky-open] 入口(卡片是克隆出来的,走委托) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-sky-open]') : null;
    if (!b) return;
    if (MARS.enterSkyMode) MARS.enterSkyMode();
    else if (MARS.setView) MARS.setView('sky');
  });
})();
