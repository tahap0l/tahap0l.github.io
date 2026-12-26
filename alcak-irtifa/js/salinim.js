'use strict';
/* AĞÖREN'in oynanışı: yerde koşu, ışık ipiyle binadan binaya sallanma, duvarda koşu, bir noktaya çekilme, konma; silahları, kamerası ve çevrimiçi kopyası.
   Görünümü agoren.js'te, yürüme döngüsü ve ortak duruşlar hareket.js'te */

const Salinim = (() => {
  const I = Insan, H = Hareket, { B, N } = I, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), Q = () => new THREE.Quaternion(), YUP = V(0, 1, 0), P0 = H.P;
  const BH = 1.0;                                                           // beden merkezinin ayaktan yüksekliği
  /* durum: yerde, havada, sallanıyor, duvarda koşuyor, çekiliyor, duvarda asılı, toplanmış (takla), çömelmiş (konma) */
  const YER = 0, HAVA = 1, SAL = 2, DUVAR = 3, CEK = 4, ASILI = 5, TOP = 6, KON = 7;

  /* ---------------- duruşlar (sağ elle tutunurken) ---------------- */
  const D = {
    geri: I.pose({ r: [-0.05, 0, 0], b: [-0.2, 0.25, 0.08], h: [0.0, -0.1, 0], aL: [0.33, -0.2, -0.3], aR: [0.05, 0.52, 0.06], eL: [0.4, -0.4, -1], eR: [1, 0, -0.2], cL: [0.3, 0.3], cR: [1, 0.9], fL: [0.07, -0.74, -0.24], fR: [0.07, -0.52, -0.46], kL: [0.05, 0, 1], kR: [0.1, 0, 1], nL: [-0.85, 0.05], nR: [-1.0, 0.05] }),
    dip: I.pose({ r: [0.02, 0, 0], b: [-0.1, 0.2, 0.05], h: [-0.08, -0.05, 0], aL: [0.42, -0.12, -0.16], aR: [0.05, 0.52, 0.02], eL: [0.4, -0.5, -1], eR: [1, 0, -0.2], cL: [0.25, 0.3], cR: [1, 0.9], fL: [0.06, -0.8, 0.06], fR: [0.06, -0.72, -0.14], nL: [-0.8, 0.05], nR: [-0.95, 0.05] }),
    ileri: I.pose({ r: [0.28, 0, 0], b: [0.34, 0.12, 0.02], h: [-0.28, -0.05, 0], aL: [0.44, 0.06, 0.18], aR: [0.05, 0.52, -0.04], eL: [0.4, -0.7, -0.6], eR: [1, 0, -0.3], cL: [0.2, 0.3], cR: [1, 0.9], fL: [0.1, -0.4, 0.56], fR: [0.07, -0.58, 0.4], nL: [-0.35, 0.1], nR: [-0.55, 0.1] }),
    cek: I.pose({ r: [0, 0, 0], b: [-0.16, 0, 0], h: [-0.75, 0, 0], a: [0.05, 0.52, 0.06], e: [1, -0.1, -0.1], c: [1, 0.9], fL: [0.05, -0.8, -0.14], fR: [0.05, -0.55, -0.34], n: [-1.0, 0.05] }),
    as: I.pose({ r: [0.1, 0, 0], b: [0.16, 0, 0], h: [-0.1, 0, 0], aR: [0.02, 0.4, 0.3], aL: [0.02, 0.0, 0.34], eR: [1, -0.4, -0.1], eL: [1, -0.6, -0.2], c: [1, 0.9], fL: [0.13, -0.64, 0.43], fR: [0.16, -0.44, 0.55], k: [0.45, 0.5, 0.8], n: [1.05, 0.15], g: 1 }),
    ip: I.pose({ p: [0, -0.03, 0], r: [0.02, 0, 0], b: [0.12, 0, 0], h: [0.42, 0, 0], aL: [-0.02, -0.24, 0.33], aR: [-0.02, -0.24, 0.33], e: [1, -0.55, -0.1], w: [0.05, -0.9, 0], c: [0.22, 0.2], n: [0, 0.22], g: 1 })
  }; I.footTo(D.ip, 0, 0.12, 0.09, 0.05); I.footTo(D.ip, 1, 0.12, 0.09, -0.06);

  /* ---------------- beden: oyuncunun ve öteki oyuncuların ---------------- */
  let geo = null; const fine = () => (Titre.tel ? 1.5 : 1.2), shape = () => geo || (geo = Agoren.skin(fine())), prep = (ms) => !!geo || Agoren.prep(fine(), ms);
  const _v = V(), _w = V(), _u = V(), _h = V(), _q = Q(), RN = new Float32Array(N), T2 = new Float32Array(N);
  function line(ax, ay, az, bx, by, bz, w, c, k) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l > 1e-4) World.laser(ax - dx * 0.03, ay - dy * 0.03, az - dz * 0.03, dx / l, dy / l, dz / l, l * 1.06, w, c.r * k, c.g * k, c.b * k); }
  class Kisi {
    constructor(root, suit) {
      const o = { key: 'ag', cols: Agoren.cols(suit || 0), code: Agoren.CODE, local: true }; this.root = root; this.mat = I.material(o); this.L = this.mat.userData.L; this.mat2 = I.material(Object.assign({}, o, { two: true, L: this.L })); this.rig = new I.Rig(shape(), this.mat, Agoren.EX); this.cl = new I.Cloth(this.rig, this.mat2, Agoren.CLOTH); this.an = new H.Anim(this.rig); root.add(this.rig.g);
      /* bez dünyada durur; grubun içinde yalnızca görünürlüğünü paylaşır */
      const m = this.cl.mesh; m.userData.loose = true; m.updateMatrixWorld = m.updateWorldMatrix = function () { this.matrixWorld.makeTranslation(this.position.x, this.position.y, this.position.z); }; root.add(m);
      this.t = Math.random() * 40; this.hw = [0, 0]; this.sw = 0; this.cw = 0; this.rope = { on: false, x: 0, y: 0, z: 0, t: 0 }; this.old = []; this.pulse = 0; this.lx = 1e9; this.tel = null;
    }
    /* İçerden bakışta ipin ele yakın parçası: dış sahnenin kamerası bu kadar yakını çizmez */
    near(s, on, sr) {
      if (!on) { if (this.tel) this.tel.visible = false; return; } if (!this.tel) this.wire(); const T = this.tel, c = this.L.uKo5.value, h = this.hand(sr, _h); T.visible = true; T.material.color.setRGB(c.r * 4, c.g * 4, c.b * 4); _u.set(s.tx - h.x, s.ty - h.y, s.tz - h.z).normalize(); T.quaternion.setFromUnitVectors(YUP, _u).premultiply(_q.copy(this.root.quaternion).invert()); this.root.worldToLocal(T.position.copy(h));
    }
    wire() { const g = new THREE.CylinderGeometry(0.006, 0.006, 4.12, 6, 1, true); g.translate(0, 1.94, 0); this.tel = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff })); this.tel.visible = false; this.tel.frustumCulled = false; this.tel.userData.loose = true; this.root.add(this.tel); }
    wear(i) { const c = Agoren.cols(i); for (let k = 0; k < 6; k++) this.L['uKo' + k].value.fromArray(c[k]); }
    hand(i, out) { return out.copy(this.rig.hp[i]).applyMatrix4(this.rig.g.matrixWorld); }
    /* s: { m durum, x y z beden merkezi, vx vy vz, q dönüş, ph adım evresi, sd tutunan el (+1 sağ), tx ty tz ipin öteki ucu (dünyada), sh nişan 0..1, ax ay az, pr tünemiş, ld büyük konma, dv dalış, le öne eğilme, far, in içerden bakış } */
    draw(s, dt) {
      const an = this.an, T = an.tar, R = this.root, far = s.far || 0, sp = Math.hypot(s.vx, s.vy, s.vz), hs = Math.hypot(s.vx, s.vz), t = this.t += dt, sr = s.sd < 0 ? 0 : 1, th = s.m === SAL || s.m === CEK || s.m === ASILI;
      switch (s.m) {
        case YER: case DUVAR: { const v = s.m ? Math.max(sp, 2) : hs; if (s.m === YER && s.pr && v < 0.5) { T.set(P0.perch); H.breathe(T, t, 0.8); an.to('tunek', 0.34); break; } T2.set(s.ip ? D.ip : P0.idle); H.breathe(T2, t, s.ip ? 0.5 : 1); const k = smoothstep(0.12, 1.1, v); if (k > 0) { H.run(RN, s.ph, Math.max(v, 0.9), s.le || 0); I.mix(T, T2, RN, k); } else T.set(T2); an.to(s.m ? 'duvar' : s.ip ? 'ip' : 'yer', s.ip ? 0.5 : an.key === 'kon' ? 0.36 : 0.2); break; }
        case HAVA: { I.mix(T2, P0.rise, P0.fall, smoothstep(7, -8, s.vy)); if (s.dv > 0.01) I.mix(T2, T2, P0.dive, s.dv); H.flutter(T2, t, clamp(sp / 26, 0.15, 1) * (1 - 0.7 * (s.dv || 0))); if (s.sd < 0) I.swap(T2, T); else T.set(T2); an.to('hava', 0.26); break; }
        case SAL: { _u.set(s.tx - s.x, s.ty - s.y, s.tz - s.z).normalize(); const c = hs > 0.5 ? (_u.x * s.vx + _u.z * s.vz) / hs : 0, k = clamp(-c * 1.5, -1, 1); if (k < 0) I.mix(T2, D.dip, D.geri, -k); else I.mix(T2, D.dip, D.ileri, k); H.flutter(T2, t, 0.5); if (sr) T.set(T2); else I.swap(T2, T); an.to(sr ? 'salR' : 'salL', 0.28); break; }
        case CEK: T.set(D.cek); H.flutter(T, t, 0.5); an.to('cek', 0.16); break;
        case ASILI: T2.set(D.as); H.breathe(T2, t, 1); if (sr) T.set(T2); else I.swap(T2, T); an.to('as', 0.26); break;
        case TOP: T.set(P0.tuck); an.to('top', 0.13); break;
        default: T.set(s.ld ? P0.hero : P0.squat); an.to('kon', s.ld ? 0.09 : 0.1);
      }
      const p = an.blend(dt); R.quaternion.copy(s.q); _v.copy(YUP).applyQuaternion(s.q); R.position.set(s.x - _v.x * BH, s.y - _v.y * BH + (s.dy || 0), s.z - _v.z * BH);
      /* ipi tutan el ve nişan alan el */
      const sx = s.x + _v.x * 0.46, sy = s.y + _v.y * 0.46, sz = s.z + _v.z * 0.46; for (let i = 0; i < 2; i++) { const on = (s.m === SAL && i === sr) || s.m === CEK || (s.m === ASILI && i === sr); this.hw[i] = damp(this.hw[i], on ? 1 : 0, on ? 16 : 9, dt); if (this.hw[i] > 0.01) { if (th) { this.dx = s.tx - sx; this.dy = s.ty - sy; this.dz = s.tz - sz; } if (s.in && s.m !== CEK) front(this, i, 0.75, -0.62); H.reach(p, this.rig, s.q, i, this.dx, this.dy, this.dz, s.m === ASILI ? 0.46 : 0.526, this.hw[i]); } }
      /* içerden bakışta kollar göz önünde durur */
      if (s.in && this.cw < 0.5) for (let i = 0; i < 2; i++) { const w = (1 - this.hw[i]) * (s.m === YER && hs < 0.5 ? 0 : s.m === HAVA ? 0.75 : 0.62); this.iw = this.iw || [0, 0]; this.iw[i] = damp(this.iw[i], w, 7, dt); if (this.iw[i] > 0.02) { front(this, i, s.m === HAVA ? -0.1 : -0.3, -0.9); H.reach(p, this.rig, s.q, i, this.dx, this.dy, this.dz, 0.45, this.iw[i]); } }
      const gi = s.m === SAL ? 1 - sr : 1; this.sw = damp(this.sw, s.sh || 0, s.sh ? 20 : 7, dt); if (this.sw > 0.01) { H.reach(p, this.rig, s.q, gi, s.ax, s.ay, s.az, 0.515, this.sw * (s.m === CEK ? 0 : 1), SHOT); if (s.m < 2) { p[7] += (gi ? 0.32 : -0.32) * this.sw; p[10] -= (gi ? 0.3 : -0.3) * this.sw; } }
      /* iki elle bir şeyi çekerken ya da savururken */
      this.cw = damp(this.cw, s.wh ? 1 : 0, 12, dt); if (this.cw > 0.01) { if (s.wh) { this.wx = s.wx - sx; this.wy = s.wy - sy; this.wz = s.wz - sz; } for (let i = 0; i < 2; i++) if (!(s.m === SAL && i === sr)) H.reach(p, this.rig, s.q, i, this.wx, this.wy, this.wz, 0.5, this.cw); }
      this.pulse = damp(this.pulse, 0, 6, dt); const ex = this.rig.ex; ex[0].a -= dt * (0.7 + (s.m === SAL ? 5 : s.m === CEK ? 22 : 0) + 16 * this.pulse); ex[1].a -= dt * (0.5 + (this.hw[0] * 8) + (gi ? 0 : 30 * this.pulse)); ex[2].a += dt * (0.5 + (this.hw[1] * 8) + (gi ? 30 * this.pulse : 0));
      this.rig.solve(p); R.updateMatrixWorld(true);
      const L = this.L, n = Sky.st.night; L.uKs.value.set(lerp(1.15, 0.8, n) * (0.94 + 0.06 * Math.sin(t * 2.3)), t % 1000, this.pulse, s.in ? 1 : 0); L.uLite.value.set(1, 1, 0, 0);
      const cl = this.cl; if (Math.abs(s.x - this.lx) + Math.abs(s.y - this.ly) + Math.abs(s.z - this.lz) > 24 + sp * dt * 3) cl.fresh = true; this.lx = s.x; this.ly = s.y; this.lz = s.z; cl.mesh.visible = far < 170 && !s.in && (this.ok || (this.ok = Gfx.ready(this.mat))); if (cl.mesh.visible && dt > 0) { const wd = 1.4 + 0.8 * Math.sin(t * 0.7), gr = s.m === YER || s.m === KON || s.m === TOP; let h = dt; do { const e = Math.min(h, 0.034); cl.step(e, this.rig.g, wd, 0.2 * Math.sin(t * 1.3), wd * 0.5, Agoren.CAPS, gr ? s.y - BH : undefined); h -= e; } while (h > 0.004 && dt < 0.12); }
      if (far < 900) this.ropes(s, dt, th, sr); this.near(s, s.in && th, sr);
    }
    /* Işıktan ip: fırlarken dalgalanır, gerilince düz durur; yakında iki telin birbirine sarıldığı görünür. Bırakılan ip tutunduğu yerde sönüp gider */
    ropes(s, dt, th, sr) {
      const r = this.rope, c = this.L.uKo5.value, k0 = lerp(9, 5.5, Sky.st.night), O = this.old; if (th) { if (!r.on || Math.abs(r.x - s.tx) + Math.abs(r.y - s.ty) + Math.abs(r.z - s.tz) > 1.5) { if (r.on && r.t > 0.05) O.push({ x: r.x, y: r.y, z: r.z, hx: r.hx, hy: r.hy, hz: r.hz, t: 0 }); r.on = true; r.x = s.tx; r.y = s.ty; r.z = s.tz; r.t = 0; this.pulse = 1; } r.t += dt; }
      else if (r.on) { r.on = false; O.push({ x: r.x, y: r.y, z: r.z, hx: r.hx, hy: r.hy, hz: r.hz, vx: s.vx * 0.3, vz: s.vz * 0.3, t: 0 }); }
      if (r.on) {
        const two = s.m === CEK ? 2 : 1; for (let j = 0; j < two; j++) {
          const h = this.hand(two > 1 ? j : sr, _h), dx = r.x - h.x, dy = r.y - h.y, dz = r.z - h.z, len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1, ux = dx / len, uy = dy / len, uz = dz / len; if (!j) { r.hx = h.x; r.hy = h.y; r.hz = h.z; } const f = Math.min(1, r.t / (0.05 + len * 0.0014)), am = (1 - smoothstep(0.02, 0.34, r.t)) * Math.min(1.1, len * 0.035); let px = -uz, pz = ux; const pl = Math.hypot(px, pz) || 1; px /= pl; pz /= pl;
          if (am > 0.02) { const n = 14; let X = h.x, Y = h.y, Z = h.z; for (let i = 1; i <= n; i++) { const e = i / n * f, w = Math.sin(e * 15 - r.t * 46) * am * Math.sin(e * Math.PI), q = Math.cos(e * 11 - r.t * 38) * am * 0.6 * Math.sin(e * Math.PI), x = h.x + dx * e + px * w, y = h.y + dy * e + q, z = h.z + dz * e + pz * w; line(X, Y, Z, x, y, z, 0.05, c, k0); X = x; Y = y; Z = z; } }
          else { let a = 0; for (const e of [2.2, 9, len]) { const q = Math.min(e, len); if (q <= a) break; line(h.x + ux * a, h.y + uy * a, h.z + uz * a, h.x + ux * q, h.y + uy * q, h.z + uz * q, 0.028, c, k0 * 0.9); a = q; }
            if ((s.far || 0) < 60) { const m = 16, l = Math.min(3.4, len), qx = uy * pz, qy = uz * px - ux * pz, qz = -uy * px; for (const e of [0, Math.PI]) { let X = 0, Y = 0, Z = 0; for (let i = 0; i <= m; i++) { const g = i / m * l, a2 = g * 9 + e - this.t * 5, w = 0.022 * (1 - 0.6 * i / m), co = Math.cos(a2) * w, si = Math.sin(a2) * w, x = h.x + ux * g + px * co + qx * si, y = h.y + uy * g + qy * si, z = h.z + uz * g + pz * co + qz * si; if (i) line(X, Y, Z, x, y, z, 0.012, c, k0 * (1 - 0.7 * i / m)); X = x; Y = y; Z = z; } } } }
          if (f >= 1 && !j) { const z = 0.35 + 0.25 * Math.sin(this.t * 12); Fx.glow(r.x, r.y, r.z, 1.1 + z, 0.05, c.r * 5, c.g * 5, c.b * 5); }
        }
      }
      for (let i = O.length - 1; i >= 0; i--) { const o = O[i]; o.t += dt; if (o.t > 0.62) { O.splice(i, 1); continue; } const k = o.t / 0.62, e = 1 - k, n = 9; o.hy -= dt * (6 + 26 * k); o.hx += (o.vx || 0) * dt; o.hz += (o.vz || 0) * dt; let X = o.x, Y = o.y, Z = o.z; for (let j = 1; j <= n; j++) { const f = j / n * (1 - 0.55 * k), sg = Math.sin(f * Math.PI) * 5 * k, w = Math.sin(f * 14 + o.t * 20) * 0.6 * k, x = o.x + (o.hx - o.x) * f + w, y = o.y + (o.hy - o.y) * f - sg, z = o.z + (o.hz - o.z) * f - w; line(X, Y, Z, x, y, z, 0.035, c, k0 * e * e); X = x; Y = y; Z = z; } }
    }
  }
  /* Kameranın önünde, biraz yanda duran yön: içerden bakarken elin gideceği yer */
  function front(k, i, up, z) { const e = Gfx.camera.matrixWorld.elements, r = i ? 0.2 : -0.2; k.dx = e[0] * r + e[4] * up + e[8] * z; k.dy = e[1] * r + e[5] * up + e[9] * z; k.dz = e[2] * r + e[6] * up + e[10] * z; }
  const SHOT = { e: [0.7, -0.7, -0.5], w: [-0.12, 0, 0], c: 0.85, t: 0.7 };

  /* ---------------- oyuncu: durum ---------------- */
  const G = 21, RUN = 9.4, SPR = 16.5, JUMP = 10.8, VM = 50, pos = V(), vel = V(), q = Q(), qt = Q(), piv = V(), hd = V(0, 0, -1), ws = V(), wn = V(), zp = V(), zn = V(), up = V(), dir = V();
  const S = { m: HAVA, en: 1, ph: 0, sd: 1, yaw: 0, at: 0, wait: 0, L: 20, tt: 0, ang: 0, fp: 0, fw: 0, fa: 0, ax: 0, dv: 0, ld: 0, sq: 0, ro: 0, pr: false, dy: 0, wall: 0, wt: 0, wc: 0, sh: 0, cdR: 0, cdM: 0, cdB: 0, cam: 0, idle: 9, lean: 0, wet: false, knot: 0, cx: 0, cy: 0, cz: 0, zt: 0, dash: 0, tr: 0 };
  const an = { x: 0, y: 0, z: 0, knot: false }; let me = null, grp = null, ins = false; const st = { m: 1, q, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const floorY = (x, z, y) => { const l = City.isLand(x, z, y); S.wet = !l; if (!l) return Sea.height(x, z) + 0.03; const f = City.floorAt(x, z, y), r = y > 4 ? City.rim(x, z, y + 0.6, 0.42) : 0; return r > f ? r : f; };
  const wrap = (a) => Forms.wrap(a);

  /* İstenen yön: kameraya göre. ws: birim yön (yoksa 0), dönen: şiddet */
  function wish() { const a = Input.stick(), y = Forms.rig.yaw, fx = -Math.sin(y), fz = -Math.cos(y); ws.set(fx * a.y - fz * a.x, 0, fz * a.y + fx * a.x); const l = ws.length(); if (l > 0.08) { ws.multiplyScalar(1 / l); return Math.min(1, l); } ws.set(0, 0, 0); return 0; }
  function head(mg) { const h = Math.hypot(vel.x, vel.z); if (mg > 0.15) hd.copy(ws); else if (h > 5) hd.set(vel.x / h, 0, vel.z / h); else hd.set(-Math.sin(Forms.rig.yaw), 0, -Math.cos(Forms.rig.yaw)); return hd; }
  const say = (t, u) => { if ((S.say || 0) > 0) return; S.say = 2.6; Hud.banner(t, u || '', 'info'); Sfx.deny(); };
  function spend(k) { if (S.en < k) return false; S.en -= k; return true; }
  function air() { S.m = HAVA; S.at = 0; S.hang = 0; S.pr = false; S.ld = S.sq = S.ro = 0; }
  /* Takla: eksen çevresinde tam turlar. ax: 0 öne/arkaya, 1 yana, 2 burgu */
  function flip(ax, turns, dur) { if (ins) return; S.ax = ax; S.fp = 0; S.fa = turns * TAU; S.fw = Math.abs(S.fa) / dur; }

  /* ---------------- ipin tutunacağı yer ---------------- */
  const AZ = [0.34, 0.6, 0.12, 0.9, 1.2], ELV = [0.8, 0.58, 1.02, 0.4], REACH = 84;
  function rise() { const g = Math.max(0, City.groundY(pos.x, pos.z)), hi = clamp((0.1 - Forms.rig.pitch) * 1.6, -1, 1); S.hi = clamp(1 - smoothstep(8, 72, pos.y - g) * 2 + hi, -1, 1.4); return 20 + 7 * S.hi; }
  function seek(side) {
    const H0 = rise(); let bs = -1e9, on = false; const f = hd, rx = -f.z, rz = f.x; for (const sg of [side, -side]) for (const a of AZ) for (const e of ELV) {
      const ce = Math.cos(e), dy = Math.sin(e), cf = Math.cos(a) * ce, cr = Math.sin(a) * sg * ce, dx = f.x * cf + rx * cr, dz = f.z * cf + rz * cr; if (!City.segmentHit(pos.x, pos.y, pos.z, pos.x + dx * REACH, pos.y + dy * REACH, pos.z + dz * REACH)) continue; const h = City.hit, t = h.t * REACH; if (h.ny > 0.4 || t < 9 || dy * t < 7) continue;
      const s = -Math.abs(cf * t - 24) * 0.6 - Math.abs(dy * t - H0) * 0.55 - Math.abs(cr * t) * 0.3 - (sg === side ? 0 : 8); if (s > bs) { bs = s; on = true; an.x = pos.x + dx * t; an.y = pos.y + dy * t; an.z = pos.z + dz * t; S.sd = sg; }
    }
    an.knot = false; if (on && bs > -26) return true;
    /* yakında yüksek bina yok: ışık düğümü havada durur, gücü ışıktandır */
    if (S.en < 0.1) return on; if (pos.y > 330) return on; S.en -= 0.09; an.knot = true; S.sd = side; const sd = side * 4; an.x = pos.x + f.x * 21 + rx * sd; an.z = pos.z + f.z * 21 + rz * sd; an.y = pos.y + H0; return true;
  }
  function hook(mg) {
    head(mg); Input.take('hand'); if (!seek(S.sd)) return false; const f = hd, rx = -f.z, rz = f.x, dx = an.x - pos.x, dz = an.z - pos.z, fw = clamp(dx * f.x + dz * f.z, 6, 38), la = (dx * rx + dz * rz) * 0.1; piv.set(pos.x + f.x * fw + rx * la, an.y, pos.z + f.z * fw + rz * la);
    const L0 = piv.distanceTo(pos); let g = floorY(piv.x, piv.z, pos.y + 1); g = Math.max(g, floorY(pos.x, pos.z, pos.y - BH + 0.3), floorY(pos.x + f.x * fw * 1.9, pos.z + f.z * fw * 1.9, pos.y + 1)); S.L = L0; S.Lt = clamp(piv.y - g - 3.4, 6.5, 62); S.m = SAL; S.tt = 0; S.h0 = pos.y; S.past = false; S.ang = -1; S.fa = S.fp = 0; S.pr = false; S.ld = S.sq = S.ro = 0;
    const h = Math.hypot(vel.x, vel.z); if (h < 13) { vel.x += f.x * (13 - h) * 0.8; vel.z += f.z * (13 - h) * 0.8; } if (vel.y < -30) vel.y *= 0.9; Sfx.thread(an.knot); Ffb.gun(0.12); Pads.rumble(0.1, 0.3, 50); if (an.knot) { const c = me.L.uKo5.value; for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; Gfx.fire.emit(an.x + Math.cos(a) * 1.4, an.y + Math.sin(a) * 1.4, an.z, -Math.cos(a) * 3, -Math.sin(a) * 3, 0, 0.35, 0.4, 0.1, c.r * 5, c.g * 5, c.b * 5, 1, 0, 0); } } return true;
  }
  function letGo(auto) {
    const h = Math.hypot(vel.x, vel.z), sp = vel.length(), good = S.ang > 0.3 && S.ang < 1.2 && sp > 16 && vel.y > 3; air(); S.wait = auto ? 0.2 : 0.16; S.sd = -S.sd; vel.y += auto ? 2.4 : 4.4; const k = 1 + (auto ? 0.04 : 0.11) * clamp(1.4 - h / 40, 0, 1); vel.x *= k; vel.z *= k; Sfx.thread(false, 0.35);
    if (!auto && good) { const r = Math.random(), two = sp > 31; if (r < 0.4) trick(two ? 'ÇİFT TAKLA' : 'TAKLA', 0, two ? -2 : -1, two ? 1.15 : 0.8, two ? 40 : 20); else if (r < 0.72) trick('TERS TAKLA', 0, 1, 0.85, 25); else trick('BURGU', 2, 1, 0.8, 25); }
  }
  function trick(n, ax, turns, dur, pts) { flip(ax, turns, dur); if (World.active && !World.calm && S.tr <= 0) { S.tr = 1.2; World.points(pts); Hud.popup(pos.x, pos.y + 2, pos.z, '+' + pts, n); } }

  /* ---------------- çarpışma ---------------- */
  /* Bedenin iki küresi. Döner: yatay temas var mı (wn: duvarın yönü) */
  function solid() {
    let w = false; for (const [h, r] of [[-0.28, 0.42], [0.42, 0.4]]) { const c = Forms.pushOut(pos.x, pos.y + h, pos.z, r); if (!c) continue; pos.x += c.nx * c.d; pos.z += c.nz * c.d; if (Math.abs(c.ny) < 0.5) { w = true; const l = Math.hypot(c.nx, c.nz) || 1; wn.set(c.nx / l, 0, c.nz / l); S.wb = c.b; } else pos.y += c.ny * c.d; S.vn = vel.x * c.nx + vel.y * c.ny + vel.z * c.nz; if (S.vn < 0) { vel.x -= c.nx * S.vn; vel.y -= c.ny * S.vn; vel.z -= c.nz * S.vn; } } return w;
  }
  /* Araçlar: üstüne basılır, yanından itilir. Döner: basılan araç */
  function cars(dt) {
    let on = null, top = -1e9; if (pos.y > 16 && S.m !== YER) return null; const f = pos.y - BH; Traffic.near(pos.x, pos.z, 1.2, (c) => {
      if (c.lift > 0 || c.grow < 0.9) return; const lo = c.st === 'loose' || c.st === 'still', b = lo ? c.y - (c.cg || 0) : c.y, dx = pos.x - c.x, dz = pos.z - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), u = dx * cs - dz * sn, v = -(dx * sn + dz * cs), hw = c.t.hw + 0.22, hl = c.t.hl + 0.2; if (Math.abs(u) > hw || Math.abs(v) > hl) return; const big = c.t.h > 2, tp = b + (big || Math.abs(v) < c.t.hl * 0.5 ? c.t.h : c.t.h * 0.66) * (1 - (c.flat || 0) * 0.68);
      if (f > tp - 0.75) { if (tp > top) { top = tp; on = c; } return; } if (f + 1.8 < b) return; const spd = c.st === 'drive' ? Math.abs(c.v) : Math.hypot(c.vx || 0, c.vz || 0);
      if (spd > 5 && S.m === YER) { air(); vel.y = 9.5; S.wait = 0.4; flip(0, -1, 0.7); Sfx.horn(0.25, 1.2); return; } const a = hw - Math.abs(u), e = hl - Math.abs(v), su = Math.sign(u) || 1, sv = Math.sign(v) || 1; if (S.m === YER && spd < 5 && ws.x * dx + ws.z * dz < -0.3 && tp - f < 2.4) { air(); vel.y = Math.sqrt(2 * G * (tp - f + 0.4)); S.wait = 0.5; S.vault = 0.3; Sfx.jump(); return; } if (a < e) { pos.x += cs * a * su; pos.z -= sn * a * su; } else { pos.x -= sn * e * sv; pos.z -= cs * e * sv; } c.scare = 2;
    }); S.top = top; return on;
  }

  /* ---------------- yer ---------------- */
  function stand(dt, mg) {
    const bo = Input.held('boost'), wk = clamp((mg - 0.12) / 0.6, 0, 1), v1 = mg < 0.12 ? 0 : S.ld > 0 ? 0 : (bo ? SPR : lerp(1.3, RUN, wk)) * (S.sq > 0 && !S.ro ? 0.6 : 1), a = v1 ? (bo ? 5 : 8) : 11, on = S.car && S.car.st === 'drive' ? S.car : null, bx = on ? -Math.sin(on.yaw) * on.v : 0, bz = on ? -Math.cos(on.yaw) * on.v : 0; S.bx = bx; S.bz = bz;
    if (S.ro > 0) { S.ro -= dt; } else { vel.x = damp(vel.x, ws.x * v1 + bx, a, dt); vel.z = damp(vel.z, ws.z * v1 + bz, a, dt); if (v1 && bo) S.spr = true; else S.spr = false; } vel.y = 0; S.ld = Math.max(0, S.ld - dt); S.sq = Math.max(0, S.sq - dt); pos.x += vel.x * dt; pos.z += vel.z * dt; const rx = vel.x - bx, rz = vel.z - bz, hs = Math.hypot(rx, rz);
    if (hs > 0.6) S.yaw = S.yaw + clamp(wrap(Math.atan2(-rx, -rz) - S.yaw), -1, 1) * Math.min(1, dt * 13); else if (S.sh > 0.3 || ins) S.yaw += clamp(wrap(Math.atan2(-Player.ax, -Player.az) - S.yaw), -1, 1) * Math.min(1, dt * 9); if (on) S.yaw += (on.yw || 0) * dt;
    /* zemin: küçük basamak çıkılır, boşlukta düşülür */
    const c = cars(dt); let f = floorY(pos.x, pos.z, pos.y - BH); if (c && S.top > f) { f = S.top; S.car = c; S.wet = false; } else S.car = null; const y = f + BH, d = y - pos.y; if (d < -0.62) { air(); S.car = null; vel.x += 0; vel.y = hs > 11 ? 5.2 : hs > 5 ? 2.4 : -0.5; S.wait = 0.12; return; } if (Math.abs(d) > 0.05) S.dy = clamp(S.dy - d, -0.6, 0.6); pos.y = y; S.dy = damp(S.dy, 0, 14, dt);
    const o = S.ph; S.ph = (S.ph + H.freq(hs) * TAU * dt) % TAU; if (hs > 0.8 && (o < Math.PI) !== (S.ph < Math.PI)) { Sfx.foot(clamp(hs / 14, 0.15, 1), S.wet); if (S.wet) splash(hs); else if (hs > 12 && Math.random() < 0.7) Gfx.smoke.emit(pos.x, f + 0.12, pos.z, rx * 0.2, 0.5, rz * 0.2, 0.5, 0.2, 0.9, 0.62, 0.6, 0.55, 0.12, 1.6, 0.3); }
    /* duvara koşan tırmanır; alçak engelin üstünden atlar */
    if (solid() && mg > 0.2) { const into = -(ws.x * wn.x + ws.z * wn.z); if (into > 0.45) { const t = City.floorAt(pos.x - wn.x * 0.95, pos.z - wn.z * 0.95, pos.y + 2.2), h = t - (pos.y - BH); if (h > 0.4 && h < 2.7) { air(); vel.y = Math.sqrt(2 * G * (h + 0.45)); vel.x -= wn.x * 3; vel.z -= wn.z * 3; S.wait = 0.5; S.vault = 0.4; return; } S.wt += dt; if (S.wt > 0.1 || hs > 7) { climb(Math.max(6, hs)); return; } } else S.wt = 0; } else S.wt = 0;
    /* çatı korkuluğu: koşarken üstünden atlar; kenarda durunca üstüne sıçrayıp tüner */
    if (f > 4 && !S.car && mg > 0.2 && hs > 2.5) { const l = 0.35 + hs * 0.16, r = City.rim(pos.x + ws.x * l, pos.z + ws.z * l, f + 2.2, 0.6); if (r > f + 0.3 && ws.x * City.edge.nx + ws.z * City.edge.nz > 0.35) { air(); vel.y = Math.sqrt(2 * G * (r - f + 0.45)); S.wait = 0.24; S.vault = 0.2; Sfx.jump(); if (hs > 12) flip(0, -1, 0.7); return; } }
    if (hs < 0.4 && !S.car) {
      S.idle2 = (S.idle2 || 0) + dt; if (S.idle2 > 0.25 && pos.y > 5) {
        const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), r = City.rim(pos.x, pos.z, f + 2.2, 1.5), E = City.edge; if (r && Math.abs(r - f) < 0.1) S.yaw += clamp(wrap(Math.atan2(-E.nx, -E.nz) - S.yaw), -1, 1) * Math.min(1, dt * 8);
        else if (r > f + 0.3 && S.idle2 > 0.5 && S.sh < 0.05 && fx * E.nx + fz * E.nz > 0.3) { const u = Math.sqrt(2 * G * (r - f + 0.3)), t = (u + Math.sqrt(2 * G * 0.3)) / G; air(); vel.set((E.x - pos.x) / t, u, (E.z - pos.z) / t); S.wait = t + 0.2; S.vault = t + 0.1; Sfx.jump(); return; }
        S.pr = City.floorAt(pos.x + fx * 1.1, pos.z + fz * 1.1, pos.y) < pos.y - BH - 3;
      }
    } else { S.idle2 = 0; S.pr = false; }
    Input.take('boost'); if (Input.take('hand')) { air(); vel.y = JUMP + (S.spr ? 1.6 : 0); S.wait = 0.24; S.jp = true; S.car = null; Sfx.jump(); if (S.wet) splash(12); if (hs > 13 && Math.random() < 0.35) flip(0, -1, 0.75); }
  }
  function splash(v) { for (let i = 0; i < 6; i++) { const a = Math.random() * TAU; Gfx.smoke.emit(pos.x + Math.cos(a) * 0.3, pos.y - BH + 0.1, pos.z + Math.sin(a) * 0.3, Math.cos(a) * 2 + vel.x * 0.3, 2 + Math.random() * 2.4, Math.sin(a) * 2 + vel.z * 0.3, 0.45, 0.1, 0.5, 0.88, 0.94, 0.97, 0.35, 0.8, -9); } if (v > 10) Sfx.splash(0.16); }

  /* ---------------- hava ---------------- */
  function fly(dt, mg) {
    S.at += dt; S.vault = Math.max(0, (S.vault || 0) - dt); const dn = Input.held('brake'), hold = Input.held('hand'); S.dv = damp(S.dv, dn || vel.y < -38 ? 1 : 0, 4.5, dt); vel.y -= (vel.y > 0 && hold && S.jp ? G * 0.74 : G + (dn ? 15 : 0)) * dt; if (vel.y < 0) S.jp = false; const h0 = Math.hypot(vel.x, vel.z); if (mg > 0.12) { const A = (S.dash > 0 ? 4 : 18) * dt; vel.x += ws.x * A; vel.z += ws.z * A; const h = Math.hypot(vel.x, vel.z), m = Math.max(h0, 12); if (h > m) { vel.x *= m / h; vel.z *= m / h; } } S.dash = Math.max(0, S.dash - dt);
    const sp = vel.length(), k = 1 - Math.min(0.5, (0.02 + sp * 0.0008 + (sp > VM ? (sp - VM) * 0.03 : 0)) * dt); vel.multiplyScalar(k); pos.addScaledVector(vel, dt); const hs = Math.hypot(vel.x, vel.z); if (hs > 1) S.yaw += clamp(wrap(Math.atan2(-vel.x, -vel.z) - S.yaw), -1, 1) * Math.min(1, dt * 7);
    if (solid()) { const into = -(ws.x * wn.x + ws.z * wn.z) * mg, hit = Math.max(0, -S.vn); if (S.wc <= 0 && !dn && S.vault <= 0 && (into > 0.35 || (hit > 7 && mg < 0.12) || hold)) { climb(Math.max(hit * 0.55, vel.y * 0.8, 3)); return; } }
    const c = cars(dt); let f = floorY(pos.x, pos.z, pos.y - BH + 0.15); if (c && S.top > f) { f = S.top; S.car = c; } if (pos.y - BH <= f && vel.y <= 0.5) { touch(f, mg); return; }
    if (hold && S.at > S.wait && S.wc <= 0 && (vel.y < (S.hi < 0 ? 4 + 15 * S.hi : 4) || Input.take('hand')) && S.vault <= 0) { if (!hook(mg)) say('TUTUNACAK YER YOK', 'Yakında yüksek bina yok, ışık da bitti: yere konunca dolar'); return; } if (Input.take('boost')) zip(mg);
  }
  /* Konma: hızına göre ayakta, yuvarlanarak ya da tek diz üstünde */
  function touch(f, mg) {
    const v = -vel.y, hs = Math.hypot(vel.x, vel.z); pos.y = f + BH; vel.y = 0; S.m = YER; S.fa = S.fp = 0; S.dv = 0; S.dy = 0; S.at = 0; S.wt = 0; if (S.wet) { Fx.splash(pos.x, pos.z, clamp(v / 26, 0.3, 1.2)); Sfx.splash(clamp(v / 30, 0.15, 0.8)); }
    if ((v > 25 && mg < 0.3) || (v > 13 && Input.held('brake'))) {
      S.ld = 0.55; vel.set(0, 0, 0); const k = clamp((v - 10) / 40, 0.25, 1); Sfx.thud(0.5 + k * 0.5); Player.shake(0.25 + k * 0.5); Pads.rumble(0.9 * k, 0.6, 220); Ffb.hit(0.4 * k, 0); World.shock(pos.x, f + 0.5, pos.z, 6 + 8 * k, 60 + 260 * k, false, true); const c = me.L.uKo5.value; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU, s = 9 + 9 * k; Gfx.smoke.emit(pos.x + Math.cos(a), f + 0.2, pos.z + Math.sin(a), Math.cos(a) * s, 0.8, Math.sin(a) * s, 0.8, 0.6, 2.6, 0.6, 0.57, 0.52, 0.22, 2.4, 0.4); if (i % 2) Gfx.fire.emit(pos.x + Math.cos(a), f + 0.15, pos.z + Math.sin(a), Math.cos(a) * s * 1.5, 0.3, Math.sin(a) * s * 1.5, 0.4, 0.5, 0.1, c.r * 5, c.g * 5, c.b * 5, 1, 1.5, 0); } rings.push({ x: pos.x, y: f + 0.12, z: pos.z, t: 0, R: 7 + 8 * k });
    } else if (v > 12 && mg > 0.3 && !ins) { S.ro = 0.44; flip(0, -1, 0.46); Sfx.foot(1); Player.shake(0.08); const m = Math.max(hs, 8); vel.set(ws.x * m, 0, ws.z * m); S.yaw = Math.atan2(-ws.x, -ws.z); } else if (v > 6) { S.sq = 0.16; Sfx.foot(1, S.wet); }
  }

  /* ---------------- sallanma ---------------- */
  function swing(dt, mg) {
    S.tt += dt; const hold = Input.held('hand'), bo = Input.held('boost') && S.en > 0.02; let hs = Math.hypot(vel.x, vel.z), sp = vel.length(); if (hs > 0.5) hd.set(vel.x / hs, 0, vel.z / hs);
    /* dönüş: hız ve ipin asıldığı nokta birlikte döner */
    if (mg > 0.15) { const d = clamp(wrap(Math.atan2(-ws.x, -ws.z) - Math.atan2(-hd.x, -hd.z)), -1.2, 1.2), a = clamp(d * 2.4, -1.7, 1.7) * dt, c = Math.cos(a), s = Math.sin(a), px = piv.x - pos.x, pz = piv.z - pos.z, vx = vel.x, vz = vel.z; vel.x = vx * c + vz * s; vel.z = vz * c - vx * s; piv.x = pos.x + px * c + pz * s; piv.z = pos.z + pz * c - px * s; hd.set(vel.x, 0, vel.z).normalize(); }
    /* asılma noktası gidiş çizgisinin üstüne kayar: yana sürüklenmez */
    { const rx = -hd.z, rz = hd.x, w = ((piv.x - pos.x) * rx + (piv.z - pos.z) * rz) * (1 - Math.exp(-2.2 * dt)); piv.x -= rx * w; piv.z -= rz * w; }
    vel.y -= G * dt; const pump = (mg > 0.15 ? 7.5 : 4) + (bo ? 13 : 0); if (bo) S.en = Math.max(0, S.en - 0.1 * dt); if (sp > 0.5 && sp < (bo ? VM : 36)) { const k = pump * dt / sp; vel.x += vel.x * k; vel.y += vel.y * k * 0.6; vel.z += vel.z * k; } if (sp > VM) vel.multiplyScalar(1 - (sp - VM) * 0.02 * dt);
    if (S.L > S.Lt) { const o = S.L; S.L = Math.max(S.Lt, S.L - (16 + sp * 0.35) * dt); vel.multiplyScalar(1 + (o - S.L) / S.L * 0.35); } pos.addScaledVector(vel, dt);
    /* ip boşalınca toplanır, gerilince yumuşak tutar: hız kaybolmaz, yönü döner */
    _v.copy(pos).sub(piv); const d = _v.length(); if (d < S.L) S.L = Math.max(6.5, d, S.L - (S.hi > 0 ? 60 : 9) * dt); else { _v.multiplyScalar(1 / d); pos.addScaledVector(_v, -(d - S.L) * (1 - Math.exp(-14 * dt))); const vr = vel.dot(_v); if (vr > 0) { const s0 = vel.length(); vel.addScaledVector(_v, -vr * (1 - Math.exp(-24 * dt))); const s1 = vel.length() || 1; vel.multiplyScalar(lerp(1, s0 / s1, 0.92)); } }
    hs = Math.hypot(vel.x, vel.z); sp = vel.length(); const al = (pos.x - piv.x) * hd.x + (pos.z - piv.z) * hd.z; S.ang = Math.atan2(al, piv.y - pos.y); S.yaw += clamp(wrap(Math.atan2(-hd.x, -hd.z) - S.yaw), -1, 1) * Math.min(1, dt * 8); if (S.ang > 0) S.past = true;
    if (solid() && S.wc <= 0) { const hit = -S.vn; if (hit > 3 || mg > 0.2) { climb(Math.max(6, sp * 0.55)); return; } } const c = cars(dt); let f = floorY(pos.x, pos.z, pos.y - BH + 0.1); if (c && S.top > f) f = S.top; if (pos.y - BH < f) { pos.y = f + BH; if (vel.y < 0) { vel.y *= -0.15; S.Lt = Math.max(6.5, S.Lt - 1.5); if (hs > 6) { Sfx.foot(0.8, S.wet); if (S.wet) splash(20); } else { touch(f, mg); return; } } }
    if (!hold) { letGo(false); return; } if (S.tt > 0.25 && ((S.past && (S.ang > 0.98 || (S.ang > 0.44 + 0.16 * S.hi && pos.y > S.h0 - 1 + 6 * S.hi) || (S.ang > 0.32 && vel.y < 2.5))) || pos.y > piv.y - 2 || S.tt > 5)) letGo(true); if (Input.take('boost') && !bo) zip(mg);
  }

  /* ---------------- duvar ---------------- */
  function climb(v) { S.m = DUVAR; S.fa = S.fp = 0; S.dv = 0; S.wall = 0; S.pr = false; S.car = null; S.wt = 0; const t = vel.x * -wn.z + vel.z * wn.x, h = Math.abs(t); if (h > v) vel.set(-wn.z * t, Math.max(vel.y * 0.5, 2), wn.x * t); else vel.set(-wn.z * t * 0.6, v, wn.x * t * 0.6); Sfx.foot(1); }
  function wallrun(dt, mg) {
    S.wall += dt; const bo = Input.held('boost'), top = bo ? 17 : 10.5, tx = -wn.z, tz = wn.x, into = -(ws.x * wn.x + ws.z * wn.z) * (mg > 0.12 ? 1 : 0), side = (ws.x * tx + ws.z * tz) * (mg > 0.12 ? 1 : 0); let vt = vel.x * tx + vel.z * tz, vy = vel.y; const coast = mg < 0.12 && S.wall < 0.5; if (!coast) { const k = Math.min(1, dt * 7), l = Math.hypot(into, side) || 1; vt += (side / l * top * Math.min(1, mg * 1.2) - vt) * k; vy += (into / l * top * Math.min(1, mg * 1.2) - vy) * k; } else vy -= 6 * dt;
    vel.set(tx * vt, vy, tz * vt); const sp = Math.hypot(vt, vy), hang = sp < 1.2 && mg < 0.12; S.hang = hang ? (S.hang || 0) + dt : 0; pos.addScaledVector(vel, dt); const D = hang ? 0.8 : 0.98, hit = City.segmentHit(pos.x + wn.x * 0.6, pos.y, pos.z + wn.z * 0.6, pos.x - wn.x * 1.9, pos.y, pos.z - wn.z * 1.9), n = City.hit;
    if (Input.held('brake')) { air(); S.wc = 0.45; vel.x += wn.x * 3; vel.z += wn.z * 3; return; }
    if (!hit || Math.abs(n.ny) > 0.5) {
      if (vy > 1.5 || into > 0.3) { const h = Math.max(City.floorAt(pos.x - wn.x * 1.6, pos.z - wn.z * 1.6, pos.y + 1.6), City.rim(pos.x - wn.x, pos.z - wn.z, pos.y + 2.6, 1.2)); air(); S.vault = 0.35; S.wait = 0.45; vel.set(tx * vt * 0.6 - wn.x * 5.5, clamp(Math.sqrt(Math.max(0, 2 * G * (h + BH + 0.5 - pos.y))), 4.5, 12), tz * vt * 0.6 - wn.z * 5.5); if (sp > 12) flip(0, -1, 0.6); return; }
      air(); S.wc = 0.25; S.wait = 0.3; vel.set(tx * vt - wn.x * 2, vy + 3.5, tz * vt - wn.z * 2); return;
    }
    if (Math.abs(n.nx * wn.x + n.nz * wn.z) < 0.9) wn.set(n.nx, 0, n.nz).normalize(); { const w = (pos.x - n.x) * wn.x + (pos.z - n.z) * wn.z, e = (D - w) * Math.min(1, dt * 14); pos.x += wn.x * e; pos.z += wn.z * e; }
    /* köşede karşıdaki duvara geçer */
    const c = Forms.pushOut(pos.x, pos.y, pos.z, 0.5); if (c && Math.abs(c.ny) < 0.5 && c.nx * wn.x + c.nz * wn.z < 0.5) { pos.x += c.nx * c.d; pos.z += c.nz * c.d; const u = Math.abs(vt); wn.set(c.nx, 0, c.nz).normalize(); vel.set(0, Math.max(vy, u * 0.8), 0); }
    const f = floorY(pos.x, pos.z, pos.y - BH + 0.1); if (pos.y - BH < f && vel.y <= 0) { pos.y = f + BH; S.m = YER; vel.y = 0; S.wt = -0.3; return; }
    const o = S.ph; S.ph = (S.ph + H.freq(sp) * TAU * dt) % TAU; if (sp > 2 && (o < Math.PI) !== (S.ph < Math.PI)) { Sfx.foot(clamp(sp / 16, 0.2, 0.9)); Gfx.smoke.emit(pos.x - wn.x * 0.95, pos.y - 0.1, pos.z - wn.z * 0.95, wn.x, 0.3, wn.z, 0.4, 0.1, 0.42, 0.42, 0.41, 0.39, 0.1, 1.4, 0.3); }
    if (Input.take('hand')) { air(); S.wait = 0.2; S.wc = 0.35; S.jp = true; const a = mg > 0.12 && into < -0.2; vel.set(wn.x * 8.5 + tx * vt * 0.8 + (a ? ws.x * 5 : 0), 9.5 + Math.max(0, vy) * 0.35, wn.z * 8.5 + tz * vt * 0.8 + (a ? ws.z * 5 : 0)); S.sd = -S.sd; Sfx.jump(); if (Math.random() < 0.5) flip(0, 1, 0.75); return; }
    if (Input.take('boost') && hang) zip(mg);
  }

  /* ---------------- çekilme ---------------- */
  /* Nişandaki bina yüzü: varsa oraya çekilir, yoksa havada atılır */
  function mark(op, on) { const P = Player; if (!(P.rayX * P.rayX + P.rayY * P.rayY + P.rayZ * P.rayZ > 0.5)) return false; const c = Gfx.camera.position, a = Math.max(2, Math.hypot(c.x - pos.x, c.y - pos.y, c.z - pos.z)), R = 150; if (!City.segmentHit(c.x + P.rayX * a, c.y + P.rayY * a, c.z + P.rayZ * a, c.x + P.rayX * R, c.y + P.rayY * R, c.z + P.rayZ * R)) return false; const h = City.hit; if (Math.hypot(h.x - pos.x, h.y - pos.y, h.z - pos.z) < 7) return false; (op || zp).set(h.x, h.y, h.z); (on || zn).set(h.nx, h.ny, h.nz); return true; }
  function zip(mg) {
    if (mark()) { if (!spend(0.05)) { say('IŞIK BİTTİ', 'Yerde ya da duvarda hızlı dolar'); return; } S.m = CEK; S.zt = 0; S.fa = S.fp = 0; S.pr = false; S.car = null; S.dv = 0; Sfx.thread(false, 1.2); Pads.rumble(0.3, 0.5, 90); return; }
    if (S.dash > 0) return; if (!spend(0.07)) { say('IŞIK BİTTİ', 'Yerde ya da duvarda hızlı dolar'); return; } head(mg); const c = Math.cos(Forms.rig.pitch), y = clamp(-Math.sin(Forms.rig.pitch), pos.y - BH < floorY(pos.x, pos.z, pos.y) + 9 ? 0 : -0.5, 0.7); S.dash = 0.55; const v = Math.max(26, vel.length() + 8); vel.set(hd.x * v * c, y * v * 0.8 + 4, hd.z * v * c); trick('ATILIŞ', 2, 1, 0.5, 5); Sfx.whoosh(1); ghostRing();
  }
  function pull(dt, mg) {
    S.zt += dt; dir.copy(zp).addScaledVector(zn, zn.y > 0.5 ? BH : 1).sub(pos); const d = dir.length(); dir.multiplyScalar(1 / Math.max(d, 0.01)); const v = Math.min(66, 24 + S.zt * 150); vel.lerp(_v.copy(dir).multiplyScalar(v), Math.min(1, dt * 14)); const go = v * dt; pos.addScaledVector(vel, dt); S.yaw += clamp(wrap(Math.atan2(-dir.x, -dir.z) - S.yaw), -1, 1) * Math.min(1, dt * 12);
    if (d < go + 1.6 || S.zt > 3) { if (zn.y > 0.5) { pos.y = zp.y + BH + 0.05; vel.multiplyScalar(0.28); air(); S.wait = 0.25; return; } wn.set(zn.x, 0, zn.z).normalize(); const t = Math.max(City.floorAt(pos.x - wn.x * 1.8, pos.z - wn.z * 1.8, pos.y + 3.4), City.rim(pos.x - wn.x * 1.2, pos.z - wn.z * 1.2, pos.y + 3.4, 1.4)), h = t - pos.y; if (h > -1 && h < 3.4) { air(); S.vault = 0.4; S.wait = 0.45; vel.set(-wn.x * 6, Math.sqrt(2 * G * (h + BH + 0.6)), -wn.z * 6); flip(0, -1, 0.62); return; } vel.set(0, 3, 0); climb(4); S.wall = 0.4; return; }
    if (solid()) { climb(8); return; } const f = floorY(pos.x, pos.z, pos.y - BH); if (pos.y - BH < f) { pos.y = f + BH; if (dir.y < 0) { touch(f, mg); return; } }
    if (Input.take('hand')) { air(); S.wait = 0.3; vel.multiplyScalar(0.72); vel.y += 9; S.jp = true; trick('FIRLAYIŞ', 0, -1, 0.7, 15); }
  }
  const rings = []; function ghostRing() { rings.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, R: 2.6, d: vel.clone().normalize() }); }

  /* ---------------- her kare ---------------- */
  function step(dt) {
    const P = Player, r = Forms.rig, lk = Input.look(); r.steer(dt, 2.6, 1.8, -1.2, 1.3); if (Math.abs(lk.x) + Math.abs(lk.y) > 0.002) S.idle = 0; else S.idle += dt; const mg = wish(); S.say = Math.max(0, (S.say || 0) - dt); S.wc = Math.max(0, S.wc - dt); S.tr = Math.max(0, S.tr - dt); const h = Math.hypot(vel.x, vel.z);
    /* bakışa dokunulmuyorsa kamera gidiş yönüne döner */
    if (S.idle > (Input.mouse ? 1.6 : 0.55) && h > 5 && S.m !== DUVAR) { const d = wrap(Math.atan2(-vel.x, -vel.z) - r.yaw), k = clamp(h / 24, 0.2, 1) * (Input.mouse ? 0.9 : 1.9); if (Math.abs(d) < 2.4) r.yaw = wrap(r.yaw + clamp(d, -0.9, 0.9) * Math.min(1, k * dt)); r.pitch = damp(r.pitch, S.m === SAL ? 0.06 : 0.16, 0.8 * k, dt); }
    if (ins && S.m === DUVAR && S.idle > 0.5 && vel.y > 3) r.pitch = damp(r.pitch, -0.75, 2.2, dt);
    const n = dt > 0.02 ? 2 : 1, e = dt / n; for (let i = 0; i < n; i++) switch (S.m) { case HAVA: fly(e, mg); break; case SAL: swing(e, mg); break; case DUVAR: wallrun(e, mg); break; case CEK: pull(e, mg); break; default: stand(e, mg); }
    if (S.m !== YER) S.car = null; pos.y = Math.min(pos.y, 900); S.en = clamp(S.en + dt * (S.m === YER ? 0.2 : S.m === DUVAR ? 0.14 : 0.045), 0, 1); P.fuel = S.en * P.tank; P.boosting = Input.held('boost');
    if (S.fa) { const s = Math.sign(S.fa), w = S.fw * dt * s; S.fp += w; if (Math.abs(S.fp) >= Math.abs(S.fa)) S.fa = S.fp = 0; }
    /* düşmana üstten basmak, araçla çarpışmak */
    const he = World.playerHit(pos.x, pos.y, pos.z, 0.8, true); if (he && S.hitT <= 0) { S.hitT = 0.5; const v = vel.length(); World.hurt(he, 40 + v * 7); Hud.hitMark(); Sfx.thud(0.5); P.shake(0.25); if (S.m !== DUVAR) { air(); S.wait = 0.2; vel.y = 11; flip(0, -1, 0.7); } if (!he.K.air) P.damage(3, he.x, he.y, he.z); if (!P.alive) return; } S.hitT = Math.max(0, (S.hitT || 0) - dt);
    turnBody(dt, mg); Forms.aim(pos.x, pos.y + 0.5, pos.z, 1500); P.acquire(dt); out(); arms(dt); if (Input.take('lights')) S.lit = !lit(); if (Input.take('horn')) Sfx.horn(0.2, 1.6);
    const sp = vel.length(); Sfx.motor('hero', clamp((sp - 6) / 44, 0, 1), S.m === SAL || S.m === CEK ? 0.8 : 0.4); Ffb.force(-Pads.S.steer * 0.25, clamp(sp / 60, 0, 1), { road: 0.1, spring: 0.6, damp: 0.6, eng: 0, tel: 0 }); Gfx.fx.blur = damp(Gfx.fx.blur || 0, clamp((sp - 28) / 60, 0, 0.35), 4, dt);
  }
  const lit = () => (S.lit === undefined ? Sky.st.night > 0.4 : S.lit);
  /* Bedenin dönüşü: yerde dik, sallanırken ipin yönünde, duvarda duvara dik, dalışta baş aşağı */
  function turnBody(dt, mg) {
    const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), hs = Math.hypot(vel.x, vel.z); let k = 14; switch (S.m) {
      case YER: { const w = dt > 0 ? wrap(S.yaw - (S.y0 === undefined ? S.yaw : S.y0)) / dt : 0; S.lean = damp(S.lean, clamp(w * hs * 0.0045, -0.34, 0.34), 7, dt); H.face(qt, fz * S.lean, 1, -fx * S.lean, fx, 0, fz); break; }
      case SAL: { up.copy(piv).sub(pos).normalize(); _v.set(an.x - pos.x, an.y - pos.y, an.z - pos.z).normalize(); up.lerp(_v, 0.35); up.y += 0.25; up.normalize(); H.face(qt, up.x, up.y, up.z, fx, 0, fz); k = 9; break; }
      case DUVAR: { const sp = vel.length(); if (S.hang > 0.05) { H.face(qt, wn.x * 0.5, 0.87, wn.z * 0.5, -wn.x, 0, -wn.z); k = 9; } else { const u = Math.abs(vel.y) / (sp + 0.1); H.face(qt, wn.x, 0.12 + 0.3 * (1 - u), wn.z, sp > 0.6 ? vel.x : 0, sp > 0.6 ? vel.y : 1, sp > 0.6 ? vel.z : 0); k = 12; } break; }
      case CEK: H.face(qt, dir.x * 0.94, dir.y * 0.94 + 0.3, dir.z * 0.94, dir.x * 0.3, dir.y * 0.3 - 1, dir.z * 0.3); k = 13; break;
      default: { const sp = vel.length() || 1, a = 0.1 + clamp(hs * 0.009, 0, 0.35) - clamp(vel.y * 0.006, -0.12, 0.2), b = Math.min(2.65, Math.acos(clamp(vel.y / sp, -1, 1))), t = lerp(a, b, S.dv), c = Math.cos(t), s = Math.sin(t); H.face(qt, fx * s, c, fz * s, fx * c, -s, fz * c); k = 7; }
    }
    S.y0 = S.yaw; q.slerp(qt, 1 - Math.exp(-k * dt));
  }
  const _ax = [V(1, 0, 0), V(0, 0, 1), V(0, 1, 0)], qo = Q(); function whole() { qo.copy(q); if (S.fa) qo.multiply(_q.setFromAxisAngle(_ax[S.ax], -S.fp * (S.ax ? 1 : -1))); return qo; }
  function out() { const P = Player; P.pos.copy(pos); P.x = pos.x; P.y = pos.y; P.z = pos.z; P.quat.copy(whole()); P.fx = -Math.sin(S.yaw); P.fy = 0; P.fz = -Math.cos(S.yaw); P.fwd.set(P.fx, 0, P.fz); P.up.set(0, 1, 0); P.right.set(-P.fz, 0, P.fx); P.vx = vel.x; P.vy = vel.y; P.vz = vel.z; P.speed = vel.length(); P.pitchDeg = 0; P.rollDeg = 0; }
  function muzzle(kind, sd, m) { const i = S.m === SAL ? (S.sd > 0 ? 0 : 1) : 1; me.hand(i, m); return m.addScaledVector(_w.set(Player.ax, Player.ay, Player.az), 0.22); }


  /* ---------------- silahlar ---------------- */
  const shs = [], nets = [], thr = [], knots = []; let sl = null, mek = null;
  const ay = (e) => (e.isCar ? e.y + 0.7 : World.aimY(e)), near2 = (x, y, z, R, skip) => { let b = null, bd = R; for (const e of World.ents) { if (!e.alive || e.pal || skip.includes(e)) continue; const d = Math.hypot(e.x - x, World.aimY(e) - y, e.z - z) - e.r; if (d < bd) { bd = d; b = e; } } return b; };
  function arms(dt) {
    const P = Player; S.cdR = Math.max(0, S.cdR - dt); S.cdM = Math.max(0, S.cdM - dt); S.cdB = Math.max(0, S.cdB - dt); S.sh = Input.held('fire') && !sl ? 0.5 : Math.max(0, S.sh - dt);
    P.arms(dt, { gun: !sl && undefined, rocket: false, missile: false, rate: 0.7, dmg: 1.4, speed: 500, spread: 0.002, flash: 0.02, kick: 0.07, snd: Sfx.needle, shot: needle });
    if (Input.take('rocket')) { if (S.cdR <= 0) shuttle(); else Sfx.deny(); } if (Input.take('missile')) { if (S.cdM <= 0) net(); else Sfx.deny(); } if (Input.take('bomb') && !sl) { if (S.cdB <= 0) grab(); else Sfx.deny(); }
    if (shs.length) shuttles(dt); if (nets.length) netsUp(dt); if (sl) whirl(dt); if (thr.length) flying(dt); for (let i = knots.length - 1; i >= 0; i--) if ((knots[i].t += dt) > 0.55) knots.splice(i, 1);
  }
  function needle(m, dx, dy, dz, v, dmg) { const c = me.L.uKo5.value; me.pulse = 1; World.fireNeedle(m.x, m.y, m.z, dx, dy, dz, v, dmg, c); Fx.glow(m.x + dx * 0.25, m.y + dy * 0.25, m.z + dz * 0.25, 0.55, 0.05, c.r * 6, c.g * 6, c.b * 6); line(m.x, m.y, m.z, m.x + dx * 9, m.y + dy * 9, m.z + dz * 9, 0.03, c, 5); }
  function thread(e) { me.hand(1, _h); const x = e.x - _h.x, y = World.aimY(e) - _h.y, z = e.z - _h.z, l = Math.hypot(x, y, z) || 1; Online.shot(7, _h.x, _h.y, _h.z, x / l, y / l, z / l, 0, l); }
  /* Mekik: hedeften hedefe seker, aralarına ip gerer; sonunda ipler çekilip düğümlenir */
  function shuttle() {
    const P = Player, m = muzzle('rocket', 1, V()); let b = P.aimTarget && P.aimTarget.alive ? P.aimTarget : null, bs = 0.5; if (!b) for (const e of World.ents) { if (!e.alive || e.pal) continue; const x = e.x - pos.x, y = World.aimY(e) - pos.y, z = e.z - pos.z, d = Math.hypot(x, y, z), a = Math.acos(clamp((x * P.ax + y * P.ay + z * P.az) / d, -1, 1)); if (d < 340 && a + d * 0.0006 < bs) { bs = a + d * 0.0006; b = e; } }
    S.cdR = 4.5; S.sh = 0.6; me.pulse = 1; shs.push({ x: m.x, y: m.y, z: m.z, dx: P.ax, dy: P.ay, dz: P.az, e: b, hit: [], t: 0, d: 0, back: false }); Sfx.shuttle(0); Ffb.gun(0.3);
  }
  function shuttles(dt) {
    const g = Save.stat('gun').dmg, P = Player; for (let i = shs.length - 1; i >= 0; i--) {
      const s = shs[i], v = 175 * dt; s.t += dt; let tx, ty, tz; if (s.back) { tx = pos.x; ty = pos.y + 0.3; tz = pos.z; } else if (s.e && s.e.alive) { tx = s.e.x; ty = World.aimY(s.e); tz = s.e.z; } else if (s.e) { s.e = near2(s.x, s.y, s.z, 120, s.hit); if (!s.e) s.back = true; continue; } else { tx = s.x + s.dx * 50; ty = s.y + s.dy * 50; tz = s.z + s.dz * 50; s.d += v; if (s.d > 150) s.back = true; }
      const dx = tx - s.x, dy = ty - s.y, dz = tz - s.z, l = Math.hypot(dx, dy, dz) || 1, r = s.back ? 1.2 : s.e ? s.e.r * 0.7 + 0.6 : 0, k = Math.min(1, v / l), X = s.x + dx * k, Y = s.y + dy * k, Z = s.z + dz * k; if (!s.back && !s.e && City.segmentHit(s.x, s.y, s.z, X, Y, Z)) { Fx.sparks(City.hit.x, City.hit.y, City.hit.z, 8, false); if (City.hit.b) World.hurtBuilding(City.hit.b, g * 3); s.back = true; Sfx.shuttle(2); continue; }
      Fx.trail(X, Y, Z, 0.3, 0.3, 0.9, 0.2); s.x = X; s.y = Y; s.z = Z; if (l > v + r) { if (s.t > 7) shs.splice(i, 1); continue; }
      if (s.back) { shs.splice(i, 1); me.pulse = 1; Sfx.shuttle(6); continue; }
      if (s.e) { const e = s.e, p = s.hit[s.hit.length - 1]; s.hit.push(e); if (Online.on) thread(e); World.hurt(e, e.kind === 'oyuncu' ? 130 : g * 8); Hud.hitMark(); const c = me.L.uKo5.value; Fx.glow(X, Y, Z, 5, 0.16, c.r * 6, c.g * 6, c.b * 6); Fx.sparks(X, Y, Z, 8, false); Sfx.shuttle(s.hit.length); s.e = s.hit.length < 6 ? near2(X, Y, Z, 120, s.hit) : null; if (!s.e) { s.back = true; knots.push({ L: s.hit.map(q => [q.x, World.aimY(q), q.z]), t: 0 }); if (s.hit.length > 1) { for (const q of s.hit) if (q.alive) World.hurt(q, g * 3); if (World.active && !World.calm && s.hit.length > 2) { const n = s.hit.length * 15; World.points(n); Hud.popup(X, Y + 4, Z, '+' + n, 'DÜĞÜM ×' + s.hit.length); } } } }
    }
  }
  /* Ağ: açılarak uçar, çarptığı düşmanları sarar; uçanlar düşer, yerdekiler olduğu yerde kalır */
  function net() { const P = Player, m = muzzle('missile', 1, V()); S.cdM = 5; S.sh = 0.6; me.pulse = 1; if (Online.on) Online.shot(10, m.x, m.y, m.z, P.ax, P.ay, P.az, 130, 0, P.aimTarget); nets.push({ x: m.x, y: m.y, z: m.z, dx: P.ax, dy: P.ay, dz: P.az, e: P.aimTarget, t: 0, a: 0, st: 0 }); Sfx.weave(); Ffb.gun(0.35); }
  function netsUp(dt) {
    for (let i = nets.length - 1; i >= 0; i--) {
      const n = nets[i]; n.t += dt; if (n.st) { n.st -= dt; if (n.st <= 0) nets.splice(i, 1); continue; } if (n.e && n.e.alive) { const x = n.e.x - n.x, y = World.aimY(n.e) - n.y, z = n.e.z - n.z, l = Math.hypot(x, y, z) || 1, k = Math.min(1, dt * 5); n.dx += (x / l - n.dx) * k; n.dy += (y / l - n.dy) * k; n.dz += (z / l - n.dz) * k; const q = Math.hypot(n.dx, n.dy, n.dz); n.dx /= q; n.dy /= q; n.dz /= q; }
      const v = 130 * dt, X = n.x + n.dx * v, Y = n.y + n.dy * v, Z = n.z + n.dz * v, R = Math.min(4.2, 0.4 + n.t * 14); let hit = false; for (const e of World.ents) if (e.alive && !e.pal && Math.hypot(e.x - X, World.aimY(e) - Y, e.z - Z) < e.r + R) { hit = true; break; }
      if (hit) { let k = 0; const c = me.L.uKo5.value; for (const e of World.ents) if (k < 6 && e.alive && !e.pal && Math.hypot(e.x - X, World.aimY(e) - Y, e.z - Z) < e.r + 9) { World.tangle(e, 4.5, c); k++; } Hud.hitMark(); Sfx.weave(1); Fx.glow(X, Y, Z, 9, 0.2, c.r * 5, c.g * 5, c.b * 5); nets.splice(i, 1); continue; }
      const wall = City.segmentHit(n.x, n.y, n.z, X, Y, Z), h = City.hit; if (wall) { n.x = h.x + h.nx * 0.1; n.y = h.y + h.ny * 0.1; n.z = h.z + h.nz * 0.1; n.dx = -h.nx; n.dy = -h.ny; n.dz = -h.nz; n.st = 3; Sfx.weave(1); continue; } const g = City.isLand(X, Z, Y) ? City.groundY(X, Z) : WATER_Y; n.x = X; n.y = Y; n.z = Z; if (Y < g + 0.2) { n.y = g + 0.15; n.dx = n.dz = 0; n.dy = -1; n.st = 3; continue; } if (n.t > 2.4) nets.splice(i, 1);
    }
  }
  /* Sapan: iki iple en yakın aracı tutar, çevresinde döndürür, bırakınca nişana fırlatır */
  const LOOT = ['armor', 'truck', 'turret', 'tank'];
  function grab() {
    const P = Player; let b = null, bs = 1e9; const see = (e, y) => { const x = e.x - pos.x, z = e.z - pos.z, d = Math.hypot(x, y - pos.y, z), a = Math.acos(clamp((x * P.ax + (y - pos.y) * P.ay + z * P.az) / (d || 1), -1, 1)); if (d > 60 || (a > 0.5 && d > 22)) return; const s = d * 0.05 + a * 2.2; if (s < bs) { bs = s; b = e; } };
    for (const e of World.ents) if (e.alive && !e.pal && LOOT.includes(e.kind) && !(e.lift > 0)) see(e, e.y + 1); Traffic.near(pos.x, pos.z, 58, (c) => { if (!(c.lift > 0) && c.t.hl < 5 && !(c.fire > 0)) see(c, c.y + 0.7); });
    if (!b) { say('SAPANLIK ARAÇ YOK', 'Bir arabaya ya da kara düşmanına yaklaş'); return; } if (b.isCar) { Traffic.loosen(b, 0, 0, 0); b.haz = 1; } else World.pluck(b); b.lift = 0.15; const dx = b.x - pos.x, dz = b.z - pos.z; sl = { e: b, t: 0, a: Math.atan2(dz, dx), r: Math.hypot(dx, dz), y: b.y - pos.y, w: 0, hit: 0 }; Sfx.thread(false, 1); Sfx.thud(0.3); S.cdB = 3; if (S.m === YER) S.ld = S.sq = 0;
  }
  function whirl(dt) {
    const s = sl, e = s.e; if (!e.alive) { sl = null; return; } s.t += dt; e.lift = 0.15; s.w = damp(s.w, 9.5, 3.4, dt); const o = Math.floor(s.a / TAU); s.a += s.w * dt; if (Math.floor(s.a / TAU) !== o) Sfx.whoosh(0.7); s.r = damp(s.r, 7.4, 5, dt); s.y = damp(s.y, 1.5, 5, dt); const x = pos.x + Math.cos(s.a) * s.r, z = pos.z + Math.sin(s.a) * s.r, g = City.isLand(x, z, pos.y) ? City.floorAt(x, z, pos.y) : WATER_Y, y = Math.max(pos.y + s.y + Math.sin(s.a) * 0.5, g + 0.5); e.x = x; e.y = y; e.z = z; e.yaw = -s.a; if (e.rollV !== undefined) e.rollV = 0;
    s.hit -= dt; if (s.hit <= 0) { const c = Forms.pushOut(x, y + 0.6, z, 1.5); if (c) { s.hit = 0.3; if (c.b) World.hurtBuilding(c.b, 90); Fx.sparks(x, y, z, 12, false); Sfx.thud(0.5); Player.shake(0.12); } for (const q of World.ents) if (q !== e && q.alive && !q.pal && Math.hypot(q.x - x, World.aimY(q) - y - 0.7, q.z - z) < q.r + 2.2) { s.hit = 0.22; World.hurt(q, 90 + Save.stat('gun').dmg * 9); Hud.hitMark(); Fx.sparks(x, y + 0.7, z, 12, false); Sfx.thud(0.7); Player.shake(0.2); break; } }
    if (s.t > 0.62 && (!Input.held('bomb') || s.t > 5)) fling();
  }
  function fling() {
    const P = Player, e = sl.e, y = ay(e), x = P.aimPx - e.x, h = P.aimPy - y, z = P.aimPz - e.z, l = Math.hypot(x, h, z) || 1, v = 88, d = Math.min(l, 260), dr = 9 * (d / v) * 0.5 * (d / v); sl = null; S.cdB = 3; thr.push({ e, vx: x / l * v, vy: h / l * v + dr / (d / v), vz: z / l * v, t: 0, w: 5 + Math.random() * 3 }); if (Online.on) Online.shot(11, e.x, y, e.z, x / l * v, h / l * v + dr / (d / v), z / l * v, v); Sfx.whoosh(1.2); Sfx.thread(false, 0.6); P.shake(0.25); Pads.rumble(0.7, 0.4, 160); Ffb.gun(0.7); me.pulse = 1; S.sh = 0.4;
  }
  function flying(dt) {
    for (let i = thr.length - 1; i >= 0; i--) {
      const s = thr[i], e = s.e; if (!e.alive) { thr.splice(i, 1); continue; } s.t += dt; e.lift = 0.15; s.vy -= 9 * dt; const x = e.x + s.vx * dt, y = e.y + s.vy * dt, z = e.z + s.vz * dt; let hit = false, b = null, hx = x, hy = y, hz = z; e.yaw += s.w * dt; if (City.segmentHit(e.x, e.y + 0.7, e.z, x, y + 0.7, z)) { hit = true; b = City.hit.b; hx = City.hit.x; hy = City.hit.y; hz = City.hit.z; } for (const q of World.ents) if (q !== e && q.alive && !q.pal && Math.hypot(q.x - x, World.aimY(q) - y - 0.7, q.z - z) < q.r + 2.4) { hit = true; World.hurt(q, 260 + Save.stat('gun').dmg * 20); Hud.hitMark(); break; }
      const land = City.isLand(x, z, y), g = land ? City.floorAt(x, z, e.y) : WATER_Y; if (!hit && y < g + 0.1) { hit = true; hy = g + 0.3; } if (!hit && s.t < 6) { e.x = x; e.y = y; e.z = z; if (Math.random() < 0.7) Fx.trail(x, y + 0.6, z, 0.5, 0.5, 0.7, 0.16); continue; }
      thr.splice(i, 1); e.lift = 0; if (!land && hy < WATER_Y + 1) Fx.splash(hx, hz, 2.4); else { Fx.explosion(hx, hy + 0.6, hz, 1.5); Fx.debris(hx, hy + 1, hz, 10, 16, [0.3, 0.32, 0.35], 0.5); } const pd = Math.hypot(hx - pos.x, hy - pos.y, hz - pos.z); Sfx.explosion(0.9, pd); if (pd < 90) Player.shake(clamp(30 / (pd + 20), 0, 0.7)); World.shock(hx, hy + 0.5, hz, 10, 240 + Save.stat('gun').dmg * 12, true); if (b) World.hurtBuilding(b, 260);
      if (e.isCar) { e.hang = null; Traffic.loosen(e, 0, 0, 0); e.vx = -s.vx * 0.12; e.vy = 5; e.vz = -s.vz * 0.12; Traffic.harm(e, 400); } else if (e.alive) { e.fv = 0; e.lx = -s.vx * 0.1; e.lz = -s.vz * 0.1; World.hurt(e, 600 + Save.stat('gun').dmg * 20); }
    }
  }
  /* Öteki oyuncuların fırlattığı ağ (10) ve sapan yükü (11): yalnızca görüntü, etkisini gönderenin oyunu hesaplar */
  const far = [];
  function guest(k, x, y, z, dx, dy, dz, c, e) { if (far.length > 11) far.shift(); far.push({ k, x, y, z, dx, dy, dz, c, e: e || null, t: 0, st: 0 }); const d = Math.hypot(x - Player.x, y - Player.y, z - Player.z); if (d < 220) { if (k === 10) Sfx.weave(); else Sfx.whoosh(0.8); } }
  function guests(dt) {
    const k0 = lerp(9, 5.5, Sky.st.night); for (let i = far.length - 1; i >= 0; i--) {
      const n = far[i], net = n.k === 10; n.t += dt; if (n.t > 6 || (net && !n.st && n.t > 2.4)) { far.splice(i, 1); continue; }
      if (n.st) { n.st -= dt; if (n.st <= 0) { far.splice(i, 1); continue; } } else {
        if (net && n.e && n.e.alive) { const x = n.e.x - n.x, y = World.aimY(n.e) - n.y, z = n.e.z - n.z, l = Math.hypot(x, y, z) || 1, q = Math.min(1, dt * 5); if (l < 5) { Fx.glow(n.x, n.y, n.z, 9, 0.2, n.c.r * 5, n.c.g * 5, n.c.b * 5); Sfx.weave(1); far.splice(i, 1); continue; } n.dx += (x / l - n.dx) * q; n.dy += (y / l - n.dy) * q; n.dz += (z / l - n.dz) * q; } if (!net) n.dy -= 9 * dt;
        const v = net ? 130 * dt : dt, X = n.x + n.dx * v, Y = n.y + n.dy * v, Z = n.z + n.dz * v, w = City.segmentHit(n.x, n.y, n.z, X, Y, Z), h = City.hit, land = City.isLand(X, Z, Y), g = land ? City.groundY(X, Z) : WATER_Y;
        if (!net && (w || Y < g + 0.6)) { const x = w ? h.x : X, y = w ? h.y : g + 0.6, z = w ? h.z : Z, d = Math.hypot(x - Player.x, y - Player.y, z - Player.z); if (!w && !land) Fx.splash(x, z, 2.4); else { Fx.explosion(x, y, z, 1.5); Fx.debris(x, y + 0.6, z, 8, 14, [0.3, 0.32, 0.35], 0.5); } Sfx.explosion(0.9, d); if (d < 90) Player.shake(clamp(30 / (d + 20), 0, 0.7)); far.splice(i, 1); continue; }
        n.x = X; n.y = Y; n.z = Z; if (net && w) { n.x = h.x + h.nx * 0.1; n.y = h.y + h.ny * 0.1; n.z = h.z + h.nz * 0.1; n.dx = -h.nx; n.dy = -h.ny; n.dz = -h.nz; n.st = 3; } else if (net && Y < g + 0.2) { n.y = g + 0.15; n.dx = n.dz = 0; n.dy = -1; n.st = 3; }
      }
      if (net) web(n.x, n.y, n.z, n.dx, n.dy, n.dz, n.st ? 4.2 : Math.min(4.2, 0.4 + n.t * 14), n.st ? 0 : n.t * 3, 0.045, n.c, k0 * (n.st ? Math.min(1, n.st) : 1)); else bale(n.x, n.y, n.z, n.t * 7, n.c, k0);
    }
  }
  /* İpe sarılmış yük: ışık telinden yumak */
  function bale(x, y, z, a, c, k) { for (let j = 0; j < 5; j++) { const q = j * 0.63 + a * 0.4, co = Math.cos(q), si = Math.sin(q); let X = 0, Y = 0, Z = 0; for (let i = 0; i <= 8; i++) { const b = i / 8 * TAU + a * (j & 1 ? 1 : -1), u = Math.cos(b) * 1.5, px = x + u * co, py = y + Math.sin(b) * 1.1, pz = z + u * si; if (i) line(X, Y, Z, px, py, pz, 0.06, c, k); X = px; Y = py; Z = pz; } } }
  /* Ağ: çift sekizgen çerçeve, baklava örgü, ortasında sekiz köşeli kilim yıldızı. [x0, y0, x1, y1] birim çizgiler */
  const KNIT = (() => {
    const L = [], o = (i, r, f) => { const q = (i + f) * TAU / 8; return [Math.cos(q) * r, Math.sin(q) * r]; }, s = Math.SQRT1_2; for (let i = 0; i < 8; i++) { L.push([...o(i, 1, 0.5), ...o(i + 1, 1, 0.5)], [...o(i, 0.88, 0.5), ...o(i + 1, 0.88, 0.5)], [...o(i, 0.37, 0), ...o(i + 2, 0.37, 0)]); }
    for (const d of [-0.6, -0.28, 0.28, 0.6]) { const h = 0.88 * (Math.abs(d) < 0.337 ? 0.924 : 1.307 - Math.abs(d) / 0.88); L.push([s * (d - h), s * (d + h), s * (d + h), s * (d - h)], [s * (-d - h), s * (d - h), s * (-d + h), s * (d + h)]); } return L;
  })();
  function web(x, y, z, dx, dy, dz, R, a, w, c, k) {
    let ux = -dz, uz = dx; const l = Math.hypot(ux, uz); if (l < 0.05) { ux = 1; uz = 0; } else { ux /= l; uz /= l; } const co = Math.cos(a) * R, si = Math.sin(a) * R, vx = -dy * uz, vy = dx * uz - dz * ux, vz = dy * ux, ax = ux * co + vx * si, ay = vy * si, az = uz * co + vz * si, bx = vx * co - ux * si, by = vy * co, bz = vz * co - uz * si;
    for (const q of KNIT) line(x + ax * q[0] + bx * q[1], y + ay * q[0] + by * q[1], z + az * q[0] + bz * q[1], x + ax * q[2] + bx * q[3], y + ay * q[2] + by * q[3], z + az * q[2] + bz * q[3], w, c, k);
  }
  function drawArms(dt) {
    const c = me.L.uKo5.value, k = lerp(9, 5.5, Sky.st.night); mek.visible = shs.length > 0; if (shs.length) { const s = shs[0]; mek.position.set(s.x, s.y, s.z); mek.material.color.setRGB(c.r * 5, c.g * 5, c.b * 5); mek.rotation.y += dt * 26; }
    for (const s of shs) { let p = null; for (const e of s.hit) { const q = [e.x, World.aimY(e), e.z]; if (p) line(p[0], p[1], p[2], q[0], q[1], q[2], 0.07, c, k); p = q; } if (p) line(p[0], p[1], p[2], s.x, s.y, s.z, 0.05, c, k * 0.8); }
    for (const q of knots) { const f = q.t / 0.55, L = q.L; let mx = 0, my = 0, mz = 0; for (const p of L) { mx += p[0] / L.length; my += p[1] / L.length; mz += p[2] / L.length; } for (let i = 0; i < L.length; i++) { const p = L[i], r = L[(i + 1) % L.length], u = f * f, P = (a) => [lerp(a[0], mx, u), lerp(a[1], my, u), lerp(a[2], mz, u)], A = P(p), D2 = P(r); line(A[0], A[1], A[2], D2[0], D2[1], D2[2], 0.09 * (1 - f) + 0.02, c, k * 1.5 * (1 - f)); } }
    for (const n of nets) { const R = n.st ? 4.2 : Math.min(4.2, 0.4 + n.t * 14), e = n.st ? Math.min(1, n.st) : 1; web(n.x, n.y, n.z, n.dx, n.dy, n.dz, R, n.st ? 0 : n.t * 3, 0.045, c, k * e); }
    if (sl) { const e = sl.e, y = ay(e); for (let i = 0; i < 2; i++) { me.hand(i, _h); const w = i ? 0.5 : -0.5; line(_h.x, _h.y, _h.z, e.x - Math.sin(sl.a) * w, y, e.z + Math.cos(sl.a) * w, 0.04, c, k); } }
  }

  /* ---------------- duruş ---------------- */
  /* Çizilecek durum: takla, konma ve asılı kalma ayrı duruşlardır */
  function look() { if (S.fa) { const l = Math.abs(S.fa) - Math.abs(S.fp); if (S.m === YER || (S.ax === 0 && l > 0.9)) return TOP; } if (S.m === YER) return S.ro > 0 ? TOP : S.ld > 0 || S.sq > 0 ? KON : YER; if (S.m === DUVAR && S.hang > 0.05) return ASILI; return S.m; }
  function pose(time, dt) {
    if (!me) return; const s = st, m = look(), rel = S.m === YER; s.m = m; s.x = pos.x; s.y = pos.y; s.z = pos.z; s.vx = vel.x - (rel ? S.bx || 0 : 0); s.vy = vel.y; s.vz = vel.z - (rel ? S.bz || 0 : 0); s.q = whole(); s.ph = S.ph; s.sd = S.sd; s.dy = rel ? S.dy : 0; s.pr = S.pr; s.ld = S.ld > 0; s.dv = S.dv; s.sh = S.sh > 0.05 ? 1 : 0; s.ax = Player.ax; s.ay = Player.ay; s.az = Player.az; s.in = ins; s.far = 0; s.ip = S.ip;
    if (S.m === SAL) { s.tx = an.x; s.ty = an.y; s.tz = an.z; } else if (S.m === CEK) { s.tx = zp.x; s.ty = zp.y; s.tz = zp.z; } else if (m === ASILI) { if (S.hang < 0.12 || !S.hy) { S.hx = pos.x - wn.x * 0.8; S.hy = pos.y + 4.4; S.hz = pos.z - wn.z * 0.8; } s.tx = S.hx; s.ty = S.hy; s.tz = S.hz; }
    s.wh = !!sl; if (sl) { s.wx = sl.e.x; s.wy = ay(sl.e); s.wz = sl.e.z; } me.draw(s, dt); extras(dt); drawArms(dt);
  }
  /* Halkalar ve suyun üstündeki ışık ağı */
  function extras(dt) {
    const c = me.L.uKo5.value; S.mk = damp(S.mk || 0, (S.m === HAVA || S.m === SAL || S.m === ASILI || (S.m === DUVAR && S.hang > 0.1)) && Game.state === 'play' && S.en > 0.05 && mark(S.mp || (S.mp = V()), S.mn || (S.mn = V())) ? 1 : 0, 9, dt);
    if (S.mk > 0.05) { const p = S.mp, m = S.mn, R = clamp(Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z) * 0.036, 0.4, 5), a0 = Gfx.time * 1.4; let ux = -m.z, uz = m.x; const l = Math.hypot(ux, uz); if (l < 0.2) { ux = 1; uz = 0; } else { ux /= l; uz /= l; } const vx = -m.y * uz, vy = m.x * uz - m.z * ux, vz = m.y * ux, at = (a, r) => [p.x + m.x * 0.06 + (ux * Math.cos(a) + vx * Math.sin(a)) * r, p.y + m.y * 0.06 + vy * Math.sin(a) * r, p.z + m.z * 0.06 + (uz * Math.cos(a) + vz * Math.sin(a)) * r]; for (let i = 0; i < 18; i++) { if (i % 6 === 5) continue; const A = at(a0 + i / 18 * TAU, R), D2 = at(a0 + (i + 1) / 18 * TAU, R); line(A[0], A[1], A[2], D2[0], D2[1], D2[2], R * 0.095, c, 4.2 * S.mk); } } for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / 0.45; if (k >= 1) { rings.splice(i, 1); continue; } const R = r.R * (1 - (1 - k) * (1 - k)), n = 26, e = (1 - k) * (1 - k) * 8; let ux = 1, uy = 0, uz = 0, vx = 0, vy = 0, vz = 1; if (r.d) { ux = -r.d.z; uz = r.d.x; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; vx = -r.d.y * uz; vy = r.d.x * uz - r.d.z * ux; vz = r.d.y * ux; vy = -vy; } for (let j = 0; j < n; j++) { const a = j / n * TAU, b = (j + 1) / n * TAU, ca = Math.cos(a) * R, sa = Math.sin(a) * R, cb = Math.cos(b) * R, sb = Math.sin(b) * R; line(r.x + ux * ca + vx * sa, r.y + uy * ca + vy * sa, r.z + uz * ca + vz * sa, r.x + ux * cb + vx * sb, r.y + uy * cb + vy * sb, r.z + uz * cb + vz * sb, 0.12, c, e); } }
    /* iplik oyunu */
    if (S.ip && me.an.key === 'ip' && me.an.k > 0.7) { const a = me.hand(0, _h), b = me.hand(1, _w), t = Gfx.time * 0.5, n = 6, ph = Math.floor(t) % 3, u = smoothstep(0, 0.6, t % 1), pt = (h, i, s) => { const q = (i / (n - 1) - 0.5) * 0.17, z = Math.sin(i * 2.1 + s) * 0.012; return [h.x + (s ? -0.05 : 0.05) * 0, h.y + q + 0.03, h.z + z]; }; for (let i = 0; i < n; i++) { const j = ph === 0 ? n - 1 - i : ph === 1 ? (i + 2) % n : i ^ 1, j0 = ph === 1 ? n - 1 - i : ph === 2 ? (i + 2) % n : i ^ 1, A = pt(a, i, 0), B1 = pt(b, j, 1), B0 = pt(b, j0, 1); line(A[0], A[1], A[2], lerp(B0[0], B1[0], u), lerp(B0[1], B1[1], u), lerp(B0[2], B1[2], u), 0.006, c, 7); } }
    if (S.m === YER && S.wet && Player.alive) { S.net = Math.min(1, (S.net || 0) + dt * 5); const y = pos.y - BH + 0.02, R = 0.95 * S.net, k = 3.4; for (let j = 0; j < 8; j++) { const a = j / 8 * TAU + 0.2, b = (j + 1) / 8 * TAU + 0.2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); line(pos.x, y, pos.z, pos.x + ca * R, y, pos.z + sa * R, 0.02, c, k); for (const f of [0.45, 0.75, 1]) line(pos.x + ca * R * f, y, pos.z + sa * R * f, pos.x + cb * R * f, y, pos.z + sb * R * f, 0.02, c, k); } } else S.net = 0;
  }

  /* ---------------- kamera ---------------- */
  function cam(dt) {
    const P = Player, r = Forms.rig, sp = vel.length(), near = P.cam === 2, k = smoothstep(8, 44, sp); if (Math.abs(S.cx - pos.x) + Math.abs(S.cy - pos.y) + Math.abs(S.cz - pos.z) > 40) { S.cx = pos.x; S.cy = pos.y; S.cz = pos.z; } const a = 1 - Math.exp(-dt * 11), b = 1 - Math.exp(-dt * (S.m === YER ? 10 : 9)); S.cx += (pos.x - S.cx) * a; S.cy += (pos.y - S.cy) * b; S.cz += (pos.z - S.cz) * a; S.cd = damp(S.cd || 5, lerp(near ? 3.1 : 4.4, near ? 4.0 : 6.0, k), 3, dt); { const u = Gfx.shared.uSee.value; u.set(pos.x, pos.y + 0.3, pos.z, 1); }
    /* Kamera dikeyde geriden gelir ama kahraman kareden çıkmaz: düşerken en çok bir karış, yükselirken bir boy */
    S.ch = damp(S.ch || 1.2, (near ? 0.95 : 1.2) + (S.m === YER || S.m === DUVAR ? 0 : (near ? 0.35 : 0.7) - (near ? 0.7 : 1.15) * smoothstep(10, 34, -vel.y)), 4, dt); const lg = S.cy - pos.y, lm = lg > 0 ? (near ? 0.5 : 0.8) : near ? 0.9 : 1.5; r.place(dt, S.cx, pos.y + lm * Math.tanh(lg / lm) + S.ch, S.cz, S.cd * lerp(1, 1.35, smoothstep(1, 0.55, Gfx.camera.aspect)), 0, 60); r.fov(dt, 60 + 15 * k + (S.dash > 0 ? 4 : 0)); if (S.m === SAL) { S.rl = damp(S.rl || 0, clamp((an.x - pos.x) * Math.cos(r.yaw) - (an.z - pos.z) * Math.sin(r.yaw), -14, 14) * -0.0035, 4, dt); } else S.rl = damp(S.rl || 0, 0, 5, dt); if (Math.abs(S.rl) > 1e-4) Gfx.camera.rotateZ(S.rl);
  }
  function eye(dt) { const c = Gfx.camera, r = Forms.rig, cp = Math.cos(r.pitch), h = me.rig.b[B.head]; _v.set(0, 0.1, -0.05).applyQuaternion(h.quaternion).add(h.position).applyMatrix4(me.rig.g.matrixWorld); _v.x -= st.x; _v.y -= st.y; _v.z -= st.z; const e = S.ey || (S.ey = V(0, 0.7, 0)); if (_v.lengthSq() < 4) e.lerp(_v, 1 - Math.exp(-dt * 18)); c.position.copy(pos).add(e); c.up.set(0, 1, 0); Gfx.shared.uSee.value.w = 0; _w.set(-Math.sin(r.yaw) * cp, -Math.sin(r.pitch), -Math.cos(r.yaw) * cp); c.lookAt(_w.multiplyScalar(40).add(c.position)); r.fov(dt, 82); }

  /* ---------------- kurulum ---------------- */
  function build(g) { grp = g; me = new Kisi(g, 0); me.wire(); mek = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff })); mek.scale.set(1, 1, 3.4); mek.visible = false; Gfx.scene.add(mek); }
  function enter(s) {
    pos.set(s.x, s.y, s.z); vel.set(s.vx, s.vy, s.vz).clampLength(0, 62); S.yaw = s.yaw; const f = floorY(s.x, s.z, s.y - 0.4); if (pos.y < f + BH) pos.y = f + BH; S.fa = S.fp = 0; S.dv = 0; S.car = null; S.wc = 0; S.hitT = 0; S.dash = 0; S.rl = 0; S.ip = false; S.cx = pos.x; S.cy = pos.y; S.cz = pos.z; S.en = Math.max(S.en, 0.6); if (pos.y - BH - f < 0.4) { S.m = YER; S.ld = S.sq = S.ro = 0; vel.y = 0; } else { air(); S.wait = 0.4; } H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); S.y0 = S.yaw; out(); Player.muzzle = muzzle; Player.hitR2 = 2.2; me.cl.fresh = true; me.lx = 1e9; pose(0, 0.016);
  }
  /* Düğme resmi için: ayakta, sakin */
  function still() { S.m = YER; S.wet = false; S.net = 0; S.ip = false; S.sh = 0; S.pr = false; S.fa = S.fp = S.ld = S.sq = S.ro = 0; vel.set(0, 0, 0); H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); me.an.key = null; me.cl.fresh = true; for (let i = 0; i < 30; i++) pose(0, 0.033); }
  /* Hangarda: iki elinin arasında ışıktan iplik oyunu oynar */
  function show(dt, h) { S.sh2 = (S.sh2 || 0) + dt; S.ip = S.sh2 % 13 > 3.2 && S.sh2 % 13 < 10.4; S.m = YER; S.yaw = h.yaw; S.y0 = S.yaw; S.lean = 0; vel.set(0, 0, 0); S.fa = S.ld = S.sq = S.ro = 0; S.pr = false; S.bx = S.bz = 0; S.dy = 0; S.wet = false; H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); }
  /* Öteki oyuncunun kahramanı: aynı beden, gelen birkaç sayıyla. r.a r.b r.s: durumun üç ikilisi */
  function twin() {
    const root = new THREE.Group(), k = new Kisi(root, 0), s = { q: Q() }; return { root, mat: k.mat, muzzle: (sd, m) => k.hand(1, m), draw(r, dt) {
      const f = r.f; s.m = (r.a ? 1 : 0) + (r.b ? 2 : 0) + (r.s ? 4 : 0); s.x = r.x; s.y = r.y; s.z = r.z; s.vx = r.vx; s.vy = r.vy; s.vz = r.vz; s.q.copy(r.q); s.ph = f[0] < 0 ? f[0] + TAU : f[0]; s.sd = f[1] < 0 ? -1 : 1; s.tx = r.x + f[2]; s.ty = r.y + f[3]; s.tz = r.z + f[4]; s.dv = f[5]; s.sh = f[6] > 0.5 ? 1 : 0; s.ld = f[7] > 0.5; s.pr = s.ld; s.ax = r.ax; s.ay = r.ay; s.az = r.az; s.far = r.far; s.wh = f[6] < -0.5; if (s.wh) { const o = Math.floor((k.wa || 0) / TAU); k.wa = (k.wa || 0) + 9.5 * dt; if (Math.floor(k.wa / TAU) !== o && r.far < 160) Sfx.whoosh(0.5); s.wx = s.x + Math.cos(k.wa) * 7.4; s.wy = s.y + 1.5 + Math.sin(k.wa) * 0.5; s.wz = s.z + Math.sin(k.wa) * 7.4; } k.draw(s, dt);
      if (s.wh && r.far < 900) { const c = k.L.uKo5.value, e = lerp(9, 5.5, Sky.st.night); bale(s.wx, s.wy, s.wz, k.wa, c, e); for (let i = 0; i < 2; i++) { k.hand(i, _h); line(_h.x, _h.y, _h.z, s.wx, s.wy, s.wz, 0.04, c, e); } }
    } };
  }
  /* Ağdan giden duruş */
  function pack(o) { const m = st.m, t = m === SAL || m === CEK || m === ASILI; o.a = !!(m & 1); o.b = !!(m & 2); o.s = !!(m & 4); o.f = [wrap(S.ph), S.sd, t ? clamp(st.tx - pos.x, -159, 159) : 0, t ? clamp(st.ty - pos.y, -159, 159) : 0, t ? clamp(st.tz - pos.z, -159, 159) : 0, S.dv, sl ? -1 : S.sh > 0.05 ? 1 : 0, S.ld > 0 || S.pr ? 1 : 0]; }
  const cdSlot = (k, m) => [k > 0 ? Math.ceil(k) : '✓', 0, 1 - k / m];
  function gauge(k) { const v = Math.round(Player.speed * 3.6); k.dial(v, 'km/sa', clamp(Player.speed / VM, 0, 1), S.m === YER ? 'YER' : S.m === DUVAR ? 'DUVAR' : S.m === SAL ? 'İP' : Math.max(0, Math.round(Player.agl)) + 'm'); }
  const O = {
    build, prep, twin, pack, guest, guests, show, still, hero: true, lookY: 1.25, bust: [[0, 1.4, 0], [0.86, 0.86, 0.6]], mats: () => [me.mat], body: () => me, Kisi, wear(i) { if (me) me.wear(i); }, enter, step, cam, eye, pose, S, pos, vel, an, seek: () => { head(0); return seek(S.sd); }, restY: BH, size: 0.6, camD: 5, cube: 0.075, armor: 0.45, sun: 40, tall: true, spaceFire: false, bomb: true, names: ['İĞNE', 'MEKİK', 'AĞ', 'SAPAN'], slots: [() => cdSlot(S.cdR, 4.5), () => cdSlot(S.cdM, 5), () => cdSlot(S.cdB, 3)], fuelName: 'Işık', boostName: 'Koş / Çekil',
    hint: 'Boşluk zıpla; havada basılı tut: iple sallan, bırak: fırla · Shift koş, havada nişandaki binaya çekil · Duvara koş: tırman · X dalış · Sol tık iğne · R mekik · Sağ tık ağ · B sapan', inside(on) { ins = on; me.L.uKs.value.w = on ? 1 : 0; }, gauge, leave() { ins = false; Gfx.shared.uSee.value.w = 0; Sfx.motor(null); Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Ffb.relax(); Player.hitR2 = 13; Gfx.fx.blur = 0; S.sh = 0; rings.length = 0; me.old.length = 0; me.rope.on = false; if (sl) { sl.e.lift = 0; sl = null; } for (const t of thr) t.e.lift = 0; shs.length = nets.length = thr.length = knots.length = 0; if (mek) mek.visible = false; }
  };
  Forms.add('agoren', O); return O;
})();
