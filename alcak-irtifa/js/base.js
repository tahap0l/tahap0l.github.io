'use strict';
/* Üs adası: pist, taksi yolu, apron, hangarlar, kule, yer araçları, ışıklar ve park etmiş uçaklar */

const Base = (() => {
  const { beam, tube, ball, bx } = Prim;
  const X = BASE.x;
  const C = {
    wall: lin('#8d8f8e'), rock: lin('#6d675c'), rock2: lin('#857d6e'), pole: lin('#4a4d52'), dark: lin('#2b2e32'), black: lin('#141619'), white: lin('#e6e7e4'),
    yellow: lin('#ffc914'), red: lin('#c8352a'), orange: lin('#e8762a'), concrete: lin('#a9a8a2'), roof: lin('#5f6b72'), roof2: lin('#77848b'), clad: lin('#9aa4a8'),
    glass: lin('#2a3a44'), warm: lin('#ffd9a0'), olive: lin('#5a6150'), steel: lin('#9aa1a9'), tyre: lin('#1a1b1d'), vest: lin('#ff7a1a'), skin: lin('#b98a68'), navy: lin('#2c3a4c')
  };
  const W1 = [1, 1, 1];
  const D_WHITE = [2.6, 2.6, 2.4], D_WARM = [2.6, 1.8, 1.0], D_RED = [3.6, 0.3, 0.22], D_GREEN = [0.3, 3.2, 0.8], D_BLUE = [0.35, 0.8, 3.6];

  /* Uçakların park yerleri; "home": hangar ekranında ve listede oyuncunun uçağının durduğu yer */
  const HOME = { x: 628, z: 2222, yaw: 1.9 };
  const PARKED = [{ x: 612, z: 2106, yaw: Math.PI / 2 }, { x: 612, z: 2138, yaw: Math.PI / 2 }, { x: 727, z: 2180, yaw: Math.PI / 2 }];
  const HANGARS = [2100, 2180, 2260];

  const inRect = (x, z, m) => x > BASE.ix0 - m && x < BASE.ix1 + m && z > BASE.iz0 - m && z < BASE.iz1 + m;
  /* Pistin üstünde mi (m: enine pay) */
  function onRunway(x, z, m) { return Math.abs(x - X) < BASE.hw + (m || 0) && z > BASE.z0 - 40 && z < BASE.z1 + 40; }

  let K = null;

  /* Dokulu yatay zemin: size metrelik kareleri tekrar eden doku */
  function pave(key, x0, z0, x1, z1, size, tint) { const t = tint || W1; K.gb(key).top(x0, z0, x1, z1, 0, x0 / size, -z1 / size, x1 / size, -z0 / size, t[0], t[1], t[2]); }

  function ground() {
    const R = Tex.RW, g = K.gb('runway'), S = BASE.strip;
    const v = (px) => 1 - px / R.H, um = R.cw / R.W;
    const rect = (x0, z0, x1, z1, u0, p0, u1, p1) => g.top(x0, z0, x1, z1, 0, u0, v(p1), u1, v(p0), 1, 1, 1);
    /* pist: kuzey ucu, 60 m'lik orta parçalar, güney ucu */
    rect(X - S, BASE.z0, X + S, BASE.z0 + R.end, 0, R.n0, um, R.n0 + R.end * R.PM);
    rect(X - S, BASE.z1 - R.end, X + S, BASE.z1, 0, R.s0, um, R.s0 + R.end * R.PM);
    const zm0 = BASE.z0 + R.end, zm1 = BASE.z1 - R.end, n = Math.round((zm1 - zm0) / R.mid), len = (zm1 - zm0) / n;
    for (let i = 0; i < n; i++) rect(X - S, zm0 + i * len, X + S, zm0 + (i + 1) * len, 0, R.mid0, um, R.mid0 + R.mid * R.PM);
    /* durma alanları: ok uçları piste bakar */
    const c0 = um + 2 / R.W, c1 = 1 - 2 / R.W;
    rect(X - S, BASE.iz0, X + S, BASE.z0, c0, R.stop0, c1, R.stop0 + R.stop * R.PM);
    rect(X - S, BASE.z1, X + S, BASE.iz1, c0, R.stop0 + R.stop * R.PM, c1, R.stop0);

    /* taksi yolu: piste koşut şerit ve üç bağlantı */
    const tx0 = 545, tx1 = 563, tz0 = 1841, tz1 = 2619, stubs = [[1841, 1859], [2221, 2239], [2601, 2619]];
    const taxi = (z0, z1) => { const k = Math.max(1, Math.round((z1 - z0) / R.taxi)), l = (z1 - z0) / k; for (let i = 0; i < k; i++) rect(tx0, z0 + i * l, tx1, z0 + (i + 1) * l, c0, R.taxi0, c1, R.taxi0 + Math.min(l, R.taxi) * R.PM); };
    taxi(tz0, tz1);
    for (const s of stubs) {                                       // enine şerit: doku 90° döndürülür
      g.top(X + S, s[0], tx0, s[1], 0, 0, 0, 0, 0, 1, 1, 1);
      const o = (g.n - 4) * 2, p0 = v(R.taxi0), p1 = v(R.taxi0 + (tx0 - X - S) * R.PM), q = [c1, p0, c1, p1, c0, p1, c0, p0];
      for (let i = 0; i < 8; i++) g.uv[o + i] = q[i];
    }

    /* çim ve apron: kaplamalarla çakışmayan dikdörtgenler */
    const G = 64, gr = (x0, z0, x1, z1) => pave('grass', x0, z0, x1, z1, G);
    gr(BASE.ix0, BASE.iz0, X - S, BASE.iz1);
    let z = BASE.iz0;
    for (const s of stubs) { gr(X + S, z, tx0, s[0]); z = s[1]; }
    gr(X + S, z, tx0, BASE.iz1);
    gr(tx0, BASE.iz0, tx1, tz0); gr(tx0, tz1, tx1, BASE.iz1);
    gr(tx1, BASE.iz0, 590, 2060); gr(610, BASE.iz0, BASE.ix1, 2060);                      // arada şehre giden yol (köprü)
    gr(tx1, 2420, BASE.ix1, BASE.iz1); gr(770, 2060, BASE.ix1, 2420);
    pave('apron', tx1, 2060, 770, 2420, 40);
  }

  /* Kıyı: ada çevresinde kaya dolgu yamacı */
  function shore(rng) {
    const pb = K.gb('props'), x0 = BASE.ix0, x1 = BASE.ix1, z0 = BASE.iz0, z1 = BASE.iz1, pts = [];
    const side = (ax, az, bx2, bz, nx, nz) => { const l = Math.hypot(bx2 - ax, bz - az), n = Math.round(l / 13); for (let i = 0; i < n; i++) pts.push([ax + (bx2 - ax) * i / n, az + (bz - az) * i / n, nx, nz]); };
    side(x0, z0, x1, z0, 0, -1); side(x1, z0, x1, z1, 1, 0); side(x1, z1, x0, z1, 0, 1); side(x0, z1, x0, z0, -1, 0);
    pts.push(pts[0].slice());
    const rows = pts.map((p, i) => {
      const q = pts[(i + pts.length - 2) % (pts.length - 1)], nx = p[2] + q[2] * 0.5, nz = p[3] + q[3] * 0.5, k = i === pts.length - 1 ? 0 : i;
      const r = new RNG(900 + k * 7), a = r.range(1.5, 3.2), b = r.range(5, 8.5), c = r.range(9, 13);
      const col = (t) => linMul(r.chance(0.5) ? C.rock : C.rock2, t);
      return [[p[0], 0, p[1], 0, 0, col(1.05)], [p[0] + nx * a, r.range(-0.7, 0.35), p[1] + nz * a, 0, 0, col(1)], [p[0] + nx * b, r.range(-3.6, -2.0), p[1] + nz * b, 0, 0, col(0.8)], [p[0] + nx * c, WATER_Y - 1.6, p[1] + nz * c, 0, 0, col(0.45)]];
    });
    pb.patch(rows, C.rock, 0, true);
    for (let i = 0; i < 90; i++) {                                 // tek tük iri kayalar
      const p = pts[rng.int(0, pts.length - 2)], d = rng.range(2, 8), s = rng.range(1, 2.6);
      pb.add(new THREE.IcosahedronGeometry(s, 0), mat4(p[0] + p[2] * d + rng.range(-5, 5) * Math.abs(p[3]), -0.4 - d * 0.28, p[1] + p[3] * d + rng.range(-5, 5) * Math.abs(p[2]), rng.range(0, 3), rng.range(0, 3), 0, 1, 0.7, 1), linMul(rng.chance(0.5) ? C.rock : C.rock2, rng.range(0.75, 1.1)));
    }
  }

  function lights() {
    const pb = K.gb('props');
    const lamp = (x, z, h) => bx(pb, x - 0.16, 0, z - 0.16, x + 0.16, h || 0.45, z + 0.16, C.yellow);
    for (let z = BASE.z0; z <= BASE.z1 + 1; z += 40) for (const s of [-1, 1]) { const x = X + s * 24.6; lamp(x, z); K.dot(x, 0.7, z, D_WHITE, 2.4); }
    for (let i = -5; i <= 5; i++) {                                // eşik: yaklaşan için yeşil
      const x = X + i * 4.2;
      K.dot(x, 0.6, BASE.z0 - 2, D_GREEN, 2.6); K.dot(x, 0.6, BASE.z1 + 2, D_GREEN, 2.6);
    }
    /* yaklaşma ışıkları: denizdeki direklerin üstünde */
    for (const e of [[BASE.iz0, -1], [BASE.iz1, 1]]) for (let k = 0; k < 6; k++) {
      const z = e[0] + e[1] * (12 + k * 30), w = k === 2 ? 12 : 5;
      for (const s of [-1, 1]) bx(pb, X + s * w * 0.8 - 0.25, WATER_Y - 2, z - 0.25, X + s * w * 0.8 + 0.25, 1.1, z + 0.25, C.orange);
      bx(pb, X - w, 1.0, z - 0.2, X + w, 1.35, z + 0.2, C.orange, 0, true);
      for (let i = -2; i <= 2; i++) K.dot(X + i * w * 0.45, 1.7, z, D_WHITE, k === 2 ? 3.4 : 3);
      K.dot(X, 2.0, z, D_WHITE, 5, 1.1, 1 - k * 0.12);
    }
    /* süzülüş açısı kutuları (iki beyaz, iki kırmızı) */
    for (const e of [[BASE.z0 + 130, 1], [BASE.z1 - 130, -1]]) for (let i = 0; i < 4; i++) {
      const x = X + e[1] * (31 + i * 3.4);
      bx(pb, x - 0.8, 0, e[0] - 0.5, x + 0.8, 0.9, e[0] + 0.5, C.white); K.dot(x, 0.8, e[0] - e[1] * 0.7, i < 2 ? D_WHITE : D_RED, 3.4);
    }
    for (let z = 1870; z < 2600; z += 45) { K.dot(544, 0.5, z, D_BLUE, 1.7); if (z < 2050 || z > 2425) K.dot(564, 0.5, z, D_BLUE, 1.7); }
    /* rüzgâr tulumları */
    for (const p of [[436, 1880], [524, 2560]]) {
      K.cyl(pb, p[0], 0, p[1], 0.12, 7, C.white);
      for (let i = 0; i < 5; i++) { const r0 = 0.62 - i * 0.08, r1 = r0 - 0.08; pb.add(new THREE.CylinderGeometry(r1, r0, 0.9, 10, 1, true), mat4(p[0] + 0.55 + i * 0.86, 6.7 - i * 0.1, p[1], 0, 0, -Math.PI / 2 - 0.1), i % 2 ? C.white : C.orange); }
    }
  }

  /* Kemer çatılı hangar; kapısı batıya (pist yönüne) açık */
  function hangar(zc, no) {
    const pb = K.gb('props'), xf = 704, xb = 758, W = 29, H = 17.5, n = 16;
    const P = (k, w, h) => { const a = Math.PI * k / n; return [-Math.cos(a) * w, Math.pow(Math.sin(a), 0.72) * h]; };   // [z, y]
    const line = (x, w, h, f) => { const r = []; for (let k = 0; k <= n; k++) { const p = P(k, w, h); r.push([x, p[1], zc + p[0], 0, 0, f && f(k)]); } return r; };
    const cols = [];
    for (let i = 0; i <= 9; i++) cols.push(line(lerp(xf, xb, i / 9), W, H, () => (i % 2 ? C.roof : C.roof2)));
    pb.patch(cols, C.roof, 0, false);                                                   // dış kabuk
    pb.patch([line(xf, W - 0.7, H - 0.7), line(xb - 0.6, W - 0.7, H - 0.7)], linMul(C.clad, 0.55), 0, true);   // iç kabuk
    pb.patch([line(xf, W, H), line(xf, W - 0.7, H - 0.7)], C.yellow, 0, false);          // ağız çerçevesi
    const back = (x, w, h, c, f) => { const r0 = [], r1 = []; for (let k = 0; k <= n; k++) { const p = P(k, w, h); r0.push([x, 0, zc + p[0], 0, 0]); r1.push([x, p[1], zc + p[0], 0, 0]); } pb.patch([r0, r1], c, 0, f); };
    back(xb, W, H, C.clad, false); back(xb - 0.6, W - 0.7, H - 0.7, linMul(C.clad, 0.5), true);
    /* yarı açık sürgülü kapılar */
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const a = W * (0.96 - i * 0.14), b = W * (0.82 - i * 0.14), top = Math.pow(Math.sin(Math.acos(clamp(a / W, 0, 1))), 0.72) * H - 0.4;
      if (top > 2) bx(pb, xf - 0.5 - i * 0.35, 0, zc + s * b, xf - 0.25 - i * 0.35, top, zc + s * a, i % 2 ? C.clad : linMul(C.clad, 0.85), 0, true);
    }
    /* iç aydınlatma, raflar */
    for (const z of [-11, 0, 11]) bx(pb, xf + 5, H - 4.2 - Math.abs(z) * 0.08, zc + z - 0.35, xb - 6, H - 3.9 - Math.abs(z) * 0.08, zc + z + 0.35, C.warm, 5, true);
    for (const s of [-1, 1]) { bx(pb, xb - 12, 0, zc + s * 20, xb - 3, 2.6, zc + s * 24, C.red); bx(pb, xf + 8, 0, zc + s * 21.5, xf + 18, 1.1, zc + s * 24.5, C.steel); }
    /* numara levhası */
    const sx = xf - 0.62, y0 = H + 0.4;
    bx(pb, sx, y0, zc - 3.2, sx + 0.3, y0 + 4.2, zc + 3.2, C.black, 0, true); bx(pb, sx - 0.02, y0 + 0.3, zc - 2.9, sx, y0 + 3.9, zc + 2.9, C.yellow, 0, true);
    for (let i = 0; i < no; i++) { const o = (i - (no - 1) / 2) * 1.5; bx(pb, sx - 0.05, y0 + 0.8, zc + o - 0.4, sx - 0.02, y0 + 3.4, zc + o + 0.4, C.black, 0, true); }
    for (const z of [-2.4, 2.4]) bx(pb, xf - 0.4, H - 1, zc + z - 0.15, xf - 0.1, y0 + 0.2, zc + z + 0.15, C.pole);
    K.addCollider(null, xf, 0, zc - W + 1.5, xb, H - 2, zc + W - 1.5);
    K.dot(xf - 0.8, H + 5.4, zc, D_RED, 4, 1.8, no * 0.3); K.dot(xf + 8, 8, zc, D_WARM, 9);
  }

  function tower() {
    const pb = K.gb('props'), x = 738, z = 2322;
    const oct = (y0, y1, r0, r1, c, glow) => pb.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, 8, 1), mat4(x, (y0 + y1) / 2, z, 0, Math.PI / 8), c, glow);
    bx(pb, x - 8, 0, z - 7, x + 8, 5, z + 7, C.concrete); bx(pb, x - 8.05, 1.4, z - 5, x - 8, 3.6, z + 5, C.warm, 1.4);
    oct(5, 26, 3.6, 3.0, C.concrete);
    for (let y = 8; y < 25; y += 4) bx(pb, x - 3.55, y, z - 0.5, x - 3.0, y + 1.6, z + 0.5, C.glass);
    oct(26, 27.4, 3.0, 5.6, C.white); oct(27.4, 31.2, 5.3, 6.4, C.glass, 0.25);
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) * TAU / 8; beam(pb, x + 5.35 * Math.cos(a), 27.4, z + 5.35 * Math.sin(a), x + 6.45 * Math.cos(a), 31.2, z + 6.45 * Math.sin(a), 0.28, C.white); }
    oct(31.2, 32.2, 7, 7, C.white); oct(32.2, 33, 4, 3.4, C.yellow);
    K.cyl(pb, x, 33, z, 0.14, 8, C.white); K.cyl(pb, x + 2, 33, z - 1.4, 0.07, 5, C.pole); K.cyl(pb, x - 2, 33, z + 1.2, 0.07, 6, C.pole);
    K.addCollider(null, x - 8, 0, z - 7, x + 8, 5, z + 7); K.addCollider(null, x - 6, 5, z - 6, x + 6, 34, z + 6);
    K.dot(x, 41.3, z, D_RED, 8, 1.6, 0); K.dot(x, 29.4, z, D_WARM, 11);
    /* harekât binası */
    const ox = 738, oz = 2380;
    bx(pb, ox - 14, 0, oz - 24, ox + 14, 8, oz + 24, C.white); bx(pb, ox - 14.8, 7.6, oz - 24.8, ox + 14.8, 8.5, oz + 24.8, C.navy);
    for (let f = 0; f < 2; f++) for (let i = 0; i < 9; i++) bx(pb, ox - 14.08, 1.6 + f * 3.4, oz - 22 + i * 5, ox - 14, 3.6 + f * 3.4, oz - 18.6 + i * 5, (i * 7 + f * 3) % 4 ? C.glass : C.warm, (i * 7 + f * 3) % 4 ? 0 : 1.6);
    bx(pb, ox - 17.5, 3.2, oz - 5, ox - 14, 3.6, oz + 5, C.yellow, 0, true); for (const s of [-1, 1]) bx(pb, ox - 17.3, 0, oz + s * 4.6 - 0.12, ox - 17.05, 3.2, oz + s * 4.6 + 0.12, C.pole);
    for (let i = 0; i < 3; i++) bx(pb, ox - 6 + i * 5, 8.5, oz - 18 + i * 12, ox - 2 + i * 5, 10.2, oz - 15 + i * 12, C.steel);
    K.addCollider(null, ox - 14, 0, oz - 24, ox + 14, 9, oz + 24);
    /* radar kubbesi */
    const rx = 742, rz = 1950;
    bx(pb, rx - 7, 0, rz - 7, rx + 7, 6, rz + 7, C.concrete); ball(pb, rx, 11, rz, 7.2, C.white, 0, 1, 1, 1, 18, 12); K.cyl(pb, rx, 5.5, rz, 5.4, 2.2, C.pole);
    K.addCollider(null, rx - 7, 0, rz - 7, rx + 7, 18, rz + 7); K.dot(rx, 18.6, rz, D_RED, 6, 1.9, 0.5);
    /* yakıt deposu */
    for (let i = 0; i < 3; i++) { const fz = 1850 + i * 17; tube(pb, 742, 4.2, fz, 4, 4, 14, 16, C.white); tube(pb, 742, 4.2, fz, 4.04, 4.04, 1.4, 16, C.red); for (const s of [-1, 1]) bx(pb, 739, 0, fz + s * 4 - 0.4, 745, 1.6, fz + s * 4 + 0.4, C.concrete); K.addCollider(null, 738, 0, fz - 7, 746, 8.2, fz + 7); }
  }

  /* Yer aracı: gövdesi (x,z) merkezli, yaw yönüne bakar */
  function vehicle(x, z, yaw, kind) {
    const g = new GeoBuilder(true);
    if (kind === 'fuel') {
      bx(g, -1.25, 0.8, -4.6, 1.25, 3.0, -2.7, C.yellow, 0, true); bx(g, -1.1, 1.9, -4.66, 1.1, 2.8, -4.6, C.glass); bx(g, -1.28, 1.9, -4.3, 1.28, 2.7, -3.2, C.glass);
      bx(g, -1.1, 0.7, -2.7, 1.1, 1.1, 4.4, C.dark, 0, true); g.add(new THREE.CylinderGeometry(1.25, 1.25, 6.4, 14), mat4(0, 2.35, 1.0, Math.PI / 2, 0, 0, 1, 1, 0.85), C.white);
      g.add(new THREE.CylinderGeometry(1.27, 1.27, 0.7, 14, 1, true), mat4(0, 2.35, 1.0, Math.PI / 2, 0, 0, 1, 1, 0.85), C.red);
      for (const s of [-1, 1]) for (const q of [-3.6, 1.6, 3.2]) g.add(new THREE.CylinderGeometry(0.52, 0.52, 0.36, 12), mat4(s * 1.05, 0.52, q, 0, 0, Math.PI / 2), C.tyre);
    } else if (kind === 'tug') {
      bx(g, -1.2, 0.45, -2.2, 1.2, 1.15, 2.2, C.yellow, 0, true); bx(g, -1.0, 1.15, 0.2, 1.0, 1.4, 2.0, C.dark); bx(g, -0.95, 1.15, -1.0, 0.95, 2.2, 0.1, C.yellow, 0, true); bx(g, -0.98, 1.5, -0.95, 0.98, 2.05, 0.0, C.glass);
      for (const s of [-1, 1]) for (const q of [-1.4, 1.4]) g.add(new THREE.CylinderGeometry(0.45, 0.45, 0.36, 12), mat4(s * 1.05, 0.45, q, 0, 0, Math.PI / 2), C.tyre);
      beam(g, 0, 0.6, -2.2, 0, 0.5, -5.2, 0.14, C.red);
    } else {                                                       // mühimmat arabası
      bx(g, -0.8, 0.45, -1.8, 0.8, 0.62, 1.8, C.olive, 0, true);
      for (const s of [-1, 1]) for (const q of [-1.3, 1.3]) g.add(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 10), mat4(s * 0.82, 0.28, q, 0, 0, Math.PI / 2), C.tyre);
      for (let i = -1; i <= 1; i++) { tube(g, i * 0.5, 0.86, 0, 0.13, 0.13, 2.6, 10, C.white); tube(g, i * 0.5, 0.86, -1.5, 0.02, 0.13, 0.4, 10, C.dark); tube(g, i * 0.5, 0.86, -0.9, 0.135, 0.135, 0.12, 10, C.yellow); bx(g, i * 0.5 - 0.3, 0.85, 0.8, i * 0.5 + 0.3, 0.87, 1.25, C.steel, 0, true); bx(g, i * 0.5 - 0.01, 0.56, 0.8, i * 0.5 + 0.01, 1.16, 1.25, C.steel, 0, true); }
      beam(g, 0, 0.5, -1.8, 0, 0.9, -3.0, 0.07, C.yellow);
    }
    K.gb('props').add(g.build(false), mat4(x, 0, z, 0, yaw, 0), W1);
    colorFix(g);
  }
  /* GeoBuilder.add tek renk yazar; hazır parçanın kendi köşe renkleri ve ışıması buradan aktarılır */
  function colorFix(src) {
    const pb = K.gb('props'), a = pb.n - src.n;
    for (let i = 0; i < src.n; i++) { for (let k = 0; k < 3; k++) pb.col[(a + i) * 3 + k] = src.col[i * 3 + k]; pb.glow[a + i] = src.glow[i]; }
  }
  function crew(x, z, yaw, pose) {
    const g = new GeoBuilder(true);
    for (const s of [-1, 1]) { beam(g, s * 0.12, 0, 0, s * 0.1, 0.85, 0, 0.17, C.navy); if (pose) beam(g, s * 0.26, 1.38, 0, s * 0.62, 1.95, -0.1, 0.11, C.vest); else beam(g, s * 0.27, 1.4, 0, s * 0.3, 0.85, -0.06, 0.11, C.navy); }
    bx(g, -0.24, 0.82, -0.14, 0.24, 1.45, 0.14, C.vest, 0, true); bx(g, -0.245, 1.05, -0.145, 0.245, 1.13, 0.145, C.white, 0.3, true);
    ball(g, 0, 1.63, 0, 0.14, C.skin, 0, 1, 1.15, 1, 8, 6); ball(g, 0, 1.7, 0.01, 0.16, C.yellow, 0, 1, 0.8, 1.05, 8, 5);
    if (pose) for (const s of [-1, 1]) beam(g, s * 0.62, 1.95, -0.1, s * 0.7, 2.4, -0.12, 0.07, C.red, 2.2);
    K.gb('props').add(g.build(false), mat4(x, 0, z, 0, yaw, 0), W1); colorFix(g);
  }

  function apronDetail(rng) {
    const pb = K.gb('props');
    for (const y of [2076, 2404]) {                                // projektör direkleri
      K.cyl(pb, 698, 0, y, 0.35, 22, C.pole); bx(pb, 696.4, 21.6, y - 2.6, 698.6, 23.2, y + 2.6, C.dark, 0, true);
      for (let i = -2; i <= 2; i++) { bx(pb, 696.2, 21.9, y + i - 0.38, 696.4, 22.9, y + i + 0.38, C.warm, 8, true); }
      K.dot(695.6, 22.4, y, D_WARM, 12); K.addCollider(null, 697, 0, y - 1, 699, 23, y + 1);
    }
    vehicle(596, 2068, -1.2, 'fuel'); vehicle(676, 2236, 1.2, 'fuel'); vehicle(634, 2242, 2.6, 'tug'); vehicle(640, 2206, 1.7, 'cart'); vehicle(640, 2120, 1.4, 'cart'); vehicle(690, 2300, 0.4, 'tug');
    crew(613, 2216, -1.3, true); crew(637, 2211, 1.1, false); crew(641, 2208.5, -2, false); crew(619, 2121, 0.6, false); crew(690, 2190, 1.4, false);
    /* uçakların çevresindeki sarı park çizgileri ve koniler */
    for (const p of PARKED.slice(0, 2).concat([HOME])) for (const s of [-1, 1]) {
      const c = Math.cos(p.yaw), d = Math.sin(p.yaw), at = (lx, lz) => [p.x + lx * c + lz * d, p.z - lx * d + lz * c], q = at(s * 7.4, 3.6), r = at(s * 2.6, -10.5);
      for (const w of [q, r]) { pb.add(new THREE.ConeGeometry(0.24, 0.72, 8), mat4(w[0], 0.36, w[1]), C.orange); bx(pb, w[0] - 0.3, 0, w[1] - 0.3, w[0] + 0.3, 0.06, w[1] + 0.3, C.orange); }
    }
    /* sandıklar, konteynerler, jeneratör */
    for (let i = 0; i < 9; i++) { const x = 690 + (i % 3) * 2.6, z = 2142 + Math.floor(i / 3) * 2.2; bx(pb, x, 0, z, x + 2.1, 1.2, z + 1.5, i % 2 ? C.olive : linMul(C.olive, 0.8)); if (i % 4 === 0) bx(pb, x + 0.1, 1.2, z + 0.1, x + 1.9, 2.2, z + 1.4, C.olive); }
    for (let i = 0; i < 4; i++) K.conts.push({ x: 720 + (i % 2) * 2.7, y: 1.3 + Math.floor(i / 2) * 2.6, z: 2438, rot: Math.PI / 2, c: K.contTints[(i * 3 + 1) % K.contTints.length] });
    K.addCollider(null, 718, 0, 2431, 725, 5.2, 2445);
    /* ağaçlar ve lambalar */
    const tree = (x, z) => K.trees.push({ x, z, s: rng.range(0.9, 1.6), c: rng.pick(K.treeTints) });
    for (let z = BASE.iz0 + 14; z < BASE.iz1 - 10; z += rng.range(11, 19)) tree(rng.range(778, 794), z);
    for (let i = 0; i < 26; i++) tree(rng.range(600, 770), rng.chance(0.5) ? rng.range(1745, 1830) : rng.range(2480, 2715));
    for (let i = 0; i < 12; i++) tree(rng.range(396, 420), rng.range(1750, 2710));
    for (let z = 2080; z < 2420; z += 48) K.lamps.push({ x: 772, z, yaw: Math.PI / 2 });
    /* çit */
    for (let z = BASE.iz0 + 6; z < BASE.iz1 - 6; z += 14) bx(pb, 773.9, 0, z - 0.07, 774.1, 2.4, z + 0.07, C.pole);
    for (const y of [1.0, 2.2]) bx(pb, 773.95, y, BASE.iz0 + 6, 774.05, y + 0.08, BASE.iz1 - 10, C.steel, 0, true);
  }

  function generate(kit) {
    K = kit;
    const rng = new RNG(3301);
    ground(); shore(rng); lights();
    HANGARS.forEach((z, i) => hangar(z, i + 1));
    tower(); apronDetail(rng);
    K = null;
  }

  /* Park etmiş uçaklar: tek geometri, birkaç kopya */
  let parkedGeo = null, parkedMat = null, poolGeo = null, poolMat = null;
  /* Projektörlerin yere düşen ışığı: [x, z, yarıçap] */
  const POOLS = [[668, 2078, 58], [668, 2402, 58], [692, 2100, 34], [692, 2180, 34], [692, 2260, 34], [716, 2380, 30], [628, 2222, 34], [612, 2122, 34]];
  function pools() {
    if (!poolGeo) {
      const g = new GeoBuilder(false);
      for (const p of POOLS) g.top(p[0] - p[2], p[1] - p[2], p[0] + p[2], p[1] + p[2], 0.1, 0, 0, 1, 1, 1, 1, 1);
      poolGeo = g.build(false);
      poolMat = new THREE.MeshBasicMaterial({ map: Tex.t.pool, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    }
    syncSky(); const m = new THREE.Mesh(poolGeo, poolMat);
    m.userData.keep = true; m.renderOrder = 3;
    return m;
  }
  function syncSky() { if (!poolMat) return; const k = Gfx.preset.lampGlow * 0.085; poolMat.color.setRGB(k, k * 0.8, k * 0.55); }
  /* (x,z) çevresindeki uçağı iki yandan aydınlatan projektörler; gündüz gerekmez */
  function floodAt(x, z) {
    const k = Gfx.preset.lampGlow;
    Gfx.flood(k > 0 ? [{ x: x + 21, y: 15, z: z - 17, power: 2700 * k, range: 80 }, { x: x - 21, y: 13, z: z + 17, power: 2100 * k, range: 80 }] : null);
  }
  function instances() {
    if (!parkedGeo) { parkedGeo = Jet.parkedGeo(); parkedMat = Jet.skin(1); }
    const m = new THREE.InstancedMesh(parkedGeo, parkedMat, PARKED.length);
    PARKED.forEach((p, i) => m.setMatrixAt(i, mat4(p.x, Jet.GEAR_H, p.z, 0, p.yaw, 0)));
    m.castShadow = true; m.receiveShadow = false; m.userData.keep = true; m.computeBoundingSphere();
    const out = [{ mesh: m, x: 640, z: 2140, far: 900 }];
    out.push({ mesh: pools(), x: 680, z: 2240, far: 5000 });
    return out;
  }

  return { generate, instances, syncSky, onRunway, inRect, floodAt, HOME, PARKED };
})();
