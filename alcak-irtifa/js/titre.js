'use strict';
/* Telefonun titreşim motoru: direksiyondaki geri tepmenin telefondaki karşılığı.
   Tarayıcı motora yalnızca "şu kadar milisaniye çalış" diyebilir, güç veremez. Güç bu yüzden vuruşun uzunluğuyla, doku ise vuruşların sıklığıyla anlatılır:
   10 ms tık, 40 ms darbe, sık ve kısa vuruşlar hırıltı.
     · sürekli dokular (ABS, silah serisi, kayma, yol) 180 milisaniyelik diziler halinde yollanır, en güçlüsü çalar
     · tek seferlikler (çarpma, patlama, iniş, top atışı) araya girer; süren darbeyi yalnızca daha güçlüsü keser
   iPhone ve iPad tarayıcıları ile Firefox titreşime izin vermez; başka bir sitenin çerçevesi içinde de çalışmaz. */

const Titre = (() => {
  const DEF = { on: true, gain: 100, brake: 100, kick: 100, gun: 90, road: 80, tap: true };
  const LIM = { gain: [20, 160], brake: [0, 150], kick: [0, 150], gun: [0, 150], road: [0, 150] };
  const SETS = { hafif: { gain: 60, brake: 90, kick: 80, gun: 60, road: 40 }, dengeli: { gain: 100, brake: 100, kick: 100, gun: 90, road: 80 }, guclu: { gain: 145, brake: 120, kick: 125, gun: 115, road: 110 } };
  const api = typeof navigator.vibrate === 'function', gecko = /firefox|fxios/i.test(navigator.userAgent), ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  let framed = false; try { framed = window.top !== window && !window.top.location.href; } catch (e) { framed = true; }
  const can = api && !gecko && !framed, tel = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
  function clean(o) { const r = Object.assign({}, DEF); if (o && typeof o === 'object') { for (const k in LIM) if (typeof o[k] === 'number' && isFinite(o[k])) r[k] = Math.round(clamp(o[k], LIM[k][0], LIM[k][1])); r.on = o.on !== false; r.tap = o.tap !== false; } return r; }
  const conf = () => Save.opt.tel || (Save.opt.tel = clean(null));
  function set(k, v) { conf()[k] = LIM[k] ? Math.round(clamp(v, LIM[k][0], LIM[k][1])) : !!v; Save.saveOpt(); if (k === 'on' && !v) stop(); }
  function preset(n) { Object.assign(conf(), SETS[n]); Save.saveOpt(); }
  function presetName() { const c = conf(); for (const n in SETS) if (Object.keys(SETS[n]).every(k => SETS[n][k] === c[k])) return n; return ''; }
  function reset() { Save.opt.tel = clean(null); Save.saveOpt(); }
  /* Neden çalışmıyor: ayar sayfasında yazılır */
  const why = () => (framed ? 'Oyun başka bir sayfanın içinde açılmış. Titreşim için oyunu kendi adresinden aç.' : ios ? 'iPhone ve iPad’de tarayıcılar titreşim motorunu kullanamıyor. Android telefonda Chrome, Edge, Opera ya da Samsung İnternet ile çalışır.' : gecko ? 'Firefox titreşimi kapattı. Oyunu Chrome, Edge, Opera ya da Samsung İnternet ile aç.' : 'Bu tarayıcı titreşim motorunu kullandırmıyor.');

  /* hard: süren darbenin biteceği an, hk: gücü; ch: çalan doku, end: dizisinin biteceği an, pe: ilk vuruşunun biteceği an */
  let hard = 0, hk = 0, ch = '', end = 0, pe = 0, cw = 0, shot = 0, joltT = 0, tapT = 0, was = 0;
  const L = { on: false, abs: 0, slip: 0, road: 0, per: 90, lim: 0, at: -1e9, gun: 0, gt: -1e9, gp: 70 };
  const live = () => can && conf().on && Input.dev === 'touch' && !document.hidden, amt = (k) => { const c = conf(); return c.gain / 100 * c[k] / 100; };
  function send(p) { try { navigator.vibrate(p); } catch (e) { /* izin yoksa sessiz kalır */ } }
  const sum = (p) => p.reduce((a, b) => a + b, 0);

  /* Tek seferlik darbe: [çalış, dur, çalış…]; süreler kaydırıcıyla uzar */
  function knock(p, k, w) {
    if (!live()) return; const g = amt(w), now = performance.now(); if (g < 0.05 || (now < hard && k <= hk + 0.12)) return;
    const q = p.map((v, i) => (i % 2 ? v : Math.round(clamp(v * (0.35 + 0.65 * g), 6, 260)))), T = sum(q); send(q); hard = now + T + 22; hk = k; ch = ''; end = now + T;
  }
  function hit(k) { k = clamp(k, 0, 1.3); if (k < 0.08) return; const m = 20 + 88 * k; knock(k > 0.75 ? [m, 34, 26, 44, 14] : [m], k, 'kick'); }
  function land(k) { k = clamp(k, 0, 1.2); knock(k > 0.4 ? [18 + 62 * k, 30, 13] : [9 + 26 * k], k * 0.9, 'kick'); }
  /* Ekrandaki sarsıntılar: yakın patlama, isabet */
  function jolt(k) { const now = performance.now(); if (k < 0.22 || now - joltT < 130) return; joltT = now; k = clamp(k, 0, 1.4); knock(k > 0.6 ? [26 + 46 * k, 30, 22 + 18 * k, 42, 13] : [10 + 52 * k], k * 0.8, 'kick'); }
  /* Oyun koluna giden titreşimlerin telefondaki karşılığı; sürekli olanlar (80 ms'den kısa) doku olarak zaten gelir */
  function rumble(strong, weak, ms) { if (ms < 80) return; const m = clamp(ms * (0.12 + 0.42 * strong + 0.1 * weak), 10, 170); knock(ms > 380 ? [m, 40, m * 0.7, 46, m * 0.4] : [m], Math.max(strong, weak * 0.7), 'kick'); }
  /* Silah: top ve roket tek darbe, seri ateş atışların arasına uyan bir dizi */
  function gun(k) {
    if (!live()) return; if (k >= 0.5) { knock([20 + 48 * k], 0.35 + k * 0.4, 'gun'); return; }
    const now = performance.now(), iv = clamp(now - shot, 12, 400); shot = now; if (iv < 300) L.gp = clamp(iv * Math.ceil(62 / iv), 62, 150); L.gun = 0.3 + k * 1.6; L.gt = now + Math.max(80, L.gp * 1.15); pump(now);
  }
  /* Biçim değişimi, düğme tıkı, pedalın kademeleri */
  function form() { knock([16, 38, 16, 38, 44], 0.7, 'kick'); }
  function tap(ms) { if (!live() || !conf().tap) return; const now = performance.now(); if (now < hard || now - tapT < 40 || (ch && now < end)) return; tapT = now; send(Math.round(clamp((ms || 9) * (0.5 + 0.5 * conf().gain / 100), 5, 30))); }
  function notch(v) { if (!live() || (ch && performance.now() < end)) return; const g = amt('brake'); if (g > 0.05) send(Math.round(clamp((7 + 9 * v) * (0.4 + 0.6 * g), 5, 34))); }

  /* Her karede makinenin gövdesinden ve lastiğinden gelenler (direksiyon motoruyla aynı kaynak) */
  function force(rpm, o) {
    const now = performance.now(); if (Input.override || !live()) { if (ch) relax(); return; }
    const v = (k) => (o && isFinite(o[k]) ? o[k] : 0); L.abs = v('abs'); L.slip = L.abs > 0.15 ? 0 : clamp((v('slip') - 0.12) / 0.75, 0, 1); L.road = clamp((v('road') - 0.24) / 0.7, 0, 1) * (o && o.tel !== undefined ? o.tel : 1); { const b = !!Player.boosting; if (b && !L.on) knock([26], 0.3, 'road'); L.on = b; } L.per = clamp(1000 / Math.max(5, v('rf') || 12), 52, 150); L.lim = rpm > 0.97 ? 0.3 : 0; L.at = now; pump(now);
  }
  /* Dokunun bir dizisi: w güç (0–1,5), ms toplam süre */
  function weave(n, w, ms) {
    const p = []; let t = 0; const c = clamp(w, 0, 2.2);
    while (t < ms) {
      const per = n === 'abs' ? 70 : n === 'gun' ? L.gp : n === 'slip' ? 44 + 30 * Math.random() : n === 'lim' ? 84 : L.per * (0.85 + 0.3 * Math.random());
      const on = n === 'abs' ? 11 + 17 * c : n === 'gun' ? 8 + 15 * c : n === 'slip' ? 6 + 12 * c * (0.7 + 0.6 * Math.random()) : 5 + 13 * c, a = Math.round(clamp(on, 5, per * 0.62)), b = Math.max(12, Math.round(per - a)); p.push(a, b); t += a + b;
    }
    return p;
  }
  function pump(now) {
    if (now < hard) return; const f = now - L.at < 140, R = amt('road'); let n = '', w = 0; const try1 = (k, v) => { if (v > 0.05 && v > w) { n = k; w = v; } };
    if (f) { try1('road', L.road * R); try1('slip', L.slip * R); try1('lim', Math.max(L.lim, L.on ? 0.26 : 0) * R); }      // lim: devir kesici ve art yakıcı mırıltısı
    if (now < L.gt) try1('gun', L.gun * amt('gun')); if (f && L.abs > 0.1) try1('abs', Math.max(L.abs, 0.35) * amt('brake') * 1.25);
    if (!n) { if (ch) relax(); return; }
    if (n === ch && Math.abs(w - cw) < 0.3 ? now < end - 13 : now < pe) return;                       // aynı doku bitmeye yakın yenilenir; değişen doku süren vuruşu bölmez
    const p = weave(n, w, 170); send(p); ch = n; cw = w; end = now + sum(p); pe = now + p[0]; was = now;
  }
  function relax() { L.at = L.gt = -1e9; if (!ch) return; ch = ''; if (performance.now() < end) send(0); end = 0; }
  function stop() { L.at = L.gt = -1e9; if (performance.now() < end) send(0); ch = ''; end = hard = 0; }

  /* Ayar sayfasındaki denemeler */
  function demo(k) {
    if (!can || !conf().on) return false; const g = (w) => amt(w); stop(); let p;
    if (k === 'brake' || k === 'abs') p = weave('abs', g('brake') * 1.25, 850); else if (k === 'gun') { L.gp = 84; p = weave('gun', 0.68 * g('gun'), 600); } else if (k === 'road') { L.per = 80; p = weave('road', 0.8 * g('road'), 420).concat(weave('slip', 0.9 * g('road'), 420)); }
    else { const s = 0.35 + 0.65 * g('kick'), m = k === 'boom' ? [80, 34, 48, 44, 30, 60, 14] : k === 'kick' ? [92, 34, 26, 44, 14] : [14, 90, 34, 90, 70]; p = m.map((v, i) => (i % 2 ? v : Math.round(clamp(v * (k === 'gain' ? 0.35 + 0.65 * g('kick') : s), 6, 260)))); }
    send(p); end = performance.now() + sum(p); hard = end; hk = 2; return true;
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }); window.addEventListener('pagehide', stop);
  return { DEF, LIM, SETS, can, tel, ios, why, clean, conf, set, preset, presetName, reset, hit, land, jolt, rumble, gun, form, tap, notch, force, relax, stop, demo, get busy() { return performance.now() < end; }, get voice() { return performance.now() < end ? ch || 'darbe' : ''; } };
})();
