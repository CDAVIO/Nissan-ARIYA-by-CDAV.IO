/* Nissan ARIYA by CDAV.IO — vehicle database
 *
 * Module addresses, data identifiers and decode formulas in this file are adapted from
 * the Open Ariya reference (https://github.com/natwilson/open-ariya), Copyright (c) 2026
 * The Open Ariya contributors, licensed under CC BY-SA 4.0. This file is shared under the
 * same licence (CC BY-SA 4.0). Changes: restructured as code, metric base units, keys added.
 *
 * Confirmed by Open Ariya on a 2024 Ariya, FWD, 91 kWh (87 usable), US market. Other
 * variants (66 kWh pack, e-4ORCE, other markets) may differ.
 */
(function () {
  'use strict';
  const A = window.ARIYA;

  /* ---------- Modules ----------
     group: powertrain = readable in any state
            body       = read only in Ready (and never with the car locked)
            safety     = trouble codes only, never data reads */
  const MODS = [
    // id, name, group, reply address (11-bit only)
    ['DB', 'Battery controller (main CPU)', 'powertrain'],
    ['DC', 'Battery controller (sub CPU)', 'powertrain'],
    ['DA', 'Vehicle control module (VCM)', 'powertrain'],
    ['DD', 'DC/DC converter', 'powertrain'],
    ['DE', 'On-board charger', 'powertrain'],
    ['DF', 'Inverter', 'powertrain'],
    ['98', 'Heat pump control unit', 'powertrain'],
    ['10', 'Standard OBD responder', 'powertrain'],
    ['743', 'Meter (instrument cluster)', 'body', '763'],
    ['744', 'Climate computer', 'body', '764'],
    ['745', 'Body control module (BCM)', 'body', '765'],
    ['747', 'AV unit', 'body', '767'],
    ['70C', 'Chassis control module', 'body', '700'],
    ['79D', 'Electric shift', 'body', '7BD'],
    ['799', 'Intelligent Key unit', 'body', '7B9'],
    ['74D', 'IPDM E/R (12 V power)', 'body', '76D'],
    ['713', 'Automatic back door', 'body', '733'],
    ['D4', 'Gateway', 'body'],
    ['60', 'Head-up display', 'body'],
    ['7CA', 'Telematics unit (TCU)', 'body', '7DA'],
    ['7D8', 'Charge-port PLC unit', 'body', '7C8'],
    ['74F', 'Seat memory', 'body', '76F'],
    ['7AA', 'Wireless charger', 'body', '7CA'],
    ['73F', 'Auxiliary unit 73F', 'body', '75F'],
    ['E2', 'Brake booster', 'safety'],
    ['2D', 'ABS / stability control', 'safety'],
    ['742', 'Power steering', 'safety', '762'],
    ['723', 'Front radar', 'safety', '743'],
    ['73D', 'Driver assistance unit 73D', 'safety', '75D'],
    ['74E', 'Sonar', 'safety', '76E'],
    ['752', 'Air bag unit', 'safety', '772'],
    ['7DC', 'Front camera', 'safety', '7DD'],
    ['7B7', 'Around view monitor', 'safety', '7BA'],
    ['7C3', 'ADAS unit', 'safety', '7C9'],
    ['7D4', 'Rear side radar', 'safety', '7D5'],
  ];
  A.MODULES = {};
  A.MODULE_LIST = MODS.map(([id, name, group, rx]) => {
    const m = { id, name, group, bits: id.length === 2 ? 29 : 11, rx: rx || null, single: ['743', '745', '799', 'D4'].includes(id) };
    if (m.bits === 11 && !m.rx) m.rx = (parseInt(id, 16) + 0x20).toString(16).toUpperCase();
    A.MODULES[id] = m;
    return m;
  });

  /* ---------- Data identifiers ----------
     Row: [id, key, name, unit, decode(x, signed, firstByte), bytes, format, confidence, simDefault]
     unit '@temp' '@dist' '@speed' '@press' follow the unit settings (base: °C, km, km/h, bar).
     confidence: S strong, MS medium-strong, M medium (as rated by Open Ariya). */
  const T16 = (x) => x / 16 - 40;
  const T40 = (x) => x - 40;
  const FLAG = (x) => (x >= 128 ? 1 : 0);
  const RAW = (x) => x;
  const TABLE = {
    DB: [
      ['9002', 'soc', 'State of charge (as on the dash)', '%', (x) => x / 100, 2, 'n1', 'S'],
      ['9003', 'soh', 'State of health', '%', (x) => x / 100, 2, 'n1', 'S'],
      ['9006', 'packV', 'Traction battery voltage', 'V', (x, s) => s / 1024, 4, 'n1', 'S'],
      ['9007', 'cellMaxV', 'Highest cell voltage', 'V', (x) => x / 1024, 2, 'n3', 'S'],
      ['9008', 'cellMaxN', 'Cell with the highest voltage', '', (x) => x + 1, 1, 'n0', 'S'],
      ['9009', 'cellMinV', 'Lowest cell voltage', 'V', (x) => x / 1024, 2, 'n3', 'S'],
      ['900A', 'cellMinN', 'Cell with the lowest voltage', '', (x) => x + 1, 1, 'n0', 'S'],
      ['9001', 'socBms', 'State of charge (battery controller)', '%', (x) => x / 100 - 3, 2, 'n1', 'S'],
      ['900D', 'currMain', 'Battery current, main CPU (+ charging)', 'A', (x) => (x - 48002) * 0.025, 2, 'n1', 'S'],
      ['900E', 'regenMax', 'Maximum regeneration power accepted', 'kW', (x) => x * 0.01, 2, 'n1', 'S'],
      ['900F', 'dischMax', 'Maximum discharge power available', 'kW', (x) => x * 0.01, 2, 'n1', 'S'],
      ['9012', 'tAvg', 'Pack average temperature', '@temp', T16, 2, 't1', 'S'],
      ['9013', 'tMin', 'Pack minimum temperature', '@temp', T16, 2, 't1', 'S'],
      ['9014', 'tMax', 'Pack maximum temperature', '@temp', T16, 2, 't1', 'S'],
      ['9018', 'chgMax', 'Maximum charge power', 'kW', (x) => x * 0.01, 2, 'n1', 'S'],
      ['91B9', 'socWeak', 'Weakest cell state of charge', '%', (x) => x / 100 - 3, 2, 'n1', 'MS'],
      ['91BA', 'socStrong', 'Strongest cell state of charge', '%', (x) => x / 100 - 3, 2, 'n1', 'MS'],
      ['91C1', 'packLife', 'Pack lifetime since first power-up', 'min', RAW, 4, 'n0', 'M'],
      ['91C6', 'rChg', 'Pack DC resistance, charge', 'mΩ', (x) => x * 0.25, 2, 'n1', 'M'],
      ['91C7', 'rDis', 'Pack DC resistance, discharge', 'mΩ', (x) => x * 0.25, 2, 'n1', 'M'],
      ['91C8', 'energy', 'Energy remaining in the pack', 'kWh', (x) => x / 1000, 3, 'n1', 'S'],
      ['91CD', 'coolant', 'Battery coolant temperature', '@temp', T16, 2, 't1', 'S'],
      ['9210', 'chgFull', 'Complete charges', '', RAW, 2, 'n0', 'MS'],
      ['9215', 'chgPart', 'Partial charges', '', RAW, 2, 'n0', 'MS'],
      ['924F', 'balAh', 'Amp-hours moved by cell balancing', 'Ah', (x) => (x - 0x80000000) / 1024, 4, 'n1', 'M'],
      ['924A', 'sohE', 'Energy health (SOH-E), current', '%', (x) => x * 0.01, 2, 'n1', 'M'],
      ['924B', 'sohEPrev', 'Energy health (SOH-E), previous', '%', (x) => x * 0.01, 2, 'n1', 'M'],
      ['924C', 'sohEAlg', 'Energy health algorithm value', '%', (x) => x * 0.01, 2, 'n1', 'M'],
      ['924E', 'sohEAlpha', 'Energy health algorithm weight', '', (x) => x * 0.5, 1, 'n1', 'M', 40],
      ['925F', 'odo', 'Odometer', '@dist', (x) => x / 100, 4, 'd0', 'S'],
      ['9261', 'bmsClock', 'Battery controller clock', 'min', RAW, 4, 'n0', 'S'],
      ['9267', 'sohER', 'Energy health, resistance model', '%', (x) => x * 0.01, 2, 'n1', 'M'],
      ['9284', 'current', 'Traction battery current (+ discharging)', 'A', (x, s) => -s / 1000, 4, 'n1', 'S'],
      ['92C1', 'socBmsInt', 'Battery controller state of charge, whole percent', '%', (x) => x - 3, 1, 'n0', 'M'],
    ],
    DA: [
      ['3315', 'carState', 'Car state', '', RAW, 1, 'e:carState', 'S'],
      ['3324', 'powerState', 'Power state', '', RAW, 1, 'e:powerState', 'M'],
      ['2005', 'v12', '12 V supply at the VCM', 'V', (x) => x * 0.01, 2, 'n2', 'S'],
      ['20B7', 'dcdcA', 'DC/DC output current (12 V side)', 'A', RAW, 1, 'n0', 'S'],
      ['20DE', 'outT', 'Outside air temperature', '@temp', (x) => x / 10 - 273.15, 2, 't1', 'MS'],
      ['21CC', 'vcmCurrent', 'Pack current at the VCM (+ charging)', 'A', (x, s) => s * 0.25, 2, 'n1', 'S'],
      ['21CE', 'dcdcState', 'DC/DC converter state', '', RAW, 1, 'e:dcdc', 'M'],
      ['21D0', 'dcdcT', 'DC/DC converter temperature', '@temp', T40, 1, 't0', 'M'],
      ['21D6', 'torqueVcm', 'Motor torque (+ drive, − regen)', 'N·m', (x) => (x - 32768) / 32, 2, 'n0', 'S'],
      ['21D7', 'packTMaxVcm', 'Pack maximum temperature (VCM)', '@temp', T40, 1, 't0', 'S'],
      ['21D8', 'packTMinVcm', 'Pack minimum temperature (VCM)', '@temp', T40, 1, 't0', 'S'],
      ['21DE', 'pumpState', 'Water pump state', '', RAW, 1, 'e:pump', 'M'],
      ['221C', 'pumpSet', 'Cooling pump set point', '%', (x) => x * 0.1, 2, 'n0', 'M', 35],
      ['221F', 'chargeable', 'Chargeable power', 'kW', (x) => x * 0.05, 2, 'n1', 'S'],
      ['222A', 'acPress', 'A/C refrigerant pressure (relative)', 'bar', (x) => x * 0.1, 2, 'n1', 'M', 8.4],
      ['28C7', 'flapPwm', 'Front air flap PWM command', '%', (x) => x * 0.392157, 1, 'n0', 'M', 0],
      ['2947', 'hood', 'Hood', '', RAW, 1, 'e:hood', 'MS', 0],
      ['2A7F', 'v12Set', '12 V producer voltage set point', 'V', (x) => x * 0.01, 2, 'n2', 'M', 13.0],
      ['2A87', 'dcdcSet', 'DC/DC voltage set point', 'V', (x) => x * 0.01, 2, 'n2', 'S'],
      ['2AB4', 'battPumpPwm', 'Battery-loop pump PWM', '%', (x) => x * 0.1, 2, 'n0', 'M', 10],
      ['2ACA', 'fanPwm', 'Radiator fan PWM command', '%', (x) => x * 0.392157, 1, 'n0', 'M', 0],
      ['2B6D', 'chgDisp', 'Charge display state', '', RAW, 1, 'e:chgDisp', 'S'],
      ['2B6E', 'pluggedIdle', 'Plugged in and not charging', '', RAW, 1, 'e:yesno', 'M'],
      ['2B6F', 'presoak', 'Pre-conditioning status', '', RAW, 1, 'n0', 'M', 0],
      ['2B77', 'battCond', 'Battery conditioning mode', '', RAW, 1, 'e:battCond', 'M', 3],
      ['2B79', 'climateW', 'Total climate power', 'W', RAW, 2, 'n0', 'S'],
      ['2B7A', 'chgType', 'Charge type', '', RAW, 1, 'e:chgType', 'M'],
      ['2B81', 'noSleep', 'Refuse-to-sleep request', '', RAW, 1, 'e:yesno', 'M', 0],
      ['2B82', 'timerWait', 'Waiting for the charge timer', '', RAW, 1, 'e:yesno', 'M', 0],
      ['2B83', 'plugUnlockReq', 'Charge connector unlock request', '', RAW, 1, 'n0', 'M', 1],
      ['2B84', 'hvClimate', 'High voltage available for climate', '', RAW, 1, 'e:yesno', 'M'],
      ['2B85', 'plugged', 'Charge cable', '', RAW, 1, 'e:plug', 'S'],
      ['2B88', 'hvDcPort', 'High voltage at the DC fast-charge port', '', RAW, 1, 'e:yesno', 'M'],
      ['2B8A', 'acV', 'AC supply voltage', 'V', (x) => x * 0.5, 2, 'n0', 'S'],
      ['2B95', 'ccsMaxV', 'CCS maximum voltage allowed', 'V', (x) => x * 0.1, 2, 'n0', 'M', 412],
      ['2B96', 'ccsMaxA', 'CCS maximum current allowed', 'A', (x) => x * 0.1, 2, 'n0', 'M', 350],
      ['2B97', 'ccsTargetV', 'CCS target voltage', 'V', (x) => x * 0.1, 2, 'n0', 'M', 0],
      ['2B9A', 's2pRelay', "S2' relay command", '', RAW, 1, 'e:onoff', 'M', 0],
      ['2B9C', 's2Relay', 'S2 relay command', '', RAW, 1, 'e:onoff', 'M', 0],
      ['2B9D', 'hvChgReq', 'High voltage request for charging', '', RAW, 1, 'e:yesno', 'M'],
      ['3002', 'plugStatus', 'Plug status', '', RAW, 1, 'e:plugStatus', 'M'],
      ['300D', 'acA', 'AC input current from the wall', 'A', (x) => x * 0.1, 2, 'n1', 'S'],
      ['300E', 'acKW', 'AC input power from the wall', 'kW', (x) => x / 64, 2, 'n2', 'S'],
      ['300F', 'acLimit', 'AC charge power limit', 'kW', (x) => x * 0.025, 2, 'n2', 'M', 7.4],
      ['303E', 'kwhPerPct', 'Energy in 1 % of state of charge', 'kWh', (x) => x * 0.00005, 2, 'n3', 'M'],
      ['3042', 'hv', 'High voltage', 'V', (x) => x * 0.1, 2, 'n1', 'S'],
      ['3046', 'hv2', 'High voltage (second reading)', 'V', (x) => x * 0.1, 2, 'n1', 'S'],
      ['3044', 'chgMaxVcm', 'Maximum charge power (VCM)', 'kW', (x) => x * 0.1, 2, 'n1', 'S'],
      ['3045', 'coolantVcm', 'Battery coolant temperature (VCM)', '@temp', T40, 1, 't0', 'S'],
      ['3063', 'motorPct', 'Motor temperature, % of limit', '%', (x) => x * 0.02, 2, 'n0', 'M'],
      ['306C', 'invCoolT', 'Power electronics coolant temperature', '@temp', T40, 1, 't0', 'MS'],
      ['3087', 'pilotHz', 'J1772 pilot frequency', 'Hz', (x) => x * 0.5, 2, 'n0', 'M'],
      ['3088', 'pilotDuty', 'Pilot duty cycle', '%', (x) => x * 0.5, 1, 'n1', 'MS'],
      ['3089', 'pilotV', 'Pilot voltage', 'V', (x) => x * 0.25, 1, 'n1', 'M'],
      ['308A', 'proxV', 'Proximity voltage', 'V', (x) => x * 0.01, 2, 'n2', 'MS'],
      ['30B8', 'wakeCount', 'Wake counter', '', RAW, 4, 'n0', 'S'],
      ['30BB', 'chgStarts', 'Charge sequence starts', '', RAW, 2, 'n0', 'S'],
      ['314F', 'ptcW', 'Cabin PTC heater power', 'W', (x) => x * 250, 1, 'n0', 'S'],
      ['3242', 'readyCount', 'Ready starts', '', RAW, 4, 'n0', 'S'],
      ['327A', 'compW', 'A/C compressor power', 'W', (x) => (x / 256) * 50, 2, 'n0', 'S'],
      ['327B', 'climateOn', 'Climate on', '', RAW, 1, 'e:onoff', 'M'],
      ['327C', 'compOn', 'Compressor running', '', RAW, 1, 'e:onoff', 'M'],
      ['330A', 'chgA', 'Pack charge current from the charger', 'A', (x) => x * 0.1, 2, 'n1', 'S'],
      ['3317', 'energyVcm', 'Energy remaining (VCM)', 'kWh', (x) => x * 0.05, 2, 'n1', 'S'],
      ['331A', 'obcW', 'On-board charger output power', 'W', (x) => x * 10, 2, 'n0', 'S'],
    ],
    DD: [
      ['0100', 'dcdcHv', 'DC/DC high-voltage input', 'V', (x) => x / 32, 2, 'n1', 'S'],
      ['010B', 'dcdcOut', 'DC/DC 12 V output voltage', 'V', (x) => x / 512, 2, 'n2', 'S'],
      ['0131', 'odoDcdc', 'Odometer (DC/DC, 0 when idle)', '@dist', (x) => x * 0.01, 4, 'd0', 'S'],
    ],
    DE: [
      ['1101', 'obcAcV', 'AC supply voltage at the charger', 'V', (x) => x + 70, 1, 'n0', 'S'],
      ['1110', 'obcAcA', 'AC input current at the charger', 'A', (x) => x * 0.2, 1, 'n1', 'S'],
      ['1111', 'obcDcV', 'Charger DC output voltage', 'V', (x) => x * 2, 1, 'n0', 'S'],
      ['1112', 'obcDcA', 'Charger DC output current', 'A', (x) => x * 0.2, 1, 'n1', 'S'],
      ['1165', 'obcState', 'Charger state', '', RAW, 1, 'e:obc', 'S'],
    ],
    DF: [
      ['2001', 'rpm', 'Motor speed', 'rpm', (x, s) => s / 2, 2, 'n0', 'S'],
      ['2002', 'torque', 'Motor torque (+ drive, − regen)', 'N·m', (x, s) => s / 64, 2, 'n0', 'S'],
      ['7039', 'invIdx', 'Inverter temperature index', '%', (x) => x * 0.015625, 2, 'n0', 'M', 22],
      ['7097', 'invBoardPct', 'Inverter driver-board temperature', '%', (x) => x * 0.015625, 2, 'n0', 'M', 24],
      ['711B', 'motorT2', 'Second motor temperature', '@temp', (x) => x / 512, 2, 't0', 'M'],
      ['720F', 'invState', 'Inverter state', '', RAW, 1, 'e:invState', 'S'],
      ['7212', 'odoInv', 'Odometer (inverter)', '@dist', (x) => x * 0.01, 4, 'd0', 'S'],
      ['7213', 'lastWakeMin', 'Minute of the last wake from sleep', 'min', RAW, 4, 'n0', 'M'],
      ['7234', 'rotorT', 'Estimated rotor temperature', '@temp', T40, 1, 't0', 'M'],
      ['7265', 'motorT', 'Motor temperature', '@temp', T40, 1, 't0', 'M'],
      ['7266', 'motorT3', 'Motor temperature (VCM reference)', '@temp', T40, 1, 't0', 'M'],
      ['7269', 'invT', 'Inverter electronics temperature', '@temp', T40, 1, 't0', 'M'],
      ['726A', 'invT2', 'Inverter electronics temperature 2', '@temp', T40, 1, 't0', 'M'],
      ['726B', 'ph1', 'Power module temperature 1', '@temp', T40, 1, 't0', 'S'],
      ['726C', 'ph2', 'Power module temperature 2', '@temp', T40, 1, 't0', 'S'],
      ['726D', 'ph3', 'Power module temperature 3', '@temp', T40, 1, 't0', 'S'],
      ['726E', 'ph4', 'Power module temperature 4', '@temp', T40, 1, 't0', 'S'],
      ['726F', 'ph5', 'Power module temperature 5', '@temp', T40, 1, 't0', 'S'],
      ['7270', 'ph6', 'Power module temperature 6', '@temp', T40, 1, 't0', 'S'],
    ],
    98: [
      ['3003', 'hpValveHi', 'High-pressure switching valve', '', RAW, 1, 'e:onoff', 'M', 1],
      ['3004', 'hpValveLo', 'Low-pressure switching valve', '', RAW, 1, 'e:onoff', 'M', 0],
      ['3005', 'refCondT', 'Refrigerant after the inner condenser', '@temp', (x) => x - 50, 1, 't0', 'S', 41],
      ['3006', 'refDisT', 'Refrigerant, discharge side', '@temp', (x) => x - 30, 1, 't0', 'M', 62],
      ['3007', 'refT3', 'Refrigerant temperature 3', '@temp', (x) => x - 50, 1, 't0', 'M', 18],
      ['3008', 'refColdT', 'Refrigerant, cold side', '@temp', T40, 1, 't0', 'M', 3],
      ['3009', 'refT5', 'Refrigerant temperature 5', '@temp', T40, 1, 't0', 'M', 6],
      ['300A', 'refT6', 'Refrigerant temperature 6', '@temp', T40, 1, 't0', 'M', 9],
      ['300E', 'condTarget', 'Inner condenser target temperature', '@temp', (x) => x - 50, 1, 't0', 'S', 44],
      ['300F', 'chillerTarget', 'Battery chiller coolant target', '@temp', (x) => x / 2 - 40, 1, 't0', 'MS', 25],
      ['3010', 'coolantHp', 'Battery coolant temperature (heat pump)', '@temp', (x) => x / 2 - 40, 1, 't1', 'S'],
      ['301F', 'shutterReq', 'Grille shutter request', '', RAW, 1, 'e:shutter', 'M', 2],
      ['3024', 'hpMode', 'Heat pump mode', '', RAW, 1, 'e:hpMode', 'S'],
      ['3027', 'compRpm', 'A/C compressor speed', 'rpm', RAW, 2, 'n0', 'S'],
    ],
    743: [
      ['0E25', 'tpFR', 'Tire pressure, front right', '@press', (x, s, a) => a / 4 / 14.5038, 1, 'p', 'S'],
      ['0E26', 'tpFL', 'Tire pressure, front left', '@press', (x, s, a) => a / 4 / 14.5038, 1, 'p', 'S'],
      ['0E27', 'tpRR', 'Tire pressure, rear right', '@press', (x, s, a) => a / 4 / 14.5038, 1, 'p', 'S'],
      ['0E28', 'tpRL', 'Tire pressure, rear left', '@press', (x, s, a) => a / 4 / 14.5038, 1, 'p', 'S'],
    ],
    744: [
      ['4004', 'setTemp', 'Climate set temperature (as displayed)', '', RAW, 1, 'n0', 'S', 21],
      ['4005', 'outletBits', 'Outlet mode bits', '', RAW, 1, 'n0', 'MS', 3],
      ['4006', 'fanStep', 'Fan step (15 = off)', '', RAW, 1, 'n0', 'S', 3],
      ['4008', 'ambT', 'Ambient temperature (meter)', '@temp', T40, 1, 't0', 'S'],
      ['4009', 'cabinT', 'Cabin temperature', '@temp', (x) => x / 10 - 40, 2, 't1', 'S'],
      ['400A', 'evapT', 'Evaporator fin temperature', '@temp', (x) => x / 10 - 40, 2, 't1', 'S', 8.5],
      ['400B', 'sunLoad', 'Sun load sensor', '', RAW, 1, 'n0', 'M', 12],
      ['400C', 'ambTF', 'Ambient temperature, filtered', '@temp', T40, 1, 't0', 'S'],
      ['400D', 'cabinT2', 'Cabin temperature (coarse)', '@temp', T40, 1, 't0', 'S'],
      ['400F', 'evapT2', 'Evaporator fin temperature (coarse)', '@temp', T40, 1, 't0', 'S', 8],
      ['4010', 'sunCalc', 'Sun load, calculated', '', RAW, 1, 'n0', 'M', 10],
      ['4012', 'outTargetD', 'Target outlet air temperature, driver', '@temp', (x) => x - 100, 1, 't0', 'S', 38],
      ['4060', 'outTargetP', 'Target outlet air temperature, passenger', '@temp', (x) => x - 100, 1, 't0', 'S', 38],
      ['4100', 'ptcOutT', 'PTC heater outlet air temperature', '@temp', (x) => x * 0.1, 2, 't1', 'S', 42],
      ['4103', 'acPermHp', 'A/C power permitted (to heat pump)', 'W', (x) => x * 50, 1, 'n0', 'S', 9000],
      ['4104', 'condTarget2', 'Inner condenser target temperature', '@temp', (x) => x - 50, 1, 't0', 'S', 44],
      ['4106', 'coolantClim', 'Battery coolant temperature (climate)', '@temp', (x) => x / 2 - 40, 1, 't1', 'S'],
      ['4107', 'hpReq', 'Heat pump system request', '', FLAG, 1, 'e:onoff', 'M', 1],
      ['4108', 'compReq', 'Compressor request', '', FLAG, 1, 'e:onoff', 'M', 1],
      ['4115', 'condT', 'Inner condenser temperature', '@temp', (x) => x - 50, 1, 't0', 'S', 41],
      ['4116', 'shutterReq2', 'Grille shutter request (heat pump)', '', RAW, 1, 'e:shutter', 'MS', 2],
      ['411A', 'compRpmReq', 'Compressor speed request', 'rpm', RAW, 2, 'n0', 'S'],
      ['411C', 'fanReq', 'Cooling fan request', '%', RAW, 1, 'n0', 'MS', 0],
      ['411D', 'hpMode2', 'Heat pump mode (climate)', '', RAW, 1, 'e:hpMode', 'S'],
      ['4125', 'climOn', 'Climate (1 on, 2 off)', '', RAW, 1, 'n0', 'M', 1],
      ['4127', 'wheelHeatFlag', 'Steering wheel heater flag (1 off, 2 on)', '', RAW, 1, 'n0', 'M', 1],
      ['4128', 'intakeReq', 'Intake request', '', RAW, 1, 'e:intake', 'S', 1],
      ['412B', 'seatHeatPFlag', 'Passenger seat heater flag (level + 1)', '', RAW, 1, 'n0', 'M', 1],
      ['412F', 'wheelHeatMode', 'Steering wheel heater mode (2 auto, 1 manual)', '', RAW, 1, 'n0', 'M', 2],
      ['4131', 'climOff', 'Climate off flag', '', RAW, 1, 'e:yesno', 'M', 0],
      ['4133', 'autoFlag', 'Auto (1 auto, 2 not auto)', '', RAW, 1, 'n0', 'M', 1],
      ['4137', 'intakeDoor', 'Intake door (2 fresh, 1 recirculation)', '', RAW, 1, 'n0', 'M', 2],
      ['4139', 'seatHeatRLFlag', 'Rear left seat heater flag (level + 1)', '', RAW, 1, 'n0', 'M', 1],
      ['413A', 'seatHeatRRFlag', 'Rear right seat heater flag (level + 1)', '', RAW, 1, 'n0', 'M', 1],
      ['413C', 'fanOnly', 'Fan-only flag (1 fan only, 2 normal)', '', RAW, 1, 'n0', 'MS', 2],
      ['413D', 'acPermVcm', 'A/C power permitted by the VCM', 'W', (x) => x * 10, 2, 'n0', 'S', 9000],
      ['4143', 'evapTarget', 'Evaporator target temperature', '@temp', (x) => x / 4 - 50, 2, 't1', 'MS', 6],
      ['4144', 'evapToVcm', 'Evaporator temperature sent to the VCM', '@temp', (x) => x / 4 - 50, 2, 't1', 'S', 8],
      ['4145', 'shutterOpenReq', 'Grille shutter open request', '', FLAG, 1, 'e:yesno', 'MS', 0],
      ['4146', 'shutterCloseReq', 'Grille shutter close request', '', FLAG, 1, 'e:yesno', 'MS', 1],
      ['4148', 'compPwr', 'Compressor power in use (approximate)', 'W', (x) => x * 20, 1, 'n0', 'M', 780],
      ['4159', 'blower', 'Blower', '', RAW, 1, 'e:onoff', 'M', 1],
      ['433B', 'wheelHeat', 'Heated steering wheel', '', FLAG, 1, 'e:onoff', 'S'],
      ['435A', 'battLoopT', 'Battery cooling loop temperature', '@temp', (x) => x - 50, 1, 't0', 'M', 22],
      ['442A', 'battMeanT', 'Battery temperature, mean (climate)', '@temp', T40, 1, 't0', 'M'],
      ['444E', 'seatHeatD', 'Driver seat heater', '', (x, s, a) => a, 1, 'e:heat', 'S'],
      ['4450', 'seatHeatP', 'Passenger seat heater', '', (x, s, a) => a, 1, 'e:heat', 'MS'],
      ['4451', 'seatHeatRL', 'Rear left seat heater', '', (x, s, a) => a, 1, 'e:heat', 'MS', 0],
      ['4452', 'seatHeatRR', 'Rear right seat heater', '', (x, s, a) => a, 1, 'e:heat', 'MS', 0],
    ],
    745: [
      ['4027', 'lock', 'Lock state', '', RAW, 1, 'e:lock', 'S', 0],
      ['60B8', 'beltD', 'Driver seat belt unbuckled', '', FLAG, 1, 'e:yesno', 'S', 0],
      ['60FA', 'doorFP', 'Front passenger door', '', RAW, 1, 'e:door', 'S'],
      ['60FB', 'doorFD', 'Driver door', '', RAW, 1, 'e:door', 'S'],
      ['60FC', 'doorRL', 'Rear left door', '', RAW, 1, 'e:door', 'S'],
      ['60FD', 'doorRR', 'Rear right door', '', RAW, 1, 'e:door', 'S'],
      ['618D', 'winFL', 'Window, front left', '', RAW, 1, 'e:window', 'S'],
      ['6194', 'winFR', 'Window, front right', '', RAW, 1, 'e:window', 'S'],
      ['619D', 'winRR', 'Window, rear right', '', RAW, 1, 'e:window', 'S'],
      ['619E', 'winRL', 'Window, rear left', '', RAW, 1, 'e:window', 'S'],
      ['61AD', 'sunroof', 'Sunroof glass position (1 = shut)', '', RAW, 1, 'n0', 'MS', 1],
      ['61AE', 'sunshade', 'Sunshade position (1 = shut, 9 = open)', '', RAW, 1, 'n0', 'MS', 1],
      ['6300', 'tpW1', 'Tire pressure, wheel 1 (BCM)', '@press', (x) => x * 0.0075, 2, 'p', 'S'],
      ['6301', 'tpW2', 'Tire pressure, wheel 2 (BCM)', '@press', (x) => x * 0.0075, 2, 'p', 'S'],
      ['6302', 'tpW3', 'Tire pressure, wheel 3 (BCM)', '@press', (x) => x * 0.0075, 2, 'p', 'S'],
      ['6303', 'tpW4', 'Tire pressure, wheel 4 (BCM)', '@press', (x) => x * 0.0075, 2, 'p', 'S'],
      ['6310', 'ttW1', 'Tire temperature, wheel 1', '@temp', (x) => x - 30, 1, 't0', 'S'],
      ['6311', 'ttW2', 'Tire temperature, wheel 2', '@temp', (x) => x - 30, 1, 't0', 'S'],
      ['6312', 'ttW3', 'Tire temperature, wheel 3', '@temp', (x) => x - 30, 1, 't0', 'S'],
      ['6313', 'ttW4', 'Tire temperature, wheel 4', '@temp', (x) => x - 30, 1, 't0', 'S'],
    ],
    799: [
      ['60A9', 'lastKey', 'Last key detected', '', RAW, 1, 'n0', 'M', 1],
      ['6156', 'keyIn', 'Key in the cabin', '', FLAG, 1, 'e:yesno', 'MS'],
    ],
    '74D': [
      ['6005', 'v12Batt', '12 V battery voltage at the IPDM', 'V', (x) => x / 1000, 2, 'n2', 'MS'],
      ['601A', 'hoodIpdm', 'Hood (IPDM)', '', RAW, 1, 'e:hoodIpdm', 'MS', 2],
      ['6046', 'a12Batt', '12 V battery current (+ charging)', 'A', (x, s) => s * 0.025, 4, 'n1', 'M'],
      ['6048', 't12Batt', '12 V battery temperature, estimated', '@temp', T40, 1, 't0', 'M'],
      ['604F', 'a12Load', '12 V load current', 'A', (x) => x * 0.1, 2, 'n1', 'M'],
      ['6055', 'soc12', '12 V battery charge gauge', '%', (x) => x * 0.01, 2, 'n0', 'M'],
      ['605C', 'dcdcOffMin', 'Minutes since the DC/DC last stopped', 'min', RAW, 2, 'n0', 'M', 4],
      ['6079', 'a12Prod', '12 V producer current, estimated', 'A', (x) => x * 0.1, 2, 'n1', 'M'],
    ],
    '79D': [
      ['A817', 'gear', 'Gear', '', RAW, 1, 'e:gear', 'S'],
      ['A822', 'parkLock', 'Park lock engaged', '', RAW, 1, 'e:yesno', 'M'],
    ],
    '70C': [
      ['011D', 'eStep', 'e-Step', '', RAW, 1, 'e:onoff', 'MS'],
      ['0500', 'driveMode', 'Drive mode', '', RAW, 1, 'e:driveMode', 'S'],
    ],
    '7CA': [
      ['0121', 'heading', 'Heading from true north', '°', RAW, 2, 'n0', 'S', 214],
    ],
  };

  A.DID = {};      // key → definition
  A.DID_LIST = []; // all definitions, in table order
  function add(mod, row) {
    const [id, key, name, unit, fn, len, fmt, conf, def] = row;
    const d = { mod, id, key, name, unit, fn, len, fmt, conf, def };
    A.DID[key] = d;
    A.DID_LIST.push(d);
    return d;
  }
  // Standard OBD speed, answered by the battery controller (mode 01 PID 0D)
  add('DB', ['0D', 'speed', 'Vehicle speed', '@speed', (x, s, a) => a, 1, 's0', 'S']).mode01 = true;
  Object.keys(TABLE).forEach((mod) => TABLE[mod].forEach((row) => add(mod, row)));

  // Cell voltages 1–96: 9021–903F, 9041–905F, 9061–907F, 9081–9083 (no 9040, 9060, 9080)
  A.CELL_KEYS = [];
  (function () {
    let n = 0;
    [[0x21, 0x3f], [0x41, 0x5f], [0x61, 0x7f], [0x81, 0x83]].forEach(([a, b]) => {
      for (let lo = a; lo <= b; lo++) {
        n++;
        const d = add('DB', ['90' + A.hex(lo), 'cell' + n, 'Cell ' + n + ' voltage', 'V', (x) => x / 1024, 2, 'n3', 'S']);
        d.cell = n;
        A.CELL_KEYS.push(d.key);
      }
    });
  })();

  A.unitOf = (d) => (d.unit && d.unit[0] === '@' ? A.unit(d.unit.slice(1)) : d.unit || '');

  /* Decode raw data bytes with a definition. */
  A.decode = (d, bytes) => {
    if (!bytes || !bytes.length) return null;
    let x = 0;
    for (let i = 0; i < bytes.length; i++) x = x * 256 + bytes[i];
    const top = Math.pow(2, bytes.length * 8);
    const s = x >= top / 2 ? x - top : x;
    return d.fn(x, s, bytes[0]);
  };

  /* Encode a physical value back into raw bytes (used by the Test Mode simulator). */
  A.encode = (d, v) => {
    const f0 = d.fn(0, 0, 0), f1 = d.fn(1, 1, 1), f2 = d.fn(2, 2, 2);
    let raw;
    if (f1 - f0 !== 0 && Math.abs((f2 - f1) - (f1 - f0)) < 1e-9) raw = Math.round((v - f0) / (f1 - f0));
    else raw = v ? 0x80 : 0; // threshold flags
    const top = Math.pow(2, d.len * 8);
    if (raw < 0) raw += top;
    raw = A.clamp(raw, 0, top - 1);
    const out = new Uint8Array(d.len);
    for (let i = d.len - 1; i >= 0; i--) { out[i] = raw % 256; raw = Math.floor(raw / 256); }
    return out;
  };

  /* ---------- Trouble codes ---------- */
  A.dtcCode = (b0, b1) => 'PCBU'[b0 >> 6] + ((b0 >> 4) & 3) + A.hex(b0 & 15, 1) + A.hex(b1);
  A.DTC_SYSTEM = { P: 'Powertrain', C: 'Chassis', B: 'Body', U: 'Network communication' };
  // Only widely documented codes are described; everything else shows its system and status.
  A.DTC_TEXT = {
    U1000: 'CAN communication circuit',
    U1001: 'CAN communication circuit',
    U1010: 'Control unit (CAN)',
    U0100: 'Lost communication with the powertrain control module',
    U0101: 'Lost communication with the transmission control module',
    U0121: 'Lost communication with the ABS control module',
    U0140: 'Lost communication with the body control module',
    U0155: 'Lost communication with the instrument cluster',
    U0164: 'Lost communication with the climate control module',
    U3000: 'Control module',
    U3003: 'Battery voltage',
  };
  A.dtcStatus = (s) => {
    const out = [];
    if (s & 0x01) out.push(['Active', 'bad']);
    if (s & 0x04) out.push(['Pending', 'warn']);
    if (s & 0x08) out.push([s & 0x01 ? 'Confirmed' : 'Stored', s & 0x01 ? 'bad' : 'warn']);
    if (s & 0x80) out.push(['Warning lamp', 'bad']);
    return out;
  };
  A.dtcIsFault = (s) => (s & 0x0d) !== 0;
})();
