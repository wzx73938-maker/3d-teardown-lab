/* 3D Teardown Lab - shared smoothness + stability layer
 * Loaded in <head> before any app script. Provides:
 *   - frame-rate independent critically-damped camera (LAB.stepCamera)
 *   - pointer inertia + normalized wheel zoom (LAB.bindCamera)
 *   - spring-like explode progress (LAB.smoothDamp)
 *   - early error capture, WebGL context recovery, pause/resume from the shell
 * The three lab pages keep their own code; this file only adds behaviour.
 */
'use strict';
(function () {
  const LAB = {};
  window.LAB = LAB;
  window.__LAB_ACTIVE = true;

  const ORIGIN = (location.origin && location.origin !== 'null') ? location.origin : '*';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  LAB.clamp = clamp;

  function tell(type, extra) {
    try {
      window.parent.postMessage(Object.assign({ type: type }, extra || {}), ORIGIN);
    } catch (e) { /* opened as a standalone page */ }
  }

  /* ---------- early diagnostics (registered before app.js can fail) ---------- */
  window.addEventListener('error', function (e) {
    const msg = e && (e.message || (e.target && (e.target.src || e.target.href))) || 'unknown error';
    tell('lab:error', { kind: 'error', msg: String(msg).slice(0, 260) });
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    const r = e && e.reason;
    tell('lab:error', { kind: 'rejection', msg: String((r && (r.message || r)) || 'promise rejected').slice(0, 260) });
  });

  /* ---------- shell channel ---------- */
  window.addEventListener('message', function (e) {
    const d = e && e.data;
    if (!d || typeof d !== 'object' || !d.type) return;
    if (d.type === 'lab:pause') {
      window.__LAB_ACTIVE = false;
      if (typeof LAB.onActive === 'function') { try { LAB.onActive(false); } catch (err) { /* noop */ } }
    } else if (d.type === 'lab:resume') {
      window.__LAB_ACTIVE = true;
      if (typeof LAB.onActive === 'function') { try { LAB.onActive(true); } catch (err) { /* noop */ } }
    } else if (d.type === 'lab:car' && typeof LAB.onCar === 'function') {
      try { LAB.onCar(String(d.id)); } catch (err) { tell('lab:error', { kind: 'error', msg: err.message }); }
    } else if (d.type === 'lab:mode' && typeof LAB.onMode === 'function') {
      try { LAB.onMode(String(d.mode)); } catch (err) { tell('lab:error', { kind: 'error', msg: err.message }); }
    }
  });

  /* ---------- numeric helpers ---------- */
  LAB.damp = function (cur, target, lambda, dt) {
    return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
  };

  /* Unity-style SmoothDamp: critically damped, stable at any frame rate,
     no overshoot, and carries velocity so dragging feels like it has weight. */
  LAB.smoothDamp = function (cur, target, vel, smoothTime, dt) {
    smoothTime = Math.max(0.0001, smoothTime || 0.15);
    const omega = 2 / smoothTime;
    const x = omega * Math.max(0, Math.min(dt, 0.1));
    const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
    const change = cur - target;
    const temp = (vel.v + omega * change) * x / omega;
    vel.v = (vel.v - omega * temp) * exp;
    let out = (cur - change) + (change + temp) * exp;
    if (((target - cur) > 0) === (out > target)) {
      out = target;
      vel.v = 0;
    }
    return out;
  };

  const states = new WeakMap();
  function camState(cam) {
    let s = states.get(cam);
    if (!s) {
      s = {
        vTheta: { v: 0 }, vPhi: { v: 0 }, vRadius: { v: 0 },
        tx: { v: 0 }, ty: { v: 0 }, tz: { v: 0 },
        auto: 0, spinT: 0, spinP: 0,
        minR: 3, maxR: 60,
        drag: false, lx: 0, ly: 0, lt: 0, moved: 0,
      };
      states.set(cam, s);
    }
    return s;
  }
  LAB.camState = camState;

  /* ---------- camera: replace the one-pole lerp in each app.js ---------- */
  LAB.stepCamera = function (cam, camera, dt, ctx) {
    const S = camState(cam);
    dt = Math.max(0.0001, Math.min(dt, 0.1));

    // Auto-rotation fades in/out instead of snapping on a boolean.
    S.auto = LAB.damp(S.auto, (cam.auto && !ctx.dragging) ? 1 : 0, 3.4, dt);
    cam.tTheta += S.auto * dt * 0.09;

    // Release velocity keeps the model gliding after the pointer lifts.
    if (!ctx.dragging) {
      cam.tTheta += S.spinT * dt;
      cam.tPhi = clamp(cam.tPhi + S.spinP * dt, 0.22, 1.52);
    }
    const decay = Math.exp(-dt * (ctx.dragging ? 3.2 : 2.1));
    S.spinT *= decay;
    S.spinP *= decay;
    if (Math.abs(S.spinT) < 1e-4) S.spinT = 0;
    if (Math.abs(S.spinP) < 1e-4) S.spinP = 0;

    cam.theta = LAB.smoothDamp(cam.theta, cam.tTheta, S.vTheta, 0.13, dt);
    cam.phi = LAB.smoothDamp(cam.phi, cam.tPhi, S.vPhi, 0.13, dt);
    cam.radius = LAB.smoothDamp(cam.radius, cam.tRadius, S.vRadius, 0.19, dt);
    cam.target.x = LAB.smoothDamp(cam.target.x, cam.tTarget.x, S.tx, 0.16, dt);
    cam.target.y = LAB.smoothDamp(cam.target.y, cam.tTarget.y, S.ty, 0.16, dt);
    cam.target.z = LAB.smoothDamp(cam.target.z, cam.tTarget.z, S.tz, 0.16, dt);

    const aspectFit = Math.max(1, 1.78 / Math.max(0.3, ctx.W / ctx.H));
    const r = cam.radius * aspectFit * (1 + 0.55 * ctx.explode);
    const sp = Math.sin(cam.phi), cp = Math.cos(cam.phi);
    camera.position.set(
      cam.target.x + r * sp * Math.sin(cam.theta),
      cam.target.y + r * cp,
      cam.target.z + r * sp * Math.cos(cam.theta)
    );
    camera.lookAt(cam.target);
    camera.updateMatrixWorld();
  };

  /* ---------- input: inertia + wheel normalization ---------- */
  LAB.bindCamera = function (cam, canvas, opts) {
    opts = opts || {};
    const S = camState(cam);
    LAB.debugCam = cam;   // read-only handle for the smoke test / console tweaking
    S.minR = Number.isFinite(opts.minRadius) ? opts.minRadius : 3;
    S.maxR = Number.isFinite(opts.maxRadius) ? opts.maxRadius : 60;
    const rotT = Number.isFinite(opts.rotTheta) ? opts.rotTheta : 0.0062;
    const rotP = Number.isFinite(opts.rotPhi) ? opts.rotPhi : 0.0052;

    function isTrackActive() {
      return canvas.classList.contains('tkmode') ||
        (document.body && document.body.classList.contains('tracking'));
    }

    // Wheel must be intercepted in the CAPTURE phase on window: listeners on
    // the canvas itself run in registration order, so capture on the target
    // would not reliably beat the app's own onWheel.
    window.addEventListener('wheel', function (e) {
      if (isTrackActive()) return;
      if (e.target !== canvas && !(canvas.contains && canvas.contains(e.target))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      let d = e.deltaY;
      if (e.deltaMode === 1) d *= 16;                     // lines
      else if (e.deltaMode === 2) d *= (window.innerHeight || 800); // pages
      d = clamp(d, -260, 260);                            // trackpads / exotic mice
      cam.tRadius = clamp(cam.tRadius * Math.exp(d * 0.00115), S.minR, S.maxR);
      if (cam.auto) {
        cam.auto = false;
        try { if (opts.syncToggles) opts.syncToggles(); } catch (err) { /* noop */ }
      }
    }, { capture: true, passive: false });

    window.addEventListener('pointerdown', function (e) {
      if (isTrackActive()) return;
      if (e.target !== canvas && !(canvas.contains && canvas.contains(e.target))) return;
      // Only orbit drags (primary button without Shift) should build rotational inertia.
      // Right-click / Shift-drag pans the target and must not fling the orbit on release.
      if (e.button !== 0 || e.shiftKey) {
        S.drag = false; S.spinT = 0; S.spinP = 0;
        return;
      }
      S.drag = true; S.moved = 0;
      S.lx = e.clientX; S.ly = e.clientY; S.lt = performance.now();
      S.spinT = 0; S.spinP = 0;
    }, { capture: true });

    window.addEventListener('pointermove', function (e) {
      if (!S.drag || isTrackActive() || (e.pointerType === 'touch' && !e.isPrimary)) return;
      const now = performance.now();
      const dt = clamp((now - S.lt) / 1000, 0.008, 0.08);
      const dx = e.clientX - S.lx, dy = e.clientY - S.ly;
      S.moved += Math.abs(dx) + Math.abs(dy);
      const vt = clamp(-dx * rotT / dt, -7, 7);
      const vp = clamp(-dy * rotP / dt, -5, 5);
      S.spinT = S.spinT * 0.5 + vt * 0.5;
      S.spinP = S.spinP * 0.5 + vp * 0.5;
      S.lx = e.clientX; S.ly = e.clientY; S.lt = now;
    }, { capture: true });

    function release() {
      if (!S.drag) return;
      S.drag = false;
      if (S.moved < 7) { S.spinT = 0; S.spinP = 0; } // a click, not a fling
    }
    window.addEventListener('pointerup', release, { capture: true });
    window.addEventListener('pointercancel', release, { capture: true });
  };

  /* Forward shell-level shortcuts (Alt+1/2/3, ?) even when keyboard focus is inside an iframe. */
  window.addEventListener('keydown', function (e) {
    if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-9]$/.test(e.key)) {
      tell('lab:switch', { index: Number(e.key) - 1 });
      e.preventDefault();
    } else if (!e.altKey && !e.ctrlKey && !e.metaKey && (e.key === '?' || (e.key === '/' && e.shiftKey))) {
      const t = e.target;
      if (!t || (t.tagName !== 'INPUT' && t.tagName !== 'TEXTAREA')) {
        tell('lab:help');
        e.preventDefault();
      }
    }
  });

  /* ---------- soft visual transition when switching car / mode ---------- */
  function bindTransitions() {
    let timer = 0;
    document.addEventListener('click', function (e) {
      const el = e.target && e.target.closest && e.target.closest('[data-car], [data-mode]');
      if (!el || !document.body) return;
      document.body.classList.add('lab-switching');
      clearTimeout(timer);
      timer = setTimeout(function () { document.body.classList.remove('lab-switching'); }, 430);
    }, true);
  }

  /* ---------- WebGL context loss: rebuild the frame instead of a white screen ---------- */
  function bindContextRecovery() {
    const c = document.getElementById('c');
    if (!c) return;
    c.addEventListener('webglcontextlost', function (e) {
      e.preventDefault();
      tell('lab:context-lost');
    }, false);
    c.addEventListener('webglcontextrestored', function () {
      tell('lab:reload');
    }, false);
  }

  window.addEventListener('load', function () {
    tell('lab:ready');
    bindTransitions();
    bindContextRecovery();
    // Safety net: never leave the loading veil stuck on a slow / partially
    // failed boot. Pages normally clear it themselves after ~420 ms.
    setTimeout(function () {
      const l = document.getElementById('loader');
      if (l && !l.classList.contains('done') && !l.classList.contains('err')) {
        l.classList.add('done');
        setTimeout(function () { l.style.display = 'none'; }, 700);
      }
    }, 1800);
  });
})();
