/* 3D Teardown Lab - shell controller
 * One window, three labs. Frames are lazily created, cached and paused when
 * hidden so only one WebGL context renders at a time.
 */
'use strict';
(function () {
  const SCENES = [
    { id: 'ferrari', name: '整车拆解', sub: '14 超跑 / 赛道', url: '/ferrari-f458/index.html' },
    { id: 'maybach', name: '迈巴赫 S680', sub: 'V12 / 10 ASSEMBLIES', url: '/maybach-s680/index.html' },
    { id: 'drone', name: '无人机 QX-450', sub: 'QUADCOPTER / 10 MODULES', url: '/drone-qx450/index.html' },
  ];

  const $ = id => document.getElementById(id);
  const frames = new Map();
  let activeId = null;
  let toastTimer = 0;
  let bootTimer = 0;

  function sceneOf(id) { return SCENES.find(s => s.id === id); }

  function setStatus(text, kind) {
    $('statusText').textContent = text;
    const led = $('led');
    led.className = 'led' + (kind ? ' ' + kind : '');
  }

  function toast(msg, kind) {
    const el = $('toast');
    el.textContent = String(msg || '');
    el.className = 'toast show' + (kind === 'info' ? ' info' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, kind === 'info' ? 4200 : 9000);
  }
  function hideToast() { $('toast').className = 'toast'; }

  function showBoot() {
    $('boot').classList.remove('done');
    clearTimeout(bootTimer);
    bootTimer = setTimeout(() => {
      $('boot').classList.add('done');
      toast('场景响应较慢，已在后台继续加载。', 'info');
    }, 9000);
  }
  function hideBoot() {
    clearTimeout(bootTimer);
    $('boot').classList.add('done');
  }

  function send(f, type, extra) {
    if (!f || !f.el.contentWindow) return;
    try {
      f.el.contentWindow.postMessage(Object.assign({ type: type }, extra || {}), location.origin);
    } catch (e) { /* frame not ready yet */ }
  }

  function ensureFrame(id) {
    if (frames.has(id)) return frames.get(id);
    const sc = sceneOf(id);
    const el = document.createElement('iframe');
    el.className = 'frame';
    el.src = sc.url;
    el.title = sc.name;
    el.setAttribute('allow', 'fullscreen; autoplay');
    $('stage').appendChild(el);
    const f = { id: id, el: el, scene: sc, ready: false, lastUsed: Date.now() };
    frames.set(id, f);
    el.addEventListener('load', () => {
      // Fallback for pages that failed to post lab:ready (the page has its own loader).
      setTimeout(() => { if (!f.ready && activeId === f.id) hideBoot(); }, 700);
    });
    return f;
  }

  function syncTabs() {
    document.querySelectorAll('.tab').forEach(b => {
      const on = b.dataset.id === activeId;
      b.classList.toggle('on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function activate(id, force) {
    const sc = sceneOf(id);
    if (!sc) return;
    if (activeId === id && !force) return;

    const prev = activeId ? frames.get(activeId) : null;
    if (prev && prev.id !== id) {
      send(prev, 'lab:pause');
      prev.el.classList.remove('on');
      setTimeout(() => {
        if (activeId !== prev.id) prev.el.classList.add('sleep');
      }, 360);
    }

    const f = ensureFrame(id);
    f.lastUsed = Date.now();
    f.el.classList.remove('sleep');
    void f.el.offsetWidth; // restart the opacity transition from 0
    f.el.classList.add('on');
    activeId = id;
    send(f, 'lab:resume');
    syncTabs();
    setStatus(sc.name + ' · ' + (f.ready ? '运行中' : '加载中'), f.ready ? '' : 'warn');
    if (f.ready) hideBoot(); else showBoot();
  }

  function reload(id, reason) {
    const f = frames.get(id || activeId);
    if (!f) return;
    const wasActive = activeId === f.id;
    try { f.el.remove(); } catch (e) { /* ignore */ }
    frames.delete(f.id);
    if (wasActive) { activeId = null; activate(f.id, true); }
    toast(reason === 'recover' ? '渲染上下文已恢复，场景已自动重载。' : '场景已重新加载。', 'info');
  }

  function freeMemory() {
    let n = 0;
    for (const [id, f] of Array.from(frames.entries())) {
      if (id === activeId) continue;
      try { f.el.remove(); } catch (e) { /* ignore */ }
      frames.delete(id);
      n++;
    }
    toast(n ? '已释放 ' + n + ' 个未使用场景，下次进入会重新加载。' : '当前没有可释放的缓存场景。', 'info');
  }

  function quit() {
    fetch('/api/shutdown', { keepalive: true }).catch(() => {}).finally(() => {
      setTimeout(() => { try { window.close(); } catch (e) { /* ignore */ } }, 180);
      setStatus('服务已停止 · 可关闭窗口', 'warn');
      toast('后台服务已停止，直接关闭窗口即可。', 'info');
    });
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen().catch(() => toast('浏览器拒绝了全屏请求。', 'err'));
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const b = $('btnFull');
    if (b) b.textContent = document.fullscreenElement ? '退出全屏' : '全屏';
  });

  function toggleHelp(force) {
    const m = $('helpMask');
    if (!m) return;
    const show = force === undefined ? !m.classList.contains('show') : !!force;
    m.classList.toggle('show', show);
    m.setAttribute('aria-hidden', show ? 'false' : 'true');
  }

  window.addEventListener('message', e => {
    if (e.origin !== location.origin) return;
    const d = e.data;
    if (!d || typeof d !== 'object' || !d.type) return;
    let f = null;
    for (const v of frames.values()) {
      if (v.el.contentWindow === e.source) { f = v; break; }
    }
    if (!f) return; // only trust our own frames

    switch (d.type) {
      case 'lab:ready':
        f.ready = true;
        if (f.id === activeId) {
          hideBoot();
          setStatus(f.scene.name + ' · 运行中', '');
        }
        break;
      case 'lab:error':
        toast((d.kind === 'rejection' ? '异步错误：' : '运行错误：') + (d.msg || '未知错误'), 'err');
        setStatus('运行异常 · 详见提示', 'err');
        break;
      case 'lab:context-lost':
        toast('显卡上下文丢失，正在自动恢复…', 'info');
        setStatus('恢复渲染上下文', 'warn');
        break;
      case 'lab:reload':
        reload(f.id, 'recover');
        break;
      case 'lab:switch': {
        const sc = SCENES[Number(d.index)];
        if (sc) activate(sc.id);
        break;
      }
      case 'lab:help':
        toggleHelp();
        break;
      default:
        break;
    }
  });

  window.addEventListener('keydown', e => {
    if (e.altKey && /^[1-9]$/.test(e.key)) {
      const sc = SCENES[Number(e.key) - 1];
      if (sc) { activate(sc.id); e.preventDefault(); }
    } else if (e.key === '?' || (e.key === '/' && e.shiftKey)) {
      toggleHelp();
      e.preventDefault();
    } else if (e.key === 'Escape') {
      toggleHelp(false);
      hideToast();
    }
  });

  function ping() { fetch('/api/ping', { cache: 'no-store' }).catch(() => {}); }
  ping();
  setInterval(ping, 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) ping(); });

  // Tabs
  const tabs = $('tabs');
  SCENES.forEach(sc => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tab';
    b.dataset.id = sc.id;
    b.setAttribute('role', 'tab');
    const t = document.createElement('span');
    t.textContent = sc.name;
    const em = document.createElement('em');
    em.textContent = sc.sub;
    b.appendChild(t);
    b.appendChild(em);
    b.addEventListener('click', () => activate(sc.id));
    tabs.appendChild(b);
  });

  $('btnHelp').addEventListener('click', () => toggleHelp());
  $('helpClose').addEventListener('click', () => toggleHelp(false));
  $('helpMask').addEventListener('click', e => { if (e.target === $('helpMask')) toggleHelp(false); });
  $('btnReload').addEventListener('click', () => reload(activeId, 'manual'));
  $('btnFree').addEventListener('click', freeMemory);
  $('btnFull').addEventListener('click', toggleFullscreen);
  $('btnQuit').addEventListener('click', quit);
  $('toast').addEventListener('click', hideToast);

  activate(SCENES[0].id);
})();
