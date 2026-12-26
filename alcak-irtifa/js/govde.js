'use strict';
/* Oyuncunun arabasının öteki gövdeleri ve takılan parçalar: kaslı kupe, ralli, arazi; kanatlar, jantlar, neon boruları.
   Tekerlek yerleri hepsinde aynıdır, sürüş hesabı değişmez. Ölçüler metre, yer y = 0, ön -Z */

const Govde = (() => {
  const { C, mt, surf, seq, lathe, SPEC, W1, curve } = Veh, { beam, bx, ball, tube, fin } = Prim, RX = Math.PI / 2, BLK = [C.black, 0.7, 0.1], GLS = [[0.03, 0.034, 0.04], 0.05, 0.4];

  /* Burun ve kuyruk yüzeyindeki nokta: u -1..1 soldan sağa, v 0..1 alttan üste */
  const nose = (k, u, v) => { const { S, belt, crown, sx, zf } = k, y = lerp(S.low, belt(S.z0 - S.bulge * (1 - u * u)) + crown(S.z0 - S.bulge) * (1 - Math.pow(Math.abs(u), 2.6)), v); return [u * sx(Math.min(y, belt(S.z0)), S.z0), y, zf(u) - 0.05 * Math.sin(v * Math.PI) * (1 - Math.pow(Math.abs(u), 5))]; };
  const tail = (k, u, v) => { const { S, belt, crown, sx, zr } = k, y = lerp(S.low, belt(S.z1) + crown(S.z1) * (1 - Math.pow(Math.abs(u), 2.6)), v); return [u * sx(Math.min(y, belt(S.z1)), S.z1), y, zr(u) + 0.03 * Math.sin(v * Math.PI) * (1 - Math.pow(Math.abs(u), 5))]; };
  const hose = (g, P, r, col, n) => g.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], p[1], p[2]))), n || 20, r, 10), null, col);
  /* Öne bakan yuvarlak far: krom çember, koyu yuva, mercek ve ince ışık halkası */
  function lamp(g, x, y, z, r, ring) {
    mt(g, 0.18, 0.95, () => { g.add(new THREE.CylinderGeometry(r * 1.12, r * 1.16, 0.07, 28, 1, true), mat4(x, y, z + 0.02, RX, 0, 0), ring || C.chrome); g.add(new THREE.RingGeometry(r, r * 1.12, 28), mat4(x, y, z - 0.014, 0, Math.PI, 0), ring || C.chrome); });
    mt(g, 0.06, 0.4, () => g.add(new THREE.CircleGeometry(r * 1.02, 28), mat4(x, y, z - 0.004, 0, Math.PI, 0), [0.05, 0.055, 0.06]));
    mt(g, 0.1, 0, () => { g.add(new THREE.CircleGeometry(r * 0.5, 22), mat4(x, y, z - 0.012, 0, Math.PI, 0), C.head, 16); g.add(new THREE.RingGeometry(r * 0.8, r * 0.93, 28), mat4(x, y, z - 0.011, 0, Math.PI, 0), C.head, 14); });
  }
  /* Dış aynalar: gövde boyalı, camı arabanın canlı ayna görüntüsü ayrıca çizer */
  function mirrors(g, k) {
    const [X, Z] = k.S.mir, h = k.belt(Z), w = k.width(Z) * 0.93; mt(g, 0.4, 0.3, () => { for (const s of [-1, 1]) beam(g, s * w, h + 0.03, Z, s * (X - 0.05), h + 0.14, Z - 0.02, 0.03, C.carbon); });
    mt(g, 0.25, 0.5, () => { for (const s of [-1, 1]) { ball(g, s * X, h + 0.17, Z - 0.096, 0.1, W1, 0, 1.2, 0.74, 0.7, 18, 12); g.prism([[s * X - 0.098, Z - 0.06], [s * X + 0.098, Z - 0.06], [s * X + 0.092, Z - 0.012], [s * X - 0.092, Z - 0.012]], h + 0.117, h + 0.223, W1); } });
    mt(g, 0.03, 1, () => { for (const s of [-1, 1]) bx(g, s * X - 0.084, h + 0.127, Z - 0.0115, s * X + 0.084, h + 0.213, Z - 0.0105, C.chrome); });
  }
  function pipes(g, k, r) { for (const [x, y, z] of k.S.pipes) { mt(g, 0.18, 1, () => { g.add(new THREE.CylinderGeometry(r, r * 0.94, 0.16, 24, 1, true), mat4(x, y, z - 0.06, RX, 0, 0), C.chrome); g.add(new THREE.RingGeometry(r * 0.82, r, 24), mat4(x, y, z + 0.02), C.chrome); }); lathe(g, [[r * 0.82, 0.08], [r * 0.82, 0]], 20, mat4(x, y, z - 0.06, RX, 0, 0), () => [C.gun, 0.55, 0.7]); mt(g, 0.9, 0, () => g.add(new THREE.CircleGeometry(r * 0.82, 20), mat4(x, y, z - 0.05), C.black)); } }
  /* Burundaki ızgara çıtaları */
  function bars(g, k, V, w, n, t, col, y) { mt(g, 0.25, 0.85, () => { for (const v of V) for (let i = -n; i < n; i++) { const a = nose(k, i / n * w, v), b = nose(k, (i + 1) / n * w, v); beam(g, a[0], a[1], a[2] - 0.006, b[0], b[1], b[2] - 0.006, t, col); } }); void y; }

  /* ---------------- KASLI: uzun kaput, yüksek bel, dört göz ---------------- */
  SPEC.kas = { r: 0.35, fa: -1.36, ra: 1.36, low: 0.19, arch: 0.42, z0: -2.28, z1: 2.24, bulge: 0.07, tailB: 0.05,
    belt: [[-2.5, 0.75], [-2.28, 0.79], [-1.9, 0.865], [-1.0, 0.93], [0.2, 0.95], [0.9, 1.0], [1.36, 1.045], [1.9, 1.01], [2.3, 0.97]], width: [[-2.5, 0.86], [-2.28, 0.91], [-1.9, 0.975], [-1.36, 1.01], [-0.6, 0.95], [0.2, 0.935], [0.9, 1.0], [1.36, 1.05], [1.9, 1.01], [2.3, 0.94]],
    crown: [[-2.5, 0], [-2.0, 0.04], [-1.0, 0.075], [1.6, 0.04], [2.3, 0.01]], can: { z0: -0.74, z1: 1.76, h: [[-0.74, 0], [-0.36, 0.235], [0.05, 0.4], [0.45, 0.435], [0.9, 0.375], [1.36, 0.2], [1.76, 0]], w: [[-0.74, 0.7], [-0.1, 0.785], [0.6, 0.775], [1.2, 0.68], [1.76, 0.58]], p: 0.5 },
    win: [-0.46, 0.1, 0.56, 0.98, 0.8], tE: 0.8, seat: [0.13, 0.2], tur: [1.33, 0.62], mir: [1.09, -0.42], pipes: [[-0.62, 0.285, 2.31], [-0.48, 0.285, 2.31], [0.48, 0.285, 2.31], [0.62, 0.285, 2.31]],
    nv: [0, 0.1, 0.2, 0.32, 0.44, 0.52, 0.6, 0.68, 0.76, 0.84, 0.92, 1], tv: [0, 0.1, 0.2, 0.36, 0.46, 0.56, 0.62, 0.66, 0.78, 0.82, 0.9, 1],
    nose: (a, v) => (v < 0.1 ? [C.carbon, 0.4, 0.2] : v > 0.44 && v < 0.84 && a < 0.95 ? BLK : v > 0.1 && v < 0.32 && a < 0.55 ? [C.black, 0.9, 0] : null),
    tail: (a, v) => (v < 0.2 ? [C.carbon, 0.45, 0.2] : v > 0.62 && v < 0.82 && a < 0.95 ? (v > 0.66 && v < 0.78 ? (a < 0.2 ? [[0.5, 0.51, 0.53], 0.15, 0.1, 33] : (a > 0.25 && a < 0.45) || (a > 0.5 && a < 0.7) || a > 0.75 ? [C.tail, 0.16, 0, 24] : [C.black, 0.15, 0.2]) : [C.black, 0.2, 0.2]) : v > 0.36 && v < 0.56 && a < 0.2 ? [C.white, 0.5, 0] : null),
    hood: null,
    detail(k) {
      const { g, S, belt, crown, zr } = k, hy = (z) => belt(z) + crown(z);
      for (const s of [-1, 1]) for (const [u, r] of [[0.6, 0.082], [0.835, 0.09]]) { const p = nose(k, s * u, 0.64); lamp(g, p[0], p[1], p[2] - 0.03, r); }
      bars(g, k, [0.5, 0.57, 0.64, 0.71, 0.78], 0.47, 4, 0.013, C.gun); bars(g, k, [0.16, 0.24], 0.52, 4, 0.012, C.gun);
      mt(g, 0.5, 0, () => { g.prism([[-0.9, -2.32], [-0.6, -2.46], [0.6, -2.46], [0.9, -2.32], [0.94, -1.86], [-0.94, -1.86]], S.low - 0.05, S.low - 0.015, C.carbon); for (let i = -2; i <= 2; i++) fin(g, [[S.low, 1.85], [S.low + 0.1, 2.27], [S.low - 0.05, 2.31], [S.low - 0.05, 1.95]], 0.007, i * 0.17, 0, 0, C.carbon); });
      /* kaput kepçesi */
      mt(g, 0.32, 0.32, () => { g.prism([[-0.27, -1.78], [0.27, -1.78], [0.33, -1.02], [-0.33, -1.02]], hy(-1.78) - 0.06, hy(-1.4) + 0.035, W1); g.prism([[-0.22, -1.74], [0.22, -1.74], [0.26, -1.08], [-0.26, -1.08]], hy(-1.4) + 0.03, hy(-1.4) + 0.062, W1); });
      mt(g, 0.95, 0, () => { bx(g, -0.235, hy(-1.78) - 0.012, -1.79, 0.235, hy(-1.4) + 0.022, -1.775, C.black, 0, true); });
      /* yan egzoz boruları */
      mt(g, 0.16, 1, () => { for (const s of [-1, 1]) { tube(g, s * 0.945, 0.185, 0.02, 0.046, 0.046, 1.62, 18, C.chrome); ball(g, s * 0.945, 0.185, -0.79, 0.046, C.chrome, 0, 1, 1, 1, 14, 8); } }); mt(g, 0.9, 0, () => { for (const s of [-1, 1]) g.add(new THREE.CircleGeometry(0.036, 18), mat4(s * 0.945, 0.185, 0.833), C.black); });
      /* çamurluk solungacı */
      mt(g, 0.6, 0.2, () => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = -0.84 + i * 0.075, y = 0.66; beam(g, s * (k.sx(y, z) - 0.002), y - 0.08, z, s * (k.sx(y + 0.1, z + 0.03) - 0.002), y + 0.08, z + 0.03, 0.02, C.black); } });
      pipes(g, k, 0.056); mirrors(g, k); mt(g, 0.2, 0, () => bx(g, -0.16, hy(1.76) + 0.004, 1.79, 0.16, hy(1.76) + 0.022, 1.815, C.tail, 24, true)); void zr;
    } };

  /* ---------------- RALLİ: kısa, dik, geniş çamurluklu ---------------- */
  SPEC.ralli = { r: 0.35, fa: -1.36, ra: 1.36, low: 0.2, arch: 0.425, z0: -2.12, z1: 1.98, bulge: 0.14, tailB: 0.05,
    belt: [[-2.35, 0.7], [-2.12, 0.755], [-1.7, 0.865], [-1.0, 0.955], [0.6, 1.0], [1.98, 1.02]], width: [[-2.35, 0.8], [-2.12, 0.87], [-1.78, 0.985], [-1.36, 1.03], [-0.86, 0.985], [-0.55, 0.905], [0.5, 0.9], [0.86, 0.985], [1.36, 1.04], [1.75, 0.985], [1.98, 0.9]],
    crown: [[-2.35, 0.01], [-1.6, 0.05], [-1.0, 0.06], [1.98, 0.02]], can: { z0: -1.08, z1: 1.94, h: [[-1.08, 0], [-0.7, 0.28], [-0.24, 0.49], [0.35, 0.535], [1.15, 0.5], [1.6, 0.35], [1.94, 0]], w: [[-1.08, 0.72], [-0.2, 0.795], [1.2, 0.77], [1.94, 0.71]], p: 0.44 },
    win: [-0.78, -0.12, 0.5, 1.28, 1.2], tE: 0.74, seat: [0.15, 0.02], tur: [1.44, 0.55], mir: [1.06, -0.66], pipes: [[-0.075, 0.3, 2.06], [0.075, 0.3, 2.06]],
    nv: [0, 0.1, 0.18, 0.3, 0.42, 0.52, 0.6, 0.66, 0.72, 0.78, 0.86, 0.93, 1], tv: [0, 0.1, 0.2, 0.34, 0.42, 0.56, 0.6, 0.66, 0.74, 0.82, 0.88, 1],
    nose: (a, v) => (v < 0.1 ? [C.carbon, 0.4, 0.2] : v < 0.52 && a < 0.6 ? [C.black, 0.9, 0] : v > 0.18 && v < 0.42 && a > 0.7 && a < 0.9 ? [C.black, 0.9, 0] : v > 0.66 && v < 0.86 && a > 0.55 && a < 0.95 ? (v > 0.78 || a > 0.9 ? [C.head, 0.1, 0, 15] : a > 0.65 && a < 0.8 ? [[0.5, 0.53, 0.56], 0.06, 0.6, 17] : GLS) : v > 0.66 && v < 0.78 && a < 0.5 ? BLK : null),
    tail: (a, v) => (v < 0.34 ? (a < 0.7 ? [C.carbon, 0.6, 0.1] : v < 0.1 ? [C.carbon, 0.5, 0.1] : null) : v > 0.6 && v < 0.88 && a > 0.55 && a < 0.95 ? (v < 0.66 || v > 0.82 ? [C.black, 0.15, 0.2] : v > 0.74 ? [C.tail, 0.16, 0, 24] : a > 0.8 ? [[0.62, 0.2, 0.02], 0.15, 0, 44] : [[0.5, 0.51, 0.53], 0.15, 0.1, 33]) : v > 0.42 && v < 0.56 && a < 0.25 ? [C.white, 0.5, 0] : null),
    side: (z, v) => (v < 0.09 ? [C.carbon, 0.5, 0.1] : null),
    detail(k) {
      const { g, S, belt, crown, top } = k, h0 = belt(-2.12) + crown(-2.12);
      bars(g, k, [0.17, 0.25, 0.33, 0.41, 0.48], 0.57, 4, 0.012, C.gun);
      /* kaput üstünde dörtlü sis farı kutusu */
      mt(g, 0.5, 0.1, () => { bx(g, -0.47, h0 - 0.06, -2.16, 0.47, h0 + 0.06, -1.98, C.plastic, 0, true); g.prism([[-0.47, -2.14], [0.47, -2.14], [0.42, -1.84], [-0.42, -1.84]], h0 + 0.02, h0 + 0.075, C.plastic); });
      for (const x of [-0.35, -0.118, 0.118, 0.35]) lamp(g, x, h0 + 0.105, -2.19, 0.09, C.gun);
      mt(g, 0.5, 0, () => { g.prism([[-0.86, -2.2], [-0.55, -2.4], [0.55, -2.4], [0.86, -2.2], [0.92, -1.84], [-0.92, -1.84]], S.low - 0.05, S.low - 0.015, C.carbon); for (let i = -3; i <= 3; i++) fin(g, [[S.low + 0.02, 1.62], [S.low + 0.16, 2.03], [S.low - 0.03, 2.08], [S.low - 0.05, 1.75]], 0.006, i * 0.17, 0, 0, C.carbon); });
      /* tavan kepçesi, çamurluklar, çekme halkaları, anten */
      const y = top(0.1); mt(g, 0.32, 0.32, () => g.prism([[-0.17, -0.1], [0.17, -0.1], [0.13, 0.42], [-0.13, 0.42]], y - 0.05, y + 0.075, W1)); mt(g, 0.95, 0, () => bx(g, -0.145, y + 0.006, -0.108, 0.145, y + 0.06, -0.098, C.black, 0, true));
      mt(g, 0.85, 0, () => { for (const s of [-1, 1]) for (const a of [S.fa, S.ra]) bx(g, s * 0.7, 0.07, a + S.arch - 0.01, s * 0.975, 0.4, a + S.arch + 0.006, C.red, 0, true); });
      mt(g, 0.5, 0, () => { const p = nose(k, 0.62, 0.3); g.add(new THREE.TorusGeometry(0.036, 0.011, 8, 18), mat4(p[0], p[1], p[2] - 0.035, 0, RX, 0), C.red); g.add(new THREE.TorusGeometry(0.036, 0.011, 8, 18), mat4(-0.62, 0.42, k.zr(-0.7) + 0.045, 0, RX, 0), C.red); });
      mt(g, 0.5, 0.2, () => beam(g, 0, top(1.0) - 0.01, 1.0, 0, top(1.0) + 0.34, 1.12, 0.011, C.black)); pipes(g, k, 0.058); mirrors(g, k);
    } };

  /* ---------------- ARAZİ: yüksek, köşeli, donanımlı ---------------- */
  SPEC.arazi = { r: 0.43, tw: 0.3, fa: -1.36, ra: 1.36, low: 0.44, arch: 0.52, z0: -2.14, z1: 2.08, bulge: 0.06, tailB: 0.03,
    belt: [[-2.4, 1.02], [-2.14, 1.05], [-1.7, 1.12], [-1.0, 1.17], [0.6, 1.19], [2.08, 1.21]], width: [[-2.4, 0.86], [-2.14, 0.91], [-1.8, 0.965], [0, 0.955], [1.8, 0.965], [2.08, 0.91]],
    crown: [[-2.4, 0.01], [-1.7, 0.035], [-1.0, 0.045], [2.08, 0.01]], can: { z0: -0.92, z1: 2.04, h: [[-0.92, 0], [-0.7, 0.3], [-0.4, 0.565], [0.2, 0.615], [1.55, 0.6], [1.88, 0.47], [2.04, 0]], w: [[-0.92, 0.79], [-0.3, 0.855], [1.6, 0.845], [2.04, 0.81]], p: 0.3 },
    win: [-0.72, -0.34, 0.5, 1.56, 1.52], tE: 0.62, sill: 0.008, seat: [0.45, 0.08], tur: [1.73, 0.62], mir: [1.12, -0.56], pipes: [[0.66, 0.47, 2.2]],
    nv: [0, 0.12, 0.24, 0.36, 0.5, 0.58, 0.68, 0.78, 0.88, 1], tv: [0, 0.12, 0.2, 0.32, 0.44, 0.52, 0.66, 0.8, 0.9, 1],
    nose: (a, v) => (v < 0.24 ? [C.plastic, 0.6, 0.1] : v > 0.5 && v < 0.88 && a < 0.55 ? [C.black, 0.85, 0] : v > 0.5 && v < 0.88 && a > 0.6 && a < 0.95 ? (a > 0.9 || v > 0.78 ? [C.head, 0.1, 0, 15] : v < 0.58 ? [C.amber, 0.2, 0, 44] : a > 0.65 && a < 0.85 ? [[0.5, 0.53, 0.56], 0.06, 0.6, 17] : GLS) : null),
    tail: (a, v) => (v < 0.2 ? [C.plastic, 0.6, 0.1] : a > 0.8 && a < 0.95 && v > 0.44 && v < 0.9 ? (v > 0.8 ? [[0.24, 0.008, 0.006], 0.07, 0.1, 22] : v > 0.66 ? [C.tail, 0.16, 0, 24] : v > 0.52 ? [[0.62, 0.2, 0.02], 0.15, 0, 44] : [[0.5, 0.51, 0.53], 0.15, 0.1, 33]) : null),
    side: (z, v) => (v < 0.13 ? [C.plastic, 0.6, 0.1] : null),
    detail(k) {
      const { g, S, belt, crown, sx, top } = k, G = C.gun, D = C.dark;
      bars(g, k, [0.56, 0.66, 0.76, 0.84], 0.52, 3, 0.022, G);
      /* çelik tamponlar, vinç, koruma barı, projektörler */
      mt(g, 0.5, 0.6, () => {
        g.prism([[-1.0, -2.24], [-0.62, -2.44], [0.62, -2.44], [1.0, -2.24], [1.0, -2.08], [-1.0, -2.08]], 0.52, 0.73, D); g.prism([[-1.0, 2.04], [1.0, 2.04], [0.98, 2.24], [-0.98, 2.24]], 0.52, 0.68, D);
        g.add(new THREE.CylinderGeometry(0.052, 0.052, 0.38, 18), mat4(0, 0.78, -2.33, 0, 0, RX), C.steel); for (const s of [-1, 1]) bx(g, s * 0.2, 0.73, -2.4, s * 0.25, 0.85, -2.26, D, 0, true);
        hose(g, [[-0.5, 0.7, -2.43], [-0.46, 0.92, -2.42], [-0.34, 1.07, -2.36], [0, 1.09, -2.36], [0.34, 1.07, -2.36], [0.46, 0.92, -2.42], [0.5, 0.7, -2.43]], 0.029, G, 40);
        for (const s of [-1, 1]) { hose(g, [[s * 0.985, 0.42, -0.86], [s * 1.035, 0.39, -0.7], [s * 1.035, 0.39, 0.7], [s * 0.985, 0.42, 0.86]], 0.036, G, 30); for (const z of [-0.5, 0, 0.5]) beam(g, s * 0.86, 0.47, z, s * 1.03, 0.4, z, 0.035, G); }
      });
      mt(g, 0.4, 0.5, () => { for (const s of [-1, 1]) { g.add(new THREE.TorusGeometry(0.045, 0.014, 8, 18), mat4(s * 0.42, 0.6, -2.47, 0, RX, 0), C.red); g.add(new THREE.TorusGeometry(0.045, 0.014, 8, 18), mat4(s * 0.6, 0.6, 2.27, 0, RX, 0), C.red); } });
      for (const x of [-0.17, 0.17]) lamp(g, x, 1.0, -2.42, 0.082, G);
      /* çamurluk genişletme: yayın çevresinde koyu plastik bant */
      for (const s of [-1, 1]) for (const a of [S.fa, S.ra]) surf(g, seq(0.015, 0.985, 18), [0, 1, 1.3, 2], (u, v) => { const q = u * Math.PI, R = S.arch + (v < 1 ? 0 : v < 1.3 ? (v - 1) / 0.3 * 0.05 : 0.05 + (v - 1.3) / 0.7 * 0.045), y = S.r + Math.sin(q) * R, z = a - Math.cos(q) * R, x = sx(Math.min(y, belt(z)), clamp(z, S.z0, S.z1)); return [s * (x + (v < 1 ? v * 0.085 : v < 1.3 ? 0.085 : 0.085 * (1 - (v - 1.3) / 0.7) - 0.004)), y, z]; }, () => [C.plastic, 0.62, 0.08], s > 0);
      /* tavan taşıyıcı, ışık çubuğu, sandık ve bidon */
      const y = top(0.6) + 0.085; mt(g, 0.45, 0.6, () => { for (const s of [-1, 1]) { beam(g, s * 0.66, y, -0.18, s * 0.66, y, 1.62, 0.028, G); beam(g, s * 0.66, y + 0.09, -0.12, s * 0.66, y + 0.09, 1.6, 0.02, G); for (const z of [-0.12, 0.46, 1.04, 1.6]) { beam(g, s * 0.66, y - 0.1, z, s * 0.66, y + 0.09, z, 0.022, G); } } for (let i = 0; i < 9; i++) { const z = -0.18 + i * 0.225; beam(g, -0.66, y, z, 0.66, y, z, 0.02, G); } beam(g, -0.66, y + 0.09, 1.6, 0.66, y + 0.09, 1.6, 0.02, G); });
      mt(g, 0.4, 0.3, () => bx(g, -0.56, y + 0.012, -0.27, 0.56, y + 0.085, -0.19, C.black, 0, true)); mt(g, 0.1, 0, () => { for (let i = 0; i < 10; i++) bx(g, -0.54 + i * 0.109, y + 0.024, -0.276, -0.54 + i * 0.109 + 0.092, y + 0.073, -0.27, C.head, 17, true); });
      mt(g, 0.6, 0.1, () => { g.add(Slab.geo([0.62, 0.2, 0.66], 0.03, {}), mat4(-0.24, y + 0.125, 1.16), C.plastic); g.add(Slab.geo([0.15, 0.26, 0.38], 0.03, {}), mat4(0.42, y + 0.155, 1.28), C.red); g.add(Slab.geo([0.15, 0.26, 0.38], 0.03, {}), mat4(0.24, y + 0.155, 1.28), C.olive); bx(g, -0.5, y + 0.12, 0.98, 0.02, y + 0.135, 1.0, C.black, 0, true); });
      /* yedek teker */
      const zt = k.zr(0) + 0.17; lathe(g, [[0.2, -0.13], [0.33, -0.14], [0.38, -0.1], [0.385, 0], [0.38, 0.1], [0.33, 0.14], [0.24, 0.13]], 36, mat4(0, 0.98, zt, RX, 0, 0), (i, u) => (i > 0 && i < 5 && Math.floor(u * 72) % 3 === 0 ? [C.black, 1, 0] : [C.rubber, 0.92, 0])); lathe(g, [[0.245, 0.12], [0.2, 0.1], [0.08, 0.13], [0.001, 0.135]], 30, mat4(0, 0.98, zt, RX, 0, 0), () => [W1, 0.35, 0.3]); mt(g, 0.5, 0.5, () => bx(g, -0.07, 0.8, zt - 0.17, 0.07, 1.16, zt - 0.05, D, 0, true));
      /* şnorkel */
      mt(g, 0.6, 0.1, () => { hose(g, [[0.9, 1.05, -1.3], [0.965, 1.13, -1.12], [0.95, 1.24, -0.86], [0.9, 1.52, -0.6], [0.865, 1.8, -0.45]], 0.04, C.plastic, 26); g.add(Slab.geo([0.12, 0.13, 0.17], 0.03, {}), mat4(0.865, 1.86, -0.47), C.plastic); }); mt(g, 0.9, 0, () => bx(g, 0.82, 1.81, -0.562, 0.91, 1.91, -0.556, C.black, 0, true));
      mt(g, 0.5, 0, () => bx(g, -0.78, 0.76, k.zr(-0.7) + 0.012, -0.42, 0.86, k.zr(-0.7) + 0.022, C.white, 0, true)); pipes(g, k, 0.045); mirrors(g, k); void crown;
    } };

  /* Oyuncunun ilk arabasının ek bilgileri */
  Object.assign(SPEC.hero, { seat: [0, 0], tur: [1.24, 0.55], mir: [1.08, -0.62], pipes: Veh.PIPES });

  /* ---------------- hazır geometriler ---------------- */
  const HULL = new Map(), PART = new Map(), memo = (k, f) => { let g = PART.get(k); if (!g) PART.set(k, g = f()); return g; };
  function hull(name) {
    let h = HULL.get(name); if (h) return h; const b = Veh.car(name, true, true), S = b.S, belt = curve(S.belt); let hw = 0, y1 = 0; for (let z = S.z0; z <= S.z1; z += 0.1) hw = Math.max(hw, curve(S.width)(z)); for (let z = S.can.z0; z <= S.can.z1; z += 0.05) y1 = Math.max(y1, belt(z) + 0.02 + curve(S.can.h)(z));
    HULL.set(name, h = { name, S, body: b.body.build(false), glass: b.glass.build(false), inn: b.inn.build(false), belt, B: { z0: S.z0 - S.bulge - 0.05, z1: S.z1 + S.tailB + 0.04, y0: S.low - 0.02, y1: y1 + 0.02, hw: hw + 0.01, hood: S.can.z0 + 0.05, roof: S.can.z0 + 1.35, trunk: S.can.z1, belt: belt(0), door: -0.02, wh: S.r, yf: belt(S.z0) + curve(S.crown)(S.z0), yr: belt(S.z1) + curve(S.crown)(S.z1) } }); return h;
  }

  /* Kanatlar. 1 fabrika, 2 yüksek GT, 3 ördek kuyruğu, 4 çift kat */
  function blade(g, y, z, W, ch, col) { const F = (t) => { const a = t * TAU, c = Math.cos(a), th = 0.068 * ch * Math.sin(a) * (1.15 - 0.85 * (0.5 - c * 0.5)); return [y + th + 0.145 * ch * Math.pow(0.5 - c * 0.5, 2), z + (0.5 - c * 0.5) * ch]; }; surf(g, seq(-1, 1, 12), seq(0, 1, 16), (k, t) => { const p = F(t); return [k * W, p[0] - 0.02 * k * k, p[1]]; }, () => [col || C.carbon, 0.22, 0.35], true); }
  function wing(name, kind) {
    return memo('w' + name + kind, () => {
      const { S, belt } = hull(name), crown = curve(S.crown), ch = curve(S.can.h), hatch = name === 'ralli' || name === 'arazi', g = new GeoBuilder(true), zb = hatch ? (name === 'ralli' ? 1.42 : 1.72) : S.z1 - 0.22, yb = hatch ? belt(zb) + 0.015 + ch(zb) : belt(zb) + crown(zb), plate = (P, x, c) => { for (const s of [-1, 1]) mt(g, 0.3, 0.3, () => fin(g, P, 0.007, s * x, 0, 0, c)); };
      if (kind === 1) {
        if (name === 'hero') { mt(g, 0.5, 0, () => { for (const s of [-1, 1]) g.prism([[0.93, 2.0], [0.93, 2.12], [1.165, 2.19], [1.165, 2.1]], -0.012, 0.012, C.carbon, mat4(s * 0.56, 0, 0, 0, 0, RX)); }); blade(g, 1.175, 1.99, 0.88, 0.31); plate([[1.085, 2.0], [1.075, 2.24], [1.13, 2.335], [1.235, 2.335], [1.235, 2.1], [1.18, 1.965]], 0.88, C.carbon); }
        else if (name === 'kas') { blade(g, yb + 0.045, S.z1 - 0.2, 0.9, 0.2, C.black); mt(g, 0.4, 0.2, () => { for (const x of [-0.62, 0, 0.62]) bx(g, x - 0.03, yb - 0.03, S.z1 - 0.14, x + 0.03, yb + 0.05, S.z1 - 0.06, C.black, 0, true); }); }
        else if (name === 'ralli') { blade(g, yb + 0.13, zb + 0.06, 0.8, 0.36); plate([[yb - 0.02, zb - 0.1], [yb - 0.03, zb + 0.22], [yb + 0.12, zb + 0.46], [yb + 0.24, zb + 0.46], [yb + 0.24, zb + 0.1], [yb + 0.1, zb]], 0.8, W1); }
        else blade(g, yb + 0.02, zb + 0.06, 0.78, 0.26, C.plastic);
      } else if (kind === 2) {
        const y = yb + 0.4, z = zb - 0.06; blade(g, y, z, 0.95, 0.37); plate([[y - 0.1, z + 0.02], [y - 0.12, z + 0.36], [y + 0.02, z + 0.45], [y + 0.12, z + 0.45], [y + 0.12, z + 0.08], [y + 0.02, z - 0.04]], 0.95, W1);
        mt(g, 0.4, 0.3, () => { for (const s of [-1, 1]) fin(g, [[yb - 0.05, zb - 0.02], [yb - 0.05, zb + 0.16], [y - 0.02, z + 0.3], [y + 0.035, z + 0.3], [y + 0.035, z + 0.12]], 0.009, s * 0.42, 0, 0, C.carbon); });
      } else if (kind === 3) {
        const w = hatch ? 0.74 : k3(S, S.z1 - 0.1) * 0.9, z0 = hatch ? zb - 0.12 : S.z1 - 0.42, z1 = hatch ? zb + 0.34 : S.z1 + 0.05, yA = hatch ? belt(z0) + 0.01 + ch(z0) : belt(z0) + crown(z0) - 0.004, yB = (hatch ? yA : belt(S.z1)) + (hatch ? 0.035 : 0.115);
        surf(g, seq(-1, 1, 18), seq(0, 1, 8), (k, t) => { const e = Math.pow(Math.abs(k), 4); return [k * w, lerp(yA, yB, t * t * (hatch ? 1 : 0.86) + t * (hatch ? 0 : 0.14)) - 0.03 * e, lerp(z0, z1, t) - 0.05 * e]; }, () => [W1, 0.32, 0.32], false);
        surf(g, seq(-1, 1, 18), [0, 1], (k, t) => { const e = Math.pow(Math.abs(k), 4); return [k * w, lerp(yB, yB - (hatch ? 0.06 : 0.14), t) - 0.03 * e, lerp(z1, z1 - 0.06, t) - 0.05 * e]; }, () => [C.carbon, 0.4, 0.2], false);
      } else {
        const y = yb + 0.24, z = zb - 0.02; blade(g, y, z, 0.88, 0.3); blade(g, y + 0.21, z + 0.1, 0.88, 0.24); plate([[y - 0.12, z - 0.02], [y - 0.14, z + 0.34], [y + 0.02, z + 0.44], [y + 0.32, z + 0.44], [y + 0.32, z + 0.12]], 0.885, W1); mt(g, 0.4, 0.3, () => { for (const s of [-1, 1]) fin(g, [[yb - 0.05, zb], [yb - 0.05, zb + 0.14], [y + 0.02, z + 0.24], [y + 0.02, z + 0.08]], 0.01, s * 0.36, 0, 0, C.carbon); });
      }
      return g.build(false);
    });
  }
  const k3 = (S, z) => curve(S.width)(z);

  /* Jant: biçim, renk ve arabanın lastiği. Işıklı jant neon rengiyle yanar (parlaklık kodu 70+) */
  const RIM = [C.alu, lin('#15171a'), C.gold, lin('#eceeee'), lin('#b3151c'), lin('#7c4a26'), lin('#1746b8'), lin('#dfe9f2')];
  function rim(name, style, col) { const S = SPEC[name], r = S.r, w = S.tw || 0.26; return memo('r' + r + '|' + style + '|' + col, () => Veh.wheel(r, w, { style, rimC: RIM[col], capC: col === 2 ? C.black : C.gold, hot: 51, glow: col === 7 ? 71.1 : 0, rim: name === 'arazi' ? 0.62 : 0.72 })); }
  /* Gövde altındaki neon boruları */
  function tubes(name) { return memo('t' + name, () => { const S = SPEC[name], g = new GeoBuilder(true), w = curve(S.width)(0) * 0.88, y = S.low - 0.05, W = [0.9, 0.9, 0.9]; mt(g, 0.3, 0, () => { for (const s of [-1, 1]) tube(g, s * w, y, 0, 0.014, 0.014, 1.66, 8, W, 74); for (const z of [S.z0 + 0.16, S.z1 - 0.2]) g.add(new THREE.CylinderGeometry(0.014, 0.014, 1.2, 8), mat4(0, y + 0.01, z, 0, 0, RX), W, 74); }); return g.build(false); }); }

  return { hull, wing, rim, tubes, RIM };
})();
