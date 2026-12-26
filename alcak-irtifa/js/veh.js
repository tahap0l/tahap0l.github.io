'use strict';
/* Araç atölyesi: bütün kara/deniz/hava makinelerinin ortak malzemesi, yüzey örme araçları ve otomobil gövdeleri.
   Köşe verisi: renk (tam beyaz = boya, örnek rengiyle çarpılır) · uv = (pürüzlülük, metallik) · aGlow = ışık (10+ far, 20+ fren, 30+ geri, 40+ sinyal) */

const Veh = (() => {
  const { beam, tube, ball, bx } = Prim, RX = Math.PI / 2, W1 = [1, 1, 1];
  const C = {
    black: lin('#0c0d0f'), rubber: lin('#141517'), plastic: lin('#1d1f22'), dark: lin('#2a2d31'), glass: lin('#0b1014'), chrome: lin('#c9ced2'), steel: lin('#8d949b'), alu: lin('#b4bac0'), gun: lin('#3b4046'),
    disc: lin('#6c7075'), red: lin('#c01a16'), tail: lin('#ff1a0e'), head: lin('#f2f6ff'), amber: lin('#ff8a1a'), white: lin('#e8eaec'), leather: lin('#26211d'), tan: lin('#8a5a34'), carbon: lin('#17191c'), gold: lin('#c79a3a'), screen: lin('#58c8ff'), olive: lin('#4d5638'), sand: lin('#a8946a'), orange: lin('#ff7a1a')
  };
  /* fn içinde eklenen her köşeye pürüzlülük/metallik yazar */
  function mt(g, r, m, fn) { const a = g.n; fn(); for (let i = a; i < g.n; i++) { g.uv[i * 2] = r; g.uv[i * 2 + 1] = m; } }
  /* Yumuşak eğri: [[x, y], …] noktalarından geçer */
  function curve(p) {
    return (x) => {
      let i = 0; while (i < p.length - 2 && x > p[i + 1][0]) i++;
      const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)], h = c[0] - b[0], t = clamp((x - b[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t;
      const m0 = (c[1] - a[1]) / ((c[0] - a[0]) || 1) * h, m1 = (d[1] - b[1]) / ((d[0] - b[0]) || 1) * h;
      return (2 * t3 - 3 * t2 + 1) * b[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[1] + (t3 - t2) * m1;
    };
  }
  /* Yüzey ör: f(u, v) → [x, y, z]; us, vs: örnek listeleri (0..1 ya da serbest); cls(u, v) → [renk, pürüz, metal, ışık] ya da null (delik).
     Normaller yüzeyin eğiminden hesaplanır; flip: yüz yönünü çevirir */
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function surf(g, us, vs, f, cls, flip, nf) {
    const nu = us.length, nv = vs.length, P = [], N = [], e = 1e-3;
    const du = (us[nu - 1] - us[0]) * e, dv = (vs[nv - 1] - vs[0]) * e;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const u = us[i], v = vs[j], p = f(u, v); if (nf) { P.push(p); N.push(nf(p)); continue; } const u0 = i === nu - 1 ? u - du : u, u1 = i === nu - 1 ? u : u + du, v0 = j === nv - 1 ? v - dv : v, v1 = j === nv - 1 ? v : v + dv;
      let a = f(u1, v), b = f(u0, v); _a.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); a = f(u, v1); b = f(u, v0); _b.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (_a.lengthSq() < 1e-16) { a = f(u1, (v + vs[nv >> 1]) / 2); b = f(u0, (v + vs[nv >> 1]) / 2); _a.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }
      _a.cross(_b).normalize(); if (flip) _a.multiplyScalar(-1); P.push(p); N.push([_a.x, _a.y, _a.z]);
    }
    for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const k = cls((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2, i, j); if (!k) continue;
      const q = flip ? [i * nv + j, i * nv + j + 1, (i + 1) * nv + j + 1, (i + 1) * nv + j] : [i * nv + j, (i + 1) * nv + j, (i + 1) * nv + j + 1, i * nv + j + 1], s = g.n;
      for (const n of q) g.vert(P[n][0], P[n][1], P[n][2], N[n][0], N[n][1], N[n][2], k[1], k[2], k[0][0], k[0][1], k[0][2], k[3]);
      g.tri(s, s + 1, s + 2); g.tri(s, s + 2, s + 3);
    }
  }
  const seq = (a, b, n) => { const o = []; for (let i = 0; i <= n; i++) o.push(a + (b - a) * i / n); return o; };
  function lathe(g, pts, seg, m, cls) {                                       // pts: [yarıçap, y]; Y ekseni çevresinde döner
    const n = pts.length; surf(g, seq(0, 1, seg), seq(0, n - 1, n - 1), (u, v) => { const i = Math.min(n - 2, Math.floor(v)), t = v - i, r = lerp(pts[i][0], pts[i + 1][0], t), y = lerp(pts[i][1], pts[i + 1][1], t), a = -u * TAU; _p.set(Math.cos(a) * r, y, Math.sin(a) * r); if (m) _p.applyMatrix4(m); return [_p.x, _p.y, _p.z]; }, (u, v) => cls(Math.floor(v), u));
  }
  const _p = new THREE.Vector3();

  /* ---------------- malzeme ---------------- */
  /* o.local: aracın çevresi canlı yansır (oyuncu aracı). Işık grupları uniform ile açılıp kapanır */
  function material(o) {
    o = o || {};
    const L = { uPaint: { value: new THREE.Color(1, 1, 1) }, uLite: { value: new THREE.Vector4(0, 0, 0, 0) }, uHeat: { value: 0 }, uIn: { value: o.inside ? 1 : 0 } }, camo = !!o.camo;
    if (camo) { L.uCamA = { value: new THREE.Color(o.camo[0]) }; L.uCamB = { value: new THREE.Color(o.camo[1]) }; L.uDirt = { value: new THREE.Vector3(o.dirt === undefined ? 0.6 : o.dirt, o.dirtY || 1.3, o.camoK || 0.8) }; }
    const pat = camo || o.pat; if (pat) { Object.assign(L, Wrap.patUniforms()); if (!camo) { L.uCamA = { value: new THREE.Color(o.pat[0]) }; L.uCamB = { value: new THREE.Color(o.pat[1]) }; } }      // seçilen desen: karo, ölçek ve renkler sonradan değişir
    if (o.neon) { L.glA = { value: new THREE.Vector3(0.35, 0.045, 1) }; L.glB = { value: new THREE.Vector3(0.04, 0.25, 1) }; L.uNeon = { value: new THREE.Vector4(1.5, 0, 0, 0) }; L.uPaint.value.setRGB(0.16, 0.09, 0.62); L.uNe = { value: [[0.52, 0.03, 0.56], [0.2, 0.035, 0.7], [0.02, 0.13, 0.85], [0.05, 0.22, 1], [0.62, 0.05, 1], [0.03, 0.75, 1]].map(c => new THREE.Vector3(...c)) }; }      // parlaklık, saat, ayakların yüksekliği, yayın gerginliği
    if (o.wrap) { Object.assign(L, Wrap.uniforms()); if (o.wrap !== true) Wrap.dress(L, o.wrap); }      // giydirme: doku sonradan da değişebilir
    if (o.cut) L.uCut = { value: 0 };                                          // iç kamerada kabini dolduran dış gövde parçaları çizilmez: [yarı en, y0, y1, z0, z1]
    const mat = Gfx.std({ vertexColors: true, roughness: 1, metalness: 1, side: o.two ? THREE.DoubleSide : THREE.FrontSide, shadowSide: THREE.DoubleSide }, { env: true, city: !!o.inst, local: !!o.local, key: 'veh' + (camo || o.inside ? '' : 'v') + (o.inside ? 'i' : '') + (camo ? 'c' : '') + (o.inst ? 'n' : '') + (o.neon ? 'e' : '') + (o.wrap ? 'w' : '') + (o.pat ? 'p' : '') + (o.cut ? 'k' + o.cut.join('_') : ''), hook(sh) {
      Object.assign(sh.uniforms, L);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGl; varying vec2 vRM; varying float vPt;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGl = aGlow; vRM = uv;')
        .replace('#include <color_vertex>', 'vColor = color; vPt = step(0.995, color.r) * step(0.995, color.g) * step(0.995, color.b);\n#ifdef USE_INSTANCING_COLOR\nif (vPt > 0.5) vColor = instanceColor.rgb;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGl; varying vec2 vRM; varying float vPt; uniform vec3 uPaint; uniform vec4 uLite; uniform float uHeat, uIn;')
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (vPt > 0.9) diffuseColor.rgb *= uPaint;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max(0.045, vRM.x);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          { float gk = vGl; vec3 gc = diffuseColor.rgb; if (gk > 49.5) { gk = (gk - 50.0) * uHeat; gc = vec3(1.0, 0.075 + 0.05 * uHeat, 0.008); } else if (gk > 39.5) gk = (gk - 40.0) * uLite.w; else if (gk > 29.5) gk = (gk - 30.0) * uLite.z; else if (gk > 19.5) gk = (gk - 20.0) * uLite.y; else if (gk > 9.5) gk = (gk - 10.0) * uLite.x; totalEmissiveRadiance += gc * gk; }`)
        + ''; if (o.wrap) Wrap.hook(sh);
      if (!camo && !o.inside) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (vPt > 0.9) {
            float cn = saturate(dot(geometryNormal, geometryViewDir)), cf = (0.045 + 0.72 * pow(max(1.0 - cn, 0.0), 5.0))${o.wrap ? ' * uFin.z' : ''}; vec3 cr = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
            ${o.local ? 'vec3 ce = textureLod(uCityEnv, cr, 0.8).rgb;' : 'float ck = 1.0 - smoothstep(40.0, 190.0, vWPos.y + cr.y * 120.0); vec3 ce = mix(textureLod(uSkyEnv, cr, 0.8).rgb, textureLod(uCityEnv, cr, 0.8).rgb, ck) * (0.4 + 0.6 * aiA.x);'}
            reflectedLight.directDiffuse *= 1.0 - cf; reflectedLight.indirectDiffuse *= 1.0 - cf; reflectedLight.indirectSpecular += ce * cf;
            vec3 ch = normalize(directLight.direction + geometryViewDir); reflectedLight.directSpecular += directLight.color * (cf * 26.0 * pow(saturate(dot(geometryNormal, ch)), 900.0) * step(0.0, dot(geometryNormal, directLight.direction)));
          }`);
      /* okçu meka: bakış açısına göre mordan maviye dönen zırh; içinden aşağıdan yukarı ışık akan çizgiler (parlaklık kodu 60+) */
      if (o.neon) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          uniform vec4 uNeon; uniform vec3 uNe[6];`).replace('if (vPt > 0.9) diffuseColor.rgb *= uPaint;', '')
        .replace('{ float gk = vGl; vec3 gc = diffuseColor.rgb; if (gk > 49.5)', `float neH = vWPos.y - uNeon.z;
          if (vPt > 0.9) { float nv = saturate(dot(normal, normalize(vViewPosition))) + 0.1 * sin(neH * 0.7 + uNeon.y * 0.5); nv -= 0.42 * smoothstep(3.0, 14.0, neH) - 0.12; vec3 na = mix(uNe[0], uNe[1], smoothstep(0.05, 0.4, nv)); na = mix(na, uNe[2], smoothstep(0.45, 0.9, nv)); diffuseColor.rgb *= max(na + uPaint - vec3(0.16, 0.09, 0.62), vec3(0.0)); }
          { float gk = vGl; vec3 gc = diffuseColor.rgb; if (gk > 59.5) { float nw = sin(neH * 0.42 - uNeon.y * 1.3), np = pow(0.5 + 0.5 * sin(neH * 1.15 - uNeon.y * 5.5), 12.0); gc = mix(mix(mix(uNe[3], uNe[4], saturate(-nw * 1.5)), uNe[5], saturate(nw * 0.95)), vec3(0.7, 0.8, 1.0), np * 0.5 + uNeon.w * 0.12); gk = (gk - 60.0) * uNeon.x * (0.7 + 1.5 * np + 0.7 * uNeon.w); } else if (gk > 49.5)`);
      if (o.inst) {                                                          // trafik: ışıklar örnek başına; sinyal lambası tarafına göre yanar
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 iLite; varying vec4 vLi;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLi = iLite; vLi.w = iLite.w < 0.5 ? 0.0 : iLite.w < 1.5 ? 1.0 : iLite.w < 2.5 ? step(0.0, position.x) : step(position.x, 0.0);');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vLi;').split('* uLite.').join('* vLi.');
      }
      if (o.pat) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp; uniform vec3 uCamA, uCamB;'); Wrap.pattern(sh, 'if (vPt > 0.9) diffuseColor.rgb *= uPaint;'); }
      if (camo) {                                                            // kamuflaj deseni ve alttan yukarı azalan toz
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLp = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vLp; uniform vec3 uCamA, uCamB, uDirt; float cmH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float cmN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(cmH(i), cmH(i + vec3(1, 0, 0)), f.x), mix(cmH(i + vec3(0, 1, 0)), cmH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(cmH(i + vec3(0, 0, 1)), cmH(i + vec3(1, 0, 1)), f.x), mix(cmH(i + vec3(0, 1, 1)), cmH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
          .replace('if (vPt > 0.9) diffuseColor.rgb *= uPaint;', `if (vPt > 0.9) { vec3 q = vLp * uDirt.z; float w = fwidth(q.x) + fwidth(q.y) + fwidth(q.z) + 0.02, n1 = cmN(q + cmN(q * 2.7) * 0.5) - 0.56, n2 = cmN(q * 1.12 + 31.7 + cmN(q * 3.1 + 5.0) * 0.4) - 0.6; vec3 c = uPaint; c = mix(c, uCamA, smoothstep(-w, w, n1)); c = mix(c, uCamB, smoothstep(-w, w, n2)); diffuseColor.rgb *= c * (0.86 + 0.28 * cmN(vLp * 9.0)); }
            { float dn = cmN(vLp * 3.0) * 0.6 + cmN(vLp * 11.0) * 0.4, dk = uDirt.x * smoothstep(uDirt.y, 0.0, vLp.y + (dn - 0.5) * 0.9); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.185, 0.14) * (0.7 + 0.6 * dn), dk * step(vGl, 0.01)); }`); Wrap.pattern(sh, 'if (vPt > 0.9) { vec3 q = vLp * uDirt.z;');
      }
      if (o.cut) { const q = o.cut.map(v => v.toFixed(3)); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCut;').replace('#include <color_fragment>', 'if (uCut > 0.5 && abs(vLp.x) < ' + q[0] + ' && vLp.y > ' + q[1] + ' && vLp.y < ' + q[2] + ' && vLp.z > ' + q[3] + ' && vLp.z < ' + q[4] + ') discard;\n#include <color_fragment>'); }
      if (o.inside) {                                                        // kabin içi: boyada dalgalanma, aşağı süzülen kir izleri
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLi3;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLi3 = position;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
          varying vec3 vLi3; float inH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
          float inN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(inH(i), inH(i + vec3(1, 0, 0)), f.x), mix(inH(i + vec3(0, 1, 0)), inH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(inH(i + vec3(0, 0, 1)), inH(i + vec3(1, 0, 1)), f.x), mix(inH(i + vec3(0, 1, 1)), inH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
          .replace('#include <roughnessmap_fragment>', `float inA = inN(vLi3 * 5.3) * 0.6 + inN(vLi3 * 23.0) * 0.4, inD = inN(vec3(vLi3.x * 26.0, vLi3.y * 3.0, vLi3.z * 26.0)); if (vGl < 0.01) diffuseColor.rgb *= (0.80 + 0.40 * inA) * (1.0 - 0.22 * smoothstep(0.55, 0.9, inD));
          float roughnessFactor = max(0.045, vRM.x);`).replace('float roughnessFactor = max(0.045, vRM.x);\n          float roughnessFactor', 'float roughnessFactor');
        sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', 'aiOcc *= 0.42;\n#include <lights_fragment_begin>');
        /* gece gösterge ışığı: kadranların önünden kabine yayılır */
        sh.uniforms.uCabP = Gfx.shared.uCabP; sh.uniforms.uCabC = Gfx.shared.uCabC;
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uCabP; uniform vec3 uCabC;').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (uCabP.w > 0.0) { vec3 cl = uCabP.xyz + vViewPosition; float c2 = dot(cl, cl), cn = max(dot(geometryNormal, cl) * inversesqrt(c2 + 1e-4), 0.0) * 0.8 + 0.2; reflectedLight.directDiffuse += (material.diffuseColor + 0.004) * uCabC * (uCabP.w * cn / (0.12 + c2)); }`);
      }
    } });
    mat.userData.L = L; mat.userData.again = () => material(o); return mat;
  }
  /* Cam: koyu, saydam, göğü yansıtan */
  function glassMat(o) { const again = () => glassMat(o), m = Gfx.std({ color: (o && o.color) || 0x0a1216, roughness: 0.04, metalness: 0, transparent: true, opacity: (o && o.opacity) || 0.42, side: THREE.DoubleSide, depthWrite: false }, { env: true, local: !!(o && o.local) }); m.userData.again = again; return m; }

  /* Nazar boncuğu: ipinde sallanır. swing: aracın kendi eksenlerindeki görünür yerçekimi */
  function charm(mat, L) {
    const o = new THREE.Group(), g = new GeoBuilder(true), r = 0.021, y = -L - r; mt(g, 0.9, 0, () => g.add(new THREE.CylinderGeometry(0.0011, 0.0011, L, 6), mat4(0, -L / 2, 0), C.white));
    mt(g, 0.07, 0.1, () => { Prim.ball(g, 0, y, 0, r, lin('#0a2fc4'), 0, 1, 1, 0.42, 26, 18); g.add(new THREE.TorusGeometry(0.0034, 0.0011, 8, 14), mat4(0, -L + 0.001, 0), C.gold); });
    mt(g, 0.12, 0, () => { for (const s of [0, Math.PI]) [[0.66, C.white], [0.45, lin('#58b8f0')], [0.22, C.black]].forEach((q, i) => g.add(new THREE.CircleGeometry(r * q[0], 26), mat4(0, y, 0, 0, s, 0).multiply(mat4(0, 0, r * (0.425 + i * 0.018))), q[1])); });
    const m = new THREE.Mesh(g.build(false), mat); o.add(m); let a = 0, b = 0, va = 0, vb = 0;
    o.swing = (gx, gy, gz, dt) => { const ta = clamp(Math.atan2(gx, -gy), -2.4, 2.4), tb = clamp(Math.atan2(-gz, -gy), -2.4, 2.4), h = Math.min(dt, 0.033) / 2; for (let i = 0; i < 2; i++) { va += (81 * (ta - a) - 2.6 * va) * h; a += va * h; vb += (81 * (tb - b) - 2.6 * vb) * h; b += vb * h; } o.rotation.set(b, 0, a); };
    return o;
  }

  /* ---------------- tekerlek ---------------- */
  /* Merkez başlangıçta, eksen X; dış yüz +X */
  function wheel(r, w, o) {
    o = o || {}; const g = new GeoBuilder(true), m = mat4(0, 0, 0, 0, 0, -RX), rr = r * (o.rim || 0.72), seg = o.lo ? 16 : 36, hw = w / 2, rub = [C.rubber, 0.92, 0], rim = o.rimC || C.alu;
    lathe(g, [[rr, -hw * 0.86], [r * 0.93, -hw], [r * 0.985, -hw * 0.82], [r, -hw * 0.5], [r, 0], [r, hw * 0.5], [r * 0.985, hw * 0.82], [r * 0.93, hw], [rr, hw * 0.86]], seg, m, (i, u) => (i > 1 && i < 6 && !o.lo && (Math.floor(u * 72) % 4 === 0) ? [C.black, 1, 0] : rub));
    lathe(g, [[rr, -hw * 0.86], [rr * 0.93, -hw * 0.7], [rr * 0.9, hw * 0.5], [rr * 0.97, hw * 0.8], [rr, hw * 0.86]].reverse(), seg, m, () => [rim, 0.28, 0.9]);
    if (o.lo) { lathe(g, [[rr * 0.95, hw * 0.55], [0.01, hw * 0.45]], 12, m, (i, u) => (Math.floor(u * 10) % 2 ? [C.dark, 0.6, 0.4] : [rim, 0.35, 0.8])); return g.build(false); }
    if (o.solid) {                                                          // palet tekeri: boyalı çanak, göbek ve cıvatalar
      lathe(g, [[rr * 0.95, hw * 0.62], [rr * 0.78, hw * 0.55], [rr * 0.5, hw * 0.3], [rr * 0.42, hw * 0.62], [rr * 0.2, hw * 0.78], [0.004, hw * 0.8]], 28, m, (i) => (i > 3 ? [C.gun, 0.5, 0.7] : [W1, 0.62, 0.25]));
      mt(g, 0.5, 0.7, () => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.add(new THREE.CylinderGeometry(rr * 0.045, rr * 0.045, w * 0.06, 6), mat4(hw * 0.66, Math.cos(a) * rr * 0.31, Math.sin(a) * rr * 0.31, 0, 0, -RX), C.gun); } }); return g.build(false);
    }
    mt(g, 0.3, 0.9, () => {
      if (o.style) spokes(g, o.style, rr, hw, w, rim, m, o.glow); const n = o.style ? 0 : o.spokes || 5; for (let i = 0; i < n; i++) for (const q of [-1, 1]) { const a = i / n * TAU, at = (rad, da) => [Math.cos(a + da) * rad, Math.sin(a + da) * rad], P = [at(rr * 0.12, q * 0.1), at(rr * 0.5, q * 0.07), at(rr * 0.97, q * 0.2), at(rr * 0.97, q * 0.33), at(rr * 0.5, q * 0.26), at(rr * 0.12, q * 0.9)]; if (q > 0) P.reverse(); g.prism(P, hw * 0.52, hw * 0.74, rim, m, o.glow || 0); }
      g.add(new THREE.CylinderGeometry(rr * 0.2, rr * 0.25, w * 0.13, 20), mat4(hw * 0.62, 0, 0, 0, 0, -RX), rim); for (let i = 0; i < 5; i++) { const a = (i + 0.5) / 5 * TAU; g.add(new THREE.CylinderGeometry(rr * 0.022, rr * 0.022, w * 0.03, 8), mat4(hw * 0.75, Math.cos(a) * rr * 0.13, Math.sin(a) * rr * 0.13, 0, 0, -RX), C.black); }
    });
    mt(g, 0.5, 0.2, () => g.add(new THREE.CylinderGeometry(rr * 0.075, rr * 0.075, w * 0.05, 14), mat4(hw * 0.76, 0, 0, 0, 0, -RX), o.capC || C.red));
    mt(g, 0.42, 0.75, () => g.add(new THREE.CylinderGeometry(rr * 0.8, rr * 0.8, 0.028, 32), mat4(hw * 0.12, 0, 0, 0, 0, -RX), C.steel, o.hot)); mt(g, 0.7, 0.3, () => g.add(new THREE.CylinderGeometry(rr * 0.42, rr * 0.42, 0.04, 20), mat4(hw * 0.12, 0, 0, 0, 0, -RX), C.dark));
    return g.build(false);
  }

  /* Jant kolları. 1 on ince kol, 2 tabak, 3 kıvrık kanat, 4 örgü, 5 çelik arazi jantı. Çokgenler dıştan küçük açıya doğru döner */
  function spokes(g, k, rr, hw, w, rim, m, glow) {
    const at = (r, a) => [Math.cos(a) * rr * r, Math.sin(a) * rr * r], y0 = hw * 0.5, y1 = hw * 0.74, G = glow || 0, bar = (r0, a0, w0, r1, a1, w1, b, t, c, q) => g.prism([at(r0, a0 + w0), at(r1, a1 + w1), at(r1, a1 - w1), at(r0, a0 - w0)], b, t, c, m, q || 0);
    if (k === 1) for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; bar(0.14, a, 0.2, 0.98, a, 0.05, y0, y1, rim, G); }
    else if (k === 2) {
      lathe(g, [[rr * 0.985, hw * 0.6], [rr * 0.9, hw * 0.7], [rr * 0.5, hw * 0.78], [rr * 0.2, hw * 0.74]], 40, m, () => [rim, 0.3, 0.85, G]);
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.prism([at(0.66, a + 0.05), at(0.9, a + 0.16), at(0.9, a + 0.02), at(0.66, a - 0.06)], hw * 0.7, hw * 0.785, C.black, m); }
    } else if (k === 3) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; g.prism([at(0.14, a + 0.36), at(0.55, a + 0.52), at(0.55, a + 0.26), at(0.14, a - 0.12)], y0, y1, rim, m, G); g.prism([at(0.55, a + 0.52), at(0.98, a + 0.98), at(0.98, a + 0.74), at(0.55, a + 0.26)], y0, y1, rim, m, G); }
    else if (k === 4) for (let i = 0; i < 10; i++) for (const q of [-1, 1]) { const a = i / 10 * TAU; bar(0.18, a, 0.1, 0.98, a + q * 0.31, 0.026, q > 0 ? y0 : y0 + 0.004, q > 0 ? y1 - 0.004 : y1, rim, G); }
    else {
      lathe(g, [[rr * 0.985, hw * 0.3], [rr * 0.8, hw * 0.34], [rr * 0.62, hw * 0.62], [rr * 0.3, hw * 0.66], [rr * 0.2, hw * 0.6]], 40, m, () => [rim, 0.45, 0.6, G]);
      for (let i = 0; i < 8; i++) { const p = at(0.7, i / 8 * TAU); g.add(new THREE.CylinderGeometry(rr * 0.085, rr * 0.085, w * 0.02, 14), m.clone().multiply(mat4(p[0], hw * 0.52, p[1])), C.black); }
      lathe(g, [[rr * 1.04, hw * 0.8], [rr * 1.0, hw * 0.96], [rr * 0.93, hw * 0.96], [rr * 0.9, hw * 0.8]].reverse(), 40, m, () => [C.gun, 0.4, 0.8]);
      for (let i = 0; i < 18; i++) { const p = at(0.965, i / 18 * TAU); g.add(new THREE.CylinderGeometry(rr * 0.022, rr * 0.022, w * 0.035, 6), m.clone().multiply(mat4(p[0], hw * 0.97, p[1])), C.chrome); }
    }
  }

  /* ---------------- otomobil gövdesi ---------------- */
  const SPEC = {
    /* oyuncunun aracı: alçak, geniş, ortadan motorlu */
    hero: { r: 0.35, fa: -1.36, ra: 1.36, low: 0.17, arch: 0.415, z0: -2.26, z1: 2.2, bulge: 0.2, tailB: 0.2,
      belt: [[-2.5, 0.5], [-2.26, 0.55], [-1.9, 0.655], [-1.36, 0.79], [-0.85, 0.8], [0.2, 0.84], [0.9, 0.93], [1.36, 0.985], [1.9, 0.97], [2.3, 0.955]], width: [[-2.5, 0.72], [-2.26, 0.8], [-1.9, 0.94], [-1.36, 0.99], [-0.6, 0.935], [0.1, 0.92], [0.8, 0.965], [1.36, 1.0], [1.9, 0.96], [2.3, 0.87]],
      crown: [[-2.5, 0.0], [-2.2, 0.02], [-1.4, 0.03], [-0.8, 0.1], [1.4, 0.05], [2.3, 0.01]], can: { z0: -1.02, z1: 1.72, h: [[-1.02, 0.0], [-0.5, 0.25], [-0.05, 0.395], [0.35, 0.415], [0.8, 0.355], [1.3, 0.19], [1.72, 0.0]], w: [[-1.02, 0.66], [-0.4, 0.765], [0.4, 0.77], [1.1, 0.66], [1.72, 0.42]], p: 0.72 } },
    sedan: { r: 0.33, fa: -1.4, ra: 1.38, low: 0.2, arch: 0.385, z0: -2.28, z1: 2.32, bulge: 0.12, tailB: 0.05,
      belt: [[-2.4, 0.66], [-2.28, 0.7], [-1.9, 0.79], [-1.0, 0.9], [0.4, 0.94], [1.5, 0.98], [2.32, 0.95]], width: [[-2.4, 0.74], [-2.28, 0.8], [-1.9, 0.88], [-1.3, 0.91], [0.4, 0.92], [1.4, 0.915], [1.95, 0.88], [2.32, 0.8]],
      crown: [[-2.4, 0.01], [-2.0, 0.05], [-1.0, 0.07], [1.6, 0.05], [2.32, 0.02]], can: { z0: -1.08, z1: 1.78, h: [[-1.08, 0.0], [-0.7, 0.24], [-0.25, 0.46], [0.3, 0.51], [0.9, 0.47], [1.4, 0.26], [1.78, 0.0]], w: [[-1.08, 0.72], [-0.3, 0.8], [0.9, 0.79], [1.78, 0.7]], p: 0.46 } },
    hatch: { r: 0.32, fa: -1.24, ra: 1.24, low: 0.2, arch: 0.37, z0: -1.98, z1: 1.86, bulge: 0.12, tailB: 0.06,
      belt: [[-2.1, 0.68], [-1.98, 0.72], [-1.6, 0.83], [-0.9, 0.93], [0.6, 0.98], [1.86, 0.98]], width: [[-2.1, 0.72], [-1.98, 0.78], [-1.5, 0.87], [0.0, 0.89], [1.3, 0.885], [1.86, 0.8]],
      crown: [[-2.1, 0.01], [-1.5, 0.05], [-0.9, 0.06], [1.86, 0.02]], can: { z0: -1.0, z1: 1.86, h: [[-1.0, 0.0], [-0.62, 0.28], [-0.2, 0.5], [0.4, 0.55], [1.2, 0.51], [1.62, 0.32], [1.86, 0.0]], w: [[-1.0, 0.7], [-0.2, 0.78], [1.2, 0.76], [1.86, 0.7]], p: 0.44 } },
    suv: { r: 0.38, fa: -1.42, ra: 1.42, low: 0.32, arch: 0.45, z0: -2.26, z1: 2.3, bulge: 0.09, tailB: 0.05,
      belt: [[-2.4, 0.92], [-2.26, 0.96], [-1.8, 1.05], [-1.0, 1.12], [0.6, 1.16], [2.3, 1.18]], width: [[-2.4, 0.82], [-2.26, 0.88], [-1.8, 0.95], [0, 0.97], [1.8, 0.955], [2.3, 0.88]],
      crown: [[-2.4, 0.01], [-1.7, 0.05], [-1.0, 0.06], [2.3, 0.02]], can: { z0: -1.02, z1: 2.24, h: [[-1.02, 0.0], [-0.7, 0.28], [-0.32, 0.52], [0.3, 0.58], [1.6, 0.55], [1.95, 0.38], [2.24, 0.0]], w: [[-1.02, 0.78], [-0.3, 0.85], [1.6, 0.83], [2.24, 0.78]], p: 0.4 } },
    /* Sürü'nün takipçisi: geniş kalçalı, alçak, yüksek belli */
    takip: { r: 0.37, fa: -1.45, ra: 1.42, low: 0.24, arch: 0.43, z0: -2.3, z1: 2.3, bulge: 0.1, tailB: 0.04,
      belt: [[-2.4, 0.72], [-2.3, 0.75], [-1.9, 0.84], [-1.0, 0.95], [0.4, 0.98], [1.5, 1.04], [2.3, 1.02]], width: [[-2.4, 0.84], [-2.3, 0.88], [-1.9, 0.97], [-1.4, 1.0], [0.0, 0.95], [1.4, 1.01], [2.0, 0.97], [2.3, 0.9]],
      crown: [[-2.4, 0.0], [-1.8, 0.05], [-1.0, 0.08], [1.6, 0.04], [2.3, 0.01]], can: { z0: -0.92, z1: 1.9, h: [[-0.92, 0.0], [-0.5, 0.24], [-0.05, 0.4], [0.5, 0.43], [1.2, 0.36], [1.9, 0.0]], w: [[-0.92, 0.7], [-0.1, 0.8], [1.0, 0.76], [1.9, 0.6]], p: 0.42 } },
    van: { r: 0.36, fa: -1.6, ra: 1.65, low: 0.3, arch: 0.42, z0: -2.55, z1: 2.75, bulge: 0.08, tailB: 0.03,
      belt: [[-2.7, 0.95], [-2.55, 1.0], [-2.1, 1.12], [-1.6, 1.24], [0.6, 1.26], [2.75, 1.26]], width: [[-2.7, 0.86], [-2.55, 0.9], [-2.0, 0.97], [0, 0.99], [2.4, 0.985], [2.75, 0.95]],
      crown: [[-2.7, 0.01], [-2.0, 0.05], [2.75, 0.02]], can: { z0: -2.02, z1: 2.74, h: [[-2.02, 0.0], [-1.7, 0.42], [-1.3, 0.92], [-0.7, 1.02], [2.3, 1.02], [2.66, 0.96], [2.74, 0.0]], w: [[-2.02, 0.84], [-1.2, 0.93], [2.5, 0.93], [2.74, 0.92]], p: 0.28 }, cargo: true }
  };
  /* Gövde geometrisi. hi: oyuncu aracı ayrıntısı. part: 'body' dış gövde, 'glass' camlar (yalnız hi), 'in' kabin içi yüzeyler */
  function car(name, hi, bare) {
    const S = SPEC[name], own = hi && !!S.nose, hero = hi && !own, g = new GeoBuilder(true), glass = hi ? new GeoBuilder(true) : g, inn = hi ? new GeoBuilder(true) : null;
    const belt = curve(S.belt), width = curve(S.width), crown = curve(S.crown), ch = curve(S.can.h), cw = curve(S.can.w), K = S.can, PT = [W1, hi ? 0.32 : 0.34, 0.32], DK = [C.plastic, 0.55, 0.1], GL = [C.glass, 0.05, 0.2];
    const arch = (z) => { let y = S.low + 0.0; for (const a of [S.fa, S.ra]) { const d = z - a; if (Math.abs(d) < S.arch) y = Math.max(y, S.r + Math.sqrt(S.arch * S.arch - d * d)); } return y; };
    const zs = []; { const add = (a, b, n) => { for (let i = 0; i < n; i++) zs.push(a + (b - a) * i / n); }, n = hi ? 22 : 11, arc = (a) => { for (let i = 0; i <= n; i++) zs.push(a - Math.cos(i / n * Math.PI) * S.arch * 0.9999); }; add(S.z0, S.fa - S.arch, hi ? 7 : 3); zs.push(S.fa - S.arch - 0.004); arc(S.fa); add(S.fa + S.arch + 0.004, S.ra - S.arch, hi ? 14 : 4); zs.push(S.ra - S.arch - 0.004); arc(S.ra); add(S.ra + S.arch + 0.004, S.z1, hi ? 6 : 3); zs.push(S.z1); }
    const sx = (y, z) => { const b = belt(z), s = clamp((y - S.low) / (b - S.low), 0, 1); return width(z) * (0.945 + 0.055 * Math.sin(Math.min(1, s / 0.62) * RX) - 0.075 * Math.pow(s, 5) - (hero ? 0.022 * Math.exp(-Math.pow((s - 0.42) / 0.12, 2)) * smoothstep(-1.1, -0.2, z) * smoothstep(1.0, 0.2, z) : 0.03 * smoothstep(0.7, 0.62, s) * smoothstep(0.34, 0.6, s) * smoothstep(S.fa - 0.2, S.fa + S.arch + 0.25, z) * smoothstep(S.ra + 0.3, S.ra - S.arch, z))); };
    const vs = hi ? seq(0, 1, 12) : [0, 0.09, 0.24, 0.36, 0.44, 0.52, 0.72, 1], vf = (v, z) => { const lo = arch(z); return lo + (belt(z) - lo) * (1 - Math.pow(1 - v, 1.25)); };
    for (const s of [1, -1]) {
      const sn = (p) => { const b = belt(p[2]) - 1e-4, y0 = clamp(p[1] - 0.006, S.low, b - 0.012), y1 = y0 + 0.012, zz = p[2], ny = -(sx(y1, zz) - sx(y0, zz)) / 0.012, k = (z) => { const sb = (Math.min(p[1], b) - S.low) / (b - S.low); return sx(S.low + sb * (belt(z) - S.low), z); }, za = clamp(zz - 0.02, S.z0, S.z1), zb = clamp(zz + 0.02, S.z0, S.z1), nz = -(k(zb) - k(za)) / (zb - za), l = Math.hypot(1, ny, nz); return [s / l, ny / l, nz / l]; };
      surf(g, zs, vs, (z, v) => { const y = vf(v, z); return [s * sx(y, z), y, z]; }, (z, v) => {
        if (hero && z > 0.5 && z < 0.92 && v > 0.42 && v < 0.8) return [C.black, 0.9, 0];                 // yan hava girişi
        if (own && S.side) { const k = S.side(z, v); if (k) return k; }
        if (v < 0.09 && !hi) return DK; return PT; }, s > 0, sn);
      /* davlumbaz içi */
      for (const a of [S.fa, S.ra]) surf(g, seq(0.02, 0.98, hi ? 18 : 8), [0, 1], (u, v) => { const q = u * Math.PI, z = a - Math.cos(q) * S.arch, y = S.r + Math.sin(q) * S.arch; return [s * (sx(Math.min(y, belt(z)), z) - v * 0.52), y, z]; }, () => [C.black, 1, 0], s < 0);
      for (const a of [S.fa, S.ra]) for (const d of [-1, 1]) surf(g, [0, 1], [0, 1], (u, v) => [s * (sx(S.low, a + d * S.arch) - u * 0.52), lerp(S.low, S.r + 0.045, v), a + d * S.arch], () => [C.black, 1, 0], (s > 0) !== (d > 0));
      for (const a of [S.fa, S.ra]) surf(g, seq(0, 1, hi ? 14 : 6), [0, 1], (u, v) => { const q = u * Math.PI; return [s * (sx(S.r, a) - 0.5), S.r + Math.sin(q) * S.arch * v - (1 - v) * 0.12, a - Math.cos(q) * S.arch * v]; }, () => [C.black, 1, 0], s > 0);
      /* marşpiyel */
      mt(g, 0.5, 0.1, () => bx(g, s * (width(0) * 0.86), S.low - 0.05, S.fa + S.arch, s * (width(0) * 0.965), S.low + 0.03, S.ra - S.arch, C.plastic, 0, true));
    }
    mt(g, 1, 0, () => bx(g, -0.46, S.low + 0.02, S.fa - S.arch, 0.46, S.low + 0.36, S.ra + S.arch, C.black, 0, true));
    const HB = S.bulge, zf = (x) => S.z0 - HB * (1 - x * x), zr = (x) => S.z1 + S.tailB * (1 - (hi ? Math.pow(Math.abs(x), 3.4) : x * x));
    const deck = (a, b, n, fr, bk) => surf(g, seq(0, 1, n), seq(-1, 1, hi ? 18 : 8), (u, k) => { const z0 = fr ? zf(k) : a, z1 = bk ? zr(k) : b, z = lerp(z0, z1, u), zz = clamp(z, S.z0 - 0.2, S.z1), w = sx(belt(zz), clamp(zz, S.z0, S.z1)); let y = belt(zz) + crown(zz) * (1 - Math.pow(Math.abs(k), 2.6)); if (hero && fr) y -= 0.035 * Math.exp(-Math.pow((Math.abs(k) - 0.42) / 0.16, 2)) * smoothstep(-2.3, -1.6, z); return [k * w, y, z]; }, (u, k) => {
      if (own && fr && S.hood) { const q = S.hood(u, Math.abs(k)); if (q) return q; } if (hero && fr && Math.abs(k) > 0.24 && Math.abs(k) < 0.52 && u > 0.5 && u < 0.76) return [C.black, 0.85, 0]; return PT; }, false);
    deck(0, K.z0 + 0.05, hi ? 16 : 5, true, false); deck(K.z1 - 0.06, 0, hi ? 8 : 3, false, true);
    /* kapı üstü şerit: kemer çizgisi ile cam arası */
    for (const s of [1, -1]) surf(g, seq(K.z0 + 0.04, K.z1 - 0.05, hi ? 24 : 6), [0, 1], (z, v) => { const y = belt(z), x0 = sx(y, z), x1 = cw(z) * 0.985; return [s * lerp(x0, x1, v), y + v * 0.02 + (v ? crown(z) * (1 - Math.pow(x1 / x0, 2.6)) : 0), z]; }, () => PT, s > 0);
    /* burun ve kuyruk */
    const yl = S.low, noseCls = (u, v) => { const a = Math.abs(u); if (own) return S.nose(a, v) || PT; if (hi) {
      if (v > 0.58 && v < 0.86 && a > 0.5 && a < 0.95) return v > 0.78 || (a > 0.88 && v > 0.62) ? [C.head, 0.1, 0, 16] : (v < 0.62 ? [C.black, 0.12, 0.3] : [[0.02, 0.024, 0.03], 0.06, 0.5]); if (v > 0.1 && v < 0.5 && (a < 0.34 || (a > 0.5 && a < 0.9))) return [C.black, 0.85, 0]; if (v < 0.1) return [C.carbon, 0.4, 0.2]; return PT; }
      if (v > 0.6 && v < 0.88 && a > 0.62 && a < 0.97) return v > 0.83 || a > 0.93 ? [C.head, 0.1, 0, 16] : a > 0.7 && a < 0.79 && v < 0.79 && v > 0.65 ? [[0.5, 0.53, 0.56], 0.06, 0.6, 17] : [[0.03, 0.034, 0.04], 0.05, 0.4]; if (v > 0.42 && v < 0.83 && a < 0.62) return v > 0.44 && v < 0.58 && a < 0.17 ? [C.white, 0.5, 0] : [C.black, 0.5, 0.2]; if (v < 0.12) return DK; if (v < 0.34) return a < 0.62 ? [C.black, 0.85, 0] : a > 0.79 && a < 0.91 && v > 0.17 && v < 0.29 ? [[0.32, 0.34, 0.36], 0.1, 0.5, 12] : PT; return PT; };
    const nv = own ? S.nv : hi ? [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.58, 0.66, 0.72, 0.78, 0.86, 0.94, 1] : [0, 0.12, 0.17, 0.29, 0.34, 0.42, 0.44, 0.58, 0.61, 0.66, 0.78, 0.83, 0.88, 1], nu = hi ? seq(-1, 1, 40) : [-1, -0.97, -0.93, -0.91, -0.79, -0.7, -0.62, -0.4, -0.17, 0.17, 0.4, 0.62, 0.7, 0.79, 0.91, 0.93, 0.97, 1];
    surf(g, nu, nv, (u, v) => { const y = lerp(yl, belt(S.z0 - HB * (1 - u * u)) + crown(S.z0 - HB) * (1 - Math.pow(Math.abs(u), 2.6)), v), w = sx(Math.min(y, belt(S.z0)), S.z0), z = zf(u) - (0.05 * Math.sin(v * Math.PI) + (hero && v < 0.12 ? 0.09 : 0)) * (1 - Math.pow(Math.abs(u), 5)); return [u * w, y, z]; }, noseCls, true);
    const tailCls = (u, v) => { const a = Math.abs(u); if (own) return S.tail(a, v) || PT; if (hi) {
      if (v < 0.185) return a < 0.65 ? null : [C.carbon, 0.45, 0.2]; if (v > 0.677 && v < 0.829 && a < 0.96) return v > 0.739 && v < 0.777 ? [C.tail, 0.2, 0, 26] : [[0.2, 0.006, 0.005], 0.08, 0.1, 22]; if (v > 0.62 && v < 0.886) return [C.black, 0.25, 0.3];
      if (v < 0.487 && (a < 0.7 || (a > 0.75 && a < 0.9 && v > 0.24 && v < 0.45))) return [C.black, 0.9, 0]; return PT; }
      const bar = name === 'suv' || name === 'takip'; if (v > 0.58 && v < 0.86 && a > 0.52 && a < 0.98) { if (v < 0.61 || v > 0.835 || a < 0.545) return [C.black, 0.15, 0.2]; if (v < 0.665) return a < 0.7 ? [[0.55, 0.56, 0.58], 0.15, 0.1, 33] : [[0.62, 0.2, 0.02], 0.15, 0, 44]; return v < 0.72 || v > 0.79 || a > 0.95 ? [C.tail, 0.18, 0, 24] : [[0.24, 0.008, 0.006], 0.07, 0.1, 22]; } if (bar && a <= 0.52 && v > 0.72 && v < 0.79) return [C.tail, 0.18, 0, 22]; if (bar && a <= 0.52 && v > 0.665 && v < 0.835) return [C.black, 0.15, 0.2]; if (v > 0.4 && v < 0.58 && a < 0.31) return v > 0.42 && v < 0.56 && a < 0.28 ? [C.white, 0.5, 0] : [C.black, 0.5, 0]; if (v < 0.16) return DK; if (v < 0.22 && v > 0.16 && a > 0.7 && a < 0.86) return [[0.4, 0.012, 0.01], 0.2, 0]; return PT; };
    surf(g, hi ? seq(-1, 1, 40) : [-1, -0.98, -0.95, -0.86, -0.7, -0.545, -0.52, -0.31, -0.28, 0.28, 0.31, 0.52, 0.545, 0.7, 0.86, 0.95, 0.98, 1], own ? S.tv : hi ? [0, 0.185, 0.24, 0.45, 0.487, 0.62, 0.677, 0.739, 0.777, 0.829, 0.886, 1] : [0, 0.16, 0.22, 0.4, 0.42, 0.56, 0.58, 0.61, 0.665, 0.72, 0.79, 0.835, 0.86, 1], (u, v) => { const y = lerp(yl, belt(S.z1) + crown(S.z1) * (1 - Math.pow(Math.abs(u), 2.6)), v), w = sx(Math.min(y, belt(S.z1)), S.z1); return [u * w, y, zr(u) + 0.03 * Math.sin(v * Math.PI) * (1 - Math.pow(Math.abs(u), 5))]; }, tailCls, false);
    const fw = (z) => Math.min(0.86, sx(yl, z) - 0.012), floor = (x, zz) => mt(g, 0.95, 0, () => { for (let i = 0; i < zz.length - 1; i++) { const a = zz[i], b = zz[i + 1], wa = fw(a), wb = fw(b), q = (l0, r0, l1, r1) => g.quad(l1, yl, b, r1, yl, b, r0, yl, a, l0, yl, a, 0, -1, 0, 0, 0, 0, 0, 0.01, 0.01, 0.01, 0); if (x) { q(-wa, -x, -wb, -x); q(x, wa, x, wb); } else q(-wa, wa, -wb, wb); } });
    if (hero) { floor(0, [S.z0, S.z0 + 0.18, S.z0 + 0.4, 1.7]); floor(0.555, [1.7, 1.98, S.z1]); } else floor(0, [S.z0, S.z0 + 0.4, S.z1 - 0.4, S.z1]);
    /* üst kabin: camlar, direkler, tavan */
    const cf = (q) => (z, th) => { const w = cw(z) * q, h = ch(z) * (q < 1 ? q : 1), c = Math.cos(th), s = Math.sin(th), pw = K.p; return [w * Math.sign(c) * Math.pow(Math.abs(c), pw * (0.55 + 0.45 * (1 - ch(z) / 0.55))), belt(z) + 0.015 + h * Math.pow(Math.max(0, s), pw), z]; };
    const zA = K.z0, zT = K.z1;
    /* oyuncu aracı: ızgara çizgileri cam direklerini izler, kenarlar pürüzsüz çıkar */
    if (own) {
      /* ön cam | A direği | cam | B direği | arka yan cam | C direği | arka cam. win: [A dip, A tepe, B, C dip, C tepe], tE: yan camın üst sınırı */
      const [a0, a1, b0, c0, c1] = S.win, tE = S.tE, t0 = S.sill || 0.05, half = seq(t0, tE, 7).concat(seq(tE, RX, 6).slice(1, -1)); half.unshift(0); const ht = half.concat([RX], half.slice().reverse().map(x => Math.PI - x)), ease = (e) => Math.pow(e / RX, 0.8), pA = (e) => lerp(a0, a1, ease(e)), pC = (e) => lerp(c0, c1, ease(e));
      const seg = [[10, () => zA, (e) => pA(e) - 0.035], [2, (e) => pA(e) - 0.035, (e) => pA(e) + 0.035], [8, (e) => pA(e) + 0.035, () => b0 - 0.045], [2, () => b0 - 0.045, () => b0 + 0.045], [5, () => b0 + 0.045, (e) => pC(e) - 0.06], [3, (e) => pC(e) - 0.06, (e) => pC(e) + 0.06], [9, (e) => pC(e) + 0.06, () => zT]]; let n = 0; for (const s of seg) { s.o = n; n += s[0]; }
      const at = (u) => { for (const s of seg) if (u <= s.o + s[0] + 1e-6) return s; return seg[6]; }, F = (q) => { const f = cf(q); return (u, th) => { const e = Math.min(th, Math.PI - th), s = at(u); return f(lerp(s[1](e), s[2](e), clamp((u - s.o) / s[0], 0, 1)), th); }; };
      const kind = (u, th) => { const e = Math.min(th, Math.PI - th), i = seg.indexOf(at(u)); if (e < t0) return 1; if (i === 0) return 0; if (i === 1) return 1; if (i === 6) return u - seg[6].o > 8 ? 3 : e < 0.24 || u - seg[6].o < 1 ? 1 : 0; if (e > tE) return S.roof ? 2 : 1; return i === 3 ? 3 : i === 5 ? 1 : 0; };
      const us = seq(0, n, n), IN = lin('#4b4f54'); surf(g, us, ht, F(1), (u, t) => { const k = kind(u, t); return k === 0 ? null : k === 2 ? [C.carbon, 0.22, 0.3] : k === 3 ? [C.black, 0.3, 0.2] : PT; }, true);
      surf(glass, us, ht, F(0.998), (u, t) => (kind(u, t) === 0 ? GL : null), true); surf(inn, us, ht, F(0.972), (u, t) => (kind(u, t) === 0 ? null : [IN, 0.95, 0]), false);
      seams(g, S, belt, width, crown, sx, true); S.detail({ g, S, belt, width, crown, sx, zf, zr, ch, cw, top: (z) => belt(z) + 0.015 + ch(z) }); return { body: g, glass, inn, S };
    }
    if (hi) {
      const half = [0, 0.05, 0.14, 0.27, 0.41, 0.55, 0.7, 0.86, 1.02, 1.1, 1.2, 1.32, 1.45], ht = half.concat([RX], half.slice().reverse().map(x => Math.PI - x)), seg = [[10, (e) => zA, (e) => pa(e) - 0.03], [2, (e) => pa(e) - 0.03, (e) => pa(e) + 0.03], [10, (e) => pa(e) + 0.03, (e) => 0.62 + e * 0.12], [4, (e) => 0.62 + e * 0.12, () => 1.0], [9, () => 1.0, () => zT]], us = [];
      const pa = (e) => lerp(zA + 0.34, zA + 1.02, Math.pow(e / RX, 0.8)); let c0 = 0; for (const s of seg) { s.o = c0; c0 += s[0]; } for (let i = 0; i <= c0; i++) us.push(i);
      const sg = (u) => { for (const s of seg) if (u <= s.o + s[0] + 1e-6) return s; return seg[4]; }, zAt = (u, th) => { const e = Math.min(th, Math.PI - th), s = sg(u); return lerp(s[1](e), s[2](e), clamp((u - s.o) / s[0], 0, 1)); };
      const kind = (u, th) => { const e = Math.min(th, Math.PI - th), i = seg.indexOf(sg(u)); if (e < 0.05) return 1; if (i === 0) return 0; if (i === 1) return e > 1.02 ? 2 : 1; if (i === 2) return e > 1.02 ? 2 : 0; if (i === 3) return 1; return e > 0.55 ? 2 : 1; };
      const F = (q) => { const f = cf(q); return (u, th) => f(zAt(u, th), th); };
      surf(g, us, ht, F(1), (u, t) => { const k = kind(u, t); return k === 0 ? null : k === 2 ? [C.carbon, 0.22, 0.3] : PT; }, true);
      surf(glass, us, ht, F(0.998), (u, t) => (kind(u, t) === 0 ? GL : null), true); surf(inn, us, ht, F(0.972), (u, t) => (kind(u, t) === 0 ? null : [lin('#4b4f54'), 0.95, 0]), false);
      seams(g, S, belt, width, crown, sx, true); heroDetail(g, S, belt, width, sx, zr, bare); return { body: g, glass, inn, S };
    }
    /* trafik: ön cam | A direği | cam | B direği | cam | C direği | arka cam; sınırlar direklerin eğimini izler. solid: arkası sac (minibüs, yarış arabası) */
    const zq = Math.max(K.z0 + 0.24, S.fa + S.arch + 0.06), zd = Math.min(K.z1 - 0.34, S.ra - S.arch * 0.5), solid = S.cargo ? zA + 1.75 : name === 'hero' ? 0.62 : 0, tE = S.cargo ? 0.62 : 0.5, pA = (e) => zA + 0.1 + 1.034 * Math.min(e, tE), pB = solid ? solid + 0.045 : lerp(zq, zd, 0.54) + 0.03, pC = (e) => zT - (name === 'suv' ? 0.46 : name === 'hero' ? 0.5 : 0.72) + Math.min(e, tE) * 0.1;
    const sl = [[4, () => zA, (e) => pA(e) - 0.045], [1, (e) => pA(e) - 0.045, (e) => pA(e) + 0.045], [3, (e) => pA(e) + 0.045, () => pB - 0.045], [1, () => pB - 0.045, () => pB + 0.045], [3, () => pB + 0.045, (e) => pC(e) - 0.07], [1, (e) => pC(e) - 0.07, (e) => pC(e) + 0.07], [5, (e) => pC(e) + 0.07, () => zT]]; let nc = 0; for (const s of sl) { s.o = nc; nc += s[0]; }
    const sat = (u) => { for (const s of sl) if (u <= s.o + s[0] + 1e-6) return s; return sl[6]; }, e1 = Math.pow(0.045 / Math.max(...K.h.map(q => q[1])), 1 / K.p), hf = [0, e1, 0.08, 0.25, 0.5, 0.62, 0.9, 1.2], ct = hf.concat([RX], hf.slice().reverse().map(x => Math.PI - x)), cb = cf(1);
    surf(g, seq(0, nc, nc), ct, (u, th) => { const e = Math.min(th, Math.PI - th), s = sat(u); return cb(lerp(s[1](e), s[2](e), clamp((u - s.o) / s[0], 0, 1)), th); }, (u, th) => {
      const e = Math.min(th, Math.PI - th), i = sl.indexOf(sat(u)); const S1 = e < e1; if (i === 0) return S1 ? [C.black, 0.4, 0.1] : GL; if (i === 1) return PT; if (solid && i >= 3) return name === 'hero' && i > 4 && e > 0.55 ? GL : PT; if (e > tE && i < 6 || i === 3 || i === 5) return PT; if (i === 6) { const k = Math.floor(u - sl[6].o); if (e < 0.25 || k === 0) return PT; if (k === 4) return [C.black, 0.4, 0.1]; return GL; } return S1 ? [C.black, 0.4, 0.1] : GL; }, true);
    seams(g, S, belt, width, crown, sx);
    /* aynalar: yuvarlatılmış gövde, koyu ayak, camı arkada */
    { const z = K.z0 + 0.55, w0 = width(z), y = belt(z) + 0.115; for (const s of [-1, 1]) {
      mt(g, 0.34, 0.3, () => ball(g, s * (w0 + 0.055), y, z - 0.02, 0.1, W1, 0, 1.12, 0.74, 0.78, 9, 6)); mt(g, 0.5, 0.1, () => beam(g, s * (w0 * 0.92), y - 0.075, z + 0.02, s * (w0 + 0.03), y - 0.05, z, 0.035, C.plastic));
      mt(g, 0.04, 0.9, () => bx(g, s * (w0 + 0.055) - 0.082, y - 0.048, z + 0.045, s * (w0 + 0.055) + 0.082, y + 0.048, z + 0.066, C.chrome, 0, true)); } }
    /* ızgara çıtaları ve amblem yeri, üçüncü fren lambası, arka silecek, anten */
    { const f = (x, v) => { const yb = lerp(yl, belt(S.z0 - HB) + crown(S.z0 - HB), v), q = x / 0.8; return [x, yb, zf(q) - 0.05 * Math.sin(v * Math.PI) * (1 - Math.pow(Math.abs(q), 5)) - 0.006]; };
      mt(g, 0.22, 0.85, () => { for (const v of name === 'suv' || name === 'van' ? [0.65, 0.72, 0.79] : name === 'takip' ? [0.8] : [0.62, 0.68, 0.74, 0.8]) for (let i = -2; i < 2; i++) { const a = f(i * 0.235, v), b = f((i + 1) * 0.235, v); beam(g, a[0], a[1], a[2], b[0], b[1], b[2], 0.014, name === 'takip' ? C.gun : C.steel); } });
      const e = Math.min(tE, 0.6), zr6 = pC(e) + 0.07, yt = belt(zr6) + 0.015 + ch(zr6); if (!solid) { mt(g, 0.3, 0.3, () => { if (name === 'hatch' || name === 'suv') g.prism([[-0.56, zr6 - 0.08], [0.56, zr6 - 0.08], [0.5, zr6 + 0.17], [-0.5, zr6 + 0.17]], yt - 0.022, yt + 0.012, W1); }); mt(g, 0.2, 0, () => bx(g, -0.13, yt - (name === 'sedan' ? 0.05 : 0.012), zr6 + (name === 'sedan' ? 0.12 : 0.17), 0.13, yt - (name === 'sedan' ? 0.03 : -0.004), zr6 + (name === 'sedan' ? 0.15 : 0.178), C.tail, 23, true)); }
      if (name === 'hatch' || name === 'suv') mt(g, 0.6, 0.1, () => { const za = zT - 0.09, ya = belt(za) + 0.02 + ch(za); beam(g, 0.02, ya + 0.01, za + 0.012, -0.42, ya + 0.1, za - 0.03, 0.016, C.black); });
      mt(g, 0.5, 0.3, () => { const za = zr6 - 0.28, ya = belt(za) + ch(za) + 0.02; g.prism([[-0.022, za - 0.07], [0.022, za - 0.07], [0.012, za + 0.07], [-0.012, za + 0.07]], ya, ya + 0.045, C.black); }); }
    return g;
  }

  /* Trafik araçlarının kapı aralıkları, kolları, kaput ve bagaj çizgileri, silecekleri, tamponları */
  function seams(g, S, belt, width, crown, sx, hi) {
    const K = S.can, L = [0.012, 0.012, 0.014], hw = 0.0055, line = (P, W, n) => { for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], o = 0.004, q = [[a[0] - W[0], a[1] - W[1], a[2] - W[2]], [b[0] - W[0], b[1] - W[1], b[2] - W[2]], [b[0] + W[0], b[1] + W[1], b[2] + W[2]], [a[0] + W[0], a[1] + W[1], a[2] + W[2]]].map(p => [p[0] + n[0] * o, p[1] + n[1] * o, p[2] + n[2] * o]), ux = q[1][0] - q[0][0], uy = q[1][1] - q[0][1], uz = q[1][2] - q[0][2], vx = q[3][0] - q[0][0], vy = q[3][1] - q[0][1], vz = q[3][2] - q[0][2], f = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2]; if (f < 0) q.reverse(); g.quad(...q[0], ...q[1], ...q[2], ...q[3], n[0], n[1], n[2], 0.9, 0, 0.9, 0, L[0], L[1], L[2], 0); } };
    const y0 = S.low + (hi ? 0.13 : 0.09), zf = Math.max(K.z0 + 0.24, S.fa + S.arch + 0.06), one = S.cargo || hi, zr = one ? 0.42 : Math.min(K.z1 - 0.34, S.ra - S.arch * 0.5), zm = one ? null : lerp(zf, zr, 0.54), lat = (z, yb) => seq(yb, belt(z) - 0.004, hi ? 18 : 5).map(y => [sx(y, z), y, z]);
    for (const s of [-1, 1]) {
      const m = (p) => [p[0] * s, p[1], p[2]], n = [s, 0, 0]; for (const z of [zf, zm, zr]) if (z !== null) line(lat(z, z === zr && !one ? S.r + S.arch * 0.9 : y0).map(m), [0, 0, hw], n); line(seq(zf, Math.min(zr, S.ra - S.arch - 0.02), hi ? 14 : 5).map(z => m([sx(y0, z), y0, z])), [0, hw, 0], n);
      mt(g, 0.25, 0.7, () => { for (const z of one ? [zr - 0.16] : [zm - 0.17, zr - 0.2]) { const y = belt(z) - 0.13; bx(g, s * sx(y, z) - (s > 0 ? 0.004 : 0.026), y - 0.013, z - 0.09, s * sx(y, z) + (s > 0 ? 0.026 : 0.004), y + 0.013, z + 0.09, C.steel || C.alu, 0, true); } });
      const dk = (z, k) => { const zz = clamp(z, S.z0, S.z1), y = belt(zz) + crown(zz) * (1 - Math.pow(Math.abs(k), 2.6)); return [k * sx(belt(zz), zz), y, z]; }; line(seq(S.z0 + 0.1, K.z0 + 0.03, hi ? 20 : 6).map(z => dk(z, s * 0.86)), [hw, 0, 0], [0, 1, 0]); if (S.z1 - K.z1 > 0.3) line(seq(K.z1 + 0.04, S.z1 - 0.03, 3).map(z => dk(z, s * 0.82)), [hw, 0, 0], [0, 1, 0]);
      line([dk(S.z0 + 0.1, 0), dk(S.z0 + 0.1, s * 0.45), dk(S.z0 + 0.1, s * 0.86)], [0, 0, hw], [0, 1, 0]);
    }
    mt(g, 0.6, 0.1, () => { const z = K.z0 + (hi ? 0.13 : 0.07), y = belt(z) + crown(z) + (hi ? 0 : 0.03), k = hi ? 0.25 : 1, t = hi ? 0.011 : 0.018; beam(g, -0.5, y, z, 0.04, y + 0.05 * k, z + 0.07 * k, t, C.black); beam(g, 0.08, y, z, 0.6, y + 0.04 * k, z + 0.07 * k, t, C.black); });
  }

  function heroDetail(g, S, belt, width, sx, zr, bare) {
    /* ön dudak, difüzör kanatları, egzozlar, aynalar, arka kanat, kapı izi */
    const zE = zr(0), EX = [-0.33, -0.2, 0.2, 0.33];
    mt(g, 0.5, 0, () => {
      g.prism([[-0.84, -2.36], [-0.6, -2.52], [0.6, -2.52], [0.84, -2.36], [0.9, -1.9], [-0.9, -1.9]], S.low - 0.05, S.low - 0.02, C.carbon);
      const lo = S.low; Prim.fin(g, [[lo, 1.7], [lo + 0.148, 2.33], [lo + 0.16, 2.33], [lo + 0.012, 1.7]], 0.56, 0, 0, 0, C.carbon);                       // yukarı kalkan taban
      for (let i = -2; i <= 2; i++) Prim.fin(g, [[lo + 0.01, 1.76], [lo + 0.142, 2.31], [lo + 0.012, 2.335], [lo - 0.004, 1.95]], 0.006, i * 0.186, 0, 0, C.carbon);
      for (const s of [-1, 1]) Prim.fin(g, [[lo, 1.7], [lo + 0.156, 2.325], [lo, 2.33]], 0.008, s * 0.56, 0, 0, C.carbon);
      for (const y of [0.345, 0.385, 0.485, 0.525]) for (let i = -3; i < 3; i++) { const f = (x) => zr(x / 0.86) + 0.03 * Math.sin((y - lo) / 0.79 * Math.PI) + 0.005; beam(g, i * 0.196, y, f(i * 0.196), (i + 1) * 0.196, y, f((i + 1) * 0.196), 0.009, C.gun); }   // arka ızgara
      for (const s of [-1, 1]) for (const [y, zb] of [[0.585, 0.78], [0.655, 0.87], [0.725, 0.87]]) beam(g, s * (sx(y, 0.57) - 0.003), y, 0.57, s * (sx(y, zb) - 0.003), y, zb, 0.014, C.gun);
      for (const s of [-1, 1]) {
        if (!bare) g.prism([[2.0, 0.93], [2.12, 0.93], [2.19, 1.165], [2.1, 1.165]].map(p => [p[1], p[0]]), -0.012, 0.012, C.carbon, mat4(s * 0.56, 0, 0, 0, 0, Math.PI / 2).multiply(mat4(0, 0, 0)));
        const zM = -0.62; beam(g, s * 0.86, belt(zM) + 0.03, zM, s * 1.03, belt(zM) + 0.14, zM - 0.02, 0.028, C.carbon);
      }
      if (!bare) { const W = 0.88, F = (t) => { const a = t * Math.PI * 2, c = Math.cos(a), th = 0.021 * Math.sin(a) * (1.15 - 0.85 * (0.5 - c * 0.5)); return [1.175 + th + 0.045 * Math.pow(0.5 - c * 0.5, 2), 1.99 + (0.5 - c * 0.5) * 0.31]; }; surf(g, seq(-1, 1, 10), seq(0, 1, 16), (k, t) => { const p = F(t); return [k * W, p[0] - 0.02 * k * k, p[1]]; }, () => [C.carbon, 0.22, 0.35], true);
        for (const s of [-1, 1]) Prim.fin(g, [[1.085, 2.0], [1.075, 2.24], [1.13, 2.335], [1.235, 2.335], [1.235, 2.1], [1.18, 1.965]], 0.007, s * W, 0, 0, C.carbon); }
    });
    mt(g, 0.25, 0.5, () => { for (const s of [-1, 1]) { ball(g, s * 1.08, belt(-0.62) + 0.17, -0.716, 0.1, W1, 0, 1.2, 0.74, 0.7, 18, 12); g.prism([[s * 1.08 - 0.098, -0.68], [s * 1.08 + 0.098, -0.68], [s * 1.08 + 0.092, -0.632], [s * 1.08 - 0.092, -0.632]], belt(-0.62) + 0.117, belt(-0.62) + 0.223, W1); } }); mt(g, 0.03, 1, () => { for (const s of [-1, 1]) bx(g, s * 1.08 - 0.084, belt(-0.62) + 0.127, -0.6315, s * 1.08 + 0.084, belt(-0.62) + 0.213, -0.6305, C.chrome); });
    mt(g, 0.18, 1, () => { for (const x of EX) { g.add(new THREE.CylinderGeometry(0.054, 0.05, 0.14, 24, 1, true), mat4(x, 0.435, zE + 0.02, RX, 0, 0), C.chrome); g.add(new THREE.RingGeometry(0.044, 0.054, 24), mat4(x, 0.435, zE + 0.09), C.chrome); } });
    for (const x of EX) lathe(g, [[0.044, 0.07], [0.044, 0]], 20, mat4(x, 0.435, zE + 0.02, RX, 0, 0), () => [C.gun, 0.55, 0.7]);
    mt(g, 0.2, 0, () => bx(g, -0.05, 0.225, 2.27, 0.05, 0.262, 2.318, C.tail, 24, true));
    mt(g, 0.9, 0, () => { for (const x of EX) g.add(new THREE.CircleGeometry(0.044, 20), mat4(x, 0.435, zE + 0.032), C.black); });
  }
  /* Egzoz alevi: boru başına iç içe iki koni ve ağızda parıltı; boyu, rengi ve titremesi gölgelendiricide. set(dt, k, sıcak): k 0 kapalı, 1 nitro; sıcak 1 ise turuncu geri tepme */
  const JETS = new Map(); function jets(pipes, rad, len) {
    const key = pipes.join('|') + '|' + rad + '|' + len; let G = JETS.get(key); if (G) return G; const pos = [], nor = [], aF = [], ix = [], N = 12, M = 8; pipes.forEach(([x, y, z], n) => {
      for (const [r, l, hot] of [[1, 1, 0], [0.5, 0.6, 1]]) { const o = pos.length / 3; for (let i = 0; i <= M; i++) { const t = i / M, w = rad * r * (1 + 2.3 * t) * Math.pow(1 - t, 0.75); for (let j = 0; j <= N; j++) { const a = j / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); pos.push(x + c * w, y + s * w, z); nor.push(c, s, 0.25); aF.push(t, n * 1.7, hot, l); if (i < M && j < N) { const q = o + i * (N + 1) + j; ix.push(q, q + 1, q + N + 1, q + 1, q + N + 2, q + N + 1); } } } }
      for (const [t, k] of [[0.02, 2.6], [0.2, 3.6]]) { const o = pos.length / 3; for (const [c, s] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); nor.push(c, s, rad * k); aF.push(t, n * 1.7, 2, 1); } ix.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aF', new THREE.Float32BufferAttribute(aF, 4)); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, pipes[0][1], pipes[0][2]), 3 + len); JETS.set(key, g); return g;
  }
  function flame(pipes, rad, len) {
    const m = new THREE.ShaderMaterial({ uniforms: { uK: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 }, uLen: { value: len }, uCol: { value: new THREE.Vector4(0, 0, 0, 0) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, fog: false, vertexShader: `
      attribute vec4 aF; uniform float uK, uTime, uLen; varying vec3 vF; varying vec2 vQ; varying float vN;
      void main() {
        float fl = 0.86 + 0.14 * sin(uTime * 83.0 + aF.y * 2.0) * sin(uTime * 47.0 + aF.y), z = aF.x * aF.w * uLen * (0.18 + 0.82 * uK) * fl; vF = aF.xyz; vQ = normal.xy; vN = 1.0;
        if (aF.z > 1.5) { vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, 0.0, z), 1.0); mv.xy += normal.xy * normal.z * (0.55 + 0.45 * uK) * fl; mv.z += 0.06; gl_Position = projectionMatrix * mv; }
        else { vec3 p = position + vec3(sin(uTime * 31.0 + aF.y) * 0.02 * aF.x, 0.05 * aF.x * aF.x, z); vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = abs(dot(normalize(normalMatrix * normal), normalize(mv.xyz))); gl_Position = projectionMatrix * mv; }
      }`, fragmentShader: `
      uniform float uK, uTime, uHot; uniform vec4 uCol; varying vec3 vF; varying vec2 vQ; varying float vN;
      void main() {
        vec3 c; float a;
        if (vF.z > 1.5) { float r = dot(vQ, vQ); a = max(0.0, exp(-r * 3.6) - 0.027) * 0.8; c = mix(mix(vec3(0.55, 1.2, 5.2), uCol.rgb * 4.2, uCol.a), vec3(5.0, 1.7, 0.3), uHot); }
        else { float t = vF.x; a = pow(1.0 - t, 1.3) * (0.4 + 0.6 * vN) * (0.8 + 0.2 * sin(t * 30.0 - uTime * 70.0)); vec3 cool = mix(vec3(0.7, 1.9, 6.5), vec3(1.1, 0.55, 4.6), smoothstep(0.1, 0.8, t)); cool = mix(cool, uCol.rgb * mix(6.0, 3.4, t) + 0.35 * (1.0 - t), uCol.a); vec3 warm = mix(vec3(6.0, 3.0, 0.9), vec3(4.2, 0.9, 0.1), t); c = mix(cool, warm, uHot) * (vF.z > 0.5 ? vec3(2.2, 2.0, 1.5) : vec3(1.0)); }
        gl_FragColor = vec4(c * a * min(1.0, uK * 1.6), 1.0);
      }` });
    const mesh = new THREE.Mesh(jets(pipes, rad, len), m); mesh.renderOrder = 19; mesh.visible = false; let k = 0;
    return { mesh, move(P) { mesh.geometry = jets(P, rad * (P.length < 3 ? 1.25 : 1), len); }, tint(c) { const u = m.uniforms.uCol.value; if (c) { const q = new THREE.Color(c); u.set(q.r, q.g, q.b, 1); } else u.w = 0; }, set(dt, to, hot) { k += (to - k) * (1 - Math.exp(-(to > k ? 26 : 11) * dt)); if (k < 0.02 && !to) k = 0; mesh.visible = k > 0; if (!k) return; const u = m.uniforms; u.uK.value = k; u.uTime.value = Gfx.time; if (to > 0) u.uHot.value = hot; } };
  }
  const PIPES = [-0.33, -0.2, 0.2, 0.33].map(x => [x, 0.435, 2.33]);

  return { C, mt, curve, surf, seq, lathe, material, charm, glassMat, wheel, car, flame, PIPES, SPEC, W1 };
})();
