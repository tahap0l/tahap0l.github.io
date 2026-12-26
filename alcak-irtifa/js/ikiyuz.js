'use strict';
/* ŞAFAK / ZİFİR: tek beden, iki yüz. Aydınlıkta avuçlarından ışın tutar, küçük güneşler fırlatır, halesinin ışınlarını mızrak gibi yollar, yıkılan binaları yeniden kurar.
   Karanlıkta cam kıymıkları saçar, kara delik açar, gölgeden gölgeye geçer, gökte güneşi tutar. Görünümü safak.js'te, uçuşu ucus.js'te, ışık küreleri kure.js'te */

const Ikiyuz = (() => {
  const I = Insan, H = Hareket, P0 = H.P, { B, K, N } = I, { line, ring, front, YER, UCAR, KON, BH } = Ucus, V = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), YUP = V(0, 1, 0), rnd = (a, b) => a + Math.random() * (b - a);
  const _v = V(), _w = V(), _a = V(), _b = V(), _q = new THREE.Quaternion(), T2 = new Float32Array(N), RN = new Float32Array(N);
  /* yapılan iş: ışın, güneş toplama, güneş fırlatma, mızrak, doğuş, kıymık, kara delik, tutulma, yüz değiştirme */
  const ISIN = 1, TOPLA = 2, FIRLAT = 3, MIZRAK = 4, DOGUS = 5, KIYMIK = 6, KDELIK = 7, TUTULMA = 8, DONUS = 9;

  /* ---------------- duruşlar ---------------- */
  const D = {
    asil: I.pose({ r: [0.0, 0.08, 0], b: [-0.08, -0.05, 0], h: [0.06, 0, 0], a: [0.27, -0.43, 0.07], e: [0.5, 0, -0.9], w: [-0.2, 0.75, 0], c: [0.16, 0.1], fL: [0.03, -0.81, 0.03], fR: [0.02, -0.64, 0.17], nL: [-0.85, 0.08], nR: [-0.65, 0.08] }),
    karan: I.pose({ r: [0.18, 0, 0], b: [0.28, 0.05, 0], h: [-0.34, 0, 0.07], aL: [0.41, -0.27, 0.12], aR: [0.43, -0.22, 0.02], e: [0.7, 0.1, -0.8], w: [0.3, -0.3, 0], c: [0.44, 0.25], fL: [0.1, -0.68, 0.12], fR: [0.08, -0.52, -0.3], nL: [-0.6, 0.1], nR: [-0.95, 0.1] }),
    ucL: I.pose({ b: [-0.16, 0, 0], h: [-0.62, 0, 0], a: [0.22, -0.45, -0.16], e: [0.6, 0, -1], w: [-0.1, 0.3, 0], c: [0.14, 0.12], fL: [0.02, -0.832, -0.05], fR: [0.02, -0.8, -0.14], n: [-1.0, 0.03] }),
    ucD: I.pose({ b: [-0.1, 0.22, 0], h: [-0.6, -0.12, 0], aL: [0.32, -0.38, -0.2], aR: [0.12, 0.46, 0.2], eL: [0.6, 0, -1], eR: [1, 0, -0.2], cL: [0.42, 0.3], cR: [0.46, 0.3], fL: [0.06, -0.78, -0.12], fR: [0.05, -0.6, -0.36], n: [-1.0, 0.05] }),
    topla: I.pose({ r: [-0.04, 0, 0], b: [-0.2, 0, 0], h: [-0.32, 0, 0], a: [0.17, 0.47, 0.1], e: [1, 0, 0.1], w: [-0.65, 0, 0], c: [0.06, 0.05], fL: [0.03, -0.82, 0.0], fR: [0.03, -0.66, 0.1], n: [-0.85, 0.05] }),
    firlat: I.pose({ r: [0.34, 0, 0], b: [0.4, 0, 0], h: [-0.4, 0, 0], a: [0.08, 0.06, 0.5], e: [1, -0.4, 0], w: [-0.7, 0, 0], c: [0.04, 0.04], fL: [0.05, -0.8, -0.1], fR: [0.05, -0.6, -0.36], n: [-0.95, 0.05] }),
    mizrak: I.pose({ r: [0.05, -0.3, 0], b: [0.06, -0.3, 0], h: [0, 0.4, 0], aL: [0.36, -0.34, -0.12], aR: [0.12, 0.1, 0.48], e: [0.8, -0.5, -0.4], c: [0.1, 0.1], fL: [0.04, -0.8, 0.08], fR: [0.04, -0.7, -0.2], n: [-0.8, 0.06] }),
    dogus: I.pose({ r: [-0.08, 0, 0], b: [-0.32, 0, 0], h: [-0.4, 0, 0], a: [0.48, 0.2, -0.03], e: [0.2, -0.9, -0.3], w: [-0.3, 0.9, 0], c: [0.02, 0.0], fL: [0.03, -0.825, -0.02], fR: [0.03, -0.74, -0.22], n: [-0.95, 0.05] }),
    kdelik: I.pose({ r: [0.12, -0.35, 0], b: [0.16, -0.3, 0], h: [-0.1, 0.5, 0], aL: [0.3, -0.4, -0.2], aR: [0.1, 0.08, 0.5], e: [0.8, -0.5, -0.5], cL: [0.6, 0.4], cR: [0.3, 0.2], fL: [0.08, -0.72, 0.12], fR: [0.07, -0.6, -0.3], n: [-0.8, 0.08] }),
    tutulma: I.pose({ r: [-0.05, 0, 0], b: [-0.3, 0, 0], h: [-0.6, 0, 0], a: [0.3, 0.42, -0.05], e: [1, -0.2, -0.1], w: [-0.2, 0.4, 0], c: [0.4, 0.2], fL: [0.05, -0.8, 0.02], fR: [0.06, -0.6, 0.12], n: [-0.9, 0.06] }),
    donus: I.pose({ r: [0.1, 0, 0], b: [0.4, 0, 0], h: [0.5, 0, 0], a: [-0.04, -0.12, 0.3], e: [1, -0.6, -0.1], c: [0.6, 0.4], fL: [0.05, -0.62, 0.26], fR: [0.05, -0.5, 0.2], n: [-0.7, 0.05] })
  }, ACT = [null, null, D.topla, D.firlat, D.mizrak, D.dogus, null, D.kdelik, D.tutulma, D.donus];
  /* Yalnız üst gövde: yerdeyken bacaklar yürümeye devam eder */
  const UST = [6, 7, 8, 9, 10, 11]; for (const a of K.A) for (let j = 0; j < 11; j++) UST.push(a + j); const ust = (p, src, k) => { for (const i of UST) p[i] += (src[i] - p[i]) * k; };
  const AVUC = { e: [0.85, -0.6, -0.1], w: [-1.05, 0, 0], c: 0.02, t: 0.05 }, PENCE = { e: [0.8, -0.6, -0.4], w: [-0.3, 0, 0], c: 0.42, t: 0.2 }, ISARET = { e: [0.7, -0.7, -0.4], w: [-0.2, 0, 0], c: 0.12, t: 0.1 };

  /* ---------------- beden: oyuncunun ve öteki oyuncuların ---------------- */
  let geo = null; const fine = () => (Titre.tel ? 1.5 : 1.2), shape = () => geo || (geo = Safak.skin(fine())), prep = (ms) => !!geo || Safak.prep(fine(), ms);
  class Kisi extends Ucus.Beden {
    constructor(root, suit) { super(root, { key: 'sz', code: Safak.CODE, lib: Safak.LIB, L: Safak.unis(suit || 0), plain: true, shape, ex: Safak.EX, cloth: Safak.CLOTH, caps: Safak.CAPS }); this.suit = suit || 0; this.cw = [0, 0]; this.co = [AVUC, AVUC]; this.pulse = 0; this.dm = 0; }
    wear(i) { this.suit = i; const c = Safak.cols(i); for (let k = 0; k < 6; k++) this.L['uKo' + k].value.fromArray(c[k]); }
    /* s: { m durum, x y z, vx vy vz, q, ph, act iş, el atan el, fr karanlığın cephesi, dmg, ry ışın sayısı, pw güç, ax ay az, ld, dy, le, bo atılış, far, in } */
    draw(s, dt) {
      const an = this.an, T = an.tar, R = this.root, far = s.far || 0, sp = Math.hypot(s.vx, s.vy, s.vz), hs = Math.hypot(s.vx, s.vz), t = this.t += dt, dk = s.fr > 0.5, act = s.act || 0, A = ACT[act]; _v.copy(YUP).applyQuaternion(s.q); const pn = s.m === UCAR ? smoothstep(0.12, 0.85, 1 - _v.y) : 0; this.pn = pn;
      if (s.m === YER) { T2.set(P0.idle); H.breathe(T2, t, 1); if (dk) ust(T2, D.karan, 0.7); const k = smoothstep(0.12, 1.1, hs); if (k > 0) { H.run(RN, s.ph, Math.max(hs, 0.9), s.le || 0); I.mix(T, T2, RN, k); } else T.set(T2); if (A) ust(T, A, 1); an.to(200 + act * 2 + (dk ? 1 : 0), an.key === 100 ? 0.36 : 0.22); }
      else if (s.m === KON) { T.set(s.ld ? P0.hero : P0.squat); an.to(100, s.ld ? 0.09 : 0.1); }
      else { I.mix(T, dk ? D.karan : D.asil, dk ? D.ucD : D.ucL, pn); H.breathe(T, t, 0.8 * (1 - pn)); H.flutter(T, t, clamp(sp / 90, 0.04, 0.6)); if (A) { if (pn < 0.35) I.mix(T, T, A, 1); else ust(T, A, 1); } an.to(300 + act * 2 + (dk ? 1 : 0), act === FIRLAT ? 0.11 : act === DONUS ? 0.2 : 0.34); }
      const p = an.blend(dt), bob = s.m === UCAR ? 0.05 * Math.sin(t * 1.25) * (1 - pn) : 0; R.quaternion.copy(s.q); R.position.set(s.x - _v.x * BH, s.y - _v.y * BH + (s.dy || 0) + bob, s.z - _v.z * BH);
      /* nişana uzanan eller; içerden bakışta kameranın önünde durur */
      for (let i = 0; i < 2; i++) { const w = act === ISIN ? 1 : act === KIYMIK ? (i === s.el ? 1 : 0.4) : (act === KDELIK || act === MIZRAK) && i ? 1 : 0, o = act === ISIN ? AVUC : act === KIYMIK || act === KDELIK ? PENCE : ISARET; if (w) this.co[i] = o; const c = this.cw[i] = damp(this.cw[i], w, w > this.cw[i] ? 20 : 8, dt); if (c > 0.01) { if (s.in) front(this, i, act === KIYMIK && i !== s.el ? -0.5 : -0.24, -0.95); else { this.dx = s.ax; this.dy = s.ay; this.dz = s.az; } H.reach(p, this.rig, s.q, i, this.dx, this.dy, this.dz, act === KIYMIK && i !== s.el ? 0.36 : 0.5, c, this.co[i]); } }
      if (s.in) for (let i = 0; i < 2; i++) { const w = (1 - this.cw[i]) * (act === TOPLA || act === DOGUS || act === TUTULMA ? 0.9 : 0.75 * pn); this.iw[i] = damp(this.iw[i], w, 7, dt); if (this.iw[i] > 0.02) { front(this, i, act === TOPLA || act === TUTULMA ? 0.42 : act === DOGUS ? 0.05 : -0.36, -0.9); H.reach(p, this.rig, s.q, i, this.dx, this.dy, this.dz, 0.46, this.iw[i], act ? AVUC : PENCE); } }
      this.pulse = damp(this.pulse, 0, 5, dt); this.rig.ex[0].a += dt * (0.22 + 5 * this.pulse + (act === DOGUS ? 6 : 0)); this.rig.solve(p); R.updateMatrixWorld(true);
      const L = this.L, n = Sky.st.night; L.uKs.value.set(lerp(1.15, 0.85, n) * (0.95 + 0.05 * Math.sin(t * 2.1)), t % 1000, this.pulse, s.in ? 1 : 0); L.uSa.value.set(s.fr, s.dmg || 0, s.ry === undefined ? 12 : s.ry, s.pw || 0); L.uLite.value.set(1, 1, 0, 0);
      s.yer = s.m !== UCAR; this.bez(s, dt); if (far < 700 && dt > 0) this.iziyle(s, dt, dk, sp, far);
    }
    /* Aydınlığın ardında iki ışık şeridi, karanlığın ardında duman ve kıymık kalır */
    iziyle(s, dt, dk, sp, far) {
      const c = Safak.glow(this.suit, dk), k = s.bo ? 1 : 0.45 * smoothstep(34, 70, sp); if (!s.in) this.serit(dt, s.m === UCAR ? k * (dk ? 0.55 : 1) : 0, c, far, lerp(6, 4, Sky.st.night)); if (s.in || far > 260) return;
      this.dm += dt * (dk ? 14 + 46 * k : 7 + 26 * k); while (this.dm > 1) { this.dm--; const b = this.rig.b[Math.random() < 0.5 ? B.chest : B.hip], q = _w.copy(b.position).applyMatrix4(this.rig.g.matrixWorld), a = Math.random() * TAU, r = 0.25 + 0.2 * Math.random(), x = q.x + Math.cos(a) * r, y = q.y + rnd(-0.3, 0.3), z = q.z + Math.sin(a) * r; if (dk) { Gfx.smoke.emit(x, y, z, s.vx * 0.12 + rnd(-0.5, 0.5), rnd(0.2, 1.1) + s.vy * 0.12, s.vz * 0.12 + rnd(-0.5, 0.5), rnd(0.5, 0.95), 0.12 + 0.2 * k, rnd(0.45, 0.8) + 0.9 * k, 0.012 + c.r * 0.02, 0.01 + c.g * 0.02, 0.016 + c.b * 0.02, 0.42, 1.2, 0.5); if (Math.random() < 0.22) Gfx.fire.emit(x, y, z, s.vx * 0.2 + rnd(-1, 1), rnd(0, 2), s.vz * 0.2 + rnd(-1, 1), rnd(0.3, 0.7), 0.05, 0.01, c.r * 7, c.g * 7, c.b * 7, 1, 1, 0); } else Gfx.fire.emit(x, y, z, s.vx * 0.25 + rnd(-0.4, 0.4), rnd(0.3, 1.2) + s.vy * 0.25, s.vz * 0.25 + rnd(-0.4, 0.4), rnd(0.4, 0.9), 0.035 + 0.05 * k, 0.008, c.r * 6, c.g * 6, c.b * 6, 0.9, 0.8, 0); }
    }
  }

  /* ---------------- oyuncu ---------------- */
  const Y = { side: 0, fr: -0.1, cd: 0, mt: 0.3, pw: 0, sun: 0, sunOn: false, c: [[0, 0], [0, 0, 0]], ry: 12, act: 0, at: 0, aw: 0, el: 1, bk: 0, bh: 0, ecl: 0, et: 0, sc: 0, sx: 0, sy: 0, sz: 0, hd: 0 }, SUR = [3, 24], SURD = [11, 1.25, 30];
  let me = null, ins = false, rim = 0; const suns = [], spears = [], wait = [], doms = [], holes = [], slash = [], ARK = [null, null], OP = { VN: 36, VB: 122, VK: 19, slow: 0, arms, me: () => me, glow: () => col(), onLand: () => { me.pulse = 1; } }, uc = Ucus.make(OP), { S, pos, vel, q } = uc, st = { q };
  const col = (d) => Safak.glow(me ? me.suit : 0, d === undefined ? Y.fr > 0.5 : d), gun = () => Save.stat('gun').dmg, kuv = () => (Y.pw > 0 ? 1.5 : 1) * (Y.side ? 1.15 : 1);
  /* Patlamanın üç rengi: Fx.nova diziye bağlı bir önbellek tutar, bu yüzden renk değişene kadar aynı dizi kullanılır */
  function ark(d) { const s = me ? me.suit : 0, a = ARK[d]; if (a && a.s === s) return a; const c = Safak.glow(s, !!d), m = Math.max(c.r, c.g, c.b, 0.01), A = [c.r / m, c.g / m, c.b / m], L = d ? [A, A.map(v => v * 0.35 + 0.02), A.map(v => 0.5 + 0.5 * v)] : [A, A.map((v, i) => Math.min(1, v * 0.7 + [0.3, 0.22, 0.12][i])), [1, 0.95, 0.86]]; L.s = s; return (ARK[d] = L); }
  const hex = (d) => { const c = col(d), m = Math.max(c.r, c.g, c.b, 0.01); return (Math.round(255 * Math.min(1, c.r / m)) << 16) | (Math.round(255 * Math.min(1, c.g / m)) << 8) | Math.round(255 * Math.min(1, c.b / m)); };
  /* Çevreyi aydınlatan ışık daha solgun: doygun renk gri yolu boyuyordu */
  const hexL = (d) => { const h = hex(d), k = d ? 0.25 : 0.5, f = (v) => Math.round(v + (255 - v) * k); return (f(h >> 16) << 16) | (f((h >> 8) & 255) << 8) | f(h & 255); };
  /* Eldeki ışığın çıkış yeri; göz kamerasında elin biraz gerisi (önündeki nokta perspektifle ortaya kayıyordu) */
  const palm = (i, o, k) => { me.hand(i, o); if (ins) { const e = Gfx.camera.matrixWorld.elements; o.x += e[8] * k; o.y += e[9] * k; o.z += e[10] * k; } return o; };
  const vur = (e, d) => { if (e && e.alive) { World.hurt(e, d * kuv()); Hud.hitMark(); } }, dist = (x, y, z) => Math.hypot(x - pos.x, y - pos.y, z - pos.z);
  function muzzle(kind, sd, m) { const i = sd > 0 ? 1 : 0; me.hand(i, m); return m.addScaledVector(_w.set(Player.ax, Player.ay, Player.az), 0.18); }
  const does = (a, t) => { Y.act = a; Y.at = t; };

  /* ---- yüz değiştirme ---- */
  function flip() {
    if (Y.cd > 0 || !Player.alive) { Sfx.deny(); return; } Y.side ^= 1; Y.cd = 1.3; Y.sunOn = false; does(DONUS, 0.42); S.sh = 0; const d = Y.side, c = col(!!d), full = Y.mt >= 1; Sfx.face(d); me.pulse = 1; uc.halo(3.4, null, 0.1, 0.5, 7); Pads.rumble(0.6, 0.9, 260); Titre.tap && Titre.tap(40); Player.shake(0.18);
    for (let i = 0; i < 26; i++) { const a = Math.random() * TAU, u = rnd(-0.8, 1), k = Math.sqrt(1 - u * u), v = rnd(4, 13); Gfx.fire.emit(pos.x, pos.y + rnd(-0.7, 0.7), pos.z, Math.cos(a) * k * v + vel.x * 0.5, u * v + vel.y * 0.5, Math.sin(a) * k * v + vel.z * 0.5, rnd(0.3, 0.8), 0.13, 0.02, c.r * 8, c.g * 8, c.b * 8, 1, 2, -6); } Fx.debris(pos.x, pos.y, pos.z, 12, 9, d ? [0.8, 0.76, 0.68] : [0.02, 0.015, 0.03], 0.13); Gfx.flash(pos.x, pos.y + 0.5, pos.z, 90, 0.3, hex(!!d));
    if (full) { Y.mt = 0; Y.pw = 9; const P = Player; World.explode(pos.x, pos.y, pos.z, 34, 160 + gun() * 10, 3.2, false, ark(d)); World.shock(pos.x, pos.y, pos.z, 60, 60 + gun() * 6, true); uc.halo(46, null, 0.6, 0.8, 9); P.shake(0.7); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.25); if (Online.on) Online.shot(15, pos.x, pos.y, pos.z, 0, 1, 0, 0, d ? 2 : 1); }
    Hud.banner(d ? 'ZİFİR' : 'ŞAFAK', full ? 'Denge taştı: 9 saniye güçlüsün' : d ? 'Kıymık, kara delik, gölge adımı, tutulma' : 'Işın, güneş, mızrak, doğuş', 'info'); Hud.arms ? Hud.arms() : Hud.formChange();
  }

  /* ---- ŞAFAK ---- */
  /* IŞIN: iki avuçtan çıkıp önünde birleşir, değdiği yeri eritir */
  function beam(dt) {
    const P = Player; if (!Input.held('fire') || Y.sunOn || Y.at > 0) { Y.bk = 0; return; } Y.act = ISIN; S.sh = 0.35; const c = col(false), g = Save.stat('gun'); palm(0, _a, 0.12); palm(1, _b, 0.12); let ox = (_a.x + _b.x) / 2, oy = (_a.y + _b.y) / 2, oz = (_a.z + _b.z) / 2, dx = P.aimPx - ox, dy = P.aimPy - oy, dz = P.aimPz - oz, l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; const j = ins ? 2.2 : 0.7; ox += dx * j; oy += dy * j; oz += dz * j;
    const r = World.ray(ox, oy, oz, dx, dy, dz, 1300, 0.45), t = Math.max(0.5, r.t), hx = ox + dx * t, hy = oy + dy * t, hz = oz + dz * t, T = Gfx.time, f = 1 + 0.18 * Math.sin(T * 61) + 0.1 * Math.sin(T * 37), kn = lerp(1, 0.62, Sky.st.night), w = Y.pw > 0 ? 1.6 : 1; Y.hit = [ox, oy, oz, hx, hy, hz];
    line(_a.x, _a.y, _a.z, ox, oy, oz, 0.05, c, 8 * kn); line(_b.x, _b.y, _b.z, ox, oy, oz, 0.05, c, 8 * kn); World.laser(ox, oy, oz, dx, dy, dz, t, (ins ? 0.42 : 0.62) * w * f, c.r * 1.4 * kn, c.g * 1.4 * kn, c.b * 1.4 * kn, 9); World.laser(ox, oy, oz, dx, dy, dz, t, 0.15 * w * f, c.r * 7 * kn, c.g * 7 * kn, c.b * 7 * kn, 9); World.laser(ox, oy, oz, dx, dy, dz, t, 0.055 * w, 15 * kn, 14 * kn, 12 * kn, 9);
    { /* çevresinde dönen iki tel */ const L = Math.min(t, 15), n = 30; const U = cr.u, W = cr.w; crossOf(dx, dy, dz); for (const e of [0, Math.PI]) { let X = 0, Yy = 0, Z = 0; for (let i = 0; i <= n; i++) { const u = i / n * L, a = u * 1.15 - T * 24 + e, R = 0.3 * w * (1 - 0.6 * i / n), co = Math.cos(a) * R, si = Math.sin(a) * R, x = ox + dx * u + U.x * co + W.x * si, y = oy + dy * u + U.y * co + W.y * si, z = oz + dz * u + U.z * co + W.z * si; if (i) line(X, Yy, Z, x, y, z, 0.03, c, 7 * kn * (1 - 0.85 * i / n)); X = x; Yy = y; Z = z; } } }
    for (let i = 0; i < 3; i++) { const u = ((T * 2.4 + i / 3) % 1) * Math.min(t, 420); World.laser(ox + dx * u, oy + dy * u, oz + dz * u, dx, dy, dz, Math.min(7, t - u), 0.24 * w, c.r * 4 * kn, c.g * 4 * kn, c.b * 4 * kn, 9); }
    Fx.glow(ox, oy, oz, 0.75 * f, 0.05, c.r * 5, c.g * 5, c.b * 5); Sfx.ray(); Pads.rumble(0.12, 0.35, 60); Y.bk += dt; Y.bh += dt; Y.bs = (Y.bs || 0) + dt; if (Y.bs > 0.09) { Y.bs = 0; if (Online.on) Online.shot(7, ox, oy, oz, dx, dy, dz, 0, t); }
    if (Y.bk >= 0.08) { const d = g.dmg * g.rate * 0.95 * Y.bk; Y.bk = 0; if (r.e) vur(r.e, d); else if (r.b) World.hurtBuilding(r.b, d * 1.25 * kuv()); Traffic.burn(ox, oy, oz, dx, dy, dz, t + 2, 0.9992, d * 0.8); }
    if (t < 1290 && Y.bh > 0.05) { Y.bh = 0; Fx.glow(hx, hy, hz, 2.6 * f, 0.08, c.r * 6, c.g * 6, c.b * 6); Fx.sparks(hx - dx * 0.4, hy - dy * 0.4, hz - dz * 0.4, 4, false); Gfx.flash(hx - dx, hy - dy + 0.4, hz - dz, 70, 0.08, hex(false)); if (Math.random() < 0.6) Gfx.smoke.emit(hx, hy, hz, rnd(-1, 1), rnd(1.5, 4), rnd(-1, 1), 1.1, 0.6, 2.4, 0.16, 0.15, 0.14, 0.3, 0.6, 0.6); if (r.b && (Y.bz = (Y.bz || 0) + 0.05) > 0.4) { Y.bz = 0; Wreck.hole(r.b, hx, hy, hz, 1.1); } else if (r.ground && hy < 0.6 && Math.random() < 0.3) Fx.scorch(hx, 0, hz, 1.6); }
  }
  const cr = { u: V(1, 0, 0), w: V(0, 1, 0) }; function crossOf(dx, dy, dz) { if (Math.abs(dy) > 0.97) cr.u.set(1, 0, 0); else cr.u.set(-dz, 0, dx).normalize(); cr.w.set(dy * cr.u.z - dz * cr.u.y, dz * cr.u.x - dx * cr.u.z, dx * cr.u.y - dy * cr.u.x); }
  /* GÜNEŞ: basılı tutunca başının üstünde büyür, bırakınca uçar */
  const sunR = (k) => 0.12 + 0.85 * k, buyu = (s) => sunR(s.k) * (1 + 1.5 * smoothstep(0.02, 0.5, s.t));
  function sun(dt) {
    const c = col(false); if (!Y.sunOn) { if (Input.take('rocket')) { if (Y.c[0][0] <= 0) { Y.sunOn = true; Y.sun = 0; Sfx.sunUp(); } else Sfx.deny(); } return; }
    Input.take('rocket'); Y.act = TOPLA; Y.at = 0; S.sh = 0.3; OP.slow = 0.6; Y.sun = Math.min(1, Y.sun + dt / 1.5); if (Y.sun >= 1 && !Y.sf) { Y.sf = true; Sfx.bowFull(); Pads.rumble(0.3, 0.8, 120); } if (Y.sun < 1) Y.sf = false; Pads.rumble(0.1 + 0.25 * Y.sun, 0.15, 60);
    for (let i = 0; i < 2; i++) { const a = Math.random() * TAU, u = rnd(-1, 1), k = Math.sqrt(1 - u * u), R = 2 + 3 * Y.sun, v = -2.6; Gfx.fire.emit(Y.sx + Math.cos(a) * k * R, Y.sy + u * R, Y.sz + Math.sin(a) * k * R, Math.cos(a) * k * R * v + vel.x, u * R * v + vel.y, Math.sin(a) * k * R * v + vel.z, 0.36, 0.1, 0.03, c.r * 7, c.g * 7, c.b * 7, 1, 0, 0); }
    if (!Input.held('rocket') && Y.sun > 0.14) launch();
  }
  function launch() {
    const P = Player, k = Y.sun, x = Y.sx, y = Y.sy, z = Y.sz, dx = P.aimPx - x, dy = P.aimPy - y, dz = P.aimPz - z, l = Math.hypot(dx, dy, dz) || 1, v = 105 + 0.4 * P.speed; Y.sunOn = false; Y.sun = 0; Y.c[0][0] = SUR[0] * (0.6 + 0.4 * k); does(FIRLAT, 0.4); me.pulse = 1; suns.push({ x, y, z, vx: dx / l * v, vy: dy / l * v, vz: dz / l * v, k, t: 0, own: true, c: col(false), e: P.aimTarget }); Sfx.sunGo(k); P.shake(0.12 + 0.25 * k); Pads.rumble(0.6 + 0.4 * k, 0.5, 180); Ffb.gun(0.5 + 0.4 * k); if (Online.on) Online.shot(12, x, y, z, dx / l * v, dy / l * v, dz / l * v, v, k);
  }
  function fly(dt) {
    for (let i = suns.length - 1; i >= 0; i--) {
      const s = suns[i], R = buyu(s); s.t += dt; if (s.e && s.e.alive && s.own) { const v = Math.hypot(s.vx, s.vy, s.vz), x = s.e.x - s.x, y = World.aimY(s.e) - s.y, z = s.e.z - s.z, l = Math.hypot(x, y, z) || 1, f = Math.min(1, dt * 2.2); s.vx += (x / l * v - s.vx) * f; s.vy += (y / l * v - s.vy) * f; s.vz += (z / l * v - s.vz) * f; }
      const X = s.x + s.vx * dt, Yy = s.y + s.vy * dt, Z = s.z + s.vz * dt; let hit = null; if (City.segmentHit(s.x, s.y, s.z, X, Yy, Z)) hit = [City.hit.x, City.hit.y, City.hit.z]; else { const g = City.isLand(X, Z, Yy) ? City.groundY(X, Z) : WATER_Y; if (Yy < g + R * 0.4) hit = [X, g + 0.5, Z]; else for (const e of World.ents) if (e.alive && !e.pal && Math.hypot(e.x - X, World.aimY(e) - Yy, e.z - Z) < e.r + R + 0.8) { hit = [X, Yy, Z]; break; } }
      if (!hit && s.t < 6) { s.x = X; s.y = Yy; s.z = Z; const c = s.c; if (dist(X, Yy, Z) < 900) for (let j = 0; j < 2; j++) Gfx.fire.emit(X + rnd(-R, R) * 0.6, Yy + rnd(-R, R) * 0.6, Z + rnd(-R, R) * 0.6, s.vx * 0.15 + rnd(-3, 3), s.vy * 0.15 + rnd(-3, 3), s.vz * 0.15 + rnd(-3, 3), rnd(0.3, 0.7), 0.5 * R, 0.08, c.r * 6, c.g * 5, c.b * 5, 0.9, 1.2, 0); continue; }
      suns.splice(i, 1); const [x, y, z] = hit || [X, Yy, Z], k = s.k; if (s.own) World.explode(x, y, z, 10 + 18 * k, (150 + gun() * 14) * (0.5 + 1.1 * k) * kuv(), 1.7 + 3.4 * k, false, ark(0)); else { Fx.nova(x, y, z, 1.7 + 3.4 * k, s.L); Sfx.nova(1.7 + 3.4 * k, dist(x, y, z)); }
      shells.push({ x, y, z, t: 0, R: 12 + 24 * k, c: s.c }); }
  }
  const shells = [];
  /* MIZRAK: halenin ışınları kopup hedeflere uçar, yerine yenisi çıkar */
  function throwRays() {
    const P = Player, have = Math.floor(Y.ry + 1e-3); if (have < 1) { Sfx.deny(); return; } const L = []; for (const e of World.ents) { if (!e.alive || e.pal) continue; const x = e.x - pos.x, y = World.aimY(e) - pos.y, z = e.z - pos.z, d = Math.hypot(x, y, z); if (d > 760 || d < 2) continue; const a = Math.acos(clamp((x * P.ax + y * P.ay + z * P.az) / d, -1, 1)); if (a < 0.5) L.push([a + d * 0.0004, e]); } L.sort((a, b) => a[0] - b[0]);
    const T = L.slice(0, 6).map(q2 => q2[1]), n = Math.min(have, T.length ? Math.max(2, Math.min(6, T.length * 2)) : 2); for (let i = 0; i < n; i++) wait.push({ t: i * 0.05, i, e: T.length ? T[i % T.length] : null }); Y.ry -= n; does(MIZRAK, 0.45); S.sh = 0.5; me.pulse = 1; Pads.rumble(0.3, 0.7, 140);
  }
  function halePt(i, o) { const a = i * 2.39996 + 0.4, e = me.rig.ex[0], b = me.rig.b[e.b]; return o.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, 0).applyQuaternion(b.quaternion).add(b.position).applyMatrix4(me.rig.g.matrixWorld); }
  function spear(x, y, z, vx, vy, vz, e, own, c, tx, ty, tz) { spears.push({ x, y, z, vx, vy, vz, e, own, c, t: 0, tx, ty, tz, h: [] }); }
  function spearsUp(dt) {
    for (let i = wait.length - 1; i >= 0; i--) { const w = wait[i]; w.t -= dt; if (w.t > 0) continue; wait.splice(i, 1); const P = Player, p = halePt(w.i, _a), rx = p.x - pos.x, ry = p.y - pos.y, rz = p.z - pos.z, l = Math.hypot(rx, ry, rz) || 1, o = 26; const vx = P.ax * 70 + rx / l * o + vel.x, vy = P.ay * 70 + ry / l * o + 10 + vel.y, vz = P.az * 70 + rz / l * o + vel.z; spear(p.x, p.y, p.z, vx, vy, vz, w.e, true, col(false), P.aimPx, P.aimPy, P.aimPz); Sfx.spear(w.i); if (Online.on) Online.shot(13, p.x, p.y, p.z, vx, vy, vz, 200, 0, w.e); }
    for (let i = spears.length - 1; i >= 0; i--) {
      const s = spears[i]; s.t += dt; let tx = s.tx, ty = s.ty, tz = s.tz; const e = s.e; if (e && e.alive) { tx = e.x; ty = World.aimY(e); tz = e.z; s.tx = tx; s.ty = ty; s.tz = tz; } const x = tx - s.x, y = ty - s.y, z = tz - s.z, l = Math.hypot(x, y, z) || 1, v = Math.min(210, Math.hypot(s.vx, s.vy, s.vz) + 260 * dt), f = 1 - Math.exp(-dt * (2 + 9 * smoothstep(0.08, 0.5, s.t))); let vx = lerp(s.vx, x / l * v, f), vy = lerp(s.vy, y / l * v, f), vz = lerp(s.vz, z / l * v, f); const m = Math.hypot(vx, vy, vz) || 1; s.vx = vx / m * v; s.vy = vy / m * v; s.vz = vz / m * v;
      const X = s.x + s.vx * dt, Yy = s.y + s.vy * dt, Z = s.z + s.vz * dt; let hx = X, hy = Yy, hz = Z, hit = 0, b = null; if (e && e.alive && l < e.r + v * dt + 0.6) { hit = 1; hx = tx; hy = ty; hz = tz; } else if (City.segmentHit(s.x, s.y, s.z, X, Yy, Z)) { hit = 2; b = City.hit.b; hx = City.hit.x; hy = City.hit.y; hz = City.hit.z; } else if (Yy < (City.isLand(X, Z, Yy) ? City.groundY(X, Z) : WATER_Y) + 0.1) hit = 2; else if ((!e || !e.alive) && l < v * dt + 1.5) hit = 2; else if (s.t > 5) hit = 3;
      if (!hit) { s.h.push([s.x, s.y, s.z]); if (s.h.length > 7) s.h.shift(); s.x = X; s.y = Yy; s.z = Z; continue; } spears.splice(i, 1); if (hit === 3) continue; const g = gun(); if (s.own) { if (hit === 1) vur(e, 46 + g * 5.5); else if (b) World.hurtBuilding(b, (60 + g * 6) * kuv()); World.shock(hx, hy, hz, 4.5, 26 + g * 2, true, true); } const c = s.c; Fx.glow(hx, hy, hz, 4.2, 0.16, c.r * 6, c.g * 6, c.b * 6); Fx.sparks(hx, hy, hz, 7, false); Gfx.flash(hx, hy + 0.5, hz, 90, 0.14, hex(false)); Sfx.nova(0.4, dist(hx, hy, hz));
    }
  }
  /* DOĞUŞ: cam kubbe büyür; düşman ışığa dolanır, yıkılan binalar aşağıdan yukarı yeniden kurulur, kahraman iyileşir */
  function dawn() {
    const P = Player; Y.c[0][1] = SUR[1]; does(DOGUS, 1.5); me.pulse = 1; doms.push({ x: pos.x, y: pos.y, z: pos.z, t: 0, own: true, c: col(false), hit: new Set() }); Sfx.dawn(); P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.4); P.shake(0.3); Pads.rumble(0.7, 1, 500); Gfx.flash(pos.x, pos.y + 2, pos.z, 900, 0.7, hex(false)); if (Online.on) Online.shot(15, pos.x, pos.y, pos.z, 0, 1, 0, 0, 0); { const c = col(false), l = City.mend(pos.x, pos.z, 125, [c.r, c.g, c.b]); if (l.length && Online.on) Online.raised(l, pos.x, pos.z); }
  }
  const domR = (t) => 112 * (1 - Math.pow(1 - clamp(t / 1.25, 0, 1), 2.4));
  function domes(dt) {
    for (let i = doms.length - 1; i >= 0; i--) { const d = doms[i]; d.t += dt; if (d.t > 2.7) { doms.splice(i, 1); continue; } const R = domR(d.t); if (d.own) for (const e of World.ents) if (e.alive && !e.pal && !d.hit.has(e) && Math.hypot(e.x - d.x, World.aimY(e) - d.y, e.z - d.z) < R + e.r) { d.hit.add(e); World.tangle(e, 5, d.c); World.hurt(e, 40 + gun() * 4); }
      const a = smoothstep(0, 0.12, d.t) * smoothstep(2.7, 1.3, d.t); Kure.dome(d.x, d.y, d.z, R, a, d.t, d.c); const g = City.isLand(d.x, d.z) ? City.groundY(d.x, d.z) : WATER_Y, h = d.y - g; if (h < R) ring(d.x, g + 0.4, d.z, 0, 1, 0, Math.sqrt(R * R - h * h), 0.35, d.c, 6 * a, 72); }
    for (let i = shells.length - 1; i >= 0; i--) { const d = shells[i]; d.t += dt; const k = d.t / 0.42; if (k >= 1) { shells.splice(i, 1); continue; } Kure.dome(d.x, d.y, d.z, d.R * (1 - (1 - k) * (1 - k)), (1 - k) * 1.3, d.t, d.c); }
  }

  /* ---- ZİFİR ---- */
  /* KIYMIK: iki elden sırayla savrulan karanlık cam parçaları */
  function shard(m, dx, dy, dz, v, dmg) { const c = col(true), i = Y.el ^= 1; me.hand(i, _a); World.fireNeedle(_a.x, _a.y, _a.z, dx, dy, dz, v, dmg * kuv(), c); Fx.glow(_a.x + dx * 0.2, _a.y + dy * 0.2, _a.z + dz * 0.2, 0.5, 0.05, c.r * 5, c.g * 5, c.b * 5); if (Math.random() < 0.5) Gfx.smoke.emit(_a.x, _a.y, _a.z, dx * 6 + vel.x, dy * 6 + vel.y, dz * 6 + vel.z, 0.35, 0.1, 0.5, 0.01, 0.008, 0.015, 0.5, 2, 0); }
  /* KARADELİK: tohum nişan noktasına uçar, orada açılır; çevredekileri yutar, sonunda çöküp patlar */
  const HT = 4.4, HR = 54, CR = 5;
  function seed() {
    const P = Player; Y.c[1][0] = SURD[0]; does(KDELIK, 0.5); S.sh = 0.6; me.hand(1, _a); const x = P.aimPx - _a.x, y = P.aimPy - _a.y, z = P.aimPz - _a.z, l = Math.hypot(x, y, z) || 1, d = Math.min(l - 4, 230), h = { x: _a.x, y: _a.y, z: _a.z, dx: x / l, dy: y / l, dz: z / l, d: Math.max(6, d), t: 0, on: false, own: true, c: col(true), L: ark(1), cars: [], b: [], tilt: rnd(-0.35, 0.35) }; holes.push(h); Sfx.hole(0); Pads.rumble(0.5, 0.2, 160); if (Online.on) Online.shot(14, h.x, h.y, h.z, h.dx, h.dy, h.dz, 0, h.d);
  }
  function open(h) {
    h.on = true; h.t = 0; const g = City.isLand(h.x, h.z) ? City.groundY(h.x, h.z) : WATER_Y; h.y = Math.max(h.y, g + 10); Sfx.hole(1, dist(h.x, h.y, h.z)); Gfx.flash(h.x, h.y, h.z, 400, 0.4, hex(true)); if (!h.own) return; for (const b of City.buildings) { if (!b.alive) continue; const x = clamp(h.x, b.x0, b.x1) - h.x, z = clamp(h.z, b.z0, b.z1) - h.z, y = Math.max(0, h.y - (b.top || b.h || 0)); if (Math.hypot(x, y, z) < 25) h.b.push(b); }
  }
  const LIFT = ['armor', 'truck', 'turret', 'gunboat', 'tank'];
  function pull(h, dt) {
    const k = smoothstep(0, 0.5, h.t), core = CR; for (const e of World.ents) {
      if (!e.alive || e.pal) continue; const y = World.aimY(e), dx = h.x - e.x, dy = h.y - y, dz = h.z - e.z, d = Math.hypot(dx, dy, dz); if (d > HR) continue; if (e.kind === 'oyuncu' || e.kind === 'boss' || e.kind === 'colossus') { World.hurt(e, (e.kind === 'oyuncu' ? 16 : 60 + gun() * 5) * dt * (1 - d / HR) * 2); continue; }
      if (d < core + e.r * 0.5) { World.hurt(e, e.maxHp * 2 + 400); World.points && 0; continue; } const v = k * (7 + 30 * (1 - d / HR)), s = 0.55 * v; if (LIFT.includes(e.kind)) { if (!(e.lift > 0)) World.pluck(e); e.lift = 0.15; e.spin = 2; } else if (!e.K.air) { World.hurt(e, (30 + gun() * 3) * dt); continue; }
      e.x += (dx / d * v - dz / d * s) * dt; e.y += dy / d * v * dt; e.z += (dz / d * v + dx / d * s) * dt; e.yaw = (e.yaw || 0) + 2.4 * dt; if (e.rollV !== undefined) e.rollV = 2; if (e.K.air) World.hurt(e, (e.maxHp * 0.12 + 10) * dt);
    }
    if (h.cars.length < 12 && h.t < HT - 0.6) Traffic.near(h.x, h.z, 38, (c) => { if (h.cars.length > 11 || c.lift > 0 || c.grow < 0.9 || Math.random() > dt * 5) return; Traffic.loosen(c, 0, 0, 0); c.lift = 0.15; c.spin = rnd(-3, 3); h.cars.push(c); });
    for (let i = h.cars.length - 1; i >= 0; i--) { const c = h.cars[i], dx = h.x - c.x, dy = h.y - c.y, dz = h.z - c.z, d = Math.hypot(dx, dy, dz) || 1, v = 7 + 32 * (1 - clamp(d / HR, 0, 1)), s = 0.7 * v; if (c.alive === false) { h.cars.splice(i, 1); continue; } c.lift = 0.15; c.x += (dx / d * v - dz / d * s) * dt; c.y += dy / d * v * dt; c.z += (dz / d * v + dx / d * s) * dt; c.yaw = (c.yaw || 0) + c.spin * dt; if (d < core) { h.cars.splice(i, 1); Traffic.absorb(c); Fx.glow(h.x, h.y, h.z, 9, 0.18, h.c.r * 5, h.c.g * 5, h.c.b * 5); } }
    h.bt = (h.bt || 0) + dt; if (h.bt > 0.12) { for (const b of h.b) if (b.alive) World.hurtBuilding(b, (190 + gun() * 9) * h.bt * kuv()); h.bt = 0; } if (Math.random() < dt * 6) City.smashNear(h.x, h.z, 26, (t) => { if (!t.dead && Math.random() < 0.35) City.breakIt(t, (h.x - t.x) * 0.3, (h.z - t.z) * 0.3); });
  }
  function holesUp(dt) {
    let near = null, nk = 0; for (let i = holes.length - 1; i >= 0; i--) {
      const h = holes[i], c = h.c; h.t += dt; if (!h.on) { const v = Math.min(h.d, 150 * dt); h.x += h.dx * v; h.y += h.dy * v; h.z += h.dz * v; h.d -= v; Kure.orb(Kure.DELIK, h.x, h.y, h.z, 0.28 + 0.3 * Math.min(1, h.t * 3), 1, h.t, 1, c, h.tilt); Gfx.smoke.emit(h.x, h.y, h.z, rnd(-1, 1), rnd(-1, 1), rnd(-1, 1), 0.5, 0.3, 0.9, 0.01, 0.008, 0.015, 0.5, 1, 0); if (h.d <= 0.01) open(h); continue; }
      const end = h.t - HT, R = CR * (end > 0 ? Math.max(0, 1 - end / 0.28) : 1 - Math.pow(1 - clamp(h.t / 0.55, 0, 1), 3)) * (1 + 0.03 * Math.sin(h.t * 31)); h.R = R; if (end > 0.28) { holes.splice(i, 1); for (const q2 of h.cars) q2.lift = 0; if (h.own) World.explode(h.x, h.y, h.z, 25, (240 + gun() * 14) * kuv(), 4, false, h.L); else { Fx.nova(h.x, h.y, h.z, 4, h.L); Sfx.nova(4, dist(h.x, h.y, h.z)); } shells.push({ x: h.x, y: h.y, z: h.z, t: 0, R: 30, c }); const d = dist(h.x, h.y, h.z); if (d < 160) Player.shake(clamp(60 / (d + 30), 0, 0.9)); continue; }
      if (h.own) pull(h, dt); Kure.orb(Kure.DELIK, h.x, h.y, h.z, R, 1, h.t, 1, c, h.tilt); const d = dist(h.x, h.y, h.z); if (d < 120) { Pads.rumble(0.25 * (1 - d / 120), 0.1, 60); Player.shake(0.02); }
      if (d < 700) for (let j = 0; j < 4; j++) { const a = Math.random() * TAU, u = rnd(-0.5, 0.5), r = rnd(12, 34), ca = Math.cos(a), sa = Math.sin(a), v = r * 1.7; if (j > 1) Gfx.smoke.emit(h.x + ca * r, Math.max(h.y + u * r, 0.3), h.z + sa * r, -ca * v - sa * v * 0.8, -u * r * 1.6, -sa * v + ca * v * 0.8, 0.55, 1.5, 0.3, 0.16, 0.14, 0.17, 0.42, 0, 0); else Gfx.fire.emit(h.x + ca * r, h.y + u * r, h.z + sa * r, -ca * v - sa * v * 0.8, -u * r * 1.6, -sa * v + ca * v * 0.8, 0.55, 0.6, 0.08, c.r * 5, c.g * 5, c.b * 5, 0.9, 0, 0); }
      const k = R / Math.max(8, Math.hypot(h.x - Gfx.camera.position.x, h.y - Gfx.camera.position.y, h.z - Gfx.camera.position.z)); if (k > nk) { nk = k; near = h; }
    }
    if (near) { const cp = Gfx.camera.position; if ((near.lt = (near.lt || 0) - dt) <= 0) { near.lt = 0.1; near.see = !City.segmentHit(cp.x, cp.y, cp.z, near.x, near.y, near.z); } near.lk = damp(near.lk || 0, near.see ? 1 : 0, 10, dt); Gfx.fx.lens = { x: near.x, y: near.y, z: near.z, R: near.R, k: near.lk }; } else if (Gfx.fx.lens) Gfx.fx.lens = null;
  }
  /* ADIM: gölge olup ileride belirir; nişanda düşman varsa arkasında çıkar */
  function blink() {
    const P = Player, e = P.aimTarget && P.aimTarget.alive && dist(P.aimTarget.x, World.aimY(P.aimTarget), P.aimTarget.z) < 130 ? P.aimTarget : null; Y.c[1][1] = SURD[1]; let dx = P.rayX, dy = P.rayY, dz = P.rayZ, d = 55; if (e) { dx = e.x - pos.x; dy = World.aimY(e) - pos.y; dz = e.z - pos.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; d = l + e.r + 1.6; } else { const a = Input.stick(), y = Forms.rig.yaw; if (Math.hypot(a.x, a.y) > 0.4 && a.y < 0.4) { dx = -Math.sin(y) * a.y + Math.cos(y) * a.x; dz = -Math.cos(y) * a.y - Math.sin(y) * a.x; dy = 0; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; d = 40; } }
    if (City.segmentHit(pos.x, pos.y, pos.z, pos.x + dx * d, pos.y + dy * d, pos.z + dz * d)) d = Math.max(0, City.hit.t * d - 1.2); const x0 = pos.x, y0 = pos.y, z0 = pos.z; let y = pos.y + dy * d; const x = pos.x + dx * d, z = pos.z + dz * d, g = uc.floorY(x, z, Math.max(y, pos.y) + 0.3) + BH; if (y < g) y = g; burst(x0, y0, z0, 1); pos.set(x, y, z); if (S.m === YER && y > g + 0.4) { S.m = UCAR; S.at = 0; } S.inn = null; const v = Math.max(18, vel.length() * 0.7); if (S.m !== YER) vel.set(dx * v, dy * v * 0.5, dz * v); else vel.set(dx * 10, 0, dz * 10); burst(x, y, z, 1);
    Forms.camSave(); Forms.st.blend = 0.36; P.inv = Math.max(P.inv, 0.45); Sfx.blink(); Pads.rumble(0.7, 0.4, 120); me.cl.fresh = true; me.lx = 1e9; S.cx = pos.x; S.cy = pos.y; S.cz = pos.z; for (let i = 0; i < 9; i++) { const k = (i + 0.5) / 9; Gfx.smoke.emit(lerp(x0, x, k), lerp(y0, y, k), lerp(z0, z, k), dx * 8, dy * 8, dz * 8, 0.55, 0.5, 1.3, 0.012, 0.009, 0.018, 0.55, 1.5, 0); }
    if (e) { vur(e, 110 + gun() * 10); World.shock(e.x, World.aimY(e), e.z, 7, 50 + gun() * 4, true, true); slash.push({ x: e.x, y: World.aimY(e), z: e.z, t: 0, a: rnd(-0.6, 0.6), R: e.r + 2.4, yaw: Forms.rig.yaw }); Sfx.thud(0.5); P.shake(0.25); } if (Online.on) Online.shot(17, x0, y0, z0, dx, dy, dz, 0, Math.hypot(x - x0, y - y0, z - z0));
  }
  function burst(x, y, z, k, c) { c = c || col(true); for (let i = 0; i < 12 * k; i++) { const a = Math.random() * TAU, u = rnd(-1, 1), r = Math.sqrt(1 - u * u), v = rnd(2, 8); Gfx.smoke.emit(x, y + rnd(-0.8, 0.8), z, Math.cos(a) * r * v, u * v, Math.sin(a) * r * v, rnd(0.35, 0.7), 0.35, rnd(0.8, 1.6), 0.01, 0.008, 0.016, 0.65, 2.6, 0); if (i % 2) Gfx.fire.emit(x, y + rnd(-0.8, 0.8), z, Math.cos(a) * r * v * 1.6, u * v * 1.6, Math.sin(a) * r * v * 1.6, rnd(0.3, 0.6), 0.09, 0.01, c.r * 8, c.g * 8, c.b * 8, 1, 2, -3); } }
  /* TUTULMA: gök kararır, güneşin yerinde kara bir disk durur; çevredeki düşmanların gücü kahramana akar */
  function eclipse() { Y.c[1][2] = SURD[2]; Y.ecl = 9; Y.et = 0; does(TUTULMA, 1.4); me.pulse = 1; Sfx.eclipse(); Player.shake(0.4); Pads.rumble(0.9, 0.3, 700); }
  const pray = [];
  function dark(dt) {
    if (Y.ecl > 0) { Y.ecl -= dt; Y.et -= dt; if (Y.et <= 0) { Y.et = 0.25; pray.length = 0; for (const e of World.ents) if (e.alive && !e.pal) { const d = Math.hypot(e.x - pos.x, e.y - pos.y, e.z - pos.z); if (d < 430) pray.push([d, e]); } pray.sort((a, b) => a[0] - b[0]); pray.length = Math.min(pray.length, 10); let h = 0; for (const [, e] of pray) { const d = 0.25 * (16 + gun() * 1.8 + (e.kind === 'boss' || e.kind === 'colossus' || e.kind === 'oyuncu' ? 0 : e.maxHp * 0.045)); World.hurt(e, d); h += d; } const P = Player; P.hp = Math.min(P.maxHp, P.hp + Math.min(h * 0.3, P.maxHp * 0.03)); } } else pray.length = 0;
    Y.ek = damp(Y.ek || 0, Y.ecl > 0 ? 1 : 0, Y.ecl > 0 ? 1.8 : 1.4, dt); veil();
  }
  function veil() { const k = Y.ek > 0.004 ? Y.ek : 0, f = Gfx.fx; f.dim = 1 - 0.7 * k; f.tint = k ? [1 - 0.24 * k, 1 - 0.36 * k, 1 + 0.12 * k] : null; Sky.eclipse(smoothstep(0.45, 0.8, k)); }

  /* ---- her kare: silahlar ---- */
  function arms(dt) {
    const P = Player, d = Y.side; OP.slow = 0; Y.cd = Math.max(0, Y.cd - dt); Y.pw = Math.max(0, Y.pw - dt); for (const c of Y.c) for (let i = 0; i < c.length; i++) c[i] = Math.max(0, c[i] - dt); Y.at -= dt; if (Y.at <= 0) Y.act = 0; const was = Y.fr; Y.fr = clamp(Y.fr + (d ? 1 : -1) * dt / 0.7, -0.1, 1.1);
    Y.ry = Math.min(12, Y.ry + dt / 0.7); { const s = World.S ? World.S.score || 0 : 0, g = Math.max(0, s - Y.sc); Y.sc = s; const m = Y.mt; Y.mt = clamp(Y.mt + dt * (World.calm ? 0.03 : 0.012) + g / 2600, 0, 1); if (m < 1 && Y.mt >= 1) { Sfx.bowFull(); Hud.banner('DENGE DOLDU', (Input.touch ? 'YÜZ düğmesi' : 'H') + ': yüz değiştir, güçle patla', 'info'); } }
    if (!d) P.hp = Math.min(P.maxHp, P.hp + 1.1 * dt); if (Input.take('horn')) flip(); P.arms(dt, d ? { rocket: false, missile: false, rate: 1.05, dmg: 1.05, speed: 460, spread: 0.011, flash: 0.02, kick: 0.09, snd: Sfx.kiymik, shot: shard, gun: Y.at > 0.15 ? false : undefined } : { gun: false, rocket: false, missile: false });
    if (d) { if (Input.held('fire') && Y.at <= 0.15) { if (Y.at <= 0) Y.act = KIYMIK; S.sh = 0.35; } if (Input.take('rocket')) { if (Y.c[1][0] <= 0) seed(); else Sfx.deny(); } if (Input.take('missile')) { if (Y.c[1][1] <= 0) blink(); else Sfx.deny(); } if (Input.take('bomb')) { if (Y.c[1][2] <= 0 && Y.ecl <= 0) eclipse(); else Sfx.deny(); } }
    else { sun(dt); beam(dt); if (Input.take('missile')) throwRays(); if (Input.take('bomb')) { if (Y.c[0][1] <= 0) dawn(); else Sfx.deny(); } }
    P.gunFlash = Input.held('fire') ? 1 : P.gunFlash; if (was !== Y.fr && Math.random() < dt * 40) { const c = col(); Gfx.fire.emit(pos.x + rnd(-0.3, 0.3), pos.y + rnd(-0.8, 0.8), pos.z + rnd(-0.3, 0.3), rnd(-3, 3), rnd(0, 4), rnd(-3, 3), 0.5, 0.07, 0.01, c.r * 8, c.g * 8, c.b * 8, 1, 1, -4); }
    fly(dt); spearsUp(dt); dark(dt);
  }
  /* ---- görünen her şey ---- */
  function pose(time, dt) {
    if (!me) return; const s = st, P = Player, rel = S.m === YER; s.m = rel && (S.ld > 0 || S.sq > 0) ? KON : S.m; s.x = pos.x; s.y = pos.y; s.z = pos.z; s.vx = vel.x - (rel ? S.bx || 0 : 0); s.vy = vel.y; s.vz = vel.z - (rel ? S.bz || 0 : 0); s.ph = S.ph; s.act = Y.act; s.el = Y.el; s.fr = Y.fr; s.dmg = damp(s.dmg || 0, clamp(1 - P.hp / P.maxHp, 0, 1), 4, dt); s.ry = Y.ry; s.pw = Y.pw > 0 ? 1 : 0; s.ax = P.ax; s.ay = P.ay; s.az = P.az; s.ld = S.ld > 0; s.dy = rel ? S.dy : 0; s.bo = S.bo; s.in = ins; s.far = 0; me.draw(s, dt); uc.draw(dt); show2(dt);
  }
  function show2(dt) {
    const c = col(false), d = col(true); if (Y.sunOn) { const R = sunR(Y.sun); palm(0, _a, 0.02); palm(1, _b, 0.02); if (ins) { const e = Gfx.camera.matrixWorld.elements; Y.sx = pos.x - e[8] * (2 + R * 2.2) + e[4] * (1.1 + R); Y.sy = pos.y + 0.6 - e[9] * (2 + R * 2.2) + e[5] * (1.1 + R); Y.sz = pos.z - e[10] * (2 + R * 2.2) + e[6] * (1.1 + R); } else { Y.sx = (_a.x + _b.x) / 2; Y.sy = Math.max(_a.y, _b.y) + 0.24 + R; Y.sz = (_a.z + _b.z) / 2; } Kure.orb(Kure.GUNES, Y.sx, Y.sy, Y.sz, R, Y.sun, me.t, 1, c); Gfx.flash(Y.sx, Y.sy, Y.sz, (40 + 260 * Y.sun) * (ins ? 0.3 : 0.8) * (0.55 + 0.45 * Sky.st.night), 0.05, hexL(false)); line(_a.x, _a.y, _a.z, Y.sx, Y.sy, Y.sz, 0.03, c, 5); line(_b.x, _b.y, _b.z, Y.sx, Y.sy, Y.sz, 0.03, c, 5); }
    for (const s of suns) { Kure.orb(Kure.GUNES, s.x, s.y, s.z, buyu(s), s.k, s.t + 3, 1, s.c); Gfx.flash(s.x, s.y, s.z, 200 + 400 * s.k, 0.05, hexL(false)); }
    for (const s of spears) { const v = Math.hypot(s.vx, s.vy, s.vz) || 1, x = s.vx / v, y = s.vy / v, z = s.vz / v; World.laser(s.x - x * 1.4, s.y - y * 1.4, s.z - z * 1.4, x, y, z, 2.8, 0.14, s.c.r * 9, s.c.g * 9, s.c.b * 9); World.laser(s.x - x * 0.9, s.y - y * 0.9, s.z - z * 0.9, x, y, z, 1.9, 0.05, 14, 13, 12); let p = null, i = 0; for (const h of s.h) { i++; if (p) line(p[0], p[1], p[2], h[0], h[1], h[2], 0.02 + 0.012 * i, s.c, 0.8 * i); p = h; } if (p) line(p[0], p[1], p[2], s.x, s.y, s.z, 0.11, s.c, 6); }
    domes(dt); holesUp(dt); for (let i = slash.length - 1; i >= 0; i--) { const s = slash[i]; s.t += dt; const k = s.t / 0.24; if (k >= 1) { slash.splice(i, 1); continue; } const cy = Math.cos(s.yaw), sy = Math.sin(s.yaw), n = 14; let p = null; for (let j = 0; j <= n; j++) { const f = j / n, a = lerp(-1.5, 1.5, f), on = smoothstep(k * 1.6 - 0.75, k * 1.6 - 0.2, f) * smoothstep(k * 1.6 + 0.25, k * 1.6, f), u = Math.sin(a) * s.R, w = Math.cos(a) * s.R * 0.35, uu = u * Math.cos(s.a), vv = u * Math.sin(s.a), q2 = [s.x + cy * uu + sy * w, s.y + vv, s.z - sy * uu + cy * w]; if (p && on > 0.02) line(p[0], p[1], p[2], q2[0], q2[1], q2[2], 0.34 * on * Math.cos(a), d, 9 * on); p = q2; } }
    /* tutulma: gökteki kara disk ve düşmanlardan akan güç */
    if (Y.ek > 0.01) { const cp = Gfx.camera.position, s = Sky.sunDir, L = 7000, h = Math.max(s.y, 0.2), m = Math.hypot(s.x, h, s.z), k = smoothstep(0, 0.8, Y.ek), l = Math.hypot(s.x, s.z) || 1, o = (1 - k) * 0.24 * m; Kure.orb(Kure.TUTULMA, cp.x + (s.x + s.z / l * o) / m * L, cp.y + (h - o * 0.4) / m * L, cp.z + (s.z - s.x / l * o) / m * L, 560, k, me.t, smoothstep(0, 0.2, Y.ek), d); }
    if (Y.ecl > 0) for (const [, e] of pray) { if (!e.alive) continue; const x = pos.x - e.x, y = pos.y + 0.3 - World.aimY(e), z = pos.z - e.z, n = 9, t = Gfx.time * 1.6 + e.id; let p = null; for (let i = 0; i <= n; i++) { const f = i / n, w = Math.sin(f * Math.PI), q2 = [e.x + x * f + Math.sin(t * 1.3 + f * 7) * 2.2 * w, World.aimY(e) + y * f + (Math.sin(t + f * 5) * 2 + 5) * w, e.z + z * f + Math.cos(t * 1.1 + f * 6) * 2.2 * w]; if (p) { const on = 0.25 + 0.75 * Math.pow(Math.max(0, Math.sin((f - t * 0.6) * 9)), 2); line(p[0], p[1], p[2], q2[0], q2[1], q2[2], 0.07 + 0.08 * on, d, 5 * on * Math.min(1, Y.ecl)); } p = q2; } }
  }

  /* ---------------- öteki oyuncular: yalnızca görüntü, etkisini gönderenin oyunu hesaplar ---------------- */
  function guest(k, x, y, z, dx, dy, dz, v, r, suit, e) {
    const c = Safak.glow(suit, k === 14 || k === 17), d = dist(x, y, z), L = GA[k > 13 && k !== 15 ? 1 : 0]; if (k === 12) { if (suns.length < 8) suns.push({ x, y, z, vx: dx, vy: dy, vz: dz, k: clamp(r, 0, 1), t: 0, own: false, c, L }); if (d < 260) Sfx.sunGo(r); } else if (k === 13) { if (spears.length < 40) spear(x, y, z, dx, dy, dz, e, false, c, x + dx * 4, y + dy * 4, z + dz * 4); } else if (k === 14) { if (holes.length < 3) holes.push({ x, y, z, dx, dy, dz, d: clamp(r, 6, 300), t: 0, on: false, own: false, c, L: GA[1], cars: [], b: [], tilt: 0.2 }); if (d < 260) Sfx.hole(0); } else if (k === 15) { if (r > 0.5) { Fx.nova(x, y, z, 3.2, GA[r > 1.5 ? 1 : 0]); Sfx.nova(3.2, d); } else if (doms.length < 4) { doms.push({ x, y, z, t: 0, own: false, c, hit: null }); if (d < 400) Sfx.dawn(); } } else if (k === 17) { burst(x, y, z, 1, c); burst(x + dx * r, y + dy * r, z + dz * r, 1, c); if (d < 160) Sfx.blink(); }
  }
  const GA = [[[1, 0.62, 0.2], [1, 0.8, 0.4], [1, 0.95, 0.86]], [[0.6, 0.3, 1], [0.24, 0.12, 0.4], [0.8, 0.66, 1]]];
  /* Kahraman seçili değilken de uçuşanlar görünür */
  function guests(dt) { if (Player.form === O.idx || !(suns.length || spears.length || holes.length || doms.length || shells.length)) return; fly(dt); spearsUp(dt); const e = Y.ek; Y.ek = 0; if (me) show2(dt); Y.ek = e; }

  /* ---------------- kurulum ---------------- */
  function build(g) { Kure.build(); me = new Kisi(g, 0); }
  function clear() { Y.sunOn = false; Y.act = 0; Y.at = 0; Y.ecl = 0; Y.ek = 0; pray.length = wait.length = slash.length = 0; for (const h of holes) for (const c of h.cars) c.lift = 0; suns.length = spears.length = doms.length = holes.length = shells.length = 0; const f = Gfx.fx; f.dim = 1; f.tint = null; f.lens = null; Sky.eclipse(0); OP.slow = 0; }
  function enter(s) { uc.enter(s); Y.sc = World.S ? World.S.score || 0 : 0; Y.act = 0; Y.fr = Y.side ? 1.1 : -0.1; Player.muzzle = muzzle; me.cl.fresh = true; me.lx = 1e9; pose(0, 0.016); }
  /* Düğme resmi için: iki yüz aynı anda */
  function still() { clear(); uc.rest(); S.m = UCAR; Y.fr = 0.56; me.an.key = null; me.cl.fresh = true; const f = Y.fr; for (let i = 0; i < 30; i++) pose(0, 0.033); Y.fr = f; }
  /* Hangarda yerden bir karış yukarıda durur, arada yüz değiştirir */
  function show(dt, h) { Y.st = (Y.st || 0) + dt; const u = Y.st % 16, on = u > 7.5; Y.fr = clamp(Y.fr + (on ? 1 : -1) * dt / 1.1, -0.1, 1.1); Y.act = (u > 7.4 && u < 8.2) || u < 0.7 ? DONUS : u > 3.4 && u < 5.4 ? DOGUS : u > 11 && u < 13 ? TUTULMA : 0; Y.ry = 12; uc.rest(); S.m = UCAR; S.yaw = S.y0 = h.yaw; H.face(q, 0, 1, 0, -Math.sin(S.yaw), 0, -Math.cos(S.yaw)); }
  function twin() {
    const root = new THREE.Group(), k = new Kisi(root, 0), s = { q: new THREE.Quaternion() }; return { root, mat: k.mat, muzzle: (sd, m) => k.hand(sd > 0 ? 1 : 0, m), draw(r, dt) {
      const f = r.f; k.suit = (r.prox && r.prox.suit2) || 0; s.m = r.a ? (f[7] > 0.25 ? KON : YER) : UCAR; s.ld = f[7] > 0.75; s.x = r.x; s.y = r.y; s.z = r.z; s.vx = r.vx; s.vy = r.vy; s.vz = r.vz; s.q.copy(r.q); s.ph = f[0] < 0 ? f[0] + TAU : f[0]; s.act = Math.round(f[1]); s.fr = f[2]; s.dmg = f[3]; s.ry = f[4]; s.el = f[6] > 0.5 ? 1 : 0; s.pw = r.b ? 1 : 0; s.bo = !!r.s; s.ax = r.ax; s.ay = r.ay; s.az = r.az; s.far = r.far; k.draw(s, dt);
      if (f[5] > 0.02 && r.far < 1200) { const R = sunR(f[5]); k.hand(0, _a); k.hand(1, _b); Kure.orb(Kure.GUNES, (_a.x + _b.x) / 2, Math.max(_a.y, _b.y) + 0.24 + R, (_a.z + _b.z) / 2, R, f[5], k.t, 1, Safak.glow(k.suit, false)); }
    } };
  }
  function pack(o) { o.a = S.m === YER; o.b = Y.pw > 0; o.s = S.bo; o.f = [Forms.wrap(S.ph), Y.act, Y.fr, st.dmg || 0, Y.ry, Y.sunOn ? Math.max(0.03, Y.sun) : 0, Y.el, S.ld > 0 ? 1 : S.sq > 0 ? 0.5 : 0]; }
  const cdSlot = (k, m) => [k > 0 ? Math.ceil(k) : '✓', 0, 1 - k / m], AD = [['IŞIN', 'GÜNEŞ', 'MIZRAK', 'DOĞUŞ'], ['KIYMIK', 'KARADELİK', 'ADIM', 'TUTULMA']];
  function gauge(k) { const v = Math.round(Player.speed * 3.6); k.dial(v, 'km/sa', clamp(Player.speed / uc.VB, 0, 1), Y.pw > 0 ? (Input.touch ? '★' : 'GÜÇ ') + Math.ceil(Y.pw) : (Input.touch ? '%' : 'DENGE %') + Math.floor(Y.mt * 100)); }
  const O = {
    build, prep, twin, pack, guest, guests, show, still, hero: true, lookY: 1.25, bust: [[0, 1.42, 0], [0.92, 0.92, 0.7]], mats: () => [me.mat], body: () => me, Kisi, wear(i) { if (me) me.wear(i); }, enter, step: uc.step, cam: uc.cam, eye: uc.eye, pose, S, Y, pos, vel, restY: BH, size: 0.6, camD: 5, cube: 0.075, get armor() { return Y.side ? 0.5 : 0.4; }, sun: 40, tall: true, spaceFire: false, bomb: true,
    get names() { return AD[Y.side]; }, slots: [() => (Y.side ? cdSlot(Y.c[1][0], SURD[0]) : cdSlot(Y.c[0][0], SUR[0])), () => (Y.side ? cdSlot(Y.c[1][1], SURD[1]) : [Math.floor(Y.ry + 1e-3), 12, Y.ry % 1]), () => (Y.side ? (Y.ecl > 0 ? [Math.ceil(Y.ecl) + ' sn', 0, Y.ecl / 9] : cdSlot(Y.c[1][2], SURD[2])) : cdSlot(Y.c[0][1], SUR[1]))], get fuelName() { return Y.side ? 'Gece' : 'Işık'; }, boostName: 'Atıl',
    hint: 'W baktığın yere uç · Boşluk yüksel, X alçal ve kon · Shift atıl (binaları deler) · H yüz değiştir · Sol tık, R (basılı tut), sağ tık, B: güçler', again: flip, refill() { S.en = 1; Y.ry = 12; for (const c of Y.c) c.fill(0); }, inside(on) { ins = on; S.ins = on; me.L.uKs.value.w = on ? 1 : 0; }, gauge, leave() { ins = false; uc.leave(); clear(); }
  };
  Forms.add('safak', O); return O;
})();
