'use strict';
/* Saat ve hava. Sektörün kendi göğünün üstüne oyuncunun seçtiği saat (şafak, gündüz, gün batımı, gece) ve hava (açık, kapalı, yağmur, fırtına, sis) biner.
   Yağmur damlaları, yerdeki sıçramalar, şimşek ve gök gürültüsü de burada üretilir */

const Weather = (() => {
  const TIMES = [['', 'Sektörün saati'], ['dawn', 'Şafak'], ['day', 'Gündüz'], ['dusk', 'Gün batımı'], ['night', 'Gece']];
  const KINDS = [['', 'Sektörün havası'], ['clear', 'Açık'], ['cloud', 'Kapalı'], ['rain', 'Yağmur'], ['storm', 'Fırtına'], ['fog', 'Sis']];
  const N = 7000, BOX = 46, H = 30;
  let mesh = null, U = null, bolts = null, k = 0, want = null, busyT = 0, nextL = 6, fl = 0, flP = 0, boltT = 0, segs = [], thunder = [], splashT = 0, lastCam = new THREE.Vector3(), cv = new THREE.Vector3(), envLate = 0;

  /* Ufuk (sis) rengi, saat:hava için önceden ölçüldü (tools/t_sisrengi.js yazar ve denetler) */
  const FOG = {
    'dawn:': [0.634, 0.522, 0.482], 'dawn:clear': [0.599, 0.522, 0.501], 'dawn:cloud': [0.377, 0.317, 0.308], 'dawn:rain': [0.339, 0.284, 0.274], 'dawn:storm': [0.313, 0.261, 0.248], 'dawn:fog': [0.455, 0.368, 0.346],
    'day:': [0.483, 0.596, 0.694], 'day:clear': [0.355, 0.52, 0.657], 'day:cloud': [0.327, 0.404, 0.473], 'day:rain': [0.263, 0.339, 0.402], 'day:storm': [0.233, 0.305, 0.362], 'day:fog': [0.44, 0.512, 0.579],
    'dusk:': [0.449, 0.386, 0.371], 'dusk:clear': [0.366, 0.366, 0.382], 'dusk:cloud': [0.298, 0.263, 0.264], 'dusk:rain': [0.261, 0.232, 0.231], 'dusk:storm': [0.237, 0.21, 0.208], 'dusk:fog': [0.361, 0.304, 0.295],
    'night:': [0.0562, 0.0444, 0.0456], 'night:clear': [0.0555, 0.0421, 0.0413], 'night:cloud': [0.0467, 0.0359, 0.035], 'night:rain': [0.042, 0.0315, 0.0296], 'night:storm': [0.0389, 0.0291, 0.0271], 'night:fog': [0.0544, 0.0451, 0.0484]
  };
  /* Sektör + seçimler → gök ayarı: [ad, üstüne yazılanlar, ufuk rengi] */
  let host = null;                                      // çevrimiçi: saati ve havayı odanın sahibi seçer
  const box = () => host || Save.opt, opt = (what) => box()[what] || '';
  function follow(v) { host = v; }
  const resolve = (i) => resolveAs(SKY[opt('time')] ? opt('time') : SECTORS[i].sky, opt('weather'));
  function resolveAs(name, kind) {
    const b = SKY[name], up = (x, y) => Math.max(x || 0, y); let o = {};
    switch (kind) {
      case 'clear': o = { cover: 0.16, haze: b.haze * 0.8, wet: 0, rain: 0 }; break;
      case 'cloud': o = { cover: 0.84, fog: b.fog * 1.7, rays: 0, sat: b.sat * 0.95, rain: 0 }; break;
      case 'rain': o = { cover: 0.95, storm: 0.5, fog: b.fog * 3.4, rays: 0, wet: 1, rain: 0.7, windowGlow: up(b.windowGlow, 0.7), lampGlow: up(b.lampGlow, 0.35), signGlow: up(b.signGlow, 1.1), glowDot: up(b.glowDot, 0.5), night: up(b.night, 0.18), key: b.key * 0.76, con: b.con * 1.04 }; break;
      case 'storm': o = { cover: 1, storm: 1, fog: b.fog * 4.2, rays: 0, wet: 1, rain: 1, windowGlow: up(b.windowGlow, 1), lampGlow: up(b.lampGlow, 0.7), signGlow: up(b.signGlow, 1.7), glowDot: up(b.glowDot, 0.8), night: up(b.night, 0.35), key: b.key * 0.56, con: b.con * 1.08, sat: b.sat * 0.92 }; break;
      case 'fog': o = { cover: 0.66, haze: b.haze * 1.5, fog: b.fog * 15, fogFall: 0.0075, rays: 0.02, rain: 0, wet: up(b.wet, 0.25), windowGlow: up(b.windowGlow, 0.5), lampGlow: up(b.lampGlow, 0.45), signGlow: up(b.signGlow, 1), glowDot: up(b.glowDot, 0.5), night: up(b.night, 0.12) }; break;
    }
    return [name, o, FOG[name + ':' + kind]];
  }
  /* Şehir kurulurken: gökyüzü bir kerede pişer */
  function bake(i) { const r = resolve(i); Gfx.applySky(r[0], r[1], false, r[2]); want = null; k = Gfx.preset.rain || 0; }
  /* Oyun sürerken: gök parça parça pişer ve yumuşakça geçer; meşgulse sıraya girer */
  function change() { want = resolve(City.sectorIdx); }
  function flush() { if (!want) return; const r = want; if (!Gfx.applySky(r[0], r[1], City.syncSky, r[2])) return; want = null; envLate = 1; }

  function cycle(what) {
    const L = what === 'time' ? TIMES : KINDS, cur = L.findIndex(x => x[0] === opt(what)), n = (cur + 1) % L.length; pick(what, L[n][0]);
    Hud.banner(L[n][1].toLocaleUpperCase('tr'), what === 'time' ? 'Saat değişti' : 'Hava değişti', 'info');
  }
  function pick(what, v) { box()[what] = v; if (!host) Save.saveOpt(); change(); }

  /* ---------------- yağmur ---------------- */
  function make() {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(N * 4), r = new RNG(41); for (let i = 0; i < N * 4; i++) s[i] = r.next(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = N;
    U = { uCam: { value: new THREE.Vector3() }, uOff: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(0, -15, 0) }, uCol: { value: new THREE.Color(0.6, 0.7, 0.8) }, uA: { value: 0 }, uPx: { value: 0.0012 }, uHp: { value: new THREE.Vector4(0, 0, 0, 0) }, uHd: { value: new THREE.Vector3(0, 0, -1) } };
    const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `
      attribute vec4 aSeed; uniform vec3 uCam, uOff, uVel, uHd; uniform vec4 uHp; uniform float uPx; varying vec2 vQ; varying float vA, vL;
      void main() {
        vec3 box = vec3(${BOX}.0, ${H}.0, ${BOX}.0); vec3 p = mod(aSeed.xyz * box + uOff * (0.86 + 0.28 * aSeed.w) - uCam, box) - box * 0.5; float d = length(p);
        vec3 a = p + uCam, st = uVel * (0.014 + 0.008 * aSeed.w), b = a - st; vec3 e = normalize(cameraPosition - a), s = normalize(cross(st, e)); float w = max(0.0035, d * uPx);
        vec3 q = mix(a, b, position.y) + s * position.x * w; vQ = vec2(position.x, position.y);
        vA = smoothstep(${(BOX / 2).toFixed(2)}, ${(BOX / 4).toFixed(2)}, d) * smoothstep(0.35, 1.6, d) * min(1.0, 0.0045 / w + 0.35);
        vec3 hv = q - uHp.xyz; float hl = length(hv), hc = dot(hv / max(hl, 0.01), uHd); vL = uHp.w * smoothstep(0.86, 0.98, hc) * 22.0 / (6.0 + hl * hl * 0.12);
        gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0);
      }`, fragmentShader: `
      uniform vec3 uCol; uniform float uA; varying vec2 vQ; varying float vA, vL;
      void main() { float k = (1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.25, vQ.y) * (1.0 - smoothstep(0.45, 1.0, vQ.y)); gl_FragColor = vec4(uCol * (1.0 + vL * vec3(1.0, 0.92, 0.78)), k * vA * uA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 30; mesh.visible = false; Gfx.scene.add(mesh); Gfx.hideRefl.push(mesh);
    bolts = new Gfx.Bolts(90); Gfx.scene.add(bolts.mesh);
  }

  /* Çatallı şimşek: orta noktalar rastgele kaydırılarak bölünür */
  function strike(x, y, z, near) {
    segs = []; const gy = Math.max(0, City.groundY(x, z)), run = (ax, ay, az, bx, by, bz, n, w, j) => {
      let P = [[ax, ay, az], [bx, by, bz]]; for (let s = 0; s < n; s++) { const Q = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], m = [0, 1, 2].map(q => (a[q] + b[q]) / 2 + (Math.random() - 0.5) * j / Math.pow(1.75, s) * (q === 1 ? 0.35 : 1)); Q.push(m, b); } P = Q; }
      for (let i = 1; i < P.length; i++) segs.push([P[i - 1], P[i], w]); return P;
    };
    const x0 = x + (Math.random() - 0.5) * 340, z0 = z + (Math.random() - 0.5) * 340, M = run(x0, 760, z0, x, gy, z, 5, 2.6, 190);
    for (let b = 0; b < 3; b++) { const a = M[6 + Math.floor(Math.random() * 14)], l = 90 + Math.random() * 170, t = Math.random() * TAU; run(a[0], a[1], a[2], a[0] + Math.cos(t) * l, a[1] - l * (0.6 + Math.random() * 0.7), a[2] + Math.sin(t) * l, 3, 1.1, 60); }
    boltT = 0.42; flP = 1; fl = 1; const d = Math.hypot(x - Gfx.camera.position.x, z - Gfx.camera.position.z); thunder.push({ t: clamp(d / 343, 0.05, 6), d }); Gfx.flash(x, gy + 30, z, 160000, 0.35, 0xbcd2ff); if (near) { Fx.sparks(x, gy + 1, z, 24, true); Fx.explosion(x, gy, z, 1.2, { noSmoke: true }); }
  }
  function lightning(dt) {
    nextL -= dt; if (nextL <= 0) { nextL = 3.5 + Math.random() * 9; const c = Gfx.camera, f = _f.set(0, 0, -1).transformDirection(c.matrixWorld), a = Math.atan2(f.x, f.z) + (Math.random() - 0.5) * 1.5, d = 500 + Math.random() * 1900; strike(c.position.x + Math.sin(a) * d, 0, c.position.z + Math.cos(a) * d); }
  }
  const _f = new THREE.Vector3(), COLB = [22, 27, 40], _w = { x: 0, y: 0, z: 0, k: 0 };

  /* Ayna görüntüsü (yüksek ve ultra): ıslak sokakta yol düzlemi, kıyıda ve denizde su düzlemi */
  let mir = 0;
  function mirror() {
    if (!Gfx.q.refl) return; const c = Gfx.camera.position, wet = Gfx.preset.wet || 0, land = City.isLand(c.x, c.z), E = City.E, near = Math.abs(c.x) > E - 60 || Math.abs(c.z) > E - 60 || (c.x > City.riverX0 - 25 && c.x < City.riverX1 + 25); let m = 0;
    if (land && c.x < E + 2 && wet > 0.2 && c.y < (mir === 1 ? 46 : 38) && c.y > 0) m = 1; else if ((!land || near) && c.y > WATER_Y + 0.3 && c.y < (mir === 2 ? 130 : 110)) m = 2;
    if (m !== mir) { mir = m; Gfx.setRefl(m > 0, m === 1 ? 0 : WATER_Y); }
  }

  /* ---------------- her kare ---------------- */
  let dry = 0, hid = false;
  function hide(on) { hid = on; if (on && mesh) mesh.visible = false; }
  function update(dt, play) {
    mirror();
    flush(); if (envLate > 0 && !want && !Sky.busy) { envLate = 0; City.recapture(true); }
    const p = Gfx.preset, goal = p.rain || 0; k = damp(k, goal, 1.1, dt); if (k < 0.004) k = 0;
    if (play) for (const w of ['time', 'weather']) if (Input.take(w)) { if (host && !host.free) { Hud.banner('SAAT VE HAVA', 'Odanın sahibi seçer', 'info'); Sfx.deny(); } else { cycle(w); if (Online.on) Online.sky(); } }
    const storm = (p.storm || 0) > 0.8; if (storm && Game.state !== 'summary') lightning(dt);
    for (let i = thunder.length - 1; i >= 0; i--) { const q = thunder[i]; q.t -= dt; if (q.t <= 0) { Sfx.thunder(q.d); thunder.splice(i, 1); } }
    if (fl > 0) { flP -= dt * 5; if (flP < 0) { flP = Math.random() < 0.55 && fl > 0.3 ? 0.8 : 0; fl = flP > 0 ? fl * 0.6 : 0; } const v = Math.max(0, flP) * fl; Sky.flash(v * 1.5); Gfx.fx.exposure = 1 + v * 0.55; if (fl <= 0) { Sky.flash(0); Gfx.fx.exposure = 1; } }
    if (!mesh) { if (k <= 0 && !storm) return; make(); }
    /* şimşek çizgisi */
    if (boltT > 0 || bolts.n) { bolts.begin(); if (boltT > 0) { boltT -= dt; const v = Math.max(0, boltT / 0.42) * (0.55 + 0.45 * Math.random()); for (const s of segs) { const a = s[0], b = s[1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; bolts.add((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, dx / l, dy / l, dz / l, l * 1.04, s[2], COLB[0] * v, COLB[1] * v, COLB[2] * v); } } bolts.end(); }
    const c = Gfx.camera, under = Gfx.shared.uUnder.value.w > 0; mesh.visible = k > 0 && !under; const cov = k > 0 && typeof Trackside !== 'undefined' && Trackside.roof(c.position.x, c.position.y, c.position.z); dry = damp(dry, cov ? 1 : 0, 7, dt); Sfx.rain((play && !under ? k : k * 0.35) * (1 - 0.6 * dry), Gfx.inner && Gfx.inner.on || cov); if (!mesh.visible) { lastCam.copy(c.position); return; }
    cv.copy(c.position).sub(lastCam).divideScalar(Math.max(dt, 0.004)); lastCam.copy(c.position); if (cv.length() > 420) cv.set(0, 0, 0);
    const tw = Twister.wind(c.position.x, c.position.y, c.position.z, _w), wx = (storm ? 6.5 : 2.2) + tw.x * 0.4, wz = (storm ? -4 : 1.4) + tw.z * 0.4, vy = -15 + tw.y * 0.3; U.uOff.value.x = (U.uOff.value.x + wx * dt) % 4600; U.uOff.value.y = (U.uOff.value.y + vy * dt) % 3000; U.uOff.value.z = (U.uOff.value.z + wz * dt) % 4600;
    U.uVel.value.set(wx - cv.x * 0.55, vy - cv.y * 0.55, wz - cv.z * 0.55); U.uCam.value.copy(c.position); U.uPx.value = Math.tan(c.fov * DEG / 2) / innerHeight * 1.15; U.uA.value = Math.min(1, k * 1.15) * 0.42 * (1 - dry); if (dry > 0.97) mesh.visible = false;
    const day = 1 - Sky.st.night, b = Sky.fogC; U.uCol.value.setRGB(b.r * 1.7 + 0.03 + 0.1 * day, b.g * 1.7 + 0.035 + 0.1 * day, b.b * 1.7 + 0.045 + 0.1 * day); const h = Gfx.head; U.uHp.value.set(h.x, h.y, h.z, h.k > 0 ? 1.6 : 0); U.uHd.value.set(h.dx, h.dy, h.dz);
    mesh.geometry.instanceCount = Math.round(N * clamp(k * 1.1, 0.2, 1) * (Gfx.lite ? 0.45 : 1));
    /* yerdeki sıçramalar */
    const P = Player, gy = City.floorAt(c.position.x, c.position.z, c.position.y); if (c.position.y - gy < 16 && dry < 0.5) { splashT += dt * 90 * k * (Gfx.lite ? 0.5 : 1); while (splashT > 1) { splashT--; const a = Math.random() * TAU, d = 2 + Math.pow(Math.random(), 0.7) * 17, x = c.position.x + Math.cos(a) * d + cv.x * 0.12, z = c.position.z + Math.sin(a) * d + cv.z * 0.12, y = City.floorAt(x, z, c.position.y); Gfx.smoke.emit(x, y + 0.03, z, 0, 0.5, 0, 0.16, 0.03, 0.17, 0.75, 0.8, 0.88, 0.3, 0, 0); } } void P;
  }
  function still() { mirror(); flush(); if (envLate > 0 && !want && !Sky.busy) { envLate = 0; City.recapture(true); } const goal = Gfx.preset.rain || 0; k += (goal - k) * 0.06; if (k < 0.004) k = 0; if (!mesh) { if (k <= 0) return; make(); } mesh.visible = k > 0 && !(Gfx.shared.uUnder.value.w > 0); if (!mesh.visible) return; const c = Gfx.camera, b = Sky.fogC, day = 1 - Sky.st.night; lastCam.copy(c.position); U.uCam.value.copy(c.position); U.uVel.value.set(2.2, -15, 1.4); U.uPx.value = Math.tan(c.fov * DEG / 2) / innerHeight * 1.15; U.uA.value = Math.min(1, k * 1.15) * 0.42; U.uCol.value.setRGB(b.r * 1.7 + 0.03 + 0.1 * day, b.g * 1.7 + 0.035 + 0.1 * day, b.b * 1.7 + 0.045 + 0.1 * day); mesh.geometry.instanceCount = Math.round(N * clamp(k * 1.1, 0.2, 1)); }
  function label(what) { const L = what === 'time' ? TIMES : KINDS, q = L.find(x => x[0] === opt(what)); return (q || L[0])[1]; }

  /* Yağmur gölgelendiricisi yükleme ekranında derlensin; ilk yağmurda kare beklemesin */
  function prep() { if (!mesh) { make(); mesh.visible = false; } }

  return { prep, resolveAs, FOG, follow, sel: () => [opt('time'), opt('weather')], hide, TIMES, KINDS, bake, change, pick, cycle, update, still, strike, label, get rain() { return k; } };
})();
