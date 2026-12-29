'use strict';
/* Yüzey malzemeleri: asfalt, tuğla, sıva, taş, çim… hepsi ekran kartında kodla pişirilir. Cepheler (pencere derinliği, oda içleri, vitrinler)
   ve yol çizgileri dokuya değil matematiğe dayanır; bu yüzden ne kadar yaklaşılırsa yaklaşılsın keskin kalır. */

const Mats = (() => {
  /* Katman numaraları ve bir karonun kapladığı boy (m) */
  const L = { ASPHALT: 0, PAVER: 1, CONCRETE: 2, GRASS: 3, GRANITE: 4, PLASTER: 5, BRICK: 6, STONE: 7, PANEL: 8, CORR: 9, GRAVEL: 10, TILE: 11, ROCK: 12, DIRT: 13, MOSAIC: 14, WOOD: 15, ROAD: 16, WALK: 17 };
  const SIZE = [4, 3, 4, 5, 4, 4, 2.4, 4.8, 3.2, 2, 5, 2.4, 9, 4, 3.2, 3];
  /* [kabartma gücü, pürüz, desen kırma (1 = iki ölçek karıştır)] */
  const PROP = [[1.1, 0.88, 1], [2.2, 0.82, 0], [0.9, 0.85, 1], [2.0, 0.95, 1], [1.2, 0.5, 0], [0.8, 0.9, 1], [2.6, 0.9, 0], [2.4, 0.8, 0], [0.5, 0.42, 0], [5.0, 0.5, 0], [2.4, 0.95, 1], [5.0, 0.8, 0], [4.0, 0.92, 1], [2.2, 0.95, 1], [1.5, 0.35, 0], [1.6, 0.7, 0]];
  let A = null, N = null, signT = null, leafT = null, res = 0, shA = null, shB = null, shS = 0;

  const GEN = `
    varying vec2 vUv; uniform int uL;
    float h1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    vec2 h2(vec2 p) { return vec2(h1(p + 1.7), h1(p + 17.3)); }
    float vn(vec2 p, float per) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h1(mod(i, per)), h1(mod(i + vec2(1.0, 0.0), per)), f.x), mix(h1(mod(i + vec2(0.0, 1.0), per)), h1(mod(i + 1.0, per)), f.x), f.y);
    }
    float vn2(vec2 p, vec2 per) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h1(mod(i, per)), h1(mod(i + vec2(1.0, 0.0), per)), f.x), mix(h1(mod(i + vec2(0.0, 1.0), per)), h1(mod(i + 1.0, per)), f.x), f.y);
    }
    float fbm(vec2 uv, float f0, int oct) { float s = 0.0, a = 0.5, f = f0, w = 0.0; for (int i = 0; i < oct; i++) { s += a * vn(uv * f, f); w += a; a *= 0.55; f *= 2.0; } return s / w; }
    vec4 vor(vec2 p, float per) {
      vec2 i = floor(p), f = fract(p), id = vec2(0.0); float d1 = 9.0, d2 = 9.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), c = mod(i + o, per), r = o + h2(c) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = c; } else if (d < d2) d2 = d; }
      return vec4(sqrt(d1), sqrt(d2), h1(id + 3.3), sqrt(d2) - sqrt(d1));
    }
    vec4 blocks(vec2 uv, vec2 n, float jw, vec2 m) {          // kaydırmalı örgü: x = derz (0) / yüz (1), yz = blok kimliği, w = kenar yumuşaklığı. m: karo boyu / derz ölçüsü
      vec2 p = uv * n; float row = floor(p.y); p.x += mod(row, 2.0) * 0.5; vec2 id = vec2(mod(floor(p.x), n.x), row), f = fract(p), e = min(f, 1.0 - f) * m / n; float d = min(e.x, e.y);
      return vec4(smoothstep(jw * 0.5, jw * 1.1, d), id, smoothstep(jw * 0.5, jw * 4.0, d));
    }
    void main() {
      vec2 uv = vUv; vec3 c = vec3(0.5); float h = 0.5;
      float big = fbm(uv, 3.0, 5), fine = fbm(uv, 90.0, 3), mid = fbm(uv + 0.31, 14.0, 4);
      if (uL == 0) {                                            // asfalt
        vec4 v = vor(uv * 210.0, 210.0), k = vor(uv * 4.0 + (vec2(fbm(uv, 9.0, 4), fbm(uv + 0.5, 9.0, 4)) - 0.5) * 1.5, 4.0);
        float st = (1.0 - smoothstep(0.15, 0.62, v.x)), crack = (1.0 - smoothstep(0.004, 0.03, k.w)) * smoothstep(0.50, 0.60, fbm(uv + 0.17, 3.0, 3));
        c = vec3(0.098, 0.097, 0.096) * (0.62 + 0.75 * v.z * st + 0.35 * big) * (0.85 + 0.3 * fine); c *= 1.0 - 0.72 * crack; h = 0.35 + 0.4 * st * v.z + 0.1 * fine - 0.35 * crack;
      } else if (uL == 1) {                                     // kaldırım karosu 50 cm
        vec2 p = uv * 6.0, id = floor(p), f = fract(p), e2 = min(f, 1.0 - f); float e = min(e2.x, e2.y), j = smoothstep(0.010, 0.030, e), r = h1(id + 2.0);
        c = mix(vec3(0.36, 0.35, 0.33), vec3(0.46, 0.44, 0.40), r) * (0.82 + 0.25 * mid + 0.18 * fine); c = mix(c * 0.33, c, j); c *= 1.0 - 0.25 * smoothstep(0.62, 0.8, big);
        h = 0.25 + j * (0.45 + 0.08 * r) + 0.10 * fine;
      } else if (uL == 2) {                                     // beton
        vec4 v = vor(uv * 46.0, 46.0); float pore = (1.0 - smoothstep(0.05, 0.16, v.x)) * step(0.72, v.z);
        c = vec3(0.47, 0.455, 0.43) * (0.72 + 0.42 * big + 0.14 * fine) * (1.0 - 0.45 * pore); c *= 1.0 - 0.16 * smoothstep(0.5, 0.75, fbm(uv * vec2(1.0, 1.0) + 0.4, 5.0, 4)); h = clamp(big * 0.7 + 0.15 + 0.1 * fine - 0.3 * pore, 0.0, 1.0);
      } else if (uL == 3) {                                     // çim
        float s = 0.0, m = 0.0; for (int i = 0; i < 7; i++) { float k = float(i) - 3.0; vec2 q = (mod(float(i), 2.0) < 0.5 ? uv : uv.yx) + float(i) * 0.137; float w = vn2(vec2(q.y * 24.0, (q.x + k * q.y) * 150.0), vec2(24.0, 150.0)); s = max(s, w * (0.72 + 0.28 * h1(vec2(float(i), 2.0)))); }
        float bl = vor(uv * 120.0, 120.0).z; m = mix(s, bl, 0.5);
        c = mix(vec3(0.055, 0.085, 0.022), vec3(0.155, 0.185, 0.058), m * 0.75 + 0.35 * big); c = mix(c, vec3(0.21, 0.18, 0.085), 0.55 * smoothstep(0.55, 0.78, fbm(uv + 0.7, 5.0, 4))); h = m;
      } else if (uL == 4) {                                     // cilalı granit
        vec4 b = blocks(uv, vec2(4.0, 8.0), 0.006, vec2(4.0)), v = vor(uv * 260.0, 260.0); float r = h1(b.yz + 9.0);
        c = mix(vec3(0.40, 0.38, 0.36), vec3(0.52, 0.50, 0.47), r) * (0.75 + 0.5 * v.z) * (0.9 + 0.2 * mid); c = mix(vec3(0.12), c, b.x); h = 0.3 + 0.5 * b.x + 0.03 * v.z;
      } else if (uL == 5) {                                     // sıva
        c = vec3(0.74, 0.735, 0.72) * (0.86 + 0.16 * big + 0.09 * fine); float k = vor(uv * 3.0 + (fbm(uv, 7.0, 4) - 0.5) * 1.1, 3.0).w; float cr = (1.0 - smoothstep(0.0, 0.012, k)) * smoothstep(0.56, 0.66, fbm(uv + 0.6, 3.0, 3)); c *= 1.0 - 0.45 * cr; h = 0.4 + 0.35 * fine + 0.25 * mid - 0.3 * cr;
      } else if (uL == 6) {                                     // tuğla 24×7,5 cm
        vec4 b = blocks(uv, vec2(10.0, 32.0), 0.0075, vec2(2.4)); float r = h1(b.yz + 5.0), r2 = h1(b.yz + 25.0);
        c = mix(vec3(0.36, 0.13, 0.075), vec3(0.50, 0.215, 0.125), r); c = mix(c, vec3(0.19, 0.095, 0.08), step(0.86, r2)); c *= 0.78 + 0.3 * mid + 0.22 * fine; c = mix(vec3(0.47, 0.44, 0.39) * (0.8 + 0.3 * fine), c, b.x); h = 0.2 + b.w * 0.55 + 0.12 * r + 0.13 * fine;
      } else if (uL == 7) {                                     // kesme taş 120×60 cm
        vec4 b = blocks(uv, vec2(4.0, 8.0), 0.011, vec2(4.8)); float r = h1(b.yz + 7.0), vein = fbm(uv * vec2(1.0, 1.0) + 0.2, 6.0, 5);
        c = mix(vec3(0.60, 0.545, 0.46), vec3(0.70, 0.65, 0.565), r) * (0.80 + 0.28 * vein + 0.12 * fine); c = mix(c * 0.42, c, b.x); h = 0.25 + 0.5 * b.w + 0.15 * vein + 0.08 * fine;
      } else if (uL == 8) {                                     // alüminyum levha
        vec2 e2 = min(uv, 1.0 - uv) * 3.2; float j = smoothstep(0.006, 0.014, min(e2.x, abs(e2.y))); c = vec3(0.62, 0.63, 0.64) * (0.94 + 0.08 * big + 0.03 * vn2(uv * vec2(8.0, 700.0), vec2(8.0, 700.0))); c *= 0.35 + 0.65 * j; h = 0.3 + 0.5 * j;
      } else if (uL == 9) {                                     // oluklu sac
        float w = 0.5 + 0.5 * cos(uv.x * 6.2831853 * 12.0); w = smoothstep(0.15, 0.85, w); c = vec3(0.60, 0.61, 0.60) * (0.72 + 0.28 * w) * (0.88 + 0.2 * big); float ru = smoothstep(0.62, 0.8, fbm(uv + 0.2, 6.0, 4)); c = mix(c, vec3(0.28, 0.14, 0.07), ru * 0.5); h = w;
      } else if (uL == 10) {                                    // çakıllı teras
        vec4 v = vor(uv * 95.0, 95.0); c = mix(vec3(0.27, 0.265, 0.25), vec3(0.46, 0.445, 0.41), v.z) * (0.55 + 0.6 * (1.0 - smoothstep(0.1, 0.6, v.x))) * (0.8 + 0.4 * big); float pd = smoothstep(0.60, 0.68, fbm(uv + 0.8, 3.0, 4)); c *= 1.0 - 0.42 * pd; h = (1.0 - smoothstep(0.1, 0.7, v.x)) * (1.0 - 0.6 * pd);
      } else if (uL == 11) {                                    // alaturka kiremit
        vec2 p = uv * vec2(12.0, 7.0); float rw = floor(p.y), cl = floor(p.x); vec2 f = fract(p); float arc = sqrt(max(0.0, 1.0 - pow(abs(f.x - 0.5) * 2.15, 2.0))), lap = f.y, r = h1(vec2(cl, rw) + 4.0), r2 = h1(vec2(cl, rw) + 31.0);
        c = mix(vec3(0.42, 0.155, 0.075), vec3(0.60, 0.27, 0.145), r); c = mix(c, vec3(0.24, 0.13, 0.09), step(0.84, r2) * 0.8); c *= (0.40 + 0.6 * arc) * (0.72 + 0.28 * smoothstep(0.0, 0.14, lap)) * (0.8 + 0.35 * mid); h = 0.15 + 0.6 * arc + 0.22 * (1.0 - lap);
      } else if (uL == 12) {                                    // kaya
        float r = abs(fbm(uv, 4.0, 7) - 0.5) * 2.0, q = fbm(uv + 0.33, 7.0, 6); vec4 v = vor(uv * 7.0 + (q - 0.5) * 1.4, 7.0); float cr = smoothstep(0.0, 0.12, v.w); c = mix(vec3(0.235, 0.215, 0.185), vec3(0.40, 0.37, 0.32), q) * (0.55 + 0.45 * cr) * (0.75 + 0.4 * fine); h = 0.5 * (1.0 - r) + 0.3 * q + 0.2 * cr;
      } else if (uL == 13) {                                    // toprak
        vec4 v = vor(uv * 70.0, 70.0); c = mix(vec3(0.20, 0.145, 0.09), vec3(0.33, 0.255, 0.17), big) * (0.75 + 0.4 * fine); c = mix(c, vec3(0.36, 0.33, 0.28), (1.0 - smoothstep(0.1, 0.34, v.x)) * step(0.7, v.z)); h = 0.4 * big + 0.3 * fine + 0.3 * (1.0 - smoothstep(0.1, 0.4, v.x)) * v.z;
      } else if (uL == 14) {                                    // mozaik karo 10 cm
        vec2 p = uv * 32.0, id = floor(p), f = fract(p), e2 = min(f, 1.0 - f); float j = smoothstep(0.03, 0.08, min(e2.x, e2.y)), r = h1(id + 6.0); c = vec3(0.68, 0.67, 0.65) * (0.72 + 0.4 * r); c = mix(vec3(0.33), c, j); h = 0.3 + 0.5 * j + 0.1 * r;
      } else {                                                  // ahşap kalas
        vec2 p = uv * vec2(1.0, 20.0); float rw = floor(p.y), f = fract(p.y), j = smoothstep(0.03, 0.09, min(f, 1.0 - f)), r = h1(vec2(rw, 3.0)), g = vn2(vec2(uv.x * 14.0 + floor(r * 14.0), uv.y * 420.0), vec2(14.0, 420.0)); c = mix(vec3(0.20, 0.125, 0.07), vec3(0.36, 0.245, 0.145), r * 0.5 + g * 0.5) * (0.3 + 0.7 * j); h = 0.2 + 0.6 * j + 0.15 * g;
      }
      gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(h, 0.0, 1.0));
    }`;
  const NRM = `
    varying vec2 vUv; precision highp sampler2DArray; uniform sampler2DArray uA; uniform float uLf, uK, uR, uPx;
    float hh(vec2 o) { return texture(uA, vec3(fract(vUv + o * uPx), uLf)).a; }
    void main() {
      float h = hh(vec2(0.0)), l = hh(vec2(-1.0, 0.0)), r = hh(vec2(1.0, 0.0)), d = hh(vec2(0.0, -1.0)), u = hh(vec2(0.0, 1.0));
      vec2 n = vec2(l - r, d - u) * uK; n /= sqrt(1.0 + dot(n, n));
      float av = 0.0; for (int i = 0; i < 8; i++) { float a = float(i) * 0.7853982; av += hh(vec2(cos(a), sin(a)) * 5.0); }
      float ao = clamp(1.0 + (h - av / 8.0) * 1.3, 0.35, 1.0);
      gl_FragColor = vec4(n * 0.5 + 0.5, clamp(uR + (0.5 - h) * 0.16, 0.03, 1.0), ao);
    }`;

  function mips(rt) {
    const r = Gfx.renderer, gl = r.getContext(), t = r.properties.get(rt.texture).__webglTexture;
    r.state.bindTexture(gl.TEXTURE_2D_ARRAY, t); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture();
  }
  function build() {
    const want = Gfx.quality === 'low' || (Gfx.quality === 'medium' && Gfx.small) ? 512 : 1024;
    if (A && res >= want) return;
    if (A) { A.dispose(); if (N) N.dispose(); }
    res = want;
    const mk = () => { const t = new THREE.WebGLArrayRenderTarget(res, res, 16); t.depthBuffer = false; Object.assign(t.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false, anisotropy: Gfx.maxAniso() }); return t; };
    A = mk(); N = Gfx.small ? null : mk(); paint();                          // telefondaki kısa yüzey kodu ikinci diziyi hiç okumaz
    U.uMatA.value = A.texture; U.uMatN.value = N && N.texture;
    if (!signT) { signT = lastUse(shopSigns()); leafT = lastUse(leaves()); U.uShop.value = signT; }
  }
  function paint() {
    const g = Gfx.fsMat(GEN, { uL: { value: 0 } }), n = Gfx.fsMat(NRM, { uA: { value: null }, uLf: { value: 0 }, uK: { value: 1 }, uR: { value: 0.8 }, uPx: { value: 1 / res } });
    for (let i = 0; i < 16; i++) { g.uniforms.uL.value = i; Gfx.pass(g, A, i); }
    Gfx.renderer.setRenderTarget(null); mips(A);
    n.uniforms.uA.value = A.texture;
    if (N) for (let i = 0; i < 16; i++) { n.uniforms.uLf.value = i; n.uniforms.uK.value = PROP[i][0] * res / 512 * 1.2; n.uniforms.uR.value = PROP[i][1]; Gfx.pass(n, N, i); }
    Gfx.renderer.setRenderTarget(null); if (N) mips(N); Gfx.drop(g); Gfx.drop(n); shops(true);
  }
  /* Dükkân içleri açılışta bir kez resme çizilir (6,4 × 3,2 m'lik levhalar): cephe gölgelendiricisi yalnızca doku okur, kısa ve hızlı kalır.
     shA: arka duvar, 7 tür × 4 düzen (rgb = renk, a = ışıma) · shB: camın arkasındaki sergi, 8 tür × 2 düzen (a: 0..½ kaplama, ½..1 ışıma) */
  function shops(force) {
    if (!Gfx.shops) return; const S = Gfx.small ? 256 : Gfx.quality === 'medium' ? 512 : 1024; if (shS >= S && !force) return;
    if (!shA || shS < S) {
      if (shA) { shA.dispose(); shB.dispose(); } shS = S; const mk = (w, n) => { const t = new THREE.WebGLArrayRenderTarget(w, w / 2, n); t.depthBuffer = false; Object.assign(t.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, anisotropy: 2 }); return t; };
      shA = mk(S / 2, 28); shB = mk(S, 16); U.uSrA.value = shA.texture; U.uSrB.value = shB.texture;
    }
    const F = (wall, k) => Gfx.fsMat('varying vec2 vUv; uniform vec3 uH; uniform float uSa;\nvec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }\n' + (wall ? SHOP_W : SHOP_L) + (wall
      ? 'void main() { vec3 em = vec3(0.0), c = shWall(vUv * vec2(6.4, 3.2), float(SHT) * 0.1, uH, uSa, em); gl_FragColor = vec4(sqrt(clamp(c, 0.0, 1.0)), clamp(dot(em, vec3(0.4, 0.4, 0.2)) * 0.5, 0.0, 1.0)); }'
      : 'void main() { vec3 em = vec3(0.0); vec4 c = shLay(vUv * vec2(6.4, 3.2), float(SHT) * 0.1, uH, uSa, em); float e = clamp(max(em.r, max(em.g, em.b)) * 0.25, 0.0, 1.0); gl_FragColor = vec4(sqrt(clamp(c.rgb, 0.0, 1.0)), c.a * (0.5 + 0.5 * e)); }'), { uH: { value: new THREE.Vector3() }, uSa: { value: 0.01 } }, { SHT: k }), rng = new RNG(4117), run = (m, t, a, n, w) => { for (let i = 0; i < n; i++) { m.uniforms.uH.value.set(rng.next(), (i + 0.2 + 0.6 * rng.next()) / n, rng.next()); m.uniforms.uSa.value = 6.4 / w * 0.6; Gfx.pass(m, t, a * n + i); } Gfx.drop(m); };
    for (let k = 0; k < 7; k++) run(F(true, k * 10), shA, k, 4, S / 2); for (let k = 0; k < 8; k++) run(F(false, k === 7 ? 42 : k * 10), shB, k, 2, S);
    Gfx.renderer.setRenderTarget(null); mips(shA); mips(shB);
  }

  /* ---------------- Dükkân tabelaları (4×16) ---------------- */
  const SHOPS = ['FIRIN', 'ECZANE', 'KIRTASİYE', 'BERBER', 'TERZİ', 'LOKANTA', 'ÇAY EVİ', 'BAKKAL', 'MANAV', 'KASAP', 'ÇİÇEKÇİ', 'GÖZLÜKÇÜ', 'SAATÇİ', 'KUYUMCU', 'TAMİRHANE', 'BİSİKLET', 'DÖNERCİ', 'BALIKÇI', 'PASTANE', 'KAHVECİ', 'OYUNCAKÇI', 'PLAKÇI', 'EMLAK OFİSİ', 'KURU TEMİZLEME', 'HIRDAVAT', 'KUAFÖR', 'NALBUR', 'ELEKTRİKÇİ', 'HALICI', 'SAHAF', 'DONDURMACI', 'ÇİLİNGİR',
    'PİDECİ', 'KÖFTECİ', 'BÖREKÇİ', 'ANTİKACI', 'MOBİLYA', 'AYAKKABI', 'FOTOĞRAFÇI', 'MATBAA', 'SPOR SALONU', 'MÜZİK EVİ', 'VETERİNER', 'TESİSATÇI', 'AKTAR', 'TÜTÜNCÜ', 'ŞARKÜTERİ', 'BALIK EVİ', 'BANKA', 'NOTER', 'DİŞ KLİNİĞİ', 'GALERİ', 'SİNEMA', 'PASAJ', 'OTEL', 'KİTABEVİ', 'ÇORBACI', 'TATLICI', 'BÜFE', 'GİYİM', 'PERDECİ', 'AVİZECİ', 'KÜTÜPHANE', 'BİLGİSAYAR'];
  /* dükkân türü: tabeladaki sırayla */
  const STYPE = '2003122062655547222200314344302422253133303400023333303022011505';
  const BOARD = [['#7a1512', '#f7ead0'], ['#12402c', '#efe6c8'], ['#14284a', '#ffffff'], ['#f0ead9', '#26211c'], ['#1a1a1c', '#ffc53a'], ['#b8860f', '#1a140a'], ['#0f4c56', '#f2f2ea'], ['#5a2340', '#ffe3ef'], ['#e9e9e6', '#a3161d'], ['#2c2c2e', '#f5f5f2'], ['#c4501a', '#fff4e2'], ['#3b5b23', '#f6f3dd']];
  function shopSigns() {
    const Q = Gfx.small ? 0.5 : 1, c = makeCanvas(2048 * Q, 2048 * Q), g = c.getContext('2d'), rng = new RNG(4711); g.scale(Q, Q);
    for (let i = 0; i < 64; i++) {
      const x = (i % 4) * 512, y = (i >> 2) * 128, p = BOARD[(i * 5 + (i >> 4)) % BOARD.length], name = SHOPS[i];
      g.fillStyle = p[0]; g.fillRect(x, y, 512, 128);
      const gr = g.createLinearGradient(0, y, 0, y + 128); gr.addColorStop(0, 'rgba(255,255,255,.16)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = gr; g.fillRect(x, y, 512, 128);
      g.strokeStyle = p[1]; g.globalAlpha = 0.55; g.lineWidth = 4; if (i % 3) g.strokeRect(x + 12, y + 12, 488, 104); g.globalAlpha = 1;
      const f = ['900 78px "Big Shoulders Stencil", Impact, sans-serif', '700 70px Georgia, "Times New Roman", serif', '700 66px "Barlow Semi Condensed", "Arial Narrow", sans-serif', 'italic 700 68px Georgia, serif'][i % 4];
      g.font = f; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = p[1];
      const w = g.measureText(name).width, s = Math.min(1, 430 / w); g.save(); g.translate(x + 256, y + 68); g.scale(s, 1); g.fillText(name, 0, 0); g.restore();
      for (let k = 0; k < 90; k++) { g.fillStyle = 'rgba(0,0,0,' + rng.range(0.02, 0.10) + ')'; g.fillRect(x + rng.next() * 512, y + rng.next() * 128, rng.range(1, 26), rng.range(1, 3)); }
    }
    return canvasTexture(c, true, false, Gfx.maxAniso());
  }
  /* Yaprak kümesi: saydam zeminde yüzlerce yaprak (2×2: iki yapraklı, bir çam, bir çalı) */
  function leaves() {
    const S = 1024, c = makeCanvas(S, S), g = c.getContext('2d'), rng = new RNG(99);
    for (let q = 0; q < 4; q++) {
      const ox = (q % 2) * 512, oy = (q >> 1) * 512; g.save(); g.beginPath(); g.rect(ox + 4, oy + 4, 504, 504); g.clip();
      const pine = q === 2, n = pine ? 620 : 520;
      for (let i = 0; i < n; i++) {
        const a = rng.next() * TAU, r = Math.pow(rng.next(), 0.62) * 235, x = ox + 256 + Math.cos(a) * r, y = oy + 256 + Math.sin(a) * r, l = rng.next(), k = 0.45 + 0.65 * i / n;
        const col = pine ? [40 + l * 26, 66 + l * 34, 40 + l * 20] : q === 3 ? [70 + l * 40, 96 + l * 40, 40 + l * 20] : [66 + l * 52, 98 + l * 52, 34 + l * 22];
        g.fillStyle = 'rgb(' + col.map(v => Math.round(clamp(v * k * 1.25, 0, 255))).join(',') + ')';
        g.save(); g.translate(x, y); g.rotate(pine ? a + rng.range(-0.5, 0.5) : rng.next() * TAU);
        if (pine) { g.fillRect(-26, -2, 52, 4); g.fillRect(-20, -6, 40, 2.5); } else { const w = rng.range(9, 17), h = w * rng.range(0.42, 0.62); g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -h * 1.7, w, 0); g.quadraticCurveTo(0, h * 1.7, -w, 0); g.fill(); g.strokeStyle = 'rgba(20,30,8,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-w, 0); g.lineTo(w, 0); g.stroke(); }
        g.restore();
      }
      g.restore();
    }
    return canvasTexture(c, true, false, 4);
  }

  /* ---------------- Cephe türleri ----------------
     win: pencere boşluğu (hücre oranı) · rec: derinlik · mx,my: kayıt sayısı · fr: çerçeve kalınlığı · lay: duvar malzemesi · cw,ch: hücre ölçüsü
     kind: 0 oda, 1 dükkân, 2 lobi, 3 panjur, 4 kepenk · lit: gece yanan oranı · bl: perde/jaluzi oranı · f0: cam yansıtma rengi · fc: çerçeve rengi · sp: kat arası dolu cam · sill: denizlik */
  const ALL = [-1, -1, 2, 2];
  const STYLES = [
    { win: ALL, rec: 0.05, mx: 6, my: 3, fr: 0.028, lay: L.PANEL, lit: 0.34, bl: 0.24, f0: [0.20, 0.255, 0.285], fc: 0.35, sp: 0.27 },            // 0 cam giydirme
    { win: [0.2, 0.26, 0.8, 0.84], rec: 0.38, mx: 2, my: 1, fr: 0.05, lay: L.CONCRETE, lit: 0.42, bl: 0.5, f0: [0.06, 0.07, 0.075], fc: 0.12, sill: 1 },   // 1 prekast beton
    { win: [0.27, 0.22, 0.73, 0.79], rec: 0.24, mx: 1, my: 2, fr: 0.07, lay: L.BRICK, lit: 0.46, bl: 0.55, f0: [0.05, 0.055, 0.06], fc: 0.85, sill: 1 },   // 2 tuğla
    { win: [-1, 0.30, 2, 0.82], rec: 0.26, mx: 6, my: 1, fr: 0.035, lay: L.PANEL, lit: 0.42, bl: 0.4, f0: [0.085, 0.10, 0.11], fc: 0.25 },              // 3 yatay bant
    { win: [0.21, 0.20, 0.79, 0.80], rec: 0.2, mx: 2, my: 1, fr: 0.075, lay: L.PLASTER, lit: 0.5, bl: 0.6, f0: [0.05, 0.055, 0.06], fc: 0.92, sill: 1 },    // 4 sıvalı apartman
    { win: [0.12, 0.72, 0.88, 0.91], rec: 0.06, mx: 4, my: 1, fr: 0.05, lay: L.CORR, lit: 0.3, bl: 0, f0: [0.06, 0.07, 0.075], fc: 0.3 },               // 5 depo
    { win: [0.17, -1, 0.83, 2], rec: 0.6, mx: 2, my: 3, fr: 0.04, lay: L.STONE, lit: 0.4, bl: 0.3, f0: [0.08, 0.095, 0.105], fc: 0.15, sp: 0.24 },        // 6 dikey payanda
    { win: [0.29, 0.17, 0.71, 0.80], rec: 0.32, mx: 2, my: 2, fr: 0.06, lay: L.STONE, lit: 0.45, bl: 0.5, f0: [0.05, 0.055, 0.06], fc: 0.75, sill: 1 },     // 7 klasik taş
    { win: ALL, rec: 0.05, mx: 3, my: 3, fr: 0.03, lay: L.PANEL, lit: 0.36, bl: 0.2, f0: [0.075, 0.085, 0.095], fc: 0.06, sp: 0.22 },                 // 8 koyu cam
    { win: [3, 3, 4, 4], rec: 0, mx: 1, my: 1, fr: 0.05, lay: L.PLASTER, lit: 0, bl: 0, f0: [0.05, 0.05, 0.05], fc: 0.5 },                           // 9 sağır sıva duvar
    { win: [3, 3, 4, 4], rec: 0, mx: 1, my: 1, fr: 0.05, lay: L.BRICK, lit: 0, bl: 0, f0: [0.05, 0.05, 0.05], fc: 0.5 },                             // 10 sağır tuğla duvar
    { win: [0.2, 0.18, 0.8, 0.81], rec: 0.18, mx: 2, my: 1, fr: 0.07, lay: L.MOSAIC, lit: 0.5, bl: 0.6, f0: [0.05, 0.055, 0.06], fc: 0.15, sill: 1 },      // 11 mozaik apartman
    { win: [0.035, 0.09, 0.965, 0.73], rec: 0.42, mx: 4, my: 1, fr: 0.05, lay: L.GRANITE, cw: 6.4, ch: 4.5, kind: 1, lit: 0.86, bl: 0, f0: [0.05, 0.055, 0.06], fc: 0.1 },   // 12 dükkân
    { win: [0.05, 0.015, 0.95, 0.90], rec: 0.7, mx: 3, my: 3, fr: 0.05, lay: L.GRANITE, cw: 4.8, ch: 8, kind: 2, lit: 0.95, bl: 0, f0: [0.07, 0.08, 0.085], fc: 0.1 },       // 13 lobi
    { win: [0.03, 0.05, 0.97, 0.95], rec: 0.12, mx: 1, my: 1, fr: 0.06, lay: L.PANEL, kind: 3, lit: 0, bl: 0, f0: [0.05, 0.05, 0.05], fc: 0.2 },          // 14 tesisat katı
    { win: [0.10, 0.0, 0.90, 0.80], rec: 0.2, mx: 1, my: 1, fr: 0.04, lay: L.CORR, cw: 6.4, ch: 5, kind: 4, lit: 0, bl: 0, f0: [0.05, 0.05, 0.05], fc: 0.2 }              // 15 yükleme kapısı
  ];
  const BAY = 3.2, FLOOR = 3.5, table = [];
  for (const s of STYLES) {
    s.cw = s.cw || BAY; s.ch = s.ch || FLOOR;
    const V = (a, b, c, d) => table.push(new THREE.Vector4(a, b, c, d));
    V(s.win[0], s.win[1], s.win[2], s.win[3]); V(s.rec, s.mx, s.my, s.fr); V(s.lay, 1 / SIZE[s.lay], s.cw, s.ch); V(s.kind || 0, s.lit, s.bl, s.sill || 0); V(s.f0[0], s.f0[1], s.f0[2], s.fc); V(s.sp || 0, PROP[s.lay][1], 0, 0);
  }
  const U = {
    uMatA: { value: null }, uMatN: { value: null }, uShop: { value: null }, uFS: { value: table }, uWinK: { value: 0 }, uSignK: { value: 0.2 }, uLampK: { value: 0 }, uShT: { value: [] }, uSrA: { value: null }, uSrB: { value: null }, uDet: { value: 2 }, uRain: { value: 0 },
    uLs: { value: SIZE.map((s, i) => new THREE.Vector4(1 / s, PROP[i][1], PROP[i][2], 0)) }
  };

  for (let i = 0; i < 16; i++) U.uShT.value.push(new THREE.Vector4(...STYPE.slice(i * 4, i * 4 + 4).split('').map(Number)));

  const COMMON_F = `
    precision highp sampler2DArray; uniform sampler2DArray uMatA, uMatN; uniform float uDet, uRain; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn, uReflY;
    vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`;

  /* Dükkân içleri. Tür, tabeladaki ada göre seçilir: 0 raf, 1 giyim, 2 yeme içme, 3 ofis, 4 atölye, 5 ışıltılı vitrin, 6 çiçek ve sebze.
     shWall: arka duvar; shLay: camın hemen arkasındaki sergi (alfa = kapladığı yer). Ölçüler metre, sa = yumuşatma payı */
  const SHOP_W = `
    #define SB(x, a, b) (smoothstep((a) - sa, (a) + sa, (x)) * (1.0 - smoothstep((b) - sa, (b) + sa, (x))))
    #define UN(x, b) (1.0 - smoothstep((b) - sa, (b) + sa, (x)))
    vec3 shWall(vec2 q, float ty, vec3 h, float sa, inout vec3 em) {
      vec3 c, base = mix(vec3(0.60, 0.55, 0.47), vec3(0.62, 0.63, 0.62), h.z);
      if (ty < 0.5) {
        float u = q.x / 1.12, bay = floor(u), fx = fract(u) * 1.12, sh = floor(q.y / 0.42), fy = q.y - sh * 0.42; vec3 g = h33(vec3(bay, sh, h.x * 57.0));
        float wI = 0.075 + 0.12 * g.x, it = floor(fx / wI), ix = fx - it * wI, hI = 0.17 + 0.15 * g.y; vec3 k = h33(vec3(it, sh + bay * 7.0, h.y * 31.0)), pc = mix(vec3(0.62, 0.59, 0.53), 0.06 + 0.72 * g.zxy * g.zxy, 0.62) * (0.62 + 0.6 * k.x); hI += 0.04 * k.y;
        pc = mix(pc, mix(vec3(0.75), pc * 0.4, step(0.5, k.z)), 0.6 * SB(fy, hI * 0.32, hI * 0.66)); c = vec3(0.13, 0.12, 0.11);
        c = mix(c, pc, SB(ix, 0.006, wI - 0.003) * UN(fy, hI)); c = mix(c, vec3(0.52, 0.48, 0.42), UN(fy, 0.03)); c *= 0.62 + 0.55 * smoothstep(0.0, 0.42, fy); c = mix(c, vec3(0.50, 0.47, 0.42), 1.0 - SB(fx, 0.03, 1.09));
        float up = smoothstep(2.32 - sa, 2.32 + sa, q.y); c = mix(c, base, up); c = mix(c, mix(vec3(0.62, 0.10, 0.07), vec3(0.08, 0.28, 0.42), step(0.5, h.y)), SB(q.y, 2.36, 2.62)); em += vec3(1.0, 0.94, 0.84) * SB(q.y, 2.30, 2.35) * 1.6;
      } else if (ty < 1.5) {
        vec3 g = h33(vec3(floor(q.x / 0.72), 1.0, h.y * 20.0)), k = h33(vec3(floor(q.x / 0.06), 3.0, h.x * 40.0)); float ln = 0.55 + 0.45 * g.y, cu = abs(fract(q.x / 0.06) - 0.5) * 2.0; vec3 cl = mix(vec3(0.42, 0.40, 0.37), 0.04 + 0.62 * g * g, 0.7) * (0.55 + 0.55 * k.x) * (1.0 - 0.45 * cu * cu);
        c = base * 1.06; c *= 1.0 - 0.35 * SB(q.y, 0.35, 1.72); c = mix(c, cl, SB(q.y, 1.62 - ln, 1.62) * SB(fract(q.x / 0.72) * 0.72, 0.05, 0.67)); c = mix(c, vec3(0.30), SB(q.y, 1.65, 1.68));
        vec3 f = h33(vec3(floor(q.x / 0.36), floor(q.y / 0.075), 5.0)); c = mix(c, mix(vec3(0.55), 0.08 + 0.6 * f * f, 0.55), SB(q.y, 2.02, 2.02 + 0.075 * floor(2.0 + 3.0 * h33(vec3(floor(q.x / 0.36), 2.0, h.z * 9.0)).x)) * SB(fract(q.x / 0.36), 0.08, 0.92)); c = mix(c, vec3(0.34, 0.26, 0.18), SB(q.y, 1.98, 2.02));
        float sp = abs(fract(q.x / 1.6) - 0.5) * 1.6; em += vec3(1.0, 0.86, 0.66) * 0.5 * exp(-sp * sp * 3.0) * smoothstep(1.2, 2.9, q.y) * step(q.y, 3.1);
      } else if (ty < 2.5) {
        vec2 t = q / vec2(0.2, 0.1); t.x += 0.5 * mod(floor(t.y), 2.0); vec2 tf = abs(fract(t) - 0.5); c = mix(vec3(0.66, 0.63, 0.57), vec3(0.20, 0.36, 0.34), step(0.62, h.x)) * (0.86 + 0.2 * h33(vec3(floor(t), 4.0)).x) * (1.0 - 0.35 * step(sa, 0.02) * step(0.46, max(tf.x, tf.y * 0.96)));
        c = mix(c, mix(vec3(0.27, 0.16, 0.09), vec3(0.34, 0.22, 0.13), h33(vec3(floor(q.x / 0.14), 8.0, 1.0)).x), UN(q.y, 1.12)); float m = q.x / 1.7, mf = fract(m) * 1.7; float bd = SB(mf, 0.12, 1.58) * SB(q.y, 1.72, 2.62); vec3 r = h33(vec3(floor(m), floor(q.y / 0.105), h.y * 17.0));
        vec3 bc = vec3(0.022, 0.026, 0.024); bc = mix(bc, vec3(0.62, 0.58, 0.48), SB(fract(q.y / 0.105), 0.34, 0.66) * SB(mf, 0.2, 0.55 + 0.45 * r.x) * step(q.y, 2.44) * step(0.12, r.y)); bc = mix(bc, vec3(0.75, 0.62, 0.30), SB(fract(q.y / 0.105), 0.34, 0.66) * SB(mf, 1.34, 1.48) * step(q.y, 2.44) * step(0.12, r.y)); bc = mix(bc, vec3(0.70, 0.42, 0.12), SB(q.y, 2.48, 2.56) * SB(mf, 0.4, 1.3)); c = mix(c, bc, bd);
        vec3 b = h33(vec3(floor(q.x / 0.095), 2.0, h.z * 9.0)); float bh = 0.18 + 0.14 * b.x; c = mix(c, mix(vec3(0.30, 0.17, 0.05), 0.1 + 0.6 * b * b, 0.6), SB(fract(q.x / 0.095), 0.16, 0.84) * SB(q.y, 1.24, 1.24 + bh)); c = mix(c, vec3(0.30, 0.19, 0.11), SB(q.y, 1.20, 1.24)); em += vec3(1.0, 0.66, 0.34) * 0.35 * SB(q.y, 1.12, 1.20);
      } else if (ty < 3.5) {
        c = mix(base * 1.12, mix(vec3(0.12, 0.25, 0.38), vec3(0.38, 0.12, 0.10), step(0.66, h.y)), UN(q.y, 1.02) * step(0.4, h.x)); float m = q.x / 1.35, mf = abs(fract(m) - 0.5) * 1.35; vec3 r = h33(vec3(floor(m), 6.0, h.z * 19.0)); vec2 s = vec2(0.26 + 0.16 * r.x, 0.32 + 0.10 * r.y); vec2 d = vec2(mf, abs(q.y - 1.72)) - s; float fr = max(d.x, d.y);
        vec3 pic = mix(0.12 + 0.6 * r, vec3(0.62), 0.35) * (0.7 + 0.5 * smoothstep(-0.3, 0.3, sin(mf * 7.0 + r.z * 6.0) * 0.3 + q.y - 1.7)); c = mix(c, vec3(0.06), UN(fr, 0.03)); c = mix(c, vec3(0.74), UN(fr, 0.0)); c = mix(c, pic, UN(fr, -0.05)); em += vec3(0.95, 0.98, 1.0) * 0.22 * smoothstep(1.9, 3.0, q.y);
      } else if (ty < 4.5) {
        c = mix(vec3(0.40, 0.27, 0.13), vec3(0.26, 0.29, 0.32), step(0.5, h.x)); vec2 t = q / vec2(0.30, 0.36), i = floor(t), f = (fract(t) - 0.5) * vec2(0.30, 0.36); vec3 k = h33(vec3(i, h.y * 23.0)); float a = (k.x - 0.5) * 0.7; f = mat2(cos(a), sin(a), -sin(a), cos(a)) * f; float sd = k.y < 0.35 ? abs(length(f) - 0.075) - 0.018 : k.y < 0.7 ? max(abs(f.x) - 0.018, abs(f.y) - 0.13) : min(max(abs(f.x) - 0.014, abs(f.y) - 0.12), max(abs(f.x) - 0.06, abs(f.y - 0.10) - 0.026));
        c = mix(c, mix(vec3(0.10), vec3(0.46, 0.45, 0.43), k.z) + step(0.8, k.x) * vec3(0.35, 0.05, 0.02), UN(sd, 0.0) * SB(q.y, 1.08, 2.7)); vec2 b = q / vec2(0.24, 0.18), bi = floor(b), bf = fract(b); vec3 bk = h33(vec3(bi, 3.0)); vec3 bc = bk.x < 0.33 ? vec3(0.42, 0.06, 0.04) : bk.x < 0.66 ? vec3(0.05, 0.14, 0.36) : vec3(0.52, 0.36, 0.04); c = mix(c, bc * (0.45 + 0.7 * step(0.45, bf.y) * step(bf.y, 0.93)) * SB(bf.x, 0.05, 0.95), UN(q.y, 1.02)); em += vec3(0.95, 0.98, 1.0) * 0.12 * smoothstep(2.2, 3.0, q.y);
      } else if (ty < 5.5) {
        c = mix(vec3(0.055, 0.045, 0.05), vec3(0.12, 0.075, 0.045), h.x); vec2 t = q / vec2(0.78, 0.60), i = floor(t), f = (fract(t) - 0.5) * vec2(0.78, 0.60); vec3 k = h33(vec3(i, h.y * 29.0)); float ni = UN(max(abs(f.x) - 0.30, abs(f.y) - 0.21), 0.0) * SB(q.y, 0.6, 2.98); float g = ni * (0.35 + 0.65 * smoothstep(-0.25, 0.21, f.y)); vec3 lc = mix(vec3(1.0, 0.78, 0.50), vec3(0.72, 0.88, 1.0), step(0.6, h.z));
        c = mix(c, vec3(0.42, 0.38, 0.33), ni); float it = k.x < 0.5 ? length((f + vec2(0.0, 0.10)) * vec2(1.0, 0.8)) - 0.075 : max(abs(f.x) - 0.12, abs(f.y + 0.07) - 0.10); vec3 ic = mix(vec3(0.72, 0.50, 0.16), 0.1 + 0.6 * k, step(0.55, k.z)); c = mix(c, ic, UN(it, 0.0) * ni); em += lc * g * 0.5 * (1.0 - 0.7 * UN(it, 0.0));
      } else {
        c = mix(vec3(0.46, 0.50, 0.38), base, h.y); float st = floor(q.y / 0.46), fy = q.y - st * 0.46; vec2 b = vec2(q.x / 0.11 + mod(floor(fy / 0.10), 2.0) * 0.5, fy / 0.10), bi = floor(b), bf = fract(b) - 0.5; vec3 g = h33(vec3(floor(q.x / 0.62), st, h.x * 33.0)), k = h33(vec3(bi, st)); vec3 pc = g.x < 0.25 ? vec3(0.62, 0.08, 0.04) : g.x < 0.45 ? vec3(0.70, 0.34, 0.03) : g.x < 0.65 ? vec3(0.16, 0.34, 0.05) : g.x < 0.82 ? vec3(0.72, 0.56, 0.05) : vec3(0.60, 0.16, 0.34);
        float ball = UN(length(bf) - 0.47, 0.0); vec3 f = mix(vec3(0.05, 0.10, 0.02), pc * (0.7 + 0.5 * k.x) * (0.65 + 0.7 * smoothstep(-0.5, 0.5, bf.y)), ball); f = mix(f, vec3(0.34, 0.23, 0.12), UN(fy, 0.11)); f = mix(f, vec3(0.06), 1.0 - SB(fract(q.x / 0.62) * 0.62, 0.012, 0.608)); c = mix(c, f, UN(q.y, 1.84) * step(fy, 0.36)); c = mix(c, vec3(0.05, 0.07, 0.03), UN(q.y, 1.84) * step(0.36, fy));
      }
      return c;
    }`, SHOP_L = SHOP_W.slice(0, SHOP_W.indexOf('vec3 shWall')) + `
    vec4 shLay(vec2 q, float ty, vec3 h, float sa, inout vec3 em) {
      vec3 c = vec3(0.0); float a = 0.0;
      #define PUT(col, m) { float mm = (m); c = mix(c, (col), mm); a = max(a, mm); }
      if (ty < 0.5) {
        float u = q.x / 1.9 + h.x; vec3 k = h33(vec3(floor(u), 2.0, h.y * 40.0)); float x = (fract(u) - 0.5) * 1.9; if (k.x > 0.35) { float ht = 0.62 + 0.26 * floor(k.y * 3.0), st = floor(q.y / 0.26); vec2 b = vec2(fract((x + 0.45) / 0.30), fract(q.y / 0.26)); vec3 pc = 0.08 + 0.66 * k.yzx * k.yzx; pc = mix(pc, vec3(0.70, 0.66, 0.55), step(0.5, fract(st * 0.5)) * 0.35); PUT(pc * (0.55 + 0.5 * SB(b.x, 0.05, 0.95) * SB(b.y, 0.06, 0.94)) + 0.25 * SB(b.x, 0.25, 0.75) * SB(b.y, 0.35, 0.65), UN(abs(x) - 0.45, 0.0) * UN(q.y, ht)); }
      } else if (ty < 1.5) {
        PUT(vec3(0.58, 0.56, 0.52) * (0.8 + 0.2 * smoothstep(0.30, 0.42, q.y)), UN(q.y, 0.44)); float u = q.x / 1.28 + h.x, id = floor(u); vec3 k = h33(vec3(id, 9.0, h.y * 37.0)), g = h33(vec3(id, 4.0, h.z * 11.0)); float x = (fract(u) - 0.5) * 1.28 + (k.x - 0.5) * 0.35, y = q.y - 0.44, ax = abs(x);
        if (k.y > 0.12) { vec3 t = mix(vec3(0.60, 0.57, 0.52), 0.03 + 0.62 * g * g, 0.75), b = mix(vec3(0.05, 0.06, 0.09), 0.03 + 0.5 * g.zxy * g.zxy, step(0.5, k.z)); float fold = 0.84 + 0.16 * sin(x * 70.0 + y * 9.0); PUT(vec3(0.62, 0.58, 0.53), UN(length(vec2(x, y - 1.64) * vec2(1.18, 0.92)) - 0.10, 0.0)); PUT(vec3(0.62, 0.58, 0.53), UN(ax, 0.035) * SB(y, 1.46, 1.58)); PUT(vec3(0.45), UN(ax, 0.16) * UN(y, 0.02)); PUT(vec3(0.5), UN(ax, 0.012) * UN(y, 0.5));
          if (k.z > 0.45) { PUT(b * fold, UN(ax, mix(0.31, 0.15, clamp((y - 0.36) / 0.62, 0.0, 1.0))) * SB(y, 0.36, 1.0)); } else PUT(b * fold, UN(abs(ax - 0.085), 0.068) * SB(y, 0.05, 1.0)); PUT(t * fold * 0.9, UN(abs(ax - mix(0.25, 0.20, clamp((y - 0.8) / 0.55, 0.0, 1.0))), 0.042) * SB(y, 0.82, 1.42)); PUT(t * fold, UN(ax, mix(0.145, 0.205, smoothstep(0.98, 1.36, y))) * SB(y, 0.92, 1.48)); }
      } else if (ty < 2.5) {
        float u = q.x / 1.45 + h.x * 0.6, id = floor(u), x = (fract(u) - 0.5) * 1.45, ax = abs(x); vec3 k = h33(vec3(id, 7.0, h.y * 21.0)); PUT(vec3(0.03), UN(ax, 0.007) * smoothstep(2.42, 2.44, q.y)); float cn = UN(ax, mix(0.20, 0.05, clamp((q.y - 2.16) / 0.28, 0.0, 1.0))) * SB(q.y, 2.16, 2.44); PUT(mix(vec3(0.05, 0.05, 0.05), vec3(0.45, 0.13, 0.05), step(0.5, h.z)), cn); float bl = UN(length(vec2(x, q.y - 2.13)) - 0.055, 0.0); PUT(vec3(1.0, 0.8, 0.5), bl); em += vec3(1.0, 0.72, 0.38) * (bl * 5.0 + 0.16 * exp(-dot(vec2(x, q.y - 2.1), vec2(x, q.y - 2.1)) * 9.0));
        if (h.z > 0.45) { vec2 b = vec2(q.x / 0.17, q.y / 0.21), bf = fract(b) - 0.5; vec3 g = h33(vec3(floor(q.x / 0.85), floor(b.y), h.x * 13.0)), bk = h33(vec3(floor(b), 3.0)); vec3 fd = g.x < 0.4 ? vec3(0.50, 0.26, 0.08) : g.x < 0.62 ? vec3(0.62, 0.44, 0.20) : g.x < 0.8 ? vec3(0.42, 0.07, 0.05) : vec3(0.58, 0.54, 0.46); vec3 cs = mix(vec3(0.33, 0.30, 0.26), fd * (0.7 + 0.5 * bk.x) * (0.7 + 0.6 * smoothstep(-0.4, 0.4, bf.y)), UN(length(bf * vec2(1.0, 1.5)) - 0.44, 0.0)); cs = mix(cs, vec3(0.50), SB(fract(b.y), 0.0, 0.10)); vec3 lw = mix(vec3(0.30, 0.18, 0.10), vec3(0.55, 0.53, 0.49), step(0.7, h.x)) * (0.75 + 0.25 * step(0.06, fract(q.x / 0.62))); PUT(mix(lw, cs, smoothstep(0.60, 0.62, q.y)), UN(q.y, 1.20)); PUT(vec3(0.66), SB(q.y, 1.18, 1.22)); em += vec3(1.0, 0.86, 0.62) * 0.40 * SB(q.y, 0.63, 1.17); }
        else { float tx = abs(x - 0.1); vec3 wd = vec3(0.30, 0.17, 0.09); PUT(wd, UN(tx, 0.36) * SB(q.y, 0.73, 0.77)); PUT(vec3(0.05), UN(tx, 0.025) * UN(q.y, 0.73)); PUT(vec3(0.05), UN(tx, 0.20) * UN(q.y, 0.03)); float cx = abs(tx - 0.56); PUT(wd * 0.7, UN(cx, 0.17) * SB(q.y, 0.43, 0.47)); PUT(wd * 0.7, UN(abs(tx - 0.72), 0.018) * SB(q.y, 0.0, 0.88)); PUT(wd * 0.7, UN(abs(tx - 0.41), 0.016) * UN(q.y, 0.45)); PUT(vec3(0.7), UN(abs(tx - 0.13), 0.035) * SB(q.y, 0.77, 0.85) * step(0.3, k.x)); }
      } else if (ty < 3.5) {
        float x = q.x - 1.2 - 2.4 * h.x, ax = abs(x); vec3 wd = mix(vec3(0.52, 0.50, 0.47), vec3(0.32, 0.20, 0.11), step(0.5, h.y)); PUT(wd * 0.72, UN(ax, 0.78) * UN(q.y, 0.72)); PUT(wd * 1.1, UN(ax, 0.84) * SB(q.y, 0.72, 0.76)); PUT(vec3(0.03), UN(abs(x - 0.25), 0.27) * SB(q.y, 0.88, 1.22)); PUT(vec3(0.03), UN(abs(x - 0.25), 0.03) * SB(q.y, 0.76, 0.9)); PUT(vec3(0.05, 0.05, 0.06), UN(abs(x + 0.35), 0.22) * SB(q.y, 0.76, 1.28));
        float px = q.x - 5.55; PUT(vec3(0.55, 0.52, 0.48), UN(abs(px), 0.17 + 0.06 * q.y) * UN(q.y, 0.42)); vec2 lf = vec2(px, q.y - 1.02); float an = atan(lf.y, lf.x), lr = length(lf * vec2(1.0, 0.78)); PUT(mix(vec3(0.03, 0.09, 0.02), vec3(0.10, 0.24, 0.05), smoothstep(-0.4, 0.5, lf.y)), UN(lr - 0.42 * (0.62 + 0.38 * abs(sin(an * 5.0 + h.z * 6.0))), 0.0)); PUT(vec3(0.72, 0.75, 0.77), 0.32 * SB(q.y, 0.98, 1.30) * step(0.55, h.z));
      } else if (ty < 4.5) {
        float u = q.x / 2.1 + h.x, id = floor(u), x = (fract(u) - 0.5) * 2.1; vec3 k = h33(vec3(id, 5.0, h.y * 27.0)); if (ty > 4.1) { float s = abs(x) - 0.52, y = q.y - 0.36; vec3 fc = 0.08 + 0.62 * k * k; PUT(vec3(0.03), UN(abs(length(vec2(s, y)) - 0.33), 0.022)); PUT(vec3(0.4), UN(abs(length(vec2(s, y)) - 0.30), 0.006)); vec2 A = vec2(-0.52, 0.0), B = vec2(-0.16, 0.52), Cc = vec2(0.40, 0.50), Dd = vec2(-0.05, 0.02), Pq = vec2(x, y);
          #define SEG(P, Q) UN(length(Pq - (P) - ((Q) - (P)) * clamp(dot(Pq - (P), (Q) - (P)) / dot((Q) - (P), (Q) - (P)), 0.0, 1.0)), 0.017)
          PUT(fc, SEG(A, B)); PUT(fc, SEG(B, Cc)); PUT(fc, SEG(Cc, Dd)); PUT(fc, SEG(Dd, B)); PUT(fc, SEG(Dd, A)); PUT(vec3(0.35), SEG(Cc + vec2(-0.03, 0.14), vec2(0.52, 0.0))); PUT(vec3(0.03), UN(abs(x + 0.18), 0.11) * SB(y, 0.62, 0.66)); }
        else { float ht = 0.38 * floor(1.0 + 2.9 * k.y); vec2 b = vec2(fract((x + 0.6) / 0.6), fract(q.y / 0.38)); vec3 cb = vec3(0.42, 0.29, 0.17) * (0.8 + 0.3 * h33(vec3(floor((x + 0.6) / 0.6), floor(q.y / 0.38), k.z)).x); PUT(cb * (0.6 + 0.4 * SB(b.x, 0.03, 0.97) * SB(b.y, 0.04, 0.96)) * (1.0 - 0.25 * SB(b.x, 0.44, 0.56)), UN(abs(x) - 0.6, 0.0) * UN(q.y, ht)); }
      } else if (ty < 5.5) {
        PUT(mix(vec3(0.10, 0.015, 0.02), vec3(0.03, 0.035, 0.05), step(0.5, h.x)) * (0.7 + 0.5 * smoothstep(0.4, 0.85, q.y)), UN(q.y, 0.86)); float u = q.x / 0.42, id = floor(u), x = (fract(u) - 0.5) * 0.42; vec3 k = h33(vec3(id, 3.0, h.y * 51.0)); float ph = 0.90 + 0.22 * k.x; PUT(vec3(0.62, 0.60, 0.56), UN(abs(x), 0.09) * SB(q.y, 0.86, ph)); vec3 mc = mix(vec3(0.85, 0.62, 0.20), vec3(0.75, 0.78, 0.82), step(0.5, k.z)); float ri = UN(abs(length(vec2(x, q.y - ph - 0.075)) - 0.05), 0.014); PUT(mc, ri); em += mc * ri * 0.9 + vec3(1.0, 0.9, 0.75) * 0.30 * SB(q.y, 0.86, 1.5) * exp(-x * x * 60.0);
      } else {
        float tq = 1.05 - 0.0 * q.x; vec2 b = vec2(q.x / 0.125 + mod(floor(q.y / 0.105), 2.0) * 0.5, q.y / 0.105), bf = fract(b) - 0.5; vec3 g = h33(vec3(floor(q.x / 0.7), 12.0, h.x * 15.0)), k = h33(vec3(floor(b), 6.0)); vec3 pc = g.y < 0.3 ? vec3(0.66, 0.10, 0.05) : g.y < 0.5 ? vec3(0.74, 0.40, 0.04) : g.y < 0.7 ? vec3(0.62, 0.20, 0.42) : vec3(0.74, 0.62, 0.10); float lv = step(0.55, k.y) * step(0.5, h.y); vec3 f = mix(vec3(0.04, 0.10, 0.02), mix(pc, vec3(0.10, 0.26, 0.04), lv) * (0.65 + 0.6 * k.x) * (0.65 + 0.7 * smoothstep(-0.5, 0.5, bf.y)), UN(length(bf) - 0.48, 0.0)); f = mix(f, vec3(0.38, 0.26, 0.14) * (0.8 + 0.3 * step(0.5, fract(q.y / 0.13))), UN(q.y, 0.66)); f *= 0.35 + 0.65 * SB(fract(q.x / 0.7) * 0.7, 0.012, 0.688); PUT(f, UN(q.y, tq + 0.05 * sin(q.x * 9.0 + h.x * 6.0)));
      }
      return vec4(c, a);
    }`;

  const FACADE_V = ['#include <common>\nattribute float aGlow; flat varying float vSt; varying vec2 vFu; varying vec3 vNw;', '#include <begin_vertex>\nvSt = aGlow; vFu = uv; vNw = normal;'];
  const FACADE_F = `
    {
      int si = int(vSt + 0.5) * 6;
      vec4 sA = uFS[si], sB = uFS[si + 1], sC = uFS[si + 2], sD = uFS[si + 3], sE = uFS[si + 4], sF = uFS[si + 5];
      mat3 Mo = mat3(modelMatrix); vec3 Lp = (vWPos - modelMatrix[3].xyz) * Mo, Sd = uSunDir * Mo, Nw = normalize(vNw), Tw = vec3(Nw.z, 0.0, -Nw.x), Vw = vWPos - cameraPosition; float dist = length(Vw); Vw = Vw * Mo / dist; bool wreck = dot(modelMatrix[3], modelMatrix[3]) > 1.00001;
      vec2 SZ = sC.zw, cu = vFu / SZ, f = fract(cu), id = floor(cu), fw = max(fwidth(cu), vec2(1e-4)); float pw = max(fw.x * SZ.x, fw.y * SZ.y), kind = sD.x;
      /* duvar */
      vec2 wu = vec2(vFu.x, Lp.y); vec4 ma = texture(uMatA, vec3(wu * sC.y, sC.x));
      vec3 wall = ma.rgb * ma.rgb * diffuseColor.rgb * 1.3; float wr = sF.y, wo = 1.0; vec2 wn = vec2(0.0);
      #ifndef AI_LITE
      { vec4 mn = texture(uMatN, vec3(wu * sC.y, sC.x)); wn = (mn.xy * 2.0 - 1.0) * (1.0 - smoothstep(40.0, 260.0, dist)); wr = mn.z; wo = mn.w; }
      #endif
      float gr = texture(uMatA, vec3(vec2(vFu.x + Nw.x * 31.0, Lp.y * 0.4) * 0.017, 2.0)).a;
      #ifdef AI_LITE
      float sk = gr;
      #else
      float sk = texture(uMatA, vec3(vec2(vFu.x * 0.23, Lp.y * 0.012), 2.0)).a;
      #endif
      wall *= (0.70 + 0.55 * gr) * mix(1.0, 0.72 + 0.5 * sk, 0.55) * mix(0.70, 1.0, smoothstep(0.0, 2.6, Lp.y - 0.15));
      /* boşluk */
      vec2 lo = sA.xy, hi = sA.zw, c0 = clamp((min(f + fw * 0.5, hi) - max(f - fw * 0.5, lo)) / fw, 0.0, 1.0); float fk = smoothstep(0.7, 1.8, max(fw.x, fw.y));
      vec2 ar2 = clamp(hi, 0.0, 1.0) - clamp(lo, 0.0, 1.0); float open = mix(c0.x * c0.y, max(ar2.x * ar2.y, 0.0), fk);
      vec3 emi = vec3(0.0); vec3 alb = wall; float rgh = wr, met = 0.0; vec2 nt = wn; float nk = 1.0;
      /* denizlik ve lento */
      #ifndef AI_LITE
      if (sD.w > 0.5 && pw < 0.6) {
        float sx = step(lo.x - 0.035, f.x) * step(f.x, hi.x + 0.035), below = lo.y - f.y, sl = sx * step(0.0, below) * step(below, 0.035), li = sx * step(hi.y, f.y) * step(f.y, hi.y + 0.05);
        vec3 stn = vec3(0.52, 0.50, 0.46) * (0.75 + 0.4 * gr); alb = mix(alb, stn, max(sl, li * step(5.5, sC.x) * step(sC.x, 7.5)));
        float dr = sx * step(0.035, below) * exp(-(below - 0.035) * 7.0); alb *= 1.0 - dr * (0.30 * sk + 0.10) ; if (below > 0.035 && below < 0.055) alb *= 0.62;
      }
      #endif
      if (kind > 0.5 && kind < 1.5 && f.y > 0.775 && f.y < 0.955 && f.x > 0.05 && f.x < 0.95 && open < 0.5) {     // dükkân tabelası
        float k = floor(h33(vec3(id, vSt + 0.7)).x * 63.99); vec2 su = vec2((f.x - 0.05) / 0.9, (f.y - 0.775) / 0.18); vec3 sg = textureGrad(uShop, vec2((mod(k, 4.0) + clamp(su.x, 0.004, 0.996)) / 4.0, 1.0 - (floor(k / 4.0) + 1.0 - clamp(su.y, 0.02, 0.98)) / 16.0), vec2(fw.x * 0.27, 0.0), vec2(0.0, fw.y * 0.35)).rgb;
        alb = sg; rgh = 0.42; nt = vec2(0.0); emi += sg * uSignK * 0.55;
      }
      if (open > 0.002) {
        vec3 v = vec3(dot(Vw, Tw), Vw.y, max(-dot(Vw, Nw), 0.03)); float rc = sB.x * (1.0 - fk); vec2 g = f + v.xy / v.z * rc / SZ, aa = fw * 0.75 + 1e-4;
        vec2 k0 = smoothstep(lo - aa, lo + aa, g) * (1.0 - smoothstep(hi - aa, hi + aa, g)); float gin = mix(k0.x * k0.y, 1.0, fk);
        vec3 Ls = vec3(dot(Sd, Tw), Sd.y, dot(Sd, Nw)); vec2 q = g + Ls.xy / max(Ls.z, 0.05) * sB.x / SZ, sf = vec2(0.02) + fw; vec2 k1 = smoothstep(lo - sf, lo + sf, q) * (1.0 - smoothstep(hi - sf, hi + sf, q)); float sunIn = mix(k1.x * k1.y, 0.6, fk);
        vec2 wn2 = hi - lo, w = (g - lo) / wn2, wm = wn2 * SZ, mt = abs(fract(w * sB.yz + 0.5) - 0.5) / sB.yz * wm; float ea = pw * 0.6 + 0.002;
        float fr = 1.0 - smoothstep(sB.w - ea, sB.w + ea, min(mt.x, mt.y)); fr = mix(fr, clamp(2.0 * sB.w * (sB.y / wm.x + sB.z / wm.y), 0.0, 0.6), smoothstep(sB.w * 1.5, sB.w * 7.0, pw));
        vec2 gc = floor(g), gf = g - gc, rid = id + gc; vec3 h = h33(vec3(rid, vSt + 3.0)), hb = h33(vec3(rid + 71.0, vSt)); vec2 pid = floor(w * sB.yz) + id * vec2(7.0, 5.0);
        float cosv = v.z, F0 = max(dot(sE.rgb, vec3(0.333)), 0.13), Fr = F0 + (1.0 - F0) * pow(max(1.0 - cosv, 0.0), 5.0), day = 1.0 - uNight;
        vec3 inC = vec3(0.0); float bld = 0.0; vec3 bc = vec3(0.0);
        if (kind < 2.5) {
          float lit = wreck ? 0.0 : step(1.0 - sD.y, h.x), shop = step(0.5, kind) * step(kind, 1.5), lob = step(1.5, kind);
          vec3 lamp = mix(vec3(1.0, 0.72, 0.42), vec3(0.86, 0.94, 1.0), step(kind < 0.5 && sC.x < 7.5 && sC.x > 4.5 ? 0.86 : 0.45, hb.x)) * (0.55 + 0.9 * hb.y); float dl = dot(uSunCol, vec3(0.333)) * max(uSunDir.y, 0.0) * 0.045 + 0.035 * day;
          vec3 inF = vec3(0.45, 0.43, 0.40) * (dl * 0.55 + lamp * lit * (uWinK * 0.46 + shop * 0.18 * day));
          #ifdef AI_LITE
          #define TAV 1.0
          #else
          #define TAV (kind > 0.5 || sC.x > 7.5 ? 1.0 : 0.2)
          #endif
          #ifdef AI_SHOP
          #ifdef AI_LITE
          if (kind > 0.5 && pw < 0.11) {                       // orta kalite: yalnız yakındaki dükkân ve lobilerin içi. Bu dalın içinde kind yeniden sınanmaz: çelişen iki koşul Intel sürücüsünü derlerken çökertiyor
          #else
          if (pw < 0.45) {
          #endif
            vec3 R = vec3(SZ, mix(3.4, 7.5, h.z) + lob * 6.0), p = vec3(gf * SZ, 0.0), t3 = (step(vec3(0.0), v) * R - p) / (v + vec3(1e-5)); float t = min(t3.z, min(t3.x, t3.y)); vec3 r3 = p + v * t, wc = mix(vec3(0.62, 0.56, 0.47), vec3(0.50, 0.55, 0.57), hb.z);
            wc = mix(wc, vec3(0.44, 0.30, 0.23), step(0.86, h.y)); vec3 ic = wc, sem = vec3(0.0); float along = t == t3.z ? r3.x : r3.z, sty = 0.0, vr = 0.0; if (shop > 0.5) { int sk = int(floor(h33(vec3(rid, vSt + 0.7)).x * 63.99)); sty = uShT[sk >> 2][sk & 3]; vr = floor(h33(vec3(rid, 21.0)).x * 3.999); }
            if (t == t3.y) { if (v.y > 0.0) { ic = vec3(0.72); vec2 lp = abs(fract(r3.xz / vec2(1.6, 1.8)) - 0.5); emi += 0.0; ic += (lit * (1.0 - day * 0.5) * TAV) * 3.0 * step(lp.x, 0.18) * step(lp.y, 0.36) * step(0.2, uWinK + shop); } else ic = mix(vec3(0.20, 0.13, 0.08), vec3(0.24, 0.24, 0.25), step(0.5, hb.z)) * (0.8 + 0.4 * step(0.5, fract(r3.x * 2.0))); }
            else if (shop > 0.5) { vec4 sw = textureGrad(uSrA, vec3((along + (t == t3.z ? 0.0 : 2.3)) / 6.4, r3.y / 3.2, (sty > 6.5 ? 4.0 : sty) * 4.0 + vr), vec2(pw / 6.4, 0.0), vec2(0.0, pw / 3.2)); ic = sw.rgb * sw.rgb; sem = vec3(1.0, 0.88, 0.70) * (sw.a * 2.0); }
            else {                                             // eşya: kapı, dolap, tablo, masa
              float hc2 = h33(vec3(rid + 13.0, 3.0)).x; float dx = abs(along - R.x * (0.25 + 0.5 * hb.x)); if (hb.y > 0.5) { if (dx < 0.48 && r3.y < 2.15) ic = wc * (dx > 0.42 || r3.y > 2.08 ? 0.35 : 0.62); } else if (dx < 0.9 && r3.y < 1.9) ic = mix(vec3(0.17, 0.11, 0.07), vec3(0.34, 0.33, 0.31), hb.x) * (0.75 + 0.25 * step(0.06, abs(fract(along * 1.6) - 0.5)));
              #ifndef AI_LITE
              float px = abs(along - R.x * (0.8 - 0.55 * hb.x)); if (kind < 0.5 && hc2 > 0.62 && px < 0.42 && abs(r3.y - 1.75) < 0.3) ic = px > 0.37 || abs(r3.y - 1.75) > 0.26 ? vec3(0.06) : mix(vec3(0.42), h33(vec3(rid, 5.0)), 0.38) * 0.75 + 0.05;
              #endif
            }
            vec3 lv = r3 - vec3(R.x * 0.5, R.y * 0.86, min(R.z * 0.5, 2.4)); float lk = 1.7 / (1.0 + dot(lv, lv) * 0.30), corner = 0.65 + 0.35 * smoothstep(0.0, 0.7, min(min(r3.x, R.x - r3.x), min(r3.y, R.y - r3.y)));
            inC = ic * (dl * exp(-r3.z * 0.24) * vec3(0.92, 1.0, 1.08) + lamp * lk * lit * (uWinK * 0.62 + (shop * 0.42 + lob * 0.25) * day)) * corner;
            if (shop > 0.5) { float gk = lit * (uWinK * 0.55 + 0.30 * day), zf = sty < 1.5 ? 0.62 : sty < 3.5 ? 1.35 : 0.7; vec2 qf = p.xy + v.xy * (zf / v.z); inC += sem * lamp * gk; if (zf < R.z && qf.x > 0.0 && qf.x < R.x && qf.y < 3.4) { vec4 sl = textureGrad(uSrB, vec3(qf.x / 6.4, qf.y / 3.2, sty * 2.0 + mod(vr, 2.0)), vec2(pw / 6.4, 0.0), vec2(0.0, pw / 3.2)); sl.rgb *= sl.rgb; vec3 fe = sl.rgb * max(sl.a * 2.0 - 1.0, 0.0) * 5.0; sl.a = min(sl.a * 2.0, 1.0); float ps = (1.0 - smoothstep(0.10, 0.30, pw)); inC = mix(inC * (1.0 - 0.35 * exp(-max(0.0, R.z - zf)) * 0.0), sl.rgb * (dl * 1.5 * vec3(0.96, 1.0, 1.04) + lamp * lit * (uWinK * 0.52 + 0.46 * day) * (0.55 + 0.45 * smoothstep(0.2, 2.6, qf.y))), sl.a * ps) + fe * lamp * gk * ps; } }
            #ifdef AI_LITE
            inC = mix(inC, inF, smoothstep(0.06, 0.11, pw));
            #endif
          } else
          #endif
          inC = inF;
          if (kind < 0.5) {                                    // jaluzi / perde
            float bk = step(hb.x, sD.z), bh = pow(hb.z, 1.4) * 0.95; if (h.y > 0.45) bld = bk * smoothstep(1.0 - bh - 0.004, 1.0 - bh + 0.004, w.y); else { float cw2 = 0.12 + 0.30 * hb.y; bld = bk * step(0.5 - cw2, abs(w.x - floor(w.x) - 0.5)) ; }
            bc = mix(vec3(0.60, 0.57, 0.51), mix(vec3(0.46, 0.42, 0.36), h33(vec3(rid, 9.0)), 0.22), step(0.72, h.z)) * (h.y > 0.45 ? 0.86 + 0.14 * sin(Lp.y * 130.0) * step(pw, 0.02) : 0.80 + 0.2 * sin(gf.x * SZ.x * 55.0) * step(pw, 0.05)); inC = mix(inC, bc * lamp * lit * uWinK * 0.30, bld);
          }
          float sp = step(gf.y, sF.x); if (fk > 0.0) sp = mix(sp, sF.x, fk); inC *= 1.0 - sp; bld *= 1.0 - sp;                                 // kat arası panel
          fr = max(fr, 0.0);
          vec3 fc = mix(vec3(0.022), vec3(0.72), sE.w); vec3 rev = wall * 0.82;
          vec3 ga = mix(max(sE.rgb, vec3(0.125, 0.135, 0.145)), bc * 0.42, bld); if (kind < 0.5) inC *= mix(1.0, 0.5, day); vec3 wa = mix(ga, fc, fr);
          alb = mix(alb, mix(rev, wa, gin), open); rgh = mix(rgh, mix(0.85, mix(0.045 + 0.03 * h.x, 0.42, fr), gin), open); met = open * gin * (1.0 - fr) * (0.92 - 0.55 * bld);
          emi += inC * open * gin * (1.0 - fr) * (1.0 - Fr);
          #ifndef AI_LITE
          vec3 ph = h33(vec3(pid, 1.0)); vec2 wob = (ph.xy - 0.5) * 0.030 + (vec2(sin(vFu.x * 1.9 + ph.z * 6.0), sin(Lp.y * 2.3 + ph.x * 6.0))) * 0.0032; nt = mix(nt, wob * (1.0 - fr) * (1.0 - smoothstep(0.5, 3.0, pw) * 0.6), open * gin); nt = mix(nt, wn, open * (1.0 - gin));
          #endif
          wo = mix(wo, mix(0.62, mix(1.0, 0.8, (1.0 - smoothstep(0.0, 0.12, 1.0 - w.y))), gin), open);
          aiSun = mix(1.0, mix(0.35, sunIn, gin), open);
        } else if (kind < 3.5) {                               // panjur
          float s = fract(Lp.y / 0.17), sh = smoothstep(0.0, 0.75, s); vec3 lc = vec3(0.24, 0.25, 0.26) * mix(0.25 + 0.75 * sh, 0.6, smoothstep(0.03, 0.12, pw)); alb = mix(alb, mix(lc, vec3(0.3), fr), open); rgh = mix(rgh, 0.5, open); nt = mix(nt, vec2(0.0, 0.45 * (1.0 - smoothstep(0.03, 0.12, pw))), open); aiSun = mix(1.0, sunIn, open);
        } else {                                               // kepenk
          float s = fract(Lp.y / 0.11), rb = 0.72 + 0.28 * smoothstep(0.0, 0.3, s) * (1.0 - smoothstep(0.7, 1.0, s)); vec3 lc = mix(vec3(0.34, 0.36, 0.38), mix(vec3(0.22), h33(vec3(id, 2.0)) * 0.5, 0.4), step(0.6, h.y)) * mix(rb, 0.86, smoothstep(0.03, 0.12, pw)); alb = mix(alb, lc * (0.7 + 0.5 * gr), open * gin); rgh = mix(rgh, 0.5, open); nt = mix(nt, vec2(0.0, (s - 0.5) * 0.5 * (1.0 - smoothstep(0.02, 0.1, pw))), open); aiSun = mix(1.0, sunIn, open);
        }
      }
      diffuseColor.rgb = alb; roughnessFactor = clamp(rgh - uWet * 0.18, 0.03, 1.0); metalnessFactor = met; aiOcc = wo; totalEmissiveRadiance += emi;
      normal = normalize((viewMatrix * vec4(Mo * (Nw + Tw * nt.x + vec3(0.0, nt.y, 0.0)), 0.0)).xyz);
    }`;

  /* Dünyaya oturan malzemeler: zemin, parapet, köprü, rıhtım, kaya. aGlow = katman; 16 = çizgili yol, 17 = kaldırım */
  const WORLD_V = ['#include <common>\nattribute float aGlow; flat varying float vLay; varying vec3 vNw;', '#include <begin_vertex>\nvLay = aGlow; vNw = normal;\n#ifdef USE_INSTANCING\n { mat3 im = mat3(instanceMatrix); vNw = im * (normal / max(vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])), vec3(1e-4))); }\n#endif\n'];
  const WORLD_F = `
    {
      mat3 Mo = mat3(modelMatrix); vec3 Lp = (vWPos - modelMatrix[3].xyz) * Mo, Nw = normalize(vNw), an = abs(Nw); float dist = length(vWPos - cameraPosition), up = step(0.55, Nw.y);
      vec2 wu; vec3 Ta, Ba; if (an.y > 0.55) { wu = Lp.xz; Ta = vec3(1.0, 0.0, 0.0); Ba = vec3(0.0, 0.0, 1.0); } else if (an.x > an.z) { wu = Lp.zy; Ta = vec3(0.0, 0.0, 1.0); Ba = vec3(0.0, 1.0, 0.0); } else { wu = Lp.xy; Ta = vec3(1.0, 0.0, 0.0); Ba = vec3(0.0, 1.0, 0.0); }
      float ly = floor(vLay + 0.5); bool road = ly == 16.0, walk = ly == 17.0; float L = road ? 0.0 : (walk ? 1.0 : ly); vec4 lp = uLs[int(L)];
      if (L == 11.0) wu = vFu2; if (L == 15.0 && abs(vFu2.x) > 0.5) wu = wu.yx;
      vec4 ma = texture(uMatA, vec3(wu * lp.x, L)); vec3 al = ma.rgb * ma.rgb;
      #ifdef AI_LITE
      float mac = texture(uMatA, vec3(wu * 0.017, 2.0)).a, mc2 = mac; al *= 0.62 + 0.76 * mac; vec2 nt = vec2(0.0); float rg = lp.y, ao = 1.0;
      #else
      if (lp.z > 0.5) { vec4 mb = texture(uMatA, vec3(wu.yx * lp.x * 0.23 + 0.37, L)); al = mix(al, mb.rgb * mb.rgb, 0.45); }
      float mac = texture(uMatA, vec3(wu * 0.011, 2.0)).a, mc2 = texture(uMatA, vec3(wu.yx * 0.047 + 0.2, 2.0)).a; al *= 0.62 + 0.5 * mac + 0.26 * mc2;
      vec2 nt = vec2(0.0); float rg = lp.y, ao = 1.0;
      if (dist < 240.0) { vec4 mn = texture(uMatN, vec3(wu * lp.x, L)); nt = (mn.xy * 2.0 - 1.0) * (1.0 - smoothstep(30.0, 240.0, dist)); rg = mn.z; ao = mn.w; }
      #endif
      float gut = 0.0;
      if (road) {
        vec2 c = vWPos.xz + 1440.0, k = floor(c / 120.0 + 0.5), d = c - k * 120.0; bool ns = abs(d.x) < 10.02, ew = abs(d.y) < 10.02; float hp = max(length(vec2(fwidth(vWPos.x), fwidth(vWPos.z))) * 0.5, 0.004), pt = 0.0, pkL = 1.0;
        if (vWPos.z > 1458.0) { ew = false; pkL = 0.0; d.y = 31.0 + fract(vWPos.z / 22.5) * 22.5; }        // üs köprüsü: kavşaksız yol
        #define BX(x, a, b) clamp((min((x) + hp, b) - max((x) - hp, a)) / (2.0 * hp), 0.0, 1.0)
        vec3 ph = vec3(0.0);
        #ifndef AI_LITE
        /* eski yamalar */
        vec2 pc = vec2(wu.x * 0.18 + floor(wu.y * 0.31) * 0.37, wu.y * 0.31); ph = h33(vec3(floor(pc), 7.0)); if (ph.x > 0.93) { vec2 pf = fract(pc); vec2 pe = min(pf, 1.0 - pf) * vec2(5.5, 3.2); float pm = smoothstep(0.25, 0.32, min(pe.x, pe.y)); al *= mix(1.0, 0.62 + 0.5 * ph.y, pm); al *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.12, abs(min(pe.x, pe.y) - 0.28))); }
        #endif
        if (ns != ew) {
          float a = ns ? d.x : d.y, l = ns ? d.y : d.x, aa = abs(a), al2 = abs(l), ap = a * sign(l) * (ns ? 1.0 : -1.0);
          float body = BX(al2, 16.4, 61.0);
          pt += BX(aa, 0.09, 0.22) * body;                                                                                       // çift orta çizgi
          float ds = fract(l / 7.5), dash = BX(abs(ds - 0.5) * 7.5, 0.0, 1.5); pt += BX(aa, 3.43, 3.57) * body * mix(dash, 1.0, step(al2, 27.0));   // şerit
          pt += BX(aa, 6.94, 7.06) * BX(al2, 16.4, 61.0);                                                                              // park çizgisi
          pt += pkL * BX(aa, 7.0, 9.7) * BX(abs(fract(l / 6.0) - 0.5) * 6.0, 0.0, 0.055) * step(20.0, al2);
          pt += BX(al2, 11.5, 14.4) * BX(abs(fract(a / 1.1) - 0.5) * 1.1, 0.0, 0.27) * step(aa, 9.4);                                              // yaya geçidi
          pt += BX(al2, 15.6, 16.1) * step(0.3, ap) * step(ap, 7.0);                                                                   // dur çizgisi
          #ifndef AI_LITE
          for (int q = 0; q < 2; q++) { float ax = abs(ap - (q == 0 ? 1.75 : 5.25)), t = al2 - 19.5; pt += BX(ax, 0.0, 0.075) * BX(t, 1.3, 4.0); pt += step(0.0, t) * step(t, 1.35) * BX(ax, 0.0, 0.30 * t / 1.35); if (q == 1) { float s = ap - 5.25; pt += BX(abs(t - 2.6), 0.0, 0.075) * BX(s, 0.0, 0.75) + BX(abs(t - 2.6), 0.0, max(0.0, 0.28 * (1.25 - s) / 0.5)) * BX(s, 0.75, 1.25); } }  // oklar
          #endif
          float tr = exp(-pow((abs(abs(aa - 3.5) - 1.75) - 0.82) * 2.6, 2.0)), oil = exp(-pow((abs(aa - 3.5) - 1.75) * 2.8, 2.0)); al *= 1.0 - 0.16 * tr - 0.22 * oil * smoothstep(0.35, 0.8, mc2) * step(aa, 7.0); rg -= 0.10 * tr;   // lastik izi, yağ
          gut = smoothstep(9.2, 9.95, aa);
          #ifndef AI_LITE
          vec2 mh = vec2(aa - 1.75, abs(fract(l / 40.0 + ph.z * 0.0 + 0.23) - 0.5) * 40.0); float mr = length(mh); if (mr < 0.35) { float ring = (1.0 - smoothstep(0.0, 0.025, abs(mr - 0.305))); al = vec3(0.030, 0.028, 0.027) * (0.75 + 0.5 * step(0.5, fract(mh.x * 11.0)) * step(0.5, fract(mh.y * 11.0))) * (1.0 - 0.6 * ring); rg = 0.62; ao = 1.0; }
          #endif
        }
        #ifdef AI_LITE
        float wear = 0.8;
        #else
        float wear = smoothstep(0.18, 0.52, texture(uMatA, vec3(wu * 0.31, 2.0)).a + 0.22 * ma.a - 0.05);
        #endif
        pt = clamp(pt, 0.0, 1.0) * (0.35 + 0.65 * wear);
        al = mix(al, vec3(0.62, 0.61, 0.58) * (0.78 + 0.3 * ma.a), pt * 0.93); rg = mix(rg, 0.62, pt);
        al *= 1.0 - 0.45 * gut * (0.5 + 0.5 * mc2);
      } else al *= diffuseColor.rgb;
      if (walk) { vec2 c = vWPos.xz + 1440.0, d = c - floor(c / 120.0 + 0.5) * 120.0, ad = abs(d); float e = min(ad.x, ad.y); al *= mix(0.72, 1.0, smoothstep(10.2, 11.4, e)); float o = max(ad.x, ad.y); if (e > 10.55 && e < 11.15 && o > 11.0 && o < 15.0) { vec2 q = fract(wu * 5.0) - 0.5; float dt = (1.0 - smoothstep(0.26, 0.32, length(q))); al = vec3(0.60, 0.40, 0.04) * (0.7 + 0.4 * dt) * (0.7 + 0.5 * mc2); } }
      /* ıslaklık ve su birikintileri */
      float wet = uWet * up, pud = 0.0;
      if (wet > 0.01) { pud = (1.0 - smoothstep(0.40, 0.50, mc2 * 0.55 + mac * 0.45 - gut * 0.30 - (road ? 0.02 : -0.10))) * smoothstep(0.15, 0.7, uWet); al *= 1.0 - 0.52 * wet; rg = mix(mix(rg, rg * 0.42, wet), 0.025, pud); nt *= 1.0 - pud; ao = mix(ao, 1.0, pud); al *= 1.0 - 0.45 * pud;
        #ifndef AI_LITE
        if (uRain > 0.0 && dist < 60.0) { vec2 rs = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 rp = wu * (2.9 + float(i) * 1.7) + float(i) * 3.7, ri = floor(rp), rf = fract(rp) - 0.5; vec3 rh = h33(vec3(ri, float(i))); float rt = fract(uTimeG * (0.9 + rh.z * 0.5) + rh.x), rr = length(rf - (rh.xy - 0.5) * 0.4), w = sin((rr - rt * 0.5) * 46.0) * (1.0 - smoothstep(0.0, 0.10, abs(rr - rt * 0.5))) * (1.0 - rt); rs += normalize(rf + 1e-4) * w; } nt += rs * 0.11 * uRain * mix(0.25, 1.0, pud) * (1.0 - smoothstep(5.0, 38.0, dist)); }
        #endif
      }
      diffuseColor.rgb = al; roughnessFactor = clamp(rg, 0.02, 1.0); metalnessFactor = 0.0; aiOcc = ao; aiPud = max(pud, wet * 0.35 * (road ? 1.0 : 0.6)); aiNt = nt;
      normal = normalize((viewMatrix * vec4(Mo * (Nw + Ta * nt.x + Ba * nt.y), 0.0)).xyz);
    }`;
  /* Islak zeminde düzlem yansıması */
  const WET_F = `
    if (uReflOn > 0.5 && aiPud > 0.02 && abs(vWPos.y - uReflY) < 0.4) {
      vec4 rc = uReflM * vec4(vWPos, 1.0); vec2 ru = rc.xy / rc.w + aiNt * vec2(0.05, 0.09); float cv = max(dot(geometryNormal, geometryViewDir), 0.0), fr = 0.03 + 0.97 * pow(max(1.0 - cv, 0.0), 5.0);
      vec3 rf = clamp(textureLod(uRefl, ru, 1.0 + material.roughness * 7.0).rgb, 0.0, 400.0); radiance = mix(radiance, rf, clamp(aiPud * 1.6, 0.0, 1.0));
    }`;

  function facadeMat() {
    return Gfx.std({ vertexColors: true, roughness: 1, metalness: 0 }, { env: true, city: true, key: 'fac', hook(sh) {
      Object.assign(sh.uniforms, U); sh.uniforms.uReflY = Gfx.shared.uReflY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', FACADE_V[0]).replace('#include <begin_vertex>', FACADE_V[1]);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON_F + '\nuniform mat4 modelMatrix; flat varying float vSt; varying vec2 vFu; varying vec3 vNw; uniform vec4 uFS[' + table.length + ']; uniform sampler2D uShop; uniform float uWinK, uSignK; uniform vec4 uShT[16]; uniform sampler2DArray uSrA, uSrB;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + FACADE_F);
    } });
  }
  function worldMat(o) {
    return Gfx.std(Object.assign({ vertexColors: true, roughness: 1, metalness: 0 }, o || {}), { env: true, key: 'wrl', hook(sh) {
      Object.assign(sh.uniforms, U); sh.uniforms.uReflY = Gfx.shared.uReflY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', WORLD_V[0] + '\nvarying vec2 vFu2;').replace('#include <begin_vertex>', WORLD_V[1] + ' vFu2 = uv;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON_F + '\nuniform mat4 modelMatrix; flat varying float vLay; varying vec3 vNw; varying vec2 vFu2; uniform vec4 uLs[16]; float aiPud = 0.0; vec2 aiNt = vec2(0.0);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + WORLD_F).replace('#include <lights_fragment_end>', WET_F + '\n#include <lights_fragment_end>');
    } });
  }
  /* Yapraklı ağaç: alfa kesmeli kartlar; rüzgârda salınır, arkadan ışık geçirir */
  function leafMat() {
    return Gfx.std({ map: leafT, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.75, metalness: 0 }, { see: true, key: 'leaf', hook(sh) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTimeG;').replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        { float ph = instanceMatrix[3].x * 0.13 + instanceMatrix[3].z * 0.17, k = max(position.y - 2.0, 0.0) * 0.012; transformed.x += sin(uTimeG * 1.7 + ph + position.y * 0.6) * k; transformed.z += cos(uTimeG * 1.3 + ph * 1.3 + position.x) * k; }
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
          vec4 lt = texture2D(map, vMapUv); vec2 lx = fwidth(vMapUv) * 1024.0; lt.a *= 1.0 + 0.30 * max(0.0, log2(max(min(lx.x, lx.y), 1.0))); vec3 cfn = normalize(cross(dFdx(vWPos), dFdy(vWPos))); lt.a *= smoothstep(0.10, 0.34, abs(dot(cfn, normalize(vWPos - cameraPosition)))); lt.rgb = mix(vec3(dot(lt.rgb, vec3(0.33))), lt.rgb, 0.72); diffuseColor *= lt;`)
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ float bk = pow(max(dot(-geometryViewDir, normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz)), 0.0), 3.0); reflectedLight.directDiffuse += material.diffuseColor * uSunCol * (0.10 + 0.32 * bk) * aiAmbient(vWPos).x; }');
    } });
  }

  function sync(p, det) { U.uWinK.value = p.windowGlow; U.uSignK.value = p.signGlow; U.uLampK.value = p.lampGlow; U.uRain.value = p.rain || 0; if (det !== undefined) U.uDet.value = det; }

  return { COMMON_F, build, paint, sync, facadeMat, worldMat, leafMat, L, SIZE, STYLES, BAY, FLOOR, U, get leaf() { return leafT; }, get signs() { return signT; }, shops };
})();
