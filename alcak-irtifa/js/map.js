'use strict';
/* Harita (Tab): düz bir çizim değil, oyunun kendi dünyası. Kamera makineden göğe yükselir; şehir, ada ve deniz canlı bir maket gibi
   döndürülür, yakınlaştırılır. Etkinlikler ve hedefler maketin üstünde iğneyle durur; seçilen yere kamera dalarak inilir */

const MapView = (() => {
  const X0 = -1720, X1 = 4860, Z0 = -1760, Z1 = 2860, DMIN = 240, DMAX = 7000, FOV = 40;
  const V = { x: 1200, z: 400, d: 1900, yaw: 0.35, tilt: 0 }, C = { x: 0, z: 0, d: 0, yaw: 0, tilt: 0, y: 0 };      // V: istenen bakış, C: kameranın o anki yeri
  let cv = null, g = null, drag = null, pick = null, hov = null, t = 0, open = false, W = 0, H = 0, D = 1, rise = 1, dive = 0, sunT = 0, sx0 = 1e9, sz0 = 0, sd0 = 0, first = true;
  const pts = new Map(), KEY = Object.create(null), from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), f: 60 }, to = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
  const _p = new THREE.Vector3(), _f = new THREE.Vector3(), _m = new THREE.Matrix4(), _u = new THREE.Vector3(0, 1, 0), S = { x: 0, y: 0, z: 0 };
  const PLACE = [['ŞEHİR MERKEZİ', 240, -560, 230], ['LİMAN', -900, 1270, 60], ['KARTAL ADASI', 3300, -80, 420], ['ASMA KÖPRÜ', 1815, 0, 120], ['ÜS', 700, 2230, 40]];
  const COL = { y: '#ffc914', w: '#f4f1e8', r: '#ff5a3c', s: '#7fd4e8', k: '#0c0d0f' };

  /* ---------------- kamera ---------------- */
  const pitchOf = (d, tilt) => clamp(lerp(0.60, 1.10, smoothstep(300, 5000, d)) + tilt, 0.22, 1.52);
  function aim(o, p, q) {
    const a = pitchOf(o.d, o.tilt), h = Math.cos(a) * o.d; p.set(o.x + Math.sin(o.yaw) * h, o.y + Math.sin(a) * o.d, o.z + Math.cos(o.yaw) * h);
    const lo = Math.max(City.groundY(p.x, p.z), City.roofAt(p.x, p.z)) + 34; if (p.y < lo) p.y = lo; _m.lookAt(p, _f.set(o.x, o.y, o.z), _u); q.setFromRotationMatrix(_m);
  }
  function put(p, q, fov, near) { const c = Gfx.camera; c.position.copy(p); c.quaternion.copy(q); c.up.set(0, 1, 0); if (c.fov !== fov || c.near !== near) { c.fov = fov; c.near = near; c.updateProjectionMatrix(); } c.updateMatrixWorld(); }
  function hold() { V.d = clamp(V.d, DMIN, DMAX); V.x = clamp(V.x, X0 + 260, X1 - 260); V.z = clamp(V.z, Z0 + 260, Z1 - 160); V.tilt = clamp(V.tilt, -0.45, 0.6); }
  function follow(dt, k) { const e = 1 - Math.exp(-dt * k); C.x += (V.x - C.x) * e; C.z += (V.z - C.z) * e; C.d *= Math.pow(V.d / C.d, e); let a = V.yaw - C.yaw; a -= Math.round(a / TAU) * TAU; C.yaw += a * e; C.tilt += (V.tilt - C.tilt) * e; C.y += (Math.max(0, City.groundY(C.x, C.z)) * smoothstep(3600, 900, C.d) - C.y) * (1 - Math.exp(-dt * 4)); }

  /* Dünya → ekran (CSS pikseli); kameranın arkasındaysa false */
  function at(x, y, z) { const c = Gfx.camera; _p.set(x, y, z).applyMatrix4(c.matrixWorldInverse); S.z = -_p.z; if (S.z < 1) return false; _p.applyMatrix4(c.projectionMatrix); S.x = (_p.x * 0.5 + 0.5) * W; S.y = (0.5 - _p.y * 0.5) * H; return true; }
  /* Ekran → yer: ışın arazide ilerler, sonra binalara bakılır */
  function ray(px, py) { const c = Gfx.camera, k = Math.tan(c.fov * DEG / 2); return _f.set((px / W * 2 - 1) * k * W / H, (1 - py / H * 2) * k, -1).normalize().applyQuaternion(c.quaternion); }
  function plane(px, py) { const d = ray(px, py), c = Gfx.camera.position; if (d.y > -0.03) return null; const s = Math.min(9000, (c.y - C.y) / -d.y); return { x: c.x + d.x * s, z: c.z + d.z * s }; }
  function ground(px, py) {
    const d = ray(px, py), c = Gfx.camera.position, dx = d.x, dy = d.y, dz = d.z; if (dy > -0.02) return null; let a = 0, b = 0;
    for (let i = 0; i < 400; i++) { b = a + Math.max(8, (c.y + dy * a - Math.max(0, City.groundY(c.x + dx * a, c.z + dz * a))) * 0.45); if (c.y + dy * b < Math.max(WATER_Y, City.groundY(c.x + dx * b, c.z + dz * b))) break; a = b; if (a > 12000) return null; }
    for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (c.y + dy * m < Math.max(WATER_Y, City.groundY(c.x + dx * m, c.z + dz * m))) b = m; else a = m; }
    const e = { x: c.x + dx * b, y: c.y + dy * b, z: c.z + dz * b }, s = Math.max(0, b - 900); if (Math.abs(e.x) < City.E && City.segmentHit(c.x + dx * s, c.y + dy * s, c.z + dz * s, e.x, e.y, e.z)) { e.x = City.hit.x; e.y = City.hit.y; e.z = City.hit.z; } return e;
  }

  /* ---------------- maketin üstündeki işaretler ---------------- */
  const pinH = () => clamp(C.d * 0.055, 26, 330), alt = (x, z) => Math.max(0, City.groundY(x, z));
  function text(s, x, y, size, col, al, face) { g.font = '700 ' + size + 'px ' + (face || '"Barlow Semi Condensed", "Segoe UI", sans-serif'); g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.6; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,12,14,.8)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }
  /* Yere yatık halka */
  function ring(x, y, z, r, col, w) { g.beginPath(); let ok = false; for (let i = 0; i <= 30; i++) { const a = i / 30 * TAU; if (!at(x + Math.cos(a) * r, y, z + Math.sin(a) * r)) { ok = false; continue; } if (ok) g.lineTo(S.x, S.y); else g.moveTo(S.x, S.y); ok = true; } g.strokeStyle = col; g.lineWidth = w; g.stroke(); }
  function pin(x, y, z, h, col, r, label) {
    if (!at(x, y, z)) return false; const x0 = S.x, y0 = S.y; if (x0 < -80 || x0 > W + 80 || y0 < -30 || y0 > H + 240) return false; if (!at(x, y + h, z)) return false; const x1 = S.x, y1 = S.y;
    g.lineWidth = 4; g.strokeStyle = 'rgba(8,10,12,.65)'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.lineWidth = 1.8; g.strokeStyle = col; g.stroke(); S.x = x1; S.y = y1;
    g.save(); g.translate(x1, y1); g.rotate(Math.PI / 4); g.fillStyle = 'rgba(8,10,12,.85)'; g.fillRect(-r - 2.4, -r - 2.4, r * 2 + 4.8, r * 2 + 4.8); g.fillStyle = col; g.fillRect(-r, -r, r * 2, r * 2); g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(-r, -r, r * 2, r); g.restore();
    g.font = '900 14px "Big Shoulders Stencil", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#111'; g.fillText(label, x1, y1 + 1); return true;
  }
  /* Etkinlik adları: bir iğnenin adları bir arada kalır; yer yoksa iğnenin soluna geçer, orası da doluysa aşağı kayar */
  function names(L) {
    g.font = '700 14px "Barlow Semi Condensed", "Segoe UI", sans-serif'; const put = [head, [W - 98, 0, W, 98]], hit = (a, y, w, h) => put.find(p => p[0] < a + w + 5 && a < p[2] + 5 && p[1] < y + h && y < p[3]);
    for (const q of L) { q.w = 0; for (const n of q.s) q.w = Math.max(q.w, g.measureText(n).width); q.h = q.s.length * 16.5; put.push([q.x - 9, q.y - 9, q.x + 9, q.y + 11]); q.y -= q.h / 2; } L.sort((a, b) => a.y - b.y);
    for (const q of L) {
      if (q.x > W + 6 || q.x < -6) continue; const R = q.x + q.o, Lf = q.x - q.o - q.w; let a = clamp(R, 4, W - 6 - q.w), y = q.y, best = 1e9;
      for (const v of q.p._lf ? [Lf, R] : [R, Lf]) { if (v < 4 || v + q.w > W - 6) continue; let u = q.y; for (let n = 0, c; n < 30 && (c = hit(v, u, q.w, q.h)); n++) u = c[3] + 0.5; if (u - q.y < best - 6) { best = u - q.y; a = v; y = u; } }
      q.y = y; q.p._lf = a === Lf; put.push([a, q.y, a + q.w, q.y + q.h]); q.s.forEach((n, i) => text(n, a === Lf ? a + q.w : a, q.y + 8.25 + i * 16.5, 14, q.on ? COL.y : COL.w, a === Lf ? 'right' : 'left'));
    }
  }
  /* Yarış yolu: arazinin arkasında kalan parçalar soluk */
  let road = null, roadT = 0, head = [0, 0, 0, 0];
  function seen(x, y, z) { const c = Gfx.camera.position, dx = c.x - x, dy = c.y - y, dz = c.z - z, l = Math.hypot(dx, dy, dz) || 1; for (const s of [30, 70, 130, 220, 340, 520]) { if (s > l) break; const k = s / l; if (y + dy * k < City.groundY(x + dx * k, z + dz * k) - 2) return false; } return true; }
  function track() {
    const m = Terrain.main; if (!m) return; const n = Math.max(3, Math.round(C.d / 420)); if (--roadT < 0 || !road) { roadT = 14; road = []; for (let i = 0; i < m.n; i += n) road.push([m.x[i], m.y[i] + 2, m.z[i], seen(m.x[i], m.y[i] + 3, m.z[i])]); if (road.length) road.push(road[0]); }
    for (const v of [false, true]) { g.beginPath(); let on = false; for (const q of road) { if (q[3] !== v || !at(q[0], q[1], q[2])) { on = false; continue; } if (on) g.lineTo(S.x, S.y); else g.moveTo(S.x, S.y); on = true; } g.lineJoin = g.lineCap = 'round'; if (v) { g.strokeStyle = 'rgba(8,10,12,.55)'; g.lineWidth = 5.4; g.stroke(); } g.strokeStyle = v ? COL.y : 'rgba(255,201,20,.28)'; g.lineWidth = v ? 2.8 : 1.6; g.stroke(); }
  }

  function draw() {
    const P = Player, h = pinH(), al = smoothstep(0.55, 1, rise); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); if (al <= 0) { Hud3D.off(); return; } g.globalAlpha = al; const h3 = Hud3D.on, K3 = Hud3D.mk; if (h3) { Hud3D.begin(W, H); K3.begin(C.d, C.yaw, pitchOf(C.d, C.tilt), al); } track();
    for (const p of PLACE) if (h3) K3.place(p[0], p[1], p[3], p[2]); else if (at(p[1], p[3], p[2])) { const k = clamp(4200 / S.z, 0.5, 1.25); if (C.d > 700) text(p[0], S.x, S.y, Math.round(20 * k), 'rgba(244,241,232,.95)', 'center', '"Big Shoulders Stencil", sans-serif'); }
    if (!Events.on) for (const e of World.ents) { if (!e.alive || !e.K) continue; const big = e.kind === 'colossus' || e.kind === 'boss'; if (e.kind === 'oyuncu') { const y = World.aimY(e) + 1; if (h3) K3.car(e.x, y, e.z, e.fx, e.fz, e.col); if (at(e.x, y, e.z)) { if (!h3) { g.fillStyle = e.col; g.beginPath(); g.arc(S.x, S.y, 6, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke(); } text(e.K.name, S.x, S.y - 20, 14, e.col); } continue; } if (h3) { K3.dot(e.x, World.aimY(e), e.z, big); continue; } if (!at(e.x, World.aimY(e), e.z)) continue; if (S.x < -9 || S.x > W + 9 || S.y < -9 || S.y > H + 9) continue; const r = big ? 6 : 2.7; g.fillStyle = 'rgba(8,10,12,.7)'; g.fillRect(S.x - r - 1, S.y - r - 1, r * 2 + 2, r * 2 + 2); g.fillStyle = COL.r; g.fillRect(S.x - r, S.y - r, r * 2, r * 2); }
    const M = World.S; if (M && M.mission && M.mission.marks && !Events.on) for (const m of M.mission.marks) if (m.alive !== false) ring(m.x, alt(m.x, m.z) + 2, m.z, C.d * (0.016 + 0.004 * Math.sin(t * 5)), COL.r, 2.6);
    if (!Events.on && !Online.on) { const L = Events.spotList().map(s => { const c = Gfx.camera.position; return [Math.hypot(s.x - c.x, s.z - c.z), s]; }).sort((a, b) => b[0] - a[0]), NM = []; for (const [, s] of L) { const on = hov === s || (pick && pick.spot === s), y = Math.max(s.y, WATER_Y); s._y = y; ring(s.x, y + 1, s.z, C.d * 0.013, on ? COL.y : 'rgba(255,201,20,.6)', on ? 3 : 1.8); if (h3) { const y2 = K3.pin(s.x, y, s.z, h * 0.62, on, s.ids.length > 1 ? String(s.ids.length) : '!'); if (!at(s.x, y2, s.z)) { s._sx = -1e4; continue; } } else if (!pin(s.x, y, s.z, h * (on ? 1.25 : 1), COL.y, on ? 11 : 9, s.ids.length > 1 ? String(s.ids.length) : '!')) { s._sx = -1e4; continue; } s._sx = S.x; s._sy = S.y; if (on || C.d < 3300) { const x = S.x, y1 = S.y; const o = h3 ? 13 + Math.min(44, h * (on ? 0.3 : 0.23) * H / (2 * Math.tan(FOV * DEG / 2) * S.z)) : 20; NM.push({ s: s.ids.map(id => Events.find(id).name), x, o, y: y1, on, p: s }); } } names(NM); }
    if (Twister.S.on && Twister.S.k > 0.1) { const s = Twister.S; for (const k of [1, 2.1, 3.2]) ring(s.x, s.y + 3, s.z, 26 * k + 8 * Math.sin(t * 4 + k), 'rgba(214,222,232,' + (0.95 - k * 0.2).toFixed(2) + ')', 3); if (at(s.x, s.y + 3, s.z)) text('HORTUM', S.x, S.y - 26, 15, '#dfe6ee'); }
    if (!Online.on && !Events.on && City.station) { const s = City.station; if (at(s.x, 26, s.z)) { const w = 62, x = Math.round(S.x), y = Math.round(S.y) - 12; g.fillStyle = '#0d2350'; g.fillRect(x - w / 2, y - 12, w, 20); g.fillStyle = '#17b3ad'; g.fillRect(x - w / 2, y + 8, w, 3); text('KARAKOL', x, y + 3, 13, '#fff'); } }
    for (const q of Defter.dots()) if (at(q.x, Math.max(q.y, WATER_Y), q.z)) text('?', S.x, S.y - 6, 26, COL.y, 'center', '"Big Shoulders Stencil", sans-serif');
    if (Race.R.on) for (const c of Race.R.cars) { if (c.off) continue; const a = Race.at(Race.R.path, c.total, c.d || 0, {}); if (h3) K3.car(a.x, a.y + 1, a.z, a.tx || 0, a.tz || -1, c.hex); else if (at(a.x, a.y + 2, a.z)) { g.fillStyle = c.hex; g.beginPath(); g.arc(S.x, S.y, 5, 0, TAU); g.fill(); g.strokeStyle = '#111'; g.lineWidth = 1.5; g.stroke(); } }
    if (pick && h3) K3.pick(pick.x, pick.y, pick.z, !pick.spot); else if (pick) { ring(pick.x, pick.y + 1, pick.z, C.d * (0.017 + 0.004 * Math.sin(t * 6)), COL.s, 3); ring(pick.x, pick.y + 1, pick.z, C.d * 0.006, COL.s, 2); if (!pick.spot && at(pick.x, pick.y, pick.z)) { const x = S.x, y = S.y; if (at(pick.x, pick.y + h * 1.6, pick.z)) { const q = g.createLinearGradient(x, y, S.x, S.y); q.addColorStop(0, 'rgba(127,212,232,.95)'); q.addColorStop(1, 'rgba(127,212,232,0)'); g.strokeStyle = q; g.lineWidth = 5; g.beginPath(); g.moveTo(x, y); g.lineTo(S.x, S.y); g.stroke(); } } }
    /* oyuncu: yere yatık ok, uçuyorsa yere inen irtifa çizgisi */
    { const y0 = alt(P.x, P.z) + 1, l = Math.hypot(P.fx, P.fz) || 1, fx = P.fx / l, fz = P.fz / l, r = C.d * 0.02, y = Math.max(P.y, y0), Q = [[0, 1.15], [0.72, -0.85], [0, -0.38], [-0.72, -0.85]]; const k = t * 0.8 % 1; ring(P.x, y0, P.z, r * (0.9 + k * 1.7), 'rgba(255,255,255,' + (0.75 * (1 - k)).toFixed(2) + ')', 2.4);
      if (h3) K3.me(P, y0); else {
      if (y - y0 > 12 && at(P.x, y0, P.z)) { const ax = S.x, ay = S.y; if (at(P.x, y, P.z)) { g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(S.x, S.y); g.stroke(); g.setLineDash([]); } }
      g.beginPath(); let ok = true; Q.forEach((q, i) => { if (!at(P.x + (fx * q[1] - fz * q[0]) * r, y + 1, P.z + (fz * q[1] + fx * q[0]) * r)) { ok = false; return; } if (i) g.lineTo(S.x, S.y); else g.moveTo(S.x, S.y); }); if (ok) { g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 2.4; g.lineJoin = 'round'; g.stroke(); g.fill(); } } }
    /* pusula */
    if (h3) { K3.end(); Hud3D.end(Math.min(0.05, dtL)); } else { const x = W - 54, y = 58, a = C.yaw; g.save(); g.translate(x, y); g.beginPath(); g.ellipse(0, 0, 30, 30 * Math.sin(pitchOf(C.d, C.tilt)), 0, 0, TAU); g.fillStyle = 'rgba(12,13,15,.72)'; g.fill(); g.strokeStyle = 'rgba(244,241,232,.55)'; g.lineWidth = 1.5; g.stroke(); const s = Math.sin(pitchOf(C.d, C.tilt)), n = (k, r) => [Math.sin(k) * r, -Math.cos(k) * r * s]; const N = n(a, 24), E = n(a + 0.35, 9), F = n(a - 0.35, 9), B = n(a + Math.PI, 20); g.beginPath(); g.moveTo(N[0], N[1]); g.lineTo(E[0], E[1]); g.lineTo(F[0], F[1]); g.closePath(); g.fillStyle = COL.y; g.fill(); g.beginPath(); g.moveTo(B[0], B[1]); g.lineTo(E[0], E[1]); g.lineTo(F[0], F[1]); g.closePath(); g.fillStyle = 'rgba(244,241,232,.5)'; g.fill(); const K = n(a, 40); text('K', K[0], K[1], 14, COL.y); g.restore(); }
    g.globalAlpha = 1;
  }

  function size() { D = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight; const w = Math.round(W * D), h = Math.round(H * D); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }
  /* k > 1 yaklaşır; imlecin altındaki yer yerinde kalır */
  function zoom(k, px, py) { const q = plane(px, py), d = clamp(V.d / k, DMIN, DMAX), r = d / V.d; V.d = d; if (q && Math.hypot(q.x - V.x, q.z - V.z) < V.d * 3 + 900) { V.x = q.x + (V.x - q.x) * r; V.z = q.z + (V.z - q.z) * r; } hold(); }
  function pan(dx, dy) { const k = 2 * C.d * Math.tan(FOV * DEG / 2) / H, s = Math.sin(pitchOf(C.d, C.tilt)), c = Math.cos(C.yaw), n = Math.sin(C.yaw); V.x -= (dx * c + dy / s * n) * k; V.z -= (-dx * n + dy / s * c) * k; hold(); }
  const spotAt = (x, y) => { if (Events.on || Online.on) return null; let b = null, bd = 26; for (const s of Events.spotList()) { if (s._sx === undefined) continue; let d = Math.hypot(s._sx - x, s._sy - y); if (at(s.x, s._y || 0, s.z)) d = Math.min(d, Math.hypot(S.x - x, S.y - y) + 6); if (d < bd) { bd = d; b = s; } } return b; };

  function info() {
    const b = $('mapGo'), i = $('mapInfo'); if (pick && pick.spot) { i.innerHTML = pick.spot.ids.map(id => { const d = Events.find(id), w = (Save.data.ev || {})[id]; return '<b>' + d.name + '</b> ' + d.goal + (w && w.m ? ' · ' + Events.MN[w.m] : ''); }).join('<br>'); b.textContent = pick.spot.ids.length > 1 ? 'Etkinliği seç' : 'Başlat'; b.hidden = false; }
    else if (pick) { const land = City.isLand(pick.x, pick.z); i.textContent = (pick.x > BASE.ix0 - 60 && pick.x < BASE.ix1 + 60 && pick.z > BASE.iz0 ? 'Üs' : pick.x > 1980 ? (land ? 'Kartal Adası' : 'Ada açıkları') : land ? 'Şehir' : 'Deniz') + ' · ' + (Math.hypot(pick.x - Player.x, pick.z - Player.z) / 1000).toFixed(1).replace('.', ',') + ' km'; b.textContent = 'Buraya git'; b.hidden = false; }
    else { i.textContent = Events.on ? 'Etkinlik sürerken yer değiştirilemez' : Input.touch ? 'Sürükle: kaydır · iki parmak: yakınlaştır, döndür · dokun: seç' : 'Tıkla: seç · sürükle: kaydır · sağ tuşla sürükle: döndür · tekerlek: yakınlaş'; b.hidden = true; }
  }
  function choose(x, y) { if (Events.on) return; const s = spotAt(x, y); if (s) pick = { x: s.x, y: s._y || Math.max(s.y, WATER_Y), z: s.z, spot: s }; else { const q = ground(x, y); if (!q) return; pick = { x: clamp(q.x, X0 + 120, X1 - 120), y: Math.max(q.y, 0), z: clamp(q.z, Z0 + 120, Z1 - 60) }; } Sfx.ui(); info(); }
  function go() { if (!pick || Events.on) return; const p = pick; Game.map(); if (p.spot) { if (p.spot.ids.length > 1) Game.pickEvent(p.spot.ids); else Game.event(p.spot.ids[0]); } else Forms.warp(p.x, p.z); }

  /* ---------------- açılış, kapanış ---------------- */
  function enter() {
    const c = Gfx.camera; cv = $('mapCv'); g = cv.getContext('2d'); open = true; pick = null; hov = null; $('map').hidden = false; size(); { const r = document.querySelector('#map .map-top').getBoundingClientRect(); head = [r.left, r.top, r.right, r.bottom + 3]; } from.p.copy(c.position); from.q.copy(c.quaternion); from.f = c.fov; rise = 0; dive = 0; road = null; Gfx.fx.blur = 0; Gfx.fx.dof = 0;
    if (first) { first = false; V.d = innerWidth < 1000 ? 2600 : 2100; } Hud3D.reset(); V.x = Player.x; V.z = Player.z; V.yaw = Math.atan2(-Player.fx, -Player.fz); V.tilt = 0; hold(); Object.assign(C, { x: V.x, z: V.z, d: V.d, yaw: V.yaw, tilt: 0, y: 0 }); sx0 = 1e9; for (const k in KEY) KEY[k] = false;
    if (Gfx.inner) Gfx.inner.on = false; Weather.hide(true); Events.beams(false); Gfx.setRefl(false); info(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); Sfx.warp();
  }
  /* Haritadan çıkarken kamera göktan makineye dalar; bu sırada oyun ağır çekimde akar */
  function leave() { const c = Gfx.camera; open = false; $('map').hidden = true; pts.clear(); drag = null; from.p.copy(c.position); from.q.copy(c.quaternion); from.f = c.fov; dive = 1; Weather.hide(false); Events.beams(true); g.clearRect(0, 0, cv.width, cv.height); }
  function fall(dt) {
    if (dive <= 0) return; const c = Gfx.camera; dive = Math.max(0, dive - dt / 0.75); const u = 1 - dive, e = u * u * u * (u * (u * 6 - 15) + 10); clear(lerp(0.3, 1, e)); if (dive <= 0) { clear(1); if (c.near !== 0.6) { c.near = 0.6; c.updateProjectionMatrix(); } return; }
    to.p.copy(c.position); to.q.copy(c.quaternion); const f = c.fov; _p.copy(from.p).lerp(to.p, e); const q = from.q.clone().slerp(to.q, e); c.position.copy(_p); c.quaternion.copy(q); c.fov = lerp(from.f, f, e); c.near = Math.max(0.6, from.p.distanceTo(to.p) * (1 - e) * 0.02); c.updateProjectionMatrix(); c.fov = f; c.updateMatrixWorld();
  }
  let dtL = 0;
  function tick(dt) {
    dtL = dt; t += dt; size(); const k = (a, b) => (KEY[a] || KEY[b] ? 1 : 0), p = Pads.S.on && Pads.S.kind !== 'wheel' ? Pads.S : null, mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft') + (p ? p.lx : 0), my = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp') + (p ? p.ly : 0), z = k('Equal', 'NumpadAdd') - k('Minus', 'NumpadSubtract'), r = k('KeyQ', 'Comma') - k('KeyE', 'Period');
    if (mx || my) pan(-mx * H * 0.9 * dt, -my * H * 0.7 * dt); V.yaw += (r - (p ? p.rx : 0)) * dt * 1.5; if (p) V.d *= 1 + p.ry * dt; if (z) zoom(1 + z * dt * 1.6, W / 2, H / 2); hold(); follow(dt, 9);
    aim(C, to.p, to.q); const near = clamp(C.d * 0.035, 1, 60); if (rise < 1) { rise = Math.min(1, rise + dt / 0.95); const e = rise * rise * rise * (rise * (rise * 6 - 15) + 10); _p.copy(from.p).lerp(to.p, e); put(_p, from.q.clone().slerp(to.q, e), lerp(from.f, FOV, e), lerp(0.6, near, e * e)); } else put(to.p, to.q, FOV, near);
    if (Gfx.inner) Gfx.inner.on = false;
  }
  /* Güneş gölgesi maketin tamamına yayılır; bakış değişmedikçe yeniden çizilmez */
  function sun() { sunT--; const half = clamp(C.d * 0.62, 150, 1500); if (sunT > 0 && Math.hypot(C.x - sx0, C.z - sz0) < C.d * 0.02 && Math.abs(half - sd0) < sd0 * 0.04) return; sunT = 40; sx0 = C.x; sz0 = C.z; sd0 = half; Gfx.updateSun(C.x, C.z, { half, nx: C.x, ny: 0, nz: C.z }); }
  /* Yakından bakınca maket gibi: odak ortada, kenarlar yumuşak */
  const clear = k => { Gfx.shared.uFogP.value.x = Sky.st.fogDensity * k; };
  function lens() { const f = Gfx.fx; clear(lerp(1, 0.3 - 0.12 * smoothstep(1500, 6000, C.d), rise)); f.dof = Gfx.quality === 'ultra' && rise >= 1 ? 0.30 * smoothstep(1500, 420, C.d) : 0; f.focus = Gfx.camera.position.distanceTo(_f.set(C.x, C.y, C.z)); f.blur = 0; }

  function init() {
    const c = $('mapCv'); c.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { m: 0, d: 0, a: 0, turn: e.button === 2 || e.button === 1 || e.shiftKey }; try { c.setPointerCapture(e.pointerId); } catch (err) { /* yok say */ } });
    c.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) { if (open) { hov = spotAt(e.clientX, e.clientY); c.style.cursor = hov ? 'pointer' : 'crosshair'; } return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) { if (drag.m > 5) { if (drag.turn) { V.yaw -= dx * 0.0052; V.tilt += dy * 0.0038; hold(); } else pan(dx, dy); c.style.cursor = 'grabbing'; } }
      else { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y), n = Math.atan2(b.y - a.y, b.x - a.x); if (drag.d) { zoom(d / drag.d, (a.x + b.x) / 2, (a.y + b.y) / 2); let w = n - drag.a; w -= Math.round(w / TAU) * TAU; V.yaw += w; pan(dx / 2, dy / 2); } drag.d = d; drag.a = n; drag.m = 99; }
    });
    const up = e => { if (!pts.delete(e.pointerId)) return; if (drag && drag.m <= 5 && !drag.turn && e.type === 'pointerup') choose(e.clientX, e.clientY); if (!pts.size) { drag = null; c.style.cursor = 'crosshair'; } else if (drag) drag.d = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('dblclick', () => go()); c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0018), e.clientX, e.clientY); }, { passive: false }); $('mapGo').addEventListener('click', go); $('mapClose').addEventListener('click', () => Game.map());
    window.addEventListener('keydown', e => { if (!open) return; if (e.code === 'Tab') e.preventDefault(); KEY[e.code] = true; if (e.code === 'Enter' && !e.repeat && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); go(); } }); window.addEventListener('keyup', e => { KEY[e.code] = false; }); window.addEventListener('blur', () => { for (const q in KEY) KEY[q] = false; });
  }
  function stop() { if (dive > 0) { dive = 0; const c = Gfx.camera; clear(1); c.near = 0.6; c.updateProjectionMatrix(); } }
  return { stop, init, enter, leave, tick, draw, sun, lens, fall, V, C, choose, go, at, S, get pick() { return pick; }, get diving() { return dive > 0; }, get rise() { return rise; } };
})();
