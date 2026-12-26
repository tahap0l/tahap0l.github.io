'use strict';
/* Prova: ilk kalkıştan önce, yükleme ekranının arkasında her makine, gösterge ve efekt bir kez gerçekten çizilir.
   Tarayıcı ve ekran kartı sürücüsü bir şeyi ilk kez çizerken 50-400 ms durur; bu duruşların hepsi burada harcanır, oyun sırasında kalmaz */
const Prova = (() => {
  const ORDER = [1, 2, 11, 12, 10, 6, 9, 4, 8, 7, 3, 5]; const FILL = 'ÇĞ 08'; let step = 0, next = 0, extra = false, done = false, busy = false, kicked = false, key = '';
  const stamp = () => Gfx.quality + '|' + Gfx.lite + '|' + (Save.opt.hud3 !== false);
  /* Üç boyutlu puan yazısı ilk vuruşta oluşur: gölgelendiricisi de şimdi derlensin */
  function score() { if (Save.opt.hud3 === false) return; const c = Gfx.camera, d = c.getWorldDirection(new THREE.Vector3()); Hud3D.popup(c.position.x + d.x * 60, c.position.y + d.y * 60, c.position.z + d.z * 60, '+1 000', 'PROVA'); }
  /* Bütün malzemelerin derlemesini başlatır, beklemez */
  function kick() {
    kicked = true; Gfx.kick(Gfx.scene); if (Forms.inScene) Gfx.kick(Forms.inScene, Forms.inCam); if (!Gfx.canDry) return;
    Clouds.update(0.016, 'play', City.sectorIdx); Gfx.setDry(true); try { Gfx.setRefl(true); Gfx.render(0); score(); Hud3D.dry(); } catch (e) { console.error(e); } Gfx.setDry(false); Clouds.update(0, 'menu', City.sectorIdx);
  }
  /* Menüde beklerken küçük parçalar halinde; derleme arka planda sürer */
  function warm() {
    if (done || busy || Gfx.wall < next) return; Hud3D.warm();
    if (step < ORDER.length) { const F = Forms.impl[ORDER[step]]; if (F && F.prep && !F.prep(6)) return; Forms.get(ORDER[step++]); next = Gfx.wall + 0.15; }      /* gövdesi uzun süren makine karelere bölünerek kurulur */ else if (!extra) { extra = true; Polis.build(); next = Gfx.wall + 0.15; } else if (!kicked) { kick(); next = Gfx.wall + 0.3; }
  }
  /* Göstergelerin renk değiştiren halleri: her biri tarayıcı için ayrı bir ilk çizimdir */
  const LOOK = { hudFuel: ['burn'], hudHull: ['low'], hudMission: ['flash'], slotGun: ['fire', 'empty'], slotRocket: ['empty'], slotMissile: ['off'], slotBomb: ['empty'], chipCombo: ['on'], chipLow: ['on'], chipCloud: ['on'], chipBase: ['on', 'bad'], hudBanner: ['on', 'warn'], btnDrift: ['on'], drBox: ['hot'] };
  function look(on) { for (const id in LOOK) { const e = document.getElementById(id); if (!e) continue; for (const c of LOOK[id]) { if (on) { if (!e.classList.contains(c)) { e.classList.add(c); (look.l = look.l || []).push([e, c]); } } } } if (!on) { for (const q of look.l || []) q[0].classList.remove(q[1]); look.l = []; } }
  /* n kare gerçekten çizilene kadar bekler. Kart ilk çizimlerle uğraşırken kareler saniyelerce gecikebilir; süre yalnızca sayfa gizliyken (kare hiç gelmezken) devreye girer */
  const paint = (n) => new Promise(r => { const t = setTimeout(r, document.hidden ? 300 : 7000); const f = () => (n-- > 0 ? requestAnimationFrame(f) : (clearTimeout(t), r())); requestAnimationFrame(f); });
  /* Gösterge sayfasındaki gizli parçaları kısa süre açar: tarayıcı onları da şimdi boyasın */
  function panels(on) {
    const ui = document.getElementById('flightUi'); document.body.classList.toggle('prova', on);
    if (on) { panels.l = [...ui.querySelectorAll('[hidden]')]; panels.e = [...ui.querySelectorAll('span:empty, b:empty, #hudHint:empty, #hudCam:empty')].filter(e => !e.children.length); for (const e of panels.l) e.hidden = false; for (const e of panels.e) e.textContent = FILL; }
    else { for (const e of panels.l || []) e.hidden = true; for (const e of panels.e || []) if (e.textContent === FILL) e.textContent = ''; }
  }
  async function run(bar) {
    if (done && key === stamp()) return; busy = true;
    try {
      for (; step < ORDER.length; step++) Forms.get(ORDER[step]); if (!extra) { extra = true; Polis.build(); }
      if (!kicked || key !== stamp()) kick(); if (Gfx.canDry) await Gfx.settle((n, N) => bar && bar(0.1 + 0.6 * n / Math.max(1, N)));
      Forms.warmInside(0, true); const P = Player, f0 = P.form, F0 = P.F, c0 = P.cam; if (bar) bar(0.72); Vitrin.photos(); if (bar) bar(0.78);
      Hud.visible(true); panels(true); await paint(2); look(true); await paint(2); document.body.classList.add('yari'); await paint(3); document.body.classList.remove('yari'); look(false); const bars = [...document.querySelectorAll('#flightUi .bar > i')], was = bars.map(e => e.style.getPropertyValue('--v'));
      for (const v of [1, 0.55, 0.06]) { for (const e of panels.e) e.textContent = v === 0.55 ? 'ÇĞ 09' : FILL; for (const e of bars) e.style.setProperty('--v', v); await paint(1); } bars.forEach((e, i) => e.style.setProperty('--v', was[i]));      /* değişen yazı ve dolan çubuklar: kısmi boyama ayrı bir ilk çizimdir */ document.body.dataset.m = 'car'; await paint(1);
      Gfx.prime(); Defter.warm(); if (bar) bar(0.85); await paint(1);
      for (let i = 0; i < Forms.LIST.length; i++) { P.form = i; P.F = Forms.LIST[i]; try { Hud.formChange(); Hud.frame(0.016); if (i === 0) Hud3D.banner('PROVA', 'Deneme', 'info'); Hud3D.render(); } catch (e) { console.error(e); } if (i % 3 === 0) await paint(1); }
      P.form = f0; P.F = F0; P.cam = c0; score(); Hud3D.prime(); panels(false); await paint(2); Hud.visible(false); done = true; key = stamp(); if (bar) bar(1);
    } catch (e) { console.error(e); document.body.classList.remove('yari'); look(false); panels(false); done = true; key = stamp(); }
    busy = false;
  }
  return { warm, run, get done() { return done && key === stamp(); }, get busy() { return busy; } };
})();
