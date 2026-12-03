/* ============================================================
 * 火星基地 · ui.js
 * 交互系统:
 *   Raycaster 拾取(hover 高亮 + 点击开卡片)/
 *   内容卡片(克隆 index.html 模板)/
 *   书目卡片(书架书带点击 → 书目列表 → 电子书跳转)/
 *   影院放映层(飞牛影视 iframe / 新窗口)/
 *   [data-open] [data-goto] [data-fnos-*] 按钮委托 /
 *   留言表单 mailto 发送、底部提示条
 * ============================================================ */
(function () {
  'use strict';
  var MARS = (window.MARS = window.MARS || {});
  var $ = MARS.$;

  MARS.ui = {
    init: function (opts) {
      var ui = this;
      ui.camera = opts.camera;
      ui.dom = opts.dom;
      ui.raycaster = new THREE.Raycaster();
      ui.raycaster.params.Points = { threshold: 0.01 };
      ui.mouse = new THREE.Vector2(9, 9);
      ui.hovered = null;
      ui.isTouch = matchMedia('(pointer: coarse)').matches;
      ui.tooltip = $('#tooltip');
      ui.tip = $('#tip');
      ui.speech = $('#speech');
      ui.speechWho = $('#speechWho');
      ui.speechText = $('#speechText');
      ui.activeStation = null;

      /* ---------- 头顶台词气泡:随机一句话,投影跟随角色 ----------
       * 旧实现把台词塞进底部提示条(z 15),而点击随即打开的人物卡
       * 遮罩是 z 30,台词永远被盖住——用户根本看不到。气泡 z 45
       * 浮在角色头顶,卡片开着也能读完。 */
      var CREW_OBJ = { astro1: 'a1', astro2: 'a2', astro3: 'a3', humanoid: 'aria', robot: 'robot', dog: 'dog', eva: 'eva', chef: 'chef', server: 'server' };
      var _sv = new THREE.Vector3();
      ui.say = function (station, label) {
        var lines = (MARS.DIALOGUES || {})[station];
        if (!lines || !lines.length || !ui.speech) return;
        var line = lines[Math.floor(Math.random() * lines.length)];
        ui.speechWho.textContent = (label || '').replace(/^[^\s]+\s/, '');
        ui.speechText.textContent = '「' + line + '」';
        var obj = null, key = CREW_OBJ[station];
        if (key && MARS.creatures) obj = MARS.creatures[key];
        if (!obj && station === 'rover' && MARS.roverDriver) obj = MARS.roverDriver;   // Cybertruck 驾驶员(rover.js)
        var topOff = 1.9;
        if (obj) {
          var bb = new THREE.Box3().setFromObject(obj);
          if (isFinite(bb.max.y)) topOff = bb.max.y - obj.position.y + 0.22;
        }
        ui._speech = { obj: obj, topOff: topOff, until: performance.now() + 4600 };
        ui.speech.classList.add('on');
      };
      /* 指定台词气泡(不走随机抽句):与 say 同一套投影跟随,
       * 供开场迎宾语音同步显示同一句台词用,ms 为显示时长 */
      ui.sayLine = function (station, label, line, ms) {
        if (!line || !ui.speech) return;
        ui.speechWho.textContent = (label || '').replace(/^[^\s]+\s/, '');
        ui.speechText.textContent = '「' + line + '」';
        var obj = null, key = CREW_OBJ[station];
        if (key && MARS.creatures) obj = MARS.creatures[key];
        var topOff = 1.9;
        if (obj) {
          var bb = new THREE.Box3().setFromObject(obj);
          if (isFinite(bb.max.y)) topOff = bb.max.y - obj.position.y + 0.22;
        }
        ui._speech = { obj: obj, topOff: topOff, until: performance.now() + (ms || 4600) };
        ui.speech.classList.add('on');
      };
      setInterval(function () {
        var sp = ui._speech;
        if (!sp) return;
        if (performance.now() > sp.until || !sp.obj) {
          ui.speech.classList.remove('on');
          ui._speech = null;
          return;
        }
        _sv.copy(sp.obj.position);
        _sv.y += sp.topOff;
        _sv.project(ui.camera);
        if (_sv.z > 1 || _sv.z < -1) { ui.speech.classList.remove('on'); return; }
        ui.speech.classList.add('on');
        ui.speech.style.left = ((_sv.x * 0.5 + 0.5) * innerWidth) + 'px';
        ui.speech.style.top = ((-_sv.y * 0.5 + 0.5) * innerHeight) + 'px';
      }, 40);

      /* ---------- 实体操作菜单(点选人/机器人弹出)----------
       * 人/机器人/狗被点选时先弹菜单:「进入第一视角」附身驾驶,
       * 或「查看卡片」走原有内容卡;设施类仍旧直接开卡。 */
      var ENTITY_STATIONS = { astro1: 1, astro2: 1, astro3: 1, humanoid: 1, robot: 1, dog: 1, eva: 1, chef: 1, server: 1, rover: 1 };
      ui.entityMenu = $('#entityMenu');
      ui._menuStation = null;
      ui._menuData = null;
      ui.showEntityMenu = function (d, x, y) {
        if (!ui.entityMenu) return;
        ui._menuStation = d.station;
        ui._menuData = d;
        var title = $('#emTitle');
        if (title) title.textContent = d.label || d.station;
        var mw = 200, mh = 196;
        ui.entityMenu.style.left = Math.max(8, Math.min(x + 10, innerWidth - mw - 8)) + 'px';
        ui.entityMenu.style.top = Math.max(8, Math.min(y + 10, innerHeight - mh - 8)) + 'px';
        ui.entityMenu.classList.add('on');
      };
      ui.hideEntityMenu = function () {
        if (ui.entityMenu) ui.entityMenu.classList.remove('on');
        ui._menuStation = null;
        ui._menuData = null;
      };
      if (ui.entityMenu) {
        ui.entityMenu.addEventListener('click', function (e) {
          var b = e.target.closest('[data-act]');
          if (!b) return;
          var act = b.getAttribute('data-act');
          var st = ui._menuStation, data = ui._menuData;
          ui.hideEntityMenu();
          if (act === 'possess') { if (MARS.enterPossess) MARS.enterPossess(st); }
          else if (act === 'card') ui.openCard(st, data);
        });
      }

      /* ---------- pointer 事件(hover + click)---------- */
      var downX = 0, downY = 0, downT = 0;
      ui.dom.addEventListener('pointermove', function (e) {
        ui.mouse.x = (e.clientX / innerWidth) * 2 - 1;
        ui.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
        ui.px = e.clientX; ui.py = e.clientY;
      });
      ui.dom.addEventListener('pointerdown', function (e) {
        downX = e.clientX; downY = e.clientY; downT = performance.now();
        ui.hideEntityMenu();
      });
      ui.dom.addEventListener('pointerup', function (e) {
        var moved = Math.hypot(e.clientX - downX, e.clientY - downY);
        if (moved < 7 && performance.now() - downT < 500) {
          if (MARS.possessKey) return;   // 实体附身中:画布点按不弹菜单/卡片(拖动转头由 main.js 接管)
          ui.mouse.x = (e.clientX / innerWidth) * 2 - 1;
          ui.mouse.y = -(e.clientY / innerHeight) * 2 + 1;
          ui.checkHover(true);
          /* 双击 / 双 tap 同一处:聚焦到命中点看细节(不弹菜单/卡片) */
          var now = performance.now();
          var isDouble = ui._lastTap && (now - ui._lastTap.t) < 340 &&
            Math.hypot(e.clientX - ui._lastTap.x, e.clientY - ui._lastTap.y) < 36;
          ui._lastTap = { t: now, x: e.clientX, y: e.clientY };
          if (isDouble) {
            ui._lastTap = null;
            if (ui.hitPoint && MARS.focusPoint) MARS.focusPoint(ui.hitPoint);
            return;
          }
          if (ui.hovered) {
            var d = ui.hovered.userData;
            /* 居民互动:点一下先说一句随机台词(头顶气泡);
               点狗额外触发摇尾巴动作 */
            ui.say(d.station, d.label);
            if (d.station === 'dog' && MARS.creatures && MARS.creatures.petDog) {
              MARS.creatures.petDog();
            }
            /* 人/机器人/狗:先弹操作菜单(进入第一视角 / 查看卡片) */
            if (ENTITY_STATIONS[d.station]) {
              ui.showEntityMenu(d, e.clientX, e.clientY);
              return;
            }
            /* 空间站轨道亮点:点它直达特写(显示站体图像)+ 开卡片看真实轨道数据 */
            if (d.station === 'depot' && d.orbitPoint && MARS.goTo) MARS.goTo('depot');
            /* 枢纽主控台(信息屏):不走内容卡片,直接打开 Mission
               Control 全屏仪表盘(mission.js) */
            if (d.station === 'mission') {
              if (MARS.openMissionControl) MARS.openMissionControl();
              return;
            }
            ui.openCard(d.station, d);
          }
        }
      });
      window.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          if (ui.cinemaLayer) { ui.closeCinema(); return; }
          if (ui.entityMenu && ui.entityMenu.classList.contains('on')) { ui.hideEntityMenu(); return; }
          if (ui.activeStation) ui.closeCard();
        }
      });

      /* ---------- 提示条 ---------- */
      ui.showTip = function (text, ms) {
        /* 开场总闸:着陆未交接(body.explore 未加)或开场运镜中(body.intro)
           一律丢弃 —— 火卫一升起 / 沙尘暴 / 指挥长招手 / 流速切换等提醒
           不在开场期间弹;交接且运镜结束后恢复正常。以后新增的提醒
           走 showTip 的都会自动被这道闸管住 */
        if (!document.body.classList.contains('explore') || document.body.classList.contains('intro')) return;
        ui.tip.textContent = text;
        ui.tip.classList.add('on');
        clearTimeout(ui._tipTimer);
        if (ms) ui._tipTimer = setTimeout(function () { ui.tip.classList.remove('on'); }, ms);
      };
    },

    /* 注册可点击对象 */
    register: function (objects) {
      var ui = this;
      ui.clickables = objects;
      objects.forEach(function (o) {
        o.traverse(function (c) {
          if (c.isMesh || c.isSprite) {
            c.userData.stationRoot = o;
            if (!c.userData.station && o.userData.station) c.userData.station = o.userData.station;
          }
        });
      });
    },

    /* hover 检测 */
    checkHover: function (fromClick) {
      var ui = this;
      if (ui.activeStation) { ui._setHover(null); return; }
      ui.raycaster.setFromCamera(ui.mouse, ui.camera);
      var hits = ui.raycaster.intersectObjects(ui.clickables, true);
      ui.hitPoint = hits.length ? hits[0].point : null;   // 双击聚焦用:最近命中点
      var hitObj = null, hitLabel = null;
      for (var i = 0; i < hits.length; i++) {
        var o = hits[i].object;
        /* 祖先链上有隐藏组的命中不算(如金星站:只在导览特写里可见,
           地面视角下不该被悬停/点中) */
        var visOk = true, anc = o;
        while (anc) { if (anc.visible === false) { visOk = false; break; } anc = anc.parent; }
        if (!visOk) continue;
        if (o.userData.station) { hitObj = o; hitLabel = o.userData.label || ''; break; }
      }
      ui._setHover(hitObj, hitLabel, fromClick);
    },

    _setHover: function (obj, label, suppressTip) {
      var ui = this;
      if (ui.hovered === obj) {
        if (obj && !suppressTip) ui._moveTooltip();
        return;
      }
      if (ui.hovered && ui.hovered.material && ui.hovered.material.emissive) {
        ui.hovered.material.emissive.setHex(ui._oldEmissive || 0);
      }
      ui.hovered = obj;
      ui.dom.style.cursor = obj ? 'pointer' : '';
      if (obj) {
        if (obj.material && obj.material.emissive) {
          // 克隆材质,避免共享材质导致全场一起发光
          if (!obj.userData._ownMat) {
            obj.material = obj.material.clone();
            obj.userData._ownMat = true;
          }
          ui._oldEmissive = obj.material.emissive.getHex();
          obj.material.emissive.setHex(0x4a2a10);
        }
        ui.tooltip.innerHTML = '<i>▸</i>' + label;
        ui.tooltip.classList.add('on');
        ui._moveTooltip();
      } else {
        ui.tooltip.classList.remove('on');
      }
    },

    _moveTooltip: function () {
      var ui = this;
      ui.tooltip.style.left = (ui.px || innerWidth / 2) + 'px';
      ui.tooltip.style.top = (ui.py || innerHeight / 2) + 'px';
    },

    /* ---------- 卡片 ---------- */
    openCard: function (station, data) {
      var ui = this;
      if (!station) return;
      ui.hideEntityMenu();
      /* 书架书带 → 动态填充书目 */
      if (station === 'bookshelf') { ui._fillBookshelf(data); }

      var tpl = document.querySelector('#pages article[data-station="' + station + '"]');
      if (!tpl) return;
      ui.closeCard();
      var backdrop = document.createElement('div');
      backdrop.className = 'card-backdrop on';
      var card = document.createElement('div');
      card.className = 'card';
      var clone = tpl.cloneNode(true);
      clone.removeAttribute('data-station');
      clone.classList.remove('page');
      clone.style.display = 'block';
      card.appendChild(clone);
      var close = document.createElement('div');
      close.className = 'card-close';
      close.textContent = '✕';
      close.setAttribute('role', 'button');
      close.setAttribute('aria-label', '关闭');
      card.appendChild(close);
      backdrop.appendChild(card);
      document.body.appendChild(backdrop);

      backdrop.addEventListener('pointerdown', function (e) {
        if (e.target === backdrop) ui.closeCard();
      });
      close.addEventListener('click', function () { ui.closeCard(); });
      clone.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-open],[data-goto],[data-fnos-save],[data-fnos-play],[data-fnos-open],[data-fnos-setup]');
        if (!btn) return;
        e.preventDefault();
        if (btn.hasAttribute('data-open')) {
          ui.openCard(btn.getAttribute('data-open'));
        } else if (btn.hasAttribute('data-goto')) {
          if (MARS.goTo) MARS.goTo(btn.getAttribute('data-goto'));
          ui.closeCard();
        } else if (btn.hasAttribute('data-fnos-save')) {
          ui._saveFnos(btn.closest('.cinema-config'));
        } else if (btn.hasAttribute('data-fnos-play')) {
          var cfgP = btn.closest('.cinema-config');
          var inpP = cfgP ? cfgP.querySelector('input') : null;
          /* 输入框里有内容(哪怕还没点保存)就直接用它并顺手存下 */
          var typed = inpP ? (inpP.value || '').trim() : '';
          var url = typed || (localStorage.getItem('fnosVideoUrl') || '').trim();
          if (!url) {
            ui.showTip('⚠ 请先填写你的飞牛影视地址', 3000);
            if (cfgP) cfgP.classList.add('open');   // 配置区默认折叠:先展开再聚焦,不然用户看不见输入框
            if (inpP) inpP.focus();
          } else {
            if (typed) ui._saveFnos(cfgP);
            ui.openCinema(ui._normFnosUrl(url));
          }
        } else if (btn.hasAttribute('data-fnos-open')) {
          var cfgO = btn.closest('.cinema-config');
          var inpO = cfgO ? cfgO.querySelector('input') : null;
          var url2 = ((inpO && (inpO.value || '').trim()) || (localStorage.getItem('fnosVideoUrl') || '').trim());
          if (url2) window.open(ui._normFnosUrl(url2), '_blank', 'noopener');
          else {
            ui.showTip('⚠ 请先填写你的飞牛影视地址', 3000);
            if (cfgO) cfgO.classList.add('open');
            if (inpO) inpO.focus();
          }
        } else if (btn.hasAttribute('data-fnos-setup')) {
          var cfg = btn.closest('.cinema-config');
          if (cfg) {
            cfg.classList.toggle('open');
            var inp = cfg.querySelector('input');
            if (inp && cfg.classList.contains('open')) inp.focus();
          }
        }
      });

      /* 表单 */
      var form = clone.querySelector('form.mailbox');
      if (form) ui._bindMailto(form);
      /* 影院输入框回填;还没配过地址时直接展开配置区,省一次点击 */
      var fnosInput = clone.querySelector('.cinema-config input');
      if (fnosInput) {
        fnosInput.value = localStorage.getItem('fnosVideoUrl') || '';
        if (!fnosInput.value) {
          var cfg0 = clone.querySelector('.cinema-config');
          if (cfg0) cfg0.classList.add('open');
        }
      }

      ui.backdrop = backdrop;
      ui.activeStation = station;
      ui._setHover(null);
      ui.dom.style.cursor = '';
    },

    closeCard: function () {
      var ui = this;
      if (ui.backdrop) {
        var bd = ui.backdrop;
        bd.classList.remove('on');
        setTimeout(function () { bd.remove(); }, 260);
        ui.backdrop = null;
      }
      ui.activeStation = null;
    },

    /* ---------- 书目填充 ---------- */
    _fillBookshelf: function (data) {
      var shelf = MARS.BOOKS[data ? data.shelf : 0] || MARS.BOOKS[0];
      var nameEl = document.getElementById('bookShelfName');
      var listEl = document.getElementById('bookList');
      if (!listEl) return;
      if (nameEl) nameEl.textContent = shelf.name + ' · ' + shelf.en + '(点击书名直达电子书)';
      listEl.innerHTML = '';
      shelf.books.forEach(function (b) {
        var li = document.createElement('li');
        li.className = 'book-item' + (b.u && b.u !== '#' ? '' : ' book-todo');
        var left = document.createElement('div');
        left.className = 'book-spine';
        left.style.background = 'hsl(' + ((b.t.charCodeAt(0) * 47) % 360) + ',55%,42%)';
        var body = document.createElement('div');
        body.className = 'book-body';
        var h = document.createElement('h4');
        h.textContent = b.t;
        var p = document.createElement('p');
        p.textContent = b.a;
        body.appendChild(h); body.appendChild(p);
        if (b.u && b.u !== '#') {
          var a = document.createElement('a');
          a.href = b.u; a.target = '_blank'; a.rel = 'noopener';
          a.className = 'mc-button book-link';
          a.textContent = '阅读 ↗';
          li.appendChild(left); li.appendChild(body); li.appendChild(a);
        } else {
          var s = document.createElement('span');
          s.className = 'book-link book-none';
          s.textContent = '待配置';
          li.appendChild(left); li.appendChild(body); li.appendChild(s);
        }
        listEl.appendChild(li);
      });
      var hint = document.getElementById('bookHint');
      if (hint) hint.textContent = '「待配置」的书:打开 js/config.js,把对应书的 u 改成你的在线电子书链接(微信读书 / 京东读书 / GitHub 等)即可。';
    },

    /* 地址规整:没写协议时默认补 https://(本站是 HTTPS,http 会被浏览器拦截) */
    _normFnosUrl: function (url) {
      url = (url || '').trim();
      if (url && !/^[a-z][a-z0-9+.-]*:\/\//i.test(url)) url = 'https://' + url;
      return url;
    },

    /* ---------- 飞牛影视地址保存 ---------- */
    _saveFnos: function (cfg) {
      if (!cfg) return;
      var input = cfg.querySelector('input');
      var url = this._normFnosUrl(input.value);
      if (input) input.value = url;
      var status = cfg.querySelector('.cinema-status');
      try {
        if (url) localStorage.setItem('fnosVideoUrl', url);
        else localStorage.removeItem('fnosVideoUrl');
        MARS.CONFIG.fnosVideoUrl = url;
        if (status) {
          status.textContent = url ? '✓ 已保存:' + url : '已清空地址';
          status.classList.add('ok');
        }
      } catch (e) {
        if (status) status.textContent = '⚠ 保存失败(浏览器隐私模式?)';
      }
    },

    /* ---------- 影院放映层(iframe 内嵌 + 新窗口兜底)---------- */
    openCinema: function (url) {
      var ui = this;
      ui.closeCard();
      MARS.cinemaState.playing = true;
      document.body.classList.add('cinema-on');

      var layer = document.createElement('div');
      layer.className = 'cinema-layer on';
      var bar = document.createElement('div');
      bar.className = 'cinema-bar';
      bar.innerHTML =
        '<span class="cinema-title">▶ MARS CINEMA · 正在放映</span>' +
        '<span class="cinema-actions">' +
        '<button type="button" class="c-btn" data-x="fs">⛶ 全屏</button>' +
        '<button type="button" class="c-btn" data-x="open">新窗口打开 ↗</button>' +
        '<button type="button" class="c-btn" data-x="close">✕ 关闭放映</button>' +
        '</span>';
      var frame = document.createElement('div');
      frame.className = 'cinema-frame';
      var iframe = document.createElement('iframe');
      iframe.src = url;
      iframe.allow = 'autoplay; fullscreen; picture-in-picture; encrypted-media';
      iframe.setAttribute('allowfullscreen', '');
      iframe.referrerPolicy = 'no-referrer';
      frame.appendChild(iframe);
      var note = document.createElement('div');
      note.className = 'cinema-note';
      note.textContent = '若迟迟没有画面:飞牛影视若禁止被网页嵌入会黑屏,请点右上角「新窗口打开」直达;地址若是 http:// 也会被浏览器拦截,请改用 https://。';
      frame.appendChild(note);
      layer.appendChild(bar);
      layer.appendChild(frame);
      document.body.appendChild(layer);
      /* 提示只短暂出现:飞牛界面一加载出来就淡出移除;万一加载慢,
         最迟 5 秒后也自动淡出并彻底移除,不再一直挂在画面下方 */
      var noteGone = false;
      var dismissNote = function () {
        if (noteGone) return;
        noteGone = true;
        note.classList.add('fade');
        setTimeout(function () { if (note.parentNode) note.parentNode.removeChild(note); }, 900);
      };
      iframe.addEventListener('load', function () { setTimeout(dismissNote, 1500); });
      setTimeout(dismissNote, 5000);

      bar.addEventListener('click', function (e) {
        var b = e.target.closest('.c-btn');
        if (!b) return;
        var act = b.getAttribute('data-x');
        if (act === 'open') window.open(url, '_blank', 'noopener');
        else if (act === 'fs') ui._toggleCinemaFs(layer, b);
        else ui.closeCinema();
      });
      /* 用 Esc 退出全屏时同步按钮文案;放映层移除后自清理监听 */
      var fsBtn = bar.querySelector('[data-x="fs"]');
      var onFsChange = function () {
        if (!layer.isConnected) {
          document.removeEventListener('fullscreenchange', onFsChange);
          document.removeEventListener('webkitfullscreenchange', onFsChange);
          return;
        }
        var inFs = !!(document.fullscreenElement || document.webkitFullscreenElement);
        if (fsBtn) fsBtn.textContent = inFs ? '⛶ 退出全屏' : '⛶ 全屏';
      };
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);
      ui.cinemaLayer = layer;
    },

    /* 放映层全屏切换:整层(含 iframe)进 Fullscreen,飞牛播放器随之铺满本地屏幕 */
    _toggleCinemaFs: function (layer, btn) {
      /* 按钮文案只由 openCinema 里的 fullscreenchange 监听同步:
         这里不乐观更新 —— 请求被浏览器拒绝(如不支持元素全屏)时
         画面没变,文案也不能先变 */
      var doc = document;
      var fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
      if (fsEl) {
        if (doc.exitFullscreen) doc.exitFullscreen();
        else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
        return;
      }
      var req = layer.requestFullscreen || layer.webkitRequestFullscreen;
      if (req) {
        try {
          var p = req.call(layer);
          if (p && p.catch) p.catch(function () {});
        } catch (e) {}
      }
    },

    closeCinema: function () {
      var ui = this;
      if (!ui.cinemaLayer) return;
      /* 还在全屏里就先退出,免得留下一个空的全屏黑页 */
      var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      if (fsEl === ui.cinemaLayer) {
        if (document.exitFullscreen) document.exitFullscreen();
        else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      }
      var l = ui.cinemaLayer;
      l.classList.remove('on');
      setTimeout(function () { l.remove(); }, 300);
      ui.cinemaLayer = null;
      MARS.cinemaState.playing = false;
      document.body.classList.remove('cinema-on');
    },

    /* ---------- 留言表单 → mailto ---------- */
    _bindMailto: function (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var to = form.getAttribute('data-mailto');
        if (!to) return;
        var subject = form.subject.value || '来自火星基地的留言';
        var body = (form.message.value || '') + '\n\n—— 来自 ' + (form.contact.value || '匿名访客');
        var url = 'mailto:' + to +
          '?subject=' + encodeURIComponent('[火星基地] ' + subject) +
          '&body=' + encodeURIComponent(body);
        var status = form.querySelector('.mailbox-status');
        location.href = url;
        if (status) status.textContent = '✉ 已打开你的邮件客户端,点发送即可飞往火星。';
      });
    }
  };
})();
