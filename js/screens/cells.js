/* Nissan ARIYA by CDAV.IO — Cells: all 96 cell voltages */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;
  let mode = 'dev', tip = null;

  const stats = () => V.cellStats();
  function verdict(s) {
    if (s.spread == null) return ['—', ''];
    const rest = Math.abs(V.live.current || 0) < 5;
    const lim = rest ? [20, 40] : [40, 80];
    if (s.spread <= lim[0]) return ['Well balanced', 'ok'];
    if (s.spread <= lim[1]) return ['Slight imbalance', 'warn'];
    return ['Imbalanced', 'bad'];
  }
  function devColor(mv, span) {
    const f = A.clamp(mv / span, -1, 1);
    if (f < 0) return 'rgba(255,130,120,' + (0.12 + 0.6 * -f).toFixed(2) + ')';
    return 'rgba(125,245,194,' + (0.1 + 0.5 * f).toFixed(2) + ')';
  }

  A.SCREENS.cells = {
    title: 'Cells', icon: 'grid',
    burst: 99,
    sub() {
      if (V.state !== 'on') return 'All 96 cell voltages, each against the pack average';
      const s = stats();
      if (s.n < 96) return 'Reading cells… ' + s.n + ' of 96';
      return '96 cells · ' + A.num(s.spread, 0) + ' mV between highest and lowest' + (Math.abs(V.live.current || 0) >= 5 ? ' · under load' : ' · at rest');
    },
    plan() {
      return [['current', 2000], ['soc', 5000], ['packV', 3000], ['tAvg', 15000], ['cellMaxV', 2000], ['cellMinV', 2000], ['cellMaxN', 2000], ['cellMinN', 2000]]
        .concat(A.CELL_KEYS.map((k) => [k, 4000]));
    },
    actions() {
      return [{ label: 'Export CSV', icon: 'download', disabled: V.state !== 'on', fn: exportCsv }];
    },
    mount(root) {
      const per = V.batteryKwh() === 87 ? 6 : 8;
      let bars = '<div class="mid"></div>';
      for (let i = 0; i < 96; i++) bars += '<div class="cb' + (i && i % per === 0 ? ' gap' : '') + '" data-i="' + i + '"><i></i></div>';
      let map = '';
      for (let g = 0; g < 96 / per; g++) {
        map += '<div class="cmod"><span>Cells ' + (g * per + 1) + '–' + (g * per + per) + '</span><div style="grid-template-columns:repeat(' + per + ',1fr)">';
        for (let c = 0; c < per; c++) map += '<div class="cc" data-i="' + (g * per + c) + '">—</div>';
        map += '</div></div>';
      }
      root.innerHTML =
        A.needConnection() +
        '<div class="glass card"><div class="tiles t5">' +
          '<div class="tile"><div class="tile-l">Highest</div><div class="tile-v"><span class="num" id="cHi">—</span><small>V</small></div><div class="tile-s" id="cHiN">—</div></div>' +
          '<div class="tile"><div class="tile-l">Lowest</div><div class="tile-v"><span class="num" id="cLo">—</span><small>V</small></div><div class="tile-s" id="cLoN">—</div></div>' +
          '<div class="tile"><div class="tile-l">Spread</div><div class="tile-v"><span class="num" id="cSp">—</span><small>mV</small></div><div class="tile-s" id="cSd">—</div></div>' +
          '<div class="tile"><div class="tile-l">Average</div><div class="tile-v"><span class="num" id="cAvg">—</span><small>V</small></div><div class="tile-s">pack ' + A.val('packV', 'n1') + ' V</div></div>' +
          '<div class="tile"><div class="tile-l">Balance</div><div class="tile-v" style="font-size:19px;padding-top:6px"><span class="chip" id="cVerdict">—</span></div><div class="tile-s">at ' + A.val('soc', 'n0') + ' % · ' + A.val('tAvg', 't0') + ' <span data-u="temp"></span></div></div>' +
        '</div></div>' +
        '<div class="glass card" style="margin-top:18px">' + A.cardHead('grid', 'Cell voltages',
          '<div class="seg" id="cellMode"><button data-m="dev" class="on">Deviation</button><button data-m="volt">Voltage</button></div>') +
          '<div class="cellbars" id="cellBars">' + bars + '</div>' +
          '<div class="axis"><span>Cell 1</span><span id="cAxis">± 10 mV around the average</span><span>Cell 96</span></div></div>' +
        '<div class="glass card" style="margin-top:18px">' + A.cardHead('battery', 'Cell map', '<div class="legend"><span><i style="background:rgba(255,130,120,.7)"></i>Below average</span><span><i style="background:rgba(125,245,194,.6)"></i>Above average</span></div>') +
          '<div class="cellmap" id="cellMap">' + map + '</div>' +
          '<p class="note">Each tile shows the cell number and its distance from the pack average in millivolts. Every cell is read together with the pack voltage, so a changing load does not skew the picture. For a verdict on balance, compare at rest: the spread grows under load and while charging.</p></div>';
      A.$$('#cellMode button', root).forEach((b) => {
        b.onclick = () => { mode = b.dataset.m; A.$$('#cellMode button', root).forEach((x) => x.classList.toggle('on', x === b)); A.requestUpdate(); };
        b.classList.toggle('on', b.dataset.m === mode);
      });
      const barsEl = $('#cellBars', root);
      barsEl.onmousemove = (e) => {
        const cb = e.target.closest('.cb');
        if (!cb) return hideTip();
        const i = +cb.dataset.i, s = stats(), v = s.v[i];
        if (v == null) return hideTip();
        if (!tip) { tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip); }
        const dev = s.dev ? s.dev[i] : null;
        tip.innerHTML = '<b>Cell ' + (i + 1) + '</b>' + A.num(v, 3) + ' V' + (dev != null ? ' · ' + (dev >= 0 ? '+' : '−') + A.num(Math.abs(dev), 1) + ' mV' : '');
        tip.style.left = Math.min(window.innerWidth - 170, e.clientX + 14) + 'px';
        tip.style.top = e.clientY - 54 + 'px';
      };
      barsEl.onmouseleave = hideTip;
    },
    unmount() { hideTip(); },
    update(root) {
      const s = stats();
      const full = s.n === 96;
      const hiI = s.hiN ? s.hiN - 1 : -1, loI = s.loN ? s.loN - 1 : -1;
      A.setText($('#cHi', root), s.hiV != null ? A.num(s.hiV, 3) : A.format(V.live.cellMaxV, 'n3'));
      A.setText($('#cLo', root), s.loV != null ? A.num(s.loV, 3) : A.format(V.live.cellMinV, 'n3'));
      A.setText($('#cHiN', root), s.hiN ? 'cell ' + s.hiN : '—');
      A.setText($('#cLoN', root), s.loN ? 'cell ' + s.loN : '—');
      A.setText($('#cSp', root), s.spread != null ? A.num(s.spread, 0) : '—');
      A.setText($('#cSd', root), full ? 'σ ' + A.num(s.sd, 1) + ' mV' : '—');
      A.setText($('#cAvg', root), full ? A.num(s.avg, 3) : '—');
      const [vt, vc] = verdict(s);
      const ve = $('#cVerdict', root);
      A.setText(ve, vt); ve.className = 'chip ' + vc;
      const bars = A.$$('#cellBars .cb', root), tiles = A.$$('#cellMap .cc', root);
      let span = 10, vmin = 0, vmax = 1;
      if (full) {
        const big = Math.max(...s.dev.map(Math.abs));
        span = Math.max(10, Math.ceil(big / 5) * 5);
        vmin = Math.floor((s.avg + Math.min(...s.dev) / 1000) * 50 - 0.5) / 50;
        vmax = Math.ceil((s.avg + Math.max(...s.dev) / 1000) * 50 + 0.5) / 50;
      }
      A.setText($('#cAxis', root), mode === 'dev' ? '± ' + span + ' mV around the average' : full ? A.num(vmin, 2) + ' V to ' + A.num(vmax, 2) + ' V' : 'Voltage');
      $('#cellBars .mid', root).style.display = mode === 'dev' ? '' : 'none';
      for (let i = 0; i < 96; i++) {
        const v = s.v[i], bar = bars[i].firstChild, tile = tiles[i];
        bars[i].className = 'cb' + (bars[i].classList.contains('gap') ? ' gap' : '') + (full && i === loI ? ' lo' : full && i === hiI ? ' hi' : '');
        if (v == null || !full) {
          bar.style.height = '0'; bar.style.top = '50%'; bar.style.bottom = 'auto';
          tile.textContent = v == null ? '—' : String(i + 1);
          tile.dataset.t = '';
          tile.style.background = ''; tile.className = 'cc';
          continue;
        }
        const dev = s.dev[i];
        if (mode === 'dev') {
          bar.style.height = Math.max(0.8, (Math.abs(dev) / span) * 50) + '%';
          if (dev >= 0) { bar.style.bottom = '50%'; bar.style.top = 'auto'; } else { bar.style.top = '50%'; bar.style.bottom = 'auto'; }
        } else {
          bar.style.height = A.clamp(((s.avg + dev / 1000 - vmin) / (vmax - vmin)) * 100, 1, 100) + '%';
          bar.style.bottom = '0'; bar.style.top = 'auto';
        }
        const label = (dev >= 0 ? '+' : '−') + Math.abs(dev).toFixed(0) + ' mV';
        if (tile.dataset.t !== label) { tile.dataset.t = label; tile.innerHTML = (i + 1) + '<small>' + label + '</small>'; }
        tile.style.background = devColor(dev, span);
        tile.className = 'cc' + (i === loI ? ' min' : i === hiI ? ' max' : '');
      }
    },
  };
  function hideTip() { if (tip) { tip.remove(); tip = null; } }
  function exportCsv() {
    const s = stats();
    const rows = ['cell,voltage_V,deviation_mV'];
    s.v.forEach((v, i) => rows.push((i + 1) + ',' + (v == null ? '' : v.toFixed(4)) + ',' + (s.dev ? s.dev[i].toFixed(1) : '')));
    A.download('ariya-cells-' + A.stampName() + '.csv', rows.join('\n'), 'text/csv');
    A.toast('Cell voltages exported.');
  }
})();
