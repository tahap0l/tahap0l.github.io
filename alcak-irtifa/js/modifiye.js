'use strict';
/* Modifiye ekranı: arabanın gövdesi, boyası, kaplaması, jantı, kanadı, ışıkları ve camı; öteki makinelerin desenleri.
   Hangardan ve oyunun içinden (U) açılır. Makine canlı durur, her seçim anında üstünde görünür; sürükleyince döner */

const Tune = (() => {
  const S = { on: false, i: 1, tab: 'm', jobs: [], cam: 0, near: 0.6, fov: 60, t: 0, demo: 0, dirty: false, was: '' };
  const TABS = [['m', 'Model'], ['p', 'Boya'], ['w', 'Kaplama'], ['r', 'Jant'], ['s', 'Kanat'], ['n', 'Işık'], ['g', 'Cam'], ['z', 'Hazır']];
  /* Hazır tasarımlar: gövde, boya, vurgu, kaplama, yüzey, kanat, jant, jant rengi, neon, cam, alev, yükseklik */
  const SET = [
    ['Gece kuşu', [0, 4, 8, 8, 2, 2, 3, 3, 3, 2, 2, 0]], ['Alev topu', [1, 4, 3, 2, 0, 3, 1, 0, 6, 2, 4, 0]], ['Ralli 34', [2, 3, 2, 11, 0, 1, 5, 3, 0, 1, 0, 2]], ['Çöl gezgini', [3, 14, 11, 3, 1, 1, 5, 1, 0, 1, 0, 2]],
    ['Kaplan', [0, 0, 1, 7, 0, 1, 1, 2, 6, 2, 5, 1]], ['Çini', [0, 3, 6, 9, 4, 3, 4, 2, 1, 1, 0, 1]], ['Kilim', [1, 1, 11, 10, 0, 0, 0, 2, 0, 1, 5, 1]], ['Yıldırım', [2, 13, 7, 6, 2, 4, 3, 7, 2, 3, 0, 0]],
    ['Gün batımı', [1, 9, 9, 13, 0, 0, 3, 3, 4, 5, 3, 0]], ['Petek', [3, 4, 6, 5, 0, 0, 2, 1, 1, 2, 1, 2]], ['Krom', [0, 3, 10, 0, 3, 2, 1, 1, 9, 3, 5, 0]], ['Deniz', [2, 11, 7, 15, 0, 3, 4, 6, 1, 3, 1, 1]]
  ];
  /* Kameranın durduğu yer: arkadan ölçülen açı, yükseklik açısı, yakınlık, boyunca kayma (m) */
  const VIEW = { m: [2.45, 0.2, 1, 0], p: [2.4, 0.3, 0.92, 0], w: [1.9, 0.2, 0.92, 0], r: [1.95, 0.05, 0.62, 1.0], s: [0.62, 0.26, 0.78, -0.9], n: [0.66, 0.13, 0.95, 0], g: [2.62, 0.4, 0.74, 0.2], z: [2.45, 0.2, 1, 0] };
  /* Makinelerin en geniş boyu; en az yüksekliği (gerçeği açılışta ölçülür), gövde ortasının konumdan yüksekliği */
  const SIZE = [[16, 5, 0.6], [4.9, 1.6, 0.12], [9.5, 3, 1.2], [8.5, 4, 1.5], [17, 6, 1.2], [19, 6, 0.6], [8, 12, 3], [22, 8, 0], [13, 4, 0], [14, 4.4, 0.2], [10, 14.5, 1.6], [1.9, 2.1, 0], [2.1, 2.3, 0]];
  const T = { base: 0, off: 0, el: 0.2, k: 1, at: 0, go: true, to: VIEW.m, w: 5, h: 2, dy: 0, cx: 0, cy: 0, fw: 1, fh: 1 };

  const cur = () => (Game.state === 'menu' ? Garage.cur() : Player.form), able = () => !(Polis.badge() && cur() === 1);

  /* ---------------- küçük çizimler ---------------- */
  function rim(g, x, y, r, st, col) {
    const c = Look.hex(col), P = (a, q) => [Math.cos(a) * r * q, Math.sin(a) * r * q], bar = (a0, r0, w0, a1, r1, w1) => { g.beginPath(); [[a0 + w0, r0], [a1 + w1, r1], [a1 - w1, r1], [a0 - w0, r0]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...P(...p))); g.closePath(); g.fill(); }, disc = (q, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r * q, 0, TAU); g.fill(); };
    g.save(); g.translate(x, y); disc(1, '#17191c'); disc(0.8, '#08090a'); g.strokeStyle = c; g.lineWidth = r * 0.08; g.beginPath(); g.arc(0, 0, r * 0.76, 0, TAU); g.stroke(); g.fillStyle = c;
    if (st === 0) for (let i = 0; i < 5; i++) for (const q of [-1, 1]) bar(i / 5 * TAU - 1.57 + q * 0.2, 0.14, 0.3, i / 5 * TAU - 1.57 + q * 0.2, 0.74, 0.08); else if (st === 1) for (let i = 0; i < 10; i++) bar(i / 10 * TAU, 0.12, 0.2, i / 10 * TAU, 0.74, 0.07);
    else if (st === 2) { disc(0.74, c); g.fillStyle = '#0c0d0f'; for (let i = 0; i < 12; i++) bar(i / 12 * TAU, 0.48, 0.07, i / 12 * TAU + 0.09, 0.67, 0.07); } else if (st === 3) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; bar(a, 0.12, 0.26, a + 0.3, 0.42, 0.14); bar(a + 0.3, 0.42, 0.14, a + 0.76, 0.74, 0.12); }
    else if (st === 4) for (let i = 0; i < 10; i++) for (const q of [-1, 1]) bar(i / 10 * TAU, 0.16, 0.12, i / 10 * TAU + q * 0.31, 0.74, 0.04); else { disc(0.62, c); g.fillStyle = '#0c0d0f'; for (let i = 0; i < 8; i++) { const p = P(i / 8 * TAU, 0.47); g.beginPath(); g.arc(p[0], p[1], r * 0.075, 0, TAU); g.fill(); } }
    disc(0.13, '#c79a3a'); g.restore();
  }
  /* Arabanın yandan görünüşü: seçilen gövde, boya, kaplama, jant, kanat ve neonla */
  function car(c, v) {
    const w = c.width, h = c.height, g = c.getContext('2d'), name = Look.BODY[v[0]][0], H = Govde.hull(name), q = H.S, B = H.B, k = w / 5.3, gy = h - Math.max(4, h * 0.09), X = z => w / 2 + z * k, up = (Look.RIDE[v[11]][1] + 0.0), Y = y => gy - y * k, B2 = y => Y(y + up), cr = Veh.curve(q.crown), ch = Veh.curve(q.can.h), top = z => H.belt(z) + cr(z), roof = z => H.belt(z) + 0.02 + ch(z);
    g.clearRect(0, 0, w, h); const n = Look.NEON[v[8]]; if (n[1]) { const l = g.createLinearGradient(0, 0, w, 0); if (n[1] < 0) ['#ff2a2a', '#ffd21a', '#2dff3a', '#1f9cff', '#c02aff'].forEach((s, i) => l.addColorStop(i / 4, s)); else { l.addColorStop(0, Look.hex(n[1])); l.addColorStop(1, Look.hex(n[1])); } g.save(); g.fillStyle = l; g.filter = 'blur(' + Math.round(h * 0.06) + 'px)'; g.fillRect(X(-2), gy - h * 0.07, 4 * k, h * 0.1); g.restore(); } else { g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(w / 2, gy, 2.35 * k, h * 0.035, 0, 0, TAU); g.fill(); }
    const P = new Path2D(), lo = q.low, z0 = q.z0, z1 = q.z1; P.moveTo(X(z0 + 0.02), B2(lo)); P.lineTo(X(z0 - q.bulge * 0.8), B2(lo + 0.12)); P.lineTo(X(z0 - q.bulge * 0.8), B2(lerp(lo, top(z0), 0.6))); P.lineTo(X(z0), B2(top(z0))); for (let z = z0 + 0.1; z <= z1; z += 0.1) P.lineTo(X(z), B2(top(z))); P.lineTo(X(z1), B2(top(z1))); P.lineTo(X(z1 + q.tailB), B2(lerp(lo, top(z1), 0.7))); P.lineTo(X(z1), B2(lo + 0.03)); P.lineTo(X(z1 - 0.05), B2(lo));
    for (const a of [q.ra, q.fa]) { const d = q.r - lo, e = Math.sqrt(Math.max(0.01, q.arch * q.arch - d * d)); P.lineTo(X(a + e), B2(lo)); for (let i = 1; i < 16; i++) { const t = i / 16, an = Math.atan2(-d, e) + t * (Math.PI - 2 * Math.atan2(-d, e)); P.lineTo(X(a + Math.cos(an) * q.arch), B2(q.r + Math.sin(an) * q.arch)); } P.lineTo(X(a - e), B2(lo)); } P.closePath();
    const R = new Path2D(), c0 = q.can.z0, c1 = q.can.z1; R.moveTo(X(c0), B2(H.belt(c0) - 0.05)); for (let z = c0; z <= c1; z += 0.06) R.lineTo(X(z), B2(roof(z))); R.lineTo(X(c1), B2(H.belt(c1) - 0.05)); R.closePath();
    const paint = Look.hex(Look.PAINT[v[1]]), skin = (path) => { g.save(); g.clip(path); g.fillStyle = paint; g.fillRect(0, 0, w, h); if (v[3]) { const s = Look.sideOf(name, v[3], v[2]); g.drawImage(s, 0, 0, s.width, s.height / 4, X(B.z0), B2(B.y1), (B.z1 - B.z0) * k, (B.y1 - B.y0) * k); } const l = g.createLinearGradient(0, B2(1.35), 0, B2(lo)); const f = v[4], m = f === 1 ? 0.35 : 1; l.addColorStop(0, 'rgba(255,255,255,' + 0.34 * m + ')'); l.addColorStop(0.42, 'rgba(255,255,255,' + 0.1 * m + ')'); l.addColorStop(0.5, 'rgba(0,0,0,.04)'); l.addColorStop(1, 'rgba(0,0,0,.5)'); g.fillStyle = l; g.fillRect(0, 0, w, h); if (f > 1) { const u = g.createLinearGradient(0, B2(0.85), 0, B2(0.62)); u.addColorStop(0, 'rgba(255,255,255,0)'); u.addColorStop(0.5, 'rgba(255,255,255,' + (f === 3 ? 0.75 : 0.4) + ')'); u.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = u; g.fillRect(0, 0, w, h); } g.restore(); };
    /* kanat */
    const s = v[5], hatch = name === 'ralli' || name === 'arazi', zb = hatch ? (name === 'ralli' ? 1.42 : 1.72) : z1 - 0.22, yb = hatch ? roof(zb) : top(zb), blade = (y, z, l) => { g.beginPath(); g.moveTo(X(z), B2(y)); g.quadraticCurveTo(X(z + l * 0.3), B2(y + 0.05), X(z + l), B2(y + 0.1)); g.quadraticCurveTo(X(z + l * 0.4), B2(y - 0.02), X(z), B2(y)); g.fill(); }, plate = (y, z) => { g.fillRect(X(z - 0.02), B2(y + 0.12), 0.44 * k, 0.2 * k); };
    g.fillStyle = '#23262b'; if (s === 1) { const y = name === 'hero' ? 1.16 : yb + (name === 'ralli' ? 0.13 : 0.04), z = name === 'hero' ? 1.98 : zb; g.fillRect(X(z + 0.06), B2(y), 0.06 * k, (y - yb + 0.06) * k); blade(y, z, 0.36); if (name === 'hero' || name === 'ralli') { g.fillStyle = paint; plate(y, z); } } else if (s === 2) { g.fillRect(X(zb), B2(yb + 0.42), 0.08 * k, 0.46 * k); blade(yb + 0.42, zb - 0.04, 0.4); g.fillStyle = paint; plate(yb + 0.42, zb - 0.04); } else if (s === 4) { g.fillRect(X(zb), B2(yb + 0.24), 0.08 * k, 0.28 * k); blade(yb + 0.24, zb, 0.32); blade(yb + 0.46, zb + 0.08, 0.28); g.fillStyle = paint; g.fillRect(X(zb), B2(yb + 0.6), 0.44 * k, 0.48 * k); }
    g.fillStyle = '#0c0d0f'; g.fillRect(X(z0 + 0.3), B2(q.r + q.arch * 0.92), (z1 - z0 - 0.6) * k, q.arch * 0.9 * k); skin(R); skin(P); if (s === 3) { g.fillStyle = paint; g.beginPath(); if (hatch) { g.moveTo(X(zb - 0.12), B2(yb + 0.06)); g.lineTo(X(zb + 0.34), B2(yb + 0.04)); g.lineTo(X(zb + 0.3), B2(yb - 0.05)); } else { g.moveTo(X(z1 - 0.42), B2(top(z1 - 0.42))); g.lineTo(X(z1 + 0.06), B2(top(z1) + 0.13)); g.lineTo(X(z1), B2(top(z1) - 0.03)); } g.fill(); }
    /* camlar */
    const gl = Look.GLASS[v[9]], W = q.win || [c0 + 0.34, c0 + 0.9, 0.55, c1 - 0.62, c1 - 0.95], y0 = z => H.belt(z) + 0.05, y1 = z => roof(z) - 0.07; g.fillStyle = v[9] > 2 ? Look.hex(gl[1]) : '#10151a'; const pane = (a, b, d, e) => { g.beginPath(); g.moveTo(X(a), B2(y0(a))); g.lineTo(X(b), B2(y1(b))); for (let z = b; z <= d; z += 0.08) g.lineTo(X(z), B2(y1(z))); g.lineTo(X(e), B2(y0(e))); g.closePath(); g.fill(); }; pane(W[0], W[1], W[2] - 0.04, W[2] - 0.04); pane(W[2] + 0.04, W[2] + 0.04, W[4], W[3]);
    g.fillStyle = '#f4f6f2'; g.fillRect(X(z0 - q.bulge * 0.6), B2(lerp(lo, top(z0), 0.86)), 0.16 * k, 0.09 * k); g.fillStyle = '#ff2418'; g.fillRect(X(z1 + q.tailB - 0.1), B2(lerp(lo, top(z1), 0.88)), 0.1 * k, 0.12 * k); for (const a of [q.fa, q.ra]) rim(g, X(a), Y(q.r), q.r * k, v[6], Look.RCOL[v[7]][1]);
  }

  /* ---------------- düğmeler ---------------- */
  const btn = (k, v, sel, cls, inner, label) => '<button type="button" class="' + cls + (sel ? ' sel' : '') + '" id="tn-' + k + '-' + v + '" data-k="' + k + '" data-v="' + v + '" aria-pressed="' + !!sel + '"' + (label ? ' aria-label="' + label + '" title="' + label + '"' : '') + '>' + inner + '</button>';
  const sec = (t, cls, html) => '<section class="tn-s"><h3 class="lbl">' + t + '</h3><div class="' + cls + '">' + html + '</div></section>';
  const dots = (t, k, L, at) => sec(t, 'tn-d', L.map((c, i) => btn(k, i, i === at, 'tn-dot', '<i style="--c:' + (Array.isArray(c) ? (c[1] < 0 ? 'conic-gradient(#f22,#fd2,#2f4,#2cf,#a3f,#f22)' : c[1] === 0 && k === 't' ? 'linear-gradient(135deg,#c8bfa8 0 34%,#7c8791 34% 66%,#3b4149 66%)' : c[1] === 0 && k !== 'c' ? 'linear-gradient(135deg,#24272c 46%,#ff5548 47% 53%,#24272c 54%)' : Look.hex(c[1])) : Look.hex(c)) + '"></i>', Array.isArray(c) ? c[0] : t + ' ' + (i + 1))).join(''));
  const pills = (t, k, L, at) => sec(t, 'tn-p', L.map((c, i) => btn(k, i, i === at, 'tn-pill', Array.isArray(c) ? c[0] : c)).join(''));
  /* Resimli kartlar sırayla çizilir ki ekran açılırken takılmasın */
  const cards = (t, k, L, at, draw, big) => { L.forEach((c, i) => S.jobs.push(() => { const e = document.querySelector('#tn-' + k + '-' + i + ' canvas'); if (e) draw(e, i); })); return sec(t, big ? 'tn-b' : 'tn-g', L.map((c, i) => btn(k, i, i === at, 'tn-card', '<canvas width="' + (big ? 300 : 168) + '" height="' + (big ? 122 : 68) + '"></canvas><b>' + (Array.isArray(c) ? c[big ? 1 : 0] : c) + '</b>' + (big ? '<small>' + c[2] + '</small>' : ''))).join('')); };
  const put = (e, src) => { const g = e.getContext('2d'); g.clearRect(0, 0, e.width, e.height); g.drawImage(src, 0, 0, e.width, e.height); };

  function body() {
    S.jobs.length = 0; const i = S.i, o = Look.mine(); if (i !== 1) { const q = o.skin[i], art = (e, k) => put(e, Look.swatch(i, k, 168, 68)); return i === 11 ? cards('Kostüm', 'q', Agoren.SUITS, q[0], art) + '<p class="tn-n">İplerin, iğnelerin ve ağın ışığı da kostümün rengini alır.</p>' : i === 12 ? cards('Kostüm', 'q', Safak.SUITS, q[0], art) + '<p class="tn-n">Kartın solu ŞAFAK, sağı ZİFİR. Işın, güneş ve kara delik de kostümün ışığını alır.</p>' : i === 10 ? cards('Işık ve zırh rengi', 'q', Look.NEO, q[0], art) : cards('Desen', 'q', Look.PAT, q[0], art) + dots('Renk', 't', Look.TONE, q[1]); }
    const v = o.car, w = (k, n) => { const c = v.slice(); c[Look.KEYS.indexOf(k)] = n; return c; }, art = (k) => (e, n) => car(e, w(k, n));
    if (S.tab === 'm') return cards('Gövde', 'm', Look.BODY, v[0], art('m'), true) + '<p class="tn-n">Gövdenin huyu yalnız serbest dolaşmada fark eder. Yarışlarda ve çevrimiçinde bütün gövdeler eşittir.</p>';
    if (S.tab === 'p') return dots('Renk', 'p', Look.PAINT, v[1]) + pills('Yüzey', 'f', Look.FIN, v[4]) + (v[4] === 4 ? dots('Sedefin ikinci rengi', 'a', Look.ACC, v[2]) : '');
    if (S.tab === 'w') return cards('Desen', 'w', Look.WRAP, v[3], art('w')) + dots('Desen rengi', 'a', Look.ACC, v[2]) + '<p class="tn-n">Kendi resmin yalnız bu cihazda durur; çevrimiçinde ötekiler onun yerine düz boya görür.</p>';
    if (S.tab === 'r') return cards('Jant', 'r', Look.RIM, v[6], (e, n) => { const g = e.getContext('2d'); g.clearRect(0, 0, e.width, e.height); rim(g, e.width / 2, e.height / 2, e.height * 0.48, n, Look.RCOL[v[7]][1]); }) + dots('Jant rengi', 'c', Look.RCOL, v[7]);
    if (S.tab === 's') return cards('Kanat', 's', Look.WING, v[5], (e, n) => { const c = makeCanvas(420, 170); car(c, w('s', n)); const g = e.getContext('2d'); g.clearRect(0, 0, 168, 68); g.drawImage(c, 190, 6, 230, 93, 0, 0, 168, 68); }) + pills('Yükseklik', 'h', Look.RIDE, v[11]);
    if (S.tab === 'n') return dots('Alt neon', 'n', Look.NEON, v[8]) + dots('Egzoz alevi', 'x', Look.FLAME.map((q, n) => (n ? q : [q[0], 0x3f8cff])), v[10]) + '<p class="tn-n">Neon gece daha parlaktır. Nitroya basınca egzozdan seçtiğin renkte alev çıkar.</p>';
    if (S.tab === 'g') return cards('Cam filmi', 'g', Look.GLASS, v[9], (e, n) => { const c = makeCanvas(420, 170); car(c, w('g', n)); const g = e.getContext('2d'); g.clearRect(0, 0, 168, 68); g.drawImage(c, 130, 14, 180, 72.9, 0, 0, 168, 68); });
    const same = SET.findIndex(q => q[1].every((n, j) => n === v[j])); return cards('Hazır tasarımlar', 'z', SET, same, (e, n) => car(e, SET[n][1]));
  }
  function render(keep) {
    const f = document.activeElement, id = f && f.id, y = $('tnBody').scrollTop; $('tnName').textContent = Forms.LIST[S.i].name; $('tnTabs').hidden = S.i !== 1; if (S.i === 1) $('tnTabs').innerHTML = TABS.map(t => '<button type="button" role="tab" id="tt-' + t[0] + '" class="tn-tab' + (t[0] === S.tab ? ' sel' : '') + '" aria-selected="' + (t[0] === S.tab) + '" data-t="' + t[0] + '">' + t[1] + '</button>').join('');
    $('tnBody').innerHTML = body(); $('tnBody').scrollTop = keep ? y : 0; if (id && $(id) && $('tune').contains($(id))) UI.focusOn(id);
  }
  /* Kendi resmi sayfadaki küçük kareye de işlenir; öteki seçimlerde yalnız işaret yer değiştirir */
  const mark = (k, v) => { for (const b of $('tnBody').querySelectorAll('[data-k="' + k + '"]')) { const on = Number(b.dataset.v) === v; b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on); } };

  function choose(k, v) {
    const o = Look.mine(); Sfx.init(); Sfx.ui(); S.dirty = true; if (S.i !== 1) { Look.set(S.i, k === 'q' ? 0 : 1, v); mark(k, v); return; }
    if (k === 'z') { o.car = SET[v][1].slice(); Look.set(1, 'm', o.car[0]); mark(k, v); show2('z'); S.demo = 1.6; return; }
    if (k === 'w' && v === Look.OWN) { mark(k, v); if (!Look.own || o.car[3] === v) $('tnFile').click(); }
    Look.set(1, k, v); if (k === 'x') S.demo = 1.6; if (k === 'n' || k === 'x' || k === 'h') T.go = true; if ((k === 'f' && S.tab === 'p') || (k === 'a' && S.tab === 'w') || k === 'c') render(true); else mark(k, v);
  }
  /* Sekmenin bakış açısı */
  const TURN = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1, 2.8, -2.8];
  function open(V) {      // oyunun içinde duvara bakmayan en yakın yön
    if (Game.state === 'menu') return V; let best = V, most = 0; for (const el of [V[1], 0.55, 0.9]) for (const o of TURN) { const q = [V[0] + o, el, V[2], V[3]], f = Vitrin.clear(T, Player.x, Player.y, Player.z, q); if (f > most + 0.04) { most = f; best = q; } if (most >= 1) return best; } return best;
  }
  function show2(t) { const V = open(S.i === 1 ? VIEW[t] : [Forms.LIST[S.i].id === 'jet' ? 2.3 : 2.5, 0.2, 1, 0]); T.to = V; T.go = true; T.off = Forms.wrap(T.off); if (T.off < V[0] - Math.PI) T.off += TAU; }
  function tab(t) { if (t === S.tab) return; S.tab = t; Sfx.ui(); render(); show2(t); }

  const any = (n) => Math.floor(Math.random() * n), some = (p, n) => (Math.random() < p ? 1 + any(n - 1) : 0);
  function random() {
    Sfx.init(); Sfx.buy(); S.dirty = true; S.demo = 1.2; const o = Look.mine(); if (S.i !== 1) { const n = S.i === 11 ? Agoren.SUITS.length : S.i === 12 ? Safak.SUITS.length : S.i === 10 ? Look.NEO.length : 0; o.skin[S.i] = n ? [(o.skin[S.i][0] + 1 + any(n - 1)) % n, 0] : [some(0.85, Look.PAT.length), some(0.4, Look.TONE.length)]; Look.set(S.i, 0, o.skin[S.i][0]); render(true); return; }
    const Z = Look.SIZE; o.car = [any(Z[0]), any(Z[1]), any(Z[2]), some(0.72, Z[3] - 1), any(Z[4]), any(Z[5]), any(Z[6]), any(Z[7]), some(0.7, Z[8]), any(Z[9]), any(Z[10]), any(Z[11])]; Look.set(1, 'm', o.car[0]); render(true);
  }
  function factory() { Sfx.init(); Sfx.ui(); S.dirty = true; const o = Look.mine(); if (S.i === 1) { o.car = Look.BASE.slice(); Look.set(1, 'm', 0); } else { o.skin[S.i] = [0, 0]; Look.set(S.i, 0, 0); } render(true); }

  /* ---------------- açılış ve kamera ---------------- */
  /* Panelin kapatmadığı boşluğun yeri ve büyüklüğü */
  function room() { const r = $('tnPanel').getBoundingClientRect(), W = innerWidth, H = innerHeight; if (r.width > W * 0.8) { const f = clamp(r.top / H, 0.2, 1); T.fw = 0.86; T.fh = f * 0.84; T.cx = 0; T.cy = 1 - f; } else { const f = clamp(r.left / W, 0.2, 1); T.fw = f * 0.8; T.fh = 0.8; T.cx = f - 1; T.cy = 0; } }
  function begin() {
    S.i = cur(); S.on = true; S.dirty = false; S.was = Look.code(); const z = SIZE[S.i], F = Player; T.w = z[0]; T.h = z[1]; T.dy = z[2]; T.base = Math.atan2(-F.fx, -F.fz); if (S.i) { const m = Forms.groupOf(S.i); if (m) { const v = new THREE.Vector3(0, 0, -1).transformDirection(m.matrixWorld); T.base = Math.atan2(-v.x, -v.z); } }
    { const m = S.i ? Forms.groupOf(S.i) : Player.jetMesh, b = new THREE.Box3(), t = new THREE.Box3(); if (m) { m.updateWorldMatrix(true, true); const see = (o) => { if (o !== m && !o.visible) return; if (o.isMesh && o.castShadow && !o.isInstancedMesh) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld)); } for (const c of o.children) see(c); }; see(m); if (!b.isEmpty()) { T.dy = (b.min.y + b.max.y) / 2 - F.y; T.h = Math.max(T.h, (b.max.y - b.min.y) * 1.08); } } }
    render(); $('tune').hidden = false; room(); const c = Gfx.camera, dx = c.position.x - F.x, dz = c.position.z - F.z, dy = c.position.y - F.y, d = Math.hypot(dx, dy, dz) || 1; T.off = Forms.wrap(Math.atan2(dx, dz) - T.base); T.el = Math.asin(clamp(dy / d, -0.1, 0.9)); T.k = 1.25; T.at = 0; show2(S.tab); Vitrin.O.T = T; Vitrin.O.v = 0; UI.focusOn(S.i === 1 ? 'tt-' + S.tab : 'tnDone');
  }
  function end() { if (!S.on) return; S.on = false; S.demo = 0; Vitrin.O.T = null; $('tune').hidden = true; S.jobs.length = 0; if (S.dirty) { Save.saveOpt(); Vitrin.redo(S.i); if (Look.code() !== S.was) Online.restyle(); } }
  /* Hangardan */
  function show() { if (S.on || !able()) return; UI.hideAll(); begin(); }
  function hide() { end(); UI.showHangar(); UI.focusOn('btnTune'); }
  /* Oyunun içinden: dünya durur, kamera makinenin çevresinde döner */
  function enter() { const c = Gfx.camera; S.cam = Player.cam; if (Player.cam) { Player.cam = 0; Forms.outside(); Player.visuals(Gfx.time, 0.016); } S.near = c.near; S.fov = c.fov; begin(); }
  function leave() { const c = Gfx.camera; end(); c.near = S.near; c.fov = S.fov; c.updateProjectionMatrix(); c.up.set(0, 1, 0); Player.cam = S.cam; }
  function tick(dt) {
    S.t += dt; if (S.demo > 0) S.demo -= dt; const t0 = performance.now(); while (S.jobs.length && performance.now() - t0 < 5) { try { S.jobs.shift()(); } catch (e) { console.error(e); } }
    if (Game.state !== 'tune') return; const P = Player, sea = P.F.dom === 'sea', fl = Math.max(City.floorAt(P.x, P.z, P.y + 1), City.isLand(P.x, P.z) ? -99 : P.y < WATER_Y ? -99 : WATER_Y); Vitrin.stand(dt, P.x, P.y, P.z, sea ? P.y - 1 : fl); Player.visuals(S.t, dt);
  }

  function init() {
    Look.recall(); $('btnTune').addEventListener('click', () => { Sfx.init(); Sfx.ui(); show(); }); $('btnPauseTune').addEventListener('click', () => { Sfx.init(); Sfx.ui(); Game.tune(); }); $('tnDone').addEventListener('click', () => { Sfx.ui(); Game.tune(); }); $('tnRand').addEventListener('click', random); $('tnReset').addEventListener('click', factory);
    $('tnTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) tab(b.dataset.t); }); $('tnBody').addEventListener('click', (e) => { const b = e.target.closest('[data-k]'); if (b) choose(b.dataset.k, Number(b.dataset.v)); });
    $('tnFile').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return; try { await Look.load(f); Look.set(1, 'w', Look.OWN); S.dirty = true; render(true); } catch (err) { $('tnNote').textContent = 'Bu dosya resim olarak açılamadı'; setTimeout(() => { $('tnNote').textContent = ''; }, 3500); } }); window.addEventListener('resize', () => { if (S.on) room(); });
  }
  return { init, show, hide, enter, leave, tick, able, end, S, T, SET, car, get on() { return S.on; }, get demo() { return S.demo > 0; } };
})();
