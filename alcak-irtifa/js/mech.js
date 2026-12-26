'use strict';
/* Dev robot: 16 metre. Ayakları gerçekten yere basar (iki kemikli ters kinematik), gövdesi nişana döner, zıplar, sırt roketiyle süzülür,
   yumruk atar, göğsünden lazer çıkar; denizde beline kadar suda yürür */

/* ---------------- Pahlı levha: sert yüzeyli makine parçaları ---------------- */
const Slab = (() => {
  /* s: boyut, b: pah genişliği; o: tx/tz üst yüz daralması, bx/bz alt yüz daralması, kx/kz üstün kayması */
  function geo(s, b, o) {
    const h = [s[0] / 2, s[1] / 2, s[2] / 2], B = Math.min(b, h[0] * 0.9, h[1] * 0.9, h[2] * 0.9), P = [], N = [], I = [], V = {};
    const warp = (p) => { const t = p[1] / s[1] + 0.5, wx = lerp(o.bx === undefined ? 1 : o.bx, o.tx === undefined ? 1 : o.tx, t), wz = lerp(o.bz === undefined ? 1 : o.bz, o.tz === undefined ? 1 : o.tz, t); return [p[0] * wx + (o.kx || 0) * (t - 0.5), p[1], p[2] * wz + (o.kz || 0) * (t - 0.5)]; };
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const g = [x, y, z]; V[g] = [0, 1, 2].map(a => warp(g.map((q, k) => q * (k === a ? h[k] : h[k] - B)))); }
    const face = (p) => {
      const a = p[0], b2 = p[1], c = p[2]; let nx = (b2[1] - a[1]) * (c[2] - a[2]) - (b2[2] - a[2]) * (c[1] - a[1]), ny = (b2[2] - a[2]) * (c[0] - a[0]) - (b2[0] - a[0]) * (c[2] - a[2]), nz = (b2[0] - a[0]) * (c[1] - a[1]) - (b2[1] - a[1]) * (c[0] - a[0]); const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      let mx = 0, my = 0, mz = 0; for (const q of p) { mx += q[0]; my += q[1]; mz += q[2]; } if (nx * mx + ny * my + nz * mz < 0) { p.reverse(); nx = -nx; ny = -ny; nz = -nz; }
      const n = P.length / 3; for (const q of p) { P.push(q[0], q[1], q[2]); N.push(nx, ny, nz); } for (let i = 1; i < p.length - 1; i++) I.push(n, n + i, n + i + 1);
    };
    for (let a = 0; a < 3; a++) { const u = (a + 1) % 3, v = (a + 2) % 3; for (const q of [-1, 1]) { const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(e => { const g = [0, 0, 0]; g[a] = q; g[u] = e[0]; g[v] = e[1]; return V[g][a]; }); face(f); } for (const p of [-1, 1]) for (const q of [-1, 1]) { const at = (w) => { const g = [0, 0, 0]; g[u] = p; g[v] = q; g[a] = w; return V[g]; }, A = at(-1), D = at(1); face([A[u], D[u], D[v], A[v]]); } }
    for (const k in V) face(V[k].slice());
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); return g;
  }
  const NO = {};
  function put(g, x, y, z, sx, sy, sz, b, col, o) { o = o || NO; g.add(geo([sx, sy, sz], b, o), mat4(x, y, z, o.rx || 0, o.ry || 0, o.rz || 0), col, o.glow || 0); }
  /* X ekseni boyunca silindir (mafsal) */
  function axle(g, x, y, z, r, len, col, seg) { g.add(new THREE.CylinderGeometry(r, r, len, seg || 18), mat4(x, y, z, 0, 0, Math.PI / 2), col); }
  function rod(g, x, y, z, r0, r1, len, col, seg, glow, open) { g.add(new THREE.CylinderGeometry(r0, r1, len, seg || 16, 1, !!open), mat4(x, y, z), col, glow || 0); }

  /* İki kemikli uzuv: a omuz/kalçada, b dirsek/dizde durur; ikisi de -Y yönünde uzanır. pole: eklemin büküleceği yön; sg: ön yüzün işareti */
  const D = new THREE.Vector3(), Q = new THREE.Vector3(), E = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  function bone(o, from, to, x) { Y.subVectors(from, to).normalize(); Z.crossVectors(x, Y).normalize(); X.crossVectors(Y, Z); M.makeBasis(X, Y, Z); o.quaternion.setFromRotationMatrix(M); o.position.copy(from); }
  function limb(a, b, S, T, pole, l1, l2, sg) {
    D.subVectors(T, S); const L = clamp(D.length(), Math.abs(l1 - l2) + 0.05, l1 + l2 - 0.02); D.normalize(); Q.copy(pole).addScaledVector(D, -pole.dot(D)); if (Q.lengthSq() < 1e-6) Q.set(0, 0, 1).addScaledVector(D, -D.z); Q.normalize();
    const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), s = Math.sqrt(1 - c * c); E.copy(S).addScaledVector(D, c * l1).addScaledVector(Q, s * l1); const hx = new THREE.Vector3().crossVectors(D, Q).multiplyScalar(sg || 1).normalize(), tip = new THREE.Vector3().copy(S).addScaledVector(D, L); bone(a, S, E, hx); bone(b, E, tip, hx); return tip;
  }
  return { geo, put, axle, rod, limb };
})();

