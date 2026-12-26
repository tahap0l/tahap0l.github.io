'use strict';
/* Kayıt: ilerleme (banka, yükseltmeler, sektörler) tarayıcıda saklanır.
   Claude sayfasında açıldığında kişiye özel bulut kaydı da kullanılır; hangisi daha ilerideyse o geçerli olur. */

const Save = (() => {
  /* İlk sürümün kaydı ayrı anahtarda durur: açık kalmış eski bir sekme kapanırken yeni ilerlemeyi ezemez */
  const KEY = 'alcak-irtifa.save.v2', OLD_KEY = 'alcak-irtifa.save.v1';
  const OPT_KEY = 'alcak-irtifa.opt.v1';
  const listeners = [];

  function fresh() {
    const up = {};
    for (const u of UPGRADES) up[u.id] = u.start;
    return {
      v: 1, gen: 0, bank: 0, lifetime: 0, up,
      sectors: SECTORS.map((s, i) => i === 0), sector: 0,
      best: SECTORS.map(() => 0), sorties: 0, kills: 0, ev: {}, yer: {}, cop: { n: 0, b: 0 }
    };
  }

  function num(x, d, lo, hi) { x = Number(x); if (!isFinite(x)) return d; return clamp(Math.floor(x), lo, hi); }

  function sanitize(o) {
    if (!o || typeof o !== 'object') return null;
    const f = fresh();
    f.gen = num(o.gen, 0, 0, 1e9);
    f.bank = num(o.bank, 0, 0, 1e12);
    f.lifetime = num(o.lifetime, 0, 0, 1e12);
    if (o.up && typeof o.up === 'object') for (const u of UPGRADES) f.up[u.id] = num(o.up[u.id], u.start, u.start, u.max);
    if (Array.isArray(o.sectors)) f.sectors = SECTORS.map((s, i) => i === 0 || !!o.sectors[i]);
    f.sector = num(o.sector, 0, 0, SECTORS.length - 1);
    if (!f.sectors[f.sector]) f.sector = 0;
    if (Array.isArray(o.best)) f.best = SECTORS.map((s, i) => num(o.best[i], 0, 0, 1e12));
    f.sorties = num(o.sorties, 0, 0, 1e9);
    f.kills = num(o.kills, 0, 0, 1e9);
    /* etkinlikler: m madalya (0-3), b en iyi derece, n katılım */
    if (o.ev && typeof o.ev === 'object') for (const k of Object.keys(o.ev).slice(0, 60)) { const e = o.ev[k]; if (/^[a-z]{2,12}$/.test(k) && e && typeof e === 'object') f.ev[k] = { m: num(e.m, 0, 0, 3), b: clamp(Math.round((Number(e.b) || 0) * 100) / 100, 0, 1e9), n: num(e.n, 0, 0, 1e9) }; }
    /* polis görevi: n yakalanan, b en uzun seri */
    if (o.cop && typeof o.cop === 'object') f.cop = { n: num(o.cop.n, 0, 0, 1e9), b: num(o.cop.b, 0, 0, 1e9) };
    /* keşif defteri: yer → bulunduğu gün (yyyyaagg) */
    if (o.yer && typeof o.yer === 'object') for (const k of Object.keys(o.yer).slice(0, 60)) { const g = num(o.yer[k], 0, 0, 21001231); if (/^[a-z]{2,12}$/.test(k) && g > 20200000) f.yer[k] = g; }
    return f;
  }

  /* İlerleme sıralaması: sıfırlama sayısı, toplam puan, yapılan alımlar */
  function spent(d) {
    let s = 0;
    for (const u of UPGRADES) s += d.up[u.id] || 0;
    for (const x of d.sectors) if (x) s++;
    return s;
  }
  function beats(a, b) {
    if (a.gen !== b.gen) return a.gen > b.gen;
    if (a.lifetime !== b.lifetime) return a.lifetime > b.lifetime;
    return spent(a) > spent(b);
  }

  let data = fresh(), net = null, lend = false;                       // net: çevrimiçi sortide herkes için aynı yükseltmeler
  const opt = { v: 2, quality: 'auto', invertY: false, mouse: true, expert: false, vol: 0.8, mute: false, seenHelp: false, seenForms: false, music: 0.5, radio: '', start: 0, paint: 0, hud3: true, blur: true, time: '', weather: '', rumble: true, ffb: false, ff: null, wheelGain: 2.2, pads: null, perf: null, crash: null, drift: false, net: null, look: null, brakeK: 1, brakeSens: 1.2, abs: true, free: false, cop: true, hurt: false, role: '', fs: true, tel: null };

  function load() {
    for (const k of [OLD_KEY, KEY]) { const o = stored(k); if (o && !beats(data, o)) data = o; }      // hangisi daha ilerideyse o
    try {
      const s = localStorage.getItem(OPT_KEY);
      if (s) {
        const o = JSON.parse(s);
        if (o && typeof o === 'object') {
          if (['auto', 'ultra', 'high', 'medium', 'low'].includes(o.quality)) opt.quality = o.quality;
          opt.invertY = !!o.invertY; opt.expert = !!o.expert; opt.mute = !!o.mute;
          /* 2. sürümde fareyle uçuş ana kumanda oldu: önceki kayıtlarda kapalı görünse de bir kez açılır, yeni ipuçları gösterilir */
          if (o.v >= 2) { opt.mouse = !!o.mouse; opt.seenHelp = !!o.seenHelp; }
          if (isFinite(o.vol)) opt.vol = clamp(Number(o.vol), 0, 1);
          const nr = (k, lo, hi) => { if (typeof o[k] === 'number' && isFinite(o[k])) opt[k] = clamp(o[k], lo, hi); };
          nr('music', 0, 1); nr('wheelGain', 1, 5); nr('paint', 0, 7); nr('brakeK', 0.5, 1.5); nr('brakeSens', 0.5, 2); opt.abs = o.abs !== false; opt.free = o.free === true; opt.cop = o.cop !== false; opt.hurt = o.hurt === true; opt.role = o.role === 'polis' ? 'polis' : ''; opt.fs = o.fs !== false; opt.paint = Math.floor(opt.paint); if (['gecis', 'gece', 'ada', 'dev', 'safak', 'off'].includes(o.radio)) opt.radio = o.radio;
          if (typeof SKY[o.time] === 'object') opt.time = o.time; if (['clear', 'cloud', 'rain', 'storm', 'fog'].includes(o.weather)) opt.weather = o.weather; nr('start', 0, 10); opt.start = Math.floor(opt.start);
          opt.rumble = o.rumble !== false; opt.hud3 = o.hud3 !== false; opt.blur = o.blur !== false; opt.drift = o.drift === true; opt.ffb = !!o.ffb; opt.seenForms = !!o.seenForms;
          opt.tel = Titre.clean(o.tel); opt.ff = Ffb.clean(o.ff || (typeof o.ffbGain === 'number' ? { gain: o.ffbGain * 75 } : null));      // eski tek kaydırıcılı güç ayarı yeni düzene taşınır
          { const p = o.perf; if (p && typeof p === 'object' && (p.v === 3 || p.v === 4) && ['ultra', 'high', 'medium', 'low'].includes(p.t) && p.p > 0 && p.s > 0) opt.perf = { v: p.v, g: String(p.g).slice(0, 200), p: Number(p.p), t: p.t, s: clamp(Number(p.s), 0.4, 1), e: clamp(Math.round(Number(p.e) || 0), 0, 3) }; }      // son kalite ölçümü: sonraki açılış buradan başlar
          { const c = o.crash; if (c && typeof c === 'object' && c.l >= 0) opt.crash = { g: String(c.g).slice(0, 200), l: clamp(Math.floor(c.l), 0, 3) }; }      // açılışta ekran kartını çökerten kademe: bir altından başlanır
          { const n = o.net; if (n && typeof n === 'object' && Array.isArray(n.n) && n.n.length === 3 && n.n.every(v => v >= 0 && v < 100)) opt.net = { c: clamp(Math.floor(n.c) || 0, 0, 7), n: n.n.map(v => Math.floor(v)) }; }      // çevrimiçi ad ve renk
          if (o.pads && typeof o.pads === 'object' && !Array.isArray(o.pads)) opt.pads = o.pads; opt.look = Look.clean(o.look, opt.paint);
        }
      }
    } catch (e) { /* varsayılan ayarlar */ }
  }
  function stored(k) { try { return sanitize(JSON.parse(localStorage.getItem(k))); } catch (e) { return null; } }      // kayıt yok, bozuk ya da depolama kapalı
  function storeLocal() {
    const o = stored(KEY);
    if (o && beats(o, data)) { data = o; notify(); return; }      // oyun başka bir sekmede daha çok ilerlemiş: onu ezme, al
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* depolama kapalı olabilir */ }
  }
  function saveOpt() { try { localStorage.setItem(OPT_KEY, JSON.stringify(opt)); } catch (e) { /* yok say */ } }
  function notify() { for (const f of listeners) { try { f(); } catch (e) { console.error(e); } } }

  /* Dışarıdan gelen kayıt (bulut ya da sayfa yenilemesi) daha ilerideyse onu al */
  function adopt(raw) {
    const o = sanitize(raw);
    if (o && beats(o, data)) { data = o; storeLocal(); notify(); return true; }
    return false;
  }

  /* ---- Bulut kaydı (yalnızca Claude sayfasında, kişiye özel belge) ---- */
  let cloudRef = null, cloudOk = false, cloudBusy = false, cloudDirty = false, cloudLast = 0, cloudTimer = 0;
  const CLOUD_GAP = 12000;

  async function initCloud(tries) {
    try {
      const c = window.claude;
      if (!c || typeof c.use !== 'function') {   // sayfa altyapısı geç gelirse birkaç kez daha dene
        if ((tries | 0) < 3) setTimeout(() => initCloud((tries | 0) + 1), 2500);
        return;
      }
      const both = await Promise.all([c.use('db'), c.use('user')]);
      const db = both[0], user = both[1];
      if (!db || !user) return;
      const uid = await user.id();
      if (!uid) return;
      cloudRef = db.doc('data/users/' + uid + '/save');
      let snap = null;
      for (let i = 0; i < 8 && !snap; i++) {
        const s = await cloudRef.get();
        if (s && s.exists) adopt(s.data());
        if (s && (!s.metadata || s.metadata.fromCache === false)) snap = s;
        else await new Promise(r => setTimeout(r, 3000));
      }
      if (!snap) return;                       // kesin yanıt gelmedi: bu oturumda buluta yazılmaz
      cloudOk = true;
      const remote = snap.exists ? sanitize(snap.data()) : null;
      const started = data.lifetime > 0 || data.gen > 0 || spent(data) > spent(fresh());
      if (remote ? beats(data, remote) : started) { cloudDirty = true; flushCloud(true); }
    } catch (e) { /* bulut yoksa yerel kayıtla devam edilir */ }
  }

  function flushCloud(urgent) {
    if (!cloudOk || !cloudDirty || cloudBusy) return;
    const wait = urgent ? 0 : Math.max(0, CLOUD_GAP - (Date.now() - cloudLast));
    if (wait > 0) {
      if (!cloudTimer) cloudTimer = setTimeout(() => { cloudTimer = 0; flushCloud(true); }, wait);
      return;
    }
    cloudBusy = true; cloudDirty = false;
    let p;
    try { p = cloudRef.set(JSON.parse(JSON.stringify(data))); } catch (e) { p = Promise.reject(e); }
    p.then(() => {}, (e) => {
      const code = e && e.code;
      if (code === 'unavailable' || code === 'resource_exhausted') cloudDirty = true; else cloudOk = false;
    }).then(() => {
      cloudBusy = false; cloudLast = Date.now();
      if (cloudDirty && cloudOk) flushCloud(false);
    });
  }

  let localTimer = 0;
  /* Değişikliği kaydet. urgent: alım, sorti sonu gibi hemen yazılması gerekenler */
  function commit(urgent) {
    cloudDirty = true;
    if (urgent) {
      if (localTimer) { clearTimeout(localTimer); localTimer = 0; }
      storeLocal(); flushCloud(true);
    } else {
      if (!localTimer) localTimer = setTimeout(() => { localTimer = 0; storeLocal(); }, 1500);
      flushCloud(false);
    }
  }

  function reset() {
    const g = data.gen + 1;
    data = fresh(); data.gen = g;
    commit(true); notify();
  }

  function flushNow() { if (localTimer) { clearTimeout(localTimer); localTimer = 0; } storeLocal(); }
  window.addEventListener('pagehide', flushNow);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushNow(); });

  return {
    get data() { return data; },
    opt, load, commit, adopt, reset, saveOpt, initCloud,
    snapshot() { return JSON.parse(JSON.stringify(data)); },
    onChange(f) { listeners.push(f); },
    level(id) { return (net ? net[id] : data.up[id]) || 0; }, set net(v) { net = v; }, get net() { return net; },
    set lend(v) { lend = v; }, get lend() { return lend; },
    stat(id) { const u = UPGRADES.find(x => x.id === id); return u.lv[(net ? net[id] : data.up[id]) || 0] || (lend ? u.lv[1] : null); }
  };
})();
