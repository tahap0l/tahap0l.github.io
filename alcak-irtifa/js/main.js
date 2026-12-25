'use strict';
/* Ana döngü ve oyun durumu: açılış, hangar, uçuş, duraklatma, sorti sonu */

const Game = (() => {
  let state = 'boot', last = 0, fpsT = 0, fpsN = 0, fps = 60, maxTier = 'ultra', lastPixels = 0, resizeTimer = 0;
  const auto = { tier: 'high', scale: 1, low: 0, good: 0, calm: 0, raisedAt: 0, noRaise: false, pend: false, dirty: false };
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
  /* Yeni yerdeki ilk birkaç kare (dokular, arazi) perdenin arkasında çizilir, sonra perde kalkar */
  /* Uzak bir yere ışınlanırken: perde en az t saniye kalır, kareler düzelince kalkar (en çok 2,5 sn). Ekran kartının yeni yeri ilk kez hazırlaması perdenin arkasında kalır */
  function veil(text, t) { loading(text, true); const t0 = performance.now(); let p = t0, ok = 0; const f = () => { const n = performance.now(); ok = n - p < 45 ? ok + 1 : 0; p = n; if (state !== 'play' || (n - t0 > t * 1000 && ok > 8) || n - t0 > 2500) loaded(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }
  function reveal(n) { const t0 = performance.now(); let p = t0, ok = 0, lim = t0 + 700; const f = () => { const t = performance.now(), d = t - p; p = t; ok = d < 45 ? ok + 1 : 0; if (d > 140) lim = Math.min(t0 + 5000, t + 500); if (state === 'play' && ok < n + 4 && t < lim) requestAnimationFrame(f); else loaded(); }; requestAnimationFrame(f); }
  /* Ağır işi, "hazırlanıyor" yazısı ekrana çizildikten sonra yap */
  function after(fn) { requestAnimationFrame(() => setTimeout(async () => { try { await fn(); } catch (e) { console.error(e); fail('Beklenmeyen bir hata oluştu: ' + (e && e.message ? e.message : e)); } }, 30)); }

  function buildSector(i) {
    Weather.bake(i);
    City.build(i); if (typeof Traffic !== 'undefined') Traffic.sector();
  }

  /* Ölçüme nereden başlanacağı: aynı ekran kartı ve benzer pencerede yapılmış son ölçüm; yoksa kartın adından tahmin */
  function guess() {
    if (Save.opt.quality !== 'auto') return [Save.opt.quality, 1];
    const g = Gfx.gpuName(), m = Save.opt.perf, px = area(), cap = (t) => TIERS[Math.min(TIERS.indexOf(t), TIERS.indexOf(maxTier))];
    if (m && m.g === g && px > m.p * 0.75 && px < m.p * 1.33) return [cap(m.t), m.s];
    if (/Arc\b|RTX|GTX (?:9[78]|1[06])|RX \d{4}|Quadro|Titan/i.test(g)) return [cap('ultra'), 1];
    return [cap(/SwiftShader|llvmpipe|Basic Render|Intel|Mali|Adreno|PowerVR|Radeon\(TM\) (?:Graphics|R\d|Vega)|Vega \d\b/i.test(g) ? 'medium' : 'high'), 1];
  }
  function area() { const d = window.devicePixelRatio || 1; return Math.round(innerWidth * innerHeight * d * d); }
  function remember() { Save.opt.perf = { v: 3, g: Gfx.gpuName(), p: area(), t: auto.tier, s: auto.scale }; Save.saveOpt(); }

  /* "Otomatik" ayarında: birkaç kareyi GPU ile eşzamanlı çizip süresini ölçer; 60 kare/sn'yi rahat tutan en yüksek kademeyi ve çözünürlüğü seçer.
     Her kademede bir kez durur (yield): açılışta bu arada gölgelendiriciler topluca derlenir, oyun sürerken beklenmez */
  function* trial() {
    const at = function* (n, s) { Gfx.setQuality(n, s); yield; const t = Gfx.bench(6); if (Gfx.renderer.getContext().isContextLost()) throw new Error('ekran kartı bağlantısı koptu'); return t; }, top = TIERS.indexOf(maxTier);
    let [tier, scale] = guess();
    Player.benchView();
    let t = yield* at(tier, scale);
    if (scale < 1) {
      if (t > 5 && t < 13) { auto.noRaise = true; return [tier, scale]; }      // son ölçüm hâlâ geçerli: oyun sürerken yeniden yükseltip indirmeye gerek yok
      scale = 1; t = yield* at(tier, 1);
    }
    for (let i = TIERS.indexOf(tier) + 1; i <= top && t < 4.5; i++) {  // tahmin düşük kalmış: yukarıyı dene
      const u = yield* at(TIERS[i], 1); if (u > 11.5) { t = yield* at(tier, 1); break; }
      tier = TIERS[i]; t = u;
    }
    if (tier === 'ultra' && t > 12.5) { tier = 'high'; t = yield* at(tier, 1); }
    if (tier === 'high' && t > 12) { tier = 'medium'; t = yield* at(tier, 1); }
    if (tier === 'medium' && t > 12) {
      scale = Math.round(clamp(Math.sqrt(8 / Math.max(1, t - 4)), 0.4, 1) * 20) / 20;
      if (scale < 0.65) { tier = 'low'; scale = 1; t = yield* at(tier, 1); }
    }
    if (tier === 'low' && t > 12) scale = Math.round(clamp(Math.sqrt(7 / Math.max(1, t - 4)), 0.5, 1) * 20) / 20;
    return [tier, scale];
  }
  function settled(r) { auto.tier = r[0]; auto.scale = r[1]; Gfx.setQuality(r[0], r[1]); lastPixels = Gfx.pixels; remember(); }
  function calibrate() {
    fpsT = 0; fpsN = 0; auto.low = 0; auto.good = 0; auto.noRaise = false; auto.raisedAt = 0; auto.pend = false; auto.dirty = false;
    if (Save.opt.quality !== 'auto') { Gfx.setQuality(Save.opt.quality, 1); lastPixels = Gfx.pixels; return; }
    let r; try { const g = trial(); do r = g.next(); while (!r.done); } catch (e) { console.error(e); r = { value: ['medium', 1] }; }
    settled(r.value);
  }
  /* Açılıştaki ölçüm: yükleme ekranı akarken */
  async function calibrateFirst() {
    if (Save.opt.quality !== 'auto') { calibrate(); return; }
    let r; try { const g = trial(); while (!(r = g.next()).done) { if (!Gfx.canDry) continue; Gfx.setDry(true); Gfx.render(0); Gfx.setDry(false); await Gfx.settle(); } } catch (e) { console.error(e); r = { value: ['medium', 1] }; }
    settled(r.value);
  }
  function applyQuality() { if (Save.opt.crash && Save.opt.quality !== 'auto') { Save.opt.crash = null; maxTier = Gfx.small ? 'medium' : 'ultra'; Gfx.plain = false; Save.saveOpt(); } calibrate(); }      // oyuncu kaliteyi eliyle seçti: güvenli sınır kalkar

  function loadSector(i) {
    if (state !== 'menu') return;
    state = 'busy';
    loading('Sektör hazırlanıyor…', true);
    after(() => { buildSector(i); World.begin(false); state = 'menu'; UI.refresh(); loaded(); });
  }

  /* Uçuşa geç: girdi açılır, imleç gizlenir */
  function enter() {
    Online.still(false);
    Input.flush(); Input.enabled = true; Player.regrip(); Gfx.flood(null);
    document.body.classList.add('playing');
    Vitrin.off(); state = 'play'; last = performance.now();
  }
  function leave() { Online.still(true); MapView.stop(); Input.enabled = false; document.body.classList.remove('playing'); }

  function takeoff() {
    if (state !== 'menu' && state !== 'summary') return; if (Online.wait) Online.cancel();
    Events.clear(); Sfx.init(); Sfx.ui();
    UI.hideAll(); if (auto.pend) lower();
    const go = () => {
      Player.spawn();
      World.begin(true); Traffic.reset();
      Hud.reset(); Hud.visible(true); Garage.launch(); Events.spotList(); if (World.free) Hud.banner('SERBEST DOLAŞMA', 'Düşman yok, hasar yok, cephane ve nitro bitmez', 'info');
      if (!Save.opt.seenHelp) { Hud.hint(16); Save.opt.seenHelp = true; Save.saveOpt(); }
      Save.data.sorties++; Save.commit(false);
      enter();
      reveal(3);
      UI.focusOn('hud');      // odak verilemezse klavye yine pencereden okunur
    };
    const want = Save.data.sector;
    const re = City.dirty || City.sectorIdx !== want;
    if (re || !Prova.done) {
      state = 'busy';
      loading(Prova.done ? 'Kalkış hazırlanıyor…' : 'Makineler hazırlanıyor…', Prova.done);
      after(async () => { if (re) buildSector(want); if (Prova.done) Gfx.prime(); else await Prova.run(bar); go(); });
    } else go();
  }

  /* Çevrimiçi sorti: oda hazır olunca Online çağırır. Şehir odanın sektörüne göre kurulur, cb makineyi sahaya koyar */
  function online(sec, cb, text) {
    if (state === 'busy' || state === 'boot' || state === 'dead') return false; if (state === 'photo') photo(); if (state === 'map') map();
    Events.clear(); Sfx.init(); UI.hideAll(); leave(); hush(); Hud.visible(false); if (auto.pend) lower(); const re = City.dirty || City.sectorIdx !== sec; state = 'busy'; loading(text || 'Oda hazırlanıyor…', Prova.done);
    after(async () => { if (re) buildSector(sec); if (Prova.done) Gfx.prime(); else await Prova.run(bar); Player.spawn(); World.begin(true, Online.S.free); Traffic.reset(); Hud.reset(); Hud.visible(true); Events.spotList(); Save.data.sorties++; Save.commit(false); state = 'play'; cb(); enter(); reveal(3); UI.focusOn('hud'); }); return true;
  }

  /* Motor sesleri, titreşim ve direksiyon kuvveti kesilir */
  function hush() { Sfx.engine(false, 0, false); Sfx.rival(0); Sfx.motor(null); Sfx.tyres(0, 0); Ffb.relax(); Titre.stop(); }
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
    if (Online.on) { if (state === 'play') pause(); toMenu(); return; }
    if (state !== 'play' && state !== 'paused' && state !== 'base') return;
    const S = World.S, d = Save.data, i = City.sectorIdx;
    const record = S.score > (d.best[i] || 0);
    if (record) d.best[i] = S.score;
    Save.commit(true);
    leave();
    Hud.visible(false);
    hush();
    if (World.free) { state = 'paused'; toMenu(); return; }
    state = 'summary';
    UI.showSummary(dead, record);
  }
  function playerDown() { if (Online.on) { Online.down(); return; } if (Events.on) { Events.dead(); return; } if (World.free) { Player.spawn(); Garage.launch(); Hud.reset(); return; } endSortie(true); }
  /* Sorti ile serbest dolaşma arasında geçiş: hangarda seçim, duraklatınca anında */
  function free(v) { Save.opt.free = !!v; Save.saveOpt(); if (state !== 'paused' || Events.on || Online.on) return; World.roam(v); resume(); if (v) Hud.banner('SERBEST DOLAŞMA', 'Düşman yok, hasar yok, cephane ve nitro bitmez', 'info'); else Hud.banner('SORTİ', 'Düşmanlar ve görevler geri geldi', 'warn'); }

  /* ---------------- fotoğraf modu ve harita ---------------- */
  function side(name, view) {
    if (state === name) { view.leave(); state = 'play'; Hud.visible(true, true); enter(); UI.focusOn('hud'); return true; }
    if ((state !== 'play' && state !== 'paused') || !Player.alive) return false; if (state === 'paused') UI.hideAll(); state = name; leave(); hush(); Hud.visible(false, true); view.enter(); return true;
  }
  function photo() { return side('photo', Photo); }
  function map() { return side('map', MapView); }
  /* Keşif defteri: oyundan J ile açılır, kapanınca kaldığı yerden sürer */
  function book() {
    if (!byId('panelDefter').hidden) { UI.closePanel(); eventsClosed(); return; } if (UI.panelOpen || !['play', 'paused', 'menu'].includes(state)) return;
    Sfx.init(); Sfx.ui(); if (state === 'play') { state = 'pick'; leave(); hush(); } UI.panel('panelDefter');
  }

  /* ---------------- etkinlikler ---------------- */
  /* Menüden, oyundan, duraklatmadan ya da sonuç ekranından başlar; şehir yalnızca gerekiyorsa yeniden kurulur */
  function event(id) {
    if (Online.on || !Events.find(id) || !['menu', 'play', 'paused', 'summary', 'evend', 'pick'].includes(state)) return;
    if (auto.pend) lower(); Sfx.init(); Sfx.ui(); const live = state !== 'menu' && state !== 'summary' && Player.alive, again = Events.on && Events.E.def.id === id, want = live ? City.sectorIdx : Save.data.sector;
    const go = () => {
      UI.hideAll(); if (!live) { Events.clear(); Player.spawn(); World.begin(true); Traffic.reset(); Save.data.sorties++; Save.commit(false); }
      Player.loadout(); Hud.reset(); Hud.visible(true, true); Events.begin(id, again); enter(); reveal(4); UI.focusOn('hud');
    };
    const re = City.sectorIdx !== want || (!live && City.dirty), cold = Events.find(id).kind === 'mix' && !Relay.ready;      // parkur ilk kez kurulurken bekleme ekranı görünür
    if (re || cold || !Prova.done) { state = 'busy'; UI.hideAll(); Hud.visible(false); loading('Etkinlik hazırlanıyor…', Prova.done); after(async () => { if (re) buildSector(want); if (!Prova.done) await Prova.run(bar); else if (re) Gfx.prime(); go(); }); } else { loading('Etkinlik hazırlanıyor…', true); go(); }
  }
  /* Haritadaki işarette birden çok etkinlik varsa seçim penceresi açılır */
  function pickEvent(ids) { if (state !== 'play') return; state = 'pick'; leave(); hush(); UI.showEvents(ids); }
  function eventsClosed() { if (state === 'pick') { UI.hideAll(); enter(); UI.focusOn('hud'); } }
  function eventEnd(res) { if (state !== 'play') return; state = 'evend'; Input.enabled = false; document.body.classList.remove('playing'); hush(); Hud.visible(false, true); UI.showEventEnd(res); }
  function leaveEvent() {
    if (state !== 'evend' && state !== 'paused') return; Sfx.ui(); UI.hideAll(); if (Online.on) { Sprint.quit(); Hud.visible(true, true); enter(); UI.focusOn('hud'); return; } const alive = Player.alive; Events.clear(); if (!alive) { Player.spawn(); Garage.launch(); } else Player.loadout(); World.wake(); Player.inv = 2; Player.invHit = false; if (alive) Player.regrip(); Hud.reset(); Hud.visible(true, true); enter(); UI.focusOn('hud');
  }

  function toMenu() {
    if (state !== 'summary' && state !== 'paused' && state !== 'evend') return; if (Online.on) { Online.quit(true); Hud.visible(false); hush(); } if (state === 'evend') { Save.commit(true); leave(); Hud.visible(false); hush(); }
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
  /* Kademe değişimi bütün gölgelendiricileri yeniler ve zayıf kartta bir saniyeye yakın tekletir: oyun sürerken yapılmaz (çok yavaş değilse), bir sonraki yükleme ekranını bekler */
  function lower() { const i = TIERS.indexOf(auto.tier); auto.pend = false; if (i <= 0 || Save.opt.quality !== 'auto') return; auto.tier = TIERS[i - 1]; auto.scale = i >= 2 ? 0.9 : 1; auto.dirty = true; Gfx.setQuality(auto.tier, auto.scale); lastPixels = Gfx.pixels; }
  function autoQuality(raw) {
    if (document.hidden || (state !== 'play' && state !== 'menu' && state !== 'base')) { fpsT = 0; fpsN = 0; return; }
    if (raw > 0.1) return; if (Sky.baking) { fpsT = 0; fpsN = 0; return; }      // hava değişirken ölçülmez
    fpsT += raw; fpsN++;
    if (fpsT < 2) return;
    fps = fpsN / fpsT; fpsT = 0; fpsN = 0;
    if (Save.opt.quality !== 'auto') return;
    if (fps < 50) { auto.low++; auto.good = 0; }
    else { auto.low = 0; auto.good = fps >= 57 ? auto.good + 1 : 0; }
    if (state === 'play') { auto.calm = auto.low ? 0 : auto.calm + 1; if (auto.calm >= 8) auto.pend = false; } if (auto.dirty && auto.calm >= 4) { auto.dirty = false; remember(); }      // tutan ayar saklanır: bir sonraki açılış buradan başlar
    if (auto.low >= 2) {
      auto.low = 0;
      if (auto.raisedAt && performance.now() - auto.raisedAt < 25000) auto.noRaise = true;
      const i = TIERS.indexOf(auto.tier);
      if (auto.scale > 0.62) auto.scale = Math.max(0.6, Math.round((auto.scale - 0.1) * 20) / 20);
      else if (i > 0) { if (state === 'play' && fps > 32) { if (fps < 44) auto.pend = true; else if (auto.dirty) { auto.dirty = false; remember(); } return; } lower(); return; }
      else if (auto.scale > 0.5) auto.scale = 0.5;
      else return;
      auto.dirty = true; Gfx.setQuality(auto.tier, auto.scale);
      lastPixels = Gfx.pixels;
    } else if (auto.good >= 6 && auto.scale < 1 && !auto.noRaise) {
      auto.good = 0;
      auto.scale = Math.min(1, Math.round((auto.scale + 0.1) * 20) / 20);
      auto.raisedAt = performance.now(); auto.dirty = true;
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
  /* Kare süresi ekranda titremesin: tek tük geciken kare dünyayı sıçratmaz, aradaki fark sonraki karelere yayılır */
  let sm = 1 / 60, debt = 0;
  function pace(raw) {
    if (raw > 0.09) { sm = clamp(sm, 0.004, 0.05); debt = 0; return Math.min(0.05, raw); }
    sm += (raw - sm) * (Math.abs(raw - sm) > sm * 0.45 ? 0.06 : 0.2); debt = clamp(debt + raw - sm, -0.05, 0.05); const pay = debt * 0.12; debt -= pay; return clamp(sm + pay, 0.001, 0.05);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    if (state === 'dead' || state === 'boot') return;
    const raw = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    let dt = pace(raw);
    Gfx.resize(false); Hud.resize();
    Pads.poll(raw, state === 'play'); Input.tick(raw); Panels.tick(raw);

    Online.frame(); Music.tick(raw); if (Input.take('radio') && state === 'play') Music.cycle();
    if (Input.take('mute')) toggleMute();
    if (Input.take('photo')) photo(); if (Input.take('map')) map(); if (Input.take('book')) book();
    if (Input.take('pause')) {
      if (state === 'photo') photo(); else if (state === 'map') map(); else
      if (UI.panelOpen) { UI.closePanel(); eventsClosed(); }
      else if (state === 'play') pause();
      else if (state === 'paused') resume();
    }

    if (state === 'play' || state === 'evend') {
      const slow = Online.on ? 1 : MapView.diving ? 0.1 : Forms.st.slow > 0 ? 0.45 : 1, rt = dt; if (slow < 1) dt *= slow;                  // biçim değişirken zaman bir an yavaşlar
      dt *= Events.pace(); Player.update(dt); Events.tick(dt, rt); Online.tick(dt);
      World.update(dt); Chase.update(dt); Traffic.update(dt); Twister.update(dt);
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
      Player.camera(dt); Events.cam(rt); MapView.fall(rt); if (state === 'play') Defter.tick(rt);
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
    } else if (Online.on) {                                             // duraklatma, harita ve fotoğrafta öteki oyuncular için dünya sürer
      Online.tick(dt); World.update(dt); Traffic.update(dt); Twister.update(dt); City.update(dt); Fx.update(dt); Gfx.tick(dt);
    }

    if (state === 'map') {                                            // harita: dünya durur, kamera maketin çevresinde gezer
      MapView.tick(raw); City.update(0); Sea.update(raw); Deep.update(0); Online.draw(dt); World.draw(); Traffic.draw(); Race.draw(Gfx.time); Chase.draw(Gfx.time); MapView.sun(); MapView.lens(); Clouds.update(0, state, City.sectorIdx); Gfx.render(raw); MapView.draw(); Hud3D.render(); return;
    }
    if (state === 'photo') { Photo.tick(raw); Weather.still(); } else { Weather.update(dt, state === 'play' || state === 'evend'); Player.visuals(Gfx.time, dt); }
    Deep.update(dt); Online.draw(dt); World.draw(); Traffic.draw(); Race.draw(Gfx.time); Chase.draw(Gfx.time);
    sunFocus(); lens(); Clouds.update(dt, state, City.sectorIdx);
    Gfx.render(raw); if (state === 'play') Defter.snap(); else if (state !== 'evend') Defter.idle(raw);
    if (state === 'play') Hud.frame(dt); else if (state !== 'evend') Vitrin.tilt(raw);
    if (state === 'play' || state === 'paused' || state === 'pick') Hud3D.render(); else if (state === 'evend') Hud3D.ceremony(raw); else if (state === 'menu') Prova.warm();
    autoQuality(raw);
  }

  /* Yüklenirken dönen ipuçları; ilk açılışta önce neden beklendiği yazar */
  const TIPS = ['1’den 0’a kadar olan tuşlar seni anında başka bir makineye geçirir.', 'Bulutun içine girersen düşman seni göremez.', 'Tab haritayı açar. Bir yere tıkla, makinenle oraya ışınlan.', 'O tuşu oyunu dondurur; fotoğrafını çek.', 'Ön lastikler kayınca direksiyonu biraz topla, araba yeniden tutunur.', 'T saati, N havayı değiştirir.', 'Serbest dolaşmada düşman ve hasar yoktur. Hangarda ya da duraklatınca seçebilirsin.', 'İnce kule devrilirken çarptığı binayı da sürükler.', 'Direksiyonun geri tepmesini Ayarlar’dan açıp güçlendirebilirsin.', 'Peşine takipçi düştüyse kimse görmezken başka bir makineye dönüş; seni tanımazlar.', 'J keşif defterini açar: şehirde, adada, denizde ve gökte bulunacak 24 yer var.'];
  let tipI = -1, tipT = 0;
  function tips(first) { const el = byId('loadTip'); if (tipI < 0) tipI = Math.floor(Math.random() * TIPS.length); el.textContent = first ? 'İlk açılışta gölgelendiriciler bir kez hazırlanır. Sonraki açılışlar daha hızlıdır.' : TIPS[tipI]; tipT = setInterval(() => { tipI = (tipI + 1) % TIPS.length; el.textContent = TIPS[tipI]; }, 4200); }

  /* Yükleme çubuğu. Her adımdan sonra tarayıcıya bir kare çizecek zaman verilir (arka plandaki sekmede kare gelmez, süre dolunca sürer) */
  function bar(k, text) { byId('loadFill').style.transform = 'scaleX(' + clamp(k, 0, 1).toFixed(3) + ')'; if (text) byId('loadText').textContent = text; }
  const DEAD = {};
  function step(k, text) { if (state === 'dead') throw DEAD; bar(k, text); return new Promise(r => { const t = setTimeout(r, 150); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); }); }

  async function boot(hot) {
    try {
      if (typeof THREE === 'undefined') { fail('Grafik kitaplığı yüklenemedi. İnternet bağlantını kontrol edip sayfayı yeniden yükle.'); return; }
      Save.load();
      if (hot && hot.save) Save.adopt(hot.save);
      tips(!Save.opt.perf);
      try {
        await Promise.race([
          Promise.all([document.fonts.load('900 40px "Big Shoulders Stencil"'), document.fonts.load('600 14px "Barlow Semi Condensed"'), document.fonts.load('700 14px "B612 Mono"')]),
          new Promise(r => setTimeout(r, 2500))
        ]);
      } catch (e) { /* yazı tipi gelmezse yedek yazı tipiyle devam */ }
      await step(0.03);
      const sm = window.screen ? Math.min(window.screen.width, window.screen.height) : 1000;
      if (navigator.maxTouchPoints > 1 && sm < 820) { maxTier = 'medium'; Gfx.small = true; }
      try { Gfx.init(byId('gl')); safe(); const g = guess(); Gfx.setQuality(g[0], g[1]); }
      catch (e) { console.error(e); fail(Save.opt.crash ? 'Tarayıcı, ekran kartı hatasından sonra 3B grafiği kapattı. Tarayıcıyı tamamen kapatıp yeniden aç; oyun daha hafif ayarla başlar.' : 'Bu tarayıcıda 3B grafik (WebGL) açılamadı. Donanım hızlandırmayı açıp yeniden dene.'); return; }
      await step(0.08); Tex.build();
      await step(0.12); Fx.init(); Twister.build();
      World.init();
      Player.init();
      await step(0.18);
      Hud.init();
      UI.init();
      Input.init(byId('stage')); Ffb.auto();
      await step(0.22, 'Şehir kuruluyor…');
      Weather.bake(Save.data.sector); for (const k of City.stages(Save.data.sector)) await step(0.22 + 0.2 * k); Traffic.sector();
      World.begin(false);
      /* hangar görüntüsünü kur, gölgelendiricileri derlet ve kaliteyi ölç (yükleme ekranı açıkken) */
      Player.menuUpdate(0.016); Player.visuals(0); World.draw(); Clouds.update(0.016, 'menu', City.sectorIdx);
      Gfx.updateSun(Player.x + Player.fx * 140, Player.z + Player.fz * 140);
      if (Gfx.dry) {
        Gfx.fx.dof = Gfx.lite ? 0 : 0.42; Gfx.render(0); await step(0.42, 'Işık ve gölgeler hazırlanıyor…');
        await Gfx.settle((n, N) => bar(0.42 + 0.42 * n / N));
        Gfx.setDry(false); Sky.bakeNoise(); Gfx.bakeCloudShadow(); Mats.paint(); Weather.bake(Save.data.sector); await step(0.88, 'Son ayarlar yapılıyor…');
        City.develop(); Gfx.sweep(); await step(0.93);
      }
      await calibrateFirst(); await step(0.97);
      if (Gfx.canDry) {                                         // seçilen kademede hangar görüntüsü hazır olsun; geri kalan her şey arka planda derlenir
        Player.menuUpdate(0.016); Player.visuals(0); World.draw(); Gfx.updateSun(Player.x + Player.fx * 140, Player.z + Player.fz * 140); Gfx.fx.dof = Gfx.lite ? 0 : 0.42;
        Gfx.setDry(true); Gfx.render(0); Gfx.setDry(false); await Gfx.settle(); Forms.prep(); Weather.prep(); Gfx.kick(Gfx.scene); Gfx.soft = true;
      }
      await step(1); clearInterval(tipT);
      window.addEventListener('resize', onResize);
      Save.onChange(() => { if (state === 'menu') { UI.refresh(); if (City.sectorIdx !== Save.data.sector) loadSector(Save.data.sector); } });
      document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
      window.addEventListener('blur', () => pause());
      state = 'menu';
      UI.showHangar(); Lobby.arrive();
      loaded();
      last = upAt = performance.now();
      requestAnimationFrame(frame);
      Save.initCloud();
    } catch (e) {
      if (e === DEAD || state === 'dead') return;                 // ekran kartı bağlantısı yüklenirken koptu: uyarı zaten ekranda
      if (Gfx.renderer && Gfx.renderer.getContext().isContextLost()) { onContextLost(); return; }      // hata, bağlantının koptuğu haberinden önce geldi
      console.error(e);
      fail('Oyun başlatılamadı: ' + (e && e.message ? e.message : e));
    }
  }

  /* Ekran kartı bağlantısı koptu. Açılışta ya da ilk dakikada olduysa o kademe bu karta ağır geliyor demektir: sonraki açılış bir alttan başlar.
     Basamaklar: 0 düşük, 1 orta (sade), 2 orta, 3 yüksek. Uyku ya da sürücü güncellemesi gibi sonradan kopmalar kademeyi değiştirmez */
  let upAt = 0;
  function onContextLost() {
    if (state === 'dead') return; const early = !upAt || performance.now() - upAt < 60000;
    if (early) { const l = { low: 0, medium: Save.opt.crash && Save.opt.crash.l <= 1 ? 1 : 2, high: 3, ultra: 4 }[Gfx.quality]; Save.opt.crash = { g: Gfx.gpuName() || lastGpu, l: Math.max(0, l - 1) }; Save.opt.perf = null; if (Save.opt.quality !== 'auto') Save.opt.quality = 'auto'; Save.saveOpt(); }
    fail(early ? 'Ekran kartı bu görüntü ayarını kaldıramadı. Yeniden yükle; oyun daha hafif ayarla açılır, ilerlemen kayıtlı.' : 'Ekran kartı bağlantısı koptu. Devam etmek için sayfayı yeniden yükle; ilerlemen kayıtlı.');
  }
  let lastGpu = '';
  function safe() { lastGpu = Gfx.gpuName(); const c = Save.opt.crash; if (!c || c.g !== lastGpu) return; maxTier = TIERS[Math.min(TIERS.indexOf(maxTier), [0, 1, 1, 2][c.l])]; Gfx.plain = c.l < 2; }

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
    veil, event, online, photo, map, book, free, pickEvent, eventsClosed, eventEnd, leaveEvent, takeoff, pause, resume, landed, relaunch, endSortie, playerDown, toMenu, loadSector, applyQuality, afterReset, onContextLost,
    get state() { return state; }, get fps() { return fps; }, get auto() { return auto; }
  };
})();

window.__ai = { Defter, Net, Twin, Online, Sprint, Lobby, Chase, Twister, Ramps, Relay, Clouds, Wreck, Hud3D, Weather, MapView, Vitrin, Photo, Heli, Garage, Panels, Game, World, Player, City, Gfx, Save, Hud, UI, Input, Pads, Ffb, Fx, Base, Jet, Sfx, Forms, Veh, Car, Cockpit, Sea, Sky, Tank, Flak, Boat, Sub, Deep, Mech, Dragon: typeof Dragon !== 'undefined' ? Dragon : null, Ufo: typeof Ufo !== 'undefined' ? Ufo : null, Traffic: typeof Traffic !== 'undefined' ? Traffic : null, Colossus: typeof Colossus !== 'undefined' ? Colossus : null, Terrain: typeof Terrain !== 'undefined' ? Terrain : null, Events, Race, Trackside, Music, Photo, MapView };
