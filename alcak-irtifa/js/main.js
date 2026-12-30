'use strict';
/* Ana döngü ve oyun durumu: açılış, hangar, uçuş, duraklatma, sorti sonu */

const Game = (() => {
  let state = 'boot', last = 0, fpsT = 0, fpsN = 0, fps = 60, maxTier = 'ultra', lastPixels = 0, resizeTimer = 0;
  const auto = { tier: 'high', scale: 1, low: 0, good: 0, calm: 0, raisedAt: 0, noRaise: false, pend: false, dirty: false, eco: 0, probe: null, fill: true, busy: 0 };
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
    if(Gfx.fullHD && (Gfx.small || /Intel|Mali|Adreno|PowerVR|SwiftShader/i.test(g))) return ['low',1];
    if (m && m.g === g && px > m.p * 0.75 && px < m.p * 1.33) { if (m.e) { auto.eco = m.e; Gfx.eco = m.e; } return [cap(m.t), Gfx.small ? Math.max(FLOOR, m.s) : m.s]; }
    if (/Arc\b|RTX|GTX (?:9[78]|1[06])|RX \d{4}|Quadro|Titan/i.test(g)) return [cap('ultra'), 1];
    return [cap(/SwiftShader|llvmpipe|Basic Render|Intel|Mali|Adreno|PowerVR|Radeon\(TM\) (?:Graphics|R\d|Vega)|Vega \d\b/i.test(g) ? 'medium' : 'high'), 1];
  }
  function area() { const d = window.devicePixelRatio || 1; return Math.round(innerWidth * innerHeight * d * d); }
  function remember() { Save.opt.perf = { v: 4, g: Gfx.gpuName(), p: area(), t: auto.tier, s: auto.scale, e: auto.eco }; Save.saveOpt(); }
  /* Telefonda görüntü bundan daha bulanık yapılmaz. Yetmezse uzak ayrıntılar, trafik ve gölge yenilemesi kısılır (eco 0..3) */
  const FLOOR = 0.75;
  function setEco(n) { n = clamp(n, 0, 3); if (n === auto.eco && Gfx.eco === n) return false; auto.eco = n; Gfx.eco = n; City.quality(); return true; }

  /* "Otomatik" ayarında: birkaç kareyi GPU ile eşzamanlı çizip süresini ölçer; 60 kare/sn'yi rahat tutan en yüksek kademeyi ve çözünürlüğü seçer.
     Her kademede bir kez durur (yield): açılışta bu arada gölgelendiriciler topluca derlenir, oyun sürerken beklenmez */
  function* trial() {
    const at = function* (n, s) { Gfx.setQuality(n, s); yield; const t = Gfx.small ? Gfx.bench(4, true) : Gfx.bench(6); if (Gfx.renderer.getContext().isContextLost()) throw new Error('ekran kartı bağlantısı koptu'); return t; }, top = TIERS.indexOf(maxTier);
    let [tier, scale] = guess();
    Player.benchView();
    if(Gfx.fullHD){
      const ms=yield* at(tier,1);
      if(ms>17 && tier!=='low') tier=ms>24?'low':'medium';
      setEco(ms>22?2:ms>13?1:0);
      return [tier,1];
    }
    if (Gfx.small) return yield* trialSmall(at,tier,scale);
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
  /* Küçük ekran: aynı kare iki çözünürlükte ölçülür. Fark, çözünürlüğe bağlı yükü; kalanı işlemciyi ve köşe yükünü verir */
  function* trialSmall(at, tier, scale) {
    const m = Save.opt.perf, known = m && m.v === 4 && m.g === Gfx.gpuName(); if (tier !== 'low') tier = maxTier === 'low' ? 'low' : 'medium'; if (known) { auto.fill = true; return [m.t === 'low' ? 'low' : tier, Math.max(FLOOR, scale)]; }
    const t = yield* at(tier, 1); if (t < 11) return [tier, 1]; const u = yield* at(tier, 0.7), fill = Math.max(0, (t - u) / 0.51), rest = Math.max(1, t - fill);
    if (rest > 11 || fill > 16) { tier = 'low'; setEco(rest > 26 ? 2 : rest > 15 ? 1 : 0); const f = fill * 0.55, s = f + rest > 14 ? Math.sqrt(clamp((14 - Math.min(rest, 10)) / Math.max(0.1, f), 0, 1)) : 1; yield* at(tier, 1); return [tier, clamp(Math.round(s * 20) / 20, FLOOR, 1)]; }
    return [tier, clamp(Math.round(Math.sqrt(clamp((13 - rest) / Math.max(0.1, fill), 0, 1)) * 20) / 20, FLOOR, 1)];
  }
  function settled(r) { auto.tier = r[0]; auto.scale = r[1]; Gfx.setQuality(r[0], r[1]); lastPixels = Gfx.pixels; remember(); }
  function calibrate() {
    fpsT = 0; fpsN = 0; auto.low = 0; auto.good = 0; auto.noRaise = false; auto.raisedAt = 0; auto.pend = false; auto.dirty = false; auto.probe = null; auto.fill = true;
    if (Save.opt.quality !== 'auto') { setEco(0); Gfx.setQuality(Save.opt.quality, 1); lastPixels = Gfx.pixels; return; }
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
    Vitrin.off(); state = 'play'; last = performance.now(); Ekran.play(true);
  }
  function leave() { Ekran.play(false); Online.still(true); MapView.stop(); Input.enabled = false; document.body.classList.remove('playing'); }

  /* Serbest dolaşmanın karşılama yazısı: anahtarların durumunu söyler */
  function hello() { const o = Save.opt; Hud.banner('SERBEST DOLAŞMA', (o.cop ? 'Suç işlersen polis peşine düşer' : 'Düşman yok, polis yok') + (o.hurt ? ' · hasar açık' : ' · hasar yok'), 'info'); }
  function takeoff() {
    if (state !== 'menu' && state !== 'summary') return; Ekran.auto(true); if (Online.wait) Online.cancel();
    Events.clear(); Sfx.init(); Sfx.ui();
    UI.hideAll(); if (auto.pend) lower();
    const go = () => {
      Player.spawn();
      World.begin(true); Traffic.reset();
      Hud.reset(); Hud.visible(true); Garage.launch(); Events.spotList(); if (World.free) { if (Save.opt.role) Polis.report(); else hello(); }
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
    if (state === 'busy' || state === 'boot' || state === 'dead') return false; if (state === 'photo') photo(); if (state === 'tune') tune(); if (state === 'map') map();
    Events.clear(); Sfx.init(); UI.hideAll(); leave(); hush(); Hud.visible(false); if (auto.pend) lower(); const re = City.dirty || City.sectorIdx !== sec; state = 'busy'; loading(text || 'Oda hazırlanıyor…', Prova.done);
    after(async () => { if (re) buildSector(sec); if (Prova.done) Gfx.prime(); else await Prova.run(bar); Player.spawn(); World.begin(true, Online.S.free); Traffic.reset(); Hud.reset(); Hud.visible(true); Events.spotList(); Save.data.sorties++; Save.commit(false); state = 'play'; cb(); enter(); reveal(3); UI.focusOn('hud'); }); return true;
  }

  /* Motor sesleri, titreşim ve direksiyon kuvveti kesilir */
  function hush() { Polis.hush(); Sfx.engine(false, 0, false); Sfx.rival(0); Sfx.motor(null); Sfx.tyres(0, 0); Ffb.relax(); Titre.stop(); }
  function pause() {
    if (state !== 'play') return;
    state = 'paused';
    leave();
    hush();
    UI.showPause();
  }
  function resume() {
    if (state !== 'paused') return; Ekran.auto();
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
    if (state !== 'base') return; Ekran.auto();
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
  function playerDown() { if (Online.on) { Online.down(); return; } if (Events.on) { Events.dead(); return; } if (World.free) { const f = Player.form, x = Player.x, z = Player.z; Player.spawn(); if (Polis.role()) Polis.report(); else { Garage.back(f, x, z); Polis.S.quiet = Math.max(Polis.S.quiet, 9); Hud.reset(); } return; } endSortie(true); }
  /* Sorti ile serbest dolaşma arasında geçiş: hangarda seçim, duraklatınca anında */
  function free(v) { Save.opt.free = !!v; Save.opt.role = ''; Save.saveOpt(); if (state !== 'paused' || Events.on || Online.on) return; World.roam(v); resume(); if (v) hello(); else Hud.banner('SORTİ', 'Düşmanlar ve görevler geri geldi', 'warn'); }
  /* Polis olarak oyna: serbest dolaşmanın görevli hali */
  function duty() { Save.opt.free = true; Save.opt.role = 'polis'; Save.saveOpt(); if (state !== 'paused' || Events.on || Online.on) return; if (!World.free) World.roam(true); resume(); Polis.report(); }

  /* ---------------- fotoğraf modu ve harita ---------------- */
  function side(name, view) {
    if (state === name) { view.leave(); state = 'play'; Hud.visible(true, true); enter(); UI.focusOn('hud'); return true; }
    if ((state !== 'play' && state !== 'paused') || !Player.alive) return false; if (state === 'paused') UI.hideAll(); state = name; leave(); hush(); Hud.visible(false, true); view.enter(); return true;
  }
  function photo() { return side('photo', Photo); }
  function map() { return side('map', MapView); }
  /* Modifiye: hangarda ekran, oyunda dünyayı durduran pencere. Görevdeki polis arabası kendi boyasında kalır */
  function tune() {
    if (state === 'menu') { if (Tune.on) Tune.hide(); else if (!UI.panelOpen) Tune.show(); return true; } if (state === 'tune') return side('tune', Tune);
    if (state !== 'play' && state !== 'paused') return false; if (!Tune.able()) { if (state === 'play') Hud.banner('GÖREVDESİN', 'Polis arabası boyanmaz, önce görevi bırak', 'info'); return false; } if (Events.on && Race.R.on) return false; return side('tune', Tune);
  }
  /* Keşif defteri: oyundan J ile açılır, kapanınca kaldığı yerden sürer */
  function book() {
    if (!byId('panelDefter').hidden) { UI.closePanel(); eventsClosed(); return; } if (UI.panelOpen || !['play', 'paused', 'menu'].includes(state)) return;
    Sfx.init(); Sfx.ui(); if (state === 'play') { state = 'pick'; leave(); hush(); } UI.panel('panelDefter');
  }

  /* ---------------- etkinlikler ---------------- */
  /* Menüden, oyundan, duraklatmadan ya da sonuç ekranından başlar; şehir yalnızca gerekiyorsa yeniden kurulur */
  function event(id) {
    if (Online.on || !Events.find(id) || !['menu', 'play', 'paused', 'summary', 'evend', 'pick'].includes(state)) return;
    Ekran.auto(state === 'menu'); if (auto.pend) lower(); Sfx.init(); Sfx.ui(); const live = state !== 'menu' && state !== 'summary' && Player.alive, again = Events.on && Events.E.def.id === id, want = live ? City.sectorIdx : Save.data.sector;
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
    if (document.hidden || (state !== 'play' && state !== 'menu' && state !== 'base')) { fpsT = 0; fpsN = 0; auto.busy = 0; return; }
    if (raw > 0.1) return; if (Sky.baking) { fpsT = 0; fpsN = 0; auto.busy = 0; return; }      // hava değişirken ölçülmez
    fpsT += raw; fpsN++;
    if (fpsT < 2) return;
    fps = fpsN / fpsT; const cpu = auto.busy / 1000 / fpsT; fpsT = 0; fpsN = 0; auto.busy = 0;
    if (Save.opt.quality !== 'auto') return;
    if (Gfx.fullHD) {
      auto.low=fps<49?auto.low+1:0;auto.good=fps>57?auto.good+1:0;
      if(auto.low>=2){
        auto.low=0;
        if(auto.tier!=='low') lower();
        else setEco(auto.eco+1);
      }else if(auto.good>=8){auto.good=0;setEco(auto.eco-1);}
      return;
    }
    if (Gfx.small) { autoSmall(cpu); return; }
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

  /* Telefon: çözünürlük bir basamak iner; kare hızı buna karşılık vermezse yük çözünürlükte değildir, görüntü eski keskinliğine döner ve uzak ayrıntılar kısılır */
  function autoSmall(cpu) {
    const p = auto.probe, set = (s) => { auto.scale = s; auto.dirty = true; Gfx.setQuality(auto.tier, s); lastPixels = Gfx.pixels; };
    if (p) { if (p.skip) { p.skip = false; return; } auto.probe = null; if (fps < p.fps * 1.05) { auto.fill = false; set(p.scale); setEco(auto.eco + 1); auto.low = 0; return; } }
    if (fps < 50) { auto.low++; auto.good = 0; auto.calm = 0; } else { auto.low = 0; auto.calm++; auto.good = fps >= 57 && cpu < 0.62 ? auto.good + 1 : 0; }
    if (auto.dirty && auto.calm >= 4) { auto.dirty = false; remember(); }
    if (auto.low >= 2) {
      auto.low = 0; if (auto.raisedAt && performance.now() - auto.raisedAt < 25000) auto.noRaise = true;
      if (auto.fill && cpu < 0.8 && auto.scale > FLOOR + 0.01) { auto.probe = { fps, scale: auto.scale, skip: true }; set(Math.max(FLOOR, Math.round((auto.scale - 0.15) * 20) / 20)); }
      else if (setEco(auto.eco + 1)) auto.dirty = true; else if (auto.tier === 'medium') { auto.pend = true; if (fps < 32) lower(); }
    } else if (auto.good >= 8 && !auto.noRaise) {
      auto.good = 0; if (auto.eco > 0) { setEco(auto.eco - 1); auto.dirty = true; } else if (auto.scale < 1) set(Math.min(1, Math.round((auto.scale + 0.1) * 20) / 20)); else return; auto.raisedAt = performance.now();
    }
  }

  /* Pencere boyutu belirgin değişince (ör. tam ekran) kaliteyi yeniden ölç */
  function onResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state === 'boot' || state === 'dead' || state === 'busy') return;
      Gfx.resize(false);
      const p = Gfx.pixels;
      if (Gfx.small) lastPixels = p;                                   // telefonda tam ekrana geçiş ya da yan çevirme: nokta sayısı zaten sınırlı, oyun durmasın
      else if (Save.opt.quality === 'auto' && lastPixels > 0 && (p > lastPixels * 1.3 || p < lastPixels * 0.7)) calibrate();
      last = performance.now();
    }, 500);
  }

  /* Yakın gölge haritası: jette ileriye geniş, kara araçlarında ve kokpitte dar ve keskin */
  const SF = { half: 90, nx: 0, ny: 0, nz: 0 };
  function sunFocus() {
    const P = Player, hl = Math.hypot(P.fx, P.fz) || 1, fx = P.fx / hl, fz = P.fz / hl, F = P.form ? Forms.impl[P.form] : null, tight = (state === 'play' || state === 'evend' || state === 'pick' || state === 'photo' || state === 'tune') && ((F && !F.wide) || (P.cam === 1 && !F));
    /* hangarda ve modifiyede yakın harita makinenin çevresine toplanır */
    if (Tune.on || state === 'menu' || state === 'base') { SF.half = Tune.on ? clamp(Tune.T.w * 1.5, 8, 36) : 44; SF.nx = P.x; SF.nz = P.z; SF.ny = Math.max(0, P.y - 2); Gfx.updateSun(P.x + fx * 120, P.z + fz * 120, SF); return; }
    if (!tight) { Gfx.updateSun(P.x + P.fx * 140, P.z + P.fz * 140); return; }
    const c = Gfx.camera, h = (F ? F.sun || 46 : 40) * (Gfx.small ? 0.8 : 1), k = Math.min(h * 0.72, 30); let dx = fx, dz = fz; if (F && P.cam !== 1) { dx = P.x - c.position.x; dz = P.z - c.position.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    SF.half = h; SF.nx = P.x + dx * k; SF.nz = P.z + dz * k; SF.ny = Math.max(0, P.y - (F ? 2 : 0)); Gfx.updateSun(P.x + fx * 120, P.z + fz * 120, SF);
  }
  /* Hangarda ve sonuç ekranında araç net, arkası yumuşak */
  function lens() { const f = Gfx.fx, c = Gfx.camera.position, on = !Gfx.lite && (state === 'menu' || state === 'base' || state === 'tune' || (state === 'evend' && !Race.R.on)); if (state === 'photo') return; f.dof = on ? (state === 'menu' && Vitrin.wide ? 0.2 : 0.42) : 0; if (on) f.focus = Math.hypot(c.x - Player.x, c.y - Player.y, c.z - Player.z) * (state === 'menu' && Vitrin.wide ? 1.12 : 1); }
  /* Kare süresi ekranda titremesin: tek tük geciken kare dünyayı sıçratmaz, aradaki fark sonraki karelere yayılır */
  let sm = 1 / 60, debt = 0;
  function pace(raw) {
    if (raw > 0.09) { sm = clamp(sm, 0.004, 0.05); debt = 0; return Math.min(0.05, raw); }
    sm += (raw - sm) * (Math.abs(raw - sm) > sm * 0.45 ? 0.06 : 0.2); debt = clamp(debt + raw - sm, -0.05, 0.05); const pay = debt * 0.12; debt -= pay; return clamp(sm + pay, 0.001, 0.05);
  }
  const meter = document.getElementById('frameRate');
  let meterStart = 0, frames = 0;
  function countFrame(now) {
    if (!meter || state !== 'play' || document.hidden) { meterStart = 0; return; }
    if (!meterStart) { meterStart = now; frames = 0; meter.textContent = '– FPS'; return; }
    frames++;
    if (now - meterStart >= 500) {
      meter.textContent = Math.round(frames * 1000 / (now - meterStart)) + ' FPS';
      const canvas=Gfx.renderer.domElement;
      meter.title=canvas.width+' × '+canvas.height;
      meterStart = now; frames = 0;
    }
  }
  document.addEventListener('visibilitychange', () => { meterStart = 0; });
  function frame(now) {
    requestAnimationFrame(frame);
    if (state === 'dead' || state === 'boot') return;
    // Her tarayıcı karesini kullan. Düşük hızda ek kare atlama yok.
    countFrame(now);
    const t0 = performance.now(); step1(now); auto.busy += performance.now() - t0; autoQuality(rawT);
  }
  let rawT = 0;
  function step1(now) {
    const raw = rawT = Math.min(0.25, Math.max(0, (now - last) / 1000));
    last = now;
    let dt = pace(raw);
    Gfx.resize(false); Hud.resize();
    Pads.poll(raw, state === 'play'); Input.tick(raw); Panels.tick(raw);

    Online.frame(); Music.tick(raw); if (Input.take('radio') && state === 'play') Music.cycle();
    if (Input.take('mute')) toggleMute();
    if (Input.take('photo')) photo(); if (Input.take('map')) map(); if (Input.take('book')) book(); if (Input.take('tune')) tune();
    if (Input.take('pause')) {
      if (state === 'photo') photo(); else if (state === 'map') map(); else if (Tune.on && !UI.panelOpen) tune(); else
      if (UI.panelOpen) { UI.closePanel(); eventsClosed(); }
      else if (state === 'play') pause();
      else if (state === 'paused') resume();
    }

    if (state === 'play' || state === 'evend') {
      const slow = Online.on ? 1 : Ekran.picking ? 0.08 : MapView.diving ? 0.1 : Forms.st.slow > 0 ? 0.45 : 1, rt = dt; if (slow < 1) dt *= slow;                  // biçim değişirken zaman bir an yavaşlar
      dt *= Events.pace(); Polis.pre(); Player.update(dt); Events.tick(dt, rt); Online.tick(dt);
      World.update(dt); Chase.update(dt); Polis.tick(dt); Traffic.update(dt); Twister.update(dt);
      City.update(dt); Fx.update(dt); Gfx.tick(dt);
      Player.camera(dt); Events.cam(rt); MapView.fall(rt); if (state === 'play') Defter.tick(rt);
    } else if (state === 'menu') {
      Player.menuUpdate(dt); Polis.dress();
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
      MapView.tick(raw); City.update(0); Sea.update(raw); Deep.update(0); Online.draw(dt); World.draw(); Polis.draw(Gfx.time); Traffic.draw(); Race.draw(Gfx.time); Chase.draw(Gfx.time); MapView.sun(); MapView.lens(); Clouds.update(0, state, City.sectorIdx); Gfx.render(raw); MapView.draw(); Hud3D.render(); return;
    }
    if (Tune.on) Tune.tick(raw); if (state === 'photo') { Photo.tick(raw); Weather.still(); } else if (state === 'tune') Weather.still(); else { Weather.update(dt, state === 'play' || state === 'evend'); Player.visuals(Gfx.time, dt); }
    Deep.update(dt); Online.draw(dt); World.draw(); Polis.draw(Gfx.time); Traffic.draw(); Race.draw(Gfx.time); Chase.draw(Gfx.time);
    sunFocus(); lens(); Clouds.update(dt, state, City.sectorIdx);
    Fleet.update(state); Club.update(state, raw);
    Gfx.render(raw); Club.restore(); if (state === 'play') Defter.snap(); else if (state !== 'evend') Defter.idle(raw);
    if (state === 'play') Hud.frame(dt); else if (state !== 'evend') Vitrin.tilt(raw);
    if (state === 'play' || state === 'paused' || state === 'pick') Hud3D.render(); else if (state === 'evend') Hud3D.ceremony(raw); else if (state === 'menu') Prova.warm();
  }

  /* Yüklenirken dönen ipuçları; ilk açılışta önce neden beklendiği yazar */
  const TIPS = ['Rakam tuşları seni anında başka bir makineye geçirir; 0’ın sağındaki tuş Okçu Meka’ya.', 'Ağören’le havadayken Boşluk’u basılı tut: önündeki binaya ip atar. Yükselirken bırakırsan uzağa fırlarsın.', 'Ağören duvara koşunca tırmanır, çatı kenarında durunca korkuluğa tüner.', 'Şafak’la uçarken H’ye bas: beden kırılıp karanlık yüze, Zifir’e döner.', 'Şafak’ın B gücü yıkılan binaları yeniden kurar; Zifir’inki gökte güneşi tutar.', 'Bulutun içine girersen düşman seni göremez.', 'Tab haritayı açar. Bir yere tıkla, makinenle oraya ışınlan.', 'O tuşu oyunu dondurur; fotoğrafını çek.', 'Ön lastikler kayınca direksiyonu biraz topla, araba yeniden tutunur.', 'T saati, N havayı değiştirir.', 'U modifiye ekranını açar: arabanın gövdesini, kaplamasını, jantını ve neonunu seç.', 'Her makinenin deseni değişir. Tanka kilim, robota kaplan deseni giydirebilirsin.', 'Kendi resmini arabana kaplayabilirsin: Modifiye, Kaplama, Kendi resmin.', 'Serbest dolaşmada düşman yoktur. Polis takibini ve hasarı ayrı ayrı açıp kapatabilirsin.', 'Hangarda POLİS’i seç: ihbar gelir, kaçağı durdurup teslim alırsın. H sireni açar.', 'Serbest dolaşmada devriyenin yanından 130’un üstünde geçersen radara girersin.', 'İnce kule devrilirken çarptığı binayı da sürükler.', 'Direksiyonun geri tepmesini Ayarlar’dan açıp güçlendirebilirsin.', 'Peşine takipçi düştüyse kimse görmezken başka bir makineye dönüş; seni tanımazlar.', 'J keşif defterini açar: şehirde, adada, denizde ve gökte bulunacak 24 yer var.'];
  let tipI = -1, tipT = 0;
  function tips(first) { const el = byId('loadTip'); if (tipI < 0) tipI = Math.floor(Math.random() * TIPS.length); el.textContent = first ? 'İlk açılışta gölgelendiriciler bir kez hazırlanır. Sonraki açılışlar daha hızlıdır.' : TIPS[tipI]; tipT = setInterval(() => { tipI = (tipI + 1) % TIPS.length; el.textContent = TIPS[tipI]; }, 4200); }

  /* Yükleme çubuğu. Her adımdan sonra tarayıcıya bir kare çizecek zaman verilir (arka plandaki sekmede kare gelmez, süre dolunca sürer) */
  function bar(k, text) { byId('loadFill').style.transform = 'scaleX(' + clamp(k, 0, 1).toFixed(3) + ')'; if (text) byId('loadText').textContent = text; }
  const DEAD = {};
  function step(k, text) { if (state === 'dead') throw DEAD; bar(k, text); return new Promise(r => { const t = setTimeout(r, 150); requestAnimationFrame(() => setTimeout(() => { clearTimeout(t); r(); }, 0)); }); }

  /* Telefonda gökyüzü ve kaplamalar, işlemci şehri kurarken ekran kartında pişer: ikisi aynı anda sürer, açılış kısalır */
  let cooked = false;
  const bakeAll = () => { Sky.bakeNoise(); Gfx.bakeCloudShadow(); Mats.paint(); Weather.bake(Save.data.sector); };
  function cook() { if (cooked || !Gfx.small || !Gfx.dry || !Gfx.early || !Gfx.early.every(p => p.isReady())) return; Gfx.setDry(false); try { bakeAll(); cooked = true; } finally { Gfx.setDry(true); } Gfx.renderer.getContext().flush(); }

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
      UI.init(); Ekran.init();
      Input.init(byId('stage')); Ffb.auto();
      await step(0.22, 'Şehir kuruluyor…');
      Weather.bake(Save.data.sector); Traffic.init(); for (const k of City.stages(Save.data.sector)) { await step(0.22 + 0.2 * k); cook(); } Traffic.sector();
      World.begin(false);
      /* hangar görüntüsünü kur, gölgelendiricileri derlet ve kaliteyi ölç (yükleme ekranı açıkken) */
      Player.menuUpdate(0.016); Player.visuals(0); World.draw(); Clouds.update(0.016, 'menu', City.sectorIdx);
      Gfx.updateSun(Player.x + Player.fx * 140, Player.z + Player.fz * 140);
      if (Gfx.dry) {
        Gfx.fx.dof = Gfx.lite ? 0 : 0.42; Gfx.render(0); await step(0.42, 'Işık ve gölgeler hazırlanıyor…');
        await Gfx.settle((n, N) => bar(0.42 + 0.42 * n / N));
        Gfx.setDry(false); if (!cooked) bakeAll(); await step(0.88, 'Son ayarlar yapılıyor…');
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
      window.addEventListener('blur', () => { if (!Ekran.busy) pause(); });      // tam ekrana geçerken odak bir an kayar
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
    veil, event, online, photo, tune, map, book, free, duty, pickEvent, eventsClosed, eventEnd, leaveEvent, takeoff, pause, resume, landed, relaunch, endSortie, playerDown, toMenu, loadSector, applyQuality, afterReset, onContextLost,
    get state() { return state; }, get fps() { return fps; }, get auto() { return auto; }
  };
})();

window.__ai = { Tune, Look, Govde, Polis, Wrap, Ekran, Defter, Net, Twin, Online, Sprint, Lobby, Chase, Twister, Ramps, Relay, Clouds, Wreck, Hud3D, Weather, MapView, Vitrin, Photo, Heli, Garage, Panels, Game, World, Player, City, Gfx, Save, Hud, UI, Input, Pads, Ffb, Fx, Base, Jet, Sfx, Forms, Veh, Car, Cockpit, Sea, Sky, Tank, Flak, Boat, Sub, Deep, Mech, Dragon: typeof Dragon !== 'undefined' ? Dragon : null, Ufo: typeof Ufo !== 'undefined' ? Ufo : null, Traffic: typeof Traffic !== 'undefined' ? Traffic : null, Colossus: typeof Colossus !== 'undefined' ? Colossus : null, Terrain: typeof Terrain !== 'undefined' ? Terrain : null, Events, Race, Trackside, Music, Photo, MapView };
