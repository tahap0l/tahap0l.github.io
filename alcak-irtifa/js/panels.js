'use strict';
/* Pencereler: her makinenin kontrol listesi ve direksiyon/kol ayarları (canlı eksenler, tanıtma sihirbazı, tuş atama, kuvvet geri beslemesi) */

const Panels = (() => {
  /* ---------------- kontroller ---------------- */
  const GUN = [['Sol tık'], 'Ateş'], RK = [['R'], 'Roket'], MS = [['Sağ tık', 'F'], 'Güdümlü füze: hedef kırmızı karoya girince kilitlenir'];
  const KEYS = {
    jet: [[['Fare'], 'Uçak imlecin gösterdiği yere döner'], [['Sol tık', 'Boşluk'], 'Makineli top: imlecin altındaki hedefe ateş eder'], MS, RK, [['Orta tık', 'B'], 'Bomba: mavi halka düşeceği yeri gösterir'], [['Shift'], 'Art yakıcı'], [['X'], 'Hava freni'], [['W', 'S', 'A', 'D'], 'Klavyeyle burun ve dönüş'], [['Q', 'E'], 'Dümen']],
    car: [[['W', 'S'], 'Gaz, fren ve geri'], [['A', 'D'], 'Direksiyon'], [['Boşluk'], 'El freni: kaydır, drift puanı topla'], [['Shift'], 'Nitro'], [['Q', 'E'], 'Vites düşür, yükselt'], GUN, RK, MS, [['Z'], 'Arkaya bak'], [['K'], 'Aracı düzelt']],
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
    car: ['Suya sürersen araba hücumbota dönüşür, rıhtıma çıkınca yeniden araba olur.', 'Drift, uzun uçuş ve trafikteki arabaları patlatmak puan kazandırır.'],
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
  let open = false, lastName = null, nameT = 0, waiting = '', ffbNote = '';
  const bar = (id, v) => { $(id).style.setProperty('--v', clamp(v, 0, 1).toFixed(3)); };
  function binds() {
    let h = ''; const on = Pads.S.on; for (const a of Pads.ACTIONS) { const t = on ? Pads.buttonFor(a[0]) : ''; h += '<div class="bind"><span>' + a[1] + '</span><b>' + (waiting === a[0] ? 'Düğmeye bas…' : (t || '—')) + '</b><button type="button" class="btn sm" id="bd-' + a[0] + '" data-a="' + a[0] + '"' + (on ? '' : ' disabled') + '>Ata</button></div>'; }
    $('padBinds').innerHTML = h;
  }
  function gainText() { const g = Save.opt.wheelGain; $('optWheelT').textContent = 'Tam kırma için direksiyonu her yana ' + Math.round(450 / g) + '° çevirirsin (900° set)'; }
  function pads() {
    open = true; lastName = null; waiting = ''; const o = Save.opt; $('optWheel').value = String(Math.round(o.wheelGain * 10)); $('optFfb').checked = o.ffb && Pads.forceOn; $('optFfbGain').value = String(Math.round(o.ffbGain * 100)); $('optRumble').checked = o.rumble !== false; gainText();
    $('optFfb').disabled = !Pads.canForce(); $('ffbT').textContent = Pads.canForce() ? (ffbNote || 'Logitech G25, G27, G29: açınca tarayıcı aygıtı seçmeni ister') : 'Bu tarayıcı desteklemiyor: bilgisayarda Chrome ya da Edge gerekir'; $('padWizard').hidden = true; $('btnWizard').hidden = false; binds();
  }
  function tick(dt) {
    if (!open) return; if ($('panelPads').hidden) { open = false; Pads.cancel(); return; }
    const S = Pads.S, n = S.on ? S.name : ''; nameT -= dt;
    if (n !== lastName) { lastName = n; $('padName').textContent = n ? n + (S.kind === 'wheel' ? ' · direksiyon' : S.kind === 'stick' ? ' · uçuş çubuğu' : ' · oyun kolu') : 'Aygıt görünmüyor. Direksiyonu ya da kolu tak, sonra bir düğmesine bas.'; $('padName').classList.toggle('on', !!n); $('btnWizard').disabled = !n; binds(); }
    $('axSteer').style.setProperty('--x', clamp(S.steer, -1, 1).toFixed(3)); bar('axGas', S.gas); bar('axBrake', S.brake); bar('axClutch', S.clutch);
  }
  function wizard() {
    const ok = Pads.startWizard((t, i, n) => { $('wizText').textContent = t; $('wizStep').textContent = (i + 1) + ' / ' + n; }, () => { $('padWizard').hidden = true; $('btnWizard').hidden = false; binds(); UI.focusOn('btnWizard'); });
    if (!ok) return; $('padWizard').hidden = false; $('btnWizard').hidden = true; UI.focusOn('wizSkip');
  }

  function init() {
    $('ctlTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { Sfx.ui(); controls(Number(b.dataset.i)); UI.focusOn('ct-' + b.dataset.i); } });
    $('btnWizard').addEventListener('click', () => { Sfx.ui(); wizard(); }); $('wizSkip').addEventListener('click', () => Pads.skip()); $('wizCancel').addEventListener('click', () => { Pads.cancel(); $('padWizard').hidden = true; $('btnWizard').hidden = false; UI.focusOn('btnWizard'); });
    $('btnPadReset').addEventListener('click', () => { Sfx.ui(); Pads.resetProfile(); Save.opt.wheelGain = 2.2; Save.opt.ffbGain = 1; Save.saveOpt(); setTimeout(pads, 60); });
    $('padBinds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; Sfx.ui(); waiting = b.dataset.a; binds(); UI.focusOn('bd-' + waiting); Pads.bind(waiting, () => { const a = waiting; waiting = ''; binds(); UI.focusOn('bd-' + a); Sfx.buy(); }); });
    $('optWheel').addEventListener('input', (e) => { Save.opt.wheelGain = clamp(Number(e.target.value) / 10, 1, 5); Save.saveOpt(); gainText(); });
    $('optFfbGain').addEventListener('input', (e) => { Save.opt.ffbGain = clamp(Number(e.target.value) / 100, 0.2, 1.8); Save.saveOpt(); });
    $('optRumble').addEventListener('change', (e) => { Save.opt.rumble = e.target.checked; Save.saveOpt(); if (e.target.checked) Pads.rumble(1, 0.6, 220); });
    $('optFfb').addEventListener('change', async (e) => {
      if (!e.target.checked) { Save.opt.ffb = false; Save.saveOpt(); Pads.relax(); ffbNote = ''; pads(); return; }
      const ok = await Pads.askForce(); Save.opt.ffb = ok; Save.saveOpt(); ffbNote = ok ? 'Bağlandı: yol, kayma ve çarpma direksiyona gelir' : 'Aygıt seçilmedi. Direksiyonu takıp yeniden dene; açık kalmışsa G HUB’ı kapat'; pads(); if (ok) Pads.kick(0.5);
    });
  }
  return { init, controls, pads, tick, KEYS };
})();
