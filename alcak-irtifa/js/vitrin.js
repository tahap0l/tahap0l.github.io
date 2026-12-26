'use strict';
/* Vitrin: menünün üç boyutlu parçaları. Yazıdan kesilmiş dev harfler apronda durur ve gölge düşürür; makine düğmelerindeki resimler
   gerçek modellerden çekilir, üstüne gelince döner; kamera fareyle çevrilir; levhalar uzayda eğik durup imleci izler */

const Text3D = (() => {
  /* Yazıyı tuvale basıp kenarını izler (yürüyen kareler), sadeleştirir ve katı cisme çevirir. Boy: büyük harf yüksekliği = 1 */
  const PX = 132, FONTS = { S: '900 ' + PX + 'px "Big Shoulders Stencil", "Arial Black", sans-serif', N: '700 ' + PX + 'px "Barlow Semi Condensed", "Arial Narrow", sans-serif' }, cache = new Map(), caps = {};
  const cap = (f) => { if (!caps[f]) { const m = makeCanvas(8, 8).getContext('2d'); m.font = FONTS[f]; caps[f] = (m.measureText('H').actualBoundingBoxAscent || PX * 0.72) / PX; } return caps[f]; };
  const CASES = [[], ['T', 'L'], ['R', 'T'], ['R', 'L'], ['B', 'R'], ['T', 'L', 'B', 'R'], ['B', 'T'], ['B', 'L'], ['L', 'B'], ['T', 'B'], ['R', 'T', 'L', 'B'], ['R', 'B'], ['L', 'R'], ['T', 'R'], ['L', 'T'], []];
  function trace(ch, FONT) {
    const m = makeCanvas(8, 8).getContext('2d'); m.font = FONT; const adv = m.measureText(ch).width, W = Math.ceil(adv) + 24, H = Math.round(PX * 1.7), base = Math.round(PX * 1.22), c = makeCanvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    g.font = FONT; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic'; g.fillText(ch, 12, base); const d = g.getImageData(0, 0, W, H).data, A = (x, y) => d[(y * W + x) * 4 + 3], next = new Map(), pos = new Map();
    const pt = (e, x, y) => { let k, p; if (e === 'T' || e === 'B') { const v = e === 'T' ? y : y + 1, a = A(x, v), b = A(x + 1, v); k = 2 * (v * W + x); p = [x + clamp((127.5 - a) / (b - a), 0.02, 0.98), v]; } else { const u = e === 'L' ? x : x + 1, a = A(u, y), b = A(u, y + 1); k = 2 * (y * W + u) + 1; p = [u, y + clamp((127.5 - a) / (b - a), 0.02, 0.98)]; } pos.set(k, p); return k; };
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) { const n = (A(x, y) > 127 ? 1 : 0) | (A(x + 1, y) > 127 ? 2 : 0) | (A(x + 1, y + 1) > 127 ? 4 : 0) | (A(x, y + 1) > 127 ? 8 : 0), q = CASES[n]; for (let i = 0; i < q.length; i += 2) next.set(pt(q[i], x, y), pt(q[i + 1], x, y)); }
    const loops = []; while (next.size) { const s = next.keys().next().value, l = []; let k = s; do { l.push(pos.get(k)); const n = next.get(k); next.delete(k); k = n; } while (k !== s && k !== undefined && next.has(k)); if (l.length > 8) loops.push(slim(l, 0.55).map(p => [(p[0] - 12) / PX, (base - p[1]) / PX])); }
    return { loops, adv: adv / PX };
  }
  /* Douglas–Peucker, kapalı eğri */
  function slim(l, tol) {
    let a = 0, b = 0, best = 0; for (let i = 1; i < l.length; i++) { const d = Math.hypot(l[i][0] - l[0][0], l[i][1] - l[0][1]); if (d > best) { best = d; b = i; } }
    const cut = (i, j) => { let k = -1, m = tol; const p = l[i % l.length], q = l[j % l.length], dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1; for (let u = i + 1; u < j; u++) { const r = l[u % l.length], e = Math.abs((r[0] - p[0]) * dy - (r[1] - p[1]) * dx) / n; if (e > m) { m = e; k = u; } } return k < 0 ? [p] : cut(i, k).concat(cut(k, j)); };
    return cut(a, b).concat(cut(b, l.length));
  }
  const area = l => { let s = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
  const inside = (l, p) => { let r = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) { const a = l[i], b = l[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) r = !r; } return r; };
  /* Tek harf: ön yüzü +Z'ye bakan, kalınlığı `depth` olan geometri (0: yüzler, 1: yanlar) */
  function glyph(ch, depth, bevel, font) {
    const key = ch + '|' + depth + '|' + bevel + (font || 'S'); if (cache.has(key)) return cache.get(key); const t = trace(ch, FONTS[font || 'S']), L = t.loops.map(l => ({ l, a: area(l) })); let geo = null;
    if (L.length) {
      let big = L[0]; for (const o of L) if (Math.abs(o.a) > Math.abs(big.a)) big = o; const sg = Math.sign(big.a), outs = L.filter(o => Math.sign(o.a) === sg), shapes = [];
      for (const o of outs) { const s = new THREE.Shape(o.l.map(p => new THREE.Vector2(p[0], p[1]))); for (const h of L) if (Math.sign(h.a) !== sg && inside(o.l, h.l[0])) s.holes.push(new THREE.Path(h.l.map(p => new THREE.Vector2(p[0], p[1])))); shapes.push(s); }
      geo = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments: 1, steps: 1 }); geo.translate(0, 0, -depth / 2);
    }
    const r = { geo, adv: t.adv }; cache.set(key, r); return r;
  }
  return { glyph, cap };
})();

