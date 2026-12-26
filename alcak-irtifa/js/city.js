'use strict';
/* Şehir: yerleşim planı, binalar, sokaklar, nehir ve köprüler, liman, çarpışma ızgarası, yıkım */

const City = (() => {
  const N = CITY_N, PITCH = CITY_PITCH, HALF = CITY_HALF;
  const BAY = 3.2, FLOOR = 3.5, RH = 10, CURB = 0.15, EDGE = 16, E = HALF + EDGE;   // RH: asfaltın yarı genişliği; EDGE: kıyı şeridi (dış yol + gezinti yolu)
  const CH = 6;                                   // parça başına ada sayısı (4x4 parça)
  const T_STD = 0, T_PARK = 1, T_PLAZA = 2, T_IND = 3, T_RIVER = 4;
  const L = Mats.L;

  let group = null, rng = null, sector = null, preset = null, sectorIdx = -1;
  let mats = null, builders = null;
  let cellType = null, riverI = 8, rx0 = 0, rx1 = 0, rw0 = 0, rw1 = 0;
  let c1x = 0, c1z = 0, c2x = 0, c2z = 0;
  let dotsObj = null, dayObj = null, dotList = [], dayDots = [], dirty = false;
  let treeList = [], lampList = [], contList = [], balList = [], acList = [], furn = {}, lods = [], signals = null;
  const buildings = [], roofSites = [], parks = [], tankSites = [], openSites = [], piers = [], landmarks = [], parkSpots = [], smash = [];
  const collapsing = [];
  let plazaCells = [];

  /* çarpışma ızgarası */
  const GS = 60, GX0 = -HALF - 120, GZ0 = -HALF - 120;
  const GW = Math.ceil((2 * HALF + 240) / GS), GH = Math.ceil((BASE.iz1 + 200 - GZ0) / GS);   // güneyde üs adasını da kapsar
  let cells = [], heights = new Float32Array(GW * GH);
  let cX0 = [], cX1 = [], cY0 = [], cY1 = [], cZ0 = [], cZ1 = [], cB = [], cDead = []; const cRim = new Map(), edge = { x: 0, z: 0, nx: 0, nz: 0 };      // cRim: kutu → [çatı korkuluğunun boyu, duvardan taşması]
  const hit = { col: -1, t: 1, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, b: null };
  let stamp = 1;

  /* renk paletleri (doğrusal): kum, krem, gül kurusu, gri, soluk yeşil… */
  const TINT = {
    plaster: ['#e9dfc9', '#d9c7a3', '#cfa98a', '#e8e6df', '#c9d0cf', '#d8b9a6', '#bfc7b4', '#e3c98f', '#b9a58c', '#d6d2c8', '#c58f73', '#aebcc6', '#efe9dc', '#dcbfae'].map(lin),
    brick: ['#ffffff', '#e8d2c0', '#d8c4b8', '#f2dcc8', '#c9b0a4'].map(lin),
    stone: ['#ffffff', '#efe6d4', '#dfdcd3', '#cfc9bd', '#f4ead6'].map(lin),
    mosaic: ['#cfd8d6', '#b5c4c9', '#d9cdb4', '#c4b09a', '#a9b6a6', '#d3d3cf', '#b7a7b0'].map(lin),
    conc: ['#ffffff', '#e6e2da', '#d2d0ca', '#f0e8da'].map(lin),
    metal: ['#b8bec4', '#8f979e', '#d6d9db', '#a69f94', '#6f777e'].map(lin),
    corr: ['#b9c3c9', '#9fb3b0', '#c9b79a', '#8f9ca8', '#b07f6a', '#d0d2d0'].map(lin),
    glass: ['#cfd6da', '#aab4bb', '#e2e6e8'].map(lin)
  };
  const STY_TINT = ['glass', 'conc', 'brick', 'metal', 'plaster', 'corr', 'stone', 'stone', 'metal', 'plaster', 'brick', 'mosaic', 'stone', 'stone', 'metal', 'corr'];
  const PAL = {
    tree: ['#ffffff', '#e6f2d0', '#cfe0b0', '#f2ecc0', '#dcead8', '#f6e2b4'].map(lin),
    cont: ['#8e3527', '#264a78', '#2f6b47', '#b8742a', '#b9b6ae', '#54585d', '#6d2632', '#28707c'].map(lin),
    awn: ['#8c1f1b', '#1f5a3a', '#1d3d6e', '#c08a1e', '#4a4a4c', '#a8492a', '#6a7f3a'].map(lin),
    car: ['#dcdddb', '#c3c6c8', '#8d9196', '#3a3d41', '#16181a', '#7c1518', '#1c3a66', '#c9c2b2', '#2f5b4a', '#b06a1f'].map(lin)
  };
  const C = {
    ac: lin('#c9cbcc'), bulk: lin('#a7a49c'), wood: lin('#6a4e38'), mast: lin('#b9bcc0'), mastRed: lin('#b23a28'),
    concrete: lin('#b8b5ad'), dark: lin('#2c2f33'), pod: lin('#c4c7ca'), rail: lin('#9da1a5'), crane: lin('#c9821b'), white: lin('#dedfda'), deck: lin('#6f7478'),
    hullA: lin('#6d2722'), hullB: lin('#1f3049'), pole: lin('#34383c'), lamp: lin('#ffe0b0'), trunk: lin('#4d3d2e'), glassWarm: lin('#ffd9a0'), one: [1, 1, 1], kerb: lin('#e6e3dc'),
    panel: lin('#141c2c'), steel: lin('#8e949a'), tank: lin('#d9dbdc'), green: lin('#2f4a34'), yellow: lin('#d8a416')
  };
  const D_RED = [3.4, 0.25, 0.2], D_WARM = [2.6, 1.7, 0.9], D_WHITE = [2.0, 2.1, 2.4];

  let geoCyl = null, geoBox = null;
  const _bq = new THREE.Quaternion(), _bd = new THREE.Vector3(), _bz = new THREE.Vector3(0, 0, 1);
  const _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bs = new THREE.Vector3();

  /* Kurucular: fac = cephe, w = dünyaya oturan malzeme (gölge düşürür), gnd = zemin (gölge düşürmez), props = renkli küçük parçalar */
  const GLOWKEYS = { props: 1, det: 1, fac: 1, w: 1, wd: 1, gnd: 1 };
  /* Telefon: çatı ayrıntıları kurulmaz. Şehrin rastgele dizisi aynı kalsın diye çağrılar boş bir kurucuya gider */
  let thin = false; const none = () => {}, zero = () => 0, NUL = { n: 0, ni: 0, quad: none, box: none, top: none, sides: none, add: none, prism: none, tri: none, room: none, patch: zero, loft: zero, vert: zero };
  let fine = '';                                  // çatı donanımı gibi ayrıntılar 240 m'lik küçük parçalara ayrılır; uzakta çizilmez
  function gb(chunk, key) {
    if (key === 'sign' || key === 'decal') chunk = 'x';                          // birkaç yüz üçgen: şehrin tamamı tek çizim
    const k = (fine && (key === 'props' || key === 'det' || key === 'wd') ? fine : chunk) + '|' + key;
    let b = builders.get(k);
    if (!b) { b = new GeoBuilder(!!GLOWKEYS[key]); b.key = key; b.fine = fine && k.startsWith(fine); builders.set(k, b); }
    return b;
  }

  /* iki nokta arasında ince kiriş */
  function beam(pb, ax, ay, az, bx, by, bz, th, col, glow) {
    _bd.set(bx - ax, by - ay, bz - az);
    const len = _bd.length(); _bd.multiplyScalar(1 / len);
    _bq.setFromUnitVectors(_bz, _bd); _bp.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); _bs.set(th, th, len);
    pb.add(geoBox, _bm.compose(_bp, _bq, _bs), col, glow);
  }
  /* dikey silindir */
  const cylGeo = new Map();
  function cyl(pb, x, y0, z, r, h, col, glow, rTop, seg) {
    if (rTop !== undefined || seg) {                       // birim silindir saklanır, ölçeklenerek eklenir (normaller ölçekle birlikte doğru döner)
      const q = r > 0 ? Math.round((rTop === undefined ? r : rTop) / r * 1000) / 1000 : -1; if (q < 0) { pb.add(new THREE.CylinderGeometry(rTop, r, h, seg || 14, 1), mat4(x, y0 + h / 2, z), col, glow); return; }
      const k = q * 1e5 + (seg || 14); let g = cylGeo.get(k); if (!g) { g = new THREE.CylinderGeometry(q, 1, 1, seg || 14, 1); cylGeo.set(k, g); }
      _bq.identity(); _bp.set(x, y0 + h / 2, z); _bs.set(r, h, r); pb.add(g, _bm.compose(_bp, _bq, _bs), col, glow);
    } else { _bq.identity(); _bp.set(x, y0 + h / 2, z); _bs.set(r, h, r); pb.add(geoCyl, _bm.compose(_bp, _bq, _bs), col, glow); }
  }

  function addDot(b, x, y, z, c, s, period, phase) {
    dotList.push({ x, y, z, c, s, period: period || 0, phase: phase || 0 });
    if (b) b.dots.push(dotList.length - 1);
  }

  /* ---------------- çarpışma ---------------- */
  function cellI(x) { return clamp(Math.floor((x - GX0) / GS), 0, GW - 1); }
  function cellJ(z) { return clamp(Math.floor((z - GZ0) / GS), 0, GH - 1); }

  function addCollider(b, x0, y0, z0, x1, y1, z1) {
    const id = cX0.length;
    cX0.push(x0); cX1.push(x1); cY0.push(y0); cY1.push(y1); cZ0.push(z0); cZ1.push(z1); cB.push(b ? b.id : -1); cDead.push(0);
    const i0 = cellI(x0), i1 = cellI(x1), j0 = cellJ(z0), j1 = cellJ(z1);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cells[j * GW + i].push(id);
    if (b) b.cols.push(id);
    return id;
  }

  /* Doğru parçası ile en yakın çarpışma. Sonuç City.hit içinde; yoksa false */
  function segmentHit(ax, ay, az, bx, by, bz) {
    const i0 = cellI(Math.min(ax, bx)), i1 = cellI(Math.max(ax, bx)), j0 = cellJ(Math.min(az, bz)), j1 = cellJ(Math.max(az, bz));
    const dx = bx - ax, dy = by - ay, dz = bz - az;
    let best = 2, bc = -1, bAxis = -1, bSign = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const list = cells[j * GW + i];
      for (let n = 0; n < list.length; n++) {
        const c = list[n];
        if (cDead[c]) continue;
        let t0 = 0, t1 = 1, axis = -1, sgn = 0, a, b2, s;
        if (Math.abs(dx) < 1e-9) { if (ax < cX0[c] || ax > cX1[c]) continue; }
        else {
          a = (cX0[c] - ax) / dx; b2 = (cX1[c] - ax) / dx; s = -1;
          if (a > b2) { const q = a; a = b2; b2 = q; s = 1; }
          if (a > t0) { t0 = a; axis = 0; sgn = s; }
          if (b2 < t1) t1 = b2;
          if (t0 > t1) continue;
        }
        if (Math.abs(dy) < 1e-9) { if (ay < cY0[c] || ay > cY1[c]) continue; }
        else {
          a = (cY0[c] - ay) / dy; b2 = (cY1[c] - ay) / dy; s = -1;
          if (a > b2) { const q = a; a = b2; b2 = q; s = 1; }
          if (a > t0) { t0 = a; axis = 1; sgn = s; }
          if (b2 < t1) t1 = b2;
          if (t0 > t1) continue;
        }
        if (Math.abs(dz) < 1e-9) { if (az < cZ0[c] || az > cZ1[c]) continue; }
        else {
          a = (cZ0[c] - az) / dz; b2 = (cZ1[c] - az) / dz; s = -1;
          if (a > b2) { const q = a; a = b2; b2 = q; s = 1; }
          if (a > t0) { t0 = a; axis = 2; sgn = s; }
          if (b2 < t1) t1 = b2;
          if (t0 > t1) continue;
        }
        if (t0 < best) { best = t0; bc = c; bAxis = axis; bSign = sgn; }
      }
    }
    if (bc < 0) return false;
    hit.col = bc; hit.t = best;
    hit.x = ax + dx * best; hit.y = ay + dy * best; hit.z = az + dz * best;
    hit.nx = bAxis === 0 ? bSign : 0; hit.ny = bAxis === 1 ? bSign : (bAxis < 0 ? 1 : 0); hit.nz = bAxis === 2 ? bSign : 0;
    hit.b = cB[bc] >= 0 ? buildings[cB[bc]] : null;
    return true;
  }

  /* Küre bir çarpışma kutusuna değiyor mu? Döner: kutu indisi ya da -1 */
  function sphereHit(x, y, z, r) {
    const i0 = cellI(x - r), i1 = cellI(x + r), j0 = cellJ(z - r), j1 = cellJ(z + r), r2 = r * r;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const list = cells[j * GW + i];
      for (let n = 0; n < list.length; n++) {
        const c = list[n];
        if (cDead[c]) continue;
        const ex = x < cX0[c] ? cX0[c] - x : (x > cX1[c] ? x - cX1[c] : 0);
        const ey = y < cY0[c] ? cY0[c] - y : (y > cY1[c] ? y - cY1[c] : 0);
        const ez = z < cZ0[c] ? cZ0[c] - z : (z > cZ1[c] ? z - cZ1[c] : 0);
        if (ex * ex + ey * ey + ez * ez <= r2) { hit.col = c; hit.b = cB[c] >= 0 ? buildings[cB[c]] : null; return c; }
      }
    }
    return -1;
  }

  /* Patlama alanındaki her bina için bir kez fn(bina, etki 0..1) çağırır */
  function blast(x, y, z, R, fn) {
    stamp++;
    const i0 = cellI(x - R), i1 = cellI(x + R), j0 = cellJ(z - R), j1 = cellJ(z + R);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const list = cells[j * GW + i];
      for (let n = 0; n < list.length; n++) {
        const c = list[n];
        if (cDead[c] || cB[c] < 0) continue;
        const b = buildings[cB[c]];
        if (!b.alive || b._stamp === stamp) continue;
        const ex = x < cX0[c] ? cX0[c] - x : (x > cX1[c] ? x - cX1[c] : 0);
        const ey = y < cY0[c] ? cY0[c] - y : (y > cY1[c] ? y - cY1[c] : 0);
        const ez = z < cZ0[c] ? cZ0[c] - z : (z > cZ1[c] ? z - cZ1[c] : 0);
        const d = Math.sqrt(ex * ex + ey * ey + ez * ez);
        if (d < R) { b._stamp = stamp; fn(b, 1 - d / R); }
      }
    }
  }

  function computeHeights(i0, i1, j0, j1) {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const list = cells[j * GW + i];
      let m = 0;
      for (let n = 0; n < list.length; n++) { const c = list[n]; if (!cDead[c] && cY1[c] > m) m = cY1[c]; }
      heights[j * GW + i] = m;
    }
  }
  function roofAt(x, z) {
    const i = Math.floor((x - GX0) / GS), j = Math.floor((z - GZ0) / GS);
    if (i >= GW - 1 && extraLand) return Math.max(0, Terrain.top(x, z, 0)); if (i < 0 || j < 0 || i >= GW || j >= GH) return 0;
    return heights[j * GW + i];
  }
  function maxRoofAround(x, z, r) {
    const i0 = cellI(x - r), i1 = cellI(x + r), j0 = cellJ(z - r), j1 = cellJ(z + r);
    if (extraLand && x - r > E) return Math.max(0, Terrain.top(x, z, r)); let m = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= Math.min(i1, GW - 2); i++) if (heights[j * GW + i] > m) m = heights[j * GW + i];
    return m;
  }

  /* ---------------- zemin sorguları ---------------- */
  function onBridge(z) {
    const k = Math.round((z + HALF) / PITCH);
    return k >= 0 && k <= N && Math.abs(z - (-HALF + k * PITCH)) <= 13;
  }
  function inPier(x, z) { for (const p of piers) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return true; return false; }
  let extraLand = null;                           // terrain.js: şehrin dışındaki ada (x, z) → yükseklik ya da NaN
  function isLand(x, z, y) {
    if (x > -E && x < E && z > -E && z < E) return !(x > rw0 && x < rw1) || onBridge(z);
    if (inPier(x, z)) return true;
    return extraLand ? extraLand(x, z, y) > WATER_Y : false;
  }
  function groundY(x, z) {
    if (x > -E && x < E && z > -E && z < E) return !(x > rw0 && x < rw1) || onBridge(z) ? 0 : WATER_Y;
    if (inPier(x, z)) return 0;
    if (extraLand) { const h = extraLand(x, z); if (h > WATER_Y) return h; }
    return WATER_Y;
  }
  /* Tekerlek/ayak için zemin: kaldırım, köprü, çatı. y: sorulan noktanın yüksekliği (altındaki en yüksek yüzey döner) */
  function floorAt(x, z, y) {
    let g = WATER_Y; const yy = y === undefined ? 1e9 : y + 0.6;
    if (x > -E && x < E && z > -E && z < E) {
      const river = x > rw0 && x < rw1, br = river && onBridge(z);
      if (!river || (br && yy > -0.6)) {
        const dx = Math.abs(x - (Math.round((x + HALF) / PITCH) * PITCH - HALF)), dz = Math.abs(z - (Math.round((z + HALF) / PITCH) * PITCH - HALF));
        g = 0;
        if (br) { if (dz > RH) g = CURB; }
        else if (dx > RH && dz > RH) { const a = dx - RH, b = dz - RH; if (a >= 6 || b >= 6 || Math.hypot(6 - a, 6 - b) <= 6) g = CURB; }
      }
    } else if (inPier(x, z)) g = 0;
    else if (extraLand) { const h = extraLand(x, z, y); if (h > g) g = h; }
    if (y !== undefined) {                         // çatılar ve kutu üstleri
      const list = cells[cellJ(z) * GW + cellI(x)];
      if (x > GX0 && z > GZ0 && x < GX0 + GW * GS && z < GZ0 + GH * GS) for (let n = 0; n < list.length; n++) { const c = list[n]; if (!cDead[c] && x > cX0[c] && x < cX1[c] && z > cZ0[c] && z < cZ1[c] && cY1[c] <= yy && cY1[c] > g) g = cY1[c]; }
    }
    if (Wreck.any) { const h = Wreck.hump(x, z); if (h > g) g = h; }
    if (Ramps.any) { const h = Ramps.at(x, z, y); if (h > g) g = h; }
    return g;
  }

  /* Çatı korkuluğu: (x, z) çatının kenarına w metreden yakınsa üst yüksekliği (en çok y), değilse 0. edge: korkuluğun en yakın noktası ve dışa bakan yönü */
  function rim(x, z, y, w) {
    let t = 0; if (!(x > GX0 && z > GZ0 && x < GX0 + GW * GS && z < GZ0 + GH * GS)) return 0; const j1 = cellJ(z + 0.6), i1 = cellI(x + 0.6);
    for (let j = cellJ(z - 0.6); j <= j1; j++) for (let i = cellI(x - 0.6); i <= i1; i++) { const list = cells[j * GW + i]; if (!list) continue; for (let n = 0; n < list.length; n++) {
      const c = list[n], q = cRim.get(c); if (!q || cDead[c]) continue; const h = cY1[c] + q[0], o = q[1]; if (h > y || h <= t) continue; const a = x - cX0[c] + o, b = cX1[c] + o - x, d = z - cZ0[c] + o, e = cZ1[c] + o - z, m = Math.min(a, b, d, e); if (m < -0.08 || m > w) continue;
      t = h; edge.x = x; edge.z = z; edge.nx = edge.nz = 0; if (m === a) { edge.x = cX0[c] - o + 0.17; edge.nx = -1; } else if (m === b) { edge.x = cX1[c] + o - 0.17; edge.nx = 1; } else if (m === d) { edge.z = cZ0[c] - o + 0.17; edge.nz = -1; } else { edge.z = cZ1[c] + o - 0.17; edge.nz = 1; }
    } }
    return t;
  }

  /* ---------------- yerleşim ---------------- */
  function layout() {
    riverI = sector.river; rx0 = -HALF + riverI * PITCH; rx1 = rx0 + PITCH; rw0 = rx0 + EDGE; rw1 = rx1 - EDGE;
    c1x = -HALF + sector.core[0] * PITCH; c1z = -HALF + sector.core[1] * PITCH;
    c2x = -HALF + sector.core2[0] * PITCH; c2z = -HALF + sector.core2[1] * PITCH;
    cellType = new Uint8Array(N * N);
    const pi = clamp(Math.round(sector.core[0]) - 4, 1, N - 3), pj = clamp(Math.round(sector.core[1]) + 3, 1, N - HARBOR_ROWS - 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      let t = T_STD;
      if (i === riverI) t = T_RIVER;
      else if (j >= N - HARBOR_ROWS) t = T_IND;
      else if (i >= pi && i < pi + 2 && j >= pj && j < pj + 3) t = T_PARK;
      else if ((i === riverI - 1 || i === riverI + 1) && rng.chance(0.22)) t = T_PARK;
      else if (rng.chance(0.045)) t = T_PARK;
      cellType[j * N + i] = t;
    }
    plazaCells = [];
    const want = [
      [Math.floor(sector.core[0]), Math.floor(sector.core[1])],
      [Math.floor(sector.core[0]) + 2, Math.floor(sector.core[1]) - 2],
      [Math.floor(sector.core2[0]), Math.floor(sector.core2[1])]
    ];
    for (const w of want) {
      let i = clamp(w[0], 1, N - 2);
      const j = clamp(w[1], 1, N - HARBOR_ROWS - 1);
      if (i === riverI) i++;
      cellType[j * N + i] = T_PLAZA;
      plazaCells.push(j * N + i);
    }
  }

  function heightAt(x, z) {
    const d1 = Math.hypot(x - c1x, z - c1z), d2 = Math.hypot(x - c2x, z - c2z);
    const n = fbm2(x / 260 + 40, z / 260 + 40, sector.seed, 3);
    const h = 14 + 235 * Math.exp(-(d1 * d1) / (2 * 380 * 380)) + 125 * Math.exp(-(d2 * d2) / (2 * 300 * 300));
    return h * (0.5 + n * 1.05);
  }

  /* ---------------- zemin parçaları ---------------- */
  /* Yatay çokgen dörtgeni: köşe sırası ne olursa olsun yüzü yukarı bakar */
  function flat(b, ax, az, bx, bz, cx, cz, dx, dz, y, c, lay) {
    const ar = (bx - ax) * (cz - az) - (bz - az) * (cx - ax) + (cx - ax) * (dz - az) - (cz - az) * (dx - ax);
    if (ar > 0) b.quad(ax, y, az, dx, y, dz, cx, y, cz, bx, y, bz, 0, 1, 0, 0, 0, 0, 0, c[0], c[1], c[2], lay);
    else b.quad(ax, y, az, bx, y, bz, cx, y, cz, dx, y, dz, 0, 1, 0, 0, 0, 0, 0, c[0], c[1], c[2], lay);
  }
  function rect(b, x0, z0, x1, z1, y, c, lay) { b.top(x0, z0, x1, z1, y, 0, 0, 0, 0, c[0], c[1], c[2], lay); }
  function vwall(b, ax, az, bx, bz, y0, y1, c, lay) {                      // a→b yönünün sağına bakan dik yüz
    const l = Math.hypot(bx - ax, bz - az) || 1; b.quad(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az, -(bz - az) / l, 0, (bx - ax) / l, 0, 0, 0, 0, c[0], c[1], c[2], lay);
  }
  /* Yükseltilmiş ada: yuvarlak köşeli bordür + kaldırım halkası + iç zemin */
  function lot(chunk, lx, lz, inn, lay, tint) {
    const g = gb(chunk, 'gnd'), gd = gb(chunk, 'wd'), H = 50, R = 6, K = 5, k = C.kerb, sc = [[1, 1], [-1, 1], [-1, -1], [1, -1]], out = [], mid = [];
    for (let c = 0; c < 4; c++) for (let i = 0; i <= K; i++) { const a = (c + i / K) * Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a), ox = sc[c][0] * (H - R), oz = sc[c][1] * (H - R); out.push([lx + ox + ca * R, lz + oz + sa * R]); mid.push([lx + ox + ca * (R - 0.28), lz + oz + sa * (R - 0.28)]); }
    const n = out.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = out[i], b = out[j], c = mid[j], d = mid[i];
      vwall(gd, b[0], b[1], a[0], a[1], 0, CURB, k, L.CONCRETE); flat(gd, a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1], CURB, k, L.CONCRETE); flat(g, a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1], CURB - 0.05, k, L.CONCRETE);
      const q = Math.floor(i / (K + 1)), q2 = Math.floor(j / (K + 1)), ia = [lx + sc[q][0] * inn, lz + sc[q][1] * inn], ib = [lx + sc[q2][0] * inn, lz + sc[q2][1] * inn];
      flat(g, d[0], d[1], c[0], c[1], ib[0], ib[1], ia[0], ia[1], CURB, C.one, L.WALK);
    }
    for (let i = 0; i < n; i++) if (i % (K + 1) !== K) { const a = out[i], b = out[i + 1], q = Math.floor(i / (K + 1)), x = lx + sc[q][0] * H, z = lz + sc[q][1] * H; flat(g, x, z, a[0], a[1], b[0], b[1], x, z, 0, C.one, L.ROAD); }          // yuvarlak köşenin dışında kalan asfalt
    if (inn > 0.1 && lay !== undefined) rect(g, lx - inn, lz - inn, lx + inn, lz + inn, CURB, tint || C.one, lay);
  }
  function roadStrips(chunk, x0, z0, skipNS) {
    const g = gb(chunk, 'gnd'), x1 = x0 + PITCH, z1 = z0 + PITCH, o = C.one;
    if (!skipNS) { rect(g, x0, z0, x1, z0 + RH, 0, o, L.ROAD); rect(g, x0, z1 - RH, x1, z1, 0, o, L.ROAD); }
    const a = skipNS ? 0 : RH; rect(g, x0, z0 + a, x0 + RH, z1 - a, 0, o, L.ROAD); rect(g, x1 - RH, z0 + a, x1, z1 - a, 0, o, L.ROAD);
  }

  /* ---------------- bina parçaları ---------------- */
  function newB(chunk, kind) {
    const b = {
      id: buildings.length, chunk, kind: kind || 'Bina', alive: true, parts: [], cols: [], dots: [], attached: [], inst: [],
      x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, cx: 0, cz: 0, h: 0, area: 0, hp: 1, maxHp: 1, pts: 0, stage: 0, hq: false, tint: null, _stamp: 0
    };
    buildings.push(b);
    return b;
  }
  function ext(b, x0, z0, x1, z1, h, area) {
    if (x0 < b.x0) b.x0 = x0; if (x1 > b.x1) b.x1 = x1; if (z0 < b.z0) b.z0 = z0; if (z1 > b.z1) b.z1 = z1;
    if (h > b.h) b.h = h; if (area > b.area) b.area = area;
  }
  const mark = (b, key, fn) => { const g = gb(b.chunk, key), v0 = g.n, i0 = g.ni; fn(g); if (g.n > v0) b.parts.push({ g, v0, n: g.n - v0, i0, ni: g.ni - i0 }); };
  const tintOf = (sty) => rng.pick(TINT[STY_TINT[sty]]);

  /* Tek cephe yüzü. face: 0 güney(+z) 1 kuzey(−z) 2 doğu(+x) 3 batı(−x). Pencere hücreleri duvara ortalanır */
  function face(b, f, x0, z0, x1, z1, y0, y1, sty, t) {
    const g = gb(b.chunk, 'fac'), v0 = g.n, i0 = g.ni, s = Mats.STYLES[sty], w = f < 2 ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(w / s.cw)), m = (w - n * s.cw) / 2;
    const u0 = rng.int(1, 140) * s.cw - m, v = rng.int(0, 60) * s.ch, u1 = u0 + w, v1 = v + y1 - y0;
    if (f === 0) g.quad(x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1, 0, 0, 1, u0, v, u1, v1, t[0], t[1], t[2], sty);
    else if (f === 1) g.quad(x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0, 0, 0, -1, u0, v, u1, v1, t[0], t[1], t[2], sty);
    else if (f === 2) g.quad(x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1, 1, 0, 0, u0, v, u1, v1, t[0], t[1], t[2], sty);
    else g.quad(x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0, -1, 0, 0, u0, v, u1, v1, t[0], t[1], t[2], sty);
    b.parts.push({ g, v0, n: g.n - v0, i0, ni: g.ni - i0 });
  }
  /* Çatı kenarı/kat silmesi: duvardan taşan halka. Döner: yok */
  function ring(b, x0, z0, x1, z1, yb, yt, out, th, c, lay, bottom, key) {
    mark(b, key || 'w', (g) => {
      const X0 = x0 - out, X1 = x1 + out, Z0 = z0 - out, Z1 = z1 + out, a0 = X0 + th, a1 = X1 - th, b0 = Z0 + th, b1 = Z1 - th;
      vwall(g, X0, Z1, X1, Z1, yb, yt, c, lay); vwall(g, X1, Z0, X0, Z0, yb, yt, c, lay); vwall(g, X1, Z1, X1, Z0, yb, yt, c, lay); vwall(g, X0, Z0, X0, Z1, yb, yt, c, lay);
      rect(g, X0, Z0, X1, b0, yt, c, lay); rect(g, X0, b1, X1, Z1, yt, c, lay); rect(g, X0, b0, a0, b1, yt, c, lay); rect(g, a1, b0, X1, b1, yt, c, lay);
      if (yt - yb > 0.7) { vwall(g, a1, b1, a0, b1, yb, yt, c, lay); vwall(g, a0, b0, a1, b0, yb, yt, c, lay); vwall(g, a1, b0, a1, b1, yb, yt, c, lay); vwall(g, a0, b1, a0, b0, yb, yt, c, lay); }
      if (bottom && out > 0.05) { const q = (p0, q0, p1, q1) => g.quad(p0, yb, q0, p1, yb, q0, p1, yb, q1, p0, yb, q1, 0, -1, 0, 0, 0, 0, 0, c[0] * 0.6, c[1] * 0.6, c[2] * 0.6, lay); q(X0, Z0, X1, z0); q(X0, z1, X1, Z1); q(X0, z0, x0, z1); q(x1, z0, X1, z1); }
    });
  }
  /* Kütle: dört cephe + çatı + çarpışma kutusu. o.f = [g,k,d,b] yüz türleri (−1: yok), o.top: 'flat' | 'none' | 'hip' */
  function vol(b, x0, z0, x1, z1, y0, y1, sty, t, o) {
    o = o || {}; const fs = o.f || [sty, sty, sty, sty];
    for (let f = 0; f < 4; f++) if (fs[f] >= 0) face(b, f, x0, z0, x1, z1, y0, y1, fs[f], fs[f] === sty ? t : (o.t2 || tintOf(fs[f])));
    const kind = o.top || 'flat';
    if (kind === 'flat') {
      const pc = o.pc || t, pl = o.pl === undefined ? L.PLASTER : o.pl, ph = o.ph === undefined ? 0.9 : o.ph;
      mark(b, 'w', (g) => rect(g, x0, z0, x1, z1, y1, C.one, o.garden ? L.GRASS : L.GRAVEL));
      if (ph > 0) ring(b, x0, z0, x1, z1, y1 - (o.lip === undefined ? 0.35 : o.lip), y1 + ph, o.out === undefined ? 0.16 : o.out, 0.34, pc, pl, true);
    } else if (kind === 'hip') {
      const ov = 0.7, X0 = x0 - ov, X1 = x1 + ov, Z0 = z0 - ov, Z1 = z1 + ov, w = X1 - X0, d = Z1 - Z0, m = Math.min(w, d) / 2, h = m * 0.52, long = w >= d, cx = (X0 + X1) / 2, cz = (Z0 + Z1) / 2;
      const ra = long ? [X0 + m, cz] : [cx, Z0 + m], rb = long ? [X1 - m, cz] : [cx, Z1 - m], yb = y1 + 0.12, yt = yb + h, sl = Math.hypot(m, h), ny = m / sl, nh = h / sl, c = rng.pick([[1, 1, 1], [0.86, 0.82, 0.8], [1.1, 0.95, 0.86]]);
      ring(b, x0, z0, x1, z1, y1 - 0.12, yb, ov, 0.5, C.white, L.PLASTER, true);
      mark(b, 'w', (g) => {
        const tri = (ax, az, bx, bz, cx2, cz2, dx, dz, nx, nz, u) => { const v0 = g.n; g.quad(ax, yb, az, bx, yb, bz, cx2, yt, cz2, dx, yt, dz, nx * nh, ny, nz * nh, 0, 0, 1, 1, c[0], c[1], c[2], L.TILE); const uv = [0, 0, u, 0, 0, sl, 0, sl]; uv[4] = Math.hypot(cx2 - ax, cz2 - az) > 0 ? ((cx2 - ax) * (bx - ax) + (cz2 - az) * (bz - az)) / u : 0; uv[6] = ((dx - ax) * (bx - ax) + (dz - az) * (bz - az)) / u; for (let i = 0; i < 8; i++) g.uv[v0 * 2 + i] = uv[i]; };
        if (long) { tri(X0, Z1, X1, Z1, rb[0], rb[1], ra[0], ra[1], 0, 1, w); tri(X1, Z0, X0, Z0, ra[0], ra[1], rb[0], rb[1], 0, -1, w); tri(X1, Z1, X1, Z0, rb[0], rb[1], rb[0], rb[1], 1, 0, d); tri(X0, Z0, X0, Z1, ra[0], ra[1], ra[0], ra[1], -1, 0, d); }
        else { tri(X0, Z1, X1, Z1, rb[0], rb[1], rb[0], rb[1], 0, 1, w); tri(X1, Z0, X0, Z0, ra[0], ra[1], ra[0], ra[1], 0, -1, w); tri(X1, Z1, X1, Z0, ra[0], ra[1], rb[0], rb[1], 1, 0, d); tri(X0, Z0, X0, Z1, rb[0], rb[1], ra[0], ra[1], -1, 0, d); }
      });
      addCollider(b, x0 + w * 0.2, y1, z0 + d * 0.2, x1 - w * 0.2, y1 + h * 0.6, z1 - d * 0.2);
    }
    if (!o.noCol) { addCollider(b, x0, y0, z0, x1, y1, z1); if (kind === 'flat' && o.ph !== 0) cRim.set(cX0.length - 1, [o.ph === undefined ? 0.9 : o.ph, o.out === undefined ? 0.16 : o.out]); }
    ext(b, x0, z0, x1, z1, y1, (x1 - x0) * (z1 - z0));
    if (!b.tint) b.tint = t;
  }
  /* Çokgen gövde (yuvarlak ya da köşeli kule): pts dışa bakan sırada [x,z] */
  function poly(b, pts, y0, y1, sty, t, o) {
    o = o || {}; const s = Mats.STYLES[sty], g = gb(b.chunk, 'fac'), v0 = g.n, i0 = g.ni, n = pts.length; let u = rng.int(1, 100) * s.cw; const v = rng.int(0, 60) * s.ch;
    for (let i = 0; i < n; i++) { const a = pts[i], c = pts[(i + 1) % n], w = Math.hypot(c[0] - a[0], c[1] - a[1]), k = Math.max(1, Math.round(w / s.cw)) * s.cw; g.quad(a[0], y0, a[1], c[0], y0, c[1], c[0], y1, c[1], a[0], y1, a[1], -(c[1] - a[1]) / w, 0, (c[0] - a[0]) / w, u, v, u + k, v + y1 - y0, t[0], t[1], t[2], sty); u += k; }
    b.parts.push({ g, v0, n: g.n - v0, i0, ni: g.ni - i0 });
    let cx = 0, cz = 0, mx = 0; for (const p of pts) { cx += p[0] / n; cz += p[1] / n; } for (const p of pts) mx = Math.max(mx, Math.hypot(p[0] - cx, p[1] - cz));
    mark(b, 'w', (w) => { for (let i = 0; i < n; i++) { const a = pts[i], c = pts[(i + 1) % n], e = 0.96, q = (p) => [cx + (p[0] - cx) * e, cz + (p[1] - cz) * e], ia = q(a), ic = q(c); flat(w, a[0], a[1], c[0], c[1], cx, cz, cx, cz, y1, C.one, L.GRAVEL); vwall(w, a[0], a[1], c[0], c[1], y1, y1 + 1.2, o.pc || t, L.PANEL); vwall(w, ic[0], ic[1], ia[0], ia[1], y1, y1 + 1.2, o.pc || t, L.PANEL); flat(w, a[0], a[1], c[0], c[1], ic[0], ic[1], ia[0], ia[1], y1 + 1.2, o.pc || t, L.PANEL); } });
    const r = mx * 0.86; b.round = pts; addCollider(b, cx - r, y0, cz - r, cx + r, y1, cz + r); ext(b, cx - mx, cz - mx, cx + mx, cz + mx, y1, mx * mx * 3); if (!b.tint) b.tint = t;
  }
  function finish(b) {
    b.cx = (b.x0 + b.x1) / 2; b.cz = (b.z0 + b.z1) / 2;
    b.maxHp = b.hp = Math.round(40 + 0.9 * Math.sqrt(b.area) * Math.sqrt(b.h));
    b.pts = Math.max(40, Math.round(b.maxHp * 0.3 / 10) * 10);
    if (!b.tint) b.tint = C.concrete;
  }

  /* Yüz üzerindeki nokta: kenar boyunca a (0…w), dışa d, döner [x, z, yaw] — yaw: nesnenin −z'si duvardan dışarı bakar */
  function at(f, x0, z0, x1, z1, a, d) {
    if (f === 0) return [x0 + a, z1 + d, Math.PI]; if (f === 1) return [x1 - a, z0 - d, 0];
    if (f === 2) return [x1 + d, z1 - a, -Math.PI / 2]; return [x0 - d, z0 + a, Math.PI / 2];
  }
  /* Balkonlar ve duvar klimaları (küçük nesne listesi; uzakta çizilmez) */
  function dressFace(b, f, x0, z0, x1, z1, y0, floors, o) {
    const w = f < 2 ? x1 - x0 : z1 - z0, n = Math.max(1, Math.round(w / BAY)), m = (w - n * BAY) / 2, cols = [];
    if (o.bal) { const p = rng.int(0, 2); for (let i = 0; i < n; i++) if ((i + p) % 3 === 0 || (n < 5 && i === 1)) cols.push(i); }
    const kind = rng.int(0, 2), tint = o.bt || C.white;
    for (const c of cols) for (let k = 0; k < floors; k++) { const q = at(f, x0, z0, x1, z1, m + (c + 0.5) * BAY, 0); balList.push({ x: q[0], y: y0 + k * FLOOR, z: q[1], yaw: q[2], kind, c: tint, b }); }
    if (o.ac) for (let k = 0; k < floors; k++) for (let i = 0; i < n; i++) if (cols.indexOf(i) < 0 && rng.chance(0.16)) { const q = at(f, x0, z0, x1, z1, m + (i + 0.5 + rng.sign() * 0.44) * BAY, 0.2); acList.push({ x: q[0], y: y0 + k * FLOOR + 0.35, z: q[1], yaw: q[2], b }); }
  }
  /* Dükkân önü: tente, saksı, masa */
  function shopFront(b, f, x0, z0, x1, z1, y0) {
    const w = f < 2 ? x1 - x0 : z1 - z0, cw = Mats.STYLES[12].cw, n = Math.max(1, Math.round(w / cw)), m = (w - n * cw) / 2;
    mark(b, 'det', (pb) => {
      for (let i = 0; i < n; i++) if (rng.chance(0.42)) {
        const c = rng.pick(PAL.awn), c2 = rng.chance(0.5) ? C.white : linMul(c, 0.75), a0 = m + i * cw + 0.45, a1 = m + (i + 1) * cw - 0.45, d = rng.range(1.2, 1.9), yt = y0 + 3.42, yb = yt - 0.62, ns = thin ? 4 : 8;
        for (let s = 0; s < ns; s++) { const u0 = lerp(a0, a1, s / ns), u1 = lerp(a0, a1, (s + 1) / ns), A = at(f, x0, z0, x1, z1, u0, 0.02), B = at(f, x0, z0, x1, z1, u1, 0.02), D = at(f, x0, z0, x1, z1, u0, d), Q = at(f, x0, z0, x1, z1, u1, d), k = s % 2 ? c : c2, nx = f === 2 ? 0.42 : f === 3 ? -0.42 : 0, nz = f === 0 ? 0.42 : f === 1 ? -0.42 : 0;
          pb.quad(D[0], yb, D[1], Q[0], yb, Q[1], B[0], yt, B[1], A[0], yt, A[1], nx, 0.9, nz, 0, 0, 0, 0, k[0], k[1], k[2], 0); pb.quad(Q[0], yb - 0.02, Q[1], D[0], yb - 0.02, D[1], A[0], yt - 0.03, A[1], B[0], yt - 0.03, B[1], -nx, -0.9, -nz, 0, 0, 0, 0, k[0] * 0.5, k[1] * 0.5, k[2] * 0.5, 0);
          pb.quad(D[0], yb - 0.24, D[1], Q[0], yb - 0.24, Q[1], Q[0], yb, Q[1], D[0], yb, D[1], nx * 2.38, 0, nz * 2.38, 0, 0, 0, 0, k[0], k[1], k[2], 0); }
      }
    });
    if (rng.chance(0.3)) { const i = rng.int(0, n - 1); for (let k = 0; k < 2; k++) { const q = at(f, x0, z0, x1, z1, m + (i + 0.3 + k * 0.42) * cw, 1.5); put('table', q[0], q[1], rng.range(0, TAU), rng.pick(PAL.awn)); } }
  }
  function put(kind, x, z, yaw, c, y) { (furn[kind] || (furn[kind] = [])).push({ x, z, y: y === undefined ? CURB : y, yaw: yaw || 0, c: c || C.one }); }

  /* Çatı donanımı: merdiven evi, klima santrali, havalandırma, su deposu, güneş enerjisi, çanak, direk, tabela */
  function roofProps(b, x0, z0, x1, z1, y, o) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, big = w > 22 && d > 22;
    const used = []; const place = (sx, sz) => { for (let k = 0; k < 9; k++) { const px = rng.range(x0 + 1.2, Math.max(x0 + 1.3, x1 - 1.2 - sx)), pz = rng.range(z0 + 1.2, Math.max(z0 + 1.3, z1 - 1.2 - sz)); if (big && Math.hypot(px + sx / 2 - cx, pz + sz / 2 - cz) < 8) continue; if (used.some(u => px < u[2] + 0.4 && px + sx > u[0] - 0.4 && pz < u[3] + 0.4 && pz + sz > u[1] - 0.4)) continue; used.push([px, pz, px + sx, pz + sz]); return [px, pz]; } return null; };
    mark(b, 'props', (pb) => mark(b, 'det', (d0) => { const db = thin ? NUL : d0;
      if (w > 9 && d > 9) { const sx = rng.range(3.2, 5.5), sz = rng.range(3, 4.6), p = place(sx, sz); if (p) { const h = rng.range(2.5, 3.6); pb.box(p[0], y, p[1], p[0] + sx, y + h, p[1] + sz, C.bulk); pb.box(p[0] - 0.15, y + h, p[1] - 0.15, p[0] + sx + 0.15, y + h + 0.18, p[1] + sz + 0.15, C.concrete, 0, true); pb.box(p[0] + sx * 0.3, y, p[1] + sz, p[0] + sx * 0.3 + 0.95, y + 2.1, p[1] + sz + 0.04, C.dark); } }
      const nAc = clamp(Math.floor(w * d / 240), 0, 6);
      for (let k = 0; k < nAc; k++) { const sx = rng.range(1.8, 3.2), sz = rng.range(1.5, 2.4), p = place(sx, sz); if (!p) continue; const h = rng.range(1.3, 2.1); pb.box(p[0], y + 0.25, p[1], p[0] + sx, y + h, p[1] + sz, C.ac, 0, true); for (let q = 0; q < Math.round(sx / 1.2); q++) { cyl(db, p[0] + (q + 0.5) * sx / Math.round(sx / 1.2), y + h, p[1] + sz / 2, 0.46, 0.12, C.dark, 0, 0.46, 10); } for (let q = 0; q < 4; q++) db.box(p[0] - 0.02, y + 0.45 + q * (h - 0.6) / 4, p[1] + 0.1, p[0], y + 0.5 + q * (h - 0.6) / 4, p[1] + sz - 0.1, C.steel); }
      for (let k = 0; k < rng.int(1, 4); k++) { const p = place(0.6, 0.6); if (p) { cyl(db, p[0] + 0.3, y, p[1] + 0.3, 0.16, rng.range(0.7, 1.3), C.steel, 0, 0.16, 8); cyl(db, p[0] + 0.3, y + 1.0, p[1] + 0.3, 0.27, 0.2, C.steel, 0, 0.1, 8); } }
      if (o.solar) for (let k = 0; k < rng.int(1, 4); k++) { const p = place(2.1, 2.4); if (!p) break; db.quad(p[0], y + 0.35, p[1] + 2.0, p[0] + 2, y + 0.35, p[1] + 2.0, p[0] + 2, y + 1.45, p[1] + 0.5, p[0], y + 1.45, p[1] + 0.5, 0, 0.8, 0.6, 0, 0, 0, 0, C.panel[0], C.panel[1], C.panel[2], 0); db.quad(p[0] + 2, y + 0.3, p[1] + 1.98, p[0], y + 0.3, p[1] + 1.98, p[0], y + 1.4, p[1] + 0.48, p[0] + 2, y + 1.4, p[1] + 0.48, 0, -0.8, -0.6, 0, 0, 0, 0, C.steel[0], C.steel[1], C.steel[2], 0); db.add(geoCyl, mat4(p[0] + 1, y + 1.72, p[1] + 0.35, 0, 0, Math.PI / 2, 0.29, 1.9, 0.29), C.tank); for (const s of [0.15, 1.85]) { db.box(p[0] + s - 0.03, y, p[1] + 0.4, p[0] + s + 0.03, y + 1.5, p[1] + 0.46, C.steel); } }
      if (o.dish) for (let k = 0; k < rng.int(1, 3); k++) { const p = place(1, 1); if (!p) break; db.box(p[0] + 0.45, y, p[1] + 0.45, p[0] + 0.52, y + 1.1, p[1] + 0.52, C.steel); db.add(new THREE.SphereGeometry(0.52, 12, 5, 0, TAU, 0, 0.85), mat4(p[0] + 0.5, y + 1.0, p[1] + 0.95, Math.PI * 0.72, 0.3, 0), C.tank); }
      if (o.tank && w > 9) { const p = place(3.4, 3.4); if (p) { for (const s of [[0.6, 0.6], [2.8, 0.6], [0.6, 2.8], [2.8, 2.8]]) pb.box(p[0] + s[0] - 0.08, y, p[1] + s[1] - 0.08, p[0] + s[0] + 0.08, y + 1.7, p[1] + s[1] + 0.08, C.dark); cyl(pb, p[0] + 1.7, y + 1.7, p[1] + 1.7, 1.55, 2.7, C.wood, 0, 1.5, 16); cyl(pb, p[0] + 1.7, y + 4.4, p[1] + 1.7, 1.66, 0.9, C.dark, 0, 0.1, 16); } }
      if (o.mast) { const mh = rng.range(16, 38), mx = cx + (big ? rng.sign() * 9 : 0), mz = cz + (big ? rng.sign() * 6 : 0); for (let q = 0; q < 4; q++) pb.box(mx - 0.5 + q * 0.09, y + q * mh / 4, mz - 0.5 + q * 0.09, mx + 0.5 - q * 0.09, y + (q + 1) * mh / 4, mz + 0.5 - q * 0.09, q % 2 ? C.mastRed : C.white); pb.box(mx - 0.09, y + mh, mz - 0.09, mx + 0.09, y + mh + 6, mz + 0.09, C.mastRed); addDot(b, mx, y + mh + 6.5, mz, D_RED, 8, 1.7, rng.next()); }
    }));
    if (o.sign && w > 18 && d > 18) {                                        // çatı tabelası
      const f = rng.int(0, 3), edge = f < 2 ? w : d, hw = Math.min(9, edge * 0.36), q = at(f, x0, z0, x1, z1, edge / 2, -0.9), nx = f === 2 ? 1 : f === 3 ? -1 : 0, nz = f === 0 ? 1 : f === 1 ? -1 : 0, tx = nz, tz = -nx, k = rng.int(0, Tex.SIGN_COUNT - 1), yb = y + 2.2, yt = yb + hw;
      mark(b, 'props', (pb) => { for (const s of [-0.7, 0, 0.7]) { const px = q[0] + tx * hw * s - nx * 0.3, pz = q[1] + tz * hw * s - nz * 0.3; pb.box(px - 0.1, y, pz - 0.1, px + 0.1, yt - 0.3, pz + 0.1, C.dark); beam(pb, px, y + hw * 0.7, pz, px - nx * 2.2, y, pz - nz * 2.2, 0.12, C.dark); } });
      mark(b, 'sign', (sb) => { const u0 = (k % 4) / 4, u1 = u0 + 0.25, vt = 1 - Math.floor(k / 4) / 4, vb = vt - 0.25, ax = q[0] - tx * hw, az = q[1] - tz * hw, bx = q[0] + tx * hw, bz = q[1] + tz * hw, ox = -nx * 0.2, oz = -nz * 0.2; sb.quad(ax, yb, az, bx, yb, bz, bx, yt, bz, ax, yt, az, nx, 0, nz, u0, vb, u1, vt, 1, 1, 1); sb.quad(bx + ox, yb, bz + oz, ax + ox, yb, az + oz, ax + ox, yt, az + oz, bx + ox, yt, bz + oz, -nx, 0, -nz, u0, vb, u0 + 0.002, vb + 0.002, 0.2, 0.2, 0.2); });
    }
    if (o.helipad && Math.min(w, d) > 20) mark(b, 'decal', (db) => { const s = Math.min(w, d) * 0.62; db.top(cx - s / 2, cz - s / 2, cx + s / 2, cz + s / 2, y + 0.12, 0, 0.5, 0.5, 1, 1, 1, 1); });
    if (!o.noSite && Math.min(w, d) >= 20 && y >= 14 && y <= 150) roofSites.push({ x: cx, y, z: cz, b, r: Math.min(w, d) / 2, used: false });
  }

  function pocketTrees(x, z, n, r) { r = r || 12; for (let i = 0; i < (n || 6); i++) treeList.push({ x: x + rng.range(-r, r), z: z + rng.range(-r, r), s: rng.range(0.7, 1.15), c: rng.pick(PAL.tree), k: rng.int(0, 2) }); }
  const split = (n, a, b) => { const o = []; while (n > 0) { let k = rng.int(a, b); if (n - k < a) k = n; if (k > b + a) k = Math.floor(k / 2); o.push(k); n -= k; } return o; };

  /* ---------------- ada türleri ---------------- */
  /* Gökdelen adası: cam lobili kaide + çentikli köşeli kule; tepede tesisat katı, geri çekilme, helikopter pisti ya da direk */
  function genTower(lx, lz, H, chunk) {
    const b = newB(chunk, 'Gökdelen'); lot(chunk, lx, lz, 43, L.GRANITE, C.one);
    const pw = rng.int(11, 13) * BAY, ps = rng.pick([1, 3, 6, 7]), pt = tintOf(ps), pf = rng.int(2, 4), y1 = CURB + 8 + pf * FLOOR;
    vol(b, lx - pw, lz - pw, lx + pw, lz + pw, CURB, CURB + 8, 13, tintOf(13), { top: 'none' });
    vol(b, lx - pw, lz - pw, lx + pw, lz + pw, CURB + 8, y1, ps, pt, { garden: rng.chance(0.4), pl: Mats.STYLES[ps].lay, ph: 1.1 });
    ring(b, lx - pw, lz - pw, lx + pw, lz + pw, CURB + 7.6, CURB + 8.1, 0.5, 0.6, C.steel, L.PANEL, true, 'wd');
    const ts = rng.pick([0, 0, 8, 6, 3, 6, 0, 1]), tint = tintOf(ts), fl = Math.max(20, Math.round(H * rng.range(0.85, 1.2) / FLOOR)), top = y1 + fl * FLOOR, form = rng.next();
    const shaft = (cx, cz, wx, wz, ya, yb, o) => {                          // çentikli köşe: birbirine geçmiş iki kutu
      const nx = BAY * rng.int(1, 2), nz = BAY * rng.int(1, 2);
      if (o && o.plain) { vol(b, cx - wx, cz - wz, cx + wx, cz + wz, ya, yb, ts, tint, { ph: 1.6, pl: L.PANEL, out: 0.1 }); return; }
      vol(b, cx - wx, cz - wz + nz, cx + wx, cz + wz - nz, ya, yb, ts, tint, { ph: 1.6, pl: L.PANEL, out: 0.1 }); vol(b, cx - wx + nx, cz - wz, cx + wx - nx, cz + wz, ya, yb + (o && o.hi ? FLOOR : 0), ts, tint, { ph: 1.6, pl: L.PANEL, out: 0.1 });
    };
    const crown = (cx, cz, wx, wz, y, o) => { const mw = wx - BAY * 1.5, md = wz - BAY * 1.5; if (mw > 4 && md > 4) { vol(b, cx - mw, cz - md, cx + mw, cz + md, y, y + 5.2, 14, tintOf(14), { ph: 0.8, pl: L.PANEL, out: 0.05 }); roofProps(b, cx - mw, cz - md, cx + mw, cz + md, y + 5.2, o); } else roofProps(b, cx - wx, cz - wz, cx + wx, cz + wz, y, o); };
    if (form < 0.2) {                                                         // ikiz
      const tw = rng.int(4, 5) * BAY, off = pw - tw - 1.6, ax = rng.chance(0.5);
      for (const s of [-1, 1]) { const cx = lx + (ax ? s * off : 0), cz = lz + (ax ? 0 : s * off), t2 = y1 + Math.round(fl * (s < 0 ? 1 : rng.range(0.72, 0.95))) * FLOOR; shaft(cx, cz, tw, tw, y1, t2, { plain: true }); crown(cx, cz, tw, tw, t2, { mast: t2 > 120 && s < 0 }); }
    } else if (form < 0.36) {                                                 // yuvarlak / sekizgen
      const n = rng.pick([8, 20, 24]), r = rng.range(17, 22), pts = []; for (let i = 0; i < n; i++) { const a = -(i + 0.5) / n * TAU; pts.push([lx + Math.cos(a) * r, lz + Math.sin(a) * r]); }
      poly(b, pts, y1, top, ts === 6 || ts === 1 ? 0 : ts, tint, {}); const q = r * 0.55; vol(b, lx - q, lz - q, lx + q, lz + q, top, top + 5, 14, tintOf(14), { ph: 0.6, pl: L.PANEL }); roofProps(b, lx - q, lz - q, lx + q, lz + q, top + 5, { mast: top > 130 });
    } else {
      const wx = rng.int(6, 8) * BAY, wz = rng.int(6, 8) * BAY, cx = lx + rng.range(-1, 1) * Math.max(0, pw - wx - 2), cz = lz + rng.range(-1, 1) * Math.max(0, pw - wz - 2);
      if (top > 150 && rng.chance(0.7)) {                                     // kademeli
        const k1 = y1 + Math.round(fl * rng.range(0.5, 0.64)) * FLOOR, k2 = y1 + Math.round(fl * rng.range(0.78, 0.88)) * FLOOR;
        shaft(cx, cz, wx, wz, y1, k1); shaft(cx, cz, wx - BAY, wz - BAY, k1, k2); shaft(cx, cz, wx - 2 * BAY, wz - 2 * BAY, k2, top, { plain: true }); crown(cx, cz, wx - 2 * BAY, wz - 2 * BAY, top, { mast: true });
      } else { shaft(cx, cz, wx, wz, y1, top, { hi: rng.chance(0.5) }); crown(cx, cz, wx - BAY, wz - BAY, top + FLOOR, { mast: top > 130, helipad: rng.chance(0.45) }); }
    }
    finish(b); streetFurn(lx, lz);
  }

  /* Orta yükseklikte iş merkezi/apartman: ada başına dört büyük kütle ya da iki uzun blok */
  function genQuad(lx, lz, H, chunk) {
    lot(chunk, lx, lz, 43.2, rng.chance(0.5) ? L.PAVER : L.GRANITE, C.one);
    const sw = 6 * BAY, full = 43.2, off = full - sw;
    const mk = (x0, z0, x1, z1, hMul) => {
      const b = newB(chunk, 'Bina'), s = rng.pick([0, 1, 1, 3, 3, 6, 7, 2, 11, 8]), fl = clamp(Math.round(H * hMul / FLOOR), 4, 60), yg = CURB + 4.5, top = yg + fl * FLOOR, t = tintOf(s), pl = Mats.STYLES[s].lay, shop = rng.chance(0.75) ? 12 : 13;
      if (shop === 12) { vol(b, x0, z0, x1, z1, CURB, yg, 12, tintOf(12), { top: 'none', f: [z1 > lz + 30 ? 12 : 9, z0 < lz - 30 ? 12 : 9, x1 > lx + 30 ? 12 : 9, x0 < lx - 30 ? 12 : 9] }); if (z1 > lz + 30) shopFront(b, 0, x0, z0, x1, z1, CURB); if (z0 < lz - 30) shopFront(b, 1, x0, z0, x1, z1, CURB); if (x1 > lx + 30) shopFront(b, 2, x0, z0, x1, z1, CURB); if (x0 < lx - 30) shopFront(b, 3, x0, z0, x1, z1, CURB); }
      else vol(b, x0, z0, x1, z1, CURB, yg, 13, tintOf(13), { top: 'none' });
      ring(b, x0, z0, x1, z1, yg - 0.25, yg + 0.12, 0.22, 0.4, s === 0 || s === 8 || s === 3 ? C.steel : C.white, s === 0 || s === 8 || s === 3 ? L.PANEL : L.STONE, true, 'wd');
      const o = { pl, ph: 1.0, out: s === 7 || s === 2 ? 0.45 : 0.12, lip: s === 7 || s === 2 ? 0.6 : 0.3, pc: s === 2 ? C.white : t };
      if (s === 2 || s === 7) o.pl = L.STONE;
      if (fl >= 12 && rng.chance(0.5)) {
        const y1 = yg + Math.round(fl * rng.range(0.45, 0.7)) * FLOOR, i = 2 * BAY; vol(b, x0, z0, x1, z1, yg, y1, s, t, o); vol(b, x0 + i, z0 + i, x1 - i, z1 - i, y1, top, s, t, o); roofProps(b, x0 + i, z0 + i, x1 - i, z1 - i, top, { mast: top > 110, sign: rng.chance(0.16) });
      } else { vol(b, x0, z0, x1, z1, yg, top, s, t, o); roofProps(b, x0, z0, x1, z1, top, { mast: top > 120, helipad: rng.chance(0.08), sign: rng.chance(0.18), tank: s === 2, solar: s === 4 || s === 11, dish: s === 4 || s === 11 }); }
      if (s === 4 || s === 11) for (let f = 0; f < 4; f++) dressFace(b, f, x0, z0, x1, z1, yg, Math.min(fl, 14), { bal: true, ac: true });
      finish(b);
    };
    const mode = rng.next();
    if (mode < 0.2) for (const s of [-1, 1]) mk(lx - full, lz + s * off - sw, lx + full, lz + s * off + sw, rng.range(0.5, 1.1));
    else if (mode < 0.4) for (const s of [-1, 1]) mk(lx + s * off - sw, lz - full, lx + s * off + sw, lz + full, rng.range(0.5, 1.1));
    else { const skip = rng.chance(0.18) ? rng.int(0, 3) : -1; let k = 0; for (const sz of [-1, 1]) for (const sx of [-1, 1]) { if (k++ === skip) { pocketTrees(lx + sx * off, lz + sz * off, 9, 15); for (let q = 0; q < 3; q++) put('bench', lx + sx * off + rng.range(-14, 14), lz + sz * off + rng.range(-14, 14), rng.range(0, TAU)); continue; } mk(lx + sx * off - sw, lz + sz * off - sw, lx + sx * off + sw, lz + sz * off + sw, rng.range(0.5, 1.2)); } }
    streetFurn(lx, lz);
  }

  /* Bitişik düzen: adanın dört kenarı boyunca yan yana, her biri ayrı renk ve yükseklikte apartmanlar; ortada avlu */
  function genPerim(lx, lz, H, chunk) {
    lot(chunk, lx, lz, 43.2, rng.chance(0.45) ? L.GRASS : L.CONCRETE, C.one);
    const R = 43.2, D = rng.int(4, 5) * BAY, gap = rng.chance(0.25);
    const mk = (x0, z0, x1, z1, fr) => {                                      // fr: sokağa bakan yüzler
      if (gap && rng.chance(0.09)) { pocketTrees((x0 + x1) / 2, (z0 + z1) / 2, 3, 5); return; }
      const b = newB(chunk, 'Apartman'), s = rng.pick([4, 4, 4, 11, 11, 2, 2, 7, 7, 1]), fl = clamp(Math.round(H * rng.range(0.62, 1.25) / FLOOR), 2, 20), yg = CURB + 4.5, top = yg + fl * FLOOR, t = tintOf(s), blank = s === 2 ? 10 : 9, bt = s === 2 ? t : linMul(t, 0.92);
      const fs = [blank, blank, blank, blank], gs = [9, 9, 9, 9]; for (const f of fr) { fs[f] = s; gs[f] = 12; } fs[fr[0] ^ 1] = s;                        // arka cephe (avlu) de pencereli
      const full = (f) => fs[f] === s;
      vol(b, x0, z0, x1, z1, CURB, yg, 12, tintOf(12), { top: 'none', f: gs, t2: bt });
      const hip = s !== 1 && fl < 8 && rng.chance(0.42);
      vol(b, x0, z0, x1, z1, yg, top, s, t, { f: fs, t2: bt, top: hip ? 'hip' : 'flat', pl: s === 2 || s === 7 ? L.STONE : L.PLASTER, pc: s === 2 ? C.white : t, out: s === 7 || s === 2 ? 0.5 : 0.2, lip: s === 7 ? 0.7 : 0.35, ph: 0.85 });
      ring(b, x0, z0, x1, z1, yg - 0.22, yg + 0.1, 0.18, 0.3, C.white, L.STONE, true, 'wd');
      if (s === 7 && fl > 3) ring(b, x0, z0, x1, z1, yg + FLOOR - 0.12, yg + FLOOR + 0.12, 0.14, 0.3, t, L.STONE, true, 'wd');
      for (const f of fr) { shopFront(b, f, x0, z0, x1, z1, CURB); dressFace(b, f, x0, z0, x1, z1, yg, fl, { bal: (s === 4 || s === 11 || s === 2) && rng.chance(0.8), ac: s !== 7, bt: rng.chance(0.5) ? C.white : t }); }
      if (!hip) roofProps(b, x0, z0, x1, z1, top, { solar: rng.chance(0.7), dish: true, tank: s === 2 && rng.chance(0.5), sign: rng.chance(0.03) });
      void full; finish(b);
    };
    let u = lx - R; for (const n of split(27, 4, 8)) { const w = n * BAY, ed = u <= lx - R + 0.1 ? 3 : (u + w >= lx + R - 0.1 ? 2 : -1); mk(u, lz + R - D, u + w, lz + R, ed < 0 ? [0] : [0, ed]); u += w; }
    u = lx - R; for (const n of split(27, 4, 8)) { const w = n * BAY, ed = u <= lx - R + 0.1 ? 3 : (u + w >= lx + R - 0.1 ? 2 : -1); mk(u, lz - R, u + w, lz - R + D, ed < 0 ? [1] : [1, ed]); u += w; }
    const m = Math.round((2 * R - 2 * D) / BAY);
    u = lz - R + D; for (const n of split(m, 4, 8)) { mk(lx + R - D, u, lx + R, u + n * BAY, [2]); u += n * BAY; }
    u = lz - R + D; for (const n of split(m, 4, 8)) { mk(lx - R, u, lx - R + D, u + n * BAY, [3]); u += n * BAY; }
    pocketTrees(lx, lz, rng.int(5, 10), 20); streetFurn(lx, lz);
  }

  /* Bahçeli evler ve küçük apartmanlar: kiremit çatılar, çim, çit */
  function genHouses(lx, lz, H, chunk) {
    lot(chunk, lx, lz, 45, L.GRASS, C.one);
    const step = 29.5, skip = rng.chance(0.3) ? rng.int(0, 8) : -1; let k = -1;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) {
      k++; const cx = lx + c * step, cz = lz + a * step;
      if (k === skip || (a === 0 && c === 0 && rng.chance(0.6))) { pocketTrees(cx, cz, 8, 12); continue; }
      const b = newB(chunk, 'Ev'), s = rng.pick([4, 4, 4, 11, 2, 7]), hx = rng.int(4, 6) * BAY / 2, hz = rng.int(4, 6) * BAY / 2, fl = clamp(Math.round(H * rng.range(0.6, 1.5) / FLOOR), 1, 7), top = CURB + 0.6 + fl * FLOOR, t = tintOf(s), hip = rng.chance(0.72);
      vol(b, cx - hx, cz - hz, cx + hx, cz + hz, CURB + 0.6, top, s, t, { top: hip ? 'hip' : 'flat', pc: s === 2 ? C.white : t, pl: s === 2 || s === 7 ? L.STONE : L.PLASTER });
      ring(b, cx - hx, cz - hz, cx + hx, cz + hz, CURB, CURB + 0.6, 0.12, 0.4, C.concrete, L.STONE, false, 'wd');
      for (let f = 0; f < 4; f++) dressFace(b, f, cx - hx, cz - hz, cx + hx, cz + hz, CURB + 0.6, fl, { bal: rng.chance(0.55), ac: rng.chance(0.6), bt: rng.chance(0.6) ? C.white : t });
      if (!hip) roofProps(b, cx - hx, cz - hz, cx + hx, cz + hz, top, { solar: true, dish: true });
      finish(b);
      for (let q = 0; q < rng.int(2, 4); q++) { const an = rng.next() * TAU, r = rng.range(11.5, 14); treeList.push({ x: cx + Math.cos(an) * r, z: cz + Math.sin(an) * r, s: rng.range(0.5, 1), c: rng.pick(PAL.tree), k: rng.int(0, 3) }); }
      if (rng.chance(0.5)) put('hedge', cx - 14.3, cz, Math.PI / 2); if (rng.chance(0.5)) put('hedge', cx, cz - 14.3, 0);
    }
    streetFurn(lx, lz);
  }

  function genIndustrial(lx, lz, chunk, i, j) {
    const kind = (i * 7 + j * 3) % 10; lot(chunk, lx, lz, 46, kind < 6 ? L.CONCRETE : L.ASPHALT, C.one);
    if (kind < 3) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) tankSites.push({ x: lx + sx * 22, z: lz + sz * 22, used: false });
      const pb = gb(chunk, 'props');
      for (const q of [0.5, 0.9]) { pb.box(lx - 22, q, lz - 0.16, lx + 22, q + 0.3, lz + 0.16, C.steel, 0, true); pb.box(lx - 0.16, q, lz - 22, lx + 0.16, q + 0.3, lz + 22, C.steel, 0, true); }
      for (let q = -20; q <= 20; q += 5) { pb.box(lx + q - 0.1, 0, lz - 0.3, lx + q + 0.1, 1.2, lz + 0.3, C.dark); pb.box(lx - 0.3, 0, lz + q - 0.1, lx + 0.3, 1.2, lz + q + 0.1, C.dark); }
    } else if (kind < 6) {
      for (let row = 0; row < 4; row++) for (let col = 0; col < 6; col++) {
        if (rng.chance(0.2)) continue;
        const x = lx - 35 + col * 14, z = lz - 33 + row * 20, hN = rng.int(1, 4);
        for (let k = 0; k < hN; k++) {
          contList.push({ x, y: CURB + 1.3 + k * 2.6, z, rot: 0, c: rng.pick(PAL.cont) });
          if (rng.chance(0.85)) contList.push({ x, y: CURB + 1.3 + k * 2.6, z: z + 2.6, rot: 0, c: rng.pick(PAL.cont) });
        }
        addCollider(null, x - 6.1, 0, z - 1.3, x + 6.1, hN * 2.6, z + 3.9);
      }
    } else {
      for (const s of [-1, 1]) {
        const b = newB(chunk, 'Depo'), hw = 13 * BAY, hd = 5 * BAY, cz = lz + s * 24, t = tintOf(5), top = CURB + rng.int(9, 13);
        vol(b, lx - hw, cz - hd, lx + hw, cz + hd, CURB, CURB + 5, 15, t, { top: 'none', f: [15, 15, 5, 5], t2: t }); vol(b, lx - hw, cz - hd, lx + hw, cz + hd, CURB + 5, top, 5, t, { pl: L.CORR, ph: 0.6, pc: linMul(t, 0.7) });
        mark(b, 'props', (pb) => { for (let q = 0; q < 6; q++) { const x = lx - hw + 7 + q * 14; pb.box(x - 1.4, top, cz - hd + 3, x + 1.4, top + 0.5, cz + hd - 3, C.panel); pb.box(x - 1.6, top, cz - hd + 2.8, x + 1.6, top + 0.35, cz + hd - 2.8, C.steel); } });
        roofProps(b, lx - hw, cz - hd, lx + hw, cz + hd, top, { noSite: false }); finish(b);
      }
    }
    streetFurn(lx, lz, true);
  }

  /* Karakol: üs köprüsüne en yakın parkın güneydoğu köşesi. Kendi rastgele dizisi vardır, şehrin geri kalanı değişmez */
  let station = null;
  function siteStation() {
    station = null; let b = null, bd = 1e9; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (cellType[j * N + i] === T_PARK) { const x = -HALF + (i + 0.5) * PITCH, z = -HALF + (j + 0.5) * PITCH, d = Math.hypot(x - 600, (z - HALF) * 0.8); if (d < bd) { bd = d; b = { x, z }; } }
    if (b) station = { px: b.x, pz: b.z, x: b.x + 26, z: b.z + 14, y: 16, dx: b.x + 18.5, dz: b.z + 36, rx: b.x + 23, rz: b.z + 60, cars: [] };
  }
  /* Yazı: kutulardan kabartma harfler. x sol kenar, y taban; döner: yazının sonu */
  function letters(pb, str, x, y, z, h, d, c, glow) {
    const w = h * 0.6, t = h * 0.19, bar = (x0, y0, x1, y1) => pb.box(x + x0, y + y0, z, x + x1, y + y1, z + d, c, glow, true);
    for (const ch of str) {
      if (ch === 'P') { bar(0, 0, t, h); bar(t, h - t, w, h); bar(t, h * 0.42, w, h * 0.42 + t); bar(w - t, h * 0.42 + t, w, h - t); }
      else if (ch === 'O') { bar(0, 0, t, h); bar(w - t, 0, w, h); bar(t, 0, w - t, t); bar(t, h - t, w - t, h); }
      else if (ch === 'L') { bar(0, 0, t, h); bar(t, 0, w * 0.94, t); }
      else if (ch === 'İ') { bar(0, 0, t, h); bar(0, h * 1.13, t, h * 1.13 + t); x -= w - t; }
      else if (ch === 'S') { bar(0, 0, w, t); bar(w - t, t, w, h * 0.5); bar(0, h * 0.5 - t / 2, w, h * 0.5 + t / 2); bar(0, h * 0.5, t, h - t); bar(0, h - t, w, h); }
      x += w + h * 0.17;
    }
    return x;
  }
  function genStation() {
    const s = station; if (!s) return; const keep = rng; rng = new RNG(sector.seed + 977); const lx = s.px, lz = s.pz, ci = Math.floor((lx + HALF) / PITCH), cj = Math.floor((lz + HALF) / PITCH), ch = Math.floor(ci / CH) + '_' + Math.floor(cj / CH), fk = fine; fine = 'f' + (ci >> 1) + '_' + (cj >> 1);
    const NAVY = lin('#0d2350'), TEAL = lin('#17b3ad'), WH = lin('#eceff0'), PANEL = lin('#dfe5e8'), g = gb(ch, 'gnd'), y0 = CURB, y1 = CURB + 4.4, y2 = y1 + 2 * FLOOR;
    /* bahçedeki ağaçlar ve giriş önündeki kaldırım boşalır */
    const out = (q) => !((q.x > lx + 4.4 && q.x < lx + 44 && q.z > lz + 4.4 && q.z < lz + 44) || (q.x > lx + 11 && q.x < lx + 42 && q.z > lz + 44 && q.z < lz + 53)); treeList = treeList.filter(out); for (const k in furn) furn[k] = furn[k].filter(out); { const p = parkSpots.filter(out); parkSpots.length = 0; for (const q of p) parkSpots.push(q); }
    /* bina: cam giriş katı, üstünde beyaz bantlı iki kat, lacivert merdiven kulesi */
    const b = newB(ch, 'Karakol'), X0 = lx + 13.8, X1 = lx + 39.4, Z0 = lz + 7, Z1 = lz + 19.8;
    vol(b, X0, Z0, X1, Z1 - 1.5, y0, y1, 8, PANEL, { top: 'none' }); vol(b, X0, Z0, X1, Z1, y1, y2, 3, WH, { ph: 0.7, pl: L.PANEL, pc: WH }); mark(b, 'w', (w) => w.quad(X0, y1, Z1 - 1.5, X1, y1, Z1 - 1.5, X1, y1, Z1, X0, y1, Z1, 0, -1, 0, 0, 0, 0, 0, 0.6, 0.6, 0.62, L.PLASTER));
    vol(b, lx + 7.4, Z0 + 0.4, X0, Z1 + 0.5, y0, y2 + 3.6, 9, NAVY, { ph: 0.5, pl: L.PANEL, pc: NAVY });
    mark(b, 'props', (pb) => {
      for (const x of [X0 + 0.5, X0 + 8.6, X0 + 16.8, X1 - 0.5]) pb.box(x - 0.24, y0, Z1 - 0.62, x + 0.24, y1, Z1 - 0.14, WH);
      pb.box(X0 - 0.06, y1 - 0.5, Z1 + 0.02, X1 + 0.1, y1 + 0.82, Z1 + 0.16, NAVY); pb.box(X1 + 0.02, y1 - 0.5, Z0, X1 + 0.12, y1 + 0.82, Z1 + 0.16, NAVY); pb.box(X0 - 0.06, y1 + 0.86, Z1 + 0.02, X1 + 0.1, y1 + 1.0, Z1 + 0.14, TEAL, 0.9); pb.box(X1 + 0.02, y1 + 0.86, Z0, X1 + 0.1, y1 + 1.0, Z1 + 0.14, TEAL, 0.9);
      /* giriş saçağı ve üstündeki yazı */
      const ex = X0 + 6.4; pb.box(ex - 0.3, y1 - 0.86, Z1 - 0.1, ex + 11.6, y1 - 0.62, Z1 + 3.4, NAVY, 0, true); pb.box(ex - 0.3, y1 - 0.62, Z1 + 3.24, ex + 11.6, y1 - 0.42, Z1 + 3.4, TEAL, 0.9); for (const x of [ex + 0.3, ex + 11]) pb.box(x - 0.11, y0, Z1 + 2.9, x + 0.11, y1 - 0.86, Z1 + 3.12, WH);
      letters(pb, 'POLİS', ex + 0.75, y1 - 0.42, Z1 + 2.7, 2.1, 0.3, WH, 2.4); for (const x of [ex + 1.4, ex + 5.6, ex + 9.8]) pb.box(x - 0.05, y1 - 0.5, Z1 + 2.5, x + 0.05, y1 + 1.4, Z1 + 2.7, C.pole);
      letters(pb, 'POLİS', lx + 8.25, y2 + 1.3, Z1 + 0.52, 1.12, 0.12, WH, 2.4);
      /* çatı: helikopter pisti, klima, anten */
      const hx = lx + 28, hz = lz + 13.4, r = 5.6; cyl(pb, hx, y2, hz, r - 0.4, 1.0, C.dark, 0, r, 28); cyl(pb, hx, y2 + 1.0, hz, r, 0.14, WH, 0, r, 28); cyl(pb, hx, y2 + 1.14, hz, r - 0.4, 0.05, C.deck, 0, r - 0.4, 28);
      const hy = y2 + 1.19; pb.box(hx - 2.0, hy, hz - 2.4, hx - 1.3, hy + 0.05, hz + 2.4, WH, 0.5); pb.box(hx + 1.3, hy, hz - 2.4, hx + 2.0, hy + 0.05, hz + 2.4, WH, 0.5); pb.box(hx - 1.3, hy, hz - 0.35, hx + 1.3, hy + 0.05, hz + 0.35, WH, 0.5);
      pb.box(lx + 16, y2, lz + 9, lx + 19, y2 + 1.5, lz + 11.4, C.ac); pb.box(lx + 16, y2, lz + 13.4, lx + 19, y2 + 1.5, lz + 15.8, C.ac); pb.box(lx + 36, y2, lz + 8.6, lx + 38.2, y2 + 1.1, lz + 11, C.ac);
      const ax = lx + 10.6, az = lz + 10.4, at = y2 + 3.6; for (const [dx, dz] of [[-0.8, -0.8], [0.8, -0.8], [0, 0.9]]) beam(pb, ax + dx, at, az + dz, ax + dx * 0.25, at + 13, az + dz * 0.25, 0.11, C.white); for (let k = 1; k < 7; k++) cyl(pb, ax, at + k * 1.9, az, 0.62 - k * 0.07, 0.07, k % 2 ? C.mastRed : C.white, 0, 0.62 - k * 0.07, 8); cyl(pb, ax, at + 12.8, az, 0.07, 5, C.white, 0, 0.03, 6); cyl(pb, ax + 0.7, at + 8.4, az, 0.1, 0.9, C.white, 0, 0.75, 14);
      /* giriş lambaları ve kalkık bariyerler */
      for (const x of [ex - 1.3, ex + 12.6]) { cyl(pb, x, y0, Z1 + 3.0, 0.07, 2.9, C.pole, 0, 0.06, 8); cyl(pb, x, y0 + 2.9, Z1 + 3.0, 0.24, 0.52, lin('#2a6cff'), 3.2, 0.24, 14); cyl(pb, x, y0 + 3.42, Z1 + 3.0, 0.27, 0.07, C.pole, 0, 0.2, 14); }
      for (const [x, d] of [[lx + 13.6, 1], [lx + 30.4, 1]]) { pb.box(x - 0.3, y0, lz + 42.2, x + 0.3, y0 + 1.1, lz + 42.8, C.yellow); for (let k = 0; k < 6; k++) beam(pb, x + d * k * 0.16, y0 + 1.0 + k * 0.92, lz + 42.5, x + d * (k + 1) * 0.16, y0 + 1.0 + (k + 1) * 0.92, lz + 42.5, 0.13, k % 2 ? C.mastRed : C.white); }
    });
    addCollider(b, lx + 22.4, y2, lz + 7.8, lx + 33.6, y2 + 1.24, lz + 19); addCollider(b, lx + 16, y2, lz + 9, lx + 19, y2 + 1.5, lz + 15.8); addCollider(b, lx + 10, y2 + 3.6, lz + 9.8, lx + 11.2, y2 + 17, lz + 11); ext(b, lx + 7.4, Z0, X1, Z1, y2 + 6, 420); finish(b); b.maxHp = b.hp = Math.round(b.maxHp * 2.2); b.pts = 120;
    addDot(b, lx + 10.6, y2 + 21.6, lz + 10.4, D_RED, 6, 1.7, 0.3); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; addDot(b, lx + 28 + Math.cos(a) * 5.5, y2 + 1.3, lz + 13.4 + Math.sin(a) * 5.5, [0.3, 1.5, 3.2], 2.4, 0, 0); } for (const x of [X0 + 5.1, X0 + 19]) addDot(b, x, y0 + 3.2, Z1 + 3, [0.25, 0.8, 4], 7, 0, 0);
    /* avlu: çizgili park yerleri, iki giriş */
    for (let k = 0; k < 6; k++) { const x = lx + 24.2 + k * 3.3; if (x < lx + 42) rect(g, x - 0.06, lz + 24, x + 0.06, lz + 29.6, CURB + 0.03, C.white, L.CONCRETE); } for (const x of [lx + 14.6, lx + 31.4]) rect(g, x, lz + 43, x + 8, lz + 49.6, CURB + 0.02, [0.62, 0.62, 0.64], L.CONCRETE);
    for (let k = 0; k < 5; k++) s.cars.push({ x: lx + 25.85 + k * 3.3, z: lz + 26.8, y: CURB, yaw: Math.PI, n: k % 3 === 1 ? 'polisS' : 'polis' }); lampList.push({ x: lx + 12, z: lz + 34, yaw: Math.PI / 2, sm: 1 }, { x: lx + 42.2, z: lz + 34, yaw: -Math.PI / 2, sm: 1 });
    rng = keep; fine = fk;
  }

  function genPark(lx, lz, chunk) {
    lot(chunk, lx, lz, 43); const yard = station && station.px === lx && station.pz === lz; const g = gb(chunk, 'gnd'), one = C.one, p = 2.6, r = 11, I = 43;
    parks.push({ x: lx, z: lz });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {                      // dört çim adası, aralarında çakıl yollar ve ortada meydan
      const ax = lx + sx * p, bx = lx + sx * I, az = lz + sz * p, bz = lz + sz * I, rx = lx + sx * r, rz = lz + sz * r;
      rect(g, Math.min(rx, bx), Math.min(az, bz), Math.max(rx, bx), Math.max(az, bz), CURB, one, yard && sx > 0 && sz > 0 ? L.ASPHALT : L.GRASS); rect(g, Math.min(ax, rx), Math.min(rz, bz), Math.max(ax, rx), Math.max(rz, bz), CURB, one, L.GRASS);
      rect(g, Math.min(ax, rx), Math.min(az, rz), Math.max(ax, rx), Math.max(az, rz), CURB, one, L.GRANITE);
    }
    rect(g, lx - I, lz - p, lx + I, lz + p, CURB, one, L.DIRT); rect(g, lx - p, lz - I, lx + p, lz - p, CURB, one, L.DIRT); rect(g, lx - p, lz + p, lx + p, lz + I, CURB, one, L.DIRT);
    /* havuz */
    const w = gb(chunk, 'w'), pb = gb(chunk, 'props'), n = 24; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, c0 = Math.cos(a), s0 = Math.sin(a), c1 = Math.cos(b), s1 = Math.sin(b), R0 = 6, R1 = 5.4; vwall(w, lx + c1 * R0, lz + s1 * R0, lx + c0 * R0, lz + s0 * R0, CURB, 0.75, one, L.STONE); vwall(w, lx + c0 * R1, lz + s0 * R1, lx + c1 * R1, lz + s1 * R1, CURB, 0.75, one, L.STONE); flat(w, lx + c0 * R0, lz + s0 * R0, lx + c1 * R0, lz + s1 * R0, lx + c1 * R1, lz + s1 * R1, lx + c0 * R1, lz + s0 * R1, 0.75, one, L.STONE); }
    cyl(pb, lx, 0.5, lz, 5.4, 0.08, lin('#1b4a55'), 0, 5.4, 24); cyl(pb, lx, 0.4, lz, 0.9, 1.6, C.concrete, 0, 0.5, 12); cyl(pb, lx, 2.0, lz, 0.5, 0.35, C.concrete, 0, 1.9, 16);
    addCollider(null, lx - 5, 0, lz - 5, lx + 5, 0.75, lz + 5); furn.fountain = furn.fountain || []; fountains.push({ x: lx, z: lz });
    const cnt = rng.int(46, 64); for (let k = 0; k < cnt; k++) { const x = lx + rng.range(-41, 41), z = lz + rng.range(-41, 41); if (Math.abs(x - lx) < 4.5 || Math.abs(z - lz) < 4.5 || Math.hypot(x - lx, z - lz) < 15) continue; treeList.push({ x, z, s: rng.range(0.85, 1.5), c: rng.pick(PAL.tree), k: rng.int(0, 3) }); }
    for (const s of [-1, 1]) for (const q of [16, 24, 32, 40]) { put('bench', lx + s * q, lz + 3.1, 0); put('bench', lx + 3.1, lz + s * q, Math.PI / 2); if (q % 16 === 0) { put('bin', lx + s * q + 1.6, lz + 3.1); lampList.push({ x: lx + s * (q + 4), z: lz - 3.2, yaw: Math.PI, sm: 1 }); lampList.push({ x: lx - 3.2, z: lz + s * (q + 4), yaw: -Math.PI / 2, sm: 1 }); } }
    openSites.push({ x: lx + 30, z: lz - 30, used: false }, { x: lx - 30, z: lz + 30, used: false }); streetFurn(lx, lz);
  }

  function genPlaza(lx, lz, chunk, li) {
    lot(chunk, lx, lz, 43, L.GRANITE, C.one);
    const b = newB(chunk, 'Anıt kule'); b.landmark = true; const kind = li % 3;
    if (kind === 0) {                                                         // en yüksek bina: yukarı doğru incelen, köşeleri çentikli
      const Ht = rng.range(300, 345), s = rng.pick([0, 6]), t = tintOf(s), fr = [0, 0.3, 0.55, 0.76, 0.92, 1], bw = [9, 8, 6.5, 5, 3.5]; let y = CURB + 8;
      vol(b, lx - 32, lz - 32, lx + 32, lz + 32, CURB, y, 13, tintOf(13), { ph: 1, pl: L.STONE, garden: true });
      const y0 = y; for (let k = 0; k < 5; k++) { const h = Math.round(bw[k] * 2) * BAY / 2, n = BAY * (k < 3 ? 2 : 1), yb = y0 + Math.round(Ht * fr[k + 1] / FLOOR) * FLOOR; vol(b, lx - h, lz - h + n, lx + h, lz + h - n, y, yb, s, t, { ph: 1.4, pl: L.PANEL }); vol(b, lx - h + n, lz - h, lx + h - n, lz + h, y, yb + 2 * FLOOR, s, t, { ph: 1.4, pl: L.PANEL }); y = yb; }
      y += 2 * FLOOR; mark(b, 'props', (pb) => { cyl(pb, lx, y, lz, 2.6, 10, C.steel, 0, 2.2, 16); cyl(pb, lx, y + 10, lz, 1.5, 24, C.white, 0, 0.7, 12); cyl(pb, lx, y + 34, lz, 0.5, 34, C.mastRed, 0, 0.12, 8); }); addCollider(b, lx - 2, y, lz - 2, lx + 2, y + 60, lz + 2);
      ext(b, lx - 30, lz - 30, lx + 30, lz + 30, y + 66, 900); addDot(b, lx, y + 69, lz, D_RED, 10, 1.9, rng.next());
    } else if (kind === 1) {                                                  // televizyon kulesi
      mark(b, 'w', (g) => { const n = 24, prof = [[0, 10], [14, 7.6], [60, 5.9], [158, 4.6]]; for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < n; i++) { const a = -i / n * TAU, c = -(i + 1) / n * TAU, p = prof[k], q = prof[k + 1]; const na = (a + c) / 2; g.quad(lx + Math.cos(a) * p[1], p[0], lz + Math.sin(a) * p[1], lx + Math.cos(c) * p[1], p[0], lz + Math.sin(c) * p[1], lx + Math.cos(c) * q[1], q[0], lz + Math.sin(c) * q[1], lx + Math.cos(a) * q[1], q[0], lz + Math.sin(a) * q[1], Math.cos(na), 0.03, Math.sin(na), 0, 0, 0, 0, 1, 1, 1, L.CONCRETE); } });
      const rg = (r, y0, y1, s, t) => { const p = []; for (let i = 0; i < 28; i++) { const a = -i / 28 * TAU; p.push([lx + Math.cos(a) * r, lz + Math.sin(a) * r]); } poly(b, p, y0, y1, s, t, { pc: C.white }); };
      mark(b, 'props', (pb) => { cyl(pb, lx, 152, lz, 5, 8, C.pod, 0, 16.5, 28); cyl(pb, lx, 171.2, lz, 13.8, 4, C.pod, 0, 9, 28); cyl(pb, lx, 184, lz, 4.2, 44, C.white, 0, 1.6, 16); for (let q = 0; q < 6; q++) cyl(pb, lx, 228 + q * 9, lz, 1.0 - q * 0.13, 9, q % 2 ? C.white : C.mastRed, 0, 0.9 - q * 0.13, 10); });
      rg(16.6, 160, 163.5, 0, C.white); rg(13.8, 163.5, 170, 8, C.white); rg(8, 174, 184, 14, C.white);
      addCollider(b, lx - 7, 0, lz - 7, lx + 7, 158, lz + 7); addCollider(b, lx - 2, 184, lz - 2, lx + 2, 282, lz + 2); ext(b, lx - 17, lz - 17, lx + 17, lz + 17, 282, 700);
      addDot(b, lx, 284, lz, D_RED, 10, 1.9, rng.next()); for (let q = 0; q < 8; q++) addDot(b, lx + Math.cos(q * TAU / 8) * 17, 160, lz + Math.sin(q * TAU / 8) * 17, D_WARM, 4, 0, 0);
    } else {                                                                  // gök köprülü ikiz kuleler
      const s = rng.pick([0, 6]), t = tintOf(s), hw = 6 * BAY, off = 7 * BAY, Ht = Math.round(rng.range(230, 270) / FLOOR) * FLOOR, y0 = CURB + 8 + 2 * FLOOR;
      vol(b, lx - 41.6, lz - 24, lx + 41.6, lz + 24, CURB, CURB + 8, 13, tintOf(13), { top: 'none' }); vol(b, lx - 41.6, lz - 24, lx + 41.6, lz + 24, CURB + 8, y0, 3, tintOf(3), { garden: true });
      for (const sx of [-1, 1]) { const cx = lx + sx * off; vol(b, cx - hw, lz - hw + BAY, cx + hw, lz + hw - BAY, y0, y0 + Ht, s, t, { ph: 1.6, pl: L.PANEL }); vol(b, cx - hw + BAY, lz - hw, cx + hw - BAY, lz + hw, y0, y0 + Ht + 2 * FLOOR, s, t, { ph: 1.6, pl: L.PANEL }); roofProps(b, cx - hw + BAY, lz - hw + BAY, cx + hw - BAY, lz + hw - BAY, y0 + Ht + 2 * FLOOR, { mast: true, noSite: true }); }
      const yb = y0 + Math.round(Ht * 0.6 / FLOOR) * FLOOR; vol(b, lx - off + hw - 1, lz - 2 * BAY, lx + off - hw + 1, lz + 2 * BAY, yb, yb + 2 * FLOOR, 8, tintOf(8), { f: [8, 8, -1, -1], ph: 0.8, pl: L.PANEL });
    }
    finish(b); b.maxHp = b.hp = Math.round(b.maxHp * 1.6); b.pts = 1500; landmarks.push(b);
    for (let k = 0; k < 14; k++) { const a = (k + 0.5) / 14 * TAU, r = 41; treeList.push({ x: lx + clamp(Math.cos(a) * r * 1.4, -r, r), z: lz + clamp(Math.sin(a) * r * 1.4, -r, r), s: rng.range(0.7, 0.95), c: rng.pick(PAL.tree), k: 0 }); }
    for (let k = 0; k < 6; k++) put('bench', lx + rng.range(-36, 36), lz + rng.sign() * 38, 0); streetFurn(lx, lz);
  }

  const fountains = [];
  /* Kaldırım donanımı: lambalar, ağaçlar, banklar, çöp kutuları, duraklar, park etmiş arabalar */
  function streetFurn(lx, lz, ind) {
    const S = 48.9;                                                          // ada merkezinden kaldırımın dış çizgisine
    for (let f = 0; f < 4; f++) {
      const P = (a, d) => f === 0 ? [lx + a, lz + d] : f === 1 ? [lx - a, lz - d] : f === 2 ? [lx + d, lz - a] : [lx - d, lz + a], yaw = [Math.PI, 0, -Math.PI / 2, Math.PI / 2][f];
      for (const a of [-32, 0, 32]) { const q = P(a, S); lampList.push({ x: q[0], z: q[1], yaw }); }
      if (!ind) for (const a of [-40, -24, -16, -8, 8, 16, 24, 40]) if (rng.chance(0.62)) { const q = P(a + rng.range(-0.6, 0.6), S - 0.3); treeList.push({ x: q[0], z: q[1], s: rng.range(0.62, 0.86), c: rng.pick(PAL.tree), k: rng.int(0, 1), st: 1 }); }
      if (rng.chance(0.5)) { const q = P(rng.pick([-28, -12, 12, 28]), S - 0.5); put('bin', q[0], q[1], yaw); }
      if (!ind && rng.chance(0.35)) { const q = P(rng.pick([-20, 4, 20]), S - 0.7); put('bench', q[0], q[1], yaw); }
      if (!ind && rng.chance(0.16)) { const q = P(-36, S - 1.2); put('stop', q[0], q[1], yaw); }
      if (rng.chance(0.2)) { const q = P(rng.pick([-44, 44]), S - 0.2); put('hydrant', q[0], q[1], yaw); }
      if (!ind && rng.chance(0.12)) { const q = P(34, S - 2.2); put('kiosk', q[0], q[1], yaw, rng.pick(PAL.awn)); }
      for (let a = -36; a <= 36; a += 6) if (rng.chance(ind ? 0.2 : 0.52)) { const q = P(a + rng.range(-0.3, 0.3), 51.55 + rng.range(-0.12, 0.12)); parkSpots.push({ x: q[0], z: q[1], yaw: yaw + Math.PI / 2 + (rng.chance(0.06) ? Math.PI : 0), k: rng.next(), c: rng.pick(PAL.car) }); }
    }
  }

  function genCells() {
    let li = sectorIdx;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const t = cellType[j * N + i], x0 = -HALF + i * PITCH, z0 = -HALF + j * PITCH, lx = x0 + PITCH / 2, lz = z0 + PITCH / 2, chunk = Math.floor(i / CH) + '_' + Math.floor(j / CH);
      roadStrips(chunk, x0, z0, t === T_RIVER); fine = t === T_PLAZA ? '' : 'f' + (i >> 1) + '_' + (j >> 1);
      if (t === T_RIVER) continue;
      if (t === T_PARK) genPark(lx, lz, chunk);
      else if (t === T_PLAZA) genPlaza(lx, lz, chunk, li++);
      else if (t === T_IND) genIndustrial(lx, lz, chunk, i, j);
      else { const H = heightAt(lx, lz); if (H >= 100) genTower(lx, lz, H, chunk); else if (H >= 52) genQuad(lx, lz, H, chunk); else if (H >= 17 && rng.chance(0.8)) genPerim(lx, lz, H, chunk); else genHouses(lx, lz, H, chunk); }
    }
  }

  /* ---------------- kıyı yolu, nehir, köprüler ---------------- */
  const YB = WATER_Y - 3, GATE = 600;                                          // GATE: üs köprüsünün ekseni
  function railing(x0, z0, x1, z1) { const l = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(l / 6)), yaw = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; put('rail', lerp(x0, x1, t), lerp(z0, z1, t), yaw, [l / n / 6, 1, 1]); } }
  function promenade(chunk, x0, z0, x1, z1, side) {                            // side: suya bakan yön: 0 +z, 1 −z, 2 +x, 3 −x
    const g = gb(chunk, 'gnd'), w = gb(chunk, 'w'), k = C.kerb; rect(g, x0, z0, x1, z1, CURB, C.one, L.WALK);
    const f = [[x0, z1, x1, z1], [x1, z0, x0, z0], [x1, z1, x1, z0], [x0, z0, x0, z1]], o = side ^ 1, a = f[side], b = f[o];
    vwall(w, a[0], a[1], a[2], a[3], YB, CURB + 0.02, C.one, L.STONE); vwall(g, b[0], b[1], b[2], b[3], 0, CURB, k, L.CONCRETE);
    const s = 0.4, r = side === 0 ? [x0, z1 - s, x1, z1] : side === 1 ? [x0, z0, x1, z0 + s] : side === 2 ? [x1 - s, z0, x1, z1] : [x0, z0, x0 + s, z1]; w.box(r[0], CURB, r[1], r[2], CURB + 0.18, r[3], k, L.STONE);
    const m = 0.2; railing(...(side === 0 ? [x0, z1 - m, x1, z1 - m] : side === 1 ? [x0, z0 + m, x1, z0 + m] : side === 2 ? [x1 - m, z0, x1 - m, z1] : [x0 + m, z0, x0 + m, z1]));
    const L0 = side < 2 ? x1 - x0 : z1 - z0; for (let q = 12; q < L0 - 6; q += 20) { const x = side < 2 ? x0 + q : (side === 2 ? x0 + 1.1 : x1 - 1.1), z = side < 2 ? (side === 0 ? z0 + 1.1 : z1 - 1.1) : z0 + q; if ((q / 20 | 0) % 2) lampList.push({ x, z, yaw: [0, Math.PI, Math.PI / 2, -Math.PI / 2][side] }); else treeList.push({ x, z, s: rng.range(0.65, 0.9), c: rng.pick(PAL.tree), k: rng.int(0, 1), st: 1 }); if (rng.chance(0.4)) put('bench', side < 2 ? x + 7 : (side === 2 ? x1 - 1.6 : x0 + 1.6), side < 2 ? (side === 0 ? z1 - 1.6 : z0 + 1.6) : z + 7, [Math.PI, 0, -Math.PI / 2, Math.PI / 2][side]); }
  }
  function genRiver() {
    const o = C.one, pb = gb('x', 'props'), w = gb('x', 'w');
    for (let j = 0; j < N; j++) { const z0 = -HALF + j * PITCH + 13, z1 = z0 + PITCH - 26, ch = Math.floor(riverI / CH) + '_' + Math.floor(j / CH); promenade(ch, rx0 + RH, z0, rw0, z1, 2); promenade(ch, rw1, z0, rx1 - RH, z1, 3); }
    /* dış çevre: kıyı yolunun dış yarısı ve gezinti yolu */
    const seg = (a0, a1, side) => { for (let a = a0; a < a1 - 1; a += 240) { const b = Math.min(a1, a + 240), ch = 'k' + side + Math.floor(a / 700), g = gb(ch, 'gnd'); if (side === 1) { rect(g, a, -HALF - RH, b, -HALF, 0, o, L.ROAD); promenade(ch, a, -E, b, -HALF - RH, 1); } else if (side === 0) { rect(g, a, HALF, b, HALF + RH, 0, o, L.ROAD); if (a < GATE - 12 && b > GATE + 12) { promenade(ch, a, HALF + RH, GATE - 12, E, 0); promenade(ch, GATE + 12, HALF + RH, b, E, 0); } else promenade(ch, a, HALF + RH, b, E, 0); } else if (side === 3) { rect(g, -HALF - RH, a, -HALF, b, 0, o, L.ROAD); promenade(ch, -E, a, -HALF - RH, b, 3); } else { rect(g, HALF, a, HALF + RH, b, 0, o, L.ROAD); const q = typeof Terrain !== 'undefined' ? Terrain.DECK.hw : 0;
      if (q && a < -q && b > -q) promenade(ch, HALF + RH, a, E, -q, 2); if (q && a < q && b > q) promenade(ch, HALF + RH, q, E, b, 2); else if (!q || b <= -q || a >= q) promenade(ch, HALF + RH, a, E, b, 2); if (q && a < 0 && b > 0) { vwall(gb(ch, 'w'), E, q, E, -q, YB, -0.02, o, L.STONE); for (const s of [-1, 1]) gb(ch, 'w').box(HALF + RH, -0.3, Math.min(s * q, s * (q + 0.3)), E, CURB + 0.18, Math.max(s * q, s * (q + 0.3)), C.kerb, L.STONE); } } } };
    for (const s of [0, 1]) { seg(-HALF - RH, rw0, s); seg(rw1, HALF + RH, s); }
    seg(-HALF - RH, HALF + RH, 2); seg(-HALF - RH, HALF + RH, 3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const x = sx * (HALF + 13), z = sz * (HALF + 13); rect(gb('x', 'gnd'), x - 3, z - 3, x + 3, z + 3, CURB, o, L.WALK); }
    /* nehrin şehre girip çıktığı yerdeki yan duvarlar ve köprüler */
    for (let k = 0; k <= N; k++) {
      const zc = -HALF + k * PITCH, x0 = rx0 + RH, x1 = rx1 - RH, ch = Math.floor(riverI / CH) + '_' + Math.min(3, Math.floor(k / CH)), g = gb(ch, 'gnd'), wb = gb(ch, 'w'), pp = gb(ch, 'props');
      rect(g, x0, zc - RH, x1, zc + RH, 0, o, L.ROAD);
      for (const s of [-1, 1]) {
        const a = zc + s * RH, b = zc + s * 13; rect(g, x0, Math.min(a, b), x1, Math.max(a, b), CURB, o, L.WALK); if (s > 0) vwall(g, x1, a, x0, a, 0, CURB, C.kerb, L.CONCRETE); else vwall(g, x0, a, x1, a, 0, CURB, C.kerb, L.CONCRETE);
        /* basık kemerli yan yüz */
        const n = 14, W = rw1 - rw0, ym = -1.1; for (let q = 0; q < n; q++) { const u0 = q / n, u1 = (q + 1) / n, yy = (u) => ym - 2.6 * Math.pow(Math.abs(u - 0.5) * 2, 3), xa = rw0 + u0 * W, xb = rw0 + u1 * W, c = C.concrete; if (s > 0) wb.quad(xa, yy(u0), b, xb, yy(u1), b, xb, CURB + 0.35, b, xa, CURB + 0.35, b, 0, 0, 1, 0, 0, 0, 0, 1, 1, 1, L.STONE); else wb.quad(xb, yy(u1), b, xa, yy(u0), b, xa, CURB + 0.35, b, xb, CURB + 0.35, b, 0, 0, -1, 0, 0, 0, 0, 1, 1, 1, L.STONE); if (s > 0) wb.quad(xa, yy(u0), zc - 13, xb, yy(u1), zc - 13, xb, yy(u1), zc + 13, xa, yy(u0), zc + 13, 0, -1, 0, 0, 0, 0, 0, c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, L.CONCRETE); }
        wb.box(rw0, CURB, Math.min(b, b - s * 0.35), rw1, CURB + 0.35, Math.max(b, b - s * 0.35), C.kerb, L.STONE); railing(rw0, b - s * 0.18, rw1, b - s * 0.18);
        for (const px of [rw0 + 14, (rw0 + rw1) / 2, rw1 - 14]) lampList.push({ x: px, z: b - s * 0.9, yaw: s > 0 ? 0 : Math.PI });
      }
      addCollider(null, rw0, -1.6, zc - 13, rw1, 0, zc + 13); void pp;
    }
    for (const x of [rw0, rw1]) for (const s of [-1, 1]) { const z = s * (HALF + 13), a = x === rw0 ? [x, z + 3, x, z - 3] : [x, z - 3, x, z + 3]; vwall(w, a[0], a[1], a[2], a[3], YB, CURB, o, L.STONE); }
    /* eğik askılı köprü */
    const zc = -HALF + Math.round(N / 2) * PITCH, xc = (rx0 + rx1) / 2;
    for (const s of [-1, 1]) {
      const z = zc + s * 15.2; pb.box(xc - 1.7, YB, z - 1.7, xc + 1.7, 30, z + 1.7, C.white); beam(pb, xc, 29, z, xc, 86, zc + s * 7.5, 2.9, C.white); addCollider(null, xc - 1.8, WATER_Y, z - 1.8, xc + 1.8, 60, z + 1.8);
      for (let q = 0; q < 8; q++) for (const dir of [-1, 1]) { const h = 44 + q * 5.2, zz = zc + s * lerp(15.2, 7.5, (h - 29) / 57); beam(pb, xc, h, zz, xc + dir * (8 + q * 5.2), 0.6, zc + s * 12.7, 0.2, C.white); }
      addDot(null, xc, 87.5, zc + s * 7.5, D_RED, 8, 1.7, s * 0.25 + 0.5);
    }
    pb.box(xc - 1.3, 33, zc - 14.6, xc + 1.3, 36, zc + 14.6, C.white, 0, true); pb.box(xc - 1.3, 82, zc - 8.4, xc + 1.3, 85, zc + 8.4, C.white, 0, true); addCollider(null, xc - 1.4, 33, zc - 14.6, xc + 1.4, 36, zc + 14.6);
  }

  function crane(pb, x, z, dir) {
    const c = C.crane;
    for (const sx of [-9, 9]) for (const sz of [-11, 11]) { pb.box(x + sx - 0.8, 1.2, z + sz - 0.8, x + sx + 0.8, 40, z + sz + 0.8, c); pb.box(x + sx - 1.1, 0, z + sz - 2.2, x + sx + 1.1, 1.3, z + sz + 2.2, C.dark); }
    for (const sz of [-11, 11]) { beam(pb, x - 9, 14, z + sz, x + 9, 38, z + sz, 0.7, c); beam(pb, x + 9, 14, z + sz, x - 9, 38, z + sz, 0.7, c); pb.box(x - 9, 13, z + sz - 0.6, x + 9, 14.4, z + sz + 0.6, c, 0, true); }
    pb.box(x - 10, 38, z - 12, x + 10, 40.4, z + 12, c, 0, true);
    const bx0 = Math.min(x + dir * 62, x - dir * 26), bx1 = Math.max(x + dir * 62, x - dir * 26);
    for (const s of [-1.9, 1.9]) { pb.box(bx0, 41, z + s - 0.35, bx1, 43.6, z + s + 0.35, c, 0, true); } for (let q = bx0 + 2; q < bx1; q += 5) pb.box(q, 41.4, z - 1.9, q + 0.4, 41.9, z + 1.9, c, 0, true);
    pb.box(x - 1.1, 43.6, z - 2.4, x + 1.1, 63, z - 1.3, c); pb.box(x - 1.1, 43.6, z + 1.3, x + 1.1, 63, z + 2.4, c); pb.box(x - 1.1, 61, z - 2.4, x + 1.1, 63, z + 2.4, c);
    for (const s of [-1.9, 1.9]) { beam(pb, x, 62, z + s, x + dir * 58, 43.6, z + s, 0.28, C.dark); beam(pb, x, 62, z + s, x + dir * 30, 43.6, z + s, 0.28, C.dark); beam(pb, x, 62, z + s, x - dir * 24, 43.6, z + s, 0.28, C.dark); }
    pb.box(x - dir * 22 - 3.4, 43.6, z - 2.6, x - dir * 22 + 3.4, 47.6, z + 2.6, C.white); const tx = x + dir * 34; pb.box(tx - 2, 39.8, z - 2.4, tx + 2, 41, z + 2.4, C.dark, 0, true); for (const s of [-1.4, 1.4]) pb.box(tx - 0.06, 16.4, z + s - 0.06, tx + 0.06, 40, z + s + 0.06, C.dark); pb.box(tx - 1.2, 15.8, z - 6.1, tx + 1.2, 16.4, z + 6.1, C.yellow, 0, true); pb.box(tx - 1.22, 13.2, z - 6.1, tx + 1.22, 15.8, z + 6.1, PAL.cont[1], 0, true);
    pb.box(x + dir * 20 - 1.6, 37, z - 1.4, x + dir * 20 + 1.6, 40, z + 1.4, C.white, 0, true);
    addCollider(null, x - 10, 34, z - 12, x + 10, 43.6, z + 12); for (const sx of [-9, 9]) for (const sz of [-11, 11]) addCollider(null, x + sx - 1, 0, z + sz - 1.2, x + sx + 1, 38, z + sz + 1.2);
    addCollider(null, bx0, 41, z - 2.3, bx1, 43.6, z + 2.3); addDot(null, x, 64, z, D_RED, 7, 1.5, Math.abs(z * 0.013) % 1); addDot(null, x + dir * 60, 44.5, z, D_WHITE, 4, 0, 0);
  }

  /* Konteyner gemisi: gövde kesitlerden örülür (küpeşte açılımı, yumrubaş), arkada köprü üstü */
  function ship(pb, x, z, alt) {
    const hull = alt ? C.hullB : C.hullA, wl = WATER_Y, y1 = 8, secs = [[-72, 9, 10.5], [-66, 11, 12], [-40, 12, 12.2], [30, 12, 12.2], [52, 9, 11.6], [68, 4, 8.4], [82, 0.3, 3.2]], rows = [];
    for (const s of secs) { const r = []; for (const q of [[-1, 1], [-1, 0.5], [-0.96, 0], [-0.8, -1], [0.8, -1], [0.96, 0], [1, 0.5], [1, 1]]) { const top = q[1] === 1, w = top ? s[2] : q[1] === 0.5 ? lerp(s[1], s[2], 0.5) : s[1], y = top ? y1 + (s[0] > 45 ? (s[0] - 45) * 0.09 : 0) : q[1] === 0.5 ? wl + 5 : q[1] === 0 ? wl + 0.8 : wl - 3; r.push([x + Math.sign(q[0]) * w * Math.abs(q[0]), y, z + s[0], 0, 0, q[1] <= 0 ? lin('#7a2a22') : hull]); } rows.push(r); }
    pb.patch(rows, hull, 0, true); pb.prism([[x - 10.5, z - 72], [x + 10.5, z - 72], [x + 10.5, z - 71.9], [x - 10.5, z - 71.9]], wl - 3, y1, hull);
    pb.prism([[x - 12, z - 72], [x + 12, z - 72], [x + 12, z + 32], [x + 11, z + 52], [x + 8, z + 68], [x, z + 81], [x - 8, z + 68], [x - 11, z + 52], [x - 12, z + 32]], y1 - 0.4, y1, C.deck);
    const wh = C.white; pb.box(x - 10, y1, z - 66, x + 10, 24, z - 52, wh); for (let f = 0; f < 5; f++) { pb.box(x - 10.05, y1 + 1.6 + f * 3.1, z - 64.5, x + 10.05, y1 + 2.5 + f * 3.1, z - 53.5, C.dark, 0, true); pb.box(x - 8.8, y1 + 1.6 + f * 3.1, z - 66.05, x + 8.8, y1 + 2.5 + f * 3.1, z - 51.95, C.dark, 0, true); }
    pb.box(x - 13, 24, z - 60, x + 13, 27, z - 52.5, wh, 0, true); pb.box(x - 12.6, 25, z - 59.6, x + 12.6, 26.4, z - 52.4, C.dark, 0, true); pb.box(x - 6, 27, z - 60, x + 6, 27.6, z - 54, wh); cyl(pb, x, 27, z - 57, 0.5, 9, wh, 0, 0.2, 8); pb.box(x - 3, 24, z - 66, x + 3, 33, z - 61, alt ? C.crane : C.hullB); pb.box(x - 3.02, 29, z - 66.02, x + 3.02, 30.6, z - 60.98, wh);
    for (let r = 0; r < 7; r++) for (let q = 0; q < 9; q++) { const n = rng.int(2, 5), cz = z - 42 + r * 13, cx = x - 9.9 + q * 2.48; if (Math.abs(cx - x) > 11 - Math.max(0, cz - z - 30) * 0.2) continue; for (let k = 0; k < n; k++) contList.push({ x: cx, y: y1 + 1.3 + k * 2.6, z: cz, rot: Math.PI / 2, c: rng.pick(PAL.cont) }); }
    addCollider(null, x - 12, WATER_Y - 2, z - 72, x + 12, 17, z + 60); addCollider(null, x - 10, 8, z - 66, x + 10, 33, z - 52);
    addDot(null, x, 37, z - 57, D_WHITE, 5, 0, 0); addDot(null, x, 14, z + 80, D_RED, 4, 0, 0);
  }

  function genHarbor() {
    const pb = gb('x', 'props'), g = gb('x', 'gnd'), w = gb('x', 'w'), o = C.one, xs = [-HALF + 430, 30, HALF - 430]; let alt = false;
    for (let x of xs) {
      if (x + 75 > rx0 && x - 75 < rx1) x = rx1 + 130;
      const p = { x0: x - 55, x1: x + 55, z0: E - 0.5, z1: HALF + 240 }; piers.push(p);
      rect(g, p.x0, E, p.x1, p.z1, 0, o, L.CONCRETE); vwall(w, p.x1, p.z1, p.x1, E, YB, 0.02, o, L.CONCRETE); vwall(w, p.x0, E, p.x0, p.z1, YB, 0.02, o, L.CONCRETE); vwall(w, p.x0, p.z1, p.x1, p.z1, YB, 0.02, o, L.CONCRETE);
      for (const q of [p.x0, p.x1 - 0.7]) w.box(q, 0, E, q + 0.7, 0.3, p.z1, C.yellow, L.CONCRETE); w.box(p.x0, 0, p.z1 - 0.7, p.x1, 0.3, p.z1, C.yellow, L.CONCRETE);
      for (let q = E + 8; q < p.z1; q += 14) for (const e of [p.x0 - 0.25, p.x1 + 0.25]) { pb.box(e - 0.35, WATER_Y - 0.5, q - 0.6, e + 0.35, -0.4, q + 0.6, C.dark); cyl(pb, e + (e < x ? 1.4 : -1.4), 0, q + 7, 0.28, 0.7, C.dark, 0, 0.36, 10); }
      crane(pb, p.x0 + 16, p.z0 + 60, -1); crane(pb, p.x0 + 16, p.z0 + 160, -1);
      for (let row = 0; row < 8; row++) for (let col = 0; col < 2; col++) {
        if (rng.chance(0.25)) continue; const cx = x + 8 + col * 22, cz = p.z0 + 24 + row * 21, hN = rng.int(1, 4);
        for (let k = 0; k < hN; k++) { contList.push({ x: cx, y: 1.3 + k * 2.6, z: cz, rot: Math.PI / 2, c: rng.pick(PAL.cont) }); contList.push({ x: cx + 2.6, y: 1.3 + k * 2.6, z: cz, rot: Math.PI / 2, c: rng.pick(PAL.cont) }); }
        addCollider(null, cx - 1.3, 0, cz - 6.1, cx + 3.9, hN * 2.6, cz + 6.1);
      }
      tankSites.push({ x: x + 40, z: p.z1 - 26, used: false }, { x: x + 40, z: p.z1 - 52, used: false }); ship(pb, p.x0 - 22, p.z0 + 110, alt); alt = !alt;
      for (let q = 0; q < 5; q++) lampList.push({ x: p.x1 - 1, z: p.z0 + 22 + q * 44, yaw: Math.PI / 2, y: 0 });
    }
  }

  /* Üs adası: pist, apron, hangarlar (base.js). Şehrin rastgele dizisini bozmamak için kendi üretecini kullanır */
  function baseBridge() {
    const g = gb('u', 'gnd'), w = gb('u', 'w'), o = C.one, z0 = E, z1 = BASE.iz0, W = 12, mid = (z0 + z1) / 2, H = z1 - z0; piers.push({ x0: GATE - W, x1: GATE + W, z0: E - 0.5, z1: BASE.iz0 + 0.5 });
    rect(g, GATE - RH, HALF + RH, GATE + RH, 2060, 0, o, L.ROAD);
    for (const s of [-1, 1]) {
      const a = GATE + s * RH, b = GATE + s * W; rect(g, Math.min(a, b), HALF + RH, Math.max(a, b), z1 + 6, 0, o, L.CONCRETE);
      const p0 = Math.min(b, b - s * 0.42), p1 = Math.max(b, b - s * 0.42); w.box(p0, 0, z0 - 0.2, p1, 0.62, z1 + 4, C.kerb, L.STONE); addCollider(null, p0, -1.6, z0, p1, 1.15, z1 + 4); railing(b - s * 0.2, z0, b - s * 0.2, z1 + 4);
      /* kemerli yan yüz: beş açıklık */
      const n = 60; for (let q = 0; q < n; q++) { const u0 = q / n, u1 = (q + 1) / n, f = (u) => { const t = Math.abs(((u * 5) % 1) - 0.5) * 2; return -0.95 - 3.4 * Math.pow(t, 4); }, za = z0 + u0 * H, zb = z0 + u1 * H, ya = f(u0 + 1e-5), yb = f(u1 - 1e-5); if (s > 0) w.quad(b, ya, zb, b, yb, za, b, 0.62, za, b, 0.62, zb, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, L.STONE); else w.quad(b, ya, za, b, yb, zb, b, 0.62, zb, b, 0.62, za, -1, 0, 0, 0, 0, 0, 0, 1, 1, 1, L.STONE); }
      for (let q = 1; q < 5; q++) { const z = z0 + H * q / 5; w.box(b - s * 1.2 - 1.4, YB, z - 2.2, b - s * 1.2 + 1.4, -3.4, z + 2.2, C.concrete, L.STONE); }
      for (let q = 0; q < 9; q++) lampList.push({ x: b - s * 1.0, z: z0 + 16 + q * 31, yaw: s > 0 ? Math.PI / 2 : -Math.PI / 2, y: 0 });
    }
    { const c = C.concrete, d = 0.7; w.quad(GATE - W, -0.95, z0, GATE + W, -0.95, z0, GATE + W, -0.95, z1, GATE - W, -0.95, z1, 0, -1, 0, 0, 0, 0, 0, c[0] * d, c[1] * d, c[2] * d, L.CONCRETE); }
    addCollider(null, GATE - W, -1.6, z0, GATE + W, 0, z1); void mid;
  }
  function genBase() {
    baseBridge(); piers.push({ x0: BASE.ix0, x1: BASE.ix1, z0: BASE.iz0, z1: BASE.iz1 });
    Base.generate({
      gb: (key) => gb('u', key), cyl, beam, addCollider, trees: treeList, lamps: lampList, conts: contList, treeTints: PAL.tree, contTints: PAL.cont,
      dot(x, y, z, c, s, period, phase) { dayDots.push({ x, y, z, c, s, period: period || 0, phase: phase || 0 }); }
    });
  }

  /* ---------------- malzemeler ve sahne ---------------- */
  function makeMaterials(T) {
    const night = preset.windowGlow > 0, m = {};
    Mats.sync(preset, Gfx.quality === 'low' || Gfx.quality === 'medium' ? 0 : 1);
    m.fac = Mats.facadeMat(); m.w = Mats.worldMat();
    m.props = Gfx.std({ vertexColors: true, roughness: 0.62, metalness: 0.15 }, { env: true, glow: night ? 1 : 0 });
    m.sign = Gfx.std({ map: T.signs, emissiveMap: T.signs, emissive: 0xffffff, emissiveIntensity: preset.signGlow, vertexColors: true }, { lambert: true });
    m.decal = Gfx.std({ map: T.decals, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { lambert: true });
    m.runway = Gfx.std({ map: T.runway, vertexColors: true, roughness: 0.85 }, { env: true });
    m.grass = Gfx.std({ map: T.grass, vertexColors: true }, { lambert: true });
    m.apron = Gfx.std({ map: T.apron, vertexColors: true, roughness: 0.8 }, { env: true });
    m.leaf = Mats.leafMat(); m.small = Gfx.std({ vertexColors: true, roughness: 0.55, metalness: 0.2 }, { env: true, see: true, glow: night ? 1 : 0 });
    m.cont = Gfx.std({ map: contTex(), roughness: 0.55, metalness: 0.3 }, { env: true });
    return m;
  }
  let _cont = null;
  function contTex() {                                                          // oluklu konteyner sacı
    if (_cont) return _cont; const c = makeCanvas(512, 128), g = c.getContext('2d'), r = new RNG(5); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 512, 128);
    for (let x = 0; x < 512; x += 12) { const q = g.createLinearGradient(x, 0, x + 12, 0); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(0.3, 'rgba(255,255,255,.2)'); q.addColorStop(0.7, 'rgba(255,255,255,.1)'); q.addColorStop(1, 'rgba(0,0,0,.34)'); g.fillStyle = q; g.fillRect(x, 6, 12, 116); }
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(0, 0, 512, 5); g.fillRect(0, 123, 512, 5); g.fillRect(0, 0, 7, 128); g.fillRect(505, 0, 7, 128);
    for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(80,40,20,' + r.range(0.05, 0.2) + ')'; g.fillRect(r.next() * 512, r.next() * 128, r.range(1, 5), r.range(3, 30)); }
    return (_cont = canvasTexture(c, true, false, 4));
  }

  function buildMeshes() {
    const flatKeys = { gnd: 1, runway: 1, grass: 1, apron: 1, sign: 1, decal: 1 };
    for (const b of builders.values()) {
      if (b.n === 0) continue;
      const geo = b.build(false), key = b.key, mesh = new THREE.Mesh(geo, key === 'gnd' || key === 'wd' ? mats.w : (mats[key] || mats.props));
      mesh.castShadow = !flatKeys[key]; mesh.receiveShadow = key !== 'sign'; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false;
      mesh.userData.key = key; if (key === 'decal') mesh.renderOrder = 1;
      if (thin && (key === 'det' || key === 'wd')) mesh.castShadow = false; b.mesh = mesh; group.add(mesh);
      if (key === 'fac' && !thin) { const z = new THREE.Mesh(geo, Gfx.depthMat); z.renderOrder = -10; z.matrixAutoUpdate = z.matrixWorldAutoUpdate = false; z.castShadow = false; z.userData.keep = true; group.add(z); }      // önce yalnızca derinlik: pahalı yüzey kodu görünmeyen piksellerde çalışmaz
      if (b.fine) { const s = geo.boundingSphere; lods.push({ mesh, x: s.center.x, z: s.center.z, far: (key === 'det' ? 520 : key === 'wd' ? 620 : thin ? 900 : 2000) + s.radius, fixed: key === 'props' }); Gfx.nearOnly.add(mesh); mesh.userData.det = key !== 'props'; }
      b.pos = b.nor = b.uv = b.col = b.idx = null; if (b.glow) b.glow = [];
    }
    Sea.build([{ x0: -E, z0: -E, x1: rw0, z1: E }, { x0: rw1, z0: -E, x1: E, z1: E }].concat(piers), preset.water); Deep.sector([{ x0: -E, z0: -E, x1: rw0, z1: E }, { x0: rw1, z0: -E, x1: E, z1: E }].concat(piers));
  }

  const _ic = new THREE.Color();
  /* Küçük nesneler: her tür bir serpme alanıdır (scatter.js). far: görünme uzaklığı (kaliteyle ölçeklenir) */
  /* lo: uzakta ve gölgede kullanılan sade kopya, at: ona geçilen uzaklık */
  function addInstanced(geo, mat, items, far, cast, setup, cell, h, lo, at) { if (!items.length) return; const f = new Scatter.Field(items, setup, { cell: cell || 80, r: 6, h: h || 5 }); if (lo) f.view(geo, mat, 0, at).view(lo, mat, at, far); else f.view(geo, mat, 0, far); if (cast && (!thin || cast === 2)) f.shadow(lo || geo, mat); }
  const put4 = (mesh, i, it, s) => mesh.setMatrixAt(i, mat4(it.x, it.y || 0, it.z, 0, it.yaw || 0, 0, s, s, s));

  /* Ağaç geometrisi: gövde + dallar + yaprak kartları (k: 0-1 yapraklı, 2 çam, 3 çalı) */
  function treeGeo(kind, cards) {
    const g = new GeoBuilder(false), r = new RNG(700 + kind * 13), T = [C.trunk[0] * 3.4, C.trunk[1] * 2.2, C.trunk[2] * 4.2], leaf = [1, 1, 1], u0 = (kind % 2) * 0.5, v1 = 1 - (kind >> 1) * 0.5;
    const NS = cards > 20 ? 6 : cards > 6 ? 5 : 3, tr = (x0, y0, z0, x1, y1, z1, a, b2, ns) => { const n = ns || NS, d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0), l = d.length(); const m = new THREE.Matrix4().compose(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), v0 = g.n; g.add(new THREE.CylinderGeometry(b2, a, l, n, 1, true), m, T); for (let i = v0; i < g.n; i++) { g.uv[i * 2] = 0.25; g.uv[i * 2 + 1] = 0.75; } };
    const card = (x, y, z, s, cy) => { const a = r.next() * TAU, t = r.range(-0.7, 0.7), cx = Math.cos(a), sz = Math.sin(a), ux = cx * s, uz = sz * s, vx = -sz * Math.sin(t) * s, vy = Math.cos(t) * s, vz = cx * Math.sin(t) * s, v0 = g.n, k = r.range(0.75, 1.12); g.quad(x - ux - vx, y - vy, z - uz - vz, x + ux - vx, y - vy, z + uz - vz, x + ux + vx, y + vy, z + uz + vz, x - ux + vx, y + vy, z - uz + vz, 0, 1, 0, u0 + 0.01, v1 - 0.49, u0 + 0.49, v1 - 0.01, leaf[0] * k, leaf[1] * k, leaf[2] * k); for (let i = v0; i < g.n; i++) { const px = g.pos[i * 3], py = g.pos[i * 3 + 1] - cy, pz = g.pos[i * 3 + 2], l = Math.hypot(px, py * 1.1, pz) || 1; g.nor[i * 3] = px / l; g.nor[i * 3 + 1] = py * 1.1 / l; g.nor[i * 3 + 2] = pz / l; } };
    if (kind < 2) {                                                          // taç: üst üste binen yaprak kümeleri; içler ve altlar koyu, tepeler aydınlık
      const wide = kind === 1, top = wide ? 7.0 : 7.7, CY = wide ? 5.9 : 6.1, B = [[0, CY, 0, wide ? 1.55 : 1.5]], nb = wide ? 6 : 5; for (let i = 0; i < nb; i++) { const a = i / nb * TAU + r.range(-0.25, 0.25), o = (wide ? 1.75 : 1.15) * r.range(0.85, 1.12); B.push([Math.cos(a) * o, (wide ? 5.35 : 5.0) + (i % 2 ? 0.75 : 0) + r.range(-0.2, 0.25), Math.sin(a) * o, r.range(0.95, 1.25)]); } B.push([r.range(-0.35, 0.35), top, r.range(-0.35, 0.35), wide ? 1.0 : 1.1]); if (cards < 20) B.forEach(b => { b[3] *= 0.82; });
      tr(0, 0, 0, 0.12, cards > 6 ? 3.0 : 4.6, 0.05, 0.24, 0.16); for (let i = 0; i < (cards > 20 ? 5 : cards > 6 ? 2 : 0); i++) { const q = B[i + 1]; tr(0.12, 2.7 + (i % 2) * 0.35, 0.05, q[0] * 0.85, q[1] - 0.1, q[2] * 0.85, 0.1, 0.035, cards > 20 ? 6 : 3); }
      const n = Math.round(cards * (cards > 20 ? 1.25 : 1)), at = new THREE.Vector3(); for (let i = 0; i < n; i++) { const q = B[i % B.length]; at.set(r.range(-1, 1), r.range(-0.75, 1), r.range(-1, 1)).normalize(); if (at.x * q[0] + at.z * q[2] < 0) { at.x *= -0.6; at.z *= -0.6; at.normalize(); } const R = q[3] * r.range(0.72, 1.0), x = q[0] + at.x * R, y = q[1] + at.y * R, z = q[2] + at.z * R, v0 = g.n, rel = Math.min(1, Math.hypot(x, (y - CY) * 0.9, z) / 2.7), ao = clamp(0.34 + 0.55 * rel + 0.2 * (y - CY) / 2 + 0.12 * at.y, 0.3, 1.12);
        card(x, y, z, (cards > 20 ? 0.98 : cards > 6 ? 1.62 : 2.45) * r.range(0.82, 1.18), CY - 0.7); for (let j = v0; j < g.n; j++) { const px = g.pos[j * 3], py = g.pos[j * 3 + 1], pz = g.pos[j * 3 + 2]; at.set(px - q[0] * 0.72, py - lerp(CY - 0.7, q[1], 0.7), pz - q[2] * 0.72).normalize(); g.nor[j * 3] = at.x; g.nor[j * 3 + 1] = at.y; g.nor[j * 3 + 2] = at.z; for (let e = 0; e < 3; e++) g.col[j * 3 + e] *= ao; } }
    }
    else if (kind === 9) { tr(0, 0, 0, 0.12, cards > 6 ? 3.0 : 4.6, 0.05, 0.24, 0.16); for (let i = 0; i < (cards > 20 ? 4 : cards > 6 ? 2 : 0); i++) { const a = i / 4 * TAU + 0.4; tr(0.12, 2.8, 0.05, Math.cos(a) * 1.7, 5.4 + i * 0.3, Math.sin(a) * 1.7, 0.11, 0.04, cards > 20 ? 6 : 3); } const n = Math.round(cards * (kind ? 1 : 0.9)); for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + 0.5) / n, a = i * 2.39996, q = Math.sqrt(1 - y * y), R = 2.15 * r.range(0.62, 1.05); card(Math.cos(a) * q * R * (kind ? 1.18 : 0.95), 5.7 + y * R * (kind ? 0.86 : 1.18), Math.sin(a) * q * R * (kind ? 1.18 : 0.95), (cards > 20 ? 1.05 : cards > 6 ? 1.75 : 2.5) * r.range(0.8, 1.2), 5.2); } }
    else if (kind === 2) { tr(0, 0, 0, 0, 8.5, 0, 0.22, 0.05); const n = cards; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, y = 1.4 + k * 8.2, R = (1 - k) * 2.5 + 0.12, a = i * 2.39996; card(Math.cos(a) * R * 0.66, y, Math.sin(a) * R * 0.66, (cards > 20 ? 1.05 : cards > 6 ? 1.7 : 2.4) * (1.05 - k * 0.6), y - 0.8); } }
    else { const n = Math.round(cards * 0.6); for (let i = 0; i < n; i++) { const a = i * 2.39996, y = 0.5 + 1.3 * r.next(), R = 1.1 * Math.sqrt(1 - Math.pow((y - 0.8) / 1.5, 2)); card(Math.cos(a) * R * 0.8, y, Math.sin(a) * R * 0.8, (cards > 20 ? 0.75 : cards > 6 ? 1.2 : 1.7), 0.3); } }
    return g.build(false);
  }
  function furnGeo(kind, lo) {
    const g = new GeoBuilder(true), D = C.dark, S = C.steel, W = C.wood;
    if (lo && kind === 'rail') { g.box(-3, 1.0, -0.035, 3, 1.07, 0.035, D); g.box(-3, 0.18, -0.02, 3, 0.22, 0.02, D); for (let i = 0; i < 6; i++) g.box(-3 + i + 0.45, 0.2, -0.011, -3 + i + 0.55, 1.0, 0.011, D); return g.build(false); }
    if (lo) { g.box(-0.33, 0.71, -0.33, 0.33, 0.75, 0.33, W); g.box(-0.03, 0, -0.03, 0.03, 0.71, 0.03, D); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; g.box(x - 0.18, 0.3, z - 0.18, x + 0.18, 0.46, z + 0.18, W); } return g.build(false); }
    if (kind === 'bench') { for (const s of [-0.75, 0.75]) { g.box(s - 0.04, 0, -0.25, s + 0.04, 0.44, 0.25, D); g.box(s - 0.04, 0.42, 0.2, s + 0.04, 0.9, 0.27, D); } for (let i = 0; i < 4; i++) g.box(-0.95, 0.44, -0.25 + i * 0.13, 0.95, 0.48, -0.15 + i * 0.13, W, 0, true); for (let i = 0; i < 3; i++) g.box(-0.95, 0.56 + i * 0.13, 0.17, 0.95, 0.66 + i * 0.13, 0.2, W, 0, true); }
    else if (kind === 'bin') { cyl(g, 0, 0.12, 0, 0.24, 0.75, C.green, 0, 0.27, 12); cyl(g, 0, 0.87, 0, 0.3, 0.07, D, 0, 0.3, 12); cyl(g, 0, 0, 0, 0.12, 0.12, D, 0, 0.12, 8); }
    else if (kind === 'hydrant') { const r = lin('#a02018'); cyl(g, 0, 0, 0, 0.17, 0.08, r, 0, 0.17, 10); cyl(g, 0, 0.08, 0, 0.11, 0.55, r, 0, 0.11, 10); Prim.ball(g, 0, 0.64, 0, 0.13, r, 0, 1, 0.8, 1, 10, 6); g.box(-0.2, 0.4, -0.05, 0.2, 0.5, 0.05, r, 0, true); }
    else if (kind === 'stop') { for (const s of [-1.9, 1.9]) g.box(s - 0.05, 0, 0.55, s + 0.05, 2.5, 0.65, D); g.box(-2.1, 2.5, -0.8, 2.1, 2.62, 0.75, D, 0, true); g.box(-1.9, 0.3, 0.58, 1.9, 2.3, 0.61, lin('#5d7480'), 0, true); g.box(1.86, 0.3, -0.5, 1.94, 2.2, 0.55, lin('#d8d2c2'), 0.6, true); g.box(-1.4, 0.42, 0.1, 1.4, 0.48, 0.5, W, 0, true); g.box(-1.2, 0, 0.25, -1.1, 0.42, 0.35, D); g.box(1.1, 0, 0.25, 1.2, 0.42, 0.35, D); g.box(-2.06, 2.62, -0.78, 2.06, 2.9, -0.7, C.yellow, 0.4, true); }
    else if (kind === 'table') { cyl(g, 0, 0, 0, 0.22, 0.03, D, 0, 0.22, 10); cyl(g, 0, 0, 0, 0.03, 0.74, D, 0, 0.03, 6); cyl(g, 0, 0.72, 0, 0.36, 0.03, W, 0, 0.36, 14); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.5, x = Math.cos(a) * 0.72, z = Math.sin(a) * 0.72; g.box(x - 0.18, 0.42, z - 0.18, x + 0.18, 0.46, z + 0.18, W, 0, true); for (const q of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.box(x + q[0] * 0.15 - 0.015, 0, z + q[1] * 0.15 - 0.015, x + q[0] * 0.15 + 0.015, 0.42, z + q[1] * 0.15 + 0.015, D); const bx = x + Math.cos(a) * 0.17, bz = z + Math.sin(a) * 0.17; beam(g, bx - Math.sin(a) * 0.17, 0.72, bz + Math.cos(a) * 0.17, bx + Math.sin(a) * 0.17, 0.72, bz - Math.cos(a) * 0.17, 0.06, W); } cyl(g, 0, 0.74, 0, 0.025, 1.6, S, 0, 0.025, 6); g.add(new THREE.ConeGeometry(1.35, 0.5, 8, 1, true), mat4(0, 2.5, 0), [0.8, 0.8, 0.8]); g.add(new THREE.ConeGeometry(1.33, 0.46, 8, 1, true), mat4(0, 2.48, 0, 0, 0, 0, 1, -1, 1), [0.4, 0.4, 0.4]); }
    else if (kind === 'kiosk') { g.box(-1.4, 0, -1, 1.4, 2.3, 1, [0.75, 0.75, 0.75]); g.box(-1.2, 1.0, -1.03, 1.2, 2.0, -1, lin('#ffe2b0'), 0.9); for (let i = 0; i < 5; i++) g.box(-1.1 + i * 0.47, 1.05, -1.06, -0.72 + i * 0.47, 1.5, -1.03, [[0.6, 0.1, 0.08], [0.1, 0.3, 0.5], [0.7, 0.55, 0.1], [0.1, 0.4, 0.2], [0.5, 0.5, 0.5]][i], 0.2); g.box(-1.7, 2.3, -1.6, 1.7, 2.45, 1.2, [0.9, 0.9, 0.9], 0, true); g.box(-1.3, 0.85, -1.35, 1.3, 0.92, -1, D, 0, true); }
    else if (kind === 'hedge') g.box(-13, 0, -0.45, 13, 1.1, 0.45, lin('#3f5a2a'));
    else if (kind === 'rail') { g.box(-3, 1.0, -0.035, 3, 1.07, 0.035, D, 0, true); g.box(-3, 0.18, -0.02, 3, 0.22, 0.02, D, 0, true); for (let i = 0; i < 24; i++) g.box(-3 + i * 0.25 + 0.11, 0.2, -0.011, -3 + i * 0.25 + 0.135, 1.0, 0.011, D); for (const s of [-2.95, 0]) g.box(s - 0.045, 0, -0.045, s + 0.045, 1.12, 0.045, D); }
    return g.build(false);
  }

  function buildInstances() {
    quality();
    /* ağaçlar: yakında yaprak kartlı, uzakta az kartlı kopya */
    for (const t of treeList) t.refs = []; for (const l of lampList) l.refs = []; for (const k of BREAK) if (furn[k]) for (const f of furn[k]) f.refs = [];
    for (let k = 0; k < 4; k++) {
      const list = treeList.filter(t => (t.k || 0) === k); if (!list.length) continue; let n = 0;
      const set = (mesh, i, t) => { n++; const s = t.s; mesh.setMatrixAt(i, mat4(t.x, t.y === undefined ? CURB * (BASE_IN(t.x, t.z) ? 0 : 1) : t.y, t.z, 0, (n * 2.399) % TAU, 0, s, s * (0.92 + (n % 5) * 0.05), s)); mesh.setColorAt(i, _ic.setRGB(t.c[0], t.c[1], t.c[2])); };
      const a = treeGeo(k, 44), b = treeGeo(k, 11), c = treeGeo(k, 5); new Scatter.Field(list, set, { cell: 60, r: 4, h: 9 }).view(a, mats.leaf, 0, 210).view(b, mats.leaf, 210, 760).view(c, mats.leaf, 760, thin ? 1500 : 2800, !thin).shadow(thin ? b : a, mats.leaf, c);
    }
    for (const t of treeList) if (t.k !== 3) smash.push({ x: t.x, z: t.z, r: 0.3 * t.s, hard: true, hold: t.s > 1.15 ? 24 : 13, loss: 0.24, it: t, kind: 'tree', h: 7 * t.s });
    /* sokak lambaları */
    if (lampList.length) {
      const mk = (sm) => { const g = new GeoBuilder(true), P = C.pole; if (sm) { cyl(g, 0, 0, 0, 0.09, 0.5, P, 0, 0.07, 8); cyl(g, 0, 0.5, 0, 0.045, 3.1, P, 0, 0.04, 8); Prim.ball(g, 0, 3.85, 0, 0.24, C.lamp, 5, 1, 1.15, 1, 10, 8); } else { cyl(g, 0, 0, 0, 0.17, 0.9, P, 0, 0.13, 10); cyl(g, 0, 0.9, 0, 0.09, 7.7, P, 0, 0.055, 8); beam(g, 0, 8.5, 0, 0, 9.05, -0.9, 0.07, P); beam(g, 0, 9.05, -0.9, 0, 9.12, -2.0, 0.07, P); g.box(-0.16, 9.06, -2.75, 0.16, 9.18, -1.85, P, 0, true); g.box(-0.13, 9.035, -2.68, 0.13, 9.06, -1.95, C.lamp, 7, true); } return g.build(false); };
      for (const l of lampList) { if (l.y === undefined) l.y = BASE_IN(l.x, l.z) ? 0 : CURB; const d = l.sm ? 0 : 2.3; l.dot = dotList.length; addDot(null, l.x - Math.sin(l.yaw) * d, l.y + (l.sm ? 3.85 : 9), l.z - Math.cos(l.yaw) * d, D_WARM, l.sm ? 1.8 : 2.4, 0, 0); if (l.dot === dotList.length) l.dot = -1; smash.push({ x: l.x, z: l.z, r: 0.14, hard: true, hold: l.sm ? 6 : 9.5, loss: l.sm ? 0.04 : 0.1, it: l, kind: 'lamp', h: l.sm ? 4 : 9 }); }
      addInstanced(mk(false), mats.small, lampList.filter(l => !l.sm), 620, true, (m, i, l) => put4(m, i, l, 1), 80, 9); const sm = lampList.filter(l => l.sm); if (sm.length) addInstanced(mk(true), mats.small, sm, 380, true, (m, i, l) => put4(m, i, l, 1));
    }
    /* konteynerler, balkonlar, klimalar */
    if (contList.length) addInstanced(new THREE.BoxGeometry(12.2, 2.59, 2.44), mats.cont, contList, 3000, 2, (m, i, c) => { m.setMatrixAt(i, mat4(c.x, c.y, c.z, 0, c.rot, 0)); m.setColorAt(i, _ic.setRGB(c.c[0], c.c[1], c.c[2])); }, 120, 3);
    for (let k = 0; k < 3; k++) {
      const g = new GeoBuilder(true), w = 1.38, d = 1.25, W1 = [1, 1, 1], D = C.dark; g.box(-w, -0.16, -d, w, 0, 0, W1, 0, true);
      if (k === 0) { g.box(-w, 0, -d, w, 0.95, -d + 0.1, W1, 0, true); g.box(-w, 0, -d + 0.1, -w + 0.1, 0.95, 0, W1); g.box(w - 0.1, 0, -d + 0.1, w, 0.95, 0, W1); }
      else if (k === 1) { g.box(-w, 0.96, -d, w, 1.02, -d + 0.05, D, 0, true); for (const s of [-w, w - 0.05]) g.box(s, 0.96, -d, s + 0.05, 1.02, 0, D, 0, true); for (let i = 0; i <= 18; i++) { const x = -w + 0.02 + i * (2 * w - 0.04) / 18; g.box(x - 0.012, 0, -d + 0.012, x + 0.012, 0.96, -d + 0.036, D); } for (let i = 0; i < 6; i++) for (const s of [-w + 0.02, w - 0.045]) g.box(s, 0, -d + 0.2 + i * 0.19, s + 0.024, 0.96, -d + 0.224 + i * 0.19, D); }
      else { const gl = lin('#7f9aa3'); g.box(-w, 0.08, -d, w, 0.95, -d + 0.03, gl, 0, true); g.box(-w, 0.08, -d + 0.03, -w + 0.03, 0.95, 0, gl); g.box(w - 0.03, 0.08, -d + 0.03, w, 0.95, 0, gl); g.box(-w, 0.95, -d - 0.01, w, 1.0, -d + 0.04, C.steel, 0, true); }
      let lo = null; if (k === 1) { lo = new GeoBuilder(true); lo.box(-w, -0.16, -d, w, 0, 0, W1, 0, true); lo.box(-w, 0.95, -d, w, 1.02, -d + 0.05, D); for (const s of [-w, w - 0.05]) lo.box(s, 0.95, -d, s + 0.05, 1.02, 0, D); for (let i = 0; i < 5; i++) { const x = -w + 0.28 + i * (2 * w - 0.56) / 4; lo.box(x - 0.05, 0, -d + 0.012, x + 0.05, 0.96, -d + 0.036, D); } lo = lo.build(false); }
      const it = balList.filter(b => b.kind === k); if (it.length) addInstanced(g.build(false), mats.small, it, 330, true, (m, i, b) => { put4(m, i, b, 1); m.setColorAt(i, _ic.setRGB(b.c[0], b.c[1], b.c[2])); }, 60, 40, lo, 75);
    }
    if (acList.length) { const g = new GeoBuilder(true); g.box(-0.42, 0, -0.2, 0.42, 0.62, 0.12, C.ac, 0, true); g.add(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 14), mat4(-0.1, 0.31, -0.205, Math.PI / 2, 0, 0), C.dark); g.box(-0.3, -0.1, -0.1, -0.26, 0, 0.18, C.dark); g.box(0.26, -0.1, -0.1, 0.3, 0, 0.18, C.dark); addInstanced(g.build(false), mats.small, acList, 190, false, (m, i, a) => put4(m, i, a, 1), 60); }
    const far = { bench: 200, bin: 180, hydrant: 170, stop: 420, table: 220, kiosk: 420, hedge: 700, rail: 420 };
    for (const k in far) if (furn[k] && furn[k].length) { addInstanced(furnGeo(k), mats.small, furn[k], far[k], k !== 'bin' && k !== 'hydrant', (m, i, f) => { if (k === 'rail') m.setMatrixAt(i, mat4(f.x, f.y, f.z, 0, f.yaw, 0, f.c[0], 1, 1)); else { put4(m, i, f, 1); if (k === 'table' || k === 'kiosk') m.setColorAt(i, _ic.setRGB(f.c[0], f.c[1], f.c[2])); } }, 80, 3, k === 'rail' || k === 'table' ? furnGeo(k, true) : null, k === 'rail' ? 95 : 60); }
    for (const k of BREAK) if (furn[k]) for (const f of furn[k]) smash.push({ x: f.x, z: f.z, r: k === 'stop' ? 1.6 : k === 'kiosk' ? 1.3 : k === 'bench' ? 0.7 : 0.35, hard: k === 'stop' || k === 'kiosk' || k === 'hydrant', hold: k === 'stop' || k === 'kiosk' ? 12 : k === 'hydrant' ? 7 : 2.5, loss: k === 'stop' || k === 'kiosk' ? 0.12 : 0.03, it: f, kind: k, h: 1.4 });
    buildSignals();
  }
  const BREAK = ['bench', 'bin', 'hydrant', 'table', 'kiosk', 'stop'], fallers = [], jets = [], _kM = new THREE.Matrix4(), _kN = new THREE.Matrix4(), _kQ = new THREE.Quaternion(), _kV = new THREE.Vector3(), _kS = new THREE.Vector3(1, 1, 1);
  /* Ağaç ve direk devrilir, küçük eşya savrulur; aynı çizim nesnesinin matrisi canlandırılır */
  function breakIt(o, vx, vz) {
    if (o.dead) return; o.dead = true; const it = o.it, sp = Math.hypot(vx, vz) || 1, refs = it.refs || []; const base = []; for (let i = 0; i < refs.length; i += 2) { const m = new THREE.Matrix4(); refs[i].getMatrixAt(refs[i + 1], m); base.push(m); }
    const fall = o.kind === 'tree' || o.kind === 'lamp', y = it.y || 0; fallers.push({ o, refs, base, t: 0, fall, ax: -vz / sp * -1, az: -vx / sp, a: 0, w: clamp(sp * 0.09, 0.5, 3.4), x: 0, y: 0, z: 0, vx: vx * 0.75 + (Math.random() - 0.5) * 3, vy: 2.5 + Math.min(9, sp * 0.22), vz: vz * 0.75 + (Math.random() - 0.5) * 3, s: (Math.random() - 0.5) * 11, y0: y });
    if (o.kind === 'lamp' && it.dot >= 0 && dotsObj) { dotsObj.geometry.attributes.aSize.array[it.dot] = 0; dotsObj.geometry.attributes.aSize.needsUpdate = true; Fx.sparks(o.x, y + 5, o.z, 9, false); }
    if (o.kind === 'hydrant') jets.push({ x: o.x, z: o.z, y, t: 11 }); if (o.kind === 'tree') for (let i = 0; i < 14; i++) Gfx.smoke.emit(o.x + (Math.random() - 0.5) * 3, y + 3 + Math.random() * 4, o.z + (Math.random() - 0.5) * 3, vx * 0.15 + (Math.random() - 0.5) * 5, Math.random() * 2, vz * 0.15 + (Math.random() - 0.5) * 5, 1.4, 0.14, 0.2, 0.16, 0.3, 0.07, 0.9, 1.2, -4); else Fx.debris(o.x, y + 0.6, o.z, 4, 7, [0.35, 0.36, 0.37], 0.25);
  }
  function updBreak(dt) {
    for (let i = fallers.length - 1; i >= 0; i--) {
      const f = fallers[i], o = f.o; f.t += dt;
      if (f.fall) { if (f.a < 1.5) { f.w += (0.4 + 2.6 * Math.sin(Math.min(1.5, f.a + 0.06))) * dt; f.a += f.w * dt; if (f.a >= 1.5) { f.a = 1.5; if (Math.abs(f.w) > 1) { Fx.trail(o.x + f.vx * 0.2, f.y0 + 0.5, o.z + f.vz * 0.2, 2.5, 1.2, 0.7, 0.2); } f.w *= -0.22; if (f.w > -0.25) f.w = 0; } } }
      else if (f.vy !== 0 || f.y > 0) { f.vy -= 19 * dt; f.x += f.vx * dt; f.z += f.vz * dt; f.y += f.vy * dt; f.a += f.s * dt; if (f.y < 0) { f.y = 0; f.vy = f.vy < -3 ? -f.vy * 0.36 : 0; f.vx *= 0.6; f.vz *= 0.6; f.s *= 0.5; } }
      const gone = f.t > 9 ? Math.min(1, (f.t - 9) / 1.6) : 0; _kV.set(f.ax || 0, 0, f.az || 0); if (_kV.lengthSq() < 0.01) _kV.set(1, 0, 0); _kV.normalize();
      if (f.fall) _kQ.setFromAxisAngle(_kV.set(f.vz, 0, -f.vx).normalize(), f.a); else _kQ.setFromAxisAngle(_kV, f.a);
      _kM.compose(_kV.set(o.x + f.x, f.y0 + f.y - gone * 1.6, o.z + f.z), _kQ, _kS); _kN.makeTranslation(-o.x, -f.y0, -o.z); _kM.multiply(_kN);
      for (let k = 0; k < f.refs.length; k += 2) { _kN.copy(f.base[k >> 1]); if (gone >= 1) _kN.makeScale(0, 0, 0); else _kN.premultiply(_kM); f.refs[k].setMatrixAt(f.refs[k + 1], _kN); f.refs[k].instanceMatrix.needsUpdate = true; }
      if (gone >= 1) { fallers[i] = fallers[fallers.length - 1]; fallers.pop(); }
    }
    for (let i = jets.length - 1; i >= 0; i--) { const j = jets[i]; j.t -= dt; if (j.t < 0) { jets.splice(i, 1); continue; } for (let k = 0; k < 2; k++) Gfx.smoke.emit(j.x, j.y + 0.2, j.z, (Math.random() - 0.5) * 1.6, 11 + Math.random() * 3, (Math.random() - 0.5) * 1.6, 1.9, 0.22, 1.1, 0.85, 0.92, 0.98, 0.4, 0.15, -12); }
  }
  const BASE_IN = (x, z) => z > E;
  /* Kalite kademesi: küçük nesnelerin görünme uzaklığı ve yüzey ayrıntısı oyun sürerken de değişebilir */
  let hiK = 1;
  function quality() { const q = Gfx.quality; hiK = (q === 'ultra' ? 1.5 : q === 'high' ? 1 : q === 'medium' ? 0.7 : 0.55) * (Gfx.small ? 0.85 : 1) * [1, 0.85, 0.7, 0.55][Gfx.eco || 0]; Scatter.hi = hiK; Mats.shops(); if (preset) Mats.sync(preset, q === 'low' || q === 'medium' ? 0 : 1); }

  /* Trafik ışıkları: K-G ve D-B kolları dönüşümlü yanar */
  const PHASE = 11;
  function lightState(axis, t) { const p = (t / PHASE + (axis ? 1 : 0)) % 2, u = p * PHASE; return p < 1 ? (u > PHASE - 2.2 ? 1 : 2) : 0; }                    // 0 kırmızı, 1 sarı, 2 yeşil (axis 0: K-G)
  function buildSignals() {
    const pole = [], heads = [[], []];
    for (let j = 1; j < N; j++) for (let i = 1; i < N; i++) {
      const x = -HALF + i * PITCH, z = -HALF + j * PITCH; if ((i === riverI || i === riverI + 1) && false) continue;
      /* yaklaşan sürücünün sağındaki kaldırım köşesi */
      pole.push({ x: x + 11, z: z + 15.2, yaw: 0, a: 0 }, { x: x - 11, z: z - 15.2, yaw: Math.PI, a: 0 }, { x: x - 15.2, z: z + 11, yaw: -Math.PI / 2, a: 1 }, { x: x + 15.2, z: z - 11, yaw: Math.PI / 2, a: 1 });
    }
    const g = new GeoBuilder(true), P = C.pole; cyl(g, 0, 0, 0, 0.12, 0.5, P, 0, 0.1, 8); cyl(g, 0, 0.5, 0, 0.075, 5.6, P, 0, 0.06, 8); beam(g, 0, 5.9, 0, -5.6, 6.2, 0, 0.1, P);
    cyl(g, 0, 6.1, 0, 0.06, 2.6, P, 0, 0.05, 8); beam(g, 0, 8.6, 0, -0.8, 9.05, 0, 0.065, P); beam(g, -0.8, 9.05, 0, -1.75, 9.12, 0, 0.065, P); g.box(-2.35, 9.04, -0.14, -1.6, 9.16, 0.14, P, 0, true); g.box(-2.3, 9.0, -0.11, -1.68, 9.04, 0.11, C.lamp, 5, true);
    for (const q of [[-5.3, 5.2], [-0.02, 2.4]]) { g.box(q[0] - 0.19, q[1], -0.06, q[0] + 0.19, q[1] + 1.12, 0.2, C.dark, 0, true); g.box(q[0] - 0.3, q[1] - 0.1, -0.09, q[0] + 0.3, q[1] + 1.22, -0.06, C.dark, 0, true); for (let k = 0; k < 3; k++) g.box(q[0] - 0.15, q[1] + 0.3 + k * 0.36, 0.2, q[0] + 0.15, q[1] + 0.33 + k * 0.36, 0.4, C.dark, 0, true); }
    addInstanced(g.build(false), mats.small, pole, 420, true, (m, i, p) => { p.y = CURB; put4(m, i, p, 1); heads[p.a].push(p); addDot(null, p.x - Math.cos(p.yaw) * 2, 9.2, p.z + Math.sin(p.yaw) * 2, D_WARM, 2.4, 0, 0); }, 80, 6);
    signals = []; sigHeads = heads; sigX = 1e9; const L3 = [[3.6, 0.10, 0.06], [3.2, 1.5, 0.10], [0.15, 3.0, 0.9]];
    for (let a = 0; a < 2; a++) { const im = new THREE.InstancedBufferAttribute(new Float32Array(heads[a].length * 16), 16); im.setUsage(THREE.DynamicDrawUsage); heads[a].forEach((p) => { p.m = mat4(p.x, p.y, p.z, 0, p.yaw, 0).elements.slice(); }); for (let c = 0; c < 3; c++) {
      const lg = new GeoBuilder(false); for (const q of [[-5.3, 5.2], [-0.02, 2.4]]) lg.add(new THREE.CircleGeometry(0.13, 12), mat4(q[0], q[1] + 0.92 - c * 0.36, 0.212), [1, 1, 1]);
      const mm = new THREE.MeshBasicMaterial({ color: new THREE.Color(L3[c][0], L3[c][1], L3[c][2]), toneMapped: false }), mesh = new THREE.InstancedMesh(lg.build(false), mm, 1); mesh.instanceMatrix = im; mesh.count = 0; mesh.frustumCulled = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.userData.mat = mm; group.add(mesh); signals.push({ mesh, a, c });
    } }
  }
  /* Yalnız yakındaki kavşakların lambaları çizilir; kamera yer değiştirdikçe liste yenilenir */
  let sigHeads = null, sigX = 1e9, sigZ = 0;
  function nearSignals(x, z) {
    if (Math.abs(x - sigX) + Math.abs(z - sigZ) < 45) return; sigX = x; sigZ = z; for (let a = 0; a < 2; a++) { const im = signals[a * 3].mesh.instanceMatrix, M = im.array; let n = 0; for (const p of sigHeads[a]) { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz < 270000) M.set(p.m, n++ * 16); } for (let c = 0; c < 3; c++) signals[a * 3 + c].mesh.count = n; if (n) { im.clearUpdateRanges(); im.addUpdateRange(0, n * 16); im.needsUpdate = true; } }
  }

  function dispose() {
    if (!group) return;
    Gfx.scene.remove(group);
    group.traverse((o) => { if (o.geometry && !o.userData.keep) o.geometry.dispose(); if (o.userData.mat) o.userData.mat.dispose(); if (o.isInstancedMesh) o.dispose(); });
    lods = [];
    if (dotsObj && dotsObj.userData.dispose) dotsObj.userData.dispose(); if (dayObj) dayObj.userData.dispose();
    if (mats) for (const k in mats) mats[k].dispose();
    group = null; dotsObj = dayObj = null; mats = null; builders = null;
  }

  /* İlk açılışta derleme en uzun bekleyiştir: her malzemenin birer üçgenlik örneği şimdiden ekran kartına verilir, işlemci şehri kurarken derleme arka planda sürer */
  function preheat() {
    Gfx.early = Gfx.renderer.info.programs.slice(); const t = new THREE.BufferGeometry(), g = new THREE.Group(); for (const [n, k] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3], ['aGlow', 1], ['aRd', 1]]) t.setAttribute(n, new THREE.BufferAttribute(new Float32Array(3 * k), k));
    const add = (o, s) => { o.castShadow = s; o.receiveShadow = true; o.frustumCulled = false; g.add(o); }, one = (m, s) => add(new THREE.Mesh(t, m), s), many = (m, s, c) => { const o = new THREE.InstancedMesh(t, m, 1); if (c) o.setColorAt(0, _ic); add(o, s); };
    for (const k of ['fac', 'w', 'props', 'sign', 'decal', 'runway', 'grass', 'apron']) one(mats[k], k === 'fac' || k === 'w' || k === 'props');
    many(mats.small, true, false); many(mats.small, true, true); many(mats.leaf, false, true); many(mats.leaf, true, false); many(mats.cont, true, true); if (typeof Terrain !== 'undefined') for (const m of Terrain.mats()) one(m, false);
    Gfx.scene.add(g); Gfx.render(0); Gfx.scene.remove(g); g.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); t.dispose();
  }

  function build(idx) { for (const k of stages(idx)) void k; }
  /* Kurulum adımları; her birinde geçen payı (0..1) verir */
  function* stages(idx) {
    dispose(); thin = !!Gfx.small;
    sectorIdx = idx; sector = SECTORS[idx]; preset = Gfx.preset; rng = new RNG(sector.seed);
    const T = Tex.build(); Mats.build();
    if (!geoCyl) { geoCyl = new THREE.CylinderGeometry(1, 1, 1, 10, 1); geoBox = new THREE.BoxGeometry(1, 1, 1); }
    group = new THREE.Group(); builders = new Map();
    for (const a of [buildings, roofSites, parks, tankSites, openSites, piers, landmarks, collapsing, parkSpots, smash, fountains, fallers, jets, waits, ghosts]) a.length = 0;
    dotList = []; dayDots = []; treeList = []; lampList = []; contList = []; balList = []; acList = []; furn = {}; lods = []; Gfx.nearOnly.clear(); Scatter.reset(group);
    cells = []; for (let i = 0; i < GW * GH; i++) cells.push([]);
    cX0 = []; cX1 = []; cY0 = []; cY1 = []; cZ0 = []; cZ1 = []; cB = []; cDead = []; cRim.clear();
    mats = makeMaterials(T); Wreck.reset(group); if (Gfx.dry) preheat(); yield 0.1;
    layout(); siteStation(); genCells(); fine = ''; yield 0.35; genRiver(); genHarbor(); genBase();
    yield 0.45; if (typeof Terrain !== 'undefined') extraLand = Terrain.build({ group, trees: treeList, lamps: lampList, addCollider, tints: PAL.tree, sector, gb, put, C, L, flat, rect, vwall, beam, cyl, addDot });
    Ramps.build({ piers, addCollider, clear(x0, z0, x1, z1) { const out = (q) => !(q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1); treeList = treeList.filter(out); lampList = lampList.filter(out); for (const k in furn) furn[k] = furn[k].filter(out); } });
    genStation(); yield 0.65; buildInstances(); buildMeshes(); yield 0.85;
    /* pist ışıkları gündüz de soluk yanar; şehrin ışıkları yalnızca hava kararınca */
    dotsObj = Gfx.makeDots(dotList, 1); group.add(dotsObj); dayObj = Gfx.makeDots(dayDots, 1); group.add(dayObj); syncSky();
    for (const it of Base.instances()) { it.mesh.updateMatrixWorld(true); it.mesh.matrixAutoUpdate = it.mesh.matrixWorldAutoUpdate = false; group.add(it.mesh); lods.push({ mesh: it.mesh, x: it.x, z: it.z, far: Math.max(it.far, 1800) }); }
    computeHeights(0, GW - 1, 0, GH - 1); buildSmash();
    Gfx.scene.add(group); bakeAmbient(); yield 0.92;
    { const c = Gfx.camera.position; update(0); void c; for (const l of lods) l.mesh.visible = Math.hypot(l.x - c1x, l.z - c1z) < l.far; Gfx.captureCity(c1x + 0.5 * PITCH + (-HALF + Math.round((c1x + HALF) / PITCH) * PITCH - c1x) - 0.5 * PITCH, 26, c1z); }
    dirty = false;
  }

  /* Saat ya da hava değişince: ışıklar, tabelalar, pencereler */
  function syncSky() {
    preset = Gfx.preset; if (!mats) return; Mats.sync(preset); const n = preset.windowGlow > 0 ? 1 : 0; for (const m of [mats.props, mats.small]) if (m.userData.glowK) m.userData.glowK.value = n; mats.sign.emissiveIntensity = preset.signGlow;
    if (dotsObj) { dotsObj.visible = preset.glowDot > 0; dotsObj.material.uniforms.uGain.value = preset.glowDot; } if (dayObj) { dayObj.material.uniforms.uGain.value = Math.max(preset.glowDot, 0.7); dayObj.material.uniforms.uSize.value = preset.glowDot > 0 ? 1 : 0.4; } Base.syncSky(); Models.setFill(preset.planeFill);
  }
  /* Toplu derleme bitince: sokak karanlığı ve yansıma küpü bu kez gerçekten çizilir */
  function develop() { syncSky(); Gfx.redoAmbient(); update(0); for (const l of lods) l.mesh.visible = Math.hypot(l.x - c1x, l.z - c1z) < l.far; recapture(); }
  function recapture(soft) { if (group) (soft ? Gfx.recaptureCity : Gfx.captureCity)(-HALF + Math.round((c1x + HALF) / PITCH) * PITCH, 26, c1z); }

  /* Küçük engeller (direk, ağaç): 30 m'lik ızgara */
  let smashGrid = new Map();
  function buildSmash() { smashGrid = new Map(); for (const s of smash) { const k = Math.floor(s.x / 30) * 4096 + Math.floor(s.z / 30); let a = smashGrid.get(k); if (!a) { a = []; smashGrid.set(k, a); } a.push(s); } }
  function smashNear(x, z, r, fn) { if (!(Math.abs(x) < 3e4 && Math.abs(z) < 3e4)) return; const i0 = Math.floor((x - r) / 30), i1 = Math.floor((x + r) / 30), j0 = Math.floor((z - r) / 30), j1 = Math.floor((z + r) / 30); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const a = smashGrid.get(i * 4096 + j); if (a) for (const s of a) { const dx = s.x - x, dz = s.z - z; if (dx * dx + dz * dz < (r + s.r) * (r + s.r)) fn(s); } } }

  /* Sokak karanlığı için yükseklik haritası */
  function bakeAmbient() {
    const st = 4, W = 2 * HALF + 240, n = Math.round(W / st), x0 = -HALF - 120, data = new Float32Array(n * n);
    for (let c = 0; c < cX0.length; c++) { if (cDead[c] || cY0[c] > 12) continue; const i0 = Math.max(0, Math.round((cX0[c] - x0) / st)), i1 = Math.min(n, Math.round((cX1[c] - x0) / st)), j0 = Math.max(0, Math.round((cZ0[c] - x0) / st)), j1 = Math.min(n, Math.round((cZ1[c] - x0) / st)), h = cY1[c]; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (data[j * n + i] < h) data[j * n + i] = h; }
    for (let c = 0; c < cX0.length; c++) { if (cDead[c] || cY0[c] <= 12 || cB[c] < 0) continue; const i0 = Math.max(0, Math.round((cX0[c] - x0) / st)), i1 = Math.min(n, Math.round((cX1[c] - x0) / st)), j0 = Math.max(0, Math.round((cZ0[c] - x0) / st)), j1 = Math.min(n, Math.round((cZ1[c] - x0) / st)), h = cY1[c]; for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) if (data[j * n + i] > 8 && data[j * n + i] < h) data[j * n + i] = h; }
    Gfx.setAmbient(data, n, n, x0, x0, W, W);
  }

  /* ---------------- hasar ve yıkım ---------------- */
  function darken(b, k) {
    b.dk = (b.dk || 1) * k;
    for (const p of b.parts) {
      const col = p.g.mesh.geometry.attributes.color, a = col.array;
      for (let v = p.v0 * 3, end = (p.v0 + p.n) * 3; v < end; v++) a[v] *= k;
      col.addUpdateRange(p.v0 * 3, p.n * 3); col.needsUpdate = true;
    }
  }
  const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function destroy(b) {
    if (!b.alive) return;
    b.alive = false; keep(b);
    for (const c of b.cols) cDead[c] = 1;
    for (let i = 0; i < b.inst.length; i += 2) { b.inst[i].setMatrixAt(b.inst[i + 1], _zero); b.inst[i].instanceMatrix.needsUpdate = true; }
    computeHeights(cellI(b.x0), cellI(b.x1), cellJ(b.z0), cellJ(b.z1));
    if (dotsObj && b.dots.length) {
      const a = dotsObj.geometry.attributes.aSize;
      for (const d of b.dots) a.array[d] = 0;
      a.needsUpdate = true;
    }
    if (Wreck.start(b)) return;
    collapsing.push({ b, t: 0, dur: clamp(1.8 + b.h / 90, 1.8, 4.5), lx: Math.random() * 2 - 1, lz: Math.random() * 2 - 1, acc: 0 });
  }
  /* Çevrimiçi odaya sonradan katılan için: önceden yıkılmış binalar sessizce kalkar */
  function vanish(ids) {
    let i0 = 1e9, i1 = -1, j0 = 1e9, j1 = -1; const ds = dotsObj && dotsObj.geometry.attributes.aSize; for (const k of ids) {
      const b = buildings[k]; if (!b || !b.alive) continue; b.alive = false; b.hp = 0; dirty = true; keep(b); for (const c of b.cols) cDead[c] = 1; for (let i = 0; i < b.inst.length; i += 2) { b.inst[i].setMatrixAt(b.inst[i + 1], _zero); b.inst[i].instanceMatrix.needsUpdate = true; }
      for (const p of b.parts) { const a = p.g.mesh.geometry.attributes.position; void p.g.base; a.array.fill(0, p.v0 * 3, (p.v0 + p.n) * 3); a.addUpdateRange(p.v0 * 3, p.n * 3); a.needsUpdate = true; } if (ds) for (const d of b.dots) ds.array[d] = 0; Fx.rubble(b.cx, b.cz, b.x1 - b.x0, b.z1 - b.z0, b.tint);
      i0 = Math.min(i0, cellI(b.x0)); i1 = Math.max(i1, cellI(b.x1)); j0 = Math.min(j0, cellJ(b.z0)); j1 = Math.max(j1, cellJ(b.z1));
    } if (i1 >= 0) { computeHeights(i0, i1, j0, j1); if (ds) ds.needsUpdate = true; }
  }
  /* ---- yeniden kurma (Şafak): b.up 1 sırada ya da kalkıyor, 2 yerinde ama içindeki oyuncunun çıkmasını bekliyor ---- */
  const _mk = new THREE.Matrix4(), waits = [], ghosts = []; let waitT = 0;
  /* Yıkılırken söndürülen balkon, klima ve ışıklar geri gelebilsin diye saklanır */
  function keep(b) {
    const n = b.inst.length >> 1; b.im = new Float32Array(n * 16); for (let i = 0; i < n; i++) { b.inst[i * 2].getMatrixAt(b.inst[i * 2 + 1], _mk); _mk.toArray(b.im, i * 16); }
    if (dotsObj) { const a = dotsObj.geometry.attributes.aSize.array; b.ds = b.dots.map(d => a[d]); }
  }
  function sound(b) { if (b.dk && b.dk !== 1) { darken(b, 1 / b.dk); b.dk = 1; } b.stage = 0; b.hp = b.maxHp; Wreck.unhole(b); }
  function revive(b) {
    for (const p of b.parts) { const a = p.g.mesh.geometry.attributes.position, s = p.v0 * 3, n = p.n * 3; a.array.set(p.g.base.subarray(s, s + n), s); a.addUpdateRange(s, n); a.needsUpdate = true; }
    if (b.im) for (let i = 0, n = b.inst.length >> 1; i < n; i++) { b.inst[i * 2].setMatrixAt(b.inst[i * 2 + 1], _mk.fromArray(b.im, i * 16)); b.inst[i * 2].instanceMatrix.needsUpdate = true; }
    if (dotsObj && b.ds && b.ds.length) { const a = dotsObj.geometry.attributes.aSize; b.dots.forEach((d, i) => { a.array[d] = b.ds[i]; }); a.needsUpdate = true; }
    b.up = 2; b.mended = true; b.fall = b.push = null; b.gen = 0; ghosts.push(b); if (b.own) World.rebuilt(b); b.own = false;
  }
  const within = (b, P) => { for (const c of b.cols) if (P.x > cX0[c] - 2.5 && P.x < cX1[c] + 2.5 && P.z > cZ0[c] - 2.5 && P.z < cZ1[c] + 2.5 && P.y > cY0[c] - 2.5 && P.y < cY1[c] + 2.5) return true; return false; };
  /* Çevredeki yıkık ve hasarlı binalar, yakından uzağa, sırayla kalkar; ids verilirse yalnızca onlar. Kalkacakların numaralarını döndürür */
  function mend(x, z, R, col, ids) {
    const l = [], out = []; let k = 0; for (const b of ids ? ids.map(i => buildings[i]) : buildings) { if (!b || b.hq || b.up || (b.alive && !b.stage)) continue; const d = Math.hypot(clamp(x, b.x0, b.x1) - x, clamp(z, b.z0, b.z1) - z); if (d < R) l.push([d, b]); }
    l.sort((a, b) => a[0] - b[0]); for (const [d, b] of l) { if (!b.alive) { if (k++ >= 8) continue; b.up = 1; b.own = !ids; } waits.push({ b, t: 0.35 + d / 130, col }); out.push(b.id); } return out;
  }
  function mendTick(dt) {
    waitT -= dt; for (let i = 0; i < waits.length; i++) { const m = waits[i], b = m.b; m.t -= dt; if (m.t > 0) continue; if (!b.up) { if (b.alive) sound(b); waits.splice(i--, 1); continue; } if (waitT > 0 || Wreck.rising >= 4 || collapsing.some(c => c.b === b)) continue; waitT = 0.16; waits.splice(i--, 1); sound(b); if (!Wreck.raise(b, m.col, revive)) revive(b); }
    for (let i = ghosts.length - 1; i >= 0; i--) { const b = ghosts[i]; if (within(b, Player)) continue; ghosts.splice(i, 1); for (const c of b.cols) cDead[c] = 0; computeHeights(cellI(b.x0), cellI(b.x1), cellJ(b.z0), cellJ(b.z1)); b.alive = true; b.up = 0; if (b.re) { const r = b.re; b.re = null; World.raze(b, r[0], r[1], r[2], {}); } }
  }

  /* Binaya hasar verir; bu darbeyle yıkıldıysa true döner */
  function hurt(b, dmg) {
    if (!b || !b.alive) return false;
    dirty = true;
    b.hp -= dmg;
    const f = b.hp / b.maxHp;
    const stage = f < 0.34 ? 2 : (f < 0.67 ? 1 : 0);
    if (stage > b.stage) { darken(b, stage === 2 ? 0.66 : 0.8); b.stage = stage; }
    if (b.hp <= 0) { destroy(b); return true; }
    return false;
  }

  let sigT = 0, lodT = 0;
  function update(dt) {
    Sea.update(dt); if (extraLand) Terrain.update(dt); sigT += dt; if (fallers.length || jets.length) updBreak(dt);
    const cam = Gfx.camera.position; lodT++; if (signals) { nearSignals(cam.x, cam.z); for (const s of signals) s.mesh.visible = s.mesh.count > 0 && lightState(s.a, sigT) === s.c; }
    if (dt === 0 || lodT % 3 === 0) for (let i = 0; i < lods.length; i++) { const l = lods[i], dx = l.x - cam.x, dz = l.z - cam.z, d2 = dx * dx + dz * dz + (cam.y > 80 ? (cam.y - 80) * (cam.y - 80) : 0); const f = l.far * (l.fixed ? Math.min(1.2, 0.45 + hiK * 0.55) : hiK); l.mesh.visible = d2 < f * f; }
    for (const f of fountains) { const dx = f.x - cam.x, dz = f.z - cam.z; if (dt > 0 && dx * dx + dz * dz < 40000 && Math.random() < 0.9) for (let k = 0; k < 2; k++) { const a = Math.random() * TAU, s = 1.6 + Math.random() * 0.8; Gfx.smoke.emit(f.x, 2.4, f.z, Math.cos(a) * s, 5.6, Math.sin(a) * s, 1.05, 0.10, 0.34, 0.85, 0.92, 0.98, 0.42, 0.1, -10.5); } }
    Wreck.update(dt); if (dt > 0 && (waits.length || ghosts.length)) mendTick(dt);
    for (let i = collapsing.length - 1; i >= 0; i--) {
      const c = collapsing[i], b = c.b;
      c.t += dt / c.dur;
      const t = Math.min(1, c.t), e = t * t, sh = (1 - t) * 0.5;
      for (const p of b.parts) {
        const pos = p.g.mesh.geometry.attributes.position, base = p.g.base, arr = pos.array;
        for (let v = p.v0, end = p.v0 + p.n; v < end; v++) {
          const o = v * 3, by = base[o + 1];
          arr[o] = base[o] + Math.sin(c.t * 61 + by * 0.37) * sh + c.lx * e * by * 0.04;
          arr[o + 1] = by * (1 - e) - 9 * e;
          arr[o + 2] = base[o + 2] + Math.cos(c.t * 53 + by * 0.41) * sh + c.lz * e * by * 0.04;
        }
        pos.addUpdateRange(p.v0 * 3, p.n * 3); pos.needsUpdate = true;
      }
      c.acc += dt;
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      while (c.acc > 0.03) {
        c.acc -= 0.03;
        const side = Math.floor(Math.random() * 4), u = Math.random();
        const px = side < 2 ? b.x0 + u * w : (side === 2 ? b.x0 : b.x1), pz = side >= 2 ? b.z0 + u * d : (side === 0 ? b.z0 : b.z1);
        const ox = px - b.cx, oz = pz - b.cz, ol = Math.hypot(ox, oz) || 1, sp = 5 + Math.random() * 12;
        const g = 0.42 + Math.random() * 0.16;
        Gfx.smoke.emit(px, Math.random() * Math.max(4, b.h * (1 - e) * 0.5), pz, ox / ol * sp, 1 + Math.random() * 5, oz / ol * sp,
          3 + Math.random() * 2.5, 7, 26 + Math.random() * 18, g, g * 0.96, g * 0.9, 0.5, 1.1, 0.3);
      }
      if (c.t >= 1) {
        collapsing.splice(i, 1);
        Fx.rubble(b.cx, b.cz, w, d, b.tint);
        Fx.scorch(b.cx, 0, b.cz, Math.max(w, d) * 1.5);
        Fx.smokeColumn(b.cx, 2, b.cz, 24, clamp(Math.sqrt(b.area) / 14, 1.2, 3.2));
      }
    }
  }

  return {
    build, stages, dispose, update, quality, segmentHit, sphereHit, blast, hurt, vanish, mend, roofAt, maxRoofAround, isLand, groundY, floorAt, rim, edge, hit, smashNear, breakIt, lightState,
    buildings, roofSites, parks, tankSites, openSites, piers, landmarks, parkSpots, fountains,
    get riverI() { return riverI; }, get riverX0() { return rw0; }, get riverX1() { return rw1; }, get group() { return group; }, get mats() { return mats; }, get sigT() { return sigT; },
    get station() { return station; },
    get cols() { return { x0: cX0, x1: cX1, y0: cY0, y1: cY1, z0: cZ0, z1: cZ1, b: cB, dead: cDead, cells, GW, GH, cellI, cellJ }; },
    syncSky, recapture, develop, get sectorIdx() { return sectorIdx; }, get dirty() { return dirty; }, get collapsingCount() { return collapsing.length + Wreck.busy; },
    N, PITCH, HALF, E, CURB, RH, PAL
  };
})();
