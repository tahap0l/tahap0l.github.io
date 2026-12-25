'use strict';
/* Fotoğraf modu (O): oyun olduğu anda donar, kamera serbestçe gezer. Odak, bulanıklık, renk ve kadraj ayarlanıp resim PNG olarak kaydedilir */

const Photo = (() => {
  const FIL = [['Doğal', ''], ['Sıcak', 'sepia(0.22) saturate(1.25) contrast(1.04)'], ['Soğuk', 'saturate(0.85) hue-rotate(-9deg) brightness(1.03) contrast(1.05)'], ['Siyah beyaz', 'grayscale(1) contrast(1.18)'], ['Film', 'contrast(0.9) saturate(0.78) brightness(1.07) sepia(0.14)'], ['Canlı', 'saturate(1.5) contrast(1.08)']];
  const CROP = [['Tam', 0], ['Kare', 1], ['Dikey 9:16', 9 / 16], ['Sinema 21:9', 21 / 9]];
  const HALF = [8, 2.3, 3.9, 3.7, 11, 12, 2, 8, 3, 6];                     // makinelerin yarı boyu: net uzaklık gövdenin ortasına değil, kameraya bakan yüzüne ayarlanır
  const S = { on: false, yaw: 0, pitch: 0, roll: 0, fov: 60, blur: 0.35, focus: 20, auto: true, fil: 0, crop: 0, vx: 0, vy: 0, vz: 0, n: 0 };
  const keys = Object.create(null), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(); let drag = null, noteT = 0, bound = false;

  const say = (t) => { $('phNote').textContent = t; clearTimeout(noteT); noteT = setTimeout(() => { $('phNote').textContent = ''; }, 3600); };
  function label() {
    $('phFil').textContent = 'Renk: ' + FIL[S.fil][0]; $('phCrop').textContent = 'Kadraj: ' + CROP[S.crop][0]; const w = Weather.sel(); $('phTime').textContent = 'Saat: ' + (w[0] ? Weather.label('time') : 'Doğal'); $('phWea').textContent = 'Hava: ' + (w[1] ? Weather.label('weather') : 'Doğal');
    $('phBlur').value = String(Math.round(S.blur * 100)); $('phFov').value = String(Math.round(112 - S.fov)); $('phBlurL').hidden = !Gfx.depth; $('gl').style.filter = FIL[S.fil][1]; frame();
  }
  /* Kadraj çerçevesi: seçilen oranın dışında kalan yer karartılır */
  function rect() { const W = innerWidth, H = innerHeight, r = CROP[S.crop][1]; if (!r) return [0, 0, W, H]; const w = Math.min(W, H * r), h = w / r; return [(W - w) / 2, (H - h) / 2, w, h]; }
  function frame() { const f = $('phFrame'), r = rect(); f.hidden = !CROP[S.crop][1]; f.style.left = r[0] + 'px'; f.style.top = r[1] + 'px'; f.style.width = r[2] + 'px'; f.style.height = r[3] + 'px'; }

  function enter() {
    const c = Gfx.camera, P = Player; if (P.cam !== 0) { S.cam = P.cam; P.cam = 0; Player.visuals(Gfx.time, 0.016); for (let i = 0; i < 90; i++) Player.camera(1 / 60); } else S.cam = 0;
    Player.visuals(Gfx.time, 0.0001); e.setFromQuaternion(c.quaternion); S.yaw = e.y; S.pitch = e.x; S.roll = e.z; S.fov = c.fov; S.vx = S.vy = S.vz = 0; S.auto = true; S.on = true; Gfx.fx.blur = 0; Events.beams(false);
    for (const k in keys) keys[k] = false; $('photo').hidden = false; $('photo').classList.remove('bare'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); label(); say(Input.touch ? 'Parmağınla sürükle, beğendiğin anda Çek düğmesine bas' : 'Kamera serbest. Beğendiğin anda Boşluk tuşuna bas');
  }
  function leave() { S.on = false; Events.beams(true); $('photo').hidden = true; $('gl').style.filter = ''; Gfx.fx.dof = 0; Gfx.fx.fine = false; Gfx.camera.up.set(0, 1, 0); Player.cam = S.cam || 0; }

  function tick(dt) {
    const c = Gfx.camera, k = (a, b) => (keys[a] || keys[b] ? 1 : 0), p = Pads.S.on && Pads.S.kind !== 'wheel' ? Pads.S : null, sp = (keys.ShiftLeft || keys.ShiftRight ? 90 : keys.AltLeft || keys.ControlLeft ? 2 : 14);
    let mx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), mz = k('KeyW', 'ArrowUp') - k('KeyS', 'ArrowDown'), my = k('KeyE', 'PageUp') - k('KeyQ', 'PageDown'); if (p) { mx += p.lx; mz -= p.ly; S.yaw -= p.rx * dt * 1.5 * S.fov / 60; S.pitch = clamp(S.pitch - p.ry * dt * 1.2 * S.fov / 60, -1.54, 1.54); }
    if (keys.KeyZ) S.roll += dt * 0.6; if (keys.KeyX) S.roll -= dt * 0.6; if (keys.KeyR) S.roll = 0;
    const sy = Math.sin(S.yaw), cy = Math.cos(S.yaw), cp = Math.cos(S.pitch), spp = Math.sin(S.pitch), q = 1 - Math.exp(-dt * 7);
    S.vx += ((-sy * cp * mz + cy * mx) * sp - S.vx) * q; S.vy += ((spp * mz + my) * sp - S.vy) * q; S.vz += ((-cy * cp * mz - sy * mx) * sp - S.vz) * q;
    let x = c.position.x + S.vx * dt, y = c.position.y + S.vy * dt, z = c.position.z + S.vz * dt; const dx = x - Player.x, dz = z - Player.z, d = Math.hypot(dx, dz), R = 1400; if (d > R) { x = Player.x + dx / d * R; z = Player.z + dz / d * R; }
    const wet = !City.isLand(x, z), lo = wet ? (Player.y < WATER_Y - 1 ? WATER_Y - 24 : WATER_Y + 0.35) : City.floorAt(x, z, Math.max(y, 0.5)) + 0.28; y = clamp(y, lo, 1500);
    c.position.set(x, y, z); e.set(S.pitch, S.yaw, S.roll); c.quaternion.setFromEuler(e); if (Math.abs(c.fov - S.fov) > 0.02) { c.fov = damp(c.fov, S.fov, 12, dt); c.updateProjectionMatrix(); } c.updateMatrixWorld();
    if (S.auto) { v.set(Player.x, Player.y, Player.z).sub(c.position); c.getWorldDirection(_d); const l = HALF[Player.form] || 3, d = v.dot(_d); S.focus = Math.max(1, d - Math.min(d * 0.45, l * 0.7 * Math.abs(_d.x * Player.fx + _d.y * Player.fy + _d.z * Player.fz))); } Gfx.fx.dof = S.blur; Gfx.fx.fine = true; Gfx.fx.focus = damp(Gfx.fx.focus, S.focus, 9, dt);
  }
  const _d = new THREE.Vector3();

  function focusAt(px, py) { const z = Gfx.depthAt(px / innerWidth, 1 - py / innerHeight); if (!z) return; S.auto = false; S.focus = Math.min(z, 3500); const m = $('phFocus'); m.style.left = px + 'px'; m.style.top = py + 'px'; m.classList.remove('go'); void m.offsetWidth; m.classList.add('go'); if (S.blur < 0.05) { S.blur = 0.35; label(); } }

  /* Aynı görev içinde çizilip okunur; süzgeç ve kadraj ekranda görüldüğü gibi resme işlenir */
  function shoot() {
    Gfx.render(0); const src = $('gl'), r = rect(), kx = src.width / innerWidth, ky = src.height / innerHeight, o = document.createElement('canvas'); o.width = Math.round(r[2] * kx); o.height = Math.round(r[3] * ky); const g = o.getContext('2d'); if (FIL[S.fil][1]) g.filter = FIL[S.fil][1];
    g.drawImage(src, Math.round(r[0] * kx), Math.round(r[1] * ky), o.width, o.height, 0, 0, o.width, o.height); Sfx.shutter(); const f = $('phFlash'); f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); S.n++; S.last = o;
    const t = new Date(), two = n => String(n).padStart(2, '0'), name = 'alcak-irtifa-' + t.getFullYear() + two(t.getMonth() + 1) + two(t.getDate()) + '-' + two(t.getHours()) + two(t.getMinutes()) + two(t.getSeconds()) + '.png';
    try { o.toBlob(b => { if (!b) { say('Resim kaydedilemedi'); return; } const a = document.createElement('a'), u = URL.createObjectURL(b); a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); say('Kaydedildi: İndirilenler klasörü, ' + name); }, 'image/png'); } catch (err) { say('Resim kaydedilemedi'); }
  }
  function next(what) { if (what === 'fil') S.fil = (S.fil + 1) % FIL.length; else if (what === 'crop') S.crop = (S.crop + 1) % CROP.length; else { if (Online.on && !Net.N.host) { say('Saati ve havayı odanın sahibi seçer'); Sfx.deny(); return; } const t = what === 'time', L = t ? Weather.TIMES : Weather.KINDS, i = L.findIndex(q => q[0] === Weather.sel()[t ? 0 : 1]); Weather.pick(what, L[(i + 1) % L.length][0]); if (Online.on) Online.sky(); } Sfx.ui(); label(); }

  function init() {
    if (bound) return; bound = true; const root = $('photo');
    window.addEventListener('keydown', (ev) => {
      if (!S.on || ev.ctrlKey && ev.code !== 'ControlLeft' || ev.metaKey) return; const inBar = ev.target && ev.target.tagName === 'INPUT'; if (inBar && ev.code.indexOf('Arrow') === 0) return; keys[ev.code] = true; if (ev.repeat) return;
      if (ev.code === 'Space' || ev.code === 'Enter') { if (ev.code === 'Enter' && ev.target && ev.target.tagName === 'BUTTON') return; ev.preventDefault(); shoot(); } else if (ev.code === 'KeyF') next('fil'); else if (ev.code === 'KeyK') next('crop'); else if (ev.code === 'KeyT') next('time'); else if (ev.code === 'KeyN') next('weather'); else if (ev.code === 'KeyH') root.classList.toggle('bare'); else if (ev.code === 'KeyV') { S.auto = true; say('Odak araçta'); }
    });
    window.addEventListener('keyup', (ev) => { keys[ev.code] = false; }); window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
    root.addEventListener('pointerdown', (ev) => { if (ev.target !== root && ev.target !== $('phFrame')) return; drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, m: 0 }; try { root.setPointerCapture(ev.pointerId); } catch (err) { /* yok say */ } });
    root.addEventListener('pointermove', (ev) => { if (!drag || ev.pointerId !== drag.id) return; const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y, k = S.fov / 60 * 0.0032; drag.x = ev.clientX; drag.y = ev.clientY; drag.m += Math.abs(dx) + Math.abs(dy); if (drag.m > 5) { S.yaw += dx * k; S.pitch = clamp(S.pitch + dy * k, -1.54, 1.54); } });
    const up = (ev) => { if (!drag || ev.pointerId !== drag.id) return; if (drag.m <= 5 && ev.type === 'pointerup') focusAt(ev.clientX, ev.clientY); drag = null; }; root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
    root.addEventListener('wheel', (ev) => { S.fov = clamp(S.fov * (1 + Math.sign(ev.deltaY) * 0.07), 8, 100); $('phFov').value = String(Math.round(112 - S.fov)); }, { passive: true }); root.addEventListener('contextmenu', ev => ev.preventDefault());
    $('phFil').addEventListener('click', () => next('fil')); $('phCrop').addEventListener('click', () => next('crop')); $('phTime').addEventListener('click', () => next('time')); $('phWea').addEventListener('click', () => next('weather')); $('phShot').addEventListener('click', shoot); $('phExit').addEventListener('click', () => Game.photo());
    $('phBlur').addEventListener('input', ev => { S.blur = Number(ev.target.value) / 100; }); $('phFov').addEventListener('input', ev => { S.fov = clamp(112 - Number(ev.target.value), 8, 100); }); window.addEventListener('resize', () => { if (S.on) frame(); });
  }
  return { init, enter, leave, tick, shoot, S, get on() { return S.on; } };
})();
