/* Nissan ARIYA by CDAV.IO — Battery */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;
  const C = 2 * Math.PI * 110;

  function drawChart(cv) {
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const H = V.history.slice(-900);
    const padL = 6, padR = 6, padT = 10, padB = 20;
    const iw = w - padL - padR, ih = h - padT - padB;
    g.font = '11px -apple-system, system-ui, sans-serif';
    g.fillStyle = 'rgba(232,255,244,.44)';
    if (H.length < 2) { g.textAlign = 'center'; g.fillText('The session chart fills in as live data arrives.', w / 2, h / 2); return; }
    let pMax = 10;
    H.forEach((p) => { if (p.power != null) pMax = Math.max(pMax, Math.abs(p.power)); });
    pMax = Math.ceil(pMax / 10) * 10;
    const t0 = H[0].t, t1 = H[H.length - 1].t, span = Math.max(1, t1 - t0);
    const x = (t) => padL + ((t - t0) / span) * iw;
    const zero = padT + ih / 2;
    const yP = (p) => zero - (p / pMax) * (ih / 2);
    const yS = (s) => padT + ih - (s / 100) * ih;
    g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1;
    [0, 0.25, 0.5, 0.75, 1].forEach((f) => { const y = padT + ih * f; g.beginPath(); g.moveTo(padL, y); g.lineTo(w - padR, y); g.stroke(); });
    // Power area: discharge above the centre line, charge and regeneration below
    const area = (sign, color) => {
      g.beginPath(); g.moveTo(x(H[0].t), zero);
      H.forEach((p) => { const v = p.power == null ? 0 : sign > 0 ? Math.max(0, p.power) : Math.min(0, p.power); g.lineTo(x(p.t), yP(v)); });
      g.lineTo(x(t1), zero); g.closePath(); g.fillStyle = color; g.fill();
    };
    area(1, 'rgba(255,255,255,.26)');
    area(-1, 'rgba(125,245,194,.5)');
    g.beginPath();
    H.forEach((p, i) => { const y = yS(p.soc); if (i) g.lineTo(x(p.t), y); else g.moveTo(x(p.t), y); });
    g.strokeStyle = '#7df5c2'; g.lineWidth = 2.2; g.shadowColor = 'rgba(125,245,194,.8)'; g.shadowBlur = 8; g.stroke(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(232,255,244,.5)'; g.textAlign = 'left';
    g.fillText('+' + pMax + ' kW', padL + 2, padT + 10);
    g.fillText('−' + pMax + ' kW', padL + 2, padT + ih - 4);
    g.textAlign = 'right';
    g.fillText('now', w - padR, h - 4);
    g.textAlign = 'left';
    g.fillText(A.clock((t1 - t0) / 1000) + ' ago', padL, h - 4);
  }

  A.SCREENS.battery = {
    title: 'Battery', icon: 'battery',
    sub() {
      if (V.state !== 'on') return 'Traction battery, charging and the 12 V system';
      const L = V.live;
      if (L.carState === 1) return 'Charging at ' + A.num(L.chargeKW, 1) + ' kW' + (L.timeToFull != null ? ' · about ' + A.duration(L.timeToFull) + ' to full' : '');
      return V.stateLabel() + (L.soh != null ? ' · health ' + A.num(L.soh, 1) + ' %' : '');
    },
    plan() {
      const p = [
        ['soc', 2000], ['packV', 1000], ['current', 1000], ['energy', 5000], ['soh', 60000],
        ['cellMaxV', 3000], ['cellMinV', 3000], ['cellMaxN', 5000], ['cellMinN', 5000],
        ['tAvg', 10000], ['tMin', 10000], ['tMax', 10000], ['coolant', 10000],
        ['dischMax', 5000], ['regenMax', 5000], ['chgMax', 5000],
        ['plugged', 3000], ['chgType', 4000], ['v12', 3000], ['dcdcState', 5000], ['dcdcSet', 10000], ['dcdcA', 5000], ['dcdcT', 15000],
        ['odo', 60000], ['chgFull', 120000], ['chgPart', 120000], ['readyCount', 120000], ['wakeCount', 120000], ['chgStarts', 120000],
        ['rChg', 120000], ['rDis', 120000], ['balAh', 120000], ['sohE', 120000], ['socBms', 10000],
      ];
      if (V.live.plugged === 1) p.push(['acV', 2500], ['acA', 2500], ['acKW', 2500], ['obcW', 2500], ['pilotDuty', 5000], ['chgA', 3000], ['obcState', 5000]);
      return p;
    },
    burst: 8,
    actions() {
      return [{ label: 'Export data', icon: 'download', disabled: V.state !== 'on', fn: exportData }];
    },
    mount(root) {
      root.innerHTML =
        A.needConnection() +
        '<div class="grid">' +
          '<div class="glass card c4">' +
            '<div class="ring-wrap"><svg class="ring" viewBox="0 0 250 250"><defs><linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#19a974"/><stop offset=".6" stop-color="#7df5c2"/><stop offset="1" stop-color="#eafff6"/></linearGradient></defs>' +
              '<circle class="trk" cx="125" cy="125" r="110"/><circle class="val" id="socRing" cx="125" cy="125" r="110" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '"/></svg>' +
              '<div class="ring-c"><div><div class="big">' + A.val('soc', 'n0') + '<small>%</small></div><div class="cap">State of charge</div><div class="state"><span class="chip" id="battState">—</span></div></div></div></div>' +
            '<div class="trio"><div><b>' + A.val('energy', 'n1') + '<small>kWh</small></b><span>Energy</span></div>' +
              '<div><b>' + A.val('range', 'd0') + '<small data-u="dist"></small></b><span>Range</span></div>' +
              '<div><b>' + A.val('soh', 'n1') + '<small>%</small></b><span>Health</span></div></div>' +
          '</div>' +
          '<div class="glass card c8">' + A.cardHead('bolt', 'Pack') +
            '<div class="tiles">' +
              A.tile('Pack voltage', 'packV', 'n1', 'V') +
              A.tile('Current', 'current', 'n1', 'A', '<span id="curDir">+ discharging</span>') +
              A.tile('Power', 'power', 'n1', 'kW') +
              A.tile('Cell spread', 'spread', 'n0', 'mV', 'cell ' + A.val('cellMinN') + ' low · cell ' + A.val('cellMaxN') + ' high') +
              A.tile('Pack temperature', 'tAvg', 't1', '@temp', A.val('tMin', 't1') + ' to ' + A.val('tMax', 't1')) +
              A.tile('Coolant', 'coolant', 't1', '@temp') +
            '</div>' +
            '<div style="margin-top:18px">' +
              '<div class="limit"><span>Discharge available</span><div class="meter"><i id="mDis"></i></div><span>' + A.val('dischMax', 'n0') + ' kW</span></div>' +
              '<div class="limit"><span>Regeneration</span><div class="meter"><i id="mReg"></i></div><span>' + A.val('regenMax', 'n0') + ' kW</span></div>' +
              '<div class="limit"><span>Fast-charge limit</span><div class="meter sky"><i id="mChg"></i></div><span>' + A.val('chgMax', 'n0') + ' kW</span></div>' +
            '</div>' +
          '</div>' +
          '<div class="glass card c4">' + A.cardHead('plug', 'Charging', '<span class="chip" id="chgChip">—</span>') +
            '<div class="kv">' +
              A.kv('Cable', 'plugged', 'e:plug') + A.kv('Type', 'chgType', 'e:chgType') +
              A.kv('Power into the pack', 'chargeKW', 'n1', 'kW') + A.kv('Wall supply', 'acV', 'n0', 'V') +
              A.kv('Wall current', 'acA', 'n1', 'A') + A.kv('Wall power', 'acKW', 'n2', 'kW') +
              A.kv('Station offers', 'pilotAmps', 'n0', 'A') + A.kv('Time to full', 'timeToFull', 'dur') +
            '</div></div>' +
          '<div class="glass card c4">' + A.cardHead('battery', '12 V system', '<span class="chip" id="dcChip">—</span>') +
            '<div class="kv">' +
              A.kv('Supply voltage', 'v12', 'n2', 'V') + A.kv('DC/DC converter', 'dcdcState', 'e:dcdc') +
              A.kv('DC/DC set point', 'dcdcSet', 'n2', 'V') + A.kv('DC/DC output', 'dcdcA', 'n0', 'A') +
              A.kv('DC/DC temperature', 'dcdcT', 't0', '@temp') +
            '</div><p class="card-sub" style="margin-top:12px">Above 13 V the DC/DC converter is running. That alone does not mean the car is on.</p></div>' +
          '<div class="glass card c4">' + A.cardHead('clock', 'Lifetime') +
            '<div class="kv">' +
              A.kv('Odometer', 'odo', 'd0', '@dist') + A.kv('Complete charges', 'chgFull', 'n0') + A.kv('Partial charges', 'chgPart', 'n0') +
              A.kv('Ready starts', 'readyCount', 'n0') + A.kv('Energy health', 'sohE', 'n1', '%') +
              A.kv('Pack resistance', 'rDis', 'n1', 'mΩ') + A.kv('Balancing moved', 'balAh', 'n0', 'Ah') +
            '</div></div>' +
          '<div class="glass card c12">' + A.cardHead('gauge', 'This session', '<div class="legend"><span><i style="background:#7df5c2"></i>State of charge</span><span><i style="background:rgba(255,255,255,.5)"></i>Power out</span><span><i style="background:rgba(125,245,194,.6)"></i>Power in</span></div>') +
            '<canvas class="chart" id="battChart"></canvas></div>' +
        '</div>';
    },
    update(root) {
      const L = V.live;
      const soc = L.soc != null ? A.clamp(L.soc, 0, 100) : 0;
      $('#socRing', root).style.strokeDashoffset = (C * (1 - soc / 100)).toFixed(1);
      const st = $('#battState', root);
      const label = V.state !== 'on' ? 'Offline' : L.carState === 1 ? 'Charging' : L.power != null && L.power < -0.3 ? 'Regenerating' : V.stateLabel();
      A.setText(st, label);
      st.className = 'chip ' + (V.state !== 'on' ? '' : L.carState === 1 ? 'ok' : 'info');
      A.setText($('#curDir', root), L.current == null ? '+ discharging' : L.current < -0.2 ? 'into the pack' : L.current > 0.2 ? 'out of the pack' : 'at rest');
      const w = (v, max) => (v == null ? 0 : A.clamp((v / max) * 100, 0, 100)) + '%';
      $('#mDis', root).style.width = w(L.dischMax, 210);
      $('#mReg', root).style.width = w(L.regenMax, 210);
      $('#mChg', root).style.width = w(L.chgMax, 210);
      const cc = $('#chgChip', root);
      const ct = L.plugged == null ? '—' : L.carState === 1 ? 'Charging' : L.plugged === 1 ? 'Plugged in' : 'Unplugged';
      A.setText(cc, ct); cc.className = 'chip ' + (L.carState === 1 ? 'ok' : L.plugged === 1 ? 'info' : '');
      const dc = $('#dcChip', root);
      const dt = L.v12 == null ? '—' : L.dcdcState === 3 ? 'Fault' : L.v12 >= 12.9 ? 'Charging' : L.v12 >= 12.1 ? 'Resting' : 'Low';
      A.setText(dc, dt); dc.className = 'chip ' + (L.v12 == null ? '' : dt === 'Fault' || dt === 'Low' ? 'bad' : dt === 'Charging' ? 'ok' : 'info');
      drawChart($('#battChart', root));
    },
  };

  function exportData() {
    const rows = [['key', 'module', 'id', 'name', 'value', 'unit']];
    A.DID_LIST.forEach((d) => {
      const v = V.live[d.key];
      if (v == null) return;
      rows.push([d.key, d.mod, d.id, d.name, typeof v === 'number' ? +v.toFixed(4) : v, d.unit && d.unit[0] === '@' ? { temp: '°C', dist: 'km', speed: 'km/h', press: 'bar' }[d.unit.slice(1)] : d.unit]);
    });
    const csv = rows.map((r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(',')).join('\n');
    A.download('ariya-data-' + A.stampName() + '.csv', csv, 'text/csv');
    A.toast('Data exported.');
  }
})();
