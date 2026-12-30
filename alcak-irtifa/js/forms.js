'use strict';
/* Biçim değiştirme: tek makine jet, araba, tank, uçaksavar, hücumbot, denizaltı, dev robot, ejder, UFO, helikopter ve okçu meka olur.
   Burada ortak altyapı var: geçiş efekti, nişan, çarpışma, takip kamerası, iç kamera, teker izi. Her makine kendi dosyasında Forms.add ile kaydolur */

const Forms = (() => {
  const LIST = [
    { id: 'jet', name: 'JET', dom: 'air', desc: 'Alçak uçuş, füze, bomba' },
    { id: 'car', name: 'ARABA', dom: 'land', desc: '370 km/sa, nitro, kayma' },
    { id: 'tank', name: 'TANK', dom: 'land', desc: '120 mm top, ezer geçer' },
    { id: 'flak', name: 'UÇAKSAVAR', dom: 'land', desc: 'Radarlı ikiz top, füze' },
    { id: 'boat', name: 'HÜCUMBOT', dom: 'sea', desc: 'Dalgada 160 km/sa' },
    { id: 'sub', name: 'DENİZALTI', dom: 'sea', desc: 'Torpido, su altı' },
    { id: 'mech', name: 'DEV ROBOT', dom: 'land', desc: '16 metre, yumruk, lazer' },
    { id: 'dragon', name: 'MEKANİK EJDER', short: 'EJDER', dom: 'air', desc: 'Kanat çırpar, alev püskürtür' },
    { id: 'ufo', name: 'UFO', dom: 'air', desc: 'Çekim ışını, ışınlanma' },
    { id: 'heli', name: 'HELİKOPTER', short: 'HELİ', dom: 'air', desc: 'Döner top, roket, mıknatıslı vinç' },
    { id: 'archer', name: 'OKÇU MEKA', short: 'OKÇU', dom: 'land', desc: 'Enerji yayı, şimşekli oklar, ışık kanatları' },
    { id: 'agoren', name: 'AĞÖREN', dom: 'air', hero: true, desc: 'Işık ipiyle binadan binaya sallanan kahraman' },
    { id: 'safak', name: 'ŞAFAK / ZİFİR', short: 'ŞAFAK', dom: 'air', hero: true, desc: 'Tek beden, iki yüz: biri ışık, biri karanlık' }
  ];
  /* Makinenin klavyedeki tuşu */
  /* Tuş adları klavyeye uyar: Türkçe klavyede Ğ, İngilizcede [ */
  const CAP = [...'1234567890-ĞŞ'], keyOf = (i) => CAP[i] || '';
  try { if (navigator.keyboard && navigator.keyboard.getLayoutMap) navigator.keyboard.getLayoutMap().then(m => { for (const [c, i] of [['BracketLeft', 11], ['Semicolon', 12]]) { const k = m.get(c); if (k) CAP[i] = k.toLocaleUpperCase('tr'); } }).catch(() => {}); } catch (e) { /* tarayıcı söylemiyorsa Türkçe adı kalır */ }
  const impl = [null], _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _r = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Color();
  let ready = false, inScene = null, inCam = null, proxies = [], insideOf = null;
  const st = { cool: 0, blend: 0, hop: null, slow: 0, denyT: 0 };

  function add(id, o) { const i = LIST.findIndex(f => f.id === id); LIST[i].impl = impl[i] = o; o.idx = i; o.info = LIST[i]; }

  function init() {
    if (ready) return; ready = true;
    inScene = new THREE.Scene(); inCam = new THREE.PerspectiveCamera(62, 1, 0.04, 60);
    Gfx.inner = { scene: inScene, camera: inCam, on: false };
    for (const o of Gfx.scene.children) if (o.isDirectionalLight) inScene.children.push(o);         // güneş ve gölgesi kabinin içine de düşer
    makeCubes(); Skid.init();
  }
  function get(i) {
    const F = impl[i]; if (!F) return null;
    if (!F.group) { init(); F.group = new THREE.Group(); F.build(F.group); F.group.visible = false; if (i !== 1) Look.apply(i); Gfx.scene.add(F.group); F.proxy = proxyOf(F.group); Gfx.scene.add(F.proxy); }
    return F;
  }
  /* İç kamerada makine dış sahneden çıkar; yerine yalnızca gölge düşüren görünmez kopyası kalır */
  const ghostMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  function proxyOf(group) { const g = new THREE.Group(); group.updateMatrixWorld(true); const inv = _m.copy(group.matrixWorld).invert().clone(); group.traverse(o => { if (o.isMesh && o.castShadow && !o.isInstancedMesh && !o.userData.loose) { const m = o.isSkinnedMesh ? new THREE.SkinnedMesh(o.geometry, ghostMat) : new THREE.Mesh(o.geometry, ghostMat); if (o.isSkinnedMesh) { m.boundingSphere = o.boundingSphere; m.bind(o.skeleton, o.bindMatrix); } m.castShadow = true; m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); g.add(m); } }); g.visible = false; return g; }

  /* İç görünüş ayrı bir sahnede (sissiz) çizilir, bu yüzden gölgelendiricileri de ayrıdır. Makine seçilince bir anlığına oraya konup
     derlemeye verilir; beklenmez. Yoksa kamera ilk kez içeri girince kabin bir saniye eksik görünür */
  const inDone = new Set(); let inWant = -1;
  function warmInside(i, fresh) {
    if (fresh) inDone.clear(); if (inDone.has(i) || !Gfx.canDry) return; const F = i ? impl[i] : Cockpit.prep(groupOf(0)); if (!F || !F.group || (i && !F.eye)) return; inDone.add(i); const p = F.group.parent; if (p !== inScene) inScene.add(F.group);
    try { Gfx.kick(inScene, inCam); } finally { if (p !== inScene) { inScene.remove(F.group); if (p) p.add(F.group); } }
  }

  /* Menüde beklerken araba önceden kurulur ve gölgelendiricileri arka planda derlenir: ilk dönüşümde makine gecikmeden belirir */
  let warmed = false;
  function warm() { if (warmed) return; warmed = true; get(1); Gfx.kick(Gfx.scene); }

  /* ---------------- geçiş efekti: gövde küplere ayrılıp yeni biçimi kurar ---------------- */
  const NC = 760; let cubes = null, cubeMat = null; const seeds = new Float32Array(NC * 4), from = new Float32Array(NC * 6), morph = { t: 9, dur: 0.6, vx: 0, vy: 0, vz: 0, big: 1 };
  function makeCubes() {
    const g = new THREE.BoxGeometry(1, 1, 1); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(24).fill(1), 1));
    cubeMat = Gfx.glowMaterial({ roughness: 0.3, metalness: 0.6 }, 1, true); cubes = new THREE.InstancedMesh(g, cubeMat, NC); cubes.frustumCulled = false; cubes.castShadow = true; cubes.visible = false;
    cubes.instanceMatrix.setUsage(THREE.DynamicDrawUsage); cubes.setColorAt(0, _c.setRGB(1, 1, 1)); cubes.instanceColor.setUsage(THREE.DynamicDrawUsage); Gfx.scene.add(cubes);
    const r = new RNG(77); for (let i = 0; i < NC * 4; i++) seeds[i] = r.next();
  }
  /* Grubun yüzeyinden alanla orantılı nokta örnekleri: [x, y, z, r, g, b] */
  function samples(group) {
    if (group.userData.pts) return group.userData.pts;
    group.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), tri = []; let sum = 0;
    group.traverse(o => { if (!o.isMesh || !o.visible || !o.geometry?.attributes?.position?.count || o.isInstancedMesh || o.userData.loose || (o.material && o.material.transparent)) return; for(let par=o.parent;par&&par!==group;par=par.parent)if(!par.visible)return; const pt = o.material.userData.L ? o.material.userData.L.uPaint.value : null, g = o.geometry, p = g.attributes.position, c = g.attributes.color, ix = g.index, M = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), n = ix ? ix.count : p.count, step = 3 * Math.max(1, Math.floor(n / 3 / (Gfx.small ? 850 : 1800))); for (let i = 0; i < n - 2; i += step) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, d = ix ? ix.getX(i + 2) : i + 2; const A = new THREE.Vector3().fromBufferAttribute(p, a).applyMatrix4(M), B = new THREE.Vector3().fromBufferAttribute(p, b).applyMatrix4(M), D = new THREE.Vector3().fromBufferAttribute(p, d).applyMatrix4(M); const ar = _v.subVectors(B, A).cross(_v2.subVectors(D, A)).length() * step / 3; if (!(ar > 0)) continue; sum += ar; tri.push([sum, A, B, D, c ? (pt && c.getX(a) > 0.995 && c.getY(a) > 0.995 && c.getZ(a) > 0.995 ? [pt.r, pt.g, pt.b] : [c.getX(a), c.getY(a), c.getZ(a)]) : [o.material.color.r, o.material.color.g, o.material.color.b]]); } });
    const out = new Float32Array(NC * 6), r = new RNG(5);
    if (!tri.length) return out;
    for (let i = 0; i < NC; i++) { const s = (i + r.next()) / NC * sum; let lo = 0, hi = tri.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (tri[m][0] < s) lo = m + 1; else hi = m; } const t = tri[lo]; if (!t) break; let u = r.next(), v = r.next(); if (u + v > 1) { u = 1 - u; v = 1 - v; } for (let k = 0; k < 3; k++) { const q = 'xyz'[k]; out[i * 6 + k] = t[1][q] + (t[2][q] - t[1][q]) * u + (t[3][q] - t[1][q]) * v; out[i * 6 + 3 + k] = t[4][k]; } }
    return (group.userData.pts = out);
  }
  function groupOf(i) { return i ? get(i).group : Player.jetMesh; }
  function startMorph(oldG, dur) {
    init(); if(cubes)cubes.visible=false; const s = samples(oldG); oldG.updateMatrixWorld(true);
    for (let i = 0; i < NC; i++) { _v.set(s[i * 6], s[i * 6 + 1], s[i * 6 + 2]).applyMatrix4(oldG.matrixWorld); from[i * 6] = _v.x; from[i * 6 + 1] = _v.y; from[i * 6 + 2] = _v.z; for (let k = 3; k < 6; k++) from[i * 6 + k] = s[i * 6 + k]; }
    morph.t = 0; morph.dur = Math.max(0.01,dur||0.62); morph.vx = Player.vx; morph.vy = Player.vy; morph.vz = Player.vz;
  }
  function drawMorph(dt) {
    if (morph.t >= morph.dur) { if (cubes && cubes.visible) { cubes.visible = false; groupOf(Player.form).visible = true; } return false; }
    morph.t = Math.min(morph.dur,morph.t + dt); const T = morph.t / morph.dur, G = groupOf(Player.form), to = samples(G), ma = cubes.instanceMatrix.array, ca = cubes.instanceColor.array; G.updateMatrixWorld(true);
    const e = G.matrixWorld.elements, mt = morph.t, mass = Player.form ? impl[Player.form].cube || 0.3 : 0.34;
    cubeMat.userData.glowK.value = 0.35 + 3.2 * Math.sin(Math.min(1, T) * Math.PI);
    for (let i = 0; i < NC; i++) {
      const a = i * 6, s0 = seeds[i * 4], s1 = seeds[i * 4 + 1], s2 = seeds[i * 4 + 2], k0 = clamp((T * 1.5 - s0 * 0.5), 0, 1), k = k0 * k0 * (3 - 2 * k0), b = Math.sin(k * Math.PI);
      const tx = to[a], ty = to[a + 1], tz = to[a + 2], wx = e[0] * tx + e[4] * ty + e[8] * tz + e[12], wy = e[1] * tx + e[5] * ty + e[9] * tz + e[13], wz = e[2] * tx + e[6] * ty + e[10] * tz + e[14];
      const fx = from[a] + morph.vx * mt, fy = from[a + 1] + morph.vy * mt, fz = from[a + 2] + morph.vz * mt, an = s1 * TAU + k * 4.2, sw = b * (1.2 + s2 * 2.6);
      const x = lerp(fx, wx, k) + Math.cos(an) * sw, y = lerp(fy, wy, k) + b * (s2 - 0.35) * 2.2, z = lerp(fz, wz, k) + Math.sin(an) * sw, sc = mass * (0.5 + s2 * 0.9) * (0.25 + 0.75 * Math.min(1, Math.min(T * 7, (1 - T) * 5 + 0.25)));
      const ra = b * 5 * (s1 - 0.5) + s0 * 3, rb = b * 6 * (s2 - 0.5), c1 = Math.cos(ra), n1 = Math.sin(ra), c2 = Math.cos(rb), n2 = Math.sin(rb), o = i * 16;
      ma[o] = c1 * sc; ma[o + 1] = n1 * n2 * sc; ma[o + 2] = -n1 * c2 * sc; ma[o + 3] = 0; ma[o + 4] = 0; ma[o + 5] = c2 * sc; ma[o + 6] = n2 * sc; ma[o + 7] = 0; ma[o + 8] = n1 * sc; ma[o + 9] = -c1 * n2 * sc; ma[o + 10] = c1 * c2 * sc; ma[o + 11] = 0; ma[o + 12] = x; ma[o + 13] = y; ma[o + 14] = z; ma[o + 15] = 1;
      const h = b * 0.9; ca[i * 3] = lerp(from[a + 3], to[a + 3], k) + h * 0.9; ca[i * 3 + 1] = lerp(from[a + 4], to[a + 4], k) + h * 0.55; ca[i * 3 + 2] = lerp(from[a + 5], to[a + 5], k) + h * 0.12;
    }
    cubes.instanceMatrix.needsUpdate = true; cubes.instanceColor.needsUpdate = true; cubes.visible = true; G.visible = T > 0.86; return true;
  }

  /* ---------------- biçim seçimi ---------------- */
  /* En yakın kara noktası (yol ekseni) ve en yakın açık su */
  function nearLand(x, z) {
    let best = null, bd = 1e9; const put = (px, pz, yaw) => { if (!City.isLand(px, pz)) return; const d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = { x: px, z: pz, yaw }; } };
    const E = CITY_HALF; for (const a of [0, 1]) { const u = clamp(Math.round(((a ? z : x) + E) / CITY_PITCH), 0, CITY_N) * CITY_PITCH - E, w = clamp(a ? x : z, -E, E); if (a) put(w, u + 1.8, -Math.PI / 2); else put(u + 1.8, w, 0); }
    for (const p of City.piers) put(clamp(x, p.x0 + 5, p.x1 - 5), clamp(z, p.z0 + 5, p.z1 - 5), 0);
    if (typeof Terrain !== 'undefined' && Terrain.nearRoad) { const t = Terrain.nearRoad(x, z); if (t) put(t.x, t.z, t.yaw); }
    return best;
  }
  function openWater(x, z, m) { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (City.isLand(x + Math.cos(a) * m, z + Math.sin(a) * m)) return false; } return !City.isLand(x, z); }
  function nearWater(x, z) { for (let r = 0; r < 1700; r += 14) { const n = Math.max(1, Math.round(r / 9)); for (let i = 0; i < n; i++) { const a = i / n * TAU, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (openWater(px, pz, 13)) return { x: px, z: pz, yaw: Math.atan2(-(px - x), -(pz - z)) }; } } return null; }

  function go(i, o) {
    const P = Player; o = o || {}; if (!P.alive || (st.cool > 0 && !o.force)) return false; if (i === P.form && !o.force) return false;
    const info = LIST[i], F = i ? get(i) : null; if (i && !F) return false;
    const yaw = Math.atan2(-P.fx, -P.fz), s = { x: P.x, y: P.y, z: P.z, vx: P.vx, vy: P.vy, vz: P.vz, yaw, speed: P.speed, from: P.form }, land = City.isLand(P.x, P.z, P.y); let hop = o.to || null;
    if (hop) { /* yarış kapısı: ineceği yer belli */ } else if (info.dom === 'land' && !land) hop = nearLand(P.x, P.z); else if (info.dom === 'sea' && !openWater(P.x, P.z, 9)) hop = nearWater(P.x, P.z);
    if ((info.dom === 'land' && !land && !hop) || (info.dom === 'sea' && !hop && land)) return false;
    /* bina içinde ya da çok darda büyük makineye dönülmesin: yola al */
    if (!o.to && info.dom === 'land' && land && P.agl < 30 && F.size > 2.4 && pushOut(P.x, P.y + F.size, P.z, F.size)) hop = nearLand(P.x, P.z);
    const dur = o.to ? o.to.dur : hop ? clamp(Math.hypot(hop.x - P.x, hop.z - P.z) / 260 + 0.45, 0.6, 1.9) : 0.62;
    const old = groupOf(P.form); outside(); startMorph(old, dur); old.visible = false; if (P.form && impl[P.form].leave) impl[P.form].leave();
    inWant = i; P.form = i; P.F = info; P.auto = false; P.approach = false; P.warn = ''; st.cool = 0.55; st.blend = 1; st.slow = hop ? 0 : 0.28; camSave();
    P.lockTarget = null; P.lockProg = 0; P.locked = false; P.aimTarget = null; P.ccip.valid = false; P.inv = Math.max(P.inv, dur + 0.9);
    if (hop) { s.x = hop.x; s.z = hop.z; s.yaw = hop.yaw !== undefined && (Math.cos(hop.yaw - yaw) >= 0) ? hop.yaw : hop.yaw + Math.PI; s.y = info.dom === 'sea' ? WATER_Y + 1 : City.floorAt(hop.x, hop.z) + 1; const sp = Math.min(20, s.speed); s.vx = -Math.sin(s.yaw) * sp; s.vz = -Math.cos(s.yaw) * sp; s.vy = 0; st.hop = { t: 0, dur, x0: P.x, y0: P.y, z0: P.z, h: o.to ? o.to.h : 18 + dur * 26, s }; if (o.to) { s.yaw = hop.yaw; s.y = hop.y; s.speed = hop.v; s.vx = -Math.sin(s.yaw) * hop.v; s.vz = -Math.cos(s.yaw) * hop.v; } }
    if (F) { rig.reset(s.yaw); F.enter(s); } else Player.toJet(s);
    Input.spaceFire = !F || !!F.spaceFire; Input.flush();
    Sfx.morph(i); Gfx.flash(P.x, P.y + 2, P.z, 60, 0.5, 0xffc060); if (!o.quiet) Hud.banner(info.name, info.desc, 'info'); Hud.formChange && Hud.formChange();
    if (Input.dev === 'touch') Titre.form(); else Pads.rumble(0.5, 0.8, 260); return true;
  }
  /* Haritada seçilen yere: kara aracı en yakın yola, deniz aracı suya, uçanlar güvenli yüksekliğe */
  /* low: kahraman çatıların üstünden değil yerden başlar */
  function warp(x, z, low) {
    const P = Player, i = P.form, F = impl[i], dom = low && LIST[i].hero ? 'land' : LIST[i].dom; if (!P.alive || Events.on) return false; const yaw = Math.atan2(-P.fx, -P.fz); let y, h = null; if (dom === 'land') h = nearLand(x, z); else if (dom === 'sea') h = openWater(x, z, 9) ? null : nearWater(x, z); if (h) { x = h.x; z = h.z; }
    if (dom === 'land') y = City.floorAt(x, z) + 1; else if (dom === 'sea') y = WATER_Y + 1; else y = Math.max(City.maxRoofAround(x, z, 90), City.groundY(x, z), 0) + 70; Gfx.flash(P.x, P.y + 2, P.z, 60, 0.4, 0x80e0ff); P.auto = false; P.approach = false; P.pos.set(x, y, z); P.x = x; P.y = y; P.z = z; st.hop = null; morph.t = 9;
    if (F) { st.cool = 0; const s = { x, y, z, vx: 0, vy: 0, vz: 0, yaw: h && h.yaw !== undefined ? h.yaw : yaw, speed: 0, from: i }; if (dom === 'air') { s.vx = P.fx * 12; s.vz = P.fz * 12; s.speed = 12; } if (F.leave) F.leave(); outside(); rig.reset(s.yaw); F.enter(s); } else P.toJet({ x, y, z, vx: 0, vy: 0, vz: 0, yaw, speed: P.speed, from: 0 });
    st.blend = 0; P.inv = Math.max(P.inv, 2); P.invHit = false; Sfx.warp(); Gfx.flash(x, y + 2, z, 60, 0.5, 0x80e0ff); Input.flush(); if (Online.on) Online.jumped(); if (!Online.duel) World.wake(); return true;
  }
  function next(d) { let i = Player.form; for (let k = 0; k < LIST.length; k++) { i = (i + d + LIST.length) % LIST.length; if (i === 0 || impl[i]) break; } go(i); }
  function keys() { if (Events.on) { let n = 0; for (let i = 1; i <= LIST.length; i++) if (Input.take('f' + i)) n++; if (Input.take('fnext')) n++; if (Input.take('fprev')) n++; if (n && Events.E.phase === 'run') { Sfx.deny(); Hud.banner('MAKİNE KİLİTLİ', 'Etkinlikte biçim değişmez', 'warn'); } return; } for (let i = 0; i < LIST.length; i++) if (Input.take('f' + (i + 1))) { if (i === Player.form) { if (impl[i] && impl[i].again) impl[i].again(); continue; } if (i && !impl[i]) continue; go(i); } if (Input.take('fnext')) next(1); if (Input.take('fprev')) next(-1); }

  /* ---------------- her kare ---------------- */
  function update(dt) {
    const P = Player, F = impl[P.form]; if (!F) return;
    if (st.hop) {                                                            // uzak noktaya sıçrayış: küpler yay çizerek uçar
      const h = st.hop; h.t += dt; const k = clamp(h.t / h.dur, 0, 1), e = k * k * (3 - 2 * k); P.pos.set(lerp(h.x0, h.s.x, e), lerp(h.y0, h.s.y, e) + Math.sin(e * Math.PI) * h.h, lerp(h.z0, h.s.z, e)); P.x = P.pos.x; P.y = P.pos.y; P.z = P.pos.z;
      if (k >= 1) { st.hop = null; F.enter(h.s); if (F.info.dom === 'sea') Fx.splash(P.x, P.z, 2.2); else Fx.explosion(P.x, P.y, P.z, 0.7, { noSmoke: true }); }
      return;
    }
    P.zone = P.z > CITY_HALF + 200 && Math.abs(P.x - BASE.x) < 700 && P.y < 340; P.safe = P.inv > 0 || P.zone; P.warn = '';
    F.step(dt); if (!P.alive || impl[P.form] !== F) return;
    P.agl = P.y - City.groundY(P.x, P.z); P.lowAlt = false; P.heading = (Math.atan2(P.fx, -P.fz) / DEG + 360) % 360;
    /* üs alanında onarım ve ikmal */
    P.atBase = Base.inRect(P.x, P.z, 0) && P.speed < 12 && P.agl < 25;
    if (P.atBase) { P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.12 * dt); }
    if (Input.take('base')) { if (Events.on) Events.reset(); else if (P.atBase) Game.landed(); else { go(0, { force: true }); P.setAuto(true); } }
    for (const a of ['bomb']) if (!F.bomb) Input.take(a);
  }
  function tick(dt) { if (inWant >= 0 && morph.t > 0.3) { const i = inWant; inWant = -1; warmInside(i); } st.cool = Math.max(0, st.cool - dt); st.slow = Math.max(0, st.slow - dt); if (Player.form === 0) Skid.fade(dt); }
  function camera(dt) {
    const P = Player, F = impl[P.form]; if (!F) return;
    if (st.hop) { rig.free(dt, P.x, P.y + 3, P.z, (F.camD || 9) + 16); return; }
    const inside = P.cam === 1 && F.eye && !(morph.t < morph.dur * 0.6); if (F.pos && F.pos.isVector3 && !F.tall) { F.group.position.copy(F.pos); F.group.quaternion.copy(P.quat); } if (inside) { enterInside(F); F.eye(dt); inCam.fov = Gfx.camera.fov; } else { outside(); F.cam(dt); }
  }
  /* Kamera geçişi: biçim değişince eski bakıştan yenisine yumuşakça kayar */
  const cp = new THREE.Vector3(), cq = new THREE.Quaternion(); let cf = 62;
  function camSave() { const c = Gfx.camera; cp.copy(c.position); cq.copy(c.quaternion); cf = c.fov; }
  function camBlend(dt) {
    const c = Gfx.camera; if (st.blend > 0) { st.blend = Math.max(0, st.blend - dt / 0.55); const k = 1 - st.blend, e = k * k * (3 - 2 * k); cp.x += Player.vx * dt; cp.y += Player.vy * dt; cp.z += Player.vz * dt; c.position.lerpVectors(cp, c.position, e); c.quaternion.slerpQuaternions(cq, c.quaternion, e); }
    if (Gfx.inner && Gfx.inner.on) { c.updateMatrixWorld(); inCam.position.copy(c.position); inCam.quaternion.copy(c.quaternion); inCam.aspect = c.aspect; inCam.fov = c.fov; inCam.updateProjectionMatrix(); inCam.updateMatrixWorld(); }
  }
  function enterInside(F) { if (insideOf === F) return; outside(); insideOf = F; if (F.group.parent !== inScene) inScene.add(F.group); if (F.proxy) F.proxy.visible = true; if (F.inside) F.inside(true); Gfx.inner.on = true; }
  function outside() { if (!insideOf) return; const F = insideOf; insideOf = null; Gfx.scene.add(F.group); if (F.proxy) F.proxy.visible = false; if (F.inside) F.inside(false); Gfx.inner.on = false; }
  /* Gece kabin ışığı: arabada mavi, tankta ve denizde kırmızı, robotta kehribar, kokpitte yeşil */
  const CAB = { car: [0.35, 0.75, 1, 0.05, -0.14, -0.4, 0.05], tank: [1, 0.13, 0.06, 0, -0.2, -0.4, 0.12], flak: [1, 0.13, 0.06, 0, -0.2, -0.4, 0.12], boat: [1, 0.16, 0.07, 0, -0.25, -0.45, 0.12], sub: [1, 0.12, 0.06, 0, -0.2, -0.55, 0.16], mech: [1, 0.55, 0.16, 0, -0.3, -0.55, 0.1], archer: [0.5, 0.35, 1, 0, -0.3, -0.55, 0.1], agoren: [1, 0.7, 0.4, 0, -0.3, -0.5, 0], safak: [0.9, 0.7, 0.8, 0, -0.3, -0.5, 0], jet: [0.3, 1, 0.55, 0, -0.32, -0.4, 0.05], heli: [0.3, 1, 0.55, 0, -0.25, -0.45, 0.06] };
  function cabLight() {
    const u = Gfx.shared.uCabP.value, n = Sky.st.night, c = insideOf && CAB[insideOf.info ? insideOf.info.id : 'jet']; if (!c || n < 0.04) { u.w = 0; return; }
    const cam = Gfx.camera; cam.updateMatrixWorld(); _cv.set(c[3], c[4], c[5]).applyQuaternion(insideOf.turMesh ? cam.quaternion : insideOf.group.quaternion).add(cam.position).applyMatrix4(cam.matrixWorldInverse);
    u.set(_cv.x, _cv.y, _cv.z, c[6] * Math.min(1, n * 1.3)); Gfx.shared.uCabC.value.setRGB(c[0], c[1], c[2]);
  }
  const _cv = new THREE.Vector3();
  function visuals(time, dt) {
    const F = impl[Player.form]; for (let i = 1; i < impl.length; i++) if (impl[i] && impl[i].group && impl[i] !== F) impl[i].group.visible = false;
    if (F) { F.group.visible = Player.alive; F.pose(time, dt); if (F.proxy && F.proxy.visible) { F.proxy.position.copy(F.group.position); F.proxy.quaternion.copy(F.group.quaternion); F.proxy.scale.copy(F.group.scale); } }
    if (ready) { if (drawMorph(dt)) { /* küpler çiziliyor */ } Skid.flush(); cabLight(); }
  }
  /* Hangar: makineyi verilen noktada ve yükseklikte durdurur */
  function settle(F, y, h) { const p = F.pos && F.pos.isVector3 ? F.pos : F.p, P = Player; p.set(h.x, y, h.z); P.pos.copy(p); P.x = p.x; P.y = p.y; P.z = p.z; }
  function hide() { outside(); for (let i = 1; i < impl.length; i++) if (impl[i] && impl[i].group) impl[i].group.visible = false; if (cubes) cubes.visible = false; morph.t = 9; st.hop = null; }

  /* ---------------- ortak araçlar ---------------- */
  /* Küre çarpışması: en derin temas. Döner: {nx, ny, nz, d, b} ya da null */
  const hitR = { nx: 0, ny: 0, nz: 0, d: 0, b: null, c: -1 };
  function pushOut(x, y, z, r) {
    const c = City.cols, i0 = c.cellI(x - r), i1 = c.cellI(x + r), j0 = c.cellJ(z - r), j1 = c.cellJ(z + r); let best = 0;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const l = c.cells[j * c.GW + i]; for (let n = 0; n < l.length; n++) {
      const k = l[n]; if (c.dead[k]) continue; const px = clamp(x, c.x0[k], c.x1[k]), py = clamp(y, c.y0[k], c.y1[k]), pz = clamp(z, c.z0[k], c.z1[k]), dx = x - px, dy = y - py, dz = z - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r) continue;
      let nx, ny = 0, nz, d; if (d2 > 1e-8) { const l2 = Math.sqrt(d2); d = r - l2; nx = dx / l2; ny = dy / l2; nz = dz / l2; } else { const a = x - c.x0[k], b = c.x1[k] - x, e = z - c.z0[k], f = c.z1[k] - z, t = c.y1[k] - y, m = Math.min(a, b, e, f, t); nx = nz = 0; if (m === t) ny = 1; else if (m === a) nx = -1; else if (m === b) nx = 1; else if (m === e) nz = -1; else nz = 1; d = m + r; }
      if (d > best) { best = d; hitR.nx = nx; hitR.ny = ny; hitR.nz = nz; hitR.d = d; hitR.b = c.b[k] >= 0 ? City.buildings[c.b[k]] : null; hitR.c = k; }
    } }
    if (x > 1450 && typeof Terrain !== 'undefined') { const t = Terrain.push(x, y, z, r); if (t && t.d > best) { best = t.d; hitR.nx = t.nx; hitR.ny = t.ny; hitR.nz = t.nz; hitR.d = t.d; hitR.b = null; hitR.c = -1; } }
    return best > 0 ? hitR : null;
  }
  /* Ekrandaki nişan noktasının dünyadaki karşılığı; P.a*, P.aimP*, P.aimD güncellenir. (ox,oy,oz): namlunun olduğu yer */
  function aim(ox, oy, oz, maxD, minT) {
    const P = Player, cam = Gfx.camera; cam.updateMatrixWorld(); _r.set(Input.aimX(), Input.aimY(), 0.5).unproject(cam).sub(cam.position).normalize();
    const c = cam.position, s0 = (minT === undefined ? Math.hypot(ox - c.x, oy - c.y, oz - c.z) + 2 : minT), as = Input.pad || Input.dev === 'key' ? 0.055 : 0.02; let t = maxD, best = null, ba = as;
    for (const e of World.ents) { if (!e.alive || e.pal) continue; const ex = e.x - c.x, ey = World.aimY(e) - c.y, ez = e.z - c.z, d = Math.hypot(ex, ey, ez), al = ex * _r.x + ey * _r.y + ez * _r.z; if (d > maxD || al < s0) continue; const a = Math.acos(clamp(al / d, -1, 1)) - Math.min(0.08, Math.max(e.r, e.K.h * 0.5) / d); if (a < ba) { ba = a; best = e; t = al; } }
    if (!best) {
      if (City.segmentHit(c.x + _r.x * s0, c.y + _r.y * s0, c.z + _r.z * s0, c.x + _r.x * maxD, c.y + _r.y * maxD, c.z + _r.z * maxD)) t = s0 + City.hit.t * (maxD - s0);
      if (_r.y < -0.005) { let a = s0; for (let k = 0; k < 24 && a < t; k++) { const g = City.groundY(c.x + _r.x * a, c.z + _r.z * a), h = c.y + _r.y * a - g; if (h < 0.1) { t = a; break; } a += Math.max(1, h / Math.max(0.05, -_r.y) * 0.9); } }
    }
    P.aimPx = c.x + _r.x * t; P.aimPy = c.y + _r.y * t; P.aimPz = c.z + _r.z * t; if (best) { P.aimPx = best.x; P.aimPy = World.aimY(best); P.aimPz = best.z; }
    const dx = P.aimPx - ox, dy = P.aimPy - oy, dz = P.aimPz - oz, D = Math.hypot(dx, dy, dz) || 1; P.ax = dx / D; P.ay = dy / D; P.az = dz / D; P.aimD = D; P.aimFree = false; P.rayX = _r.x; P.rayY = _r.y; P.rayZ = _r.z; return best;
  }
  const wrap = (a) => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; };
  function turnTo(a, b, step) { const d = wrap(b - a); return a + clamp(d, -step, step); }

  /* Takip kamerası */
  const rig = {
    yaw: 0, pitch: 0.18, ox: 0, oy: 0, d: 8, px: 0, py: 0, pz: 0, sh: 1, side: null, back: 0,
    reset(yaw) { rig.yaw = yaw; rig.pitch = 0.2; rig.ox = rig.oy = 0; rig.sh = 1; rig.side = null; },
    /* Omuz payı (robotlar): baktığı nokta duvarın içine girmesin. Sağ kapalıysa sol omza geçer, sağ açılınca geri döner; iki yan da darsa ortaya yaklaşır */
    shoulder(dt, x, y, z, rx, rz, s) {
      const room = (q) => { const l = Math.abs(q), g = l + 1.6, k = Math.sign(q) * g; return City.segmentHit(x, y, z, x + rx * k, y, z + rz * k) ? Math.max(0, City.hit.t * g - 1.6) : l; };
      let a = room(s * rig.sh); if (a < s * 0.55) { const b = room(-s * rig.sh); if (b > a + s * 0.35) { rig.sh = -rig.sh; rig.back = 0; a = b; } }
      if (rig.sh < 0) { rig.back = room(s) > s * 0.95 ? rig.back + dt : 0; if (rig.back > 1.2) { rig.sh = 1; a = s; } }
      const g = a * rig.sh; rig.side = rig.side === null ? g : damp(rig.side, g, Math.abs(g) < Math.abs(rig.side) && g * rig.side >= 0 ? 14 : 5, dt); return rig.side;
    },
    /* Serbest bakış: kamera yönünü oyuncu çevirir (taretli araçlar, robot, UFO) */
    steer(dt, sx, sy, lo, hi) { const l = Input.look(); rig.yaw = wrap(rig.yaw - l.x * (sx || 2.4) * dt); rig.pitch = clamp(rig.pitch - l.y * (sy || 1.3) * dt * (Save.opt.invertY && Input.pad ? -1 : 1), lo === undefined ? -0.35 : lo, hi === undefined ? 1.1 : hi); },
    place(dt, x, y, z, dist, side, look) {
      const cam = Gfx.camera; if (side) y += 4.6 * smoothstep(1.1, 0.62, cam.aspect);      // dik tutulan telefonda robot nişanı örtmesin
      const d = dist * (1 + Input.zoom * 0.8), cp2 = Math.cos(rig.pitch), fx = -Math.sin(rig.yaw) * cp2, fy = -Math.sin(rig.pitch), fz = -Math.cos(rig.yaw) * cp2, rx = Math.cos(rig.yaw), rz = -Math.sin(rig.yaw), s = side ? rig.shoulder(dt, x, y, z, rx, rz, side * clamp(cam.aspect / 1.15, 0.28, 1)) : 0; let k = 1;
      const tx = x + rx * s, tz = z + rz * s; if (City.segmentHit(tx, y, tz, tx - fx * (d + 0.8), y - fy * (d + 0.8), tz - fz * (d + 0.8))) k = Math.max(0.22, City.hit.t - 0.8 / d);
      rig.d = k * d < rig.d ? k * d : damp(rig.d, k * d, 5, dt); let cy = y - fy * rig.d; const g = City.floorAt(tx - fx * rig.d, tz - fz * rig.d, y + 2); const fl = Math.max(g, City.isLand(tx - fx * rig.d, tz - fz * rig.d) ? g : Sea.height(tx - fx * rig.d, tz - fz * rig.d)) + 0.55; if (cy < fl && !rig.under) cy = fl;
      cam.position.set(tx - fx * rig.d, cy, tz - fz * rig.d); cam.up.set(0, 1, 0); const L = look || 60; cam.lookAt(tx + fx * L, y + fy * L, tz + fz * L);
    },
    free(dt, x, y, z, dist) { const cam = Gfx.camera; rig.px = damp(cam.position.x, x + Math.sin(rig.yaw) * dist, 4, dt); rig.pz = damp(cam.position.z, z + Math.cos(rig.yaw) * dist, 4, dt); rig.py = damp(cam.position.y, y + dist * 0.35, 4, dt); cam.position.set(rig.px, Math.max(rig.py, City.floorAt(rig.px, rig.pz, rig.py) + 1), rig.pz); cam.up.set(0, 1, 0); cam.lookAt(x, y, z); },
    fov(dt, f) { const cam = Gfx.camera; if (Math.abs(cam.fov - f) > 0.03) { cam.fov = damp(cam.fov, f, 4, dt); cam.updateProjectionMatrix(); } }
  };

  /* ---------------- teker ve palet izi ---------------- */
  const Skid = (() => {
    const N = 2600, pos = new Float32Array(N * 12), col = new Float32Array(N * 16); let geo = null, mesh = null, head = 0, dirty = false, lo = N, hi = 0;
    return {
      init() {
        geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('color', new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage));
        const nor = new Float32Array(N * 12), ix = new Uint32Array(N * 6); for (let i = 0; i < N * 4; i++) nor[i * 3 + 1] = 1; for (let i = 0; i < N; i++) ix.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(new THREE.BufferAttribute(ix, 1));
        mesh = new THREE.Mesh(geo, Gfx.std({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }, { lambert: true })); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.receiveShadow = true; Gfx.scene.add(mesh);
      },
      /* w: {lx, lz, on} izi süren tekerin son konumu */
      add(w, x, y, z, half, a, tone) {
        if (a < 0.04) { w.on = false; return; } if (!w.on) { w.on = true; w.lx = x; w.ly = y; w.lz = z; w.la = 0; return; }
        const dx = x - w.lx, dz = z - w.lz, l = Math.hypot(dx, dz); if (l < 0.28) return; if (l > 6) { w.lx = x; w.ly = y; w.lz = z; return; }
        const nx = -dz / l * half, nz = dx / l * half, i = head, o = i * 12, c = i * 16, h = 0.022, t = tone || 0; head = (head + 1) % N;
        pos.set([w.lx - nx, w.ly + h, w.lz - nz, w.lx + nx, w.ly + h, w.lz + nz, x + nx, y + h, z + nz, x - nx, y + h, z - nz], o);
        for (let k = 0; k < 4; k++) { col[c + k * 4] = 0.012 + t; col[c + k * 4 + 1] = 0.012 + t * 0.85; col[c + k * 4 + 2] = 0.014 + t * 0.7; col[c + k * 4 + 3] = k < 2 ? w.la : a; }
        w.lx = x; w.ly = y; w.lz = z; w.la = a; lo = Math.min(lo, i); hi = Math.max(hi, i); dirty = true;
      },
      flush() { if (!dirty) return; dirty = false; geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; lo = N; hi = 0; }, fade() {}
    };
  })();

  return { prep: init, warm, warmInside, settle, startMorph, groupOf, LIST, keyOf, impl, st, add, init, get, go, warp, next, keys, update, tick, camera, camBlend, camSave, visuals, hide, outside, enterInside, pushOut, aim, wrap, turnTo, rig, Skid, nearLand, nearWater, openWater, morph, get inCam() { return inCam; }, get inScene() { return inScene; }, get insideOn() { return !!insideOf; }, get jetShown() { return morph.t >= morph.dur || morph.t / morph.dur > 0.86; } };
})();
