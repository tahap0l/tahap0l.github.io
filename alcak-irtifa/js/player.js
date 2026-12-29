'use strict';
/* Oyuncu uçağı: uçuş modeli, kalkış ve iniş, otomatik pilot, silahlar, kilitlenme, kamera */

const Player = (() => {
  const pos = new THREE.Vector3(0, 200, 0), quat = new THREE.Quaternion();
  const fwd = new THREE.Vector3(0, 0, -1), up = new THREE.Vector3(0, 1, 0), right = new THREE.Vector3(1, 0, 0);
  const camF = new THREE.Vector3(0, 0, -1), camU = new THREE.Vector3(0, 1, 0);
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _r = new THREE.Vector3(), _n = new THREE.Vector3();
  const _R = new THREE.Vector3(), _U = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0), AZ = new THREE.Vector3(0, 0, 1);
  const ctl = { p: 0, r: 0, y: 0, mx: 0, my: 0 };          // p, r, y: tuş/çubuk; mx, my: fareden gelen dönüş isteği (-1..1)
  const pose = { pitch: 0, roll: 0, yaw: 0, flap: 0, brake: 0, gear: 0, boost: 0, time: 0, ms: 0, bm: 0, rk: 0, idle: false };
  const BULLET_V = 640, GEAR = Jet.GEAR_H, GUN_CONE = 0.2;  // GUN_CONE: topların burundan sapabildiği açı (radyan)
  const APP_V = 56, GLIDE = 0.1;                            // yaklaşma hızı (m/sn) ve süzülme eğimi
  let mesh = null, gunCd = 0, gunSide = 1, rkCd = 0, rkSide = 1, msCd = 0, bmCd = 0, sinceHit = 9, crashCd = 0;
  let boostLock = false, deadT = 0, deadSent = false, lockBeep = 0, shakeAmt = 0, boostK = 0, menuA = 0.6, trailAcc = 0, sndT = 0, noteT = 0;
  let engage = 0, groundK = 0, tkDir = -1, tkT = 0, leftBase = true, sortieT = 0, svcT = 0, svcTick = 0, landScore = 0, orbit = 0, brakeK = 0;
  const ap = { dir: 1, stage: 0 };

  const P = {
    x: 0, y: 200, z: 0, fx: 0, fy: 0, fz: -1, vx: 0, vy: 0, vz: 0,
    alive: true, safe: false, lowAlt: false, cloud: 0, hidden: false, inv: 0,
    /* phase: 'fly' uçuş, 'takeoff' kalkış koşusu, 'roll' iniş sonrası koşu, 'parked' pistte durdu */
    phase: 'fly', approach: false, appDir: 1, appS: 0, auto: false, gear: 0, gearDown: false, flap: 0, zone: false,
    speed: 68, hp: 100, maxHp: 100, fuel: 4, tank: 4, agl: 200, heading: 0, pitchDeg: 0, rollDeg: 0,
    boosting: false, braking: false, warn: '', cam: 0,
    rk: 0, rkMax: 0, rkT: 0, ms: 0, msMax: 0, msT: 0, bm: 0, bmMax: 0, bmT: 0,
    lockTarget: null, lockProg: 0, locked: false, aimTarget: null,
    /* nişan: yön ve dünyadaki nokta (fareyle uçarken imlecin gösterdiği yer) */
    ax: 0, ay: 0, az: -1, aimD: 600, aimPx: 0, aimPy: 0, aimPz: 0, aimFree: false,
    ccip: { x: 0, y: 0, z: 0, valid: false }, dmgT: 0, dmgAng: 0, hurtFlash: 0, gunFlash: 0,
    form: 0, F: null, hitR2: 13, rayX: 0, rayY: 0, rayZ: -1, invHit: false, atBase: false,      // form: 0 jet, 1.. diğer makineler (forms.js)
    pos, quat, fwd, up, right
  };

  function basis() {
    fwd.set(0, 0, -1).applyQuaternion(quat); up.set(0, 1, 0).applyQuaternion(quat); right.set(1, 0, 0).applyQuaternion(quat);
  }
  function sync() {
    P.x = pos.x; P.y = pos.y; P.z = pos.z; P.fx = fwd.x; P.fy = fwd.y; P.fz = fwd.z;
    P.vx = fwd.x * P.speed; P.vy = fwd.y * P.speed; P.vz = fwd.z * P.speed;
    P.agl = pos.y - City.groundY(pos.x, pos.z);
    P.lowAlt = P.alive && P.agl < LOW_ALT && Math.abs(pos.x) < CITY_HALF && pos.z > -CITY_HALF && pos.z < CITY_HALF + 250;
    P.heading = (Math.atan2(fwd.x, -fwd.z) / DEG + 360) % 360;
    P.pitchDeg = Math.asin(clamp(fwd.y, -1, 1)) / DEG;
    P.rollDeg = Math.atan2(-right.y, up.y) / DEG;
  }
  function wrapA(a) { a %= TAU; return a > Math.PI ? a - TAU : (a < -Math.PI ? a + TAU : a); }
  /* burnu verilen yöne doğru en çok "ang" radyan çevirir */
  function nudge(tx, ty, tz, ang) {
    _v.set(fwd.y * tz - fwd.z * ty, fwd.z * tx - fwd.x * tz, fwd.x * ty - fwd.y * tx);
    const l = _v.length();
    if (l < 1e-4) return;
    _q.setFromAxisAngle(_v.multiplyScalar(1 / l), ang);
    quat.premultiply(_q);
  }

  function init() {
    if (mesh) return;
    Models.build();
    mesh = Jet.make();
    Gfx.scene.add(mesh);
  }

  function loadout() {
    const eng = Save.stat('engine'), arm = Save.stat('armor'), r = Save.stat('rocket'), m = Save.stat('missile'), b = Save.stat('bomb');
    P.maxHp = P.hp = arm.hp; P.tank = P.fuel = eng.tank; P.speed = eng.cruise;
    P.rkMax = P.rk = r ? r.cap : 0; P.msMax = P.ms = m ? m.cap : 0; P.bmMax = P.bm = b ? b.cap : 0;
    P.rkT = 0; P.msT = 0; P.bmT = 0;
  }

  /* Uçağı pistin güney başına, kalkış yönünde (kuzey) dizer */
  function lineUp() {
    pos.set(BASE.x, GEAR, BASE.z1 - 62);
    _e.set(0, 0, 0); quat.setFromEuler(_e); basis();
    P.phase = 'takeoff'; P.speed = 0; P.gear = 1; P.gearDown = true; P.flap = 1; P.approach = false; P.auto = false; P.inv = 0; P.safe = true; P.warn = '';
    tkDir = -1; tkT = 0; leftBase = false; engage = 0; groundK = 1; boostK = 0; brakeK = 0;
    ctl.p = ctl.r = ctl.y = ctl.mx = ctl.my = 0;
    camF.copy(fwd); camU.set(0, 1, 0);
    Input.rest();
    sync(); aimAt();
  }

  function spawn() {
    init(); Forms.hide(); P.form = 0; P.F = Forms.LIST[0]; Input.spaceFire = true; P.cam = 0; P.hitR2 = 13; loadout(); lineUp();
    P.alive = true; P.lockTarget = null; P.lockProg = 0; P.locked = false; P.aimTarget = null;
    P.dmgT = 0; P.hurtFlash = 0; P.ccip.valid = false;
    gunCd = 0; rkCd = 0; msCd = 0; bmCd = 0; sinceHit = 9; crashCd = 0; boostLock = false; deadT = 0; deadSent = false; shakeAmt = 0; sortieT = 0; landScore = 0;
    mesh.visible = true;
    Gfx.camera.fov = 62; Gfx.camera.updateProjectionMatrix();
    sync();
    camera(0.016);
  }

  function shake(k) { shakeAmt = Math.min(2, Math.max(shakeAmt, k)); Ffb.jolt(k); }

  function damage(dmg, sx, sy, sz) {
    if (!P.alive || P.inv > 0 || !(dmg > 0) || Events.noDamage() || World.gentle) return; dmg *= Events.soft(); if (P.safeDeep && sy > WATER_Y - 1) return; if (P.form) dmg *= Forms.impl[P.form].armor || 1; if (P.auto) dmg *= 0.35;                    // otomatik inişte uçak düz ve yavaş uçar: haksız ölüm olmasın
    P.hp -= dmg / Fleet.spec(P.form).armor; sinceHit = 0; P.hurtFlash = 1;
    shake(0.45);
    const dx = sx - pos.x, dz = sz - pos.z;
    P.dmgAng = Math.atan2(dx * right.x + dz * right.z, dx * fwd.x + dz * fwd.z); P.dmgT = 1.3;
    Sfx.playerHit();
    if (P.hp <= 0) die();
  }

  function die() {
    if (!P.alive) return;
    P.alive = false; P.hp = 0; P.safe = false; P.lowAlt = false; P.lockTarget = null; P.locked = false; P.aimTarget = null; P.ccip.valid = false; P.approach = false; P.auto = false; P.phase = 'fly';
    deadT = 0; deadSent = false;
    mesh.visible = false; if (P.form) { Forms.hide(); Sfx.motor(null); Sfx.tyres(0, 0); Gfx.headlight(0, 0, 0, 0, 0, -1, 0); Gfx.fx.blur = 0; }
    Fx.explosion(pos.x, pos.y, pos.z, 3.6);
    Fx.debris(pos.x, pos.y, pos.z, 16, 36, [0.6, 0.62, 0.66], 1.2);
    Fx.smokeColumn(pos.x, Math.max(1, City.groundY(pos.x, pos.z) + 1), pos.z, 10, 1.4);
    Sfx.crash(); Sfx.engine(false, 0, false);
    shake(2); if (Online.on) Online.died();
  }

  function crash(b, e, why) {
    if (crashCd > 0) return;
    if (Events.race && Race.R.kind === 'mix') { crashCd = 1.2; Fx.explosion(pos.x, pos.y, pos.z, 1.6); Sfx.crash(); shake(1.2); Race.respawn(); return; }
    crashCd = 0.7;
    Fx.explosion(pos.x, pos.y, pos.z, 2.4);
    Fx.debris(pos.x, pos.y, pos.z, 8, 30, [0.6, 0.62, 0.66], 0.9);
    Sfx.crash(); shake(1.6);
    if (b) World.hurtBuilding(b, 180);
    if (e) World.hurt(e, 220);
    const soft = World.gentle; if (!soft) { P.hp -= Math.max(38, P.maxHp * 0.42); sinceHit = 0; P.hurtFlash = 1; if (P.hp <= 0) { die(); return; } }
    /* kurtarma: aynı yönde, güvenli irtifada devam */
    const hdg = Math.atan2(-fwd.x, -fwd.z);
    pos.y = Math.max(City.maxRoofAround(pos.x, pos.z, 220) + 70, 150);
    _e.set(0.06, hdg, 0); quat.setFromEuler(_e);
    basis();
    P.phase = 'fly'; P.approach = false; P.auto = false; P.gearDown = false;
    P.speed = Save.stat('engine').cruise; P.inv = 3; P.invHit = true;
    ctl.p = 0; ctl.r = 0; ctl.y = 0; ctl.mx = 0; ctl.my = 0;
    camF.copy(fwd); camU.set(0, 1, 0);
    Hud.banner(why || 'ÇARPIŞMA', soft ? 'Hasar yok, uçmaya devam' : 'Gövde ağır hasar aldı — irtifa geri kazanıldı', 'warn');
  }

  function muzzle(lx, ly, lz) { return _v.set(lx, ly, lz).applyQuaternion(quat).add(pos); }
  function note(text) { if (noteT <= 0) { noteT = 2.5; Hud.banner(text, 'Hangardan ya da üste inince alınabilir', 'info'); Sfx.deny(); } }

  /* ---------------- nişan ---------------- */
  /* İmlecin gösterdiği yön: kameradan geçen ışın _r'ye yazılır */
  function cursorRay() {
    const cam = Gfx.camera, c = Input.cur;
    _r.set(c.x, c.y, 0.5).unproject(cam).sub(cam.position).normalize();
    return cam.position;
  }
  function mouseLive() { return Input.enabled && Input.mouse && Input.cur.live; }

  /* Toplar fareyle uçarken imlecin altındaki noktaya, yoksa burnun gösterdiği yöne atar */
  function aimAt() {
    let dx = fwd.x, dy = fwd.y, dz = fwd.z, D = 600;
    P.aimFree = false;
    if (P.phase === 'fly' && mouseLive()) {
      const o = cursorRay(), ox = o.x, oy = o.y, oz = o.z;
      let t = 700, bestA = 0.03;
      const list = World.ents;
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (!e.alive || e.pal) continue;
        const ex = e.x - ox, ey = World.aimY(e) - oy, ez = e.z - oz, d = Math.hypot(ex, ey, ez), al = ex * _r.x + ey * _r.y + ez * _r.z;
        if (d > 1100 || al < 40) continue;
        const a = Math.acos(clamp(al / d, -1, 1)) - Math.min(0.05, e.r / d);
        if (a < bestA) { bestA = a; t = al; }
      }
      if (bestA >= 0.03) {
        if (City.segmentHit(ox + _r.x * 30, oy + _r.y * 30, oz + _r.z * 30, ox + _r.x * 900, oy + _r.y * 900, oz + _r.z * 900)) t = 30 + City.hit.t * 870;
        if (_r.y < -0.02) t = Math.min(t, Math.max(60, (oy - City.groundY(pos.x, pos.z)) / -_r.y));
      }
      dx = ox + _r.x * t - pos.x; dy = oy + _r.y * t - pos.y; dz = oz + _r.z * t - pos.z;
      D = Math.hypot(dx, dy, dz) || 1; dx /= D; dy /= D; dz /= D;
      const c = clamp(dx * fwd.x + dy * fwd.y + dz * fwd.z, -1, 1), ang = Math.acos(c);
      if (ang > GUN_CONE) {                                  // koninin dışında: burundan en çok GUN_CONE kadar sapar
        const s = Math.sin(ang) || 1, a = Math.sin(ang - GUN_CONE) / s, b = Math.sin(GUN_CONE) / s;
        if (c > -0.98) { dx = fwd.x * a + dx * b; dy = fwd.y * a + dy * b; dz = fwd.z * a + dz * b; } else { dx = fwd.x; dy = fwd.y; dz = fwd.z; }
        D = 600; P.aimFree = true;
      }
      D = clamp(D, 90, 900);
    }
    P.ax = dx; P.ay = dy; P.az = dz; P.aimD = D;
    P.aimPx = pos.x + dx * D; P.aimPy = pos.y + dy * D; P.aimPz = pos.z + dz * D;
  }

  /* Nişan yardımı ve füze kilidi için adayları bulur */
  function acquire(dt) {
    const mst = Save.stat('missile');
    const list = World.ents;
    let best = null, bestCos = 0.9982, cand = null, candCos = 0.9744;
    const range = mst ? mst.range : 0, cur = P.lockTarget, ax = P.ax, ay = P.ay, az = P.az;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive || e.pal) continue;
      const dx = e.x - pos.x, dy = World.aimY(e) - pos.y, dz = e.z - pos.z;
      const d = Math.hypot(dx, dy, dz);
      if (d < 20 || d > 1500) continue;
      if (d < 740) {
        /* hedefin kendisine de, varacağı noktaya da nişan alınabilir: hangisi daha yakınsa */
        const t = d / BULLET_V;
        const lx = dx + e.vx * t, ly = dy + e.vy * t, lz = dz + e.vz * t, ll = Math.hypot(lx, ly, lz) || 1;
        const c = Math.max((lx * ax + ly * ay + lz * az) / ll, (dx * ax + dy * ay + dz * az) / d);
        if (c > bestCos) { bestCos = c; best = e; }
      }
      if (d < range) {
        const c = (dx * ax + dy * ay + dz * az) / d + (e === cur ? 0.012 : 0);
        if (c > candCos) { candCos = c; cand = e; }
      }
    }
    P.aimTarget = best;
    if (!mst || P.ms <= 0) { P.lockTarget = null; P.lockProg = 0; P.locked = false; return; }
    if (cand !== P.lockTarget) { P.lockTarget = cand; P.lockProg = 0; P.locked = false; lockBeep = 0; }
    if (cand && !P.locked) {
      P.lockProg += dt / 0.85; lockBeep -= dt;
      if (lockBeep <= 0) { Sfx.lock(false); lockBeep = 0.2; }
      if (P.lockProg >= 1) { P.lockProg = 1; P.locked = true; Sfx.lock(true); }
    }
  }
  function dropLock() { P.lockTarget = null; P.lockProg = 0; P.locked = false; P.aimTarget = null; P.ccip.valid = false; }

  /* Diğer makinelerin ortak silahları. Namlu yeri: P.muzzle(tür, yan, çıktı). o.gun/rocket/missile === false ise o silah makinenin kendi kodundadır */
  const _mz = new THREE.Vector3();
  function arms(dt, o) {
    o = o || {}; const g = Save.stat('gun'), rs = Save.stat('rocket'), ms = Save.stat('missile'), bs = Save.stat('bomb'); gunCd -= dt; rkCd -= dt; msCd -= dt;
    if (rs) { if (P.rk < P.rkMax) { P.rkT += dt; if (P.rkT >= rs.reload) { P.rkT = 0; P.rk++; } } else P.rkT = 0; } if (ms) { if (P.ms < P.msMax) { P.msT += dt; if (P.msT >= ms.reload) { P.msT = 0; P.ms++; } } else P.msT = 0; } if (bs) { if (P.bm < P.bmMax) { P.bmT += dt; if (P.bmT >= bs.reload) { P.bmT = 0; P.bm++; } } else P.bmT = 0; }
    if (o.gun !== false) {
      if (Input.held('fire')) {
        let n = 0; const rate = g.rate * (o.rate || 1), V = o.speed || BULLET_V;
        while (gunCd <= 0 && n < 4) {
          gunCd += 1 / rate; n++; gunSide = -gunSide; const m = P.muzzle('gun', gunSide, _mz); let dx = P.aimPx - m.x, dy = P.aimPy - m.y, dz = P.aimPz - m.z; const t = P.aimTarget;
          if (t && t.alive) { const ty = World.aimY(t), tt = Math.hypot(t.x - m.x, ty - m.y, t.z - m.z) / V; dx = t.x + t.vx * tt - m.x; dy = ty + t.vy * tt - m.y; dz = t.z + t.vz * tt - m.z; }
          const l = Math.hypot(dx, dy, dz) || 1, sp = o.spread || 0.006; dx = dx / l + (Math.random() - 0.5) * sp; dy = dy / l + (Math.random() - 0.5) * sp; dz = dz / l + (Math.random() - 0.5) * sp;
          if (o.shot) o.shot(m, dx, dy, dz, V, g.dmg * (o.dmg || 1)); else World.fireBullet(m.x + dx, m.y + dy, m.z + dz, dx, dy, dz, V, g.dmg * (o.dmg || 1)); Fx.muzzle(m.x, m.y, m.z, dx, dy, dz, o.flash || 1);
        }
        if (n) { (o.snd || Sfx.gun)(); P.gunFlash = 1; Ffb.gun(o.kick || 0.22); }
      } else if (gunCd < 0) gunCd = 0;
    }
    if (o.rocket !== false) {
      if (rs) { if (Input.held('rocket') && rkCd <= 0) { if (P.rk > 0) { rkCd = 0.17; P.rk--; rkSide = -rkSide; const m = P.muzzle('rocket', rkSide, _mz); _v2.set(P.aimPx, P.aimPy, P.aimPz).sub(m).normalize(); World.fireRocket(m.x, m.y, m.z, _v2.x, _v2.y, _v2.z, 40 + P.speed * 0.5, rs); Sfx.rocket(); Ffb.gun(0.6); } else if (Input.take('rocket')) Sfx.deny(); } }
      else if (Input.take('rocket')) note('ROKET KOVANI YOK');
    }
    if (o.missile !== false) {
      if (ms) { if (Input.take('missile')) { if (P.ms > 0 && msCd <= 0) { msCd = 0.4; P.ms--; const m = P.muzzle('missile', P.ms % 2 ? 1 : -1, _mz); _v2.set(P.ax, P.ay + 0.35, P.az).normalize(); World.fireMissile(m.x, m.y, m.z, _v2.x, _v2.y, _v2.z, 40, ms, P.locked ? P.lockTarget : null); Sfx.missile(); Ffb.gun(0.75); P.lockProg = 0; P.locked = false; } else Sfx.deny(); } }
      else if (Input.take('missile')) note('GÜDÜMLÜ FÜZE YOK');
    }
  }

  function weapons(dt) {
    /* top */
    const g = Save.stat('gun');
    gunCd -= dt;
    if (Input.held('fire')) {
      let n = 0;
      while (gunCd <= 0 && n < 4) {
        gunCd += 1 / g.rate; n++;
        gunSide = -gunSide;
        const m = muzzle(gunSide * 0.86, 0.28, -4.4);
        let dx = P.aimPx - m.x, dy = P.aimPy - m.y, dz = P.aimPz - m.z;
        const t = P.aimTarget;
        if (t && t.alive) {
          const ty = World.aimY(t), tt = Math.hypot(t.x - m.x, ty - m.y, t.z - m.z) / BULLET_V;
          dx = t.x + t.vx * tt - m.x; dy = ty + t.vy * tt - m.y; dz = t.z + t.vz * tt - m.z;
        }
        const l = Math.hypot(dx, dy, dz) || 1;
        dx = dx / l + (Math.random() - 0.5) * 0.006; dy = dy / l + (Math.random() - 0.5) * 0.006; dz = dz / l + (Math.random() - 0.5) * 0.006;
        World.fireBullet(m.x + dx * 7, m.y + dy * 7, m.z + dz * 7, dx, dy, dz, BULLET_V, g.dmg);
        Fx.muzzle(m.x, m.y, m.z, dx, dy, dz, 2);
      }
      if (n) { Sfx.gun(); P.gunFlash = 1; Ffb.gun(0.24); }
    } else if (gunCd < 0) gunCd = 0;

    /* roket */
    rkCd -= dt;
    const rs = Save.stat('rocket');
    if (rs) {
      if (P.rk < P.rkMax) { P.rkT += dt; if (P.rkT >= rs.reload) { P.rkT = 0; P.rk++; } } else P.rkT = 0;
      if (Input.held('rocket') && rkCd <= 0) {
        if (P.rk > 0) {
          rkCd = 0.17; P.rk--; rkSide = -rkSide;
          const st = Jet.ST_POD[rkSide > 0 ? 1 : 0], m = muzzle(st[0], st[1], st[2] - 1.4), D = Math.max(200, P.aimD);
          _v2.set(pos.x + P.ax * D, pos.y + P.ay * D, pos.z + P.az * D).sub(m).normalize();
          World.fireRocket(m.x, m.y, m.z, _v2.x, _v2.y, _v2.z, P.speed, rs);
          Sfx.rocket(); Ffb.gun(0.6);
        } else if (Input.take('rocket')) Sfx.deny();
      }
    } else if (Input.take('rocket')) note('ROKET KOVANI YOK');

    /* güdümlü füze */
    msCd -= dt;
    const ms = Save.stat('missile');
    if (ms) {
      if (P.ms < P.msMax) { P.msT += dt; if (P.msT >= ms.reload) { P.msT = 0; P.ms++; } } else P.msT = 0;
      if (Input.take('missile')) {
        if (P.ms > 0 && msCd <= 0) {
          msCd = 0.4; P.ms--;
          const st = Jet.ST_MISSILE[P.ms] || Jet.ST_MISSILE[0], m = muzzle(st[0], st[1] - 0.1, st[2] - 1.5);
          World.fireMissile(m.x, m.y, m.z, P.ax, P.ay, P.az, P.speed, ms, P.locked ? P.lockTarget : null);
          Sfx.missile(); Ffb.gun(0.7);
          P.lockProg = 0; P.locked = false;
        } else Sfx.deny();
      }
    } else if (Input.take('missile')) note('GÜDÜMLÜ FÜZE YOK');

    /* bomba */
    bmCd -= dt;
    const bs = Save.stat('bomb');
    if (bs) {
      if (P.bm < P.bmMax) { P.bmT += dt; if (P.bmT >= bs.reload) { P.bmT = 0; P.bm++; } } else P.bmT = 0;
      if (Input.take('bomb')) {
        if (P.bm > 0 && bmCd <= 0) {
          bmCd = 0.35; P.bm--;
          const st = Jet.ST_BOMB[P.bm] || Jet.ST_BOMB[0], m = muzzle(st[0], st[1] - 0.5, st[2]);
          World.dropBomb(m.x, m.y, m.z, P.vx, P.vy, P.vz, bs);
          Sfx.bomb();
        } else Sfx.deny();
      }
    } else if (Input.take('bomb')) note('BOMBA YUVASI YOK');
  }

  /* Bombanın düşeceği nokta */
  function ccip() {
    const c = P.ccip;
    c.valid = false;
    if (!Save.stat('bomb') || P.bm <= 0) return;
    let x = pos.x, y = pos.y - 1.4, z = pos.z, vy = P.vy;
    const h = 0.12;
    for (let i = 0; i < 110; i++) {
      vy -= 34 * h; x += P.vx * h; y += vy * h; z += P.vz * h;
      const gy = City.groundY(x, z);
      if (y <= gy) { c.x = x; c.y = gy; c.z = z; c.valid = true; return; }
      if (i > 2 && City.sphereHit(x, y, z, 1.5) >= 0) { c.x = x; c.y = y; c.z = z; c.valid = true; return; }
    }
  }

  /* ---------------- yön verme ---------------- */
  /* Burnu yatay (yaw) ve dikey (pitch) dönüş hızlarıyla çevirir; kanatlar dönüşe göre kendiliğinden yatar */
  function turn(wx, wy, wmax, maxRoll, free, dt) {
    const vert = smoothstep(0.86, 0.985, Math.abs(fwd.y));
    _R.set(-fwd.z, 0, fwd.x); const l = _R.length();                     // yatay sağ
    if (l < 0.05) _R.copy(right); else _R.multiplyScalar(1 / l);
    _U.crossVectors(_R, fwd);
    _q.setFromAxisAngle(_U, -wx * dt); quat.premultiply(_q);
    _q.setFromAxisAngle(_R, wy * dt); quat.premultiply(_q);
    const bank = Math.atan2(-right.y, up.y);
    let rate;
    if (free) rate = ctl.r * maxRoll;
    else rate = clamp((clamp(wx / wmax * 1.28, -1.28, 1.28) - bank) * 4.4, -maxRoll, maxRoll) * (1 - vert);
    _q.setFromAxisAngle(AZ, -rate * dt); quat.multiply(_q);
    pose.roll = damp(pose.roll, clamp(rate / maxRoll + wx / wmax * 0.25, -1, 1), 10, dt); pose.pitch = damp(pose.pitch, clamp(wy / wmax, -1, 1), 10, dt); pose.yaw = damp(pose.yaw, clamp(ctl.y + wx / wmax * 0.4, -1, 1), 10, dt);
  }

  /* Fareyle uçuş: uçak burnunu imlecin gösterdiği yere çevirir. İmleç burun işaretinin üstündeyken uçak düz gider */
  function mouseSteer(dt, ag, auth, maxRoll) {
    const wmax = 1.18 * ag * auth, free = Save.opt.expert;
    let tx = 0, ty = 0;
    const c = Input.cur;
    if (!c.inside) c.out += dt;
    if (mouseLive() && c.out < 2.5) {
      const o = cursorRay();
      _n.set(pos.x + fwd.x * 600 - o.x, pos.y + fwd.y * 600 - o.y, pos.z + fwd.z * 600 - o.z).normalize();
      _R.set(-fwd.z, 0, fwd.x); const l = _R.length();
      if (l < 0.05) _R.copy(right); else _R.multiplyScalar(1 / l);
      _U.crossVectors(_R, fwd);
      const ex = Math.atan2(_r.dot(_R), Math.max(0.05, _r.dot(fwd))) - Math.atan2(_n.dot(_R), Math.max(0.05, _n.dot(fwd)));
      const ey = Math.asin(clamp(_r.dot(_U), -1, 1)) - Math.asin(clamp(_n.dot(_U), -1, 1));
      const dead = (v) => (Math.abs(v) < 0.006 ? 0 : v - Math.sign(v) * 0.006);
      tx = dead(ex) * 3.1; ty = dead(ey) * 3.1;
      const m = Math.hypot(tx, ty);
      if (m > wmax) { tx *= wmax / m; ty *= wmax / m; }
    }
    engage = Math.min(1, engage + dt / 1.1);
    ctl.mx = damp(ctl.mx, tx * engage, 11, dt); ctl.my = damp(ctl.my, ty * engage, 11, dt);
    let wx = ctl.mx + ctl.y * 0.5 * ag * auth + (free ? 0 : ctl.r * wmax), wy = ctl.my + ctl.p * wmax;
    wx = clamp(wx, -wmax, wmax); wy = clamp(wy, -wmax * 1.05, wmax * 1.05);
    if (!free) {                                                           // dik tırmanış ve dalış sınırı: fareyle takla atılmaz
      if (wy > 0) wy *= 1 - smoothstep(0.86, 0.96, fwd.y); else wy *= 1 - smoothstep(0.86, 0.96, -fwd.y);
    }
    turn(wx, wy, wmax, maxRoll, free, dt);
  }

  /* Klavye ve dokunmatik: burun ve yatış ayrı ayrı kumanda edilir */
  function stickSteer(dt, ag, auth, maxRoll) {
    const bank = Math.atan2(-right.y, up.y), vert = smoothstep(0.8, 0.97, Math.abs(fwd.y));
    let rollRate;
    if (Save.opt.expert) rollRate = ctl.r * maxRoll;
    else rollRate = clamp((ctl.r * 1.32 - bank) * 3.6, -maxRoll, maxRoll) * (1 - vert) + ctl.r * maxRoll * vert;
    _q.setFromAxisAngle(AX, ctl.p * 1.22 * ag * auth * dt); quat.multiply(_q);
    _q.setFromAxisAngle(AZ, -rollRate * dt); quat.multiply(_q);
    _q.setFromAxisAngle(AY, -ctl.y * 0.55 * ag * auth * dt); quat.multiply(_q);
    _q.setFromAxisAngle(AY, right.y * 0.9 * ag * (1 - vert) * dt); quat.premultiply(_q);
    pose.roll = damp(pose.roll, clamp(rollRate / maxRoll, -1, 1), 10, dt); pose.pitch = damp(pose.pitch, ctl.p, 10, dt); pose.yaw = damp(pose.yaw, ctl.y, 10, dt);
  }

  /* ---------------- üsse dönüş ve iniş ---------------- */
  const touchZ = (dir) => (dir > 0 ? BASE.z0 + 95 : BASE.z1 - 95);
  /* dir: +1 güneye, -1 kuzeye iniş. Uçağa göre kısa kalan yönü seçer */
  function pickDir(not) {
    let best = 1, bc = 1e9;
    for (const d of [1, -1]) {
      const ez = touchZ(d) - d * 1150, dx = BASE.x - pos.x, dz = ez - pos.z, l = Math.hypot(dx, dz) || 1;
      const c = l - 220 * (dx * fwd.x + dz * fwd.z) / l - 260 * d * dz / l + (d === not ? 700 : 0);
      if (c < bc) { bc = c; best = d; }
    }
    return best;
  }
  function setAuto(on, quiet) {
    if (P.auto === on) return;
    P.auto = on;
    if (on) { ap.dir = pickDir(0); ap.stage = 0; leftBase = true; if (!quiet) Hud.banner('ÜSSE DÖNÜŞ', Input.touch ? 'Otomatik iniş · iptal için yeniden bas' : 'Otomatik iniş · iptal: G ya da yön tuşları', 'info'); }
    else if (!quiet) { Hud.banner('KUMANDA SENDE', '', 'info'); Input.rest(); engage = 0; }
  }

  function autoSteer(dt, ag, auth, maxRoll) {
    const wmax = 1.05 * ag * auth, dir = ap.dir, zT = touchZ(dir), s = (zT - pos.z) * dir, off = pos.x - BASE.x;
    let hx, hz, el;
    if (ap.stage === 0) {
      const ez = zT - dir * 1150, d = Math.hypot(off, ez - pos.z);
      if (d < 190 || (s < 1250 && s > 420 && Math.abs(off) < 40 + s * 0.14 && fwd.z * dir > 0.55)) ap.stage = 1;
      hx = -off; hz = ez - pos.z;
      let need = 135;
      for (let t = 0; t <= 3.2; t += 0.8) need = Math.max(need, City.maxRoofAround(pos.x + fwd.x * P.speed * t, pos.z + fwd.z * P.speed * t, 34) + 38);
      const l = Math.hypot(hx, hz) || 1;
      for (let t = 80; t <= 240; t += 80) need = Math.max(need, City.maxRoofAround(pos.x + hx / l * t, pos.z + hz / l * t, 34) + 38);
      const gap = need - pos.y;
      el = clamp(Math.atan2(gap, 170), -0.4, gap > 45 ? 1.0 : 0.55);
      if (gap > 0 && City.segmentHit(pos.x, pos.y, pos.z, pos.x + fwd.x * P.speed * 2.6, pos.y + fwd.y * P.speed * 2.6, pos.z + fwd.z * P.speed * 2.6)) { el = 1.12; hx = fwd.x; hz = fwd.z; }
    }
    if (ap.stage === 1) {
      if ((s < -60 && pos.y > GEAR + 12) || (s < 260 && Math.abs(off) > 70)) { ap.stage = 0; ap.dir = pickDir(dir); return autoSteer(dt, ag, auth, maxRoll); }
      const sA = Math.max(0, s - 230);
      hx = -off; hz = zT - dir * sA - pos.z;
      const hor = Math.max(60, Math.hypot(hx, hz));
      el = clamp(Math.atan2(GEAR + sA * GLIDE - pos.y, hor), -0.42, 0.35);
      if (s < 230) { hx = -off * 0.8; hz = dir * 150; }
    }
    const wx = wrapA(Math.atan2(hx, -hz) - Math.atan2(fwd.x, -fwd.z)) * 1.9, wy = (el - Math.asin(clamp(fwd.y, -1, 1))) * 2.4;
    ctl.mx = damp(ctl.mx, clamp(wx, -wmax, wmax), 5, dt); ctl.my = damp(ctl.my, clamp(wy, -wmax, wmax), 6, dt);
    turn(ctl.mx, ctl.my, wmax, maxRoll, false, dt);
  }

  /* Piste hizalı ve alçaksa yaklaşma kipi açılır: takım iner, hız düşer, son metrelerde süzülme yumuşatılır */
  function approach(dt) {
    const dir = P.auto ? ap.dir : (fwd.z > 0 ? 1 : -1), thr = dir > 0 ? BASE.z0 : BASE.z1, s = (thr - pos.z) * dir, off = pos.x - BASE.x, k = P.approach ? 1.4 : 1;
    const align = fwd.z * dir / (Math.hypot(fwd.x, fwd.z) || 1), s0 = Math.max(0, s), far = P.auto ? 640 : (dir > 0 ? 520 : 900);
    const ok = !Online.on && !P.boosting && leftBase && (!P.auto || ap.stage === 1) && align > (P.approach ? 0.62 : 0.82) && s < far * k && s > BASE.z0 - BASE.z1 + 170 &&
      Math.abs(off) < (55 + s0 * 0.3) * k && pos.y < (58 + s0 * 0.2) * k && fwd.y < (P.approach ? 0.34 : 0.14);
    if (ok !== P.approach) {
      P.approach = ok;
      if (ok) { P.appDir = dir; Sfx.gear(true); Hud.banner('PİST ' + (dir > 0 ? BASE.name0 : BASE.name1), 'İniş takımı açılıyor · hız düşüyor' + (Input.touch || P.auto ? '' : ' · vazgeçmek için Shift'), 'info'); } else if (P.phase === 'fly') Sfx.gear(false);
    }
    P.appS = s;
    P.gearDown = ok;
    if (!ok) return;
    const h = pos.y - GEAR, over = Base.inRect(pos.x, pos.z, 0), pull = ctl.p > 0.4 || ctl.my > 0.35;
    /* inişi yumuşat: alçaldıkça izin verilen alçalma hızı azalır */
    const sink = -fwd.y * P.speed, lim = over ? 1.5 + h * 0.24 : Math.max(0, h - 6) * 0.3 + 0.2;
    if (sink > lim) nudge(fwd.x, (-lim / P.speed) * 1.0 + 0.02, fwd.z, clamp((sink - lim) / P.speed * 5, 0, 1.7) * dt);
    else if (over && h < 16 && sink < 1.3 && s < -20 && !pull) nudge(fwd.x, -0.06, fwd.z, 0.12 * dt);
    if (h < 45 && s < 320 && Math.abs(off) < 45) {
      pos.x -= off * (1 - Math.exp(-0.75 * dt));
      const herr = wrapA((dir > 0 ? Math.PI : 0) - Math.atan2(fwd.x, -fwd.z));
      if (Math.abs(herr) < 0.6) { _q.setFromAxisAngle(AY, -herr * (1 - Math.exp(-1.1 * dt))); quat.premultiply(_q); }
    }
  }

  function touchDown() {
    const sink = Math.max(0, -P.vy), off = Math.abs(pos.x - BASE.x), S = World.S;
    P.phase = 'roll'; P.gear = 1; P.gearDown = true; P.auto = false; P.approach = false; pos.y = GEAR; tkDir = fwd.z > 0 ? 1 : -1;
    dropLock();
    Sfx.touch(); shake(clamp(0.18 + sink * 0.05, 0.2, 0.9));
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) { const m = muzzle(s * 1.7, -GEAR + 0.3, 2.4 + i * 0.7); Fx.trail(m.x, m.y, m.z, 1.1, 1.3, 0.75, 0.45); }
    const good = sink < 3.4 && off < 7;
    if (S && S.score - landScore >= 400) {                               // puan için arka arkaya inip kalkılmasın
      landScore = S.score;
      const pts = Math.round((good ? 250 : 100) * World.sector.mult / 10) * 10;
      World.bonus(pts);
      Hud.banner(good ? 'KUSURSUZ İNİŞ' : 'İNİŞ TAMAM', '+' + fmtNum(pts) + ' puan', 'good');
    } else Hud.banner(good ? 'KUSURSUZ İNİŞ' : 'İNİŞ TAMAM', '', 'good');
  }

  /* Tekerler yerdeyken: kalkış koşusu ya da iniş sonrası yavaşlama */
  function ground(dt) {
    const eng = Save.stat('engine'), axis = tkDir > 0 ? Math.PI : 0;
    P.safe = true; P.warn = ''; P.boosting = false;
    for (const a of ['missile', 'bomb', 'rocket', 'base']) Input.take(a);
    ctl.r = damp(ctl.r, Input.roll(), 8, dt); ctl.p = damp(ctl.p, Input.pitch(), 8, dt); ctl.y = 0; ctl.mx = 0; ctl.my = 0;
    const herr = wrapA(axis - Math.atan2(fwd.x, -fwd.z)), off = pos.x - BASE.x, rem = (tkDir > 0 ? BASE.z1 + 40 - pos.z : pos.z - BASE.z0 + 40);
    let pitchT = 0;
    if (P.phase === 'takeoff') {
      tkT += dt;
      if (tkT > 0.55) P.speed += (17 + (P.speed > 20 ? 5 : 0)) * dt;
      P.boosting = tkT > 0.4;
      if (P.speed > 52 || rem < 60) pitchT = 0.17;
      P.fuel = Math.min(P.tank, P.fuel + dt);
    } else if (P.phase === 'roll') {
      const v = P.speed, dec = Math.max(Input.held('brake') ? 17 : 9.5, v * v / (2 * Math.max(12, rem - 20)));
      P.speed = Math.max(0, v - dec * dt); P.braking = true;
      if (Input.held('boost') && v > 8 && P.fuel > 0.4) {                  // pas geç
        P.phase = 'takeoff'; tkT = 1; leftBase = false; P.braking = false; Hud.banner('PAS GEÇİLİYOR', '', 'info');
      } else if (P.speed < 0.6) { P.speed = 0; P.phase = 'parked'; svcT = 0; svcTick = 0; orbit = Math.atan2(camF.x, camF.z) + Math.PI; sync(); Game.landed(); return; }
    }
    /* pist eksenine kendiliğinden hizalanır */
    const pitch = Math.asin(clamp(fwd.y, -1, 1)), bank = Math.atan2(-right.y, up.y), go = Math.min(1, P.speed / 14);
    _q.setFromAxisAngle(AY, -(herr * 1.6 - clamp(off * 0.02, -0.12, 0.12) * tkDir * -1) * go * dt); quat.premultiply(_q);
    _q.setFromAxisAngle(AX, clamp(pitchT - pitch, -0.35 * dt, 0.35 * dt)); quat.multiply(_q);
    _q.setFromAxisAngle(AZ, bank * (1 - Math.exp(-6 * dt))); quat.multiply(_q);
    quat.normalize(); basis();
    pos.x -= off * (1 - Math.exp(-0.5 * go * dt));
    pos.addScaledVector(fwd, P.speed * dt);
    if (P.phase === 'takeoff' && fwd.y > 0.1 && P.speed > 50) {
      if (pos.y > GEAR + 4) { P.phase = 'fly'; engage = 0; Input.flush(); Hud.lift(); }
    } else pos.y = GEAR;
    boostK = damp(boostK, P.phase === 'takeoff' && tkT > 0.4 ? 1 : 0, 4, dt);
    P.approach = false;
    pose.roll = damp(pose.roll, 0, 6, dt); pose.pitch = damp(pose.pitch, pitchT > 0 ? 0.6 : 0, 6, dt); pose.yaw = damp(pose.yaw, clamp(herr * 3, -1, 1), 6, dt);
    sync(); P.lowAlt = false; aimAt();
    if (P.phase === 'roll' && P.speed > 18 && Math.random() < dt * 22) { const m = muzzle((Math.random() < 0.5 ? -1 : 1) * 1.7, -GEAR + 0.3, 2.6); Fx.trail(m.x, m.y, m.z, 0.7, 0.8, 0.7, 0.22); }
    engineSound(eng, dt); Ffb.force(0, P.speed / eng.boost, { road: clamp(P.speed / 55, 0, 1) * 0.55, rf: 8 + P.speed * 0.22, spring: 0.4, damp: 0.8, eng: P.boosting ? 1 : 0.45 });
  }
  function engineSound(eng, dt) { sndT -= dt; if (sndT <= 0) { sndT = 0.1; Sfx.engine(true, Math.max(P.phase === 'fly' ? 0 : 0.18, P.speed / eng.boost), P.boosting); } }

  /* Hareketli parçalar: iniş takımı, flap, hava freni */
  function moveParts(dt) {
    const g = P.gearDown || P.phase !== 'fly' ? 1 : 0;
    P.gear = clamp(P.gear + Math.sign(g - P.gear) * dt * 0.75, 0, 1); if (Math.abs(P.gear - g) < dt) P.gear = g;
    P.flap = damp(P.flap, g, 1.6, dt);
    brakeK = damp(brakeK, P.braking ? 1 : 0, 6, dt);
    groundK = damp(groundK, P.phase === 'fly' ? 0 : 1, 1.4, dt);
  }

  /* Üste dururken: onarım ve mühimmat ikmali. Kalan işin oranını döndürür (0 = tamam) */
  function service(dt) {
    svcT += dt; svcTick -= dt;
    P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.42 * dt); P.fuel = Math.min(P.tank, P.fuel + P.tank * 0.5 * dt);
    if (svcTick <= 0) {
      svcTick = 0.22;
      const a = P.rk < P.rkMax ? 'rk' : (P.ms < P.msMax ? 'ms' : (P.bm < P.bmMax ? 'bm' : ''));
      if (a) { P[a]++; Sfx.ui(); }
    }
    P.braking = false; boostK = damp(boostK, 0, 3, dt);
    pose.roll = damp(pose.roll, 0, 4, dt); pose.pitch = damp(pose.pitch, 0, 4, dt); pose.yaw = damp(pose.yaw, 0, 4, dt);
    moveParts(dt);
    sndT -= dt; if (sndT <= 0) { sndT = 0.2; Sfx.engine(true, 0.05, false); }
  }
  /* Üste yükseltme alınınca: yeni üst sınırlar hemen geçerli olur, ikmal ekibi tamamlar */
  function refit() {
    const r = Save.stat('rocket'), m = Save.stat('missile'), b = Save.stat('bomb'), hp = Save.stat('armor').hp, tank = Save.stat('engine').tank;
    P.maxHp = hp; P.tank = tank; P.rkMax = r ? r.cap : 0; P.msMax = m ? m.cap : 0; P.bmMax = b ? b.cap : 0; P.rk = Math.min(P.rk, P.rkMax); P.ms = Math.min(P.ms, P.msMax); P.bm = Math.min(P.bm, P.bmMax);
  }
  /* Serbest dolaşma: gövde, yakıt ve cephane hep dolu */
  function plenty() {
    if (World.gentle) P.hp = P.maxHp; P.fuel = P.tank; P.rk = P.rkMax; P.ms = P.msMax; P.bm = P.bmMax; const F = P.form && Forms.impl[P.form], s = F && F.S; if (!s) return;
    if (P.form === 4) s.torp = F.slots[2]()[1]; else if (P.form === 5) s.torp = F.slot0()[1]; else if (P.form === 7) s.heat = 1; else if (P.form === 10) s.cdR = s.cdM = s.cdB = 0; else if (P.form === 11) { s.en = 1; s.cdR = s.cdM = s.cdB = 0; } else if (F.refill) F.refill(); else if (s.en !== undefined) s.en = 1;
  }
  function relaunch() { loadout(); if (P.form) { P.phase = 'drive'; P.inv = 2; P.invHit = false; } else lineUp(); }

  /* Başka bir makineden jete dönüş: bulunduğu yerden yukarı fırlar */
  function toJet(s) {
    const g = Math.max(City.groundY(s.x, s.z), WATER_Y), low = s.y - g < 40; pos.set(s.x, Math.max(s.y, g + 3), s.z); if (low) { pos.y += 5; for (let k = 0; k < 12 && City.sphereHit(pos.x, pos.y, pos.z, 5) >= 0; k++) pos.y += 6; }
    const cr = Save.stat('engine').cruise; P.speed = clamp(Math.max(s.speed, cr * 0.95), cr * 0.9, cr * 1.5);
    /* önü kapalıysa daha dik çıkar */
    let el = low ? 0.42 : 0.05; if (low) for (const t of [0.42, 0.62, 0.85, 1.1, 1.35]) { el = t; const L = 170; if (!City.segmentHit(pos.x, pos.y, pos.z, pos.x - Math.sin(s.yaw) * Math.cos(t) * L, pos.y + Math.sin(t) * L, pos.z - Math.cos(s.yaw) * Math.cos(t) * L)) break; }
    _e.set(el, s.yaw, 0); quat.setFromEuler(_e); basis(); P.phase = 'fly'; P.gearDown = false; P.gear = 0; P.flap = 0; P.auto = false; P.approach = false; leftBase = true; engage = 0; groundK = 0; boostK = 1; crashCd = 0.4; P.hitR2 = 13; P.pitchDeg = el / DEG;
    ctl.p = ctl.r = ctl.y = ctl.mx = ctl.my = 0; camF.copy(fwd); camU.set(0, 1, 0); P.fuel = Math.max(P.fuel, P.tank * 0.5); sync(); aimAt(); void _q2;
  }

  function update(dt) {
    noteT -= dt; sortieT += dt;
    if (P.hurtFlash > 0) P.hurtFlash = Math.max(0, P.hurtFlash - dt * 2.2);
    if (P.gunFlash > 0) P.gunFlash = Math.max(0, P.gunFlash - dt * 12);
    if (P.dmgT > 0) P.dmgT -= dt;
    if (!P.alive) {
      deadT += dt;
      if (deadT > 2.8 && !deadSent) { deadSent = true; Game.playerDown(); }
      return;
    }
    if (Input.take('cam')) { P.cam = (P.cam + 1) % 3; if (P.form && Forms.impl[P.form].cams === 2 && P.cam === 2) P.cam = 0; Hud.camName(P.cam); }
    P.inv = Math.max(0, P.inv - dt); if (P.inv === 0) P.invHit = false;
    crashCd = Math.max(0, crashCd - dt); if (World.calm) plenty();
    Forms.tick(dt); Forms.keys(); if (!P.alive) return;
    if (P.form) {
      sinceHit += dt; const ar = Save.stat('armor'); if (sinceHit > 4 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + ar.regen * 1.6 * dt);
      P.phase = 'drive'; Forms.update(dt); return;
    }
    if (P.phase !== 'fly' && pos.y > GEAR + 9) { P.phase = 'fly'; P.speed = Math.max(P.speed, Save.stat('engine').cruise); engage = 0; }
    moveParts(dt);
    if (P.phase !== 'fly') { ground(dt); return; }

    P.zone = pos.z > CITY_HALF + 230 && Math.abs(pos.x - BASE.x) < 760 && pos.y < 340;     // üs hava sahası: Sürü burada ateş etmez
    P.safe = P.inv > 0 || P.zone;
    if (!leftBase && (Math.abs(pos.z - (BASE.z0 + BASE.z1) / 2) > 760 || Math.abs(pos.x - BASE.x) > 420)) leftBase = true;
    sinceHit += dt;
    const eng = Save.stat('engine'), model = Fleet.spec(0), ag = Save.stat('agility').k * model.turn, arm = Save.stat('armor');
    if (sinceHit > 4 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + arm.regen * dt);

    /* kumanda */
    if (Input.take('base')) { if (Online.on) Online.key(); else if (Events.on) Events.reset(); else setAuto(!P.auto); }
    const ip = Input.pitch(), ir = Input.roll();
    if (P.auto && (Math.abs(ip) > 0.5 || Math.abs(ir) > 0.5)) setAuto(false);
    ctl.p = damp(ctl.p, ip, 9, dt); ctl.r = damp(ctl.r, ir, 9, dt); ctl.y = damp(ctl.y, Input.yaw(), 9, dt);
    const auth = clamp((P.speed - 24) / 26, 0.3, 1), maxRoll = 2.9 * ag;
    if (P.auto) autoSteer(dt, ag, auth, maxRoll);
    else if (Input.mouse) mouseSteer(dt, ag, auth, maxRoll);
    else { ctl.mx = 0; ctl.my = 0; stickSteer(dt, ag, auth, maxRoll); }
    basis();

    P.warn = '';
    /* kalkıştan hemen sonra: kumanda verilmedikçe tırman, denize dalma */
    if (!leftBase && pos.y < 70 && !P.auto) { const t = pos.y < 40 ? 0.16 : 0.08; if (fwd.y < t && ctl.p > -0.5) nudge(fwd.x, t + 0.05, fwd.z, clamp((t - fwd.y) * 3, 0, 1.3) * dt); }
    if (P.speed < 36) { nudge(0, -1, 0, (36 - P.speed) / 36 * 1.5 * dt); P.warn = 'HIZ DÜŞÜK'; }
    if (pos.y > 900) { if (fwd.y > -0.25) nudge(fwd.x, -0.6, fwd.z, clamp((pos.y - 900) / 120, 0, 1) * 1.4 * dt); P.warn = 'TAVAN İRTİFASI'; }
    const over = Math.max(pos.x - CITY_HALF - 3900, -pos.x - CITY_HALF - 1500, -pos.z - CITY_HALF - 1500, pos.z - CITY_HALF - 2800);
    if (over > 0) { const l = Math.hypot(pos.x, pos.z) || 1; nudge(-pos.x / l, 0, -pos.z / l, clamp(over / 300, 0.25, 1) * 1.4 * dt); P.warn = 'SEKTÖR SINIRI — GERİ DÖN'; }
    basis();
    approach(dt);
    quat.normalize(); basis();

    /* hız */
    if (P.fuel <= 0.02) boostLock = true; else if (P.fuel > Math.min(1.2, P.tank * 0.3)) boostLock = false;
    P.boosting = Input.held('boost') && !boostLock && !(P.auto && ap.stage === 1);
    P.braking = Input.held('brake') && !P.boosting;
    if (P.boosting) P.fuel = Math.max(0, P.fuel - dt); else P.fuel = Math.min(P.tank, P.fuel + dt * 0.42);
    const slow = P.approach || (P.auto && ap.stage === 1);
    const target = P.boosting ? eng.boost : (P.braking ? eng.cruise * 0.55 : (slow ? APP_V : eng.cruise * (P.auto ? 1.35 : 1)));
    P.speed = damp(P.speed, slow || P.auto ? target : Math.max(40, target * model.speed), (P.boosting ? 1.3 : (P.braking ? 1.5 : 0.7)) * (slow || P.auto ? 1 : model.acc), dt);
    P.speed = clamp(P.speed - fwd.y * 16 * dt, 22, eng.boost * 1.25 * model.speed);
    boostK = damp(boostK, P.boosting ? 1 : 0, 6, dt);

    /* konum ve çarpışma */
    const px = pos.x, py = pos.y, pz = pos.z;
    pos.addScaledVector(fwd, P.speed * dt);
    P.vy = fwd.y * P.speed;
    const gy = City.groundY(pos.x, pos.z);
    if (P.gear > 0.55 && P.approach && Base.onRunway(pos.x, pos.z, 34) && pos.y <= GEAR + 0.06) {
      if (P.vy > -16 && Math.abs(P.rollDeg) < 46) { touchDown(); sync(); return; }
      pos.y = gy + 2.4; crash(null, null, 'SERT İNİŞ');
    } else if (pos.y < gy + (P.approach ? 1.6 : 2.2)) {
      if (gy < -1) Fx.splash(pos.x, pos.z, 3);
      const base = Base.inRect(pos.x, pos.z, 0);
      pos.y = gy + 2.4; crash(null, null, base ? 'PİSTE HİZALI DEĞİL' : null);
    } else if (City.segmentHit(px, py, pz, pos.x, pos.y, pos.z) || City.sphereHit(pos.x, pos.y, pos.z, 2.4) >= 0) crash(City.hit.b, null);
    else {
      const e = World.playerHit(pos.x, pos.y, pos.z, 2.6);
      if (e) {
        if (e.kind === 'drone' || e.kind === 'balloon' || e.kind === 'fighter' || e.kind === 'pod') {
          World.hurt(e, 9999);
          if (P.inv <= 0) damage(e.kind === 'balloon' ? 6 : (e.kind === 'drone' ? 22 : 30), e.x, e.y, e.z);
          shake(0.9);
        } else crash(null, e);
      }
    }
    if (!P.alive) { sync(); return; }

    sync();
    aimAt();
    acquire(dt);
    weapons(dt);
    ccip();

    /* görsel ayrıntılar */
    trailAcc += dt;
    if (trailAcc > 0.02) {
      trailAcc = 0;
      if (P.boosting) for (const s of [-0.66, 0.66]) { const m = muzzle(s, 0.1, 9.8); Fx.glow(m.x, m.y, m.z, 2.1, 0.14, 1.1, 0.5, 0.2); }
      if (Math.abs(pose.pitch) > 0.55 && P.speed > 55) for (const s of [-5.6, 5.6]) { const m = muzzle(s, 0.05, 4.2); Fx.trail(m.x, m.y, m.z, 0.5, 0.55, 0.95, 0.22); }
      if (P.hp < P.maxHp * 0.35) { const m = muzzle(0.6, 0.2, 6); Fx.trail(m.x, m.y, m.z, 1.6, 1.4, 0.12, 0.5); }
    }
    engineSound(eng, dt);
    /* direksiyonla uçarken: hız arttıkça sertleşen lövye, düşük hızda ve sert dönüşte titreme, art yakıcı gürlemesi */
    const air = clamp(P.speed / 110, 0, 1); Ffb.force(-ctl.r * 0.42 * air, P.speed / eng.boost, { spring: 0.35 + 0.65 * air, damp: 0.4 + 0.3 * air, eng: P.boosting ? 1 : 0.3, road: clamp((46 - P.speed) / 18, 0, 0.8) + clamp(Math.abs(ctl.p) - 0.75, 0, 0.25) * 1.6 * air + brakeK * 0.3, rf: 13 });
  }

  function visuals(time, dt) {
    if (!mesh) return; Forms.visuals(time, dt || 0.016); if (P.form) { mesh.visible = false; return; }
    mesh.position.copy(pos); mesh.quaternion.copy(quat);
    pose.flap = P.flap; pose.brake = brakeK; pose.gear = P.gear; pose.boost = boostK; pose.time = time; pose.idle = P.phase !== 'fly' && P.phase !== 'takeoff';
    pose.ms = P.ms; pose.bm = P.bm; pose.rk = P.rkMax;
    Jet.pose(mesh, pose);
    if (P.alive) mesh.visible = (P.cam !== 2 || P.phase === 'parked') && !(P.inv > 0 && P.invHit && P.cam === 0 && World.active && Math.floor(time * 14) % 2 === 0) && Forms.jetShown;
    Cockpit.pose(time, P);
  }

  function camera(dt) {
    const cam = Gfx.camera;
    shakeAmt = Math.max(0, shakeAmt - dt * 2.4);
    if (!P.alive) {
      cam.position.y += dt * 5;
      cam.up.set(0, 1, 0); cam.lookAt(pos);
    } else if (P.form) Forms.camera(dt);
    else {
      const fovT = 62 + boostK * 11;
      if (Math.abs(cam.fov - fovT) > 0.05) { cam.fov = damp(cam.fov, fovT, 5, dt); cam.updateProjectionMatrix(); }
      if (P.cam === 1 && P.phase !== 'parked') Cockpit.camera(dt, P, boostK); else if (P.cam === 2) {
        cam.position.copy(pos).addScaledVector(fwd, 9.4).addScaledVector(up, 0.35);
        if (Input.mouse && !Save.opt.expert) {                             // fareyle uçarken burun kamerası dönüşe az yatar, nişan kolay kalır
          _e.set(Math.asin(clamp(fwd.y, -1, 1)), Math.atan2(-fwd.x, -fwd.z), 0); _q2.setFromEuler(_e);
          cam.quaternion.copy(_q2).slerp(quat, 0.35);
        } else cam.quaternion.copy(quat);
      } else {
        const vert = smoothstep(0.75, 0.97, Math.abs(fwd.y)), lean = Input.mouse && !Save.opt.expert ? 0.2 : 0.32;
        _v.set(0, 1, 0).lerp(up, Math.max(lean, vert)).normalize();
        camF.lerp(fwd, 1 - Math.exp(-7 * dt)).normalize();
        camU.lerp(_v, 1 - Math.exp(-5 * dt)).normalize();
        const mouse = Input.mouse;
        const wide = Fleet.pick(0) === 5 ? Math.min(2.8, Math.max(1.38, 2.1 / cam.aspect)) : 1;
        cam.position.copy(pos).addScaledVector(camF, (-23 + groundK * 4) * wide).addScaledVector(camU, (mouse ? 5.1 : 5.6) * Math.sqrt(wide) - groundK * 1.2);
        const fl = City.groundY(cam.position.x, cam.position.z) + 1.6;
        if (cam.position.y < fl) cam.position.y = fl;
        /* fareyle uçarken burnun gösterdiği yer tam ekranın ortasındadır: imleç ortadaysa uçak düz gider */
        if (mouse) _v2.copy(pos).addScaledVector(fwd, 600); else _v2.copy(pos).addScaledVector(fwd, 46).addScaledVector(camU, 2.5);
        cam.up.copy(camU); cam.lookAt(_v2);
      }
    }
    if (shakeAmt > 0.01) {
      const k = shakeAmt * 0.8;
      if (P.cam === 1) { cam.rotateX((Math.random() - 0.5) * k * 0.02); cam.rotateY((Math.random() - 0.5) * k * 0.02); } else { cam.position.x += (Math.random() - 0.5) * k; cam.position.y += (Math.random() - 0.5) * k; cam.position.z += (Math.random() - 0.5) * k; }
    }
    if (!P.form && P.cam === 1 && P.alive && P.phase !== 'parked') Cockpit.enter(mesh); else if (!P.form) Cockpit.leave(); Forms.camBlend(dt);
  }

  /* Duran uçağın çevresinde yavaşça dönen kamera (hangar ekranı ve üs bakımı) */
  function orbitCam(dt, a, R, h) {
    const cam = Gfx.camera;
    if (Math.abs(cam.fov - 44) > 0.05) { cam.fov = 44; cam.updateProjectionMatrix(); }
    cam.position.set(pos.x + Math.sin(a) * R, pos.y + h, pos.z + Math.cos(a) * R);
    cam.up.set(0, 1, 0); cam.lookAt(pos.x, pos.y + 0.5, pos.z);
  }
  function parkedCam(dt) { orbit += dt * 0.1; Base.floodAt(pos.x, pos.z); orbitCam(dt, orbit, 25, 4.2 + Math.sin(orbit * 1.3) * 1.9); }

  /* Hangar arka planı: uçak apronda durur, takılı mühimmatıyla görünür */
  function menuUpdate(dt) {
    init();
    const h = Base.HOME;
    menuA += dt * 0.09; P.rkMax = P.msMax = P.bmMax = 0; if (Garage.show(dt, menuA)) { mesh.visible = false; P.inv = 0; P.safe = true; return; }
    P.form = 0; P.F = Forms.LIST[0];
    pos.set(h.x, GEAR, h.z);
    _e.set(0, h.yaw, 0); quat.setFromEuler(_e); basis();
    const r = Save.stat('rocket'), m = Save.stat('missile'), b = Save.stat('bomb');
    P.speed = 0; P.alive = true; P.inv = 0; P.safe = true; P.cam = 0; P.phase = 'parked'; P.gear = 1; P.gearDown = true; P.approach = false; P.auto = false; P.braking = false;
    P.rkMax = P.rk = r ? r.cap : 0; P.msMax = P.ms = m ? m.cap : 0; P.bmMax = P.bm = b ? b.cap : 0;
    boostK = 0; brakeK = 0; P.flap = 0; pose.roll = Math.sin(menuA * 5) * 0.25; pose.pitch = Math.sin(menuA * 3.1) * 0.2; pose.yaw = Math.sin(menuA * 4.3) * 0.3;
    sync(); P.lowAlt = false;
    mesh.visible = true;
    Base.floodAt(h.x, h.z);
    Vitrin.cam(dt, h.x, 0, h.z, 27, 1.6, 0);
  }

  /* Kalite ölçümü için sabit görüş: şehir merkezinin üstü (oyundaki en ağır görüntülerden biri) */
  function benchView() {
    init();
    const sec = SECTORS[City.sectorIdx] || SECTORS[0], cx = -CITY_HALF + sec.core[0] * CITY_PITCH, cz = -CITY_HALF + sec.core[1] * CITY_PITCH;
    const cam = Gfx.camera, x = cx + 330, z = cz + 520, y = Math.max(150, City.maxRoofAround(x, z, 90) + 30);
    cam.fov = 62; cam.updateProjectionMatrix();
    cam.position.set(x, y, z); cam.up.set(0, 1, 0); cam.lookAt(cx, 60, cz); cam.updateMatrixWorld();
    Gfx.updateSun(x + (cx - x) * 0.25, z + (cz - z) * 0.25);
  }

  P.init = init; P.spawn = spawn; P.update = update; P.camera = camera; P.visuals = visuals; P.menuUpdate = menuUpdate; P.benchView = benchView;
  P.damage = damage; P.acquire = acquire; P.arms = arms; P.toJet = toJet; P.note = note; P.shake = shake; P.loadout = loadout; P.service = service; P.refit = refit; P.relaunch = relaunch; P.parkedCam = parkedCam; P.setAuto = setAuto;
  P.touchZ = touchZ; P.GLIDE = GLIDE;
  P.regrip = () => { engage = 0; };                         // duraklatmadan dönünce fare kumandası yumuşak devreye girer
  Object.defineProperty(P, 'jetMesh', { get() { return mesh; } });
  Object.defineProperty(P, 'quat', { get() { return quat; } });
  Object.defineProperty(P, 'jetPose', { get() { return pose; } });
  Object.defineProperty(P, 'boostK', { get() { return boostK; } });
  Object.defineProperty(P, 'ctl', { get() { return ctl; } });
  Object.defineProperty(P, 'ap', { get() { return ap; } });
  Object.defineProperty(P, 'leftBase', { get() { return leftBase; }, set(v) { leftBase = v; } });
  return P;
})();
