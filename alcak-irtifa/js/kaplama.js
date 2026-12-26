'use strict';
/* Kaplama: gövdeye giydirilen çizim. Doku üç şerittir: sol yan, sağ yan, üst; hepsinde aracın önü soldadır.
   Çizim aracın kendi ölçüleriyle, metre olarak yapılır. Yazılar sağ yanda ayna çevrilir, böylece dışarıdan her iki yanda da düz okunur */

const Wrap = (() => {
  const FONT = '"Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
  let none = null;
  function blank() { if (!none) { none = new THREE.DataTexture(new Uint8Array(4), 1, 1); none.needsUpdate = true; } return none; }
  const poly = (g, P, c) => { g.fillStyle = c; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fill(); };

  /* B: gövdenin sınırları: z0 ön, z1 arka, y0 alt, y1 üst, hw yarı en. draw(K): K.sides(a => …) iki yanı, K.top(a => …) üstü çizer */
  function sheet(B, draw, size) {
    const S = size || (Gfx.small ? 512 : 1024), c = makeCanvas(S, S), g = c.getContext('2d'), Q = S / 4, kz = S / (B.z1 - B.z0), ky = Q / (B.y1 - B.y0), kx = S / 2 / (B.hw * 2);
    const word = (str, h, color, o, set) => { o = o || {}; g.save(); g.font = (o.w || '900') + ' 136px ' + (o.font || FONT); g.textAlign = o.al || 'center'; g.textBaseline = 'alphabetic'; set(h / 100); if (o.skew) g.transform(1, 0, -o.skew, 1, 0, 0); if (o.line) { g.lineWidth = o.lw || 18; g.lineJoin = 'round'; g.strokeStyle = o.line; g.strokeText(str, 0, 50); } g.fillStyle = color; g.fillText(str, 0, 50); g.restore(); };
    const K = {
      B, g, S,
      sides(fn) {
        for (let i = 0; i < 2; i++) {
          g.save(); g.beginPath(); g.rect(0, i * Q, S, Q); g.clip(); const py = (y) => (i + 1) * Q - (y - B.y0) * ky, d = i ? -1 : 1; g.setTransform(kz, 0, 0, -ky, -B.z0 * kz, py(0));
          fn({ g, i, rect(z0, y0, z1, y1, col) { g.fillStyle = col; g.fillRect(z0, y0, z1 - z0, y1 - y0); }, poly: (P, col) => poly(g, P, col), text: (s, z, y, h, col, o) => word(s, h, col, o, (k) => g.setTransform(d * k * kz, 0, 0, k * ky, (z - B.z0) * kz, py(y))) }); g.restore();
        }
      },
      /* üst: birinci eksen z (önden arkaya), ikinci eksen x. rev: yazı önden okunur; yoksa arkadan */
      top(fn) {
        g.save(); g.beginPath(); g.rect(0, S / 2, S, S / 2); g.clip(); g.setTransform(kz, 0, 0, kx, -B.z0 * kz, S / 2 + B.hw * kx);
        fn({ g, rect(z0, x0, z1, x1, col) { g.fillStyle = col; g.fillRect(z0, x0, z1 - z0, x1 - x0); }, poly: (P, col) => poly(g, P, col), text: (s, z, x, h, col, o) => word(s, h, col, o, (k) => { const r = o && o.rev ? -1 : 1; g.setTransform(0, r * k * kx, r * k * kz, 0, (z - B.z0) * kz, S / 2 + (x + B.hw) * kx); }) }); g.restore();
      }
    };
    draw(K); return c;
  }
  function paint(B, draw, size) {
    const t = new THREE.CanvasTexture(sheet(B, draw, size)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Gfx.small ? 4 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.userData.B = B; return t;
  }
  /* Malzemenin uniform değerlerini bir dokuya göre ayarlar; tex yoksa düz boya */
  function dress(L, tex) { if (!L.uWrap) return; const B = tex && tex.userData.B; L.uWrap.value = tex || blank(); if (B) L.uWb.value.set(B.z0, 1 / (B.z1 - B.z0), B.y0, 1 / (B.y1 - B.y0)); L.uWx.value = B ? 0.5 / B.hw : 0; L.uWe.value.set(B && B.yf ? B.yf : 0, B && B.yr ? B.yr : 0); }
  const uniforms = () => ({ uWrap: { value: blank() }, uWb: { value: new THREE.Vector4(0, 1, 0, 1) }, uWx: { value: 0 }, uWe: { value: new THREE.Vector2(0, 0) }, uFin: { value: new THREE.Vector4(-1, -1, 1, 0) }, uTwo: { value: new THREE.Color(1, 1, 1) }, uNeo: { value: new THREE.Vector4(0, 0, 0, 0) } });      // yüzey: pürüz, metal, vernik, sedef (eksi: parçanın kendi değeri) · sedefin ikinci rengi · neon
  /* Yüzeyin baktığı yöne göre yan ya da üst çizim; türevler ayrı alınır ki iki şeridin birleştiği yerde çizgi çıkmasın */
  const GLSL = `uniform vec4 uFin, uNeo; uniform vec3 uTwo; varying vec3 vWp, vWn; uniform sampler2D uWrap; uniform vec4 uWb; uniform float uWx; uniform vec2 uWe;
    vec4 wrapC() { vec3 n = abs(vWn); float z = clamp((vWp.z - uWb.x) * uWb.y, 0.004, 0.996), ey = (vWp.z < 0.0 ? uWe.x : uWe.y) - vWp.y, dz = clamp(ey < 0.0 ? - ey * step(0.9, n.z) : ey, 0.0, 0.8) * smoothstep(0.5, 0.8, n.z); vec2 a = vec2(z, (vWp.x > 0.0 ? 0.5 : 0.75) + 0.25 * clamp((vWp.y - uWb.z) * uWb.w, 0.012, 0.988)), b = vec2(clamp(clamp((vWp.z - uWb.x) * uWb.y, 0.004, 0.996) - sign(vWp.z) * dz * uWb.y, 0.004, 0.996), 0.5 - 0.5 * clamp(vWp.x * uWx + 0.5, 0.006, 0.994)), ax = dFdx(a), ay = dFdy(a), bx = dFdx(b), by = dFdy(b);
      return n.x > max(n.y * 0.92, n.z * 0.8) ? textureGrad(uWrap, a, ax, ay) : textureGrad(uWrap, b, bx, by); }`;
  function hook(sh) {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position; vWn = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('if (vPt > 0.9) diffuseColor.rgb *= uPaint;', 'if (vPt > 0.9) { vec4 wc = wrapC(); diffuseColor.rgb = mix(diffuseColor.rgb * uPaint, wc.rgb, wc.a); if (uFin.w > 0.0) { float pn = 1.0 - saturate(abs(dot(normalize(vNormal), normalize(vViewPosition)))); diffuseColor.rgb = mix(diffuseColor.rgb, uTwo * 0.85, uFin.w * smoothstep(0.18, 0.85, pn)); } }')
      .replace('float roughnessFactor = max(0.045, vRM.x);', 'float roughnessFactor = max(0.045, vRM.x); if (vPt > 0.9 && uFin.x > 0.0) roughnessFactor = uFin.x;').replace('float metalnessFactor = vRM.y;', 'float metalnessFactor = vRM.y; if (vPt > 0.9 && uFin.x > 0.0) metalnessFactor = uFin.y;')
      .replace('vec3 gc = diffuseColor.rgb; if (gk > 49.5)', 'vec3 gc = diffuseColor.rgb; if (gk > 69.5) { gc = uNeo.rgb; gk = (gk - 70.0) * uNeo.a; } else if (gk > 49.5)');
  }

  /* ---------------- desen ---------------- */
  /* Tekrarlayan karo, yüzeyin baktığı üç yönden karıştırılarak giydirilir. Karoda kırmızı ikinci renk, yeşil üçüncü renk, mavi ışıktır */
  const patUniforms = () => ({ uPatT: { value: blank() }, uPat: { value: new THREE.Vector4(1, 0, 0, 0) }, uPatF: { value: new THREE.Vector2(-1, 0) }, uCamC: { value: new THREE.Color(0, 0, 0) } });
  const PAT = `uniform sampler2D uPatT; uniform vec4 uPat; uniform vec2 uPatF; uniform vec3 uCamC; float patK = 0.0;
    vec3 patAt(vec3 p, vec3 dx, vec3 dy) { vec3 n = abs(cross(dx, dy)); n /= max(max(n.x, n.y), max(n.z, 1e-20)); n = pow(n, vec3(6.0)); n /= n.x + n.y + n.z; return textureGrad(uPatT, p.zy, dx.zy, dy.zy).rgb * n.x + textureGrad(uPatT, p.xz, dx.xz, dy.xz).rgb * n.y + textureGrad(uPatT, p.xy, dx.xy, dy.xy).rgb * n.z; }`;
  const PAT_C = 'vec3 pt = patAt(vLp * uPat.x, pdx, pdy); patK = pt.b * uPat.z;';
  /* Malzemenin parçalarına deseni ekler: old, desen kapalıyken çalışan boya satırı */
  function pattern(sh, old, set) {
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PAT).replace(old, 'vec3 pdx = dFdx(vLp) * uPat.x, pdy = dFdy(vLp) * uPat.x; if (vPt > 0.9 && uPat.y > 0.5) { ' + PAT_C + ' ' + (set || 'diffuseColor.rgb *= mix(mix(uPaint, uCamA, pt.r), uCamB, pt.g);') + ' } else ' + old)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uCamC * patK;')
      .replace('float roughnessFactor = max(0.045, vRM.x);', 'float roughnessFactor = max(0.045, vRM.x); if (vPt > 0.9 && uPatF.x >= 0.0) roughnessFactor = uPatF.x;').replace('float metalnessFactor = vRM.y;', 'float metalnessFactor = vRM.y; if (vPt > 0.9 && uPatF.x >= 0.0) metalnessFactor = uPatF.y;');
  }

  /* ---------------- polis giydirmesi ---------------- */
  /* Beyaz gövde, lacivert kuşak, turkuaz yansıtıcı şeritler. Gerçek bir kurumun arması ya da düzeni kullanılmaz. C: kuşağın alt ve üst çizgisi, kapıların ortası */
  const NAVY = '#0a1c46', SNOW = '#eef1f2', TURK = '#12cfc0', made = new Map();
  function police(name, B) {
    if (made.has(name)) return made.get(name);
    const t = paint(B, (K) => {
      const { z0, z1, y0, y1, hw } = B, a0 = B.b0, a1 = B.b1, h = a1 - a0, m = B.door || 0;
      K.sides((a) => {
        a.rect(z0, y0, z1, y1, SNOW); a.rect(z0, y0, z1, y0 + 0.13, NAVY);
        a.poly([[z0 + 0.05, a0 + h * 0.62], [z0 + 0.95, a0], [z1, a0], [z1, a1], [z0 + 0.42, a1]], NAVY);
        for (let i = 0; i < 3; i++) { const z = z0 + 0.98 + i * 0.17; a.poly([[z, a0], [z + 0.075, a0], [z - 0.075 + 0.075, a1], [z - 0.15 + 0.075, a1]].map(p => [p[0], p[1]]), i ? 'rgba(18,207,192,' + (0.75 - i * 0.22) + ')' : TURK); }
        const q = h / 2; for (let i = 0; i < 7; i++) for (let j = 0; j < 2; j++) { const z = z1 - (i + 1) * q * 1.25; if (z < m + 0.95) continue; if ((i + j) % 2) a.rect(z, a0 + j * q, z + q * 1.25, a0 + (j + 1) * q, TURK); }
        a.rect(z0 + 0.5, a1 + 0.012, z1, a1 + 0.034, TURK); a.rect(z0 + 0.98, a0 - 0.034, z1, a0 - 0.012, TURK);
        a.text('POLİS', m, (a0 + a1) / 2, h * 0.7, '#ffffff', { skew: 0 });
      });
      K.top((a) => {
        a.rect(z0, -hw, z1, hw, SNOW); for (const s of [-1, 1]) a.poly([[z0, s * hw], [z0, s * hw * 0.62], [B.hood, s * hw * 0.8], [B.hood, s * hw]], NAVY);
        for (const s of [-1, 1]) a.poly([[z0, s * hw * 0.62], [z0, s * hw * 0.57], [B.hood, s * hw * 0.75], [B.hood, s * hw * 0.8]], TURK);
        a.text('POLİS', lerp(z0, B.hood, 0.5), 0, 0.26, NAVY, { rev: 1 }); a.text(B.no || '07', B.roof, 0, 0.42, NAVY); a.rect(B.roof + 0.34, -0.42, B.roof + 0.38, 0.42, TURK);
        a.rect(z1 - 0.12, -hw, z1, hw, NAVY); a.text('POLİS', lerp(B.trunk, z1, 0.42), 0, 0.17, NAVY);
      });
    });
    made.set(name, t); return t;
  }
  return { sheet, paint, dress, uniforms, hook, patUniforms, pattern, PAT, police, blank };
})();
