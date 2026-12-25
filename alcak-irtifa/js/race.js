'use strict';
/* Yarış: yol üstünde giden rakipler (hız profili, çizgi seçimi, sollama, temas), sıralama, hayalet tur, parkur haritası ve yarış göstergeleri */

const Race = (() => {
  const NAMES = ['POYRAZ', 'LODOS', 'KARAYEL', 'MELTEM', 'İMBAT', 'KEŞİŞLEME', 'SAMYELİ', 'GÜNDOĞUSU', 'BORA', 'YILDIZ', 'TİPİ'];
  const COL = [0x0f6fd0, 0xe8b70c, 0xb3151c, 0xe9eaec, 0x1c7a54, 0x7a2fb0, 0x202329, 0xe0560f, 0x18a0a8, 0xd2467a, 0x7c8790], HEX = COL.map(c => '#' + c.toString(16).padStart(6, '0'));
  const G = 9.81, R = { on: false, run: false, kind: 'car', path: null, laps: 1, t: 0, cars: [], all: [], me: null, order: [], arms: false, draft: 0, wrong: 0, off: 0, lead: 0, wing: null };
  const TYPE = {
    car: { hw: 0.96, hl: 2.3, h: 1.2, m: 1350, lane: 4.1, mu: 1.12, vmax: 84, brk: 8.2, acc: (v) => Math.min(9.5, 560 / (v + 30)) - v * v * 0.0003, lat: 0.055, edge: 6.6, off: 13, kr: 0.011 },
    boat: { hw: 2.2, hl: 7.0, h: 3, m: 15000, lane: 17, mu: 0.62, vmax: 47, brk: 5, acc: (v) => clamp(8.5 - v * 0.15, 0.3, 8), lat: 0.12, edge: 27, off: 46, kr: 0.0045 },
    sub: { hw: 1.7, hl: 9, h: 3, m: 40000, lane: 9, mu: 0.5, vmax: 41, brk: 5, acc: (v) => clamp(9 - v * 0.2, 0.4, 8), lat: 0.1, edge: 16, off: 75, kr: 0.004, air: true },
    jet: { hw: 5.4, hl: 8, h: 4, m: 12000, lane: 15, mu: 3.6, vmax: 92, brk: 14, acc: (v) => clamp(26 - v * 0.2, 1, 22), lat: 0.14, edge: 26, off: 170, kr: 0.004, air: true }
  };
  const TK = (c) => TYPE[(c && c.kind) || R.kind];                       // dönüşüm yarışında her makinenin türü ayrı
  const mod = (a, n) => ((a % n) + n) % n, rnd = (a, b) => a + Math.random() * (b - a), A = {}, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _c2 = new THREE.Color();

  /* ---------------- yol üstünde konum ---------------- */
  function at(p, s, d, o) {
    const u = mod(s, p.len) / p.st, i = Math.floor(u) % p.n, j = (i + 1) % p.n, f = u - Math.floor(u); let tx = lerp(p.tx[i], p.tx[j], f), tz = lerp(p.tz[i], p.tz[j], f); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
    o.x = lerp(p.x[i], p.x[j], f) - tz * d; o.z = lerp(p.z[i], p.z[j], f) + tx * d; o.b = lerp(p.b[i], p.b[j], f); o.y = lerp(p.y[i], p.y[j], f) - d * Math.tan(o.b); o.tx = tx; o.tz = tz; o.k = lerp(p.k[i], p.k[j], f); o.g = (p.y[j] - p.y[i]) / p.st; o.i = i; return o;
  }
  /* Her noktada gidilebilecek hız ve yarış çizgisi (dıştan gir, içe değ, dışa çık) */
  function prep(p, T) {
    if (p.VT === T && !p.leg) return; const TT = p.leg ? (i) => TYPE[p.leg[i]] : () => T, n = p.n, V = new Float32Array(n), sm = (a, r) => { const b = new Float32Array(n); let s = 0; for (let k = -r; k <= r; k++) s += a[(k + n) % n]; for (let i = 0; i < n; i++) { b[i] = s / (2 * r + 1); s += a[(i + r + 1) % n] - a[(i - r + n * 2) % n]; } return b; };
    const a = sm(sm(p.k, 3), 3), b = sm(sm(p.k, 14), 14), L = new Float32Array(n); for (let i = 0; i < n; i++) { const t = TT(i); L[i] = clamp((a[i] * 2.2 - b[i] * 1.4) / t.kr, -1, 1); V[i] = Math.min(t.vmax, Math.sqrt(t.mu * G / Math.max(1e-4, Math.abs(a[i])))); } if (p.leg) Relay.ease(p, V, TYPE);
    for (let q = 0; q < 2; q++) for (let i = n - 1; i >= 0; i--) V[i] = Math.min(V[i], Math.sqrt(V[(i + 1) % n] ** 2 + 2 * TT(i).brk * p.st)); p.L = sm(L, 5); p.V = V; p.VT = T;
  }

  /* ---------------- deniz parkuru: adanın çevresi ---------------- */
  let sea = null;
  function seaPath() {
    if (sea) return sea; const N = 44, t0 = -Math.atan2(330, 1530), rc = []; for (let i = 0; i < N; i++) { const a = Math.PI + t0 + i / N * TAU, c = Math.cos(a), s = Math.sin(a); let r = 2300; while (r > 500 && Terrain.ground(3350 + c * r, s * r) < Terrain.SEA - 2.5) r -= 8; rc.push(r); }
    let r = rc.map((v, i) => v + 105 + 42 * Math.sin(i / N * TAU * 5 + 1)); for (let q = 0; q < 5; q++) r = r.map((v, i) => Math.max(rc[i] + 82, (r[(i + N - 1) % N] + v * 2 + r[(i + 1) % N]) / 4));
    const P = r.map((v, i) => { const t = Forms.wrap(t0 + i / N * TAU), a = Math.PI + t, k = smoothstep(0.62, 0.16, Math.abs(t)), rr = lerp(v, 1530 / Math.max(0.5, Math.cos(t)), k); return [3350 + Math.cos(a) * rr, Math.sin(a) * rr, 0]; });
    sea = Terrain.makePath(P, true); sea.y.fill(0); sea.b.fill(0); return sea;
  }

  /* ---------------- kurulum ---------------- */
  const slot = (i) => (R.kind === 'boat' ? { s: -24 - 20 * Math.floor(i / 3), d: ((i % 3) - 1) * 13 } : { s: -8.05 - 8 * i, d: i % 2 ? -2.6 : 2.6 });
  function setup(o) {
    const mix = o.kind === 'mix', k0 = mix ? o.path.leg[0] : undefined, T = TYPE[k0 || o.kind], s0 = o.path.s0 || 0; if (mix) TYPE.jet.vmax = Save.stat('engine').cruise * 1.74; Object.assign(R, { on: true, run: false, kind: o.kind, goal: o.path.fin || o.laps * o.path.len, path: o.path, laps: o.laps, t: 0, arms: !!o.arms, draft: 0, wrong: 0, off: 0, solo: !!o.solo, plain: !!o.plain, ghost: null, delta: undefined, cb: o.cb || null, net: o.net || null, pen: 0 }); prep(o.path, T); if (mix) { for (const k of Relay.KINDS) model(k); Relay.open(); } else model(o.kind); hideAll(); const ids = NAMES.map((_, i) => i); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } if (o.net) ids.splice(0, ids.length, ...o.net.ids);
    R.cars = []; for (let i = 0; i < o.n; i++) { const f = o.n > 1 ? 1 - i / (o.n - 1) : 1, g = slot(i), k = ids[i]; R.cars.push({ id: i, no: k + 1, name: NAMES[k], col: COL[k], hex: HEX[k], skill: lerp(o.lo, o.hi, f) * rnd(0.992, 1.008), total: s0 + g.s, kind: k0, old: k0, mt: 0, hb: rnd(-1, 1), fly: 0, d: g.d, v: 0, vd: 0, push: 0, lane: 0, laneT: 0, bias: rnd(-1, 1) * T.lane * 0.2, spin: 0, spinV: 0, air: 0, vy: 0, stun: 0, x: 0, y: 0, z: 0, tx: 0, tz: -1, yaw: 0, pit: 0, rol: 0, wh: 0, st: 0, br: 0, hp: 100, done: 0, band: 0, wait: rnd(0.05, 0.32), foam: 0, sk: [{ on: false }, { on: false }] }); }
    if (o.net) for (const h of o.net.men) { const g = slot(o.n + h.at); R.cars.push({ id: 100 + h.slot, net: h.slot, no: 1, name: h.name, hex: h.hex, col: 0, total: s0 + g.s, d: g.d, v: 0, vd: 0, push: 0, spin: 0, spinV: 0, air: 0, vy: 0, stun: 0, x: 0, y: 0, z: 0, tx: 0, tz: -1, yaw: 0, pit: 0, rol: 0, wh: 0, st: 0, br: 0, hp: 100, done: 0, off: true, out: false, sk: [{ on: false }, { on: false }] }); }
    const g = slot(o.n + (o.net ? o.net.at : 0)); R.me = { me: true, name: 'SEN', hex: '#ffc914', kind: k0, total: o.solo ? -30 : s0 + g.s, d: o.solo ? 0 : g.d, v: 0, done: 0, i: 0, s: 0, lap: -1, lapT: 0, laps: [], best: 0, last: 0 }; R.me.s = mod(R.me.total, R.path.len); R.me.i = Math.floor(R.me.s / R.path.st) % R.path.n;
    R.all = R.cars.concat(R.me); for (const c of R.cars) pose(c, 0, 0); rank(); mapKey = ''; wake = 0; return at(R.path, R.me.total, R.me.d, {});
  }
  function stop() { if (R.on && R.kind === 'mix') Relay.close(); R.on = R.run = false; R.cars = []; R.all = []; R.me = null; R.ghost = null; R.net = null; R.draft = 0; hideAll(); if (gates) gates.visible = false; }

  /* ---------------- oyuncunun ilerlemesi ---------------- */
  function track(dt) {
    const p = R.path, m = R.me, P = Player, n = p.n, T = TK(m), mix = R.kind === 'mix'; let bi = m.i, bd = 1e18; for (let k = -16; k <= 30; k++) { const j = (m.i + k + n) % n, dx = P.x - p.x[j], dz = P.z - p.z[j], q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = j; } }
    const dx = P.x - p.x[bi], dz = P.z - p.z[bi], a = clamp((dx * p.tx[bi] + dz * p.tz[bi]) / p.st, -1, 1), s = (bi + a) * p.st; let ds = s - m.s; if (ds > p.len / 2) ds -= p.len; else if (ds < -p.len / 2) ds += p.len; const t0 = m.total;
    m.i = bi; m.s = mod(s, p.len); m.total += ds; m.d = -dx * p.tz[bi] + dz * p.tx[bi]; m.v = P.vx * p.tx[bi] + P.vz * p.tz[bi]; if (!R.run) return;
    R.off = Math.abs(m.d) > T.off || bd > (mix ? T.off * T.off * 1.4 + 3600 : 3600 * (R.kind === 'boat' ? 4 : 1)) ? R.off + dt : 0; R.wrong = m.v < -4 ? R.wrong + dt : 0; if (R.off > 2.2) respawn();
    /* gaza basıldığı halde kıpırdamayan araç yola alınır */
    R.stuck = !m.done && T !== TYPE.jet && !Forms.st.hop && P.speed < 2.2 && Input.drive().gas > 0.4 ? (R.stuck || 0) + dt : 0; if (R.stuck > 3) { R.stuck = 0; respawn(); }
    const lap = Math.floor(m.total / p.len); if (lap > m.lap) { m.lap = lap; if (lap > 0) { const lt = R.t - m.lapT; m.last = lt; m.laps.push(lt); const rec = !m.best || lt < m.best; if (rec) m.best = lt; if (R.cb) R.cb('lap', lt, rec); } m.lapT = lap > 0 || R.solo ? R.t : 0; if (R.solo && !R.plain) ghostLap(); }
    if (mix && !m.done) { Relay.assist(m); Relay.progress(t0, m); } if (!m.done && !R.solo && m.total >= R.goal) { m.done = R.net ? Math.max(0.01, R.t - clamp((m.total - R.goal) / Math.max(5, m.v), 0, 0.1)) : R.t; rank(); if (R.cb) R.cb('finish', R.t); }
    if (R.kind === 'boat' && !m.done) { const q = Math.floor(m.total / GAP), q0 = Math.floor(t0 / GAP); if (q > q0 && q >= 0 && q < R.laps * p.len / GAP - 0.5) { if (Math.abs(m.d) > GW + 3) { R.t += 3; R.pen += 3; if (R.cb) R.cb('miss'); } else if (R.cb) R.cb('gate'); } }
    /* öndeki aracın hava boşluğu: arkasında sürtünme azalır */
    let dr = 0; if (T === TYPE.car) for (const c of R.cars) { if (TK(c) !== T || c.off) continue; let q = c.total - m.total; q -= Math.round(q / p.len) * p.len; if (q > 5 && q < 34 && Math.abs(c.d - m.d) < 1.7 && c.v > 25) dr = Math.max(dr, 1 - (q - 5) / 29); } R.draft = damp(R.draft, dr, 4, dt);
  }
  /* Yola geri koy */
  function respawn(quiet) { const m = R.me, p = R.path; R.off = 0; if (R.kind === 'mix') { Relay.put(quiet); return; } at(p, m.total, 0, A); const F = Forms.impl[Player.form]; if (!F) return; F.enter({ x: A.x, y: R.kind === 'boat' ? WATER_Y + 1 : A.y + 0.6, z: A.z, vx: A.tx * 3, vy: 0, vz: A.tz * 3, yaw: Math.atan2(-A.tx, -A.tz), speed: 3, from: Player.form }); Forms.rig.reset(Math.atan2(-A.tx, -A.tz)); if (R.net) Online.jumped(); m.d = 0; if (!quiet) { Sfx.warp(); Hud.banner('YOLA DÖNÜLDÜ', '', 'info'); } }

  /* ---------------- rakipler ---------------- */
  function gapTo(o, c) { let ds = o.total - c.total; const L = R.path.len; return ds - Math.round(ds / L) * L; }
  function step(dt) {
    if (!R.on) return; const p = R.path, n = p.n; if (R.run) R.t = R.net ? R.net.time() + R.pen : R.t + dt; track(dt);
    for (const c of R.cars) {
      if (c.net !== undefined) continue; if (R.net && !R.net.own) { R.net.follow(c, dt); pose(c, dt, c.ac || 0); marks(c, dt, c.ac || 0, Math.abs(c.spinV) > 1.2); continue; }
      const T = TK(c), hm = R.net ? R.net.near(c) : R.me, i = Math.floor(mod(c.total, p.len) / p.st) % n, go = R.run && R.t > c.wait; let vt = go ? p.V[(i + 2) % n] * c.skill * (1 + c.band) * (p.leg ? clamp((p.len - 40 - c.total) / 240, 0, 1) : 1) : 0, ahead = null, ad = 1e9, side = 0; c.band = damp(c.band, hm.done || c.done ? -0.04 : clamp((hm.total - c.total) / 900, -0.07, 0.06), 0.6, dt);
      for (const o of R.all) { if (o === c || o.off) continue; const ds = gapTo(o, c), dd = o.d - c.d, ab = Math.abs(dd); if (ds > 0 && ds < ad && ab < T.hw * 2.25 && ds < T.hl * 2 + 4 + Math.max(0, c.v - o.v) * 2.4 + c.v * 0.25) { ahead = o; ad = ds; } if (Math.abs(ds) < T.hl * 2.1 && ab < T.hw * 2.9) side += (dd > 0 ? -1 : 1) * (T.hw * 2.9 - ab); }
      let want = p.L[(i + 4) % n] * T.lane * 0.86 + (c.kind ? c.hb * T.lane * (T.air ? 0.75 : 0.2) : c.bias);
      if (ahead) {
        if (c.laneT <= 0) { let best = null, bs = 1e9; for (const d of [ahead.d - T.hw * 2.75, ahead.d + T.hw * 2.75]) { if (Math.abs(d) > T.lane * 1.14) continue; let sc = Math.abs(d - c.d) + Math.abs(d - want) * 0.5; for (const o of R.all) if (o !== c && o !== ahead && !o.off && Math.abs(gapTo(o, c)) < T.hl * 5 && Math.abs(o.d - d) < T.hw * 2.2) sc += T.hw * 6; if (sc < bs) { bs = sc; best = d; } } if (best !== null) { c.lane = best; c.laneT = 1.5; } }
        if (Math.abs(ahead.d - c.d) < T.hw * 2.05) vt = Math.min(vt, Math.max(ahead.v + (ad - T.hl * 2 - 0.9) * 0.9, ahead.v * 0.6));
      }
      if (c.laneT > 0) { c.laneT -= dt; want = lerp(want, c.lane, 0.92); } want = clamp(want + side * 0.9, -T.lane * 1.15, T.lane * 1.15);
      c.stun = Math.max(0, c.stun - dt); const spin = Math.abs(c.spinV) > 1.2; if (spin || c.air > 0) vt = Math.min(vt, c.v * 0.6); const gr = (p.y[(i + 2) % n] - p.y[i]) / (2 * p.st);
      const a = vt > c.v ? Math.min((vt - c.v) * 3 + 0.5, T.acc(c.v) * (0.86 + 0.16 * c.skill) * (c.stun > 0 ? 0.55 : 1) - gr * G * 0.6) : Math.max((vt - c.v) * 5, -T.brk * 1.25); c.v = Math.max(0, c.v + a * dt); c.br = damp(c.br, a < -1.5 || !go ? 1 : 0, 14, dt);
      const lim = 0.9 + c.v * T.lat, tv = clamp((want - c.d) * 1.7, -lim, lim); c.vd = damp(c.vd, go ? tv * clamp(c.v / 6, 0, 1) : 0, 5, dt); c.push *= Math.exp(-2.6 * dt); c.d += (c.vd + c.push) * dt;
      if (Math.abs(c.d) > T.edge) { const s = Math.sign(c.d); if (Math.abs(c.push) > 2 && R.kind === 'car') Fx.sparks(c.x, c.y + 0.5, c.z, 6, false); c.d = s * T.edge; if (c.push * s > 0) c.push *= -0.35; if (c.vd * s > 0) c.vd = 0; c.v *= 1 - 0.6 * dt; }
      c.total += c.v * dt / clamp(1 - c.d * p.k[i], 0.8, 1.25);
      c.spinV *= Math.exp(-1.7 * dt); c.spin += c.spinV * dt; if (Math.abs(c.spinV) < 1.2) c.spin = damp(c.spin, Math.round(c.spin / TAU) * TAU, 4, dt); if (c.air > 0 || c.vy > 0) { c.vy -= G * 1.4 * dt; c.air += c.vy * dt; if (c.air <= 0) { c.air = 0; c.vy = 0; Sfx.thud(0.4); Fx.sparks(c.x, c.y + 0.2, c.z, 8, false); } }
      if (p.leg) { const k = p.leg[clamp(Math.floor(c.total / p.st), 0, n - 1)]; if (k !== c.kind) Relay.turn(c, k); if (c.mt > 0) c.mt -= dt; }
      if (!c.done && c.total >= R.goal && !R.solo) c.done = R.t; pose(c, dt, a); marks(c, dt, a, spin);
    }
    rank(); rec(dt); bob(); rumbleOf();
  }
  function pose(c, dt, a) {
    const kd = c.kind || R.kind; at(R.path, c.total, c.d, A); c.x = A.x; c.z = A.z; c.tx = A.tx; c.tz = A.tz; const lat = c.v * c.v * A.k, base = Math.atan2(-A.tx, -A.tz), q = dt ? dt : 1; c.yaw = base - Math.atan2(c.vd + c.push * 0.3, Math.max(8, c.v)) - clamp(lat * 0.004, -0.07, 0.07) + c.spin;
    if (c.kind && (kd === 'sub' || kd === 'jet' || (kd === 'boat' && A.y > WATER_Y + 1.4))) { const jet = kd === 'jet', y = A.y + c.hb * (jet ? 6 : kd === 'sub' ? 1.6 : 0); c.fly = kd === 'boat' ? 1 : 0; c.y = y; c.pit = damp(c.pit, Math.atan(A.g), 6, q); c.rol = damp(c.rol, jet ? -clamp(Math.atan(lat / 9.8) * 1.05, -1.3, 1.3) - clamp(c.vd * 0.05, -0.3, 0.3) : -clamp(lat * 0.04, -0.4, 0.4), 4, q); c.wh += (c.v * 1.6 + 5) * q; return; }
    if (kd === 'boat') { if (c.fly) { c.fly = 0; Fx.splash(c.x, c.z, 2.2); c.pit = -0.12; } const h = Sea.height(c.x, c.z), h2 = Sea.height(c.x + A.tx * 5, c.z + A.tz * 5), k = clamp(c.v / 30, 0, 1); c.y = damp(c.y || h, h + 0.12 + k * 0.45, 7, q); c.pit = damp(c.pit, 0.02 + 0.05 * k + clamp((h2 - h) / 6, -0.12, 0.12), 5, q); c.rol = damp(c.rol, -clamp(lat * 0.03, -0.42, 0.42) - clamp(c.vd * 0.03, -0.2, 0.2), 4, q); return; }
    c.y = A.y + c.air; c.pit = damp(c.pit, Math.atan(A.g) + clamp(a, -9, 9) * 0.0035, 9, q); c.rol = damp(c.rol, -A.b + clamp(lat * 0.0022, -0.035, 0.035), 9, q); c.wh += c.v * dt / 0.35; c.st = damp(c.st, clamp(-2.72 * A.k * 1.3 - c.vd / Math.max(9, c.v) * 0.7, -0.5, 0.5), 9, q);
  }
  let wake = 0;
  function marks(c, dt, a, spin) {
    const cam = Gfx.camera.position, dx = c.x - cam.x, dz = c.z - cam.z, d2 = dx * dx + dz * dz, kd = c.kind || R.kind; if (c.kind && (kd === 'sub' || kd === 'jet')) { if (R.run) Relay.trail(c, dt, d2); return; } if (d2 > 26000 || c.fly) { c.sk[0].on = c.sk[1].on = false; return; } const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw);
    if (kd === 'boat') { const v = c.v; c.foam += dt * (5 + v * 0.8); while (c.foam > 1) { c.foam--; const s = Math.random() < 0.5 ? -1 : 1, k = clamp(v / 30, 0.1, 1), j = Math.random(), o = (Math.random() - 0.5) * 2.8; if (v < 2) continue; Gfx.smoke.emit(c.x - fx * 6.6 + rx * o, c.y + 0.1, c.z - fz * 6.6 + rz * o, -fx * v * 0.12, 0.8 + k * 3.4 * j, -fz * v * 0.12, 0.4 + j * 0.5, 0.16, 0.7 + k * 0.7, 0.88, 0.93, 0.95, 0.15 + 0.12 * k, 1.1, -7); if (j < 0.25) { const r2 = (0.4 + Math.random()) * (2.2 + v * 0.10), b = 0.35 + Math.random() * 0.4; Gfx.smoke.emit(c.x + fx * 1.4 + rx * 1.6 * s, c.y + 0.3, c.z + fz * 1.4 + rz * 1.6 * s, fx * v * b + rx * s * r2, (1.2 + v * 0.07) * (0.5 + Math.random() * 0.8), fz * v * b + rz * s * r2, 0.4 + j, 0.2 + Math.random() * 0.25, 0.04, 0.92, 0.96, 0.98, 0.45 + 0.3 * k, 0.8, -11); } } if (c.v > 3) Sea.Wake.add('r' + c.id, c.x - fx * 4.2, c.z - fz * 4.2, 1.9, clamp(v / 16, 0, 1)); Sea.Spray.at('r' + c.id, c.x, c.z, c.yaw, v, clamp((v - 9) / 14, 0, 1), 1, dt); return; }
    const sl = c.air > 0 ? 0 : spin ? 0.9 : a < -8.5 && c.v > 20 ? 0.32 : Math.abs(c.push) > 2.5 ? 0.5 : !R.run ? 0 : R.t < c.wait + 1.1 && c.v < 14 ? 0.55 : 0; for (let i = 0; i < 2; i++) { const s = i ? 0.84 : -0.84, x = c.x - fx * 1.36 + rx * s, z = c.z - fz * 1.36 + rz * s; Forms.Skid.add(c.sk[i], x, c.y, z, 0.13, sl * 0.6); if (sl > 0.3 && Math.random() < dt * 38) Gfx.smoke.emit(x, c.y + 0.2, z, c.tx * c.v * 0.2, 0.9, c.tz * c.v * 0.2, 1.1, 0.35, 2.4 + sl * 1.4, 0.84, 0.84, 0.86, 0.12 + 0.14 * sl, 1.6, 0.5); }
    if (Math.abs(c.d) > 5.6 && c.v > 12 && Math.random() < dt * 30) Gfx.smoke.emit(c.x - fx * 1.5, c.y + 0.2, c.z - fz * 1.5, c.tx * c.v * 0.2, 1, c.tz * c.v * 0.2, 1.2, 0.5, 2.8, 0.62, 0.56, 0.46, 0.2, 1.4, 0.4); if (Gfx.preset.wet > 0.3 && c.v > 10 && Math.random() < dt * 40) Gfx.smoke.emit(c.x - fx * 2, c.y + 0.2, c.z - fz * 2, c.tx * c.v * 0.4, 1.8, c.tz * c.v * 0.4, 0.7, 0.5, 2.6, 0.76, 0.8, 0.86, 0.16, 1.4, -3);
  }
  function rank() { const D = (c) => (c.out ? -1e7 + c.total : c.done ? 1e7 - c.done : c.total); R.order = R.all.slice().sort((a, b) => D(b) - D(a)); R.me.pos = R.order.indexOf(R.me) + 1; }

  /* ---------------- temas ve silah ---------------- */
  const H = {};
  function sat(ax, az, ay, aw, al, c, T) {
    const fa = [-Math.sin(ay), -Math.cos(ay)], ra = [Math.cos(ay), -Math.sin(ay)], fb = [-Math.sin(c.yaw), -Math.cos(c.yaw)], rb = [Math.cos(c.yaw), -Math.sin(c.yaw)], dx = ax - c.x, dz = az - c.z; let bd = 1e9;
    for (const n of [fa, ra, fb, rb]) { const s = dx * n[0] + dz * n[1], ex = al * Math.abs(fa[0] * n[0] + fa[1] * n[1]) + aw * Math.abs(ra[0] * n[0] + ra[1] * n[1]) + T.hl * Math.abs(fb[0] * n[0] + fb[1] * n[1]) + T.hw * Math.abs(rb[0] * n[0] + rb[1] * n[1]), ov = ex - Math.abs(s); if (ov <= 0) return null; if (ov < bd) { bd = ov; const g = s < 0 ? -1 : 1; H.nx = n[0] * g; H.nz = n[1] * g; } }
    H.d = bd; const cl = (px, pz, ox, oz, f, r, w, l) => { const u = clamp((px - ox) * f[0] + (pz - oz) * f[1], -l, l), v = clamp((px - ox) * r[0] + (pz - oz) * r[1], -w, w); return [ox + f[0] * u + r[0] * v, oz + f[1] * u + r[1] * v]; }, q1 = cl(ax, az, c.x, c.z, fb, rb, T.hw, T.hl), q2 = cl(c.x, c.z, ax, az, fa, ra, aw, al); H.px = (q1[0] + q2[0]) / 2; H.pz = (q1[1] + q2[1]) / 2; return H;
  }
  /* cb(nx, nz, px, pz, derinlik, ux, uz, pay) → çarpma hızı */
  function bump(x, y, z, yaw, hw, hl, M, cb) {
    if (!R.on) return; for (const c of R.cars) {
      const T = TK(c); if (T.air || c.off) continue; const dx = x - c.x, dz = z - c.z, rr = hl + T.hl + 1; if (dx * dx + dz * dz > rr * rr || Math.abs(y - c.y) > T.h + 1.4) continue; const h = sat(x, z, yaw, hw, hl, c, T); if (!h) continue; const sh = T.m / (M + T.m), vr = c.vd + c.push, d = Math.min(h.d, 0.5), nx = h.nx, nz = h.nz, px = h.px, pz = h.pz, vi = cb(nx, nz, px, pz, d * 0.5, c.tx * c.v - c.tz * vr, c.tz * c.v + c.tx * vr, sh);
      const nt = nx * c.tx + nz * c.tz, nr = -nx * c.tz + nz * c.tx; c.d -= nr * d * 0.5; c.total -= nt * d * 0.5; if (!(vi > 0)) continue; const dv = vi * 1.2 * M / (M + T.m); c.v = Math.max(0, c.v - nt * dv); c.push = clamp(c.push - nr * dv, -14, 14); c.spinV = clamp(c.spinV - ((pz - c.z) * nx - (px - c.x) * nz) * dv / 1.74 * 0.8 / (T === TYPE.boat ? 12 : 1), -9, 9); c.stun = Math.max(c.stun, vi * 0.05); if (R.net && c.net === undefined && !R.net.own) R.net.hit(c);
      if (vi > 1.2) { Sfx.thud(clamp(vi / 14, 0.15, 1)); Player.shake(clamp(vi / 20, 0.05, 0.8)); Pads.rumble(clamp(vi / 12, 0.2, 1), 0.6, 160); Ffb.hit(clamp(vi / 14, 0.15, 1), nx * Player.right.x + nz * Player.right.z); Fx.sparks(px, y, pz, 4 + Math.min(14, vi), false); if (vi > 7) Fx.debris(px, y + 0.3, pz, 5, 9, [0.5, 0.55, 0.6], 0.25); }
    }
  }
  function wreck(c, k) { c.spinV = (Math.random() < 0.5 ? -1 : 1) * (6 + k * 2); c.v *= 0.45; c.vy = 3 + k * 3; c.stun = 2.4; c.hp = 100; Fx.explosion(c.x, c.y + 0.8, c.z, 0.8 + k * 0.4); Fx.debris(c.x, c.y + 1, c.z, 8, 14, [0.4, 0.42, 0.46], 0.4); Sfx.explosion(1, Math.hypot(c.x - Player.x, c.z - Player.z)); if (R.cb) R.cb('wreck', c); }
  function shot(x0, y0, z0, x1, y1, z1, dmg) {
    if (!R.on || !R.arms) return false; const T = TYPE[R.kind], dx = x1 - x0, dy = y1 - y0, dz = z1 - z0, l2 = dx * dx + dy * dy + dz * dz || 1; for (const c of R.cars) { const px = c.x - x0, py = c.y + 0.6 - y0, pz = c.z - z0, t = clamp((px * dx + py * dy + pz * dz) / l2, 0, 1), ex = px - dx * t, ey = py - dy * t, ez = pz - dz * t; if (ex * ex + ey * ey + ez * ez > T.hl * T.hl * 0.55) continue; c.hp -= dmg * 0.55; c.v *= 0.99; Fx.sparks(x0 + dx * t, y0 + dy * t, z0 + dz * t, 4, false); if (c.hp <= 0) wreck(c, 0); return true; } return false;
  }
  function blast(x, y, z, rad) { if (!R.on || !R.arms) return; for (const c of R.cars) { const d = Math.hypot(c.x - x, c.y - y, c.z - z); if (d < rad * 0.7 + 1.5) wreck(c, clamp(1.4 - d / rad, 0.3, 1.4)); } }

  /* ---------------- çizim ---------------- */
  let grp = null, gates = null, ghostM = null, soft = null; const K = {};
  function inst(geo, mat, cap, shadow) { const g = new THREE.BufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const li = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); li.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iLite', li); const m = new THREE.InstancedMesh(g, mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; }
  function model(kind) {
    if (!grp) { grp = new THREE.Group(); Gfx.scene.add(grp); } if (K[kind]) return K[kind]; const { C, mt } = Veh, mat = Veh.material({ inst: true }), o = K[kind] = { mat }; if (kind === 'sub' || kind === 'jet') { Relay.model(kind, o, inst, grp); return o; }
    if (kind === 'car') {
      const b = Veh.car('hero', true); o.hi = inst(b.body.build(false), mat, 12, true); o.lo = inst(Veh.car('hero', false).build(false), mat, 12, true); const gm = Veh.glassMat({ opacity: 0.8 }); o.glass = new THREE.InstancedMesh(b.glass.build(false), gm, 12); o.glass.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.glass.frustumCulled = false; o.glass.count = 0; o.glass.renderOrder = 4; grp.add(o.glass); o.wh = inst(Veh.wheel(0.35, 0.26, { capC: C.gold }), mat, 48, true);
      /* kapı ve tavan numaraları */
      const c = makeCanvas(512, 384), g = c.getContext('2d'); g.clearRect(0, 0, 512, 384); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 12; i++) { const x = (i % 4) * 128 + 64, y = Math.floor(i / 4) * 128 + 64; g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(x, y, 58, 0, TAU); g.fill(); g.lineWidth = 5; g.strokeStyle = '#111'; g.stroke(); g.fillStyle = '#111'; g.font = '900 82px "Big Shoulders Stencil", sans-serif'; g.fillText(String(i + 1), x, y + 6); }
      const nm = Gfx.std({ map: canvasTexture(c, true, false, 8), alphaTest: 0.5, roughness: 0.4, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }, { env: true }); o.num = []; for (let i = 0; i < 11; i++) { const u = (i % 4) / 4, v = 1 - (Math.floor(i / 4) + 1) / 3, q = new GeoBuilder(false), e = 0.29, U = [u, v, u + 0.25, v + 1 / 3]; q.quad(-e, 1.262, 0.42 + e, e, 1.262, 0.42 + e, e, 1.262, 0.42 - e, -e, 1.262, 0.42 - e, 0, 1, 0, ...U, 1, 1, 1); q.quad(0.955, 0.38, 0.32, 0.955, 0.38, -0.2, 0.945, 0.78, -0.2, 0.945, 0.78, 0.32, 1, 0, 0, ...U, 1, 1, 1); q.quad(-0.955, 0.38, -0.2, -0.955, 0.38, 0.32, -0.945, 0.78, 0.32, -0.945, 0.78, -0.2, -1, 0, 0, ...U, 1, 1, 1); const m = new THREE.Mesh(q.build(false), nm); m.matrixAutoUpdate = false; m.visible = false; grp.add(m); o.num.push(m); }
      /* yerdeki yumuşak gölge */
      const sc = makeCanvas(32, 64), sg = sc.getContext('2d'), im = sg.createImageData(32, 64); for (let y = 0; y < 64; y++) for (let x = 0; x < 32; x++) { const u = Math.max(0, Math.abs(x / 31 * 2 - 1) - 0.6) / 0.4, v = Math.max(0, Math.abs(y / 63 * 2 - 1) - 0.78) / 0.22; im.data[(y * 32 + x) * 4 + 3] = Math.pow(1 - Math.min(1, Math.hypot(u, v)), 1.5) * 190; } sg.putImageData(im, 0, 0);
      soft = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false, color: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 12); soft.instanceMatrix.setUsage(THREE.DynamicDrawUsage); soft.count = 0; soft.frustumCulled = false; soft.renderOrder = 2; grp.add(soft);
      ghostM = new THREE.Mesh(o.lo.geometry, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } }, vertexShader: 'varying vec3 vN, vP, vL; void main() { vL = position; vec4 m = modelViewMatrix * vec4(position, 1.0); vP = m.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec3 vN, vP, vL; uniform float uT; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(-vP))); float s = 0.6 + 0.4 * sin(vL.y * 60.0 - uT * 5.0); float nr = smoothstep(4.0, 11.0, length(vP)); gl_FragColor = vec4(vec3(0.10, 0.62, 0.95) * (0.10 + 0.9 * f * f) * s * nr, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); ghostM.matrixAutoUpdate = false; ghostM.visible = false; ghostM.renderOrder = 5; grp.add(ghostM);
    } else {
      const m = Boat.parts(), g = m.g, tq = new GeoBuilder(true); void mt; o.hi = inst(g.build(false), mat, 12, true); o.lo = o.hi; const gm = Veh.glassMat({ opacity: 0.7 }); o.glass = new THREE.InstancedMesh(m.gs.build(false), gm, 12); o.glass.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.glass.frustumCulled = false; o.glass.count = 0; o.glass.renderOrder = 6; grp.add(o.glass); void tq;
    }
    return o;
  }
  function hideAll() { for (const k in K) { const o = K[k]; for (const m of [o.hi, o.lo, o.glass, o.wh]) if (m) m.count = 0; if (o.num) for (const m of o.num) m.visible = false; } if (soft) soft.count = 0; if (ghostM) ghostM.visible = false; }
  const WX = [[-0.83, -1.36], [0.83, -1.36], [-0.84, 1.36], [0.84, 1.36]], LI = [0, 0, 0, 0];
  function put(m, M, col) { const i = m.count++; m.instanceMatrix.array.set(M.elements, i * 16); if (m.instanceColor) { _c.set(col); m.instanceColor.array[i * 3] = _c.r; m.instanceColor.array[i * 3 + 1] = _c.g; m.instanceColor.array[i * 3 + 2] = _c.b; } const L = m.geometry.attributes.iLite; if (L) L.array.set(LI, i * 4); }
  function flush(m) { if (!m) return; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; const L = m.geometry.attributes.iLite; if (L) L.needsUpdate = true; }
  function draw(time) {
    if (!grp) return; grp.visible = R.on; if (!R.on) return; const cam = Gfx.camera.position, night = Sky.st.night > 0.22, lite = Gfx.quality === 'low' || Gfx.quality === 'medium'; hideAll();
    for (const c of R.cars) {
      if (c.net !== undefined) continue; const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > (c.kind ? 1.6e7 : 6.5e6)) continue; let kd = c.kind || R.kind, sc = 1; if (c.mt > 0) { const k = c.mt / 0.7; sc = Math.max(0.12, Math.abs(k * 2 - 1)); if (k > 0.5) kd = c.old; } const o = K[kd]; _e.set(c.pit, c.yaw + (c.mt > 0 ? c.mt * 4.5 : 0), c.rol); _q.setFromEuler(_e); _p.set(c.x, c.y, c.z); _s.setScalar(sc); _m.compose(_p, _q, _s); LI[0] = night ? 1.1 : 0.3; LI[1] = c.br > 0.3 ? 1 : night ? 0.32 : 0.04; LI[2] = LI[3] = 0;
      if (kd === 'boat') { put(o.hi, _m, c.col); put(o.glass, _m); continue; }
      if (kd === 'sub') { put(o.hi, _m, c.col); _v.set(0, 0, 9.0 * sc).applyQuaternion(_q).add(_p); _e.set(0, 0, c.wh); _q2.setFromEuler(_e).premultiply(_q); _m.compose(_v, _q2, _s); put(o.wh, _m, 0xffffff); continue; }
      if (kd === 'jet') { if (c.jc === undefined) { _c.set(c.col).lerp(_c2.set(0xffffff), 0.35); c.jc = _c.getHex(); } put(o.hi, _m, c.jc); const fl = (0.8 + 0.35 * Math.random()) * sc; for (const s of [-0.66, 0.66]) { _v.set(s * sc, 0.1 * sc, 7.95 * sc).applyQuaternion(_q).add(_p); _m.compose(_v, _q, _s.set(sc, sc, fl)); o.wh.instanceMatrix.array.set(_m.elements, o.wh.count++ * 16); } continue; }
      _s.set(1, 1, 1);
      const near = d2 < (lite ? 200 : 6400); put(near ? o.hi : o.lo, _m, c.col); if (near) put(o.glass, _m); if (d2 < 14400) { const m = o.num[c.no - 1]; m.visible = true; m.matrix.copy(_m); }
      if (d2 < 40000) { LI[0] = LI[1] = 0; for (let i = 0; i < 4; i++) { _v.set(WX[i][0], 0.35, WX[i][1]).applyQuaternion(_q); _p.set(c.x + _v.x, c.y + _v.y, c.z + _v.z); _e.set(-c.wh, (i < 2 ? c.st : 0) + (i % 2 ? 0 : Math.PI), 0); if (i % 2 === 0) _e.x = c.wh; _q2.setFromEuler(_e).premultiply(_q); _m.compose(_p, _q2, _s); put(o.wh, _m, 0xffffff); } if (c.air < 0.6) { _e.set(Math.atan(0), c.yaw, 0); _e.set(c.pit, c.yaw, c.rol); _q2.setFromEuler(_e); _s.set(2.36, 1, 5.05); _p.set(c.x, c.y + 0.03, c.z); _m.compose(_p, _q2, _s); const i = soft.count++; soft.instanceMatrix.array.set(_m.elements, i * 16); } }
    }
    for (const k in K) { const o = K[k]; for (const m of [o.hi, o.lo, o.glass, o.wh]) flush(m); } if (soft) soft.instanceMatrix.needsUpdate = true; if (R.kind === 'mix') Relay.draw(time); drawGhost(time);
  }

  /* ---------------- şamandıra kapıları ---------------- */
  const GAP = 340, GW = 24; let buoys = [];
  function gatesOn() {
    const p = R.path, n = Math.round(p.len / GAP); if (!gates) {
      const b = new GeoBuilder(true), W1 = [1, 1, 1], D = lin('#1b1e22'); Veh.mt(b, 0.45, 0.05, () => { b.add(new THREE.CylinderGeometry(1.5, 1.7, 1.3, 24), mat4(0, 0.35, 0), W1); b.add(new THREE.CylinderGeometry(0.55, 1.35, 2.6, 20), mat4(0, 2.3, 0), W1); b.add(new THREE.CylinderGeometry(0.62, 0.62, 0.5, 20), mat4(0, 3.8, 0), D); b.add(new THREE.CylinderGeometry(1.72, 1.72, 0.28, 24), mat4(0, 0.3, 0), D); }); Veh.mt(b, 0.2, 0, () => b.add(new THREE.SphereGeometry(0.42, 14, 10), mat4(0, 4.35, 0), W1, 3)); const g = b.build(false); g.setAttribute('iLite', new THREE.InstancedBufferAttribute(new Float32Array(160 * 4), 4));
      gates = new THREE.InstancedMesh(g, Veh.material({ inst: true }), 160); gates.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(480).fill(1), 3); gates.instanceMatrix.setUsage(THREE.DynamicDrawUsage); gates.frustumCulled = false; gates.castShadow = true; Gfx.scene.add(gates);
    }
    buoys = []; for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const q = at(p, i * GAP, s * GW, {}); buoys.push({ x: q.x, z: q.z, s }); _c.set(i === 0 ? 0xffc914 : s < 0 ? 0xc92a1c : 0x1f9a4c); gates.instanceColor.setXYZ(buoys.length - 1, _c.r, _c.g, _c.b); } gates.count = buoys.length; gates.instanceColor.needsUpdate = true; gates.visible = true;
  }
  function bob() { if (!gates || !gates.visible) return; for (let i = 0; i < buoys.length; i++) { const b = buoys[i], h = Sea.height(b.x, b.z), hx = Sea.height(b.x + 2, b.z), hz = Sea.height(b.x, b.z + 2); _e.set(clamp((hz - h) * 0.4, -0.3, 0.3), 0, clamp((h - hx) * -0.4, -0.3, 0.3)); _q.setFromEuler(_e); _p.set(b.x, h, b.z); _s.set(1, 1, 1); _m.compose(_p, _q, _s); gates.instanceMatrix.array.set(_m.elements, i * 16); } gates.instanceMatrix.needsUpdate = true; }

  /* ---------------- hayalet tur ---------------- */
  const GKEY = 'alcak-irtifa.ghost.v1', DT = 0.1; let run = [], rT = 0;
  function loadGhost() { try { const o = JSON.parse(localStorage.getItem(GKEY)); if (o && o.v === 1 && Array.isArray(o.d) && o.d.length > 60 && o.d.length < 40000 && o.t > 10 && o.d.every(x => typeof x === 'number' && isFinite(x))) return o; } catch (e) { /* kayıt yok */ } return null; }
  function rec(dt) { if (!R.solo || !R.run || R.me.lap < 0) return; rT += dt; while (rT >= DT) { rT -= DT; const P = Player; if (run.length < 36000) run.push(Math.round(P.x * 100), Math.round(P.y * 100), Math.round(P.z * 100), Math.round(Math.atan2(-P.fx, -P.fz) * 1000), Math.round(P.pitchDeg * DEG * 1000), Math.round(P.rollDeg * DEG * 1000)); } }
  function ghostLap() { const m = R.me; if (m.lap > 0) { const g = R.ghost || loadGhost(); if (!g || m.last < g.t) { const o = { v: 1, t: Math.round(m.last * 1000) / 1000, d: run.slice() }; R.ghost = o; try { localStorage.setItem(GKEY, JSON.stringify(o)); } catch (e) { /* depolama kapalı */ } } } run = []; rT = 0; if (!R.ghost) R.ghost = loadGhost(); }
  function drawGhost(time) {
    const g = R.ghost, m = R.me; if (!ghostM) return; ghostM.visible = false; if (!g || !R.solo || R.plain || !R.run || m.lap < 0) return; const t = (R.t - m.lapT) / DT, i = Math.floor(t), n = g.d.length / 6; if (i >= n - 1) return; const f = t - i, a = i * 6, b = a + 6, D = g.d, w = (k) => D[a + k] + Forms.wrap((D[b + k] - D[a + k]) / 1000) * 1000 * f, l = (k) => lerp(D[a + k], D[b + k], f);
    _e.set(l(4) / 1000, w(3) / 1000, -l(5) / 1000); _q.setFromEuler(_e); _p.set(l(0) / 100, l(1) / 100 - 0.47, l(2) / 100); _s.set(1, 1, 1); ghostM.matrix.compose(_p, _q, _s); ghostM.visible = true; ghostM.material.uniforms.uT.value = time;
    /* hayalete göre fark */
    let bi = -1, bd = 900; const k0 = Math.max(0, i - 80), k1 = Math.min(n - 1, i + 80); for (let k = k0; k < k1; k += 2) { const dx = D[k * 6] / 100 - Player.x, dz = D[k * 6 + 2] / 100 - Player.z, q = dx * dx + dz * dz; if (q < bd) { bd = q; bi = k; } } R.delta = bi < 0 ? R.delta : t * DT - bi * DT;
  }

  /* ---------------- yarış bitince: araç kendi gider ---------------- */
  const DR = { steer: 0, gas: 0, brake: 0, hand: false, clutch: 0, analog: true, wheel: false };
  function auto() { const m = R.me, p = R.path, P = Player, v = P.speed, L = (R.kind === 'boat' ? 22 : 7) + v * 0.42, i = (m.i + Math.round(L / p.st)) % p.n, a = Math.atan2(-(p.x[i] - P.x), -(p.z[i] - P.z)), h = Math.atan2(-P.fx, -P.fz), e = Forms.wrap(h - a), vt = p.V[(m.i + 2) % p.n] * 0.8; DR.steer = clamp(e * (2.4 + v * 0.05), -1, 1); DR.gas = v < vt - 0.5 ? 0.8 : v < vt ? 0.3 : 0; DR.brake = v > vt + 1 ? Math.min(1, (v - vt) * 0.3) : 0; return DR; }

  /* yakındaki rakibin motor sesi */
  function rumbleOf() { let b = null, bd = 90; const cam = Gfx.camera; for (const c of R.cars) { if (c.off) continue; const d = Math.hypot(c.x - cam.position.x, c.y - cam.position.y, c.z - cam.position.z); if (d < bd) { bd = d; b = c; } } if (!Sfx.rival) return; if (!b) { Sfx.rival(0); return; } const kd = b.kind || R.kind; _v.set(b.x, b.y, b.z).applyMatrix4(cam.matrixWorldInverse); const g = Math.min(6, 1 + Math.floor(b.v / 14)), k = kd !== 'car' ? b.v / (kd === 'jet' ? 95 : 50) : clamp(0.3 + (b.v / 14 % 1) * 0.6 + g * 0.02, 0.25, 1); Sfx.rival(Math.pow(1 - bd / 90, 2), k, clamp(_v.x / Math.max(8, bd), -1, 1), kd === 'jet' ? 'car' : kd === 'sub' ? 'boat' : kd); }

  /* ---------------- göstergeler ---------------- */
  const fmt = (t) => { t = Math.round(Math.max(0, t) * 100) / 100; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s.toFixed(2).replace('.', ','); };
  let mapKey = '', mapS = null, MB = null;
  function mapSprite(K2, S) {
    const p = R.path, key = R.kind + S; if (mapKey !== key) { mapKey = key; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.n; i++) { x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]); } const k = (S - 26) / Math.max(x1 - x0, z1 - z0); MB = { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, k }; }
    mapS = K2.sprite('parkur' + key, S, S, (g) => { g.fillStyle = 'rgba(8,10,12,.5)'; g.fillRect(-S / 2, -S / 2, S, S); g.lineJoin = 'round'; for (const [w, c] of [[8, 'rgba(0,0,0,.7)'], [4.4, '#f4f1e8']]) { g.beginPath(); for (let i = 0; i <= (p.closed === false ? p.n - 1 : p.n); i += 4) { const j = i % p.n, x = (p.x[j] - MB.cx) * MB.k, y = (p.z[j] - MB.cz) * MB.k; if (i) g.lineTo(x, y); else g.moveTo(x, y); } if (p.closed !== false) g.closePath(); g.lineWidth = w; g.strokeStyle = c; g.stroke(); } const x = (p.x[0] - MB.cx) * MB.k, y = (p.z[0] - MB.cz) * MB.k; g.fillStyle = '#ffc914'; g.fillRect(x - 6, y - 1.6, 12, 3.2); }); return mapS;
  }
  function map(K2, cx, cy, S) { const s = mapSprite(K2, S); K2.stamp(s, cx, cy); const dot = (x, z, r, c) => { const px = cx + (x - MB.cx) * MB.k, py = cy + (z - MB.cz) * MB.k; K2.rect(px - r - 1, py - r - 1, 2 * r + 2, 2 * r + 2, 'rgba(0,0,0,.8)'); K2.rect(px - r, py - r, 2 * r, 2 * r, c); }; for (const c of R.cars) if (!c.off) dot(c.x, c.z, 3, c.hex); dot(Player.x, Player.z, 4.6, '#ffffff'); dot(Player.x, Player.z, 3, '#ff3a22'); }
  function hud(K2, small) {
    if (!R.on) return; const W = K2.W, m = R.me, N = R.all.length, Y = K2.COL.yellow, L = K2.COL.line, ty = W < 600 ? 42 : 0;
    const lt = R.run ? (R.solo ? (m.lap < 0 ? 0 : R.t - m.lapT) : m.done || R.t) : 0; K2.rect(W / 2 - 74, 12 + ty, 148, 36, 'rgba(8,10,12,.62)'); K2.clock(fmt(lt), W / 2, 31 + ty, Y, K2.F_BIG, 14.4);
    if (R.solo) { const g = R.ghost, b = g ? g.t : 0; K2.txt(b ? 'EN İYİ ' + fmt(b) : 'İLK TURUN KAYDEDİLİR', W / 2, 60 + ty, L, K2.F_TXT); if (g && R.run && m.lap >= 0 && R.delta !== undefined && R.t - m.lapT > 2) { const d = R.delta; K2.txt((d > 0 ? '+' : '−') + Math.abs(d).toFixed(2).replace('.', ','), W / 2, 78 + ty, d > 0 ? K2.COL.red : '#8dffb8', K2.F_NUM); } } else if (m.laps.length) K2.txt('SON TUR ' + fmt(m.last), W / 2, 60 + ty, L, K2.F_TXT);
    const rx = W - 22; if (!R.solo) { K2.txt(String(m.pos), rx - 46, 40, Y, K2.F_SPD, 'right'); K2.txt('/' + N, rx, 47, L, K2.F_BIG, 'right'); if (!ty) K2.txt('SIRA', rx - 108, 24, L, K2.F_TXT, 'right'); }
    if (R.laps > 1 && !R.solo) K2.txt('TUR ' + clamp(m.lap + 1, 1, R.laps) + '/' + R.laps, rx, 80, L, K2.F_NUM, 'right'); else if (R.solo) K2.txt('TUR ' + Math.max(1, m.lap + 1), rx, 34, L, K2.F_BIG, 'right'); else K2.txt('%' + Math.round(clamp((m.total - (R.path.s0 || 0)) / (R.goal - (R.path.s0 || 0)), 0, 1) * 100), rx, 80, L, K2.F_NUM, 'right'); if (R.kind === 'mix') Relay.hud(K2, small);
    const gap = (c, i) => (c.out ? 'çıktı' : c.done ? fmt(c.done) : i === 0 || !R.run ? '' : '+' + Math.max(0, (R.order[0].total - c.total) / Math.max(14, c.v)).toFixed(1).replace('.', ','));
    const wide = !small && !Input.touch && K2.H > 304 + N * 22, list = !R.solo && (wide || (R.net && m.done && !Hud.busy)), X = wide ? 20 : W / 2 - 98, T0 = wide ? 78 : clamp((K2.H - N * 22) / 2 + 14, 58 + ty, 200);      // alçak pencerede radarın üstüne binmesin; telefonda sonuç ortada durur
    if (list && K2.h3) {
      if (K2.time - (hud.t || -9) > 0.2 || K2.time < hud.t) { hud.t = K2.time; hud.k = R.order.map((c, i) => c.name + gap(c, i)).join('|'); }
      Hud3D.board(X, T0, 196, N * 22, hud.k, (g) => { for (let i = 0; i < N; i++) { const c = R.order[i], y = i * 22, me = c.me; g.fillStyle = me ? '#ffc914' : i % 2 ? '#15181c' : '#1d2126'; g.fillRect(0, y, 196, 21); g.fillStyle = c.hex; g.fillRect(0, y, 6, 21); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = K2.F_NUM; g.fillStyle = me ? '#111' : Y; g.fillText(String(i + 1), 21, y + 12); g.textAlign = 'left'; g.font = '700 13px "Barlow Semi Condensed", sans-serif'; g.fillStyle = me ? '#111' : '#fff'; g.fillText(c.name, 38, y + 12); g.textAlign = 'right'; g.fillText(gap(c, i), 190, y + 12); } });
    } else if (list) for (let i = 0; i < N; i++) { const c = R.order[i], y = T0 + i * 22, me = c.me; K2.rect(X, y, 196, 20, me ? 'rgba(255,201,20,.94)' : 'rgba(8,10,12,.55)'); K2.rect(X, y, 5, 20, c.hex); K2.txt(String(i + 1), X + 20, y + 11, me ? '#ffffff' : Y, K2.F_NUM); K2.txt(c.name, X + 36, y + 11, '#ffffff', K2.F_TXT, 'left'); const g = gap(c, i); if (g && R.run) K2.txt(g, X + 190, y + 11, '#ffffff', K2.F_TXT, 'right'); }
    if (m.done) return; if (R.wrong > 1.2 && Math.floor(K2.time * 4) % 2 === 0) K2.txt('TERS YÖNDESİN', W / 2, K2.H * 0.3, K2.COL.red, K2.F_WARN); else if (R.off > 0.5) K2.txt('YOLDAN ÇIKTIN', W / 2, K2.H * 0.3, Y, K2.F_WARN); else if (R.draft > 0.35) { const y = K2.H - 36, k = clamp(R.draft, 0, 1); K2.rect(W / 2 - 78, y - 14, 156, 27, 'rgba(8,10,12,.62)'); K2.rect(W / 2 - 78, y + 10, 156 * k, 3, K2.COL.sky); K2.txt('HAVA KORİDORU', W / 2, y - 1, K2.COL.sky, K2.F_TXT); }
  }
  return { TK, rank, geo: (k) => K[k].lo.geometry, R, setup, stop, step, draw, bump, shot, blast, at, seaPath, prep, slot, respawn, auto, hud, map, gatesOn, fmt, loadGhost, NAMES, TYPE };
})();
