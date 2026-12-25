'use strict';
/* Keşif defteri: şehirde, adada, denizde ve gökte bulunacak 24 yer. Bulununca o anın resmi deftere yapışır.
   Bulunanlar kayıtta, resimler ayrı bir anahtarda durur; depolama doluysa defter resimsiz çalışır */

const Defter = (() => {
  const KEY = 'alcak-irtifa.defter.v1', W = 320, H = 180, PAY = 500, PAGE_PAY = 2500, ALL_PAY = 10000;
  const PAGES = [['sehir', 'ŞEHİR'], ['ada', 'KARTAL ADASI'], ['deniz', 'DENİZ'], ['gok', 'GÖKYÜZÜ']];
  const P = Player, d2 = (x, z) => Math.hypot(P.x - x, P.z - z), boat = () => P.form === 4 || P.form === 5, sunk = () => P.y < WATER_Y - 3;
  const nearest = (L) => { let b = null, bd = 1e9; for (const q of L) { const d = d2(q[0], q[1]); if (d < bd) { bd = d; b = q; } } return b; };
  /* Şehre göre yeri değişen yapılar */
  const tall = () => City.landmarks.reduce((a, b) => (a && a.h > b.h ? a : b), null), tv = () => City.landmarks.find(b => b.x1 - b.x0 < 42) || null, mid = (b) => (b ? [b.cx, b.cz, b.h * 0.7] : null);
  const span = () => [(City.riverX0 + City.riverX1) / 2, -City.HALF + Math.round(City.N / 2) * City.PITCH, 30], quay = () => City.piers.slice(0, 3);
  const TURB = [[2790, 250], [2905, 60], [2960, -110], [3050, 210], [2700, 440], [3085, 20]];
  const start = () => { const m = Terrain.main; return m ? [m.x[0], m.z[0], m.y[0] + 5] : null; };
  const cave = () => { const m = Terrain.main, g = m && Trackside.span(); if (!g || g[0] < 0) return null; const i = (g[0] + g[1]) >> 1; return [m.x[i], m.z[i], m.y[i] + 3]; };

  /* at: [x, z, y] yeri (haritadaki soru işareti ve resmin yönü), r: yarıçap, ok: ek koşul */
  const LIST = [
    { id: 'tv', page: 0, name: 'Televizyon Kulesi', hint: 'Tepesinde kırmızı beyaz direk olan kule. Meydanına git.', at: () => mid(tv()), r: 120 },
    { id: 'cati', page: 0, name: 'En Yüksek Çatı', hint: 'Şehrin en yüksek gökdeleninin tepesine çık.', at: () => mid(tall()), r: 45, ok: () => { const b = tall(); return P.y > b.h - 110 && P.y < b.h + 90; } },
    { id: 'park', page: 0, name: 'Fıskiyeli Park', hint: 'Ağaçların arasındaki parklardan birinde, fıskiyenin başına git.', at: () => nearest(City.parks.map(q => [q.x, q.z, 3])), r: 24, ok: () => P.y < 25 },
    { id: 'nehir', page: 0, name: 'Nehir', hint: 'Şehri ikiye bölen suya hücumbot ya da denizaltıyla gir.', at: () => [span()[0], clamp(P.z, -City.HALF + 90, City.HALF - 90), 0], r: 60, ok: () => boat() && P.x > City.riverX0 && P.x < City.riverX1 && Math.abs(P.z) < City.HALF - 60 },
    { id: 'askili', page: 0, name: 'Beyaz Halatlı Köprü', hint: 'Nehrin ortasında, halatları tek direkten inen köprüden geç.', at: span, r: 32, ok: () => P.y < 30 },
    { id: 'vinc', page: 0, name: 'Rıhtım Vinçleri', hint: 'Güney kıyısında, gemilerden konteyner indiren dev vinçlerin yanına git.', at: () => nearest(quay().flatMap(p => [[p.x0 + 16, p.z0 + 60, 25], [p.x0 + 16, p.z0 + 160, 25]])), r: 60, ok: () => P.y < 90 },

    { id: 'kopru', page: 1, name: 'Kartal Köprüsü', hint: 'Şehri adaya bağlayan asma köprünün üstünden geç.', at: () => [clamp(P.x, 1650, 1990), 0, 30], r: 14, ok: () => P.x > 1640 && P.x < 2000 && Math.abs(P.y - Terrain.deckY(P.x)) < 14 },
    { id: 'fener', page: 1, name: 'Deniz Feneri', hint: 'Adanın kuzey ucunda, geceleri ışığı dönen kule.', at: () => [3075, -1265, 20], r: 110 },
    { id: 'zirve', page: 1, name: 'Zirve Direği', hint: 'Adanın en yüksek noktasındaki kırmızı beyaz direğe çık.', at: () => { const q = Terrain.peak; return q ? [q.x, q.z, q.y + 15] : null; }, r: 60, ok: () => P.y > Terrain.peak.y - 25 && P.y < Terrain.peak.y + 90 },
    { id: 'ruzgar', page: 1, name: 'Rüzgâr Santralı', hint: 'Adanın batı yamacında dönen dev pervanelerin arasına gir.', at: () => { const q = nearest(TURB); return [q[0], q[1], Terrain.height(q[0], q[1]) + 45]; }, r: 85 },
    { id: 'galeri', page: 1, name: 'Kaya Galerisi', hint: 'Doğu yamacında, dağın içine oyulmuş yarı açık yol. İçinden geç.', at: cave, r: 90, ok: () => Trackside.roof(P.x, P.y, P.z) },
    { id: 'tribun', page: 1, name: 'Start Düzlüğü', hint: 'Tribünlerin önünde, yarışların başladığı çizgi.', at: start, r: 45, ok: () => P.y < Terrain.main.y[0] + 40 },

    { id: 'batik', page: 2, name: 'Batık Yük Gemisi', hint: 'Şehirle ada arasında, köprünün güneyinde denizin dibinde yatıyor.', at: () => [1720, 700, Deep.bedY(1720, 700) + 8], r: 55, ok: sunk },
    { id: 'enkaz', page: 2, name: 'Uçak Enkazı', hint: 'Şehrin kuzey kıyısının açığında, suyun altında bir kanat görünüyor.', at: () => [-500, -1760, Deep.bedY(-500, -1760) + 2], r: 55, ok: sunk },
    { id: 'pasli', page: 2, name: 'Paslı Hurda', hint: 'Batı açıklarında, dipte unutulmuş ikinci bir gemi.', at: () => [-1800, 300, Deep.bedY(-1800, 300) + 8], r: 55, ok: sunk },
    { id: 'gemi', page: 2, name: 'Konteyner Gemisi', hint: 'Rıhtıma bağlı dev gemilerden birine denizden yanaş.', at: () => nearest(quay().map(p => [p.x0 - 22, p.z0 + 110, 8])), r: 75, ok: boat },
    { id: 'alti', page: 2, name: 'Köprünün Altı', hint: 'Kartal Köprüsü’nün altından geç. Neyle geçtiğin sana kalmış.', at: () => [clamp(P.x, 1650, 1990), 0, 4], r: 16, ok: () => P.x > 1640 && P.x < 2000 && P.y < Terrain.deckY(P.x) - 6 },
    { id: 'arka', page: 2, name: 'Adanın Arkası', hint: 'Kartal Adası’nın öteki yüzüne, açık denize dolan.', at: () => [4680, clamp(P.z, -1000, 1000), 20], r: 240, ok: () => P.x > 4700 && P.y < 60 },

    { id: 'bulut', page: 3, name: 'Bulutun İçi', hint: 'Alçak bulutlardan birinin içine dal.', ok: () => (P.cloud || 0) > 0.5 },
    { id: 'hortum', page: 3, name: 'Hortumun Gözü', hint: 'Sortide havayı fırtına yap, hortumun çıkmasını bekle ve içine gir.', at: () => (Twister.S.on ? [Twister.S.x, Twister.S.z, 60] : null), r: 42, ok: () => Twister.S.on && Twister.S.k > 0.5 },
    { id: 'tavan', page: 3, name: 'Göğün Tavanı', hint: 'Çıkabildiğin kadar yüksel: 880 metre.', ok: () => P.y > 880 },
    { id: 'kule', page: 3, name: 'Kule Selamı', hint: 'Üsteki kontrol kulesinin yanından jetle, 300 km/sa’in üstünde geç.', at: () => [738, 2322, 25], r: 85, ok: () => P.form === 0 && P.y < 75 && P.speed > 83 },
    { id: 'gece', page: 3, name: 'Gece Işıkları', hint: 'Gece vakti şehrin üstünde 250 metreye çık.', ok: () => Sky.st.night > 0.5 && P.y > 250 && Math.max(Math.abs(P.x), Math.abs(P.z)) < 1250 },
    { id: 'kanat', page: 3, name: 'Işık Kanatları', hint: 'Okçu Meka’yla yerden 80 metre yukarıda süzül.', ok: () => P.form === 10 && Archer.S.fall > 2 && P.y - City.groundY(P.x, P.z) > 80 }
  ];
  const TOTAL = LIST.length, got = () => Save.data.yer, has = (e) => !!got()[e.id], count = () => LIST.reduce((n, e) => n + (has(e) ? 1 : 0), 0), inPage = (i) => LIST.filter(e => e.page === i && has(e)).length;

  const NONE = [], raw = Object.create(null); let pics = null, page = 0, t = 0, hold = null, want = null, wantT = 0, busy = false, idT = 0, near = [], nearT = 0;
  function album() { if (pics) return pics; pics = {}; try { const o = JSON.parse(localStorage.getItem(KEY)); if (o && typeof o === 'object') for (const e of LIST) if (typeof o[e.id] === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(o[e.id])) pics[e.id] = o[e.id]; } catch (e) { /* kayıtlı resim yok */ } return pics; }
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(pics)); } catch (e) { /* depolama dolu ya da kapalı: resimler bu oturumda kalır */ } }

  /* ---------------- oyun sürerken ---------------- */
  function tick(dt) {
    if (wantT > 0) wantT -= dt;
    if (Events.on || !P.alive || !World.active || Forms.st.hop) { hold = null; return; }
    if ((t -= dt) > 0) return; t = 0.1; let hit = null;
    for (const e of LIST) { if (has(e)) continue; if (e.at) { const q = e.at(); if (!q || d2(q[0], q[1]) > e.r) continue; } if (e.ok && !e.ok()) continue; hit = e; break; }
    if (!hit) { hold = null; return; } if (hold !== hit) { hold = hit; return; } hold = null; find(hit);        // üst üste iki bakış: hızlı geçen jet de yakalanır
  }
  function find(e) {
    const n = new Date(); got()[e.id] = n.getFullYear() * 10000 + (n.getMonth() + 1) * 100 + n.getDate(); const c = count(), full = inPage(e.page) === LIST.filter(q => q.page === e.page).length, all = c === TOTAL, pay = PAY + (full ? PAGE_PAY : 0) + (all ? ALL_PAY : 0);
    page = e.page; near.length = 0; nearT = 0; World.bonus(pay); Save.commit(true);
    Hud.banner(all ? 'KÂŞİF' : e.name.toLocaleUpperCase('tr'), (all ? 'Defter tamamlandı' : full ? PAGES[e.page][1] + ' sayfası tamamlandı' : 'Keşif defteri ' + c + '/' + TOTAL) + ' · +' + fmtNum(pay) + ' puan', 'gold');
    if (all || full) Sfx.levelUp(); else Sfx.mission(); want = e; wantT = 3;
  }
  /* Sahne çizildikten sonra, göstergeler çizilmeden önce: kamera makineye yetişip yer kadraja girince (en geç 3 saniyede) resim alınır */
  const _f = new THREE.Vector3();
  function copy() { const s = $('gl'), k = Math.min(s.width / W, s.height / H), o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, (s.width - W * k) / 2, (s.height - H * k) / 2, W * k, H * k, 0, 0, W, H); return o; }
  /* Kopyanın ilk kullanımı kartı yüzlerce ms bekletebilir: provada bir kez denenir */
  function warm() { try { copy(); } catch (e) { /* resimsiz devam */ } }
  function snap() {
    if (!want) return; const q = want.at && want.at(), c = Gfx.camera; if (wantT > 0 && Math.hypot(P.x - c.position.x, P.y - c.position.y, P.z - c.position.z) > 75) return; if (q && wantT > 0) { const dx = q[0] - c.position.x, dy = q[2] - c.position.y, dz = q[1] - c.position.z, l = Math.hypot(dx, dy, dz) || 1; c.getWorldDirection(_f); if ((dx * _f.x + dy * _f.y + dz * _f.z) / l < 0.8) return; }
    const e = want; want = null; try { raw[e.id] = copy(); Sfx.shutter(); } catch (err) { /* resimsiz devam */ }
  }
  /* Sıkıştırma ekran kartının bitirmesini bekletir (bir kare 75 ms): oyun sürerken yalnızca kopya durur, sıkıştırma duraklayınca, pencere açılınca ya da sayfa kapanırken yapılır */
  function idle(dt) {
    if (busy || (idT -= dt) > 0) return; for (const id in raw) {
      idT = 0.4; busy = true; const o = raw[id], end = (v) => { if (v) { album()[id] = v; keep(); } if (raw[id] === o) delete raw[id]; busy = false; };
      try { o.toBlob(b => { if (!b) { end(''); return; } const r = new FileReader(); r.onload = () => end(String(r.result)); r.onerror = () => end(''); r.readAsDataURL(b); }, 'image/jpeg', 0.78); } catch (e) { end(''); } return;
    }
  }
  function flush() { let n = 0; for (const id in raw) { try { album()[id] = raw[id].toDataURL('image/jpeg', 0.78); n++; } catch (e) { /* resimsiz devam */ } delete raw[id]; } if (n) keep(); }

  /* Serbest dolaşırken yakındaki bulunmamış yerler: küçük haritada ve haritada soru işareti */
  function dots() {
    if (!World.free || Events.on) return NONE; if (Gfx.wall < nearT) return near; nearT = Gfx.wall + 0.5; near = [];
    for (const e of LIST) { if (has(e) || !e.at) continue; const q = e.at(); if (q && d2(q[0], q[1]) < 900) near.push({ x: q[0], y: q[2], z: q[1] }); } return near;
  }

  /* ---------------- defter penceresi ---------------- */
  const two = (n) => String(n).padStart(2, '0'), day = (v) => two(v % 100) + '.' + two(Math.floor(v / 100) % 100) + '.' + Math.floor(v / 10000);
  function render() {
    const c = count(), A = album(); $('dfSum').textContent = c + '/' + TOTAL; $('dfNote').textContent = c === TOTAL ? 'Hepsini buldun. Artık bu dünyanın kâşifi sensin.' : 'Bir yeri bulunca resmi deftere yapışır ve ' + fmtNum(PAY) + ' puan kazanırsın. Serbest dolaşırken yakındaki yerler haritada soru işaretiyle görünür.';
    $('dfTabs').innerHTML = PAGES.map((q, i) => { const n = LIST.filter(e => e.page === i).length, k = inPage(i); return '<button class="tab' + (i === page ? ' sel' : '') + '" type="button" data-i="' + i + '" aria-pressed="' + (i === page) + '"><span>' + q[1] + '</span><i class="num">' + k + '/' + n + '</i></button>'; }).join('');
    $('dfList').innerHTML = LIST.filter(e => e.page === page).map(e => { const on = has(e); return '<div class="df' + (on ? ' on' : '') + '"><div class="df-p">' + (on ? (raw[e.id] ? '<i data-c="' + e.id + '"></i>' : A[e.id] ? '<img alt="" src="' + A[e.id] + '">' : '<b>✓</b>') : '<b>?</b>') + '</div><div class="df-t"><b>' + e.name + '</b><span>' + (on ? 'Bulundu · ' + day(got()[e.id]) : e.hint) + '</span></div></div>'; }).join('');
    for (const i of $('dfList').querySelectorAll('i[data-c]')) if (raw[i.dataset.c]) i.replaceWith(raw[i.dataset.c]);      // henüz sıkıştırılmamış resim: tuvalin kendisi
  }
  function init() {
    window.addEventListener('pagehide', flush); document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    $('dfTabs').addEventListener('click', (ev) => { const b = ev.target.closest('.tab'); if (!b) return; page = Number(b.dataset.i); Sfx.ui(); render(); UI.focusOn($('dfTabs').children[page]); });
    const open = () => { Sfx.init(); Sfx.ui(); UI.panel('panelDefter'); }; $('btnPauseBook').addEventListener('click', open); $('btnEvBook').addEventListener('click', open); $('btnDefterClose').addEventListener('click', () => { UI.closePanel(); Game.eventsClosed(); });
  }
  const label = () => 'Keşif defteri ' + count() + '/' + TOTAL;

  return { init, tick, snap, idle, warm, dots, render, label, find, LIST, PAGES, TOTAL, get count() { return count(); }, get album() { return album(); }, forget() { pics = {}; for (const id in raw) delete raw[id]; keep(); }, get waiting() { return !!want; }, get raw() { return Object.keys(raw); } };
})();
