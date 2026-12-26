'use strict';
/* Uçuş göstergeleri: nişangâh, hedef çerçeveleri, pusula, radar (tuval) + puan, görev, silah panelleri (DOM) */

const Hud = (() => {
  const COL = { line: '#f4f1e8', yellow: '#ffc914', red: '#ff5a48', orange: '#ffb04a', sky: '#7fd4e8', dark: 'rgba(0,0,0,.55)' };
  const F_TXT = '600 12px "Barlow Semi Condensed", sans-serif', F_NUM = '700 15px "B612 Mono", monospace', F_BIG = '700 21px "B612 Mono", monospace';
  const F_WARN = '900 30px "Big Shoulders Stencil", "Barlow Semi Condensed", sans-serif';
  let cv = null, ctx = null, W = 0, H = 0, dpr = 1, focal = 600;
  const el = {}, last = {};
  const pops = [], popEls = [];
  const banners = [];
  let bannerT = 0, bannerAge = 0, hitT = 0, shownScore = 0, warnBeep = 0, pullUp = false, domT = 0, time = 0, hintT = 0;
  const _p = new THREE.Vector3();
  let VX = 0, VY = 0, VZ = 0, SX = 0, SY = 0;
  let plateR = 0, layT = 0;        // görev levhasının sağ kenarı: pusula ona göre daralır
  let readyT = 0, ready = '', armed = false;   // üsse dönmek için neden var mı ('yeni': yükseltme alınabilir, 'hasar': gövde kötü)
  const boxes = [];                // bu karede çizilecek hedef çerçeveleri (yeniden kullanılır)

  const IDS = ['flightUi', 'hudMission', 'hudMissionTag', 'hudMissionText', 'hudMissionCount', 'hudThreatPips', 'hudScore', 'chipCombo', 'chipComboTxt', 'chipLow', 'chipCloud', 'chipBase',
    'hudBanner', 'hudBannerTitle', 'hudBannerSub', 'hudBoss', 'hudBossT', 'hudBossFill', 'hudFocus', 'hudFocusName', 'hudFocusFill',
    'hudHullFill', 'hudHullN', 'hudFuelFill', 'hudHull', 'hudFuel', 'slotGun', 'slotRocket', 'slotMissile', 'slotBomb', 'slotRocketN', 'slotMissileN', 'slotBombN',
    'slotRocketLoad', 'slotMissileLoad', 'slotBombLoad', 'popups', 'hudVignette', 'hudHint', 'formBar', 'slotGunN', 'slotGunLoad', 'slotGunT', 'slotRocketT', 'slotMissileT', 'slotBombT', 'hudFuelT', 'hudCam', 'tRocket', 'tMissile', 'tBomb', 'tBoost', 'tUp', 'tDown', 'tSiren', 'tBrake', 'tEvent', 'btnDrift', 'tDrift', 'drBox', 'drNeedle', 'drAng', 'drRow', 'drPts', 'drMul', 'drFill'];

  function init() {
    cv = $('hud'); ctx = Cizim.make(cv) || cv.getContext('2d');
    for (const id of IDS) el[id] = $(id);
    for (const id of ['btnDrift', 'tDrift']) { for (const t of ['mousedown', 'pointerdown', 'touchstart']) el[id].addEventListener(t, (e) => e.stopPropagation(), { passive: true }); el[id].addEventListener('click', () => { el[id].blur(); if (Game.state === 'play' && Player.form === 1) Input.press('drift'); }); }
    for (let i = 0; i < 14; i++) {
      const d = document.createElement('div');
      d.className = 'pop';
      d.innerHTML = '<b></b><span></span>';
      d.hidden = true;
      el.popups.appendChild(d);
      popEls.push({ d, b: d.firstChild, s: d.lastChild, used: false });
    }
    let pips = '';
    for (let i = 0; i < 10; i++) pips += '<i></i>';
    el.hudThreatPips.innerHTML = pips;
    el.formBar.innerHTML = Forms.LIST.map((f, i) => '<div class="fm"><kbd>' + Forms.keyOf(i) + '</kbd><b>' + (f.short || f.name) + '</b></div>').join('');
    resize();
  }

  function resize() {
    if (!cv) return;
    const w = cv.clientWidth | 0, h = cv.clientHeight | 0, r = Math.min(window.devicePixelRatio || 1, 2);
    if (w === W && h === H && r === dpr) return;
    W = w; H = h; dpr = r;
    cv.width = Math.max(2, Math.round(w * r)); cv.height = Math.max(2, Math.round(h * r));
  }

  /* DOM'a yalnızca değer değişince dokun */
  function set(id, v) { if (last[id] !== v) { last[id] = v; el[id].textContent = v; } }
  function cls(id, name, on) { const k = id + '.' + name; if (last[k] !== on) { last[k] = on; el[id].classList.toggle(name, on); } }
  function sty(id, prop, v) { const k = id + ':' + prop; if (last[k] !== v) { last[k] = v; el[id].style.setProperty(prop, v); } }
  function show(id, on) { const k = id + '#'; if (last[k] !== on) { last[k] = on; el[id].hidden = !on; } }

  /* Dünya noktası -> ekran. Kameranın arkasındaysa false */
  function view(x, y, z) {
    const cam = Gfx.camera;
    _p.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    VX = _p.x; VY = _p.y; VZ = _p.z;
    if (VZ > -0.5) return false;
    _p.applyMatrix4(cam.projectionMatrix);
    SX = (_p.x * 0.5 + 0.5) * W; SY = (-_p.y * 0.5 + 0.5) * H;
    return true;
  }

  /* Tuvale yol (çizgi, yay) çizmek zayıf ekran kartlarında pahalıdır: her karede onlarca yol, kare süresini 3-4 ms uzatıyordu.
     Bu yüzden düz çizgiler dikdörtgenle (tarayıcı hepsini tek seferde çizer), yuvarlak şekiller ise
     bir kez hazırlanıp her karede yalnızca kopyalanan küçük resimlerle çizilir. */
  const sprites = {};
  function sprite(key, w, h, paint) {
    const k = key + '@' + dpr;
    let s = sprites[k];
    if (!s) {
      const c = document.createElement('canvas');
      c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
      const g = Cizim.soft(c);
      g.setTransform(dpr, 0, 0, dpr, c.width / 2, c.height / 2);      // (0,0) resmin ortası
      g.lineCap = 'butt'; g.lineJoin = 'miter';
      paint(g);
      s = sprites[k] = { c, w: c.width / dpr, h: c.height / dpr };
    }
    return s;
  }
  function stamp(s, x, y) { ctx.drawImage(s.c, Math.round((x - s.w / 2) * dpr) / dpr, Math.round((y - s.h / 2) * dpr) / dpr, s.w, s.h); }
  function outline(g, color, w) { g.strokeStyle = COL.dark; g.lineWidth = w + 2; g.stroke(); g.strokeStyle = color; g.lineWidth = w; g.stroke(); }
  function base() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  /* (x,y) merkezli, açıyla döndürülmüş çizim düzlemi; iş bitince base() */
  function turn(x, y, ang) { const c = Math.cos(ang) * dpr, s = Math.sin(ang) * dpr; ctx.setTransform(c, s, -s, c, x * dpr, y * dpr); }

  const crossSprite = (hot) => sprite(hot ? 'crossY' : 'crossW', 52, 52, (g) => {
    const col = hot ? COL.yellow : COL.line;
    g.beginPath(); g.arc(0, 0, 13, 0, TAU);
    g.moveTo(-23, 0); g.lineTo(-13, 0); g.moveTo(13, 0); g.lineTo(23, 0); g.moveTo(0, -23); g.lineTo(0, -13);
    outline(g, col, 1.6);
    g.beginPath(); g.arc(0, 0, 1.8, 0, TAU); g.fillStyle = col; g.fill();
  });
  const ccipSprite = () => sprite('ccip', 40, 40, (g) => {
    g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.moveTo(-17, 0); g.lineTo(-5, 0); g.moveTo(5, 0); g.lineTo(17, 0); g.moveTo(0, -17); g.lineTo(0, -5);
    outline(g, COL.sky, 1.5);
  });
  const arrowSprite = () => sprite('arrow', 30, 24, (g) => {
    g.beginPath(); g.moveTo(12, 0); g.lineTo(-7, -8); g.lineTo(-2, 0); g.lineTo(-7, 8); g.closePath();
    g.fillStyle = COL.yellow; g.fill(); g.strokeStyle = COL.dark; g.lineWidth = 1.5; g.stroke();
  });
  const pointerSprite = () => sprite('pointer', 14, 12, (g) => {
    g.beginPath(); g.moveTo(0, -4); g.lineTo(-5, 4); g.lineTo(5, 4); g.closePath(); g.fillStyle = COL.yellow; g.fill();
  });
  const radarSprite = (R) => sprite('radar' + R, R * 2 + 6, R * 2 + 6, (g) => {
    g.beginPath(); g.arc(0, 0, R, 0, TAU);
    g.fillStyle = 'rgba(10,12,14,.5)'; g.fill();
    g.strokeStyle = 'rgba(244,241,232,.55)'; g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.arc(0, 0, R * 0.5, 0, TAU);
    g.moveTo(0, -R); g.lineTo(0, R); g.moveTo(-R, 0); g.lineTo(R, 0);
    g.strokeStyle = 'rgba(244,241,232,.16)'; g.lineWidth = 1; g.stroke();
  });
  /* fare imleci (nişangâhtan ayrı düştüğünde), burnun gösterdiği yer ve üs simgesi */
  const cursorSprite = () => sprite('cursor', 30, 30, (g) => {
    g.beginPath(); g.arc(0, 0, 10, 0, TAU); outline(g, COL.line, 1.6);
    g.beginPath(); g.arc(0, 0, 1.7, 0, TAU); g.fillStyle = COL.line; g.fill();
  });
  const noseSprite = () => sprite('nose', 36, 16, (g) => {
    g.beginPath(); g.moveTo(-15, -2); g.lineTo(-6, -2); g.lineTo(0, 4); g.lineTo(6, -2); g.lineTo(15, -2); outline(g, COL.line, 1.5);
  });
  const baseSprite = () => sprite('base', 22, 28, (g) => {
    g.fillStyle = COL.dark; g.fillRect(-8, -12, 16, 24);
    g.fillStyle = COL.sky; g.fillRect(-7, -11, 14, 22);
    g.fillStyle = '#0e2026'; for (const y of [-9, -2, 5]) g.fillRect(-1, y, 2, 4);
  });
  /* İsabet yönü yayı: çemberin tepesindeki parça; oy = çember merkezinin resim ortasına uzaklığı */
  function hitArcSprite(r) {
    const hh = Math.ceil(r * (1 - Math.cos(0.3))) + 14, oy = r - hh / 2 + 7;
    const s = sprite('hitArc' + r, Math.ceil(2 * r * Math.sin(0.3)) + 12, hh, (g) => {
      g.beginPath(); g.arc(0, oy, r, -Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3); g.strokeStyle = COL.red; g.lineWidth = 6; g.stroke();
    });
    s.oy = oy;
    return s;
  }
  const meSprite = () => sprite('me', 14, 16, (g) => {
    g.beginPath(); g.moveTo(0, -6); g.lineTo(4.5, 5); g.lineTo(0, 2.5); g.lineTo(-4.5, 5); g.closePath(); g.fillStyle = COL.line; g.fill();
  });

  /* Yazılar sıraya alınır ve karenin sonunda topluca çizilir: araya girmedikleri için dikdörtgenler tek seferde çizilebilir */
  const texts = [];
  let nt = 0;
  /* Büyük yazılar 3D göstergelerde kabartma harf olur (yazı tipi → harf yüksekliği, şablon mu) */
  const BIG3 = () => big3 || (big3 = new Map([[F_SPD, [33]], [F_SPD2, [24]], [F_BIG, [16]], [F_WARN, [24, 1]], [HK.F_HEAD, [17, 1]]])); let big3 = null, tx3 = false;
  function txt(s, x, y, color, font, al) {
    if (tx3) { const q = BIG3().get(font); if (q) { Hud3D.text(s, x, y, q[0], color, al, q[1]); return; } }
    const o = texts[nt] || (texts[nt] = { s: '', x: 0, y: 0, c: '', f: '', a: 1, l: 'center' });
    nt++;
    o.s = s; o.x = x; o.y = y; o.c = color; o.f = font; o.a = ctx.globalAlpha; o.l = al || 'center';
  }
  function flushText() {
    if (ctx.gl) { for (let i = 0; i < nt; i++) { const o = texts[i]; ctx.text(o.s, o.x, o.y, o.c, o.f, o.l, o.a, dpr); } nt = 0; ctx.end(); return; }
    ctx.textAlign = 'center';
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
    let font = '', col = '', al = 'center';
    for (let i = 0; i < nt; i++) { const o = texts[i]; if (o.f !== font) ctx.font = font = o.f; if (o.l !== al) ctx.textAlign = al = o.l; ctx.globalAlpha = o.a; ctx.strokeText(o.s, o.x, o.y); }
    for (let i = 0; i < nt; i++) { const o = texts[i]; if (o.f !== font) ctx.font = font = o.f; if (o.l !== al) ctx.textAlign = al = o.l; if (o.c !== col) ctx.fillStyle = col = o.c; ctx.globalAlpha = o.a; ctx.fillText(o.s, o.x, o.y); }
    ctx.globalAlpha = 1;
    nt = 0;
  }
  /* Koyu kenarlı düz çizgi: döndürülmüş iki dikdörtgen */
  function line(x0, y0, x1, y1, w, color) {
    const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy);
    if (l < 0.5) return;
    const c = dx / l * dpr, s = dy / l * dpr;
    ctx.setTransform(c, s, -s, c, x0 * dpr, y0 * dpr);
    ctx.fillStyle = COL.dark; ctx.fillRect(-1, -w / 2 - 1, l + 2, w + 2);
    ctx.fillStyle = color; ctx.fillRect(0, -w / 2, l, w);
    base();
  }
  /* Hedef çerçevesinin dört köşesi (o: koyu kenar payı). Renk ve saydamlık çağırandan gelir */
  function corners(x, y, r, w, o) {
    const k = r * 0.45, t = w + o * 2, a = k + w / 2 + o * 2;
    const L = x - r - w / 2 - o, R = x + r + w / 2 + o, T = y - r - w / 2 - o, B = y + r + w / 2 + o;
    ctx.fillRect(L, T, a, t); ctx.fillRect(L, T, t, a);
    ctx.fillRect(R - a, T, a, t); ctx.fillRect(R - t, T, t, a);
    ctx.fillRect(R - a, B - t, a, t); ctx.fillRect(R - t, B - a, t, a);
    ctx.fillRect(L, B - t, a, t); ctx.fillRect(L, B - a, t, a);
  }
  /* Merkezi (cx,cy) olan kare çerçeve: yarı kenar h, çizgi kalınlığı w, kenar payı o */
  function frameRects(cx, cy, h, w, o) {
    const a = h + w / 2 + o, t = w + 2 * o, n = 2 * a;
    ctx.fillRect(cx - a, cy - a, n, t); ctx.fillRect(cx - a, cy + a - t, n, t);
    ctx.fillRect(cx - a, cy - a, t, n); ctx.fillRect(cx + a - t, cy - a, t, n);
  }
  /* Dolu sarı baklava (görev işareti): 45° döndürülmüş kare */
  function gem(x, y, r) {
    const h = r * Math.SQRT1_2;
    turn(x, y, Math.PI / 4);
    ctx.fillStyle = COL.dark; ctx.fillRect(-h - 1.4, -h - 1.4, 2 * h + 2.8, 2 * h + 2.8);
    ctx.fillStyle = COL.yellow; ctx.fillRect(-h, -h, 2 * h, 2 * h);
    base();
  }
  function distText(d) { return d >= 1000 ? (d / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(d / 10) * 10 + ' m'; }

  function popup(x, y, z, text, sub, low) {
    if (Hud3D.on) { Hud3D.popup(x, y, z, text, sub, low); return; }
    let slot = null;
    for (const p of popEls) if (!p.used) { slot = p; break; }
    if (!slot) { const old = pops.shift(); if (!old) return; slot = old.slot; }
    slot.used = true;
    slot.b.textContent = text; slot.s.textContent = sub || '';
    slot.d.classList.toggle('low', !!low);
    pops.push({ slot, x, y, z, t: 0 });
  }
  function banner(title, sub, tone) {
    const b = { title, sub: sub || '', tone: tone || 'info' };
    /* aynı türden bekleyen duyuru varsa (ör. iki tehdit seviyesi art arda) yalnızca sonuncusu kalsın */
    const head = title.replace(/[0-9]+$/, '');
    for (let i = banners.length - 1; i >= 0; i--) if (banners[i].title.replace(/[0-9]+$/, '') === head && /[0-9]$/.test(title)) banners.splice(i, 1);
    if (banners.length > 3) banners.shift();
    banners.push(b);
    /* ekrandaki duyuru yeterince göründüyse sıradakine yer aç */
    if (bannerT > 0) bannerT = Math.min(bannerT, Math.max(0.2, 1.5 - bannerAge));
  }
  function hitMark() { hitT = 0.13; }
  /* biçim şeridi: değişince birkaç saniye tüm makineler görünür, sonra yalnızca kullanılan kalır */
  let formT = 0, camT = 0;
  const CAMS = ['DIŞ KAMERA', 'İÇ KAMERA', 'BURUN KAMERASI'];
  function formChange() { formT = 4; domT = 0; const k = el.formBar.children; for (let i = 0; i < k.length; i++) { k[i].classList.toggle('sel', i === Player.form); k[i].classList.toggle('no', i > 0 && !Forms.impl[i]); } arms(); }
  /* Silahların ve gücün adları */
  function arms() { const f = Player.F || Forms.LIST[0], n = (Player.form && Forms.impl[Player.form].names) || ['TOP', 'ROKET', 'FÜZE', 'BOMBA'], kb = (Player.form && Forms.impl[Player.form].fuelName) || 'Art yakıcı'; set('slotGunT', n[0]); set('slotRocketT', n[1]); set('slotMissileT', n[2]); set('slotBombT', n[3]); set('hudFuelT', kb); touchNames(f, n, kb); }
  /* dokunmatik düğmeler kullanılan makinenin silah ve kumanda adlarını taşır */
  const UPN = { car: 'EL FRENİ', sub: 'DAL / ÇIK', mech: 'ZIPLA', archer: 'ZIPLA', agoren: 'SALLAN' };
  function touchNames(f, n, kb) {
    document.body.dataset.m = f.id; const t = (id, s) => { set(id, s); cls(id, 'long', s.length > 6); };
    t('tRocket', n[1] || ''); t('tMissile', n[2] || ''); t('tBomb', n[3] || ''); set('tSiren', f.id === 'safak' ? 'YÜZ' : 'SİREN'); t('tUp', UPN[f.id] || 'YÜKSEL'); t('tDown', f.id === 'jet' ? 'FREN' : f.id === 'agoren' ? 'DALIŞ' : 'ALÇAL'); t('tBoost', f.id === 'jet' ? 'HIZ' : ((Forms.impl[Player.form] || 0).boostName || kb).toLocaleUpperCase('tr'));
  }
  function touchState() {
    const g = (id, s) => { show(id, !last[s + '.gone']); cls(id, 'off', !!last[s + '.off'] || !!last[s + '.empty']); };
    g('tRocket', 'slotRocket'); g('tMissile', 'slotMissile'); g('tBomb', 'slotBomb'); const e = Events.prompt; show('tEvent', !!e); if (e) set('tEvent', e);
  }
  /* Drift düğmesi, kayma açısı ve puan zinciri */
  function drift() {
    const S = Car.S, on = Save.opt.drift || S.dm, d = clamp(-S.drift * 57.3, -58, 58), free = !Events.on; cls('btnDrift', 'on', on); cls('tDrift', 'on', on); if (last.drP !== on) { last.drP = on; el.btnDrift.setAttribute('aria-pressed', on); }
    if (Input.touch) { sty('tBrake', '--v', clamp(S.bp, 0, 1).toFixed(2)); cls('tBrake', 'abs', S.absK > 0.15); }
    show('drBox', on && !Input.touch); if (!on || Input.touch) return;
    const r = Math.round(d); if (last.drR !== r) { last.drR = r; el.drNeedle.setAttribute('transform', 'rotate(' + r + ' 100 92)'); set('drAng', Math.abs(r) + '°'); }
    show('drRow', free); if (free) { set('drPts', fmtNum(Math.round(S.pts / 10) * 10)); set('drMul', '×' + S.mult); } sty('drFill', '--v', free ? clamp(S.chainT / 1.1, 0, 1).toFixed(2) : '0'); cls('drBox', 'hot', S.chain > 0);
  }
  function camName(i) { camT = 1.6; set('hudCam', CAMS[i]); show('hudCam', true); }
  function hint(seconds) { hintT = seconds; }

  /* Teker yerden kesildi: ilk uçuşlarda kumandanın oyuncuya geçtiğini söyle */
  function lift() { if (hintT > 0) banner('KUMANDA SENDE', Input.mouse ? 'Uçak imlecin gösterdiği yere döner' : (Input.touch ? 'Çubukla yönlendir' : 'W/S burun · A/D dönüş'), 'info'); }

  /* Üsse dönmeye değer mi? */
  function needBase() {
    const P = Player, d = Save.data; if (Events.on || Online.on) return '';
    if ((P.phase !== 'fly' && P.phase !== 'drive') || P.auto || P.approach || !P.alive) return '';
    if (P.hp < P.maxHp * 0.4) return 'hasar';
    for (const u of UPGRADES) { const lv = d.up[u.id] || 0; if (lv < u.max && d.bank >= u.costs[lv]) return 'yeni'; }
    return '';
  }

  function reset() {
    for (const p of pops) { p.slot.used = false; p.slot.d.hidden = true; }
    formChange(); formT = 7; camT = 0; pops.length = 0; banners.length = 0; bannerT = 0; bannerAge = 0; layT = 0; hitT = 0; shownScore = 0; pullUp = false; hintT = 0; readyT = 0; ready = ''; armed = false;
    if (el.hudBanner) el.hudBanner.classList.remove('on'); Hud3D.reset();
    if (ctx) ctx.clearRect(0, 0, cv.width, cv.height);
  }

  /* ---------------- DOM panelleri ---------------- */
  function dom(dt) {
    const P = Player, S = World.S;
    if (!S) return;
    /* puan sayacı */
    if (shownScore !== S.score) {
      const d = S.score - shownScore;
      shownScore = Math.abs(d) < 6 ? S.score : shownScore + d * Math.min(1, dt * 9);
    }
    set('hudScore', fmtNum(shownScore));

    /* bildirim şeridi */
    if (bannerT > 0) { bannerT -= dt; bannerAge += dt; if (bannerT <= 0) { el.hudBanner.classList.remove('on'); if (Hud3D.on) Hud3D.bannerOff(); } }
    else if (banners.length) {
      const b = banners.shift();
      el.hudBannerTitle.textContent = b.title; el.hudBannerSub.textContent = b.sub;
      el.hudBanner.className = 'on ' + b.tone; if (Hud3D.on) Hud3D.banner(b.title, b.sub, b.tone);
      bannerT = banners.length ? 1.5 : 2.7; bannerAge = 0;
    }

    /* puan balonları */
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i];
      p.t += dt;
      if (p.t > 1.5) { p.slot.used = false; p.slot.d.hidden = true; pops.splice(i, 1); continue; }
      if (view(p.x, p.y, p.z)) {
        p.slot.d.hidden = false;
        p.slot.d.style.transform = 'translate(' + SX.toFixed(0) + 'px,' + (SY - 20 - p.t * 46).toFixed(0) + 'px) translate(-50%,-100%)';
        p.slot.d.style.opacity = p.t < 0.9 ? '1' : String(Math.max(0, 1 - (p.t - 0.9) / 0.6));
      } else p.slot.d.hidden = true;
    }
    sty('hudVignette', 'opacity', Math.min(1, P.hurtFlash * 0.6 + (P.alive && P.hp < P.maxHp * 0.3 ? 0.28 + 0.14 * Math.sin(time * 6) : 0)).toFixed(2));

    domT -= dt;
    if (domT > 0) return;
    domT = 0.08;

    const m = S.mission;
    if (Events.on) { set('hudMissionTag', Events.E.def.name); set('hudMissionText', Events.text()); set('hudMissionCount', Events.count()); }
    else if (m && !World.calm) {
      set('hudMissionTag', 'GÖREV ' + S.missionIdx);
      set('hudMissionText', m.def.text(m.need));
      set('hudMissionCount', m.need > 1 ? m.got + '/' + m.need : '');
    } else if (Polis.role()) { const q = Polis.text(); set('hudMissionTag', q[0]); set('hudMissionText', q[1]); set('hudMissionCount', Polis.S.n ? Polis.S.n + ' araç' : ''); }
    else if (World.calm) { set('hudMissionTag', 'SERBEST DOLAŞMA'); const n = Defter.count, more = S.time >= 14 && n < Defter.TOTAL; set('hudMissionText', S.time < 14 ? (Polis.armed() ? 'Polis devriyede' : 'Düşman yok') + (World.gentle ? ', hasar yok' : ', hasar açık') : more ? (Input.touch ? 'Keşif defteri' : 'Keşif defteri\u00a0·\u00a0J') : ''); set('hudMissionCount', more ? n + '/' + Defter.TOTAL : ''); }
    else {
      set('hudMissionTag', 'SORTİ');
      set('hudMissionText', S.missionsDone ? 'Yeni görev geliyor…' : 'Hedefleri vur, puan topla');
      set('hudMissionCount', '');
    }
    cls('hudMission', 'flash', !!(m && m.flash > 0)); if (last.gezi !== World.calm) { last.gezi = World.calm; document.body.classList.toggle('gezi', last.gezi); } { const h = World.calm && !World.gentle; if (last.hasar !== h) { last.hasar = h; document.body.classList.toggle('hasar', h); } }
    sty('hudThreatPips', '--n', String(S.threat));
    const pipEls = el.hudThreatPips.children;
    if (last.threatN !== S.threat) { last.threatN = S.threat; for (let i = 0; i < pipEls.length; i++) pipEls[i].className = i < S.threat ? 'on' : ''; }

    const combo = S.combo > 1 && S.comboT > 0;
    cls('chipCombo', 'on', combo);
    if (combo) { set('chipComboTxt', 'KOMBO ×' + World.comboMult().toFixed(2).replace('.', ',')); sty('chipCombo', '--v', (S.comboT / 5).toFixed(2)); }
    cls('chipLow', 'on', P.lowAlt && !World.calm); cls('chipCloud', 'on', P.hidden && !World.calm);
    readyT -= 0.08;
    if (readyT <= 0) {
      readyT = 0.4;
      const r = World.calm ? '' : needBase();
      if (r === 'yeni' && ready === '' && armed) { armed = false; banner('YÜKSELTME HAZIR', Input.touch ? 'ÜS düğmesiyle otomatik iniş yap' : 'G: otomatik iniş · istersen piste kendin in', 'info'); }
      if (r === '' && (P.phase === 'fly' || P.phase === 'drive') && !P.auto) armed = true;
      ready = r;
      cls('chipBase', 'on', !!r); cls('chipBase', 'bad', r === 'hasar');
      if (r) set('chipBase', (r === 'hasar' ? 'GÖVDE HASARLI' : 'YÜKSELTME HAZIR') + (Input.touch ? '' : ' · G: ÜSSE DÖN'));
    }

    sty('hudHullFill', '--v', clamp(P.hp / P.maxHp, 0, 1).toFixed(3));
    set('hudHullN', String(Math.max(0, Math.ceil(P.hp))));
    cls('hudHull', 'low', P.hp < P.maxHp * 0.3);
    sty('hudFuelFill', '--v', clamp(P.fuel / P.tank, 0, 1).toFixed(3));
    cls('hudFuel', 'burn', P.boosting);

    const F = P.form ? Forms.impl[P.form] : null, sl = F && F.slots, s0 = F && F.slot0 ? F.slot0() : null;
    set('slotGunN', s0 ? (s0[1] ? s0[0] + '/' + s0[1] : String(s0[0])) : '∞'); sty('slotGunLoad', '--v', s0 ? clamp(s0[2], 0, 1).toFixed(2) : '0'); cls('slotGun', 'empty', !!s0 && s0[0] === 0);
    slot('Rocket', P.rkMax, P.rk, P.rkT, Save.stat('rocket'), sl && sl[0]);
    slot('Missile', P.msMax, P.ms, P.msT, Save.stat('missile'), sl && sl[1]);
    slot('Bomb', P.bmMax, P.bm, P.bmT, Save.stat('bomb'), F ? (sl && sl[2]) || 'yok' : null);
    if (formT > 0) formT -= 0.08; cls('formBar', 'open', formT > 0); if (camT > 0) { camT -= 0.08; if (camT <= 0) show('hudCam', false); }
    if (P.form === 1) drift(); cls('slotGun', 'fire', P.gunFlash > 0); document.body.classList.toggle('ev-calm', Events.on && Events.calm()); if (Input.touch) touchState();

    const boss = World.boss || (typeof Colossus !== 'undefined' && Colossus.S.on && Colossus.S.e && Colossus.S.e.alive ? Colossus.S.e : null); if (boss) set('hudBossT', boss.kind === 'colossus' ? 'ÇELİK DEV' : 'ZEPLİN');
    show('hudBoss', !!boss);
    if (boss) sty('hudBossFill', '--v', clamp(boss.hp / boss.maxHp, 0, 1).toFixed(3));
    const f = S.focus && S.focus.alive ? S.focus : null, fb = S.focusB && S.focusB.alive ? S.focusB : null;
    show('hudFocus', !!(f || fb) && !(f && f.kind === 'boss'));
    if (f) { set('hudFocusName', f.K.name); sty('hudFocusFill', '--v', clamp(f.hp / f.maxHp, 0, 1).toFixed(3)); }
    else if (fb) { set('hudFocusName', fb.kind); sty('hudFocusFill', '--v', clamp(fb.hp / fb.maxHp, 0, 1).toFixed(3)); }

    if (hintT > 0) {
      hintT -= 0.08;
      set('hudHint', P.form ? (Forms.impl[P.form].hint || '') : Input.pad ? 'A ateş · Haç tuşu makine değiştirir · Y kamera · Menü duraklat' : Input.mouse ? '1-0, -, ' + Forms.keyOf(11) + ' ve ' + Forms.keyOf(12) + ' makine değiştir · C kamera · Uçak imleci izler · Sol tık ateş · Sağ tık füze · Shift art yakıcı · G üsse dön · P duraklat' : 'W/S burun · A/D dönüş · Boşluk ateş · Shift art yakıcı · G üsse dön · P duraklat');
      show('hudHint', true);
    } else show('hudHint', false);
    layT -= 0.08;
    if (layT <= 0) { layT = 0.5; plateR = el.hudMission.getBoundingClientRect().right; }
  }
  /* own: makinenin kendi silah bilgisi [adet, en çok, doluluk 0..1] ya da 'yok' */
  function slot(name, max, n, t, st, own) {
    const id = 'slot' + name;
    if (own) { const x = typeof own === 'function' ? own() : own; if (x === 'yok') { cls(id, 'gone', true); return; } cls(id, 'gone', false); cls(id, 'off', false); set(id + 'N', World.calm && x[1] && typeof x[0] === 'number' ? '∞' : x[1] ? x[0] + '/' + x[1] : String(x[0])); cls(id, 'empty', x[0] === 0); sty(id + 'Load', '--v', clamp(x[2], 0, 1).toFixed(2)); return; }
    cls(id, 'gone', false);
    cls(id, 'off', !st);
    set(id + 'N', st ? (World.calm ? '∞' : n + '/' + max) : '—');
    cls(id, 'empty', !!st && n === 0);
    sty(id + 'Load', '--v', st && n < max ? clamp(t / st.reload, 0, 1).toFixed(2) : '0');
  }

  /* ---------------- tuval ---------------- */
  function draw(dt) {
    const P = Player, S = World.S, cam = Gfx.camera;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    nt = 0;
    if (!S) return;
    focal = H / (2 * Math.tan(cam.fov * DEG / 2));
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter'; ctx.textBaseline = 'middle';
    const cx = W / 2, cy = H / 2;
    const small = W < 700, h3 = Hud3D.on; if (h3) Hud3D.begin(W, H); tx3 = h3;

    const F = P.form ? Forms.impl[P.form] : null, drive = !!F, cabin = P.cam === 1;
    /* ufuk çizgileri; kokpitte yalnızca HUD camının içinde, yeşil */
    const G = cabin && !drive && P.alive && Cockpit.glass.ok ? Cockpit.glass : null, gx0 = G ? (G.x0 * 0.5 + 0.5) * W : 0, gx1 = G ? (G.x1 * 0.5 + 0.5) * W : 0, gy0 = G ? (0.5 - G.y1 * 0.5) * H : 0, gy1 = G ? (0.5 - G.y0 * 0.5) * H : 0;
    if (P.alive && !drive && (G || !cabin || P.phase !== 'fly')) {
      const hx = Math.sin(P.heading * DEG), hz = -Math.cos(P.heading * DEG), LC = G ? '#8dffb8' : COL.line;
      if (G) { ctx.save(); ctx.beginPath(); ctx.rect(gx0 + 5, gy0 + 5, gx1 - gx0 - 10, gy1 - gy0 - 7); ctx.clip(); }
      ctx.globalAlpha = G ? 0.8 : P.cam === 2 ? 0.7 : 0.32;
      for (let a = -30; a <= 30; a += 10) {
        const ca = Math.cos(a * DEG), sa = Math.sin(a * DEG), wid = a === 0 ? 0.16 : 0.07;
        const dx = hx * ca, dy = sa, dz = hz * ca;
        if (!view(P.x + (dx - hz * wid) * 2000, P.y + dy * 2000, P.z + (dz + hx * wid) * 2000)) continue;
        const ax = SX, ay = SY;
        if (!view(P.x + (dx + hz * wid) * 2000, P.y + dy * 2000, P.z + (dz - hx * wid) * 2000)) continue;
        const gap = a === 0 ? 0.22 : 0.3, mx = (ax + SX) / 2, my = (ay + SY) / 2;
        const bx = SX, by = SY, lw = a === 0 ? 1.6 : 1.1;
        line(ax, ay, mx + (ax - mx) * gap, my + (ay - my) * gap, lw, LC);
        line(bx, by, mx + (bx - mx) * gap, my + (by - my) * gap, lw, LC);
        const tx = ax + (ax - mx) * 0.12, ty = ay + (ay - my) * 0.12; if (a !== 0 && !small && (!G || (tx > gx0 + 60 && tx < gx1 - 60 && ty > gy0 + 14 && ty < gy1 - 14))) txt(String(a), tx, ty, LC, F_TXT);
      }
      if (G) ctx.restore(); ctx.globalAlpha = 1;
    }

    /* hedef çerçeveleri */
    const ents = World.ents, aim = P.aimTarget, lock = P.lockTarget;
    let nb = 0, hot = null;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || e.kind === 'pod' || e.pal) continue;
      const ey = World.aimY(e);
      if (!view(e.x, ey, e.z)) continue;
      const d = -VZ, air = e.K.air;
      const pl = e.kind === 'oyuncu'; if (d > (pl ? 2600 : air ? 1700 : 1000)) continue;
      if (SX < -40 || SX > W + 40 || SY < -40 || SY > H + 40) continue;
      const o = boxes[nb] || (boxes[nb] = { x: 0, y: 0, r: 0, a: 0, c: '', w: 0, d: 0 });
      nb++;
      o.x = Math.round(SX * dpr) / dpr; o.y = Math.round(SY * dpr) / dpr; o.d = d;
      o.r = clamp(Math.max(e.r, e.K.h * 0.5) * 1.25 * focal / d, 8, e.kind === 'boss' ? 150 : 64);
      if (e === aim) { o.a = 1; o.c = COL.yellow; o.w = 2; hot = o; }
      else { o.a = clamp(1.25 - d / (air ? 1700 : 1000), 0.25, 0.9); o.c = pl ? e.col : air ? COL.red : COL.orange; if (pl) o.a = 0.95; o.w = pl ? 1.8 : 1.4; }
      if (h3) Hud3D.box(e.x, ey, e.z, o.r * d / focal, e === aim ? time * 0.9 : e.yaw || 0, o.c, o.a, o.w * 0.7 * d / focal);
    }
    /* önce bütün koyu kenarlar, sonra renkli çizgiler: hepsi dikdörtgen, tek seferde çizilir */
    ctx.fillStyle = COL.dark;
    if (!h3) { for (let i = 0; i < nb; i++) { const o = boxes[i]; ctx.globalAlpha = o.a; corners(o.x, o.y, o.r, o.w, 1); } for (let i = 0; i < nb; i++) { const o = boxes[i]; ctx.globalAlpha = o.a; ctx.fillStyle = o.c; corners(o.x, o.y, o.r, o.w, 0); } }
    ctx.globalAlpha = 1;
    if (hot) txt(distText(hot.d), hot.x, hot.y + hot.r + 11, COL.yellow, F_TXT);

    if (P.alive && P.phase === 'fly' && P.leftBase) baseMarks(P);

    /* görev işaretleri */
    const m = S.mission;
    if (m && m.marks && P.alive) {
      for (const t of m.marks) {
        if (!t.alive) continue;
        const ty = t.y + (t.K ? t.K.h * 0.5 : 0);
        const front = view(t.x, ty, t.z);
        const d = Math.hypot(t.x - P.x, ty - P.y, t.z - P.z);
        const inside = front && SX > 30 && SX < W - 30 && SY > 60 && SY < H - 60;
        if (inside) {
          const r = clamp(Math.max(t.r || 10, 6) * 1.25 * focal / Math.max(-VZ, 1), 10, 64);
          let yy = SY - r - 14, gx = SX;
          if (h3) { const k = -VZ / focal, gy2 = ty + (r + 15) * k; Hud3D.gem(t.x, gy2, t.z, 8 * k); if (view(t.x, gy2 + 5 * k, t.z)) { gx = SX; yy = SY - 1; } } else gem(gx, yy, 6.6);
          txt(distText(d), gx, yy - 15, COL.yellow, F_TXT);
        } else {
          let ux = VX, uy = -VY;
          const l = Math.hypot(ux, uy) || 1;
          ux /= l; uy /= l;
          if (l < 0.001) { ux = 0; uy = 1; }
          const tc = Input.touch, tall = W < 700 && H > W, rx = tc && !tall ? W / 2 - 222 : W / 2 - 46, ry = tc ? (tall ? H / 2 - 262 : H / 2 - 84) : H / 2 - 70, k = 1 / Math.max(Math.abs(ux) / rx, Math.abs(uy) / ry);
          const ay = cy + uy * k, low = tc ? 0 : clamp((ay - (H - 350)) / 60, 0, 1), ax = clamp(cx + ux * k, 46 + 272 * low, W - 46 - 258 * low);      // farede alt köşelerdeki göstergelerin içine girmez
          if (h3) Hud3D.arrow(ax, ay, VX / d, VY / d, VZ / d); else { const A = arrowSprite(); turn(ax, ay, Math.atan2(uy, ux)); ctx.drawImage(A.c, -A.w / 2, -A.h / 2, A.w, A.h); base(); }
          txt(distText(d), ax - ux * 30, ay - uy * 22, COL.yellow, F_TXT);
        }
      }
    }

    if (P.alive) {
      /* füze kilidi */
      if (lock && lock.alive && view(lock.x, World.aimY(lock), lock.z)) {
        const r = lerp(44, 20, P.lockProg), h = r * Math.SQRT1_2, lw = P.locked ? 2.4 : 1.6, lx = SX, ly = SY;
        if (h3) Hud3D.lock(lock.x, World.aimY(lock), lock.z, r * 1.12 * -VZ / focal, P.locked, P.lockProg); else {
          turn(lx, ly, Math.PI / 4 + (P.locked ? 0 : time * 4));          // baklava = 45° dönmüş kare çerçeve
          ctx.fillStyle = COL.dark; frameRects(0, 0, h, lw, 1);
          ctx.fillStyle = COL.red; frameRects(0, 0, h, lw, 0);
          base();
        }
        if (P.locked) txt('KİLİT', lx, ly - r - 12, COL.red, F_TXT);
      }

      /* bomba düşüş noktası */
      const c = P.ccip;
      if (c.valid && view(c.x, c.y, c.z)) {
        const bx = SX, by = SY;
        if (h3) Hud3D.bomb(c.x, c.y, c.z, (Save.stat('bomb') || { rad: 40 }).rad * 0.5); else stamp(ccipSprite(), bx, by);
        txt('BOMBA', bx, by + 22, COL.sky, F_TXT);
      }

      /* nişangâh: fareyle uçarken imlecin yerindedir; imleç topların dönebildiği açının dışına çıkarsa sınırda kalır, imleç ayrıca çizilir */
      const mouse = Input.mouse && Input.cur.live, air = P.phase === 'fly' || drive, mx = (Input.cur.x * 0.5 + 0.5) * W, my = (0.5 - Input.cur.y * 0.5) * H;
      let rx = mx, ry = my, on = mouse && air && !P.aimFree;
      if (air && !on && view(P.aimPx, P.aimPy, P.aimPz)) { rx = SX; ry = SY; on = true; }
      if (mouse) {
        if (!air || P.aimFree) stamp(cursorSprite(), mx, my);
        if (air && !drive && view(P.x + P.fx * 600, P.y + P.fy * 600, P.z + P.fz * 600) && Math.hypot(SX - rx, SY - ry) > 24) { ctx.globalAlpha = 0.7; stamp(noseSprite(), SX, SY); ctx.globalAlpha = 1; }
      }
      if (on && !Events.noArms()) {
        if (F && F.cross) F.cross(rx, ry, HK); else stamp(crossSprite(P.gunFlash > 0), rx, ry);
        if (hitT > 0) {
          hitT -= dt;
          turn(rx, ry, Math.PI / 4);                 // çapraz dört çizgi, dönmüş düzlemde eksenlere oturur
          ctx.fillStyle = COL.dark;
          ctx.fillRect(8.9, -2, 11.9, 4); ctx.fillRect(-20.8, -2, 11.9, 4); ctx.fillRect(-2, 8.9, 4, 11.9); ctx.fillRect(-2, -20.8, 4, 11.9);
          ctx.fillStyle = COL.yellow;
          ctx.fillRect(9.9, -1, 9.9, 2); ctx.fillRect(-19.8, -1, 9.9, 2); ctx.fillRect(-1, 9.9, 2, 9.9); ctx.fillRect(-1, -19.8, 2, 9.9);
          base();
        }
      }

      /* hız ve irtifa */
      if (F && F.gauge) F.gauge(HK, small, dt); else if (G) {
        const yy = (gy0 + gy1) / 2 - 6, c = '#8dffb8'; txt(String(Math.round(P.speed * 3.6)), gx0 + 32, yy, P.boosting ? COL.yellow : c, F_NUM); txt('km/sa', gx0 + 32, yy + 15, c, F_TXT); txt(String(Math.max(0, Math.round(P.agl))), gx1 - 32, yy, P.lowAlt ? COL.yellow : c, F_NUM); txt(P.lowAlt ? 'ALÇAK' : 'm', gx1 - 32, yy + 15, P.lowAlt ? COL.yellow : c, F_TXT);
      } else if (h3 && !Input.touch && !small) { const en = Save.stat('engine'); Hud3D.dial(Math.round(P.speed * 3.6), 'km/sa', clamp(P.speed / (en.boost * 1.04), 0, 1), Math.max(0, Math.round(P.agl)) + 'm', 0.94); } else {
        const off = Math.min(230, W * 0.24), fB = small ? F_NUM : F_BIG, dy = small ? 15 : 19;
        txt(String(Math.round(P.speed * 3.6)), cx - off, cy, P.boosting ? COL.yellow : COL.line, fB);
        txt('km/sa', cx - off, cy + dy, COL.line, F_TXT);
        txt(String(Math.max(0, Math.round(P.agl))), cx + off, cy, P.lowAlt ? COL.yellow : COL.line, fB);
        txt(P.lowAlt ? (small ? 'ALÇAK' : 'ALÇAK UÇUŞ') : 'irtifa m', cx + off, cy + dy, P.lowAlt ? COL.yellow : COL.line, F_TXT);
      }

      /* pusula: görev levhasıyla çakışmayacak kadar daralır; yer kalmazsa çizilmez (kuzey radarda da görünür) */
      const px = small ? 2.6 : 3.2, top = 28;
      const half = Math.min(46 * px, cx - plateR - 16);
      if (half >= 56 && !Events.on && h3) Hud3D.compass(clamp(half * (W < 1000 ? 0.9 : 1.05), 52, 165)); else if (half >= 56 && !Events.on) {
        const span = half / px;
        const h0 = Math.ceil((P.heading - span) / 5) * 5;
        ctx.fillStyle = COL.dark;
        for (let d = h0; d <= P.heading + span; d += 5) { const tl = d % 10 === 0 ? 9 : 5; ctx.fillRect(cx + (d - P.heading) * px - 1.6, top - tl - 1, 3.2, tl + 2); }
        ctx.fillStyle = COL.line;
        for (let d = h0; d <= P.heading + span; d += 5) { const tl = d % 10 === 0 ? 9 : 5; ctx.fillRect(cx + (d - P.heading) * px - 0.6, top - tl, 1.2, tl); }
        for (let d = Math.ceil((P.heading - span) / 30) * 30; d <= P.heading + span; d += 30) {
          const n = ((d % 360) + 360) % 360, x = cx + (d - P.heading) * px;
          const s = n === 0 ? 'K' : n === 90 ? 'D' : n === 180 ? 'G' : n === 270 ? 'B' : String(n / 10);
          txt(s, x, top - 18, n % 90 === 0 ? COL.yellow : COL.line, F_NUM);
        }
        stamp(pointerSprite(), cx, top + 7);
      }

      /* isabet yönü */
      if (P.dmgT > 0) {
        const A = hitArcSprite(Math.round(Math.min(W, H) * 0.2));
        ctx.globalAlpha = Math.min(1, P.dmgT);
        turn(cx, cy, P.dmgAng);                       // yay resmi tepede hazırlanır, isabet yönüne döndürülür
        ctx.drawImage(A.c, -A.w / 2, -A.oy - A.h / 2, A.w, A.h);
        base();
        ctx.globalAlpha = 1;
      }

      /* uyarılar */
      pullUp = false;
      if (P.inv <= 0 && air && !drive && !P.approach && !(P.auto && P.ap.stage === 1)) {
        const t = 1.25;
        if (P.y + P.vy * t < City.groundY(P.x + P.vx * t, P.z + P.vz * t) + 6 || City.segmentHit(P.x, P.y, P.z, P.x + P.vx * t, P.y + P.vy * t, P.z + P.vz * t)) pullUp = true;
      }
      const warn = pullUp ? 'YÜKSEL' : P.warn, yw = cy - Math.min(150, H * 0.16);      // uçağın üstüne binmesin diye ekran ortasının yukarısında
      if (warn) {
        if (Math.floor(time * 5) % 2 === 0) txt(warn, cx, yw, pullUp ? COL.red : COL.yellow, F_WARN);
        warnBeep -= dt;
        if (warnBeep <= 0) { Sfx.warn(); warnBeep = pullUp ? 0.3 : 0.7; }
      } else if (P.inv > 0 && P.invHit) { if (Math.floor(time * 3) % 2 === 0) txt('KORUMA', cx, yw, COL.sky, F_TXT); }
      else if (air) {
        const s = P.auto ? 'OTOMATİK İNİŞ' + (Input.touch ? '' : ' · G: İPTAL') : (P.approach ? 'İNİŞ · PİST ' + (P.appDir > 0 ? BASE.name0 : BASE.name1) + (P.gear < 1 ? ' · TAKIM İNİYOR' : ' · TAKIM AÇIK') : (P.zone && !World.calm ? 'ÜS HAVA SAHASI' : ''));
        const B = Hud3D.B, by = W < 700 && H > W ? 212 : 104, under = h3 && B.t >= 0 && yw > by - 12 && yw < by + B.h + 12;      // duyuru levhasının üstüne yazılmaz
        if (s && !under) txt(s, cx, yw, P.auto || P.approach ? COL.yellow : COL.sky, F_TXT);
      }
    }

    if (h3) { const tc = Input.touch || small, R = tc ? 50 : H < 640 ? 68 : 90, rc = !!(Events.race && !Race.R.plain); if (tc) Hud3D.radar(W - R * 1.26 - 8 - Ekran.safe.r, 92 + R + Ekran.safe.t, R, rc); else Hud3D.radar(R * 1.26 + 18, H - 90 - R * 0.92, R, rc); if (!Events.on && !World.calm) Hud3D.score(shownScore); }
    else if (Events.race && !Race.R.plain) { const s = small || Input.touch ? 92 : 150; if (Input.touch) Race.map(HK, W - 14 - s / 2 - Ekran.safe.r, 96 + s / 2 + Ekran.safe.t, s); else Race.map(HK, 16 + s / 2, H - 92 - s / 2, s); } else radar(small);
    Events.hud(HK, small); Chase.hud(HK, small); Polis.hud(HK, small); Online.hud(HK, small);
    if (h3) Hud3D.end(dt); tx3 = false;
    flushText();
  }

  /* Üssün yeri ve iniş yolu: süzülme hattı boyunca dizilmiş dikdörtgen kapılar */
  const gx = new Float32Array(4), gy = new Float32Array(4);
  function baseMarks(P) {
    const mid = (BASE.z0 + BASE.z1) / 2, dist = Math.hypot(P.x - BASE.x, P.z - mid);
    if (dist > 620 && !P.approach && view(BASE.x, 40, mid) && SX > 24 && SX < W - 24 && SY > 56 && SY < H - 60) {
      const x = SX, y = SY;
      stamp(baseSprite(), x, y); txt('ÜS ' + distText(dist), x, y + 22, COL.sky, F_TXT);
    }
    const dir = P.auto ? P.ap.dir : (P.fz > 0 ? 1 : -1), zT = P.touchZ(dir), s = (zT - P.z) * dir, off = Math.abs(P.x - BASE.x);
    if (s < 60 || s > 1500 || P.y > 420 || P.fz * dir < 0.72) return;
    if (!P.auto && !P.approach && (off > 60 + s * 0.24 || s > 1180)) return;
    const col = P.auto || P.approach ? COL.yellow : COL.line;
    for (let k = Math.floor((s - 70) / 130), n = 0; k >= 0 && n < 5; k--, n++) {
      const d = 60 + k * 130, z = zT - dir * d, y = Jet.GEAR_H + d * P.GLIDE;
      if (d > s - 20) continue;
      let ok = true;
      for (let i = 0; i < 4 && ok; i++) { ok = view(BASE.x + (i === 0 || i === 3 ? -17 : 17), i < 2 ? Math.max(0.6, y - 9) : y + 9, z); gx[i] = SX; gy[i] = SY; }
      if (!ok) continue;
      ctx.globalAlpha = 0.85 - n * 0.14;
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; line(gx[i], gy[i], gx[j], gy[j], n === 0 ? 2.2 : 1.5, col); }
      ctx.globalAlpha = 1;
    }
  }

  function radar(small) {
    const P = Player, S = World.S;
    const R = small || H < 420 ? 46 : 62, range = 1500, s = R / range;
    const tr = Input.touch || small;            // dar ekranda radar sağ üste, puanın altına geçer
    const cx = tr ? W - R - 14 - Ekran.safe.r : R + 18, cy = tr ? R + 78 + Ekran.safe.t : H - R - 96;
    const fl = Math.hypot(P.fx, P.fz) || 1, fx = P.fx / fl, fz = P.fz / fl;
    stamp(radarSprite(R), cx, cy);
    const put = (x, z, clampEdge) => {
      const dx = x - P.x, dz = z - P.z;
      let u = (dx * -fz + dz * fx) * s, v = (dx * fx + dz * fz) * s;
      const l = Math.hypot(u, v);
      if (l > R - 3) { if (!clampEdge) return false; u *= (R - 3) / l; v *= (R - 3) / l; }
      SX = cx + u; SY = cy - v;
      return true;
    };
    /* üs pisti: mavi şerit; menzil dışındaysa kenarda mavi kare */
    ctx.fillStyle = COL.sky;
    let near = 0;
    for (let z = BASE.z0; z <= BASE.z1; z += 55) if (put(BASE.x, z, false)) { near++; ctx.fillRect(SX - 1.4, SY - 1.4, 2.8, 2.8); }
    if (!near && put(BASE.x, (BASE.z0 + BASE.z1) / 2, true)) ctx.fillRect(SX - 3, SY - 3, 6, 6);
    const ents = World.ents;
    /* yer hedefleri: turuncu kare */
    ctx.fillStyle = COL.orange;
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || e.K.air || e.kind === 'pod') continue;
      if (e.kind === 'oyuncu') continue; if (put(e.x, e.z, !!e.K.chase)) { if (e.K.chase) { ctx.fillStyle = [COL.red, COL.yellow, COL.sky][Polis.side(e)]; ctx.fillRect(SX - 2.4, SY - 2.4, 4.8, 4.8); ctx.fillStyle = COL.orange; } else ctx.fillRect(SX - 1.6, SY - 1.6, 3.2, 3.2); }
    }
    ctx.fillStyle = COL.red;
    for (const b of World.hqs) if (b.alive && put(b.cx, b.cz, false)) frameRects(SX, SY, 3.5, 1.4, 0);
    /* hava hedefleri: kırmızı baklava (45° dönmüş düzlemde kare) */
    turn(cx, cy, Math.PI / 4);
    for (let i = 0; i < ents.length; i++) {
      const e = ents[i];
      if (!e.alive || !e.K.air || e.kind === 'pod' || e.kind === 'oyuncu') continue;
      if (!put(e.x, e.z, e.kind === 'boss')) continue;
      const u = SX - cx, v = SY - cy, h = e.kind === 'boss' ? 4.4 : (e.kind === 'balloon' ? 1.6 : 2.3);
      ctx.fillRect((u + v) * Math.SQRT1_2 - h, (v - u) * Math.SQRT1_2 - h, 2 * h, 2 * h);
    }
    base(); if (Online.crew) for (const e of ents) if (e.alive && e.kind === 'oyuncu' && put(e.x, e.z, true)) { ctx.fillStyle = '#0c0d0f'; ctx.fillRect(SX - 4.4, SY - 4.4, 8.8, 8.8); ctx.fillStyle = e.col; ctx.fillRect(SX - 3.2, SY - 3.2, 6.4, 6.4); }
    const m = S && S.mission;
    if (m && m.marks) for (const t of m.marks) if (t.alive && put(t.x, t.z, true)) gem(SX, SY, 5);
    ctx.fillStyle = '#c9f06a'; for (const q of Events.dots()) if (put(q.x, q.z, false)) { ctx.fillRect(SX - 3, SY - 0.9, 6, 1.8); ctx.fillRect(SX - 0.9, SY - 3, 1.8, 6); }
    for (const q of Defter.dots()) if (put(q.x, q.z, false)) txt('?', SX, SY, COL.yellow, F_TXT);
    /* kuzey işareti ve uçak */
    const nu = (0 * -fz + -1 * fx), nv = (0 * fx + -1 * fz);
    txt('K', cx + nu * (R + 9), cy - nv * (R + 9), COL.yellow, F_TXT);
    stamp(meSprite(), cx, cy);
  }

  /* Makinelerin kendi göstergeleri için çizim takımı */
  const HK = { get W() { return W; }, get H() { return H; }, get g() { return ctx; }, get time() { return time; }, txt, line, stamp, sprite, outline, turn, base, view, get sx() { return SX; }, get sy() { return SY; }, COL, F_TXT, F_NUM, F_BIG, F_WARN, get h3() { return tx3; }, rect(x, y, w, h, c) { if (tx3 && c.startsWith('rgba(8,10,12')) { Hud3D.plate(x, y, w, h); return; } ctx.fillStyle = c; ctx.fillRect(x, y, w, h); },
    clock(s, x, y, c, font, w) { if (tx3) { Hud3D.text(s, x, y, 19, c, 'center'); return; } let t = 0; for (const h of s) t += h === ':' || h === ',' ? w * 0.52 : w; let u = x - t / 2; for (const h of s) { const k = h === ':' || h === ',' ? w * 0.52 : w; txt(h, u + k / 2 + (h === ':' ? w * 0.27 : h === ',' ? w * 0.17 : 0), y, c, font); u += k; } },
    /* Pedallar: gaz ve fren çubukları (kol ve direksiyonda), ABS lambası, dururken P */
    pedals(gas, brk, abs, bars, park) {
      const x = Hud3D.on ? W - 256 : W - 252, y = Hud3D.on ? H - 130 : H - 122, h = 78; if (bars) for (const [i, v, c] of [[0, brk, COL.red], [1, gas, '#7fe08a']]) { ctx.fillStyle = 'rgba(8,10,12,.55)'; ctx.fillRect(x - 16 + i * 11 - 1, y - h - 1, 9, h + 2); ctx.fillStyle = c; ctx.fillRect(x - 16 + i * 11, y - h * clamp(v, 0, 1), 7, h * clamp(v, 0, 1)); }
      const lx = bars ? x - 42 : x - 10; if (abs > 0.12) { HK.rect(lx - 19, y - 18, 38, 18, 'rgba(8,10,12,.62)'); txt('ABS', lx, y - 8, Math.sin(time * 42) > -0.3 ? COL.yellow : '#7a6a2a', F_TXT); } else if (park) { HK.rect(lx - 13, y - 18, 26, 18, 'rgba(8,10,12,.62)'); txt('P', lx, y - 8, '#7fe08a', F_TXT); }
    },
    /* dijital kadran: hız, vites/birim ve devir şeridi (sağ altta, silahların üstünde) */
    dial(sp, unit, k, tag, red) {
      if (Hud3D.on && !Input.touch) { Hud3D.dial(sp, unit, k, tag, red); return; }
      /* dokunmatikte kadran, soldaki küçük düğmelerin altına; dik ekranda sağ alttaki düğmelerin üstüne geçer */
      const touch = Input.touch, tall = touch && W < 700 && H > W, n = 26, w = 7, s = touch ? (H < 380 ? 0.68 : 0.8) : 1, x0 = touch && !tall ? 26 + Ekran.safe.l : W - 26 - n * w * s - (touch ? Ekran.safe.r : 0), y = touch ? (tall ? H - (Player.form === 1 && !Input.safety ? 335 : [262, 206, 206, 206, 206, 232, 232, 262, 262, 262, 232, 262, 262][Player.form] || 262) - Ekran.safe.b : 148 + 66 * s + Ekran.safe.t) : H - 126;
      HK.rect(x0 - (touch && !tall ? 2 : 10), y - 66 * s, n * w * s + (touch ? 26 : 20), 78 * s + 8, 'rgba(8,10,12,.5)');
      for (let i = 0; i < n; i++) { const u = i / n, on = u < k, h = (5 + 9 * u) * s; ctx.fillStyle = on ? (u > (red || 0.86) ? COL.red : u > 0.68 ? COL.yellow : COL.line) : 'rgba(244,241,232,.2)'; ctx.fillRect(x0 + i * w * s, y + 9 - h, (w - 2) * s, h); }
      txt(String(sp), x0 + n * w * s * 0.42, y - 32 * s, COL.line, s < 1 ? F_SPD2 : F_SPD); txt(unit, x0 + n * w * s * 0.42, y - 9 * s, COL.sky, F_TXT); if (tag !== undefined) txt(tag, x0 + n * w * s * 0.86, y - 30 * s, COL.yellow, String(tag).length > 4 ? F_SPD3 : F_SPD2);
    } };
  const F_SPD = '700 44px "B612 Mono", monospace', F_SPD2 = '700 32px "B612 Mono", monospace', F_SPD3 = '700 19px "B612 Mono", monospace';
  HK.F_SPD = F_SPD; HK.F_SPD2 = F_SPD2; HK.F_HEAD = '900 21px "Big Shoulders Stencil", "Barlow Semi Condensed", sans-serif';

  /* Makine şeridine modellerin gerçek resimleri (menüde çekilmişse) */
  function pics() { const k = el.formBar.children; for (let i = 0; i < k.length; i++) { if (k[i].querySelector('canvas')) continue; const c = Vitrin.photo(i); if (c) { k[i].insertBefore(c, k[i].lastChild); k[i].classList.add('pic'); } } }
  /* Levhalar makinenin yatışına ve hızlanmasına göre hafifçe salınır */
  let hx = 0, hy = 0, lv = 0, sx = '';
  function sway(dt) { if (!Hud3D.on || Input.touch) return; const P = Player, a = clamp((P.speed - lv) / Math.max(dt, 1e-3) / 40, -1, 1); lv = P.speed; hx = damp(hx, clamp(-P.rollDeg / 45, -1, 1), 4, dt); hy = damp(hy, clamp(a + P.pitchDeg / 60, -1, 1), 3, dt); const s = hx.toFixed(2) + '|' + hy.toFixed(2); if (s !== sx) { sx = s; el.flightUi.style.setProperty('--hx', hx.toFixed(2)); el.flightUi.style.setProperty('--hy', hy.toFixed(2)); } }
  function frame(dt) {
    time += dt;
    dom(dt); sway(dt);
    draw(dt);
  }

  /* keep: sorti sürüyor (üs bakımı); puan sayacı ve bekleyen duyurular korunur */
  function visible(on, keep) {
    show('flightUi', on); if (on) { document.body.classList.toggle('h3', Hud3D.on); pics(); } else Hud3D.off();
    if (!on && !keep) reset();
    if (!on && ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); if (ctx.gl) ctx.end(); }
  }

  return { get busy() { return bannerT > 0; }, init, resize, frame, popup, banner, hitMark, hint, lift, reset, visible, formChange, arms, camName, HK };
})();
