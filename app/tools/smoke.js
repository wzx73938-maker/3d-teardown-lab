/* Self-contained smoke test: local server + headless Chrome + CDP.
 * Verifies every page boots, catches console/page errors and writes screenshots
 * into app/.runtime/smoke/ for visual inspection. Zero npm dependencies.
 * Run: node app/tools/smoke.js
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const APP = path.resolve(__dirname, '..');
const ROOT = path.resolve(APP, '..');
const RT = path.join(APP, '.runtime');
const OUT = path.join(RT, 'smoke');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT_FILE = path.join(RT, 'port.txt');
const CDP_PORT = 9333;

const sleep = ms => new Promise(r => setTimeout(r, ms));
let SMOKE_PROFILE = '';

function cleanStaleProfiles() {
  for (const name of fs.readdirSync(RT)) {
    if (name.indexOf('smoke-profile-') !== 0) continue;
    try { fs.rmSync(path.join(RT, name), { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }
}

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, r => {
      let b = '';
      r.on('data', c => b += c);
      r.on('end', () => resolve({ status: r.statusCode, body: b }));
    }).on('error', reject);
  });
}

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    ws.addEventListener('message', ev => {
      let m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && this.pending.has(m.id)) {
        this.pending.get(m.id)(m);
        this.pending.delete(m.id);
        return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        const d = m.params.exceptionDetails;
        this.errors.push('exception: ' + (d.exception && d.exception.description || d.text));
      } else if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') {
        this.errors.push('log: ' + m.params.entry.text +
          (m.params.entry.url ? ' @ ' + m.params.entry.url : ''));
      } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
        this.errors.push('console: ' + m.params.args.map(a => a.value || a.description || '').join(' '));
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        resolve({ result: {}, error: 'CDP timeout: ' + method });
      }, 15000);
      this.pending.set(id, m => { clearTimeout(timer); resolve(m); });
      try {
        this.ws.send(JSON.stringify({ id, method, params: params || {} }));
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve({ result: {}, error: 'CDP send failed: ' + e.message });
      }
    });
  }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result && r.result.result && r.result.result.value;
  }
  async shot(file) {
    const r = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    if (r.result && r.result.data) fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  }
}

async function waitFor(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { if (await fn()) return true; } catch (e) { /* not ready */ }
    await sleep(200);
  }
  throw new Error('timeout waiting for ' + label);
}

async function interactions(cdp, base, out) {
  let failed = 0;
  const nav = async (url, ms) => {
    await cdp.send('Page.navigate', { url: base + url });
    await sleep(ms);
    cdp.errors.length = 0;
  };
  const report = (name, ok, detail) => {
    if (!ok) failed++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + name + ' ' + detail);
  };

  // 1) EVERY car must actually build its geometry
  await nav('/ferrari-f458/index.html?still=1', 7000);
  const ALL_CARS = ['ferrari', 'chiron', 'valkyrie', 'p1', 'jesko',
    'bolide', 'chiron_ss', 'laferrari', 'senna', 'revuelto',
    'tourbillon', 'valhalla', 'mc12', 'huayra_r'];
  for (const id of ALL_CARS) {
    const clicked = await cdp.evaluate(
      `(function(){var b=document.querySelector('#carpick [data-car="${id}"]');` +
      `if(!b)return 'missing';b.click();return 'clicked';})()`);
    await sleep(3200);
    const title = await cdp.evaluate('document.title');
    const errs = cdp.errors.slice(0, 3);
    await cdp.shot(path.join(out, 'car-' + id + '.png'));
    report('car:' + id, clicked === 'clicked' && errs.length === 0,
      'title="' + title + '" errors=' + errs.length);
    errs.forEach(e => console.log('        ' + e.slice(0, 240)));
    cdp.errors.length = 0;
  }

  // 2) wheel is normalized and the actual radius eases toward the target
  const z0 = await cdp.evaluate('window.LAB && LAB.debugCam ? LAB.debugCam.tRadius : -1');
  await cdp.evaluate(`(function(){var c=document.getElementById('c');
    c.dispatchEvent(new WheelEvent('wheel',{deltaY:220,deltaMode:0,bubbles:true,cancelable:true}));
    return true;})()`);
  await sleep(60);
  const z1 = await cdp.evaluate('LAB.debugCam.tRadius');
  const r1 = await cdp.evaluate('LAB.debugCam.radius');
  await sleep(700);
  const r2 = await cdp.evaluate('LAB.debugCam.radius');
  report('wheel-damping',
    z0 > 0 && z1 > z0 && Math.abs(r1 - z1) > Math.abs(r2 - z1),
    'tRadius ' + Number(z0).toFixed(2) + '->' + Number(z1).toFixed(2) +
    ' radius ' + Number(r1).toFixed(2) + '->' + Number(r2).toFixed(2));

  // 3) track mode must boot cleanly with the de-jerk patches
  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  await sleep(3000);
  const b1 = Number(await cdp.evaluate('window.__LAB_BOOST || 0')) || 0;
  await sleep(3000);
  const b2 = Number(await cdp.evaluate('window.__LAB_BOOST || 0')) || 0;
  const boostMax = Math.max(b1, b2);
  const hudAccel = await cdp.evaluate("document.body.classList.contains('accel')");
  const trackErrs = cdp.errors.slice(0, 3);
  await cdp.shot(path.join(out, 'track.png'));
  report('track-mode', trackErrs.length === 0 && boostMax > 0.02,
    'errors=' + trackErrs.length + ' boostMax=' + boostMax.toFixed(3) +
    ' hudAccel=' + hudAccel);
  trackErrs.forEach(e => console.log('        ' + e.slice(0, 240)));
  cdp.errors.length = 0;

  // 3b) cockpit camera + an obvious "start driving" entry
  const camOk = await cdp.evaluate(`(function(){var b=document.querySelector('[data-cam="4"]');
    if(b)b.click();return !!b;})()`);
  await sleep(600);
  const cockpit = await cdp.evaluate("document.body.classList.contains('cockpit-view')");
  await cdp.shot(path.join(out, 'cockpit.png'));
  const startOk = await cdp.evaluate(`(function(){var b=document.querySelector('[data-act="startdrive"]');
    if(b)b.click();return !!b;})()`);
  await sleep(500);
  const mode = await cdp.evaluate(
    "(function(){var e=document.getElementById('tMode');return e?e.textContent:'';})()");
  report('cockpit+start-drive',
    camOk && cockpit && startOk && mode === 'MANUAL',
    'cam=' + camOk + ' cockpit=' + cockpit + ' start=' + startOk + ' mode=' + mode);
  cdp.errors.length = 0;

  // 3c) mouse steering was REMOVED: no probe, no chip, no readout element.
  const removed = await cdp.evaluate(`JSON.stringify({
    probe: typeof window.__LAB_MOUSE,
    chip: !!document.querySelector('[data-act="mousesteer"]'),
    hud: !!document.getElementById('mSteer'),
    layoutChip: !!document.querySelector('[data-act="layout"]'),
    tyreHud: !!document.getElementById('ttyre')
  })`);
  let rm = {};
  try { rm = JSON.parse(removed); } catch (e) { /* empty */ }
  report('mouse-removed',
    rm.probe === 'undefined' && !rm.chip && !rm.hud &&
    rm.layoutChip === true && rm.tyreHud === true,
    'probe=' + rm.probe + ' chip=' + rm.chip + ' oldHud=' + rm.hud +
    ' layoutChip=' + rm.layoutChip + ' tyreHud=' + rm.tyreHud);
  cdp.errors.length = 0;

  // 3d) visual fixes - cockpit view is active here, so the body must be hidden
  const visRaw = await cdp.evaluate('JSON.stringify(window.__LAB_TRACK())');
  let vs = {};
  try { vs = JSON.parse(visRaw); } catch (e) { /* empty */ }
  /* A static dome would be hundreds/thousands of metres from the camera on
     the 13 km oval; <50 m proves it is following. Sub-metre residual comes
     from intra-frame write order and is invisible on a 3400 m dome. */
  const visOk = vs.carVisible === true && vs.hiddenMeshes > 0 &&
    vs.skyGap >= 0 && vs.skyGap < 50 &&
    vs.refs >= 300 && vs.spin >= 0 && vs.spin < Math.PI * 2;
  report('visual-fixes', visOk,
    'cockpitMeshesHidden=' + vs.hiddenMeshes +
    ' headlightsKept=' + (vs.carVisible === true) +
    ' skyFollows=' + (vs.skyGap < 50) + '(gap=' + Number(vs.skyGap || 0).toFixed(3) + 'm)' +
    ' nearRefs=' + vs.refs + ' spin=' + Number(vs.spin || 0).toFixed(3));

  // 4) shell hot-switch: old frame pauses, new frame resumes (no white reload)
  // Drop the GPU-heavy track scene first so headless SwiftShader stays responsive.
  await cdp.send('Page.navigate', { url: 'about:blank' });
  await sleep(1200);
  await nav('/app/shell.html', 9000);
  await cdp.evaluate(`(function(){var t=window.top.document.querySelectorAll('.tab')[1];
    if(t)t.click();return !!t;})()`);
  await sleep(5000);
  const st = await cdp.evaluate(`(function(){
    var fs=window.top.document.querySelectorAll('iframe');
    return JSON.stringify({
      frames: fs.length,
      active: Array.from(fs).map(function(f){return f.contentWindow.__LAB_ACTIVE;}),
      titles: Array.from(fs).map(function(f){try{return f.contentWindow.document.title;}catch(e){return '?';}})
    });
  })()`);
  await cdp.shot(path.join(out, 'shell-switch.png'));
  let s = {};
  try { s = JSON.parse(st); } catch (e) { /* empty */ }
  const pausedOk = Array.isArray(s.active) && s.active[0] === false && s.active[1] === true;
  report('shell-hot-switch',
    s.frames === 2 && pausedOk && cdp.errors.length === 0,
    'frames=' + s.frames + ' active=' + JSON.stringify(s.active) +
    ' titles=' + JSON.stringify(s.titles));
  cdp.errors.slice(0, 3).forEach(e => console.log('        ' + e.slice(0, 240)));

  failed += await trackTelemetry(cdp, base);
  failed += await layoutAndTyre(cdp, base);
  failed += await worldPhysics(cdp, base, out);
  return failed;
}

