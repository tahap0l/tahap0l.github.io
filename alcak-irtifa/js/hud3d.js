'use strict';
/* Üç boyutlu göstergeler: maket şehir radarı, asılı duyuru levhası, dünyada duran puan yazıları, hedef kafesleri, hız kadranı,
   pusula halkası ve kenar okları. Hepsi tek sahnede, son görüntünün üstüne kendi kenar yumuşatmasıyla çizilir */

const Hud3D = (() => {
  const D = 10, HH = D * Math.tan(15 * DEG), RG = 1300;                       // gösterge düzlemi: kameradan 10 birim ötede
  const hex = (h) => new THREE.Color().setRGB((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255);
  const YEL = hex(0xffc914), INK = hex(0x15181c), RED = hex(0xff4a3a), SKY = hex(0x7fd4e8), LINE = hex(0xf4f1e8), ORA = hex(0xffa03a), GRN = hex(0xb6ec4e), DYEL = hex(0x5c4300), WHITE = hex(0xffffff);
  let scene = null, rt = null, blit = null, W = 1, H = 1, U = 1, T = 0, vis = false, bad = false, built = false;
  const uP = { value: new THREE.Matrix4() }, uT = { value: 0 }, _v = new THREE.Vector3(), _w = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _c = new THREE.Color(), _sz = new THREE.Vector2(), Z = new THREE.Vector3(0, 0, -1), YU = new THREE.Vector3(0, 1, 0), ZP = new THREE.Vector3(0, 0, 1);

  /* ---------------- malzemeler ----------------
     HUD tanımlı olanlar kendi kamerasıyla ekrana kilitlidir; ötekiler oyunun kamerasıyla dünyada durur. Derinlik iki dilime ayrılır */
  const VS = `
    #ifdef HUD
      uniform mat4 uP; vec4 mvOf(vec4 p) { return modelMatrix * p; } vec3 nrOf(vec3 n) { return mat3(modelMatrix) * n; } vec4 clipOf(vec4 v) { vec4 c = uP * v; c.z = c.z * 0.1 - 0.9 * c.w; return c; }
    #else
      vec4 mvOf(vec4 p) { return modelViewMatrix * p; } vec3 nrOf(vec3 n) { return mat3(modelViewMatrix) * n; } vec4 clipOf(vec4 v) { vec4 c = projectionMatrix * v; c.z = c.z * 0.45 + 0.55 * c.w; return c; }
    #endif
    varying vec3 vN, vV; uniform float uT;`;
  const FS = `
    varying vec3 vN, vV; uniform float uT;
    vec3 lit(vec3 c, float sp) { vec3 n = normalize(vN), v = normalize(vV), L = vec3(-0.36, 0.76, 0.54); if (!gl_FrontFacing) n = -n; float d = max(dot(n, L), 0.0), s = pow(max(dot(n, normalize(L + v)), 0.0), 36.0), f = pow(clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0), 3.0); return c * (0.5 + 0.92 * d) + vec3(1.0, 0.97, 0.9) * (s * sp + f * 0.14 * sp); }`;
  function mat(vs, fs, u, o) {
    o = o || {}; const d = Object.assign({}, o.def); if (!o.world) d.HUD = 1;
    return new THREE.ShaderMaterial({ uniforms: Object.assign({ uP, uT }, u), vertexShader: VS + vs, fragmentShader: FS + fs, defines: d, transparent: !!o.tr, depthWrite: !o.tr, side: o.side || THREE.FrontSide, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  }
  const val = (v) => ({ value: v });
  function solid(col, o) {
    o = o || {}; return mat(`
      uniform vec3 uC; varying vec3 vC;
      void main() {
        vec4 p = vec4(position, 1.0); vec3 n = normal; vC = uC;
        #ifdef USE_INSTANCING
          mat3 im = mat3(instanceMatrix); n /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])) + 1e-9; n = im * n; p = instanceMatrix * p;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC *= instanceColor;
        #endif
        vN = nrOf(n); vec4 mv = mvOf(p); vV = -mv.xyz; gl_Position = clipOf(mv);
      }`, 'uniform float uA, uS, uG; varying vec3 vC; void main() { vec3 c = mix(lit(vC, uS), vC, uG); gl_FragColor = vec4(min(c, 1.0) * uA, uA); }', { uC: val(col || WHITE), uA: val(o.a === undefined ? 1 : o.a), uS: val(o.sp === undefined ? 0.35 : o.sp), uG: val(o.glow || 0) }, o);
  }
  function glyphMat(face, side, o) {
    return mat(`
      attribute vec3 aI; uniform float uAt, uOut; varying float vS, vY, vX;
      void main() {
        vec3 p = position, n = normal; float k = clamp((uAt - aI.x * 0.035) / 0.5, 0.0, 1.0), q = k - 1.0, e = 1.0 + 2.9 * q * q * q + 1.9 * q * q, o = clamp((uOut - aI.x * 0.015) / 0.3, 0.0, 1.0); o *= o;
        float a = (1.0 - e) * 2.3 - o * 1.8, s = sin(a), c = cos(a); p.x -= aI.y; p.y -= 0.5; p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c); n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
        p.y += 0.5; p.z += (1.0 - e) * 2.2; p.x += aI.y; if (k <= 0.0 || o >= 1.0) p = vec3(0.0); vS = aI.z; vY = position.y; vX = position.x;
        vN = nrOf(n); vec4 mv = mvOf(vec4(p, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv);
      }`, `
      uniform vec3 uFace, uSide; uniform float uA, uGl; varying float vS, vY, vX;
      void main() { float sd = step(0.5, vS); vec3 c = lit(mix(uFace * (0.88 + 0.16 * vY), uSide, sd), 0.5); c += (1.0 - sd) * smoothstep(0.5, 0.0, abs(vX * 0.5 + vY * 0.4 - uGl)) * 0.4; gl_FragColor = vec4(min(c, 1.0) * uA, uA); }`,
      { uFace: val(face), uSide: val(side), uAt: val(99), uOut: val(0), uA: val(1), uGl: val(99) }, o);
  }

  /* ---------------- kabartma yazı ---------------- */
  const halves = new Map(), texts = new Map(), EMPTY = new THREE.BufferGeometry();
  /* Bir harfin görünen üçgenleri (arka yüz atılır); büyük harf yüksekliği 1 olacak biçimde ölçeklenir */
  function half(ch, depth, bevel, font) {
    const key = ch + depth + '|' + bevel + (font || 'S'); let r = halves.get(key); if (r) return r; const CAP = Text3D.cap(font || 'S'), q = Text3D.glyph(ch, depth * CAP, bevel * CAP, font); r = { adv: q.adv / CAP, n: 0 };
    if (q.geo) {
      const P = q.geo.attributes.position.array, N = q.geo.attributes.normal.array, sd = new Uint8Array(P.length / 3), keep = []; for (const g of q.geo.groups) sd.fill(g.materialIndex, g.start, g.start + g.count);
      for (let i = 0; i < sd.length; i += 3) if (N[i * 3 + 2] > -0.9) keep.push(i); r.n = keep.length * 3; r.p = new Float32Array(r.n * 3); r.m = new Float32Array(r.n * 3); r.s = new Uint8Array(r.n); let o = 0;
      for (const i of keep) for (let k = 0; k < 3; k++, o++) { for (let a = 0; a < 3; a++) { r.p[o * 3 + a] = P[(i + k) * 3 + a] / CAP; r.m[o * 3 + a] = N[(i + k) * 3 + a]; } r.s[o] = sd[i + k] && Math.abs(N[(i + k) * 3 + 2]) < 0.25 ? 1 : 0; }
    }
    halves.set(key, r); return r;
  }
  function textGeo(s, depth, bevel, font) {
    const key = s + '|' + depth + '|' + bevel + (font || 'S'); let r = texts.get(key); if (r) { texts.delete(key); texts.set(key, r); return r; }
    const L = [...s].map(c => half(c, depth, bevel, font)), w = L.reduce((a, q) => a + q.adv, 0), n = L.reduce((a, q) => a + q.n, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Float32Array(n * 3); let x = -w / 2, o = 0;
    L.forEach((q, i) => { for (let k = 0; k < q.n; k++, o++) { P[o * 3] = q.p[k * 3] + x; P[o * 3 + 1] = q.p[k * 3 + 1]; P[o * 3 + 2] = q.p[k * 3 + 2]; N[o * 3] = q.m[k * 3]; N[o * 3 + 1] = q.m[k * 3 + 1]; N[o * 3 + 2] = q.m[k * 3 + 2]; I[o * 3] = i; I[o * 3 + 1] = x + q.adv / 2; I[o * 3 + 2] = q.s[k]; } x += q.adv; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aI', new THREE.BufferAttribute(I, 3)); r = { g, w }; texts.set(key, r);
    if (texts.size > 90) { const k = texts.keys().next().value; texts.get(k).g.dispose(); texts.delete(k); } return r;
  }
  function mesh(g, m, p, ord) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = ord || 0; if (p) p.add(o); return o; }
  function inst(g, m, n, p, ord) { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.renderOrder = ord || 0; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.setColorAt(0, WHITE); o.instanceColor.setUsage(THREE.DynamicDrawUsage); o.count = 0; if (p) p.add(o); return o; }
  function put(o, x, y, z, sx, sy, sz, col, q) { if (o.count >= o.instanceMatrix.count) return; _m.compose(_v.set(x, y, z), q || _q2.identity(), _s.set(sx, sy, sz)); o.setMatrixAt(o.count, _m); o.setColorAt(o.count, col); o.count++; }
  const flush = (o) => { o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; };
  /* Hanesi değişince o hanesi dönen sayı; harfler gerektikçe eklenir */
  class Num {
    constructor(m, spin, ord) { this.g = new THREE.Group(); this.m = m; this.spin = spin; this.ord = ord || 0; this.c = []; this.str = null; this.w = 0; this.f = 'N'; }
    look(m, f) { if (m !== this.m) { this.m = m; for (const o of this.c) o.m.material = m; } if (f !== this.f) { this.f = f; this.str = null; for (const o of this.c) o.ch = ''; } }
    set(str, al) {
      const id = str + al; if (id === this.str) return; this.str = id; const F = this.f, dp = 0.28, bv = 0.02, L = [...str], A = L.map(c => half(c >= '0' && c <= '9' && F === 'N' ? '0' : c, dp, bv, F).adv), w = A.reduce((a, b) => a + b, 0); this.w = w; let x = al === 'r' ? 0 : al === 'l' ? w : w / 2;
      while (this.c.length < L.length) this.c.push({ m: mesh(EMPTY, this.m, this.g, this.ord), ch: '', s: 0 });
      for (let i = 0; i < this.c.length; i++) { const o = this.c[i], j = L.length - 1 - i; if (j < 0) { o.m.visible = false; o.ch = ''; continue; } x -= A[j]; o.m.visible = L[j] !== ' '; o.m.position.x = x + A[j] / 2; if (o.ch !== L[j]) { o.m.geometry = textGeo(L[j], dp, bv, F).g; if (this.spin && o.ch) o.s = 1; o.ch = L[j]; } }
    }
    tick(dt) { for (const o of this.c) if (o.s > 0) { o.s = Math.max(0, o.s - dt * 4); const a = o.s * o.s * 2.8; o.m.rotation.x = -a; o.m.position.y = 0.5 - Math.cos(a) * 0.5; o.m.position.z = Math.sin(a) * 0.5; } }
  }

  /* Bakış ışınına dönük duruş: köşedeki parça perspektiften yamulmaz */
  function face(o, rx, ry, rz) { _v.copy(o.position).multiplyScalar(-1).normalize(); _q.setFromUnitVectors(ZP, _v); o.quaternion.copy(_q).multiply(_q2.setFromEuler(_e.set(rx, ry, rz, 'YXZ'))); }
  /* Ekrandaki (x, y) pikseline yerleştir; s: çizim birimi başına piksel */
  function place(o, x, y, s, z) { o.position.set((x - W / 2) * U, (H / 2 - y) * U, -D + (z || 0) * U); o.scale.setScalar((s || 1) * U); }

  /* ---------------- maket radar ---------------- */
  const uQ = { value: new THREE.Vector4(0, 0, 0, -1) }, uSc = { value: 1 / RG }, uMap = { value: null }, uN = { value: 0 }, MX0 = -1810, MZ0 = -1810, MC = 23, MW = 288, MH = 208, alt = (h) => 0.62 * (1 - Math.exp(-Math.max(h, 0) / 400));
  const RGL = `
    uniform vec4 uQ; uniform float uSc;
    vec2 toL(vec2 w) { vec2 d = w - uQ.xy; return vec2(d.y * uQ.z - d.x * uQ.w, -d.x * uQ.z - d.y * uQ.w) * uSc; }
    vec2 toW(vec2 l) { float u = l.x / uSc, v = -l.y / uSc; return uQ.xy + vec2(uQ.z * v - uQ.w * u, uQ.z * u + uQ.w * v); }
    float alt(float h) { return 0.62 * (1.0 - exp(-max(h, 0.0) / 400.0)); }
    vec4 mapAt(sampler2D t, vec2 w) { return texture2D(t, (w - vec2(${MX0}.0, ${MZ0}.0)) / vec2(${MC * MW}.0, ${MC * MH}.0)); }`;
  let rad = null, rose = null, sea = null, blds = null, cubes = null, dias = null, stalks = null, me = null, cone = null, track = null, trackKey = null, bKey = null, mapKey = '', mapRow = -1, mapData = null, bT = 0, mapTex = null; const labels = [], asks = [];
  function buildRadar() {
    rad = new THREE.Group(); scene.add(rad); rose = new THREE.Group(); rad.add(rose);
    mapData = new Uint16Array(MW * MH * 4); mapTex = new THREE.DataTexture(mapData, MW, MH, THREE.RGBAFormat, THREE.HalfFloatType); mapTex.minFilter = mapTex.magFilter = THREE.LinearFilter; mapTex.wrapS = mapTex.wrapT = THREE.ClampToEdgeWrapping; mapTex.needsUpdate = true; uMap.value = mapTex;
    /* gövde ve sarı halka */
    const dk = solid(INK, { sp: 0.5 }), b = mesh(new THREE.LatheGeometry([[0, -0.16], [0.98, -0.16], [1.12, -0.1], [1.14, -0.02], [1.1, 0.025], [1.02, 0.025], [1.005, -0.012], [0, -0.012]].map(p => new THREE.Vector2(p[0], p[1])), 72), dk, rad); b.renderOrder = -2;
    mesh(new THREE.TorusGeometry(1.075, 0.022, 8, 84).rotateX(Math.PI / 2).translate(0, 0.028, 0), solid(YEL, { sp: 0.5 }), rad);
    const tk = inst(new THREE.BoxGeometry(1, 1, 1), solid(WHITE), 36, rose); for (let i = 0; i < 36; i++) { const a = i * 10 * DEG, big = i % 3 === 0; _q.setFromAxisAngle(YU, -a); put(tk, Math.sin(a) * 1.045, 0.035, -Math.cos(a) * 1.045, big ? 0.02 : 0.011, 0.02, big ? 0.05 : 0.03, i % 9 === 0 ? YEL : LINE, _q); } flush(tk);
    const lm = glyphMat(YEL, INK); lm.uniforms.uSide.value = DYEL; ['K', 'D', 'G', 'B'].forEach((s, i) => { const m = mesh(textGeo(s, 0.3, 0.03).g, i ? glyphMat(LINE, INK) : lm, rad, 1); m.scale.setScalar(i ? 0.13 : 0.19); labels.push({ m, a: i * Math.PI / 2 }); });
    for (let i = 0; i < 6; i++) { const m = mesh(textGeo('?', 0.3, 0.03).g, glyphMat(YEL, INK), rad, 1); m.scale.setScalar(0.2); m.rotation.set(-0.5, 0, 0); m.visible = false; asks.push(m); }      // keşif defterinin yakındaki yerleri
    /* deniz, ada ve sokaklar: yüksekliği haritadan okuyan kutupsal ızgara */
    const NR = 34, NA = 84, P = [], N = [], I = []; for (let i = 0; i <= NR; i++) for (let k = 0; k <= NA; k++) { const r = i / NR, a = k / NA * TAU; P.push(Math.cos(a) * r, 0, Math.sin(a) * r); N.push(0, 1, 0); } for (let i = 0; i < NR; i++) for (let k = 0; k < NA; k++) { const a = i * (NA + 1) + k, c = a + NA + 1; I.push(a, a + 1, c, c, a + 1, c + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    sea = mesh(g, mat(RGL + `
      uniform sampler2D uMap; varying vec2 vL, vW; varying float vH;
      void main() { vec2 l = position.xz, w = toW(l); vec4 m = mapAt(uMap, w); float e = 0.028, hx = alt(mapAt(uMap, toW(l + vec2(e, 0.0))).r) - alt(mapAt(uMap, toW(l - vec2(e, 0.0))).r), hz = alt(mapAt(uMap, toW(l + vec2(0.0, e))).r) - alt(mapAt(uMap, toW(l - vec2(0.0, e))).r);
        vL = l; vW = w; vH = m.r; vN = nrOf(normalize(vec3(-hx / (2.0 * e), 1.0, -hz / (2.0 * e)))); vec4 mv = mvOf(vec4(l.x, alt(m.r) + smoothstep(0.35, 0.65, m.g) * 0.012, l.y, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }`, RGL + `
      uniform sampler2D uMap; uniform float uN; varying vec2 vL, vW; varying float vH;
      void main() {
        vec4 m = mapAt(uMap, vW); float r = length(vL), land = smoothstep(0.42, 0.58, m.g), px = fwidth(vW.x) + fwidth(vW.y);
        vec3 wat = vec3(0.045, 0.13, 0.19), c = mix(vec3(0.24, 0.33, 0.25), vec3(0.60, 0.60, 0.56), smoothstep(60.0, 420.0, vH));
        vec2 q = abs(fract((vW + 1440.0) / 120.0 + 0.5) - 0.5) * 120.0; float city = step(max(abs(vW.x), abs(vW.y)), 1452.0), rd = 1.0 - smoothstep(11.0, 12.0 + px, min(q.x, q.y));
        c = mix(c, mix(vec3(0.36, 0.40, 0.42), vec3(0.13, 0.15, 0.18), rd), city); c = mix(c, vec3(0.93, 0.78, 0.32), smoothstep(0.25, 0.7, m.b) * (1.0 - city));
        float rw = step(abs(vW.x - 480.0), 30.0) * step(abs(vW.y - 2230.0), 440.0); c = mix(c, vec3(0.42, 0.80, 0.95), rw);
        c = lit(mix(wat, c * (1.0 - 0.45 * uN), land), 0.12); float cr = min(abs(r - 0.3333), abs(r - 0.6667)); c += vec3(0.10, 0.22, 0.26) * (1.0 - smoothstep(0.0, 0.012, cr)) * (1.0 - land * 0.7);
        float sw = fract(atan(vL.x, vL.y) / 6.28318 + uT * 0.17); c += vec3(0.16, 0.42, 0.46) * pow(sw, 9.0) * 0.75; c *= smoothstep(1.02, 0.93, r) * 0.5 + 0.5; gl_FragColor = vec4(min(c, 1.0), 1.0);
      }`, { uQ, uSc, uMap, uN }, {}), rad, -1);
    /* binalar */
    const bx = new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0), ig = new THREE.InstancedBufferGeometry(); ig.setAttribute('position', bx.attributes.position); ig.setAttribute('normal', bx.attributes.normal); { const J = []; for (const f of [0, 1, 2, 4, 5]) for (let k = 0; k < 6; k++) J.push(bx.index.array[f * 6 + k]); ig.setIndex(J); } ig.instanceCount = 0;
    blds = mesh(ig, mat(RGL + `
      attribute vec4 iA, iB; varying vec2 vL; varying vec4 vB; varying float vY, vT;
      void main() { vec2 c = toL(iA.xy), l = toL(iA.xy + position.xz * iA.zw); float on = step(dot(c, c), 1.2), y = 0.012 + alt(iB.x * iB.y) * position.y; vL = l; vB = iB; vY = position.y * iB.x; vT = normal.y;
        vec3 n = vec3(normal.z * uQ.z - normal.x * uQ.w, normal.y, -normal.x * uQ.z - normal.z * uQ.w); vN = nrOf(n); vec4 mv = mvOf(vec4(vec3(l.x, y, l.y) * on, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }`, `
      uniform float uN; varying vec2 vL; varying vec4 vB; varying float vY, vT;
      void main() { if (dot(vL, vL) > 0.99) discard; vec3 c = mix(vec3(0.40, 0.46, 0.52), vec3(0.70, 0.80, 0.88), clamp(vB.x / 260.0, 0.0, 1.0)) * (0.88 + 0.24 * vB.z); c = mix(c, vec3(1.0, 0.27, 0.2) * (0.75 + 0.35 * sin(uT * 5.0)), vB.w); float tp = step(0.5, vT);
        c = lit(c * mix(1.0 - 0.35 * uN, 1.0 - 0.6 * uN, tp), 0.2); c += (1.0 - tp) * uN * vec3(0.9, 0.62, 0.26) * step(0.45, fract(vY / 14.0)) * 0.55 * step(0.25, vB.z); gl_FragColor = vec4(min(c, 1.0), 1.0); }`, { uQ, uSc, uN }, {}), rad);
    cubes = inst(new THREE.BoxGeometry(1, 1, 1), solid(WHITE, { glow: 0.35 }), 110, rad, 1); dias = inst(new THREE.OctahedronGeometry(1), solid(WHITE, { glow: 0.25 }), 110, rad, 1); stalks = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), solid(WHITE, { glow: 0.6, a: 0.75, tr: true }), 80, rad, 2);
    me = mesh(dart(), solid(WHITE, { sp: 0.6 }), rad, 3); { const s = new THREE.BufferGeometry(), V = [0, 0, 0], X = []; for (let i = 0; i <= 14; i++) { const a = (i / 14 - 0.5) * 1.05; V.push(Math.sin(a) * 0.97, 0, -Math.cos(a) * 0.97); if (i) X.push(0, i + 1, i); } s.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); s.setAttribute('normal', new THREE.Float32BufferAttribute(V.map((q, i) => (i % 3 === 1 ? 1 : 0)), 3)); s.setIndex(X); cone = mesh(s, mat('varying float vR; void main() { vR = length(position.xz); vN = vec3(0.0, 0.0, 1.0); vec4 mv = mvOf(vec4(position.x, 0.03, position.z, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', 'varying float vR; void main() { float a = 0.3 * (1.0 - vR); gl_FragColor = vec4(vec3(1.0, 0.86, 0.4) * a, a * 0.35); }', {}, { tr: true, side: THREE.DoubleSide }), rad, 2); }
    track = mesh(EMPTY, mat(RGL + `
      attribute vec3 aN; uniform float uWd; varying float vE;
      void main() { vec2 l = toL(position.xz), n = normalize(toL(position.xz + aN.xy) - l); vec2 q = l + n * aN.z * uWd; vE = aN.z; vN = nrOf(vec3(0.0, 1.0, 0.0)); vec4 mv = mvOf(vec4(q.x, alt(position.y) + 0.035, q.y, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }`, 'varying float vE; void main() { vec3 c = mix(vec3(0.12, 0.13, 0.15), vec3(1.0, 0.79, 0.08), smoothstep(0.62, 0.72, abs(vE))); gl_FragColor = vec4(c, 1.0); }', { uQ, uSc, uWd: val(0.03) }, { side: THREE.DoubleSide }), rad, 0); track.visible = false;
  }
  /* Ok başı: burnu -Z'ye bakar */
  function dart() {
    const n = [0, 0, -1], l = [-0.72, -0.1, 0.72], r = [0.72, -0.1, 0.72], t = [0, 0.36, 0.42], b = [0, -0.02, 0.36], F = [n, l, t, n, t, r, l, b, t, t, b, r, n, b, l, n, r, b], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(F.flat(), 3)); g.computeVertexNormals(); return g;
  }
  /* Haritanın bir dilimini doldur (menüde ve uçuşun başında kare kare) */
  function mapFill(rows) {
    if (mapRow < 0) return; const F = THREE.DataUtils.toHalfFloat, one = F(1); for (let n = 0; n < rows && mapRow < MH; n++, mapRow++) for (let i = 0; i < MW; i++) { const x = MX0 + (i + 0.5) * MC, z = MZ0 + (mapRow + 0.5) * MC, h = City.groundY(x, z), o = (mapRow * MW + i) * 4, land = h > WATER_Y + 0.2; mapData[o] = F(land ? Math.max(0, h) : 0); mapData[o + 1] = land ? one : 0; mapData[o + 2] = 0; mapData[o + 3] = one; }
    if (mapRow >= MH) { mapRow = -1; const p = typeof Terrain !== 'undefined' && Terrain.main; if (p) for (let i = 0; i < p.n; i++) { const u = (p.x[i] - MX0) / MC - 0.5, v = (p.z[i] - MZ0) / MC - 0.5; for (let a = Math.floor(u); a <= Math.floor(u) + 1; a++) for (let b = Math.floor(v); b <= Math.floor(v) + 1; b++) if (a >= 0 && a < MW && b >= 0 && b < MH) { const o = (b * MW + a) * 4 + 2, k = Math.max(0, 1 - Math.hypot(a - u, b - v)); mapData[o] = Math.max(mapData[o], F(k)); } } mapTex.needsUpdate = true; }
  }
  function cityRow() {
    const L = City.buildings, k = City.sectorIdx + '|' + L.length + '|' + (L[0] ? L[0].x0 : 0) + '|' + City.riverI; if (k !== mapKey) { mapKey = k; mapRow = 0; }
    if (bKey !== k) {
      bKey = k; const n = L.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4); L.forEach((b, i) => { A[i * 4] = (b.x0 + b.x1) / 2; A[i * 4 + 1] = (b.z0 + b.z1) / 2; A[i * 4 + 2] = (b.x1 - b.x0) / 2; A[i * 4 + 3] = (b.z1 - b.z0) / 2; B[i * 4] = b.h; B[i * 4 + 1] = b.alive ? 1 : 0.06; B[i * 4 + 2] = (i * 0.61803) % 1; B[i * 4 + 3] = b.hq && b.alive ? 1 : 0; });
      const g = blds.geometry; for (const a of ['iA', 'iB']) if (g.attributes[a]) g.deleteAttribute(a); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = n; g._maxInstanceCount = n; bT = 0; return;
    }
    const at = blds.geometry.attributes.iB; if (!at) return; let ch = false; const B = at.array; for (let i = 0; i < L.length; i++) { const b = L[i], v = b.alive ? 1 : 0.06, q = b.hq && b.alive ? 1 : 0; if (Math.abs(B[i * 4 + 1] - v) > 1e-3) { B[i * 4 + 1] = Math.max(v, B[i * 4 + 1] - 0.12); ch = true; } if (B[i * 4 + 3] !== q) { B[i * 4 + 3] = q; ch = true; } } if (ch) at.needsUpdate = true;
  }
  function trackGeo(p) {
    const n = p.n, st = Math.max(1, Math.floor(n / 420)), P = [], A = [], I = [], cl = p.closed !== false; let c = 0; for (let i = 0; i < n; i += st) { for (const s of [-1, 1]) { P.push(p.x[i], p.y ? Math.max(0, p.y[i]) : 0, p.z[i]); A.push(-p.tz[i] * 60, p.tx[i] * 60, s); } c++; }
    for (let i = 0; i < (cl ? c : c - 1); i++) { const a = i * 2, b = ((i + 1) % c) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aN', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); return g;
  }
  let CX = 0, CZ = 0, FX = 0, FZ = -1, SC = 1 / RG, LX = 0, LZ = 0;
  /* Dünya noktası → maket; edge: menzil dışındaysa kenara çek */
  function loc(x, z, edge) { const dx = x - CX, dz = z - CZ; LX = (dz * FX - dx * FZ) * SC; LZ = -(dx * FX + dz * FZ) * SC; const l = Math.hypot(LX, LZ); if (l > 0.965) { if (!edge) return false; LX *= 0.965 / l; LZ *= 0.965 / l; } return true; }
  function pin(x, y, z, r, col, kind, edge, stalk) { if (!loc(x, z, edge)) return; const h = 0.02 + alt(y); if (stalk && h > 0.06) put(stalks, LX, 0.02, LZ, 0.009, h - 0.02, 0.009, col); if (kind) { _q.setFromAxisAngle(YU, T * 2.2); put(dias, LX, h + r * 0.7, LZ, r * 0.72, r, r * 0.72, col, _q); } else put(cubes, LX, h + r * 0.5, LZ, r, r, r, col); }
  function radar(cx, cy, R, race) {
    if (!rad) buildRadar(); const P = Player; rad.visible = true; place(rad, cx, cy, R); const mx = race ? 0 : clamp(-P.rollDeg / 60, -1, 1); face(rad, 0.8, 0, -mx * 0.07); if ((bT -= 1) <= 0) { bT = 24; cityRow(); } mapFill(6);
    if (race) { const p = Race.R.path; if (trackKey !== p) { trackKey = p; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.n; i++) { x0 = Math.min(x0, p.x[i]); x1 = Math.max(x1, p.x[i]); z0 = Math.min(z0, p.z[i]); z1 = Math.max(z1, p.z[i]); } track.userData = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, s: 1.72 / Math.hypot(x1 - x0, z1 - z0) }; if (track.geometry !== EMPTY) track.geometry.dispose(); track.geometry = trackGeo(p); } const u = track.userData, a = Math.sin(T * 0.25) * 0.22; CX = u.x; CZ = u.z; SC = u.s; FX = Math.sin(a); FZ = -Math.cos(a); }
    else { const l = Math.hypot(P.fx, P.fz) || 1; FX = P.fx / l; FZ = P.fz / l; CX = P.x; CZ = P.z; SC = 1 / RG; }
    track.visible = !!race; uQ.value.set(CX, CZ, FX, FZ); uSc.value = SC; uN.value = Sky.st.night; const hd = Math.atan2(FX, -FZ); rose.rotation.y = hd; for (const o of labels) { const a = o.a - hd; o.m.position.set(Math.sin(a) * 1.24, 0.02, -Math.cos(a) * 1.24); o.m.rotation.set(-0.5, 0, 0); }
    cubes.count = dias.count = stalks.count = 0;
    if (race) { for (const c of Race.R.cars) { if (c.off) continue; _c.set(c.hex); _c.setRGB(Math.pow(_c.r, 0.4545), Math.pow(_c.g, 0.4545), Math.pow(_c.b, 0.4545)); pin(c.x, 0, c.z, 0.085, _c, 0, true); } }
    else {
      const E = World.ents; for (let i = 0; i < E.length; i++) { const e = E[i]; if (!e.alive || e.kind === 'pod') continue; if (e.kind === 'oyuncu') pin(e.x, Math.max(0, e.y), e.z, 0.1, _c.set(e.col).convertLinearToSRGB(), e.K.air ? 1 : 0, true, true); else if (e.K.air) pin(e.x, e.y, e.z, e.kind === 'boss' ? 0.11 : e.kind === 'balloon' ? 0.045 : 0.06, RED, 1, e.kind === 'boss', true); else if (e.K.chase) pin(e.x, 0, e.z, 0.075, [RED, YEL, SKY][Polis.side(e)], 0, true, true); else pin(e.x, Math.max(0, e.y), e.z, 0.04, ORA, 0, false); }
      if (!loc(BASE.x, 2230, false) && loc(BASE.x, (BASE.z0 + BASE.z1) / 2, true)) put(cubes, LX, 0.05, LZ, 0.08, 0.08, 0.08, SKY); const m = World.S && World.S.mission; if (m && m.marks) for (const t of m.marks) if (t.alive) pin(t.x, t.y + (t.K ? t.K.h * 0.5 : 0), t.z, 0.085, YEL, 1, true, true); for (const q of Events.dots()) pin(q.x, 0, q.z, 0.05, GRN, 1, false);
    }
    let k = 0; if (!race) for (const q of Defter.dots()) if (k < asks.length && loc(q.x, q.z, false)) { const m = asks[k++]; m.visible = true; m.position.set(LX, 0.03 + alt(Math.max(0, q.y)) + Math.sin(T * 2.4 + k) * 0.012, LZ); } for (; k < asks.length; k++) asks[k].visible = false;
    if (race) { loc(P.x, P.z, true); me.position.set(LX, 0.09 + alt(P.y), LZ); me.rotation.set(0, Math.atan2(-P.fx, -P.fz) - Math.atan2(-FX, -FZ), 0); me.scale.setScalar(0.12); cone.visible = false; }
    else { const h = 0.05 + alt(Math.max(0, P.y)); me.position.set(0, h, 0); _e.set(P.pitchDeg * DEG, 0, P.rollDeg * DEG, 'YXZ'); me.rotation.copy(_e); me.scale.setScalar(0.105); cone.visible = true; if (h > 0.09) put(stalks, 0, 0.02, 0, 0.01, h - 0.03, 0.01, WHITE); }
    me.material.uniforms.uC.value = race ? RED : WHITE; flush(cubes); flush(dias); flush(stalks);
  }

  /* ---------------- asılı duyuru levhası ---------------- */
  const B = { t: -1, out: -1, w: 200, h: 78 }; let sign = null, sTitle = null, sSlab = null, sTex = null, sCv = null, cables = null;
  const TONE = { info: { f: YEL, s: DYEL, bg: hex(0x0d0f12), br: YEL, tx: '#f4f1e8' }, good: { f: INK, s: hex(0x000000), bg: YEL, br: INK, tx: '#111111' }, warn: { f: WHITE, s: hex(0x5a0f0a), bg: hex(0xd8352a), br: WHITE, tx: '#ffffff' } };
  function buildSign() {
    sign = new THREE.Group(); scene.add(sign); const g = new THREE.Group(); sign.add(g); sign.userData.g = g; sCv = makeCanvas(1024, 64); sTex = new THREE.CanvasTexture(sCv); sTex.generateMipmaps = false; sTex.minFilter = THREE.LinearFilter;
    sSlab = mesh(new THREE.BoxGeometry(1, 1, 1), mat('varying vec2 vU; varying float vF; void main() { vU = position.xy; vF = step(0.5, normal.z); vN = nrOf(normal); vec4 mv = mvOf(vec4(position, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', `
      uniform sampler2D uTx; uniform vec4 uSz; uniform vec3 uBg, uBr; varying vec2 vU; varying float vF;
      void main() { vec2 p = vU * uSz.xy, e = uSz.xy * 0.5 - abs(p); float d = min(e.x, e.y); vec3 c = mix(uBr * 0.55, uBg, vF); c = mix(c, uBr, vF * step(d, 2.6)); vec2 q = vec2(p.x / uSz.z + 0.5, (p.y + uSz.y * 0.5 - 9.0) / 24.0); vec4 t = vF * step(0.0, q.y) * step(q.y, 1.0) * step(0.0, q.x) * step(q.x, 1.0) * texture2D(uTx, vec2(q.x, q.y)); c = lit(c, 0.25); c = c * (1.0 - t.a) + t.rgb; gl_FragColor = vec4(min(c, 1.0), 1.0); }`, { uTx: val(sTex), uSz: val(new THREE.Vector4(200, 78, 384, 1)), uBg: val(INK), uBr: val(YEL) }), g);
    sTitle = mesh(EMPTY, glyphMat(YEL, DYEL), g, 1); cables = inst(new THREE.CylinderGeometry(1, 1, 1, 6), solid(hex(0x3a4047)), 2, sign);
  }
  function banner(title, sub, tone) {
    init(); if (W < 2) resize(innerWidth, innerHeight); if (!sign) buildSign(); const k = TONE[tone] || TONE.info, up = title.toLocaleUpperCase('tr'), t = textGeo(up, 0.3, 0.025), small = W < 700, hT = small ? 24 : 32, c = sCv.getContext('2d'); c.clearRect(0, 0, 1024, 64); let fs = 36; c.font = '600 ' + fs + 'px "Barlow Semi Condensed", sans-serif'; let sw = sub ? c.measureText(sub).width : 0; if (sw > 1000) { fs *= 1000 / sw; c.font = '600 ' + fs + 'px "Barlow Semi Condensed", sans-serif'; sw = 1000; } c.fillStyle = k.tx; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sub || '', 512, 34); sTex.needsUpdate = true;
    let tw = t.w * hT, sq = sub ? sw * 0.4 : 0; const lim = W - 60, f = Math.min(1, lim / (Math.max(tw, sq) + 40)); B.f = f; B.w = Math.max(tw, sq) + 40; B.h = sub ? 80 : 58; B.t = 0; B.out = -1; sTitle.geometry = t.g; sTitle.scale.set(hT, hT, hT); sTitle.position.set(0, sub ? 0 : -hT / 2, 5); const u = sTitle.material.uniforms; u.uFace.value = k.f; u.uSide.value = k.s; u.uOut.value = 0;
    sSlab.scale.set(B.w, B.h, 12); sSlab.position.set(0, 0, -1); const v = sSlab.material.uniforms; v.uSz.value.set(B.w, B.h, 409.6, 1); v.uBg.value = k.bg; v.uBr.value = k.br; sign.visible = true;
  }
  function bannerOff() { if (B.t >= 0 && B.out < 0) B.out = 0; }
  function signTick(dt) {
    if (!sign) return; if (B.t < 0) { sign.visible = false; return; } B.t += dt; if (B.out >= 0) { B.out += dt; if (B.out > 0.42) { B.t = -1; sign.visible = false; return; } }
    const t = B.t, P = Player, y0 = W < 700 && H > W ? 212 : 104, inn = 1 - Math.pow(1 - clamp(t / 0.42, 0, 1), 3), o = B.out < 0 ? 0 : Math.pow(B.out / 0.42, 2), sw = Math.exp(-2.4 * t) * Math.cos(t * 8.5) * 0.85 * inn, g = sign.userData.g; place(sign, W / 2, y0, B.f);
    g.rotation.set(-sw - 0.05 - (1 - inn) * 1.5 + o * 1.56, clamp(P.rollDeg / 90, -0.35, 0.35) * 0.5 + Math.sin(T * 1.1) * 0.2, clamp(-P.rollDeg / 90, -0.4, 0.4) * 0.16); g.position.set(0, 0, 0); for (const m of [sSlab, sTitle]) m.position.y = m === sSlab ? -B.h / 2 : -(B.h === 80 ? 46 : B.h / 2 + 16); sTitle.material.uniforms.uAt.value = Math.max(0, t - 0.16); sTitle.material.uniforms.uGl.value = (t - 0.9) * 9 - 4;
    cables.count = 0; for (const s of [-1, 1]) put(cables, s * (B.w / 2 - 22), 150 + (1 - inn + o) * 320, 0, 1.3, 300, 1.3, WHITE); flush(cables);
  }

  /* ---------------- puan yazıları ---------------- */
  const pops = [];
  function popup(x, y, z, text, sub, low) {
    init();
    let p = pops.find(q => q.t < 0); if (!p) { if (pops.length < 14) { p = { g: new THREE.Group(), t: -1 }; p.a = mesh(EMPTY, glyphMat(YEL, INK, { world: true }), p.g); p.b = mesh(EMPTY, glyphMat(LINE, INK, { world: true }), p.g); scene.add(p.g); pops.push(p); } else p = pops.reduce((a, b) => (a.t > b.t ? a : b)); }
    const t = textGeo(text + (low ? ' ×1,5' : ''), 0.36, 0.022, 'N'); p.a.geometry = t.g; p.b.visible = !!sub; if (sub) p.b.geometry = textGeo(sub.toLocaleUpperCase('tr'), 0.3, 0.02, 'N').g; p.x = x; p.y = y; p.z = z; p.t = 0; p.s = Math.random() < 0.5 ? -1 : 1; p.big = parseInt(text.replace(/[^0-9]/g, ''), 10) >= 400 ? 1.45 : 1; const red = text[0] === '−' || text[0] === '-'; p.a.material.uniforms.uFace.value = red ? RED : p.big > 1 ? hex(0xffe27a) : YEL;
  }
  function popTick(dt) {
    const c = Gfx.camera, f = H / (2 * Math.tan(c.fov * DEG / 2)); _r.set(1, 0, 0).applyQuaternion(c.quaternion); _u.set(0, 1, 0).applyQuaternion(c.quaternion); _w.set(0, 0, -1).applyQuaternion(c.quaternion);
    for (const p of pops) {
      if (p.t < 0) { p.g.visible = false; continue; } p.t += dt; if (p.t > 1.6) { p.t = -1; p.g.visible = false; continue; } const d = (p.x - c.position.x) * _w.x + (p.y - c.position.y) * _w.y + (p.z - c.position.z) * _w.z; if (d < 1) { p.g.visible = false; continue; } p.g.visible = true; const k = d / f, u = p.t, e = 1 - Math.pow(1 - clamp(u / 0.5, 0, 1), 3), up = (30 + e * 26 + u * 16) * k;
      p.g.position.set(p.x + _u.x * up, p.y + _u.y * up, p.z + _u.z * up); _q2.setFromAxisAngle(YU, p.s * (0.42 * Math.cos(u * 3.4) + (1 - e) * 2.4)); p.g.quaternion.copy(c.quaternion).multiply(_q2); p.g.scale.setScalar(k * p.big * (0.35 + 0.65 * e + Math.sin(clamp(u / 0.4, 0, 1) * Math.PI) * 0.25)); p.a.scale.setScalar(20); p.a.position.set(0, 0, 0); p.b.scale.setScalar(10); p.b.position.set(0, -15, 2); for (const m of [p.a, p.b]) { m.material.uniforms.uAt.value = u * 1.8; m.material.uniforms.uOut.value = Math.max(0, u - 1.2); }
    }
  }

  /* ---------------- hedef kafesleri, elmaslar, oklar ---------------- */
  let wire = null, wireB = null, wA = null, gems = null, arrows = null, lockG = null, ring = null, nW = 0; const WMAX = 90;
  function buildMarks() {
    const P = [], O = [], N = [], I = [], bx = new THREE.BoxGeometry(2, 2, 2), bp = bx.attributes.position, bn = bx.attributes.normal; for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) for (let a = 0; a < 3; a++) { const s = [sx, sy, sz], n0 = P.length / 3; for (let i = 0; i < bp.count; i++) { const q = [bp.getX(i), bp.getY(i), bp.getZ(i)], p = s.slice(), o = q.slice(); if (q[a] * s[a] > 0) o[a] = s[a]; else { p[a] = s[a] * 0.52; o[a] = 0; } P.push(p[0], p[1], p[2]); O.push(o[0], o[1], o[2]); N.push(bn.getX(i), bn.getY(i), bn.getZ(i)); } for (let i = 0; i < bx.index.count; i++) I.push(n0 + bx.index.getX(i)); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(O, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); wA = {}; for (const k of ['iP', 'iH', 'iK']) { wA[k] = new THREE.InstancedBufferAttribute(new Float32Array(WMAX * 4), 4); wA[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, wA[k]); } g.instanceCount = 0;
    const wm = (w, dark) => mat(`
      attribute vec3 aO; attribute vec4 iP, iH, iK; uniform float uW; varying vec4 vC;
      vec3 ry(vec3 p) { float c = cos(iP.w), s = sin(iP.w); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }
      void main() { vec3 p = position * iH.xyz; vec4 ce = mvOf(vec4(iP.xyz, 1.0)), mv = mvOf(vec4(ry(p + aO * iH.w * uW) + iP.xyz, 1.0)); vN = nrOf(ry(normal)); vV = -mv.xyz; float bk = smoothstep(-0.4, 0.6, (ce.z - mv.z) / (iH.x + 0.001)); vC = vec4(iK.rgb, iK.a * mix(1.0, 0.32, bk)); gl_Position = clipOf(mv); }`, dark ? 'varying vec4 vC; void main() { float a = vC.a * 0.4; gl_FragColor = vec4(vec3(0.0), a); }' : 'varying vec4 vC; void main() { gl_FragColor = vec4(min(mix(lit(vC.rgb, 0.2), vC.rgb, 0.45), 1.0) * vC.a, vC.a); }', { uW: val(w) }, { world: true, tr: true });
    wireB = mesh(g, wm(2.1, true), scene, 1); wire = mesh(g, wm(1, false), scene, 2); gems = inst(new THREE.OctahedronGeometry(1), solid(WHITE, { world: true, sp: 0.6 }), 24, scene, 3); arrows = inst(dart(), solid(WHITE, { sp: 0.6 }), 16, scene, 3);
    lockG = new THREE.Group(); scene.add(lockG); const lm = solid(RED, { world: true, glow: 0.35 }); lockG.userData.r = [1.0, 0.8].map((r, i) => { const m = mesh(new THREE.TorusGeometry(r, 0.045, 6, 4), lm, lockG, 4); return m; }); lockG.visible = false;
    ring = mesh(new THREE.TorusGeometry(1, 0.02, 6, 48).rotateX(Math.PI / 2), solid(SKY, { world: true, glow: 0.5 }), scene, 3); { const c = mesh(new THREE.TorusGeometry(0.25, 0.02, 6, 24).rotateX(Math.PI / 2), ring.material, ring, 3); c.scale.setScalar(1); } ring.visible = false;
  }
  /* x, y, z: hedefin ortası; r: yarı boy (m); th: çizgi kalınlığı (m) */
  function box(x, y, z, r, yaw, col, a, th) { if (!wire || nW >= WMAX) return; const c = typeof col === 'string' ? COLS[col] || YEL : col, i = nW * 4; wA.iP.array.set([x, y, z, yaw], i); wA.iH.array.set([r * 0.92, r * 0.8, r * 0.92, th], i); wA.iK.array.set([c.r, c.g, c.b, a], i); nW++; }
  const COLS = { '#ffc914': YEL, '#ff5a48': RED, '#ffb04a': ORA };
  function gem(x, y, z, s) { if (!gems) return; _q.setFromAxisAngle(YU, T * 2.4); put(gems, x, y + Math.sin(T * 3) * s * 0.35, z, s * 0.72, s, s * 0.72, YEL, _q); }
  function arrow(x, y, vx, vy, vz) { if (!arrows) return; _v.set(vx, vy, clamp(vz * 0.55, -0.6, 0.6)).normalize(); _q.setFromUnitVectors(Z, _v); _q2.setFromAxisAngle(Z, Math.sin(T * 2.2) * 0.35); _q.multiply(_q2); const s = 13 * (1 + 0.1 * Math.sin(T * 6)) * U; put(arrows, (x - W / 2) * U, (H / 2 - y) * U, -D, s, s, s, YEL, _q); }
  function lock(x, y, z, r, on, prog) { if (!lockG) return; lockG.visible = true; lockG.position.set(x, y, z); lockG.quaternion.copy(Gfx.camera.quaternion); lockG.scale.setScalar(r * (on ? 1 + 0.08 * Math.sin(T * 14) : 1)); const R = lockG.userData.r, k = on ? 0 : 1 - prog * 0.7; R[0].rotation.set(k * T * 3.1, k * 1.1 * Math.sin(T * 2), Math.PI / 4 * 0 + (on ? 0 : T * 2)); R[1].rotation.set(k * 1.3 * Math.cos(T * 2.3), k * T * 3.7, on ? T * 1.6 : -T * 2.4); }
  function bomb(x, y, z, r) { if (!ring) return; ring.visible = true; ring.position.set(x, y + 0.6, z); ring.scale.set(r, r, r); ring.rotation.y = T; ring.children[0].scale.setScalar(1 + 0.4 * Math.sin(T * 6)); }

  /* ---------------- hız kadranı, puan, pusula ---------------- */
  let dg = null, bars = null, nSp = null, nTag = null, unitM = null, unitS = '', slab2 = null, nSc = null, comp = null, ptr = null; const NB = 26;
  function buildDial() {
    dg = new THREE.Group(); scene.add(dg); slab2 = mesh(new THREE.BoxGeometry(212, 92, 7), solid(hex(0x0a0c0f), { a: 0.6, tr: true, sp: 0.5 }), dg, 4); slab2.position.z = -14; const fr = mesh(new THREE.BoxGeometry(212, 3, 9), solid(YEL), dg, 5); fr.position.set(0, -47, -14);
    bars = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), solid(WHITE, { sp: 0.3, glow: 0.2 }), NB, dg, 6); nSp = new Num(glyphMat(LINE, hex(0x4a4f57)), false, 6); nTag = new Num(glyphMat(YEL, DYEL), false, 6); unitM = mesh(EMPTY, glyphMat(SKY, hex(0x21424c)), dg, 6); dg.add(nSp.g, nTag.g);
  }
  function dial(sp, unit, k, tag, red) {
    if (!dg) buildDial(); dg.visible = true; place(dg, W - 128, H - 172, 1); face(dg, 0.06, -0.42 + clamp(Player.rollDeg / 90, -1, 1) * 0.1, 0); bars.count = 0; for (let i = 0; i < NB; i++) { const u = i / NB, on = u < k, a = (u - 0.48) * 1.05, h = (6 + 11 * u) * (on ? 1 : 0.8); _q.setFromAxisAngle(YU, a); put(bars, Math.sin(a) * 176, -40, 176 - Math.cos(a) * 176, 5.2, h, on ? 9 : 4, on ? (u > (red || 0.86) ? RED : u > 0.68 ? YEL : LINE) : hex2, _q); } flush(bars);
    nSp.set(String(sp), 'c'); nSp.g.scale.setScalar(35); nSp.g.position.set(-22, 0, 4); const t = tag === undefined ? '' : String(tag); nTag.set(t, 'c'); nTag.g.scale.setScalar(Math.min(24, 62 / Math.max(1, nTag.w))); nTag.g.position.set(68, 5, 4); if (unitS !== unit) { unitS = unit; unitM.geometry = textGeo(unit, 0.3, 0.02, 'N').g; } unitM.scale.setScalar(9); unitM.position.set(-22, -15, 2);
  }
  const hex2 = hex(0x4d535b);
  function score(n) { if (!nSc) { nSc = new Num(glyphMat(LINE, hex(0x3a3f47)), true); scene.add(nSc.g); } nSc.g.visible = true; nSc.set(fmtNum(n), 'r'); place(nSc.g, W - 20, 64, 27); face(nSc.g, 0, -0.42, 0); }
  function buildCompass() {
    const c = makeCanvas(2048, 64), g = c.getContext('2d'); g.fillStyle = 'rgba(10,12,15,.62)'; g.fillRect(0, 0, 2048, 64); g.fillStyle = '#ffc914'; g.fillRect(0, 60, 2048, 4); g.textAlign = 'center'; g.textBaseline = 'middle'; for (let d = 0; d < 360; d += 5) { const x = d / 360 * 2048, b = d % 10 === 0; g.fillStyle = '#f4f1e8'; g.fillRect(x - 1.2, b ? 38 : 46, 2.4, b ? 20 : 12); } g.font = '700 30px "B612 Mono", monospace'; for (let d = 0; d < 360; d += 30) for (const o of [0, 2048]) { g.fillStyle = d % 90 === 0 ? '#ffc914' : '#f4f1e8'; g.fillText(d === 0 ? 'K' : d === 90 ? 'D' : d === 180 ? 'G' : d === 270 ? 'B' : String(d / 10), d / 360 * 2048 + o, 20); }
    const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; comp = new THREE.Group(); scene.add(comp); const r = new THREE.Group(); comp.add(r); comp.userData.r = r; const cy = new THREE.CylinderGeometry(1, 1, 0.2, 96, 1, true);
    const m = (side, a) => mat('varying vec2 vU; void main() { vU = uv; vN = nrOf(normal); vec4 mv = mvOf(vec4(position, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', 'uniform sampler2D uTx; uniform float uA; varying vec2 vU; void main() { vec4 t = texture2D(uTx, vU); float f = abs(normalize(vN).z); float a = t.a * uA * smoothstep(0.02, 0.45, f); gl_FragColor = vec4(t.rgb / max(t.a, 0.01) * a, a); }', { uTx: val(t), uA: val(a) }, { tr: true, side }); t.premultiplyAlpha = false; mesh(cy, m(THREE.BackSide, 0.28), r, 4); mesh(cy, m(THREE.FrontSide, 1), r, 5);
    ptr = mesh(new THREE.ConeGeometry(0.045, 0.1, 4).rotateY(Math.PI / 4), solid(YEL, { sp: 0.6 }), comp, 6); ptr.position.set(0, -0.17, 1.02);
  }
  function compass(R) { if (!comp) buildCompass(); comp.visible = true; place(comp, W / 2, 34 + Ekran.safe.t, R, 46); comp.rotation.set(0.24, 0, clamp(-Player.rollDeg / 90, -1, 1) * 0.1); comp.userData.r.rotation.y = -Player.heading * DEG; ptr.rotation.y = T * 1.5; }

  /* ---------------- serbest yazı, levha, ışık ve sıralama tahtası ----------------
     2B tuvaldeki büyük yazıların yerini alır: her karede baştan çağrılır, çağrılmayan gizlenir. Kenarlara doğru içe döner */
  const pool = [], tmat = new Map(); let nTx = 0, plates = null, trims = null, bulbs = null, rims = null, brd = null; const turn = (x) => -0.42 * clamp((x - W / 2) / (W / 2), -1, 1), css = (c) => { const m = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/.exec(c); return m ? new THREE.Color().setRGB(m[1] / 255, m[2] / 255, m[3] / 255) : hex(parseInt(c.slice(1), 16)); };
  function text(s, x, y, px, col, al, st) {
    let q = pool[nTx++]; if (!q) { q = new Num(null, false, 8); scene.add(q.g); pool.push(q); } let m = tmat.get(col); if (!m) { const c = css(col); m = glyphMat(c, c.clone().multiplyScalar(0.2)); tmat.set(col, m); }
    q.look(m, st ? 'S' : 'N'); q.set(s, al === 'right' ? 'r' : al === 'left' ? 'l' : 'c'); q.g.visible = true; place(q.g, x, y + px / 2, px); face(q.g, 0, turn(x), 0);
  }
  function slabs() { plates = inst(new THREE.BoxGeometry(1, 1, 1), solid(hex(0x0a0c0f), { a: 0.62, tr: true, sp: 0.4 }), 12, scene, -5); plates.material.transparent = false; trims = inst(plates.geometry, solid(YEL), 12, scene, 5); bulbs = inst(new THREE.SphereGeometry(1, 20, 14), solid(WHITE, { sp: 0.9, glow: 0.35 }), 5, scene, 6); rims = inst(new THREE.TorusGeometry(1, 0.16, 8, 28), solid(hex(0x2b3036), { sp: 0.6 }), 5, scene, 6); }
  const _pg = new THREE.Object3D(); function onFace(x, y, z, ry) { place(_pg, x, y, 1); face(_pg, 0, ry, 0); return _w.set(0, 0, z * U).applyQuaternion(_pg.quaternion).add(_pg.position); }
  function plate(x, y, w, h) { if (!plates) slabs(); const cx = x + w / 2, ry = turn(cx); let p = onFace(cx, y + h / 2, -14, ry); put(plates, p.x, p.y, p.z, w * U, h * U, 8 * U, WHITE, _pg.quaternion); p = onFace(cx, y + h, -13, ry); put(trims, p.x, p.y, p.z, w * U, 2.5 * U, 10 * U, WHITE, _pg.quaternion); }
  /* Start ışıkları: yanan küreler */
  function lamps(x, y, n) { if (!plates) slabs(); plate(x - 134, y - 32, 268, 64); for (let i = 0; i < 5; i++) { const on = i < n, p = onFace(x - 100 + i * 50, y, 0, 0); put(bulbs, p.x, p.y, p.z, 17 * U, 17 * U, 17 * U, on ? hex5 : hex4, null); put(rims, p.x, p.y, p.z, 19 * U, 19 * U, 19 * U, WHITE, _pg.quaternion); } }
  const hex4 = hex(0x32120e), hex5 = hex(0xff3820);
  /* Sıralama tahtası: içeriği değişince yeniden çizilen kalın levha */
  function board(x, y, w, h, key, draw) {
    if (!brd) { const c = makeCanvas(512, 1024), t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const g = new THREE.Group(); scene.add(g); brd = { c, t, g, key: '' }; brd.b = mesh(new THREE.BoxGeometry(1, 1, 1), solid(INK, { sp: 0.4 }), g, 4); brd.f = mesh(new THREE.PlaneGeometry(1, 1), mat('varying vec2 vU; void main() { vU = uv; vN = nrOf(normal); vec4 mv = mvOf(vec4(position, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', 'uniform sampler2D uTx; uniform vec2 uSz; varying vec2 vU; void main() { vec4 t = texture2D(uTx, vec2(vU.x * uSz.x, 1.0 - (1.0 - vU.y) * uSz.y)); gl_FragColor = vec4(lit(t.rgb, 0.12) * 1.06, 1.0); }', { uTx: val(t), uSz: val(new THREE.Vector2(1, 1)) }, {}), g, 5); }
    brd.g.visible = true; if (brd.key !== key) { brd.key = key; const g = brd.c.getContext('2d'); g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = '#0d0f12'; g.fillRect(0, 0, w, h); draw(g); brd.t.needsUpdate = true; brd.f.material.uniforms.uSz.value.set(w * 2 / 512, h * 2 / 1024); }
    place(brd.g, x, y, 1); face(brd.g, 0, 0.36 + clamp(-Player.rollDeg / 45, -1, 1) * 0.05, 0); brd.b.scale.set(w + 4, h + 4, 9); brd.b.position.set(w / 2, -h / 2, -5); brd.f.scale.set(w, h, 1); brd.f.position.set(w / 2, -h / 2, 0.2);
  }

  /* ---------------- harita maketi: iğneler, ayakta duran yer adları, oyuncu oku ---------------- */
  let mp = null; const UP = new THREE.Vector3(), TC = new THREE.Vector3();
  function buildMap() {
    const w = { world: true, sp: 0.55 }; mp = { g: new THREE.Group(), cmp: new THREE.Group(), tips: [], names: [], d: 1, yaw: 0, pit: 1, al: 1 }; scene.add(mp.g, mp.cmp);
    /* damla iğne: ucu yerde, başı 1.2 yüksekte */
    mp.pin = inst(new THREE.LatheGeometry([[0, 0], [0.03, 0.03], [0.13, 0.32], [0.25, 0.56], [0.33, 0.72], [0.365, 0.88], [0.33, 1.05], [0.23, 1.17], [0.1, 1.23], [0, 1.24]].map(p => new THREE.Vector2(p[0], p[1])), 28), solid(WHITE, w), 26, mp.g, 2);
    mp.foot = inst(new THREE.TorusGeometry(0.3, 0.05, 6, 28).rotateX(Math.PI / 2), solid(WHITE, { world: true, glow: 0.4 }), 26, mp.g, 1); mp.dot = inst(new THREE.OctahedronGeometry(1), solid(WHITE, { world: true, glow: 0.3 }), 130, mp.g, 1); mp.rod = inst(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), solid(WHITE, { world: true, glow: 0.5 }), 8, mp.g, 2); mp.car = inst(dart(), solid(WHITE, w), 16, mp.g, 3);
    mp.me = mesh(dart(), solid(WHITE, { world: true, sp: 0.7 }), mp.g, 4); mp.sel = new THREE.Group(); mp.g.add(mp.sel); const sm = solid(SKY, { world: true, glow: 0.35 }); mp.r1 = mesh(new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2), sm, mp.sel, 3); mp.r2 = mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 28).rotateX(Math.PI / 2), sm, mp.sel, 3); mp.cn = mesh(new THREE.ConeGeometry(0.55, 1.3, 4).rotateX(Math.PI).translate(0, 0.65, 0), solid(SKY, w), mp.sel, 3);
    mesh(new THREE.TorusGeometry(1, 0.05, 8, 48).rotateX(Math.PI / 2), solid(LINE, { sp: 0.5 }), mp.cmp); mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.06, 40), solid(INK, { a: 0.7, tr: true }), mp.cmp, -1); const n = mesh(dart(), solid(RED, { sp: 0.6 }), mp.cmp, 1); n.scale.set(0.42, 0.6, 0.62); n.position.y = 0.06; mp.k = mesh(textGeo('K', 0.3, 0.03).g, glyphMat(YEL, DYEL), mp.cmp, 2); mp.k.scale.setScalar(0.62); mp.k.position.set(0, 0.1, -1.42);
  }
  const mk = {
    begin(d, yaw, pit, al) {
      if (!mp) buildMap(); mp.g.visible = mp.cmp.visible = al > 0.01; Object.assign(mp, { d, yaw, pit, al, nt: 0, nn: 0 }); for (const o of [mp.pin, mp.foot, mp.dot, mp.rod, mp.car]) o.count = 0; for (const o of mp.tips) o.visible = false; for (const o of mp.names) o.visible = false; mp.me.visible = mp.sel.visible = false;
      place(mp.cmp, W - 54, 66, 27 * al); mp.cmp.rotation.set(pit, -yaw, 0); mp.k.quaternion.copy(mp.cmp.quaternion).invert(); UP.set(0, 1, 0).applyQuaternion(Gfx.camera.quaternion);
    },
    /* Başın yüksekliğini döndürür */
    pin(x, y, z, h, on, label) {
      const i = mp.nt++, s = h * mp.al * (on ? 1.3 : 1), hop = on ? Math.abs(Math.sin(T * 5)) * s * 0.16 : 0, col = on ? hex3 : YEL; put(mp.pin, x, y + hop, z, s, s, s, col); put(mp.foot, x, y + 1, z, s * (1 + hop / s), s, s * (1 + hop / s), YEL); let m = mp.tips[i]; if (!m) { m = mesh(EMPTY, glyphMat(INK, hex(0x000000), { world: true }), mp.g, 5); mp.tips.push(m); }
      m.visible = true; m.geometry = textGeo(label, 0.25, 0.02, 'N').g; m.scale.setScalar(s * 0.42); TC.copy(Gfx.camera.position).sub(_v.set(x, y + s * 0.88, z)).normalize(); m.position.set(x, y + hop + s * 0.88, z).addScaledVector(TC, s * 0.36).addScaledVector(UP, -s * 0.21); m.quaternion.copy(Gfx.camera.quaternion); return y + hop + s * 0.88;
    },
    dot(x, y, z, big) { const s = mp.d * (big ? 0.0095 : 0.0044) * mp.al; _q.setFromAxisAngle(YU, T * 1.6 + x); put(mp.dot, x, y + s, z, s * 0.75, s, s * 0.75, RED, _q); },
    /* Harfler yerde ayakta durur, bakışa doğru hafif yatar */
    place(name, x, y, z) { let m = mp.names[mp.nn++]; if (!m) { m = mesh(EMPTY, glyphMat(YEL, hex(0x2b2000), { world: true }), mp.g, 1); mp.names.push(m); } const t = textGeo(name, 0.26, 0.015), s = clamp(mp.d * 0.03, 26, 260); m.visible = mp.d > 700; m.geometry = t.g; m.material.uniforms.uAt.value = mp.al * 1.6; m.scale.setScalar(s); m.position.set(x, y, z); m.rotation.set(-mp.pit * 0.62, mp.yaw, 0, 'YXZ'); },
    me(P, y0) { const r = mp.d * 0.021 * mp.al, y = Math.max(P.y, y0) + r * 0.35; if (y - y0 > r * 1.2) put(mp.rod, P.x, y0, P.z, r * 0.07, y - y0 - r * 0.1, r * 0.07, WHITE); mp.me.visible = true; mp.me.position.set(P.x, y, P.z); mp.me.rotation.set(P.pitchDeg * DEG, Math.atan2(-P.fx, -P.fz), P.rollDeg * DEG, 'YXZ'); mp.me.scale.setScalar(r); },
    car(x, y, z, fx, fz, h) { const s = mp.d * 0.008 * mp.al; _c.set(h); _c.setRGB(Math.pow(_c.r, 0.4545), Math.pow(_c.g, 0.4545), Math.pow(_c.b, 0.4545)); _q.setFromAxisAngle(YU, Math.atan2(-fx, -fz)); put(mp.car, x, y + s * 0.4, z, s, s, s, _c, _q); },
    pick(x, y, z, cone) { const r = mp.d * 0.018 * mp.al; mp.sel.visible = true; mp.sel.position.set(x, y + 1, z); mp.sel.scale.setScalar(r); mp.r1.scale.setScalar(1 + 0.18 * Math.sin(T * 6)); mp.cn.visible = cone; mp.cn.position.y = 0.7 + Math.abs(Math.sin(T * 3.4)) * 1.1; mp.cn.rotation.y = T * 2; },
    end() { for (const o of [mp.pin, mp.foot, mp.dot, mp.rod, mp.car]) flush(o); }
  };
  const hex3 = hex(0xffe88a);

  /* ---------------- madalya töreni ---------------- */
  let med = null, aw = null; const MC3 = [null, hex(0xc27a44), hex(0xc3cbd2), hex(0xffbe14)], MN3 = ['', 'BRONZ', 'GÜMÜŞ', 'ALTIN'], CNF = 150;
  const metal = (col) => mat('void main() { vN = nrOf(normal); vec4 mv = mvOf(vec4(position, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', 'uniform vec3 uC; void main() { vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n; vec3 r = reflect(-v, n); float a = smoothstep(-0.45, 0.8, r.y), b = smoothstep(0.16, 0.0, abs(r.y - 0.34 - 0.3 * r.x)), d = smoothstep(0.07, 0.0, abs(r.y + 0.24 + 0.35 * r.x)); vec3 c = uC * (0.46 + 0.72 * a) + mix(uC, vec3(1.0), 0.55) * (b * 0.75 + d * 0.3); gl_FragColor = vec4(min(c, 1.0), 1.0); }', { uC: val(col) }, {});
  function buildMedal() {
    med = { g: new THREE.Group(), a: new THREE.Group() }; scene.add(med.g); med.g.add(med.a); med.m = metal(YEL); const V = (a) => a.map(p => new THREE.Vector2(p[0], p[1]));
    mesh(new THREE.LatheGeometry(V([[0, -0.07], [0.8, -0.07], [0.86, -0.13], [0.97, -0.14], [1.03, -0.07], [1.03, 0.07], [0.97, 0.14], [0.86, 0.13], [0.8, 0.07], [0, 0.07]]), 72).rotateX(Math.PI / 2), med.m, med.a); const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.27 : 0.62, a = i / 10 * TAU; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath();
    mesh(new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.045, bevelSegments: 2, steps: 1 }).translate(0, 0, -0.11), med.m, med.a); const nb = new THREE.SphereGeometry(0.034, 8, 6); for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, o = mesh(nb, med.m, med.a); o.position.set(Math.cos(a) * 0.745, Math.sin(a) * 0.745, 0.075); }
    mesh(new THREE.TorusGeometry(0.13, 0.04, 8, 24), med.m, med.a).position.set(0, 1.13, 0); for (const q of [-1, 1]) { const o = new THREE.Group(); o.position.set(0, 1.16, q * 0.03); o.rotation.z = q * 0.3; med.a.add(o); for (const [x, w, c] of [[-0.17, 0.1, INK], [0, 0.24, YEL], [0.17, 0.1, INK]]) { const b = mesh(new THREE.BoxGeometry(w, 3.4, 0.03).translate(0, 1.7, 0), solid(c, { sp: 0.25 }), o); b.position.x = x; } }
    med.ray = mesh(new THREE.PlaneGeometry(9, 9), mat('varying vec2 vP; void main() { vP = position.xy; vN = vec3(0.0, 0.0, 1.0); vec4 mv = mvOf(vec4(position, 1.0)); vV = -mv.xyz; gl_Position = clipOf(mv); }', 'uniform vec3 uC; uniform float uA; varying vec2 vP; void main() { float r = length(vP), a = atan(vP.y, vP.x), k = 0.55 + 0.45 * sin(a * 11.0 + uT * 0.5) * sin(a * 5.0 - uT * 0.34); float g = (exp(-r * 1.1) * 0.9 + k * 0.32 * smoothstep(4.4, 0.6, r)) * uA; gl_FragColor = vec4(uC * g, g * 0.25); }', { uC: val(YEL), uA: val(1) }, { tr: true }), med.g, -3); med.ray.position.z = -2.2;
    med.t1 = mesh(EMPTY, glyphMat(YEL, hex(0x1c1400)), med.g, 3); med.t2 = mesh(EMPTY, glyphMat(GRN, hex(0x142205)), med.g, 3); med.cf = inst(new THREE.PlaneGeometry(1, 1), solid(WHITE, { side: THREE.DoubleSide, glow: 0.3 }), CNF, scene, 6); med.seed = []; for (let i = 0; i < CNF; i++) med.seed.push([Math.random(), Math.random(), Math.random(), Math.random(), Math.random()]);
  }
  function award(m, rec, name) { aw = { m, rec, name, t: 0 }; }
  /* Etkinlik sonunda sağdaki manzaranın önünde: madalya kurdelesinden iner, konfeti yağar */
  function ceremony(dt) {
    if (!aw || bad || !Save.opt.hud3) return; begin(innerWidth, innerHeight); if (!med) buildMedal(); aw.t += dt; const t = aw.t, x0 = W > 760 ? Math.min(470, W * 0.5) : 0, cx = (x0 + W) / 2 + 10, s = Math.min(H * 0.15, (W - x0) * 0.17), wide = W > 900, e = 1 - Math.pow(1 - clamp((t - 0.25) / 1.5, 0, 1), 3); B.t = -1;
    med.g.visible = wide && (aw.m > 0 || aw.rec); med.cf.visible = aw.m > 0 || aw.rec;
    if (med.g.visible) {
      place(med.g, cx, H * 0.4, s); face(med.g, 0, 0, 0); med.a.visible = med.ray.visible = aw.m > 0; if (aw.m) { med.m.uniforms.uC.value = MC3[aw.m]; med.ray.material.uniforms.uC.value = MC3[aw.m]; } med.a.position.y = (1 - e) * 5.2; const sw = Math.exp(-0.9 * Math.max(0, t - 0.9)) * Math.sin(t * 4.2) * 0.22; med.a.rotation.set(0, (1 - e) * 14 + Math.sin(t * 0.85) * 0.62, sw); med.ray.material.uniforms.uA.value = clamp(t - 1, 0, 1) * 0.8;
      const a = aw.m ? MN3[aw.m] + ' MADALYA' : '', u = med.t1.material.uniforms; med.t1.visible = !!a; if (a) { med.t1.geometry = textGeo(a, 0.3, 0.025).g; med.t1.scale.setScalar(0.42); med.t1.position.set(0, -1.78, 0.2); med.t1.rotation.y = Math.sin(t * 0.85) * 0.22; u.uFace.value = MC3[aw.m]; u.uAt.value = t - 1.1; u.uGl.value = (t % 4 - 1.6) * 9; } med.t2.visible = !!aw.rec; if (aw.rec) { med.t2.geometry = textGeo('YENİ REKOR', 0.3, 0.025).g; med.t2.scale.setScalar(0.3); med.t2.position.set(0, aw.m ? -2.3 : 0, 0.2); med.t2.rotation.y = -Math.sin(t * 0.85) * 0.22; med.t2.material.uniforms.uAt.value = t - 1.7; }
    }
    med.cf.count = 0; if (med.cf.visible) { const C4 = [YEL, SKY, LINE, RED, GRN], tt = Math.max(0, t - 0.7); for (let i = 0; i < CNF; i++) { const q = med.seed[i], v = 0.13 + q[1] * 0.12, y = tt * v - q[2] * 1.1; if (y < 0 || y > 1.1 && t > 14) continue; const yy = (y % 1.1) * H - 20, xx = x0 + q[0] * (W - x0) + Math.sin(tt * (1 + q[3]) + q[4] * 9) * 26, z = (q[3] - 0.5) * 260; _q.setFromEuler(_e.set(tt * (2 + q[4] * 4) + q[0] * 9, tt * (1.5 + q[1] * 3), q[2] * 6)); put(med.cf, (xx - W / 2) * U, (H / 2 - yy) * U, -D + z * U, 11 * U, 6 * U, 1, C4[i % 5], _q); } } flush(med.cf);
    end(dt); render();
  }

  /* ---------------- kare ---------------- */
  function init() { if (built || bad) return; built = true; scene = new THREE.Scene(); buildMarks(); }
  function resize(w, h) { if (w === W && h === H) return; W = w; H = h; U = 2 * HH / H; const c = new THREE.PerspectiveCamera(30, W / H, 0.5, 40); c.updateProjectionMatrix(); uP.value.copy(c.projectionMatrix); }
  /* Kare başı: sayaçları sıfırla; bu karede çağrılmayan parçalar gizli kalır */
  function begin(w, h) { init(); resize(w, h); nW = 0; gems.count = 0; arrows.count = 0; lockG.visible = false; ring.visible = false; nTx = 0; for (const q of pool) q.g.visible = false; for (const o of [plates, trims, bulbs, rims]) if (o) o.count = 0; for (const o of [rad, dg, comp, brd && brd.g, nSc && nSc.g, mp && mp.g, mp && mp.cmp, med && med.g, med && med.cf]) if (o) o.visible = false; }
  function end(dt) { T += dt; uT.value = T; for (const k in wA) wA[k].needsUpdate = true; wire.geometry.instanceCount = nW; wire.visible = wireB.visible = nW > 0; flush(gems); flush(arrows); for (const o of [plates, trims, bulbs, rims]) if (o) flush(o); signTick(dt); popTick(dt); if (nSc) nSc.tick(dt); vis = true; }
  function reset() { B.t = -1; if (sign) sign.visible = false; for (const p of pops) { p.t = -1; p.g.visible = false; } }
  function off() { vis = false; }
  const _cc = new THREE.Color();
  function render() {
    if (!vis || !built || bad || !Save.opt.hud3) return; const r = Gfx.renderer; r.getDrawingBufferSize(_sz); const ms = !Gfx.q.msaa ? 0 : Gfx.quality === 'ultra' ? 4 : 2, ac = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    /* Kenar yumuşatması olmayan kalitelerde ara tampon gerekmez: doğrudan ekrana çizilir */
    if (!ms) { if (rt) { rt.dispose(); rt = null; } r.setRenderTarget(null); r.autoClear = false; r.clearDepth(); r.render(scene, Gfx.camera); r.autoClear = ac; r.shadowMap.autoUpdate = sh; return; }
    if (!rt || rt.width !== _sz.x || rt.height !== _sz.y || rt.samples !== ms) { if (rt) rt.dispose(); rt = new THREE.WebGLRenderTarget(_sz.x, _sz.y, { samples: ms, depthBuffer: true, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    if (!blit) { blit = Gfx.fsMat('varying vec2 vUv; uniform sampler2D tSrc; void main() { gl_FragColor = texture2D(tSrc, vUv); }', { tSrc: val(null) }); blit.transparent = true; blit.blending = THREE.CustomBlending; blit.blendSrc = THREE.OneFactor; blit.blendDst = THREE.OneMinusSrcAlphaFactor; }
    r.getClearColor(_cc); const ca = r.getClearAlpha(); r.setClearColor(0x000000, 0); r.autoClear = true; r.setRenderTarget(rt); r.render(scene, Gfx.camera); r.setClearColor(_cc, ca); r.autoClear = false; blit.uniforms.tSrc.value = rt.texture; Gfx.pass(blit, null); r.autoClear = ac; r.shadowMap.autoUpdate = sh;
  }
  /* Menüde boş karelerde harfleri ve radar haritasını önceden hazırla */
  const WARM = [...'0123456789+×%/:.,-? ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ']; let wi = 0;
  let kicked = false;
  /* Göstergelerin malzemeleri de uçuşa geçmeden derlensin */
  function kick() { kicked = true; if (!built || bad) return; const r = Gfx.renderer, ms = Gfx.q.msaa; if (!ms) { Gfx.kick(scene, Gfx.camera, null); return; } const t = new THREE.WebGLRenderTarget(4, 4, { samples: 2, depthBuffer: true }); Gfx.kick(scene, Gfx.camera, t); t.dispose(); void r; }
  /* Göstergelerin tamamı bir kez: dry yalnız derletir, prime gerçekten çizer */
  function dry() { if (!built || bad || !Save.opt.hud3) return; const v = vis; vis = true; try { render(); } finally { vis = v; } }
  function prime() { if (!built || bad || !Save.opt.hud3) return; const L = []; scene.traverse(o => { if (!o.visible) { L.push(o); o.visible = true; } if (o.isInstancedMesh && !o.count) { L.push([o, 0]); o.count = 1; } const g = o.geometry; if (g && g.isInstancedBufferGeometry && !g.instanceCount) { L.push([g, 1]); g.instanceCount = 1; } }); const v = vis; vis = true; try { render(); } catch (e) { console.error(e); } vis = v; for (const o of L) if (Array.isArray(o)) { if (o[1]) o[0].instanceCount = 0; else o[0].count = 0; } else o.visible = false; reset(); }
  function warm() { if (bad || !Save.opt.hud3) return; init(); if (!rad) { buildRadar(); rad.visible = false; return; } cityRow(); mapFill(5); if (wi < WARM.length) { const c = WARM[wi++]; half(c, 0.3, 0.025); half(c, 0.36, 0.022, 'N'); half(c, 0.3, 0.02, 'N'); if (c <= '9') half(c, 0.28, 0.02, 'N'); } else if (!kicked) kick(); }

  return { text, plate, lamps, board, mk, award, ceremony, init, begin, end, render, reset, off, warm, dry, prime, banner, bannerOff, popup, box, gem, arrow, lock, bomb, dial, score, compass, radar, B, pops, get on() { return !bad && Save.opt.hud3 !== false; }, get scene() { return scene; }, textGeo, glyphMat, solid, mesh };
})();
