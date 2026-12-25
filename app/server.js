/* 3D Teardown Lab - local static server (zero dependencies)
 * Bound to 127.0.0.1 only. Serves the project root, provides health/ping/shutdown.
 * Exits automatically after IDLE_MS without a heartbeat from the shell.
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const APP_ID = '3d-teardown-lab';
const ROOT = path.resolve(__dirname, '..');
const RUNTIME = path.join(__dirname, '.runtime');
const LOG_FILE = path.join(RUNTIME, 'server.log');
const PORT_FILE = path.join(RUNTIME, 'port.txt');
const BASE_PORT = 17800;
const PORT_TRIES = 12;
const IDLE_MS = 150000;

try { fs.mkdirSync(RUNTIME, { recursive: true }); } catch (e) { /* ignore */ }

function log(msg) {
  const line = new Date().toISOString() + ' ' + String(msg) + '\n';
  try { fs.appendFileSync(LOG_FILE, line); } catch (e) { /* ignore */ }
}

process.on('uncaughtException', e => log('uncaught: ' + (e && e.stack ? e.stack : e)));
process.on('unhandledRejection', e => log('rejection: ' + e));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

let lastPing = Date.now();
let currentPort = 0;

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function safePath(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch (e) { return null; }
  if (decoded.indexOf('\0') !== -1) return null;
  const rel = decoded.replace(/\\/g, '/');
  const abs = path.resolve(ROOT, '.' + (rel.charAt(0) === '/' ? rel : '/' + rel));
  if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
  return abs;
}

function notFound(res) {
  const body = '<!doctype html><meta charset="utf-8"><title>404</title>' +
    '<body style="background:#0b0f14;color:#c6d4e0;font:14px/1.7 system-ui;padding:48px">' +
    '<h2 style="color:#d8a96e">404 - resource not found</h2>' +
    '<p>The file is missing. Return to <a style="color:#43e2ff" href="/app/shell.html">the lab</a>.</p>';
  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

function serve(req, res) {
  let pathname;
  try { pathname = new URL(req.url, 'http://127.0.0.1').pathname; }
  catch (e) { pathname = '/'; }

  if (pathname === '/api/health') {
    return json(res, 200, { ok: true, app: APP_ID, port: currentPort, pid: process.pid });
  }
  if (pathname === '/api/ping') {
    lastPing = Date.now();
    return json(res, 200, { ok: true, t: lastPing });
  }
  if (pathname === '/api/shutdown') {
    json(res, 200, { ok: true, bye: true });
    log('shutdown requested');
    setTimeout(() => process.exit(0), 150);
    return;
  }
  if (pathname === '/favicon.ico') {
    const icon = path.join(__dirname, 'icon.ico');
    return fs.stat(icon, (err, st) => {
      if (err || !st.isFile()) return notFound(res);
      res.writeHead(200, {
        'Content-Type': 'image/x-icon',
        'Content-Length': st.size,
        'Cache-Control': 'public, max-age=86400',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(icon).pipe(res);
    });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Allow': 'GET, HEAD' });
    return res.end('Method Not Allowed');
  }
  if (pathname === '/' || pathname === '') {
    res.writeHead(302, { 'Location': '/app/shell.html' });
    return res.end();
  }

  let file = safePath(pathname);
  if (!file) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Forbidden');
  }

  fs.stat(file, (err, st) => {
    if (!err && st.isDirectory()) {
      file = path.join(file, 'index.html');
      st = null;
    }
    const finish = (stat) => {
      if (!stat || !stat.isFile()) return notFound(res);
      const ext = path.extname(file).toLowerCase();
      const etag = 'W/"' + stat.size.toString(16) + '-' + Math.floor(stat.mtimeMs).toString(16) + '"';
      const isHeavyAsset = /[\\/](models|vendor)[\\/]/.test(file);
      const cacheControl = isHeavyAsset ? 'public, max-age=3600, must-revalidate' : 'no-cache';
      const headers = {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'ETag': etag,
        'Last-Modified': stat.mtime.toUTCString(),
        'Cache-Control': cacheControl,
        'X-Content-Type-Options': 'nosniff',
      };
      if (req.headers['if-none-match'] === etag) {
        res.writeHead(304, headers);
        return res.end();
      }
      headers['Content-Length'] = stat.size;
      res.writeHead(200, headers);
      if (req.method === 'HEAD') return res.end();
      const stream = fs.createReadStream(file);
      stream.on('error', e => { log('stream error: ' + e.message); try { res.destroy(); } catch (x) { /* noop */ } });
      stream.pipe(res);
    };
    if (st) return finish(st);
    fs.stat(file, (err2, st2) => finish(err2 ? null : st2));
  });
}

function probe(port) {
  return new Promise(resolve => {
    const req = http.get({ host: '127.0.0.1', port, path: '/api/health', timeout: 700 }, r => {
      let buf = '';
      r.on('data', c => { buf += c; if (buf.length > 4096) req.destroy(); });
      r.on('end', () => {
        let ours = false;
        try { ours = JSON.parse(buf).app === APP_ID; } catch (e) { /* not ours */ }
        resolve(ours ? 'ours' : 'taken');
      });
    });
    req.on('error', () => resolve('free'));
    req.on('timeout', () => { req.destroy(); resolve('taken'); });
  });
}

async function main() {
  for (let i = 0; i < PORT_TRIES; i++) {
    const p = BASE_PORT + i;
    const state = await probe(p);
    if (state === 'ours') {
      // Another instance already runs: hand its port to the launcher and exit.
      try { fs.writeFileSync(PORT_FILE, String(p)); } catch (e) { /* ignore */ }
      log('existing instance on ' + p + ', exiting');
      return;
    }
    if (state === 'taken') continue;
    currentPort = p;
    break;
  }
  if (!currentPort) {
    log('no free port in range ' + BASE_PORT + '..' + (BASE_PORT + PORT_TRIES - 1));
    process.exit(1);
  }

  const server = http.createServer(serve);
  server.on('error', e => { log('server error: ' + e.message); process.exit(1); });
  server.listen(currentPort, '127.0.0.1', () => {
    try { fs.writeFileSync(PORT_FILE, String(currentPort)); } catch (e) { /* ignore */ }
    const url = 'http://127.0.0.1:' + currentPort + '/app/shell.html';
    log('listening on ' + url + ' root=' + ROOT);
    console.log('[3D Teardown Lab] Listening on ' + url);
  });

  setInterval(() => {
    if (Date.now() - lastPing > IDLE_MS) {
      log('idle timeout, exiting');
      process.exit(0);
    }
  }, 15000);
}

main().catch(e => { log('fatal: ' + (e && e.stack ? e.stack : e)); process.exit(1); });
