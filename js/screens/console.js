/* Nissan ARIYA by CDAV.IO — Console: raw adapter terminal and the decoded ID reference */
(function () {
  'use strict';
  const A = window.ARIYA, V = A.vehicle, $ = A.$;
  const buf = [];            // { t, dir, text, src }
  const MAX = 1500;
  const hist = [];
  let hpos = 0, modId = 'DB', logEl = null, query = '';

  const push = (e) => {
    e.t = Date.now();
    buf.push(e);
    if (buf.length > MAX) buf.shift();
    if (logEl && visible(e)) append(e);
  };
  A.on('trace', push);
  const visible = (e) => e.src === 'user' || e.src === 'note' || A.settings.consoleLive;
  const stamp = (t) => new Date(t).toLocaleTimeString('en-GB') + '.' + String(t % 1000).padStart(3, '0');
  function append(e) {
    const near = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 80;
    const row = document.createElement('div');
    row.className = e.dir;
    const tm = document.createElement('time');
    tm.textContent = stamp(e.t);
    row.appendChild(tm);
    row.appendChild(document.createTextNode((e.dir === 'tx' ? '> ' : e.dir === 'us' ? '\u00bb ' : '') + e.text));
    logEl.appendChild(row);
    while (logEl.children.length > MAX) logEl.firstChild.remove();
    if (near) logEl.scrollTop = logEl.scrollHeight;
  }
  function redraw() {
    logEl.innerHTML = '';
    const list = buf.filter(visible);
    if (!list.length) append({ t: Date.now(), dir: 'nt', text: 'Type an AT command, or hex bytes such as 22 9002, and press Return. Requests go to the module selected above.' });
    list.forEach(append);
    logEl.scrollTop = logEl.scrollHeight;
  }
  const note = (text, dir) => push({ dir: dir || 'nt', text, src: 'note' });

  // Commands run strictly one after another, so each reply sits under the line that asked for it.
  let queue = Promise.resolve();
  function send(text, forceMod) {
    text = (text || '').trim();
    if (!text) return;
    if (V.state !== 'on') return A.toast('Connect first.', 'warn');
    if (hist[hist.length - 1] !== text) hist.push(text);
    hpos = hist.length;
    const mod = forceMod || modId;
    queue = queue.then(() => run(text, mod));
    return queue;
  }
  async function run(text, mod) {
    if (V.state !== 'on') return;
    const isAt = /^(AT|ST)/i.test(text);
    note(text.toUpperCase() + (isAt ? '' : '   \u2192 ' + mod + ' \u00b7 ' + A.MODULES[mod].name), 'us');
    try {
      const r = await V.consoleSend(mod, text);
      if (r.error) note(r.lines.join('\n'), 'er');
      else if (r.data) {
        note(A.bytesToHex(r.data) + '   (' + r.data.length + ' bytes, ' + Math.round(r.ms) + ' ms, module ' + mod + ')', 'rx');
        if (r.decoded) note('= ' + r.decoded, 'dc');
      }
    } catch (e) { note(e.message, 'er'); }
  }

  function refHtml() {
    const q = query.trim().toLowerCase();
    let h = '', n = 0;
    A.MODULE_LIST.forEach((m) => {
      const list = A.DID_LIST.filter((d) => d.mod === m.id && (q ? (d.name + ' ' + d.id + ' ' + d.key + ' ' + m.id + ' ' + m.name).toLowerCase().indexOf(q) >= 0 : !(d.cell > 1)));
      if (!list.length) return;
      h += '<div class="ref-g">' + m.id + ' · ' + A.esc(m.name) + '</div>';
      list.forEach((d) => {
        n++;
        const name = !q && d.cell === 1 ? 'Cell voltages 1–96 (9021–9083)' : d.name;
        h += '<button class="ref-it" data-key="' + d.key + '"><code>' + (d.mode01 ? '01 ' : '') + d.id + '</code><span>' + A.esc(name) + '<em>' + (A.unitOf(d) || 'state') + ' · ' + ({ S: 'strong', MS: 'medium-strong', M: 'medium' }[d.conf] || '') + ' confidence</em></span></button>';
      });
    });
    return n ? h : '<div class="empty" style="padding:26px 8px">Nothing matches “' + A.esc(query) + '”.</div>';
  }

  A.SCREENS.console = {
    title: 'Console', icon: 'terminal',
    sub() { return V.state === 'on' ? 'Talking to ' + A.MODULES[modId].name + ' · read-only services only' : 'Raw adapter terminal with the decoded ID reference'; },
    plan() { return []; },
    actions() {
      return [
        { label: 'Clear', icon: 'trash', fn: () => { buf.length = 0; redraw(); } },
        { label: 'Export log', icon: 'download', disabled: !buf.length, fn: () => {
          A.download('ariya-console-' + A.stampName() + '.txt', buf.map((e) => stamp(e.t) + '  ' + (e.dir === 'tx' ? '> ' : e.dir === 'us' ? '\u00bb ' : '  ') + e.text.replace(/\n/g, '\n                ')).join('\n'));
          A.toast('Log exported.');
        } },
      ];
    },
    mount(root) {
      root.innerHTML =
        A.needConnection('Connect an adapter or start Test Mode to use the console.') +
        '<div class="console">' +
          '<div class="glass term">' +
            '<div class="term-bar"><label class="dim" for="conMod" style="font-size:13px">Module</label>' +
              '<select class="field" id="conMod">' + A.MODULE_LIST.map((m) => '<option value="' + m.id + '">' + m.id + ' · ' + A.esc(m.name) + '</option>').join('') + '</select>' +
              '<span class="chip" id="conRule"></span>' +
              '<label style="margin-left:auto;display:flex;align-items:center;gap:10px;font-size:13.5px;cursor:pointer" class="muted">Show live traffic<span class="switch"><input type="checkbox" id="conLive"><i></i></span></label></div>' +
            '<div class="quick">' + [['ATI', 'ATI'], ['ATRV', 'ATRV'], ['ATDP', 'ATDP'], ['22 9002', 'Charge %', 'DB'], ['22 3315', 'Car state', 'DA'], ['22 2005', '12 V', 'DA'], ['19 02 FF', 'Trouble codes']]
              .map(([c, l, m]) => '<button data-c="' + c + '"' + (m ? ' data-m="' + m + '"' : '') + ' title="' + l + '">' + c + '</button>').join('') + '</div>' +
            '<div class="term-log" id="conLog" role="log" style="margin-top:12px"></div>' +
            '<form class="term-in" id="conForm"><input class="field" id="conIn" placeholder="22 9002" autocomplete="off" spellcheck="false" aria-label="Command"><button class="btn primary" type="submit">Send</button></form>' +
          '</div>' +
          '<div class="glass ref"><div class="card-h" style="margin:0 6px 0 0"><h2>' + A.icon('doc') + 'Decoded IDs</h2><span class="card-sub">' + A.DID_LIST.length + '</span></div>' +
            '<input class="field" id="refQ" placeholder="Search values, IDs or modules" style="margin-top:12px;width:calc(100% - 6px)" aria-label="Search the reference">' +
            '<div class="ref-list" id="refList"></div></div>' +
        '</div>';
      logEl = $('#conLog', root);
      const sel = $('#conMod', root);
      sel.value = modId;
      sel.onchange = () => { modId = sel.value; A.requestUpdate(); };
      const live = $('#conLive', root);
      live.checked = !!A.settings.consoleLive;
      live.onchange = () => { A.settings.consoleLive = live.checked; A.saveSettings(); redraw(); };
      const input = $('#conIn', root);
      $('#conForm', root).onsubmit = (e) => { e.preventDefault(); const v = input.value; input.value = ''; send(v); };
      input.onkeydown = (e) => {
        if (e.key === 'ArrowUp' && hpos > 0) { hpos--; input.value = hist[hpos]; e.preventDefault(); }
        else if (e.key === 'ArrowDown') { hpos = Math.min(hist.length, hpos + 1); input.value = hist[hpos] || ''; e.preventDefault(); }
      };
      A.$$('.quick button', root).forEach((b) => { b.onclick = () => { if (b.dataset.m) { modId = b.dataset.m; sel.value = modId; } send(b.dataset.c); A.requestUpdate(); }; });
      const list = $('#refList', root);
      query = '';
      list.innerHTML = refHtml();
      $('#refQ', root).oninput = (e) => { query = e.target.value; list.innerHTML = refHtml(); };
      list.onclick = (e) => {
        const b = e.target.closest('.ref-it');
        if (!b) return;
        const d = A.DID[b.dataset.key];
        modId = d.mod; sel.value = modId;
        send(d.mode01 ? '01 ' + d.id : '22 ' + d.id);
        A.requestUpdate();
      };
      redraw();
    },
    unmount() { logEl = null; },
    update(root) {
      const m = A.MODULES[modId];
      const rule = $('#conRule', root);
      const txt = m.group === 'powertrain' ? 'Any state' : m.group === 'body' ? 'Ready only' : 'Codes only';
      A.setText(rule, txt);
      rule.className = 'chip ' + (m.group === 'powertrain' ? 'ok' : m.group === 'body' ? 'info' : 'warn');
      $('#conIn', root).disabled = V.state !== 'on';
    },
  };
})();
