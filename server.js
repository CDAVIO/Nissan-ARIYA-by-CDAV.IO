#!/usr/bin/env node
/* Nissan ARIYA by CDAV.IO — local launcher
 *
 * Serves the app on http://localhost:4173 and bridges Wi-Fi ELM327 adapters, because a
 * browser cannot open a raw TCP socket. No dependencies: Node.js 18 or newer is enough.
 *
 * The server listens on 127.0.0.1 only. The bridge accepts requests from the app's own
 * page only, and connects only to private network addresses (where Wi-Fi adapters live).
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const net = require('net');

const PORT = +process.env.PORT || 4173;
const HOST = '127.0.0.1';
const ROOT = __dirname;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
};
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'";
const ORIGINS = ['http://localhost:' + PORT, 'http://127.0.0.1:' + PORT];
const HOSTS = ['localhost:' + PORT, '127.0.0.1:' + PORT];

let sock = null;
const streams = new Set();

function isPrivate(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host || '');
  if (!m) return false;
  const [a, b, c, d] = m.slice(1).map(Number);
  if ([a, b, c, d].some((n) => n > 255)) return false;
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}
function json(res, code, obj) {
  res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve, reject) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 4096) { reject(new Error('too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(s ? JSON.parse(s) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
function broadcast(text) { for (const r of streams) r.write(text); }
function closeSock() { if (sock) { const s = sock; sock = null; s.destroy(); } }

async function bridge(req, res, route) {
  // Same-origin only: blocks other websites (and DNS rebinding) from driving the bridge.
  if (!HOSTS.includes(req.headers.host)) return json(res, 403, { error: 'forbidden' });
  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin') return json(res, 403, { error: 'forbidden' });
  if (req.method === 'POST') {
    if (!ORIGINS.includes(req.headers.origin) || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { error: 'forbidden' });
  }

  if (route === 'status' && req.method === 'GET') return json(res, 200, { bridge: true, connected: !!sock });

  if (route === 'stream' && req.method === 'GET') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write(': connected\n\n');
    streams.add(res);
    req.on('close', () => streams.delete(res));
    return;
  }
  if (req.method !== 'POST') return json(res, 405, { error: 'method not allowed' });
  let data;
  try { data = await body(req); } catch (e) { return json(res, 400, { error: 'bad request' }); }

  if (route === 'open') {
    const host = String(data.host || '').trim();
    const port = +data.port;
    if (!isPrivate(host)) return json(res, 400, { error: 'Enter the adapter’s local IP address, for example 192.168.0.10.' });
    if (!(port > 0 && port < 65536)) return json(res, 400, { error: 'Enter a valid port, for example 35000.' });
    closeSock();
    let done = false;
    const s = net.connect({ host, port });
    s.setTimeout(5000);
    s.setNoDelay(true);
    const fail = (msg) => { if (!done) { done = true; s.destroy(); json(res, 502, { error: msg }); } };
    s.once('timeout', () => fail('The adapter at ' + host + ':' + port + ' did not answer. Is this Mac on the adapter’s Wi-Fi network?'));
    s.once('error', (e) => fail('Could not reach ' + host + ':' + port + ' (' + e.code + ').'));
    s.once('connect', () => {
      done = true;
      s.setTimeout(0);
      sock = s;
      s.on('data', (d) => broadcast('data: ' + JSON.stringify(d.toString('latin1')) + '\n\n'));
      s.on('close', () => { if (sock === s) sock = null; broadcast('event: closed\ndata: {}\n\n'); });
      s.on('error', () => {});
      json(res, 200, { ok: true });
    });
    return;
  }
  if (route === 'write') {
    if (!sock) return json(res, 409, { error: 'not connected' });
    const text = String(data.data || '');
    if (text.length > 256) return json(res, 400, { error: 'too long' });
    sock.write(text, 'latin1');
    return json(res, 200, { ok: true });
  }
  if (route === 'close') { closeSock(); return json(res, 200, { ok: true }); }
  return json(res, 404, { error: 'not found' });
}

function serve(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end(); }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch (e) { res.writeHead(400); return res.end(); }
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  const inside = file === ROOT || file.startsWith(ROOT + path.sep);
  const hidden = path.relative(ROOT, file).split(path.sep).some((p) => p.startsWith('.'));
  if (!inside || hidden) { res.writeHead(404); return res.end('Not found'); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404, { 'content-type': 'text/plain' }); return res.end('Not found'); }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'cache-control': 'no-store',
      'content-security-policy': CSP,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    });
    res.end(req.method === 'HEAD' ? undefined : buf);
  });
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const m = /^\/bridge\/([a-z]+)$/.exec(pathname);
  if (m) return bridge(req, res, m[1]).catch(() => { try { json(res, 500, { error: 'bridge error' }); } catch (e) { /* ignore */ } });
  serve(req, res, pathname);
});
server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' is already in use. The app may already be running: open http://localhost:' + PORT : e.message);
  process.exit(1);
});
server.listen(PORT, HOST, () => {
  console.log('Nissan ARIYA by CDAV.IO is running at http://localhost:' + PORT);
  console.log('Open it in Chrome or Edge. Press Ctrl+C to stop.');
});
process.on('SIGINT', () => { closeSock(); process.exit(0); });
process.on('SIGTERM', () => { closeSock(); process.exit(0); });
