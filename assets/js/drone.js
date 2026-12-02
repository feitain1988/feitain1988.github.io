/* ============================================================
 * 火星基地 · drone.js(MAYFLOWER 新增)
 * 巡检无人机「哨兵」:四旋翼 + 碳纤维机臂 + 下视扫描光束,
 * 沿基地外环航线巡飞(机智号展区→太阳能阵列→核电源站→制氧站→深空天线),
 * 高度 9~13m 避开全部设施;沙尘暴时自动返航停靠枢纽顶部停机坪。
 * 仅人和机器人可出舱的规则下,无人机属机器人系统,可在地表活动。
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});

  MARS.buildDrone = function (scene) {
    var T = MARS.tex;
    var group = new THREE.Group();
    var bodyMat = MARS.matStd(T.metal, { roughness: 0.35, metalness: 0.75, envMapIntensity: 0.9 });
    var darkMat = MARS.matStd(T.metalDark, { roughness: 0.45, metalness: 0.7 });

    var body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 20, 14), bodyMat);
    body.scale.set(1.25, 0.55, 1.0);
    body.castShadow = true;
    group.add(body);
    var eye = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10),
      new THREE.MeshBasicMaterial({ color: 0x7fe8ff }));
    eye.position.set(0, -0.04, 0.42);
    group.add(eye);

    var rotors = [];
    var armPos = [[0.55, 0.5], [-0.55, 0.5], [0.55, -0.5], [-0.55, -0.5]];
    for (var i = 0; i < 4; i++) {
      var arm = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.09), darkMat);
      arm.position.set(armPos[i][0] * 0.62, 0.08, armPos[i][1] * 0.62);
      arm.rotation.y = Math.atan2(armPos[i][1], armPos[i][0]) + Math.PI / 2 + 0.78;
      group.add(arm);
      var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.1, 10), darkMat);
      hub.position.set(armPos[i][0], 0.14, armPos[i][1]);
      group.add(hub);
      var blade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.07),
        new THREE.MeshBasicMaterial({ color: 0xdddddd, transparent: true, opacity: 0.45 }));
      blade.position.set(armPos[i][0], 0.2, armPos[i][1]);
      group.add(blade);
      rotors.push(blade);
      var tip = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6),
        new THREE.MeshBasicMaterial({ color: i % 2 ? 0x51ff8a : 0xff5147 }));
      tip.position.set(armPos[i][0], 0.02, armPos[i][1]);
      tip.userData.blinkPhase = i * 0.7;
      group.add(tip);
      rotors.push(tip);
    }

    /* 下视扫描光束(半透明锥体,巡航时开启) */
    var beam = new THREE.Mesh(new THREE.ConeGeometry(1.6, 7, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x8fe8ff, transparent: true, opacity: 0.10, depthWrite: false, side: THREE.DoubleSide }));
    beam.position.y = -3.7;
    group.add(beam);
    var beamLight = new THREE.PointLight(0x8fe8ff, 0.7, 11);
    beamLight.position.y = -1.2;
    group.add(beamLight);

    group.traverse(function (o) { o.userData.station = 'drone'; o.userData.label = '巡检无人机 · 哨兵'; });
    scene.add(group);
    MARS.drone = group;

    /* 航线:外环关键设施上空(高度避开天线 8m 与穹顶) */
    var ROUTE = [
      [0, 15.5, 14], [30, 12, 42], [34, 11, 17], [36, 12, -12],
      [-31, 13, -33], [22, 11, -39.5], [-29.8, 12, -8.5], [-24, 11, 25]
    ];
    var DOCK = [0, 13.2, 0];
    var seg = 0, segT = 0, pos = new THREE.Vector3(DOCK[0], DOCK[1], DOCK[2]);
    var from = new THREE.Vector3(), to = new THREE.Vector3();
    function setSeg(i) {
      seg = i;
      from.set(ROUTE[i][0], ROUTE[i][1], ROUTE[i][2]);
      var n = ROUTE[(i + 1) % ROUTE.length];
      to.set(n[0], n[1], n[2]);
      segT = 0;
    }
    setSeg(0);
    pos.copy(from);
    var t = 0, docked = false;

    return {
      group: group,
      update: function (dt) {
        /* 视锥活动门:视野外 / 80 m 外冻结在当前航点,回视野续飞 */
        if (MARS.actorGate && !MARS.actorGate('drone', pos, 1.5, 80)) return;
        t += dt;
        var storm = MARS.dustStorm && MARS.dustStorm.factor > 0.45;
        var target;
        if (storm) {                       // 沙尘暴:返航停靠
          target = new THREE.Vector3(DOCK[0], DOCK[1], DOCK[2]);
          docked = pos.distanceTo(target) < 0.6;
        } else {
          docked = false;
          var dur = from.distanceTo(to) / 5.2;   // 巡航速度 5.2 m/s
          segT += dt / Math.max(dur, 0.01);
          if (segT >= 1) setSeg((seg + 1) % ROUTE.length);
          target = from.clone().lerp(to, Math.min(segT, 1));
          target.y += Math.sin(t * 0.9 + seg) * 0.5;   // 轻微浮动
        }
        var prev = pos.clone();
        pos.lerp(target, Math.min(1, dt * (storm ? 1.6 : 2.2)));
        group.position.copy(pos);
        var vel = pos.clone().sub(prev);
        if (vel.lengthSq() > 1e-6) {
          var yaw = Math.atan2(vel.x, vel.z);
          group.rotation.y += (yaw - group.rotation.y) * Math.min(1, dt * 3);
          group.rotation.z = MARS.clamp(-vel.length() * 2.2, -0.22, 0.22);
          group.rotation.x = MARS.clamp(vel.length() * 1.4, -0.15, 0.18);
        }
        var spin = docked ? 2 : 34;
        for (var i = 0; i < rotors.length; i++) {
          var r = rotors[i];
          if (r.geometry && r.geometry.type === 'BoxGeometry' && r.material.transparent) r.rotation.y += dt * spin;
          if (r.userData.blinkPhase != null) r.visible = Math.sin(t * 4 + r.userData.blinkPhase) > -0.2;
        }
        beam.visible = !docked;
        beam.material.opacity = 0.07 + Math.sin(t * 2.3) * 0.03;
        beamLight.intensity = docked ? 0 : 0.7;
        group.userData.docked = docked;
      }
    };
  };
})();
