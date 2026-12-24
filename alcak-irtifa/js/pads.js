'use strict';
/* Oyun kolu ve direksiyon seti: tanıma, tuş atama, ayar sihirbazı, titreşim, kuvvet geri beslemesi (Logitech, WebHID) ve kolla menü gezinme */

const Pads = (() => {
  const S = { on: false, kind: '', id: '', name: '', lx: 0, ly: 0, rx: 0, ry: 0, steer: 0, gas: 0, brake: 0, clutch: 0, held: Object.create(null), gear: 0, shifter: false, raw: null };
  let prev = [], curKey = '', prof = null, moved = null, base = null, navT = 0, navD = '', wizard = null, bindAct = null, bindBase = null;

  /* Standart kol (Xbox/PlayStation dizilişi): uçuşta ve yerde ayrı görevler */
  const STD = {
    air: { 0: 'fire', 5: 'fire', 4: 'rocket', 1: 'missile', 2: 'bomb', 3: 'cam', 7: 'boost', 6: 'brake', 9: 'pause', 13: 'base', 15: 'fnext', 14: 'fprev', 12: 'lights', 10: 'horn', 8: 'event', 11: 'back' },
    land: { 0: 'hand', 5: 'fire', 4: 'rocket', 1: 'missile', 2: 'boost', 3: 'cam', 9: 'pause', 13: 'base', 15: 'fnext', 14: 'fprev', 12: 'lights', 10: 'horn', 8: 'event', 11: 'back' }
  };
  /* Bilinen direksiyonlar. a: eksen, r: bırakılmış değeri, f: sonuna kadar basılmış değeri */
  const G29B = { 6: 'fire', 7: 'boost', 0: 'hand', 1: 'rocket', 2: 'missile', 3: 'cam', 4: 'gearUp', 5: 'gearDn', 8: 'base', 9: 'pause', 10: 'back', 11: 'horn', 19: 'fnext', 20: 'fprev', 21: 'fnext', 22: 'fprev', 23: 'event', 24: 'base' };
  const WHEELS = [
    { re: /c24f|G29|c266|G923 .*PlayStation|c29b|G27/i, name: 'Logitech G29', steer: { a: 0, f: 1 }, gas: { a: 2, r: 1, f: -1 }, brake: { a: 5, r: 1, f: -1 }, clutch: { a: 1, r: 1, f: -1 }, btn: G29B, shift: { 12: 1, 13: 2, 14: 3, 15: 4, 16: 5, 17: 6, 18: -1 }, hat: 9 },
    { re: /c262|G920|c26e|c26d|G923/i, name: 'Logitech G920', steer: { a: 0, f: 1 }, gas: { a: 1, r: 1, f: -1 }, brake: { a: 2, r: 1, f: -1 }, clutch: { a: 5, r: 1, f: -1 }, btn: { 0: 'hand', 1: 'missile', 2: 'rocket', 3: 'cam', 4: 'gearUp', 5: 'gearDn', 6: 'pause', 7: 'base', 8: 'fire', 9: 'boost', 10: 'event' }, shift: { 12: 1, 13: 2, 14: 3, 15: 4, 16: 5, 17: 6, 18: -1 }, hat: 9 },
    { re: /wheel|racing|thrustmaster|b66e|b66d|b696|b677|fanatec|0eb7|moza|simagic|direksiyon/i, name: 'Direksiyon', steer: { a: 0, f: 1 }, gas: { a: 2, r: 1, f: -1 }, brake: { a: 1, r: 1, f: -1 }, clutch: null, btn: { 0: 'gearDn', 1: 'gearUp', 2: 'fire', 3: 'boost', 4: 'hand', 5: 'cam', 6: 'rocket', 7: 'missile', 8: 'fnext', 9: 'pause', 10: 'fprev' }, hat: 9 }
  ];
  const ACTIONS = [['fire', 'Ateş'], ['boost', 'Nitro / art yakıcı'], ['hand', 'El freni / zıpla'], ['rocket', 'Roket'], ['missile', 'Güdümlü füze'], ['gearUp', 'Vites yükselt'], ['gearDn', 'Vites düşür'], ['cam', 'Kamera'], ['fnext', 'Sonraki makine'], ['fprev', 'Önceki makine'], ['lights', 'Farlar'], ['horn', 'Korna'], ['event', 'Etkinliği başlat'], ['base', 'Üsse dön'], ['pause', 'Duraklat']];

  function list() { try { return Array.from(navigator.getGamepads ? navigator.getGamepads() : []).filter(g => g && g.connected && g.axes.length + g.buttons.length > 2); } catch (e) { return []; } }
  const keyOf = (g) => (g.mapping === 'standard' ? 'std' : g.id.replace(/\s+/g, ' ').slice(0, 80));
  function cleanName(id) { return id.replace(/\(.*?\)/g, '').replace(/^[0-9a-f]{4}-[0-9a-f]{4}-/i, '').trim() || 'Kumanda'; }

  function profile(g) {
    const saved = Save.opt.pads && Save.opt.pads[keyOf(g)];
    if (g.mapping === 'standard' && !/c24f|G29|G920|wheel/i.test(g.id)) return Object.assign({ kind: 'pad' }, saved || {});
    const w = WHEELS.find(x => x.re.test(g.id));
    const d = w ? { kind: 'wheel', name: w.name, steer: w.steer, gas: w.gas, brake: w.brake, clutch: w.clutch, btn: w.btn, shift: w.shift, hat: w.hat } : { kind: 'stick', btn: { 0: 'fire', 1: 'rocket', 2: 'missile', 3: 'cam', 4: 'bomb', 5: 'fnext', 6: 'fprev', 7: 'boost', 8: 'base', 9: 'pause' }, hat: 9 };
    return Object.assign(d, saved || {});
  }
  function store(p) { if (!Save.opt.pads) Save.opt.pads = {}; Save.opt.pads[curKey] = p; Save.saveOpt(); }

  const dz = (v, d) => { const a = Math.abs(v); return a < d ? 0 : Math.sign(v) * Math.min(1, (a - d) / (0.97 - d)); };
  /* Pedal: eksen ilk kez kıpırdayana kadar basılmamış sayılır (tarayıcı o ana dek 0 bildirir) */
  function pedal(g, m) {
    if (!m) return 0; if (m.b !== undefined) return g.buttons[m.b] ? g.buttons[m.b].value : 0;
    const v = g.axes[m.a]; if (v === undefined || !moved[m.a]) return 0;
    return clamp((v - m.r) / (m.f - m.r) * 1.06 - 0.03, 0, 1);
  }
  function hatDir(v) { if (v === undefined || v > 1.1 || v < -1.1) return ''; const k = Math.round((v + 1) / (2 / 7)); return ['u', 'ur', 'r', 'dr', 'd', 'dl', 'l', 'ul'][k] || ''; }

  let active = null;
  function pick() {
    const l = list(); if (!l.length) return null;
    /* en son dokunulan aygıt geçerlidir */
    for (const g of l) { const k = g.index, s = last[k] || (last[k] = { a: g.axes.slice(), t: 0, n: g.timestamp }); let act = g.buttons.some(b => b.pressed); for (let i = 0; i < g.axes.length; i++) if (Math.abs(g.axes[i] - s.a[i]) > 0.12) { act = true; s.a[i] = g.axes[i]; } if (act) s.t = performance.now(); }
    let best = l[0]; for (const g of l) if (last[g.index].t > last[best.index].t) best = g;
    return best;
  }
  const last = {};

  function poll(dt, play) {
    const g = pick(); active = g; S.on = !!g; S.raw = g;
    if (!g) { if (curKey) { curKey = ''; S.held = Object.create(null); if (Input.pad) Input.dev = 'key'; } return; }
    if (curKey !== keyOf(g)) { curKey = keyOf(g); prof = profile(g); prev = []; moved = []; base = g.axes.slice(); S.kind = prof.kind; S.id = g.id; S.name = prof.kind === 'wheel' && prof.name && prof.name !== 'Direksiyon' ? prof.name : cleanName(g.id); }
    for (let i = 0; i < g.axes.length; i++) if (!moved[i] && Math.abs(g.axes[i] - base[i]) > 0.02) moved[i] = true;
    if (wizard) { wizardTick(g, dt); return; }
    const down = g.buttons.map(b => b.pressed || b.value > 0.4), edge = down.map((d, i) => d && !prev[i]);
    if (bindAct) { const i = edge.indexOf(true); if (i >= 0) { const m = Object.assign({}, buttonsOf()); for (const k in m) if (m[k] === bindAct) delete m[k]; m[i] = bindAct; prof.btn = m; store(slim()); const f = bindDone; bindAct = null; if (f) f(i); } prev = down; return; }

    const h = Object.create(null), wheel = prof.kind === 'wheel', air = !Player.form, map = buttonsOf(air);
    let act = down.some(Boolean);
    for (const i in map) if (down[i]) { h[map[i]] = true; if (edge[i] && play) Input.press(map[i]); }
    S.gas = S.brake = S.clutch = 0; S.gear = 0; S.shifter = false;
    if (prof.kind === 'pad') {
      const l = Math.hypot(g.axes[0], g.axes[1]), k = l < 0.14 ? 0 : Math.min(1, (l - 0.14) / 0.82) / l;
      S.lx = g.axes[0] * k; S.ly = g.axes[1] * k; S.rx = dz(g.axes[2] || 0, 0.14); S.ry = dz(g.axes[3] || 0, 0.14);
      S.steer = Math.sign(S.lx) * Math.pow(Math.abs(S.lx), 1.25); S.gas = clamp((g.buttons[7] ? g.buttons[7].value : 0) * 1.05 - 0.03, 0, 1); S.brake = clamp((g.buttons[6] ? g.buttons[6].value : 0) * 1.05 - 0.03, 0, 1);
      act = act || l > 0.25 || Math.abs(S.rx) + Math.abs(S.ry) > 0.2;
    } else if (wheel) {
      const st = prof.steer, sv = moved[st.a] ? (g.axes[st.a] || 0) * Math.sign(st.f) / Math.abs(st.f) : 0;
      /* oyundaki tam kırma, gerçek direksiyonun yarım turunda biter (900° set) */
      S.steer = clamp(sv * (Save.opt.wheelGain || 2.2), -1, 1); S.lx = S.steer; S.ly = 0; S.rx = S.ry = 0; S.turn = sv;
      S.gas = pedal(g, prof.gas); S.brake = pedal(g, prof.brake); S.clutch = pedal(g, prof.clutch);
      if (prof.shift) for (const i in prof.shift) if (down[i]) { S.gear = prof.shift[i]; S.shifter = true; }
      const d = prof.hat !== undefined && moved[prof.hat] ? hatDir(g.axes[prof.hat]) : '';
      if (d.includes('l')) S.rx = -1; if (d.includes('r')) S.rx = 1; if (d === 'u') S.ry = -1; if (d === 'd') S.ry = 1;
      if (air) { S.ly = clamp((S.brake - S.gas) + (d.includes('d') ? 1 : 0) - (d.includes('u') ? 1 : 0), -1, 1); h.boost = h.boost || S.gas > 0.95; }
      act = act || Math.abs(sv - (S._sv || 0)) > 0.01 || S.gas > 0.1 || S.brake > 0.1; S._sv = sv;
    } else {
      S.lx = dz(g.axes[0] || 0, 0.1); S.ly = dz(g.axes[1] || 0, 0.1); S.steer = S.lx; S.rx = S.ry = 0; const t = moved[2] ? (1 - g.axes[2]) / 2 : 0; S.gas = t; S.brake = S.ly > 0.3 ? S.ly : 0; act = act || Math.hypot(S.lx, S.ly) > 0.2;
    }
    S.held = h; if (act) Input.dev = wheel ? 'wheel' : 'pad';
    if (!play) menuNav(g, down, edge, dt);
    prev = down;
  }
  function buttonsOf(air) { if (prof.btn) return prof.btn; return air ? STD.air : STD.land; }
  function slim() { const o = {}; for (const k of ['kind', 'name', 'steer', 'gas', 'brake', 'clutch', 'btn', 'shift', 'hat']) if (prof[k] !== undefined) o[k] = prof[k]; return o; }

  /* ---------------- menüde gezinme ---------------- */
  function focusables() {
    const ov = Array.from(document.querySelectorAll('.overlay')).filter(o => !o.hidden && o.id !== 'loading'); if (!ov.length) return [];
    const top = ov[ov.length - 1]; return Array.from(top.querySelectorAll('button,select,input')).filter(e => !e.disabled && e.offsetParent !== null);
  }
  function menuNav(g, down, edge, dt) {
    let dx = 0, dy = 0; const hx = g.axes[0] || 0, hy = g.axes[1] || 0;
    if (prof.kind === 'pad') { if (down[14] || hx < -0.6) dx = -1; else if (down[15] || hx > 0.6) dx = 1; if (down[12] || hy < -0.6) dy = -1; else if (down[13] || hy > 0.6) dy = 1; }
    else { const d = prof.hat !== undefined && moved[prof.hat] ? hatDir(g.axes[prof.hat]) : ''; dx = d.includes('l') ? -1 : d.includes('r') ? 1 : 0; dy = d.includes('u') ? -1 : d.includes('d') ? 1 : 0; }
    const key = dx + ',' + dy; navT -= dt;
    if (dx || dy) { if (key !== navD || navT <= 0) { navT = key !== navD ? 0.38 : 0.13; move(dx, dy); } } navD = key;
    const ok = prof.kind === 'pad' ? 0 : 0, back = prof.kind === 'pad' ? 1 : 2, start = 9;
    if (edge[ok] || (prof.kind === 'wheel' && edge[23])) { const a = document.activeElement; if (a && a.tagName === 'BUTTON') a.click(); else if (a && a.type === 'checkbox') a.click(); }
    if (edge[back]) { if (UI.panelOpen) UI.closePanel(); else if (Game.state === 'paused') Game.resume(); }
    if (edge[start]) { if (Game.state === 'paused') Game.resume(); else if (Game.state === 'menu' && !UI.panelOpen) { const b = $('btnTakeoff'); if (b) b.click(); } }
  }
  function move(dx, dy) {
    const l = focusables(); if (!l.length) return; const a = document.activeElement;
    if (!a || !l.includes(a)) { UI.focusOn(l[0]); return; }
    if (dx && a.type === 'range') { a.value = String(Number(a.value) + dx * Number(a.step || 1)); a.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (dx && a.tagName === 'SELECT') { const n = clamp(a.selectedIndex + dx, 0, a.options.length - 1); if (n !== a.selectedIndex) { a.selectedIndex = n; a.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    const r = a.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2; let best = null, bs = 1e9;
    for (const e of l) { if (e === a) continue; const q = e.getBoundingClientRect(), ex = q.left + q.width / 2 - cx, ey = q.top + q.height / 2 - cy, al = ex * dx + ey * dy, off = Math.abs(ex * dy) + Math.abs(ey * dx); if (al < 4) continue; const s = al + off * 2.4; if (s < bs) { bs = s; best = e; } }
    if (best) { UI.focusOn(best); best.scrollIntoView({ block: 'nearest' }); Sfx.ui(); }
  }

  /* ---------------- ayar sihirbazı (tanınmayan direksiyonlar için) ---------------- */
  const STEPS = [
    { k: 'mid', t: 'Direksiyonu ortala, pedalları bırak ve bekle.' }, { k: 'steer', t: 'Direksiyonu sonuna kadar SAĞA çevir ve tut.' }, { k: 'gas', t: 'Direksiyonu bırak. GAZ pedalına sonuna kadar bas ve tut.' },
    { k: 'brake', t: 'Gazı bırak. FREN pedalına sonuna kadar bas ve tut.' }, { k: 'clutch', t: 'Freni bırak. DEBRİYAJA bas ve tut (yoksa “Geç”).' }
  ];
  function startWizard(onText, onEnd) { if (!active) return false; wizard = { i: 0, t: 0, ref: null, out: { kind: 'wheel' }, onText, onEnd, hold: 0, ax: -1 }; onText(STEPS[0].t, 0, STEPS.length); return true; }
  function wizardNext() { const w = wizard; w.i++; w.t = 0; w.hold = 0; w.ax = -1; if (w.i >= STEPS.length) { prof = Object.assign({}, prof, w.out); if (!prof.btn) prof.btn = WHEELS[2].btn; S.kind = 'wheel'; store(slim()); const f = w.onEnd; wizard = null; f(true); return; } w.onText(STEPS[w.i].t, w.i, STEPS.length); }
  function wizardTick(g, dt) {
    const w = wizard, s = STEPS[w.i]; w.t += dt;
    if (s.k === 'mid') { if (!w.ref || w.t < 1.4) w.ref = g.axes.slice(); if (w.t > 1.8) wizardNext(); return; }
    let ax = -1, bd = 0.45; const used = [w.out.steer, w.out.gas, w.out.brake].filter(Boolean).map(m => m.a);
    for (let i = 0; i < g.axes.length; i++) { if (used.includes(i) && s.k !== 'steer') continue; const d = Math.abs(g.axes[i] - w.ref[i]); if (d > bd && Math.abs(g.axes[i]) <= 1.05) { bd = d; ax = i; } }
    if (ax >= 0 && ax === w.ax) w.hold += dt; else { w.hold = 0; w.ax = ax; }
    if (w.hold > 0.7) {
      const v = g.axes[ax], r = w.ref[ax];
      if (s.k === 'steer') w.out.steer = { a: ax, f: Math.sign(v - r) * Math.max(0.3, Math.abs(v)) };
      else w.out[s.k] = { a: ax, r: Math.abs(r) < 0.02 && Math.abs(v) > 0.6 ? -Math.sign(v) : r, f: v };        // hiç dokunulmamış pedal 0 bildirir: gerçek boşta değeri karşı uçtur
      Sfx.ui(); w.i === STEPS.length - 1 ? wizardNext() : wizardNext();
    }
  }
  function skip() { if (wizard) wizardNext(); }
  function cancel() { wizard = null; bindAct = null; }
  let bindDone = null;
  function bind(act, done) { bindAct = act; bindDone = done; }
  function buttonFor(act) { if (!prof) return ''; const m = buttonsOf(false), o = []; for (const i in m) if (m[i] === act) o.push(label(Number(i))); return o.join(', '); }
  const STDN = ['A / ✕', 'B / ○', 'X / □', 'Y / △', 'LB / L1', 'RB / R1', 'LT / L2', 'RT / R2', 'Geri', 'Menü', 'Sol çubuk', 'Sağ çubuk', '▲', '▼', '◀', '▶'];
  const G29N = ['✕', '□', '○', '△', 'Sağ kulakçık', 'Sol kulakçık', 'R2', 'L2', 'Share', 'Options', 'R3', 'L3', '1', '2', '3', '4', '5', '6', 'G', '+', '−', 'Tekerlek sağ', 'Tekerlek sol', '↵', 'PS'];
  function label(i) { if (prof && prof.kind === 'pad') return STDN[i] || 'Düğme ' + i; if (prof && prof.name === 'Logitech G29') return G29N[i] || 'Düğme ' + i; return 'Düğme ' + (i + 1); }
  function resetProfile() { if (Save.opt.pads) delete Save.opt.pads[curKey]; Save.saveOpt(); curKey = ''; }

  /* ---------------- titreşim ---------------- */
  let rumT = 0;
  function rumble(strong, weak, ms) {
    if (!active || Save.opt.rumble === false || Input.dev !== 'pad') return; const n = performance.now(); if (n < rumT && strong < 0.6) return; rumT = n + Math.min(90, ms * 0.6);
    const v = active.vibrationActuator; try { if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) }).catch(() => {}); } catch (e) { /* desteklenmiyorsa sessizce geç */ }
  }

  /* ---------------- kuvvet geri beslemesi: Logitech G25/G27/G29 klasik komutları, WebHID ile (isteğe bağlı) ---------------- */
  const ff = { dev: null, last: 128, t: 0, busy: false, kick: 0, led: -1 };
  const canForce = () => !!(navigator.hid && navigator.hid.requestDevice);
  function send(a) { if (!ff.dev || !ff.dev.opened) return; try { ff.dev.sendReport(0, new Uint8Array(a)).catch(() => {}); } catch (e) { /* bağlantı kopmuş olabilir */ } }
  async function openForce(devs) {
    const d = devs && devs.find(x => x.vendorId === 0x046d); if (!d) return false;
    if (!d.opened) await d.open(); ff.dev = d;
    send([0xf5, 0, 0, 0, 0, 0, 0]); send([0xf8, 0x81, 900 & 255, 900 >> 8, 0, 0, 0]); send([0x13, 0, 0, 0, 0, 0, 0]); return true;   // merkezleme yayı kapalı, 900 derece
  }
  async function askForce() { if (!canForce()) return false; try { return await openForce(await navigator.hid.requestDevice({ filters: [0xc24f, 0xc29b, 0xc299, 0xc294].map(p => ({ vendorId: 0x046d, productId: p })) })); } catch (e) { return false; } }
  async function autoForce() { if (!canForce() || !Save.opt.ffb) return; try { await openForce(await navigator.hid.getDevices()); } catch (e) { /* izin yoksa kapalı kalır */ } }
  /* f: -1..1 (+ = sağa iter). Güç %55 ile sınırlıdır */
  function force(f, rpmK, dt) {
    if (!ff.dev) return; ff.t -= dt; ff.kick = damp(ff.kick, 0, 14, dt); if (ff.t > 0) return; ff.t = 0.012;
    const lim = 0.55 * (Save.opt.ffbGain === undefined ? 1 : Save.opt.ffbGain), x = clamp(Math.round(128 - clamp(f + ff.kick, -1, 1) * 127 * lim), 0, 255);
    if (x !== ff.last) { ff.last = x; send(x === 128 ? [0x13, 0, 0, 0, 0, 0, 0] : [0x11, 0x08, x, 0x80, 0, 0, 0]); }
    const led = rpmK > 0.94 ? 31 : rpmK > 0.86 ? 15 : rpmK > 0.77 ? 7 : rpmK > 0.67 ? 3 : rpmK > 0.55 ? 1 : 0; if (led !== ff.led) { ff.led = led; send([0xf8, 0x12, led, 0, 0, 0, 0]); }
  }
  function relax() { if (ff.dev && ff.last !== 128) { ff.last = 128; send([0x13, 0, 0, 0, 0, 0, 0]); } }
  function kick(k) { ff.kick = clamp(ff.kick + k, -1, 1); }
  window.addEventListener('pagehide', relax); window.addEventListener('blur', relax);

  return { S, ACTIONS, poll, list, rumble, startWizard, skip, cancel, bind, buttonFor, resetProfile, canForce, askForce, autoForce, force, relax, kick, get forceOn() { return !!ff.dev; }, get wizardOn() { return !!wizard; }, get active() { return active; }, get kind() { return prof ? prof.kind : ''; } };
})();
