'use strict';
/* Yıkım: ince kuleler devrilir ve çarptığı binayı da sürükler, geniş binalar katları ezilerek çöker. Bina katlarından kesilir;
   her parça kendi ağırlığı ve dönüşüyle düşer, kesiklerin içinde döşeme, kolon ve demir görünür. Cephedeki isabet delikleri de burada */

const Wreck = (() => {
  const list = [], G = 15, MAXW = 6, HEAPS = 72, HOLES = 80, L = Mats.L, V3 = () => new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);
  const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _r = V3(), _t = V3(), _s = V3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _col = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  let chain = 0;
  let grp = null, heapM = null, heaps = [], heapN = 0, holeM = null, holes = [], holeN = 0;

  /* ---------------- binayı katlardan kesme ---------------- */
  function clip(q, y, keep) { const r = []; for (let i = 0; i < q.length; i++) { const a = q[i], c = q[(i + 1) % q.length], da = (a[1] - y) * keep, dc = (c[1] - y) * keep; if (da >= 0) r.push(a); if ((da >= 0) !== (dc >= 0)) { const t = da / (da - dc), v = new Array(12); for (let k = 0; k < 12; k++) v[k] = a[k] + (c[k] - a[k]) * t; r.push(v); } } return r; }
  function slice(b, cuts) {
    const n = cuts.length - 1, segs = []; for (let i = 0; i < n; i++) segs.push(new Map()); const at = (s, M) => { let a = segs[s].get(M); if (!a) { a = []; segs[s].set(M, a); } return a; };
    for (const p of b.parts) {
      const geo = p.g.mesh.geometry, A = geo.attributes, P = p.g.base, N = A.normal.array, T = A.uv.array, K = A.color.array, E = A.aGlow ? A.aGlow.array : null, I = geo.index.array, M = p.g.mesh.material;
      const V = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], T[i * 2], T[i * 2 + 1], K[i * 3], K[i * 3 + 1], K[i * 3 + 2], E ? E[i] : 0];
      for (let k = p.i0, e = p.i0 + p.ni; k < e; k += 3) {
        const a = V(I[k]), c = V(I[k + 1]), d = V(I[k + 2]), lo = Math.min(a[1], c[1], d[1]), hi = Math.max(a[1], c[1], d[1]); let s0 = 0; while (s0 < n - 1 && lo >= cuts[s0 + 1] - 0.02) s0++; let s1 = s0; while (s1 < n - 1 && hi > cuts[s1 + 1] + 0.02) s1++;
        if (s0 === s1) { at(s0, M).push(a, c, d); continue; }
        for (let s = s0; s <= s1; s++) { let q = [a, c, d]; if (s > s0) q = clip(q, cuts[s], 1); if (s < s1) q = clip(q, cuts[s + 1], -1); const o = at(s, M); for (let j = 1; j < q.length - 1; j++) o.push(q[0], q[j], q[j + 1]); }
      }
    }
    return segs;
  }
  /* Köşeler özgün yerinde kalır; yer değiştirme matristedir (kaplama parçayla döner) */
  function meshOf(vs, M) {
    const n = vs.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3), T = new Float32Array(n * 2), K = new Float32Array(n * 3), E = new Float32Array(n); for (let i = 0; i < n; i++) { const v = vs[i]; P[i * 3] = v[0]; P[i * 3 + 1] = v[1]; P[i * 3 + 2] = v[2]; N[i * 3] = v[3]; N[i * 3 + 1] = v[4]; N[i * 3 + 2] = v[5]; T[i * 2] = v[6]; T[i * 2 + 1] = v[7]; K[i * 3] = v[8]; K[i * 3 + 1] = v[9]; K[i * 3 + 2] = v[10]; E[i] = v[11]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(E, 1)); g.computeBoundingSphere(); const o = new THREE.Mesh(g, M); o.castShadow = o.receiveShadow = true; return o;
  }
  /* Kırık kat: döşeme, yarım duvarlar, kolon kökleri, eğri demirler. d: +1 üste, −1 alta bakan kesik */
  const CON = [0.42, 0.40, 0.37], CDK = [0.17, 0.165, 0.155], RST = [0.24, 0.11, 0.055];
  function cap(g, x0, z0, x1, z1, y, d) {
    const w = x1 - x0, l = z1 - z0, bx = (ax, az, cx, cz, h, c) => g.box(Math.min(ax, cx), d > 0 ? y : y - h, Math.min(az, cz), Math.max(ax, cx), d > 0 ? y + h : y, Math.max(az, cz), c, L.CONCRETE, true);
    if (d > 0) g.top(x0, z0, x1, z1, y, 0, 0, 0, 0, CDK[0], CDK[1], CDK[2], L.CONCRETE); else g.quad(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1, 0, -1, 0, 0, 0, 0, 0, CDK[0], CDK[1], CDK[2], L.CONCRETE);
    for (const s of [0, 1]) { const nx = Math.max(2, Math.round(w / 3.4)), nz = Math.max(2, Math.round(l / 3.4)), zz = s ? z1 - 0.45 : z0, xx = s ? x1 - 0.45 : x0; for (let i = 0; i < nx; i++) if (Math.random() < 0.72) bx(x0 + w * i / nx, zz, x0 + w * (i + 1) / nx, zz + 0.45, rnd(0.25, 2.9), CON); for (let i = 0; i < nz; i++) if (Math.random() < 0.72) bx(xx, z0 + l * i / nz, xx + 0.45, z0 + l * (i + 1) / nz, rnd(0.25, 2.9), CON); }
    const kx = clamp(Math.round(w / 8), 1, 4), kz = clamp(Math.round(l / 8), 1, 4); for (let i = 1; i <= kx; i++) for (let j = 1; j <= kz; j++) { const px = x0 + w * i / (kx + 1), pz = z0 + l * j / (kz + 1), h = rnd(0.6, 3.6); bx(px - 0.42, pz - 0.42, px + 0.42, pz + 0.42, h, CON); for (let k = 0; k < 4; k++) { const e = rnd(0.5, 1.8), ox = (k & 1 ? 0.3 : -0.3), oz = (k & 2 ? 0.3 : -0.3), o = d > 0 ? y + h : y - h; _m.makeRotationFromEuler(new THREE.Euler(rnd(-0.5, 0.5), 0, rnd(-0.5, 0.5))).setPosition(px + ox, o + d * e * 0.45, pz + oz); g.add(rod(), _m2.copy(_m).scale(_s.set(0.06, e, 0.06)), RST, L.CONCRETE); } }
    if (w > 9 && l > 9) { const a = rnd(0.25, 0.6), f = 3.3; const X = Math.random() < 0.5 ? [x0 + 0.5, x0 + w * a] : [x1 - w * a, x1 - 0.5], Z = Math.random() < 0.5 ? [z0 + 0.5, z0 + l * rnd(0.4, 0.9)] : [z1 - l * rnd(0.4, 0.9), z1 - 0.5]; g.box(X[0], y + d * f - 0.16, Z[0], X[1], y + d * f + 0.16, Z[1], CON, L.CONCRETE, true); }
  }
  let _rod = null; const rod = () => _rod || (_rod = new THREE.BoxGeometry(1, 1, 1));

  /* ---------------- toz ---------------- */
  function dust(x, y, z, vx, vy, vz, s, life, a) { const g = rnd(0.46, 0.62); Gfx.smoke.emit(x, y, z, vx, vy, vz, life, s * 0.35, s, g, g * 0.955, g * 0.875, a || 0.52, 0.95, 0.22); }
  const thin = () => (Gfx.lite ? 0.55 : 1);
  function ringDust(x, y, z, r, n, sp, s) { n = Math.round(n * thin()); for (let i = 0; i < n; i++) { const a = Math.random() * TAU, c = Math.cos(a), q = Math.sin(a), v = sp * rnd(0.4, 1); dust(x + c * r * rnd(0.5, 1), y + rnd(0.5, 5), z + q * r * rnd(0.5, 1), c * v, rnd(0.5, 5), q * v, s * rnd(0.7, 1.4), rnd(3.4, 6.5)); } }

  /* ---------------- moloz yığınları ---------------- */
  function heapGeo() {
    const g = new GeoBuilder(true), R = new RNG(4711), R1 = (a, b) => a + R.next() * (b - a), NR = 11, NA = 34, H = []; for (let i = 0; i <= NR; i++) { H.push([]); for (let k = 0; k < NA; k++) { const u = i / NR; H[i].push(i === NR ? -0.04 : Math.max(0, (1 - u * u) * (0.62 + 0.1 * Math.sin(k * 0.55 + i * 0.9) + 0.07 * Math.sin(k * 1.31 - i * 1.7) + R1(-0.09, 0.09)) + R1(-0.02, 0.04))); } } H[0].fill(0.66);
    const P = (i, k) => { const a = k / NA * TAU, r = i / NR * (1 + (i > 2 ? Math.sin(k * 2.3 + i) * 0.09 : 0)); return [Math.cos(a) * r, H[i][k % NA], Math.sin(a) * r]; }; for (let i = 0; i < NR; i++) for (let k = 0; k < NA; k++) { const a = P(i, k), b = P(i, k + 1), c = P(i + 1, k + 1), d = P(i + 1, k), t = 0.33 + 0.09 * Math.sin(k * 0.8 + i) + R1(-0.09, 0.09), C3 = [t, t * 0.965, t * 0.9], v = (p) => g._v(p[0], p[1], p[2], null, C3, L.CONCRETE); g._flatTri(v(a), v(b), v(c)); g._flatTri(v(a), v(c), v(d)); }
    for (let i = 0; i < 190; i++) { const a = R1(0, TAU), r = Math.sqrt(R.next()) * (i % 5 ? 0.92 : 1.12), big = i < 26, sx = big ? R1(0.1, 0.24) : R1(0.02, 0.075), sy = big ? R1(0.03, 0.07) : R1(0.03, 0.1), sz = big ? R1(0.08, 0.2) : R1(0.02, 0.075), t = R1(0.2, 0.6), hue = R.next(), DC = hue < 0.1 && !big ? [t * 0.95, t * 0.6, t * 0.46] : hue < 0.2 && !big ? [t * 0.55, t * 0.66, t * 0.76] : hue < 0.27 ? [t * 0.24, t * 0.24, t * 0.25] : [t, t * 0.96, t * 0.9]; _m.makeRotationFromEuler(new THREE.Euler(R1(-0.7, 0.7), R1(0, TAU), R1(-0.7, 0.7))).setPosition(Math.cos(a) * r, Math.max(0, 1 - r * r) * 0.64 + 0.02, Math.sin(a) * r); g.add(rod(), _m.scale(_s.set(sx, sy, sz)), DC, L.CONCRETE); }
    for (let i = 0; i < 20; i++) { const a = R1(0, TAU), r = R1(0.05, 0.85), hh = R1(0.3, 0.75), ww = R1(0.05, 0.13), t = R1(0.34, 0.62), y = Math.max(0, 1 - r * r) * 0.6 + hh * 0.3, M = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(R1(-0.5, 0.5), R1(0, TAU), R1(-0.5, 0.5))).setPosition(Math.cos(a) * r, y, Math.sin(a) * r), C1 = [t, t * 0.96, t * 0.88]; for (const [ox, oy, sx, sy] of [[-0.36, 0, 0.28, 1], [0.36, 0, 0.28, 1], [0, -0.36, 0.46, 0.28], [0, 0.4, 0.46, 0.2]]) g.add(rod(), _m.makeScale(ww * sx, hh * sy, 0.016).setPosition(ox * ww, oy * hh, 0).premultiply(M), C1, L.CONCRETE); }       // ayakta kalmış, pencere boşluklu duvar parçaları
    for (let i = 0; i < 26; i++) { const a = R1(0, TAU), r = R1(0, 0.8); _m.makeRotationFromEuler(new THREE.Euler(R1(-0.9, 0.9), 0, R1(-0.9, 0.9))).setPosition(Math.cos(a) * r, (1 - r * r) * 0.66 + 0.1, Math.sin(a) * r); g.add(rod(), _m.scale(_s.set(0.008, R1(0.2, 0.42), 0.008)), RST, L.CONCRETE); }
    return g.build(false);
  }
  /* stay: saniye sonra yere karışır; 0: kalıcı */
  function heap(x, z, sx, sz, h, stay, yaw) {
    const i = heapN++ % HEAPS, y = City.groundY(x, z); if (y < -1) return; yaw = (yaw || 0) + (Math.random() < 0.5 ? Math.PI : 0) + rnd(-0.05, 0.05); heaps[i] = { i, x, y, z, sx, sz, h, stay, t: 0, yaw, c: Math.cos(yaw), s: Math.sin(yaw), r2: Math.max(sx, sz) ** 2, k: 0, live: true }; heapM.count = Math.min(HEAPS, heapN); const t = rnd(0.82, 1.12); heapM.setColorAt(i, _col.setRGB(t, t * 0.99, t * 0.97)); heapM.instanceColor.needsUpdate = true;
  }
  /* Molozun yüzeyi (yoksa çok aşağı) */
  function hump(x, z) { let y = -1e3; for (const o of heaps) { if (!o || o.k < 0.05) continue; const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > o.r2) continue; const u = (dx * o.c - dz * o.s) / o.sx, v = (dx * o.s + dz * o.c) / o.sz, q = u * u + v * v; if (q < 1) y = Math.max(y, o.y + o.h * o.k * 0.6 * (1 - q)); } return y; }
  /* Yolun önünü kapatan moloza uzaklık */
  function block(x, z, fx, fz) { let d = 1e3; for (const o of heaps) { if (!o || o.k < 0.2) continue; const dx = o.x - x, dz = o.z - z, f = dx * fx + dz * fz, R = Math.sqrt(o.r2); if (f < -R || f > 44 + R || Math.abs(dz * fx - dx * fz) > R) continue; for (let s = 2; s < Math.min(d, 44); s += 3) if (hump(x + fx * s, z + fz * s) > 0.7) { d = s; break; } } return d; }
  function heapTick(dt) {
    let ch = false; for (const o of heaps) { if (!o || !o.live) continue; const rising = o.t < 1.6, going = o.stay && o.t > o.stay; o.t += dt; if (!rising && !going) continue; let k = rising ? 1 - Math.pow(1 - Math.min(1, o.t / 1.6), 2) : Math.max(0, 1 - (o.t - o.stay) / (o.fd || 9)); if (going && k <= 0) { o.live = false; k = 0; } o.k = k; _m.compose(_a.set(o.x, o.y - 0.05, o.z), _q.setFromAxisAngle(UP, o.yaw), _s.set(o.sx * (0.8 + 0.2 * k), Math.max(0.001, o.h * k), o.sz * (0.8 + 0.2 * k))); heapM.setMatrixAt(o.i, k > 0 ? _m : ZERO); ch = true; } if (ch) heapM.instanceMatrix.needsUpdate = true;
  }

  /* ---------------- cephedeki delikler ---------------- */
  function holeTex() {
    const S = 256, c = makeCanvas(S * 2, S), g = c.getContext('2d'), R = new RNG(99); for (let q = 0; q < 2; q++) {
      const ox = q * S + S / 2, oy = S / 2, edge = (r, j, n) => { const P = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, k = r * (1 - j + R.next() * j * 2) * (i % 3 ? 1 : 0.9) * (1 + 0.12 * Math.sin(a * 2 + q)); P.push([ox + Math.cos(a) * k, oy + Math.sin(a) * k * 0.92]); } return P; }, path = (P) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };
      const s = g.createRadialGradient(ox, oy, 40, ox, oy, 126); s.addColorStop(0, 'rgba(12,11,10,.85)'); s.addColorStop(0.55, 'rgba(16,14,12,.5)'); s.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = s; g.fillRect(q * S, 0, S, S); g.strokeStyle = 'rgba(14,13,12,.75)'; for (let i = 0; i < 13; i++) { let a = R.next() * TAU, x = ox + Math.cos(a) * 58, y = oy + Math.sin(a) * 54; g.lineWidth = 1 + R.next() * 1.6; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { a += (R.next() - 0.5) * 0.9; x += Math.cos(a) * (6 + R.next() * 10); y += Math.sin(a) * (6 + R.next() * 10); g.lineTo(x, y); } g.stroke(); }
      const E = edge(72, 0.17, 34); path(E); g.fillStyle = '#5f5a52'; g.fill(); g.save(); path(E.map(p => [ox + (p[0] - ox) * (0.88 + 0.08 * Math.sin(p[0])) + 1, oy + (p[1] - oy) * (0.88 + 0.08 * Math.cos(p[1] * 1.7)) + 2])); g.clip(); const d = g.createLinearGradient(0, oy - 60, 0, oy + 60); d.addColorStop(0, '#050506'); d.addColorStop(1, '#1b1917'); g.fillStyle = d; g.fillRect(q * S, 0, S, S); for (const y of [oy - 34, oy + 6, oy + 44]) { g.fillStyle = '#4d4944'; g.fillRect(q * S, y, S, 5); g.fillStyle = '#25221f'; g.fillRect(q * S, y + 5, S, 5); } g.fillStyle = '#35322e'; for (const x of [ox - 26, ox + 30]) g.fillRect(x, 0, 7, S); g.restore(); g.strokeStyle = '#5b2f1c'; g.lineWidth = 1.8; for (let i = 0; i < 9; i++) { const a = R.next() * TAU, x = ox + Math.cos(a) * 60, y = oy + Math.sin(a) * 55; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x - Math.cos(a) * 14, y - Math.sin(a) * 10 + 4, x - Math.cos(a) * 22 + (R.next() - 0.5) * 14, y - Math.sin(a) * 18 + 9); g.stroke(); }
    }
    return canvasTexture(c, true, false, 4);
  }
  /* Patlamaya en yakın cephe yüzüne delik açar */
  function hole(b, x, y, z, r) {
    if (!b || !b.alive || !holeM || y < 1.5) return; const C = City.cols; let best = 5, H = null;
    if (b.round) { const Q = b.round, n = Q.length; if (y > b.h - 2) return; for (let i = 0; i < n; i++) { const p = Q[i], q = Q[(i + 1) % n], ex = q[0] - p[0], ez = q[1] - p[1], l = Math.hypot(ex, ez), nx = -ez / l, nz = ex / l, d = Math.abs((x - p[0]) * nx + (z - p[1]) * nz), t = clamp(((x - p[0]) * ex + (z - p[1]) * ez) / (l * l), 0, 1), e = Math.hypot(x - p[0] - ex * t, z - p[1] - ez * t); if (e < best) { best = e; H = [p[0] + ex * 0.5, p[1] + ez * 0.5, nx, nz]; r = Math.min(r, l * 0.42); } void d; } }
    else for (const c of b.cols) { if (y < C.y0[c] || y > C.y1[c] - 1 || C.x1[c] - C.x0[c] < 5 || C.z1[c] - C.z0[c] < 5) continue; const inX = x > C.x0[c] - 0.6 && x < C.x1[c] + 0.6, inZ = z > C.z0[c] - 0.6 && z < C.z1[c] + 0.6; if (inZ) for (const s of [0, 1]) { const f = s ? C.x1[c] : C.x0[c], d = Math.abs(x - f); if (d < best) { best = d; H = [f, z, s ? 1 : -1, 0, C.z0[c], C.z1[c], C.y1[c]]; } } if (inX) for (const s of [0, 1]) { const f = s ? C.z1[c] : C.z0[c], d = Math.abs(z - f); if (d < best) { best = d; H = [x, f, 0, s ? 1 : -1, C.x0[c], C.x1[c], C.y1[c]]; } } }
    if (!H) return; if (H.length > 4) { const w = H[5] - H[4]; r = Math.min(r, w * 0.36, H[6] * 0.4); const u = H[2] ? 1 : 0; H[u] = clamp(H[u], H[4] + r * 0.75, H[5] - r * 0.75); y = Math.min(y, H[6] - r * 0.7); } y = Math.max(y, r * 0.75); for (const o of holes) if (o && o.b === b && Math.hypot(o.x - H[0], o.y - y, o.z - H[1]) < r * 0.8) return;
    const i = holeN++ % HOLES; holes[i] = { b, x: H[0], y, z: H[1] }; _q.setFromAxisAngle(UP, Math.atan2(H[2], H[3])); _m.compose(_a.set(H[0] + H[2] * 0.2, y, H[1] + H[3] * 0.2), _q, _s.set(r * 2.6 * (Math.random() < 0.5 ? -1 : 1), r * 2.6, 1)); holeM.setMatrixAt(i, _m); holeM.count = Math.min(HOLES, holeN); holeM.instanceMatrix.needsUpdate = true;
    const n = Math.round(9 * thin()); for (let k = 0; k < n; k++) dust(H[0] + H[2] * 1.5, y + rnd(-r, r) * 0.5, H[1] + H[3] * 1.5, H[2] * rnd(3, 13) + rnd(-3, 3), rnd(-3, 3), H[3] * rnd(3, 13) + rnd(-3, 3), r * rnd(1, 2), rnd(1.6, 3.2), 0.45); Fx.debris(H[0] + H[2] * 2, y, H[1] + H[3] * 2, Math.round(r * 1.6), 13, b.tint || CON, 0.55); if (r > 4) Fx.smokeColumn(H[0] + H[2] * 0.6, y, H[1] + H[3] * 0.6, 11, 0.5);
  }
  function unhole(b) { let ch = false; holes.forEach((o, i) => { if (o && o.b === b) { holeM.setMatrixAt(i, ZERO); holes[i] = null; ch = true; } }); if (ch) holeM.instanceMatrix.needsUpdate = true; }

  /* ---------------- yıkımın başlaması ---------------- */
  function start(b) {
    b.gen = b.push ? b.push.gen : chain; if (!grp || !b.parts.length) return false; unhole(b); const live = list.filter(w => w.mode !== 'rest'); if (live.length >= (Gfx.lite ? 3 : MAXW)) return false; const C = City.cols; let M = -1, area = 0;
    for (const c of b.cols) { const a = (C.x1[c] - C.x0[c]) * (C.z1[c] - C.z0[c]); if (a < 60) continue; if (M < 0 || C.y1[c] > C.y1[M] + 1 || (C.y1[c] > C.y1[M] - 1 && a > area)) { M = c; area = a; } }
    const X0 = M < 0 ? b.x0 : C.x0[M], X1 = M < 0 ? b.x1 : C.x1[M], Z0 = M < 0 ? b.z0 : C.z0[M], Z1 = M < 0 ? b.z1 : C.z1[M], top = M < 0 ? b.h : C.y1[M]; let yb = 0; for (const c of b.cols) if (c !== M && C.y0[c] < 3 && C.y1[c] < top * 0.62 && (C.x1[c] - C.x0[c]) * (C.z1[c] - C.z0[c]) > area * 1.25) yb = Math.max(yb, C.y1[c]);
    const hw = (X1 - X0) / 2, hd = (Z1 - Z0) / 2, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2, tall = top - yb, tilt = tall > 34 && tall / (Math.min(hw, hd) * 2) > 1.75, P = Player; let dx, dz;
    if (b.push) { dx = b.push.x; dz = b.push.z; } else { dx = b.cx - P.x; dz = b.cz - P.z; const l = Math.hypot(dx, dz) || 1, a = Math.atan2(dz, dx) + (l > 1500 ? rnd(-3, 3) : rnd(-0.35, 0.35)); dx = Math.cos(a); dz = Math.sin(a); }
    { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    if (tilt) { let best = 0.62, bx = 0, bz = 0; for (const o of City.buildings) { if (!o.alive || o === b || o.h < tall * 0.3) continue; const ox = o.cx - cx, oz = o.cz - cz, l = Math.hypot(ox, oz); if (l > tall * 0.9 || l < 5) continue; const dev = Math.acos(clamp((ox * dx + oz * dz) / l, -1, 1)) + (o.h < tall * 0.5 ? 0.12 : 0); if (dev < best) { best = dev; bx = ox / l; bz = oz / l; } } if (bx || bz) { dx = bx; dz = bz; } }
    b.fall = [dx, dz]; const cuts = [-60], up0 = yb > 5 ? 1 : 0; if (up0) cuts.push(yb); const n = tilt ? clamp(Math.round(tall / 27), 3, 6) : clamp(Math.round(tall / 17), 2, 5); for (let i = 1; i < n; i++) cuts.push(yb + Math.round((tall * i / n + rnd(-0.1, 0.1) * tall / n) / 3.3) * 3.3); cuts.push(1e4);
    const S = slice(b, cuts), W = { b, mode: tilt ? 'tilt' : 'drop', segs: [], t: 0, th: 0, om: 0.09, k: clamp(34 / tall, 0.24, 0.85), sink: 0, vs: 0, br: rnd(0.44, 0.8), dx, dz, ax: V3().set(dz, 0, -dx), top, yb, tall, hit: new Set([b]), gen: b.push ? b.push.gen : 0, ck: 0, dt: 0, hw, hd, cx, cz, lean: rnd(0.04, 0.15) * (Math.random() < 0.5 ? -1 : 1) };
    W.e = hw * Math.abs(dx) + hd * Math.abs(dz); W.pv = V3().set(cx + dx * W.e * 0.62, yb, cz + dz * W.e * 0.62);
    S.forEach((mp, i) => {
      const base = up0 && i === 0, y0 = i ? cuts[i] : 0, y1 = i === S.length - 1 ? top : cuts[i + 1], ox = base ? b.cx : cx, oz = base ? b.cz : cz, oy = (y0 + y1) / 2, g = new THREE.Group(), o = { g, base, y0, y1, p: V3().set(ox, oy, oz), c0: V3().set(ox, oy, oz), q: new THREE.Quaternion(), v: V3(), w: V3(), hx: base ? (b.x1 - b.x0) / 2 : hw, hy: (y1 - y0) / 2, hz: base ? (b.z1 - b.z0) / 2 : hd, cr: 0, ct: 0, rest: 0, hitT: -1, free: false, off: 0 };
      for (const [m, vs] of mp) if (vs.length) g.add(meshOf(vs, m)); const cg = new GeoBuilder(true); for (const c of b.cols) { const cx0 = C.x0[c], cx1 = C.x1[c], cz0 = C.z0[c], cz1 = C.z1[c]; if (cx1 - cx0 < 4 || cz1 - cz0 < 4) continue; if (i < S.length - 1 && C.y0[c] < y1 - 1 && C.y1[c] > y1 - 0.5) cap(cg, cx0 + 0.1, cz0 + 0.1, cx1 - 0.1, cz1 - 0.1, y1, 1); if (i > 0 && C.y0[c] < y0 + 0.5 && C.y1[c] > y0 + 1) cap(cg, cx0 + 0.1, cz0 + 0.1, cx1 - 0.1, cz1 - 0.1, y0, -1); }
      if (cg.n) { const m = new THREE.Mesh(cg.build(false), City.mats.w); m.castShadow = m.receiveShadow = true; g.add(m); } g.matrixAutoUpdate = false; pose(o); grp.add(g); W.segs.push(o);
    });
    for (const p of b.parts) { const pos = p.g.mesh.geometry.attributes.position; void p.g.base; pos.array.fill(0, p.v0 * 3, (p.v0 + p.n) * 3); pos.addUpdateRange(p.v0 * 3, p.n * 3); pos.needsUpdate = true; }
    list.push(W); ringDust(b.cx, 0, b.cz, Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.55, 26, 24, 26); if (b.push) b.push = null; return true;
  }
  /* Parçanın yerleşimi; ezilme, yere göre dikey bastırma olarak uygulanır */
  function pose(o) { const g = o.g; g.matrix.compose(o.p, o.q, _s.set(1, 1, 1)); g.matrix.multiply(_m.makeTranslation(-o.c0.x, -o.c0.y, -o.c0.z)); g.matrix.elements[13] += 0.02; if (o.cr > 0) { const y = o.gy || 0, k = 1 - o.cr * 0.94, w = 1 + o.cr * 0.22; _m.makeScale(w, k, w); _m.elements[12] = o.p.x * (1 - w); _m.elements[13] = y * (1 - k) - o.cr * 0.8; _m.elements[14] = o.p.z * (1 - w); g.matrix.premultiply(_m); } g.matrixWorldNeedsUpdate = true; }

  /* ---------------- devrilme ---------------- */
  /* Kule bir binaya çarptı: komşu yıkılırsa o da aynı yöne gider */
  function strike(W, b2, v, x, y, z) {
    if (W.hit.has(b2)) return; W.hit.add(b2); const m = clamp(W.b.maxHp / b2.maxHp, 0.4, 2.4), dmg = b2.maxHp * clamp((0.32 + v * 0.026) * m, 0.25, 1.4) * Math.pow(0.88, W.gen); b2.push = { x: W.dx, z: W.dz, gen: W.gen + 1 };
    for (let i = 0; i < 12 * thin(); i++) dust(x + rnd(-6, 6), y + rnd(-8, 8), z + rnd(-6, 6), rnd(-9, 9), rnd(-4, 6), rnd(-9, 9), rnd(16, 34), rnd(2.4, 4.5)); Fx.debris(x, y, z, 16, 20, W.b.tint || CON, 0.8); const d = Math.hypot(x - Player.x, z - Player.z); Sfx.explosion(1.1, d); if (d < 700) Player.shake(clamp(90 / (d + 50), 0, 1)); if (!W.b.far) World.hurtBuilding(b2, dmg); if (b2.alive) { b2.push = null; hole(b2, x, y, z, 7); }
  }
  function tiltTick(W, dt) {
    W.om += W.k * Math.sin(Math.max(W.th, 0.02)) * dt; W.th += W.om * dt; W.vs = Math.min(5, W.vs + dt * 3); W.sink = Math.min(W.tall * 0.05, W.sink + W.vs * dt); _q.setFromAxisAngle(W.ax, W.th);
    for (const o of W.segs) if (!o.base) { o.q.copy(_q); o.p.copy(o.c0).sub(W.pv).applyQuaternion(_q).add(W.pv); o.p.y -= W.sink; pose(o); }
    W.dt += dt; while (W.dt > 0.045) { W.dt -= 0.045 / thin(); const a = Math.random() * TAU, r = W.e; dust(W.pv.x + Math.cos(a) * r, W.yb + rnd(0, 6), W.pv.z + Math.sin(a) * r, Math.cos(a) * rnd(4, 16) + W.dx * 5, rnd(1, 6), Math.sin(a) * rnd(4, 16) + W.dz * 5, rnd(12, 28), rnd(2.6, 5)); if (Math.random() < 0.5) { const u = Math.random(); _a.set(0, u * W.tall, 0).applyQuaternion(_q).add(W.pv); Fx.debris(_a.x, _a.y - W.sink, _a.z, 1, 7, W.b.tint || CON, 0.9); } }
    let stop = false; W.ck -= dt; if (W.ck <= 0 && W.th > 0.1) { W.ck = 0.05; for (const f of [1, 0.86, 0.7, 0.54, 0.38, 0.22]) { _a.set(W.dx * W.e * 0.38, f * W.tall, W.dz * W.e * 0.38).applyQuaternion(_q).add(W.pv); _a.y -= W.sink; if (_a.y < 1 || City.sphereHit(_a.x, _a.y, _a.z, Math.min(5, W.e * 0.5)) < 0) continue; const b2 = City.hit.b; if (!b2 || b2 === W.b || !b2.alive || W.hit.has(b2)) continue; strike(W, b2, W.om * f * W.tall, _a.x, _a.y, _a.z); if (b2.alive) stop = true; else W.om *= 0.72; } }
    if (stop || W.th > W.br) release(W, stop);
  }
  function release(W, stop) {
    W.mode = 'free'; W.t = 0; for (const o of W.segs) { if (o.base) continue; o.free = true; o.w.copy(W.ax).multiplyScalar(W.om * (stop ? 0.3 : 1)); _r.copy(o.p).sub(W.pv); o.v.copy(o.w).cross(_r); o.v.y -= W.vs * 0.5; o.w.x += rnd(-0.16, 0.16); o.w.y += rnd(-0.12, 0.12); o.w.z += rnd(-0.16, 0.16); }
    for (const o of W.segs) if (!o.base) for (let i = 0; i < 5 * thin(); i++) { _a.set(rnd(-o.hx, o.hx), -o.hy, rnd(-o.hz, o.hz)).applyQuaternion(o.q).add(o.p); dust(_a.x, _a.y, _a.z, rnd(-6, 6), rnd(-2, 4), rnd(-6, 6), rnd(12, 24), rnd(2, 3.6)); Fx.debris(_a.x, _a.y, _a.z, 2, 9, W.b.tint || CON, 0.9); }
  }

  /* ---------------- serbest parça: köşe temaslı katı cisim ---------------- */
  function invI(o, v) { v.applyQuaternion(_qi.copy(o.q).invert()); v.x *= 3 / (o.hy * o.hy + o.hz * o.hz); v.y *= 3 / (o.hx * o.hx + o.hz * o.hz); v.z *= 3 / (o.hx * o.hx + o.hy * o.hy); return v.applyQuaternion(o.q); }
  function push(o, r, n, j) { o.v.addScaledVector(n, j); o.w.addScaledVector(invI(o, _d.copy(r).cross(n)), j); }
  const soft = (o, r, n) => 1 + _d.copy(invI(o, _d.copy(r).cross(n))).cross(r).dot(n);
  function bodyTick(W, o, dt) {
    if (o.cr >= 1) return; o.v.y -= G * dt; o.p.addScaledVector(o.v, dt); _q.set(o.w.x * dt * 0.5, o.w.y * dt * 0.5, o.w.z * dt * 0.5, 0).multiply(o.q); o.q.set(o.q.x + _q.x, o.q.y + _q.y, o.q.z + _q.z, o.q.w + _q.w).normalize(); const wl = o.w.length(); if (wl > 3) o.w.multiplyScalar(3 / wl); let pen = 0, J = 0, gx = 0, gz = 0;
    for (let k = 0; k < 8; k++) {
      const r = _r.set(k & 1 ? o.hx : -o.hx, k & 2 ? o.hy : -o.hy, k & 4 ? o.hz : -o.hz).applyQuaternion(o.q), x = o.p.x + r.x, z = o.p.z + r.z, gy = City.groundY(x, z), y = o.p.y + r.y - gy; if (y > 0) continue; o.gy = gy; if (-y > pen) { pen = -y; gx = x; gz = z; }
      _c.copy(o.w).cross(r).add(o.v); if (_c.y < 0) { const j = -1.04 * _c.y / soft(o, r, UP); push(o, r, UP, j); J = Math.max(J, j); _t.set(_c.x, 0, _c.z); const l = _t.length(); if (l > 0.05) { _t.multiplyScalar(-1 / l); push(o, r, _t, Math.min(0.75 * j, l / soft(o, r, _t))); } }
    }
    if (pen > 0) { o.p.y += pen * 0.45; const k = Math.exp(-1.6 * dt); o.v.multiplyScalar(k); o.w.multiplyScalar(k); o.ct += dt; if (o.hitT < 0 || (J > 7 && W.t - o.hitT > 0.5)) land(W, o, J, gx, gz); }
    /* düşerken başka binaya çarpma */
    o.ck = (o.ck || 0) - dt; if (o.ck <= 0 && o.p.y > 4) { o.ck = 0.06; if (City.sphereHit(o.p.x, o.p.y, o.p.z, Math.min(o.hx, o.hz) * 0.8) >= 0) { const b2 = City.hit.b; if (b2 && b2 !== W.b && b2.alive) { const v = o.v.length(); strike(W, b2, v, o.p.x, o.p.y, o.p.z); if (b2.alive) { o.v.x *= -0.2; o.v.z *= -0.2; o.v.y *= 0.5; } else o.v.multiplyScalar(0.7); } } }
    if (o.hitT >= 0) { const s = o.v.length(); o.rest = s < 2.5 ? o.rest + dt : 0; const goal = o.rest > 1.1 || o.ct > 3.4 ? 1 : 0.34; o.cr = Math.min(goal, o.cr + dt * (goal === 1 ? 0.62 : 1.5)); if (goal === 1) { if (!o.hp) { o.hp = 1; const r = Math.min(o.hx, o.hy, o.hz) * 0.62; _a.set(0, 1, 0).applyQuaternion(o.q); const lie = Math.abs(_a.y) < 0.6; heap(o.p.x, o.p.z, clamp((lie ? Math.min(o.hx, o.hz) : o.hx) * 1.2, 6, 34), clamp((lie ? o.hy : o.hz) * 1.2, 6, 34), clamp(r, 3, 8), 38, lie ? Math.atan2(_a.x, _a.z) : 0); } if (Math.random() < dt * 26 * thin()) { const a = Math.random() * TAU; dust(o.p.x + Math.cos(a) * o.hx, rnd(0, 4), o.p.z + Math.sin(a) * o.hz, Math.cos(a) * rnd(3, 10), rnd(1, 5), Math.sin(a) * rnd(3, 10), rnd(14, 26), rnd(2.5, 4.5)); } if (o.cr >= 1) { o.g.visible = false; } } }
    if (o.p.y < -14) { o.cr = 1; o.g.visible = false; }
    pose(o);
  }
  /* Yere çarpma: toz dalgası, sarsıntı, altındaki araçlar */
  function land(W, o, J, x, z) {
    const first = o.hitT < 0; o.hitT = W.t; const k = clamp(J / 22, 0.15, 1.2), r = Math.max(o.hx, o.hz) + 6, wet = !City.isLand(x, z), d = Math.hypot(x - Player.x, z - Player.z); if (wet) { Fx.splash(x, z, 3.2 * k + 1); return; }
    ringDust(o.p.x, 0, o.p.z, r * 0.7, 32 * k + 12, 36 * k + 9, 38); for (let i = 0; i < 9 * thin(); i++) dust(o.p.x + rnd(-1, 1) * r * 0.6, rnd(1, 8), o.p.z + rnd(-1, 1) * r * 0.6, rnd(-4, 4), rnd(5, 17), rnd(-4, 4), rnd(26, 46), rnd(4, 7.5), 0.6); Fx.debris(o.p.x, 3, o.p.z, Math.round(14 * k), 24 * k + 6, W.b.tint || CON, 1.1); Sfx.explosion(1.3 * k, d); if (d < 900) Player.shake(clamp(150 * k / (d + 60), 0, 1.4)); if (!first) return;
    Sfx.collapse(d); Fx.scorch(o.p.x, 0, o.p.z, r * 1.3); chain = W.gen + 1; if (W.b.far) World.ghost(W.b.far); World.shock(o.p.x, 1.5, o.p.z, r, 90 + 130 * k, false); World.ghost(null); chain = 0; if (d < r * 0.95 && Player.y < 16 && Player.alive && !Player.safe) { if (W.b.far) Online.blame(W.b.far); Player.damage(26 * k + 8, x, 2, z); }
  }

  /* ---------------- çökme: gövde kendi tozunun içine iner ---------------- */
  function dropTick(W, dt) {
    const w = W.b.x1 - W.b.x0, d = W.b.z1 - W.b.z0, end = W.top - 1.5; W.vs += G * 0.62 * dt; W.vs = Math.min(W.vs, 34); W.sink = Math.min(end, W.sink + W.vs * dt); const u = W.sink / Math.max(1, end);
    W.segs.forEach((o, i) => { if (o.base) return; const f = i / Math.max(1, W.segs.length - 1), a = W.lean * u * (0.35 + f), sh = Math.min(1, W.t * 3) * (1 - u) * 0.14; o.q.setFromAxisAngle(W.ax, a); o.p.set(o.c0.x + Math.sin(W.t * 47 + i) * sh + W.dx * W.lean * o.c0.y * u * 0.3, o.c0.y - W.sink * (1 + (1 - f) * 0.05) , o.c0.z + Math.cos(W.t * 41 + i * 2) * sh + W.dz * W.lean * o.c0.y * u * 0.3); o.g.visible = o.p.y + o.hy > -2; pose(o); });
    W.dt += dt; while (W.dt > 0.028) { W.dt -= 0.028 / thin(); const s = Math.floor(Math.random() * 4), t = Math.random(), px = s < 2 ? W.b.x0 + t * w : s === 2 ? W.b.x0 : W.b.x1, pz = s > 1 ? W.b.z0 + t * d : s ? W.b.z0 : W.b.z1, ox = px - W.b.cx, oz = pz - W.b.cz, l = Math.hypot(ox, oz) || 1, v = rnd(6, 20); dust(px, rnd(0, 9), pz, ox / l * v, rnd(1, 7), oz / l * v, rnd(16, 38), rnd(3, 6)); if (Math.random() < 0.3) Fx.debris(px, rnd(2, Math.max(4, (W.top - W.sink) * 0.5)), pz, 1, 9, W.b.tint || CON, 0.8); }
    if (!W.hp && W.t > 0.7) { W.hp = 1; heap(W.b.cx, W.b.cz, w * 0.6, d * 0.6, clamp(Math.sqrt(W.b.area) * 0.13 + W.top * 0.07, 3, 13), 0); }
    if (W.sink >= end && !W.done) { W.done = 1; const q = Math.hypot(W.b.cx - Player.x, W.b.cz - Player.z); ringDust(W.b.cx, 0, W.b.cz, Math.max(w, d) * 0.5, 30, 30, 36); Sfx.explosion(1, q); if (q < 700) Player.shake(clamp(110 / (q + 60), 0, 1)); W.mode = 'rest'; W.t = 0; Fx.smokeColumn(W.b.cx, 3, W.b.cz, 26, clamp(Math.sqrt(W.b.area) / 14, 1.2, 3.2)); }
  }
  /* Devrilen kulenin kaidesi: üstü gidince yerine çöker */
  function baseTick(W, dt) { for (const o of W.segs) { if (!o.base || o.done) continue; if (W.t < 0.6) continue; o.vv = (o.vv || 0) + G * 0.5 * dt; o.p.y -= o.vv * dt; pose(o); if (Math.random() < dt * 30 * thin()) { const a = Math.random() * TAU; dust(W.b.cx + Math.cos(a) * o.hx, rnd(0, 6), W.b.cz + Math.sin(a) * o.hz, Math.cos(a) * rnd(5, 16), rnd(1, 6), Math.sin(a) * rnd(5, 16), rnd(16, 34), rnd(3, 5.5)); } if (o.p.y + o.hy < 0) { o.done = true; o.g.visible = false; } } }

  function free(W) { for (const o of W.segs) { grp.remove(o.g); o.g.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); } }
  function update(dt) {
    if (!grp || dt <= 0) return; heapTick(dt); if (ups.length) upTick(dt);
    for (let i = list.length - 1; i >= 0; i--) {
      const W = list[i]; W.t += dt;
      if (W.mode === 'tilt') tiltTick(W, dt); else if (W.mode === 'drop') dropTick(W, dt);
      else if (W.mode === 'free') { const n = Math.min(4, Math.ceil(dt / 0.012)), h = dt / n; let open = false; for (let k = 0; k < n; k++) for (const o of W.segs) if (o.free) bodyTick(W, o, h); baseTick(W, dt); for (const o of W.segs) if (o.base ? !o.done : o.cr < 1) open = true; if (!W.hp) { W.hp = 1; heap(W.b.cx, W.b.cz, (W.b.x1 - W.b.x0) * 0.6, (W.b.z1 - W.b.z0) * 0.6, clamp(Math.sqrt(W.b.area) * 0.16, 3, 9), 0); Fx.smokeColumn(W.b.cx, 3, W.b.cz, 26, clamp(Math.sqrt(W.b.area) / 14, 1.2, 3)); } if (!open || W.t > 22) { free(W); list.splice(i, 1); } }
      else if (W.t > 0.8) { let open = false; for (const o of W.segs) { if (!o.g.visible) continue; o.gy = 0; o.cr = Math.min(1, o.cr + dt * 0.34); if (o.cr < 1) open = true; else o.g.visible = false; pose(o); if (Math.random() < dt * 14 * thin()) { const a = Math.random() * TAU; dust(o.p.x + Math.cos(a) * o.hx, rnd(1, 7), o.p.z + Math.sin(a) * o.hz, Math.cos(a) * rnd(3, 9), rnd(1, 4), Math.sin(a) * rnd(3, 9), rnd(16, 30), rnd(3, 5)); } } if (!open) { free(W); list.splice(i, 1); } }
    }
  }
  /* ---------------- yeniden kurma: ışıktan iskelet çizilir, katlar molozdan kalkıp dönerek yerine oturur ---------------- */
  const ups = [];
  function raise(b, col, end) {
    if (!grp || !b.parts.length) return false; for (let i = list.length - 1; i >= 0; i--) if (list[i].b === b) { free(list[i]); list.splice(i, 1); }
    const C = City.cols, w = (b.x1 - b.x0) / 2, l = (b.z1 - b.z0) / 2, top = b.h, n = clamp(Math.round(top / 15), 1, 7), cuts = [-60];
    for (const o of heaps) if (o && o.live && Math.abs(o.x - b.cx) < w + 4 && Math.abs(o.z - b.cz) < l + 4) { o.stay = Math.max(o.t, 1.6); o.fd = 1.6; }
    for (let i = 1; i < n; i++) cuts.push(Math.round(top * i / n / 3.3) * 3.3); cuts.push(1e4); const S = slice(b, cuts), U = { b, col, end, t: 0, t1: -1, segs: [], box: [] };
    for (const c of b.cols) if (!b.round && C.y1[c] > 5 && (C.x1[c] - C.x0[c]) * (C.z1[c] - C.z0[c]) > 40 && U.box.length < 5) U.box.push([C.x0[c], C.y0[c] < 3 ? 0 : C.y0[c], C.z0[c], C.x1[c], C.y1[c], C.z1[c]]);
    S.forEach((mp, i) => {
      const y0 = i ? cuts[i] : 0, y1 = i === S.length - 1 ? top : cuts[i + 1], g = new THREE.Group(), a = rnd(0, TAU), o = { g, y0, y1, p: V3(), c0: V3().set(b.cx, (y0 + y1) / 2, b.cz), q: new THREE.Quaternion(), hx: w, hy: (y1 - y0) / 2, hz: l, cr: 0, t0: 0.45 + i * 0.3, T: 1.1 + top * 0.0018, a, d: rnd(0.6, 1.2) * Math.max(w, l), ax: V3().set(-Math.sin(a), rnd(-0.7, 0.7), Math.cos(a)).normalize(), ra: rnd(0.55, 1.15) * (Math.random() < 0.5 ? -1 : 1), on: false, fl: 0 };
      for (const [m, vs] of mp) if (vs.length) g.add(meshOf(vs, m)); const cg = new GeoBuilder(true); for (const c of b.cols) { const x0 = C.x0[c], x1 = C.x1[c], z0 = C.z0[c], z1 = C.z1[c]; if (x1 - x0 < 4 || z1 - z0 < 4) continue; if (i < S.length - 1 && C.y0[c] < y1 - 1 && C.y1[c] > y1 - 0.5) cap(cg, x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, y1, 1); if (i > 0 && C.y0[c] < y0 + 0.5 && C.y1[c] > y0 + 1) cap(cg, x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1, y0, -1); }
      if (cg.n) { const m = new THREE.Mesh(cg.build(false), City.mats.w); m.castShadow = m.receiveShadow = true; g.add(m); } g.matrixAutoUpdate = false; g.visible = false; grp.add(g); U.segs.push(o);
    });
    ups.push(U); return true;
  }
  /* Parçanın alt kenarında yükselen ışık taneleri */
  function motes(b, y, n, c, up) { const F = Gfx.fire; for (let i = 0; i < n; i++) { const s = Math.floor(Math.random() * 4), u = Math.random(), x = s < 2 ? lerp(b.x0, b.x1, u) : s === 2 ? b.x0 : b.x1, z = s < 2 ? (s ? b.z1 : b.z0) : lerp(b.z0, b.z1, u); F.emit(x + rnd(-0.6, 0.6), y + rnd(-0.6, 0.6), z + rnd(-0.6, 0.6), rnd(-2, 2), rnd(2, 12) * up, rnd(-2, 2), rnd(0.5, 1.2), rnd(0.18, 0.4), 0.04, c[0] * 8, c[1] * 8, c[2] * 8, 1, 0.8, 0); } }
  function upTick(dt) {
    for (let i = ups.length - 1; i >= 0; i--) {
      const U = ups[i], b = U.b; U.t += dt; if (U.t1 >= 0) { if (U.t - U.t1 > 1) ups.splice(i, 1); continue; } const P = Player, far = Math.hypot(b.cx - P.x, b.cz - P.z); let left = 0, k = 0;
      for (const o of U.segs) {
        k++; o.fl = Math.max(0, o.fl - dt * 1.8); if (o.on) continue; const f = (U.t - o.t0) / o.T; if (f < 0) { left++; continue; }
        if (f >= 1) { o.on = true; o.fl = 1; o.p.copy(o.c0); o.q.identity(); pose(o); Sfx.build(k, far); motes(b, o.y0 + 0.5, Math.round(16 * thin()), U.col, 1); if (k === 1) ringDust(b.cx, 0, b.cz, Math.max(o.hx, o.hz) * 1.1, 9, 12, 13); if (far < 160) P.shake(0.12 * (1 - far / 160)); continue; }
        left++; o.g.visible = true; const e = f * f * (3 - 2 * f), s = 1 - e; o.p.set(o.c0.x + Math.cos(o.a) * o.d * s, lerp(-o.hy * 0.8, o.c0.y, e) + 3 * smoothstep(0.1, 0.7, f) * smoothstep(1, 0.86, f), o.c0.z + Math.sin(o.a) * o.d * s); o.q.setFromAxisAngle(o.ax, o.ra * s); pose(o); if (Math.random() < dt * 26 * thin()) motes(b, o.p.y - o.hy * 0.5, 2, U.col, 1.4); if (f < 0.35 && Math.random() < dt * 9 * thin()) dust(o.p.x + rnd(-1, 1) * o.hx, rnd(0, 4), o.p.z + rnd(-1, 1) * o.hz, rnd(-4, 4), rnd(2, 7), rnd(-4, 4), rnd(8, 15), rnd(1.6, 2.8), 0.4);
      }
      if (!left) { U.t1 = U.t; free(U); U.end(b); Sfx.build(0, far); motes(b, b.h, Math.round(26 * thin()), U.col, 0.8); }
    }
  }
  /* İskeletin ışık çizgileri; her karede bir kez, çizimden hemen önce istenir */
  function glow() {
    if (!ups.length) return; const cp = Gfx.camera.position; for (const U of ups) {
      const b = U.b, c = U.col, on = U.t1 < 0 ? Math.min(1, U.t * 3) * (0.55 + 0.12 * Math.sin(U.t * 9)) : Math.pow(1 - (U.t - U.t1), 2) * 1.6, rise = smoothstep(0, 1.1, U.t), w = 0.09 + 0.0013 * Math.hypot(b.cx - cp.x, b.cz - cp.z), line = (x, y, z, X, Y, Z, k, q) => { const a = X - x, d = Y - y, e = Z - z, l = Math.hypot(a, d, e); if (l > 0.1) World.laser(x, y, z, a / l, d / l, e / l, l, w * (q || 1), c[0] * k, c[1] * k, c[2] * k); }, rect = (B, y, k, q) => { line(B[0], y, B[2], B[3], y, B[2], k, q); line(B[3], y, B[2], B[3], y, B[5], k, q); line(B[3], y, B[5], B[0], y, B[5], k, q); line(B[0], y, B[5], B[0], y, B[2], k, q); };
      for (const B of U.box) { const y = lerp(B[1], B[4], rise), k = 6 * on; for (const x of [B[0], B[3]]) for (const z of [B[2], B[5]]) line(x, B[1], z, x, y, z, k); rect(B, y, k * 1.5); if (rise > 0.99 && B[1] < 1) rect(B, 0.3, k * 0.6); }
      if (b.round) { const Q = b.round, y = b.h * rise; for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length]; if (i % 2 === 0) line(p[0], 0, p[1], p[0], y, p[1], 6 * on); line(p[0], y, p[1], q[0], y, q[1], 9 * on); } }
      for (const o of U.segs) if (o.fl > 0.02) for (const B of U.box) if (B[1] <= o.y0 + 0.5 && B[4] > o.y0 + 1) rect(B, o.y0 + 0.2, 16 * o.fl * o.fl, 1 + 2.5 * o.fl);
    }
  }

  /* Şehir yeniden kurulunca */
  function reset(group) {
    ups.length = 0; list.length = 0; heaps = []; holes = []; heapN = holeN = 0; grp = new THREE.Group(); group.add(grp);
    heapM = new THREE.InstancedMesh(heapGeo(), City.mats.w, HEAPS); heapM.count = 0; heapM.frustumCulled = false; heapM.castShadow = heapM.receiveShadow = true; heapM.setColorAt(0, _col.setRGB(1, 1, 1)); for (let i = 0; i < HEAPS; i++) heapM.setMatrixAt(i, ZERO); grp.add(heapM);
    holeM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), Gfx.std({ map: holeTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { lambert: true }), HOLES); const uv = holeM.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.5); holeM.count = 0; holeM.frustumCulled = false; holeM.renderOrder = 2; grp.add(holeM);
  }
  return { start, raise, glow, unhole, update, reset, hole, heap, hump, block, get rising() { let n = 0; for (const u of ups) if (u.t1 < 0) n++; return n; }, get any() { return heapN > 0; }, list, get busy() { let n = 0; for (const w of list) if (w.mode !== 'rest') n++; return n + ups.length; }, get heaps() { return heaps; } };
})();
