'use strict';
/* Araç içi ekranlar: küçük tuvale çizilip dokuya aktarılan göstergeler (saniyede 20 kez yenilenir) */

class Dash {
  constructor(w, h) {
    this.c = makeCanvas(w, h); this.g = Cizim.soft(this.c); this.w = w; this.h = h; this.t = -1;
    this.tex = canvasTexture(this.c, true, false, 4); this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, color: new THREE.Color(0.75, 0.75, 0.75) });
  }
  due(time, hz) { if (time - this.t < 1 / (hz || 20) && time >= this.t) return false; this.t = time; return true; }
  done() { this.tex.needsUpdate = true; const k = 0.42 + 0.5 * (1 - Sky.st.night); this.mat.color.setRGB(k, k, k); }
  clear(col) { const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.fillStyle = col || '#05070a'; g.fillRect(0, 0, this.w, this.h); }
  txt(s, x, y, size, col, al, font) { const g = this.g; g.font = (font || '700 ') + size + 'px "B612 Mono", monospace'; g.textAlign = al || 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y); }
  /* Araba: devir şeridi, hız, vites, nitro */
  car(S, kmh, nit, manual, time) {
    if (!this.due(time, 24)) return; this.clear(); const g = this.g, k = clamp(S.rpm / 7600, 0, 1), n = 40;
    for (let i = 0; i < n; i++) { const u = i / n, on = u < k; g.fillStyle = on ? (u > 0.88 ? '#ff3b2a' : u > 0.7 ? '#ffc914' : '#7fd4e8') : '#17202a'; const h = 26 + 30 * u; g.fillRect(16 + i * 12, 66 - h, 9, h); }
    this.txt(String(Math.round(kmh)), 250, 118, 82, '#f4f1e8', 'right'); this.txt('km/sa', 262, 142, 20, '#7fd4e8', 'left'); g.fillStyle = '#ffc914'; g.fillRect(376, 78, 74, 92); this.txt(S.gear < 0 ? 'R' : S.gear === 0 ? 'N' : String(S.gear), 413, 126, 68, '#0c0d0f'); this.txt(S.pk > 0.15 ? 'P' : manual ? 'M' : 'D', 480, 126, 34, '#7fd4e8'); if (S.absK > 0.12) this.txt('ABS', 480, 92, 22, '#ffc914'); else if (S.brk > 0.08) this.txt('FREN', 480, 92, 18, '#ff5a48');
    g.fillStyle = '#17202a'; g.fillRect(16, 176, 480, 8); g.fillStyle = '#4aa8ff'; g.fillRect(16, 176, 480 * clamp(nit, 0, 1), 8); this.done(); if (this.mid) this.mid.map(time);
  }
  /* Jet: çevre radarı */
  radar(P) {
    this.clear('#04120c'); const g = this.g, h = Math.atan2(P.fx, -P.fz), cs = Math.cos(h), sn = Math.sin(h), R = 900; g.strokeStyle = '#1f6b48'; g.lineWidth = 2; for (const r of [38, 76, 114]) { g.beginPath(); g.arc(128, 140, r, 0, TAU); g.stroke(); } g.beginPath(); g.moveTo(128, 20); g.lineTo(128, 256); g.moveTo(8, 140); g.lineTo(248, 140); g.stroke();
    for (const e of World.ents) { if (!e.alive) continue; const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz); if (d > R) continue; const x = 128 + (dx * cs + dz * sn) / R * 114, y = 140 + (-dx * sn + dz * cs) / R * 114; g.fillStyle = e.K.air ? '#ff5a48' : '#ffb04a'; g.fillRect(x - 4, y - 4, 8, 8); }
    this.txt('RADAR', 40, 16, 18, '#58d69a'); this.txt(String(Math.round(P.heading)).padStart(3, '0'), 214, 16, 20, '#58d69a'); g.fillStyle = '#d8ffe8'; g.beginPath(); g.moveTo(128, 130); g.lineTo(135, 148); g.lineTo(121, 148); g.fill(); this.done();
  }
  /* Suni ufuk */
  adi(P) {
    this.clear('#101418'); const g = this.g; g.save(); g.beginPath(); g.arc(128, 128, 118, 0, TAU); g.clip(); g.translate(128, 128); g.rotate(-P.rollDeg * DEG); g.translate(0, P.pitchDeg * 3.2); g.fillStyle = '#2f7fc4'; g.fillRect(-300, -500, 600, 500); g.fillStyle = '#7a5230'; g.fillRect(-300, 0, 600, 500); g.fillStyle = '#fff'; g.fillRect(-300, -1.5, 600, 3); for (let a = -80; a <= 80; a += 10) if (a) g.fillRect(-(a % 20 ? 16 : 32), -a * 3.2 - 1, a % 20 ? 32 : 64, 2); g.restore();
    g.fillStyle = '#ffc914'; g.fillRect(58, 126, 42, 5); g.fillRect(156, 126, 42, 5); g.fillRect(125, 125, 7, 7); g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(4, 108, 62, 40); g.fillRect(190, 108, 62, 40); this.txt(String(Math.round(P.speed * 3.6)), 35, 129, 24, '#fff'); this.txt(String(Math.round(P.agl)), 221, 129, 24, '#fff'); this.done();
  }
  /* Jet sistemleri */
  jet(P) {
    this.clear('#06101a'); const g = this.g, bar = (y, n, k, c) => { this.txt(n, 12, y, 19, '#7fd4e8', 'left'); g.fillStyle = '#173044'; g.fillRect(92, y - 9, 150, 18); g.fillStyle = c; g.fillRect(92, y - 9, 150 * clamp(k, 0, 1), 18); };
    this.txt('SİSTEM', 128, 18, 20, '#f4f1e8'); bar(52, 'GÖVDE', P.hp / P.maxHp, P.hp < P.maxHp * 0.3 ? '#ff5a48' : '#58d69a'); bar(82, 'YAKIT', P.fuel / P.tank, '#ffc914'); const row = (y, n, a, b) => { this.txt(n, 12, y, 20, '#7fd4e8', 'left'); this.txt(b ? a + '/' + b : '—', 240, y, 22, b && !a ? '#ff5a48' : '#f4f1e8', 'right'); }; row(124, 'ROKET', P.rk, P.rkMax); row(154, 'FÜZE', P.ms, P.msMax); row(184, 'BOMBA', P.bm, P.bmMax);
    this.txt(P.locked ? 'KİLİT' : P.lockTarget ? 'ARANIYOR' : P.gearDown ? 'TAKIM AÇIK' : 'SİLAH HAZIR', 128, 228, 24, P.locked ? '#ff5a48' : '#ffc914'); this.done();
  }
  /* Küçük harita: yollar, nehir, hedefler; aracın yönü yukarı */
  map(time, col) {
    if (!this.due(time, 12)) return; this.clear('#0a2b45'); const g = this.g, W = this.w, P = Player, s = W / 620, h = Math.atan2(P.fx, -P.fz), cs = Math.cos(-h), sn = Math.sin(-h); g.setTransform(cs * s, sn * s, -sn * s, cs * s, W / 2, W * 0.62); g.translate(-P.x, -P.z);
    const H = CITY_HALF + 16; if (P.x > 1100 && typeof Terrain !== 'undefined') Terrain.map(g, '#8fa3b2', '#1c3330'); g.fillStyle = '#12222e'; g.fillRect(-H, -H, 2 * H, 2 * H); g.fillStyle = '#0a2b45'; g.fillRect(City.riverX0, -H, City.riverX1 - City.riverX0, 2 * H); g.fillStyle = '#12222e'; for (const p of City.piers) g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0);
    g.fillStyle = '#26384a'; for (const b of City.buildings) if (b.alive && Math.abs(b.cx - P.x) < 420 && Math.abs(b.cz - P.z) < 420) g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0); g.fillStyle = '#5f7484'; const i0 = Math.max(0, Math.floor((P.x - 460 + CITY_HALF) / 120)), i1 = Math.min(CITY_N, Math.ceil((P.x + 460 + CITY_HALF) / 120)), j0 = Math.max(0, Math.floor((P.z - 460 + CITY_HALF) / 120)), j1 = Math.min(CITY_N, Math.ceil((P.z + 460 + CITY_HALF) / 120));
    for (let i = i0; i <= i1; i++) g.fillRect(-CITY_HALF + i * 120 - 9, -CITY_HALF, 18, 2 * CITY_HALF); for (let j = j0; j <= j1; j++) g.fillRect(-CITY_HALF, -CITY_HALF + j * 120 - 9, 2 * CITY_HALF, 18);
    g.fillStyle = '#ff5a48'; for (const e of World.ents) if (e.alive) { const r = e.K.air ? 9 : 7; g.fillRect(e.x - r, e.z - r, 2 * r, 2 * r); } const m = World.S && World.S.mission; if (m && m.marks) { g.fillStyle = '#ffc914'; for (const t of m.marks) if (t.alive) g.fillRect(t.x - 12, t.z - 12, 24, 24); }
    g.setTransform(1, 0, 0, 1, W / 2, W * 0.62); g.fillStyle = col || '#ffc914'; g.beginPath(); g.moveTo(0, -13); g.lineTo(9, 10); g.lineTo(0, 5); g.lineTo(-9, 10); g.fill(); g.setTransform(1, 0, 0, 1, 0, 0); this.done();
  }
}
