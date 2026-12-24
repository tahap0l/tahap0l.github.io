'use strict';
/* Yüzey malzemeleri: asfalt, tuğla, sıva, taş, çim… hepsi ekran kartında kodla pişirilir. Cepheler (pencere derinliği, oda içleri, vitrinler)
   ve yol çizgileri dokuya değil matematiğe dayanır; bu yüzden ne kadar yaklaşılırsa yaklaşılsın keskin kalır. */

const Mats = (() => {
  /* Katman numaraları ve bir karonun kapladığı boy (m) */
  const L = { ASPHALT: 0, PAVER: 1, CONCRETE: 2, GRASS: 3, GRANITE: 4, PLASTER: 5, BRICK: 6, STONE: 7, PANEL: 8, CORR: 9, GRAVEL: 10, TILE: 11, ROCK: 12, DIRT: 13, MOSAIC: 14, WOOD: 15, ROAD: 16, WALK: 17 };
  const SIZE = [4, 3, 4, 5, 4, 4, 2.4, 4.8, 3.2, 2, 5, 2.4, 9, 4, 3.2, 3];
  /* [kabartma gücü, pürüz, desen kırma (1 = iki ölçek karıştır)] */
  const PROP = [[1.1, 0.88, 1], [2.2, 0.82, 0], [0.9, 0.85, 1], [2.0, 0.95, 1], [1.2, 0.5, 0], [0.8, 0.9, 1], [2.6, 0.9, 0], [2.4, 0.8, 0], [0.5, 0.42, 0], [5.0, 0.5, 0], [2.4, 0.95, 1], [5.0, 0.8, 0], [4.0, 0.92, 1], [2.2, 0.95, 1], [1.5, 0.35, 0], [1.6, 0.7, 0]];
  let A = null, N = null, signT = null, leafT = null, res = 0;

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
        float st = smoothstep(0.62, 0.15, v.x), crack = (1.0 - smoothstep(0.004, 0.03, k.w)) * smoothstep(0.50, 0.60, fbm(uv + 0.17, 3.0, 3));
        c = vec3(0.098, 0.097, 0.096) * (0.62 + 0.75 * v.z * st + 0.35 * big) * (0.85 + 0.3 * fine); c *= 1.0 - 0.72 * crack; h = 0.35 + 0.4 * st * v.z + 0.1 * fine - 0.35 * crack;
      } else if (uL == 1) {                                     // kaldırım karosu 50 cm
        vec2 p = uv * 6.0, id = floor(p), f = fract(p), e2 = min(f, 1.0 - f); float e = min(e2.x, e2.y), j = smoothstep(0.010, 0.030, e), r = h1(id + 2.0);
        c = mix(vec3(0.36, 0.35, 0.33), vec3(0.46, 0.44, 0.40), r) * (0.82 + 0.25 * mid + 0.18 * fine); c = mix(c * 0.33, c, j); c *= 1.0 - 0.25 * smoothstep(0.62, 0.8, big);
        h = 0.25 + j * (0.45 + 0.08 * r) + 0.10 * fine;
      } else if (uL == 2) {                                     // beton
        vec4 v = vor(uv * 46.0, 46.0); float pore = smoothstep(0.16, 0.05, v.x) * step(0.72, v.z);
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
        vec4 v = vor(uv * 95.0, 95.0); c = mix(vec3(0.27, 0.265, 0.25), vec3(0.46, 0.445, 0.41), v.z) * (0.55 + 0.6 * smoothstep(0.6, 0.1, v.x)) * (0.8 + 0.4 * big); float pd = smoothstep(0.60, 0.68, fbm(uv + 0.8, 3.0, 4)); c *= 1.0 - 0.42 * pd; h = smoothstep(0.7, 0.1, v.x) * (1.0 - 0.6 * pd);
      } else if (uL == 11) {                                    // alaturka kiremit
        vec2 p = uv * vec2(12.0, 7.0); float rw = floor(p.y), cl = floor(p.x); vec2 f = fract(p); float arc = sqrt(max(0.0, 1.0 - pow(abs(f.x - 0.5) * 2.15, 2.0))), lap = f.y, r = h1(vec2(cl, rw) + 4.0), r2 = h1(vec2(cl, rw) + 31.0);
        c = mix(vec3(0.42, 0.155, 0.075), vec3(0.60, 0.27, 0.145), r); c = mix(c, vec3(0.24, 0.13, 0.09), step(0.84, r2) * 0.8); c *= (0.40 + 0.6 * arc) * (0.72 + 0.28 * smoothstep(0.0, 0.14, lap)) * (0.8 + 0.35 * mid); h = 0.15 + 0.6 * arc + 0.22 * (1.0 - lap);
      } else if (uL == 12) {                                    // kaya
        float r = abs(fbm(uv, 4.0, 7) - 0.5) * 2.0, q = fbm(uv + 0.33, 7.0, 6); vec4 v = vor(uv * 7.0 + (q - 0.5) * 1.4, 7.0); float cr = smoothstep(0.0, 0.12, v.w); c = mix(vec3(0.235, 0.215, 0.185), vec3(0.40, 0.37, 0.32), q) * (0.55 + 0.45 * cr) * (0.75 + 0.4 * fine); h = 0.5 * (1.0 - r) + 0.3 * q + 0.2 * cr;
      } else if (uL == 13) {                                    // toprak
        vec4 v = vor(uv * 70.0, 70.0); c = mix(vec3(0.20, 0.145, 0.09), vec3(0.33, 0.255, 0.17), big) * (0.75 + 0.4 * fine); c = mix(c, vec3(0.36, 0.33, 0.28), smoothstep(0.34, 0.1, v.x) * step(0.7, v.z)); h = 0.4 * big + 0.3 * fine + 0.3 * smoothstep(0.4, 0.1, v.x) * v.z;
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
    if (A) { A.dispose(); N.dispose(); }
    res = want;
    const mk = () => { const t = new THREE.WebGLArrayRenderTarget(res, res, 16); t.depthBuffer = false; Object.assign(t.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false, anisotropy: Gfx.maxAniso() }); return t; };
    A = mk(); N = mk(); paint();
    U.uMatA.value = A.texture; U.uMatN.value = N.texture;
    if (!signT) { signT = shopSigns(); leafT = leaves(); U.uShop.value = signT; }
  }
  function paint() {
    const g = Gfx.fsMat(GEN, { uL: { value: 0 } }), n = Gfx.fsMat(NRM, { uA: { value: null }, uLf: { value: 0 }, uK: { value: 1 }, uR: { value: 0.8 }, uPx: { value: 1 / res } });
    for (let i = 0; i < 16; i++) { g.uniforms.uL.value = i; Gfx.pass(g, A, i); }
    Gfx.renderer.setRenderTarget(null); mips(A);
    n.uniforms.uA.value = A.texture;
    for (let i = 0; i < 16; i++) { n.uniforms.uLf.value = i; n.uniforms.uK.value = PROP[i][0] * res / 512 * 1.2; n.uniforms.uR.value = PROP[i][1]; Gfx.pass(n, N, i); }
    Gfx.renderer.setRenderTarget(null); mips(N); Gfx.drop(g); Gfx.drop(n);
  }

  /* ---------------- Dükkân tabelaları (4×16) ---------------- */
  const SHOPS = ['FIRIN', 'ECZANE', 'KIRTASİYE', 'BERBER', 'TERZİ', 'LOKANTA', 'ÇAY EVİ', 'BAKKAL', 'MANAV', 'KASAP', 'ÇİÇEKÇİ', 'GÖZLÜKÇÜ', 'SAATÇİ', 'KUYUMCU', 'TAMİRHANE', 'BİSİKLET', 'DÖNERCİ', 'BALIKÇI', 'PASTANE', 'KAHVECİ', 'OYUNCAKÇI', 'PLAKÇI', 'EMLAK OFİSİ', 'KURU TEMİZLEME', 'HIRDAVAT', 'KUAFÖR', 'NALBUR', 'ELEKTRİKÇİ', 'HALICI', 'SAHAF', 'DONDURMACI', 'ÇİLİNGİR',
    'PİDECİ', 'KÖFTECİ', 'BÖREKÇİ', 'ANTİKACI', 'MOBİLYA', 'AYAKKABI', 'FOTOĞRAFÇI', 'MATBAA', 'SPOR SALONU', 'MÜZİK EVİ', 'VETERİNER', 'TESİSATÇI', 'AKTAR', 'TÜTÜNCÜ', 'ŞARKÜTERİ', 'BALIK EVİ', 'BANKA', 'NOTER', 'DİŞ KLİNİĞİ', 'GALERİ', 'SİNEMA', 'PASAJ', 'OTEL', 'KİTABEVİ', 'ÇORBACI', 'TATLICI', 'BÜFE', 'GİYİM', 'PERDECİ', 'AVİZECİ', 'KÜTÜPHANE', 'BİLGİSAYAR'];
  const BOARD = [['#7a1512', '#f7ead0'], ['#12402c', '#efe6c8'], ['#14284a', '#ffffff'], ['#f0ead9', '#26211c'], ['#1a1a1c', '#ffc53a'], ['#b8860f', '#1a140a'], ['#0f4c56', '#f2f2ea'], ['#5a2340', '#ffe3ef'], ['#e9e9e6', '#a3161d'], ['#2c2c2e', '#f5f5f2'], ['#c4501a', '#fff4e2'], ['#3b5b23', '#f6f3dd']];
  function shopSigns() {
    const W = 2048, H = 2048, c = makeCanvas(W, H), g = c.getContext('2d'), rng = new RNG(4711);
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
    uMatA: { value: null }, uMatN: { value: null }, uShop: { value: null }, uFS: { value: table }, uWinK: { value: 0 }, uSignK: { value: 0.2 }, uLampK: { value: 0 }, uDet: { value: 2 }, uRain: { value: 0 },
    uLs: { value: SIZE.map((s, i) => new THREE.Vector4(1 / s, PROP[i][1], PROP[i][2], 0)) }
  };

  const COMMON_F = `
    precision highp sampler2DArray; uniform sampler2DArray uMatA, uMatN; uniform float uDet, uRain; uniform sampler2D uRefl; uniform mat4 uReflM; uniform float uReflOn, uReflY;
    vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`;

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
      { vec4 mn = texture(uMatN, vec3(wu * sC.y, sC.x)); wn = (mn.xy * 2.0 - 1.0) * smoothstep(260.0, 40.0, dist); wr = mn.z; wo = mn.w; }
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
        float cosv = v.z, F0 = max(dot(sE.rgb, vec3(0.333)), 0.13), Fr = F0 + (1.0 - F0) * pow(1.0 - cosv, 5.0), day = 1.0 - uNight;
        vec3 inC = vec3(0.0); float bld = 0.0; vec3 bc = vec3(0.0);
        if (kind < 2.5) {
          float lit = wreck ? 0.0 : step(1.0 - sD.y, h.x), shop = step(0.5, kind) * step(kind, 1.5), lob = step(1.5, kind);
          vec3 lamp = mix(vec3(1.0, 0.72, 0.42), vec3(0.86, 0.94, 1.0), step(kind < 0.5 && sC.x < 7.5 && sC.x > 4.5 ? 0.86 : 0.45, hb.x)) * (0.55 + 0.9 * hb.y); float dl = dot(uSunCol, vec3(0.333)) * max(uSunDir.y, 0.0) * 0.045 + 0.035 * day;
          #ifndef AI_LITE
          if (pw < 0.45) {
            vec3 R = vec3(SZ, mix(3.4, 7.5, h.z) + lob * 6.0), p = vec3(gf * SZ, 0.0), t3 = (step(vec3(0.0), v) * R - p) / (v + vec3(1e-5)); float t = min(t3.z, min(t3.x, t3.y)); vec3 r3 = p + v * t, wc = mix(vec3(0.62, 0.56, 0.47), vec3(0.50, 0.55, 0.57), hb.z);
            wc = mix(wc, vec3(0.44, 0.30, 0.23), step(0.86, h.y)); vec3 ic = wc; float along = t == t3.z ? r3.x : r3.z;
            if (t == t3.y) { if (v.y > 0.0) { ic = vec3(0.72); vec2 lp = abs(fract(r3.xz / vec2(1.6, 1.8)) - 0.5); emi += 0.0; ic += (lit * (1.0 - day * 0.5) * (kind > 0.5 || sC.x > 7.5 ? 1.0 : 0.2)) * 3.0 * step(lp.x, 0.18) * step(lp.y, 0.36) * step(0.2, uWinK + shop); } else ic = mix(vec3(0.20, 0.13, 0.08), vec3(0.24, 0.24, 0.25), step(0.5, hb.z)) * (0.8 + 0.4 * step(0.5, fract(r3.x * 2.0))); }
            else if (shop > 0.5) { vec2 sc = vec2(along / 0.24, r3.y / 0.46), ci = floor(sc), cf = fract(sc); vec3 hc = h33(vec3(ci, h.x * 91.0)); ic = step(cf.y, 0.10) > 0.5 ? vec3(0.30, 0.24, 0.18) : mix(vec3(0.08), mix(vec3(0.34), 0.12 + 0.75 * hc * hc, 0.55), step(0.08, cf.x) * step(cf.y, 0.45 + 0.5 * hc.y)); if (r3.y > 2.5) ic = wc; }
            else {                                             // eşya: kapı, dolap, tablo, masa
              float hc2 = h33(vec3(rid + 13.0, 3.0)).x; float dx = abs(along - R.x * (0.25 + 0.5 * hb.x)); if (hb.y > 0.5) { if (dx < 0.48 && r3.y < 2.15) ic = wc * (dx > 0.42 || r3.y > 2.08 ? 0.35 : 0.62); } else if (dx < 0.9 && r3.y < 1.9) ic = mix(vec3(0.17, 0.11, 0.07), vec3(0.34, 0.33, 0.31), hb.x) * (0.75 + 0.25 * step(0.06, abs(fract(along * 1.6) - 0.5)));
              float px = abs(along - R.x * (0.8 - 0.55 * hb.x)); if (kind < 0.5 && hc2 > 0.62 && px < 0.42 && abs(r3.y - 1.75) < 0.3) ic = px > 0.37 || abs(r3.y - 1.75) > 0.26 ? vec3(0.06) : mix(vec3(0.42), h33(vec3(rid, 5.0)), 0.38) * 0.75 + 0.05;
            }
            vec3 lv = r3 - vec3(R.x * 0.5, R.y * 0.86, min(R.z * 0.5, 2.4)); float lk = 1.7 / (1.0 + dot(lv, lv) * 0.30), corner = 0.65 + 0.35 * smoothstep(0.0, 0.7, min(min(r3.x, R.x - r3.x), min(r3.y, R.y - r3.y)));
            inC = ic * (dl * exp(-r3.z * 0.24) * vec3(0.92, 1.0, 1.08) + lamp * lk * lit * (uWinK * 0.62 + (shop * 0.34 + lob * 0.25) * day)) * corner;
          } else
          #endif
          inC = vec3(0.45, 0.43, 0.40) * (dl * 0.55 + lamp * lit * (uWinK * 0.46 + shop * 0.18 * day));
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
          wo = mix(wo, mix(0.62, mix(1.0, 0.8, smoothstep(0.12, 0.0, 1.0 - w.y)), gin), open);
          aiSun = mix(1.0, mix(0.35, sunIn, gin), open);
        } else if (kind < 3.5) {                               // panjur
          float s = fract(Lp.y / 0.17), sh = smoothstep(0.0, 0.75, s); vec3 lc = vec3(0.24, 0.25, 0.26) * mix(0.25 + 0.75 * sh, 0.6, smoothstep(0.03, 0.12, pw)); alb = mix(alb, mix(lc, vec3(0.3), fr), open); rgh = mix(rgh, 0.5, open); nt = mix(nt, vec2(0.0, 0.45 * (1.0 - smoothstep(0.03, 0.12, pw))), open); aiSun = mix(1.0, sunIn, open);
        } else {                                               // kepenk
          float s = fract(Lp.y / 0.11), rb = 0.72 + 0.28 * smoothstep(0.0, 0.3, s) * smoothstep(1.0, 0.7, s); vec3 lc = mix(vec3(0.34, 0.36, 0.38), mix(vec3(0.22), h33(vec3(id, 2.0)) * 0.5, 0.4), step(0.6, h.y)) * mix(rb, 0.86, smoothstep(0.03, 0.12, pw)); alb = mix(alb, lc * (0.7 + 0.5 * gr), open * gin); rgh = mix(rgh, 0.5, open); nt = mix(nt, vec2(0.0, (s - 0.5) * 0.5 * (1.0 - smoothstep(0.02, 0.1, pw))), open); aiSun = mix(1.0, sunIn, open);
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
      if (dist < 240.0) { vec4 mn = texture(uMatN, vec3(wu * lp.x, L)); nt = (mn.xy * 2.0 - 1.0) * smoothstep(240.0, 30.0, dist); rg = mn.z; ao = mn.w; }
      #endif
      float gut = 0.0;
      if (road) {
        vec2 c = vWPos.xz + 1440.0, k = floor(c / 120.0 + 0.5), d = c - k * 120.0; bool ns = abs(d.x) < 10.02, ew = abs(d.y) < 10.02; float hp = max(length(vec2(fwidth(vWPos.x), fwidth(vWPos.z))) * 0.5, 0.004), pt = 0.0, pkL = 1.0;
        if (vWPos.z > 1458.0) { ew = false; pkL = 0.0; d.y = 31.0 + fract(vWPos.z / 22.5) * 22.5; }        // üs köprüsü: kavşaksız yol
        #define BX(x, a, b) clamp((min((x) + hp, b) - max((x) - hp, a)) / (2.0 * hp), 0.0, 1.0)
        vec3 ph = vec3(0.0);
        #ifndef AI_LITE
        /* eski yamalar */
        vec2 pc = vec2(wu.x * 0.18 + floor(wu.y * 0.31) * 0.37, wu.y * 0.31); ph = h33(vec3(floor(pc), 7.0)); if (ph.x > 0.93) { vec2 pf = fract(pc); vec2 pe = min(pf, 1.0 - pf) * vec2(5.5, 3.2); float pm = smoothstep(0.25, 0.32, min(pe.x, pe.y)); al *= mix(1.0, 0.62 + 0.5 * ph.y, pm); al *= 1.0 - 0.5 * smoothstep(0.12, 0.0, abs(min(pe.x, pe.y) - 0.28)); }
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
          vec2 mh = vec2(aa - 1.75, abs(fract(l / 40.0 + ph.z * 0.0 + 0.23) - 0.5) * 40.0); float mr = length(mh); if (mr < 0.35) { float ring = smoothstep(0.025, 0.0, abs(mr - 0.305)); al = vec3(0.030, 0.028, 0.027) * (0.75 + 0.5 * step(0.5, fract(mh.x * 11.0)) * step(0.5, fract(mh.y * 11.0))) * (1.0 - 0.6 * ring); rg = 0.62; ao = 1.0; }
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
      if (walk) { vec2 c = vWPos.xz + 1440.0, d = c - floor(c / 120.0 + 0.5) * 120.0, ad = abs(d); float e = min(ad.x, ad.y); al *= mix(0.72, 1.0, smoothstep(10.2, 11.4, e)); float o = max(ad.x, ad.y); if (e > 10.55 && e < 11.15 && o > 11.0 && o < 15.0) { vec2 q = fract(wu * 5.0) - 0.5; float dt = smoothstep(0.32, 0.26, length(q)); al = vec3(0.60, 0.40, 0.04) * (0.7 + 0.4 * dt) * (0.7 + 0.5 * mc2); } }
      /* ıslaklık ve su birikintileri */
      float wet = uWet * up, pud = 0.0;
      if (wet > 0.01) { pud = smoothstep(0.50, 0.40, mc2 * 0.55 + mac * 0.45 - gut * 0.30 - (road ? 0.02 : -0.10)) * smoothstep(0.15, 0.7, uWet); al *= 1.0 - 0.52 * wet; rg = mix(mix(rg, rg * 0.42, wet), 0.025, pud); nt *= 1.0 - pud; ao = mix(ao, 1.0, pud); al *= 1.0 - 0.45 * pud;
        #ifndef AI_LITE
        if (uRain > 0.0 && dist < 60.0) { vec2 rs = vec2(0.0); for (int i = 0; i < 2; i++) { vec2 rp = wu * (2.9 + float(i) * 1.7) + float(i) * 3.7, ri = floor(rp), rf = fract(rp) - 0.5; vec3 rh = h33(vec3(ri, float(i))); float rt = fract(uTimeG * (0.9 + rh.z * 0.5) + rh.x), rr = length(rf - (rh.xy - 0.5) * 0.4), w = sin((rr - rt * 0.5) * 46.0) * smoothstep(0.10, 0.0, abs(rr - rt * 0.5)) * (1.0 - rt); rs += normalize(rf + 1e-4) * w; } nt += rs * 0.11 * uRain * mix(0.25, 1.0, pud) * smoothstep(38.0, 5.0, dist); }
        #endif
      }
      diffuseColor.rgb = al; roughnessFactor = clamp(rg, 0.02, 1.0); metalnessFactor = 0.0; aiOcc = ao; aiPud = max(pud, wet * 0.35 * (road ? 1.0 : 0.6)); aiNt = nt;
      normal = normalize((viewMatrix * vec4(Mo * (Nw + Ta * nt.x + Ba * nt.y), 0.0)).xyz);
    }`;
  /* Islak zeminde düzlem yansıması */
  const WET_F = `
    if (uReflOn > 0.5 && aiPud > 0.02 && abs(vWPos.y - uReflY) < 0.4) {
      vec4 rc = uReflM * vec4(vWPos, 1.0); vec2 ru = rc.xy / rc.w + aiNt * vec2(0.05, 0.09); float cv = max(dot(geometryNormal, geometryViewDir), 0.0), fr = 0.03 + 0.97 * pow(1.0 - cv, 5.0);
      vec3 rf = textureLod(uRefl, ru, 1.0 + material.roughness * 7.0).rgb; radiance = mix(radiance, rf, clamp(aiPud * 1.6, 0.0, 1.0));
    }`;

  function facadeMat() {
    return Gfx.std({ vertexColors: true, roughness: 1, metalness: 0 }, { env: true, city: true, key: 'fac', hook(sh) {
      Object.assign(sh.uniforms, U); sh.uniforms.uReflY = Gfx.shared.uReflY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', FACADE_V[0]).replace('#include <begin_vertex>', FACADE_V[1]);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + COMMON_F + '\nuniform mat4 modelMatrix; flat varying float vSt; varying vec2 vFu; varying vec3 vNw; uniform vec4 uFS[' + table.length + ']; uniform sampler2D uShop; uniform float uWinK, uSignK;')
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
    return Gfx.std({ map: leafT, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42, roughness: 0.75, metalness: 0 }, { key: 'leaf', hook(sh) {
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

  return { COMMON_F, build, paint, sync, facadeMat, worldMat, leafMat, L, SIZE, STYLES, BAY, FLOOR, U, get leaf() { return leafT; }, get signs() { return signT; } };
})();