/* Physical world layer: weather, aero, road surfaces, impact damage,
   suspension and the 0-100 baseline isolation. Everything runs on the
   FIXED-STEP path because headless Chrome throttles rAF to ~1 fps. */
async function worldPhysics(cdp, base, out) {
  let bad = 0;
  const wr = (name, ok, detail) => {
    if (!ok) bad++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + name + ' ' + detail);
  };
  const ev = async expr => {
    const r = await cdp.evaluate(expr);
    try { return JSON.parse(r); } catch (e) { return null; }
  };

  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?telemetry=1',
  });
  await sleep(7000);
  await cdp.send('Page.bringToFront');
  cdp.errors.length = 0;
  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  await sleep(2000);

  /* A) module attached, HUD present, and no HUD element overlaps another. */
  const boot = await ev(`JSON.stringify((function(){
    var p = window.__LAB_TRACK ? window.__LAB_TRACK().world : null;
    var ids = ['tworld','twx','wxVeq','wxVeil','wxFlash','tWeather'];
    var rects = {};
    ['tworld','ttyre','tdock','tgauge','tpanel'].forEach(function(id){
      var e = document.getElementById(id);
      if (e) { var r = e.getBoundingClientRect();
        rects[id] = [r.left, r.top, r.right, r.bottom]; }
    });
    function hit(a,b){ return a[0]<b[2] && b[0]<a[2] && a[1]<b[3] && b[1]<a[3]; }
    /* Only the NEW panel is this round's responsibility: the gauge/dock and
       panel/dock pairs already overlapped in the original layout and are
       deliberately left alone (changing them is a separate, risky change). */
    var keys = Object.keys(rects), clash = [];
    for (var i=0;i<keys.length;i++) for (var j=i+1;j<keys.length;j++)
      if ((keys[i]==='tworld' || keys[j]==='tworld') &&
          hit(rects[keys[i]], rects[keys[j]])) clash.push(keys[i]+'/'+keys[j]);
    var dk = document.getElementById('tdock');
    var dr = dk ? dk.getBoundingClientRect() : null;
    var dockFits = !dr || (dr.left >= -1 && dr.right <= innerWidth + 1);
    return { module: typeof window.LABWORLD, attached: p && p.attached,
      rain: p && p.rainLines, spray: p && p.spray,
      noDmgCard: !document.getElementById('tdmg'),
      hud: ids.map(function(id){ return !!document.getElementById(id); }),
      clash: clash, dockFits: dockFits, preset: p && p.preset };
  })())`);
  wr('world-boot',
    !!boot && boot.module === 'object' && boot.attached === true &&
    boot.rain === true && boot.spray === true && boot.hud.every(Boolean) &&
    boot.noDmgCard === true &&
    boot.clash.length === 0 && boot.dockFits === true,
    'module=' + (boot && boot.module) + ' attached=' + (boot && boot.attached) +
    ' rainMesh=' + (boot && boot.rain) + ' spray=' + (boot && boot.spray) +
    ' noDmgCard=' + (boot && boot.noDmgCard) +
    ' hud=' + (boot && boot.hud.join(',')) +
    ' hudClash=' + (boot && boot.clash.join(',')) +
    ' dockFits=' + (boot && boot.dockFits));

  /* H) warm-up must be a gradual HEAT process, not an instant 98 C jump.
        Run this first, while the tyre is still cold from a fresh boot. */
  const warm = await ev(`(function(){
    var T = window.__LAB_TRACK;
    var t0 = T().tyreT;
    document.getElementById('ttyre').click();
    var s = [];
    for (var i=0;i<600;i++) { window.__LAB_STEP(1); s.push(T().tyreT); }
    var mx = 0;
    for (var j=1;j<s.length;j++) mx = Math.max(mx, Math.abs(s[j]-s[j-1]));
    return JSON.stringify({ t0:t0, t1:T().tyreT, eff:T().tyreEff,
      maxStep:mx, warm:T().tyreWarm });
  })()`);
  wr('world-warmup-gradual',
    !!warm && warm.maxStep > 0 && warm.maxStep < 0.2 &&
    warm.t1 > warm.t0 + 20 && warm.t1 < 98 &&
    warm.eff < warm.t1 && warm.eff > warm.t0,
    'T=' + (warm && warm.t0.toFixed(1)) + '->' + (warm && warm.t1.toFixed(1)) +
    '°C effective=' + (warm && warm.eff.toFixed(1)) +
    ' maxStep/8ms=' + (warm && warm.maxStep.toFixed(4)));

  /* B) presets, gradual (step-free) transition, wet grip / braking, aero. */
  const wx = await ev(`(function(){
    var w = window.LABWORLD, S = {v:80, lat:0, dist:0};
    w.setPreset('clear', true);
    var c = w.frame(S, 0);
    var clear = { grip:c.grip, brake:c.brake, power:c.power, top:c.top,
      dragAdd:c.dragAdd, vAir:c.vAir, latAcc:c.latAcc };
    var seq = []; for (var i=0;i<5;i++) seq.push(w.cycle());
    w.setPreset('clear', true);
    w.setPreset('storm');                       /* deliberately NOT instant */
    var steps = [];
    for (var j=0;j<240;j++) { w.tick(1/120,{off:0,v:60,dist:0}); steps.push(w.probe().rain); }
    var mx = 0;
    for (var k=1;k<steps.length;k++) mx = Math.max(mx, Math.abs(steps[k]-steps[k-1]));
    /* frame() returns a REUSED object (no allocation at 120 Hz): copy every
       field before the next call overwrites it. */
    w.setPreset('storm', true); var fs = w.frame(S, 0);
    var st = { grip:fs.grip, brake:fs.brake, vAir:fs.vAir,
      windAlong:fs.windAlong, latAcc:fs.latAcc };
    w.setPreset('wind', true);  var fw = w.frame(S, 0);
    var wd = { grip:fw.grip, vAir:fw.vAir, windAlong:fw.windAlong,
      windCross:fw.windCross, latAcc:fw.latAcc };
    w.setPreset('clear', true);
    return JSON.stringify({ clear:clear, seq:seq,
      trans:{ maxStep:mx, first:steps[0], last:steps[steps.length-1] },
      storm:st, wind:wd });
  })()`);
  const wxOk = !!wx && wx.clear.vAir === 80 &&
    wx.seq.length === 5 && wx.seq.indexOf('auto') >= 0 &&
    wx.trans.maxStep > 0 && wx.trans.maxStep < 0.01 &&
    wx.trans.last > wx.trans.first + 0.4 &&
    wx.storm.grip < wx.clear.grip * 0.75 &&
    wx.storm.brake < wx.clear.brake * 0.82 &&
    wx.storm.vAir > 80 &&
    Math.abs(wx.wind.windCross) > 10 &&
    Math.abs(wx.wind.latAcc) > 0.1 &&
    Math.abs(wx.storm.latAcc) > 0.1;
  wr('world-weather', wxOk,
    'clearGrip=' + (wx && wx.clear.grip.toFixed(3)) +
    ' stormGrip=' + (wx && wx.storm.grip.toFixed(3)) +
    ' stormBrake=' + (wx && wx.storm.brake.toFixed(3)) +
    ' stormVAir=' + (wx && wx.storm.vAir.toFixed(1)) +
    ' windCross=' + (wx && wx.wind.windCross.toFixed(1)) +
    ' windLatAcc=' + (wx && wx.wind.latAcc.toFixed(3)) +
    ' maxRainStep=' + (wx && wx.trans.maxStep.toFixed(5)) +
    ' presets=' + (wx && wx.seq.join('/')));

  /* C) wall impulse stays; cumulative damage / repair is GONE by request. */
  const dmg = await ev(`(function(){
    var w = window.LABWORLD, S = {v:60, off:0, dist:0};
    w.setPreset('clear', true); w.setDamage(0);
    var b = w.frame(S, 0);
    var ok0 = { power:b.power, top:b.top, grip:b.grip, brake:b.brake,
      dragAdd:b.dragAdd, roll:b.roll };
    var car = { v:60 };
    var hit = w.onImpact(18, car);
    var afterHit = { v:car.v, damage:w.probe().damage, loss:hit.loss };
    w.setDamage(0.7);                       /* must be a NO-OP now */
    var d = w.frame(S, 0);
    var hurt = { power:d.power, top:d.top, grip:d.grip, brake:d.brake,
      dragAdd:d.dragAdd, roll:d.roll };
    var repair = w.repair();
    var card = !!document.getElementById('tdmg');
    for (var i=0;i<240;i++) w.tick(1/120,{off:0,v:60,dist:0});
    return JSON.stringify({ ok0:ok0, hit:afterHit, hurt:hurt,
      repair:repair, card:card, end:w.probe().damage });
  })()`);
  const samePerf = !!dmg && ['power', 'top', 'grip', 'brake', 'dragAdd', 'roll']
    .every(k => Math.abs(dmg.hurt[k] - dmg.ok0[k]) < 1e-6);
  const dmgOk = !!dmg && dmg.hit.loss > 0.3 && dmg.hit.v < 45 &&
    dmg.hit.damage === 0 && dmg.end === 0 &&
    dmg.repair === false && dmg.card === false && samePerf;
  wr('world-impact-no-damage', dmgOk,
    'loss=' + (dmg && dmg.hit.loss.toFixed(3)) +
    ' v=60->' + (dmg && dmg.hit.v.toFixed(1)) +
    ' damage=' + (dmg && dmg.hit.damage) +
    ' perfUnchanged=' + samePerf +
    ' repair=' + (dmg && dmg.repair) + ' dmgCard=' + (dmg && dmg.card));

  /* D) road surfaces and suspension damping (off-road must feel looser). */
  const surf = await ev(`(function(){
    var w = window.LABWORLD;
    w.setPreset('clear', true); w.setDamage(0);
    /* The solver feeds frame() the ALREADY-SMOOTHED S.off, not raw S.lat. */
    function snap(off){ var f = w.frame({v:60,off:off,dist:0},0);
      return { surface:f.surface, grip:f.grip, roll:f.roll }; }
    var a = snap(0), g = snap(0.5), gs = snap(1);
    w.tick(1/120,{off:0,v:60,dist:0}); var d0 = w.probe().damp;
    for (var i=0;i<60;i++) w.tick(1/120,{off:1,v:60,dist:0});
    var p = w.probe();
    return JSON.stringify({ asphalt:a, gravel:g, grass:gs,
      dampOn:d0, dampOff:p.damp, susp:p.suspX });
  })()`);
  const surfOk = !!surf && surf.asphalt.surface === 'asphalt' &&
    surf.gravel.surface === 'gravel' && surf.grass.surface === 'grass' &&
    surf.gravel.grip < surf.asphalt.grip && surf.grass.grip < surf.gravel.grip &&
    surf.grass.roll > surf.gravel.roll && surf.gravel.roll > surf.asphalt.roll &&
    surf.dampOff < surf.dampOn - 0.05 && Math.abs(surf.susp) > 0.001;
  wr('world-surface-suspension', surfOk,
    'surfaces=' + (surf && [surf.asphalt.surface, surf.gravel.surface, surf.grass.surface].join('/')) +
    ' grip=' + (surf && [surf.asphalt.grip, surf.gravel.grip, surf.grass.grip].map(function(x){return x.toFixed(2);}).join('/')) +
    ' roll=' + (surf && [surf.asphalt.roll, surf.gravel.roll, surf.grass.roll].map(function(x){return x.toFixed(2);}).join('/')) +
    ' damp=' + (surf && surf.dampOn.toFixed(3)) + '->' + (surf && surf.dampOff.toFixed(3)) +
    ' susp=' + (surf && surf.susp.toFixed(4)));

  /* E) manufacturer 0-100 must stay valid even in a storm, and the weather
        the user picked must be restored afterwards. */
  const launch = await ev(`(function(){
    window.LABWORLD.setPreset('storm', true);
    var r = window.__LAB_LAUNCH ? window.__LAB_LAUNCH() : null;
    var after = window.LABWORLD.probe().preset;
    window.LABWORLD.setPreset('clear', true);
    return JSON.stringify({ t:r && r.t, restored:after });
  })()`);
  wr('world-baseline-isolation',
    !!launch && Math.abs(launch.t - 3.4) < 0.15 && launch.restored === 'storm',
    'stormLaunch=' + (launch && Number(launch.t).toFixed(2)) + '/3.40s' +
    ' weatherRestored=' + (launch && launch.restored));

  /* F) one screenshot per weather for visual inspection. */
  for (const p of ['clear', 'rain', 'wind', 'storm']) {
    await cdp.evaluate(`(function(){window.LABWORLD.setPreset('${p}',true);return 1;})()`);
    await cdp.evaluate('(function(){if(window.__LAB_STEP)window.__LAB_STEP(480);return 1;})()');
    await sleep(1400);
    await cdp.shot(path.join(out, 'weather-' + p + '.png'));
  }

  /* G) INTEGRATION: drive the REAL updateDrive in AUTO mode on the speed
        bowl, where vProf is flat. All probes above call LABWORLD.frame()
        directly; this one proves the coefficients actually reach the solver
        (the P0 the independent review caught). */
  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?telemetry=1&layout=speed',
  });
  await sleep(7000);
  await cdp.send('Page.bringToFront');
  cdp.errors.length = 0;
  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  await sleep(1500);
  const integ = await ev(`(function(){
    var w = window.LABWORLD, T = window.__LAB_TRACK;
    var info0 = T();
    w.setPreset('clear', true); w.setDamage(0);
    window.__LAB_STEP(2400);            /* 20 s: let vT fully converge */
    var vc = T().v, wc = T().world, eqC = T().vEq;
    w.setPreset('storm', true);
    window.__LAB_STEP(2400);
    var vs = T().v, ws = T().world, eqS = T().vEq;
    w.setPreset('clear', true);
    return JSON.stringify({ layout:info0.layout, len:info0.len,
      clear:vc, storm:vs, clearVEq:eqC, stormVEq:eqS,
      clearAutoV:wc.autoV, stormAutoV:ws.autoV,
      clearBrake:wc.brake, stormBrake:ws.brake,
      stormGrip:ws.grip, stormDrag:ws.dragAdd });
  })()`);
  wr('world-integration',
    !!integ && integ.layout === 'speed' &&
    integ.storm < integ.clear - 0.8 &&
    integ.stormAutoV < integ.clearAutoV - 0.05 &&
    integ.stormVEq < integ.clearVEq - 3 &&
    integ.stormBrake < integ.clearBrake - 0.1 &&
    integ.stormDrag > 0.2,
    'layout=' + (integ && integ.layout) +
    ' vEq=' + (integ && integ.clearVEq.toFixed(1)) + '->' +
    (integ && integ.stormVEq.toFixed(1)) + 'm/s' +
    ' AUTO v=' + (integ && integ.clear.toFixed(1)) + '->' +
    (integ && integ.storm.toFixed(1)) + 'm/s' +
    ' autoV=' + (integ && integ.clearAutoV.toFixed(3)) + '->' +
    (integ && integ.stormAutoV.toFixed(3)) +
    ' brake=' + (integ && integ.clearBrake.toFixed(2)) + '->' +
    (integ && integ.stormBrake.toFixed(2)) +
    ' drag+' + (integ && integ.stormDrag.toFixed(2)));

  /* I) large-radius BANKED ring: geometry, banking and a COMPLETED lap. */
  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?telemetry=1&layout=oval',
  });
  await sleep(7000);
  await cdp.send('Page.bringToFront');
  cdp.errors.length = 0;
  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  await sleep(1500);
  const o0 = await ev('JSON.stringify(window.__LAB_TRACK())');
  await cdp.evaluate('(function(){if(window.__LAB_STEP)window.__LAB_STEP(16000);return 1;})()');
  const o1 = await ev('JSON.stringify(window.__LAB_TRACK())');
  await cdp.shot(path.join(out, 'oval-banked.png'));
  wr('oval-banked-ring',
    !!o0 && !!o1 && o0.layout === 'oval' &&
    o0.len > 9000 && o0.len < 10000 && o0.bankSlope > 0.1 &&
    o0.corners >= 1 && o1.lap > o0.lap,
    'layout=' + (o0 && o0.layout) + ' len=' + (o0 && o0.len.toFixed(0)) +
    'm R=' + (o0 && o0.ovalR) + 'm bank=' + (o0 && o0.bankDeg) + 'deg' +
    ' corners=' + (o0 && o0.corners) +
    ' lap=' + (o0 && o0.lap) + '->' + (o1 && o1.lap));

  /* J) the fastest car in the garage must actually reach its stated Vmax. */
  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?telemetry=1&layout=speed',
  });
  await sleep(7000);
  await cdp.send('Page.bringToFront');
  cdp.errors.length = 0;
  await cdp.evaluate(`(function(){
    var b=document.querySelector('[data-mode="track"]'); if(b)b.click();
    var c=document.querySelector('#carpick [data-car="tourbillon"]'); if(c)c.click();
    return !!c;
  })()`);
  await sleep(1500);
  const u9 = await ev(`(function(){
    window.__LAB_STEP(3600);
    var T = window.__LAB_TRACK();
    return JSON.stringify({ layout:T.layout, v:T.v, vEq:T.vEq,
      topMs:T.topMs, model:typeof window.CAR_MODEL_TOURBILLON });
  })()`);
  await cdp.shot(path.join(out, 'tourbillon-speed.png'));
  wr('tourbillon-vmax-run',
    !!u9 && u9.model === 'object' && u9.layout === 'speed' &&
    u9.v * 3.6 > 385 && u9.vEq * 3.6 > 430 &&
    u9.topMs * 3.6 > 440,
    'v=' + (u9 && (u9.v * 3.6).toFixed(0)) + 'km/h' +
    ' vEq=' + (u9 && (u9.vEq * 3.6).toFixed(0)) + 'km/h' +
    ' specTop=' + (u9 && (u9.topMs * 3.6).toFixed(0)) + 'km/h');

  const errs = cdp.errors.slice(0, 4);
  wr('world-errors', errs.length === 0, 'errors=' + errs.length);
  errs.forEach(e => console.log('        ' + e.slice(0, 240)));
  cdp.errors.length = 0;
  return bad;
}

