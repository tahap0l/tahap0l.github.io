'use strict';
/* Çevrimiçi oyun. Bağlantıyı net.js kurar, öteki oyuncuların makinelerini twin.js çizer; burada konum eşitleme, isabet, ölüm, ortak yıkım, puan ve tur yönetimi vardır.
   İlke: vuran karar verir (gördüğünü vurur), ölen ölümünü kendisi bildirir, bina yıkımını yıkan duyurur, puan tablosunu odanın sahibi tutar.
   Odada tek başınayken şehirdeki düşmanlarla normal sorti sürer; ikinci oyuncu gelince düşmanlar çekilir, oyuncular birbiriyle savaşır. Yükseltmeler herkeste eşittir */

const Online = (() => {
  const T = () => performance.now(), VER = 3, WIN = 15, STEP = 0.05, LEVELS = { gun: 3, rocket: 2, missile: 2, bomb: 1, armor: 3, engine: 3, agility: 3, bonus: 0 };
  /* Oyuncular birbirine ad yazamaz: ad iki listeden seçilir */
  const A1 = 'Çelik Kızıl Hızlı Sessiz Altın Demir Mavi Kara Cesur Bakır Çılgın Uçan Yorgun Parlak Usta Şanslı İnatçı Çevik Gümüş Neşeli'.split(' '), A2 = 'Şahin Kurt Martı Kaplan Atmaca Panter Doğan Kartal Boğa Tilki Baykuş Akrep Yunus Aslan Vaşak Kobra Ayı Turna Keçi Kirpi'.split(' ');
  const nameOf = (p) => A1[p.n[0] % A1.length] + ' ' + A2[p.n[1] % A2.length];
  const TWOPI = Math.PI * 2, N = Net.N, $ = (id) => document.getElementById(id), num = (v, d) => (typeof v === 'number' && isFinite(v) ? v : d || 0), rnd = (a, b) => a + Math.random() * (b - a);
  const wrap = (a) => a - TWOPI * Math.round(a / TWOPI), mixA = (a, b, k) => a + wrap(b - a) * k;
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

  /* live: çevrimiçi sorti sürüyor · free: serbest dolaşma odası (düşman, hasar ve tur yok) · duel: odada başkası da var ve savaşılıyor · hold: tur arası (kimse hasar almaz) */
  const S = { sec: 0, sky: ['', ''], free: false, round: 1, end: 0, get hold() { return S.end ? Math.max(0, (S.end - T()) / 1000) : 0; }, set hold(v) { S.end = v > 0 ? T() + v * 1000 : 0; }, note: '', err: '', busy: false, form: 0, last: null, by: null };
  let duo = false, clk = 0, live = false, duel = false, want = null, sendT = 0, hitT = 0, ep = 0, away = false, awayAt = 0, shots = [], dents = new Map(), dentT = 0, fallQ = [], inc = [], feedT = 0, rowT = 0, warnT = 0, sndOn = false;
  const them = new Map();
  /* Benim vurulma kapsülüm: başkalarının mermisi bunun içinde durur, füzesi buna döner */
  const me = { kind: 'ben', alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 4, K: { h: 0, sea: false, air: true } };

  /* ---------------- öteki oyuncular ---------------- */
  function person(p) {
    const col = Twin.COLORS[p.c], r = {
      slot: p.s, u: p.u, c: p.c, name: nameOf(p), col, buf: [], q: new THREE.Quaternion(), shots: [], lag: [], base: null, delay: 140, pup: {}, form: -1, ep: -1, alive: false, seen: false, away: false, inv: false, hp: 100, out: 0, ramT: 0, dead: false, old: 0, w: 0, yaw: 0, moT: 0,
      x: 0, y: -900, z: 0, vx: 0, vy: 0, vz: 0, f: [], a: false, b: false, s: false, lit: true, brake: false, boost: false, ax: 0, ay: 0, az: -1, aimPx: 0, aimPy: 0, aimPz: 0, sp: 0, fv: 0, bx: 0, bz: 1, ux: 0, uy: 1, uz: 0, far: 1e9, fresh: true
    };
    r.prox = { id: 9000 + p.s, kind: 'oyuncu', slot: p.s, K: { name: r.name, air: true, sea: false, r: 4, h: 0, hp: 100, pts: 0 }, alive: false, hp: 100, maxHp: 100, x: 0, y: -900, z: 0, vx: 0, vy: 0, vz: 0, r: 4, flash: 0, yaw: 0, pitch: 0, roll: 0, fx: 0, fy: 0, fz: -1, b: null, site: null, cd: 0, burst: 0, col, tone: new THREE.Color(col) };
    return r;
  }
  function forget(r) { r.prox.alive = false; for (const k in r.pup) { const o = r.pup[k].root; Gfx.scene.remove(o); o.traverse(m => { if (m.isInstancedMesh) m.dispose(); }); } r.pup = {}; }
  function roster() {
    for (const p of N.list) { if (p.s === N.slot) continue; let r = them.get(p.s); if (r && r.u !== p.u) { forget(r); r = null; } if (!r) them.set(p.s, r = person(p)); if (r.l !== p.l) { r.l = p.l; r.look = p.l ? Look.read(p.l) : null; r.prox.neo = r.look ? r.look.skin[10][0] : 0; r.prox.suit = r.look ? r.look.skin[11][0] : 0; r.prox.suit2 = r.look ? r.look.skin[12][0] : 0; for (const k in r.pup) r.pup[k].dress(r.look); } if (r.c !== p.c) { r.c = p.c; r.col = r.prox.col = Twin.COLORS[p.c]; r.prox.tone.set(r.col); for (const k in r.pup) r.pup[k].color(p.c); } }
    for (const [s, r] of them) if (!N.list.some(p => p.s === s && p.u === r.u) || s === N.slot) { forget(r); them.delete(s); }
  }

  /* ---------------- durum paketi ---------------- */
  /* biçim(1) işaretler(2) saat(4) dönem(1) konum(12) dönüş(8) hız(6) can(1) nişan(4) duruş(2×n) atış sayısı(1) atışlar(18'er) · yarışta: yol(4) bitiş süresi(4) ortak saate fark(8) yapay sürücüler */
  const raw = new ArrayBuffer(400), dv = new DataView(raw), u8 = new Uint8Array(raw), i16 = (v, m) => Math.round(clamp(v / m, -1, 1) * 32767);
  function quatOf(P) { return P.form ? Forms.groupOf(P.form).quaternion : P.quat; }
  /* Kendi düzgün saatim: karenin adımlarıyla ilerler, gerçek saate yavaşça yaklaşır */
  function beat(dt) { const n = T(), e = n - clk - dt * 1000; clk = Math.abs(e) > 150 ? n : clk + dt * 1000 + e * 0.04; }
  function send() {
    if (Math.abs(T() - clk) > 150) clk = T(); const P = Player, o = Twin.pack(P.form), sp = Twin.SPEC[P.form], q = quatOf(P), t = clk; let i = 0;
    dv.setUint8(0, P.form); dv.setUint16(1, (P.alive ? 1 : 0) | (away ? 2 : 0) | (P.inv > 0 || S.hold > 0 ? 4 : 0) | (P.boosting ? 8 : 0) | (o.lit ? 16 : 0) | (o.brake ? 32 : 0) | (o.a ? 64 : 0) | (o.b ? 128 : 0) | (o.s ? 256 : 0) | (Race.R.on ? 512 : 0)); dv.setUint32(3, Math.round(t * 4) >>> 0); dv.setUint8(7, ep & 255);
    dv.setFloat32(8, P.x); dv.setFloat32(12, P.y); dv.setFloat32(16, P.z); dv.setInt16(20, i16(q.x, 1)); dv.setInt16(22, i16(q.y, 1)); dv.setInt16(24, i16(q.z, 1)); dv.setInt16(26, i16(q.w, 1));
    dv.setInt16(28, i16(P.vx, 800)); dv.setInt16(30, i16(P.vy, 800)); dv.setInt16(32, i16(P.vz, 800)); dv.setUint8(34, clamp(Math.ceil(P.hp / P.maxHp * 100), 0, 100)); dv.setInt16(35, i16(wrap(Math.atan2(-P.ax, -P.az)), Math.PI)); dv.setInt16(37, i16(Math.asin(clamp(P.ay, -1, 1)), Math.PI)); i = 39;
    sp.forEach((m, k) => { dv.setInt16(i, m === 'a' ? i16(wrap(o.f[k] || 0), Math.PI) : i16(o.f[k] || 0, m)); i += 2; });
    const n = Math.min(shots.length, 12); dv.setUint8(i++, n); for (let k = 0; k < n; k++) { const s = shots[k]; dv.setUint8(i, s.k); dv.setUint8(i + 1, clamp(Math.round((t - s.t) / 2), 0, 255)); dv.setInt16(i + 2, i16(s.x - P.x, 60)); dv.setInt16(i + 4, i16(s.y - P.y, 60)); dv.setInt16(i + 6, i16(s.z - P.z, 60)); dv.setInt16(i + 8, i16(s.dx, 1)); dv.setInt16(i + 10, i16(s.dy, 1)); dv.setInt16(i + 12, i16(s.dz, 1)); dv.setUint16(i + 14, clamp(Math.round(s.v * 20), 0, 65535)); dv.setUint16(i + 16, clamp(Math.round(s.r * 20), 0, 65535)); i += 18; } shots.length = 0;
    if (Race.R.on && Race.R.me) { dv.setFloat32(i, Race.R.me.total || 0); dv.setFloat32(i + 4, Race.R.me.done || 0); dv.setFloat64(i + 8, Sprint.S.base); i += 16; if (Sprint.own && (duo = !duo)) i = Sprint.pack(dv, i); } Net.cast(u8.slice(0, i));
  }
  function receive(slot, a) {
    const r = them.get(slot); if (!r || a.length < 42) return; const d = new DataView(a.buffer, a.byteOffset, a.length), form = d.getUint8(0), sp = Twin.SPEC[form]; if (!sp || a.length < 40 + sp.length * 2) return;
    const t = d.getUint32(3) / 4, lag = T() - t, s = { t, form, fl: d.getUint16(1), ep: d.getUint8(7), x: d.getFloat32(8), y: d.getFloat32(12), z: d.getFloat32(16), qx: d.getInt16(20) / 32767, qy: d.getInt16(22) / 32767, qz: d.getInt16(24) / 32767, qw: d.getInt16(26) / 32767, vx: d.getInt16(28) / 32767 * 800, vy: d.getInt16(30) / 32767 * 800, vz: d.getInt16(32) / 32767 * 800, hp: d.getUint8(34), ay: d.getInt16(35) / 32767 * Math.PI, ap: d.getInt16(37) / 32767 * Math.PI, f: [], race: 0 };
    if (!(Math.abs(s.x) < 9000 && Math.abs(s.z) < 9000 && s.y > -200 && s.y < 3000)) return; let i = 39; for (const m of sp) { const v = d.getInt16(i) / 32767; s.f.push(m === 'a' ? v * Math.PI : v * m); i += 2; }
    const n = d.getUint8(i++); for (let k = 0; k < n && k < 12 && i + 18 <= a.length; k++, i += 18) { const y = { k: d.getUint8(i), t: t - d.getUint8(i + 1) * 2, x: s.x + d.getInt16(i + 2) / 32767 * 60, y: s.y + d.getInt16(i + 4) / 32767 * 60, z: s.z + d.getInt16(i + 6) / 32767 * 60, dx: d.getInt16(i + 8) / 32767, dy: d.getInt16(i + 10) / 32767, dz: d.getInt16(i + 12) / 32767, v: d.getUint16(i + 14) / 20, r: d.getUint16(i + 16) / 20, g: -1 }; if (y.k === 1) y.r = Math.min(y.r, 4); if ((y.k < 2 || y.k === 7) && r.shots.length < 60) r.shots.push(y); }
    r.rc = !!(s.fl & 512); if (i + 16 <= a.length) { s.race = num(d.getFloat32(i)); r.done = num(d.getFloat32(i + 4)); r.off = num(d.getFloat64(i + 8)); if (a.length > i + 18) Sprint.read(r, t, d, i + 16, a.length); } else r.done = 0; r.old = T(); if (r.lag.length && Math.abs(lag - r.lag[r.lag.length - 1]) > 4000) { r.lag.length = r.buf.length = 0; r.shots.length = 0; r.base = null; } r.lag.push(lag); if (r.lag.length > 60) r.lag.shift();
    const B = r.buf; if (B.length && t <= B[B.length - 1].t) return; B.push(s); if (B.length > 40) B.splice(0, B.length - 40);
  }
  /* İki paket arasını doldurur. base: gönderenin saati ile benimki arasındaki fark (en hızlı paket); üstüne eklenen pay en yavaş pakete göre ayarlanır */
  function sample(r, dt) {
    const B = r.buf; if (!B.length) return; let mx = -1e15, mn = 1e15; for (const l of r.lag) { if (l > mx) mx = l; if (l < mn) mn = l; } const wd = clamp(mx - mn + 62, 80, 420); r.delay += (wd - r.delay) * Math.min(1, dt * (wd > r.delay ? 6 : 0.35)); if (r.base === null) { r.base = mn; r.delay = wd; } else r.base += (mn - r.base) * Math.min(1, dt * 1.5); const t = r.t = clk - r.base - r.delay;
    while (B.length > 2 && B[1].t <= t) B.shift(); const a = B[0], b = B[1] || a, span = b.t - a.t; let k = span > 0 ? (t - a.t) / span : 0; k = Math.max(0, k); const jump = a.ep !== b.ep || a.form !== b.form || span > 1500, c = jump ? (k >= 1 ? b : a) : k < 1 ? a : b, late = clamp((t - b.t) / 1000, 0, 0.25);
    if (jump || k >= 1 || b === a) { const g = k >= 1 || b === a ? (b === a ? clamp((t - a.t) / 1000, 0, 0.25) : late) : 0; r.x = c.x + c.vx * g; r.y = c.y + c.vy * g; r.z = c.z + c.vz * g; r.vx = c.vx; r.vy = c.vy; r.vz = c.vz; r.q.set(c.qx, c.qy, c.qz, c.qw).normalize(); r.f = c.f.slice(); aim(r, c.ay, c.ap); }
    else {
      const h = span / 1000, k2 = k * k, k3 = k2 * k, h0 = 2 * k3 - 3 * k2 + 1, h1 = (k3 - 2 * k2 + k) * h, h2 = 3 * k2 - 2 * k3, h3 = (k3 - k2) * h; r.x = h0 * a.x + h1 * a.vx + h2 * b.x + h3 * b.vx; r.y = h0 * a.y + h1 * a.vy + h2 * b.y + h3 * b.vy; r.z = h0 * a.z + h1 * a.vz + h2 * b.z + h3 * b.vz; r.vx = lerp(a.vx, b.vx, k); r.vy = lerp(a.vy, b.vy, k); r.vz = lerp(a.vz, b.vz, k);
      r.q.set(a.qx, a.qy, a.qz, a.qw).slerp(_q.set(b.qx, b.qy, b.qz, b.qw), k).normalize(); const sp = Twin.SPEC[a.form]; r.f = a.f.map((v, i) => (sp[i] === 'a' ? mixA(v, b.f[i], k) : lerp(v, b.f[i], k))); aim(r, mixA(a.ay, b.ay, k), lerp(a.ap, b.ap, k));
    }
    const F = c.fl; r.inv = !!(F & 4); r.boost = !!(F & 8); r.lit = !!(F & 16); r.brake = !!(F & 32); r.a = !!(F & 64); r.b = !!(F & 128); r.s = !!(F & 256); r.race = !!(F & 512); r.total = c.race; r.hp = c.hp; r.sp = Math.hypot(r.vx, r.vy, r.vz);
    _v.set(0, 0, -1).applyQuaternion(r.q); r.fv = r.vx * _v.x + r.vy * _v.y + r.vz * _v.z; const l = Math.hypot(_v.x, _v.z) || 1, yw = Math.atan2(-_v.x, -_v.z); r.bx = -_v.x / l; r.bz = -_v.z / l; if (dt > 1e-4) r.w = damp(r.w, clamp(wrap(yw - r.yaw) / dt, -6, 6), 8, dt); r.yaw = yw; _v.set(0, 1, 0).applyQuaternion(r.q); r.ux = _v.x; r.uy = _v.y; r.uz = _v.z;
    const was = r.alive, al = !!(F & 1); r.fresh = c.ep !== r.ep || c.form !== r.form; if (r.seen && r.fresh && al && was) { if (c.form !== r.form) { Gfx.flash(r.x, r.y + 2, r.z, 60, 0.45, 0xffc060); puff(r, 9); if (r.far < 300) Sfx.morph(c.form); } else { Gfx.flash(r.x, r.y + 2, r.z, 60, 0.45, 0x80e0ff); puff(r, 6); } } r.ep = c.ep; r.form = c.form; r.seen = true;
    if (was && !al) blow(r); r.alive = al; if (al) r.dead = false;
  }
  function aim(r, y, p) { const c = Math.cos(p); r.ax = -Math.sin(y) * c; r.ay = Math.sin(p); r.az = -Math.cos(y) * c; r.aimPx = r.x + r.ax * 700; r.aimPy = r.y + r.ay * 700; r.aimPz = r.z + r.az * 700; }
  function puff(r, n) { for (let i = 0; i < n; i++) { const a = i / n * TWOPI; Gfx.smoke.emit(r.x + Math.cos(a) * 2, r.y + 0.5, r.z + Math.sin(a) * 2, Math.cos(a) * 7, 1.5, Math.sin(a) * 7, 0.7, 1.2, 4.5, 0.8, 0.8, 0.82, 0.22, 2, 0.4); } }
  function blow(r) { const d = Math.hypot(r.x - Player.x, r.y - Player.y, r.z - Player.z), g = City.isLand(r.x, r.z) ? City.groundY(r.x, r.z) : WATER_Y; Fx.explosion(r.x, r.y, r.z, 3.4); Fx.debris(r.x, r.y, r.z, 16, 34, [0.5, 0.52, 0.56], 1.2); Fx.smokeColumn(r.x, Math.max(1, g + 1), r.z, 10, 1.4); Sfx.explosion(1.6, d); if (d < 300) Player.shake(clamp(90 / (d + 40), 0, 1)); r.prox.alive = false; }

  /* ---------------- atışlar ---------------- */
  /* world.js kendi atışlarımı bildirir. Mermiler durum paketine biner; roket, füze, bomba, top ve torpido ayrı ve güvenilir gider */
  function shot(k, x, y, z, dx, dy, dz, v, r, target) {
    if (!live || !them.size) return; if (k < 2 || k === 7) { if (shots.length < 24) shots.push({ k, t: clk, x, y, z, dx, dy, dz, v, r: r || 0 }); return; }
    const c = (a, p) => Math.round(a * p) / p; Net.say({ t: 's', k, a: Math.round(clk), p: [c(x, 100), c(y, 100), c(z, 100)], d: [c(dx, 1e4), c(dy, 1e4), c(dz, 1e4)], v: c(v, 10), r: c(r || 0, 10), g: target && target.kind === 'oyuncu' ? target.slot : -1 });
  }
  function fire(r, s) {
    const d = Math.hypot(s.x - Player.x, s.y - Player.y, s.z - Player.z); if (d > 3200) return; if (s.k === 7 && r.form === 11) { zaps.push({ x: s.x, y: s.y, z: s.z, dx: s.dx, dy: s.dy, dz: s.dz, l: s.r, t: 0.09, w: 0.09, c: Agoren.glow(r.prox.suit) }); if (d < 420) Sfx.shuttle(2); return; } if (s.k === 7 && r.form === 12) { zaps.push({ x: s.x, y: s.y, z: s.z, dx: s.dx, dy: s.dy, dz: s.dz, l: s.r, t: 0.13, fat: true, c: Safak.glow(r.prox.suit2, false) }); Fx.glow(s.x, s.y, s.z, 0.8, 0.12, 6, 4, 2); if (d < 420) Sfx.ray(); return; } if (s.k === 7) { zaps.push({ x: s.x, y: s.y, z: s.z, dx: s.dx, dy: s.dy, dz: s.dz, l: s.r, t: 0.09 }); Fx.glow(s.x, s.y, s.z, 2.6, 0.06, 1.2, 9, 4.5); if (d < 420) Sfx.laser(); return; }
    if (s.k > 11) { Ikiyuz.guest(s.k, s.x, s.y, s.z, s.dx, s.dy, s.dz, s.v, s.r, r.prox.suit2, s.g === N.slot ? me : s.g >= 0 && them.has(s.g) ? them.get(s.g).prox : null); return; }
    if (s.k > 9) { Salinim.guest(s.k, s.x, s.y, s.z, s.dx, s.dy, s.dz, Agoren.glow(r.prox.suit), s.g === N.slot ? me : s.g >= 0 && them.has(s.g) ? them.get(s.g).prox : null); return; }
    if (s.k > 7) { const hunt = s.v < 200, t = s.g === N.slot ? me : s.g >= 0 && them.has(s.g) ? them.get(s.g).prox : null, o = World.echo(r.prox, s.k, s.x, s.y, s.z, s.dx, s.dy, s.dz, s.v, s.r, t); if (s.k === 9) return; const W = Look.neon(r.prox.neo || 0)[2]; Fx.glow(s.x, s.y, s.z, 4, 0.1, W[0] * 6, W[1] * 5, W[2] * 9); Sfx.loose(hunt ? 0.3 : clamp((s.v - 250) / 250, 0, 1), Math.max(20, d)); if (o && hunt && t === me && !S.free) inc.push({ o, t: -1 }); return; }
    const t = s.g === N.slot ? me : s.g >= 0 && them.has(s.g) ? them.get(s.g).prox : null, o = World.echo(r.prox, s.k, s.x, s.y, s.z, s.dx, s.dy, s.dz, s.v, s.r, t), big = s.k > 1, nd = !big && r.prox.ndl; if (nd) Fx.glow(s.x, s.y, s.z, 0.6, 0.05, nd.r * 5, nd.g * 5, nd.b * 5); else if (s.dx === undefined) Fx.glow(s.x, s.y, s.z, big ? 5 : 2, big ? 0.1 : 0.05, 8, 5, 2); else Fx.muzzle(s.x, s.y, s.z, s.dx, s.dy, s.dz, big ? 3.6 : 1.4);
    if (s.k === 5) { Gfx.flash(s.x, s.y, s.z, 1600, 0.14, 0xff9a48); Sfx.explosion(0.7, d); if (r.pup[r.form] && r.pup[r.form].kick) r.pup[r.form].kick(); } else Sfx.enemyShot(big ? d * 0.5 : d); if (o && s.k === 3 && t === me && !S.free) inc.push({ o, t: -1 });
  }
  const zaps = [];

  /* ---------------- isabet, ölüm, yeniden doğma ---------------- */
  /* Makinelerin silahları düşman ordusuna göre ayarlıdır; oyuncular arasında saniyelik hasarları birbirine yaklaştırılır */
  const FAC = [0.46, 0.42, 0.42, 0.16, 0.36, 0.42, 0.3, 0.22, 0.2, 0.38, 0.4, 0.5, 0.4], force = (d) => (d > 50 ? 21 + (d - 50) * 0.3 : d * FAC[Player.form]);
  function hit(e, dmg) {
    const r = them.get(e.slot); if (S.free) { e.ram = false; return; } if (!live || !r || !r.alive) return; if (e.ram) { e.ram = false; if (r.ramT > 0) return; r.ramT = 0.8; const v = Math.hypot(Player.vx - r.vx, Player.vy - r.vy, Player.vz - r.vz); r.out += clamp(v * 1.3, 6, 60); S.w = 1; return; }
    r.out += force(dmg); if (r.inv) r.shT = 0.4;
  }
  /* Ağa sarılan rakibin silahları kısa süre kilitlenir; peş peşe kilitlenemez */
  const NET = 2.5; let netT = -1e9;
  function snare(e, col) { const r = them.get(e.slot); if (!r || S.free || !live || !r.alive || r.inv) return; r.net = 1; e.tang = NET; e.tcol = col.clone(); }
  function netted(r) { if (T() - netT < 6000) return; netT = T(); S.net = NET; const sz = r.form === 12; me.tcol = (sz ? Safak.glow(r.prox.suit2, false) : Agoren.glow(r.prox.suit)).clone(); me.id = 1; Hud.banner(sz ? 'IŞIĞA DOLANDIN' : 'AĞA TAKILDIN', 'Silahların kısa süre kilitli', 'warn'); Sfx.weave(1); Pads.rumble(0.5, 0.7, 260); }
  function flushHits() { for (const r of them.values()) if (r.out > 0.05) { r.mine = T(); const m = { t: 'h', d: Math.round(r.out * 10) / 10, p: [Math.round(Player.x), Math.round(Player.y), Math.round(Player.z)] }; if (r.net) m.n = 1; Net.say(m, r.slot); r.out = r.net = 0; } }
  function wound(from, m) {
    const r = them.get(from); if (!r || !live || S.free || !Player.alive || Sprint.on || S.hold > 0 || (away && T() - awayAt > 2500) || !Array.isArray(m.p)) return; const d = clamp(num(m.d), 0, 400); if (!(d > 0) || Player.inv > 0) return; S.last = { slot: from, t: T() }; if (m.n === 1) netted(r); Player.damage(Player.form === 1 ? d * 0.75 : d, num(m.p[0]), num(m.p[1]), num(m.p[2]));
  }
  /* Üstüme devrilen kuleyi yıkan */
  function blame(o) { if (o && o.slot !== undefined) S.last = { slot: o.slot, t: T() }; }
  function died() { const by = S.last && T() - S.last.t < 9000 ? S.last.slot : -1; S.last = null; S.by = by >= 0 && them.has(by) ? { name: them.get(by).name, form: them.get(by).form } : null; if (!live) return; Net.say({ t: 'k', b: by, f: by >= 0 && them.has(by) ? them.get(by).form : -1 }); killed(N.slot, by, by >= 0 && them.has(by) ? them.get(by).form : -1); if (S.by) Hud.banner('VURULDUN', S.by.name + ' · ' + Forms.LIST[S.by.form].name, 'warn'); }
  const who = (s) => { const p = Net.at(s); return p ? { name: s === N.slot ? 'Sen' : nameOf(p), col: Twin.COLORS[p.c] } : null; };
  function killed(v, by, f) {
    const a = who(by), b = who(v); if (b) feed(a && by !== v ? [a, '▸', b] : [b, v === N.slot ? 'düştün' : 'düştü', null], f); const q = them.get(v); if (by === N.slot && v !== N.slot && b && q && T() - Math.max(q.mine || -1e9, fellT) < 12000) { Hud.banner('VURDUN', b.name, 'good'); Sfx.mission(); Hud.hitMark(); World.bonus(400); }
    if (N.host) { const p = Net.at(v), q = Net.at(by); if (p) p.d++; if (q && q !== p && S.hold <= 0) q.k++; Net.share(); if (q && q.k >= WIN && S.hold <= 0) { q.w++; Net.share(); Net.say({ t: 'win', s: q.s }); won(q.s); } } rowT = 0;
  }
  function won(s) { const a = who(s); S.hold = 8; if (a && Sprint.on) feed([a, s === N.slot ? 'turu kazandın' : 'turu kazandı', null]); else if (a) { Hud.banner(s === N.slot ? 'TURU KAZANDIN' : 'TUR BİTTİ', s === N.slot ? WIN + ' vuruşa ilk sen ulaştın' : a.name + ' kazandı', s === N.slot ? 'gold' : 'info'); if (s === N.slot) Sfx.levelUp(); else Sfx.threat(); } }
  /* Tur arası bitti (odanın sahibi): puanlar sıfırlanır; çok bina yıkıldıysa şehir herkes için onarılır */
  function renew() { for (const p of N.list) p.k = p.d = 0; Net.share(); S.round++; const m = { t: 'new', r: S.round, c: fallen().length >= 14 && !Sprint.running() ? 1 : 0 }; Net.say(m); fresh(m); }
  function turn() { if (live && S.end && S.hold <= 0) { if (N.host) renew(); else if (T() - S.end > 6000) S.end = 0; } }
  setInterval(turn, 1000);
  function fresh(m) { S.hold = 0; S.round = num(m.r, 1); if (Sprint.on) { rowT = 0; return; } if (m.c) { again('Şehir onarılıyor…'); return; } Hud.banner('YENİ TUR', 'İlk ' + WIN + ' vuruşa ulaşan kazanır', 'info'); if (Player.alive) Player.loadout(); rowT = 0; }
  function again(text) { live = false; fallQ.length = 0; want = { text, back: ['paused', 'map', 'photo', 'tune'].includes(Game.state) }; }

  /* Makineyi sahaya koyar (events.js'teki yerleştirmenin aynısı) */
  function put(form, x, y, z, yaw, v) {
    const P = Player; P.pos.set(x, y, z); P.x = x; P.y = y; P.z = z; P.fx = -Math.sin(yaw); P.fz = -Math.cos(yaw); P.fy = 0; P.speed = v || 0; P.vx = P.fx * P.speed; P.vz = P.fz * P.speed; P.vy = 0; P.phase = form ? 'drive' : 'fly'; P.safe = false;
    Forms.go(form, { force: true, quiet: true }); Forms.st.slow = 0; Forms.st.blend = 0; Forms.morph.t = 9; P.invHit = false; if (form) Forms.rig.reset(yaw); P.leftBase = true; P.inv = 3; ep++;
  }
  /* Öteki oyunculardan 450-900 m uzakta, makineye uygun bir yer */
  function spot(form) {
    const dom = form ? Forms.LIST[form].dom : 'air'; let best = null, bs = -1e9; for (let i = 0; i < 26; i++) {
      let x = rnd(-1150, 1150), z = rnd(-1150, 1150), yaw = Math.atan2(x, z), y = 0; if (dom === 'land') { const p = Forms.nearLand(x, z); if (!p) continue; x = p.x; z = p.z; yaw = p.yaw + (Math.random() < 0.5 ? Math.PI : 0); y = City.floorAt(x, z) + 1; } else if (dom === 'sea') { const p = Forms.nearWater(x, z); if (!p) continue; x = p.x; z = p.z; yaw = p.yaw; y = WATER_Y + 1; } else y = Math.max(City.maxRoofAround(x, z, form ? 90 : 240), City.groundY(x, z), 0) + (form ? 55 : 120);
      let s = Math.random() * 60; for (const r of them.values()) if (r.alive) { const d = Math.hypot(r.x - x, r.z - z); s -= d < 450 ? (450 - d) * 2 : d > 900 ? (d - 900) * 0.3 : 0; } for (const e of World.ents) if (e.alive && e.kind === 'turret' && Math.hypot(e.x - x, e.z - z) < 300) s -= 200; if (s > bs) { bs = s; best = { x, y, z, yaw }; }
    } return best || { x: 0, y: 260, z: 0, yaw: 0, form: 0 };
  }
  function field(form) { const s = spot(form); Player.spawn(); put(s.form === undefined ? form : s.form, s.x, s.y, s.z, s.yaw, form === 0 ? Save.stat('engine').cruise : form > 6 && form < 10 ? 16 : 0); Hud.formChange(); }
  function down() { S.by = null; S.net = 0; field(S.form); }

  /* Mesaj freni: bir oyuncudan saniyede en çok rate, birikmiş en çok max tane işlenir */
  function calm(r, id, rate, max) { const n = T(), b = r[id] || (r[id] = { n: max, t: n }); b.n = Math.min(max, b.n + (n - b.t) * rate / 1000); b.t = n; if (b.n < 1) return false; b.n--; return true; }

  /* ---------------- binalar ---------------- */
  function dent(b, dmg) { if (them.size) dents.set(b.id, (dents.get(b.id) || 0) + dmg); }
  let fellT = -1e9;
  function fell(b) { fellT = T(); dents.delete(b.id); const f = b.fall || [0, 0]; Net.say({ t: 'f', i: b.id, x: Math.round(f[0] * 1000) / 1000, z: Math.round(f[1] * 1000) / 1000, g: b.gen || 0 }); }
  function fallen() { const l = []; City.buildings.forEach((b, i) => { if (!b.alive && !b.up) l.push(i); }); return l; }
  function raised(l, x, z) { for (const i of l) dents.delete(i); Net.say({ t: 'm', l, x: Math.round(x), z: Math.round(z) }); }
  function flushDents() { if (!dents.size) return; const l = []; for (const [i, d] of dents) { l.push([i, Math.round(d)]); if (l.length > 40) break; } dents.clear(); Net.say({ t: 'b', l }); }
  function built(from, m) {
    const r = them.get(from), g = r ? r.prox : {}; if (m.t === 'f' && r && !calm(r, 'fq', 10, 60)) return;      // bir oyuncu saniyede en çok 10 bina yıkabilir
    if (m.t === 'm') { const l = list(m.l).slice(0, 40); if (!live) fallQ = fallQ.filter(i => !l.includes(i)); else if (r && calm(r, 'mq', 1, 4)) { const c = Safak.glow(g.suit2 || 0, false); City.mend(num(m.x), num(m.z), 400, [c.r, c.g, c.b], l); } return; }
    if (!live) { if (m.t === 'f' && fallQ.length < 4000) fallQ.push(num(m.i, -1)); return; }
    if (m.t === 'f') { const i = num(m.i, -1), b = City.buildings[i]; if (b && b.up) b.re = [clamp(num(m.x), -1, 1), clamp(num(m.z), -1, 1), 0]; else if (b && b.alive && City.collapsingCount > 12) City.vanish([i]); else if (b && b.alive) World.raze(b, clamp(num(m.x), -1, 1), clamp(num(m.z), -1, 1), clamp(num(m.g), 0, 40), g); }
    else if (Array.isArray(m.l)) for (const e of m.l.slice(0, 48)) { const b = Array.isArray(e) && City.buildings[num(e[0], -1)]; if (b && b.alive && b.hp > 2) City.hurt(b, clamp(num(e[1]), 0, b.hp - 1)); }
  }

  /* ---------------- oda olayları ---------------- */
  Object.assign(Net.H, {
    status(t) { S.note = t; panel(); }, state: receive, me: ident,
    world() { return { v: VER, sec: S.sec, sky: S.sky, fr: S.free ? 1 : 0, r: S.round, h: S.hold, rc: Sprint.state(), fell: live ? fallen() : fallQ.slice() }; },
    ready(w) {
      if (w && (w.v !== VER || !Number.isInteger(w.sec) || !SECTORS[w.sec])) { Net.leave(true); lost('Oyunun sürümleri farklı. Sayfayı yenileyip yeniden dene.'); return; }
      if (w) Sprint.adopt(w.rc);
      if (live && (!w || w.sec === S.sec)) { if (w) { tune(w); mode(N.open ? N.calm : !!w.fr); for (const i of list(w.fell)) { const b = City.buildings[i]; if (b && b.alive) World.raze(b, 0, 1, 0, {}); } } rowT = 0; panel(); return; }
      S.sec = w ? w.sec : Save.data.sector; S.free = N.open ? N.calm : w ? !!w.fr : API.pick; S.round = w ? num(w.r, 1) : 1; S.hold = w ? clamp(num(w.h), 0, 9) : 0; S.last = null; fallQ = w ? list(w.fell) : []; if (w) tune(w); else { S.sky = [Save.opt.time || '', Save.opt.weather || '']; heaven(); } live = false; want = { text: 'Şehir hazırlanıyor…' }; panel();
    },
    join(p) { roster(); rowT = 0; if (live) { feed([who(p.s), 'katıldı', null]); Sfx.ui(); } panel(); }, leave(p) { roster(); rowT = 0; if (live) feed([{ name: nameOf(p), col: Twin.COLORS[p.c] }, 'ayrıldı', null]); panel(); },
    moved(host) { if (live && host) { heaven(); if (S.hold > 0) S.hold = Math.max(S.hold, 2); feed([{ name: 'Oda', col: '#fff' }, 'artık senin', null]); } rowT = 0; panel(); }, lost, msg
  });
  /* Saat ve hava odanın sahibinindir; o da kendi ayarını değil, odanınkini değiştirir */
  function heaven() { Weather.follow({ time: S.sky[0], weather: S.sky[1], free: N.host }); }
  const list = (a) => (Array.isArray(a) ? a.slice(0, 2000).map(v => num(v, -1)).filter(v => v >= 0) : []);
  function tune(w) { const v = Array.isArray(w.sky) ? w.sky : []; S.sky = [Weather.TIMES.some(x => x[0] === v[0]) ? v[0] : '', Weather.KINDS.some(x => x[0] === v[1]) ? v[1] : '']; heaven(); if (live) Weather.change(); }
  function msg(from, m) {
    switch (m.t) {
      case 'h': wound(from, m); break;
      case 'k': if (from !== N.slot) { const r = them.get(from); if (r) { if (T() - (r.kT || -1e9) < 2500) break; r.kT = T(); } if (r && r.alive && r.seen && !r.dead) r.dead = true; killed(from, num(m.b, -1), num(m.f, -1)); } break;
      case 's': { const r = them.get(from), k = num(m.k, -1); if (r && live && [2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 17].includes(k) && (k !== 9 || calm(r, 'sy', 0.5, 2)) && calm(r, 'sq', 30, 45) && Array.isArray(m.p) && Array.isArray(m.d) && r.shots.length < 60 && Math.abs(num(m.p[0])) < 9000 && Math.abs(num(m.p[1])) < 3000 && Math.abs(num(m.p[2])) < 9000) r.shots.push({ k, t: num(m.a, 0), x: num(m.p[0]), y: num(m.p[1]), z: num(m.p[2]), dx: clamp(num(m.d[0]), -900, 900), dy: clamp(num(m.d[1]), -900, 900), dz: clamp(num(m.d[2]), -900, 900), v: clamp(num(m.v), 0, 900), r: clamp(num(m.r), 0, k === 14 || k === 17 ? 320 : 90), g: num(m.g, -1) }); break; }
      case 'l': { const p = Net.at(from), r = them.get(from); if (p && r && from !== N.slot && typeof m.v === 'string' && calm(r, 'lk', 0.5, 4)) { p.l = m.v.replace(/[^0-9a-z]/g, '').slice(0, 40); roster(); } break; }
      case 'club': Club.receive(from, m); break;
      case 'pursuit': Pursuit.receive(from, m); break;
      case 'b': case 'f': case 'm': built(from, m); break; case 'r': if (!Pursuit.active) Sprint.msg(from, m); break;
      case 'a': { const r = them.get(from); if (r) { r.away = !!m.v; rowT = 0; } break; }
      case 'sky': if (from === Net.hostSlot) { tune({ sky: m.v }); Hud.banner(Weather.label('time').toLocaleUpperCase('tr') + ' · ' + Weather.label('weather').toLocaleUpperCase('tr'), 'Odanın sahibi seçti', 'info'); } break;
      case 'mode': if (from === Net.hostSlot && !N.open) mode(!!m.v); break;
      case 'win': if (from === Net.hostSlot && !N.host) won(num(m.s, -1)); break;
      case 'new': if (from === Net.hostSlot && !N.host) fresh(m); break;
    }
  }
  /* Oda türü: sahibi oda kurarken seçer, özel odada sonradan da değiştirebilir */
  let want0 = null;
  function mode(v) { if (S.free === v) return; S.free = v; S.hold = 0; inc.length = 0; if (live) { World.roam(v); if (v || !them.size) Hud.banner(v ? 'SERBEST DOLAŞMA' : 'DÜELLO ODASI', v ? 'Düşman yok, kimse hasar almaz' : 'İlk ' + WIN + ' vuruşa ulaşan turu kazanır', v ? 'info' : 'warn'); } rowT = 0; panel(); }
  function choose(v) { if (!N.on) { want0 = !!v; panel(); return; } if (!N.host || N.open || S.free === !!v) return; for (const p of N.list) p.k = p.d = 0; Net.share(); Net.say({ t: 'mode', v: v ? 1 : 0 }); mode(!!v); }
  function sky() { S.sky = Weather.sel(); if (N.host) Net.say({ t: 'sky', v: S.sky }); }

  /* ---------------- sortinin başı ve sonu ---------------- */
  function begin() {
    if (!N.on) { live = false; return; } live = true; duel = false; ep++; shots.length = 0; dents.clear(); inc.length = 0; zaps.length = 0; away = false; if (fallQ.length) { City.vanish(fallQ); fallQ = []; } roster(); if (them.size && !S.free) { duel = true; World.quiet(); } heaven();
    S.form = clamp(Save.opt.start || 0, 0, Forms.LIST.length - 1); field(S.form); show(true); rowT = 0; Net.say({ t: 'a', v: 0 });
    Hud.banner(N.open ? 'AÇIK ODA' : 'ODA ' + N.code, S.free ? 'Serbest dolaşma: düşman yok, kimse hasar almaz' : them.size ? them.size + 1 + ' oyuncu · ilk ' + WIN + ' vuruş kazanır' : 'Arkadaşın gelene kadar şehir senin', 'info');
  }
  function clean() { Pursuit.reset(); Sprint.reset(); for (const r of them.values()) forget(r); them.clear(); inc.length = 0; zaps.length = 0; shots.length = 0; S.hold = 0; S.by = S.last = null; me.alive = false; show(false); if (sndOn) { sndOn = false; Sfx.rival(0); } }
  /* Odadan çıkış: oyun tek başına sürer (dur: hangara dönülüyor) */
  function quit(stay) {
    want = null; S.net = 0; const was = live; live = false; if (N.on || N.busy) Net.leave(); S.note = ''; Save.net = null; Weather.follow(null); clean(); if (was && !stay) { Player.loadout(); if (World.free !== !!Save.opt.free) World.roam(Save.opt.free); else if (duel) World.wake(); Weather.change(); } duel = false; panel();
  }
  function lost(text) { const was = live; S.err = text; quit(!was); if (was) Hud.banner('BAĞLANTI KOPTU', 'Oyun tek başına sürüyor', 'warn'); panel(); }
  function jumped() { ep++; }
  function still(on) { if (!live || on === away) return; away = on; awayAt = T(); Net.say({ t: 'a', v: on ? 1 : 0 }); if (N.on) send(); }
  function key() { Hud.banner('ÇEVRİMİÇİ SORTİ', 'Odadayken üsse dönülmez', 'info'); Sfx.deny(); }

  /* ---------------- her kare ---------------- */
  /* Oyunun durumundan bağımsız: paketleri yolla, oda hazırsa sortiyi başlat */
  function frame() { if (N.on) Net.flush(); Pursuit.frame(); if (want && N.on && !['busy', 'boot', 'dead'].includes(Game.state)) { const w = want; want = null; Save.net = LEVELS; if (!Game.online(S.sec, w.back ? () => { begin(); setTimeout(() => { if (Game.state === 'play') Game.pause(); }, 0); } : begin, w.text)) want = w; } }
  /* Dünya güncellenmeden önce: öteki oyuncuların yeri ve vekil hedefleri */
  function tick(dt) {
    if (!live) return; beat(dt); const P = Player, now = T(), b = Twin.BOX[P.form], dom = P.form ? Forms.LIST[P.form].dom : 'air'; me.alive = P.alive; me.x = P.x; me.y = P.y + b[2]; me.z = P.z; me.vx = P.vx; me.vy = P.vy; me.vz = P.vz; me.r = b[0]; me.K.h = b[1]; me.K.sea = dom === 'sea'; me.K.air = dom === 'air'; if (P.alive && !Sprint.on) S.form = P.form; P.safe = false;
    turn(); if (!live) return;
    const fight = them.size > 0 && !S.free; if (fight !== duel && !Sprint.on) { duel = fight; if (duel) { World.quiet(); Hud.banner('DÜELLO', 'İlk ' + WIN + ' vuruşa ulaşan turu kazanır', 'warn'); Sfx.threat(); } else if (!S.free) { World.wake(); Hud.banner('ODA BOŞALDI', 'Şehrin düşmanları geri döndü', 'info'); } }
    if (S.net > 0) S.net -= dt; for (const r of them.values()) {
      sample(r, dt); if (r.prox.tang > 0) r.prox.tang -= dt; if (Sprint.on) Sprint.lead(r); if (r.ramT > 0) r.ramT -= dt; if (r.shT > 0) r.shT -= dt; const e = r.prox; e.pal = S.free; const stale = now - r.old > 3000; r.stale = stale; const on = r.seen && r.alive && !(stale && !r.away); r.on = on;
      if (on && !r.race) { const k = Twin.BOX[r.form], F = Forms.LIST[r.form], d2 = r.form ? F.dom : 'air'; e.x = r.x; e.y = r.y + k[2]; e.z = r.z; e.vx = r.vx; e.vy = r.vy; e.vz = r.vz; e.ndl = r.form === 11 ? Agoren.glow(e.suit) : r.form === 12 ? Safak.glow(e.suit2, true) : null; e.r = k[0]; e.K.h = k[1]; e.K.air = d2 === 'air'; e.K.sea = d2 === 'sea'; e.hp = r.hp; e.yaw = r.yaw; e.fx = -r.bx; e.fz = -r.bz; if (!e.alive || !World.ents.includes(e)) { e.alive = true; if (!World.ents.includes(e)) World.ents.push(e); } } else e.alive = false;
      const Q = r.shots; if (Q.length) { Q.sort((p, q) => p.t - q.t); while (Q.length && Q[0].t <= (r.t || 0)) { const s = Q.shift(); if (r.t - s.t < 900) fire(r, s); } }
      /* sokaktaki arabalar öteki oyuncunun aracından da savrulur */
      if (on && r.form > 0 && r.form < 4 && r.sp > 1.5 && Math.hypot(r.x - P.x, r.z - P.z) < 420) { World.ghost(e); const car = r.form === 1; TR.x = r.x; TR.y = r.y - (car ? 0.47 : 1.5); TR.z = r.z; TR.yaw = r.yaw; TR.vx = r.vx; TR.vz = r.vz; Traffic.shove(TR, car ? 1 : 1.8, car ? 2.3 : 3.6, car ? 1350 : 30000, noop); if (!car) Traffic.crush(r.x, TR.y, r.z, -r.bx, -r.bz, 1.8, 3.5, r.vx, r.vz); World.ghost(null); }
    }
    for (let i = inc.length - 1; i >= 0; i--) { const q = inc[i]; if (q.o.t === q.t || q.o.life < 0) inc.splice(i, 1); else q.t = q.o.t; } if (inc.length && P.alive) { warnT -= dt; if (warnT <= 0) { let d = 1e9; for (const q of inc) d = Math.min(d, Math.hypot(q.o.x - P.x, q.o.y - P.y, q.o.z - P.z)); warnT = clamp(d / 1400, 0.09, 0.4); Sfx.warn(); } }
    sendT += dt; hitT += dt; dentT += dt; if (hitT > 0.08) { hitT = 0; flushHits(); } if (dentT > 0.3) { dentT = 0; flushDents(); } if (sendT >= (away && !Sprint.own ? 0.25 : STEP) - 0.004) { sendT = Math.max(0, sendT - STEP) % STEP; send(); }
    Sprint.tick(dt); if (!live) return; if (!Sprint.on) engine(); rowT -= dt; if (rowT <= 0) { rowT = 0.5; rows(); } if (feedT > 0) { feedT -= dt; if (feedT <= 0) trim(); }
  }
  const TR = { x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0 }, noop = () => {};
  /* En yakın oyuncunun motor sesi */
  function engine() { let b = null, bd = 130; const c = Gfx.camera; for (const r of them.values()) if (r.on && r.far < bd) { bd = r.far; b = r; } if (!b) { if (sndOn) { sndOn = false; Sfx.rival(0); } return; } sndOn = true; _v.set(b.x, b.y, b.z).applyMatrix4(c.matrixWorldInverse); const v = b.sp; Sfx.rival(Math.pow(1 - bd / 130, 2), b.form === 1 ? clamp(0.3 + (v / 14 % 1) * 0.6, 0.25, 1) : clamp(0.2 + v / 90, 0.2, 1), _v.x / (Math.abs(_v.z) + 6), b.form === 1 ? 'car' : 'boat'); }
  /* Çizimden hemen önce: kopyalar yerine konur */
  function draw(dt) {
    if (!live) return; const c = Gfx.camera.position; for (const r of them.values()) {
      for (const k in r.pup) if (Number(k) !== r.form || !r.on) r.pup[k].root.visible = false; if (!r.on) continue; let t = r.pup[r.form]; if (!t) { t = r.pup[r.form] = Twin.make(r.form, r.c, r.look); r.fresh = true; } r.far = Math.hypot(r.x - c.x, r.y - c.y, r.z - c.z); if (!t.root.visible) r.fresh = true; t.root.visible = true; t.shade(r.far < 170); World.ghost(r.prox); try { t.draw(r, dt); } finally { World.ghost(null); }
    }
    if (S.net > 0 && me.alive && !Forms.insideOn) { me.tang = S.net; World.cocoon(me); } Salinim.guests(dt); Ikiyuz.guests(dt); for (let i = zaps.length - 1; i >= 0; i--) { const z = zaps[i]; z.t -= dt; if (z.t <= 0) { zaps.splice(i, 1); continue; } const k = z.t / 0.09, c = z.c; if (z.fat) { const q = Math.min(1, k); World.laser(z.x, z.y, z.z, z.dx, z.dy, z.dz, z.l, 0.62, c.r * 1.4 * q, c.g * 1.4 * q, c.b * 1.4 * q, 9); World.laser(z.x, z.y, z.z, z.dx, z.dy, z.dz, z.l, 0.15, c.r * 7 * q, c.g * 7 * q, c.b * 7 * q, 9); World.laser(z.x, z.y, z.z, z.dx, z.dy, z.dz, z.l, 0.055, 14 * q, 13 * q, 11 * q, 9); } else if (c) World.laser(z.x, z.y, z.z, z.dx, z.dy, z.dz, z.l, z.w, c.r * 9 * k, c.g * 9 * k, c.b * 9 * k); else World.laser(z.x, z.y, z.z, z.dx, z.dy, z.dz, z.l, 0.5, 1.2 * k, 9 * k, 4.5 * k); }
  }

  /* ---------------- gösterge ---------------- */
  function hud(HK, small) {
    if (!live) return; const cam = Gfx.camera, W = HK.W, H = HK.H; Sprint.hud(HK, small); if (Sprint.on) { for (const r of them.values()) if (r.on && r.race) Sprint.tag(HK, r); return; }
    for (const r of them.values()) {
      if (!r.on) continue; const top = r.y + (r.form === 6 ? 10 : r.form === 10 ? 9.5 : r.form === 7 ? 5 : r.form > 10 ? 1.9 : 3.6), d = Math.hypot(r.x - Player.x, r.y - Player.y, r.z - Player.z), ds = d < 950 ? Math.round(d / 10) * 10 + ' m' : (d / 1000).toFixed(1).replace('.', ',') + ' km';
      if (HK.view(r.x, top, r.z) && HK.sx > 24 && HK.sx < W - 24 && HK.sy > 30 && HK.sy < H - 30) {
        const x = HK.sx, y = HK.sy - 16; HK.txt(r.name, x, y - 12, r.col, HK.F_TXT); const w = 46; if (!S.free) { HK.rect(x - w / 2 - 1, y - 2, w + 2, 5, 'rgba(0,0,0,.55)'); HK.rect(x - w / 2, y - 1, w * r.hp / 100, 3, r.inv || r.away ? '#cfd6dc' : r.hp > 50 ? '#7fe08a' : r.hp > 25 ? '#ffc914' : '#ff5a48'); } HK.txt(r.race ? 'YARIŞTA' : r.away ? 'MOLA' : r.stale ? '…' : r.inv && !S.free ? 'KORUMALI' : ds, x, y + (S.free ? 4 : 11), '#f4f1e8', HK.F_TXT);
      } else if (!r.race) {
        _v.set(r.x, top, r.z).applyMatrix4(cam.matrixWorldInverse); let ux = _v.x, uy = -_v.y; const l = Math.hypot(ux, uy) || 1; ux /= l; uy /= l; if (l < 0.001) { ux = 0; uy = 1; } const rx = W / 2 - (Input.touch && (W >= 700 || W > H) ? 222 : 52), ry = H / 2 - (Input.touch && W < 700 && H > W ? 262 : 84), k = 1 / Math.max(Math.abs(ux) / rx, Math.abs(uy) / ry), x = W / 2 + ux * k, y = H / 2 + uy * k;
        for (const s of [-1, 1]) HK.line(x, y, x - ux * 13 - uy * 8 * s, y - uy * 13 + ux * 8 * s, 3, r.col); HK.txt(ds, x - ux * 32, y - uy * 24, r.col, HK.F_TXT);
      }
    }
    if (inc.length && Player.alive && HK.time * 5 % 2 < 1.3) { let d = 1e9; for (const q of inc) d = Math.min(d, Math.hypot(q.o.x - Player.x, q.o.y - Player.y, q.o.z - Player.z)); HK.rect(W / 2 - 118, H * 0.39 - 17, 236, 34, 'rgba(8,10,12,.72)'); HK.txt('FÜZE GELİYOR · ' + Math.round(d / 10) * 10 + ' m', W / 2, H * 0.39, '#ff7a68', HK.F_BIG); }
    if (S.hold > 0) HK.txt('Yeni tur ' + Math.ceil(S.hold), W / 2, H * 0.3, '#ffc914', HK.F_BIG);
  }
  const form = (i) => (Forms.LIST[i] ? Forms.LIST[i].short || Forms.LIST[i].name : '');
  const esc = (s) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function order() { return N.list.slice().sort((a, b) => b.k - a.k || a.d - b.d || a.o - b.o); }
  function rows() {
    const el = $('odaList'); document.body.classList.toggle('duello', live && duel); if (!el) return; if (live) roster(); if (!live) { el.innerHTML = ''; return; } let h = '<div class="oda-h"><span>' + (N.open ? 'AÇIK ODA' : 'ODA <b>' + N.code + '</b>') + '</span><i>' + (S.free ? 'SERBEST' : duel ? 'İLK ' + WIN : 'TEK BAŞINA') + '</i></div>';
    for (const p of order()) { const r = them.get(p.s), my = p.s === N.slot; h += '<div class="oda-r' + (my ? ' ben' : '') + '"><u style="background:' + Twin.COLORS[p.c] + '"></u><span>' + esc(nameOf(p)) + (my ? '<em>sen</em>' : r && r.rc ? '<em>yarışta</em>' : r && r.away ? '<em>mola</em>' : '') + '</span>' + (p.w ? '<s>' + '★'.repeat(Math.min(3, p.w)) + (p.w > 3 ? p.w : '') + '</s>' : '') + (S.free ? '<i>' + esc(form(my ? Player.form : r ? r.form : -1)) + '</i>' : '<b>' + p.k + '</b>') + '</div>'; } if (h !== rows.h) { rows.h = h; el.innerHTML = h; }
  }
  /* Olay satırları: kim kimi vurdu, kim geldi, kim gitti */
  function feed(a, f) { const el = $('odaFeed'); if (!el || !a[0]) return; const d = document.createElement('div'), sp = (o) => '<b style="color:' + o.col + '">' + esc(o.name) + '</b>'; d.innerHTML = sp(a[0]) + ' ' + a[1] + (a[2] ? ' ' + sp(a[2]) : '') + (f >= 0 && a[2] && Forms.LIST[f] ? ' <i>' + esc(Forms.LIST[f].short || Forms.LIST[f].name) + '</i>' : ''); d.dataset.t = T(); el.appendChild(d); while (el.children.length > 5) el.firstChild.remove(); feedT = 1; }
  function trim() { const el = $('odaFeed'), n = T(); if (!el) return; for (const c of [...el.children]) if (n - Number(c.dataset.t) > 6500) c.remove(); feedT = el.children.length ? 1 : 0; }
  function show(on) { const a = $('odaList'), b = $('odaFeed'); if (a) a.hidden = !on; if (b) { b.hidden = !on; b.textContent = ''; } rows.h = ''; document.body.classList.toggle('oda', on); if (!on) document.body.classList.remove('duello'); }

  /* ---------------- kimlik ve pencere ---------------- */
  function ident() { let o = Save.opt.net; if (!o || !Array.isArray(o.n)) { o = Save.opt.net = { c: Math.floor(Math.random() * 8), n: [Math.floor(Math.random() * A1.length), Math.floor(Math.random() * A2.length), 0] }; Save.saveOpt(); } return { c: o.c, n: o.n.slice(0, 3), l: Look.code() }; }
  /* Görünümünü oyun içinde değiştiren herkese duyurur */
  function restyle() { if (!N.on) return; const l = Look.code(), p = Net.me; if (!p || p.l === l) return; p.l = l; Net.say({ t: 'l', v: l }); }
  let panel = () => {};
  const API = {
    S, N, me, them, WIN, COLORS: Twin.COLORS, FAC, nameOf, ident, order, tick, frame, draw, hud, shot, hit, snare, dent, fell, raised, blame, restyle, died, down, jumped, still, key, sky, quit, begin, feed, field, sync: () => panel(),
    onPanel(f) { panel = f; }, cancel() { S.err = ''; quit(true); }, create() { S.err = ''; return Net.create(); }, join(c) { S.err = ''; return Net.join(c); }, quick() { S.err = ''; return Net.quick(API.pick); }, choose, get pick() { return want0 === null ? !!Save.opt.free : want0; }, get crew() { return live && them.size > 0; },
    get clk() { return clk; }, get on() { return live; }, get duel() { return live && duel; }, get wait() { return N.busy || !!want; }, get able() { return Net.able(); }, get inc() { return inc.length; }
  };
  return API;
})();

