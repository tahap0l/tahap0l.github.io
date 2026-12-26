'use strict';
/* Hangar: çıkılacak makine, saat, hava ve boya seçimi. Seçilen makine apronda, gerçek modeliyle durur; seçim değişince küplere ayrılıp yeni biçimini alır */

const Garage = (() => {
  /* Yandan görünüş simgeleri (48×20) */
  const ICON = {
    jet: 'M2 12 L12 9 L20 8 L24 3 L28 3 L27 8 L38 8 L43 3 L46 3 L45 11 L46 13 L34 14 L22 14 L10 14 Z',
    car: 'M2 14 Q2 10 9 9 L17 8 Q22 4 29 4 Q35 4 39 8 L45 9 Q47 11 46 15 L42 15 A4 4 0 0 0 34 15 L16 15 A4 4 0 0 0 8 15 L3 15 Z M8.6 15.4 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0 M34.6 15.4 a3.4 3.4 0 1 0 6.8 0 a3.4 3.4 0 1 0 -6.8 0',
    tank: 'M1 6 L19 6 L20 4 L33 4 L35 8 L44 9 L46 12 L43 17 Q42 18 40 18 L9 18 Q7 18 6 17 L3 12 L5 9 L18 8 L18 7.4 L1 7.4 Z',
    flak: 'M6 1 L20 6 L21 4.6 L31 4.6 L33 8 L43 9 L45 12 L42 17 Q41 18 39 18 L10 18 Q8 18 7 17 L4 12 L6 9 L19 9 L19 8 L5.4 2.6 Z M27 0 L30 0 L30 4 L27 4 Z',
    boat: 'M2 12 L14 12 L16 8 L22 8 L24 4 L25 1 L26 4 L31 8 L36 9 L37 12 L46 11 L42 18 L6 18 Z',
    sub: 'M2 13 Q3 9 9 9 L20 9 L21 4 L23 4 L23 1 L24 1 L24 4 L28 4 L29 9 L36 9 L43 6 L44 6 L44 11 L46 13 L44 15 L44 18 L43 18 L36 16 L9 16 Q3 16 2 13 Z',
    mech: 'M20 0 L28 0 L28 3 L34 4 L36 11 L33 11 L31 7 L30 11 L32 14 L32 20 L27 20 L27 15 L24 12 L21 15 L21 20 L16 20 L16 14 L18 11 L17 7 L15 11 L12 11 L14 4 L20 3 Z',
    dragon: 'M1 9 L8 6 L12 7 L17 9 L24 1 L33 0 L28 4 L31 6 L27 8 L36 10 L45 7 L47 9 L38 14 L26 15 L23 19 L21 15 L14 12 L8 10 L3 11 Z',
    heli: 'M3 2 L41 2 L41 3.4 L23 3.4 L23 5 L27 5.4 Q30 6 31 8 L42 7 L45 2.5 L47 2.5 L46.4 10 L43 10.6 L31 12.4 Q28 15 22 15 L12 15 Q6 15 4 11.5 Q6 7 13 5.4 L21 5 L21 3.4 L3 3.4 Z M8 17 L30 17 L30 18.4 L9 18.4 Q6.6 18.4 6 16.8 Z M13 15 L15 15 L15 17 L13 17 Z M24 15 L26 15 L26 17 L24 17 Z',
    archer: 'M23 1 L27 0 L33 2 L27.4 3 L28 4 L32 5 L33 9 L31 9 L29 6.6 L28 10 L30 13 L29 20 L26 20 L26.6 14 L25 11.6 L23.6 14 L22 20 L19 20 L21 12.6 L21.6 9 L21 7 L15 7.6 L15 6.2 L21.4 4.6 L23 3.6 Z M12 0 Q19 6 15.4 7 Q19 8 12 20 Q15 9 13.4 7 Q15 5 12 0 Z',
    agoren: 'M6 0 L7.4 0 L22.8 7.2 L22.2 8.2 Z M27.4 5.4 a2.2 2.2 0 1 0 4.4 0 a2.2 2.2 0 1 0 -4.4 0 M21.6 7 L27 7.8 L30.8 8.6 L33.2 12.2 L39 14.4 L44 13 L44.6 14.6 L39 16.6 L31.4 14.2 L30 14.6 L35.2 18.6 L34.2 20 L26.8 14.8 L26.4 10.2 L21.6 8.8 Z M26.4 8 L19 11 L12 10.4 L13 12.4 L19.4 13 L26.6 10 Z',
    safak: 'M23.6 3 A7 7 0 0 0 23.6 17 Z M24.4 3 A7 7 0 0 1 24.4 17 L24.4 15.4 A5.4 5.4 0 0 0 24.4 4.6 Z M15.6 9.2 L3 10 L15.6 10.800 Z M16 7.600 L7 3.400 L16.800 6 Z M16 12.400 L7 16.600 L16.800 14 Z M18 4.800 L14.400 0 L19.400 3.600 Z M18 15.200 L14.400 20 L19.400 16.400 Z M33 6 L36 5 L35 7.600 Z M34 10 L38.600 9.400 L36 12 Z M32.600 14 L36.600 15.400 L33.600 16.400 Z M38 5 L40 6.400 L38 7 Z M40.600 11 L43 12 L40.600 13 Z',
    ufo: 'M17 7 Q18 1 24 1 Q30 1 31 7 Q46 9 46 12 Q40 16 24 16 Q8 16 2 12 Q2 9 17 7 Z M20 17 L28 17 L31 20 L17 20 Z'
  };
  const GO = { air: 'KALKIŞ', land: 'YOLA ÇIK', sea: 'DENİZE AÇIL' };
  let shown = 0, placed = false, home = null, orbitR = 25, lookY = 0;

  const cur = () => (Forms.impl[Save.opt.start] || Save.opt.start === 0 ? Save.opt.start : 0);

  /* Makinenin apronda (deniz araçlarının üs kıyısında) duracağı yer */
  function spotFor(i) {
    const h = Base.HOME; if (Forms.LIST[i].dom === 'sea') return { x: 846, z: 2222, y: WATER_Y + 1, yaw: 2.6 };
    return { x: h.x, z: h.z, y: 0, yaw: h.yaw + ((Forms.impl[i] || 0).tall ? 1.5 : 0) };      // robotlar yüzünü gösterir
  }
  function place(i) {
    const P = Player, h = home = spotFor(i), F = i ? Forms.get(i) : null; P.form = i; P.F = Forms.LIST[i];
    P.pos.set(h.x, h.y, h.z); P.x = h.x; P.y = h.y; P.z = h.z; P.vx = P.vy = P.vz = 0; P.speed = 0; P.alive = true; P.cam = 0;
    if (F) { F.enter({ x: h.x, y: h.y, z: h.z, vx: 0, vy: 0, vz: 0, yaw: h.yaw, speed: 0, from: 0 }); Forms.settle(F, i === 8 ? 5.5 : i === 7 ? 2.6 : F.restY || 0, h); }
    orbitR = F && F.hero ? 3.5 : i ? Math.max(9, (F.camD || 10) * 1.12) : 25; lookY = F && F.lookY ? F.lookY : F && F.tall ? 7.5 : i === 7 ? 2 : i ? Math.min(2, F.size * 0.5) : 0.5; placed = true; shown = i;
  }
  function pick(i, quiet) {
    if (i === shown && placed) { Save.opt.start = i; Save.saveOpt(); render(); return; }
    Save.opt.start = i; Save.saveOpt(); const old = Forms.groupOf(shown); Forms.get(i);
    if (Game.state === 'menu') { Forms.startMorph(old, 0.75); old.visible = false; Sfx.morph(i); }
    if (shown && Forms.impl[shown].leave) Forms.impl[shown].leave(); place(i); if (!quiet) render();
  }
  /* Hangar ekranında her kare: makine yerinde hafifçe soluk alır, kamera çevresinde döner */
  function show(dt, a) {
    if (!placed || shown !== cur()) place(cur()); if (!shown) return false;
    const F = Forms.impl[shown], h = home, P = Player; let y = 0;
    if (F.info.dom === 'sea') y = Sea.height(h.x, h.z) + (shown === 5 ? 0.35 : 0.25); else if (shown === 7) y = 2.6 + Math.sin(a * 9) * 0.35; else if (shown === 8) y = 5.5 + Math.sin(a * 11) * 0.3; else y = F.restY === undefined ? 0 : F.restY;
    const q = F.S; if (shown === 7) { q.ph += dt * 3; q.amp = 0.42; } else if (shown === 8) { q.ring += dt * 1.6; q.chase += dt * 2.4; q.spin += dt * 0.8; } else if (shown === 9) { q.rpm = damp(q.rpm, 0.14, 1.2, dt); q.near = 1; } else if (F.show) F.show(dt, h);
    Forms.settle(F, y, h); P.speed = 0; P.phase = 'parked'; Base.floodAt(h.x, h.z); Gfx.fx.blur = 0; Sfx.motor(null); Sfx.tyres(0, 0);
    Vitrin.cam(dt, h.x, F.info.dom === 'sea' ? WATER_Y : shown === 7 ? 2.6 : shown === 8 ? 5.5 : 0, h.z, orbitR * 1.35, lookY * 0.8, F.info.dom === 'sea' ? WATER_Y : 0); return true;
  }
  function reset() { placed = false; }
  /* Kalkış: seçilen makineyle doğru yerden başla */
  function launch(k) {
    placed = false; const i = k === undefined ? cur() : k; if (!i) return; const P = Player, d = Forms.LIST[i].dom; let x = 601.8, z = 1800, y = 0.6;
    if (d === 'sea') { x = 880; z = 1900; y = WATER_Y + 1; } else if (Forms.LIST[i].hero) { x = 600; z = 1330; y = 58; } else if (d === 'air') { x = 600; z = 1760; y = 46; } else if (i !== 1) z = 1520;
    P.pos.set(x, y, z); P.x = x; P.y = y; P.z = z; P.fx = 0; P.fy = 0; P.fz = -1; P.speed = d === 'air' ? 24 : 0; P.vx = P.vy = 0; P.vz = -P.speed; Forms.go(i, { force: true, quiet: true }); P.inv = 4; P.phase = 'drive';
  }

  /* Serbest dolaşmada yok olunca: aynı makine, patladığın yerin yakını. Jet pistten kalkar, üste patlayan üste kalır */
  function back(i, x, z) { if (!i) return; launch(i); Forms.st.blend = 0; if (Forms.LIST[i].dom === 'land' && z > CITY_HALF + 200 && Math.abs(x - BASE.x) < 700) return; Forms.warp(x, z); }

  /* ---------------- arayüz ---------------- */
  function render() {
    const i = cur(), L = Forms.LIST; let h = '';
    L.forEach((f, k) => { if (k && !f.impl) return; h += '<button type="button" id="mk-' + k + '" class="mk' + (k === i ? ' sel' : '') + '" data-i="' + k + '" aria-pressed="' + (k === i) + '"><kbd>' + Forms.keyOf(k) + '</kbd><svg viewBox="0 0 48 20" aria-hidden="true"><path fill-rule="evenodd" d="' + ICON[f.id] + '"/></svg><b>' + (f.short || f.name) + '</b></button>'; });
    $('mkList').innerHTML = h; for (const b of $('mkList').children) Vitrin.dress(b, Number(b.dataset.i)); $('mkDesc').textContent = L[i].desc; $('goText').textContent = L[i].hero ? 'ŞEHRE ATLA' : GO[L[i].dom];
    $('condTime').textContent = Weather.label('time'); $('condWx').textContent = Weather.label('weather');
    $('btnTune').hidden = !Tune.able(); snug();
  }
  /* Dar kartta uzun ad (UÇAKSAVAR, DEV ROBOT) kesilmesin: harfler yandan sıkıştırılır */
  function snug() { const L = [...$('mkList').children].map(b => [b.lastElementChild, b.clientWidth - 11]); for (const q of L) q[0].style.transform = ''; const W = L.map(q => q[0].offsetWidth); L.forEach((q, i) => { if (q[1] > 0 && W[i] > q[1]) q[0].style.transform = 'scaleX(' + Math.max(0.6, q[1] / W[i]).toFixed(3) + ')'; }); }
  /* Dar ekranda seçim sol sütunun kaydırılan bölümüne, yatık telefonda sağ sütunun başına taşınır */
  function dock() { const m = $('garage'), small = window.matchMedia('(max-width: 1180px)').matches, flat = window.matchMedia('(max-width: 900px) and (orientation: landscape), (max-height: 520px) and (orientation: landscape)').matches, to = flat ? $('hangarRight') : small ? $('hangarScroll') : $('hangarMid'); if (m.parentNode !== to) to.insertBefore(m, to.firstChild); }
  function init() {
    const keep = (id) => { render(); UI.focusOn(id); };
    $('mkList').addEventListener('click', (e) => { const b = e.target.closest('.mk'); if (!b) return; Sfx.init(); Sfx.ui(); const i = Number(b.dataset.i); pick(i); UI.focusOn('mk-' + i); });
    $('btnTime').addEventListener('click', () => { Sfx.init(); Sfx.ui(); step('time', Weather.TIMES); keep('btnTime'); }); $('btnWx').addEventListener('click', () => { Sfx.init(); Sfx.ui(); step('weather', Weather.KINDS); keep('btnWx'); });
    window.addEventListener('resize', () => { dock(); snug(); }); dock(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(snug);
  }
  function step(k, L) { const c = L.findIndex(x => x[0] === (Save.opt[k] || '')); Weather.pick(k, L[(c + 1) % L.length][0]); }

  return { init, render, show, reset, launch, back, pick, get shown() { return shown; }, cur, ICON };
})();