/* Static wiring / scenery audit: geometry faults never throw, so they must
   be checked structurally (hills outside the oval, refs outside the asphalt,
   and every WORLD coefficient actually reaching the solver). */
function auditWorldWiring() {
  const track = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'track.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'index.html'), 'utf8');
  const world = fs.readFileSync(path.join(APP, 'world.js'), 'utf8');
  /* Check the coefficients are actually USED in expressions, not merely
     present as a token somewhere in the file (a string-only check let the
     AUTO-mode regression slip through the first review). */
  const need = ['WORLD.tick(dt, S)', 'WORLD.frame(S, roadY)', 'WORLD.onImpact',
    'WORLD.render(fdt, SIM)', 'WORLD.attach(', 'WORLD.detach()',
    '* WX.grip', '* WX.vAir * Math.abs(WX.vAir)', '* WX.brake',
    'WX.latAcc * dt', '* WX.roll',
    '(1 - WX.wallFric * dt)', '* WX.power', '+ WX.dragAdd',
    'S.wallLatch', 'PATH.halfW + 9.6', 'BAR_LAT[sgn]',
    'Math.min(profAt(S.s) * 0.995 * (1 - 0.34 * S.off), vEq)',
    'S.vEq = vEq', 'bankY(latA)', 'WP_OVAL', 'BANK_ROLL',
    'SIM.tyreWarm = 98', 'S.tyreCore',
    'WORLD.getSusp()', 'WORLD.beginBaseline()', 'WORLD.endBaseline()'];
  const missing = need.filter(k => track.indexOf(k) < 0);
  const oldHit = track.indexOf('S.v *= 0.86') >= 0;
  const bits = {
    script: html.indexOf('../app/world.js') >= 0,
    chip: html.indexOf('data-act="weather"') >= 0,
    hud: html.indexOf('id="tworld"') >= 0 && html.indexOf('id="wxVeq"') >= 0,
    noDamage: html.indexOf('id="tdmg"') < 0,
    oval: track.indexOf('LAYOUT_SUFFIX') >= 0 &&
      track.indexOf('OVAL_R = 1500') >= 0 &&
      track.indexOf('LAYOUT_SUFFIX;') >= 0,
    css: fs.readFileSync(path.join(APP, 'smooth.css'), 'utf8').indexOf('.tworld') >= 0,
    world: world.indexOf('global.LABWORLD') >= 0,
    spray: world.indexOf('worldSpray') >= 0,
    carRoot: track.indexOf('carRoot: carRoot') >= 0,
    hills: track.indexOf('PATH.hillScale') >= 0,
    /* Reflector posts must be OUTSIDE the guardrail and the old hw+5.0
       invisible-wall cap must be gone entirely. */
    postsOutsideRail: track.indexOf('const postLat = Math.min(bl + 0.55') >= 0 &&
      track.indexOf('half + 1.05') < 0,
    noInvisibleWall: track.indexOf('PATH.halfW + 5.0') < 0,
    autoWeather: track.indexOf('Math.min(profAt(S.s) * 0.995 * (1 - 0.34 * S.off), vEq)') >= 0 &&
      track.indexOf('SPEC.accMax * WX.power') >= 0,
  };
  const badBits = Object.keys(bits).filter(k => !bits[k]);
  const ok = missing.length === 0 && !oldHit && badBits.length === 0;
  console.log((ok ? '[PASS] ' : '[FAIL] ') + 'world-wiring' +
    ' coefficients=' + (need.length - missing.length) + '/' + need.length +
    ' oldCosmeticHit=' + oldHit + ' bits=' + JSON.stringify(bits));
  if (missing.length) console.log('        missing: ' + missing.join(', '));
  return ok ? 0 : 1;
}

