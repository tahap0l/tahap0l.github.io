'use strict';
/* Ekran: tam ekran ve yatay kilit, oynarken ekranın kararmaması, çentikli telefonda güvenli kenarlar, telefonda makine seçme ızgarası */

const Ekran = (() => {
  const doc = document, root = doc.documentElement, mq = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
  const framed = (() => { try { return window.self !== window.top; } catch (e) { return true; } })();
  const iphone = /iphone|ipod/i.test(navigator.userAgent), touch = navigator.maxTouchPoints > 0 && mq('(pointer: coarse)'), phone = touch && !!window.screen && Math.min(screen.width, screen.height) < 620;
  const FS = root.requestFullscreen ? 'requestFullscreen' : root.webkitRequestFullscreen ? 'webkitRequestFullscreen' : '', can = !!FS && !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
  const on = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
  /* Ana ekrandan açıldıysa tarayıcı çubukları zaten yoktur */
  const app = () => navigator.standalone === true || mq('(display-mode: standalone)') || (!on() && mq('(display-mode: fullscreen)'));
  let left = false, busyT = -1e9, inst = null, noT = 0;

  /* ---------------- tam ekran ---------------- */
  async function enter() { if (!can || on()) return on(); busyT = performance.now(); try { await root[FS]({ navigationUI: 'hide' }); return true; } catch (e) { return false; } }
  function leave() { left = true; try { const p = (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc); if (p && p.catch) p.catch(() => {}); } catch (e) { /* zaten kapanmış */ } }
  /* Oyuna girerken: telefonda kendiliğinden açılır. Oyuncu kendisi çıktıysa bir sonraki kalkışa kadar zorlanmaz */
  function auto(fresh) { if (fresh) left = false; if (touch && can && Save.opt.fs && !left && !on() && !app()) enter(); }
  function toggle(btn) {
    if (!can) { guide(); return; } if (on()) { leave(); return; } left = false;
    enter().then(ok => { if (ok || !btn) return; const b = btn.querySelector('.fs-t') || btn; b.textContent = 'Tam ekran burada kullanılamıyor'; clearTimeout(noT); noT = setTimeout(sync, 3200); });
  }
  function change() {
    busyT = performance.now(); const f = on();
    if (f) { left = false; if (phone) turn(); try { navigator.keyboard.lock(['Escape']).catch(() => {}); } catch (e) { /* yalnızca bazı masaüstü tarayıcılarda var: Esc tam ekranı kapatmaz, oyunu duraklatır */ } }
    else { try { navigator.keyboard.unlock(); } catch (e) { /* yok */ } setTimeout(() => { if (!on() && !doc.hidden) left = true; }, 600); }
    sync(); setTimeout(measure, 60); setTimeout(measure, 500);
  }
  async function turn() { try { await screen.orientation.lock('landscape'); } catch (e) { /* tarayıcı izin vermiyorsa telefonu oyuncu çevirir */ } }

  /* Tam ekrana izin vermeyen yerde (iPhone, uygulama içi tarayıcı) ne yapılacağını anlatır */
  const help = () => touch && !can && !framed && !app();
  function guide() {
    $('fsWhy').textContent = iphone ? 'iPhone, internet sayfalarının tam ekran olmasına izin vermiyor. Oyunu ana ekrana eklersen çubuklar kaybolur:' : 'Bu uygulamanın içindeki tarayıcı tam ekrana izin vermiyor.';
    $('fsSteps').hidden = !iphone; $('fsOther').hidden = iphone; if (Game.state === 'play') Game.pause(); UI.panel('panelFull');
  }
  function sync() {
    clearTimeout(noT); const f = on(), show = !app() && (can || help()), t = f ? 'Tam ekrandan çık' : 'Tam ekran'; doc.body.classList.toggle('fs', f || app());
    for (const id of ['btnFullscreen', 'btnPauseFull', 'fsHangar']) { const b = $(id); b.hidden = !show || (id === 'fsHangar' && !touch); const q = b.querySelector('.fs-t') || b; q.textContent = t; b.classList.toggle('on', f); }
    $('tFull').hidden = !show || f; $('optFsRow').hidden = !touch || !can || app(); $('optFs').checked = Save.opt.fs; $('btnInstall').hidden = !inst;
  }

  /* ---------------- ekran kararmasın ---------------- */
  let lock = null, want = false, asking = false;
  async function play(v) {
    want = v; if (!v) { shut(); if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } return; }
    if (lock || asking || !navigator.wakeLock || doc.hidden) return; asking = true;
    try { const l = await navigator.wakeLock.request('screen'); if (want) { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); } else l.release().catch(() => {}); } catch (e) { /* pil azken reddedilebilir */ }
    asking = false;
  }

  /* ---------------- çentik ve yuvarlak köşeler ---------------- */
  const safe = { l: 0, r: 0, t: 0, b: 0 }; let probe = null;
  function measure() {
    if (!probe) { probe = doc.createElement('div'); probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding:var(--st) var(--sr) var(--sb) var(--sl)'; doc.body.appendChild(probe); }
    const c = getComputedStyle(probe), n = (v) => clamp(parseFloat(v) || 0, 0, 120); safe.l = n(c.paddingLeft); safe.r = n(c.paddingRight); safe.t = n(c.paddingTop); safe.b = n(c.paddingBottom);
  }

  /* ---------------- telefonda makine seçimi ---------------- */
  let grid = null;
  function pick() {
    if (Game.state !== 'play' || Events.on || !Player.alive) return; if (!grid) build(); if (!grid.hidden) { shut(); return; } Sfx.ui();
    for (const b of grid.firstChild.children) { const i = +b.dataset.i; b.classList.toggle('sel', i === Player.form); if (!b.querySelector('canvas')) { const c = Vitrin.photo(i); if (c) { c.className = 'mk-3d'; b.querySelector('svg').replaceWith(c); b.classList.add('has3d'); } } }
    grid.hidden = false;
  }
  function shut() { if (grid) grid.hidden = true; }
  function build() {
    grid = doc.createElement('div'); grid.id = 'picker'; grid.hidden = true; grid.setAttribute('role', 'dialog'); grid.setAttribute('aria-label', 'Makine seç');
    grid.innerHTML = '<div class="pk-g">' + Forms.LIST.map((f, i) => (i && !f.impl ? '' : '<button type="button" class="mk" data-i="' + i + '"><svg viewBox="0 0 48 20" aria-hidden="true"><path fill-rule="evenodd" d="' + Garage.ICON[f.id] + '"/></svg><b>' + (f.short || f.name) + '</b></button>')).join('') + '</div>';
    grid.addEventListener('click', (e) => { const b = e.target.closest('.mk'); shut(); if (b && +b.dataset.i !== Player.form) Input.press('f' + (+b.dataset.i + 1)); else Sfx.ui(); }); $('stage').appendChild(grid);
  }

  /* ---------------- kurulum ---------------- */
  function install() { const e = inst; if (!e) return; inst = null; try { const p = e.prompt(); if (p && p.catch) p.catch(() => {}); } catch (err) { /* tarayıcı vazgeçti */ } sync(); }
  function init() {
    for (const [id, f] of [['btnFullscreen', toggle], ['btnPauseFull', toggle], ['fsHangar', toggle], ['btnInstall', install]]) $(id).addEventListener('click', () => { Sfx.init(); Sfx.ui(); f($(id)); });
    $('tFull').addEventListener('click', () => toggle()); $('tForm').addEventListener('click', pick); $('btnFullClose').addEventListener('click', () => UI.closePanel());
    $('optFs').addEventListener('change', (e) => { Save.opt.fs = e.target.checked; Save.saveOpt(); });
    doc.addEventListener('fullscreenchange', change); doc.addEventListener('webkitfullscreenchange', change); window.addEventListener('resize', () => { measure(); setTimeout(measure, 350); }); measure(); sync();
  }
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); inst = e; if (doc.body && $('btnInstall')) sync(); }); window.addEventListener('appinstalled', () => { inst = null; sync(); });
  /* Ana ekrana eklenince adı, simgesi ve yatay açılışı bu dosyadan okunur (yerel dosyada ve çerçeve içinde gerekmez) */
  if (!framed && /^https?:$/.test(location.protocol)) { const l = doc.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; doc.head.appendChild(l); }

  return { init, enter, leave, toggle, auto, play, measure, safe, sync, pick, shut, touch, phone, can, get on() { return on(); }, get app() { return app(); }, get busy() { return performance.now() - busyT < 1200; }, get picking() { return !!grid && !grid.hidden; } };
})();
