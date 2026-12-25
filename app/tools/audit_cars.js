/* Visual audit: one on-track chase shot + one cockpit shot per car.
 * Standalone (own CDP port) so it can be re-run while iterating on models.
 * Run: node app/tools/audit_cars.js
 */
'use strict';

const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const APP = path.resolve(__dirname, '..');
const ROOT = path.resolve(APP, '..');
const RT = path.join(APP, '.runtime');
const OUT = path.join(RT, 'audit');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const PORT_FILE = path.join(RT, 'port.txt');
const CDP_PORT = 9334;
const CARS = ['ferrari', 'chiron', 'valkyrie', 'p1', 'jesko',
  'bolide', 'chiron_ss', 'laferrari', 'senna', 'revuelto',
  'tourbillon', 'valhalla', 'mc12', 'huayra_r'];
const ONLY = process.argv.slice(2);
const TARGETS = ONLY.length ? ONLY : CARS;
const LAYOUT = process.env.LAYOUT === 'speed' ? 'speed' : 'gp';
/* VIEWS=1: walkthrough of the teardown page from several camera angles.
   Essential when judging NEW geometry - a single 3/4 shot hides broken
   arches, floating lamps and inverted faces. */
const VIEWS = process.env.VIEWS === '1';
const PREFIX = LAYOUT === 'speed' ? 'speed-' : '';

const sleep = ms => new Promise(r => setTimeout(r, ms));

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
    this.ws = ws; this.id = 0; this.pending = new Map(); this.errors = [];
    ws.addEventListener('message', ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m.id && this.pending.has(m.id)) {
        this.pending.get(m.id)(m); this.pending.delete(m.id); return;
      }
      if (m.method === 'Runtime.exceptionThrown') {
        this.errors.push('exception: ' + (m.params.exceptionDetails.text || ''));
      }
    });
  }
  send(method, params) {
    const id = ++this.id;
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        resolve({ result: {}, error: 'timeout ' + method });
      }, 20000);
      this.pending.set(id, m => { clearTimeout(timer); resolve(m); });
      try { this.ws.send(JSON.stringify({ id, method, params: params || {} })); }
      catch (e) { clearTimeout(timer); this.pending.delete(id); resolve({ result: {} }); }
    });
  }
  async evaluate(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r.result && r.result.result && r.result.result.value;
  }
  async shot(file) {
    const r = await this.send('Page.captureScreenshot',
      { format: 'png', captureBeyondViewport: false });
    if (r.result && r.result.data) fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
  }
}

async function waitFor(fn, ms, label) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try { const v = await fn(); if (v) return v; } catch (e) { /* not ready */ }
    await sleep(200);
  }
  throw new Error('timeout: ' + label);
}

function cleanAuditProfiles() {
  for (const name of fs.readdirSync(RT)) {
    if (name.indexOf('audit-profile-') !== 0) continue;
    try {
      fs.rmSync(path.join(RT, name), { recursive: true, force: true });
    } catch (e) { /* Chrome may still hold a handle; next run will get it */ }
  }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(RT, { recursive: true });
  cleanAuditProfiles();
  const children = [];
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
  }, 8000, 'server');
  const base = 'http://127.0.0.1:' + port;
  console.log('[server] ' + base);

  const profile = path.join(RT, 'audit-profile-' + process.pid);
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + CDP_PORT,
    '--user-data-dir=' + profile, '--window-size=1520,940',
    '--no-sandbox', '--no-first-run', '--no-default-browser-check',
    '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--disable-background-networking', 'about:blank',
  ], { stdio: 'ignore', windowsHide: true });
  children.push(chrome);

  await waitFor(async () => {
    const r = await get('http://127.0.0.1:' + CDP_PORT + '/json/version');
    return r.status === 200 ? r.body : null;
  }, 12000, 'CDP');
  const list = JSON.parse((await get('http://127.0.0.1:' + CDP_PORT + '/json/list')).body);
  const page = list.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  const cdp = new CDP(ws);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');

  for (const id of TARGETS) {
    /* server.js self-exits after 150 s without a shell heartbeat */
    await get(base + '/api/ping');
    if (VIEWS) {
      const angles = [
        ['front34', 'az=0.85&el=1.25&dist=9.4'],
        ['side',    'az=1.57&el=1.42&dist=9.4'],
        ['rear',    'az=3.95&el=1.25&dist=9.4'],
        ['front',   'az=0.00&el=1.34&dist=9.2'],
        ['top',     'az=0.85&el=0.55&dist=10.6'],
        ['explode', 'az=0.85&el=1.25&dist=10.6&explode=100'],
      ];
      for (const [tag, q] of angles) {
        await get(base + '/api/ping');
        await cdp.send('Page.navigate', {
          url: base + '/ferrari-f458/index.html?still=1&car=' + id + '&' + q,
        });
        await sleep(4200);
        await cdp.shot(path.join(OUT, 'view-' + id + '-' + tag + '.png'));
      }
      console.log('[views] ' + id + ' errors=' + cdp.errors.length);
      continue;
    }
    await cdp.send('Page.navigate', {
      url: base + '/ferrari-f458/index.html?still=1&car=' + id +
        (LAYOUT === 'speed' ? '&layout=speed&telemetry=1' : ''),
    });
    await sleep(6500);
    cdp.errors.length = 0;
    await cdp.evaluate(`(function(){var b=document.querySelector('[data-mode="track"]');
      if(b)b.click();return !!b;})()`);
    await cdp.send('Page.bringToFront');
    await sleep(2000);
    /* Headless throttles rAF right after entering track mode: the first frame
       is just the clear colour. Drive the fixed-step physics for a while so
       the compositor renders the real sky/scene before the screenshot. */
    if (LAYOUT === 'speed') {
      await cdp.evaluate('window.__LAB_STEP && window.__LAB_STEP(1500)');
      await sleep(1600);
    }
    await cdp.shot(path.join(OUT, PREFIX + 'drive-' + id + '.png'));
    await cdp.evaluate(`(function(){var b=document.querySelector('[data-cam="4"]');
      if(b)b.click();return !!b;})()`);
    await sleep(1100);
    await cdp.shot(path.join(OUT, PREFIX + 'cockpit-' + id + '.png'));
    console.log('[shot] ' + id + ' errors=' + cdp.errors.length);
  }

  ws.close();
  for (const c of children) { try { c.kill(); } catch (e) { /* ignore */ } }
  await sleep(600);
  cleanAuditProfiles();
  console.log('audit shots: ' + OUT);
}

main().catch(e => {
  console.error('[AUDIT ERROR] ' + (e && e.stack ? e.stack : e));
  process.exit(1);
});