const Mech = (() => {
  const { C, mt, W1 } = Veh, { beam, ball, tube, disc } = Prim, { put, axle, rod, limb } = Slab, RX = Math.PI / 2;
  const V = () => new THREE.Vector3(); let pos = V(), F = new THREE.Vector3(0, 0, -1), R = new THREE.Vector3(1, 0, 0), as = null;      // as: o an çizilen robot başka bir oyuncununsa onun durumu
  const _v = V(), _w = V(), _d = V(), _o = V(), _q = new THREE.Quaternion(), POLE = V(), YUP = new THREE.Vector3(0, 1, 0);
  const HIP = 7.55, HW = 1.4, L1 = 3.55, L2 = 3.45, ANK = 0.95, WST = 0.95, SHX = 2.95, SHY = 4.0, A1 = 2.75, A2 = 3.45, ACC = lin('#e0561a'), DK = lin('#232a31'), CY = lin('#5fe0ff'), EYE = [0, 3.55, -0.35];
  let S = { yaw: 0, tw: 0, tp: 0, vx: 0, vy: 0, vz: 0, on: true, cr: 0, cv: 0, en: 1, enT: 0, beam: false, pt: 0, ps: 1, hit: false, jet: 0, aim: 0, ph: 0, run: 0, climb: 0, sea: false, tilt: 0, roll: 0, stepT: 0, fall: 0, hov: 0 };
  let feet = [-1, 1].map(s => ({ s, p: V(), a: V(), b: V(), t: 1, dur: 0.4, yaw: 0, y0: 0, y1: 0 }));
  let grp, mat, matIn, pel, tor, head, cab, chest, dash, dash2, arm = [], leg = [];

  /* ---------------- model ---------------- */
  const P = [0.42, 0.42], M2 = [0.55, 0.6];
  function mPelvis() {
    const g = new GeoBuilder(true); mt(g, ...P, () => { put(g, 0, 0.1, 0, 2.1, 1.4, 1.8, 0.24, W1, { bx: 0.75 }); for (const s of [-1, 1]) { put(g, s * 0.68, -0.35, -1.02, 1.12, 1.55, 0.36, 0.1, W1, { rx: 0.2, bx: 0.72 }); put(g, s * 0.62, -0.3, 1.02, 1.0, 1.35, 0.34, 0.1, W1, { rx: -0.18, bx: 0.75 }); put(g, s * 1.98, -0.1, 0, 0.36, 1.9, 1.9, 0.12, W1, { rz: s * 0.14, bz: 0.66 }); } });
    mt(g, 0.5, 0.3, () => { put(g, 0, -0.35, -1.12, 0.5, 1.15, 0.4, 0.12, ACC); put(g, 0, 0.62, -0.95, 1.5, 0.22, 0.2, 0.05, ACC); }); mt(g, ...M2, () => { for (const s of [-1, 1]) axle(g, s * 1.3, -0.3, 0, 0.58, 1.05, C.gun); }); return g;
  }
  function mThigh(s) {
    const g = new GeoBuilder(true); mt(g, ...M2, () => { put(g, 0, -1.7, 0, 0.82, 3.3, 0.9, 0.16, C.gun); ball(g, 0, 0, 0, 0.62, C.gun, 0, 1, 1, 1, 16, 12); axle(g, 0, -L1, 0, 0.56, 1.5, DK); axle(g, 0, -L1, 0, 0.34, 1.66, C.steel); });
    mt(g, 0.18, 0.95, () => { for (const x of [-0.3, 0.3]) { rod(g, x, -2.15, 0.66, 0.08, 0.08, 2.0, C.chrome, 10); rod(g, x, -1.15, 0.66, 0.13, 0.13, 1.2, C.dark, 10); } });
    mt(g, ...P, () => { put(g, s * 0.1, -1.4, -0.08, 1.42, 2.5, 1.55, 0.28, W1, { bx: 0.8, bz: 0.84 }); put(g, s * 0.84, -1.25, 0, 0.24, 1.9, 1.15, 0.08, DK, { bz: 0.7 }); put(g, 0, -2.2, -0.76, 0.84, 0.75, 0.22, 0.07, W1, { rx: -0.1 }); });
    mt(g, 0.5, 0.3, () => { put(g, 0, -0.65, -0.86, 0.95, 0.2, 0.12, 0.04, ACC); put(g, s * 0.97, -1.0, 0, 0.06, 0.75, 0.5, 0.02, ACC); }); return g;
  }
  function mShin(s) {
    const g = new GeoBuilder(true); mt(g, ...M2, () => { put(g, 0, -1.7, 0, 0.78, 3.2, 0.82, 0.14, C.gun); ball(g, 0, -L2, 0, 0.52, C.gun, 0, 1, 1, 1, 14, 10); for (const q of [-1, 1]) for (let i = 0; i < 4; i++) put(g, q * 0.93, -1.35 - i * 0.26, 0.35, 0.1, 0.13, 0.7, 0.03, C.black); });
    mt(g, ...P, () => { put(g, 0, 0.02, -0.74, 1.12, 1.35, 0.5, 0.18, W1, { bx: 0.66, tx: 0.8, rx: -0.1 }); put(g, 0, -1.75, 0.06, 1.85, 2.9, 2.0, 0.34, W1, { tx: 0.68, tz: 0.7, bx: 0.92, bz: 0.92 }); put(g, 0, -1.85, -1.0, 1.02, 2.3, 0.34, 0.1, DK, { rx: 0.05, tx: 0.7 }); });
    mt(g, 0.5, 0.3, () => { put(g, 0, -2.72, -1.17, 0.86, 0.2, 0.14, 0.04, ACC); put(g, 0, 0.35, -1.02, 0.5, 0.16, 0.1, 0.03, ACC); });
    mt(g, ...M2, () => { for (const q of [-1, 1]) { g.add(new THREE.CylinderGeometry(0.24, 0.36, 0.7, 14, 1, true), mat4(q * 0.45, -1.65, 1.12, 0.35, 0, 0), C.gun); g.add(new THREE.CylinderGeometry(0.2, 0.33, 0.6, 14, 1, true), mat4(q * 0.45, -1.65, 1.12, 0.35, 0, 0, -1, 1, 1), C.black); } }); void s; return g;
  }
  function mFoot() {
    const g = new GeoBuilder(true); mt(g, ...P, () => { put(g, 0, -0.38, -0.3, 1.75, 0.72, 2.9, 0.2, W1, { tx: 0.72, tz: 0.62, kz: 0.2 }); for (const s of [-1, 1]) put(g, s * 0.47, -0.62, -2.0, 0.8, 0.56, 1.15, 0.14, DK, { tz: 0.55, kz: 0.2 }); put(g, 0, -0.58, 1.42, 1.25, 0.58, 0.8, 0.13, DK, { tz: 0.7, kz: -0.1 }); });
    mt(g, 0.9, 0.05, () => put(g, 0, -0.88, -0.3, 1.86, 0.14, 3.9, 0.04, C.black)); mt(g, 0.5, 0.3, () => put(g, 0, -0.12, -1.18, 1.0, 0.12, 0.5, 0.04, ACC, { rx: 0.35 })); return g;
  }
  function mTorso() {
    const g = new GeoBuilder(true); mt(g, ...M2, () => { rod(g, 0, 0.15, 0, 0.92, 1.05, 0.9, C.gun, 24); rod(g, 0, 0.5, 0, 1.08, 1.08, 0.16, DK, 24); put(g, 0, 0.95, 0, 2.0, 0.9, 1.7, 0.2, C.gun); for (const s of [-1, 1]) rod(g, s * 0.95, 0.75, -0.55, 0.1, 0.1, 1.3, C.chrome, 10); });
    mt(g, ...P, () => {
      put(g, 0, 1.15, -0.85, 1.35, 0.42, 0.5, 0.1, W1); put(g, 0, 0.7, -0.82, 1.1, 0.4, 0.42, 0.1, W1);
      put(g, 0, 2.85, 0.08, 4.5, 2.5, 2.8, 0.42, W1, { bx: 0.6, bz: 0.78, tz: 0.86, tx: 0.92 }); for (const s of [-1, 1]) { put(g, s * 1.22, 3.3, -1.32, 1.95, 1.45, 0.72, 0.22, W1, { rx: -0.22, rz: s * 0.06, bx: 0.78 }); put(g, s * 1.75, 2.1, -0.85, 0.9, 1.1, 1.0, 0.2, W1, { bx: 0.55, rz: s * 0.3 }); }
      put(g, 0, 4.18, 0.12, 2.3, 0.5, 1.9, 0.16, DK); put(g, 0, 2.95, 1.95, 3.0, 2.6, 1.3, 0.28, DK, { tx: 0.8, tz: 0.7 });
      for (const s of [-1, 1]) put(g, s * 1.95, 5.02, 0.55, 1.35, 1.12, 2.2, 0.16, W1);
    });
    mt(g, 0.5, 0.3, () => { put(g, 0, 3.55, -1.72, 0.62, 0.95, 0.3, 0.1, ACC, { bx: 0.7 }); for (const s of [-1, 1]) { put(g, s * 1.3, 2.6, -1.62, 1.35, 0.16, 0.2, 0.04, ACC, { rz: s * 0.1 }); put(g, s * 1.95, 5.32, -0.4, 1.2, 0.14, 0.36, 0.04, ACC); } });
    mt(g, ...M2, () => {
      for (const s of [-1, 1]) {
        for (let i = 0; i < 4; i++) put(g, s * 1.32, 3.72 - i * 0.2, -1.7 + i * 0.045, 1.1, 0.07, 0.2, 0.02, C.black); axle(g, s * 2.3, SHY, 0, 0.62, 0.9, C.gun);
        g.add(new THREE.CylinderGeometry(0.46, 0.74, 1.25, 20, 1, true), mat4(s * 0.86, 1.6, 2.45, -0.45, 0, 0), C.gun); g.add(new THREE.CylinderGeometry(0.4, 0.69, 1.2, 20, 1, true), mat4(s * 0.86, 1.6, 2.45, -0.45, 0, 0, -1, 1, 1), C.black); rod(g, s * 1.62, 3.1, 2.35, 0.36, 0.36, 2.1, C.steel, 16); rod(g, s * 1.62, 4.2, 2.35, 0.2, 0.36, 0.2, C.gun, 16);
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { disc(g, s * 1.95 - 0.36 + i * 0.36, 4.7 + j * 0.33, -0.565, 0.14, C.black); ball(g, s * 1.95 - 0.36 + i * 0.36, 4.7 + j * 0.33, -0.56, 0.09, C.red, 0.4); }
      }
      g.add(new THREE.TorusGeometry(0.64, 0.15, 12, 30), mat4(0, 2.2, -1.42), C.gun); g.add(new THREE.TorusGeometry(0.44, 0.05, 8, 26), mat4(0, 2.2, -1.5), C.chrome); beam(g, -0.7, 4.4, 1.2, -0.85, 6.5, 1.5, 0.06, C.black); beam(g, 0.7, 4.4, 1.2, 0.8, 5.9, 1.5, 0.06, C.black);
    });
    mt(g, 0.1, 0, () => { g.add(new THREE.CircleGeometry(0.56, 24), mat4(0, 2.2, -1.46, 0, Math.PI, 0), CY, 13); for (const s of [-1, 1]) put(g, s * 1.95, 5.62, 0.9, 0.16, 0.1, 0.16, 0.02, s > 0 ? lin('#2aff6a') : C.red, { glow: 13 }); }); return g;
  }
  function mHead() {
    const g = new GeoBuilder(true); mt(g, ...M2, () => { rod(g, 0, 0.08, 0.05, 0.42, 0.5, 0.5, C.gun); put(g, 0, 0.5, -0.5, 0.62, 0.42, 0.55, 0.1, DK, { bx: 0.7 }); for (const s of [-1, 1]) { axle(g, s * 0.62, 0.72, 0.05, 0.3, 0.26, C.gun, 16); axle(g, s * 0.76, 0.72, 0.05, 0.14, 0.08, C.steel, 12); beam(g, s * 0.78, 0.8, 0.1, s * 0.86, 1.75, 0.55, 0.06, C.black); } });
    mt(g, ...P, () => { put(g, 0, 0.88, 0.08, 1.16, 1.0, 1.42, 0.24, W1, { tx: 0.7, tz: 0.74 }); put(g, 0, 1.12, -0.6, 1.12, 0.24, 0.44, 0.09, W1, { rx: 0.22 }); for (const s of [-1, 1]) put(g, s * 0.46, 0.5, -0.42, 0.26, 0.56, 0.6, 0.08, W1, { rz: s * -0.12 }); });
    mt(g, 0.5, 0.3, () => put(g, 0, 1.45, 0.15, 0.16, 0.44, 1.3, 0.05, ACC, { tz: 0.5, kz: 0.3 })); mt(g, 0.08, 0, () => put(g, 0, 0.84, -0.67, 0.92, 0.2, 0.16, 0.05, CY, { glow: 14 })); return g;
  }
  function mUpper(s) {
    const g = new GeoBuilder(true); mt(g, ...M2, () => { ball(g, 0, 0, 0, 0.74, C.gun, 0, 1, 1, 1, 18, 12); put(g, 0, -1.55, 0, 0.92, 2.3, 1.0, 0.18, C.gun); axle(g, 0, -A1, 0, 0.52, 1.35, DK); axle(g, 0, -A1, 0, 0.3, 1.5, C.steel); });
    mt(g, ...P, () => { put(g, s * 0.5, 0.4, 0, 2.0, 1.65, 2.35, 0.42, W1, { tx: 0.66, tz: 0.76, rz: -s * 0.1 }); put(g, s * 0.75, -0.55, 0, 1.3, 0.6, 2.0, 0.16, DK, { bx: 0.75, bz: 0.8, rz: -s * 0.1 }); put(g, s * 0.16, -1.65, 0, 1.08, 1.4, 1.3, 0.22, W1, { bx: 0.86 }); });
    mt(g, 0.5, 0.3, () => { put(g, s * 1.42, 0.2, 0, 0.12, 0.36, 1.7, 0.04, ACC, { rz: -s * 0.24 }); put(g, s * 0.5, 0.45, -1.13, 0.9, 0.3, 0.14, 0.04, ACC, { rx: 0.14 }); }); return g;
  }
  function mFore(s) {
    const g = new GeoBuilder(true); mt(g, ...P, () => { put(g, 0, -1.55, 0, 1.55, 2.5, 1.7, 0.3, W1, { tx: 0.68, tz: 0.68, bx: 0.92, bz: 0.92 }); put(g, s * 0.9, -1.35, 0, 0.3, 2.9, 1.35, 0.1, DK, { tz: 0.45, bz: 0.8 }); });
    mt(g, 0.5, 0.3, () => { put(g, 0, -2.62, 0, 1.52, 0.2, 1.66, 0.05, ACC); put(g, s * 1.07, -1.0, 0, 0.06, 1.0, 0.34, 0.02, ACC); });
    mt(g, ...M2, () => { put(g, 0, -1.4, 0, 0.8, 2.6, 0.85, 0.1, C.gun); for (const z of [-0.36, 0.36]) { rod(g, s * 0.95, -3.0, z, 0.17, 0.17, 2.2, C.gun, 14); rod(g, s * 0.95, -4.05, z, 0.22, 0.22, 0.4, DK, 14); g.add(new THREE.CircleGeometry(0.13, 12), mat4(s * 0.95, -4.255, z, RX, 0, 0), C.black); } put(g, 0, -3.35, 0, 1.0, 0.5, 1.05, 0.12, DK); put(g, 0, -3.85, -0.05, 1.12, 0.85, 1.25, 0.2, C.gun); for (let i = 0; i < 4; i++) { put(g, -0.42 + i * 0.28, -4.3, -0.3, 0.24, 0.42, 0.72, 0.06, DK); put(g, -0.42 + i * 0.28, -4.18, -0.72, 0.24, 0.5, 0.24, 0.05, C.steel); } put(g, -s * 0.62, -3.85, -0.5, 0.26, 0.4, 0.7, 0.07, DK, { ry: s * 0.4 }); });
    mt(g, 0.1, 0, () => put(g, 0, -2.3, -0.83, 0.5, 0.1, 0.1, 0.02, CY, { glow: 13 })); return g;
  }
  function cabin() {
    const g = new GeoBuilder(true); mt(g, 0.75, 0.2, () => {
      const f = [[-0.95, -0.42], [-1.02, 0.3], [-0.6, 0.72], [0.6, 0.72], [1.02, 0.3], [0.95, -0.42]]; for (let i = 0; i < 5; i++) { beam(g, f[i][0], f[i][1], -1.0, f[i + 1][0], f[i + 1][1], -1.0, 0.09, C.dark); beam(g, f[i][0], f[i][1], -1.0, f[i][0] * 1.15, f[i][1] * 1.05, 0.7, 0.08, C.dark); } beam(g, 0.95, -0.42, -1.0, 1.09, -0.44, 0.7, 0.08, C.dark);
      beam(g, -1.02, 0.3, -1.0, -1.2, 0.32, 0.7, 0.05, C.gun); put(g, 0, -0.72, -0.85, 1.9, 0.34, 0.5, 0.06, C.dark); put(g, 0, -0.55, -0.98, 1.9, 0.05, 0.34, 0.02, C.black); put(g, 0, 0.78, -0.3, 1.2, 0.08, 1.3, 0.03, C.dark); for (const s of [-1, 1]) { put(g, s * 1.05, -0.55, 0, 0.36, 0.3, 1.5, 0.05, C.dark); put(g, s * 0.5, -0.36, -0.86, 0.36, 0.34, 0.05, 0.02, C.black, { rx: -0.42 }); }
      put(g, 0, -1.0, 0.1, 1.9, 0.1, 1.9, 0.03, C.gun); put(g, 0, 0.1, 1.0, 2.2, 1.9, 0.1, 0.03, C.dark);
    });
    mt(g, 0.45, 0.4, () => { for (const s of [-1, 1]) { beam(g, s * 0.98, -0.4, -0.25, s * 0.94, -0.12, -0.32, 0.05, C.gun); ball(g, s * 0.94, -0.08, -0.33, 0.055, C.black); ball(g, s * 0.94, -0.02, -0.34, 0.02, C.red, 1); } for (let i = 0; i < 9; i++) put(g, -0.4 + i * 0.1, 0.72, -0.72, 0.05, 0.03, 0.05, 0.01, i % 3 === 0 ? C.amber : i % 4 === 1 ? CY : C.steel, { glow: i % 3 === 0 || i % 4 === 1 ? 0.9 : 0 }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(g, s * 1.0, -0.38, -0.7 + i * 0.12, 0.08, 0.03, 0.05, 0.01, i % 2 ? CY : C.steel, { glow: i % 2 ? 0.8 : 0 }); }); return g;
  }
  function build(g) {
    grp = g; mat = Veh.material({ local: true, camo: [0x59636c, 0xa9b2b8], dirt: 0.3, dirtY: 0.0, camoK: 0.5 }); mat.userData.L.uPaint.value.set(0x87919a); const M = (b, p) => { const m = new THREE.Mesh(b.build(false), mat); m.castShadow = m.receiveShadow = true; p.add(m); return m; }, G = (p) => { const o = new THREE.Group(); p.add(o); return o; };
    pel = G(g); M(mPelvis(), pel); for (const s of [-1, 1]) { const a = G(g), b = G(g), f = G(g); M(mThigh(s), a); M(mShin(s), b); M(mFoot(), f); leg.push({ s, a, b, f }); }
    tor = G(g); chest = M(mTorso(), tor); head = G(tor); head.position.set(0, 4.4, 0.05); M(mHead(), head); for (const s of [-1, 1]) { const a = G(tor), b = G(tor); M(mUpper(s), a); M(mFore(s), b); arm.push({ s, a, b, w: V() }); }
    cab = G(tor); cab.position.set(...EYE); matIn = Veh.material({ inside: true, two: true }); const cm = new THREE.Mesh(cabin().build(false), matIn); cm.receiveShadow = true; cab.add(cm); dash = new Dash(256, 256); dash2 = new Dash(256, 256); [dash, dash2].forEach((d, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3), d.mat); m.position.set(i ? 0.5 : -0.5, -0.355, -0.828); m.rotation.x = -0.42; cab.add(m); }); cab.visible = false; rest(); solve(0, 0.016);
  }
  function rest() { for (const f of feet) { f.t = 1; f.yaw = S.yaw; f.p.set(pos.x + Math.cos(S.yaw) * HW * 1.1 * f.s, pos.y, pos.z - Math.sin(S.yaw) * HW * 1.1 * f.s); } }

  /* ---------------- adımlar ---------------- */
  function landFoot(f, k) {
    if (as) { stomp(f, k); return; }
    if (S.sea) { Fx.splash(f.p.x, f.p.z, 0.5 + k * 0.5); return; } if (typeof Traffic !== 'undefined') Traffic.crush(f.p.x, f.p.y, f.p.z, 0, -1, 1.5, 2.1, 0, 0); Sfx.step(0.4 + k * 0.6); Player.shake(0.10 + k * 0.16); Pads.rumble(0.25 + k * 0.4, 0.1, 90); S.cv -= 1.1 + k * 1.8; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.random(); Gfx.smoke.emit(f.p.x + Math.cos(a) * 1.4, f.p.y + 0.2, f.p.z + Math.sin(a) * 1.4, Math.cos(a) * 4, 0.5, Math.sin(a) * 4, 0.8, 0.7, 2.6, 0.62, 0.59, 0.54, 0.16, 2.4, 0.2); }
    World.shock(f.p.x, f.p.y + 0.6, f.p.z, 2.3, 260);
  }
  function walk(dt) {
    const sp = Math.hypot(S.vx, S.vz), dur = clamp(0.56 - sp * 0.0125, 0.24, 0.56), cs = Math.cos(S.yaw), sn = Math.sin(S.yaw), other = (f) => feet[f.s < 0 ? 1 : 0];
    if (!S.on) {                                                           // havada: bacaklar toplanır
      for (const f of feet) { const k = S.vy > 0 ? 0.7 : 0.2, bx = pos.x + cs * HW * 1.25 * f.s, bz = pos.z - sn * HW * 1.25 * f.s, back = f.s > 0 ? 1.5 : 0.3; f.p.x = damp(f.p.x, bx + S.vx * dt + sn * back, 9, dt); f.p.z = damp(f.p.z, bz + S.vz * dt + cs * back, 9, dt); f.p.y = damp(f.p.y, pos.y + k * (f.s > 0 ? 1.5 : 0.6), 9, dt); f.p.x += S.vx * dt; f.p.y += S.vy * dt; f.p.z += S.vz * dt; f.t = 1; f.yaw = S.yaw; f.air = true; } return;
    }
    for (const f of feet) {
      if (f.air) { f.air = false; f.p.y = City.floorAt(f.p.x, f.p.z, pos.y + 2.2); if (S.sea) f.p.y = pos.y; }
      const lead = dur * 0.95, tx = pos.x + cs * HW * f.s + S.vx * lead, tz = pos.z - sn * HW * f.s + S.vz * lead;
      if (f.t < 1) {
        f.t = Math.min(1, f.t + dt / f.dur); const k = f.t, e = k * k * (3 - 2 * k), rem = (1 - k) * f.dur; f.b.x = pos.x + cs * HW * f.s + S.vx * (rem + f.dur * 0.55); f.b.z = pos.z - sn * HW * f.s + S.vz * (rem + f.dur * 0.55);
        f.y1 = S.sea ? pos.y : City.floorAt(f.b.x, f.b.z, pos.y + 2.2); if (Math.abs(f.y1 - pos.y) > 3) f.y1 = pos.y; f.p.x = lerp(f.a.x, f.b.x, e); f.p.z = lerp(f.a.z, f.b.z, e); f.p.y = lerp(f.a.y, f.y1, e) + Math.sin(k * Math.PI) * (0.9 + sp * 0.055); f.yaw = Forms.turnTo(f.yaw, S.yaw, 6 * dt); if (f.t >= 1) { f.p.y = f.y1; landFoot(f, clamp(sp / 26, 0, 1)); }
      } else {
        const rx = pos.x + cs * HW * f.s, rz = pos.z - sn * HW * f.s, d = Math.hypot(f.p.x - rx, f.p.z - rz), beh = sp > 1 ? ((rx - f.p.x) * S.vx + (rz - f.p.z) * S.vz) / sp : 0, o = other(f), lim = sp > 1 ? sp * dur * 0.55 + 0.25 : 0.75;
        if ((sp > 1 ? beh > lim || d > lim + 2 : d > lim || Math.abs(Forms.wrap(f.yaw - S.yaw)) > 0.5) && (o.t >= 1 || (sp > 16 && o.t > 0.72))) { f.t = 0; f.dur = dur; f.a.copy(f.p); f.b.set(tx, 0, tz); f.y1 = pos.y; if (!as && Math.random() < 0.5) Sfx.servo(); }
      }
    }
  }

  /* ---------------- oyun ---------------- */
  function step(dt) {
    const P = Player, st = Input.stick(), jump = Input.take('hand'), hold = Input.held('hand'), boost = Input.held('boost') && P.fuel > 0.05, eng = Save.stat('engine'); Forms.rig.steer(dt, 2.5, 1.35, -0.55, 1.0); const ry = Forms.rig.yaw, fx = -Math.sin(ry), fz = -Math.cos(ry); let wx = fx * st.y - fz * st.x, wz = fz * st.y + fx * st.x; const wl = Math.hypot(wx, wz); if (wl > 1) { wx /= wl; wz /= wl; }
    S.sea = !City.isLand(pos.x, pos.z, pos.y + 2.6); const vm = (13.5 + eng.cruise * 0.03) * (boost && wl > 0.2 ? 2.05 : 1) * (S.sea ? 0.6 : 1); P.boosting = boost && wl > 0.2;
    if (S.pt > 0.2 && S.pt < 0.42 && S.on) { wx += F.x * 0.9; wz += F.z * 0.9; } S.vx = damp(S.vx, wx * vm, S.on ? 5 : 1.6, dt); S.vz = damp(S.vz, wz * vm, S.on ? 5 : 1.6, dt); const sp = Math.hypot(S.vx, S.vz); S.run = damp(S.run, sp / 28, 6, dt);
    /* bacak yönü */
    if (sp > 1.2) { let a = Math.atan2(-S.vx, -S.vz); if (Math.cos(a - S.tw) < -0.3) a += Math.PI; S.yaw = Forms.wrap(Forms.turnTo(S.yaw, a, 3.6 * dt)); } else if (Math.abs(Forms.wrap(S.tw - S.yaw)) > 0.8) S.yaw = Forms.wrap(Forms.turnTo(S.yaw, S.tw, 2.4 * dt)); { const d = Forms.wrap(S.yaw - S.tw); if (Math.abs(d) > 1.5) S.yaw = Forms.wrap(S.tw + Math.sign(d) * 1.5); }
    /* dikey: zıplama, sırt roketi, iniş */
    if (jump && S.on) { S.vy = 21; S.on = false; S.cv = 5; Sfx.shift && Sfx.shift(); Sfx.punch(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; Gfx.smoke.emit(pos.x + Math.cos(a) * 2, pos.y + 0.3, pos.z + Math.sin(a) * 2, Math.cos(a) * 11, 1, Math.sin(a) * 11, 1.1, 1, 4.4, 0.62, 0.59, 0.54, 0.24, 2.4, 0.1); } S.hov = 0.22; }
    S.hov -= dt; const jets = hold && !S.on && S.hov <= 0 && P.fuel > 0.05; S.jet = damp(S.jet, jets ? 1 : 0, 9, dt); if (jets) S.vy = Math.min(16, S.vy + 52 * dt); P.fuel = jets ? Math.max(0, P.fuel - dt * 0.55) : P.boosting ? Math.max(0, P.fuel - dt * 0.42) : Math.min(P.tank, P.fuel + dt * (S.on ? 0.6 : 0.1)); if (!S.on) S.vy -= 30 * dt;
    const ox = pos.x, oz = pos.z; pos.x += S.vx * dt; pos.z += S.vz * dt; pos.y += S.vy * dt;
    const g = City.isLand(pos.x, pos.z, pos.y + 2.6) ? City.floorAt(pos.x, pos.z, pos.y + 2.6) : WATER_Y - 8.2;
    if (g > pos.y + 3.4) { pos.x = ox; pos.z = oz; S.vx *= 0.2; S.vz *= 0.2; if (wl > 0.2) { S.vy = Math.max(S.vy, 17); S.on = false; S.jet = 1; } }      // rıhtım duvarı: roketle tırmanır
    else if (pos.y <= g) { if (!S.on || S.vy < -3) land(-S.vy, g); pos.y = S.on ? damp(pos.y, g, 16, dt) : g; if (pos.y < g - 1.2) pos.y = g - 1.2; if (g - pos.y < 0.02) pos.y = g; S.vy = 0; S.on = true; } else if (S.on) { if (pos.y - g < 1.6) { pos.y = damp(pos.y, g, 14, dt); S.vy = 0; } else S.on = false; }
    pos.y = Math.min(pos.y, 620); S.fall = S.on ? 0 : S.fall + dt;
    for (const h of [3.4, 7.4, 11.4]) { const r = h < 4 ? 1.7 : 2.7, c = Forms.pushOut(pos.x, pos.y + h, pos.z, r); if (!c || c.ny > 0.7) continue; const l = Math.hypot(c.nx, c.nz); if (l < 0.1) continue; pos.x += c.nx / l * c.d; pos.z += c.nz / l * c.d; const vn = S.vx * c.nx / l + S.vz * c.nz / l; if (vn < 0) { S.vx -= c.nx / l * vn; S.vz -= c.nz / l * vn; if (vn < -9 && c.b) { World.hurtBuilding(c.b, -vn * 16); Sfx.thud(clamp(-vn / 24, 0.2, 1)); P.shake(0.4); Fx.debris(pos.x - c.nx * 2.6, pos.y + h, pos.z - c.nz * 2.6, 8, 12, [0.15, 0.14, 0.13], 1); } } }
    const he = World.playerHit(pos.x, pos.y + 8.5, pos.z, 3.2); if (he) { World.hurt(he, 400 * dt + 30); if (he.K.air) P.damage(8 * dt + 2, he.x, he.y, he.z); if (!P.alive) return; }
    /* gövde ve kol nişanı */
    _o.set(pos.x, pos.y + HIP + 4.6, pos.z); Forms.aim(_o.x, _o.y, _o.z, 1500, Forms.rig.d + 3); const ty = Math.atan2(-P.ax, -P.az); S.tw = Forms.wrap(Forms.turnTo(S.tw, ty, 4.6 * dt)); { const d = Forms.wrap(S.tw - S.yaw); if (Math.abs(d) > 1.7) S.tw = Forms.wrap(S.yaw + Math.sign(d) * 1.7); } S.tp = damp(S.tp, Math.asin(clamp(P.ay, -1, 1)), 8, dt);
    walk(dt); S.cv += (-S.cr * 120 - S.cv * 15) * dt; S.cr = clamp(S.cr + S.cv * dt, -2.4, 0.5); S.ph += sp * dt * 0.42; S.tilt = damp(S.tilt, clamp((S.vx * F.x + S.vz * F.z) * 0.0085, -0.1, 0.22) - (S.jet > 0.3 ? 0.06 : 0), 5, dt);
    P.acquire(dt); out(); S.aim = Math.max(0, S.aim - dt); if (Input.held('fire')) S.aim = 1.4; P.arms(dt, { rocket: false, kick: 0.7, rate: 0.5, dmg: 3.2, spread: 0.006, flash: 3.4, snd: Sfx.laser, shot(m, dx, dy, dz, v, d) { World.fireShell(m.x, m.y, m.z, dx, dy, dz, 430, d, 5.5, World.far(m.x, m.y, m.z)); Gfx.flash(m.x, m.y, m.z, 60, 0.08, 0x66ddff); } });
    laser(dt); punch(dt); if (Input.take('horn')) { Sfx.roar(); P.shake(0.5); } if (Input.take('lights')) S.lit = !lit();
    if (S.sea) { S.foam = (S.foam || 0) + dt * (6 + sp * 2); while (S.foam > 1) { S.foam--; const a = Math.random() * TAU; Gfx.smoke.emit(pos.x + Math.cos(a) * 2, WATER_Y + 0.2, pos.z + Math.sin(a) * 2, Math.cos(a) * 2, 1.6, Math.sin(a) * 2, 0.9, 0.6, 2.2, 0.88, 0.94, 0.97, 0.26, 1, -4); } Sea.Wake.add('p', pos.x - S.vx * 0.05, pos.z - S.vz * 0.05, 2.8, clamp(sp / 12, 0, 0.8)); }
    Sfx.motor('mech', clamp(0.25 + S.run * 0.6 + S.jet * 0.35, 0, 1.1), clamp(wl + S.jet, 0, 1)); Ffb.force(-Pads.S.steer * 0.22, clamp(wl + S.jet, 0, 1) * 0.5, { slip: S.beam ? 0.6 : 0, sf: 30, spring: 0.5, damp: 0.9, eng: 0.3 + 0.5 * S.jet });
  }
  function land(v, g) {
    if (v < 7) { S.cv -= v * 0.5; if (v > 2) Sfx.step(0.6); return; } const k = clamp((v - 7) / 38, 0.08, 1); S.cv -= 6 + 16 * k; if (g < WATER_Y - 1) { Fx.splash(pos.x, pos.z, 1.5 + 3 * k); Sfx.splash(1); return; }
    Sfx.step(1); Sfx.thud(0.6 + 0.4 * k); if (k > 0.35) Sfx.explosion(0.7 + k, 20); Player.shake(0.5 + k); Pads.rumble(1, 0.7, 300); World.shock(pos.x, g + 1, pos.z, 7 + 20 * k, 60 + 460 * k); if (g < 0.4) Fx.scorch(pos.x, 0, pos.z, 4 + 8 * k); Fx.debris(pos.x, g + 1, pos.z, Math.round(10 + 26 * k), 14 + 22 * k, [0.13, 0.125, 0.12], 1);
    const n = 26; for (let i = 0; i < n; i++) { const a = i / n * TAU, q = 16 + 26 * k; Gfx.smoke.emit(pos.x + Math.cos(a) * 3, g + 0.6, pos.z + Math.sin(a) * 3, Math.cos(a) * q, 1 + Math.random() * 3, Math.sin(a) * q, 1.4 + k, 1.6, 6 + 5 * k, 0.6, 0.57, 0.52, 0.34, 2.2, 0.2); }
  }
  /* Göğüs lazeri: enerji bitene kadar kesintisiz keser */
  function laser(dt) {
    const P = Player, want = Input.held('rocket') && (S.beam ? S.en > 0 : S.en > 0.12); S.enT = want ? 0.6 : S.enT - dt; if (!want) { S.beam = false; if (S.enT <= 0) S.en = Math.min(1, S.en + dt * 0.17); if (Input.take('rocket') && S.en <= 0.12) Sfx.deny(); return; } Input.take('rocket');
    if (!S.beam) { S.beam = true; Sfx.cannon(); P.shake(0.4); } S.en = Math.max(0, S.en - dt * 0.27); tor.updateWorldMatrix(true, false); _o.set(0, 2.2, -1.7).applyMatrix4(tor.matrixWorld); _d.set(P.aimPx, P.aimPy, P.aimPz).sub(_o).normalize(); const r = World.ray(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, 1100, 1.4), t = r.t, hx = _o.x + _d.x * t, hy = _o.y + _d.y * t, hz = _o.z + _d.z * t, dm = 1 + Save.stat('gun').dmg * 0.05;
    const w = 0.5 + Math.random() * 0.12; World.laser(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, t, w * 1.9, 0.5, 2.4, 4.2); World.laser(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, t, w * 0.75, 9, 14, 16); Fx.glow(_o.x + _d.x * 0.4, _o.y, _o.z + _d.z * 0.4, 5, 0.05, 1.5, 6, 9); Gfx.flash(_o.x + _d.x * 3, _o.y, _o.z + _d.z * 3, 60, 0.06, 0x66ddff); Sfx.beam(); Pads.rumble(0.4, 0.4, 60);
    if (r.e) World.hurt(r.e, 420 * dm * dt * (r.e.kind === 'oyuncu' ? 0.5 : 1)); if (r.b) World.hurtBuilding(r.b, 560 * dm * dt); if (typeof Traffic !== 'undefined') Traffic.burn(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, t + 2, 0.999, 300 * dt);
    if (t < 1099) { Gfx.flash(hx - _d.x, hy - _d.y + 0.5, hz - _d.z, 90, 0.07, 0x88e4ff); S.bT = (S.bT || 0) + dt; Fx.glow(hx, hy, hz, 4 + Math.random() * 3, 0.05, 3, 6, 8); if (S.bT > 0.05) { S.bT = 0; Fx.sparks(hx, hy, hz, 5, 26); Gfx.smoke.emit(hx, hy, hz, r.nx * 6 + rnd1(), r.ny * 6 + 3, r.nz * 6 + rnd1(), 1.5, 1, 5, 0.3, 0.3, 0.32, 0.4, 1.6, 2); if (r.ground) Fx.scorch(hx, 0, hz, 1.6); } }
  }
  const rnd1 = () => (Math.random() - 0.5) * 6;
  function punch(dt) {
    if (S.pt > 0) { S.pt -= dt; if (!S.hit && S.pt < 0.3) { S.hit = true; const P = Player, x = pos.x + F.x * 6.8, y = pos.y + HIP + 3.4 + P.ay * 4, z = pos.z + F.z * 6.8, c = Forms.pushOut(x, y, z, 3.4), b = c ? c.b : null; World.shock(x, y, z, 6.5, 420 + Save.stat('gun').dmg * 9, true); if (b) World.hurtBuilding(b, 520); Sfx.thud(1); Sfx.explosion(0.8, 14); P.shake(b ? 1 : 0.55); Pads.rumble(1, 1, 180); Ffb.hit(1, S.ps); Fx.glow(x, y, z, 6, 0.12, 7, 5, 2.4); if (b) { Fx.debris(x, y, z, 26, 26, [0.17, 0.16, 0.15], 1.2); for (let i = 0; i < 12; i++) Gfx.smoke.emit(x, y, z, c.nx * 14 + rnd1() * 2, rnd1() + 2, c.nz * 14 + rnd1() * 2, 1.6, 1.4, 6, 0.62, 0.6, 0.56, 0.42, 1.9, 0.4); } else for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; Gfx.smoke.emit(x, y, z, Math.cos(a) * 16 * F.z, Math.sin(a) * 16, -Math.cos(a) * 16 * F.x, 0.5, 0.6, 3, 0.85, 0.88, 0.9, 0.2, 3, 0); } } }
    if (Input.take('bomb') && S.pt <= 0.06) { S.pt = 0.52; S.ps = -S.ps; S.hit = false; Sfx.punch(); Sfx.servo(); }
  }
  function out() { const P = Player; F.set(-Math.sin(S.tw), 0, -Math.cos(S.tw)); R.set(-F.z, 0, F.x); P.pos.set(pos.x, pos.y + 8, pos.z); P.x = pos.x; P.y = pos.y + 8; P.z = pos.z; P.fx = F.x; P.fy = 0; P.fz = F.z; P.fwd.copy(F); P.up.copy(YUP); P.right.copy(R); P.quat.setFromAxisAngle(YUP, S.tw); P.vx = S.vx; P.vy = S.vy; P.vz = S.vz; P.speed = Math.hypot(S.vx, S.vz); P.pitchDeg = 0; P.rollDeg = 0; }
  const lit = () => (S.lit === undefined ? Sky.st.night > 0.25 : S.lit);
  function muzzle(kind, sd, m) { if (kind === 'missile') { tor.updateWorldMatrix(true, false); return m.set(sd * 1.95, 5.1, -0.8).applyMatrix4(tor.matrixWorld); } const a = arm[sd < 0 ? 0 : 1]; a.b.updateWorldMatrix(true, false); return m.set(a.s * 0.95, -4.5, 0).applyMatrix4(a.b.matrixWorld); }
  function enter(s) {
    pos.set(s.x, s.y, s.z); const land0 = City.isLand(s.x, s.z, s.y + 1), g = land0 ? City.floorAt(s.x, s.z, s.y + 1) : WATER_Y - 8.2; if (pos.y < g) pos.y = g; S.yaw = S.tw = s.yaw; S.tp = 0; S.vx = clamp(s.vx, -30, 30); S.vz = clamp(s.vz, -30, 30); S.vy = clamp(s.vy, -40, 14); S.on = pos.y - g < 0.6; S.cr = S.cv = 0; S.pt = 0; S.beam = false; S.jet = 0; S.fall = 0; for (const f of feet) f.air = !S.on; rest(); out(); Player.muzzle = muzzle; Player.hitR2 = 40; pose(0, 0.016);
  }
  /* Uzuvların yeri: her şey kökün (bacak yönündeki) uzayında çözülür */
  const T0 = V(), S0 = V(), lp = V();
  function solve(time, dt) {
    const cs = Math.cos(S.yaw), sn = Math.sin(S.yaw), loc = (x, y, z, o) => { const dx = x - pos.x, dz = z - pos.z; return o.set(dx * cs - dz * sn, y - pos.y, dx * sn + dz * cs); }, a = feet[0], b = feet[1], sp = Math.hypot(S.vx, S.vz), spread = Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z), mid = S.on ? ((a.p.y + b.p.y) / 2 - pos.y) * 0.4 : 0, hip = HIP + S.cr - Math.min(1.1, spread * spread * 0.012) + mid - S.run * 0.35, sway = a.t < 1 ? Math.sin(a.t * Math.PI) : b.t < 1 ? -Math.sin(b.t * Math.PI) : 0; S.roll = damp(S.roll, sway * 0.045, 8, dt);
    pel.position.set(sway * 0.22, hip, 0); pel.rotation.set(-S.tilt * 0.6, 0, S.roll);
    for (let i = 0; i < 2; i++) { const f = feet[i], l = leg[i]; S0.set(f.s * HW + pel.position.x, hip - 0.3, 0); loc(f.p.x, f.p.y, f.p.z, T0); T0.y += ANK; const dy = Forms.wrap(f.yaw - S.yaw); POLE.set(-Math.sin(dy) + f.s * 0.12, 0, -Math.cos(dy)); const tip = limb(l.a, l.b, S0, T0, POLE, L1, L2, 1); l.f.position.copy(tip); l.f.rotation.order = 'YXZ'; l.f.rotation.set(f.t < 1 ? lerp(-0.45, 0.35, f.t) * clamp(sp / 12, 0.2, 1) : S.on ? 0 : -0.35, dy, 0); }
    const br = Math.sin((time || 0) * 1.6) * 0.03; tor.position.set(pel.position.x * 0.8, hip + WST + br, 0); tor.rotation.order = 'YXZ'; tor.rotation.set(-S.tilt - (S.pt > 0 ? 0.08 : 0), Forms.wrap(S.tw - S.yaw) + (S.pt > 0 ? S.ps * 0.38 * Math.sin(clamp((0.52 - S.pt) / 0.52, 0, 1) * Math.PI * 1.5 - 0.6) : 0), -S.roll * 0.6); head.rotation.set(clamp(S.tp, -0.5, 0.6), 0, 0);
    /* kollar: gövde uzayında bilek hedefi */
    const A = as || Player, dx = A.aimPx - pos.x, dy = A.aimPy - (pos.y + hip + WST + SHY), dz = A.aimPz - pos.z, l = Math.hypot(dx, dy, dz) || 1, pitch = Math.asin(clamp(dy / l, -0.9, 0.9)), ca = Math.cos(pitch), sa = Math.sin(pitch), k = clamp(S.aim * 3, 0, 1);
    for (const m of arm) {
      const sw = Math.sin(S.ph + (m.s > 0 ? 0 : Math.PI)) * clamp(sp / 14, 0, 1.4); S0.set(m.s * SHX, SHY, 0); lp.set(m.s * 3.7, SHY - 4.7 + Math.abs(sw) * 0.5 + br * 2, -1.5 - sw * 1.5); if (!S.on) lp.set(m.s * 4.4, SHY - 3.6, -0.4 + S.jet * 1.0);
      T0.set(m.s * (SHX - 0.35), SHY + sa * 5.6 - 0.2, -ca * 5.6); lp.lerp(T0, k); if (S.pt > 0 && m.s === S.ps) { const q = 1 - S.pt / 0.52, w = smoothstep(0, 0.35, q), h = smoothstep(0.35, 0.5, q), e = smoothstep(0.72, 1, q); _w.set(m.s * 3.4, SHY - 0.6, 1.7); lp.lerp(_w, w); _w.set(m.s * 0.4, SHY - 0.2 + sa * 4, -5.95); lp.lerp(_w, h); _w.set(m.s * 3.7, SHY - 4.4, -1.6); lp.lerp(_w, e); }
      m.w.lerp(lp, m.init ? 1 - Math.exp(-(S.pt > 0 ? 40 : 14) * dt) : 1); m.init = true; POLE.set(m.s * 0.55, -0.45, 1); limb(m.a, m.b, S0, m.w, POLE, A1, A2 + 0.35, -1);
    }
  }
  function pose(time, dt) {
    grp.position.copy(pos); grp.rotation.set(0, S.yaw, 0); solve(time, dt); const L = mat.userData.L; L.uLite.value.set(S.beam ? 5 + Math.random() : 0.55 + 0.45 * S.en, 1, 0, 0); 
    if (S.jet > 0.08) { tor.updateWorldMatrix(true, false); for (const s of [-1, 1]) { _v.set(s * 0.86, 1.0, 2.75).applyMatrix4(tor.matrixWorld); _d.set(0, -0.9, 0.44).transformDirection(tor.matrixWorld); for (let i = 0; i < 2; i++) { const q = 16 + Math.random() * 16; Gfx.fire.emit(_v.x, _v.y, _v.z, S.vx + _d.x * q, S.vy + _d.y * q, S.vz + _d.z * q, 0.2, 1.1, 0.4, 1.4, 2.4, 4.4, 0.85 * S.jet, 0, 0); } { const q = 14 + Math.random() * 16, j = 3 + Math.random() * 4; Gfx.smoke.emit(_v.x + _d.x * j, _v.y + _d.y * j, _v.z + _d.z * j, _d.x * q + rnd1() * 0.5, _d.y * q, _d.z * q + rnd1() * 0.5, 1.2, 1.6, 5, 0.8, 0.8, 0.82, 0.07, 1.8, 0.4); } Fx.glow(_v.x, _v.y, _v.z, 2.6 * S.jet, 0.05, 2, 4, 8); } Gfx.flash(pos.x, pos.y + 7, pos.z, 40 * S.jet, 0.05, 0x88c0ff); if (!as) Sfx.flame && Math.random() < 0.3 && Sfx.flame(); }
    if (as) return; if (lit() && Player.alive) { _v.set(0, 5.2, -1.6).applyMatrix4(tor.matrixWorld); Gfx.headlight(_v.x, _v.y, _v.z, F.x, clamp(Player.ay, -0.5, 0.2) - 0.12, F.z, Sky.st.night > 0.2 ? 1.6 : 0.3); } else Gfx.headlight(0, 0, 0, 0, 0, -1, 0);
    if (cab.visible) { dash.radar(Player); if (dash2.due(time, 12)) screen(dash2); }
  }
  /* ---------------- öteki oyuncuların robotları (çevrimiçi) ---------------- */
  /* Aynı yürüyüş ve eklem kodu, kopyanın değişkenleriyle çalışır; bitince oyuncununkiler geri konur */
  function stomp(f, k) {
    if (S.sea) { Fx.splash(f.p.x, f.p.z, 0.5 + k * 0.5); return; } if (as.far > 420) return; Traffic.crush(f.p.x, f.p.y, f.p.z, 0, -1, 1.5, 2.1, 0, 0); if (as.far > 150) return; const q = 1 - as.far / 150; Sfx.step((0.4 + k * 0.6) * q); Player.shake(0.14 * q * q);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + Math.random(); Gfx.smoke.emit(f.p.x + Math.cos(a) * 1.4, f.p.y + 0.2, f.p.z + Math.sin(a) * 1.4, Math.cos(a) * 4, 0.5, Math.sin(a) * 4, 0.8, 0.7, 2.6, 0.62, 0.59, 0.54, 0.16, 2.4, 0.2); }
  }
  /* r.f: [bacak yönü, gövde yönü, eğim, yumruk, nişan, roket, öne eğilme, çökme] · r.a: yerde · r.b: lazer · r.s: yumruğun yanı */
  function twin(K) {
    const c = K.copy(grp, [cab]), g = c.of, my = { S: Object.assign({}, S), feet: [-1, 1].map(s => ({ s, p: V(), a: V(), b: V(), t: 1, dur: 0.4, yaw: 0, y0: 0, y1: 0 })), pos: V(), F: V(), R: V(), grp: c.root, mat: c.mat(mat), pel: g(pel), tor: g(tor), head: g(head), arm: arm.map(m => ({ s: m.s, a: g(m.a), b: g(m.b), w: V() })), leg: leg.map(l => ({ s: l.s, a: g(l.a), b: g(l.b), f: g(l.f) })) };
    const draw = (r, dt) => {
      const f = r.f, sp = Math.hypot(r.vx, r.vz), on0 = S.on; pos.set(r.x, r.y - 8, r.z); S.yaw = f[0]; S.tw = f[1]; S.tp = f[2]; S.pt = f[3]; S.aim = f[4]; S.jet = f[5]; S.tilt = f[6]; S.cr = f[7]; S.vx = r.vx; S.vy = r.vy; S.vz = r.vz; S.on = r.a; S.ps = r.s ? 1 : -1; S.beam = r.b; S.en = 1; S.sea = !City.isLand(pos.x, pos.z, pos.y + 2.6); S.run = damp(S.run, sp / 28, 6, dt); S.ph += sp * dt * 0.42; F.set(-Math.sin(S.tw), 0, -Math.cos(S.tw)); R.set(-F.z, 0, F.x);
      if (r.fresh) { for (const q of feet) q.air = !S.on; rest(); for (const m of arm) m.init = false; } if (r.far < 900) walk(dt); else rest(); void on0; pose(Gfx.time, dt);
      if (S.beam) { tor.updateWorldMatrix(true, false); _o.set(0, 2.2, -1.7).applyMatrix4(tor.matrixWorld); _d.set(r.aimPx, r.aimPy, r.aimPz).sub(_o).normalize(); const t = World.ray(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, 1100, 1.4).t, w = 0.5 + Math.random() * 0.12, hx = _o.x + _d.x * t, hy = _o.y + _d.y * t, hz = _o.z + _d.z * t; World.laser(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, t, w * 1.9, 0.5, 2.4, 4.2); World.laser(_o.x, _o.y, _o.z, _d.x, _d.y, _d.z, t, w * 0.75, 9, 14, 16); Fx.glow(_o.x + _d.x * 0.4, _o.y, _o.z + _d.z * 0.4, 5, 0.05, 1.5, 6, 9); if (t < 1099) { Fx.glow(hx, hy, hz, 4 + Math.random() * 3, 0.05, 3, 6, 8); if (Math.random() < dt * 20) Fx.sparks(hx, hy, hz, 5, 26); } }
    };
    return { root: c.root, mat: my.mat, muzzle: (s, m) => m.set(my.arm[s < 0 ? 0 : 1].s * 0.95, -4.5, 0).applyMatrix4(my.arm[s < 0 ? 0 : 1].b.matrixWorld), draw(r, dt) {
      const k = [S, feet, pos, F, R, grp, mat, pel, tor, head, arm, leg]; ({ S, feet, pos, F, R, grp, mat, pel, tor, head, arm, leg } = my); as = r; try { draw(r, dt); } finally { [S, feet, pos, F, R, grp, mat, pel, tor, head, arm, leg] = k; as = null; }
    } };
  }
  function screen(d) { d.clear('#06121a'); const g = d.g, P = Player, bar = (y, n, k, c) => { d.txt(n, 52, y, 20, '#8fd8ea'); g.fillStyle = '#16303c'; g.fillRect(98, y - 9, 142, 18); g.fillStyle = c; g.fillRect(98, y - 9, 142 * clamp(k, 0, 1), 18); }; d.txt('ÇEKİRDEK', 128, 22, 24, '#5fe0ff'); bar(56, 'LAZER', S.en, S.en > 0.12 ? '#5fe0ff' : '#ff6a4a'); bar(86, 'JET', P.fuel / P.tank, '#ffc914'); bar(116, 'ZIRH', P.hp / P.maxHp, P.hp > P.maxHp * 0.35 ? '#7be08a' : '#ff6a4a'); g.strokeStyle = '#5fe0ff'; g.lineWidth = 3; g.strokeRect(112, 150, 32, 34); g.strokeRect(119, 134, 18, 14); g.strokeRect(92, 152, 14, 40); g.strokeRect(150, 152, 14, 40); g.strokeRect(112, 188, 13, 48); g.strokeRect(131, 188, 13, 48); d.txt(Math.round(P.aimD || 0) + ' m', 212, 214, 24, '#fff'); d.done(); }
  function cam(dt) {
    const P = Player, c = Gfx.camera, ry = Forms.rig; S.camY = damp(S.camY === undefined || Math.abs(S.camY - pos.y) > 60 ? pos.y : S.camY, pos.y, S.on ? 7 : 14, dt); const near = P.cam === 2; ry.place(dt, pos.x, S.camY + (near ? 13.5 : 12.6), pos.z, near ? 13 : 24, near ? 4.4 : 3.2, 120); ry.fov(dt, 60 + (P.boosting ? 7 : 0) + S.jet * 4); void c;
  }
  function eye(dt) { const c = Gfx.camera, r = Forms.rig, cp = Math.cos(r.pitch); solve(0, 0); grp.updateWorldMatrix(true, false); tor.updateWorldMatrix(true, false); _v.set(...EYE).applyMatrix4(tor.matrixWorld); c.position.copy(_v); tor.getWorldQuaternion(_q); _w.set(0, 0, -1).applyQuaternion(_q); c.up.set(0, 1, 0).applyQuaternion(_q); _d.set(-Math.sin(r.yaw) * cp, -Math.sin(r.pitch), -Math.cos(r.yaw) * cp).lerp(_w, 0.4).normalize().multiplyScalar(40).add(_v); c.lookAt(_d); r.fov(dt, 70); }
  const O = {
    build, twin, mats: () => [mat], enter, step, cam, eye, pose, S, pos, size: 3, camD: 24, cube: 0.62, armor: 0.36, sun: 78, tall: true, spaceFire: false, names: ['PLAZMA', 'LAZER', 'FÜZE', 'YUMRUK'], slots: [() => [Math.round(S.en * 100), 100, S.en], null, ['∞', 0, 0]], fuelName: 'Jet', boostName: 'Koş', hint: 'WASD yürü · Boşluk zıpla, basılı tut süzül · Shift koş · Sol tık plazma · R göğüs lazeri · B yumruk · Yüksekten in: yer sarsılır',
    inside(on) { cab.visible = on; chest.visible = !on; head.visible = !on; }, gauge(k) { k.dial(Math.round(Player.speed * 3.6), 'km/sa', clamp(0.1 + S.run * 0.8 + S.jet * 0.2, 0, 1), S.on ? 'Y' : Math.round(pos.y) + 'm'); }, leave() { Sfx.motor(null); Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Ffb.relax(); Player.hitR2 = 13; S.beam = false; }
  };
  Forms.add('mech', O); return O;
})();
