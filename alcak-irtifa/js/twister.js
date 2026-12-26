'use strict';
/* Hortum: fırtınada şehrin üstünde gezer. Araçları havaya kaldırır, ağaçları ve lambaları söker, önüne çıkan binayı yıkar; oyuncunun makinesini
   de ağırlığına göre savurur. Yakınında dolaşmak ve gözüne girmek puan kazandırır. Yeri yalnızca tohumdan ve zamandan hesaplanır: aynı odadaki
   herkes hortumu aynı yerde görür */

const Twister = (() => {
  const TOP = 640, LIFE = 100, GROW = 9, FADE = 10, SPEED = 12.5, SLOT = 210, REACH = 150;
  const S = { on: false, k: 0, t: 0, x: 0, z: 0, y: 0, d: 1e9, next: 22, cut: 0, sea: false, near: 0, paid: 0, eye: false, ride: 0, held: 0, free: 0, n: 0 };
  const W0 = { x: 0, y: 0, z: 0, k: 0 }, W1 = { x: 0, y: 0, z: 0, k: 0 }, AX = { x: 0, z: 0 }, STORM = {}, DIR = ['kuzeyde', 'kuzeydoğuda', 'doğuda', 'güneydoğuda', 'güneyde', 'güneybatıda', 'batıda', 'kuzeybatıda'];
  /* Makinelerin rüzgârdan etkilenmesi: jet, araba, tank, uçaksavar, hücumbot, denizaltı, robot, ejder, UFO, helikopter, okçu meka, Ağören, Şafak */
  const PUSH = [0.5, 1, 0.34, 0.4, 0.6, 0, 0.3, 0.6, 0.55, 0.8, 0.34, 0.85, 0.6];
  let path = null, tube = null, bits = null, U = null, slot = -1, dustT = 0, treeT = 0, bldT = 0, boltT = 5, tick = 0;
  const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _v = new THREE.Vector3(), rnd = (a, b) => a + Math.random() * (b - a);

  /* ---------------- yol ve rüzgâr ---------------- */
  const rad = (v) => 13 + 52 * v + 190 * v * v * v;
  function axis(v) { const g = smoothstep(0, 0.3, v), t = S.t; AX.x = path.dx * v * v * 90 + (Math.sin(v * 4.2 + t * 0.55) * 14 + Math.sin(v * 9 - t * 0.9) * 4) * g; AX.z = path.dz * v * v * 90 + (Math.cos(v * 3.7 + t * 0.48) * 14 + Math.sin(v * 8 + t * 0.8) * 4) * g; return AX; }
  /* aim verilirse yol oranın yakınından geçer */
  function plan(seed, aim) {
    const r = new RNG(seed), a = r.next() * TAU, dx = Math.cos(a), dz = Math.sin(a), s = r.next() < 0.5 ? -1 : 1, L = SPEED * 40, off = s * r.range(70, 130), cx = aim ? aim.x : r.range(-650, 650), cz = aim ? aim.z : r.range(-700, 700);
    path = { x: cx - dx * L - dz * off, z: cz - dz * L + dx * off, dx, dz, a: r.range(25, 55), b: r.range(8, 20), p: r.next() * TAU, q: r.next() * TAU };
  }
  function place() { const t = S.t, u = t * SPEED, w = path.a * (Math.sin(t * 0.1 + path.p) - Math.sin(path.p)) + path.b * (Math.sin(t * 0.27 + path.q) - Math.sin(path.q)); S.x = path.x + path.dx * u - path.dz * w; S.z = path.z + path.dz * u + path.dx * w; S.sea = !City.isLand(S.x, S.z); S.y = S.sea ? WATER_Y : Math.max(City.groundY(S.x, S.z), 0); }
  /* Bir noktadaki rüzgâr (m/sn): çevresinde döner, içe çeker, ortada yukarı kaldırır. k: 0–1 şiddet */
  function wind(x, y, z, o) {
    o.x = o.y = o.z = o.k = 0; if (!S.on || S.k < 0.05) return o; const v = clamp((y - S.y) / TOP, 0, 1); axis(v); const dx = x - S.x - AX.x, dz = z - S.z - AX.z, d = Math.max(0.5, Math.hypot(dx, dz)), R = rad(v) * 1.1; if (d > R + REACH) return o;
    const q = d < R ? Math.sqrt(d / R) : Math.pow(R / d, 0.85), k = S.k * (1 - smoothstep(R + REACH * 0.4, R + REACH, d)), vt = 58 * q * k, vr = (d > R ? -0.42 : 0.1) * vt, e = d / R;
    o.x = (-dz * vt + dx * vr) / d; o.z = (dx * vt + dz * vr) / d; o.y = 44 * k * Math.exp(-e * e * 0.55); o.k = k * q; return o;
  }

  /* Hortumun kaptığı hafif araç: çevresinde döne döne yükselir, top metreye varınca savrulup gider. v: hız, f: tutuş (hafif araçta 1) */
  function carry(x, y, z, v, dt, f, top) {
    const h = clamp((y - S.y) / TOP, 0, 1); axis(h); const dx = x - S.x - AX.x, dz = z - S.z - AX.z, d = Math.max(1, Math.hypot(dx, dz)), R = rad(h) + 9; if (d > R + 24 || y - S.y > top) return false;
    const vt = 27 * S.k, vr = clamp((R - d) * 1.3, -20, 12), q = Math.min(1, 2.7 * dt * f); v.x += ((-dz * vt + dx * vr) / d + path.dx * SPEED - v.x) * q; v.z += ((dx * vt + dz * vr) / d + path.dz * SPEED - v.z) * q; v.y += (18 * S.k * smoothstep(R + 24, R + 8, d) - v.y) * q; return true;
  }

  /* ---------------- görüntü ---------------- */
  const GLSL = `
      float aiRad(float v) { return 13.0 + 52.0 * v + 190.0 * v * v * v; }
      vec2 aiAxis(float v, float t) { float g = smoothstep(0.0, 0.3, v); return uD.xy * v * v * 90.0 + vec2(sin(v * 4.2 + t * 0.55) * 14.0 + sin(v * 9.0 - t * 0.9) * 4.0, cos(v * 3.7 + t * 0.48) * 14.0 + sin(v * 8.0 + t * 0.8) * 4.0) * g; }`;
  const FOG = `
        float ty = rv.y * uFogP.y, od = uFogP.x * exp(-max(cameraPosition.y, 0.0) * uFogP.y) * (abs(ty) > 1e-6 ? (1.0 - exp(-fd * ty)) / ty : fd); li = mix(li, textureLod(uSkyEnv, vec3(rv.x, max(rv.y, 0.0) * 0.7 + 0.05, rv.z), 3.2).rgb, 1.0 - exp(-od * uFk));`;
  /* Kenarları birleşen gürültü: iki kanal, dört katman */
  function noise() {
    const N = 128, a = new Uint8Array(N * N * 4), r = new RNG(77), sum = [new Float32Array(N * N), new Float32Array(N * N)];
    for (const s of sum) { let amp = 0.5; for (const f of [4, 8, 16, 32]) { const L = new Float32Array(f * f); for (let i = 0; i < L.length; i++) L[i] = r.next(); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N * f, v = y / N * f, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, e = p * p * (3 - 2 * p), g = q * q * (3 - 2 * q), i2 = (i + 1) % f, j2 = (j + 1) % f; s[y * N + x] += amp * lerp(lerp(L[j * f + i], L[j * f + i2], e), lerp(L[j2 * f + i], L[j2 * f + i2], e), g); } amp *= 0.5; } }
    for (let i = 0; i < N * N; i++) { a[i * 4] = clamp(sum[0][i] * 272, 0, 255); a[i * 4 + 1] = clamp(sum[1][i] * 272, 0, 255); a[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(a, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  function build() {
    if (tube) return; const G = Gfx.shared;
    U = { uP: { value: new THREE.Vector4(0, 0, 0, 0) }, uD: { value: new THREE.Vector4(1, 0, 0, TOP) }, uIn: { value: 0 }, uN: { value: noise() }, uCol: { value: new THREE.Color(0.3, 0.25, 0.2) }, uFk: { value: 0.42 }, uFl: { value: 0 }, uLamp: { value: 1 }, uSkyEnv: G.uSkyEnv, uFogP: G.uFogP, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uNight: G.uNight };
    /* iç içe üç kabuk: çekirdek, gövde, tül */
    const NA = 44, NV = 44, pos = [], idx = []; for (let s = 0; s < 3; s++) { const o = pos.length / 3; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NA; i++) pos.push(i / NA, Math.pow(j / NV, 1.35), s); for (let j = 0; j < NV; j++) for (let i = 0; i < NA; i++) { const a = o + j * (NA + 1) + i, b = a + NA + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); } }
    { const o = pos.length / 3, M = 12; for (let j = 0; j <= M; j++) for (let i = 0; i <= NA; i++) pos.push(i / NA, j / M, 3); for (let j = 0; j < M; j++) for (let i = 0; i < NA; i++) { const a = o + j * (NA + 1) + i, b = a + NA + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); } }      // tepede dönen bulut tabanı
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    tube = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false, vertexShader: `
      uniform vec4 uP, uD; varying vec3 vQ, vW, vN;${GLSL}
      void main() {
        float v = position.y, s = position.z, t = uD.z, a = position.x * 6.2831853, h = uD.w; vec2 d = vec2(cos(a), sin(a)), x = aiAxis(v, t);
        float r = aiRad(v) * (0.62 + 0.4 * s + 0.1 * s * s) * (0.35 + 0.65 * uP.w); r *= 1.0 + 0.07 * sin(a * 3.0 + v * 17.0 - t * 2.3) + 0.05 * sin(a * 5.0 - v * 29.0 - t * 3.7); r += s * s * 9.0 * exp(-v * 17.0);
        if (s > 2.5) { x = aiAxis(1.0, t); r = 1120.0 * pow(v, 1.45); vec3 c = vec3(uP.x + x.x * (1.0 - v) + d.x * r, uP.y + h * (0.93 + 0.06 * v) + 26.0 * sin(a * 3.0 + v * 5.0 - t * 0.2) * v, uP.z + x.y * (1.0 - v) + d.y * r); vN = vec3(0.0, -1.0, 0.0); vQ = position; vW = c; gl_Position = projectionMatrix * viewMatrix * vec4(c, 1.0); return; }
        vec3 w = vec3(uP.x + x.x + d.x * r, uP.y + v * h, uP.z + x.y + d.y * r); vN = normalize(vec3(d.x, -(aiRad(v + 0.01) - aiRad(max(0.0, v - 0.01))) / (0.02 * h), d.y)); vQ = position; vW = w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`, fragmentShader: `
      uniform vec4 uP, uD, uFogP; uniform float uIn, uFk, uFl, uNight, uLamp; uniform sampler2D uN; uniform samplerCube uSkyEnv; uniform vec3 uCol, uSunDir, uSunCol; varying vec3 vQ, vW, vN;
      void main() {
        vec3 rv = vW - cameraPosition; float fd = length(rv); rv /= max(fd, 0.001); float v = vQ.y, s = vQ.z, t = uD.z; vec3 n = normalize(vN), li; float a;
        if (s > 2.5) {
          float b1 = texture2D(uN, vec2(vQ.x * 4.0 + v * 1.9 - t * 0.09, v * 2.2 + 0.1)).r, b2 = texture2D(uN, vec2(vQ.x * 9.0 + v * 3.6 - t * 0.17, v * 4.6)).g, b = b1 * 0.64 + b2 * 0.36; a = smoothstep(1.0, 0.3, v) * smoothstep(0.26, 0.56, b + 0.22 * (1.0 - v)) * 0.94 * smoothstep(0.0, 0.5, uP.w); if (a < 0.006) discard;
          li = vec3(0.24, 0.255, 0.28) * (0.35 + 1.0 * b) * textureLod(uSkyEnv, vec3(0.0, 0.5, 0.0), 5.0).rgb;
        } else {
        if (!gl_FrontFacing && uIn < 0.5) discard;
        float up = smoothstep(1.02 - uP.w * 1.2, 1.2 - uP.w * 1.2, v) * smoothstep(1.0, 0.9, v); vec2 q = vec2(vQ.x * 3.0 + v * 3.4 + s * 0.37, v * 5.0);
        float a1 = texture2D(uN, vec2(q.x - t * 1.25, q.y - t * 0.12)).r, a2 = texture2D(uN, vec2(q.x * 2.0 - t * 2.9, q.y * 2.3 - t * 0.35 + s * 0.3)).g, m = a1 * 0.62 + a2 * 0.38;
        float e = abs(dot(n, rv)); a = smoothstep(0.02, 0.55, e) * up * smoothstep(1.5, 16.0, fd);
        a *= s < 0.5 ? mix(0.86, 0.99, smoothstep(0.3, 0.6, m)) : s < 1.5 ? smoothstep(0.30, 0.62, m) * 0.86 : smoothstep(0.40, 0.72, m) * 0.6 * (0.55 + 0.45 * exp(-v * 14.0)); if (a < 0.006) discard;
        vec3 alb = mix(uCol, vec3(0.25, 0.26, 0.285), smoothstep(0.02, 0.26, v)) * (0.12 + 1.75 * m * m + 0.22 * s); vec3 am = textureLod(uSkyEnv, vec3(n.x, 0.42, n.z), 4.2).rgb;
        li = alb * (am * 1.05 + uSunCol * (0.05 + 0.2 * max(0.0, dot(n, uSunDir) * 0.6 + 0.4)));
        li += alb * vec3(0.42, 0.24, 0.10) * uNight * exp(-v * 9.0) * uLamp;      // gece şehrin ışığı dibini alttan aydınlatır
        }
        li += vec3(0.16, 0.19, 0.25) * uFl;${FOG}
        gl_FragColor = vec4(li, a);
      }` }));
    tube.frustumCulled = false; tube.renderOrder = 8; tube.visible = false; Gfx.scene.add(tube); Gfx.hideRefl.push(tube);
    /* havada dönen parçalar: tahta, kiremit, sac, dal */
    const n = 150, bg = new THREE.InstancedBufferGeometry(), bx = new THREE.BoxGeometry(1, 1, 1), A = new Float32Array(n * 4), r = new RNG(31); bg.setAttribute('position', bx.attributes.position); bg.setAttribute('normal', bx.attributes.normal); bg.setIndex(bx.index); for (let i = 0; i < n * 4; i++) A[i] = r.next(); bg.setAttribute('aS', new THREE.InstancedBufferAttribute(A, 4)); bg.instanceCount = n;
    bits = new THREE.Mesh(bg, new THREE.ShaderMaterial({ uniforms: U, fog: false, toneMapped: false, vertexShader: `
      attribute vec4 aS; uniform vec4 uP, uD; varying vec3 vW, vN, vC;${GLSL}
      vec3 turn(vec3 p, vec3 k, float a) { float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c); }
      void main() {
        float t = uD.z, l = fract(aS.x * 7.31 + t * (0.045 + 0.05 * aS.y)), h = 1.0 + l * l * 210.0, v = h / uD.w, R = aiRad(v) * (0.95 + 1.15 * aS.y) + l * 16.0, a = aS.x * 41.0 + t * (1.7 + 1.5 * aS.z); vec2 x = aiAxis(v, t);
        vec3 c = vec3(uP.x + x.x + cos(a) * R, uP.y + h, uP.z + x.y + sin(a) * R), k = normalize(aS.yzw - 0.47); float sz = (0.35 + 2.1 * aS.w * aS.w * aS.w) * smoothstep(0.0, 0.05, l) * smoothstep(1.0, 0.86, l) * smoothstep(0.35, 0.8, uP.w), an = t * (2.0 + 5.0 * aS.z) + aS.x * 20.0;
        vec3 f = aS.z < 0.35 ? vec3(2.4, 0.12, 0.42) : aS.z < 0.6 ? vec3(0.8, 0.14, 0.6) : aS.z < 0.82 ? vec3(1.5, 0.05, 1.2) : vec3(1.9, 0.3, 0.3); vC = aS.z < 0.35 ? vec3(0.20, 0.13, 0.075) : aS.z < 0.6 ? vec3(0.32, 0.10, 0.05) : aS.z < 0.82 ? vec3(0.30, 0.33, 0.36) : vec3(0.09, 0.13, 0.05);
        vN = turn(normal, k, an); vW = c + turn(position * f * sz, k, an); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
      }`, fragmentShader: `
      uniform vec4 uFogP; uniform float uFk; uniform samplerCube uSkyEnv; uniform vec3 uSunDir, uSunCol; varying vec3 vW, vN, vC;
      void main() { vec3 rv = vW - cameraPosition; float fd = length(rv); rv /= max(fd, 0.001); vec3 n = normalize(vN), li = vC * (textureLod(uSkyEnv, vec3(n.x, n.y * 0.5 + 0.5, n.z), 4.5).rgb * 1.3 + uSunCol * max(0.0, dot(n, uSunDir)) * 0.3);${FOG} gl_FragColor = vec4(li, 1.0); }` }));
    bits.frustumCulled = false; bits.visible = false; Gfx.scene.add(bits); Gfx.hideRefl.push(bits);
  }
  function show() {
    const v = S.on && S.k > 0.01; if (!tube) { if (!v) return; build(); } tube.visible = bits.visible = v; if (!v) return; const c = Gfx.camera.position; U.uP.value.set(S.x, S.y, S.z, S.k); U.uD.value.set(path.dx, path.dz, S.t, TOP); const h = clamp((c.y - S.y) / TOP, 0, 1); axis(h); U.uIn.value = Math.hypot(c.x - S.x - AX.x, c.z - S.z - AX.z) < rad(h) * 1.25 && c.y - S.y < TOP ? 1 : 0;
    U.uLamp.value = S.sea ? 0 : 1; U.uFl.value = Math.max(0, Gfx.fx.exposure - 1); if (S.sea) U.uCol.value.setRGB(0.36, 0.41, 0.44); else U.uCol.value.setRGB(0.33, 0.265, 0.20); bits.geometry.instanceCount = S.sea ? 0 : Gfx.lite ? 70 : 150;
  }

  /* ---------------- etkiler ---------------- */
  function dust(dt) {
    const c = Gfx.camera.position, d = Math.hypot(c.x - S.x, c.z - S.z); if (d > 1100) return; dustT += dt * (Gfx.lite ? 18 : 36) * S.k;
    while (dustT > 1) { dustT--; const a = Math.random() * TAU, r = rnd(10, 38), v = rnd(16, 28), cs = Math.cos(a), sn = Math.sin(a), g = rnd(0.75, 1.15); if (S.sea) { const q = 1 - 0.9 * Sky.st.night; Gfx.smoke.emit(S.x + cs * r, S.y + 1, S.z + sn * r, -sn * v - cs * 6, rnd(5, 17), cs * v - sn * 6, rnd(1.4, 2.5), 6, rnd(17, 30), 0.66 * q, 0.73 * q, 0.78 * q, 0.5, 0.75, -4); } else Gfx.smoke.emit(S.x + cs * r, S.y + rnd(0.5, 3), S.z + sn * r, -sn * v - cs * 6, rnd(2, 9), cs * v - sn * 6, rnd(1.4, 2.9), 6, rnd(18, 34), 0.27 * g, 0.22 * g, 0.17 * g, 0.42, 0.7, 0.8); }
  }
  function trees(dt) { treeT -= dt; if (treeT > 0 || S.sea || S.k < 0.5) return; treeT = 0.12; City.smashNear(S.x, S.z, 22, (o) => { if (o.dead || Math.random() < 0.4) return; const w = wind(o.x, S.y + 2, o.z, W0); City.breakIt(o, w.x * 0.45, w.z * 0.45); if (o.kind === 'lamp') Gfx.flash(o.x, S.y + 5, o.z, 5000, 0.16, 0xa8d8ff); }); }
  let up = 0;
  function cars(dt) {
    let n = 0; Traffic.near(S.x, S.z, 110, (c) => {
      if (c.lift > 0) return; const lo = c.st === 'loose' || c.st === 'still', w = wind(c.x, lo ? c.y : c.y + 0.6, c.z, W0), l = clamp(1500 / c.t.m, 0.22, 1.1); if (w.k < 0.1) return; if (c.st === 'drive') c.scare = 3;
      if (c.st !== 'loose') { if (w.k * l < 0.5 * (lo ? 1.1 : 1) || up >= 14) return; up++; Traffic.loosen(c); c.top = rnd(18, 130); c.w.set(rnd(-3, 3), rnd(-4, 4), rnd(-3, 3)); }
      n++; c.wind = 6; c.sleep = 0; if (S.k > 0.5 && l > 0.6 && !(c.thrown > S.t)) { _v.set(c.vx, c.vy, c.vz); if (carry(c.x, c.y, c.z, _v, dt, l, c.top || 40)) { c.vx = _v.x; c.vy = _v.y; c.vz = _v.z; if (Math.random() < dt * 2) c.w.add(_a.set(rnd(-1.6, 1.6), rnd(-1.6, 1.6), rnd(-1.6, 1.6))); return; } if (c.y - S.y > (c.top || 40)) c.thrown = S.t + 6; }
      const a = Math.min(1, 1.15 * l * dt); c.vx += (w.x - c.vx) * a; c.vz += (w.z - c.vz) * a; if (w.y > 3) c.vy += (w.y - c.vy) * 1.25 * l * dt; if (Math.random() < dt * 2) c.w.add(_a.set(rnd(-1.4, 1.4), rnd(-1.4, 1.4), rnd(-1.4, 1.4)).multiplyScalar(w.k));
    }); up = n;
  }
  function walls(dt) {
    bldT -= dt; if (bldT > 0 || S.sea || S.k < 0.6) return; bldT = 0.28; const mine = !Online.on || Net.N.host; let n = 0;
    City.blast(S.x, S.y + 7, S.z, 15, (b, k) => { if (!b.alive || b.hq || n > 3) return; n++; if (Math.random() < 0.5) Wreck.hole(b, S.x + rnd(-6, 6), rnd(3, Math.min(b.h, 60)), S.z + rnd(-6, 6), rnd(1.8, 4)); if (mine && Wreck.busy < 2) World.gale(b, b.maxHp * 0.075 * (0.4 + k), path.dx, path.dz, STORM); });
  }
  function ride(dt) {
    const P = Player, f = P.form; S.d = Math.hypot(P.x - S.x, P.z - S.z); S.ride = Math.max(0, S.ride - dt); if (!P.alive || !World.active || Forms.st.hop) return; const w = wind(P.x, P.y, P.z, W1), a = PUSH[f] * dt; if (w.k < 0.02 || !a) return; const I = Forms.impl[f], q = 1.1 * a;
    if (f === 0) { P.pos.x += w.x * a * 0.7; P.pos.z += w.z * a * 0.7; P.pos.y += w.y * a * 0.5; _a.set(Math.sin(S.t * 1.9), Math.sin(S.t * 1.3 + 2) * 0.5, Math.cos(S.t * 1.6)).normalize(); P.quat.premultiply(_q.setFromAxisAngle(_a, w.k * 0.75 * dt)).normalize(); }
    else if (f === 1 && S.k > 0.5 && S.t > S.free && S.held < 9 && carry(P.x, P.y, P.z, I.v, dt, 1.15, 95)) { if (S.held === 0) { Hud.banner('HORTUM SENİ KAPTI', 'Sıkı tutun · yere sağ salim ineceksin', 'gold'); Sfx.mission(); } S.held += dt; S.ride = 7; I.w.y += (1.7 - I.w.y) * dt * 1.2; I.w.x += (Math.sin(S.t * 1.9) * 0.7 - I.w.x) * dt * 1.4; I.w.z += (Math.cos(S.t * 1.5) * 0.7 - I.w.z) * dt * 1.4; }
    else if (f === 1) { if (S.held > 0) { S.held = 0; S.free = S.t + 7; } const v = I.v; v.x += (w.x - v.x) * q; v.z += (w.z - v.z) * q; if (w.y > 4) { v.y += (w.y * 0.8 - v.y) * 1.25 * dt; S.ride = 6; I.w.y += (1.4 * w.k - I.w.y) * dt * 1.5; I.w.x += Math.sin(S.t * 2.1) * w.k * dt; I.w.z += Math.cos(S.t * 1.7) * w.k * dt; } }
    else if (f === 2 || f === 3) { I.S.kx = (I.S.kx || 0) + w.x * a; I.S.kz = (I.S.kz || 0) + w.z * a; }
    else if (I.vel) { I.vel.x += (w.x - I.vel.x * 0.3) * q; I.vel.z += (w.z - I.vel.z * 0.3) * q; I.vel.y += w.y * 0.55 * a; }
    else { const s = I.S; s.vx += (w.x - s.vx * 0.3) * q; s.vz += (w.z - s.vz * 0.3) * q; if (f !== 6 && w.y > 3) s.vy += w.y * (f === 4 ? 0.9 : 0.5) * a; }
    if (S.ride > 0 && f === 1) P.inv = Math.max(P.inv, 0.6);
    tick -= dt; if (tick <= 0) { tick = 0.16; P.shake(w.k * 0.38); Pads.rumble(w.k * 0.8, w.k * 0.5, 170); }
    /* yakınlık puanı ve hortumun gözü */
    if (w.k > 0.2) { S.near += dt; if (S.near > 1 && S.paid < 25) { S.near = 0; S.paid++; const p = 40 + Math.round(w.k * 6) * 10; World.bonus(p); Hud.popup(P.x, P.y + 4, P.z, '+' + p, 'FIRTINA AVCISI'); } }
    const h = clamp((P.y - S.y) / TOP, 0, 1); axis(h); if (!S.eye && S.k > 0.8 && Math.hypot(P.x - S.x - AX.x, P.z - S.z - AX.z) < rad(h) * 0.8) { S.eye = true; World.bonus(1500); Hud.banner('HORTUMUN GÖZÜ', 'Tam ortasına girdin · +1.500 puan', 'gold'); Sfx.mission(); }
  }

  /* ---------------- akış ---------------- */
  function begin(seed, aim, t) {
    build(); plan(seed, aim); Object.assign(S, { on: true, t: t || 0, k: 0, cut: 0, near: 0, paid: 0, eye: false, ride: 0, held: 0, free: 0, n: S.n + 1 }); place(); const P = Player, dx = S.x - P.x, dz = S.z - P.z, d = Math.hypot(dx, dz);
    Hud.banner('HORTUM', fmtNum(Math.round(d / 50) * 50) + ' m ' + DIR[Math.round(Math.atan2(dx, -dz) / TAU * 8 + 8) % 8] + ' · yaklaşan puan kazanır', 'warn'); Sfx.threat(); Weather.strike(S.x, S.y, S.z);
  }
  function stop() { S.on = false; S.k = 0; S.d = 1e9; up = 0; Sfx.gale(0); show(); }
  function reset() { if (S.on) stop(); S.next = 22; slot = -1; }
  function update(dt) {
    const storm = (Gfx.preset.storm || 0) > 0.8 && World.active && !Events.on && !World.calm;
    if (Online.on) { const T = Net.now() / 1000 - 30, n = Math.floor(T / SLOT), t = T - n * SLOT; if (storm && t < LIFE && slot !== n && !S.on) { let h = n * 7919 + 13; for (const c of Net.N.code) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; slot = n; begin(h, null, t); } else if (S.on) S.t = t < LIFE ? t : LIFE; }
    else if (!S.on) { if (!storm || !Player.alive) return; S.next -= dt; if (S.next <= 0) { S.next = rnd(45, 90); const P = Player, c = Gfx.camera; begin(Math.floor(Math.random() * 1e9), { x: clamp(P.x, -1300, 1300), z: clamp(P.z, -1300, 1300) }); void c; } }
    if (!S.on) return; if (!Online.on) S.t += dt; S.cut = clamp(S.cut + (storm ? -dt : dt) / 3, 0, 1); S.k = smoothstep(0, GROW, S.t) * (1 - smoothstep(LIFE - FADE, LIFE, S.t)) * (1 - S.cut); if (S.t >= LIFE || S.cut >= 1) { stop(); return; }
    place(); if (dt > 0) { dust(dt); trees(dt); cars(dt); walls(dt); ride(dt); boltT -= dt; if (boltT <= 0) { boltT = rnd(6, 13); Weather.strike(S.x + rnd(-160, 160), 0, S.z + rnd(-160, 160)); } }
    const c = Gfx.camera.position; Sfx.gale(S.k * Math.pow(clamp(1 - Math.hypot(c.x - S.x, c.z - S.z) / 1000, 0, 1), 2.2)); show();
  }
  return { S, wind, begin, update, reset, stop, build, get path() { return path; }, rad };
})();
