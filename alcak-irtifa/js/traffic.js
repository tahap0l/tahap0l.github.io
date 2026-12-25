'use strict';
/* Şehir trafiği: şoförsüz araçlar şeritte gider, ışıkta durur, döner, şerit değiştirir. Park edenler, kazalar, ezilme, yanma, zincirleme patlama */

const Traffic = (() => {
  const { N, PITCH, HALF } = City, { C, mt, surf, seq, lathe, W1 } = Veh, { bx, beam } = Prim;
  const DX = [0, 1, 0, -1], DZ = [-1, 0, 1, 0], LANE = [1.75, 5.25], STOP = 103.4, TURN = 13, G = 19;      // yön: 0 kuzey, 1 doğu, 2 güney, 3 batı
  const NAMES = ['sedan', 'hatch', 'suv', 'van', 'taxi', 'bus', 'truck', 'polis', 'polisS'], TR = { taxi: 'TAKSİ', bus: 'OTOBÜS', truck: 'KAMYON', van: 'PANELVAN' };
  const T = {}, live = [], cells = new Map(), nearPark = [], CELL = 60;
  const occ = new Uint8Array((N + 1) * (N + 1) * 2), lanes = new Map(), pool = [];
  let ready = false, group = null, matN = null, matF = null, wheels = null, wheelsLo = null, blob = null, pools = null, flare = null, time = 0, parkX = 1e9, parkZ = 1e9, parkY = 0, parkQ = '', dirtyPark = true, spawnT = 0, panicT = 0, count = 0;
  const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Color(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3(), _n = new THREE.Vector3(), _j = new THREE.Vector3();
  const rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------------- modeller ---------------- */
  function face(g, a, b, c, d, col, rough, metal, glow) {                    // dört köşe, normali kendi hesaplar (dıştan saat yönünün tersi)
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    g.quad(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], nx / l, ny / l, nz / l, rough, metal, rough, metal, col[0], col[1], col[2], glow || 0);
  }
  /* Uzak görünüm: ~50 yüzlü sade gövde */
  function farCar(name) {
    const S = Veh.SPEC[name], g = new GeoBuilder(true), belt = Veh.curve(S.belt), w = Veh.curve(S.width), K = S.can, ch = Veh.curve(K.h), cw = Veh.curve(K.w), zs = [S.z0 - S.bulge * 0.6, S.z0 + 0.2, K.z0, (K.z0 + K.z1) / 2, K.z1, S.z1];
    const sec = (z) => { const zz = clamp(z, S.z0, S.z1), b = belt(zz), q = w(zz); return [[-q * 0.95, S.low, z], [-q, lerp(S.low, b, 0.62), z], [-q * 0.93, b, z], [q * 0.93, b, z], [q, lerp(S.low, b, 0.62), z], [q * 0.95, S.low, z]]; };
    for (let i = 0; i < zs.length - 1; i++) { const a = sec(zs[i]), b = sec(zs[i + 1]); for (let k = 0; k < 5; k++) face(g, a[k], b[k], b[k + 1], a[k + 1], W1, 0.3, 0.35); }
    const cap = (z, f, q0, q1, col, gl) => { const s = sec(z), y0 = lerp(s[0][1], s[2][1], 0.55), y1 = s[2][1] * 0.94, ww = w(clamp(z, S.z0, S.z1)) * 0.95, d = f * 0.015; const A = [q0 * ww, y0, z + d], B = [q1 * ww, y0, z + d], Cc = [q1 * ww, y1, z + d], D = [q0 * ww, y1, z + d]; if (f > 0) face(g, A, B, Cc, D, col, 0.2, 0, gl); else face(g, B, A, D, Cc, col, 0.2, 0, gl); };
    { const a = sec(zs[0]); face(g, a[0], a[1], a[4], a[5], W1, 0.4, 0.2); face(g, a[1], a[2], a[3], a[4], W1, 0.3, 0.35); const b = sec(zs[5]); face(g, b[5], b[4], b[1], b[0], W1, 0.4, 0.2); face(g, b[4], b[3], b[2], b[1], W1, 0.3, 0.35); }
    for (const s of [-1, 1]) { cap(zs[0], -1, s > 0 ? 0.6 : -0.96, s > 0 ? 0.96 : -0.6, C.head, 14); cap(zs[5], 1, s > 0 ? 0.62 : -0.97, s > 0 ? 0.97 : -0.62, C.tail, 23); } cap(zs[0], -1, -0.5, 0.5, C.black, 0);
    const hm = Math.max(ch((K.z0 + K.z1) / 2), ch(lerp(K.z0, K.z1, 0.6))), rz0 = lerp(K.z0, K.z1, S.cargo ? 0.16 : 0.3), rz1 = lerp(K.z0, K.z1, S.cargo ? 0.97 : 0.76), b0 = belt(K.z0) + 0.02, b1 = belt(K.z1), W0 = cw(0.2), Rw = W0 * 0.8, GL = [C.glass, 0.06, 0.2], y1 = belt(0) + hm, P = (x, y, z) => [x, y, z];
    const A = [P(-W0, b0, K.z0), P(W0, b0, K.z0), P(W0, b1, K.z1), P(-W0, b1, K.z1)], B = [P(-Rw, y1 * 0.99, rz0), P(Rw, y1 * 0.99, rz0), P(Rw, y1, rz1), P(-Rw, y1, rz1)], q = (a, b, c, d, k) => face(g, a, b, c, d, k[0], k[1], k[2]), PT = [W1, 0.3, 0.35];
    q(A[1], A[0], B[0], B[1], GL); q(A[3], A[2], B[2], B[3], S.cargo ? PT : GL); q(A[2], A[1], B[1], B[2], S.cargo ? PT : GL); q(A[0], A[3], B[3], B[0], S.cargo ? PT : GL); q(B[0], B[3], B[2], B[1], PT); farWheels(g, S.r, w(0) * 0.985, [S.fa, S.ra]); return g;
  }
  function farWheels(g, r, x, zs) { for (const z of zs) for (const s of [-1, 1]) { const X = s * (x + 0.02), a = [X, r - r * 0.75, z + r * 0.75], b = [X, r - r * 0.75, z - r * 0.75], c = [X, r + r * 0.75, z - r * 0.75], d = [X, r + r * 0.75, z + r * 0.75]; if (s > 0) face(g, a, b, c, d, C.rubber, 0.9, 0); else face(g, b, a, d, c, C.rubber, 0.9, 0); } }
  function box(g, x0, y0, z0, x1, y1, z1, c, r, m, gl) { mt(g, r, m, () => bx(g, x0, y0, z0, x1, y1, z1, c, gl || 0, true)); }
  function busBody(hi) {
    const g = new GeoBuilder(true), L = 5.7, W = 1.27, put = Slab.put, GL = C.glass, body = (y0, y1, c, r, m, b) => mt(g, r, m, () => put(g, 0, (y0 + y1) / 2, 0, W * 2, y1 - y0, L * 2, hi ? b : 0.01, c));
    body(0.34, 1.28, W1, 0.32, 0.3, 0.1); body(1.28, 2.42, GL, 0.05, 0.25, 0.1); body(2.42, 3.02, W1, 0.32, 0.3, 0.16); mt(g, 0.6, 0.2, () => { put(g, 0, 3.12, 1.6, 1.7, 0.26, 3.0, 0.08, C.white); if (hi) { put(g, 0, 3.1, -2.6, 1.5, 0.2, 1.6, 0.08, C.white); for (const z of [-4.3, -2.95, -1.6, -0.25, 1.1, 2.45, 3.8]) for (const s of [-1, 1]) put(g, s * 1.268, 1.85, z, 0.025, 1.14, 0.09, 0.005, C.black); } });
    mt(g, 0.5, 0.1, () => { put(g, 0, 0.42, 0, W * 2 + 0.02, 0.2, L * 2 + 0.03, 0.02, C.plastic); if (hi) { for (const z of [-4.55, -0.3]) { put(g, W + 0.004, 1.36, z, 0.03, 2.0, 1.22, 0.02, GL); put(g, W + 0.016, 1.36, z, 0.03, 2.0, 0.05, 0.005, C.black); } beam(g, -1.2, 2.5, -L, -1.52, 2.2, -L - 0.35, 0.05, C.black); put(g, -1.54, 2.0, -L - 0.36, 0.22, 0.42, 0.1, 0.03, C.black); beam(g, 1.2, 2.5, -L, 1.52, 2.2, -L - 0.35, 0.05, C.black); put(g, 1.54, 2.0, -L - 0.36, 0.22, 0.42, 0.1, 0.03, C.black); } });
    box(g, -0.92, 2.5, -L - 0.03, 0.92, 2.8, -L + 0.05, C.black, 0.3, 0); for (let i = 0; i < 11; i++) if (i % 4 !== 3) box(g, -0.78 + i * 0.145, 2.57, -L - 0.04, -0.68 + i * 0.145, 2.73, -L, C.amber, 0.3, 0, 1.6);
    for (const s of [-1, 1]) { box(g, s * 0.98 - 0.2, 0.66, -L - 0.025, s * 0.98 + 0.2, 0.86, -L + 0.04, C.head, 0.1, 0, 14); box(g, s * 1.08 - 0.1, 0.8, L - 0.04, s * 1.08 + 0.1, 1.2, L + 0.025, C.tail, 0.2, 0, 23); box(g, s * 1.08 - 0.1, 1.24, L - 0.04, s * 1.08 + 0.1, 1.36, L + 0.025, C.amber, 0.2, 0, 43); } if (!hi) farWheels(g, 0.48, W, [-3.35, 3.1]); return g;
  }
  function truckBody(hi) {
    const g = new GeoBuilder(true), put = Slab.put, WB = lin('#e3e5e4'); mt(g, 0.3, 0.3, () => { put(g, 0, 1.28, -3.05, 2.3, 1.5, 1.75, hi ? 0.14 : 0.01, W1); put(g, 0, 2.2, -2.9, 2.16, 0.62, 1.36, hi ? 0.2 : 0.01, W1); }); mt(g, 0.05, 0.25, () => { put(g, 0, 1.98, -3.74, 1.96, 0.78, 0.12, 0.03, C.glass, { rx: 0.16 }); for (const s of [-1, 1]) put(g, s * 1.13, 1.86, -3.1, 0.06, 0.62, 0.92, 0.02, C.glass); });
    mt(g, 0.55, 0.1, () => { put(g, 0, 2.12, 1.05, 2.42, 2.7, 5.5, 0.05, WB); if (hi) { for (let i = 0; i < 8; i++) for (const s of [-1, 1]) put(g, s * 1.215, 2.12, -1.35 + i * 0.7, 0.02, 2.5, 0.05, 0.004, lin('#c4c8c8')); put(g, 0, 2.05, 3.81, 2.2, 2.4, 0.02, 0.005, lin('#cfd3d3')); put(g, 0, 2.05, 3.825, 0.04, 2.4, 0.02, 0.005, C.black); } }); mt(g, 0.7, 0.3, () => { put(g, 0, 0.62, 0.2, 0.9, 0.22, 7.0, 0.02, C.dark); put(g, 0, 0.5, -3.9, 2.2, 0.32, 0.22, 0.04, C.plastic); for (const s of [-1, 1]) { put(g, s * 1.0, 0.62, 0.35, 0.3, 0.5, 1.6, 0.06, C.dark); if (hi) { beam(g, s * 1.12, 2.0, -3.7, s * 1.42, 1.9, -3.85, 0.05, C.black); put(g, s * 1.44, 1.72, -3.88, 0.2, 0.5, 0.09, 0.03, C.black); } } });
    box(g, -0.7, 0.86, -3.95, 0.7, 1.22, -3.9, C.black, 0.5, 0.3); for (const s of [-1, 1]) { box(g, s * 0.94 - 0.16, 0.78, -3.965, s * 0.94 + 0.16, 0.98, -3.9, C.head, 0.1, 0, 14); box(g, s * 0.98 - 0.14, 0.56, 3.78, s * 0.98 + 0.14, 0.72, 3.84, C.tail, 0.2, 0, 23); box(g, s * 1.1 - 0.05, 3.3, 3.78, s * 1.1 + 0.05, 3.4, 3.83, C.amber, 0.2, 0, 43); } if (!hi) farWheels(g, 0.44, 1.12, [-2.9, 2.4]); return g;
  }
  function wheelGeo() {                                                      // birim teker: yarıçap 1, genişlik 1, dış yüz +X
    const g = new GeoBuilder(true), m = mat4(0, 0, 0, 0, 0, -Math.PI / 2), R = [C.rubber, 0.92, 0], A = [lin('#c3c7cb'), 0.34, 0.3], D = [C.dark, 0.6, 0.3];
    const K = [C.black, 0.9, 0.1], S = [W1, 0.3, 0.7], seg = 20; lathe(g, [[0.7, -0.44], [0.965, -0.5], [1, -0.34], [1, 0.34], [0.965, 0.5], [0.73, 0.46]], seg, m, () => R); lathe(g, [[0.73, 0.46], [0.7, 0.47], [0.655, 0.36], [0.6, 0.06]], seg, m, (i) => (i < 2 ? S : D)); lathe(g, [[0.6, 0.06], [0.01, 0.06]], seg, m, () => K); lathe(g, [[0.01, -0.4], [0.7, -0.44]], 8, m, () => D);
    mt(g, 0.42, 0.75, () => g.add(new THREE.CylinderGeometry(0.46, 0.46, 0.02, 16), mat4(0.09, 0, 0, 0, 0, -Math.PI / 2), C.disc));
    mt(g, 0.3, 0.7, () => { for (let i = 0; i < 5; i++) for (const q of [-1, 1]) { const a = i / 5 * TAU, at = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r], p = [at(0.1, q * 0.2), at(0.67, q * 0.11), at(0.67, q * 0.24), at(0.1, q * 1.0)]; if (q > 0) p.reverse(); g.prism(p, 0.24, 0.37, W1, m); } });
    mt(g, 0.35, 0.6, () => g.add(new THREE.CylinderGeometry(0.09, 0.13, 0.12, 12), mat4(0.37, 0, 0, 0, 0, -Math.PI / 2), C.steel)); void A; return g.build(false);
  }

  /* Örnek başına ışık: x far, y stop, z geri, w sinyal (1 iki yan, 2 sağ, 3 sol) */
  function liteGeo(geo, cap, dyn) { const g = new THREE.BufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); if (dyn) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iLite', a); g.boundingSphere = geo.boundingSphere; return g; }
  function inst(geo, mat, cap, shadow, dyn) { const m = new THREE.InstancedMesh(liteGeo(geo, cap, dyn), mat, cap); m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); if (dyn) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); } m.count = 0; m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; group.add(m); return m; }

  /* Gölge kalıbı: uzak modelin biraz küçültülmüşü, ayrıntılı modelle aynı yerlerde durur; yalnız gölge haritasına çizilir (Gfx.proxies) */
  function mould(near, geo) {
    const p = geo.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i) * 0.95; a[i * 3 + 1] = 0.04 + p.getY(i) * 0.95; a[i * 3 + 2] = p.getZ(i) * 0.975; }
    const g = new THREE.BufferGeometry(); g.index = geo.index; g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.boundingSphere = geo.boundingSphere; const m = new THREE.InstancedMesh(g, matN, 1); m.instanceMatrix = near.instanceMatrix; m.count = 0; m.visible = false; m.frustumCulled = false; m.castShadow = true; m.userData.src = near; group.add(m); Gfx.proxies.add(m);
  }
  /* Uzaktaki aracın tekeri: aynı kalıp, daha az kenar */
  function wheelLo() { const g = new GeoBuilder(true), m = mat4(0, 0, 0, 0, 0, -Math.PI / 2); lathe(g, [[1, -0.46], [1, 0.46], [0.72, 0.47]], 12, m, () => [C.rubber, 0.92, 0]); lathe(g, [[0.72, 0.47], [0.62, 0.32], [0.01, 0.32]], 12, m, () => [W1, 0.36, 0.6]); return g.build(false); }

  const NEAR = 96, FAR = 300, PARK = 2400, PK = ['sedan', 'hatch', 'suv', 'van', 'polis', 'polisS'];
  function init() {
    if (ready) return; ready = true; group = new THREE.Group(); Gfx.scene.add(group); matN = Veh.material({ inst: true }); matF = matN;
    const lo = (n) => { const g = Veh.car(n, false); return g; };
    const def = (name, near, far, S, extra, mat, nc, fc) => { const o = Object.assign({ name, hw: 0.92, hl: 2.32, h: 1.45, m: 1350, r: 0.33, ww: 0.22, wx: 0.8, wz: [-1.4, 1.38], hp: 100, v: 1 }, S ? { r: S.r, wz: [S.fa, S.ra], hl: (S.z1 - S.z0) / 2 + 0.06 } : null, extra); o.near = inst(near.build(false), mat || matN, nc || NEAR, true, true); o.far = inst(far.build(false), mat || matF, fc || FAR, false, true); mould(o.near, o.far.geometry); o.nG = o.near.geometry; o.fG = o.far.geometry; T[name] = o; return o; };
    const S = Veh.SPEC; def('sedan', lo('sedan'), farCar('sedan'), S.sedan, { h: 1.45 }); def('hatch', lo('hatch'), farCar('hatch'), S.hatch, { h: 1.52, m: 1150, hw: 0.88, wx: 0.77 }); def('suv', lo('suv'), farCar('suv'), S.suv, { h: 1.74, m: 1900, hw: 0.97, wx: 0.84, ww: 0.26, hp: 130 }); def('van', lo('van'), farCar('van'), S.van, { h: 2.28, m: 2100, hw: 0.99, wx: 0.86, ww: 0.24, hp: 140, v: 0.92 });
    { const sign = (g) => { box(g, -0.26, 1.5, -0.02, 0.26, 1.66, 0.2, lin('#ffcf30'), 0.4, 0, 0.9); box(g, -0.2, 1.53, -0.03, 0.2, 1.63, 0.21, C.black, 0.5, 0); return g; }; def('taxi', sign(lo('sedan')), sign(farCar('sedan')), S.sedan, { h: 1.62 }); }
    def('bus', busBody(true), busBody(false), null, { hw: 1.29, hl: 5.75, h: 3.1, m: 9800, r: 0.48, ww: 0.3, wx: 1.08, wz: [-3.35, 3.1], hp: 380, v: 0.78 }); def('truck', truckBody(true), truckBody(false), null, { hw: 1.22, hl: 3.95, h: 3.45, m: 6200, r: 0.44, ww: 0.3, wx: 0.98, wz: [-2.9, 2.4], hp: 260, v: 0.84 });
    /* polis: aynı gövdeler, giydirilmiş; tepe lambası, koruma demiri ve anten Polis'ten gelir. Yanınca ya da patlayınca düz kalıbına döner */
    for (const [n, b, w] of [['polis', 'sedan', 'sedan'], ['polisS', 'suv', 'suv']]) { const q = T[b]; def(n, Polis.rig(lo(b), n, true), Polis.rig(farCar(b), n, false), S[b], { h: q.h, m: q.m + 120, hw: q.hw, wx: q.wx, ww: q.ww, hp: q.hp + 60, base: b, cop: true }, Veh.material({ inst: true, wrap: Polis.skin(w) }), 26, 60); }
    for (const n of PK) { const t = T[n], few = !!t.cop; t.park = inst(t.far.geometry, t.far.material, few ? 40 : PARK, false, false); }
    wheels = inst(wheelGeo(), matN, NEAR * 4, false, true); wheelsLo = inst(wheelLo(), matN, NEAR * 4, false, true);
    /* zemindeki yumuşak temas gölgesi */
    const tex = (w, h, f) => { const c = makeCanvas(w, h); f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t; };
    const plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), im = (mat, cap, ro) => { const m = new THREE.InstancedMesh(plane, mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.frustumCulled = false; m.renderOrder = ro; group.add(m); return m; };
    blob = im(new THREE.MeshBasicMaterial({ map: tex(64, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const u = Math.max(0, Math.abs(x / (w - 1) * 2 - 1) - 0.62) / 0.38, v = Math.max(0, Math.abs(y / (h - 1) * 2 - 1) - 0.8) / 0.2, r = Math.min(1, Math.hypot(u, v)), a = Math.pow(1 - r, 1.5), i = (y * w + x) * 4; d.data[i + 3] = a * 190; } g.putImageData(d, 0, 0); }), transparent: true, depthWrite: false, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 700, 2);
    pools = im(new THREE.MeshBasicMaterial({ map: tex(128, 128, (g, w, h) => { const d = g.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const t = 1 - y / (h - 1), X = Math.abs(x / (w - 1) * 2 - 1), s = 0.26 + 0.74 * t, q = Math.min(1, X / s), a = Math.exp(-q * q * 3.2) * (1 - q * q) * smoothstep(0, 0.12, t) * Math.pow(1 - t, 1.5), i = (y * w + x) * 4, k = Math.min(255, a * 330); d.data[i] = k; d.data[i + 1] = k * 0.95; d.data[i + 2] = k * 0.84; d.data[i + 3] = 255; } g.putImageData(d, 0, 0); }), color: new THREE.Color(0.105, 0.105, 0.105), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 220, 3);
    { const FN = 1400, g = new THREE.BufferGeometry(), a = (n, k) => { const b = new THREE.BufferAttribute(new Float32Array(FN * k), k); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, b); return b; }; const pos = a('position', 3), col = a('color', 3), siz = a('aSize', 1); flare = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uH: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec3 color; attribute float aSize; uniform float uH; varying vec3 vC; varying float vNr; void main() { vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; float s = aSize * uH / max(1.0, -m.z); vNr = smoothstep(4.0, 26.0, s); gl_PointSize = clamp(s, 2.2, 90.0); vC = color * min(1.0, s / 2.2 + 0.35) * smoothstep(900.0, 500.0, -m.z); }', fragmentShader: 'varying vec3 vC; varying float vNr; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float d = dot(p, p); if (d > 1.0) discard; float a = mix(pow(1.0 - d, 3.0), exp(-d * 60.0) * 1.4 + 0.15 * pow(1.0 - sqrt(d), 3.0), vNr); gl_FragColor = vec4(vC * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); flare.frustumCulled = false; flare.renderOrder = 21; flare.userData = { pos, col, siz, max: FN }; group.add(flare); }
  }

  /* ---------------- sektör ---------------- */
  const cell = (x, z) => Math.floor((x + 3000) / CELL) * 512 + Math.floor((z + 3000) / CELL);
  const left = [];                                                          // yerinden oynatılmış park araçları: yeni sortide yerlerine döner
  function sector() {
    init(); live.length = left.length = away.length = 0; cells.clear(); dirtyPark = true; parkX = 1e9; for (const p of City.parkSpots) { const n = p.k < 0.4 ? 'sedan' : p.k < 0.66 ? 'hatch' : p.k < 0.9 ? 'suv' : 'van', c = mk(n, p.c); c.st = 'park'; c.x = p.x; c.z = p.z; c.y = 0; c.yaw = p.yaw; const k = cell(p.x, p.z); let a = cells.get(k); if (!a) cells.set(k, a = []); c.cell = a; a.push(c); }
    if (City.station) for (const p of City.station.cars) { const c = mk(p.n, WHITE); c.st = 'park'; c.x = p.x; c.z = p.z; c.y = p.y || 0; c.yaw = p.yaw; const k = cell(p.x, p.z); let a = cells.get(k); if (!a) cells.set(k, a = []); c.cell = a; a.push(c); }
  }
  const WHITE = [1, 1, 1];
  /* Takip araçlarının çizim karşılığı: trafiğe karışmaz, yalnızca aynı kalıplarla çizilir */
  function prop(name, col) { init(); const c = mk(name, T[name].cop ? WHITE : col); c.haz = 0; return c; }
  /* Teslim alınan araç: durduğu yerde, dörtlüleri yanarak kalır */
  function leave(x, y, z, yaw, name, col) { const c = mk(name, col); c.x = x; c.y = y; c.z = z; c.yaw = yaw; live.push(c); loosen(c, 0, 0, 0); return c; }
  function mk(name, col) { const t = T[name]; return { isCar: true, alive: true, t, st: 'drive', x: 0, y: 0, z: 0, yaw: 0, col: col || City.PAL.car[Math.floor(Math.random() * City.PAL.car.length)], hp: t.hp, flat: 0, fire: 0, dead: false, haz: 0, spin: Math.random() * 6, br: 0, r: 2, lift: 0, i: 0, j: 0, d: 0, ln: 0, u: 0, off: 0, v: 0, v0: 12, mv: 0, turn: 0, wait: 0, pit: 0, rol: 0, grow: 1, dist: 0 }; }

  /* ---------------- şerit sürüşü ---------------- */
  const nodeOk = (i, j) => i >= 0 && j >= 0 && i <= N && j <= N;
  function plan(c) {                                                         // önündeki kavşakta ne yapacak: 0 düz, 1 sağ, -1 sol
    const ni = c.i + DX[c.d], nj = c.j + DZ[c.d], can = (mv) => { const d = (c.d + (mv === 1 ? 1 : mv === -1 ? 3 : 0)) % 4; return nodeOk(ni + DX[d], nj + DZ[d]); }, r = Math.random(); let mv = 0; if (c.t.hl < 5 || c.ln === 1) { if (c.ln === 1 && r < 0.26) mv = 1; else if (c.ln === 0 && r < 0.2) mv = -1; }
    if (!can(mv)) mv = can(0) ? 0 : can(1) ? 1 : can(-1) ? -1 : 9; c.mv = mv;
  }
  const key = (i, j, d, ln) => ((j * (N + 1) + i) * 4 + d) * 2 + ln;
  function place(c) {                                                        // şerit konumundan dünya konumuna
    if (c.turn > 0) { const a = c.th, R = c.R, d2 = c.d2, s = Math.sin(a), k = 1 - Math.cos(a); c.x = c.ax + DX[c.d] * R * s + DX[d2] * R * k; c.z = c.az + DZ[c.d] * R * s + DZ[d2] * R * k; const hx = DX[c.d] * Math.cos(a) + DX[d2] * Math.sin(a), hz = DZ[c.d] * Math.cos(a) + DZ[d2] * Math.sin(a); c.yaw = Math.atan2(-hx, -hz); return; }
    const px = -HALF + c.i * PITCH, pz = -HALF + c.j * PITCH, rx = -DZ[c.d], rz = DX[c.d]; c.x = px + DX[c.d] * c.u + rx * (c.off + c.dodge); c.z = pz + DZ[c.d] * c.u + rz * (c.off + c.dodge); c.yaw = Math.atan2(-DX[c.d], -DZ[c.d]) - clamp((c.offV || 0) / Math.max(3, c.v), -0.25, 0.25);
  }
  /* Kapalı kavşaklar (yarış güzergâhı): içindekiler çekilir, yaklaşanlar kavşakta bekler */
  let shut = null; const away = []; function close(fn, park) { shut = fn; for (const [c, a] of away) a.push(c); if (away.length) dirtyPark = true; away.length = 0; if (!fn) return; if (park) for (const a of cells.values()) for (let i = a.length - 1; i >= 0; i--) if (park(a[i].x, a[i].z)) { away.push([a[i], a]); a.splice(i, 1); dirtyPark = true; } for (let i = live.length - 1; i >= 0; i--) { const c = live[i]; if (c.st === 'drive' && (fn(c.i, c.j) || (c.turn && fn(c.ni, c.nj)))) live.splice(i, 1); } }
  function drive(c, dt) {
    const t = c.t; if (c.turn > 0) {
      const vt = c.mv === 1 ? 5.6 : 7.4, k = Math.sin(Math.min(1, c.th / 1.5) * Math.PI); c.v += clamp(vt - c.v, -5 * dt, 2.5 * dt); if (c.ob < 4) c.v = Math.max(0, c.v - 7 * dt); c.th += c.v * dt / c.R; c.st2 = (c.mv === 1 ? -1 : 1) * 0.42 * k; occ[c.nk] = 1;
      if (c.th >= Math.PI / 2) { const R0 = c.ln; c.i = c.ni; c.j = c.nj; c.d = c.d2; c.u = TURN + (c.th - Math.PI / 2) * c.R; c.turn = 0; c.st2 = 0; c.ln = R0; c.off = LANE[R0]; c.dodge = 0; plan(c); if (c.mv === 9) c.gone = true; } place(c); return;
    }
    const ax = c.d & 1, ni = c.i + DX[c.d], nj = c.j + DZ[c.d], nn = nj * (N + 1) + ni, front = c.u + t.hl; let gap = 200, vl = 30;
    /* öndeki araç */
    if (c.lead) { const g = c.lead.u - c.lead.t.hl - front + (c.leadN ? PITCH : 0); if (g < gap) { gap = g; vl = c.lead.v; } }
    if (c.ob < gap) { gap = c.ob; vl = Math.max(0, c.obv); }
    /* ışık ve kavşak */
    let stop = false; const ds = STOP - front; if (ds > -1.2 && ds < 70) {
      const lit = ni > 0 && nj > 0 && ni < N && nj < N ? City.lightState(ax, City.sigT) : 2; if (lit === 0) stop = true; else if (lit === 1) stop = ds > c.v * c.v / 8 || c.mv !== 0; else if (ds < 14) { if (occ0[nn * 2 + (1 - ax)]) stop = true; if (c.mv === -1 && oncoming(c, ni, nj)) stop = true; if (!stop && c.exitBlock) stop = true; }
      if (panicT > 0 && c.scare > 0) stop = false; if (shut && shut(ni, nj)) stop = true; if (stop && ds < gap) { gap = Math.max(0.05, ds + 1.6); vl = 0; }
    }
    let v0 = c.v0 * (c.yl ? 0.5 : c.scare > 0 ? 1.7 : 1); if (c.mv !== 0 && c.u > 70) v0 = Math.min(v0, Math.max(c.mv === 1 ? 5.6 : 7.4, (STOP - c.u) * 0.42 + 5)); const s = 2.4 + c.v * 1.05 + Math.max(0, c.v * (c.v - vl) / 5.4); let a = 2.6 * (1 - Math.pow(c.v / v0, 4) - Math.pow(s / Math.max(0.3, gap), 2)); a = clamp(a, -9, 2.6); if (gap < 0.4) a = -20; c.acc = a; c.v = Math.max(0, c.v + a * dt); if (c.scare > 0) c.scare -= dt; c.br = a < -0.7 || c.v < 0.4 ? 1 : 0;
    if (c.v < 0.3 && c.ob < 6) { c.wait += dt; if (c.wait > 2.4 && c.obP && Math.random() < dt * 0.6 && c.dist < 40) Sfx.horn(0.35, t.m > 5000 ? 0.62 : 1.25); } else c.wait = 0;
    /* şerit değiştirme: ara sıra ya da önü kapalıysa */
    if ((c.wait > 1.5 || (c.u > 22 && c.u < 58 && Math.random() < dt * 0.05)) && c.u < 80 && t.hl < 5 && !c.chg) { const o = 1 - c.ln, L = lanes.get(key(c.i, c.j, c.d, o)); let ok = true; if (L) for (const q of L) if (Math.abs(q.u - c.u) < t.hl + q.t.hl + 5) { ok = false; break; } if (ok) { c.ln = o; c.chg = 1.6; plan(c); } }
    if (c.chg > 0) c.chg -= dt; const of = c.off, dg = c.dodge; c.off += clamp(LANE[c.ln] - c.off, -1.9 * dt, 1.9 * dt) * Math.min(1, c.v / 4 + (c.wait > 1.5 ? 0.5 : 0)); c.dodge = damp(c.dodge, c.dT || 0, 4, dt); c.offV = damp(c.offV || 0, (c.off + c.dodge - of - dg) / Math.max(dt, 1e-3), 6, dt); if (c.wait > 1.5 && Math.abs(LANE[c.ln] - c.off) > 0.3) c.v = Math.max(c.v, 1.6);
    c.u += c.v * dt; if (c.u > PITCH - 16) occ[nn * 2 + ax] = 1; if (c.u < 16) occ[(c.j * (N + 1) + c.i) * 2 + ax] = 1;
    if (c.mv !== 0 && c.u >= PITCH - TURN) { const d2 = (c.d + (c.mv === 1 ? 1 : 3)) % 4, off = LANE[c.ln], rx = -DZ[c.d], rz = DX[c.d], cx = -HALF + ni * PITCH, cz = -HALF + nj * PITCH; c.R = c.mv === 1 ? TURN - off : TURN + off; c.d2 = d2; c.ax = cx - DX[c.d] * TURN + rx * off; c.az = cz - DZ[c.d] * TURN + rz * off; c.ni = ni; c.nj = nj; c.nk = nn * 2 + ax; c.th = (c.u - PITCH + TURN) / c.R; c.turn = 1; }
    else if (c.u >= PITCH) { c.u -= PITCH; c.i = ni; c.j = nj; plan(c); if (c.mv === 9 || !nodeOk(c.i + DX[c.d], c.j + DZ[c.d])) c.gone = true; } place(c);
  }
  function oncoming(c, ni, nj) { const d = (c.d + 2) % 4, i = ni + DX[c.d], j = nj + DZ[c.d]; if (!nodeOk(i, j)) return false; for (let l = 0; l < 2; l++) { const L = lanes.get(key(i, j, d, l)); if (L) for (const q of L) if (q.u > 58 && q.mv !== -1 && (q.v > 1.5 || q.u < STOP - 6)) return true; } return false; }
  const occ0 = new Uint8Array(occ.length);
  function bucket() {
    for (const a of lanes.values()) { a.length = 0; pool.push(a); } lanes.clear(); for (const c of live) if (c.st === 'drive' && !c.turn) { const k = key(c.i, c.j, c.d, c.ln); let a = lanes.get(k); if (!a) lanes.set(k, a = pool.pop() || []); a.push(c); }
    for (const a of lanes.values()) if (a.length > 1) a.sort((p, q) => q.u - p.u);
    for (const a of lanes.values()) for (let n = 0; n < a.length; n++) { const c = a[n]; c.lead = null; c.leadN = false; c.exitBlock = false; if (n > 0) c.lead = a[n - 1]; else if (c.u > 45 && c.mv === 0) { const L = lanes.get(key(c.i + DX[c.d], c.j + DZ[c.d], c.d, c.ln)); if (L && L.length) { const q = L[L.length - 1]; c.lead = q; c.leadN = true; if (q.u < 24 + c.t.hl * 2 && q.v < 3) c.exitBlock = true; } } else if (c.u > 90 && c.mv && c.mv !== 9) { const d2 = (c.d + (c.mv === 1 ? 1 : 3)) % 4, L = lanes.get(key(c.i + DX[c.d], c.j + DZ[c.d], d2, c.ln)); if (L && L.length && L[L.length - 1].u < TURN + 6 + c.t.hl * 2) c.exitBlock = true; } }
  }
  /* Şeritteki engeller: oyuncunun makinesi ve kaza yapmış araçlar */
  const odd = [], foes = []; function survey() { odd.length = foes.length = 0; for (const c of live) if (c.st !== 'drive' || c.turn) odd.push(c); for (const e of World.ents) if (e.alive && (e.kind === 'truck' || e.kind === 'armor')) foes.push(e); }
  function obstacles(c) {
    c.ob = 1e3; c.obv = 0; c.obP = false; c.dT = 0; c.yl = c.dist < 330 && ((Chase.S.on && Chase.siren(c.x, c.z)) || (Polis.loud && Polis.yields(c.x, c.z))); if (c.yl) c.dT = c.ln ? 0.7 : 1.6; if (c.dist > 170) return; const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx, P = Player;
    if (P.alive && P.agl < 7 && World.active && P.form !== 4 && P.form !== 5) { const dx = P.x - c.x, dz = P.z - c.z, f = dx * fx + dz * fz, s = dx * rx + dz * rz, hw = pw(), pf = Math.abs(P.fx * fx + P.fz * fz), hl = lerp(hw, pl(), pf), sw = lerp(pl(), hw, pf); if (f > 0 && f < 46 && Math.abs(s) < c.t.hw + sw + 0.5) { c.ob = Math.max(0, f - c.t.hl - hl); c.obv = P.vx * fx + P.vz * fz; c.obP = true; if (c.obv < -6 && f < 40) c.dT = s > 0 ? -1.9 : 1.9; } }
    if (Wreck.any) { const d = Wreck.block(c.x, c.z, fx, fz) - c.t.hl; if (d < c.ob) { c.ob = Math.max(0, d); c.obv = 0; } }
    for (const o of foes) { const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 1600) continue; const f = dx * fx + dz * fz, s = dx * rx + dz * rz; if (f > 0 && Math.abs(s) < c.t.hw + 2) { const d = Math.max(0, f - c.t.hl - 3.4); if (d < c.ob) { c.ob = d; c.obv = 0; c.obP = false; } } }
    for (const o of odd) if (o !== c && o.y < 3 && !(o.turn && (o.d !== c.d || (c.turn && o.th <= c.th)))) { const dx = o.x - c.x, dz = o.z - c.z; if (dx * dx + dz * dz > 1600) continue; const f = dx * fx + dz * fz, s = dx * rx + dz * rz; if (f > 0 && Math.abs(s) < c.t.hw + o.t.hw + 0.5) { const d = Math.max(0, f - c.t.hl - o.t.hl * 0.8); if (d < c.ob) { c.ob = d; c.obv = 0; c.obP = false; } } }
  }
  const pl = () => { const F = Forms.impl[Player.form]; return F ? (F.hl || Math.min(4.2, (F.size || 2) * 1.35)) : 8; }, pw = () => { const F = Forms.impl[Player.form]; return F ? Math.min(2.6, F.size || 1.2) : 4.5; };

  const TIER = { ultra: [230, 620, 1400, 140], high: [170, 520, 1000, 110], medium: [100, 420, 640, 75], low: [54, 330, 380, 50] };
  const SM = { medium: [64, 320, 420, 42], low: [46, 280, 300, 34] }, EC = [1, 0.8, 0.6, 0.45]; let ecoC = null, ecoK = '';      // telefon: daha az araç, ayrıntılı model yalnız yakında
  function conf() { if (!Gfx.small) return TIER[Gfx.quality] || TIER.high; const k = Gfx.quality + (Gfx.eco || 0); if (k !== ecoK) { ecoK = k; const e = EC[Gfx.eco || 0]; ecoC = (SM[Gfx.quality] || SM.medium).map((v, i) => Math.round(i === 1 ? v : v * e)); } return ecoC; }
  function spawn(c, first, R) {
    const P = Player, sp = Math.hypot(P.vx, P.vz), rin = first ? 24 : Math.min(R * 0.55, 190), fw = Math.atan2(P.vx, P.vz), a = sp > 45 && !first ? fw + rnd(-1.5, 1.5) : rnd(0, TAU), r = Math.sqrt(rnd(rin * rin, R * R)), x = P.x + Math.sin(a) * r, z = P.z + Math.cos(a) * r; if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4) return false;
    const ns = Math.random() < 0.5, d = ns ? (Math.random() < 0.5 ? 0 : 2) : (Math.random() < 0.5 ? 1 : 3); let i, j, u; if (ns) { i = Math.round((x + HALF) / PITCH); const q = (z + HALF) / PITCH, f = Math.floor(q); j = d === 0 ? f + 1 : f; u = d === 0 ? (f + 1 - q) * PITCH : (q - f) * PITCH; } else { j = Math.round((z + HALF) / PITCH); const q = (x + HALF) / PITCH, f = Math.floor(q); i = d === 1 ? f : f + 1; u = d === 1 ? (q - f) * PITCH : (f + 1 - q) * PITCH; }
    if (i < 1 || j < 1 || i >= N || j >= N || !nodeOk(i + DX[d], j + DZ[d]) || (shut && shut(i, j))) return false; u = clamp(u, 20, 96); const ln = Math.random() < 0.5 ? 0 : 1, L = lanes.get(key(i, j, d, ln)); if (L) for (const q of L) if (Math.abs(q.u - u) < 15) return false;
    c.i = i; c.j = j; c.d = d; c.u = u; c.ln = ln; c.off = LANE[ln]; c.v0 = rnd(11, 15.5) * c.t.v; c.v = c.v0 * 0.8; c.turn = 0; c.st = 'drive'; c.gone = false; c.dodge = 0; c.wait = 0; c.scare = 0; c.haz = 0; c.chg = 0; c.st2 = 0; c.y = 0; c.pit = c.rol = 0; c.grow = first ? 1 : 0; plan(c); if (c.mv === 9) return false; place(c); { const k = key(i, j, d, ln); let q = lanes.get(k); if (!q) lanes.set(k, q = pool.pop() || []); q.push(c); } return true;
  }
  /* Serbest dolaşmada trafiğin birkaç aracı devriyedir */
  let cops = 0; const kind = () => (cops < Polis.want() ? (cops++, Math.random() < 0.6 ? 'polis' : 'polisS') : pick());
  function pick() { const r = Math.random(); return r < 0.3 ? 'sedan' : r < 0.52 ? 'hatch' : r < 0.72 ? 'suv' : r < 0.8 ? 'van' : r < 0.92 ? 'taxi' : r < 0.965 ? 'bus' : 'truck'; }
  const BUSC = ['#c8472e', '#2f6fa8', '#e2b33a', '#3b8a62'].map(lin), TAXI = lin('#f0b414');

  /* ---------------- serbest fizik ---------------- */
  /* Aracı şeritten koparır: bundan sonra katı cisim */
  function loosen(c, vx, vy, vz) {
    if (c.st === 'park') { const i = c.cell.indexOf(c); if (i >= 0) c.cell.splice(i, 1); dirtyPark = true; live.push(c); left.push([c.t.name, c.col, c.x, c.z, c.yaw, c.cell]); }
    if (c.st !== 'loose') { if (c.st === 'drive') { c.vx = -Math.sin(c.yaw) * c.v; c.vz = -Math.cos(c.yaw) * c.v; } else c.vx = c.vz = 0; c.vy = 0; if (!c.q) { c.q = new THREE.Quaternion(); c.w = new THREE.Vector3(); } if (c.st !== 'still') { _e.set(c.pit, c.yaw, c.rol); c.q.setFromEuler(_e); c.cg = c.t.h * 0.36; c.y += c.cg; } c.w.set(0, 0, 0); c.st = 'loose'; c.sleep = 0; c.haz = 1; c.v = 0; c.turn = 0; }
    c.vx += vx || 0; c.vy += vy || 0; c.vz += vz || 0; c.sleep = 0; return c;
  }
  function kick(c, px, py, pz, jx, jy, jz) {                                 // noktaya itme (kg·m/s)
    const m = c.t.m; c.vx += jx / m; c.vy += jy / m; c.vz += jz / m; _r.set(px - c.x, py - c.y, pz - c.z); _j.set(jx, jy, jz); _r.cross(_j); _q2.copy(c.q).invert(); _r.applyQuaternion(_q2); const L = c.t.hl; _r.x /= m * L * L * 0.36; _r.y /= m * L * L * 0.38; _r.z /= m * c.t.hw * c.t.hw * 0.9; _r.applyQuaternion(c.q); c.w.add(_r); const wl = c.w.length(); if (wl > 9) c.w.multiplyScalar(9 / wl); c.sleep = 0;
  }
  const PT = []; for (const s of [-1, 1]) for (const f of [-1, 1]) { PT.push([s * 0.9, 0, f * 0.62], [s, 0.25, f], [s * 0.78, 1, f * 0.42]); }
  function stepLoose(c, dt) {
    const t = c.t; if (c.wind > 0) c.wind -= dt; if (c.lift > 0) { c.lift -= dt; c.vx = c.vy = c.vz = 0; c.lx = c.lx || 0; if (c.hang) { _e.set(0, c.yaw, 0); c.q.setFromEuler(_e).premultiply(c.hang); } else { _e.set(Math.sin(time * 1.3 + c.spin) * 0.3, c.yaw, Math.sin(time * 1.7 + c.spin) * 0.35); c.q.setFromEuler(_e); } c.sleep = 0; if (c.lift <= 0) { c.vx = c.lx || 0; c.vz = c.lz || 0; c.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); } return; }
    const n = c.vy < -15 || c.vx * c.vx + c.vz * c.vz > 300 ? 3 : 2, h = dt / n; let hitv = 0; for (let s = 0; s < n; s++) {
      c.vy -= G * h; c.x += c.vx * h; c.y += c.vy * h; c.z += c.vz * h; const wl = c.w.length(); if (wl > 1e-4) { _q.setFromAxisAngle(_v.copy(c.w).multiplyScalar(1 / wl), wl * h); c.q.premultiply(_q).normalize(); } c.w.multiplyScalar(Math.exp(-0.5 * h)); let deep = 0;
      for (const p of PT) { _v.set(p[0] * t.hw, p[1] * t.h * (1 - c.flat * 0.6) - c.cg, p[2] * t.hl).applyQuaternion(c.q); const px = c.x + _v.x, py = c.y + _v.y, pz = c.z + _v.z, g = City.floorAt(px, pz, py + 0.4), d = g - py; if (d <= 0 || d > 2.2) continue; if (g <= WATER_Y + 0.1) continue; deep = Math.max(deep, d); _w.copy(c.w).cross(_v); const vx = c.vx + _w.x, vy = c.vy + _w.y, vz = c.vz + _w.z; const rr = (_v.x * _v.x + _v.z * _v.z), me = t.m / (1 + rr / (t.hl * t.hl * 0.42)), jn = Math.max(0, -vy * 1.12 + Math.min(1.5, d * 7)) * me * 0.42; if (-vy > hitv) hitv = -vy; const vt = Math.hypot(vx, vz), jf = vt > 0.02 ? Math.min(0.62 * jn, vt * me * 0.3) / vt : 0; kick(c, px, py, pz, -vx * jf, jn, -vz * jf); }
      if (deep > 0.02) { c.y += deep * 0.5; }
    }
    if (hitv > 5 && c.dist < 200) { Fx.sparks(c.x, c.y - 0.3, c.z, 5, false); Sfx.thud(clamp(hitv / 26, 0.1, 0.8) * clamp(1 - c.dist / 200, 0, 1)); if (hitv > 8) harm(c, (hitv - 8) * 5); }
    /* binalar, ağaçlar */
    const sp = Math.hypot(c.vx, c.vz); if (sp > 0.5) for (const k of [-0.6, 0.6]) { _v.set(0, 0.3, k * t.hl).applyQuaternion(c.q); const x = c.x + _v.x, y = c.y + _v.y, z = c.z + _v.z, b = Forms.pushOut(x, y, z, t.hw); if (b && b.ny < 0.7) { c.x += b.nx * b.d; c.z += b.nz * b.d; const vn = c.vx * b.nx + c.vz * b.nz; if (vn < 0) { kick(c, x - b.nx * t.hw, y, z - b.nz * t.hw, -b.nx * vn * 1.25 * t.m, 0, -b.nz * vn * 1.25 * t.m); if (vn < -6) { harm(c, -vn * 3); if (b.b && !(c.wind > 0)) World.hurtBuilding(b.b, -vn * t.m * 0.0012); Fx.debris(x, y, z, 3, 8, [0.2, 0.2, 0.22], 0.4); } } } if (sp > 4) City.smashNear(x, z, t.hw, (o) => { if (!o.dead && sp > (o.hold || 5)) { City.breakIt(o, c.vx, c.vz); c.vx *= 0.9; c.vz *= 0.9; } }); }
    /* öbür araçlara çarpma */
    if (sp > 2) near(c.x, c.z, t.hl + 6, (o) => { if (o === c || o.lift > 0 || Math.abs(o.y - c.y) > 2.2) return; const h = sat(c, o); if (!h) return; c.x += h.nx * h.d * 0.5; c.z += h.nz * h.d * 0.5; const ov = vel(o), vn = (c.vx - ov[0]) * h.nx + (c.vz - ov[1]) * h.nz; if (vn < -1) { const m2 = o.t.m, j = -vn * 1.2 * t.m * m2 / (t.m + m2); loosen(o); if (c.wind > 0) o.wind = Math.max(o.wind || 0, 4); kick(c, h.px, c.y, h.pz, h.nx * j, 0, h.nz * j); kick(o, h.px, o.y, h.pz, -h.nx * j, 0, -h.nz * j); if (vn < -6) { harm(c, -vn * 2.4); harm(o, -vn * 2.4); Fx.sparks(h.px, c.y, h.pz, 6, false); Sfx.thud(clamp(-vn / 24, 0.1, 0.7) * clamp(1 - c.dist / 200, 0, 1)); } } });
    if (c.y < WATER_Y + 0.6 && !City.isLand(c.x, c.z)) { if (!c.wet) { c.wet = true; Fx.splash(c.x, c.z, 1.6); } c.vy = Math.max(c.vy, -2.4); c.vx *= 0.96; c.vz *= 0.96; if (c.y < WATER_Y - 7) c.gone = true; }
    const F = c.w.lengthSq() + c.vx * c.vx + c.vy * c.vy + c.vz * c.vz; if (F < 0.3) { c.sleep += dt; if (c.sleep > 0.5) { c.st = 'still'; c.vx = c.vy = c.vz = 0; c.w.set(0, 0, 0); } } else c.sleep = 0; _v.set(0, 0, -1).applyQuaternion(c.q); c.yaw = Math.atan2(-_v.x, -_v.z);
  }
  const VV = [0, 0]; function vel(o) { if (o.st === 'drive') { VV[0] = -Math.sin(o.yaw) * o.v; VV[1] = -Math.cos(o.yaw) * o.v; } else { VV[0] = o.vx || 0; VV[1] = o.vz || 0; } return VV; }
  /* İki dikdörtgenin (kuş bakışı) çakışması: n, b'den a'ya; p temas noktası */
  const H = { nx: 0, nz: 0, d: 0, px: 0, pz: 0 }, OB = { x: 0, z: 0, yaw: 0, t: { hw: 1, hl: 2 } };
  function sat(a, b) {
    const af = [-Math.sin(a.yaw), -Math.cos(a.yaw)], bf = [-Math.sin(b.yaw), -Math.cos(b.yaw)], dx = a.x - b.x, dz = a.z - b.z, axes = [[af[0], af[1]], [-af[1], af[0]], [bf[0], bf[1]], [-bf[1], bf[0]]]; let best = 1e9, bi = 0, bs = 1;
    for (let i = 0; i < 4; i++) { const n = axes[i], pr = (f, t) => Math.abs(f[0] * n[0] + f[1] * n[1]) * t.hl + Math.abs(-f[1] * n[0] + f[0] * n[1]) * t.hw, d = dx * n[0] + dz * n[1], o = pr(af, a.t) + pr(bf, b.t) - Math.abs(d); if (o <= 0) return null; if (o < best) { best = o; bi = i; bs = d < 0 ? -1 : 1; } }
    const nx = axes[bi][0] * bs, nz = axes[bi][1] * bs, own = bi < 2, o = own ? b : a, f = own ? bf : af, sg = own ? 1 : -1; let sx = 0, sz = 0, wt = 0, top = -1e9; const pts = []; for (const s of [-1, 1]) for (const k of [-1, 1]) { const x = o.x + f[0] * k * o.t.hl - f[1] * s * o.t.hw, z = o.z + f[1] * k * o.t.hl + f[0] * s * o.t.hw, q = (x * nx + z * nz) * sg; pts.push([x, z, q]); if (q > top) top = q; } for (const p of pts) if (p[2] > top - 0.12) { sx += p[0]; sz += p[1]; wt++; }
    H.nx = nx; H.nz = nz; H.d = best; H.px = sx / wt; H.pz = sz / wt; return H;
  }

  /* ---------------- hasar ---------------- */
  function near(x, z, r, fn) {
    for (let i = live.length - 1; i >= 0; i--) { const c = live[i]; if (!c) continue; const dx = c.x - x, dz = c.z - z, q = r + c.t.hl; if (dx * dx + dz * dz < q * q) fn(c); }
    if (!(Math.abs(x) < 3e4 && Math.abs(z) < 3e4)) return; const i0 = Math.floor((x - r + 2995) / CELL), i1 = Math.floor((x + r + 3005) / CELL), j0 = Math.floor((z - r + 2995) / CELL), j1 = Math.floor((z + r + 3005) / CELL); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = cells.get(i * 512 + j); if (a) for (let n = a.length - 1; n >= 0; n--) { const c = a[n]; if (!c) continue; const dx = c.x - x, dz = c.z - z, q = r + c.t.hl; if (dx * dx + dz * dz < q * q) fn(c); } }
  }
  function harm(c, d) { if (c.dead || c.lift > 0) return; c.hp -= d; c.far = World.ghosted || c.wind > 0; if (c.hp <= 0 && c.fire <= 0) { loosen(c); c.fire = rnd(1.4, 2.8); } }
  function boom(c) {
    c.dead = true; c.fire = 0; c.haz = 0; c.col = CHAR; c.smoke = 9; if (c.t.base) c.t = T[c.t.base]; const x = c.x, y = c.y, z = c.z, big = c.t.m > 5000 ? 1.5 : 1; loosen(c); c.vy += rnd(5, 9) / Math.sqrt(big); c.vx += rnd(-2, 2); c.vz += rnd(-2, 2); c.w.set(rnd(-4, 4), rnd(-2, 2), rnd(-4, 4)); if (c.far) World.ghost(OTHER); World.explode(x, y + 0.3, z, 7 * big, 60 * big, 0.95 * big, true); World.ghost(null); Fx.debris(x, y + 1, z, 6, 14, [0.12, 0.12, 0.13], 0.6);
    if (World.active && Player.alive && !c.far && !World.calm) { const p = c.t.m > 5000 ? 60 : 25; Hud.popup(x, y + 3, z, '+' + p, TR[c.t.name] || 'OTOMOBİL'); World.points ? World.points(p) : World.bonus(p); Chase.crime(0.24); } else if (World.calm && !c.far) Chase.crime(c.t.base ? 0.5 : 0.24); count++;
  }
  const CHAR = [0.012, 0.012, 0.013], OTHER = {};      // OTHER: aracı başka bir oyuncu patlattı
  function blast(x, y, z, rad, dmg) {
    if (!ready || y > 26) return; const R = Math.max(5, rad) + 2; near(x, z, R, (c) => { if (c.lift > 0) return; const dx = c.x - x, dz = c.z - z, dy = (c.st === 'loose' || c.st === 'still' ? c.y : c.y + 0.6) - y, d = Math.hypot(dx, dy, dz), k = clamp(1 - (d - c.t.hw) / R, 0, 1); if (k <= 0.05) return; const f = Math.min(1, dmg / 160) * k * 1500 / (c.t.m + 200), l = Math.hypot(dx, dz) || 1; if (f * 15 > 1.2) { loosen(c); const j = c.t.m * f * 15; kick(c, c.x - dx / l * c.t.hw * 0.8 + rnd(-0.6, 0.6), c.y - 0.3, c.z - dz / l * c.t.hw * 0.8 + rnd(-0.6, 0.6), dx / l * j, j * 0.75, dz / l * j); } harm(c, dmg * 0.8 * k); });
    if (dmg > 40) { panicT = 6; for (const c of live) if (c.st === 'drive' && Math.abs(c.x - x) + Math.abs(c.z - z) < 130) c.scare = 5 + Math.random() * 3; }
  }
  function shot(x0, y0, z0, x1, y1, z1, dmg) {                               // mermi parçası ↔ araç kutusu
    if (!ready || Math.min(y0, y1) > 4.5) return false; let hit = null, ht = 2; const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = Math.hypot(x1 - x0, z1 - z0) / 2 + 1; if (r > 700) return false;
    near(mx, mz, r, (c) => { if (c.lift > 0) return; const s = Math.sin(c.yaw), k = Math.cos(c.yaw), by = c.st === 'loose' || c.st === 'still' ? c.y - c.cg : c.y, L = (x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * k - dz * s, dx * s + dz * k]; }, a = L(x0, z0), b = L(x1, z1); let t0 = 0, t1 = 1; const sl = (p, q, lo, hi) => { const d = q - p; if (Math.abs(d) < 1e-6) return p >= lo && p <= hi; let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const w = u; u = v; v = w; } t0 = Math.max(t0, u); t1 = Math.min(t1, v); return t0 <= t1; }; if (sl(a[0], b[0], -c.t.hw, c.t.hw) && sl(y0, y1, by, by + c.t.h) && sl(a[1], b[1], -c.t.hl, c.t.hl) && t0 < ht) { ht = t0; hit = c; } });
    if (!hit) return false; const x = lerp(x0, x1, ht), y = lerp(y0, y1, ht), z = lerp(z0, z1, ht); Fx.sparks(x, y, z, 3, false); harm(hit, dmg); if (hit.st === 'drive') { hit.scare = 6; panicT = 6; } return true;
  }
  function burn(x, y, z, dx, dy, dz, len, cos, dmg) { near(x + dx * len * 0.5, z + dz * len * 0.5, len * 0.5 + 1, (c) => { const ex = c.x - x, ey = c.y + 0.6 - y, ez = c.z - z, d = Math.hypot(ex, ey, ez); if (d < len + 2 && (d < 4 || (ex * dx + ey * dy + ez * dz) / d > cos - 1.8 / d)) harm(c, dmg); }); }
  /* Palet ya da dev ayak: araç yassılır */
  function crush(x, y, z, fx, fz, hw, hl, vx, vz) {
    if (!ready || y > 4) return 0; let up = 0; OB.x = x; OB.z = z; OB.yaw = Math.atan2(-fx, -fz); OB.t.hw = hw; OB.t.hl = hl; near(x, z, hl + 2, (c) => { if (c.lift > 0) return; const b = c.st === 'loose' || c.st === 'still' ? c.y - c.cg : c.y; if (b > y + 1.5) return; const h = sat(OB, c); if (!h) return; const k = clamp(h.d / 1.1, 0, 1); if (c.flat < 0.05) { loosen(c); Sfx.thud(0.7); Fx.debris(c.x, 0.9, c.z, 7, 7, [0.55, 0.62, 0.66], 0.28); if (!World.ghosted) Player.shake(0.25); if (!c.dead && World.active && !World.ghosted) { Hud.popup(c.x, 3, c.z, '+15', 'EZİLDİ'); World.points ? World.points(15) : World.bonus(15); Chase.crime(0.25); } c.haz = 0; c.dead = true; c.smoke = 3; } if (c.flat < k) { c.flat = Math.min(1, Math.max(c.flat, k)); if (Math.random() < 0.3) Fx.sparks(c.x, 0.6, c.z, 4, false); } c.vx = vx * 0.15; c.vz = vz * 0.15; c.w.multiplyScalar(0.5); up = Math.max(up, k * c.t.h * 0.3); }); return up;
  }
  /* Oyuncunun arabası ↔ trafik: iki yanlı itme */
  function bump(x, y, z, fx, fz, hw, hl, v, M, cb) {
    if (!ready || y > 5) return; OB.x = x; OB.z = z; OB.yaw = Math.atan2(-fx, -fz); OB.t.hw = hw; OB.t.hl = hl; near(x, z, hl + 1, (c) => {
      if (c.lift > 0) return; const lo = c.st === 'loose' || c.st === 'still', b = lo ? c.y - c.cg : c.y; if (y - 0.45 > b + c.t.h * (1 - c.flat * 0.68) || y + 0.9 < b) return; OB.x = x; OB.z = z; const h = sat(OB, c); if (!h) return; const nx = h.nx, nz = h.nz, px = h.px, pz = h.pz, d = Math.min(h.d, 0.6), m2 = c.t.m, sh = m2 / (M + m2), ov = vel(c), ux = ov[0], uz = ov[1], vi = cb(nx, nz, px, pz, d * sh, ux, uz, sh);
      if (vi > 0.8 || lo) { loosen(c); if (vi > 0) { const j = vi * 1.25 * M * sh; kick(c, px, c.y + (vi > 9 ? -0.25 : 0), pz, -nx * j, vi > 9 ? j * 0.1 : 0, -nz * j); } c.x -= nx * d * (1 - sh); c.z -= nz * d * (1 - sh); if (vi > 2.5) { Sfx.thud(clamp(vi / 22, 0.1, 1)); Player.shake(clamp(vi / 24, 0.05, 0.9)); Pads.rumble(clamp(vi / 16, 0.2, 1), 0.6, 160); Ffb.hit(clamp(vi / 15, 0.15, 1), nx * Player.right.x + nz * Player.right.z); Fx.sparks(px, y, pz, 5, false); if (vi > 7) { Chase.crime(0.1); harm(c, vi * 3.2); Player.damage((vi - 7) * 0.45, px, y, pz); Fx.debris(px, y + 0.3, pz, 5, 9, [0.5, 0.55, 0.6], 0.25); if (vi > 12 && Math.random() < 0.4) Sfx.horn(0.3, 1.2); } } } else c.scare = 2;
    });
  }
  /* Takipçi araç ↔ trafik. hit(nx, nz, px, pz, derinlik, hız, pay) */
  function shove(o, hw, hl, M, hit) {
    if (!ready || o.y > 5) return; near(o.x, o.z, hl + 1, (c) => {
      if (c.lift > 0) return; const lo = c.st === 'loose' || c.st === 'still', b = lo ? c.y - c.cg : c.y; if (Math.abs(b - o.y) > 1.7) return; OB.x = o.x; OB.z = o.z; OB.yaw = o.yaw; OB.t.hw = hw; OB.t.hl = hl; const h = sat(OB, c); if (!h) return;
      const nx = h.nx, nz = h.nz, px = h.px, pz = h.pz, d = Math.min(h.d, 0.6), m2 = c.t.m, sh = m2 / (M + m2), ov = vel(c), vn = Math.max(0, -((o.vx - ov[0]) * nx + (o.vz - ov[1]) * nz)); hit(nx, nz, px, pz, d * sh, vn, sh);
      if (vn > 0.8 || lo) { loosen(c); const j = vn * 1.25 * M * sh; kick(c, px, c.y + (vn > 9 ? -0.25 : 0), pz, -nx * j, vn > 9 ? j * 0.1 : 0, -nz * j); c.x -= nx * d * (1 - sh); c.z -= nz * d * (1 - sh); if (vn > 7) harm(c, vn * 3); } else c.scare = 2;
    });
  }
  /* Yanmış enkaz: savrulup sokakta kalır */
  function hulk(x, y, z, yaw, vx, vz, w, name) { if (!ready) return; const c = mk(name || 'suv', CHAR); c.x = x; c.y = y; c.z = z; c.yaw = yaw; live.push(c); loosen(c, vx, 6, vz); c.w.set(rnd(-3, 3), clamp(w, -5, 5), rnd(-3, 3)); c.dead = true; c.hp = 0; c.haz = 0; c.smoke = 14; }
  function grab(x, z, rad) { let best = null, bd = 1e9; near(x, z, rad, (c) => { if (c.lift > 0 || c.t.hl > 5) return; const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < bd && d < rad * rad) { bd = d; best = c; } }); if (!best) return null; loosen(best); best.lift = 0.12; best.y += 0.3; best.haz = 1; return best; }
  /* Mıknatıs: (x, z) altındaki, çatısı y'ye yakın araç */
  function under(x, z, rad, y, dy) { let b = null, bd = 1e9; near(x, z, rad, (c) => { if (c.lift > 0 || c.t.hl > 5 || c.fire > 0) return; const d = Math.hypot(c.x - x, c.z - z), h = y - (c.st === 'loose' || c.st === 'still' ? c.y - (c.cg || 0) : c.y) - c.t.h; if (d > rad || h > dy || h < -2 || d > bd) return; bd = d; b = c; }); if (b) { loosen(b); b.haz = 1; } return b; }
  function absorb(c) { const i = live.indexOf(c); if (i >= 0) live.splice(i, 1); c.alive = false; if (World.active && !World.calm) { Hud.popup(c.x, c.y, c.z, '+60', (TR[c.t.name] || 'OTOMOBİL') + ' YUTULDU'); World.points ? World.points(60) : World.bonus(60); } else if (World.calm) Chase.crime(0.3); }

  /* ---------------- güncelleme ---------------- */
  function update(dt) {
    if (!ready || dt <= 0) return; time += dt; panicT = Math.max(0, panicT - dt); const P = Player, K = conf(), R = K[1] * (P.y > 120 ? 1.25 : 1), want = inCity(P.x, P.z) ? K[0] : Math.round(K[0] * 0.5); let moving = 0; cops = 0; for (const c of live) if (c.t.cop && c.st === 'drive' && !c.dead) cops++; bucket(); survey(); occ0.set(occ); occ.fill(0);
    for (const e of foes) if (Math.hypot(e.x - P.x, e.z - P.z) < 420) near(e.x, e.z, 0.6, (c) => { if (c.lift > 0 || c.st === 'still' && c.dead) return; const dx = c.x - e.x, dz = c.z - e.z, l = Math.hypot(dx, dz) || 1; if (l > c.t.hl + 1.4) return; loosen(c); kick(c, c.x - dx / l, c.y, c.z - dz / l, dx / l * c.t.m * 3.4, c.t.m * 0.8, dz / l * c.t.m * 3.4); harm(c, 6); });
    for (let i = live.length - 1; i >= 0; i--) {
      const c = live[i]; if (!c) continue; c.dist = Math.hypot(c.x - P.x, c.z - P.z); if (c.grow < 1) c.grow = Math.min(1, c.grow + dt * 3);
      if (c.st === 'drive') { obstacles(c); drive(c, dt); moving++; c.spin += c.v * dt / c.t.r; c.pit = damp(c.pit, clamp((c.acc || 0) * 0.0045, -0.035, 0.02), 7, dt); if (c.dist > R + 90 || c.gone) { if (spawnT < 24 && spawn(c, false, R)) { spawnT++; if (c.t.cop) cops--; const n = kind(); c.t = T[n]; c.hp = c.t.hp; paint(c, n); } else { live.splice(i, 1); } } continue; }
      if (c.st === 'loose') stepLoose(c, dt); if (c.fire > 0) { c.fire -= dt; if (Math.random() < dt * 40) { const a = Math.random() * TAU; Gfx.fire.emit(c.x + Math.cos(a) * 0.5, c.y + 0.5, c.z + Math.sin(a) * 0.8, 0, 2.4, 0, 0.5, 1.5, 0.4, 5, 2.2, 0.6, 0.9, 1, 2); Gfx.smoke.emit(c.x, c.y + 1, c.z, rnd(-0.4, 0.4), 3, rnd(-0.4, 0.4), 1.8, 1.2, 3.6, 0.06, 0.06, 0.06, 0.5, 0.5, -0.6); } if (c.fire <= 0) boom(c); }
      if (c.smoke > 0 && c.dist < 420) { c.smoke -= dt; if (Math.random() < dt * 11) Gfx.smoke.emit(c.x, c.y + 0.7, c.z, rnd(-0.3, 0.3), 2.6, rnd(-0.3, 0.3), 2.6, 1.1, 4.2, 0.07, 0.07, 0.075, 0.42, 0.4, -0.5); } if (c.gone || (c.st === 'still' && c.dist > R + 120) || (c.dist > R + 400)) live.splice(i, 1);
    }
    spawnT = 0; let tries = 40; while (moving < want && tries-- > 0) { const n0 = cops, n = kind(), c = mk(n); paint(c, n); if (spawn(c, World.S && World.S.time < 1.5 || moving < want * 0.3, R)) { live.push(c); moving++; } else cops = n0; }
    let loose = 0; for (const c of live) if (c.st !== 'drive') loose++; if (loose > 90) { let far = null, fd = 0; for (const c of live) if (c.st === 'still' && c.dist > fd) { fd = c.dist; far = c; } if (far) live.splice(live.indexOf(far), 1); }
  }
  const inCity = (x, z) => Math.abs(x) < HALF + 200 && Math.abs(z) < HALF + 200;
  function paint(c, n) { c.col = T[n].cop ? WHITE : n === 'taxi' ? TAXI : n === 'bus' ? BUSC[Math.floor(Math.random() * 4)] : City.PAL.car[Math.floor(Math.random() * City.PAL.car.length)]; }

  /* ---------------- çizim ---------------- */
  function push(m, mat, col, li) { const i = m.count; if (i >= m.instanceMatrix.count) return -1; mat.toArray(m.instanceMatrix.array, i * 16); if (col) { const a = m.instanceColor.array; a[i * 3] = col[0]; a[i * 3 + 1] = col[1]; a[i * 3 + 2] = col[2]; } if (li) { const a = m.geometry.attributes.iLite.array; a[i * 4] = li[0]; a[i * 4 + 1] = li[1]; a[i * 4 + 2] = li[2]; a[i * 4 + 3] = li[3]; } m.count++; return i; }
  const LI = [0, 0, 0, 0], OFFL = [0, 0, 0, 0]; let fn = 0;
  function draw() {
    if (!ready) return; const cam = Gfx.camera.position, K = conf(), nearR = K[3], night = Sky.st.night > 0.22, show = inCity(cam.x, cam.z) || cam.length() < 4200; group.visible = show; if (!show) return; parked(cam, K);
    for (const n of NAMES) { T[n].near.count = 0; T[n].far.count = 0; } wheels.count = 0; wheelsLo.count = 0; blob.count = 0; pools.count = 0; fn = 0; const blk = time % 0.8 < 0.42 ? 1 : 0;
    const one = (c) => {
      const t = c.t, dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 1.4e6) return; const loose = c.st === 'loose' || c.st === 'still', g = c.grow; if (loose) { _q.copy(c.q); _v.set(0, -c.cg, 0).applyQuaternion(_q); _p.set(c.x + _v.x, c.y + _v.y, c.z + _v.z); } else { _e.set(c.pit, c.yaw, c.rol); _q.setFromEuler(_e); _p.set(c.x, c.y, c.z); }
      _s.set(g * (1 + c.flat * 0.1), g * (1 - c.flat * 0.7), g * (1 + c.flat * 0.05)); _m.compose(_p, _q, _s); const on = !c.dead; LI[0] = on ? (night ? 1.1 : 0.28) : 0; LI[1] = on ? (c.br || loose ? 1 : night ? 0.32 : 0.04) : 0; LI[2] = 0; LI[3] = !on || !blk ? 0 : c.haz ? 1 : (c.mv === 1 && (c.u > 62 || c.turn)) || (c.chg > 0 && c.ln === 1) ? 2 : (c.mv === -1 && (c.u > 62 || c.turn)) || (c.chg > 0 && c.ln === 0) ? 3 : 0;
      if (d2 < nearR * nearR) { push(t.near, _m, c.col, LI); axle(c, t, d2); } else push(t.far, _m, c.col, LI);
      if (!loose && d2 < 90000) shade(c, t); if (night && on && !loose) { lights(c, t, d2, cam); }
    }; for (const c of live) one(c);
    /* takip modülünün polis ve kaçak araçları */
    for (const e of Chase.list) { const q = e.c, c = q.car; if (!c) continue; c.x = e.x; c.y = e.y; c.z = e.z; c.yaw = e.yaw; c.pit = q.pit; c.rol = q.rol; c.spin = q.wh * 0.37 / c.t.r; c.st2 = q.st; c.br = q.br; c.haz = q.dead ? 1 : 0; one(c); }
    /* tepe lambalarının parıltısı gündüz de görünür */
    { const G = Polis.glows, u = flare.userData; for (let k = 0; k < Polis.lit && fn < u.max; k++) { const q = G[k], i = fn++; u.pos.array[i * 3] = q[0]; u.pos.array[i * 3 + 1] = q[1]; u.pos.array[i * 3 + 2] = q[2]; u.col.array[i * 3] = q[3]; u.col.array[i * 3 + 1] = q[4]; u.col.array[i * 3 + 2] = q[5]; u.siz.array[i] = q[6]; } }
    for (const c of nearPark) { const dx = c.x - cam.x, dy = c.y - cam.y, dz = c.z - cam.z, d2 = dx * dx + dy * dy + dz * dz; if (c.st !== 'park') continue; _q.setFromAxisAngle(YA, c.yaw); _p.set(c.x, c.y, c.z); _s.set(1, 1, 1); _m.compose(_p, _q, _s); if (d2 < nearR * nearR) { push(c.t.near, _m, c.col, OFFL); axle(c, c.t, d2); } else push(c.t.far, _m, c.col, OFFL); shade(c, c.t); }
    for (const n of NAMES) for (const m of [T[n].near, T[n].far]) flush(m); flush(wheels); flush(wheelsLo); up(blob.instanceMatrix, blob.count); up(pools.instanceMatrix, pools.count); pools.visible = night; flare.visible = fn > 0; if (fn) { const u = flare.userData; flare.geometry.setDrawRange(0, fn); up(u.pos, fn); up(u.col, fn); up(u.siz, fn); flare.material.uniforms.uH.value = Gfx.renderer ? Gfx.renderer.domElement.height * 0.9 : 900; }
  }
  const YA = new THREE.Vector3(0, 1, 0), WM = new THREE.Matrix4(), WQ = new THREE.Quaternion(), WE = new THREE.Euler(0, 0, 0, 'YXZ'), WP = new THREE.Vector3(), WS = new THREE.Vector3(), RIM = [[0.62, 0.64, 0.66], [0.42, 0.44, 0.46], [0.09, 0.095, 0.1], [0.55, 0.56, 0.58], [0.2, 0.21, 0.225]];
  function flush(m) { if (!m.count && !m.userData.had) { m.visible = false; return; } m.visible = m.count > 0; m.userData.had = m.count > 0; up(m.instanceMatrix, m.count); up(m.instanceColor, m.count); up(m.geometry.attributes.iLite, m.count); }
  /* Yalnızca kullanılan örnekler ekran kartına gönderilir */
  function up(a, n) { if (!n) return; a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  function axle(c, t, d2) { if (c.flat > 0.35) return; const W = d2 < (Gfx.lite ? 400 : 3600) ? wheels : wheelsLo; for (let k = 0; k < 4; k++) { const s = k & 1 ? 1 : -1, f = k < 2, z = t.wz[f ? 0 : 1]; WP.set(s * t.wx, t.r, z); WE.set(s * -c.spin * 1, (s > 0 ? 0 : Math.PI) + (f ? (c.st2 || 0) : 0), 0); WQ.setFromEuler(WE); WS.set(t.ww, t.r, t.r); WM.compose(WP, WQ, WS).premultiply(_m); push(W, WM, RIM[(c.col[0] * 91 + c.col[2] * 57 + t.hl * 10 | 0) % 5], OFFL); } }
  function shade(c, t) { if (blob.count >= 700) return; WQ.setFromAxisAngle(YA, c.yaw); WP.set(c.x, c.y + 0.015, c.z); WS.set(t.hw * 2.7, 1, t.hl * 2.24); WM.compose(WP, WQ, WS); WM.toArray(blob.instanceMatrix.array, blob.count++ * 16); }
  function lights(c, t, d2, cam) {
    const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw); if (d2 < 60000 && pools.count < 220) { WQ.setFromAxisAngle(YA, c.yaw); WP.set(c.x + fx * (t.hl + 10.2), c.y + 0.03, c.z + fz * (t.hl + 10.2)); WS.set(9.6, 1, 21); WM.compose(WP, WQ, WS); WM.toArray(pools.instanceMatrix.array, pools.count++ * 16); }
    const dx = cam.x - c.x, dz = cam.z - c.z, l = Math.sqrt(d2) || 1, f = (dx * fx + dz * fz) / l, u = flare.userData, head = f > 0; const k = Math.abs(f), a = head ? k * k * 1.5 : k * (c.br ? 1.1 : 0.45), y = c.y + (t.h > 2.5 ? 0.8 : 0.66); for (const s of [-1, 1]) { if (fn >= u.max) return; const e = (head ? 1 : -1) * (t.hl + 0.05), i = fn++; u.pos.array[i * 3] = c.x + fx * e - fz * s * t.hw * 0.78; u.pos.array[i * 3 + 1] = y; u.pos.array[i * 3 + 2] = c.z + fz * e + fx * s * t.hw * 0.78; u.col.array[i * 3] = (head ? 2.4 : 2.2) * a; u.col.array[i * 3 + 1] = (head ? 2.2 : 0.12) * a; u.col.array[i * 3 + 2] = (head ? 1.8 : 0.05) * a; u.siz.array[i] = head ? 1.5 : 0.8; }
  }
  /* Park edenler: yakındakiler ayrıntılı, uzaktakiler toplu; yalnız oyuncu yer değiştirince yeniden dizilir */
  function parked(cam, K) {
    if (!dirtyPark && parkQ === Gfx.quality && Math.abs(cam.x - parkX) + Math.abs(cam.z - parkZ) < 26 && Math.abs(cam.y - parkY) < 40) return; dirtyPark = false; parkQ = Gfx.quality; parkX = cam.x; parkZ = cam.z; parkY = cam.y; nearPark.length = 0; const nr = K[3] + 30, R = K[2], cnt = { sedan: 0, hatch: 0, suv: 0, van: 0, polis: 0, polisS: 0 }; for (const n in cnt) T[n].park.count = 0; const cx = Math.floor((cam.x + 3000) / CELL), cz = Math.floor((cam.z + 3000) / CELL), q = Math.ceil(R / CELL), S1 = _s.set(1, 1, 1); let nn = 0;
    for (let ring = 0; ring <= q; ring++) for (let i = -ring; i <= ring; i++) for (let j = -ring; j <= ring; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue; const a = cells.get((cx + i) * 512 + cz + j); if (!a) continue; for (const c of a) { const dx = c.x - cam.x, dz = c.z - cam.z, d2 = dx * dx + dz * dz + cam.y * cam.y; if (d2 > R * R) continue; if (d2 < nr * nr && nn < 260) { nearPark.push(c); nn++; continue; } const m = c.t.park; _q.setFromAxisAngle(YA, c.yaw); _p.set(c.x, c.y, c.z); _m.compose(_p, _q, S1); push(m, _m, c.col, null); } }
    for (const n in cnt) { const m = T[n].park; m.visible = m.count > 0; up(m.instanceMatrix, m.count); up(m.instanceColor, m.count); }
  }
  function reset() { for (let i = live.length - 1; i >= 0; i--) live.splice(i, 1); panicT = 0; dirtyPark = true; for (const p of left) { const c = mk(p[0], p[1]); c.st = 'park'; c.x = p[2]; c.z = p[3]; c.yaw = p[4]; c.cell = p[5]; p[5].push(c); } left.length = 0; }
  return { T, prop, leave, close, init, sector, update, draw, reset, blast, shot, burn, crush, bump, shove, hulk, grab, under, loosen, harm, absorb, near, live, get moving() { let n = 0; for (const c of live) if (c.st === 'drive') n++; return n; }, get count() { return count; }, get group() { return group; }, conf };
})();
