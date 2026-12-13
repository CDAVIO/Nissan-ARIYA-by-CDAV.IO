/* Nissan ARIYA by CDAV.IO — application shell and router */
(function () {
  'use strict';
  const A = window.ARIYA;
  const V = A.vehicle;
  const $ = A.$;
  let cur = null, curId = null, raf = 0;

  function buildNav() {
    $('#nav').innerHTML = A.SCREEN_ORDER.map((id) => {
      const s = A.SCREENS[id];
      return '<a href="#/' + id + '" data-id="' + id + '">' + A.icon(s.icon) + '<span>' + s.title + '</span></a>';
    }).join('');
  }

  function renderActions() {
    const box = $('#pageActions');
    box.innerHTML = '';
    const list = cur && cur.actions ? cur.actions() : [];
    list.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn ' + (a.cls || '');
      b.innerHTML = (a.icon ? A.icon(a.icon) : '') + '<span></span>';
      b.lastChild.textContent = a.label;
      b.disabled = !!a.disabled;
      if (a.title) b.title = a.title;
      b.onclick = () => a.fn && a.fn();
      box.appendChild(b);
    });
  }
  A.refreshActions = renderActions;

  function renderChrome() {
    const on = V.state === 'on';
    A.setText($('#pageSub'), cur && cur.sub ? cur.sub() : '');
    $('#testChip').hidden = !(on && V.sim);
    const dot = $('#statusDot');
    dot.className = 'dot' + (V.state === 'connecting' ? ' busy' : on ? (V.polling ? ' on' : ' paused') : '');
    let title = 'Not connected', sub = 'Open Connect to begin';
    if (V.state === 'connecting') { title = 'Connecting…'; sub = 'Setting up the adapter'; }
    else if (on) {
      title = V.sim ? 'Test Mode' : 'Connected';
      sub = V.stateLabel() + (V.polling ? ' · live' : ' · paused');
    }
    A.setText($('#statusTitle'), title);
    A.setText($('#statusSub'), sub);
    const n = V.faultCount();
    const link = $('#nav a[data-id="dtc"]');
    let badge = $('.badge', link);
    if (n && !badge) { badge = document.createElement('i'); badge.className = 'badge'; badge.style.fontStyle = 'normal'; link.appendChild(badge); }
    if (badge) { if (n) badge.textContent = n; else badge.remove(); }
  }

  function update() {
    raf = 0;
    renderChrome();
    const page = $('#page');
    A.bind(page);
    A.toggleOffline(page);
    if (cur && cur.update) cur.update(page);
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };
  A.requestUpdate = schedule;

  function go() {
    let id = (location.hash || '').replace(/^#\/?/, '');
    if (!A.SCREENS[id]) id = 'connect';
    if (id === curId) return;
    const page = $('#page');
    if (cur && cur.unmount) cur.unmount(page);
    cur = A.SCREENS[id]; curId = id;
    A.$$('#nav a').forEach((a) => a.classList.toggle('active', a.dataset.id === id));
    A.setText($('#pageTitle'), cur.title);
    document.title = cur.title + ' · Nissan ARIYA by CDAV.IO';
    page.className = 'page page-anim';
    page.innerHTML = '';
    page.scrollTop = 0;
    cur.mount(page);
    V.setPlan(cur.plan || null, cur.burst);
    renderActions();
    update();
  }

  function boot() {
    $('#appVersion').textContent = 'v' + A.VERSION;
    buildNav();
    $('#statusCard').onclick = () => { location.hash = '#/connect'; };
    window.addEventListener('hashchange', go);
    A.on('data', schedule);
    A.on('dtc', schedule);
    A.on('settings', schedule);
    A.on('conn', () => { renderActions(); schedule(); });
    // Keep the car's sleep in mind when the window is closed.
    window.addEventListener('beforeunload', () => { A.store.set('ariya.trip.v1', V.trip); });
    go();
    // A link ending in ?demo starts Test Mode straight away, for a quick look at the app.
    if (/[?&]demo\b/.test(location.search) && V.state === 'off') V.connect('sim').catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
