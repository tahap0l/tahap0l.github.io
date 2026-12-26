'use strict';
/* Ses: tüm efektler WebAudio ile anında üretilir (ses dosyası yok) */

const Sfx = (() => {
  let ctx = null, master = null, noise = null, eng = null, mot = null, sk = null, verb = null;
  const last = { gun: 0, hit: 0, enemy: 0, boom: 0, big: 0, zap: 0 };

  function level() { return Save.opt.mute ? 0 : Save.opt.vol; }

  /* Yalnızca bir tıklama/tuş olayının içinden çağrılmalı */
  function init() {
    if (ctx) { resume(); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = level();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.2;
      master.connect(comp); comp.connect(ctx.destination);
      const len = ctx.sampleRate * 2;
      noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      /* şehir yankısı: üretilmiş kısa bir yankı izi */
      const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.7), ctx.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) { const u = i / q.length; q[i] = (Math.random() * 2 - 1) * Math.pow(1 - u, 3.2) * (i < 900 ? 0.2 : 1); } }
      const cv = ctx.createConvolver(); cv.buffer = ir; verb = ctx.createGain(); verb.gain.value = 0.2; verb.connect(cv); cv.connect(master);
      startEngine(); startMotor();
      resume();
    } catch (e) { ctx = null; }
  }
  function resume() { if (ctx && ctx.state === 'suspended') { try { ctx.resume().catch(() => {}); } catch (e) { /* yok say */ } } }
  function ok() { return ctx && ctx.state === 'running'; }
  function applyVolume() { if (ctx && master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.05); }

  function startEngine() {
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
    o1.type = 'sawtooth'; o2.type = 'sawtooth'; o1.frequency.value = 50; o2.frequency.value = 75.5;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 200; lp.Q.value = 0.7;
    const og = ctx.createGain(); og.gain.value = 0;
    o1.connect(lp); o2.connect(lp); lp.connect(og); og.connect(master);
    const nz = ctx.createBufferSource(); nz.buffer = noise; nz.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 700; nf.Q.value = 0.6;
    const ng = ctx.createGain(); ng.gain.value = 0;
    nz.connect(nf); nf.connect(ng); ng.connect(master);
    o1.start(); o2.start(); nz.start();
    eng = { o1, o2, lp, og, nf, ng };
  }

  /* Motor uğultusu: k = hız oranı (0..1.5) */
  function engine(on, k, boost) {
    if (!eng || !ctx) return;
    const t = ctx.currentTime;
    eng.og.gain.setTargetAtTime(on ? 0.045 + 0.03 * k + (boost ? 0.05 : 0) : 0, t, 0.15);
    eng.o1.frequency.setTargetAtTime(42 + 30 * k + (boost ? 14 : 0), t, 0.2);
    eng.o2.frequency.setTargetAtTime(63 + 46 * k + (boost ? 22 : 0), t, 0.2);
    eng.lp.frequency.setTargetAtTime(170 + 260 * k + (boost ? 520 : 0), t, 0.2);
    eng.ng.gain.setTargetAtTime(on ? 0.03 + 0.05 * k + (boost ? 0.1 : 0) : 0, t, 0.15);
    eng.nf.frequency.setTargetAtTime(480 + 900 * k + (boost ? 900 : 0), t, 0.2);
  }

  /* Kara/deniz araçlarının motoru: ateşleme sırasının üç katmanı + bozulma + emiş gürültüsü */
  const MOTOR = {
    v8: { f0: 34, f1: 262, lp0: 260, lp1: 3100, g: 0.17, n0: 0.004, n1: 0.05, nf: 1500, dist: 1 }, tank: { f0: 24, f1: 58, lp0: 170, lp1: 700, g: 0.24, n0: 0.03, n1: 0.07, nf: 420, dist: 1 }, flak: { f0: 28, f1: 74, lp0: 190, lp1: 820, g: 0.2, n0: 0.02, n1: 0.05, nf: 520, dist: 1 },
    boat: { f0: 30, f1: 104, lp0: 200, lp1: 1150, g: 0.19, n0: 0.02, n1: 0.13, nf: 700, dist: 1 }, sub: { f0: 26, f1: 44, lp0: 120, lp1: 260, g: 0.17, n0: 0.02, n1: 0.04, nf: 240, dist: 0 }, mech: { f0: 32, f1: 52, lp0: 150, lp1: 520, g: 0.17, n0: 0.012, n1: 0.03, nf: 380, dist: 1 },
    dragon: { f0: 38, f1: 86, lp0: 180, lp1: 1000, g: 0.12, n0: 0.03, n1: 0.12, nf: 620, dist: 1 }, ufo: { f0: 92, f1: 210, lp0: 700, lp1: 1900, g: 0.07, n0: 0.0, n1: 0.012, nf: 2600, dist: 0 },
    archer: { f0: 66, f1: 176, lp0: 300, lp1: 1750, g: 0.075, n0: 0.004, n1: 0.03, nf: 2100, dist: 0 },
    /* insan kahraman: motor yok, yalnızca rüzgâr */
    hero: { f0: 30, f1: 30, lp0: 60, lp1: 60, g: 0, n0: 0.0, n1: 0.34, nf: 620, dist: 0 },
    heli: { f0: 15, f1: 25, lp0: 260, lp1: 1050, g: 0.24, n0: 0.05, n1: 0.09, nf: 1100, dist: 1 }
  };
  function startMotor() {
    const mk = (harm) => { const n = harm.length, re = new Float32Array(n + 1), im = new Float32Array(n + 1); for (let i = 0; i < n; i++) im[i + 1] = harm[i]; return ctx.createPeriodicWave(re, im); };
    const w1 = mk([1, 0.75, 0.42, 0.9, 0.3, 0.34, 0.16, 0.42, 0.1, 0.12, 0.06, 0.16]), sh = ctx.createWaveShaper(), cu = new Float32Array(513); for (let i = 0; i < 513; i++) { const x = i / 256 - 1; cu[i] = Math.tanh(x * 2.6) * 0.8; } sh.curve = cu;
    const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), o3 = ctx.createOscillator(); o1.setPeriodicWave(w1); o2.setPeriodicWave(w1); o3.type = 'sawtooth'; const g3 = ctx.createGain(); g3.gain.value = 0.35;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.9; lp.frequency.value = 200; const g = ctx.createGain(); g.gain.value = 0; o1.connect(sh); o2.connect(sh); o3.connect(g3); g3.connect(sh); sh.connect(lp); lp.connect(g); g.connect(master); g.connect(verb);
    const nz = ctx.createBufferSource(); nz.buffer = noise; nz.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8; const ng = ctx.createGain(); ng.gain.value = 0; nz.connect(bp); bp.connect(ng); ng.connect(master);
    const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5.2; vg.gain.value = 0; vib.connect(vg); vg.connect(o1.frequency); vg.connect(o2.frequency); for (const o of [o1, o2, o3, nz, vib]) o.start(); mot = { o1, o2, o3, lp, g, bp, ng, vg, kind: null };
    const sn = ctx.createBufferSource(); sn.buffer = noise; sn.loop = true; const sb = ctx.createBiquadFilter(); sb.type = 'bandpass'; sb.Q.value = 6; sb.frequency.value = 900; const sg = ctx.createGain(); sg.gain.value = 0; sn.connect(sb); sb.connect(sg); sg.connect(master);
    const wn = ctx.createBufferSource(); wn.buffer = noise; wn.loop = true; wn.playbackRate.value = 0.7; const wb = ctx.createBiquadFilter(); wb.type = 'lowpass'; wb.frequency.value = 500; const wg = ctx.createGain(); wg.gain.value = 0; wn.connect(wb); wb.connect(wg); wg.connect(master); const rn = ctx.createBufferSource(); rn.buffer = noise; rn.loop = true; rn.playbackRate.value = 1.3; const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.frequency.value = 5200; const rh = ctx.createBiquadFilter(); rh.type = 'highpass'; rh.frequency.value = 380; const rg = ctx.createGain(); rg.gain.value = 0; rn.connect(rh); rh.connect(rf); rf.connect(rg); rg.connect(master); rn.start(); sn.start(); wn.start(); const gn = ctx.createBufferSource(); gn.buffer = noise; gn.loop = true; gn.playbackRate.value = 0.42; const gf = ctx.createBiquadFilter(); gf.type = 'lowpass'; gf.frequency.value = 160; gf.Q.value = 1.4; const gg = ctx.createGain(); gg.gain.value = 0; gn.connect(gf); gf.connect(gg); gg.connect(master); gn.start(); sk = { sb, sg, wb, wg, rf, rg, gf, gg };
  }
  /* kind: MOTOR anahtarı ya da null (sustur); k: devir oranı 0..1.1; thr: gaz 0..1 */
  function motor(kind, k, thr) {
    if (!mot || !ctx) return; const t = ctx.currentTime; if (!kind) { mot.g.gain.setTargetAtTime(0, t, 0.08); mot.ng.gain.setTargetAtTime(0, t, 0.08); return; }
    const p = MOTOR[kind], f = lerp(p.f0, p.f1, clamp(k, 0, 1.15)), c = 0.025; mot.o1.frequency.setTargetAtTime(f, t, c); mot.o2.frequency.setTargetAtTime(f * 1.006 + 0.7, t, c); mot.o3.frequency.setTargetAtTime(f * (kind === 'ufo' ? 1.5 : 0.5), t, c);
    mot.lp.frequency.setTargetAtTime(lerp(p.lp0, p.lp1, clamp(k * 0.65 + thr * 0.42, 0, 1.1)), t, 0.04); mot.g.gain.setTargetAtTime(p.g * (0.42 + 0.34 * k + 0.4 * thr), t, 0.04); mot.bp.frequency.setTargetAtTime(p.nf * (0.6 + k), t, 0.05); mot.ng.gain.setTargetAtTime(p.n0 + p.n1 * k * (0.4 + 0.6 * thr), t, 0.05); mot.vg.gain.setTargetAtTime(kind === 'ufo' ? 9 : 0, t, 0.1);
  }
  /* Yakındaki rakip: ayrı ve yönlü motor sesi; k uzaklık payı, r devir 0..1, pan -1..1 */
  let rv = null;
  function rival(k, r, pan, kind) {
    if (!ctx || !mot) return; const t = ctx.currentTime; if (!rv) { if (!(k > 0.01)) return; const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.Q.value = 1.1; g.gain.value = 0; const g2 = ctx.createGain(); g2.gain.value = 0.4; o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); if (pn) { g.connect(pn); pn.connect(master); } else g.connect(master); o1.start(); o2.start(); rv = { o1, o2, lp, g, pn }; }
    if (!(k > 0.01)) { rv.g.gain.setTargetAtTime(0, t, 0.1); return; } const f = kind === 'boat' ? 34 + 70 * r : 44 + 240 * r; rv.o1.frequency.setTargetAtTime(f, t, 0.03); rv.o2.frequency.setTargetAtTime(f * 0.503, t, 0.03); rv.lp.frequency.setTargetAtTime(260 + 2300 * r * k, t, 0.05); rv.g.gain.setTargetAtTime(0.085 * k, t, 0.06); if (rv.pn) rv.pn.pan.setTargetAtTime(clamp(pan, -1, 1) * 0.8, t, 0.05);
  }
  /* Siren. i: 0 en yakın polis, 1 oyuncunun kendisi; k uzaklık payı 0..1, pan -1..1, mode: 0 uzun dalga, 1 hızlı */
  const sv = [null, null];
  function siren(i, k, pan, mode) {
    if (!ctx || !mot) return; const t = ctx.currentTime; let s = sv[i]; if (!s) { if (!(k > 0.01)) return; const o = ctx.createOscillator(), o2 = ctx.createOscillator(), g2 = ctx.createGain(), bp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), w = ctx.createGain(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; o.type = 'square'; o2.type = 'sawtooth'; g2.gain.value = 0.35; bp.type = 'peaking'; bp.frequency.value = 1150; bp.Q.value = 1.4; bp.gain.value = 7; lp.type = 'lowpass'; lp.frequency.value = 2200; g.gain.value = 0; w.gain.value = 0.5; o.connect(bp); o2.connect(g2); g2.connect(bp); bp.connect(lp); lp.connect(g); if (pn) { g.connect(pn); pn.connect(master); } else g.connect(master); g.connect(w); w.connect(verb); o.start(); o2.start(); s = sv[i] = { o, o2, lp, g, pn, on: false }; }
    if (!(k > 0.01)) { if (s.on) { s.on = false; s.g.gain.setTargetAtTime(0, t, 0.09); } return; } s.on = true; const u = (t * (mode ? 3.1 : 0.36) + i * 0.4) % 1, q = mode ? u : u < 0.42 ? Math.sin(u / 0.42 * Math.PI / 2) : Math.cos((u - 0.42) / 0.58 * Math.PI / 2), f = (mode ? 720 + 760 * q : 560 + 820 * q) * (i ? 1 : 0.94);
    s.o.frequency.setTargetAtTime(f, t, 0.018); s.o2.frequency.setTargetAtTime(f * 1.004, t, 0.018); s.lp.frequency.setTargetAtTime(500 + 2400 * Math.sqrt(k), t, 0.08); s.g.gain.setTargetAtTime(0.042 * k, t, 0.06); if (s.pn) s.pn.pan.setTargetAtTime(clamp(pan || 0, -1, 1) * 0.8, t, 0.06);
  }
  /* Uzaktan gelen helikopter: pal vuruşları */
  let cv = null;
  function chop(k, pan) {
    if (!ctx || !mot) return; const t = ctx.currentTime; if (!cv) { if (!(k > 0.01)) return; const n = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), am = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain(), g = ctx.createGain(), pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null; n.buffer = noise; n.loop = true; n.playbackRate.value = 0.55; lp.type = 'lowpass'; lp.frequency.value = 330; lp.Q.value = 1.2; am.gain.value = 0.5; lfo.type = 'sawtooth'; lfo.frequency.value = 13.5; lg.gain.value = 0.5; g.gain.value = 0; n.connect(lp); lp.connect(am); lfo.connect(lg); lg.connect(am.gain); am.connect(g); if (pn) { g.connect(pn); pn.connect(master); } else g.connect(master); n.start(); lfo.start(); cv = { lp, g, pn, on: false }; }
    if (!(k > 0.01)) { if (cv.on) { cv.on = false; cv.g.gain.setTargetAtTime(0, t, 0.15); } return; } cv.on = true; cv.g.gain.setTargetAtTime(0.42 * k, t, 0.1); cv.lp.frequency.setTargetAtTime(220 + 520 * k, t, 0.1); if (cv.pn) cv.pn.pan.setTargetAtTime(clamp(pan || 0, -1, 1) * 0.7, t, 0.1);
  }
  /* Lastik cıyaklaması ve rüzgâr */
  function tyres(sl, sp) { if (!sk || !ctx) return; const t = ctx.currentTime; sk.sg.gain.setTargetAtTime(sl > 0.12 ? Math.min(0.2, sl * 0.24) : 0, t, 0.04); sk.sb.frequency.setTargetAtTime(760 + Math.min(500, sp * 9) + Math.random() * 60, t, 0.05); sk.wg.gain.setTargetAtTime(Math.min(0.16, sp * sp * 0.000022), t, 0.12); sk.wb.frequency.setTargetAtTime(300 + sp * 14, t, 0.12); }

  /* Süzülmüş gürültü patlaması */
  function burst(o) {
    if (!ok()) return;
    const t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = noise;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.8;
    f.frequency.setValueAtTime(o.f0, t);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    src.connect(f); f.connect(g); g.connect(master); if (o.wet && verb) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(verb); }
    src.start(t, Math.random() * 1.4, o.dur + 0.05);
  }

  /* Tek osilatörlü kısa ton */
  function tone(o) {
    if (!ok()) return;
    const t = ctx.currentTime + (o.delay || 0);
    const osc = ctx.createOscillator(); osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t + o.dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, o.gain), t + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    osc.connect(g); g.connect(master); if (o.wet && verb) { const w = ctx.createGain(); w.gain.value = o.wet; g.connect(w); w.connect(verb); }
    osc.start(t); osc.stop(t + o.dur + 0.03);
  }

  function att(dist) { const k = dist / 260; return 1 / (1 + k * k); }
  function gate(key, ms) { const n = performance.now(); if (n - last[key] < ms) return false; last[key] = n; return true; }

  let heat = 0;
  const api = {
    init, resume, applyVolume, engine, motor, tyres, get heat() { return heat; }, set heat(v) { heat = v; }, burst, tone, get ctx() { return ctx; }, get out() { return master; }, get verb() { return verb; },
    /* biçim değiştirme: yükselen metalik dönüşüm + kilitlenme vuruşu */
    morph(i) { tone({ f0: 90, f1: 760, dur: 0.42, type: 'sawtooth', gain: 0.07, attack: 0.05, wet: 1.4 }); tone({ f0: 1900, f1: 240, dur: 0.5, type: 'triangle', gain: 0.05, wet: 1.4 }); burst({ dur: 0.5, f0: 500, f1: 5200, type: 'bandpass', q: 2.4, gain: 0.15, attack: 0.09, wet: 1 }); for (let k = 0; k < 5; k++) burst({ dur: 0.045, f0: 2200 + 500 * k, type: 'bandpass', q: 7, gain: 0.2, delay: 0.1 + k * 0.075 }); tone({ f0: 74 + i * 3, f1: 36, dur: 0.4, type: 'sine', gain: 0.42, delay: 0.5 }); burst({ dur: 0.22, f0: 1500, f1: 200, type: 'lowpass', gain: 0.28, delay: 0.5, wet: 1 }); },
    shift(hard) { burst({ dur: hard ? 0.13 : 0.07, f0: hard ? 900 : 1500, f1: 260, type: 'bandpass', q: 1.2, gain: hard ? 0.22 : 0.07 }); },
    thud(k) { tone({ f0: 110, f1: 38, dur: 0.24, type: 'sine', gain: 0.5 * k }); burst({ dur: 0.2, f0: 1700, f1: 240, type: 'lowpass', q: 0.8, gain: 0.4 * k, wet: 0.5 }); if (k > 0.45) burst({ dur: 0.5, f0: 5200, f1: 2600, type: 'bandpass', q: 3, gain: 0.12 * k, delay: 0.03 }); },
    siren, chop,
    /* telsiz: iki cızırtı ve kısa bir ton */
    radio() { for (const [d, l] of [[0, 0.05], [0.09, 0.16], [0.34, 0.09]]) burst({ type: 'bandpass', f0: 1900, f1: 1500, q: 2.2, dur: l, gain: 0.09, delay: d }); tone({ f0: 1180, dur: 0.07, type: 'square', gain: 0.03, delay: 0.27 }); tone({ f0: 1480, dur: 0.09, type: 'square', gain: 0.03, delay: 0.46 }); },
    radar() { tone({ f0: 1900, dur: 0.05, type: 'square', gain: 0.035 }); burst({ type: 'highpass', f0: 3200, dur: 0.07, gain: 0.07, delay: 0.05 }); },
    stall(k) { for (let i = 0; i < 4; i++) burst({ f0: 420 - i * 70, f1: 90, dur: 0.11, gain: 0.26 * k, delay: i * 0.13 }); tone({ f0: 130, f1: 34, dur: 0.8, type: 'sawtooth', gain: 0.1 * k }); },
    horn(k, p) { for (const f of [392, 494]) tone({ f0: f * (p || 1), dur: 0.55, type: 'sawtooth', gain: 0.07 * (k || 1), attack: 0.02, wet: 1 }); },
    cannon() { tone({ f0: 120, f1: 26, dur: 0.75, type: 'sine', gain: 0.85, wet: 0.8 }); burst({ dur: 0.65, f0: 2600, f1: 60, type: 'lowpass', q: 0.6, gain: 0.95, wet: 1.6 }); burst({ dur: 0.09, f0: 3600, type: 'highpass', q: 0.5, gain: 0.45 }); },
    reload() { burst({ dur: 0.06, f0: 1300, type: 'bandpass', q: 5, gain: 0.22 }); burst({ dur: 0.09, f0: 700, type: 'bandpass', q: 5, gain: 0.26, delay: 0.17 }); tone({ f0: 210, f1: 120, dur: 0.07, type: 'square', gain: 0.05, delay: 0.17 }); },
    flak() { if (!gate('gun', 42)) return; burst({ dur: 0.11, f0: 1700, f1: 200, type: 'lowpass', q: 1, gain: 0.42, wet: 0.5 }); tone({ f0: 150, f1: 52, dur: 0.09, type: 'square', gain: 0.12 }); },
    airburst(dist) { const a = att(dist); if (a < 0.05 || !gate('big', 40)) return; burst({ dur: 0.3, f0: 900, f1: 90, type: 'lowpass', q: 0.7, gain: 0.32 * a, wet: 0.7 }); },
    splash(k) { burst({ dur: 0.7 + 0.5 * k, f0: 1400, f1: 260, type: 'lowpass', q: 0.4, gain: Math.min(0.5, 0.3 * k), attack: 0.02 }); },
    torpedo() { burst({ dur: 0.7, f0: 240, f1: 900, type: 'bandpass', q: 1, gain: 0.4, attack: 0.04 }); tone({ f0: 74, f1: 150, dur: 0.6, type: 'sawtooth', gain: 0.05 }); },
    sonar(k) { tone({ f0: 1240, dur: 1.5, type: 'sine', gain: 0.05 * (k || 1), attack: 0.01, wet: 3 }); },
    step(k) { tone({ f0: 62, f1: 26, dur: 0.42, type: 'sine', gain: 0.6 * k }); burst({ dur: 0.34, f0: 480, f1: 70, type: 'lowpass', q: 0.8, gain: 0.45 * k, wet: 0.6 }); burst({ dur: 0.12, f0: 2300, type: 'bandpass', q: 6, gain: 0.05 * k, delay: 0.05 }); },
    servo() { tone({ f0: 160 + Math.random() * 60, f1: 330, dur: 0.24, type: 'sawtooth', gain: 0.018 }); },
    punch() { burst({ dur: 0.2, f0: 400, f1: 2400, type: 'bandpass', q: 1.4, gain: 0.2, attack: 0.05 }); },
    laser() { if (!gate('gun', 60)) return; tone({ f0: 1500, f1: 190, dur: 0.17, type: 'sawtooth', gain: 0.07, wet: 0.8 }); tone({ f0: 760, f1: 90, dur: 0.14, type: 'square', gain: 0.04 }); },
    beam() { if (!gate('hit', 90)) return; tone({ f0: 230 + Math.random() * 40, f1: 420, dur: 0.16, type: 'sawtooth', gain: 0.045, wet: 0.7 }); },
    /* okçu meka: yayın gerilmesi, tam gerilme çınlaması, kirişin boşalması, avcı oklar, kanat, şimşek, ışık patlaması */
    bowDraw() { tone({ f0: 130, f1: 392, dur: 0.78, type: 'sawtooth', gain: 0.045, attack: 0.2, wet: 0.8 }); tone({ f0: 262, f1: 784, dur: 0.78, type: 'sine', gain: 0.06, attack: 0.3, wet: 1.2 }); burst({ dur: 0.75, f0: 600, f1: 3400, type: 'bandpass', q: 5, gain: 0.07, attack: 0.3 }); },
    bowFull() { tone({ f0: 1568, dur: 0.5, type: 'sine', gain: 0.06, wet: 2.2 }); tone({ f0: 2349, dur: 0.34, type: 'sine', gain: 0.035, delay: 0.03, wet: 2.2 }); },
    loose(k, dist) { const a = dist ? att(dist) : 1; if (a < 0.03) return; tone({ f0: 330 - 90 * k, f1: 62, dur: 0.24 + 0.2 * k, type: 'triangle', gain: (0.2 + 0.24 * k) * a, wet: 0.9 }); tone({ f0: 2600, f1: 380, dur: 0.22 + 0.16 * k, type: 'sawtooth', gain: (0.04 + 0.05 * k) * a, wet: 1.6 }); burst({ dur: 0.16 + 0.2 * k, f0: 5200, f1: 700, type: 'bandpass', q: 0.8, gain: (0.2 + 0.3 * k) * a, wet: 0.8 }); if (k > 0.8) tone({ f0: 96, f1: 30, dur: 0.5, type: 'sine', gain: 0.5 * a }); },
    /* Şafak: ışın, güneş, mızrak, doğuş · Zifir: kıymık, kara delik, gölge adımı, tutulma */
    face(d) { for (let i = 0; i < 8; i++) burst({ dur: 0.05 + Math.random() * 0.1, f0: 3600 + Math.random() * 4400, type: 'bandpass', q: 6, gain: 0.17, delay: i * 0.042 + Math.random() * 0.03, wet: 1 }); (d ? [622, 466, 311, 156] : [392, 494, 587, 988]).forEach((f, i) => tone({ f0: f, f1: d ? f * 0.5 : f * 1.01, dur: 0.75, type: d ? 'sawtooth' : 'triangle', gain: d ? 0.045 : 0.07, delay: i * 0.07, wet: 2 })); tone({ f0: d ? 92 : 131, f1: d ? 28 : 196, dur: 0.8, type: 'sine', gain: 0.32 }); },
    ray() { if (!gate('ray', 105)) return; const f = 392 + Math.random() * 14; tone({ f0: f, f1: f * 1.01, dur: 0.19, type: 'sawtooth', gain: 0.03, attack: 0.04, wet: 1 }); tone({ f0: f * 1.5, f1: f * 1.49, dur: 0.19, type: 'triangle', gain: 0.035, attack: 0.04, wet: 1.2 }); burst({ dur: 0.16, f0: 2400, f1: 1700, type: 'bandpass', q: 1.2, gain: 0.07, attack: 0.03 }); },
    sunUp() { tone({ f0: 98, f1: 392, dur: 1.5, type: 'sawtooth', gain: 0.04, attack: 0.5, wet: 1.2 }); tone({ f0: 196, f1: 784, dur: 1.5, type: 'sine', gain: 0.07, attack: 0.6, wet: 1.6 }); burst({ dur: 1.5, f0: 300, f1: 1900, type: 'bandpass', q: 1.2, gain: 0.15, attack: 0.9 }); },
    sunGo(k) { tone({ f0: 520, f1: 98, dur: 0.5, type: 'triangle', gain: 0.12 + 0.12 * k, wet: 1.4 }); tone({ f0: 130, f1: 44, dur: 0.6, type: 'sine', gain: 0.25 + 0.3 * k }); burst({ dur: 0.7, f0: 700, f1: 3200, type: 'bandpass', q: 0.7, gain: 0.22 + 0.22 * k, attack: 0.05, wet: 1 }); },
    spear(i) { const f = [784, 880, 988, 1175, 1319, 1568][i % 6]; tone({ f0: f * 1.5, f1: f, dur: 0.26, type: 'triangle', gain: 0.075, wet: 1.8 }); burst({ dur: 0.16, f0: 5200, f1: 2200, type: 'bandpass', q: 1.4, gain: 0.12 }); },
    dawn() { [196, 294, 392, 494, 587, 784].forEach((f, i) => tone({ f0: f * 0.985, f1: f, dur: 2.2, type: i < 2 ? 'sawtooth' : 'triangle', gain: i < 2 ? 0.035 : 0.055, attack: 0.25, delay: i * 0.09, wet: 2.4 })); tone({ f0: 49, f1: 98, dur: 1.6, type: 'sine', gain: 0.42, attack: 0.1 }); burst({ dur: 1.7, f0: 400, f1: 6200, type: 'bandpass', q: 0.8, gain: 0.26, attack: 0.3, wet: 1.4 }); },
    kiymik() { if (!gate('gun', 40)) return; burst({ dur: 0.07, f0: 4200 + Math.random() * 2600, f1: 1500, type: 'bandpass', q: 4, gain: 0.24, wet: 0.7 }); tone({ f0: 240 + Math.random() * 50, f1: 74, dur: 0.1, type: 'sawtooth', gain: 0.055 }); },
    hole(n, dist) { const a = n ? att(dist || 0) : 1; if (a < 0.03) return; if (!n) { tone({ f0: 210, f1: 52, dur: 0.7, type: 'sawtooth', gain: 0.07, wet: 1.4 }); burst({ dur: 0.5, f0: 1800, f1: 160, type: 'bandpass', q: 1, gain: 0.26 }); return; } tone({ f0: 58, f1: 27, dur: 4.4, type: 'sine', gain: 0.5 * a, attack: 0.5 }); tone({ f0: 87, f1: 39, dur: 4.4, type: 'sawtooth', gain: 0.045 * a, attack: 0.8, wet: 1.6 }); burst({ dur: 4.4, f0: 220, f1: 1900, type: 'bandpass', q: 0.9, gain: 0.24 * a, attack: 3.4, wet: 0.8 }); },
    blink() { burst({ dur: 0.24, f0: 2600, f1: 180, type: 'bandpass', q: 1, gain: 0.34, attack: 0.02, wet: 1.2 }); tone({ f0: 330, f1: 62, dur: 0.26, type: 'sawtooth', gain: 0.07, wet: 1.4 }); burst({ dur: 0.12, f0: 5600, type: 'highpass', q: 0.6, gain: 0.1, delay: 0.1 }); },
    eclipse() { [55, 82.4, 98, 131, 155.6].forEach((f, i) => tone({ f0: f, f1: f * 0.97, dur: 4.6, type: i < 2 ? 'sine' : 'sawtooth', gain: i < 2 ? 0.3 : 0.03, attack: 1.2, delay: i * 0.12, wet: 2 })); burst({ dur: 3.6, f0: 1400, f1: 90, type: 'lowpass', q: 0.7, gain: 0.3, attack: 0.6, wet: 1 }); },
    /* Yeniden kurma: k. kat yerine oturur (0: bina tamam) */
    build(k, d) { const a = att(d * 0.8); if (a < 0.05) return; if (!k) { [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, f1: f * 1.003, dur: 0.9, type: 'triangle', gain: 0.07 * a, delay: i * 0.05, wet: 2 })); return; } const f = [196, 247, 294, 330, 392, 494, 587][(k - 1) % 7]; tone({ f0: 92, f1: 40, dur: 0.3, type: 'sine', gain: 0.5 * a }); burst({ dur: 0.22, f0: 900, f1: 180, type: 'lowpass', q: 0.8, gain: 0.42 * a, wet: 0.5 }); tone({ f0: f * 2, f1: f * 2.01, dur: 0.5, type: 'triangle', gain: 0.07 * a, wet: 1.6 }); },
    volley() { [392, 523, 659, 784, 988, 1175, 1568].forEach((f, i) => tone({ f0: f, f1: f * 1.9, dur: 0.22, type: 'triangle', gain: 0.075, delay: i * 0.028, wet: 1.6 })); burst({ dur: 0.6, f0: 700, f1: 5600, type: 'bandpass', q: 1, gain: 0.26, attack: 0.05, wet: 1 }); },
    wings(k) { burst({ dur: 0.45, f0: 300, f1: 1900, type: 'bandpass', q: 0.9, gain: 0.3 * k, attack: 0.03, wet: 0.8 }); tone({ f0: 220, f1: 880, dur: 0.3, type: 'sine', gain: 0.07 * k, wet: 1.8 }); },
    zap(k, dist) { const a = att(dist || 0) * k; if (a < 0.03 || !gate('zap', 70)) return; for (let i = 0; i < 4; i++) burst({ dur: 0.05 + Math.random() * 0.06, f0: 3000 + Math.random() * 3800, type: 'bandpass', q: 1.6, gain: 0.3 * a, delay: i * 0.035 + Math.random() * 0.03, wet: 0.7 }); tone({ f0: 1900, f1: 130, dur: 0.18, type: 'sawtooth', gain: 0.09 * a, wet: 1 }); },
    nova(size, dist) { const a = att(dist) * clamp(size, 0.3, 2.4); if (a < 0.02 || !gate('boom', 35)) return; tone({ f0: 120, f1: 30, dur: 0.4 + 0.2 * size, type: 'sine', gain: Math.min(0.7, 0.42 * a) }); tone({ f0: 2900, f1: 260, dur: 0.34, type: 'triangle', gain: Math.min(0.14, 0.09 * a), wet: 2 }); burst({ dur: 0.4 + 0.25 * size, f0: 3400, f1: 90, type: 'lowpass', q: 0.8, gain: Math.min(0.7, 0.34 * a), wet: 1 }); },
    /* Ağören: ip fırlatma (tel sesi), adım, sıçrama, iğne, mekik, ağ örme, savurma */
    thread(knot, k) { k = k || 1; burst({ dur: 0.13, f0: 900, f1: 5200, type: 'bandpass', q: 1.6, gain: 0.17 * k, attack: 0.01 }); const f = [294, 330, 392, 440, 494][Math.floor(Math.random() * 5)]; tone({ f0: f * 2, f1: f * 1.98, dur: 0.42, type: 'triangle', gain: 0.075 * k, wet: 1.3 }); tone({ f0: f * 4.02, dur: 0.16, type: 'sine', gain: 0.03 * k, wet: 1 }); if (knot) tone({ f0: f * 6, dur: 0.8, type: 'sine', gain: 0.03, delay: 0.05, wet: 2 }); },
    foot(k, wet) { if (wet) burst({ dur: 0.12, f0: 2600, f1: 700, type: 'bandpass', q: 0.7, gain: 0.13 * k }); burst({ dur: 0.07, f0: 520 + Math.random() * 120, f1: 110, type: 'lowpass', q: 0.9, gain: 0.3 * k }); },
    jump() { burst({ dur: 0.18, f0: 260, f1: 1100, type: 'bandpass', q: 0.9, gain: 0.13, attack: 0.02 }); },
    sonic() { tone({ f0: 150, f1: 30, dur: 0.6, type: 'sine', gain: 0.7, wet: 1 }); burst({ dur: 0.5, f0: 2400, f1: 80, type: 'lowpass', q: 0.6, gain: 0.7, wet: 1.4 }); burst({ dur: 0.07, f0: 3400, type: 'highpass', q: 0.5, gain: 0.34 }); },
    whoosh(k) { burst({ dur: 0.42, f0: 320, f1: 1500, type: 'bandpass', q: 0.8, gain: 0.26 * k, attack: 0.09 }); },
    needle() { if (!gate('gun', 45)) return; tone({ f0: 2700, f1: 880, dur: 0.07, type: 'triangle', gain: 0.06 }); burst({ dur: 0.035, f0: 4200, type: 'highpass', q: 0.6, gain: 0.07 }); },
    shuttle(i) { const f = 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14][clamp(i, 0, 6)] / 12); tone({ f0: f, f1: f * 0.99, dur: 0.34, type: 'triangle', gain: 0.1, wet: 1.2 }); burst({ dur: 0.04, f0: 1500, type: 'bandpass', q: 4, gain: 0.24 }); if (!i) burst({ dur: 0.3, f0: 500, f1: 2600, type: 'bandpass', q: 1.2, gain: 0.14, attack: 0.05 }); },
    weave(on) { (on ? [784, 659, 523, 392] : [392, 523, 659, 784]).forEach((f, i) => tone({ f0: f, dur: 0.3, type: 'triangle', gain: 0.055, delay: i * 0.035, wet: 1.4 })); burst({ dur: 0.3, f0: on ? 2400 : 700, f1: on ? 500 : 3000, type: 'bandpass', q: 1, gain: 0.15, attack: 0.03 }); },
    roar() { for (let i = 0; i < 3; i++) tone({ f0: 74 + i * 31, f1: 48 + i * 12, dur: 1.5, type: 'sawtooth', gain: 0.12, attack: 0.14, wet: 1.4 }); burst({ dur: 1.5, f0: 720, f1: 190, type: 'bandpass', q: 1.6, gain: 0.5, attack: 0.12, wet: 1.6 }); burst({ dur: 0.9, f0: 2300, f1: 700, type: 'bandpass', q: 2.4, gain: 0.14, attack: 0.2, wet: 1 }); },
    flame() { if (!gate('hit', 70)) return; burst({ dur: 0.24, f0: 760, f1: 330, type: 'bandpass', q: 0.6, gain: 0.26, attack: 0.03 }); },
    flap() { burst({ dur: 0.34, f0: 210, f1: 80, type: 'lowpass', q: 0.8, gain: 0.34, attack: 0.07 }); },
    warp() { tone({ f0: 180, f1: 2600, dur: 0.24, type: 'sine', gain: 0.14, wet: 2 }); tone({ f0: 2600, f1: 120, dur: 0.34, type: 'triangle', gain: 0.09, delay: 0.16, wet: 2 }); },
    rival, medal(n) { [523, 659, 784, 1047, 1319].slice(0, 2 + n).forEach((f, i) => { tone({ f0: f, dur: 0.34, type: 'triangle', gain: 0.1, delay: i * 0.11, wet: 1 }); tone({ f0: f * 2, dur: 0.2, type: 'sine', gain: 0.03, delay: i * 0.11 }); }); },
    beep(go) { tone({ f0: go ? 1046 : 523, dur: go ? 0.55 : 0.16, type: 'square', gain: 0.07, wet: 0.6 }); },
    gate2() { tone({ f0: 880, dur: 0.08, type: 'triangle', gain: 0.1 }); tone({ f0: 1320, dur: 0.14, type: 'triangle', gain: 0.1, delay: 0.06 }); },
    /* yağmur sesi (sürekli) ve gök gürültüsü */
    /* hortumun uğultusu: yaklaştıkça hem yükselir hem açılır, hafifçe dalgalanır */
    gale(k) { if (!sk || !sk.gg || !ctx) return; const t = ctx.currentTime; sk.gg.gain.setTargetAtTime(k * (0.62 + 0.14 * Math.sin(t * 2.3) + 0.08 * Math.sin(t * 5.9)), t, 0.18); sk.gf.frequency.setTargetAtTime(130 + 420 * k, t, 0.3); },
    rain(k, inside) { if (!sk || !sk.rg || !ctx) return; const t = ctx.currentTime; sk.rg.gain.setTargetAtTime(k * (inside ? 0.11 : 0.075), t, 0.3); sk.rf.frequency.setTargetAtTime(inside ? 900 : 5200, t, 0.2); },
    thunder(d) { const a = clamp(1.25 - d / 2600, 0.25, 1.1); burst({ dur: 0.5, f0: 2600 * a, f1: 160, type: 'lowpass', q: 0.6, gain: 0.55 * a * a, attack: 0.01, wet: 1.5 }); burst({ dur: 3.6, f0: 420, f1: 40, type: 'lowpass', q: 0.5, gain: 0.75 * a, attack: 0.12, wet: 2 }); burst({ dur: 2.2, f0: 240, f1: 46, type: 'lowpass', q: 0.7, gain: 0.5 * a, attack: 0.3, delay: 0.7, wet: 2 }); },
    shutter() { burst({ dur: 0.04, f0: 4200, type: 'highpass', q: 0.6, gain: 0.2 }); burst({ dur: 0.05, f0: 2600, type: 'bandpass', q: 2, gain: 0.2, delay: 0.07 }); },
    gun() {
      if (!gate('gun', 48)) return;
      burst({ dur: 0.07, f0: 2600, f1: 520, type: 'bandpass', q: 1.1, gain: 0.15 });
      tone({ f0: 180, f1: 70, dur: 0.05, type: 'square', gain: 0.045 });
    },
    enemyShot(dist) {
      const a = att(dist); if (a < 0.03 || !gate('enemy', 90)) return;
      burst({ dur: 0.12, f0: 950, f1: 300, type: 'bandpass', q: 1.4, gain: 0.1 * a });
      tone({ f0: 520, f1: 170, dur: 0.12, type: 'sawtooth', gain: 0.03 * a });
    },
    rocket() { burst({ dur: 0.5, f0: 650, f1: 3200, type: 'bandpass', q: 0.7, gain: 0.2, attack: 0.02 }); },
    missile() {
      burst({ dur: 0.85, f0: 420, f1: 2600, type: 'bandpass', q: 0.7, gain: 0.24, attack: 0.03 });
      tone({ f0: 300, f1: 900, dur: 0.3, type: 'sawtooth', gain: 0.03 });
    },
    bomb() { tone({ f0: 980, f1: 320, dur: 0.7, type: 'sine', gain: 0.05 }); },
    explosion(size, dist) {
      const a = att(dist) * clamp(size, 0.3, 3); if (a < 0.02 || !gate('boom', 35)) return;
      burst({ dur: 0.45 + 0.4 * size, f0: 900 + 260 * size, f1: 45, type: 'lowpass', q: 0.6, gain: Math.min(0.9, 0.42 * a) });
      tone({ f0: 95, f1: 32, dur: 0.35 + 0.25 * size, type: 'sine', gain: Math.min(0.7, 0.4 * a) });
      burst({ dur: 0.12, f0: 3200, type: 'highpass', q: 0.5, gain: Math.min(0.3, 0.12 * a) });
    },
    hit() { if (gate('hit', 55)) burst({ dur: 0.035, f0: 3400, type: 'highpass', q: 0.6, gain: 0.05 }); },
    playerHit() {
      burst({ dur: 0.2, f0: 1300, f1: 180, type: 'lowpass', q: 1, gain: 0.3 });
      tone({ f0: 150, f1: 60, dur: 0.16, type: 'square', gain: 0.08 });
    },
    lock(done) { tone({ f0: done ? 1320 : 880, dur: 0.06, type: 'square', gain: 0.035 }); },
    warn() { tone({ f0: 640, dur: 0.11, type: 'square', gain: 0.05 }); },
    ui() { Titre.tap(8); tone({ f0: 520, f1: 760, dur: 0.07, type: 'triangle', gain: 0.07 }); },
    buy() {
      tone({ f0: 660, dur: 0.09, type: 'triangle', gain: 0.08 });
      tone({ f0: 880, dur: 0.09, type: 'triangle', gain: 0.08, delay: 0.08 });
      tone({ f0: 1320, dur: 0.16, type: 'triangle', gain: 0.08, delay: 0.16 });
    },
    gear(down) {
      burst({ dur: 0.9, f0: down ? 260 : 420, f1: down ? 520 : 240, type: 'bandpass', q: 3, gain: 0.09, attack: 0.08 });
      tone({ f0: 95, f1: 70, dur: 0.12, type: 'square', gain: 0.07, delay: 0.85 });
    },
    touch() {
      burst({ dur: 0.34, f0: 2300, f1: 900, type: 'bandpass', q: 5, gain: 0.26, attack: 0.01 });
      burst({ dur: 0.3, f0: 1900, f1: 800, type: 'bandpass', q: 5, gain: 0.18, attack: 0.01, delay: 0.16 });
      tone({ f0: 70, f1: 38, dur: 0.3, type: 'sine', gain: 0.35 });
    },
    /* takipçinin tarama sesi */
    scan(k, hot) { if (k < 0.02) return; tone({ f0: hot ? 1660 : 1120, f1: hot ? 1240 : 1060, dur: 0.09, type: 'triangle', gain: 0.05 * k, wet: 1 }); tone({ f0: hot ? 2210 : 1680, f1: hot ? 1660 : 1590, dur: 0.07, type: 'triangle', gain: 0.034 * k, delay: 0.1, wet: 1 }); },
    deny() { Titre.tap(24); tone({ f0: 170, f1: 120, dur: 0.14, type: 'square', gain: 0.06 }); },
    levelUp() {
      [523, 659, 784, 1047].forEach((f, i) => tone({ f0: f, dur: 0.14, type: 'triangle', gain: 0.07, delay: i * 0.09 }));
    },
    mission() {
      tone({ f0: 784, dur: 0.12, type: 'triangle', gain: 0.07 });
      tone({ f0: 1175, dur: 0.22, type: 'triangle', gain: 0.07, delay: 0.11 });
    },
    threat() {
      tone({ f0: 110, dur: 0.5, type: 'sawtooth', gain: 0.07 });
      tone({ f0: 165, dur: 0.5, type: 'sawtooth', gain: 0.05, delay: 0.05 });
    },
    crash() {
      burst({ dur: 0.9, f0: 1400, f1: 50, type: 'lowpass', q: 0.7, gain: 0.7 });
      tone({ f0: 80, f1: 28, dur: 0.6, type: 'sine', gain: 0.5 });
      burst({ dur: 0.25, f0: 2400, type: 'bandpass', q: 3, gain: 0.2 });
    },
    collapse(dist) {
      const a = att(dist * 0.6); if (a < 0.02) return;
      burst({ dur: 2.3, f0: 320, f1: 40, type: 'lowpass', q: 0.5, gain: Math.min(0.7, 0.55 * a), attack: 0.25 });
      tone({ f0: 55, f1: 28, dur: 1.6, type: 'sine', gain: Math.min(0.5, 0.35 * a), attack: 0.2 });
    },
    pop(dist) {
      const a = att(dist); if (a < 0.03) return;
      tone({ f0: 720, f1: 190, dur: 0.09, type: 'triangle', gain: 0.14 * a });
      burst({ dur: 0.08, f0: 2600, type: 'highpass', q: 0.5, gain: 0.1 * a });
    }
  };
  /* Çatışma sesleri müziğin gerilimini yükseltir; uzaktakiler az */
  const HOT = { ray: 0.02, kiymik: 0.011, sunGo: 0.07, spear: 0.03, hole: 0.1, gun: 0.011, flak: 0.012, cannon: 0.09, laser: 0.014, beam: 0.02, flame: 0.014, rocket: 0.06, missile: 0.07, torpedo: 0.07, punch: 0.06, playerHit: 0.15 };
  for (const n in HOT) { const f = api[n]; api[n] = (a, b) => { heat = Math.min(1, heat + HOT[n]); return f(a, b); }; }
  { const e = api.explosion, s = api.enemyShot; api.explosion = (size, d) => { heat = Math.min(1, heat + 0.07 * att(d)); return e(size, d); }; api.enemyShot = (d) => { heat = Math.min(1, heat + 0.035 * att(d)); return s(d); }; }
  return api;
})();
