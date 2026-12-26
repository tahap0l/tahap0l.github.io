'use strict';
/* Işık küreleri: küçük güneş, kara delik ve tutulma diski tek gölgelendiriciyle, büyüyen cam kubbe ikinciyle çizilir.
   Kare içinde orb / dome ile istenir; flush hepsini tek çizimde ekrana koyar. Kara deliğin ışığı bükmesi son görüntü geçişindedir (Gfx.fx.lens) */

const Kure = (() => {
  const MAX = 14, DM = 3, GUNES = 0, DELIK = 1, TUTULMA = 2; let mesh = null, core = null, geo = null, aP, aQ, aC, n = 0, U = null; const domes = [], want = []; let nd = 0;
  const NOISE = `
    float h1(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float vn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h1(i), h1(i + vec3(1.0, 0.0, 0.0)), f.x), mix(h1(i + vec3(0.0, 1.0, 0.0)), h1(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(h1(i + vec3(0.0, 0.0, 1.0)), h1(i + vec3(1.0, 0.0, 1.0)), f.x), mix(h1(i + vec3(0.0, 1.0, 1.0)), h1(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }
    float fb(vec3 p) { return vn(p) * 0.55 + vn(p * 2.13 + 3.1) * 0.3 + vn(p * 4.37 + 7.7) * 0.15; }`;
  /* aP: yer ve yarıçap · aQ: tür, güç 0..1, geçen süre, saydamlık · aC: renk, eğim */
  const VS = `
    attribute vec4 aP, aQ, aC; varying vec2 vP; varying vec4 vQ, vC; varying float vF;
    void main() {
      vQ = aQ; vC = aC; vP = position.xy * (aQ.x < 0.5 ? 3.4 : aQ.x < 1.5 ? 4.4 : 6.0); vec4 c = viewMatrix * vec4(aP.xyz, 1.0); float d = max(length(c.xyz), 0.05); vec3 z = c.xyz / d, x = normalize(cross(z, vec3(0.0, 1.0, 0.0))), y = cross(x, z);
      float e = aP.w / sqrt(1.0 - min(0.82, aP.w * aP.w / (d * d)));                          // yakındaki küre daha geniş görünür
      vec3 v = (c.xyz + (x * vP.x + y * vP.y) * e) * (1.0 - min(aP.w, d * 0.6) / d);           // aynı yerde ama yarıçapı kadar önde: ışığı yakın yüzeyde kesilmez
      vF = aQ.x > 1.5 ? 1.0 : exp(-d * 0.00045); gl_Position = projectionMatrix * vec4(v, 1.0);
    }`;
  const FS = `
    varying vec2 vP; varying vec4 vQ, vC; varying float vF;` + NOISE + `
    void main() {
      float r = length(vP), k = vQ.y, t = vQ.z, q = max(r - 1.0, 0.0), al = 0.0; vec3 c = vC.rgb, o = vec3(0.0); vec2 u = vP / max(r, 1e-4);
      if (vQ.x < 0.5) {                                                        // ---- güneş: kaynayan yüzey, dışında ışık telleri
        float in1 = smoothstep(1.0, 0.96, r), nz = sqrt(max(0.0, 1.0 - r * r)); vec3 s = vec3(vP, nz); float a = t * 0.5; s.xz = vec2(cos(a) * s.x + sin(a) * s.z, cos(a) * s.z - sin(a) * s.x);
        vec3 wq = s * 3.4 + vec3(0.0, -t * 0.5, t * 0.3); float f = fb(wq + 1.5 * vn(s * 2.2 + t * 0.25)), g = fb(s * 11.0 + vec3(t * 1.1, f * 2.0, -t * 0.8)), h = f * 0.62 + g * 0.38;
        vec3 su = mix(c * vec3(0.95, 0.42, 0.26), c * 2.6, smoothstep(0.32, 0.55, h)) + mix(c, vec3(1.0, 0.92, 0.78), 0.7) * 4.6 * smoothstep(0.52, 0.72, h); su *= 0.42 + 0.72 * nz; su += c * vec3(1.0, 0.6, 0.45) * 1.6 * pow(1.0 - nz, 2.0);
        float w = fb(vec3(u * 2.3, t * 0.55 + r * 0.35)), w2 = vn(vec3(u * 7.0, t * 0.9)); vec3 co = c * (exp(-q * 7.0) * 2.4 + exp(-q * (1.6 + 4.2 * w)) * 0.62 + exp(-q * 2.0) * smoothstep(0.5, 0.95, w2) * 0.75) * smoothstep(3.4, 1.8, r);
        o = mix(co, su, in1); al = in1;
      } else if (vQ.x < 1.5) {                                                 // ---- kara delik: gölge, foton halkası, önünden ve üstünden geçen disk
        float ct = cos(vC.w), st = sin(vC.w); vec2 p = vec2(ct * vP.x + st * vP.y, ct * vP.y - st * vP.x); float y2 = p.y / 0.17, rd = length(vec2(p.x, y2)), ph = atan(y2, p.x) + (6.0 + t * 3.0) * 2.6 / pow(max(rd, 0.8), 1.5);
        float n1 = fb(vec3(cos(ph) * 2.4, sin(ph) * 2.4, rd * 3.4)), db = smoothstep(1.3, 1.62, rd) * smoothstep(3.9, 1.8, rd) * (0.25 + 1.6 * n1 * n1) * (1.0 - 0.62 * p.x / max(rd, 0.1));
        float hide = p.y > 0.0 ? smoothstep(0.97, 1.05, r) : 1.0, sh = smoothstep(1.03, 0.98, r), n2 = fb(vec3(u * 3.0, t * 1.6)), arc = exp(-pow((r - 1.3) / 0.17, 2.0)) * (0.35 + 1.1 * n2) * (p.y > 0.0 ? 1.0 : 0.45) * (1.0 - 0.5 * p.x / max(r, 0.1));
        float hot = db * hide; o = mix(c, vec3(1.0, 0.9, 1.0), smoothstep(0.5, 1.4, hot)) * hot * 5.5 + mix(c, vec3(1.0), 0.35) * arc * 3.0 * (1.0 - sh) + mix(c, vec3(1.0), 0.6) * exp(-pow((r - 1.045) / 0.022, 2.0)) * 4.5;
        al = clamp(max(sh * (1.0 - min(1.0, hot * 1.5)), 0.7 * exp(-q * 1.7) * smoothstep(4.4, 2.4, r) * (1.0 - sh)), 0.0, 1.0); o *= smoothstep(4.4, 3.4, r);
      } else {                                                                 // ---- tutulma: kara disk, taç ışığı, kenarda tek parlak boncuk
        float d = smoothstep(1.006, 0.994, r), w = fb(vec3(u * 1.7, 4.0 + t * 0.03)), w2 = vn(vec3(u * 5.5, 9.0 + t * 0.05)), w3 = vn(vec3(u * 17.0, 2.0 - t * 0.04)), len = 0.55 + 2.6 * w * w;
        vec3 co = mix(c, vec3(1.0), 0.45); o = co * (exp(-q * 26.0) * 2.6 + exp(-q * 5.0) * 0.8 + exp(-q / len) * (0.16 + 0.7 * w2 * w2) * (0.55 + 0.6 * w3)) * (1.0 - d) * smoothstep(6.0, 2.6, r);
        vec2 b = vP - vec2(0.64, 0.77); o += co * exp(-dot(b, b) * 90.0) * 9.0 * k; al = d;
      }
      float f = vQ.w * vF; gl_FragColor = vec4(o * f, al * f);
    }`;
  const VD = `varying vec3 vN, vD, vL; void main() { vL = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * position); vD = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`;
  const FD = `
    uniform vec3 uC; uniform vec2 uK; varying vec3 vN, vD, vL;` + NOISE + `
    void main() {
      vec3 n = normalize(vN); float d = length(vD), f = 1.0 - abs(dot(n, vD / d)), f3 = f * f * f; vec3 l = normalize(vL); float g = 9.0; vec3 e = abs(fract(vec3(dot(l, vec3(0.0, 1.0, 0.0)), dot(l, vec3(0.87, -0.5, 0.0)), dot(l, vec3(-0.43, -0.5, 0.75))) * g + 0.25 * sin(l.zxy * 5.0)) - 0.5); float m = min(e.x, min(e.y, e.z));
      float w = max(length(fwidth(l)) * g, 0.004), li = smoothstep(w * 1.6 + 0.012, 0.0, m), id = h1(floor(vec3(dot(l, vec3(0.0, 1.0, 0.0)), dot(l, vec3(0.87, -0.5, 0.0)), dot(l, vec3(-0.43, -0.5, 0.75))) * g + 0.25 * sin(l.zxy * 5.0) + 0.5));
      float wv = 0.5 + 0.5 * sin(l.y * 26.0 - uK.y * 7.0); vec3 o = uC * (0.05 + 1.5 * f3 + li * (0.25 + 0.8 * f) + 0.22 * id * (0.4 + wv) * (0.3 + f)) + vec3(1.0) * li * f3 * 0.6; gl_FragColor = vec4(o * uK.x * exp(-d * 0.0007), 0.0);
    }`;

  function build() {
    if (mesh) return; geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); geo.setIndex([0, 1, 2, 0, 2, 3]); const at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); return a; }; aP = at('aP'); aQ = at('aQ'); aC = at('aC'); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    /* Önceden çarpılmış saydamlık: ışık eklenir, kara gövde arkasını örter. Görüntünün alfasına dokunulmaz */
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial(Object.assign({ vertexShader: VS, fragmentShader: FS, blendDst: THREE.OneMinusSrcAlphaFactor }, blend))); mesh.frustumCulled = false; mesh.renderOrder = 24; mesh.visible = false; Gfx.scene.add(mesh);
    /* Yakındaki kürenin gövdesi derinliğe de yazılır: uzaktaki bulut önüne çizilmesin */
    core = new THREE.Mesh(geo, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 vP; varying vec4 vQ, vC; varying float vF; void main() { if (dot(vP, vP) > 0.98 || vQ.x > 1.5 || vQ.w < 0.9) discard; gl_FragColor = vec4(0.0); }', transparent: true, colorWrite: false, depthWrite: true })); core.frustumCulled = false; core.renderOrder = 25; core.visible = false; Gfx.scene.add(core);
    const sg = new THREE.SphereGeometry(1, 48, 32), dmt = () => new THREE.ShaderMaterial(Object.assign({ vertexShader: VD, fragmentShader: FD, uniforms: { uC: { value: new THREE.Color() }, uK: { value: new THREE.Vector2() } }, side: THREE.DoubleSide, blendDst: THREE.OneFactor }, blend)); for (let i = 0; i < DM; i++) { const m = new THREE.Mesh(sg, dmt()); m.frustumCulled = false; m.renderOrder = 23; m.visible = false; Gfx.scene.add(m); domes.push(m); }
  }
  /* col: [r, g, b] ya da THREE.Color; k: güç, t: geçen süre, a: görünürlük, tilt: diskin eğimi */
  function orb(mode, x, y, z, R, k, t, a, col, tilt) { if (!mesh || n >= MAX || !(R > 0.004) || !(a > 0.002)) return; const j = n++ * 4, c = col.isColor ? [col.r, col.g, col.b] : col; aP.array.set([x, y, z, R], j); aQ.array.set([mode, k, t % 500, a], j); aC.array.set([c[0], c[1], c[2], tilt || 0], j); }
  function dome(x, y, z, R, a, t, col) { if (nd >= DM || !(a > 0.002)) return; const m = domes[nd++]; if (!m) return; m.position.set(x, y, z); m.scale.setScalar(R); m.material.uniforms.uC.value.copy(col); m.material.uniforms.uK.value.set(a, t % 500); }
  function flush() { if (!mesh) return; mesh.visible = core.visible = n > 0; geo.instanceCount = n; if (n) aP.needsUpdate = aQ.needsUpdate = aC.needsUpdate = true; for (let i = 0; i < DM; i++) domes[i].visible = i < nd; n = nd = 0; }
  return { build, orb, dome, flush, GUNES, DELIK, TUTULMA };
})();
