'use strict';
/* ŞAFAK ve ZİFİR: tek kahraman, iki yüz. Aydınlık yüzü altın damarlı porselen bir zırh taşır, sırtında güneş halesi döner.
   Kabuk parça parça kırılınca altından gece çıkar: içinde yıldızlar görünen siyah beden, camsı kara zırh ve yüzünde tutulmuş güneş.
   Gövdesi Insan'dan; iki yüz de aynı ağdadır, hangisinin göründüğünü gölgelendirici parça parça seçer */

const Safak = (() => {
  const I = Insan, { B, J, AD, FD, PN, WD, FO } = I, { mt } = Veh, RX = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  /* renkler: porselen, tulum, süs metali, karanlık beden, karanlığın ışığı, aydınlığın ışığı */
  const SUITS = [
    ['TAN', ['#efe5d3', '#dc8066', '#d99a34', '#0b0a16', '#9a4dff', '#ffb03f']], ['AY', ['#dfe7ee', '#5a83b8', '#b9c4cf', '#070b12', '#2fd0ff', '#cfe6ff']], ['KOR', ['#ecdfd6', '#b8482c', '#c98545', '#130807', '#ff4a24', '#ffc37a']], ['YEŞİM', ['#e4eee2', '#3d9a7a', '#d8b45a', '#06110e', '#3dff9e', '#d2ff8f']],
    ['GÜL', ['#f3e2e7', '#cc5c84', '#e0a27c', '#13070f', '#ff3fa4', '#ffbccd']], ['KUM', ['#ead6b0', '#a9753d', '#b9822f', '#140e07', '#ffb02e', '#ffe39a']], ['BUZUL', ['#e8f3f7', '#57abc0', '#dfe7ec', '#081018', '#7fe9ff', '#e2f9ff']], ['FIRTINA', ['#cbd1d8', '#6b7288', '#8f99a6', '#0a0b10', '#eef2ff', '#ffe56a']]
  ];
  const cols = (i) => (SUITS[i] || SUITS[0])[1].map(lin), GL = []; const glow = (i, dark) => { const k = (SUITS[i] ? i : 0) * 2 + (dark ? 1 : 0); return GL[k] || (GL[k] = new THREE.Color().fromArray(lin(SUITS[k >> 1][1][dark ? 4 : 5]))); };
  /* uSa: karanlığın cephesi (0 aydınlık, 1 karanlık), hasar, haledeki ışın sayısı, güç */
  function unis(i) { const L = { uLite: { value: new THREE.Vector4() }, uKs: { value: new THREE.Vector4(1, 0, 0, 0) }, uSa: { value: new THREE.Vector4(-0.1, 0, 12, 0) } }; cols(i).forEach((c, k) => { L['uKo' + k] = { value: new THREE.Color().fromArray(c) }; }); L.uPaint = L.uKo0; return L; }

  /* ---------------- kaplama ---------------- */
  const LIB = `
    uniform vec4 uSa;
    vec3 sH(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    /* kırık deseni: x en yakın kırığa uzaklık (m), y parçanın sayısı 0..1 */
    vec2 shard(vec3 q, float s) {
      q = q / s + 40.0; q += 0.16 * sin(q.yzx * 2.1); vec3 b = floor(q - 0.5), c1 = vec3(0.0), c2 = vec3(9.0); float d1 = 90.0, d2 = 91.0, id = 0.0;
      for (int i = 0; i < 8; i++) { vec3 o = b + vec3(float(i & 1), float((i >> 1) & 1), float(i >> 2)), r = sH(o), c = o + 0.2 + 0.6 * r, e = c - q; float d = dot(e, e); if (d < d1) { d2 = d1; c2 = c1; d1 = d; c1 = c; id = r.y; } else if (d < d2) { d2 = d; c2 = c; } }
      return vec2(dot(0.5 * (c1 + c2) - q, normalize(c2 - c1)) * s, id);
    }
    float star(vec3 d, float n) { vec3 q = d * n, c = floor(q), r = sH(c + 7.0); return step(0.8, r.z) * smoothstep(0.15, 0.0, length(fract(q) - 0.25 - 0.5 * r)) * (0.35 + 0.65 * r.x) * (0.75 + 0.25 * sin(uKs.y * (1.0 + 3.0 * r.y) + r.x * 40.0)); }
    /* gecenin içi: yüzey bir pencere gibidir, yıldızlar uzakta durur */
    vec3 night(vec3 d) { vec3 w = d * 3.0; w += 0.7 * sin(w.yzx * 1.7 + uKs.y * 0.05); float n = 0.5 + 0.5 * sin(w.x * 2.1 + sin(w.y * 1.9) + w.z); vec3 st = vec3(star(d, 64.0) * 4.0 + star(d.zxy, 33.0) * 8.0); return st * mix(vec3(1.0), uKo4, 0.35) + uKo4 * (0.0015 + 0.022 * n * n * n * n); }`;
  const CODE = `
    if (uKs.w > 0.5 && ((zn > 2.5 && zn < 3.5) || (zn > 7.5 && p.y > 1.2) || (zn < 1.5 && a < 0.16 && p.y > 1.42))) discard;      // içerden bakışta baş, yaka ve hale çizilmez
    bool cl = zn > 4.5 && zn < 6.5; float ph, lim = zn < 1.5 || zn > 6.5 ? 0.092 : 0.062; vec2 sh = shard(cl ? vec3(p.xy, zn) : p, cl ? 0.1 : lim);
    float th = cl ? 0.28 + 0.5 * p.z + 0.18 * sh.y : 0.58 * distance(p, vec3(0.0, 1.32, 0.0)) / 1.3 + 0.36 * sh.y, dk = step(th, uSa.x), hot = smoothstep(0.17, 0.0, abs(uSa.x - th)) * step(0.001, uSa.x) * step(uSa.x, 1.02);
    float fr = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), fr2 = fr * fr, pw = uKs.x * (1.0 + uKs.z * 1.5), ck = kL(sh.x, 0.0012);
    if ((zn > 7.5 && zn < 8.5 && dk > 0.5) || (zn > 8.5 && dk < 0.5)) discard;
    if (dk < 0.5) {                                                            // ---- ŞAFAK
      vec3 dw = mix(uKo1, uKo4 * 0.12, smoothstep(0.2, 0.86, distance(p, vec3(0.0, 1.3, 0.0)))) + uKo5 * 0.10 * smoothstep(0.5, 0.0, distance(p, vec3(0.0, 1.3, -0.1)));      // şafak göğü: göğüste gül rengi, uçlarda gece moru
      /* kırık damarları: az sayıda, hasar aldıkça çoğalır; içinden ışık sızar */
      float vn = 0.5 + 0.5 * sin(p.x * 9.0 + 2.0 * sin(p.y * 6.0 + p.z * 5.0) + 1.3), ve = smoothstep(0.93 - 0.85 * uSa.y, 1.0 - 0.6 * uSa.y, vn) * (zn < 3.5 && zn > 0.5 ? 1.0 : 0.0) * (zn > 2.5 ? step(p.y, 1.7) * step(0.0, p.x) : 1.0);
      if (zn < 0.5) {                                                          // tulum
        kC = dw; kR = 0.66; vec2 at = armT(p, ph); float arm = step(at.y, 0.074) * step(-0.012, at.x), g = 0.0;
        if (arm > 0.5) { float w = abs(fract((at.x + abs(ph) * 0.012) / 0.034) - 0.5) * 0.034; kH -= 0.0011 * kL(w, 0.0016); kC *= 0.86 + 0.14 * kE(w - 0.004); g = kL(abs(ph) * 0.05 - 0.052, 0.0016); }
        else if (p.y > 1.0) { float w = abs(fract((p.y + a * 0.55) / 0.03) - 0.5) * 0.03, sd = abs(p.z - 0.008); kH -= 0.0014 * kL(w, 0.0016); kC *= 0.84 + 0.16 * kE(w - 0.003); g = kL(sd - 0.05, 0.0018) * step(p.y, 1.36); kC = mix(kC, uKo4 * 0.07, kE(0.05 - sd) * step(p.y, 1.4) * step(0.06, a)); }
        else { float an = atan(p.z, a - 0.1), w = abs(fract((p.y - abs(an) * 0.03) / 0.036) - 0.5) * 0.036; kH -= 0.0013 * kL(w, 0.0016); kC *= 0.84 + 0.16 * kE(w - 0.004); g = kL(abs(abs(an) - 0.62) * 0.07, 0.0016) * step(0.5, p.y); kC = mix(kC, uKo4 * 0.07, kE(0.62 - abs(an), 14.0) * step(0.5, p.y)); }
        kC = mix(kC, uKo2, g); kM = g; kR = mix(kR, 0.3, g); kG += uKo5 * pw * 0.5 * g;
      } else if (zn < 1.5) {                                                   // porselen
        kC = uKo0; kR = 0.16 + 0.05 * sin(p.x * 60.0) * sin(p.y * 57.0); float g = 0.0, gl = 0.0; if (p.y > 1.12 && a < 0.2) {
          float b = step(p.z, 0.0), r = length(vec2(p.x, p.y - 1.375)), an = atan(p.x, p.y - 1.375) / 6.2832 * 16.0, f = abs(fract(an) - 0.5), od = step(0.5, fract(floor(an) * 0.5)), l = 0.062 + 0.03 * od, w = (0.5 - f) * r * 0.39;
          float ry = kE(w - 0.0008 - 0.10 * max(0.0, r - 0.045) - (r - 0.045) * 0.0) * step(0.045, r) * kE(l - r); g = max(max(kL(r - 0.036, 0.0026), ry), 0.0) * b; gl = kE(0.0235 - r) * b; g = max(g, max(kL(p.y - 0.62 * a - 1.196, 0.0028), kL(p.y - 0.62 * a - 1.214, 0.0011)));
        } else { vec2 at = armT(p, ph); if (p.y > 1.3) g = max(kL(abs(at.x - 0.052) , 0.0022), kL(at.x - 0.064, 0.0009)); else if (p.y < 0.6) g = kL(a - 0.113, 0.0016) * step(p.z, 0.0) + kL(p.y - 0.446, 0.0022); else { vec2 ft = foreT(p, ph); g = max(kL(ft.x - 0.072, 0.0022), kL(abs(ph) * 0.045 - 0.03, 0.0014) * step(0.08, ft.x)); } }
        kC = mix(kC, uKo2, g); kM = g * 0.95; kR = mix(kR, 0.24, g); kH += 0.0011 * g; kG += uKo5 * (pw * (5.0 * gl + 0.25 * g)) + uKo0 * 0.012;
      } else if (zn < 2.5) {                                                   // eldiven, çizme
        kC = dw; kR = p.y < 0.6 ? 0.3 : 0.55; float g = p.y < 0.6 ? kL(p.y - 0.2 - 0.4 * a, 0.0022) : 0.0; if (p.y > 0.6) { vec2 ft = foreT(p, ph); g = kL(abs(ft.x - 0.303) - 0.043, 0.0012) + kL(ft.x - 0.262, 0.0022); } kC = mix(kC, uKo2, g); kM = g; kR = mix(kR, 0.3, g); kG += uKo5 * pw * 0.35 * g;
      } else if (zn < 3.5) {                                                   // yüz: kapalı, dingin gözler; alında küçük güneş
        kC = uKo0; kR = 0.13; float on = step(p.z, -0.01); vec2 e = vec2(a - 0.0385, p.y - 1.7265); float r = length(e), fl = clamp(e.x / 0.024, -1.0, 1.3), ey = e.y + 0.0135 * (1.0 - fl * fl) , ed = max(abs(ey) - 0.0027 * (1.0 - 0.45 * abs(fl)), abs(e.x - 0.003) - 0.029), lw = max(abs(ey + 0.0085 + 0.1 * e.x) - 0.0008, abs(e.x) - 0.016);
        vec2 f = vec2(p.x, p.y - 1.778); float R = length(f), an = atan(f.x, f.y) / 6.2832 * 8.0, wd = abs(fract(an) - 0.5) * R * 0.785, su = max(kE(0.0068 - R), kE(0.0042 - (R - 0.0095) * 0.32 - (R * 0.3927 - wd)) * step(0.0098, R) * kE(0.021 - R)), li = kL(a - 0.0385 - 0.10 * (1.70 - p.y), 0.0011) * step(p.y, 1.7) * step(1.622, p.y), ns = kL(a, 0.0009) * step(p.y, 1.755) * step(1.69, p.y);
        float bz = kL(p.y - 1.795 + 0.12 * p.z, 0.0028); kC = mix(kC, uKo2, on * max(max(li, 0.7 * kE(-lw)), ns * 0.6)); kC = mix(kC, uKo2, bz); kM = max(on * li, bz); kG += uKo5 * pw * on * (6.0 * kE(-ed) + 3.4 * su + 0.6 * li) + uKo0 * 0.015; kH -= on * 0.0014 * smoothstep(0.004, -0.001, ed);
      } else if (zn < 4.5) { kC = uKo2 * 0.5; kM = 0.6; kR = 0.5; }
      else if (zn < 6.5) {                                                     // pelerin ve etek: dışı fildişi, içi şafak rengi
        float L = p.z, W = zn < 5.5 ? 0.085 * (1.0 + 1.1 * L) : 0.062 * (1.0 + 0.3 * L), ed = min(W - a, (1.0 - L) * (zn < 5.5 ? 1.18 : 0.55)); bool in1 = dot(vNormal, vViewPosition) < 0.0; vec3 dawn = mix(mix(uKo4 * 0.14, uKo1, smoothstep(0.0, 0.5, L)), uKo5, smoothstep(0.45, 1.0, L));
        kC = in1 ? dawn : mix(uKo0, uKo5, 0.35 * smoothstep(0.55, 1.0, L)); kR = 0.62; float ry = kL(abs(fract(atan(p.x, p.y + 0.35) * 14.0) - 0.5), 0.05, 40.0) * smoothstep(0.95, 0.3, L), g = max(kL(ed - 0.0085, 0.0028), kL(ed - 0.0155, 0.0008)); kC = mix(kC, uKo2, max(g, ry * 0.45)); kM = g * 0.9; kR = mix(kR, 0.32, g); kG += kC * 0.10 + uKo5 * pw * (0.22 * g + 0.10 * smoothstep(0.3, 1.0, L));
      } else {                                                                 // süs metali; ışıyanlarda metallik eksi yazılır
        if (zn > 7.5 && p.y > 1.2 && p.z > 0.1) { vec2 v = vec2(p.x, p.y - 1.6); if (length(v) > 0.335 && floor(mod(atan(v.x, v.y) / 6.2832 * 12.0 + 12.5, 12.0)) >= uSa.z) discard; }
        kM = max(0.0, vRM.y); kC = kC * mix(vec3(1.0), uKo2 * 1.7, step(0.5, vRM.y)); if (vRM.y < -0.5) { kC = uKo2; kM = 0.7; kG += uKo5 * pw * (-1.0 - vRM.y); }
      }
      kC = mix(kC, uKo2, ve * ck * 0.8); kG += uKo5 * pw * (3.0 * ve * kL(sh.x, 0.0011)) + uKo5 * hot * (0.4 + 7.0 * kL(sh.x, 0.0022)); kC *= 1.0 - 0.3 * hot;
    } else {                                                                   // ---- ZİFİR
      vec3 wd = inverseTransformDirection(normalize(vViewPosition), viewMatrix); float vn = 0.5 + 0.5 * sin(p.x * 8.0 + 2.0 * sin(p.y * 5.0 + p.z * 6.0)), br = 0.7 + 0.3 * sin(uKs.y * 2.1 + p.y * 7.0 + sh.y * 6.0); kC = uKo3 * 0.5; kM = 0.0;
      if (zn < 0.5 || (zn > 1.5 && zn < 2.5)) { kR = 0.42; kG += night(wd) * (1.0 - fr) * uKs.x + uKo4 * uKs.x * (0.2 * fr2 * fr2 + 0.7 * br * kL(sh.x, 0.0008) * smoothstep(0.78, 0.98, vn)); if (zn > 0.5) kR = 0.25; }
      else if (zn < 1.5 || (zn > 6.5 && vRM.y > -0.5)) {                        // camsı kara kabuk: her parça başka yöne bakar
        vec3 fd = sH(vec3(sh.y * 91.0, sh.y * 37.0, 3.0)) - 0.5; kC = uKo3; kR = 0.1 + 0.12 * sh.y; kM = 0.1; kB = fd * 0.62; kH -= 0.0012 * smoothstep(0.003, 0.0, sh.x); kG += uKo4 * pw * (0.12 * fr2 * fr2 + br * (2.8 * kL(sh.x, 0.0009) + 0.10 * smoothstep(0.014, 0.0, sh.x)) * smoothstep(0.42, 0.9, vn));
        if (zn < 1.5 && p.y > 1.2 && a < 0.12 && p.z < 0.0) { float r = length(vec2(p.x, p.y - 1.375)); kC *= smoothstep(0.03, 0.05, r); kG = kG * smoothstep(0.03, 0.05, r) + uKo4 * pw * (4.5 * kL(r - 0.032, 0.0016) + 0.5 * smoothstep(0.026, 0.0, abs(r - 0.032))); }
      } else if (zn < 3.5) {                                                   // yüz: tutulmuş güneş
        vec2 v = vec2(p.x, (p.y - 1.7) * 0.92); float r = length(v), an = atan(v.x, v.y), on = step(p.z, 0.0), co = 0.55 + 0.45 * sin(an * 5.0 + 2.0 * sin(an * 3.0 - uKs.y * 0.7)); kC = uKo3 * 0.35; kR = mix(0.12, 0.9, on * kE(0.055 - r)); kC *= 1.0 - on * kE(0.055 - r); kG += on * (mix(uKo4, vec3(1.0), 0.55) * pw * 6.5 * kL(r - 0.056, 0.0019) + uKo4 * pw * step(0.056, r) * (0.3 + co) * exp(-(r - 0.056) * mix(330.0, 120.0, co)) * 1.1) + uKo4 * pw * 0.12 * fr2 * fr2 * (1.0 - on * kE(0.056 - r));
        kG += (1.0 - on) * night(wd) * uKs.x;
      } else if (zn < 4.5) { kC = vec3(0.01); kR = 0.7; }
      else if (zn < 6.5) {                                                     // yırtık pelerin: içinden gece görünür, kenarı yanar
        float L = p.z, W = zn < 5.5 ? 0.085 * (1.0 + 1.1 * L) : 0.062 * (1.0 + 0.3 * L), n1 = sin(p.x * 61.0 + zn * 3.0 + sin(p.y * 17.0) * 1.7), n2 = sin(p.y * 43.0 + p.x * 23.0 + n1 * 1.3), e = min(1.0 - L, (W - a) / 0.16 + 0.28) - (0.17 + 0.13 * n1 + 0.06 * n2) * smoothstep(0.15, 0.9, L) - 0.05 * smoothstep(0.3, 1.0, L) * sin(uKs.y * 2.0 + p.x * 40.0); if (e < 0.0) discard;
        kC = uKo3 * 0.3; kR = 0.75; kG += night(wd) * uKs.x * 0.9 + uKo4 * pw * (3.0 * smoothstep(0.02, 0.0, e) + 0.35 * smoothstep(0.11, 0.0, e)) * smoothstep(0.1, 0.4, L);
      } else { kC = uKo3; kR = 0.2; kG += mix(uKo4, vec3(1.0), 0.15) * pw * (-1.0 - vRM.y); }
      if (zn > 8.5) kG += uKo4 * pw * (0.5 * fr2 * fr2 + 0.015);
      kG += uKo4 * hot * (0.5 + 8.0 * kL(sh.x, 0.0026));
    }
  `;

  /* ---------------- gövde ---------------- */
  function* form(q) {
    const S = new I.Skin(), s = 1, n = 'R', fo = (k, w, p) => [0, 1, 2].map(i => J.fa[i] + FD[i] * k + (w || 0) * WD[i] + (p || 0) * PN[i]), ar = (k, z, u) => [J.ua[0] + AD[0] * k + (u || 0) * 0.73, J.ua[1] + AD[1] * k + (u || 0) * 0.68, J.ua[2] + AD[2] * k + (z || 0)];
    const body = I.body(new I.Clay(), { f: 1.05, waist: 0.96 });
    /* göğüs zırhı: altı sivri, boynu ve kolları açık */
    const pl = new I.Clay(); pl.ball([0, 1.35, 0.012], [0.182, 0.185, 0.127], 'tor').ball([0, 1.44, 0.03], [0.17, 0.07, 0.098], 'tor', 0.04); for (const e of [-1, 1]) pl.ball([0.074 * e, 1.385, -0.066], [0.088, 0.066, 0.05], 'tor', 0.03, [0, 0, e * 0.12]); pl.cone([0, 1.3, -0.02], [0, 1.18, -0.032], 0.112, 0.076, 'tor', 0.04); { const l = Math.hypot(0.62, 1); pl.half([-0.62 / l, 1 / l, 0], 1.19 / l, 0.006); } pl.cone([0, 1.485, 0.005], [0, 1.66, -0.02], 0.084, 0.11, 'tor', 0.02, { cut: true }).cone(ar(-0.03), ar(0.2), 0.071, 0.071, 'tor', 0.01, { cut: true });
    /* omuzluk: üst üste iki yaprak */
    const pa = new I.Clay(), sw = { chest: 0.42, ['ua' + n]: 0.58 }; pa.ball([0.215, 1.497, 0.012], [0.098, 0.056, 0.092], sw, 0.01, [0, 0, -0.5]).cone([0.24, 1.512, 0.012], [0.318, 1.532, 0.03], 0.034, 0.006, sw, 0.03).ball([0.205, 1.468, 0.012], [0.095, 0.052, 0.082], sw, 0.008, [0, 0, -0.55], { cut: true });
    const pb = new I.Clay(); pb.ball(ar(0.075, 0, 0.012), [0.078, 0.062, 0.078], 'ua' + n, 0.01, [0, 0, -0.82]).cone(ar(0.09, 0, 0.05), ar(0.135, 0.01, 0.075), 0.026, 0.005, 'ua' + n, 0.03).cone(ar(0.0, 0, -0.012), ar(0.3, 0, -0.012), 0.0635, 0.05, 'ua' + n, 0.008, { cut: true });
    /* kolluk, eldiven, dizlik, çizme */
    const gv = new I.Clay(); I.hand(gv, s, n, 0.0012); gv.cone(fo(0.2), fo(0.255), 0.034, 0.033, 'fa' + n, 0.02);
    const ga = new I.Clay(); ga.cone(fo(0.03), fo(0.085), 0.062, 0.05, 'fa' + n, 0.01).cone(fo(0.085), fo(0.225), 0.05, 0.0385, 'fa' + n, 0.015);
    const bo = new I.Clay(); I.boot(bo, s, n, 0.4, 0.002);
    const gr = new I.Clay(); gr.cone([0.1135, 0.445, 0.004], [0.121, 0.17, 0.014], 0.063, 0.046, 'sh' + n, 0.02).cone([0.1135, 0.43, -0.03], [0.113, 0.575, -0.058], 0.036, 0.008, { ['sh' + n]: 0.7, ['th' + n]: 0.3 }, 0.035).ball([0.12, 0.3, -0.035], [0.026, 0.13, 0.024], 'sh' + n, 0.02).half([0, 1, 0.25], 0.2, 0.006).ball([0.1135, 0.5, 0.055], [0.075, 0.09, 0.07], 'sh' + n, 0.02, null, { cut: true });
    /* baş: yüz çizgileri yumuşak porselen kask */
    const he = new I.Clay(); he.ball([0, 1.742, 0.002], [0.083, 0.105, 0.108], 'head').ball([0, 1.672, -0.036], [0.056, 0.07, 0.064], 'head', 0.05).cone([0, 1.735, -0.105], [0, 1.692, -0.112], 0.005, 0.0095, 'head', 0.026).ball([0, 1.622, -0.066], [0.026, 0.02, 0.024], 'head', 0.03); for (const e of [-1, 1]) he.ball([0.046 * e, 1.69, -0.062], [0.022, 0.03, 0.028], 'head', 0.03).ball([0.0385 * e, 1.7265, -0.108], [0.026, 0.0125, 0.012], 'head', 0.018, null, { cut: true });
    yield* I.mesh(S, body, [-0.6, 0.3, -0.24, 0.6, 1.66, 0.24], 0.0148 * q, 100, { half: true, under: [[pl, 0.007], [ga, 0.006], [gr, 0.006], [bo, 0.006]] });
    yield* I.mesh(S, pl, [-0.21, 1.14, -0.17, 0.21, 1.56, 0.17], 0.0102 * q, 101, { half: true, soft: 0.02 });
    { const n0 = S.n, i0 = S.idx.length; yield* I.mesh(S, pa, [0.09, 1.4, -0.12, 0.36, 1.6, 0.14], 0.0092 * q, 101, { soft: 0.02 }); yield* I.mesh(S, pb, [0.16, 1.28, -0.12, 0.42, 1.52, 0.14], 0.0092 * q, 101); yield* I.mesh(S, ga, [0.34, 1.03, -0.12, 0.58, 1.33, 0.12], 0.0088 * q, 101); yield* I.mesh(S, gv, [0.44, 0.88, -0.24, 0.70, 1.13, 0.08], 0.0068 * q, 102, { under: [[ga, 0.004]] });
      yield* I.mesh(S, bo, [0.02, 0.01, -0.27, 0.24, 0.46, 0.15], 0.0104 * q, 102, { soft: 0.01, under: [[gr, 0.006]] }); yield* I.mesh(S, gr, [0.03, 0.12, -0.12, 0.2, 0.6, 0.1], 0.0098 * q, 101); I.sole(S, s, n, [0.02, 0.02, 0.02], [0.7, 0], 104); fins(S, fo); cuffs(S, fo); S.mirror(n0, i0); }
    yield* I.mesh(S, he, [-0.1, 1.58, -0.14, 0.1, 1.87, 0.13], 0.0074 * q, 103, { half: true }); yield; collar(S); belt(S); hard(S, fo); yield; return S.build();
  }
  let job = null, geo = null;
  function prep(q, ms) { if (geo) return true; if (!job) job = form(q || 1); const t = performance.now(); for (;;) { const r = job.next(); if (r.done) { geo = r.value; job = null; return true; } if (performance.now() - t > ms) return false; } }
  function skin(q) { prep(q, 1e9); const g = geo; geo = null; return g; }

  /* ---------------- sert parçalar ---------------- */
  const HALO = [0, 1.6, 0.185], EX = [['halo', 'chest', HALO, [0, 0, 1]]];
  /* Düz levha: dış çizgisi verilen ince parça. X, Y: düzlemin eksenleri, c: yeri, d: kalınlığın yarısı */
  function plate(g, P, c, X, Y, d, col, gl) {
    const Z = I.cross(X, Y), at = (p, e) => [0, 1, 2].map(i => c[i] + X[i] * p[0] + Y[i] * p[1] + Z[i] * e), n = P.length, m = [0, 0]; for (const p of P) { m[0] += p[0] / n; m[1] += p[1] / n; }
    for (const e of [1, -1]) for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], A = at(a, 0), D = at(b, 0), M = at(m, d * e), u = [0, 1, 2].map(k => D[k] - A[k]), w = [0, 1, 2].map(k => M[k] - A[k]), N = I.norm(I.cross(u, w).map(k => k * e)), s = g.n; for (const q of e > 0 ? [A, D, M] : [D, A, M]) g.vert(q[0], q[1], q[2], N[0], N[1], N[2], g.rough === undefined ? 0.3 : g.rough, g.metal || 0, col[0], col[1], col[2], gl); g.tri(s, s + 1, s + 2); }
  }
  /* Kol bıçağı: dirseğin arkasına uzanan kanat */
  function fins(S, fo) { const g = new GeoBuilder(true), W = lin('#ffffff'), O = FO, c = fo(0.05).map((v, i) => v + O[i] * 0.045); plate(g, [[0.15, -0.012], [0.1, 0.012], [0.0, 0.03], [-0.13, 0.062], [-0.075, 0.02], [-0.03, 0.0], [0.05, -0.016]], c, FD, O, 0.006, W, 101); S.rigid(g, 'faR'); }
  /* Yaka: önü açık, arkası yükselen taç yaprağı; üst kenarında altın fitil */
  function collar(S) {
    const N = 44, g = new GeoBuilder(true), t = new GeoBuilder(true), P = (f, v, e) => { const a = lerp(0.62, TAU - 0.62, f), b = 0.5 - 0.5 * Math.cos(f * TAU), h = 0.05 + 0.075 * Math.pow(b, 0.8) + 0.014 * Math.cos(f * 6 * Math.PI) * b, r = 1 + v * (0.16 + 0.2 * b) + e, y = 1.488 + 0.026 * b + v * h; return [Math.sin(a) * 0.1 * r, y - 0.012 * (1 - b) * (1 - v), -Math.cos(a) * 0.093 * r + 0.012 + 0.03 * v * b]; }, R = [[0, 0.05], [0.35, 0.06], [0.7, 0.055], [0.95, 0.045], [1, 0.0], [0.95, -0.045], [0.7, -0.055], [0.35, -0.06], [0, -0.05]], M = R.length;
    const id = []; for (let i = 0; i <= N; i++) for (let j = 0; j < M; j++) { const f = i / N, e = 1e-3, A = P(f, R[j][0], R[j][1]), a = P(Math.min(1, f + e), R[j][0], R[j][1]), b = P(Math.max(0, f - e), R[j][0], R[j][1]), u = R[Math.min(M - 1, j + 1)], w = R[Math.max(0, j - 1)], c = P(f, u[0], u[1]), d = P(f, w[0], w[1]), n = I.norm(I.cross([0, 1, 2].map(k => a[k] - b[k]), [0, 1, 2].map(k => c[k] - d[k]))); id.push(g.n); g.vert(A[0], A[1], A[2], -n[0], -n[1], -n[2], 0.2, 0, 1, 1, 1, 101); }
    for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const a = id[i * M + j], b = id[(i + 1) * M + j], c = id[(i + 1) * M + j + 1], d = id[i * M + j + 1]; g.tri(a, c, b); g.tri(a, d, c); }
    S.rigid(g, { chest: 0.72, neck: 0.28 }); class K extends THREE.Curve { getPoint(f, o) { const p = f < 0.12 ? P(0, f / 0.12, 0) : f > 0.88 ? P(1, (1 - f) / 0.12, 0) : P((f - 0.12) / 0.76, 1, 0); return (o || V()).set(p[0], p[1], p[2]); } } mt(t, 0.26, 0.95, () => t.add(new THREE.TubeGeometry(new K(), 90, 0.0032, 6), mat4(0, 0, 0), lin('#ffffff'), 107)); S.rigid(t, { chest: 0.72, neck: 0.28 });
  }
  /* Kuşak: önde aşağı inen porselen bant, iki kenarı altın fitilli */
  function belt(S) {
    const N = 56, g = new GeoBuilder(true), t = new GeoBuilder(true), dip = (a) => -0.016 * Math.pow(Math.max(0, Math.cos(a)), 3), P = (a, y, e) => [Math.sin(a) * (0.147 + e), y + dip(a), -Math.cos(a) * (0.1095 + e) + 0.003], R = [[0.968, -0.004], [0.971, 0.008], [0.98, 0.0115], [1.036, 0.0115], [1.045, 0.008], [1.048, -0.004]], M = R.length, id = [];
    for (let i = 0; i <= N; i++) { const a = i / N * TAU; for (let j = 0; j < M; j++) { const p = P(a, R[j][0], R[j][1]), u = R[Math.min(M - 1, j + 1)], w = R[Math.max(0, j - 1)], dy = u[0] - w[0], de = u[1] - w[1], l = Math.hypot(dy, de), n = I.norm([Math.sin(a) / 0.147 * dy / l, -de / l * 8, -Math.cos(a) / 0.1095 * dy / l]); id.push(g.n); g.vert(p[0], p[1], p[2], n[0], n[1], n[2], 0.2, 0, 1, 1, 1, 101); } }
    for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) { const a = id[i * M + j], b = id[(i + 1) * M + j], c = id[(i + 1) * M + j + 1], d = id[i * M + j + 1]; g.tri(a, c, b); g.tri(a, d, c); }
    for (const y of [0.976, 1.04]) { class K extends THREE.Curve { getPoint(f, o) { const p = P(f * TAU, y, 0.0115); return (o || V()).set(p[0], p[1], p[2]); } } mt(t, 0.26, 0.95, () => t.add(new THREE.TubeGeometry(new K(), 64, 0.0034, 6, true), mat4(0, 0, 0), lin('#ffffff'), 107)); } const w = { hip: 0.7, spine: 0.3 }; S.rigid(g, w); S.rigid(t, w);
  }
  /* Kolluk ve baldırlık ağzındaki altın halkalar */
  function cuffs(S, fo) {
    const W = lin('#ffffff'), g = new GeoBuilder(true), h = new GeoBuilder(true), Y = V(...FD), X = V(...I.norm(I.cross(FD, FO))), Z = V().crossVectors(X, Y), at = (k) => { const c = fo(k); return new THREE.Matrix4().makeBasis(X, Z, Y).setPosition(c[0], c[1], c[2]); }; mt(g, 0.26, 0.95, () => { g.add(new THREE.TorusGeometry(0.0625, 0.0046, 8, 34), at(0.022), W, 107); g.add(new THREE.TorusGeometry(0.0395, 0.0036, 7, 28), at(0.226), W, 107); }); S.rigid(g, 'faR');
    mt(h, 0.26, 0.95, () => h.add(new THREE.TorusGeometry(0.0465, 0.004, 7, 28), mat4(0.1213, 0.172, 0.013, Math.PI / 2 - 0.25), W, 107)); S.rigid(h, 'shR');
  }
  function hard(S, fo) {
    const W = lin('#ffffff'), cyl = (r0, r1, h, n) => new THREE.CylinderGeometry(r0, r1, h, n || 24), tor = (R, r, n, k) => new THREE.TorusGeometry(R, r, k || 8, n || 48), R = new RNG(77), H = HALO, L = 108, D = 109, T = 107;
    /* güneş halesi: iki halka, on iki ışın */
    let g = new GeoBuilder(true); mt(g, 0.3, -5.2, () => g.add(tor(0.318, 0.0052, 72, 6), mat4(H[0], H[1], H[2]), W, L)); mt(g, 0.28, 0.95, () => { g.add(tor(0.295, 0.0085, 72, 8), mat4(H[0], H[1], H[2]), W, L); g.add(tor(0.262, 0.003, 64, 5), mat4(H[0], H[1], H[2]), W, L); });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, l = i % 2 ? 0.1 : 0.19, X = [Math.cos(a), -Math.sin(a), 0], Y = [Math.sin(a), Math.cos(a), 0], c = [H[0] + Y[0] * 0.338, H[1] + Y[1] * 0.338, H[2]], w = i % 2 ? 0.0135 : 0.0185; g.rough = 0.25; g.metal = 0.95; mt(g, 0.25, 0.95, () => plate(g, [[-w, 0.02], [0, 0], [w, 0.02], [0, l]], c, X, Y, 0.0075, W, L)); mt(g, 0.25, -3.6, () => plate(g, [[-w * 0.4, 0.024], [0, 0.008], [w * 0.4, 0.024], [0, l * 0.86]], c, X, Y, 0.0098, W, L)); if (i % 2 === 0) mt(g, 0.28, 0.95, () => g.add(new THREE.BoxGeometry(0.004, 0.036, 0.004), mat4(H[0] + Y[0] * 0.28, H[1] + Y[1] * 0.28, H[2], 0, 0, -a), W, L)); } S.rigid(g, 'halo');
    /* sırttaki yuva: iki yüzde de durur */
    g = new GeoBuilder(true); mt(g, 0.3, 0.95, () => { g.add(cyl(0.036, 0.046, 0.026, 24), mat4(0, 1.42, 0.142, RX), W, T); g.add(tor(0.042, 0.005, 28, 6), mat4(0, 1.42, 0.156), W, T); }); mt(g, 0.3, -4.5, () => g.add(new THREE.SphereGeometry(0.022, 16, 10), mat4(0, 1.42, 0.154, 0, 0, 0, 1, 1, 0.5), W, T)); mt(g, 0.3, 0.95, () => g.add(new THREE.BoxGeometry(0.012, 0.2, 0.01), mat4(0, 1.5, 0.166, 0.1), W, L)); S.rigid(g, 'chest');
    /* taç: alın kuşağından yükselen beş ışın */
    g = new GeoBuilder(true); for (let i = -2; i <= 2; i++) { const a = i * 0.56, l = [0.15, 0.115, 0.08][Math.abs(i)], x = Math.sin(a) * 0.081, z = -Math.cos(a) * 0.098, Y = I.norm([Math.sin(a) * 0.42, 1, 0.42 - Math.cos(a) * 0.16]), N = I.norm([Math.sin(a), 0, -Math.cos(a)]), X = I.norm(I.cross(Y, N)), c = [x, 1.79, z], w = 0.017 - Math.abs(i) * 0.002; mt(g, 0.25, 0.95, () => plate(g, [[-w, 0.028], [-w * 0.5, -0.008], [w * 0.5, -0.008], [w, 0.028], [0, l]], c, X, Y, 0.0055, W, L)); mt(g, 0.25, -3.2, () => plate(g, [[-w * 0.36, 0.032], [0, 0.008], [w * 0.36, 0.032], [0, l * 0.84]], c, X, Y, 0.0074, W, L)); } S.rigid(g, 'head');
    /* kulak diskleri, kuşak tokası */
    g = new GeoBuilder(true); for (const s of [-1, 1]) { mt(g, 0.28, 0.95, () => { g.add(cyl(0.02, 0.025, 0.014, 20), mat4(s * 0.084, 1.722, 0.012, 0, 0, RX), W, T); g.add(tor(0.0225, 0.003, 20, 6), mat4(s * 0.0915, 1.722, 0.012, 0, RX), W, T); }); mt(g, 0.3, -3.4, () => g.add(new THREE.SphereGeometry(0.0085, 12, 8), mat4(s * 0.0915, 1.722, 0.012, 0, 0, 0, 0.5, 1, 1), W, T)); } S.rigid(g, 'head');
    g = new GeoBuilder(true); mt(g, 0.26, 0.95, () => { g.add(cyl(0.03, 0.033, 0.012, 28), mat4(0, 1.006, -0.122, RX), W, T); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, X = [Math.cos(a), -Math.sin(a), 0], Y = [Math.sin(a), Math.cos(a), 0], l = i % 2 ? 0.03 : 0.052; plate(g, [[-0.008, 0], [0.008, 0], [0, l]], [Y[0] * 0.028, 1.006 + Y[1] * 0.028, -0.122], X, Y, 0.005, W, T); } }); mt(g, 0.3, -4.2, () => g.add(new THREE.SphereGeometry(0.016, 16, 10), mat4(0, 1.006, -0.129, 0, 0, 0, 1, 1, 0.45), W, T)); S.rigid(g, { hip: 0.7, spine: 0.3 });
    /* karanlığın kıymıkları: bozulmuş hale, taç, omuz ve pençeler */
    const cr = (g, c, d, l, w, k) => { const Y = I.norm(d), X = I.norm(I.cross(Y, Math.abs(Y[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])), Z = I.cross(X, Y), P = [[1, 0], [0.2, 0.8], [-0.9, 0.35], [-0.5, -0.8], [0.5, -0.7]].map(([a, b]) => [a * w * R.range(0.75, 1.2), b * w * 0.7]), at = (p, h) => [0, 1, 2].map(i => c[i] + X[i] * p[0] + Z[i] * p[1] + Y[i] * h), t = at([w * R.range(-0.4, 0.4), 0], l), b = at([0, 0], -l * (k || 0.3)); for (let i = 0; i < 5; i++) { const p = at(P[i], 0), q = at(P[(i + 1) % 5], 0); for (const [u, v, e] of [[p, q, t], [q, p, b]]) { const N = I.norm(I.cross(v.map((m, j) => m - u[j]), e.map((m, j) => m - u[j]))), s = g.n; for (const m of [u, v, e]) g.vert(m[0], m[1], m[2], N[0], N[1], N[2], 0.12, 0.1, 1, 1, 1, D); g.tri(s, s + 1, s + 2); } } };
    g = new GeoBuilder(true); for (const [a, r, l, w] of [[-2.2, 0.34, 0.1, 0.02], [-1.62, 0.36, 0.16, 0.03], [-1.05, 0.33, 0.12, 0.024], [-0.55, 0.37, 0.24, 0.038], [0.02, 0.34, 0.14, 0.03], [0.5, 0.36, 0.19, 0.034], [0.98, 0.33, 0.09, 0.02], [1.5, 0.37, 0.13, 0.026], [2.5, 0.35, 0.07, 0.016]]) cr(g, [H[0] + Math.sin(a) * r, H[1] + Math.cos(a) * r, H[2] + R.range(-0.03, 0.04)], [Math.sin(a) + R.range(-0.25, 0.25), Math.cos(a) + R.range(-0.25, 0.25), R.range(-0.2, 0.3)], l, w, 0.45); S.rigid(g, 'halo');
    g = new GeoBuilder(true); for (const [a, l, b] of [[-0.95, 0.09, 0.5], [-0.5, 0.16, 0.42], [-0.05, 0.12, 0.35], [0.35, 0.2, 0.55], [0.85, 0.11, 0.6], [1.5, 0.075, 0.5]]) cr(g, [Math.sin(a) * 0.076, 1.805, -Math.cos(a) * 0.088], [Math.sin(a) * 0.7, 1, b], l, 0.017, 0.2); S.rigid(g, 'head');
    for (const [s, n] of [[-1, 'L'], [1, 'R']]) { g = new GeoBuilder(true); for (const [x, y, z, dx, dy, dz, l, w] of s < 0 ? [[0.22, 1.53, 0.02, 0.5, 1, 0.3, 0.17, 0.026], [0.27, 1.51, -0.02, 0.9, 0.8, -0.1, 0.11, 0.02], [0.2, 1.53, 0.07, 0.2, 0.9, 0.7, 0.12, 0.02]] : [[0.24, 1.53, 0.03, 0.75, 1, 0.35, 0.22, 0.03], [0.19, 1.54, -0.01, 0.2, 1, 0.1, 0.1, 0.018], [0.28, 1.49, 0.02, 1, 0.45, 0.2, 0.13, 0.022]]) cr(g, [x * s, y, z], [dx * s, dy, dz], l, w, 0.25); S.rigid(g, { chest: 0.42, ['ua' + n]: 0.58 });
      g = new GeoBuilder(true); const tip = (k, w, p) => { const r = [0, 1, 2].map(i => J.ha[i] + FD[i] * k + WD[i] * w + PN[i] * p); return [r[0] * s, r[1], r[2]]; }, dr = [FD[0] * s, FD[1], FD[2]], pn = [PN[0] * s, PN[1], PN[2]]; for (const [w, l] of [[-0.031, 0.072], [-0.0105, 0.08], [0.0105, 0.075], [0.031, 0.06]]) cr(g, tip(0.09 + l, w * 0.94, 0.02), dr.map((v, i) => v + pn[i] * 0.5), 0.042, 0.0085, 0.4); S.rigid(g, 'f2' + n); }
  }
  /* ---------------- pelerin ve etek ---------------- */
  const el = (a, r) => [Math.sin(a) * 0.153, -Math.cos(a) * 0.115], pan = (a, b, len, ph) => { const p = el(a), q = el(b); return { bone: B.hip, a: [p[0], 0.99, p[1]], b: [q[0], 0.99, q[1]], len, n: 6, m: 4, zone: 6, flare: 0.3, drag: 2.0, flut: 0.5, ph, dir: [(p[0] + q[0]) * 1.1, -1, (p[1] + q[1]) * 0.8] }; };
  const CLOTH = [
    { bone: B.chest, a: [-0.2, 1.47, 0.095], b: [-0.03, 1.495, 0.13], len: 1.18, n: 11, m: 4, zone: 5, flare: 1.1, drag: 2.7, flut: 0.75, ph: 0, dir: [-0.2, -0.8, 0.5] }, { bone: B.chest, a: [0.03, 1.495, 0.13], b: [0.2, 1.47, 0.095], len: 1.18, n: 11, m: 4, zone: 5, flare: 1.1, drag: 2.7, flut: 0.75, ph: 1.9, dir: [0.2, -0.8, 0.5] },
    pan(-0.16, -1.02, 0.44, 0.4), pan(1.02, 0.16, 0.44, 1.5), pan(-1.75, -3.05, 0.58, 2.6), pan(3.05, 1.75, 0.58, 3.7)
  ], CAPS = [[B.spine, B.chest, 0.142], [B.thL, B.shL, 0.096], [B.thR, B.shR, 0.096], [B.shL, B.ftL, 0.07], [B.shR, B.ftR, 0.07], [B.chest, B.neck, 0.12]];

  I.extra(EX);
  /* Kostüm düğmesinin resmi: solda porselen yüz ve ışınlar, sağda karanlık yüz ve çatlaklar */
  function badge(k, w, h) {
    const c = makeCanvas(w, h), g = c.getContext('2d'), C = SUITS[k][1], s = h / 68, X = w / 2, Yc = 36 * s, P = (f, col) => { g.fillStyle = col; g.beginPath(); f(); g.fill(); }, crack = [[0, -34], [-3, -20], [4, -11], [-4, -2], [3, 8], [-2, 18], [2, 34]].map(q => [X + q[0] * s, Yc + q[1] * s]);
    const L = g.createLinearGradient(0, 0, X, h); L.addColorStop(0, C[1]); L.addColorStop(1, C[5]); g.fillStyle = L; g.fillRect(0, 0, w, h); const half = () => { g.moveTo(crack[0][0], 0); for (const q of crack) g.lineTo(q[0], q[1]); g.lineTo(w, h); g.lineTo(w, 0); };
    g.globalAlpha = 0.8; for (let i = 0; i < 9; i++) { const a = Math.PI * (0.56 + i * 0.11), r0 = 30 * s, r1 = (i & 1 ? 66 : 54) * s, d = 0.035; P(() => { g.moveTo(X + Math.cos(a - d) * r0, Yc - 4 * s - Math.sin(a - d) * r0); g.lineTo(X + Math.cos(a) * r1, Yc - 4 * s - Math.sin(a) * r1); g.lineTo(X + Math.cos(a + d) * r0, Yc - 4 * s - Math.sin(a + d) * r0); }, '#fff6df'); } g.globalAlpha = 1;
    P(half, C[3]); g.fillStyle = C[4]; let q = 7 + k; for (let i = 0; i < 26; i++) { q = (q * 73 + 41) % 997; const x = X + 8 * s + (q % 100) / 100 * (w / 2 - 10 * s), y = (Math.floor(q / 7) % 100) / 100 * h, r = (0.5 + (q % 5) * 0.22) * s; g.globalAlpha = 0.35 + (q % 7) / 10; g.fillRect(x, y, r, r); } g.globalAlpha = 1;
    const face = () => { g.moveTo(X, Yc - 29 * s); g.bezierCurveTo(X + 23 * s, Yc - 28 * s, X + 21 * s, Yc + 6 * s, X, Yc + 27 * s); g.bezierCurveTo(X - 21 * s, Yc + 6 * s, X - 23 * s, Yc - 28 * s, X, Yc - 29 * s); }; P(face, C[0]); g.save(); g.beginPath(); half(); g.clip(); P(face, '#05040a'); g.strokeStyle = C[4]; g.lineWidth = 1.6 * s; g.beginPath(); face(); g.stroke(); g.lineWidth = 1 * s; for (const l of [[[3, 6], [9, 0], [15, 3]], [[9, 0], [8, -12], [14, -17]], [[4, 13], [9, 11]]]) { g.beginPath(); l.forEach((e, i) => (i ? g.lineTo : g.moveTo).call(g, X + e[0] * s, Yc + e[1] * s)); g.stroke(); } g.restore();
    g.lineCap = 'round'; for (const e of [-1, 1]) { g.strokeStyle = e < 0 ? C[2] : C[4]; g.shadowColor = e < 0 ? C[5] : C[4]; g.shadowBlur = e < 0 ? 0 : 7 * s; g.lineWidth = 2.2 * s; g.beginPath(); g.moveTo(X + e * 4.5 * s, Yc - 5 * s); g.quadraticCurveTo(X + e * 10 * s, Yc - 0.5 * s, X + e * 15.5 * s, Yc - 7 * s); g.stroke(); } g.shadowBlur = 5 * s; g.shadowColor = '#fff'; g.strokeStyle = '#fff'; g.lineWidth = 1.3 * s; g.beginPath(); crack.forEach((e, i) => (i ? g.lineTo : g.moveTo).call(g, e[0], e[1])); g.stroke(); return c;
  }

  return { badge, skin, prep, SUITS, cols, glow, unis, CODE, LIB, EX, CLOTH, CAPS, HALO, plate };
})();
