'use strict';
/* Etkinlikler: yarışlar, zamana karşı tur, kayma, kurye, halka slalomu ve her makineye özel savaş sınavları; madalyalar, başlangıç ışıkları, sonuç ekranı, haritadaki başlangıç işaretleri */

const Events = (() => {
  const E = { on: false, def: null, phase: '', t: 0, run: 0, score: 0, lamp: 0, wait: 0, wave: 0, left: 0, chain: 0, chainT: 0, mult: 1, shown: 0, res: null, orb: 0, ring: 0, pen: 0, gasT: 0, near: null, fast: false, gap: 0 };
  const POS = (v) => (v >= 1 && v <= 3 ? 4 - v : 0), LO = (a) => (v) => (v > 0 ? (v <= a[0] ? 3 : v <= a[1] ? 2 : v <= a[2] ? 1 : 0) : 0), HI = (a) => (v) => (v >= a[0] ? 3 : v >= a[1] ? 2 : v >= a[2] ? 1 : 0);
  const fmt = (t) => Race.fmt(t), sec = (t) => { t = Math.round(Math.max(0, t)); const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (s < 10 ? '0' : '') + s; }, A = {}, _m = new THREE.Matrix4(), _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color();
  const tier = (d) => { const a = d.at; return a ? 'Altın ' + d.lab(a[0]) + ' · Gümüş ' + d.lab(a[1]) + ' · Bronz ' + d.lab(a[2]) : 'Altın 1. · Gümüş 2. · Bronz 3.'; };
  const race = (o) => Object.assign({ low: true, medal: POS, show: (v) => v + '. sıra', lab: (v) => v + '.' }, o), timed = (o) => Object.assign({ low: true, medal: LO(o.at), show: (v) => fmt(v), lab: sec }, o), score = (o) => Object.assign({ low: false, medal: HI(o.at), show: (v) => fmtNum(v) + (o.unit ? ' ' + o.unit : ''), lab: (v) => fmtNum(v) }, o);

  const LIST = [
    race({ id: 'donusum', name: 'DÖNÜŞÜM YARIŞI', form: 1, place: 'Şehir, boğaz ve dağ', info: '4 makine, 5 rakip', goal: 'Kapılardan geç, dönüş, ilk üçe gir', pay: 1.8, kind: 'mix', path: () => Relay.path(), race: { laps: 1, n: 5, lo: 0.76, hi: 0.92 } }),
    race({ id: 'yaris', name: 'ADA YARIŞI', form: 1, place: 'Kartal Adası', info: '1 tur, 7 rakip', goal: 'En arkadan başla, ilk üçe gir', pay: 1, kind: 'car', path: () => Terrain.main, race: { laps: 1, n: 7, lo: 0.72, hi: 0.868 } }),
    race({ id: 'buyuk', name: 'BÜYÜK ÖDÜL', form: 1, place: 'Kartal Adası', info: '3 tur, 11 rakip', goal: '3 turda ilk üçe gir', pay: 2.5, kind: 'car', path: () => Terrain.main, race: { laps: 3, n: 11, lo: 0.74, hi: 0.9 } }),
    race({ id: 'kural', name: 'KURALSIZ YARIŞ', form: 1, place: 'Kartal Adası', info: '1 tur, silahlar serbest', goal: 'Vur, savur, geç', pay: 1.2, kind: 'car', path: () => Terrain.main, race: { laps: 1, n: 9, lo: 0.76, hi: 0.905, arms: true } }),
    timed({ id: 'zaman', name: 'ZAMANA KARŞI', form: 1, place: 'Kartal Adası', info: '3 tur, hayaletine karşı', goal: 'En iyi turunu at', pay: 1, at: [174, 188, 216], kind: 'car', path: () => Terrain.main, race: { laps: 3, n: 0, solo: true } }),
    score({ id: 'kayma', name: 'KAYMA GÖSTERİSİ', form: 1, place: 'Kartal Adası yokuşu', info: '80 saniye', goal: 'Kır, gazda kal, puanı zincirle', pay: 1, at: [15000, 8000, 3000], unit: 'puan', limit: 80, begin: driftBegin, tick: driftTick }),
    timed({ id: 'kurye', name: 'ŞEHİR KURYESİ', form: 1, place: 'Şehir trafiği', info: '8 teslimat, sonuncusu adada', goal: 'Işık sütunlarına sırayla ulaş', pay: 1, at: [125, 160, 220], begin: courierBegin, tick: courierTick }),
    score({ id: 'kacis', name: 'KAÇIŞ', form: 1, place: 'Şehir caddeleri', info: '120 saniye, takipçilere karşı', goal: 'Yakalanma, peşindekilere kaza yaptır', pay: 1.2, at: [12000, 7000, 3000], unit: 'puan', limit: 120, begin: fleeBegin, tick: fleeTick, end: () => Chase.stop() }),
    race({ id: 'tekne', name: 'LODOS KUPASI', form: 4, place: 'Ada çevresi', info: '1 tur, 5 rakip', goal: 'Şamandıraların arasından geç', pay: 1.2, kind: 'boat', path: () => Race.seaPath(), race: { laps: 1, n: 5, lo: 0.74, hi: 0.885 } }),
    timed({ id: 'halka', name: 'HALKA SLALOMU', form: 0, place: 'Boğaz ve dağ', info: '26 halka', goal: 'Halkaların içinden uç', pay: 1.2, at: [120, 136, 170], begin: ringsBegin, tick: ringsTick }),
    timed({ id: 'savunma', name: 'HAVA SAVUNMA', form: 3, place: 'Asma köprü', info: '5 dalga', goal: 'Köprüyü sürüye karşı savun', pay: 1.3, soft: 0.4, at: [150, 210, 330], begin: () => wavesBegin(1820, 0, Math.PI / 2, Terrain.deckY(1820) + 1), tick: wavesTick, waves: [[5, 0], [7, 0], [8, 2], [10, 3], [12, 4]], kinds: ['drone', 'fighter'], unitN: 'HEDEF' }),
    timed({ id: 'zirh', name: 'ZIRHLI MEYDAN', form: 2, place: 'Şehir merkezi', info: '5 dalga', goal: 'Zırhlı birlikleri durdur', pay: 1.3, soft: 0.6, at: [210, 290, 420], begin: () => { const c = crossing(12, 12); wavesBegin(c.x, c.z, 0, 0.5); }, tick: wavesTick, waves: [[2], [3], [4], [5], [6]], kinds: ['armor'], unitN: 'ZIRHLI' }),
    timed({ id: 'duello', name: 'DEVLERİN DÜELLOSU', form: 6, place: 'Şehir merkezi', info: 'Robot, Çelik Dev’e karşı', goal: 'Çelik Dev’i devir', pay: 1.6, soft: 0.2, at: [75, 120, 210], begin: duelBegin, tick: duelTick, kinds: ['colossus'] }),
    score({ id: 'ejder', name: 'EJDER AVI', form: 7, place: 'Şehrin üstü', info: '100 saniye', goal: 'Göktekileri yak', pay: 1, soft: 0.6, at: [20, 13, 7], unit: 'hedef', limit: 100, begin: huntBegin, tick: huntTick, kinds: ['drone', 'balloon', 'fighter'] }),
    score({ id: 'kacirma', name: 'KAÇIRMA', form: 8, place: 'Şehir caddeleri', info: '100 saniye', goal: 'Araçları çekim ışınıyla yut (R)', pay: 1, at: [24, 15, 8], unit: 'araç', limit: 100, begin: abductBegin, tick: abductTick, kinds: ['abduct'] }),
    score({ id: 'derin', name: 'DERİN PUSU', form: 5, place: 'Boğaz', info: '150 saniye', goal: 'Hücumbotları torpidoyla batır', pay: 1.2, soft: 0.35, at: [12, 8, 4], unit: 'bot', limit: 150, begin: deepBegin, tick: deepTick, kinds: ['gunboat'] })
  ];
  const find = (id) => LIST.find(d => d.id === id);

  /* ---------------- yerleştirme ve işaretler ---------------- */
  function place(form, x, y, z, yaw, v) { const P = Player; P.pos.set(x, y, z); P.x = x; P.y = y; P.z = z; P.fx = -Math.sin(yaw); P.fz = -Math.cos(yaw); P.fy = 0; P.speed = v || 0; P.vx = P.fx * P.speed; P.vz = P.fz * P.speed; P.vy = 0; P.phase = form ? 'drive' : 'fly'; Forms.go(form, { force: true, quiet: true }); Forms.st.slow = 0; Forms.st.blend = 0; Forms.morph.t = 9; P.inv = Math.max(P.inv, 2.5); P.invHit = false; if (form) Forms.rig.reset(yaw); }
  const crossing = (i, j) => { const r = City.riverI; if (i === r || i === r + 1) i += 2; return { x: -CITY_HALF + i * CITY_PITCH, z: -CITY_HALF + j * CITY_PITCH }; };
  const FAKE = { id: 'etk', kinds: [], mark: false, text: () => '' };
  function marks(list) { const S = World.S; if (!S) return; if (!S.mission || S.mission.def !== FAKE) S.mission = { def: FAKE, need: 1, got: 0, flash: 0, marks: [], hq: null, reward: 0 }; S.mission.marks = list; }
  const targets = (kinds, n) => { const P = Player, l = World.ents.filter(e => e.alive && kinds.includes(e.kind)); l.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); return l.slice(0, n); };

  /* ---------------- akış ---------------- */
  function begin(id, fast) {
    const d = find(id); if (!d) return false; clear(); Object.assign(E, { on: true, def: d, phase: 'ready', t: 0, run: 0, score: 0, lamp: 0, wave: 0, left: d.limit || 0, chain: 0, chainT: 0, mult: 1, shown: 0, res: null, orb: 0, ring: 0, pen: 0, gasT: 0, fast: !!fast, gap: 0, sent: false }); World.quiet(); Input.hold = null; Input.override = null; document.body.classList.add('in-event'); document.body.classList.toggle('ev-race', !!d.race);
    if (d.race) {
      const o = Object.assign({ kind: d.kind, path: d.path(), cb: onRace }, d.race), w = (Save.data.ev || {})[d.id], ease = w && !w.m ? Math.min(0.06, w.n * 0.015) : 0; if (o.n) { o.lo -= ease; o.hi -= ease; } const g = Race.setup(o); place(d.form, g.x, (d.kind === 'boat' ? WATER_Y + 1 : g.y + 0.6), g.z, Math.atan2(-g.tx, -g.tz), 0); if (d.kind === 'boat') Race.gatesOn(); Input.hold = 'grid'; E.phase = fast ? 'lights' : 'intro'; E.wait = 0.5 + Math.random() * 0.8;
    } else d.begin(d);
    Player.cam = 0; Hud.reset(); Hud.banner(d.name, d.goal, 'info'); return true;
  }
  /* Oda yarışı: dizilişi, saati ve bitişi sprint.js yürütür */
  function room(d, o) {
    clear(); Object.assign(E, { on: true, def: d, phase: 'intro', t: 0, run: 0, score: 0, lamp: 0, wave: 0, left: 0, chain: 0, chainT: 0, mult: 1, shown: 0, res: null, orb: 0, ring: 0, pen: 0, gasT: 0, fast: false, gap: 0, sent: false }); World.quiet(); document.body.classList.add('in-event', 'ev-race');
    const g = Race.setup(o); place(d.form, g.x, d.kind === 'boat' ? WATER_Y + 1 : g.y + 0.6, g.z, Math.atan2(-g.tx, -g.tz), 0); if (d.kind === 'boat') Race.gatesOn(); Input.hold = 'grid'; Player.cam = 0; Hud.reset(); Hud.banner(d.name, d.goal, 'info');
  }
  function clear() {
    if (E.on) { Race.stop(); if (E.def && E.def.end) E.def.end(); } E.on = false; E.def = null; E.phase = ''; Input.safety = false; if (Player.inv > 100) Player.inv = 2; Input.hold = null; Input.override = null; if (rings) rings.visible = false; if (cols) cols.count = 0; const S = World.S; if (S && S.mission && S.mission.def === FAKE) S.mission = null; if (S) S.quiet = !!S.free; document.body.classList.remove('in-event', 'ev-race'); if (Sfx.rival) Sfx.rival(0);
  }
  function go() { E.phase = 'run'; E.t = 0; E.run = 0; Input.hold = null; Sfx.beep(true); Music.drop(); if (Race.R.on) { Race.R.run = true; if ((E.def.kind === 'car' || E.def.kind === 'mix') && !E.def.race.solo) { const g = E.gasT; if (g > 0 && g < 0.75 && Input.drive().gas > 0.5) { Car.v.addScaledVector(Car.F, 7); Player.fuel = Player.tank; Hud.banner('MÜKEMMEL KALKIŞ', '', 'good'); } else if (g > 2.6) Hud.banner('PATİNAJ', 'Gaza son ışıkta bas', 'warn'); } Car.S.gear = Math.max(1, Car.S.gear); } }
  /* savaş ve uçuş etkinliği bitince zaman yavaşlayıp durur, kamera makinenin çevresinde döner */
  const pace = () => (E.on && E.phase === 'done' && !Race.R.on ? Math.max(0.012, 1 - E.t * 1.1) : 1);
  function tick(dt, rt) {
    Input.safety = noArms() || Online.S.net > 0; if (!E.on) { roam(dt); return; } if (E.def.room) return; const d = E.def, P = Player; E.t += E.phase === 'done' ? rt : dt; if (E.phase === 'intro') { if (E.t > 5.2 || (E.t > 0.4 && (Input.take('event') || Input.any('fire')))) { E.phase = 'lights'; E.t = 0; Forms.camSave(); Forms.st.blend = 1; } Race.step(dt); return; }
    if (E.phase === 'lights') { const n = clamp(Math.floor(E.t / 0.72), 0, 5); if (n > E.lamp) { E.lamp = n; Sfx.beep(false); Pads.rumble(0.15, 0.3, 80); } E.gasT = Input.drive().gas > 0.5 ? E.gasT + dt : 0; if (E.lamp >= 5 && E.t > 3.6 + E.wait) go(); Race.step(dt); return; }
    if (E.phase === 'ready') { const n = 3 - Math.floor(E.t / 0.8); if (n !== E.shown && n > 0) { E.shown = n; Sfx.beep(false); } if (E.t >= 2.4) go(); if (d.tick) d.tick(0, d); if (Race.R.on) Race.step(dt); return; }
    if (E.phase === 'run') { E.run += dt; if (Race.R.on) Race.step(dt); if (d.limit) { const b = Math.ceil(E.left); E.left -= dt; if (E.left < 5 && Math.ceil(E.left) !== b && E.left > 0) Sfx.beep(false); } if (d.tick) d.tick(dt, d); if (E.phase === 'run' && d.limit && E.left <= 0) finish(Math.round(E.score), 'SÜRE DOLDU'); return; }
    if (E.phase === 'done') { if (Race.R.on) Race.step(dt); if (!E.sent && E.t > (d.race ? 2.6 : 1.5)) { E.sent = true; Game.eventEnd(E.res); } } void P;
  }
  function onRace(what, a, b) {
    const d = E.def; if (!d || E.phase === 'done') return; if (what === 'gate') { Sfx.gate2(); return; } if (what === 'miss') { Sfx.deny(); Hud.banner('ŞAMANDIRA DIŞI', '+3 saniye', 'warn'); return; } if (what === 'wreck') { Hud.popup(a.x, a.y + 3, a.z, a.name, 'SAVRULDU'); World.points(120); return; }
    if (what === 'finish') { const p = Race.R.me.pos; finish(p, p === 1 ? 'KAZANDIN' : p + '. OLDUN'); return; }
    if (what === 'lap') { if (d.race.solo) { const m = d.medal(a); Hud.banner(b ? 'EN İYİ TUR' : 'TUR', fmt(a) + (m ? ' · ' + ['', 'BRONZ', 'GÜMÜŞ', 'ALTIN'][m] : ''), b ? 'good' : 'info'); Sfx.mission(); E.score = Race.R.me.best; if (Race.R.me.laps.length >= d.race.laps) finish(Race.R.me.best, 'EN İYİ TURUN'); } else if (Race.R.me.lap < d.race.laps) { Hud.banner(Race.R.me.lap === d.race.laps - 1 ? 'SON TUR' : 'TUR ' + (Race.R.me.lap + 1), fmt(a), 'info'); Sfx.mission(); } }
  }
  /* val: derece/süre/puan; 0 = tamamlanamadı */
  function finish(val, title, fail) {
    const d = E.def; if (!d || E.phase === 'done') return; E.phase = 'done'; E.t = 0; E.orb = 0; const m = fail ? 0 : d.medal(val), D = Save.data, o = (D.ev && D.ev[d.id]) || { m: 0, b: 0, n: 0 }, rec = !fail && val > 0 && (!o.b || (d.low ? val < o.b : val > o.b)), up = m > o.m; const pay = Math.round([250, 1500, 3000, 6000][m] * d.pay * SECTORS[City.sectorIdx].mult * (up || !o.n ? 1 : rec ? 0.7 : 0.35) / 50) * 50;
    if (!D.ev) D.ev = {}; D.ev[d.id] = { m: Math.max(o.m, m), b: rec ? Math.round(val * 100) / 100 : o.b, n: o.n + 1 }; World.bonus(pay); Save.commit(true); Input.hold = null; Input.override = Race.R.on ? Race.auto : null; Player.cam = 0; Player.inv = 1e6; Player.invHit = false; Forms.outside(); Sfx.medal(m); if (m) Pads.rumble(0.6, 0.6, 300); if (Race.R.me && !Race.R.me.done && d.race && d.race.solo) Race.R.me.done = Race.R.t;
    const rows = d.race && Race.R.on && !d.race.solo ? Race.R.order.map((c, i) => ({ n: i + 1, name: c.name, hex: c.hex, me: !!c.me, t: c.done ? fmt(c.done) : '' })) : d.race && d.race.solo ? Race.R.me.laps.map((t, i) => ({ n: i + 1, name: 'Tur ' + (i + 1), hex: '#ffc914', me: t === Race.R.me.best, t: fmt(t) })) : null;
    E.res = { d, val, medal: m, rec, title, fail: !!fail, pay, rows, best: D.ev[d.id].b, tier: tier(d), prev: o.m }; Hud.banner(title, fail ? '' : d.show(val), m ? 'good' : 'info');
  }
  function dead() { if (!E.on || E.phase === 'done') return; if (E.def.room) { Sprint.quit(); return; } finish(E.def.low ? 0 : Math.round(E.score), 'MAKİNE YOK OLDU', E.def.low); }
  /* Kara aracı suya düştü: yarışta yola, öteki etkinliklerde en yakın kavşağa döner */
  function wet() { if (!E.on) return false; if (Race.R.on) { if (Race.R.kind === 'mix' && Relay.wet()) return true; Race.respawn(); return true; } const h = Forms.nearLand(Player.x, Player.z); if (!h) return false; place(Player.form, h.x, City.floorAt(h.x, h.z) + 0.6, h.z, h.yaw || 0, 0); if (E.def.limit) E.left -= 5; else E.run += 5; Hud.banner('SUDAN ÇIKARILDIN', '5 saniye ceza', 'warn'); Sfx.deny(); return true; }
  const soft = () => (E.on && E.def.soft) || 1;
  /* G: yarışta yola dön */
  function reset() { if (E.on && E.phase === 'run' && Race.R.on) Race.respawn(); else Sfx.deny(); }

  /* ---------------- kamera ---------------- */
  function cam(dt) {
    const c = Gfx.camera, P = Player; if (!E.on) return; if (E.phase === 'intro') {
      const b = Race.R.kind === 'boat', p = Race.R.path, s0 = p.s0 || 0, T = 5.2, k = clamp(E.t / T, 0, 1), me = Race.R.me.total; P.cam = 0; let s, d, h, s2, d2, h2; if (k < 0.62) { const u = k / 0.62, e = u * u * (3 - 2 * u); s = lerp(s0 + (b ? 40 : 16), me + (b ? 20 : 9), e); d = b ? 26 : lerp(-6.3, -5.6, u); h = b ? 5 : lerp(0.7, 1.5, u); s2 = s - (b ? 26 : 9); d2 = 0.6; h2 = b ? 1.5 : 0.7; } else { const u = (k - 0.62) / 0.38; s = me - (b ? 30 : 13) + u * 4; d = lerp(b ? -14 : -5, 0, u) + Race.R.me.d * u; h = lerp(b ? 16 : 7, b ? 6 : 2.6, u); s2 = me + 40; d2 = 0; h2 = 1; }
      Race.at(p, s, d, A); const y = b ? WATER_Y : A.y; c.position.set(A.x, y + h, A.z); Race.at(p, s2, d2, A); c.up.set(0, 1, 0); c.lookAt(A.x, (b ? WATER_Y : A.y) + h2, A.z); if (Math.abs(c.fov - 50) > 0.1) { c.fov = 50; c.updateProjectionMatrix(); } return;
    }
    if (E.phase === 'done' && P.alive) {
      E.orb += dt * 0.3; const F = P.form ? Forms.impl[P.form] : null, R = (F ? Math.max(8, (F.camD || 10) * 1.15) : 26), yaw = Math.atan2(-P.fx, -P.fz) + 2.6 + E.orb, x = P.x + Math.sin(yaw) * R, z = P.z + Math.cos(yaw) * R, g = Math.max(City.floorAt(x, z, P.y + 2), City.isLand(x, z, P.y) ? -99 : WATER_Y); const y = Math.max(P.y + R * 0.2, g + 0.8); c.position.set(x, y, z); c.up.set(0, 1, 0); c.lookAt(P.x, P.y + (F && F.tall ? 3 : 0.4), P.z); /* sonuç levhası solda: makine sağda kalsın */ if (Game.state === 'evend' && c.aspect > 1.2) c.rotateY(0.24); if (Math.abs(c.fov - 52) > 0.1) { c.fov = damp(c.fov, 52, 4, dt); c.updateProjectionMatrix(); }
    }
  }

  /* ---------------- kayma ---------------- */
  function driftBegin() { const p = Terrain.main; Race.setup({ kind: 'car', path: p, laps: 9, n: 0, solo: true, plain: true }); const m = Race.R.me; m.total = 5060 - p.len; m.s = 5060; m.i = Math.floor(5060 / p.st); m.lap = -1; m.d = 0; Race.at(p, 5060, 0, A); place(1, A.x, A.y + 0.6, A.z, Math.atan2(-A.tx, -A.tz), 0); Input.hold = 'grid'; }
  function driftTick(dt) {
    if (!dt) return; const S = Car.S, v = Player.speed, a = Math.abs(S.drift), on = a > 0.17 && v > 9 && S.ground > 2; if (on) { E.chain += Math.min(a, 1.1) * v * dt * 9 * (Math.abs(Race.R.me.d) > 5.6 ? 0.5 : 1); E.chainT = 1.0; E.mult = Math.min(5, 1 + Math.floor(E.chain / 900)); } else if (E.chain > 0) { E.chainT -= dt; if (E.chainT <= 0) bank(); } if (E.left - 0 < dt * 1.5 && E.chain > 0) bank();
  }
  function bank() { const p = Math.round(E.chain * E.mult / 10) * 10; E.chain = 0; E.mult = 1; if (p < 60) return; E.score += p; Hud.popup(Player.x, Player.y + 2.4, Player.z, '+' + fmtNum(p), 'KAYMA'); Sfx.gate2(); }
  function hit(v) { if (E.on && E.phase === 'run' && E.def.id === 'kayma' && E.chain > 60 && v > 3) { E.chain = 0; E.mult = 1; Hud.banner('ZİNCİR KOPTU', '', 'warn'); Sfx.deny(); } }

  /* ---------------- kurye ---------------- */
  let stops = [];
  function courierBegin() { stops = [[18, 17], [15, 17], [15, 13], [19, 13], [19, 8], [22, 8], [22, 12]].map(q => crossing(q[0], q[1])); const s = Terrain.main; stops.push({ x: s.x[0], z: s.z[0], y: s.y[0] }); for (const q of stops) if (q.y === undefined) q.y = 0; const c = crossing(18, 20); place(1, c.x + 1.8, 0.6, c.z, 0, 0); Input.hold = 'grid'; courierTick(0); }
  function courierTick(dt) {
    const q = stops[E.ring]; if (!q) return; marks([{ x: q.x, y: q.y + 12, z: q.z, alive: true, r: 6, K: { h: 0 } }]); columns(stops.slice(E.ring, E.ring + 2).map((s, i) => ({ x: s.x, y: s.y, z: s.z, r: 8, k: i ? 0.25 : 1 }))); if (!dt) return;
    if (Math.hypot(Player.x - q.x, Player.z - q.z) < 15) { E.ring++; Sfx.gate2(); Pads.rumble(0.3, 0.3, 120); Player.fuel = Math.min(Player.tank, Player.fuel + 1.2); if (E.ring >= stops.length) finish(E.run, 'TESLİMAT TAMAM'); else Hud.banner('TESLİM EDİLDİ', E.ring + '/' + stops.length, 'good'); }
  }

  /* ---------------- kaçış ---------------- */
  function fleeBegin() { const c = crossing(14, 10); place(1, c.x + 1.8, 0.6, c.z, 0, 0); Input.hold = 'grid'; Chase.start(1, true); Chase.S.cb = onChase; for (const s of [-1, 1]) Chase.add(c.x + s * 2.4, c.z + 32, 0, 0); }
  function fleeTick(dt) {
    if (!dt) return; const C = Chase.S, lv = Math.min(5, 1 + Math.floor(E.run / 24)); if (lv > C.lv) { C.lv = lv; Hud.banner('TAKİP SEVİYESİ ' + lv, lv > 3 ? 'Barikat kuruyorlar' : 'Yeni takipçiler geliyor', 'warn'); Sfx.threat(); }
    if (C.seen && Player.speed > 6) E.score += dt * (12 + 8 * lv) * (C.near < 45 ? 2 : 1);
  }
  function onChase(what, a) { if (!E.on || E.phase !== 'run') return; const lv = Chase.S.lv; if (what === 'bust') { finish(Math.round(E.score), 'YAKALANDIN'); return; } const p = what === 'down' ? 400 + 100 * lv : what === 'escape' ? 600 + 200 * lv : 60; E.score += p; if (what === 'down') Hud.popup(Player.x, Player.y + 3, Player.z, '+' + p, a ? 'DUVARA ÇAKTI' : 'SAF DIŞI'); }

  /* ---------------- halka slalomu ---------------- */
  const RW = [[1820, 62, 1050], [1745, 44, 640], [1822, 40, 260], [1820, 58, -10], [1850, 40, -420], [2010, 60, -860], [2360, 80, -1230], [2830, 95, -1395], [3330, 115, -1310], [3780, 165, -1080], [4130, 215, -720], [4330, 220, -250], [4310, 165, 230], [4090, 120, 660], [3660, 90, 1010], [3140, 100, 960], [2790, 165, 640], [2620, 215, 240], [2480, 185, -160], [2345, 100, -420], [2230, 55, -140], [2296, 40, 250], [2215, 34, 700], [1930, 36, 960], [1640, 46, 620], [1820, 60, 240]], RR = 17; let RL = null, rings = null, prev = null;
  function ringList() { if (RL) return RL; RL = RW.map(q => { const g = Terrain.top(q[0], q[2], 40); return { x: q[0], y: Math.max(q[1], g + 32), z: q[2] }; }); RL.forEach((q, i) => { const a = RL[Math.max(0, i - 1)], b = RL[Math.min(RL.length - 1, i + 1)], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz) || 1; q.nx = dx / l; q.ny = dy / l; q.nz = dz / l; }); return RL; }
  function ringsBegin() {
    const L = ringList(); if (!rings) { const g = new THREE.TorusGeometry(RR, 0.75, 12, 72); g.setAttribute('aGlow', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); rings = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ toneMapped: false, fog: true }), L.length); rings.setColorAt(0, _c.set(1, 1, 1)); rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage); rings.instanceColor.setUsage(THREE.DynamicDrawUsage); rings.frustumCulled = false; Gfx.scene.add(rings); }
    rings.visible = true; const a = L[0]; prev = null; place(0, a.x, a.y + 14, a.z + 640, 0, Save.stat('engine').cruise); ringsTick(0);
  }
  function ringsTick(dt) {
    const L = ringList(), P = Player, T = Gfx.time; for (let i = 0; i < L.length; i++) { const q = L[i], k = i - E.ring; _v.set(q.nx, q.ny, q.nz); _q.setFromUnitVectors(_a.set(0, 0, 1), _v); const s = k < 0 || k > 3 ? 0.0001 : k === 0 ? 1 + Math.sin(T * 5) * 0.03 : 1; _m.compose(_v.set(q.x, q.y, q.z), _q, _s.set(s, s, s)); rings.setMatrixAt(i, _m); if (k === 0) _c.setRGB(3.2, 1.9, 0.12); else _c.setRGB(0.9 / (k + 1), 1.0 / (k + 1), 1.05 / (k + 1)); rings.setColorAt(i, _c); } _s.set(1, 1, 1); rings.instanceMatrix.needsUpdate = true; rings.instanceColor.needsUpdate = true;
    const q = L[E.ring]; if (!q) return; marks([{ x: q.x, y: q.y, z: q.z, alive: true, r: RR * 1.3, K: { h: 0 } }]); if (!dt) { prev = null; return; }
    const d = (P.x - q.x) * q.nx + (P.y - q.y) * q.ny + (P.z - q.z) * q.nz; if (prev !== null && prev < 0 && d >= 0) { const f = -prev / Math.max(1e-6, d - prev), x = P.x - P.vx * dt * (1 - f), y = P.y - P.vy * dt * (1 - f), z = P.z - P.vz * dt * (1 - f), r = Math.sqrt(Math.max(0, (x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2)); if (r < RR + 2.5) { E.ring++; E.score = E.ring; Sfx.gate2(); Pads.rumble(0.25, 0.25, 90); Gfx.flash(q.x, q.y, q.z, 90, 0.25, 0xffc914); P.fuel = Math.min(P.tank, P.fuel + 0.35); next(); prev = null; return; } if (r < 260) { E.ring++; E.run += 3; E.pen++; Sfx.deny(); Hud.banner('HALKA KAÇTI', '+3 saniye', 'warn'); next(); prev = null; return; } } prev = d;
    function next() { if (E.ring >= L.length) finish(E.run, 'PARKUR TAMAM'); }
  }
  const _a = new THREE.Vector3();

  /* ---------------- dalgalar ---------------- */
  function wavesBegin(x, z, yaw, y) { place(E.def.form, x, y, z, yaw, 0); E.wave = 0; E.gap = 1.2; }
  function spawn(kind, lo, hi) { const P = Player; let e = null; if (kind === 'drone' || kind === 'fighter') { e = World.spawnAir(kind, lo + Math.random() * (hi - lo)); if (e) { e.aggro = 4000; e.y = clamp(e.y, 60, 220); } } else if (kind === 'armor') { const rx = -CITY_HALF + (City.riverI + 0.5) * CITY_PITCH; for (let i = 0; i < 9; i++) { e = World.spawnArmor(lo, hi); if (e && (e.x - rx) * (P.x - rx) < 0 && i < 8) { e.alive = false; e = null; } else break; } if (e) e.hunt = true; } else if (kind === 'balloon') e = World.spawnBalloon(lo, hi); else if (kind === 'gunboat') e = World.spawnGunboat(lo, hi); void P; return e; }
  function wavesTick(dt, d) {
    const n = targets(d.kinds, 99).length; marks(targets(d.kinds, 3)); E.count = n; if (!dt) return; if (n === 0) { E.gap -= dt; if (E.gap <= 0) { if (E.wave >= d.waves.length) { finish(E.run, 'SAVUNMA TUTTU'); return; } const w = d.waves[E.wave++]; w.forEach((c, i) => { for (let q = 0; q < c; q++) spawn(d.kinds[i], d.form === 2 ? 160 : 620, d.form === 2 ? 620 : 1150); }); E.gap = 2.2; Hud.banner('DALGA ' + E.wave + '/' + d.waves.length, w.reduce((a, b) => a + b, 0) + ' hedef yaklaşıyor', 'warn'); Sfx.threat(); Player.hp = Math.min(Player.maxHp, Player.hp + Player.maxHp * 0.3); } }
    for (const e of World.ents) if (e.alive && e.K.air && Math.hypot(e.x - Player.x, e.z - Player.z) > 1300) { e.wx = Player.x; e.wz = Player.z; e.wy = 130; e.t = 6; }
  }

  /* ---------------- düello, av, kaçırma, pusu ---------------- */
  function duelBegin() { const c = crossing(12, 12); place(6, c.x, 1, c.z, 0, 0); E.gap = 0; }
  function duelTick(dt, d) { const l = targets(d.kinds, 1); marks(l); if (!dt) { if (!l.length && !E.gap) { E.gap = 1; World.spawnColossus(); } return; } if (!l.length) finish(E.run, 'ÇELİK DEV DEVRİLDİ'); }
  function huntBegin() { const c = crossing(12, 13); place(7, c.x, 130, c.z, 0, 30); for (let i = 0; i < 9; i++) spawn('balloon', 140, 800); for (let i = 0; i < 5; i++) spawn('drone', 300, 700); }
  function huntTick(dt, d) { marks(targets(d.kinds, 3)); if (!dt) return; E.gap -= dt; if (E.gap <= 0) { E.gap = 0.5; if (World.count('balloon') < 9) spawn('balloon', 160, 700); if (World.count('drone') < 7) spawn('drone', 300, 700); } }
  function abductBegin() { const c = crossing(12, 13); place(8, c.x, 24, c.z, 0, 0); }
  function abductTick(dt) { if (!dt) return; E.gap -= dt; if (E.gap <= 0) { E.gap = 1; const l = []; if (Traffic.live) for (const c of Traffic.live) if (!c.dead && c.y < 3) l.push(c); const P = Player; l.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z)); marks(l.slice(0, 2).map(c => ({ x: c.x, y: 2, z: c.z, alive: true, r: 3, K: { h: 0 }, c }))); } const m = World.S.mission; if (m) for (const q of m.marks) if (q.c) { q.x = q.c.x; q.z = q.c.z; q.y = q.c.y + 2; if (q.c.dead || q.c.lift > 0) q.alive = false; } }
  function deepBegin() { place(5, 1850, WATER_Y - 9, 520, 0, 6); Sub.S.deep = 9; Sub.pos.y = WATER_Y - 9; E.gap = 0; for (let i = 0; i < 7; i++) spawn('gunboat', 240, 1100); }
  function deepTick(dt, d) { marks(targets(d.kinds, 3)); if (!dt) return; E.gap -= dt; if (E.gap <= 0) { E.gap = 2; if (World.count('gunboat') < 7) spawn('gunboat', 380, 1000); } }
  function kill(kind) { const d = E.def; if (!E.on || E.phase !== 'run' || !d.kinds || !d.kinds.includes(kind)) return; if (d.limit) { E.score += 1; Sfx.gate2(); } }

  /* ---------------- ışık sütunları ve haritadaki başlangıç işaretleri ---------------- */
  let cols = null, spots = null, roamT = 0;
  /* Uzaktan ince bir ışın görünür (uzaklaştıkça kalınlaşır), yanına gelince yerde parlayan bir halka kalır. Yükseklik ölçeği 5 m'den küçük örnek halkadır */
  function columns(list) {
    if (!cols) { const g = new THREE.CylinderGeometry(1, 1, 1, 48, 1, true); g.translate(0, 0.5, 0); cols = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying float vH, vD, vK, vA; varying vec3 vC, vN, vV; void main() { vec3 c = instanceMatrix[3].xyz; float hy = instanceMatrix[1][1], d = distance(cameraPosition.xz, c.xz); vK = step(hy, 5.0); float r = mix(clamp(d * 0.0042, 0.55, 7.0), instanceMatrix[0][0], vK); vH = position.y; vC = instanceColor; vA = atan(position.z, position.x); vec3 w = c + vec3(position.x * r, position.y * hy, position.z * r); vN = vec3(position.x, 0.0, position.z); vV = cameraPosition - w; vD = d; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: 'varying float vH, vD, vK, vA; varying vec3 vC, vN, vV; uniform float uT; void main() { float e = abs(dot(normalize(vN.xz), normalize(vV.xz))), up = clamp(1.0 - vH, 0.0, 1.0); float beam = pow(e, 2.2) * pow(up, 1.5) * (0.82 + 0.18 * sin(vH * 46.0 - uT * 3.0)) * smoothstep(9.0, 60.0, vD) * 0.62; float ring = (pow(up, 2.2) * 0.55 + smoothstep(0.075, 0.0, vH) * 1.1) * (0.72 + 0.28 * smoothstep(-0.2, 0.2, sin(vA * 12.0 + uT * 1.6))) * smoothstep(520.0, 180.0, vD); gl_FragColor = vec4(vC * mix(beam, ring, vK) * smoothstep(3200.0, 1500.0, vD), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), 48); cols.setColorAt(0, _c.set(1, 1, 1)); cols.frustumCulled = false; cols.renderOrder = 19; Gfx.scene.add(cols); }
    cols.material.uniforms.uT.value = Gfx.time; let n = 0; const put = (s, r, h, k) => { _m.compose(_v.set(s.x, s.y + 0.05, s.z), _q.set(0, 0, 0, 1), _s.set(r, h, r)); cols.setMatrixAt(n, _m); cols.setColorAt(n++, _c.setRGB(1.5 * k, 0.92 * k, 0.1 * k)); };
    for (const s of list) { if (n > 46) break; put(s, s.r, (s.h || 70) * 1.15, s.k); put(s, s.r, 1.5, s.k); } cols.count = n; _s.set(1, 1, 1); cols.instanceMatrix.needsUpdate = true; cols.instanceColor.needsUpdate = true;
  }
  /* Aynı yerdeki etkinlikler tek işarette toplanır; sütuna girince Enter penceredeki listeyi açar */
  function spotList() {
    if (spots) return spots; const m = Terrain.main, at = (s, d) => { Race.at(m, s, d, A); return { x: A.x, y: A.y, z: A.z }; }, L = ringList(), g = (id, p, r) => ({ ids: id, x: p.x, y: p.y, z: p.z, r: r || 9 }), c = (i, j) => { const q = crossing(i, j); return { x: q.x, y: 0, z: q.z }; };
    const sp = Race.at(Race.seaPath(), 0, 0, {}); spots = [g(['yaris', 'buyuk', 'kural', 'zaman'], at(-20, 0)), g(['kayma'], at(5060, 0)), g(['donusum'], { x: 840, y: 0, z: 690 }), g(['kurye'], c(18, 20)), g(['kacis'], c(14, 10)), g(['tekne'], { x: sp.x, y: WATER_Y, z: sp.z }, 16), g(['halka'], { x: L[0].x, y: WATER_Y, z: L[0].z + 500 }, 40), g(['savunma'], { x: 1820, y: Terrain.deckY(1820), z: 0 }), g(['zirh', 'duello'], c(12, 12)), g(['ejder', 'kacirma'], c(12, 14)), g(['derin'], { x: 1850, y: WATER_Y, z: 640 }, 16)]; return spots;
  }
  function roam(dt) {
    if (Game.state !== 'play' || !Terrain.main || Online.on || Polis.role()) { if (cols) cols.count = 0; E.near = null; return; } roamT -= dt; const P = Player, L = spotList(); if (roamT <= 0) { roamT = 0.12; E.near = null; for (const s of L) { const d = Math.hypot(s.x - P.x, s.z - P.z), high = s.ids[0] === 'halka' ? 400 : 26; if (d < s.r + (P.form === 0 || P.form > 6 ? 60 : 7) && P.y - s.y < (P.form === 0 || P.form > 6 ? 160 : high)) E.near = s; } }
    columns(L.filter(s => Math.hypot(s.x - P.x, s.z - P.z) < 3200).map(s => ({ x: s.x, y: s.y, z: s.z, r: s.r, h: 120, k: E.near === s ? 1.3 : 0.75 }))); if (E.near && Input.take('event')) { if (E.near.ids.length === 1) Game.event(E.near.ids[0]); else Game.pickEvent(E.near.ids); } else Input.take('event');
  }

  /* ---------------- göstergeler ---------------- */
  const text = () => { const d = E.def; if (!d) return ''; if (d.id === 'kurye') return 'Teslimat noktasına sür'; if (d.id === 'halka') return 'Sarı halkadan geç'; if (d.waves) return E.count ? 'Kalan ' + (d.unitN === 'ZIRHLI' ? 'zırhlı' : 'hedef') + ': ' + E.count : 'Dalga bekleniyor'; return d.goal; };
  const count = () => { const d = E.def; if (!d) return ''; if (d.id === 'kurye') return E.ring + '/' + stops.length; if (d.id === 'halka') return E.ring + '/' + RW.length; if (d.waves) return Math.max(1, E.wave) + '/' + d.waves.length; return ''; };
  const lamp = (K, on) => K.sprite('isik' + (on ? 1 : 0), 46, 46, (g) => { g.beginPath(); g.arc(0, 0, 18, 0, TAU); g.fillStyle = on ? '#ff3a22' : '#2a1210'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0b0c0d'; g.stroke(); if (on) { const r = g.createRadialGradient(-4, -5, 1, 0, 0, 18); r.addColorStop(0, 'rgba(255,240,220,.95)'); r.addColorStop(0.5, 'rgba(255,120,80,.4)'); r.addColorStop(1, 'rgba(255,40,20,0)'); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 17, 0, TAU); g.fill(); } });
  function hud(K, small) {
    if (!E.on) { if (E.near && !Input.touch) { const n = E.near.ids.length > 1 ? 'ETKİNLİK SEÇ' : find(E.near.ids[0]).name, y = K.H * 0.33; K.rect(K.W / 2 - 150, y - 17, 300, 34, 'rgba(8,10,12,.72)'); K.txt('ENTER · ' + n, K.W / 2, y + 1, K.COL.yellow, K.F_HEAD); } return; }
    const W = K.W, H = K.H, d = E.def, Y = K.COL.yellow, L = K.COL.line, ty = W < 600 ? 42 : 0; if (E.phase === 'intro') return;
    if (E.phase === 'lights' || (E.phase === 'run' && d.race && E.run < 1.1)) { const y = H * (ty ? 0.31 : 0.24), on = E.phase === 'lights'; if (K.h3) Hud3D.lamps(W / 2, y, on ? E.lamp : 0); else K.rect(W / 2 - 128, y - 30, 256, 60, 'rgba(8,10,12,.82)'); if (!K.h3) for (let i = 0; i < 5; i++) K.stamp(lamp(K, on && i < E.lamp), W / 2 - 100 + i * 50, y); if (!on) K.txt('BAŞLA', W / 2, y + 58, Y, K.F_SPD2 ); }
    if (E.phase === 'ready') { K.txt(String(Math.max(1, 3 - Math.floor(E.t / 0.8))), W / 2, H * 0.27, Y, K.F_SPD); }
    if (Race.R.on && !Race.R.plain) { if (E.phase !== 'done' || d.room) Race.hud(K, small); return; }
    const tm = d.limit ? Math.max(0, E.left) : E.run; K.rect(W / 2 - 74, 12 + ty, 148, 36, 'rgba(8,10,12,.62)'); K.clock(fmt(tm), W / 2, 31 + ty, d.limit && E.left < 10 ? K.COL.red : Y, K.F_BIG, 14.4);
    if (d.limit) { K.txt(fmtNum(E.score), W - 22, 40, Y, K.F_SPD2, 'right'); K.txt(d.unit.toLocaleUpperCase('tr'), W - 22, 66, L, K.F_TXT, 'right'); const a = d.at, nx = E.score < a[2] ? ['BRONZ', a[2]] : E.score < a[1] ? ['GÜMÜŞ', a[1]] : E.score < a[0] ? ['ALTIN', a[0]] : null; K.txt(nx ? nx[0] + ' ' + fmtNum(nx[1]) : 'ALTIN TAMAM', W - 22, 84, L, K.F_TXT, 'right'); }
    else { const a = d.at, nx = E.run <= a[0] ? ['ALTIN', a[0]] : E.run <= a[1] ? ['GÜMÜŞ', a[1]] : E.run <= a[2] ? ['BRONZ', a[2]] : null; K.txt(nx ? nx[0] + ' İÇİN ' + sec(nx[1]) : 'MADALYA SÜRESİ GEÇTİ', W / 2, 60 + ty, L, K.F_TXT); }
    if (d.id === 'kayma' && E.chain > 40) { const y = H * 0.3; K.txt(fmtNum(Math.round(E.chain / 10) * 10) + (E.mult > 1 ? ' ×' + E.mult : ''), W / 2, y, Y, K.F_SPD2); const w = 160 * clamp(E.chainT, 0, 1); K.rect(W / 2 - 80, y + 22, 160, 4, 'rgba(0,0,0,.6)'); K.rect(W / 2 - 80, y + 22, w, 4, Y); if (Race.R.wrong > 1.2) K.txt('TERS YÖNDESİN', W / 2, y + 46, K.COL.red, K.F_WARN); }
  }
  /* haritadaki etkinlik noktaları (radar) */
  const dots = () => (E.on || Online.on || !spots ? [] : spots);

  /* ---------------- pencere ve sonuç ekranı ---------------- */
  const el = (id) => document.getElementById(id), MN = ['yok', 'bronz', 'gümüş', 'altın'];
  function medals() { const D = Save.data.ev || {}; let n = 0; for (const d of LIST) n += (D[d.id] && D[d.id].m) || 0; return n; }
  let only = null;
  function render() {
    const D = Save.data.ev || {}; el('evSum').textContent = medals() + '/' + LIST.length * 3 + ' yıldız'; let h = ''; for (const d of LIST) { if (only && !only.includes(d.id)) continue; const o = D[d.id] || { m: 0, b: 0 }; const ic = (i) => '<svg viewBox="0 0 48 20" data-pic="' + i + '" aria-hidden="true"><path fill-rule="evenodd" d="' + Garage.ICON[Forms.LIST[i].id] + '"/></svg>', mix = d.kind === 'mix'; h += '<button type="button" class="ev' + (mix ? ' wide' : '') + '" id="ev-' + d.id + '" data-id="' + d.id + '">' + (mix ? '<span class="ev-mix">' + [1, 4, 5, 0].map(ic).join('') + '</span>' : ic(d.form)) + '<span class="ev-main"><b>' + d.name + (mix && !o.b ? '<em>YENİ</em>' : '') + '</b><span>' + d.place + ' · ' + d.info + '</span><small>' + tier(d) + '</small></span><span class="ev-best"><i class="md m' + o.m + '" role="img" aria-label="Madalya: ' + MN[o.m] + '"></i><span class="num">' + (o.b ? d.show(o.b) : '—') + '</span></span></button>'; } el('evList').innerHTML = h; Vitrin.fill(el('evList'));
    el('evAll').hidden = !only;
  }
  function pick(ids) { only = ids || null; render(); }
  function showEnd(r) {
    const d = r.d; Hud3D.award(r.medal, r.rec && !!r.val, d.name); el('evTitle').textContent = r.title; el('evName').textContent = d.name + ' · ' + d.place; el('evMedal').className = 'md big m' + r.medal; el('evMedalT').textContent = r.medal ? ['', 'BRONZ MADALYA', 'GÜMÜŞ MADALYA', 'ALTIN MADALYA'][r.medal] : 'MADALYA YOK'; el('evVal').textContent = r.fail || !r.val ? '—' : d.show(r.val); el('evRec').textContent = r.rec ? 'YENİ REKOR' : r.best ? 'Rekorun ' + d.show(r.best) : ''; el('evRec').classList.toggle('on', r.rec); el('evPay').textContent = '+' + fmtNum(r.pay) + ' puan'; el('evTier').textContent = r.tier;
    let h = ''; if (r.rows) for (const q of r.rows) h += '<li class="' + (q.me ? 'me' : '') + '"><span class="num">' + q.n + '</span><i style="background:' + q.hex + '"></i><b>' + q.name + '</b><span class="num">' + q.t + '</span></li>'; el('evRows').innerHTML = h; el('evRows').hidden = !r.rows;
  }
  function init() {
    el('evList').addEventListener('click', (e) => { const b = e.target.closest('.ev'); if (b) Game.event(b.dataset.id); }); el('evAll').addEventListener('click', () => { Sfx.ui(); pick(null); const f = el('evList').querySelector('.ev'); if (f) f.focus(); });
  }
  /* silahın hiç kullanılmadığı etkinlik: silah levhaları gizlenir */
  const calm = () => E.on && ((E.def.form === 1 || !!E.def.race) && !(E.def.race && E.def.race.arms));
  const noArms = () => E.on && (E.phase !== 'run' || ((E.def.form === 1 || E.def.race) && !(E.def.race && E.def.race.arms))), noDamage = () => E.on && (!!E.def.race || E.def.form === 1 || E.def.id === 'kacirma' || E.phase !== 'run');
  const beams = (v) => { if (cols) cols.visible = v; };
  return { room, go, onRace, marks, beams, pace, E, LIST, MN, find, begin, clear, tick, cam, hud, hit, kill, dead, reset, text, count, dots, medals, render, pick, showEnd, init, calm, noArms, noDamage, wet, soft, ringList, spotList, tier, finish, get prompt() { return Online.on ? Sprint.prompt : !E.on && E.near ? (E.near.ids.length > 1 ? 'ETKİNLİK SEÇ' : find(E.near.ids[0]).name) : ''; }, get on() { return E.on; }, get frozen() { return E.on && E.phase === 'done' && !Race.R.on; }, get race() { return E.on && Race.R.on; } };
})();
