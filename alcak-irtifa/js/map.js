'use strict';
/* Harita (Tab): şehir, ada, deniz ve üs tek çizimde. Etkinlikler, hedefler ve oyuncu canlı görünür; tıklanan yere gidilir */

const MapView = (() => {
  const X0 = -1720, X1 = 4860, Z0 = -1760, Z1 = 2860, K = 0.46, V = { x: 1200, z: 400, s: 0.2, tx: 0, tz: 0, ts: 0 };      // K: çizimde metre başına piksel
  let base = null, isle = null, key = '', cv = null, g = null, drag = null, pick = null, hov = null, t = 0, open = false, W = 0, H = 0, D = 1; const pts = new Map();
  const PLACE = [['ŞEHİR MERKEZİ', 240, -560, 0.12], ['LİMAN', -900, 1270, 0.12], ['KARTAL ADASI', 3300, -80, 0.1], ['ASMA KÖPRÜ', 1815, -75, 0.2], ['ÜS', 700, 2230, 0.12]];

  /* Ada kabartması: yükseklikten renk ve ışık; oyun boyunca bir kez üretilir */
  function relief() {
    if (isle) return isle; const st = 6, x0 = Terrain.X0, z0 = Terrain.Z0, w = Math.floor((Terrain.X1 - x0) / st), h = Math.floor((Terrain.Z1 - z0) / st), c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'), im = q.createImageData(w, h), a = new Float32Array((w + 1) * (h + 1));
    for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) a[j * (w + 1) + i] = Terrain.ground(x0 + i * st, z0 + j * st);
    /* sarp zirvede tek tek noktalar beneklenmesin: yükseklikler iki kez yumuşatılır */
    for (let n = 0; n < 2; n++) { const s = a.slice(); for (let j = 1; j < h; j++) for (let i = 1; i < w; i++) { const o = j * (w + 1) + i; if (s[o] > 60) a[o] = (s[o] * 4 + (s[o - 1] + s[o + 1] + s[o - w - 1] + s[o + w + 1]) * 2 + s[o - w - 2] + s[o - w] + s[o + w] + s[o + w + 2]) / 16; } }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = j * (w + 1) + i, y = a[o], sx = (a[o + 1] - y) / st, sz = (a[o + w + 1] - y) / st, sl = Math.hypot(sx, sz), k = (j * w + i) * 4; if (y < WATER_Y + 0.4) { im.data[k + 3] = 0; continue; }
      const li = 0.46 + 0.8 * Math.max(0, (sx * 0.5 + sz * 0.5 + 0.7) / Math.sqrt(1 + sl * sl)), sand = smoothstep(2.4, -1, y), rock = smoothstep(0.5, 0.85, sl + y / 900), snow = smoothstep(300, 380, y) * (1 - 0.75 * smoothstep(0.8, 1.6, sl)); let r = 74, gg = 92, b = 56; r = lerp(r, 118, rock); gg = lerp(gg, 114, rock); b = lerp(b, 106, rock); r = lerp(r, 178, sand); gg = lerp(gg, 162, sand); b = lerp(b, 122, sand); r = lerp(r, 204, snow); gg = lerp(gg, 210, snow); b = lerp(b, 217, snow);
      const line = Math.floor(y / 40) !== Math.floor(a[o + 1] / 40) || Math.floor(y / 40) !== Math.floor(a[o + w + 1] / 40) ? lerp(0.84, 1, smoothstep(0.6, 1.1, sl)) : 1; im.data[k] = r * li * line; im.data[k + 1] = gg * li * line; im.data[k + 2] = b * li * line; im.data[k + 3] = 255;
    }
    q.putImageData(im, 0, 0); return (isle = c);
  }
  const px = x => (x - X0) * K, pz = z => (z - Z0) * K;
  function road(q, m, w, col, closed) { q.strokeStyle = col; q.lineWidth = w; q.lineJoin = q.lineCap = 'round'; q.beginPath(); for (let i = 0; i < m.n; i += 2) { const x = px(m.x[i]), z = pz(m.z[i]); if (i) q.lineTo(x, z); else q.moveTo(x, z); } if (closed) q.closePath(); q.stroke(); }
  /* Sabit çizim: sektör değişince yenilenir */
  function paint() {
    const id = City.sectorIdx + '|' + City.riverI; if (base && key === id) return; key = id; if (!base) { base = document.createElement('canvas'); base.width = Math.ceil((X1 - X0) * K); base.height = Math.ceil((Z1 - Z0) * K); }
    const q = base.getContext('2d'), R = (x0, z0, x1, z1, c) => { q.fillStyle = c; q.fillRect(px(x0), pz(z0), (x1 - x0) * K, (z1 - z0) * K); }, E = City.E, P = CITY_PITCH, HF = CITY_HALF; q.fillStyle = '#12303c'; q.fillRect(0, 0, base.width, base.height);
    q.strokeStyle = 'rgba(255,255,255,0.045)'; q.lineWidth = 1; q.beginPath(); for (let x = -1500; x < X1; x += 500) { q.moveTo(px(x), 0); q.lineTo(px(x), base.height); } for (let z = -1500; z < Z1; z += 500) { q.moveTo(0, pz(z)); q.lineTo(base.width, pz(z)); } q.stroke();
    q.save(); q.shadowColor = 'rgba(0,0,0,.6)'; q.shadowBlur = 14; R(-E, -E, E, E, '#6a7076'); q.restore(); for (const p of City.piers) R(p.x0, p.z0, p.x1, p.z1, '#565c62');
    const rI = City.riverI; for (let j = 0; j < CITY_N; j++) for (let i = 0; i < CITY_N; i++) { if (i === rI) continue; const x = -HF + i * P, z = -HF + j * P; R(x + City.RH, z + City.RH, x + P - City.RH, z + P - City.RH, '#34393e'); }
    for (const p of City.parks) R(p.x - 46, p.z - 46, p.x + 46, p.z + 46, '#3f5c34'); R(City.riverX0, -E, City.riverX1, E, '#12303c'); for (let j = 0; j <= CITY_N; j++) { const z = -HF + j * P; if (City.isLand((City.riverX0 + City.riverX1) / 2, z)) R(City.riverX0 - 2, z - 10, City.riverX1 + 2, z + 10, '#6a7076'); }
    const c = City.cols, n = c.x0.length || 0; for (let i = 0; i < n; i++) { if (c.dead[i] || c.y1[i] < 3) continue; const h = clamp(c.y1[i] / 190, 0, 1), v = Math.round(82 + 150 * Math.pow(h, 0.6)); q.fillStyle = 'rgb(' + v + ',' + (v + 2) + ',' + (v + 5) + ')'; q.fillRect(px(c.x0[i]), pz(c.z0[i]), Math.max(1, (c.x1[i] - c.x0[i]) * K), Math.max(1, (c.z1[i] - c.z0[i]) * K)); }
    /* üs ve güney yolu */
    R(600 - 9, E - 2, 600 + 9, BASE.iz0 + 4, '#6a7076'); q.fillStyle = '#4b5a3e'; q.fillRect(px(BASE.ix0 - 60), pz(BASE.iz0), (BASE.ix1 - BASE.ix0 + 120) * K, (BASE.iz1 - BASE.iz0) * K); R(BASE.x + 60, BASE.z0 + 120, BASE.ix1, BASE.z1 - 260, '#6a7076'); R(BASE.x - BASE.hw, BASE.z0, BASE.x + BASE.hw, BASE.z1, '#1c1f22'); q.strokeStyle = '#f4f1e8'; q.lineWidth = 1.4; q.setLineDash([7, 6]); q.beginPath(); q.moveTo(px(BASE.x), pz(BASE.z0 + 30)); q.lineTo(px(BASE.x), pz(BASE.z1 - 30)); q.stroke(); q.setLineDash([]);
    /* ada */
    q.imageSmoothingEnabled = true; q.drawImage(relief(), px(Terrain.X0), pz(Terrain.Z0), (Terrain.X1 - Terrain.X0) * K, (Terrain.Z1 - Terrain.Z0) * K); const L = Terrain.link, M = Terrain.main; road(q, L, 8, '#101214'); road(q, L, 5, '#d8d5cb'); road(q, M, 9, '#101214', true); road(q, M, 5.6, '#ffc914', true); R(1450, -7, 2180, 7, '#d8d5cb');
  }

  const sx = x => (x - V.x) * V.s * D + W / 2, sz = z => (z - V.z) * V.s * D + H / 2, wx = p => (p * D - W / 2) / (V.s * D) + V.x, wz = p => (p * D - H / 2) / (V.s * D) + V.z;
  const minS = () => Math.min(innerWidth / (X1 - X0), innerHeight / (Z1 - Z0)) * 0.96;
  function text(s, x, y, size, col, al, face) { g.font = '700 ' + Math.round(size * D) + 'px ' + (face || '"Barlow Semi Condensed", "Segoe UI", sans-serif'); g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.lineWidth = 3.4 * D; g.lineJoin = 'round'; g.strokeStyle = 'rgba(10,12,14,.82)'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); }

  function draw() {
    const P = Player; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#12303c'; g.fillRect(0, 0, W, H); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const k = V.s * D / K; g.drawImage(base, sx(X0), sz(Z0), base.width * k, base.height * k);
    for (const p of PLACE) if (V.s >= p[3] * 0.8) text(p[0], sx(p[1]), sz(p[2]), 15, 'rgba(244,241,232,.92)', 'center', '"Big Shoulders Stencil", sans-serif');
    /* düşmanlar ve kare görevleri */
    if (!Events.on) for (const e of World.ents) { if (!e.alive || !e.K) continue; const big = e.kind === 'colossus' || e.kind === 'hq'; g.fillStyle = big ? '#ff5a3c' : 'rgba(255,90,60,.85)'; g.beginPath(); g.arc(sx(e.x), sz(e.z), (big ? 6 : 2.6) * D, 0, TAU); g.fill(); if (big) { g.strokeStyle = '#fff'; g.lineWidth = 1.5 * D; g.stroke(); } }
    const S = World.S; if (S && S.mission && S.mission.marks && !Events.on) for (const m of S.mission.marks) { g.strokeStyle = '#ff5a3c'; g.lineWidth = 2 * D; g.beginPath(); g.arc(sx(m.x), sz(m.z), (9 + 2 * Math.sin(t * 5)) * D, 0, TAU); g.stroke(); }
    /* etkinlikler */
    if (!Events.on) for (const s of Events.spotList()) {
      const x = sx(s.x), y = sz(s.z), on = hov === s, r = (on ? 15 : 12) * D; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillStyle = '#ffc914'; g.strokeStyle = '#111'; g.lineWidth = 2 * D; g.fillRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); g.strokeRect(-r * 0.72, -r * 0.72, r * 1.44, r * 1.44); g.restore(); g.font = '900 ' + Math.round(14 * D) + 'px "Big Shoulders Stencil", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#111'; g.fillText(s.ids.length > 1 ? String(s.ids.length) : '!', x, y + D);
      if (on || V.s > 0.24) s.ids.forEach((id, i) => text(Events.find(id).name, x + 20 * D, y + (i - (s.ids.length - 1) / 2) * 17 * D, 13.5, on ? '#ffc914' : '#f4f1e8', 'left'));
    }
    /* yarıştaki rakipler */
    if (Race.R.on) for (const c of Race.R.cars) { const a = Race.at(Race.R.path, c.total, c.d || 0, {}); g.fillStyle = c.hex; g.beginPath(); g.arc(sx(a.x), sz(a.z), 4 * D, 0, TAU); g.fill(); }
    if (pick) { const x = sx(pick.x), y = sz(pick.z); g.strokeStyle = '#7fd4e8'; g.lineWidth = 2.5 * D; g.beginPath(); g.arc(x, y, (10 + 3 * Math.sin(t * 6)) * D, 0, TAU); g.moveTo(x - 18 * D, y); g.lineTo(x + 18 * D, y); g.moveTo(x, y - 18 * D); g.lineTo(x, y + 18 * D); g.stroke(); }
    /* oyuncu */
    { const x = sx(P.x), y = sz(P.z), a = Math.atan2(P.fx, -P.fz), r = 13 * D; g.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - (t * 0.8 % 1))).toFixed(2) + ')'; g.lineWidth = 2 * D; g.beginPath(); g.arc(x, y, r * (1 + (t * 0.8 % 1) * 1.6), 0, TAU); g.stroke(); g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 2 * D; g.fill(); g.stroke(); g.restore(); }
  }

  function size() { D = Math.min(2, window.devicePixelRatio || 1); W = Math.round(innerWidth * D); H = Math.round(innerHeight * D); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; } }
  function hold() { const a = X0, b = X1, c = Z0, d = Z1, hw = innerWidth / V.s / 2, hh = innerHeight / V.s / 2; V.x = b - a < hw * 2 ? (a + b) / 2 : clamp(V.x, a + hw, b - hw); V.z = d - c < hh * 2 ? (c + d) / 2 : clamp(V.z, c + hh, d - hh); }
  function zoom(k, px0, py0) { const x = wx(px0), z = wz(py0), s = clamp(V.s * k, minS(), 1.5); V.s = s; V.x = x - (px0 - innerWidth / 2) / s; V.z = z - (py0 - innerHeight / 2) / s; hold(); }
  const spotAt = (x, y) => { if (Events.on) return null; let b = null, bd = 24; for (const s of Events.spotList()) { const d = Math.hypot(sx(s.x) / D - x, sz(s.z) / D - y); if (d < bd) { bd = d; b = s; } } return b; };

  function info() {
    const b = $('mapGo'), i = $('mapInfo'); if (pick && pick.spot) { i.innerHTML = pick.spot.ids.map(id => { const d = Events.find(id), w = (Save.data.ev || {})[id]; return '<b>' + d.name + '</b> ' + d.goal + (w && w.m ? ' · ' + Events.MN[w.m] : ''); }).join('<br>'); b.textContent = pick.spot.ids.length > 1 ? 'Etkinliği seç' : 'Başlat'; b.hidden = false; }
    else if (pick) { const land = City.isLand(pick.x, pick.z); i.textContent = (pick.x > BASE.ix0 - 60 && pick.x < BASE.ix1 + 60 && pick.z > BASE.iz0 ? 'Üs' : pick.x > 1980 ? (land ? 'Kartal Adası' : 'Ada açıkları') : land ? 'Şehir' : 'Deniz') + ' · ' + (Math.hypot(pick.x - Player.x, pick.z - Player.z) / 1000).toFixed(1).replace('.', ',') + ' km'; b.textContent = 'Buraya git'; b.hidden = false; }
    else { i.textContent = Events.on ? 'Etkinlik sürerken yer değiştirilemez' : 'Sarı işarete tıkla: etkinlik. Boş bir yere tıkla: oraya git'; b.hidden = true; }
  }
  function choose(x, y) { if (Events.on) return; const s = spotAt(x, y); pick = s ? { x: s.x, z: s.z, spot: s } : { x: clamp(wx(x), X0 + 120, X1 - 120), z: clamp(wz(y), Z0 + 120, Z1 - 60) }; Sfx.ui(); info(); }
  function go() { if (!pick || Events.on) return; const p = pick; Game.map(); if (p.spot) { if (p.spot.ids.length > 1) Game.pickEvent(p.spot.ids); else Game.event(p.spot.ids[0]); } else Forms.warp(p.x, p.z); }

  function enter() {
    cv = $('mapCv'); g = cv.getContext('2d'); open = true; pick = null; hov = null; $('map').hidden = false; size(); paint(); const m = minS(); if (!V.ts) { V.s = Math.max(m, innerWidth < 1000 ? 0.16 : 0.26); V.ts = 1; } V.s = Math.max(V.s, m); V.x = Player.x; V.z = Player.z; hold(); info(); if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  function leave() { open = false; $('map').hidden = true; pts.clear(); drag = null; }
  function tick(dt) { t += dt; size(); const k = (a, b) => (KEY[a] || KEY[b] ? 1 : 0), mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), mz = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp'), z = k('Equal', 'NumpadAdd') - k('Minus', 'NumpadSubtract'), p = Pads.S.on && Pads.S.kind !== 'wheel' ? Pads.S : null; V.x += (mx + (p ? p.lx : 0)) * 620 / (V.s * 1000 / 900) * dt; V.z += (mz + (p ? p.ly : 0)) * 620 / (V.s * 1000 / 900) * dt; if (z) zoom(1 + z * dt * 1.6, innerWidth / 2, innerHeight / 2); hold(); draw(); }
  const KEY = Object.create(null);

  function init() {
    const c = $('mapCv'); c.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = { m: 0, d: 0 }; try { c.setPointerCapture(e.pointerId); } catch (err) { /* yok say */ } });
    c.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) { if (open) { hov = spotAt(e.clientX, e.clientY); c.style.cursor = hov ? 'pointer' : 'crosshair'; } return; } const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; drag.m += Math.abs(dx) + Math.abs(dy);
      if (pts.size === 1) { if (drag.m > 5) { V.x -= dx / V.s; V.z -= dy / V.s; hold(); } } else { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (drag.d) zoom(d / drag.d, (a.x + b.x) / 2, (a.y + b.y) / 2); drag.d = d; drag.m = 99; }
    });
    const up = e => { if (!pts.delete(e.pointerId)) return; if (drag && drag.m <= 5 && e.type === 'pointerup') choose(e.clientX, e.clientY); if (!pts.size) drag = null; else drag.d = 0; }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up); c.addEventListener('dblclick', () => go());
    c.addEventListener('wheel', e => { zoom(e.deltaY < 0 ? 1.18 : 1 / 1.18, e.clientX, e.clientY); }, { passive: true }); $('mapGo').addEventListener('click', go); $('mapClose').addEventListener('click', () => Game.map());
    window.addEventListener('keydown', e => { if (!open) return; if (e.code === 'Tab') e.preventDefault(); KEY[e.code] = true; if (e.code === 'Enter' && !e.repeat && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); go(); } }); window.addEventListener('keyup', e => { KEY[e.code] = false; }); window.addEventListener('blur', () => { for (const q in KEY) KEY[q] = false; });
  }
  return { init, enter, leave, tick, V, choose, go, get pick() { return pick; }, get base() { return base; } };
})();
