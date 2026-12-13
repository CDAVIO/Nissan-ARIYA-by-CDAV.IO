/* Nissan ARIYA by CDAV.IO — shared interface helpers */
(function () {
  'use strict';
  const A = window.ARIYA;
  const V = A.vehicle;

  A.$ = (sel, root) => (root || document).querySelector(sel);
  A.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const ICONS = {
    plug: '<path d="M9 2.5v5.5M15 2.5v5.5M6 8h12v3a6 6 0 0 1-12 0V8ZM12 17v4.5"/>',
    battery: '<rect x="2.5" y="7.5" width="16.5" height="9" rx="2.2"/><path d="M22 10.8v2.4M6.2 10.6v2.8M9.6 10.6v2.8M13 10.6v2.8"/>',
    gauge: '<path d="M4.6 17.5a9 9 0 1 1 14.8 0"/><path d="M12 13.5l4-5"/><circle cx="12" cy="14" r="1.4" fill="currentColor" stroke="none"/>',
    grid: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.8"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.8"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.8"/>',
    alert: '<path d="M12 4 2.8 19.6h18.4L12 4ZM12 10v4.2M12 16.9v.2"/>',
    shield: '<path d="M12 3l7.2 2.8v5.4c0 4.5-2.9 7.9-7.2 9.8-4.3-1.9-7.2-5.3-7.2-9.8V5.8L12 3Z"/><path d="M8.8 12.1l2.3 2.3 4.3-4.6"/>',
    terminal: '<rect x="2.8" y="4.5" width="18.4" height="15" rx="2.6"/><path d="M7 9.8l3 2.4-3 2.4M12.6 14.8H17"/>',
    sliders: '<path d="M4 7h8.6M17.4 7H20M4 17h2.6M11.4 17H20"/><circle cx="15" cy="7" r="2.3"/><circle cx="9" cy="17" r="2.3"/>',
    play: '<path d="M8 5.2v13.6l10.4-6.8L8 5.2Z" fill="currentColor"/>',
    pause: '<path d="M8.5 5.5v13M15.5 5.5v13"/>',
    refresh: '<path d="M20 11.5A8 8 0 1 0 17.6 17M20 5v6.5h-6.5"/>',
    download: '<path d="M12 4v11M7.2 10.8 12 15.6l4.8-4.8M5 20h14"/>',
    bolt: '<path d="M13 2.5 5.2 13.4h5.6L10 21.5l8.8-11.4h-5.9L13 2.5Z"/>',
    clock: '<circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3 2"/>',
    road: '<path d="M8 3.5 4 20.5M16 3.5l4 17M12 5v2.6M12 10.7v2.6M12 16.4V19"/>',
    usb: '<path d="M12 3.2v13.6M9.6 5.8 12 3l2.4 2.8M7 9.5v2.6l5 2.9M17 8v3.6l-5 2.9"/><circle cx="12" cy="19" r="2"/>',
    bluetooth: '<path d="M7 7.2l10 9.6-5 4.2V3l5 4.2-10 9.6"/>',
    wifi: '<path d="M2.6 9.2a14 14 0 0 1 18.8 0M5.8 12.7a9.4 9.4 0 0 1 12.4 0M8.9 16.1a4.8 4.8 0 0 1 6.2 0"/><circle cx="12" cy="19.4" r="1.2" fill="currentColor" stroke="none"/>',
    flask: '<path d="M9 3h6M10 3v6.2L4.6 18.4A1.75 1.75 0 0 0 6.1 21h11.8a1.75 1.75 0 0 0 1.5-2.6L14 9.2V3M7.6 15h8.8"/>',
    check: '<path d="M5 12.6l4.4 4.4L19 7.4"/>',
    x: '<path d="M6.2 6.2l11.6 11.6M17.8 6.2 6.2 17.8"/>',
    info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 11v5.2M12 7.7v.2"/>',
    thermo: '<path d="M12 3a2.2 2.2 0 0 1 2.2 2.2v8.6a4.2 4.2 0 1 1-4.4 0V5.2A2.2 2.2 0 0 1 12 3Z"/><path d="M12 9v7"/>',
    wind: '<path d="M3 9h10.2a2.8 2.8 0 1 0-2.8-2.8M3 14.5h14.2a2.8 2.8 0 1 1-2.8 2.8M3 11.8h5.5"/>',
    tire: '<circle cx="12" cy="12" r="8.6"/><circle cx="12" cy="12" r="3.2"/><path d="M12 3.4v5.4M12 15.2v5.4M3.4 12h5.4M15.2 12h5.4"/>',
    car: '<path d="M4 16.5v-3.2l2-5a2 2 0 0 1 1.9-1.3h8.2A2 2 0 0 1 18 8.3l2 5v3.2M4 13.3h16M4 16.5h16M6.5 16.5v2M17.5 16.5v2"/>',
    speed: '<circle cx="12" cy="12" r="8.6"/><path d="M12 12l3.6-3.6"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
    lane: '<path d="M7 4 4.5 20M17 4l2.5 16M12 5v2.5M12 10.8v2.5M12 16.5V19"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
    lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
    doc: '<path d="M7 3.5h7l4 4v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1ZM14 3.5v4h4M9 12h6M9 15.5h6"/>',
    trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7"/>',
    chev: '<path d="M9 6l6 6-6 6"/>',
    moon: '<path d="M19.5 14.2A8 8 0 0 1 9.8 4.5a8 8 0 1 0 9.7 9.7Z"/>',
  };
  A.icon = (name) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

  const unitHtml = (unit) => (!unit ? '' : unit[0] === '@' ? '<small data-u="' + unit.slice(1) + '"></small>' : '<small>' + unit + '</small>');
  A.val = (key, fmt) => '<span class="num" data-k="' + key + '" data-f="' + (fmt || 'n0') + '">—</span>';
  A.tile = (label, key, fmt, unit, sub) =>
    '<div class="tile"><div class="tile-l">' + label + '</div><div class="tile-v">' + A.val(key, fmt) + unitHtml(unit) + '</div>' + (sub ? '<div class="tile-s">' + sub + '</div>' : '') + '</div>';
  A.kv = (label, key, fmt, unit) => '<div><span>' + label + '</span><span>' + A.val(key, fmt) + unitHtml(unit) + '</span></div>';
  A.cardHead = (icon, title, right) => '<div class="card-h"><h2>' + A.icon(icon) + title + '</h2>' + (right || '') + '</div>';

  /* Fill every [data-k] element under root from the live values, and every [data-u] unit label. */
  A.bind = (root) => {
    const L = V.live;
    A.$$('[data-k]', root).forEach((el) => {
      const text = A.format(L[el.dataset.k], el.dataset.f);
      if (el.textContent !== text) el.textContent = text;
    });
    A.$$('[data-u]', root).forEach((el) => {
      const text = A.unit(el.dataset.u);
      if (el.textContent !== text) el.textContent = text;
    });
  };
  A.setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };

  A.toast = (text, kind) => {
    const box = A.$('#toasts');
    const el = document.createElement('div');
    el.className = 'toast glass ' + (kind || '');
    el.innerHTML = A.icon(kind === 'bad' ? 'alert' : kind === 'warn' ? 'info' : 'check') + '<span></span>';
    el.lastChild.textContent = text;
    box.appendChild(el);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, kind === 'bad' ? 7000 : 4500);
  };
  A.on('notice', (n) => A.toast(n.text, n.kind));

  A.modal = (opts) => {
    const layer = A.$('#modalLayer');
    layer.innerHTML = '<div class="modal glass" role="dialog" aria-modal="true"><h2></h2><p></p><div class="modal-body"></div><div class="modal-actions"></div></div>';
    const box = layer.firstChild;
    A.$('h2', box).textContent = opts.title || '';
    const p = A.$('p', box);
    if (opts.text) p.textContent = opts.text; else p.remove();
    if (opts.html) A.$('.modal-body', box).innerHTML = opts.html;
    const close = () => { layer.hidden = true; layer.innerHTML = ''; document.removeEventListener('keydown', onKey); if (opts.onClose) opts.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    (opts.actions || [{ label: 'Done', cls: 'primary' }]).forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + (a.cls || ''); b.textContent = a.label;
      b.onclick = () => { if (!a.fn || a.fn() !== false) close(); };
      A.$('.modal-actions', box).appendChild(b);
    });
    layer.onclick = (e) => { if (e.target === layer) close(); };
    document.addEventListener('keydown', onKey);
    layer.hidden = false;
    if (opts.onOpen) opts.onOpen(box);
    return close;
  };

  /* Empty state shown by data screens while nothing is connected. */
  A.needConnection = (text) =>
    '<div class="glass banner" data-offline>' + A.icon('info') + '<span>' + (text || 'No live data yet. Connect an adapter, or start Test Mode to explore with a simulated Ariya.') +
    '</span><a class="btn sm primary" href="#/connect">' + A.icon('plug') + 'Connect</a></div>';
  A.toggleOffline = (root) => { const b = A.$('[data-offline]', root); if (b) b.hidden = V.state === 'on'; };

  A.SCREENS = {};
  A.SCREEN_ORDER = ['connect', 'battery', 'drive', 'cells', 'dtc', 'check', 'console', 'settings'];
})();