/* The four real-GLB cars added 2026-11-10: each one must be wired into the
   car table + HTML, and its CARM bundle must have four wheel groups with the
   front axle on +Z (nose-forward) and dimensions matching the spec table. */
const NEW_CARS = [
  { id: 'tourbillon', key: 'CAR_MODEL_TOURBILLON', model: 'tourbillon.js',
    dims: [4.67, 2.03, 1.19], tol: 0.16 },
  { id: 'valhalla', key: 'CAR_MODEL_VALHALLA', model: 'valhalla.js',
    dims: [4.70, 2.00, 1.19], tol: 0.16 },
  { id: 'mc12', key: 'CAR_MODEL_MC12', model: 'mc12.js',
    dims: [5.14, 2.27, 1.20], tol: 0.16 },
  { id: 'huayra_r', key: 'CAR_MODEL_HUAYRA_R', model: 'huayra_r.js',
    dims: [4.83, 2.30, 1.22], tol: 0.16 },
];

function auditNewCars() {
  const app = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'app.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'index.html'), 'utf8');
  let bad = 0;
  for (const c of NEW_CARS) {
    const modelPath = path.join(ROOT, 'ferrari-f458', 'models', c.model);
    const chipCount = (html.match(new RegExp('data-car="' + c.id + '"', 'g')) || []).length;
    const bits = {
      car: new RegExp("id: '" + c.id + "', key: '" + c.key + "'").test(app),
      model: fs.existsSync(modelPath),
      script: html.indexOf('models/' + c.model) >= 0,
      chips: chipCount === 2,
    };
    let groups = {}, dims = null, frontZ = null;
    if (bits.model) {
      const text = fs.readFileSync(modelPath, 'utf8');
      const m = text.match(/b64: '([A-Za-z0-9+/=]+)'/);
      if (m) {
        const b = Buffer.from(m[1], 'base64');
        const metaLen = b.readUInt32LE(8);
        const meta = JSON.parse(b.slice(16, 16 + metaLen).toString('utf8'));
        dims = [meta.len, meta.wid, meta.hgt];
        let off = 16 + metaLen;
        for (const mesh of meta.mesh) {
          if (mesh.t.indexOf('wheel_') === 0) {
            groups[mesh.t] = (groups[mesh.t] || 0) + 1;
            if (mesh.t.indexOf('wheel_f') === 0) {
              const zs = [];
              for (let k = 0; k < mesh.v; k++) zs.push(b.readInt16LE(off + k * 6 + 4) / 5000);
              frontZ = (Math.min.apply(null, zs) + Math.max.apply(null, zs)) / 2;
            }
          }
          off += mesh.v * 6 + mesh.i * 2;
        }
      }
    }
    bits.wheels = Object.keys(groups).length === 4 &&
      ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'].every(k => groups[k] >= 1);
    bits.nose = frontZ !== null && frontZ > 0.6;
    bits.dims = !!dims && Math.abs(dims[0] - c.dims[0]) < c.tol &&
      Math.abs(dims[1] - c.dims[1]) < c.tol && Math.abs(dims[2] - c.dims[2]) < c.tol;
    const miss = Object.keys(bits).filter(k => !bits[k]);
    const ok = miss.length === 0;
    if (!ok) bad++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + 'car-' + c.id +
      ' dims=' + (dims ? dims.map(x => x.toFixed(2)).join('/') : '?') +
      ' frontZ=' + (frontZ === null ? '?' : frontZ.toFixed(2)) +
      ' chips=' + chipCount +
      (miss.length ? ' BAD=' + miss.join(',') : ''));
  }
  return bad;
}

