'use strict';
/* İnsan boyundaki kahramanların ortak hareketi: yürüme ve koşma döngüsü, havadaki duruşlar, konma, takla, hedefe uzanan kollar.
   Her duruş 54 sayıdır (Insan.pose); durum değişince eski duruştan yenisine kısa bir geçişle varılır */

const Hareket = (() => {
  const I = Insan, { N, K, KE, KW, KC, KT, KF, KK, KA, KG, KO, pose, mix, footTo } = I, TA = TAU;
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion();
  /* t anındaki değer; aralar yumuşak */
  const key = (t, L) => { for (let i = 1; i < L.length; i++) if (t <= L[i][0]) { const a = L[i - 1], b = L[i], k = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), s = k * k * (3 - 2 * k); return a[1] + (b[1] - a[1]) * s; } return L[L.length - 1][1]; };
  const put = (p, i, a, b, c) => { p[i] = a; p[i + 1] = b; p[i + 2] = c; };

  /* ---------------- yürüme, koşma ---------------- */
  /* Saniyedeki çift adım sayısı */
  const freq = (v) => (v < 3 ? 0.55 + 0.32 * v : 1.51 + 0.034 * (v - 3));
  /* ph: 0..2π (sol ayağın yere değdiği an 0) · v: hız · o.lean: ek öne eğilme */
  const TOE = [[0, -0.7], [0.28, -1.5], [0.6, -0.75], [0.86, 0.12], [1, 0.2]], TOW = [[0, -0.62], [0.3, -0.7], [0.65, -0.1], [0.9, 0.2], [1, 0.22]];
  function run(p, ph, v, lean) {
    const w = 1 - smoothstep(1.9, 3.8, v), s = smoothstep(8, 16, v), r = 1 - w, f = freq(v), be = Math.min(lerp(0.4, 0.62, w), 0.85 * f / Math.max(v, 0.2)), len = Math.min(0.9, v * be / f), xf = len * lerp(0.34, 0.47, w), xb = xf - len, a0 = 0.07 + 0.08 * r, m = -Math.min(len * (1 - be) / be, 0.5 + 0.65 * r), H = lerp(0.06, 0.27 + 0.13 * s, r), X = [0, 0], U = ph / TA;
    const c2 = Math.cos(2 * TA * (U - be / 2)), le = lerp(0.03, 0.15 + 0.15 * s, r) + (lean || 0); put(p, 0, 0, -lerp(0.028, 0.085, r) + c2 * lerp(0.014, -0.034, r), 0.02 * r); const q = [];
    for (let i = 0; i < 2; i++) {
      const u = (U + (i ? 0.5 : 0) + 1) % 1; let x, y, n, o = 0; if (u < be) { const t = u / be; x = xf - len * t; y = a0 * smoothstep(0.45, 1, t); n = t < 0.22 ? lerp(0.2, 0, t / 0.22) : -lerp(0.62, 0.7, r) * smoothstep(0.5, 1, t); o = 0.55 * smoothstep(0.55, 0.95, t); }
      else { const t = (u - be) / (1 - be), t2 = t * t, t3 = t2 * t; x = (2 * t3 - 3 * t2 + 1) * xb + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * xf + (t3 - t2) * m; y = a0 * (1 - t) * (1 - t) + H * Math.pow(Math.sin(Math.PI * Math.pow(t, lerp(1, 0.78, r))), 1.15); n = lerp(key(t, TOE), key(t, TOW), w); }
      X[i] = x; q.push(y, n, o);
    }
    const d = clamp((X[0] - X[1]) / Math.max(len, 0.2), -1, 1), yp = lerp(0.1, 0.2, r); put(p, 3, le, -yp * d, -0.03 * d * r); put(p, 6, 0.06 + 0.05 * r, yp * 1.9 * d, 0.02 * d); put(p, 9, -(le + 0.08) * 0.85, -yp * 0.9 * d, 0); p[0] = -0.016 * w * Math.sin(ph);
    for (let i = 0; i < 2; i++) {
      const a = K.A[i], g = i ? d : -d, t = g * 0.5 + 0.5, e = 1 - g * g, W = w;      // g: bu kol önde mi (karşı bacakla birlikte)
      put(p, a, lerp(lerp(0.17, -0.02, t) + 0.05 * e, lerp(0.15, 0.1, t), W), lerp(lerp(-0.3, -0.1, t) - 0.12 * e, -0.485 + 0.03 * t, W), lerp(lerp(-0.25, 0.37, t), lerp(-0.13, 0.2, t), W)); put(p, a + KE, lerp(0.35, 0.25, W), lerp(lerp(-0.05, -1, t), -0.2, W), lerp(lerp(-1, -0.45, t), -1, W)); put(p, a + KW, 0.12, 0.15 * r, 0); p[a + KC] = lerp(0.7, 0.42, W); p[a + KT] = lerp(0.65, 0.35, W);
      put(p, a + KK, 0.05, 0.1, 1); put(p, a + KA, q[i * 3 + 1], 0.06, 0); p[a + KG] = 1; p[a + KO] = q[i * 3 + 2]; footTo(p, i, lerp(0.062, 0.085, W), 0.09 + q[i * 3], X[i]);
    }
    return p;
  }

  /* ---------------- duruşlar ---------------- */
  const P = {
    idle: pose({ p: [0.012, -0.022, 0], r: [0.0, 0.14, 0.015], b: [0.02, -0.08, -0.02], h: [0.04, -0.05, 0], aL: [0.15, -0.485, 0.06], aR: [0.17, -0.47, 0.1], e: [0.55, 0, -0.8], c: [0.45, 0.35], n: [0, 0.22], g: 1 }),
    rise: pose({ p: [0, 0, 0], r: [0.12, 0, 0], b: [0.05, 0.15, 0], h: [-0.12, 0, 0], aL: [0.26, 0.3, 0.24], aR: [0.24, -0.38, -0.18], eL: [1, -0.4, -0.2], eR: [0.4, 0, -1], c: [0.4, 0.3], fL: [0.05, -0.76, -0.24], fR: [0.05, -0.4, 0.36], nL: [-0.75, 0.05], nR: [-0.35, 0.05] }),
    fall: pose({ r: [0.16, 0, 0], b: [-0.06, -0.12, 0], h: [0.12, 0, 0], aL: [0.45, 0.14, 0.08], aR: [0.46, 0.06, -0.1], e: [0.2, -0.6, -1], c: [0.12, 0.1], fL: [0.13, -0.6, 0.26], fR: [0.12, -0.7, -0.2], nL: [-0.4, 0.1], nR: [-0.65, 0.1] }),
    dive: pose({ r: [0.02, 0, 0], b: [-0.1, 0, 0], h: [-0.5, 0, 0], a: [0.17, -0.47, -0.14], e: [0.6, 0, -1], c: [0.15, 0.2], fL: [0.03, -0.825, -0.06], fR: [0.03, -0.8, -0.14], n: [-0.95, 0.04] }),
    tuck: pose({ r: [0.5, 0, 0], b: [0.62, 0, 0], h: [0.45, 0, 0], a: [0.13, -0.33, 0.3], e: [1, -0.3, -0.3], c: [0.75, 0.6], fL: [0.06, -0.24, 0.36], fR: [0.06, -0.3, 0.32], n: [-0.6, 0.08] }),
    hero: pose({ p: [0, -0.52, 0.02], r: [0.5, 0, 0], b: [0.45, 0.1, 0], h: [-0.75, 0, 0], aL: [0.05, -0.42, 0.34], aR: [0.42, 0.02, -0.22], eL: [1, -0.1, -0.4], eR: [0.2, 0.3, -1], c: [0.1, 0.1], fL: [0.16, -0.36, 0.3], fR: [0.2, -0.5, -0.36], n: [0, 0.2] }),
    squat: pose({ p: [0, -0.3, 0.03], r: [0.34, 0.1, 0], b: [0.3, -0.05, 0], h: [-0.45, 0, 0], aL: [0.2, -0.36, 0.26], aR: [0.24, -0.34, 0.2], e: [1, -0.2, -0.5], c: [0.45, 0.4], n: [0, 0.3], g: 1 }),
    perch: pose({ p: [0, -0.5, 0.05], r: [0.42, 0, 0], b: [0.42, -0.16, 0], h: [-0.6, 0.12, 0], aL: [0.0, -0.36, 0.33], aR: [0.08, -0.5, 0.06], eL: [1, -0.2, 0], eR: [0.8, 0, -0.8], c: [0.4, 0.4], n: [0, 0.4], g: 1 })
  };
  /* yere basan duruşların ayakları */
  footTo(P.idle, 0, 0.115, 0.09, 0.07); footTo(P.idle, 1, 0.125, 0.09, -0.08); footTo(P.squat, 0, 0.16, 0.09, 0.14); footTo(P.squat, 1, 0.17, 0.09, -0.14); footTo(P.perch, 0, 0.15, 0.09, 0.1); footTo(P.perch, 1, 0.17, 0.1, -0.02); footTo(P.hero, 0, 0.24, 0.09, 0.3); footTo(P.hero, 1, 0.24, 0.13, -0.42); { const a = K.A[1]; put(P.hero, a + KK, 0.45, -0.7, 0.8); put(P.hero, a + KA, -0.75, 0.2, 0); P.hero[a + KG] = 1; P.hero[a + KO] = 0.8; const b = K.A[0]; put(P.hero, b + KK, 0.35, 0.3, 1); P.hero[b + KG] = 1; put(P.hero, b + KA, 0, 0.3, 0); }
  /* Soluk alma ve küçük salınım */
  function breathe(p, t, k) { const s = Math.sin(t * 1.55), c = Math.sin(t * 0.62 + 1); p[6] += 0.014 * s * k; p[9] -= 0.016 * s * k; p[1] += 0.0025 * s * k; for (const a of K.A) { p[a + 1] += 0.004 * s * k; p[a] += 0.004 * c * k; } p[10] += 0.32 * k * Math.sin(t * 0.31) * smoothstep(0.55, 0.9, Math.abs(Math.sin(t * 0.155 + 0.6))); p[7] += 0.03 * c * k; }
  /* Havada savrulan kol ve bacaklar */
  function flutter(p, t, k) { for (let i = 0; i < 2; i++) { const a = K.A[i], s = Math.sin(t * 9 + i * 2.4), c = Math.sin(t * 7.3 + i * 1.7); p[a + 1] += 0.035 * s * k; p[a + 2] += 0.03 * c * k; p[a + KF + 2] += 0.05 * c * k; p[a + KF + 1] += 0.02 * s * k; } p[8] += 0.03 * Math.sin(t * 6.1) * k; }

  /* ---------------- geçişler ---------------- */
  class Anim {
    constructor(rig) { this.rig = rig; this.tar = new Float32Array(N); this.from = new Float32Array(N); this.out = new Float32Array(N); this.fin = new Float32Array(N); this.k = 1; this.dur = 0.2; this.key = null; this.out.set(P.idle); this.w = [0, 0]; }
    /* yeni durum: elde ne duruş varsa oradan başlar */
    to(k, dur) { if (k === this.key) return false; this.key = k; this.from.set(this.out); this.k = dur > 0 ? 0 : 1; this.dur = dur || 0.2; return true; }
    /* tar hazırlandıktan sonra: geçişi uygular, son duruşu fin'e yazar */
    blend(dt) { if (this.k < 1) this.k = Math.min(1, this.k + dt / this.dur); const t = this.k, s = 1 - (1 - t) * (1 - t) * (1 - t); mix(this.out, this.from, this.tar, s); this.fin.set(this.out); return this.fin; }
  }
  /* Kolu dünyadaki bir yöne uzatır. q: gövde grubunun dönüşü · o: { e: dirsek, w: bilek, c: parmak, t: başparmak } */
  const EL = [0.9, -0.5, -0.4], WR = [0, 0, 0];
  function reach(p, rig, q, i, dx, dy, dz, len, w, o) {
    if (w <= 0.001) return; const s = i ? 1 : -1, a = K.A[i], e = (o && o.e) || EL, r = (o && o.w) || WR; _q.copy(q).multiply(rig.b[2].quaternion).invert(); _v.set(dx, dy, dz).applyQuaternion(_q).normalize().multiplyScalar(len); const f = (j, v) => { p[a + j] += (v - p[a + j]) * w; };
    f(0, _v.x * s); f(1, _v.y); f(2, -_v.z); for (let j = 0; j < 3; j++) { f(KE + j, e[j]); f(KW + j, r[j]); } f(KC, o && o.c !== undefined ? o.c : 0.95); f(KT, o && o.t !== undefined ? o.t : 0.8);
  }
  /* Yukarı ekseni ve ön yönü verilen dönüş (ön: -Z) */
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
  function face(q, ux, uy, uz, fx, fy, fz) { _y.set(ux, uy, uz).normalize(); _z.set(-fx, -fy, -fz); _z.addScaledVector(_y, -_z.dot(_y)); if (_z.lengthSq() < 1e-6) _z.set(0, 1, 0).addScaledVector(_y, -_y.y); _z.normalize(); _x.crossVectors(_y, _z); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); }

  return { run, freq, key, P, breathe, flutter, Anim, reach, face, put };
})();
