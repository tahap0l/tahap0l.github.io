'use strict';
/* Dokular: hepsi tuval üzerinde kodla çizilir (cephe, çatı, zemin, su, tabela, çatı detayları) */

const Tex = (() => {
  const T = { ready: false };

  function rmColor(rough, metal) { return 'rgb(0,' + Math.round(clamp(rough, 0, 1) * 255) + ',' + Math.round(clamp(metal, 0, 1) * 255) + ')'; }

  function speck(c, x, y, w, h, count, rng, alpha) {
    for (let i = 0; i < count; i++) {
      const v = rng.next();
      c.fillStyle = v < 0.5 ? 'rgba(0,0,0,' + (alpha * (0.5 + v)) + ')' : 'rgba(255,255,255,' + (alpha * v) + ')';
      const s = 1 + Math.floor(rng.next() * 3);
      c.fillRect(x + rng.next() * w, y + rng.next() * h, s, s);
    }
  }

  function waterNormal(seed) {
    const S = 256, rng = new RNG(seed);
    const waves = [];
    for (let i = 0; i < 14; i++) {
      const fx = rng.int(-9, 9), fy = rng.int(-9, 9);
      const f = Math.hypot(fx, fy);
      if (f < 1) { continue; }
      waves.push({ fx, fy, a: 1 / Math.pow(f, 1.15), p: rng.range(0, TAU) });
    }
    const hgt = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let h = 0;
      for (const w of waves) h += w.a * Math.sin(TAU * (w.fx * x + w.fy * y) / S + w.p);
      hgt[y * S + x] = h;
    }
    const c = makeCanvas(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S);
    const k = 2.4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const hx = hgt[y * S + (x + 1) % S] - hgt[y * S + (x + S - 1) % S];
      const hy = hgt[((y + 1) % S) * S + x] - hgt[((y + S - 1) % S) * S + x];
      let nx = -hx * k, ny = -hy * k, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (y * S + x) * 4;
      img.data[o] = (nx * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return canvasTexture(c, false, true, Gfx.maxAniso());
  }

  /* Çatı tabelaları: 4x4 ızgara, her biri 256x128 */
  const SIGN_WORDS = ['OTEL', 'BANKA', 'SİNEMA', 'KAFE', 'LİMAN', 'TEKNO', 'EKSPRES', 'PASAJ', 'ÇARŞI', 'GALERİ', 'RADYO', 'MERKEZ', 'KULE', 'BORSA', 'ATLAS', 'YILDIZ'];
  const SIGN_COLORS = ['#ff4d6d', '#4dd2ff', '#ffd23f', '#7dff8a', '#ff8a3d', '#c77dff', '#ffffff', '#4dffd2'];
  function signs(seed) {
    const W = 1024, H = 512, c = makeCanvas(W, H), x = c.getContext('2d'), rng = new RNG(seed);
    for (let i = 0; i < 16; i++) {
      const ox = (i % 4) * 256, oy = Math.floor(i / 4) * 128;
      const col = SIGN_COLORS[i % SIGN_COLORS.length];
      x.fillStyle = rng.pick(['#0b0e16', '#15101c', '#0c1512', '#17120c']); x.fillRect(ox, oy, 256, 128);
      x.strokeStyle = col; x.lineWidth = 5; x.globalAlpha = 0.9; x.strokeRect(ox + 9, oy + 9, 238, 110); x.globalAlpha = 1;
      const word = SIGN_WORDS[i];
      let fs = 84;
      x.font = '900 ' + fs + 'px "Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
      const w = x.measureText(word).width;
      if (w > 212) { fs = Math.floor(fs * 212 / w); x.font = '900 ' + fs + 'px "Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif'; }
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.shadowColor = col; x.shadowBlur = 18; x.fillStyle = col;
      x.fillText(word, ox + 128, oy + 68);
      x.shadowBlur = 0; x.fillStyle = 'rgba(255,255,255,0.75)';
      x.fillText(word, ox + 128, oy + 68);
    }
    return canvasTexture(c, true, false, Gfx.maxAniso());
  }

  /* Çatı detayları: 2x2 ızgara — helikopter pisti, spor sahası, çatı bahçesi, güneş panelleri */
  function decals(seed) {
    const S = 512, c = makeCanvas(S, S), x = c.getContext('2d'), rng = new RNG(seed);
    x.clearRect(0, 0, S, S);
    /* 0: helikopter pisti */
    x.fillStyle = '#3a3d41'; x.beginPath(); x.arc(128, 128, 118, 0, TAU); x.fill();
    x.strokeStyle = '#f2c230'; x.lineWidth = 9; x.beginPath(); x.arc(128, 128, 104, 0, TAU); x.stroke();
    x.strokeStyle = '#f4f1e8'; x.lineWidth = 6; x.beginPath(); x.arc(128, 128, 78, 0, TAU); x.stroke();
    x.fillStyle = '#f4f1e8'; x.fillRect(92, 82, 16, 92); x.fillRect(148, 82, 16, 92); x.fillRect(92, 120, 72, 16);
    /* 1: spor sahası */
    x.fillStyle = '#2f6b4a'; x.fillRect(256 + 10, 30, 236, 196);
    x.fillStyle = '#b0563f'; x.fillRect(256 + 34, 54, 188, 148);
    x.strokeStyle = '#f4f1e8'; x.lineWidth = 3; x.strokeRect(256 + 34, 54, 188, 148);
    x.beginPath(); x.moveTo(256 + 128, 54); x.lineTo(256 + 128, 202); x.stroke();
    x.beginPath(); x.arc(256 + 128, 128, 26, 0, TAU); x.stroke();
    x.strokeRect(256 + 34, 96, 34, 64); x.strokeRect(256 + 188, 96, 34, 64);
    /* 2: çatı bahçesi */
    x.fillStyle = '#6f6a5e'; x.fillRect(14, 256 + 14, 228, 228);
    for (let i = 0; i < 26; i++) {
      x.fillStyle = rng.pick(['#3f6f3a', '#4f8446', '#35602f', '#6a9a4f']);
      x.beginPath(); x.arc(30 + rng.next() * 196, 256 + 30 + rng.next() * 196, rng.range(9, 24), 0, TAU); x.fill();
    }
    x.fillStyle = '#c9bea4'; x.fillRect(118, 256 + 14, 20, 228); x.fillRect(14, 256 + 118, 228, 20);
    /* 3: güneş panelleri */
    for (let r = 0; r < 4; r++) for (let q = 0; q < 3; q++) {
      const px = 256 + 20 + q * 76, py = 256 + 18 + r * 58;
      x.fillStyle = '#1d2f4a'; x.fillRect(px, py, 66, 46);
      x.strokeStyle = 'rgba(160,190,230,0.55)'; x.lineWidth = 1;
      for (let g = 1; g < 6; g++) { x.beginPath(); x.moveTo(px + g * 11, py); x.lineTo(px + g * 11, py + 46); x.stroke(); }
      x.beginPath(); x.moveTo(px, py + 23); x.lineTo(px + 66, py + 23); x.stroke();
      x.strokeStyle = '#c8ccd0'; x.lineWidth = 2; x.strokeRect(px, py, 66, 46);
    }
    return canvasTexture(c, true, false, Gfx.maxAniso());
  }

  /* Üs pisti: soldaki 768 piksel pist şeridi (54 m), sağdaki 256 piksel taksi yolu ve durma alanı. Boyuna 5 piksel/m.
     RW: dokudaki bölümlerin satır aralıkları (kuzey ucu 165 m, orta 60 m, güney ucu 165 m) */
  const RW = { W: 1024, H: 2048, PM: 5, n0: 6, mid0: 868, s0: 1204, end: 165, mid: 60, stop0: 6, stop: 60, taxi0: 360, taxi: 40, cw: 768 };
  function runway(seed) {
    const c = makeCanvas(RW.W, RW.H), g = c.getContext('2d'), rng = new RNG(seed), K = RW.PM, X = 768 / 54;   // X: enine piksel/m
    g.fillStyle = '#3b3e43'; g.fillRect(0, 0, RW.W, RW.H);
    /* asfalt dokusu: boyuna ek yerleri, yamalar, tane */
    for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(' + (rng.chance(0.5) ? '20,22,25' : '92,95,98') + ',' + rng.range(0.05, 0.16).toFixed(3) + ')'; g.fillRect(rng.next() * RW.W, rng.next() * RW.H, rng.range(20, 170), rng.range(20, 150)); }
    for (let x = 0; x <= 54; x += 6) { g.fillStyle = 'rgba(14,15,17,.42)'; g.fillRect(x * X - 1, 0, 2, RW.H); }
    speck(g, 0, 0, RW.W, RW.H, 26000, rng, 0.11);
    const white = (a) => 'rgba(236,236,230,' + a + ')';
    /* boya biraz aşınmış görünsün diye üstüne ince asfalt çizikleri atılır */
    const wear = (x, y, w, h, n) => { for (let i = 0; i < n; i++) { g.fillStyle = 'rgba(59,62,67,' + rng.range(0.25, 0.8).toFixed(2) + ')'; g.fillRect(x + rng.next() * w, y + rng.next() * h, rng.range(1, 5), rng.range(3, 26)); } };
    const strip = (y0, len) => {                                   // yan çizgiler ve banket
      g.fillStyle = 'rgba(30,28,26,.5)'; g.fillRect(0, y0, 4 * X, len); g.fillRect(50 * X, y0, 4 * X, len);
      g.fillStyle = white(0.9); g.fillRect(4.3 * X, y0, 1.0 * X, len); g.fillRect(48.7 * X, y0, 1.0 * X, len);
      wear(4.3 * X, y0, X, len, len * 0.35); wear(48.7 * X, y0, X, len, len * 0.35);
    };
    /* orta bölüm: kesik eksen çizgisi */
    strip(RW.mid0 - 24, RW.mid * K + 48);
    g.fillStyle = white(0.9); g.fillRect(26.5 * X, RW.mid0 + 12 * K, X, 36 * K); wear(26.5 * X, RW.mid0 + 12 * K, X, 36 * K, 90);
    /* uç bölümü: eşik çizgileri, pist numarası, nişan blokları, lastik izleri. flip: güney ucu (180° dönmüş) */
    const end = (y0, name, flip) => {
      const H = RW.end * K;
      strip(y0 - (flip ? 24 : 6), H + 30);
      g.save();
      if (flip) { g.translate(0, y0 + H); g.scale(1, -1); } else g.translate(0, y0);
      g.fillStyle = white(0.95);
      for (let i = 0; i < 8; i++) for (const s of [-1, 1]) g.fillRect((27 + s * (2.2 + i * 2.35) - 0.8) * X, 6 * K, 1.6 * X, 30 * K);
      for (const s of [-1, 1]) {
        g.fillRect((27 + s * 8.2 - 2.6) * X, 112 * K, 5.2 * X, 34 * K);
        for (let q = 0; q < 3; q++) g.fillRect((27 + s * (7 + q * 2.6) - 0.8) * X, 82 * K, 1.6 * X, 18 * K);
      }
      g.fillRect(26.5 * X, 78 * K, X, 26 * K); g.fillRect(26.5 * X, 137 * K, X, 28 * K);
      wear(4 * X, 6 * K, 46 * X, 145 * K, 1500);
      for (let i = 0; i < 260; i++) {                              // lastik izleri
        const x = 27 + rng.sign() * rng.range(1.2, 4.6), y = rng.range(58, 140), l = rng.range(12, 60);
        g.fillStyle = 'rgba(12,12,14,' + rng.range(0.05, 0.2).toFixed(3) + ')'; g.fillRect(x * X, y * K, rng.range(0.25, 0.7) * X, Math.min(l, 164 - y) * K);
      }
      g.restore();
      /* numara: o yönden gelen pilot okur (kuzey ucunda baş aşağı) */
      g.save();
      g.translate(27 * X, y0 + (flip ? H - 57 * K : 57 * K)); if (!flip) g.rotate(Math.PI);
      g.scale(X, K); g.font = '900 2000px "Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif'; g.scale(0.0135, 0.0125);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = white(0.95); g.fillText(name, 0, 60);
      g.restore();
    };
    end(RW.n0, BASE.name0, false); end(RW.s0, BASE.name1, true);
    /* sağ sütun: durma alanı (sarı oklar) ve taksi yolu */
    const cx = RW.cw, cw = 256;
    g.fillStyle = '#35373b'; g.fillRect(cx, 0, cw, RW.stop * K + 20);
    g.save(); g.beginPath(); g.rect(cx, 0, cw, RW.stop * K + 14); g.clip();
    g.strokeStyle = 'rgba(224,176,32,.85)'; g.lineWidth = 9;
    for (let k = -1; k < 5; k++) { const y = RW.stop0 + k * 75; g.beginPath(); g.moveTo(cx + 8, y); g.lineTo(cx + cw / 2, y + 86); g.lineTo(cx + cw - 8, y); g.stroke(); }
    g.restore();
    const t0 = RW.taxi0 - 24, tl = RW.taxi * K + 48;
    g.fillStyle = '#46494d'; g.fillRect(cx, t0, cw, tl); speck(g, cx, t0, cw, tl, 3000, rng, 0.12);
    g.fillStyle = '#e0b020'; g.fillRect(cx + cw / 2 - 3, t0, 6, tl); g.fillRect(cx + 8, t0, 5, tl); g.fillRect(cx + 17, t0, 5, tl); g.fillRect(cx + cw - 13, t0, 5, tl); g.fillRect(cx + cw - 22, t0, 5, tl);
    return canvasTexture(c, true, false, Gfx.maxAniso());
  }

  /* Tekrarlanan zeminler: çim (64 m) ve beton apron (40 m). Lekeler kenardan taşınca karşı kenardan devam eder, ek yeri görünmez */
  function wrapRect(g, S, x, y, w, h) { for (const ox of [0, -S]) for (const oy of [0, -S]) if (x + ox < S && y + oy < S && x + w + ox > 0 && y + h + oy > 0) g.fillRect(x + ox, y + oy, w, h); }
  function grass(seed) {
    const S = 512, c = makeCanvas(S, S), g = c.getContext('2d'), rng = new RNG(seed);
    g.fillStyle = '#66774a'; g.fillRect(0, 0, S, S);
    for (let k = 0; k < 8; k++) { g.fillStyle = k % 2 ? 'rgba(40,60,24,.13)' : 'rgba(190,200,130,.09)'; g.fillRect(k * 64, 0, 64, S); }   // biçme şeritleri
    for (let i = 0; i < 160; i++) { const r = rng.range(14, 60); g.fillStyle = rng.pick(['rgba(52,72,34,.10)', 'rgba(150,140,84,.09)', 'rgba(96,120,62,.12)', 'rgba(120,104,70,.07)']); wrapRect(g, S, rng.next() * S, rng.next() * S, r, r * rng.range(0.5, 1)); }
    for (let i = 0; i < 15000; i++) { g.fillStyle = rng.pick(['rgba(44,62,26,.22)', 'rgba(168,176,104,.16)', 'rgba(88,108,54,.22)']); wrapRect(g, S, rng.next() * S, rng.next() * S, 1.4, rng.range(1.5, 4)); }
    return canvasTexture(c, true, true, Gfx.maxAniso());
  }
  function apron(seed) {
    const S = 512, c = makeCanvas(S, S), g = c.getContext('2d'), rng = new RNG(seed);
    g.fillStyle = '#9b9c99'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { const k = rng.range(-0.07, 0.07); g.fillStyle = k > 0 ? 'rgba(255,255,255,' + k + ')' : 'rgba(0,0,0,' + -k + ')'; g.fillRect(x * 102.4, y * 102.4, 102.4, 102.4); }
    for (let i = 0; i < 70; i++) { const r = rng.range(8, 46); g.fillStyle = 'rgba(40,40,42,' + rng.range(0.02, 0.07) + ')'; wrapRect(g, S, rng.next() * S, rng.next() * S, r, r * rng.range(0.3, 1.4)); }
    speck(g, 0, 0, S, S, 9000, rng, 0.09);
    g.fillStyle = 'rgba(38,38,40,.62)'; for (let k = 0; k < 5; k++) { g.fillRect(k * 102.4 - 1, 0, 2.2, S); g.fillRect(0, k * 102.4 - 1, S, 2.2); }
    return canvasTexture(c, true, true, Gfx.maxAniso());
  }

  /* Deniz köpüğü: R iri hücre duvarları, G ince kabarcıklar, B öbeklenme; kenarları birbirini tutar */
  function foam(seed) {
    const S = 256, rng = new RNG(seed), c = makeCanvas(S, S), g = c.getContext('2d'), img = g.createImageData(S, S), D = img.data;
    const cells = (n) => { const P = new Float32Array(n * n * 2); for (let i = 0; i < P.length; i++) P[i] = rng.next(); return (x, y) => { const X = x * n, Y = y * n, cx = Math.floor(X), cy = Math.floor(Y); let a = 9, b = 9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = (((cy + j + n) % n) * n + (cx + i + n) % n) * 2, dx = cx + i + P[q] - X, dy = cy + j + P[q + 1] - Y, d = dx * dx + dy * dy; if (d < a) { b = a; a = d; } else if (d < b) b = d; } return Math.sqrt(b) - Math.sqrt(a); }; };
    const A = cells(9), B = cells(22), W = []; for (let i = 0; i < 9; i++) W.push([rng.int(-4, 4), rng.int(-4, 4), rng.range(0, TAU), rng.range(0.5, 1)]);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S, v = y / S; let m = 0; for (const w of W) m += w[3] * Math.sin(TAU * (w[0] * u + w[1] * v) + w[2]); m = clamp(0.5 + m * 0.17, 0, 1); const du = 0.016 * Math.sin(TAU * (3 * v + 0.2)) + 0.007 * Math.sin(TAU * (8 * v + u)), dv = 0.016 * Math.sin(TAU * (3 * u + 0.6)) + 0.007 * Math.sin(TAU * (7 * u - v)), f = (q) => q - Math.floor(q);
      const o = (y * S + x) * 4; D[o] = 255 * Math.pow(1 - clamp(A(f(u + du), f(v + dv)) * (2.6 - m * 1.2), 0, 1), 1.3); D[o + 1] = 255 * (1 - clamp(B(f(u + dv), f(v + du)) * 2, 0, 1)); D[o + 2] = 255 * m; D[o + 3] = 255;
    }
    g.putImageData(img, 0, 0); return canvasTexture(c, false, true, Gfx.maxAniso());
  }

  function build() {
    if (T.ready) return T;
    T.water = waterNormal(31); T.foam = foam(37);
    T.signs = signs(47);
    T.decals = decals(53);
    T.runway = runway(61); T.grass = grass(67); T.apron = apron(71);
    {                                                               // yumuşak ışık lekesi (gece üssünün projektörleri)
      const c = makeCanvas(128, 128), g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      r.addColorStop(0, '#fff'); r.addColorStop(0.35, '#8a8a8a'); r.addColorStop(0.7, '#262626'); r.addColorStop(1, '#000');
      g.fillStyle = r; g.fillRect(0, 0, 128, 128); T.pool = canvasTexture(c, true, false, 1);
    }
    T.scorch = canvasTexture(radialCanvas(128, [[0, 'rgba(8,8,8,0.92)'], [0.45, 'rgba(10,10,10,0.7)'], [1, 'rgba(12,12,12,0)']]), true, false, 1);
    T.ready = true;
    return T;
  }

  return { build, RW, SIGN_COUNT: 16, get t() { return T; } };
})();
