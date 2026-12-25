'use strict';
/* Pencereler: her makinenin kontrol listesi ve direksiyon/kol ayarları (geri tepme, canlı eksenler, tanıtma sihirbazı, tuş atama) */

const Panels = (() => {
  /* ---------------- kontroller ---------------- */
  const GUN = [['Sol tık'], 'Ateş'], RK = [['R'], 'Roket'], MS = [['Sağ tık', 'F'], 'Güdümlü füze: hedef kırmızı karoya girince kilitlenir'];
  const KEYS = {
    jet: [[['Fare'], 'Uçak imlecin gösterdiği yere döner'], [['Sol tık', 'Boşluk'], 'Makineli top: imlecin altındaki hedefe ateş eder'], MS, RK, [['Orta tık', 'B'], 'Bomba: mavi halka düşeceği yeri gösterir'], [['Shift'], 'Art yakıcı'], [['X'], 'Hava freni'], [['W', 'S', 'A', 'D'], 'Klavyeyle burun ve dönüş'], [['Q', 'E'], 'Dümen']],
    car: [[['W', 'S'], 'Gaz, fren ve geri'], [['A', 'D'], 'Direksiyon'], [['X'], 'Drift modu: aç, kapat'], [['Boşluk'], 'El freni'], [['Shift'], 'Nitro'], [['Q', 'E'], 'Vites düşür, yükselt'], GUN, RK, MS, [['Z'], 'Arkaya bak'], [['K'], 'Aracı düzelt']],
    tank: [[['W', 'S'], 'İleri, geri'], [['A', 'D'], 'Gövdeyi döndür'], [['Fare'], 'Taret'], [['Sol tık'], '120 mm top'], [['B'], 'Makineli tüfek'], MS, [['Shift'], 'Turbo'], [['C'], 'İç kamera, sonra nişangâh']],
    flak: [[['Fare'], 'Taret: namlu önleme noktasına kendisi döner'], [['Sol tık'], 'İkiz top, mermiler hedefin yanında patlar'], MS, RK, [['W', 'S', 'A', 'D'], 'Sürüş'], [['Shift'], 'Turbo']],
    boat: [[['W', 'S'], 'Gaz, geri'], [['A', 'D'], 'Dümen'], [['Boşluk'], 'Sert dönüş'], [['Shift'], 'Turbo'], [['Sol tık'], 'İkiz top'], [['B'], 'Torpido'], RK, MS],
    sub: [[['W', 'S'], 'İleri, geri'], [['A', 'D'], 'Dümen'], [['Boşluk'], 'Dal, yüzeye çık'], [['Q', 'E'], 'Derinlik'], [['Sol tık'], 'Torpido'], [['Sağ tık'], 'Füze'], [['C'], 'İç kamera, sonra periskop']],
    mech: [[['W', 'A', 'S', 'D'], 'Yürü'], [['Fare'], 'Nişan ve bakış'], [['Shift'], 'Koş'], [['Boşluk'], 'Zıpla, basılı tut: süzül'], [['Sol tık'], 'Plazma topu'], [['R'], 'Göğüs lazeri'], [['B'], 'Yumruk: binaları yıkar'], [['Sağ tık'], 'Omuz füzeleri']],
    dragon: [[['Fare'], 'Yön'], [['W', 'S'], 'Uç, geri'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Hızlan; dalışta kanatlar kapanır'], [['Sol tık'], 'Alev'], [['R'], 'Ateş güllesi'], [['B'], 'Kükreme: çevreyi savurur'], MS],
    ufo: [[['W', 'A', 'S', 'D'], 'Her yöne uç'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Işınlan'], [['Sol tık'], 'Işın'], [['R'], 'Basılı tut: çekim ışını, araçları yutar'], [['B'], 'Nabız: çevredeki her şeyi susturur'], MS],
    heli: [[['Fare'], 'Yön ve nişan: burun topu imleci izler'], [['W', 'S'], 'İleri, geri: aşağı bakarsan dalar'], [['A', 'D'], 'Yana kay'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Hızlan'], GUN, RK, MS, [['B'], 'Mıknatıslı halat: araca değince kaldırır, yeniden basınca bırakır'], [['C'], 'Kokpit, sonra yakın kamera']]
  };
  const ALL = [[['1', '…', '9', '0'], 'Makine değiştir (her an, havada bile)'], [['Tab'], 'Harita: etkinlik başlat, istediğin yere git'], [['O'], 'Fotoğraf modu'], [['V'], 'Sonraki makine'], [['C'], 'Kamera: dış, iç, yakın'], [['T'], 'Saati değiştir'], [['N'], 'Havayı değiştir'], [['H'], 'Korna'], [['L'], 'Farlar'], [['G'], 'Üsse dön, otomatik iniş'], [['P', 'Esc'], 'Duraklat'], [['Y'], 'Müziği değiştir'], [['M'], 'Ses']];
  const TIPS = {
    jet: ['İnmek için piste hizalan ve alçal: iniş takımı kendiliğinden açılır. Vazgeçmek için Shift.', '70 metrenin altında, şehrin içinde uçarken her vuruş ×1,5 puan getirir.'],
    car: ['Suya sürersen araba hücumbota dönüşür, rıhtıma çıkınca yeniden araba olur.', 'Drift modunda kırıp gazda kal: açıyı bozmadan kaydıkça puan çarpanı büyür, çarparsan zincir kopar.', 'Uzun uçuş ve trafikteki arabaları patlatmak da puan kazandırır.', 'Peşine takipçi düşerse köşeyi dönüp ışıklarından çık ya da kimse görmezken başka bir makineye dönüş.'],
    tank: ['Park etmiş arabaların üstünden geçebilirsin.', 'Çelik Dev’in göğsündeki fırın açıkken vuruşlar iki kat hasar verir.'],
    flak: ['Dron sürüsüne karşı en etkili makine: patlayan mermiler tek tek nişan istemez.'],
    boat: ['Hücumbotları torpidoyla tek atışta batırabilirsin.'], sub: ['Su altındayken düşman ateşi sana ulaşamaz.'],
    mech: ['Yüksekten yere inersen darbe çevredeki araçları ve hedefleri savurur.'], dragon: ['Alevin ısısı biter: kısa püskürt, soğumasını bekle.'],
    ufo: ['Çekim ışınıyla havaya kaldırdığın arabaları hedeflerin üstüne bırakabilirsin.'],
    heli: ['Halattaki aracı yüksekten bırakırsan düştüğü yerde patlar.', 'Bir düşman aracını kaldırıp üsse indirirsen ele geçirilir ve fazladan puan kazanırsın.']
  };
  let tab = 0;
  const kb = (a) => a.map(k => (k === '…' ? '<span>…</span>' : '<kbd>' + k + '</kbd>')).join('');
  function keysHtml(l) { return l.map(r => '<dt>' + kb(r[0]) + '</dt><dd>' + r[1] + '</dd>').join(''); }
  function controls(i) {
    if (i !== undefined) tab = i; let h = '';
    Forms.LIST.forEach((f, k) => { h += '<button type="button" class="tab' + (k === tab ? ' sel' : '') + '" id="ct-' + k + '" data-i="' + k + '" aria-pressed="' + (k === tab) + '"><svg viewBox="0 0 48 20" data-pic="' + k + '" aria-hidden="true"><path fill-rule="evenodd" d="' + Garage.ICON[f.id] + '"/></svg><span>' + f.name + '</span></button>'; });
    $('ctlTabs').innerHTML = h; Vitrin.fill($('ctlTabs')); const id = Forms.LIST[tab].id; $('ctlKeys').innerHTML = keysHtml(KEYS[id]); $('ctlTips').innerHTML = TIPS[id].map(t => '<li>' + t + '</li>').join(''); $('ctlAll').innerHTML = keysHtml(ALL);
  }

  /* ---------------- direksiyon ve kol ---------------- */
  let open = false, page = 'ffb', lastName = null, waiting = '', hintT = 0;
  const bar = (id, v) => { $(id).style.setProperty('--v', clamp(v, 0, 1).toFixed(3)); };
  function binds() {
    let h = ''; const on = Pads.S.on; for (const a of Pads.ACTIONS) { const t = on ? Pads.buttonFor(a[0]) : ''; h += '<div class="bind"><span>' + a[1] + '</span><b>' + (waiting === a[0] ? 'Düğmeye bas…' : (t || '—')) + '</b><button type="button" class="btn sm" id="bd-' + a[0] + '" data-a="' + a[0] + '"' + (on ? '' : ' disabled') + '>Ata</button></div>'; }
    $('padBinds').innerHTML = h;
  }
  function gainText() { const g = Save.opt.wheelGain; $('optWheelT').textContent = 'Tam kırma için direksiyonu her yana ' + Math.round(Ffb.range / 2 / g) + '° çevirirsin'; }
  /* Geri tepme sayfası: [ayar, ad, açıklama] */
  const FF = [
    ['gain', 'Genel güç', 'Bütün kuvvetlerin ortak çarpanı'], ['kick', 'Geri tepme', 'Çarpma, sert iniş, patlama'], ['gun', 'Silah geri tepmesi', 'Top, roket, makineli'], ['align', 'Lastik direnci', 'Virajda sertleşir, ön lastik kayınca boşalır'],
    ['center', 'Merkezleme', 'Bırakınca ortaya dönme isteği'], ['damp', 'Ağırlık', 'Direksiyon ağır döner, titremesi azalır'], ['min', 'En az kuvvet', 'Küçük kuvvetler gelmiyorsa artır, düz yolda titriyorsa azalt'],
    ['road', 'Yol titreşimi', 'Kaldırım, toprak, palet, dalga'], ['slip', 'Kayma titreşimi', 'Lastik kayarken ve ABS çalışırken'], ['engine', 'Motor titreşimi', 'Devir arttıkça hızlanır'], ['range', 'Dönüş açısı', 'Direksiyonun bir uçtan öbür uca dönüşü'],
    ['lock', 'Tam kırmada sertleş', 'Oyundaki direksiyon sonuna gelince direnç gösterir'], ['inv', 'Yönü ters çevir', '“Sola çek” sağa çekiyorsa aç']
  ];
  const ffT = (k) => (k === 'range' ? Ffb.conf()[k] + '°' : '%' + Ffb.conf()[k]);
  function ffSets() { const n = Ffb.presetName(); for (const b of $('ffSets').children) { const on = b.dataset.s === n; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } }
  function ffShow() {
    const c = Ffb.conf(), on = Ffb.on, can = Ffb.can(); for (const r of FF) { const e = $('ff-' + r[0]); if (e.type === 'checkbox') e.checked = c[r[0]]; else { e.value = String(c[r[0]]); $('ffv-' + r[0]).textContent = ffT(r[0]); } } ffSets();
    $('ffName').textContent = on ? 'Bağlı: ' + Ffb.name : can ? 'Direksiyonun motoru bağlı değil' : 'Bu pencerede kullanılamıyor'; $('ffName').classList.toggle('on', on);
    $('ffWhy').textContent = on ? 'Bir kaydırıcıyı oynat: etkisi direksiyona hemen gelir.' : !can ? 'Direksiyonun motorunu yalnızca bilgisayardaki Chrome ve Edge sürebilir; oyun kendi adresinden açılmış olmalı.' : Ffb.why || (Pads.S.on && Pads.S.kind === 'wheel' && !Ffb.fits(Pads.S.id) ? 'Bu direksiyonun motoru bu oyundan sürülemiyor; yönlendirme ve pedallar çalışır. Geri tepme için Logitech G29, G27, G25, DFGT ya da G923 (PS) gerekir.' : '') || 'Logitech G29, G27, G25, DFGT ve G923 (PS). Düğmeye bas, listeden direksiyonunu seç. Tarayıcı bunu her açılışta yeniden sorar.'; $('ffWhy').classList.toggle('bad', !on && can && !!Ffb.why);
    const b = $('btnFf'); b.textContent = on ? 'Bağlantıyı kes' : 'Direksiyonu bağla'; b.className = on ? 'btn sm' : 'btn-dir'; b.disabled = !can; for (const t of $('ffTry').children) t.disabled = !on; $('ffWheel').classList.toggle('off', !on);
  }
  /* Bağlan: tarayıcının aygıt listesini açar */
  async function connect() { const ok = await Ffb.ask(); if (ok) { Save.opt.ffb = true; Save.saveOpt(); Ffb.demo('road'); } if (open) { ffShow(); gainText(); } hintT = 0; return ok; }
  function ffInit() {
    $('ffList').innerHTML = FF.map(r => { const l = Ffb.LIM[r[0]]; return '<label class="opt ffo' + (l ? '' : ' ck') + '" for="ff-' + r[0] + '"><span>' + r[1] + '<small>' + r[2] + '</small></span><input id="ff-' + r[0] + '" data-k="' + r[0] + '" type="' + (l ? 'range" min="' + l[0] + '" max="' + l[1] + '" step="' + (r[0] === 'range' ? 10 : r[0] === 'min' ? 1 : 5) : 'checkbox') + '">' + (l ? '<output id="ffv-' + r[0] + '" for="ff-' + r[0] + '"></output>' : '') + '</label>'; }).join('');
    $('ffList').addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; Ffb.set(k, e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value)); if (e.target.type === 'checkbox') { if (k === 'inv') Ffb.demo('left'); return; } $('ffv-' + k).textContent = ffT(k); ffSets(); Ffb.demo(k); });
    $('ffList').addEventListener('change', (e) => { if (e.target.dataset.k === 'range') { Ffb.turn(); gainText(); } });
    $('ffSets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; Sfx.ui(); Ffb.preset(b.dataset.s); ffShow(); Ffb.demo('gain'); });
    $('ffTry').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) Ffb.demo(b.dataset.d); });
    $('btnFf').addEventListener('click', () => { Sfx.ui(); if (!Ffb.on) { connect(); return; } Ffb.off(); Save.opt.ffb = false; Save.saveOpt(); ffShow(); });
    $('btnFfHint').addEventListener('click', async () => { Sfx.init(); Sfx.ui(); const ok = await connect(); UI.note(ok ? 'Direksiyon bağlandı: ayarı “Direksiyon” düğmesinde' : Ffb.why); });
    $('padTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { Sfx.ui(); show(b.dataset.t); } });
  }
  function mapShow() { const o = Save.opt; $('optWheel').value = String(Math.round(o.wheelGain * 10)); $('optRumble').checked = o.rumble !== false; gainText(); $('padWizard').hidden = true; $('btnWizard').hidden = false; binds(); }
  function show(t) { page = t; if (Ffb.testing) Ffb.relax(); if (t !== 'map') { Pads.cancel(); waiting = ''; } for (const b of $('padTabs').children) { const on = b.dataset.t === t; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } $('padFfb').hidden = t !== 'ffb'; $('padMap').hidden = t !== 'map'; if (t === 'ffb') ffShow(); else mapShow(); }
  function pads() { open = true; lastName = null; waiting = ''; show(Pads.S.on && Pads.S.kind !== 'wheel' && !Ffb.on ? 'map' : 'ffb'); }
  let wasOn = false, told = false, driveT = 0;
  function tick(dt) {
    hintT -= dt; if (hintT <= 0) {
      hintT = 0.5; const w = Pads.S.on && Pads.S.kind === 'wheel' && Ffb.fits(Pads.S.id), miss = Ffb.can() && !Ffb.on; $('btnFfHint').hidden = !(miss && (Save.opt.ffb || w));
      /* direksiyonla sürülüyor ama motoru bağlı değil: oturumda bir kez söyle */
      if (miss && w && !told && Game.state === 'play' && Input.dev === 'wheel') { driveT += 0.5; if (driveT > 4) { told = true; Hud.banner('GERİ TEPME KAPALI', 'Duraklat, sonra “Direksiyon”', 'info'); } }
    }
    if (!open) return; if ($('panelPads').hidden) { open = false; Pads.cancel(); if (Ffb.testing) Ffb.relax(); return; }
    const S = Pads.S;
    if (page === 'ffb') {
      if (Ffb.on !== wasOn) { wasOn = Ffb.on; ffShow(); }
      const v = Ffb.level, k = Math.min(100, Math.abs(v) * 100).toFixed(1); $('ffR').style.strokeDasharray = (v > 0 ? k : 0) + ' 200'; $('ffL').style.strokeDasharray = (v < 0 ? k : 0) + ' 200'; $('ffWheel').classList.toggle('clip', Ffb.clip > 0);
      $('ffRim').setAttribute('transform', 'rotate(' + (S.on && S.kind === 'wheel' ? S.turn * Ffb.range / 2 : 0).toFixed(1) + ' 70 70)'); return;
    }
    const n = S.on ? S.name : '';
    if (n !== lastName) { lastName = n; $('padName').textContent = n ? n + (S.kind === 'wheel' ? ' · direksiyon' : S.kind === 'stick' ? ' · uçuş çubuğu' : ' · oyun kolu') : 'Aygıt görünmüyor. Direksiyonu ya da kolu tak, sonra bir düğmesine bas.'; $('padName').classList.toggle('on', !!n); $('btnWizard').disabled = !n; binds(); }
    $('axSteer').style.setProperty('--x', clamp(S.steer, -1, 1).toFixed(3)); bar('axGas', S.gas); bar('axBrake', S.brake); bar('axClutch', S.clutch);
  }
  function wizard() {
    const ok = Pads.startWizard((t, i, n) => { $('wizText').textContent = t; $('wizStep').textContent = (i + 1) + ' / ' + n; }, () => { $('padWizard').hidden = true; $('btnWizard').hidden = false; binds(); UI.focusOn('btnWizard'); });
    if (!ok) return; $('padWizard').hidden = false; $('btnWizard').hidden = true; UI.focusOn('wizSkip');
  }

  function init() {
    ffInit();
    $('ctlTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { Sfx.ui(); controls(Number(b.dataset.i)); UI.focusOn('ct-' + b.dataset.i); } });
    $('btnWizard').addEventListener('click', () => { Sfx.ui(); wizard(); }); $('wizSkip').addEventListener('click', () => Pads.skip()); $('wizCancel').addEventListener('click', () => { Pads.cancel(); $('padWizard').hidden = true; $('btnWizard').hidden = false; UI.focusOn('btnWizard'); });
    $('btnPadReset').addEventListener('click', () => { Sfx.ui(); if (page === 'ffb') { Ffb.reset(); ffShow(); return; } Pads.resetProfile(); Save.opt.wheelGain = 2.2; Save.saveOpt(); setTimeout(() => { lastName = null; mapShow(); }, 60); });
    $('padBinds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; Sfx.ui(); waiting = b.dataset.a; binds(); UI.focusOn('bd-' + waiting); Pads.bind(waiting, () => { const a = waiting; waiting = ''; binds(); UI.focusOn('bd-' + a); Sfx.buy(); }); });
    $('optWheel').addEventListener('input', (e) => { Save.opt.wheelGain = clamp(Number(e.target.value) / 10, 1, 5); Save.saveOpt(); gainText(); });
    $('optRumble').addEventListener('change', (e) => { Save.opt.rumble = e.target.checked; Save.saveOpt(); if (e.target.checked) Pads.rumble(1, 0.6, 220); });
  }
  return { init, controls, pads, tick, connect, KEYS };
})();
