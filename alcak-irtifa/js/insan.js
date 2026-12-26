'use strict';
/* İnsan: kahramanların ortak gövdesi. Vücut, yumuşak birleşen kütlelerden (uzaklık alanı) örülür ve tek parça deri olarak kemiklere bağlanır.
   Duruş, ellerin ve ayakların gideceği yerden çözülür; atkı ve pelerin gerçekten salınır. Ölçü metre, ayaklar y = 0, ön −Z */

const Insan = (() => {
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mir = (p, s) => [p[0] * s, p[1], p[2]];
  /* ---------------- iskelet ---------------- */
  const BONES = [['hip', -1], ['spine', 0], ['chest', 1], ['neck', 2], ['head', 3]], B = { hip: 0, spine: 1, chest: 2, neck: 3, head: 4 };
  const AD = [0.682, -0.731, 0.035], FD = [0.6667, -0.7273, -0.1616];
  const J = { hip: [0, 0.985, 0], spine: [0, 1.105, 0.012], chest: [0, 1.265, 0.018], neck: [0, 1.535, 0.012], head: [0, 1.625, -0.005], ua: [0.19, 1.466, 0.012], th: [0.092, 0.93, 0], sh: [0.112, 0.505, -0.012], ft: [0.122, 0.09, 0.022], to: [0.134, 0.024, -0.125] };
  J.fa = add(J.ua, AD, 0.282); J.ha = add(J.fa, FD, 0.255); const PN = norm([-0.73, -0.67, 0.0]), WD = cross(FD, PN);      // avuç yönü, elin enine yönü (serçe parmak tarafı)
  J.f1 = add(add(J.ha, FD, 0.098), PN, 0.002); J.f2 = add(add(J.ha, FD, 0.139), PN, 0.008); J.tb = add(add(add(J.ha, FD, 0.032), WD, -0.03), PN, 0.006);
  for (const s of ['L', 'R']) { const o = (n, p) => { B[n + s] = BONES.length; BONES.push([n + s, typeof p === 'number' ? p : B[p + s]]); }; o('ua', 2); o('fa', 'ua'); o('ha', 'fa'); o('f1', 'ha'); o('f2', 'f1'); o('tb', 'ha'); o('th', 0); o('sh', 'th'); o('ft', 'sh'); o('to', 'ft'); }
  const jointOf = (n) => { const s = n.slice(-1), k = J[n] ? n : n.slice(0, -1); return J[n] ? J[n] : mir(J[k], s === 'L' ? -1 : 1); };
  function norm(a) { const l = Math.hypot(...a) || 1; return a.map(q => q / l); } function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }

  /* ---------------- kil: uzaklık alanından gövde ---------------- */
  const CONE = 0, BALL = 1, BOX = 2, HALF = 3, RING = 4, ST = 20;
  const _e = new THREE.Euler(), _m = new THREE.Matrix4();
  class Clay {
    constructor() { this.L = []; this.F = this.A = null; }
    put(q, bone, k, o) { q.bone = bone; q.k = k === undefined ? 0.03 : k; q.cut = !!(o && o.cut); this.L.push(q); this.F = null; return this; }
    /* Hesap için: her kütlenin sayıları tek dizide yan yana (F), her kütlenin başladığı yer (A). Nesnelerden okumaktan birkaç kat hızlı */
    pack() {
      if (this.F) return this; const n = this.L.length, F = this.F = new Float64Array(n * ST); this.A = new Int32Array(n); this.L.forEach((q, i) => { const o = this.A[i] = i * ST; F[o] = q.t; F[o + 1] = q.k; F[o + 2] = q.cut ? 1 : 0; F.set(q.t === CONE ? [q.ax, q.ay, q.az, q.bx, q.by, q.bz, q.l2, q.il2, q.rr, q.a2, q.k3, q.r1, q.r2] : q.t === HALF ? [q.nx, q.ny, q.nz, q.d] : [q.cx, q.cy, q.cz, q.rx, q.ry || 0, q.rz, ...q.m, q.r || 0, q.fl || 0], o + 3); }); return this;
    }
    /* a'dan b'ye, uçları yuvarlak koni */
    cone(a, b, r1, r2, bone, k, o) { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2; return this.put({ t: CONE, ax: a[0], ay: a[1], az: a[2], bx, by, bz, l2, il2: 1 / l2, rr, a2: l2 - rr * rr, k3: Math.sign(rr) * rr * rr, r1, r2 }, bone, k, o); }
    frame(q, rot) { _m.makeRotationFromEuler(_e.set(...(rot || [0, 0, 0]))); const e = _m.elements; q.m = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]]; return q; }
    ball(c, r, bone, k, rot, o) { if (typeof r === 'number') r = [r, r, r]; return this.put(this.frame({ t: BALL, cx: c[0], cy: c[1], cz: c[2], rx: r[0], ry: r[1], rz: r[2] }, rot), bone, k, o); }
    box(c, h, r, bone, k, rot, o) { return this.put(this.frame({ t: BOX, cx: c[0], cy: c[1], cz: c[2], rx: h[0] - r, ry: h[1] - r, rz: h[2] - r, r }, rot), bone, k, o); }
    /* Yönlü kutu: eksenleri verilen kutu */
    slab(c, X, Y, Z, h, r, bone, k, o) { const q = { t: BOX, cx: c[0], cy: c[1], cz: c[2], rx: h[0] - r, ry: h[1] - r, rz: h[2] - r, r, m: [...X, ...Y, ...Z] }; return this.put(q, bone, k, o); }
    /* n·p < d olan yarı uzay (kesmek için) */
    half(n, d, k) { return this.put({ t: HALF, nx: n[0], ny: n[1], nz: n[2], d }, 0, k || 0.004, { cut: true }); }
    ring(c, R, r, bone, k, rot, o) { return this.put(this.frame({ t: RING, cx: c[0], cy: c[1], cz: c[2], rx: R[0], rz: R[1], r: typeof r === 'number' ? r : r[0], fl: typeof r === 'number' ? 1 : r[0] / r[1] }, rot), bone, k, o); }
    both(f) { for (const s of [-1, 1]) f(s, s < 0 ? 'L' : 'R'); return this; }
  }
  function dist(F, o, x, y, z) {
    const t = F[o]; if (t === CONE) {
      const bx = F[o + 6], by = F[o + 7], bz = F[o + 8], l2 = F[o + 9], il2 = F[o + 10], a2 = F[o + 12], px = x - F[o + 3], py = y - F[o + 4], pz = z - F[o + 5], yy = px * bx + py * by + pz * bz, zz = yy - l2, ex = px * l2 - bx * yy, ey = py * l2 - by * yy, ez = pz * l2 - bz * yy, x2 = ex * ex + ey * ey + ez * ez, y2 = yy * yy * l2, z2 = zz * zz * l2, k = F[o + 13] * x2;
      if ((zz > 0 ? a2 * z2 : -a2 * z2) > k) return Math.sqrt(x2 + z2) * il2 - F[o + 15]; if ((yy > 0 ? a2 * y2 : -a2 * y2) < k) return Math.sqrt(x2 + y2) * il2 - F[o + 14]; return (Math.sqrt(x2 * a2 * il2) + yy * F[o + 11]) * il2 - F[o + 14];
    }
    if (t === HALF) return x * F[o + 3] + y * F[o + 4] + z * F[o + 5] - F[o + 6];
    const dx = x - F[o + 3], dy = y - F[o + 4], dz = z - F[o + 5], rx = F[o + 6], ry = F[o + 7], rz = F[o + 8], a = dx * F[o + 9] + dy * F[o + 10] + dz * F[o + 11], b = dx * F[o + 12] + dy * F[o + 13] + dz * F[o + 14], c = dx * F[o + 15] + dy * F[o + 16] + dz * F[o + 17];
    if (t === BALL) { const u = a / rx, v = b / ry, w = c / rz, k0 = Math.sqrt(u * u + v * v + w * w), k1 = Math.sqrt(u * u / (rx * rx) + v * v / (ry * ry) + w * w / (rz * rz)); return k1 < 1e-6 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1; }
    if (t === BOX) { const u = Math.abs(a) - rx, v = Math.abs(b) - ry, w = Math.abs(c) - rz, U = Math.max(u, 0), W = Math.max(v, 0), Z = Math.max(w, 0); return Math.sqrt(U * U + W * W + Z * Z) + Math.min(Math.max(u, v, w), 0) - F[o + 18]; }
    const g = Math.atan2(c / rz, a / rx), u = a - rx * Math.cos(g), w = c - rz * Math.sin(g), h = b * F[o + 19]; return Math.sqrt(u * u + h * h + w * w) - F[o + 18];
  }
  /* Kütlelerin (F içinde A'daki yerler) yumuşak birleşimi; kesilenler sırayla çıkarılır */
  function field(F, A, x, y, z) {
    let d = 1; const n = A.length; for (let i = 0; i < n; i++) { const o = A[i], e = dist(F, o, x, y, z), k = F[o + 1]; if (F[o + 2]) { const h = Math.max(k - Math.abs(d + e), 0) / k; d = Math.max(d, -e) + h * h * k * 0.25; } else if (d === 1) d = e; else { const h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } } return d;
  }
  /* Yüzey ağı: işaret değiştiren her göze bir köşe konur, köşeler gerçek yüzeye çekilir. zone: gölgelendiricideki kumaş bölgesi.
     o.half: gövde iki yana eş; yalnız sağ yarı hesaplanır, sol yarı aynadan gelir (kutu x'te ortalı verilir).
     Adım adım yürür: her yield'de durup sonraki karede sürebilir, böylece menü takılmaz */
  function* mesh(out, clay, box, h, zone, o) {
    o = o || {}; clay.pack(); const L = clay.L, F = clay.F, A = clay.A, nl = A.length, ds = new Float64Array(nl), S = 6, half = !!o.half, nx = Math.ceil((half ? box[3] : box[3] - box[0]) / h / S) * S, ny = Math.ceil((box[4] - box[1]) / h / S) * S, nz = Math.ceil((box[5] - box[2]) / h / S) * S, x0 = half ? 0 : box[0], NX = nx + 1, NY = ny + 1, NXY = NX * NY, nxy = nx * ny, val = new Float32Array(NXY * (nz + 1)).fill(9), id = new Int32Array(nxy * nz).fill(-1), R = h * S * 0.8661, blocks = [], cells = [];
    const grid = (a, b, c) => {
      const x = x0 + (a + S / 2) * h, y = box[1] + (b + S / 2) * h, z = box[2] + (c + S / 2) * h; if (Math.abs(field(F, A, x, y, z)) > R * 1.7 + 0.004) return; let m = 9; for (let i = 0; i < nl; i++) { ds[i] = dist(F, A[i], x, y, z); if (!F[A[i] + 2] && ds[i] < m) m = ds[i]; } const l = A.filter((q, i) => ds[i] < (F[q + 2] ? R * 1.6 + F[q + 1] + 0.01 : m + R * 2.4 + F[q + 1] * 1.5));
      for (let k = 0; k <= S; k++) for (let j = 0; j <= S; j++) { let n = (c + k) * NXY + (b + j) * NX + a; for (let i = 0; i <= S; i++, n++) if (val[n] === 9) val[n] = field(F, l, x0 + (a + i) * h, box[1] + (b + j) * h, box[2] + (c + k) * h); } blocks.push([a, b, c, l]);
    };
    const base = out.n, i0 = out.idx.length, cr = new Float32Array(8), P = [], N = [], Q = [], e = 0.001; let gx = 0, gy = 0, gz = 0; const grad = (l, x, y, z, f) => { gx = (field(F, l, x + e, y, z) - f) / e; gy = (field(F, l, x, y + e, z) - f) / e; gz = (field(F, l, x, y, z + e) - f) / e; };
    const pull = (l, n0, i, j, k) => {
      let sx = 0, sy = 0, sz = 0, n = 0; for (let v = 0; v < 8; v++) for (let w = 1; w < 8; w <<= 1) { if (v & w) continue; const p = cr[v], q = cr[v | w]; if ((p < 0) === (q < 0)) continue; const t = p / (p - q); sx += (v & 1) + (w === 1 ? t : 0); sy += (v >> 1 & 1) + (w === 2 ? t : 0); sz += (v >> 2) + (w === 4 ? t : 0); n++; }
      let x = x0 + (i + sx / n) * h, y = box[1] + (j + sy / n) * h, z = box[2] + (k + sz / n) * h, f = field(F, l, x, y, z); grad(l, x, y, z, f); let q = clamp(f / Math.max(0.2, gx * gx + gy * gy + gz * gz), -h * 0.6, h * 0.6); x -= gx * q; y -= gy * q; z -= gz * q; f = field(F, l, x, y, z); grad(l, x, y, z, f); q = clamp(f / Math.max(0.2, gx * gx + gy * gy + gz * gz), -h * 0.3, h * 0.3); x -= gx * q; y -= gy * q; z -= gz * q; if (half && x < 0.0004) x = 0.0004;
      q = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1); id[k * nxy + j * nx + i] = P.length / 3; P.push(x, y, z); N.push(gx * q, gy * q, gz * q); Q.push(l); cells.push(i, j, k);
    };
    const verts = (a, b, c, l) => { for (let k = c; k < c + S; k++) for (let j = b; j < b + S; j++) for (let i = a, n0 = k * NXY + j * NX + a; i < a + S; i++, n0++) { let mask = 0; for (let v = 0; v < 8; v++) { const q = val[n0 + (v & 1) + (v & 2 ? NX : 0) + (v & 4 ? NXY : 0)]; cr[v] = q; if (q < 0) mask |= 1 << v; } if (mask && mask !== 255) pull(l, n0, i, j, k); } };
    let t = 0; for (let c = 0; c < nz; c += S) for (let b = 0; b < ny; b += S) for (let a = 0; a < nx; a += S) { grid(a, b, c); if (++t % 12 === 0) yield; }
    for (const q of blocks) { verts(q[0], q[1], q[2], q[3]); if (++t % 12 === 0) yield; }
    const cnt = P.length / 3, kill = o.under ? new Uint8Array(cnt) : null; if (kill) for (const [c, d] of o.under) { c.pack(); for (let i = 0; i < cnt; i++) if (!kill[i] && field(c.F, c.A, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]) < -d) kill[i] = 1; yield; }
    const idx = out.idx, at = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : id[k * nxy + j * nx + i]), seam = [], D = (p, q) => { p *= 3; q *= 3; const a = P[p] - P[q], b = P[p + 1] - P[q + 1], c = P[p + 2] - P[q + 2]; return a * a + b * b + c * c; };
    const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0 || (kill && kill[a] && kill[b] && kill[c] && kill[d])) return; const s = D(a, c) < D(b, d); a += base; b += base; c += base; d += base; if (s) { if (flip) idx.push(d, c, a, c, b, a); else idx.push(a, b, c, a, c, d); } else if (flip) idx.push(d, c, b, d, b, a); else idx.push(a, b, d, b, c, d); };
    const face = (i, j, k) => {
      const n0 = k * NXY + j * NX + i, v = val[n0] < 0, vy = v !== val[n0 + NX] < 0, vz = v !== val[n0 + NXY] < 0; if (v !== val[n0 + 1] < 0) quad(at(i, j - 1, k - 1), at(i, j, k - 1), at(i, j, k), at(i, j - 1, k), !v);
      if (half && !i) { if (vy) seam.push([at(0, j, k - 1), at(0, j, k), !v, 1]); if (vz) seam.push([at(0, j - 1, k), at(0, j, k), !v, 0]); return; }
      if (vy) quad(at(i - 1, j, k - 1), at(i - 1, j, k), at(i, j, k), at(i, j, k - 1), !v); if (vz) quad(at(i - 1, j - 1, k), at(i, j - 1, k), at(i, j, k), at(i - 1, j, k), !v);
    };
    for (let i = 0; i < cells.length; i += 3) { face(cells[i], cells[i + 1], cells[i + 2]); if (i % 3000 === 0) yield; }
    const soft = o.soft || 0.014, col = o.col || [1, 1, 1], rm = o.rm || [0.7, 0];
    const bind = (i) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], l = Q[i], n = l.length; let m = 9; for (let j = 0; j < n; j++) { ds[j] = F[l[j] + 2] ? 99 : dist(F, l[j], x, y, z); if (ds[j] < m) m = ds[j]; } for (let j = 0; j < n; j++) { const k = ds[j] - m > soft * 5.5 ? 0 : Math.exp(-(ds[j] - m) / soft); if (k) spread(L[l[j] / ST].bone, k, y, z); } out.vert(x, y, z, N[i * 3], N[i * 3 + 1], N[i * 3 + 2], col, rm, zone); };
    for (let i = 0; i < cnt; i++) { bind(i); if (i % 500 === 0) yield; }
    if (half) { out.mirror(base, i0); const m = (q) => q + cnt; for (const [a, b, flip, up] of seam) { if (a < 0 || b < 0 || (kill && kill[a] && kill[b])) continue; const q = up ? [m(a), m(b), b, a] : [m(a), a, b, m(b)], t = [q[0], q[1], q[2], q[0], q[2], q[3]]; if (flip) t.reverse(); for (const e of t) idx.push(base + e); } yield; }
  }
  /* Gövdenin yüksekliğe göre kemik payı */
  const TOR = [[0.96, 'hip'], [1.105, 'spine'], [1.27, 'chest'], [1.50, 'chest'], [1.575, 'neck'], [1.66, 'head']];
  /* Köşenin kemik payları burada birikir (WT: dokunulan kemikler, WA: payları) */
  const WA = new Float64Array(64), WT = [];
  const put = (n, q) => { const i = typeof n === 'number' ? n : B[n]; if (!WA[i] && !WT.includes(i)) WT.push(i); WA[i] += q; };
  function spread(bone, k, y, z) {
    if (typeof bone === 'string') { if (bone !== 'tor') { put(bone, k); return; } if (y <= TOR[0][0]) { put('hip', k); return; } for (let i = 1; i < TOR.length; i++) if (y <= TOR[i][0]) { const t = smoothstep(TOR[i - 1][0], TOR[i][0], y); put(TOR[i - 1][1], k * (1 - t)); put(TOR[i][1], k * t); return; } put('head', k); return; }
    const l = typeof bone === 'function' ? bone(y, z) : bone; for (const n in l) put(n, k * l[n]);
  }
  const TW = []; const twin = (i) => { if (TW[i] === undefined) { const n = BONES[i][0], s = n.slice(-1); TW[i] = (s === 'L' || s === 'R') && B[n.slice(0, -1) + (s === 'L' ? 'R' : 'L')] !== undefined ? B[n.slice(0, -1) + (s === 'L' ? 'R' : 'L')] : i; } return TW[i]; };
  /* Derinin dizileri */
  class Skin {
    constructor() { this.P = []; this.N = []; this.C = []; this.U = []; this.G = []; this.I = []; this.W = []; this.idx = []; this.n = 0; }
    /* w verilmezse birikmiş paylar (WA) alınır ve sıfırlanır; en büyük dördü kalır */
    vert(x, y, z, a, b, c, col, rm, gl, w) {
      this.P.push(x, y, z); this.N.push(a, b, c); this.C.push(col[0], col[1], col[2]); this.U.push(rm[0], rm[1]); this.G.push(gl); if (w) for (const n in w) put(Number(n), w[n]); WT.sort((p, q) => p - q); const n = WT.length, m = Math.min(4, n), I = this.I, W = this.W, o = W.length; let s = 0;
      for (let i = 0; i < m; i++) { let b = -1; for (let j = 0; j < n; j++) if (WA[WT[j]] >= 0 && (b < 0 || WA[WT[j]] > WA[b])) b = WT[j]; I.push(b); W.push(WA[b]); s += WA[b]; WA[b] = -1; } for (let i = m; i < 4; i++) { I.push(0); W.push(0); } s = s || 1; for (let i = 0; i < m; i++) W[o + i] /= s; for (let j = 0; j < n; j++) WA[WT[j]] = 0; WT.length = 0; return this.n++;
    }
    /* n0. köşeden, i0. dizinden sonrasının sol eşi */
    mirror(n0, i0) {
      const n = this.n, d = n - n0, k = this.idx.length; for (let i = n0; i < n; i++) { const a = i * 3, b = i * 4; this.P.push(-this.P[a], this.P[a + 1], this.P[a + 2]); this.N.push(-this.N[a], this.N[a + 1], this.N[a + 2]); this.C.push(this.C[a], this.C[a + 1], this.C[a + 2]); this.U.push(this.U[i * 2], this.U[i * 2 + 1]); this.G.push(this.G[i]); for (let e = 0; e < 4; e++) { this.I.push(twin(this.I[b + e])); this.W.push(this.W[b + e]); } } this.n += d;
      for (let i = i0; i < k; i += 3) this.idx.push(this.idx[i] + d, this.idx[i + 2] + d, this.idx[i + 1] + d); return this;
    }
    /* Sert parça: GeoBuilder içeriği tek kemiğe bağlanır */
    rigid(g, bone) { const b = this.n, w = {}; if (typeof bone === 'string') w[B[bone]] = 1; else for (const n in bone) w[B[n]] = bone[n]; for (let i = 0; i < g.n; i++) this.vert(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2], g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2], [g.col[i * 3], g.col[i * 3 + 1], g.col[i * 3 + 2]], [g.uv[i * 2], g.uv[i * 2 + 1]], g.glow[i], w); for (let i = 0; i < g.ni; i++) this.idx.push(b + g.idx[i]); return this; }
    build() {
      /* kullanılmayan köşeler atılır */
      const use = new Int32Array(this.n).fill(-1); let n = 0; for (const i of this.idx) if (use[i] < 0) use[i] = n++; const pick = (a, k, T) => { const o = new T(n * k); for (let i = 0; i < this.n; i++) if (use[i] >= 0) for (let j = 0; j < k; j++) o[use[i] * k + j] = a[i * k + j]; return o; }, g = new THREE.BufferGeometry(), F = (a, k) => new THREE.BufferAttribute(pick(a, k, Float32Array), k);
      g.setAttribute('position', F(this.P, 3)); g.setAttribute('normal', F(this.N, 3)); g.setAttribute('color', F(this.C, 3)); g.setAttribute('uv', F(this.U, 2)); g.setAttribute('aGlow', F(this.G, 1)); /* kemik numaraları da ondalık sayı tutulur: tam sayı olsa sürücü köşe gölgelendiricisini ilk çizimde yeniden derler, oyun 0,2-1 sn donar */ g.setAttribute('skinIndex', F(this.I, 4)); g.setAttribute('skinWeight', F(this.W, 4)); g.setIndex(this.idx.map(i => use[i])); g.computeBoundingSphere(); return g;
    }
  }

  /* ---------------- beden ---------------- */
  /* Kaslı ama ince bir gövde. f: iri (1 olağan) · parts: hangi bölümler */
  function body(c, o) {
    o = o || {}; const f = o.f || 1, r = (q) => q * f, w = o.waist || 1;
    c.ball([0, 1.335, 0.012], [r(0.16), 0.17, r(0.11)], 'tor').cone([-0.12, 1.43, 0.016], [0.12, 1.43, 0.016], r(0.08), r(0.08), 'tor', 0.04).ball([0, 1.13, -0.002], [r(0.12) * w, 0.17, r(0.09) * w], 'tor', 0.06).ball([0, 0.975, 0.006], [r(0.134) * (o.hip || 1), 0.095, r(0.096)], 'tor', 0.05).cone([0, 1.5, 0.018], [0, 1.625, 0.002], 0.057, 0.053, 'tor', 0.035);
    c.both((s, n) => {
      const m = (x, y, z) => [x * s, y, z], ua = J.ua, a = (k, z) => m(ua[0] + AD[0] * k, ua[1] + AD[1] * k, ua[2] + (z || 0));
      c.ball(m(0.07, 1.365, -0.06), [0.08, 0.058, 0.044], 'tor', 0.03, [0, 0, s * 0.12]).ball(m(0.118, 1.275, 0.03), [0.054, 0.13, 0.068], 'tor', 0.045).cone([0, 1.56, 0.034], m(0.134, 1.488, 0.022), 0.035, 0.047, 'tor', 0.04).ball(m(0.062, 0.92, 0.05), [0.072, 0.082, 0.066], { hip: 0.55, ['th' + n]: 0.45 }, 0.035);
      c.cone(a(0.004), a(0.078), r(0.061), r(0.052), 'ua' + n, 0.035).cone(a(0.06), a(0.282, 0.008), r(0.046), r(0.0355), 'ua' + n, 0.025).cone(a(0.1, -0.014), a(0.2, -0.012), r(0.0355), r(0.032), 'ua' + n, 0.02).cone(a(0.07, 0.016), a(0.19, 0.018), r(0.036), r(0.031), 'ua' + n, 0.02);
      const E = J.fa, H = J.ha, q = (k, z, y) => m(E[0] + FD[0] * k, E[1] + FD[1] * k + (y || 0), E[2] + FD[2] * k + (z || 0)); c.cone(q(0), q(0.09), r(0.0375), r(0.0405), 'fa' + n, 0.02).cone(q(0.09), q(0.25), r(0.0405), 0.0275, 'fa' + n, 0.01);
      c.cone(m(0.091, 0.895, 0), m(0.111, 0.52, -0.008), r(0.082), r(0.052), 'th' + n, 0.04).cone(m(0.1, 0.8, -0.026), m(0.11, 0.6, -0.028), r(0.06), r(0.045), 'th' + n, 0.03).cone(m(0.094, 0.8, 0.03), m(0.107, 0.6, 0.022), r(0.057), r(0.043), 'th' + n, 0.03).ball(m(0.112, 0.507, -0.022), [0.046, 0.056, 0.044], { ['th' + n]: 0.5, ['sh' + n]: 0.5 }, 0.03);
      c.cone(m(0.113, 0.485, -0.01), m(0.122, 0.09, 0.018), r(0.047), 0.034, 'sh' + n, 0.03).cone(m(0.114, 0.43, 0.026), m(0.119, 0.27, 0.03), r(0.05), r(0.036), 'sh' + n, 0.03);
    }); return c;
  }
  /* Eldiven: avuç, dört parmak, başparmak */
  function hand(c, s, n, g) {
    g = g || 0; const H = J.ha, at = (k, w, p) => { const q = add(add(add(H, FD, k), WD, w), PN, p || 0); return [q[0] * s, q[1], q[2]]; }, mv = (a) => [a[0] * s, a[1], a[2]];
    c.slab(at(0.054, 0.001, 0), mv(FD), mv(PN), mv(WD), [0.05 + g, 0.0165 + g, 0.041 + g], 0.0155, 'ha' + n, 0.01).cone(at(-0.02, 0, 0), at(0.03, 0, 0), 0.0275 + g, 0.029 + g, 'ha' + n, 0.02).ball(at(0.03, -0.024, 0.012), [0.022, 0.024, 0.022], 'ha' + n, 0.015);
    [[-0.031, 0.072], [-0.0105, 0.08], [0.0105, 0.075], [0.031, 0.06]].forEach(([w, l]) => { c.cone(at(0.092, w, 0.001), at(0.139, w * 0.98, 0.008), 0.0105 + g, 0.0098 + g, 'f1' + n, 0.008).cone(at(0.139, w * 0.98, 0.008), at(0.096 + l, w * 0.94, 0.02), 0.0098 + g, 0.0082 + g, 'f2' + n, 0.004); });
    c.cone(at(0.03, -0.032, 0.008), at(0.066, -0.058, 0.02), 0.0135 + g, 0.0115 + g, 'tb' + n, 0.012).cone(at(0.066, -0.058, 0.02), at(0.094, -0.066, 0.03), 0.0115 + g, 0.0092 + g, 'tb' + n, 0.004); return c;
  }
  /* Çizme: taban y = 0 */
  function boot(c, s, n, top, g) {
    g = g || 0; const m = (x, y, z) => [x * s, y, z], T = (y, z) => { const t = smoothstep(-0.09, -0.15, z); return { ['ft' + n]: 1 - t, ['to' + n]: t }; };
    c.cone(m(0.114, top, 0.008), m(0.121, 0.12, 0.02), 0.056 + g, 0.045 + g, 'sh' + n, 0.02).cone(m(0.115, Math.min(top - 0.02, 0.4), 0.03), m(0.119, 0.24, 0.03), 0.055 + g, 0.038 + g, 'sh' + n, 0.03).ball(m(0.123, 0.066, 0.046), [0.043 + g, 0.058, 0.052 + g], 'ft' + n, 0.03).cone(m(0.122, 0.09, 0.015), m(0.132, 0.056, -0.1), 0.044 + g, 0.036 + g, 'ft' + n, 0.03).ball(m(0.135, 0.052, -0.142), [0.045 + g, 0.034, 0.064 + g], T, 0.03).box(m(0.13, 0.03, -0.05), [0.046 + g, 0.022, 0.148 + g], 0.02, T, 0.02, [0, s * -0.05, 0]); c.half([0, 1, 0], 0.02); return c;
  }
  /* Ayakkabı tabanı: kenarı pahlı, ucu hafif kalkık */
  function sole(out, s, n, col, rm, gl, g) {
    g = g || 0; const N = 26, P = []; for (let i = 0; i < N; i++) { const a = i / N * TAU, c = Math.cos(a), q = Math.sin(a), z = -0.05 - q * (0.158 + g), t = (q + 1) / 2, w = lerp(0.041, 0.053, smoothstep(0.25, 0.75, t)) - 0.007 * Math.max(0, -(q)) + g; P.push([0.13 + 0.012 * q + Math.sign(c) * Math.pow(Math.abs(c), 0.72) * w, z]); }
    const W = (z) => { const t = smoothstep(-0.09, -0.15, z); return { [B['ft' + n]]: 1 - t, [B['to' + n]]: t }; }, up = (z) => 0.012 * smoothstep(-0.13, -0.22, z), R = [[0.93, 0.0, -0.8], [1.0, 0.007, 0], [1.0, 0.027, 0.15], [0.965, 0.034, 0.9]];
    const cx = 0.13, cz = -0.05, id = R.map(([k, y, ny]) => P.map(([x, z], i) => { const a = P[(i + 1) % N], b = P[(i + N - 1) % N]; let nx = -(a[1] - b[1]), nz = a[0] - b[0]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; if (nx * (x - cx) + nz * (z - cz) < 0) { nx = -nx; nz = -nz; } const h = Math.sqrt(Math.max(0, 1 - ny * ny)); return out.vert((cx + (x - cx) * k) * s, y + up(z), cz + (z - cz) * k, nx * h * s, ny, nz * h, col, rm, gl, W(z)); }));
    for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, q = [id[r][i], id[r][j], id[r + 1][j], id[r + 1][i]]; if (s > 0) out.idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else out.idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
    const c = out.vert(cx * s, 0, cz, 0, -1, 0, col, rm, gl, W(cz)), b = P.map(([x, z]) => out.vert((cx + (x - cx) * 0.93) * s, up(z), cz + (z - cz) * 0.93, 0, -1, 0, col, rm, gl, W(z))); for (let i = 0; i < N; i++) { const j = (i + 1) % N; if (s > 0) out.idx.push(c, b[j], b[i]); else out.idx.push(c, b[i], b[j]); }
  }

  /* ---------------- kumaş ---------------- */
  /* Sert parçalarda ışıma sayısı 0..99: 50+ örülen ışık (uKo5 rengi). 100+: kumaş bölgesi; rengi, dokusu ve çizgileri bağlanma duruşundaki yerden çizilir.
     code: karakterin kendi kumaşı; elindekiler: vec3 p (bağlanma yeri), float a = |p.x|, int-gibi zn; yazdıkları: kC renk, kR pürüz, kM metal, kH kabartı (m), kG ışık, kB yüzey yönüne eklenen sapma (kırık camın yüzleri).
     o.lib: karakterin kendi GLSL işlevleri, o.L: hazır uniform takımı, o.plain: kilim ve dokuma hiç hesaplanmaz.
     Kilim ve dokuma sonda bir kez hesaplanır (derleme kısa sürsün): kU kilimin payı, kQ yeri ve metredeki hücresi, kA kD renkleri, kN üstüne koyu çizgi, kV son çarpan, kW dokumanın yeri, sıklığı ve kabartısı */
  const v3 = (a) => 'vec3(' + a.map(q => q.toFixed(5)).join(', ') + ')', AO = norm(add(PN.map(q => -q), AD, PN[0] * AD[0] + PN[1] * AD[1] + PN[2] * AD[2])), AS = cross(AD, AO), FO = norm(add(PN.map(q => -q), FD, PN[0] * FD[0] + PN[1] * FD[1] + PN[2] * FD[2])), FS = cross(FD, FO);
  const LIB = `
    varying vec3 vBp; varying float vGl; varying vec2 vRM; uniform vec3 uKo0, uKo1, uKo2, uKo3, uKo4, uKo5; uniform vec4 uKs;
    float kR, kM, kH, kF, kI, kU, kN, kV; vec3 kG, kC, kQ, kA, kD, kB; vec4 kW;                                  // kF: bir ekran noktasının kumaşta kapladığı yer (m), kI: bunun tersi. Türev yalnızca başta alınır: dallar gerçekten dallanır, derleme kısa sürer
    /* çizgi ve kenar; s: d'nin metre başına kaç birim değiştiği (metre cinsindeyse 1) */
    float kL(float d, float w) { return clamp((w - abs(d)) * kI + 0.5, 0.0, 1.0) * min(1.0, w * 3.6 * kI); }
    float kL(float d, float w, float s) { return kL(d / s, w / s); }
    float kE(float d) { return clamp(d * kI + 0.5, 0.0, 1.0); }
    float kE(float d, float s) { return kE(d / s); }
    /* basamaklı baklava dizisi (q hücre biriminde, s: metredeki hücre) */
    vec3 kilim(vec2 q, float s, vec3 A, vec3 B, vec3 C, vec3 D) { float w = kF * s; vec2 c = abs(fract(q) - 0.5); c = (floor(c * 12.0) + 0.5) / 12.0; float d = c.x + c.y; vec3 r = mix(C, A, step(0.13, d)); r = mix(r, D, step(0.3, d)); r = mix(r, B, step(0.46, d)); r = mix(r, D, step(0.63, d)); r = mix(r, A, step(0.72, d)); return mix(r, A * 0.38 + B * 0.2 + C * 0.07 + D * 0.35, smoothstep(0.06, 0.2, w)); }
    /* dokuma: ince atkı-çözgü kabartısı, uzakta söner */
    float weave(vec2 q, float s) { q *= s; float f = 1.0 - smoothstep(0.7, 2.2, kF * s); float a = sin(q.x), b = sin(q.y); return (a * b * 0.5 + 0.25 * (abs(a) - abs(b))) * f; }
    vec2 armT(vec3 p, out float ph) { vec3 q = vec3(abs(p.x), p.yz) - ${v3(J.ua)}; float t = dot(q, ${v3(AD)}); vec3 e = q - ${v3(AD)} * t; ph = atan(dot(e, ${v3(AS)}), dot(e, ${v3(AO)})); return vec2(t, length(e)); }
    vec2 foreT(vec3 p, out float ph) { vec3 q = vec3(abs(p.x), p.yz) - ${v3(J.fa)}; float t = dot(q, ${v3(FD)}); vec3 e = q - ${v3(FD)} * t; ph = atan(dot(e, ${v3(FS)}), dot(e, ${v3(FO)})); return vec2(t, length(e)); }`;
  /* cols: [ana, koyu, vurgu, açık, deri, ışık] (doğrusal renkler) */
  function material(o) {
    const L = o.L || { uLite: { value: new THREE.Vector4() }, uKs: { value: new THREE.Vector4(1, 0, 0, 0) } }; if (!o.L) { for (let i = 0; i < 6; i++) L['uKo' + i] = { value: new THREE.Color().fromArray(o.cols[i]) }; L.uPaint = L.uKo0; }      // uKs: ışık gücü, saat, atış parıltısı, 1: içerden bakış (baş çizilmez)
    const mat = Gfx.std({ vertexColors: true, roughness: 1, metalness: 1, side: o.two ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }, { env: true, local: !!o.local, key: 'in' + o.key + (o.two ? '2' : ''), hook(sh) {
      Object.assign(sh.uniforms, L); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGl; varying vec2 vRM; varying vec3 vBp;' + (o.two ? ' attribute vec3 aBp;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl = aGlow; vRM = uv; vBp = ' + (o.two ? 'aBp' : 'position') + ';');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + LIB + (o.lib || '')).replace('#include <color_fragment>', `#include <color_fragment>
        kF = max(length(dFdx(vBp)), length(dFdy(vBp))) + 1e-5; kI = 0.72 / kF; kR = vRM.x; kM = vRM.y; kH = kU = kN = 0.0; kV = 1.0; kG = kB = vec3(0.0); kC = diffuseColor.rgb; kQ = vec3(0.0, 0.0, 1.0); kA = uKo2; kD = uKo3; kW = vec4(0.0, 0.0, 1.0, 0.0);
        if (vGl > 99.0) { vec3 p = vBp; float a = abs(p.x), zn = floor(vGl - 99.5); kM = 0.0; ${o.code}
          ${o.plain ? '' : 'kC = mix(mix(kC, kilim(kQ.xy, kQ.z, kA, uKo1, uKo5, kD), kU), uKo1, kN) * kV; float wv = weave(kW.xy, kW.z) * step(1e-7, kW.w); kH += wv * kW.w; kC *= 1.0 + 0.055 * wv;'} }
        else if (vGl > 49.0) { kG = uKo5 * (vGl - 50.0) * uKs.x * (1.0 + uKs.z); } else if (vGl > 0.01) kG = kC * vGl;
        diffuseColor.rgb = kC;`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.045, kR);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = kM;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 kx = dFdx(-vViewPosition), ky = dFdy(-vViewPosition); vec3 r1 = cross(ky, normal), r2 = cross(normal, kx); float dt = dot(kx, r1); vec3 gr = sign(dt) * (dFdx(kH) * r1 + dFdy(kH) * r2); if (vGl > 99.0) normal = normalize(normalize(abs(dt) * normal - gr) + kB); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += kG;');
    } }); mat.userData.L = L; mat.userData.again = () => material(o); return mat;
  }

  /* ---------------- duruş ---------------- */
  /* Duruş sayıları. Kalça: x y z (m), öne eğim, sola dönüş, sola yatış · gövde: öne, sola, yana · baş: aşağı, sola, yana ·
     kol (omuza göre, göğüs ekseninde): dışa, yukarı, öne; dirsek yönü; bilek: içe, burgu, yana; parmak, başparmak ·
     bacak (kalçaya göre): dışa, yukarı, öne; diz yönü; ayak: burun yukarı, dışa; yere bağlılık; parmak ucu */
  const N = 54, K = { p: 0, r: 3, b: 6, h: 9, A: [12, 33] }, KH = 0, KE = 3, KW = 6, KC = 9, KT = 10, KF = 11, KK = 14, KA = 17, KG = 19, KO = 20;
  const DEF = { p: [0, 0, 0], r: [0, 0, 0], b: [0, 0, 0], h: [0, 0, 0], a: [0.1, -0.5, 0.05], e: [0.25, -0.2, -1], w: [0.1, 0, 0], c: [0.35, 0.3], f: [0.03, -0.835, 0.0], k: [0.05, 0, 1], n: [0, 0.1], g: 0, o: 0 };
  /* o: DEF'ten farklı olanlar; sonu L ya da R olan yalnız o tarafa yazar */
  function pose(o, out) {
    const P = out || new Float32Array(N), q = (n) => (o[n] !== undefined ? o[n] : DEF[n]); P.set(q('p'), 0); P.set(q('r'), 3); P.set(q('b'), 6); P.set(q('h'), 9);
    for (let i = 0; i < 2; i++) { const s = i ? 'R' : 'L', v = (n) => (o[n + s] !== undefined ? o[n + s] : q(n)), a = K.A[i]; P.set(v('a'), a); P.set(v('e'), a + KE); P.set(v('w'), a + KW); P.set(v('c'), a + KC); P.set(v('f'), a + KF); P.set(v('k'), a + KK); P.set(v('n'), a + KA); P[a + KG] = v('g'); P[a + KO] = v('o'); } return P;
  }
  const mix = (out, a, b, t) => { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; };
  /* Sağı sola çevrilmiş duruş */
  function swap(p, out) { out = out || new Float32Array(N); out.set(p); for (const i of [0, 4, 5, 7, 8, 10, 11]) out[i] = -p[i]; for (let i = 0; i < 21; i++) { out[12 + i] = p[33 + i]; out[33 + i] = p[12 + i]; } return out; }

  /* ---------------- iskeleti kurma ---------------- */
  const YA = V(0, 1, 0), _x = V(), _y = V(), _z = V(), _d = V(), _q = V(), _w = V(), _s = V(), _t = V(), _el = V(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _eu = new THREE.Euler(0, 0, 0, 'YXZ'), _mm = new THREE.Matrix4();
  const basis = (n, d, q) => { _y.copy(d).negate(); _x.copy(n).addScaledVector(_y, -n.dot(_y)).normalize(); _z.crossVectors(_x, _y); return q.setFromRotationMatrix(_mm.makeBasis(_x, _y, _z)); }, vec = (a, s) => V(a[0] * (s || 1), a[1], a[2]);
  const eul = (q, x, y, z) => q.setFromEuler(_eu.set(x, y, z));
  const L1 = 0.282, L2 = 0.255, G1 = V(...J.sh).distanceTo(V(...J.th)), G2 = V(...J.ft).distanceTo(V(...J.sh));
  /* Bağlanma duruşundaki eksenler (sol, sağ) */
  const BD = [-1, 1].map((s, i) => { const n = i ? 'R' : 'L', ad = vec(AD, s), fd = vec(FD, s), pn = vec(PN, s), wd = V().crossVectors(fd, pn), N0 = V().crossVectors(ad, fd).normalize(), td = vec(J.sh, s).sub(vec(J.th, s)).normalize(), sd = vec(J.ft, s).sub(vec(J.sh, s)).normalize(), X0 = V(-1, 0, 0), inv = (a, d) => basis(a, d, new THREE.Quaternion()).invert(); const tb = vec(add(add(FD, WD, -0.75), PN, 0.3), s).normalize(), tt = vec(add(add(PN, WD, 0.9), FD, 0.3), s).normalize();
    return { s, n, ua: B['ua' + n], fa: B['fa' + n], ha: B['ha' + n], f1: B['f1' + n], f2: B['f2' + n], tb: B['tb' + n], th: B['th' + n], sh: B['sh' + n], ft: B['ft' + n], to: B['to' + n], iu: inv(N0, ad), ifa: inv(N0, fd), it: inv(X0, td), is: inv(X0, sd), wd, pn, fd, tx: V().crossVectors(tb, tt).normalize(), jua: vec(J.ua, s).sub(vec(J.chest)), jth: vec(J.th, s).sub(vec(J.hip)), of1: vec(J.f1, s).sub(vec(J.ha, s)), of2: vec(J.f2, s).sub(vec(J.f1, s)), otb: vec(J.tb, s).sub(vec(J.ha, s)), oto: vec(J.to, s).sub(vec(J.ft, s)) }; });
  const oSp = vec(J.spine).sub(vec(J.hip)), oCh = vec(J.chest).sub(vec(J.spine)), oNe = vec(J.neck).sub(vec(J.chest)), oHe = vec(J.head).sub(vec(J.neck));
  /* extra: [ad, bağlı olduğu kemik, yer, dönme ekseni] — dönen parçalar */
  function extra(L) { for (const [n, p] of L) if (B[n] === undefined) { B[n] = BONES.length; BONES.push([n, B[p]]); } }
  class Rig {
    constructor(geo, mat, ex) {
      this.g = new THREE.Group(); this.ex = (ex || []).map(([n, p, at, ax]) => ({ b: B[n], p: B[p], o: vec(at).sub(vec(jointOf(BONES[B[p]][0]))), ax: vec(ax).normalize(), a: 0, at })); const inv = [], at = BONES.map(([n]) => { const e = (ex || []).find(q => q[0] === n); return e ? vec(e[2]) : J[n] || J[n.slice(0, -1)] ? vec(jointOf(n)) : V(); });
      this.b = BONES.map((b, i) => { const o = new THREE.Bone(); o.name = b[0]; o.position.copy(at[i]); this.g.add(o); inv.push(new THREE.Matrix4().makeTranslation(-at[i].x, -at[i].y, -at[i].z)); return o; }); this.at = at;
      this.mesh = new THREE.SkinnedMesh(geo, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.7); this.mesh.boundingBox = new THREE.Box3(V(-1.2, -0.4, -1.2), V(1.2, 2.3, 1.2)); this.g.add(this.mesh); this.skel = new THREE.Skeleton(this.b, inv); this.mesh.bind(this.skel, new THREE.Matrix4()); this.hp = [V(), V()];      // hp: ellerin gövde içindeki yeri
    }
    /* Grup içindeki nokta (bağlanma yeri) → grup uzayında bugünkü yeri */
    at0(bone, p, out) { const o = this.b[bone]; return out.set(p[0], p[1], p[2]).sub(this.at[bone]).applyQuaternion(o.quaternion).add(o.position); }
    solve(p) {
      const b = this.b, hip = b[0], sp = b[1], ch = b[2], ne = b[3], he = b[4]; hip.position.set(J.hip[0] + p[0], J.hip[1] + p[1], J.hip[2] + p[2]); eul(hip.quaternion, -p[3], p[4], p[5]);
      sp.position.copy(oSp).applyQuaternion(hip.quaternion).add(hip.position); sp.quaternion.copy(hip.quaternion).multiply(eul(_qa, -p[6] * 0.42, p[7] * 0.4, p[8] * 0.45)); ch.position.copy(oCh).applyQuaternion(sp.quaternion).add(sp.position); ch.quaternion.copy(sp.quaternion).multiply(eul(_qa, -p[6] * 0.58, p[7] * 0.6, p[8] * 0.55));
      ne.position.copy(oNe).applyQuaternion(ch.quaternion).add(ch.position); ne.quaternion.copy(ch.quaternion).multiply(eul(_qa, -p[9] * 0.4, p[10] * 0.4, p[11] * 0.4)); he.position.copy(oHe).applyQuaternion(ne.quaternion).add(ne.position); he.quaternion.copy(ne.quaternion).multiply(eul(_qa, -p[9] * 0.6, p[10] * 0.6, p[11] * 0.6));
      for (let i = 0; i < 2; i++) {
        const D = BD[i], s = D.s, a = K.A[i]; let ox = p[a], oy = p[a + 1], oz = p[a + 2], l = Math.sqrt(ox * ox + oy * oy + oz * oz) || 1e-3; const m = Math.min(1, 0.5345 / l); ox *= m; oy *= m; oz *= m; l *= m; const up = clamp(oy / 0.5, -0.2, 1), fw = clamp(oz / 0.5, -0.6, 1);
        _s.copy(D.jua); _s.y += 0.05 * up; _s.x -= s * 0.022 * Math.max(0, up); _s.z -= 0.028 * fw; _s.applyQuaternion(ch.quaternion).add(ch.position); _d.set(ox * s, oy, -oz).applyQuaternion(ch.quaternion); l = Math.max(l, Math.abs(L1 - L2) + 0.06); _d.normalize(); _q.set(p[a + KE] * s, p[a + KE + 1], -p[a + KE + 2]).applyQuaternion(ch.quaternion); _q.addScaledVector(_d, -_q.dot(_d)); if (_q.lengthSq() < 1e-5) _q.set(0, -1, 0).addScaledVector(_d, _d.y); _q.normalize();
        const c = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1), n = Math.sqrt(1 - c * c); _el.copy(_s).addScaledVector(_d, c * L1).addScaledVector(_q, n * L1); _w.crossVectors(_q, _d).normalize(); _t.copy(_s).addScaledVector(_d, l); const ua = b[D.ua], fa = b[D.fa], ha = b[D.ha]; ua.position.copy(_s); fa.position.copy(_el); ha.position.copy(_t); this.hp[i].copy(_t);
        _d.subVectors(_el, _s).normalize(); basis(_w, _d, _qa); ua.quaternion.copy(_qa).multiply(D.iu); _d.subVectors(_t, _el).normalize(); basis(_w, _d, _qa); fa.quaternion.copy(_qa).multiply(D.ifa); const tw = p[a + KW + 1] * s; ha.quaternion.setFromAxisAngle(_d, tw).multiply(fa.quaternion).multiply(_qa.setFromAxisAngle(D.wd, p[a + KW])).multiply(_qa.setFromAxisAngle(D.pn, p[a + KW + 2] * s)); if (tw) fa.quaternion.premultiply(_qa.setFromAxisAngle(_d, tw * 0.5));
        const cu = p[a + KC], f1 = b[D.f1], f2 = b[D.f2], tb = b[D.tb]; f1.position.copy(D.of1).applyQuaternion(ha.quaternion).add(ha.position); f1.quaternion.copy(ha.quaternion).multiply(_qa.setFromAxisAngle(D.wd, cu * 1.45)); f2.position.copy(D.of2).applyQuaternion(f1.quaternion).add(f1.position); f2.quaternion.copy(f1.quaternion).multiply(_qa.setFromAxisAngle(D.wd, cu * 1.7)); tb.position.copy(D.otb).applyQuaternion(ha.quaternion).add(ha.position); tb.quaternion.copy(ha.quaternion).multiply(_qa.setFromAxisAngle(D.tx, p[a + KT] * 1.1));
        /* bacak */
        const th = b[D.th], sh = b[D.sh], ft = b[D.ft], to = b[D.to]; _s.copy(D.jth).applyQuaternion(hip.quaternion).add(hip.position); _d.set(p[a + KF] * s, p[a + KF + 1], -p[a + KF + 2]).applyQuaternion(hip.quaternion); l = clamp(_d.length(), 0.24, G1 + G2 - 0.0015); _d.normalize(); _q.set(p[a + KK] * s, p[a + KK + 1], -p[a + KK + 2]).applyQuaternion(hip.quaternion); _q.addScaledVector(_d, -_q.dot(_d)); if (_q.lengthSq() < 1e-5) _q.set(0, 0, -1).applyQuaternion(hip.quaternion); _q.normalize();
        const c2 = clamp((G1 * G1 + l * l - G2 * G2) / (2 * G1 * l), -1, 1), n2 = Math.sqrt(1 - c2 * c2); _el.copy(_s).addScaledVector(_d, c2 * G1).addScaledVector(_q, n2 * G1); _w.crossVectors(_q, _d).normalize(); _t.copy(_s).addScaledVector(_d, l); th.position.copy(_s); sh.position.copy(_el); ft.position.copy(_t); _d.subVectors(_el, _s).normalize(); basis(_w, _d, _qa); th.quaternion.copy(_qa).multiply(D.it); _d.subVectors(_t, _el).normalize(); basis(_w, _d, _qa); sh.quaternion.copy(_qa).multiply(D.is);
        eul(_qa, p[a + KA], -s * p[a + KA + 1], 0); ft.quaternion.copy(sh.quaternion).multiply(_qa); if (p[a + KG] > 0.001) ft.quaternion.slerp(_qb.copy(_qa), Math.min(1, p[a + KG])); to.position.copy(D.oto).applyQuaternion(ft.quaternion).add(ft.position); to.quaternion.copy(ft.quaternion).multiply(eul(_qa, p[a + KO], 0, 0));
      }
      for (const e of this.ex) { const o = b[e.b], q = b[e.p]; o.position.copy(e.o).applyQuaternion(q.quaternion).add(q.position); o.quaternion.copy(q.quaternion).multiply(_qa.setFromAxisAngle(e.ax, e.a)); }
    }
  }
  /* Grup uzayındaki ayak bileği yeri → duruş sayıları (yere basan ayak kalçadan bağımsız kalır) */
  function footTo(p, i, x, y, f) { const D = BD[i], a = K.A[i] + KF; eul(_qb, -p[3], p[4], p[5]); _t.copy(D.jth).applyQuaternion(_qb); _t.x += J.hip[0] + p[0]; _t.y += J.hip[1] + p[1]; _t.z += J.hip[2] + p[2]; _t.set(x * D.s - _t.x, y - _t.y, -f - _t.z).applyQuaternion(_qb.invert()); p[a] = _t.x * D.s; p[a + 1] = _t.y; p[a + 2] = -_t.z; }

  /* ---------------- bez: atkı, etek ucu, pelerin ---------------- */
  /* Her parça sütun sütun zincirdir; üst sırası kemiğe bağlıdır. Zincir baştan uca bir kez düzeltilir: uzamaz, hızda da dağılmaz */
  /* Catmull-Rom ağırlıkları: n aralık, her biri k parçaya bölünür. Satır başına dört nokta ve dört pay; uçta eksik nokta yansıtılır */
  function curve(n, k) {
    const R = n * k + 1, I = new Int32Array(R * 4), W = new Float64Array(R * 4); for (let r = 0; r < R; r++) {
      const i = Math.min(n - 1, Math.floor(r / k)), t = r / k - i, t2 = t * t, t3 = t2 * t; let a = -0.5 * t3 + t2 - 0.5 * t, b = 1.5 * t3 - 2.5 * t2 + 1, c = -1.5 * t3 + 2 * t2 + 0.5 * t, d = 0.5 * t3 - 0.5 * t2; if (i < 1) { b += 2 * a; c -= a; a = 0; } if (i + 2 > n) { c += 2 * d; b -= d; d = 0; }
      I.set([Math.max(0, i - 1), i, i + 1, Math.min(n, i + 2)], r * 4); W.set([a, b, c, d], r * 4); } return { R, I, W };
  }
  const KV = 3, KU = 2;      // çizilen örgü boyuna 3, enine 2 kat sık
  class Cloth {
    /* parts: { bone, a: [x,y,z] sol üst, b: sağ üst, len, n, m, zone, flare, drag, down } (yerler bağlanma duruşunda) */
    constructor(rig, mat, parts) {
      this.rig = rig; this.P = parts; let np = 0, nv = 0, mr = 0; for (const q of parts) { q.i0 = np; np += (q.n + 1) * q.m; q.v0 = nv; q.cr = curve(q.n, KV); q.cc = curve(q.m - 1, KU); nv += q.cr.R * q.cc.R; mr = Math.max(mr, q.m); } this.nv = nv; const F = (k) => new Float32Array(nv * k); this.x = new Float64Array(np * 3); this.o = new Float64Array(np * 3); this.row = new Float64Array(mr * 3); this.pos = F(3); this.nor = F(3); const bp = F(3), gl = F(1), uv = F(2), col = F(3).fill(1), idx = []; let c = 0;
      for (const q of parts) { q.w = Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) / (q.m - 1); q.l = q.len / q.n; const R = q.cr.R - 1, M = q.cc.R - 1; for (let i = 0; i <= R; i++) for (let j = 0; j <= M; j++, c++) { const u = (j / M - 0.5) * q.w * (q.m - 1) * (1 + (q.flare || 0) * i / R), v = q.len * i / R; bp[c * 3] = u; bp[c * 3 + 1] = v; bp[c * 3 + 2] = v / q.len; gl[c] = 100 + q.zone; uv[c * 2] = 0.85; if (i < R && j < M) { const s = c, t = c + M + 1; idx.push(s, t, t + 1, s, t + 1, s + 1); } } }
      const g = this.geo = new THREE.BufferGeometry(); this.ap = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage); this.an = new THREE.BufferAttribute(this.nor, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.ap); g.setAttribute('normal', this.an); g.setAttribute('aBp', new THREE.BufferAttribute(bp, 3)); g.setAttribute('aGlow', new THREE.BufferAttribute(gl, 1)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx); this.idx = idx;
      this.mesh = new THREE.Mesh(g, mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.org = V(); this.h = 0; this.fresh = true;
    }
    /* grp: dünyadaki gövde grubu; ax..: havanın hızı; caps: çarpılacak kemik kapsülleri [kemikA, kemikB, yarıçap].
       Bağ, çocuğu yerine çekerken babanın hızından da payını alır (tepki); yoksa zincir her adımda enerji kazanıp kırbaç gibi savrulur.
       Dalganın evresi adım adım toplanır: süreyle çarpılsaydı oyun uzadıkça titremeye dönerdi */
    step(dt, grp, ax, ay, az, caps, floor) {
      const X = this.x, O = this.o, h = clamp(dt, 0.004, 0.034), ih = 1 / (this.h || h), m = grp.matrixWorld, C = this.C || (this.C = (caps || []).map(() => [V(), V()])); this.h = h; if (caps) caps.forEach((q, i) => { C[i][0].copy(q[0] < 0 ? this.rig.b[0].position : this.rig.b[q[0]].position).applyMatrix4(m); C[i][1].copy(this.rig.b[q[1]].position).applyMatrix4(m); });
      for (const q of this.P) {
        const n = q.n, w = q.m, k0 = q.i0, dg = q.drag || 3.2, G = -9.8 * (q.g === undefined ? 1 : q.g); let ux = 0, uy = 0, uz = 0;
        for (let j = 0; j < w; j++) { const t = j / (w - 1); this.rig.at0(q.bone, [lerp(q.a[0], q.b[0], t), lerp(q.a[1], q.b[1], t), lerp(q.a[2], q.b[2], t)], _t).applyMatrix4(m); const i = (k0 + j) * 3; O[i] = X[i]; O[i + 1] = X[i + 1]; O[i + 2] = X[i + 2]; X[i] = _t.x; X[i + 1] = _t.y; X[i + 2] = _t.z; ux += _t.x - O[i]; uy += _t.y - O[i + 1]; uz += _t.z - O[i + 2]; }
        _d.set(q.dir ? q.dir[0] : 0, q.dir ? q.dir[1] : -1, q.dir ? q.dir[2] : 0.25).normalize().transformDirection(m);
        if (this.fresh) { ux = uy = uz = 0; for (let i = 1; i <= n; i++) for (let j = 0; j < w; j++) { const a = (k0 + i * w + j) * 3, b = a - w * 3; for (let e = 0; e < 3; e++) O[a + e] = X[a + e] = X[b + e] + _d.getComponent(e) * q.l; } }
        const iw = 1 / (w * h); ux *= iw; uy *= iw; uz *= iw; const wx = ax - ux, wy = ay - uy, wz = az - uz, wl = Math.sqrt(wx * wx + wy * wy + wz * wz), S = q.sp = lerp(q.sp || 0, Math.min(45, wl), 1 - Math.exp(-8 * h)), top = 5 + S * 0.8, fl = Math.min(24, S * S / (S + 5)) * (q.flut || 0.75) * h;
        q.f1 = ((q.f1 === undefined ? q.ph || 0 : q.f1) + h * (4 + S * 0.42)) % 6.28318531; q.f2 = ((q.f2 === undefined ? (q.ph || 0) * 2 + 1.7 : q.f2) + h * (3.1 + S * 0.31)) % 6.28318531;
        /* şerit kendi yüzüne dik çırpınır: yön, rüzgâr × en. (ex..: en yönü, nx..: çırpınma yönü) */
        const p0 = k0 * 3, p1 = (k0 + w - 1) * 3; let ex = X[p1] - X[p0], ey = X[p1 + 1] - X[p0 + 1], ez = X[p1 + 2] - X[p0 + 2], el = 1 / (Math.sqrt(ex * ex + ey * ey + ez * ez) || 1); ex *= el; ey *= el; ez *= el; let nx = wy * ez - wz * ey, ny = wz * ex - wx * ez, nz = wx * ey - wy * ex; el = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) + 0.4); nx *= el; ny *= el; nz *= el;
        for (let i = 1; i <= n; i++) { const gr = 0.25 + 0.75 * i / n, s1 = Math.sin(q.f1 - i * 0.95) * fl * 9 * gr; for (let j = 0; j < w; j++) {
          const a = (k0 + i * w + j) * 3; let vx = (X[a] - O[a]) * ih, vy = (X[a + 1] - O[a + 1]) * ih, vz = (X[a + 2] - O[a + 2]) * ih; const dx = vx - ux, dy = vy - uy, dz = vz - uz, dl = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dl > top) { const k = top / dl; vx = ux + dx * k; vy = uy + dy * k; vz = uz + dz * k; }
          const rx = ax - vx, ry = ay - vy, rz = az - vz, sp = Math.sqrt(rx * rx + ry * ry + rz * rz), f = 1 - Math.exp(-dg * h * (0.7 + 0.05 * sp)), s2 = Math.sin(q.f2 - i * 0.7 + j * 0.5) * fl * 3 * gr;
          vx += rx * f + nx * s1 + ex * s2; vy += ry * f + G * h + ny * s1 + ey * s2; vz += rz * f + nz * s1 + ez * s2; O[a] = X[a]; O[a + 1] = X[a + 1]; O[a + 2] = X[a + 2]; X[a] += vx * h; X[a + 1] += vy * h; X[a + 2] += vz * h;
        } }
        /* bağlar: baştan uca boy, sonra en; çarpışma */
        for (let r = 0; r < 2; r++) for (let i = 1; i <= n; i++) {
          for (let j = 0; j < w; j++) {
            const a = (k0 + i * w + j) * 3, b = a - w * 3, dx = X[a] - X[b], dy = X[a + 1] - X[b + 1], dz = X[a + 2] - X[b + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = q.l / l - 1; X[a] += dx * k; X[a + 1] += dy * k; X[a + 2] += dz * k; if (i > 1) { const g = k * 0.88; O[b] += dx * g; O[b + 1] += dy * g; O[b + 2] += dz * g; }
          }
          const W = q.w * (1 + (q.flare || 0) * i / n); for (let j = 0; j < w - 1; j++) { const a = (k0 + i * w + j) * 3, b = a + 3, dx = X[b] - X[a], dy = X[b + 1] - X[a + 1], dz = X[b + 2] - X[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, k = (l - W) / l * 0.5; X[a] += dx * k; X[a + 1] += dy * k; X[a + 2] += dz * k; X[b] -= dx * k; X[b + 1] -= dy * k; X[b + 2] -= dz * k; }
          /* kumaş kâğıt gibi katlanmaz: iki komşu ötesi fazla yaklaşamaz */
          for (let j = 0; j < w - 2; j++) stiff(X, (k0 + i * w + j) * 3, (k0 + i * w + j + 2) * 3, W * 1.7, 0.5); if (i > 1) for (let j = 0; j < w; j++) stiff(X, (k0 + (i - 2) * w + j) * 3, (k0 + i * w + j) * 3, q.l * 1.45, 0);
          if (caps) for (let j = 0; j < w; j++) { const a = (k0 + i * w + j) * 3; for (let e = 0; e < C.length; e++) { const A = C[e][0], D = C[e][1], R = caps[e][2], bx = D.x - A.x, by = D.y - A.y, bz = D.z - A.z, t = clamp(((X[a] - A.x) * bx + (X[a + 1] - A.y) * by + (X[a + 2] - A.z) * bz) / (bx * bx + by * by + bz * bz || 1), 0, 1), dx = X[a] - A.x - bx * t, dy = X[a + 1] - A.y - by * t, dz = X[a + 2] - A.z - bz * t, l2 = dx * dx + dy * dy + dz * dz; if (l2 < R * R) { const l = Math.sqrt(l2) || 1e-5, k = (R - l) / l, g = Math.max(0, R - l - 0.012) / l; X[a] += dx * k; X[a + 1] += dy * k; X[a + 2] += dz * k; O[a] += dx * g; O[a + 1] += dy * g; O[a + 2] += dz * g; } } if (floor !== undefined && X[a + 1] < floor + 0.015) X[a + 1] = floor + 0.015; }
        }
      } this.fresh = false; this.write(grp);
    }
    /* Köşeler gövdeye yakın bir noktaya göre yazılır: uzakta da titremez. Parçacıkların arasından geçen yumuşak yüzey çizilir */
    write(grp) {
      const X = this.x, P = this.pos, N = this.nor, o = this.org.setFromMatrixPosition(grp.matrixWorld), T = this.row; this.mesh.position.copy(o); for (const q of this.P) {
        const { R, I, W } = q.cr, M = q.cc.R, J = q.cc.I, U = q.cc.W, m = q.m; let c = q.v0 * 3; for (let r = 0; r < R; r++) {
          const e = r * 4, a = (q.i0 + I[e] * m) * 3, b = (q.i0 + I[e + 1] * m) * 3, d = (q.i0 + I[e + 2] * m) * 3, g = (q.i0 + I[e + 3] * m) * 3, wa = W[e], wb = W[e + 1], wd = W[e + 2], wg = W[e + 3]; for (let j = 0; j < m * 3; j++) T[j] = X[a + j] * wa + X[b + j] * wb + X[d + j] * wd + X[g + j] * wg;
          for (let k = 0; k < M; k++, c += 3) { const h = k * 4, a1 = J[h] * 3, b1 = J[h + 1] * 3, c1 = J[h + 2] * 3, d1 = J[h + 3] * 3, u0 = U[h], u1 = U[h + 1], u2 = U[h + 2], u3 = U[h + 3]; P[c] = T[a1] * u0 + T[b1] * u1 + T[c1] * u2 + T[d1] * u3 - o.x; P[c + 1] = T[a1 + 1] * u0 + T[b1 + 1] * u1 + T[c1 + 1] * u2 + T[d1 + 1] * u3 - o.y; P[c + 2] = T[a1 + 2] * u0 + T[b1 + 2] * u1 + T[c1 + 2] * u2 + T[d1 + 2] * u3 - o.z; }
        }
        for (let r = 0; r < R; r++) for (let k = 0; k < M; k++) {
          const at = (q.v0 + r * M + k) * 3, u = (r > 0 ? -M : 0) * 3 + at, v = (r < R - 1 ? M : 0) * 3 + at, l = k > 0 ? at - 3 : at, h = k < M - 1 ? at + 3 : at, ax = P[v] - P[u], ay = P[v + 1] - P[u + 1], az = P[v + 2] - P[u + 2], bx = P[h] - P[l], by = P[h + 1] - P[l + 1], bz = P[h + 2] - P[l + 2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, w = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); N[at] = x * w; N[at + 1] = y * w; N[at + 2] = z * w;
        }
      } this.ap.needsUpdate = true; this.an.needsUpdate = true;
    }
  }
  /* a ile b noktası en az d uzakta kalır; f: a'nın aldığı pay */
  function stiff(X, a, b, d, f) { const x = X[b] - X[a], y = X[b + 1] - X[a + 1], z = X[b + 2] - X[a + 2], l = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (l >= d) return; const k = (d - l) / l * 0.6, g = k * f, h = k - g; X[a] -= x * g; X[a + 1] -= y * g; X[a + 2] -= z * g; X[b] += x * h; X[b + 1] += y * h; X[b + 2] += z * h; }

  return { Rig, Cloth, extra, pose, mix, swap, footTo, N, K, KH, KE, KW, KC, KT, KF, KK, KA, KG, KO, BD, material, AO, AS, FO, FS, v3, BONES, B, J, AD, FD, PN, WD, Clay, Skin, mesh, field, dist, body, hand, boot, sole, jointOf, norm, cross };
})();
