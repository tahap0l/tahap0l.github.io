'use strict';
/* Dünya: hedefler, Sürü yapay zekâsı, mermiler, patlamalar, puan, tehdit seviyesi ve görevler */

const World = (() => {
  const HALF = CITY_HALF, PITCH = CITY_PITCH;
  const ents = [], bullets = [], shots = [], ords = [], wrecks = [], pending = [], hqs = [];
  const B = {};
  let bolts = null, beacons = null, bossMesh = null, boss = null, bossDeath = null;
  let inited = false, active = false, uid = 1;
  let sector = SECTORS[0], diff = 1, S = null;
  let dirT = 0, markT = 0;
  const spawnT = { drone: 0, fighter: 0, turret: 0, balloon: 0, truck: 0, radar: 0, antenna: 0, tank: 0, armor: 0, gunboat: 0 };
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
  const SHOT_V = 170;
  const MISSION_ORDER = ['balloon', 'armor', 'drone', 'tank', 'colossus', 'turret', 'gunboat', 'truck', 'radar', 'building', 'hq', 'antenna', 'fighter', 'boss', 'armor', 'drone'];
  const MISSION_POOL = ['balloon', 'drone', 'tank', 'turret', 'truck', 'radar', 'building', 'hq', 'antenna', 'fighter', 'armor', 'gunboat'];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pickOne(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function init() {
    if (inited) return;
    Models.build();
    const g = Models.geo, sc = Gfx.scene;
    const mk = (name, geom, max, cast) => { const b = new Models.Batch(geom, Models.mat, max, cast); B[name] = b; sc.add(b.mesh); };
    mk('drone', g.drone, 40, true); mk('fighter', g.fighter, 16, true); mk('balloon', g.balloon, 24, true);
    mk('turretBase', g.turretBase, 40, true); mk('turretHead', g.turretHead, 48, true);
    mk('radarBase', g.radarBase, 12, true); mk('radarDish', g.radarDish, 12, true);
    mk('antenna', g.antenna, 12, true); mk('tank', g.tank, 96, true); mk('truck', g.truck, 24, true);
    mk('ord', g.ord, 64, false); mk('armorBase', g.armorBase, 16, true); mk('armorHead', g.armorHead, 16, true); mk('gunboat', g.gunboat, 12, true);
    bolts = new Gfx.Bolts(1100);
    sc.add(bolts.mesh);
    beacons = new THREE.InstancedMesh(g.beacon, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false
    }), 8);
    beacons.frustumCulled = false; beacons.count = 0; beacons.renderOrder = 17;
    beacons.setColorAt(0, new THREE.Color(1, 1, 1));
    sc.add(beacons);
    bossMesh = Models.makeBoss();
    bossMesh.visible = false;
    sc.add(bossMesh);
    inited = true;
  }

  function newSortie() {
    return {
      score: 0, kills: {}, killCount: 0, threat: 1, combo: 0, comboT: 0, bestCombo: 0,
      quiet: false, free: false, mission: null, missionIdx: 0, missionsDone: 0, missionGap: 3.5, lastMission: '',
      time: 0, focus: null, focusB: null, focusT: 0, startBank: Save.data.bank
    };
  }

  /* ---------------- geometri yardımcıları ---------------- */
  let SS_s = 0;
  /* İki doğru parçası arasındaki en kısa uzaklığın karesi; SS_s = ilk parçadaki oran */
  function segSeg2(p1x, p1y, p1z, q1x, q1y, q1z, p2x, p2y, p2z, q2x, q2y, q2z) {
    const d1x = q1x - p1x, d1y = q1y - p1y, d1z = q1z - p1z;
    const d2x = q2x - p2x, d2y = q2y - p2y, d2z = q2z - p2z;
    const rx = p1x - p2x, ry = p1y - p2y, rz = p1z - p2z;
    const a = d1x * d1x + d1y * d1y + d1z * d1z, e = d2x * d2x + d2y * d2y + d2z * d2z, f = d2x * rx + d2y * ry + d2z * rz;
    let s = 0, t = 0;
    const EPS = 1e-9;
    if (a <= EPS && e <= EPS) { s = 0; t = 0; }
    else if (a <= EPS) { s = 0; t = clamp(f / e, 0, 1); }
    else {
      const c = d1x * rx + d1y * ry + d1z * rz;
      if (e <= EPS) { t = 0; s = clamp(-c / a, 0, 1); }
      else {
        const b = d1x * d2x + d1y * d2y + d1z * d2z, den = a * e - b * b;
        s = den > EPS ? clamp((b * f - c * e) / den, 0, 1) : 0;
        t = (b * s + f) / e;
        if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
      }
    }
    SS_s = s;
    const cx = (p1x + d1x * s) - (p2x + d2x * t), cy = (p1y + d1y * s) - (p2y + d2y * t), cz = (p1z + d1z * s) - (p2z + d2z * t);
    return cx * cx + cy * cy + cz * cz;
  }

  /* Hedefin çarpışma kapsülü uçları */
  let A0x = 0, A0y = 0, A0z = 0, A1x = 0, A1y = 0, A1z = 0;
  function caps(e) {
    if (e.kind === 'boss') {
      A0x = e.x - e.fx * 48; A0y = e.y; A0z = e.z - e.fz * 48; A1x = e.x + e.fx * 48; A1y = e.y; A1z = e.z + e.fz * 48;
    } else { A0x = e.x; A0y = e.y; A0z = e.z; A1x = e.x; A1y = e.y + e.K.h; A1z = e.z; }
  }
  function aimY(e) { return e.y + e.K.h * 0.5; }

  /* ---------------- çevrimiçi ---------------- */
  /* GH: işlenen atış başka bir oyuncunun; yalnızca görünür, hasarı ve puanı yazılmaz (sonucu atan bildirir). SKIP: atanın buradaki vekil hedefi, kendi mermisi ona çarpmaz */
  let GH = false, SKIP = null;
  function ghost(o) { GH = !!o; SKIP = o || null; }
  /* Başkasının atışı benim makineme değdi mi? */
  function mine(ax, ay, az, bx, by, bz, extra) { const m = Online.me; if (!m.alive) return false; caps(m); const r = m.r + extra; return segSeg2(ax, ay, az, bx, by, bz, A0x, A0y, A0z, A1x, A1y, A1z) <= r * r; }
  /* Başka oyuncunun atışı. t: 0 mermi, 1 uçaksavar (rad: fitil), 2 roket, 3 füze, 4 bomba (d: hız), 5 top mermisi, 6 torpido, 8 ışık oku (d birimden uzunsa: varacağı noktaya uzaklığı), 9 ok yağmuru */
  function echo(g, t, x, y, z, dx, dy, dz, v, rad, target) {
    if (t === 9) { arrowRain(x, y, z, 0, g); return null; }
    if (t === 8) { const l = Math.hypot(dx, dy, dz), pt = l > 1.5 ? { x: x + dx, y: y + dy, z: z + dz } : null; if (pt) { dx = dx / l * 0.45; dz = dz / l * 0.45; dy = Math.sqrt(1 - dx * dx - dz * dz); } const o = arrow(x, y, z, dx, dy, dz, v, 120, rad, v < 200 ? 0.45 : clamp((v - 250) / 250, 0, 1), target, pt); o.g = g; ords.push(o); return o; }
    if (t < 2) { bullets.push({ x, y, z, dx, dy, dz, speed: v, life: t ? rad : 1.15, dmg: 12, flak: t === 1, g, col: t ? null : g && g.ndl }); return null; } const o = { type: [0, 1, 2, 3, 4][t - 2], x, y, z, dx, dy, dz, vx: 0, vy: 0, vz: 0, speed: v, life: [3.2, 7.5, 14, 4, 16][t - 2], dmg: 120, rad, target: target || null, t: 0, acc: 0, g };
    if (t === 4) { o.vx = dx; o.vy = dy; o.vz = dz; o.dx = 0; o.dy = -1; o.dz = 0; o.speed = 0; } ords.push(o); return o;
  }
  /* Başka oyuncunun yıktığı bina: aynı yöne devrilir, puanı ona yazılır */
  function raze(b, px, pz, gen, who) {
    if (!b || !b.alive) return; b.push = { x: px, z: pz, gen: gen || 0 }; b.far = who || {}; if (!City.hurt(b, 1e9)) return; const d = playerDist(b.cx, b.cz); Sfx.collapse(d); Fx.explosion(b.cx, Math.min(b.h * 0.5, 40), b.cz, 2.4); if (d < 500) Player.shake(clamp(120 / (d + 60), 0, 1)); if (S && S.focusB === b) S.focusB = null;
  }

  /* Hortumun hasarı: puan yazılmaz; bina yıkılırsa odadakiler de öğrenir */
  function gale(b, dmg, px, pz, who) { if (!b || !b.alive || GH) return; if (b.hp > dmg) { City.hurt(b, dmg); if (Online.on) Online.dent(b, dmg); return; } raze(b, px, pz, 0, who); if (Online.on) Online.fell(b); }

  /* Doğru parçasının çarptığı en yakın hedef. extra: yarıçapa eklenen pay */
  let hitS = 0;
  function segEnts(ax, ay, az, bx, by, bz, extra) {
    let best = null; hitS = 2;
    const mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
    const half = Math.hypot(bx - ax, by - ay, bz - az) / 2;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || e === SKIP) continue;
      const reach = half + e.r + extra + (e.kind === 'boss' ? 50 : e.K.h);
      const dx = e.x - mx, dy = e.y - my, dz = e.z - mz;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      caps(e);
      const rr = e.r + extra;
      if (segSeg2(ax, ay, az, bx, by, bz, A0x, A0y, A0z, A1x, A1y, A1z) <= rr * rr && SS_s < hitS) { hitS = SS_s; best = e; }
    }
    return best;
  }

  /* ---------------- hedef ekleme ---------------- */
  function add(kind, x, y, z, extra) {
    const K = KINDS[kind];
    const hp = Math.round(K.hp * (0.7 + 0.3 * diff));
    const e = {
      id: uid++, kind, K, alive: true, hp, maxHp: hp, x, y, z, vx: 0, vy: 0, vz: 0, r: K.r,
      flash: 0, b: null, site: null, fx: 0, fy: 0, fz: -1, yaw: 0, pitch: 0, roll: 0, cd: rnd(1, 3), burst: 0
    };
    if (extra) Object.assign(e, extra);
    ents.push(e);
    return e;
  }
  function count(kind) { let n = 0; for (const e of ents) if (e.alive && e.kind === kind) n++; return n; }
  function playerDist(x, z) { return Math.hypot(x - Player.x, z - Player.z); }
  function okRange(x, z, lo, hi) { if (!active) return true; const d = playerDist(x, z); return d >= lo && d <= hi; }

  function spawnAir(kind, near) {
    let x, z;
    if (active && Player.alive) {
      const ang = Math.atan2(Player.fz, Player.fx) + rnd(-1.9, 1.9), d = near || rnd(850, 1350);
      x = clamp(Player.x + Math.cos(ang) * d, -HALF - 500, HALF + 500);
      z = clamp(Player.z + Math.sin(ang) * d, -HALF - 500, HALF + 500);
    } else { x = rnd(-HALF * 0.8, HALF * 0.8); z = rnd(-HALF * 0.8, HALF * 0.8); }
    const roof = City.maxRoofAround(x, z, 90);
    const y = clamp((active ? Player.y : 150) + rnd(-30, 90), roof + 45, 460);
    const fighter = kind === 'fighter', a = rnd(0, TAU);
    const e = add(kind, x, y, z, {
      fx: Math.cos(a), fy: 0, fz: Math.sin(a), speed: fighter ? rnd(84, 96) : rnd(48, 58), turn: fighter ? 1.15 : 0.95,
      state: 0, t: 0, aggro: fighter ? 1500 : 780, wx: x, wy: y, wz: z, ox: 0, oy: 0, oz: 0, bx: 0, by: 0, bz: 0, q: new THREE.Quaternion()
    });
    waypoint(e);
    return e;
  }
  function waypoint(e) {
    let x, z;
    if (active && Player.alive && Math.random() < 0.6) { x = Player.x + rnd(-600, 600); z = Player.z + rnd(-600, 600); }
    else { x = e.x + rnd(-700, 700); z = e.z + rnd(-700, 700); }
    e.wx = clamp(x, -HALF, HALF); e.wz = clamp(z, -HALF, HALF);
    e.wy = clamp(City.maxRoofAround(e.wx, e.wz, 60) + rnd(40, 130), 70, 420);
    e.t = rnd(9, 16);
  }

  function freeRoof(minR, maxY, lo, hi) {
    const list = City.roofSites;
    for (let k = 0; k < 60; k++) {
      const s = list[Math.floor(Math.random() * list.length)];
      if (!s || s.used || !s.b.alive || s.b.hq || s.r < minR || s.y > maxY) continue;
      if (!okRange(s.x, s.z, lo, hi)) continue;
      return s;
    }
    return null;
  }
  function spawnTurret(lo, hi) {
    const s = freeRoof(10, 130, lo || 260, hi || 2200);
    if (!s) return null;
    s.used = true;
    return add('turret', s.x, s.y, s.z, { site: s, b: s.b, yaw: rnd(0, TAU), pitch: 0.25 });
  }
  function spawnRadar(lo, hi) {
    const s = freeRoof(12, 110, lo || 200, hi || 2600);
    if (!s) return null;
    s.used = true;
    return add('radar', s.x, s.y, s.z, { site: s, b: s.b, yaw: rnd(0, TAU) });
  }
  function spawnAntenna(lo, hi) {
    const free = City.openSites.filter(s => !s.used && okRange(s.x, s.z, lo || 200, hi || 3200));
    let s = free.length ? pickOne(free) : null, b = null, y = 0;
    if (!s) { s = freeRoof(12, 45, lo || 200, hi || 2600); if (!s) return null; b = s.b; y = s.y; }
    s.used = true;
    return add('antenna', s.x, y, s.z, { site: s, b });
  }
  function spawnTank(lo, hi) {
    const free = City.tankSites.filter(s => !s.used && okRange(s.x, s.z, lo || 0, hi || 9000));
    if (!free.length) return null;
    const s = pickOne(free);
    s.used = true;
    return add('tank', s.x, 0, s.z, { site: s });
  }
  function spawnBalloon(lo, hi) {
    for (let k = 0; k < 40; k++) {
      let x, z;
      if (active && lo !== undefined) { const a = rnd(0, TAU), d = rnd(lo, hi); x = Player.x + Math.cos(a) * d; z = Player.z + Math.sin(a) * d; }
      else { x = rnd(-HALF + 60, HALF - 60); z = rnd(-HALF + 60, HALF - 60); }
      if (Math.abs(x) > HALF - 40 || Math.abs(z) > HALF - 40) continue;
      const y = rnd(52, 135);
      if (City.maxRoofAround(x, z, 34) > y - 22) continue;
      let ok = true;
      for (const e of ents) if (e.alive && e.kind === 'balloon' && Math.hypot(e.x - x, e.z - z) < 90) { ok = false; break; }
      if (!ok) continue;
      return add('balloon', x, y, z, { y0: y, ph: rnd(0, TAU) });
    }
    return null;
  }
  function lineOk(axis, k) {
    if (k < 1 || k >= CITY_N) return false;
    return axis === 0 || (k !== City.riverI && k !== City.riverI + 1);
  }
  function spawnTruck(lo, hi) {
    for (let t = 0; t < 40; t++) {
      const axis = Math.random() < 0.5 ? 0 : 1, k = 1 + Math.floor(Math.random() * (CITY_N - 1));
      if (!lineOk(axis, k)) continue;
      const p = rnd(-HALF + 60, HALF - 60), c = -HALF + k * PITCH;
      const x = axis === 0 ? p : c, z = axis === 0 ? c : p;
      if (lo !== undefined && !okRange(x, z, lo, hi)) continue;
      const e = add('truck', x, 0, z, { axis, line: k, dir: Math.random() < 0.5 ? -1 : 1, speed: rnd(12, 19), p });
      placeTruck(e); e.yaw = e.yawT;
      return e;
    }
    return null;
  }
  function placeTruck(e) {
    const c = -HALF + e.line * PITCH;
    if (e.axis === 0) { e.x = e.p; e.z = c + 5 * e.dir; e.vx = e.dir * e.speed; e.vz = 0; e.yawT = -e.dir * Math.PI / 2; }
    else { e.z = e.p; e.x = c - 5 * e.dir; e.vz = e.dir * e.speed; e.vx = 0; e.yawT = e.dir > 0 ? Math.PI : 0; }
  }

  /* Zırhlı araç: caddede devriye gezer, oyuncu menzile girince durup kulesini çevirir */
  function spawnArmor(lo, hi) { const t = spawnTruck(lo, hi); if (!t) return null; t.alive = false; const e = add('armor', t.x, 0, t.z, { axis: t.axis, line: t.line, dir: t.dir, p: t.p, speed: rnd(7, 10), v: 8, ty: 0, tp: 0 }); placeTruck(e); e.yaw = e.ty = e.yawT; e.cd = rnd(1.5, 3.5); return e; }
  /* Hücumbot: açık suda devriye */
  function spawnGunboat(lo, hi) {
    for (let k = 0; k < 60; k++) { const a = rnd(0, TAU), d = rnd(lo || 500, hi || 2400), x = (active ? Player.x : 0) + Math.cos(a) * d, z = (active ? Player.z : 0) + Math.sin(a) * d; if (Math.abs(x) > HALF + 900 || Math.abs(z) > HALF + 1200 || !Forms.openWater(x, z, 26)) continue; if (typeof Terrain !== 'undefined' && !Forms.openWater(x, z, 90)) continue; const yaw = rnd(0, TAU); return add('gunboat', x, WATER_Y, z, { yaw, wy: yaw, speed: 12, t: rnd(4, 9), ty: yaw, tp: 0.1, cd: rnd(1, 3) }); }
    return null;
  }
  function spawnColossus() { if (typeof Colossus === 'undefined' || count('colossus')) return null; const s = Colossus.spot(); if (!s) return null; const e = add('colossus', s.x, 0, s.z, { yaw: s.yaw, ty: 0, tp: 0 }); e.hp = e.maxHp = Math.round(KINDS.colossus.hp * (0.7 + 0.3 * diff)); Colossus.begin(e); return e; }
  function spawnBoss() {
    if (boss && boss.alive) return boss;
    const c = SECTORS[City.sectorIdx].core;
    const cx = -HALF + c[0] * PITCH, cz = -HALF + c[1] * PITCH;
    const ang = active ? Math.atan2(Player.z - cz, Player.x - cx) + Math.PI * 0.6 : rnd(0, TAU);
    boss = add('boss', cx + Math.cos(ang) * 760, 285, cz + Math.sin(ang) * 760, { cx, cz, ang, rad: 760, pods: [] });
    boss.hp = boss.maxHp = Math.round(KINDS.boss.hp * (0.6 + 0.4 * diff));
    for (const off of Models.BOSS_PODS) boss.pods.push(add('pod', boss.x, boss.y, boss.z, { parent: boss, off, yaw: 0, pitch: 0 }));
    bossMesh.visible = true;
    bossMesh.material.color.setRGB(1, 1, 1);
    bossDeath = null;
    moveBoss(boss, 0);
    return boss;
  }

  function markHQ(lo, hi) {
    const list = City.buildings;
    for (let k = 0; k < 200; k++) {
      const b = list[Math.floor(Math.random() * list.length)];
      if (!b || !b.alive || b.hq || b.landmark || b.h < 34 || b.h > 135 || b.area < 500) continue;
      if (!okRange(b.cx, b.cz, lo, hi)) continue;
      b.was = [b.kind, b.maxHp, b.pts]; b.hq = true; b.kind = 'İşgal üssü';
      b.maxHp = b.hp = Math.round(b.maxHp * 2.2 + 160);
      b.pts = 1200;
      hqs.push(b);
      return b;
    }
    return null;
  }

  /* ---------------- sorti başlangıcı ---------------- */
  function clear() {
    if (typeof Chase !== 'undefined') Chase.stop(); ents.length = 0; bullets.length = 0; shots.length = 0; ords.length = 0; arcs.length = 0; rains.length = 0; streaks.length = 0; wrecks.length = 0; pending.length = 0;
    for (const b of hqs) { b.hq = false; if (b.alive && b.was) { b.hp = b.was[1] * b.hp / b.maxHp; [b.kind, b.maxHp, b.pts] = b.was; } }
    hqs.length = 0;
    for (const s of City.roofSites) s.used = false;
    for (const s of City.tankSites) s.used = false;
    for (const s of City.openSites) s.used = false;
    boss = null; bossDeath = null; if (typeof Colossus !== 'undefined') Colossus.reset();
    if (bossMesh) bossMesh.visible = false;
    for (const k in spawnT) spawnT[k] = 0;
  }

  function wantCount(kind) {
    const T = S.threat;
    switch (kind) {
      case 'drone': return Math.min(18, Math.round((3 + T * 1.3) * (0.8 + 0.2 * diff)));
      case 'fighter': return T >= 3 ? Math.min(7, Math.round((T - 2) * 0.8 * diff)) : 0;
      case 'turret': return Math.min(26, Math.round(8 + T * 1.5 * diff));
      case 'balloon': return 9;
      case 'truck': return 9;
      case 'armor': return Math.min(11, Math.round((Player.form && Forms.LIST[Player.form].dom === 'land' ? 6 : 3) + T * 0.5 * diff));
      case 'gunboat': return Player.form && Forms.LIST[Player.form].dom === 'sea' ? 7 : 4;
      case 'radar': return 5;
      case 'antenna': return 5;
      case 'tank': return Math.min(40, City.tankSites.length);
    }
    return 0;
  }

  /* Serbest dolaşma: S.free sorti boyunca (etkinlikte de) durur; calm: şu anda düşman, hasar ve cephane sınırı yok */
  const calm = () => !!(S && S.free && active && !Events.on);
  /* gentle: şu anda hasar da yok. Serbest dolaşmada hasar ayrıca açılabilir; çevrimiçi odada hep kapalıdır */
  const gentle = () => calm() && (!Save.opt.hurt || Online.on);
  function lend(v) { v = !!v; if (Save.lend === v) return; Save.lend = v; if (active) Player.refit(); }      // satın alınmamış silahlar da takılı gelir
  /* Sorti sürerken tehditsiz dolaşmaya geçiş ve geri dönüş */
  function roam(v) { v = !!v; if (!S || S.free === v) return; S.free = v; if (!active || Events.on) return; Twister.reset(); wake(); }
  function begin(isActive, free) {
    init();
    clear(); Twister.reset();
    Fx.reset();
    active = !!isActive;
    sector = SECTORS[City.sectorIdx] || SECTORS[0]; diff = sector.diff;
    S = newSortie(); S.free = active && !!(free === undefined ? Save.opt.free : free);
    Models.setFill(Gfx.preset.planeFill);
    lend(S.free); if (S.free) S.quiet = true; else populate();
  }
  /* Etkinlik: hedefler ve görevler çekilir, meydan boş kalır */
  function quiet() { clear(); S.quiet = true; lend(false); S.mission = null; S.combo = 0; S.comboT = 0; S.focus = S.focusB = null; }
  /* Etkinlikten sonra şehir yeniden dolar; puan ve tehdit seviyesi korunur */
  function wake() { clear(); S.quiet = S.free; lend(S.free); S.mission = null; S.missionGap = 4; if (!S.free) populate(); }
  function populate() {
    const wasActive = active;
    active = false;                       // ilk yerleşim oyuncudan bağımsız, tüm şehre yayılır
    for (let i = wantCount('tank'); i > 0; i--) spawnTank();
    for (let i = 0; i < 5; i++) { spawnRadar(); spawnAntenna(); }
    for (let i = wantCount('turret'); i > 0; i--) spawnTurret();
    for (let i = 0; i < 9; i++) { spawnBalloon(); spawnTruck(); }
    for (let i = 0; i < 4; i++) { spawnArmor(); spawnGunboat(300, 2300); }
    for (let i = wantCount('drone'); i > 0; i--) spawnAir('drone');
    active = wasActive;
    if (active) {
      /* kalkış noktasının yakınında hemen ateş açan taret kalmasın */
      for (const e of ents) if (e.kind === 'turret' && playerDist(e.x, e.z) < 420) { e.alive = false; if (e.site) e.site.used = false; }
      sweep();
      markHQ(500, 2600); markHQ(500, 2600);
    }
  }
  function sweep() { let n = 0; for (let i = 0; i < ents.length; i++) if (ents[i].alive) ents[n++] = ents[i]; ents.length = n; }

  /* ---------------- puan, kombo, tehdit ---------------- */
  function comboMult() { return 1 + Math.min(Math.max(S.combo - 1, 0), 8) * 0.25; }
  function rankMult() { return 1 + 0.03 * rankIndex(Save.data.lifetime); }

  function addPoints(pts) {
    const d = Save.data, r0 = rankIndex(d.lifetime);
    if (!S.quiet) S.score += pts; d.bank += pts; d.lifetime += pts;
    const r1 = rankIndex(d.lifetime);
    if (r1 > r0) { Hud.banner('YENİ RÜTBE', RANKS[r1][1], 'good'); Sfx.levelUp(); Save.commit(true); }
    else Save.commit(false);
    let t = 1;
    for (let i = 1; i < THREAT_AT.length; i++) if (S.score / sector.mult >= THREAT_AT[i]) t = i + 1;
    if (t > S.threat) {
      const fightersNow = S.threat < 3 && t >= 3;
      S.threat = t;
      Hud.banner('TEHDİT SEVİYESİ ' + t, fightersNow ? 'Avcı uçakları havalandı' : 'Sürü takviye gönderiyor', 'warn');
      Sfx.threat();
    }
  }

  function award(base, x, y, z, label) {
    if (calm()) { Chase.crime(0.3); return 0; }
    S.combo = S.comboT > 0 ? S.combo + 1 : 1;
    S.comboT = 5;
    if (S.combo > S.bestCombo) S.bestCombo = S.combo;
    const low = Player.lowAlt ? LOW_MULT : 1;
    const mult = sector.mult * comboMult() * low * Save.stat('bonus').k * rankMult();
    const pts = Math.max(5, Math.round(base * mult / 5) * 5);
    addPoints(pts); Chase.crime(0.2);
    Hud.popup(x, y, z, '+' + fmtNum(pts), label, low > 1);
    return pts;
  }

  /* Hedef vurmadan kazanılan prim (iniş) */
  function bonus(pts) { if (S && active) { addPoints(pts); Save.commit(true); } }
  function points(pts) { if (S && active && !GH) addPoints(pts); }

  function countKill(kind) {
    if (calm()) return;
    S.kills[kind] = (S.kills[kind] || 0) + 1;
    S.killCount++;
    Save.data.kills++; if (S.quiet) { Events.kill(kind); return; }
    const m = S.mission;
    if (m && m.def.kinds.indexOf(kind) >= 0) {
      m.got++; m.flash = 1;
      if (m.got >= m.need) completeMission(); else markT = 0;
    }
  }

  /* ---------------- görevler ---------------- */
  function nearestOf(kind, n) {
    const list = [];
    for (const e of ents) if (e.alive && e.kind === kind) list.push(e);
    list.sort((a, b) => (playerDist(a.x, a.z) - playerDist(b.x, b.z)));
    return list.slice(0, n);
  }
  function refreshMarks() {
    const m = S.mission;
    if (!m || !m.def.mark) return;
    if (m.def.id === 'hq') { m.marks = m.hq && m.hq.alive ? [{ x: m.hq.cx, y: m.hq.h + 6, z: m.hq.cz, alive: true, K: { h: 0 } }] : []; return; }
    m.marks = nearestOf(m.def.kinds[0], Math.min(3, m.need - m.got));
  }

  function nextMission() {
    let id;
    if (S.missionIdx < MISSION_ORDER.length) id = MISSION_ORDER[S.missionIdx];
    else if ((S.missionIdx - MISSION_ORDER.length) % 6 === 5) id = 'boss';
    else { do { id = pickOne(MISSION_POOL); } while (id === S.lastMission); }
    if (id === 'fighter' && S.threat < 3) id = 'drone';
    if (id === 'boss' && boss && boss.alive) id = 'drone'; if (id === 'colossus' && typeof Colossus === 'undefined') id = 'boss';
    S.missionIdx++; S.lastMission = id;
    const def = MISSIONS.find(x => x.id === id);
    let n = def.n[0] + Math.floor(Math.random() * (def.n[1] - def.n[0] + 1));
    const m = { def, need: n, got: 0, flash: 0, marks: [], hq: null, reward: Math.round(def.reward * (1 + 0.12 * (S.threat - 1)) / 50) * 50 };
    const k = def.kinds[0];
    if (id === 'hq') {
      m.hq = markHQ(450, 1700) || markHQ(200, 4000);
      if (!m.hq) { S.missionGap = 0.5; return; }
    } else if (id === 'boss') spawnBoss();
    else if (id === 'colossus') { if (!spawnColossus() && !count('colossus')) { S.missionGap = 0.5; return; } }
    else if (id !== 'building') {
      let guard = 0;
      while (count(k) < n && guard++ < 20) {
        let e = null;
        if (k === 'balloon') e = spawnBalloon(300, 1300);
        else if (k === 'drone' || k === 'fighter') e = spawnAir(k);
        else if (k === 'truck') e = spawnTruck(200, 1800);
        else if (k === 'tank') e = spawnTank(0, 9000);
        else if (k === 'radar') e = spawnRadar(250, 2400);
        else if (k === 'turret') e = spawnTurret(300, 2000);
        else if (k === 'antenna') e = spawnAntenna(250, 3000);
        else if (k === 'armor') e = spawnArmor(250, 1600);
        else if (k === 'gunboat') e = spawnGunboat(300, 2600);
        if (!e) break;
      }
      n = Math.min(n, count(k));
      if (n < 1) { S.missionGap = 0.5; return; }
      m.need = n;
    }
    S.mission = m;
    refreshMarks();
    Hud.banner('GÖREV ' + S.missionIdx, def.text(m.need), 'info');
    Sfx.mission();
  }

  function completeMission() {
    const m = S.mission;
    if (!m) return;
    const pts = Math.round(m.reward * sector.mult * Save.stat('bonus').k * rankMult() / 10) * 10;
    S.mission = null; S.missionsDone++; S.missionGap = 4.5;
    addPoints(pts);
    Hud.banner('GÖREV TAMAM', '+' + fmtNum(pts) + ' puan', 'good');
    Sfx.mission();
    Save.commit(true);
  }

  /* ---------------- hasar ve yok etme ---------------- */
  function hurt(e, dmg) {
    if (!e.alive || GH) return false; if (e.kind === 'oyuncu') { e.flash = 0.09; S.focus = e; S.focusB = null; S.focusT = 3; Online.hit(e, dmg); return false; } if (e.weak) dmg *= 2;
    e.hp -= dmg; e.flash = 0.09;
    S.focus = e; S.focusB = null; S.focusT = 3;
    if ((e.kind === 'drone' || e.kind === 'fighter') && e.state !== 2 && Math.random() < 0.3) startBreak(e, 1.6);
    if (e.hp <= 0) { kill(e, true); return true; }
    return false;
  }

  function kill(e, scored) {
    if (!e.alive) return; if (e.kind === 'kacak' && Polis.stall(e)) return;
    e.alive = false;
    if (e.site) e.site.used = false;
    const k = e.kind, x = e.x, y = aimY(e), z = e.z, d = playerDist(x, z);
    if (scored && !(e.K.chase && calm())) { award(e.K.pts, x, y + e.r, z, e.K.name); countKill(k); }
    if (k === 'drone' || k === 'fighter') {
      const big = k === 'fighter';
      Fx.explosion(x, y, z, big ? 1.7 : 1.2); Fx.debris(x, y, z, big ? 9 : 6, 26, [0.18, 0.19, 0.21], big ? 1.5 : 1.1);
      Sfx.explosion(big ? 1.2 : 0.8, d);
      if (Math.random() < 0.6) wrecks.push({
        kind: k, x, y, z, vx: e.vx * 0.8 + rnd(-8, 8), vy: e.vy * 0.5 + rnd(2, 10), vz: e.vz * 0.8 + rnd(-8, 8),
        q: e.q.clone(), wx: rnd(-2, 2), wy: rnd(-1, 1), wz: rnd(-4, 4), t: 0, acc: 0
      });
    } else if (k === 'balloon') {
      Fx.explosion(x, y, z, 0.7, { noSmoke: true }); Fx.debris(x, y, z, 7, 14, [0.8, 0.25, 0.2], 1.3);
      Sfx.pop(d);
    } else if (k === 'tank') {
      pending.push({ t: rnd(0.08, 0.3), x, y: 5, z, rad: 46, dmg: 170, size: 4.2, chain: true });
      Fx.explosion(x, 6, z, 2); Sfx.explosion(1, d);
    } else if (k === 'truck') {
      Fx.explosion(x, 2, z, 1.7); Fx.debris(x, 2, z, 8, 20, [0.25, 0.27, 0.22], 1.3);
      Fx.scorch(x, 0, z, 16); Fx.smokeColumn(x, 1, z, 9, 0.9); Sfx.explosion(1.1, d);
    } else if (k === 'armor') {
      Fx.explosion(x, 2, z, 2.1); Fx.debris(x, 2, z, 12, 24, [0.16, 0.17, 0.19], 1.4); Fx.scorch(x, 0, z, 18); Fx.smokeColumn(x, 1.5, z, 13, 1); Sfx.explosion(1.3, d);
    } else if (k === 'gunboat') {
      Fx.explosion(x, 1, z, 2.6); Fx.splash(x, z, 3); Fx.debris(x, 1, z, 12, 26, [0.2, 0.21, 0.24], 1.5); Fx.smokeColumn(x, WATER_Y + 1, z, 9, 1.3); Sfx.explosion(1.4, d);
    } else if (e.K.chase) { Chase.wreck(e, d);
    } else if (k === 'polhava') { Polis.downed(e); Fx.explosion(x, y, z, 1.9); Fx.debris(x, y, z, 10, 24, [0.7, 0.72, 0.75], 1.1); Sfx.explosion(1.2, d);
    } else if (k === 'colossus') { Colossus.fall(e);
    } else if (k === 'boss') {
      bossDeath = { t: 0, acc: 0, x: e.x, y: e.y, z: e.z, fx: e.fx, fz: e.fz, yaw: e.yaw };
      for (const p of e.pods) if (p.alive) kill(p, false);
      Hud.banner('ZEPLİN DÜŞÜYOR', '', 'good');
    } else if (k === 'pod') {
      Fx.explosion(x, y, z, 1.6); Fx.debris(x, y, z, 6, 22, [0.2, 0.2, 0.22], 1.1); Sfx.explosion(1, d);
    } else {
      /* taret, radar, verici kule */
      const top = e.y + e.K.h * 0.6;
      Fx.explosion(x, top, z, k === 'antenna' ? 2.6 : 2.0);
      Fx.debris(x, top, z, k === 'antenna' ? 14 : 9, 24, [0.3, 0.31, 0.33], 1.4);
      if (e.y < 1) { Fx.scorch(x, 0, z, 20); Fx.smokeColumn(x, 1, z, 10, 1); }
      else Fx.smokeColumn(x, e.y + 1, z, 7, 0.8);
      Sfx.explosion(1.3, d);
    }
    if (d < 400) Player.shake(clamp(90 / (d + 40), 0, 1.2));
  }

  function buildingDown(b) {
    const d = playerDist(b.cx, b.cz);
    Sfx.collapse(d);
    Fx.explosion(b.cx, Math.min(b.h * 0.5, 40), b.cz, 2.4);
    if (!b.mended) { award(b.pts, b.cx, b.h + 8, b.cz, b.kind); countKill(b.hq ? 'hq' : 'building'); domino(b); } if (Online.on) Online.fell(b);
    if (b.hq) { Hud.banner('İŞGAL ÜSSÜ YIKILDI', '', 'good'); }
    for (const e of ents) if (e.alive && e.b === b) kill(e, true);
    if (d < 500) Player.shake(clamp(120 / (d + 60), 0, 1));
  }
  /* Şafak'ın yeniden kurduğu bina: ilkinde yarı puan (yık, kur döngüsü puan kasmasın) */
  function rebuilt(b) { if (!S || b.paid) return; b.paid = true; award(b.pts * 0.5, b.cx, b.h + 8, b.cz, 'Yeniden kuruldu'); }
  /* Devrilen kule komşusunu yıkarsa zincir sayılır */
  function domino(b) {
    if (!b.gen) return; S.dom = S.domT > 0 ? S.dom + 1 : 2; S.domT = 9; if (S.dom > (S.domBest || 0)) S.domBest = S.dom; Hud.banner('DOMİNO ×' + S.dom, 'Kule komşusunu devirdi', 'gold'); addPoints(100 * S.dom); Hud.popup(b.cx, b.h * 0.6 + 14, b.cz, '+' + fmtNum(100 * S.dom), 'Domino', false);
  }
  function hurtBuilding(b, dmg) {
    if (!b || !b.alive || GH) return;
    S.focusB = b; S.focus = null; S.focusT = 3;
    if (City.hurt(b, dmg)) buildingDown(b); else if (Online.on) Online.dent(b, dmg);
  }

  function explode(x, y, z, rad, dmg, size, chain, ark) {
    if (!(Math.abs(x) < 2e4 && Math.abs(y) < 2e4 && Math.abs(z) < 2e4)) return;
    const d = playerDist(x, z);
    const land = City.isLand(x, z);
    if (ark) { if (!land && y < 3) Fx.splash(x, z, size); Fx.nova(x, y + 0.5, z, size, ark); }
    else if (!land && y < 3) { Fx.splash(x, z, size); Fx.explosion(x, y + 1, z, size * 0.6, { noSmoke: true }); }
    else Fx.explosion(x, y, z, size);
    if (ark) Sfx.nova(size, d); else Sfx.explosion(size * 0.55, d);
    if (land && y < 6 && Math.abs(x) < HALF && Math.abs(z) < HALF) Fx.scorch(x, 0, z, rad * 0.9);
    if (!ark || size > 1) Fx.debris(x, y + 1, z, Math.round((5 + size * 4) * (ark ? 0.5 : 1)), 18 + size * 6, [0.17, 0.16, 0.145], 0.26 + size * 0.17);
    if (d < 600) Player.shake(clamp(size * 55 / (d + 40), 0, 1.5)); if (!GH && S && S.free && dmg > 30) Chase.crime(0.1);
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive) continue;
      caps(e);
      const dd = Math.sqrt(segSeg2(x, y, z, x, y, z, A0x, A0y, A0z, A1x, A1y, A1z)) - e.r;
      if (dd < rad) hurt(e, dmg * (dd <= 0 ? 1 : Math.max(0.25, 1 - dd / rad)));
    }
    City.blast(x, y, z, rad, (b, k) => { hurtBuilding(b, dmg * (0.35 + 0.65 * k)); if (b.alive && dmg > 18) Wreck.hole(b, x, y, z, clamp(rad * 0.2 + dmg * 0.006, 1.6, 6.5)); });
    City.smashNear(x, z, Math.min(16, rad * 0.55), (t) => { if (!t.dead && y - (t.it.y || 0) < 14) { const ex = t.x - x, ez = t.z - z, l = Math.hypot(ex, ez) || 1, f = 9 + dmg * 0.02; City.breakIt(t, ex / l * f, ez / l * f); } });
    Traffic.blast(x, y, z, rad, dmg); if (!GH) Race.blast(x, y, z, rad);
    if (chain && Player.alive && !Player.safe) {
      const pd = Math.hypot(x - Player.x, y - Player.y, z - Player.z);
      if (pd < rad * 0.75) Player.damage(14 * (1 - pd / (rad * 0.75)) + 4, x, y, z);
    }
  }

  /* Sarsıntı: ateşsiz darbe (yumruk, yere çakılma, ezme). air: havadakilere de vurur. soft: insan boyunda birinin konması; arabaları iter, binaya ve ağaca dokunmaz */
  function shock(x, y, z, rad, dmg, air, soft) {
    for (let i = 0; i < ents.length; i++) { const e = ents[i]; if (!e.alive || (!air && e.K.air)) continue; caps(e); const dd = Math.sqrt(segSeg2(x, y, z, x, y, z, A0x, A0y, A0z, A1x, A1y, A1z)) - e.r; if (dd < rad) hurt(e, dmg * (dd <= 0 ? 1 : Math.max(0.3, 1 - dd / rad))); }
    if (!soft) City.blast(x, y, z, rad, (b, k) => { hurtBuilding(b, dmg * (0.3 + 0.7 * k)); });
    City.smashNear(x, z, Math.min(16, rad), (t) => { if (!t.dead && y - (t.it.y || 0) < 14 && !(soft && t.hold > 4)) { const ex = t.x - x, ez = t.z - z, l = Math.hypot(ex, ez) || 1, f = 6 + dmg * 0.02; City.breakIt(t, ex / l * f, ez / l * f); } });
    Traffic.blast(x, y, z, rad, soft ? Math.min(dmg, 16) : dmg); if (!GH) Race.blast(x, y, z, rad);
  }

  /* UFO'nun yuttuğu düşman: patlamadan yok olur, puanı yazılır */
  function take(e) { if (!e.alive) return; e.alive = false; if (e.site) e.site.used = false; award(e.K.pts, e.x, e.y + 2, e.z, e.K.name + ' kaçırıldı'); countKill(e.kind); }
  /* Yerinden sökülen düşman: artık bir binaya ya da mevziye bağlı değildir */
  function pluck(e) { if (e.yg === undefined) e.yg = e.y; e.fv = 0; e.b = null; if (e.site) { e.site.used = false; e.site = null; } }
  /* Yere inen devriye aracı en yakın caddeye döner; cadde uzaksa indiği yerde kalır */
  function reseat(e) {
    if (e.kind !== 'truck' && e.kind !== 'armor') return; e.stuck = false; let best = null; for (const ax of [0, 1]) { const u = ax ? e.x : e.z, k = Math.round((u + HALF) / PITCH), d = u - (-HALF + k * PITCH); if (Math.abs(d) < 15 && e.y < 1.5 && Math.abs(e.x) < HALF - 40 && Math.abs(e.z) < HALF - 40 && lineOk(ax, k) && (!best || Math.abs(d) < Math.abs(best.d))) best = { ax, k, d }; }
    if (!best) { e.stuck = true; e.vx = e.vz = 0; return; } const x = e.x, z = e.z; e.axis = best.ax; e.line = best.k; e.dir = (best.ax ? -best.d : best.d) < 0 ? -1 : 1; e.p = best.ax ? e.z : e.x; placeTruck(e); e.rx = x - e.x; e.rz = z - e.z; e.ro = 1;
  }
  /* Çekim ışınındaki ya da havadan düşen kara düşmanı; true: yapay zekâ bu kare çalışmaz */
  function lifted(e, dt) {
    if (e.yg === undefined) return false; if (e.lift > 0) { e.lift -= dt; e.fv = 0; return true; }
    e.fv = (e.fv || 0) - 26 * dt; e.y += e.fv * dt; e.x += (e.lx || 0) * dt; e.z += (e.lz || 0) * dt; const land = City.isLand(e.x, e.z, e.y), gy = land ? City.floorAt(e.x, e.z, e.y) : WATER_Y; if (e.y > gy) return true; const v = -e.fv; e.y = gy; e.yg = undefined; e.fv = 0; if (!land && e.kind !== 'gunboat') { Fx.splash(e.x, WATER_Y, e.z, 2.4); Sfx.splash(0.9); kill(e); return true; } if (v > 13) { const X = e.x, Y = e.y, Z = e.z; Fx.explosion(X, Y + 1, Z, 0.8 + v * 0.02, { noSmoke: true }); shock(X, Y, Z, 6 + v * 0.18, 30 + v * 7, false); } if (e.alive) reseat(e); if (v > 7 && e.alive) { Sfx.thud(clamp(v / 30, 0.2, 1)); Fx.sparks(e.x, e.y + 1, e.z, 12, 16); hurt(e, v * v * 0.55); } return true;
  }

  /* ---------------- oyuncu silahları ---------------- */
  /* Ağören'in iğnesi: ince ışık çizgisi */
  function fireNeedle(x, y, z, dx, dy, dz, speed, dmg, col) { if (Online.on) Online.shot(0, x, y, z, dx, dy, dz, speed); bullets.push({ x, y, z, dx, dy, dz, speed, life: 1.1, dmg, col }); }
  /* Işık ağına dolanan düşman: yerdeki durur, uçan düşer; ağ sıkıştıkça zarar verir. Dev düşman yalnızca zarar görür */
  function tangle(e, sec, col) { if (!e.alive) return; if (e.kind === 'oyuncu' || e.kind === 'boss' || e.kind === 'colossus' || e.kind === 'pod') { hurt(e, Save.stat('gun').dmg * (e.kind === 'oyuncu' ? 7 : 22)); if (e.kind === 'oyuncu') Online.snare(e, col); return; } e.tang = sec; e.tcol = col; e.tv = Math.min(0, e.vy || 0); hurt(e, Save.stat('gun').dmg * 4); }
  function bound(e, dt) {
    e.tang -= dt; hurt(e, e.maxHp * 0.08 * dt); if (!e.alive) return true; if (e.K.air) { e.tv = (e.tv || 0) - 11 * dt; const f = Math.exp(-1.1 * dt); e.vx *= f; e.vz *= f; e.vy = e.tv; e.x += e.vx * dt; e.y += e.tv * dt; e.z += e.vz * dt; e.roll = (e.roll || 0) + dt * 2.2; const g = City.isLand(e.x, e.z, e.y) ? City.floorAt(e.x, e.z, e.y) : WATER_Y; if (e.y < g + 1) { Fx.explosion(e.x, g + 1, e.z, 1.1); kill(e, true); } }
    else if (e.c) { const f = Math.exp(-2.6 * dt); e.vx *= f; e.vz *= f; e.x += e.vx * dt; e.z += e.vz * dt; } else e.vx = e.vz = 0; return true;
  }
  /* Sarılı düşmanın çevresindeki ışık telleri */
  function cocoon(e) { const c = e.tcol, k = 7 * Math.min(1, e.tang * 2), y = aimY(e), R = e.r * 0.72 + 0.35, H = Math.max(R, e.K.h * 0.5), t = S.time * 0.8 + e.id; for (let j = 0; j < 4; j++) { const ti = j * 0.79 + 0.3, a0 = t * (j & 1 ? 1 : -1); let X = 0, Y = 0, Z = 0; for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU + a0, u = Math.cos(a) * R, v = Math.sin(a), x = e.x + u * Math.cos(ti), z = e.z + u * Math.sin(ti), h = y + v * H; if (i) { const dx = x - X, dy = h - Y, dz = z - Z, l = Math.hypot(dx, dy, dz) || 1; laser(X, Y, Z, dx / l, dy / l, dz / l, l * 1.06, 0.05, c.r * k, c.g * k, c.b * k); } X = x; Y = h; Z = z; } } }
  function fireBullet(x, y, z, dx, dy, dz, speed, dmg) { if (Online.on) Online.shot(0, x, y, z, dx, dy, dz, speed); bullets.push({ x, y, z, dx, dy, dz, speed, life: 1.15, dmg }); }
  function fireRocket(x, y, z, dx, dy, dz, v0, st) {
    if (Online.on) Online.shot(2, x, y, z, dx, dy, dz, v0 + 40, st.rad);
    ords.push({ type: 0, x, y, z, dx, dy, dz, vx: 0, vy: 0, vz: 0, speed: v0 + 40, life: 3.2, dmg: st.dmg, rad: st.rad, target: null, t: 0, acc: 0 });
  }
  function fireMissile(x, y, z, dx, dy, dz, v0, st, target) {
    if (Online.on) Online.shot(3, x, y, z, dx, dy, dz, v0 + 30, 20, target);
    ords.push({ type: 1, x, y, z, dx, dy, dz, vx: 0, vy: 0, vz: 0, speed: v0 + 30, life: 7.5, dmg: st.dmg, rad: 20, target: target || null, t: 0, acc: 0 });
  }
  function dropBomb(x, y, z, vx, vy, vz, st) {
    if (Online.on) Online.shot(4, x, y, z, vx, vy, vz, 0, st.rad);
    ords.push({ type: 2, x, y, z, dx: 0, dy: -1, dz: 0, vx, vy, vz, speed: 0, life: 14, dmg: st.dmg, rad: st.rad, target: null, t: 0, acc: 0 });
  }

  /* Tank mermisi: hızlı, hafif düşer, çarptığı yerde patlar */
  /* aim: hedef noktanın uzaklığı; mermi düşüşü (7 m/s²) kadar yukarı atılır */
  const far = (x, y, z) => Math.hypot(Player.aimPx - x, Player.aimPy - y, Player.aimPz - z);
  function fireShell(x, y, z, dx, dy, dz, v, dmg, rad, aim) { if (aim > 0) dy += 3.5 * Math.min(aim, 1200) / (v * v); if (Online.on) Online.shot(5, x, y, z, dx, dy, dz, v, rad); ords.push({ type: 3, x, y, z, dx, dy, dz, vx: 0, vy: 0, vz: 0, speed: v, life: 4, dmg, rad, target: null, t: 0, acc: 0 }); }
  /* Uçaksavar mermisi: hedefe yaklaşınca ya da süresi dolunca havada patlar */
  function fireFlak(x, y, z, dx, dy, dz, v, dmg, fuse) { if (Online.on) Online.shot(1, x, y, z, dx, dy, dz, v, fuse > 0 ? fuse + 0.06 : 1.7); bullets.push({ x, y, z, dx, dy, dz, speed: v, life: fuse > 0 ? fuse + 0.04 + Math.random() * 0.05 : 1.7, dmg, flak: true }); }
  function burst(b) {
    const x = b.x, y = b.y, z = b.z; Gfx.fire.emit(x, y, z, 0, 0, 0, 0.1, 5, 9, 8, 5, 2, 1, 0, 0); for (let i = 0; i < 5; i++) { const g = rnd(0.05, 0.12); Gfx.smoke.emit(x + rnd(-1, 1), y + rnd(-1, 1), z + rnd(-1, 1), rnd(-5, 5), rnd(-4, 5), rnd(-5, 5), rnd(0.9, 1.9), 1.6, 6.5, g, g, g, 0.6, 2.4, 0.5); }
    for (let i = 0; i < 5; i++) { const a = rnd(0, TAU), u = rnd(-1, 1), k = Math.sqrt(1 - u * u), s = rnd(24, 60); Gfx.fire.emit(x, y, z, Math.cos(a) * k * s, u * s, Math.sin(a) * k * s, rnd(0.15, 0.35), 0.5, 0.1, 9, 6, 2, 1, 2, -10); }
    Sfx.airburst(playerDist(x, z)); for (let i = 0; i < ents.length; i++) { const e = ents[i]; if (!e.alive || !e.K.air) continue; caps(e); const d = Math.sqrt(segSeg2(x, y, z, x, y, z, A0x, A0y, A0z, A1x, A1y, A1z)) - e.r; if (d < 11) { hurt(e, b.dmg * (d <= 2 ? 1.6 : 1.6 - d * 0.09)); if (!GH) Hud.hitMark(); } }
  }
  /* Işık renkleri atanın temasından: NA mor yan, NB mavi yan, NW öz */
  let NA = null, NB = null, NW = null; function neon(g) { const L = Look.neon(g ? g.neo || 0 : -1); [NA, NB, NW] = L; return L; }
  /* Işık oku. k: yayın gerginliği. target ya da pt varsa avcı oktur: önce açılır, sonra döner. dmg'yi yalnızca atan yazar */
  function arrow(x, y, z, dx, dy, dz, v, dmg, rad, k, target, pt) { return { type: 5, x, y, z, ox: x, oy: y, oz: z, dx, dy, dz, vx: 0, vy: 0, vz: 0, speed: v, life: 5, dmg, rad, k, target: target || null, pt: pt || null, seek: !!(target || pt), h: [], n: 0, t: 0, acc: 0 }; }
  function fireArrow(x, y, z, dx, dy, dz, v, dmg, rad, k, target, pt) { if (Online.on) { if (pt && !target) Online.shot(8, x, y, z, pt.x - x, pt.y - y, pt.z - z, v, rad); else Online.shot(8, x, y, z, dx, dy, dz, v, rad, target); } ords.push(arrow(x, y, z, dx, dy, dz, v, dmg, rad, k, target, pt)); }
  function stepArrow(o, dt) {
    if (o.seek) {
      o.speed = Math.min(310, o.speed + 260 * dt); if (o.target && !o.target.alive) { const x = o.target.x, y = o.target.y, z = o.target.z; o.target = near3(x, y, z, 170, null); if (!o.target) o.pt = { x, y, z }; } const t = o.target, q = t || o.pt;
      if (q && o.t > 0.14) {
        let tx = q.x - o.x, ty = (t ? aimY(t) : q.y) - o.y, tz = q.z - o.z; const d = Math.hypot(tx, ty, tz) || 1; if (t) { const s = Math.min(1, d / o.speed); tx += t.vx * s; ty += t.vy * s; tz += t.vz * s; } else if (d < 24) o.pt = null; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
        const a = Math.acos(clamp(o.dx * tx + o.dy * ty + o.dz * tz, -1, 1)); if (a > 0.001) { const k = Math.min(1, (2.2 + o.t * 6) * dt / a); o.dx += (tx - o.dx) * k; o.dy += (ty - o.dy) * k; o.dz += (tz - o.dz) * k; const n = Math.hypot(o.dx, o.dy, o.dz) || 1; o.dx /= n; o.dy /= n; o.dz /= n; } if (t && d < t.r + 5) o.life = -1;
      }
      const e = o.h[o.h.length - 1]; if (!e || Math.hypot(e[0] - o.x, e[1] - o.y, e[2] - o.z) > 4.5) { o.h.push([o.x, o.y, o.z]); if (o.h.length > 15) o.h.shift(); }
    } else if (!o.rain) o.dy -= 5 * dt / o.speed;
    o.acc += dt; if (!o.rain && o.acc > 0.03) { o.acc = 0; neon(o.g); const c = Math.random() < 0.5 ? NA : NB; Gfx.fire.emit(o.x, o.y, o.z, rnd(-3, 3), rnd(-3, 3), rnd(-3, 3), 0.45, 0.5 + 0.5 * o.k, 0.06, c[0] * 7, c[1] * 7, c[2] * 7, 1, 1, 0); }
  }
  function near3(x, y, z, r, skip) { let b = null, bd = r * r; for (const e of ents) { if (!e.alive || e === SKIP || e.pal || (skip && skip.includes(e))) continue; const dx = e.x - x, dy = aimY(e) - y, dz = e.z - z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; b = e; } } return b; }
  /* Şimşek çizgisi: dur saniye boyunca titreşir (0: yalnız bu kare) */
  const arcs = [], rains = [], streaks = []; function zapLine(ax, ay, az, bx, by, bz, dur, w, g) { if (arcs.length < 60) arcs.push({ ax, ay, az, bx, by, bz, t: dur || 0, d: dur || 0.001, w: w || 0.42, g: g || null }); }
  /* İsabet noktasından yakındaki hedeflere sıçrar; yakında hedef yoksa yere ve duvarlara çakar */
  function chain(x, y, z, dmg, n, reach, first, g) {
    const L = neon(g), used = first ? [first] : []; let px = x, py = y, pz = z, k = 0; if (GH) { const m = Online.me; if (m.alive && Math.hypot(m.x - x, m.y - y, m.z - z) < reach) zapLine(x, y, z, m.x, m.y + m.K.h * 0.5, m.z, 0.26, 0, g); }
    for (; k < n; k++) { const e = near3(px, py, pz, reach, used); if (!e) break; used.push(e); const ty = aimY(e); zapLine(px, py, pz, e.x, ty, e.z, 0.26, 0.5, g); Fx.glow(e.x, ty, e.z, 6, 0.2, L[2][0] * 6, L[2][1] * 5, L[2][2] * 8); px = e.x; py = ty; pz = e.z; hurt(e, dmg * Math.pow(0.82, k)); if (!GH) Hud.hitMark(); }
    if (k < 2) for (let i = 0; i < 3 - k; i++) { const a = rnd(0, TAU), r = rnd(9, 22), gx = x + Math.cos(a) * r, gz = z + Math.sin(a) * r, gy = Math.max(City.groundY(gx, gz), WATER_Y), up = y - gy > 30; zapLine(x, y, z, gx, up ? y + rnd(-14, 10) : gy, gz, 0.2, 0.3, g); }
    Sfx.zap(0.7, playerDist(x, z));
  }
  /* Ok yağmuru: gösterilen yerin üstünde ışık çemberi açılır, otuz ok iner (altın açıyla dizilir, herkeste aynı yere düşer) */
  const RAIN = 34, RAIN_R = 27, RAIN_H = 92; function arrowRain(x, y, z, dmg, g) { if (!g && Online.on) Online.shot(9, x, y, z, 0, -1, 0, 0, RAIN_R); if (rains.length < 12) rains.push({ x, y, z, dmg, t: 0, n: 0, g: g || null }); Sfx.zap(0.8, playerDist(x, z)); }
  function drawRain(r) {
    const k = clamp(r.t * 3, 0, 1) * clamp((2.5 - r.t) * 2, 0, 1); neon(r.g);
    /* açılışta gökten inen ışık sütunu, sonra dönen kapı çemberleri */
    if (r.t < 0.55) { const q = 1 - r.t / 0.55; laser(r.x, r.y, r.z, 0.15, 0.9866, -0.064, RAIN_H * 1.02, 5.5 * q, (NA[0] + NB[0]) * 2.1 * q, (NA[1] + NB[1]) * 2.1 * q, (NA[2] + NB[2]) * 2.1 * q); laser(r.x, r.y, r.z, 0.15, 0.9866, -0.064, RAIN_H * 1.02, 1.7 * q, NW[0] * 11 * q, NW[1] * 11 * q, NW[2] * 11 * q); }
    for (const [up, R, w, sp] of [[0.7, RAIN_R, 0.7, 0.7], [0.7, RAIN_R * 0.62, 0.45, -1.2], [RAIN_H, RAIN_R * 1.12, 1.9, -1.1], [RAIN_H, RAIN_R * 0.78, 1.1, 1.6], [RAIN_H + 7, RAIN_R * 0.5, 1.3, -2.1]]) { const N = up > 1 ? 18 : 26; for (let j = 0; j < N; j++) { if (up < 1 && j % 4 === 3) continue; const a0 = j / N * TAU + r.t * sp, a1 = a0 + TAU / N * (up < 1 ? 0.8 : 0.72), cx = up > 1 ? 14 : 0, cz = up > 1 ? -6 : 0, x0 = r.x + cx + Math.cos(a0) * R * k, z0 = r.z + cz + Math.sin(a0) * R * k, x1 = r.x + cx + Math.cos(a1) * R * k, z1 = r.z + cz + Math.sin(a1) * R * k, l = Math.hypot(x1 - x0, z1 - z0) || 1, c = j & 1 ? NA : NB; laser(x0, r.y + up, z0, (x1 - x0) / l, 0, (z1 - z0) / l, l, w, c[0] * 7 * k, c[1] * 7 * k, c[2] * 7 * k); } }
    /* kapıdan süzülen ışık yağmuru: yalnızca görüntü, asıl okların arasını doldurur */
    const f = clamp((r.t - 0.4) * 5, 0, 1) * clamp((2.4 - r.t) * 3, 0, 1); if (f <= 0) return; const N = Gfx.quality === 'low' ? 18 : rains.length > 3 ? 14 : 46;
    for (let j = 0; j < N; j++) { const s = r.t * 2.2 + j * 0.618034, p = s % 1, a = j * 2.39996 + Math.floor(s) * 1.7, q = Math.sqrt((j + 0.5) / N) * RAIN_R * 1.08, h = RAIN_H * (1 - p), e = Math.min(1, p * 6) * Math.min(1, (1 - p) * 5) * f * 6.5, c = j & 1 ? NA : NB; laser(r.x + Math.cos(a) * q + 14 * (1 - p), r.y + h, r.z + Math.sin(a) * q - 6 * (1 - p), 0.15, 0.9866, -0.064, Math.min(12 + (j % 5) * 3, RAIN_H - h + 2), 0.36, c[0] * e, c[1] * e, c[2] * e); }
  }
  function updRains(dt) {
    for (let i = rains.length - 1; i >= 0; i--) {
      const r = rains[i]; r.t += dt; while (r.n < RAIN && r.t > 0.45 + r.n * 0.048) { const a = r.n * 2.39996, q = Math.sqrt((r.n * 7 % RAIN + 0.5) / RAIN) * RAIN_R, o = arrow(r.x + Math.cos(a) * q + 14, r.y + RAIN_H, r.z + Math.sin(a) * q - 6, -0.15, -0.9866, 0.064, 230, r.dmg, 7.5, 0.35); o.rain = true; o.life = 1.6; o.g = r.g; ords.push(o); r.n++; }
      if (r.t > 2.5) { rains.splice(i, 1); continue; }
      if (r.n < RAIN && Math.random() < dt * 9) { const a = rnd(0, TAU), q = rnd(0, RAIN_R); zapLine(r.x + 14 + Math.cos(a) * q, r.y + RAIN_H, r.z - 6 + Math.sin(a) * q, r.x + 14 - Math.cos(a) * q, r.y + RAIN_H + rnd(-6, 6), r.z - 6 - Math.sin(a) * q, 0.14, 0.9, r.g); }
    }
    for (let i = arcs.length - 1; i >= 0; i--) { arcs[i].t -= dt; if (arcs[i].t < -dt * 1.5) arcs.splice(i, 1); }
    for (let i = streaks.length - 1; i >= 0; i--) { streaks[i].t += dt; if (streaks[i].t > 0.32 + 0.4 * streaks[i].k) streaks.splice(i, 1); }
  }
  /* Kırık şimşek çizgisi: her karede yeniden kırılır, bir iki dalı olur */
  function drawArc(a) {
    const dx = a.bx - a.ax, dy = a.by - a.ay, dz = a.bz - a.az, l = Math.hypot(dx, dy, dz); if (l < 0.5) return; const n = clamp(Math.round(l / 5), 3, 14), k = clamp(a.t / a.d, 0.25, 1), j = Math.min(4, l * 0.07); let x = a.ax, y = a.ay, z = a.az; neon(a.g);
    for (let i = 1; i <= n; i++) { const u = i / n, s = i === n ? 0 : j, X = a.ax + dx * u + rnd(-s, s), Y = a.ay + dy * u + rnd(-s, s), Z = a.az + dz * u + rnd(-s, s), q = Math.hypot(X - x, Y - y, Z - z) || 1, ux = (X - x) / q, uy = (Y - y) / q, uz = (Z - z) / q; laser(x, y, z, ux, uy, uz, q * 1.03, a.w, NW[0] * 9 * k, NW[1] * 7.5 * k, NW[2] * 11 * k); if (Math.random() < 0.22) { const bx = ux + rnd(-1, 1), by = uy + rnd(-1, 1), bz = uz + rnd(-1, 1), bl = Math.hypot(bx, by, bz) || 1; laser(X, Y, Z, bx / bl, by / bl, bz / bl, rnd(1.5, 5), a.w * 0.5, NA[0] * 6 * k, NA[1] * 6 * k, NA[2] * 6 * k); } x = X; y = Y; z = Z; }
  }
  /* Okun gövdesi ve izi: düz giden okun çevresinde iki ışık sarmalı, avcı okun arkasında kıvrılan şerit */
  function drawArrow(o) {
    neon(o.g); const k = o.k, c = Gfx.camera.position, far = Math.hypot(o.x - c.x, o.y - c.y, o.z - c.z); laser(o.x - o.dx * (7 + 6 * k), o.y - o.dy * (7 + 6 * k), o.z - o.dz * (7 + 6 * k), o.dx, o.dy, o.dz, 8 + 8 * k, 0.34 + 0.4 * k, NW[0] * 13, NW[1] * 13, NW[2] * 13);
    if (o.rain) { const L = Math.min(46, o.t * o.speed), m = o.x + o.z & 1 ? NA : NB; if (L > 2) { laser(o.x - o.dx * L, o.y - o.dy * L, o.z - o.dz * L, o.dx, o.dy, o.dz, L, 0.75, m[0] * 6.5, m[1] * 6.5, m[2] * 6.5); laser(o.x - o.dx * L * 0.5, o.y - o.dy * L * 0.5, o.z - o.dz * L * 0.5, o.dx, o.dy, o.dz, L * 0.5, 0.4, NW[0] * 9, NW[1] * 9, NW[2] * 9); } return; }
    if (o.seek) { let e = [o.x, o.y, o.z]; for (let i = o.h.length - 1, m = 0; i >= 0; i--, m++) { const p = o.h[i], dx = e[0] - p[0], dy = e[1] - p[1], dz = e[2] - p[2], l = Math.hypot(dx, dy, dz); if (l > 0.3) { const f = 1 - m / 15, q = 7 * f; laser(p[0], p[1], p[2], dx / l, dy / l, dz / l, l * 1.03, 0.5 * f + 0.1, lerp(NA[0], NB[0], f) * q, lerp(NA[1], NB[1], f) * q, lerp(NA[2], NB[2], f) * q); } e = p; } return; }
    if (far < 2600) streak(o.ox, o.oy, o.oz, o.x, o.y, o.z, k, o.speed, 0, o.g);
  }
  /* Okun geçtiği yerde birkaç an asılı kalan ışık sarmalı: gerideki kısmı genişler ve söner. age: ok saplandıktan sonra geçen süre */
  function streak(x0, y0, z0, x1, y1, z1, k, v, age, g) {
    neon(g);
    let dx = x1 - x0, dy = y1 - y0, dz = z1 - z0; const D = Math.hypot(dx, dy, dz); if (D < 4) return; dx /= D; dy /= D; dz /= D; const R = v * (0.32 + 0.4 * k), a = Math.max(0, D + age * v - R), L = D - a; if (L < 1) return;
    const n = clamp(Math.ceil(L / 5.2), 3, 44), f = (d) => clamp(1 - (D - d + age * v) / R, 0, 1); let ax = dz, az = -dx; const al = Math.hypot(ax, az); if (al > 0.01) { ax /= al; az /= al; } else { ax = 1; az = 0; } const bx = -dy * az, by = dx * az - dz * ax, bz = dy * ax;
    for (let i = 0, m = Math.max(1, n >> 2); i < m; i++) { const d = a + L * i / m, q = f(d + L / m * 0.5); laser(x0 + dx * d, y0 + dy * d, z0 + dz * d, dx, dy, dz, L / m * 1.02, (0.14 + 0.36 * k) * (0.4 + 0.6 * q), (NA[0] + NB[0]) * 3.4 * q * q, (NA[1] + NB[1]) * 3.4 * q * q, (NA[2] + NB[2]) * 3.4 * q * q); }
    if (k < 0.3) return; for (const s of [0, Math.PI]) { const C = s ? NA : NB; let X = 0, Y = 0, Z = 0; for (let i = 0; i <= n; i++) { const d = a + L * i / n, q = f(d), r = 0.22 + (0.4 + 1.9 * k) * Math.pow(1 - q, 0.6), p = d * 0.135 - Gfx.time * 9 + s, cs = Math.cos(p) * r, sn = Math.sin(p) * r, x = x0 + dx * d + ax * cs + bx * sn, y = y0 + dy * d + by * sn, z = z0 + dz * d + az * cs + bz * sn; if (i) { const ex = x - X, ey = y - Y, ez = z - Z, l = Math.hypot(ex, ey, ez) || 1, b = Math.pow(q, 1.3); if (b > 0.02) laser(X, Y, Z, ex / l, ey / l, ez / l, l * 1.05, 0.18 + 0.2 * k, C[0] * 8 * b, C[1] * 8 * b, C[2] * 8 * b); } X = x; Y = y; Z = z; } }
  }
  /* Torpido: su yüzeyinin hemen altında gider, deniz hedefine döner */
  function fireTorpedo(x, z, dx, dz, dmg, rad, target, y) { const l = Math.hypot(dx, dz) || 1; if (Online.on) Online.shot(6, x, y === undefined ? WATER_Y - 1.4 : y, z, dx / l, 0, dz / l, 26, rad, target); ords.push({ type: 4, x, y: y === undefined ? WATER_Y - 1.4 : y, z, dx: dx / l, dy: 0, dz: dz / l, vx: 0, vy: 0, vz: 0, speed: 26, life: 16, dmg, rad, target: target || null, t: 0, acc: 0 }); }
  /* Işın: hedef, bina ve zeminle ilk kesişim */
  const RY = { t: 0, x: 0, y: 0, z: 0, e: null, b: null, ground: false, nx: 0, ny: 1, nz: 0 };
  function ray(ox, oy, oz, dx, dy, dz, max, fat) {
    RY.t = max; RY.e = RY.b = null; RY.ground = false; RY.nx = -dx; RY.ny = -dy; RY.nz = -dz; const bx = ox + dx * max, by = oy + dy * max, bz = oz + dz * max; if (City.segmentHit(ox, oy, oz, bx, by, bz)) { const h = City.hit; RY.t = h.t * max; RY.b = h.b; RY.nx = h.nx; RY.ny = h.ny; RY.nz = h.nz; }
    const e = segEnts(ox, oy, oz, bx, by, bz, fat || 0.6); if (e && hitS * max < RY.t) { RY.t = hitS * max; RY.e = e; RY.b = null; RY.nx = -dx; RY.ny = -dy; RY.nz = -dz; }
    if (dy < -1e-4) { const g = (oy - City.groundY(ox + dx * RY.t, oz + dz * RY.t)) / -dy; if (g < RY.t) { RY.t = Math.max(0, g); RY.ground = true; RY.e = RY.b = null; RY.nx = RY.nz = 0; RY.ny = 1; } }
    RY.x = ox + dx * RY.t; RY.y = oy + dy * RY.t; RY.z = oz + dz * RY.t; return RY;
  }
  /* Koni biçimli hasar (alev, şok dalgası): dmg = bu karedeki hasar */
  function cone(x, y, z, dx, dy, dz, len, cos, dmg) {
    for (let i = 0; i < ents.length; i++) { const e = ents[i]; if (!e.alive) continue; const ex = e.x - x, ey = aimY(e) - y, ez = e.z - z, d = Math.hypot(ex, ey, ez); if (d - e.r > len) continue; if (d < e.r + 3 || (ex * dx + ey * dy + ez * dz) / d > cos - e.r / d * 0.7) hurt(e, dmg); }
    const r = ray(x, y, z, dx, dy, dz, len, 0.1); if (r.b) hurtBuilding(r.b, dmg * 0.8); if (typeof Traffic !== 'undefined') Traffic.burn(x, y, z, dx, dy, dz, len, cos, dmg); City.smashNear(x + dx * len * 0.5, z + dz * len * 0.5, len * 0.3, (t) => { if (!t.dead && Math.random() < dmg * 0.02) City.breakIt(t, dx * 7, dz * 7); });
  }
  /* Bu karede çizilecek ışın çizgileri (lazer, çekim ışını kenarı) */
  const lasers = []; function laser(x, y, z, dx, dy, dz, len, w, r, g, b, fat) { lasers.push([x + dx * len / 2, y + dy * len / 2, z + dz * len / 2, dx, dy, dz, len, w, r, g, b, fat || 0]); }
  function enemyShell(x, y, z, tx, ty, tz, dmg, v, rad) { let dx = tx - x, dy = ty - y, dz = tz - z; const d = Math.hypot(dx, dy, dz) || 1; dx = dx / d + rnd(-0.02, 0.02); dy = dy / d + rnd(-0.008, 0.012); dz = dz / d + rnd(-0.02, 0.02); shots.push({ x, y, z, vx: dx * v, vy: dy * v, vz: dz * v, life: 4.5, dmg, rad }); Fx.glow(x, y, z, 6, 0.09, 8, 4, 1.4); Gfx.flash(x, y, z, 900, 0.14, 0xff9040); for (let i = 0; i < 4; i++) Gfx.smoke.emit(x, y, z, dx * rnd(4, 16), dy * 8 + 1, dz * rnd(4, 16), 0.9, 0.7, 3.4, 0.5, 0.48, 0.45, 0.35, 2.5, 0.5); Sfx.enemyShot(Math.hypot(x - Player.x, y - Player.y, z - Player.z)); }

  function enemyShot(x, y, z, tx, ty, tz, dmg, spread) {
    let dx = tx - x, dy = ty - y, dz = tz - z;
    let d = Math.hypot(dx, dy, dz) || 1;
    dx = dx / d + rnd(-spread, spread); dy = dy / d + rnd(-spread, spread); dz = dz / d + rnd(-spread, spread);
    d = Math.hypot(dx, dy, dz);
    shots.push({ x, y, z, vx: dx / d * SHOT_V, vy: dy / d * SHOT_V, vz: dz / d * SHOT_V, life: 3.4, dmg });
    Fx.glow(x, y, z, 3.2, 0.07, 7, 2.2, 0.8);
    Sfx.enemyShot(Math.hypot(x - Player.x, y - Player.y, z - Player.z));
  }

  /* ---------------- Sürü yapay zekâsı ---------------- */
  function startBreak(e, dur) {
    const side = Math.random() < 0.5 ? -1 : 1;
    let bx = e.fx + side * -e.fz * 1.2, by = rnd(0.15, 0.6), bz = e.fz + side * e.fx * 1.2;
    const l = Math.hypot(bx, by, bz) || 1;
    e.bx = bx / l; e.by = by / l; e.bz = bz / l;
    e.state = 2; e.t = dur || rnd(2.2, 3.8);
  }

  function steer(e, tx, ty, tz, dt) {
    let dx = tx - e.x, dy = ty - e.y, dz = tz - e.z;
    let d = Math.hypot(dx, dy, dz) || 1;
    dx /= d; dy /= d; dz /= d;
    const s = e.speed;
    const need = Math.max(City.roofAt(e.x, e.z), City.roofAt(e.x + e.fx * s * 0.9, e.z + e.fz * s * 0.9), City.roofAt(e.x + e.fx * s * 2, e.z + e.fz * s * 2)) + 22;
    if (e.y < need) {
      const gap = need - e.y;
      dy = Math.max(dy, clamp(gap / 40, 0.25, 0.9));
      if (gap > 35) {
        const lx = e.fx * 0.64 + e.fz * 0.77, lz = e.fz * 0.64 - e.fx * 0.77, rx = e.fx * 0.64 - e.fz * 0.77, rz = e.fz * 0.64 + e.fx * 0.77;
        if (City.roofAt(e.x + lx * s * 1.5, e.z + lz * s * 1.5) < City.roofAt(e.x + rx * s * 1.5, e.z + rz * s * 1.5)) { dx = lx; dz = lz; } else { dx = rx; dz = rz; }
      }
      d = Math.hypot(dx, dy, dz) || 1; dx /= d; dy /= d; dz /= d;
    }
    if (e.y > 620 && dy > -0.15) dy = -0.25;
    const dot = clamp(e.fx * dx + e.fy * dy + e.fz * dz, -1, 1);
    const ang = Math.acos(dot), ofx = e.fx, ofz = e.fz;
    if (ang > 0.001) {
      if (dot < -0.9) { dx += -e.fz * 0.6; dz += e.fx * 0.6; }
      const k = Math.min(1, e.turn * dt / ang);
      e.fx += (dx - e.fx) * k; e.fy += (dy - e.fy) * k; e.fz += (dz - e.fz) * k;
      e.fy = clamp(e.fy, -0.7, 0.7);
      const l = Math.hypot(e.fx, e.fy, e.fz) || 1;
      e.fx /= l; e.fy /= l; e.fz /= l;
    }
    const turnRight = (ofx * e.fz - ofz * e.fx) / Math.max(dt, 1e-4);
    e.roll = damp(e.roll, clamp(turnRight * 0.95, -1.15, 1.15), 4, dt);
    e.vx = e.fx * s; e.vy = e.fy * s; e.vz = e.fz * s;
    e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    const floor = City.roofAt(e.x, e.z) + 7;
    if (e.y < floor) e.y += Math.min(floor - e.y, 70 * dt);
    _e.set(Math.asin(clamp(e.fy, -1, 1)), Math.atan2(-e.fx, -e.fz), -e.roll);
    e.q.setFromEuler(_e);
  }

  function updAir(e, dt) {
    const P = Player, fighter = e.kind === 'fighter';
    const dxp = P.x - e.x, dyp = P.y - e.y, dzp = P.z - e.z, dp = Math.hypot(dxp, dyp, dzp);
    const fight = active && P.alive && !P.safe && !P.hidden;
    let tx, ty, tz;
    e.t -= dt;
    if (e.state === 0) {
      if (Math.hypot(e.wx - e.x, e.wz - e.z) < 100 || e.t <= 0) waypoint(e);
      tx = e.wx; ty = e.wy; tz = e.wz;
      if (fight && dp < e.aggro) { e.state = 1; e.t = rnd(7, 11); e.ox = rnd(-28, 28); e.oy = rnd(-12, 12); e.oz = rnd(-28, 28); }
    } else if (e.state === 1) {
      const lead = dp / SHOT_V;
      const ax = P.x + P.vx * lead, ay = P.y + P.vy * lead, az = P.z + P.vz * lead;
      tx = ax + e.ox; ty = ay + e.oy; tz = az + e.oz;
      e.cd -= dt;
      if (dp < 470 && e.cd <= 0) {
        const lx = ax - e.x, ly = ay - e.y, lz = az - e.z, ll = Math.hypot(lx, ly, lz) || 1;
        if ((e.fx * lx + e.fy * ly + e.fz * lz) / ll > 0.982) {
          enemyShot(e.x + e.fx * 4, e.y + e.fy * 4, e.z + e.fz * 4, ax, ay, az, (fighter ? 7 : 5) * (0.75 + 0.25 * diff), 0.014);
          e.burst++;
          if (e.burst >= (fighter ? 4 : 3)) { e.burst = 0; e.cd = rnd(1.5, 2.6); } else e.cd = 0.13;
        }
      }
      if (!fight || dp > 2100) { e.state = 0; waypoint(e); }
      else if (dp < (fighter ? 150 : 105) || e.t <= 0) startBreak(e);
    } else {
      tx = e.x + e.bx * 300; ty = e.y + e.by * 300; tz = e.z + e.bz * 300;
      if (e.t <= 0) {
        if (fight) { e.state = 1; e.t = rnd(7, 11); e.ox = rnd(-28, 28); e.oy = rnd(-12, 12); e.oz = rnd(-28, 28); } else { e.state = 0; waypoint(e); }
      }
    }
    steer(e, tx, ty, tz, dt);
  }

  function angDelta(a, b) { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; return d; }

  /* Taret ve zeplin taretleri: oyuncuyu izle, hizalanınca kısa seriler at */
  function updGun(e, dt, my, range, dmg, needLos) {
    const P = Player;
    const dx = P.x - e.x, dy = P.y - my, dz = P.z - e.z, dp = Math.hypot(dx, dy, dz);
    if (!(active && P.alive && !P.safe && !P.hidden) || dp > range * 1.5) { e.yaw += dt * 0.25; e.pitch = damp(e.pitch, 0.2, 2, dt); return; }
    const lead = dp / SHOT_V;
    const ax = P.x + P.vx * lead, ay = P.y + P.vy * lead, az = P.z + P.vz * lead;
    const lx = ax - e.x, ly = ay - my, lz = az - e.z;
    const yawT = Math.atan2(-lx, -lz), pitchT = clamp(Math.atan2(ly, Math.hypot(lx, lz)), -0.25, 1.4);
    const dy2 = angDelta(e.yaw, yawT), stepMax = 1.5 * dt;
    e.yaw += clamp(dy2, -stepMax, stepMax);
    e.pitch += clamp(pitchT - e.pitch, -stepMax, stepMax);
    e.cd -= dt;
    if (dp < range && e.cd <= 0 && Math.abs(dy2) < 0.07 && Math.abs(pitchT - e.pitch) < 0.07) {
      if (e.burst === 0 && needLos && City.segmentHit(e.x, my + 1.5, e.z, P.x, P.y, P.z)) { e.cd = 0.8; return; }
      const cp = Math.cos(e.pitch);
      const fx = -Math.sin(e.yaw) * cp, fy = Math.sin(e.pitch), fz = -Math.cos(e.yaw) * cp;
      enemyShot(e.x + fx * 5.5, my + fy * 5.5, e.z + fz * 5.5, ax, ay, az, dmg * (0.75 + 0.25 * diff), 0.012);
      e.burst++;
      if (e.burst >= 4) { e.burst = 0; e.cd = rnd(2.1, 3.2) / (0.8 + 0.2 * diff); } else e.cd = 0.15;
    }
  }

  function updTruck(e, dt) {
    if (e.stuck) { e.vx = e.vz = 0; return; }
    const np = e.p + e.speed * dt * e.dir;
    const c0 = Math.floor((e.p + HALF) / PITCH), c1 = Math.floor((np + HALF) / PITCH);
    e.p = np;
    if (c0 !== c1) {
      const k = Math.max(c0, c1), other = 1 - e.axis;
      /* avcı zırhlılar kavşakta oyuncuya yaklaşan yolu seçer */
      const hx = e.axis === 0 ? Player.x - e.x : Player.z - e.z, ho = e.axis === 0 ? Player.z - e.z : Player.x - e.x, turn = e.hunt ? Math.abs(ho) > Math.abs(hx) || hx * e.dir < 0 : Math.random() < 0.3;
      if (turn && lineOk(other, k) && lineOk(e.axis, e.line)) {
        const oldLine = e.line;
        e.axis = other; e.line = k; e.dir = e.hunt ? (ho < 0 ? -1 : 1) : Math.random() < 0.5 ? -1 : 1;
        e.p = -HALF + oldLine * PITCH;
      }
    }
    if (e.p > HALF - 40) { e.p = HALF - 40; e.dir = -1; } else if (e.p < -HALF + 40) { e.p = -HALF + 40; e.dir = 1; }
    placeTruck(e); if (e.ro > 0) { e.ro = Math.max(0, e.ro - dt * 0.8); const k = e.ro * e.ro * (3 - 2 * e.ro); e.x += e.rx * k; e.z += e.rz * k; }
    e.yaw += angDelta(e.yaw, e.yawT) * Math.min(1, dt * 5);
  }

  /* Kule: hedefe döner; hizalandıysa true */
  function aimHead(e, dt, y, v, rate) {
    const P = Player, d0 = Math.hypot(P.x - e.x, P.y - y, P.z - e.z), t = d0 / v; e.ax = P.x + P.vx * t; e.ay = P.y + P.vy * t; e.az = P.z + P.vz * t; const lx = e.ax - e.x, ly = e.ay - y, lz = e.az - e.z, yT = Math.atan2(-lx, -lz), pT = clamp(Math.atan2(ly, Math.hypot(lx, lz)), -0.15, 0.95), a = angDelta(e.ty, yT); e.ty += clamp(a, -rate * dt, rate * dt); e.tp += clamp(pT - e.tp, -rate * dt, rate * dt); return Math.abs(a) < 0.06 && Math.abs(pT - e.tp) < 0.06;
  }
  function updArmor(e, dt) {
    const P = Player, dp = Math.hypot(P.x - e.x, P.y - 1.5, P.z - e.z), see = active && P.alive && !P.safe && !P.hidden && dp < 480; if (e.hunt && see) { e.lt = (e.lt || 0) - dt; if (e.lt <= 0) { e.lt = 0.3; e.los = !City.segmentHit(e.x, 2.4, e.z, P.x, P.y, P.z); } } e.v = damp(e.v, see && dp < 300 && (!e.hunt || e.los || dp < 26) ? 0 : e.speed, 1.6, dt); const sp = e.speed; e.speed = e.v; updTruck(e, dt); e.speed = sp; e.vx *= e.v / sp; e.vz *= e.v / sp;
    if (!see) { e.ty += angDelta(e.ty, e.yaw) * Math.min(1, dt * 1.5); e.tp = damp(e.tp, 0, 2, dt); return; } const ok = aimHead(e, dt, 2.1, 190, 1.3); e.cd -= dt;
    if (ok && e.cd <= 0) { if (City.segmentHit(e.x, 2.4, e.z, P.x, P.y, P.z)) { e.cd = 0.5; return; } const c = Math.cos(e.tp), fx = -Math.sin(e.ty) * c, fy = Math.sin(e.tp), fz = -Math.cos(e.ty) * c; enemyShell(e.x + fx * 5.4, 2.1 + fy * 5.4, e.z + fz * 5.4, e.ax, e.ay, e.az, 13 * (0.75 + 0.25 * diff), 190, 6); e.cd = rnd(2.8, 4.4) / (0.8 + 0.2 * diff); }
  }
  function updGunboat(e, dt) {
    const P = Player, dp = Math.hypot(P.x - e.x, P.z - e.z), see = active && P.alive && !P.safe && !P.hidden && dp < 620; e.t -= dt; if (e.t <= 0) { e.t = rnd(5, 10); e.wy = see ? Math.atan2(-(P.x - e.x), -(P.z - e.z)) + rnd(0.6, 1.5) * (Math.random() < 0.5 ? -1 : 1) : rnd(0, TAU); }
    const fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw); let bad = false; for (const k of [30, 70]) if (City.isLand(e.x + fx * k, e.z + fz * k) || Math.abs(e.x) > HALF + 1500 || Math.abs(e.z) > HALF + 1700) bad = true; if (bad) { if (!e.bad) { e.bad = City.isLand(e.x - fz * 50 + fx * 30, e.z + fx * 50 + fz * 30) ? 1 : -1; } e.yaw += e.bad * dt * 0.95; e.wy = e.yaw; } else { e.bad = 0; e.yaw += clamp(angDelta(e.yaw, e.wy), -0.6 * dt, 0.6 * dt); }
    const v = e.speed * (bad ? 0.6 : 1); e.vx = fx * v; e.vz = fz * v; const nx = e.x + e.vx * dt, nz = e.z + e.vz * dt; if (!City.isLand(nx, nz)) { e.x = nx; e.z = nz; } e.y = damp(e.y, Sea.height(e.x, e.z) - 0.2, 5, dt); e.pitch = damp(e.pitch, 0.05 + Math.sin(S.time * 1.3 + e.id) * 0.03, 3, dt); if (dp < 900) Sea.Wake.add(e.id, e.x - fx * 4.6, e.z - fz * 4.6, 2.0, 0.75); if (dp < 420) Sea.Spray.at(e.id, e.x, e.z, e.yaw, v, 0.6, 0.9, dt);
    if (!see) return; const ok = aimHead(e, dt, e.y + 3.4, SHOT_V, 1.6); e.cd -= dt; if (ok && e.cd <= 0) { if (e.burst === 0 && City.segmentHit(e.x, e.y + 5, e.z, P.x, P.y, P.z)) { e.cd = 0.8; return; } const c = Math.cos(e.tp); enemyShot(e.x + fx * 5 - Math.sin(e.ty) * c * 3, e.y + 3.6 + Math.sin(e.tp) * 3, e.z + fz * 5 - Math.cos(e.ty) * c * 3, e.ax, e.ay, e.az, 6 * (0.75 + 0.25 * diff), 0.016); if (++e.burst >= 5) { e.burst = 0; e.cd = rnd(1.8, 3); } else e.cd = 0.13; }
  }
  function moveBoss(e, dt) {
    e.ang += (15 / e.rad) * dt;
    e.x = e.cx + Math.cos(e.ang) * e.rad; e.z = e.cz + Math.sin(e.ang) * e.rad;
    e.y = 285 + Math.sin(S.time * 0.3) * 8;
    e.fx = -Math.sin(e.ang); e.fz = Math.cos(e.ang); e.fy = 0;
    e.vx = e.fx * 15; e.vz = e.fz * 15; e.vy = 0;
    e.yaw = Math.atan2(-e.fx, -e.fz);
    const cs = Math.cos(e.yaw), sn = Math.sin(e.yaw);
    for (const p of e.pods) {
      const o = p.off;
      p.x = e.x + o[0] * cs + o[2] * sn; p.y = e.y + o[1] - 2.2; p.z = e.z - o[0] * sn + o[2] * cs;
      p.vx = e.vx; p.vy = 0; p.vz = e.vz;
    }
  }

  function updEnts(dt) {
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive) continue;
      if (e.flash > 0) e.flash -= dt;
      if (e.yg !== undefined && lifted(e, dt)) continue; if (e.tang > 0 && e.kind !== 'oyuncu' && bound(e, dt)) continue;
      switch (e.kind) {
        case 'drone': case 'fighter': updAir(e, dt); break;
        case 'balloon': e.y = e.y0 + Math.sin(S.time * 0.6 + e.ph) * 2.2; e.yaw += dt * 0.12; break;
        case 'turret': if (e.b && !e.b.alive) { kill(e, true); break; } updGun(e, dt, e.y + 2.6, 560, 6, true); break;
        case 'radar': e.yaw += dt * 1.6; break;
        case 'truck': updTruck(e, dt); break;
        case 'armor': updArmor(e, dt); break;
        case 'gunboat': updGunboat(e, dt); break;
        case 'takip': case 'polis': case 'kacak': Chase.step(e, dt); break;
        case 'polhava': Polis.fly(e, dt); break;
        case 'colossus': Colossus.update(e, dt); break;
        case 'boss': moveBoss(e, dt); break;
        case 'pod': if (!e.parent.alive) { e.alive = false; break; } updGun(e, dt, e.y, 700, 8, false); break;
      }
    }
  }

  /* ---------------- mermiler ---------------- */
  function updBullets(dt) {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; GH = !!b.g; SKIP = b.g || null;
      const nx = b.x + b.dx * b.speed * dt, ny = b.y + b.dy * b.speed * dt, nz = b.z + b.dz * b.speed * dt;
      let done = false;
      if (GH && mine(b.x, b.y, b.z, nx, ny, nz, 0.4)) { if (b.flak) { b.x = nx; b.y = ny; b.z = nz; burst(b); } else Fx.sparks(nx, ny, nz, 5, false); bullets[i] = bullets[bullets.length - 1]; bullets.pop(); continue; }
      const e = segEnts(b.x, b.y, b.z, nx, ny, nz, b.flak ? 3.2 : 0.6);
      const es = hitS; if (b.flak && ((e && e.K.air) || b.life - dt <= 0)) { if (e && e.K.air) { b.x += (nx - b.x) * es; b.y += (ny - b.y) * es; b.z += (nz - b.z) * es; } burst(b); bullets[i] = bullets[bullets.length - 1]; bullets.pop(); continue; }
      const cityHit = City.segmentHit(b.x, b.y, b.z, nx, ny, nz);
      if (e && (!cityHit || es <= City.hit.t)) {
        const hx = b.x + (nx - b.x) * es, hy = b.y + (ny - b.y) * es, hz = b.z + (nz - b.z) * es;
        Fx.sparks(hx, hy, hz, 4, false); if (!GH) { Sfx.hit(); Hud.hitMark(); }
        hurt(e, b.dmg);
        done = true;
      } else if (cityHit) {
        const h = City.hit;
        Fx.sparks(h.x + h.nx * 0.4, h.y + h.ny * 0.4, h.z + h.nz * 0.4, 3, true);
        if (h.b && !GH) { Hud.hitMark(); hurtBuilding(h.b, b.dmg); }
        done = true;
      } else if ((ny < 3 && Traffic.shot(b.x, b.y, b.z, nx, ny, nz, b.dmg)) || Race.shot(b.x, b.y, b.z, nx, ny, nz, b.dmg)) { if (!GH) Hud.hitMark(); done = true;
      } else if (ny < City.groundY(nx, nz)) {
        if (City.isLand(nx, nz)) Fx.sparks(nx, City.groundY(nx, nz) + 0.3, nz, 3, true); else Fx.splash(nx, nz, 0.35);
        done = true;
      }
      b.x = nx; b.y = ny; b.z = nz;
      b.life -= dt;
      if (done || b.life <= 0) { bullets[i] = bullets[bullets.length - 1]; bullets.pop(); }
    }
    ghost(null);
  }

  function updShots(dt) {
    const P = Player;
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      const nx = s.x + s.vx * dt, ny = s.y + s.vy * dt, nz = s.z + s.vz * dt;
      let done = false;
      if (P.alive && segSeg2(s.x, s.y, s.z, nx, ny, nz, P.x, P.y, P.z, P.x, P.y, P.z) < P.hitR2) {
        if (!P.safe) P.damage(s.dmg, s.x - s.vx, s.y - s.vy, s.z - s.vz);
        Fx.sparks(P.x, P.y, P.z, 5, false);
        done = true;
      } else if (City.segmentHit(s.x, s.y, s.z, nx, ny, nz)) {
        const h = City.hit;
        Fx.sparks(h.x + h.nx * 0.4, h.y + h.ny * 0.4, h.z + h.nz * 0.4, 2, true);
        done = true;
      } else if (ny < City.groundY(nx, nz)) done = true;
      if (done && s.rad) { const gy = Math.max(ny, City.groundY(nx, nz) + 0.4), pd = Math.hypot(nx - P.x, gy - P.y, nz - P.z); if (City.isLand(nx, nz)) Fx.explosion(nx, gy, nz, 1.1); else Fx.splash(nx, nz, 1.4); Sfx.explosion(0.7, pd); if (pd < s.rad * 1.6 && pd * pd > P.hitR2 && !P.safe) P.damage(s.dmg * 0.6 * (1 - pd / (s.rad * 1.6)), nx, gy, nz); if (typeof Traffic !== 'undefined') Traffic.blast(nx, gy, nz, s.rad, 60); }
      s.x = nx; s.y = ny; s.z = nz;
      s.life -= dt;
      if (done || s.life <= 0) { shots[i] = shots[shots.length - 1]; shots.pop(); }
    }
  }

  function updOrds(dt) {
    for (let i = ords.length - 1; i >= 0; i--) {
      const o = ords[i]; GH = !!o.g; SKIP = o.g || null;
      o.t += dt; o.life -= dt;
      let nx, ny, nz;
      if (o.type === 4) { if (!stepTorpedo(o, dt)) { ords[i] = ords[ords.length - 1]; ords.pop(); } continue; }
      if (o.type === 5) { stepArrow(o, dt); nx = o.x + o.dx * o.speed * dt; ny = o.y + o.dy * o.speed * dt; nz = o.z + o.dz * o.speed * dt; }
      else if (o.type === 3) {
        o.dy -= 7 * dt / o.speed; nx = o.x + o.dx * o.speed * dt; ny = o.y + o.dy * o.speed * dt; nz = o.z + o.dz * o.speed * dt; Fx.glow(nx, ny, nz, 1.6, 0.05, 9, 5, 1.8); if (Math.random() < 0.7) Fx.trail(o.x + (nx - o.x) * Math.random(), o.y + (ny - o.y) * 0.5, o.z + (nz - o.z) * Math.random(), 0.35, 0.5, 0.75, 0.16);
      } else if (o.type === 2) {
        o.vy -= 34 * dt;
        nx = o.x + o.vx * dt; ny = o.y + o.vy * dt; nz = o.z + o.vz * dt;
        const l = Math.hypot(o.vx, o.vy, o.vz) || 1;
        o.dx = o.vx / l; o.dy = o.vy / l; o.dz = o.vz / l;
      } else {
        if (o.type === 1) {
          o.speed = Math.min(340, o.speed + 210 * dt);
          const t = o.target;
          if (t && t.alive && o.t > 0.22) {
            let tx = t.x - o.x, ty = aimY(t) - o.y, tz = t.z - o.z;
            const d = Math.hypot(tx, ty, tz) || 1, lead = Math.min(1.2, d / o.speed);
            tx += t.vx * lead; ty += t.vy * lead; tz += t.vz * lead;
            const l = Math.hypot(tx, ty, tz) || 1;
            tx /= l; ty /= l; tz /= l;
            const ang = Math.acos(clamp(o.dx * tx + o.dy * ty + o.dz * tz, -1, 1));
            if (ang > 0.001) {
              const k = Math.min(1, 2.6 * dt / ang);
              o.dx += (tx - o.dx) * k; o.dy += (ty - o.dy) * k; o.dz += (tz - o.dz) * k;
              const n = Math.hypot(o.dx, o.dy, o.dz) || 1;
              o.dx /= n; o.dy /= n; o.dz /= n;
            }
            if (d < t.r + 7) o.life = -1;
          }
        } else o.speed = Math.min(370, o.speed + 280 * dt);
        nx = o.x + o.dx * o.speed * dt; ny = o.y + o.dy * o.speed * dt; nz = o.z + o.dz * o.speed * dt;
        o.acc += dt;
        while (o.acc > 0.016) {
          o.acc -= 0.016;
          const f = Math.random();
          Fx.trail(o.x + (nx - o.x) * f, o.y + (ny - o.y) * f, o.z + (nz - o.z) * f, 0.9, o.type === 1 ? 1.5 : 0.9, 0.75, 0.32);
        }
        Fx.glow(nx + o.dx * 1.4, ny + o.dy * 1.4, nz + o.dz * 1.4, 3.4, 0.05, 6, 3, 1);
      }
      let boom = o.life < 0, hx = nx, hy = ny, hz = nz, hitE = null;
      if (!boom) {
        const e = segEnts(o.x, o.y, o.z, nx, ny, nz, 1.4);
        const es = hitS;
        const cityHit = City.segmentHit(o.x, o.y, o.z, nx, ny, nz);
        if (GH && mine(o.x, o.y, o.z, nx, ny, nz, 1.2)) boom = true; else if (e && (!cityHit || es <= City.hit.t)) { boom = true; hitE = e; hx = o.x + (nx - o.x) * es; hy = o.y + (ny - o.y) * es; hz = o.z + (nz - o.z) * es; if (o.type === 5 && !GH) Hud.hitMark(); if (o.type === 5 && o.k > 0.95 && o.n < 3 && e.kind !== 'oyuncu' && e.hp <= o.dmg * (e.weak ? 2 : 1)) { o.n++; hurt(e, o.dmg); Fx.nova(hx, hy, hz, 1.1, neon(o.g)); chain(hx, hy, hz, o.dmg * 0.4, 2, 60, e, o.g); boom = false; } }
        else if (cityHit) { boom = true; hx = City.hit.x + City.hit.nx * 0.5; hy = City.hit.y + City.hit.ny * 0.5; hz = City.hit.z + City.hit.nz * 0.5; }
        else if (ny < City.groundY(nx, nz) + 0.3) { boom = true; hy = City.groundY(nx, nz) + 0.4; }
      }
      o.x = nx; o.y = ny; o.z = nz;
      if (boom) {
        if (o.type === 5) { if (!o.seek && !o.rain && streaks.length < 14) streaks.push({ x: o.ox, y: o.oy, z: o.oz, X: hx, Y: hy, Z: hz, k: o.k, v: o.speed, t: 0, g: o.g }); explode(hx, hy, hz, o.rad, o.dmg, o.rain ? 1.05 : 0.6 + 1.5 * o.k, false, neon(o.g)); if (o.k > 0.6) chain(hx, hy, hz, o.dmg * 0.4, 3, 70, hitE, o.g); }
        else explode(hx, hy, hz, o.rad, o.dmg, o.type === 2 ? 4.5 : (o.type === 1 ? 2.2 : o.type === 3 ? 2.1 : 2.0), false);
        ords[i] = ords[ords.length - 1]; ords.pop();
      } else if (o.life <= 0) { ords[i] = ords[ords.length - 1]; ords.pop(); }
    }
    ghost(null); if (rains.length || arcs.length || streaks.length) updRains(dt);
  }

  const naval = (e) => e.kind === 'gunboat' || (e.kind === 'oyuncu' && e.K.sea);
  function stepTorpedo(o, dt) {
    o.speed = Math.min(o.fast || 62, o.speed + 26 * dt); const t = o.target; if (t && t.alive) { const tx = t.x + t.vx * 0.6 - o.x, tz = t.z + t.vz * 0.6 - o.z, l = Math.hypot(tx, tz) || 1, a = Math.atan2(o.dx, o.dz), b = Math.atan2(tx / l, tz / l), n = a + clamp(angDelta(a, b), -1.5 * dt, 1.5 * dt); o.dx = Math.sin(n); o.dz = Math.cos(n); }
    o.y = damp(o.y, WATER_Y - 1.3, 2.5, dt); const nx = o.x + o.dx * o.speed * dt, nz = o.z + o.dz * o.speed * dt; o.acc += dt; while (o.acc > 0.03) { o.acc -= 0.03; const f = Math.random(); Gfx.smoke.emit(o.x + (nx - o.x) * f, WATER_Y + 0.35, o.z + (nz - o.z) * f, rnd(-0.5, 0.5), 0.3, rnd(-0.5, 0.5), 2.2, 0.7, 2.6, 0.86, 0.93, 0.96, 0.32, 1, -0.4); }
    let e = null; for (const q of ents) { if (!q.alive || q === SKIP || !naval(q)) continue; const dx = q.x - nx, dz = q.z - nz; if (dx * dx + dz * dz < 40) { e = q; break; } } if (GH && !e && Online.me.K.sea && mine(nx, o.y, nz, nx, o.y + 0.1, nz, 2.5)) e = Online.me; const land = City.isLand(nx, nz); o.x = nx; o.z = nz; if (e || land || o.life <= 0) { if (e || land) { explode(nx - o.dx * 2, WATER_Y + 1.5, nz - o.dz * 2, o.rad, o.dmg, 3.4, false); for (let k = 0; k < 26; k++) { const a = rnd(0, TAU), r = rnd(0, 3.4); Gfx.smoke.emit(nx - o.dx * 3 + Math.cos(a) * r, WATER_Y + 0.5, nz - o.dz * 3 + Math.sin(a) * r, Math.cos(a) * 2.5, rnd(24, 52), Math.sin(a) * 2.5, rnd(1.3, 2.4), 2, 7, 0.86, 0.91, 0.94, 0.62, 0.7, -30); } Sfx.splash && Sfx.splash(1.2); } return false; } return true;
  }
  function updWrecks(dt) {
    for (let i = wrecks.length - 1; i >= 0; i--) {
      const w = wrecks[i];
      w.t += dt; w.vy -= 26 * dt;
      w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt;
      _e.set(w.wx * dt, w.wy * dt, w.wz * dt); _q.setFromEuler(_e);
      w.q.multiply(_q);
      w.acc += dt;
      while (w.acc > 0.035) {
        w.acc -= 0.035;
        Fx.trail(w.x, w.y, w.z, 2.2, 1.8, 0.12, 0.5);
        if (Math.random() < 0.5) Fx.glow(w.x, w.y, w.z, 2.6, 0.2, 5, 2, 0.5);
      }
      const gy = Math.max(City.groundY(w.x, w.z), City.sphereHit(w.x, w.y, w.z, 2.5) >= 0 ? w.y : -99);
      if (w.y <= gy + 0.5 || w.t > 9) {
        Fx.explosion(w.x, Math.max(w.y, gy + 1), w.z, 1.5);
        Fx.debris(w.x, Math.max(w.y, gy + 1), w.z, 6, 18, [0.18, 0.18, 0.2], 1.1);
        if (City.isLand(w.x, w.z) && w.y < 4) Fx.scorch(w.x, 0, w.z, 14); else if (w.y < 2) Fx.splash(w.x, w.z, 1.2);
        Sfx.explosion(0.8, playerDist(w.x, w.z));
        wrecks[i] = wrecks[wrecks.length - 1]; wrecks.pop();
      }
    }
  }

  function updBossDeath(dt) {
    const d = bossDeath;
    d.t += dt; d.acc += dt;
    d.y -= (6 + d.t * 16) * dt;
    while (d.acc > 0.14) {
      d.acc -= 0.14;
      const along = rnd(-55, 55), a = rnd(0, TAU), r = rnd(6, 15);
      const px = d.x + d.fx * along + Math.cos(a) * r * d.fz, pz = d.z + d.fz * along - Math.cos(a) * r * d.fx;
      Fx.explosion(px, d.y + Math.sin(a) * r, pz, rnd(1.5, 3));
      Sfx.explosion(1.2, playerDist(px, pz));
    }
    const gy = Math.max(City.groundY(d.x, d.z), City.roofAt(d.x, d.z) * 0.5);
    if (d.t > 4.2 || d.y < gy + 14) {
      explode(d.x, Math.max(d.y, 6), d.z, 110, 520, 8, true);
      for (let k = -2; k <= 2; k++) Fx.explosion(d.x + d.fx * k * 24, Math.max(d.y, 8), d.z + d.fz * k * 24, 5);
      Fx.debris(d.x, Math.max(d.y, 8), d.z, 30, 40, [0.2, 0.2, 0.22], 2.6);
      Fx.smokeColumn(d.x, 3, d.z, 30, 3);
      bossMesh.visible = false;
      bossDeath = null;
    }
  }

  /* ---------------- yönetmen: sayıları tehdit seviyesine göre tutar ---------------- */
  function director(dt) {
    for (const k in spawnT) spawnT[k] -= dt;
    dirT -= dt;
    if (dirT > 0) return;
    dirT = 0.4;
    if (count('drone') < wantCount('drone') && spawnT.drone <= 0) { spawnAir('drone'); spawnT.drone = active ? 1.4 : 3; }
    if (!active) return;
    if (count('fighter') < wantCount('fighter') && spawnT.fighter <= 0) { spawnAir('fighter'); spawnT.fighter = 5; }
    if (count('turret') < wantCount('turret') && spawnT.turret <= 0) { spawnTurret(450, 2000); spawnT.turret = 3; }
    if (count('balloon') < wantCount('balloon') && spawnT.balloon <= 0) { spawnBalloon(500, 1700); spawnT.balloon = 7; }
    if (count('truck') < wantCount('truck') && spawnT.truck <= 0) { spawnTruck(500, 2400); spawnT.truck = 5; }
    if (count('armor') < wantCount('armor') && spawnT.armor <= 0) { spawnArmor(420, 1300); spawnT.armor = 6; }
    if (count('gunboat') < wantCount('gunboat') && spawnT.gunboat <= 0) { spawnGunboat(450, 1700); spawnT.gunboat = 6; }
    if (count('radar') < wantCount('radar') && spawnT.radar <= 0) { spawnRadar(600, 2600); spawnT.radar = 22; }
    if (count('antenna') < wantCount('antenna') && spawnT.antenna <= 0) { spawnAntenna(600, 3200); spawnT.antenna = 22; }
    if (count('tank') < wantCount('tank') - 8 && spawnT.tank <= 0) { spawnTank(700, 9000); spawnT.tank = 12; }
    if (hqs.filter(b => b.alive).length < 2 && Math.random() < 0.02) markHQ(700, 2600);
  }

  function update(dt) {
    if (!S) return;
    S.time += dt;
    if (S.domT > 0) S.domT -= dt;
    if (S.comboT > 0) { S.comboT -= dt; if (S.comboT <= 0) S.combo = 0; }
    if (S.focusT > 0) { S.focusT -= dt; if (S.focusT <= 0) { S.focus = null; S.focusB = null; } }
    if (active) {
      if (S.mission) { if (S.mission.flash > 0) S.mission.flash -= dt * 2; }
      else if (Player.alive && !S.quiet) { S.missionGap -= dt; if (S.missionGap <= 0) nextMission(); }
      markT -= dt;
      if (markT <= 0) { markT = 0.8; refreshMarks(); }
    }
    if (!S.quiet) director(dt);
    updEnts(dt);
    updBullets(dt); updShots(dt); updOrds(dt);
    for (let i = pending.length - 1; i >= 0; i--) {
      const p = pending[i];
      p.t -= dt;
      if (p.t <= 0) { pending.splice(i, 1); explode(p.x, p.y, p.z, p.rad, p.dmg, p.size, p.chain); Fx.smokeColumn(p.x, 2, p.z, 14, 1.6); }
    }
    updWrecks(dt);
    if (bossDeath) updBossDeath(dt); if (typeof Colossus !== 'undefined') Colossus.tick(dt);
    sweep();
  }

  /* Oyuncu bir hedefe çarptı mı? Hafif hedefler parçalanır. Dönen değer: çarpılan hedef ya da null */
  function playerHit(px, py, pz, r, skip) {
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || (skip && e.K.chase)) continue;
      const reach = r + e.r + (e.kind === 'boss' ? 50 : e.K.h);
      const dx = e.x - px, dy = e.y - py, dz = e.z - pz;
      if (dx * dx + dy * dy + dz * dz > reach * reach) continue;
      caps(e);
      const rr = (e.kind === 'boss' ? 15 : e.r * 0.7) + r;
      if (segSeg2(px, py, pz, px, py, pz, A0x, A0y, A0z, A1x, A1y, A1z) <= rr * rr) { if (e.kind === 'oyuncu') e.ram = true; return e; }
    }
    return null;
  }

  /* ---------------- çizim ---------------- */
  const _c = new THREE.Color();
  function draw() {
    Wreck.glow();
    if (!inited) return;
    for (const k in B) B[k].begin();
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive) continue;
      const f = e.flash > 0 ? 3.2 : 1;
      switch (e.kind) {
        case 'drone': B.drone.put(e.x, e.y, e.z, e.q.x, e.q.y, e.q.z, e.q.w, 1.4, 1.4, 1.4, f, f, f); break;
        case 'fighter': B.fighter.put(e.x, e.y, e.z, e.q.x, e.q.y, e.q.z, e.q.w, 1.15, 1.15, 1.15, f, f, f); break;
        case 'balloon': B.balloon.putYaw(e.x, e.y, e.z, e.yaw, 1, f, f, f); break;
        case 'turret':
          B.turretBase.putYaw(e.x, e.y, e.z, 0, 1, f, f, f);
          _e.set(e.pitch, e.yaw, 0); _q.setFromEuler(_e);
          B.turretHead.put(e.x, e.y + 2.6, e.z, _q.x, _q.y, _q.z, _q.w, 1, 1, 1, f, f, f);
          break;
        case 'pod':
          _e.set(e.pitch, e.yaw, 0); _q.setFromEuler(_e);
          B.turretHead.put(e.x, e.y, e.z, _q.x, _q.y, _q.z, _q.w, 1.35, 1.35, 1.35, f, f, f);
          break;
        case 'radar':
          B.radarBase.putYaw(e.x, e.y, e.z, 0, 1, f, f, f);
          B.radarDish.putYaw(e.x, e.y + 12.5, e.z, e.yaw, 1, f, f, f);
          break;
        case 'antenna': B.antenna.putYaw(e.x, e.y, e.z, 0, 1, f, f, f); break;
        case 'tank': B.tank.putYaw(e.x, e.y, e.z, (e.id * 1.7) % TAU, 1, f, f, f); break;
        case 'truck': B.truck.putYaw(e.x, e.y, e.z, e.yaw, 1, f, f, f); break;
        case 'armor': B.armorBase.putYaw(e.x, e.y, e.z, e.yaw, 1, f, f, f); _e.set(e.tp * 0.5, e.ty, 0); _q.setFromEuler(_e); B.armorHead.put(e.x, e.y + 1.68, e.z, _q.x, _q.y, _q.z, _q.w, 1, 1, 1, f, f, f); break;
        case 'gunboat': _e.set(e.pitch, e.yaw, Math.sin(S.time * 0.9 + e.id) * 0.05); _q.setFromEuler(_e); B.gunboat.put(e.x, e.y, e.z, _q.x, _q.y, _q.z, _q.w, 1, 1, 1, f, f, f); _e.set(e.tp, e.ty, 0); _q.setFromEuler(_e); B.turretHead.put(e.x - Math.sin(e.yaw) * 4.6, e.y + 2.2, e.z - Math.cos(e.yaw) * 4.6, _q.x, _q.y, _q.z, _q.w, 0.52, 0.52, 0.52, f, f, f); break;
        case 'colossus': Colossus.draw(e, f); break;
        case 'boss':
          bossMesh.position.set(e.x, e.y, e.z); bossMesh.rotation.set(0, e.yaw, 0);
          bossMesh.material.color.setRGB(f > 1 ? 2.2 : 1, f > 1 ? 2.2 : 1, f > 1 ? 2.2 : 1);
          break;
      }
    }
    if (bossDeath) {
      const d = bossDeath;
      bossMesh.position.set(d.x, d.y, d.z);
      bossMesh.rotation.set(-Math.min(0.5, d.t * 0.1), d.yaw, Math.min(0.6, d.t * 0.12));
      bossMesh.material.color.setRGB(0.35, 0.3, 0.3);
    }
    for (const w of wrecks) {
      const b = w.kind === 'fighter' ? B.fighter : B.drone, s = w.kind === 'fighter' ? 1.15 : 1.4;
      b.put(w.x, w.y, w.z, w.q.x, w.q.y, w.q.z, w.q.w, s, s, s, 0.25, 0.22, 0.2);
    }
    for (const o of ords) {
      if (o.type === 3) continue; if (o.type === 5) { drawArrow(o); continue; } _e.set(Math.asin(clamp(o.dy, -1, 1)), Math.atan2(-o.dx, -o.dz), 0); _q.setFromEuler(_e);
      const s = o.type === 2 ? 1.7 : (o.type === 1 ? 1.5 : 1.1), w = o.type === 2 ? 2.6 : s;
      if (o.type === 2) B.ord.put(o.x, o.y, o.z, _q.x, _q.y, _q.z, _q.w, w, w, s, 0.45, 0.5, 0.42);
      else B.ord.put(o.x, o.y, o.z, _q.x, _q.y, _q.z, _q.w, w, w, s, 1, 1, 1);
    }
    for (const k in B) B[k].end(); for (const a of arcs) drawArc(a); for (const r of rains) drawRain(r); for (const s of streaks) streak(s.x, s.y, s.z, s.X, s.Y, s.Z, s.k, s.v, s.t, s.g);

    bolts.begin();
    for (const e of ents) if (e.tang > 0 && e.alive) cocoon(e);
    for (const b of bullets) if (b.flak) bolts.add(b.x, b.y, b.z, b.dx, b.dy, b.dz, 16, 0.42, 9, 3.6, 1.0); else if (b.col) bolts.add(b.x, b.y, b.z, b.dx, b.dy, b.dz, 13, 0.17, b.col.r * 15, b.col.g * 15, b.col.b * 15); else bolts.add(b.x, b.y, b.z, b.dx, b.dy, b.dz, 20, 0.34, 7, 5, 1.6);
    for (const o of ords) if (o.type === 3) bolts.add(o.x, o.y, o.z, o.dx, o.dy, o.dz, 26, 0.7, 10, 6, 2);
    for (const l of lasers) bolts.add(l[0], l[1], l[2], l[3], l[4], l[5], l[6], l[7], l[8], l[9], l[10], l[11]); lasers.length = 0;
    for (const s of shots) if (s.rad) { const v = Math.hypot(s.vx, s.vy, s.vz) || 1; bolts.add(s.x, s.y, s.z, s.vx / v, s.vy / v, s.vz / v, 9, 1.3, 10, 2.6, 0.6); } else bolts.add(s.x, s.y, s.z, s.vx / SHOT_V, s.vy / SHOT_V, s.vz / SHOT_V, 11, 0.75, 9, 1.9, 0.5);
    bolts.end(); Kure.flush();

    /* işgal üslerinin üstündeki işaret ışını */
    let n = 0;
    const pulse = 0.75 + 0.25 * Math.sin(S ? S.time * 3 : 0);
    for (const b of hqs) {
      if (!b.alive || n >= 8) continue;
      _q.set(0, 0, 0, 1);
      const m = beacons.instanceMatrix.array, o = n * 16;
      m[o] = 2.4; m[o + 1] = 0; m[o + 2] = 0; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = 320; m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = 0; m[o + 9] = 0; m[o + 10] = 2.4; m[o + 11] = 0; m[o + 12] = b.cx; m[o + 13] = b.h; m[o + 14] = b.cz; m[o + 15] = 1;
      beacons.setColorAt(n, _c.setRGB(1.25 * pulse, 0.17 * pulse, 0.1 * pulse));
      n++;
    }
    beacons.count = n;
    if (n) { beacons.instanceMatrix.needsUpdate = true; beacons.instanceColor.needsUpdate = true; }
  }

  return {
    ghost, echo, raze, rebuilt, gale, naval, get ghosted() { return GH; }, init, add, begin, quiet, wake, update, draw, ents, hqs, spawnAir, spawnBalloon,
    fireBullet, fireNeedle, tangle, cocoon, fireRocket, fireMissile, dropBomb, fireShell, fireArrow, arrowRain, zapLine, chain, far, fireFlak, fireTorpedo, ray, cone, laser, enemyShell, enemyShot, spawnArmor, spawnGunboat, spawnColossus, playerHit, hurt, kill, explode, hurtBuilding, shock, take, pluck, points, aimY, comboMult, count, bonus,
    get S() { return S; }, get active() { return active; }, get calm() { return calm(); }, get gentle() { return gentle(); }, get free() { return !!(S && S.free); }, roam, get sector() { return sector; }, get boss() { return boss && boss.alive ? boss : null; },
    get shots() { return shots; }
  };
})();