/* Sample the physics telemetry and look for acceleration steps (the "jerk"). */
async function trackTelemetry(cdp, base) {
  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?telemetry=1',
  });
  await sleep(7000);
  await cdp.send('Page.bringToFront');
  cdp.errors.length = 0;
  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  await sleep(1500);
  // Headless Chrome throttles rAF to ~1 fps, so drive the FIXED-STEP physics
  // directly: 1200 steps = 10 s of simulation, independent of rendering.
  const stepped = await cdp.evaluate(
    '(function(){if(!window.__LAB_STEP)return false;window.__LAB_STEP(1200);return true;})()');
  const raw = await cdp.evaluate('JSON.stringify(window.__LAB_SERIES || [])');
  const s = raw ? JSON.parse(raw) : [];
  const diffs = [];
  for (let i = 1; i < s.length; i++) diffs.push(Math.abs(s[i] - s[i - 1]));
  diffs.sort((a, b) => a - b);
  const maxD = diffs.length ? diffs[diffs.length - 1] : 99;
  const p99 = diffs.length ? diffs[Math.floor(diffs.length * 0.99)] : 99;
  const tel = await cdp.evaluate('JSON.stringify(window.__LAB_TEL || {})');
  const last = tel ? JSON.parse(tel) : {};
  // Per-car 0-100: proves the derived dynamics match published figures.
  const NOMINAL = { ferrari: 3.4, chiron: 2.4, laferrari: 2.9,
    senna: 2.8, revuelto: 2.5, tourbillon: 2.0, valhalla: 2.5,
    mc12: 3.8, huayra_r: 2.7 };
  const launches = [];
  let launchBad = 0;
  for (const id of Object.keys(NOMINAL)) {
    await cdp.evaluate(`(function(){var b=document.querySelector('#carpick [data-car="${id}"]');
      if(b)b.click();return !!b;})()`);
    await sleep(350);
    const r = await cdp.evaluate(
      'JSON.stringify(window.__LAB_LAUNCH ? window.__LAB_LAUNCH() : null)');
    const o = r ? JSON.parse(r) : null;
    const t = o ? o.t : 99;
    if (!o || Math.abs(t - NOMINAL[id]) > 0.8) launchBad++;
    launches.push(id + ' ' + t.toFixed(2) + '/' + NOMINAL[id] + 's');
  }
  console.log('        launch ' + launches.join(' | '));
  const ok = stepped && s.length > 500 && maxD < 1.5 && p99 < 0.30 &&
    launchBad === 0 && cdp.errors.length === 0;
  console.log((ok ? '[PASS] ' : '[FAIL] ') + 'track-telemetry stepped=' + stepped + ' steps=' + s.length +
    ' dLongG(max/p99)=' + maxD.toFixed(3) + '/' + p99.toFixed(3) +
    ' v=' + Number(last.v || 0).toFixed(1) +
    ' boost=' + Number(last.boost || 0).toFixed(2) +
    ' launchBad=' + launchBad + ' errors=' + cdp.errors.length);
  cdp.errors.slice(0, 3).forEach(e => console.log('        ' + e.slice(0, 200)));
  return ok ? 0 : 1;
}

