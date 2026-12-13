#!/usr/bin/env node
/* Nissan ARIYA by CDAV.IO — self-test
 * Runs the real driver stack (ELM327 driver, ISO-TP reassembly, decoders, safety rules)
 * against the Test Mode simulator, without a browser. Usage: node tests/selftest.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const mem = {};
const sandbox = {
  console, setTimeout, clearTimeout, TextEncoder, TextDecoder, Intl, URL, Promise, Math, Date, JSON,
  performance: { now: () => Number(process.hrtime.bigint()) / 1e6 },
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } },
  navigator: {}, location: { protocol: 'file:' },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
['core', 'ariya-db', 'elm', 'simulator', 'vehicle'].forEach((f) => {
  const file = path.join(__dirname, '..', 'js', f + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
});
const A = sandbox.ARIYA, V = A.vehicle;

let failed = 0, passed = 0;
const ok = (cond, name, detail) => { if (cond) passed++; else { failed++; console.log('  FAIL  ' + name + (detail ? '  →  ' + detail : '')); } };
const near = (a, b, tol) => a != null && Math.abs(a - b) <= tol;

(async () => {
  // 1. Every definition survives an encode → decode round trip
  A.DID_LIST.forEach((d) => {
    const f0 = d.fn(0, 0, 0), f1 = d.fn(1, 1, 1);
    const v = f1 === f0 ? 1 : f0 + (f1 - f0) * 37;
    const back = A.decode(d, A.encode(d, v));
    ok(near(back, v, Math.abs(f1 - f0) || 1e-9), 'round trip ' + d.mod + ' ' + d.id, v + ' → ' + back);
  });
  ok(A.CELL_KEYS.length === 96 && A.DID.cell1.id === '9021' && A.DID.cell96.id === '9083' && A.DID.cell32.id === '9041', 'cell ID map');
  ok(A.MODULE_LIST.length === 35, '35 modules', String(A.MODULE_LIST.length));
  ok(A.dtcCode(0xd0, 0x00) === 'U1000' && A.dtcCode(0x0a, 0x0d) === 'P0A0D' && A.dtcCode(0x9a, 0x12) === 'B1A12', 'trouble code text');

  // 2. Reply parsing, headers on and off
  const DB = A.MODULES.DB, BCM = A.MODULES['745'];
  let r = A.parseReply(['18DAF1DB0562900200FFFFFF'.replace('00FF', '0D8E')], DB);
  ok(r.ok && A.bytesToHex(r.data, '') === '6290020D8E', 'single frame 29-bit', JSON.stringify(r));
  r = A.parseReply(['18DAF1DB100A6290020D8E90', '18DAF1DB2106000593FFFFFF'], DB);
  ok(r.ok && r.data.length === 10 && r.data[9] === 0x93, 'multi frame 29-bit', JSON.stringify(r));
  r = A.parseReply(['765 04 62 60 FA 01 FF FF FF'], BCM);
  ok(r.ok && r.data[3] === 1, 'single frame 11-bit with spaces');
  r = A.parseReply(['62 90 02 0D 8E'], DB);
  ok(r.ok && r.data.length === 5, 'headers off, single frame');
  r = A.parseReply(['00A', '0: 62 90 02 0D 8E 90', '1: 06 00 05 93 00 00 00'], DB);
  ok(r.ok && r.data.length === 10 && r.data[9] === 0x93, 'headers off, multi frame', JSON.stringify(r));
  r = A.parseReply(['18DAF1DB037F2231FFFFFFFF'], DB);
  ok(!r.ok && r.nrc === 0x31, 'negative response');
  r = A.parseReply(['18DAF1DB037F2278FFFFFFFF', '18DAF1DB0562900200FFFFFF'], DB);
  ok(r.ok && r.data[0] === 0x62, 'response pending then answer');
  r = A.parseReply(['NO DATA'], DB);
  ok(!r.ok && r.error === 'NO DATA', 'no data');
  r = A.parseReply(['CAN ERROR'], DB);
  ok(!r.ok && r.error === 'CAN ERROR', 'CAN error');

  // 3. Driving scenario: connect and read through the full stack
  A.settings.simScenario = 'drive'; A.settings.simSoc = 72; A.settings.battery = 63; A.settings.sleepGuardMin = 0;
  await V.connect('sim');
  V.stopLive();
  ok(V.state === 'on' && V.carOnline && V.live.carState === 5, 'connects, car in Ready', String(V.live.carState));
  const keys = ['soc', 'soh', 'packV', 'current', 'energy', 'cellMaxV', 'cellMinV', 'tAvg', 'dischMax', 'speed', 'v12', 'outT', 'odo', 'rpm', 'torque', 'gear', 'driveMode',
    'tpFL', 'doorFD', 'winFL', 'ttW1', 'keyIn', 'hpMode', 'dcdcOut', 'balAh', 'socBms'].concat(A.CELL_KEYS);
  await V.refresh(keys);                       // first pass: one ID per request, lengths learned
  const L = V.live;
  ok(near(L.soc, 72, 1), 'state of charge', String(L.soc));
  ok(near(L.soh, 94.6, 0.01), 'state of health', String(L.soh));
  ok(L.packV > 330 && L.packV < 410, 'pack voltage', String(L.packV));
  ok(near(L.outT, 8.5, 0.06), 'outside temperature', String(L.outT));
  ok(near(L.odo, 48210.4, 2), 'odometer', String(L.odo));
  ok(L.gear === 3 && L.driveMode === 0, 'gear and drive mode (Ready-only modules)');
  ok(near(L.tpFL, 2.48, 0.02) && L.doorFD === 1 && L.winFL === 1 && L.keyIn === 1, 'body values', [L.tpFL, L.doorFD, L.winFL, L.keyIn].join(' '));
  ok(near(L.balAh, 318.4, 0.01), 'balancing amp-hours (offset 0x80000000)', String(L.balAh));
  ok(A.CELL_KEYS.every((k) => L[k] > 3 && L[k] < 4.3), 'all 96 cells in range');
  const cellSum = A.CELL_KEYS.reduce((s, k) => s + L[k], 0);
  ok(near(cellSum, L.packV, 1.5), 'cells add up to the pack voltage', cellSum + ' vs ' + L.packV);
  ok(L.power != null && L.range > 100 && L.spread > 5 && L.spread < 60, 'derived power, range, spread', [L.power, L.range, L.spread].join(' '));
  await V.refresh(keys);                       // second pass: three IDs per request
  ok(near(L.soc, 72, 1) && A.CELL_KEYS.every((k) => L[k] > 3 && L[k] < 4.3) && L.gear === 3, 'batched reads agree');
  ok(Object.keys(V.lens).length > 100, 'reply lengths learned', String(Object.keys(V.lens).length));
  await V.refresh(A.CELL_KEYS.concat(['cellMaxV', 'cellMinV', 'cellMaxN', 'cellMinN']));
  const cs = V.cellStats();
  ok(cs.compensated && cs.n === 96, 'cells paired with the pack voltage');
  ok(near(cs.dev[36], -14, 5) && near(cs.dev[70], -8, 5), 'weak cells stand out while the load changes', cs.dev[36] + ' ' + cs.dev[70]);
  ok(Math.max(...cs.dev) - Math.min(...cs.dev) < 32 && cs.loN === 37, 'no sweep artefact under load', String(Math.max(...cs.dev) - Math.min(...cs.dev)));

  // 4. Read-only guard and module rules
  r = await V.elm.request('DB', '14FFFFFF');
  ok(r.blocked === true, 'clear-codes service is blocked');
  r = await V.elm.request('DB', '2E900200');
  ok(r.blocked === true, 'write service is blocked');
  r = await V.elm.request('DB', '1003');
  ok(r.blocked === true, 'session control is blocked');
  ok(/safety/.test(V.policy('752', '222004') || ''), 'no data reads on safety modules');
  ok(V.policy('752', '1902FF') === null, 'trouble codes allowed on safety modules in Ready');
  let threw = false;
  try { await V.elm.raw('ATSH7E0'); } catch (e) { threw = true; }
  ok(threw, 'console cannot change headers');

  // 5. Trouble codes in Ready: every module answers
  await V.scanDtc();
  const answered = Object.values(V.dtc).filter((x) => x.status === 'ok').length;
  ok(answered === 35, 'all modules answer the code scan in Ready', String(answered));
  ok(V.faultCount() === 2 && V.dtc['745'].dtcs[0].code === 'U1000' && V.dtc['7CA'].dtcs[0].code === 'U0155', 'sample codes decoded', JSON.stringify(V.dtc['745']));
  ok(V.dtc.DB.dtcs.length === 0 && V.dtc.DB.all.length === 1, 'entries that are not faults are filtered out');

  // 6. Parked: body and safety modules are left alone
  V.simScenario('parked');
  await V.refresh(['carState', 'gear', 'tpFL', 'soc', 'v12']);
  ok(L.carState === 4 && L.gear == null && L.tpFL == null && L.soc > 0, 'parked: body values withheld', [L.carState, L.gear, L.tpFL].join(' '));
  ok(/Ready/.test(V.policy('745', '2260FA') || ''), 'BCM read refused when not in Ready');
  ok(V.policy('DB', '229002') === null, 'battery read allowed in any state');
  V.dtc = {};
  await V.scanDtc();
  const skipped = Object.values(V.dtc).filter((x) => x.status === 'skipped').length;
  ok(skipped === 27 && V.dtc.DB.status === 'ok', 'parked: 27 non-powertrain modules skipped', String(skipped));

  // 7. AC charging
  V.simScenario('ac');
  await A.sleep(400);
  await V.refresh(['carState', 'plugged', 'chgType', 'acV', 'acA', 'acKW', 'obcW', 'pilotDuty', 'packV', 'current', 'soc', 'energy', 'obcState']);
  ok(L.carState === 1 && L.plugged === 1 && L.chgType === 1 && L.obcState === 1, 'AC charging state');
  ok(near(L.acKW, 7.36, 0.1) && near(L.pilotAmps, 32, 0.5) && L.current < 0, 'AC charging values', [L.acKW, L.pilotAmps, L.current].join(' '));
  ok(L.chargeKW > 6 && L.chargeKW < 7.5 && L.timeToFull > 0.5 && near(L.chargeEff, 93, 2), 'charge power, time to full, efficiency', [L.chargeKW, L.timeToFull, L.chargeEff].join(' '));

  await V.disconnect();
  ok(V.state === 'off', 'disconnects');

  // 8. Auto vehicle settings: pack size is read from the car, the drivetrain is never guessed
  A.settings.battery = 'auto'; A.settings.drivetrain = 'auto'; A.settings.simScenario = 'drive';
  ok(V.batteryKwh() == null && V.drivetrain() == null, 'auto: nothing claimed before connecting');
  await V.connect('sim');
  V.stopLive();
  ok(V.batteryKwh() === 63 && near(V.detected.est, 62.1, 1.5), 'auto: 63 kWh pack detected on connect', String(V.detected.est));
  ok(V.drivetrain() == null && V.variantText() === '63 kWh', 'auto: drivetrain left unknown', V.variantText());
  await V.disconnect();
  ok(V.batteryKwh() == null && !('ariya.vehicle.v1' in mem), 'auto: Test Mode result is not kept as the real car');
  A.settings.battery = 87; A.settings.drivetrain = 'e-4ORCE';
  await V.connect('sim');
  V.stopLive();
  await V.refresh(['soc', 'energy']);
  ok(V.detected.battery === 87 && V.batteryKwh() === 87, '87 kWh pack recognised from its energy', String(V.detected.est));
  ok(V.variantText() === '87 kWh e-4ORCE', 'manual choices are used as given', V.variantText());
  await V.disconnect();
  A.settings.battery = 'auto'; A.settings.drivetrain = 'auto';

  console.log((failed ? 'FAILED' : 'PASSED') + ': ' + passed + ' checks passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
