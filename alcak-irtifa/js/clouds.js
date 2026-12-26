'use strict';
/* İçinden uçulan bulutlar. Şehrin üstünde gerçek hacimler: Ultra ve Yüksek'te ışın yürüterek, diğer kademelerde yumuşak kartlarla çizilir.
   Bulutun içindeki araç düşman nişangâhından çıkar; işlemci tarafı aynı kütleleri kullanır */

const Clouds = (() => {
  const CELL = 900, N = 32, Y0 = 380, Y1 = 760, FAR = 9000, FARS = 4200, V3 = () => new THREE.Vector3();
  const V = []; let tex = null, field = null, cover = -1, built = -1, dx = 0, dz = 0, k = 0, on = false, inside = 0, time = 0, rt = null, mats = null, card = null, cardN = 0, cardT = 0, order = [];
  const _c = new THREE.Color(), L = { sun: new THREE.Color(), top: new THREE.Color(), bot: new THREE.Color(), storm: 0, first: true };

  /* ---------------- kütlelerin yerleşimi ---------------- */
  function seedField(sec) {
    if (built === sec && V.length) return; built = sec; V.length = 0; const R = new RNG(8117 + sec * 977), r1 = (a, b) => a + R.next() * (b - a);
    for (let n = 0; n < N * N; n++) { const r = 120 + 175 * Math.pow(R.next(), 1.25), a = r1(0, TAU), j = r1(0, 95), th = r1(0, TAU), c = { u: R.next(), ox: Math.cos(a) * j, oz: Math.sin(a) * j, r, h: clamp(r * r1(0.5, 0.86), 82, 235), y: r1(396, 500), asp: r1(1, 1.65), c: Math.cos(th), s: Math.sin(th), k: 0, lobes: [] }; for (let i = 0, m = 9 + Math.round(r / 42); i < m; i++) { const q = R.next(), b = i / m * 14.4, rr = Math.sqrt(q) * 0.72, hh = r1(0.12, 0.2 + 0.62 * (1 - rr * rr * 1.5)); c.lobes.push([Math.cos(b) * rr, Math.max(0.12, hh), Math.sin(b) * rr, r1(0.42, 0.66) * (1.05 - rr * 0.45), r1(0, TAU), Math.floor(R.next() * 4)]); } V.push(c); }
    cover = -1;
  }
  function fill(cv) {
    if (Math.abs(cv - cover) < 0.004) return; cover = cv; const p = lerp(0.13, 0.74, clamp(cv, 0, 1)), D = field;
    for (let n = 0; n < N * N; n++) { const c = V[n], q = clamp((p - c.u) / 0.1, 0, 1); c.k = q; const g = 0.55 + 0.45 * q, o = n * 8; D[o] = c.ox; D[o + 1] = c.oz; D[o + 2] = c.R = c.r * g; D[o + 3] = q > 0.02 ? (c.H = c.h * g) : (c.H = 0); D[o + 4] = c.y; D[o + 5] = c.c; D[o + 6] = c.s; D[o + 7] = c.asp; }
    tex.needsUpdate = true; cardT = 0;
  }
  const wrap = (i) => ((i % N) + N) % N;
  /* Noktadaki bulut yoğunluğu 0..1 (pürüzsüz kütle) */
  function at(x, y, z) {
    if (!on || k < 0.05 || y < Y0 || y > Y1) return 0; const fx = x + dx, fz = z + dz, i = Math.floor(fx / CELL), j = Math.floor(fz / CELL), c = V[wrap(j) * N + wrap(i)]; if (!c || c.H < 1) return 0;
    const h = (y - c.y) / c.H; if (h < 0 || h > 1) return 0; const px = fx - (i + 0.5) * CELL - c.ox, pz = fz - (j + 0.5) * CELL - c.oz, a = (px * c.c - pz * c.s) / c.R, b = (px * c.s + pz * c.c) * c.asp / c.R, v = h < 0.2 ? (0.2 - h) / 0.2 * 0.85 : (h - 0.2) / 0.8; return clamp((1 - a * a - b * b - v * v) * 2.2, 0, 1) * c.k;
  }

  /* ---------------- ışın yürütme (Ultra, Yüksek) ---------------- */
  const HEAD = `varying vec2 vUv; precision highp sampler3D; uniform highp sampler2D tDepth; uniform vec4 uNF;
    float zAt(vec2 uv) { float d = textureLod(tDepth, uv, 0.0).r; return d >= 0.999999 ? 1.0e5 : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }`;
  const FS_MARCH = `${HEAD}
    uniform sampler3D uN3; uniform highp sampler2D uCell; uniform samplerCube uSkyEnv; uniform vec3 uRo, uX, uY, uZ, uSun, uSunC, uTop, uBot; uniform vec4 uFogP, uPar; uniform vec2 uStep;
    vec4 gA, gB; vec3 gO;
    float rm(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
    float hg(float m, float g) { float q = 1.0 + g * g - 2.0 * g * m; return (1.0 - g * g) / (12.566 * q * sqrt(q)); }
    float dens(vec3 p, bool hi) {                       // p: kütlenin tabanından ölçülen metre
      float h = p.y / gA.w; if (h < 0.0 || h > 1.0) return 0.0;
      vec2 q = vec2(p.x * gB.y - p.z * gB.z, (p.x * gB.z + p.z * gB.y) * gB.w) / gA.z; float v = h < 0.2 ? (0.2 - h) * 4.25 : (h - 0.2) * 1.25, E = 1.0 - dot(q, q) - v * v; if (E < -0.25) return 0.0;
      vec3 s = p + gO; float n = clamp((textureLod(uN3, s * vec3(0.0041, 0.0047, 0.0041), 0.0).r - 0.27) * 2.6, 0.0, 1.0); n = n * 0.62 + clamp((textureLod(uN3, s * 0.0113 + 0.37, 0.0).r - 0.27) * 2.6, 0.0, 1.0) * 0.30;
      float d = clamp((n * 0.95 + E * 0.92 - 0.66) * 2.6, 0.0, 1.0) * smoothstep(0.0, 0.10, h); if (d <= 0.0) return 0.0;
      if (hi) { vec3 e = textureLod(uN3, s * 0.0135 - vec3(0.0, uPar.z * 0.0035, 0.0), 0.0).gba; float f = e.x * 0.68 + e.y * 0.32; f = mix(1.0 - f, f, clamp(h * 4.0, 0.0, 1.0)); d = rm(d, f * 0.62, 1.0); d = rm(d, textureLod(uN3, s * 0.043, 0.0).g * 0.30, 1.0); }
      return d;
    }
    float bay(ivec2 p) { int y = p.y & 3, a = (p.x & 3) ^ y; return (float(((a & 1) << 3) | ((y & 1) << 2) | (a & 2) | ((y & 2) >> 1)) + 0.5) / 16.0; }
    void main() {
      vec2 c = vUv * 2.0 - 1.0; vec3 rd = uX * c.x + uY * c.y + uZ; float rl = length(rd); rd /= rl; float tz = min(zAt(vUv) * rl, ${FAR}.0), iy = abs(rd.y) < 1e-4 ? 1e4 : 1.0 / rd.y, t0 = (${Y0}.0 - uRo.y) * iy, t1 = (${Y1}.0 - uRo.y) * iy;
      gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); if (t0 > t1) { float s = t0; t0 = t1; t1 = s; } t0 = max(t0, 0.0); t1 = min(t1, tz); if (t0 >= t1) return;
      vec2 P = (uRo.xz + uPar.xy) / ${CELL}.0, D = rd.xz / ${CELL}.0, C = floor(P + D * t0), S = vec2(D.x < 0.0 ? -1.0 : 1.0, D.y < 0.0 ? -1.0 : 1.0), I = 1.0 / max(abs(D), vec2(1e-7)), Tn = (C + max(S, 0.0) - P) * S * I;
      float mu = dot(rd, uSun), ph = mix(hg(mu, 0.62), hg(mu, -0.18), 0.42) + 0.022, T = 1.0, tw = 0.0, wt = 0.0, dth = bay(ivec2(gl_FragCoord.xy)); vec3 O = vec3(0.0);
      for (int g = 0; g < 26; g++) {
        ivec2 q = ivec2(C - floor(C / ${N}.0) * ${N}.0); gA = texelFetch(uCell, ivec2(q.x * 2, q.y), 0); float te = min(min(Tn.x, Tn.y), t1);
        if (gA.w > 1.0) {
          gB = texelFetch(uCell, ivec2(q.x * 2 + 1, q.y), 0); vec3 ro = vec3(uRo.x + uPar.x - (C.x + 0.5) * ${CELL}.0 - gA.x, uRo.y - gB.x, uRo.z + uPar.y - (C.y + 0.5) * ${CELL}.0 - gA.y);
          vec2 a = vec2(ro.x * gB.y - ro.z * gB.z, (ro.x * gB.z + ro.z * gB.y) * gB.w) / gA.z, b = vec2(rd.x * gB.y - rd.z * gB.z, (rd.x * gB.z + rd.z * gB.y) * gB.w) / gA.z; float qa = max(dot(b, b), 1e-9), qb = dot(a, b), qc = dot(a, a) - 1.4, ds = qb * qb - qa * qc;
          if (ds > 0.0) {
            ds = sqrt(ds); float ya = -ro.y * iy, yb = (gA.w - ro.y) * iy, ta = max(max((-qb - ds) / qa, min(ya, yb)), t0), tb = min(min((-qb + ds) / qa, max(ya, yb)), t1);
            if (tb > ta) {
              gO = vec3(C.x * 137.0 + gA.x * 3.0, gB.x, C.y * 211.0 + gA.y * 5.0); float n = clamp(ceil((tb - ta) / (uStep.x * (1.0 + ta * 0.0011))), 5.0, uStep.y), dt = (tb - ta) / n, t = ta + dt * dth;
              for (float i = 0.0; i < n; i += 1.0) {
                vec3 p = ro + rd * t; float d = dens(p, true);
                if (d > 0.003) {
                  float od = 0.0, ls = 9.0; vec3 lp = p; for (int j = 0; j < 4; j++) { lp += uSun * ls; od += dens(lp, j == 0) * ls; ls *= 1.95; } od *= 0.052;
                  float h = clamp(p.y / gA.w, 0.0, 1.0), be = exp(-od) + 0.36 * exp(-od * 0.24) + 0.10 * exp(-od * 0.05), po = 1.0 - 0.62 * exp(-d * 9.0);
                  vec3 li = (uSunC * be * ph * po * 3.4 + mix(uBot, uTop, 0.15 + 0.85 * h) * (0.34 + 0.58 * h) * (1.12 - 0.4 * d)) * (1.0 - uPar.w * 0.55);
                  float tr = exp(-d * 0.075 * dt), w = T * (1.0 - tr); O += w * li; tw += t * w; wt += w; T *= tr; if (T < 0.015) { T = 0.0; break; }
                }
                t += dt;
              }
            }
          }
        }
        if (T <= 0.0 || te >= t1) break; if (Tn.x < Tn.y) { Tn.x += I.x; C.x += S.x; } else { Tn.y += I.y; C.y += S.y; }
      }
      if (wt <= 0.0) return; float tm = tw / wt, ty = rd.y * uFogP.y, od = uFogP.x * exp(-max(uRo.y, 0.0) * uFogP.y) * (abs(ty) > 1e-6 ? (1.0 - exp(-tm * ty)) / ty : tm), ff = 1.0 - exp(-od * 1.5);
      vec3 fc = textureLod(uSkyEnv, vec3(rd.x, max(rd.y, 0.0) * 0.7 + 0.05, rd.z), 3.2).rgb; O = mix(O, fc * (1.0 - T), ff); float fa = smoothstep(${FAR}.0, 6200.0, tm); gl_FragColor = vec4(O * fa, mix(1.0, T, fa));
    }`;
  /* Titreşim desenini silen, kenarları koruyan iki geçişli yumuşatma */
  const FS_BLUR = `${HEAD} uniform sampler2D tSrc; uniform vec2 uD;
    void main() { float z = zAt(vUv), w = 1.0; vec4 s = textureLod(tSrc, vUv, 0.0); for (int i = -2; i <= 2; i++) { if (i == 0) continue; vec2 u = vUv + uD * float(i); float q = (i == -2 || i == 2 ? 0.5 : 1.0) / (1.0 + 30.0 * abs(zAt(u) - z) / min(z, 3000.0)); s += textureLod(tSrc, u, 0.0) * q; w += q; } gl_FragColor = s / w; }`;
  const FS_MIX = `${HEAD} uniform sampler2D tSrc, tCl; uniform vec2 uLo;
    void main() {
      vec3 s = textureLod(tSrc, vUv, 0.0).rgb; float z = zAt(vUv), w = 0.0; vec2 p = vUv / uLo - 0.5, f = fract(p); p = (floor(p) + 0.5) * uLo; vec4 c = vec4(0.0);
      for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)), u = p + o * uLo; float b = mix(1.0 - f.x, f.x, o.x) * mix(1.0 - f.y, f.y, o.y) / (0.02 + abs(zAt(u) - z) / min(z, 3000.0)) + 1e-4; c += textureLod(tCl, u, 0.0) * b; w += b; }
      c /= w; gl_FragColor = vec4(s * c.a + c.rgb, 0.0);
    }`;
  const FS_COPY = 'varying vec2 vUv; uniform sampler2D tSrc; void main() { gl_FragColor = vec4(texture2D(tSrc, vUv).rgb, 0.0); }';

  function setup() {
    if (tex) return; field = new Float32Array(N * N * 8); tex = new THREE.DataTexture(field, N * 2, N, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  }
  function shaders() {
    const u = (o) => { const r = {}; for (const q in o) r[q] = { value: o[q] }; return r; }, v2 = () => new THREE.Vector2(), v4 = () => new THREE.Vector4();
    mats = { a: Gfx.fsMat(FS_MARCH, u({ tDepth: null, uNF: v4(), uN3: null, uCell: tex, uSkyEnv: null, uRo: V3(), uX: V3(), uY: V3(), uZ: V3(), uSun: V3(), uSunC: L.sun, uTop: L.top, uBot: L.bot, uFogP: null, uPar: v4(), uStep: v2() })), b: Gfx.fsMat(FS_BLUR, u({ tDepth: null, uNF: v4(), tSrc: null, uD: v2() })), c: Gfx.fsMat(FS_MIX, u({ tDepth: null, uNF: v4(), tSrc: null, tCl: null, uLo: v2() })), d: Gfx.fsMat(FS_COPY, u({ tSrc: null })) };
  }
  /* Gfx.render içinden: bulutları sahnenin üstüne işler, sonucu tutan hedefi döndürür (yoksa null) */
  function draw(src, nf, ff, tn, w0) {
    if (!on || k < 0.02 || !src.depthTexture || Gfx.shared.uUnder.value.w > 0) return null; if (!mats) shaders(); const div = Gfx.quality === 'ultra' ? 2 : 3, w = Math.max(2, Math.ceil(src.width / div)), h = Math.max(2, Math.ceil(src.height / div)), cam = Gfx.camera, e = cam.matrixWorld.elements;
    if (!rt || rt.w !== src.width || rt.h !== src.height || rt.d !== div) { if (rt) for (const t of [rt.a, rt.b, rt.c]) t.dispose(); const mk = (W, H) => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false }); rt = { w: src.width, h: src.height, d: div, a: mk(w, h), b: mk(w, h), c: mk(src.width, src.height) }; }
    let u = mats.a.uniforms; for (const m of [mats.a, mats.b, mats.c]) { m.uniforms.tDepth.value = src.depthTexture; m.uniforms.uNF.value.set(nf, ff, 0, 0); }
    u.uN3.value = Sky.noise; u.uSkyEnv.value = Gfx.shared.uSkyEnv.value; u.uRo.value.setFromMatrixPosition(cam.matrixWorld); u.uX.value.set(e[0], e[1], e[2]).multiplyScalar(tn * cam.aspect); u.uY.value.set(e[4], e[5], e[6]).multiplyScalar(tn); u.uZ.value.set(-e[8], -e[9], -e[10]); u.uSun.value.copy(Gfx.sunDir); u.uFogP.value = Gfx.shared.uFogP.value; u.uPar.value.set(dx, dz, time, L.storm); if (Gfx.quality === 'ultra') u.uStep.value.set(10, 34); else u.uStep.value.set(14, 20);
    Gfx.pass(mats.a, rt.a); u = mats.b.uniforms; u.tSrc.value = rt.a.texture; u.uD.value.set(1 / w, 0); Gfx.pass(mats.b, rt.b); u.tSrc.value = rt.b.texture; u.uD.value.set(0, 1 / h); Gfx.pass(mats.b, rt.a);
    u = mats.c.uniforms; u.tSrc.value = src.texture; u.tCl.value = rt.a.texture; u.uLo.value.set(1 / w, 1 / h); Gfx.pass(mats.c, rt.c); void w0; return rt.c;
  }
  function copy(from, to) { mats.d.uniforms.tSrc.value = from.texture; Gfx.pass(mats.d, to); }

  /* ---------------- yumuşak kartlar (Orta, Düşük) ---------------- */
  const CARDS = 460;
  function cards() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const a = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(CARDS * 4), 4); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', a); g.setAttribute('aC', b); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ uniforms: { tPuff: { value: Gfx.puff() }, uSunV: { value: V3() }, uSunC: { value: L.sun }, uTop: { value: L.top }, uBot: { value: L.bot }, uSkyEnv: Gfx.shared.uSkyEnv, uFogP: Gfx.shared.uFogP, uK: { value: 1 }, uStorm: { value: 0 }, uMu: { value: V3() } }, transparent: true, depthWrite: false, fog: false, toneMapped: false, vertexShader: `
      attribute vec4 aP, aC; varying vec2 vQ; varying vec4 vC; varying vec3 vR; varying float vD, vH;
      void main() { vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float c = cos(aC.y), s = sin(aC.y); vec2 q = vec2(position.x * c - position.y * s, position.x * s + position.y * c); vec3 w = aP.xyz + (r * q.x + u * q.y) * aP.w; vQ = position.xy; vC = aC; vH = aC.z + (w.y - aP.y) / (aP.w * 1.7); vR = w - cameraPosition; vD = distance(aP.xyz, cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`, fragmentShader: `
      uniform sampler2D tPuff; uniform samplerCube uSkyEnv; uniform vec3 uSunV, uSunC, uTop, uBot, uMu; uniform vec4 uFogP; uniform float uK, uStorm; varying vec2 vQ; varying vec4 vC; varying vec3 vR; varying float vD, vH;
      void main() {
        /* doku bilerek bulanık katmanından okunur (2.3): keskin hâli pamuk gibi pürüzlü duruyordu */
        float r2 = dot(vQ, vQ); if (r2 > 1.0) discard; vec4 pf = texture2D(tPuff, (vQ * 0.49 + 0.5) * 0.5 + vec2(mod(vC.x, 2.0), floor(vC.x * 0.5)) * 0.5, 2.3); float hp = clamp(vH, 0.0, 1.0), a = pf.a * smoothstep(1.0, 0.55, r2) * vC.w * uK * smoothstep(12.0, 90.0, vD) * smoothstep(${FARS}.0, ${(FARS * 0.72).toFixed(1)}, vD); if (a < 0.004) discard;
        float c = cos(vC.y), s = sin(vC.y); vec2 g = pf.rg * 2.0 - 1.0; vec3 n = vec3(g.x * c - g.y * s, g.x * s + g.y * c, 0.0); n.z = sqrt(max(0.04, 1.0 - dot(n.xy, n.xy))); float fd = length(vR); vec3 rd = vR / fd; float mu = max(dot(rd, uMu), 0.0);
        vec3 li = (uSunC * (0.10 + 0.27 * smoothstep(-0.55, 0.95, dot(n, uSunV)) * (0.30 + 0.70 * hp) + 0.24 * pow(mu, 10.0) * (1.0 - pf.a * 0.6)) + mix(uBot, uTop, 0.08 + 0.92 * hp) * (0.56 + 0.44 * hp)) * (1.0 - uStorm * 0.55);
        float ty = rd.y * uFogP.y, od = uFogP.x * exp(-max(cameraPosition.y, 0.0) * uFogP.y) * (abs(ty) > 1e-6 ? (1.0 - exp(-fd * ty)) / ty : fd); li = mix(li, textureLod(uSkyEnv, vec3(rd.x, max(rd.y, 0.0) * 0.7 + 0.05, rd.z), 3.2).rgb, 1.0 - exp(-od * 1.5)); gl_FragColor = vec4(li, a);
      }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; o.visible = false; Gfx.scene.add(o); Gfx.hideRefl.push(o); card = { o, g, a, b, m }; for (let i = 0; i < CARDS; i++) order.push({ x: 0, y: 0, z: 0, s: 0, p: 0, r: 0, h: 0, a: 0, d: 0 });
  }
  function cardFill() {
    const c = Gfx.camera.position, i0 = Math.floor((c.x + dx) / CELL), j0 = Math.floor((c.z + dz) / CELL), M = Gfx.quality === 'low' ? 3 : 4; let n = 0; const near = [];
    for (let j = j0 - M; j <= j0 + M; j++) for (let i = i0 - M; i <= i0 + M; i++) { const v = V[wrap(j) * N + wrap(i)]; if (v.H < 1) continue; const x = (i + 0.5) * CELL + v.ox - dx, z = (j + 0.5) * CELL + v.oz - dz, d = Math.hypot(x - c.x, v.y - c.y, z - c.z); if (d < FARS + v.R) near.push([d, v, x, z]); } near.sort((a, b) => a[0] - b[0]);
    for (const q of near) { const v = q[1]; for (const l of v.lobes) { if (n >= CARDS) break; const lx = l[0], lz = l[2] / v.asp, o = order[n++]; o.x = q[2] + (lx * v.c + lz * v.s) * v.R; o.z = q[3] + (-lx * v.s + lz * v.c) * v.R; o.y = v.y + l[1] * v.H; o.s = l[3] * v.R * 0.92; o.p = l[5]; o.r = l[4]; o.h = clamp(l[1] * 1.25, 0, 1); o.a = 0.86 * v.k; } }
    cardN = n;
  }
  function cardTick(dt) {
    if (!card) cards(); cardT -= dt; const c = Gfx.camera.position; if (cardT <= 0) { cardT = 0.4; cardFill(); } const L2 = order; for (let i = 0; i < cardN; i++) { const o = L2[i]; o.d = (o.x - c.x) ** 2 + (o.y - c.y) ** 2 + (o.z - c.z) ** 2; } for (let i = cardN; i < CARDS; i++) L2[i].d = -1; L2.sort((a, b) => b.d - a.d); const A = card.a.array, B = card.b.array; for (let i = 0; i < cardN; i++) { const o = L2[i], j = i * 4; A[j] = o.x; A[j + 1] = o.y; A[j + 2] = o.z; A[j + 3] = o.s; B[j] = o.p; B[j + 1] = o.r; B[j + 2] = o.h; B[j + 3] = o.a; } card.a.needsUpdate = card.b.needsUpdate = true; card.g.instanceCount = cardN; const u = card.m.uniforms; u.uK.value = k; u.uStorm.value = L.storm; u.uMu.value.copy(Gfx.sunDir); u.uSunV.value.copy(Gfx.sunDir).transformDirection(Gfx.camera.matrixWorldInverse);
  }

  /* ---------------- her kare ---------------- */
  function update(dt, state, sec) {
    const C = Sky.cl; if (!C) return; setup(); seedField(sec); const want = state === 'play' || state === 'paused' || state === 'photo' || state === 'tune' || state === 'evend' || state === 'summary' || state === 'pick'; on = want; time += dt; dx += dt * 3.1; dz += dt * 1.2; const q = L.first ? 1 : 1 - Math.exp(-dt * 0.9); L.first = false; k = want ? damp(k, 1, 1.4, dt) : 0;
    const dim = 1 - 0.88 * smoothstep(0.62, 0.97, C.uCover.value), amb = 1 - 0.34 * smoothstep(0.7, 1, C.uCover.value); _c.copy(C.uSunC.value).multiplyScalar(dim); L.sun.lerp(_c, q); _c.copy(C.uAmbT.value).multiplyScalar(amb); L.top.lerp(_c, q); _c.copy(C.uAmbB.value).multiplyScalar(amb); L.bot.lerp(_c, q); L.storm = lerp(L.storm, C.uStorm.value, q); fill(cover < 0 ? C.uCover.value : lerp(cover, C.uCover.value, Math.min(1, dt * 0.5) || 0));
    const P = Player, d = want && P.alive ? at(P.x, P.y, P.z) : 0; P.cloud = damp(P.cloud || 0, d, 6, dt); P.hidden = P.cloud > 0.3; const c = Gfx.camera.position, soft = Gfx.lite || Gfx.quality === 'medium'; inside = damp(inside, soft && want ? at(c.x, c.y, c.z) : 0, 7, dt); Gfx.fx.veil = inside > 0.01 ? inside * 0.82 : 0;
    if (Gfx.fx.veil) { const V2 = Gfx.fx.veilC, s = L.sun, t = L.top, o = 1 - L.storm * 0.55; V2.r = (s.r * 0.17 + t.r * 0.85) * o; V2.g = (s.g * 0.17 + t.g * 0.85) * o; V2.b = (s.b * 0.17 + t.b * 0.85) * o; }
    if (soft && want && k > 0.02) { cardTick(dt); card.o.visible = Gfx.shared.uUnder.value.w <= 0; } else if (card) card.o.visible = false;
  }
  return { update, draw, copy, at, get card() { return card; }, get list() { return V; }, get k() { return k; }, get drift() { return [dx, dz]; }, CELL, N };
})();
