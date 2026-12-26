'use strict';
/* AĞÖREN: dokumacı kahraman. Sırtındaki makaradan ışıktan ip salar; binalara tutunup sallanır, duvarda koşar, ipiyle araçları savurur.
   Kapüşon, ışıktan iki gözü olan maske, kilim desenli atkı ve etek uçları. Gövdesi Insan'dan, duruşu ters kinematikten */

const Agoren = (() => {
  const I = Insan, { B, J, AD, FD, PN, WD, AO, FO, FS } = I, { mt, C } = Veh, { beam, ball } = Prim, RX = Math.PI / 2;
  const V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  /* kostümler: ana, koyu, vurgu, açık, deri, ışık */
  const SUITS = [
    ['PETROL', ['#0f4c57', '#0a1c22', '#e0702a', '#e6d3ac', '#231a16', '#ffa53a']], ['GECE', ['#1d2230', '#0a0c12', '#3f7fd6', '#b8c8dc', '#15161a', '#6fd0ff']], ['ZÜMRÜT', ['#12573c', '#0a2119', '#d8a92c', '#efe3bd', '#2a1e12', '#b8ff5c']], ['HARDAL', ['#b8801c', '#2b1d10', '#1d6c74', '#f0e0b6', '#33200f', '#7dfff0']],
    ['LEYLAK', ['#5b3f86', '#1a1228', '#e9a13a', '#ece0f2', '#20151f', '#ff9df2']], ['KAR', ['#c9d2d6', '#39444c', '#d1552c', '#f3f1ea', '#2c2a2b', '#ffd27a']], ['KİREMİT', ['#8c3a24', '#24130f', '#d9b169', '#f0dcb8', '#1f1411', '#ffe08a']], ['ÇELİK', ['#46525c', '#14181c', '#c5cdd2', '#eef2f4', '#1b1c1f', '#ff6f4a']]
  ];
  const cols = (i) => SUITS[i][1].map(lin);
  const GL = []; const glow = (i) => GL[i = SUITS[i] ? i : 0] || (GL[i] = new THREE.Color().fromArray(lin(SUITS[i][1][5])));
  /* Kostüm düğmesinin resmi: kapüşonlu büst, arkasında kilim kuşağı ve ışık telleri */
  function badge(k, w, h) {
    const c = makeCanvas(w, h), g = c.getContext('2d'), C = SUITS[k][1], s = h / 68, X = w * 0.36, P = (f, col) => { g.fillStyle = col; g.beginPath(); f(); g.fill(); }; const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#23282d'); b.addColorStop(1, C[1]); g.fillStyle = b; g.fillRect(0, 0, w, h);
    const bw = 34 * s, bx = w - bw - 8 * s; g.fillStyle = C[2]; g.fillRect(bx, 0, bw, h); for (let i = -1; i < 4; i++) { const y = i * 23 * s + 6 * s, m = bx + bw / 2, D = (r, q, col) => P(() => { g.moveTo(m, y - q); g.lineTo(m + r, y); g.lineTo(m, y + q); g.lineTo(m - r, y); }, col); D(15 * s, 11 * s, C[1]); D(11 * s, 8 * s, C[0]); D(6.5 * s, 4.6 * s, C[3]); D(2.6 * s, 1.9 * s, C[5]); } g.fillStyle = C[1]; g.fillRect(bx - 3 * s, 0, 3 * s, h); g.fillRect(bx + bw, 0, 3 * s, h);
    g.strokeStyle = C[5]; g.globalAlpha = 0.55; g.lineWidth = 1.1 * s; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(bx - 4 * s, (4 + i * 7) * s); g.lineTo(X, 34 * s); g.stroke(); } g.globalAlpha = 1;
    P(() => { g.moveTo(X - 41 * s, h); g.quadraticCurveTo(X - 38 * s, 50 * s, X - 14 * s, 47 * s); g.lineTo(X + 14 * s, 47 * s); g.quadraticCurveTo(X + 38 * s, 50 * s, X + 41 * s, h); }, C[0]); P(() => { g.moveTo(X - 9 * s, 50 * s); g.lineTo(X + 9 * s, 50 * s); g.lineTo(X + 5 * s, h); g.lineTo(X - 5 * s, h); }, C[1]);
    P(() => { g.moveTo(X, 3 * s); g.bezierCurveTo(X + 25 * s, 6 * s, X + 20 * s, 32 * s, X + 21 * s, 47 * s); g.lineTo(X - 21 * s, 47 * s); g.bezierCurveTo(X - 20 * s, 32 * s, X - 25 * s, 6 * s, X, 3 * s); }, C[2]); P(() => g.ellipse(X, 28 * s, 12.5 * s, 18 * s, 0, 0, TAU), C[1]); P(() => g.ellipse(X, 49 * s, 25 * s, 8.5 * s, 0, 0, TAU), C[2]); g.strokeStyle = C[1]; g.lineWidth = 1.4 * s; g.beginPath(); g.ellipse(X, 46.5 * s, 21 * s, 6 * s, 0, 0.25, Math.PI - 0.25); g.stroke();
    g.shadowColor = C[5]; g.shadowBlur = 7 * s; for (const e of [-1, 1]) P(() => { g.moveTo(X + e * 1.8 * s, 27.5 * s); g.quadraticCurveTo(X + e * 5.5 * s, 22.5 * s, X + e * 11.5 * s, 23 * s); g.quadraticCurveTo(X + e * 8.5 * s, 30.5 * s, X + e * 1.8 * s, 27.5 * s); }, C[5]); return c;
  }

  /* ---------------- kumaş ---------------- */
  const CODE = `
    float ph; kR = 0.78; if (uKs.w > 0.5 && ((zn > 1.5 && zn < 3.5) || (zn < 0.5 && a < 0.13 && p.y > 1.44))) discard;      // içerden bakışta baş ve boyun çizilmez
    if (zn < 0.5) {                                                            // tulum
      vec2 at = armT(p, ph); kC = uKo0; kW = vec4(0.0, 0.0, 1500.0, 0.00022); kR = 0.72;
      if (at.y < 0.074 && at.x > -0.012) {
        float u = ph * 0.05, r = at.x - 0.135, cl = kL(u, 0.007); kW.xy = vec2(u, at.x); kU = kE(0.034 - abs(r)); kQ = vec3(ph * 0.955, r / 0.068 + 0.5, 19.0); kN = kL(abs(r) - 0.036, 0.003);
        kC = mix(mix(kC, uKo1, kE(abs(ph) - 2.0, 20.0)), uKo1, cl); kH -= 0.0012 * kL(abs(ph) - 2.0, 0.035, 20.0) + 0.0016 * cl - 0.0016 * kU; kG += uKo5 * uKs.x * (1.5 + uKs.z * 3.0) * kL(u, 0.0024) * (1.0 - kU) * step(0.02, at.x);
      } else if (p.y > 1.0) {
        float back = step(0.0, p.z), vr = 0.022 + 0.115 * smoothstep(1.06, 1.44, p.y), an = atan(p.x, back > 0.5 ? p.z : -p.z) * 0.15, sd = abs(p.z - 0.008), lo = step(p.y, 1.4); kW.xy = vec2(an, p.y);
        float pan = kE(vr - a) * (1.0 - back), side = kE(0.046 - sd) * lo * step(0.07, a); kC = mix(kC, uKo1, max(pan, side)); kC = mix(kC, uKo3, pan * 0.55 * kL(fract(p.x * 110.0) - 0.5, 0.1, 110.0) * (1.0 - smoothstep(0.2, 0.7, kF * 110.0)));
        float yb = p.y - (1.365 + 0.2 * a) + back * 0.02; kU = kE(0.03 - abs(yb)); kQ = vec3(an / 0.06, yb / 0.06 + 0.5, 16.7); kN = kL(abs(yb) - 0.032, 0.003);
        float gl = back > 0.5 ? kL(p.y > 1.385 ? a - (0.075 + 0.5 * max(0.0, p.y - 1.40)) : a - 0.105, 0.0024) * (p.y > 1.385 ? step(0.032, yb) : step(p.y, 1.3)) : kL(a - vr, 0.0024) * step(yb, -0.032); kG += uKo5 * uKs.x * (1.4 + uKs.z * 2.0) * gl * (1.0 - kU); kH += 0.0016 * kU - 0.0014 * gl - 0.0012 * kL(sd - 0.046, 0.0025) * lo;
      } else {
        float ang = atan(p.z, a - 0.1), g = abs(ang), lim = 1.2 + 1.7 * smoothstep(0.80, 1.0, p.y), up = step(0.5, p.y); kW.xy = vec2(ang * 0.07, p.y); kC = mix(uKo1, uKo0, kE(lim - g, 14.0));
        kU = kE(0.45 - g, 14.0) * up; kQ = vec3(ang / 0.9 + 0.5, p.y / 0.062, 16.0); kA = uKo0 * 0.7; kD = uKo2; kN = kL(0.45 - g, 0.07, 14.0); kG += uKo5 * uKs.x * 1.3 * kL(0.45 - g, 0.026, 14.0) * up; kH += 0.0012 * kU - 0.0014 * kL(g - lim, 0.02, 14.0);
      }
    } else if (zn < 1.5) {                                                     // deri: eldiven, çizme, kemer
      kC = uKo4; kR = 0.58; vec3 gq = p * 640.0; gq = sin(gq + sin(gq.yzx * vec3(0.7, 0.8, 0.6)) * 1.3); float g = gq.x * gq.y * gq.z * (1.0 - smoothstep(0.0012, 0.0035, kF * 1.3)); kH += g * 0.0001; kC *= 1.0 + 0.1 * g;
      if (p.y < 0.6) { float an = atan(p.x - sign(p.x) * 0.116, -(p.z - 0.015)) * 0.016; vec2 w = abs(fract(vec2(p.y - an, p.y + an) / 0.055) - 0.5) * 0.055; float on = step(0.13, p.y) * step(p.y, 0.375), k1 = kE(0.0045 - w.x) * on, k2 = kE(0.0045 - w.y) * on, k = max(k1, k2); kC = mix(mix(kC, uKo2 * 0.8, k1), uKo2, k2); kH += 0.0022 * k; kR = mix(kR, 0.8, k); }
      else { vec2 ft = foreT(p, ph); float cu = kE(0.012 - abs(ft.x - 0.078)), kn = kL(abs(ft.x - 0.303) - 0.042, 0.0014); kC = mix(kC, uKo2, cu) * (1.0 - 0.4 * kn); kH += 0.0015 * cu - 0.001 * kn; kG += uKo5 * uKs.x * (1.4 + 4.0 * uKs.z) * kL(ph * 0.042, 0.0022) * step(0.092, ft.x) * step(ft.x, 0.2); }
    } else if (zn < 2.5) {                                                     // kapüşon ve atkı
      kC = uKo2; float an = atan(p.x, -(p.z - 0.01)); kW = vec4(an * 0.12, p.y, 1100.0, 0.00016); kR = 0.86;
      if (p.y > 1.612) { vec3 ho = (p - vec3(0.0, 1.682, -0.15)) / vec3(0.083, 0.115, 0.1); float rim = (length(ho) - 1.0) * 0.095 - 0.033, sm = kL(p.x, 0.0016); kU = kE(-rim); kQ = vec3(atan(ho.x, ho.y) * 2.92 + 0.5, rim / 0.036 + 0.917, 27.8); kA = uKo0; kN = kL(rim, 0.0025); kH += 0.001 * kU - 0.0012 * sm; kV = 1.0 - 0.35 * sm; if (p.z > -0.06 && a < 0.092 && p.y < 1.82 && dot(vNormal, vViewPosition) < 0.0) kV = 0.2; }
      else { float fo = p.y * 144.0 + sin(an * 3.0) * 1.92; kH += 0.0016 * sin(fo); kC *= 0.86 - 0.14 * sin(fo + 1.2); }
    } else if (zn < 3.5) {                                                     // maske: mekik biçimli iki ışık göz, dış ucundan kapüşona uzanan ışık teli, yanakta havalık
      float u = (a - 0.0345) / 0.0245, y = p.y - 1.7165 - 0.24 * (a - 0.0345), uu = max(0.0, 1.0 - u * u), h = y > 0.0 ? 0.0085 * uu : 0.0125 * uu * (1.0 + 0.35 * u), d = max(abs(y) - h, (abs(u) - 1.0) * 0.02), on = step(p.z, -0.01), cx = a - 0.041 + 0.5 * (p.y - 1.652);
      float th = kL(fract(cx * 105.0) - 0.5, 0.2, 105.0) * step(abs(cx), 0.0142) * kE(0.011 - abs(p.y - 1.652)), sm = kL(a - 0.034 - 0.22 * max(0.0, 1.70 - p.y), 0.0013) * step(p.y, 1.694); kR = 0.24; kM = 0.35;
      kC = uKo1 * 0.7 * (1.0 - on * max(kE(0.006 - d), max(0.8 * th, 0.5 * sm))); kH -= on * (0.004 * smoothstep(0.004, -0.003, d) + 0.002 * th + 0.0012 * sm); kG += uKo5 * uKs.x * on * ((3.2 + uKs.z * 2.0) * kE(-d) * (0.85 + 0.15 * sin(p.x * 300.0 + uKs.y * 3.0)) + 1.5 * kL(y, 0.0013) * step(0.059, a) * step(a, 0.088));
    } else if (zn < 4.5) { kC = uKo1; kR = 0.4; kM = 0.3; }                      // dizlik, omuzluk: sert kalıp
    else if (zn < 5.5) { kR = 0.75; kC = p.y > 0.012 && p.y < 0.022 ? uKo2 : uKo1 * (0.8 - 0.32 * kL(fract(p.z * 34.0) - 0.5, 0.12, 34.0) * step(p.y, 0.02)); }      // taban
    else if (zn < 6.5) {                                                       // atkı ucu: aralıklı kilim bantları, saçak
      float r = (fract(p.y / 0.29) - 0.72) * 0.29, ed = kL(a - 0.0387 - 0.01355 * p.z, 0.0022); kC = mix(uKo2, uKo3, ed); kW = vec4(p.xy, 1100.0, 0.0002); kR = 0.86;
      if (p.z > 0.93) { if (abs(fract(p.x * 62.0) - 0.5) > 0.27) discard; kC = mix(uKo2, uKo3, 0.35); } else { kU = kE(0.034 - abs(r)) * (1.0 - ed); kQ = vec3(p.x / 0.05 + 0.5, r / 0.068 + 0.5, 20.0); kA = uKo0; kN = kL(abs(r) - 0.037, 0.0028) * (1.0 - ed); }
    } else {                                                                   // etek ucu: koyu kumaş, alt kenarı kilim
      float L = p.z, hm = kE(L - 0.975, 2.7); kC = mix(uKo0 * 0.8, uKo2, hm); kW = vec4(p.xy, 1100.0, 0.0002); kR = 0.84; kU = kE(L - 0.8, 2.7); kQ = vec3(p.x / 0.045 + 0.5, (L - 0.8) / 0.2, 22.0); kN = kL(L - 0.8, 0.012, 2.7); kG += uKo5 * uKs.x * 0.9 * kL(a - 0.045 - 0.0072 * L, 0.002) * (1.0 - kU); kU *= 1.0 - hm;
    }
  `;

  /* ---------------- gövde ---------------- */
  /* q: ayrıntı (1 tam; telefonda daha iri göz) */
  function* form(q) {
    const S = new I.Skin(), Lx = (s, x0, x1) => (s < 0 ? [-x1, -x0] : [x0, x1]), fo = (s, k, w, p) => { const r = [0, 1, 2].map(i => J.fa[i] + FD[i] * k + (w || 0) * WD[i] + (p || 0) * PN[i]); return [r[0] * s, r[1], r[2]]; };
    const body = I.body(new I.Clay()), glove = {}, boots = {}; { const s = 1, n = 'R';
      const g = glove[n] = new I.Clay(); g.cone(fo(s, 0.07), fo(s, 0.12), 0.049, 0.0475, 'fa' + n, 0.01).cone(fo(s, 0.12), fo(s, 0.235), 0.0475, 0.034, 'fa' + n, 0.02); I.hand(g, s, n, 0.0012); for (const w of [-0.03, -0.01, 0.01, 0.03]) g.ball([0, 1, 2].map(i => (J.ha[i] + FD[i] * 0.09 + WD[i] * w - PN[i] * 0.014) * (i ? 1 : s)), 0.0115, 'ha' + n, 0.006);
      const b = boots[n] = new I.Clay(); I.boot(b, s, n, 0.41, 0.003); b.ring([0.114 * s, 0.415, 0.012], [0.058, 0.058], [0.009, 0.014], 'sh' + n, 0.008);
    }
    /* baş: maske */
    const m = new I.Clay(); m.ball([0, 1.722, -0.008], [0.077, 0.1, 0.095], 'head').ball([0, 1.66, -0.042], [0.05, 0.062, 0.056], 'head', 0.05).ball([0, 1.7, -0.07], [0.05, 0.05, 0.036], 'head', 0.03).cone([0, 1.7, -0.1], [0, 1.655, -0.103], 0.008, 0.013, 'head', 0.028).ball([0, 1.622, -0.072], [0.024, 0.02, 0.022], 'head', 0.03); for (const s of [-1, 1]) m.ball([0.048 * s, 1.672, -0.058], [0.02, 0.03, 0.03], 'head', 0.03);
    /* kapüşon: kalın kabuk; önü açık, arkada sarkan uç */
    const h = new I.Clay(); h.ball([0, 1.728, -0.004], [0.101, 0.12, 0.128], 'head').ball([0, 1.765, 0.072], [0.05, 0.05, 0.066], 'head', 0.05).cone([0, 1.735, 0.115], [0, 1.655, 0.158], 0.04, 0.014, { head: 0.75, chest: 0.25 }, 0.05).cone([0, 1.63, 0.026], [0, 1.535, 0.032], 0.071, 0.1, 'tor', 0.05); for (const s of [-1, 1]) h.cone([0.074 * s, 1.67, -0.03], [0.078 * s, 1.555, -0.034], 0.026, 0.03, 'tor', 0.04);
    h.ball([0, 1.721, -0.018], [0.0845, 0.107, 0.114], 'head', 0.012, null, { cut: true }).ball([0, 1.682, -0.15], [0.083, 0.115, 0.1], 'head', 0.014, null, { cut: true }).cone([0, 1.63, -0.02], [0, 1.5, 0.0], 0.074, 0.08, 'head', 0.01, { cut: true });
    /* atkı: boyuna iki tur dolanmış, önde kıvrım */
    const k = new I.Clay(); k.ring([0, 1.578, 0.01], [0.087, 0.088], [0.041, 0.031], 'tor', 0.02, [-0.2, 0, 0.05]).ring([0, 1.538, 0.008], [0.096, 0.098], [0.038, 0.03], 'tor', 0.012, [-0.24, 0, 0.1]).ring([0, 1.505, 0.012], [0.108, 0.104], [0.037, 0.031], 'tor', 0.014, [-0.3, 0, -0.06]).ball([0.01, 1.455, -0.108], [0.064, 0.04, 0.03], 'chest', 0.03, [0.35, 0, 0]).ball([0, 1.51, 0.118], [0.062, 0.036, 0.034], 'chest', 0.03);
    yield* I.mesh(S, body, [-0.6, 0.3, -0.24, 0.6, 1.66, 0.24], 0.0145 * q, 100, { half: true, under: [[glove.R, 0.006], [boots.R, 0.006], [k, 0.012]] });
    { const s = 1, n = 'R', n0 = S.n, i0 = S.idx.length, x = Lx(s, 0.36, 0.70); yield* I.mesh(S, glove[n], [x[0], 0.88, -0.24, x[1], 1.24, 0.1], 0.0068 * q, 101); const y = Lx(s, 0.02, 0.24); yield* I.mesh(S, boots[n], [y[0], 0.01, -0.27, y[1], 0.47, 0.15], 0.0102 * q, 101, { soft: 0.01 }); I.sole(S, s, n, [0.02, 0.02, 0.02], [0.8, 0], 105);
      const d = new I.Clay(); d.ball([0.112 * s, 0.512, -0.052], [0.05, 0.068, 0.034], { ['sh' + n]: 0.62, ['th' + n]: 0.38 }).ball([0.112 * s, 0.512, -0.066], [0.022, 0.05, 0.03], { ['sh' + n]: 0.62, ['th' + n]: 0.38 }, 0.016); const z = Lx(s, 0.05, 0.175); yield* I.mesh(S, d, [z[0], 0.43, -0.12, z[1], 0.6, 0.0], 0.0098 * q, 104, { under: [[body, 0.006]] }); S.mirror(n0, i0);
    }
    yield* I.mesh(S, m, [-0.1, 1.58, -0.14, 0.1, 1.84, 0.12], 0.0076 * q, 103, { half: true, under: [[h, 0.004]] }); yield* I.mesh(S, h, [-0.16, 1.44, -0.16, 0.16, 1.9, 0.22], 0.0096 * Math.min(q, 1.05), 102, { half: true, under: [[k, 0.01], [body, 0.012]] }); yield* I.mesh(S, k, [-0.18, 1.36, -0.19, 0.18, 1.68, 0.19], 0.0098 * q, 102, { soft: 0.02 });
    yield; hard(S, fo); yield; return S.build();
  }
  /* Derinin kurulması yarım saniyelik iştir: prep(q, ms) her çağrıda en çok ms sürer, bitince true döner. skin beklemez, kalanı o an bitirir */
  let job = null, geo = null;
  function prep(q, ms) { if (geo) return true; if (!job) job = form(q || 1); const t = performance.now(); for (;;) { const r = job.next(); if (r.done) { geo = r.value; job = null; return true; } if (performance.now() - t > ms) return false; } }
  function skin(q) { prep(q, 1e9); const g = geo; geo = null; return g; }
  /* ---------------- sert parçalar ---------------- */
  const EX = [['reel', 'chest', [0, 1.36, 0.158], [0, 0, 1]], ['spL', 'faL', null, [-FO[0], FO[1], FO[2]]], ['spR', 'faR', null, FO]], SPK = 0.152, SPO = 0.052;      // dönen makaralar
  EX[1][2] = [0, 1, 2].map(i => (J.fa[i] + FD[i] * SPK + FO[i] * SPO) * (i ? 1 : -1)); EX[2][2] = [0, 1, 2].map(i => J.fa[i] + FD[i] * SPK + FO[i] * SPO);
  const DM = lin('#1b2024'), MT = lin('#8d9498'), BR = lin('#a87a3c'), WD2 = lin('#6a3f22');
  function hard(S, fo) {
    const cyl = (r0, r1, h, n, open) => new THREE.CylinderGeometry(r0, r1, h, n || 28, 1, !!open), tor = (R, r, n, k) => new THREE.TorusGeometry(R, r, k || 8, n || 32);
    /* sırt makarası: yuva + dönen çark */
    let g = new GeoBuilder(true); mt(g, 0.42, 0.75, () => { g.add(cyl(0.092, 0.104, 0.03), mat4(0, 1.36, 0.128, RX), DM); g.add(tor(0.098, 0.009), mat4(0, 1.36, 0.146), MT); for (const s of [-1, 1]) { g.add(new THREE.BoxGeometry(0.03, 0.03, 0.05), mat4(s * 0.083, 1.443, 0.128, 0, 0, s * -0.78), DM); g.add(new THREE.BoxGeometry(0.022, 0.09, 0.012), mat4(s * 0.1, 1.29, 0.12, 0, 0, s * 0.5), DM); } }); S.rigid(g, 'chest');
    g = new GeoBuilder(true); const rl = (R, x) => { mt(g, 0.3, 0.85, () => { g.add(cyl(R * 0.3, R * 0.3, x * 1.9, 20), mat4(0, 0, 0, RX), MT); g.add(tor(R, R * 0.055, 34, 7), mat4(0, 0, x * 0.8), MT); for (let i = 0; i < 3; i++) g.add(new THREE.BoxGeometry(R * 1.96, R * 0.13, x * 0.22), mat4(0, 0, x * 0.86, 0, 0, i / 3 * Math.PI), DM); }); mt(g, 0.5, 0, () => { for (let i = 0; i < 4; i++) g.add(tor(R * (0.46 + i * 0.13), R * 0.068, 30, 6), mat4(0, 0, x * 0.35), lin('#40210a'), 51.0 + (i % 2) * 0.5); }); mt(g, 0.25, 0.9, () => g.add(new THREE.CylinderGeometry(R * 0.16, R * 0.2, x * 0.5, 6), mat4(0, 0, x * 1.15, RX), BR)); };
    rl(0.09, 0.028); S.rigid(offs(g, EX[0][2]), 'reel');
    for (const [s, n] of [[-1, 'L'], [1, 'R']]) {
      const c = EX[s < 0 ? 1 : 2][2], O = [FO[0] * s, FO[1], FO[2]], D = [FD[0] * s, FD[1], FD[2]], m = new THREE.Matrix4().makeBasis(V(...I.cross(D, O)), V(...D), V(...O));
      g = new GeoBuilder(true); mt(g, 0.42, 0.75, () => { g.add(cyl(0.03, 0.036, 0.02, 20), mat4(0, 0, -0.016, RX), DM); g.add(new THREE.BoxGeometry(0.03, 0.1, 0.012), mat4(0, 0.02, -0.014), DM); g.add(cyl(0.006, 0.009, 0.05, 10), mat4(0, 0.072, -0.006), MT); }); g.add(tor(0.0095, 0.003, 12, 6), mat4(0, 0.098, -0.006, RX), lin('#40210a'), 52); S.rigid(offs(g, c, m), 'fa' + n);
      g = new GeoBuilder(true); rl(0.034, 0.013); S.rigid(offs(g, c, m), 'sp' + n);
      /* uyluk kılıfında mekik */
      g = new GeoBuilder(true); mt(g, 0.55, 0.1, () => { g.add(new THREE.BoxGeometry(0.018, 0.15, 0.062), mat4(0, 0, 0), lin('#1c1613')); g.add(new THREE.BoxGeometry(0.03, 0.022, 0.075), mat4(0, 0.035, 0), DM); g.add(new THREE.BoxGeometry(0.03, 0.018, 0.075), mat4(0, -0.04, 0), DM); }); mt(g, 0.35, 0.1, () => g.add(new THREE.SphereGeometry(0.02, 14, 10), mat4(s * 0.012, 0.022, 0, 0, 0, 0, 0.8, 5.2, 1.1), WD2)); mt(g, 0.25, 0.9, () => { g.add(new THREE.ConeGeometry(0.0085, 0.03, 12), mat4(s * 0.012, 0.133, 0), BR); }); g.add(new THREE.BoxGeometry(0.006, 0.06, 0.012), mat4(s * 0.0285, 0.03, 0), lin('#40210a'), 51.4); S.rigid(offs(g, [0.183 * s, 0.76, -0.004], mat4(0, 0, 0, 0.12, 0, s * -0.06)), 'th' + n);
    }
    /* kemer: baklava toka, keseler */
    g = new GeoBuilder(true); const R = 40, rx = 0.146, rz = 0.108; for (let i = 0; i < R; i++) for (let j = 0; j < 3; j++) { const a0 = i / R * TAU, a1 = (i + 1) / R * TAU, y = [[0.985, 0], [0.99, 0.006], [1.028, 0.006], [1.033, 0]], P = (a, q) => [Math.sin(a) * (rx + q[1]), q[0] + 0.012 * Math.cos(a), Math.cos(a) * (rz + q[1]) + 0.002], n = (a) => [Math.sin(a), 0, Math.cos(a)]; const w = [P(a0, y[j]), P(a1, y[j]), P(a1, y[j + 1]), P(a0, y[j + 1])], N = [n(a0), n(a1), n(a1), n(a0)], s = g.n; w.forEach((q, e) => g.vert(...q, ...N[e], 0.55, 0.05, 0.028, 0.017, 0.012, 0)); g.tri(s, s + 1, s + 2); g.tri(s, s + 2, s + 3); }
    mt(g, 0.28, 0.9, () => { g.add(new THREE.CylinderGeometry(0.036, 0.042, 0.014, 4), mat4(0, 0.996, -0.114, -RX), BR); }); mt(g, 0.3, 0.3, () => g.add(new THREE.CylinderGeometry(0.024, 0.026, 0.008, 4), mat4(0, 0.996, -0.123, -RX), DM)); g.add(new THREE.CylinderGeometry(0.013, 0.014, 0.006, 4), mat4(0, 0.996, -0.128, -RX), lin('#40210a'), 53);
    mt(g, 0.6, 0.05, () => { for (const a of [0.72, 1.12, 1.95, 2.4]) for (const s of [-1, 1]) { const q = Math.PI - a, x = Math.sin(q) * 0.152 * s, z = Math.cos(q) * 0.115, w = Math.atan2(x / (0.146 * 0.146), z / (0.108 * 0.108)); g.add(Slab.geo([0.04, 0.05, 0.024], 0.007, {}), mat4(x, 0.998, z, 0, w, 0), lin('#2f2118')); g.add(Slab.geo([0.042, 0.02, 0.027], 0.006, {}), mat4(x, 1.018, z, 0, w, 0), lin('#1f1510')); g.add(new THREE.SphereGeometry(0.0036, 8, 6), mat4(x + Math.sin(w) * 0.0145, 1.012, z + Math.cos(w) * 0.0145), BR); } }); S.rigid(g, { hip: 0.75, spine: 0.25 });
  }
  /* ---------------- atkı kuyruğu ve etek uçları ---------------- */
  const CLOTH = [
    { bone: B.chest, a: [-0.082, 1.535, 0.128], b: [0.0, 1.55, 0.15], len: 1.06, n: 11, m: 3, zone: 6, flare: 0.35, drag: 3.4, flut: 0.9, ph: 0, dir: [-0.2, -0.75, 0.62] }, { bone: B.chest, a: [0.004, 1.55, 0.15], b: [0.084, 1.53, 0.126], len: 0.86, n: 9, m: 3, zone: 6, flare: 0.35, drag: 3.7, flut: 0.95, ph: 2.1, dir: [0.24, -0.75, 0.6] },
    ...[[-0.143, 0.035, -0.052, 0.103], [-0.05, 0.104, 0.05, 0.104], [0.052, 0.103, 0.143, 0.035]].map(([x0, z0, x1, z1], i) => ({ bone: B.hip, a: [x0, 0.99, z0], b: [x1, 0.99, z1], len: i === 1 ? 0.47 : 0.41, n: 5, m: 4, zone: 7, flare: 0.16, drag: 1.7, flut: 0.42, ph: i * 1.3, dir: [(x0 + x1) * 1.2, -1, (z0 + z1) * 0.7] }))
  ], CAPS = [[B.spine, B.chest, 0.135], [B.thL, B.shL, 0.094], [B.thR, B.shR, 0.094], [B.shL, B.ftL, 0.068], [B.shR, B.ftR, 0.068], [B.chest, B.neck, 0.12]];
  /* Parçayı yerine taşır: dön + öteleme */
  function offs(g, c, m) { const p = V(), n = V(); for (let i = 0; i < g.n; i++) { p.set(g.pos[i * 3], g.pos[i * 3 + 1], g.pos[i * 3 + 2]); n.set(g.nor[i * 3], g.nor[i * 3 + 1], g.nor[i * 3 + 2]); if (m) { p.applyMatrix4(m); n.transformDirection(m); } g.pos.set([p.x + c[0], p.y + c[1], p.z + c[2]], i * 3); g.nor.set([n.x, n.y, n.z], i * 3); } if (m && m.determinant() < 0) for (let i = 0; i < g.ni; i += 3) { const t = g.idx[i + 1]; g.idx[i + 1] = g.idx[i + 2]; g.idx[i + 2] = t; } return g; }

  I.extra(EX);
  return { skin, prep, SUITS, cols, glow, badge, CODE, EX, CLOTH, CAPS };
})();
