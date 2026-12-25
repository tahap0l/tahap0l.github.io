'use strict';
/* Müzik: davul, darbuka, bağlama, bas, yaylı ve zurna sesleri oyun açılınca kodla üretilir (ses dosyası yok).
   Parçalar nota nota çalınır; bas, davul ve ezgi katmanları oyundaki gerilime göre girer çıkar. Bütün ezgiler bu oyun için yazıldı */

const Music = (() => {
  let ctx = null, sr = 48000, vol = null, muf = null, mel = null, drm = null, pf = null, echo = null, eIn = null, hall = null, jobs = null, seed = 7;
  let song = null, name = '', step = 0, bar = 0, cyc = 0, tNext = 0, I = 0, goal = 0, wait = 0, lastGain = -1, lastCut = -1, frameN = 0;
  const B = {}, SETS = { saz: [45, 57, 69, 81], pl: [57, 69], bs: [33], bd: [33], st: [57], pad: [57], zn: [69], ld: [69] };
  const STATIONS = [['', 'Duruma göre'], ['gecis', 'Alçak FM'], ['gece', 'Gece Hattı'], ['ada', 'Ada FM'], ['dev', 'Dokuz Sekizlik'], ['safak', 'Sakin'], ['off', 'Kapalı']];

  /* ---------------- çalgılar ---------------- */
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };
  /* sönen tek sinüs: d dizisine eklenir */
  function part(d, n, f, a, k, ph) {
    if (f > sr * 0.42) return; const w = 2 * Math.PI * f / sr, r = Math.exp(-k / sr), c = Math.cos(w) * r, s = Math.sin(w) * r; let x = Math.cos(ph || 0) * a, y = Math.sin(ph || 0) * a;
    for (let i = 0; i < n; i++) { d[i] += y; const t = x * c - y * s; y = x * s + y * c; x = t; }
  }
  /* frekansı düşen davul gövdesi */
  function drop(d, n, f0, f1, fk, a, k, sat) { let p = 0; for (let i = 0; i < n; i++) { const t = i / sr; p += 2 * Math.PI * (f1 + (f0 - f1) * Math.exp(-t * fk)) / sr; const v = Math.sin(p) * a * Math.exp(-t * k); d[i] += sat ? Math.tanh(v * sat) / sat * 1.4 : v; } }
  /* gürültü: hp ve lp tek kutuplu süzgeç katsayıları (0..1) */
  function hiss(d, n, a, k, hp, lp, from) { let l = 0, h = 0; for (let i = Math.floor((from || 0) * sr); i < n; i++) { const t = i / sr - (from || 0), x = rnd(); l += (x - l) * lp; h += (l - h) * hp; d[i] += (l - h) * a * Math.exp(-t * k); } }
  function ring(d, n, f, a, k) { part(d, n, f, a, k, 0.4); part(d, n, f * 1.51, a * 0.5, k * 1.3, 1); }
  /* çekilen tel (Karplus-Strong): pos = mızrabın yeri, damp = parlaklık kaybı, t60 = sönme süresi */
  function string(d, n, f, a, damp, t60, pos) {
    const N = sr / f - damp, L = Math.max(4, Math.floor(N - 0.2)), fr = N - L, C = (1 - fr) / (1 + fr), dec = Math.pow(10, -3 / (f * t60)), ex = new Float32Array(L), line = new Float32Array(L), q = Math.max(1, Math.floor(L * pos)); let l = 0, m = 0;
    for (let i = 0; i < L; i++) { l += (rnd() - l) * 0.75; ex[i] = l; } for (let i = 0; i < L; i++) { line[i] = ex[i] - ex[(i - q + L) % L]; m += line[i]; } m /= L; for (let i = 0; i < L; i++) line[i] -= m;
    let p = 0, z = 0, ax = 0, ay = 0; for (let i = 0; i < n; i++) { const o = line[p], v = o * (1 - damp) + z * damp; z = o; const y = C * v + ax - C * ay; ax = v; ay = y; line[p] = y * dec; if (++p >= L) p = 0; d[i] += o * a; }
  }
  const soft = (d, n, k) => { for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * k); }, attack = (d, sec) => { const m = Math.floor(sec * sr); for (let i = 0; i < m; i++) d[i] *= i / m; }, low = (d, n, c) => { let l = 0; for (let i = 0; i < n; i++) { l += (d[i] - l) * c; d[i] = l; } };
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function saz(m) { return [1.9, (d, n) => { const f = hz(m); string(d, n, f, 0.8, 0.22, 1.9, 0.13); string(d, n, f * 1.0042, 0.62, 0.24, 1.7, 0.17); if (m < 75) string(d, n, f * 2.003, 0.3, 0.3, 0.9, 0.2); hiss(d, n, 0.35, 260, 0.2, 0.6); part(d, n, 262, 0.1, 26, 0); part(d, n, 510, 0.06, 34, 0); low(d, n, 0.62); }]; }
  function pluck(m) { return [1.3, (d, n) => { const f = hz(m); for (const [q, ph] of [[0.9976, 0], [1.0024, 1.7]]) for (let h = 1; h <= 20; h++) part(d, n, f * q * h, 0.5 / h, 2.6 + h * 1.35, ph * h); attack(d, 0.002); }]; }
  /* sürekli sesler: bütün frekanslar döngü boyuna tam sığar, döngü dikişsizdir */
  function loop(sec, list, amp) { return [sec, (d, n) => { for (const f of list) for (let h = 1; h < 24; h++) { const a = amp(h, f * h); if (a > 0.002) part(d, n, f * h, a, 0, (h * 2.399 + f * 1.7) % 6.283); } }, true]; }
  const MAKE = {
    kick: [0.34, (d, n) => { drop(d, n, 168, 47, 36, 1, 9.5, 1.8); hiss(d, n, 0.3, 380, 0.3, 0.8); }],
    davul: [0.95, (d, n) => { drop(d, n, 98, 50, 15, 1, 5.2, 1.7); hiss(d, n, 0.5, 34, 0.02, 0.09); hiss(d, n, 0.28, 210, 0.2, 0.7); }],
    dum: [0.42, (d, n) => { drop(d, n, 128, 82, 26, 1, 11.5, 1.2); hiss(d, n, 0.24, 90, 0.05, 0.25); }],
    tek: [0.16, (d, n) => { ring(d, n, 1180, 0.5, 58); hiss(d, n, 0.7, 92, 0.25, 0.7); }],
    ka: [0.12, (d, n) => { ring(d, n, 860, 0.35, 78); hiss(d, n, 0.5, 120, 0.2, 0.5); }],
    snare: [0.36, (d, n) => { part(d, n, 188, 0.55, 24, 0); part(d, n, 281, 0.32, 30, 0); hiss(d, n, 0.9, 13.5, 0.22, 0.75); for (let i = Math.floor(n * 0.72); i < n; i++) d[i] *= Math.max(0, 1 - (i / n - 0.72) / 0.1); }],
    clap: [0.3, (d, n) => { hiss(d, n, 0.6, 190, 0.18, 0.4); hiss(d, n, 0.6, 190, 0.18, 0.4, 0.011); hiss(d, n, 0.9, 21, 0.18, 0.4, 0.023); }],
    hat: [0.07, (d, n) => { hiss(d, n, 1, 74, 0.72, 1); }],
    ohat: [0.32, (d, n) => { hiss(d, n, 1, 13, 0.7, 1); }],
    crash: [1.9, (d, n) => { hiss(d, n, 1, 2.6, 0.55, 0.9); for (const f of [3170, 4210, 5330, 6890]) part(d, n, f, 0.05, 3, f); }],
    tom: [0.45, (d, n) => { drop(d, n, 172, 84, 17, 1, 8.5, 1.3); hiss(d, n, 0.14, 60, 0.05, 0.4); }],
    saz45: saz(45), saz57: saz(57), saz69: saz(69), saz81: saz(81), pl57: pluck(57), pl69: pluck(69),
    bs33: [1.2, (d, n) => { for (let h = 1; h <= 24; h++) part(d, n, 55 * h, 0.8 / h, 1.1 + h * 0.62, h * 0.3); part(d, n, 55, 0.5, 1.2, 0); soft(d, n, 1.25); attack(d, 0.004); }],
    bd33: [1.0, (d, n) => { for (const q of [0.997, 1.0035]) for (let h = 1; h <= 34; h++) part(d, n, 55 * q * h, 0.55 / h, 1.4 + h * 0.2, h * q); soft(d, n, 3.2); low(d, n, 0.3); part(d, n, 55, 0.5, 1.6, 0); attack(d, 0.004); }],
    st57: [0.9, (d, n) => { for (const q of [0.9948, 1, 1.0046]) for (let h = 1; h <= 22; h++) part(d, n, 220 * q * h, 0.35 / h, 3.4 + h * 0.62, h * q * 2); attack(d, 0.007); }],
    pad57: loop(2, [219, 219.5, 220, 220.5, 221.5], (h, f) => 0.24 / Math.pow(h, 1.3) * (h < 13 ? 1 : 0)),
    zn69: loop(0.5, [440, 442], (h, f) => 0.32 / Math.pow(h, 0.4) * (0.22 + Math.exp(-Math.pow((f - 1250) / 620, 2)) + 0.5 * Math.exp(-Math.pow((f - 2750) / 800, 2))) * (f < 6200 ? 1 : 0)),
    ld69: loop(0.5, [438, 440, 442], (h, f) => (h % 2 ? 0.34 : 0.2) / Math.pow(h, 1.55) * (h < 9 ? 1 : 0))
  };
  function build(key) {
    const [sec, fn, lp] = MAKE[key], n = Math.floor(sec * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0); fn(d, n); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(d[i])); const k = 0.9 / (m || 1), e = lp ? 0 : Math.min(n, Math.floor(sr * 0.012));
    for (let i = 0; i < n; i++) d[i] *= k * (i > n - e ? (n - i) / e : 1); B[key] = b;
  }

  /* ---------------- ses yolu ---------------- */
  function init(c, dest) {
    ctx = c || Sfx.ctx; if (!ctx) return false; const verb = c ? null : Sfx.verb; sr = ctx.sampleRate; const G = v => { const g = ctx.createGain(); g.gain.value = v; return g; }, F = (t, f, q) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q || 0.5; return b; };
    vol = G(0); muf = F('lowpass', 18000); mel = G(1); drm = G(1); pf = F('lowpass', 1400, 0.4); echo = ctx.createDelay(1.5); eIn = G(1); const fb = G(0.36), el = F('lowpass', 2400), eo = G(0.42);
    pf.connect(mel); mel.connect(muf); drm.connect(muf); eIn.connect(echo); echo.connect(el); el.connect(fb); fb.connect(echo); el.connect(eo); eo.connect(muf); muf.connect(vol); vol.connect(dest || Sfx.out); if (verb) { hall = G(0); muf.connect(hall); hall.connect(verb); }
    jobs = Object.keys(MAKE); return true;
  }

  /* ---------------- nota ---------------- */
  function hit(key, t, g, r, pan) {
    const b = B[key]; if (!b || g < 0.004) return; const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = b; if (r) s.playbackRate.value = r; v.gain.value = g; s.connect(v); if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; v.connect(p); p.connect(drm); } else v.connect(drm); s.start(t);
  }
  function note(inst, m, t, len, g, o) {
    const L = SETS[inst]; let b = L[0]; for (const q of L) if (Math.abs(q - m) < Math.abs(b - m)) b = q; const bf = B[inst + b]; if (!bf || g < 0.003) return; o = o || {};
    const s = ctx.createBufferSource(), v = ctx.createGain(), hold = inst === 'pad' || inst === 'zn' || inst === 'ld', r = Math.pow(2, (m - b) / 12), at = o.at || (hold ? 0.03 : 0), rel = o.rel || (hold ? 0.12 : 0.07); s.buffer = bf; s.loop = hold; const pr = s.playbackRate;
    if (o.slide) { pr.setValueAtTime(r * Math.pow(2, -o.slide / 12), t); pr.setTargetAtTime(r, t, 0.03); } else pr.setValueAtTime(r, t);
    if (o.vib && len > 0.3) for (let q = 0.22; q < len; q += 0.085) pr.setTargetAtTime(r * (1 + 0.0065 * (Math.round((q - 0.22) / 0.085) % 2 ? 1 : -1)), t + q, 0.03);
    v.gain.setValueAtTime(at ? 0 : g, t); if (at) v.gain.linearRampToValueAtTime(g, t + at); v.gain.setValueAtTime(g, t + Math.max(at, len)); v.gain.linearRampToValueAtTime(0, t + Math.max(at, len) + rel); s.connect(v); let n = v;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; v.connect(p); n = p; } n.connect(inst === 'pad' ? pf : mel); if (o.echo) { const e = ctx.createGain(); e.gain.value = o.echo; n.connect(e); e.connect(eIn); }
    s.start(t, hold ? (m * 0.137) % 0.4 : 0); s.stop(t + Math.max(at, len) + rel + 0.03);
  }
  /* vuruşta melodik katman hafifçe çekilir */
  function pump(t, k) { const g = mel.gain; g.setValueAtTime(1 - k, t); g.linearRampToValueAtTime(1, t + 0.24); }

  /* ---------------- parçalar ----------------
     tr: katmanlar. [tür, en az gerilim, en çok gerilim, çalgı, düzey, desenler]; desende X güçlü, x orta, o hafif vuruş; bas deseninde 0 kök, 7 beşli, o oktav; arp deseninde akor sesinin sırası */
  const R = (...a) => a.map(q => { const o = []; q.forEach((m, i) => { if (m) { let l = 1; while (i + l < q.length && !q[i + l]) l++; o.push([i, m, Math.min(l, 3)]); } }); return o; });
  const RIFF = R([69, 0, 69, 70, 0, 69, 0, 73, 0, 70, 69, 0, 67, 0, 69, 0], [69, 0, 69, 70, 0, 69, 0, 73, 0, 74, 73, 0, 70, 0, 69, 0], [76, 0, 76, 77, 0, 76, 0, 74, 0, 73, 70, 0, 73, 0, 74, 0], [73, 0, 70, 69, 0, 70, 0, 73, 0, 70, 69, 0, 67, 0, 69, 0], [81, 0, 79, 77, 0, 76, 0, 77, 0, 76, 74, 0, 73, 0, 74, 0], [76, 0, 74, 73, 0, 70, 0, 73, 0, 70, 69, 0, 69, 0, 69, 0]);
  const SONGS = {
    /* hangar ve üs: ağır, sakin, bağlama önde */
    safak: { bpm: 76, n: 16, echo: 3, pads: [[50, 57, 64, 65], 0, [46, 57, 62, 65], 0, [43, 58, 62, 65], 0, [45, 57, 62, 64], [45, 55, 61, 64]], root: [38, 38, 34, 34, 31, 31, 33, 33], cut: 900, tr: [
      ['pad', 0, 2, 'pad', 0.132], ['bass', 0, 2, 'bs', 0.156, ['0.......7.......']], ['arp', 0, 2, 'pl', 0.105, ['0.1.2.3.4.3.2.1.', '..1.2.3.4.5.3.2.']],
      ['lead', 0, 2, 'saz', 0.435, [[[0, 74, 6], [6, 72, 2], [8, 69, 8]], [[4, 65, 4], [8, 67, 4], [12, 69, 4]], [[0, 70, 6], [6, 69, 2], [8, 65, 8]], [[8, 62, 4], [12, 65, 4]], [[0, 67, 6], [6, 69, 2], [8, 70, 8]], [[0, 74, 4], [4, 72, 4], [8, 70, 4], [12, 67, 4]], [[0, 69, 10], [10, 67, 2], [12, 64, 4]], [[0, 73, 6], [6, 70, 2], [8, 69, 8]]], { echo: 0.5, every: 2 }],
      ['dr', 0, 2, 'dum', 0.144, ['X.........o.....']], ['dr', 0, 2, 'tek', 0.093, ['......x.....o.o.']], ['dr', 0, 2, 'hat', 0.037, ['x.o.x.o.x.o.x.o.']]] },
    /* gündüz serbest uçuş ve sürüş */
    gecis: { bpm: 112, n: 16, echo: 3, pads: [[52, 59, 62, 66], [48, 55, 59, 64], [55, 59, 62, 67], [50, 57, 62, 66], [52, 59, 62, 66], [48, 55, 59, 64], [57, 60, 64, 67], [59, 63, 66, 69]], root: [28, 36, 31, 38, 28, 36, 33, 35], cut: 1100, tr: [
      ['pad', 0, 2, 'pad', 0.116], ['arp', 0, 0.5, 'pl', 0.126, ['0.2.3.4.3.2.4.3.', '0.2.3.5.4.3.2.3.']], ['arp', 0.5, 2, 'pl', 0.13, ['0234323402343234', '0235324302354324']],
      ['bass', 0, 0.3, 'bs', 0.156, ['0.......0.....0.']], ['bass', 0.3, 0.62, 'bs', 0.162, ['0..0..0.0..0..o.']], ['bass', 0.62, 2, 'bs', 0.168, ['0.00o.000.00o.0o']],
      ['dr', 0.1, 0.34, 'kick', 0.216, ['X.......X.......']], ['dr', 0.34, 2, 'kick', 0.3, ['X...X...X...X...', 'X...X...X...X..x']], ['dr', 0.22, 2, 'hat', 0.119, ['..x...x...x...x.']], ['dr', 0.5, 2, 'hat', 0.076, ['xoxoxoxoxoxoxoxo']],
      ['dr', 0.34, 2, 'clap', 0.192, ['....X.......X...']], ['dr', 0.6, 2, 'snare', 0.273, ['....X.......X...', '....X.......X.oX']], ['dr', 0.62, 2, 'ohat', 0.102, ['..x...x...x...x.']], ['dr', 0.45, 2, 'tek', 0.102, ['...o..x....o..x.', '...o..x..o.o..xo']],
      ['stab', 0.8, 2, 'st', 0.119, ['X..X..X.........', '........X..X..X.']], ['fill', 0.5, 2, 'tom', 0.21], ['crash', 0.5, 2, 'crash', 0.144],
      ['lead', 0.42, 2, 'saz', 0.392, [[[0, 71, 4], [4, 76, 4], [8, 74, 2], [10, 71, 2], [12, 67, 4]], [[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 67, 4]], [[0, 71, 4], [4, 74, 4], [8, 79, 6], [14, 78, 2]], [[0, 78, 4], [4, 76, 2], [6, 74, 2], [8, 69, 8]], [[0, 79, 4], [4, 78, 2], [6, 76, 2], [8, 71, 4], [12, 76, 4]], [[0, 79, 6], [6, 78, 2], [8, 76, 4], [12, 72, 4]], [[0, 72, 4], [4, 76, 4], [8, 81, 6], [14, 79, 2]], [[0, 78, 6], [6, 75, 2], [8, 71, 8]]], { echo: 0.35, every: 2, strum: true }]] },
    /* gece: ağır, neon */
    gece: { bpm: 92, n: 16, echo: 3, pads: [[49, 56, 59, 64], 0, [57, 61, 64, 68], 0, [54, 57, 61, 64], 0, [56, 61, 63, 66], [56, 60, 63, 66]], root: [37, 37, 33, 33, 30, 30, 32, 32], cut: 1000, tr: [
      ['pad', 0, 2, 'pad', 0.132], ['bass', 0, 0.3, 'bs', 0.15, ['0.....0...0.....']], ['bass', 0.3, 2, 'bs', 0.156, ['0.o.0.o.0.o.0.o.', '0.o.0.o.0.o.0o0.']], ['arp', 0, 2, 'pl', 0.105, ['0.3.2.4.3.5.4.3.', '..3.2.4.3.5.6.5.']], ['arp', 0.6, 2, 'pl', 0.074, ['.4.5.6.5.4.5.6.7']],
      ['dr', 0.08, 0.6, 'kick', 0.264, ['X.....x...X.....']], ['dr', 0.6, 2, 'kick', 0.3, ['X...X...X...X...']], ['dr', 0.2, 2, 'snare', 0.252, ['........X.......', '........X......o']], ['dr', 0.6, 2, 'clap', 0.18, ['....X.......X...']], ['dr', 0.12, 2, 'hat', 0.093, ['..x...x...x...x.']], ['dr', 0.45, 2, 'hat', 0.068, ['xoxoxoxoxoxoxoxo']],
      ['stab', 0.8, 2, 'st', 0.102, ['X.....X.........']], ['fill', 0.5, 2, 'tom', 0.21], ['crash', 0.45, 2, 'crash', 0.12],
      ['lead', 0.2, 2, 'ld', 0.162, [[[0, 76, 6], [6, 75, 2], [8, 73, 8]], [[4, 71, 4], [8, 73, 8]], [[0, 73, 4], [4, 76, 4], [8, 80, 8]], [[0, 78, 4], [4, 76, 4], [8, 73, 8]], [[0, 73, 6], [6, 76, 2], [8, 78, 8]], [[0, 81, 4], [4, 80, 4], [8, 78, 4], [12, 76, 4]], [[0, 75, 12], [12, 73, 4]], [[0, 72, 8], [8, 75, 8]]], { echo: 0.45, every: 2, vib: true }]] },
    /* yarış: hicaz, darbuka ve bağlama */
    ada: { bpm: 140, n: 16, echo: 3, pads: [[57, 61, 64, 69], 0, [58, 62, 65, 70], [57, 61, 64, 69], [55, 58, 62, 67], [57, 61, 64, 69], [58, 62, 65, 70], [57, 61, 64, 69], [57, 61, 64, 69], 0, [58, 62, 65, 70], [57, 61, 64, 69], [57, 62, 65, 69], [57, 61, 64, 69], [58, 62, 65, 70], [57, 61, 64, 69]], root: [33, 33, 34, 33, 31, 33, 34, 33, 33, 33, 34, 33, 38, 33, 34, 33], cut: 1300, tr: [
      ['pad', 0, 2, 'pad', 0.078], ['bass', 0, 0.45, 'bs', 0.162, ['0.....0.0.....0.']], ['bass', 0.45, 2, 'bs', 0.18, ['0..0..0.0..0..o.', '0..0..0.0.0.o.0.']], ['bass', 0.8, 2, 'bd', 0.072, ['0.0.0.0.0.0.0.0.']],
      ['dr', 0, 0.4, 'dum', 0.259, ['X.......X.......']], ['dr', 0.4, 2, 'kick', 0.312, ['X...X...X...X...']], ['dr', 0.15, 2, 'dum', 0.158, ['X.....x.X.......', 'X.....x.X..x....']], ['dr', 0.1, 2, 'tek', 0.221, ['..x...x.....X...', '..x...x.....X.x.']], ['dr', 0.3, 2, 'ka', 0.119, ['...o...o.o.o..oo', '...o.o.o.o.o..oo']],
      ['dr', 0.4, 2, 'clap', 0.204, ['....X.......X...']], ['dr', 0.4, 2, 'ohat', 0.119, ['..x...x...x...x.']], ['dr', 0.55, 2, 'hat', 0.076, ['xoxoxoxoxoxoxoxo']], ['dr', 0.75, 2, 'snare', 0.21, ['....X.......X...', '....X..o.o..X.oo']],
      ['stab', 0.8, 2, 'st', 0.119, ['X.....X.....X...', '..X...X.........']], ['fill', 0.4, 2, 'tom', 0.224], ['crash', 0.4, 2, 'crash', 0.156],
      ['lead', 0.2, 2, 'saz', 0.392, [RIFF[0], RIFF[1], RIFF[0], RIFF[3], RIFF[2], RIFF[3], RIFF[2], RIFF[5], RIFF[0], RIFF[1], RIFF[0], RIFF[3], RIFF[4], RIFF[5], RIFF[2], RIFF[3]], { echo: 0.16, every: 1 }],
      ['lead', 0.7, 2, 'ld', 0.095, [[[0, 69, 14]], [], [[0, 70, 8], [8, 74, 6]], [[0, 73, 14]], [[0, 74, 14]], [[0, 73, 14]], [[0, 77, 8], [8, 74, 6]], [[0, 73, 14]]], { echo: 0.3, every: 2, vib: true }]] },
    /* Çelik Dev ve meydan savaşları: davul zurnalı 9/8 */
    dev: { st: 0.106, n: 18, echo: 4, pads: [[50, 57, 62], 0, [51, 58, 63], [50, 57, 62], [50, 57, 62], [50, 55, 62], [51, 58, 63], [50, 57, 62]], root: [38, 38, 39, 38, 38, 31, 39, 38], cut: 1000, tr: [
      ['pad', 0, 2, 'pad', 0.142], ['bass', 0, 0.45, 'bs', 0.168, ['0.......0.........']], ['bass', 0.45, 2, 'bs', 0.156, ['0.0.o...0.0.o.0...']], ['bass', 0.55, 2, 'bd', 0.104, ['0...0...0...0.0...']],
      ['dr', 0, 2, 'davul', 0.306, ['X.......X.........', 'X.......X.......x.']], ['dr', 0.1, 2, 'tek', 0.255, ['....X.......X.X...']], ['dr', 0.35, 2, 'ka', 0.153, ['..o...o...o.....oo', '..o.o.o..oo..o..oo']], ['dr', 0.5, 2, 'snare', 0.179, ['....x.......X.x...']], ['dr', 0.65, 2, 'hat', 0.085, ['x.x.x.x.x.x.x.x.x.']], ['dr', 0.7, 2, 'kick', 0.24, ['X...X...X...X.X...']],
      ['stab', 0.72, 2, 'st', 0.189, ['X.......X...X.X...', 'X...X...X.........']], ['fill', 0.5, 2, 'tom', 0.238], ['crash', 0.5, 2, 'crash', 0.156],
      ['lead', 0.3, 0.6, 'saz', 0.51, [[[0, 62, 4], [4, 63, 4], [8, 66, 4], [12, 67, 2], [14, 66, 2], [16, 63, 2]], [[0, 62, 4], [4, 66, 4], [8, 63, 4], [12, 62, 6]], [[0, 69, 4], [4, 67, 4], [8, 66, 4], [12, 67, 2], [14, 69, 2], [16, 70, 2]], [[0, 69, 4], [4, 67, 2], [6, 66, 2], [8, 63, 4], [12, 62, 6]]], { echo: 0.25, every: 1, strum: true }],
      ['lead', 0.6, 2, 'zn', 0.111, [[[0, 74, 4], [4, 75, 4], [8, 78, 4], [12, 79, 2], [14, 78, 2], [16, 75, 2]], [[0, 74, 4], [4, 78, 4], [8, 75, 4], [12, 74, 6]], [[0, 81, 4], [4, 79, 4], [8, 78, 4], [12, 79, 2], [14, 81, 2], [16, 82, 2]], [[0, 81, 4], [4, 79, 2], [6, 78, 2], [8, 75, 4], [12, 74, 6]]], { echo: 0.3, every: 1, vib: true, slide: 1 }],
      ['lead', 0.6, 2, 'saz', 0.302, [[[0, 62, 2], [2, 62, 2], [4, 63, 2], [6, 63, 2], [8, 66, 2], [10, 66, 2], [12, 67, 2], [14, 66, 2], [16, 63, 2]], [[0, 62, 2], [2, 62, 2], [4, 66, 2], [6, 66, 2], [8, 63, 2], [10, 63, 2], [12, 62, 2], [14, 62, 2], [16, 62, 2]], [[0, 69, 2], [2, 69, 2], [4, 67, 2], [6, 67, 2], [8, 66, 2], [10, 66, 2], [12, 67, 2], [14, 69, 2], [16, 70, 2]], [[0, 69, 2], [2, 69, 2], [4, 67, 2], [6, 66, 2], [8, 63, 2], [10, 63, 2], [12, 62, 2], [14, 62, 2], [16, 62, 2]]], { every: 1 }]] },
    /* denizaltı: karanlık ve geniş */
    derin: { bpm: 58, n: 16, echo: 3, pads: [[48, 55, 58, 63], 0, [44, 51, 55, 60], 0, [46, 53, 58, 60], 0, [43, 50, 55, 58], 0], root: [36, 36, 32, 32, 34, 34, 31, 31], cut: 620, tr: [
      ['pad', 0, 2, 'pad', 0.171], ['bass', 0, 2, 'bs', 0.132, ['0...............']], ['dr', 0, 2, 'davul', 0.096, ['X.............o.']], ['dr', 0.4, 2, 'dum', 0.158, ['X..o..X...o.X...']],
      ['lead', 0, 2, 'ld', 0.085, [[[4, 75, 12]], [], [[2, 72, 6], [8, 70, 8]], [], [[4, 74, 6], [10, 70, 6]], [], [[2, 67, 14]], []], { echo: 0.8, every: 1, vib: true, at: 0.25 }], ['arp', 0, 2, 'pl', 0.067, ['....5.......7...', '..6.......4.....']]] }
  };

  /* ---------------- sıralayıcı ---------------- */
  const LV = { X: 1, x: 0.7, o: 0.38 };
  function play(S, k, b, t, dt) {
    const at = (L) => L[(b + cyc * S.root.length) % L.length], last = b === S.root.length - 1; let pads = S.pads[b % S.pads.length]; for (let q = b; !pads; q--) pads = S.pads[(q - 1 + S.pads.length) % S.pads.length];
    if (k === 0) { echo.delayTime.setTargetAtTime(clamp(dt * S.echo, 0.05, 1.4), t, 0.02); }
    for (const T of S.tr) {
      const [kind, lo, hi, ins, g, pat, o] = T; if (I < lo || I >= hi) continue;
      if (kind === 'dr') { const c = LV[at(pat)[k]]; if (c) { hit(ins, t + (c < 0.5 ? 0.004 : 0), g * c * (0.94 + 0.12 * Math.random()), 1, ins === 'hat' || ins === 'ka' ? (k % 4 ? 0.28 : -0.2) : 0); if (ins === 'kick' && c > 0.6) pump(t, 0.34 * clamp(I * 1.6, 0.25, 1)); } }
      else if (kind === 'pad') { if (k === 0 && S.pads[b % S.pads.length]) { let len = 1; while (b + len < S.root.length && !S.pads[(b + len) % S.pads.length]) len++; pads.forEach((m, i) => note('pad', m, t, S.n * len * dt - 0.05, g, { at: 0.5, rel: 0.9, pan: (i / (pads.length - 1) - 0.5) * 0.9 })); } }
      else if (kind === 'bass') { const c = at(pat)[k]; if (c !== '.') { let l = 1; const p = at(pat); while (k + l < S.n && p[k + l] === '.') l++; note(ins, S.root[b] + (c === '7' ? 7 : c === 'o' ? 12 : 0), t, Math.min(l, 6) * dt * 0.92, g * (k % 4 ? 0.82 : 1)); } }
      else if (kind === 'arp') { const c = at(pat)[k]; if (c !== '.') { const i = Number(c), m = pads[i % pads.length] + 12 * Math.floor(i / pads.length) + 12; note(ins, m, t, dt * 3, g * (0.8 + 0.4 * Math.random()), { pan: Math.sin(k * 1.9 + b) * 0.5, echo: 0.3 }); } }
      else if (kind === 'stab') { const c = LV[at(pat)[k]]; if (c) for (const m of pads.slice(-3)) note(ins, m, t, dt * 1.6, g * c, { echo: 0.2 }); }
      else if (kind === 'fill') { if (last && k >= S.n - 6) hit(ins, t, g * (0.6 + 0.07 * (k - S.n + 6)), 1.25 - 0.09 * (k - S.n + 6), (k % 2 ? 1 : -1) * 0.3); }
      else if (kind === 'crash') { if (k === 0 && b === 0) hit(ins, t, g, 1, 0.2); }
      else if (kind === 'lead') { if (o.every > 1 && cyc % o.every !== o.every - 1 && I < 0.74) continue; for (const [s, m, l] of pat[b % pat.length]) { if (s === k) note(ins, m, t, l * dt * (ins === 'saz' ? 1.6 : 0.94), g, { echo: o.echo, vib: o.vib, slide: o.slide, at: o.at, pan: ins === 'saz' ? -0.12 : 0.1 }); else if (o.strum && l >= 4 && k > s && k < s + l && (k - s) % 2 === 0) note(ins, m, t, dt * 2, g * 0.34, { pan: -0.12 }); } }
    }
  }

  /* Şimdi ne çalmalı, ne kadar gergin */
  function choose() {
    const s = Game.state, P = Player; let n = 'gecis', k = 0.14; const heat = Sfx.heat, busy = s === 'menu' || s === 'base' || s === 'summary' || s === 'busy';
    if (busy) { n = 'safak'; k = 0.2; }
    else if (P.form === 5 && Sub.S.deep > 1.5) { n = 'derin'; k = 0.1 + heat * 0.8; }
    else if (Race.R.on) { const R = Race.R, me = R.me; n = 'ada'; k = 0.62 + 0.12 * clamp(P.speed / 70, 0, 1); if (me && R.laps > 0 && R.path && me.total > R.path.len * (R.laps - 0.4)) k = 0.9; }
    else if (Events.on) { const d = Events.E.def.id; n = d === 'duello' || d === 'ejder' || d === 'zirh' || d === 'savunma' || d === 'kacis' ? 'dev' : d === 'kacirma' ? 'gece' : d === 'kayma' || d === 'kurye' || d === 'halka' ? 'ada' : n; k = 0.5 + heat * 0.45; }
    else { if (Online.duel) { n = 'dev'; k = 0.3 + heat * 0.65; } else if (World.boss || (Chase.S.on || Polis.hot)) { n = 'dev'; k = 0.55 + heat * 0.5; } else { if (Gfx.preset && Gfx.preset.night > 0.5) n = 'gece'; const T = World.S ? World.S.threat : 1; k = 0.12 + 0.14 * clamp(P.speed / 90, 0, 1) + 0.02 * Math.min(5, T) + heat * 0.72; } }
    if (Events.on && !busy && Events.E.phase !== 'run') k = Events.E.phase === 'done' ? 0.34 : 0.2;                       // ışıklar yanarken bekler, başlangıçla patlar
    const r = Save.opt.radio; if (r && r !== 'off') { n = r; k = Math.max(k, 0.62); } goal = k; return n;
  }
  const off = () => Save.opt.radio === 'off' || Save.opt.music <= 0.001 || Save.opt.mute;
  function tick(raw) {
    if (!Sfx.ctx || Sfx.ctx.state !== 'running') return; if (!ctx && !init()) return; Sfx.heat *= Math.exp(-raw / 8);
    const s = Game.state, now = ctx.currentTime, hush = s === 'paused' || s === 'pick' || s === 'photo' || s === 'map', deep = !hush && Gfx.camera.position.y < WATER_Y - 0.3, g = off() ? 0 : Save.opt.music * (name === 'safak' ? 1.15 : 0.78) * (hush ? 0.55 : 1) * (wait > 0 ? 0.12 : 1), cut = hush ? 480 : deep ? 900 : 18000;
    if (g !== lastGain) { lastGain = g; vol.gain.setTargetAtTime(g, now, wait > 0 ? 0.12 : 0.3); if (hall) hall.gain.setTargetAtTime(g * 0.4, now, 0.3); } if (cut !== lastCut) { lastCut = cut; muf.frequency.setTargetAtTime(cut, now, 0.16); }
    if (off()) { song = null; name = ''; return; } if (jobs.length) { if (frameN++ % 2 === 0) build(jobs.shift()); if (jobs.length) return; tNext = 0; }
    const n = choose(); I += clamp(goal - I, -raw * 0.09, raw * 0.5);
    if (n !== name) { if (!song || wait <= 0) { wait = song ? 0.45 : 0.001; } wait -= raw; if (wait <= 0) { name = n; song = SONGS[n]; step = 0; bar = 0; cyc = 0; tNext = 0; wait = 0; I = Math.max(goal * 0.8, 0.12); } } else wait = 0;
    if (song) fill(0.24);
  }
  /* sec saniye ilerisine kadar notaları sıraya koyar; ağır işlerden önce uzun tutulur */
  function fill(sec) {
    if (!song || !ctx || !jobs || jobs.length) return; const now = ctx.currentTime; if (tNext < now - 0.12) tNext = now + 0.07; const dt = song.st || 15 / song.bpm; pf.frequency.setTargetAtTime(song.cut * (1 + 2.6 * I), now, 0.4);
    let c = 0; while (tNext < now + sec && c++ < 90) { play(song, step, bar, tNext, dt); tNext += dt; if (++step >= song.n) { step = 0; if (++bar >= song.root.length) { bar = 0; cyc++; } } }
  }
  /* Başlangıç ışığı: parça baştan ve bütün davullarla girer */
  function drop() { if (!song || off() || !jobs || jobs.length) return; const n = choose(); if (n !== name) { name = n; song = SONGS[n]; wait = 0; } step = 0; bar = 0; cyc = 0; tNext = ctx.currentTime + 0.02; I = Math.max(I, goal, 0.66); hit('crash', tNext, 0.2); hit('davul', tNext, 0.5); fill(0.24); }
  /* Y tuşu: sıradaki kanal */
  function cycle() { const i = STATIONS.findIndex(x => x[0] === (Save.opt.radio || '')), q = STATIONS[(i + 1) % STATIONS.length]; Save.opt.radio = q[0]; Save.saveOpt(); Hud.banner(q[1].toLocaleUpperCase('tr'), q[0] === 'off' ? 'Müzik kapandı' : 'Müzik', 'info'); }

  return { init, build, play, tick, fill, cycle, drop, STATIONS, SONGS, B, MAKE, set I(v) { I = v; }, set cyc(v) { cyc = v; }, get state() { return { name, step, bar, cyc, I, goal, left: jobs ? jobs.length : -1 }; }, get out() { return vol; } };
})();
