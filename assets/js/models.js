/* ============================================================
 * 火星基地 · models.js(真实 3D 模型层)
 * 人物/车辆优先用真实 3D 模型资产,全部打包在站内
 * assets/models/ 本地加载,不外链热加载:
 * · astronaut.glb    → EVA 出舱宇航员(NASA 3D Resources,公有领域):
 *                      替换程序版外观,巡逻/气闸/点击台词逻辑全不变
 * · michelle.glb     → 女队员·图书管理员:Mixamo 写实女性角色
 *                      (three.js 官方示例仓库同捆模型,全身贴图 +
 *                      65 骨骼含手指/眼球骨),骨骼接管原动画接口
 *                      (头部/双臂/双腿枢轴 → mixamorig 骨骼适配器,
 *                      见下方 makeBonePivot),踱步/看书/翻页全保留
 * · ingenuity.glb    → 机智号直升机(NASA):东侧展区陈列
 *   (毅力号 GLB 与龙飞船展品已按用户要求删除:单个最重的模型
 *   与常驻静态物,撤掉直接降渲染负载;展区只剩机智号)
 * GLB 为 Draco 压缩,解码器在 assets/vendor/draco/(本地文件)。
 * 任一模型加载/解码失败 → 保留程序化版本兜底,页面功能不受影响;
 * 同时在页面上弹出可见提示(#modelWarn,列明哪个模型、什么原因),
 * 并在 MARS.realModels.error 里留痕(探针可见),不再静默吞掉。
 * 【真实模型 / 程序化兜底清单】(本轮细化后)
 * · 真实模型:EVA(NASA 宇航员)、女队员(Michelle)、机智号
 * · 程序化兜底(本轮已再细化一档:立体五官/发丝贴图/皮肤 sheen
 *   次表面感/服装褶皱/五指):指令长(无合适的带贴图男性骨骼模型:
 *   同源 X Bot 无皮肤贴图,故不用)、基地女孩(无儿童骨骼模型)、
 *   ARIA(机器人,本轮换仿生人脸+波波头向真人靠拢)、BOOPER、
 *   厨师阿铁、送餐小跑、火星狗、运动馆四名运动员。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  MARS.realModels = { eva: false, ingenuity: false, librarian: false, error: '', failed: [] };

  var LABELS = {
    loader: '模型加载器(GLTFLoader)',
    eva: 'EVA 宇航员模型 astronaut.glb',
    librarian: '女队员模型 michelle.glb',
    ingenuity: '机智号模型 ingenuity.glb'
  };
  var warnDismissed = false;

  /* 加载失败可见提示:把失败模型 + 原因列到页面左下角的提示框里,
   * 程序化外观照常兜底;用户关掉后不再重复弹(失败清单仍可经
   * MARS.realModels.failed 查看)。file:// 打开时多给一行根因提示。 */
  function showWarn() {
    if (warnDismissed || !MARS.realModels.failed.length) return;
    var el = document.getElementById('modelWarn');
    if (!el) {
      el = document.createElement('div');
      el.id = 'modelWarn';
      el.setAttribute('role', 'alert');
      document.body.appendChild(el);
    }
    var html = '<b>⚠ 部分真实模型加载失败</b>(已自动改用程序化外观,基地功能不受影响)' +
      '<button class="mw-close" type="button" aria-label="关闭提示">✕</button><ul>';
    MARS.realModels.failed.forEach(function (f) {
      html += '<li>' + f.label + ':' + f.msg + '</li>';
    });
    html += '</ul>';
    if (location.protocol === 'file:') {
      html += '<div>当前是 file:// 本地打开,浏览器会拦截模型加载 —— 请改用在线链接或本地静态服务器打开(见页首横幅)。</div>';
    }
    el.innerHTML = html;
    el.classList.add('show');
    var btn = el.querySelector('.mw-close');
    if (btn) btn.addEventListener('click', function () {
      warnDismissed = true;
      el.classList.remove('show');
    });
  }

  function note(kind, msg, visible) {
    MARS.realModels.error += (MARS.realModels.error ? ' ' : '') + kind + ':' + msg;
    if (window.console && console.warn) console.warn('[MarsBase models]', kind, msg);
    if (visible) {
      MARS.realModels.failed.push({ kind: kind, label: LABELS[kind] || kind, msg: msg });
      showWarn();
    }
  }

  function errText(err) {
    if (!err) return '未知错误';
    return (err.message || String(err)).replace(/\s+/g, ' ').slice(0, 160);
  }

  /* 把任意来源模型归一化:等比缩放 → 水平居中 → 脚底落 y=0。
   * mode 'height':按总高缩放;mode 'length':按水平最大边缩放。 */
  function normalize(model, target, mode) {
    var wrap = new THREE.Group();
    wrap.add(model);
    wrap.updateMatrixWorld(true);
    var box = new THREE.Box3().setFromObject(model);
    var size = box.getSize(new THREE.Vector3());
    var base = (mode === 'length') ? Math.max(size.x, size.z) : size.y;
    if (!(base > 0)) return wrap;
    model.scale.multiplyScalar(target / base);
    wrap.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(model);
    model.position.x -= (box.min.x + box.max.x) / 2;
    model.position.z -= (box.min.z + box.max.z) / 2;
    model.position.y -= box.min.y;
    return wrap;
  }

  function finishMeshes(root, station, label) {
    root.traverse(function (o) {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.isSkinnedMesh) o.frustumCulled = false;   // 骨骼动起来后包围球不可靠,关掉剔除防消失
        o.userData.station = station;
        o.userData.label = label;
        /* 加载器已与核心同为 r159(原生 colorSpace),这里再对齐一遍
           sRGB 保险,避免个别贴图漏标发灰 */
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(function (m) {
          if (!m) return;
          ['map', 'emissiveMap'].forEach(function (k) {
            if (m[k]) m[k].colorSpace = THREE.SRGBColorSpace;
          });
        });
      }
    });
  }

  function makeClickable(group) {
    if (MARS.ui && MARS.ui.clickables && MARS.ui.clickables.indexOf(group) < 0) {
      MARS.ui.clickables.push(group);
    }
  }

  function addObstacle(x, z, r, h) {
    if (MARS.ZONES && MARS.ZONES.obstacles) {
      MARS.ZONES.obstacles.push({ x: x, z: z, r: r, h: h });
    }
  }

  /* 展品贴地:按中心点地形高度落位,并用四点采样对齐坡度(幅度限幅,
     避免陡坡上姿态夸张) */
  function groundPose(obj, x, z, wheelSink) {
    var y = MARS.terrainHeight(x, z);
    obj.position.set(x, y - (wheelSink || 0), z);
    var d = 1.6;
    var hx = (MARS.terrainHeight(x + d, z) - MARS.terrainHeight(x - d, z)) / (2 * d);
    var hz = (MARS.terrainHeight(x, z + d) - MARS.terrainHeight(x, z - d)) / (2 * d);
    obj.rotation.z = MARS.clamp(Math.atan(hx) * 0.8, -0.10, 0.10);
    obj.rotation.x = MARS.clamp(-Math.atan(hz) * 0.8, -0.10, 0.10);
  }

  MARS.loadRealModels = function (refs) {
    if (!window.THREE || !THREE.GLTFLoader) { note('loader', 'GLTFLoader 未能加载', true); return; }
    var loader = new THREE.GLTFLoader();
    if (THREE.DRACOLoader) {
      var draco = new THREE.DRACOLoader();
      draco.setDecoderPath('assets/vendor/draco/');
      loader.setDRACOLoader(draco);
    }

    /* ---------- EVA 步态切分:把静态 GLB 的双腿装上髋枢轴 ----------
     * astronaut.glb 是单块静态网格(无骨骼无动画),直接换上只会
     * 整体平移 = "飘"。这里按三角形质心把骨盆以下的双腿切出
     * (髋高 = 身高 52%),分别装进髋枢轴组,userData.legs 指向
     * 枢轴 —— creatures.update 的步态(摆髋 + 机身起伏)即可真正
     * 驱动真模型的腿交替迈步。校验:每条腿三角形占比须在
     * 3%~40% 之间,否则放弃切分保留整模(evaRig='body',靠机身
     * 起伏/侧摆兜底),切分全程 try/catch,失败不影响加载。 */
    function rigEvaLegs(wrap, evaGroup) {
      try {
        wrap.updateMatrixWorld(true);
        var wrapInv = new THREE.Matrix4().copy(wrap.matrixWorld).invert();
        var meshes = [];
        wrap.traverse(function (o) { if (o.isMesh && o.geometry && o.geometry.attributes.position) meshes.push(o); });
        if (!meshes.length) return false;
        var tris = [];
        var minY = 1e9, maxY = -1e9, minX = 1e9, maxX = -1e9;
        var tmpM = new THREE.Matrix4(), tmpN = new THREE.Matrix3();
        var va = new THREE.Vector3(), na = new THREE.Vector3();
        meshes.forEach(function (m) {
          var geo = m.geometry;
          var pos = geo.attributes.position, nor = geo.attributes.normal, uvA = geo.attributes.uv;
          var idx = geo.index;
          var count = idx ? idx.count : pos.count;
          tmpM.multiplyMatrices(wrapInv, m.matrixWorld);
          tmpN.getNormalMatrix(tmpM);
          for (var i = 0; i + 2 < count; i += 3) {
            var tri = { mat: m.material, p: [], n: [], u: [] };
            for (var k = 0; k < 3; k++) {
              var vi = idx ? idx.getX(i + k) : i + k;
              va.fromBufferAttribute(pos, vi).applyMatrix4(tmpM);
              tri.p.push(va.x, va.y, va.z);
              if (nor) { na.fromBufferAttribute(nor, vi).applyMatrix3(tmpN).normalize(); tri.n.push(na.x, na.y, na.z); }
              if (uvA) tri.u.push(uvA.getX(vi), uvA.getY(vi));
              if (va.y < minY) minY = va.y;
              if (va.y > maxY) maxY = va.y;
              if (va.x < minX) minX = va.x;
              if (va.x > maxX) maxX = va.x;
            }
            tris.push(tri);
          }
        });
        var H = maxY - minY;
        if (!(H > 0.5) || !tris.length) return false;
        var hipY = minY + H * 0.52;
        var cx = (minX + maxX) / 2;
        var buckets = { body: [], legL: [], legR: [] };
        var legStat = { legL: { n: 0, x: 0, z: 0 }, legR: { n: 0, x: 0, z: 0 } };
        tris.forEach(function (tri) {
          var cy = (tri.p[1] + tri.p[4] + tri.p[7]) / 3;
          var ccx = (tri.p[0] + tri.p[3] + tri.p[6]) / 3;
          var ccz = (tri.p[2] + tri.p[5] + tri.p[8]) / 3;
          var key = 'body';
          if (cy < hipY) key = ccx < cx ? 'legL' : 'legR';
          buckets[key].push(tri);
          if (key !== 'body') { var st = legStat[key]; st.n++; st.x += ccx; st.z += ccz; }
        });
        var total = tris.length;
        var nL = buckets.legL.length, nR = buckets.legR.length;
        if (nL < total * 0.03 || nR < total * 0.03 || nL > total * 0.40 || nR > total * 0.40) return false;
        function buildGeo(list, ox, oy, oz) {
          var byMat = {};
          list.forEach(function (tri) {
            var key = tri.mat ? tri.mat.uuid : 'none';
            if (!byMat[key]) byMat[key] = { mat: tri.mat, p: [], n: [], u: [] };
            var b = byMat[key];
            for (var k = 0; k < 3; k++) {
              b.p.push(tri.p[k * 3] - ox, tri.p[k * 3 + 1] - oy, tri.p[k * 3 + 2] - oz);
              if (tri.n.length) b.n.push(tri.n[k * 3], tri.n[k * 3 + 1], tri.n[k * 3 + 2]);
              if (tri.u.length) b.u.push(tri.u[k * 2], tri.u[k * 2 + 1]);
            }
          });
          var out = [];
          for (var mk in byMat) {
            var b2 = byMat[mk];
            var g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(b2.p, 3));
            if (b2.n.length) g.setAttribute('normal', new THREE.Float32BufferAttribute(b2.n, 3));
            if (b2.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(b2.u, 2));
            out.push(new THREE.Mesh(g, b2.mat));
          }
          return out;
        }
        var bodyMeshes = buildGeo(buckets.body, 0, 0, 0);
        var pivotPos = {};
        ['legL', 'legR'].forEach(function (key) {
          var st = legStat[key];
          pivotPos[key] = new THREE.Vector3(st.x / st.n, hipY, st.z / st.n);
        });
        var legMeshes = {
          legL: buildGeo(buckets.legL, pivotPos.legL.x, pivotPos.legL.y, pivotPos.legL.z),
          legR: buildGeo(buckets.legR, pivotPos.legR.x, pivotPos.legR.y, pivotPos.legR.z)
        };
        // 几何全部建好才动场景:拆旧 → 装躯干 → 装双腿枢轴
        meshes.forEach(function (m) { if (m.parent) m.parent.remove(m); });
        bodyMeshes.forEach(function (m) { wrap.add(m); });
        var pivots = {};
        ['legL', 'legR'].forEach(function (key) {
          var pivot = new THREE.Group();
          pivot.position.copy(pivotPos[key]);
          wrap.add(pivot);
          legMeshes[key].forEach(function (m) { pivot.add(m); });
          pivots[key] = pivot;
        });
        evaGroup.userData.legs = [
          { hip: pivots.legL, knee: null },
          { hip: pivots.legR, knee: null }
        ];
        return true;
      } catch (e) {
        note('evaRig', e.message || 'rig failed');
        return false;
      }
    }

    /* ---------- EVA 出舱宇航员 → NASA 宇航员模型 ---------- */
    var eva = refs.creatures && refs.creatures.eva;
    if (eva) {
      loader.load('assets/models/astronaut.glb', function (gltf) {
        try {
          var wrap = normalize(gltf.scene, 1.83, 'height');
          wrap.rotation.y = Math.PI; // NASA 模型面朝 +z → 本站约定 -z(同 Michelle)
          /* 先切分双腿装髋枢轴(见 rigEvaLegs),再统一打标签;
             creatures.update 的步态经 userData.legs 驱动枢轴,
             机身起伏/侧摆/贴地/气闸逻辑照常驱动整个组 */
          var rigged = rigEvaLegs(wrap, eva);
          finishMeshes(wrap, 'eva', '🧑‍🚀 EVA 出舱宇航员 · 全域巡逻外勤');
          while (eva.children.length) eva.remove(eva.children[0]);
          eva.add(wrap);
          MARS.realModels.eva = true;
          MARS.realModels.evaRig = rigged ? 'split' : 'body';
        } catch (e) { note('eva', e.message || 'swap failed', true); }
      }, undefined, function (err) { note('eva', '加载失败:' + errText(err), true); });
    }

    /* ---------- 女队员 → Michelle 写实人类模型(骨骼接管动画) ----------
     * Mixamo 骨骼在组空间里的朝向与本站程序模型一致(面朝 -z 由
     * wrap 转 π 得到)。动画接口适配:creatures.update 每帧写
     * userData.head/leftArm/rightArm/legs[].rotation.{x,y,z}(组空间
     * 欧拉角,绕组空间轴),适配器把欧拉量经父骨世界姿态(相对组)
     * 共轭到骨骼本地四元数:q = P⁻¹ · R · P · rest,与骨骼自身的
     * 本地轴约定无关,不会出现手臂穿体/反折。
     * 静态基姿(放下 T-pose 双臂 + 前臂前屈抱书)施加在 update 从不
     * 触碰的 Shoulder/ForeArm 骨上,与逐帧动画互不干扰。 */
    function findBone(root, suffix) {
      var found = null;
      root.traverse(function (o) {
        if (found || !o.isBone) return;
        var k = (o.name || '').replace(/[^a-z0-9]/gi, '').toLowerCase();
        if (k === 'mixamorig' + suffix) found = o;
      });
      return found;
    }
    function relParentQuat(obj, group) {
      var pq = new THREE.Quaternion(), gq = new THREE.Quaternion();
      obj.parent.getWorldQuaternion(pq);
      group.getWorldQuaternion(gq);
      return gq.invert().multiply(pq);   // 父骨姿态(组空间)
    }
    function applyGroupRotation(bone, group, euler) {
      var P = relParentQuat(bone, group);
      var qe = new THREE.Quaternion().setFromEuler(euler);
      bone.quaternion.copy(P.clone().invert()).multiply(qe).multiply(P).multiply(bone.quaternion);
    }
    function makeBonePivot(bone, group) {
      var P = relParentQuat(bone, group);
      var Pinv = P.clone().invert();
      var rest = bone.quaternion.clone();
      var state = { x: 0, y: 0, z: 0 };
      var rot = {};
      ['x', 'y', 'z'].forEach(function (axis) {
        Object.defineProperty(rot, axis, {
          get: function () { return state[axis]; },
          set: function (v) {
            state[axis] = v;
            var qe = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(state.x, state.y, state.z, 'XYZ'));
            bone.quaternion.copy(Pinv).multiply(qe).multiply(P).multiply(rest);
          }
        });
      });
      return { rotation: rot };
    }

    var a2 = refs.creatures && refs.creatures.a2;
    if (a2) {
      loader.load('assets/models/michelle.glb', function (gltf) {
        try {
          var wrap = normalize(gltf.scene, 1.62, 'height');
          wrap.rotation.y = Math.PI;      // Mixamo 面朝 +z → 本站约定 -z
          finishMeshes(wrap, 'astro2', '👩 女队员 · 图书管理员');
          var bones = {
            head: findBone(wrap, 'head'),
            armL: findBone(wrap, 'leftarm'), armR: findBone(wrap, 'rightarm'),
            shL: findBone(wrap, 'leftshoulder'), shR: findBone(wrap, 'rightshoulder'),
            faL: findBone(wrap, 'leftforearm'), faR: findBone(wrap, 'rightforearm'),
            legL: findBone(wrap, 'leftupleg'), legR: findBone(wrap, 'rightupleg')
          };
          if (!bones.head || !bones.armL || !bones.armR || !bones.legL || !bones.legR) {
            note('librarian', '骨骼结构不匹配,无法接管动画', true); return;
          }
          while (a2.children.length) a2.remove(a2.children[0]);
          a2.scale.set(1, 1, 1);          // 程序版组缩放 0.92 不适用于真模型(已按 1.62m 归一)
          a2.add(wrap);
          a2.updateMatrixWorld(true);
          /* 基姿:双臂放下(肩骨绕组空间 Z)+ 前臂前屈(抱书姿势) */
          if (bones.shL) applyGroupRotation(bones.shL, a2, new THREE.Euler(0, 0, 1.32));
          if (bones.shR) applyGroupRotation(bones.shR, a2, new THREE.Euler(0, 0, -1.32));
          if (bones.faL) applyGroupRotation(bones.faL, a2, new THREE.Euler(1.02, 0, 0));
          if (bones.faR) applyGroupRotation(bones.faR, a2, new THREE.Euler(1.02, 0, 0));
          a2.updateMatrixWorld(true);
          /* 动画接口接管:update 写枢轴欧拉 → 骨骼四元数 */
          a2.userData.head = makeBonePivot(bones.head, a2);
          a2.userData.leftArm = makeBonePivot(bones.armL, a2);
          a2.userData.rightArm = makeBonePivot(bones.armR, a2);
          a2.userData.legs = [makeBonePivot(bones.legL, a2), makeBonePivot(bones.legR, a2)];
          /* 书:与程序版同款,抱在胸前(双手位置与前臂基姿对位) */
          var bookG = new THREE.Group();
          var cover = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.335, 0.052),
            MARS.matStd(null, { color: 0x7a4a3a, roughness: 0.7 }));
          cover.castShadow = true;
          bookG.add(cover);
          var pages = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.315, 0.056),
            MARS.matStd(null, { color: 0xf2ecdc, roughness: 0.95 }));
          pages.position.z = 0.004;
          bookG.add(pages);
          bookG.position.set(0, 1.00, -0.33);
          bookG.rotation.x = 0.85;
          a2.add(bookG);
          a2.userData.book = bookG;
          MARS.realModels.librarian = true;
        } catch (e) { note('librarian', e.message || 'swap failed', true); }
      }, undefined, function (err) { note('librarian', '加载失败:' + errText(err), true); });
    }

    /* ---------- 机智号直升机(东侧展区陈列,展区仅剩它) ---------- */
    loader.load('assets/models/ingenuity.glb', function (gltf) {
      try {
        var wrap = normalize(gltf.scene, 1.2, 'length');
        finishMeshes(wrap, 'ingenuity', '🚁 机智号直升机 · NASA 官方模型');
        var g = new THREE.Group();
        g.add(wrap);
        groundPose(g, 30.2, 42.5, 0.02);
        g.rotation.y = -0.7;
        refs.scene.add(g);
        makeClickable(g);
        addObstacle(30.2, 42.5, 0.95, 0.9);
        MARS.realModels.ingenuity = true;
      } catch (e) { note('ingenuity', e.message || 'place failed', true); }
    }, undefined, function (err) { note('ingenuity', '加载失败:' + errText(err), true); });
  };
})();
