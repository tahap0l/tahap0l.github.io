'use strict';
/* Efektler: patlama, kıvılcım, enkaz parçaları, moloz yığını, yanık izi, duman sütunu, su sıçraması */

const Fx = (() => {
  let debrisMesh = null, rubbleMesh = null, scorchMesh = null;
  const DEB_MAX = 220, RUB_MAX = 520, SCO_MAX = 72;
  const deb = [];
  const emitters = [];
  let rubN = 0, scoN = 0;
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  const _c = new THREE.Color();

  function rnd(a, b) { return a + Math.random() * (b - a); }

  function init() {
    const scene = Gfx.scene;
    const box = new THREE.BoxGeometry(1, 1, 1);
    const rock = new THREE.IcosahedronGeometry(0.62, 0); { const q = rock.attributes.position; for (let i = 0; i < q.count; i++) { const h = Math.abs(Math.sin(Math.round(q.getX(i) * 50) * 12.9 + Math.round(q.getY(i) * 50) * 78.2 + Math.round(q.getZ(i) * 50) * 37.7) * 43758.5) % 1, k = 0.62 + h * 0.7; q.setXYZ(i, q.getX(i) * k * 1.15, q.getY(i) * k * 0.72, q.getZ(i) * k); } rock.computeVertexNormals(); }
    debrisMesh = new THREE.InstancedMesh(rock, Gfx.std({}, { lambert: true }), DEB_MAX);
    debrisMesh.frustumCulled = false; debrisMesh.count = 0; debrisMesh.castShadow = false;
    debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    debrisMesh.setColorAt(0, _c.setRGB(1, 1, 1));
    scene.add(debrisMesh);

    rubbleMesh = new THREE.InstancedMesh(box, Gfx.std({}, { lambert: true }), RUB_MAX);
    rubbleMesh.frustumCulled = false; rubbleMesh.count = 0; rubbleMesh.receiveShadow = true;
    rubbleMesh.setColorAt(0, _c.setRGB(1, 1, 1));
    scene.add(rubbleMesh);

    const pg = new THREE.PlaneGeometry(1, 1); pg.rotateX(-Math.PI / 2);
    scorchMesh = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({
      map: Tex.t.scorch, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4
    }), SCO_MAX);
    scorchMesh.frustumCulled = false; scorchMesh.count = 0; scorchMesh.renderOrder = 2;
    scene.add(scorchMesh);
  }

  function reset() {
    deb.length = 0; emitters.length = 0; rubN = 0; scoN = 0;
    if (debrisMesh) { debrisMesh.count = 0; rubbleMesh.count = 0; scorchMesh.count = 0; }
    Gfx.fire.clear(); Gfx.smoke.clear();
  }

  /* Genel patlama. size: 1 küçük (dron), 2 roket, 4 bomba/tank, 8 dev */
  /* Patlamalar göklerden de görülsün diye iridir; kameranın dibinde olursa ekranı kapatmasın diye küçülür */
  function near(x, y, z, s) { const c = Gfx.camera.position, d = Math.hypot(x - c.x, y - c.y, z - c.z); return clamp(d / (120 * Math.sqrt(s)), 0.3, 1); }
  function explosion(x, y, z, size, opt) {
    const F = Gfx.fire, S = Gfx.smoke, s = size * near(x, y, z, size), sq = Math.sqrt(s);
    const tint = (opt && opt.tint) || [1, 1, 1];
    F.emit(x, y, z, 0, 0, 0, 0.16, 12 * s, 26 * s, 9 * tint[0], 7.5 * tint[1], 5 * tint[2], 1, 0, 0);
    const nf = Math.round(9 + 6 * s);
    for (let i = 0; i < nf; i++) {
      const a = rnd(0, TAU), u = rnd(-0.4, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), sp = rnd(4, 14) * sq;
      const w = rnd(0.6, 1.2);
      F.emit(x + rnd(-1, 1) * s, y + rnd(-1, 1) * s, z + rnd(-1, 1) * s, Math.cos(a) * k * sp, u * sp, Math.sin(a) * k * sp,
        rnd(0.45, 1.05), rnd(3, 6) * s, rnd(7, 12) * s, 5.2 * w * tint[0], 2.3 * w * tint[1], 0.6 * w * tint[2], 0.9, 2.6, 3);
    }
    const ns = Math.round(10 + 8 * s);
    for (let i = 0; i < ns; i++) {
      const a = rnd(0, TAU), u = rnd(-0.5, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), sp = rnd(30, 90) * (0.7 + 0.15 * s);
      F.emit(x, y, z, Math.cos(a) * k * sp, u * sp, Math.sin(a) * k * sp, rnd(0.4, 1.1), 0.75 + 0.25 * s, 0.12, 15, 8.5, 2.6, 1, 1.0, -26);
    }
    if (!(opt && opt.noSmoke)) {
      const nm = Math.round(5 + 4 * s);
      for (let i = 0; i < nm; i++) {
        const a = rnd(0, TAU), sp = rnd(2, 8) * sq, g = rnd(0.08, 0.16);
        S.emit(x + rnd(-2, 2) * s, y + rnd(-1, 2) * s, z + rnd(-2, 2) * s, Math.cos(a) * sp, rnd(2, 7) * sq, Math.sin(a) * sp,
          rnd(2.4, 5), 4.5 * s, rnd(12, 18) * s, g, g, g, 0.55, 1.5, 2.2);
      }
    }
    Gfx.flash(x, y + 2, z, 26000 * s * s * (0.3 + 0.6 * Sky.st.night), 0.32 + 0.05 * s, opt && opt.light);
  }

  /* Mermi isabeti: birkaç kıvılcım + toz */
  /* Işık okunun patlaması: ışık küresi, dışa fırlayan ışık iğneleri, yayılan halka. L: okçunun ışık renkleri (Look.neon), yoksa mor-mavi */
  const NOVA = { C: [[3, 0.42, 7.5], [0.3, 1.1, 7.5], [0.35, 2.6, 6.5]], a: [5, 4, 12], b: [1.9, 0.35, 5.5], h: 0x7d5cff };
  function hues(L) {
    if (!L || L === Look.neon(0)) return NOVA; if (L.V) return L.V; const [A, B, W] = L, m = A.map((v, i) => (v + B[i]) * 0.5), M = Math.max(...m);
    return (L.V = { C: [B.map(v => v * 7.5), A.map(v => v * 7.5), m.map(v => v * 7.5)], a: W.map(v => v * 12), b: B.map(v => v * 5.5), h: new THREE.Color(m[0] / M, m[1] / M, m[2] / M).getHex() });
  }
  function nova(x, y, z, size, L) {
    const F = Gfx.fire, s = size * near(x, y, z, size), sq = Math.sqrt(s), V = hues(L), C = V.C;
    F.emit(x, y, z, 0, 0, 0, 0.12, 8 * s, 19 * s, V.a[0], V.a[1], V.a[2], 1, 0, 0); F.emit(x, y, z, 0, 0, 0, 0.34, 5 * s, 16 * s, V.b[0], V.b[1], V.b[2], 0.8, 0, 0);
    for (let i = 0, n = Math.round(9 + 8 * s); i < n; i++) { const a = rnd(0, TAU), u = rnd(-0.7, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), v = rnd(8, 24) * sq, c = C[i % 3], w = rnd(0.5, 1); F.emit(x, y, z, Math.cos(a) * k * v, u * v, Math.sin(a) * k * v, rnd(0.3, 0.7), rnd(2.2, 4.4) * s, 0.4 * s, c[0] * w, c[1] * w, c[2] * w, 0.85, 3, 0); }
    for (let i = 0, n = Math.round(12 + 10 * s); i < n; i++) { const a = rnd(0, TAU), u = rnd(-0.6, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), v = rnd(45, 120) * (0.7 + 0.15 * s), c = C[i % 3]; F.emit(x, y, z, Math.cos(a) * k * v, u * v, Math.sin(a) * k * v, rnd(0.25, 0.6), 0.6 + 0.2 * s, 0.08, c[0] * 2, c[1] * 2 + 1, c[2] * 1.6, 1, 1.5, -10); }
    for (let i = 0, n = Math.round(18 + 5 * s); i < n; i++) { const a = i / n * TAU, v = 32 * sq, c = C[i & 1]; F.emit(x, y, z, Math.cos(a) * v, 0, Math.sin(a) * v, 0.42, 1.5 * s, 0.25, c[0], c[1], c[2], 0.9, 1.7, 0); }
    Gfx.flash(x, y + 1, z, 17000 * s * s * (0.3 + 0.6 * Sky.st.night), 0.28 + 0.05 * s, V.h);
  }
  function sparks(x, y, z, n, dusty) {
    const F = Gfx.fire;
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), u = rnd(-0.3, 1), k = Math.sqrt(Math.max(0, 1 - u * u)), sp = rnd(12, 42);
      F.emit(x, y, z, Math.cos(a) * k * sp, u * sp, Math.sin(a) * k * sp, rnd(0.2, 0.55), 0.5, 0.1, 15, 9.5, 3.4, 1, 1.5, -24);
    }
    { const k = near(x, y, z, 0.3); F.emit(x, y, z, 0, 0, 0, 0.08, 2.2 * k, 4.5 * k, 6, 4.5, 2.4, 1, 0, 0); }
    if (dusty) Gfx.smoke.emit(x, y, z, rnd(-3, 3), rnd(1, 4), rnd(-3, 3), rnd(0.8, 1.5), 1.5, 6, 0.5, 0.48, 0.44, 0.4, 2, 0);
  }

  /* Savrulan kutu parçaları */
  function debris(x, y, z, n, speed, col, size) {
    for (let i = 0; i < n; i++) {
      if (deb.length >= DEB_MAX) deb.shift();
      const a = rnd(0, TAU), u = rnd(0.1, 1), k = Math.sqrt(1 - u * u), sp = rnd(0.35, 1) * speed;
      const g = rnd(0.7, 1.1);
      deb.push({
        x, y, z, vx: Math.cos(a) * k * sp, vy: u * sp, vz: Math.sin(a) * k * sp,
        rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), wx: rnd(-7, 7), wy: rnd(-7, 7), wz: rnd(-7, 7),
        sx: size * rnd(0.5, 1.5), sy: size * rnd(0.3, 1), sz: size * rnd(0.5, 1.5),
        life: rnd(1.6, 3.2), r: col[0] * g, g: col[1] * g, b: col[2] * g
      });
    }
  }

  /* Yıkılan binadan geriye kalan moloz */
  function rubble(x, z, w, d, col) {
    const n = clamp(Math.round((w + d) / 12), 4, 10);
    for (let i = 0; i < n; i++) {
      const idx = rubN % RUB_MAX; rubN++;
      const sx = rnd(0.12, 0.3) * w, sz = rnd(0.12, 0.3) * d, sy = rnd(1.2, 4.5);
      _p.set(x + rnd(-0.42, 0.42) * w, sy * 0.3, z + rnd(-0.42, 0.42) * d);
      _e.set(rnd(-0.35, 0.35), rnd(0, TAU), rnd(-0.35, 0.35)); _q.setFromEuler(_e);
      _s.set(sx, sy, sz);
      _m.compose(_p, _q, _s);
      rubbleMesh.setMatrixAt(idx, _m);
      const g = rnd(0.28, 0.5);
      rubbleMesh.setColorAt(idx, _c.setRGB(col[0] * g, col[1] * g, col[2] * g));
    }
    rubbleMesh.count = Math.min(rubN, RUB_MAX);
    rubbleMesh.instanceMatrix.needsUpdate = true;
    rubbleMesh.instanceColor.needsUpdate = true;
  }

  function scorch(x, y, z, size) {
    const idx = scoN % SCO_MAX; scoN++;
    _p.set(x, y + 0.14, z); _e.set(0, rnd(0, TAU), 0); _q.setFromEuler(_e); _s.set(size, 1, size);
    _m.compose(_p, _q, _s);
    scorchMesh.setMatrixAt(idx, _m);
    scorchMesh.count = Math.min(scoN, SCO_MAX);
    scorchMesh.instanceMatrix.needsUpdate = true;
  }

  /* Bir süre tüten duman sütunu (yanan enkaz) */
  function smokeColumn(x, y, z, dur, size) {
    if (emitters.length >= 14) emitters.shift();
    emitters.push({ x, y, z, t: 0, dur, size, acc: 0 });
  }

  function splash(x, z, size) {
    const S = Gfx.smoke;
    const n = Math.round(8 + 6 * size);
    for (let i = 0; i < n; i++) {
      const a = rnd(0, TAU), sp = rnd(2, 9) * size;
      S.emit(x, WATER_Y + 0.5, z, Math.cos(a) * sp, rnd(12, 30) * Math.sqrt(size), Math.sin(a) * sp, rnd(0.9, 1.6), 2 * size, 7 * size, 0.82, 0.88, 0.92, 0.6, 0.6, -26);
    }
  }

  /* Uçak kanat ucu izi / füze dumanı gibi tek parçacıklar */
  function trail(x, y, z, size, life, g, alpha) {
    Gfx.smoke.emit(x, y, z, rnd(-0.6, 0.6), rnd(-0.2, 0.8), rnd(-0.6, 0.6), life, size, size * 3.2, g, g, g, alpha, 0.5, 0.6);
  }
  /* Namlu alevi: parlak çekirdek, öne uzayan alev dili ve yana saçılan kısa çizgiler */
  function muzzle(x, y, z, dx, dy, dz, k) {
    const F = Gfx.fire; F.emit(x, y, z, 0, 0, 0, 0.045, 0.42 * k, 0.2 * k, 10, 7.5, 3.6, 1, 0, 0); const n = 3;
    for (let i = 1; i <= n; i++) F.emit(x + dx * 0.24 * k * i, y + dy * 0.24 * k * i, z + dz * 0.24 * k * i, dx * 6 * i, dy * 6 * i, dz * 6 * i, 0.04 + 0.01 * i, (0.44 - 0.09 * i) * k * rnd(0.8, 1.2), 0.34 * k, 7.5, 4.2, 1.3, 0.9, 0, 0);
    for (let i = 0; i < 4; i++) { const v = rnd(26, 60) * Math.sqrt(k), q = v * 0.42; F.emit(x, y, z, dx * v + rnd(-q, q), dy * v + rnd(-q, q), dz * v + rnd(-q, q), rnd(0.05, 0.1), 0.5 * k, 0.05, 13, 8, 2.8, 1, 2, 0); }
  }
  function glow(x, y, z, size, life, r, g, b) {
    Gfx.fire.emit(x, y, z, 0, 0, 0, life, size, size * 0.4, r, g, b, 1, 0, 0);
  }

  function update(dt) {
    /* enkaz */
    let n = 0; const cp = Gfx.camera.position;
    for (let i = deb.length - 1; i >= 0; i--) {
      const p = deb[i];
      p.life -= dt;
      if (p.life <= 0) { deb.splice(i, 1); continue; }
      p.vy -= 28 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const gy = City.groundY(p.x, p.z) + 0.3;
      if (p.y < gy) {
        p.y = gy;
        if (gy < -1) { p.life = 0; continue; }
        p.vy = -p.vy * 0.28; p.vx *= 0.55; p.vz *= 0.55; p.wx *= 0.4; p.wy *= 0.4; p.wz *= 0.4;
      }
      p.rx += p.wx * dt; p.ry += p.wy * dt; p.rz += p.wz * dt;
    }
    for (let i = 0; i < deb.length && n < DEB_MAX; i++) {
      const p = deb[i];
      const k = Math.min(1, p.life / 0.5) * smoothstep(1.5, 11, Math.hypot(p.x - cp.x, p.y - cp.y, p.z - cp.z));
      _p.set(p.x, p.y, p.z); _e.set(p.rx, p.ry, p.rz); _q.setFromEuler(_e); _s.set(p.sx * k, p.sy * k, p.sz * k);
      _m.compose(_p, _q, _s);
      debrisMesh.setMatrixAt(n, _m);
      debrisMesh.setColorAt(n, _c.setRGB(p.r, p.g, p.b));
      n++;
    }
    debrisMesh.count = n;
    if (n > 0) { debrisMesh.instanceMatrix.needsUpdate = true; debrisMesh.instanceColor.needsUpdate = true; }

    /* duman sütunları */
    for (let i = emitters.length - 1; i >= 0; i--) {
      const e = emitters[i];
      e.t += dt; e.acc += dt;
      if (e.t > e.dur) { emitters.splice(i, 1); continue; }
      const k = 1 - e.t / e.dur;
      while (e.acc > 0.11) {
        e.acc -= 0.11;
        const g = rnd(0.045, 0.16), w = rnd(0.7, 1.35);       // rüzgârla yana yatar, yükseldikçe açılır ve seyrelir
        Gfx.smoke.emit(e.x + rnd(-1, 1) * e.size, e.y, e.z + rnd(-1, 1) * e.size, 5.6 * w + rnd(-1.8, 1.8), rnd(6, 13.5), 1.8 * w + rnd(-1.8, 1.8),
          rnd(4.2, 10.5), 2.4 * e.size, rnd(8, 21) * e.size, g * 1.05, g, g * 0.94, 0.5 * (0.35 + 0.65 * k), 0.2, 0.35);
        if (k > 0.45 && Math.random() < 0.7) {
          Gfx.fire.emit(e.x + rnd(-1, 1) * e.size, e.y + rnd(0, 1.5), e.z + rnd(-1, 1) * e.size, rnd(-1, 1), rnd(3, 8), rnd(-1, 1),
            rnd(0.35, 0.7), 2.4 * e.size, 0.8 * e.size, 4.5, 1.9, 0.45, 0.9, 0.5, 3);
        }
      }
    }
  }

  return { init, reset, update, explosion, nova, muzzle, sparks, debris, rubble, scorch, smokeColumn, splash, trail, glow };
})();
