'use strict';
/* Modeller: Sürü birimleri, yer hedefleri, mühimmat (oyuncu uçağı jet.js içinde). Hepsi kodla kurulur; ön = -Z, üst = +Y, sağ = +X */

const Models = (() => {
  let mat = null, ready = false;
  const { beam, tube, ball, disc, bx, fin } = Prim;
  const geo = {};
  const RX = Math.PI / 2;

  const C = {
    body: lin('#c9ced4'), bodyDark: lin('#59616b'), yellow: lin('#ffc914'), black: lin('#16181b'),
    swarm: lin('#3a3f47'), swarmLite: lin('#59606a'), swarmDark: lin('#23262c'),
    red: lin('#ff3020'), redPaint: lin('#c8352a'), orange: lin('#ff8a3a'), hot: lin('#ffb060'),
    white: lin('#eceeef'), steel: lin('#9aa1a9'), concrete: lin('#5d636b'), olive: lin('#5a6150'),
    navRed: lin('#ff2a2a'), navGreen: lin('#2aff6a'), warm: lin('#ffd9a0'), lamp: lin('#fff2cc'), tail: lin('#ff2a1a')
  };

  /* ---------------- Sürü birimleri ---------------- */
  /* Kapalı kesitli gövde: satır = [z, yarı genişlik, üst, alt, merkez y, köşelilik, renk?] */
  function hull(g, rows, col, seg, skip) {
    const n = seg || 20;
    g.patch(rows.map((r) => {
      const row = [];
      for (let k = 0; k <= n; k++) {
        const a = k / n * TAU, c = Math.cos(a), s = Math.sin(a), sp = (v) => Math.sign(v) * Math.pow(Math.abs(v), r[5]);
        row.push([(r[7] || 0) + r[1] * sp(c), r[4] + (s > 0 ? r[2] : r[3]) * sp(s), r[0], 0, 0, r[6] || col]);
      }
      return row;
    }), col, 0, skip);
  }
  /* Simetrik kanat: iki yana birden; colorAt verilirse açıklık boyunca dilim dilim boyar */
  function wings(g, secs, o) {
    for (const s of [-1, 1]) foil(g, secs, Object.assign({ at: (q, h, z) => [s * q, h, z], n: 5, flip: s < 0 }, o));
  }

  /* Sürü dronu: gövdesi kanada karışan insansız uçak, burun altında kırmızı gözlü algılayıcı küre */
  function droneGeo() {
    const g = new GeoBuilder(true);
    hull(g, [[-3.3, 0.03, 0.03, 0.03, 0.02, 1], [-3.0, 0.34, 0.2, 0.16, 0.03, 1.1], [-2.3, 0.66, 0.42, 0.3, 0.06, 1.1], [-1.2, 0.94, 0.58, 0.44, 0.08, 1.05, C.swarm],
      [0.2, 1.02, 0.6, 0.5, 0.08, 0.95], [1.5, 0.84, 0.5, 0.44, 0.1, 0.9, C.swarmDark], [2.5, 0.5, 0.38, 0.34, 0.12, 0.95, C.swarmDark], [2.85, 0.4, 0.33, 0.3, 0.12, 1, C.black]], C.swarm, 20);
    /* kanat: iç panel, orta panel, kırmızı bant, uç */
    const W = (s) => { const k = (s - 0.6) / 4.1; return { s, le: lerp(-1.5, 1.35, k), te: lerp(1.85, 2.15, k), t: lerp(0.24, 0.09, k), h: 0.06 + 0.05 * k }; };
    wings(g, [W(0.6), W(1.7)], { c: C.swarmLite, tip: false }); wings(g, [W(1.7), W(3.1)], { c: C.swarm, tip: false, c1: 0.74 });
    wings(g, [W(1.74), W(3.06)], { c: C.swarmDark, tip: true, root: true, c0: 0.755, n: 2 });
    wings(g, [W(3.1), W(3.7)], { c: C.redPaint, tip: false }); wings(g, [W(3.7), W(4.7)], { c: C.swarmLite });
    for (const s of [-1, 1]) {
      /* uç kanatçığı ve ışığı */
      foil(g, [{ s: -0.28, le: 1.3, te: 2.15, t: 0.08, h: 0 }, { s: 0.85, le: 1.85, te: 2.4, t: 0.05, h: 0 }], { at: (q, h, z) => [s * (4.7 + q * 0.18) + s * h, 0.11 + q, z], n: 4, c: C.swarmDark, flip: s > 0, root: true });
      ball(g, s * 4.74, 0.12, 1.32, 0.1, C.red, 5, 1, 1, 1.6, 6, 5);
      /* V kuyruk */
      const sn = Math.sin(0.62), cs = Math.cos(0.62);
      foil(g, [{ s: -0.1, le: 1.35, te: 2.7, t: 0.12, h: 0 }, { s: 0.9, le: 1.95, te: 2.85, t: 0.08, h: 0 }], { at: (q, h, z) => [s * (0.28 + q * sn + h * cs), 0.34 + q * cs - h * sn, z], n: 4, c: C.swarmLite, flip: s > 0, tip: false });
      foil(g, [{ s: 0.9, le: 1.95, te: 2.85, t: 0.08, h: 0 }, { s: 1.45, le: 2.28, te: 2.95, t: 0.05, h: 0 }], { at: (q, h, z) => [s * (0.28 + q * sn + h * cs), 0.34 + q * cs - h * sn, z], n: 4, c: C.redPaint, flip: s > 0 });
      /* yan hava delikleri, kanat altı küçük mühimmat */
      bx(g, s * 0.78, 0.12, -1.0, s * 1.0, 0.32, -0.55, C.black, 0, true);
      tube(g, s * 2.4, -0.2, 0.55, 0.09, 0.09, 1.5, 8, C.steel); tube(g, s * 2.4, -0.2, -0.32, 0.02, 0.09, 0.26, 8, C.redPaint);
      bx(g, s * 2.37, -0.16, 0.25, s * 2.43, 0.0, 0.95, C.swarmDark, 0, true);
      bx(g, s * 2.2, -0.215, 1.05, s * 2.6, -0.185, 1.3, C.steel, 0, true); bx(g, s * 2.385, -0.4, 1.05, s * 2.415, 0.0, 1.3, C.steel, 0, true);
    }
    /* sırt hava alığı */
    hull(g, [[-0.75, 0.3, 0.26, 0.1, 0.66, 0.6], [-0.2, 0.34, 0.27, 0.2, 0.62, 0.65], [1.0, 0.3, 0.2, 0.2, 0.5, 0.8], [2.0, 0.14, 0.08, 0.1, 0.42, 1]], C.swarmLite, 14);
    bx(g, -0.24, 0.6, -0.78, 0.24, 0.87, -0.74, C.black, 0, true);
    /* algılayıcı küre, göz, gövde altı kapak, antenler */
    ball(g, 0, -0.32, -2.1, 0.36, C.swarmDark, 0, 1, 1, 1, 14, 10); ball(g, 0, -0.36, -2.36, 0.19, C.red, 5.5, 1, 1, 1, 10, 8);
    ball(g, 0, 0.0, -3.05, 0.15, C.red, 4.5, 1.6, 0.7, 1, 8, 6);
    bx(g, -0.42, -0.5, -0.9, 0.42, -0.34, 1.0, C.swarmDark, 0, true); bx(g, -0.44, -0.46, -0.1, 0.44, -0.41, 0.05, C.redPaint, 0, true);
    beam(g, 0, 0.5, -1.4, 0, 1.05, -1.25, 0.04, C.black); beam(g, 0, -0.35, 1.5, 0, -0.75, 1.75, 0.05, C.black);
    /* egzoz */
    tube(g, 0, 0.12, 2.98, 0.4, 0.32, 0.4, 14, C.black, 0, true); disc(g, 0, 0.12, 2.9, 0.33, C.orange, 4, true);
    return g.build(false);
  }

  /* Sürü avcısı: keskin yanaklı gövde, kanard, kırık delta kanat, çift eğik kuyruk; pilotsuz, kırmızı göz yarığı */
  function fighterGeo() {
    const g = new GeoBuilder(true);
    hull(g, [[-7.8, 0.02, 0.02, 0.02, -0.08, 1], [-7.0, 0.3, 0.16, 0.15, -0.06, 1.2], [-5.6, 0.66, 0.38, 0.32, 0.0, 1.25], [-4.0, 0.94, 0.58, 0.44, 0.05, 1.2, C.swarmDark], [-2.0, 1.12, 0.66, 0.52, 0.08, 1.05, C.swarmDark],
      [0.2, 1.26, 0.62, 0.56, 0.08, 0.9], [2.6, 1.26, 0.54, 0.54, 0.08, 0.8], [4.6, 1.02, 0.5, 0.5, 0.06, 0.85, C.swarmDark], [5.8, 0.76, 0.56, 0.56, 0.04, 1, C.black]], C.swarm, 24);
    /* burun halkası ve veri iğnesi */
    hull(g, [[-6.66, 0.4, 0.22, 0.2, -0.045, 1.2], [-6.45, 0.46, 0.255, 0.23, -0.035, 1.2]], C.redPaint, 24);
    beam(g, 0, -0.08, -8.7, 0, -0.08, -7.7, 0.045, C.steel);
    /* algılayıcı kamburu ve kırmızı göz yarığı */
    hull(g, [[-5.1, 0.04, 0.03, 0.1, 0.36, 1], [-4.4, 0.34, 0.3, 0.2, 0.46, 1], [-3.4, 0.44, 0.44, 0.2, 0.54, 1], [-1.8, 0.4, 0.4, 0.2, 0.56, 1], [0.8, 0.26, 0.24, 0.2, 0.54, 1], [3.6, 0.1, 0.08, 0.1, 0.5, 1]], C.black, 16);
    hull(g, [[-4.62, 0.3, 0.255, 0.1, 0.44, 1], [-4.3, 0.372, 0.345, 0.1, 0.475, 1], [-4.12, 0.396, 0.375, 0.1, 0.49, 1]], lin('#ff2a18'), 16);
    for (let i = g.n - 51; i < g.n; i++) g.glow[i] = 3.4;
    /* kanat: kırmızı hücum kenarı, iki tonlu paneller, ayrı kumanda yüzeyi */
    const S = [{ s: 0.9, le: -2.3, te: 4.7, t: 0.28, h: 0.08 }, { s: 2.6, le: 1.0, te: 4.6, t: 0.17, h: 0.02 }, { s: 4.5, le: 2.75, te: 4.6, t: 0.09, h: -0.06 }, { s: 5.5, le: 3.67, te: 4.6, t: 0.06, h: -0.1 }];
    wings(g, S.slice(0, 3), { c: C.redPaint, c1: 0.09, n: 3, tip: false });
    wings(g, S.slice(0, 2), { c: C.swarm, c0: 0.09, c1: 0.78, tip: false }); wings(g, S.slice(1, 3), { c: C.swarmLite, c0: 0.09, c1: 0.78, tip: false });
    wings(g, S.slice(0, 2).map((q, i) => Object.assign({}, q, { s: q.s + (i ? -0.03 : 0.42) })), { c: C.swarmDark, c0: 0.795, n: 2, root: true }); wings(g, S.slice(1, 3).map((q, i) => Object.assign({}, q, { s: q.s + (i ? -0.03 : 0.03) })), { c: C.swarmDark, c0: 0.795, n: 2, root: true });
    wings(g, S.slice(2, 4), { c: C.swarm });
    /* kanard */
    wings(g, [{ s: 0.8, le: -4.35, te: -2.95, t: 0.1, h: 0.16 }, { s: 1.9, le: -3.55, te: -2.8, t: 0.06, h: 0.26 }], { c: C.swarmLite, tip: false }); wings(g, [{ s: 1.9, le: -3.55, te: -2.8, t: 0.06, h: 0.26 }, { s: 2.35, le: -3.22, te: -2.74, t: 0.04, h: 0.3 }], { c: C.redPaint });
    for (const s of [-1, 1]) {
      /* gövde altı hava alığı */
      hull(g, [[-2.5, 0.42, 0.34, 0.36, -0.32, 0.45, 0, s * 0.92], [-1.0, 0.44, 0.36, 0.38, -0.32, 0.5, 0, s * 0.92], [1.6, 0.4, 0.34, 0.32, -0.26, 0.6, 0, s * 0.86], [3.6, 0.2, 0.2, 0.2, -0.16, 0.9, 0, s * 0.78]], C.swarmLite, 16);
      bx(g, s * 0.56, -0.62, -2.52, s * 1.28, -0.04, -2.46, C.black, 0, true);
      /* eğik dikey kuyruk */
      const sn = Math.sin(0.42), cs = Math.cos(0.42), F = (q) => { const k = q / 2.3; return { s: q, le: lerp(2.7, 4.7, k), te: lerp(5.6, 5.9, k), t: lerp(0.16, 0.06, k), h: 0 }; };
      const at = (q, h, z) => [s * (0.78 + q * sn + h * cs), 0.32 + q * cs - h * sn, z];
      foil(g, [F(-0.1), F(1.65)], { at, n: 5, c: C.swarm, flip: s > 0, tip: false }); foil(g, [F(1.65), F(2.3)], { at, n: 5, c: C.redPaint, flip: s > 0 });
      /* seyir ışıkları, kanat altı füze */
      bx(g, s * 5.42, -0.14, 3.6, s * 5.56, -0.04, 4.7, C.red, 3.2);
      bx(g, s * 3.22, -0.3, 2.3, s * 3.3, 0.0, 3.7, C.swarmDark, 0, true);
      tube(g, s * 3.26, -0.4, 2.7, 0.1, 0.1, 2.5, 8, C.steel); tube(g, s * 3.26, -0.4, 1.28, 0.02, 0.1, 0.36, 8, C.redPaint);
      for (const a of [Math.PI / 4, -Math.PI / 4]) g.prism([[-0.34, 3.4], [0.34, 3.4], [0.34, 3.85], [-0.34, 3.85]], -0.012, 0.012, C.steel, mat4(s * 3.26, -0.4, 0, 0, 0, a));
      /* gövde yanı panel ve namlu */
      tube(g, s * 1.06, 0.06, -2.7, 0.05, 0.07, 1.5, 8, C.black);
    }
    /* egzoz: yapraklı lüle */
    for (let k = 0; k < 14; k++) {
      const a0 = k / 14 * TAU, a1 = (k + 1) / 14 * TAU, q = (r, z, a) => [r * Math.cos(a), 0.04 + r * Math.sin(a), z, 0, 0];
      g.patch([[q(0.7, 5.6, a0), q(0.7, 5.6, a1)], [q(0.66, 6.1, a0), q(0.66, 6.1, a1)], [q(0.5, 6.8, a0), q(0.5, 6.8, a1)], [q(0.47, 6.75, a0), q(0.47, 6.75, a1)], [q(0.5, 6.2, a0), q(0.5, 6.2, a1)]], k % 2 ? C.black : C.swarmDark, 0);
    }
    disc(g, 0, 0.04, 6.25, 0.52, C.orange, 4.5, true); ball(g, 0, 0.04, 6.25, 0.14, C.black, 0, 1, 1, 1.8, 8, 6);
    return g.build(false);
  }

  function balloonGeo() {
    const g = new GeoBuilder(true);
    for (let i = 0; i < 8; i++) {
      g.add(new THREE.SphereGeometry(6, 3, 10, i * TAU / 8, TAU / 8), mat4(0, 0, 0, 0, 0, 0, 1, 1.12, 1), i % 2 ? C.white : C.redPaint);
    }
    bx(g, -0.9, -9.7, -0.9, 0.9, -8.3, 0.9, C.swarmDark, 0, true);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) beam(g, sx * 0.8, -8.3, sz * 0.8, sx * 2.6, -5.4, sz * 2.6, 0.12, C.swarmDark);
    ball(g, 0, -10.0, 0, 0.5, C.red, 4);
    return g.build(false);
  }

  function turretBaseGeo() {
    const g = new GeoBuilder(true);
    g.add(new THREE.CylinderGeometry(3.0, 3.5, 1.3, 8), mat4(0, 0.65, 0), C.concrete);
    g.add(new THREE.CylinderGeometry(1.5, 1.9, 1.2, 8), mat4(0, 1.9, 0), C.swarmDark);
    for (let i = 0; i < 4; i++) {
      const a = i * TAU / 4 + TAU / 8;
      bx(g, Math.cos(a) * 3.0 - 0.3, 1.3, Math.sin(a) * 3.0 - 0.3, Math.cos(a) * 3.0 + 0.3, 1.55, Math.sin(a) * 3.0 + 0.3, C.red, 2.5);
    }
    return g.build(false);
  }
  function turretHeadGeo() {
    const g = new GeoBuilder(true);
    ball(g, 0, 0.2, 0, 1.9, C.swarm, 0, 1, 0.82, 1.1, 12, 8);
    for (const s of [-1, 1]) {
      tube(g, s * 0.7, 0.35, -3.0, 0.2, 0.25, 4.4, 8, C.black);
      tube(g, s * 0.7, 0.35, -5.2, 0.3, 0.3, 0.5, 8, C.swarmDark);
      bx(g, s * 0.45, -0.1, -1.9, s * 0.95, 0.8, -0.6, C.swarmDark, 0, true);
    }
    ball(g, 0, 1.0, -1.3, 0.4, C.red, 4.5);
    return g.build(false);
  }

  function radarBaseGeo() {
    const g = new GeoBuilder(true);
    g.add(new THREE.CylinderGeometry(1.0, 1.9, 12, 8), mat4(0, 6, 0), C.white);
    g.add(new THREE.CylinderGeometry(1.36, 1.52, 1.7, 8), mat4(0, 8, 0), C.redPaint);
    g.add(new THREE.CylinderGeometry(3, 3, 0.5, 10), mat4(0, 12.25, 0), C.swarmDark);
    bx(g, -2.4, 0, -2.4, 2.4, 0.6, 2.4, C.concrete);
    return g.build(false);
  }
  function radarDishGeo() {
    const g = new GeoBuilder(true);
    g.add(new THREE.CylinderGeometry(0.4, 0.4, 1.6, 6), mat4(0, 0.8, 0), C.swarmDark);
    bx(g, -4.6, 1.6, -0.3, 4.6, 4.2, 0.3, C.steel, 0, true);
    bx(g, -4.4, 1.8, -0.36, 4.4, 4.0, -0.3, C.swarmDark);
    bx(g, -0.3, 1.2, 0.3, 0.3, 4.4, 1.2, C.swarmDark, 0, true);
    bx(g, -0.25, 2.6, -2.2, 0.25, 3.1, -0.3, C.swarmDark, 0, true);
    ball(g, 0, 4.7, 0, 0.4, C.red, 4.5);
    return g.build(false);
  }

  function antennaGeo() {
    const g = new GeoBuilder(true);
    const secs = 6, H = 42, w = (k) => lerp(3.0, 0.7, k / secs);
    const cor = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (let k = 0; k < secs; k++) {
      const y0 = k * H / secs, y1 = (k + 1) * H / secs, w0 = w(k), w1 = w(k + 1), col = k % 2 ? C.white : C.redPaint;
      for (let i = 0; i < 4; i++) {
        const a = cor[i], b = cor[(i + 1) % 4];
        beam(g, a[0] * w0, y0, a[1] * w0, a[0] * w1, y1, a[1] * w1, 0.34, col);
        beam(g, a[0] * w1, y1, a[1] * w1, b[0] * w1, y1, b[1] * w1, 0.2, col);
        beam(g, a[0] * w0, y0, a[1] * w0, b[0] * w1, y1, b[1] * w1, 0.16, col);
      }
    }
    bx(g, -0.16, H, -0.16, 0.16, H + 5, 0.16, C.white);
    ball(g, 0, H + 5.4, 0, 0.5, C.red, 4.5);
    ball(g, 1.9, 21, 1.9, 0.35, C.red, 3.5); ball(g, -1.9, 21, -1.9, 0.35, C.red, 3.5);
    for (const d of [[1, 30], [-1, 34]]) {
      g.add(new THREE.CylinderGeometry(1.2, 1.2, 0.6, 12), mat4(d[0] * 1.9, d[1], 0, 0, 0, RX), C.white);
    }
    bx(g, -3.6, 0, -3.6, 3.6, 0.5, 3.6, C.concrete);
    return g.build(false);
  }

  function tankGeo() {
    const g = new GeoBuilder(true);
    g.add(new THREE.CylinderGeometry(8, 8, 8.4, 24), mat4(0, 4.2, 0), C.white);
    g.add(new THREE.SphereGeometry(8, 24, 5, 0, TAU, 0, Math.PI / 2), mat4(0, 8.4, 0, 0, 0, 0, 1, 0.2, 1), C.white);
    g.add(new THREE.CylinderGeometry(8.07, 8.07, 1.3, 24, 1, true), mat4(0, 5.6, 0), C.redPaint);
    bx(g, 7.95, 0, -0.4, 8.3, 8.7, 0.4, C.swarmDark);
    beam(g, -8, 1.2, 2, -11, 1.2, 2, 0.5, C.steel); beam(g, -11, 0, 2, -11, 1.45, 2, 0.5, C.steel);
    ball(g, 0, 10.1, 0, 0.3, C.red, 3);
    return g.build(false);
  }

  function truckGeo() {
    const g = new GeoBuilder(true);
    bx(g, -1.35, 0.7, -4.4, 1.35, 3.1, -2.3, C.swarm, 0, true);
    bx(g, -1.2, 2.0, -4.46, 1.2, 2.9, -4.4, C.black);
    bx(g, -1.45, 0.9, -2.1, 1.45, 3.7, 4.4, C.olive, 0, true);
    bx(g, -1.47, 2.6, -2.0, 1.47, 2.9, 4.3, C.redPaint);
    for (const s of [-1, 1]) {
      for (const z of [-3.4, 1.4, 3.3]) bx(g, s * 1.0, 0, z - 0.55, s * 1.5, 1.1, z + 0.55, C.black);
      bx(g, s * 0.6, 1.1, -4.47, s * 1.15, 1.42, -4.4, C.lamp, 6);
      bx(g, s * 0.8, 1.2, 4.4, s * 1.3, 1.5, 4.46, C.tail, 4);
    }
    return g.build(false);
  }

  /* Sürü zırhlısı: alçak gövde, iki palet, ayrı dönen kule */
  function armorBaseGeo() {
    const g = new GeoBuilder(true), P = (pts, w, c) => { for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); g.quad(-w, a[1], a[0], -w, b[1], b[0], w, b[1], b[0], w, a[1], a[0], 0, dz / l, -dy / l, 0, 0, 1, 1, c[0], c[1], c[2], 0); } };
    P([[-3.9, 0.7], [-3.5, 1.05], [-2.2, 1.6], [3.0, 1.66], [3.7, 1.2]], 1.35, C.swarm); for (const s of [-1, 1]) { const X = s * 1.35, q = [[-3.9, 0.7], [-3.5, 1.05], [-2.2, 1.6], [3.0, 1.66], [3.7, 1.2]]; for (let i = 0; i < 4; i++) { const a = q[i], b = q[i + 1]; if (s > 0) g.quad(X, 0.45, a[0], X, a[1], a[0], X, b[1], b[0], X, 0.45, b[0], 1, 0, 0, 0, 0, 1, 1, C.swarm[0], C.swarm[1], C.swarm[2], 0); else g.quad(X, 0.45, b[0], X, b[1], b[0], X, a[1], a[0], X, 0.45, a[0], -1, 0, 0, 0, 0, 1, 1, C.swarm[0], C.swarm[1], C.swarm[2], 0); }
      g.prism([[s * 1.25, -3.5], [s * 1.95, -3.5], [s * 1.95, 3.5], [s * 1.25, 3.5]].slice(0).sort((a, b) => 0), 1.02, 1.14, C.swarmLite); for (const z of [-2.9, -1.75, -0.6, 0.55, 1.7, 2.85]) { g.add(new THREE.CylinderGeometry(0.46, 0.46, 0.5, 14), mat4(s * 1.62, 0.5, z, 0, 0, RX), C.swarmDark); g.add(new THREE.CylinderGeometry(0.2, 0.2, 0.54, 10), mat4(s * 1.62, 0.5, z, 0, 0, RX), C.steel); }
      bx(g, s * 1.35, 0.0, -3.1, s * 1.9, 0.1, 3.0, C.black, 0, true); bx(g, s * 1.35, 0.92, -3.1, s * 1.9, 1.02, 3.0, C.black, 0, true); beam(g, s * 1.62, 0.05, 3.0, s * 1.62, 0.7, 3.6, 0.5, C.black); beam(g, s * 1.62, 0.05, -3.1, s * 1.62, 0.7, -3.6, 0.5, C.black);
      bx(g, s * 0.85, 1.05, -3.62, s * 1.2, 1.2, -3.35, C.red, 4, true); bx(g, s * 1.95, 0.5, -2.6, s * 1.99, 1.0, 2.6, C.redPaint, 0, true); }
    bx(g, -1.0, 1.66, 1.4, 1.0, 1.72, 2.8, C.black, 0, true); return g.build(false);
  }
  function armorHeadGeo() {
    const g = new GeoBuilder(true); g.prism([[-0.5, -1.5], [0.5, -1.5], [1.3, -0.4], [1.15, 1.5], [-1.15, 1.5], [-1.3, -0.4]], 0, 0.62, C.swarmLite); g.prism([[-0.4, -0.9], [0.4, -0.9], [0.85, 0], [0.75, 1.1], [-0.75, 1.1], [-0.85, 0]], 0.62, 0.85, C.swarm); tube(g, 0, 0.34, -3.2, 0.1, 0.15, 3.6, 12, C.black); tube(g, 0, 0.34, -5.1, 0.17, 0.17, 0.4, 12, C.swarmDark); bx(g, -0.3, 0.1, -1.9, 0.3, 0.58, -1.2, C.swarmDark, 0, true); ball(g, 0.55, 1.0, -0.2, 0.22, C.red, 5); bx(g, -1.17, 0.2, 1.0, 1.17, 0.35, 1.53, C.redPaint, 0, true); beam(g, -0.7, 0.85, 0.9, -0.8, 2.5, 1.0, 0.03, C.black); return g.build(false);
  }
  /* Sürü hücumbotu */
  function gunboatGeo() {
    const g = new GeoBuilder(true), R = []; for (const [z, w, k, d] of [[-9, 0.08, -0.1, 2.6], [-7.6, 0.9, -0.55, 2.3], [-5, 1.75, -0.8, 1.95], [-1, 2.25, -0.85, 1.65], [4, 2.3, -0.75, 1.5], [8, 2.1, -0.6, 1.45]]) R.push([z, w, k, d]);
    const S = (a, b) => { for (const s of [-1, 1]) { const A = [[0, a[2]], [s * a[1] * 0.75, a[2] + 0.55], [s * a[1], a[3]]], B = [[0, b[2]], [s * b[1] * 0.75, b[2] + 0.55], [s * b[1], b[3]]]; for (let i = 0; i < 2; i++) { const p = [A[i][0], A[i][1], a[0]], q = [A[i + 1][0], A[i + 1][1], a[0]], r = [B[i + 1][0], B[i + 1][1], b[0]], t = [B[i][0], B[i][1], b[0]]; const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = t[0] - p[0], vy = t[1] - p[1], vz = t[2] - p[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, f = s > 0 ? 1 : -1; nx *= f / l; ny *= f / l; nz *= f / l; const c = i ? C.swarmLite : C.redPaint; if (s > 0) g.quad(...p, ...q, ...r, ...t, nx, ny, nz, 0, 0, 1, 1, c[0], c[1], c[2], 0); else g.quad(...t, ...r, ...q, ...p, nx, ny, nz, 0, 0, 1, 1, c[0], c[1], c[2], 0); } }
      g.quad(-a[1], a[3], a[0], -b[1], b[3], b[0], b[1], b[3], b[0], a[1], a[3], a[0], 0, 1, 0, 0, 0, 1, 1, C.swarmDark[0], C.swarmDark[1], C.swarmDark[2], 0); };
    for (let i = 0; i < R.length - 1; i++) S(R[i], R[i + 1]); bx(g, -2.1, -0.6, 7.98, 2.1, 1.45, 8.06, C.swarm, 0, true); g.prism([[-1.3, -1.6], [1.3, -1.6], [1.6, 0], [1.6, 3.4], [-1.6, 3.4], [-1.6, 0]], 1.5, 3.0, C.swarm); g.prism([[-1.0, -0.6], [1.0, -0.6], [1.25, 0.4], [1.25, 2.4], [-1.25, 2.4], [-1.25, 0.4]], 3.0, 4.2, C.swarmLite); bx(g, -1.05, 3.4, -0.66, 1.05, 3.9, -0.5, C.red, 2.2, true); beam(g, 0, 4.2, 1.6, 0, 7.4, 2.0, 0.16, C.steel); bx(g, -0.9, 6.0, 1.7, 0.9, 6.3, 1.95, C.steel, 0, true); ball(g, 0, 7.6, 2.0, 0.22, C.red, 5); for (const s of [-1, 1]) { tube(g, s * 1.7, 2.0, 5.2, 0.32, 0.32, 3.4, 12, C.swarmLite); tube(g, s * 1.7, 2.0, 3.4, 0.24, 0.32, 0.4, 12, C.redPaint); beam(g, s * 2.2, 1.6, 4.0, s * 2.1, 2.4, 4.0, 0.06, C.steel); beam(g, s * 1.7, 1.95, -5.0, s * 0.3, 2.75, -8.6, 0.05, C.steel); } return g.build(false);
  }
  function ordGeo() {
    const g = new GeoBuilder(true);
    tube(g, 0, 0, 0, 0.16, 0.16, 2.0, 8, C.white);
    g.add(new THREE.ConeGeometry(0.16, 0.6, 8), mat4(0, 0, -1.3, -RX, 0, 0), C.steel);
    bx(g, -0.5, -0.03, 0.5, 0.5, 0.03, 1.0, C.steel, 0, true);
    bx(g, -0.03, -0.5, 0.5, 0.03, 0.5, 1.0, C.steel, 0, true);
    disc(g, 0, 0, 1.01, 0.15, C.hot, 4, true);
    return g.build(false);
  }

  /* ---------------- Zeplin ---------------- */
  const BOSS_PODS = [[0, -21.2, -9], [0, -21.2, 9], [-12.2, -10.5, -30], [12.2, -10.5, -30], [0, -13.6, 38]];
  function bossGeo() {
    const g = new GeoBuilder(true);
    const R = (z) => 15.2 * Math.pow(Math.max(0, 1 - (z / 66.5) * (z / 66.5)), 0.55) + 0.05;
    const zs = [[-66.5, 0], [-66, 0], [-63, 0], [-58, 0], [-50, 0], [-40, 0], [-28, 0], [-27.99, 1], [-24, 1], [-23.99, 0], [-10, 0], [6, 0], [20, 0], [30, 0],
      [30.01, 1], [33, 1], [33.01, 0], [44, 0], [54, 0], [61, 0], [65.6, 0], [66.5, 0]];
    g.loft(zs.map(p => ({ z: p[0], rx: R(p[0]), ry: R(p[0]), c: p[1] ? C.redPaint : C.swarm })), 18, C.swarm);
    const finPts = [[0, 38], [12, 52], [12, 62], [0, 60]];
    for (let i = 0; i < 4; i++) g.prism(finPts, -0.5, 0.5, C.swarmDark, mat4(0, 0, 0, 0, 0, i * Math.PI / 2 + Math.PI / 4));
    bx(g, -3.2, -19.8, -14, 3.2, -14.2, 14, C.swarmDark, 0, true);
    bx(g, -3.26, -17.8, -12, 3.26, -17.0, 12, C.warm, 1.6);
    for (const s of [-1, 1]) for (const z of [-8, 24]) {
      tube(g, s * 17.5, -6, z, 2.0, 1.6, 6.5, 10, C.swarmDark);
      beam(g, s * 13, -5, z, s * 17.5, -6, z, 0.7, C.swarmDark);
      disc(g, s * 17.5, -6, z + 3.27, 1.5, C.orange, 3.5, true);
    }
    for (const z of [-34, 0, 36]) ball(g, 0, R(z) + 0.3, z, 0.7, C.red, 4.5);
    for (const p of BOSS_PODS) bx(g, p[0] - 0.4, p[1] + 1.2, p[2] - 0.4, p[0] + 0.4, p[1] + 4.4, p[2] + 0.4, C.swarmDark);
    return g.build(true);
  }

  /* İşaret ışını: tabanda parlak, yukarı doğru sönen silindir */
  function beaconGeo() {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true);
    g.translate(0, 0.5, 0);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { const k = 1 - pos.getY(i); col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }

  /* ---------------- Çoklu çizim (instancing) ---------------- */
  class Batch {
    constructor(geometry, material, max, cast) {
      this.max = max; this.n = 0;
      this.mesh = new THREE.InstancedMesh(geometry, material, max);
      this.mesh.frustumCulled = false;
      this.mesh.castShadow = !!cast; this.mesh.receiveShadow = false;
      this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      this.mesh.count = 0;
    }
    begin() { this.n = 0; }
    /* konum, dördey (x,y,z,w), ölçek, renk çarpanı */
    put(px, py, pz, qx, qy, qz, qw, sx, sy, sz, r, g, b) {
      if (this.n >= this.max) return;
      const i = this.n++, m = this.mesh.instanceMatrix.array, o = i * 16;
      const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
      const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
      m[o] = (1 - (yy + zz)) * sx; m[o + 1] = (xy + wz) * sx; m[o + 2] = (xz - wy) * sx; m[o + 3] = 0;
      m[o + 4] = (xy - wz) * sy; m[o + 5] = (1 - (xx + zz)) * sy; m[o + 6] = (yz + wx) * sy; m[o + 7] = 0;
      m[o + 8] = (xz + wy) * sz; m[o + 9] = (yz - wx) * sz; m[o + 10] = (1 - (xx + yy)) * sz; m[o + 11] = 0;
      m[o + 12] = px; m[o + 13] = py; m[o + 14] = pz; m[o + 15] = 1;
      const c = this.mesh.instanceColor.array;
      c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b;
    }
    /* yalnızca Y ekseni etrafında dönen parçalar için kısa yol */
    putYaw(px, py, pz, yaw, s, r, g, b) {
      const h = yaw * 0.5;
      this.put(px, py, pz, 0, Math.sin(h), 0, Math.cos(h), s, s, s, r, g, b);
    }
    end() {
      this.mesh.count = this.n;
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  function build() {
    if (ready) return;
    mat = Gfx.glowMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3 }, 1, true);
    geo.drone = droneGeo();
    geo.fighter = fighterGeo();
    geo.balloon = balloonGeo();
    geo.turretBase = turretBaseGeo();
    geo.turretHead = turretHeadGeo();
    geo.radarBase = radarBaseGeo();
    geo.radarDish = radarDishGeo();
    geo.antenna = antennaGeo();
    geo.tank = tankGeo();
    geo.truck = truckGeo(); geo.armorBase = armorBaseGeo(); geo.armorHead = armorHeadGeo(); geo.gunboat = gunboatGeo();
    geo.ord = ordGeo();
    geo.boss = bossGeo();
    geo.beacon = beaconGeo();
    ready = true;
  }

  function makeBoss() {
    const m = Gfx.glowMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }, 1, true);
    const mesh = new THREE.Mesh(geo.boss, m);
    mesh.castShadow = true; mesh.frustumCulled = false;
    return mesh;
  }

  /* Gece sektöründe gövdeler tamamen kararmasın diye hafif dolgu ışığı */
  function setFill(f) { if (mat) mat.emissive.setRGB(f * 0.7, f * 0.75, f * 0.9); }

  return { build, geo, Batch, makeBoss, setFill, BOSS_PODS, get mat() { return mat; } };
})();
