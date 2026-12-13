/* Nissan ARIYA by CDAV.IO — core: events, settings, units, formatting */
(function () {
  'use strict';
  const A = (window.ARIYA = window.ARIYA || {});
  A.VERSION = '1.0.0';

  /* ---------- Events ---------- */
  const listeners = {};
  A.on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); return () => A.off(ev, fn); };
  A.off = (ev, fn) => { listeners[ev] = (listeners[ev] || []).filter((f) => f !== fn); };
  A.emit = (ev, data) => {
    (listeners[ev] || []).slice().forEach((fn) => { try { fn(data); } catch (e) { console.error('[' + ev + ']', e); } });
  };

  /* ---------- Settings ---------- */
  const KEY = 'ariya.settings.v2';
  const DEFAULTS = {
    battery: 'auto',        // auto (read from the car), or usable kWh: 63 or 87
    drivetrain: 'auto',     // auto, FWD or e-4ORCE
    dist: 'km',             // km | mi
    temp: 'C',              // C | F
    press: 'bar',           // bar | psi | kPa
    pollGap: 60,            // ms pause between polling cycles
    rangeMode: 'trip',      // trip | fixed
    consumption: 5.4,       // km per kWh used for the range estimate
    sleepGuardMin: 10,      // pause polling after N minutes parked (0 = never)
    simScenario: 'drive',   // drive | ac | dc | parked
    simSoc: 72,
    wifiHost: '192.168.0.10',
    wifiPort: 35000,
    baud: 0,                // 0 = automatic
    consoleLive: false,
    driveTiles: { motion: true, motor: true, temps: true, climate: true, aux: true, car: true },
  };
  function load() {
    let s = {};
    try { s = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { s = {}; }
    const out = Object.assign({}, DEFAULTS, s);
    out.driveTiles = Object.assign({}, DEFAULTS.driveTiles, s.driveTiles || {});
    return out;
  }
  A.settings = load();
  A.DEFAULTS = DEFAULTS;
  A.saveSettings = () => {
    try { localStorage.setItem(KEY, JSON.stringify(A.settings)); } catch (e) { /* storage unavailable */ }
    A.emit('settings');
  };
  A.resetSettings = () => { A.settings = JSON.parse(JSON.stringify(DEFAULTS)); A.saveSettings(); };
  A.store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
  };

  /* ---------- Enumerations (from the Open Ariya reference) ---------- */
  A.ENUMS = {
    carState: { 0: 'Off', 1: 'Charging', 4: 'Awake', 5: 'Ready', 6: 'Off · DC/DC running' },
    powerState: { 0: 'Off', 1: 'Charging', 3: 'Ready' },
    gear: { 0: 'P', 1: 'R', 2: 'N', 3: 'D', 8: 'B' },
    driveMode: { 0: 'Standard', 1: 'Eco', 2: 'Sport' },
    chgType: { 0: 'None', 1: 'AC', 2: 'AC (isolated)', 3: 'DC CHAdeMO', 4: 'DC CCS' },
    dcdc: { 0: 'Initialising', 1: 'Standby', 2: 'Running', 3: 'Fault' },
    pump: { 0: 'OK', 1: 'Stall', 2: 'Over-temperature', 3: 'Temperature warning', 4: 'Voltage error', 5: 'Dry run', 6: 'No feed' },
    hpMode: { 1: 'Cooling', 2: 'Dehumidify + heat (series)', 3: 'Dehumidify + heat (parallel)', 4: 'Heating', 5: 'De-ice', 6: 'Standby' },
    battCond: { 0: 'Blowing', 1: 'Cooling', 2: 'Heating', 3: 'None' },
    invState: { 0: 'Off', 1: 'Awake', 3: 'Ready' },
    obc: { 1: 'Charging', 4: 'Not charging' },
    door: { 1: 'Closed', 2: 'Open' },
    window: { 1: 'Closed', 5: 'Partly open', 7: 'Fully open' },
    heat: { 0: 'Off', 1: 'Low', 2: 'Medium', 3: 'High' },
    hood: { 0: 'Closed', 1: 'Open' },
    hoodIpdm: { 0: 'Unavailable', 1: 'Open', 2: 'Closed' },
    lock: { 0: 'Unlocked', 128: 'Locked' },
    plug: { 0: 'Unplugged', 1: 'Plugged in' },
    onoff: { 0: 'Off', 1: 'On' },
    yesno: { 0: 'No', 1: 'Yes' },
    shutter: { 0: 'None', 1: 'Open', 2: 'Close' },
    chgDisp: { 0: 'Idle', 3: 'Charging', 6: 'Off · DC/DC running' },
    plugStatus: { 0: 'Absent', 4: 'Locked' },
    intake: { 1: 'Fresh air', 2: 'Recirculation' },
  };

  /* ---------- Units ---------- */
  const S = () => A.settings;
  A.unit = (kind) => {
    switch (kind) {
      case 'temp': return S().temp === 'F' ? '°F' : '°C';
      case 'dist': return S().dist;
      case 'speed': return S().dist === 'mi' ? 'mph' : 'km/h';
      case 'eff': return S().dist === 'mi' ? 'mi/kWh' : 'km/kWh';
      case 'press': return S().press;
      default: return kind || '';
    }
  };
  A.conv = {
    temp: (c) => (S().temp === 'F' ? c * 9 / 5 + 32 : c),
    dist: (km) => (S().dist === 'mi' ? km * 0.621371 : km),
    press: (bar) => (S().press === 'psi' ? bar * 14.5038 : S().press === 'kPa' ? bar * 100 : bar),
  };

  const DASH = '—';
  const nf = {};
  A.num = (v, d) => {
    if (v == null || !isFinite(v)) return DASH;
    d = d || 0;
    const f = nf[d] || (nf[d] = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }));
    const out = f.format(v);
    return out === '-0' ? '0' : out;
  };
  A.clock = (sec) => {
    if (sec == null || !isFinite(sec)) return '0:00:00';
    sec = Math.max(0, Math.floor(sec));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  };
  A.duration = (hours) => {
    if (hours == null || !isFinite(hours) || hours < 0) return DASH;
    const m = Math.round(hours * 60);
    return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') + ' min';
  };

  /* Format spec: n0..n3 number, t0/t1 temperature, d0/d1 distance, s0 speed, p pressure,
     e:<enum> enumeration, time (seconds → h:mm:ss), dur (hours → h min) */
  A.format = (v, spec) => {
    if (v == null || (typeof v === 'number' && !isFinite(v))) return DASH;
    spec = spec || 'n0';
    if (spec[0] === 'e' && spec[1] === ':') {
      const en = A.ENUMS[spec.slice(2)] || {};
      return en[v] != null ? en[v] : String(v);
    }
    if (spec === 'time') return A.clock(v);
    if (spec === 'dur') return A.duration(v);
    if (spec === 'p') return A.num(A.conv.press(v), S().press === 'bar' ? 2 : S().press === 'psi' ? 1 : 0);
    const d = +spec.slice(1) || 0;
    switch (spec[0]) {
      case 't': return A.num(A.conv.temp(v), d);
      case 'd': return A.num(A.conv.dist(v), d);
      case 's': return A.num(A.conv.dist(v), d);
      default: return A.num(v, d);
    }
  };

  /* ---------- Small helpers ---------- */
  A.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  A.clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  A.hex = (n, w) => n.toString(16).toUpperCase().padStart(w || 2, '0');
  A.bytesToHex = (b, sep) => Array.from(b, (x) => A.hex(x)).join(sep == null ? ' ' : sep);
  A.hexToBytes = (s) => {
    s = s.replace(/[^0-9a-fA-F]/g, '');
    const out = new Uint8Array(s.length >> 1);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(s.substr(i * 2, 2), 16);
    return out;
  };
  A.download = (name, text, type) => {
    const url = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };
  A.stampName = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
  A.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})();