const Vitrin = (() => {
  const A0 = 1.02, LINES = ['ALÇAK', 'İRTİFA'], CH = 0.74, GAP = 0.2, THICK = 0.2, reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const O = { off: 0, el: 0, v: 0, zoom: 1, z: 1, idle: 9, R: 0, x: 0, y: 0, z0: 0, t: 0, T: null }; const fingers = new Map(); let drag = null, sign = null, letters = [], mats = null, wide = false, mx = 0, my = 0, tx = 0, ty = 0, lastS = '', riseT = 0, key = '';

  /* ---------------- dev harfler ---------------- */
  function build() {
    mats = [Gfx.std({ color: 0xffb200, emissive: 0xffa000, emissiveIntensity: 0 }, { lambert: true }), Gfx.std({ color: 0x17191c, roughness: 0.5, metalness: 0.35 }, { env: true }), Gfx.std({ vertexColors: true, roughness: 0.6, metalness: 0.4 }, { env: true })];
    sign = new THREE.Group(); sign.visible = false; Gfx.scene.add(sign); const steel = lin('#4a4f56'), dark = lin('#24272b'), g = new GeoBuilder(false); let wMax = 0; const rows = LINES.map(s => { const L = [...s].map(c => Text3D.glyph(c, THICK, 0.016)), w = L.reduce((a, q) => a + q.adv, 0); wMax = Math.max(wMax, w); return { L, w }; });
    rows.forEach((r, i) => {
      const y = i ? 0.24 : 0.24 + CH + GAP, k = wMax / r.w; let x = -wMax / 2; for (const q of r.L) { const w = q.adv * k; if (q.geo) { const m = new THREE.Mesh(q.geo, [mats[0], mats[1]]); m.position.set(x + w / 2, y, 0); m.geometry = q.geo; m.userData = { x: x + (w - q.adv) / 2, y, n: letters.length, v: 0, s: 0, a: 0 }; m.castShadow = true; m.receiveShadow = true; sign.add(m); letters.push(m); } x += w; }
      g.box(-wMax / 2 - 0.1, y - 0.045, -0.07, wMax / 2 + 0.1, y - 0.012, 0.07, steel, 0, true);
    });
    const top = 0.24 + CH * 2 + GAP; for (let i = 0; i <= 5; i++) { const x = -wMax / 2 + wMax * i / 5; g.box(x - 0.018, 0, -0.2, x + 0.018, top - 0.1, -0.165, steel, 0, true); g.add(new THREE.BoxGeometry(0.03, 1.5, 0.03), mat4(x, 0.68, -0.42, 0.34, 0, 0), dark); g.box(x - 0.07, 0, -0.75, x + 0.07, 0.05, -0.1, dark, 0, true); }
    g.box(-wMax / 2 - 0.06, 0.62, -0.2, wMax / 2 + 0.06, 0.65, -0.17, steel, 0, true); g.box(-wMax / 2 - 0.06, 1.5, -0.2, wMax / 2 + 0.06, 1.53, -0.17, steel, 0, true); const m = new THREE.Mesh(g.build(false), mats[2]); m.castShadow = m.receiveShadow = true; sign.add(m); sign.userData.w = wMax;
  }
  /* Harfler sırayla zıplayıp yerine oturur */
  function jump() { riseT = 0; for (const m of letters) { m.userData.s = 0; m.userData.v = 0; } }
  function hop() { for (const m of letters) m.userData.v += 2.2; }
  function letterTick(dt) {
    riseT += dt; const T = O.t; for (const m of letters) { const u = m.userData, on = riseT > 0.12 + u.n * 0.055 ? 1 : 0; u.v += ((on - u.s) * 95 - u.v * 9) * dt; u.s += u.v * dt; const s = Math.max(0.001, u.s); m.position.set(u.x, u.y, 0); m.scale.set(1, s, 1); m.rotation.y = reduce ? 0 : Math.sin(T * 0.7 + u.n * 0.6) * 0.035; }
    const p = Gfx.preset, k = Math.max(p.windowGlow || 0, 0); mats[0].emissiveIntensity = 0.16 * smoothstep(0, 0.6, k) + 0.22 * Math.max(0, k - 0.5) * (0.94 + 0.06 * Math.sin(T * 9));
  }

  /* ---------------- vitrin kamerası ---------------- */
  /* (x, y, z): makinenin yeri; R: uzaklık; look: bakılan yükseklik; floor: kameranın inemeyeceği yer */
  function cam(dt, x, y, z, R, look, floor) {
    if (O.T) { stand(dt, x, Player.y, z, floor); return A0; }
    if (!sign) build(); O.t += dt; O.idle += dt; const c = Gfx.camera, k = (x + '|' + R) !== key; if (k) { if (Math.abs(x - O.x) > 40 || !O.R) { O.R = R; jump(); } else hop(); key = x + '|' + R; } O.x = x; O.R = damp(O.R, R, 5, dt);
    if (!drag) { O.off += O.v * dt; O.v *= Math.exp(-2.2 * dt); if (O.idle > 6) { O.off -= Math.round(O.off / TAU) * TAU; O.off = damp(O.off, 0, 0.7, dt); O.el = damp(O.el, 0, 0.7, dt); } } O.z = damp(O.z, O.zoom, 8, dt);
    const sway = smoothstep(2, 9, O.idle), a = A0 + O.off + Math.sin(O.t * 0.16) * 0.2 * sway - mx * 0.05, el = clamp(0.2 + Math.sin(O.t * 0.23) * 0.055 * sway + O.el + my * 0.03, -0.04, 1.35), r = O.R * O.z, h = Math.cos(el) * r;
    if (Math.abs(c.fov - 44) > 0.05 || c.near !== 0.6) { c.fov = 44; c.near = 0.6; c.updateProjectionMatrix(); } const cy = Math.max(y + look + Math.sin(el) * r, floor + 0.8), aim = wide ? lerp(y + look, floor + O.R * 0.158, clamp(Math.cos(el) * 1.6 - 0.6, 0, 1) * (O.z > 0.8 ? 1 : smoothstep(0.5, 0.8, O.z))) : y + look - O.R * 0.05, sx = wide ? O.R * 0.03 : 0; c.position.set(x + Math.sin(a) * h, cy, z + Math.cos(a) * h); c.up.set(0, 1, 0); c.lookAt(x + Math.cos(a) * sx, aim, z - Math.sin(a) * sx);
    const s = O.R * 0.272, dk = O.R * 0.62; sign.visible = wide; sign.position.set(x - Math.sin(A0) * dk, floor, z - Math.cos(A0) * dk); sign.rotation.y = A0; sign.scale.setScalar(s); letterTick(dt); Thumbs.tick(dt); return a;
  }
  /* Makinenin boşluğa sığması için gereken uzaklık ve o yönde duvara kadar olan pay (0..1) */
  const reach = (T, k) => { const tv = Math.tan(20 * DEG), th = tv * Gfx.camera.aspect; return Math.max(T.h / (2 * tv * T.fh), T.w / (2 * th * T.fw)) * k * 0.98 + T.w * 0.2; };
  function clear(T, x, y, z, V) { const d = reach(T, V[2]) + 0.6, a = T.base + V[0], ce = Math.cos(V[1]), tx = x - Math.sin(T.base) * V[3], tz = z - Math.cos(T.base) * V[3], ty = y + T.dy + 0.4; return City.segmentHit(tx, ty, tz, tx + Math.sin(a) * ce * d, ty + Math.sin(V[1]) * d, tz + Math.cos(a) * ce * d) ? City.hit.t : 1; }
  /* Modifiye ekranı: makine panelin kapatmadığı boşluğun ortasında durur; seçilen sekme kamerayı ilgili yere götürür, sürükleyince döner */
  function stand(dt, x, y, z, floor) {
    const T = O.T, c = Gfx.camera; if (!T) return; O.t += dt; if (sign) sign.visible = false; Thumbs.tick(dt); if (drag) T.go = false; else { T.off += O.v * dt; O.v *= Math.exp(-2.4 * dt); } if (T.go) { const V = T.to; T.off = damp(T.off, V[0], 3.6, dt); T.el = damp(T.el, V[1], 3.6, dt); T.k = damp(T.k, V[2], 3.6, dt); T.at = damp(T.at, V[3], 3.6, dt); }
    if (Math.abs(c.fov - 40) > 0.05 || c.near !== 0.25) { c.fov = 40; c.near = 0.25; c.updateProjectionMatrix(); } const tv = Math.tan(20 * DEG), th = tv * c.aspect, a = T.base + T.off + (reduce ? 0 : Math.sin(O.t * 0.4) * 0.03), el = clamp(T.el, -0.03, 1.35), sa = Math.sin(a), ca = Math.cos(a), ce = Math.cos(el), se = Math.sin(el);
    let d = reach(T, T.k); const tx = x - Math.sin(T.base) * T.at, tz = z - Math.cos(T.base) * T.at, ty = y + T.dy; if (Game.state !== 'menu' && City.segmentHit(tx, ty + 0.4, tz, tx + sa * ce * (d + 0.6), ty + 0.4 + se * (d + 0.6), tz + ca * ce * (d + 0.6))) d = Math.max(d * 0.35, City.hit.t * (d + 0.6) - 0.6);
    c.position.set(tx + sa * ce * d, Math.max(ty + se * d, floor + 0.3), tz + ca * ce * d); c.up.set(0, 1, 0); const sx = -T.cx * th * d, sy = -T.cy * tv * d; c.lookAt(tx + ca * sx + sa * se * sy * -1, ty + ce * sy, tz - sa * sx + ca * se * sy * -1);
  }
  function off() { if (sign) sign.visible = false; }
  /* Makine nerede dursun: seçim değişince harfler zıplar */

  /* ---------------- makine resimleri ---------------- */
  const Thumbs = (() => {
    const W = 236, H = 104, LAY = 7, done = {}, cvs = [], box = {}, buf = new Uint8Array(W * H * 4); let rt = null, out = null, mat = null, cam3 = null, hot = -1, ang = 0, wait = 0.6, night = -1;
    const canvas = i => cvs[i] || (cvs[i] = Object.assign(makeCanvas(W, H), { className: 'mk-3d' }));
    function init() {
      rt = new THREE.WebGLRenderTarget(W * 2, H * 2, { type: THREE.HalfFloatType, samples: 4 }); out = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }); cam3 = new THREE.PerspectiveCamera(22, W / H, 0.5, 400); cam3.layers.set(LAY);
      mat = Gfx.fsMat(`uniform sampler2D tS; uniform float uE; varying vec2 vUv; void main() { vec4 s = texture2D(tS, vUv); float a = clamp(s.a, 0.0, 1.0); vec3 c = max(s.rgb, vec3(0.0)) * uE; c = c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14); c = mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.12); gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), a); }`, { tS: { value: rt.texture }, uE: { value: 1 } }); mat.blending = THREE.NoBlending;
      Gfx.scene.traverse(o => { if (o.isLight) o.layers.enable(LAY); });
    }
    const model = i => (i ? Forms.get(i).group : Player.jetMesh);
    function measure(i, G) {
      const F = i ? Forms.impl[i] : null; if (F && F.bust) return (box[i] = { c: new THREE.Vector3(...F.bust[0]), s: new THREE.Vector3(...F.bust[1]), r: Math.hypot(F.bust[1][0], F.bust[1][2]) / 2 });      // insan boyundakilerin portresi çekilir
      const b = new THREE.Box3(), t = new THREE.Box3(), inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), m = new THREE.Matrix4(); G.traverse(o => { if (!o.isMesh || o.isInstancedMesh || !o.castShadow) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld)); b.union(t); });
      const c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3()); return (box[i] = { c, s, r: Math.hypot(s.x, s.z) / 2 });
    }
    function draw(i, yaw) {
      if (!rt) init(); const G = model(i), R = Gfx.renderer, vis = G.visible, sh = Gfx.shared; G.visible = true; G.updateMatrixWorld(true); const b = box[i] || measure(i, G), hv = Math.tan(cam3.fov * DEG / 2), e = 0.24, d = Math.max(fit(b, yaw, e, hv), fit(b, Y0, e, hv) * 0.86);
      cam3.position.set(b.c.x + Math.sin(yaw) * Math.cos(e) * d, b.c.y + Math.sin(e) * d, b.c.z + Math.cos(yaw) * Math.cos(e) * d).applyMatrix4(G.matrixWorld); _t.copy(b.c).applyMatrix4(G.matrixWorld); _u.set(0, 1, 0).transformDirection(G.matrixWorld); cam3.up.copy(_u); cam3.lookAt(_t); cam3.near = Math.max(0.3, d - b.r * 1.6); cam3.far = d + b.r * 2; cam3.updateProjectionMatrix(); cam3.updateMatrixWorld();
      G.traverse(o => o.layers.enable(LAY)); const f = sh.uFlashOn.value, hw = sh.uHeadP.value.w, fog = sh.uFogP.value.x; sh.uFlashOn.value = 0; sh.uHeadP.value.w = 0; sh.uFogP.value.x = 0; const col = R.getClearColor(_c), al = R.getClearAlpha(), sm = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false;
      const m0 = Gfx.missed; R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(Gfx.scene, cam3); const late = Gfx.missed !== m0; if (!late) mat.uniforms.uE.value = (Sky.st.night > 0.5 ? 9 : 1.5) * (Gfx.preset.elev < 12 ? 1.5 : 1); if (!late) { Gfx.pass(mat, out); R.readRenderTargetPixels(out, 0, 0, W, H, buf); } R.setRenderTarget(null); R.setClearColor(col, al); R.shadowMap.autoUpdate = sm; sh.uFlashOn.value = f; sh.uHeadP.value.w = hw; sh.uFogP.value.x = fog; G.visible = vis; if (late) return false;                       // malzemesi henüz derleniyor: resim sonra çekilir
      const g = canvas(i).getContext('2d'), im = g.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); g.putImageData(im, 0, 0); return true;
    }
    /* Kutunun sekiz köşesi de kadraja girecek uzaklık */
    function fit(b, yaw, e, hv) { let d = 0; const sy = Math.sin(yaw), cy = Math.cos(yaw), se = Math.sin(e), ce = Math.cos(e); for (let k = 0; k < 8; k++) { const x = b.s.x * (k & 1 ? 0.5 : -0.5), y = b.s.y * (k & 2 ? 0.5 : -0.5), z = b.s.z * (k & 4 ? 0.5 : -0.5), r = x * cy - z * sy, f = x * sy + z * cy, u = y * ce - f * se, n = f * ce + y * se; d = Math.max(d, n * 0.7 + Math.abs(r) / (hv * cam3.aspect * 1.36), n * 0.7 + Math.abs(u) / (hv * 1.2)); } return d; }
    const _t = new THREE.Vector3(), _u = new THREE.Vector3(), _c = new THREE.Color(), Y0 = 2.45;
    /* Boş zamanda sırayla çekilir: her karede en çok bir makine */
    function tick(dt) {
      if (Game.state !== 'menu' || Sky.busy || Forms.morph.t < Forms.morph.dur) return; const n = Sky.st.night > 0.5 ? 1 : 0; if (n !== night) { night = n; for (const k in done) delete done[k]; } wait -= dt; if (wait > 0) return;
      const L = Forms.LIST; for (let i = 0; i < L.length; i++) { if (done[i] || (i && !L[i].impl)) continue; wait = 0.12; if (shoot(i)) fill(document); return; }
      if (hot >= 0 && done[hot] && !reduce) { ang += dt * 1.5; draw(hot, Y0 + ang); }
    }
    function shoot(i) { done[i] = true; if (i && i !== Garage.shown) { const F = Forms.get(i); if (!box[i]) { const back = keep(); F.enter({ x: 0, y: 40, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, speed: 0, from: 0 }); if (F.still) F.still(); else if (F.pose) F.pose(Gfx.time, 0.016); back(); } } if (!draw(i, Y0)) return (done[i] = false); const b = $('mk-' + i); if (b) dress(b, i); return true; }
    /* Kalkıştan önce eksik kalan resimler (yükleme ekranının arkasında) */
    function all() { const L = Forms.LIST; let n = 0; night = Sky.st.night > 0.5 ? 1 : 0; for (let i = 0; i < L.length; i++) if (!done[i] && (!i || L[i].impl)) { try { if (shoot(i)) n++; } catch (e) { console.error(e); } } if (n) fill(document); }
    /* Bir makineyi resim için kurmak oyuncunun yerini değiştirmesin */
    function keep() { const P = Player, o = {}, v = {}; for (const k of Object.keys(P)) { const d = Object.getOwnPropertyDescriptor(P, k); if (!('value' in d)) continue; if (d.value && d.value.isVector3) v[k] = d.value.clone(); else o[k] = d.value; } return () => { Object.assign(P, o); for (const k in v) P[k].copy(v[k]); }; }
    function dress(b, i) { if (!done[i] || b.querySelector('canvas')) return; const s = b.querySelector('svg'); if (s) s.replaceWith(canvas(i)); b.classList.add('has3d'); }
    function hover(i) { if (i === hot) return; const o = hot; hot = i; ang = 0; if (o >= 0 && done[o]) { done[o] = false; wait = 0; } }
    /* Uçuş şeridi için küçük kopya */
    function photo(i) { if (!done[i]) return null; const c = makeCanvas(118, 52); c.getContext('2d').drawImage(canvas(i), 0, 0, 118, 52); return c; }
    /* Düz simgelerin yerine çekilen resimleri koyar */
    function fill(root) { for (const s of root.querySelectorAll('svg[data-pic]')) { const c = photo(+s.dataset.pic); if (!c) continue; s.replaceWith(c); const b = c.closest('.ev, .tab'); if (b) b.classList.add('pic'); } }
    /* Görünümü değişen makinenin resmi yeniden çekilir */
    const redo = (i) => { done[i] = false; wait = 0.3; };
    return { tick, dress, hover, photo, fill, all, redo };
  })();

  /* ---------------- levhalar ve fare ---------------- */
  function tilt(dt) { const e = 1 - Math.exp(-dt * 7); mx += (tx - mx) * e; my += (ty - my) * e; const s = mx.toFixed(3) + ',' + my.toFixed(3); if (s !== lastS) { lastS = s; const st = $('stage').style; st.setProperty('--mx', mx.toFixed(3)); st.setProperty('--my', my.toFixed(3)); } }
  /* İki parmak arası uzaklık ve yakınlaşma */
  const gap = () => { const f = [...fingers.values()]; return f.length < 2 ? 1 : Math.hypot(f[0][0] - f[1][0], f[0][1] - f[1][1]); }, near = (q) => { const T = O.T, e = Math.exp(q); if (T) { T.go = false; T.k = clamp(T.k * e, 0.4, 1.7); } else O.zoom = clamp(O.zoom * e, 0.55, 1.7); O.idle = 0; };
  function size() { wide = window.innerWidth > 1180 && window.innerHeight > 560; document.body.classList.toggle('vitrin', wide); }
  function init() {
    size(); window.addEventListener('resize', size); if (!reduce && !Input.touch) window.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; tx = clamp(e.clientX / innerWidth * 2 - 1, -1, 1); ty = clamp(e.clientY / innerHeight * 2 - 1, -1, 1); });
    for (const id of ['hangar', 'service', 'tune']) { const h = $(id); h.addEventListener('pointerdown', e => { if (e.target !== h && !e.target.classList.contains('hg-mid')) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY, t: performance.now() }; O.v = 0; h.setPointerCapture(e.pointerId); h.classList.add('turning'); });
      h.addEventListener('pointermove', e => { if (!drag) return; const Q = O.T || O; if (fingers.size > 1) { const was = gap(); if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]); near(Math.log(Math.max(1, was) / Math.max(1, gap()))); drag.x = e.clientX; drag.y = e.clientY; O.v = 0; return; } const dx = e.clientX - drag.x, dy = e.clientY - drag.y, n = performance.now(), dt = Math.max(0.004, (n - drag.t) / 1000); drag.x = e.clientX; drag.y = e.clientY; drag.t = n; Q.off -= dx * 0.0062; Q.el = clamp(Q.el + dy * 0.0042, O.T ? -0.03 : -0.26, O.T ? 1.35 : 1.1); O.v = lerp(O.v, clamp(-dx * 0.0062 / dt, -6, 6), 0.4); O.idle = 0; });
      const up = (e) => { fingers.delete(e.pointerId); if (!drag) return; if (performance.now() - drag.t > 90) O.v = 0; drag = null; O.idle = 0; h.classList.remove('turning'); }; h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
      h.addEventListener('wheel', e => { if (e.target !== h && !e.target.classList.contains('hg-mid')) return; near(clamp(e.deltaY, -200, 200) * 0.0012); }, { passive: true }); }
    $('mkList').addEventListener('pointerover', e => { const b = e.target.closest('.mk'); Thumbs.hover(b ? Number(b.dataset.i) : -1); }); $('mkList').addEventListener('pointerleave', () => Thumbs.hover(-1));
  }
  return { init, cam, off, tilt, O, dress: Thumbs.dress, photo: Thumbs.photo, fill: Thumbs.fill, photos: Thumbs.all, redo: Thumbs.redo, stand, clear, get wide() { return wide; }, get sign() { return sign; } };
})();
