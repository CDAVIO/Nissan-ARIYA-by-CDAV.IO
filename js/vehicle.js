/* Nissan ARIYA by CDAV.IO — vehicle session
 * Connection, safe reading rules, live polling, derived values, trip computer, trouble codes.
 */
(function () {
  'use strict';
  const A = window.ARIYA;
  const T = A.transports;
  const TRIP_KEY = 'ariya.trip.v1';
  const newTrip = () => ({ dist: 0, energy: 0, moving: 0, since: Date.now() });

  const V = (A.vehicle = {
    state: 'off',          // off | connecting | on
    kind: null, sim: false, simRef: null, elm: null, info: {}, label: '',
    steps: [],
    live: {}, stamp: {}, lens: {}, fails: {}, cellRef: {},
    polling: false, suspended: 0, plan: null, burst: 9,
    carOnline: false, lastError: '',
    trip: A.store.get(TRIP_KEY, null) || newTrip(),
    history: [],
    dtc: {},               // module id → last trouble-code result
    latency: null,
  });

  V.isReady = () => V.live.carState === 5;
  V.isCharging = () => V.live.carState === 1;
  V.stateLabel = () => {
    if (V.state !== 'on') return 'Not connected';
    if (!V.carOnline) return 'Car not answering';
    return A.format(V.live.carState, 'e:carState');
  };

  /* ---------- Connection ---------- */
  function step(id, title, status, note) {
    let s = V.steps.find((x) => x.id === id);
    if (!s) { s = { id }; V.steps.push(s); }
    Object.assign(s, { title, status, note: note || '' });
    A.emit('conn');
  }

  V.connect = async (kind, opts) => {
    opts = opts || {};
    if (V.state !== 'off') await V.disconnect(true);
    V.state = 'connecting'; V.kind = kind; V.sim = kind === 'sim'; V.steps = []; V.info = {}; V.carOnline = false;
    if (V.sim) V.detected = { battery: null, est: null };
    let cur = 'open', t;
    const S = A.settings;
    try {
      step('open', 'Opening the connection', 'run');
      if (kind === 'serial') t = new T.SerialTransport();
      else if (kind === 'ble') t = new T.BleTransport();
      else if (kind === 'wifi') t = new T.WifiTransport(opts.host || S.wifiHost, +opts.port || S.wifiPort);
      else t = new T.SimTransport({ battery: S.battery, scenario: S.simScenario, soc: S.simSoc });
      await t.open();
      V.label = t.label;
      step('open', 'Connection open', 'ok', t.label);

      cur = 'adapter';
      step('adapter', 'Setting up the adapter', 'run');
      const elm = new A.Elm(t);
      V.elm = elm;
      elm.onLost = (msg) => V.lost(msg);
      V.info = await elm.init();
      step('adapter', 'Adapter ready', 'ok', V.info.version + (V.info.voltage ? ' · ' + V.info.voltage.toFixed(1) + ' V at the port' : ''));

      cur = 'car';
      step('car', 'Contacting the vehicle', 'run', 'CAN 500 kbps, 29-bit');
      // The first reply after a wake is unreliable: read once, discard, read again.
      await elm.request('DA', '223315').catch(() => null);
      await A.sleep(350);
      const r = await elm.request('DA', '223315').catch((e) => ({ ok: false, error: e.message }));
      V.state = 'on';
      V.simRef = t.sim || null;
      if (r.ok && r.data[0] === 0x62 && r.data.length > 3) {
        V.carOnline = true;
        V.live.carState = r.data[r.data.length - 1];
        V.stamp.carState = Date.now();
        // Auto vehicle settings: one read of charge and energy tells the pack size.
        if (A.settings.battery === 'auto') { try { await V.readKeys(['soc', 'energy']); derive(); } catch (e) { /* shown as not detected */ } }
        step('car', 'Vehicle online', 'ok', 'Car state: ' + A.format(V.live.carState, 'e:carState') + (A.settings.battery === 'auto' && V.detected.battery ? ' · ' + V.detected.battery + ' kWh pack detected' : ''));
      } else {
        step('car', 'The vehicle did not answer', 'bad', (r.error || 'NO DATA') + '. Check that the adapter is fully seated and the car is awake.');
      }
      A.emit('conn');
      V.startLive();
      return true;
    } catch (e) {
      const msg = /No port selected|User cancelled|cancelled the requestDevice/i.test(e.message) ? 'No adapter was selected.' : e.message;
      step(cur, cur === 'open' ? 'Could not open the connection' : cur === 'adapter' ? 'The adapter did not respond' : 'Vehicle contact failed', 'bad', msg);
      V.polling = false;
      if (V.elm) await V.elm.close(); else if (t) { try { await t.close(); } catch (er) { /* ignore */ } }
      V.elm = null; V.state = 'off'; V.sim = false; V.simRef = null;
      A.emit('conn');
      throw new Error(msg);
    }
  };

  V.disconnect = async (quiet) => {
    V.polling = false;
    const elm = V.elm;
    V.elm = null;
    if (elm) { elm.onLost = () => {}; await elm.close(); }
    if (V.sim) V.detected = savedVariant();
    V.state = 'off'; V.sim = false; V.simRef = null; V.kind = null; V.carOnline = false;
    V.live = {}; V.stamp = {}; V.fails = {}; V.lens = {}; V.cellRef = {}; V.lastT = null;
    A.store.set(TRIP_KEY, V.trip);
    if (!quiet) V.steps = [];
    A.emit('conn'); A.emit('data');
  };
  V.lost = (msg) => {
    if (V.state === 'off') return;
    V.disconnect().then(() => A.emit('notice', { text: msg + ' Connection closed.', kind: 'bad' }));
  };

  /* ---------- Reading rules ----------
     Powertrain modules can be read in any state. Body modules only in Ready, and never with
     the car locked. Safety modules: trouble codes only. */
  V.policy = (modId, hex) => {
    const m = A.MODULES[modId];
    if (!m) return 'Unknown module.';
    const sid = parseInt(hex.slice(0, 2), 16);
    if (m.group === 'safety' && sid !== 0x19) return 'Blocked: safety modules allow trouble-code reads only.';
    if (m.group !== 'powertrain' && !V.isReady()) return 'Blocked: this module may only be read in Ready, and never with the car locked.';
    return null;
  };
  const STATE_MAX_AGE = 3000;
  const stateFresh = () => Date.now() - (V.stamp.carState || 0) < STATE_MAX_AGE;
  const readable = (d) => {
    const g = A.MODULES[d.mod].group;
    return g === 'powertrain' || (g === 'body' && V.isReady() && stateFresh());
  };

  function put(d, bytes) {
    V.live[d.key] = A.decode(d, bytes);
    V.stamp[d.key] = Date.now();
    V.fails[d.key] = 0;
  }
  function miss(d, r) {
    const n = (V.fails[d.key] = (V.fails[d.key] || 0) + 1);
    V.lastError = (r && r.error) || 'NO DATA';
    if (d.key === 'carState') V.live.carState = null; // unknown state: body modules stay closed
    if (n >= 3) { V.live[d.key] = null; V.stamp[d.key] = Date.now() + 30000; } // back off unsupported IDs
    else V.stamp[d.key] = Date.now();
  }
  const idAt = (data, p) => A.hex(data[p]) + A.hex(data[p + 1]);

  async function readGroup(mod, defs) {
    const m = A.MODULES[mod];
    const single = [];
    const known = [];
    for (const d of defs) {
      if (d.mode01) {
        const r = await V.elm.request(mod, '01' + d.id);
        if (r.ok && r.data[0] === 0x41 && r.data.length >= 3) put(d, r.data.slice(2)); else miss(d, r);
      } else if (!m.single && V.lens[d.key]) known.push(d);
      else single.push(d);
    }
    // Up to three IDs fit in one single-frame request once each reply length has been learned.
    // Cell voltages travel two at a time together with the pack voltage, so every cell gets a
    // reference taken at the same instant. That cancels load changes during the 96-cell sweep.
    const chunks = [];
    const pv = A.DID.packV;
    const cellDefs = known.filter((d) => d.cell);
    const rest = known.filter((d) => !d.cell);
    if (cellDefs.length && V.lens.packV && mod === pv.mod) {
      for (let i = 0; i < cellDefs.length; i += 2) chunks.push(cellDefs.slice(i, i + 2).concat(pv));
    } else rest.push(...cellDefs);
    for (let i = 0; i < rest.length; i += 3) chunks.push(rest.slice(i, i + 3));
    for (const chunk of chunks) {
      const paired = chunk.some((d) => d.cell) && chunk[chunk.length - 1] === pv;
      if (chunk.length === 1) { single.push(chunk[0]); continue; }
      const r = await V.elm.request(mod, '22' + chunk.map((d) => d.id).join(''));
      let ok = r.ok && r.data[0] === 0x62, p = 1;
      if (ok) {
        for (const d of chunk) {
          const L = V.lens[d.key];
          if (p + 2 + L > r.data.length || idAt(r.data, p) !== d.id) { ok = false; break; }
          p += 2 + L;
        }
        ok = ok && p === r.data.length;
      }
      if (ok) {
        p = 1;
        for (const d of chunk) { const L = V.lens[d.key]; put(d, r.data.slice(p + 2, p + 2 + L)); p += 2 + L; }
        if (paired) chunk.forEach((d) => { if (d.cell) V.cellRef[d.cell] = V.live.packV / 96; });
      } else chunk.forEach((d) => { delete V.lens[d.key]; if (!(paired && d === pv)) single.push(d); });
    }
    for (const d of single) {
      if (!V.elm) return;
      const r = await V.elm.request(mod, '22' + d.id);
      if (r.ok && r.data[0] === 0x62 && r.data.length > 3 && idAt(r.data, 1) === d.id) {
        V.lens[d.key] = r.data.length - 3;
        put(d, r.data.slice(3));
        if (d.cell) V.cellRef[d.cell] = null;
      } else miss(d, r);
    }
  }

  /* Re-read the car state when it is older than 1.5 s. Body modules are never touched on a stale state. */
  V.freshState = async () => {
    if (V.elm && Date.now() - (V.stamp.carState || 0) > 1500) await readGroup('DA', [A.DID.carState]);
    return V.live.carState;
  };

  V.readKeys = async (keys) => {
    // The car state always goes first: it decides whether body modules may be read at all.
    const wantsBody = keys.some((k) => A.DID[k] && A.MODULES[A.DID[k].mod].group === 'body');
    if (keys.includes('carState')) { await readGroup('DA', [A.DID.carState]); keys = keys.filter((k) => k !== 'carState'); }
    else if (wantsBody) await V.freshState();
    const groups = new Map();
    for (const k of keys) {
      const d = A.DID[k];
      if (!d) continue;
      if (!readable(d)) { V.live[k] = null; continue; }
      if (!groups.has(d.mod)) groups.set(d.mod, []);
      groups.get(d.mod).push(d);
    }
    for (const [mod, defs] of groups) { if (!V.elm) return; await readGroup(mod, defs); }
  };
  /* Read now, outside the polling plan (used by Full Check and refresh buttons). */
  V.refresh = async (keys) => { keys.forEach((k) => { V.fails[k] = 0; }); await V.readKeys(keys); derive(); A.emit('data'); };

  V.exclusive = async (fn) => { V.suspended++; try { return await fn(); } finally { V.suspended--; } };

  /* ---------- Live polling ---------- */
  V.setPlan = (fn, burst) => { V.plan = fn; V.burst = burst || 9; };
  V.startLive = () => {
    if (V.state !== 'on' || V.polling) return;
    V.polling = true; V.idleSince = null; V.lastT = null;
    A.emit('conn');
    loop();
  };
  V.stopLive = () => { V.polling = false; V.lastT = null; A.emit('conn'); };

  async function loop() {
    const mine = V.elm;
    while (V.polling && V.elm === mine) {
      if (V.suspended) { await A.sleep(120); continue; }
      try { await pollOnce(); }
      catch (e) { V.lastError = e.message; await A.sleep(400); }
      if (V.elm !== mine) return;
      derive();
      A.emit('data');
      await A.sleep(Math.max(15, +A.settings.pollGap || 60));
    }
  }
  async function pollOnce() {
    const now = Date.now();
    // Always read the car state; in Ready also the three values the trip computer needs,
    // so the trip counts on every screen and not only on Drive.
    const base = [['carState', 2000]];
    if (V.isReady()) base.push(['speed', 1000], ['packV', 1000], ['current', 1000]);
    const plan = base.concat(V.plan ? V.plan() : []);
    const seen = new Set();
    const fast = [], slow = [];
    for (const [k, age] of plan) {
      if (seen.has(k)) continue;
      seen.add(k);
      if (now - (V.stamp[k] || 0) < age) continue;
      (age <= 1000 ? fast : slow).push(k);
    }
    const t0 = performance.now();
    const before = V.stamp.carState;
    await V.readKeys(fast.concat(slow.slice(0, V.burst)));
    if (V.stamp.carState !== before || fast.length) {
      const online = (V.fails.carState || 0) === 0 && V.live.carState != null;
      if (online !== V.carOnline) { V.carOnline = online; A.emit('conn'); }
    }
    const n = fast.length + Math.min(slow.length, V.burst);
    if (n) V.latency = (performance.now() - t0) / n;
    guardSleep();
  }
  /* Continuous polling keeps the car awake. When it is parked and not charging, stop after a while. */
  function guardSleep() {
    const limit = +A.settings.sleepGuardMin || 0;
    if (!limit || !V.carOnline || V.isReady() || V.isCharging()) { V.idleSince = null; return; }
    if (!V.idleSince) { V.idleSince = Date.now(); return; }
    if (Date.now() - V.idleSince > limit * 60000) {
      V.stopLive();
      A.emit('notice', { text: 'Live reading paused after ' + limit + ' minutes parked, so the car can sleep and spare its 12 V battery.', kind: 'warn' });
    }
  }

  /* ---------- Derived values and trip computer ---------- */
  function efficiency() {
    const t = V.trip;
    if (A.settings.rangeMode === 'trip' && t.dist > 5 && t.energy > 0.5) return A.clamp(t.dist / t.energy, 2.5, 10);
    return +A.settings.consumption || 5.4;
  }
  /* ---------- Vehicle variant: chosen in Settings, or read from the car (Auto) ----------
     Pack size comes from the car's own figures: energy remaining divided by state of charge
     gives the usable capacity, which is near 63 kWh or near 87 kWh. The drivetrain is not
     reported in any decoded value, so Auto leaves it unknown rather than guessing. */
  const DET_KEY = 'ariya.vehicle.v1';
  const savedVariant = () => { const d = A.store.get(DET_KEY, null); return { battery: d && (d.battery === 63 || d.battery === 87) ? d.battery : null, est: null }; };
  V.detected = savedVariant();
  V.batteryKwh = () => (A.settings.battery === 'auto' ? V.detected.battery : +A.settings.battery);
  V.drivetrain = () => (A.settings.drivetrain === 'auto' ? null : A.settings.drivetrain);
  V.variantText = () => [V.batteryKwh() ? V.batteryKwh() + ' kWh' : '', V.drivetrain() || ''].filter(Boolean).join(' ');
  function detectVariant(L, has) {
    if (!has('energy') || !has('soc') || L.soc < 8) return;
    if (L.soc < 20 && V.detected.battery != null) return;       // the ratio is less exact near empty
    const est = L.energy / (L.soc / 100);
    if (!(est > 40 && est < 110)) return;
    const kwh = est < 72 ? 63 : 87;
    V.detected.est = est;
    if (kwh !== V.detected.battery) {
      V.detected.battery = kwh;
      if (!V.sim) A.store.set(DET_KEY, { battery: kwh });
      A.emit('variant');
    }
  }

  function derive() {
    const L = V.live;
    const has = (k) => L[k] != null && isFinite(L[k]);
    detectVariant(L, has);
    L.power = has('packV') && has('current') ? (L.packV * L.current) / 1000 : null;
    L.spread = has('cellMaxV') && has('cellMinV') ? (L.cellMaxV - L.cellMinV) * 1000 : null;
    L.range = has('energy') ? L.energy * efficiency() : null;
    L.effUsed = efficiency();
    if (L.power != null) {
      if (L.power >= 0) L.powerPct = has('dischMax') && L.dischMax > 0 ? A.clamp((L.power / L.dischMax) * 100, 0, 100) : null;
      else L.powerPct = has('regenMax') && L.regenMax > 0 ? -A.clamp((-L.power / L.regenMax) * 100, 0, 100) : null;
    } else L.powerPct = null;
    L.chargeKW = L.power != null && L.carState === 1 ? Math.max(0, -L.power) : null;
    if (L.chargeKW > 0.3 && has('energy') && has('soc') && L.soc > 1) {
      const full = (L.energy / L.soc) * 100;
      L.timeToFull = Math.max(0, full - L.energy) / L.chargeKW;
    } else L.timeToFull = null;
    L.pilotAmps = has('pilotDuty') ? (L.pilotDuty >= 10 && L.pilotDuty <= 85 ? L.pilotDuty * 0.6 : L.pilotDuty > 85 && L.pilotDuty <= 96 ? (L.pilotDuty - 64) * 2.5 : null) : null;
    L.chargeEff = has('obcW') && has('acKW') && L.acKW > 0.5 ? (L.obcW / 1000 / L.acKW) * 100 : null;

    // Trip computer: integrate distance and energy while the car is in Ready.
    const now = performance.now();
    if (V.lastT != null && V.polling) {
      const dt = Math.min(3, (now - V.lastT) / 1000);
      // Distance and energy are counted together, and only from values read just now,
      // so the average stays true whichever screen is open.
      const fresh = (k) => has(k) && Date.now() - (V.stamp[k] || 0) < 5000;
      if (V.isReady() && dt > 0 && fresh('speed') && fresh('packV') && fresh('current')) {
        const t = V.trip;
        t.dist += (L.speed * dt) / 3600;
        if (L.speed > 0.5) t.moving += dt;
        t.energy += (L.power * dt) / 3600;
      }
    }
    V.lastT = now;
    const t = V.trip;
    L.tripDist = t.dist; L.tripTime = t.moving; L.tripEnergy = t.energy;
    L.tripEff = t.dist > 0.05 && t.energy > 0.01 ? t.dist / t.energy : null;
    L.tripAvg = t.moving > 3 ? t.dist / (t.moving / 3600) : null;

    const sec = Math.floor(Date.now() / 1000);
    if (V.state === 'on' && sec !== V.histSec && has('soc')) {
      V.histSec = sec;
      V.history.push({ t: Date.now(), soc: L.soc, power: L.power, speed: L.speed });
      if (V.history.length > 3600) V.history.shift();
      if (sec % 15 === 0) A.store.set(TRIP_KEY, V.trip);
    }
  }
  V.derive = derive;

  /* Cell statistics. Deviations use the pack voltage captured with each cell where available;
     highest, lowest and spread come from the battery controller's own snapshot (9007-900A). */
  V.cellStats = () => {
    const L = V.live;
    const v = A.CELL_KEYS.map((k) => L[k]);
    const n = v.filter((x) => x != null && x > 0.5).length;
    const bms = L.cellMaxV != null && L.cellMinV != null;
    if (n < 96) return { v, n, bms, spread: bms ? (L.cellMaxV - L.cellMinV) * 1000 : null, hiN: L.cellMaxN, loN: L.cellMinN };
    const mean = v.reduce((a, x) => a + x, 0) / 96;
    let dev = v.map((x, i) => (x - (V.cellRef[i + 1] || mean)) * 1000);
    const bias = dev.reduce((a, x) => a + x, 0) / 96;
    dev = dev.map((d) => d - bias);
    let hi = 0, lo = 0;
    dev.forEach((d, i) => { if (d > dev[hi]) hi = i; if (d < dev[lo]) lo = i; });
    const avg = L.packV != null ? L.packV / 96 : mean;
    return {
      v, n, bms, dev, avg,
      sd: Math.sqrt(dev.reduce((a, d) => a + d * d, 0) / 96),
      compensated: A.CELL_KEYS.every((k, i) => V.cellRef[i + 1]),
      hiN: bms && L.cellMaxN ? L.cellMaxN : hi + 1, loN: bms && L.cellMinN ? L.cellMinN : lo + 1,
      hiV: bms ? L.cellMaxV : avg + dev[hi] / 1000, loV: bms ? L.cellMinV : avg + dev[lo] / 1000,
      spread: bms ? (L.cellMaxV - L.cellMinV) * 1000 : dev[hi] - dev[lo],
    };
  };
  V.resetTrip = () => { V.trip = newTrip(); A.store.set(TRIP_KEY, V.trip); derive(); A.emit('data'); };

  /* ---------- Trouble codes (service 19 02, read-only) ---------- */
  V.readDtc = async (modId) => {
    const m = A.MODULES[modId];
    if (m.group !== 'powertrain' && (await V.freshState()) !== 5) return { mod: modId, status: 'skipped', t: Date.now() };
    let r;
    try { r = await V.elm.request(modId, '1902FF'); } catch (e) { return { mod: modId, status: 'silent', error: e.message, t: Date.now() }; }
    if (!r.ok || r.data[0] !== 0x59) return { mod: modId, status: r.nrc != null ? 'unsupported' : 'silent', error: r.error, t: Date.now() };
    const all = [];
    for (let i = 3; i + 3 < r.data.length; i += 4) {
      all.push({ code: A.dtcCode(r.data[i], r.data[i + 1]), ft: r.data[i + 2], status: r.data[i + 3] });
    }
    return { mod: modId, status: 'ok', all, dtcs: all.filter((x) => A.dtcIsFault(x.status)), t: Date.now() };
  };
  V.scanDtc = (mods, onProgress) => V.exclusive(async () => {
    await V.readKeys(['carState']);
    const list = mods || A.MODULE_LIST.map((m) => m.id);
    for (let i = 0; i < list.length; i++) {
      if (!V.elm) break;
      if (onProgress) onProgress(i, list.length, list[i]);
      V.dtc[list[i]] = await V.readDtc(list[i]);
      A.emit('dtc');
    }
    if (onProgress) onProgress(list.length, list.length, null);
    return V.dtc;
  });
  V.faultCount = () => Object.values(V.dtc).reduce((n, r) => n + (r.dtcs ? r.dtcs.length : 0), 0);

  /* ---------- Console ---------- */
  V.consoleSend = async (modId, text) => {
    const raw = text.trim();
    if (!V.elm) return { lines: ['Not connected.'], error: true };
    if (/^(AT|ST)/i.test(raw)) return { lines: await V.elm.raw(raw, 'user') };
    const hex = raw.replace(/\s+/g, '').toUpperCase();
    if (!/^([0-9A-F]{2})+$/.test(hex)) return { lines: ['Enter an AT command or hex bytes, for example 22 9002.'], error: true };
    if (A.MODULES[modId] && A.MODULES[modId].group !== 'powertrain') await V.freshState();
    const block = V.policy(modId, hex);
    if (block) return { lines: [block], error: true };
    const r = await V.elm.request(modId, hex, 'user');
    if (!r.ok) return { lines: [r.error], error: true };
    const out = { lines: [], data: r.data, ms: r.ms };
    if (r.data[0] === 0x62 && hex.length === 6) {
      const d = A.DID_LIST.find((x) => x.mod === modId && x.id === hex.slice(2) && !x.mode01);
      if (d) out.decoded = d.name + ': ' + A.format(A.decode(d, r.data.slice(3)), d.fmt) + (A.unitOf(d) ? ' ' + A.unitOf(d) : '');
    }
    if (r.data[0] === 0x41 && hex.length === 4) {
      const d = A.DID_LIST.find((x) => x.mod === modId && x.mode01 && x.id === hex.slice(2));
      if (d) out.decoded = d.name + ': ' + A.format(A.decode(d, r.data.slice(2)), d.fmt) + (A.unitOf(d) ? ' ' + A.unitOf(d) : '');
    }
    if (r.data[0] === 0x59 && r.data[1] === 0x02) {
      const list = [];
      for (let i = 3; i + 3 < r.data.length; i += 4) {
        const st = r.data[i + 3];
        list.push(A.dtcCode(r.data[i], r.data[i + 1]) + '-' + A.hex(r.data[i + 2]) + ' (' + (A.dtcIsFault(st) ? A.dtcStatus(st).map((x) => x[0]).join(', ') : 'not a fault, status ' + A.hex(st)) + ')');
      }
      out.decoded = list.length ? list.join(' \u00b7 ') : 'No trouble codes stored';
    }
    return out;
  };

  V.simScenario = (sc) => { A.settings.simScenario = sc; A.saveSettings(); if (V.simRef) V.simRef.setScenario(sc); };
})();
