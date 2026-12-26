'use strict';
/* Arayüz: hangar (sektör seçimi, yükseltmeler), üs bakımı, duraklatma, sorti raporu, kontroller ve ayarlar */

const UI = (() => {
  let evOnly = null, noteTimer = 0, resetTimer = 0, lastFocus = null, openPanel = null, svcT = 0;
  const NAMES = {
    drone: 'Dron', fighter: 'Avcı uçağı', balloon: 'Gözetleme balonu', turret: 'Taret', radar: 'Radar kulesi', antenna: 'Verici kule',
    tank: 'Yakıt tankı', truck: 'İkmal aracı', pod: 'Zeplin tareti', boss: 'Zeplin', armor: 'Zırhlı araç', gunboat: 'Hücumbot', colossus: 'Çelik Dev', hq: 'İşgal üssü', building: 'Bina'
  };
  const ORDER = ['drone', 'fighter', 'balloon', 'turret', 'radar', 'antenna', 'tank', 'truck', 'armor', 'gunboat', 'pod', 'boss', 'colossus', 'hq', 'building'];

  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  /* Sayfa bir çerçevenin içindeyse tarayıcı, kullanıcı dokunmadan odak alınmasına izin vermez: o durumda hiç deneme */
  function focusOn(e) {
    const el = typeof e === 'string' ? $(e) : e, ua = navigator.userActivation;
    if (!el || (window.top !== window && ua && !ua.isActive && !document.hasFocus())) return;
    el.focus({ preventScroll: true });
  }
  function atBase() { return !$('service').hidden; }
  function note(text) {
    const n = $(atBase() ? 'serviceNote' : 'hangarNote');
    n.textContent = text;
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => { n.textContent = ''; }, 3200);
  }
  function deny(btn, text) {
    Sfx.deny(); note(text);
    if (btn) { btn.classList.remove('nope'); void btn.offsetWidth; btn.classList.add('nope'); }
  }

  /* ---------------- hangar ---------------- */
  function renderPilot() {
    const d = Save.data, r = rankIndex(d.lifetime);
    $('pilotRank').textContent = RANKS[r][1];
    let fill = 1, next = 'En yüksek rütbe · puan primi +%' + r * 3;
    if (r < RANKS.length - 1) {
      const a = RANKS[r][0], b = RANKS[r + 1][0];
      fill = clamp((d.lifetime - a) / (b - a), 0, 1);
      next = 'Sonraki: ' + RANKS[r + 1][1] + ' — ' + fmtNum(b - d.lifetime) + ' puan kaldı' + (r ? ' · prim +%' + r * 3 : '');
    }
    $('pilotRankFill').style.setProperty('--v', fill.toFixed(3));
    $('pilotNext').textContent = next;
    $('pilotBank').textContent = fmtNum(d.bank);
  }

  function renderSectors() {
    const d = Save.data;
    let h = '';
    SECTORS.forEach((s, i) => {
      const open = d.sectors[i], sel = d.sector === i;
      const meta = open ? '×' + s.mult.toFixed(1).replace('.', ',') + ' puan' + (d.best[i] ? '<br>en iyi ' + fmtNum(d.best[i]) : '') : 'KİLİTLİ<br>' + fmtNum(s.cost) + ' puan';
      h += '<button class="sec ' + (sel ? 'sel' : (open ? 'open' : 'locked')) + '" id="sec-' + i + '" type="button" data-i="' + i + '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
        '<span class="sec-code">' + esc(s.code) + '</span><span class="sec-name">' + esc(s.name) + '</span><span class="sec-meta">' + meta + '</span></button>';
    });
    $('sectorList').innerHTML = h;
    $('sectorDesc').textContent = SECTORS[d.sector].desc;
  }

  /* Yükseltme listesi hem hangarda hem üs bakımında kullanılır; pre = düğme kimliklerinin öneki */
  function renderUpgrades(list, pre) {
    const d = Save.data;
    let h = '';
    for (const u of UPGRADES) {
      const lv = d.up[u.id] || 0, max = lv >= u.max, cur = u.lv[lv], nxt = max ? null : u.lv[lv + 1], cost = max ? 0 : u.costs[lv];
      let pips = '';
      for (let i = 1; i <= u.max; i++) pips += '<i' + (i <= lv ? ' class="on"' : '') + '></i>';
      const btn = max
        ? '<button class="buy max" type="button" id="' + pre + u.id + '" data-id="' + u.id + '" aria-disabled="true"><small>SEVİYE</small><span class="num">TAM</span></button>'
        : '<button class="buy' + (d.bank < cost ? ' poor' : '') + '" type="button" id="' + pre + u.id + '" data-id="' + u.id + '"><small>' + (cur ? 'YÜKSELT' : 'SATIN AL') + '</small><span class="num">' + fmtNum(cost) + '</span></button>';
      h += '<div class="up"><span class="up-tag">' + esc(u.tag) + '</span><div>' +
        '<div class="up-name"><span>' + esc(u.name) + '</span><span class="up-pips" aria-label="Seviye ' + lv + ' / ' + u.max + '">' + pips + '</span></div>' +
        '<div class="up-stat">' + esc(cur ? u.fmt(cur) : 'Henüz takılı değil') + '</div>' +
        '<div class="up-next">' + (nxt ? '<span class="sr">Sonraki seviye: </span>→ ' + esc(u.fmt(nxt)) : 'En üst seviye') + '</div></div>' + btn + '</div>';
    }
    $(list).innerHTML = h;
  }

  function refresh() {
    const base = atBase(), root = $(base ? 'service' : 'hangar');
    if (root.hidden) return;
    const act = document.activeElement, keep = act && act.id && root.contains(act) ? act.id : null;
    if (!base) $('evCount').textContent = Events.medals() + '/' + Events.LIST.length * 3;
    if (base) { $('svcBank').textContent = fmtNum(Save.data.bank); renderUpgrades('svcUpgrades', 'svc-'); } else { renderPilot(); renderSectors(); renderUpgrades('upgradeList', 'buy-'); Garage.render(); modes(); }
    if (keep) focusOn(keep);
  }

  function buy(id, btn) {
    const u = UPGRADES.find(x => x.id === id), d = Save.data;
    if (!u) return;
    const lv = d.up[id] || 0;
    if (lv >= u.max) return;
    const cost = u.costs[lv];
    if (d.bank < cost) { deny(btn, fmtNum(cost - d.bank) + ' puan daha gerekli'); return; }
    d.bank -= cost; d.up[id] = lv + 1;
    Save.commit(true);
    Sfx.init(); Sfx.buy();
    if (atBase()) { Player.refit(); svcT = 0; }
    note(u.name + ': seviye ' + (lv + 1));
    refresh();
  }

  function pickSector(i, btn) {
    const d = Save.data, s = SECTORS[i];
    if (!s) return;
    Sfx.init();
    if (!d.sectors[i]) {
      if (d.bank < s.cost) { deny(btn, s.name + ' için ' + fmtNum(s.cost - d.bank) + ' puan daha gerekli'); return; }
      d.bank -= s.cost; d.sectors[i] = true;
      Sfx.buy(); note(s.name + ' sektörü açıldı');
    } else Sfx.ui();
    const changed = d.sector !== i;
    d.sector = i;
    Save.commit(true);
    refresh();
    if (changed) Game.loadSector(i);
  }

  function showHangar() {
    hideAll();
    $('hangar').hidden = false;
    refresh();
    focusOn('btnTakeoff');
  }

  /* ---------------- üs bakımı ---------------- */
  function showService() {
    const S = World.S;
    hideAll();
    $('service').hidden = false;
    $('svcScore').textContent = fmtNum(S.score); $('btnServiceQuit').textContent = World.free ? 'Hangara dön' : 'Sortiyi bitir'; $('btnEvFree').textContent = 'Serbest dolaş';
    $('serviceNote').textContent = '';
    svcT = 0; serviceTick(0);
    refresh();
    focusOn('btnRelaunch');
  }
  function serviceTick(dt) {
    svcT -= dt;
    if (svcT > 0) return;
    svcT = 0.1;
    const P = Player, ammo = (n, max) => (max ? n + '/' + max : '—');
    $('svcHullFill').style.setProperty('--v', clamp(P.hp / P.maxHp, 0, 1).toFixed(3)); $('svcHullN').textContent = Math.round(P.hp) + '/' + P.maxHp;
    $('svcFuelFill').style.setProperty('--v', clamp(P.fuel / P.tank, 0, 1).toFixed(3)); $('svcFuelN').textContent = '%' + Math.round(clamp(P.fuel / P.tank, 0, 1) * 100);
    $('svcRocket').textContent = ammo(P.rk, P.rkMax); $('svcMissile').textContent = ammo(P.ms, P.msMax); $('svcBomb').textContent = ammo(P.bm, P.bmMax);
    const done = P.hp >= P.maxHp && P.fuel >= P.tank && P.rk >= P.rkMax && P.ms >= P.msMax && P.bm >= P.bmMax;
    $('svcState').textContent = done ? 'UÇAK HAZIR' : 'ONARIM VE İKMAL SÜRÜYOR'; $('svcState').classList.toggle('done', done);
  }

  /* ---------------- pencereler ---------------- */
  function panel(id) {
    if (openPanel) $(openPanel).hidden = true; else lastFocus = document.activeElement;
    openPanel = id;
    if (id === 'panelSettings') syncSettings(); else if (id === 'panelControls') Panels.controls(Game.state === 'paused' ? Player.form : Garage.cur()); else if (id === 'panelPads') { Panels.pads(); brakeText(); } else if (id === 'panelEvents') { Events.pick(evOnly); $('btnEvBook').textContent = Defter.label(); } else if (id === 'panelDefter') Defter.render(); else if (id === 'panelOnline') Lobby.sync();
    $(id).hidden = false;
    const b = $(id).querySelector('.btn-dir');
    focusOn(b);
  }
  function closePanel() {
    if (!openPanel) return false;
    $(openPanel).hidden = true; openPanel = null;
    disarmReset();
    if (lastFocus && document.contains(lastFocus)) focusOn(lastFocus);
    return true;
  }

  function syncSettings() {
    const o = Save.opt;
    $('optQuality').value = o.quality; $('optInvert').checked = o.invertY; $('optMouse').checked = o.mouse; $('optExpert').checked = o.expert; $('optHud3').checked = o.hud3 !== false; $('optBlur').checked = o.blur !== false; $('optDrift').checked = !!o.drift; toggles(); $('optBrake').value = String(Math.round(o.brakeK * 100)); $('optAbs').checked = o.abs !== false; brakeText();
    $('optVol').value = String(Math.round(o.vol * 100)); $('optMute').checked = o.mute; $('optMusic').value = String(Math.round(o.music * 100)); $('optRadio').value = o.radio;
  }
  /* Fren gücünün karşılığı: kuru yolda 100 km/sa'ten durma mesafesi (ölçülmüş değerler) */
  const STOP = [[0.5, 39.6], [0.7, 28.4], [1, 26.7], [1.3, 25.3], [1.5, 23.7]];
  function brakeText() { const o = Save.opt, k = o.brakeK; let m = STOP[0][1]; for (let i = 1; i < STOP.length; i++) { const a = STOP[i - 1], b = STOP[i]; if (k >= a[0]) m = lerp(a[1], b[1], clamp((k - a[0]) / (b[0] - a[0]), 0, 1)); } $('optBrakeT').textContent = '%' + Math.round(k * 100) + ' · 100 km/sa’ten yaklaşık ' + Math.round(m) + ' metrede durur'; for (const id of ['optSens', 'optSens2']) $(id).value = String(Math.round(o.brakeSens * 100)); }
  function modes() { const o = Save.opt, f = !!o.free, p = f && o.role === 'polis'; for (const [id, v] of [['modeSortie', !f], ['modeFree', f && !p], ['modeCop', p]]) { $(id).classList.toggle('sel', v); $(id).setAttribute('aria-pressed', v); } toggles(); }
  /* Serbest dolaşmanın iki anahtarı: polis takibi ve hasar. Hangarda, duraklatma kartında ve ayarlarda aynı değer */
  function toggles() {
    const o = Save.opt, set = (id, v) => { $(id).classList.toggle('on', v); $(id).setAttribute('aria-checked', v); }; for (const id of ['tgCop', 'pzCop']) set(id, !!o.cop); for (const id of ['tgHurt', 'pzHurt']) set(id, !!o.hurt); $('optCop').checked = !!o.cop; $('optHurt').checked = !!o.hurt;
    $('tgs').hidden = !o.free; $('tgCop').hidden = $('pzCop').hidden = o.role === 'polis';
  }
  function flip(k) { Save.opt[k] = !Save.opt[k]; Save.saveOpt(); toggles(); }
  function disarmReset() { clearTimeout(resetTimer); const b = $('btnReset'); b.classList.remove('armed'); b.textContent = 'İlerlemeyi sıfırla'; }

  function showPause() {
    const S = World.S, ev = Events.on; const on = Online.on; $('btnEvAgain').hidden = !ev || on; $('btnEvQuit').hidden = !ev; $('btnEvQuit').textContent = on ? 'Yarıştan çık' : 'Etkinliği bırak'; $('btnQuit').hidden = ev && !on; $('btnPauseEvents').hidden = ev || on; $('btnQuit').textContent = on ? 'Odadan ayrıl' : World.free ? 'Hangara dön' : 'Sortiyi bitir'; $('btnPauseFree').hidden = ev || on; $('btnPauseFree').textContent = World.free ? 'Sortiye dön' : 'Serbest dolaşmaya geç'; $('btnPauseRole').hidden = ev || on; $('btnPauseRole').textContent = World.free && Save.opt.role ? 'Polisliği bırak' : 'Polis ol'; $('pzTgs').hidden = ev || on || !World.free; toggles(); $('btnPauseOnline').hidden = ev && !on; $('btnPauseOnline').textContent = on ? 'Oda' : 'Çevrimiçi';
    $('pauseInfo').textContent = on && ev ? 'Yarış ötekiler için sürüyor. Çıkarsan şehre, düelloya dönersin.' : on ? (Online.N.open ? 'Açık oda' : 'Oda ' + Online.N.code) + ' · ' + Online.N.list.length + ' oyuncu. Oyun ötekiler için sürüyor; makinen birkaç saniye sonra korumaya alınır.' : ev ? Events.E.def.name + ' · ' + Events.E.def.goal + '. ' + Events.tier(Events.E.def) : World.free ? Save.opt.role ? 'Polis: ihbar gelince kaçağı bul, motorunu durdur, yanına gidip teslim al. Yakalanan araç: ' + fmtNum((Save.data.cop || {}).n || 0) + ', en uzun seri: ' + ((Save.data.cop || {}).b || 0) + '.' : 'Serbest dolaşma: düşman yok, cephane ve nitro bitmez. Drift ve uçuş puanları kasana yazılır, yıkım puan kazandırmaz.' : S ? 'Bu sortide ' + fmtNum(S.score) + ' puan · tehdit seviyesi ' + S.threat + '. Kazandığın puanlar kaydedildi.' : '';
    $('btnPauseBook').textContent = Defter.label(); $('btnPauseTune').hidden = !Tune.able(); $('pause').hidden = false;
    focusOn('btnResume');
  }

  function showSummary(dead, record) {
    const S = World.S, d = Save.data, i = City.sectorIdx;
    hideAll();
    $('sumTitle').textContent = dead ? (Player.form ? Forms.LIST[Player.form].name + ({ sea: ' BATTI', air: ' DÜŞTÜ' }[Forms.LIST[Player.form].dom] || ' PARÇALANDI') : 'UÇAK DÜŞTÜ') : 'SORTİ TAMAM';
    $('sumScore').textContent = fmtNum(S.score);
    let h = '';
    for (const k of ORDER) if (S.kills[k]) h += '<dt>' + NAMES[k] + '</dt><dd>' + S.kills[k] + '</dd>';
    $('sumList').innerHTML = h || '<dt>Vurulan hedef yok</dt><dd>0</dd>';
    const r = rankIndex(d.lifetime);
    $('sumMeta').innerHTML =
      '<span>Tamamlanan görev: <b>' + S.missionsDone + '</b> · En uzun kombo: <b>' + S.bestCombo + '</b> · Tehdit seviyesi: <b>' + S.threat + '</b></span>' +
      '<span>' + esc(SECTORS[i].name) + ' rekoru: <b>' + fmtNum(d.best[i] || 0) + '</b>' + (record && S.score > 0 ? ' — <b>YENİ REKOR</b>' : '') + '</span>' +
      '<span>Rütbe: <b>' + esc(RANKS[r][1]) + '</b> · Harcanabilir puan: <b>' + fmtNum(d.bank) + '</b></span>';
    $('summary').hidden = false;
    focusOn('btnAgain');
  }

  function hideAll() {
    Tune.end();
    for (const id of ['hangar', 'service', 'pause', 'summary', 'evEnd', 'panelControls', 'panelSettings', 'panelPads', 'panelEvents', 'panelOnline', 'panelDefter', 'panelFull']) $(id).hidden = true;
    openPanel = null;
  }

  /* ---------------- etkinlikler ---------------- */
  function showEvents(ids) { evOnly = ids || null; panel('panelEvents'); const b = $('evList').querySelector('.ev'); if (b) focusOn(b); }
  function showEventEnd(r) { hideAll(); Events.showEnd(r); $('btnEvFree').textContent = World.free ? 'Serbest dolaş' : 'Sortiye dön'; $('evEnd').hidden = false; focusOn('btnEvRetry'); }

  function init() {
    Photo.init(); MapView.init(); $('btnPauseMap').addEventListener('click', () => { Sfx.ui(); Game.map(); }); $('btnPausePhoto').addEventListener('click', () => { Sfx.ui(); Game.photo(); });
    Events.init(); $('btnEvents').addEventListener('click', () => { Sfx.init(); Sfx.ui(); showEvents(); }); $('btnPauseEvents').addEventListener('click', () => { Sfx.ui(); showEvents(); }); $('btnEventsClose').addEventListener('click', () => { closePanel(); Game.eventsClosed(); });
    $('btnEvAgain').addEventListener('click', () => Game.event(Events.E.def.id)); $('btnEvQuit').addEventListener('click', () => Game.leaveEvent()); $('btnEvRetry').addEventListener('click', () => Game.event(Events.E.def.id)); $('btnEvOther').addEventListener('click', () => { Sfx.ui(); showEvents(); }); $('btnEvFree').addEventListener('click', () => Game.leaveEvent()); $('btnEvHangar').addEventListener('click', () => Game.toMenu());
    $('sectorList').addEventListener('click', (e) => { const b = e.target.closest('.sec'); if (b) pickSector(Number(b.dataset.i), b); });
    for (const id of ['upgradeList', 'svcUpgrades']) $(id).addEventListener('click', (e) => { const b = e.target.closest('.buy'); if (b) buy(b.dataset.id, b); });
    $('btnRelaunch').addEventListener('click', () => Game.relaunch());
    $('btnServiceQuit').addEventListener('click', () => { Sfx.ui(); Game.endSortie(false); });
    $('btnServiceControls').addEventListener('click', () => { Sfx.ui(); panel('panelControls'); });
    $('btnServiceSettings').addEventListener('click', () => { Sfx.ui(); panel('panelSettings'); });
    $('btnTakeoff').addEventListener('click', () => Game.takeoff());
    for (const [id, v] of [['modeSortie', false], ['modeFree', true]]) $(id).addEventListener('click', () => { Sfx.init(); Sfx.ui(); Game.free(v); modes(); }); $('btnPauseFree').addEventListener('click', () => { Sfx.ui(); Game.free(!World.free); });
    $('modeCop').addEventListener('click', () => { Sfx.init(); Sfx.ui(); Game.duty(); modes(); }); $('btnPauseRole').addEventListener('click', () => { Sfx.ui(); if (World.free && Save.opt.role) Game.free(true); else Game.duty(); modes(); });
    for (const [id, k] of [['tgCop', 'cop'], ['tgHurt', 'hurt'], ['pzCop', 'cop'], ['pzHurt', 'hurt']]) $(id).addEventListener('click', () => { Sfx.init(); Sfx.ui(); flip(k); }); $('optCop').addEventListener('change', () => flip('cop')); $('optHurt').addEventListener('change', () => flip('hurt'));
    $('btnControls').addEventListener('click', () => { Sfx.init(); Sfx.ui(); panel('panelControls'); });
    $('btnSettings').addEventListener('click', () => { Sfx.init(); Sfx.ui(); panel('panelSettings'); });
    $('btnPads').addEventListener('click', () => { Sfx.init(); Sfx.ui(); panel('panelPads'); }); $('btnPausePads').addEventListener('click', () => panel('panelPads')); $('btnPadsClose').addEventListener('click', closePanel); $('btnFfOpen').addEventListener('click', () => { Sfx.ui(); panel('panelPads'); });
    Lobby.init(panel, closePanel); Tune.init(); Garage.init(); Vitrin.init(); Panels.init(); Defter.init();
    $('btnPauseControls').addEventListener('click', () => panel('panelControls'));
    $('btnPauseSettings').addEventListener('click', () => panel('panelSettings'));
    $('btnControlsClose').addEventListener('click', closePanel);
    $('btnSettingsClose').addEventListener('click', closePanel);
    $('btnResume').addEventListener('click', () => Game.resume());
    $('btnQuit').addEventListener('click', () => Game.endSortie(false));
    $('btnAgain').addEventListener('click', () => Game.takeoff());
    $('btnHangar').addEventListener('click', () => Game.toMenu());
    $('btnReload').addEventListener('click', () => { try { location.reload(); } catch (e) { /* engellenirse kullanıcı sayfayı elle yeniler */ } });

    $('optQuality').addEventListener('change', (e) => { Save.opt.quality = e.target.value; Save.saveOpt(); Game.applyQuality(); });
    $('optInvert').addEventListener('change', (e) => { Save.opt.invertY = e.target.checked; Save.saveOpt(); });
    $('optMouse').addEventListener('change', (e) => { Save.opt.mouse = e.target.checked; Save.saveOpt(); });
    $('optExpert').addEventListener('change', (e) => { Save.opt.expert = e.target.checked; Save.saveOpt(); });
    $('optVol').addEventListener('input', (e) => { Save.opt.vol = clamp(Number(e.target.value) / 100, 0, 1); Save.saveOpt(); Sfx.init(); Sfx.applyVolume(); });
    $('optVol').addEventListener('change', () => Sfx.ui());
    $('optRadio').innerHTML = Music.STATIONS.map(q => '<option value="' + q[0] + '">' + q[1] + '</option>').join('');
    $('optMusic').addEventListener('input', (e) => { Save.opt.music = clamp(Number(e.target.value) / 100, 0, 1); Save.saveOpt(); Sfx.init(); });
    $('optRadio').addEventListener('change', (e) => { Save.opt.radio = e.target.value; Save.saveOpt(); Sfx.init(); });
    { const wake = () => { Sfx.init(); window.removeEventListener('pointerdown', wake, true); window.removeEventListener('keydown', wake, true); }; window.addEventListener('pointerdown', wake, true); window.addEventListener('keydown', wake, true); }
    $('optDrift').addEventListener('change', (e) => Car.mode(e.target.checked, true));
    $('optBrake').addEventListener('input', (e) => { Save.opt.brakeK = clamp(Number(e.target.value) / 100, 0.5, 1.5); Save.saveOpt(); brakeText(); }); $('optAbs').addEventListener('change', (e) => { Save.opt.abs = e.target.checked; Save.saveOpt(); });
    for (const id of ['optSens', 'optSens2']) $(id).addEventListener('input', (e) => { Save.opt.brakeSens = clamp(Number(e.target.value) / 100, 0.5, 2); Save.saveOpt(); brakeText(); });
    $('optBlur').addEventListener('change', (e) => { Save.opt.blur = e.target.checked; Save.saveOpt(); });
    $('optHud3').addEventListener('change', (e) => { Save.opt.hud3 = e.target.checked; Save.saveOpt(); document.body.classList.toggle('h3', Hud3D.on); if (!e.target.checked) Hud3D.off(); });
    $('optMute').addEventListener('change', (e) => { Save.opt.mute = e.target.checked; Save.saveOpt(); Sfx.init(); Sfx.applyVolume(); });
    $('btnReset').addEventListener('click', () => {
      const b = $('btnReset');
      if (!b.classList.contains('armed')) {
        b.classList.add('armed'); b.textContent = 'Emin misin? Silmek için yeniden bas';
        clearTimeout(resetTimer);
        resetTimer = setTimeout(disarmReset, 4000);
        return;
      }
      disarmReset();
      Save.reset(); Defter.forget();
      closePanel();
      Game.afterReset();
    });
  }

  return { panel, showEvents, showEventEnd, focusOn, init, refresh, showHangar, showService, serviceTick, showPause, showSummary, hideAll, closePanel, note, get panelOpen() { return !!openPanel; } };
})();
