/* Nissan ARIYA by CDAV.IO — Trouble Codes (read-only) */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;
  let scanning = false, progress = 0, current = null;
  const GROUPS = [['powertrain', 'Powertrain · readable in any state'], ['body', 'Body and comfort · Ready only'], ['safety', 'Safety systems · Ready only, codes only']];

  function chip(r) {
    if (!r) return '<span class="chip">Not scanned</span>';
    if (r.status === 'skipped') return '<span class="chip info">Needs Ready</span>';
    if (r.status === 'silent') return '<span class="chip">No answer</span>';
    if (r.status === 'unsupported') return '<span class="chip">Not supported</span>';
    return r.dtcs.length ? '<span class="chip bad">' + r.dtcs.length + (r.dtcs.length === 1 ? ' code' : ' codes') + '</span>' : '<span class="chip ok">Clear</span>';
  }
  async function scan() {
    if (scanning || V.state !== 'on') return;
    scanning = true; progress = 0; A.refreshActions();
    try {
      await V.scanDtc(null, (i, n, id) => { progress = i / n; current = id; A.requestUpdate(); });
      const n = V.faultCount();
      A.toast(n ? n + (n === 1 ? ' trouble code found.' : ' trouble codes found.') : 'No trouble codes found.', n ? 'warn' : '');
    } catch (e) { A.toast('Scan stopped: ' + e.message, 'bad'); }
    scanning = false; current = null; A.refreshActions(); A.requestUpdate();
  }
  A.dtcReportText = () => {
    const lines = ['Nissan ARIYA by CDAV.IO — trouble code report', new Date().toLocaleString('en-GB'), V.sim ? 'TEST MODE — simulated data' : '', ''];
    A.MODULE_LIST.forEach((m) => {
      const r = V.dtc[m.id];
      if (!r) return;
      const head = m.id.padEnd(4) + m.name;
      if (r.status !== 'ok') return lines.push(head + ' — ' + { skipped: 'skipped (needs Ready)', silent: 'no answer', unsupported: 'not supported' }[r.status]);
      if (!r.dtcs.length) return lines.push(head + ' — clear');
      lines.push(head);
      r.dtcs.forEach((d) => lines.push('    ' + d.code + '-' + A.hex(d.ft) + '  status 0x' + A.hex(d.status) + '  ' + A.dtcStatus(d.status).map((s) => s[0]).join(', ') + '  ' + (A.DTC_TEXT[d.code] || A.DTC_SYSTEM[d.code[0]])));
    });
    return lines.filter((l, i) => l !== '' || i === 3).join('\n');
  };

  A.SCREENS.dtc = {
    title: 'Trouble Codes', icon: 'alert',
    sub() {
      if (V.state !== 'on') return 'Read stored fault codes from every module';
      if (scanning) return 'Scanning ' + (current ? A.MODULES[current].name : '') + '…';
      const done = Object.keys(V.dtc).length;
      if (!done) return 'Ready to scan ' + A.MODULE_LIST.length + ' modules';
      const n = V.faultCount();
      return n ? n + (n === 1 ? ' code' : ' codes') + ' across ' + Object.values(V.dtc).filter((r) => r.dtcs && r.dtcs.length).length + ' modules' : 'No trouble codes in the modules scanned';
    },
    plan() { return []; },
    actions() {
      return [
        { label: 'Export report', icon: 'download', disabled: !Object.keys(V.dtc).length, fn: () => { A.download('ariya-trouble-codes-' + A.stampName() + '.txt', A.dtcReportText()); A.toast('Report exported.'); } },
        { label: scanning ? 'Scanning…' : 'Scan all modules', icon: 'refresh', cls: 'primary', disabled: scanning || V.state !== 'on', fn: scan },
      ];
    },
    mount(root) {
      root.innerHTML =
        A.needConnection('Connect an adapter or start Test Mode to scan for trouble codes.') +
        '<div class="glass banner" id="dtcReady" hidden>' + A.icon('lock') + '<span>The car is not in Ready, so only powertrain modules will be scanned. Body and safety modules are read in Ready, never on a locked car.</span></div>' +
        '<div class="glass card" id="dtcFound"></div>' +
        '<div class="glass card" style="margin-top:18px">' + A.cardHead('grid', 'Modules', '<span class="card-sub" id="dtcCount"></span>') +
          '<div class="progress" id="dtcProg" hidden><i></i></div><div id="dtcMods" style="margin-top:16px"></div>' +
          '<p class="note">This app reads trouble codes and never clears them. Clearing codes is a workshop decision: it erases the freeze data a technician needs.</p></div>';
    },
    update(root) {
      $('#dtcReady', root).hidden = !(V.state === 'on' && !V.isReady());
      const prog = $('#dtcProg', root);
      prog.hidden = !scanning;
      prog.firstChild.style.width = progress * 100 + '%';
      const sig = JSON.stringify(V.dtc) + scanning + current + V.state;
      const box = $('#dtcFound', root);
      if (box.dataset.sig === sig) return;
      box.dataset.sig = sig;
      // Found codes
      const found = [];
      A.MODULE_LIST.forEach((m) => { const r = V.dtc[m.id]; if (r && r.dtcs) r.dtcs.forEach((d) => found.push([m, d])); });
      const scanned = Object.values(V.dtc).filter((r) => r.status === 'ok').length;
      if (!Object.keys(V.dtc).length) {
        box.innerHTML = '<div class="empty">' + A.icon('shield') + '<div><strong>No scan yet</strong>Press Scan all modules to read the fault memory of every control unit.</div></div>';
      } else if (!found.length) {
        box.innerHTML = '<div class="empty">' + A.icon('check') + '<div><strong>No trouble codes</strong>' + scanned + ' modules answered and none reported a fault.</div></div>';
      } else {
        box.innerHTML = A.cardHead('alert', 'Codes found', '<span class="chip bad">' + found.length + '</span>') + found.map(([m, d]) =>
          '<div class="dtc"><div class="code">' + d.code + '<small>-' + A.hex(d.ft) + '</small></div>' +
          '<div class="desc"><b>' + A.esc(A.DTC_TEXT[d.code] || A.DTC_SYSTEM[d.code[0]] + ' fault') + '</b><span>' + A.esc(m.name) + ' · module ' + m.id + ' · status 0x' + A.hex(d.status) + '</span></div>' +
          '<div class="st">' + A.dtcStatus(d.status).map((s) => '<span class="chip ' + s[1] + '">' + s[0] + '</span>').join('') + '</div></div>').join('');
      }
      A.setText($('#dtcCount', root), Object.keys(V.dtc).length ? scanned + ' of ' + A.MODULE_LIST.length + ' answered' : A.MODULE_LIST.length + ' modules');
      $('#dtcMods', root).innerHTML = GROUPS.map(([g, label]) =>
        '<div class="modsec">' + label + '</div><div class="modlist">' + A.MODULE_LIST.filter((m) => m.group === g).map((m) =>
          '<div class="mod' + (current === m.id ? ' scan' : '') + '"><code>' + m.id + '</code><span title="' + A.esc(m.name) + '">' + A.esc(m.name) + '</span>' + chip(V.dtc[m.id]) + '</div>').join('') + '</div>').join('');
    },
  };
})();
