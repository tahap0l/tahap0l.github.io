'use strict';
/* Pencereler: her makinenin kontrol listesi ve direksiyon/kol ayarları (geri tepme, canlı eksenler, tanıtma sihirbazı, tuş atama) */

const Panels = (() => {
  /* ---------------- kontroller ---------------- */
  const GUN = [['Sol tık'], 'Ateş'], RK = [['R'], 'Roket'], MS = [['Sağ tık', 'F'], 'Güdümlü füze: hedef kırmızı karoya girince kilitlenir'];
  const KEYS = {
    jet: [[['Fare'], 'Uçak imlecin gösterdiği yere döner'], [['Sol tık', 'Boşluk'], 'Makineli top: imlecin altındaki hedefe ateş eder'], MS, RK, [['Orta tık', 'B'], 'Bomba: mavi halka düşeceği yeri gösterir'], [['Shift'], 'Art yakıcı'], [['X'], 'Hava freni'], [['W', 'S', 'A', 'D'], 'Klavyeyle burun ve dönüş'], [['Q', 'E'], 'Dümen']],
    car: [[['W', 'S'], 'Gaz ve fren; durunca basılı tut, geri gider'], [['A', 'D'], 'Direksiyon'], [['X'], 'Drift modu: aç, kapat'], [['Boşluk'], 'El freni'], [['Shift'], 'Nitro'], [['Q', 'E'], 'Vites düşür, yükselt'], GUN, RK, MS, [['Z'], 'Arkaya bak'], [['K'], 'Aracı düzelt']],
    tank: [[['W', 'S'], 'İleri, geri'], [['A', 'D'], 'Gövdeyi döndür'], [['Fare'], 'Taret'], [['Sol tık'], '120 mm top'], [['B'], 'Makineli tüfek'], MS, [['Shift'], 'Turbo'], [['C'], 'İç kamera, sonra nişangâh']],
    flak: [[['Fare'], 'Taret: namlu önleme noktasına kendisi döner'], [['Sol tık'], 'İkiz top, mermiler hedefin yanında patlar'], MS, RK, [['W', 'S', 'A', 'D'], 'Sürüş'], [['Shift'], 'Turbo']],
    boat: [[['W', 'S'], 'Gaz, geri'], [['A', 'D'], 'Dümen'], [['Boşluk'], 'Sert dönüş'], [['Shift'], 'Turbo'], [['Sol tık'], 'İkiz top'], [['B'], 'Torpido'], RK, MS],
    sub: [[['W', 'S'], 'İleri, geri'], [['A', 'D'], 'Dümen'], [['Boşluk'], 'Dal, yüzeye çık'], [['Q', 'E'], 'Derinlik'], [['Sol tık'], 'Torpido'], [['Sağ tık'], 'Füze'], [['C'], 'İç kamera, sonra periskop']],
    mech: [[['W', 'A', 'S', 'D'], 'Yürü'], [['Fare'], 'Nişan ve bakış'], [['Shift'], 'Koş'], [['Boşluk'], 'Zıpla, basılı tut: süzül'], [['Sol tık'], 'Plazma topu'], [['R'], 'Göğüs lazeri'], [['B'], 'Yumruk: binaları yıkar'], [['Sağ tık'], 'Omuz füzeleri']],
    dragon: [[['Fare'], 'Yön'], [['W', 'S'], 'Uç, geri'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Hızlan; dalışta kanatlar kapanır'], [['Sol tık'], 'Alev'], [['R'], 'Ateş güllesi'], [['B'], 'Kükreme: çevreyi savurur'], MS],
    ufo: [[['W', 'A', 'S', 'D'], 'Her yöne uç'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Işınlan'], [['Sol tık'], 'Işın'], [['R'], 'Basılı tut: çekim ışını, araçları yutar'], [['B'], 'Nabız: çevredeki her şeyi susturur'], MS],
    archer: [[['W', 'A', 'S', 'D'], 'Yürü'], [['Fare'], 'Nişan ve bakış'], [['Sol tık'], 'Basılı tut: yayı ger, bırak: oku at'], [['R'], 'Avcı oklar: yedi ok ayrı ayrı hedeflere döner'], [['Sağ tık'], 'Ok yağmuru: gösterdiğin yere iner'], [['B'], 'Şimşek adımı: ileri atılır, önündekini çarpar'], [['Shift'], 'Işık pateni: hızlanır, suyun üstünde de gider'], [['Boşluk'], 'Zıpla, havada bir daha, basılı tut: kanatlarla süzül']],
    agoren: [[['W', 'A', 'S', 'D'], 'Koş, sallanırken yön ver'], [['Fare'], 'Bakış ve nişan'], [['Boşluk'], 'Zıpla; havada basılı tut: iple sallan, bırak: ileri fırla'], [['Shift'], 'Yerde hızlı koş; havada nişandaki binaya çekil, bina yoksa ileri atıl'], [['X'], 'Dalış; duvarda bırak'], [['Sol tık'], 'Işık iğneleri'], [['R'], 'Mekik: hedeften hedefe seker, hepsini iple düğümler'], [['Sağ tık'], 'Ağ: düşmanı sarar, uçan düşer, yerdeki ateş edemez'], [['B'], 'Sapan: aracı iple tut, basılı tutup çevir, bırak: fırlat'], [['C'], 'Kahramanın gözünden, sonra yakın kamera']],
    safak: [[['W', 'A', 'S', 'D'], 'Baktığın yere uç; yerde yürü, koş'], [['Boşluk', 'X'], 'Yüksel; alçal ve kon'], [['Shift'], 'Atıl: ses duvarını aşar, önündeki binanın içinden geçer'], [['H', 'Ş'], 'Yüz değiştir: ŞAFAK, ZİFİR'], [['Sol tık'], 'Şafak: ışın · Zifir: cam kıymıkları'], [['R'], 'Şafak: basılı tut, güneşi büyüt, bırak: fırlat · Zifir: kara delik'], [['Sağ tık'], 'Şafak: halenin mızrakları · Zifir: gölge adımı, nişandaki düşmanın arkasına'], [['B'], 'Şafak: doğuş, yıkılan binaları yeniden kurar · Zifir: tutulma, düşmanların gücünü çeker'], [['C'], 'Kahramanın gözünden, sonra yakın kamera']],
    heli: [[['Fare'], 'Yön ve nişan: burun topu imleci izler'], [['W', 'S'], 'İleri, geri: aşağı bakarsan dalar'], [['A', 'D'], 'Yana kay'], [['Boşluk', 'X'], 'Yüksel, alçal'], [['Shift'], 'Hızlan'], GUN, RK, MS, [['B'], 'Mıknatıslı halat: araca değince kaldırır, yeniden basınca bırakır'], [['C'], 'Kokpit, sonra yakın kamera']]
  };
  const ALL = [[['1', '…', '0', '-', 'Ğ', 'Ş'], 'Makine değiştir (her an, havada bile)'], [['Tab'], 'Harita: etkinlik başlat, istediğin yere git'], [['O'], 'Fotoğraf modu'], [['J'], 'Keşif defteri'], [['U'], 'Modifiye: gövde, boya, kaplama, jant, ışık'], [['V'], 'Sonraki makine'], [['C'], 'Kamera: dış, iç, yakın'], [['T'], 'Saati değiştir'], [['N'], 'Havayı değiştir'], [['H'], 'Korna; polisken siren, Şafak’ta yüz değiştirme'], [['L'], 'Farlar'], [['G'], 'Üsse dön, otomatik iniş'], [['P', 'Esc'], 'Duraklat'], [['Y'], 'Müziği değiştir'], [['M'], 'Ses']];
  const TIPS = {
    jet: ['İnmek için piste hizalan ve alçal: iniş takımı kendiliğinden açılır. Vazgeçmek için Shift.', '70 metrenin altında, şehrin içinde uçarken her vuruş ×1,5 puan getirir.'],
    car: ['U ile arabayı modifiye et: dört gövde, on beş kaplama, jant, kanat, neon ve egzoz alevi. Kendi resmini de kaplayabilirsin.', 'Gövdelerin huyu serbest dolaşmada farklıdır: ralli toprakta tutunur, arazi yol dışında yavaşlamaz.', 'Suya sürersen araba hücumbota dönüşür, rıhtıma çıkınca yeniden araba olur.', 'ABS açıkken frene sonuna kadar basıp direksiyonu kırabilirsin. Fren gücü, pedal hassasiyeti ve ABS Ayarlar’da.', 'Direksiyonla oynarken araba durunca freni bırakıp yeniden basarsan geri gider.', 'Drift modunda kırıp gazda kal: açıyı bozmadan kaydıkça puan çarpanı büyür, çarparsan zincir kopar.', 'Uzun uçuş ve trafikteki arabaları patlatmak da puan kazandırır.', 'Peşine takipçi ya da polis düşerse köşeyi dönüp görüşlerinden çık ya da kimse görmezken başka bir makineye dönüş.', 'Polis arabanı durdurup çevirirse karakola gidersin. Takibi ve hasarı duraklatma kartından açıp kapatabilirsin.', 'Polis olarak oynarken kaçağa çarpmak da motorunu yorar. Araç durunca yanında bekle, teslim alırsın.'],
    tank: ['Park etmiş arabaların üstünden geçebilirsin.', 'Çelik Dev’in göğsündeki fırın açıkken vuruşlar iki kat hasar verir.'],
    flak: ['Dron sürüsüne karşı en etkili makine: patlayan mermiler tek tek nişan istemez.'],
    boat: ['Hücumbotları torpidoyla tek atışta batırabilirsin.'], sub: ['Su altındayken düşman ateşi sana ulaşamaz.'],
    mech: ['Yüksekten yere inersen darbe çevredeki araçları ve hedefleri savurur.'], dragon: ['Alevin ısısı biter: kısa püskürt, soğumasını bekle.'],
    ufo: ['Çekim ışınıyla havaya kaldırdığın arabaları hedeflerin üstüne bırakabilirsin.'],
    archer: ['Tam gerilen ok, yok ettiği hedefi delip arkasındakine gider; saplandığı yerden üç hedefe şimşek sıçrar.', 'Yayı gerdikçe görüntü yaklaşır: uzaktaki hedefi öyle vur.'],
    agoren: ['İpi, dibi geçip yükselirken bırakırsan en uzağa fırlarsın. Hızlıysan takla da atar, puan kazanırsın.', 'Yüksek binaya koşarak çarp: duvarda koşmaya başlar. Durursan ipe asılır, ışığın hızlı dolar.', 'Yakında tutunacak bina yoksa ip havada bir ışık düğümü örer; bu, ışık harcar.', 'Yüksekten X’le dalıp yere inersen darbe çevredekileri savurur.', 'Suyun üstünde ayağının altına ağ örülür: denizde de koşabilirsin.'],
    safak: ['Vurdukça denge dolar. Dolunca yüz değiştir: geçiş patlamaya dönüşür, dokuz saniye güçlü kalırsın.', 'Şafak zamanla iyileşir ve daha dayanıklıdır; Zifir daha sert vurur.', 'Doğuş, çevrende yıkılmış binaları aşağıdan yukarı yeniden kurar.', 'Shift’le bir binaya dal: öteki yüzünden çıkarsın.', 'Kara deliği arabaların ortasına aç: çektiğini yutar, sonunda çöküp patlar.'],
    heli: ['Halattaki aracı yüksekten bırakırsan düştüğü yerde patlar.', 'Bir düşman aracını kaldırıp üsse indirirsen ele geçirilir ve fazladan puan kazanırsın.']
  };
  let tab = 0;
  const kb = (a) => a.map(k => (k === '…' ? '<span>…</span>' : '<kbd>' + k + '</kbd>')).join('');
  function keysHtml(l) { return l.map(r => '<dt>' + kb(r[0]) + '</dt><dd>' + r[1] + '</dd>').join(''); }
  function controls(i) {
    if (i !== undefined) tab = i; let h = '';
    Forms.LIST.forEach((f, k) => { h += '<button type="button" class="tab' + (k === tab ? ' sel' : '') + '" id="ct-' + k + '" data-i="' + k + '" aria-pressed="' + (k === tab) + '"><svg viewBox="0 0 48 20" data-pic="' + k + '" aria-hidden="true"><path fill-rule="evenodd" d="' + Garage.ICON[f.id] + '"/></svg><span>' + f.name + '</span></button>'; });
    $('ctlTabs').innerHTML = h; Vitrin.fill($('ctlTabs')); const id = Forms.LIST[tab].id; $('ctlKeys').innerHTML = keysHtml(KEYS[id]); ALL[0][0][4] = Forms.keyOf(11); ALL[0][0][5] = Forms.keyOf(12); KEYS.safak[3][0][1] = Forms.keyOf(12); $('ctlTips').innerHTML = TIPS[id].map(t => '<li>' + t + '</li>').join(''); $('ctlAll').innerHTML = keysHtml(ALL);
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
  /* Telefonun titreşimi: [ayar, ad, açıklama] */
  const TL = [['gain', 'Genel güç', 'Bütün titreşimlerin ortak çarpanı'], ['brake', 'Fren ve ABS', 'Sert frende tekerlek kilitlenmeye yaklaşınca pedal gibi titrer'], ['kick', 'Çarpma ve patlama', 'Kaza, sert iniş, yakındaki patlama'], ['gun', 'Silah tepmesi', 'Top, roket, makineli'], ['road', 'Yol ve kayma', 'Toprak, kaldırım, palet, kayan lastik'], ['tap', 'Düğmelere basınca tık', 'Ekrandaki düğmeler ve menüler']];
  function tlSets() { const n = Titre.presetName(); for (const b of $('tlSets').children) { const on = b.dataset.s === n; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } }
  function tlShow() {
    const c = Titre.conf(), on = Titre.can && c.on; for (const r of TL) { const e = $('tl-' + r[0]); e.disabled = !on; if (e.type === 'checkbox') e.checked = c[r[0]]; else { e.value = String(c[r[0]]); $('tlv-' + r[0]).textContent = '%' + c[r[0]]; } } tlSets(); $('tl-on').checked = on; $('tl-on').disabled = !Titre.can;
    $('tlName').textContent = !Titre.can ? 'Bu tarayıcıda titreşim yok' : on ? 'Titreşim açık' : 'Titreşim kapalı'; $('tlName').classList.toggle('on', on); $('tlPic').classList.toggle('on', on);
    $('tlWhy').textContent = !Titre.can ? Titre.why() : on ? 'Hissetmiyorsan telefon sessizde ya da Rahatsız Etme açık olabilir.' : 'Fren, çarpma, silah ve yol hissi telefonun motorundan gelir.'; for (const id of ['tlTry', 'tlSets']) for (const t of $(id).children) t.disabled = !on;
  }
  function tlInit() {
    $('tlList').innerHTML = TL.map(r => { const l = Titre.LIM[r[0]]; return '<label class="opt ffo' + (l ? '' : ' ck') + '" for="tl-' + r[0] + '"><span>' + r[1] + '<small>' + r[2] + '</small></span><input id="tl-' + r[0] + '" data-k="' + r[0] + '" type="' + (l ? 'range" min="' + l[0] + '" max="' + l[1] + '" step="5' : 'checkbox') + '">' + (l ? '<output id="tlv-' + r[0] + '" for="tl-' + r[0] + '"></output>' : '') + '</label>'; }).join('');
    $('tlList').addEventListener('input', (e) => { const k = e.target.dataset.k; if (!k) return; Titre.set(k, e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value)); if (e.target.type !== 'checkbox') { $('tlv-' + k).textContent = '%' + Titre.conf()[k]; tlSets(); } });
    $('tlList').addEventListener('change', (e) => { const k = e.target.dataset.k; if (k) Titre.demo(k); });       // parmak kalkınca etkisi denenir
    $('tl-on').addEventListener('change', (e) => { Titre.set('on', e.target.checked); tlShow(); if (e.target.checked) Titre.demo('gain'); });
    $('tlSets').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; Sfx.ui(); Titre.preset(b.dataset.s); tlShow(); Titre.demo('gain'); });
    $('tlTry').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) Titre.demo(b.dataset.d); });
  }
  function mapShow() { const o = Save.opt; $('optWheel').value = String(Math.round(o.wheelGain * 10)); $('optRumble').checked = o.rumble !== false; gainText(); $('padWizard').hidden = true; $('btnWizard').hidden = false; binds(); }
  function show(t) { page = t; if (Ffb.testing) Ffb.relax(); if (t !== 'map') { Pads.cancel(); waiting = ''; } for (const b of $('padTabs').children) { const on = b.dataset.t === t; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } $('padFfb').hidden = t !== 'ffb'; $('padTel').hidden = t !== 'tel'; $('padMap').hidden = t !== 'map'; $('btnPadReset').hidden = false; if (t === 'ffb') ffShow(); else if (t === 'tel') tlShow(); else mapShow(); }
  function pads() { open = true; lastName = null; waiting = ''; const t = phone(); $('pt-tel').hidden = !t; $('pt-ffb').hidden = t; $('padTitle').textContent = t ? 'TİTREŞİM VE KOL' : 'DİREKSİYON VE KOL'; show(Pads.S.on && Pads.S.kind !== 'wheel' && !Ffb.on ? 'map' : t ? 'tel' : 'ffb'); }
  /* Telefon ve tablette direksiyon motorunun yerini titreşim motoru alır */
  const phone = () => (Titre.tel || Input.touch) && !Ffb.on && !(Pads.S.on && Pads.S.kind === 'wheel');
  let nam = null;
  function names() { const t = phone(); if (t === nam) return; nam = t; for (const id of ['btnPads', 'btnPausePads']) $(id).textContent = t ? 'Titreşim' : 'Direksiyon'; $('optFfT').textContent = t ? 'Titreşim (geri tepme)' : 'Direksiyon ve geri tepme (FFB)'; $('optFfS').textContent = t ? 'Fren, çarpma, silah ve yol hissi telefonun motorundan gelir' : 'Kuvvet, silah tepmesi, titreşim, merkezleme, dönüş açısı'; }
  let wasOn = false, told = false, driveT = 0;
  function tick(dt) {
    hintT -= dt; if (hintT <= 0) {
      hintT = 0.5; names(); const w = Pads.S.on && Pads.S.kind === 'wheel' && Ffb.fits(Pads.S.id), miss = Ffb.can() && !Ffb.on; $('btnFfHint').hidden = !(miss && (Save.opt.ffb || w));
      /* direksiyonla sürülüyor ama motoru bağlı değil: oturumda bir kez söyle */
      if (miss && w && !told && Game.state === 'play' && Input.dev === 'wheel') { driveT += 0.5; if (driveT > 4) { told = true; Hud.banner('GERİ TEPME KAPALI', 'Duraklat, sonra “Direksiyon”', 'info'); } }
    }
    if (!open) return; if ($('panelPads').hidden) { open = false; Pads.cancel(); if (Ffb.testing) Ffb.relax(); return; }
    const S = Pads.S;
    if (page === 'tel') { $('tlPic').classList.toggle('buzz', Titre.busy); return; }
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
    ffInit(); tlInit(); names();
    $('ctlTabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { Sfx.ui(); controls(Number(b.dataset.i)); UI.focusOn('ct-' + b.dataset.i); } });
    $('btnWizard').addEventListener('click', () => { Sfx.ui(); wizard(); }); $('wizSkip').addEventListener('click', () => Pads.skip()); $('wizCancel').addEventListener('click', () => { Pads.cancel(); $('padWizard').hidden = true; $('btnWizard').hidden = false; UI.focusOn('btnWizard'); });
    $('btnPadReset').addEventListener('click', () => { Sfx.ui(); if (page === 'ffb') { Ffb.reset(); ffShow(); return; } if (page === 'tel') { Titre.reset(); tlShow(); Titre.demo('gain'); return; } Pads.resetProfile(); Save.opt.wheelGain = 2.2; Save.saveOpt(); setTimeout(() => { lastName = null; mapShow(); }, 60); });
    $('padBinds').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; Sfx.ui(); waiting = b.dataset.a; binds(); UI.focusOn('bd-' + waiting); Pads.bind(waiting, () => { const a = waiting; waiting = ''; binds(); UI.focusOn('bd-' + a); Sfx.buy(); }); });
    $('optWheel').addEventListener('input', (e) => { Save.opt.wheelGain = clamp(Number(e.target.value) / 10, 1, 5); Save.saveOpt(); gainText(); });
    $('optRumble').addEventListener('change', (e) => { Save.opt.rumble = e.target.checked; Save.saveOpt(); if (e.target.checked) Pads.rumble(1, 0.6, 220); });
  }
  return { init, controls, pads, tick, connect, KEYS };
})();
