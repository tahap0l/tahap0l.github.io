'use strict';
/* Oda yarışı. Çağrıyı odanın sahibi yürütür: katılanlar aynı ızgaraya dizilir, boş yerleri yapay sürücüler doldurur, ışıklar herkeste aynı anda söner.
   Yol üstündeki yer ve bitiş süresi durum paketinde gider; ayrı bir sonuç mesajı yoktur, geç kalan paket sonucu bozmaz. Öteki sürücünün gördüğüm yeri geçmişten
   geldiği için yol boyunca şimdiki ana taşınır: yan yana süren iki araba iki ekranda da yan yanadır. Yapay sürücüleri sürücülerden biri yürütür; ayrılırsa sıradaki sürdürür */

const Sprint = (() => {
  const KIND = {
    car: { form: 1, name: 'ARABA YARIŞI', place: 'Kartal Adası', goal: 'Bir tur, herkeste aynı araba', path: () => Terrain.main, full: 8, lo: 0.75, hi: 0.89 },
    boat: { form: 4, name: 'TEKNE YARIŞI', place: 'Ada çevresi', goal: 'Şamandıraların arasından bir tur', path: () => Race.seaPath(), full: 6, lo: 0.73, hi: 0.87 }
  };
  const kindOf = (k) => (k === 'car' || k === 'boat' ? KIND[k] : null);
  const WAIT = 20, LEAD = 10.6, LATE = 45, O = Online, N = Net.N, R = Race.R, T = () => performance.now(), num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d || 0), TWOPI = Math.PI * 2, wrap = (a) => a - TWOPI * Math.round(a / TWOPI), rd = (v, p) => Math.round(v * p) / p;
  const A = {}, B = {}, _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
  /* call: açık çağrı · on: yarıştayım · watch: odada süren yarış (yarışmasam da izlenir, yıldızı odanın sahibi verir) · own: yapay sürücüleri ben yürütüyorum */
  const S = { call: null, on: false, id: 0, kind: 'car', grid: [], t0: 0, base: 0, gen: 1, own: false, owner: -1, back: 0, end: 0, t1: 0, watch: null };
  const name = (s) => { const p = Net.at(s); return p ? { name: s === N.slot ? 'Sen' : O.nameOf(p), col: O.COLORS[p.c] } : null; };
  /* Olay satırı: kendim için ayrı çekim */
  const say = (s, you, they) => { const w = name(s); if (w && O.on) O.feed([w, s === N.slot ? you : they, null]); };
  const running = () => !!(S.watch && !S.watch.over) || S.on;

  /* ---------------- çağrı ---------------- */
  function ask(k) { if (!O.crew || S.call || running()) return; if (N.host) open(k, N.slot); else Net.say({ t: 'r', a: 'ask', k }, Net.hostSlot); }
  function open(k, by) { if (!N.host || !kindOf(k) || S.call || running() || N.list.length < 2) return; const m = { t: 'r', a: 'call', i: S.id + 1, k, b: by, w: WAIT }; Net.say(m); called(m); }
  function called(m) {
    if (!kindOf(m.k)) return; S.id = num(m.i); S.call = { i: S.id, k: m.k, b: num(m.b, -1), end: T() + clamp(num(m.w), 0, 60) * 1000, in: new Set(Array.isArray(m.in) ? m.in.map(v => num(v, -1)) : [num(m.b, -1)]) };
    if (O.on && !Array.isArray(m.in)) { say(S.call.b, 'yarışa çağırdın', 'yarışa çağırıyor'); if (S.call.b !== N.slot) Sfx.mission(); } O.sync();
  }
  function join(v) { const c = S.call; if (!c || c.in.has(N.slot) === !!v) return; Net.say({ t: 'r', a: 'in', i: c.i, v: v ? 1 : 0 }); joined(N.slot, v); Sfx.ui(); }
  function joined(s, v) { const c = S.call; if (!c) return; if (v) c.in.add(s); else c.in.delete(s); if (v) say(s, 'yarışa katıldın', 'yarışa katıldı'); else say(s, 'yarıştan vazgeçtin', 'yarıştan vazgeçti'); O.sync(); }
  function off() { S.call = null; if (O.on) Hud.banner('YARIŞ İPTAL', 'Yeterince sürücü çıkmadı', 'info'); O.sync(); }
  /* Çağrının süresi ve süren yarışın takibi. Sekme arka plandayken de saniyede iki kez çalışır */
  function clock() {
    if (!N.on) return; watch(); const c = S.call; if (!c) return; if (!N.host) { if (T() - c.end > 5000) { S.call = null; O.sync(); } return; }
    for (const s of [...c.in]) if (!Net.at(s)) c.in.delete(s); if (c.in.size >= 2 && c.in.size === N.list.length) c.end = Math.min(c.end, T() + 1500); if (T() < c.end) return;
    if (c.in.size < 2) { Net.say({ t: 'r', a: 'off' }); off(); return; }
    const mix = (l) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, g = mix([...c.in]), m = { t: 'r', a: 'go', i: c.i, k: c.k, g, n: Math.max(0, KIND[c.k].full - g.length), d: mix(Race.NAMES.map((_, i) => i)), s: Math.round(Net.now() + LEAD * 1000) }; Net.say(m); go(m);
  }
  setInterval(clock, 500);
  function msg(from, m) {
    if (m.a === 'ask') open(m.k, from); else if (m.a === 'in') { if (S.call && m.i === S.call.i) joined(from, !!m.v); } else if (m.a === 'b') bumped(m); else if (from === Net.hostSlot && !N.host) { if (m.a === 'call') called(m); else if (m.a === 'off') off(); else if (m.a === 'go') go(m); }
  }
  /* Sonradan gelen oyuncu açık çağrıyı da, süren yarışı da görür */
  function state() { const c = S.call, w = S.watch; if (w && !w.over) return { go: 1, g: w.grid, s: Math.round(w.t0 + Net.now() - T()) }; return c ? { i: c.i, k: c.k, b: c.b, w: Math.max(0, (c.end - T()) / 1000), in: [...c.in] } : null; }
  function adopt(m) { if (!m || typeof m !== 'object') return; if (m.go && Array.isArray(m.g)) S.watch = { grid: m.g.map(v => num(v, -1)).filter(v => v >= 0).slice(0, 8), t0: clamp(num(m.s) - Net.now() + T(), T() - 900000, T() + 20000), t1: 0, done: new Map(), over: false }; else called(m); }
  /* Bildirilen bitiş süresi inandırıcı mı: yol en çok saatte 400 km ile gidilir, süre de geçen zamandan uzun olamaz */
  const fair = (r, min, now) => (r && r.rc && r.done > min && r.done < now + 2 ? r.done : 0);

  /* ---------------- diziliş ---------------- */
  let met = false;
  function go(m) {
    const K = kindOf(m.k), mine = !!(S.call && S.call.in.has(N.slot)); S.call = null; if (!K || !Array.isArray(m.g) || !Array.isArray(m.d) || m.d.length < 7) return; const g = m.g.map(v => num(v, -1)).filter(v => v >= 0).slice(0, 8), base = Net.now() - T(), t0 = clamp(num(m.s) - base, T() - 5000, T() + 20000); S.id = num(m.i); S.watch = { grid: g, t0, t1: 0, done: new Map(), over: false }; O.sync(); if (!g.includes(N.slot) || !O.on || !mine || S.on) return;
    if (Game.state === 'map') Game.map(); if (Game.state === 'photo') Game.photo(); if (Game.state === 'tune') Game.tune(); if (Game.state === 'paused') Game.resume(); if (Game.state !== 'play') return;
    const men = []; g.forEach((s, i) => { const p = Net.at(s); if (s !== N.slot && p) men.push({ slot: s, at: i, name: O.nameOf(p).toLocaleUpperCase('tr'), hex: O.COLORS[p.c] }); }); if (!S.on) S.back = O.S.form;
    Object.assign(S, { on: true, kind: m.k, grid: g, t0, base, gen: 1, owner: g[0], own: g[0] === N.slot, end: 0, t1: 0 }); if (!Player.alive) Player.spawn();
    const ids = m.d.map(v => clamp(Math.floor(num(v)), 0, 10)), link = { ids, men, at: g.indexOf(N.slot), get own() { return S.own; }, time: () => Math.max(0, (O.clk - S.t0) / 1000), near, follow, hit }; Game.veil('Yarış hazırlanıyor…', met ? 0.35 : 0.9); met = true;
    Events.room({ id: 'oda', room: true, name: K.name, form: K.form, kind: m.k, place: K.place, goal: K.goal, race: { laps: 1 } }, { kind: m.k, path: K.path(), laps: 1, n: clamp(Math.floor(num(m.n)), 0, 7), lo: K.lo, hi: K.hi, cb: (w, a, b) => (w === 'finish' ? finish() : Events.onRace(w, a, b)), net: link }); O.jumped(); O.sync();
  }

  /* ---------------- öteki sürücüler ---------------- */
  const car = (s) => R.cars.find(c => c.net === s);
  function near(c) { let b = R.me, d = Math.abs(R.me.total - c.total); for (const o of R.cars) if (o.net !== undefined && !o.off && !o.out) { const q = Math.abs(o.total - c.total); if (q < d) { d = q; b = o; } } return b; }
  /* online.js örneği hazırladıktan sonra: arabayı, örneğin yaşı kadar yol boyunca ileri taşı */
  function lead(r) {
    const c = car(r.slot); if (!c || !r.race || r.form !== KIND[S.kind].form) return; const p = R.path, n = p.n, s = ((r.total % p.len) + p.len) % p.len, i0 = Math.floor(s / p.st) % n; let bi = i0, bd = 1e18;
    for (let k = -12; k <= 12; k++) { const j = (i0 + k + n) % n, dx = r.x - p.x[j], dz = r.z - p.z[j], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = j; } } if (bd > 14400) { c.x = r.x; c.y = r.y; c.z = r.z; return; }
    const dx = r.x - p.x[bi], dz = r.z - p.z[bi], a = clamp((dx * p.tx[bi] + dz * p.tz[bi]) / p.st, -1, 1); let ds = (bi + a) * p.st - s; ds -= Math.round(ds / p.len) * p.len; const s0 = r.total + ds, d0 = -dx * p.tz[bi] + dz * p.tx[bi], age = r.off === undefined ? r.delay / 1000 : clamp((O.clk + S.base - r.t - r.off) / 1000, 0, 0.5);
    Race.at(p, s0, d0, A); const v = r.vx * A.tx + r.vz * A.tz, u = -r.vx * A.tz + r.vz * A.tx, s1 = s0 + v * age / clamp(1 - d0 * A.k, 0.8, 1.25), d1 = d0 + clamp(u * age, -2.5, 2.5); Race.at(p, s1, d1, B);
    r.x += B.x - A.x; r.y += B.y - A.y; r.z += B.z - A.z; _a.set(A.tx, A.g, A.tz).normalize(); _b.set(B.tx, B.g, B.tz).normalize(); r.q.premultiply(_q.setFromUnitVectors(_a, _b)); r.vx = B.tx * v - B.tz * u; r.vz = B.tz * v + B.tx * u;
    _a.set(0, 0, -1).applyQuaternion(r.q); r.yaw = c.yaw = Math.atan2(-_a.x, -_a.z); const l = Math.hypot(_a.x, _a.z) || 1; r.bx = -_a.x / l; r.bz = -_a.z / l; c.x = r.x; c.y = r.y - (S.kind === 'car' ? 0.47 : 0); c.z = r.z; c.tx = B.tx; c.tz = B.tz; c.total = s1; c.d = d1; c.v = Math.max(0, v); c.vd = u; c.push = 0; c.age = age;
  }
  /* Kim yarışta, kim çıktı, kim bitirdi */
  function look(dt) { for (const c of R.cars) if (c.net !== undefined) { const r = O.them.get(c.net), on = !!(r && r.on && r.race); if (on) { c.seen = true; c.gone = 0; } else if (c.seen || R.run) c.gone = (c.gone || 0) + dt; c.off = !on; const f = fair(r, R.path.len / 110, R.t); if (f) c.done = f; c.out = !c.done && c.gone > (c.seen ? 1.5 : 3); if (c.out) c.v = 0; } }

  /* ---------------- yapay sürücüler ---------------- */
  /* Yürüten paketine ekler: kuşak(1) sayı(1), her araba 17 bayt: yol(4) yan(2) hız(2) yan hız(2) savrulma(2) hava(1) bitiş(4) */
  const i16 = (v, m) => Math.round(clamp(v / m, -1, 1) * 32767);
  function pack(dv, i) { const L = R.cars.filter(c => c.net === undefined); dv.setUint8(i++, S.gen & 255); dv.setUint8(i++, L.length); for (const c of L) { const k = R.path.k[Math.floor((((c.total % R.path.len) + R.path.len) % R.path.len) / R.path.st) % R.path.n]; dv.setFloat32(i, c.total); dv.setInt16(i + 4, i16(c.d, 160)); dv.setUint16(i + 6, clamp(Math.round(c.v / clamp(1 - c.d * k, 0.8, 1.25) * 200), 0, 65535)); dv.setInt16(i + 8, i16(c.vd + c.push, 40)); dv.setInt16(i + 10, i16(wrap(c.spin), Math.PI)); dv.setUint8(i + 12, clamp(Math.round(c.air * 20), 0, 255)); dv.setFloat32(i + 13, c.done || 0); i += 17; } return i; }
  function read(r, t, d, i, len) {
    if (!S.on || len < i + 2 || !r.rc || !S.grid.includes(r.slot)) return; const g = d.getUint8(i), n = d.getUint8(i + 1); i += 2; if (len < i + n * 17 || g < S.gen || g > S.gen + 8 || (S.own && g === S.gen && S.grid.indexOf(r.slot) > S.grid.indexOf(N.slot))) return; S.gen = g; S.own = false; S.owner = r.slot; const at = t + r.off; let j = 0;
    for (const c of R.cars) { if (c.net !== undefined || j++ >= n) continue; const o = c.rx, q = { t: at, s: num(d.getFloat32(i)), d: d.getInt16(i + 4) / 32767 * 160, v: d.getUint16(i + 6) / 200, n: d.getInt16(i + 8) / 32767 * 40, sp: d.getInt16(i + 10) / 32767 * Math.PI, air: d.getUint8(i + 12) / 20, done: num(d.getFloat32(i + 13)) }; i += 17; if (o && at <= o.t) continue; c.ac = o && at - o.t < 1000 ? clamp((q.v - o.v) / (at - o.t) * 1000, -14, 14) : 0; c.rx = q; }
  }
  function follow(c, dt) {
    const k = c.rx; if (!k || !dt) return; if (c.mute > O.clk) { c.push *= Math.exp(-2.6 * dt); c.d += (c.vd + c.push) * dt; c.spinV *= Math.exp(-1.7 * dt); c.spin += c.spinV * dt; c.total += c.v * dt; return; }
    const age = clamp((O.clk + S.base - k.t) / 1000, 0, 0.8), g = 1 - Math.exp(-7 * dt), h = 1 - Math.exp(-10 * dt), s0 = c.spin; c.v += (k.v - c.v) * h; c.vd += (k.n - c.vd) * h; c.push = 0; c.total += c.v * dt; const e = k.s + k.v * age - c.total; c.total += Math.abs(e) > 30 ? e : e * g; c.d += c.vd * dt; const f = k.d + k.n * Math.min(age, 0.3) - c.d; c.d += Math.abs(f) > 8 ? f : f * g;
    c.spin += wrap(k.sp - c.spin) * h; c.spinV = (c.spin - s0) / dt; c.air = damp(c.air, k.air, 12, dt); c.br = damp(c.br, c.ac < -1.5 || !R.run ? 1 : 0, 14, dt); if (k.done) c.done = k.done;
  }
  /* Yapay sürücüye çarptım ama onu başkası yürütüyor: çarpmayı ona bildir, haber dönene kadar burada kendi başına savrulsun */
  function hit(c) { const n = O.clk; c.mute = n + 240; if (n < (c.hitT || 0)) return; c.hitT = n + 90; Net.say({ t: 'r', a: 'b', i: S.id, c: c.id, v: rd(c.v, 10), p: rd(c.push, 100), w: rd(c.spinV, 100), z: rd(c.stun, 100) }, S.owner); }
  function bumped(m) { const c = S.on && S.own && num(m.i) === S.id ? R.cars[num(m.c, -1)] : null; if (!c || c.net !== undefined) return; c.v = clamp(num(m.v), 0, 120); c.push = clamp(num(m.p), -14, 14); c.spinV = clamp(num(m.w), -9, 9); c.stun = clamp(num(m.z), 0, 3); }
  /* Yürüten sustuysa ızgaradaki ilk canlı sürücü üstlenir */
  function relay() {
    if (S.own) return; const n = T(), ok = (s) => { const r = O.them.get(s), c = car(s); return !!(r && c && !c.out && (c.seen || !R.run) && n - r.old < 1500); }; if (ok(S.owner) || n < S.t0 - 6000) return; for (const s of S.grid) { if (s === N.slot) { S.own = true; S.owner = s; S.gen++; for (const c of R.cars) if (c.net === undefined) { c.push = 0; c.wait = 0; } return; } if (ok(s)) return; }
  }

  /* ---------------- akış ---------------- */
  function tick(dt) {
    clock(); const E = Events.E; if (!S.on) { if (S.call) { if (!S.call.in.has(N.slot) && Input.take('event')) join(1); } else if (Input.take('event') && Game.state === 'play') { Game.pause(); UI.panel('panelOnline'); } return; }
    const left = (S.t0 - O.clk) / 1000; look(dt); relay();
    if (E.phase === 'intro') { E.t = clamp((LEAD - left) * 5.2 / (LEAD - 4.6), 0, 5.2); if (left < 4.6 || (E.t > 0.6 && (Input.take('event') || Input.any('fire')))) { E.phase = 'lights'; E.t = 0; Forms.camSave(); Forms.st.blend = 1; } }
    if (E.phase === 'lights') { E.t += dt; const n = clamp(Math.floor((4.5 - left) / 0.72), 0, 5); if (n > E.lamp) { E.lamp = n; Sfx.beep(false); Pads.rumble(0.15, 0.3, 80); } E.gasT = Input.drive().gas > 0.5 && left < 4.5 ? E.gasT + dt : 0; if (left <= 0) Events.go(); }
    else if (E.phase === 'run') { E.t += dt; E.run = R.t; } else if (E.phase === 'done') E.t += dt;
    Race.step(dt); const men = [R.me, ...R.cars.filter(c => c.net !== undefined)], now = T(); if (!S.t1 && men.some(c => c.done)) S.t1 = now;
    if (!S.end) { const all = men.every(c => c.done || c.out); if (all || (S.t1 && now - S.t1 > LATE * 1000) || R.t > 900) { S.end = now + (all ? 9000 : 7000); if (!R.me.done) finish(true); } } else if (now > S.end) back();
  }
  function finish(late) {
    const E = Events.E, m = R.me; if (E.phase === 'done') return; Race.rank(); const p = m.pos; E.phase = 'done'; E.t = 0; E.orb = 0; Input.hold = null; Input.override = Race.auto; Player.cam = 0; Player.inv = 1e6; Player.invHit = false; Forms.outside(); Sfx.medal(late || p > 3 ? 0 : 4 - p); if (!late && p < 4) Pads.rumble(0.6, 0.6, 300);
    if (!late) World.bonus([0, 2500, 1500, 1000][p] || 500); Hud.banner(late ? 'SÜRE DOLDU' : p === 1 ? 'KAZANDIN' : p + '. OLDUN', late ? '' : Race.fmt(m.done), late || p > 1 ? 'info' : 'gold');
  }
  /* Sonuç görüldü ya da yarıştan çıkıldı: şehre ve düelloya dönüş */
  function back() { S.on = false; Game.veil('Şehre dönülüyor…', 0.35); Events.clear(); O.field(S.back); if (O.duel) World.quiet(); else World.wake(); Hud.reset(); O.sync(); }
  function quit() { if (S.on) back(); }
  /* Odadan çıkıldı */
  function reset() { S.call = S.watch = null; if (S.on) { S.on = false; Events.clear(); } }
  /* Odadaki yarışın sonucu herkeste aynı paketlerden çıkar; yıldızı yalnızca odanın sahibi yazar */
  function watch() {
    const w = S.watch, n = T(); if (!w || w.over || n < w.t0 + 500) return; let all = true; for (const s of w.grid) { const r = O.them.get(s), me = s === N.slot, d = me ? S.on && R.me.done : fair(r, 25, (n - w.t0) / 1000); if (d > 0) w.done.set(s, d); if (!w.done.has(s) && (me ? S.on : r && r.rc && n - r.old < 9000)) all = false; } if (w.done.size && !w.t1) w.t1 = n;
    if (!all && !(w.t1 && n - w.t1 > (LATE + 1) * 1000) && n - w.t0 < 905000) return; w.over = true; let b = -1, t = 1e9; for (const [s, d] of w.done) if (d < t) { t = d; b = s; } const p = Net.at(b); if (p) { if (N.host) { p.w++; Net.share(); } say(b, 'yarış yıldızını aldın', 'yarış yıldızını aldı'); } O.sync();
  }

  /* ---------------- gösterge ---------------- */
  const secs = () => (S.call ? Math.max(0, Math.ceil((S.call.end - T()) / 1000)) : 0);
  function hud(HK) {
    const W = HK.W, H = HK.H, Y = HK.COL.yellow, L = HK.COL.line, c = S.call;
    if (c) { const mine = c.in.has(N.slot), w = name(c.b), y = Math.max(H * 0.33, Hud.busy ? (W < 700 ? 334 : 226) : 0); if (Input.touch && !mine) return;      // duyuru varken bir basamak aşağıda
      HK.rect(W / 2 - 170, y - 32, 340, 60, 'rgba(8,10,12,.72)'); HK.txt(KIND[c.k].name + (c.b === N.slot ? ' · çağrı açık' : w ? ' · ' + w.name + ' çağırıyor' : ''), W / 2, y - 15, L, HK.F_TXT); HK.txt(mine ? c.in.size + ' SÜRÜCÜ HAZIR · ' + secs() : (Input.pad && Input.dev !== 'wheel' ? 'SEÇ' : 'ENTER') + ' · YARIŞA KATIL · ' + secs(), W / 2, y + 9, Y, HK.F_HEAD); return; }
    if (S.on && Events.E.phase === 'done') { const t = S.end ? 'Şehre dönülüyor · ' + Math.max(0, Math.ceil((S.end - T()) / 1000)) : 'Öteki sürücüler bekleniyor' + (S.t1 ? ' · ' + Math.max(0, Math.ceil(LATE - (T() - S.t1) / 1000)) : ''); HK.rect(W / 2 - 150, H - 74, 300, 30, 'rgba(8,10,12,.72)'); HK.txt(t, W / 2, H - 58, L, HK.F_TXT); }
  }
  /* Öteki sürücünün adı arabasının üstünde yazar */
  function tag(HK, r) { const c = car(r.slot); if (!c || c.off) return; const d = Math.hypot(r.x - Player.x, r.z - Player.z); if (d > 420 || !HK.view(r.x, r.y + (S.kind === 'car' ? 2.1 : 4.6), r.z) || HK.sx < 20 || HK.sx > HK.W - 20 || HK.sy < 60 || (Events.E.phase === 'done' && Math.abs(HK.sx - HK.W / 2) < 200)) return; HK.txt(r.name, HK.sx, HK.sy - 10, r.col, HK.F_TXT); }

  return {
    S, KIND, ask, join, msg, state, adopt, go, lead, pack, read, tick, quit, reset, clock, hud, tag, name, running, secs, get on() { return S.on; }, get own() { return S.on && S.own; },
    get prompt() { return S.call && !S.call.in.has(N.slot) ? 'YARIŞA KATIL · ' + secs() : ''; }
  };
})();
