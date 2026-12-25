'use strict';
/* Alçak İrtifa — ortak yardımcılar: matematik, rastgelelik, gürültü, geometri kurucu, doku araçları */

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(a, b, x) { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
/* Kare hızından bağımsız yumuşatma */
function damp(cur, target, lambda, dt) { return cur + (target - cur) * (1 - Math.exp(-lambda * dt)); }
function fmtNum(n) { return Math.round(n).toLocaleString('tr-TR'); }
function $(id) { return document.getElementById(id); }

/* Tohumlu rastgele sayı üreteci (mulberry32) */
class RNG {
  constructor(seed) { this.s = (seed | 0) || 1; }
  next() {
    this.s = (this.s + 0x6D2B79F5) | 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return a + Math.floor(this.next() * (b - a + 1)); }
  pick(arr) { return arr[Math.floor(this.next() * arr.length)]; }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}

/* Tamsayı kafes gürültüsü */
function hash2(x, y, seed) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi, seed), b = hash2(xi + 1, yi, seed);
  const c = hash2(xi, yi + 1, seed), d = hash2(xi + 1, yi + 1, seed);
  return lerp(lerp(a, b, u), lerp(c, d, u), v);
}
function fbm2(x, y, seed, oct) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * vnoise(x * f, y * f, seed + i * 17); a *= 0.5; f *= 2; }
  return s;
}

/* sRGB onaltılık renk -> doğrusal [r,g,b] (köşe renkleri doğrusal uzayda saklanır) */
const _hexTmp = new THREE.Color();
function lin(hex) { _hexTmp.set(hex); return [_hexTmp.r, _hexTmp.g, _hexTmp.b]; }
function linMul(c, k) { return [c[0] * k, c[1] * k, c[2] * k]; }

/* ---------- Geometri kurucu: birçok parçayı tek BufferGeometry'de toplar ---------- */
const _gbV = new THREE.Vector3(), _gbA = new THREE.Vector3(), _gbB = new THREE.Vector3(), _gbC = new THREE.Vector3();
const _gbN = new THREE.Matrix3();

const _gbF = new Float32Array(0), _gbI = new Uint32Array(0);
/* Diziler tiplenmiş ve yer bittikçe ikiye katlanır: düz dizilerle şehir kurulurken iki gigabayt çöp çıkıyordu */
class GeoBuilder {
  constructor(withGlow) { this.lit = !!withGlow; this.mesh = null; this.orig = null; this.clear(); }
  /* Köşelerin yıkımdan önceki yeri: ilk hasarda bir kez kopyalanır, dokunulmayan parçalar iki kat yer tutmaz */
  get base() { return this.orig || (this.orig = this.mesh.geometry.attributes.position.array.slice()); }
  clear() { this.pos = this.nor = this.uv = this.col = _gbF; this.glow = this.lit ? _gbF : null; this.idx = _gbI; this.n = this.ni = this.cap = this.icap = 0; }
  /* v köşe ve i dizin daha sığsın */
  room(v, i) {
    let c = this.n + v; if (c > this.cap) { c = this.cap = Math.max(c, this.cap * 2, 32); const n = this.n, g = (a, k) => { const b = new Float32Array(c * k); if (n) b.set(a.subarray(0, n * k)); return b; }; this.pos = g(this.pos, 3); this.nor = g(this.nor, 3); this.uv = g(this.uv, 2); this.col = g(this.col, 3); if (this.glow) this.glow = g(this.glow, 1); }
    c = this.ni + i; if (c > this.icap) { c = this.icap = Math.max(c, this.icap * 2, 48); const b = new Uint32Array(c); if (this.ni) b.set(this.idx.subarray(0, this.ni)); this.idx = b; }
  }
  /* Tek köşe (yer, normal, doku, renk, ışıma) ve tek üçgen */
  vert(x, y, z, a, b, c, u, v, r, g, q, w) {
    if (this.n >= this.cap) this.room(1, 0); const i = this.n++, j = i * 3, P = this.pos, N = this.nor, C = this.col; P[j] = x; P[j + 1] = y; P[j + 2] = z; N[j] = a; N[j + 1] = b; N[j + 2] = c; C[j] = r; C[j + 1] = g; C[j + 2] = q; this.uv[i * 2] = u; this.uv[i * 2 + 1] = v; if (this.glow) this.glow[i] = w || 0; return i;
  }
  tri(a, b, c) { const t = this.ni; if (t + 3 > this.icap) this.room(0, 3); const X = this.idx; X[t] = a; X[t + 1] = b; X[t + 2] = c; this.ni = t + 3; }

