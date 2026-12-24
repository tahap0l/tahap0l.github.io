'use strict';
/* Yarış yolunun çevresi: takı, tribünler, pit binası, bayraklar, viraj levhaları, kaya galerisi, kayalar ve yol kenarı otları */

const Trackside = (() => {
  let first = true, statics = null, mats = null, items = null, flagU = null; const K0 = lin('#16181a'), WH = lin('#dcdedd'), YL = lin('#e2ae14'), RD = lin('#b5281a'), CN = lin('#a9a59b'), DK = lin('#2a2e33');
  const T = () => Terrain, W = Terrain.W, RAIL = Terrain.RAIL;
  /* i: yol örneği, d: yanal uzaklık (sağ +), y: yol yüzeyinden yükseklik */
  function P(i, d, y) { const p = T().main, q = ((i % p.n) + p.n) % p.n; return [p.x[q] - p.tz[q] * d, p.y[q] - clamp(d, -W - 1, W + 1) * Math.tan(p.b[q]) + (y || 0), p.z[q] + p.tx[q] * d]; }
  const yawAt = (i) => { const p = T().main, q = ((i % p.n) + p.n) % p.n; return Math.atan2(-p.tx[q], -p.tz[q]); };
  /* A→B→C→D dışarıdan bakınca saat yönünün tersi */
  function face(b, A, B, C, D, c, lay) { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; b.quad(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2], D[0], D[1], D[2], nx, ny, nz, 0, 0, 1, 1, c[0], c[1], c[2], lay); }
  /* yerel kurucuyu döndürüp büyük kurucuya katar */
  const _v = new THREE.Vector3(), _n3 = new THREE.Matrix3();
  function merge(dst, src, M) { const o = dst.n; _n3.getNormalMatrix(M); for (let i = 0; i < src.n; i++) { _v.set(src.pos[i * 3], src.pos[i * 3 + 1], src.pos[i * 3 + 2]).applyMatrix4(M); dst.pos.push(_v.x, _v.y, _v.z); _v.set(src.nor[i * 3], src.nor[i * 3 + 1], src.nor[i * 3 + 2]).applyMatrix3(_n3).normalize(); dst.nor.push(_v.x, _v.y, _v.z); dst.uv.push(src.uv[i * 2], src.uv[i * 2 + 1]); dst.col.push(src.col[i * 3], src.col[i * 3 + 1], src.col[i * 3 + 2]); if (dst.glow) dst.glow.push(src.glow ? src.glow[i] : 0); } for (const k of src.idx) dst.idx.push(k + o); dst.n += src.n; }

  /* ---------------- levha dokuları ---------------- */
  function board(lines, w, h, bg, fg, o) {
    const c = makeCanvas(1024, Math.round(1024 * h / w)), g = c.getContext('2d'), H = c.height; g.fillStyle = bg; g.fillRect(0, 0, 1024, H); if (!o || !o.bare) { g.strokeStyle = fg; g.lineWidth = 10; g.strokeRect(16, 16, 992, H - 32); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((t, i) => { let k = H / lines.length * 0.62; const f = () => { g.font = '900 ' + Math.round(k) + 'px "Big Shoulders Stencil", sans-serif'; }; f(); while (g.measureText(t).width > 920 && k > 10) { k *= 0.94; f(); } g.fillText(t, 512, H * (i + 0.54) / lines.length); });
    return canvasTexture(c, true, false, 8);
  }
  const lit = (map, o) => Gfx.std(Object.assign({ map, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }, o || {}), { env: true });
  function sign(lines, w, h, bg, fg) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit(board(lines, w, h, bg, fg))); }
  function put(m, x, y, z, yaw) { m.position.set(x, y, z); m.rotation.y = yaw; statics.add(m); return m; }

  function materials() {
    mats = {}; { const c = makeCanvas(256, 256), g = c.getContext('2d'); g.fillStyle = '#0d0e10'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffc914'; for (const o of [18, 128]) { g.beginPath(); g.moveTo(o, 22); g.lineTo(o + 44, 22); g.lineTo(o + 104, 128); g.lineTo(o + 44, 234); g.lineTo(o, 234); g.lineTo(o + 60, 128); g.closePath(); g.fill(); } mats.chev = lit(canvasTexture(c, true, false, 8), { vertexColors: true }); }
    mats.dist = ['150', '100', '50'].map(t => lit(board([t], 1, 1, '#f1efe8', '#16181a'), { vertexColors: true }));
    /* seyirciler */
    { const c = makeCanvas(1024, 512), g = c.getContext('2d'), r = new RNG(9); g.fillStyle = '#23272c'; g.fillRect(0, 0, 1024, 512); const S = ['#c8412c', '#e2ae14', '#2f6db0', '#e9e6dd', '#3d8b57', '#8c5aa8', '#e07b2e', '#f0f2f3', '#1c1e22', '#4a5a6a'], F = ['#d9a87f', '#b98056', '#8a5a3a', '#e6c0a0', '#6b452c']; for (let y = 0; y < 8; y++) for (let x = 0; x < 56; x++) { const X = x * 18.2 + 4 + r.range(-3, 3), Y = y * 64 + 10 + r.range(-4, 4); g.fillStyle = '#5a6068'; g.fillRect(x * 18.2 + 1, y * 64 + 40, 16, 22); if (r.next() < 0.16) continue; const s = r.pick(S); g.fillStyle = s; g.beginPath(); g.moveTo(X, Y + 52); g.lineTo(X + 1, Y + 22); g.quadraticCurveTo(X + 7, Y + 15, X + 13, Y + 22); g.lineTo(X + 14, Y + 52); g.closePath(); g.fill(); if (r.next() < 0.3) { g.fillRect(X - 2, Y - 4, 3, 28); g.fillRect(X + 13, Y - 4, 3, 28); } g.fillStyle = r.pick(F); g.beginPath(); g.arc(X + 7, Y + 11, 5.4, 0, TAU); g.fill(); g.fillStyle = r.pick(['#1d1712', '#3a2a1c', '#c8412c', '#e2ae14', '#d8d2c4']); g.beginPath(); g.arc(X + 7, Y + 8.6, 5.6, Math.PI, TAU); g.fill(); } mats.crowd = Gfx.std({ map: canvasTexture(c, true, true, 8), roughness: 0.9, metalness: 0 }, { env: true }); }
    /* boyalı metal/beton: köşe rengi + ışıma */
    mats.paint = Gfx.std({ vertexColors: true, roughness: 0.55, metalness: 0.12 }, { env: true });
    mats.lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.3, 1.8), toneMapped: false });
    /* bayrak kumaşı */
    flagU = { value: 0 }; mats.flag = Gfx.std({ vertexColors: true, roughness: 0.8, metalness: 0, side: THREE.DoubleSide }, { env: true, key: 'bayrak', hook(sh) { sh.uniforms.uFl = flagU; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uFl;').replace('#include <begin_vertex>', `vec3 transformed = position; { float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17, k = clamp(position.x / 2.6, 0.0, 1.0); transformed.z += sin(position.x * 2.3 - uFl * 7.0 + ph) * 0.30 * k; transformed.y += sin(position.x * 1.7 - uFl * 5.2 + ph) * 0.10 * k - 0.16 * k * k; transformed.x *= 0.93 + 0.05 * sin(uFl * 3.0 + ph); }`); } });
    /* ot kümesi */
    { const c = makeCanvas(512, 256), g = c.getContext('2d'), r = new RNG(77); g.clearRect(0, 0, 512, 256); for (let v = 0; v < 2; v++) for (let i = 0; i < 120; i++) { const x = v * 256 + 128 + r.range(-104, 104) * Math.sqrt(r.next()), h = r.range(70, 236) * (1 - Math.abs(x - v * 256 - 128) / 190), l = r.range(-34, 34), w = r.range(2.2, 5), t = r.next(), q = r.next(); g.fillStyle = q < 0.12 ? `rgb(${140 + t * 40},${132 + t * 34},${78 + t * 26})` : `rgb(${78 + t * 52},${112 + t * 50},${40 + t * 26})`; g.beginPath(); g.moveTo(x - w, 256); g.quadraticCurveTo(x - w * 0.4 + l * 0.3, 256 - h * 0.6, x + l, 256 - h); g.quadraticCurveTo(x + w * 0.8 + l * 0.3, 256 - h * 0.6, x + w, 256); g.fill(); } const t = canvasTexture(c, true, false, 4); mats.grass = Mats.leafMat(); mats.grass.map = t; mats.grass.alphaTest = 0.4; }
  }

  /* ---------------- kurulum ---------------- */
  function build(K) {
    const p = T().main; if (first) { first = false; statics = new THREE.Group(); materials(); fixed(); plan(); statics.traverse(o => { o.userData.keep = true; }); statics.updateMatrixWorld(true); } K.group.add(statics);
    const pb = K.gb('pist0', 'props'), wb = K.gb('pist0', 'w'), L = K.L; void p; arch(K, pb); stands(K, pb); pits(K, pb, wb, L); gallery(K, L); stones(K, L);
    for (let i = -56; i <= 56; i += 14) { const a = P(i, W + 3.4, 0); K.lamps.push({ x: a[0], z: a[2], y: T().ground(a[0], a[2]), yaw: yawAt(i) + Math.PI / 2 }); }
    /* serpme alanları her sektörde yeniden kurulur; öğe listeleri aynı kalır */
    const S = (it, geo, mat, far, h) => { if (it.length) new Scatter.Field(it, (f, i, o) => f.setMatrixAt(i, mat4(o.x, o.y, o.z, 0, o.yaw, 0, o.s || 1, o.s || 1, o.s || 1)), { cell: 80, r: 3, h: h || 3 }).view(geo, mat, 0, far); };
    S(items.chevR, items.gR, mats.chev, 620); S(items.chevL, items.gL, mats.chev, 620); items.dist.forEach((l, i) => S(l, items.gD, mats.dist[i], 700)); S(items.tyres, items.gT, mats.paint, 420);
    { const g = items.gG; const f = new Scatter.Field(items.grass, (q, i, o) => { q.setMatrixAt(i, mat4(o.x, o.y, o.z, 0, o.yaw, 0, o.s, o.s * o.h, o.s)); q.setColorAt(i, _c.setRGB(o.c[0], o.c[1], o.c[2])); }, { cell: 40, r: 1, h: 1 }); f.view(g, mats.grass, 0, 105); }
  }
  const _c = new THREE.Color();

  function arch(K, pb) {
    const a = P(0, -W - 2.6), b = P(0, W + 2.6), B = K.beam; for (const q of [a, b]) { for (const o of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) B(pb, q[0] + o[0], q[1] - 0.6, q[2] + o[1], q[0] + o[0], q[1] + 7.6, q[2] + o[1], 0.16, K0); for (let y = 0; y < 7; y++) { B(pb, q[0] - 0.5, q[1] + y, q[2] - 0.5, q[0] + 0.5, q[1] + y + 1, q[2] + 0.5, 0.07, K0); B(pb, q[0] + 0.5, q[1] + y, q[2] - 0.5, q[0] - 0.5, q[1] + y + 1, q[2] + 0.5, 0.07, K0); } K.addCollider(null, q[0] - 0.6, q[1] - 1, q[2] - 0.6, q[0] + 0.6, q[1] + 8, q[2] + 0.6); }
    for (const y of [5.6, 7.5]) for (const o of [-0.5, 0.5]) B(pb, a[0], a[1] + y, a[2] + o, b[0], b[1] + y, b[2] + o, 0.16, K0);
    K.addCollider(null, Math.min(a[0], b[0]), a[1] + 5.5, Math.min(a[2], b[2]) - 0.6, Math.max(a[0], b[0]), a[1] + 7.7, Math.max(a[2], b[2]) + 0.6);
  }

  const STAND = [-34, -21, 8, 21], SD = -W - 7;
  function stands(K, pb) {
    for (const o of STAND) { const q = P(o, SD), yaw = yawAt(o) + Math.PI / 2, M = mat4(q[0], q[1] - 0.2, q[2], 0, yaw, 0), g = new GeoBuilder(true); for (let k = 0; k < 8; k++) g.box(-24, 0, -k * 1.1 - 1.1, 24, 0.9 + k * 0.62, -k * 1.1, CN); for (const x of [-24, -12, 0, 12, 24]) { g.box(x - 0.18, 0, -9.3, x + 0.18, 9.6, -8.95, K0); g.box(x - 0.1, 9.2, -9.3, x + 0.1, 9.42, 0.6, K0); } g.box(-25, 9.4, -9.6, 25, 9.62, 0.8, WH, 0, true); g.box(-25, 9.62, 0.55, 25, 10.7, 0.8, K0, 0, true); g.box(-24.2, 0.9, -0.12, 24.2, 1.75, -0.04, RD, 0, true); for (let x = -22; x <= 22; x += 5.5) g.box(x - 0.5, 9.3, -3.6, x + 0.5, 9.38, -3.3, WH, 6, true); merge(pb, g, M);
      const e = [[-25, 0.8], [25, 0.8], [25, -9.6], [-25, -9.6]].map(a => _v.set(a[0], 0, a[1]).applyMatrix4(M).toArray()), xs = e.map(a => a[0]), zs = e.map(a => a[2]); K.addCollider(null, Math.min(...xs), q[1] - 1, Math.min(...zs), Math.max(...xs), q[1] + 10, Math.max(...zs)); }
  }
  const PITS = [-15, -9, -3, 3, 9], PD = W + 10;
  function pits(K, pb, wb, L) {
    PITS.forEach((o, n) => {
      const q = P(o, PD), yaw = yawAt(o) - Math.PI / 2, M = mat4(q[0], q[1] - 0.05, q[2], 0, yaw, 0), g = new GeoBuilder(true), A = lin('#c9ccca'), B = DK, FL = lin('#77797a'), CO = [lin('#c8412c'), lin('#2f6db0'), lin('#e2ae14'), lin('#3d8b57'), lin('#8c5aa8')][n];
      /* zemin kat: iki garaj; içi aydınlık */
      g.box(-12, -0.4, -12, 12, 0.06, 7.5, FL); for (const x of [-12, 0, 11.7]) g.box(x, 0, -12, x + 0.3, 4.2, 0, A); g.box(-12, 0, -12.3, 12, 4.2, -12, A); g.box(-12, 3.4, -0.3, 12, 4.2, 0, CO, 0, true); g.box(-12, 4.2, -12, 12, 4.5, 1.6, A, 0, true);
      for (const s of [-6, 6]) { g.box(s - 4.6, 3.95, -8, s + 4.6, 4.05, -7.6, WH, 7, true); g.box(s - 4.6, 3.95, -3.6, s + 4.6, 4.05, -3.2, WH, 7, true); g.box(s - 5.4, 0.05, -11.8, s + 5.4, 1.0, -10.9, B); g.box(s - 5.2, 1.0, -11.9, s + 5.2, 1.06, -10.8, lin('#8d9498')); for (let k = 0; k < 6; k++) g.box(s - 5 + k * 1.7, 1.7, -11.95, s - 4 + k * 1.7, 2.9, -11.8, k % 2 ? CO : lin('#3b4046')); for (let k = 0; k < 3; k++) for (let y = 0; y < 3; y++) g.add(new THREE.CylinderGeometry(0.34, 0.34, 0.26, 12), mat4(s + 3.6 + (k % 2) * 0.72, 0.2 + y * 0.27, -9.6 + k * 0.6), K0); }
      /* üst kat: kontrol odası camları, korkuluk, çatı */
      g.box(-12, 4.5, -11.5, 12, 5.3, -2.2, A); g.box(-11.8, 5.3, -11.3, 11.8, 7.1, -2.4, lin('#27333b'), 0.05); for (let x = -12; x <= 12; x += 3) g.box(x - 0.08, 5.3, -2.42, x + 0.08, 7.1, -2.2, WH); g.box(-12.4, 7.1, -12, 12.4, 7.5, -0.4, A, 0, true); g.box(-12, 5.5, 1.5, 12, 5.56, 1.56, K0, 0, true); for (let x = -12; x <= 12; x += 2) g.box(x - 0.03, 4.5, 1.5, x + 0.03, 5.56, 1.56, K0);
      merge(pb, g, M); void wb; void L; const e = [[-12, 0], [12, 0], [12, -12.3], [-12, -12.3]].map(a => _v.set(a[0], 0, a[1]).applyMatrix4(M).toArray()), xs = e.map(a => a[0]), zs = e.map(a => a[2]); K.addCollider(null, Math.min(...xs) + 1.2, q[1] - 1, Math.min(...zs), Math.max(...xs), q[1] + 7.5, Math.max(...zs));
    });
    /* kontrol kulesi */
    const q = P(15, PD + 7), c = K.cyl; c(pb, q[0], q[1] - 1, q[2], 2.6, 15, WH, 0, 2.2, 20); c(pb, q[0], q[1] + 14, q[2], 3.0, 0.5, DK, 0, 4.4, 20); c(pb, q[0], q[1] + 14.5, q[2], 4.1, 2.6, lin('#26343d'), 0.08, 4.5, 20); c(pb, q[0], q[1] + 17.1, q[2], 4.8, 0.4, WH, 0, 4.6, 20); c(pb, q[0], q[1] + 17.5, q[2], 0.07, 5, K0); K.addCollider(null, q[0] - 3, q[1] - 1, q[2] - 3, q[0] + 3, q[1] + 18, q[2] + 3); K.addDot(null, q[0], q[1] + 22.6, q[2], [3.4, 0.25, 0.2], 6, 1.6, 0);
  }

  /* ---------------- kaya galerisi: dağ yamacında yarı açık tünel ---------------- */
  let GI = null; function span() { if (GI) return GI; const p = T().main; let a = -1, b = -1; for (let i = 0; i < p.n; i++) if (p.x[i] > 4120 && p.z[i] > -395 && p.z[i] < -165) { if (a < 0) a = i; b = i; } return (GI = [a, b]); }
  const inGallery = (i) => { const g = span(); return i >= g[0] && i <= g[1]; };
  /* nokta galerinin çatısının altında mı (yağmur ve yankı için) */
  function roof(x, y, z) { if (x < 4050 || z < -460 || z > -100) return false; const p = T().main, g = span(); if (!p || g[0] < 0) return false; let b = -1, bd = 1e9; for (let i = g[0]; i <= g[1]; i++) { const dx = p.x[i] - x, dz = p.z[i] - z, d = dx * dx + dz * dz; if (d < bd) { bd = d; b = i; } } const d = (x - p.x[b]) * -p.tz[b] + (z - p.z[b]) * p.tx[b], a = (x - p.x[b]) * p.tx[b] + (z - p.z[b]) * p.tz[b]; return Math.abs(a) < 6 && d > -RAIL - 1.6 && d < RAIL + 8 && y > p.y[b] - 1 && y < p.y[b] + 6.4; }
  function gallery(K, L) {
    const [a, b] = span(); if (a < 0) return; const w = K.gb('galeri', 'w'), pb = K.gb('galeri', 'props'), dl = -RAIL - 0.9, dr = RAIL + 1.2, H = 6.1, TH = 0.8, C1 = [0.92, 0.9, 0.86], one = [1, 1, 1];
    for (let i = a; i < b; i++) {
      const j = i + 1, q = (n, d, y) => P(n, d, y);
      face(w, q(i, dl, H), q(j, dl, H), q(j, dr, H - 0.5), q(i, dr, H - 0.5), C1, L.CONCRETE); face(w, q(i, dr + 6, H + 2.4), q(j, dr + 6, H + 2.4), q(j, dl - 0.6, H + TH), q(i, dl - 0.6, H + TH), one, L.GRASS);
      face(w, q(j, dl - 0.6, H - 0.35), q(i, dl - 0.6, H - 0.35), q(i, dl - 0.6, H + TH + 0.25), q(j, dl - 0.6, H + TH + 0.25), C1, L.CONCRETE); face(w, q(i, dl - 0.6, H - 0.35), q(j, dl - 0.6, H - 0.35), q(j, dl, H - 0.35), q(i, dl, H - 0.35), C1, L.CONCRETE); face(w, q(i, dl, H - 0.35), q(j, dl, H - 0.35), q(j, dl, H), q(i, dl, H), C1, L.CONCRETE);
      face(w, q(j, dr, -0.6), q(i, dr, -0.6), q(i, dr, H - 0.4), q(j, dr, H - 0.4), one, L.ROCK); face(pb, q(j, dr - 0.02, 0.9), q(i, dr - 0.02, 0.9), q(i, dr - 0.02, 1.25), q(j, dr - 0.02, 1.25), YL, 0);
      if ((i - a) % 2 === 0) { const c0 = q(i, dl - 0.25, -1.4), c1 = q(i, dl - 0.25, H); K.beam(pb, c0[0], c0[1], c0[2], c1[0], c1[1], c1[2], 0.75, CN); const l0 = q(i, 1.6, H - 0.16), l1 = q(i, 3.4, H - 0.28); K.beam(pb, l0[0], l0[1], l0[2], l1[0], l1[1], l1[2], 0.16, [1, 0.86, 0.62], 7); }
      if ((i - a) % 2 === 0 && i + 2 <= b) { const e = [q(i, dl - 0.6, 0), q(i, dr + 6, 0), q(i + 2, dl - 0.6, 0), q(i + 2, dr + 6, 0)], xs = e.map(v => v[0]), zs = e.map(v => v[2]), y = P(i, 0, 0)[1]; K.addCollider(null, Math.min(...xs), y + H - 0.2, Math.min(...zs), Math.max(...xs), y + H + TH, Math.max(...zs)); }
    }
    for (const [i, s] of [[a, -1], [b, 1]]) { const f = (A, B, C, D) => (s < 0 ? face(w, A, B, C, D, C1, L.CONCRETE) : face(w, B, A, D, C, C1, L.CONCRETE)); f(P(i, dl - 0.6, H - 0.35), P(i, dr + 6, H - 0.6), P(i, dr + 6, H + 2.6), P(i, dl - 0.6, H + TH + 0.25)); f(P(i, dr, -0.8), P(i, dr + 7, -0.8), P(i, dr + 7, H - 0.5), P(i, dr, H - 0.5)); }
  }

  /* ---------------- kayalar ---------------- */
  function stones(K, L) {
    const base = items.rockG; for (const s of items.rocks) { const w = K.gb('kaya' + Math.floor(s.x / 500) + '_' + Math.floor(s.z / 500), 'w'); w.add(base[s.v], mat4(s.x, s.y, s.z, s.rx, s.yaw, 0, s.s, s.s * s.q, s.s), [s.c, s.c * 0.97, s.c * 0.92], L.ROCK); if (s.hit) K.addCollider(null, s.x - s.s * 0.72, s.y - 1, s.z - s.s * 0.72, s.x + s.s * 0.72, s.y + s.s * s.q * 0.8, s.z + s.s * 0.72); }
  }

  /* bir kez hesaplanan yerleşim listeleri */
  function plan() {
    const p = T().main, n = p.n, r = new RNG(909); items = { chevR: [], chevL: [], dist: [[], [], []], tyres: [], grass: [], rocks: [] };
    const gy = (x, z) => T().ground(x, z);
    for (let i = 0; i < n; i += 3) { const k = p.k[i]; if (Math.abs(k) < 0.0074 || inGallery(i)) continue; const sd = -Math.sign(k), a = P(i, sd * (RAIL + 1.3)); (k > 0 ? items.chevR : items.chevL).push({ x: a[0], y: Math.max(a[1] - 1.2, gy(a[0], a[2]) - 0.15), z: a[2], yaw: yawAt(i) + sd * -0.35 }); if (Math.abs(k) > 0.0118) for (let q = 0; q < 5; q++) { const b = P(i, sd * (RAIL + 0.62)), c = P(i + 3, sd * (RAIL + 0.62)), t = q / 5; items.tyres.push({ x: lerp(b[0], c[0], t), y: lerp(b[1], c[1], t) - 0.05, z: lerp(b[2], c[2], t), yaw: q }); } }
    /* viraj girişlerinden önce uzaklık levhaları */
    for (let i = 0; i < n; i++) { if (Math.abs(p.k[i]) < 0.0085) continue; let st = true; for (let q = 1; q <= 34; q++) if (Math.abs(p.k[(i - q + n) % n]) > 0.0062) { st = false; break; } if (!st) continue; [150, 100, 50].forEach((m, q) => { const j = i - Math.round(m / p.st), sd = p.k[i] > 0 ? -1 : 1, a = P(j, sd * (W + 3.0)); items.dist[q].push({ x: a[0], y: gy(a[0], a[2]) - 0.1, z: a[2], yaw: yawAt(j) }); }); }
    const bd = (flip, w, h, y0) => { const g = new GeoBuilder(false); g.quad(-w, y0, 0.03, w, y0, 0.03, w, y0 + h, 0.03, -w, y0 + h, 0.03, 0, 0, 1, flip ? 1 : 0, 0, flip ? 0 : 1, 1, 1, 1, 1); const v0 = g.n; g.quad(w, y0, -0.03, -w, y0, -0.03, -w, y0 + h, -0.03, w, y0 + h, -0.03, 0, 0, -1, 0.5, 0.01, 0.5, 0.01, 0.6, 0.62, 0.64); for (const s of [-w * 0.6, w * 0.6]) g.box(s - 0.045, 0, -0.1, s + 0.045, y0 + h * 0.9, -0.035, lin('#8d9498')); for (let i = v0; i < g.n; i++) { g.uv[i * 2] = 0.5; g.uv[i * 2 + 1] = 0.995; } return g.build(false); };
    items.gR = bd(false, 0.72, 1.44, 0.85); items.gL = bd(true, 0.72, 1.44, 0.85); items.gD = bd(false, 0.6, 1.2, 0.9);
    { const g = new GeoBuilder(false); for (let k = 0; k < 4; k++) g.add(new THREE.CylinderGeometry(0.42, 0.42, 0.25, 14), mat4(0, 0.14 + k * 0.27, 0), k % 2 ? WH : RD); items.gT = g.build(false); }
    /* otlar: yol kenarında sık, uzaklaştıkça seyrek */
    { const g = new GeoBuilder(false); for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI + 0.3, c = Math.cos(a) * 0.72, s = Math.sin(a) * 0.72, u = (k & 1) * 0.5; g.quad(-c, -0.04, -s, c, -0.04, s, c, 0.62, s, -c, 0.62, -s, 0, 1, 0, u, 0, u + 0.5, 1, 1, 1, 1); } items.gG = g.build(false); }
    for (let i = 0; i < n; i++) for (const sd of [-1, 1]) for (let q = 0; q < 19; q++) { if (inGallery(i)) continue; const d = W + 2.6 + Math.pow(r.next(), 1.9) * 34, a = P(i, sd * d), x = a[0] + r.range(-2, 2), z = a[2] + r.range(-2, 2), h = gy(x, z); if (h < T().SEA + 7.5 || h > 330) continue; const e = 2, sl = Math.hypot(gy(x + e, z) - gy(x - e, z), gy(x, z + e) - gy(x, z - e)) / (2 * e); if (sl > 0.55) continue; if (z > -30 && z < 30 && x < 2310) continue; const near = Math.min(((i + 20) % n), 99) < 40; if (near && (d < 34)) continue; const m = vnoise(x / 23, z / 23, 3), k = 0.62 + 0.55 * m; items.grass.push({ x, y: h - 0.03, z, yaw: r.next() * TAU, s: r.range(0.55, 1.05) * (0.8 + 0.4 * m), h: r.range(0.7, 1.25), c: [k * lerp(0.44, 0.62, m), k * 0.56, k * 0.40] }); }
    /* kayalar */
    items.rockG = [1, 2, 3].map(v => { const g = new THREE.IcosahedronGeometry(1, 2), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 0.74 + 0.52 * vnoise(x * 1.4 + v * 7 + 20, z * 1.4 + y * 1.1 + 20, v) + 0.16 * vnoise(x * 4 + 30, z * 4 + y * 3.3 + 30, v + 5); a.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g; });
    for (let t = 0; t < 5200 && items.rocks.length < 420; t++) { const x = r.range(T().X0 + 60, T().X1 - 60), z = r.range(T().Z0 + 60, T().Z1 - 60), h = gy(x, z); if (h < T().SEA - 1.5) continue; const q = T().near(p, x, z, {}), d = q ? Math.abs(q.d) : 99; if (d < 15 || (x < 2420 && z > -260 && z < 620 && d < 60)) continue; const e = 5, sl = Math.hypot(gy(x + e, z) - gy(x - e, z), gy(x, z + e) - gy(x, z - e)) / (2 * e), beach = h < T().SEA + 3; if (r.next() > (beach ? 0.4 : 0.05 + sl * 0.9)) continue; const s = Math.pow(r.next(), 2.4) * 4.4 + 0.5; items.rocks.push({ x, y: h - s * 0.22, z, s, q: r.range(0.55, 0.95), v: r.int(0, 2), yaw: r.next() * TAU, rx: r.range(-0.2, 0.2), c: r.range(0.75, 1.1), hit: s > 0.9 && d < 60 }); }
  }

  /* döndürülmesi gerekmeyen, her sektörde aynı kalan ağlar */
  function fixed() {
    { const D = Terrain.DECK; for (const [xe, dir] of [[D.x0, 1], [D.x1, -1]]) for (const q of [-1, 1]) put(sign(['KARTAL KÖPRÜSÜ'], 5.6, 0.95, '#16181a', '#f1efe8'), xe + dir * 4.1, Terrain.deckY(xe) + 2.95, q * 9.47, q > 0 ? Math.PI : 0); }
    const mid = P(0, 0), y0 = yawAt(0), s = sign(['KARTAL ADASI'], 14.6, 1.7, '#ffc914', '#0d0e10'); put(s, mid[0], mid[1] + 6.55, mid[2], y0); s.translateZ(0.64); const s2 = s.clone(); put(s2, mid[0], mid[1] + 6.55, mid[2], y0 + Math.PI); s2.translateZ(0.64);
    for (const o of STAND) { const q = P(o, SD), fg = new GeoBuilder(false); for (let k = 0; k < 8; k++) { const y = 0.9 + k * 0.62; fg.quad(-24, y, -k * 1.1 - 0.45, 24, y, -k * 1.1 - 0.45, 24, y + 1.2, -k * 1.1 - 0.72, -24, y + 1.2, -k * 1.1 - 0.72, 0, 0.17, 0.98, 0, 0.875 - k / 8 + 0.004, 3, 1 - k / 8 - 0.004, 1, 1, 1); } const m = new THREE.Mesh(fg.build(false), mats.crowd); m.receiveShadow = true; put(m, q[0], q[1] - 0.2, q[2], yawAt(o) + Math.PI / 2); }
    /* reklam levhaları (hayalî adlar) */
    const AD = [['POYRAZ LASTİK', '#0f3d6b', '#f3f5f6'], ['ALÇAK İRTİFA', '#ffc914', '#0d0e10'], ['ÇINAR YAĞ', '#1f5a3a', '#f3e7b0'], ['KARTAL FM 98.7', '#a8261c', '#ffffff'], ['ATMACA FREN', '#16181a', '#ffc914'], ['LODOS ENERJİ', '#e07b2e', '#16181a']], tex = AD.map(a => lit(board([a[0]], 9, 1.15, a[1], a[2]))), ag = new THREE.PlaneGeometry(9, 1.15); let n = 0;
    for (const o of STAND) for (const e of [-18, -9, 0, 9, 18]) { const q = P(o, SD), m = new THREE.Mesh(ag, tex[n++ % AD.length]), yaw = yawAt(o) + Math.PI / 2; m.castShadow = true; put(m, q[0] + Math.cos(yaw) * e, q[1] + 0.62, q[2] - Math.sin(yaw) * e, yaw); m.translateZ(1.5); }
    for (const [i, d] of [[92, 8.8], [150, -8.9], [214, 8.9], [330, 8.9], [470, -8.9], [640, 8.9], [700, -8.9], [980, 8.9], [1250, 8.9], [1420, -8.9], [1500, 8.9], [1640, -8.9]]) { const q = P(i, d), m = new THREE.Mesh(ag, tex[n++ % AD.length]), g = T().ground(q[0], q[2]); m.castShadow = true; put(m, q[0], Math.max(g, q[1] - 0.6) + 0.95, q[2], yawAt(i) - Math.sign(d) * Math.PI / 2 + Math.sign(d) * 0.5); }
    PITS.forEach((o, k) => { const q = P(o, PD), yaw = yawAt(o) - Math.PI / 2; for (const e of [-6, 6]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.72), lit(board([String(k * 2 + (e > 0 ? 2 : 1))], 3.2, 0.72, '#0d0e10', '#ffc914', { bare: 1 }))); put(m, q[0] + Math.cos(yaw) * e, q[1] + 3.8, q[2] - Math.sin(yaw) * e, yaw); m.translateZ(0.03); } });
    { const q = P(1108, -W - 9), g = T().ground(q[0], q[2]), m = sign(['KARTAL GEÇİDİ', '163 m'], 4.4, 1.9, '#1d5f9e', '#f4f6f7'); put(m, q[0], g + 2.7, q[2], yawAt(1108) - 0.3); const b = new GeoBuilder(false); for (const x of [-1.6, 1.6]) b.box(x - 0.07, -2.9, -0.12, x + 0.07, 0.9, -0.02, lin('#8d9498')); const pm = new THREE.Mesh(b.build(false), mats.paint); m.add(pm); m.castShadow = true; }
    /* bayraklar */
    const poles = new GeoBuilder(false), pos = [], col = ['#c8412c', '#ffc914', '#f1efe8', '#2f6db0', '#16181a', '#3d8b57']; for (let i = -52; i <= 52; i += 8) for (const sd of [-1, 1]) { if (sd < 0 && Math.abs(i) < 44) continue; const q = P(i, sd * (W + (sd > 0 ? 6.4 : 5))); pos.push([q[0], T().ground(q[0], q[2]), q[2], col[Math.abs(i + sd * 3) % col.length]]); } for (let i = 0; i < 9; i++) { const q = P(-15 + i * 3.2 | 0, PD + 11); pos.push([q[0], q[1] + 7.6, q[2], col[i % col.length]]); }
    const fg = new THREE.PlaneGeometry(2.6, 1.6, 14, 4); fg.translate(1.3, 0, 0); { const c = new Float32Array(fg.attributes.position.count * 3).fill(1); fg.setAttribute('color', new THREE.BufferAttribute(c, 3)); } const fm = new THREE.InstancedMesh(fg, mats.flag, pos.length); pos.forEach((q, i) => { poles.add(new THREE.CylinderGeometry(0.05, 0.07, 7, 8), mat4(q[0], q[1] + 3.5, q[2]), lin('#c9ccca')); fm.setMatrixAt(i, mat4(q[0], q[1] + 6.1, q[2], 0, 0.6, 0)); fm.setColorAt(i, _c.set(q[3])); }); fm.frustumCulled = false; fm.castShadow = false; statics.add(fm); const pm = new THREE.Mesh(poles.build(false), mats.paint); pm.castShadow = true; statics.add(pm);
  }
  function update(dt) { if (flagU) flagU.value += dt; }
  return { build, update, inGallery, roof, span, P, yawAt, get items() { return items; }, get statics() { return statics; } };
})();
