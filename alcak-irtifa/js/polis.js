'use strict';
/* Polis. Serbest dolaşmada: trafikte devriye gezer, suç görünce peşe düşer, helikopter çağırır, yakaladığını karakola götürür.
   Polis olarak oynarken: ihbar gelir, kaçak aracı bulur, motorunu durdurur, teslim alırsın.
   Bütün polis ve kaçak araçlar şoförsüzdür; hiçbir gerçek kurumun arması, adı ya da araç düzeni kullanılmaz */

const Polis = (() => {
  const { N, PITCH, HALF } = City, { C, mt } = Veh, put = Slab.put;
  const rnd = (a, b) => a + Math.random() * (b - a), at = (k) => -HALF + k * PITCH, dist = (a, b, c, d) => Math.hypot(a - c, b - d);
  /* Giydirmenin ölçüleri: gövdenin sınırları ve kuşağın yeri */
  const BOX = {
    sedan: { z0: -2.4, z1: 2.38, y0: 0.18, y1: 1.5, hw: 0.94, b0: 0.5, b1: 0.82, hood: -1.1, roof: 0.75, trunk: 1.75 },
    suv: { z0: -2.38, z1: 2.36, y0: 0.28, y1: 1.8, hw: 1.0, b0: 0.66, b1: 1.02, hood: -1.05, roof: 1.0, trunk: 2.1 },
    hero: { z0: -2.5, z1: 2.4, y0: 0.16, y1: 1.3, hw: 1.02, b0: 0.42, b1: 0.7, hood: -1.0, roof: 0.9, trunk: 1.7 }
  };
  const skin = (n) => Wrap.police(n, BOX[n]);
  const LAMP = { polis: [1.585, 0.1], polisS: [1.865, 0.12], hero: [1.268, -0.06] };      // tepe lambasının yüksekliği ve yeri
  const FLY = { 0: 1, 7: 1, 8: 1, 9: 1, 11: 1, 12: 1 }, TOP = [1.6, 0, 3.1, 3.4, 5.2, 2.4, 14.6, 2.6, 2.4, 3.1, 15.4, 0.6, 0.6], BIG = { 2: 1, 3: 1, 6: 1, 7: 1, 10: 1 };
  const free = () => World.calm && !Online.on, role = () => free() && Save.opt.role === 'polis', armed = () => free() && !!Save.opt.cop && Save.opt.role !== 'polis';
  const S = { siren: false, quiet: 5, lv: 1, streak: 0, fast: 0, look: 0, busted: 0, n: 0 };

  /* ---------------- devriye ---------------- */
  /* Trafikte aynı anda kaç devriye olsun */
  const want = () => (free() && !Chase.S.on && (Save.opt.cop || Save.opt.role === 'polis') ? (Gfx.small ? 1 : 2) : 0);
  const sees = (x, y, z) => !City.segmentHit(x, y, z, Player.x, Player.y + 0.8, Player.z);
  /* r birimden yakın bir devriye oyuncuyu görüyor mu */
  function witness(r) { if (!Traffic.live || Player.y > 45) return null; for (const c of Traffic.live) if (c.t.cop && c.st === 'drive' && !c.dead && dist(c.x, c.z, Player.x, Player.z) < r && sees(c.x, c.y + 1.5, c.z)) return c; return null; }
  /* Devriye aracı trafikten çıkar, takibe katılır */
  function turn(c) { const L = Traffic.live, i = L.indexOf(c); if (i < 0) return null; L.splice(i, 1); return Chase.add(c.x, c.z, c.yaw, c.v, 'chase', 'polis', c.t.name); }
  /* Takip başladı: yakındaki devriyeler katılır */
  function begin() { let n = 0; for (const c of Traffic.live.slice()) if (c.t.cop && c.st === 'drive' && !c.dead && dist(c.x, c.z, Player.x, Player.z) < 260 && n < 3) { turn(c); n++; } H.wait = FLY[Player.form] ? 1.5 : 9; H.out = false; }
  /* Suçun ağırlığı: hemen her olay sayılır, devriyenin gözü önündeyse takip o an başlar */
  function offence(k) { if (!armed() || S.quiet > 0) return 0; return witness(95) ? Math.max(k, 1.02) : k; }
  function speeding(dt) {
    if (Chase.S.on || Player.form !== 1) { S.fast = 0; return; } S.look -= dt; if (S.look > 0) return; S.look = 0.2;
    if (Player.speed < 37) { S.fast = Math.max(0, S.fast - 0.1); return; } const c = witness(80); if (!c) return;
    if (!S.fast) { const v = Math.round(Player.speed * 3.6); Hud.popup(c.x, c.y + 3, c.z, v + ' km/sa', 'RADAR'); Sfx.radar(); Gfx.flash(c.x, c.y + 2, c.z, 220, 0.18, 0xffffff); } S.fast += 0.2; if (S.fast > 1) { S.fast = 0; Chase.crime(1.02); }
  }

  /* ---------------- yakalanma ---------------- */
  const home = () => { const s = City.station; return s ? { x: s.rx, z: s.rz } : { x: 600, z: HALF - PITCH }; };
  /* Göreve başla: karakolun avlusunda, polis arabasında */
  function report() {
    const s = City.station, P = Player, x = s ? s.dx : 601.8, z = s ? s.dz : HALF - PITCH, yaw = Math.PI, y = City.floorAt(x, z) + 0.6; if (!P.alive) return; P.pos.set(x, y, z); P.x = x; P.y = y; P.z = z; P.fx = 0; P.fy = 0; P.fz = 1; P.speed = P.vx = P.vy = P.vz = 0; P.phase = 'drive'; Forms.go(1, { force: true, quiet: true }); Forms.st.slow = Forms.st.blend = 0; Forms.morph.t = 9; Forms.rig.reset(yaw); P.inv = Math.max(P.inv, 2.5); P.invHit = false; P.cam = 0;
    sync(); Hud.reset(); Hud.banner('POLİS', Input.touch ? 'Birazdan ihbar gelecek. SİREN düğmesi trafiği açar' : 'Birazdan ihbar gelecek. H sireni açar, trafik yol verir', 'info'); Sfx.radio();
  }
  function caught() {
    const n = ++S.busted; Sfx.thud(0.8); Chase.stop(); lift(false); S.quiet = 9; Game.veil('Karakola götürülüyorsun…', 0.9); const h = home(); Forms.warp(h.x, h.z, true);
    Hud.banner('YAKALANDIN', n % 2 ? 'Karakoldan bırakıldın. Gözden kaybolursan iz sürmeyi bırakırlar' : 'Karakoldan bırakıldın. Duraklat menüsünden takibi kapatabilirsin', 'warn');
  }

  /* ---------------- helikopter ---------------- */
  const H = { e: null, m: null, r: null, t: 0, wait: 0, ang: 0, dir: 1, see: false, los: 0, roof: 0, rf: 0, out: false, cd: 3, burst: 0, bt: 0, fall: null, lx: 0, ly: 0, lz: 0, gx: 0, gz: 0, spin: 0 };
  const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _m = new THREE.Matrix4(), _c = new THREE.Color(), DOWN = new THREE.Vector3(0, -1, 0);
  function lift(on) {
    if (!on) { if (H.e) H.out = true; return; } if (H.e || H.fall) return; const P = Player, a = Math.atan2(-P.fx, -P.fz) + Math.PI + rnd(-0.9, 0.9), R = 430, x = P.x - Math.sin(a) * R, z = P.z - Math.cos(a) * R, y = Math.max(City.maxRoofAround(x, z, 40) + 30, P.y + 40, 70);
    H.e = World.add('polhava', x, y, z, { yaw: a, vx: 0, vz: 0 }); H.e.maxHp = H.e.hp = 260; H.e.q = new THREE.Quaternion(); Object.assign(H, { t: 0, out: false, see: false, los: 0, rf: 0, ang: Math.atan2(x - P.x, z - P.z), dir: Math.random() < 0.5 ? 1 : -1, cd: 4, burst: 0, lx: P.x, ly: P.y, lz: P.z, gx: P.x, gz: P.z });
    Hud.banner('POLİS HELİKOPTERİ', 'Yukarıdan izliyor. Binaların arasına gir', 'warn'); Sfx.radio();
  }
  /* Dünya her karede çağırır: oyuncunun çevresinde döner, çatıların üstünden geçer */
  function fly(e, dt) {
    const P = Player, Q = Chase.S, d = Math.hypot(P.x - e.x, P.y - e.y, P.z - e.z); H.t += dt; H.los -= dt;
    if (H.los <= 0) { H.los = 0.14; const far = Sky.st.night > 0.4 ? 260 : 320; H.see = !H.out && P.alive && !P.hidden && !P.safe && d < far && !City.segmentHit(e.x, e.y - 1.5, e.z, P.x, P.y + 1, P.z); }
    const know = H.see || (Q.on && Q.seen); if (know) { H.lx = P.x; H.ly = P.y; H.lz = P.z; }
    const ground = !FLY[P.form] && P.agl < 40; if (!H.out && (!Q.on || !armed() || (ground && Q.lv < 5 && H.t > 42))) { H.out = true; H.wait = 25; }
    H.ang += dt * (ground ? 0.2 : 0.12) * H.dir; const vx = know ? P.vx : 0, vz = know ? P.vz : 0, R = ground ? 46 : 58; let gx = H.lx + Math.sin(H.ang) * R, gz = H.lz + Math.cos(H.ang) * R, base = H.ly;
    if (H.out) { const l = dist(e.x, e.z, P.x, P.z) || 1; gx = e.x + (e.x - P.x) / l * 300; gz = e.z + (e.z - P.z) / l * 300; base = e.y; if (l > 620) { e.alive = false; H.e = null; show(false); return; } }
    H.rf -= dt; if (H.rf <= 0) { H.rf = 0.18; H.roof = Math.max(City.maxRoofAround(e.x, e.z, 14), City.maxRoofAround(e.x + e.vx * 0.9, e.z + e.vz * 0.9, 14), City.maxRoofAround(e.x + e.vx * 1.8, e.z + e.vz * 1.8, 14)); }
    const gy = Math.max(H.roof + 15, base + (ground ? 32 : 14), 34), k = clamp((d - 60) / 200, 0, 1), lim = 34 + 40 * k; let ux = (gx - e.x) * 0.5 + vx, uz = (gz - e.z) * 0.5 + vz; const ul = Math.hypot(ux, uz); if (ul > lim + Math.hypot(vx, vz) * 0.4) { const f = (lim + Math.hypot(vx, vz) * 0.4) / ul; ux *= f; uz *= f; } const top = Math.hypot(ux, uz); if (top > 74) { ux *= 74 / top; uz *= 74 / top; }
    /* önündeki çatı kendisinden yüksekse önce yükselir */
    const wall = H.roof + 7 > e.y ? 0.25 : 1, ax = e.vx, az = e.vz; e.vx = damp(e.vx, ux * wall, 1.25, dt); e.vz = damp(e.vz, uz * wall, 1.25, dt); e.vy = damp(e.vy, clamp((gy - e.y) * 0.8, -11, wall < 1 ? 26 : 17), 2.2, dt); e.x += e.vx * dt; e.y += e.vy * dt; e.z += e.vz * dt;
    const sp = Math.hypot(e.vx, e.vz), face = H.out || sp > 40 ? Math.atan2(-e.vx, -e.vz) : Math.atan2(-(H.lx - e.x), -(H.lz - e.z)); e.yaw += clamp(Forms.wrap(face - e.yaw), -1.5 * dt, 1.5 * dt); e.yaw = Forms.wrap(e.yaw);
    const cs = Math.cos(e.yaw), sn = Math.sin(e.yaw), px = (e.vx - ax) / Math.max(dt, 1e-3), pz = (e.vz - az) / Math.max(dt, 1e-3), fw = -px * sn - pz * cs, rt = px * cs - pz * sn, vf = -e.vx * sn - e.vz * cs, vr = e.vx * cs - e.vz * sn; e.pitch = damp(e.pitch, clamp(-fw * 0.02 - vf * 0.005, -0.38, 0.3), 3, dt); e.roll = damp(e.roll, clamp(-rt * 0.02 - vr * 0.006, -0.4, 0.4), 3, dt); _e.set(e.pitch, e.yaw, e.roll); e.q.setFromEuler(_e);
    H.gx = damp(H.gx, H.lx + (H.see ? 0 : Math.sin(H.t * 1.1) * 24), 4, dt); H.gz = damp(H.gz, H.lz + (H.see ? 0 : Math.cos(H.t * 0.8) * 24), 4, dt);
    /* uyarı ateşi: yalnızca hasar açıkken ve üst seviyelerde */
    if (Save.opt.hurt && Q.on && Q.lv > 3 && H.see && d < 190) { H.cd -= dt; if (H.cd <= 0) { H.bt -= dt; if (H.bt <= 0) { H.bt = 0.11; const t = d / 340; World.enemyShot(e.x - sn * 5, e.y - 1.2, e.z - cs * 5, P.x + P.vx * t, P.y + P.vy * t, P.z + P.vz * t, 3.2, 0.02); if (++H.burst >= 7) { H.burst = 0; H.cd = rnd(3.2, 5); } } } }
  }
  /* Vurulan helikopter dönerek düşer */
  function downed(e) { H.fall = { x: e.x, y: e.y, z: e.z, vx: e.vx, vy: 2, vz: e.vz, yaw: e.yaw, w: rnd(3, 5) * (Math.random() < 0.5 ? 1 : -1), t: 0 }; H.e = null; H.see = false; H.wait = 36; }
  function falling(dt) {
    const f = H.fall; if (!f) return; f.t += dt; f.vy -= 13 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.yaw += f.w * dt; f.vx *= 1 - 0.25 * dt; f.vz *= 1 - 0.25 * dt; if (Math.random() < dt * 45) Gfx.smoke.emit(f.x, f.y + 1, f.z, rnd(-1, 1), 3, rnd(-1, 1), 1.9, 1.4, 5, 0.07, 0.07, 0.075, 0.55, 0.6, -0.5);
    const g = City.isLand(f.x, f.z) ? Math.max(City.floorAt(f.x, f.z, f.y + 1), 0) : WATER_Y; if (f.y < g + 1.6 || f.t > 9) { if (City.isLand(f.x, f.z)) World.explode(f.x, g + 0.6, f.z, 12, 60, 2.2, true); else Fx.splash(f.x, f.z, 3); H.fall = null; show(false); }
  }

  /* ---------------- polis görevi ---------------- */
  /* Her ihbar: başlık, açıklama, araçların boyası */
  const CALL = [['KONTROLDEN ÇIKAN ARAÇ', 'Şoförsüz araç komut dinlemiyor', '#ff6a13'], ['ÇALINTI ARAÇ', 'Konumunu sistem veriyor', '#d6d9dc'], ['HIZ İHLALİ', 'Radara 168 km/sa ile girdi', '#f2c40f'], ['KAZA YAPIP KAÇTI', 'Şoförsüz araç durmadan uzaklaştı', '#c9182b'], ['KIRMIZI IŞIK İHLALİ', 'Üç kavşakta durmadı', '#1f8a5a'], ['KAÇAK KARGO', 'Durdurma sinyaline yanıt vermiyor', '#7a35c9'], ['PLAKASIZ ARAÇ', 'Kayıtlarda görünmüyor', '#1d2126'], ['SOKAK YARIŞI', 'Trafiği tehlikeye atıyorlar', '#14b8c4']];
  const J = { st: 'wait', t: 6, L: [], pals: [], hold: 0, lost: 0, call: null, total: 0, got: 0, told: false, last: -1 };
  const best = () => Save.data.cop || (Save.data.cop = { n: 0, b: 0 });
  function pay(k, x, y, z, label) { const p = Math.round((180 + 70 * S.lv) * (1 + 0.1 * Math.min(10, S.streak)) * k / 10) * 10; World.bonus(p); Hud.popup(x, y, z, '+' + fmtNum(p), label); return p; }
  function call() {
    const p = Chase.spot(240, 460, true); if (!p) { J.t = 1.5; return; } let i; do i = Math.floor(Math.random() * CALL.length); while (i === J.last); J.last = i; J.call = CALL[i]; const n = S.lv < 4 ? 1 : S.lv < 8 || Gfx.small ? 2 : 3;
    J.L.length = 0; const ns = Math.random() < 0.5, dir = Math.random() < 0.5 ? 1 : -1, yaw = ns ? (dir > 0 ? Math.PI : 0) : (dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    for (let k = 0; k < n; k++) { const e = Chase.add(p.x + (ns ? 0 : -dir * k * 9), p.z + (ns ? -dir * k * 9 : 0), yaw, 12, 'chase', 'kacak', ['sedan', 'hatch', 'suv'][Math.floor(Math.random() * 3)], lin(k ? '#2b2f35' : J.call[2])); e.maxHp = e.hp = 84 + S.lv * 13; Object.assign(e.c, { ai: flee, own: true, hot: false, dead: false, gt: 0, still: 0, lost: 0 }); J.L.push(e); }
    Object.assign(J, { st: 'go', hold: 0, lost: 0, total: n, got: 0, told: false }); Hud.banner('İHBAR', J.call[0] + ' · ' + J.call[1], 'info'); Sfx.radio(); Pads.rumble(0.3, 0.2, 160);
  }
  /* Kaçış yönü: kovalayanlardan uzak bir kavşak */
  function away(e, hot) {
    let b = null, bs = -1e9; for (let k = 0; k < 26; k++) {
      const x = at(2 + Math.floor(Math.random() * (N - 3))), z = at(2 + Math.floor(Math.random() * (N - 3))), d = dist(x, z, e.x, e.z); if (d < 180 || d > 760) continue; let s = rnd(0, 50); const ux = (x - e.x) / d, uz = (z - e.z) / d; s += (-Math.sin(e.yaw) * ux - Math.cos(e.yaw) * uz) * 26;
      if (hot) { const h = (px, pz) => { const q = dist(px, pz, e.x, e.z) || 1; if (q < 190) s -= Math.max(0, ((px - e.x) * ux + (pz - e.z) * uz) / q) * 130 * (1 - q / 260); s += Math.min(300, dist(px, pz, x, z)) * 0.12; }; h(Player.x, Player.z); for (const p of J.pals) if (p.alive) h(p.x, p.z); } if (s > bs) { bs = s; b = { x, z }; }
    } return b || { x: at(N >> 1), z: at(N >> 1) };
  }
  /* Kaçağın sürüşü */
  function flee(e, c, dt) {
    const P = Player, d = c.d = dist(P.x, P.z, e.x, e.z); c.stun = Math.max(0, c.stun - dt); if (c.dead) { c.st = 0; c.vt = 0; return; }
    if (!c.hot && ((S.siren && d < 175) || (d < 48 && P.y - e.y < 40) || e.hp < e.maxHp)) { for (const o of J.L) { o.c.hot = true; o.c.goal = null; } J.st = 'hunt'; if (!J.told) { J.told = true; Hud.banner('KAÇIYOR', J.total > 1 ? 'Motorlarını durdur, sonra yanlarına git' : 'Motorunu durdur, sonra yanına git', 'warn'); Sfx.threat(); help(); } }
    if (c.rev > 0) { c.rev -= dt; c.vt = -8; c.st = -0.5 * c.side; return; } c.gt -= dt; if (!c.goal || c.gt <= 0 || dist(c.goal.x, c.goal.z, e.x, e.z) < 26) { c.goal = away(e, c.hot); c.gt = 16; }
    const hurt = 0.62 + 0.38 * clamp(e.hp / e.maxHp, 0, 1), V = c.hot ? (25 + S.lv * 1.8 + clamp((60 - d) * 0.09, 0, 5) - clamp((d - 230) * 0.05, 0, 11)) * hurt : 12.5; Chase.nav(e, c, c.goal.x, c.goal.z, V, false, dt);
  }
  /* Destek ekipleri: en yakın kaçağı sıkıştırır */
  function help() {
    const n = Gfx.small ? (S.lv < 3 ? 0 : 1) : S.lv < 2 ? 0 : S.lv < 5 ? 1 : S.lv < 8 ? 2 : 3; J.pals = J.pals.filter(e => e.alive); for (let i = J.pals.length; i < n; i++) { const p = Chase.spot(110, 260, false); if (!p) break; const e = Chase.add(p.x, p.z, Math.abs(Player.x - p.x) > Math.abs(Player.z - p.z) ? (Player.x > p.x ? -Math.PI / 2 : Math.PI / 2) : (Player.z > p.z ? Math.PI : 0), 14, 'chase', 'polis'); Object.assign(e.c, { ai: hunt, own: true }); J.pals.push(e); }
    if (n && J.pals.length) Hud.popup(Player.x, Player.y + 3.4, Player.z, 'DESTEK', J.pals.length > 1 ? J.pals.length + ' ekip yolda' : 'Bir ekip yolda');
  }
  function hunt(e, c, dt) {
    const P = Player; c.d = dist(P.x, P.z, e.x, e.z); c.stun = Math.max(0, c.stun - dt); let b = null, bd = 1e9; for (const o of J.L) if (o.alive) { const d = dist(o.x, o.z, e.x, e.z) + (o.c.dead ? 400 : 0); if (d < bd) { bd = d; b = o; } }
    if (!b || J.st === 'wait') { c.mode = 'leave'; if (!c.goal || dist(c.goal.x, c.goal.z, e.x, e.z) < 24) c.goal = away(e, false); Chase.nav(e, c, c.goal.x, c.goal.z, 15, false, dt); return; } c.mode = 'chase';
    if (c.rev > 0) { c.rev -= dt; c.vt = -8; c.st = -0.5 * c.side; return; } if (b.c.dead) { if (bd - 400 < 16) { c.st = 0; c.vt = 0; return; } Chase.nav(e, c, b.x, b.z, 18, false, dt); return; }
    if (bd > 330 || c.jam > 2) { const p = Chase.spot(110, 240, true); if (p && c.d > 70) { e.x = p.x; e.z = p.z; e.vx = e.vz = 0; c.jam = 0; } } const clear = bd < 130 && Chase.open(e, b.x, b.z, bd), t = clamp(bd / 40, 0, 1.2); Chase.nav(e, c, b.x + b.vx * t, b.z + b.vz * t, 33 + S.lv * 1.9, clear, dt);
  }
  /* Kaçağın canı bitti: ilkinde motoru durur (true), sonrasında patlar */
  function stall(e) {
    const c = e.c; if (!c || c.dead || e.hp < -75) return false; c.dead = true; e.hp = 38; e.maxHp = 38; c.wait = 0; Fx.sparks(e.x, e.y + 0.9, e.z, 12, false); Gfx.flash(e.x, e.y + 1.4, e.z, 60, 0.3, 0xffa040); Sfx.stall(clamp(1 - c.d / 260, 0.15, 1)); Hud.banner('MOTORU DURDU', 'Yanına git, teslim al', 'good'); return true;
  }
  function blown(e) { const i = J.L.indexOf(e); if (i < 0) return; J.L.splice(i, 1); J.got++; pay(0.3, e.x, e.y + 3, e.z, 'ARAÇ PATLADI'); S.streak = 0; Hud.banner('ARAÇ PATLADI', 'Sağlam yakalarsan çok daha fazla puan', 'warn'); close(); }
  function arrest(e) {
    J.L.splice(J.L.indexOf(e), 1); J.got++; e.alive = false; Traffic.leave(e.x, e.y, e.z, e.yaw, e.c.car.t.name, e.c.car.col); S.n++; S.streak++; const b = best(); b.n++; b.b = Math.max(b.b, S.streak); const p = pay(1, e.x, e.y + 3, e.z, 'TESLİM ALINDI'); Sfx.mission(); Pads.rumble(0.5, 0.4, 260); Gfx.flash(e.x, e.y + 2, e.z, 90, 0.35, 0x60a0ff);
    if (J.L.length) Hud.banner('TESLİM ALINDI', J.L.length + ' araç daha kaçıyor · +' + fmtNum(p), 'good'); else { S.lv = Math.min(10, S.lv + 1); Hud.banner('GÖREV TAMAM', '+' + fmtNum(p) + ' puan · üst üste ' + S.streak, 'good'); } close();
  }
  function close(lost) { if (J.L.length) return; J.st = 'wait'; J.t = lost ? 6 : 5; J.hold = J.lost = 0; J.call = null; mark(); }
  /* Haritadaki ve ekrandaki işaret */
  function mark() { Events.marks(role() ? J.L.map(e => e.mk || (e.mk = { get x() { return e.x; }, get y() { return e.y + 1; }, get z() { return e.z; }, get alive() { return e.alive; }, r: 4, K: { h: 1.6 } })) : []); }
  function duty(dt) {
    const P = Player; for (let i = J.L.length - 1; i >= 0; i--) if (!J.L[i].alive) J.L.splice(i, 1); if (J.st !== 'wait' && !J.L.length) { close(); return; }
    if (J.st === 'wait') { if (!P.alive || P.zone) return; J.t -= dt; if (J.t <= 0) { call(); mark(); } return; } mark(); let near = 1e9, hold = false; const R = P.form === 1 ? 13 : BIG[P.form] ? 32 : FLY[P.form] ? 40 : 20;
    for (const e of J.L.slice()) {
      const c = e.c, d = Math.hypot(P.x - e.x, (P.y - e.y) * 0.6, P.z - e.z), v = Math.hypot(e.vx, e.vz); near = Math.min(near, d); c.still = v < 2.6 && c.hot ? c.still + dt : 0;
      if (d < R && v < 3 && (c.dead || c.still > 0.7) && P.speed < (FLY[P.form] ? 60 : 24)) { hold = true; J.hold += dt / 1.1; if (J.hold >= 1) { J.hold = 0; arrest(e); return; } break; }
      if (c.dead) { c.wait += dt; if (c.wait > 75 && d > 160) { e.alive = false; Traffic.leave(e.x, e.y, e.z, e.yaw, c.car.t.name, c.car.col); J.L.splice(J.L.indexOf(e), 1); } }
    }
    if (!hold) J.hold = Math.max(0, J.hold - dt * 0.7); J.near = near;
    if (J.st === 'hunt' && near > 520) { J.lost += dt; if (J.lost > 14) { for (const e of J.L) e.alive = false; J.L.length = 0; S.streak = 0; S.lv = Math.max(1, S.lv - 1); Hud.banner('KAÇAĞI KAYBETTİN', 'Yeni ihbar geliyor', 'warn'); Sfx.deny(); close(true); } } else J.lost = Math.max(0, J.lost - dt * 2);
  }

  /* ---------------- her kare ---------------- */
  /* Oyuncudan önce: görevdeyken korna düğmesi sireni açıp kapatır */
  function pre() { if (role() && Input.take('horn')) { S.siren = !S.siren; Sfx.ui(); } if (pre.on !== S.siren) { pre.on = S.siren; document.body.classList.toggle('siren', S.siren); } }
  let was = '';
  function sync() { const k = role() ? 'polis' : free() ? 'gezi' : ''; if (k === was) return; const old = was; was = k; if (old || Chase.S.on) { Chase.stop(); for (const e of Chase.list) if (e.kind !== 'takip' || k) e.alive = false; if (H.e) { H.e.alive = false; H.e = null; } H.fall = null; show(false); } if (old === 'polis') { for (const e of J.L.concat(J.pals)) e.alive = false; J.L.length = J.pals.length = 0; J.st = 'wait'; J.call = null; if (World.S && World.S.mission && World.S.mission.def.id === 'etk' && !Events.on) World.S.mission = null; } S.siren = false; S.quiet = 5; S.fast = 0; if (k === 'polis') { J.t = 6; S.lv = 1; S.streak = 0; } dress(); document.body.classList.toggle('polis', k === 'polis'); }
  function tick(dt) {
    sync(); if (H.fall) falling(dt); if (!free()) { if (H.e) { H.e.alive = false; H.e = null; show(false); } hush(); return; } if (H.e && !H.e.alive) { H.e = null; if (!H.fall) show(false); }
    S.quiet = Math.max(0, S.quiet - dt); if (role()) duty(dt); else if (armed()) { speeding(dt); const Q = Chase.S; if (Q.on) { S.join = (S.join || 0) - dt; if (S.join <= 0) { S.join = 0.6; const c = Chase.list.length < (Gfx.small ? 3 : 5) && witness(120); if (c) turn(c); } } if (Q.on && !H.e && !H.fall) { H.wait -= dt; if (H.wait <= 0 && (FLY[Player.form] || Player.agl > 40 || Q.lv > 2) && Player.alive && !Player.safe) lift(true); } } else if (Chase.S.on) Chase.stop();
    sound(dt);
  }
  function sound() {
    const P = Player, m = Gfx.camera.matrixWorldInverse.elements, pan = (o) => clamp((m[0] * o.x + m[4] * o.y + m[8] * o.z + m[12]) / Math.max(12, dist(o.x, o.z, P.x, P.z)), -1, 1); let b = null, bd = 1e9; for (const e of Chase.list) if (e.kind === 'polis' && e.c.mode !== 'leave') { const d = dist(e.x, e.z, P.x, P.z); if (d < bd) { bd = d; b = e; } }
    if (b && bd < 300) Sfx.siren(0, Math.pow(1 - bd / 300, 1.5) * (role() ? 0.45 : 0.8), pan(b), bd < 42 ? 1 : 0); else Sfx.siren(0, 0); Sfx.siren(1, role() && S.siren && P.alive ? 0.5 : 0, 0, J.st === 'hunt' && J.near < 90 ? 1 : 0);
    const h = H.e || H.fall; if (h) { const d = Math.hypot(h.x - P.x, h.y - P.y, h.z - P.z); Sfx.chop(Math.pow(clamp(1 - d / 380, 0, 1), 1.6), pan(h)); } else Sfx.chop(0);
  }
  function hush() { Sfx.siren(0, 0); Sfx.siren(1, 0); Sfx.chop(0); }
  /* Trafik: sireni açık polis (ya da oyuncu) arkadan yaklaşıyorsa kenara çekilir */
  const loud = () => role() && (S.siren || J.pals.length > 0);
  function yields(x, z) { const P = Player; if (S.siren && role() && P.agl < 12) { const dx = x - P.x, dz = z - P.z, d2 = dx * dx + dz * dz; if (d2 < 900 || (d2 < 10000 && dx * P.vx + dz * P.vz > 0)) return true; } for (const e of J.pals) if (e.alive && e.c.mode === 'chase') { const dx = x - e.x, dz = z - e.z, d2 = dx * dx + dz * dz; if (d2 < 900 || (d2 < 7000 && dx * e.vx + dz * e.vz > 0)) return true; } return false; }

  /* ---------------- modeller ---------------- */
  const LR = lin('#a3120d'), LB = lin('#0d2fb0'), BLK = lin('#0b0d10'), GM = lin('#272c32');
  /* Tepe lambası, ön koruma ve anten: trafik kalıplarına ve oyuncunun arabasına aynı parça takılır. name: LAMP anahtarı */
  function rig(g, name, hi) {
    const y = LAMP[name][0], z = LAMP[name][1], w = name === 'hero' ? 0.94 : 1.12;
    if (!hi) { mt(g, 0.4, 0.1, () => { put(g, -w / 4, y, z, w / 2, 0.1, 0.26, 0.004, LR); put(g, w / 4, y, z, w / 2, 0.1, 0.26, 0.004, LB); }); return g; }
    mt(g, 0.5, 0.2, () => { put(g, 0, y - 0.062, z, w, 0.036, 0.3, 0.012, BLK); for (const s of [-1, 1]) put(g, s * w * 0.36, y - 0.092, z, 0.09, 0.05, 0.2, 0.01, BLK); put(g, 0, y - 0.004, z, 0.14, 0.09, 0.27, 0.02, GM); });
    mt(g, 0.1, 0.05, () => { put(g, -(w / 4 + 0.035), y, z, w / 2 - 0.09, 0.1, 0.27, 0.03, LR); put(g, w / 4 + 0.035, y, z, w / 2 - 0.09, 0.1, 0.27, 0.03, LB); });
    if (name !== 'hero') { const zf = name === 'polisS' ? -2.5 : -2.5, y0 = name === 'polisS' ? 0.62 : 0.5; mt(g, 0.55, 0.5, () => { for (const s of [-1, 1]) put(g, s * 0.36, y0, zf, 0.06, 0.4, 0.08, 0.02, GM); put(g, 0, y0 + 0.17, zf, 0.98, 0.05, 0.07, 0.02, GM); put(g, 0, y0 - 0.06, zf, 0.9, 0.05, 0.07, 0.02, GM); Prim.beam(g, 0.3, y - 0.24, 1.35, 0.34, y + 0.42, 1.62, 0.014, BLK); }); }
    return g;
  }
  let grp = null, lamps = null, disc = null, cone = null, bar = null, barM = null; const GL = []; let ng = 0;
  function build() {
    if (grp) return; Chase.build(); grp = new THREE.Group(); grp.visible = false; Gfx.scene.add(grp);
    const dyn = (m, n) => { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, _c.set(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.count = n || 0; m.frustumCulled = false; grp.add(m); return m; };
    lamps = dyn(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), 96));
    const c = makeCanvas(64, 64), x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.52)'); r.addColorStop(0.6, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = '#000'; x.fillRect(0, 0, 64, 64); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    disc = dyn(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -7 }), 40)); disc.renderOrder = 4;
    /* arama ışığı: uca doğru genişleyen, kenarları yumuşak huzme */
    const g = new THREE.CylinderGeometry(0.05, 1, 1, 30, 1, true).translate(0, -0.5, 0); cone = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 0.3 } }, vertexShader: 'varying float vT; varying vec3 vN, vV; void main() { vT = -position.y; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * vec3(normal.x, 0.0, normal.z)); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }', fragmentShader: 'varying float vT; varying vec3 vN, vV; uniform float uK; void main() { float f = abs(dot(normalize(vN), normalize(vV))); float a = pow(f, 2.2) * pow(1.0 - vT, 1.15) * smoothstep(0.0, 0.03, vT) * uK; gl_FragColor = vec4(vec3(0.82, 0.92, 1.0) * a, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); cone.frustumCulled = false; cone.renderOrder = 7; cone.visible = false; grp.add(cone);
    H.m = Twin.make(9, 3); const L = H.m.mat.userData.L; L.uPaint.value.copy(_c.setRGB(...lin('#eef1f2'))); L.uCamA.value.copy(_c.setRGB(...lin('#0a1c46'))); L.uCamB.value.copy(_c.setRGB(...lin('#dfe5e8'))); H.r = { x: 0, y: 0, z: 0, q: new THREE.Quaternion(), f: [1, 0, 0, 0, 0], lit: true, slot: 3, far: 0, sp: 0, ux: 0, uy: 1, uz: 0 };
    const p = Car.parts(), b = rig(new GeoBuilder(true), 'hero', true); barM = Veh.material({ local: true }); bar = new THREE.Mesh(b.build(false), barM); bar.castShadow = true; bar.visible = false; bar.userData.solo = true; p.grp.add(bar);
  }
  /* Görevdeyken araba polis kaplamasını giyer */
  const badge = () => role() || (Save.opt.free && Save.opt.role === 'polis' && !Online.on && !Events.on && Game.state === 'menu');
  function dress() { if (!Car.ready) return; const on = badge(); if (dress.on === on) return; dress.on = on; Look.apply(1); if (bar) bar.visible = on; }
  function show(on) { if (H.m) H.m.root.visible = on; if (cone) cone.visible = false; }

  /* ---------------- çizim ---------------- */
  const RED = [10, 0.35, 0.2], BLU = [0.25, 0.9, 12];
  function box(m, x, y, z, q, sx, sy, sz, col) { if (m.count >= m.instanceMatrix.count) return; _p.set(x, y, z); _s.set(sx, sy, sz); _m.compose(_p, q, _s); const i = m.count++; _m.toArray(m.instanceMatrix.array, i * 16); m.instanceColor.setXYZ(i, col[0], col[1], col[2]); }
  function glow(x, y, z, col, k, s) { const g = GL[ng] || (GL[ng] = [0, 0, 0, 0, 0, 0, 0]); ng++; g[0] = x; g[1] = y; g[2] = z; g[3] = col[0] * k; g[4] = col[1] * k; g[5] = col[2] * k; g[6] = s; }
  /* Çakar: önce sol kırmızı üç kez, sonra sağ mavi üç kez. Döner: yanan yan (−1, 1) ya da 0 */
  function beat(time, id, hot) { const p = (time * (hot ? 1.75 : 0.62) + id * 0.373) % 1, q = p < 0.5 ? p * 2 : p * 2 - 1; const on = hot ? q < 0.2 || (q > 0.32 && q < 0.52) || (q > 0.64 && q < 0.84) : q < 0.42; return on ? (p < 0.5 ? -1 : 1) : 0; }
  let hue = 0;
  /* Bir aracın tepe lambası: yanan lamba, parıltısı ve yerdeki rengi */
  function crown(x, y, z, q, key, id, hot, d2, night, time) {
    const s = beat(time, id, hot); if (!s) return 0; const L = LAMP[key], w = key === 'hero' ? 0.94 : 1.12, col = s < 0 ? RED : BLU; _v.set(s * (w / 4 + 0.035), L[0], L[1]).applyQuaternion(q); const lx = x + _v.x, ly = y + _v.y, lz = z + _v.z; if (d2 < 60000) box(lamps, lx, ly, lz, q, w / 2 - 0.07, 0.108, 0.28, col);
    glow(lx, ly + 0.05, lz, col, hot ? 0.3 : 0.12, hot ? 3.4 : 2); if (night > 0.12 && d2 < 40000 && y < 6) { _v.set(s * 2.6, 0, 0).applyQuaternion(q); const k = night * (hot ? 0.011 : 0.006); box(disc, x + _v.x, y + 0.05, z + _v.z, IDQ, 17, 1, 17, [col[0] * k, col[1] * k, col[2] * k]); } return s;
  }
  const IDQ = new THREE.Quaternion();
  function draw(time) {
    ng = 0; if (!grp) return; const on = free(); grp.visible = on; if (!on) return; lamps.count = disc.count = 0; const cam = Gfx.camera.position, night = clamp(Sky.st.night, 0, 1); let nb = 1e9, nx = 0, ny = 0, nz = 0, ns = 0;
    const near = (x, y, z, s, d2) => { if (s && d2 < nb) { nb = d2; nx = x; ny = y; nz = z; ns = s; } };
    for (const e of Chase.list) { if (e.kind !== 'polis' || !e.c.car) continue; const c = e.c, d2 = (e.x - cam.x) ** 2 + (e.y - cam.y) ** 2 + (e.z - cam.z) ** 2; if (d2 > 640000) continue; _e.set(c.pit, e.yaw, c.rol); _q.setFromEuler(_e); near(e.x, e.y, e.z, crown(e.x, e.y, e.z, _q, c.car.t.name, e.id, c.mode !== 'leave', d2, night, time), d2); }
    if (Traffic.live) for (const c of Traffic.live) { if (!c.t.cop || c.dead || c.st !== 'drive') continue; const d2 = (c.x - cam.x) ** 2 + (c.y - cam.y) ** 2 + (c.z - cam.z) ** 2; if (d2 > 160000) continue; _e.set(c.pit, c.yaw, c.rol); _q.setFromEuler(_e); crown(c.x, c.y, c.z, _q, c.t.name, c.spin0 || (c.spin0 = 1 + Math.random() * 9), false, d2, night, time); }
    /* oyuncunun kendi tepe lambası; öteki makinelerde iki küçük çakar */
    const P = Player; if (role() && P.alive && (P.form || P.phase === 'fly')) {
      if (P.form === 1) { const G = Car.parts().grp; if (S.siren) near(G.position.x, G.position.y, G.position.z, crown(G.position.x, G.position.y, G.position.z, G.quaternion, 'hero', 0.4, true, P.cam === 1 ? 1e5 : 30, night, time), 30); }
      else { const s = beat(time, 0.4, S.siren); if (s && (S.siren || time % 2 < 1)) { const x = P.x + P.right.x * s * 0.7, y = P.y + TOP[P.form], z = P.z + P.right.z * s * 0.7; glow(x, y, z, s < 0 ? RED : BLU, 0.4, 4.5); near(x, y, z, S.siren ? s : 0, 30); } }
    }
    /* gece en yakın çakarın rengi çevredeki duvarlara vurur */
    if (ns && night > 0.25 && nb < 6400 && ns !== hue) { hue = ns; Gfx.flash(nx, ny + 3.2, nz, 11 * night, 0.24, ns < 0 ? 0xff2818 : 0x2858ff); } else if (!ns) hue = 0;
    chopper(time, night, cam); for (const m of [lamps, disc]) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  }
  let ht = 0;
  function chopper(time, night, cam) {
    const o = H.e || H.fall; if (!o) { if (H.m.root.visible) show(false); cone.visible = false; return; } const r = H.r, dt = Math.min(0.05, Math.max(0, time - ht)); ht = time; if (H.fall) { _e.set(0.3, H.fall.yaw, 0.35); r.q.setFromEuler(_e); } else r.q.copy(o.q); r.x = o.x; r.y = o.y; r.z = o.z; r.far = Math.hypot(o.x - cam.x, o.y - cam.y, o.z - cam.z); r.lit = night > 0.15; r.f[0] = H.fall ? 0.6 : 1; H.m.root.visible = true; H.m.draw(r, dt);
    if (H.fall) { cone.visible = false; return; } const s = beat(time, o.id, true); if (s) { _v.set(s * 0.9, 0.2, 1.2).applyQuaternion(r.q); glow(o.x + _v.x, o.y - 1.1, o.z + _v.z, s < 0 ? RED : BLU, 0.4, 4.2); }
    /* arama ışığı */
    const gy = Math.max(City.isLand(H.gx, H.gz) ? City.groundY(H.gx, H.gz) : WATER_Y, 0) , ty = Math.max(gy, H.see ? Player.y - 1.5 : gy); _v.set(H.gx - o.x, ty - (o.y - 1.4), H.gz - o.z); const L = _v.length() || 1; cone.visible = !H.out && L < 420; if (!cone.visible) return; _v.multiplyScalar(1 / L); const R = clamp(L * 0.085, 3.5, 11); cone.position.set(o.x, o.y - 1.4, o.z); cone.quaternion.setFromUnitVectors(DOWN, _v); cone.scale.set(R, L, R); cone.material.uniforms.uK.value = 0.07 + 0.34 * night;
    if (ty < 5) { const k = 0.05 + 0.5 * night; box(disc, H.gx, gy + 0.07, H.gz, IDQ, R * 3, 1, R * 3, [k * 0.85, k * 0.95, k]); } if (night > 0.3 && time - (H.fl || 0) > 0.1) { H.fl = time; Gfx.flash(H.gx, ty + 7, H.gz, 34 * night, 0.32, 0xdcecff); }
  }

  /* ---------------- gösterge ---------------- */
  function hud(K, small) {
    if (!role() || Game.state !== 'play') return; const dik = Input.touch && K.W < 600, w = dik ? 214 : 250, W = dik ? 28 + w : K.W, y = dik ? 162 : (small || Input.touch ? 52 : 66) + (W < 600 ? 42 : 0), g = K.g; K.rect(W / 2 - w / 2, y - 17, w, J.st === 'wait' ? 40 : 52, 'rgba(8,10,12,.66)'); const bar = (k, c) => { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(W / 2 - 100, y + 27, 200, 4); g.fillStyle = c; g.fillRect(W / 2 - 100, y + 27, 200 * clamp(k, 0, 1), 4); };
    if (S.siren) { const q = Math.sin(K.time * 14) > 0; for (const s of [-1, 1]) { g.fillStyle = (s < 0) === q ? (s < 0 ? '#ff3a28' : '#2f74ff') : 'rgba(0,0,0,.55)'; g.fillRect(W / 2 + s * (w / 2 - 9) - 6, y - 11, 12, 22); } } else if (!Input.touch && Player.alive) { K.txt('H · SİREN', W / 2 + w / 2 - 34, y - 28, K.COL.line, K.F_TXT); }
    if (J.st === 'wait') { K.txt('DEVRİYE', W / 2, y - 3, K.COL.line, K.F_TXT); K.txt('İhbar bekleniyor · seviye ' + S.lv, W / 2, y + 13, K.COL.sky, K.F_TXT); return; }
    let e = null, bd = 1e9; for (const o of J.L) { const d = dist(o.x, o.z, Player.x, Player.z); if (d < bd) { bd = d; e = o; } } if (!e) return; K.txt(J.call ? J.call[0] : 'KAÇAK', W / 2, y - 3, J.st === 'hunt' && Math.sin(K.time * 8) > 0 ? K.COL.red : K.COL.yellow, K.F_TXT);
    if (J.hold > 0.02) { K.txt('TESLİM ALINIYOR', W / 2, y + 14, K.COL.line, K.F_TXT); bar(J.hold, K.COL.green || '#5ad07a'); return; } if (e.c.dead) { K.txt('MOTORU DURDU · ' + Math.round(bd) + ' m', W / 2, y + 14, K.COL.line, K.F_TXT); bar(1, K.COL.sky); return; }
    if (J.lost > 1) { K.txt('KAÇIYOR ' + Math.max(1, Math.ceil(14 - J.lost)), W / 2, y + 14, K.COL.red, K.F_TXT); bar(1 - J.lost / 14, K.COL.red); return; } K.txt((J.L.length > 1 ? J.L.length + ' ARAÇ · ' : '') + (J.st === 'hunt' ? 'MOTORU ' : 'UZAKLIK ') + (J.st === 'hunt' ? '%' + Math.max(1, Math.round(e.hp / e.maxHp * 100)) + ' · ' : '') + Math.round(bd) + ' m', W / 2, y + 14, K.COL.line, K.F_TXT); bar(J.st === 'hunt' ? e.hp / e.maxHp : 1, J.st === 'hunt' ? K.COL.orange : K.COL.sky);
  }
  /* Görev kartının yazısı */
  const text = () => (role() ? ['POLİS', J.st === 'wait' ? 'Seviye ' + S.lv + ' · üst üste ' + S.streak : 'Kaçağı durdur, teslim al'] : null);
  /* Radardaki renk: 0 düşman, 1 kaçak, 2 dost */
  const side = (e) => (e.kind === 'kacak' ? 1 : e.c && e.c.ai ? 2 : 0);
  return { report, S, H, J, BOX, LAMP, FLY, skin, rig, build, dress, badge, free, role, armed, want, begin, offence, caught, fly, downed, stall, blown, pre, tick, draw, hud, text, side, yields, hush, home, get loud() { return loud(); }, get eye() { return !!(H.e && H.see); }, get glows() { return GL; }, get lit() { return ng; }, get hot() { return role() && J.st === 'hunt'; } };
})();
