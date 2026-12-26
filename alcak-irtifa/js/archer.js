'use strict';
/* Okçu Meka: 18 metrelik, mor-mavi ışıklı okçu robot. Zırhı bakış açısına göre mordan maviye döner, çizgilerinden ışık akar. Yayını gerçekten gerer:
   sol kol yayı hedefe uzatır, sağ el kirişi çeker (iki kemikli ters kinematik). Ok çarptığı yerde patlar, yakındaki hedeflere şimşek sıçrar.
   Hızlanınca ışık pateniyle kayar, suyun üstünde koşar, havada ışık kanatları açılır */

const Archer = (() => {
  const { C, mt, W1 } = Veh, { beam, ball } = Prim, { put, axle, rod, limb } = Slab, RX = Math.PI / 2;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0); let pos = V(), F = V(0, 0, -1), R = V(1, 0, 0), as = null;      // as: o an çizilen robot başka bir oyuncununsa onun durumu
  const _v = V(), _w = V(), _d = V(), _o = V(), _n = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), POLE = V(), YUP = V(0, 1, 0);
  const HR = 3.7, HIP = 8.6, HW = 1.05, L1 = 4.0, L2 = 4.05, ANK = 0.95, WST = 1.0, SHX = 2.2, SHY = 3.75, A1 = 2.75, A2 = 3.2, EYE = [0, 3.2, -0.45], BRACE = 1.5, PULL = 4.9;
  const DK = lin('#14121e'), PL = lin('#d3cdf0'), ST = lin('#6f6b8c'), NE = lin('#160b2c'), CY = lin('#5fd0ff'), VI = lin('#a05cff');
  let S = { yaw: 0, tw: 0, tp: 0, vx: 0, vy: 0, vz: 0, on: true, cr: 0, cv: 0, dr: 0, open: 0, hold: 0, rl: 1, q: false, kick: 0, jet: 0, sk: 0, ph: 0, run: 0, sea: false, tilt: 0, roll: 0, fall: 0, hov: 0, air2: false, cdR: 0, cdM: 0, cdB: 0, dash: 0, dx: 0, dz: 0, spin: 0 };
  let feet = [-1, 1].map(s => ({ s, p: V(), a: V(), b: V(), t: 1, dur: 0.4, yaw: 0, y0: 0, y1: 0 }));
  let grp, mat, matIn, pel, tor, head, chest, cab, dash, dash2, halo, bow, lu, ll, arw, st1, st2, arm = [], leg = [], pad = [], ring = [], fx = null, track = [[], []];

  /* ---------------- geometri araçları ---------------- */
  /* Düzlem: o noktasında, U yerel x, V yerel z yönü */
  function plane(o, u, v) { const U = V(...u).normalize(), Z = V(...v).normalize(); U.addScaledVector(Z, -U.dot(Z)).normalize(); return new THREE.Matrix4().makeBasis(U, V().crossVectors(Z, U), Z).setPosition(o[0], o[1], o[2]); }
  /* Kılıç kesitli eğri levha: path = [x, z, yarı en, yarı kalınlık]. ed: ışıklı kenarlar (1: +, 2: −, 3: ikisi), w: çizgi kalınlığı, k: parlaklık */
  function sabre(g, path, m, col, r, mm, ed, w, k) {
    const Q = path.map((p, i) => { const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)]; let tx = b[0] - a[0], tz = b[1] - a[1]; const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; return [[p[0] - tz * p[2], 0, p[1] + tx * p[2]], [p[0], p[3], p[1]], [p[0] + tz * p[2], 0, p[1] - tx * p[2]], [p[0], -p[3], p[1]]].map(q => V(...q).applyMatrix4(m)); });
    const o = V(), tri = (a, b, c) => { _n.subVectors(b, a).cross(_w.subVectors(c, a)); if (_n.lengthSq() < 1e-12) return; _n.normalize(); const f = _n.dot(_w.subVectors(a, o)) < 0; if (f) _n.negate(); const s = g.n; for (const q of f ? [a, c, b] : [a, b, c]) g.vert(q.x, q.y, q.z, _n.x, _n.y, _n.z, r, mm, col[0], col[1], col[2], 0); g.tri(s, s + 1, s + 2); };
    for (let i = 0; i < Q.length - 1; i++) { o.set(0, 0, 0); for (const q of [...Q[i], ...Q[i + 1]]) o.addScaledVector(q, 0.125); for (let j = 0; j < 4; j++) { const n = (j + 1) % 4; tri(Q[i][j], Q[i][n], Q[i + 1][n]); tri(Q[i][j], Q[i + 1][n], Q[i + 1][j]); } if (!i) { tri(Q[0][0], Q[0][1], Q[0][2]); tri(Q[0][0], Q[0][2], Q[0][3]); } if (i === Q.length - 2) { const e = Q[i + 1]; tri(e[0], e[1], e[2]); tri(e[0], e[2], e[3]); } }
    if (ed) for (const e of [1, 2]) if (ed & e) for (let i = 0; i < Q.length - 1; i++) line(g, Q[i][e === 1 ? 0 : 2], Q[i + 1][e === 1 ? 0 : 2], w || 0.05, k || 1.4);
  }
  /* Işıklı çizgi (parlaklık kodu 60+: renk ve akış gölgelendiricide) */
  function line(g, a, b, w, k) { if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.02) return; mt(g, 0.2, 0, () => beam(g, a.x, a.y, a.z, b.x, b.y, b.z, w, NE, 60 + (k || 1.4))); }
  const ln = (g, p, w, k) => { for (let i = 0; i < p.length - 1; i++) line(g, V(...p[i]), V(...p[i + 1]), w, k); };
  const P = [0.24, 0.62], D = [0.42, 0.7], T = [0.2, 0.5];      // boya, koyu metal, inci: pürüzlülük, metallik

  /* ---------------- gövde ---------------- */
  function mPelvis() {
    const g = new GeoBuilder(true); mt(g, ...D, () => { put(g, 0, 0.15, 0, 1.7, 1.2, 1.5, 0.22, DK, { bx: 0.7 }); for (const s of [-1, 1]) axle(g, s * 0.98, -0.28, 0, 0.5, 0.8, DK); });
    mt(g, ...P, () => { put(g, 0, 0.42, -0.66, 1.3, 0.72, 0.5, 0.14, W1, { bx: 0.6, rx: 0.12 }); put(g, 0, 0.4, 0.7, 1.2, 0.66, 0.4, 0.12, W1, { bx: 0.7 }); });
    sabre(g, [[0, 0, 0.36, 0.12], [0, 0.8, 0.48, 0.15], [0, 1.9, 0.3, 0.1], [0, 3.0, 0.02, 0.02]], plane([0, 0.2, -0.95], [1, 0, 0], [0, -1, -0.12]), W1, ...P, 3, 0.055, 1.6); ln(g, [[-0.22, -0.5, -1.2], [0, -0.85, -1.25], [0.22, -0.5, -1.2]], 0.05, 1.8);
    for (const s of [-1, 1]) {
      sabre(g, [[0, 0, 0.5, 0.12], [0.05, 0.8, 0.66, 0.15], [0.1, 1.9, 0.4, 0.1], [0.25, 3.1, 0.02, 0.02]], plane([s * 1.12, 0.45, -0.1], [0, 0, 1], [s * 0.3, -1, 0]), W1, ...P, 3, 0.05, 1.4); sabre(g, [[0, 0, 0.34, 0.1], [0, 0.7, 0.46, 0.12], [0, 2.0, 0.02, 0.02]], plane([s * 1.3, 0.5, -0.1], [0, 0, 1], [s * 0.42, -1, 0]), PL, ...T);
      sabre(g, [[0, 0, 0.34, 0.1], [0, 0.9, 0.44, 0.12], [0, 2.5, 0.02, 0.02]], plane([s * 0.55, 0.35, 0.86], [1, 0, 0], [s * 0.16, -1, 0.3]), DK, ...D, 3, 0.045, 1.3);
    } return g;
  }
  function mThigh(s) {
    const g = new GeoBuilder(true); mt(g, ...D, () => { ball(g, 0, 0, 0, 0.56, DK, 0, 1, 1, 1, 16, 12); put(g, 0, -2, 0, 0.68, 3.7, 0.76, 0.16, DK); axle(g, 0, -L1, 0, 0.46, 1.16, DK); axle(g, 0, -L1, 0, 0.27, 1.34, ST); });
    mt(g, ...P, () => { put(g, s * 0.05, -1.7, -0.1, 1.12, 2.8, 1.26, 0.26, W1, { bx: 0.68, bz: 0.72 }); }); mt(g, ...T, () => put(g, 0, -0.52, -0.7, 0.72, 0.2, 0.16, 0.05, PL));
    sabre(g, [[0, 0, 0.36, 0.1], [0, 1.1, 0.5, 0.15], [0.05, 2.9, 0.02, 0.02]], plane([s * 0.68, -0.4, 0.05], [0, 0, 1], [-s * 0.05, -1, 0]), DK, ...D, 3, 0.05, 1.5); ln(g, [[s * 0.3, -0.75, -0.76], [s * 0.3, -1.9, -0.68], [0, -2.7, -0.6]], 0.05, 1.7); return g;
  }
  function mShin(s) {
    const g = new GeoBuilder(true); mt(g, ...D, () => { put(g, 0, -2, 0.02, 0.58, 3.8, 0.62, 0.12, DK); ball(g, 0, -L2, 0, 0.36, DK, 0, 1, 1, 1, 14, 10); });
    mt(g, ...P, () => { put(g, 0, -1.5, 0.12, 1.26, 2.5, 1.42, 0.3, W1, { tx: 0.7, tz: 0.72, bx: 0.6, bz: 0.58 }); put(g, 0, -3.2, 0.0, 0.8, 1.35, 0.9, 0.16, W1, { bx: 0.86, bz: 0.86 }); });
    sabre(g, [[0, -0.9, 0.12, 0.06], [0, 0.1, 0.44, 0.2], [0, 1.1, 0.36, 0.17], [0, 2.3, 0.02, 0.02]], plane([0, -0.55, -0.66], [1, 0, 0], [0, 1, -0.1]), PL, ...T, 3, 0.05, 1.6);      // diz mahmuzu
    sabre(g, [[0.45, 0.3, 0.08, 0.05], [0.9, 1.1, 0.26, 0.1], [1.02, 2.3, 0.3, 0.1], [0.84, 3.5, 0.2, 0.07], [1.15, 4.6, 0.01, 0.01]], plane([0, 0, 0], [0, 0, 1], [0, -1, 0]), DK, ...D, 1, 0.07, 1.9);      // baldır kanadı
    ln(g, [[-0.3, -1.3, -0.62], [0, -2.0, -0.6], [0.3, -1.3, -0.62]], 0.05, 1.7); ln(g, [[0, -2.0, -0.6], [0, -3.7, -0.47]], 0.055, 1.9); ln(g, [[s * 0.6, -0.9, 0.1], [s * 0.42, -2.6, 0.1]], 0.05, 1.4);
    mt(g, ...D, () => { g.add(new THREE.CylinderGeometry(0.17, 0.27, 0.6, 14, 1, true), mat4(0, -1.05, 0.92, 0.5, 0, 0), DK); }); return g;
  }
  function mFoot() {
    const g = new GeoBuilder(true); mt(g, ...P, () => put(g, 0, -0.34, -0.36, 0.94, 0.62, 1.8, 0.16, W1, { tx: 0.66, tz: 0.55, kz: 0.24 })); mt(g, ...D, () => put(g, 0, -0.78, -0.5, 0.9, 0.2, 2.2, 0.05, DK));
    sabre(g, [[0, 0, 0.5, 0.22], [0, 0.9, 0.44, 0.18], [0, 1.9, 0.02, 0.04]], plane([0, -0.62, -0.85], [1, 0, 0], [0, -0.07, -1]), PL, ...T, 3, 0.05, 1.7); sabre(g, [[0, 0, 0.26, 0.2], [0, 1.15, 0.07, 0.06]], plane([0, -0.2, 0.42], [1, 0, 0], [0, -1, 0.75]), DK, ...D, 3, 0.05, 1.5);
    mt(g, 0.2, 0, () => put(g, 0, -0.9, -0.55, 0.46, 0.05, 2.3, 0.02, NE, { glow: 61.4 })); return g;
  }
  function mTorso() {
    const g = new GeoBuilder(true); mt(g, ...D, () => {
      rod(g, 0, 0.45, 0, 0.5, 0.62, 1.2, DK, 20); put(g, 0, 1.55, 0, 2.0, 1.1, 1.5, 0.24, DK, { bx: 0.5, bz: 0.66 }); put(g, 0, 2.95, 1.2, 1.9, 2.0, 0.9, 0.22, DK, { bx: 0.66, tz: 0.8 }); rod(g, 0, 4.15, 0.05, 0.28, 0.36, 0.9, DK, 16);
      for (const s of [-1, 1]) { axle(g, s * 1.75, SHY, 0, 0.5, 0.9, DK); axle(g, s * 0.95, 3.35, 1.72, 0.3, 0.5, ST); g.add(new THREE.CylinderGeometry(0.2, 0.36, 0.8, 16, 1, true), mat4(s * 0.52, 1.95, 1.62, -0.5, 0, 0), DK); }
    });
    mt(g, 0.2, 0, () => { for (let i = 0; i < 3; i++) g.add(new THREE.TorusGeometry(0.6 - i * 0.03, 0.045, 8, 28), mat4(0, 0.12 + i * 0.3, 0, RX, 0, 0), NE, 61.7); });
    mt(g, ...P, () => {
      for (let i = 0; i < 3; i++) put(g, 0, 0.68 + i * 0.34, -0.52 - i * 0.07, 0.72 + i * 0.22, 0.28, 0.34, 0.08, W1); put(g, 0, 2.95, 0.05, 3.3, 1.9, 2.0, 0.36, W1, { bx: 0.52, bz: 0.76, tx: 0.92, tz: 0.82 });
      for (const s of [-1, 1]) { put(g, s * 0.84, 3.2, -1.0, 1.42, 1.22, 0.52, 0.18, W1, { rx: -0.2, ry: -s * 0.16, rz: s * 0.14, bx: 0.58 }); put(g, s * 1.18, 2.1, -0.5, 0.62, 1.0, 0.8, 0.16, W1, { bx: 0.5, rz: s * 0.34 }); }
    });
    for (const s of [-1, 1]) {
      sabre(g, [[0, 0, 0.03, 0.03], [0, 0.8, 0.16, 0.08], [0, 2.0, 0.2, 0.09], [0, 2.9, 0.02, 0.02]], plane([s * 0.1, 1.95, -1.22], [0.7, -0.7 * s, 0], [s * 0.72, 0.82, 0.12]), PL, ...T); sabre(g, [[0, -0.2, 0.3, 0.12], [0, 0.8, 0.4, 0.13], [0, 2.1, 0.02, 0.02]], plane([s * 0.72, 3.75, 0.15], [0, 0, 1], [s * 0.42, 1, 0.14]), W1, ...P, 3, 0.05, 1.5);
      ln(g, [[s * 0.42, 2.9, -1.33], [s * 0.95, 3.25, -1.36], [s * 1.5, 3.72, -1.0]], 0.06, 2.0); ln(g, [[s * 0.34, 2.35, -1.25], [s * 0.52, 1.7, -0.98], [s * 0.3, 0.9, -0.76]], 0.05, 1.7); ln(g, [[s * 0.7, 2.2, 1.66], [s * 0.95, 3.0, 1.74], [s * 0.6, 3.85, 1.6]], 0.055, 1.8);
    }
    mt(g, 0.16, 0, () => { g.add(new THREE.CircleGeometry(0.46, 6), mat4(0, 2.66, -1.36, 0, Math.PI, 0), NE, 66); }); mt(g, ...T, () => { g.add(new THREE.TorusGeometry(0.58, 0.1, 6, 6), mat4(0, 2.66, -1.32), PL); }); mt(g, 0.2, 0, () => g.add(new THREE.TorusGeometry(0.74, 0.035, 6, 6), mat4(0, 2.66, -1.28), NE, 62));
    /* sadak: sağ omuzun arkasında ışıktan oklar */
    { const q = mat4(1.32, 3.6, 1.62, 0.12, 0, -0.42), at = (x, y, z) => V(x, y, z).applyMatrix4(q); mt(g, ...P, () => g.add(new THREE.CylinderGeometry(0.42, 0.3, 2.5, 8), q, W1)); mt(g, ...T, () => { for (const y of [-0.9, 0.2, 1.2]) g.add(new THREE.TorusGeometry(y > 1 ? 0.45 : 0.39 + y * 0.03, 0.055, 6, 8), mat4(0, y, 0, RX, 0, 0).premultiply(q), PL); }); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, r = i % 2 ? 0.14 : 0.27, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 2.0 + (i * 0.37 % 1) * 0.7; line(g, at(x, 1.1, z), at(x * 1.3, h, z * 1.3), 0.05, 2.2); for (let k = 0; k < 3; k++) { const b = k / 3 * TAU + a; line(g, at(x * 1.3, h, z * 1.3), at(x * 1.3 + Math.cos(b) * 0.13, h - 0.42, z * 1.3 + Math.sin(b) * 0.13), 0.035, 1.8); } } }
    return g;
  }
  function mHead() {
    const g = new GeoBuilder(true); mt(g, ...P, () => { put(g, 0, 0.74, 0.08, 0.92, 0.98, 1.2, 0.24, W1, { tx: 0.56, tz: 0.62, kz: 0.12 }); put(g, 0, 1.0, -0.46, 0.86, 0.24, 0.42, 0.08, W1, { rx: 0.3 }); });
    mt(g, ...D, () => { put(g, 0, 0.5, -0.46, 0.56, 0.66, 0.42, 0.12, DK, { bx: 0.42, rx: 0.1 }); for (const s of [-1, 1]) axle(g, s * 0.48, 0.68, 0.08, 0.24, 0.2, DK, 14); }); mt(g, ...T, () => { for (const s of [-1, 1]) put(g, s * 0.3, 0.36, -0.46, 0.16, 0.62, 0.5, 0.05, PL, { rz: -s * 0.3, rx: 0.12 }); });
    mt(g, 0.1, 0, () => { for (const s of [-1, 1]) put(g, s * 0.21, 0.78, -0.65, 0.44, 0.115, 0.1, 0.03, NE, { rz: s * 0.4, ry: -s * 0.42, glow: 68 }); });      // vizör: iki çizgiden V
    sabre(g, [[1.02, -0.62, 0.03, 0.04], [1.36, -0.2, 0.17, 0.09], [1.62, 0.6, 0.19, 0.08], [1.86, 1.5, 0.12, 0.05], [2.4, 2.5, 0.01, 0.01]], plane([0, 0, 0], [0, 1, 0], [0, 0, 1]), PL, ...T, 1, 0.05, 1.9);
    for (const s of [-1, 1]) { sabre(g, [[0, -0.35, 0.08, 0.05], [0, 0.3, 0.24, 0.1], [0.08, 1.4, 0.17, 0.07], [0.34, 3.0, 0.01, 0.01]], plane([s * 0.56, 0.72, 0.1], [0, 1, 0], [s * 0.34, 0.5, 0.9]), W1, ...P, 3, 0.045, 1.8); sabre(g, [[0, -0.2, 0.06, 0.04], [0, 0.4, 0.15, 0.06], [-0.05, 1.7, 0.01, 0.01]], plane([s * 0.58, 0.5, 0.15], [0, 1, 0], [s * 0.3, 0.05, 0.95]), DK, ...D, 1, 0.04, 1.5); } return g;
  }
  function mUpper(s) {
    const g = new GeoBuilder(true); mt(g, ...D, () => { ball(g, 0, 0, 0, 0.5, DK, 0, 1, 1, 1, 16, 12); put(g, 0, -1.4, 0, 0.62, 2.2, 0.7, 0.14, DK); axle(g, 0, -A1, 0, 0.38, 1.0, DK); axle(g, 0, -A1, 0, 0.22, 1.16, ST); });
    mt(g, ...P, () => put(g, s * 0.06, -1.55, 0, 0.92, 1.5, 1.0, 0.2, W1, { bx: 0.78, bz: 0.82 })); ln(g, [[s * 0.54, -0.95, 0], [s * 0.44, -2.2, 0]], 0.055, 1.7); return g;
  }
  function mFore(s) {
    const g = new GeoBuilder(true); mt(g, ...P, () => put(g, 0, -1.5, 0, 1.1, 2.2, 1.16, 0.26, W1, { tx: 0.62, tz: 0.62, bx: 0.76, bz: 0.76 })); mt(g, ...T, () => put(g, 0, -2.66, 0, 0.86, 0.18, 0.92, 0.06, PL));
    sabre(g, [[0, 0, 0.16, 0.06], [0, 1.0, 0.42, 0.14], [0, 2.3, 0.3, 0.1], [0, 3.9, 0.01, 0.01]], plane([s * 0.6, -2.7, 0], [0, 0, 1], [s * 0.04, 1, 0]), DK, ...D, 3, 0.055, 1.8); ln(g, [[0, -0.7, -0.5], [0, -2.5, -0.46]], 0.05, 1.6); ln(g, [[0, -0.7, 0.5], [0, -2.5, 0.46]], 0.05, 1.6);
    mt(g, ...D, () => { put(g, 0, -1.6, 0, 0.6, 2.8, 0.62, 0.1, DK); put(g, 0, -3.2, 0, 0.5, 0.62, 0.72, 0.12, DK); for (let i = 0; i < 4; i++) { put(g, -s * 0.05, -3.55, -0.27 + i * 0.18, 0.5, 0.2, 0.15, 0.04, ST); put(g, -s * 0.3, -3.42, -0.27 + i * 0.18, 0.16, 0.34, 0.15, 0.04, DK); } }); return g;
  }
  /* Omuz zırhı: üst üste üç yaprak */
  function mPad(s) {
    const g = new GeoBuilder(true); const L = [[0.62, 0.42, 2.7, 1.0, W1, P, 1.7], [0.3, 0.02, 2.35, 0.9, PL, T, 0], [0.0, -0.38, 2.1, 0.86, W1, P, 1.5]];
    for (const [y, up, len, w, col, q, k] of L) sabre(g, [[0, -0.75, w * 0.45, 0.2], [0, 0.1, w * 0.95, 0.34], [0, len * 0.5, w * 0.82, 0.22], [0.1, len, 0.03, 0.03]], plane([s * 0.15, y, 0], [0, 0, 1], [s, up, 0.05]), col, ...q, k ? 3 : 0, 0.055, k);
    mt(g, 0.16, 0, () => g.add(new THREE.CircleGeometry(0.2, 6), mat4(s * 0.4, 0.55, -0.98, 0.3, Math.PI, 0), NE, 64)); return g;
  }
  function mHalo() { const g = new GeoBuilder(true); mt(g, 0.2, 0, () => { for (let i = 0; i < 3; i++) { g.add(new THREE.TorusGeometry(HR, 0.075, 6, 34, 1.66), mat4(0, 0, 0, 0, 0, i / 3 * TAU), NE, 62.2); g.add(new THREE.TorusGeometry(HR - 0.42, 0.03, 5, 34, 1.5), mat4(0, 0, 0, 0, 0, i / 3 * TAU + 0.08), NE, 61.6); } for (let i = 0; i < 48; i++) { if (i % 16 > 12) continue; const a = i / 48 * TAU + 0.06; beam(g, Math.cos(a) * (HR - 0.3), Math.sin(a) * (HR - 0.3), 0, Math.cos(a) * (HR - 0.14), Math.sin(a) * (HR - 0.14), 0, 0.045, NE, 61.8); } });
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 1.66 + (TAU / 3 - 1.66) / 2, c = Math.cos(a), n = Math.sin(a); sabre(g, [[0, -1.15, 0.03, 0.03], [0, -0.1, 0.36, 0.12], [0, 1.5, 0.01, 0.01]], plane([c * HR, n * HR, 0], [-n, c, 0], [c, n, 0]), W1, ...P, 3, 0.05, 2); sabre(g, [[0, -0.5, 0.02, 0.03], [0, 0, 0.16, 0.17], [0, 0.7, 0.01, 0.02]], plane([c * HR, n * HR, 0], [-n, c, 0], [c, n, 0]), PL, ...T); } return g; }

  /* ---------------- yay ---------------- */
  function mRiser() {
    const g = new GeoBuilder(true); mt(g, ...D, () => { put(g, 0, 0, 0, 0.3, 1.5, 0.42, 0.1, DK); g.add(new THREE.CylinderGeometry(0.07, 0.05, 1.9, 10), mat4(0, -0.5, -1.25, RX, 0, 0), ST); }); mt(g, 0.16, 0, () => ball(g, 0, -0.5, -2.25, 0.13, NE, 64, 1, 1, 1, 14, 10));
    for (const s of [-1, 1]) { sabre(g, [[-0.05, 0.55, 0.24, 0.17], [-0.3, 1.1, 0.34, 0.2], [-0.5, 1.7, 0.3, 0.17], [-0.42, 2.25, 0.26, 0.14]], plane([0, 0, 0], [0, 0, 1], [0, s, 0]), W1, ...P, 3, 0.05, 1.7); mt(g, ...T, () => { put(g, 0, s * 0.72, 0.02, 0.36, 0.16, 0.52, 0.04, PL); axle(g, 0, s * 1.95, -0.45, 0.26, 0.42, PL, 14); }); } return g;
  }
  /* Tek kol: menteşesi başlangıçta; dışarı uzar, ucu ileri kıvrılır */
  const TIP = [4.35, 0.02];
  function mBowLimb(s) { const g = new GeoBuilder(true), m = plane([0, 0, 0], [0, 0, 1], [0, s, 0]); sabre(g, [[0, 0, 0.26, 0.13], [0.22, 1.0, 0.36, 0.13], [0.36, 2.1, 0.3, 0.1], [0.26, 3.2, 0.2, 0.08], [-0.06, 4.1, 0.13, 0.06], [-0.62, 5.0, 0.01, 0.01]], m, W1, ...P, 3, 0.06, 2.1); sabre(g, [[0.05, 0.2, 0.05, 0.16], [0.3, 1.4, 0.13, 0.17], [0.3, 2.9, 0.02, 0.1]], m, PL, ...T); mt(g, 0.16, 0, () => ball(g, 0, s * TIP[0], TIP[1], 0.12, NE, 65, 1, 1, 1, 14, 10)); return g; }
  function mArrow() {
    const g = new GeoBuilder(true); mt(g, 0.2, 0, () => g.add(new THREE.CylinderGeometry(0.05, 0.05, 6.9, 8), mat4(0, 0, -3.45, RX, 0, 0), NE, 65)); for (const u of [[1, 0, 0], [0, 1, 0]]) sabre(g, [[0, 6.4, 0.03, 0.03], [0, 6.85, 0.34, 0.07], [0, 8.2, 0.01, 0.01]], plane([0, 0, 0], u, [0, 0, -1]), PL, ...T, 3, 0.045, 3.4);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5; sabre(g, [[0.18, 0.15, 0.03, 0.02], [0.26, 0.5, 0.2, 0.03], [0.12, 1.6, 0.02, 0.02]], plane([0, 0, 0], [Math.cos(a), Math.sin(a), 0], [0, 0, -1]), NE, ...T, 3, 0.04, 2.6); } return g;
  }

  /* ---------------- ışıktan parçalar ---------------- */
  const HEAD = 'uniform float uT, uK; uniform vec3 uW, uA, uB; varying vec3 vQ; ', END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
  const glowMat = (vs, fs) => new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 }, uK: { value: 0 }, uW: { value: V() }, uA: mat.userData.L.glA, uB: mat.userData.L.glB }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: false, vertexShader: HEAD + vs, fragmentShader: HEAD + fs });
  /* Kopyalanan ışık malzemesi temanın renklerini sahibinden alır. hue: 0 mor yan, 1 mavi yan */
  const link = (q, m) => { q.uniforms.uA = m.userData.L.glA; q.uniforms.uB = m.userData.L.glB; return q; }, hue = (k) => mat.userData.L[k ? 'glB' : 'glA'].value, _fc = new THREE.Color(), hex = (k) => { const c = hue(k); return _fc.setRGB(c.x, c.y, c.z).getHex(); };
  const spark = (x, y, z, vx, vy, vz, life, s0, s1, k, b, a, drag, up) => { const c = hue(k); Gfx.fire.emit(x, y, z, vx, vy, vz, life, s0, s1, c.x * b, c.y * b, c.z * b, a, drag, up); };
  function quads(n, m, f) { const p = [], ix = []; for (let r = 0; r < n; r++) { const o = p.length / 3; for (let j = 0; j <= m; j++) for (const u of [-1, 1]) p.push(...f(r, j / m, u)); for (let j = 0; j < m; j++) { const a = o + j * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; }
  function lights() {
    const add = (g, m, p, o) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = o || 19; p.add(q); return q; };
    /* yele: miğferin arkasından akan yedi ışık şeridi. konum: (şerit, boyunca 0–1, yan) */
    const mane = add(quads(7, 16, (r, t, u) => [r, t, u]), glowMat(`void main() { float r = position.x, t = position.y, s = (r - 3.0) / 3.0, L = 4.6 - abs(s) * 1.5; vec3 d = normalize(vec3(s * 0.22, -0.34 - 0.1 * abs(s), 1.0) + uW); float w = t * t; vec3 p = vec3(s * 0.34, 1.34 - 0.2 * s * s, 0.62) + d * t * L; p.y -= w * 0.5; p += vec3(sin(uT * 3.1 + t * 5.0 + r * 1.7), cos(uT * 2.7 + t * 4.4 + r * 2.3) * 0.7, 0.0) * 0.34 * t;
      vec3 e = normalize(cross(d, vec3(0.0, 1.0, 0.2))); p += (abs(s) > 0.5 ? e : normalize(e + vec3(0.0, s * 1.4, 0.0))) * position.z * (0.4 - 0.3 * t); vQ = vec3(t, position.z, r); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      `void main() { float t = vQ.x, e = 1.0 - abs(vQ.y), k = smoothstep(0.0, 0.45, e) * (0.6 + 0.4 * sin(t * 9.0 + vQ.z * 1.9 - uT * 7.0)) * (1.0 - t * t) * smoothstep(0.0, 0.05, t); vec3 c = mix(uA * 3.2, uB * 3.4, smoothstep(0.1, 0.85, t + 0.16 * sin(uT * 2.0 + vQ.z))); gl_FragColor = vec4(c * k * uK, min(0.9, k * 1.1));${END}}`), head);
    /* kanatlar: iki yanda altışar tüy. konum: (yan × (tüy + 1), boyunca, en) */
    const wing = add(quads(12, 12, (r, t, u) => [(r < 6 ? -1 : 1) * (r % 6 + 1), t, u]), glowMat(`void main() { float s = sign(position.x), i = abs(position.x) - 1.0, t = position.y, o = uK; float a = mix(-1.45, 1.05 - i * 0.36 + 0.05 * sin(uT * 2.2 + i), smoothstep(0.0, 0.85, o)), L = (11.6 - abs(i - 1.5) * 1.5) * (0.2 + 0.8 * o); vec3 d = normalize(vec3(s * cos(a), sin(a), 0.42 + 0.06 * i)), e = normalize(cross(d, vec3(0.0, 0.25, 1.0))); vec3 p = vec3(s * 0.95, 3.35, 1.9) + d * t * L; p.z += t * t * (1.5 + 0.6 * sin(uT * 3.0 - t * 2.0)); p += e * position.z * (0.82 * sin(min(1.0, t * 1.45 + 0.1) * 3.05) + 0.06); vQ = vec3(t, position.z, i); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      `void main() { float t = vQ.x, x = abs(vQ.y), k = 0.16 + 0.95 * smoothstep(0.55, 1.0, x) * smoothstep(1.02, 0.96, x) + 0.6 * smoothstep(0.12, 0.0, x); k *= 0.7 + 0.5 * pow(0.5 + 0.5 * sin(t * 16.0 - uT * 11.0 + vQ.z), 4.0); k *= smoothstep(1.0, 0.72, t) * smoothstep(0.0, 0.05, t); vec3 c = mix(uB * 6.0, uA * 6.4, smoothstep(0.05, 0.8, t)); k *= smoothstep(0.0, 0.3, uK); gl_FragColor = vec4(c * k * 0.8, min(0.85, k * 0.8));${END}}`), tor);
    /* nişan çemberleri: okun önünde açılan üç halka */
    const rm = glowMat('uniform float uI; void main() { vQ = vec3(uv - 0.5, 0.0) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', `uniform float uI; void main() { float r = length(vQ.xy), a = atan(vQ.y, vQ.x), n = 6.0 + uI * 6.0, k = smoothstep(0.80, 0.84, r) * smoothstep(0.93, 0.89, r) * step(0.22, fract(a / 6.2831853 * n)) + smoothstep(0.955, 0.965, r) * smoothstep(1.0, 0.99, r) * 0.8 + smoothstep(0.62, 0.64, r) * smoothstep(0.68, 0.66, r) * step(0.75, fract(a / 6.2831853 * 3.0)) * 0.9; vec3 c = mix(uB * 4.2, uA * 4.2, uI * 0.5); k *= uK; gl_FragColor = vec4(c * k, min(0.9, k));${END}}`);
    ring = [0, 1, 2].map(i => { const m = link(rm.clone(), mat); m.uniforms.uI = { value: i }; const q = add(new THREE.PlaneGeometry(2, 2), m, bow, 20); q.visible = false; return q; });
    const pad2 = add(new THREE.PlaneGeometry(2, 2), glowMat('void main() { vQ = vec3(uv - 0.5, 0.0) * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', `float rg(float r, float a, float b) { float w = fwidth(r) * 1.2 + 0.002; return smoothstep(a - w, a, r) * smoothstep(b + w, b, r); }
      void main() { float r = length(vQ.xy), a = atan(vQ.y, vQ.x) / 6.2831853, f1 = fract(a * 24.0 + uT * 0.22), f2 = fract(a * 3.0 - uT * 0.11), f3 = fract(a * 60.0 - uT * 0.5); float k = rg(r, 0.955, 0.975) + rg(r, 0.86, 0.925) * step(0.3, f1) * 0.7 + rg(r, 0.68, 0.70) * step(0.12, f2) + rg(r, 0.60, 0.665) * step(0.55, f3) * 0.5 * step(0.12, f2) + rg(r, 0.40, 0.415);
        vec2 h = abs(vQ.xy * mat2(cos(uT * 0.3), -sin(uT * 0.3), sin(uT * 0.3), cos(uT * 0.3))); float hx = max(h.x * 0.866 + h.y * 0.5, h.y); k += rg(hx, 0.50, 0.518) * 0.9; k += 0.1 * smoothstep(1.0, 0.2, r); vec3 c = mix(uA * 3.6, uB * 3.8, 0.5 + 0.5 * sin(a * 12.566 + r * 5.0 - uT * 2.0)); k *= uK * smoothstep(1.0, 0.98, r); gl_FragColor = vec4(c * k, min(0.85, k * 0.9));${END}}`), grp, 3); pad2.rotation.x = -RX; pad2.position.y = 0.2; pad2.material.polygonOffset = true; pad2.material.polygonOffsetFactor = -2; pad2.material.polygonOffsetUnits = -4;
    return { mane, wing, pad2 };
  }
  function cabin() {
    const g = new GeoBuilder(true); mt(g, 0.7, 0.25, () => {
      const f = [[-0.98, -0.44], [-1.08, 0.24], [-0.52, 0.76], [0.52, 0.76], [1.08, 0.24], [0.98, -0.44]]; for (let i = 0; i < 5; i++) { beam(g, f[i][0], f[i][1], -1.0, f[i + 1][0], f[i + 1][1], -1.0, 0.075, DK); beam(g, f[i][0], f[i][1], -1.0, f[i][0] * 1.16, f[i][1] * 1.05, 0.7, 0.07, DK); } beam(g, 0.98, -0.44, -1.0, 1.13, -0.46, 0.7, 0.07, DK);
      put(g, 0, -0.74, -0.85, 1.9, 0.34, 0.5, 0.08, DK); for (const s of [-1, 1]) { put(g, s * 1.05, -0.58, 0, 0.34, 0.28, 1.5, 0.06, DK); put(g, s * 0.5, -0.36, -0.86, 0.36, 0.34, 0.05, 0.02, C.black, { rx: -0.42 }); } put(g, 0, -1.0, 0.1, 1.9, 0.1, 1.9, 0.03, DK); put(g, 0, 0.1, 1.0, 2.2, 1.9, 0.1, 0.03, DK);
    });
    mt(g, 0.3, 0, () => { const f = [[-0.93, -0.42], [-1.02, 0.23], [-0.5, 0.71], [0.5, 0.71], [1.02, 0.23], [0.93, -0.42]]; for (let i = 0; i < 5; i++) beam(g, f[i][0], f[i][1], -0.96, f[i + 1][0], f[i + 1][1], -0.96, 0.014, i % 2 ? CY : VI, 1.5); for (const s of [-1, 1]) { beam(g, s * 0.92, -0.42, -0.7, s * 0.92, -0.42, 0.6, 0.014, s > 0 ? CY : VI, 1.4); beam(g, s * 0.2, -0.56, -0.98, s * 0.82, -0.56, -0.98, 0.012, s > 0 ? VI : CY, 1.4); } }); return g;
  }
  function build(g) {
    grp = g; mat = Veh.material({ local: true, neon: true }); const M = (b, p) => { const m = new THREE.Mesh(b.build(false), mat); m.castShadow = m.receiveShadow = true; p.add(m); return m; }, G = (p) => { const o = new THREE.Group(); p.add(o); return o; };
    pel = G(g); M(mPelvis(), pel); for (const s of [-1, 1]) { const a = G(g), b = G(g), f = G(g); M(mThigh(s), a); M(mShin(s), b); M(mFoot(), f); leg.push({ s, a, b, f }); }
    tor = G(g); chest = M(mTorso(), tor); head = G(tor); head.position.set(0, 4.45, 0); M(mHead(), head); halo = G(tor); halo.position.set(0, 4.3, 2.2); M(mHalo(), halo).castShadow = false;
    for (const s of [-1, 1]) { const a = G(tor), b = G(tor), p = G(tor); M(mUpper(s), a); M(mFore(s), b); M(mPad(s), p); p.position.set(s * SHX, SHY + 0.1, 0); arm.push({ s, a, b, w: V() }); pad.push(p); }
    bow = G(g); M(mRiser(), bow); lu = G(bow); ll = G(bow); lu.position.set(0, 1.95, -0.45); ll.position.set(0, -1.95, -0.45); M(mBowLimb(1), lu); M(mBowLimb(-1), ll); arw = G(bow); M(mArrow(), arw).castShadow = false; arw.visible = false;
    { const b = new GeoBuilder(true); mt(b, 0.2, 0, () => b.add(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), mat4(0, 0.5, 0), NE, 64)); const q = b.build(false); st1 = new THREE.Mesh(q, mat); st2 = new THREE.Mesh(q, mat); bow.add(st1); bow.add(st2); }
    fx = lights(); cab = G(tor); cab.position.set(...EYE); matIn = Veh.material({ inside: true, two: true }); const cm = new THREE.Mesh(cabin().build(false), matIn); cm.receiveShadow = true; cab.add(cm); dash = new Dash(256, 256); dash2 = new Dash(256, 256); [dash, dash2].forEach((d, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), d.mat); m.position.set(i ? 0.5 : -0.5, -0.355, -0.828); m.rotation.x = -0.42; cab.add(m); }); cab.visible = false; rest(); solve(0, 0.016);
  }
  function rest() { for (const f of feet) { f.t = 1; f.yaw = S.yaw; f.p.set(pos.x + Math.cos(S.yaw) * HW * 1.25 * f.s + Math.sin(S.yaw) * 0.5 * f.s, pos.y, pos.z - Math.sin(S.yaw) * HW * 1.25 * f.s + Math.cos(S.yaw) * 0.5 * f.s); } track[0].length = track[1].length = 0; }

  /* ---------------- adımlar ---------------- */
  function landFoot(f, k) {
    const far = as ? as.far : 0; if (far > 420) return; const q = as ? clamp(1 - far / 150, 0, 1) : 1; if (S.sea) { Fx.splash(f.p.x, f.p.z, 0.5 + k * 0.4); const c = hue(f.s > 0 ? 0 : 1); Fx.glow(f.p.x, f.p.y + 0.3, f.p.z, 4, 0.18, c.x * 5, c.y * 5, c.z * 5); return; }
    if (typeof Traffic !== 'undefined') Traffic.crush(f.p.x, f.p.y, f.p.z, 0, -1, 1.1, 1.8, 0, 0); if (q > 0) { Sfx.step((0.25 + k * 0.35) * q); Player.shake((0.05 + k * 0.08) * q * q); } if (!as) { Pads.rumble(0.14 + k * 0.22, 0.1, 80); S.cv -= 0.8 + k * 1.2; World.shock(f.p.x, f.p.y + 0.6, f.p.z, 1.9, 160); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, v = 6 + k * 5; Gfx.fire.emit(f.p.x + Math.cos(a) * 0.9, f.p.y + 0.15, f.p.z + Math.sin(a) * 0.9, Math.cos(a) * v, 0.4, Math.sin(a) * v, 0.26, 0.5, 0.1, i & 1 ? 2.2 : 0.4, i & 1 ? 0.4 : 1.8, 6, 0.9, 2, 0); }
  }
  function walk(dt) {
    const sp = Math.hypot(S.vx, S.vz), dur = clamp(0.5 - sp * 0.0115, 0.2, 0.5), cs = Math.cos(S.yaw), sn = Math.sin(S.yaw), other = (f) => feet[f.s < 0 ? 1 : 0], fly = (f, x, y, z, k) => { f.p.x = damp(f.p.x, x, k, dt) + S.vx * dt; f.p.y = damp(f.p.y, y, k, dt) + S.vy * dt; f.p.z = damp(f.p.z, z, k, dt) + S.vz * dt; f.t = 1; f.yaw = S.yaw; f.air = true; };
    if (!S.on) { for (const f of feet) { const up = S.vy > 0 ? 1 : 0.35, bk = f.s > 0 ? 2.6 : 0.2; fly(f, pos.x + cs * HW * f.s + sn * bk, pos.y + up * (f.s > 0 ? 1.1 : 2.6), pos.z - sn * HW * f.s + cs * bk, 9); } return; }
    const mx = pos.x - (S.px === undefined ? pos.x : S.px), mz = pos.z - (S.pz === undefined ? pos.z : S.pz), near = Math.hypot(mx, mz) < 40; S.px = pos.x; S.pz = pos.z;
    if (S.sk > 0.5 || S.dash > 0 || (as && as.b)) {      // ışık pateni ve şimşek adımı: ayaklar yere değip gövdeyle kayar, sırayla ileri uzanır
      for (const f of feet) { const q = Math.sin(S.ph * 1.15 + (f.s > 0 ? Math.PI : 0)), sd = HW * 1.35 + Math.max(0, q) * 0.9, fw = q * 1.9 + 0.3; f.p.x = damp(f.p.x + (near ? mx : 0), pos.x + cs * sd * f.s - sn * fw, 14, dt); f.p.z = damp(f.p.z + (near ? mz : 0), pos.z - sn * sd * f.s - cs * fw, 14, dt); const y = S.sea ? pos.y : City.floorAt(f.p.x, f.p.z, pos.y + 2.2); f.p.y = damp(f.p.y, (Math.abs(y - pos.y) > 3 ? pos.y : y) + Math.max(0, -q) * 0.25, 20, dt); f.t = 1; f.yaw = S.yaw - f.s * 0.12 * Math.max(0, q); f.air = false; } return;
    }
    for (const f of feet) {
      if (f.air) { f.air = false; f.p.y = S.sea ? pos.y : City.floorAt(f.p.x, f.p.z, pos.y + 2.2); }
      const lead = dur * 0.95, tx = pos.x + cs * HW * f.s + S.vx * lead, tz = pos.z - sn * HW * f.s + S.vz * lead;
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / f.dur); const k = f.t, e = k * k * (3 - 2 * k), rem = (1 - k) * f.dur; f.b.x = pos.x + cs * HW * f.s + S.vx * (rem + f.dur * 0.55); f.b.z = pos.z - sn * HW * f.s + S.vz * (rem + f.dur * 0.55); f.y1 = S.sea ? pos.y : City.floorAt(f.b.x, f.b.z, pos.y + 2.2); if (Math.abs(f.y1 - pos.y) > 3) f.y1 = pos.y;
        f.p.x = lerp(f.a.x, f.b.x, e); f.p.z = lerp(f.a.z, f.b.z, e); f.p.y = lerp(f.a.y, f.y1, e) + Math.sin(k * Math.PI) * (0.8 + sp * 0.075); f.yaw = Forms.turnTo(f.yaw, S.yaw, 7 * dt); if (f.t >= 1) { f.p.y = f.y1; landFoot(f, clamp(sp / 26, 0, 1)); }
      } else {
        const st = sp < 1 ? 0.5 * f.s : 0, rx = pos.x + cs * HW * 1.25 * f.s + sn * st, rz = pos.z - sn * HW * 1.25 * f.s + cs * st, d = Math.hypot(f.p.x - rx, f.p.z - rz), beh = sp > 1 ? ((rx - f.p.x) * S.vx + (rz - f.p.z) * S.vz) / sp : 0, o = other(f), lim = sp > 1 ? sp * dur * 0.55 + 0.25 : 0.8;
        if ((sp > 1 ? beh > lim || d > lim + 2 : d > lim || Math.abs(Forms.wrap(f.yaw - S.yaw)) > 0.5) && (o.t >= 1 || (sp > 14 && o.t > 0.7))) { f.t = 0; f.dur = dur; f.a.copy(f.p); f.b.set(tx, 0, tz); f.y1 = pos.y; }
      }
    }
  }

  /* ---------------- oyun ---------------- */
  function step(dt) {
    const P = Player, st = Input.stick(), jump = Input.take('hand'), hold = Input.held('hand'), boost = Input.held('boost') && P.fuel > 0.05, eng = Save.stat('engine'); Forms.rig.steer(dt, 2.5 - S.dr * 1.1, 1.35 - S.dr * 0.6, -0.75, 1.0); const ry = Forms.rig.yaw, fx = -Math.sin(ry), fz = -Math.cos(ry); let wx = fx * st.y - fz * st.x, wz = fz * st.y + fx * st.x; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    S.sea = !City.isLand(pos.x, pos.z, pos.y + 2.6); const go = boost && wl > 0.2, vm = (19 + eng.cruise * 0.03) * (go ? 2.25 : 1) * (S.dr > 0.05 ? 0.6 : 1); P.boosting = go; S.sk = damp(S.sk, go && S.on ? 1 : 0, 7, dt);
    S.vx = damp(S.vx, wx * vm, S.on ? (go ? 2.6 : 5) : 1.7, dt); S.vz = damp(S.vz, wz * vm, S.on ? (go ? 2.6 : 5) : 1.7, dt); const sp = Math.hypot(S.vx, S.vz); S.run = damp(S.run, sp / 45, 6, dt);
    const still = S.tw - S.open * 0.6; if (sp > 1.2) { let a = Math.atan2(-S.vx, -S.vz); if (Math.cos(a - S.tw) < -0.3) a += Math.PI; S.yaw = Forms.wrap(Forms.turnTo(S.yaw, a, 5 * dt)); } else if (Math.abs(Forms.wrap(still - S.yaw)) > 0.5) S.yaw = Forms.wrap(Forms.turnTo(S.yaw, still, 3 * dt)); { const d = Forms.wrap(S.yaw - S.tw); if (Math.abs(d) > 1.6) S.yaw = Forms.wrap(S.tw + Math.sign(d) * 1.6); }
    /* zıplama, havada ikinci zıplama, ışık kanatları */
    if (jump && (S.on || !S.air2)) { if (!S.on) S.air2 = true; S.vy = S.on ? 25 : 27; S.cv = 5; ringOut(pos.x, pos.y + (S.on ? 0.4 : 3), pos.z, S.on ? 13 : 17); S.on = false; S.hov = 0.24; Sfx.wings(1); Pads.rumble(0.35, 0.5, 120); }
    S.hov -= dt; const jets = hold && !S.on && S.hov <= 0 && P.fuel > 0.05; S.jet = damp(S.jet, S.on ? 0 : jets ? 1 : 0.62, S.on ? 9 : 6, dt); if (jets) S.vy = Math.min(17, S.vy + 56 * dt); P.fuel = jets ? Math.max(0, P.fuel - dt * 0.5) : go ? Math.max(0, P.fuel - dt * 0.24) : Math.min(P.tank, P.fuel + dt * (S.on ? 0.65 : 0.12)); if (!S.on) S.vy = Math.max(S.vy - 30 * dt, S.air2 && !jets ? -26 : -70);
    if (S.dash > 0) { S.dash -= dt; S.vx = S.dx * 235; S.vz = S.dz * 235; S.vy = Math.max(S.vy, 0); if (S.dash <= 0) { S.vx = S.dx * 40; S.vz = S.dz * 40; } }
    const n = S.dash > 0 ? 3 : 1; for (let k = 0; k < n; k++) move(dt / n, wl); if (!P.alive) return; S.fall = S.on ? 0 : S.fall + dt;
    const he = World.playerHit(pos.x, pos.y + 9, pos.z, 3); if (he) { World.hurt(he, 400 * dt + 30); if (he.K.air) P.damage(8 * dt + 2, he.x, he.y, he.z); if (!P.alive) return; }
    _o.set(pos.x, pos.y + HIP + 5, pos.z); Forms.aim(_o.x, _o.y, _o.z, 1500, Forms.rig.d + 3); const ty = Math.atan2(-P.ax, -P.az); S.tw = Forms.wrap(Forms.turnTo(S.tw, ty, 7 * dt)); { const d = Forms.wrap(S.tw - S.yaw); if (Math.abs(d) > 1.9) S.tw = Forms.wrap(S.yaw + Math.sign(d) * 1.9); } S.tp = damp(S.tp, Math.asin(clamp(P.ay, -1, 1)), 10, dt);
    walk(dt); S.cv += (-S.cr * 120 - S.cv * 15) * dt; S.cr = clamp(S.cr + S.cv * dt, -2.6, 0.5); S.ph += sp * dt * (S.sk > 0.5 ? 0.11 : 0.4); S.tilt = damp(S.tilt, clamp((S.vx * F.x + S.vz * F.z) * 0.0085, -0.12, 0.42) * (S.on ? 1 : 0.8), 5, dt); P.acquire(dt); out(); P.arms(dt, { gun: false, rocket: false, missile: false }); arms(dt);
    if (Input.take('horn')) { Sfx.roar(); P.shake(0.3); S.kick = 1; } if (Input.take('lights')) S.lit = !lit(); if (S.sk > 0.5 && sp > 14 && Math.random() < dt * 30) { const f = feet[Math.random() < 0.5 ? 0 : 1]; Gfx.fire.emit(f.p.x, f.p.y + 0.2, f.p.z, -S.vx * 0.2 + rnd(5), 3 + Math.random() * 7, -S.vz * 0.2 + rnd(5), 0.4, 0.35, 0.06, 1.4, 1.2, 7, 1, 1, -16); }
    if (S.sea && S.on && sp > 6) { S.foam = (S.foam || 0) + dt * sp * 0.5; while (S.foam > 1) { S.foam--; const f = feet[Math.random() < 0.5 ? 0 : 1]; Gfx.smoke.emit(f.p.x, f.p.y + 0.2, f.p.z, rnd(5), 3 + Math.random() * 4, rnd(5), 0.7, 0.4, 1.7, 0.88, 0.94, 0.97, 0.24, 1, -9); } Sea.Wake.add('p', pos.x - S.vx * 0.05, pos.z - S.vz * 0.05, 1.4, clamp(sp / 30, 0, 0.7)); }
    Sfx.motor('archer', clamp(0.12 + S.run * 0.5 + S.dr * 0.75 + S.jet * 0.25, 0, 1.1), clamp(0.25 + S.dr * 0.9 + S.sk * 0.5, 0, 1)); Ffb.force(-Pads.S.steer * 0.22, clamp(S.run + S.dr, 0, 1) * 0.4, { slip: 0, sf: 30, road: S.dr > 0.05 ? 0.25 + 0.55 * S.dr : S.sk > 0.6 ? 0.32 : 0, rf: 12 + 16 * S.dr, spring: 0.5, damp: 0.9, eng: 0.25 });
  }
  function move(dt, wl) {
    const ox = pos.x, oz = pos.z, P = Player; pos.x += S.vx * dt; pos.z += S.vz * dt; pos.y += S.vy * dt; const g = City.isLand(pos.x, pos.z, pos.y + 2.6) ? City.floorAt(pos.x, pos.z, pos.y + 2.6) : Sea.height(pos.x, pos.z) + 0.1;
    if (g > pos.y + 3.4) { pos.x = ox; pos.z = oz; S.vx *= 0.2; S.vz *= 0.2; S.dash = 0; if (wl > 0.2) { S.vy = Math.max(S.vy, 19); S.on = false; } }
    else if (pos.y <= g) { if (!S.on || S.vy < -3) land(-S.vy, g); pos.y = S.on ? damp(pos.y, g, 16, dt) : g; if (pos.y < g - 1.2) pos.y = g - 1.2; if (g - pos.y < 0.02) pos.y = g; S.vy = 0; S.on = true; S.air2 = false; } else if (S.on) { if (pos.y - g < 1.6) { pos.y = damp(pos.y, g, 14, dt); S.vy = 0; } else S.on = false; }
    pos.y = Math.min(pos.y, 620);
    for (const h of [3.4, 8, 13]) { const c = Forms.pushOut(pos.x, pos.y + h, pos.z, h < 4 ? 1.4 : 2.2); if (!c || c.ny > 0.7) continue; const l = Math.hypot(c.nx, c.nz); if (l < 0.1) continue; pos.x += c.nx / l * c.d; pos.z += c.nz / l * c.d; const vn = S.vx * c.nx / l + S.vz * c.nz / l; if (vn < 0) { S.vx -= c.nx / l * vn; S.vz -= c.nz / l * vn; if (vn < -12) { if (S.dash > 0) S.dash = 0; if (c.b) World.hurtBuilding(c.b, Math.min(60, -vn) * 9); Sfx.thud(clamp(-vn / 40, 0.2, 1)); P.shake(0.35); Fx.sparks(pos.x - c.nx * 2, pos.y + h, pos.z - c.nz * 2, 12, 20); } } }
  }
  const rnd = (k) => (Math.random() - 0.5) * k * 2;
  /* Yere yayılan ışık halkası */
  function ringOut(x, y, z, v) { for (let i = 0; i < 34; i++) { const a = i / 34 * TAU, c = Math.cos(a), n = Math.sin(a); spark(x + c * 1.4, y, z + n * 1.4, c * v, 0.3, n * v, 0.5, 1.5, 0.3, i & 1 ? 0 : 1, 7.5, 0.9, 1.6, 0); } Gfx.flash(x, y + 2, z, 900, 0.2, hex(0)); }
  function land(v, g) {
    if (v < 7) { S.cv -= v * 0.4; if (v > 2) Sfx.step(0.4); return; } const k = clamp((v - 7) / 45, 0.06, 1); S.cv -= 5 + 14 * k; if (S.sea) { Fx.splash(pos.x, pos.z, 1.2 + 2.4 * k); Sfx.splash(0.8); }
    Sfx.step(0.8); Sfx.zap(0.35 + k * 0.6, 20); Player.shake(0.3 + 0.7 * k); Pads.rumble(0.8, 0.6, 220); Ffb.land(0.3 + 0.6 * k); World.shock(pos.x, g + 1, pos.z, 6 + 16 * k, 50 + 380 * k); ringOut(pos.x, g + 0.5, pos.z, 16 + 26 * k); if (!S.sea && k > 0.4) Fx.debris(pos.x, g + 1, pos.z, Math.round(18 * k), 12 + 16 * k, [0.13, 0.125, 0.14], 0.8);
  }

  /* ---------------- ok, yağmur, şimşek adımı ---------------- */
  function arms(dt) {
    const P = Player, want = Input.held('fire'); S.hold = Math.max(0, S.hold - dt); S.rl = Math.min(1, S.rl + dt / 0.36); S.kick = damp(S.kick, 0, 7, dt); S.cdR = Math.max(0, S.cdR - dt); S.cdM = Math.max(0, S.cdM - dt); S.cdB = Math.max(0, S.cdB - dt);
    if (want) { S.hold = 1.2; S.q = true; } S.open = clamp(S.open + (S.hold > 0 || S.dr > 0 ? dt / 0.2 : -dt / 0.45), 0, 1);
    if (S.q && S.rl >= 1 && S.open > 0.6) { if (!S.dr) Sfx.bowDraw(); const a = S.dr; S.dr = Math.min(1, S.dr + dt / 0.75); if (a < 1 && S.dr === 1) { S.kick = 0.7; Sfx.bowFull(); Pads.rumble(0.1, 0.7, 90); Ffb.hit(0.2); } if (!want && S.dr >= 0.24) loose(S.dr); }
    if (Input.take('rocket')) { if (S.cdR > 0) Sfx.deny(); else volley(); } if (Input.take('missile')) { if (S.cdM > 0) Sfx.deny(); else rain(); } if (Input.take('bomb')) { if (S.cdB > 0) Sfx.deny(); else blink(); }
  }
  const tipAt = (o, z) => { bow.updateWorldMatrix(true, false); return o.set(0, 0.3, z).applyMatrix4(bow.matrixWorld); };
  function loose(k) {
    const P = Player, g = Save.stat('gun'), m = tipAt(_o, -0.9), v = 250 + 250 * k, t = P.aimTarget; S.dr = 0; S.rl = 0; S.q = Input.held('fire'); S.kick = 0.5 + 0.5 * k; S.hold = 1.2; let dx = P.aimPx - m.x, dy = P.aimPy - m.y, dz = P.aimPz - m.z; if (t && t.alive) { const y = World.aimY(t), q = Math.hypot(t.x - m.x, y - m.y, t.z - m.z) / v; dx = t.x + t.vx * q - m.x; dy = y + t.vy * q - m.y; dz = t.z + t.vz * q - m.z; }
    const l = Math.hypot(dx, dy, dz) || 1; World.fireArrow(m.x, m.y, m.z, dx / l, dy / l + 2.5 * Math.min(l, 1200) / (v * v), dz / l, v, g.dmg * (5 + 20 * k * k), 4 + 9 * k, k); Sfx.loose(k); Ffb.gun(0.35 + 0.6 * k); Pads.rumble(0.3 + 0.6 * k, 0.5, 90); P.shake(0.06 + 0.3 * k * k); P.gunFlash = 1; Gfx.flash(m.x, m.y, m.z, 300 + 1500 * k, 0.13, hex(0)); { const c = Look.neon()[2]; Fx.glow(m.x, m.y, m.z, 2.4 + 4 * k, 0.09, c[0] * 8, c[1] * 8, c[2] * 8); }
    if (k > 0.8) { _d.set(dx / l, dy / l, dz / l); _v.crossVectors(_d, YUP).normalize(); _w.crossVectors(_v, _d); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, c = Math.cos(a) * 22, n = Math.sin(a) * 22; spark(m.x, m.y, m.z, _v.x * c + _w.x * n + _d.x * 24, _v.y * c + _w.y * n + _d.y * 24, _v.z * c + _w.z * n + _d.z * 24, 0.3, 1.1, 0.2, i & 1 ? 0 : 1, 8, 0.9, 2.4, 0); } }
  }
  /* Avcı oklar: sırttan yelpaze gibi açılıp ayrı ayrı hedeflere döner */
  function volley() {
    const P = Player, g = Save.stat('gun'), L = []; for (const e of World.ents) { if (!e.alive || e.pal) continue; const x = e.x - P.x, y = World.aimY(e) - P.y, z = e.z - P.z, d = Math.hypot(x, y, z), a = Math.acos(clamp((x * P.ax + y * P.ay + z * P.az) / d, -1, 1)); if (d < 950 && a < 0.95) L.push([a + d * 0.0005, e]); } L.sort((a, b) => a[0] - b[0]); const pt = { x: P.aimPx, y: P.aimPy, z: P.aimPz }, dmg = g.dmg * (L.some(q => q[1].kind === 'oyuncu') ? 3.6 : 9);      // oyuncuya karşı yedi ok birden can almasın
    S.cdR = 4.5; S.hold = 0.5; S.kick = 1; tor.updateWorldMatrix(true, false); for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.36, up = 0.75 + 0.35 * Math.cos(a * 1.4); _o.set(Math.sin(a) * 2.1, 3.4 + Math.cos(a) * 2.0, 2.0).applyMatrix4(tor.matrixWorld); _d.set(R.x * Math.sin(a) * 1.1 + F.x * 0.35, up, R.z * Math.sin(a) * 1.1 + F.z * 0.35).normalize(); World.fireArrow(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, 95, dmg, 7.5, 0.45, L.length ? L[i % L.length][1] : null, L.length ? null : pt); }
    Sfx.volley(); Ffb.gun(0.8); P.shake(0.25); Gfx.flash(P.x, P.y + 6, P.z, 1800, 0.25, hex(0));
  }
  function rain() {
    const P = Player, g = Save.stat('gun'); let x = P.aimPx, z = P.aimPz, top = P.aimPy + 3; { const dx = x - pos.x, dz = z - pos.z, d = Math.hypot(dx, dz) || 1, m = P.ay > 0.02 && !P.aimTarget ? 190 : 420; if (d > m) { x = pos.x + dx / d * m; z = pos.z + dz / d * m; top = 1e4; } }
    let y = City.isLand(x, z) ? City.roofAt(x, z) : WATER_Y; y = Math.max(Math.min(y, top), City.groundY(x, z), WATER_Y); S.cdM = 7; S.hold = 0.9; S.kick = 1; const m = tipAt(_o, -0.9); World.arrowRain(x, y, z, g.dmg * 7); for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, q = Math.random() * 5; spark(m.x, m.y, m.z, Math.cos(a) * q, 90 + Math.random() * 90, Math.sin(a) * q, 0.7, 0.9, 0.2, i & 1 ? 0 : 1, 8, 1, 0.4, 0); } World.zapLine(m.x, m.y, m.z, m.x + rnd(6), m.y + 150, m.z + rnd(6), 0.22, 0.8); Sfx.volley(); Ffb.gun(0.8); P.shake(0.25); }
  /* Şimşek adımı: göz açıp kapayana kadar 35 metre; yolundakileri çarpar, arkasında ışıktan izini bırakır */
  function blink() {
    const P = Player, st = Input.stick(), l = Math.hypot(S.vx, S.vz), ry = Forms.rig.yaw; let x = F.x, z = F.z; if (Math.hypot(st.x, st.y) > 0.25) { const fx = -Math.sin(ry), fz = -Math.cos(ry); x = fx * st.y - fz * st.x; z = fz * st.y + fx * st.x; } else if (l > 6) { x = S.vx; z = S.vz; } const q = Math.hypot(x, z) || 1; S.dx = x / q; S.dz = z / q;
    S.dash = 0.15; S.cdB = 1.8; S.bx = pos.x; S.by = pos.y + 9; S.bz = pos.z; S.bt = 0.15; P.inv = Math.max(P.inv, 0.4); ghosts(); Sfx.zap(1, 0); Sfx.warp(); Ffb.gun(0.8); P.shake(0.35); ringOut(pos.x, pos.y + 0.5, pos.z, 18);
  }
  function out() { const P = Player; F.set(-Math.sin(S.tw), 0, -Math.cos(S.tw)); R.set(-F.z, 0, F.x); P.pos.set(pos.x, pos.y + 9, pos.z); P.x = pos.x; P.y = pos.y + 9; P.z = pos.z; P.fx = F.x; P.fy = 0; P.fz = F.z; P.fwd.copy(F); P.up.copy(YUP); P.right.copy(R); P.quat.setFromAxisAngle(YUP, S.tw); P.vx = S.vx; P.vy = S.vy; P.vz = S.vz; P.speed = Math.hypot(S.vx, S.vz); P.pitchDeg = 0; P.rollDeg = 0; }
  const lit = () => (S.lit === undefined ? Sky.st.night > 0.25 : S.lit);
  function muzzle(kind, sd, m) { if (kind === 'missile') { tor.updateWorldMatrix(true, false); return m.set(sd * 1.2, 5, 1.6).applyMatrix4(tor.matrixWorld); } return tipAt(m, -0.9); }
  function enter(s) {
    pos.set(s.x, s.y, s.z); const land0 = City.isLand(s.x, s.z, s.y + 1), g = land0 ? City.floorAt(s.x, s.z, s.y + 1) : WATER_Y; if (pos.y < g) pos.y = g; S.yaw = S.tw = s.yaw; S.tp = 0; S.vx = clamp(s.vx, -40, 40); S.vz = clamp(s.vz, -40, 40); S.vy = clamp(s.vy, -40, 14); S.on = pos.y - g < 0.6; S.cr = S.cv = S.dr = S.open = S.hold = S.kick = S.sk = S.dash = S.jet = S.fall = 0; S.rl = 1; S.q = false; S.air2 = false; S.sea = !land0; for (const f of feet) f.air = !S.on; rest(); out(); Player.muzzle = muzzle; Player.hitR2 = 38; pose(0, 0.016);
    if (Game.state === 'play' && s.from !== 10) { for (const q of [-1, 1]) World.zapLine(pos.x + q * 34 + rnd(8), pos.y + 150, pos.z + rnd(24), pos.x + q * 2, pos.y + 13, pos.z, 0.5, 1.2); ringOut(pos.x, pos.y + 1, pos.z, 22); ringOut(pos.x, pos.y + 11, pos.z, 13); S.kick = 1; Sfx.zap(1, 0); Player.shake(0.3); }
  }

  /* ---------------- duruş ---------------- */
  /* Uzuvların yeri: her şey kökün (bacak yönündeki) uzayında çözülür; kollar ve kiriş yayın gerçek yerine göre */
  const T0 = V(), S0 = V(), lp = V(), ad = V(), QA = V(), nock = V(), TI = new THREE.Matrix4(), qi = new THREE.Quaternion(), qa = new THREE.Quaternion(), X1 = V(), Y1 = V(), Z1 = V();
  const face = (q, fwd, up) => { Z1.copy(fwd).negate(); X1.crossVectors(up, Z1).normalize(); Y1.crossVectors(Z1, X1); return q.setFromRotationMatrix(_m.makeBasis(X1, Y1, Z1)); };
  function solve(time, dt) {
    time = time || 0; const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw), loc = (x, y, z, o) => { const dx = x - pos.x, dz = z - pos.z; return o.set(dx * cs - dz * sn, y - pos.y, dx * sn + dz * cs); }, a = feet[0], b = feet[1], sp = Math.hypot(S.vx, S.vz), spread = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z), mid = S.on ? ((a.p.y + b.p.y) / 2 - pos.y) * 0.4 : 0, op = smoothstep(0, 1, S.open), hip = HIP + S.cr - Math.min(1.3, spread * spread * 0.011) + mid - S.run * 0.2 - S.sk * 1.5 - op * 0.25, sway = a.t < 1 ? Math.sin(a.t * Math.PI) : b.t < 1 ? -Math.sin(b.t * Math.PI) : S.sk * Math.sin(S.ph * 1.15) * 1.3; S.roll = damp(S.roll, sway * 0.05, 8, dt);
    pel.position.set(sway * 0.2, hip, 0); pel.rotation.set(-S.tilt * 0.55, 0, S.roll);
    for (let i = 0; i < 2; i++) { const f = feet[i], l = leg[i]; S0.set(f.s * HW + pel.position.x, hip - 0.28, 0); loc(f.p.x, f.p.y, f.p.z, T0); T0.y += ANK; const dy = Forms.wrap(f.yaw - S.yaw); POLE.set(-Math.sin(dy) + f.s * 0.16, 0, -Math.cos(dy)); const tip = limb(l.a, l.b, S0, T0, POLE, L1, L2, 1); l.f.position.copy(tip); l.f.rotation.order = 'YXZ'; l.f.rotation.set(f.t < 1 ? lerp(-0.6, 0.3, f.t) * clamp(sp / 12, 0.2, 1) : S.on ? 0 : -0.75, dy, 0); }
    const br = Math.sin(time * 1.5) * 0.035, tw2 = op * (0.25 + 0.78 * S.dr); tor.position.set(pel.position.x * 0.8, hip + WST + br, 0); tor.rotation.order = 'YXZ'; tor.rotation.set(-S.tilt - S.sk * 0.12 + S.kick * 0.04, Forms.wrap(S.tw - S.yaw) - tw2, -S.roll * 0.7); head.rotation.order = 'YXZ'; head.rotation.set(clamp(S.tp + S.tilt * 0.7, -0.6, 0.6), tw2, 0); tor.updateMatrix(); TI.copy(tor.matrix).invert();
    S.spin = (S.spin + dt * (0.5 + 5 * S.dr + 1.4 * S.sk + 2 * S.jet)) % TAU; halo.rotation.z = S.spin; const hs = 1 + 0.12 * S.dr + 0.1 * S.jet; halo.scale.set(hs, hs, 1);
    /* nişan çizgisi göğsün biraz üstünden geçer */
    const A = as || Player, qy = hip + WST + SHY + 0.55; loc(A.aimPx, A.aimPy, A.aimPz, ad); ad.y -= qy; ad.normalize(); if (!(ad.lengthSq() > 0.5)) ad.set(0, 0, -1); _v.crossVectors(ad, YUP).normalize(); QA.set(0, qy, 0).addScaledVector(_v, -0.4);
    const sw = Math.sin(S.ph) * clamp(sp / 14, 0, 1.3) * (1 - S.sk), L = arm[0], G = arm[1];
    /* sol kol: dinlenirken yay yanda, nişanda hedefe uzanır */
    lp.set(-SHX - 1.25, SHY - 5.0 + Math.abs(sw) * 0.4, -1.2 + sw * 1.5).lerp(_w.set(-SHX - 1.7, SHY - 3.6, 1.6), S.sk); if (!S.on) lp.set(-SHX - 2.6, SHY - 3.4, -0.6); T0.copy(QA).addScaledVector(ad, 5.4 + 1.9 * S.dr + S.kick * 0.25).applyMatrix4(TI); lp.lerp(T0, op); L.w.lerp(lp, L.init ? 1 - Math.exp(-(op > 0.5 ? 26 : 12) * dt) : 1); L.init = true; S0.set(-SHX, SHY, 0); POLE.set(-0.7, -0.55 - 0.4 * op, 0.5); const tl = limb(L.a, L.b, S0, L.w, POLE, A1, A2 + 0.3, -1);
    bow.position.copy(tl).applyMatrix4(tor.matrix); face(qa, ad, _w.set(0, 1, 0).addScaledVector(_v, 0.2)); _q.setFromEuler(_e.set(0, Forms.wrap(S.tw - S.yaw), 0)); face(qi, _d.set(-0.5, -0.82, -0.25 - 0.4 * S.sk).applyQuaternion(_q).normalize(), _w.set(-0.18, 0.28, -0.94 + 1.5 * S.sk).applyQuaternion(_q)); bow.quaternion.slerpQuaternions(qi, qa, op);
    const fo = lerp(1.2, 0.2, op) + 0.36 * S.dr - 0.1 * S.kick * Math.cos(time * 60) * (1 - S.dr); lu.rotation.x = fo; ll.rotation.x = -fo; const cy = Math.cos(fo), sy = Math.sin(fo), ty = 1.95 + TIP[0] * cy - TIP[1] * sy, tz = -0.45 + TIP[0] * sy + TIP[1] * cy, on = op > 0.9 && S.rl >= 1, inn = !as && cab && cab.visible, zn = S.dr > 0 || on ? Math.max(tz, BRACE + PULL * S.dr * (inn ? 0.4 : 1)) : tz + S.kick * 0.5 * Math.sin(time * 90); nock.set(0, 0.3, zn);
    for (const [m, s] of [[st1, 1], [st2, -1]]) { _w.set(0, s * ty, tz); _d.subVectors(nock, _w); const l = _d.length(); m.position.copy(_w); m.quaternion.setFromUnitVectors(YUP, _d.multiplyScalar(1 / l)); const q = inn ? 0.6 : 1 + S.dr; m.scale.set(q, l, q); }
    arw.visible = S.dr > 0.02 && op > 0.6; if (arw.visible) { const k = clamp(S.dr * 5, 0, 1); arw.position.copy(nock); arw.scale.set(k, k, 0.3 + 0.7 * k); }
    for (let i = 0; i < 3; i++) { const r = ring[i], k = clamp(S.dr * 3.4 - 0.5 - i * 0.7, 0, 1); r.visible = k > 0.01; if (!r.visible) continue; const z = (1.0 + i * 0.62) * (0.4 + 0.6 * k); r.position.set(0, 0.3, -2.2 - i * 2.1); r.scale.set(z, z, 1); r.rotation.z = time * (i & 1 ? -1.9 : 1.5) * (1 + S.dr); r.material.uniforms.uK.value = k * (0.8 + 0.5 * S.kick); }
    /* sağ kol: kirişte, sadakta ya da yanda */
    bow.updateMatrix(); lp.set(SHX + 1.05, SHY - 5.1 + Math.abs(sw) * 0.4, -0.9 - sw * 1.6).lerp(_w.set(SHX + 1.5, SHY - 3.9, 2.0), S.sk); if (!S.on) lp.set(SHX + 2.4, SHY - 3.2, 0.2); T0.copy(nock); T0.y += 0.02; T0.applyMatrix4(bow.matrix).applyMatrix4(TI); if (S.rl < 1) { _w.set(1.75, SHY + 2.4, 1.2); T0.lerp(_w, Math.sin(clamp(S.rl, 0, 1) * Math.PI)); } lp.lerp(T0, op); G.w.lerp(lp, G.init ? 1 - Math.exp(-(S.dr > 0 ? 60 : 16) * dt) : 1); G.init = true; S0.set(SHX, SHY, 0); POLE.set(0.75, -0.5 + 0.95 * op, 0.8); limb(G.a, G.b, S0, G.w, POLE, A1, A2 + 0.3, -1);
    for (let i = 0; i < 2; i++) { _q.identity().slerp(arm[i].a.quaternion, 0.34); pad[i].quaternion.copy(_q); }
  }
  const _e = new THREE.Euler(0, 0, 0, 'YXZ');
  function pose(time, dt) {
    grp.position.copy(pos); grp.rotation.set(0, S.yaw, 0); solve(time, dt); const L = mat.userData.L, n = Sky.st.night, k = lerp(1.7, 1.15, n) * (0.92 + 0.08 * Math.sin(time * 2.6)) + S.kick * 0.8; L.uNeon.value.set(k, time % 1000, pos.y, S.dr); L.uLite.value.set(1, 1, 0, 0);
    const u = fx.mane.material.uniforms, w = fx.wing.material.uniforms; u.uT.value = w.uT.value = time % 1000; u.uK.value = lerp(1, 0.55, n) * (1 + 0.5 * S.dr); { const c = Math.cos(S.tw), s = Math.sin(S.tw), vx = S.vx * 0.028, vz = S.vz * 0.028; u.uW.value.set(-(vx * c - vz * s), -S.vy * 0.03, -(vx * s + vz * c)); } { const q = fx.pad2, z = 4.6 + 2.6 * S.dr + 0.12 * Math.sin(time * 2.2), on = S.on && !S.sea ? clamp(1 - Math.hypot(S.vx, S.vz) / 16, 0, 1) : 0; S.pk = damp(S.pk || 0, on * (0.28 + 0.9 * S.dr + 0.5 * S.kick), 7, dt); q.visible = S.pk > 0.02; q.scale.set(z, z, 1); q.position.y = 0.18 + (S.lift || 0); q.material.uniforms.uK.value = S.pk; q.material.uniforms.uT.value = time % 1000; } w.uK.value = clamp(S.jet * 1.05, 0, 1) * (0.94 + 0.06 * Math.sin(time * 9)); fx.wing.visible = S.jet > 0.03;
    if (S.jet > 0.5 && (!as || as.far < 500) && Math.random() < dt * 40) { const s = Math.random() < 0.5 ? -1 : 1, q = 2 + Math.random() * 5; _v.set(s * q, 3.4 + Math.random() * 3, 2.4).applyMatrix4(tor.matrixWorld); spark(_v.x, _v.y, _v.z, S.vx * 0.3 + rnd(2), -3 - Math.random() * 4, S.vz * 0.3 + rnd(2), 0.9, 0.42, 0.05, s > 0 ? 0 : 1, 6.5, 1, 0.8, 0); }
    if (S.dr > 0.12 && (!as || as.far < 400) && Math.random() < dt * (30 + 50 * S.dr)) { _v.copy(nock).applyMatrix4(bow.matrixWorld); const a = Math.random() * TAU, h = Math.random() * 2 - 1, r = 4 + Math.random() * 4, q = Math.sqrt(1 - h * h), x = Math.cos(a) * q * r, y = h * r, z = Math.sin(a) * q * r, m = Math.random() < 0.5; spark(_v.x + x, _v.y + y, _v.z + z, S.vx - x * 2.6, S.vy - y * 2.6, S.vz - z * 2.6, 0.36, 0.2, 0.75, m ? 0 : 1, 5.5, 0.9, 0, 0); }
    /* yerde mor-mavi ışıma; patenin arkasında iki ışık izi */
    if (n > 0.2 && (!as || as.far < 260)) { S.gl = (S.gl || 0) + dt; if (S.gl > 0.03) { S.gl = 0; Gfx.flash(pos.x + Math.cos(time * 1.3) * 3, pos.y + 3.5, pos.z + Math.sin(time * 1.3) * 3, 34 + 60 * S.dr, 0.05, hex(Math.sin(time * 1.1) > 0 ? 0 : 1)); } }
    trails(dt); echoes(dt); if (as) return; if (S.bt > 0) { S.bt -= dt; World.zapLine(S.bx, S.by, S.bz, pos.x, pos.y + 9, pos.z); World.shock(pos.x, pos.y + 5, pos.z, 7, 1400 * dt, true); }
    if (lit() && Player.alive) { _v.set(0, 3.4, -1.7).applyMatrix4(tor.matrixWorld); Gfx.headlight(_v.x, _v.y, _v.z, F.x, clamp(Player.ay, -0.5, 0.2) - 0.12, F.z, Sky.st.night > 0.2 ? 1.3 : 0.25); } else Gfx.headlight(0, 0, 0, 0, 0, -1, 0); if (cab.visible) { dash.radar(Player); if (dash2.due(time, 12)) screen(dash2); }
  }
  function trails(dt) {
    const fast = S.on && S.sk > 0.45 && Math.hypot(S.vx, S.vz) > 12; for (let i = 0; i < 2; i++) {
      const T1 = track[i], f = feet[i]; for (const p of T1) p[3] -= dt; while (T1.length && T1[0][3] <= 0) T1.shift(); const e = T1[T1.length - 1]; if (fast && (!e || Math.hypot(e[0] - f.p.x, e[2] - f.p.z) > 1.6)) T1.push([f.p.x, f.p.y + 0.16, f.p.z, 0.85]); if (T1.length > 40) T1.shift(); if (T1.length < 2) continue;
      for (let j = 1; j < T1.length; j++) { const a = T1[j - 1], b = T1[j], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l < 0.05 || l > 14) continue; const k = b[3] / 0.85, q = k * k * 7, h = hue(i ? 0 : 1); World.laser(a[0], a[1], a[2], dx / l, dy / l, dz / l, l * 1.04, 0.16 + 0.3 * k, h.x * q, h.y * q, h.z * q); }
    }
  }
  /* Şimşek adımında geride kalan ışıktan kopyalar */
  let ghost = null;
  function ghosts() {
    if (!ghost) { const m = glowMat('void main() { vec3 n = normalize(normalMatrix * normal); vec4 v = modelViewMatrix * vec4(position, 1.0); vQ = vec3(1.0 - abs(dot(n, normalize(v.xyz))), position.y, smoothstep(9.0, 27.0, -v.z)); gl_Position = projectionMatrix * v; }', `void main() { vec3 c = mix(uB * 4.2, uA * 4.4, 0.5 + 0.5 * sin(vQ.y * 1.3 + uT * 6.0)); float k = (0.05 + 0.9 * vQ.x * vQ.x) * uK * vQ.z; gl_FragColor = vec4(c * k, min(0.6, k * 0.7));${END}}`); ghost = [0, 1, 2].map(() => { const q = link(m.clone(), mat), c = Twin.copy(grp, [cab, fx.mane, fx.wing, fx.pad2, ...ring], new Map([[mat, q]])); c.root.traverse(o => { o.castShadow = o.receiveShadow = false; }); c.root.visible = false; Gfx.scene.add(c.root); return { m: q, c, t: 0 }; }); }
    S.gi = 0;
  }
  function echoes(dt) {
    if (!ghost || as) return; if (S.gi !== undefined && S.gi < 3 && S.dash > 0) { const w = 0.15 - S.dash; if (w >= S.gi * 0.045) { const e = ghost[S.gi++]; e.t = 0.42; grp.traverse(o => { const k = e.c.of(o); if (k) { k.position.copy(o.position); k.quaternion.copy(o.quaternion); k.scale.copy(o.scale); } }); e.c.root.visible = true; } }
    for (const e of ghost) if (e.t > 0) { e.t -= dt; e.m.uniforms.uK.value = Math.max(0, e.t / 0.42) * 0.9; e.m.uniforms.uT.value = Gfx.time; if (e.t <= 0) e.c.root.visible = false; }
  }

  /* ---------------- öteki oyuncuların okçuları (çevrimiçi) ---------------- */
  /* r.f: [bacak yönü, gövde yönü, eğim, gerginlik, yay açık, kanat, öne eğilme, çökme, paten] · r.a: yerde */
  function twin(K) {
    const c = K.copy(grp, [cab]), g = c.of, own = (m) => { const n = c.mat(m.material); if (n !== m.material) return n; const q = link(m.material.clone(), c.mat(mat)); g(m).material = q; return q; }, my = { S: Object.assign({}, S), feet: [-1, 1].map(s => ({ s, p: V(), a: V(), b: V(), t: 1, dur: 0.4, yaw: 0, y0: 0, y1: 0 })), pos: V(), F: V(), R: V(), grp: c.root, mat: c.mat(mat), pel: g(pel), tor: g(tor), head: g(head), halo: g(halo), bow: g(bow), lu: g(lu), ll: g(ll), arw: g(arw), st1: g(st1), st2: g(st2), arm: arm.map(m => ({ s: m.s, a: g(m.a), b: g(m.b), w: V() })), pad: pad.map(g), leg: leg.map(l => ({ s: l.s, a: g(l.a), b: g(l.b), f: g(l.f) })), ring: ring.map(r => { own(r); return g(r); }), fx: { mane: (own(fx.mane), g(fx.mane)), wing: (own(fx.wing), g(fx.wing)), pad2: (own(fx.pad2), g(fx.pad2)) }, track: [[], []] }; let was = 0, lx = 0, ly = 0, lz = 0;
    const draw = (r, dt) => {
      const f = r.f, sp = Math.hypot(r.vx, r.vz); pos.set(r.x, r.y - 9, r.z); S.yaw = f[0]; S.tw = f[1]; S.tp = f[2]; S.dr = f[3] < 0.015 ? 0 : f[3]; S.open = f[4]; S.jet = f[5]; S.tilt = f[6]; S.cr = f[7]; S.sk = f[8]; S.vx = r.vx; S.vy = r.vy; S.vz = r.vz; S.on = r.a; S.kick = damp(S.kick, 0, 7, dt); if (was > 0.2 && S.dr < was - 0.15) { S.kick = 1; S.rl = 0; } was = S.dr; S.rl = Math.min(1, S.rl + dt / 0.36); S.sea = !City.isLand(pos.x, pos.z, pos.y + 2.6); S.run = damp(S.run, sp / 45, 6, dt); S.ph += sp * dt * (S.sk > 0.5 ? 0.11 : 0.4); F.set(-Math.sin(S.tw), 0, -Math.cos(S.tw)); R.set(-F.z, 0, F.x);
      if (r.fresh) { for (const q of feet) q.air = !S.on; rest(); for (const m of arm) m.init = false; } if (r.b && !r.fresh && Math.hypot(r.x - lx, r.z - lz) < 60) World.zapLine(lx, ly, lz, r.x, r.y, r.z, 0.16, 0.6, r.prox); lx = r.x; ly = r.y; lz = r.z; if (r.far < 900) walk(dt); else rest(); pose(Gfx.time, dt);
    };
    return { root: c.root, mat: my.mat, muzzle: (s, m) => m.set(0, 0.3, -0.9).applyMatrix4(my.bow.matrixWorld), draw(r, dt) {
      const k = [S, feet, pos, F, R, grp, mat, pel, tor, head, halo, bow, lu, ll, arw, st1, st2, arm, pad, leg, ring, fx, track]; ({ S, feet, pos, F, R, grp, mat, pel, tor, head, halo, bow, lu, ll, arw, st1, st2, arm, pad, leg, ring, fx, track } = my); as = r; try { draw(r, dt); } finally { [S, feet, pos, F, R, grp, mat, pel, tor, head, halo, bow, lu, ll, arw, st1, st2, arm, pad, leg, ring, fx, track] = k; as = null; }
    } };
  }
  function screen(d) { d.clear('#0b0718'); const g = d.g, P = Player, bar = (y, n, k, c) => { d.txt(n, 50, y, 17, '#b9a8ff'); g.fillStyle = '#221a44'; g.fillRect(94, y - 7, 96, 14); g.fillStyle = c; g.fillRect(94, y - 7, 96 * clamp(k, 0, 1), 14); }; bar(20, 'GERGİ', S.dr, S.dr >= 1 ? '#ffffff' : '#a05cff'); bar(43, 'AVCI', 1 - S.cdR / 4.5, '#5fd0ff'); bar(66, 'YAĞMUR', 1 - S.cdM / 7, '#5fd0ff'); bar(89, 'ADIM', 1 - S.cdB / 1.8, '#a05cff'); bar(112, 'ZIRH', P.hp / P.maxHp, P.hp > P.maxHp * 0.35 ? '#7be08a' : '#ff6a4a'); g.strokeStyle = '#8f6cff'; g.lineWidth = 5; g.beginPath(); g.arc(128, 214, 62, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); g.lineWidth = 2; g.strokeStyle = '#5fd0ff'; g.beginPath(); g.moveTo(70, 192); g.lineTo(128, 192 + 34 * S.dr); g.lineTo(186, 192); g.stroke(); d.txt(Math.round(P.aimD || 0) + ' m', 128, 240, 26, '#fff'); d.done(); }
  function cam(dt) { const P = Player, r = Forms.rig, near = P.cam === 2, z = smoothstep(0.25, 1, S.dr); S.camY = damp(S.camY === undefined || Math.abs(S.camY - pos.y) > 60 ? pos.y : S.camY, pos.y, S.on ? 7 : 14, dt); S.cz = damp(S.cz || 0, z, 6, dt); r.place(dt, pos.x, S.camY + (near ? 14.6 : 13.6), pos.z, lerp(near ? 14 : 25, near ? 11 : 16, S.cz), near ? 4.6 : 4.4, 120); r.fov(dt, 60 - 13 * S.cz + 8 * S.sk + S.jet * 3); }
  function eye(dt) { const c = Gfx.camera, r = Forms.rig, cp = Math.cos(r.pitch); solve(Gfx.time, 0); grp.updateWorldMatrix(true, false); tor.updateWorldMatrix(true, false); _v.set(...EYE).applyMatrix4(tor.matrixWorld); c.position.copy(_v); c.up.set(0, 1, 0); _d.set(-Math.sin(r.yaw) * cp, -Math.sin(r.pitch), -Math.cos(r.yaw) * cp).multiplyScalar(40).add(_v); c.lookAt(_d); cab.quaternion.copy(tor.quaternion).invert().multiply(_q2.setFromEuler(_e.set(-r.pitch * 0.55, Forms.wrap(r.yaw - S.yaw), 0))); r.fov(dt, 72 - 14 * S.dr); }
  /* Hangarda: yayını açıp gökyüzüne gerer, sonra indirir */
  function show(dt, h) { S.sh = (S.sh || 0) + dt; const t = S.sh % 11, P = Player, y = h.yaw - 0.35; P.aimPx = h.x - Math.sin(y) * 200; P.aimPz = h.z - Math.cos(y) * 200; P.aimPy = h.y + 62; S.open = clamp(S.open + (t > 2.5 && t < 8.6 ? dt / 0.5 : -dt / 0.7), 0, 1); S.dr = t > 3.4 && t < 8 ? Math.min(1, S.dr + dt / 1.3) : Math.max(0, S.dr - dt / 0.6); S.tw = S.yaw + 0.55 * smoothstep(0, 1, S.open) * 0.6; S.rl = 1; S.sk = S.run = S.jet = 0; }
  const cdSlot = (k, m) => [k > 0 ? Math.ceil(k) : '✓', 0, 1 - k / m];
  function gauge(k) {
    k.dial(Math.round(Player.speed * 3.6), 'km/sa', clamp(0.1 + S.run * 0.8 + S.dr * 0.2, 0, 1), S.on ? 'Y' : Math.round(pos.y) + 'm'); if (S.dr <= 0) return;
    /* imlecin çevresinde gerginlik halkası */
    const x = (Input.aimX() * 0.5 + 0.5) * k.W, y = (0.5 - Input.aimY() * 0.5) * k.H, n = 20, full = S.dr >= 1, col = full ? (Math.sin(k.time * 30) > 0 ? '#ffffff' : '#c79bff') : '#9a78ff', at = (i, r) => { const a = Math.PI * (0.75 + 1.5 * i / n); return [x + Math.cos(a) * r, y + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { const p = at(i + 0.12, 34), q = at(i + 0.88, 34), on = i < S.dr * n; k.line(p[0], p[1], q[0], q[1], on ? (full ? 6 : 5) : 3, on ? col : 'rgba(8,10,12,.5)'); }
  }
  const O = {
    build, twin, mats: () => [mat], enter, step, cam, eye, pose, show, S, pos, size: 3, camD: 25, cube: 0.6, armor: 0.3, sun: 80, tall: true, spaceFire: false, names: ['OK', 'AVCI', 'YAĞMUR', 'ADIM'], slots: [() => cdSlot(S.cdR, 4.5), () => cdSlot(S.cdM, 7), () => cdSlot(S.cdB, 1.8)], fuelName: 'Işık', boostName: 'Paten', hint: 'Sol tık basılı: yayı ger, bırak: at · R avcı oklar · Sağ tık ok yağmuru · B şimşek adımı · Shift ışık pateni · Boşluk zıpla, havada bir daha, basılı tut süzül',
    inside(on) { cab.visible = on; chest.visible = !on; head.visible = !on; halo.visible = !on; for (const p of pad) p.visible = !on; }, gauge, leave() { Sfx.motor(null); Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Ffb.relax(); Player.hitR2 = 13; S.dr = 0; S.dash = 0; if (ghost) for (const e of ghost) { e.t = 0; e.c.root.visible = false; } }
  };
  Forms.add('archer', O); return O;
})();
