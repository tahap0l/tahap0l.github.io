'use strict';
/* Direksiyonun motoru (geri tepme, kuvvet geri beslemesi): Logitech G25, G27, G29, Driving Force GT ve G923'ün PC kipi; klasik 7 baytlık komutlar, WebHID ile.
   Motor aynı anda dört kanal çalıştırır:
     1. sabit kuvvet: lastik, çarpma, silah ve titreşim; oyunun kare hızından bağımsız, saniyede 125 kez yenilenir
     2. sönümleyici (ağırlık), 3. yay (merkezleme), 4. uçlardaki sert yay (tam kırma): bunları direksiyonun kendi işlemcisi yürütür, bu yüzden takılmaz
   Kuvvetlerde + yön sağa iter. */

const Ffb = (() => {
  /* Ayarlar: yüzde; range derece */
  const DEF = { gain: 75, kick: 80, gun: 70, align: 100, center: 40, damp: 30, road: 55, slip: 50, engine: 15, min: 10, range: 900, lock: true, inv: false };
  const LIM = { gain: [0, 130], kick: [0, 150], gun: [0, 150], align: [0, 150], center: [0, 100], damp: [0, 100], road: [0, 150], slip: [0, 100], engine: [0, 100], min: [0, 30], range: [180, 900] };
  const SETS = {
    hafif: { gain: 45, kick: 50, gun: 40, align: 80, center: 45, damp: 20, road: 30, slip: 35, engine: 0, min: 12 },
    dengeli: { gain: 75, kick: 80, gun: 70, align: 100, center: 40, damp: 30, road: 55, slip: 50, engine: 15, min: 10 },
    gercekci: { gain: 95, kick: 95, gun: 50, align: 125, center: 15, damp: 35, road: 65, slip: 90, engine: 8, min: 10 },
    sert: { gain: 125, kick: 135, gun: 130, align: 115, center: 45, damp: 45, road: 95, slip: 60, engine: 30, min: 8 }
  };
  const IDS = [0xc24f, 0xc29b, 0xc299, 0xc294, 0xc29a, 0xc266];
  const can = () => { if (!navigator.hid || !navigator.hid.requestDevice) return false; const f = document.featurePolicy; try { return !(f && f.allowsFeature && !f.allowsFeature('hid')); } catch (e) { return true; } };

  /* Oyun kumandası olarak görünen aygıtın motoru bu komutları tanıyor mu */
  const fits = (id) => /046d/i.test(id) && IDS.some(p => id.toLowerCase().includes(p.toString(16)));
  function clean(o) { const r = Object.assign({}, DEF); if (o && typeof o === 'object') { for (const k in LIM) if (typeof o[k] === 'number' && isFinite(o[k])) r[k] = Math.round(clamp(o[k], LIM[k][0], LIM[k][1])); r.lock = o.lock !== false; r.inv = !!o.inv; } return r; }
  function conf() { return Save.opt.ff || (Save.opt.ff = clean(null)); }
  function set(k, v) { conf()[k] = LIM[k] ? Math.round(clamp(v, LIM[k][0], LIM[k][1])) : !!v; Save.saveOpt(); }
  function preset(n) { Object.assign(conf(), SETS[n]); Save.saveOpt(); }
  function turn() { const g = conf().range; cmd([0xf8, 0x81, g & 255, g >> 8]); }                          // dönüş açısını direksiyona bildirir
  function reset() { Save.opt.ff = clean(null); Save.saveOpt(); turn(); }
  /* Kaydırıcılar hazır ayarlardan birine denk geliyorsa adı */
  function presetName() { const c = conf(); for (const n in SETS) if (Object.keys(SETS[n]).every(k => SETS[n][k] === c[k])) return n; return ''; }

  /* ---------------- aygıt ---------------- */
  let dev = null, rep = null, why = '', fails = 0, busy = 0, want = 128, sent = 128; const q = [], HW = { damp: '', spring: '', lock: '' };
  /* Direksiyon bilgisayara birden çok arayüz açar; motor yalnızca oyun kumandası olanı (genel masaüstü sayfası) dinler */
  function output(d) {
    let any = null;
    for (const c of d.collections || []) { if (c.usagePage !== 1) continue; for (const r of c.outputReports || []) { let bits = 0; for (const i of r.items || []) bits += (i.reportSize || 0) * (i.reportCount || 0); if (bits >= 56 || !bits) return { id: r.reportId || 0, n: Math.max(7, bits >> 3) }; } any = any || { id: 0, n: 7 }; }
    return any;
  }
  const raw = (a) => { const b = new Uint8Array(rep.n); b.set(a); return dev.sendReport(rep.id, b); };
  function cmd(a) { if (!dev) return; if (q.length < 24) q.push(a); pump(); }
  /* Komutlar sırayla gider; sabit kuvvette yalnızca en son değer önemlidir, birikmez */
  async function pump() {
    if (busy || !dev) return; const me = busy = performance.now();
    while (dev && busy === me && (q.length || want !== sent)) {
      try { if (q.length) await raw(q.shift()); else { const x = want; sent = x; await raw(x === 128 ? [0x13] : [0x11, 0x08, x, 0x80]); } fails = 0; }
      catch (e) { if (++fails > 12) { dev = null; why = 'Direksiyonla bağlantı koptu. Kabloyu çıkarıp tak, sonra yeniden bağla.'; } break; }
    }
    if (busy === me) busy = 0;
  }
  /* Yeni kanal ayarı yalnızca değişince yollanır */
  function slot(n, on, off) { const s = on ? on.join() : ''; if (HW[n] === s) return; HW[n] = s; cmd(on || off); }
  async function open(list) {
    why = ''; let d = null, r = null; for (const x of list || []) { if (x.vendorId !== 0x046d) continue; const k = output(x); if (k) { d = x; r = k; break; } }
    if (!d) { why = list && list.length ? 'Seçilen aygıtta motor bulunamadı. Listeden direksiyonun kendisini seç.' : 'Aygıt seçilmedi. Direksiyonu takıp yeniden dene.'; return false; }
    try { if (!d.opened) await d.open(); } catch (e) { why = 'Direksiyon açılamadı: başka bir program kullanıyor olabilir. G HUB’ı ya da açık oyunu kapatıp yeniden dene.'; return false; }
    dev = d; rep = r; q.length = 0; busy = 0; want = sent = 128; HW.damp = HW.spring = HW.lock = ''; fails = 0; amp = 0; idle = true; led = 0;
    /* fabrika merkezleme yayını kapat, dönüş açısını ayarla, bütün kuvvetleri durdur */
    try { const g = conf().range; await raw([0xf5]); await raw([0xf8, 0x81, g & 255, g >> 8]); await raw([0xf3]); } catch (e) { dev = null; why = 'Direksiyon komut kabul etmedi. Kabloyu çıkarıp tak, sonra yeniden dene.'; return false; }
    if (!timer) { lastT = performance.now(); timer = setInterval(tick, 8); } return true;
  }
  async function ask() {
    if (!can()) return false; let l = null;
    try { l = await navigator.hid.requestDevice({ filters: IDS.map(p => ({ vendorId: 0x046d, productId: p })) }); } catch (e) { if (e && e.name === 'SecurityError') { why = 'Bu pencerede direksiyon bağlantısına izin yok. Oyunu Chrome ya da Edge’de kendi adresinden aç.'; return false; } l = null; }
    return open(l);
  }
  /* Daha önce izin verilmişse sessizce bağlanır */
  async function auto() { if (!can() || !Save.opt.ffb || dev) return; try { const l = (await navigator.hid.getDevices()).filter(d => IDS.includes(d.productId)); if (l.length) await open(l); } catch (e) { /* izin yoksa kapalı kalır */ } }
  if (can() && navigator.hid.addEventListener) { navigator.hid.addEventListener('disconnect', (e) => { if (e.device === dev) { dev = null; why = 'Direksiyon çıkarıldı.'; } }); navigator.hid.addEventListener('connect', () => setTimeout(auto, 600)); }

  /* ---------------- kuvvetlerin karışımı ---------------- */
  const T = { f: 0, k: 0, th: 0, g: 0, gd: 0, v: 0, road: 0, rf: 20, slip: 0, sf: 27, eng: 0, ef: 24, spring: 0, damp: 0, at: -1e9 }, D = { kind: '', t: 0, len: 0, n: 0 }, P = [];
  let timer = 0, lastT = 0, base = 0, amp = 0, aR = 0, aS = 0, aE = 0, pR = 0, pS = 0, pE = 0, level = 0, clip = 0, hwT = 0, bTh = 0, thP = 0, om = 0, side = 1, led = 0, idle = true, joltT = 0;
  const V = (o, k, d) => (o && o[k] !== undefined ? o[k] : d);
  /* Her karede: f lastikten ya da gövdeden gelen kuvvet (−1..1), rpmK devir; o: yol, kayma, motor titreşimi, yay ve ağırlık payları (0..1);
     a: f'nin yalnızca lastikten gelen payı, k: direksiyon bir radyan dönünce a'nın değişimi, v: hız payı (0..1).
     Direksiyon kullanılmıyorsa (klavye, fare) ya da aracı oyun sürüyorsa kuvvet verilmez: boştaki direksiyon kendi kendine dönmez */
  function force(f, rpmK, o) {
    if (Input.dev === 'touch') { Titre.force(rpmK, o); return; } if (!dev) return; const now = performance.now(); if (Input.override || !document.hasFocus() || (Input.dev !== 'wheel' && now - Pads.S.at > 4000)) return;
    T.f = isFinite(f) ? clamp(f, -1.4, 1.4) : 0; T.k = clamp(V(o, 'k', 0) || 0, -4, 0); T.th = Pads.S.turn * conf().range / 2 * DEG; T.v = V(o, 'v', 0);
    { const g = T.k ? V(o, 'a', 0) - T.k * T.th : 0, h = (now - T.at) / 1000; T.gd = T.k && h < 0.15 ? damp(T.gd, clamp((g - T.g) / Math.max(h, 0.004), -5, 5), 45, h) : 0; T.g = g; }      // arabanın savrulmasından gelen payın değişim hızı
    T.road = V(o, 'road', 0); T.rf = V(o, 'rf', 20); T.slip = V(o, 'slip', 0); T.sf = V(o, 'sf', 27); T.eng = V(o, 'eng', 0.3); T.ef = 17 + clamp(rpmK, 0, 1.1) * 21; T.spring = V(o, 'spring', 0.8); T.damp = V(o, 'damp', 0.6); T.at = now;
    const n = rpmK > 0.94 ? 31 : rpmK > 0.86 ? 15 : rpmK > 0.77 ? 7 : rpmK > 0.67 ? 3 : rpmK > 0.55 ? 1 : 0; if (n !== led) { led = n; cmd([0xf8, 0x12, n]); }
  }
  const live = () => performance.now() - T.at < 400;
  function add(k, f, d, w) { if (P.length > 7) P.shift(); P.push({ k, f, d, w, t: 0 }); }
  function pulse(k, f, d, w) { if (!dev || !live()) return; if (Math.abs(k) >= 0.3) { joltT = performance.now(); for (let i = P.length - 1; i >= 0; i--) if (P[i].w === 'jolt' && P[i].t < 0.06) P.splice(i, 1); } add(k, f, d, w); }
  const flip = () => (side = -side);
  /* Çarpma: bir yana sert çekiş, ardından zayıf geri sekme. dir: + sağa iter, 0 sırayla */
  function hit(k, dir) { if (Input.dev === 'touch') Titre.hit(k); pulse(clamp(k, 0, 1.3) * (Math.abs(dir || 0) > 0.2 ? Math.sign(dir) : flip()), 7, 0.085, 'kick'); }
  function land(k) { if (Input.dev === 'touch') Titre.land(k); pulse(clamp(k, 0, 1.2) * flip(), 12, 0.07, 'kick'); }
  /* Silah: çok kısa, sırayla iki yana vuruş */
  function gun(k) { if (Input.dev === 'touch') Titre.gun(k); pulse(clamp(k, 0, 1.3) * flip(), 20, 0.032, 'gun'); }
  /* Ekrandaki her sarsıntı direksiyona da gelir; aynı anda yönlü bir çarpma varsa o geçerlidir */
  function jolt(k) { if (Input.dev === 'touch') Titre.jolt(k); if (!dev || k < 0.15 || performance.now() - joltT < 60) return; joltT = performance.now(); if (live()) add(clamp(k * 0.42, 0, 0.9) * flip(), 9, 0.08, 'jolt'); }

  /* Bırakılan direksiyon savruluyor mu: kısa aralıklarla yön değiştiren hızlı dönüşleri sayar. Savruluyorsa sönümü direksiyonun kendi yürüttüğü kanal artırır; oyun yavaşlasa da gecikmez */
  const G = { s: 0, pk: 0, t: 0, n: 0, o: 0 };
  function guard(now, dt) {
    const a = Math.abs(om), s = Math.sign(om); if (a > G.pk) G.pk = a;
    if (s !== G.s && a > 0.35) { const p = now - G.t; G.n = G.pk > 1.1 && p > 70 && p < 680 ? Math.min(5, G.n + 1) : 0; G.t = now; G.s = s; G.pk = a; } else if (now - G.t > 900) G.n = 0;
    G.o = damp(G.o, clamp((G.n - 0.6) / 1.4, 0, 1), G.n > 0 ? 14 : 0.9, dt);
  }

  function tick() {
    const now = performance.now(), dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; if (!dev || dt <= 0) return; if (busy && now - busy > 700) busy = 0;      // yanıt gelmeyen komut kuyruğu kilitlemesin
    const c = conf(), on = now - T.at < 260; let f = on ? T.f : 0, ro = on ? T.road : 0, sl = on ? T.slip : 0, en = on ? T.eng : 0, sp = on ? T.spring : 0, da = on ? T.damp : 0, rf = T.rf, sf = T.sf, ef = T.ef, al = c.align / 100;
    if (D.kind) {                                                                 // ayar penceresindeki deneme
      D.t += dt; const u = D.t / D.len, e = clamp(Math.min(D.t * 9, (D.len - D.t) * 9), 0, 1); ro = sl = en = sp = da = f = 0;
      if (D.kind === 'left' || D.kind === 'right') { f = 0.6 * e * (D.kind === 'left' ? -1 : 1); al = 1; }
      else if (D.kind === 'gain' || D.kind === 'align' || D.kind === 'min') { f = (D.kind === 'min' ? 0.03 : 0.5) * e * (u < 0.5 ? -1 : 1); if (D.kind !== 'align') al = 1; }
      else if (D.kind === 'road') { ro = e; rf = 17; } else if (D.kind === 'slip') { sl = e; sf = 27; } else if (D.kind === 'engine') { en = e; ef = 17 + 21 * u; } else if (D.kind === 'center') sp = 1; else if (D.kind === 'damp') da = 1;
      else if (D.kind === 'gun') while (D.n < 6 && D.t > D.n * 0.11) { D.n++; add(0.55 * flip(), 20, 0.032, 'gun'); }
      if (D.t >= D.len) D.kind = '';
    }
    /* Kuvvet son karedeki duruma göre hesaplandı; direksiyon ve araba o zamandan beri döndüyse farkı burada eklenir. Böylece gecikme olmaz; hızla artan sönümle bırakılan direksiyon sağa sola savrulmaz */
    const th = Pads.turnNow() * c.range / 2 * DEG; om = damp(om, clamp((th - thP) / dt, -30, 30), 90, dt); thP = th; guard(now, dt); if (on && T.k) f += clamp(T.gd * Math.min(0.06, (now - T.at) / 1000 + 0.009), -0.15, 0.15); base = damp(base, f, 110, dt); bTh = damp(bTh, on ? T.th : th, 110, dt);
    const lead = on && !D.kind ? clamp(T.k * (th - bTh), -0.4, 0.4) - clamp(om * 0.028 * (1 + 1.2 * T.v) * Math.min(3, -T.k), -0.28 - 0.14 * T.v, 0.28 + 0.14 * T.v) : 0;
    aR = damp(aR, ro, 18, dt); aS = damp(aS, sl, 22, dt); aE = damp(aE, en, 10, dt); amp = damp(amp, on || D.kind ? 1 : 0, D.kind ? 30 : on ? 5 : 16, dt);
    pR = (pR + dt * rf * TAU) % (TAU * 100); pS = (pS + dt * sf * TAU) % (TAU * 100); pE = (pE + dt * ef * TAU) % (TAU * 100);
    let y = ((base + lead) * al * (on && T.k ? 1 - 0.4 * G.o : 1) + aR * c.road / 100 * 0.34 * (Math.sin(pR) * 0.62 + Math.sin(pR * 0.61 + 1.3) * 0.38) + aS * c.slip / 100 * 0.3 * Math.sin(pS) + aE * c.engine / 100 * 0.16 * Math.sin(pE)) * amp;
    for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; p.t += dt; const s = Math.exp(-p.t / p.d); if (s < 0.02) { P.splice(i, 1); continue; } y += p.k * (p.w === 'gun' ? c.gun : c.kick) / 100 * 1.45 * Math.sin(TAU * p.f * p.t) * s; }
    y *= c.gain / 100; const a = Math.abs(y); clip = a > 0.98 ? 1 : Math.max(0, clip - dt * 1.6);
    if (a > 0.75) y = Math.sign(y) * (0.75 + 0.25 * Math.tanh((a - 0.75) / 0.25));                        // sınıra yumuşak yanaşır
    if (c.gain > 0) { const m = c.min / 100 * Math.min(1, Math.abs(y) / 0.05); y = Math.sign(y) * (m + (1 - m) * Math.abs(y)); }      // dişlinin boşluğunu aşan en küçük kuvvet
    level = y;
    if (amp < 0.02 && !P.length && !D.kind) { if (!idle) relax(); return; }
    idle = false; want = clamp(Math.round(128 - (c.inv ? -y : y) * 127), 0, 255); if (want !== sent) pump();
    /* direksiyonun kendi yürüttüğü kanallar: en çok saniyede on kez bakılır, yalnızca değişince yollanır */
    hwT -= dt; if (hwT > 0) return; hwT = 0.1;
    const g = Math.min(1, c.gain / 75), S = sp * c.center / 100 * g, A = Math.max(da * c.damp / 100, on && T.k ? Math.max(0.55 * T.v, G.o) : 0) * g, ks = Math.round(1 + S * 11), ka = Math.round(1 + A * 13), st = (v) => Math.round(v / 10) * 10;
    slot('damp', A > 0.02 ? [0x21, 0x0c, ka, 0, ka, 0, st(30 + A * 210)] : null, [0x23]);
    slot('spring', S > 0.02 ? [0x41, 0x0b, 0x80, 0x80, (ks << 4) | ks, 0, st(30 + S * 190)] : null, [0x43]);
    /* oyundaki tam kırmaya gelince direksiyon sertleşir */
    const x = Math.round(1024 * 1.04 / Save.opt.wheelGain), lk = on && c.lock && x < 990 && g > 0.05, d1 = 1024 - x, d2 = 1023 + x;
    slot('lock', lk ? [0x81, 0x0b, d1 >> 3, d2 >> 3, 0xff, ((d2 & 7) << 5) | ((d1 & 7) << 1), st((40 + 180 * g) * amp)] : null, [0x83]);
  }

  /* Bütün kuvvetleri hemen keser: duraklatma, menü, pencere değişimi */
  function relax() { Titre.relax(); T.at = -1e9; D.kind = ''; P.length = 0; base = amp = aR = aS = aE = level = clip = G.n = G.o = 0; HW.damp = HW.spring = HW.lock = ''; idle = true; if (!dev) return; q.length = 0; want = sent = 128; cmd([0xf3]); if (led) { led = 0; cmd([0xf8, 0x12, 0]); } }
  /* Direksiyonu bırakırken fabrika davranışına dön: kuvvet yok, tam açı, merkezleme yayı açık. Sayfa kapanırken yanıt beklenmez */
  const BYE = [[0xf3], [0xf8, 0x12, 0], [0xf8, 0x81, 900 & 255, 900 >> 8], [0x14]];
  function release() { if (!dev) return; relax(); q.length = 0; for (const a of BYE) { try { raw(a).catch(() => {}); } catch (e) { /* bağlantı kopmuş olabilir */ } } }
  function off() { const d = dev; release(); dev = null; why = ''; if (d) setTimeout(() => { if (dev !== d && d.opened) d.close().catch(() => {}); }, 200); }
  /* Ayar penceresinde bir kaydırıcı oynayınca o etki kısaca denenir */
  const LEN = { left: 0.8, right: 0.8, gain: 0.9, align: 0.9, min: 1, road: 1, slip: 0.9, engine: 1.2, center: 4, damp: 4, gun: 0.8, kick: 0.5 };
  function demo(k) {
    if (!dev || !LEN[k]) return false; const same = D.kind === k; if (k === 'kick' && !same) add(0.9 * flip(), 7, 0.085, 'kick');
    if (same && k !== 'left' && k !== 'right') { D.t = Math.min(D.t, D.len * 0.2); return true; } D.kind = k; D.t = 0; D.n = 0; D.len = LEN[k]; return true;
  }

  window.addEventListener('pagehide', release); window.addEventListener('pageshow', (e) => { if (e.persisted && dev) { cmd([0xf5]); turn(); } });
  window.addEventListener('blur', relax); document.addEventListener('visibilitychange', () => { if (document.hidden) relax(); });
  return { DEF, LIM, SETS, clean, conf, set, preset, presetName, reset, turn, fits, can, ask, auto, off, force, hit, land, gun, jolt, relax, demo, get on() { return !!dev; }, get name() { if (!dev) return ''; const m = /G2[579]|G923|DFGT|Driving Force GT/i.exec(dev.productName || ''); return 'Logitech ' + (m ? m[0] : 'direksiyon'); }, get why() { return why; }, get level() { return level; }, get sway() { return G.o; }, get clip() { return clip; }, get testing() { return D.kind; }, get range() { return dev ? conf().range : 900; } };
})();