  /* Dört köşe (dışarıdan bakınca saat yönünün tersine: sol-alt, sağ-alt, sağ-üst, sol-üst) */
  quad(ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, nx, ny, nz, u0, v0, u1, v1, r, g, b, glow) {
    if (this.n + 4 > this.cap || this.ni + 6 > this.icap) this.room(4, 6); const i = this.n, P = this.pos, N = this.nor, U = this.uv, C = this.col, X = this.idx, k = i * 2, t = this.ni; let j = i * 3;
    P[j] = ax; P[j + 1] = ay; P[j + 2] = az; P[j + 3] = bx; P[j + 4] = by; P[j + 5] = bz; P[j + 6] = cx; P[j + 7] = cy; P[j + 8] = cz; P[j + 9] = dx; P[j + 10] = dy; P[j + 11] = dz;
    for (let e = 0; e < 4; e++, j += 3) { N[j] = nx; N[j + 1] = ny; N[j + 2] = nz; C[j] = r; C[j + 1] = g; C[j + 2] = b; }
    U[k] = u0; U[k + 1] = v0; U[k + 2] = u1; U[k + 3] = v0; U[k + 4] = u1; U[k + 5] = v1; U[k + 6] = u0; U[k + 7] = v1;
    if (this.glow) { const q = glow || 0, G = this.glow; G[i] = q; G[i + 1] = q; G[i + 2] = q; G[i + 3] = q; }
    X[t] = i; X[t + 1] = i + 1; X[t + 2] = i + 2; X[t + 3] = i; X[t + 4] = i + 2; X[t + 5] = i + 3; this.n = i + 4; this.ni = t + 6;
  }

