/* Nissan ARIYA by CDAV.IO — Drive */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;

  /* Original side-profile illustration of a coupé crossover, drawn for this app. */
  const wheel = (cx) =>
    '<g transform="translate(' + cx + ' 214)"><circle r="48" fill="#070b09"/><circle r="47" fill="none" stroke="#1c2622" stroke-width="2"/>' +
    '<circle r="35" fill="url(#rim)"/><g class="spokes" stroke="#0d1411" stroke-width="7" stroke-linecap="round">' +
    [0, 72, 144, 216, 288].map((a) => '<path d="M0 -8V-31" transform="rotate(' + a + ')"/>').join('') + '</g>' +
    '<circle r="35" fill="none" stroke="#f4fffa" stroke-opacity=".55" stroke-width="1.5"/><circle r="8.5" fill="#101815" stroke="#8fa39a" stroke-width="1.5"/></g>';
  const CAR =
    '<svg viewBox="0 0 730 290" role="img" aria-label="Nissan Ariya illustration">' +
    '<defs>' +
      '<linearGradient id="body" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#eef7f2"/><stop offset="1" stop-color="#b4cdc1"/></linearGradient>' +
      '<linearGradient id="glassg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2c4a3d"/><stop offset=".45" stop-color="#0b1712"/><stop offset="1" stop-color="#16302a"/></linearGradient>' +
      '<radialGradient id="rim" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#f2f6f4"/><stop offset=".6" stop-color="#9fb0a8"/><stop offset="1" stop-color="#55655e"/></radialGradient>' +
      '<radialGradient id="shadow"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
      '<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>' +
    '</defs>' +
    '<ellipse cx="366" cy="264" rx="345" ry="17" fill="url(#shadow)"/>' +
    '<path fill="url(#body)" d="M70 236C60 232 55 214 57 190c1-18 11-30 39-38 44-11 90-18 128-26 30-28 64-58 96-70 32-11 100-14 150-6 60 10 120 38 158 64 24 6 40 12 44 28 6 28 5 72-4 94l-72 4a56 56 0 1 0-100 0H226a56 56 0 1 0-100 0Z"/>' +
    '<path fill="#0c1411" d="M57 190c1-16 9-27 31-35l8 17c-17 6-27 15-31 29Z"/>' +
    '<path fill="#111a16" d="M58 204c0 16 4 28 12 32l56 4c-9-5-14-12-17-20-22-2-38-8-51-16ZM676 204c1 14-2 26-8 32l-72 4c9-5 15-12 18-20 26-2 46-8 62-16ZM226 240h270v-15H226Z"/>' +
    '<path fill="none" stroke="#111a16" stroke-width="9" d="M596 240a56 56 0 1 0-100 0M226 240a56 56 0 1 0-100 0"/>' +
    '<path fill="url(#glassg)" d="M240 124c26-24 56-48 84-58 32-10 96-13 142-6 46 8 90 28 126 50-92 6-262 11-352 14Z"/>' +
    '<path fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="10" stroke-linecap="round" d="M300 96c22-14 44-24 70-28"/>' +
    '<path fill="none" stroke="#0c1411" stroke-width="6" stroke-linecap="round" d="M318 56c34-11 100-13 152-6 58 10 118 37 158 64"/>' +
    '<path fill="none" stroke="#eef7f2" stroke-width="8" d="M410 55l-5 65"/>' +
    '<path fill="none" stroke="#06100c" stroke-opacity=".22" stroke-width="1.6" d="M262 124c-4 36 0 80 6 100M405 120c-3 40-3 76-1 104M560 113c6 30 0 62-22 86M96 170c150-20 380-30 566-24"/>' +
    '<path fill="#eef7f2" stroke="#06100c" stroke-opacity=".25" d="M246 112c8-3 18-2 22 3l2 9-24 1c-4-4-4-10 0-13Z"/>' +
    '<rect x="300" y="150" width="30" height="5" rx="2.5" fill="#06100c" fill-opacity=".3"/><rect x="440" y="146" width="30" height="5" rx="2.5" fill="#06100c" fill-opacity=".3"/>' +
    '<path fill="none" stroke="#eafff6" stroke-width="3.4" stroke-linecap="round" filter="url(#glow)" d="M63 178c8-10 20-16 38-21"/>' +
    '<path fill="none" stroke="#ff6257" stroke-width="3.6" stroke-linecap="round" filter="url(#glow)" d="M673 141c-8-11-22-17-42-24"/>' +
    wheel(176) + wheel(546) +
    '</svg>';

  const GROUPS = {
    motion: { name: 'Drive state', hint: 'Gear, drive mode and e-Step', icon: 'road' },
    motor: { name: 'Motor', hint: 'Motor speed and torque', icon: 'bolt' },
    temps: { name: 'Temperatures', hint: 'Motor, inverter, battery and outside air', icon: 'thermo' },
    climate: { name: 'Climate', hint: 'Heater, compressor and heat pump', icon: 'wind' },
    aux: { name: '12 V system', hint: 'Supply voltage and DC/DC output', icon: 'battery' },
    car: { name: 'Vehicle illustration', hint: 'The car beside the drive computer', icon: 'car' },
  };
  function tilesHtml() {
    const on = A.settings.driveTiles;
    let h = '';
    if (on.motion) h += '<div class="glass card">' + A.cardHead('road', 'Drive state') + '<div class="kv">' +
      A.kv('Gear', 'gear', 'e:gear') + A.kv('Drive mode', 'driveMode', 'e:driveMode') + A.kv('e-Step', 'eStep', 'e:onoff') + A.kv('Car state', 'carState', 'e:carState') + '</div></div>';
    if (on.motor) h += '<div class="glass card">' + A.cardHead('bolt', 'Motor') + '<div class="tiles t2">' +
      A.tile('Speed', 'rpm', 'n0', 'rpm') + A.tile('Torque', 'torque', 'n0', 'N·m') + A.tile('Available', 'dischMax', 'n0', 'kW') + A.tile('Regeneration', 'regenMax', 'n0', 'kW') + '</div></div>';
    if (on.temps) h += '<div class="glass card">' + A.cardHead('thermo', 'Temperatures') + '<div class="tiles t2">' +
      A.tile('Motor', 'motorT', 't0', '@temp') + A.tile('Inverter', 'invT', 't0', '@temp') + A.tile('Battery', 'tAvg', 't1', '@temp') + A.tile('Outside', 'outT', 't1', '@temp') + '</div></div>';
    if (on.climate) h += '<div class="glass card">' + A.cardHead('wind', 'Climate') + '<div class="kv">' +
      A.kv('Total power', 'climateW', 'n0', 'W') + A.kv('Cabin heater', 'ptcW', 'n0', 'W') + A.kv('Compressor', 'compW', 'n0', 'W') + A.kv('Heat pump', 'hpMode', 'e:hpMode') + '</div></div>';
    if (on.aux) h += '<div class="glass card">' + A.cardHead('battery', '12 V system') + '<div class="tiles t2">' +
      A.tile('Supply', 'v12', 'n2', 'V') + A.tile('DC/DC output', 'dcdcA', 'n0', 'A') + '</div></div>';
    return h;
  }

  function customize(root) {
    const on = A.settings.driveTiles;
    A.modal({
      title: 'Customize Drive',
      text: 'Choose what appears on this screen.',
      html: '<div class="sheet-list">' + Object.keys(GROUPS).map((k) =>
        '<label><span><b>' + GROUPS[k].name + '</b><small>' + GROUPS[k].hint + '</small></span><span class="switch"><input type="checkbox" data-g="' + k + '"' + (on[k] ? ' checked' : '') + '><i></i></span></label>').join('') + '</div>',
      onOpen(box) {
        A.$$('input[data-g]', box).forEach((i) => { i.onchange = () => { on[i.dataset.g] = i.checked; A.saveSettings(); layout(root); A.requestUpdate(); }; });
      },
    });
  }
  function layout(root) {
    const on = A.settings.driveTiles;
    $('#driveTiles', root).innerHTML = tilesHtml();
    $('#carFig', root).hidden = !on.car;
    $('.drive-bot', root).style.gridTemplateColumns = on.car ? '' : '1fr 1.4fr';
    V.setPlan(A.SCREENS.drive.plan, A.SCREENS.drive.burst);
  }

  A.SCREENS.drive = {
    title: 'Drive', icon: 'gauge',
    sub() {
      if (V.state !== 'on') return 'Connect first, then press Start live';
      if (!V.polling) return 'Live reading is paused. Press Start live';
      if (!V.isReady()) return V.stateLabel() + ' · gear and drive mode appear in Ready';
      return 'Live · ' + A.format(V.live.driveMode, 'e:driveMode').replace('—', 'Ready') + (V.live.eStep === 1 ? ' · e-Step' : '');
    },
    burst: 6,
    plan() {
      const on = A.settings.driveTiles;
      const p = [['speed', 250], ['packV', 400], ['current', 400], ['soc', 3000], ['energy', 5000], ['dischMax', 4000], ['regenMax', 4000], ['gear', 1500]];
      if (on.motion) p.push(['driveMode', 6000], ['eStep', 6000]);
      if (on.motor) p.push(['rpm', 500], ['torque', 500]);
      if (on.temps) p.push(['motorT', 10000], ['invT', 10000], ['tAvg', 15000], ['outT', 30000]);
      if (on.climate) p.push(['climateW', 5000], ['ptcW', 5000], ['compW', 5000], ['hpMode', 10000]);
      if (on.aux) p.push(['v12', 5000], ['dcdcA', 5000]);
      return p;
    },
    actions() {
      const on = V.state === 'on';
      return [
        { label: 'Customize', icon: 'sliders', fn: () => customize($('#page')) },
        { label: 'Reset trip', fn: () => { V.resetTrip(); A.toast('Trip reset.'); } },
        V.polling
          ? { label: 'Pause live', icon: 'pause', cls: 'primary', fn: () => V.stopLive() }
          : { label: 'Start live', icon: 'play', cls: 'primary', disabled: !on, title: on ? '' : 'Connect first', fn: () => V.startLive() },
      ];
    },
    mount(root) {
      root.innerHTML =
        '<div class="glass drive" id="drivePanel">' +
          '<div class="drive-top">' +
            '<div><div class="pw-scale"><span class="rg">regen</span><span class="z">0</span><span class="mx">100</span></div>' +
              '<div class="pw" role="img" aria-label="Power in use"><div class="fill neg" id="pwNeg"></div><div class="fill pos" id="pwPos"></div><div class="zero"></div></div>' +
              '<div class="pw-cap">POWER %</div></div>' +
            '<div class="speed"><b id="spd">0</b><span data-u="speed"></span><div class="gear" id="gear" aria-label="Gear"><i>P</i><i>R</i><i>N</i><i>D</i><i>B</i></div></div>' +
            '<div><div class="meter soc-bar"><i id="socBar"></i></div>' +
              '<div class="soc-line"><span class="l"><svg viewBox="0 0 30 18" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="1" y="2" width="24" height="14" rx="4.5"/><path d="M28 7v4" stroke-linecap="round"/></svg>' + A.val('soc', 'n0') + ' %</span>' +
              '<span class="r">range <b>' + A.val('range', 'd0') + '</b> <b data-u="dist"></b></span></div></div>' +
          '</div>' +
          '<div class="drive-rule"></div>' +
          '<div class="drive-bot">' +
            '<div><div class="bp-l">Battery power</div><div class="bp-v">' + A.val('power', 'n1') + '<small>kW</small></div>' +
              '<div class="bp-s">' + A.val('packV', 'n0') + ' V · ' + A.val('current', 'n0') + ' A</div></div>' +
            '<div class="dc"><h3>Drive Computer</h3><span>Trip</span><div class="dc-grid">' +
              '<div class="hd">Average</div><div class="hd">Driving</div>' +
              '<div class="it">' + A.icon('bolt') + '<b>' + A.val('tripEff', 'd1') + '</b><span data-u="eff"></span></div>' +
              '<div class="it">' + A.icon('clock') + '<b>' + A.val('tripTime', 'time') + '</b></div>' +
              '<div class="it">' + A.icon('speed') + '<b>' + A.val('tripAvg', 's0') + '</b><span data-u="speed"></span></div>' +
              '<div class="it">' + A.icon('lane') + '<b>' + A.val('tripDist', 'd1') + '</b><span data-u="dist"></span></div>' +
            '</div></div>' +
            '<figure class="car" id="carFig"><div class="car-stage"><img class="car-photo" id="carPhoto" src="assets/ariya-white.webp" alt="White Nissan Ariya" width="2400" height="1158" decoding="async" draggable="false"><div class="car-draw" id="carDraw" hidden>' + CAR + '</div></div><figcaption id="carCap">Nissan Ariya</figcaption></figure>' +
          '</div>' +
          '<div class="floor"></div>' +
        '</div>' +
        '<div class="auto drive-tiles" id="driveTiles"></div>';
      layout(root);
      // If the photo is not in the assets folder, fall back to the built-in drawing.
      const photo = $('#carPhoto', root);
      const noPhoto = () => { photo.hidden = true; $('#carDraw', root).hidden = false; };
      photo.onerror = noPhoto;
      if (photo.complete && !photo.naturalWidth) noPhoto();
      // 3D feel: the car leans a few degrees towards the pointer.
      const panel = $('.drive', root), stage = $('.car-stage', root);
      if (panel && stage && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        panel.onpointermove = (e) => {
          const r = stage.getBoundingClientRect();
          const x = A.clamp((e.clientX - (r.left + r.width / 2)) / r.width, -1, 1);
          const y = A.clamp((e.clientY - (r.top + r.height / 2)) / r.height, -1, 1);
          stage.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg');
          stage.style.setProperty('--rx', (-y * 5).toFixed(2) + 'deg');
        };
        panel.onpointerleave = () => { stage.style.setProperty('--ry', '0deg'); stage.style.setProperty('--rx', '0deg'); };
      }
      V.derive();
    },
    update(root) {
      const L = V.live;
      A.setText($('#spd', root), L.speed == null ? '0' : A.format(L.speed, 's0'));
      A.setText($('#carCap', root), 'Nissan Ariya' + (V.batteryKwh() ? ' · ' + V.batteryKwh() + ' kWh' : '') + (V.drivetrain() === 'e-4ORCE' ? ' · e-4ORCE' : ''));
      const pct = L.powerPct || 0;
      $('#pwPos', root).style.width = (pct > 0 ? (pct / 100) * 78 : 0) + '%';
      const neg = pct < 0 ? (-pct / 100) * 22 : 0;
      const n = $('#pwNeg', root);
      n.style.width = neg + '%'; n.style.left = 22 - neg + '%';
      $('#socBar', root).style.width = (L.soc != null ? A.clamp(L.soc, 0, 100) : 0) + '%';
      const gears = [0, 1, 2, 3, 8];
      A.$$('#gear i', root).forEach((el, i) => el.classList.toggle('on', L.gear === gears[i]));
      $('#drivePanel', root).classList.toggle('moving', L.speed > 1);
    },
  };
})();
