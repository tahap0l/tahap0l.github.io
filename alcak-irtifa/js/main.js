'use strict';
/* Ana döngü ve oyun durumu: açılış, hangar, uçuş, duraklatma, sorti sonu */

const Game = (() => {
  let state = 'boot', last = 0, fpsT = 0, fpsN = 0, fps = 60, maxTier = 'ultra', lastPixels = 0, resizeTimer = 0;
  const auto = { tier: 'high', scale: 1, low: 0, good: 0, raisedAt: 0, noRaise: false };
  const TIERS = ['low', 'medium', 'high', 'ultra'];

  function byId(id) { return document.getElementById(id); }
  function fail(msg) {
    state = 'dead';
    const l = byId('loading'); if (l) l.hidden = true;
    byId('fatalText').textContent = msg;
    byId('fatal').hidden = false;
  }
  function loading(text, veil) { Music.fill(3); byId('loadText').textContent = text; byId('loading').classList.toggle('veil', !!veil); byId('loading').hidden = false; }
  function loaded() { byId('loading').hidden = true; }
  /* Ağır işi, "hazırlanıyor" yazısı ekrana çizildikten sonra yap */
  function after(fn) { requestAnimationFrame(() => setTimeout(() => { try { fn(); } catch (e) { console.error(e); fail('Beklenmeyen bir hata oluştu: ' + (e && e.message ? e.message : e)); } }, 30)); }

  function buildSector(i) {
    Weather.bake(i);
    City.build(i); if (typeof Traffic !== 'undefined') Traffic.sector();
  }

  /* "Otomatik" ayarında: birkaç kareyi GPU ile eşzamanlı çizip süresini ölçer; 60 kare/sn'yi rahat tutan en yüksek kademeyi ve çözünürlüğü seçer */
  function calibrate() {
    fpsT = 0; fpsN = 0; auto.low = 0; auto.good = 0; auto.noRaise = false; auto.raisedAt = 0;
    if (Save.opt.quality !== 'auto') { Gfx.setQuality(Save.opt.quality, 1); lastPixels = Gfx.pixels; return; }
    let tier = maxTier, scale = 1, t = 0;
    try {
      Player.benchView();
      Gfx.setQuality(tier, 1);
      t = Gfx.bench(4);
      if (tier === 'ultra' && t > 12.5) { tier = 'high'; Gfx.setQuality(tier, 1); t = Gfx.bench(4); }
      if (tier === 'high' && t > 12) { tier = 'medium'; Gfx.setQuality(tier, 1); t = Gfx.bench(4); }
      if (tier === 'medium' && t > 12) {
        scale = Math.round(clamp(Math.sqrt(8 / Math.max(1, t - 4)), 0.4, 1) * 20) / 20;
        if (scale < 0.65) { tier = 'low'; scale = 1; Gfx.setQuality(tier, 1); t = Gfx.bench(4); }
      }
      if (tier === 'low' && t > 12) scale = Math.round(clamp(Math.sqrt(7 / Math.max(1, t - 4)), 0.5, 1) * 20) / 20;
    } catch (e) { tier = 'medium'; scale = 1; }
    auto.tier = tier; auto.scale = scale;
    Gfx.setQuality(tier, scale);
    lastPixels = Gfx.pixels;
  }
  function applyQuality() { calibrate(); }

  function loadSector(i) {
    if (state !== 'menu') return;
    state = 'busy';
    loading('Sektör hazırlanıyor…', true);
    after(() => { buildSector(i); World.begin(false); state = 'menu'; UI.refresh(); loaded(); });
  }

  /* Uçuşa geç: girdi açılır, imleç gizlenir */
  function enter() {
    Input.flush(); Input.enabled = true; Player.regrip(); Gfx.flood(null);
    document.body.classList.add('playing');
    Vitrin.off(); state = 'play'; last = performance.now();
  }
  function leave() { MapView.stop(); Input.enabled = false; document.body.classList.remove('playing'); }

  function takeoff() {
    if (state !== 'menu' && state !== 'summary') return;
    Events.clear(); Sfx.init(); Sfx.ui();
    UI.hideAll();
    const go = () => {
      Player.spawn();
      World.begin(true); Traffic.reset();
      Hud.reset(); Hud.visible(true); Garage.launch(); Events.spotList();
      if (!Save.opt.seenHelp) { Hud.hint(16); Save.opt.seenHelp = true; Save.saveOpt(); }
      Save.data.sorties++; Save.commit(false);
      enter();
      loaded();
      UI.focusOn('hud');      // odak verilemezse klavye yine pencereden okunur
    };
    const want = Save.data.sector;
    if (City.dirty || City.sectorIdx !== want) {
      state = 'busy';
      loading('Kalkış hazırlanıyor…', true);
      after(() => { buildSector(want); go(); });
    } else go();
  }

  /* Motor sesleri, titreşim ve direksiyon kuvveti kesilir */
  function hush() { Sfx.engine(false, 0, false); Sfx.rival(0); Sfx.motor(null); Sfx.tyres(0, 0); Pads.relax(); }
  function pause() {
    if (state !== 'play') return;
    state = 'paused';
    leave();
    hush();
    UI.showPause();
  }
  function resume() {
    if (state !== 'paused') return;
    UI.hideAll();
    enter();
  }

  /* Uçak pistte durdu: onarım, ikmal ve yükseltme ekranı. Sorti sürer, puan ve tehdit seviyesi korunur */
  function landed() {
    if (state !== 'play') return;
    leave(); hush();
    state = 'base';
    Hud.visible(false, true);
    Save.commit(true);
    UI.showService();
  }
  function relaunch() {
    if (state !== 'base') return;
    Sfx.init(); Sfx.ui();
    UI.hideAll();
    Player.relaunch();
    Hud.visible(true, true);
    enter();
    UI.focusOn('hud');
  }

  function endSortie(dead) {
    if (state !== 'play' && state !== 'paused' && state !== 'base') return;
    const S = World.S, d = Save.data, i = City.sectorIdx;
    const record = S.score > (d.best[i] || 0);
    if (record) d.best[i] = S.score;
    Save.commit(true);
    leave();
    Hud.visible(false);
    hush();
    state = 'summary';
    UI.showSummary(dead, record);
  }
  function playerDown() { if (Events.on) { Events.dead(); return; } endSortie(true); }

  /* ---------------- fotoğraf modu ve harita ---------------- */
  function side(name, view) {
    if (state === name) { view.leave(); state = 'play'; Hud.visible(true, true); enter(); UI.focusOn('hud'); return true; }
    if ((state !== 'play' && state !== 'paused') || !Player.alive) return false; if (state === 'paused') UI.hideAll(); state = name; leave(); hush(); Hud.visible(false, true); view.enter(); return true;
  }
  function photo() { return side('photo', Photo); }
  function map() { return side('map', MapView); }

  /* ---------------- etkinlikler ---------------- */
  /* Menüden, oyundan, duraklatmadan ya da sonuç ekranından başlar; şehir yalnızca gerekiyorsa yeniden kurulur */
  function event(id) {
    if (!Events.find(id) || !['menu', 'play', 'paused', 'summary', 'evend', 'pick'].includes(state)) return;
    Sfx.init(); Sfx.ui(); const live = state !== 'menu' && state !== 'summary' && Player.alive, again = Events.on && Events.E.def.id === id, want = live ? City.sectorIdx : Save.data.sector;
    const go = () => {
      UI.hideAll(); if (!live) { Events.clear(); Player.spawn(); World.begin(true); Traffic.reset(); Save.data.sorties++; Save.commit(false); }
      Player.loadout(); Hud.reset(); Hud.visible(true, true); Events.begin(id, again); enter(); loaded(); UI.focusOn('hud');
    };
    const re = City.sectorIdx !== want || (!live && City.dirty), cold = Events.find(id).kind === 'mix' && !Relay.ready;      // parkur ilk kez kurulurken bekleme ekranı görünür
    if (re || cold) { state = 'busy'; UI.hideAll(); Hud.visible(false); loading('Etkinlik hazırlanıyor…', true); after(() => { if (re) buildSector(want); go(); }); } else go();
  }
  /* Haritadaki işarette birden çok etkinlik varsa seçim penceresi açılır */
  function pickEvent(ids) { if (state !== 'play') return; state = 'pick'; leave(); hush(); UI.showEvents(ids); }
  function eventsClosed() { if (state === 'pick') { UI.hideAll(); enter(); UI.focusOn('hud'); } }
  function eventEnd(res) { if (state !== 'play') return; state = 'evend'; Input.enabled = false; document.body.classList.remove('playing'); hush(); Hud.visible(false, true); UI.showEventEnd(res); }
  function leaveEvent() {
    if (state !== 'evend' && state !== 'paused') return; Sfx.ui(); UI.hideAll(); const alive = Player.alive; Events.clear(); if (!alive) { Player.spawn(); Garage.launch(); } else Player.loadout(); World.wake(); Player.inv = 2; Player.invHit = false; if (alive) Player.regrip(); Hud.reset(); Hud.visible(true, true); enter(); UI.focusOn('hud');
  }

  function toMenu() {
    if (state !== 'summary' && state !== 'paused' && state !== 'evend') return; if (state === 'evend') { Save.commit(true); leave(); Hud.visible(false); hush(); }
    Events.clear(); UI.hideAll();
    state = 'busy';
    loading('Hangara dönülüyor…', true);
    after(() => {
      if (City.dirty || City.sectorIdx !== Save.data.sector) buildSector(Save.data.sector);
      World.begin(false); Garage.reset();
      state = 'menu';
      UI.showHangar();
      loaded();
    });
  }

  function afterReset() {
    if (state === 'paused') { state = 'summary'; Hud.visible(false); }
    if (state === 'summary') { toMenu(); return; }
    if (state === 'menu') { UI.refresh(); if (City.sectorIdx !== Save.data.sector) loadSector(Save.data.sector); }
  }

  function toggleMute() {
    Save.opt.mute = !Save.opt.mute; Save.saveOpt();
    Sfx.applyVolume();
    if (state === 'play') Hud.banner(Save.opt.mute ? 'SES KAPALI' : 'SES AÇIK', '', 'info');
  }

  /* Oyun sırasında (yalnızca "Otomatik" ayarında): kare hızı düşük kalırsa önce çözünürlüğü, sonra kademeyi indirir;
     uzun süre rahat kalırsa çözünürlüğü geri yükseltir. Yükseltme tutmazsa bir daha denemez. */
  function autoQuality(raw) {
    if (document.hidden || (state !== 'play' && state !== 'menu' && state !== 'base')) { fpsT = 0; fpsN = 0; return; }
    if (raw > 0.1) return;
    fpsT += raw; fpsN++;
    if (fpsT < 2) return;
    fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    if (Save.opt.quality !== 'auto') return;
    if (fps < 50) { auto.low++; auto.good = 0; }
    else { auto.low = 0; auto.good = fps >= 57 ? auto.good + 1 : 0; }
    if (auto.low >= 2) {
      auto.low = 0;
      if (auto.raisedAt && performance.now() - auto.raisedAt < 25000) auto.noRaise = true;
      const i = TIERS.indexOf(auto.tier);
      if (auto.scale > 0.62) auto.scale = Math.max(0.6, Math.round((auto.scale - 0.1) * 20) / 20);
      else if (i > 0) { auto.tier = TIERS[i - 1]; auto.scale = i >= 2 ? 0.9 : 1; }
      else if (auto.scale > 0.5) auto.scale = 0.5;
      else return;
      Gfx.setQuality(auto.tier, auto.scale);
      lastPixels = Gfx.pixels;
    } else if (auto.good >= 6 && auto.scale < 1 && !auto.noRaise) {
      auto.good = 0;
      auto.scale = Math.min(1, Math.round((auto.scale + 0.1) * 20) / 20);
      auto.raisedAt = performance.now();
      Gfx.setQuality(auto.tier, auto.scale);
      lastPixels = Gfx.pixels;
    }
  }

  /* Pencere boyutu belirgin değişince (ör. tam ekran) kaliteyi yeniden ölç */
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state === 'boot' || state === 'dead' || state === 'busy') return;
      Gfx.resize(false);
      const p = Gfx.pixels;
      if (Save.opt.quality === 'auto' && lastPixels > 0 && (p > lastPixels * 1.3 || p < lastPixels * 0.7)) calibrate();
      last = performance.now();
    }, 500);
  }

  /* Yakın gölge haritası: jette ileriye geniş, kara araçlarında ve kokpitte dar ve keskin */
  const SF = { half: 90, nx: 0, ny: 0, nz: 0 };
  function sunFocus() {
    const P = Player, hl = Math.hypot(P.fx, P.fz) || 1, fx = P.fx / hl, fz = P.fz / hl, F = P.form ? Forms.impl[P.form] : null, tight = (state === 'play' || state === 'evend' || state === 'pick' || state === 'photo') && ((F && !F.wide) || (P.cam === 1 && !F));
    if (!tight) { Gfx.updateSun(P.x + P.fx * 140, P.z + P.fz * 140); return; }
    const c = Gfx.camera, h = F ? F.sun || 46 : 40, k = Math.min(h * 0.72, 30); let dx = fx, dz = fz; if (F && P.cam !== 1) { dx = P.x - c.position.x; dz = P.z - c.position.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    SF.half = h; SF.nx = P.x + dx * k; SF.nz = P.z + dz * k; SF.ny = Math.max(0, P.y - (F ? 2 : 0)); Gfx.updateSun(P.x + fx * 120, P.z + fz * 120, SF);
  }
  /* Hangarda ve sonuç ekranında araç net, arkası yumuşak */
  function lens() { const f = Gfx.fx, c = Gfx.camera.position, on = !Gfx.lite && (state === 'menu' || state === 'base' || (state === 'evend' && !Race.R.on)); if (state === 'photo') return; f.dof = on ? (state === 'menu' && Vitrin.wide ? 0.2 : 0.42) : 0; if (on) f.focus = Math.hypot(c.x - Player.x, c.y - Player.y, c.z - Player.z) * (state === 'menu' && Vitrin.wide ? 1.12 : 1); }
  function frame(now) {
    requestAnimationFrame(frame);
    if (state === 'dead' || state === 'boot') return;
    const raw = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    let dt = Math.min(0.05, raw);
    Gfx.resize(false); Hud.resize();
    Pads.poll(raw, state === 'play'); Input.tick(raw); Panels.tick(raw);

    Music.tick(raw); if (Input.take('radio') && state === 'play') Music.cycle();
    if (Input.take('mute')) toggleMute();
    if (Input.take('photo')) photo(); if (Input.take('map')) map();
    if (Input.take('pause')) {
      if (state === 'photo') photo(); else if (state === 'map') map(); else
      if (UI.panelOpen) { UI.closePanel(); eventsClosed(); }
      else if (state === 'play') pause();
      else if (state === 'paused') resume();
    }

    if (state === 'play' || state === 'evend') {
      const slow = MapView.diving ? 0.1 : Forms.st.slow > 0 ? 0.45 : 1, rt = dt; if (slow < 1) dt *= slow;                  // biçim değişirken zaman bir an yavaşlar
      dt *= Events.pace(); Player.update(dt); Events.tick(dt, rt);
      World.update(dt); Traffic.update(dt);
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
      Player.camera(dt); Events.cam(rt); MapView.fall(rt);
    } else if (state === 'menu') {
      Player.menuUpdate(dt);
      World.update(dt);
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
    } else if (state === 'base') {
      Player.service(dt);
      World.update(dt);
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
      Player.parkedCam(dt);
      UI.serviceTick(dt);
    } else if (state === 'summary') {
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
      if (Player.phase === 'parked') Player.parkedCam(dt); else Player.camera(dt);
    }

    if (state === 'map') {                                            // harita: dünya durur, kamera maketin çevresinde gezer
      MapView.tick(raw); City.update(0); Sea.update(raw); Deep.update(0); World.draw(); Traffic.draw(); Race.draw(Gfx.time); MapView.sun(); MapView.lens(); Clouds.update(0, state, City.sectorIdx); Gfx.render(raw); MapView.draw(); Hud3D.render(); return;
    }
    if (state === 'photo') { Photo.tick(raw); Weather.still(); } else { Weather.update(dt, state === 'play' || state === 'evend'); Player.visuals(Gfx.time, dt); }
    Deep.update(dt); World.draw(); Traffic.draw(); Race.draw(Gfx.time);
    sunFocus(); lens(); Clouds.update(dt, state, City.sectorIdx);
    Gfx.render(raw);
    if (state === 'play') Hud.frame(dt); else if (state !== 'evend') Vitrin.tilt(raw);
    if (state === 'play' || state === 'paused' || state === 'pick') Hud3D.render(); else if (state === 'evend') Hud3D.ceremony(raw); else if (state === 'menu' && Gfx.wall > 3) Hud3D.warm();
    autoQuality(raw);
  }

  async function boot(hot) {
    try {
      if (typeof THREE === 'undefined') { fail('Grafik kitaplığı yüklenemedi. İnternet bağlantını kontrol edip sayfayı yeniden yükle.'); return; }
      Save.load();
      if (hot && hot.save) Save.adopt(hot.save);
      try {
        await Promise.race([
          Promise.all([document.fonts.load('900 40px "Big Shoulders Stencil"'), document.fonts.load('600 14px "Barlow Semi Condensed"'), document.fonts.load('700 14px "B612 Mono"')]),
          new Promise(r => setTimeout(r, 2500))
        ]);
      } catch (e) { /* yazı tipi gelmezse yedek yazı tipiyle devam */ }
      try { Gfx.init(byId('gl')); }
      catch (e) { console.error(e); fail('Bu tarayıcıda 3B grafik (WebGL) açılamadı. Donanım hızlandırmayı açıp yeniden dene.'); return; }
      const sm = window.screen ? Math.min(window.screen.width, window.screen.height) : 1000;
      if (navigator.maxTouchPoints > 1 && sm < 820) maxTier = 'medium';
      Tex.build();
      Fx.init();
      World.init();
      Player.init();
      Hud.init();
      UI.init();
      Input.init(byId('stage')); Pads.autoForce();
      buildSector(Save.data.sector);
      World.begin(false);
      /* hangar görüntüsünü kur, gölgelendiricileri derlet ve kaliteyi ölç (yükleme ekranı açıkken) */
      Player.menuUpdate(0.016); Player.visuals(0); World.draw();
      Gfx.updateSun(Player.x + Player.fx * 140, Player.z + Player.fz * 140);
      calibrate();
      window.addEventListener('resize', onResize);
      Save.onChange(() => { if (state === 'menu') { UI.refresh(); if (City.sectorIdx !== Save.data.sector) loadSector(Save.data.sector); } });
      document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
      window.addEventListener('blur', () => pause());
      state = 'menu';
      UI.showHangar();
      loaded();
      last = performance.now();
      requestAnimationFrame(frame);
      Save.initCloud();
    } catch (e) {
      console.error(e);
      fail('Oyun başlatılamadı: ' + (e && e.message ? e.message : e));
    }
  }

  function onContextLost() { fail('Grafik bağlantısı koptu. Devam etmek için sayfayı yeniden yükle; ilerlemen kayıtlı.'); }

  /* Sayfa yeni sürüme geçerken ilerleme taşınır */
  let started = false;
  function start(data) { if (started) return; started = true; boot(data || {}); }
  const hot = window.claude && window.claude.hot;
  if (hot && typeof hot.snapshot === 'function') { try { hot.snapshot(() => ({ save: Save.snapshot() })); } catch (e) { /* yok say */ } }
  if (hot && typeof hot.ready === 'function') {
    try { hot.ready(start); } catch (e) { start({}); }
    setTimeout(() => start((hot && hot.data) || {}), 1500);
  } else start((hot && hot.data) || {});

  return {
    event, photo, map, pickEvent, eventsClosed, eventEnd, leaveEvent, takeoff, pause, resume, landed, relaunch, endSortie, playerDown, toMenu, loadSector, applyQuality, afterReset, onContextLost,
    get state() { return state; }, get fps() { return fps; }, get auto() { return auto; }
  };
})();

window.__ai = { Ramps, Relay, Clouds, Wreck, Hud3D, Weather, MapView, Vitrin, Photo, Heli, Garage, Panels, Game, World, Player, City, Gfx, Save, Hud, UI, Input, Pads, Fx, Base, Jet, Sfx, Forms, Veh, Car, Cockpit, Sea, Sky, Tank, Flak, Boat, Sub, Deep, Mech, Dragon: typeof Dragon !== 'undefined' ? Dragon : null, Ufo: typeof Ufo !== 'undefined' ? Ufo : null, Traffic: typeof Traffic !== 'undefined' ? Traffic : null, Colossus: typeof Colossus !== 'undefined' ? Colossus : null, Terrain: typeof Terrain !== 'undefined' ? Terrain : null, Events, Race, Trackside, Music, Photo, MapView };