  /* Kutunun dört yan yüzü; u yatayda, v dikeyde metre başına ölçeklenir */
  sides(x0, y0, z0, x1, y1, z1, us, vs, uo, vo, r, g, b, glow) {
    const w = (x1 - x0) * us, d = (z1 - z0) * us, h = (y1 - y0) * vs;
    this.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, uo, vo, uo + w, vo + h, r, g, b, glow);
    this.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, uo, vo, uo + w, vo + h, r, g, b, glow);
    this.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, uo, vo, uo + d, vo + h, r, g, b, glow);
    this.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, uo, vo, uo + d, vo + h, r, g, b, glow);
  }

  /* Yukarı bakan yatay yüz */
  top(x0, z0, x1, z1, y, u0, v0, u1, v1, r, g, b, glow) {
    this.quad(x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z0, 0, 1, 0, u0, v0, u1, v1, r, g, b, glow);
  }

  /* Düz renkli kutu (alt yüz isteğe bağlı) */
  box(x0, y0, z0, x1, y1, z1, c, glow, bottom) {
    this.sides(x0, y0, z0, x1, y1, z1, 0, 0, 0, 0, c[0], c[1], c[2], glow);
    this.top(x0, z0, x1, z1, y1, 0, 0, 0, 0, c[0], c[1], c[2], glow);
    if (bottom) this.quad(x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1, 0, -1, 0, 0, 0, 0, 0, c[0], c[1], c[2], glow);
  }

  /* Hazır three.js geometrisini dönüştürüp ekler */
  add(geom, m, c, glow) {
    const pa = geom.attributes.position, na = geom.attributes.normal, ua = geom.attributes.uv, X = geom.index ? geom.index.array : null, n = pa.count, cnt = X ? geom.index.count : n;
    this.room(n, cnt); const base = this.n, pos = this.pos, nor = this.nor, uv = this.uv, col = this.col, gl = this.glow, r = c[0], g = c[1], b = c[2], k = glow || 0;
    if (m) _gbN.getNormalMatrix(m);
    /* Düz (araya serpiştirilmemiş) dizilerde hızlı yol: şehir kurulurken yüz binlerce köşe buradan geçer */
    if (m && na && !pa.isInterleavedBufferAttribute && !na.isInterleavedBufferAttribute && !pa.normalized && !na.normalized) {
      const P = pa.array, N = na.array, U = ua ? ua.array : null, e = m.elements, q = _gbN.elements;
      for (let i = 0, j = 0, w = 0, o = base * 3, d = base * 2; i < n; i++, j += 3, w += 2, o += 3, d += 2) {
        let x = P[j], y = P[j + 1], z = P[j + 2]; pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        x = N[j]; y = N[j + 1]; z = N[j + 2]; const a = q[0] * x + q[3] * y + q[6] * z, s = q[1] * x + q[4] * y + q[7] * z, t = q[2] * x + q[5] * y + q[8] * z, l = 1 / (Math.sqrt(a * a + s * s + t * t) || 1); nor[o] = a * l; nor[o + 1] = s * l; nor[o + 2] = t * l;
        if (U) { uv[d] = U[w]; uv[d + 1] = U[w + 1]; } col[o] = r; col[o + 1] = g; col[o + 2] = b; if (gl) gl[base + i] = k;
      }
    } else for (let i = 0; i < n; i++) {
      const o = (base + i) * 3, d = (base + i) * 2; _gbV.fromBufferAttribute(pa, i); if (m) _gbV.applyMatrix4(m); pos[o] = _gbV.x; pos[o + 1] = _gbV.y; pos[o + 2] = _gbV.z;
      if (na) { _gbV.fromBufferAttribute(na, i); if (m) _gbV.applyMatrix3(_gbN).normalize(); nor[o] = _gbV.x; nor[o + 1] = _gbV.y; nor[o + 2] = _gbV.z; } else nor[o + 1] = 1;
      if (ua) { uv[d] = ua.getX(i); uv[d + 1] = ua.getY(i); } col[o] = r; col[o + 1] = g; col[o + 2] = b; if (gl) gl[base + i] = k;
    }
    const flip = m ? m.determinant() < 0 : false, idx = this.idx; let t = this.ni;
    for (let i = 0; i < cnt; i += 3, t += 3) {
      const a = X ? X[i] : i, p = X ? X[i + 1] : i + 1, d = X ? X[i + 2] : i + 2;
      idx[t] = base + a; idx[t + 1] = base + (flip ? d : p); idx[t + 2] = base + (flip ? p : d);
    }
    this.n += n; this.ni = t;
  }

  /* Başka bir kurucunun bütün parçalarını dönüştürüp ekler */
  addBuilder(o, m) {
    this.room(o.n, o.ni); const base = this.n, P = this.pos, N = this.nor, n = o.n; if (m) _gbN.getNormalMatrix(m);
    for (let i = 0, j = 0, k = base * 3; i < n; i++, j += 3, k += 3) { _gbV.set(o.pos[j], o.pos[j + 1], o.pos[j + 2]); if (m) _gbV.applyMatrix4(m); P[k] = _gbV.x; P[k + 1] = _gbV.y; P[k + 2] = _gbV.z; _gbV.set(o.nor[j], o.nor[j + 1], o.nor[j + 2]); if (m) _gbV.applyMatrix3(_gbN).normalize(); N[k] = _gbV.x; N[k + 1] = _gbV.y; N[k + 2] = _gbV.z; }
    this.uv.set(o.uv.subarray(0, n * 2), base * 2); this.col.set(o.col.subarray(0, n * 3), base * 3); if (this.glow && o.glow) this.glow.set(o.glow.subarray(0, n), base);
    for (let i = 0; i < o.ni; i++) this.idx[this.ni + i] = base + o.idx[i]; this.n += n; this.ni += o.ni;
  }

  _v(x, y, z, m, c, glow) {
    _gbV.set(x, y, z); if (m) _gbV.applyMatrix4(m); return this.vert(_gbV.x, _gbV.y, _gbV.z, 0, 1, 0, 0, 0, c[0], c[1], c[2], glow);
  }
  _flatTri(a, b, c) {
    /* Üç ayrı köşe için düz yüz normali yazar */
    const p = this.pos, N = this.nor;
    _gbA.set(p[a * 3], p[a * 3 + 1], p[a * 3 + 2]); _gbB.set(p[b * 3], p[b * 3 + 1], p[b * 3 + 2]); _gbC.set(p[c * 3], p[c * 3 + 1], p[c * 3 + 2]);
    _gbB.sub(_gbA); _gbC.sub(_gbA); _gbB.cross(_gbC).normalize();
    for (const i of [a, b, c]) { N[i * 3] = _gbB.x; N[i * 3 + 1] = _gbB.y; N[i * 3 + 2] = _gbB.z; }
    this.tri(a, b, c);
  }

  /* Dışbükey çokgen tabanlı prizma. pts: [[x,z],...]; y0..y1 arası; m: isteğe bağlı dönüşüm */
  prism(pts, y0, y1, c, m, glow) {
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; area += p[0] * q[1] - q[0] * p[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts;
    const n = P.length;
    for (let i = 1; i < n - 1; i++) {
      const a = this._v(P[0][0], y1, P[0][1], m, c, glow), b = this._v(P[i][0], y1, P[i][1], m, c, glow), d = this._v(P[i + 1][0], y1, P[i + 1][1], m, c, glow);
      this._flatTri(a, b, d);
      const e = this._v(P[0][0], y0, P[0][1], m, c, glow), f = this._v(P[i + 1][0], y0, P[i + 1][1], m, c, glow), h = this._v(P[i][0], y0, P[i][1], m, c, glow);
      this._flatTri(e, f, h);
    }
    for (let i = 0; i < n; i++) {
      const p = P[i], q = P[(i + 1) % n];
      const a = this._v(p[0], y0, p[1], m, c, glow), b = this._v(q[0], y0, q[1], m, c, glow), d = this._v(q[0], y1, q[1], m, c, glow);
      this._flatTri(a, b, d);
      const e = this._v(p[0], y0, p[1], m, c, glow), f = this._v(q[0], y1, q[1], m, c, glow), h = this._v(p[0], y1, p[1], m, c, glow);
      this._flatTri(e, f, h);
    }
  }

  /* Halkalar arasında gövde (loft). rings: [{z, rx, ry, cy}], burun -z'den kuyruğa +z'ye sıralı */
  loft(rings, seg, c, m, glow) {
    const base = this.n;
    for (let i = 0; i < rings.length; i++) {
      const R = rings[i];
      for (let k = 0; k < seg; k++) {
        const a = k / seg * TAU;
        const ex = R.pw || 1;
        const cs = Math.cos(a), sn = Math.sin(a);
        const x = R.rx * Math.sign(cs) * Math.pow(Math.abs(cs), ex);
        const y = (R.cy || 0) + R.ry * Math.sign(sn) * Math.pow(Math.abs(sn), ex);
        this._v(x, y, R.z, m, R.c || c, glow);
      }
    }
    for (let i = 0; i < rings.length - 1; i++) {
      for (let k = 0; k < seg; k++) {
        const k2 = (k + 1) % seg;
        const A = base + i * seg + k, B = base + i * seg + k2, C = base + (i + 1) * seg + k2, D = base + (i + 1) * seg + k;
        this.tri(A, B, C); this.tri(A, C, D);
      }
    }
    return base;
  }

  /* Izgara yüzey. rows[i][j] = [x, y, z, u, v, renk?]. Normaller yalnızca bu yüzeyin içinde yumuşatılır (aynı konumdaki
     köşeler birleşik sayılır); böylece komşu parçalarla arasındaki kenar keskin kalır. */
  patch(rows, c, glow, flip) {
    const base = this.n, m = rows[0].length, n = rows.length, acc = new Map(), keys = []; this.room(n * m, (n - 1) * (m - 1) * 6);
    for (const row of rows) for (const p of row) {
      const q = p[5] || c; this.vert(p[0], p[1], p[2], 0, 1, 0, p[3] || 0, p[4] || 0, q[0], q[1], q[2], glow);
      const k = Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000) + ',' + Math.round(p[2] * 1000);
      let s = acc.get(k);
      if (!s) { s = [0, 0, 0]; acc.set(k, s); }
      keys.push(s);
    }
    const P = this.pos, N = this.nor, tri = (a, b, d) => {
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[d * 3] - ax, vy = P[d * 3 + 1] - ay, vz = P[d * 3 + 2] - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz < 1e-14) return;
      this.tri(a, b, d);
      for (const i of [a, b, d]) { const s = keys[i - base]; s[0] += nx; s[1] += ny; s[2] += nz; }
    };
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < m - 1; j++) {
      const A = base + i * m + j, B = A + 1, C = A + m + 1, D = A + m;
      if (flip) { tri(A, C, B); tri(A, D, C); } else { tri(A, B, C); tri(A, C, D); }
    }
    for (let i = 0; i < keys.length; i++) {
      const s = keys[i], l = Math.hypot(s[0], s[1], s[2]) || 1, o = (base + i) * 3;
      N[o] = s[0] / l; N[o + 1] = s[1] / l; N[o + 2] = s[2] / l;
    }
    return base;
  }

  build(smooth) {
    const g = new THREE.BufferGeometry(), n = this.n, A = (a, k) => new THREE.BufferAttribute(a.slice(0, n * k), k), X = this.idx.subarray(0, this.ni);
    g.setAttribute('position', A(this.pos, 3)); g.setAttribute('normal', A(this.nor, 3)); g.setAttribute('uv', A(this.uv, 2)); g.setAttribute('color', A(this.col, 3));
    if (this.glow) g.setAttribute('aGlow', A(this.glow, 1));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? X.slice() : new Uint16Array(X), 1));
    if (smooth) g.computeVertexNormals();
    /* sınırlar doğrudan diziden: three'nin köşe köşe okuyan yolundan çok daha hızlı */
    const p = g.attributes.position.array, B = g.boundingBox = new THREE.Box3(), S = g.boundingSphere = new THREE.Sphere();
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    if (p.length) { B.min.set(x0, y0, z0); B.max.set(x1, y1, z1); }
    const cx = p.length ? (x0 + x1) / 2 : 0, cy = p.length ? (y0 + y1) / 2 : 0, cz = p.length ? (z0 + z1) / 2 : 0; let r2 = 0;
    for (let i = 0; i < p.length; i += 3) { const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz, d = x * x + y * y + z * z; if (d > r2) r2 = d; }
    S.center.set(cx, cy, cz); S.radius = Math.sqrt(r2);
    return g;
  }
}

