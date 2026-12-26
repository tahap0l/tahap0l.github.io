'use strict';
/* Takip: sortide şehirde olay çıkaran arabanın peşine Sürü'nün şoförsüz takipçileri, serbest dolaşmada hangi makinede olursan ol polis düşer.
   Yol ağında kovalama, önünü kesme, barikat, kıstırma. Kaçak araçlar ve destek ekipleri de aynı sürüş modelini kullanır (c.ai kararlarını verir).
   Görüş hüzmeleri binalarda kesilir: gözden kaybolan izini kaybettirir, görünmeden başka makineye dönüşen tanınmaz */

const Chase = (() => {
  const { N, PITCH, HALF } = City, MAX = 8, HW = 1.0, HL = 2.45, M = 1700, IY = M * 2.2, G = 9.81, FOV = 0.56, RAYS = 21, ROAD = 8.5, CROWD = [0, 2, 3, 4, 5, 6];
  const S = { on: false, ev: false, heat: 0, lv: 0, seen: false, grace: 0, lost: 0, need: 9, t: 0, gap: 0, near: 1e9, bust: 0, form: 1, downs: 0, blk: 0, ping: 0, pop: 0, lx: 0, lz: 0, lvx: 0, lvz: 0, cb: null };
  const L = [], rnd = (a, b) => a + Math.random() * (b - a), at = (k) => -HALF + k * PITCH, line = (u) => clamp(Math.round((u + HALF) / PITCH), 0, N), wrap = (a) => Forms.wrap(a);
  const inCity = (x, z, m) => Math.abs(x) < HALF + (m || 12) && Math.abs(z) < HALF + (m || 12);
  const all = () => { L.length = 0; for (const e of World.ents) if (e.alive && e.K.chase && e.c) L.push(e); return L; };
  const HEAVY = { 2: 1, 3: 1, 6: 1, 10: 1 }, cops = () => World.calm, foot = (P) => P.form === 11 && P.y < 3.5;      // foot: yerdeki kahraman; arabalar önünde durur

  /* ---------------- alarm ---------------- */
  /* Arabayla çıkarılan olay: k kadar kızışır, 1'e varınca takip başlar */
  function crime(k) {
    const P = Player, pol = cops(); if (!World.active || Events.on || !P.alive || !inCity(P.x, P.z, pol ? 60 : 0)) return; if (pol) { if (P.zone || P.auto || !(k = Polis.offence(k))) return; } else if (P.safe || P.form !== 1 || (World.S && World.S.quiet)) return;
    S.heat = Math.min(5.95, S.heat + k * (S.on ? 0.55 : 1)); if (!S.on && S.heat >= 1) start(1);
  }
  function start(lv, ev) {
    Object.assign(S, { on: true, ev: !!ev, lv, heat: Math.max(S.heat, lv), seen: false, grace: 0, lost: 0, need: 8 + lv * 1.6, t: 0, gap: 0, near: 1e9, bust: 0, form: Player.form, downs: 0, blk: 12, ping: 0, pop: 0, lx: Player.x, lz: Player.z, lvx: 0, lvz: 0, hush: 0, ro: 0 });
    if (!ev) { const pol = cops(); if (pol) Polis.begin(); Hud.banner(pol ? 'POLİS PEŞİNDE' : 'TAKİP BAŞLADI', pol && Polis.FLY[P0().form] ? 'Binaların arasına gir ya da uzaklaş' : 'Görüşlerinden çık ya da görünmeden dönüş', 'warn'); Sfx.threat(); Pads.rumble(0.4, 0.4, 260); }
  }
  const P0 = () => Player;
  /* Kaçtı: gözden kayboldu ya da kılık değiştirdi */
  function escape(form) {
    const lv = S.lv, p = Math.round(150 * lv * (form ? 1.6 : 1) / 10) * 10; World.bonus(p); Sfx.mission(); Pads.rumble(0.3, 0.3, 200); if (S.cb) S.cb('escape', lv);
    Hud.banner(form ? 'TANINMADIN' : 'İZİNİ KAYBETTİRDİN', (form ? 'Kılık değiştirmek işe yaradı · +' : 'Takip bitti · +') + fmtNum(p) + ' puan', 'good'); for (const e of all()) { e.c.mode = 'leave'; e.c.goal = null; } Polis.S.quiet = 8;
    if (S.ev) { S.lost = 0; S.need = 8 + lv * 1.6; S.gap = 3.5; S.hush = 3.5; } else { S.on = false; S.heat = 0; S.lv = 0; Sfx.rival(0); }
  }
  function stop() { if (S.on) Sfx.rival(0); S.on = S.ev = false; S.heat = S.lv = S.bust = 0; S.seen = false; S.cb = null; }

  /* ---------------- ortaya çıkma ---------------- */
  /* Oyuncunun görmediği bir kavşak; ahead: gidiş yönünün önünde */
  function spot(lo, hi, ahead) {
    const P = Player, cd = Gfx.camera.matrixWorld.elements, sp = Math.hypot(P.vx, P.vz), ux = sp > 4 ? P.vx / sp : P.fx, uz = sp > 4 ? P.vz / sp : P.fz; let best = null, bs = -1e9;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      const x = at(i), z = at(j), dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < lo || d > hi) continue; const f = (dx * ux + dz * uz) / d, front = -(cd[8] * dx + cd[10] * dz) / d;
      if (front > 0.35 && d < 260 && !City.segmentHit(P.x, P.y + 1.6, P.z, x, 1.4, z)) continue; let s = rnd(0, 0.7) + (ahead ? f * 1.4 : -Math.abs(f + 0.4) * 0.8); for (const e of L) if (Math.hypot(e.x - x, e.z - z) < 30) s -= 3; if (s > bs) { bs = s; best = { x, z }; }
    }
    return best;
  }
  /* kind: takip, polis ya da kacak; name, col: trafik kalıbı ve boyası (takipçinin kendi gövdesi vardır) */
  function add(x, z, yaw, v, mode, kind, name, col) {
    if (!kind) kind = cops() ? 'polis' : 'takip'; if (kind === 'polis' && !name) name = Math.random() < 0.64 ? 'polis' : 'polisS'; const e = World.add(kind, x, City.floorAt(x, z), z, { yaw, vx: -Math.sin(yaw) * v, vz: -Math.cos(yaw) * v }); e.maxHp = e.hp = kind === 'takip' ? 90 : name === 'polisS' ? 170 : 130;
    e.c = { mode: mode || 'chase', role: 0, st: 0, vt: v, w: 0, stun: 0, see: false, d: Math.hypot(x - Player.x, z - Player.z), lt: rnd(0, 0.1), lat: 0, side: Math.random() < 0.5 ? -1 : 1, off: rnd(-1, 1), stuck: 0, rev: 0, goal: null, sweep: rnd(0, 6), pit: 0, rol: 0, wh: 0, br: 0, a: 0, slip: 0, near: 1e9, nm: 0, dt: 0, wt: 0, min: 1e9, sk: [{ on: false }, { on: false }], fan: new Float32Array(RAYS), eye: 0, jam: 0 }; if (kind !== 'takip') e.c.car = Traffic.prop(name, col);
    L.push(e); return e;
  }
  function call(ahead) { const p = spot(ahead ? 150 : 105, ahead ? 330 : 250, ahead); if (!p) return null; const dx = Player.x - p.x, dz = Player.z - p.z, yaw = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? -Math.PI / 2 : Math.PI / 2) : (dz > 0 ? Math.PI : 0); return add(p.x, p.z, yaw, 15); }
  /* Barikat: gidiş yolundaki kavşağı iki araçla kapatır */
  function block() {
    const P = Player, sp = Math.hypot(P.vx, P.vz); if (sp < 16) return false; const ns = Math.abs(P.vz) > Math.abs(P.vx), dir = Math.sign(ns ? P.vz : P.vx), off = ns ? P.x - at(line(P.x)) : P.z - at(line(P.z)); if (Math.abs(off) > ROAD) return false;
    const k = Math.floor(((ns ? P.z : P.x) + dir * (150 + sp * 1.2) + HALF) / PITCH + 0.5); if (k < 1 || k >= N) return false; const cx = ns ? at(line(P.x)) : at(k), cz = ns ? at(k) : at(line(P.z)); if (Math.hypot(cx - P.x, cz - P.z) < 120) return false;
    for (const s of [-1, 1]) add(cx + (ns ? s * 3.4 : 0), cz + (ns ? 0 : s * 3.4), ns ? s * Math.PI / 2 + 0.12 : (s > 0 ? Math.PI : 0) + 0.12, 0, 'block'); Hud.banner('BARİKAT', 'Önünü kestiler, dön ya da yar geç', 'warn'); return true;
  }

  /* ---------------- yol ağı ---------------- */
  const R = { ax: 0, az: 0, bx: 0, bz: 0 }, ST = [], EN = [];
  function ends(out, x, z, pad) {
    out.length = 0; const i = line(x), j = line(z), ns = Math.abs(x - at(i)) < ROAD + pad, ew = Math.abs(z - at(j)) < ROAD + pad; if ((ns && ew) || (!ns && !ew)) { out.push([i, j]); return ns && ew; }
    if (ns) { const q = clamp(Math.floor((z + HALF) / PITCH), 0, N - 1); out.push([i, q], [i, q + 1]); } else { const q = clamp(Math.floor((x + HALF) / PITCH), 0, N - 1); out.push([q, j], [q + 1, j]); } return false;
  }
  function next(i, j, b, fx, fz) { const di = Math.sign(b[0] - i), dj = Math.sign(b[1] - j); if (di && dj) return Math.abs(fx) > Math.abs(fz) ? [i + di, j] : [i, j + dj]; return [i + di, dj && !di ? j + dj : j]; }
  /* Hedefe giden sıradaki iki nokta: R.a, R.b */
  function route(e, tx, tz, v) {
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw), cross = ends(ST, e.x, e.z, 0); ends(EN, tx, tz, 3); let ba = ST[0], bb = EN[0], bs = 1e18;
    for (const a of ST) for (const b of EN) { const ax = at(a[0]), az = at(a[1]), d = Math.hypot(ax - e.x, az - e.z); let s = d + (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) * PITCH + Math.hypot(at(b[0]) - tx, at(b[1]) - tz); if (d > 5 && ((ax - e.x) * fx + (az - e.z) * fz) / d < -0.2) s += 40 + v * 5; if (s < bs) { bs = s; ba = a; bb = b; } }
    let i = ba[0], j = ba[1], done = false; const step = () => { if (i === bb[0] && j === bb[1]) { done = true; return [tx, tz]; } const q = next(i, j, bb, fx, fz); i = q[0]; j = q[1]; return [at(i), at(j)]; };
    let a = [at(i), at(j)]; if (cross || Math.hypot(a[0] - e.x, a[1] - e.z) < 11 + v * 0.22) a = step(); const b = done ? a : step(); R.ax = a[0]; R.az = a[1]; R.bx = b[0]; R.bz = b[1];
  }
  /* Öndeki araçlardan kaçınma: gidiş yönüne göre yana kayma (sağ +) */
  const OB = []; for (let i = 0; i < 14; i++) OB.push([0, 0, 0]);
  function dodge(e, c, ux, uz, v, road) {
    const rx = -uz, rz = ux, reach = 11 + v * 1.05; let n = 0; const push = (o, hw, hl, ov, yaw) => { if (n >= 14) return; const dx = o.x - e.x, dz = o.z - e.z, f = dx * ux + dz * uz, s = dx * rx + dz * rz; if (f < 1.5 || f > reach || Math.abs(s) > 11 || v - ov < 1.5) return; const al = Math.abs(Math.sin(yaw) * ux + Math.cos(yaw) * uz), q = OB[n++]; q[0] = s; q[1] = hl + (hw - hl) * al; q[2] = Math.max(0.05, (f - 4) / (v - ov)); };
    Traffic.near(e.x + ux * reach * 0.5, e.z + uz * reach * 0.5, reach * 0.6, (o) => { if (o.y < 3) push(o, o.t.hw, o.t.hl, o.st === 'drive' ? -(Math.sin(o.yaw) * ux + Math.cos(o.yaw) * uz) * o.v : 0, o.yaw); }); for (const o of L) if (o !== e) push(o, HW, HL, o.vx * ux + o.vz * uz, o.yaw); if (c.ai && e.kind === 'polis' && Player.agl < 4) push(Player, 1.1, 2.5, Player.vx * ux + Player.vz * uz, Math.atan2(-Player.fx, -Player.fz));
    let best = 0, bc = 1e9; for (let s = -7; s <= 7; s++) { let q = Math.abs(s - c.lat) * 0.3 + Math.abs(s - c.off) * 0.2 + (road !== null && Math.abs(road + s) > 7.4 ? 7 : 0); for (let k = 0; k < n; k++) { const o = OB[k], ov = o[1] + HW + 0.4 - Math.abs(o[0] - s); if (ov > 0) q += 8 / (o[2] + 0.3) * Math.min(1, ov); } if (q < bc) { bc = q; best = s; } } return best;
  }

  /* ---------------- sürüş kararı ---------------- */
  /* (tx, tz) noktasına git: direct ise dümdüz, değilse yoldan. c.st ve c.vt yazılır */
  function nav(e, c, tx, tz, vmax, direct, dt) {
    const v = Math.hypot(e.vx, e.vz), Ld = clamp(7 + v * 0.55, 8, 32); let px, pz, road = null, lim = vmax;
    if (direct) { const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, Ld / d); px = e.x + dx * k; pz = e.z + dz * k; }
    else {
      route(e, tx, tz, v); const d1 = Math.hypot(R.ax - e.x, R.az - e.z) || 1e-3, ex = R.bx - R.ax, ez = R.bz - R.az, d2 = Math.hypot(ex, ez), ux = (R.ax - e.x) / d1, uz = (R.az - e.z) / d1;
      if (d1 >= Ld || d2 < 0.5) { const k = Math.min(1, Ld / d1); px = e.x + ux * d1 * k; pz = e.z + uz * d1 * k; } else { const k = Math.min(1, (Ld - d1) / d2); px = R.ax + ex * k; pz = R.az + ez * k; }
      if (d2 > 0.5) { const cs = (ux * ex + uz * ez) / d2; if (cs < 0.8) { const vc = cs < -0.5 ? 7.5 : 15.5; lim = Math.min(lim, Math.sqrt(vc * vc + 2 * 11 * Math.max(0, d1 - 8))); } }
      const ns = Math.abs(uz) > Math.abs(ux), o = ns ? e.x - at(line(e.x)) : e.z - at(line(e.z)); if (Math.abs(o) < ROAD + 4) road = ns ? -o * Math.sign(uz) : o * Math.sign(ux);
    }
    let ux = px - e.x, uz = pz - e.z, l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; c.dt -= dt; if (c.dt <= 0) { c.dt = 0.09; c.want = dodge(e, c, ux, uz, v, road); } c.lat = damp(c.lat, c.want || 0, 6, dt); px += -uz * c.lat; pz += ux * c.lat; ux = px - e.x; uz = pz - e.z; l = Math.max(4, Math.hypot(ux, uz));
    const al = wrap(Math.atan2(-ux, -uz) - e.yaw); if (Math.abs(al) > 1.15) lim = Math.min(lim, 9); else if (Math.abs(al) > 0.5) lim = Math.min(lim, 16); c.st = clamp(Math.atan(2 * Math.sin(clamp(al, -1.5, 1.5)) / l * 2.87), -0.6, 0.6); if (Math.abs(al) > 1.5) c.st = 0.6 * Math.sign(al); c.vt = lim;
  }
  /* Takipçi oyuncuyu görüyor mu */
  function look(e, c) {
    const P = Player, dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1; c.d = d; if (!P.alive || P.hidden || P.safe || P.y - e.y > 42 || c.mode === 'leave') return false; const f = -(dx * Math.sin(e.yaw + c.eye) + dz * Math.cos(e.yaw + c.eye)) / d;
    if (d > 13) { if (S.seen || S.lost < 1.2) { if (d > 190 || f < -0.35) return false; } else if (d > 80 || f < Math.cos(FOV)) return false; } return !City.segmentHit(e.x, e.y + 1.5, e.z, P.x, P.y + 0.7, P.z);
  }
  function think(e, c, dt) {
    if (c.ai) { c.ai(e, c, dt); c.see = false; return; } const P = Player, v = Math.hypot(e.vx, e.vz), V = 40 + S.lv * 4 + clamp((c.d - 60) * 0.12, 0, 12), hold = S.ev && Events.E.phase !== 'run'; c.stun = Math.max(0, c.stun - dt); c.nm = Math.max(0, c.nm - dt);
    c.lt -= dt; if (c.lt <= 0) { c.lt = 0.1; c.see = S.on && look(e, c); } const hot = S.on && (S.seen || S.lost < 2.2) && c.mode !== 'leave';
    c.sweep += dt; c.eye = damp(c.eye, hot ? clamp(wrap(Math.atan2(-(P.x - e.x), -(P.z - e.z)) - e.yaw), -1.2, 1.2) : Math.sin(c.sweep * 1.5) * 0.75, hot ? 9 : 4, dt);
    if (hold) { c.st = 0; c.vt = 0; return; }
    if (c.mode === 'block') { c.st = 0; c.vt = 0; c.wt += dt; c.min = Math.min(c.min, c.d); if (c.d < 15 || c.d > c.min + 22 || c.wt > 14 || !S.on) { c.mode = S.on ? 'chase' : 'leave'; c.wt = 0; } return; }
    if (c.rev > 0) { c.rev -= dt; c.vt = -8; c.st = -0.5 * c.side; return; }
    if (c.mode === 'leave') { if (!c.goal || Math.hypot(c.goal.x - e.x, c.goal.z - e.z) < 20) c.goal = far(e, 300); nav(e, c, c.goal.x, c.goal.z, 20, false, dt); return; }
    if (hot) {
      const sp = Math.hypot(P.vx, P.vz), age = S.lost, X = S.lx + S.lvx * Math.min(age, 1.6), Z = S.lz + S.lvz * Math.min(age, 1.6), d = Math.hypot(X - e.x, Z - e.z), clear = d < 170 && open(e, X, Z, d); c.goal = null; if (clear && HEAVY[P.form] && d < 30) { c.st = 0; c.vt = d < 17 ? -9 : 0; return; } if (clear && cops() && d < 40 && ((P.form === 1 && (sp < 6 || (sp < 17 && Car.S.thr < 0.15))) || (foot(P) && sp < 6))) { const q = d - 6.4 - (c.role % 3) * 0.5, w = sp < 2 ? 0 : sp * 0.85; if (q <= 0) { c.st = 0; c.vt = Math.max(0, w - 2); return; } nav(e, c, X, Z, clamp(q * 0.95 + w, 1.5, 20), true, dt); return; }
      if (clear) {
        const pf = sp > 5, ux = pf ? P.vx / sp : P.fx, uz = pf ? P.vz / sp : P.fz, tl = clamp(d / (v + 12), 0, 1.0), rx = -uz, rz = ux; let tx = X + S.lvx * tl, tz = Z + S.lvz * tl, vt = sp + clamp((d - 3) * 0.5, 2.5, 18); const f = (e.x - P.x) * ux + (e.z - P.z) * uz;
        if (c.role === 1 || c.role === 2) { const s = c.role === 1 ? 1 : -1; c.ram = Math.abs(f - 1) < 3.5 && d < 7 ? (c.ram || 0) + dt : 0; if (sp > 9 && c.ram < 0.5) { tx += rx * s * 3.1 + ux * 3; tz += rz * s * 3.1 + uz * 3; vt = sp + clamp((2 - f) * 0.8, -5, 15); } }
        nav(e, c, tx, tz, Math.min(V, Math.max(7, vt)), true, dt); return;
      }
      let tx = X, tz = Z; if (c.role > 2 && sp > 13) { tx = clamp(X + S.lvx * 3.6, -HALF, HALF); tz = clamp(Z + S.lvz * 3.6, -HALF, HALF); } nav(e, c, tx, tz, V, false, dt); return;
    }
    /* arama: son görüldüğü yere, sonra genişleyen çemberde rastgele kavşaklara */
    if (!c.goal) c.goal = { x: S.lx + S.lvx * 2, z: S.lz + S.lvz * 2 }; else if (Math.hypot(c.goal.x - e.x, c.goal.z - e.z) < 16) c.goal = around(S.lx, S.lz, 90 + S.lost * 16); nav(e, c, c.goal.x, c.goal.z, S.lost < 6 ? 30 : 19, false, dt);
  }
  /* arada aracın geçebileceği açıklık var mı */
  function open(e, x, z, d) { if (d < 9) return true; const c = e.c; if ((c.ot = (c.ot || 0) - 1) > 0) return c.op; c.ot = 5; const ox = -(z - e.z) / d * 1.35, oz = (x - e.x) / d * 1.35; return (c.op = !City.segmentHit(e.x + ox, 0.9, e.z + oz, x + ox, 0.9, z + oz) && !City.segmentHit(e.x - ox, 0.9, e.z - oz, x - ox, 0.9, z - oz)); }
  /* Trafik sireni duyunca kenara çekilir */
  const siren = (x, z) => { for (const e of L) if (e.alive && e.c.mode === 'chase' && !e.c.ai) { const dx = x - e.x, dz = z - e.z, d2 = dx * dx + dz * dz; if (d2 < 900 || (d2 < 7000 && dx * e.vx + dz * e.vz > 0)) return true; } return false; };
  const around = (x, z, r) => { const a = rnd(0, TAU), d = rnd(0.35, 1) * r; return { x: at(line(clamp(x + Math.cos(a) * d, -HALF, HALF))), z: at(line(clamp(z + Math.sin(a) * d, -HALF, HALF))) }; };
  const far = (e, d) => { const dx = e.x - Player.x, dz = e.z - Player.z, l = Math.hypot(dx, dz) || 1; return around(clamp(e.x + dx / l * d, -HALF, HALF), clamp(e.z + dz / l * d, -HALF, HALF), 130); };

  /* ---------------- fizik ---------------- */
  function knock(e, c, nx, nz, px, pz, vn) { const cy = (pz - e.z) * nx - (px - e.x) * nz, j = 1.2 * vn / (1 / M + cy * cy / IY); e.vx += nx * j / M; e.vz += nz * j / M; c.w = clamp(c.w + cy * j / IY, -7, 7); c.stun = Math.max(c.stun, Math.min(1.3, (vn - 2) * 0.06)); }
  function crash(e, c, vn, px, pz, wall) {
    if (vn < 3) return; const k = clamp(1 - c.d / 180, 0, 1); if (k > 0) Sfx.thud(clamp(vn / 22, 0.1, 0.9) * k); Fx.sparks(px, e.y + 0.6, pz, 4 + Math.min(10, vn * 0.6), false); if (vn > 8) { Fx.debris(px, e.y + 0.8, pz, 5, 9, [0.1, 0.1, 0.11], 0.35); e.flash = 0.06; e.hp -= (vn - 7) * (wall ? 6 : 0.9); if (wall) c.wall = 2.5; if (e.hp <= 0) World.kill(e, S.on && c.d < 260); }
  }
  function step(e, dt) {
    const c = e.c; if (!c || dt <= 0) return; think(e, c, dt); const n = dt > 0.024 ? 2 : 1, h = dt / n, mu = (Gfx.preset.wet > 0.3 ? 1.3 : 1.55) * (c.stun > 0.25 ? 0.6 : 1), up = clamp(c.d / 45, 1, 1.7);
    for (let s = 0; s < n; s++) {
      const sn = Math.sin(e.yaw), cs = Math.cos(e.yaw); let vf = -e.vx * sn - e.vz * cs, vs = e.vx * cs - e.vz * sn; const dv = c.vt - vf, a = c.stun > 0.5 ? -Math.sign(vf) * 3 : dv > 0 ? Math.min(dv * 4, vf < -0.5 ? 12 : Math.max(1.6, 12.5 - vf * 0.13) * up) : Math.max(dv * 4, -7.4 * mu); c.a = a;
      const lat = Math.sqrt(Math.max(0.12, mu * mu - (a / G) * (a / G) * 0.45)) * G; vf += a * h; vs += clamp(-vs * 11, -lat, lat) * h; const top = lat / Math.max(3, Math.abs(vf)), wT = clamp(vf * Math.tan(c.st) / 2.87, -top, top), ac = (c.stun > 0 ? 3.5 : 18) * h; c.w += clamp(wT - c.w, -ac, ac); c.slip = Math.abs(vs);
      e.vx = -sn * vf + cs * vs; e.vz = -cs * vf - sn * vs; e.yaw = wrap(e.yaw + c.w * h); e.x += e.vx * h; e.z += e.vz * h; c.vf = vf; c.wh += vf * h / 0.37;
    }
    const gy = City.floorAt(e.x, e.z, e.y + 1), wet = !City.isLand(e.x, e.z, e.y + 1); if (wet) { Fx.splash(e.x, e.z, 2.2); Sfx.splash(0.8); World.kill(e, S.on); return; } c.lift = damp(c.lift || 0, 0, 5, dt); e.y = gy > e.y ? damp(e.y, gy, 18, dt) : Math.max(gy, e.y - 9 * dt);
    c.pit = damp(c.pit, clamp(c.a * 0.0045, -0.045, 0.04), 7, dt); c.rol = damp(c.rol, clamp(c.w * c.vf * 0.0042, -0.06, 0.06), 6, dt); c.br = c.a < -1.5 || Math.abs(c.vf) < 0.4 ? 1 : 0;
    /* binalar, ağaçlar, direkler */
    for (const z of [-1.5, 0, 1.5]) { const x0 = e.x + Math.sin(e.yaw) * z, z0 = e.z + Math.cos(e.yaw) * z, b = Forms.pushOut(x0, e.y + 0.8, z0, 1.02); if (!b || b.ny > 0.7) continue; const nx = b.nx, nz = b.nz, B = b.b; e.x += nx * b.d; e.z += nz * b.d; const vn = -(e.vx * nx + e.vz * nz); if (vn > 0) { knock(e, c, nx, nz, x0 - nx, z0 - nz, vn); if (vn > 10 && B) World.hurtBuilding(B, vn * 2); crash(e, c, vn, x0 - nx, z0 - nz, true); if (!e.alive) return; } }
    const sp = Math.hypot(e.vx, e.vz); City.smashNear(e.x - Math.sin(e.yaw) * 1.4, e.z - Math.cos(e.yaw) * 1.4, 1.1, (o) => { if (o.dead) return; if (sp > (o.hold || 5) * 0.8) { City.breakIt(o, e.vx, e.vz); e.vx *= 0.93; e.vz *= 0.93; if (o.hold > 8) { e.hp -= sp * 0.5; if (e.hp <= 0) World.kill(e, S.on); } } else if (o.hard) { const dx = e.x - o.x, dz = e.z - o.z, l = Math.hypot(dx, dz) || 1; e.x += dx / l * 0.1; e.z += dz / l * 0.1; e.vx *= 0.8; e.vz *= 0.8; } }); if (!e.alive) return;
    Traffic.shove(e, HW, HL, M, (nx, nz, px, pz, d, vn, sh) => { e.x += nx * d; e.z += nz * d; if (vn > 0.5) { knock(e, c, nx, nz, px, pz, vn * sh * 0.7); crash(e, c, vn * sh, px, pz, false); } }); if (!e.alive) return;
    for (const o of L) { if (o === e || !o.alive) continue; for (const p of [-1.35, 1.35]) for (const q of [-1.35, 1.35]) { const ax = e.x + Math.sin(e.yaw) * p, az = e.z + Math.cos(e.yaw) * p, dx = ax - o.x - Math.sin(o.yaw) * q, dz = az - o.z - Math.cos(o.yaw) * q, d = Math.hypot(dx, dz); if (d > 2.1 || d < 1e-3) continue; const nx = dx / d, nz = dz / d, k = (2.1 - d) * 0.25; e.x += nx * k; e.z += nz * k; o.x -= nx * k; o.z -= nz * k; const vn = -((e.vx - o.vx) * nx + (e.vz - o.vz) * nz); if (vn > 0.5) { knock(e, c, nx, nz, ax, az, vn * 0.5); knock(o, o.c, -nx, -nz, ax, az, vn * 0.5); if (vn > 6) crash(e, c, vn * 0.6, ax, az, false); if (!e.alive) return; } } }
    /* sıkışınca geri çık; uzakta ve görünmüyorsa yerini değiştir */
    if (c.mode !== 'block' && c.vt > 4 && sp < 1.4 && c.stun <= 0 && c.d > 6) { c.stuck += dt; if (c.stuck > 0.8) { c.stuck = 0; c.rev = 1.0; c.side = Math.sign(c.st) || c.side; c.jam++; } } else c.stuck = Math.max(0, c.stuck - dt * 0.5); if (sp > 9) c.jam = 0;
    if (c.mode !== 'block' && !c.own && (c.d > 430 || (c.jam > 2 && c.d > 60))) { const p = c.mode === 'leave' ? null : spot(110, 260, c.role > 2); if (p) { e.x = p.x; e.z = p.z; e.vx = e.vz = 0; c.jam = 0; c.goal = null; const dx = Player.x - p.x, dz = Player.z - p.z; e.yaw = Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? -Math.PI / 2 : Math.PI / 2) : (dz > 0 ? Math.PI : 0); } else if (c.mode === 'leave') e.alive = false; }
    if (c.mode === 'leave' && c.d > 150) { const m = Gfx.camera.matrixWorld.elements, dx = e.x - m[12], dz = e.z - m[14]; if (-(m[8] * dx + m[10] * dz) < 0 || City.segmentHit(m[12], m[13], m[14], e.x, 1.4, e.z)) e.alive = false; }
    trail(e, c, dt, sp);
    /* kıl payı sıyırma */
    if (S.on && S.seen && Player.form === 1 && c.nm <= 0 && !c.ai) { const rs = Math.hypot(e.vx - Player.vx, e.vz - Player.vz); if (c.d < 3.6 && rs > 13) c.pass = 0.35; if (c.pass > 0) { c.pass -= dt; if (c.hit) { c.pass = 0; c.nm = 2; } else if (c.pass <= 0) { c.nm = 4; Hud.popup(Player.x, Player.y + 2.2, Player.z, '+60', 'KIL PAYI'); World.points(60); if (S.cb) S.cb('miss', 0); } } } c.hit = false;
  }
  function trail(e, c, dt, sp) {
    const m = Gfx.camera.position, d2 = (e.x - m.x) ** 2 + (e.z - m.z) ** 2; if (d2 > 26000) { c.sk[0].on = c.sk[1].on = false; return; } const sl = c.slip > 1.6 && sp > 5 ? clamp(c.slip / 5, 0.25, 1) : c.a < -8 && sp > 12 ? 0.35 : c.a > 8 && sp < 9 && sp > 0.6 ? 0.4 : 0;
    for (let i = 0; i < 2; i++) { const s = i ? 0.84 : -0.84, x = e.x + Math.sin(e.yaw) * 1.42 + Math.cos(e.yaw) * s, z = e.z + Math.cos(e.yaw) * 1.42 - Math.sin(e.yaw) * s; Forms.Skid.add(c.sk[i], x, e.y, z, 0.14, sl * 0.6); if (sl > 0.3 && Math.random() < dt * 34) Gfx.smoke.emit(x, e.y + 0.2, z, e.vx * 0.2, 0.9, e.vz * 0.2, 1, 0.35, 2.4 + sl, 0.8, 0.8, 0.82, 0.12 + 0.12 * sl, 1.6, 0.5); }
    if (e.hp < 40 && Math.random() < dt * 22) Gfx.smoke.emit(e.x - Math.sin(e.yaw) * 1.6, e.y + 0.9, e.z - Math.cos(e.yaw) * 1.6, e.vx * 0.5, 2.2, e.vz * 0.5, 1.5, 0.5, 2.8, 0.09, 0.09, 0.1, 0.4, 1.2, -0.4);
  }

  /* Oyuncunun arabasıyla temas: cb(nx, nz, px, pz, derinlik, ux, uz, pay) → çarpma hızı */
  const H = {};
  function sat(ax, az, ay, aw, al, o) {
    const fa = [-Math.sin(ay), -Math.cos(ay)], ra = [Math.cos(ay), -Math.sin(ay)], fb = [-Math.sin(o.yaw), -Math.cos(o.yaw)], rb = [Math.cos(o.yaw), -Math.sin(o.yaw)], dx = ax - o.x, dz = az - o.z; let bd = 1e9;
    for (const n of [fa, ra, fb, rb]) { const s = dx * n[0] + dz * n[1], ov = al * Math.abs(fa[0] * n[0] + fa[1] * n[1]) + aw * Math.abs(ra[0] * n[0] + ra[1] * n[1]) + HL * Math.abs(fb[0] * n[0] + fb[1] * n[1]) + HW * Math.abs(rb[0] * n[0] + rb[1] * n[1]) - Math.abs(s); if (ov <= 0) return null; if (ov < bd) { bd = ov; const g = s < 0 ? -1 : 1; H.nx = n[0] * g; H.nz = n[1] * g; } }
    const cl = (px, pz, ox, oz, f, r, w, l) => { const u = clamp((px - ox) * f[0] + (pz - oz) * f[1], -l, l), v = clamp((px - ox) * r[0] + (pz - oz) * r[1], -w, w); return [ox + f[0] * u + r[0] * v, oz + f[1] * u + r[1] * v]; }, q1 = cl(ax, az, o.x, o.z, fb, rb, HW, HL), q2 = cl(o.x, o.z, ax, az, fa, ra, aw, al); H.d = bd; H.px = (q1[0] + q2[0]) / 2; H.pz = (q1[1] + q2[1]) / 2; return H;
  }
  function bump(x, y, z, yaw, hw, hl, m, cb) {
    for (const e of World.ents) {
      if (!e.alive || !e.K.chase || !e.c || e.lift > 0) continue; const dx = x - e.x, dz = z - e.z, rr = hl + HL + 1; if (dx * dx + dz * dz > rr * rr || y - e.y > 2 || e.y - y > 1.4) continue; const h = sat(x, z, yaw, hw, hl, e); if (!h) continue; const c = e.c, nx = h.nx, nz = h.nz, px = h.px, pz = h.pz, d = Math.min(h.d, 0.5), sh = M / (m + M), vi = cb(nx, nz, px, pz, d * 0.5, e.vx, e.vz, sh);
      e.x -= nx * d * 0.5; e.z -= nz * d * 0.5; c.hit = true; if (!(vi > 0)) continue; knock(e, c, -nx, -nz, px, pz, vi * m / (m + M)); if (c.mode === 'block') c.mode = 'chase'; if (vi < 1.2) continue;
      Sfx.thud(clamp(vi / 15, 0.15, 1)); Player.shake(clamp(vi / 20, 0.05, 0.9)); Pads.rumble(clamp(vi / 12, 0.2, 1), 0.6, 160); Ffb.hit(clamp(vi / 14, 0.15, 1), nx * Player.right.x + nz * Player.right.z); Fx.sparks(px, y, pz, 4 + Math.min(14, vi), false);
      if (vi > 4) { Player.damage((vi - 4) * 0.8, px, y, pz); e.hp -= (vi - 3) * (e.kind === 'kacak' ? 4.6 : 3.4); e.flash = 0.07; if (vi > 7) Fx.debris(px, y + 0.3, pz, 5, 9, [0.14, 0.14, 0.15], 0.3); if (e.hp <= 0) World.kill(e, true); }
    }
  }
  /* Saf dışı kalan takipçi: patlar, enkazı trafiğe karışır */
  function wreck(e, d) {
    if (e.kind === 'kacak') Polis.blown(e); const c = e.c; Fx.explosion(e.x, e.y + 1, e.z, 1.7); Fx.debris(e.x, e.y + 1, e.z, 9, 18, [0.07, 0.07, 0.08], 0.7); Sfx.explosion(1.1, d); if (City.isLand(e.x, e.z)) { Fx.scorch(e.x, 0, e.z, 12); Traffic.hulk(e.x, e.y, e.z, e.yaw, e.vx, e.vz, c ? c.w : 0, c && c.car ? c.car.t.base || c.car.t.name : ''); }
    if (!S.on || (c && c.ai)) return; S.downs++; S.gap = Math.max(S.gap, 4.5 - S.lv * 0.5); if (S.cb) S.cb('down', c && c.wall > 0 ? 1 : 0); if (!S.ev) S.heat = Math.min(5.95, S.heat + 0.18);
  }

  /* ---------------- yönetim ---------------- */
  function update(dt) {
    if (!World.S || dt <= 0) return; all(); const P = Player; if (!S.on) { S.heat = Math.max(0, S.heat - dt * 0.022); if (!L.length) return; }
    let see = cops() && Polis.eye, near = 1e9, nb = null, n = 0, box = 0, ring = 0; for (const e of L) { const c = e.c; if (c.ai) { if (e.kind === 'kacak' && c.d < near) { near = c.d; nb = e; } continue; } if (c.wall > 0) c.wall -= dt; if (c.see) see = true; if (c.mode === 'leave') continue; n++; if (c.d < near) { near = c.d; nb = e; } if (c.d < 8.5) box++; if (c.d < 38 && c.see) ring++; } S.near = near; sound(dt, nb, near); if (!S.on) return;
    S.t += dt; S.hush = Math.max(0, (S.hush || 0) - dt); if (!P.alive) { if (!S.ev) { for (const e of L) e.c.mode = 'leave'; stop(); } return; }
    if (S.ev && Events.E.phase !== 'run') return;
    /* görüş ve arama */
    if (see) { if (!S.seen && S.lost > 2.2) { Hud.banner('GÖRÜLDÜN', '', 'warn'); Sfx.threat(); } S.seen = true; S.grace = 0.45; S.lost = 0; S.lx = P.x; S.lz = P.z; S.lvx = P.vx; S.lvz = P.vz; } else { S.grace -= dt; if (S.grace <= 0) { S.seen = false; if (S.hush <= 0 && (n || S.t > 6)) S.lost += dt; } }
    if (P.form !== S.form) { const f = P.form; S.form = f; if (!S.seen && S.lost > 0.4 && !S.ev) { escape(true); return; } }
    if (S.lost > S.need) { escape(false); return; }
    if (!S.ev) { if (S.seen) S.heat = Math.min(5.95, S.heat + dt * 0.011); const lv = clamp(Math.floor(S.heat), 1, 5); if (lv > S.lv) { S.lv = lv; S.need = 8 + lv * 1.6; Hud.banner('TAKİP SEVİYESİ ' + lv, lv > 3 ? 'Barikat kuruyorlar' : cops() ? (lv > 2 ? 'Helikopter çağırdılar' : 'Yeni ekipler geliyor') : 'Yeni takipçiler geliyor', 'warn'); Sfx.threat(); } }
    /* sıra: yakından uzağa; ilk üçü sıkıştırır, ötekiler önünü keser */
    const o = L.filter(e => e.c.mode !== 'leave' && !e.c.ai).sort((a, b) => a.c.d - b.c.d); for (let i = 0; i < o.length; i++) if (o[i].c.role !== i && (S.ro = (S.ro || 0) - dt) <= 0) { o[i].c.role = i; S.ro = 0.4; }
    S.gap -= dt; S.blk -= dt; if (S.gap <= 0 && n < Math.min(Gfx.small ? 4 : MAX, CROWD[S.lv]) && P.y < 60 && inCity(P.x, P.z, 160)) { if (S.lv > 3 && S.blk <= 0 && S.seen && n < MAX - 1 && block()) S.blk = 26; else call(n > 1 && Math.random() < 0.6); S.gap = 1.3; }
    /* kıstırma */
    const big = HEAVY[P.form] && cops() && P.speed < 2.5 && ring > 2, slow = (P.form === 1 && P.speed < 4.5 && box > 0) || (foot(P) && cops() && P.speed < 2.5 && box > 0) || big; S.bust = clamp(S.bust + (slow ? dt * (big ? 0.12 : [0, 0.2, 0.31, 0.4][Math.min(3, box)]) : -dt * 0.8), 0, 1); if (S.bust >= 1) { S.bust = 0; if (S.cb) S.cb('bust', 0); else if (cops()) { Polis.caught(); return; } else { Gfx.flash(P.x, P.y + 1, P.z, 90, 0.5, 0xff5030); P.damage(26, P.x, P.y, P.z); P.shake(1); Sfx.thud(1); Hud.banner('KISTIRILDIN', 'Durma, aralarından sıyrıl', 'warn'); } }
  }
  function sound(dt, e, d) {
    if (Race.R.on) return; if (!e || d > 95) { if (S.snd) { S.snd = false; Sfx.rival(0); } } else { S.snd = true; const m = Gfx.camera.matrixWorldInverse, v = Math.abs(e.c.vf || 0), x = m.elements[0] * e.x + m.elements[4] * e.y + m.elements[8] * e.z + m.elements[12]; Sfx.rival(Math.pow(1 - d / 95, 2), clamp(0.3 + (v / 14 % 1) * 0.6 + Math.min(6, 1 + Math.floor(v / 14)) * 0.02, 0.25, 1), clamp(x / Math.max(8, d), -1, 1), 'car'); }
    if (!S.on || !e || cops()) return; S.ping -= dt; if (S.ping <= 0 && d < 260) { S.ping = S.seen ? 0.62 : 1.35; Sfx.scan(Math.pow(clamp(1 - d / 260, 0, 1), 1.4), S.seen); }
  }

  /* ---------------- çizim ---------------- */
  let grp = null, body = null, wheels = null, eyes = null, soft = null, fan = null; const _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), WX = [[-0.86, -1.45], [0.86, -1.45], [-0.87, 1.42], [0.87, 1.42]];
  function build() {
    grp = new THREE.Group(); Gfx.scene.add(grp); const { C, mt } = Veh, put = Slab.put, g = Veh.car('takip', false), K = lin('#0b0d10'), A = lin('#ff7a1a'), GM = lin('#2b3036');
    mt(g, 0.42, 0.7, () => { put(g, 0, 0.56, -2.56, 1.72, 0.15, 0.13, 0.05, GM); put(g, 0, 0.34, -2.5, 1.5, 0.11, 0.12, 0.04, GM); for (const s of [-1, 1]) { put(g, s * 0.5, 0.47, -2.56, 0.12, 0.46, 0.16, 0.03, GM); put(g, s * 0.86, 0.5, -2.44, 0.1, 0.34, 0.34, 0.03, GM, { ry: s * 0.5 }); } });          // koç başı
    mt(g, 0.6, 0.25, () => { for (const s of [-1, 1]) { put(g, s * 1.0, 0.5, 0, 0.08, 0.34, 1.62, 0.03, K); put(g, s * 0.79, 1.13, 0.42, 0.03, 0.27, 1.25, 0.02, K, { rz: s * 0.42 }); } put(g, 0, 0.9, -1.35, 0.62, 0.09, 0.95, 0.03, K); put(g, 0, 1.13, 1.95, 1.56, 0.05, 0.34, 0.02, K); for (const s of [-1, 1]) put(g, s * 0.7, 1.05, 1.98, 0.05, 0.2, 0.28, 0.01, K); });          // zırh, kaput çıkıntısı, kanat
    mt(g, 0.35, 0.4, () => { put(g, 0, 1.475, 0.42, 0.5, 0.1, 0.5, 0.04, K); put(g, 0, 0.8, -2.43, 1.42, 0.11, 0.06, 0.02, K); });
    mt(g, 0.4, 0, () => { for (const s of [-1, 1]) { bx(g, s * 1.047 - 0.006, 0.6, -0.72, s * 1.047 + 0.006, 0.635, 0.72, A, 2.2, true); } });
    mt(g, 0.5, 0.2, () => { put(g, 0, 0.73, 2.375, 0.74, 0.21, 0.05, 0.02, K); put(g, 0, 0.62, -2.425, 0.66, 0.24, 0.06, 0.02, K); for (const s of [-1, 1]) { put(g, s * 0.52, 0.93, -1.42, 0.09, 0.02, 0.78, 0.006, A, { rx: -0.1, rz: -s * 0.05 }); put(g, s * 0.66, 0.915, -1.42, 0.05, 0.02, 0.78, 0.006, A, { rx: -0.1, rz: -s * 0.05 }); } });          // boya şeritleri, plakasız kapaklar
    const inst = (geo, cap) => { const q = new THREE.BufferGeometry(); q.index = geo.index; for (const k in geo.attributes) q.setAttribute(k, geo.attributes[k]); const li = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); li.setUsage(THREE.DynamicDrawUsage); q.setAttribute('iLite', li); const m = new THREE.InstancedMesh(q, Veh.material({ inst: true }), cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; grp.add(m); return m; };
    body = inst(g.build(false), 12); wheels = inst(Veh.wheel(0.37, 0.28, { lo: true, rimC: lin('#3a3f45') }), 48);
    eyes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 60); eyes.setColorAt(0, _c.set(1, 1, 1)); eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); eyes.instanceColor.setUsage(THREE.DynamicDrawUsage); eyes.frustumCulled = false; eyes.count = 0; grp.add(eyes);
    const sc = makeCanvas(32, 64), sg = sc.getContext('2d'), im = sg.createImageData(32, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) { const u = Math.max(0, Math.abs(x / 31 * 2 - 1) - 0.6) / 0.4, v = Math.max(0, Math.abs(y / 63 * 2 - 1) - 0.78) / 0.22; im.data[(y * 32 + x) * 4 + 3] = Math.pow(1 - Math.min(1, Math.hypot(u, v)), 1.5) * 190; } sg.putImageData(im, 0, 0);
    soft = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 12); soft.instanceMatrix.setUsage(THREE.DynamicDrawUsage); soft.count = 0; soft.frustumCulled = false; soft.renderOrder = 2; grp.add(soft);
    /* görüş hüzmeleri: her araç için bir yelpaze, uçları binalarda kesilir */
    const nv = RAYS * 2, f = new THREE.BufferGeometry(), I = []; f.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * nv * 3), 3).setUsage(THREE.DynamicDrawUsage)); f.setAttribute('aF', new THREE.BufferAttribute(new Float32Array(12 * nv * 4), 4).setUsage(THREE.DynamicDrawUsage)); for (let k = 0; k < 12; k++) for (let i = 0; i < RAYS - 1; i++) { const a = k * nv + i * 2; I.push(a, a + 1, a + 3, a, a + 3, a + 2); } f.setIndex(I); f.setDrawRange(0, 0);
    fan = new THREE.Mesh(f, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, uniforms: { uT: { value: 0 }, uK: { value: 1 } }, vertexShader: 'attribute vec4 aF; varying vec4 vF; void main() { vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec4 vF; uniform float uT, uK; void main() { float y = abs(vF.y), d = vF.x / 80.0, s = fract(vF.x * 0.055 - uT * 1.1), w = 0.07 + 0.5 * smoothstep(0.86, 0.97, s) * smoothstep(1.0, 0.985, s) + 0.9 * smoothstep(0.955, 0.985, y); float a = smoothstep(1.0, 0.99, y) * w * pow(max(0.0, 1.0 - d), 0.8) * smoothstep(0.0, 0.05, d) * vF.w; vec3 c = mix(vec3(1.0, 0.66, 0.22), vec3(1.0, 0.10, 0.04), vF.z); gl_FragColor = vec4(c * a * uK, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); fan.frustumCulled = false; fan.renderOrder = 6; grp.add(fan);
  }
  const bx = Prim.bx;
  function putM(m, M4) { m.instanceMatrix.array.set(M4.elements, m.count * 16); return m.count++; }
  function draw(time) {
    if (!grp) { if (!S.on && !L.length) return; build(); } all(); grp.visible = L.length > 0; if (!L.length) return; const cam = Gfx.camera.position, night = Sky.st.night > 0.22; body.count = wheels.count = eyes.count = soft.count = 0; let nf = 0; const FP = fan.geometry.attributes.position.array, FA = fan.geometry.attributes.aF.array, nv = RAYS * 2;
    for (const e of L) {
      const c = e.c, d2 = (e.x - cam.x) ** 2 + (e.z - cam.z) ** 2 + (e.y - cam.y) ** 2; if (d2 > 9e5 || body.count >= 12) continue; const hot = S.on && (S.seen || S.lost < 2.2) && c.mode !== 'leave', f = e.flash > 0 ? 3 : 1; if (e.kind === 'takip') { _e.set(c.pit, e.yaw, c.rol); _q.setFromEuler(_e); _p.set(e.x, e.y, e.z); _s.set(1, 1, 1); _m.compose(_p, _q, _s);
      const i = putM(body, _m), li = body.geometry.attributes.iLite.array; li[i * 4] = night ? 1.1 : 0.45; li[i * 4 + 1] = c.br ? 1 : night ? 0.32 : 0.04; li[i * 4 + 2] = li[i * 4 + 3] = 0; body.instanceColor.setXYZ(i, 0.03 * f, 0.034 * f, 0.032 * f);
      for (let k = 0; k < 4; k++) { _v.set(WX[k][0], 0.37, WX[k][1]).applyQuaternion(_q).add(_p); _e.set(k % 2 ? -c.wh : c.wh, (k < 2 ? c.st : 0) + (k % 2 ? 0 : Math.PI), 0); _q2.setFromEuler(_e).premultiply(_q); _n.compose(_v, _q2, _s); const j = putM(wheels, _n), wl = wheels.geometry.attributes.iLite.array; wl[j * 4] = wl[j * 4 + 1] = wl[j * 4 + 2] = wl[j * 4 + 3] = 0; }
      /* burundaki dört dikey yarık ortadan dışa doğru yanar; tavandaki ışık atar */
      const pl = 0.5 + 0.5 * Math.sin(time * (hot ? 14 : 4) + e.id); let j = 0; for (let k = 0; k < 4; k++) { const o = k < 2 ? 1 - k : k - 2, x = (k - 1.5) * 0.25, w = Math.pow(0.5 + 0.5 * Math.sin(time * (hot ? 11 : 3.4) - o * 1.7 + e.id), 2); _v.set(x, 0.79, -2.468).applyQuaternion(_q).add(_p); _s.set(0.05, 0.17, 0.03); _n.compose(_v, _q, _s); j = putM(eyes, _n); eyes.setColorAt(j, hot ? _c.setRGB(1 + 8 * w, 0.12 + 1.1 * w, 0.05 + 0.2 * w) : _c.setRGB(0.6 + 4 * w, 0.35 + 2.4 * w, 0.06 + 0.4 * w)); } _v.set(0, 1.535, 0.42).applyQuaternion(_q).add(_p); _s.set(0.42, 0.03, 0.42); _n.compose(_v, _q, _s); j = putM(eyes, _n); eyes.setColorAt(j, hot ? _c.setRGB(0.4 + 7 * pl, 0.05 + 0.3 * pl, 0.03) : _c.setRGB(0.4 + 3 * pl, 0.2 + 1.3 * pl, 0.05)); _s.set(1, 1, 1);
      if (d2 < 40000) { _s.set(2.5, 1, 5.4); _p.y += 0.03; _n.compose(_p, _q, _s); putM(soft, _n); } }
      /* hüzme */
      if (S.on && c.mode !== 'leave' && !c.ai && !(hot && cops()) && e.y < 1 && d2 < 90000 && nf < 12) { const a0 = e.yaw + c.eye, ox = e.x - Math.sin(e.yaw) * 2.2, oz = e.z - Math.cos(e.yaw) * 2.2, o = nf * nv; nf++; for (let k = 0; k < RAYS; k++) { const u = k / (RAYS - 1) * 2 - 1, a = a0 + u * FOV, dx = -Math.sin(a), dz = -Math.cos(a); if ((k + fN) % 3 === 0 || !c.fan[k]) c.fan[k] = City.segmentHit(ox, 1.2, oz, ox + dx * 80, 1.2, oz + dz * 80) ? Math.max(1, City.hit.t * 80) : 80; const r = c.fan[k]; for (let q = 0; q < 2; q++) { const w = (o + k * 2 + q), R0 = q ? r : 0.6; FP[w * 3] = ox + dx * R0; FP[w * 3 + 1] = e.y + 0.24; FP[w * 3 + 2] = oz + dz * R0; FA[w * 4] = R0; FA[w * 4 + 1] = u; FA[w * 4 + 2] = hot ? 1 : 0; FA[w * 4 + 3] = hot ? 0.3 : 1; } } }
    }
    fN++; for (const m of [body, wheels, eyes, soft]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } body.geometry.attributes.iLite.needsUpdate = wheels.geometry.attributes.iLite.needsUpdate = true; fan.geometry.setDrawRange(0, nf * (RAYS - 1) * 6); fan.geometry.attributes.position.needsUpdate = fan.geometry.attributes.aF.needsUpdate = true; fan.visible = nf > 0; const u = fan.material.uniforms; u.uT.value = time; u.uK.value = night ? 0.3 : 0.75;
  }
  let fN = 0;

  /* ---------------- gösterge ---------------- */
  function hud(K, small) {
    if (!S.on || (S.ev && Events.E.phase !== 'run')) return; behind(K); const dik = Input.touch && K.W < 600, W = dik ? 212 : K.W, g = K.g, y = dik ? 160 : (S.ev ? 74 : small || Input.touch ? 52 : 66) + (W < 600 ? 42 : 0), hot = S.seen || S.lost < 0.6, t = K.time, on = hot ? (Math.sin(t * 9) > -0.2 ? K.COL.red : '#ffffff') : K.COL.sky; K.rect(W / 2 - 92, y - 15, 184, 46, 'rgba(8,10,12,.66)');
    for (let i = 0; i < 5; i++) { const x = W / 2 - 52 + i * 26, k = i < S.lv; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = k ? on : 'rgba(244,241,232,.2)'; g.fillRect(-5.4, -5.4, 10.8, 10.8); g.restore(); }
    if (S.bust > 0.04) { K.txt(cops() ? 'YAKALANIYORSUN' : 'KISTIRILIYORSUN', W / 2, y + 19, K.COL.red, K.F_TXT); bar(g, W / 2 - 80, y + 26, 160, S.bust, K.COL.red); } else if (hot) K.txt(cops() ? 'POLİS PEŞİNDE' : 'TAKİPTESİN', W / 2, y + 19, K.COL.line, K.F_TXT); else { K.txt('ARANIYORSUN ' + Math.max(1, Math.ceil(S.need - S.lost)), W / 2, y + 17, K.COL.sky, K.F_TXT); bar(g, W / 2 - 80, y + 26, 160, 1 - S.lost / S.need, K.COL.sky); }
  }
  /* Arkadaki takipçiler: ekranın altında, geldikleri yönde kırmızı oklar */
  function behind(K) {
    const W = K.W, H = K.H, g = K.g, m = Gfx.camera.matrixWorldInverse.elements; for (const e of L) { if (!e.alive || e.c.mode === 'leave' || e.c.ai || e.c.d > 75) continue; const x = m[0] * e.x + m[4] * (e.y + 0.8) + m[8] * e.z + m[12], z = m[2] * e.x + m[6] * (e.y + 0.8) + m[10] * e.z + m[14]; if (z < 1) continue; const a = Math.atan2(x, z), k = clamp(1.15 - e.c.d / 75, 0.15, 1), s = 7 + 9 * k, px = clamp(W / 2 + a / 1.45 * W * 0.4, 34, W - 34), py = H - (Input.touch ? 34 : 26);
      const o = K.sprite('takipOk', 40, 32, (q) => { q.beginPath(); q.moveTo(0, -12); q.lineTo(16, 9); q.lineTo(0, 2.5); q.lineTo(-16, 9); q.closePath(); q.strokeStyle = 'rgba(0,0,0,.75)'; q.lineWidth = 3.5; q.stroke(); q.fillStyle = K.COL.red; q.fill(); }); g.globalAlpha = 0.35 + 0.65 * k; g.drawImage(o.c, px - o.w * s / 32, py - o.h * s / 32, o.w * s / 16, o.h * s / 16); g.globalAlpha = 1; }
  }
  const bar = (g, x, y, w, k, c) => { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(x, y, w, 3); g.fillStyle = c; g.fillRect(x, y, w * clamp(k, 0, 1), 3); };
  return { S, spot, open, siren, crime, start, stop, escape, add, step, update, draw, bump, wreck, nav, look, hud, build, get list() { return all(); } };
})();
