/* Nissan ARIYA by CDAV.IO — Settings */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;

  const seg = (key, opts) => '<div class="seg" data-seg="' + key + '">' + opts.map(([v, l]) => '<button type="button" data-v="' + v + '">' + l + '</button>').join('') + '</div>';
  const sel = (key, opts) => '<select class="field" data-sel="' + key + '">' + opts.map(([v, l]) => '<option value="' + v + '">' + l + '</option>').join('') + '</select>';
  const row = (title, hint, control) => '<div class="set-row"><div><b>' + title + '</b><small>' + hint + '</small></div>' + control + '</div>';
  const locked = '<span class="switch"><input type="checkbox" checked disabled aria-label="Always on"><i></i></span>';
  const NUMERIC = ['battery', 'pollGap', 'sleepGuardMin', 'baud'];

  function sync(root) {
    const S = A.settings;
    A.$$('[data-seg]', root).forEach((g) => A.$$('button', g).forEach((b) => b.classList.toggle('on', String(S[g.dataset.seg]) === b.dataset.v)));
    A.$$('[data-sel]', root).forEach((s) => { s.value = String(S[s.dataset.sel]); });
    const det = V.detected;
    A.setText($('#setBattHint', root), S.battery !== 'auto' ? 'Set by hand. Choose Auto to read the pack size from the car.'
      : det.battery ? 'Detected from the car: ' + det.battery + ' kWh pack' + (det.est && V.state === 'on' ? ' (' + A.num(det.est, 1) + ' kWh usable)' : V.state === 'on' ? '' : ', from your last connection') + '.'
        : V.state === 'on' ? 'Reading the pack size from the car…' : 'Read from the car as soon as you connect.');
    A.setText($('#setDriveHint', root), S.drivetrain === 'auto' ? 'The car does not report its drivetrain in any decoded value, so Auto leaves the label off.' : 'Set by hand. Shown on the Drive screen and in reports.');
    const c = $('#setCons', root);
    if (document.activeElement !== c) c.value = A.num(A.conv.dist(S.consumption), 1);
    A.setText($('#setConsU', root), A.unit('eff'));
    $('#setConsRow', root).style.opacity = S.rangeMode === 'fixed' ? '1' : '.55';
    const soc = $('#setSimSoc', root);
    if (document.activeElement !== soc) soc.value = S.simSoc;
  }
  function set(key, val, root) {
    A.settings[key] = NUMERIC.includes(key) && val !== 'auto' ? +val : val;
    if (key === 'simScenario') V.simScenario(val); else A.saveSettings();
    if (key === 'simSoc' && V.sim) A.toast('Applies the next time Test Mode starts.');
    if (key === 'battery' && val === 'auto' && V.state === 'on') V.refresh(['soc', 'energy']).then(() => sync(root)).catch(() => {});
    V.derive();
    sync(root);
  }

  A.SCREENS.settings = {
    title: 'Settings', icon: 'sliders',
    sub() { return 'Vehicle, units and how the app reads the car'; },
    plan() { return []; },
    mount(root) {
      root.innerHTML =
        '<div class="grid">' +
          '<div class="glass card c6">' + A.cardHead('car', 'Vehicle') + '<div class="set">' +
            row('Battery', '<span id="setBattHint"></span>', seg('battery', [['auto', 'Auto'], [63, '63 kWh'], [87, '87 kWh']])) +
            row('Drivetrain', '<span id="setDriveHint"></span>', seg('drivetrain', [['auto', 'Auto'], ['FWD', 'FWD'], ['e-4ORCE', 'e-4ORCE']])) +
          '</div></div>' +
          '<div class="glass card c6">' + A.cardHead('gauge', 'Units') + '<div class="set">' +
            row('Distance and speed', 'Also sets efficiency units.', seg('dist', [['km', 'km'], ['mi', 'mi']])) +
            row('Temperature', '', seg('temp', [['C', '°C'], ['F', '°F']])) +
            row('Tire pressure', '', seg('press', [['bar', 'bar'], ['psi', 'psi'], ['kPa', 'kPa']])) +
          '</div></div>' +
          '<div class="glass card c6">' + A.cardHead('refresh', 'Live reading') + '<div class="set">' +
            row('Pace', 'How quickly the app asks the car for values. Use Gentle with slow Bluetooth adapters.', sel('pollGap', [[20, 'Fast'], [60, 'Balanced'], [250, 'Gentle']])) +
            row('Range estimate', 'Trip average uses your drive computer once the trip passes ' + (A.settings.dist === 'mi' ? '3 mi' : '5 km') + '.', seg('rangeMode', [['trip', 'Trip average'], ['fixed', 'Fixed']])) +
            '<div class="set-row" id="setConsRow"><div><b>Fixed efficiency</b><small>Distance per kWh used for the range estimate. <span id="setConsU"></span></small></div><input class="field" id="setCons" inputmode="decimal" style="width:110px;text-align:right" aria-label="Fixed efficiency"></div>' +
            row('Let the car sleep', 'Reading keeps the car awake. Pause live reading after this long parked and not charging.', sel('sleepGuardMin', [[0, 'Never pause'], [5, 'After 5 minutes'], [10, 'After 10 minutes'], [20, 'After 20 minutes'], [30, 'After 30 minutes']])) +
          '</div></div>' +
          '<div class="glass card c6">' + A.cardHead('flask', 'Test Mode') + '<div class="set">' +
            row('Scenario', 'What the simulated Ariya is doing. Changes apply immediately.', sel('simScenario', [['drive', 'Driving loop'], ['ac', 'AC charging'], ['dc', 'DC fast charging'], ['parked', 'Parked, awake']])) +
            '<div class="set-row"><div><b>Starting charge</b><small>State of charge when Test Mode starts, in percent.</small></div><input class="field" id="setSimSoc" inputmode="numeric" style="width:110px;text-align:right" aria-label="Starting charge"></div>' +
          '</div><p class="note">Test Mode values are synthetic. Nothing is sent to a car.</p></div>' +
          '<div class="glass card c6">' + A.cardHead('shield', 'Safety') + '<div class="set">' +
            row('Read-only', 'Only data reads and trouble-code reads are ever sent. No clearing, coding or active tests.', locked) +
            row('Body modules in Ready only', 'Doors, tires, climate and the key unit are never read while the car is off, charging or locked.', locked) +
            row('Safety modules: codes only', 'Brakes, steering, air bag, radar and cameras are asked for trouble codes, never for data.', locked) +
          '</div></div>' +
          '<div class="glass card c6">' + A.cardHead('usb', 'Adapter and data') + '<div class="set">' +
            row('Serial speed', 'Leave on Automatic unless your USB adapter needs a fixed speed.', sel('baud', [[0, 'Automatic'], [115200, '115 200'], [38400, '38 400'], [9600, '9 600'], [230400, '230 400'], [500000, '500 000']])) +
            row('Trip computer', 'Distance, time and energy since the last reset.', '<button class="btn sm" id="setTrip" type="button">Reset trip</button>') +
            row('All settings', 'Return every setting on this page to its default.', '<button class="btn sm danger" id="setReset" type="button">Reset settings</button>') +
          '</div></div>' +
          '<div class="glass card c12 about">' + A.cardHead('info', 'About') +
            '<p><b>Nissan ARIYA by CDAV.IO</b> · version ' + A.VERSION + '. A local, read-only companion for the Nissan Ariya. It talks to the car through an ELM327-compatible OBD adapter and keeps every value on this Mac: no account, no cloud.</p>' +
            '<p>Module addresses, data identifiers and decode formulas come from <a href="https://github.com/natwilson/open-ariya" target="_blank" rel="noopener">Open Ariya</a>, © 2026 The Open Ariya contributors, licensed under CC BY-SA 4.0. They were confirmed on a 2024 Ariya, front-wheel drive, 87 kWh usable, US market. Other variants may answer differently, and values the car does not return show as a dash.</p>' +
            '<p>Not affiliated with or endorsed by Nissan. Nissan, Ariya and e-4ORCE are trademarks of Nissan, used here only to say which car this app is for. Use it at your own risk and never operate it while driving.</p>' +
          '</div>' +
        '</div>';
      A.$$('[data-seg]', root).forEach((g) => A.$$('button', g).forEach((b) => { b.onclick = () => set(g.dataset.seg, b.dataset.v, root); }));
      A.$$('[data-sel]', root).forEach((s) => { s.onchange = () => set(s.dataset.sel, s.value, root); });
      $('#setCons', root).onchange = (e) => {
        const v = parseFloat(String(e.target.value).replace(',', '.'));
        if (isFinite(v) && v > 0) { A.settings.consumption = A.clamp(A.settings.dist === 'mi' ? v / 0.621371 : v, 2, 12); A.saveSettings(); V.derive(); }
        e.target.blur(); sync(root);
      };
      $('#setSimSoc', root).onchange = (e) => {
        const v = parseInt(e.target.value, 10);
        e.target.blur();
        if (isFinite(v)) set('simSoc', A.clamp(v, 5, 100), root); else sync(root);
      };
      $('#setTrip', root).onclick = () => { V.resetTrip(); A.toast('Trip reset.'); };
      $('#setReset', root).onclick = () => A.modal({
        title: 'Reset all settings?', text: 'Units, vehicle, live reading and Test Mode choices return to their defaults. Your trip is kept.',
        actions: [{ label: 'Cancel' }, { label: 'Reset settings', cls: 'danger', fn: () => { A.resetSettings(); sync(root); A.toast('Settings reset.'); } }],
      });
      sync(root);
    },
    update(root) { sync(root); },
  };
})();
