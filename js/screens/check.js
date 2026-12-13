/* Nissan ARIYA by CDAV.IO — Full Check: a complete read-only health report */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;
  const C = 2 * Math.PI * 58;
  let running = false, step = 0, result = null;

  const L = () => V.live;
  const has = (k) => L()[k] != null && isFinite(L()[k]);
  const f = (k, spec, unit) => (has(k) ? A.format(L()[k], spec) + (unit ? ' ' + unit : '') : '—');
  const tU = () => A.unit('temp');
  const it = (l, v, s, n) => ({ l, v, s, n: n || '' });
  const grade = (k, pass, warn) => (!has(k) ? 'skip' : pass(L()[k]) ? 'pass' : warn(L()[k]) ? 'warn' : 'fail');
  const NA = 'Not reported by this car';

  const SECTIONS = [
    {
      id: 'link', name: 'Adapter and communication', icon: 'plug',
      async run() {
        const volt = await V.elm.voltage().catch(() => null);
        let ms = null;
        const t0 = performance.now();
        let ok = 0;
        for (let i = 0; i < 5; i++) { const r = await V.elm.request('DA', '223315').catch(() => null); if (r && r.ok) ok++; }
        if (ok) ms = (performance.now() - t0) / 5;
        return [
          it('Adapter', V.info.version || '—', 'info', V.label),
          it('Voltage at the OBD port', volt ? A.num(volt, 1) + ' V' : '—', !volt ? 'skip' : volt >= 11.9 ? 'pass' : 'warn', !volt ? '' : volt >= 12.9 ? 'DC/DC converter is running' : volt >= 11.9 ? '12 V battery at rest' : '12 V battery is low'),
          it('Reply reliability', ok + ' of 5', ok === 5 ? 'pass' : ok >= 3 ? 'warn' : 'fail', ok === 5 ? '' : 'Some requests went unanswered'),
          it('Response time', ms ? A.num(ms, 0) + ' ms' : '—', !ms ? 'skip' : ms < 150 ? 'pass' : 'warn', !ms ? '' : ms < 150 ? 'Fast enough for live driving data' : 'Slow adapter: live values will lag'),
        ];
      },
    },
    {
      id: 'state', name: 'Vehicle state', icon: 'car',
      keys: ['carState', 'powerState', 'odo', 'odoInv', 'readyCount', 'wakeCount', 'outT', 'hood'],
      run() {
        const agree = has('odo') && has('odoInv') && L().odoInv > 0 ? Math.abs(L().odo - L().odoInv) : null;
        return [
          it('Car state', f('carState', 'e:carState'), 'info', V.isReady() ? 'All modules can be read' : 'Body and safety modules are read only in Ready'),
          it('Odometer', f('odo', 'd0', A.unit('dist')), has('odo') ? 'info' : 'skip', 'From the battery controller'),
          it('Odometer agreement', agree == null ? '—' : A.format(agree, 'd1') + ' ' + A.unit('dist') + ' apart', agree == null ? 'skip' : agree <= 2 ? 'pass' : 'warn', agree == null ? 'Inverter odometer not available' : agree <= 2 ? 'Battery controller and inverter agree' : 'Modules disagree: a unit may have been replaced'),
          it('Ready starts', f('readyCount', 'n0'), 'info'),
          it('Wakes', f('wakeCount', 'n0'), 'info'),
          it('Hood', f('hood', 'e:hood'), !has('hood') ? 'skip' : L().hood === 0 ? 'pass' : 'warn', has('hood') && L().hood ? 'Reads open until fully latched' : ''),
          it('Outside temperature', f('outT', 't1', tU()), 'info'),
        ];
      },
    },
    {
      id: 'battery', name: 'Traction battery', icon: 'battery',
      keys: ['soc', 'socBms', 'soh', 'sohE', 'energy', 'packV', 'current', 'cellMaxV', 'cellMinV', 'cellMaxN', 'cellMinN', 'tAvg', 'tMin', 'tMax', 'coolant',
        'socWeak', 'socStrong', 'rChg', 'rDis', 'chgFull', 'chgPart', 'balAh', 'dischMax', 'chgMax'].concat(A.CELL_KEYS),
      run() {
        const rest = Math.abs(L().current || 0) < 5;
        const cs = V.cellStats();
        const cells = { length: cs.n };
        const spread = cs.spread, lo = cs.loN, hi = cs.hiN;
        const lim = rest ? [20, 40] : [40, 80];
        const gap = has('socWeak') && has('socStrong') ? L().socStrong - L().socWeak : null;
        const glim = rest ? [2, 5] : [5, 8];
        const tSpread = has('tMax') && has('tMin') ? L().tMax - L().tMin : null;
        const tOk = tSpread != null && L().tMax < 45 && L().tMin > -20;
        return [
          it('State of health', f('soh', 'n1', '%'), grade('soh', (v) => v >= 88, (v) => v >= 78), has('soh') ? 'The car’s own figure; it includes an age calculation' : NA),
          it('Energy health (SOH-E)', f('sohE', 'n1', '%'), grade('sohE', (v) => v >= 88, (v) => v >= 78)),
          it('Charge', f('soc', 'n1', '%') + ' · ' + f('energy', 'n1', 'kWh'), 'info', 'Battery controller reads ' + f('socBms', 'n1', '%')),
          it('Cells read', cells.length + ' of 96', cells.length === 96 ? 'pass' : cells.length ? 'warn' : 'skip', cells.length === 96 ? 'Pack at ' + f('packV', 'n1', 'V') : 'Some cell voltages were not returned'),
          it('Cell spread', spread == null ? '—' : A.num(spread, 0) + ' mV', spread == null ? 'skip' : spread <= lim[0] ? 'pass' : spread <= lim[1] ? 'warn' : 'fail',
            spread == null ? '' : 'Cell ' + lo + ' lowest, cell ' + hi + ' highest · ' + (rest ? 'at rest' : 'under load, so limits are relaxed')),
          it('Weakest to strongest cell', gap == null ? '—' : A.num(gap, 1) + ' points', gap == null ? 'skip' : gap <= glim[0] ? 'pass' : gap <= glim[1] ? 'warn' : 'fail', gap == null ? '' : 'State-of-charge gap between the two cells'),
          it('Pack temperature', has('tMin') ? A.format(L().tMin, 't1') + ' to ' + A.format(L().tMax, 't1') + ' ' + tU() : '—', tSpread == null ? 'skip' : tOk && tSpread <= 5 ? 'pass' : tOk && tSpread <= 9 ? 'warn' : 'fail',
            tSpread == null ? '' : 'Coolant ' + f('coolant', 't1', tU())),
          it('Pack resistance', has('rDis') ? f('rDis', 'n1', 'mΩ') + ' out · ' + f('rChg', 'n1', 'mΩ') + ' in' : '—', has('rDis') ? 'info' : 'skip', 'Rises with age and falls with temperature'),
          it('Charge history', has('chgFull') ? f('chgFull', 'n0') + ' complete · ' + f('chgPart', 'n0') + ' partial' : '—', has('chgFull') ? 'info' : 'skip', has('balAh') ? f('balAh', 'n0', 'Ah') + ' moved by balancing' : ''),
          it('Power available', f('dischMax', 'n0', 'kW'), has('dischMax') ? 'info' : 'skip', 'Fast-charge limit now ' + f('chgMax', 'n0', 'kW')),
        ];
      },
    },
    {
      id: 'v12', name: '12 V system', icon: 'bolt',
      keys: ['v12', 'dcdcState', 'dcdcSet', 'dcdcA', 'dcdcT', 'v12Batt', 'soc12', 'a12Batt', 't12Batt'],
      run() {
        const fed = V.isReady() || V.isCharging() || L().dcdcState === 2;
        const v = L().v12;
        const sv = !has('v12') ? 'skip' : fed ? (v >= 12.9 && v <= 15 ? 'pass' : 'warn') : v >= 12.2 ? 'pass' : v >= 11.8 ? 'warn' : 'fail';
        return [
          it('Supply voltage', f('v12', 'n2', 'V'), sv, !has('v12') ? '' : fed ? 'DC/DC converter is feeding the 12 V system' : 'Battery at rest, DC/DC off'),
          it('DC/DC converter', f('dcdcState', 'e:dcdc'), !has('dcdcState') ? 'skip' : L().dcdcState === 3 ? 'fail' : 'pass', has('dcdcSet') ? 'Set point ' + f('dcdcSet', 'n2', 'V') + ' · ' + f('dcdcA', 'n0', 'A') : ''),
          it('DC/DC temperature', f('dcdcT', 't0', tU()), grade('dcdcT', (x) => x < 90, (x) => x < 110)),
          it('12 V battery gauge', f('soc12', 'n0', '%'), !V.isReady() ? 'skip' : grade('soc12', (x) => x >= 60, (x) => x >= 40), V.isReady() ? 'Estimated by the power distribution module' : 'Read in Ready only'),
          it('12 V battery current', f('a12Batt', 'n1', 'A'), V.isReady() && has('a12Batt') ? 'info' : 'skip', V.isReady() ? 'Positive means charging' : 'Read in Ready only'),
        ];
      },
    },
    {
      id: 'charge', name: 'Charging system', icon: 'plug',
      keys: ['plugged', 'chgType', 'obcState', 'acV', 'acA', 'acKW', 'obcW', 'pilotDuty', 'proxV', 'chgStarts', 'timerWait', 'packV', 'current'],
      run() {
        V.derive();
        const ac = V.isCharging() && (L().chgType === 1 || L().chgType === 2);
        const px = L().proxV, plugged = L().plugged === 1;
        const out = [
          it('Charge cable', f('plugged', 'e:plug'), has('plugged') ? 'info' : 'skip', has('timerWait') && L().timerWait ? 'Waiting for the charge timer' : ''),
          it('Proximity signal', f('proxV', 'n2', 'V'), !has('proxV') || !has('plugged') ? 'skip' : (plugged ? px < 2.6 : px > 3.4) ? 'pass' : 'warn', has('proxV') ? (plugged ? 'Connector detected' : 'No connector, as expected') : ''),
          it('On-board charger', f('obcState', 'e:obc'), has('obcState') ? 'info' : 'skip', 'Charge type: ' + f('chgType', 'e:chgType')),
        ];
        if (ac) {
          out.push(
            it('Wall supply', f('acV', 'n0', 'V') + ' · ' + f('acA', 'n1', 'A'), grade('acV', (v) => (v >= 195 && v <= 255) || (v >= 100 && v <= 130), (v) => v > 80), 'Station offers ' + f('pilotAmps', 'n0', 'A')),
            it('Charging efficiency', f('chargeEff', 'n0', '%'), grade('chargeEff', (v) => v >= 88, (v) => v >= 80), f('acKW', 'n2', 'kW') + ' from the wall, ' + (has('obcW') ? A.num(L().obcW / 1000, 2) : '—') + ' kW from the charger'));
        } else out.push(it('AC charging values', '—', 'skip', 'Shown while the car charges on AC'));
        out.push(it('Charge sessions started', f('chgStarts', 'n0'), has('chgStarts') ? 'info' : 'skip'));
        return out;
      },
    },
    {
      id: 'motor', name: 'Motor and inverter', icon: 'gauge',
      keys: ['invState', 'motorT', 'rotorT', 'invT', 'ph1', 'ph2', 'ph3', 'ph4', 'ph5', 'ph6', 'pumpState', 'invCoolT'],
      run() {
        const ph = ['ph1', 'ph2', 'ph3', 'ph4', 'ph5', 'ph6'].map((k) => L()[k]).filter((x) => x != null);
        const pMax = ph.length ? Math.max(...ph) : null, pSp = ph.length ? pMax - Math.min(...ph) : null;
        return [
          it('Inverter', f('invState', 'e:invState'), has('invState') ? 'info' : 'skip'),
          it('Motor temperature', f('motorT', 't0', tU()), grade('motorT', (v) => v < 120, (v) => v < 150), has('rotorT') ? 'Rotor estimate ' + f('rotorT', 't0', tU()) : ''),
          it('Power modules', pMax == null ? '—' : A.format(pMax, 't0') + ' ' + tU() + ' hottest', pMax == null ? 'skip' : pMax < 90 && pSp <= 12 ? 'pass' : pMax < 110 ? 'warn' : 'fail', pMax == null ? '' : ph.length + ' sensors, ' + A.num(pSp * (A.settings.temp === 'F' ? 1.8 : 1), 0) + ' ' + tU() + ' apart'),
          it('Coolant pump', f('pumpState', 'e:pump'), !has('pumpState') ? 'skip' : L().pumpState === 0 ? 'pass' : 'fail'),
          it('Power electronics coolant', f('invCoolT', 't0', tU()), grade('invCoolT', (v) => v < 65, (v) => v < 80)),
        ];
      },
    },
    {
      id: 'thermal', name: 'Thermal management and climate', icon: 'thermo',
      keys: ['hpMode', 'compRpm', 'coolant', 'acPress', 'battCond', 'climateW', 'ptcW', 'compW'],
      run() {
        return [
          it('Heat pump', f('hpMode', 'e:hpMode'), has('hpMode') ? 'info' : 'skip', has('compRpm') ? 'Compressor ' + f('compRpm', 'n0', 'rpm') : ''),
          it('Battery coolant', f('coolant', 't1', tU()), grade('coolant', (v) => v > -20 && v < 45, (v) => v > -30 && v < 55)),
          it('Battery conditioning', f('battCond', 'e:battCond'), has('battCond') ? 'info' : 'skip'),
          it('Refrigerant pressure', f('acPress', 'n1', 'bar'), has('acPress') ? 'info' : 'skip', 'Relative pressure'),
          it('Climate power', f('climateW', 'n0', 'W'), has('climateW') ? 'info' : 'skip', has('ptcW') ? 'Heater ' + f('ptcW', 'n0', 'W') + ' · compressor ' + f('compW', 'n0', 'W') : ''),
        ];
      },
    },
    {
      id: 'body', name: 'Body and tires', icon: 'tire',
      keys: ['doorFD', 'doorFP', 'doorRL', 'doorRR', 'winFL', 'winFR', 'winRL', 'winRR', 'tpFL', 'tpFR', 'tpRL', 'tpRR', 'ttW1', 'ttW2', 'ttW3', 'ttW4', 'keyIn'],
      run() {
        if (!V.isReady()) return [it('Body and tires', '—', 'skip', 'Switch the car to Ready and unlock it to include doors, windows and tires')];
        const names = { doorFD: 'driver', doorFP: 'front passenger', doorRL: 'rear left', doorRR: 'rear right', winFL: 'front left', winFR: 'front right', winRL: 'rear left', winRR: 'rear right' };
        const open = (keys, closed) => keys.filter((k) => has(k) && L()[k] !== closed).map((k) => names[k]);
        const d = ['doorFD', 'doorFP', 'doorRL', 'doorRR'], w = ['winFL', 'winFR', 'winRL', 'winRR'];
        const dOpen = open(d, 1), wOpen = open(w, 1);
        const out = [
          it('Doors', !d.some(has) ? '—' : dOpen.length ? dOpen.length + ' open' : 'All closed', !d.some(has) ? 'skip' : dOpen.length ? 'warn' : 'pass', dOpen.join(', ')),
          it('Windows', !w.some(has) ? '—' : wOpen.length ? wOpen.length + ' open' : 'All closed', !w.some(has) ? 'skip' : wOpen.length ? 'warn' : 'pass', wOpen.join(', ')),
        ];
        const tires = [['tpFL', 'Front left'], ['tpFR', 'Front right'], ['tpRL', 'Rear left'], ['tpRR', 'Rear right']];
        const p = tires.map(([k]) => L()[k]).filter((x) => x != null);
        tires.forEach(([k, n]) => out.push(it('Tire, ' + n.toLowerCase(), f(k, 'p', A.unit('press')), grade(k, (v) => v >= 2.2 && v <= 3.0, (v) => v >= 1.9 && v <= 3.3))));
        if (p.length === 4) {
          const diff = Math.max(...p) - Math.min(...p);
          out.push(it('Tire balance', A.format(diff, 'p') + ' ' + A.unit('press') + ' apart', diff <= 0.25 ? 'pass' : 'warn', 'Compare with the pressure label in the driver’s door opening'));
        }
        const tt = ['ttW1', 'ttW2', 'ttW3', 'ttW4'].map((k) => L()[k]).filter((x) => x != null);
        if (tt.length) out.push(it('Tire temperatures', A.format(Math.min(...tt), 't0') + ' to ' + A.format(Math.max(...tt), 't0') + ' ' + tU(), 'info'));
        out.push(it('Key in the cabin', f('keyIn', 'e:yesno'), has('keyIn') ? 'info' : 'skip'));
        return out;
      },
    },
    {
      id: 'dtc', name: 'Trouble codes', icon: 'alert',
      async run() {
        await V.scanDtc(null, () => A.requestUpdate());
        const res = Object.values(V.dtc);
        const answered = res.filter((r) => r.status === 'ok');
        const skipped = res.filter((r) => r.status === 'skipped').length;
        const out = [it('Modules answered', answered.length + ' of ' + A.MODULE_LIST.length, answered.length ? 'info' : 'skip', skipped ? skipped + ' modules need Ready' : '')];
        let n = 0;
        answered.forEach((r) => r.dtcs.forEach((d) => {
          n++;
          out.push(it(d.code + '-' + A.hex(d.ft), A.DTC_TEXT[d.code] || A.DTC_SYSTEM[d.code[0]] + ' fault', d.status & 0x81 ? 'fail' : 'warn', A.MODULES[r.mod].name + ' · ' + A.dtcStatus(d.status).map((s) => s[0]).join(', ')));
        }));
        if (!n && answered.length) out.push(it('Fault memory', 'No trouble codes', 'pass', 'In the modules that answered'));
        return out;
      },
    },
  ];

  async function run() {
    if (running || V.state !== 'on') return;
    running = true; step = 0;
    result = { when: new Date(), sim: V.sim, sections: [] };
    A.refreshActions(); A.requestUpdate();
    try {
      await V.exclusive(async () => {
        await V.refresh(['carState']);
        for (let i = 0; i < SECTIONS.length; i++) {
          if (!V.elm) throw new Error('connection lost');
          const s = SECTIONS[i];
          step = i; A.requestUpdate();
          if (s.keys) await V.refresh(s.keys);
          result.sections.push({ id: s.id, name: s.name, icon: s.icon, items: await s.run() });
        }
      });
      step = SECTIONS.length;
      const c = counts();
      A.toast(c.fail ? 'Full check finished: ' + c.fail + ' item' + (c.fail > 1 ? 's' : '') + ' failed.' : c.warn ? 'Full check finished: ' + c.warn + ' item' + (c.warn > 1 ? 's' : '') + ' to review.' : 'Full check finished. All checks passed.', c.fail ? 'bad' : c.warn ? 'warn' : '');
    } catch (e) { A.toast('Full check stopped: ' + e.message, 'bad'); }
    running = false; A.refreshActions(); A.requestUpdate();
  }
  function counts() {
    const c = { pass: 0, warn: 0, fail: 0, skip: 0, info: 0 };
    if (result) result.sections.forEach((s) => s.items.forEach((i) => c[i.s]++));
    return c;
  }
  const worst = (items) => (items.some((i) => i.s === 'fail') ? 'fail' : items.some((i) => i.s === 'warn') ? 'warn' : items.some((i) => i.s === 'pass') ? 'pass' : 'skip');
  const CHIP = { pass: ['Pass', 'ok'], warn: ['Review', 'warn'], fail: ['Fail', 'bad'], skip: ['Skipped', ''], info: ['Info', 'info'] };

  function report() {
    const c = counts();
    const css = 'body{font:15px/1.5 -apple-system,Helvetica,Arial,sans-serif;color:#10231b;max-width:860px;margin:40px auto;padding:0 24px}h1{font-size:28px;margin:0}h2{font-size:17px;margin:28px 0 6px;border-bottom:2px solid #19a974;padding-bottom:6px}' +
      'table{width:100%;border-collapse:collapse}td{padding:7px 8px;border-bottom:1px solid #e3ece8;vertical-align:top}td:first-child{width:64px}.pass{color:#0e7c55}.warn{color:#a86a00}.fail{color:#c0392b}.skip,.info{color:#6b7d75}' +
      '.s{font-weight:700;text-transform:uppercase;font-size:11px;letter-spacing:.06em}.m{color:#5a6c64}.n{color:#6b7d75;font-size:13px}.sum{display:flex;gap:18px;margin:14px 0;font-weight:600}.foot{margin-top:34px;font-size:12px;color:#6b7d75}';
    let h = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>Nissan Ariya full check</title><style>' + css + '</style></head><body>' +
      '<h1>Nissan Ariya — Full Check</h1><div class="m">' + result.when.toLocaleString('en-GB') + (V.variantText() ? ' · ' + V.variantText() : '') + (result.sim ? ' · TEST MODE, simulated data' : '') + '</div>' +
      '<div class="sum"><span class="pass">' + c.pass + ' passed</span><span class="warn">' + c.warn + ' to review</span><span class="fail">' + c.fail + ' failed</span><span class="skip">' + c.skip + ' skipped</span></div>';
    result.sections.forEach((s) => {
      h += '<h2>' + A.esc(s.name) + '</h2><table>' + s.items.map((i) => '<tr><td class="s ' + i.s + '">' + CHIP[i.s][0] + '</td><td>' + A.esc(i.l) + '</td><td><b>' + A.esc(i.v) + '</b></td><td class="n">' + A.esc(i.n) + '</td></tr>').join('') + '</table>';
    });
    h += '<p class="foot">Generated by Nissan ARIYA by CDAV.IO v' + A.VERSION + '. Read-only diagnostic data from the OBD port. Limits are general guidance, not Nissan specifications, and this report does not replace a workshop inspection. Not affiliated with or endorsed by Nissan.</p></body></html>';
    A.download('ariya-full-check-' + A.stampName() + '.html', h, 'text/html');
    A.toast('Report saved.');
  }

  A.SCREENS.check = {
    title: 'Full Check', icon: 'shield',
    sub() {
      if (running) return 'Checking ' + (SECTIONS[step] ? SECTIONS[step].name.toLowerCase() : '') + '…';
      if (result && !running) return 'Last run ' + result.when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + (result.sim ? ' · simulated data' : '');
      return 'A complete read-only health report, from battery cells to trouble codes';
    },
    plan() { return []; },
    actions() {
      return [
        { label: 'Save report', icon: 'download', disabled: !result || running, fn: report },
        { label: running ? 'Checking…' : result ? 'Run again' : 'Run full check', icon: 'play', cls: 'primary', disabled: running || V.state !== 'on', fn: run },
      ];
    },
    mount(root) {
      root.innerHTML = A.needConnection('Connect an adapter or start Test Mode to run the full check.') + '<div id="chkBody"></div>';
    },
    update(root) {
      const body = $('#chkBody', root);
      const sig = running + ':' + step + ':' + (result ? result.sections.length + result.when.getTime() : 'none');
      if (body.dataset.sig === sig) return;
      body.dataset.sig = sig;
      if (!result) {
        body.innerHTML = '<div class="glass card"><div class="empty">' + A.icon('shield') + '<div><strong>Nine checks, one report</strong>' +
          'Adapter, vehicle state, traction battery and all 96 cells, 12 V system, charging, motor and inverter, thermal management, body and tires, and the fault memory of every module.' +
          '<br>Takes about a minute. For the complete picture, run it in Ready with the car unlocked.</div></div></div>';
        return;
      }
      const c = counts(), judged = c.pass + c.warn + c.fail;
      const score = judged ? Math.round((c.pass / judged) * 100) : 0;
      const color = c.fail ? 'var(--coral)' : c.warn ? 'var(--amber)' : 'var(--mint)';
      const head = running ? 'Checking…' : c.fail ? 'Faults need attention' : c.warn ? 'Healthy, with items to review' : 'All checks passed';
      let h = '<div class="glass card"><div class="sum"><div class="score"><svg viewBox="0 0 132 132"><circle class="trk" cx="66" cy="66" r="58"/><circle class="val" cx="66" cy="66" r="58" style="stroke:' + color + ';color:' + color + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - score / 100)).toFixed(1) + '"/></svg><b>' + score + '<small>%</small></b></div>' +
        '<div><h2>' + head + '</h2><p>' + (running ? 'Step ' + (step + 1) + ' of ' + SECTIONS.length + ': ' + SECTIONS[Math.min(step, SECTIONS.length - 1)].name : judged + ' checks judged across ' + result.sections.length + ' areas. Limits are general guidance, not Nissan specifications.') + '</p>' +
        '<div class="counts"><span class="chip ok">' + c.pass + ' passed</span><span class="chip warn">' + c.warn + ' to review</span><span class="chip bad">' + c.fail + ' failed</span><span class="chip">' + c.skip + ' skipped</span></div></div></div>' +
        (running ? '<div class="progress"><i style="width:' + ((step + 0.5) / SECTIONS.length) * 100 + '%"></i></div>' : '') + '</div>';
      result.sections.forEach((s) => {
        const w = worst(s.items);
        h += '<div class="glass sec" style="margin-top:14px"><div class="sec-h"><h3>' + A.icon(s.icon) + A.esc(s.name) + '</h3><span class="chip ' + CHIP[w][1] + '">' + CHIP[w][0] + '</span></div>' +
          s.items.map((i) => '<div class="item ' + i.s + '"><i></i><span>' + A.esc(i.l) + '</span><span class="v">' + A.esc(i.v) + '</span><span class="n">' + A.esc(i.n) + '</span></div>').join('') + '</div>';
      });
      body.innerHTML = h;
    },
  };
})();
