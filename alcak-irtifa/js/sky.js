'use strict';
/* Gökyüzü: ışığın havada saçılması hesaplanır, üstüne hacimli bulutlar ışın yürütülerek çizilir. Sonuç bir panoramaya pişirilir;
   oyun sırasında yalnızca bu panorama okunur. Aynı panoramadan yansıma küpü ve ortam ışığı küpü türetilir. */

const Sky = (() => {
  const PLANET = 6371e3, ATMO = 6471e3;
  const KR = [5.5e-6, 13.0e-6, 22.4e-6], KO = [0.65e-6, 1.881e-6, 0.085e-6];
  const SUN_TOP = 5.6;                                         // atmosferin üstündeki güneş ışınımı (oyun birimi)
  let R = null, pass = null, ready = false;
  let noise3 = null, atmoRT = null, panoA = null, panoB = null, envRT = null, irrRT = null, envCam = null, irrCam = null;
  let mAtmo = null, mCloud = null, mDome = null, mEnv = null, mIrr = null, envScene = null, irrScene = null, dome = null;
  let strips = 0, fade = 1, sized = false;
  const V = THREE.Vector3;
  const sunDir = new V(0.4, 0.7, 0.3).normalize();              // gündüz güneş, gece ay
  const st = {
    hour: 10.5, elev: 40, azim: 128, night: 0, cover: 0.45, haze: 1, storm: 0,
    sun: new THREE.Color(1, 1, 1), fogDensity: 1.0e-4, bounce: new THREE.Color(0.1, 0.1, 0.1), glow: new THREE.Color(0, 0, 0)
  };

  const FS_V = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const MAPDIR = `
    vec3 panoDir(vec2 uv) { float y = uv.y * uv.y, a = (uv.x - 0.5) * 6.2831853, r = sqrt(max(0.0, 1.0 - y * y)); return vec3(cos(a) * r, y, sin(a) * r); }
    vec2 dirPano(vec3 d) { return vec2(atan(d.z, d.x) / 6.2831853 + 0.5, sqrt(clamp(d.y, 0.0, 1.0))); }`;

  /* Üç boyutlu gürültü dokusu (64³): R = Perlin + Worley karışımı, GBA = Worley kademeleri; her yönde döşenebilir */
  const N3_F = `
    varying vec2 vUv; uniform float uZ;
    vec3 h33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
    float worley(vec3 p, float per) {
      vec3 i = floor(p), f = fract(p); float m = 1.0;
      for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
        vec3 o = vec3(float(x), float(y), float(z)), c = mod(i + o, per);
        vec3 r = o + h33(c + per * 7.0) - f; m = min(m, dot(r, r));
      }
      return 1.0 - sqrt(m);
    }
    float grad(vec3 c, vec3 f) { vec3 g = h33(c) * 2.0 - 1.0; return dot(g, f); }
    float perlin(vec3 p, float per) {
      vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      #define G(o) grad(mod(i + o, per) + per * 3.0, f - o)
      return mix(mix(mix(G(vec3(0,0,0)), G(vec3(1,0,0)), u.x), mix(G(vec3(0,1,0)), G(vec3(1,1,0)), u.x), u.y),
                 mix(mix(G(vec3(0,0,1)), G(vec3(1,0,1)), u.x), mix(G(vec3(0,1,1)), G(vec3(1,1,1)), u.x), u.y), u.z);
    }
    void main() {
      vec3 p = vec3(vUv, uZ);
      float pf = 0.0, a = 1.0, s = 0.0, fr = 4.0;
      for (int i = 0; i < 5; i++) { pf += a * perlin(p * fr, fr); s += a; a *= 0.55; fr *= 2.0; }
      pf = clamp(pf / s * 1.5 + 0.5, 0.0, 1.0);
      float w1 = worley(p * 4.0, 4.0), w2 = worley(p * 8.0, 8.0), w3 = worley(p * 16.0, 16.0), w4 = worley(p * 30.0, 30.0);
      float wf = w1 * 0.625 + w2 * 0.25 + w3 * 0.125;
      float pw = clamp((pf - (1.0 - wf) * 0.0) * 0.55 + wf * 0.62 - 0.12, 0.0, 1.0);
      gl_FragColor = vec4(pw, w2 * 0.625 + w3 * 0.25 + w4 * 0.125, w3 * 0.7 + w4 * 0.3, pf);
    }`;

  /* Saçılma: Rayleigh + Mie + ozon, tek saçılma; çoklu saçılmanın etkisi yaklaşık katsayıyla eklenir */
  const ATMO_F = `
    varying vec2 vUv; uniform vec3 uSun; uniform float uISun, uHaze, uNight; uniform vec3 uGlow, uMoon;
    ${MAPDIR}
    const float RP = 6371e3, RA = 6471e3;
    const vec3 KR = vec3(5.5e-6, 13.0e-6, 22.4e-6), KO = vec3(0.65e-6, 1.881e-6, 0.085e-6);
    vec2 rsi(vec3 o, vec3 d, float r) { float b = dot(d, o), c = dot(o, o) - r * r, q = b * b - c; if (q < 0.0) return vec2(1e9, -1e9); q = sqrt(q); return vec2(-b - q, -b + q); }
    vec3 scatter(vec3 d, vec3 s) {
      vec3 o = vec3(0.0, RP + 120.0, 0.0);
      float KM = 14e-6 * uHaze;
      float t1 = rsi(o, d, RA).y, tp = rsi(o, d, RP).x; if (tp > 0.0) t1 = min(t1, tp);
      float dt = t1 / 20.0, t = 0.0, mu = dot(d, s), g = 0.77, gg = g * g;
      float pr = 0.0596831 * (1.0 + mu * mu), pm = 0.1193662 * ((1.0 - gg) * (mu * mu + 1.0)) / (pow(max(1e-4, 1.0 + gg - 2.0 * mu * g), 1.5) * (2.0 + gg));
      vec3 sr = vec3(0.0), sm = vec3(0.0), ms = vec3(0.0); float or = 0.0, om = 0.0;
      for (int i = 0; i < 20; i++) {
        vec3 p = o + d * (t + dt * 0.5); float h = length(p) - RP;
        float dr = exp(-h / 8000.0) * dt, dm = exp(-h / 1200.0) * dt; or += dr; om += dm; ms += (KR * dr + KM * dm) * exp(-(KR * or + KM * om));
        float js = rsi(p, s, RA).y / 8.0, jt = 0.0, jr = 0.0, jm = 0.0; bool dark = false;
        for (int j = 0; j < 8; j++) { float jh = length(p + s * (jt + js * 0.5)) - RP; if (jh < 0.0) dark = true; jr += exp(-jh / 8000.0) * js; jm += exp(-jh / 1200.0) * js; jt += js; }
        if (!dark) { vec3 a = exp(-(KM * 1.1 * (om + jm) + (KR + KO) * (or + jr))); sr += dr * a; sm += dm * a; }
        t += dt;
      }
      ms *= vec3(0.070, 0.087, 0.112) * smoothstep(-0.13, 0.32, s.y);
      return uISun * ms + uISun * (pr * KR * sr * 1.55 + pm * KM * sm + (KR * sr + KM * sm * 0.6) * 0.022);
    }
    void main() {
      vec3 d = panoDir(vUv);
      vec3 c = scatter(d, uSun);
      if (uNight > 0.0) {
        float e = pow(1.0 - clamp(d.y, 0.0, 1.0), 5.0);
        vec3 n = mix(vec3(0.0035, 0.0055, 0.014), vec3(0.010, 0.014, 0.028), pow(max(1.0 - d.y, 0.0), 3.0));
        n += uGlow * e;                                          // şehrin ışığı ufukta
        n += vec3(0.10, 0.12, 0.17) * pow(max(dot(d, uMoon), 0.0), 60.0) * 0.35;
        c = c + n * uNight;
      }
      gl_FragColor = vec4(c, 1.0);
    }`;

  /* Bulutlar: 1,3–3,4 km arası kümülüs katmanı + yüksekte ince sirrus */
  const CLOUD_F = `
    varying vec2 vUv; precision highp sampler3D;
    uniform sampler3D uN3; uniform sampler2D uAtmo; uniform vec3 uSun, uSunC, uAmbT, uAmbB; uniform float uCover, uStorm, uSeed, uSteps;
    ${MAPDIR}
    const float B = 1300.0, H = 2100.0;
    float rm(float v, float a, float b) { return clamp((v - a) / (b - a), 0.0, 1.0); }
    float gB = 0.0;                                                                 // son örnekteki kaba yoğunluk
    float dens(vec3 p, bool hi, float t) {
      gB = 0.0; float h = (p.y - B) / H; if (h < 0.0 || h > 1.0) return 0.0;
      vec3 q = p + vec3(uSeed * 5300.0, 0.0, uSeed * 9100.0);
      float w = texture(uN3, vec3(q.x * 0.000028, 0.31, q.z * 0.000028)).a, w2 = texture(uN3, vec3(q.x * 0.00011, 0.77, q.z * 0.00011)).a;
      float cov = clamp(uCover + (w - 0.5) * 0.95 + (w2 - 0.5) * 0.35, 0.0, 1.0);
      float top = mix(0.35, 1.0, clamp(cov * 1.25, 0.0, 1.0)), shape = smoothstep(0.0, 0.07, h) * (1.0 - smoothstep(top * 0.55, top, h));
      float b = texture(uN3, q * vec3(0.00021, 0.00026, 0.00021)).r * shape;
      float d = rm(b, 1.0 - cov * 0.86, 1.0) ;
      if (d <= 0.0) return 0.0; gB = d;
      if (hi) { vec3 e = texture(uN3, q * 0.00115).gba; float f = e.x * 0.7 + e.y * 0.3; f = mix(1.0 - f, f, clamp(h * 4.0, 0.0, 1.0)); d = rm(d, f * 0.42, 1.0); float k2 = 0.17 * (1.0 - smoothstep(4500.0, 15000.0, t)); if (k2 > 0.0) d = rm(d, texture(uN3, q * 0.0041).g * k2, 1.0); }
      return d * (0.65 + h);
    }
    float hg(float m, float g) { float k = 1.0 + g * g - 2.0 * g * m; return (1.0 - g * g) / (12.566 * k * sqrt(k)); }
    void main() {
      vec3 d = panoDir(vUv); vec4 at = texture2D(uAtmo, vUv); vec3 sky = at.rgb; float T = 1.0; vec3 L = vec3(0.0);
      if (d.y > 0.004) {
        /* sirrus */
        vec2 c = d.xz / (d.y + 0.045) * 0.55 + uSeed; float ci = texture(uN3, vec3(c * vec2(0.09, 0.25), 0.2)).a * 0.6 + texture(uN3, vec3(c * vec2(0.31, 0.72), 0.6)).a * 0.4;
        ci = smoothstep(0.52, 0.9, ci + uCover * 0.12) * smoothstep(0.02, 0.25, d.y) * 0.5; float mu = dot(d, uSun);
        vec3 cc = uSunC * (0.05 + 0.16 * pow(max(mu, 0.0), 6.0)) + uAmbT * 0.6; sky = mix(sky, cc, ci);
        /* kümülüs */
        float ro = 6371e3, t0 = sqrt((ro + B) * (ro + B) - ro * ro * (1.0 - d.y * d.y)) - ro * d.y, t1 = sqrt((ro + B + H) * (ro + B + H) - ro * ro * (1.0 - d.y * d.y)) - ro * d.y;
        t1 = min(t1, t0 + 9000.0);
        float n = uSteps, dc = (t1 - t0) / n, dt = min(dc, max(dc * 0.24, 13.0)), emp = 99.0, t = t0 + dc * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584)))), fd = exp(-t0 / 26000.0);
        float ph = mix(hg(mu, 0.62), hg(mu, -0.18), 0.42) + 0.022, tw = 0.0, wt = 0.0;
        for (float i = 0.0; i < n * 4.0; i += 1.0) {
          if (t > t1) break; vec3 p = d * t; p.y = length(vec3(p.x, p.y + ro, p.z)) - ro;
          /* boş hava: iri adım; bulut görününce bir adım geri. (Burada continue yazılmaz: Intel sürücüsü break ile birlikte görünce döngünün sonucunu kaybediyor) */
          if (emp > 7.0) { if (dens(p, false, t) > 0.0) { emp = 0.0; t = max(t - dc, t0 + mod(t - t0, dt)); } else t += dc; } else {
          float den = dens(p, true, t); emp = gB > 0.0 ? 0.0 : emp + 1.0;
          if (den > 0.002) {
            float od = 0.0, ls = 55.0; vec3 lp = p;
            for (int j = 0; j < 6; j++) { lp += uSun * ls; od += dens(lp, j < 3, t) * ls; ls *= 1.75; }
            od *= 0.030; float h = clamp((p.y - B) / H, 0.0, 1.0);
            float be = exp(-od) + 0.36 * exp(-od * 0.24) + 0.10 * exp(-od * 0.05), po = 1.0 - 0.72 * exp(-den * 16.0);
            vec3 li = uSunC * be * ph * po * 3.1 + mix(uAmbB, uAmbT, 0.25 + 0.75 * h) * (0.55 + 0.45 * h);
            li *= 1.0 - uStorm * 0.55;
            float s = den * 0.030, tr = exp(-s * dt); L += T * (1.0 - tr) * li; tw += t * T * (1.0 - tr); wt += T * (1.0 - tr); T *= tr;
            if (T < 0.012) { T = 0.0; break; }
          }
          t += dt; }
        }
        float dist = wt > 0.0 ? tw / wt : t0, hz = exp(-dist / 24000.0);             // uzak bulutlar havanın rengine karışır
        L = mix(at.rgb * (1.0 - T), L, hz);
        float ed = smoothstep(0.004, 0.05, d.y); L *= ed; T = mix(1.0, T, ed);
      }
      gl_FragColor = vec4(sky * T + L, T);
    }`;

  const DOME_V = 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }';
  const DOME_F = `
    varying vec3 vDir;
    uniform sampler2D uPano, uPano2; uniform float uFade, uTime, uRot, uStars, uDisc, uFlashL, uEc; uniform vec3 uSun, uSunC, uGround;
    #ifndef ENV
    uniform samplerCube uEnvF; uniform vec2 uFg;
    #endif
    ${MAPDIR}
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    void main() {
      vec3 d = normalize(vDir); vec3 q = d; q.y = max(q.y, 0.0012);
      vec2 uv = dirPano(q); uv.x += uRot;
      vec4 s = texture2D(uPano2, uv); if (uFade < 1.0) s = mix(texture2D(uPano, uv), s, uFade);
      vec3 c = s.rgb;
      #ifdef ENV
        if (d.y < 0.0) c = mix(c, uGround, smoothstep(0.0, -0.12, d.y));
        c += uSunC * smoothstep(0.995, 0.9995, dot(d, uSun)) * s.a * 1.2;
      #else
        float sd = dot(d, uSun);
        if (uStars > 0.0 && d.y > 0.0) {
          vec2 sp = d.xz / (d.y + 0.35) * 130.0, cell = floor(sp), f = fract(sp) - 0.5; float r = hash(cell);
          vec2 of = (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.7;
          float star = step(0.955, r) * (1.0 - smoothstep(0.0, 0.10 + 0.12 * hash(cell + 1.7), length(f + of))) * (0.3 + 1.7 * pow(hash(cell + 9.2), 6.0));
          float tw = 0.75 + 0.25 * sin(uTime * (1.5 + 3.0 * r) + r * 90.0);
          c += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), hash(cell + 5.5)) * star * tw * uStars * 0.9 * smoothstep(0.02, 0.35, d.y) * s.a;
          /* ay */
          float mr = 0.99985, m = smoothstep(mr, mr + 0.00004, sd);
          if (m > 0.0) { vec3 u = normalize(cross(vec3(0.0, 1.0, 0.0), uSun)), w = cross(uSun, u); vec2 mp = vec2(dot(d, u), dot(d, w)) / 0.0173; float cr = hash(floor(mp * 5.0)) * 0.10 + hash(floor(mp * 2.3 + 4.0)) * 0.22; c = mix(c, vec3(1.9, 1.85, 1.7) * (0.9 - cr) * smoothstep(-0.9, 0.8, mp.x + 0.6), m * s.a); }
          c += vec3(0.16, 0.18, 0.24) * pow(max(sd, 0.0), 900.0) * s.a;
        }
        c += uSunC * (1.0 - uEc) * (smoothstep(0.99988, 0.99996, sd) * uDisc * s.a * s.a + pow(max(sd, 0.0), 1400.0) * 1.4 * s.a);
        c += vec3(0.55, 0.62, 0.85) * uFlashL * (0.4 + (1.0 - s.a) * 1.6);
        c = mix(uGround, c, smoothstep(-0.16, 0.0, d.y));
        /* ufuk: gök, uzaktaki deniz ve şehirle aynı sis rengine karışır */
        float dy = max(d.y, 0.0005), tau = max(0.0042 / dy, max(0.0, uFg.x - 1.3e-4) / (uFg.y * dy) * exp(-max(cameraPosition.y, 0.0) * uFg.y)); vec3 fc = textureLod(uEnvF, vec3(d.x, max(d.y, 0.0) * 0.7 + 0.05, d.z), 3.2).rgb; c = mix(c, fc, 1.0 - exp(-tau));
      #endif
      gl_FragColor = vec4(c, 1.0);
    }`;

  /* Ortam ışığı: küpün her yönü için yarımküre toplamı */
  const IRR_F = `
    varying vec3 vDir; uniform samplerCube uEnv;
    void main() {
      vec3 n = normalize(vDir), u = normalize(abs(n.y) < 0.9 ? cross(vec3(0.0, 1.0, 0.0), n) : vec3(1.0, 0.0, 0.0)), w = cross(n, u); vec3 s = vec3(0.0);
      for (int i = 0; i < 96; i++) {
        float k = (float(i) + 0.5) / 96.0, a = float(i) * 2.3999632, r = sqrt(k), z = sqrt(1.0 - k);
        s += min(textureLod(uEnv, u * cos(a) * r + w * sin(a) * r + n * z, 3.0).rgb, vec3(6.0));
      }
      gl_FragColor = vec4(s / 96.0 * 3.14159265, 1.0);
    }`;

  /* Güneş ışığının atmosferden geçerken kaybı (yön: yükseklik açısı, derece) */
  function transmit(elev, haze) {
    const e = elev * DEG, oy = PLANET + 120, sy = Math.sin(e), b = oy * sy, len = -b + Math.sqrt(b * b - (oy * oy - ATMO * ATMO)), n = 48, dt = len / n;
    let or = 0, om = 0;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) * dt, y = oy + sy * t, x = Math.cos(e) * t, h = Math.hypot(x, y) - PLANET; if (h < -200) return [0, 0, 0]; or += Math.exp(-h / 8000) * dt; om += Math.exp(-Math.max(0, h) / 1200) * dt; }
    const km = 14e-6 * haze * 1.1;
    return KR.map((k, i) => Math.exp(-((k + KO[i]) * or + km * om)));
  }

  function mat(frag, u, extra) { return new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: FS_V, fragmentShader: frag, depthTest: false, depthWrite: false, toneMapped: false }, extra || {})); }

  function bakeNoise() {
    const mN = mat(N3_F, { uZ: { value: 0 } });
    for (let i = 0; i < 64; i++) { mN.uniforms.uZ.value = (i + 0.5) / 64; pass(mN, noise3, i); }
    Gfx.drop(mN);
  }
  function init(renderer, passFn, scene, big) {
    R = renderer; pass = passFn;
    const half = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false };
    noise3 = new THREE.WebGL3DRenderTarget(64, 64, 64);
    Object.assign(noise3.texture, { type: THREE.UnsignedByteType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false });
    noise3.depthBuffer = false;
    bakeNoise();
    atmoRT = new THREE.WebGLRenderTarget(512, 256, half);
    const pw = big ? 4096 : 2048, ph = big ? 1024 : 512;
    panoA = new THREE.WebGLRenderTarget(pw, ph, half); panoB = new THREE.WebGLRenderTarget(pw, ph, half);
    strips = big ? 16 : 8;
    mAtmo = mat(ATMO_F, { uSun: { value: new V() }, uISun: { value: SUN_TOP }, uHaze: { value: 1 }, uNight: { value: 0 }, uGlow: { value: new THREE.Color() }, uMoon: { value: new V() } });
    mCloud = mat(CLOUD_F, { uN3: { value: noise3.texture }, uAtmo: { value: atmoRT.texture }, uSun: { value: new V() }, uSunC: { value: new THREE.Color() }, uAmbT: { value: new THREE.Color() }, uAmbB: { value: new THREE.Color() }, uCover: { value: 0.5 }, uStorm: { value: 0 }, uSeed: { value: 0 }, uSteps: { value: big ? 84 : 56 } });
    if (Gfx.dry) { pass(mAtmo, atmoRT); pass(mCloud, panoB); }                                   // en uzun derlenen ikisi hemen başlasın
    const du = () => ({ uPano: { value: panoA.texture }, uPano2: { value: panoB.texture }, uFade: { value: 1 }, uTime: { value: 0 }, uRot: { value: 0 }, uStars: { value: 0 }, uDisc: { value: 60 }, uFlashL: { value: 0 }, uEc: { value: 0 }, uSun: { value: sunDir }, uSunC: { value: st.sun }, uGround: { value: new THREE.Color() } });
    const dm = (env) => new THREE.ShaderMaterial({ uniforms: du(), vertexShader: DOME_V, fragmentShader: DOME_F, defines: env ? { ENV: 1 } : {}, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
    mDome = dm(false); mEnv = dm(true); mDome.uniforms.uEnvF = { value: null }; mDome.uniforms.uFg = { value: new THREE.Vector2(1e-4, 0.0021) };
    const sg = new THREE.SphereGeometry(100, 48, 24);
    dome = new THREE.Mesh(sg, mDome); dome.frustumCulled = false; dome.renderOrder = 1000; scene.add(dome);
    envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(sg, mEnv));
    envRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    envCam = new THREE.CubeCamera(0.5, 500, envRT); mDome.uniforms.uEnvF.value = envRT.texture;
    irrRT = new THREE.WebGLCubeRenderTarget(16, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    irrCam = new THREE.CubeCamera(0.5, 500, irrRT);
    mIrr = new THREE.ShaderMaterial({ uniforms: { uEnv: { value: envRT.texture } }, vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: IRR_F, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false });
    irrScene = new THREE.Scene(); irrScene.add(new THREE.Mesh(sg, mIrr));
    /* ön gök: hava değişince önce bu küçük panoramalar pişer */
    const sw = big ? 2048 : 1024; small = [0, 1].map(() => new THREE.WebGLRenderTarget(sw, sw / 4, half)); shown = panoB; quick = big ? 44 : 30;
    ready = true;
  }

  const _c = new THREE.Color();
  /* Saate ve havaya göre güneş/ay yönü, ışık renkleri ve sis. o: { elev, azim, cover, haze, storm, fog, glow, seed }.
     Pişirme malzemelerini ayarlar; oyunun kullanacağı değerleri döndürür (live bunları yürürlüğe koyar) */
  function aim(o) {
    const sunE = o.elev, night = smoothstep(-2, -9, sunE), p = { elev: o.elev, azim: o.azim, cover: o.cover, haze: o.haze || 1, storm: o.storm || 0, night, dir: new V(), sun: new THREE.Color(), glow: new THREE.Color(), bounce: new THREE.Color(), fog: (o.fog || 1) * 0.92e-4, fall: o.fogFall || 0.0021 };
    const el = night > 0.5 ? (o.moonElev || 38) : Math.max(sunE, 2.2), az = night > 0.5 ? (o.moonAzim === undefined ? 35 : o.moonAzim) : o.azim;
    const e = el * DEG, a = az * DEG;
    p.dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).normalize();
    const over = 1 - 0.86 * smoothstep(0.62, 0.95, o.cover);                  // kapalı havada güneş süzülür
    if (night > 0.5) p.sun.setRGB(0.30, 0.38, 0.56).multiplyScalar(0.62 * night * over);
    else { const t = transmit(Math.max(sunE, 0.4), p.haze), k = SUN_TOP * over * smoothstep(-3.5, 2.5, sunE); p.sun.setRGB(t[0] * k, t[1] * k, t[2] * k); }
    const g = o.glow || [0, 0, 0]; p.glow.setRGB(g[0], g[1], g[2]);
    /* pişirme malzemeleri */
    const ua = mAtmo.uniforms, ae = sunE * DEG, aa = o.azim * DEG;
    ua.uSun.value.set(Math.sin(aa) * Math.cos(ae), Math.sin(ae), -Math.cos(aa) * Math.cos(ae)).normalize();
    ua.uHaze.value = p.haze; ua.uNight.value = night; ua.uGlow.value.copy(p.glow); ua.uMoon.value.copy(p.dir);
    const uc = mCloud.uniforms;
    uc.uSun.value.copy(p.dir); uc.uCover.value = o.cover; uc.uStorm.value = p.storm; uc.uSeed.value = o.seed || 0;
    if (night > 0.5) { uc.uSunC.value.copy(p.sun).multiplyScalar(1.3); uc.uAmbT.value.setRGB(0.010, 0.014, 0.026); uc.uAmbB.value.setRGB(0.006 + g[0] * 0.55, 0.007 + g[1] * 0.55, 0.012 + g[2] * 0.55); }
    else {
      const t = transmit(Math.max(sunE + 2.5, 1.2), p.haze), k = SUN_TOP * smoothstep(-6, 1, sunE); uc.uSunC.value.setRGB(t[0] * k, t[1] * k, t[2] * k);
      const d = smoothstep(-6, 22, sunE);
      uc.uAmbT.value.setRGB(lerp(0.10, 0.36, d), lerp(0.11, 0.46, d), lerp(0.20, 0.62, d)); uc.uAmbB.value.setRGB(lerp(0.09, 0.20, d), lerp(0.075, 0.235, d), lerp(0.10, 0.29, d));
    }
    p.cl = { uSunC: uc.uSunC.value.clone(), uAmbT: uc.uAmbT.value.clone(), uAmbB: uc.uAmbB.value.clone(), uCover: o.cover, uStorm: p.storm };
    /* yerden yansıyan ışık: zemin rengi × (güneş + gök) */
    const sy = Math.max(0, p.dir.y), E = 0.9 * d01(sunE), c = p.bounce;
    c.setRGB(0.155 * (p.sun.r * sy + E * 0.55) / Math.PI, 0.150 * (p.sun.g * sy + E * 0.68) / Math.PI, 0.140 * (p.sun.b * sy + E * 0.9) / Math.PI);
    if (night > 0.5) c.setRGB(0.006 + g[0] * 0.5, 0.007 + g[1] * 0.5, 0.011 + g[2] * 0.5);
    p.stars = night; p.disc = night > 0.5 ? 0 : lerp(26, 90, smoothstep(2, 25, sunE));
    return p;
  }
  function live(p) {
    Object.assign(st, { elev: p.elev, azim: p.azim, cover: p.cover, haze: p.haze, storm: p.storm, night: p.night, fogDensity: p.fog });
    sunDir.copy(p.dir); st.sun.copy(p.sun); st.glow.copy(p.glow); st.bounce.copy(p.bounce); mDome.uniforms.uFg.value.set(p.fog, p.fall); mEnv.uniforms.uGround.value.copy(p.bounce);
    for (const k in CL) { const v = p.cl[k]; if (v.isColor) CL[k].value.copy(v); else CL[k].value = v; }
    was = now; now = p; mix(fade);
  }
  /* Yıldızlar ve güneş çemberi de yeni göğe yumuşakça geçer */
  function mix(k) { const u = mDome.uniforms, a = was || now; u.uFade.value = k; u.uStars.value = lerp(a.stars, now.stars, k); u.uDisc.value = a === now ? now.disc : now.disc * k; }
  function d01(e) { return smoothstep(-6, 18, e); }

  /* ---------------- Pişirme ----------------
     Yükleme ekranında hepsi bir kerede. Oyun sürerken: önce küçük bir ön gök (yarım saniye kadar), ışıklar onunla birlikte değişir; asıl gök arkadan tam boyda gelir.
     İkisi de kare başına birkaç milisaniyelik parçalar hâlinde çizilir: parça boyu, kare süresinin ne kadar uzadığına bakılarak ayarlanır */
  let small = null, shown = null, quick = 44, was = null, now = null, plan = null, T = null, tx = 0, ty = 0, tH = 16, stage = 0, area = 4096, top = 4096, low = 256, span = 3, ms = 0.006, base = 0.0167, run = 0, sum = 0, cnt = 0, rate = 0, speed = 1.4;
  const CL = { uSunC: { value: new THREE.Color() }, uAmbT: { value: new THREE.Color() }, uAmbB: { value: new THREE.Color() }, uCover: { value: 0.5 }, uStorm: { value: 0 } };
  function tile(t, x, y, w, h) { t.scissorTest = true; t.scissor.set(x, y, w, h); pass(mCloud, t); t.scissorTest = false; t.scissor.set(0, 0, t.width, t.height); }
  function strip(i) { const t = panoB, h = t.height / strips; tile(t, 0, i * h, t.width, h); }
  /* t: hedef, n: adım, b: kare başına süre (sn), least/most: en az ve en çok kaç karede bitsin, avg: kaç karede bir ayar yapılsın */
  function begin(t, n, b, least, most, avg) {
    T = t; tx = ty = 0; tH = Math.max(8, t.height >> 4); mCloud.uniforms.uSteps.value = n; ms = b; const all = t.width * t.height; top = all / least; low = Math.max(256, all / most); span = avg;
    area = clamp(rate > 0 ? rate * b * lerp(420, 200, smoothstep(0.3, 0.9, mCloud.uniforms.uCover.value)) / n : low * 2, low, top); run = sum = cnt = 0;
  }
  /* Bir karelik pay; bitince true */
  function bit(dt) {
    run++;
    if (run % 48 > 43) { if (run % 48 > 45) base = lerp(base, Math.min(dt, 0.08), 0.4); sum = cnt = 0; return false; }      // arada birkaç kare dur: oyunun kendi süresi yeniden ölçülsün
    if (run % 48 > 2) { sum += Math.min(dt, 0.12); if (++cnt === span) { const o = sum / span - base; if (o > ms * 1.6) area = Math.max(low, area * clamp(ms * 1.3 / o, 0.5, 0.85)); else if (o < ms * 0.8) area = Math.min(top, area * (span > 3 ? 1.18 : 1.25)); sum = cnt = 0; } }
    let left = area; while (left > 0 && ty < T.height) { const w = Math.min(T.width - tx, Math.max(8, Math.ceil(left / tH))); tile(T, tx, ty, w, tH); left -= w * tH; tx += w; if (tx >= T.width) { tx = 0; ty += tH; } }
    R.setRenderTarget(null); return ty >= T.height;
  }
  /* t artık görünen gök; önceki, geçiş boyunca altta kalır */
  function show(t, k) { const u = mDome.uniforms; u.uPano.value = shown.texture; u.uPano2.value = t.texture; shown = t; fade = k >= 1 ? 1 : 0; u.uFade.value = fade; }
  function derive() {                                                        // yansıma + ortam ışığı küpleri
    mEnv.uniforms.uFade.value = 1; mEnv.uniforms.uRot.value = mDome.uniforms.uRot.value;
    mEnv.uniforms.uPano.value = mEnv.uniforms.uPano2.value = shown.texture;
    envCam.update(R, envScene); irrCam.update(R, irrScene);
    R.setRenderTarget(null);
  }
  /* İlk pişirmede ekran kartını dener: yavaşsa gök daha küçük ve daha az adımla çizilir */
  const gpuWait = () => { const gl = R.getContext(); R.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); };
  function fit() {
    sized = true; const U = mCloud.uniforms.uSteps; if (panoB.width < 4096) return;
    const size = (w, h, n, k) => { panoA.setSize(w, h); panoB.setSize(w, h); U.value = n; strips = k; };
    U.value = 1; strip(strips >> 1); gpuWait(); U.value = 84; const t = performance.now(); strip(strips >> 1); gpuWait(); const d = performance.now() - t; rate = 4096 * 1024 / strips * 84 / Math.max(1, d);
    if (d > 60) { for (const r of small) r.setSize(1024, 256); quick = 30; } if (d > 60) size(2048, 512, 50, 16);
    stepsFull = U.value;
  }
  /* Hepsini bir kerede pişirir (yükleme ekranı açıkken) */
  let stepsFull = 0;
  function bake(o, fog) {
    stage = 0; const p = aim(o);
    pass(mAtmo, atmoRT); if (!sized && !Gfx.dry) fit(); if (!stepsFull) stepsFull = mCloud.uniforms.uSteps.value; mCloud.uniforms.uSteps.value = stepsFull;
    const mid = strips >> 1; for (let i = 0; i < strips; i++) if (i !== mid) strip(i);
    if (!rate && !Gfx.dry && !Gfx.small) { gpuWait(); const t = performance.now(); strip(mid); gpuWait(); rate = panoB.width * panoB.height / strips * stepsFull / Math.max(1, performance.now() - t); } else strip(mid);
    shown = panoB; show(panoB, 1); was = null; now = p; live(p); was = null;
    derive();
    if (Gfx.small && fog) { fogC.setRGB(fog[0], fog[1], fog[2]); mDome.uniforms.uGround.value.copy(fogC); } else fogFromSky();      // telefonda ufuk rengi tablodan: ekran kartı beklenmez
  }
  /* Oyun sürerken saat ya da hava değişince. Bir öncekinin ön göğü sürüyorsa false: çağıran bekler */
  function rebake(o, fog) {
    if (stage === 1 || fade < 1) return false;
    plan = aim(o); plan.mist = fog || null; pass(mAtmo, atmoRT); R.setRenderTarget(null); begin(shown === small[0] ? small[1] : small[0], quick, 0.008, 10, 110, 3); stage = 1;
    return true;
  }
  /* true: yeni gök ve ışık değerleri yürürlüğe girdi */
  function update(dt, time) {
    if (!ready) return false;
    const u = mDome.uniforms; u.uTime.value = time; u.uRot.value += dt * 0.00012; if (dt <= 0) return false;
    if (fade < 1) { fade = Math.min(1, fade + Math.min(dt, 0.05) * speed); mix(fade); }
    else if (stage === 1) { if (bit(dt)) { show(T, 0); speed = 1.4; live(plan); derive(); /* ufuk rengi hazır tablodan gelir: ekran kartından geri okumak bütün kareleri bekletir */ if (plan.mist) { fogC.setRGB(plan.mist[0], plan.mist[1], plan.mist[2]); u.uGround.value.copy(fogC); } else fogFromSky(); plan = null; stage = 2; return true; } }
    else if (stage === 2) { begin(panoA === shown ? panoB : panoA, stepsFull, 0.005, 110, 480, 6); stage = 3; }
    else if (stage === 3) { if (bit(dt)) { was = now; show(T, 0); speed = 0.8; stage = 0; } }
    else if (dt < 0.1) base += (dt - base) * 0.06;
    return false;
  }

  /* Ufuk rengi: sis ve parçacıklar için (küpten okunur) */
  const fogC = new THREE.Color(0.6, 0.7, 0.8);
  let probeRT = null, mProbe = null;
  function probe() {
    if (!probeRT) {
      probeRT = new THREE.WebGLRenderTarget(4, 1, { type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
      mProbe = mat('varying vec2 vUv; uniform samplerCube uEnv; void main() { float a = floor(vUv.x * 4.0) * 1.5707963; gl_FragColor = textureLod(uEnv, normalize(vec3(cos(a), 0.10, sin(a))), 4.0); }', { uEnv: { value: envRT.texture } });
    }
    pass(mProbe, probeRT);
  }
  const px = new Float32Array(16);
  function fogSet() { let r = 0, g = 0, b = 0; for (let i = 0; i < 4; i++) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; } if (r + g + b > 0) fogC.setRGB(r / 4, g / 4, b / 4); mDome.uniforms.uGround.value.copy(fogC); }
  function fogFromSky() {
    probe(); if (Gfx.dry) return;
    try { R.readRenderTargetPixels(probeRT, 0, 0, 4, 1, px); } catch (e) { return; }
    R.setRenderTarget(null); fogSet();
  }
  return {
    init, bake, bakeNoise, rebake, update, transmit, st, sunDir, fogC,
    eclipse(k) { if (mDome) mDome.uniforms.uEc.value = k; },
    flash(k) { if (mDome) mDome.uniforms.uFlashL.value = k; },
    get busy() { return stage === 1 || stage === 2 || fade < 1; }, get baking() { return stage > 0; }, get info() { return { stage, fade, area, top, low, base, rate, run, ty, h: T ? T.height : 0, w: T ? T.width : 0 }; },
    get cl() { return mCloud && CL; }, get dome() { return dome; }, get env() { return envRT.texture; }, get irr() { return irrRT.texture; }, get noise() { return noise3.texture; }, get pano() { return shown.texture; }
  };
})();