/* Özel odada dönüşümlü takip. Yakalama kararını yalnız oda sahibi verir. */
const Pursuit = (() => {
  const N = Net.N, O = Online;
  const label = ['', 'POLİSLER KAZANDI', 'KAÇAK KURTULDU', 'TUR İPTAL'];
  let round = null, turn = 0, last = 0, next = 0, display = 0;
  const hud = () => document.getElementById('pursuitHud');
  function reset() {
    round = null; last = next = display = 0;
    if (hud()) hud().hidden = true;
  }
  function send() {
    Net.say({ t: 'pursuit', runner: round.runner, end: round.end, lock: round.lock, result: round.result });
  }
  function receive(from, m) {
    if (N.host || N.open || from !== Net.hostSlot || !Number.isInteger(m.runner) ||
        !Number.isFinite(m.end) || !Number.isFinite(m.lock) || ![0,1,2,3].includes(m.result)) return;
    round = { runner: m.runner, end: m.end, lock: m.lock, result: m.result, host: from };
    display = 0;
  }
  function finish(result) {
    round.result = result; round.end = Net.now() + 5500; send(); display = 0;
  }
  function toggle() {
    if (!N.host || N.open) return;
    if (round && !round.result) { finish(3); return; }
    if (!O.crew || Sprint.S.call || Sprint.running() || N.list.length < 2) return;
    O.choose(true);
    const players = N.list.slice().sort((a,b) => a.o - b.o);
    round = { runner: players[turn++ % players.length].s, end: Net.now() + 100000, lock: 0, result: 0, host: N.slot };
    last = Net.now(); next = last + 250; display = 0; send();
  }
  function actor(slot) {
    const a = slot === N.slot ? O.me : O.them.get(slot);
    return a && a.alive && !a.stale ? a : null;
  }
  function distance(a,b) { return a && b ? Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z) : Infinity; }
  function frame() {
    if (!round) return;
    const now = Net.now(), left = round.end - now;
    if (!N.on || round.host !== Net.hostSlot || (round.result && left <= 0)) { reset(); return; }
    const runner = actor(round.runner), mine = round.runner === N.slot;
    let near = Infinity, target = null;
    for (const p of N.list) if (p.s !== round.runner) {
      const cop = actor(p.s), d = distance(cop, runner);
      if (d < near) { near = d; target = cop; }
    }
    if (N.host && !round.result) {
      const dt = Math.max(0, now - last); last = now;
      if (N.list.length < 2 || !N.list.some(p => p.s === round.runner) || !O.S.free || Sprint.running()) finish(3);
      else if (left <= 0) finish(2);
      else {
        round.lock = left <= 90000 && near <= 25 && dt < 500 ? round.lock + Math.min(dt, 90000-left) : 0;
        if (round.lock >= 3000) finish(1);
        else if (now >= next) { send(); next = now + 250; }
      }
    }
    if (now < display) return;
    display = now + 100;
    const el = hud(); if (!el) return;
    el.hidden = false;
    const goal = mine ? target : runner, d = distance(O.me, goal);
    let hint = 'Hedef aranıyor';
    if (Number.isFinite(d)) {
      const v = new THREE.Vector3(goal.x,goal.y,goal.z).applyMatrix4(Gfx.camera.matrixWorldInverse);
      const arrow = '↑↗→↘↓↙←↖'[(Math.round(Math.atan2(v.x,-v.z)*4/Math.PI)+8)%8];
      hint = arrow + ' ' + Math.round(d) + ' m';
    }
    const time = left > 90000 ? 'Hazır ' + Math.ceil((left-90000)/1000) : Math.max(0, Math.ceil(left/1000)) + ' sn';
    el.textContent = label[round.result] || (mine ? 'KAÇAK' : 'POLİS') + ' · ' + time + ' · ' + hint + ' · %' + Math.min(100,Math.floor(round.lock/30));
    el.style.borderColor = mine ? '#ff975c' : '#68d6ff';
  }
  return { toggle, receive, frame, reset, get active() { return !!round && !round.result; } };
})();
