'use strict';
/* Araba: 1350 kg katı gövde, ışınlı süspansiyon, birleşik kaymalı lastik, 7 vites, ABS/çekiş kontrolü, nitro, el freni; kabin içi ve direksiyon */

const Car = (() => {
  const { C, mt } = Veh, { beam, bx, ball } = Prim, RX = Math.PI / 2;
  const M = 1350, IX = 2300, IY = 2350, IZ = 640, R = 0.35, CG = 0.47, L0 = 0.34, KS = 42000, KD = 4300, AR = 16000, G = 9.81;
  const GEARS = [3.3, 2.25, 1.65, 1.28, 1.03, 0.85, 0.71], FINAL = 3.6, REV = 3.6, IDLE = 900, RED = 7600;
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3(), F = new THREE.Vector3(0, 0, -1), U = new THREE.Vector3(0, 1, 0), Rt = new THREE.Vector3(1, 0, 0);
  const fo = new THREE.Vector3(), tq = new THREE.Vector3(), a = new THREE.Vector3(), rc = new THREE.Vector3(), vc = new THREE.Vector3(), f = new THREE.Vector3(), s = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), dq = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const W = [[-0.83, -1.36, 1], [0.83, -1.36, 1], [-0.84, 1.36, 0], [0.84, 1.36, 0]].map((o, i) => ({ x: o[0], z: o[1], front: !!o[2], i, om: 0, ang: 0, comp: 0.08, load: 0, slip: 0, sa: 0, on: false, g: 0, gs: null, sk: { on: false }, surf: 0, len: 0.6 }));
  const S = { gear: 1, rpm: 900, thr: 0, brk: 0, steer: 0, st: 0, hand: false, manual: false, shiftT: 0, air: 0, airT: 0, flipT: 0, drift: 0, driftT: 0, nitro: 0, ang: 0, gx: 0, gz: 0, lat: 0, ground: 4, cut: 0, latF: 0, lvx: 0, lvz: 0, bump: 0, look: 0, lp: 0, horn: 0, turret: 0, tp: 0, headOn: null, dmgT: 0, mz: 0, mk: 0, kb: 0, jb: 0, rr: 0, abs: 0, dm: false, over: 0, espT: 0, esp: 0, be: 0, bd: 0, cut2: 0, pts: 0, mult: 1, chain: 0, chainT: 0, arm: false, wait: 0, pk: 0, bp: 0, bt: 4000, bg: 1, anti: true, absK: 0, ht: 0, em: 0, told: false };
  let P0 = null, FE = [1, 1, 1], room = null, mirs = []; const EVEN = [1, 1, 1];
  let grp = null, body = null, wheels = [], turret = null, cab = null, sw = null, bead = null, mat = null, matIn = null, dash = null, glassMesh = null, mirM = null; const mq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.025, Math.PI, 0, 'YXZ'));
  const TQ = Veh.curve([[0, 260], [1000, 420], [2500, 610], [4200, 720], [5800, 700], [7000, 610], [7800, 380], [9000, 0]]);

  function surfMu(x, z) { const wet = 1 - 0.3 * (Gfx.shared.uWet ? Gfx.shared.uWet.value : 0); if (typeof Terrain !== 'undefined' && Terrain.surface) { const k = Terrain.surface(x, z); if (k) return k === 1 ? 1.32 * wet : (k === 2 ? 0.78 : 0.7) * FE[2]; } return 1.34 * wet; }

  /* ---------------- fizik ---------------- */
  function basis() { F.set(0, 0, -1).applyQuaternion(q); U.set(0, 1, 0).applyQuaternion(q); Rt.set(1, 0, 0).applyQuaternion(q); }
  function sub(h, inp) {
    fo.set(0, -G * M, 0); tq.set(0, 0, 0); let contacts = 0, drv = 0; const speed = v.length(), vf0 = v.dot(F);
    /* Tutuş kipi: güç dört tekere, çekiş ve denge kontrolü açık. Drift kipi: güç yalnız arkada, yardımcılar kapalı */
    const dm = S.dm, tf = dm ? 0 : 0.2, tr0 = 0.5 - tf, mf = dm ? 1.05 : 1.08, mr = dm ? lerp(1.2, 0.93, clamp(Math.abs(S.be) * 9 + Math.abs(S.st) * 2.5 + (inp.hand ? 1 : 0), 0, 1)) : 1.24 * FE[1];      // driftte düz giderken arka tutunur, kırınca bırakır
    drv = (W[0].om + W[1].om) * tf + (W[2].om + W[3].om) * tr0;
    /* Fren dağıtımı: öne yatan arabada arka tekerler hafifler, onlara o kadar az fren gider; araba kayarken arka fren daha da azalır ki kıç kopmasın */
    const bq = inp.brake * S.bt, share = dm ? 0.52 : clamp((W[2].load + W[3].load) / Math.max(W[0].load + W[1].load, 800) * mr / mf, 0.1, 1) * 0.92 * (1 - clamp(Math.abs(S.be) * 3.2 - 0.12, 0, 0.7));
    /* motor ve vites */
    const gr = S.gear < 0 ? -REV : S.gear === 0 ? 0 : GEARS[S.gear - 1], ratio = gr * FINAL, wr = Math.abs(drv * ratio) * 60 / TAU, free = S.gear === 0 || inp.clutch > 0.6;
    const tgt = free ? IDLE + S.thr * 6800 : Math.max(wr, IDLE + S.thr * 2300 * clamp(1 - Math.abs(vf0) / 9, 0, 1)); S.rpm = damp(S.rpm, Math.min(tgt, RED + 250), free ? 6 : 22, h);
    let T = 0; if (!free && S.shiftT <= 0) { if (S.rpm < RED && S.cut <= 0) T = TQ(S.rpm) * S.thr * FE[0]; else if (S.rpm >= RED) S.cut = 0.05; T -= (1 - S.thr) * 70 * clamp((S.rpm - 1000) / 2500, 0, 1); T *= Math.abs(ratio) * 0.92; if (T > 0) T *= 1 - S.cut2; } S.cut -= h;
    const dir = S.gear < 0 ? -1 : 1, nit = inp.nitro ? 7800 : 0;
    for (const o of W) { a.set(o.x, 0.1, o.z).applyQuaternion(q).add(p); o.ax = a.x; o.ay = a.y; o.az = a.z; let g = City.floorAt(a.x, a.z, a.y); if (o.gs === null) o.gs = g; const dg = g - o.gs; if (Math.abs(dg) < 0.6) o.gs += dg * Math.min(1, h * (6 + speed * 5)); else o.gs = g; g = o.gs; o.g = g; o.len = clamp((a.y - g) / Math.max(0.35, U.y), 0, 9); o.pc = o.comp; o.comp = U.y > 0.25 ? L0 + R - o.len : -1; }
    for (const o of W) {
      o.on = o.comp > 0; const st = o.front ? S.ang : 0; let tdrive = T * dir * (o.front ? tf : tr0), tb = o.front ? bq : bq * share; if (inp.park) tb = Math.max(tb, 1800); if (!o.front && inp.hand) tb = 5200;
      if (!o.on) { o.load = 0; o.slip = 0; o.sa = 0; o.fy = 0; o.om += (tdrive - Math.sign(o.om) * Math.min(tb, Math.abs(o.om) * 2 / h) * 1) / 2.0 * h; o.om = clamp(o.om, -330, 330); if (tb > 100) o.om *= Math.exp(-14 * h); o.ang += o.om * h; continue; }
      contacts++; rc.set(o.ax - p.x, o.g - p.y, o.az - p.z); vc.copy(w).cross(rc).add(v);
      const sl = p.x > 1450 && typeof Terrain !== 'undefined' ? Terrain.slope(o.ax, o.az, o.ay) : SL0, gx = sl[0], gz = sl[1]; let N = KS * o.comp - KD * (vc.y - gx * vc.x - gz * vc.z); if (o.comp > 0.2) N += 150000 * (o.comp - 0.2); const ot = W[o.i ^ 1]; N += AR * (o.comp - Math.max(0, ot.comp)); N = clamp(N, 0, 42000); o.load = N;
      f.copy(F).multiplyScalar(Math.cos(st)).addScaledVector(Rt, Math.sin(st)); f.y = 0; f.normalize(); s.set(-f.z, 0, f.x);
      const vf = vc.dot(f), vs = vc.dot(s), base = Math.max(Math.abs(vf), 2.6), mu = surfMu(o.ax, o.az) * (o.front ? mf : mr) * (1 - clamp((N - 3300) / 60000, 0, 0.25)), k0 = 0.11, a0 = o.front ? 0.135 : 0.125;
      const kap = (o.om * R - vf) / base, al = vs / Math.max(Math.abs(vf), 3.2); const rx = kap / k0, ry = al / a0, rho = Math.hypot(rx, ry); const cv = rho < 1 ? 2 * rho - rho * rho : 1 - 0.2 * smoothstep(1, 5, rho), fm = mu * N * cv / Math.max(rho, 1e-3);
      let Fx = fm * rx, Fy = -fm * ry; if (S.bg > 1 && bq > 0 && Fx * vf < 0) Fx *= S.bg; o.slip = Math.max(0, rho - 1); o.sa = al; o.fy = Fy;
      if (o.front) { const dc = clamp((o.comp - Math.max(o.pc, 0)) / h, -5, 5), sd = o.i ? 1 : -1; const ar = Math.abs(ry), tr = 0.35 + 0.65 * Math.max(0, 1 - ar / 1.6); S.mz -= Fy * tr; if (ar < 1) S.mk += mu * N / a0 * Math.max(0, (2 - 2 * ar) * tr - (2 * ar - ar * ar) * 0.41) * clamp(Math.abs(vf) / 3.2, 0, 1); S.kb -= sd * Fx; S.jb += sd * dc; S.rr += Math.abs(dc); }      // direksiyona gelen: kendini düzeltme torku, tek yanlı fren, süspansiyon darbesi
      /* çekiş ve fren kontrolü, viraj için gereken yanal tutuşu ayırır */
      const spare = Math.sqrt(Math.max(0.06, 1 - ry * ry)); if (!dm && tdrive * dir > 0) { const ov = kap * dir - 0.085 * spare; if (ov > 0) tdrive *= Math.max(0, 1 - ov / 0.03); }
      if (tb > 0 && S.anti && !(inp.hand && !o.front) && Math.abs(vf) > 1.4) { const c = clamp(1 - (-kap * Math.sign(vf) - (dm ? 0.1 : 0.094 * spare)) / (0.06 * spare), 0.05, 1); if (c < 0.98) { tb *= c; if (o.front) S.abs += 1.6 * (1 - c); } }      // ABS: kaymayı lastiğin en iyi tuttuğu oranda tutar
      const kd = rho < 1.4 ? mu * N / k0 / base * R : mu * N / k0 / base * R * 0.15, bt = Math.sign(o.om) * Math.min(tb, Math.abs(o.om) * 1.7 / h + Math.abs(Fx) * R); o.om += h * (tdrive - bt - Fx * R) / (1.7 + h * kd * R);
      if (tb > 200 && Math.abs(vf) < 1.2) { o.om = vf / R * 0.2; } o.om = clamp(o.om, -330, 330); o.ang += o.om * h;
      fo.y += N; fo.x -= N * gx; fo.z -= N * gz; fo.addScaledVector(f, Fx).addScaledVector(s, Fy); t1.set(-N * gx, N, -N * gz).addScaledVector(f, Fx).addScaledVector(s, Fy); t2.set(rc.x, rc.y + 0.1, rc.z); tq.add(t2.cross(t1));
    }
    S.ground = contacts; const kk = 0.42 * (1 - 0.45 * Race.R.draft) + (contacts ? 0 : 0.1); fo.addScaledVector(v, -kk * speed); if (contacts) { fo.addScaledVector(v, -7); fo.addScaledVector(U, -1.7 * speed * speed); }
    if (contacts > 2 && vf0 > 4) hold(h, vf0, speed); else { S.cut2 = 0; S.esp = 0; S.bd = 0; S.be = 0; }
    if (nit) fo.addScaledVector(F, nit * (contacts ? 1 : 0.85)).addScaledVector(U, contacts ? 0 : 2600);
    v.addScaledVector(fo, h / M);
    /* yerel eksenlerde açısal hız */
    t1.copy(tq); const tx = t1.dot(Rt) / IX, ty = t1.dot(U) / IY, tz = -t1.dot(F) / IZ; w.addScaledVector(Rt, tx * h).addScaledVector(U, ty * h).addScaledVector(F, -tz * h);
    w.multiplyScalar(Math.exp(-(contacts ? 0.25 : 0.8) * h)); if (!contacts) { w.addScaledVector(Rt, inp.airP * 5.2 * h).addScaledVector(F, inp.steer * 4.4 * h).addScaledVector(U, -inp.steer * 1.2 * h); t1.set(0, 1, 0).cross(U); w.addScaledVector(t1, -0.9 * h * (1 - Math.abs(inp.airP)) * (1 - Math.abs(inp.steer))); }
    const wl = w.length(); if (wl > 9) w.multiplyScalar(9 / wl); if (wl > 1e-5) { dq.setFromAxisAngle(t1.copy(w).multiplyScalar(1 / wl), wl * h); q.premultiply(dq).normalize(); } p.addScaledVector(v, h); basis();
    /* taban/tavan sürtmesi */
    for (const o of CORN) { a.set(o[0], o[1], o[2]).applyQuaternion(q); const g = City.floorAt(p.x + a.x, p.z + a.z, p.y + 0.5), d = g - (p.y + a.y); if (d > 0 && d < 1.6) { vc.copy(w).cross(a).add(v); const nd = 1 / (1 / M + (a.x * a.x + a.z * a.z) / 1500), j = Math.max(0, -vc.y * 1.1 + d * 6) * nd * 0.5; t1.set(-vc.x, 0, -vc.z); const vt = t1.length(); if (vt > 0.01) t1.multiplyScalar(Math.min(0.35 * j, vt * nd * 0.3) / vt); t1.y = j; v.addScaledVector(t1, 1 / M); t2.copy(a).cross(t1); w.addScaledVector(t2, 1 / 1900); p.y += d * 0.3; if (vt > 9 && Math.random() < 0.3) Fx.sparks(p.x + a.x, g + 0.1, p.z + a.z, 2, false); } }
  }
  /* Denge kontrolü. Tutuş kipinde arka lastik tutunma açısını aşınca gövdeyi gidiş yönüne çevirir ve gazı kısar; drift kipinde yalnızca topaç gibi dönmeyi önler */
  function hold(h, vf, speed) {
    const be = Math.atan2(v.dot(Rt), vf), r = w.dot(U); S.bd = damp(S.bd, clamp((be - S.be) / h, -8, 8), 60, h); S.be = be; let m = 0;
    if (S.dm) {
      const ab = Math.abs(be), sg = Math.sign(be), k = clamp((ab - 0.62) / 0.3, 0, 1); S.cut2 = 0;
      m = -(k * k * 9 * sg + clamp(S.bd, -3, 3) * (ab > 0.12 ? (S.bd * sg > 0 ? 1.5 + 2.6 * k : 0.5) : 0)) * IY;
      if (S.thr > 0.3 && ab > 0.15 && speed < 46) fo.addScaledVector(t1.copy(v).multiplyScalar(1 / Math.max(speed, 1)), 3000 * S.thr * clamp((ab - 0.15) * 2.4, 0, 1));      // gazla sürdürülen kaymada hız ölmez
    } else {
      const sr = (W[2].sa + W[3].sa) * 0.5, lim = S.espT > 0 ? 0.42 : 0.085, ex = Math.sign(sr) * Math.max(0, Math.abs(sr) - lim), top = (surfMu(p.x, p.z) * 1.08 * G + 1.7 * speed * speed / M) / Math.max(vf, 8), ov = Math.sign(r) * Math.max(0, Math.abs(r) - top);
      m = clamp(-ex * 150000 - ov * IY * 7, -15000, 15000); S.esp = damp(S.esp, clamp(Math.abs(ex) * 9 + Math.abs(ov) * 1.5, 0, 1), 30, h); S.cut2 = S.espT > 0 ? 0 : 0.75 * S.esp;
    }
    tq.addScaledVector(U, m);
  }
  const CORN = [[-0.8, -0.24, -2.2], [0.8, -0.24, -2.2], [-0.8, -0.2, 2.2], [0.8, -0.2, 2.2], [-0.55, 0.78, 0.3], [0.55, 0.78, 0.3], [-0.5, 0.66, 1.0], [0.5, 0.66, 1.0]];

  const SPH = [-1.55, 0, 1.55], SL0 = [0, 0];
  function impulse(nx, ny, nz, px, py, pz, d, fr, rest, ux, uz, sh) {                       // gövdeye temas itmesi; döner: çarpma hızı
    p.x += nx * d; p.y += Math.max(0, ny) * d; p.z += nz * d; a.set(px - p.x, py - p.y, pz - p.z); vc.copy(w).cross(a).add(v); if (sh) { vc.x -= ux; vc.z -= uz; } const vn = vc.x * nx + vc.y * ny + vc.z * nz; if (vn >= 0) return 0;
    const cy = a.z * nx - a.x * nz, j = -(1 + rest) * vn / (1 / M + cy * cy / IY) * (sh || 1); v.x += nx * j / M; v.y += ny * j / M; v.z += nz * j / M; w.y += cy * j / IY;
    t1.set(vc.x - nx * vn, 0, vc.z - nz * vn); const vt = t1.length(); if (vt > 0.05) { const k = Math.min(fr * j / M, vt * 0.5) / vt; v.x -= t1.x * k; v.z -= t1.z * k; } return -vn;
  }
  function collide(dt) {
    let hitV = 0;
    for (const z of SPH) { a.set(0, 0.2, z).applyQuaternion(q).add(p); const x0 = a.x, y0 = a.y, z0 = a.z, h = Forms.pushOut(x0, y0, z0, 0.95); if (h && h.ny < 0.7) { const vi = impulse(h.nx, 0, h.nz, x0 - h.nx * 0.9, y0, z0 - h.nz * 0.9, h.d, 0.3, 0.12); if (vi > hitV) { hitV = vi; S.hx = x0 - h.nx * 0.95; S.hz = z0 - h.nz * 0.95; S.hy = y0; S.hb = h.b; S.hn = h.nx * Rt.x + h.nz * Rt.z; } if (vi > 1.5 || (v.lengthSq() > 60 && Math.random() < 0.4)) Fx.sparks(x0 - h.nx * 0.95, y0, z0 - h.nz * 0.95, 3, false); } }
    if (hitV > 4.5 && S.pts > 25) { S.pts = S.chain = S.chainT = 0; S.mult = 1; Hud.banner('ZİNCİR KOPTU', 'Çarpınca drift puanı gider', 'warn'); }
    if (hitV > 2.2) { Events.hit(hitV); Sfx.thud(clamp(hitV / 22, 0.1, 1)); Player.shake(clamp(hitV / 18, 0.05, 1.3)); Pads.rumble(clamp(hitV / 14, 0.2, 1), 0.6, 180); Ffb.hit(clamp(hitV / 15, 0.15, 1.2), S.hn); if (hitV > 8) { Fx.debris(S.hx, S.hy, S.hz, 5, 9, [0.2, 0.2, 0.22], 0.4); Player.damage((hitV - 8) * 1.15, S.hx, S.hy, S.hz); if (S.hb) World.hurtBuilding(S.hb, hitV * 2); } }
    /* ağaç, direk, bank… */
    const sp = Math.hypot(v.x, v.z); for (const z of [-1.7, 1.5]) { a.set(0, 0, z).applyQuaternion(q).add(p); City.smashNear(a.x, a.z, 0.92, (o) => { if (o.dead || Math.abs(a.y - (o.it.y || 0)) > 3.2) return; if (sp > (o.hold || 5)) { City.breakIt(o, v.x, v.z); v.multiplyScalar(1 - (o.loss || 0.08)); if (o.hold > 8) { Player.damage(sp * 0.35, a.x, a.y, a.z); Player.shake(0.7); } Sfx.thud(0.4); Pads.rumble(0.7, 0.5, 120); Ffb.hit(o.hold > 8 ? 0.8 : 0.35, (a.x - o.x) * Rt.x + (a.z - o.z) * Rt.z); } else if (o.hard) { const dx = a.x - o.x, dz = a.z - o.z, l = Math.hypot(dx, dz) || 1; impulse(dx / l, 0, dz / l, o.x, a.y, o.z, 0.92 + o.r - l, 0.2, 0.1); } }); }
    /* hedefler ve trafik */
    const en = World.playerHit(p.x, p.y + 0.4, p.z, 1.6, 'takip'); if (en && !en.K.air) { const dx = p.x - en.x, dz = p.z - en.z, l = Math.hypot(dx, dz) || 1, vi = impulse(dx / l, 0, dz / l, p.x - dx / l * 1.6, p.y, p.z - dz / l * 1.6, 0.25, 0.2, 0.2); if (vi > 3) { World.hurt(en, vi * vi * 0.35 + 8); Player.damage(Math.max(0, vi - 9) * 0.8, en.x, p.y, en.z); Player.shake(0.6); Sfx.thud(0.8); } }
    if (typeof Traffic !== 'undefined') Traffic.bump(p.x, p.y, p.z, -F.x, -F.z, 1.0, 2.25, v, M, (nx, nz, px, pz, d, ux, uz, sh) => impulse(nx, 0, nz, px, p.y, pz, d, 0.25, 0.25, ux, uz, sh));
    Race.bump(p.x, p.y, p.z, Math.atan2(-F.x, -F.z), 0.98, 2.3, M, (nx, nz, px, pz, d, ux, uz, sh) => impulse(nx, 0, nz, px, p.y, pz, d, 0.2, 0.2, ux, uz, sh));
    Chase.bump(p.x, p.y, p.z, Math.atan2(-F.x, -F.z), 0.98, 2.3, M, (nx, nz, px, pz, d, ux, uz, sh) => impulse(nx, 0, nz, px, p.y, pz, d, 0.2, 0.2, ux, uz, sh));
  }

  function step(dt) {
    const P = Player, d = Input.drive(), eng = Save.stat('engine'), vf = v.dot(F), sp = v.length(); if (dt <= 0) return;
    FE = P0 && World.calm && !Events.on && !Online.on && !Sprint.on ? P0.feel : EVEN;      // gövdenin huyu yalnız serbest sürüşte
    /* gaz/fren/geri */
    let gas = d.gas, brk = d.brake; if (Input.take('gearUp')) { S.manual = true; shift(1); } if (Input.take('gearDn')) { S.manual = true; shift(-1); }
    if (Pads.S.shifter && Input.dev === 'wheel') { S.manual = true; S.gear = Pads.S.gear; } else if (Input.dev === 'wheel' && S.manual && Pads.S.raw && S._hs) S.gear = 0; S._hs = Pads.S.shifter;
    const still = Math.abs(vf) < 0.9 && sp < 1.2 && S.ground > 1;
    if (d.hold) { S.gear = 1; brk = 1; } else if (!S.manual) {
      /* Frenle durunca araba bekler, geri kaçmaz. Geri vites: freni bırakıp yeniden bas; tuşta, tetikte ve dokunmatikte basılı tutmak da yeter */
      if (S.gear > 0) {
        if (!still) { S.arm = false; S.wait = 0; } else if (brk < 0.12) { S.arm = true; S.wait = 0; } else if (gas < 0.1 && brk > 0.3) { S.wait += dt; if (!d.pedal && (S.arm || (Input.dev !== 'wheel' && S.wait > (Input.dev === 'pad' ? 0.9 : 0.5)))) { S.gear = -1; S.arm = false; S.wait = 0; } else if (S.wait > 1.4 && !S.told && !Events.on) { S.told = true; Hud.banner('ARABA DURUYOR', d.pedal ? 'Geri gitmek için çubuğu aşağı çek' : 'Geri gitmek için freni bırakıp yeniden bas', 'info'); } }
      } else if (gas > 0.1 && brk < 0.5 && vf > -1.5) S.gear = 1;
      if (S.gear < 0 && !d.pedal) { const g = gas; gas = brk; brk = g; }
      if (S.gear > 0 && S.shiftT <= 0 && S.ground > 1) { const kick = gas > 0.9 ? 1 : 0.62; if (S.rpm > RED * lerp(0.62, 0.955, gas) && S.gear < 7 && W[2].slip < 2.5) shift(1); else if (S.gear > 1 && Math.abs(vf) / R * GEARS[S.gear - 2] * FINAL * 60 / TAU < RED * 0.72 * kick) shift(-1, true); }
    } else if (S.gear === 0 && !Pads.S.shifter && gas > 0.2 && Input.dev !== 'wheel') S.gear = 1;
    S.shiftT -= dt; S.thr = damp(S.thr, gas, 14, dt); S.brk = brk; S.hand = d.hand;
    /* Fren basıncı: tuşla da bir anda değil, kısa sürede dolar */
    S.bp = brk > S.bp ? Math.min(brk, S.bp + dt * (d.wheel ? 16 : d.analog ? 11 : 7.5)) : Math.max(brk, S.bp - dt * 18); { const k = Save.opt.brakeK; S.bt = 4000 * Math.pow(k, 1.4); S.bg = 1 + 0.4 * Math.max(0, k - 1); S.anti = Save.opt.abs !== false; }
    S.pk = !S.manual && !d.hold && still && gas < 0.06 && !Input.held('boost') ? S.pk + dt : 0;      // boşta duran araba yokuşta kaymaz
    if (Input.take('drift')) mode(!Save.opt.drift); S.dm = Save.opt.drift || (Events.on && Events.E.def.id === 'kayma'); S.espT = d.hand ? 0.35 : Math.max(0, S.espT - dt);
    /* direksiyon: hızda dar; kayarken kendiliğinden karşı kırma yardımı */
    const lim = d.wheel ? (S.dm ? lerp(0.9, 0.66, clamp(sp / 45, 0, 1)) : lerp(0.62, 0.3, clamp(sp / 75, 0, 1))) : S.dm ? 0.62 / (1 + sp * sp / 900) + 0.16 : 0.62 / (1 + sp * sp / 620) + 0.045, sl = sp > 5 && vf > 3 ? Math.atan2(v.dot(Rt), Math.max(3, vf)) : 0; S.drift = damp(S.drift, sl, 10, dt);
    if (d.analog) S.st = d.wheel ? d.steer : damp(S.st, d.steer, 14, dt); else { const r = d.steer === 0 ? 5.5 : (Math.sign(d.steer) !== Math.sign(S.st) ? 7 : 3.4); S.st += clamp(d.steer - S.st, -r * dt, r * dt); }
    const help = !d.wheel && d.steer === 0 ? clamp(sl * 0.95, -0.5, 0.5) : 0, top = S.dm ? 0.92 : 0.66; let tg = clamp(S.st * lim + help, -top, top); const want = tg;
    /* drift kipinde tuş ve çubuk doğrudan tekeri değil kayma açısını ister: tekerler gidiş yönüne bakar, istenen açıya göre kırılır. Direksiyonla sürücü kendisi yapar */
    if (S.dm && !d.wheel) tg = clamp(sl + clamp(1.86 * (S.st * 0.62 + sl) + 0.25 * S.bd, -lim, lim), -top, top);
    /* tutuş kipinde ön tekerlek en iyi tutunduğu açının ötesine kırılmaz: gidiş yönü ± tutunma açısı */
    if (!S.dm && vf > 3 && S.ground > 2) { const df = Math.atan2(v.dot(Rt) - 1.36 * w.dot(U), vf), win = (d.wheel ? 0.15 : 0.137) + 0.6 * (1 - smoothstep(4, 10, vf)); tg = clamp(tg, df - win, df + win); }
    S.over = Math.abs(want) - Math.abs(tg); S.ang = damp(S.ang, tg, d.wheel ? 120 : 30, dt);
    const nitro = Input.held('boost') && P.fuel > 0.05; P.boosting = nitro; P.fuel = nitro ? Math.max(0, P.fuel - dt * 0.75) : Math.min(P.tank, P.fuel + dt * (0.18 + 0.5 * clamp(Math.abs(S.drift) * 2, 0, 1) * (sp > 9 ? 1 : 0)));
    const inp = { brake: S.bp, park: S.pk > 0.15, hand: d.hand, clutch: d.hold ? 1 : d.clutch, nitro, steer: d.steer, airP: (d.brake - d.gas) * 0.9 }, n = Math.max(2, Math.ceil(dt / 0.0036)), h = dt / n, ovx = v.x, ovy = v.y, ovz = v.z; S.mz = S.mk = S.kb = S.jb = S.rr = S.abs = 0; for (let i = 0; i < n; i++) sub(h, inp);
    { const dec = Math.max(0, (sp - v.length()) / dt), hard = S.bp > 0.05 && S.ground > 1; S.absK = damp(S.absK, hard && sp > 2 ? clamp(S.abs / n, 0, 1) : 0, 16, dt); if (hard) S.ht = Math.min(1.15, S.ht + S.bp * Math.min(dec, 22) * sp * dt / 2300); S.ht *= Math.exp(-dt * (0.1 + 0.05 * sp / 30)); S.em = hard && S.brk > 0.7 && dec > 8 && sp > 14 ? 0.3 : S.em - dt; }      // diskler fren gücüyle ısınır, rüzgârla soğur
    collide(dt);
    const ax = (v.x - ovx) / dt, az = (v.z - ovz) / dt, ay = (v.y - ovy) / dt; S.gx = damp(S.gx, clamp(ax * Rt.x + az * Rt.z, -30, 30), 6, dt); S.gz = damp(S.gz, clamp(ax * F.x + az * F.z, -30, 30), 6, dt); S.bump = damp(S.bump, clamp(ay, -40, 40), 14, dt);
    if (S.ground === 0) S.airT += dt; else { if (S.airT > 0.55) { Player.shake(0.5); Sfx.thud(0.5); Pads.rumble(0.8, 0.4, 160); Ffb.land(clamp(-S.fallV / 20, 0.3, 1.2)); if (S.airT > 1.2 && World.active && !Events.on) { const pts = Math.round(S.airT * 40) * 10; Hud.popup(p.x, p.y + 3, p.z, '+' + pts, S.airT.toFixed(1).replace('.', ',') + ' sn havada'); World.bonus(pts); } if (S.fallV < -28) slam(); } S.airT = 0; } S.fallV = v.y;
    /* kayma puanı */
    if (S.dm && !Events.on) {
      const ab = Math.abs(S.drift); if (ab > 0.2 && sp > 8 && S.ground > 2) { S.chain += dt; S.chainT = 1.1; S.mult = Math.min(6, 1 + Math.floor(S.chain / 2.2)); S.pts = Math.min(900, S.pts + Math.min(ab, 0.9) * sp * dt * 2.5); } else if (S.chainT > 0) { S.chainT -= dt; if (S.chainT <= 0) bank(); }
    } else if (S.pts) { S.pts = S.chain = S.chainT = 0; S.mult = 1; }
    if (!S.dm && Math.abs(S.drift) > 0.24 && sp > 11 && S.ground > 2) S.driftT += dt * sp; else if (S.driftT > 0) { if (S.driftT > 45 && World.active && !Events.on) { const pts = Math.round(S.driftT * 1.4 / 10) * 10; Hud.popup(p.x, p.y + 2.4, p.z, '+' + pts, 'KAYMA'); World.bonus(pts); } S.driftT = 0; }
    if (U.y < 0.35 && sp < 4 && S.ground < 3) { S.flipT += dt; if (S.flipT > 1.3) right(); } else S.flipT = 0; if (Input.take('flip')) right();
    if (p.y < WATER_Y + 1.2 && !City.isLand(p.x, p.z, p.y + 1)) { Fx.splash(p.x, p.z, 1.8); if (Events.wet()) return; P.vx = v.x; P.vz = v.z; P.vy = 0; if (Forms.impl[4]) { Forms.go(4, { force: true }); return; } }
    if (p.y < WATER_Y - 30) { p.y = 5; v.set(0, 0, 0); }
    effects(dt, nitro); out(); feel(n, sp, d.wheel ? lim : 0);
    /* silah: tavandan çıkan döner makineli */
    t1.set(0, P0.roof[0] + 0.08 - CG, P0.roof[1]).applyQuaternion(q).add(p); Forms.aim(t1.x, t1.y, t1.z, 900); const ty = Math.atan2(-P.ax, -P.az), tp = Math.asin(clamp(P.ay, -1, 1)); S.turret = Forms.turnTo(S.turret, ty, 9 * dt); S.tp = damp(S.tp, clamp(tp, -0.2, 1.3), 14, dt); Player.acquire(dt); Player.arms(dt);
    if (Input.take('horn')) Sfx.horn(); if (Input.take('lights')) S.headOn = !lightsOn(); void eng;
  }
  /* Direksiyona gelen kuvvet: ön lastiklerin kendini düzeltme torku (viraja girince sertleşir, lastik kayınca boşalır), tekerlek darbesi, zemin ve kayma titreşimi */
  function feel(n, sp, lim) {
    const on = W[0].on || W[1].on, sf = (o) => (o.on && p.x > 1450 && typeof Terrain !== 'undefined' && Terrain.surface ? Math.max(0, Terrain.surface(o.ax, o.az) - 1) : 0), loose = sf(W[0]) + sf(W[1]), rough = S.rr / n, abs = clamp(S.abs / n, 0, 1);
    const und = clamp((Math.max(W[0].slip, W[1].slip) - 0.1) / 1.6, 0, 1), rear = clamp(Math.max(W[2].slip, W[3].slip) / 4, 0, 1), go = clamp(sp / 8, 0, 1);
    const al = S.mz / n / 9100 * (1 - 0.45 * clamp(S.over / 0.25, 0, 1)); Ffb.force(al + 0.15 * S.kb / n / 9100 + clamp(S.jb / n * 0.09, -0.4, 0.4), S.rpm / RED, {
      k: Math.abs(S.st) < 1 && S.over < 0.004 ? -S.mk / n / 9100 * lim * Save.opt.wheelGain / (Ffb.range / 2 * DEG) : 0, a: al, v: clamp((sp - 20) / 35, 0, 1),      // k: açı değişince kuvvetin ne kadar değişeceği (radyan başına)
      road: on ? clamp(rough * 0.7, 0, 0.9) + loose * 0.15 * clamp(sp / 10, 0, 1) + 0.08 * clamp(sp / 45, 0, 1) : 0, rf: loose ? 11 + clamp(sp, 0, 40) * 0.25 : 18 + clamp(sp, 0, 60) * 0.2,
      slip: on ? Math.max(abs * 0.9, und * 0.75 * go, rear * 0.45 * go) : rear * 0.15, sf: abs > 0.15 ? 15 : 27, eng: S.rpm > RED * 0.97 ? 1 : 0.3 + 0.35 * S.thr,
      spring: on ? 0.35 + 0.65 * clamp(sp / 30, 0, 1) : 0.12, damp: on ? 1 - 0.5 * clamp(sp / 10, 0, 1) + 0.4 * clamp((sp - 15) / 45, 0, 1) : 0.1, abs: sp > 2.5 ? S.absK : 0 });
  }
  function bank() { const n = Math.round(S.pts * S.mult / 10) * 10; S.pts = S.chain = S.chainT = 0; S.mult = 1; if (n < 50 || !World.active) return; Hud.popup(p.x, p.y + 2.4, p.z, '+' + fmtNum(n), 'DRİFT'); World.bonus(n); Sfx.gate2(); }
  /* Drift modu düğmesi: X tuşu, ekrandaki düğme, direksiyonda L3, kolda sol çubuğa basma, ayarlar */
  function mode(on, quiet) { Save.opt.drift = !!on; Save.saveOpt(); S.chain = S.pts = 0; S.mult = 1; if (quiet) return; if (on) Hud.banner('DRİFT MODU', 'Arka lastikler serbest: gaz ver, kır, kay', 'info'); else Hud.banner('YOL TUTUŞ', 'Araba yeniden yola tutunuyor', 'info'); }
  function slam() { const k = clamp(-S.fallV / 60, 0.4, 1.2); World.explode(p.x, p.y + 0.6, p.z, 16 * k, 130 * k, 1.8 * k, false); Player.shake(1.4); Hud.banner('GÖKTEN İNİŞ', '', 'good'); }
  function right() { S.flipT = 0; e.setFromQuaternion(q); const y = Math.atan2(-F.x, -F.z); e.set(0, y, 0); q.setFromEuler(e); p.y = City.floorAt(p.x, p.z, p.y + 1) + CG + 0.4; v.multiplyScalar(0.2); w.set(0, 0, 0); basis(); }
  function shift(k, quiet) { const g = clamp(S.gear + k, -1, 7); if (g === S.gear) return; S.gear = g; S.shiftT = k > 0 ? 0.09 : 0.06; if (!quiet || S.manual) Sfx.shift(S.thr > 0.7 && k > 0); if (k > 0 && S.thr > 0.6) Ffb.land(0.12); }
  const lightsOn = () => (S.headOn === null ? Sky.st.night > 0.25 || (Gfx.preset && Gfx.preset.rain > 0.2) : S.headOn);
  function out() { const P = Player, sp = v.length(); P.pos.copy(p); P.quat.copy(q); P.x = p.x; P.y = p.y; P.z = p.z; P.fx = F.x; P.fy = F.y; P.fz = F.z; P.fwd.copy(F); P.up.copy(U); P.right.copy(Rt); P.vx = v.x; P.vy = v.y; P.vz = v.z; P.speed = sp; P.pitchDeg = Math.asin(clamp(F.y, -1, 1)) / DEG; P.rollDeg = Math.atan2(-Rt.y, U.y) / DEG; P.braking = S.brk > 0.1; }

  let smT = 0, fire = null;
  function effects(dt, nitro) {
    let scr = 0; smT += dt; const puff = smT > 0.022; if (puff) smT = 0;
    for (const o of W) {
      const sl = o.on ? clamp(o.slip * 0.55, 0, 1) * clamp((Math.abs(o.om * R) + v.length()) / 9, 0, 1) : 0, ab = o.on ? S.absK * clamp(v.length() / 11, 0, 1) * (o.front ? 1 : 0.55) : 0; scr = Math.max(scr, sl, ab * (0.34 + 0.2 * Math.sin(Gfx.time * 78))); Forms.Skid.add(o.sk, o.ax, o.g, o.az, 0.13, sl > 0.12 ? sl * 0.62 : ab > 0.15 ? ab * 0.3 : 0);
      if (puff && sl > 0.3) Gfx.smoke.emit(o.ax, o.g + 0.15, o.az, v.x * 0.22 + (Math.random() - 0.5) * 2, 0.6 + Math.random(), v.z * 0.22 + (Math.random() - 0.5) * 2, 0.8 + Math.random() * 0.7, 0.3, 1.7 + sl * 1.9, 0.82, 0.82, 0.84, 0.07 + 0.16 * sl * clamp(v.length() / 14, 0.25, 1), 1.6, 0.5);
      if (puff && o.on && Gfx.preset.wet > 0.3 && v.length() > 9) Gfx.smoke.emit(o.ax - F.x * 0.3, o.g + 0.1, o.az - F.z * 0.3, v.x * 0.45, 1.6, v.z * 0.45, 0.5, 0.2, 1.5, 0.75, 0.8, 0.86, 0.12, 1.5, -5);
    }
    { const pop = !nitro && S.shiftT > 0.03 && S.thr > 0.6; fire.set(dt, nitro ? 1 : pop ? 0.42 : 0, pop ? 1 : 0); }
    S.scr = scr; Sfx.motor('v8', S.rpm / RED, S.thr, dt); Sfx.tyres(scr, v.length()); if (S.absK > 0.2 && v.length() > 3) Pads.rumble(0.12 + 0.3 * S.absK * (Math.sin(Gfx.time * 78) > 0 ? 1 : 0.2), 0.1, 60); else if (scr > 0.4) Pads.rumble(0.1 + scr * 0.25, 0.25, 70);
  }

  /* ---------------- giriş ---------------- */
  function enter(o) {
    Input.take('drift'); S.pts = S.chain = S.chainT = S.be = S.bd = S.cut2 = S.espT = 0; S.mult = 1; p.set(o.x, o.y, o.z); const g = City.floorAt(o.x, o.z, o.y + 1); if (p.y < g + CG + 0.1) p.y = g + CG + 0.25; e.set(0, o.yaw, 0); q.setFromEuler(e); basis(); const sp = Math.min(95, Math.hypot(o.vx, o.vz)); v.set(o.vx, clamp(o.vy, -60, 20), o.vz); if (sp > 3 && v.dot(F) < 0) v.set(0, v.y, 0); w.set(0, 0, 0);
    S.gear = clamp(1 + Math.floor(sp / 14), 1, 7); S.manual = false; S.rpm = 3000; S.thr = 0; S.st = 0; S.ang = 0; S.airT = 0; S.fallV = 0; S.driftT = 0; S.bp = S.absK = S.wait = S.pk = S.em = 0; S.arm = false; S.turret = o.yaw; for (const k of W) { k.gs = null; k.om = sp / R; k.comp = 0.05; k.sk.on = false; } out(); Player.muzzle = gun;
  }
  let side = 1;
  function gun(kind, sd, outv) { const c = Math.cos(S.tp), fx = -Math.sin(S.turret) * c, fy = Math.sin(S.tp), fz = -Math.cos(S.turret) * c; outv.set(0, P0.roof[0] + 0.18 - CG + P0.ride, P0.roof[1]).applyQuaternion(q).add(p); const k = kind === 'gun' ? 0.11 : 0.26; side = sd; outv.x += Math.cos(S.turret) * k * sd + fx * 0.85; outv.y += fy * 0.85; outv.z += -Math.sin(S.turret) * k * sd + fz * 0.85; return outv; }

  /* ---------------- görünüm ---------------- */
  function build(g) {
    grp = g; const H = Govde.hull('hero'); mat = Veh.material({ local: true, wrap: true }); body = new THREE.Mesh(H.body, mat); body.castShadow = body.receiveShadow = true; g.add(body);
    glassMesh = new THREE.Mesh(H.glass, Veh.glassMat({ local: true, opacity: 0.5 })); glassMesh.renderOrder = 4; g.add(glassMesh);
    const gl = Govde.rim('hero', 0, 0), gr = gl; for (let i = 0; i < 4; i++) { const m = new THREE.Group(), r = new THREE.Mesh(gl, mat); r.castShadow = r.receiveShadow = true; m.add(r); m.userData.r = r; const cal = new GeoBuilder(true); mt(cal, 0.4, 0.2, () => cal.box(-0.035, 0.02, 0.12, 0.05, 0.16, 0.225, C.red, 0, true)); const cm = new THREE.Mesh(cal.build(false), mat); m.add(cm); if (i % 2 === 0) { r.rotation.y = 0; m.scale.x = -1; } g.add(m); wheels.push(m); } void gr;
    const tg = new GeoBuilder(true); mt(tg, 0.4, 0.7, () => { tg.add(new THREE.CylinderGeometry(0.16, 0.19, 0.1, 18), mat4(0, 0, 0), C.gun); bx(tg, -0.13, 0.05, -0.18, 0.13, 0.2, 0.24, C.gun, 0, true); for (const x of [-0.11, 0.11]) { Prim.tube(tg, x, 0.13, -0.5, 0.024, 0.03, 0.75, 10, C.dark); Prim.tube(tg, x, 0.13, -0.86, 0.034, 0.034, 0.09, 10, C.black); } }); turret = new THREE.Mesh(tg.build(false), mat); turret.castShadow = true; g.add(turret);
    fire = Veh.flame(Veh.PIPES, 0.052, 1.35); g.add(fire.mesh); const wing = new THREE.Mesh(Govde.wing('hero', 1), mat), tubes = new THREE.Mesh(Govde.tubes('hero'), mat), glow = Look.glowMesh(), shade = Look.shadeMesh(); wing.castShadow = wing.receiveShadow = true; g.add(wing, tubes, shade, glow);
    P0 = { mat, body, glass: glassMesh, shell: null, rims: wheels.map(m => m.userData.r), wing, tubes, glow, shade, fire, tex: null, ride: 0, dr: 0 }; cabin(H); Look.apply(1);
  }
  /* Seçilen görünümü giyer: gövde, kanat, jant, neon; koltuk, namlu ve aynalar gövdeye göre yer değiştirir */
  function wear(v, tex) { Look.car(P0, v, tex); room.position.set(0, P0.seat[0], P0.seat[1]); mirs.forEach((k, i) => k.position.set((i ? 1 : -1) * P0.mir[0], P0.mir[1], P0.mir[2])); if (Player.form === 1) inside(Player.cam === 1); }
  /* Kabin: gösterge paneli, koltuklar, direksiyon, ekran, aynalar */
  function cabin(H) {
    cab = new THREE.Group(); room = new THREE.Group(); cab.add(room); matIn = Veh.material({ inside: true, two: true }); const shell = P0.shell = new THREE.Mesh(H.inn, matIn); shell.receiveShadow = true; cab.add(shell); const g = new GeoBuilder(true), L = C.leather, D = C.plastic;
    mt(g, 0.95, 0, () => { g.box(-0.82, 0.2, -0.98, 0.82, 0.24, 1.0, C.black); g.box(-0.72, 0.24, 0.72, 0.72, 0.98, 0.78, L, 0, true); });
    mt(g, 0.72, 0.02, () => {
      g.prism([[-0.8, -1.05], [0.8, -1.05], [0.8, -0.62], [0.55, -0.52], [-0.55, -0.52], [-0.8, -0.62]], 0.72, 0.8, D); g.prism([[-0.8, -0.98], [0.8, -0.98], [0.78, -0.66], [-0.78, -0.66]], 0.45, 0.72, C.black);
      g.box(-0.545, 0.735, -0.62, -0.175, 0.884, -0.518, D, 0, true); g.box(-0.56, 0.882, -0.64, -0.16, 0.896, -0.47, C.black, 0, true);                 // gösterge kutusu ve siperi
      g.box(-0.13, 0.24, -0.7, 0.13, 0.56, 0.62, D); g.box(-0.1, 0.56, -0.55, 0.1, 0.575, 0.1, C.carbon);
      for (const s of [-1, 1]) { g.box(s * 0.8 - 0.05, 0.3, -0.95, s * 0.8 + 0.05, 0.8, 0.85, L, 0, true); g.box(s * 0.74 - 0.05, 0.52, -0.35, s * 0.74 + 0.05, 0.6, 0.35, C.dark, 0, true); }
      for (const s of [-1, 1]) { const x = s * 0.4; g.box(x - 0.24, 0.24, -0.1, x + 0.24, 0.42, 0.46, L, 0, true); g.prism([[x - 0.24, 0.42], [x + 0.24, 0.42], [x + 0.2, 0.62], [x - 0.2, 0.62]], 0.4, 1.0, L); g.box(x - 0.12, 0.98, 0.5, x + 0.12, 1.14, 0.6, L, 0, true); for (const q2 of [-1, 1]) { g.box(x + q2 * 0.25 - 0.04, 0.4, 0.1, x + q2 * 0.25 + 0.04, 0.82, 0.55, C.black, 0, true); g.box(x + q2 * 0.13 - 0.012, 0.424, -0.05, x + q2 * 0.13 + 0.012, 0.428, 0.42, C.orange, 0, true); } }
    });
    mt(g, 0.35, 0.6, () => { for (const x of [-0.72, 0.72, -0.05, 0.05]) { g.add(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 16), mat4(x, 0.755, -0.53, RX, 0, 0), C.alu); g.add(new THREE.CylinderGeometry(0.028, 0.028, 0.022, 16), mat4(x, 0.755, -0.53, RX, 0, 0), C.black); } g.add(new THREE.CylinderGeometry(0.018, 0.024, 0.1, 12), mat4(0, 0.62, -0.18), C.alu); ball(g, 0, 0.68, -0.18, 0.026, C.black, 0, 1, 1, 1, 12, 8); });
    mt(g, 0.4, 0.2, () => { g.box(-0.125, 1.135, -0.335, 0.125, 1.2, -0.31, C.black, 0, true); g.box(-0.008, 1.19, -0.35, 0.008, 1.25, -0.33, C.black, 0, true); }); const m = new THREE.Mesh(g.build(false), matIn); m.receiveShadow = true; room.add(m);
    /* iç ayna görüntünün ortasını, dış aynalar kenarlarını gösterir */
    mirM = Gfx.mirrorMat(); { const c = new THREE.Mesh(Gfx.mirrorUV(new THREE.PlaneGeometry(0.236, 0.053), 0.2, 0.8, 0.22, 0.78), mirM); c.position.set(0, 1.1675, -0.3085); room.add(c); }
    dash = new Dash(512, 192); const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.33, 0.124), dash.mat); scr.position.set(-0.36, 0.812, -0.502); scr.rotation.x = -0.2; room.add(scr);
    { const hb = new GeoBuilder(true); mt(hb, 0.5, 0.1, () => hb.box(-0.085, 0.665, -0.53, 0.145, 0.895, -0.488, C.black, 0, true)); room.add(new THREE.Mesh(hb.build(false), matIn)); }
    dash.mid = new Dash(256, 256); const sc2 = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), dash.mid.mat); sc2.position.set(0.03, 0.78, -0.478); sc2.rotation.x = -0.22; room.add(sc2);
    /* direksiyon simidi */
    const wg = new GeoBuilder(true); mt(wg, 0.6, 0.05, () => { wg.add(new THREE.TorusGeometry(0.168, 0.0165, 14, 56), null, C.black); for (const a0 of [0.35, Math.PI - 0.35]) wg.add(new THREE.TorusGeometry(0.168, 0.0185, 14, 14, 0.5), mat4(0, 0, 0, 0, 0, a0 - 0.25), L); wg.box(-0.055, -0.05, -0.012, 0.055, 0.045, 0.016, C.plastic, 0, true); });
    mt(wg, 0.3, 0.7, () => { for (const s of [-1, 1]) { beam(wg, s * 0.05, 0.005, 0, s * 0.158, 0.02, 0, 0.022, C.gun); wg.prism([[s * 0.095, 0], [s * 0.15, 0], [s * 0.156, 0.006], [s * 0.095, 0.006]], -0.045, 0.012, C.carbon, mat4(0, 0, -0.04)); } beam(wg, 0, -0.04, 0, 0, -0.16, 0, 0.024, C.gun); wg.add(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 18), mat4(0, 0, 0.018, RX, 0, 0), C.orange); wg.box(-0.008, 0.156, -0.004, 0.008, 0.19, 0.02, C.orange, 0, true); });
    sw = new THREE.Group(); const wm = new THREE.Mesh(wg.build(false), matIn); wm.receiveShadow = true; sw.add(wm); sw.position.set(-0.36, 0.735, -0.43); sw.rotation.x = -0.38; room.add(sw); sw.userData.w = wm; bead = Veh.charm(matIn, 0.05); bead.position.set(0, 1.136, -0.318); room.add(bead); cab.visible = false; grp.add(cab);
    for (const s of [-1, 1]) { const h = H.belt(-0.62), k = new THREE.Mesh(Gfx.mirrorUV(new THREE.PlaneGeometry(0.168, 0.086), s < 0 ? 0 : 0.7, s < 0 ? 0.3 : 1, 0.12, 0.88), mirM); k.position.set(s * 1.08, h + 0.17, -0.6298); mirs.push(k); grp.add(k); }
  }

  let light = null;
  function pose(time, dt) {
    if (light !== Gfx.lite) { light = Gfx.lite; Look.film(P0); inside(Player.cam === 1 && Player.form === 1); }      // kalite değişti: kabin ve cam
    if (Tune.on) fire.set(dt, Tune.demo ? 1 : 0, 0);      // modifiye ekranında seçilen alev kısa süre yanar
    grp.position.copy(p).addScaledVector(U, P0.ride - CG); grp.quaternion.copy(q); const L = mat.userData.L, on = lightsOn(), br = S.brk > 0.08 && Player.alive;
    L.uLite.value.set(on ? 1 : 0.12, (on ? 0.35 : 0.08) + (br ? (S.em > 0 ? (Math.sin(time * 34) > -0.2 ? 1.7 : 0.25) : 1.2) : 0), S.gear < 0 ? 1 : 0, 0); L.uHeat.value = 1.5 * Math.pow(clamp((S.ht - 0.16) / 0.75, 0, 1), 1.6);      // sert frende lambalar çakar, diskler kızarır
    for (let i = 0; i < 4; i++) { const o = W[i], m = wheels[i]; m.position.set(o.x * 1.0, clamp(CG + 0.1 - (o.on ? o.len - R : L0 + 0.02), 0.24, 0.52) - P0.ride + P0.dr, o.z); m.rotation.y = o.front ? -S.ang : 0; m.userData.r.rotation.x = -o.ang % TAU; }
    e.setFromQuaternion(q); const yaw = Math.atan2(-F.x, -F.z); turret.position.set(0, P0.roof[0], P0.roof[1]); { let up = 0; for (const o of W) up += clamp(o.len - 0.57, 0, 3) / 4; Look.shine(P0, time, up + P0.ride); } turret.rotation.set(S.tp, S.turret - yaw, 0, 'YXZ'); turret.visible = Player.cam !== 1;
    const hl = on && Player.alive && Player.form === 1; if (hl) { a.set(0, 0.62 - CG, -2.35).applyQuaternion(q).add(p); Gfx.headlight(a.x, a.y, a.z, F.x, F.y - 0.04, F.z, lerp(0.45, 2.6, clamp(Sky.st.night * 1.6, 0, 1))); } else Gfx.headlight(0, 0, 0, 0, 0, -1, 0);
    if (Player.cam === 1) { sw.userData.w.rotation.z = -clamp(Input.dev === 'wheel' ? (Pads.S.turn || 0) * 7.85 : S.st * 2.4 + (S.ang - S.st * 0.1) * 1.2, -7.85, 7.85); dash.car(S, v.length() * 3.6, Player.fuel / Player.tank, S.manual, time); a.set(0, -9.81, 0); bead.swing(a.dot(Rt) - S.gx * 0.8, a.dot(U) - clamp(S.bump * 0.12, -5, 5), -a.dot(F) + S.gz * 0.8, dt); }
    if (Player.cam === 1) { const M = Gfx.mir; a.set(0, 1.12, 1.35).applyQuaternion(q).add(grp.position); M.on = true; M.x = a.x; M.y = a.y; M.z = a.z; M.q.copy(q).multiply(mq); M.hide.length = 0; M.hide.push(cab, glassMesh); }
  }
  function inside(on) { cab.visible = on || !Gfx.lite; glassMesh.material.opacity = on ? 0.06 : P0.glassK; }

  /* ---------------- kamera ---------------- */
  let cy = 0, lx = 0, ly = 0, hx = 0, hy = 0, hz = 0;
  function cam(dt) {
    const c = Gfx.camera, sp = v.length(), l = Input.glance(), back = Input.held('back'); lx = damp(lx, back ? Math.PI : -l.x * 2.6, 7, dt); ly = damp(ly, l.y * 0.6, 6, dt); outsideOK();
    if (Player.cam === 2) { t1.set(0, 1.34 - CG + P0.seat[0], -0.6 + P0.seat[1]).applyQuaternion(q).add(p); c.position.copy(t1); c.up.copy(U); t2.copy(F).multiplyScalar(Math.cos(lx)).addScaledVector(Rt, -Math.sin(lx)).multiplyScalar(20).add(t1); c.lookAt(t2); Forms.rig.fov(dt, 66 + clamp(sp * 0.16, 0, 14)); return; }
    S.cv = damp(S.cv || 0.55, S.dm ? 1.9 : 0.55, 3, dt); const kv = S.cv / Math.max(sp, 1), vy = sp > 4 && S.gear >= 0 ? Math.atan2(-(v.x * kv + F.x), -(v.z * kv + F.z)) : Math.atan2(-F.x, -F.z), up = U.y > 0; cy = Forms.wrap(cy + Forms.wrap((up ? vy : cy) - cy) * (1 - Math.exp(-(4.4 + sp * 0.03) * dt))); const yaw = cy + lx, d = 6.0 + clamp(sp * 0.012, 0, 0.9) + (Player.boosting ? 0.5 : 0) + clamp(S.gz * 0.045, -0.75, 0.35);      // frende kamera arabaya yaklaşır ve hafif eğilir
   
    Forms.rig.yaw = yaw; Forms.rig.pitch = damp(Forms.rig.pitch, 0.145 + ly + (S.ground === 0 ? 0.08 : 0) + clamp(-S.gz * 0.0028, 0, 0.045), 6, dt); hy = damp(hy, p.y, S.ground ? 14 : 9, dt); if (Math.abs(hy - p.y) > 2.5) hy = p.y + Math.sign(hy - p.y) * 2.5; Forms.rig.place(dt, p.x, hy + 1.12 + P0.seat[0] * 0.55, p.z, d + P0.seat[0] * 0.8, 0, 40); Forms.rig.fov(dt, 60 + clamp(sp * 0.2, 0, 17) + (Player.boosting ? 7 : 0));
    const j = clamp((sp - 45) / 60, 0, 1) * 0.018; c.position.x += (Math.random() - 0.5) * j; c.position.y += (Math.random() - 0.5) * j;
  }
  function outsideOK() { /* dış görüşte kafa konumu sıfırlanır */ hx = hz = 0; }
  function eye(dt) {
    const c = Gfx.camera, l = Input.touch ? Input.glance() : Input.look(), back = Input.held('back'), sp = v.length(); const m = Input.pad || Input.touch ? 1 : 0.55; lx = damp(lx, back ? 2.6 : -l.x * 1.5 * m + S.ang * 0.35, 6, dt); ly = damp(ly, l.y * 0.5 * m, 6, dt); hx = damp(hx, clamp(-S.gx * 0.006, -0.07, 0.07), 7, dt); hz = damp(hz, clamp(S.gz * 0.0055, -0.07, 0.1), 7, dt);
    const by = clamp(-S.bump * 0.0012, -0.025, 0.025); t1.set(-0.36 + hx, 1.0 - CG + by + P0.seat[0] + P0.ride, 0.13 + hz + P0.seat[1]).applyQuaternion(q).add(p); c.position.copy(t1); e.set(ly - 0.045 + clamp(-S.gz * 0.0016, -0.03, 0.03), lx, clamp(-S.gx * 0.0022, -0.04, 0.04)); dq.setFromEuler(e); c.quaternion.copy(q).multiply(dq); c.up.copy(U); Forms.rig.fov(dt, 68 + clamp(sp * 0.1, 0, 8)); Forms.rig.yaw = Math.atan2(-F.x, -F.z); cy = Forms.rig.yaw;
  }

  const O = { build, wear, enter, step, mode, cam, eye, pose, inside, S, W, get ready() { return !!mat; }, parts: () => ({ fire: fire.mesh, mat, grp, glassMesh, wheels, turret, mirM, cab, CG, W, P: P0 }), size: 1, camD: 6, spaceFire: false, fuelName: 'Nitro', names: ['TOP', 'ROKET', 'FÜZE', ''], hint: 'W/S gaz ve fren · A/D direksiyon · Boşluk el freni · X drift modu · Shift nitro · Sol tık ateş · C iç kamera · 1-9 makine',
    gauge(k) { if (!Input.touch) k.pedals(S.thr, S.bp, S.absK, Input.pad, S.pk > 0.15 || (S.wait > 0 && S.gear > 0)); if (Player.cam !== 1) k.dial(Math.round(v.length() * 3.6), 'km/sa', S.rpm / RED, S.gear < 0 ? 'R' : S.gear === 0 ? 'N' : String(S.gear)); }, cube: 0.17, restY: 0.511, show() { for (const o of W) { o.on = true; o.len = 0.611; } }, v, w, q, p, F, get gearTxt() { return S.gear < 0 ? 'R' : S.gear === 0 ? 'N' : String(S.gear); }, get rpmK() { return S.rpm / RED; }, leave() { Sfx.motor(null); Sfx.tyres(0, 0); Gfx.fx.blur = 0; Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Ffb.relax(); } };
  Forms.add('car', O); return O;
})();
