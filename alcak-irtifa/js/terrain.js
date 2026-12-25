'use strict';
/* Kartal Adası: şehrin doğusundaki dağ adası. Yükseklik alanı, çam ormanı, dağ yarış yolu ve şehre bağlayan asma köprü. Hepsi hesapla üretilir */

const Terrain = (() => {
  const X0 = 2040, X1 = 4680, Z0 = -1540, Z1 = 1540, ST = 10, CH = 44, NX = (X1 - X0) / ST + 1, NZ = (Z1 - Z0) / ST + 1;
  const CX = 3350, CZ = 0, RX = 1220, RZ = 1440, W = 5.5, RAIL = W + 1.75, OUT = W + 11, STEP = 4, SEA = WATER_Y;
  /* Yarış yolu (x, z, yükseklik): başlangıç batı kıyısındaki düzlük, saat yönünde. Dönüş sırası: kıyı, kuzey burnu, geçide tırmanış, sarp iniş */
  const LOOP = [[2322, 330, 7], [2300, 60, 7], [2318, -230, 8], [2410, -500, 13], [2440, -720, 20], [2620, -905, 24], [2860, -945, 20], [3010, -1110, 25], [3260, -1185, 31], [3480, -1080, 38], [3720, -1130, 46], [3990, -985, 60],
    [4110, -745, 80], [4050, -540, 98], [4190, -370, 113], [4215, -130, 128], [4070, 10, 142], [3880, -25, 156], [3730, 95, 163], [3780, 290, 153], [3650, 420, 139], [3480, 330, 125], [3330, 250, 110], [3200, 360, 96], [3270, 540, 82],
    [3420, 660, 68], [3370, 840, 55], [3180, 890, 45], [3040, 770, 36], [2890, 690, 28], [2760, 820, 20], [2600, 905, 14], [2440, 800, 9], [2350, 590, 7]];
  const LINK = [[1450, 0, 0], [1500, 0, 1.6], [1640, 0, 9.5], [1820, 0, 16], [2000, 0, 13.5], [2130, 0, 9.4], [2200, 0, 8], [2297, 0, 7]], DECK = { x0: 1455, x1: 2176, hw: 9.2, t: [1640, 2000], top: 82 };
  let G = null, D = null, main = null, link = null, geo = null, mat = null, railM = null, roadMesh = [], chunks = [], rotors = null, turb = [], beam = null, hTex = null, treeSrc = null, group = null, t0 = 0, props = null;

  /* ---------------- yol eğrisi ---------------- */
  function spline(P, closed) {
    const n = P.length, at = (i) => (closed ? P[(i + n * 2) % n] : P[clamp(i, 0, n - 1)]), raw = [], ds = (p, q) => Math.max(1e-3, Math.sqrt(Math.hypot(q[0] - p[0], q[1] - p[1])));
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), f0 = p0 === p1 ? p1.map((v, k) => 2 * v - p2[k]) : p0, f3 = p3 === p2 ? p2.map((v, k) => 2 * v - p1[k]) : p3, u1 = ds(f0, p1), u2 = u1 + ds(p1, p2), u3 = u2 + ds(p2, f3);
      for (let k = 0; k < 40; k++) { const u = lerp(u1, u2, k / 40), r = []; for (let c = 0; c < 3; c++) { const L = (x, y, ta, tb) => ((tb - u) * x + (u - ta) * y) / (tb - ta), A1 = L(f0[c], p1[c], 0, u1), A2 = L(p1[c], p2[c], u1, u2), A3 = L(p2[c], f3[c], u2, u3), B1 = L(A1, A2, 0, u2), B2 = L(A2, A3, u1, u3); r.push(L(B1, B2, u1, u2)); } raw.push(r); }
    }
    if (closed) raw.push(raw[0].slice()); else raw.push(P[n - 1].slice()); return raw;
  }
  function makePath(P, closed) {
    const raw = spline(P, closed); let len = 0; const S = [0]; for (let i = 1; i < raw.length; i++) S.push(len += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const n = Math.round(len / STEP), st = len / n, m = closed ? n : n + 1, p = { n: m, closed, st, len, x: new Float64Array(m), z: new Float64Array(m), y: new Float64Array(m), tx: new Float64Array(m), tz: new Float64Array(m), k: new Float64Array(m), b: new Float64Array(m), rail: [new Uint8Array(m), new Uint8Array(m)], cells: new Map() };
    for (let i = 0, j = 1; i < m; i++) { const s = Math.min(len, i * st); while (j < S.length - 1 && S[j] < s) j++; const u = (s - S[j - 1]) / Math.max(1e-6, S[j] - S[j - 1]); p.x[i] = lerp(raw[j - 1][0], raw[j][0], u); p.z[i] = lerp(raw[j - 1][1], raw[j][1], u); p.y[i] = lerp(raw[j - 1][2], raw[j][2], u); }
    const ix = (i) => (closed ? (i + m) % m : clamp(i, 0, m - 1)), blur = (A, r) => { for (let q = 0; q < r; q++) { const B = A.slice(); for (let i = closed ? 0 : 1; i < (closed ? m : m - 1); i++) A[i] = B[i] * 0.5 + (B[ix(i - 1)] + B[ix(i + 1)]) * 0.25; } };
    blur(p.x, 6); blur(p.z, 6); blur(p.y, closed ? 160 : 30);
    for (let i = 0; i < m; i++) { const a = ix(i - 1), b = ix(i + 1), dx = p.x[b] - p.x[a], dz = p.z[b] - p.z[a], l = Math.hypot(dx, dz) || 1; p.tx[i] = dx / l; p.tz[i] = dz / l; }
    for (let i = 0; i < m; i++) { const a = ix(i - 1), b = ix(i + 1); p.k[i] = (p.tx[a] * p.tz[b] - p.tz[a] * p.tx[b]) / (2 * st); } blur(p.k, 4);
    for (let i = 0; i < m; i++) p.b[i] = clamp(p.k[i] * 7, -0.10, 0.10); blur(p.b, 12);
    for (let i = 0; i < m; i++) { const a = Math.floor(p.x[i] / 40), b = Math.floor(p.z[i] / 40); for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) { const k = (a + u) * 8192 + (b + v); let l = p.cells.get(k); if (!l) p.cells.set(k, l = []); l.push(i); } }
    return p;
  }
  /* En yakın yol noktası: d = eksenden yanal uzaklık (sağ +), s = yol boyu, h = eksen yüksekliği. 40 m'den uzaksa null */
  function near(p, x, z, q) {
    const l = p.cells.get(Math.floor(x / 40) * 8192 + Math.floor(z / 40)); if (!l) return null; let bi = -1, bd = 1e9; for (let i = 0; i < l.length; i++) { const j = l[i], dx = x - p.x[j], dz = z - p.z[j], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = j; } }
    const i = bi, dx = x - p.x[i], dz = z - p.z[i], a = clamp((dx * p.tx[i] + dz * p.tz[i]) / p.st, -1, 1); let j = i + (a < 0 ? -1 : 1); if (p.closed) j = (j + p.n) % p.n; else j = clamp(j, 0, p.n - 1); const u = Math.abs(a);
    q.i = i; q.u = a; q.s = (i + a) * p.st; if (p.closed) q.s = (q.s + p.len) % p.len; q.tx = lerp(p.tx[i], p.tx[j], u); q.tz = lerp(p.tz[i], p.tz[j], u); const n = Math.hypot(q.tx, q.tz) || 1; q.tx /= n; q.tz /= n;
    const px = lerp(p.x[i], p.x[j], u), pz = lerp(p.z[i], p.z[j], u); q.d = -(x - px) * q.tz + (z - pz) * q.tx; q.h = lerp(p.y[i], p.y[j], u); q.b = lerp(p.b[i], p.b[j], u); q.k = p.k[i]; q.p = p; return q;
  }
  const Q = {}, Q2 = {};

  /* ---------------- yükseklik ---------------- */
  const ridge = (x, z) => { let s = 0, a = 0.5, f = 1, w = 1; for (let i = 0; i < 5; i++) { let v = 1 - Math.abs(vnoise(x * f, z * f, 91 + i * 13) * 2 - 1); v *= v * w; w = clamp(v * 1.9, 0, 1); s += v * a; a *= 0.5; f *= 2.07; } return s; };
  const bump = (x, z, a, b, sx, sz) => Math.exp(-(((x - a) / sx) ** 2 + ((z - b) / sz) ** 2));
  function rawH(x, z) {
    const u = (x - CX) / RX, v = (z - CZ) / RZ, r = Math.pow(Math.pow(Math.abs(u), 2.4) + Math.pow(Math.abs(v), 2.4), 1 / 2.4), k = 1 - r + 0.34 * (fbm2(x / 520, z / 520, 7, 3) - 0.44) + 0.06 * (vnoise(x / 90, z / 90, 23) - 0.5);
    if (k < 0) return SEA - 0.4 + Math.max(-34, k * 190);
    let h = SEA + 26 * k + 7 * smoothstep(0, 0.09, k); const hill = fbm2(x / 260, z / 260, 41, 4);
    h += 74 * smoothstep(0.06, 0.42, k) * hill * hill * 2.2;
    const am = 640 * bump(x, z, 3560, -470, 430, 400) + 300 * bump(x, z, 3900, 470, 300, 330) + 230 * bump(x, z, 2960, 110, 270, 260) + 150 * bump(x, z, 3080, -640, 230, 190);
    h += am * (0.30 + 0.86 * ridge(x / 560 + 3.1, z / 560 + 1.7)) * smoothstep(0.03, 0.30, k);
    return h;
  }
  const forest = (x, z, h, sl) => smoothstep(0.40, 0.62, fbm2(x / 210, z / 210, 77, 3) + 0.10 * smoothstep(60, 160, h)) * (1 - smoothstep(250, 330, h)) * (1 - smoothstep(0.5, 0.8, sl)) * smoothstep(SEA + 4, SEA + 9, h);
  function gridH(A, x, z) { const u = clamp((x - X0) / ST, 0, NX - 1.001), v = clamp((z - Z0) / ST, 0, NZ - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * NX + i; return (A[o] * (1 - a) + A[o + 1] * a) * (1 - b) + (A[o + NX] * (1 - a) + A[o + NX + 1] * a) * b; }
  const roadH = (q) => q.h - clamp(q.d, -W - 1, W + 1) * Math.tan(q.b);
  /* Kara yüksekliği (su altıysa da döner). Yolun üstünde tam yol yüzeyi, dışında arazi */
  function ground(x, z) {
    if (x < X0 || x > X1 || z < Z0 || z > Z1) return -60; let g = gridH(G, x, z);
    let q = near(main, x, z, Q); if (q && Math.abs(q.d) < OUT) g = lerp(roadH(q), g, smoothstep(W + 1.8, OUT, Math.abs(q.d)));
    if (x < 2330 && z > -40 && z < 40 && x > DECK.x1 - 14) { q = near(link, x, z, Q); if (q && Math.abs(q.d) < OUT) { const k = smoothstep(W + 1.8, OUT, Math.abs(q.d)); const m = near(main, x, z, Q2), f = m ? smoothstep(W + 0.5, W + 9, Math.abs(m.d)) : 1; g = lerp(g, lerp(roadH(q), g, k), f); } }
    return g;
  }
  const deckY = (x) => { const q = near(link, x, 0, Q); return q ? q.h : 0; };
  const inDeck = (x, z) => x > DECK.x0 - 6 && x < DECK.x1 && Math.abs(z) < DECK.hw;
  /* City'nin kara sorgusu. y verilirse köprü tabliyesi de sayılır; verilmezse köprünün altı denizdir */
  function height(x, z, y) {
    if (x < 1449) return -60; if (y !== undefined && inDeck(x, z)) { const h = deckY(x); if (y > h - 2.4) return h; }
    if (x < X0) { for (const t of DECK.t) if (Math.abs(x - t) < 7 && Math.abs(z) < 16) return SEA + 2.2; return -60; }
    return ground(x, z);
  }
  /* Eğim [dh/dx, dh/dz]: yalnızca adada ve köprüde; şehirde sıfır */
  const SL = [0, 0]; function slope(x, z, y) { SL[0] = SL[1] = 0; if (x < 1452 || !main) return SL; const e = 1.4; SL[0] = clamp((height(x + e, z, y) - height(x - e, z, y)) / (2 * e), -1.6, 1.6); SL[1] = clamp((height(x, z + e, y) - height(x, z - e, y)) / (2 * e), -1.6, 1.6); return SL; }

  function makeHeights() {
    G = new Float32Array(NX * NZ); D = new Float32Array(NX * NZ); const P = []; for (let i = 0; i < main.n; i += 4) P.push([main.x[i], main.z[i], main.y[i]]); for (let i = 0; i < link.n; i += 4) if (link.x[i] > DECK.x1 - 20) P.push([link.x[i], link.z[i], link.y[i]]);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
      const x = X0 + i * ST, z = Z0 + j * ST; let w = 0, h = 0, md = 1e12; for (let k = 0; k < P.length; k++) { const p = P[k], dx = x - p[0], dz = z - p[1], d2 = dx * dx + dz * dz; if (d2 > 90000) continue; if (d2 < md) md = d2; const q = 1 / (d2 * d2 + 2e4); w += q; h += q * p[2]; }
      const r = rawH(x, z), d = Math.sqrt(md); D[j * NX + i] = d; if (!w) { G[j * NX + i] = r; continue; } h /= w; const n = (vnoise(x / 34, z / 34, 5) - 0.5) * 5 * smoothstep(24, 80, d), up = r > h; G[j * NX + i] = lerp(h - 0.25, r, smoothstep(up ? 15 : 12, up ? 215 : 120, d)) + n;
    }
  }

  /* ---------------- malzeme ---------------- */
  /* vFu2: yol şeridinde (yanal, boyuna) metre; arazide x = 999. aRd: kavis (+ sağa) */
  const FRAG = `
    {
      vec3 Nw = normalize(vNw), an = abs(Nw); float dist = length(vWPos - cameraPosition), hg = vWPos.y - (${SEA.toFixed(1)}); vec2 wu = vWPos.xz, nt = vec2(0.0); float ao = 1.0, rg = 0.95, wet = uWet;
      float mac = texture(uMatA, vec3(wu * 0.0043, 2.0)).a, mc2 = texture(uMatA, vec3(wu.yx * 0.019 + 0.3, 2.0)).a, mc3 = texture(uMatA, vec3(wu * 0.093, 2.0)).a, sl = 1.0 - Nw.y; vec3 al;
      #define TX(uv, l) sq(texture(uMatA, vec3(uv, l)).rgb)
      float far = smoothstep(60.0, 420.0, dist);
      vec3 gr = mix(TX(wu * 0.21, 3.0), TX(wu.yx * 0.047, 3.0), 0.35 + 0.5 * far); gr = mix(gr * vec3(1.05, 1.0, 0.72), gr * vec3(1.55, 1.22, 0.62), smoothstep(0.42, 0.70, mac + (mc2 - 0.5) * 0.5)) * (0.50 + 0.85 * mc2) * (0.82 + 0.36 * mc3);
      vec3 rk = mix(TX(vWPos.zy * vec2(0.085, 0.11), 12.0), TX(vWPos.xy * vec2(0.085, 0.11), 12.0), smoothstep(0.35, 0.65, an.z / (an.x + an.z + 1e-4))); rk = mix(rk, TX(wu * 0.031, 12.0), 0.30 + 0.35 * far) * (0.55 + 0.85 * mac) * (0.72 + 0.5 * mc3); rk *= mix(vec3(1.0), vec3(1.14, 1.0, 0.84), smoothstep(0.4, 0.7, mc2)); { float hz = an.x > an.z ? vWPos.z : vWPos.x, g1 = texture(uMatA, vec3(hz * 0.0105, vWPos.y * 0.0016 + 0.2, 2.0)).a, g2 = texture(uMatA, vec3(vWPos.y * 0.0009 + 0.6, hz * 0.034, 2.0)).a, st = vWPos.y * 0.026 + 0.55 * sin(vWPos.y * 0.047 + mac * 4.0) + (mac - 0.5) * 7.0 + (mc2 - 0.5) * 1.6 + dot(wu, vec2(0.0021, -0.0014)); float ly = smoothstep(0.06, 0.30, abs(fract(st) - 0.5)) * (0.55 + 0.45 * mc3); rk *= mix(1.0, 0.70 + 0.42 * ly, smoothstep(0.34, 0.62, g1 * 0.55 + mc2 * 0.45)); rk *= 0.70 + 0.34 * smoothstep(0.30, 0.62, g1) + 0.26 * smoothstep(0.32, 0.66, g2); }
      vec3 dt = TX(wu * 0.19, 13.0) * vec3(1.05, 0.98, 0.86), sd = TX(wu * 0.37, 13.0) * vec3(2.0, 1.86, 1.5);
      float wR = smoothstep(0.15, 0.30, sl + (mc2 - 0.5) * 0.16 + smoothstep(230.0, 400.0, hg) * 0.10), wD = smoothstep(0.075, 0.15, sl + (mc3 - 0.5) * 0.10) * (1.0 - wR);
      float wS = smoothstep(5.2, 3.2, hg + (mc2 - 0.5) * 3.0), wN = smoothstep(285.0, 385.0, hg + (mac - 0.5) * 190.0 + (mc2 - 0.5) * 60.0) * smoothstep(0.50, 0.30, sl);
      al = mix(gr, dt, wD * 0.75); al = mix(al, rk, wR); al = mix(al, mix(sd, rk, wR * 0.8), wS); al = mix(al, vec3(0.80, 0.84, 0.90) * (0.86 + 0.18 * mc3), wN); rg = mix(0.96, 0.62, wN);
      if (vFu2.x > 900.0) { float fk = clamp(vFu2.y, 0.0, 1.0); al = mix(al, vec3(0.050, 0.072, 0.030) * (0.55 + 0.9 * mc2) * (0.7 + 0.6 * mc3), fk * (0.45 + 0.47 * smoothstep(700.0, 2400.0, dist))); }
      al *= vColor.rgb; float low = smoothstep(1.4, 0.3, hg); al *= 1.0 - 0.5 * low; rg = mix(rg, 0.28, low);
      #ifndef AI_LITE
      if (wR > 0.02) { vec2 ru = an.x > an.z ? vWPos.zy : vWPos.xy; vec4 r1 = texture(uMatN, vec3(ru * vec2(0.0125, 0.0165), 12.0)), r2 = texture(uMatN, vec3(ru.yx * 0.036 + 0.4, 12.0)); vec2 rn = (r1.xy * 2.0 - 1.0) * 1.5 * smoothstep(3800.0, 900.0, dist) + (r2.xy * 2.0 - 1.0) * smoothstep(1500.0, 200.0, dist); nt += rn * wR * (1.0 - 0.6 * wN); ao *= mix(1.0, r1.w * r1.w * (0.5 + 0.5 * r2.w), wR * smoothstep(4200.0, 1200.0, dist)); }
      if (dist < 240.0) { float L1 = wR > 0.5 ? 12.0 : 3.0; vec2 nu = wR > 0.5 ? (an.x > an.z ? vWPos.zy : vWPos.xy) * 0.1 : wu * 0.21; vec4 mn = texture(uMatN, vec3(nu, L1)); nt = nt * 0.7 + (mn.xy * 2.0 - 1.0) * smoothstep(240.0, 30.0, dist) * (1.0 - wN * 0.7); ao *= mix(1.0, mn.w, smoothstep(240.0, 60.0, dist)); }
      #endif
      float hp = max(length(vec2(fwidth(vWPos.x), fwidth(vWPos.z))) * 0.5, 0.004), d = vFu2.x, ad = abs(d), s = vFu2.y; bool road = ad < 900.0;
      if (road) {
        #define BX(x, a, b) clamp((min((x) + hp, b) - max((x) - hp, a)) / (2.0 * hp), 0.0, 1.0)
        vec4 ma = texture(uMatA, vec3(vec2(d, s) * 0.27, 0.0)); vec3 as = sq(ma.rgb) * (0.62 + 0.5 * mc2 + 0.2 * mc3); float ra = 0.86;
        float ln = abs(abs(d) - 2.6), tr = exp(-pow((abs(ln - 0.0) - 0.78) * 2.8, 2.0)), kv = vRd; as *= 1.0 - 0.20 * tr; ra -= 0.12 * tr;                                   // tekerlek izi
        float lin = -clamp(kv * 160.0, -1.0, 1.0) * 2.4, rub = exp(-pow((abs(d + lin) - 0.8) * 1.5, 2.0)) * smoothstep(0.004, 0.012, abs(kv)); as *= 1.0 - 0.42 * rub * (0.5 + 0.8 * mc3); ra -= 0.16 * rub;   // virajda lastik izi
        float pt = BX(ad, ${(W - 0.42).toFixed(2)}, ${(W - 0.27).toFixed(2)}), solid = smoothstep(0.0050, 0.0065, abs(kv)); pt += BX(ad, 0.0, 0.07) * mix(BX(abs(fract(s / 12.0) - 0.5) * 12.0, 0.0, 2.2), 0.0, solid) + BX(ad, 0.07, 0.19) * solid;
        float sg = mod(s - uGrid.x + uGrid.y * 0.5, uGrid.y) - uGrid.y * 0.5;                                                                                        // başlangıç çizgisi ve sıralar
        if (abs(sg) < 2.0 && ad < ${W.toFixed(1)}) { vec2 ck = floor(vec2(d, sg) / 0.8); float c = mod(ck.x + ck.y, 2.0); as = mix(vec3(0.02), vec3(0.75), c); ra = 0.6; pt = 0.0; }
        if (sg < -5.0 && sg > -101.0) { float gi = floor((-sg - 5.0) / 8.0), gf = fract((-sg - 5.0) / 8.0) * 8.0, sd2 = mod(gi, 2.0) < 0.5 ? 1.0 : -1.0, gx = abs(d - sd2 * 2.6); pt = max(pt * step(1.0, ad), BX(gf, 0.6, 0.8) * step(gx, 1.5) + BX(gx, 1.38, 1.52) * step(gf, 2.6) * step(0.6, gf)); }
        float wear = smoothstep(0.16, 0.5, ma.a * 0.5 + mc3 * 0.55); as = mix(as, vec3(0.66, 0.65, 0.61) * (0.8 + 0.3 * ma.a), clamp(pt, 0.0, 1.0) * (0.45 + 0.5 * wear));
        vec4 gv = texture(uMatA, vec3(vec2(d, s) * 0.31, 10.0)); vec3 gvl = sq(gv.rgb) * vec3(1.0, 0.95, 0.86) * (0.6 + 0.6 * mc2);
        float ed = ${W.toFixed(1)} + (mc3 - 0.5) * 0.35, kin = step(0.0, kv * d) * smoothstep(0.0062, 0.0078, abs(kv)), dk = BX(ad, ${W.toFixed(2)}, ${(W + 0.95).toFixed(2)}) * kin;
        al = mix(al, gvl, smoothstep(${(W + 3.4).toFixed(1)}, ${(W + 1.7).toFixed(1)}, ad + (mc3 - 0.5) * 2.2)); float onA = 1.0 - smoothstep(ed, ed + 0.12, ad); al = mix(al, as, onA); rg = mix(rg, ra, onA);
        al = mix(al, mix(vec3(0.42, 0.028, 0.022), vec3(0.68, 0.67, 0.64), step(0.5, fract(s / 2.4))) * (0.62 + 0.5 * mc3), dk); rg = mix(rg, 0.55, dk);
        #ifndef AI_LITE
        if (dist < 200.0) { vec4 mn = texture(uMatN, vec3(vec2(d, s) * 0.27, 0.0)); vec2 n2 = (mn.xy * 2.0 - 1.0) * smoothstep(200.0, 25.0, dist); nt = mix(nt, n2, max(onA, dk)); ao = mix(ao, mn.w, onA); }
        #endif
        if (wet > 0.01) { float pud = smoothstep(0.52, 0.40, mc2 * 0.6 + mc3 * 0.4 + 0.22 * (1.0 - tr)) * smoothstep(0.2, 0.8, wet) * onA; rg = mix(rg, 0.05, pud); nt *= 1.0 - pud; al *= 1.0 - 0.35 * pud; }
      }
      al *= 1.0 - 0.42 * wet; rg = mix(rg, rg * 0.5, wet * (road ? 1.0 : 0.6));
      diffuseColor.rgb = al; roughnessFactor = clamp(rg, 0.03, 1.0); metalnessFactor = 0.0; aiOcc = ao;
      vec3 Tw = normalize(cross(vec3(0.0, 0.0, 1.0), Nw) + vec3(1e-4, 0.0, 0.0)), Bw = cross(Nw, Tw); normal = normalize((viewMatrix * vec4(Nw + (Tw * nt.x - Bw * nt.y) * 0.9, 0.0)).xyz);
    }`;
  const uGrid = { value: new THREE.Vector2(0, 1) };
  function material() {
    return Gfx.std({ vertexColors: true, roughness: 1, metalness: 0 }, { env: true, key: 'dag', hook(sh) {
      Object.assign(sh.uniforms, Mats.U); sh.uniforms.uGrid = uGrid; sh.uniforms.uReflY = Gfx.shared.uReflY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRd; varying float vRd; varying vec3 vNw; varying vec2 vFu2;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRd = aRd; vNw = normal; vFu2 = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + Mats.COMMON_F + '\nvarying float vRd; varying vec3 vNw; varying vec2 vFu2; uniform vec2 uGrid; vec3 sq(vec3 c) { return c * c; }').replace('#include <color_fragment>', '').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FRAG);
    } });
  }

  /* ---------------- ağlar ---------------- */
  function makeGeo() {
    const nx = (NX - 1) / CH, nz = (NZ - 1) / CH, M = CH + 1; geo = { chunks: [], road: [] };
    const V = new Float32Array(NX * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const x = X0 + i * ST, z = Z0 + j * ST, o = j * NX + i; let h = D[o] < 60 ? ground(x, z) : G[o]; if (D[o] < 34) { let c = 0; for (const p of [main, link]) { const q = near(p, x, z, Q); if (q && (p === main || x > DECK.x1 - 12)) c = Math.max(c, smoothstep(OUT + 0.5, W + 5, Math.abs(q.d))); } h -= 1.7 * c; } V[o] = h; }
    const fine = [], coarse = []; const quad = (I, s) => { for (let j = 0; j < CH; j += s) for (let i = 0; i < CH; i += s) { const a = j * M + i, b = a + s, c = a + s * M, d = c + s; if (((i + j) / s) & 1) I.push(a, c, b, b, c, d); else I.push(a, c, d, a, d, b); } };
    quad(fine, 1); quad(coarse, 4); const sk = M * M; const skirt = (I, s) => { for (let e = 0; e < 4; e++) for (let k = 0; k < CH; k += s) { const at = (q) => (e === 0 ? q : e === 1 ? CH * M + q : e === 2 ? q * M : q * M + CH), a = at(k), b = at(k + s), c = sk + e * M + k, d = sk + e * M + k + s; I.push(a, b, c, b, d, c, a, c, b, b, c, d); } }; skirt(fine, 1); skirt(coarse, 4);
    geo.fine = new Uint16Array(fine); geo.coarse = new Uint16Array(coarse);
    for (let cj = 0; cj < nz; cj++) for (let ci = 0; ci < nx; ci++) {
      const n = M * M + 4 * M, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), rd = new Float32Array(n); let top = -1e9;
      const vert = (v, i, j, dy) => { const o = j * NX + i, x = X0 + i * ST, z = Z0 + j * ST, h = V[o]; if (h > top) top = h; pos[v * 3] = x; pos[v * 3 + 1] = h - dy; pos[v * 3 + 2] = z; const il = Math.max(0, i - 1), ir = Math.min(NX - 1, i + 1), jl = Math.max(0, j - 1), jr = Math.min(NZ - 1, j + 1), dx = (G[j * NX + ir] - G[j * NX + il]) / ((ir - il) * ST), dz = (G[jr * NX + i] - G[jl * NX + i]) / ((jr - jl) * ST), l = Math.hypot(dx, 1, dz); nor[v * 3] = -dx / l; nor[v * 3 + 1] = 1 / l; nor[v * 3 + 2] = -dz / l;
        const i2 = Math.max(0, i - 4), i3 = Math.min(NX - 1, i + 4), j2 = Math.max(0, j - 4), j3 = Math.min(NZ - 1, j + 4), lap = (G[j * NX + i2] + G[j * NX + i3] + G[j2 * NX + i] + G[j3 * NX + i]) / 4 - G[o], ao = clamp(1 - lap / 46, 0.5, 1.12); col[v * 3] = col[v * 3 + 1] = col[v * 3 + 2] = ao; uv[v * 2] = 999; uv[v * 2 + 1] = D[o] < 18 ? 0 : forest(x, z, h, Math.hypot(dx, dz)); };
      for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) vert(j * M + i, ci * CH + i, cj * CH + j, 0);
      for (let e = 0; e < 4; e++) for (let k = 0; k < M; k++) vert(sk + e * M + k, ci * CH + (e < 2 ? k : e === 2 ? 0 : CH), cj * CH + (e < 2 ? (e ? CH : 0) : k), 14);
      if (top < SEA - 1.5) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aRd', new THREE.BufferAttribute(rd, 1)); g.computeBoundingSphere();
      const gc = g.clone(); g.setIndex(new THREE.BufferAttribute(geo.fine, 1)); for (const k in g.attributes) gc.setAttribute(k, g.attributes[k]); gc.setIndex(new THREE.BufferAttribute(geo.coarse, 1)); gc.boundingSphere = g.boundingSphere; geo.chunks.push({ g, gc, x: X0 + (ci + 0.5) * CH * ST, z: Z0 + (cj + 0.5) * CH * ST });
    }
    strip(main, 0, main.n, true); strip(link, 0, link.n, false); rails();
  }
  /* Yol şeridi: asfalt, kerb, banket ve arazinin yola bitişen kısmı tek ağda */
  const COLS = [-OUT - 2.4, -OUT, -W - 7, -W - 4, -W - 1.8, -W - 0.95, -W, -W / 2, 0, W / 2, W, W + 0.95, W + 1.8, W + 4, W + 7, OUT, OUT + 2.4];
  function strip(p, i0, i1, loop) {
    const nc = COLS.length, per = 110;
    for (let a = i0; a < i1 - (loop ? 0 : 1); a += per) {
      const b = Math.min(i1 - (loop ? 0 : 1), a + per), rows = b - a + 1, pos = [], nor = [], col = [], uv = [], rd = [], idx = [], deck = !loop;
      for (let r = 0; r < rows; r++) {
        const i = loop ? (a + r) % p.n : a + r, rx = -p.tz[i], rz = p.tx[i], tb = Math.tan(p.b[i]), k = p.k[i], j = loop ? (i + 1) % p.n : Math.min(p.n - 1, i + 1), j2 = loop ? (i - 1 + p.n) % p.n : Math.max(0, i - 1), g = (p.y[j] - p.y[j2]) / (Math.max(1, (loop ? 2 : j - j2)) * p.st), on = deck && p.x[i] < DECK.x1;
        for (let c = 0; c < nc; c++) { let d = COLS[c]; if (on) d = clamp(d, -DECK.hw, DECK.hw); const x = p.x[i] + rx * d, z = p.z[i] + rz * d, ad = Math.abs(d), rh = p.y[i] - clamp(d, -W - 1, W + 1) * tb; let y = on || ad <= W + 1.81 ? rh : ground(x, z); if (Math.abs(ad - W - 0.95) < 0.01 && Math.abs(k) > 0.007 && k * d > 0) y += 0.045; if (ad > OUT + 0.1 && !on) y -= 4; if (deck && !on) y -= 0.035; pos.push(x, y, z);
          let nx = -p.tx[i] * g + rx * tb, nz = -p.tz[i] * g + rz * tb, ny = 1; if (ad > W + 2 && !on) { const e = 3; nx = -(ground(x + e, z) - ground(x - e, z)) / (2 * e); nz = -(ground(x, z + e) - ground(x, z - e)) / (2 * e); } const l = Math.hypot(nx, ny, nz); nor.push(nx / l, ny / l, nz / l); col.push(1, 1, 1); uv.push(d, (a + r) * p.st + (loop ? 0 : 1200)); rd.push(k); }
        if (r) for (let c = 0; c < nc - 1; c++) { const q = (r - 1) * nc + c; idx.push(q, q + 1, q + nc, q + 1, q + nc + 1, q + nc); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aRd', new THREE.Float32BufferAttribute(rd, 1)); g.setIndex(idx); g.computeBoundingSphere(); geo.road.push(g);
    }
  }
  /* Korkuluk: yolun uçurum tarafında ve sert virajların dışında */
  function rails() {
    const p = main, n = p.n; geo.rail = []; for (const s of [0, 1]) { const sg = s ? 1 : -1, F = new Uint8Array(n); for (let i = 0; i < n; i++) { const rx = -p.tz[i], rz = p.tx[i], d = sg * (W + 17), h = ground(p.x[i] + rx * d, p.z[i] + rz * d); if (h < p.y[i] - 1.9 || (Math.abs(p.k[i]) > 0.0068 && p.k[i] * sg < 0)) F[i] = 1; const q = near(link, p.x[i], p.z[i], Q); if (q && p.x[i] < 2330 && Math.abs(p.z[i]) < 26 && !s) F[i] = 2; }
      const A = p.rail[s]; for (let i = 0; i < n; i++) { let on = 0, no = 0; for (let k = -5; k <= 5; k++) { const v = F[(i + k + n) % n]; if (v === 1) on++; if (v === 2 && Math.abs(k) < 1) no = 1; } A[i] = on > 0 && !no ? 1 : 0; if (typeof Trackside !== 'undefined' && Trackside.inGallery(i)) A[i] = 1; } }
    const g = new GeoBuilder(false), c = lin('#aeb5b9'), PR = [[0, 0.40], [0.06, 0.47], [0.0, 0.56], [0.06, 0.65], [0, 0.72]], pst = []; let cnt = 0; const flush = () => { if (g.n) geo.rail.push(g.build(false)); g.pos = []; g.nor = []; g.uv = []; g.col = []; g.idx = []; g.n = 0; };
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const s of [0, 1]) { if (!p.rail[s][i]) continue; const sg = s ? 1 : -1, P = (q, o, h) => { const rx = -p.tz[q], rz = p.tx[q], d = sg * (RAIL - o); return [p.x[q] + rx * d, p.y[q] - clamp(d, -W - 1, W + 1) * Math.tan(p.b[q]) + h, p.z[q] + rz * d]; };
          if (p.rail[s][j]) for (let k = 0; k < 4; k++) { const a = P(i, PR[k][0], PR[k][1]), b = P(j, PR[k][0], PR[k][1]), e = P(j, PR[k + 1][0], PR[k + 1][1]), f = P(i, PR[k + 1][0], PR[k + 1][1]), nx = p.tz[i] * sg, nz = -p.tx[i] * sg, ny = k % 2 ? 0.55 : -0.35, l = Math.hypot(nx, ny, nz); g.quad(...a, ...b, ...e, ...f, nx / l, ny / l, nz / l, 0, 0, 1, 1, c[0], c[1], c[2]); }
          const b = P(i, -0.05, 0); pst.push({ x: b[0], y: b[1] - 0.3, z: b[2], yaw: Math.atan2(-p.tx[i], -p.tz[i]), r: (cnt++ % 3) === 0 }); }
      if (i % 220 === 219) flush(); }
    flush(); geo.posts = pst;
  }

  /* ---------------- kurulum ---------------- */
  function ready() { if (G) return; main = makePath(LOOP, true); link = makePath(LINK, false); uGrid.value.set(0, main.len); makeHeights(); makeGeo(); const T = new Uint16Array(256 * 256); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) T[j * 256 + i] = THREE.DataUtils.toHalfFloat(clamp(gridH(G, X0 + (i + 0.5) / 256 * (X1 - X0), Z0 + (j + 0.5) / 256 * (Z1 - Z0)) - SEA, -60, 60)); hTex = new THREE.DataTexture(T, 256, 256, THREE.RedFormat, THREE.HalfFloatType); hTex.minFilter = hTex.magFilter = THREE.LinearFilter; hTex.needsUpdate = true; }
  function build(K) {
    ready(); group = K.group; if (!mat) { mat = material(); railM = Gfx.std({ vertexColors: true, roughness: 0.42, metalness: 0.75, side: THREE.DoubleSide }, { env: true }); }
    chunks = geo.chunks.map(c => { const m = new THREE.Mesh(c.g, mat); m.receiveShadow = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.keep = true; K.group.add(m); return { m, g: c.g, gc: c.gc, x: c.x, z: c.z }; });
    roadMesh = geo.road.map(g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.keep = true; K.group.add(m); return m; });
    for (const g of geo.rail) { const m = new THREE.Mesh(g, railM); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.userData.keep = true; Gfx.nearOnly.add(m); K.group.add(m); roadMesh.push(m); }
    { const g = new GeoBuilder(false), c = lin('#8d9498'); g.box(-0.05, 0, -0.04, 0.05, 1.0, 0.04, c); g.box(-0.052, 0.86, -0.045, 0.052, 0.95, 0.045, lin('#e0401c')); new Scatter.Field(geo.posts, (f, i, o) => f.setMatrixAt(i, mat4(o.x, o.y, o.z, 0, o.yaw, 0)), { cell: 90, r: 2, h: 1 }).view(g.build(false), railM, 0, 340); }
    trees(K); bridge(K); village(K); if (typeof Trackside !== 'undefined') Trackside.build(K); return height;
  }
  function dispose() { chunks = []; roadMesh = []; group = null; turb = []; rotors = null; beam = null; }

  /* Orman: eğim, yükseklik ve gürültüye göre çam; aşağıda yaprak döken ağaç ve çalı. Aynı düzen her sektörde kullanılır */
  function trees(K) {
    if (!treeSrc) { treeSrc = []; const r = new RNG(4242), sp = 11.5; for (let x = X0 + 40; x < X1 - 40; x += sp) for (let z = Z0 + 40; z < Z1 - 40; z += sp) {
      const px = x + r.range(-5, 5), pz = z + r.range(-5, 5), u = r.next(), h = gridH(G, px, pz); if (h < SEA + 5.5 || h > 330) continue; const d = gridH(D, px, pz); if (d < W + 8.5) continue; const e = 6, sl = Math.hypot(gridH(G, px + e, pz) - gridH(G, px - e, pz), gridH(G, px, pz + e) - gridH(G, px, pz - e)) / (2 * e); if (sl > 0.78) continue;
      if (px < 2420 && pz > 40 && pz < 470 && d < 60) continue; const den = forest(px, pz, h, sl); if (u > den * 0.80 + 0.022) continue; const pine = r.next() < 0.45 + smoothstep(18, 70, h) * 0.52; treeSrc.push([px, pz, h - 0.25, r.range(0.8, 1.55) * (pine ? 1.12 : 0.95), pine ? 2 : (r.next() < 0.22 ? 3 : r.int(0, 1)), r.next()]); }
    }
    treeSrc = treeSrc.filter(t => !(t[0] < 2204 && Math.abs(t[1]) < 23)); const T = K.tints; for (const t of treeSrc) { const g = 0.62 + t[5] * 0.4; K.trees.push({ x: t[0], z: t[1], y: t[2], s: t[3], c: t[4] === 2 ? [0.62 * g, 0.78 * g, 0.60 * g] : T[Math.floor(t[5] * T.length)], k: t[4], st: 1 }); }
  }

  /* ---------------- asma köprü ---------------- */
  /* Noktalardan geçen yuvarlak halat (x artan sırada) */
  function tube(b, P, r, n, c) {
    const o = b.n; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], e = P[Math.min(P.length - 1, i + 1)], dx = e[0] - a[0], dy = e[1] - a[1], l = Math.hypot(dx, dy) || 1;
      for (let k = 0; k < n; k++) { const t = k / n * TAU, cs = Math.cos(t), nx = -dy / l * cs, ny = dx / l * cs, nz = Math.sin(t); b.pos.push(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r); b.nor.push(nx, ny, nz); b.uv.push(0, 0); b.col.push(c[0], c[1], c[2]); if (b.glow) b.glow.push(0); }
      if (i) for (let k = 0; k < n; k++) { const q = o + (i - 1) * n + k, w = o + (i - 1) * n + (k + 1) % n; b.idx.push(q, w, q + n, w, w + n, q + n); } });
    b.n += P.length * n;
  }
  /* x–y düzlemindeki dışbükey kesiti z boyunca uzatır */
  function extr(b, P, z0, z1, c, lay) {
    let cx = 0, cy = 0; for (const p of P) { cx += p[0] / P.length; cy += p[1] / P.length; } const V = (p) => b._v(p[0], p[1], p[2], null, c, lay);
    const tri = (p, q, r, nx, ny, nz) => { const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = r[0] - p[0], by = r[1] - p[1], bz = r[2] - p[2], f = (ay * bz - az * by) * nx + (az * bx - ax * bz) * ny + (ax * by - ay * bx) * nz < 0; const i = V(p), j = V(f ? r : q), k = V(f ? q : r); b._flatTri(i, j, k); };
    for (let i = 1; i < P.length - 1; i++) for (const [z, s] of [[z0, -1], [z1, 1]]) tri([P[0][0], P[0][1], z], [P[i][0], P[i][1], z], [P[i + 1][0], P[i + 1][1], z], 0, 0, s);
    for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; let nx = q[1] - p[1], ny = p[0] - q[0]; if (nx * ((p[0] + q[0]) / 2 - cx) + ny * ((p[1] + q[1]) / 2 - cy) < 0) { nx = -nx; ny = -ny; } tri([p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], nx, ny, 0); tri([p[0], p[1], z0], [q[0], q[1], z1], [p[0], p[1], z1], nx, ny, 0); }
  }
  /* Halatın bağlandığı beton blok: gövde, eğik sırt, harpuşta, kalıp izleri, çelik boğaz, korkuluk. dir: kuleye bakan yön */
  function anchor(K, xe, dir, s, yc) {
    const { gb, C, L, beam: B, addCollider } = K, w = gb('kopru', 'w'), pb = gb('kopru', 'props'), y0 = deckY(xe), X = (u) => xe + dir * u, GR = lin('#7b8389'), DK = lin('#34373a'), INK = lin('#6f6c65'), WHT = lin('#d7d9d8'), tone = [1.12, 1.10, 1.05], land = dir > 0 ? -0.4 : -9.5;
    const mm = (a, b) => (a < b ? [a, b] : [b, a]), ex = (P, a, b, c, lay) => { const [z0, z1] = mm(s * a, s * b); extr(w, P.map(p => [X(p[0]), p[1]]), z0, z1, c, lay); };
    const bx = (u0, ya, za, u1, yb, zb, c, g) => { const [a, b] = mm(X(u0), X(u1)), [d, e] = mm(s * za, s * zb); pb.box(a, ya, d, b, yb, e, c, g || 0, true); };
    const top = y0 + 1.15, u1 = 11.5, zi = 9.52, zf = 11.5, zo = 14.6, lo = SEA - 6;
    ex([[land, lo], [u1, lo], [u1, top], [land, top]], zi, zo, tone, L.CONCRETE); ex([[land - 0.12, top], [u1 + 0.12, top], [u1 + 0.12, top + 0.2], [land - 0.12, top + 0.2]], zi - 0.05, zo + 0.12, C.kerb, L.CONCRETE);
    const F = [[land, top], [9.7, top], [9.4, y0 + 2.6], [8.3, y0 + 5.7], [6.4, y0 + 6.0]].concat(dir > 0 ? [[land, y0 + 4.1]] : [[-7.2, y0 + 2.6]]); ex(F, zi, zf, tone, L.CONCRETE);
    for (let i = 3; i < F.length; i++) { const p = F[i], q = F[(i + 1) % F.length]; if (dir > 0 && i === F.length - 1) break; let nx = q[1] - p[1], ny = p[0] - q[0]; const l = Math.hypot(nx, ny) * (ny < 0 ? -1 : 1); nx = nx / l * 0.17; ny = ny / l * 0.17; ex([p, q, [q[0] + nx, q[1] + ny], [p[0] + nx, p[1] + ny]], zi - 0.1, zf + 0.1, C.kerb, L.CONCRETE); }
    /* kalıp izleri ve bağlantı delikleri */
    const span = (y) => { let a = 1e9, b = -1e9; for (let i = 0; i < F.length; i++) { const p = F[i], q = F[(i + 1) % F.length]; if ((p[1] - y) * (q[1] - y) < 0) { const u = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); a = Math.min(a, u); b = Math.max(b, u); } } return b > a ? [a, b] : null; };
    for (const z of [zi, zf]) { for (let y = top + 1.4; y < y0 + 5.9; y += 1.2) { const q = span(y); if (q) bx(q[0], y - 0.014, z - 0.012, q[1], y + 0.014, z + 0.012, INK); }
      for (let u = Math.ceil(land / 2.4) * 2.4; u < 9; u += 2.4) { let h = top; for (let y = top + 0.2; y < y0 + 6; y += 0.1) { const q = span(y); if (q && u > q[0] && u < q[1]) h = y; } if (h > top + 0.4) bx(u - 0.014, top + 0.2, z - 0.012, u + 0.014, h, z + 0.012, INK); }
      for (let y = top + 0.8; y < y0 + 5.8; y += 1.2) { const q = span(y); if (q) for (let u = Math.ceil((q[0] + 0.3) / 1.2) * 1.2 - 0.6; u < q[1] - 0.2; u += 1.2) if (u > q[0] + 0.2) bx(u - 0.035, y - 0.035, z - 0.01, u + 0.035, y + 0.035, z + 0.01, DK); } }
    for (let y = top - 1.2; y > SEA; y -= 1.2) { bx(land, y - 0.014, zo - 0.012, u1, y + 0.014, zo + 0.012, INK); bx(u1 - 0.012, y - 0.014, zi, u1 + 0.012, y + 0.014, zo, INK); } for (let u = Math.ceil(land / 2.4) * 2.4; u < u1; u += 2.4) bx(u - 0.014, SEA, zo - 0.012, u + 0.014, top, zo + 0.012, INK);
    /* halatın girdiği çelik boğaz */
    const a = new THREE.Vector3(X(8.6), yc(X(8.6)), s * 10.4), b = new THREE.Vector3(X(10.3), yc(X(10.3)), s * 10.4), d = b.clone().sub(a), l = d.length(), rot = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), one = new THREE.Vector3(1, 1, 1);
    const rod = (f, r, h, c) => { const g = new THREE.CylinderGeometry(r, r, h, 20, 1); pb.add(g, new THREE.Matrix4().compose(a.clone().addScaledVector(d, f), rot, one), c, 0); g.dispose(); }; rod(0.5, 0.56, l, GR); rod(0.42, 0.88, 0.16, DK); rod(0.98, 0.62, 0.2, DK); rod(1.12, 0.45, 0.5, DK);
    /* korkuluk */
    const rail = (ua, za, ub, zb) => { const n = Math.max(1, Math.round(Math.hypot(ub - ua, zb - za) / 1.9)); for (let i = 0; i <= n; i++) { const u = lerp(ua, ub, i / n), z = lerp(za, zb, i / n); bx(u - 0.03, top + 0.2, z - 0.03, u + 0.03, top + 1.28, z + 0.03, GR); } for (const h of [0.5, 0.85, 1.26]) B(pb, X(ua), top + h, s * za, X(ub), top + h, s * zb, h > 1 ? 0.06 : 0.035, GR); };
    rail(land + 0.12, zo - 0.15, u1 - 0.12, zo - 0.15); rail(u1 - 0.12, zf + 0.25, u1 - 0.12, zo - 0.15); rail(land + 0.12, zf + 0.25, land + 0.12, zo - 0.15);
    /* korkuluk duvarının uç babası */
    bx(-0.35, y0 - 0.4, 8.72, 0.35, y0 + 1.42, 9.34, WHT); bx(-0.42, y0 + 1.42, 8.65, 0.42, y0 + 1.54, 9.41, WHT);
    const [x0, x1] = mm(X(land), X(u1)), [z0, z1] = mm(s * zi, s * zo), [q0, q1] = mm(X(land), X(9.6)), [r0, r1] = mm(s * zi, s * zf); addCollider(null, x0, lo, z0, x1, top + 0.2, z1); addCollider(null, q0, top, r0, q1, y0 + (dir > 0 ? 5.6 : 4.6), r1);
  }
  function bridge(K) {
    const { gb, C, L, beam: B, cyl, addCollider, addDot, lamps } = K, pb = gb('kopru', 'props'), wb = gb('kopru', 'w'), H = DECK.hw, WHT = lin('#d7d9d8'), RED = lin('#a8321f'), GR = lin('#7b8389'), DK = lin('#34373a'), wk = [0.94, 0.93, 0.90], PW = [1.5, 1.49, 1.46], yd = (x) => deckY(x), top = DECK.top; const [t1, t2] = DECK.t;
    /* tabliye: yaya yolu, bordür, yan kirişler, alt yüz */
    for (let x = DECK.x0; x < DECK.x1 - 0.1; x += 12) { const x1 = Math.min(DECK.x1, x + 12), a = yd(x), b = yd(x1); addCollider(null, x, Math.min(a, b) - 2.3, -H, x1, Math.min(a, b) - 0.7, H); for (const s of [-1, 1]) {
        const o = s * H, i = s * (W + 1.8), q = (z0, y0, z1, y1, nx, ny, nz, c) => wb.quad(x, a + y0, z0, x1, b + y0, z0, x1, b + y1, z1, x, a + y1, z1, nx, ny, nz, 0, 0, 1, 1, c[0], c[1], c[2], L.CONCRETE);
        if (s > 0) { q(o, 0.16, i, 0.16, 0, 1, 0, wk); q(o, -2.3, o, 0.75, 0, 0, 1, PW); q(o - 0.3, 0.75, o - 0.3, 0.16, 0, 0, -1, PW); q(o, 0.75, o - 0.3, 0.75, 0, 1, 0, PW); q(i, 0.16, i, 0, 0, 0, -1, wk); } else { q(i, 0.16, o, 0.16, 0, 1, 0, wk); wb.quad(x1, b - 2.3, o, x, a - 2.3, o, x, a + 0.75, o, x1, b + 0.75, o, 0, 0, -1, 0, 0, 1, 1, PW[0], PW[1], PW[2], L.CONCRETE); q(o + 0.3, 0.16, o + 0.3, 0.75, 0, 0, 1, PW); q(o + 0.3, 0.75, o, 0.75, 0, 1, 0, PW); q(i, 0, i, 0.16, 0, 0, 1, wk); }
        B(pb, x, a + 1.25, s * (H - 0.15), x1, b + 1.25, s * (H - 0.15), 0.09, GR); B(pb, x, a + 0.7, s * (H - 0.15), x, a + 1.25, s * (H - 0.15), 0.08, GR); }
      pb.quad(x, a - 2.3, -H, x1, b - 2.3, -H, x1, b - 2.3, H, x, a - 2.3, H, 0, -1, 0, 0, 0, 1, 1, GR[0] * 0.6, GR[1] * 0.6, GR[2] * 0.6, 0); for (let k = 0; k < 2; k++) B(pb, x + 3 + k * 6, a - 2.0, -H, x + 3 + k * 6, a - 2.0, H, 0.35, GR); }
    /* kuleler */
    for (const x of DECK.t) { const d = yd(x); pb.box(x - 7, SEA - 12, -16, x + 7, SEA + 2.4, 16, C.concrete); addCollider(null, x - 7, SEA - 12, -16, x + 7, SEA + 2.4, 16); for (const s of [-1, 1]) { const z0 = s * 12.2, z1 = s * 10.4; B(pb, x, SEA + 2, z0, x, top - 6, z1, 3.4, WHT); pb.box(x - 2.1, top - 7, z1 - 2.1, x + 2.1, top, z1 + 2.1, RED, 0, true); addCollider(null, x - 1.8, SEA, Math.min(z0, z1) - 1.8, x + 1.8, top, Math.max(z0, z1) + 1.8); addDot(null, x, top + 1.2, z1, [3.4, 0.25, 0.2], 8, 1.8, s * 0.25 + 0.5); }
      for (const y of [d - 4, d + 26, top - 10]) { pb.box(x - 1.5, y, -10.6, x + 1.5, y + 3, 10.6, WHT, 0, true); if (y > d) addCollider(null, x - 1.5, y, -10.6, x + 1.5, y + 3, 10.6); } for (const s of [-1, 1]) { B(pb, x, d + 29, s * 10.6, x, top - 10, -s * 10.4, 0.7, WHT); } }
    /* ana kablolar ve askılar */
    const yc = (x) => { if (x < t1) return lerp(yd(DECK.x0) + 2.5, top, Math.pow((x - DECK.x0) / (t1 - DECK.x0), 1.35)); if (x > t2) return lerp(yd(DECK.x1) + 2.5, top, Math.pow((DECK.x1 - x) / (DECK.x1 - t2), 1.35)); const m = (t1 + t2) / 2, u = (x - m) / ((t2 - t1) / 2), lo = yd(m) + 4.2; return lerp(lo, top, u * u); };
    for (const s of [-1, 1]) { const zc = s * 10.4, zk = s * (H + 0.5); for (let x = DECK.x0; x < DECK.x1 - 0.1; x += 12) { const x1 = Math.min(DECK.x1, x + 12); if (yc(x) - yd(x) > 3.9 && Math.min(Math.abs(x - t1), Math.abs(x - t2)) > 5) { B(pb, x, yc(x), zc, x, yd(x) + 0.2, zk, 0.13, GR); tube(pb, [[x - 0.32, yc(x - 0.32), zc], [x + 0.32, yc(x + 0.32), zc]], 0.4, 12, GR); pb.box(x - 0.22, yd(x) - 0.25, Math.min(s * (H - 0.1), s * (H + 0.8)), x + 0.22, yd(x) + 0.22, Math.max(s * (H - 0.1), s * (H + 0.8)), GR, 0, true); } addDot(null, x, yc(x) + 0.7, zc, [2.2, 1.9, 1.3], 4.2, 0, 0); }
      for (let x = DECK.x0 + 22; x < DECK.x1; x += 36) lamps.push({ x, z: s * (H - 1.0), yaw: s > 0 ? 0 : Math.PI, y: yd(x) + 0.16 }); const P = []; for (let x = DECK.x0 + 2; x <= DECK.x1 - 1.9; x += (DECK.x1 - DECK.x0 - 4) / 130) P.push([x, yc(x), zc]); tube(pb, P, 0.33, 12, WHT); anchor(K, DECK.x0, 1, s, yc); anchor(K, DECK.x1, -1, s, yc);
      const [z0, z1] = s > 0 ? [W + 1.8, H] : [-H, -W - 1.8]; wb.box(1450, -0.3, z0, DECK.x0 + 0.05, 0.16, z1, wk, L.CONCRETE); wb.box(DECK.x1 - 0.1, yd(DECK.x1) - 0.4, z0, DECK.x1 + 0.02, yd(DECK.x1) + 0.16, z1, wk, L.CONCRETE); }
    /* genleşme derzleri */
    for (const x of [1450.1, DECK.x0 + 0.3, DECK.x1 - 0.3]) { const y = yd(x), h = W + 1.75; pb.box(x - 0.24, y - 0.2, -h, x + 0.24, y + 0.016, h, DK); for (const o of [-0.24, 0.16]) pb.box(x + o, y - 0.1, -h, x + o + 0.08, y + 0.022, h, GR); }
  }

  /* ---------------- başlangıç alanı, rüzgâr santralı, fener, zirve direği ---------------- */
  function village(K) {
    const { gb, C, beam: B, cyl, addCollider, addDot } = K, K0 = lin('#16181a'), WH = lin('#dcdedd');
    /* rüzgâr santralı */
    const tw = gb('dag', 'props'), rg = new GeoBuilder(true); turb = []; for (const [x, z] of [[2790, 250], [2905, 60], [2960, -110], [3050, 210], [2700, 440], [3085, 20]]) { const h = ground(x, z), H = 74; cyl(tw, x, h - 2, z, 2.3, H, WH, 0, 1.3, 18); tw.box(x - 1.7, h + H - 3.6, z - 2.4, x + 1.7, h + H, z + 6.4, WH, 0, true); addCollider(null, x - 2.2, h - 2, z - 2.2, x + 2.2, h + H, z + 2.2); addDot(null, x, h + H + 1, z + 3, [3.4, 0.25, 0.2], 7, 2.4, 0.2); turb.push({ x, y: h + H - 1.8, z: z - 3.6, a: x * 0.7, w: 0.9 + (x % 7) * 0.05 }); }
    rg.add(new THREE.SphereGeometry(1.5, 14, 10), mat4(0, 0, 0), WH); for (let k = 0; k < 3; k++) { const m = new THREE.Matrix4().makeRotationZ(k / 3 * TAU), v0 = rg.n; const BL = [[0, 1.2, 0.9], [4, 2.7, 0.55], [14, 2.0, 0.32], [28, 1.2, 0.18], [37, 0.35, 0.08]]; for (let q = 0; q < BL.length - 1; q++) { const A = BL[q], C2 = BL[q + 1]; for (const s of [-1, 1]) { const z = s; rg.quad(-A[1] * 0.35, A[0], z * A[2] * 0.5, A[1] * 0.65, A[0], 0, C2[1] * 0.65, C2[0], 0, -C2[1] * 0.35, C2[0], z * C2[2] * 0.5, 0, 0, z, 0, 0, 1, 1, WH[0], WH[1], WH[2], 0); } } const v = new THREE.Vector3(); for (let i = v0; i < rg.n; i++) { v.set(rg.pos[i * 3], rg.pos[i * 3 + 1], rg.pos[i * 3 + 2]).applyMatrix4(m); rg.pos[i * 3] = v.x; rg.pos[i * 3 + 1] = v.y; rg.pos[i * 3 + 2] = v.z; } }
    rotors = new THREE.InstancedMesh(rg.build(false), Gfx.std({ vertexColors: true, roughness: 0.45, metalness: 0.05, side: THREE.DoubleSide }, { env: true }), turb.length); rotors.frustumCulled = false; rotors.castShadow = false; K.group.add(rotors);
    /* deniz feneri ve zirve direği */
    { const x = 3075, z = -1265; let h = ground(x, z); if (h < SEA + 2) h = SEA + 2; const fb = tw; fb.box(x - 6, h - 6, z - 6, x + 6, h + 0.6, z + 6, C.concrete); for (let k = 0; k < 6; k++) cyl(fb, x, h + 0.6 + k * 4.2, z, 3.1 - k * 0.22, 4.2, k % 2 ? lin('#b5281a') : WH, 0, 2.9 - k * 0.22, 22); cyl(fb, x, h + 25.8, z, 2.7, 0.5, K0, 0, 2.7, 22); cyl(fb, x, h + 26.3, z, 1.3, 2.6, C.glassWarm, 1, 1.3, 16); cyl(fb, x, h + 28.9, z, 2.0, 1.6, lin('#b5281a'), 0, 0.2, 18); addCollider(null, x - 3, h - 2, z - 3, x + 3, h + 30, z + 3); fb.box(x + 7, h - 4, z - 4, x + 15, h + 3.4, z + 4, WH); fb.add(new THREE.ConeGeometry(7.2, 3, 4), mat4(x + 11, h + 4.9, z, 0, Math.PI / 4, 0), lin('#8e3527')); beam = { x, y: h + 27.6, z, m: null };
      const bg = new THREE.ConeGeometry(16, 320, 20, 1, true); bg.translate(0, -160, 0); bg.rotateX(-Math.PI / 2); const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: 0 } }, vertexShader: 'varying float vL; varying vec3 vN, vV; void main() { vL = -position.z / 320.0; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }', fragmentShader: 'uniform float k; varying float vL; varying vec3 vN, vV; void main() { float e = pow(abs(dot(normalize(vN), normalize(vV))), 2.0); gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * k * e * pow(clamp(1.0 - vL, 0.0, 1.0), 1.6), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }); beam.m = new THREE.Mesh(bg, bm); beam.m.position.set(x, beam.y, z); beam.m.renderOrder = 18; beam.m.frustumCulled = false; K.group.add(beam.m); }
    { let bx = 0, bz = 0, bh = -1; for (let i = 0; i < NX * NZ; i++) if (G[i] > bh) { bh = G[i]; bx = X0 + (i % NX) * ST; bz = Z0 + Math.floor(i / NX) * ST; } props = { x: bx, y: bh, z: bz }; const r = 1.5; for (let k = 0; k < 9; k++) { const y0 = bh - 1 + k * 5, y1 = y0 + 5, a0 = r * (1 - k / 11), a1 = r * (1 - (k + 1) / 11), c = k % 2 ? WH : lin('#b23a28'); for (let q = 0; q < 4; q++) { const u = q / 4 * TAU + 0.78, v = (q + 1) / 4 * TAU + 0.78; B(tw, bx + Math.cos(u) * a0, y0, bz + Math.sin(u) * a0, bx + Math.cos(u) * a1, y1, bz + Math.sin(u) * a1, 0.16, c); B(tw, bx + Math.cos(u) * a0, y0, bz + Math.sin(u) * a0, bx + Math.cos(v) * a1, y1, bz + Math.sin(v) * a1, 0.09, c); } } addDot(null, bx, bh + 45, bz, [3.6, 0.25, 0.2], 11, 1.4, 0); }
  }

  /* ---------------- her kare ---------------- */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
  function update(dt) {
    if (!group) return; t0 += dt; if (typeof Trackside !== 'undefined') Trackside.update(dt); const c = Gfx.camera.position, lim = Gfx.lite ? 700 : 1500; for (const k of chunks) { const d = Math.hypot(c.x - k.x, c.z - k.z), g = d < lim ? k.g : k.gc; if (k.m.geometry !== g) k.m.geometry = g; }
    if (rotors && Math.hypot(c.x - 2900, c.z - 150) < 5200) { turb.forEach((t, i) => { _e.set(0, 0, t.a + t0 * t.w); _q.setFromEuler(_e); _p.set(t.x, t.y, t.z); rotors.setMatrixAt(i, _m.compose(_p, _q, _s)); }); rotors.instanceMatrix.needsUpdate = true; }
    if (beam) { const n = Sky.st.night; beam.m.visible = n > 0.05; beam.m.rotation.y = t0 * 0.55; beam.m.material.uniforms.k.value = 0.16 * n; }
  }
  /* Korkuluk ve köprü kenarı: merkezden dışarı taşan aracı içeri iter (Forms.pushOut biçiminde) */
  const PO = { nx: 0, ny: 0, nz: 0, d: 0, b: null };
  function push(x, y, z, r) {
    if (x < 1450 || !main) return null; if (inDeck(x, z) || (x < DECK.x1 && Math.abs(z) < DECK.hw + r && x > DECK.x0)) { const h = deckY(x); if (y > h - 1.5 && y < h + 2.2) { const o = Math.abs(z) + r - (DECK.hw - 0.3); if (o > 0) { PO.nx = 0; PO.ny = 0; PO.nz = -Math.sign(z); PO.d = o; return PO; } } return null; }
    if (x < X0) return null; const q = near(main, x, z, Q); if (!q) return null; const s = q.d > 0 ? 1 : 0; if (!main.rail[s][q.i] || y > q.h + 2.1) return null; const o = Math.abs(q.d) + r - RAIL; if (o <= 0 || o > r + 1.4) return null; const g = q.d > 0 ? 1 : -1; PO.nx = q.tz * g; PO.ny = 0; PO.nz = -q.tx * g; PO.d = o; return PO;
  }
  /* Harita: kıyı çizgisi ve yol (Dash ve etkinlik haritası için) */
  let outline = null;
  function map(g, road, coast) {
    if (!main) return; if (!outline) { outline = []; for (let i = 0; i < 160; i++) { const a = i / 160 * TAU; let r = 1900; while (r > 100 && ground(CX + Math.cos(a) * r * 0.86, CZ + Math.sin(a) * r) < SEA + 0.3) r -= 12; outline.push([CX + Math.cos(a) * r * 0.86, CZ + Math.sin(a) * r]); } }
    if (coast) { g.fillStyle = coast; g.beginPath(); outline.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); g.fillRect(DECK.x0, -9, DECK.x1 - DECK.x0 + 40, 18); }
    if (road) { g.strokeStyle = road; g.lineWidth = 16; g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < main.n; i += 3) i ? g.lineTo(main.x[i], main.z[i]) : g.moveTo(main.x[i], main.z[i]); g.closePath(); g.stroke(); g.beginPath(); g.moveTo(link.x[0], link.z[0]); g.lineTo(link.x[link.n - 1], link.z[link.n - 1]); g.stroke(); }
  }
  /* 1 asfalt, 2 çakıl/toprak, 3 çim-kar; 0: ada dışı */
  function surface(x, z) { if (x < 1452 || !main) return 0; if (x < DECK.x1) return Math.abs(z) < DECK.hw ? 1 : 3; let q = near(main, x, z, Q); if (q && Math.abs(q.d) < W + 0.9) return 1; const g = q && Math.abs(q.d) < W + 3; if (x < 2330 && Math.abs(z) < 30) { q = near(link, x, z, Q); if (q && Math.abs(q.d) < W + 0.9) return 1; } return g ? 2 : 3; }
  /* Çevredeki en yüksek yer (düşman uçakları ve kamera için) */
  function top(x, z, r) { if (x < 1452) return 0; let m = 0; const s = Math.max(1, Math.ceil(r / 60)); for (let j = -s; j <= s; j++) for (let i = -s; i <= s; i++) { const h = ground(x + i / s * r, z + j / s * r); if (h > m) m = h; } if (x < DECK.x1 && Math.abs(z) < 30 + r) m = Math.max(m, DECK.top); return m; }
  function nearRoad(x, z) { if (!main || x < 1500) return null; const q = nearQ(x, z), i = q.i; return { x: main.x[i] - main.tz[i] * 2.4, z: main.z[i] + main.tx[i] * 2.4, y: main.y[i], yaw: Math.atan2(-main.tx[i], -main.tz[i]), s: q.s }; }
  const nearQ = (x, z) => { let q = near(main, x, z, Q); if (q) return q; let b = 0, bd = 1e12; for (let i = 0; i < main.n; i += 3) { const d = (main.x[i] - x) ** 2 + (main.z[i] - z) ** 2; if (d < bd) { bd = d; b = i; } } return near(main, main.x[b], main.z[b], Q); };
  return { build, dispose, update, height, slope, push, map, near, nearRoad, nearQ, surface, top, makePath, ground, ready, inDeck, deckY, W, RAIL, X0, X1, Z0, Z1, SEA, DECK, get main() { return main; }, get link() { return link; }, get tex() { ready(); return hTex; }, get peak() { return props; }, get G() { return G; }, get D() { return D; } };
})();
