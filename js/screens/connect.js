/* Nissan ARIYA by CDAV.IO — Connect */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, T = A.transports, $ = A.$;
  let bridge = false;
  const SCENARIOS = { drive: 'Driving loop', ac: 'AC charging', dc: 'DC fast charging', parked: 'Parked, awake' };

  async function start(kind, opts) {
    try { await V.connect(kind, opts); A.toast(kind === 'sim' ? 'Test Mode started.' : 'Connected to the adapter.'); }
    catch (e) { A.toast(e.message, 'bad'); }
  }

  A.SCREENS.connect = {
    title: 'Connect', icon: 'plug',
    sub() {
      if (V.state === 'connecting') return 'Setting up the link…';
      if (V.state === 'on') return V.sim ? 'Test Mode is running a simulated Ariya' : 'Connected through ' + V.label;
      return 'Choose how to reach the car';
    },
    actions() {
      if (V.state !== 'on') return [];
      return [
        V.polling ? { label: 'Pause live', icon: 'pause', fn: () => V.stopLive() } : { label: 'Resume live', icon: 'play', cls: 'primary', fn: () => V.startLive() },
        { label: 'Disconnect', icon: 'x', cls: 'danger', fn: () => V.disconnect() },
      ];
    },
    mount(root) {
      const S = A.settings;
      root.innerHTML =
        '<div class="methods">' +
          '<div class="glass method" data-m="sim"><div class="method-ic">' + A.icon('flask') + '</div><h3>Test Mode</h3>' +
            '<p>A simulated Ariya that answers exactly like the car. No adapter needed.</p>' +
            '<select class="field" id="simScenario" aria-label="Scenario">' + Object.keys(SCENARIOS).map((k) => '<option value="' + k + '">' + SCENARIOS[k] + '</option>').join('') + '</select>' +
            '<button class="btn primary block" data-go="sim">' + A.icon('play') + 'Start Test Mode</button></div>' +
          '<div class="glass method" data-m="serial"><div class="method-ic">' + A.icon('usb') + '</div><h3>USB or Bluetooth</h3>' +
            '<p>OBDLink EX and MX+, ELM327 USB cables, and Bluetooth adapters already paired in macOS.</p>' +
            '<span class="chip warn" data-need="serial" hidden>Needs Chrome or Edge</span>' +
            '<button class="btn block" data-go="serial">' + A.icon('plug') + 'Choose adapter</button></div>' +
          '<div class="glass method" data-m="ble"><div class="method-ic">' + A.icon('bluetooth') + '</div><h3>Bluetooth LE</h3>' +
            '<p>Low-energy adapters such as Vgate iCar Pro BLE, Veepeak OBDCheck BLE+ and OBDLink CX.</p>' +
            '<span class="chip warn" data-need="ble" hidden>Needs Chrome or Edge</span>' +
            '<button class="btn block" data-go="ble">' + A.icon('bluetooth') + 'Scan for adapter</button></div>' +
          '<div class="glass method" data-m="wifi"><div class="method-ic">' + A.icon('wifi') + '</div><h3>Wi-Fi</h3>' +
            '<p>Join the adapter’s Wi-Fi network first, then connect to its address.</p>' +
            '<div class="row"><input class="field" id="wifiHost" aria-label="Adapter address" spellcheck="false"><input class="field" id="wifiPort" aria-label="Port" inputmode="numeric"></div>' +
            '<span class="chip warn" data-need="wifi" hidden>Start with the launcher</span>' +
            '<button class="btn block" data-go="wifi">' + A.icon('wifi') + 'Connect</button></div>' +
        '</div>' +
        '<div class="grid" style="margin-top:18px">' +
          '<div class="glass card c7">' + A.cardHead('info', 'Session') + '<div id="session"></div></div>' +
          '<div class="glass card c5">' + A.cardHead('shield', 'Before you connect') +
            '<ul class="rules">' +
              '<li>' + A.icon('check') + '<span><b>Read-only by design.</b> The app only asks for data. It never clears codes, writes settings or runs tests.</span></li>' +
              '<li>' + A.icon('check') + '<span><b>One tool at a time.</b> Stop any other OBD app or logger before you connect.</span></li>' +
              '<li>' + A.icon('check') + '<span><b>Unlocked and in Ready for body data.</b> Doors, tires and climate are read only in Ready, never on a locked car. The app enforces this.</span></li>' +
              '<li>' + A.icon('check') + '<span><b>Mind the 12 V battery.</b> Reading keeps the car awake, so live reading pauses by itself when parked.</span></li>' +
              '<li>' + A.icon('check') + '<span><b>Standard pins only.</b> Use a plain ELM327-compatible adapter on CAN pins 6 and 14, with no vehicle auto-detection.</span></li>' +
            '</ul></div>' +
        '</div>';
      $('#simScenario', root).value = S.simScenario;
      $('#simScenario', root).onchange = (e) => V.simScenario(e.target.value);
      $('#wifiHost', root).value = S.wifiHost;
      $('#wifiPort', root).value = S.wifiPort;
      A.$$('[data-go]', root).forEach((b) => {
        b.onclick = () => {
          const kind = b.dataset.go;
          if (V.state === 'on' && V.kind === kind) return V.disconnect();
          if (kind === 'wifi') {
            S.wifiHost = $('#wifiHost', root).value.trim() || A.DEFAULTS.wifiHost;
            S.wifiPort = +$('#wifiPort', root).value || A.DEFAULTS.wifiPort;
            A.saveSettings();
          }
          start(kind, { host: S.wifiHost, port: S.wifiPort });
        };
      });
      T.WifiTransport.available().then((ok) => { bridge = ok; A.requestUpdate(); });
    },
    update(root) {
      const busy = V.state === 'connecting';
      const support = { sim: true, serial: T.SerialTransport.supported, ble: T.BleTransport.supported, wifi: bridge };
      const idle = { sim: 'Start Test Mode', serial: 'Choose adapter', ble: 'Scan for adapter', wifi: 'Connect' };
      const ic = { sim: 'play', serial: 'plug', ble: 'bluetooth', wifi: 'wifi' };
      A.$$('.method', root).forEach((card) => {
        const k = card.dataset.m, live = V.state === 'on' && V.kind === k;
        card.classList.toggle('live', live);
        const need = $('[data-need]', card);
        if (need) need.hidden = support[k];
        const b = $('[data-go]', card);
        b.disabled = busy || !support[k];
        const label = live ? 'Disconnect' : idle[k];
        if (b.dataset.label !== label) { b.dataset.label = label; b.innerHTML = A.icon(live ? 'x' : ic[k]) + label; b.classList.toggle('primary', k === 'sim' && !live); b.classList.toggle('danger', live); }
      });
      const box = $('#session', root);
      const sig = JSON.stringify(V.steps) + V.state + V.carOnline + Math.round(V.latency || 0) + V.live.carState + V.polling;
      if (box.dataset.sig === sig) return;
      box.dataset.sig = sig;
      if (!V.steps.length) {
        box.innerHTML = '<div class="empty">' + A.icon('plug') + '<div><strong>No session yet</strong>Start Test Mode to explore the app, or plug an adapter into the OBD port under the dashboard.</div></div>';
        return;
      }
      const stepIcon = { ok: 'check', bad: 'x', run: '' };
      let html = '<div class="steps">' + V.steps.map((s) =>
        '<div class="step ' + s.status + '"><i>' + (stepIcon[s.status] ? A.icon(stepIcon[s.status]) : '') + '</i><div><strong>' + A.esc(s.title) + '</strong><span>' + A.esc(s.note) + '</span></div></div>').join('') + '</div>';
      if (V.state === 'on') {
        html += '<div class="kv" style="margin-top:10px">' +
          '<div><span>Adapter</span><span>' + A.esc(V.info.version || '—') + (V.info.stn ? ' <small>' + A.esc(V.info.stn) + '</small>' : '') + '</span></div>' +
          '<div><span>Link</span><span>' + A.esc(V.label) + '</span></div>' +
          '<div><span>Car state</span><span>' + A.esc(V.stateLabel()) + '</span></div>' +
          '<div><span>Live reading</span><span>' + (V.polling ? 'Running' : 'Paused') + '</span></div>' +
          '<div><span>Response time</span><span>' + (V.latency ? A.num(V.latency, 0) + ' <small>ms per value</small>' : '—') + '</span></div></div>';
      }
      box.innerHTML = html;
    },
  };
})();