/* Static audit: every model MUST contain all four wheel groups. A missing
   group means buildWheelsGLB() returns an empty group and the car renders
   without tyres - exactly the regression this guards against. */
function auditModels() {
  const dir = path.join(ROOT, 'ferrari-f458', 'models');
  const names = ['ferrari458', 'chiron', 'valkyrie', 'p1', 'jesko',
    'bolide', 'chiron_ss', 'laferrari', 'senna', 'revuelto',
    'tourbillon', 'valhalla', 'mc12', 'huayra_r'];
  let bad = 0;
  for (const n of names) {
    const file = path.join(dir, n + '.js');
    if (!fs.existsSync(file)) {
      console.log('[FAIL] wheels:' + n + ' model file missing');
      bad++;
      continue;
    }
    const text = fs.readFileSync(file, 'utf8');
    const m = text.match(/b64: '([A-Za-z0-9+/=]+)'/);
    if (!m) {
      console.log('[FAIL] wheels:' + n + ' no CARM payload');
      bad++;
      continue;
    }
    const b = Buffer.from(m[1], 'base64');
    const metaLen = b.readUInt32LE(8);
    const meta = JSON.parse(b.slice(16, 16 + metaLen).toString('utf8'));
    const count = {};
    for (const x of meta.mesh) count[x.t] = (count[x.t] || 0) + 1;
    const need = ['wheel_fl', 'wheel_fr', 'wheel_rl', 'wheel_rr'];
    const missing = need.filter(k => !count[k]);
    if (missing.length) bad++;
    console.log((missing.length ? '[FAIL] ' : '[PASS] ') + 'wheels:' + n +
      ' meshes=' + meta.mesh.length + ' groups=' +
      need.map(k => k.slice(6) + ':' + (count[k] || 0)).join(',') +
      (missing.length ? ' MISSING=' + missing.join(',') : ''));
  }
  return bad;
}

/* Guard against PS being written into the kW field again. */
function auditPower() {
  const text = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'app.js'), 'utf8');
  const vals = Array.from(text.matchAll(/\bpower:\s*(\d+(?:\.\d+)?)/g))
    .map(m => Number(m[1]));
  /* Yangwang U9X is 2 220 kW (4 x 555 kW) - a real published figure, so the
     upper bound must admit it. The check still catches PS-as-kW mistakes. */
  const bad = vals.filter(v => v > 2500 || v < 200);
  console.log((bad.length ? '[FAIL] ' : '[PASS] ') + 'power-units count=' +
    vals.length + ' range=' + Math.min.apply(null, vals) + '..' +
    Math.max.apply(null, vals) + (bad.length ? ' BAD=' + bad.join(',') : ''));
  return bad.length ? 1 : 0;
}

/* A GLB authored nose-towards -Z renders as a car driving backwards.
   The cabin / wing (topmost vertices) sits behind the front axle, so its
   average z must be negative when +Z is the nose. Axis auto-detection only
   checks W/H and cannot catch a 180-degree nose flip. */
function auditOrientation() {
  const dir = path.join(ROOT, 'ferrari-f458', 'models');
  const names = ['bolide', 'chiron', 'chiron_ss', 'jesko', 'laferrari',
    'p1', 'revuelto', 'senna', 'valkyrie',
    'tourbillon', 'valhalla', 'mc12', 'huayra_r'];
  let bad = 0;
  for (const n of names) {
    const text = fs.readFileSync(path.join(dir, n + '.js'), 'utf8');
    const m = text.match(/b64: '([A-Za-z0-9+/=]+)'/);
    if (!m) { console.log('[FAIL] nose:' + n + ' no CARM payload'); bad++; continue; }
    const b = Buffer.from(m[1], 'base64');
    const metaLen = b.readUInt32LE(8);
    const meta = JSON.parse(b.slice(16, 16 + metaLen).toString('utf8'));
    let off = 16 + metaLen, maxY = -1e9, hiZ = 0, hiN = 0;
    const ys = [], zs = [];
    for (const mesh of meta.mesh) {
      const v = mesh.v, i = mesh.i;
      for (let k = 0; k < v; k++) {
        const p = off + k * 6;
        const y = b.readInt16LE(p + 2) / 5000;
        const z = b.readInt16LE(p + 4) / 5000;
        ys.push(y); zs.push(z);
        if (y > maxY) maxY = y;
      }
      off += v * 6 + i * 2;
    }
    for (let k = 0; k < ys.length; k++) {
      if (ys[k] > 0.72 * maxY) { hiZ += zs[k]; hiN++; }
    }
    const avg = hiN ? hiZ / hiN : 0;
    const ok = avg < -0.05;
    if (!ok) bad++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + 'nose:' + n +
      ' cabinZ=' + avg.toFixed(2) + (ok ? ' (+Z is nose)' : ' REVERSED'));
  }
  return bad;
}