/* ---------- Kanat biçimli parçalar ---------- */
/* Kanat kesitinin yarım kalınlığı (en çok 0,5); c = hücum kenarından firar kenarına 0..1 */
function foilT(c) { return 5 * (0.2969 * Math.sqrt(c) - 0.1260 * c - 0.3516 * c * c + 0.2843 * c * c * c - 0.1036 * c * c * c * c); }

/* Kesitler arasında kanat yüzeyi kurar (alt ve üst yüz, uç kapağı, menteşe duvarı).
   secs: [{ s: açıklık konumu, le, te: hücum/firar kenarı z'si, t: kalınlık (m), h: orta çizgi yüksekliği }]
   o.at(s, h, z) -> [x, y, z]; o.uvU / o.uvL(s, z) -> [u, v] (üst / alt yüz); o.c0..o.c1: kirişin çizilen bölümü */
function foil(g, secs, o) {
  const n = o.n || 8, c0 = o.c0 || 0, c1 = o.c1 === undefined ? 1 : o.c1, col = o.c || [1, 1, 1], glow = o.glow || 0;
  const zero = () => [0, 0], uvU = o.uvU || zero, uvL = o.uvL || uvU, cs = [];
  for (let j = 0; j <= n; j++) { const t = j / n; cs.push(c0 + (c1 - c0) * (c0 === 0 ? 1 - Math.cos(t * Math.PI / 2) : t)); }
  const pt = (q, c, sgn) => {
    const z = q.le + (q.te - q.le) * c, p = o.at(q.s, (q.h || 0) + sgn * q.t * foilT(c), z), uv = (sgn > 0 ? uvU : uvL)(q.s, z);
    return [p[0], p[1], p[2], uv[0], uv[1]];
  };
  g.patch(secs.map((q) => {
    const row = [];
    for (let j = n; j >= 0; j--) row.push(pt(q, cs[j], -1));
    for (let j = 0; j <= n; j++) row.push(pt(q, cs[j], 1));
    return row;
  }), col, glow, o.flip);
  const cap = (q, f) => g.patch([cs.map(c => pt(q, c, 1)), cs.map(c => pt(q, c, -1))], col, glow, f);
  if (o.tip !== false) cap(secs[secs.length - 1], o.flip);
  if (o.root) cap(secs[0], !o.flip);
  if (c1 < 0.999) g.patch([secs.map(q => pt(q, c1, -1)), secs.map(q => pt(q, c1, 1))], col, glow, o.flip);
  if (c0 > 0.001) g.patch([secs.map(q => pt(q, c0, 1)), secs.map(q => pt(q, c0, -1))], col, glow, o.flip);
}

