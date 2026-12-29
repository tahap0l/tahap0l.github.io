'use strict';
/* Girdi: klavye, fare, dokunmatik; oyun kolu ve direksiyon seti pads.js üzerinden aynı eylemlere bağlanır */

const Input = (() => {
  const codes = Object.create(null), once = Object.create(null);
  const ACT = {
    pd: ['KeyW', 'ArrowUp'], pu: ['KeyS', 'ArrowDown'], rl: ['KeyA', 'ArrowLeft'], rr: ['KeyD', 'ArrowRight'],
    yl: ['KeyQ'], yr: ['KeyE'], boost: ['ShiftLeft', 'ShiftRight'], brake: ['KeyX'], fire: ['Space'],
    rocket: ['KeyR'], missile: ['KeyF'], bomb: ['KeyB'], mg: ['KeyB'], base: ['KeyG'], cam: ['KeyC'], pause: ['KeyP', 'Escape'], mute: ['KeyM'],
    hand: ['Space'], gearUp: ['KeyE'], gearDn: ['KeyQ'], horn: ['KeyH'], lights: ['KeyL'], time: ['KeyT'], weather: ['KeyN'], photo: ['KeyO'], flip: ['KeyK'],
    event: ['Enter', 'NumpadEnter'], fnext: ['KeyV'], fprev: [], back: ['KeyZ'], drift: ['KeyX'], map: ['Tab'], radio: ['KeyY'], book: ['KeyJ'], tune: ['KeyU']
  };
  for (let i = 1; i <= 10; i++) ACT['f' + i] = ['Digit' + i % 10, 'Numpad' + i % 10];
  ACT.f11 = ['Minus', 'Equal'];                                             // 0'ın sağındaki iki tuş (Türkçe klavyede * ve -)
  ACT.f12 = ['BracketLeft'];                                                // P'nin sağındaki tuş (Türkçe klavyede Ğ)
  ACT.f13 = ['Semicolon'];                                                  // L'nin sağındaki tuş (Türkçe klavyede Ş)
  const STEER = { pd: 1, pu: 1, rl: 1, rr: 1, yl: 1, yr: 1, boost: 1, brake: 1, fire: 1, hand: 1 };      // sürüşü klavyeye geçiren eylemler
  const BY = Object.create(null);
  for (const a in ACT) for (const c of ACT[a]) (BY[c] || (BY[c] = [])).push(a);
  let enabled = false, mLeft = false, dev = 'mouse', spaceFire = true, grid = null, override = null, safety = false;
  /* imleç: x, y = -1..1 (sağ ve yukarı artı); live = kalkıştan sonra fare en az bir kez oynadı; out = pencere dışında geçen süre */
  const cur = { x: 0, y: 0, live: false, inside: true, out: 0 };
  const tch = { jx: 0, jy: 0, fire: false, boost: false, rocket: false, seen: false, h: Object.create(null), id: -1, px: 0, py: 0, dx: 0, dy: 0, vx: 0, vy: 0, ox: 0, oy: 0, brk: 0 };

  function typing(t) { return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'); }
  function clear() { for (const c in codes) codes[c] = false; mLeft = false; tch.fire = false; tch.boost = false; tch.rocket = false; tch.jx = 0; tch.jy = 0; for (const a in tch.h) tch.h[a] = false; tch.brk = 0; tch.id = -1; tch.dx = tch.dy = tch.vx = tch.vy = tch.ox = tch.oy = 0; }

  function hold(id, key, act) {
    const el = $(id); let px = 0, py = 0;
    if (!el) return;
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault(); if (e.pointerType === 'touch') dev = 'touch'; Titre.tap();
      if (key) tch[key] = true;
      once[act] = true; tch.h[act] = true; px = e.clientX; py = e.clientY;
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* yakalama desteklenmiyorsa sorun değil */ }
    });
    /* ateş düğmesi basılıyken parmak kaydırmak nişanı da çevirir */
    el.addEventListener('pointermove', (e) => { if (!tch.h[act] || act !== 'fire') return; tch.dx += e.clientX - px; tch.dy += e.clientY - py; px = e.clientX; py = e.clientY; });
    const up = () => { if (key) tch[key] = false; tch.h[act] = false; };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('lostpointercapture', up);
  }

  function init(stage) {
    window.addEventListener('keydown', (e) => {
      const l = BY[e.code];
      if (!l || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === 'Enter' && !enabled) return;                          // menüde Enter düğmenindir
      if (!e.repeat) { codes[e.code] = true; for (const a of l) once[a] = true; if (enabled && dev !== 'mouse' && l.some(a => STEER[a])) dev = 'key'; }
      if (enabled && (e.code === 'Space' || e.code === 'Tab' || e.code.indexOf('Arrow') === 0)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => { codes[e.code] = false; });
    window.addEventListener('blur', clear);
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const r = stage.getBoundingClientRect();
      cur.x = clamp((e.clientX - r.left) / r.width * 2 - 1, -1, 1); cur.y = clamp(1 - (e.clientY - r.top) / r.height * 2, -1, 1);
      cur.inside = true; cur.out = 0;
      if (enabled && (e.movementX || e.movementY)) {
        cur.live = true;
        if (dev === 'key' || Math.abs(e.movementX) + Math.abs(e.movementY) > 3) dev = 'mouse';
        if (tch.seen) { tch.seen = false; document.body.classList.remove('touch'); }   // dokunmatikten fareye geri dönüldü
      }
    });
    document.documentElement.addEventListener('mouseleave', () => { cur.inside = false; });
    stage.addEventListener('mousedown', (e) => {
      if (!enabled) return;
      dev = 'mouse';
      if (e.button === 0) mLeft = true;
      else if (e.button === 1) { once.bomb = true; e.preventDefault(); }
      else if (e.button === 2) once.missile = true;
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) mLeft = false; });
    stage.addEventListener('contextmenu', (e) => { if (enabled) e.preventDefault(); });
    // Safari can send pinch gestures independently of pointer events.
    const stopGesture = (e) => { if (enabled && e.cancelable) e.preventDefault(); };
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(type, stopGesture, { passive: false });
    stage.addEventListener('wheel', (e) => { if (enabled && !e.ctrlKey) wheelZ = clamp(wheelZ + Math.sign(e.deltaY) * 0.12, -0.5, 1.2); }, { passive: true });

    /* dokunmatik kumanda */
    const joy = $('tJoy'), knob = $('tKnob');
    if (joy) {
      let id = -1, ox = 0, oy = 0, radius = 46;
      const end = (e) => { if (e.pointerId !== id) return; id = -1; tch.jx = 0; tch.jy = 0; if (knob) knob.style.transform = 'translate(-50%,-50%)'; };
      joy.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (id !== -1) return;
        id = e.pointerId; ox = e.clientX; oy = e.clientY;
        radius = Math.max(28, (joy.clientWidth - (knob ? knob.offsetWidth : 58)) / 2);
        try { joy.setPointerCapture(id); } catch (err) { /* yok say */ }
      });
      joy.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        const R = radius;
        let dx = (e.clientX - ox) / R, dy = (e.clientY - oy) / R;
        const l = Math.hypot(dx, dy);
        if (l > 1) { dx /= l; dy /= l; }
        tch.jx = dx; tch.jy = dy;
        if (knob) knob.style.transform = 'translate(calc(-50% + ' + (dx * R).toFixed(0) + 'px), calc(-50% + ' + (dy * R).toFixed(0) + 'px))';
      });
      joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
      joy.addEventListener('lostpointercapture', end);
      const resetJoy = () => end({ pointerId: id });
      window.addEventListener('blur', resetJoy);
      window.addEventListener('resize', resetJoy);
      document.addEventListener('visibilitychange', () => { if (document.hidden) resetJoy; });
    }
    hold('tFire', 'fire', 'fire'); hold('tBoost', 'boost', 'boost'); hold('tRocket', 'rocket', 'rocket');
    hold('tMissile', null, 'missile'); hold('tBomb', null, 'bomb'); hold('tPause', null, 'pause'); hold('tCam', null, 'cam'); hold('tBase', null, 'base'); hold('tUp', null, 'hand'); hold('tDown', null, 'brake'); hold('tEvent', null, 'event'); hold('tSiren', null, 'horn');
    /* Fren pedalı: parmağın pedaldaki yeri basıncı verir; üst uç hafif, alt uç sonuna kadar. Her çeyrekte küçük bir tık gelir */
    const ped = $('tBrake');
    if (ped) {
      let id = -1, top = 0, h = 1, st = 0; const at = (e) => { tch.brk = clamp(0.3 + 0.7 * (e.clientY - top) / (h * 0.8), 0.3, 1); const n = Math.floor(tch.brk * 4 + 0.001); if (n > st) Titre.notch(tch.brk); st = n; };
      ped.addEventListener('pointerdown', (e) => { e.preventDefault(); if (id !== -1) return; if (e.pointerType === 'touch') dev = 'touch'; id = e.pointerId; const r = ped.parentNode.getBoundingClientRect(); top = r.top + ped.offsetTop; h = ped.offsetHeight; st = 0; at(e); try { ped.setPointerCapture(id); } catch (err) { /* yok say */ } });
      ped.addEventListener('pointermove', (e) => { if (e.pointerId === id) at(e); }); const up = (e) => { if (e.pointerId !== id) return; id = -1; tch.brk = 0; }; ped.addEventListener('pointerup', up); ped.addEventListener('pointercancel', up); ped.addEventListener('lostpointercapture', up);
    }
    /* boş yerde parmak kaydırmak kamerayı ve nişanı çevirir */
    stage.addEventListener('pointerdown', (e) => { if (!enabled || e.pointerType !== 'touch' || tch.id !== -1 || e.target.closest('#touchUi, #picker')) return; tch.id = e.pointerId; tch.px = e.clientX; tch.py = e.clientY; });
    window.addEventListener('pointermove', (e) => { if (e.pointerId !== tch.id || e.pointerType !== 'touch') return; tch.dx += e.clientX - tch.px; tch.dy += e.clientY - tch.py; tch.px = e.clientX; tch.py = e.clientY; });
    const drop = (e) => { if (e.pointerId === tch.id) tch.id = -1; }; window.addEventListener('pointerup', drop); window.addEventListener('pointercancel', drop);
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') { dev = 'touch'; if (!tch.seen) { tch.seen = true; document.body.classList.add('touch'); } }
    }, true);
  }
  let wheelZ = 0;

  const pad = () => (typeof Pads !== 'undefined' && Pads.S.on ? Pads.S : null);
  function key(a) { const l = ACT[a]; if (!l) return false; for (let i = 0; i < l.length; i++) if (codes[l[i]]) return true; return false; }
  const padDev = () => dev === 'pad' || dev === 'wheel';
  const DR = { steer: 0, gas: 0, brake: 0, clutch: 0, hand: false, analog: false, wheel: false, hold: false, pedal: false }, LK = { x: 0, y: 0 }, STK = { x: 0, y: 0 };

  return {
    init, clear, cur, ACT,
    set enabled(v) { enabled = v; if (!v) clear(); }, get enabled() { return enabled; },
    get touch() { return tch.seen; },
    get dev() { return dev; }, set dev(v) { dev = v; }, get pad() { return padDev(); },
    set spaceFire(v) { spaceFire = v; }, get zoom() { return wheelZ; },
    /* fareyle uçuş açık mı */
    get mouse() { return Save.opt.mouse && !tch.seen && !padDev(); },
    /* kalkışta imleç düğmenin üstünde kalır; fare oynayana kadar uçak düz uçar */
    rest() { cur.live = false; cur.out = 0; },
    /* hold: ızgarada bekleme; override: etkinlik bitince aracı süren işlev; safety: silahlar kapalı */
    set hold(v) { grid = v; }, get hold() { return grid; }, set override(v) { override = v; }, get override() { return override; }, set safety(v) { safety = v; }, get safety() { return safety; },
    any(a) { if (!enabled) return false; const p = pad(); return !!(p && p.held[a]) || (a === 'fire' && (mLeft || tch.fire)) || key(a); },
    held(a) {
      if (!enabled || (grid && a !== 'back') || (safety && (a === 'fire' || a === 'rocket'))) return false;
      const p = pad();
      if (p && p.held[a]) return true;
      if (a === 'fire') return (spaceFire && key('fire')) || mLeft || tch.fire;
      if (key(a)) return true;
      return !!tch.h[a];
    },
    /* parmak hareketini dönüş hızına çevirir; kare başına bir kez */
    tick(dt) {
      const k = dt > 0 ? 0.0028 / dt : 0; tch.vx = clamp(tch.dx * k, -9, 9); tch.vy = clamp(tch.dy * k, -9, 9);
      if (tch.id !== -1) { tch.ox = clamp(tch.ox + tch.dx / 210, -1, 1); tch.oy = clamp(tch.oy + tch.dy / 210, -1, 1); } else { tch.ox = damp(tch.ox, 0, 3, dt); tch.oy = damp(tch.oy, 0, 3, dt); }
      tch.dx = tch.dy = 0;
    },
    /* Başı çevirme (araba, kokpit): kolun sağ çubuğu ya da basılı tutup kaydırma; bırakınca öne döner */
    glance() { if (tch.seen) { LK.x = enabled ? tch.ox : 0; LK.y = enabled ? -tch.oy : 0; return LK; } if (padDev()) return this.look(); LK.x = LK.y = 0; return LK; },
    /* tek seferlik basış: okununca sıfırlanır */
    take(a) { if (once[a]) { once[a] = false; return !(safety && (a === 'rocket' || a === 'missile' || a === 'bomb')); } return false; },
    press(a) { once[a] = true; },
    flush() { for (const a in once) once[a] = false; },
    /* +1 = burun yukarı */
    pitch() {
      if (!enabled) return 0;
      const p = padDev() ? pad() : null, v = (key('pu') ? 1 : 0) - (key('pd') ? 1 : 0) + tch.jy + (p ? p.ly : 0);
      return clamp(Save.opt.invertY ? -v : v, -1, 1);
    },
    /* +1 = sağa yatış */
    roll() { if (!enabled) return 0; const p = padDev() ? pad() : null; return clamp((key('rr') ? 1 : 0) - (key('rl') ? 1 : 0) + tch.jx + (p ? (p.kind === 'wheel' ? p.steer * 1.6 : p.lx) : 0), -1, 1); },
    yaw() { return enabled ? (key('yr') ? 1 : 0) - (key('yl') ? 1 : 0) : 0; },
    /* Kara ve deniz araçları: direksiyon -1..1, gaz/fren 0..1 */
    drive() {
      if (override) return override();
      const o = DR; o.hold = !!grid; o.steer = o.gas = o.brake = o.clutch = 0; o.hand = o.analog = o.wheel = o.pedal = false;
      if (!enabled) return o;
      const p = padDev() ? pad() : null;
      const ks = (key('rr') ? 1 : 0) - (key('rl') ? 1 : 0), kg = key('pd') ? 1 : 0, kb = key('pu') ? 1 : 0;
      if (p) { o.steer = p.steer; o.gas = p.gas; o.brake = p.brake; o.clutch = p.clutch; o.analog = true; o.wheel = p.kind === 'wheel'; }
      if (ks) { o.steer = ks; o.analog = false; o.wheel = false; }
      o.gas = Math.max(o.gas, kg); o.brake = Math.max(o.brake, kb);
      if (tch.seen) { if (Math.abs(tch.jx) > 0.05) { o.steer = clamp(tch.jx * 1.1, -1, 1); o.analog = true; } o.gas = Math.max(o.gas, clamp(-tch.jy * 1.5 - 0.15, 0, 1)); o.brake = Math.max(o.brake, clamp(tch.jy * 1.5 - 0.3, 0, 1)); if (tch.brk > 0) { o.pedal = o.analog = true; o.gas = 0; o.brake = tch.brk; } }
      o.hand = key('hand') || !!tch.h.hand || !!(p && p.held.hand);
      return o;
    },
    /* Yürüyen ve uçan makineler: sol çubuk ya da WASD; x sağa, y ileri */
    stick() {
      const o = STK; o.x = o.y = 0; if (!enabled) return o; const p = padDev() ? pad() : null, w = p && p.kind === 'wheel';
      o.x = clamp((key('rr') ? 1 : 0) - (key('rl') ? 1 : 0) + tch.jx + (p ? (w ? p.steer * 1.6 : p.lx) : 0), -1, 1); o.y = clamp((key('pd') ? 1 : 0) - (key('pu') ? 1 : 0) - tch.jy + (p ? (w ? p.gas - p.brake : -p.ly) : 0), -1, 1); return o;
    },
    /* Kamerayı çevirme isteği: kolun sağ çubuğu ya da imlecin ekran kenarına yaklaşması */
    look() {
      LK.x = LK.y = 0; if (!enabled) return LK; if (tch.seen) { LK.x = tch.vx; LK.y = -tch.vy; return LK; }
      const p = pad(); if (p && padDev()) { LK.x = p.rx; LK.y = -p.ry; return LK; }
      if (dev === 'mouse' && cur.live && cur.inside && !tch.seen) { const e = (v, d) => { const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * Math.pow((a - d) / (1 - d), 1.35); }; LK.x = e(cur.x, 0.16); LK.y = e(cur.y, 0.42); }
      return LK;
    },
    /* Nişan noktası (ekran, -1..1): fare varken imleç, yoksa ekranın ortası */
    aimX() { return dev === 'mouse' && cur.live && !tch.seen ? cur.x : 0; },
    aimY() { return dev === 'mouse' && cur.live && !tch.seen ? cur.y : 0; }
  };
})();
