'use strict';
/* İnsan boyunda uçanların ortak yanı: bedeni ve bezi, havada asılı durma, bakış yönüne uçuş, ses duvarını aşan atılış, binanın içinden geçme,
   konma, yürüme, koşma ve kamera. Görünüm, duruş ve silahlar her kahramanın kendi dosyasındadır (ikiyuz.js) */

const Ucus = (() => {
  const I = Insan, H = Hareket, { B } = I, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), Q = () => new THREE.Quaternion(), YUP = V(0, 1, 0), BH = 1.0, YER = 0, UCAR = 1, KON = 2;
  const _v = V(), _w = V(), _u = V(), _q = Q(), rnd = (a, b) => a + Math.random() * (b - a), wrap = (a) => Forms.wrap(a);
  /* İki nokta arasında ışık çizgisi */
  function line(ax, ay, az, bx, by, bz, w, c, k) { const dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.sqrt(dx * dx + dy * dy + dz * dz); if (l > 1e-4) World.laser(ax - dx * 0.03, ay - dy * 0.03, az - dz * 0.03, dx / l, dy / l, dz / l, l * 1.06, w, c.r * k, c.g * k, c.b * k); }
  /* Eksene dik iki yön: _u ve _w */
  function cross(dx, dy, dz) { if (Math.abs(dy) > 0.97) _u.set(1, 0, 0); else _u.set(-dz, 0, dx).normalize(); _w.set(dy * _u.z - dz * _u.y, dz * _u.x - dx * _u.z, dx * _u.y - dy * _u.x); }
  /* Eksene dik ışık halkası */
  function ring(x, y, z, dx, dy, dz, R, w, c, k, n, gap) { cross(dx, dy, dz); const ux = _u.x, uy = _u.y, uz = _u.z, vx = _w.x, vy = _w.y, vz = _w.z; n = n || 26; for (let j = 0; j < n; j++) { if (gap && j % gap === gap - 1) continue; const a = j / n * TAU, b = (j + 1) / n * TAU, ca = Math.cos(a) * R, sa = Math.sin(a) * R, cb = Math.cos(b) * R, sb = Math.sin(b) * R; line(x + ux * ca + vx * sa, y + uy * ca + vy * sa, z + uz * ca + vz * sa, x + ux * cb + vx * sb, y + uy * cb + vy * sb, z + uz * cb + vz * sb, w, c, k); } }
  /* Kameranın önünde, biraz yanda duran yön: içerden bakarken elin gideceği yer */
  function front(k, i, up, z) { const e = Gfx.camera.matrixWorld.elements, r = i ? 0.2 : -0.2; k.dx = e[0] * r + e[4] * up + e[8] * z; k.dy = e[1] * r + e[5] * up + e[9] * z; k.dz = e[2] * r + e[6] * up + e[10] * z; }

  /* ---------------- beden: iskelet, kaplama, bez, iz ---------------- */
  class Beden {
    /* o: { key, L, code, lib, plain, shape(), ex, cloth, caps } */
    constructor(root, o) {
      const m = Object.assign({ local: true }, o); this.o = o; this.root = root; this.mat = I.material(m); this.L = this.mat.userData.L; this.mat2 = I.material(Object.assign({}, m, { two: true, L: this.L })); this.rig = new I.Rig(o.shape(), this.mat, o.ex); this.cl = new I.Cloth(this.rig, this.mat2, o.cloth); this.an = new H.Anim(this.rig); root.add(this.rig.g);
      /* bez dünyada durur; grubun içinde yalnızca görünürlüğünü paylaşır */
      const c = this.cl.mesh; c.userData.loose = true; c.updateMatrixWorld = c.updateWorldMatrix = function () { this.matrixWorld.makeTranslation(this.position.x, this.position.y, this.position.z); }; root.add(c);
      this.t = Math.random() * 40; this.lx = 1e9; this.iw = [0, 0]; this.iz = [[], []]; this.izT = 0;
    }
    hand(i, out) { return out.copy(this.rig.hp[i]).applyMatrix4(this.rig.g.matrixWorld); }
    /* Bir kemiğe bağlı nokta (bağlanma duruşundaki yeriyle) → dünyadaki yeri */
    at(bone, p, out) { return this.rig.at0(bone, p, out).applyMatrix4(this.rig.g.matrixWorld); }
    /* s: { x y z beden merkezi, vx vy vz, far, in, yer: yere basıyor } */
    bez(s, dt) {
      const cl = this.cl, sp = Math.hypot(s.vx, s.vy, s.vz), t = this.t; if (Math.abs(s.x - this.lx) + Math.abs(s.y - this.ly) + Math.abs(s.z - this.lz) > 24 + sp * dt * 3) { cl.fresh = true; this.iz[0].length = this.iz[1].length = 0; } this.lx = s.x; this.ly = s.y; this.lz = s.z;
      cl.mesh.visible = s.far < 170 && !s.in && (this.ok || (this.ok = Gfx.ready(this.mat))); if (!cl.mesh.visible || !(dt > 0)) return; const wd = 1.4 + 0.8 * Math.sin(t * 0.7); let h = dt; do { const e = Math.min(h, 0.034); cl.step(e, this.rig.g, wd, 0.2 * Math.sin(t * 1.3), wd * 0.5, this.o.caps, s.yer ? s.y - BH : undefined); h -= e; } while (h > 0.004 && dt < 0.12);
    }
    /* Hızlanınca ellerin ardında kalan iki ışık şeridi. k: güç 0..1 */
    serit(dt, k, c, far, pr) {
      this.izT += dt; const T = this.izT; for (let i = 0; i < 2; i++) { const L = this.iz[i]; if (k > 0.02 && far < 700) { this.hand(i, _v); const b = L[L.length - 1]; if (!b || Math.hypot(_v.x - b[0], _v.y - b[1], _v.z - b[2]) > 1.6) L.push([_v.x, _v.y, _v.z, T, k]); } while (L.length && (T - L[0][3] > 0.55 || L.length > 34)) L.shift(); if (L.length < 1 || far > 700) continue;
        const cp = Gfx.camera.position; let p = null; for (let j = 0; j <= L.length; j++) { const e = j < L.length ? L[j] : k > 0.02 ? [this.hand(i, _v).x, _v.y, _v.z, T, k] : null; if (!e) break; if (p) { const q = clamp(1 - (T - e[3]) / 0.55, 0, 1) * e[4], u = smoothstep(2.5, 11, Math.hypot(e[0] - cp.x, e[1] - cp.y, e[2] - cp.z)); if (q * u > 0.02) line(p[0], p[1], p[2], e[0], e[1], e[2], 0.02 + 0.07 * q, c, pr * q * q * u); } p = e; } }
    }
  }

  /* ---------------- uçuş ---------------- */
  /* o: { VN: süzülme, VB: atılış, VK: koşu, bore: bina deler, arms(dt), turn(dt), me(), glow(): ışık rengi } */
  function make(o) {
    const G = 21, RUN = 9.4, SPR = o.VK || 19, VN = o.VN || 36, VB = o.VB || 122, pos = V(), vel = V(), q = Q(), qt = Q(), ws = V(), dir = V(), wn = V(), rings = [];
    const S = { m: UCAR, en: 1, ph: 0, yaw: 0, y0: 0, pn: 0, bk: 0, lean: 0, bo: false, mach: false, ld: 0, sq: 0, dy: 0, wet: false, car: null, idle: 9, inn: null, inT: 0, bT: 0, hT: 0, at: 0, sh: 0, spr: false, cx: 0, cy: 0, cz: 0, agl: 0, ins: false, tw: 0, wk: 0, up: 0 };
    const floorY = (x, z, y) => { const l = City.isLand(x, z, y); S.wet = !l; return l ? City.floorAt(x, z, y) : Sea.height(x, z) + 0.03; };
    function wish() { const a = Input.stick(), y = Forms.rig.yaw, fx = -Math.sin(y), fz = -Math.cos(y); ws.set(fx * a.y - fz * a.x, 0, fz * a.y + fx * a.x); const l = ws.length(); if (l > 0.08) { ws.multiplyScalar(1 / l); return Math.min(1, l); } ws.set(0, 0, 0); return 0; }
    const halo = (R, d, w, dur, k) => rings.push({ x: pos.x, y: pos.y, z: pos.z, dx: d ? d.x : 0, dy: d ? d.y : 1, dz: d ? d.z : 0, t: 0, R, w: w || 0.12, dur: dur || 0.45, k: k || 8 });
    function puffs(n, sp, y, s0, s1, a) { for (let i = 0; i < n; i++) { const g = i / n * TAU, c = Math.cos(g), s = Math.sin(g); Gfx.smoke.emit(pos.x + c * 0.8, y, pos.z + s * 0.8, c * sp * rnd(0.7, 1.2), rnd(0.3, 1.6), s * sp * rnd(0.7, 1.2), rnd(0.6, 1), s0, s1, 0.62, 0.59, 0.54, a, 2.4, 0.4); } }

    /* ---- çarpışma: bedenin iki küresi. skip: içinden geçilen bina. Döner: yatay temas var mı ---- */
    function solid(skip) {
      const D = City.cols.dead; if (skip) for (const c of skip.cols) D[c] = 1; let w = false; S.vn = 0; S.wb = null; S.roof = false; for (const [h, r] of [[-0.3, 0.5], [0.42, 0.5]]) { const c = Forms.pushOut(pos.x, pos.y + h, pos.z, r); if (!c) continue; pos.x += c.nx * c.d; pos.z += c.nz * c.d; if (Math.abs(c.ny) < 0.5) { w = true; const l = Math.hypot(c.nx, c.nz) || 1; wn.set(c.nx / l, 0, c.nz / l); S.wb = c.b; } else { pos.y += c.ny * c.d; if (c.ny > 0) S.roof = true; } const vn = vel.x * c.nx + vel.y * c.ny + vel.z * c.nz; if (vn < 0) { S.vn = Math.min(S.vn, vn); vel.x -= c.nx * vn; vel.y -= c.ny * vn; vel.z -= c.nz * vn; } }
      if (skip && skip.alive) for (const c of skip.cols) D[c] = 0; return w;
    }
    const tintOf = (b) => (b && b.tint) || [0.42, 0.4, 0.37];
    function burstWall(b, k) { Wreck.hole(b, pos.x, pos.y, pos.z, 2.2 + 1.6 * k); Fx.debris(pos.x, pos.y, pos.z, Math.round(8 + 10 * k), 16 + 14 * k, tintOf(b), 0.55); for (let i = 0; i < 7; i++) Gfx.smoke.emit(pos.x, pos.y + rnd(-1, 1), pos.z, vel.x * 0.12 + rnd(-6, 6), rnd(-2, 4), vel.z * 0.12 + rnd(-6, 6), rnd(0.9, 1.7), 1.2, rnd(5, 9), 0.55, 0.52, 0.48, 0.5, 1.6, 0.3); }
    /* Atılırken önüne çıkan binayı deler, öteki yüzünden çıkar */
    function bore(b, vx, vy, vz) { S.inn = b; S.inT = 0; vel.set(vx, vy, vz).multiplyScalar(0.86); burstWall(b, 1); World.hurtBuilding(b, 420 + Save.stat('gun').dmg * 14); Sfx.explosion(0.9, 8); Player.shake(0.45); Pads.rumble(1, 0.8, 220); Ffb.hit(0.5, 0); if (o.onBore) o.onBore(b); }
    function inside() { const C = City.cols, b = S.inn; let on = false; for (const c of b.cols) if (pos.x > C.x0[c] - 0.4 && pos.x < C.x1[c] + 0.4 && pos.z > C.z0[c] - 0.4 && pos.z < C.z1[c] + 0.4 && pos.y > C.y0[c] - 0.4 && pos.y < C.y1[c] + 0.4) { on = true; break; } if (on && b.alive && S.inT < 3) return; S.inn = null; if (b.alive) { burstWall(b, 0.7); Sfx.explosion(0.7, 12); Player.shake(0.3); } }
    function boom() { S.mach = true; _v.copy(vel).normalize(); halo(9, _v, 0.22, 0.5, 9); halo(5, _v, 0.16, 0.4, 7); cross(_v.x, _v.y, _v.z); const ux = _u.x, uy = _u.y, uz = _u.z, vx = _w.x, vy = _w.y, vz = _w.z; for (let i = 0; i < 22; i++) { const a = i / 22 * TAU, c = Math.cos(a), s = Math.sin(a); Gfx.smoke.emit(pos.x + (ux * c + vx * s) * 1.2, pos.y + (uy * c + vy * s) * 1.2, pos.z + (uz * c + vz * s) * 1.2, (ux * c + vx * s) * 26 + vel.x * 0.3, (uy * c + vy * s) * 26 + vel.y * 0.3, (uz * c + vz * s) * 26 + vel.z * 0.3, 0.55, 0.8, 3.4, 0.95, 0.96, 1, 0.3, 2.6, 0); } Sfx.sonic(); Player.shake(0.35); Pads.rumble(0.8, 1, 200); if (S.agl < 14) World.shock(pos.x, pos.y - 1, pos.z, 13, 16, false, true); }

    /* ---- havada ---- */
    function fly(dt) {
      const r = Forms.rig, a = Input.stick(), cp = Math.cos(r.pitch), sy = Math.sin(r.yaw), cy = Math.cos(r.yaw), lk = -Math.sin(r.pitch), up = Input.held('hand'), dn = Input.held('brake'), wasB = S.bo, bo = Input.held('boost') && S.en > (wasB ? 0 : 0.05) && !o.slow; Input.take('hand'); Input.take('boost'); S.at += dt;
      dir.set(-sy * cp * a.y + cy * a.x, lk * a.y + (up ? 0.85 : 0) - (dn ? 0.85 : 0), -cy * cp * a.y - sy * a.x); let l = dir.length(); if (bo && l < 0.15) { dir.set(-sy * cp, lk, -cy * cp); l = 1; } if (l > 0.05) dir.multiplyScalar(1 / l); l = Math.min(1, l); if (S.inn && l < 0.3) { dir.copy(vel).normalize(); l = 1; }
      const sp = vel.length(), top = (bo ? VB : S.inn ? 70 : VN) * (o.slow || 1), ts = l > 0.08 ? top * (bo ? 1 : l) : 0, k = ts > sp ? (bo ? 1.75 : 3.6) : ts ? 2 : 2.8; if (bo && !wasB) { vel.addScaledVector(dir, 20); halo(2.6, dir); Sfx.whoosh(1.2); Pads.rumble(0.4, 0.8, 120); } S.bo = bo; vel.lerp(_v.copy(dir).multiplyScalar(ts), 1 - Math.exp(-k * dt));
      if (bo) { S.en = Math.max(0, S.en - 0.045 * dt); r.yaw = wrap(r.yaw - a.x * 1.05 * dt); } else if (Input.dev === 'touch' && Math.abs(a.x) > 0.15) r.yaw = wrap(r.yaw - a.x * 0.75 * dt);
      const vx = vel.x, vy = vel.y, vz = vel.z; pos.addScaledVector(vel, dt); if (sp > 103 && !S.mach) boom(); else if (sp < 84) S.mach = false;
      if (S.inn) { S.inT += dt; solid(S.inn); vel.set(vx, vy, vz); inside(); }
      else if (solid(null)) { const hit = -S.vn; if (hit > 34 && S.wb && S.wb.alive && o.bore !== false && bo) bore(S.wb, vx, vy, vz); else if (hit > 13) { Sfx.thud(clamp(hit / 50, 0.3, 1)); Player.shake(clamp(hit / 90, 0.1, 0.5)); if (S.wb) { World.hurtBuilding(S.wb, hit * 6); if (hit > 26) Wreck.hole(S.wb, pos.x - wn.x, pos.y, pos.z - wn.z, 2); } puffs(6, 4, pos.y, 0.5, 2.4, 0.3); } }
      /* zemin: X ile konulur, basılmazsa üstünden kayılır */
      if (S.inn) return; const f = floorY(pos.x, pos.z, pos.y - BH + 0.35 + Math.max(0, -vy * dt)), low = f + BH + (S.wet ? 0.35 : 0); S.agl = pos.y - BH - f; if (pos.y > low + 0.02) return; pos.y = low; const v = Math.max(0, -vy); if (S.wet) { vel.y = Math.max(0, vel.y); if (v > 14) { Fx.splash(pos.x, pos.z, clamp(v / 24, 0.4, 2)); Sfx.splash(clamp(v / 40, 0.2, 0.9)); } return; }
      if (dn || v > 24 || (l < 0.1 && S.at > 0.4)) touch(f, v); else vel.y = Math.max(0, vel.y);
    }
    /* Konma: hızlı gelirse tek diz üstünde, darbe çevreyi savurur */
    function touch(f, v) {
      pos.y = f + BH; S.m = YER; S.dy = 0; S.bo = false; S.mach = false; S.spr = false; if (v > 17) { const k = clamp((v - 12) / 70, 0.2, 1); S.ld = 0.62; vel.set(0, 0, 0); Sfx.thud(0.6 + k * 0.4); Player.shake(0.3 + k * 0.8); Pads.rumble(1, 0.7, 260); Ffb.hit(0.5 * k, 0); World.shock(pos.x, f + 0.5, pos.z, 7 + 15 * k, 80 + 520 * k, false, k < 0.35); if (f < 0.4) Fx.scorch(pos.x, 0, pos.z, 3 + 6 * k); Fx.debris(pos.x, f + 0.5, pos.z, Math.round(6 + 20 * k), 10 + 16 * k, [0.2, 0.19, 0.18], 0.5); puffs(26, 11 + 14 * k, f + 0.25, 0.7, 3 + 2 * k, 0.26); halo(8 + 12 * k, null, 0.16, 0.5, 9); rings[rings.length - 1].y = f + 0.12; if (o.onLand) o.onLand(k); }
      else if (v > 5) { S.sq = 0.16; Sfx.foot(1); vel.y = 0; } else { vel.y = 0; Sfx.foot(0.5); }
    }

    /* ---- yerde ---- */
    function cars(dt) {
      let on = null, top = -1e9; const f = pos.y - BH; Traffic.near(pos.x, pos.z, 1.3, (c) => {
        if (c.lift > 0 || c.grow < 0.9) return; const lo = c.st === 'loose' || c.st === 'still', b = lo ? c.y - (c.cg || 0) : c.y, dx = pos.x - c.x, dz = pos.z - c.z, sn = Math.sin(c.yaw), cs = Math.cos(c.yaw), u = dx * cs - dz * sn, v = -(dx * sn + dz * cs), hw = c.t.hw + 0.3, hl = c.t.hl + 0.3; if (Math.abs(u) > hw || Math.abs(v) > hl) return; const tp = b + (c.t.h > 2 || Math.abs(v) < c.t.hl * 0.5 ? c.t.h : c.t.h * 0.66) * (1 - (c.flat || 0) * 0.68);
        if (f > tp - 0.75) { if (tp > top) { top = tp; on = c; } return; } if (f + 1.8 < b) return; const vr = Math.hypot(vel.x - (c.vx || 0), vel.z - (c.vz || 0)), d = Math.hypot(dx, dz) || 1;
        /* güçlü biridir: koşarken çarptığı arabayı savurur, yürürken iter */
        if (vr > 6 && S.hT <= 0) { S.hT = 0.25; Traffic.loosen(c); c.vx = (c.vx || 0) - dx / d * (3 + vr * 0.55); c.vz = (c.vz || 0) - dz / d * (3 + vr * 0.55); c.vy = 1.5 + vr * 0.16; if (c.w) c.w.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); Traffic.harm(c, vr * 3); Sfx.thud(0.6); Player.shake(0.12); Fx.sparks(c.x + dx * 0.5, c.y + 0.6, c.z + dz * 0.5, 6, false); } const a = hw - Math.abs(u), e = hl - Math.abs(v), su = Math.sign(u) || 1, sv = Math.sign(v) || 1; if (a < e) { pos.x += cs * a * su; pos.z -= sn * a * su; } else { pos.x -= sn * e * sv; pos.z -= cs * e * sv; } c.scare = 2;
      }); S.top = top; return on;
    }
    function stand(dt, mg) {
      const bo = Input.held('boost'), wk = clamp((mg - 0.12) / 0.6, 0, 1), v1 = mg < 0.12 || S.ld > 0 ? 0 : (bo ? SPR : lerp(1.3, RUN, wk)) * (S.sq > 0 ? 0.6 : 1), a = v1 ? (bo ? 5 : 8) : 11, on = S.car && S.car.st === 'drive' ? S.car : null, bx = on ? -Math.sin(on.yaw) * on.v : 0, bz = on ? -Math.cos(on.yaw) * on.v : 0; S.bx = bx; S.bz = bz; S.spr = !!(v1 && bo); S.bo = false;
      vel.x = damp(vel.x, ws.x * v1 + bx, a, dt); vel.z = damp(vel.z, ws.z * v1 + bz, a, dt); vel.y = 0; S.ld = Math.max(0, S.ld - dt); S.sq = Math.max(0, S.sq - dt); pos.x += vel.x * dt; pos.z += vel.z * dt; const rx = vel.x - bx, rz = vel.z - bz, hs = Math.hypot(rx, rz); if (on) S.yaw += (on.yw || 0) * dt;
      const c = cars(dt); let f = floorY(pos.x, pos.z, pos.y - BH); if (c && S.top > f) { f = S.top; S.car = c; S.wet = false; } else S.car = null; const y = f + BH, d = y - pos.y; S.agl = 0; if (d < -0.62 || S.wet) { S.m = UCAR; S.at = 0; S.car = null; return; } if (Math.abs(d) > 0.05) S.dy = clamp(S.dy - d, -0.6, 0.6); pos.y = y; S.dy = damp(S.dy, 0, 14, dt);
      const p = S.ph; S.ph = (S.ph + H.freq(hs) * TAU * dt) % TAU; if (hs > 0.8 && (p < Math.PI) !== (S.ph < Math.PI)) Sfx.foot(clamp(hs / 14, 0.15, 1), false); solid(null);
      Input.take('boost'); if (Input.take('hand') && S.ld <= 0.2) { S.m = UCAR; S.at = 0; S.car = null; S.ld = S.sq = 0; vel.y = 13; Sfx.jump(); Sfx.whoosh(0.8); puffs(14, 9, f + 0.15, 0.4, 2, 0.22); halo(3.2, null, 0.1, 0.4, 6); rings[rings.length - 1].y = f + 0.1; }
    }

    /* ---- bedenin dönüşü: asılı dururken dik, hızlanınca yatay, dönerken yana yatık ---- */
    function turnBody(dt) {
      const P = Player, sp = vel.length(), hs = Math.hypot(vel.x, vel.z), sht = S.sh > 0.05; let k = 9;
      if (S.m === YER) {
        const rx = vel.x - (S.bx || 0), rz = vel.z - (S.bz || 0), h = Math.hypot(rx, rz); if (h > 0.6 && !(sht && h < RUN + 1)) S.yaw += clamp(wrap(Math.atan2(-rx, -rz) - S.yaw), -1, 1) * Math.min(1, dt * 13); else if (sht || S.ins) S.yaw += clamp(wrap(Math.atan2(-P.ax, -P.az) - S.yaw), -1, 1) * Math.min(1, dt * 10); const w = dt > 0 ? wrap(S.yaw - S.y0) / dt : 0; S.lean = damp(S.lean, clamp(w * h * 0.0045, -0.34, 0.34), 7, dt); const fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw); H.face(qt, fz * S.lean, 1, -fx * S.lean, fx, 0, fz); S.pn = damp(S.pn, 0, 9, dt); S.bk = damp(S.bk, 0, 8, dt); k = 14;
      } else {
        const free = !sht && hs > 5, ty = free ? Math.atan2(-vel.x, -vel.z) : sht ? Math.atan2(-P.ax, -P.az) : Forms.rig.yaw; S.yaw = wrap(S.yaw + clamp(wrap(ty - S.yaw), -1.3, 1.3) * Math.min(1, dt * (sht ? 13 : 7.5))); const w = dt > 0 ? wrap(S.yaw - S.y0) / dt : 0, fx = -Math.sin(S.yaw), fz = -Math.cos(S.yaw), fs = vel.x * fx + vel.z * fz, ss = -vel.x * fz + vel.z * fx, al = sp > 1 ? clamp((vel.x * P.ax + vel.y * P.ay + vel.z * P.az) / sp, 0, 1) : 0;
        S.pn = damp(S.pn, o.sit ? 0 : smoothstep(14, 48, sp) * (sht ? clamp(al * al * 1.1, 0.12, 1) : 1), 5.5, dt); const a = clamp(0.04 + fs * 0.0085, -0.25, 0.42), b = Math.min(2.95, Math.acos(clamp(vel.y / Math.max(sp, 1), -1, 1))), t = lerp(a, b, S.pn), c = Math.cos(t), s = Math.sin(t); H.face(qt, fx * s, c, fz * s, fx * c, -s, fz * c);
        S.bk = damp(S.bk, clamp(w * (0.25 + 0.55 * S.pn) + (S.bo ? -Input.stick().x * 0.5 : 0), -1.15, 1.15), 4.5, dt); if (S.pn > 0.01) qt.multiply(_q.setFromAxisAngle(YUP, S.bk * S.pn)); S.lean = damp(S.lean, clamp(-ss * 0.011, -0.4, 0.4) + S.bk * 0.25, 5, dt); qt.multiply(_q.setFromAxisAngle(_u.set(0, 0, 1), S.lean * (1 - S.pn))); k = lerp(9, 8, S.pn);
      }
      S.y0 = S.yaw; q.slerp(qt, 1 - Math.exp(-k * dt));
    }
    function out() { const P = Player; P.pos.copy(pos); P.x = pos.x; P.y = pos.y; P.z = pos.z; P.quat.copy(q); P.fx = -Math.sin(S.yaw); P.fy = 0; P.fz = -Math.cos(S.yaw); P.fwd.set(P.fx, 0, P.fz); P.up.set(0, 1, 0); P.right.set(-P.fz, 0, P.fx); P.vx = vel.x; P.vy = vel.y; P.vz = vel.z; P.speed = vel.length(); P.pitchDeg = 0; P.rollDeg = 0; }

    /* ---- alçaktan hızlı geçiş: su yarılır, toz kalkar, arabalar savrulur ---- */
    function low(dt) {
      const sp = vel.length(), h = S.agl; if (S.m !== UCAR || h > 9 || sp < 26 || S.inn) { S.wk = 0; return; } const k = clamp((sp - 20) / 80, 0, 1) * (1 - h / 9), fx = vel.x / sp, fz = vel.z / sp, y = pos.y - BH - h; S.wk += dt * (20 + 40 * k); if (S.wet) Sea.Wake.add('ucan', pos.x - fx * 2, pos.z - fz * 2, 1.4 + 2.2 * k, k);
      while (S.wk > 1) { S.wk--; const s = Math.random() < 0.5 ? -1 : 1; if (S.wet) Gfx.smoke.emit(pos.x - fx * 2 + fz * s * 0.6, y + 0.2, pos.z - fz * 2 - fx * s * 0.6, fz * s * (6 + 14 * k) + vel.x * 0.12, 3 + 9 * k * Math.random(), -fx * s * (6 + 14 * k) + vel.z * 0.12, 0.6 + 0.5 * Math.random(), 0.3, 1.2 + 2.2 * k, 0.88, 0.94, 0.97, 0.3, 0.9, -10); else if (h < 5) Gfx.smoke.emit(pos.x - fx * 3 + rnd(-1, 1), y + 0.3, pos.z - fz * 3 + rnd(-1, 1), fz * s * 7 * k + vel.x * 0.1, rnd(0.5, 3), -fx * s * 7 * k + vel.z * 0.1, rnd(0.7, 1.3), 0.6, 2 + 3 * k, 0.6, 0.57, 0.52, 0.2 * k + 0.05, 1.6, 0.4); }
      S.tw -= dt; if (sp > 74 && h < 6 && S.tw <= 0) { S.tw = 0.09; World.shock(pos.x, pos.y - 0.6, pos.z, 6.5, 14, false, true); }
    }

    /* ---- her kare ---- */
    function step(dt) {
      const P = Player, r = Forms.rig, lk = Input.look(); r.steer(dt, 2.6, 1.8, -1.35, 1.4); if (Math.abs(lk.x) + Math.abs(lk.y) > 0.002) S.idle = 0; else S.idle += dt; const mg = wish(), hs = Math.hypot(vel.x, vel.z); S.hT = Math.max(0, S.hT - dt); S.sh = Math.max(0, S.sh - dt);
      if (S.m === YER && S.idle > (Input.mouse ? 1.6 : 0.55) && hs > 5) { const d = wrap(Math.atan2(-vel.x, -vel.z) - r.yaw); if (Math.abs(d) < 2.4) r.yaw = wrap(r.yaw + clamp(d, -0.9, 0.9) * Math.min(1, (Input.mouse ? 0.7 : 1.5) * dt)); }
      const n = dt > 0.02 ? 2 : 1, e = dt / n; for (let i = 0; i < n; i++) if (S.m === YER) stand(e, mg); else fly(e); pos.y = Math.min(pos.y, 1400); S.en = clamp(S.en + dt * (S.m === YER ? 0.15 : S.bo ? 0 : 0.075), 0, 1); P.fuel = S.en * P.tank; P.boosting = S.bo;
      /* çarptığı düşman: hızlıyken ona, yavaşken ikisine de zarar */
      const he = World.playerHit(pos.x, pos.y, pos.z, 0.9, true); if (he && !(S.rT > 0)) { S.rT = 0.35; const v = vel.length(); World.hurt(he, 40 + v * 9); Hud.hitMark(); Sfx.thud(0.7); P.shake(0.3); Fx.sparks(pos.x, pos.y, pos.z, 12, false); if (v < 40) { vel.multiplyScalar(-0.4); P.damage(3, he.x, he.y, he.z); } else vel.multiplyScalar(0.8); if (!P.alive) return; } S.rT = Math.max(0, (S.rT || 0) - dt);
      turnBody(dt); Forms.aim(pos.x, pos.y + 0.5, pos.z, 1500); P.acquire(dt); out(); o.arms(dt); low(dt); if (Input.take('lights')) S.lit = !(S.lit === undefined ? Sky.st.night > 0.4 : S.lit);
      const sp = vel.length(); Sfx.motor('hero', clamp((sp - 8) / 90, 0, 1), S.bo ? 1 : 0.45); Ffb.force(-Pads.S.steer * 0.25, clamp(sp / 110, 0, 1), { road: 0.1, spring: 0.6, damp: 0.6, eng: 0, tel: 0 }); Gfx.fx.blur = damp(Gfx.fx.blur || 0, clamp((sp - 40) / 130, 0, 0.5), 4, dt);
    }
    /* Halkalar */
    function draw(dt) { const c = o.glow(); for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; const k = r.t / r.dur; if (k >= 1) { rings.splice(i, 1); continue; } ring(r.x, r.y, r.z, r.dx, r.dy, r.dz, r.R * (1 - (1 - k) * (1 - k)), r.w, c, (1 - k) * (1 - k) * r.k); } }

    /* ---- kamera ---- */
    function cam(dt) {
      const P = Player, r = Forms.rig, sp = vel.length(), near = P.cam === 2, k = smoothstep(30, 118, sp), a = 1 - Math.exp(-dt * lerp(12, 62, k)); if (Math.abs(S.cx - pos.x) + Math.abs(S.cy - pos.y) + Math.abs(S.cz - pos.z) > 40) { S.cx = pos.x; S.cy = pos.y; S.cz = pos.z; } S.cx += (pos.x - S.cx) * a; S.cy += (pos.y - S.cy) * a; S.cz += (pos.z - S.cz) * a; S.cd = damp(S.cd || 5, near ? lerp(3.2, 3.8, k) : lerp(S.m === YER ? 4.5 : 5.2, 5.7, k), 3, dt); S.ch = damp(S.ch || 1.2, (near ? 0.85 : 1.15) + (S.m === YER ? 0 : 0.35 + 0.35 * S.pn), 3.5, dt); Gfx.shared.uSee.value.set(pos.x, pos.y + 0.3, pos.z, 1);
      const D = City.cols.dead, b = S.inn; if (b) for (const c of b.cols) D[c] = 1; r.place(dt, S.cx, S.cy + S.ch, S.cz, S.cd * lerp(1, 1.35, smoothstep(1, 0.55, Gfx.camera.aspect)), 0, 60); if (b && b.alive) for (const c of b.cols) D[c] = 0; r.fov(dt, 60 + 20 * k + (S.bo ? 4 : 0)); S.rl = damp(S.rl || 0, S.m === UCAR ? S.bk * S.pn * 0.22 : 0, 4, dt); if (Math.abs(S.rl) > 1e-4) Gfx.camera.rotateZ(S.rl);
    }
    function eye(dt) { const c = Gfx.camera, r = Forms.rig, cp = Math.cos(r.pitch), me = o.me(), h = me.rig.b[B.head]; _v.set(0, 0.1, -0.05).applyQuaternion(h.quaternion).add(h.position).applyMatrix4(me.rig.g.matrixWorld).sub(pos); const e = S.ey || (S.ey = V(0, 0.7, 0)); if (_v.lengthSq() < 4) e.lerp(_v, 1 - Math.exp(-dt * 18)); c.position.copy(pos).add(e); c.up.set(0, 1, 0); Gfx.shared.uSee.value.w = 0; _w.set(-Math.sin(r.yaw) * cp, -Math.sin(r.pitch), -Math.cos(r.yaw) * cp); c.lookAt(_w.multiplyScalar(40).add(c.position)); r.fov(dt, 82 + 8 * smoothstep(40, 118, vel.length())); }

    function enter(s) {
      pos.set(s.x, s.y, s.z); vel.set(s.vx, s.vy, s.vz).clampLength(0, VB); S.yaw = S.y0 = s.yaw; const f = floorY(s.x, s.z, s.y - 0.4); if (pos.y < f + BH) pos.y = f + BH; Object.assign(S, { bo: false, mach: false, ld: 0, sq: 0, dy: 0, car: null, inn: null, sh: 0, pn: 0, bk: 0, lean: 0, rl: 0, at: 0, cx: pos.x, cy: pos.y, cz: pos.z, bx: 0, bz: 0 }); S.en = Math.max(S.en, 0.6); if (pos.y - BH - f < 0.4 && !S.wet) { S.m = YER; vel.y = 0; } else S.m = UCAR; H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); out(); Player.hitR2 = 2.2;
    }
    function rest() { Object.assign(S, { m: YER, wet: false, ld: 0, sq: 0, dy: 0, sh: 0, pn: 0, bk: 0, lean: 0, bo: false, inn: null, bx: 0, bz: 0 }); vel.set(0, 0, 0); H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); }
    function leave() { S.ins = false; S.inn = null; S.bo = false; Gfx.shared.uSee.value.w = 0; Sfx.motor(null); Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Ffb.relax(); Player.hitR2 = 13; Gfx.fx.blur = 0; S.sh = 0; rings.length = 0; }
    return { S, pos, vel, q, step, draw, cam, eye, enter, leave, out, rest, halo, puffs, floorY, solid, VN, VB, BH };
  }
  return { make, Beden, line, ring, cross, front, YER, UCAR, KON, BH };
})();
