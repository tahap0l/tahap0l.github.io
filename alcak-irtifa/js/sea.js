'use strict';
/* Deniz: kod ile hesaplanan dalgalar. Aynı formül hem ekran kartında (yüzeyi oynatır) hem oyunda (tekneleri yüzdürür) çalışır */

const Sea = (() => {
  const E = CITY_HALF + 16, G = 9.81;
  /* yön (derece), boy (m), genlik (m), evre */
  const WAVES = [[24, 62, 0.42, 0.0], [71, 37, 0.24, 1.7], [-18, 23, 0.15, 3.1], [112, 14.5, 0.085, 0.6], [48, 8.7, 0.045, 4.2]].map(w => {
    const k = TAU / w[1], a = w[0] * DEG; return { x: Math.cos(a) * k, z: Math.sin(a) * k, w: Math.sqrt(G * k), a: w[2], p: w[3] };
  });
  const S = { t: 0, power: 1, mat: null, mesh: null };
  const U = { uSeaT: { value: 0 }, uSeaK: { value: 1 }, uSeaC: { value: new THREE.Color(0x0b3040) }, uLand: { value: [] }, uIsl: { value: null }, uIslR: { value: new THREE.Vector4(0, 0, 0, 0) }, uSeaN: { value: null }, uWave: { value: WAVES.map(w => new THREE.Vector4(w.x, w.z, w.w, w.a)) }, uWavP: { value: WAVES.map(w => w.p) } };

  /* Kıyıya yakın ve nehirde dalga söner */
  function shelter(x, z) {
    const d = Math.max(Math.abs(x) - E, Math.abs(z) - E); let k = 0.14 + 0.86 * smoothstep(0, 340, d);
    if (z > E && z < BASE.iz1 + 200 && x > BASE.ix0 - 300 && x < BASE.ix1 + 300) k *= 0.55 + 0.45 * smoothstep(60, 300, Math.max(BASE.ix0 - x, x - BASE.ix1, z - BASE.iz1));
    return k * S.power;
  }
  function height(x, z) { let h = 0; for (const w of WAVES) h += w.a * Math.sin(w.x * x + w.z * z - w.w * S.t + w.p); return WATER_Y + h * shelter(x, z); }
  /* Yüzeyin eğimi: [∂y/∂x, ∂y/∂z] */
  const _s = [0, 0];
  function slope(x, z) { let a = 0, b = 0; const k = shelter(x, z); for (const w of WAVES) { const c = w.a * Math.cos(w.x * x + w.z * z - w.w * S.t + w.p); a += c * w.x; b += c * w.z; } _s[0] = a * k; _s[1] = b * k; return _s; }

  const GL = `
    uniform float uSeaT, uSeaK; uniform vec4 uWave[5]; uniform float uWavP[5];
    float seaShelter(vec2 p) {
      float d = max(abs(p.x) - ${E}.0, abs(p.y) - ${E}.0), k = 0.14 + 0.86 * smoothstep(0.0, 340.0, d);
      if (p.y > ${E}.0 && p.y < ${BASE.iz1 + 200}.0 && p.x > ${BASE.ix0 - 300}.0 && p.x < ${BASE.ix1 + 300}.0) k *= 0.55 + 0.45 * smoothstep(60.0, 300.0, max(max(${BASE.ix0}.0 - p.x, p.x - ${BASE.ix1}.0), p.y - ${BASE.iz1}.0));
      return k * uSeaK;
    }`;
  function material() {
    U.uSeaN.value = Tex.t.water;
    return Gfx.std({ color: 0xffffff, roughness: 0.1, metalness: 0, side: THREE.DoubleSide }, { env: true, key: 'sea', hook(sh) {
      Object.assign(sh.uniforms, U); sh.uniforms.uReflY = Gfx.shared.uReflY;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GL).replace('#include <begin_vertex>', `
        vec3 transformed = position; vec2 sw = (modelMatrix * vec4(position, 1.0)).xz; float sr = length(position.xz), sh2 = 0.0;
        for (int i = 0; i < 5; i++) sh2 += uWave[i].w * sin(dot(uWave[i].xy, sw) - uWave[i].z * uSeaT + uWavP[i]);
        transformed.y += sh2 * seaShelter(sw) * smoothstep(1500.0, 500.0, sr);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GL + `
        uniform sampler2D uSeaN, uRefl; uniform mat4 uReflM; uniform float uReflOn, uReflY; uniform vec3 uSeaC; uniform vec4 uLand[8]; uniform sampler2D uIsl; uniform vec4 uIslR; vec2 seaSl = vec2(0.0);`)
        .replace('#include <emissivemap_fragment>', `
        {
          vec2 p = vWPos.xz; float wd = length(vViewPosition), t = uSeaT, sk = seaShelter(p), hh = 0.0; vec2 sl = vec2(0.0);
          /* uzakta dalga dizileri bükülür ve öbeklenir: düzenli kafes görüntüsü oluşmaz */
          float wf = smoothstep(50.0, 420.0, wd); vec2 wq = ((texture2D(uSeaN, p * 0.0016 + 0.3).xy * 2.0 - 1.0) + (texture2D(uSeaN, p.yx * 0.0043 + 0.1).xy * 2.0 - 1.0) * 0.45) * 58.0 * wf; float wa = mix(1.0, 0.25 + 1.5 * smoothstep(0.25, 0.75, texture2D(uSeaN, p * 0.0011 + 0.7).x * 0.6 + texture2D(uSeaN, p.yx * 0.0029 + 0.2).y * 0.4), wf);
          for (int i = 0; i < 5; i++) { float a = dot(uWave[i].xy, p + wq) - uWave[i].z * t + uWavP[i]; sl += uWave[i].xy * uWave[i].w * cos(a) * wa; hh += uWave[i].w * sin(a) * wa; }
          sl *= sk * smoothstep(2600.0, 300.0, wd);
          vec2 n1 = texture2D(uSeaN, p * 0.115 + t * vec2(0.024, 0.017)).xy * 2.0 - 1.0, n2 = texture2D(uSeaN, vec2(p.y, -p.x) * 0.041 + t * vec2(-0.012, 0.010)).xy * 2.0 - 1.0, n3 = texture2D(uSeaN, (p + p.yx * vec2(0.4, -0.4)) * 0.0117 + t * vec2(0.0035, -0.0028)).xy * 2.0 - 1.0, n4 = texture2D(uSeaN, p.yx * 0.0031 - t * 0.0009).xy * 2.0 - 1.0;
          float rgk = 0.55 + 0.45 * sk;
          sl += (n1 * 0.16 * smoothstep(260.0, 20.0, wd) + n2 * 0.17 * smoothstep(1100.0, 80.0, wd) + n3 * 0.12 * smoothstep(5000.0, 400.0, wd) + n4 * 0.05) * rgk;
          seaSl = sl; normal = normalize((viewMatrix * vec4(normalize(vec3(-sl.x, 1.0, -sl.y)), 0.0)).xyz);
          /* kıyıya uzaklık: sığ su rengi ve köpük */
          float ed = 1e5; for (int i = 0; i < 8; i++) { vec4 r = uLand[i]; if (r.z <= r.x) continue; vec2 q = max(vec2(r.x, r.y) - p, p - vec2(r.z, r.w)); float o = length(max(q, 0.0)); ed = min(ed, o); } float shl = 0.0;
          if (uIslR.z > 0.0) { vec2 iu = (p - uIslR.xy) * uIslR.zw; if (iu.x > 0.004 && iu.y > 0.004 && iu.x < 0.996 && iu.y < 0.996) { float ih = textureLod(uIsl, iu, 0.0).r; ed = min(ed, max(0.0, -ih) * 5.5); shl = smoothstep(-17.0, -0.4, ih); } }
          float sh3 = exp(-ed * 0.16), nz = texture2D(uSeaN, p * 0.055 + t * 0.012).x * 0.6 + texture2D(uSeaN, p * 0.21 - t * 0.02).y * 0.4;
          float fo = smoothstep(0.62, 0.42, nz + ed * 0.09 - 0.10 * sin(t * 0.8 + p.x * 0.05 + p.y * 0.04)) * smoothstep(4.5, 0.0, ed) * 0.75;
          float cr = smoothstep(0.52, 0.95, hh * sk) * smoothstep(0.50, 0.68, nz) * smoothstep(1400.0, 200.0, wd); fo = clamp(fo + cr * 0.55, 0.0, 1.0);
          vec3 body = uSeaC * (0.55 + 0.45 * smoothstep(-0.6, 0.8, hh * sk)) + vec3(0.010, 0.055, 0.050) * sh3 + vec3(0.004, 0.062, 0.058) * shl * shl * (0.7 + 0.6 * nz);
          diffuseColor.rgb = mix(body, vec3(0.75), fo); roughnessFactor = mix(0.075 + 0.16 * smoothstep(200.0, 4000.0, wd), 0.7, fo); metalnessFactor = 0.0;
        }`)
        .replace('#include <lights_fragment_end>', `
        if (uReflOn > 0.5 && abs(uReflY - (${WATER_Y}.0)) < 0.5) {
          vec4 rc = uReflM * vec4(vWPos.x, ${WATER_Y}.0, vWPos.z, 1.0); float wd = length(vViewPosition); vec2 ru = rc.xy / rc.w - seaSl * vec2(0.22, 0.34) * smoothstep(0.0, 60.0, wd) * smoothstep(3500.0, 200.0, wd);
          vec3 rf = textureLod(uRefl, clamp(ru, 0.002, 0.998), 1.0 + 2.0 * smoothstep(100.0, 1500.0, wd)).rgb; radiance = mix(radiance, rf, smoothstep(5200.0, 3000.0, wd));
        }
        #include <lights_fragment_end>`)
        /* yüzeyin alttan görünüşü: tepede parlak gökyüzü penceresi, kenarlarda ayna gibi koyu su */
        .replace('#include <opaque_fragment>', `
        if (uUnder.w > 0.0) { vec3 vd = normalize(vWPos - cameraPosition); float up = max(vd.y, 0.0), rp = seaSl.x * 0.8 + seaSl.y * 0.7, win = smoothstep(0.52, 0.78, up + rp * 0.5); vec3 sky = textureLod(uSkyEnv, normalize(vec3(vd.x * 0.45 + seaSl.x, 1.0, vd.z * 0.45 + seaSl.y)), 2.0).rgb; float sp = pow(clamp(1.0 - abs(rp) * 5.0, 0.0, 1.0), 6.0); outgoingLight = mix(uUnder.rgb * (0.8 + 2.2 * sp), sky * vec3(0.55, 0.85, 0.9) * (0.7 + sp), win) * 1.5; }
        #include <opaque_fragment>`);
    } });
  }
  /* Kamerayla birlikte kayan halka ızgara: yakında sık, ufka doğru seyrek */
  function geometry() {
    const seg = 160, rings = 110, pos = [0, 0, 0], nor = [0, 1, 0], idx = [];
    for (let r = 1; r <= rings; r++) { const k = r / rings, rad = 3 * r + 26000 * Math.pow(k, 5.2); for (let s = 0; s < seg; s++) { const a = s / seg * TAU; pos.push(Math.cos(a) * rad, 0, Math.sin(a) * rad); nor.push(0, 1, 0); } }
    for (let s = 0; s < seg; s++) idx.push(0, 1 + (s + 1) % seg, 1 + s);
    for (let r = 0; r < rings - 1; r++) for (let s = 0; s < seg; s++) { const a = 1 + r * seg + s, b = 1 + r * seg + (s + 1) % seg, c = a + seg, d = b + seg; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
  }
  function build(lands, color) {
    if (!S.mat) { S.mat = material(); S.mesh = new THREE.Mesh(geometry(), S.mat); S.mesh.frustumCulled = false; S.mesh.receiveShadow = true; S.mesh.position.y = WATER_Y; Gfx.scene.add(S.mesh); Gfx.hideRefl.push(S.mesh); }
    const l = lands.slice(0, 8).map(r => new THREE.Vector4(r.x0, r.z0, r.x1, r.z1)); while (l.length < 8) l.push(new THREE.Vector4(1, 1, 0, 0));
    U.uLand.value = l; U.uSeaC.value.set(color); if (typeof Terrain !== 'undefined') { U.uIsl.value = Terrain.tex; U.uIslR.value.set(Terrain.X0, Terrain.Z0, 1 / (Terrain.X1 - Terrain.X0), 1 / (Terrain.Z1 - Terrain.Z0)); }
  }
  function update(dt) {
    S.t += dt; U.uSeaT.value = S.t; U.uSeaK.value = S.power; Wake.draw();
    if (S.mesh) { const c = Gfx.camera.position; S.mesh.position.x = Math.round(c.x / 3) * 3; S.mesh.position.z = Math.round(c.z / 3) * 3; }
  }
  /* Dümen suyu: teknelerin ardında genişleyip dağılan köpük şeridi */
  const Wake = (() => {
    const MT = 9, N = 84, V = MT * N * 3, pos = new Float32Array(V * 3), col = new Float32Array(V * 4), uv = new Float32Array(V * 2), T = []; let mesh = null, geo = null;
    function init() {
      geo = new THREE.BufferGeometry(); const nor = new Float32Array(V * 3), ix = []; for (let i = 0; i < V; i++) nor[i * 3 + 1] = 1; for (let t = 0; t < MT; t++) for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) { const a = (t * N + i) * 3 + k; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage)); geo.setIndex(ix);
      const m = Gfx.std({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }, { lambert: true, key: 'wake', hook(sh) {
        sh.uniforms.uSeaN = U.uSeaN; sh.uniforms.uSeaT = U.uSeaT; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWk;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWk = uv;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWk; uniform sampler2D uSeaN; uniform float uSeaT;').replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 p = vWPos.xz; float n = texture2D(uSeaN, p * 0.21 + uSeaT * 0.012).x * 0.5 + texture2D(uSeaN, p.yx * 0.083 - uSeaT * 0.007).y * 0.5, e = abs(vWk.x), k = diffuseColor.a, rim = smoothstep(0.5, 0.92, e) * smoothstep(1.0, 0.94, e), core = smoothstep(0.75, 0.1, e); float th = 1.0 - k * (0.55 + 0.45 * max(core, rim)); diffuseColor.rgb = vec3(0.86, 0.92, 0.94); diffuseColor.a = smoothstep(th * 0.5 + 0.24, th * 0.5 + 0.44, n + 0.10 * rim) * min(0.9, k * 1.3) * smoothstep(1.0, 0.86, e); }`);
      } }); mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.receiveShadow = true; Gfx.scene.add(mesh);
    }
    function reset() { T.length = 0; if (geo) geo.setDrawRange(0, 0); }
    /* id: tekne; w: gövde yarı genişliği; k: köpük gücü 0..1 */
    function add(id, x, z, w, k) {
      let t = T.find(q => q.id === id); if (!t) { if (T.length >= MT) { let o = 0; for (let i = 1; i < T.length; i++) if (T[i].seen < T[o].seen) o = i; T.splice(o, 1); } t = { id, p: [], seen: 0 }; T.push(t); } t.seen = S.t; t.w = w; const l = t.p[0]; if (l && Math.hypot(l.x - x, l.z - z) > 60) t.p.length = 0;
      if (!l || Math.hypot(l.x - x, l.z - z) > 1.7) { t.p.unshift({ x, z, t: S.t, k }); if (t.p.length > N - 1) t.p.length = N - 1; } t.hx = x; t.hz = z; t.hk = k;
    }
    function draw() {
      if (!T.length) return; if (!mesh) init(); let n = 0; const LIFE = 7.5;
      for (const t of T) { const P = t.p; while (P.length && S.t - P[P.length - 1].t > LIFE) P.pop(); let nx = 1, nz = 0; for (let i = 0; i < N; i++) { const q = i === 0 ? { x: t.hx, z: t.hz, t: S.t, k: t.hk } : P[Math.min(i - 1, P.length - 1)] || { x: t.hx, z: t.hz, t: 0, k: 0 }, r = P[Math.min(i, P.length - 1)] || q, dx = q.x - r.x, dz = q.z - r.z, l = Math.hypot(dx, dz); if (l > 0.05) { nx = -dz / l; nz = dx / l; } const a = clamp((S.t - q.t) / LIFE, 0, 1), w = t.w * (0.9 + 3.6 * Math.pow(a, 0.72)), al = P.length < 2 ? 0 : q.k * Math.pow(1 - a, 1.4) * (i >= P.length ? 0 : 1);
        for (let k = 0; k < 3; k++) { const s = k - 1, v = n * 3 + k, x = q.x + nx * w * s, z = q.z + nz * w * s; pos[v * 3] = x; pos[v * 3 + 1] = height(x, z) + 0.06; pos[v * 3 + 2] = z; col[v * 4] = col[v * 4 + 1] = col[v * 4 + 2] = 1; col[v * 4 + 3] = al; uv[v * 2] = s; uv[v * 2 + 1] = i; } n++; } }
      geo.setDrawRange(0, T.length * (N - 1) * 12); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = geo.attributes.uv.needsUpdate = true;
    }
    return { add, draw, reset };
  })();
  return { build, update, height, slope, shelter, S, U, Wake };
})();
