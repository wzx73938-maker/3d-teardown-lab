/* LAB-WORLD v1 · physical world layer for the track simulator.
   ---------------------------------------------------------------------------
   Standalone, zero-dependency module. It owns everything that is NOT the car:
   weather, wind/aero, road surface, collision damage, suspension, and the
   visual/HUD feedback for all of them. track.js only calls a handful of hooks.

   Reference points (public Forza Horizon 5 design conventions, not reverse
   engineered data):
     - wet asphalt loses up to ~30% grip; standing water at speed causes
       aquaplaning (progressive extra loss)
     - braking distance grows on wet roads
     - crosswind pushes the car off line; head/tail wind changes effective
       airspeed and therefore top speed
     - cold track/air temperature lowers available grip
     - cumulative mechanical damage degrades power, aero and braking
     - weather is dynamic and transitions gradually, never in one frame
   All coefficients here are ENGINEERING APPROXIMATIONS. They are labelled as
   such in the HUD; none of them is claimed to be a manufacturer measurement.

   Everything is continuous: every switch is followed by a first-order lag and
   every impact feeds a damped second-order suspension instead of a step.
--------------------------------------------------------------------------- */
(function (global) {
  'use strict';

  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };
  var smoothstep = function (t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  var PRESETS = [
    { id: 'clear', label: '晴天', rain: 0.00, wind: 0, fog: 1.00, light: 1.00, temp: 28, dir: 0.00 },
    { id: 'rain', label: '雨天', rain: 0.65, wind: 3, fog: 0.66, light: 0.74, temp: 16, dir: 0.35 },
    /* dir multiplies PI: 0.62 ~ 112 deg = mostly CROSSWIND, 1.35 ~ 243 deg
       = mostly HEADWIND. Two presets deliberately exercise both aero effects. */
    { id: 'wind', label: '强风', rain: 0.00, wind: 17, fog: 0.94, light: 0.96, temp: 22, dir: 0.62 },
    { id: 'storm', label: '暴风雨', rain: 1.00, wind: 23, fog: 0.44, light: 0.56, temp: 12, dir: 1.35 },
  ];
  var AUTO = { id: 'auto', label: '动态天气' };
  var SEQUENCE = ['clear', 'rain', 'wind', 'storm', 'auto'];

  /* Current (smoothed) atmosphere. `target` is what the preset asks for. */
  var cur = { rain: 0, wind: 0, fog: 1, light: 1, temp: 28, dir: 0 };
  var target = { rain: 0, wind: 0, fog: 1, light: 1, temp: 28, dir: 0 };
  var preset = 'clear';
  var auto = false, autoT = 0, gustT = 0;

  /* Vehicle condition */
  var damage = 0, repairT = 0, hitFlash = 0;
  var suspX = 0, suspV = 0, suspImpulse = 0;
  var lastHit = { speed: 0, loss: 0, damage: 0, impact: 0 };

  /* Three.js context, filled by attach() */
  var C = null, rainLines = null, rainPos = null, rainSeed = null;
  var spray = null, sprayPos = null, sprayLife = null, sprayVel = null;
  var sprayCursor = 0;
  var SPRAY_N = 120;
  var base = null;
  var H = {};                       // HUD element cache
  var baseline = null;              // baseline for the 0-100 telemetry hook
  var attached = false;

  /* Reused per-physics-step result: no allocation at 120 Hz.
     CONTRACT: frame() returns this SAME object every call. Callers must read
     the fields immediately (within one physics step) or copy them; holding
     the reference across a second frame() silently returns the newer values. */
  var OUT = {
    grip: 1, power: 1, brake: 1, top: 1, dragAdd: 0, roll: 1,
    latAcc: 0, pull: 0, wallFric: 0.55, wet: 0, ambient: 28,
    vAir: 0, windAlong: 0, windCross: 0, susp: 0, damp: 0.55,
    surface: 'asphalt', damage: 0, rain: 0, off: 0, autoV: 1,
  };

  function byId(id) { return global.document ? global.document.getElementById(id) : null; }

  function findPreset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return PRESETS[0];
  }

  /* ------------------------------------------------------------------ presets */
  function setPreset(id, instant) {
    if (id === 'auto') {
      auto = true; preset = 'auto'; autoT = 0;
      advanceAuto(0);   /* seed target immediately, not after the first tick */
    }
    else {
      auto = false; preset = id;
      var p = findPreset(id);
      target.rain = p.rain; target.wind = p.wind; target.fog = p.fog;
      target.light = p.light; target.temp = p.temp; target.dir = p.dir;
    }
    if (instant) {
      for (var k in cur) if (Object.prototype.hasOwnProperty.call(cur, k)) cur[k] = target[k];
    }
    syncHUD();
    return preset;
  }

  function cycle() {
    var i = SEQUENCE.indexOf(preset);
    return setPreset(SEQUENCE[(i + 1) % SEQUENCE.length]);
  }

  /* FH5-style dynamic weather: a slow, closed cycle through the four presets.
     Two incommensurate sines keep it from looking like a repeating script, and
     because it drives `target` (not `cur`) the first-order lag smooths it. */
  function advanceAuto(dt) {
    autoT += dt;
    var a = 0.5 + 0.5 * Math.sin(autoT / 34);
    var b = 0.5 + 0.5 * Math.sin(autoT / 21 + 1.7);
    var w = smoothstep(a * 0.72 + b * 0.28);
    var p0 = PRESETS[0], p1 = PRESETS[3];
    target.rain = p0.rain + (p1.rain - p0.rain) * (w * w);
    target.wind = 2 + 19 * (0.35 + 0.65 * b);
    target.fog = 1.00 - 0.56 * w;
    target.light = 1.00 - 0.44 * w;
    target.temp = 28 - 16 * w;
    target.dir = 0.6 + 0.9 * a;
  }

  /* ------------------------------------------------------------------ lifecycle */
  function attach(ctx) {
    var T = ctx.THREE || global.THREE;
    C = ctx; C.T = T;
    attached = true;
    base = null;
    if (ctx.scene && ctx.scene.fog) {
      base = {
        fogNear: ctx.scene.fog.near,
        fogFar: ctx.scene.fog.far,
        fogColor: ctx.scene.fog.color ? ctx.scene.fog.color.clone() : null,
        bg: ctx.scene.background && ctx.scene.background.clone
          ? ctx.scene.background.clone() : null,
        sun: ctx.sun ? ctx.sun.intensity : null,
        exposure: ctx.renderer ? ctx.renderer.toneMappingExposure : null,
        roadRough: ctx.MAT && ctx.MAT.road ? ctx.MAT.road.roughness : null,
        roadColor: ctx.MAT && ctx.MAT.road && ctx.MAT.road.color
          ? ctx.MAT.road.color.clone() : null,
        raceOpacity: ctx.MAT && ctx.MAT.racing ? ctx.MAT.racing.opacity : null,
      };
    }
    buildRain(T);
    buildSpray(T);
    H = {
      preset: byId('wxPreset'), wind: byId('wxWind'), grip: byId('wxGrip'),
      rain: byId('wxRain'), surface: byId('wxSurface'), veq: byId('wxVeq'),
      panel: byId('tworld'), veil: byId('wxVeil'), flash: byId('wxFlash'),
      chip: byId('tWeather'),
    };
    bindHUD();
    syncHUD();
  }

  function detach() {
    attached = false;
    restoreScene();
    /* Dispose GPU buffers: repeated enter/exit leaked two BufferGeometries
       and two materials per lap of the shell. */
    function drop(o) {
      if (!o) return;
      if (C && C.world) C.world.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    }
    drop(rainLines); drop(spray);
    if (H.veil) H.veil.style.opacity = '0';
    if (H.flash) H.flash.style.opacity = '0';
    C = null; rainLines = null; rainPos = null; rainSeed = null;
    spray = null; sprayPos = null; sprayLife = null; sprayVel = null;
    sprayCursor = 0;
    /* Leaving the track = back to the garage: a fresh run starts undamaged. */
    damage = 0; repairT = 0; suspX = 0; suspV = 0; suspImpulse = 0;
    hitFlash = 0; baseline = null;
  }

  function restoreScene() {
    if (!C || !base) return;
    if (C.scene && C.scene.fog && base.fogColor) {
      C.scene.fog.near = base.fogNear;
      C.scene.fog.far = base.fogFar;
      C.scene.fog.color.copy(base.fogColor);
    }
    if (C.scene && base.bg && C.scene.background && C.scene.background.copy) {
      C.scene.background.copy(base.bg);
    }
    if (C.sun && base.sun !== null) C.sun.intensity = base.sun;
    if (C.renderer && base.exposure !== null) C.renderer.toneMappingExposure = base.exposure;
    if (C.MAT && C.MAT.road) {
      if (base.roadRough !== null) C.MAT.road.roughness = base.roadRough;
      if (base.roadColor && C.MAT.road.color) C.MAT.road.color.copy(base.roadColor);
    }
    if (C.MAT && C.MAT.racing && base.raceOpacity !== null) C.MAT.racing.opacity = base.raceOpacity;
  }

  /* ------------------------------------------------------------------ rain mesh */
  function buildRain(T) {
    if (!T || !C || !C.world || rainLines) return;
    var N = 620;
    var verts = new Float32Array(N * 6);
    rainSeed = new Float32Array(N * 3);
    for (var i = 0; i < N; i++) {
      var x = (Math.random() - 0.5) * 88;
      var z = (Math.random() - 0.5) * 88;
      /* Keep every drop above the road plane; the old -16 m start pushed
         half the rain lines straight through the terrain. */
      var y = 0.5 + Math.random() * 38;
      var len = 1.1 + Math.random() * 1.9;
      rainSeed[i * 3] = x; rainSeed[i * 3 + 1] = y; rainSeed[i * 3 + 2] = z;
      verts[i * 6] = x; verts[i * 6 + 1] = y; verts[i * 6 + 2] = z;
      verts[i * 6 + 3] = x; verts[i * 6 + 4] = y + len; verts[i * 6 + 5] = z;
    }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(verts, 3));
    var m = new T.LineBasicMaterial({
      color: 0xcfe2f2, transparent: true, opacity: 0, depthWrite: false, fog: true,
    });
    rainLines = new T.LineSegments(g, m);
    rainLines.frustumCulled = false;
    rainLines.name = 'worldRain';
    rainLines.renderOrder = 6;
    rainPos = verts;
    C.world.add(rainLines);
  }

  function updateRain(fdt, S) {
    if (!rainLines || !rainPos || !C || !C.camera) return;
    var T = C.T;
    if (!T) return;
    rainLines.material.opacity = 0.42 * cur.rain;
    rainLines.visible = cur.rain > 0.02;
    if (!rainLines.visible) return;
    rainLines.position.copy(C.camera.position);
    var fall = (15 + 0.42 * (S.v || 0)) * fdt;
    var tilt = clamp(cur.wind * Math.sin(cur.dir) * 0.055, -1.5, 1.5);
    var N = rainSeed.length / 3;
    for (var i = 0; i < N; i++) {
      var j = i * 6, k = i * 3;
      var y = rainSeed[k + 1] - fall;
      var x = rainSeed[k];
      if (y < 0.25) {
        y += 38;
        x = (Math.random() - 0.5) * 88;
        rainSeed[k] = x;
        rainSeed[k + 2] = (Math.random() - 0.5) * 88;
      }
      rainSeed[k + 1] = y;
      var z = rainSeed[k + 2];
      rainPos[j] = x; rainPos[j + 1] = y; rainPos[j + 2] = z;
      rainPos[j + 3] = x + tilt; rainPos[j + 4] = y + 1.6; rainPos[j + 5] = z;
    }
    rainLines.geometry.attributes.position.needsUpdate = true;
  }

  /* Wheel spray: world-space short line segments emitted behind the rear
     axle, so the water stays on the road as the car drives away from it.
     Purely visual - it does not feed back into the physics (avoiding a
     second, frame-rate-dependent force). */
  function buildSpray(T) {
    if (!T || !C || !C.world || spray) return;
    var verts = new Float32Array(SPRAY_N * 6);
    sprayLife = new Float32Array(SPRAY_N);
    sprayVel = new Float32Array(SPRAY_N * 3);
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(verts, 3));
    var m = new T.LineBasicMaterial({
      color: 0xd8ecf8, transparent: true, opacity: 0,
      depthWrite: false, fog: true,
    });
    spray = new T.LineSegments(g, m);
    spray.frustumCulled = false;
    spray.name = 'worldSpray';
    spray.renderOrder = 6;
    sprayPos = verts;
    C.world.add(spray);
  }

  function updateSpray(fdt, S) {
    if (!spray || !sprayPos || !C || !C.carRoot) return;
    var intensity = cur.rain * clamp((S.v - 9) / 42, 0, 1);
    spray.material.opacity = 0.46 * intensity;
    spray.visible = intensity > 0.03;
    if (!spray.visible) return;

    /* carRoot.rotation.y is the same yaw convention as the road tangent.
       Local +Z is the nose, so the rear axle sits at local z = -1.32. */
    var p = C.carRoot.position;
    var yaw = C.carRoot.rotation.y;
    var sy = Math.sin(yaw), cy = Math.cos(yaw);
    var emit = Math.max(1, Math.round(1 + intensity * 3));
    for (var e = 0; e < emit; e++) {
      var idx = sprayCursor++ % SPRAY_N;
      var side = (idx % 2 ? 1 : -1) * 0.76;
      var lz = -1.32;
      var x = p.x + side * cy + lz * sy;
      var z = p.z - side * sy + lz * cy;
      var k = idx * 3;
      var back = (0.35 + intensity * 0.55) * S.v;
      sprayLife[idx] = 0.30 + Math.random() * 0.30;
      sprayVel[k] = -sy * back + (Math.random() - 0.5) * 3.2;
      sprayVel[k + 1] = 1.5 + Math.random() * 2.8 + intensity * 1.6;
      sprayVel[k + 2] = -cy * back + (Math.random() - 0.5) * 3.2;
      var j0 = idx * 6;
      sprayPos[j0] = x; sprayPos[j0 + 1] = 0.14; sprayPos[j0 + 2] = z;
      sprayPos[j0 + 3] = x; sprayPos[j0 + 4] = 0.20; sprayPos[j0 + 5] = z;
    }
    for (var i = 0; i < SPRAY_N; i++) {
      if (sprayLife[i] <= 0) continue;
      var j = i * 6, k2 = i * 3;
      sprayLife[i] -= fdt;
      sprayVel[k2 + 1] -= 11 * fdt;
      var vx = sprayVel[k2], vy = sprayVel[k2 + 1], vz = sprayVel[k2 + 2];
      var nx = sprayPos[j] + vx * fdt;
      var ny = sprayPos[j + 1] + vy * fdt;
      var nz = sprayPos[j + 2] + vz * fdt;
      if (ny < 0.03 || sprayLife[i] <= 0) {
        sprayLife[i] = 0;
        sprayPos[j] = sprayPos[j + 1] = sprayPos[j + 2] = 0;
        sprayPos[j + 3] = sprayPos[j + 4] = sprayPos[j + 5] = 0;
      } else {
        var len = 0.055 + 0.02 * intensity;
        sprayPos[j] = nx; sprayPos[j + 1] = ny; sprayPos[j + 2] = nz;
        sprayPos[j + 3] = nx + vx * len;
        sprayPos[j + 4] = ny + vy * len;
        sprayPos[j + 5] = nz + vz * len;
      }
    }
    spray.geometry.attributes.position.needsUpdate = true;
  }

  /* ------------------------------------------------------------------ HUD */
  /* No damage card to bind: cumulative damage was removed at the user's
     request. The weather chip is dispatched by track.js's bindUI(). */
  function bindHUD() { }

  function syncHUD() {
    if (H.chip) {
      var p = auto ? AUTO : findPreset(preset);
      H.chip.textContent = '天气 ' + p.label;
      H.chip.parentNode && H.chip.parentNode.classList.toggle('on', preset !== 'clear');
    }
    if (H.panel) H.panel.setAttribute('data-preset', auto ? 'auto' : preset);
  }

  var hudTick = 0;
  function updateHUD(fdt, S) {
    if (++hudTick % 4) return;
    var gripPct = Math.round(OUT.grip * 100);
    if (H.preset) {
      H.preset.textContent = auto ? 'DYNAMIC' : findPreset(preset).label.toUpperCase();
    }
    if (H.wind) {
      var dirName = OUT.windAlong > 1.2 ? '顺风' : (OUT.windAlong < -1.2 ? '逆风' : '—');
      H.wind.textContent = dirName + ' ' + Math.round(cur.wind) + ' m/s · 侧风 ' +
        Math.abs(OUT.windCross).toFixed(0);
    }
    if (H.rain) H.rain.textContent = Math.round(cur.rain * 100) + '% · ' +
      Math.round(cur.temp) + '°C';
    if (H.grip) H.grip.textContent = '路面抓地 ' + gripPct + '%';
    if (H.surface) H.surface.textContent = OUT.surface === 'asphalt' ? '柏油'
      : (OUT.surface === 'gravel' ? '砂石缓冲区' : '草地');
    /* LAB-WORLD v2: show the CURRENT attainable top speed from force
       balance, so the player can see it dropping in rain / headwind. */
    if (H.veq && S && isFinite(S.vEq)) {
      H.veq.textContent = '可达极速 ' + Math.round(S.vEq * 3.6) + ' km/h';
    }
  }

  /* ------------------------------------------------------------------ physics */
  /* One fixed physics step. Kept deterministic: no Math.random in here. */
  function tick(dt, S) {
    if (auto) advanceAuto(dt);
    /* First-order lag: 2.2 s for weather, so a chip press is never a step. */
    var k = 1 - Math.exp(-dt / 2.2);
    cur.rain += (target.rain - cur.rain) * k;
    cur.wind += (target.wind - cur.wind) * k;
    cur.fog += (target.fog - cur.fog) * k;
    cur.light += (target.light - cur.light) * k;
    cur.temp += (target.temp - cur.temp) * k;
    cur.dir += (target.dir - cur.dir) * k;
    gustT += dt;

    /* Pit repair: damage decays linearly over 2 s, never snaps back. */
    if (repairT > 0) {
      repairT = Math.max(0, repairT - dt);
      damage = Math.max(0, damage - dt / 2.0);
    }
    hitFlash = Math.max(0, hitFlash - dt * 2.6);

    /* Damped second-order suspension. Off-road and damaged cars lose damper
       authority (zeta drops) and gain roll resistance: exactly the "loose,
       draggy" feel after landing or clipping a kerb. */
    var vN = clamp(S.v / 70, 0, 1.8);
    var zeta = clamp(0.55 - 0.20 * S.off - 0.13 * damage, 0.16, 0.62);
    var omega = 11 + 3.2 * vN;
    var roadInput = S.off * (0.28 + 0.26 * Math.sin(S.dist * 1.7)) * vN;
    var input = roadInput + suspImpulse;
    suspImpulse *= Math.exp(-dt * 7);
    suspV += (-omega * omega * suspX - 2 * zeta * omega * suspV + omega * omega * input) * dt;
    suspX += suspV * dt;
    suspX = clamp(suspX, -0.9, 0.9);
    OUT.damp = zeta;
    OUT.susp = suspX;
  }

  /* Coefficients for this physics step. `roadY` is the track tangent angle. */
  function frame(S, roadY) {
    var d = 0;                 /* damage system disabled by user request */
    var wet = cur.rain;
    var vN = clamp(S.v / 88.9, 0, 1.3);

    /* --- wind: vector, not a scalar -------------------------------------- */
    var rel = cur.dir * Math.PI - roadY;
    var gust = 1 + 0.16 * Math.sin(gustT * 1.7) + 0.08 * Math.sin(gustT * 4.3 + 1.2);
    var windAlong = cur.wind * Math.cos(rel) * gust;
    var windCross = cur.wind * Math.sin(rel) * gust;
    var vAir = S.v - windAlong;             // effective airspeed (can be < 0)

    /* --- road surface ----------------------------------------------------
       S.off is the ALREADY-SMOOTHED 7.1 -> 9.3 m ramp in track.js. A hard
       S.lat threshold here re-created the invisible-wall step (a 22% grip
       cliff) and double-counted gripK. Stay continuous: gripK owns most of
       the grip loss, WX adds rolling resistance + a small extra delta. */
    var off = clamp(S.off || 0, 0, 1);
    var surface = off < 0.08 ? 'asphalt' : (off < 0.62 ? 'gravel' : 'grass');
    var surfGrip = 1 - 0.12 * smoothstep(off);
    var surfRoll = 1 + 1.30 * off;

    /* --- grip: wet / aquaplaning / temperature / damage / suspension ----- */
    /* FH5 reference: wet asphalt up to -30%. Standing water only matters at
       speed, so aquaplaning is a progressive extra loss above ~30 m/s. */
    var hydro = wet * smoothstep((S.v - 30) / 55) * 0.18;
    var tempK = 1 - 0.06 * clamp((28 - cur.temp) / 20, 0, 1);
    var downforce = 1 + 0.045 * vN * vN;    // aero load at high speed
    var grip = (1 - 0.30 * wet - hydro) * tempK * surfGrip *
      (1 - 0.20 * d) * downforce * (1 - 0.055 * Math.abs(suspX));

    /* --- longitudinal ---------------------------------------------------- */
    var power = (1 - 0.32 * d) * (1 - 0.10 * wet);   // wet traction loss
    var brake = (1 - 0.22 * wet - 0.5 * hydro) * (1 - 0.25 * d);
    /* Wind reaches top speed ONLY through dragA (effective airspeed). Adding
       windAlong here as well double-counted the same effect. */
    var top = 1 - 0.20 * d;
    var dragAdd = 0.34 * wet * vN + 0.95 * d + 0.00018 * windCross * Math.abs(windCross);

    /* --- side force & steering pull -------------------------------------- */
    /* 0.5*rho*Cside*A/m folded into one coefficient. The first term is the
       crosswind's own dynamic pressure; the second is the small extra yaw
       moment from the car's forward speed. A 20 m/s crosswind lands around
       0.8 m/s^2 (~0.08 g): noticeable, correctable, never a shove off track. */
    var latAcc = 0.0016 * windCross * Math.abs(windCross) +
      0.00012 * windCross * S.v;
    var pull = 0.105 * d * Math.sin(S.dist * 0.011);  // damaged car wanders

    OUT.grip = clamp(grip, 0.28, 1.15);
    OUT.power = clamp(power, 0.45, 1);
    OUT.brake = clamp(brake, 0.35, 1);
    OUT.top = clamp(top, 0.68, 1.06);
    OUT.dragAdd = dragAdd;
    OUT.roll = surfRoll * (1 + 0.85 * d);
    OUT.latAcc = latAcc;
    OUT.pull = pull;
    /* Wall friction is a SCRAPE, not a second impact: ~20%/s undamaged. */
    OUT.wallFric = 0.22 + 0.30 * d + 0.06 * (1 - wet);
    OUT.wet = wet;
    OUT.ambient = cur.temp;
    OUT.vAir = vAir;
    OUT.windAlong = windAlong;
    OUT.windCross = windCross;
    OUT.surface = surface;
    OUT.damage = d;
    OUT.rain = cur.rain;
    OUT.off = off;
    /* AUTO is a speed-following controller: it does NOT read dragA, so the
       headwind / wet-road / aero losses have to reach its TARGET speed.
       Without this, the default demo looked identical in every weather. */
    OUT.autoV = clamp(1 - 0.10 * wet - 0.08 * hydro -
      0.0015 * Math.max(0, -windAlong), 0.65, 1);
    return OUT;
  }

  /* Wall impact: momentum loss scales with normal impact speed, damage is
     cumulative (proportional to kinetic energy of the normal component), and
     the suspension takes a real impulse instead of a camera-only fake. */
  function onImpact(impact, S) {
    /* LAB-WORLD v2: cumulative mechanical damage was REMOVED at the user's
       request. A wall hit still sheds speed from its normal impulse, kicks
       the suspension and flashes the screen - it just no longer degrades
       the car permanently or changes its performance. */
    var e = clamp(impact / 22, 0, 1);
    var loss = 0.10 + 0.42 * e;
    S.v *= (1 - loss);
    suspImpulse += (impact >= 0 ? 1 : -1) * 0.55 * (0.4 + e);
    suspV += 0.9 * e;
    hitFlash = Math.max(hitFlash, 0.35 + 0.65 * e);
    lastHit = { speed: impact, loss: loss, damage: 0, impact: impact };
    return { loss: loss, mag: clamp(e, 0.25, 1), damage: 0 };
  }

  /* Kerb / landing shock: feeds the same damped suspension. */
  function bump(mag) { suspImpulse += clamp(mag, -1.2, 1.2); }

  /* Damage/repair was removed at the user's request; kept as a no-op so the
     existing hotkey and HUD bindings stay harmless. */
  function repair() { return false; }

  /* ------------------------------------------------------------------ render */
  function render(fdt, S) {
    if (!attached || !C) return;
    /* NOTE: no camera shake here. updateCamera() rewrites camera.position
       every frame from an absolute target, so a "subtract last frame's
       offset" scheme would drift. Impact shake already lives in
       updateCamera() via S.hitT / S.hitMag; here we only do the screen
       flash and the CSS damage vignette. */
    updateRain(fdt, S);
    updateSpray(fdt, S);
    applyAtmosphere();
    if (H.veil) {
      H.veil.style.opacity = (0.30 * cur.rain + 0.22 * (1 - cur.light)).toFixed(3);
    }
    if (H.flash) H.flash.style.opacity = (hitFlash * 0.55).toFixed(3);
    updateHUD(fdt, S);
  }

  function applyAtmosphere() {
    if (!C || !base || !C.scene) return;
    var dark = 1 - 0.48 * cur.rain - 0.22 * (1 - cur.light);
    if (C.scene.fog && base.fogColor) {
      C.scene.fog.far = base.fogFar * (0.38 + 0.62 * cur.fog);
      C.scene.fog.near = base.fogNear * (0.7 + 0.3 * cur.fog);
      C.scene.fog.color.copy(base.fogColor).multiplyScalar(clamp(dark, 0.42, 1));
    }
    if (C.scene.background && base.bg && C.scene.background.copy) {
      C.scene.background.copy(base.bg).multiplyScalar(clamp(dark + 0.08, 0.45, 1));
    }
    if (C.sun && base.sun !== null) C.sun.intensity = base.sun * clamp(cur.light, 0.42, 1);
    if (C.renderer && base.exposure !== null) {
      C.renderer.toneMappingExposure = base.exposure * clamp(1 - 0.16 * cur.rain, 0.8, 1);
    }
    if (C.MAT && C.MAT.road) {
      if (base.roadRough !== null) C.MAT.road.roughness = base.roadRough - 0.40 * cur.rain;
      if (base.roadColor && C.MAT.road.color) {
        C.MAT.road.color.copy(base.roadColor).multiplyScalar(clamp(1 - 0.34 * cur.rain, 0.6, 1));
      }
    }
    if (C.MAT && C.MAT.racing && base.raceOpacity !== null) {
      C.MAT.racing.opacity = base.raceOpacity * clamp(1 - 0.30 * cur.rain, 0.6, 1);
    }
    /* Wet weather switches the headlights up a notch. */
    if (C.carFX && C.carFX.children) {
      for (var i = 0; i < C.carFX.children.length; i++) {
        var o = C.carFX.children[i];
        if (o.isSpotLight && o.userData.baseIntensity === undefined) {
          o.userData.baseIntensity = o.intensity;
        }
        if (o.isSpotLight && o.userData.baseIntensity !== undefined) {
          o.intensity = o.userData.baseIntensity * (1 + 0.45 * cur.rain);
        }
      }
    }
  }

  /* ------------------------------------------------------------------ baseline */
  /* The 0-100 telemetry hook must reproduce the manufacturer's warm-tyre,
     dry-road, undamaged condition regardless of the weather the user picked. */
  function beginBaseline() {
    if (baseline) return;
    baseline = { preset: preset, auto: auto, damage: damage, repairT: repairT,
      cur: Object.assign({}, cur), target: Object.assign({}, target), autoT: autoT };
    auto = false; preset = 'clear';
    var p = PRESETS[0];
    target.rain = p.rain; target.wind = p.wind; target.fog = p.fog;
    target.light = p.light; target.temp = p.temp; target.dir = p.dir;
    for (var k in cur) if (Object.prototype.hasOwnProperty.call(cur, k)) cur[k] = target[k];
    damage = 0; repairT = 0; suspX = 0; suspV = 0; suspImpulse = 0;
    syncHUD();
  }

  function endBaseline() {
    if (!baseline) return;
    preset = baseline.preset; auto = baseline.auto; damage = baseline.damage;
    repairT = baseline.repairT; autoT = baseline.autoT;
    for (var k in cur) if (Object.prototype.hasOwnProperty.call(cur, k)) cur[k] = baseline.cur[k];
    for (var j in target) if (Object.prototype.hasOwnProperty.call(target, j)) target[j] = baseline.target[j];
    baseline = null;
    syncHUD();
  }

  function probe() {
    return {
      preset: preset, auto: auto, rain: cur.rain, wind: cur.wind,
      fog: cur.fog, light: cur.light, temp: cur.temp,
      damage: damage, repairT: repairT, suspX: suspX, damp: OUT.damp,
      surface: OUT.surface, off: OUT.off, autoV: OUT.autoV,
      grip: OUT.grip, power: OUT.power, brake: OUT.brake,
      top: OUT.top, dragAdd: OUT.dragAdd, latAcc: OUT.latAcc,
      vAir: OUT.vAir, windAlong: OUT.windAlong, windCross: OUT.windCross,
      lastHit: Object.assign({}, lastHit), rainLines: !!rainLines,
      spray: !!spray, attached: attached,
    };
  }

  function snapshot() {
    return { preset: preset, auto: auto, damage: damage, cur: Object.assign({}, cur) };
  }

  global.LABWORLD = {
    PRESETS: PRESETS,
    setPreset: setPreset, cycle: cycle, repair: repair, bump: bump,
    attach: attach, detach: detach, tick: tick, frame: frame,
    onImpact: onImpact, render: render,
    beginBaseline: beginBaseline, endBaseline: endBaseline,
    probe: probe, snapshot: snapshot, syncHUD: syncHUD,
    setDamage: function () { return 0; },   /* damage system disabled */
    getSusp: function () { return suspX; },
  };
})(window);
