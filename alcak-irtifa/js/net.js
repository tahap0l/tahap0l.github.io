'use strict';
/* Çevrimiçi bağlantı katmanı: sunucusuz oda. Oyuncular birbirine tarayıcıdan tarayıcıya (WebRTC) bağlanır. İlk tanışma için herkese açık, ücretsiz iki haberleşme
   noktası (MQTT) aynı anda kullanılır; biri kapalıysa öteki yeter. Tanışma mesajları oda kodundan türetilen anahtarla şifrelenir. Odayı kuran oyuncu yıldızın
   ortasındadır ve paketleri dağıtır; ayrılırsa oda sıradaki oyuncuya devredilir. Oyunla ilgili hiçbir şey bilmez, onu online.js kullanır.
   Kimlik her oturumda rastgele üretilir; ad, e-posta gibi hiçbir kişisel bilgi gönderilmez. */

const Net = (() => {
  const VER = 'v4', MAX = 8, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', ROOMS = 6;
  const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }];
  const HUBS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt'];
  const te = new TextEncoder(), td = new TextDecoder(), T = () => performance.now(), wait = (ms) => new Promise(r => setTimeout(r, ms));
  const hex = (a) => Array.from(a, x => x.toString(16).padStart(2, '0')).join(''), rid = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
  const able = () => typeof RTCPeerConnection === 'function' && typeof WebSocket === 'function' && !!(window.crypto && crypto.subtle);
  /* Kimlik, gizli bir sayının özetidir: listede herkes kimliği görür, sahibi olduğunu yalnızca sayıyı bilen kanıtlar */
  let uid = '', proof = '';
  const sum = async (s) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode(s))).subarray(0, 8));
  async function ident() { if (!uid) { const k = rid(16), u = await sum(k); if (!uid) { uid = u; proof = k; } } }
  async function owns(m) { return typeof m.u === 'string' && typeof m.k === 'string' && m.k.length < 80 && (await sum(m.k)) === m.u; }
  /* Mesaj freni: saniyede en çok rate, birikmiş en çok max mesaj */
  function flood(K, id, rate, max) { const n = T(), b = K[id] || (K[id] = { n: max, t: n }); b.n = Math.min(max, b.n + (n - b.t) * rate / 1000) - 1; b.t = n; if (b.n >= 0) return false; b.n = 0; return true; }

  /* on: odada · host: yıldızın ortası bende · slot: 0-7 sıram · list: oyuncular {s sıra, u kimlik, o geliş sırası, c renk, n ad sayıları, k, d, w} · off: ev sahibinin saati - benim saatim */
  const N = { on: false, host: false, slot: -1, code: '', open: false, calm: false, gen: 0, list: [], off: 0, rtt: 0, busy: false, max: MAX };
  /* online.js'in bağladığı olaylar */
  const H = { status() {}, ready() {}, msg() {}, state() {}, join() {}, leave() {}, lost() {}, world() { return {}; }, moved() {}, me() { return { c: 0, n: [0, 0, 0] }; } };
  let R = null, L = null, ear = null, up = null, links = new Map(), run = 0, tick = 0, ord = 0, outq = [], lastOut = 0, best = 1e9, pongs = 0, waiters = [];

  /* ---------------- oda anahtarı ve şifre ---------------- */
  async function room(code) {
    const open = code[0] === '#', k = await crypto.subtle.importKey('raw', te.encode(code), 'PBKDF2', false, ['deriveBits']);
    const b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: te.encode('alcak-irtifa/' + VER), iterations: open ? 1000 : 150000 }, k, 384));
    return { code, open, addr: hex(b.subarray(0, 16)), key: await crypto.subtle.importKey('raw', b.subarray(16), 'AES-GCM', false, ['encrypt', 'decrypt']) };
  }
  const b64 = (a) => { let s = ''; for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode.apply(null, a.subarray(i, i + 4096)); return btoa(s); };
  const unb64 = (s) => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
  async function seal(q, o) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, q.key, te.encode(JSON.stringify(o)))), a = new Uint8Array(12 + c.length); a.set(iv); a.set(c, 12); return q.addr.slice(0, 6) + b64(a); }
  async function unseal(q, s) { const a = unb64(s.slice(6)); return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: a.subarray(0, 12) }, q.key, a.subarray(12)))); }

  /* ---------------- tanışma kanalları ---------------- */
  /* Kopunca yeniden dener. C.ok: açık, C.off: hiç açılamıyor (engelli) */
  function chan(start, note) {
    const C = { ok: false, off: false, dead: false, ws: null, send() {}, close() { C.dead = true; C.ok = false; clearTimeout(again); clearInterval(beat); try { if (C.ws) C.ws.close(); } catch (e) { /* zaten kapalı */ } } };
    let again = 0, beat = 0, tries = 0;
    const go = () => {
      let ws; try { ws = C.ws = start(C); } catch (e) { C.off = true; note(C); return; }
      ws.onerror = () => {}; ws.onclose = () => { clearInterval(beat); C.ok = false; if (++tries > 2 && !C.ever) C.off = true; note(C); if (!C.dead && tries < 60) again = setTimeout(go, Math.min(20000, 700 * tries)); };
      clearInterval(beat); beat = setInterval(() => { if (C.ok && ws.readyState === 1) C.ping(ws); }, C.gap);
    };
    C.up = () => { C.ok = C.ever = true; C.off = false; tries = 0; note(C); }; go(); return C;
  }
  /* MQTT 3.1.1'in küçük bir parçası: bağlan, bir konuya abone ol, yayınla (QoS 0) */
  function viaHub(url, addr, inb, note) {
    const topic = (a) => 'alcakirtifa/' + VER + '/' + a, str = (s) => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    const pkt = (h, body) => { const l = []; let n = body.length; do { let d = n & 127; n >>= 7; if (n) d |= 128; l.push(d); } while (n); const a = new Uint8Array(1 + l.length + body.length); a[0] = h; a.set(l, 1); a.set(body, 1 + l.length); return a; };
    return chan((C) => {
      const ws = new WebSocket(url, 'mqtt'); ws.binaryType = 'arraybuffer'; let buf = new Uint8Array(0); C.gap = 25000; C.ping = (w) => w.send(pkt(0xc0, []));
      ws.onopen = () => ws.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('ai' + rid(8))]));
      ws.onmessage = (e) => {
        const a = new Uint8Array(e.data), b = new Uint8Array(buf.length + a.length); b.set(buf); b.set(a, buf.length); buf = b;
        for (;;) {
          if (buf.length < 2) return; let n = 0, k = 1, sh = 0; for (;;) { if (k >= buf.length) return; const d = buf[k++]; n |= (d & 127) << sh; sh += 7; if (!(d & 128)) break; if (sh > 21) { ws.close(); return; } }
          if (n > 65536) { ws.close(); return; } if (buf.length < k + n) return; const t = buf[0] >> 4, p = buf.subarray(k, k + n); buf = buf.slice(k + n);
          if (t === 2) { if (p[1] === 0) ws.send(pkt(0x82, [0, 1, ...str(topic(addr)), 0])); else ws.close(); } else if (t === 9) C.up(); else if (t === 3 && p.length > 2) { const l = p[0] << 8 | p[1]; inb(td.decode(p.subarray(2 + l))); }
        }
      };
      C.send = (to, s) => { if (C.ok && ws.readyState === 1) ws.send(pkt(0x30, [...str(topic(to)), ...te.encode(s)])); }; return ws;
    }, note);
  }

  /* Bir adresi bütün kanallarda dinler. Aynı mesaj birden çok kanaldan gelirse bir kez işlenir */
  function listen(addr, rooms, got) {
    const seen = new Set(), Q = { addr, ready: null, closed: false, get ok() { return Q.ch.some(c => c.ok); }, get off() { return Q.ch.every(c => c.off); }, get all() { return Q.ch.every(c => c.ok || c.off); }, close() { Q.closed = true; for (const c of Q.ch) c.close(); }, ch: [] };
    const inb = async (s) => { if (Q.closed || s.length > 30000) return; const q = rooms.find(r => s.startsWith(r.addr.slice(0, 6))); if (!q) return; let o; try { o = await unseal(q, s); } catch (e) { return; } if (Q.closed || !o || typeof o.i !== 'string' || typeof o.f !== 'string' || !/^[0-9a-f]{32}$/.test(o.f) || seen.has(o.i)) return; seen.add(o.i); if (seen.size > 600) seen.clear(); if (o.f !== addr || o.u !== uid) got(o, q); };
    Q.send = async (to, q, o) => { o.i = rid(6); o.f = addr; o.u = uid; const s = await seal(q, o); if (!Q.closed) for (const c of Q.ch) try { c.send(to, s); } catch (e) { /* o kanal az önce kapandı */ } };
    const note = () => {}; for (const u of HUBS) Q.ch.push(viaHub(u, addr, inb, note)); return Q;
  }
  async function until(f, ms) { const t = T() + ms; for (;;) { const v = f(); if (v) return v; if (T() > t) return null; await wait(60); } }

  /* ---------------- doğrudan bağlantı ---------------- */
  const LINKS = new Set();
  function link(to, cid) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), K = { pc, to, cid, slot: -1, open: false, gone: false, seen: T(), rtt: 0, made: T() }; LINKS.add(K);
    K.r = pc.createDataChannel('r', { negotiated: true, id: 0 }); K.u = pc.createDataChannel('u', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 }); K.u.binaryType = 'arraybuffer';
    K.r.onopen = K.u.onopen = () => { if (!K.open && !K.gone && K.r.readyState === 'open' && K.u.readyState === 'open') { K.open = true; K.seen = T(); K.ready && K.ready(); } };
    K.r.onmessage = (e) => { K.seen = T(); if (typeof e.data !== 'string' || e.data.length > 200000) return; let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (!m || typeof m.t !== 'string' || K.gone || (K.host && flood(K, 'rq', 220, 700))) return;
      if (K.host && m.t === 'join') { if (K.asked) return; K.asked = true; owns(m).then(ok => { if (K.gone || !N.host) return; if (ok && m.u !== uid) fromGuest(K, m); else cut(K); }).catch(() => cut(K)); return; }
      try { K.host ? fromGuest(K, m) : fromHost(m); } catch (x) { console.error(x); } };
    K.u.onmessage = (e) => { K.seen = T(); if (e.data instanceof ArrayBuffer && e.data.byteLength < 4096 && !K.gone) try { packet(K, new Uint8Array(e.data)); } catch (x) { console.error(x); } };
    K.r.onclose = () => drop(K); pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(K); };
    K.say = (m) => { if (K.open && K.r.readyState === 'open') try { K.r.send(JSON.stringify(m)); } catch (e) { /* kapanıyor */ } };
    K.cast = (b) => { if (K.open && K.u.readyState === 'open' && K.u.bufferedAmount < 60000) try { K.u.send(b); } catch (e) { /* kapanıyor */ } }; return K;
  }
  function cut(K) { K.gone = true; K.open = false; LINKS.delete(K); try { K.pc.close(); } catch (e) { /* kapalı */ } }
  /* Adres adayları toplansın; ilk dış adres gelince biraz daha bekleyip gönder, geç gelenler ayrıca yollanır */
  function gather(pc, late) {
    return new Promise((res) => {
      let ok = false, q = 0; const end = () => { if (ok) return; ok = true; clearTimeout(t); clearTimeout(q); res(); }, t = setTimeout(end, 2200);
      pc.onicecandidate = (e) => { if (!e.candidate) return; if (ok) late(e.candidate.toJSON()); else if (!q && / typ srflx/.test(e.candidate.candidate)) q = setTimeout(end, 250); };
      pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') end(); }; if (pc.iceGatheringState === 'complete') end();
    });
  }

  /* ---------------- ev sahibi ---------------- */
  const pend = new Map(); let calm = 0, rest = 0, moving = false;
  async function hostGot(o, q) {
    if (!N.on || !N.host || q !== R || !ear || o.u === uid) return;
    if (o.t === 'hello') {
      if (o.h) { const a = num(o.n, 1, MAX), b = N.list.length; if (a > b || (a === b && o.u < uid)) { if (!moving && T() > calm) stepDown(); } else if (!flood(ear, 'hq', 1, 4)) ear.send(R.addr, R, { t: 'hello', h: 1, n: b }); return; }       // aynı odanın iki ev sahibi var: kalabalık olan, eşitse kimliği küçük olan kalır
      if (!flood(ear, 'sq', 12, 40)) ear.send(o.f, R, { t: 'hi', n: N.list.length, m: MAX, g: N.gen }); return;
    }
    if (o.t === 'cand') { const K = pend.get(o.c); if (K && o.k) K.pc.addIceCandidate(o.k).catch(() => {}); return; }
    if (o.t !== 'offer' || o.to !== uid || typeof o.s !== 'string' || typeof o.c !== 'string') return; let K = pend.get(o.c); if (K) { if (K.answer) ear.send(o.f, R, { t: 'answer', c: o.c, s: K.answer }); return; }
    if (N.list.length >= MAX && !N.list.some(p => p.u === o.u)) { ear.send(o.f, R, { t: 'full' }); return; }
    if (LINKS.size > MAX + 6) { const old = [...LINKS].find(k => k.host && !k.open); if (!old) return; pend.delete(old.cid); cut(old); }      // yarım kalmış en eski deneme yer açar
    K = link(o.f, o.c); K.host = true; pend.set(o.c, K); setTimeout(() => { pend.delete(o.c); if (!K.open) cut(K); }, 25000);
    try { await K.pc.setRemoteDescription({ type: 'offer', sdp: o.s }); await K.pc.setLocalDescription(await K.pc.createAnswer()); await gather(K.pc, (k) => ear && ear.send(o.f, R, { t: 'cand', c: o.c, k })); K.answer = K.pc.localDescription.sdp; if (N.on && ear) ear.send(o.f, R, { t: 'answer', c: o.c, s: K.answer }); } catch (e) { pend.delete(o.c); cut(K); }
  }
  const clean = (o) => ({ c: num(o && o.c, 0, 7), n: [0, 1, 2].map(i => num(o && o.n && o.n[i], 0, 99)), l: o && typeof o.l === 'string' ? o.l.replace(/[^0-9a-z]/g, '').slice(0, 40) : '' });
  const num = (v, a, b) => (typeof v === 'number' && v >= a && v <= b ? Math.floor(v) : a);
  function fromGuest(K, m) {
    if (m.t === 'join') {
      if (K.slot >= 0 || typeof m.u !== 'string' || m.u.length > 40) return; let p = N.list.find(q => q.u === m.u), was = !!p; const me = clean(m.me);
      if (p) { const o = links.get(p.s); if (o && o !== K) { o.slot = -1; cut(o); } p.w8 = 0; } else {
        if (N.list.length >= MAX) { K.say({ t: 'full' }); setTimeout(() => cut(K), 400); return; }
        let s = m.old && typeof m.old.s === 'number' ? num(m.old.s, 0, MAX - 1) : 0; if (N.list.some(q => q.s === s)) { s = 0; while (N.list.some(q => q.s === s)) s++; }      // kopup dönen eski sırasını alır: yarıştaki yeri kaybolmaz
        if (N.list.some(q => q.c === me.c)) { let c = 0; while (N.list.some(q => q.c === c)) c++; me.c = c; }
        p = { s, u: m.u, o: ++ord, c: me.c, n: me.n, l: me.l, k: 0, d: 0, w: 0, r: 0 }; if (m.old) { p.k = num(m.old.k, 0, 9999); p.d = num(m.old.d, 0, 9999); p.w = num(m.old.w, 0, 999); } N.list.push(p);
      }
      K.slot = p.s; links.set(p.s, K); K.say({ t: 'welcome', s: p.s, g: N.gen, list: pub(), w: H.world(), h: T() }); share(); if (!was) H.join(p); return;
    }
    if (K.slot < 0) return; if (m.t === 'bye') { drop(K); return; }
    if (m.t === 'x' && m.m && typeof m.m.t === 'string') { const f = K.slot, o = { t: 'y', f, m: m.m }; if (m.o === undefined || m.o === -1) { for (const [s, q] of links) if (s !== f) q.say(o); H.msg(f, m.m); } else if (m.o === N.slot) H.msg(f, m.m); else { const q = links.get(m.o); if (q) q.say(o); } }
  }
  const pub = () => N.list.map(p => ({ s: p.s, u: p.u, o: p.o, c: p.c, n: p.n, l: p.l, k: p.k, d: p.d, w: p.w, r: p.r }));
  function share() { if (!N.host) return; const o = { t: 'list', list: pub(), g: N.gen }; for (const K of links.values()) K.say(o); }
  function drop(K) {
    if (K.gone) return; const s = K.slot; cut(K); if (!N.on) { if (K.fail) K.fail(); return; }
    if (N.host) { if (s >= 0 && links.get(s) === K) { links.delete(s); const i = N.list.findIndex(p => p.s === s); if (i >= 0) { const p = N.list.splice(i, 1)[0]; share(); H.leave(p); } } } else if (K === up) { up = null; revive(false); } else if (K.fail) K.fail();
  }
  function takeHost(gen) {
    N.host = true; N.gen = gen; links.clear(); if (up) { const k = up; up = null; cut(k); } if (!L || !L.host) { if (L) L.close(); L = hostEar(R); } const q = ear = L; calm = 0; rest = 20000;
    /* "Bu odanın sahibi benim" duyurusu: aynı odayı aynı anda açan ya da kopmadan sonra ikiye bölünen odalar birbirini böyle bulur */
    let n = 0; const call = () => { if (q.closed || !N.on || !N.host) return; if (q.ok && L === q) { q.send(R.addr, R, { t: 'hello', h: 1, n: N.list.length }); n++; } setTimeout(call, n < 4 ? 900 : 9000); }; setTimeout(call, 50);
  }
  function hostEar(q) { const e = listen(q.addr, [q], hostGot); e.host = true; return e; }
  /* Oda birleşmesi: önce öteki ev sahibine gerçekten bağlanırım, ancak o zaman misafirlerimi yollarım. Sahte bir duyuru odayı dağıtamaz; boşa çıkan denemeden sonra bir süre dinlenilir */
  async function stepDown() {
    const me = ++run, q = R, mine = N.list.find(p => p.u === uid), my = ear;      // bu sırada oda çalışmayı sürdürür, yeni gelenleri de almaya devam eder
    moving = true; L = null;
    try { const h = await find([q], 3000, me); if (me !== run) return; if (h) { const old = [...links.values()]; await enter(q, me, mine); links.clear(); for (const K of old) { K.slot = -1; K.say({ t: 'go' }); } setTimeout(() => { for (const K of old) cut(K); }, 300); my.close(); if (ear === my) ear = null; moving = false; done(); return; } } catch (e) { if (me !== run) return; } moving = false;
    if (!N.host) { leave(true); H.lost('Bağlantı koptu. Oyun tek başına sürüyor.'); return; }
    if (L && L !== my) L.close(); L = my; calm = T() + rest; rest = Math.min(rest * 2, 300000); done();       // orada kimse yok: odam olduğu gibi sürer
  }

  /* ---------------- misafir ---------------- */
  const heard = new Map(), mute = new Map(); let wantAnswer = null;                                       // mute: yanıt vermeyen ev sahipleri; iki denemeden sonra aranmaz
  function guestGot(o, q) {
    if (o.t === 'hi') { if ((mute.get(o.u) || 0) > 1) return; const h = { n: num(o.n, 0, 99), m: num(o.m, 1, 99), g: num(o.g, 0, 1e6), u: String(o.u) }, a = heard.get(q.code); if (!a || a.u === h.u || h.g > a.g || (h.g === a.g && (h.n > a.n || (h.n === a.n && h.u < a.u)))) heard.set(q.code, h); return; }
    const A = wantAnswer; if (o.t === 'full') { if (A) A.full = true; return; }
    if (A && o.c === A.cid) { if (o.t === 'answer' && typeof o.s === 'string' && !A.done) { A.done = true; A.pc.setRemoteDescription({ type: 'answer', sdp: o.s }).then(() => { for (const k of A.wait) A.pc.addIceCandidate(k).catch(() => {}); A.wait = []; }).catch(() => { A.bad = true; }); } else if (o.t === 'cand' && o.k) { if (A.pc.remoteDescription) A.pc.addIceCandidate(o.k).catch(() => {}); else A.wait.push(o.k); } }
  }
  /* Odaların ev sahiplerine seslenir. Tek oda: ilk yanıtta döner. Birden çok oda: yanıtlar için kısa süre bekler */
  async function find(rooms, ms, me, min) {
    heard.clear(); if (!L || L.closed || L.host) { if (L) L.close(); L = listen(rid(16), rooms, guestGot); } const t0 = T(); let next = 0, first = 0, all = 0;
    for (;;) {
      if (me !== run) return null; if (L.ok) { if (!first) first = T(); if (!all && (L.all || T() - first > 4000)) { all = T(); next = 0; } if (T() > next) { next = T() + 650; for (const q of rooms) L.send(q.addr, q, { t: 'hello' }); } }
      const l = rooms.filter(q => heard.has(q.code) && (min === undefined || heard.get(q.code).g >= min)); if (l.length && (rooms.length === 1 || (all && T() - all > 900))) { l.sort((a, b) => { const x = heard.get(a.code), y = heard.get(b.code); return (y.n < y.m ? y.n + 1 : 0) - (x.n < x.m ? x.n + 1 : 0); }); return { q: l[0], h: heard.get(l[0].code) }; }
      if (L.off) throw Error('ag'); if (all && T() - all > ms) return null; if (!first && T() - t0 > 9000) throw Error('ag'); await wait(50);
    }
  }
  /* Bulunan odaya doğrudan bağlan */
  async function enter(q, me, old) {
    const host = heard.get(q.code); if (!host) throw Error('cevap'); R = q; H.status('Odaya bağlanılıyor…'); const cid = rid(6), K = link(q.addr, cid), A = wantAnswer = { cid, pc: K.pc, wait: [], done: false }; let sent = 0, open = false; K.ready = () => { open = true; };
    try {
      await K.pc.setLocalDescription(await K.pc.createOffer()); await gather(K.pc, (k) => L && L.send(q.addr, q, { t: 'cand', c: cid, k })); const s = K.pc.localDescription.sdp, t = T() + 14000;
      while (!open) { if (me !== run) throw Error('iptal'); if (A.full) throw Error('dolu'); if (A.bad || K.gone || T() > t) throw Error(A.done ? 'nat' : 'cevap'); if (!A.done && T() > sent) { sent = T() + 1800; L.send(q.addr, q, { t: 'offer', to: host.u, c: cid, s }); } await wait(40); }
    } catch (e) { wantAnswer = null; cut(K); if (e.message === 'cevap') mute.set(host.u, (mute.get(host.u) || 0) + 1); throw e; }
    wantAnswer = null; up = K; best = 1e9; pongs = 0; const w = new Promise((res, rej) => { waiters.push([res, rej]); setTimeout(() => rej(Error('cevap')), 7000); }); K.fail = () => { for (const x of waiters.splice(0)) x[1](Error('cevap')); };
    K.say({ t: 'join', u: uid, k: proof, me: H.me(), old }); try { await w; } catch (e) { if (up === K) up = null; cut(K); throw e; } if (me !== run) { cut(K); throw Error('iptal'); }
    setTimeout(() => { if (!N.host && N.on && L && !wantAnswer && up) { L.close(); L = null; } }, 4000);                       // içerideyken tanışma kanalına gerek yok
  }
  function fromHost(m) {
    if (m.t === 'welcome') { N.on = true; N.host = false; N.slot = num(m.s, 0, MAX - 1); N.gen = num(m.g, 0, 1e6); N.code = R.open ? '' : R.code; N.open = R.open; N.calm = R.code.startsWith('#gezi'); setList(m.list); ord = Math.max(0, ...N.list.map(p => p.o)); if (typeof m.h === 'number') N.off = m.h - T(); const w = waiters.splice(0); H.ready(m.w && typeof m.w === 'object' ? m.w : {}); for (const x of w) x[0](); beat(); return; }
    if (m.t === 'full') { for (const x of waiters.splice(0)) x[1](Error('dolu')); return; } if (!N.on) return;
    if (m.t === 'list') { const a = N.list; setList(m.list); for (const p of N.list) if (!a.some(q => q.s === p.s && q.u === p.u)) H.join(p); for (const p of a) if (!N.list.some(q => q.s === p.s && q.u === p.u)) H.leave(p); }
    else if (m.t === 'y') { if (m.m && typeof m.m.t === 'string') H.msg(num(m.f, 0, MAX - 1), m.m); } else if (m.t === 'bye' || m.t === 'go') { const k = up; up = null; if (k) cut(k); revive(m.t === 'bye'); }
  }
  function setList(l) { if (!Array.isArray(l)) return; N.list = l.slice(0, MAX).filter(p => p && typeof p.u === 'string').map(p => Object.assign({ s: num(p.s, 0, MAX - 1), u: p.u.slice(0, 40), o: num(p.o, 0, 1e9), k: num(p.k, 0, 9999), d: num(p.d, 0, 9999), w: num(p.w, 0, 999), r: num(p.r, 0, 9999) }, clean(p))); }

  /* Ev sahibiyle bağlantı koptu: önce odaya yeniden seslen, yanıt yoksa sıradaki oyuncu ev sahibi olur */
  async function revive(bye) {
    if (!N.on) return; const me = ++run, gen = N.gen, mine = N.list.find(p => p.u === uid), rest = N.list.filter(p => p.s !== hostSlot()).sort((a, b) => a.o - b.o), old = N.list.find(p => p.s === hostSlot()); N.busy = true; H.status('Bağlantı yenileniyor…');
    try {
      if (!bye) { const h = await find([R], 2600, me); if (me !== run) return; if (h) { await enter(R, me, mine); done(); return; } }
      if (old) { N.list = N.list.filter(p => p !== old); H.leave(old, true); }
      for (const p of rest) {
        if (p.u === uid) { const now = T(); for (const q of N.list) if (q.u !== uid) q.w8 = now + 14000; ord = Math.max(0, ...N.list.map(q => q.o)); takeHost(gen + 1); N.off = 0; done(); H.moved(true); return; }
        const h = await find([R], 6500, me, gen + 1); if (me !== run) return; if (h) { await enter(R, me, mine); done(); H.moved(false); return; } N.list = N.list.filter(q => q !== p); H.leave(p, true);
      }
      throw Error('koptu');
    } catch (e) { if (me === run) { leave(true); H.lost('Bağlantı koptu. Oyun tek başına sürüyor.'); } }
  }
  function done() { N.busy = false; H.status(''); }
  const hostSlot = () => { let b = null; for (const p of N.list) if (!b || p.o < b.o) b = p; return N.host ? N.slot : b ? b.s : -1; };

  /* ---------------- paketler ---------------- */
  /* [1, durum…] misafirden · [2, {sıra, uzunluk, durum…}…] ev sahibinden · [3, t, rtt] nabız · [4, t, ev sahibinin saati] yanıtı */
  function packet(K, a) {
    const v = new DataView(a.buffer, a.byteOffset, a.length);
    if (a[0] === 1 && K.host) { if (K.slot < 0 || a.length > 400 || flood(K, 'pq', 70, 140)) return; const d = a.slice(1); H.state(K.slot, d); outq.push([K.slot, d]); if (document.hidden || T() - lastOut > 24) flush(); }
    else if (a[0] === 2 && !K.host) { let i = 1; while (i + 3 <= a.length) { const s = a[i], n = v.getUint16(i + 1); i += 3; if (i + n > a.length) return; H.state(s, a.slice(i, i + n)); i += n; } }
    else if (a[0] === 3 && a.length >= 11 && !flood(K, 'bq', 4, 12)) { const b = new Uint8Array(17), w = new DataView(b.buffer); b[0] = 4; w.setFloat64(1, v.getFloat64(1)); w.setFloat64(9, T()); K.cast(b); if (K.host) { const p = N.list.find(q => q.s === K.slot); if (p) p.r = v.getUint16(9); } }
    else if (a[0] === 4 && a.length >= 17) { const r = T() - v.getFloat64(1); if (r >= 0 && r < 9000) { K.rtt = K.rtt ? K.rtt * 0.8 + r * 0.2 : r; N.rtt = Math.round(K.rtt); best *= 1.02; if (r < best || pongs++ < 1) { best = Math.min(best, r); N.off = v.getFloat64(9) + r / 2 - T(); } } }
  }
  function flush() {
    if (!outq.length) return; lastOut = T(); const q = outq; outq = [];
    for (const K of links.values()) { let b = [], n = 1; const go = () => { if (!b.length) return; const a = new Uint8Array(n); a[0] = 2; let i = 1; for (const [s, d] of b) { a[i] = s; a[i + 1] = d.length >> 8; a[i + 2] = d.length & 255; a.set(d, i + 3); i += 3 + d.length; } K.cast(a); b = []; n = 1; }; for (const e of q) { if (e[0] === K.slot) continue; if (n + 3 + e[1].length > 1150) go(); b.push(e); n += 3 + e[1].length; } go(); }
  }
  /* Kendi durumum: misafir ev sahibine yollar, ev sahibi doğrudan dağıtır */
  function cast(d) { if (!N.on) return; if (N.host) { outq.push([N.slot, d]); flush(); } else if (up) { const a = new Uint8Array(1 + d.length); a[0] = 1; a.set(d, 1); up.cast(a); } }
  function say(m, to) { if (!N.on) return; if (N.host) { const o = { t: 'y', f: N.slot, m }; if (to === undefined || to === -1) for (const K of links.values()) K.say(o); else { const K = links.get(to); if (K) K.say(o); } } else if (up) up.say({ t: 'x', o: to === undefined ? -1 : to, m }); }

  /* Saniyede bir: nabız, sessiz kalan bağlantıların temizliği, puan tablosunun yenilenmesi */
  function beat() {
    clearInterval(tick); let n = 0; const f = () => {
      if (!N.on) { clearInterval(tick); return; } const now = T(); n++; const b = new Uint8Array(11), w = new DataView(b.buffer); b[0] = 3; w.setFloat64(1, now); w.setUint16(9, Math.min(9999, N.rtt | 0));
      if (N.host) { for (const K of [...links.values()]) if (now - K.seen > 9000) drop(K); for (const p of N.list.slice()) if (p.w8 && now > p.w8 && !links.has(p.s)) { N.list.splice(N.list.indexOf(p), 1); share(); H.leave(p); } if (n % 3 === 0) share(); if (outq.length) flush(); } else if (up) { up.cast(b); if (now - up.seen > 7000) drop(up); }
    }; tick = setInterval(f, 1000); f();
  }

  /* ---------------- dışarıya açık işlemler ---------------- */
  const WHY = { ag: 'Haberleşme noktalarına ulaşılamadı. İnternet bağlantını ya da güvenlik duvarını kontrol et.', dolu: 'Oda dolu (' + MAX + ' kişi).', nat: 'Oda bulundu ama ağın doğrudan bağlantıya izin vermiyor. Başka bir ağla (ör. ev interneti) dene.', cevap: 'Oda yanıt vermedi. Yeniden dene.', yok: 'Bu kodla açık bir oda yok. Kodu kontrol et; odayı kuran oyunda olmalı, sayfa ikinizde de güncel olmalı (yenilemen yeter).' };
  function fail(text) { stop(); H.lost(text); }
  function begin() { stop(); mute.clear(); const me = ++run; N.busy = true; return me; }
  async function safe(me, f) { try { if (!able()) throw Error('eski'); await ident(); if (me !== run) return; await f(); if (me === run) done(); } catch (e) { if (me !== run) return; const k = e && e.message; if (!WHY[k] && k !== 'eski') console.error(e); fail(k === 'eski' ? 'Bu tarayıcı çevrimiçi oyunu desteklemiyor.' : WHY[k] || 'Bağlantı kurulamadı. Yeniden dene.'); } }
  function openAs(q) { R = q; N.on = true; N.slot = 0; N.code = q.open ? '' : q.code; N.open = q.open; N.calm = q.code.startsWith('#gezi'); N.off = 0; N.rtt = 0; ord = 1; const c = clean(H.me()); N.list = [{ s: 0, u: uid, o: 1, c: c.c, n: c.n, l: c.l, k: 0, d: 0, w: 0, r: 0 }]; takeHost(1); H.ready(null); beat(); }
  const code = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), x => ABC[x & 31]).join('');
  const tidy = (s) => String(s || '').toUpperCase().replace(/İ/g, 'I').replace(/[^A-Z0-9]/g, '').replace(/[O0]/g, 'Q').replace(/[I1]/g, 'L').slice(0, 6);
  /* Yeni özel oda */
  function create() { const me = begin(); H.status('Oda kuruluyor…'); return safe(me, async () => { const q = await room(code()); if (me !== run) return; await earFor(q, me); }); }
  async function earFor(q, me) { if (L) L.close(); const t = L = hostEar(q); await until(() => me !== run || t.ok || t.off, 11000); if (me !== run) { t.close(); return; } if (!t.ok) throw Error('ag'); openAs(q); }
  /* Kodla katıl */
  function join(c) { const me = begin(); H.status('Oda aranıyor…'); return safe(me, async () => { c = tidy(c); if (c.length !== 6) throw Error('yok'); const q = await room(c); if (me !== run) return; const h = await find([q], 6000, me); if (me !== run) return; if (!h) throw Error('yok'); if (h.h.n >= h.h.m) throw Error('dolu'); await enter(q, me); }); }
  /* Herkese açık odalar: en kalabalık boş yerli odaya gir, yoksa ilkini aç. Düello ve serbest dolaşma odaları ayrıdır */
  function quick(calm) {
    const me = begin(); H.status('Açık oda aranıyor…'); return safe(me, async () => {
      const all = await Promise.all(Array.from({ length: ROOMS }, (x, i) => room((calm ? '#gezi' : '#acik') + (i + 1)))); if (me !== run) return; const bad = new Set();
      for (let k = 0; k < 4; k++) {
        const h = await find(all.filter(q => !bad.has(q.code)), 2000, me); if (me !== run) return; if (h && h.h.n < h.h.m) { try { await enter(h.q, me); return; } catch (e) { if (me !== run || e.message === 'iptal') return; mute.set(h.h.u, 9); if (e.message === 'nat') bad.add(h.q.code); else await wait(300); continue; } }
        const q = all.find(x => !heard.has(x.code) && !bad.has(x.code)); if (!q) throw Error('dolu'); await earFor(q, me); return;
      }
      throw Error('cevap');
    });
  }
  function stop() { clearInterval(tick); run++; moving = false; const l = L, l2 = ear; L = ear = null; if (l) l.close(); if (l2 && l2 !== l) l2.close(); for (const K of [...LINKS]) cut(K); links.clear(); pend.clear(); up = null; waiters = []; wantAnswer = null; outq = []; N.on = N.host = N.busy = false; N.slot = -1; N.list = []; N.code = ''; N.open = false; N.rtt = 0; }
  /* Odadan çık. Ötekilere haber verilir ki beklemesinler */
  function leave(quiet) { if (N.on && !quiet) { if (N.host) for (const K of links.values()) K.say({ t: 'bye' }); else if (up) up.say({ t: 'bye' }); } const old = [...LINKS]; for (const K of old) K.gone = true; if (old.length && !quiet) { LINKS.clear(); setTimeout(() => { for (const K of old) try { K.pc.close(); } catch (e) { /* kapalı */ } }, 250); } stop(); }
  window.addEventListener('pagehide', () => { if (N.on) { if (N.host) for (const K of links.values()) K.say({ t: 'bye' }); else if (up) up.say({ t: 'bye' }); } for (const K of [...LINKS]) cut(K); if (L) L.close(); if (ear) ear.close(); });
  /* Geri tuşuyla bellekten dönen sayfa: bağlantılar çoktan kapandı */
  window.addEventListener('pageshow', (e) => { if (e.persisted && (N.on || N.busy)) { stop(); H.lost('Sayfadan ayrılınca oda bağlantın kapandı. Yeniden katılabilirsin.'); } });

  return { N, H, able, create, join, quick, leave, say, cast, share, tidy, flush, now: () => T() + N.off, get uid() { return uid; }, get me() { return N.list.find(p => p.s === N.slot); }, at: (s) => N.list.find(p => p.s === s), get hostSlot() { return hostSlot(); }, _: { room, listen, LINKS, ident, owns, async host(c) { const me = begin(); await ident(); const q = await room(c); await earFor(q, me); done(); }, async guest(c) { const me = begin(); await ident(); const q = await room(c), h = await find([q], 6000, me); await enter(h.q, me); done(); }, get L() { return L; }, get ear() { return ear; }, get up() { return up; }, links } };
})();
