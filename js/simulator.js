/* Nissan ARIYA by CDAV.IO — Test Mode
 * A virtual ELM327 adapter wired to a simulated Ariya. It answers the same AT commands and
 * UDS requests as the real car, frame for frame, so the whole stack (adapter setup, ISO-TP
 * reassembly, decoding) is exercised without any hardware. All values are synthetic.
 */
(function () {
  'use strict';
  const A = window.ARIYA;

  const PROFILE = [[0, 0], [4, 0], [15, 52], [36, 50], [45, 0], [51, 0], [66, 92], [88, 88], [98, 126], [112, 122], [130, 60], [141, 58], [152, 0], [158, 0]];
  const PERIOD = 158;
  function targetSpeed(t) {
    t %= PERIOD;
    for (let i = 1; i < PROFILE.length; i++) {
      if (t <= PROFILE[i][0]) {
        const [t0, v0] = PROFILE[i - 1], [t1, v1] = PROFILE[i];
        return v0 + ((v1 - v0) * (t - t0)) / (t1 - t0 || 1);
      }
    }
    return 0;
  }
  function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

  class SimCar {
    constructor(o) {
      this.cap = +o.battery === 87 ? 87 : 63;
      this.scenario = o.scenario || 'drive';
      this.soc = A.clamp(+o.soc || 72, 3, 100);
      this.last = performance.now();
      this.tSim = 0;
      this.speed = 0; this.accel = 0; this.P = 0; this.I = 0; this.V = 360; this.torque = 0;
      this.odo = 48210.4;
      this.packT = 22.4; this.motorT = 36; this.invT = 30; this.tireT = 12;
      const r = rng(20241);
      this.off = Array.from({ length: 96 }, () => (r() - 0.5) * 0.006);
      this.off[36] -= 0.014; this.off[70] -= 0.008; this.off[11] += 0.005;
      this.sag = Array.from({ length: 96 }, () => 0.9 + r() * 0.2);
      this.cells = new Array(96).fill(3.9);
      // Sample trouble codes so the screens have something to show. Bytes: DTC high, DTC low, failure type, status.
      this.dtc = {
        745: [[0xd0, 0x00, 0x00, 0x08]],              // U1000-00, stored
        '7CA': [[0xc1, 0x55, 0x00, 0x0c]],            // U0155-00, pending + stored
        DB: [[0x0a, 0x0d, 0x00, 0x50]],               // not a fault: test not completed
      };
      this.step();
    }
    limits() {
      const base = this.cap === 87 ? 178 : 160;
      return {
        dischMax: this.soc < 30 ? base * (0.72 + 0.28 * (this.soc / 30)) : base,
        regenMax: this.soc > 92 ? 18 : this.soc > 82 ? 45 : 72,
        chgMax: this.soc < 55 ? 130 : Math.max(18, 130 - (this.soc - 55) * 2.7),
      };
    }
    step() {
      const now = performance.now();
      let left = Math.min(30, (now - this.last) / 1000);
      this.last = now;
      while (left > 0) { const dt = Math.min(0.25, left); this._tick(dt); left -= dt; }
    }
    _tick(dt) {
      this.tSim += dt;
      const sc = this.scenario, lim = this.limits();
      let P = 0.12; // kW at the pack, + = discharging
      if (sc === 'drive') {
        const tgt = targetSpeed(this.tSim);
        const prev = this.speed;
        this.speed = Math.max(0, prev + (tgt - prev) * Math.min(1, dt / 0.8));
        if (this.speed < 0.3 && tgt === 0) this.speed = 0;
        this.accel = (this.speed - prev) / 3.6 / dt;
        const v = this.speed / 3.6;
        const F = 2100 * this.accel + (v > 0.1 ? 0.46 * v * v + 185 : 0);
        const Pw = (F * v) / 1000;
        P = Pw >= 0 ? Math.min(Pw / 0.9, lim.dischMax) : Math.max(Pw * 0.85, -lim.regenMax);
        P += 2.15; // auxiliaries and climate
        this.torque = A.clamp((F * 0.3705) / 8.23 / 0.97, -300, 300);
        this.odo += (this.speed * dt) / 3600;
        this.motorT += ((34 + Math.abs(P) * 0.32) - this.motorT) * dt * 0.02;
        this.invT += ((29 + Math.abs(P) * 0.2) - this.invT) * dt * 0.04;
        this.tireT += ((10 + this.speed * 0.09) - this.tireT) * dt * 0.01;
      } else {
        this.speed = 0; this.accel = 0; this.torque = 0;
        this.motorT += (24 - this.motorT) * dt * 0.01;
        this.invT += (23 - this.invT) * dt * 0.01;
        if (this.charging()) P = sc === 'ac' ? -6.85 : -Math.min(lim.chgMax, 125);
      }
      this.soc = A.clamp(this.soc - ((P * dt) / 3600 / this.cap) * 100, 0, 100);
      this.packT += (P < -20 ? 0.004 : Math.abs(P) > 40 ? 0.0012 : 0) * dt;
      const ocv = 3.4 + 0.0075 * this.soc;
      const I = (P * 1000) / (96 * ocv);
      const rCell = 0.07 / 96;
      let sum = 0;
      for (let i = 0; i < 96; i++) {
        this.cells[i] = ocv + this.off[i] - I * rCell * this.sag[i] + (Math.random() - 0.5) * 0.0012;
        sum += this.cells[i];
      }
      this.V = sum; this.P = P; this.I = (P * 1000) / sum;
    }
    charging() { return (this.scenario === 'ac' || this.scenario === 'dc') && this.soc < 99.95; }
    values() {
      this.step();
      const s = this, sc = s.scenario, lim = s.limits();
      const ready = sc === 'drive', ac = sc === 'ac', dc = sc === 'dc', plugged = ac || dc, chg = s.charging();
      const live = ready || chg;
      let hi = 0, lo = 0;
      for (let i = 1; i < 96; i++) { if (s.cells[i] > s.cells[hi]) hi = i; if (s.cells[i] < s.cells[lo]) lo = i; }
      const gap = s.soc <= 55 ? 3 : s.soc >= 93 ? 0 : 3 * (1 - (s.soc - 55) / 38);
      const bms = s.soc + gap;
      const soh = s.cap === 87 ? 93.8 : 94.6;
      const energy = (s.soc / 100) * s.cap * 0.985;
      const v12 = live ? 13.06 + Math.sin(s.tSim / 7) * 0.02 : 12.38;
      const n = (a) => (Math.random() - 0.5) * a;
      const o = {
        speed: Math.round(s.speed),
        soc: s.soc, soh, packV: s.V, cellMaxV: s.cells[hi], cellMaxN: hi + 1, cellMinV: s.cells[lo], cellMinN: lo + 1,
        socBms: bms, currMain: -s.I, regenMax: lim.regenMax, dischMax: lim.dischMax,
        tAvg: s.packT, tMin: s.packT - 0.9, tMax: s.packT + 1.1, chgMax: lim.chgMax,
        socWeak: bms - 0.6, socStrong: bms + 0.5, packLife: 1071000 + s.tSim / 60, rChg: 71.5, rDis: 68.25,
        energy, coolant: s.packT - 1.5, chgFull: 212, chgPart: 187, balAh: 318.4,
        sohE: soh + 0.5, sohEPrev: soh + 0.6, sohEAlg: soh + 0.4, sohER: soh + 0.2,
        odo: s.odo, bmsClock: 1052000 + s.tSim / 60, current: s.I, socBmsInt: Math.floor(bms),
        carState: ready ? 5 : chg ? 1 : 4, powerState: ready ? 3 : chg ? 1 : 0,
        v12, dcdcA: ready ? 24 : chg ? 11 : 0, outT: 8.5, vcmCurrent: -s.I,
        dcdcState: live ? 2 : 1, dcdcT: live ? 34 : 18, torqueVcm: s.torque,
        packTMaxVcm: s.packT + 1.1, packTMinVcm: s.packT - 0.9, pumpState: 0, chargeable: lim.regenMax,
        dcdcSet: 13.0, chgDisp: chg ? 3 : 0, pluggedIdle: plugged && !chg ? 1 : 0,
        climateW: ready ? 1790 + n(40) : 0, chgType: chg ? (ac ? 1 : 4) : 0, hvClimate: ready ? 1 : 0,
        plugged: plugged ? 1 : 0, hvDcPort: dc && chg ? 1 : 0, acV: ac && chg ? 231 + n(1) : 0, hvChgReq: chg ? 1 : 0,
        plugStatus: plugged ? 4 : 0, acA: ac && chg ? 32 : 0, acKW: ac && chg ? 7.36 + n(0.03) : 0,
        kwhPerPct: (s.cap / 100) * 0.985, hv: s.V, hv2: s.V, chgMaxVcm: lim.chgMax, coolantVcm: s.packT - 1.5,
        motorPct: s.motorT * 0.55, invCoolT: s.invT - 2,
        pilotHz: chg && ac ? 1000 : plugged ? 500 : 0, pilotDuty: ac ? 53.5 : dc ? 5 : 0, pilotV: chg ? 5.5 : plugged ? 9 : 0,
        proxV: plugged ? 1.55 : 4.44, wakeCount: 9041, chgStarts: 431, ptcW: ready ? 1000 : 0, readyCount: 3120,
        compW: ready ? 790 + n(20) : 0, climateOn: ready ? 1 : 0, compOn: ready ? 1 : 0,
        chgA: chg ? -s.I : 0, energyVcm: energy, obcW: ac && chg ? 6850 + n(20) : 0,
        dcdcHv: s.V, dcdcOut: v12 + 0.05, odoDcdc: ready ? s.odo : 0,
        obcAcV: ac && chg ? 231 : 70, obcAcA: ac && chg ? 32 : 0, obcDcV: s.V, obcDcA: ac && chg ? -s.I : 0, obcState: ac && chg ? 1 : 4,
        rpm: s.speed * 58.9, torque: s.torque, invState: ready ? 3 : 1, odoInv: s.odo, lastWakeMin: 1051990,
        rotorT: s.motorT + 6, motorT: s.motorT, motorT2: s.motorT - 2, motorT3: s.motorT, invT: s.invT, invT2: s.invT + 1,
        ph1: s.invT + 2, ph2: s.invT + 3, ph3: s.invT + 2, ph4: s.invT + 4, ph5: s.invT + 3, ph6: s.invT + 2,
        coolantHp: s.packT - 1.5, hpMode: ready ? 4 : 6, compRpm: ready ? 2850 : 0,
        tpFR: 2.5, tpFL: 2.48, tpRR: 2.52, tpRL: 2.46,
        ambT: 8, cabinT: 20.6, ambTF: 8, cabinT2: 20, coolantClim: s.packT - 1.5, compRpmReq: ready ? 2850 : 0, hpMode2: ready ? 4 : 6,
        wheelHeat: ready ? 1 : 0, battMeanT: s.packT, seatHeatD: ready ? 2 : 0, seatHeatP: 0,
        doorFP: 1, doorFD: 1, doorRL: 1, doorRR: 1, winFL: 1, winFR: 1, winRR: 1, winRL: 1,
        tpW1: 2.48, tpW2: 2.5, tpW3: 2.46, tpW4: 2.52, ttW1: s.tireT + 1, ttW2: s.tireT + 1, ttW3: s.tireT, ttW4: s.tireT,
        keyIn: ready ? 1 : 0, v12Batt: v12 - 0.04, a12Batt: live ? 1.2 : -0.4, t12Batt: 14, a12Load: live ? 22.5 : 0.4,
        soc12: 88, a12Prod: live ? 24 : 0,
        gear: ready ? 3 : 0, parkLock: ready ? 0 : 1, eStep: 0, driveMode: 0,
      };
      for (let i = 0; i < 96; i++) o['cell' + (i + 1)] = s.cells[i];
      return o;
    }
    /* Answer one diagnostic request. Returns payload bytes, or null for no reply. */
    handle(modId, req) {
      if (!A.MODULES[modId]) return null;
      const sid = req[0];
      if (sid === 0x22) {
        if (modId === '73F') return [0x7f, 0x22, 0x11];
        if (req.length < 3 || (req.length - 1) % 2) return [0x7f, 0x22, 0x13];
        const vals = this.values();
        const out = [0x62];
        for (let i = 1; i < req.length; i += 2) {
          const d = SimCar.index[modId + ':' + A.hex(req[i]) + A.hex(req[i + 1])];
          if (!d) continue; // an unknown ID is silently left out, as on the car
          const v = vals[d.key] != null ? vals[d.key] : d.def != null ? d.def : 0;
          out.push(req[i], req[i + 1], ...A.encode(d, v));
        }
        return out.length > 1 ? out : [0x7f, 0x22, 0x31];
      }
      if (sid === 0x19) {
        if (req[1] !== 0x02) return [0x7f, 0x19, 0x12];
        const out = [0x59, 0x02, 0xff];
        (this.dtc[modId] || []).forEach((e) => out.push(...e));
        return out;
      }
      if (sid === 0x01 && (modId === 'DB' || modId === '10')) {
        const v = this.values();
        if (req[1] === 0x00) return [0x41, 0x00, 0x00, 0x08, 0x00, 0x00];
        if (req[1] === 0x0d) return [0x41, 0x0d, A.clamp(v.speed, 0, 255)];
        if (req[1] === 0x42 && modId === '10') { const mv = Math.round(v.v12 * 1000); return [0x41, 0x42, mv >> 8, mv & 255]; }
        return null;
      }
      if (sid === 0x09) return null;
      return [0x7f, sid, 0x11];
    }
  }
  SimCar.index = {};
  A.DID_LIST.forEach((d) => { if (!d.mode01) SimCar.index[d.mod + ':' + d.id] = d; });

  class VirtualElm {
    constructor(car, emit) { this.car = car; this.emit = emit; this.acc = ''; this.alive = true; this.reset(); }
    reset() { this.echo = true; this.spaces = true; this.headers = false; this.lf = false; this.proto = 0; this.sh = ''; }
    input(s) {
      this.acc += s;
      let i;
      while ((i = this.acc.indexOf('\r')) >= 0) {
        const line = this.acc.slice(0, i);
        this.acc = this.acc.slice(i + 1);
        this.exec(line.trim());
      }
    }
    exec(line) {
      const c = line.replace(/\s+/g, '').toUpperCase();
      let out, delay = 5;
      if (!c) out = '';
      else if (c.startsWith('AT')) out = this.at(c.slice(2));
      else if (/^([0-9A-F]{2})+$/.test(c)) { out = this.data(c); delay = 16 + Math.random() * 14; }
      else out = '?';
      const nl = this.lf ? '\r\n' : '\r';
      const resp = (this.echo && line ? line + nl : '') + (out ? out.split('\n').join(nl) + nl : '') + nl + '>';
      setTimeout(() => { if (this.alive) this.emit(resp); }, delay);
    }
    at(c) {
      const flag = (name, prop) => (c === name + '0' ? ((this[prop] = false), 'OK') : c === name + '1' ? ((this[prop] = true), 'OK') : null);
      if (c === 'Z' || c === 'WS') { this.reset(); return 'ELM327 v2.2'; }
      if (c === 'D') { this.reset(); return 'OK'; }
      if (c === 'I') return 'ELM327 v2.2';
      if (c === '@1') return 'ARIYA TEST MODE ADAPTER';
      if (c === 'RV') return this.car.values().v12.toFixed(1) + 'V';
      if (c === 'DP') return this.proto === 6 ? 'ISO 15765-4 (CAN 11/500)' : this.proto === 7 ? 'ISO 15765-4 (CAN 29/500)' : 'AUTO';
      if (c === 'DPN') return String(this.proto || 'A0');
      const f = flag('E', 'echo') || flag('S', 'spaces') || flag('H', 'headers') || flag('L', 'lf');
      if (f) return f;
      if (/^SP[0-9A-C]$/.test(c)) { this.proto = parseInt(c.slice(2), 16); return 'OK'; }
      if (/^SH[0-9A-F]{3}$|^SH[0-9A-F]{6}$/.test(c)) { this.sh = c.slice(2); return 'OK'; }
      if (/^(CP[0-9A-F]{2}|CRA[0-9A-F]*|FCSH[0-9A-F]+|FCSD[0-9A-F]+|FCSM[0-2]|CAF[01]|AT[0-2]|ST[0-9A-F]{2}|AL|NL|M[01]|CFC[01]|AR|PC)$/.test(c)) return 'OK';
      return '?';
    }
    data(hex) {
      let mod = null;
      if (this.proto === 7 && /^DA[0-9A-F]{2}F1$/.test(this.sh)) mod = this.sh.slice(2, 4);
      else if (this.proto === 6 && this.sh.length === 3) mod = this.sh;
      const m = mod && A.MODULES[mod];
      if (!m || (m.bits === 29) !== (this.proto === 7)) return 'NO DATA';
      const res = this.car.handle(mod, A.hexToBytes(hex));
      if (!res) return 'NO DATA';
      const hdr = m.bits === 29 ? '18DAF1' + mod : m.rx;
      const sp = this.spaces ? ' ' : '';
      const fmt = (bytes) => bytes.map((b) => A.hex(b)).join(sp);
      if (!this.headers) {
        if (res.length <= 7) return fmt(res);
        const lines = [A.hex(res.length, 3)];
        for (let i = 0, k = 0; i < res.length; k++) {
          const n = k === 0 ? 6 : 7;
          lines.push((k % 16).toString(16).toUpperCase() + ':' + sp + fmt(res.slice(i, i + n)));
          i += n;
        }
        return lines.join('\n');
      }
      const frames = [];
      const pad = (f) => { while (f.length < 8) f.push(0xff); return f; };
      if (res.length <= 7) frames.push(pad([res.length, ...res]));
      else {
        frames.push([0x10 | (res.length >> 8), res.length & 255, ...res.slice(0, 6)]);
        for (let i = 6, sn = 1; i < res.length; i += 7, sn = (sn + 1) & 15) frames.push(pad([0x20 | sn, ...res.slice(i, i + 7)]));
      }
      const h = m.bits === 29 && this.spaces ? hdr.replace(/(..)(?=.)/g, '$1 ') : hdr;
      return frames.map((f) => h + sp + fmt(f)).join('\n');
    }
  }

  A.Simulator = class {
    constructor(opts) {
      this.car = new SimCar(opts || {});
      this.onData = () => {};
      this.elm = new VirtualElm(this.car, (s) => this.onData(s));
    }
    input(s) { this.elm.input(s); }
    setScenario(sc) { this.car.step(); this.car.scenario = sc; }
    stop() { this.elm.alive = false; }
  };
})();
