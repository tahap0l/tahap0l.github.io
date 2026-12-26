'use strict';
/* Oyuncu uçağı: gövde, kanatlar, kokpit, hareketli yüzeyler, iniş takımı, askıdaki mühimmat ve boya dokusu.
   Ön = -Z, üst = +Y, sağ = +X, ölçü metre. Tekerlerin altı y = -GEAR_H */

const Jet = (() => {
  const GEAR_H = 2.15;
  const { beam, tube, ball, disc, bx } = Prim;
  const RX = Math.PI / 2;
  const W1 = [1, 1, 1];
  const C = {
    grey: lin('#8b96a2'), dark: lin('#3a4149'), black: lin('#101215'), metal: lin('#7d7a76'), metal2: lin('#4c4845'), steel: lin('#a9b0b7'),
    white: lin('#e9ebec'), yellow: lin('#ffc914'), red: lin('#c8352a'), olive: lin('#59604a'), skin: lin('#b98a68'), tyre: lin('#17181a'),
    navRed: lin('#ff2a2a'), navGreen: lin('#2aff6a'), lamp: lin('#fff4d8'), strip: lin('#b8ff9a'), hot: lin('#ffb060'), seat: lin('#2b2f33')
  };

  /* ---------------- boya dokusunun yerleşimi (2048 kare) ----------------
     üst görünüş tam (sağ/sol ayrı yazı taşıyabilsin), alt görünüş yarım, yan görünüş tek, dikey kuyruk üç yüz */
  const J = { S: 2048, K: 100, Z0: 8.9, X0: 6.2, BOT: 1240, SIDE: 1860, YT: 1.12, FX: 1682, FK: 88, FZ: 3.5, FS: 2.9, FH: 264 };
  const uvT = (x, z) => [(z + J.Z0) * J.K / J.S, 1 - (x + J.X0) * J.K / J.S];
  const uvB = (x, z) => [(z + J.Z0) * J.K / J.S, 1 - (J.BOT + Math.abs(x) * J.K) / J.S];
  const uvS = (y, z) => [(z + J.Z0) * J.K / J.S, 1 - (J.SIDE + (J.YT - y) * J.K) / J.S];
  const uvF = (k) => (s, z) => [(J.FX + (z - J.FZ) * J.FK) / J.S, 1 - (k * J.FH + (J.FS - s) * J.FK) / J.S];
  const UW = [1760 / J.S, 1 - 890 / J.S];                        // düz beyaz alan: rengi köşe rengi belirler
  const DEC = [{ x: 1692, y: 1000 }, { x: 1692, y: 1150 }];      // burun numarası (sol, sağ için aynalı), 240x130

  /* fn içinde eklenen parçaların doku koordinatını beyaz alana taşır */
  function plain(g, fn) { const a = g.n; fn(); for (let i = a; i < g.n; i++) { g.uv[i * 2] = UW[0]; g.uv[i * 2 + 1] = UW[1]; } }

  /* ---------------- gövde kesitleri: z, yarı genişlik, üst, alt, merkez y, köşelilik (küçük = kutu) ---------------- */
  const BODY = [
    [-8.75, 0.02, 0.02, 0.02, -0.15, 1], [-8.3, 0.16, 0.13, 0.13, -0.14, 1], [-7.4, 0.34, 0.29, 0.28, -0.1, 1], [-6.2, 0.53, 0.45, 0.42, -0.04, 0.95],
    [-5.0, 0.69, 0.56, 0.52, 0.02, 0.92], [-3.8, 0.8, 0.66, 0.58, 0.06, 0.88], [-2.6, 0.9, 0.74, 0.62, 0.08, 0.84], [-1.2, 1.02, 0.76, 0.64, 0.09, 0.78],
    [0.6, 1.2, 0.74, 0.64, 0.09, 0.7], [2.4, 1.3, 0.68, 0.62, 0.09, 0.68], [4.2, 1.26, 0.56, 0.56, 0.1, 0.7], [5.8, 1.06, 0.42, 0.46, 0.11, 0.78], [6.9, 0.8, 0.26, 0.3, 0.12, 0.9]
  ];
  function prof(z) {
    let i = 0;
    while (i < BODY.length - 2 && z > BODY[i + 1][0]) i++;
    const a = BODY[Math.max(0, i - 1)], b = BODY[i], c = BODY[i + 1], d = BODY[Math.min(BODY.length - 1, i + 2)];
    const h = c[0] - b[0], t = clamp((z - b[0]) / h, 0, 1), t2 = t * t, t3 = t2 * t, o = [];
    for (let k = 1; k < 6; k++) {
      const m0 = (c[k] - a[k]) / ((c[0] - a[0]) || 1) * h, m1 = (d[k] - b[k]) / ((d[0] - b[0]) || 1) * h;
      o[k] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * c[k] + (t3 - t2) * m1;
    }
    return { rx: o[1], rt: o[2], rb: o[3], cy: o[4], p: o[5] };
  }
  const sp = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
  function topY(z) { const q = prof(z); return q.cy + q.rt; }
  /* gövde yan yüzünün verilen yükseklikteki yarı genişliği */
  function sideX(y, z) { const q = prof(z), v = clamp((y - q.cy) / (y > q.cy ? q.rt : q.rb), -1, 1), sn = Math.pow(Math.abs(v), 1 / q.p); return q.rx * Math.pow(Math.sqrt(Math.max(0, 1 - sn * sn)), q.p); }

  /* Kapalı kesit satırı: sağ yan, üst, sol yan, alt ayrı doku bölgesi kullanır; bölge sınırındaki nokta iki kez yazılır */
  const RUNS = [[-4, 4, 0], [4, 12, 1], [12, 20, 0], [20, 28, 2]];
  function ringRow(pt) {
    const row = [];
    for (const r of RUNS) for (let k = r[0]; k <= r[1]; k++) {
      const a = k * Math.PI / 16, p = pt(Math.cos(a), Math.sin(a));
      const uv = r[2] === 1 ? uvT(p[0], p[2]) : (r[2] === 2 ? uvB(p[0], p[2]) : uvS(p[1], p[2]));
      row.push([p[0], p[1], p[2], uv[0], uv[1]]);
    }
    return row;
  }

  /* ---------------- ana gövde ---------------- */
  const WING = { s0: 1.15, le0: -1.9, te0: 4.25, s1: 5.5, le1: 2.35, te1: 3.95, h0: 0.17, h1: 0.03, t0: 0.3, t1: 0.1, cut: 0.775, f0: 1.32, f1: 4.68 };
  function wingSec(s) {
    const k = (s - WING.s0) / (WING.s1 - WING.s0);
    return { s, le: lerp(WING.le0, WING.le1, k), te: lerp(WING.te0, WING.te1, k), t: lerp(WING.t0, WING.t1, k), h: lerp(WING.h0, WING.h1, k) };
  }
  const FIN = { x: 1.0, y: 0.44, cant: 0.35, H: 2.55, le0: 3.75, te0: 6.95, le1: 6.1, te1: 7.5, t0: 0.2, t1: 0.08, cut: 0.72, r0: 0.28, r1: 2.12 };
  function finSec(s) { const k = s / FIN.H; return { s, le: lerp(FIN.le0, FIN.le1, k), te: lerp(FIN.te0, FIN.te1, k), t: lerp(FIN.t0, FIN.t1, k), h: 0 }; }
  function finAt(side) { const sn = Math.sin(FIN.cant), cs = Math.cos(FIN.cant); return (s, h, z) => [side * (FIN.x + s * sn + h * cs), FIN.y + s * cs - h * sn, z]; }
  const finUV = (side) => ({ uvU: uvF(side < 0 ? 0 : 1), uvL: uvF(2) });

  function bodyGeo() {
    let g = new GeoBuilder(true);
    /* gövde */
    const rows = [];
    for (let i = 0; i < BODY.length - 1; i++) for (let k = 0; k < 3; k++) rows.push(lerp(BODY[i][0], BODY[i + 1][0], k / 3));
    rows.push(BODY[BODY.length - 1][0]);
    g.patch(rows.map((z) => { const q = prof(z); return ringRow((c, s) => [q.rx * sp(c, q.p), q.cy + (s > 0 ? q.rt : q.rb) * sp(s, q.p), z]); }), W1, 0);

    /* sırt kaburgası: kanopinin arkasından kuyruğa iner */
    const ridge = [[-2.75, 0.4, 0.5], [-2.2, 0.42, 0.47], [-1.4, 0.38, 0.38], [0, 0.32, 0.27], [2, 0.27, 0.2], [4, 0.2, 0.15], [5.6, 0.1, 0.05]];
    g.patch(ridge.map((r) => {
      const row = [], b = topY(r[0]) - 0.12;
      for (let k = 0; k <= 10; k++) { const a = k * Math.PI / 10, x = r[1] * Math.cos(a), y = b + (r[2] + 0.12) * Math.sin(a), uv = uvT(x, r[0]); row.push([x, y, r[0], uv[0], uv[1]]); }
      return row;
    }), W1, 0);

    for (const s of [-1, 1]) {
      /* hava alığı: eğik ağızlı kutu kanal, içi karanlık */
      const cx = 1.3, cy = -0.2, duct = [[-2.75, 0.43, 0.41, 1], [-2.2, 0.45, 0.43, 0.8], [-1.2, 0.46, 0.44, 0.3], [0.2, 0.43, 0.42, 0], [1.6, 0.3, 0.36, 0], [2.6, 0.08, 0.22, 0]];
      const duPt = (d, off) => (c, n) => { const y = cy + (d[2] - off) * sp(n, 0.45); return [s * (cx - (d[0] > 0.2 ? (d[0] - 0.2) * 0.12 : 0) + (d[1] - off) * sp(c, 0.45)), y, d[0] + d[3] * (0.22 - y) * 0.6]; };
      g.patch(duct.map(d => ringRow(duPt(d, 0))), W1, 0, s < 0);
      plain(g, () => {
        const lip = ringRow(duPt(duct[0], 0)), inn = ringRow(duPt(duct[0], 0.045));
        g.patch([inn, lip], C.steel, 0, s < 0);
        const deep = (dz, col, k) => inn.map(p => [lerp(s * cx, p[0], k), lerp(cy, p[1], k), p[2] + dz, 0, 0, col]);
        g.patch([deep(1.5, C.black, 0.8), deep(0.7, lin('#1a1d21'), 0.94), deep(0, lin('#6d7680'), 1)], C.black, 0, s < 0);
        g.patch([deep(1.45, C.black, 0.02), deep(1.45, C.black, 0.82)], C.black, 0, s < 0);
        bx(g, s * 0.8, -0.42, -2.35, s * 0.92, 0.14, -0.4, C.dark, 0, true);         // sınır tabaka ayırıcı
      });

      /* kanat kökü uzantısı (LERX) */
      foil(g, [{ s: 0.62, le: -4.75, te: 0.4, t: 0.1, h: 0.25 }, { s: 0.98, le: -3.75, te: 0.4, t: 0.1, h: 0.24 }, { s: 1.3, le: -2.55, te: 0.4, t: 0.1, h: 0.22 }, { s: 1.62, le: -1.42, te: 0.4, t: 0.09, h: 0.18 }],
        { at: (q, h, z) => [s * q, h, z], uvU: (q, z) => uvT(s * q, z), uvL: (q, z) => uvB(q, z), n: 6, flip: s < 0 });

      /* kanat: flaperonun yeri kesik, uçta tam kiriş */
      const wAt = (q, h, z) => [s * q, h, z], wUV = { uvU: (q, z) => uvT(s * q, z), uvL: (q, z) => uvB(q, z) };
      foil(g, [0.9, WING.f0].map(wingSec), Object.assign({ at: wAt, n: 9, flip: s < 0, tip: false }, wUV));
      foil(g, [WING.f0, 2.4, 3.55, WING.f1].map(wingSec), Object.assign({ at: wAt, n: 9, c1: WING.cut, flip: s < 0, tip: false }, wUV));
      foil(g, [WING.f1, WING.s1].map(wingSec), Object.assign({ at: wAt, n: 9, flip: s < 0, root: true }, wUV));

      /* motor yuvası */
      const nac = [[2.6, 0.3], [3.4, 0.48], [4.3, 0.6], [5.3, 0.64], [6.3, 0.63], [7.1, 0.575]];
      g.patch(nac.map(d => ringRow((c, n) => [s * 0.66 + d[1] * c, 0.1 + d[1] * n, d[0]])), W1, 0);

      /* dikey kuyruk: dümenin yeri kesik */
      const fa = finAt(s), fo = finUV(s);
      foil(g, [-0.15, FIN.r0].map(finSec), Object.assign({ at: fa, n: 7, flip: s > 0, tip: false }, fo));
      foil(g, [FIN.r0, 1.2, FIN.r1].map(finSec), Object.assign({ at: fa, n: 7, c1: FIN.cut, flip: s > 0, tip: false }, fo));
      foil(g, [FIN.r1, FIN.H].map(finSec), Object.assign({ at: fa, n: 7, flip: s > 0, root: true }, fo));

      plain(g, () => {
        /* kuyruk ucu anten kabı ve ışığı */
        const t0 = fa(FIN.H - 0.05, 0, 6.2), t1 = fa(FIN.H - 0.05, 0, 7.65);
        beam(g, t0[0], t0[1], t0[2], t1[0], t1[1], t1[2], 0.13, C.dark);
        const tl = fa(FIN.H - 0.05, 0, 7.7); ball(g, tl[0], tl[1], tl[2], 0.07, C.lamp, 3, 1, 1, 1, 6, 5);
        /* gece kol uçuşu şeritleri */
        { const a = fa(0.16, 0.1, 4.3), b = fa(0.2, 0.1, 5.2); beam(g, a[0], a[1], a[2], b[0], b[1], b[2], 0.05, C.strip, 0.5); }
        /* kanat ucu füze kızağı ve seyir ışığı */
        bx(g, s * 5.47, -0.02, 2.05, s * 5.6, 0.09, 4.3, C.dark, 0, true);
        ball(g, s * 5.52, 0.1, 2.5, 0.075, s < 0 ? C.navRed : C.navGreen, 6, 1, 0.8, 1.8, 8, 6);
        /* kanat altı askı kolları */
        for (const p of PYL) { const w = wingSec(p); g.prism([[s * p - 0.055, w.le + 0.5], [s * p + 0.055, w.le + 0.5], [s * p + 0.055, w.le + 2.35], [s * p - 0.055, w.le + 2.35]], -0.3, w.h - 0.02, C.dark); }
        /* flaperon kızakları */
        for (const p of [1.95, 3.2, 4.35]) { const w = wingSec(p), hz = lerp(w.le, w.te, WING.cut); tube(g, s * p, w.h - 0.13, hz + 0.05, 0.055, 0.02, 1.25, 6, C.grey); }
        /* burun yan şeridi, statik boşaltma fitilleri */
        beam(g, s * sideX(0.16, -6.4) * 1.0, 0.16, -6.4, s * sideX(0.16, -5.75) * 1.0, 0.16, -5.75, 0.04, C.strip, 0.5);
        for (const p of [4.85, 5.15, 5.4]) { const w = wingSec(p); beam(g, s * p, w.h, w.te, s * p, w.h, w.te + 0.22, 0.014, C.black); }
      });
    }

    plain(g, () => {
      /* pitot, IFF anteni, alt antenler, kuyruk dikeni */
      beam(g, 0, -0.15, -9.55, 0, -0.15, -8.7, 0.035, C.steel);
      for (let k = -1; k <= 1; k++) bx(g, k * 0.12 - 0.012, topY(-6.55) - 0.02, -6.6, k * 0.12 + 0.012, topY(-6.55) + 0.13, -6.42, C.dark);
      g.prism([[-0.02, 0.2], [0.02, 0.2], [0.02, 0.75], [-0.02, 0.75]], -0.86, -0.5, C.dark);
      g.prism([[-0.025, 1.3], [0.025, 1.3], [0.025, 1.75], [-0.025, 1.75]], topY(1.5) + 0.12, topY(1.5) + 0.5, C.dark);
      tube(g, 0, 0.14, 7.25, 0.17, 0.07, 1.1, 8, C.dark);
      ball(g, 0, 0.14, 7.82, 0.06, C.lamp, 4, 1, 1, 1, 6, 5);
      /* top namlusu ağzı (sol kök uzantısı) */
      tube(g, -0.86, 0.28, -3.8, 0.045, 0.075, 0.8, 10, C.metal2); disc(g, -0.86, 0.28, -4.201, 0.032, C.black);

    });
    /* kokpit: gösterge paneli, HUD camı, koltuk, pilot. İç kamerada gizlenir, yerine ayrıntılı kokpit gelir (cockpit.js) */
    { const body = g; g = PIT = new GeoBuilder(true); plain(g, () => {
      const f = topY(-4.2);
      bx(g, -0.25, f - 0.2, -5.16, 0.25, f + 0.05, -4.96, C.black);
      bx(g, -0.21, f - 0.1, -4.955, 0.21, f + 0.03, -4.945, lin('#2f6f5a'), 0.7);
      bx(g, -0.11, f + 0.05, -5.02, 0.11, f + 0.21, -5.0, lin('#7fd4e8'), 0.25);
      for (const s of [-1, 1]) bx(g, s * 0.3, f - 0.2, -5.0, s * 0.42, f + 0.04, -3.4, C.seat);
      g.prism([[-0.21, -3.62], [0.21, -3.62], [0.21, -3.4], [-0.21, -3.4]], f - 0.2, f + 0.52, C.seat);
      bx(g, -0.13, f + 0.36, -3.66, 0.13, f + 0.56, -3.44, C.black);
      for (const s of [-1, 1]) bx(g, s * 0.15, f + 0.5, -3.6, s * 0.2, f + 0.6, -3.45, C.yellow);
      ball(g, 0, f + 0.05, -3.86, 0.25, C.olive, 0, 1.05, 0.95, 0.75, 10, 8);
      for (const s of [-1, 1]) { beam(g, s * 0.24, f + 0.1, -3.9, s * 0.27, f - 0.06, -4.35, 0.09, C.olive); beam(g, s * 0.27, f - 0.06, -4.35, s * 0.14, f - 0.02, -4.75, 0.075, C.olive); }
      ball(g, 0, f + 0.36, -3.9, 0.165, C.white, 0, 1, 1.05, 1.12, 14, 10);
      ball(g, 0, f + 0.36, -3.955, 0.15, C.black, 0, 1, 0.72, 1.05, 12, 8);
      bx(g, -0.03, f + 0.5, -4.0, 0.03, f + 0.545, -3.74, C.yellow);
      ball(g, 0, f + 0.26, -4.05, 0.075, C.seat, 0, 1, 1, 1.1, 8, 6);
    }); g = body; }
    plain(g, () => {
      /* kanopi çerçevesi: ön kemer, orta kemer ve alt pervaz */
      for (const z of [-5.02, -2.98]) { const q = canopy(z); arch(g, z, q, 0.055, z < -4 ? C.dark : C.dark); }
      for (const s of [-1, 1]) for (let k = 0; k < 10; k++) {
        const z0 = lerp(-5.86, -2.42, k / 10), z1 = lerp(-5.86, -2.42, (k + 1) / 10), a = canopy(z0), b = canopy(z1);
        beam(g, s * a.w, a.y + 0.02, z0, s * b.w, b.y + 0.02, z1, 0.05, C.dark);
      }
      /* dikiz aynaları */
      for (const s of [-1, 0, 1]) { const q = canopy(-4.9), a = Math.PI / 2 - s * 0.6; bx(g, q.w * 0.86 * Math.cos(a) - 0.05, q.y + q.h * 0.86 * Math.sin(a) - 0.03, -4.93, q.w * 0.86 * Math.cos(a) + 0.05, q.y + q.h * 0.86 * Math.sin(a) + 0.03, -4.9, C.steel); }
    });

    /* burun numarası: gövde yanına oturan küçük çıkartma */
    for (const s of [-1, 1]) {
      const d = DEC[s < 0 ? 0 : 1], rowsD = [];
      for (let i = 0; i <= 4; i++) {
        const z = lerp(-4.6, -3.5, i / 4), row = [];
        for (let k = 0; k <= 10; k++) { const y = lerp(-0.43, 0.12, k / 10); row.push([s * (sideX(y, z) + 0.016), y, z, (d.x + (i / 4) * 240) / J.S, 1 - (d.y + (1 - k / 10) * 130) / J.S]); }
        rowsD.push(row);
      }
      g.patch(rowsD, W1, 0, s < 0);
    }
    return g.build(false);
  }

  /* kanopi kesiti: yarı genişlik, yükseklik, taban y */
  const CAN = [[-5.95, 0.05, 0.02], [-5.6, 0.25, 0.17], [-5.1, 0.38, 0.36], [-4.5, 0.455, 0.52], [-3.9, 0.48, 0.6], [-3.3, 0.47, 0.585], [-2.75, 0.43, 0.5], [-2.35, 0.36, 0.4]];
  function canopy(z) {
    let i = 0;
    while (i < CAN.length - 2 && z > CAN[i + 1][0]) i++;
    const a = CAN[i], b = CAN[i + 1], t = clamp((z - a[0]) / (b[0] - a[0]), 0, 1);
    return { w: lerp(a[1], b[1], t), h: lerp(a[2], b[2], t) + 0.1, y: topY(z) - 0.1 };
  }
  function arch(g, z, q, th, col) {
    let px = q.w + 0.012, py = q.y;
    for (let k = 1; k <= 10; k++) { const a = k * Math.PI / 10, x = (q.w + 0.012) * Math.cos(a), y = q.y + (q.h + 0.012) * Math.sin(a); beam(g, px, py, z, x, y, z, th, col); px = x; py = y; }
  }
  function canopyGeo() {
    const g = new GeoBuilder(false), rows = [];
    for (let i = 0; i <= 18; i++) {
      const z = lerp(CAN[0][0], CAN[CAN.length - 1][0], i / 18), q = canopy(z), row = [];
      for (let k = 0; k <= 14; k++) { const a = k * Math.PI / 14; row.push([q.w * Math.cos(a), q.y + q.h * Math.sin(a), z, 0, 0]); }
      rows.push(row);
    }
    g.patch(rows, W1, 0);
    return g.build(false);
  }

  /* ---------------- hareketli yüzeyler: { geo, pivot, axis } ---------------- */
  function hinge(g, a, b) {
    const geo = g.build(false);
    geo.translate(-a[0], -a[1], -a[2]);
    return { geo, pivot: a, axis: new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize() };
  }
  function flapPart(s) {
    const g = new GeoBuilder(true), secs = [WING.f0 + 0.03, 2.4, 3.55, WING.f1 - 0.03].map(wingSec);
    foil(g, secs, { at: (q, h, z) => [s * q, h, z], uvU: (q, z) => uvT(s * q, z), uvL: (q, z) => uvB(q, z), n: 3, c0: WING.cut + 0.008, flip: s < 0, root: true });
    const p = (q) => [s * q.s, q.h, lerp(q.le, q.te, WING.cut)];
    return hinge(g, p(secs[0]), p(secs[3]));
  }
  function stabPart(s) {
    const g = new GeoBuilder(true);
    foil(g, [{ s: 1.12, le: 5.0, te: 7.45, t: 0.14, h: 0.02 }, { s: 3.6, le: 7.15, te: 8.15, t: 0.06, h: -0.04 }], { at: (q, h, z) => [s * q, h, z], uvU: (q, z) => uvT(s * q, z), uvL: (q, z) => uvB(q, z), n: 7, flip: s < 0, root: true });
    const h = hinge(g, [s * 1.12, 0.02, 6.45], [s * 3.6, 0.02, 6.45]);
    return h;
  }
  function rudderPart(s) {
    const g = new GeoBuilder(true), fa = finAt(s), secs = [FIN.r0 + 0.03, 1.2, FIN.r1 - 0.03].map(finSec);
    foil(g, secs, Object.assign({ at: fa, n: 3, c0: FIN.cut + 0.012, flip: s > 0, root: true }, finUV(s)));
    const p = (q) => fa(q.s, 0, lerp(q.le, q.te, FIN.cut));
    return hinge(g, p(secs[0]), p(secs[2]));
  }
  function brakePart() {
    const g = new GeoBuilder(true), z0 = 0.35, z1 = 2.0, rows = [];
    for (let i = 0; i <= 4; i++) {
      const z = lerp(z0, z1, i / 4), row = [], b = topY(z) - 0.12, w = lerp(0.36, 0.3, i / 4), h = lerp(0.265, 0.215, i / 4) + 0.12 + 0.02;
      for (let k = 0; k <= 8; k++) { const a = lerp(0.35, Math.PI - 0.35, k / 8), x = w * Math.cos(a), uv = uvT(x, z); row.push([x, b + h * Math.sin(a), z, uv[0], uv[1]]); }
      rows.push(row);
    }
    g.patch(rows, W1, 0);
    const y = topY(z0) + 0.1;
    plain(g, () => { g.patch(rows.map(r => r.map(p => [p[0] * 0.97, p[1] - 0.03, p[2]])), C.red, 0, true); });
    return hinge(g, [0, y, z0], [1, y, z0]);
  }

  /* ---------------- egzoz ---------------- */
  function nozzleGeo() {
    const g = new GeoBuilder(true);
    for (const s of [-1, 1]) plain(g, () => {
      const x0 = s * 0.66, y0 = 0.1, n = 18;
      const ring = (r, z, a) => [x0 + r * Math.cos(a), y0 + r * Math.sin(a), z];
      for (let k = 0; k < n; k++) {
        const a0 = (k - 0.06) / n * TAU, a1 = (k + 1.06) / n * TAU, col = k % 2 ? linMul(C.metal2, 1.15) : linMul(C.metal, 0.62), dr = k % 2 ? 0 : 0.014;
        const rw = (r, z) => [ring(r + (z < 8.1 ? dr : 0), z, a0), ring(r + (z < 8.1 ? dr : 0), z, a1)];
        g.patch([rw(0.585, 7.02), rw(0.57, 7.4), rw(0.5, 7.85), rw(0.45, 8.2)], col, 0);
        g.patch([rw(0.44, 8.2), rw(0.4, 7.7), rw(0.44, 7.25)], linMul(C.metal2, 0.45), 0.1);
      }
      const lip = [], lip2 = [];
      for (let k = 0; k <= n; k++) { lip.push(ring(0.452, 8.2, k / n * TAU)); lip2.push(ring(0.438, 8.21, k / n * TAU)); }
      g.patch([lip, lip2], C.metal, 0);
      /* alev tutucu ve türbin yüzü */
      disc(g, x0, y0, 7.26, 0.44, C.hot, 1.5, true);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; beam(g, x0, y0, 7.3, x0 + 0.42 * Math.cos(a), y0 + 0.42 * Math.sin(a), 7.3, 0.035, C.black); }
      ball(g, x0, y0, 7.3, 0.12, C.black, 0, 1, 1, 1.6, 8, 6);
    });
    return g.build(false);
  }
  /* Alev: iç içe koniler + şok elmasları; uca doğru kararan köşe rengi (toplamalı çizimde saydamlık demek) */
  function flameGeo() {
    const g = new GeoBuilder(false), n = 16;
    const cone = (r, len, c, bulge) => {
      const rows = [];
      for (let i = 0; i <= 5; i++) {
        const t = i / 5, k = Math.pow(1 - t, 1.6), rr = r * (1 - t) * (1 + bulge * Math.sin(t * Math.PI)), row = [];
        for (let j = 0; j <= n; j++) { const a = j / n * TAU; row.push([rr * Math.cos(a), rr * Math.sin(a), t * len, 0, 0, [c[0] * k, c[1] * k, c[2] * k]]); }
        rows.push(row);
      }
      g.patch(rows, W1, 0);
    };
    cone(0.42, 1, [0.3, 0.2, 0.48], 0.55); cone(0.34, 0.8, [0.9, 0.36, 0.1], 0.4); cone(0.22, 0.6, [1, 0.66, 0.32], 0.2);
    for (let k = 0; k < 4; k++) { const f = 0.75 - k * 0.16; g.add(new THREE.OctahedronGeometry(1, 0), mat4(0, 0, 0.16 + k * 0.15, 0, 0, 0, 0.15 * f, 0.15 * f, 0.06), [1.1 * f, 0.95 * f, 0.8 * f]); }
    return g.build(false);
  }

  /* ---------------- iniş takımı (kendi menteşesine göre) ---------------- */
  function wheel(g, x, y, z, r, w) {
    g.add(new THREE.CylinderGeometry(r, r, w, 18), mat4(x, y, z, 0, 0, RX), C.tyre);
    g.add(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.03, 12), mat4(x, y, z, 0, 0, RX), C.steel);
    g.add(new THREE.CylinderGeometry(r * 0.2, r * 0.2, w + 0.07, 8), mat4(x, y, z, 0, 0, RX), C.dark);
  }
  const NOSE = [0, -0.45, -4.55], MAIN = [1.18, -0.42, 2.4];
  function noseGear() {
    const g = new GeoBuilder(true), wy = -GEAR_H + 0.28 - NOSE[1];
    plain(g, () => {
      beam(g, 0, 0.1, 0, 0, wy + 0.5, 0, 0.13, C.white); beam(g, 0, wy + 0.55, 0, 0, wy + 0.2, 0, 0.085, C.steel);
      beam(g, 0, -0.2, 0, 0, 0.1, 0.75, 0.07, C.white);
      for (const s of [-1, 1]) { beam(g, s * 0.02, wy + 0.24, 0, s * 0.13, wy + 0.2, 0, 0.06, C.steel); beam(g, s * 0.13, wy + 0.24, 0, s * 0.13, wy, 0, 0.05, C.steel); }
      wheel(g, 0, wy, 0, 0.28, 0.17);
      ball(g, 0, wy + 0.78, -0.13, 0.095, C.lamp, 5, 1, 1, 0.6, 10, 6);
      bx(g, -0.17, wy + 0.95, -0.12, 0.17, 0.02, -0.095, C.white, 0, true);
      for (const s of [-1, 1]) bx(g, s * 0.2, -0.62, -0.7, s * 0.225, 0.04, 0.9, C.white, 0, true);
    });
    return g.build(false);
  }
  function mainGear(s) {
    const g = new GeoBuilder(true), wy = -GEAR_H + 0.37 - MAIN[1], wx = s * 0.48;
    plain(g, () => {
      beam(g, 0, 0.1, 0, wx * 0.8, wy + 0.42, 0, 0.16, C.white); beam(g, wx * 0.8, wy + 0.45, 0, wx * 0.86, wy, 0, 0.11, C.steel);
      beam(g, s * -0.25, 0.06, -0.5, wx * 0.6, wy + 0.62, 0, 0.07, C.white); beam(g, 0, 0.05, 0.6, wx * 0.62, wy + 0.6, 0, 0.06, C.white);
      wheel(g, wx + s * 0.06, wy, 0, 0.37, 0.24);
      bx(g, wx * 0.8 + s * 0.24, wy + 0.42, -0.42, wx * 0.8 + s * 0.265, 0.12, 0.42, C.white, 0, true);
      bx(g, s * -0.42, -0.5, -0.75, s * -0.395, 0.05, 0.95, C.white, 0, true);
    });
    return g.build(false);
  }

  /* ---------------- askı yükleri ---------------- */
  const PYL = [2.45, 3.45, 4.35];
  const ST_MISSILE = [[-5.68, 0.03, 3.2], [5.68, 0.03, 3.2], [-4.35, -0.42, 2.7], [4.35, -0.42, 2.7], [-3.45, -0.42, 1.9], [3.45, -0.42, 1.9]];
  const ST_BOMB = [[-0.42, -0.83, 0.5], [0.42, -0.83, 0.5], [-0.42, -0.83, 3.5], [0.42, -0.83, 3.5], [0, -0.86, -1.9]];
  const ST_POD = [[-2.45, -0.57, 1.0], [2.45, -0.57, 1.0]];
  function missileGeo() {
    const g = new GeoBuilder(true);
    tube(g, 0, 0, 0, 0.085, 0.085, 2.5, 10, C.white);
    g.add(new THREE.SphereGeometry(0.085, 10, 6), mat4(0, 0, -1.25, 0, 0, 0, 1, 1, 2.4), C.dark);
    tube(g, 0, 0, -0.72, 0.088, 0.088, 0.09, 10, C.yellow); tube(g, 0, 0, 0.45, 0.088, 0.088, 0.09, 10, C.red);
    disc(g, 0, 0, 1.252, 0.06, C.black, 0, true);
    for (let k = 0; k < 4; k++) {
      const m = mat4(0, 0, 0, 0, 0, k * RX + RX / 2);
      g.prism([[0.07, -0.85], [0.25, -0.68], [0.25, -0.6], [0.07, -0.55]], -0.007, 0.007, C.steel, m);
      g.prism([[0.07, 0.75], [0.33, 1.02], [0.33, 1.22], [0.07, 1.22]], -0.008, 0.008, C.steel, m);
    }
    return g.build(false);
  }
  function bombGeo() {
    const g = new GeoBuilder(true);
    g.loft([{ z: -1.05, rx: 0.02, ry: 0.02 }, { z: -0.85, rx: 0.12, ry: 0.12 }, { z: -0.45, rx: 0.2, ry: 0.2 }, { z: 0.3, rx: 0.2, ry: 0.2 }, { z: 0.85, rx: 0.1, ry: 0.1 }, { z: 1.15, rx: 0.08, ry: 0.08 }], 12, C.olive);
    tube(g, 0, 0, -0.38, 0.204, 0.204, 0.08, 12, C.yellow);
    for (let k = 0; k < 4; k++) g.prism([[0.08, 0.55], [0.27, 0.8], [0.27, 1.18], [0.08, 1.18]], -0.01, 0.01, C.olive, mat4(0, 0, 0, 0, 0, k * RX + RX / 2));
    return g.build(true);
  }
  function podGeo() {
    const g = new GeoBuilder(true);
    for (const p of ST_POD) {
      tube(g, p[0], p[1], p[2], 0.24, 0.24, 1.9, 14, C.olive);
      tube(g, p[0], p[1], p[2] - 1.0, 0.21, 0.24, 0.12, 14, C.dark); tube(g, p[0], p[1], p[2] + 1.05, 0.24, 0.17, 0.22, 14, C.dark);
      tube(g, p[0], p[1], p[2] - 0.55, 0.245, 0.245, 0.08, 14, C.yellow);
      disc(g, p[0], p[1], p[2] - 1.055, 0.21, C.metal2);
      for (let k = 0; k < 7; k++) { const a = k / 6 * TAU, r = k === 6 ? 0 : 0.135; disc(g, p[0] + r * Math.cos(a), p[1] + r * Math.sin(a), p[2] - 1.062, 0.045, C.black); }
    }
    return g.build(false);
  }

  /* ---------------- boya ---------------- */
  function paint() {
    const S = J.S, K = J.K, Q = Gfx.small ? 0.5 : 1, cv = makeCanvas(S * Q, S * Q), g = cv.getContext('2d'), rng = new RNG(4107); if (Q < 1) { const st = g.setTransform; g.setTransform = (a, b, c, d, e, f) => st.call(g, a * Q, b * Q, c * Q, d * Q, e * Q, f * Q); g.setTransform(1, 0, 0, 1, 0, 0); }
    const P = { a: '#74818f', b: '#4b5764', c: '#8f9ba7', belly: '#aeb7bf', dome: '#3b424b', yel: '#ffc914', blk: '#14161a', wht: '#eceeed', red: '#c8352a' };
    const FNT = '"Big Shoulders Stencil", "Arial Narrow", Impact, sans-serif';
    g.fillStyle = P.a; g.fillRect(0, 0, S, S);
    const region = (x, y, w, h, set, fn) => { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect(x, y, w, h); g.clip(); set(); fn(); g.restore(); };
    const poly = (pts, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = c; g.fill(); };
    const path = (pts, w, c) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.lineWidth = w; g.strokeStyle = c; g.stroke(); };
    /* panel çizgisi: koyu derz + yanında ince ışık çizgisi */
    const seam = (pts, w) => { g.save(); g.translate(0.014, 0.014); path(pts, 0.014, 'rgba(255,255,255,0.16)'); g.restore(); path(pts, w || 0.024, 'rgba(10,14,20,0.5)'); };
    const hatch = (x, y, w, h, tone) => { if (tone) { g.fillStyle = tone; g.fillRect(x, y, w, h); } seam([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], 0.018); };
    const rivets = (a, b) => { g.save(); g.setLineDash([0.018, 0.07]); path([a, b], 0.02, 'rgba(8,12,18,0.4)'); g.restore(); };
    const grime = (n, x0, y0, w, h, along) => { for (let i = 0; i < n; i++) { const l = rng.range(0.25, 1.3), t = rng.range(0.01, 0.05), x = x0 + rng.next() * w, y = y0 + rng.next() * h; g.fillStyle = rng.chance(0.65) ? 'rgba(12,14,18,' + rng.range(0.03, 0.1) + ')' : 'rgba(255,255,255,' + rng.range(0.02, 0.07) + ')'; if (along) g.fillRect(x, y, l, t); else g.fillRect(x, y, t, l); } };
    const emblem = (x, y, r, flipY) => {
      g.save(); g.translate(x, y); if (flipY) g.scale(1, -1);
      g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = P.blk; g.fill();
      g.beginPath(); g.arc(0, 0, r * 0.9, 0, TAU); g.lineWidth = r * 0.11; g.strokeStyle = P.yel; g.stroke();
      const q = r * 0.62;                                          // alçalan kanat işareti
      poly([[0, -q], [q * 0.26, -q * 0.1], [q * 1.02, q * 0.42], [q * 0.98, q * 0.66], [q * 0.22, q * 0.42], [q * 0.13, q * 0.86], [-q * 0.13, q * 0.86], [-q * 0.22, q * 0.42], [-q * 0.98, q * 0.66], [-q * 1.02, q * 0.42], [-q * 0.26, -q * 0.1]], P.yel);
      g.restore();
    };
    const text = (s, x, y, h, c, stroke) => { g.font = '900 ' + h + 'px ' + FNT; g.textAlign = 'center'; g.textBaseline = 'middle'; if (stroke) { g.lineWidth = stroke; g.strokeStyle = P.blk; g.lineJoin = 'round'; g.strokeText(s, x, y); } g.fillStyle = c; g.fillText(s, x, y); };
    /* metre cinsinden küçük punto sorun çıkarmasın diye yazılar 100 kat büyük çizilip küçültülür */
    const label = (s, x, y, h, c, stroke, flipX, flipY) => { g.save(); g.translate(x, y); g.scale((flipX ? -1 : 1) / 100, (flipY ? -1 : 1) / 100); text(s, 0, 0, h * 100, c, stroke ? stroke * 100 : 0); g.restore(); };
    const le = (s) => wingSec(s).le, te = (s) => wingSec(s).te, ch = (s, c) => lerp(le(s), te(s), c);

    /* üst görünüş: çizim düzlemi x = sağ, y = arka (+Z) */
    region(0, 0, 1682, J.BOT, () => g.setTransform(0, K, K, 0, J.Z0 * K, J.X0 * K), () => {
      for (const s of [-1, 1]) {
        const m = (a) => a.map(p => [p[0] * s, p[1]]);
        poly(m([[0.2, -5.4], [1.0, -3.4], [2.6, -0.2], [1.7, 1.6], [0.9, 0.4], [0.3, 1.8], [0, 0.6], [0, -5.4]]), P.b);
        poly(m([[3.1, 0.2], [5.6, 2.6], [5.6, 3.4], [4.0, 2.2], [3.3, 4.4], [2.0, 4.6], [2.7, 2.6]]), P.b);
        poly(m([[0.5, 3.2], [1.5, 2.8], [1.6, 5.2], [0.9, 6.4], [0, 5.2], [0, 4.0]]), P.b);
        poly(m([[1.0, 5.6], [2.2, 5.9], [3.7, 7.6], [3.7, 8.3], [2.4, 7.3], [1.1, 7.6]]), P.b);
        poly(m([[1.7, -1.4], [2.3, -0.8], [2.9, 0.9], [2.3, 1.2]]), P.c);
      }
      poly([[-0.8, -9], [0.8, -9], [0.8, -7.05], [0.3, -6.85], [-0.3, -6.85], [-0.8, -7.05]], P.dome);
      poly([[-0.2, -6.85], [0.2, -6.85], [0.35, -5.7], [-0.35, -5.7]], P.blk);
      g.beginPath(); g.ellipse(0, -4.15, 0.43, 1.85, 0, 0, TAU); g.fillStyle = P.blk; g.fill();
      /* sırt: koyu bant, sarı ince çizgiler */
      poly([[-0.17, -2.3], [0.17, -2.3], [0.1, 5.6], [-0.1, 5.6]], P.blk);
      for (const s of [-1, 1]) path([[s * 0.24, -2.2], [s * 0.15, 5.5]], 0.035, P.yel);
      /* gövde panelleri */
      for (const z of [-6.0, -2.15, -0.9, 0.35, 2.02, 3.3, 4.6, 5.6]) seam([[-1.4, z], [1.4, z]]);
      seam([[-0.9, -6.85], [0.9, -6.85]], 0.035);
      for (const s of [-1, 1]) {
        const m = (a) => a.map(p => [p[0] * s, p[1]]);
        seam(m([[0.52, -2.2], [0.62, 0.35], [0.66, 5.6]])); seam(m([[0.95, -3.6], [1.02, -0.9], [1.08, 4.6]]));
        rivets([s * 0.58, -2.0], [s * 0.7, 5.5]); rivets([s * 0.88, -2.8], [s * 0.98, 4.5]);
        hatch(s * 0.72 - 0.12, -1.7, 0.24, 0.5, 'rgba(255,255,255,0.06)'); hatch(s * 0.82 - 0.14, 0.75, 0.28, 0.75, 'rgba(0,0,0,0.12)'); hatch(s * 0.84 - 0.13, 2.45, 0.26, 0.5, 'rgba(255,255,255,0.07)'); hatch(s * 0.4 - 0.1, 3.6, 0.2, 0.6, 'rgba(0,0,0,0.1)');
        /* hava alığı üstü ızgara */
        g.fillStyle = 'rgba(8,10,14,0.75)'; for (let k = 0; k < 6; k++) g.fillRect(s * 1.2 - 0.14, -0.55 + k * 0.1, 0.28, 0.05);
        /* kanat: açık renk hücum kenarı, panel çizgileri, sarı bant */
        poly(m([[1.62, le(1.62) - 0.05], [5.5, le(5.5) - 0.05], [5.5, le(5.5) + 0.17], [1.62, le(1.62) + 0.24]]), '#a7b0b9');
        seam(m([[1.62, le(1.62) + 0.24], [5.5, le(5.5) + 0.17]]));
        poly(m([[4.78, le(4.78) - 0.1], [5.32, le(5.32) - 0.1], [5.32, te(5.32) + 0.1], [4.78, te(4.78) + 0.1]]), P.yel);
        for (const q of [4.76, 5.34]) path(m([[q, le(q) - 0.1], [q, te(q) + 0.1]]), 0.07, P.blk);
        for (const q of [2.02, 2.95, 3.9]) { seam(m([[q, le(q) + 0.22], [q, ch(q, 0.77)]])); rivets([s * (q + 0.07), le(q) + 0.35], [s * (q + 0.07), ch(q, 0.75)]); }
        for (const c of [0.3, 0.55]) seam(m([[1.2, ch(1.2, c)], [4.7, ch(4.7, c)]]));
        seam(m([[1.3, ch(1.3, 0.778)], [4.69, ch(4.69, 0.778)], [4.69, te(4.69) + 0.05]]), 0.05);
        seam(m([[1.31, ch(1.31, 0.778)], [1.31, te(1.31) + 0.05]]), 0.04);
        seam(m([[3.1, ch(3.1, 0.8)], [3.1, te(3.1)]]));
        hatch(s * 2.45 - 0.2, ch(2.45, 0.36), 0.4, 0.42, 'rgba(255,255,255,0.05)'); hatch(s * 3.4 - 0.16, ch(3.4, 0.36), 0.32, 0.36, 'rgba(0,0,0,0.1)');
        g.save(); g.setLineDash([0.13, 0.09]); path(m([[1.36, ch(1.36, 0.36)], [2.75, ch(2.75, 0.36)], [2.75, ch(2.75, 0.72)], [1.36, ch(1.36, 0.72)]]), 0.022, P.red); g.restore();
        label('BASMA', s * 2.4, ch(2.4, 0.86), 0.17, P.wht);
        /* yatay kuyruk */
        poly(m([[1.0, 4.95], [3.65, 7.1], [3.65, 7.24], [1.0, 5.13]]), '#a7b0b9');
        poly(m([[3.02, 6.5], [3.4, 6.8], [3.4, 8.3], [3.02, 8.3]]), P.yel); path(m([[3.0, 6.5], [3.0, 8.3]]), 0.06, P.blk); path(m([[3.42, 6.8], [3.42, 8.3]]), 0.06, P.blk);
        seam(m([[2.0, 5.9], [2.0, 7.8]])); seam(m([[1.2, 6.5], [3.0, 7.5]]));
      }
      emblem(-3.42, 1.72, 0.66); label('07', 3.42, 1.95, 1.35, P.wht, 0.07);
      grime(900, -5.6, -6.5, 11.2, 14);
      /* motor bölgesi: ısıdan kararmış çıplak metal */
      for (const s of [-1, 1]) { const h = g.createLinearGradient(0, 5.7, 0, 7.15); h.addColorStop(0, 'rgba(64,58,54,0)'); h.addColorStop(0.35, 'rgba(78,70,64,0.92)'); h.addColorStop(0.75, 'rgba(92,78,70,1)'); h.addColorStop(1, 'rgba(46,42,42,1)'); g.fillStyle = h; g.fillRect(s * 0.66 - 0.5, 5.7, 1.0, 1.5); for (const z of [6.2, 6.6, 6.95]) seam([[s * 0.66 - 0.5, z], [s * 0.66 + 0.5, z]]); }
    });

    /* alt görünüş (yarım): x = merkezden uzaklık */
    region(0, J.BOT, 1682, 620, () => g.setTransform(0, K, K, 0, J.Z0 * K, J.BOT), () => {
      g.fillStyle = P.belly; g.fillRect(0, -9, 6.3, 18);
      poly([[0, -9], [0.8, -9], [0.8, -7.05], [0, -6.85]], P.dome);
      for (const z of [-6.85, -5.6, -3.3, -1.8, -0.4, 1.0, 2.6, 4.2, 5.5]) seam([[0, z], [1.75, z]]);
      seam([[0.45, -5.6], [0.6, 5.5]]); seam([[1.05, -2.4], [1.12, 5.4]]);
      hatch(0.02, -5.5, 0.22, 1.7, 'rgba(255,255,255,0.12)'); hatch(0.86, 1.5, 0.62, 1.9, 'rgba(255,255,255,0.12)'); hatch(0.15, -0.1, 0.4, 0.8, 'rgba(0,0,0,0.06)');
      for (const q of [2.0, 2.95, 3.9, 4.7]) seam([[q, le(q)], [q, te(q)]]);
      for (const c of [0.14, 0.4, 0.62, 0.778]) seam([[1.4, ch(1.4, c)], [5.5, ch(5.5, c)]]);
      poly([[4.78, le(4.78) - 0.1], [5.32, le(5.32) - 0.1], [5.32, te(5.32) + 0.1], [4.78, te(4.78) + 0.1]], P.yel);
      for (const q of [4.76, 5.34]) path([[q, le(q) - 0.1], [q, te(q) + 0.1]], 0.07, P.blk);
      seam([[2.0, 5.9], [2.0, 7.8]]);
      grime(500, 0, -6.5, 5.6, 14);
      const h = g.createLinearGradient(0, 5.6, 0, 7.15); h.addColorStop(0, 'rgba(64,58,54,0)'); h.addColorStop(0.4, 'rgba(78,70,64,0.95)'); h.addColorStop(1, 'rgba(46,42,42,1)'); g.fillStyle = h; g.fillRect(0.1, 5.6, 1.15, 1.6);
    });

    /* yan görünüş: x = z, y yukarı */
    region(0, J.SIDE, 1682, 188, () => g.setTransform(K, 0, 0, -K, J.Z0 * K, J.SIDE + J.YT * K), () => {
      poly([[-9, -1], [9, -1], [9, -0.12], [4, -0.2], [1, -0.3], [-3, -0.2], [-7, -0.12], [-9, -0.1]], P.belly);
      poly([[-9, -1], [-7.05, -1], [-6.85, 0.2], [-7.05, 1.2], [-9, 1.2]], P.dome);
      poly([[-6.8, 0.0], [-2.5, 0.2], [-2.5, 0.27], [-6.8, 0.05]], P.yel); path([[-6.8, -0.02], [-2.5, 0.17]], 0.03, P.blk);
      for (const z of [-6.85, -5.6, -3.2, -2.15, -0.9, 0.35, 2.02, 3.3, 4.6, 5.6]) seam([[z, -1], [z, 1.2]]);
      seam([[-5.6, -0.2], [5.4, -0.25]]);
      hatch(-5.35, -0.3, 0.5, 0.32, 'rgba(255,255,255,0.08)'); hatch(-1.7, -0.45, 0.6, 0.5, 'rgba(0,0,0,0.07)'); hatch(0.7, -0.4, 0.9, 0.42, 'rgba(255,255,255,0.08)');
      poly([[-2.95, 0.02], [-2.62, 0.02], [-2.785, 0.3]], P.red); poly([[-2.86, 0.06], [-2.71, 0.06], [-2.785, 0.2]], P.wht);
      grime(260, -6.5, -0.7, 13, 1.6, true);
      const h = g.createLinearGradient(5.6, 0, 7.15, 0); h.addColorStop(0, 'rgba(64,58,54,0)'); h.addColorStop(0.4, 'rgba(78,70,64,0.95)'); h.addColorStop(1, 'rgba(46,42,42,1)'); g.fillStyle = h; g.fillRect(5.6, -1, 1.7, 2.2);
    });

    /* dikey kuyruk: 0 = sol dış, 1 = sağ dış (yazı aynalı), 2 = iç yüzler */
    for (let k = 0; k < 3; k++) region(J.FX - 2, k * J.FH, 368, J.FH, () => g.setTransform(J.FK, 0, 0, -J.FK, J.FX - J.FZ * J.FK, k * J.FH + J.FS * J.FK), () => {
      const F = (s, c) => { const q = finSec(s); return [lerp(q.le, q.te, c), s]; };
      g.fillStyle = P.b; g.fillRect(3, -0.4, 6, 4);
      poly([[3, -0.4], F(-0.3, 1.1), F(0.62, 1.1), F(0.42, -0.1)], P.a);
      poly([F(1.98, -0.1), F(2.3, 1.15), F(2.7, 1.15), F(2.7, -0.1)], P.yel); path([F(1.95, -0.1), F(2.27, 1.15)], 0.08, P.blk);
      poly([F(0.42, -0.1), F(0.62, 1.1), F(0.72, 1.1), F(0.52, -0.1)], P.yel);
      seam([F(0.28, 0.725), F(2.12, 0.725)], 0.05); seam([F(0.28, 0.725), F(0.28, 1.1)], 0.04); seam([F(2.12, 0.725), F(2.12, 1.1)], 0.04);
      seam([F(0, 0.3), F(2.0, 0.3)]); seam([F(0.95, 0), F(0.95, 0.72)]); seam([F(1.5, 0), F(1.5, 0.72)]);
      path([F(-0.2, 0.03), F(2.6, 0.03)], 0.07, '#a7b0b9');
      if (k < 2) label('07', F(1.32, 0.42)[0], 1.3, 0.78, P.wht, 0.05, k === 1, true);
      else { const e = F(1.3, 0.44); emblem(e[0], e[1], 0.36, true); }
      grime(120, 3.6, 0, 4, 2.6, true);
    });

    /* düz beyaz alan ve burun numaraları */
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#ffffff'; g.fillRect(1684, 800, 364, 190);
    for (let i = 0; i < 2; i++) {
      const d = DEC[i];
      g.save(); g.beginPath(); g.rect(d.x, d.y, 240, 130); g.clip();
      g.fillStyle = P.b; g.fillRect(d.x, d.y, 240, 130);
      g.translate(d.x + 120, d.y + 68); if (i === 1) g.scale(-1, 1);
      text('07', 0, 0, 118, P.yel, 8);
      g.restore();
    }
    return lastUse(canvasTexture(cv, true, false, Gfx.maxAniso()));
  }

  /* ---------------- parçaları bir araya getir ---------------- */
  let parts = null, tex = null, PIT = null;
  function build() {
    if (parts) return parts;
    tex = paint();
    parts = {
      body: bodyGeo(), pit: PIT.build(false), canopy: canopyGeo(), nozzle: nozzleGeo(), flame: flameGeo(),
      flapL: flapPart(-1), flapR: flapPart(1), stabL: stabPart(-1), stabR: stabPart(1), rudL: rudderPart(-1), rudR: rudderPart(1), brake: brakePart(),
      gearN: noseGear(), gearL: mainGear(-1), gearR: mainGear(1), missile: missileGeo(), bomb: bombGeo(), pod: podGeo()
    };
    return parts;
  }

  /* Pistin kenarında duran uçaklar için bütün parçaları tek geometride toplar (iniş takımı açık) */
  function parkedGeo(fly) {
    const p = build(), g = new GeoBuilder(true);
    const put = (geo, x, y, z) => {
      const base = g.n, a = geo.attributes, ix = geo.index;
      for (let i = 0; i < a.position.count; i++) g.vert(a.position.getX(i) + x, a.position.getY(i) + y, a.position.getZ(i) + z, a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i), a.uv.getX(i), a.uv.getY(i), a.color.getX(i), a.color.getY(i), a.color.getZ(i), 0);
      for (let i = 0; i < ix.count; i += 3) g.tri(base + ix.getX(i), base + ix.getX(i + 1), base + ix.getX(i + 2));
    };
    put(p.body, 0, 0, 0); put(p.pit, 0, 0, 0); put(p.nozzle, 0, 0, 0);
    for (const k of ['flapL', 'flapR', 'stabL', 'stabR', 'rudL', 'rudR', 'brake']) put(p[k].geo, p[k].pivot[0], p[k].pivot[1], p[k].pivot[2]);
    if (!fly) { put(p.gearN, NOSE[0], NOSE[1], NOSE[2]); put(p.gearL, -MAIN[0], MAIN[1], MAIN[2]); put(p.gearR, MAIN[0], MAIN[1], MAIN[2]); }
    /* kanopi: dokunun koyu tonunda, saydam değil */
    const c0 = g.n; put(p.canopy, 0, 0, 0);
    for (let i = c0; i < g.n; i++) { g.uv[i * 2] = UW[0]; g.uv[i * 2 + 1] = UW[1]; g.col[i * 3] = 0.03; g.col[i * 3 + 1] = 0.05; g.col[i * 3 + 2] = 0.07; }
    return g.build(false);
  }

  /* cut: iç kamerada kokpit çukurunun üstündeki gövde kabuğu çizilmez */
  function skin(glow, cut) {
    const o = { env: true, glow: glow === undefined ? 1 : glow }, u = { value: 0 }, L = cut ? Object.assign({ uPaint: { value: new THREE.Color(0x74818f) }, uCamA: { value: new THREE.Color(0x4b5764) }, uCamB: { value: new THREE.Color(0x8f9ba7) } }, Wrap.patUniforms()) : null;
    if (cut) { o.key = 'jetcut'; o.hook = (sh) => { sh.uniforms.uPit = u; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP; uniform float uPit;').replace('#include <color_fragment>', 'if (uPit > 0.5 && abs(vLP.x) < 0.45 && vLP.z > -5.25 && vLP.z < -2.7 && vLP.y > 0.0 && vLP.y < topPit(vLP.z)) discard;\nif (uPit > 0.5 && abs(vLP.x) < 0.66 && vLP.z > -5.95 && vLP.z < -2.94 && vLP.y > mix(0.50, 0.78, clamp((vLP.z + 5.95) / 3.0, 0.0, 1.0))) discard;\n#include <color_fragment>').replace('void main() {', 'float topPit(float z) { return mix(0.60, 0.80, clamp((z + 5.25) / 2.4, 0.0, 1.0)); }\nvoid main() {');
      /* desen boyanın gri tonlarına giydirilir; panel çizgileri, perçinler, sarı bantlar ve numaralar altında kalmaz */
      Object.assign(sh.uniforms, L); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaint, uCamA, uCamB;\n' + Wrap.PAT).replace('#include <color_fragment>', `#include <color_fragment>
        vec3 pdx = dFdx(vLP) * uPat.x, pdy = dFdy(vLP) * uPat.x; float jM = 0.0; if (uPat.y > 0.3) { vec3 jd = diffuseColor.rgb; float jl = dot(jd, vec3(0.28, 0.52, 0.2)), jx = max(jd.r, max(jd.g, jd.b)), jc = (jx - min(jd.r, min(jd.g, jd.b))) / max(jx, 1e-4); jM = step(jc, 0.62) * smoothstep(0.018, 0.05, jl) * (1.0 - smoothstep(0.56, 0.7, jl)) * step(jd.r, jd.b * 1.12);
          vec3 jp = uPaint; if (uPat.y > 0.5) { vec3 pt = patAt(vLP * uPat.x, pdx, pdy); patK = pt.b * uPat.z * jM; jp = mix(mix(uPaint, uCamA, pt.r), uCamB, pt.g); } diffuseColor.rgb = mix(jd, jp * clamp(pow(jl / 0.21, 0.5), 0.3, 1.45), jM); }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uCamC * patK;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (jM > 0.5 && uPatF.x >= 0.0) roughnessFactor = uPatF.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nif (jM > 0.5 && uPatF.x >= 0.0) metalnessFactor = uPatF.y;'); }; }
    const m = Gfx.std({ map: tex, vertexColors: true, roughness: 0.46, metalness: 0.3 }, o); m.userData.uPit = u; if (L) m.userData.L = L; return m;
  }

  function make() {
    const p = build(), root = new THREE.Group();
    const mat = skin(1, true), hotMat = Gfx.std({ vertexColors: true, roughness: 0.5, metalness: 0.7 }, { env: true, glow: 1 });
    const glassMat = Gfx.std({ color: 0x1a2a38, roughness: 0.04, metalness: 0.85, transparent: true, opacity: 0.46, depthWrite: false }, { env: true });
    const flameMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1, 1, 1), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const mesh = (geo, m, cast) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast !== false; o.receiveShadow = false; root.add(o); return o; };
    const u = { bodyMat: mat, hotMat, glassMat, flameMat, body: mesh(p.body, mat), pit: mesh(p.pit, mat), nozzle: mesh(p.nozzle, hotMat), glass: mesh(p.canopy, glassMat, false), move: {}, gear: {} };
    u.glass.renderOrder = 5;
    for (const k of ['flapL', 'flapR', 'stabL', 'stabR', 'rudL', 'rudR', 'brake']) { const o = mesh(p[k].geo, mat); o.position.set(p[k].pivot[0], p[k].pivot[1], p[k].pivot[2]); u.move[k] = { o, axis: p[k].axis }; }
    const gear = (k, geo, x, y, z) => { const o = mesh(geo, mat); o.position.set(x, y, z); u.gear[k] = o; };
    gear('n', p.gearN, NOSE[0], NOSE[1], NOSE[2]); gear('l', p.gearL, -MAIN[0], MAIN[1], MAIN[2]); gear('r', p.gearR, MAIN[0], MAIN[1], MAIN[2]);
    u.flames = [-0.66, 0.66].map((x) => { const o = mesh(p.flame, flameMat, false); o.position.set(x, 0.1, 7.95); o.renderOrder = 19; return o; });
    const inst = (geo, st) => { const o = new THREE.InstancedMesh(geo, Models.mat, st.length); st.forEach((q, i) => o.setMatrixAt(i, mat4(q[0], q[1], q[2]))); o.castShadow = true; o.frustumCulled = false; o.count = 0; root.add(o); return o; };
    u.missiles = inst(p.missile, ST_MISSILE); u.bombs = inst(p.bomb, ST_BOMB);
    u.pods = mesh(p.pod, Models.mat); u.pods.visible = false;
    root.userData = u;
    return root;
  }

  const _q = new THREE.Quaternion();
  /* st: { pitch, roll, yaw: -1..1, flap, brake, gear: 0..1, boost: 0..1, time, ms, bm, rk, idle } */
  function pose(root, st) {
    const u = root.userData, set = (k, a) => { const m = u.move[k]; m.o.quaternion.setFromAxisAngle(m.axis, a); };
    /* menteşe eksenleri kökten uca bakar: sağda +açı arka kenarı aşağı indirir, solda yukarı */
    const f = st.flap * 0.5;
    set('flapR', f - st.roll * 0.38); set('flapL', -(f + st.roll * 0.38));
    set('stabR', -st.pitch * 0.3 - st.roll * 0.14); set('stabL', st.pitch * 0.3 - st.roll * 0.14);
    set('rudR', st.yaw * 0.4); set('rudL', st.yaw * 0.4);
    set('brake', -st.brake * 0.95);
    const on = st.gear > 0.02, k = 1 - smoothstep(0, 1, st.gear);
    u.gear.n.visible = u.gear.l.visible = u.gear.r.visible = on;
    if (on) { u.gear.n.rotation.x = k * 1.75; u.gear.l.rotation.x = u.gear.r.rotation.x = -k * 1.6; }
    const b = st.boost, fl = Math.max(0.02, (st.idle ? 0.25 : 0.9) + b * 6.2 + Math.sin(st.time * 61) * 0.16 * (0.3 + b)), w = 0.94 + b * 0.16;
    for (const o of u.flames) o.scale.set(w, w, fl);
    const h = (st.idle ? 0.14 : 0.34) + b * 0.42;
    u.flameMat.color.setRGB(h, h, h * 1.1);
    u.hotMat.userData.glowK.value = (st.idle ? 0.5 : 1.1) + b * 2.2;
    u.missiles.count = clamp(st.ms | 0, 0, ST_MISSILE.length); u.bombs.count = clamp(st.bm | 0, 0, ST_BOMB.length); u.pods.visible = !!st.rk;
  }

  return { build, make, pose, parkedGeo, flyGeo: () => parkedGeo(true), skin, GEAR_H, ST_MISSILE, ST_BOMB, ST_POD, get tex() { return tex; } };
})();