async function layoutAndTyre(cdp, base) {
  let failed = 0;
  const report2 = (name, ok, detail) => {
    if (!ok) failed++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + name + ' ' + detail);
  };
  await cdp.send('Page.navigate', {
    url: base + '/ferrari-f458/index.html?layout=speed&telemetry=1'
  });
  await sleep(8000);
  cdp.errors.length = 0;
  const raw = await cdp.evaluate('JSON.stringify(window.__LAB_TRACK())');
  let info = {};
  try { info = JSON.parse(raw); } catch (e) { /* empty */ }
  /* LAB-V3: derive the expected lap length from the track source instead of
     hard-coding a number, so lengthening the straight never needs an edit.
     Speed bowl = two straights + two half-circles of radius SPEED_R. */
  const trackSrc = fs.readFileSync(path.join(ROOT, 'ferrari-f458', 'track.js'), 'utf8');
  const sp = trackSrc.match(/const SPEED_STRAIGHT\s*=\s*(\d+)\s*,\s*SPEED_R\s*=\s*(\d+)/);
  const expStraight = sp ? Number(sp[1]) : 0;
  const expR = sp ? Number(sp[2]) : 0;
  const expLen = expStraight > 0 ? 2 * expStraight + 2 * Math.PI * expR : 0;
  /* Innermost hill ring = 1520 * hillScale; it must clear H + R + margin,
     otherwise the car drives THROUGH the mountain silhouette again. */
  const expReach = expStraight / 2 + expR;
  report2('speed-layout',
    info.layout === 'speed' && expLen > 12000 &&
    Math.abs(info.len - expLen) < expLen * 0.02 &&
    info.corners >= 2 && info.deco > 1.5 && info.hillScale > 2 &&
    info.hillScale * 1520 > expReach + 800,
    'layout=' + info.layout + ' len=' + Number(info.len || 0).toFixed(0) +
    'm expected=' + expLen.toFixed(0) + 'm corners=' + info.corners +
    ' deco=' + info.deco + ' hillScale=' + Number(info.hillScale || 0).toFixed(2) +
    ' ringInner=' + (Number(info.hillScale || 0) * 1520).toFixed(0) +
    'm reach=' + expReach.toFixed(0) + 'm');

  /* ===== QA-INDEPENDENT v1 (added by QA; NOT derived from track.js source) =====
     The speed-layout assertion above parses SPEED_STRAIGHT out of track.js and
     compares PATH.len against 2*S+2*pi*R. Corrupting S back to 4000 shrinks
     the "expected" value with it, so the test still PASSES on the bug. These
     checks use hard-coded physical constants and runtime geometry only. */
  const QA_LAP = 2 * 8000 + 2 * Math.PI * 800;          /* 21026.5 m */
  const QA_REACH = 8000 / 2 + 800;                       /* 4800 m */
  const qaVerdict = function (o) {
    const bad = [];
    if (!(o.len >= 20500 && o.len <= 21500)) bad.push('len outside 20500..21500');
    if (Math.abs(o.len - QA_LAP) > 80) bad.push('len != physics lap 21026.5');
    if (!(o.straight >= 7000)) bad.push('straight < 7000 m');
    if (!(o.ridgeInner > QA_REACH + 800)) bad.push('innermost ridge <= REACH+800');
    if (!(o.hillScale > 4.10 && o.hillScale < 4.20)) bad.push('hillScale != 4.1447');
    return bad;
  };
  const qaGeoRaw = await cdp.evaluate(`(function(){
    var P = window.TRACK && window.TRACK.path; if (!P) return null;
    var pts = P.pts, minZ = Infinity, maxAbsX = 0, i, p;
    for (i = 0; i < pts.length; i++) { p = pts[i];
      if (p.z < minZ) minZ = p.z;
      if (Math.abs(p.x) > maxAbsX) maxAbsX = Math.abs(p.x); }
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < pts.length; i++) { p = pts[i];
      if (Math.abs(p.z - minZ) < 25) { if (p.x < lo) lo = p.x; if (p.x > hi) hi = p.x; } }
    return JSON.stringify({ n: P.N, len: P.len, hillScale: P.hillScale,
      straightSpan: hi - lo, maxAbsX: maxAbsX, spacing: P.len / P.N });
  })()`);
  let qaG = {};
  try { qaG = JSON.parse(qaGeoRaw); } catch (e) { /* empty */ }
  const qaStraight = qaG.straightSpan > 0
    ? qaG.straightSpan : (info.len - 2 * Math.PI * 800) / 2;
  const qaBad = qaVerdict({ len: info.len, straight: qaStraight,
    ridgeInner: Number(info.hillScale || 0) * 1520,
    hillScale: Number(info.hillScale || 0) });
  report2('qa-speed-independent', qaBad.length === 0 && qaG.n > 0,
    'len=' + Number(info.len).toFixed(1) + 'm/21026.5' +
    ' straight=' + qaStraight.toFixed(0) + 'm(floor 7000)' +
    ' ridgeInner=' + (Number(info.hillScale || 0) * 1520).toFixed(0) +
    'm(>' + (QA_REACH + 800) + ')' +
    ' hillScale=' + Number(info.hillScale || 0).toFixed(4) +
    ' maxAbsX=' + Number(qaG.maxAbsX || 0).toFixed(0) +
    'm spacing=' + Number(qaG.spacing || 0).toFixed(2) +
    'm bad=' + (qaBad.join('|') || 'none'));
  /* Sensitivity proof: a 4 km regression must be REJECTED by the same check. */
  const qaOldBad = qaVerdict({ len: 2 * 4000 + 2 * Math.PI * 800,
    straight: 4000, ridgeInner: 3.0 * 1520, hillScale: 3.0 });
  report2('qa-assert-sensitivity', qaOldBad.length > 0,
    '4km counter-example rejected with ' + qaOldBad.length +
    ' reasons: ' + qaOldBad.join('|'));

  await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
    if(b)b.click();return !!b;})()`);
  /* Headless throttles rAF to ~1 fps right after entering track mode, so this
     first shot can still show the plain clear colour instead of the sky.
     tyre-hud.png (captured after the fixed-step run) is the representative
     frame of the layout; this one is kept for geometry/regression evidence. */
  await cdp.send('Page.bringToFront');
  await sleep(4000);
  await cdp.shot(path.join(OUT, 'speed-bowl.png'));
  const bootErrs = cdp.errors.slice(0, 3);
  report2('speed-layout-render', bootErrs.length === 0, 'errors=' + bootErrs.length);
  bootErrs.forEach(e => console.log('        ' + e.slice(0, 240)));
  cdp.errors.length = 0;

  const tyreRaw = await cdp.evaluate(`(function(){
    var t0 = window.__LAB_TRACK().tyreT, g0 = window.__LAB_TRACK().tyreGrip;
    /* AUTO along the racing line: no steering input, so the car stays on the
       4 km straight and the thermal curve is a clean high-speed run. */
    window.__LAB_STEP(2400);
    var mid = window.__LAB_TRACK();
    window.__LAB_STEP(3600);
    var hot = window.__LAB_TRACK();
    /* keyboard A/D is the only steering input again */
    window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyA',bubbles:true}));
    window.__LAB_STEP(60);
    var kb = window.__LAB_TRACK().steerF;
    window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyA',bubbles:true}));
    window.__LAB_STEP(180);
    var before = window.__LAB_TRACK().steerF;
    document.getElementById('c').dispatchEvent(new PointerEvent('pointermove',
      {clientX: innerWidth*0.9, clientY: innerHeight*0.45,
       bubbles:true, pointerType:'mouse'}));
    window.__LAB_STEP(30);
    var after = window.__LAB_TRACK().steerF;
    var warm = window.__LAB_WARM();
    return JSON.stringify({t0:t0,g0:g0,mid:mid,hot:hot,kb:kb,
      before:before,after:after,warm:warm,
      hud:(document.getElementById('tyVal')||{}).textContent,
      state:(document.getElementById('tyState')||{}).textContent});
  })()`);
  let ty = {};
  try { ty = JSON.parse(tyreRaw); } catch (e) { /* empty */ }
  const tyreErrs = cdp.errors.slice(0, 3);
  const warmed = ty.t0 > 20 && ty.t0 < 40 && ty.mid && ty.mid.tyreT > ty.t0 + 20;
  /* LAB-TYRE v2: grip now follows a TWO-MASS effective temperature, so it
     lags the tread reading. Accept a slightly lower final value but require
     the lag to be visible (tyreEff < tyreT). */
  const inWindow = ty.mid && ty.mid.tyreGrip > ty.g0 + 0.015 &&
    ty.hot && ty.hot.tyreT > 88 && ty.hot.tyreGrip > 0.985 &&
    ty.hot.tyreEff <= ty.hot.tyreT + 0.01;
  const rising = ty.hot && ty.mid && ty.hot.tyreT > ty.mid.tyreT + 10;
  const topOk = ty.hot && ty.hot.v > info.topMs * 0.85;
  report2('tyre-thermal',
    warmed && inWindow && rising && topOk && ty.warm === 98 && ty.kb > 0.2 &&
    Math.abs(ty.after - ty.before) < 0.02 && tyreErrs.length === 0,
    'T=' + Number(ty.t0).toFixed(1) + 'C -> ' +
    (ty.mid ? ty.mid.tyreT.toFixed(1) : '?') + 'C -> ' +
    (ty.hot ? ty.hot.tyreT.toFixed(1) : '?') + 'C' +
    ' grip=' + Number(ty.g0).toFixed(3) + '->' +
    (ty.mid ? ty.mid.tyreGrip.toFixed(3) : '?') +
    ' v=' + (ty.hot ? ty.hot.v.toFixed(1) : '?') + '/' +
    Number(info.topMs || 0).toFixed(1) + 'm/s' +
    ' keyboard=' + Number(ty.kb || 0).toFixed(2) +
    ' pointerDelta=' + Number(ty.after - ty.before || 0).toFixed(4) +
    ' warmBtn=' + ty.warm + ' hud=' + ty.hud + ' state=' + ty.state +
    ' errors=' + tyreErrs.length);
  tyreErrs.forEach(e => console.log('        ' + e.slice(0, 240)));
  await cdp.shot(path.join(OUT, 'tyre-hud.png'));
  return failed;
}

/* QA-INDEPENDENT v1: GP / oval lap lengths are hard-coded from the design,
   never parsed from track.js. Guards against collateral damage to the other
   two layouts when the speed straight was lengthened. */
async function auditLayoutIndependent(cdp, base) {
  let failed = 0;
  const r2 = (name, ok, detail) => {
    if (!ok) failed++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + name + ' ' + detail);
  };
  for (const spec of [['gp', 5800, 6080], ['oval', 9250, 9600]]) {
    const layout = spec[0], lo = spec[1], hi = spec[2];
    await cdp.send('Page.navigate', {
      url: base + '/ferrari-f458/index.html?telemetry=1&layout=' + layout,
    });
    cdp.errors.length = 0;
    await sleep(6500);
    const raw = await cdp.evaluate('JSON.stringify(window.__LAB_TRACK())');
    let t = {};
    try { t = JSON.parse(raw); } catch (e) { /* empty */ }
    r2('qa-' + layout + '-len-independent',
      t.layout === layout && t.len > lo && t.len < hi && cdp.errors.length === 0,
      'layout=' + t.layout + ' len=' + Number(t.len || 0).toFixed(0) +
      'm hardWindow=[' + lo + ',' + hi + '] errors=' + cdp.errors.length);
    cdp.errors.slice(0, 2).forEach(e => console.log('        ' + e.slice(0, 200)));
  }
  return failed;
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  cleanStaleProfiles();
  const children = [];

  // 1) local server
  const server = spawn(process.execPath, [path.join(APP, 'server.js')], {
    cwd: ROOT, stdio: 'ignore', windowsHide: true,
  });
  children.push(server);
  let port = '';
  await waitFor(async () => {
    if (!fs.existsSync(PORT_FILE)) return false;
    port = fs.readFileSync(PORT_FILE, 'utf8').trim();
    const r = await get('http://127.0.0.1:' + port + '/api/health');
    return r.status === 200 && r.body.indexOf('3d-teardown-lab') >= 0;
  }, 8000, 'local server');
  console.log('[server] http://127.0.0.1:' + port);
  /* The server self-exits after 150 s without a ping. The car-by-car audit
     now covers 11 cars and runs longer than that, so keep it alive from the
     Node side (a page-level ping would die on every Page.navigate). */
  const heartbeat = setInterval(() => {
    get('http://127.0.0.1:' + port + '/api/ping').catch(() => {});
  }, 20000);
  if (heartbeat.unref) heartbeat.unref();

  // 2) headless Chrome with software WebGL
  const profile = path.join(RT, 'smoke-profile-' + process.pid);
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--remote-debugging-port=' + CDP_PORT,
    '--user-data-dir=' + profile,
    '--window-size=1520,940',
    '--no-sandbox', '--no-first-run', '--no-default-browser-check',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-networking', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  children.push(chrome);

  const ver = await waitFor(async () => {
    const r = await get('http://127.0.0.1:' + CDP_PORT + '/json/version');
    return r.status === 200 ? r.body : null;
  }, 12000, 'Chrome DevTools');
  const list = JSON.parse((await get('http://127.0.0.1:' + CDP_PORT + '/json/list')).body);
  const page = list.find(t => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new CDP(ws);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');

  const pages = [
    { name: 'ferrari', url: '/ferrari-f458/index.html?still=1&az=0.9&el=1.25&dist=10', wait: 7000 },
    { name: 'maybach', url: '/maybach-s680/index.html?still=1', wait: 6500 },
    { name: 'drone', url: '/drone-qx450/index.html?still=1', wait: 4500 },
    { name: 'shell', url: '/app/shell.html', wait: 9000 },
  ];

  const innerProbe = `(function(){
      var c = document.getElementById('c');
      return JSON.stringify({
        lab: typeof window.LAB !== 'undefined',
        stepCamera: typeof (window.LAB && window.LAB.stepCamera),
        canvas: c ? (c.width + 'x' + c.height) : 'none',
        carChips: document.querySelectorAll('#carpick [data-car]').length,
        bolide: typeof window.CAR_MODEL_BOLIDE,
        ss: typeof window.CAR_MODEL_CHIRON_SS,
        loaderDone: !document.getElementById('loader') ||
                    document.getElementById('loader').classList.contains('done') ||
                    getComputedStyle(document.getElementById('loader')).visibility === 'hidden'
      });
    })()`;
  const shellProbe = `(function(){
      var f = document.querySelector('iframe');
      var w = f && f.contentWindow;
      var c = w && w.document && w.document.getElementById('c');
      return JSON.stringify({
        lab: !!(w && w.LAB),
        stepCamera: typeof (w && w.LAB && w.LAB.stepCamera),
        tabs: document.querySelectorAll('.tab').length,
        frames: document.querySelectorAll('iframe').length,
        canvas: c ? (c.width + 'x' + c.height) : 'none',
        carChips: 0, bolide: '', ss: '', loaderDone: true
      });
    })()`;

  let failed = 0;
  for (const p of pages) {
    const isShell = p.name === 'shell';
    cdp.errors.length = 0;
    await cdp.send('Page.navigate', { url: 'http://127.0.0.1:' + port + p.url });
    await sleep(p.wait);
    const probe = await cdp.evaluate(isShell ? shellProbe : innerProbe);
    await cdp.shot(path.join(OUT, p.name + '.png'));
    const info = probe ? JSON.parse(probe) : {};
    const errs = cdp.errors.slice(0, 4);
    const ok = (isShell
      ? (info.tabs === 3 && info.frames >= 1 && info.lab && info.stepCamera === 'function')
      : (info.lab && info.stepCamera === 'function' && info.canvas !== 'none'))
      && errs.length === 0;
    if (!ok) failed++;
    console.log((ok ? '[PASS] ' : '[FAIL] ') + p.name +
      ' lab=' + info.lab + ' stepCamera=' + info.stepCamera +
      ' canvas=' + info.canvas + ' tabs=' + info.tabs + ' frames=' + info.frames +
      ' chips=' + info.carChips + ' bolide=' + info.bolide + ' ss=' + info.ss +
      ' loaderDone=' + info.loaderDone);
    if (errs.length) errs.forEach(e => console.log('        ' + e.slice(0, 260)));
  }

  failed += await interactions(cdp, 'http://127.0.0.1:' + port, OUT);
  failed += await auditLayoutIndependent(cdp, 'http://127.0.0.1:' + port);
  failed += auditModels();
  failed += auditPower();
  failed += auditOrientation();
  failed += auditWorldWiring();
  failed += auditNewCars();

  clearInterval(heartbeat);
  ws.close();
  for (const c of children) { try { c.kill(); } catch (e) { /* ignore */ } }
  await sleep(400);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  console.log('\nscreenshots: ' + OUT);
  console.log(failed ? 'RESULT: ' + failed + ' page(s) failed' : 'RESULT: all pages passed');
  process.exit(failed ? 1 : 0);
}

main().catch(e => {
  console.error('[SMOKE ERROR] ' + (e && e.stack ? e.stack : e));
  try { cleanStaleProfiles(); } catch (x) { /* ignore */ }
  process.exit(1);
});
