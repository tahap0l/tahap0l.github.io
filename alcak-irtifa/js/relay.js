'use strict';
/* Dönüşüm yarışı: şehirden boğaza, su altından dağ geçidine tek parkur. Kapıdan geçen makine sıradaki biçimine döner, rakipler de öyle.
   Parkur, kapılar, hız halkaları, yol çizgisi ve oyuncunun geçişleri burada; rakip sürücüler race.js'te */

const Relay = (() => {
  const KINDS = ['car', 'boat', 'sub', 'jet'], FORM = { car: 1, boat: 4, sub: 5, jet: 0 }, NAME = { car: 'ARABA', boat: 'HÜCUMBOT', sub: 'DENİZALTI', jet: 'JET' }, ICO = { car: 'car', boat: 'boat', sub: 'sub', jet: 'jet' };
  const TIP = { car: 'W gaz · A/D yön · Shift nitro', boat: 'W gaz · A/D dümen · Shift turbo', sub: 'W gaz · A/D dümen · Shift turbo', jet: 'Fareyle yönlen · Shift art yakıcı' };
  const DEEP = 11, GOLD = 0xffc914, A = {}, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), Z1 = new THREE.Vector3(0, 0, 1);
  let P0 = null, chain = 0, fx = 0;

  /* ---------------- parkur ---------------- */
  function path() {
    if (P0) { for (const g of P0.gates) g.done = false; for (const b of P0.boost) b.hit = 0; return P0; }
    const m = Terrain.main, W = [], w = (x, z) => W.push([x, z, 0]), L0 = 6690;
    for (let z = 724; z > 268; z -= 16) w(840, z); for (let a = 0; a <= 90; a += 15) w(864 - 24 * Math.cos(a * DEG), 264 - 24 * Math.sin(a * DEG)); for (let x = 878; x <= 1478; x += 16) w(x, 240);
    for (const q of [[1500, 240], [1530, 238.5], [1570, 234], [1615, 224], [1660, 207], [1704, 182], [1744, 148], [1778, 104], [1802, 52], [1815, -4], [1819, -66], [1815, -132], [1806, -204], [1796, -280], [1789, -360], [1787, -445], [1791, -530], [1800, -615], [1811, -700], [1822, -785], [1833, -870], [1846, -955],
      [1868, -1040], [1908, -1122], [1970, -1194], [2052, -1248], [2148, -1276], [2248, -1272], [2344, -1240], [2434, -1184], [2516, -1108], [2592, -1018], [2664, -918], [2734, -812], [2804, -702], [2876, -590], [2950, -478], [3026, -368], [3102, -262], [3174, -158], [3234, -52], [3272, 50], [3290, 150], [3288, 250], [3262, 346], [3214, 436], [3150, 518], [3076, 592], [2996, 658], [2914, 716], [2838, 765]]) w(q[0], q[1]);
    for (let s = L0; s <= m.len + 440; s += 14) { Race.at(m, s, 0, A); w(A.x, A.z); }
    const p = Terrain.makePath(W, false), n = p.n, near = (x, z, a, b) => { let r = a, d = 1e18; for (let i = a; i < b; i++) { const q = (p.x[i] - x) ** 2 + (p.z[i] - z) ** 2; if (q < d) { d = q; r = i; } } return r; };
    const g1 = near(1475, 240, 0, n), g2 = near(1789, -360, g1, n), g3 = near(1846, -955, g2, n), g4 = near(m.x[Math.round(L0 / m.st)], m.z[Math.round(L0 / m.st)], g3, n), fin = near(m.x[0], m.z[0], g4, n), cut = [g1, g2, g3, g4], seq = ['car', 'boat', 'sub', 'jet', 'car'];
    p.seq = seq; p.leg = []; for (let i = 0, k = 0; i < n; i++) { while (k < 4 && i >= cut[k]) k++; p.leg.push(seq[k]); } p.s0 = 62; p.fin = fin * p.st;
    /* yükseklikler */
    const Y = p.y, st = p.st, re = near(1455.6, 240, 0, n), yr = Math.max(0, Ramps.at(1455.3, 240)); Y.fill(0); p.b.fill(0);
    for (let i = 0; i < re; i++) Y[i] = Math.max(0, Ramps.at(p.x[i], p.z[i])); for (let i = re; i < g2; i++) { const d = (i - re) * st; Y[i] = Math.max(WATER_Y, yr + 0.2 * d - 0.0036 * d * d); }
    for (let i = g2; i < g3; i++) { const k = smoothstep(0, 75, (i - g2) * st) * smoothstep(0, 95, (g3 - i) * st); Y[i] = WATER_Y - 0.4 - (DEEP + 1.5) * k; }
    const yq = i => Terrain.nearQ(p.x[i], p.z[i]), road = i => { const q = yq(i); return q ? m.y[q.i] : 0; }, yE = road(g4) + 27, top = [];
    for (let i = g3; i < g4; i++) { const h = p.x[i] > 2100 ? Terrain.top(p.x[i], p.z[i], 46) : WATER_Y; top.push(Math.max(46, h + 44)); }
    let a = top.map((_, i) => { let v = 0; for (let k = -11; k <= 11; k++) { const q = top[clamp(i + k, 0, top.length - 1)]; if (q > v) v = q; } return v; }); const blur = (r) => { for (let q = 0; q < r; q++) { const b = a.slice(); for (let i = 1; i < a.length - 1; i++) a[i] = b[i] * 0.5 + (b[i - 1] + b[i + 1]) * 0.25; } }; blur(70);
    for (let i = 0; i < a.length; i++) a[i] = Math.min(a[i], WATER_Y + 8 + i * st * 0.4, yE + (a.length - 1 - i) * st * 0.27); a[0] = WATER_Y + 8; blur(14); for (let i = 0; i < a.length; i++) Y[g3 + i] = a[i];
    for (let i = g4; i < n; i++) { const q = yq(i); if (q) { Y[i] = m.y[q.i]; p.b[i] = m.b[q.i]; } }
    /* kapılar */
    const G = (i, kind, y, r) => ({ i, s: i * st, kind, x: p.x[i], y, z: p.z[i], tx: p.tx[i], tz: p.tz[i], r, done: false }); p.gates = [G(g1, 'boat', 5.4, 10), G(g2, 'sub', WATER_Y + 3, 13), G(g3, 'jet', WATER_Y + 8, 15), G(g4, 'car', yE, 17)];
    /* hız halkaları ve asfalttaki hız şeritleri */
    p.boost = []; const add = (s, d, r, dy) => { const kind = p.leg[Math.floor(s / st)]; Race.at(p, s, d, A); p.boost.push({ s, d, r, kind, x: A.x, y: A.y + (dy || 0), z: A.z, tx: A.tx, tz: A.tz, g: A.g, hit: 0 }); }, S = cut.map(i => i * st); let k = 0; const alt = (v) => (k++ % 2 ? -v : v);
    for (const s of [190, 385, 610, 780, 940]) add(s, alt(2.6), 2.6); for (let s = S[0] + 170; s < S[1] - 70; s += 145) add(s, alt(7), 9, 0); for (let s = S[1] + 120; s < S[2] - 110; s += 118) add(s, alt(5), 8.5, 0); for (let s = S[2] + 230; s < S[3] - 130; s += 236) add(s, alt(5), 15, 0); for (let s = S[3] + 210; s < p.fin - 50; s += 215) add(s, alt(2.6), 2.6);
    return (P0 = p);
  }
  /* Makine değişince hız birden düşmesin: yeni bacağın başında önceki azami hız sürer */
  function ease(p, V, T) { for (const g of p.gates) { const a = T[p.leg[g.i - 1]].vmax, b = T[g.kind].vmax; if (a <= b) continue; for (let i = g.i; i < Math.min(p.n, g.i + 45); i++) V[i] = Math.max(V[i], lerp(a * 0.86, b, (i - g.i) / 45)); } }

  /* ---------------- oyuncu ---------------- */
  const nextGate = () => { const p = Race.R.path; for (const g of p.gates) if (!g.done) return g; return null; };
  function progress(t0, m) {
    const p = Race.R.path, P = Player, t1 = m.total; for (const g of p.gates) if (!g.done && t0 < g.s && t1 >= g.s) { pass(g, m); return; }
    for (const b of p.boost) if (!b.hit && t0 < b.s && t1 >= b.s) { const off = b.kind === 'jet' ? Math.hypot(m.d - b.d, P.y - b.y) : Math.abs(m.d - b.d); b.hit = off < b.r + (b.kind === 'car' ? 1 : 2.5) ? 1 : 2; if (b.hit === 1) kick(b); else chain = 0; }
    /* sıradaki halka ya da kapı ekranda işaretlenir */
    let q = null; for (const b of p.boost) if (!b.hit && b.s > t1) { q = b; break; } const g = nextGate(); if (g && (!q || g.s < q.s)) q = g; Events.marks(q && m.kind !== 'car' ? [{ x: q.x, y: q.y, z: q.z, alive: true, r: q.r, K: { h: 0 } }] : []);
  }
  function kick(b) {
    chain = Math.min(5, chain + 1); const P = Player, k = 1 + chain * 0.12; P.fuel = Math.min(P.tank, P.fuel + P.tank * 0.35); if (b.kind === 'car') Car.v.addScaledVector(Car.F, 6.5 * k); else if (b.kind === 'boat') { Boat.S.vx += P.fx * 6 * k; Boat.S.vz += P.fz * 6 * k; } else if (b.kind === 'sub') Sub.S.v = Math.min(54, Sub.S.v + 7 * k); else P.speed += 15 * k;
    Sfx.gate2(); Pads.rumble(0.3, 0.4, 110); fx = 1; Gfx.flash(b.x, b.y + 1, b.z, 60, 0.22, 0x38d8ff); if (chain > 1) Hud.popup(P.x + P.fx * 6, P.y + 3, P.z + P.fz * 6, '×' + chain, 'HIZ ZİNCİRİ');
  }
  function pass(g, m) {
    g.done = true; const P = Player, off = Math.hypot(m.d, g.kind === 'car' ? P.y - g.y : 0), miss = off > g.r * 1.7, mid = off < g.r * 0.4; change(g.kind, m); if (miss) { Race.R.t += 2; Sfx.deny(); Hud.banner('KAPI DIŞI', '+2 saniye', 'warn'); } else { Hud.banner(NAME[g.kind], (mid ? 'TAM ORTADAN' + (Input.touch || Input.pad ? '' : ' · ') : '') + (Input.touch || Input.pad ? '' : TIP[g.kind]), mid ? 'good' : 'info'); if (mid) { P.fuel = P.tank; World.points(150); } }
  }
  function change(kind, m) {
    const P = Player, v = P.speed, p = Race.R.path, o = { force: true, quiet: true }; m.kind = kind; P.cam = P.cam === 1 ? 1 : 0;
    /* Kapıya yan giren makine yeni biçimine parkura dönük başlar */
    Race.at(p, m.total + 6, 0, A); const a0 = Math.atan2(-A.tx, -A.tz), e0 = Forms.wrap(Math.atan2(-P.fx, -P.fz) - a0); if (Math.abs(e0) > 0.18) { const y = a0 + Math.sign(e0) * 0.18, h = Math.hypot(P.vx, P.vz); P.fx = -Math.sin(y); P.fz = -Math.cos(y); P.vx = P.fx * h; P.vz = P.fz * h; }
    if (kind === 'car') { Race.at(p, m.total + 40 + v * 0.35, 0, A); o.to = { x: A.x, z: A.z, y: A.y + 0.9, yaw: Math.atan2(-A.tx, -A.tz), v: clamp(v, 30, 52), dur: 0.7, h: 2 }; }
    Forms.go(FORM[kind], o); if (kind === 'sub') { Sub.S.v = clamp(v, 22, 40); Sub.S.deep = DEEP; Sub.S.k = 1.45; } else if (kind === 'jet') { P.speed = Math.max(P.speed, Save.stat('engine').cruise * 1.12); } P.inv = Math.max(P.inv, 2); P.fuel = Math.max(P.fuel, P.tank * 0.6); Race.R.off = 0;
  }
  /* Denizaltı çıkış kapısına yaklaşınca kendiliğinden yükselir */
  function assist(m) { if (m.kind !== 'sub') return; const g = nextGate(); if (g && g.kind === 'jet') { const d = g.s - m.total; Sub.S.deep = d < 125 ? 0 : Math.max(Sub.S.deep, DEEP - 2); } }
  /* Yarış yoluna geri koyar */
  function put(quiet) {
    const R = Race.R, m = R.me, p = R.path, P = Player, k = m.kind, g = nextGate(); if (g && k === 'car' && g.kind === 'boat' && g.s - m.total < 34) { pass(g, m); return; } Race.at(p, m.total, 0, A); const yaw = Math.atan2(-A.tx, -A.tz), v = k === 'jet' ? Save.stat('engine').cruise : k === 'car' ? 8 : 10, s = { x: A.x, y: k === 'boat' ? WATER_Y + 1 : k === 'car' ? A.y + 0.7 : A.y, z: A.z, vx: A.tx * v, vy: 0, vz: A.tz * v, yaw, speed: v, from: FORM[k] };
    if (k === 'jet') { P.toJet(s); P.inv = Math.max(P.inv, 2); } else { const F = Forms.impl[FORM[k]]; F.enter(s); Forms.rig.reset(yaw); if (k === 'sub') { Sub.S.k = 1.45; const d = g ? g.s - m.total : 0; Sub.S.deep = d < 125 ? 0 : DEEP; Sub.pos.y = A.y; } } Forms.camSave(); Forms.st.blend = 1; m.d = 0; chain = 0; if (!quiet) { Sfx.warp(); Hud.banner('YOLA DÖNÜLDÜ', '', 'info'); }
  }
  function wet() { const m = Race.R.me, g = nextGate(); if (g && g.kind === 'boat' && m.kind === 'car' && g.s - m.total < 110) { pass(g, m); return true; } return false; }

  /* ---------------- rakipler ---------------- */
  function turn(c, k) { c.old = c.kind; c.kind = k; c.mt = 0.7; c.fly = 0; const cam = Gfx.camera.position, d = Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z); if (d > 900) return; Gfx.flash(c.x, c.y + 1.5, c.z, 46, 0.4, 0xffc060); Fx.sparks(c.x, c.y + 1.5, c.z, 14, false); if (k === 'sub' || k === 'jet') Fx.splash(c.x, c.z, 1.6); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; Gfx.fire.emit(c.x, c.y + 1.5, c.z, Math.cos(a) * 9 + c.tx * c.v, 2, Math.sin(a) * 9 + c.tz * c.v, 0.5, 1.4, 0.3, 3, 1.7, 0.4, 0.8, 1.5, 0); } }
  function trail(c, dt, d2) {
    if (c.kind === 'sub') { const deep = c.y < WATER_Y - 2.2; c.foam += dt * (4 + c.v * 0.6); while (c.foam > 1) { c.foam--; const x = c.x - c.tx * 9 + (Math.random() - 0.5) * 1.6, z = c.z - c.tz * 9 + (Math.random() - 0.5) * 1.6; if (deep) Gfx.smoke.emit(x, c.y + (Math.random() - 0.5) * 1.6, z, 0, 1.6 + Math.random() * 1.6, 0, 1.6, 0.14, 0.5, 0.75, 0.92, 1, 0.45, 0.8, 1.2); else Gfx.smoke.emit(x, WATER_Y + 0.2, z, 0, 1, 0, 0.9, 0.5, 1.8, 0.86, 0.93, 0.96, 0.25, 1, -3); } if (!deep) Sea.Wake.add('r' + c.id, c.x - c.tx * 7.4, c.z - c.tz * 7.4, 1.5, clamp(c.v / 14, 0, 0.8)); return; }
    if (d2 > 9e5) return; c.foam += dt * 26; while (c.foam > 1) { c.foam--; const s = Math.sin(c.rol) * 5.6, h = Math.cos(c.rol) * 5.6, rx = -c.tz, rz = c.tx; for (const e of [-1, 1]) Fx.trail(c.x + rx * h * e - c.tx * 4, c.y - s * e * -1, c.z + rz * h * e - c.tz * 4, 0.42, 0.7, 0.96, 0.16); }
  }
  /* Rakiplerin denizaltı ve jet modelleri */
  function model(kind, o, inst, grp) {
    if (kind === 'sub') { Forms.get(5); const h = Sub.hull(); o.hi = o.lo = inst(h.deck, o.mat, 12, true); o.wh = inst(h.prop, o.mat, 12, false); return; }
    o.mat = Jet.skin(1); o.hi = o.lo = inst(Jet.flyGeo(), o.mat, 12, true); const f = new THREE.InstancedMesh(Jet.build().flame, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }), 24); f.instanceMatrix.setUsage(THREE.DynamicDrawUsage); f.frustumCulled = false; f.count = 0; f.renderOrder = 19; grp.add(f); o.wh = f;
  }

  /* ---------------- kapı, halka ve yol çizgisi çizimi ---------------- */
  let root = null, gates = [], rings = null, pads = null, line = null, filmU = null, holoU = null, spin = null; const SEG = 84;
  function build() {
    root = new THREE.Group(); root.visible = false; Gfx.scene.add(root); const D = lin('#1b1e22'), Y = lin('#f2b705'), S = lin('#6b737b');
    /* kapı çemberi: çelik kasnak, sarı pabuçlar, içte ışıklı tüp */
    const g = new GeoBuilder(true), N = 24; g.add(new THREE.TorusGeometry(1.045, 0.05, 10, 72), mat4(0, 0, 0), D); g.add(new THREE.TorusGeometry(0.985, 0.017, 8, 72), mat4(0, 0, 0.012), lin('#ffc14a'), 5); g.add(new THREE.TorusGeometry(0.985, 0.017, 8, 72), mat4(0, 0, -0.03), lin('#ffc14a'), 5);
    for (let i = 0; i < N; i++) { const a = i / N * TAU; g.add(new THREE.BoxGeometry(0.09, 0.13, 0.15), mat4(Math.cos(a) * 1.075, Math.sin(a) * 1.075, 0, 0, 0, a), i % 2 ? Y : D); if (i % 6 === 0) { g.add(new THREE.BoxGeometry(0.2, 0.2, 0.24), mat4(Math.cos(a) * 1.13, Math.sin(a) * 1.13, 0, 0, 0, a), S); g.add(new THREE.CylinderGeometry(0.05, 0.075, 0.1, 14), mat4(Math.cos(a) * 1.13, Math.sin(a) * 1.13 - 0.15, 0), lin('#5ad8ff'), 3.5); } }
    const ring = g.build(false), mat = Gfx.glowMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.65 }, 1, true), k = new GeoBuilder(true); for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; k.add(new THREE.BoxGeometry(0.022, 0.16, 0.022), mat4(Math.cos(a) * 1.24, Math.sin(a) * 1.24, 0, 0, 0, a), lin('#ffd98a'), 4); } spin = k.build(false);
    filmU = { uT: { value: 0 }, uC: { value: new THREE.Color(1, 0.62, 0.1) } }; holoU = { uT: filmU.uT };
    const film = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: filmU, vertexShader: 'varying vec2 vP; varying float vD; void main() { vP = position.xy; vec4 m = modelViewMatrix * vec4(position, 1.0); vD = -m.z; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec2 vP; varying float vD; uniform float uT; uniform vec3 uC; void main() { float r = length(vP), a = atan(vP.y, vP.x); float w = sin(a * 5.0 + r * 9.0 - uT * 3.0) * 0.5 + 0.5, z = sin(r * 34.0 + uT * 7.0) * 0.5 + 0.5; float e = pow(clamp(r, 0.0, 1.0), 5.0); float f = (0.05 + 0.20 * w * z + 0.75 * e) * smoothstep(7.0, 34.0, vD) * smoothstep(2600.0, 900.0, vD); gl_FragColor = vec4(uC * f, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const holo = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: holoU, vertexShader: 'varying vec3 vN, vP; varying float vY; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); vY = position.y; vP = m.xyz; vN = normalMatrix * normal; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec3 vN, vP; varying float vY; uniform float uT; void main() { float f = 1.0 - abs(dot(normalize(vN), normalize(-vP))); float s = 0.55 + 0.45 * sin(vY * 30.0 - uT * 6.0); float a = (0.16 + 0.95 * f * f) * s * smoothstep(2200.0, 700.0, length(vP)); gl_FragColor = vec4(vec3(0.18, 0.85, 1.25) * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    for (const q of path().gates) {
      const o = new THREE.Group(), r = q.r, m = new THREE.Mesh(ring, mat); m.scale.setScalar(r); m.castShadow = true; o.add(m); const s = new THREE.Mesh(spin, mat); s.scale.setScalar(r); o.add(s); const f = new THREE.Mesh(new THREE.CircleGeometry(1, 64), film()); f.scale.setScalar(r * 0.975); f.renderOrder = 18; o.add(f);
      /* üstte makinenin adı ve dönen ışıktan maketi */
      const t = new GeoBuilder(true), H = r * 0.24, L = [...NAME[q.kind]].map(c => Text3D.glyph(c, 0.3, 0.02)), w = L.reduce((a, b) => a + b.adv, 0); let x = -w / 2; for (const l of L) { if (l.geo) t.add(l.geo, mat4((x + l.adv / 2 - l.adv / 2) * H, 0, 0, 0, 0, 0, H), lin('#ffc23a'), 1.6); x += l.adv; } const tm = new THREE.Mesh(t.build(false), mat); tm.position.y = r * 1.24; tm.castShadow = true; o.add(tm);
      const hg = Race.geo(q.kind); hg.computeBoundingSphere(); const h = new THREE.Mesh(hg, holo); h.scale.setScalar(r * 0.62 / hg.boundingSphere.radius); h.position.y = r * 1.24 + H + r * 0.42; h.renderOrder = 18; o.add(h);
      o.position.set(q.x, q.y, q.z); o.rotation.y = Math.atan2(-q.tx, -q.tz); root.add(o); gates.push({ q, o, s, h, f });
    }
    const n = P0.boost.filter(b => b.kind !== 'car').length, c = P0.boost.length - n; rings = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.035, 10, 64), new THREE.MeshBasicMaterial({ toneMapped: false, fog: true }), n); rings.setColorAt(0, _c.set(1, 1, 1)); rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rings.instanceColor.setUsage(THREE.DynamicDrawUsage); rings.frustumCulled = false; root.add(rings);
    /* asfalttaki hız şeridi: üç ok */
    const pg = new GeoBuilder(false), B = [1, 1, 1]; for (let i = 0; i < 4; i++) { const z = 3.4 - i * 2.3; for (const s of [-1, 1]) { const a = [s * 2.1, 0.09, z], b = [s * 2.1, 0.09, z - 1.05], d = [0, 0.09, z - 1.7], e = [0, 0.09, z - 2.75]; const v = s > 0 ? [a, b, e, d] : [d, e, b, a]; pg.quad(...v[0], ...v[1], ...v[2], ...v[3], 0, 1, 0, 0, i / 4, 1, i / 4, B[0], B[1], B[2]); } }
    pads = new THREE.InstancedMesh(pg.build(false), new THREE.MeshBasicMaterial({ toneMapped: false, fog: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), c); pads.setColorAt(0, _c.set(1, 1, 1)); pads.instanceColor.setUsage(THREE.DynamicDrawUsage); pads.frustumCulled = false; root.add(pads);
    /* yol çizgisi: oyuncunun önünde akan oklar */
    const lg = new THREE.BufferGeometry(), pos = new Float32Array(SEG * 6), uv = new Float32Array(SEG * 6), ix = []; for (let i = 0; i < SEG - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } lg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('aU', new THREE.BufferAttribute(uv, 3).setUsage(THREE.DynamicDrawUsage)); lg.setIndex(ix);
    line = new THREE.Mesh(lg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: filmU, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, vertexShader: 'attribute vec3 aU; varying vec3 vU; void main() { vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 vU; uniform float uT; void main() { float x = abs(vU.x), c = fract((vU.y + x * 3.4) / 13.0 - uT * 1.15), w = fwidth(vU.y) / 13.0 + 0.01; float a = smoothstep(0.0, w + 0.02, c) * smoothstep(0.34 + w, 0.34, c) * 0.62; a = max(a, smoothstep(0.86, 0.90, x) * 0.5); a *= smoothstep(0.0, 26.0, vU.z) * smoothstep(300.0, 170.0, vU.z); gl_FragColor = vec4(vec3(1.0, 0.70, 0.07) * 1.25, a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); line.frustumCulled = false; line.renderOrder = 4; root.add(line);
  }
  const LW = { car: 1.25, boat: 2.6, sub: 1.6, jet: 2.6 }, LY = { car: 0.1, boat: 1.0, sub: -3.4, jet: -6.5 };
  function ribbon(m, p) {
    const P = line.geometry.attributes.position.array, U = line.geometry.attributes.aU.array; for (let k = 0; k < SEG; k++) { const i = Math.min(p.n - 1, m.i + k), kd = p.leg[i], w = LW[kd], x = p.x[i], z = p.z[i], fl = kd === 'boat' && p.y[i] > WATER_Y + 0.5, y = p.y[i] + (fl ? -1.5 : LY[kd]), tb = kd === 'car' ? Math.tan(p.b[i]) : 0, h = kd === 'boat' && !fl ? Sea.height(x, z) + 0.7 : y; for (const s of [-1, 1]) { const o = (k * 2 + (s > 0 ? 1 : 0)) * 3; P[o] = x - p.tz[i] * w * s; P[o + 1] = h - s * w * tb; P[o + 2] = z + p.tx[i] * w * s; U[o] = s; U[o + 1] = i * p.st; U[o + 2] = i * p.st - m.total; } }
    line.geometry.attributes.position.needsUpdate = line.geometry.attributes.aU.needsUpdate = true;
  }
  function draw(time) {
    const R = Race.R, p = R.path, m = R.me; if (!root || !root.visible) return; filmU.uT.value = time; for (const g of gates) { g.o.visible = !g.q.done || g.q.s > m.total - 160; g.s.rotation.z = time * 0.7; g.h.rotation.y = time * 0.9; g.f.visible = !g.q.done; g.o.position.y = g.q.y + (g.q.kind === 'boat' || g.q.kind === 'car' ? Math.sin(time * 1.3 + g.q.i) * 0.35 : 0); }
    let ri = 0, pi = 0, k = 0; for (const b of p.boost) {
      const dn = b.hit === 1, nx = !b.hit && b.s > m.total ? k++ : 9, e = dn ? 0.0001 : 1, br = nx === 0 ? 1 + 0.25 * Math.sin(time * 9) : nx === 1 ? 0.7 : 0.42; if (b.kind === 'car') { _q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(-b.tx, -b.tz)); _m.compose(_p.set(b.x, b.y, b.z), _q, _s.set(e, 1, e)); pads.setMatrixAt(pi, _m); _c.setRGB(0.1 * br, 1.9 * br, 2.6 * br); pads.setColorAt(pi++, _c); }
      else { const h = b.kind === 'boat' ? Math.max(b.y, Sea.height(b.x, b.z)) + b.r * 0.32 : b.y; _v.set(b.tx, b.kind === 'jet' ? b.g : 0, b.tz).normalize(); _q.setFromUnitVectors(Z1, _v); _m.compose(_p.set(b.x, h, b.z), _q, _s.setScalar(b.r * e)); rings.setMatrixAt(ri, _m); _c.setRGB(0.1 * br, 1.7 * br, 2.6 * br); rings.setColorAt(ri++, _c); }
    } _s.set(1, 1, 1); rings.instanceMatrix.needsUpdate = rings.instanceColor.needsUpdate = pads.instanceMatrix.needsUpdate = pads.instanceColor.needsUpdate = true; if (pads.count) pads.instanceMatrix.needsUpdate = true;
    line.visible = !m.done && Events.E.phase !== 'intro'; if (line.visible) ribbon(m, p); fx = Math.max(0, fx - 0.02);
  }
  /* Trafiğe kapanan kavşaklar: başlangıç caddesi ve sahile inen sokak */
  const shut = (i, j) => (i === 19 && j >= 14 && j <= 18) || (j === 14 && i >= 19);
  /* Viraj ve rampa önü park yasağı */
  const clear = (x, z) => Math.hypot(x - 852, z - 254) < 74 || (Math.abs(z - 240) < 16 && x > 1350) || (Math.abs(x - 840) < 16 && z > 640 && z < 740);
  function open() { chain = 0; if (!root) build(); root.visible = true; Traffic.close(shut, clear); }
  function close() { if (root) root.visible = false; if (typeof Sub !== 'undefined') Sub.S.k = 1; Traffic.close(null); }

  /* ---------------- göstergeler ---------------- */
  function hud(K, small) {
    const p = Race.R.path, m = Race.R.me, W = K.W, ty = W < 600 ? 42 : 0, L = p.seq, n = L.length, w = small ? 36 : 48, y = 70 + ty, x0 = W / 2 - (n - 1) * w / 2; let cur = 0; for (const g of p.gates) if (g.done) cur++;
    for (let i = 0; i < n; i++) { const x = x0 + i * w, on = i === cur, k = L[i]; K.rect(x - w / 2 + 1.5, y - 12, w - 3, 24, on ? '#ffc914' : i < cur ? 'rgba(255,201,20,.35)' : 'rgba(8,10,12,.66)'); K.stamp(K.sprite('bacak' + k + (on ? 1 : 0) + (small ? 's' : ''), 44, 20, (g) => { const s = small ? 0.62 : 0.8; g.scale(s, s); g.translate(-24, -10); g.fillStyle = on ? '#111' : '#f4f1e8'; g.fill(new Path2D(Garage.ICON[ICO[k]]), 'evenodd'); }), x, y); }
    const g = p.gates[cur]; if (Race.R.run && !m.done) K.txt(g ? NAME[g.kind] + ' kapısı ' + Math.max(0, Math.round((g.s - m.total) / 10) * 10) + ' m' : 'Bitiş ' + Math.max(0, Math.round((p.fin - m.total) / 10) * 10) + ' m', W / 2, y + 24, K.COL.line, K.F_TXT);
  }
  return { get ready() { return !!root; }, KINDS, FORM, NAME, path, ease, progress, assist, put, wet, turn, trail, model, open, close, draw, hud, nextGate, shut, get chain() { return chain; } };
})();
