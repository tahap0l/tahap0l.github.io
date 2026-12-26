'use strict';
/* Çevrimiçi: öteki oyuncuların makineleri. Geometri oyuncunun kendi makineleriyle ortaktır; kopyanın yalnızca boyası, ışıkları ve eklemleri ayrıdır.
   pack: kendi makinemin duruşu → birkaç sayı. make: o sayılarla yerleşen kopya */

const Twin = (() => {
  /* Ağdan giden sayılar: 'a' açı; sayı ise alabileceği en büyük değer */
  const SPEC = [
    [1, 1, 1, 1, 1, 1, 1],                       // jet: yunuslama, yatış, sapma, flap, hava freni, iniş takımı, art yakıcı
    [1, 1, 1, 1, 1, 'a', 2, 1],                  // araba: tekerlek açısı, dört tekerin yüksekliği, taretin yönü ve eğimi, lastik dumanı
    ['a', 2], ['a', 2], ['a', 2],                // tank, uçaksavar, hücumbot: taretin yönü ve eğimi
    [1],                                         // denizaltı: gaz
    ['a', 'a', 2, 1, 2, 1, 1, 3],                // robot: bacak yönü, gövde yönü, eğim, yumruk, nişan, roket, öne eğilme, çökme
    ['a', 2, 1, 2, 2, 1, 1, 1, 1],               // ejder: kanat evresi, çırpış, kapanma, yatış, eğim, yere yakınlık, alev, çene, ısı
    [1, 1],                                      // UFO: çekim ışını, yere yakınlık
    [1, 4, 4, 1, 13],                            // helikopter: devir, topun yönü ve eğimi, yere yakınlık, halat
    ['a', 'a', 2, 1, 1, 1, 1, 3, 1],             // okçu meka: bacak yönü, gövde yönü, eğim, gerginlik, yay açık, kanat, öne eğilme, çökme, paten
    ['a', 1, 160, 160, 160, 1, 1, 1]             // Ağören: adım evresi, ipi tutan el, ipin ucu, dalış, atış, tünek ya da büyük konma
    ,['a', 10, 1.2, 1, 12, 1, 1, 1]               // Şafak / Zifir: adım evresi, yaptığı iş, karanlığın cephesi, hasar, ışın sayısı, toplanan güneş, el, konma
  ];
  /* Vurulma kapsülü: yarıçap, boy, alt ucun konuma göre yüksekliği */
  const BOX = [[4.4, 0, 0], [1.9, 0, -0.1], [2.9, 0.4, -0.3], [2.8, 0.4, -0.3], [3.6, 0.6, -0.5], [3.4, 0, 0], [3.3, 9.4, -4.8], [5, 0, 0], [5.2, 0, 0], [4.3, 0, 0], [2.7, 10.4, -6.3], [0.75, 0.9, -0.45], [0.8, 0.9, -0.45]];
  const COLORS = ['#ffb019', '#ff4d3d', '#4a94ff', '#38c76d', '#a96bff', '#27cfdc', '#ff76b8', '#e8ecef'], WHO = COLORS.map(h => new THREE.Color(h));
  const _v = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), Y = new THREE.Vector3(0, 1, 0);

  /* ---------------- kendi duruşum ---------------- */
  const out = { f: [], a: false, b: false, s: false, lit: false, brake: false };
  const lamp = (S, k) => (S.lit === undefined ? Sky.st.night > k : S.lit);
  function pack(i) {
    const o = out, F = i ? Forms.impl[i] : null, S = F ? F.S : null; o.a = o.b = o.s = o.brake = false; o.lit = Sky.st.night > 0.25;
    switch (i) {
      case 0: { const p = Player.jetPose; o.f = [p.pitch, p.roll, p.yaw, p.flap, p.brake, p.gear, p.boost]; o.a = !!p.idle; break; }
      case 1: { const p = F.parts(), y = Math.atan2(-Player.fx, -Player.fz); let sl = 0; for (const w of p.W) if (w.on) sl = Math.max(sl, w.slip * 0.55); o.f = [S.ang, ...p.wheels.map(w => w.position.y + p.P.ride - p.P.dr), S.turret - y, S.tp, clamp(sl, 0, 1) * clamp(Player.speed / 9, 0, 1)]; o.a = S.gear < 0; o.brake = S.brk > 0.08; o.lit = lamp(S, 0.2); break; }
      case 2: case 3: o.f = [S.tur, S.el]; o.lit = lamp(S, 0.25); o.brake = Input.drive().brake > 0.1; break;
      case 4: o.f = [S.tur, S.el]; o.lit = lamp(S, 0.25); break;
      case 5: o.f = [S.thr]; o.lit = S.lit === undefined ? true : S.lit; break;
      case 6: o.f = [S.yaw, S.tw, S.tp, Math.max(0, S.pt), S.aim, S.jet, S.tilt, S.cr]; o.a = S.on; o.b = !!S.beam; o.s = S.ps > 0; break;
      case 7: o.f = [S.ph, S.amp, S.fold, S.rol, S.pit, S.near, S.flame, S.jaw, S.heat]; break;
      case 8: o.f = [S.beam, S.near]; o.b = S.beam > 0.5; o.lit = S.lit === undefined ? true : S.lit; break;
      case 9: o.f = [S.rpm, S.gy, S.gp, S.near, S.len]; o.a = S.on; o.lit = lamp(S, 0.25); break;
      case 10: o.f = [S.yaw, S.tw, S.tp, S.dr, S.open, S.jet, S.tilt, S.cr, S.sk]; o.a = S.on; o.b = S.dash > 0; break;
      case 11: case 12: F.pack(o); break;
    }
    return o;
  }

  /* ---------------- kopyalama ---------------- */
  /* Nesne ağacını geometriyi paylaşarak kopyalar; of(asıl) kopyadaki karşılığını verir */
  function copy(src, skip, swap) {
    const M = new Map(), mats = new Map(), mat = (m) => { let n = mats.get(m); if (!n) { n = swap && swap.get(m) || (m.userData.again ? m.userData.again() : m); if (n !== m && m.userData.L && n.userData.L) { n.userData.L.uPaint.value.copy(m.userData.L.own ? m.userData.L.own.p : m.userData.L.uPaint.value); if (n.userData.L.uCut) n.userData.L.uCut.value = 0; } mats.set(m, n); } return n; };
    const dup = (o) => {
      if (o.userData.solo || (skip && skip.includes(o))) return null; let c;
      if (o.isInstancedMesh) { c = new THREE.InstancedMesh(o.geometry, mat(o.material), o.instanceMatrix.count); c.instanceMatrix.array.set(o.instanceMatrix.array); c.instanceMatrix.setUsage(o.instanceMatrix.usage); c.count = o.count; if (o.instanceColor) c.instanceColor = new THREE.InstancedBufferAttribute(o.instanceColor.array.slice(), 3); } else if (o.isMesh) c = new THREE.Mesh(o.geometry, mat(o.material)); else c = new THREE.Group();
      c.position.copy(o.position); c.rotation.order = o.rotation.order; c.quaternion.copy(o.quaternion); c.scale.copy(o.scale); c.castShadow = o.castShadow; c.receiveShadow = o.receiveShadow; c.renderOrder = o.renderOrder; c.frustumCulled = o.frustumCulled; M.set(o, c); for (const k of o.children) { const d = dup(k); if (d) c.add(d); } return c;
    };
    const root = dup(src); root.position.set(0, -999, 0); return { root, of: (o) => M.get(o), mat };
  }
  const K = { copy };

  /* Oyuncu rengi: arabada gövde boyası, diğerlerinde boya ile rengin karışımı */
  function tint(mat, c, k) { const L = mat.userData.L, w = _c.copy(WHO[c]); if (!L || mat.map) { mat.color.setRGB(1, 1, 1).lerp(w, k); return; } if (!L.base) L.base = [L.uPaint.value.clone(), L.uCamA && L.uCamA.value.clone(), L.uCamB && L.uCamB.value.clone()]; L.uPaint.value.copy(L.base[0]).lerp(w, k); if (L.uCamA) { L.uCamA.value.copy(L.base[1]).lerp(w, k * 0.32); L.uCamB.value.copy(L.base[2]).lerp(w, k * 0.55); } }

  /* ---------------- makineler ---------------- */
  const lite = (m) => m.userData.L.uLite.value;
  const MAKE = [
    /* jet */
    () => {
      const src = Player.jetMesh, u = src.userData, body = Jet.skin(1, true), hot = Gfx.std({ vertexColors: true, roughness: 0.5, metalness: 0.7 }, { env: true, glow: 1 }), fl = u.flameMat.clone(), c = copy(src, null, new Map([[u.bodyMat, body], [u.hotMat, hot], [u.flameMat, fl]])), g = c.of, n = { bodyMat: body, hotMat: hot, glassMat: u.glassMat, flameMat: fl, move: {}, gear: {} };
      for (const k of ['body', 'pit', 'nozzle', 'glass', 'missiles', 'bombs', 'pods']) n[k] = g(u[k]); for (const k in u.move) n.move[k] = { o: g(u.move[k].o), axis: u.move[k].axis }; for (const k in u.gear) n.gear[k] = g(u.gear[k]); n.flames = u.flames.map(g); c.root.userData = n; const st = { ms: 4, bm: 2, rk: 1 }; let tr = 0;
      return { root: c.root, mat: body, muzzle: (s, m) => m.set(s * 0.86, 0.28, -9).applyMatrix4(c.root.matrixWorld), draw(r, dt) {
        const f = r.f; c.root.position.set(r.x, r.y, r.z); c.root.quaternion.copy(r.q); st.pitch = f[0]; st.roll = f[1]; st.yaw = f[2]; st.flap = f[3]; st.brake = f[4]; st.gear = f[5]; st.boost = f[6]; st.idle = r.a; st.time = Gfx.time; Jet.pose(c.root, st);
        if (r.far > 2200) return; tr += dt; if (tr > 0.03) { tr = 0; if (st.boost > 0.4) for (const s of [-0.66, 0.66]) { _v.set(s, 0.1, 9.8).applyQuaternion(r.q); Fx.glow(r.x + _v.x, r.y + _v.y, r.z + _v.z, 2.1, 0.14, 1.1, 0.5, 0.2); } if (Math.abs(st.pitch) > 0.5 && r.sp > 55) for (const s of [-5.6, 5.6]) { _v.set(s, 0.05, 4.2).applyQuaternion(r.q); Fx.trail(r.x + _v.x, r.y + _v.y, r.z + _v.z, 0.5, 0.55, 0.95, 0.22); } }
      } };
    },
    /* araba */
    () => {
      const p = Forms.impl[1].parts(), out2 = p.grp.children.filter(o => o.isMesh && o.material === p.mirM), c = copy(p.grp, [p.cab, p.fire, ...out2]), fire = Veh.flame(Veh.PIPES, 0.052, 1.35), mat = c.mat(p.mat), wh = p.wheels.map(w => ({ m: c.of(w), r: c.of(w.userData.r), sk: { on: false }, front: false })), tur = c.of(p.turret), R = p.W[0].R || 0.35; let spin = 0, pf = 0; const Q = p.P, P = { mat, body: c.of(Q.body), glass: c.of(Q.glass), shell: null, rims: Q.rims.map(c.of), wing: c.of(Q.wing), tubes: c.of(Q.tubes), glow: Look.glowMesh(), shade: Look.shadeMesh(), fire, tex: null, ride: 0, dr: 0 }; c.root.add(fire.mesh, P.shade, P.glow); Look.car(P, Look.BASE); p.W.forEach((w, i) => { wh[i].front = w.front; wh[i].x = w.x; wh[i].z = w.z; });
      return { root: c.root, mat, wear(v) { Look.car(P, v); }, muzzle: (s, m) => m.set(s * 0.11, 0.13, -0.95).applyMatrix4(tur.matrixWorld), draw(r, dt) {
        const f = r.f, w = lite(mat); _v.set(0, P.ride - p.CG, 0).applyQuaternion(r.q); c.root.position.set(r.x + _v.x, r.y + _v.y, r.z + _v.z); c.root.quaternion.copy(r.q); w.set(r.lit ? 1 : 0.12, (r.lit ? 0.35 : 0.08) + (r.brake ? 1.2 : 0), r.a ? 1 : 0, 0); P.glow.visible = P.neon > 0 && r.far < 260; P.shade.visible = r.far < 260; if (r.far > 500) return; Look.shine(P, Gfx.time, P.ride + 0.041); spin = (spin + r.fv / 0.35 * dt) % TAU;
        for (let i = 0; i < 4; i++) { const o = wh[i]; o.m.position.y = clamp(f[1 + i], 0.2, 0.56) - P.ride + P.dr; o.m.rotation.y = o.front ? -f[0] : 0; o.r.rotation.x = -spin; } tur.rotation.set(f[6], f[5], 0, 'YXZ'); tur.position.set(0, P.roof[0], P.roof[1]);
        const sl = f[7]; pf += dt; const puff = pf > 0.03; if (puff) pf = 0; if (r.far < 260) for (let i = 2; i < 4; i++) { const o = wh[i]; _v.set(o.x, 0.02, o.z).applyQuaternion(r.q).add(c.root.position); Forms.Skid.add(o.sk, _v.x, _v.y, _v.z, 0.13, sl > 0.12 ? sl * 0.62 : 0); if (puff && sl > 0.25) Gfx.smoke.emit(_v.x, _v.y + 0.15, _v.z, r.vx * 0.22 + (Math.random() - 0.5) * 2, 0.6 + Math.random(), r.vz * 0.22 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 0.7, 0.3, 1.7 + sl * 1.9, 0.82, 0.82, 0.84, 0.07 + 0.16 * sl, 1.6, 0.5); }
        fire.set(dt, r.boost && r.far < 600 ? 1 : 0, 0);
      } };
    },
    () => tracked(2), () => tracked(3),
    /* hücumbot */
    () => {
      const p = Forms.impl[4].bits(), c = copy(p.grp, [p.cab]), mat = c.mat(p.mat), tur = c.of(p.tur), gun = c.of(p.gun), rad = c.of(p.rad); let foam = 0;
      return { root: c.root, mat, muzzle: (s, m) => m.set(s * 0.15, 0, -2.35).applyMatrix4(gun.matrixWorld), draw(r, dt) {
        c.root.position.set(r.x, r.y - 1.6, r.z); c.root.quaternion.copy(r.q); tur.rotation.y = r.f[0]; gun.rotation.x = r.f[1]; rad.rotation.y = Gfx.time * 2.6; lite(mat).set(r.lit ? 1 : 0.12, 0.7, 0, 0); if (r.far > 900) return; const v = Math.abs(r.fv), wet = r.y - 1.6 < WATER_Y + 1.2; Sea.Wake.add('o' + r.slot, r.x + r.bx * 4.2, r.z + r.bz * 4.2, 1.9, wet ? clamp(v / 16, 0, 1) : 0); if (r.far < 420) Sea.Spray.at('o' + r.slot, r.x, r.z, Math.atan2(r.bx, r.bz), v, clamp((v - 9) / 14, 0, 1), wet ? 1 : 0, dt);
        if (wet && v > 4) { foam += dt * v * 0.6; while (foam > 1) { foam--; const k = clamp(v / 30, 0.1, 1); Gfx.smoke.emit(r.x + r.bx * 6.6 + (Math.random() - 0.5) * 2.8, WATER_Y + 0.4, r.z + r.bz * 6.6 + (Math.random() - 0.5) * 2.8, Math.random() - 0.5, 0.8 + k * 2.6 * Math.random(), Math.random() - 0.5, 0.4 + Math.random() * 0.5, 0.14, 0.6 + k * 0.7, 0.88, 0.93, 0.95, 0.14 + 0.12 * k, 1.1, -7); } }
      } };
    },
    /* denizaltı */
    () => {
      const p = Forms.impl[5].bits(), c = copy(p.grp, [p.cab]), mat = c.mat(p.mat), prop = c.of(p.prop); let spin = 0, bub = 0;
      return { root: c.root, mat, muzzle: (s, m) => m.set(s * 0.62, -0.3, -9).applyMatrix4(c.root.matrixWorld), draw(r, dt) {
        c.root.position.set(r.x, r.y, r.z); c.root.quaternion.copy(r.q); spin = (spin + r.fv * dt * 1.6 + r.f[0] * dt * 6) % TAU; prop.rotation.z = spin; lite(mat).set(r.lit ? 1 : 0.1, 0.4, 0, 0); if (r.far > 900) return; const un = r.y < WATER_Y - 2.2; if (!un) Sea.Wake.add('o' + r.slot, r.x + r.bx * 7.4, r.z + r.bz * 7.4, 1.5, clamp(Math.abs(r.fv) / 14, 0, 0.8)); else { bub += dt * (3 + Math.abs(r.fv) * 0.6); while (bub > 1) { bub--; Gfx.smoke.emit(r.x + r.bx * 9.2 + (Math.random() - 0.5), r.y + (Math.random() - 0.5), r.z + r.bz * 9.2 + (Math.random() - 0.5), Math.random() - 0.5, 1.6 + Math.random(), Math.random() - 0.5, 1.6, 0.14, 0.5, 0.75, 0.92, 1, 0.5, 0.8, 1.2); } }
      } };
    },
    () => Forms.impl[6].twin(K),
    () => Forms.impl[7].twin(K),
    /* UFO */
    () => {
      const p = Forms.impl[8].bits(), u = { uT: { value: 0 }, uK: { value: 0 }, uH: { value: 30 }, uR: { value: 9 } }, cm = p.cone.material, own = new THREE.ShaderMaterial({ uniforms: u, vertexShader: cm.vertexShader, fragmentShader: cm.fragmentShader, transparent: true, depthWrite: false, side: cm.side, blending: cm.blending }), c = copy(p.grp, [p.cab], new Map([[cm, own]])), g = c.of, mat = c.mat(p.mat), hull = g(p.hull), ring = g(p.ring), legs = p.legs.map(g), cone = g(p.cone); let spin = Math.random() * 6, ch = 0;
      return { root: c.root, mat, muzzle: (s, m) => m.set(s * 3, -0.75, -2.2).applyMatrix4(c.root.matrixWorld), draw(r, dt) {
        const beam = r.f[0], near = r.f[1]; c.root.position.set(r.x, r.y + Math.sin(Gfx.time * 1.7) * 0.18 * (1 - near), r.z); c.root.quaternion.copy(r.q); spin += dt * (1.2 + r.sp * 0.03); hull.rotation.y = spin * 0.35; ring.rotation.y = -spin * 1.7; ch = (ch + dt * (4 + r.sp * 0.1)) % 400; const on = r.lit ? 1 : 0.15, q = Math.floor(ch * 1.6) % 4, w = (i) => (q === i ? 1 : 0.12) * on; lite(mat).set(0.55 * on + beam * 0.6, w(1), w(2), w(3));
        for (const l of legs) { l.rotation.z = (1 - near) * 1.5; l.visible = near > 0.02; } cone.visible = beam > 0.02 && r.far < 1600; if (cone.visible) { const gy = City.isLand(r.x, r.z) ? City.groundY(r.x, r.z) : WATER_Y, H = clamp(r.y - gy, 4, 90); u.uT.value = Gfx.time; u.uH.value = H; u.uR.value = 5 + H * 0.12; u.uK.value = beam * clamp(1.3 - H / 110, 0.3, 1); if (r.far < 400) Gfx.flash(r.x, gy + 3, r.z, 70, 0.06, 0x7fe9ff); }
      } };
    },
    /* helikopter: halat düz sarkar, ucunda mıknatıs */
    () => {
      const p = Forms.impl[9].bits(), dm = p.disc.material.clone(), c = copy(p.grp, [p.cab], new Map([[p.disc.material, dm]])), g = c.of, mat = c.mat(p.mat), rot = g(p.rot), fan = g(p.fan), tur = g(p.tur), brl = g(p.brl), mg = copy(p.mag); let ph = 0; mg.root.quaternion.set(0, 0, 0, 1); c.root.add(mg.root);
      return { root: c.root, mat, muzzle: (s, m) => m.set(0, 0, -1.4).applyMatrix4(brl.matrixWorld), draw(r, dt) {
        const f = r.f; c.root.position.set(r.x, r.y, r.z); c.root.quaternion.copy(r.q); ph = (ph + dt * f[0] * 27) % TAU; rot.rotation.y = -ph; fan.rotation.x = ph * 2.6; dm.opacity = smoothstep(0.3, 1, f[0]) * 0.55; const k = 0.25 + 0.75 * (1 - Sky.st.night); dm.color.setRGB(k, k, k); tur.rotation.y = f[1]; brl.rotation.x = f[2]; const on = r.lit ? 1 : 0; lite(mat).set(on * 0.95 + 0.05, 0.3 + on * 0.7, (Gfx.time + r.slot * 0.37) % 1.3 < 0.09 ? 1 : 0.02, 0);
        const L = f[4]; mg.root.visible = L > 0.35 && r.far < 700; if (mg.root.visible) { mg.root.position.set(0, -1.3 - L, 0.35); _v.set(0, -1.3, 0.35).applyQuaternion(r.q); World.laser(r.x + _v.x, r.y + _v.y, r.z + _v.z, -r.ux, -r.uy, -r.uz, L, 0.09, 0.03, 0.03, 0.035); }
      } };
    },
    () => Forms.impl[10].twin(K),
    () => Forms.impl[11].twin(),
    () => Forms.impl[12].twin()
  ];
  /* paletli araçlar */
  function tracked(i) {
    const F = Forms.impl[i], p = F.parts(), o = p.o, c = copy(p.grp, [p.cab]), g = c.of, mat = c.mat(p.mat), tur = g(p.tur), gun = g(p.gun), bar = g(F.barrel), rad = F.radar ? g(F.radar) : null, dish = F.dish ? g(F.dish) : null, B = Object.create(p.belt), wh = g(p.wheels); B.m = g(p.belt.m); B.a = [0, 0]; B.k = [-1e9, -1e9]; let rec = 0, dust = 0;
    g(F.turMesh).visible = true; if (rad) rad.visible = dish.visible = true;
    return { root: c.root, mat, muzzle: (s, m) => { const a = i === 2 ? [0, 0, -6.1] : [s * 1.32, 0, -3.6]; return m.set(a[0], a[1], a[2]).applyMatrix4(gun.matrixWorld); }, kick() { rec = 1; }, paint(col) { for (let k = 0; k < wh.count; k++) wh.setColorAt(k, col); wh.instanceColor.needsUpdate = true; }, draw(r, dt) {
      c.root.position.set(r.x, r.y - 1.5, r.z); c.root.quaternion.copy(r.q); tur.rotation.y = r.f[0]; gun.rotation.x = r.f[1]; rec = damp(rec, 0, 5.5, dt); bar.position.z = rec * (o.recoil || 0.5); lite(mat).set(r.lit ? 1 : 0.1, 0.4 + (r.brake ? 1 : 0), 0, 0); if (rad) { rad.rotation.y = Gfx.time * 3.1; dish.rotation.x = r.f[1]; } if (r.far > 420) return; const h = o.track.x; B.a[0] -= (r.fv - r.w * h) * dt; B.a[1] -= (r.fv + r.w * h) * dt; B.pose();
      let n = 0; for (let s = 0; s < 2; s++) for (const w of o.wheels) { _e.set(B.a[s] / (w[2] || o.wr) % TAU, 0, 0); _m.makeRotationFromEuler(_e); const k = (w[2] || o.wr) / o.wr; _m.scale(_v.set(s ? 1 : -1, k, k)); _m.setPosition((s ? 1 : -1) * o.track.x, w[1], w[0]); wh.setMatrixAt(n++, _m); } wh.instanceMatrix.needsUpdate = true;
      dust += dt * Math.abs(r.fv) * 0.8; if (dust > 1 && r.far < 260) { dust = 0; for (const s of [-1, 1]) { _v.set(s * h, 0.3, o.L * 0.45).applyQuaternion(r.q).add(c.root.position); Gfx.smoke.emit(_v.x, _v.y, _v.z, r.vx * 0.3 + (Math.random() - 0.5) * 2, 1, r.vz * 0.3 + (Math.random() - 0.5) * 2, 1.1, 0.4, 2.6, 0.5, 0.48, 0.44, 0.08, 1.4, 0.4); } }
    } };
  }

  /* form: makine, c: oyuncu rengi. Makine henüz kurulmadıysa önce o kurulur */
  const MIX = [0.62, 1, 0.6, 0.6, 0.6, 0.6, 0.6, 0.55, 0.45, 0.6, 0.45, 0.6, 0.35];
  const INST = { 2: 0x5c6440, 3: 0x6b6f5a, 7: 0x3b3f49 };      // örnekli parçaların (palet tekeri, ejder boğumu) fabrika rengi
  function make(form, c, look) {
    if (form) Forms.get(form); else Player.init(); const t = MAKE[form](), cast = []; t.form = form; t.root.visible = false; Gfx.scene.add(t.root); t.root.traverse(o => { if (o.castShadow) cast.push(o); }); let sh = true;
    /* Oyuncu makinesini giydirdiyse kendi görünümü, giydirmediyse oyuncu rengi */
    const dye = (h) => { if (t.paint) { t.paint(_c.set(h)); return; } if (INST[form]) t.root.traverse(o => { if (!o.isInstancedMesh || o.material !== t.mat || !o.instanceColor) return; for (let i = 0; i < o.count; i++) o.setColorAt(i, _c.set(h)); o.instanceColor.needsUpdate = true; }); };
    t.dress = (l) => { if (form === 1) { t.own = !!l; t.wear(l ? l.car : Look.BASE); t.c = -1; if (!l) t.color(t.k); return; } const q = l && l.skin[form], on = !!(q && (q[0] || q[1])); if (!on && !t.own) return; t.own = on; const L = t.mat.userData.L; if (L && L.base) { L.uPaint.value.copy(L.base[0]); if (L.uCamA) { L.uCamA.value.copy(L.base[1]); L.uCamB.value.copy(L.base[2]); } L.base = null; } if (t.mat.map) t.mat.color.setRGB(1, 1, 1); Look.skin(t.mat, q || [0, 0], form); if (on) dye(0x9a9a9a); else { if (INST[form]) dye(INST[form]); t.c = -1; t.color(t.k); } };
    t.color = (k) => { t.k = k; if (t.own || t.c === k) return; t.c = k; tint(t.mat, k, MIX[form]); if (t.paint) t.paint(t.mat.userData.L.uPaint.value); }; if (INST[form] && !t.paint) dye(INST[form]); t.color(c); if (look) t.dress(look);
    /* uzaktaki kopyanın gölgesi çizilmez */
    t.shade = (on) => { if (on === sh) return; sh = on; for (const o of cast) o.castShadow = on; }; return t;
  }
  return { SPEC, BOX, COLORS, pack, make, copy, tint };
})();