/* ---------- Tuval ve doku araçları ---------- */
/* Doku tuvalleri işlemciyle çizilir: ekran kartında çizilince her yeni şekil türü oyunu 100-250 ms durduruyordu */
function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d', { willReadFrequently: true }); return c; }

function canvasTexture(canvas, srgb, repeat, aniso) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = aniso || 1;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/* Bir daha çizilmeyecek doku: ekran kartına gidince tuvali boşalt (telefonda onlarca megabayt) */
function lastUse(t) { if (Gfx.small) t.onUpdate = () => { const c = t.image; t.onUpdate = null; if (c && c.getContext) { t.image = { width: c.width, height: c.height }; c.width = c.height = 1; } }; return t; }

/* Yumuşak dairesel doku (iz, is lekesi vb.) */
function radialCanvas(size, stops) {
  const c = makeCanvas(size, size), x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const s of stops) g.addColorStop(s[0], s[1]);
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return c;
}

/* Matrix4 kısayolu: konum + Euler dönüş + ölçek */
const _mkQ = new THREE.Quaternion(), _mkE = new THREE.Euler(), _mkP = new THREE.Vector3(), _mkS = new THREE.Vector3();
function mat4(px, py, pz, rx, ry, rz, sx, sy, sz) {
  _mkE.set(rx || 0, ry || 0, rz || 0, 'YXZ'); _mkQ.setFromEuler(_mkE);
  _mkP.set(px || 0, py || 0, pz || 0);
  _mkS.set(sx === undefined ? 1 : sx, sy === undefined ? (sx === undefined ? 1 : sx) : sy, sz === undefined ? (sx === undefined ? 1 : sx) : sz);
  return new THREE.Matrix4().compose(_mkP, _mkQ, _mkS);
}

