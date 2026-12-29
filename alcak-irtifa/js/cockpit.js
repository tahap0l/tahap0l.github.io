'use strict';
/* Jetin kokpiti: pilota eğimli panel, canlı ekranlar, yuvarlak göstergeler, uyarı ışıkları, HUD camı, kanopi kemeri, aynalar ve sallanan nazar boncuğu.
   İç kamera pilotun gözüdür */

const Cockpit = (() => {
  const { C, mt } = Veh, { beam, bx, ball, tube } = Prim, RX = Math.PI / 2;
  const EYE = [0, 1.075, -3.86], PY = 0.69, PZ = -4.66, TILT = -0.30, PS = 1500, PX0 = -0.45, PY1 = 0.17, PW = 0.9, PH = 0.6;
  const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), hv = new THREE.Vector3(), ha = new THREE.Vector3(), hs = new THREE.Vector3(), pv = new THREE.Vector3(), gr = new THREE.Vector3();
  const glass = { ok: false, x0: 0, y0: 0, x1: 0, y1: 0 }, GX = 0.172;
  const BACK = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.03, Math.PI, 0, 'YXZ'));
  let J = null, grp = null, stick = null, thr = null, lever = null, bead = null, scr = null, art = null, lx = 0, ly = 0, tk = 0, gk = 1;

  /* Panel yüzeyi: boya, alt paneller, vidalar ve etiketler. em: yalnızca gece ışıyan yazılar */
  function paint(em) {
    const c = makeCanvas(PW * PS, PH * PS), g = c.getContext('2d'), X = (x) => (x - PX0) * PS, Y = (y) => (PY1 - y) * PS; let s = 77; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const rect = (x, y, w, h, f) => { g.fillStyle = f; g.fillRect(X(x - w / 2), Y(y + h / 2), w * PS, h * PS); }, line = (x, y, w, h) => rect(x, y, w, h, em ? '#fff' : '#c9cdbf');
    const lab = (t, x, y, z) => { g.font = '700 ' + (z || 15) + 'px "B612 Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = em ? '#fff' : '#dfe2d4'; g.fillText(t, X(x), Y(y)); };
    if (em) { g.fillStyle = '#2a2a2a'; g.fillRect(0, 0, c.width, c.height); } else {
      g.fillStyle = '#5d646a'; g.fillRect(0, 0, c.width, c.height); for (let i = 0; i < 5200; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.04)'; g.fillRect(rnd() * c.width, rnd() * c.height, 2 + rnd() * 5, 1 + rnd() * 3); }
      const sub = (x, y, w, h) => {
        rect(x, y - 0.001, w + 0.007, h + 0.007, '#1b1e21'); rect(x, y, w, h, '#3d4348'); rect(x, y + h / 2 - 0.0007, w, 0.0014, '#7b838a'); rect(x - w / 2 + 0.0007, y, 0.0014, h, '#646c72');
        for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(190,198,204,' + (0.08 + rnd() * 0.2).toFixed(2) + ')'; const e = rnd() < 0.5; g.fillRect(X(e ? x - w / 2 + rnd() * w : x + (rnd() < 0.5 ? -1 : 1) * w / 2) - 2, Y(e ? y + (rnd() < 0.5 ? -1 : 1) * h / 2 : y - h / 2 + rnd() * h) - 2, 2 + rnd() * 7, 1 + rnd() * 3); }
        for (const a of [-1, 1]) for (const b of [-1, 1]) { const u = X(x + a * (w / 2 - 0.008)), v = Y(y + b * (h / 2 - 0.008)); g.fillStyle = '#16181a'; g.beginPath(); g.arc(u, v, 7, 0, TAU); g.fill(); g.fillStyle = '#8b939a'; g.beginPath(); g.arc(u, v, 5.4, 0, TAU); g.fill(); g.fillStyle = '#2a2d30'; g.save(); g.translate(u, v); g.rotate(rnd() * 3); g.fillRect(-5, -1, 10, 2); g.restore(); }
      };
      for (const a of [-1, 1]) { sub(a * 0.25, -0.012, 0.318, 0.312); sub(a * 0.265, -0.245, 0.29, 0.14); } sub(0, -0.012, 0.166, 0.312); sub(0, -0.245, 0.206, 0.14); sub(0, -0.375, 0.8, 0.09);
    }
    lab('RADAR', -0.25, -0.1565); lab('SİSTEM', 0.25, -0.1565); for (const [t, x] of [['DEVİR', -0.325], ['ISI', -0.205], ['YAKIT', 0.205], ['G YÜKÜ', 0.325]]) lab(t, x, -0.2925, 14);
    ['ANA', 'SİLAH', 'IŞIK', 'RADYO', 'BUZ'].forEach((t, i) => lab(t, -0.076 + i * 0.038, -0.299, 11)); ['AÇIK', '', '', '', ''].forEach((t, i) => t && lab(t, -0.076 + i * 0.038, -0.19, 11)); lab('TAKIM', -0.427, 0.075, 12); line(-0.427, 0.066, 0.034, 0.0012); lab('AŞAĞI', -0.427, -0.062, 11); lab('07', 0.427, 0.02, 26); lab('İNİŞTE', 0.427, -0.01, 10); lab('TAKIM AÇ', 0.427, -0.021, 10);
    return canvasTexture(c, true, false, 4);
  }
  function keysArt() {
    const c = makeCanvas(256, 128), g = c.getContext('2d'); g.font = '700 25px "B612 Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f4f1e8';
    ['1', '2', '3', 'SEÇ', '4', '5', '6', 'SİL', '7', '8', '9', 'GİR'].forEach((t, i) => { g.font = '700 ' + (t.length > 1 ? 19 : 27) + 'px "B612 Mono", monospace'; g.fillText(t, 32 + (i % 4) * 64, 22 + Math.floor(i / 4) * 42); }); return canvasTexture(c, true, false, 2);
  }

  function build(mesh) {
    grp = new THREE.Group(); const g = new GeoBuilder(true), D = C.dark, K = C.black, P = C.plastic, G = lin('#5d646a');
    mt(g, 0.85, 0.05, () => {
      /* çukur: taban, yan duvarlar, arka bölme */
      bx(g, -0.47, -0.12, -5.3, 0.47, -0.08, -2.95, K, 0, true); for (const s of [-1, 1]) { bx(g, s * 0.455, -0.1, -5.2, s * 0.5, 0.74, -2.95, G, 0, true); bx(g, s * 0.40, 0.73, -4.7, s * 0.5, 0.775, -3.0, D, 0, true); }
      bx(g, -0.45, -0.1, -3.02, 0.45, 1.0, -2.95, K, 0, true);
      for (const s of [-1, 1]) g.prism([[s * 0.24, -4.62], [s * 0.455, -4.62], [s * 0.455, -3.2], [s * 0.24, -3.2]], -0.08, 0.5, P);                    // yan konsollar
      for (const s of [-1, 1]) g.prism([[s * 0.16, -4.9], [s * 0.45, -4.9], [s * 0.45, -4.66], [s * 0.16, -4.66]], -0.08, 0.3, K);
    });
    mt(g, 0.72, 0.02, () => {
      /* siperlik: kumaş kaplı, kenarı aşağı kıvrık */
      const rows = [], lip = (u) => 0.915 - 0.072 * Math.pow(Math.abs(u), 2.4); for (let i = 0; i <= 20; i++) { const u = i / 20 * 2 - 1, row = []; for (let k = 0; k <= 6; k++) { const t = k / 6; row.push([u * lerp(0.47, 0.3, t), lip(u) + 0.012 * Math.sin(t * 3.1) - t * t * 0.2 - (k === 0 ? 0.012 : 0), lerp(-4.60, -5.45, t), 0, 0]); } rows.push(row); } let n0 = g.n; g.patch(rows, lin('#15171a'), 0, true);
      const r2 = []; for (let i = 0; i <= 20; i++) { const u = i / 20 * 2 - 1; r2.push([[u * 0.47, lip(u) - 0.012, -4.60, 0, 0], [u * 0.465, lip(u) - 0.024, -4.606, 0, 0], [u * 0.45, Math.min(0.858, lip(u) - 0.02), -4.712, 0, 0]]); } g.patch(r2, K, 0, false); for (let i = n0; i < g.n; i++) { g.uv[i * 2] = 0.95; g.uv[i * 2 + 1] = 0; }
    });
    mt(g, 0.42, 0.35, () => {
      /* HUD: yansıtıcı kutusu, merceği, camın ince kolları */
      bx(g, -0.125, 0.85, -5.0, 0.125, 0.912, -4.66, K, 0, true); bx(g, -0.118, 0.9, -4.668, 0.118, 0.918, -4.655, C.gun, 0, true); for (const s of [-1, 1]) { beam(g, s * GX, 0.90, -4.862, s * GX, 1.185, -4.70, 0.0075, K); beam(g, s * 0.128, 0.88, -4.72, s * GX, 1.02, -4.79, 0.009, K); } beam(g, -GX, 1.185, -4.70, GX, 1.185, -4.70, 0.004, K);
      /* konsol düğmeleri, fırlatma kolu */
      for (const s of [-1, 1]) for (let i = 0; i < 11; i++) for (let k = 0; k < 2; k++) { const x = s * (0.29 + k * 0.09), z = -4.45 + i * 0.115; if (s < 0 && i > 1 && i < 6) continue; if (i % 3 === 0) { g.add(new THREE.CylinderGeometry(0.016, 0.018, 0.026, 14), mat4(x, 0.512, z), C.gun); bx(g, x - 0.002, 0.524, z - 0.015, x + 0.002, 0.527, z, C.white, 0, true); } else bx(g, x - 0.016, 0.5, z - 0.012, x + 0.016, 0.516, z + 0.012, i % 5 === 1 ? C.amber : C.dark, i % 5 === 1 ? 0.8 : 0, true); }
      for (const s of [-1, 1]) beam(g, s * 0.03, 0.32, -3.98, s * 0.03, 0.44, -4.06, 0.018, C.gold); beam(g, -0.03, 0.44, -4.06, 0.03, 0.44, -4.06, 0.018, C.gold);
      for (const s of [-1, 1]) beam(g, s * 0.478, 0.79, -4.5, s * 0.478, 0.80, -2.98, 0.032, D);
    });
    /* kanopi kemeri ve aynalar */
    mt(g, 0.5, 0.3, () => {
      const rows = [], n = 40; for (let i = 0; i <= n; i++) { const a = -0.06 + i / n * (Math.PI + 0.12), ca = Math.cos(a), sa = Math.sin(a), row = []; for (let k = 0; k <= 12; k++) { const b = k / 12 * TAU, cb = Math.cos(b), sb = Math.sin(b), rr = Math.sign(cb) * Math.pow(Math.abs(cb), 0.6) * 0.013, zz = Math.sign(sb) * Math.pow(Math.abs(sb), 0.6) * 0.019; row.push([ca * (0.485 + rr), 0.80 + sa * (0.60 + rr), -4.50 + sa * 0.14 + zz, 0, 0]); } rows.push(row); } g.patch(rows, lin('#23272b'), 0, false);
      for (const s of [-1, 0, 1]) { const a = Math.PI / 2 - s * 0.62, x = Math.cos(a) * 0.452, y = 0.80 + Math.sin(a) * 0.555, z = -4.50 + Math.sin(a) * 0.14 + 0.03, m = mat4(x, y, z, 0.2, -s * 0.34, -s * 0.5); g.add(new THREE.BoxGeometry(0.15, 0.052, 0.018), m, K); }
    });
    { const mm = Gfx.mirrorMat(); for (const s of [-1, 0, 1]) { const a = Math.PI / 2 - s * 0.62, k = new THREE.Mesh(Gfx.mirrorUV(new THREE.PlaneGeometry(0.138, 0.041), 0.33 + s * 0.33, 0.67 + s * 0.33, 0.27, 0.73), mm); k.applyMatrix4(mat4(Math.cos(a) * 0.452, 0.80 + Math.sin(a) * 0.555, -4.50 + Math.sin(a) * 0.14 + 0.03, 0.2, -s * 0.34, -s * 0.5).multiply(mat4(0, 0, 0.0096))); grp.add(k); } }
    const mat = Veh.material({ inside: true, two: true }), m = new THREE.Mesh(g.build(false), mat); m.receiveShadow = true; grp.add(m);

    /* eğimli gösterge paneli: kendi düzleminde kurulur */
    const pn = new THREE.Group(); pn.position.set(0, PY, PZ); pn.rotation.x = TILT; grp.add(pn); const p = new GeoBuilder(true);
    art = Gfx.std({ map: paint(false), emissiveMap: paint(true), emissive: 0x9fe8c0, emissiveIntensity: 0, roughness: 0.62, metalness: 0.12 }, { env: true, key: 'kokpit', hook(sh) { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', 'aiOcc *= 0.42;\n#include <lights_fragment_begin>'); } });
    const face = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), art); face.position.set(PX0 + PW / 2, PY1 - PH / 2, 0); face.receiveShadow = true; pn.add(face);
    const bez = (x, s) => {
      const h = s / 2, o = h + 0.027; mt(p, 0.55, 0.2, () => { bx(p, x - o, h, 0, x + o, o, 0.014, D, 0, true); bx(p, x - o, -o, 0, x + o, -h, 0.014, D, 0, true); bx(p, x - o, -h, 0, x - h, h, 0.014, D, 0, true); bx(p, x + h, -h, 0, x + o, h, 0.014, D, 0, true); });
      mt(p, 0.45, 0.3, () => { for (let i = -2; i <= 2; i++) for (const a of [-1, 1]) { const t = i * s * 0.185, q = a * (h + 0.0135); bx(p, x + t - 0.0085, q - 0.0075, 0.014, x + t + 0.0085, q + 0.0075, 0.021, C.gun, 0, true); bx(p, x + q - 0.0075, t - 0.0085, 0.014, x + q + 0.0075, t + 0.0085, 0.021, C.gun, 0, true); } for (const a of [-1, 1]) for (const b of [-1, 1]) p.add(new THREE.CylinderGeometry(0.0075, 0.0085, 0.02, 12), mat4(x + a * (h + 0.0135), b * (h + 0.0135), 0.02, RX, 0, 0), K); });
      mt(p, 0.7, 0, () => { for (let i = -2; i <= 2; i++) for (const a of [-1, 1]) { const t = i * s * 0.185; bx(p, x + t - 0.0008, a * (h + 0.0135) - 0.005, 0.021, x + t + 0.0008, a * (h + 0.0135) + 0.005, 0.0214, C.white, 0.05, true); } });
    };
    bez(-0.25, 0.225); bez(0.25, 0.225);
    mt(p, 0.55, 0.2, () => { bx(p, -0.092, 0.012, 0, 0.092, 0.146, 0.026, D, 0, true); });
    mt(p, 0.5, 0.15, () => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) bx(p, -0.082 + c * 0.0415, 0.0745 - r * 0.0265, 0.026, -0.0425 + c * 0.0415, 0.0985 - r * 0.0265, 0.033, C.gun, 0, true); });
    mt(p, 0.35, 0.6, () => {
      p.add(new THREE.TorusGeometry(0.0775, 0.0065, 10, 48), mat4(0, -0.085, 0.004), D); for (const x of [-0.325, -0.205, 0.205, 0.325]) p.add(new THREE.TorusGeometry(0.0475, 0.0045, 8, 36), mat4(x, -0.233, 0.003), D);
      for (let i = 0; i < 5; i++) { const x = -0.076 + i * 0.038; p.add(new THREE.CylinderGeometry(0.0085, 0.0095, 0.006, 6), mat4(x, -0.243, 0.003, RX, 0, 0), C.steel); p.add(new THREE.CylinderGeometry(0.0026, 0.0035, 0.034, 8), mat4(x, -0.243 + (i % 2 ? -0.007 : 0.007), 0.02, RX + (i % 2 ? 0.45 : -0.45), 0, 0), C.chrome); }
      for (let i = 0; i < 9; i++) { const x = -0.34 + i * 0.085; p.add(new THREE.CylinderGeometry(0.012, 0.013, 0.018, 16), mat4(x, -0.375, 0.009, RX, 0, 0), K); }
    });
    bx(p, -0.437, -0.045, 0, -0.417, 0.055, 0.004, K, 0, true);
    const pm = new THREE.Mesh(p.build(false), mat); pm.receiveShadow = true; pn.add(pm);
    /* ekranlar */
    const put = (d, x, y, w, h, z, uv) => { const ge = new THREE.PlaneGeometry(w, h); if (uv) { const a = ge.attributes.uv; for (let i = 0; i < 4; i++) a.setXY(i, lerp(uv[0], uv[2], a.getX(i)), lerp(uv[1], uv[3], a.getY(i))); } const o = new THREE.Mesh(ge, d.mat); o.position.set(x, y, z); pn.add(o); return o; };
    scr = { rad: new Dash(256, 256), adi: new Dash(256, 256), sys: new Dash(256, 256), ded: new Dash(512, 128), dial: new Dash(512, 512), warn: new Dash(512, 96) };
    put(scr.rad, -0.25, 0, 0.225, 0.225, 0.004); put(scr.sys, 0.25, 0, 0.225, 0.225, 0.004); put(scr.adi, 0, -0.085, 0.158, 0.158, 0.002); put(scr.ded, 0, 0.1235, 0.166, 0.034, 0.0268);
    put(scr.dial, -0.325, -0.233, 0.094, 0.094, 0.002, [0, 0.5, 0.5, 1]); put(scr.dial, -0.205, -0.233, 0.094, 0.094, 0.002, [0.5, 0.5, 1, 1]); put(scr.dial, 0.205, -0.233, 0.094, 0.094, 0.002, [0, 0, 0.5, 0.5]); put(scr.dial, 0.325, -0.233, 0.094, 0.094, 0.002, [0.5, 0, 1, 0.5]);
    put(scr.warn, -0.25, 0.1515, 0.262, 0.0215, 0.015, [0, 0.5, 1, 1]); put(scr.warn, 0.25, 0.1515, 0.262, 0.0215, 0.015, [0, 0, 1, 0.5]);
    const kt = new THREE.Mesh(new THREE.PlaneGeometry(0.166, 0.083), scr.keys = new THREE.MeshBasicMaterial({ map: keysArt(), transparent: true, toneMapped: false, depthWrite: false })); kt.position.set(0, 0.0592, 0.0334); kt.renderOrder = 2; pn.add(kt);
    /* cam: yeşilimsi, neredeyse görünmez; kenarı ışığı tutar */
    const gm = new THREE.MeshBasicMaterial({ color: 0x5fd6a6, transparent: true, opacity: 0.055, depthWrite: false, side: THREE.DoubleSide, fog: false }), gl = new THREE.Mesh(new THREE.PlaneGeometry(GX * 2, 0.326), scr.gm = gm); gl.position.set(0, 1.0425, -4.781); gl.rotation.x = 0.516; gl.renderOrder = 9; grp.add(gl);
    const tape=document.createElement('canvas');tape.width=512;tape.height=128;
    scr.flight=tape.getContext('2d');scr.flightMap=new THREE.CanvasTexture(tape);
    scr.flightMap.colorSpace=THREE.SRGBColorSpace;scr.flightMap.generateMipmaps=false;scr.flightMap.minFilter=THREE.LinearFilter;
    const strip=new THREE.Mesh(new THREE.PlaneGeometry(.315,.079),new THREE.MeshBasicMaterial({map:scr.flightMap,transparent:true,depthWrite:false,toneMapped:false}));
    strip.position.set(0,.117,.004);strip.renderOrder=11;gl.add(strip);
    /* lövye, gaz kolu, iniş takımı kolu */
    const part = (fn, x, y, z, to) => { const b = new GeoBuilder(true); fn(b); const o = new THREE.Mesh(b.build(false), mat), q = new THREE.Group(); o.receiveShadow = true; q.add(o); q.position.set(x, y, z); (to || grp).add(q); return q; };
    stick = part((b) => mt(b, 0.55, 0.1, () => { b.add(new THREE.CylinderGeometry(0.015, 0.028, 0.3, 14), mat4(0, 0.15, 0), D); b.add(new THREE.CylinderGeometry(0.021, 0.024, 0.13, 14), mat4(0, 0.35, 0, -0.12, 0, 0), K); ball(b, 0, 0.425, -0.008, 0.03, K, 0, 1, 0.9, 1.15, 14, 10); bx(b, -0.009, 0.44, -0.03, 0.009, 0.456, -0.012, C.red, 0.4, true); bx(b, -0.007, 0.36, -0.032, 0.007, 0.395, -0.022, C.red, 0, true); b.add(new THREE.CylinderGeometry(0.05, 0.075, 0.05, 18), mat4(0, 0.02, 0), K); }), 0, 0.04, -4.30);
    thr = part((b) => mt(b, 0.5, 0.15, () => { bx(b, -0.018, 0, -0.018, 0.018, 0.09, 0.018, D, 0, true); b.add(new THREE.CylinderGeometry(0.026, 0.026, 0.12, 14), mat4(0, 0.11, 0, 0, 0, RX), K); for (let i = 0; i < 3; i++) bx(b, -0.04 + i * 0.03, 0.132, -0.01, -0.022 + i * 0.03, 0.14, 0.01, i === 1 ? C.red : C.gun, 0, true); }), -0.34, 0.5, -4.2);
    lever = part((b) => { mt(b, 0.4, 0.5, () => bx(b, -0.004, -0.004, 0, 0.004, 0.004, 0.055, C.steel, 0, true)); mt(b, 0.6, 0, () => { b.add(new THREE.CylinderGeometry(0.0155, 0.0155, 0.017, 20), mat4(0, 0, 0.062, 0, 0, RX), C.white, 0.04); b.add(new THREE.CylinderGeometry(0.008, 0.008, 0.019, 14), mat4(0, 0, 0.062, 0, 0, RX), C.red, 0.3); }); }, -0.427, 0.005, 0.002, pn);
    bead = Veh.charm(mat, 0.055); bead.position.set(0.17, 1.357, -4.375); grp.add(bead);
    grp.visible = false; mesh.add(grp); mesh.userData.glassMat.userData.op = mesh.userData.glassMat.opacity;
    J = { group: mesh, proxy: null, inside(on) { const u = mesh.userData; grp.visible = on; u.pit.visible = !on; u.bodyMat.userData.uPit.value = on ? 1 : 0; u.glassMat.opacity = on ? 0.03 : u.glassMat.userData.op; Gfx.fx.aoR = undefined; glass.ok = false; } };
  }
  function proxy(mesh) { const p = new THREE.Group(), gm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); for (const k of ['body', 'nozzle']) { const m = new THREE.Mesh(mesh.userData[k].geometry, gm); m.castShadow = true; p.add(m); } for (const k in mesh.userData.move) { const o = mesh.userData.move[k].o, m = new THREE.Mesh(o.geometry, gm); m.position.copy(o.position); m.castShadow = true; p.add(m); } p.visible = false; Gfx.scene.add(p); return p; }
  /* Kabin ilk bakıştan önce, yükleme sırasında da kurulabilir */
  function prep(mesh) { if (!J) { Forms.init(); build(mesh); J.proxy = proxy(mesh); } return J; }
  function enter(mesh) { Forms.enterInside(prep(mesh)); }
  function leave() { glass.ok = false; if (J && J.proxy.visible) Forms.outside(); }

  /* ---------------- canlı göstergeler ---------------- */
  function dials(d, P) {
    d.clear('#060709'); const g = d.g, one = (cx, cy, k, s, r0, col) => {
      g.save(); g.translate(cx, cy); g.fillStyle = '#0c0e11'; g.beginPath(); g.arc(0, 0, 124, 0, TAU); g.fill(); const a0 = 0.75 * Math.PI, sp = 1.5 * Math.PI; g.lineWidth = 11; g.strokeStyle = '#d5321f'; g.beginPath(); g.arc(0, 0, 104, a0 + sp * r0, a0 + sp); g.stroke(); g.strokeStyle = '#4bb97a'; g.beginPath(); g.arc(0, 0, 104, a0 + sp * 0.25, a0 + sp * r0); g.stroke();
      g.fillStyle = '#eef0e6'; for (let i = 0; i <= 20; i++) { g.save(); g.rotate(a0 + sp * i / 20); g.fillRect(i % 2 ? 100 : 88, -(i % 2 ? 1.5 : 3), i % 2 ? 14 : 26, i % 2 ? 3 : 6); g.restore(); } g.save(); g.rotate(a0 + sp * clamp(k, 0, 1.04)); g.fillStyle = col || '#ffc914'; g.beginPath(); g.moveTo(-24, -6); g.lineTo(92, -2); g.lineTo(92, 2); g.lineTo(-24, 6); g.fill(); g.restore(); g.fillStyle = '#2b2f33'; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill(); g.restore(); d.txt(s, cx, cy + 66, 40, '#eef0e6');
    };
    const rpm = P.boosting ? 1 : clamp(0.42 + P.speed / 190, 0.3, 0.94), f = P.fuel / P.tank; one(128, 128, rpm * 0.95, String(Math.round(rpm * 104)), 0.92); one(384, 128, 0.35 + rpm * 0.52 + (P.boosting ? 0.1 : 0), String(Math.round(320 + rpm * 480 + (P.boosting ? 90 : 0))), 0.86); one(128, 384, f, String(Math.round(f * 100)), 2, f < 0.2 ? '#ff5a48' : undefined); one(384, 384, clamp((gk + 2) / 12, 0, 1), gk.toFixed(1), 0.85); d.done();
  }
  function lamps(d, P, time) {
    d.clear('#0a0b0c'); const g = d.g, bl = Math.floor(time * 5) % 2 === 0, cell = (i, r, t, on, c) => { const x = i * 128 + 3, y = r * 48 + 3; g.fillStyle = on ? c : '#17191b'; g.fillRect(x, y, 122, 42); d.txt(t, x + 61, y + 23, 26, on ? '#0b0c0d' : '#666c70'); }, st = Save.stat('engine');
    cell(0, 0, 'UYARI', !!P.warn && bl, '#ff4a36'); cell(1, 0, 'GÖVDE', P.hp < P.maxHp * 0.35 && bl, '#ff4a36'); cell(2, 0, 'YAKIT', P.fuel < P.tank * 0.2, '#ffb01f'); cell(3, 0, 'SÜRAT', P.speed < st.cruise * 0.6, '#ffb01f'); cell(0, 1, 'İRTİFA', !!P.lowAlt, '#ffb01f'); cell(1, 1, 'KİLİT', !!P.locked && bl, '#ff4a36'); cell(2, 1, 'TAKIM', P.gear > 0.9, '#46e08a'); cell(3, 1, 'FREN', !!P.braking, '#46e08a'); d.done();
  }
  function ded(d,P) {
    d.clear('#031208');
    const m=World.S&&World.S.mission,t=m&&m.marks&&m.marks.find(e=>e.alive);
    const c=['#80ffba','#a1ff85','#75e3ff','#75ffe3','#8ecaff','#ffcf71','#ffe3a6'][Fleet.pick(0)];
    d.txt(Fleet.name(0).toUpperCase(),12,33,40,c,'left');
    d.txt('YÖN '+String(Math.round(P.heading)%360).padStart(3,'0'),238,33,31,c,'center');
    d.txt('G '+gk.toFixed(1),500,33,34,c,'right');
    d.txt(t?'HEDEF '+Math.round(Math.hypot(t.x-P.x,t.z-P.z))+' m':'SERBEST AV',12,92,33,c,'left');
    d.txt('R '+P.rk+' / F '+P.ms,500,92,30,c,'right');
    d.done();
  }

  function pose(time, P) {
    if (!J || !grp.visible) return;
    if(!scr.nextTape||time>=scr.nextTape||time<scr.nextTape-1){
      scr.nextTape=time+.095;
      const g=scr.flight;g.clearRect(0,0,512,128);g.fillStyle='#a1ffdd';g.strokeStyle='#8effcc';g.lineWidth=3;
      g.shadowColor='#082b28';g.shadowBlur=5;g.font='bold 36px monospace';g.textAlign='center';
      g.fillText(Fleet.name(0).toUpperCase(),113,44);g.fillText('RK '+P.rk+'  F '+P.ms,380,44);
      g.save();g.translate(256,116);g.rotate(-P.rollDeg*Math.PI/180);
      g.beginPath();for(let j=-6;j<=6;j++){
        g.moveTo(j*32,-26);g.lineTo(j*32,j%3===0?-5:-16);
      }
      g.stroke();g.restore();g.fillRect(251,64,10,18);scr.flightMap.needsUpdate=true;
    }
    J.proxy.position.copy(P.pos); J.proxy.quaternion.copy(P.quat); const c = P.ctl, nt = Sky.st.night;
    stick.rotation.x = damp(stick.rotation.x, clamp(c.p + c.my * 0.8, -1, 1) * 0.24, 12, 0.016); stick.rotation.z = damp(stick.rotation.z, -clamp(c.r + c.mx * 0.8, -1, 1) * 0.28, 12, 0.016); tk = damp(tk, P.boosting ? 1 : P.braking ? -0.6 : 0.2, 7, 0.016); thr.position.z = -4.14 - tk * 0.13; thr.rotation.x = -tk * 0.3; lever.rotation.x = lerp(-0.55, 0.55, P.gear || 0);
    { const M = Gfx.mir; _v.set(0, 1.55, -2.2).applyQuaternion(P.quat).add(P.pos); M.on = true; M.x = _v.x; M.y = _v.y; M.z = _v.z; M.q.copy(P.quat).multiply(BACK); M.hide.length = 0; M.hide.push(grp); }
    art.emissiveIntensity = 0.55 * nt; const k = 0.42 + 0.5 * (1 - nt); scr.keys.color.setRGB(k, k, k * 0.96); scr.gm.opacity = lerp(0.055, 0.018, nt);
    if (scr.rad.due(time, 15)) scr.rad.radar(P); if (scr.adi.due(time + 0.02, 24)) scr.adi.adi(P); if (scr.sys.due(time + 0.04, 10)) scr.sys.jet(P); if (scr.dial.due(time + 0.03, 12)) dials(scr.dial, P); if (scr.warn.due(time + 0.01, 10)) lamps(scr.warn, P, time); if (scr.ded.due(time + 0.05, 6)) ded(scr.ded, P);
  }
  function camera(dt, P, bk) {
    const cam = Gfx.camera, l = Input.glance(), back = Input.held('back'); lx = damp(lx, back ? 2.4 : -l.x * 1.9, 6, dt); ly = damp(ly, l.y * 0.9, 6, dt);
    /* baş, ivmeye göre hafif savrulur; dönüşte ufka doğru eğilir */
    ha.set(P.vx, P.vy, P.vz).sub(pv).multiplyScalar(1 / Math.max(dt, 1e-3)); pv.set(P.vx, P.vy, P.vz); if (ha.lengthSq() > 90000) ha.set(0, 0, 0); _q.copy(P.quat).invert(); ha.applyQuaternion(_q); hs.lerp(ha, 1 - Math.exp(-dt * 9)); hv.x = damp(hv.x, clamp(-ha.x * 0.0007, -0.035, 0.035), 5, dt); hv.y = damp(hv.y, clamp(-ha.y * 0.0007, -0.05, 0.03), 5, dt); hv.z = damp(hv.z, clamp(-ha.z * 0.0009, -0.05, 0.07), 5, dt);
    gr.set(0, -9.81, 0).applyQuaternion(_q); if (bead) bead.swing(gr.x - hs.x * 0.5, gr.y - hs.y * 0.5, gr.z - hs.z * 0.5, dt); gk = damp(gk, clamp((hs.y - gr.y) / 9.81, -2, 9.9), 6, dt);
    _v.set(EYE[0] + hv.x + Math.sin(lx) * -0.06, EYE[1] + hv.y, EYE[2] + hv.z).applyQuaternion(P.quat).add(P.pos); cam.position.copy(_v); const roll = clamp(P.rollDeg * DEG, -1.2, 1.2) * (1 - smoothstep(0.7, 0.95, Math.abs(P.fy)));
    _e.set(ly - 0.035, lx, roll * 0.2); _q.setFromEuler(_e); cam.quaternion.copy(P.quat).multiply(_q); const f = 74 + bk * 7; if (Math.abs(cam.fov - f) > 0.05) { cam.fov = damp(cam.fov, f, 5, dt); cam.updateProjectionMatrix(); }
    /* HUD camının ekrandaki yeri: göstergeler bu çerçevenin içine çizilir */
    glass.ok = Math.abs(lx) < 0.5 && Math.abs(ly) < 0.4; if (glass.ok) { cam.updateMatrixWorld(); glass.x0 = 1; glass.x1 = -1; _v.set(-GX, 1.18, -4.703).applyQuaternion(P.quat).add(P.pos).project(cam); glass.y1 = _v.y; glass.x0 = _v.x; _v.set(GX, 1.18, -4.703).applyQuaternion(P.quat).add(P.pos).project(cam); glass.x1 = _v.x; glass.y1 = Math.min(glass.y1, _v.y); _v.set(0, 0.935, -4.842).applyQuaternion(P.quat).add(P.pos).project(cam); glass.y0 = _v.y; }
  }
  return { prep, enter, leave, pose, camera, glass };
})();
