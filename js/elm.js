/* Nissan ARIYA by CDAV.IO — ELM327 driver and transports
 * UDS over ISO 15765-4 CAN, 500 kbps. Powertrain modules use 29-bit addressing
 * (18DAxxF1 / 18DAF1xx), body modules 11-bit. Read-only by design.
 */
(function () {
  'use strict';
  const A = window.ARIYA;
  const enc = new TextEncoder();

  /* ================= Transports ================= */

  /* USB adapters and Bluetooth Classic adapters paired in macOS (both appear as serial ports). */
  class SerialTransport {
    constructor() { this.kind = 'serial'; this.label = 'USB / Bluetooth serial'; this.onData = () => {}; this.onClose = () => {}; }
    static get supported() { return typeof navigator !== 'undefined' && 'serial' in navigator; }
    async open() {
      this.port = await navigator.serial.requestPort();
      const forced = +A.settings.baud || 0;
      const rates = forced ? [forced] : [115200, 38400, 9600, 230400];
      let lastErr;
      for (const baud of rates) {
        try {
          await this._openAt(baud);
          if (await this._probe()) { this.baud = baud; this.label = 'Serial · ' + baud + ' baud'; return; }
        } catch (e) { lastErr = e; }
        await this._shut();
      }
      throw new Error(lastErr && /open/i.test(lastErr.message) ? lastErr.message : 'No ELM327 adapter answered on this port.');
    }
    async _openAt(baudRate) {
      await this.port.open({ baudRate, dataBits: 8, stopBits: 1, parity: 'none', bufferSize: 16384, flowControl: 'none' });
      this.writer = this.port.writable.getWriter();
      this.reader = this.port.readable.getReader();
      this._closing = false;
      this._loop = (async () => {
        const dec = new TextDecoder();
        try {
          for (;;) {
            const { value, done } = await this.reader.read();
            if (done) break;
            if (value) this.onData(dec.decode(value, { stream: true }));
          }
        } catch (e) { /* port lost */ }
        try { this.reader.releaseLock(); } catch (e) { /* ignore */ }
        if (!this._closing) this.onClose();
      })();
    }
    _probe() {
      return new Promise((resolve) => {
        let buf = '';
        const prev = this.onData;
        let quiet = null;
        const done = (ok) => { clearTimeout(t); clearTimeout(quiet); this.onData = prev; resolve(ok); };
        const t = setTimeout(() => done(false), 1800);
        // Resolve only once the line has gone quiet, so no late bytes leak into the next command.
        this.onData = (s) => {
          buf += s;
          if (buf.indexOf('>') >= 0 && /ELM|OBD|STN|OK|\?/i.test(buf)) { clearTimeout(quiet); quiet = setTimeout(() => done(true), 250); }
        };
        this.write('ATI\r').catch(() => done(false));
      });
    }
    write(s) { return this.writer.write(enc.encode(s)); }
    async _shut() {
      this._closing = true;
      try { await this.reader.cancel(); } catch (e) { /* ignore */ }
      try { await this._loop; } catch (e) { /* ignore */ }
      try { this.writer.releaseLock(); } catch (e) { /* ignore */ }
      try { await this.port.close(); } catch (e) { /* ignore */ }
    }
    close() { return this._shut(); }
  }

  /* Bluetooth Low Energy ELM327 adapters (Web Bluetooth). */
  const BLE_SERVICES = [
    0xfff0, 0xffe0, 0x18f0,
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    '6e400001-b5a3-f393-e0a9-e50e24dcca9e',
  ];
  class BleTransport {
    constructor() { this.kind = 'ble'; this.label = 'Bluetooth LE'; this.onData = () => {}; this.onClose = () => {}; }
    static get supported() { return typeof navigator !== 'undefined' && 'bluetooth' in navigator; }
    async open() {
      this.device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
      this.device.addEventListener('gattserverdisconnected', () => { if (!this._closing) this.onClose(); });
      const gatt = await this.device.gatt.connect();
      const dec = new TextDecoder();
      for (const uuid of BLE_SERVICES) {
        let svc;
        try { svc = await gatt.getPrimaryService(uuid); } catch (e) { continue; }
        const chars = await svc.getCharacteristics();
        const notify = chars.find((c) => c.properties.notify || c.properties.indicate);
        const write = chars.find((c) => c.properties.writeWithoutResponse) || chars.find((c) => c.properties.write);
        if (!notify || !write) continue;
        this.tx = write;
        this.noResp = !!write.properties.writeWithoutResponse;
        await notify.startNotifications();
        notify.addEventListener('characteristicvaluechanged', (e) => this.onData(dec.decode(e.target.value, { stream: true })));
        this.label = 'Bluetooth LE · ' + (this.device.name || 'adapter');
        return;
      }
      try { gatt.disconnect(); } catch (e) { /* ignore */ }
      throw new Error('This Bluetooth device does not expose an ELM327 serial service.');
    }
    async write(s) {
      const data = enc.encode(s);
      for (let i = 0; i < data.length; i += 20) {
        const chunk = data.slice(i, i + 20);
        if (this.noResp) await this.tx.writeValueWithoutResponse(chunk);
        else await this.tx.writeValue(chunk);
      }
    }
    async close() { this._closing = true; try { this.device.gatt.disconnect(); } catch (e) { /* ignore */ } }
  }

  /* Wi-Fi ELM327 adapters, through the local bridge in server.js (browsers cannot open raw TCP). */
  class WifiTransport {
    constructor(host, port) { this.kind = 'wifi'; this.host = host; this.port = port; this.label = 'Wi-Fi · ' + host + ':' + port; this.onData = () => {}; this.onClose = () => {}; }
    static async available() {
      if (!/^https?:$/.test(location.protocol)) return false;
      try { const r = await fetch('bridge/status', { cache: 'no-store' }); return r.ok && (await r.json()).bridge === true; } catch (e) { return false; }
    }
    async open() {
      const r = await fetch('bridge/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ host: this.host, port: this.port }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'The Wi-Fi bridge could not reach the adapter.');
      this.es = new EventSource('bridge/stream');
      this.es.onmessage = (e) => { try { this.onData(JSON.parse(e.data)); } catch (err) { /* ignore */ } };
      this.es.addEventListener('closed', () => { if (!this._closing) this.onClose(); });
      await new Promise((res, rej) => { this.es.onopen = res; this.es.onerror = () => rej(new Error('The Wi-Fi bridge stream could not be opened.')); });
      this.es.onerror = null;
    }
    async write(s) {
      const r = await fetch('bridge/write', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: s }) });
      if (!r.ok) throw new Error('Wi-Fi bridge write failed.');
    }
    async close() {
      this._closing = true;
      try { this.es.close(); } catch (e) { /* ignore */ }
      try { await fetch('bridge/close', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); } catch (e) { /* ignore */ }
    }
  }

  /* Test Mode: a virtual ELM327 wired to a simulated Ariya (see simulator.js). */
  class SimTransport {
    constructor(opts) { this.kind = 'sim'; this.label = 'Test Mode'; this.onData = () => {}; this.onClose = () => {}; this.opts = opts || {}; }
    async open() { this.sim = new A.Simulator(this.opts); this.sim.onData = (s) => this.onData(s); await A.sleep(350); }
    async write(s) { this.sim.input(s); }
    async close() { if (this.sim) this.sim.stop(); }
  }

  /* ================= Response parsing ================= */
  const NRC = {
    0x10: 'general reject', 0x11: 'service not supported', 0x12: 'sub-function not supported', 0x13: 'incorrect message length',
    0x14: 'response too long', 0x21: 'busy, repeat request', 0x22: 'conditions not correct', 0x31: 'request out of range',
    0x33: 'security access denied', 0x78: 'response pending', 0x7e: 'sub-function not supported in this session', 0x7f: 'service not supported in this session',
  };
  const ADAPTER_ERRORS = [
    ['NODATA', 'NO DATA'], ['UNABLETOCONNECT', 'UNABLE TO CONNECT'], ['CANERROR', 'CAN ERROR'], ['BUFFERFULL', 'BUFFER FULL'],
    ['BUSBUSY', 'BUS BUSY'], ['BUSERROR', 'BUS ERROR'], ['FBERROR', 'FB ERROR'], ['DATAERROR', 'DATA ERROR'], ['RXERROR', 'RX ERROR'],
    ['LVRESET', 'LV RESET'], ['ACTALERT', 'ACT ALERT'], ['STOPPED', 'STOPPED'], ['ERR', 'ADAPTER ERROR'], ['?', 'COMMAND NOT UNDERSTOOD'],
  ];

  /* Reassemble ISO-TP frames from adapter lines. Works with headers on (preferred) and off. */
  function parseReply(lines, mod) {
    const rxHdr = mod.bits === 29 ? '18DAF1' + mod.id : mod.rx;
    const msgs = [];
    let cur = null, err = null, pendingLen = null;
    for (const line of lines) {
      const u = line.replace(/\s+/g, '').toUpperCase();
      if (!u) continue;
      let m;
      if ((m = /^([0-9A-F]{1,2}):([0-9A-F]+)$/.exec(u))) {           // headers off, multi-line body
        if (!cur) { cur = { total: pendingLen || 4095, buf: [] }; msgs.push(cur); }
        cur.buf.push(...A.hexToBytes(m[2]));
        continue;
      }
      if (!/^[0-9A-F]+$/.test(u)) {
        const hit = ADAPTER_ERRORS.find(([k]) => u.indexOf(k) >= 0);
        if (hit) err = hit[1];
        continue;
      }
      if (u.length === 3 && !u.startsWith(rxHdr)) { pendingLen = parseInt(u, 16); cur = null; continue; } // headers off, length line
      if (u.startsWith(rxHdr) && u.length >= rxHdr.length + 4) {       // headers on: raw CAN frame
        const d = A.hexToBytes(u.slice(rxHdr.length));
        const type = d[0] >> 4;
        if (type === 0) { msgs.push({ total: d[0] & 15, buf: Array.from(d.slice(1)) }); cur = null; }
        else if (type === 1) { cur = { total: ((d[0] & 15) << 8) | d[1], buf: Array.from(d.slice(2)) }; msgs.push(cur); }
        else if (type === 2 && cur) cur.buf.push(...d.slice(1));
        continue;
      }
      if (u.length % 2 === 0 && !u.startsWith('18DA')) {                // headers off, single frame
        const d = A.hexToBytes(u);
        msgs.push({ total: d.length, buf: Array.from(d) });
        cur = null;
      }
    }
    let data = null;
    for (const mm of msgs) {
      const b = Uint8Array.from(mm.buf.slice(0, mm.total));
      if (b.length < mm.total && mm.total !== 4095) continue;         // incomplete
      if (b[0] === 0x7f && b[2] === 0x78) continue;                    // response pending
      data = b;
    }
    if (!data || !data.length) return { ok: false, error: err || (msgs.length ? 'INCOMPLETE REPLY' : 'NO DATA') };
    if (data[0] === 0x7f) return { ok: false, nrc: data[2], error: 'Negative response 0x' + A.hex(data[2] || 0) + ' (' + (NRC[data[2]] || 'unknown') + ')', data };
    return { ok: true, data };
  }

  /* ================= Driver ================= */
  const READ_SERVICES = [0x22, 0x19, 0x01, 0x09];

  class Elm {
    constructor(transport) {
      this.t = transport;
      this.buf = '';
      this.pending = null;
      this.chain = Promise.resolve();
      this.target = null;
      this.proto = null;
      this.info = {};
      this.src = 'app';
      this.timeouts = 0;
      this.onLost = () => {};
      transport.onData = (s) => this._rx(s);
      transport.onClose = () => this.onLost('The adapter disconnected.');
    }
    _rx(s) {
      this.buf += s;
      const i = this.buf.indexOf('>');
      if (i >= 0 && this.pending) {
        const body = this.buf.slice(0, i);
        this.buf = this.buf.slice(i + 1);
        const p = this.pending;
        this.pending = null;
        clearTimeout(p.timer);
        p.resolve(body);
      }
    }
    /* Serialise everything that touches the adapter. */
    lock(fn, src) {
      const run = this.chain.then(() => { this.src = src || 'app'; return fn(); });
      this.chain = run.then(() => {}, () => {});
      return run;
    }
    _cmd(c, timeout) {
      return new Promise((resolve, reject) => {
        this.buf = '';
        const src = this.src;
        const timer = setTimeout(() => {
          this.pending = null;
          this.timeouts++;
          A.emit('trace', { dir: 'er', text: 'timeout', src });
          if (this.timeouts >= 4) this.onLost('The adapter stopped answering.');
          reject(new Error('Adapter timeout'));
        }, timeout || 3000);
        this.pending = {
          timer,
          resolve: (body) => {
            this.timeouts = 0;
            const up = c.replace(/\s+/g, '').toUpperCase();
            const lines = body.split(/[\r\n]+/).map((l) => l.trim()).filter((l) => l && l.replace(/\s+/g, '').toUpperCase() !== up && !/^SEARCHING/i.test(l));
            A.emit('trace', { dir: 'rx', text: lines.join('\n') || '(empty)', src });
            resolve(lines);
          },
        };
        A.emit('trace', { dir: 'tx', text: c, src });
        Promise.resolve(this.t.write(c + '\r')).catch((e) => { clearTimeout(timer); this.pending = null; reject(e); });
      });
    }
    async _ok(c) { const l = await this._cmd(c); return l.some((x) => /OK/i.test(x)); }

    async init() {
      return this.lock(async () => {
        let banner;
        try { banner = await this._cmd('ATZ', 6000); }
        catch (e) { await this.t.write('\r'); await A.sleep(300); banner = await this._cmd('ATZ', 6000); }
        await this._cmd('ATE0');
        await this._cmd('ATL0');
        await this._cmd('ATS0');
        await this._cmd('ATH1');
        await this._cmd('ATCAF1');
        await this._cmd('ATAL');
        await this._cmd('ATAT1');
        await this._cmd('ATST64');
        const pick = (l) => (l.filter((x) => !/^OK$/i.test(x)).pop() || '').trim();
        this.info.version = pick(await this._cmd('ATI')) || pick(banner) || 'ELM327';
        this.info.device = pick(await this._cmd('AT@1'));
        if (/^\?/.test(this.info.device)) this.info.device = '';
        const stn = pick(await this._cmd('STI'));
        this.info.stn = /^\?|^$/.test(stn) ? '' : stn;
        this.info.voltage = parseFloat(pick(await this._cmd('ATRV'))) || null;
        await this._ok('ATSP7');
        await this._ok('ATCP18');
        this.proto = 29;
        this.target = null;
        return this.info;
      });
    }
    async _setTarget(m) {
      if (this.target === m.id) return;
      let fresh = false;
      if (this.proto !== m.bits) {
        await this._cmd(m.bits === 29 ? 'ATSP7' : 'ATSP6');
        if (m.bits === 29) await this._cmd('ATCP18');
        this.proto = m.bits;
        fresh = true;
      }
      const tx = m.bits === 29 ? 'DA' + m.id + 'F1' : m.id;
      const rx = m.bits === 29 ? '18DAF1' + m.id : m.rx;
      const fc = m.bits === 29 ? '18DA' + m.id + 'F1' : m.id;
      await this._cmd('ATSH' + tx);
      await this._cmd('ATCRA' + rx);
      await this._cmd('ATFCSH' + fc);
      if (fresh || !this.fcReady) { await this._cmd('ATFCSD300000'); await this._cmd('ATFCSM1'); this.fcReady = true; }
      this.target = m.id;
    }
    /* Send one diagnostic request to a module. Only read services are allowed. */
    request(modId, hex, src) {
      const m = A.MODULES[modId];
      hex = hex.replace(/\s+/g, '').toUpperCase();
      if (!m) return Promise.resolve({ ok: false, error: 'Unknown module ' + modId });
      if (!/^([0-9A-F]{2}){1,7}$/.test(hex)) return Promise.resolve({ ok: false, error: 'Request must be 1 to 7 hex bytes' });
      if (!READ_SERVICES.includes(parseInt(hex.slice(0, 2), 16))) {
        return Promise.resolve({ ok: false, blocked: true, error: 'Blocked: this app is read-only (services 22, 19, 01 and 09 only)' });
      }
      return this.lock(async () => {
        await this._setTarget(m);
        const t0 = performance.now();
        const lines = await this._cmd(hex, 5000);
        const r = parseReply(lines, m);
        r.ms = performance.now() - t0;
        return r;
      }, src);
    }
    /* Raw adapter command (console). Header, protocol and persistent-memory commands are refused. */
    raw(c, src) {
      const u = c.replace(/\s+/g, '').toUpperCase();
      if (!/^(AT|ST)/.test(u)) return Promise.reject(new Error('Use the module selector for diagnostic requests.'));
      if (/^AT(SH|CRA|CF|CM|CP|SP|TP|FC|PP|SD|WM|BRD|BRT|PB|MA|MR|MT|CAF|H[01]|S[01]|E[01]|L[01])/.test(u) || (/^ST/.test(u) && !/^ST(I|DI|SN|MFR)$/.test(u))) {
        return Promise.reject(new Error('Blocked: this command would change how the app talks to the car. Use the module selector instead.'));
      }
      return this.lock(async () => {
        const lines = await this._cmd(u, 6000);
        if (/^ATZ|^ATD$|^ATWS/.test(u)) { this.target = null; this.proto = null; this.fcReady = false; await this._reconfigure(); }
        return lines;
      }, src);
    }
    async _reconfigure() {
      for (const c of ['ATE0', 'ATL0', 'ATS0', 'ATH1', 'ATCAF1', 'ATAL', 'ATAT1', 'ATST64']) await this._cmd(c);
    }
    async voltage() { return this.lock(async () => parseFloat((await this._cmd('ATRV')).pop()) || null); }
    async close() { try { await this.t.close(); } catch (e) { /* ignore */ } }
  }

  A.Elm = Elm;
  A.parseReply = parseReply;
  A.transports = { SerialTransport, BleTransport, WifiTransport, SimTransport };
})();