/* ---------- Kurucuya eklenen hazır parçalar ---------- */
const Prim = (() => {
  const RX = Math.PI / 2;
  const _q = new THREE.Quaternion(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  return {
    /* iki nokta arasında kare kesitli çubuk */
    beam(g, ax, ay, az, bx, by, bz, th, col, glow) {
      _d.set(bx - ax, by - ay, bz - az);
      const len = _d.length(); _d.multiplyScalar(1 / len);
      _q.setFromUnitVectors(_z, _d); _p.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); _s.set(th, th, len);
      g.add(unitBox, _m.compose(_p, _q, _s), col, glow);
    },
    /* Z ekseni boyunca silindir: r0 ön (-Z) yarıçapı, r1 arka yarıçapı */
    tube(g, x, y, z, r0, r1, len, seg, col, glow, open) { g.add(new THREE.CylinderGeometry(r1, r0, len, seg, 1, !!open), mat4(x, y, z, RX, 0, 0), col, glow); },
    ball(g, x, y, z, r, col, glow, sx, sy, sz, ws, hs) {
      g.add(new THREE.SphereGeometry(r, ws || 10, hs || 8), mat4(x, y, z, 0, 0, 0, sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz), col, glow);
    },
    disc(g, x, y, z, r, col, glow, back, sy) { g.add(new THREE.CircleGeometry(r, 12), mat4(x, y, z, 0, back ? 0 : Math.PI, 0, 1, sy === undefined ? 1 : sy, 1), col, glow); },
    bx(g, x0, y0, z0, x1, y1, z1, col, glow, bottom) {
      g.box(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), col, glow, bottom);
    },
    /* Dikey (ya da eğik) yüzgeç: pts = [yükseklik, z]; cant = dikeyden sağa yatış açısı (radyan) */
    fin(g, pts, th, x, y, cant, col, glow) { g.prism(pts, -th, th, col, mat4(x, y, 0, 0, 0, Math.PI / 2 - cant), glow); }
  };
})();
