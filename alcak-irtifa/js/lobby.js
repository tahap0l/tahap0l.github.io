'use strict';
/* Çevrimiçi penceresi: ad ve renk, hemen katılma, oda kurma, kodla ya da bağlantıyla katılma, oda bilgisi */

const Lobby = (() => {
  const $ = (id) => document.getElementById(id), O = Online, N = Net.N;
  let open = null, close = null, copyT = 0, shut = '';
  const page = () => { const m = document.querySelector('meta[property="og:url"]'); return /^https?:$/.test(location.protocol) && !/^(localhost|127\.|\[)/.test(location.hostname) ? location.origin + location.pathname : m ? m.content : ''; };
  const link = () => page() + '?oda=' + N.code;

  function sync() {
    const p = $('panelOnline'); if (!p || p.hidden && !open) return; const id = O.ident(), on = O.on || (N.on && !!N.list.length), busy = O.wait && !O.on;
    $('onName').textContent = O.nameOf({ n: id.n }); $('onName').style.color = O.COLORS[id.c]; const cs = $('onCols'); if (!cs.children.length) O.COLORS.forEach((c, i) => { const b = document.createElement('button'); b.type = 'button'; b.id = 'onc-' + i; b.style.setProperty('--c', c); b.setAttribute('aria-label', 'Renk ' + (i + 1)); b.addEventListener('click', () => { Save.opt.net.c = i; Save.saveOpt(); Sfx.ui(); sync(); }); cs.appendChild(b); }); [...cs.children].forEach((b, i) => { b.classList.toggle('sel', i === id.c); b.setAttribute('aria-pressed', i === id.c); });
    $('onStart').hidden = on; $('onRoom').hidden = !on; for (const k of ['onQuick', 'onMake', 'onJoin', 'onCode', 'onRoll']) $(k).disabled = busy || !!shut; $('onCancel').hidden = !busy; $('onHead').textContent = on ? N.list.length + '/' + N.max : '';
    const t = $('onNote'), s = O.S; t.textContent = shut || (busy ? s.note || 'Bağlanılıyor…' : s.err || s.note); t.classList.toggle('bad', !busy && !!(shut || s.err)); t.classList.toggle('busy', busy);
    { const f = on ? s.free : O.pick, lock = on ? !N.host || N.open : busy || !!shut; for (const [id, v] of [['onDuel', !f], ['onFree', f]]) { $(id).classList.toggle('sel', v); $(id).setAttribute('aria-pressed', v); $(id).disabled = lock; } }
    if (!on) return; $('onRoomT').textContent = N.open ? 'Herkese açık oda' : 'Oda kodu'; $('onRoomCode').textContent = N.open ? 'AÇIK' : N.code; $('onCopy').hidden = N.open; $('onShare').hidden = N.open || !navigator.share; $('onCopy').textContent = copyT ? 'Kopyalandı' : 'Bağlantıyı kopyala';
    const c = Sprint.S.call, run = Sprint.running(), mine = c && c.in.has(N.slot); $('onRaceCar').hidden = $('onRaceBoat').hidden = !!c || run; $('onRaceCar').disabled = $('onRaceBoat').disabled = !O.crew; $('onRaceIn').hidden = !c || mine; $('onRaceOut').hidden = !Sprint.on && !mine; $('onRaceOut').textContent = Sprint.on ? 'Yarıştan çık' : 'Vazgeç';
    const chase = $('onPursuit');
    chase.hidden = N.open || !N.host;
    chase.disabled = !Pursuit.active && (!O.crew || !!c || run);
    chase.textContent = Pursuit.active ? 'Takibi bitir' : 'Polis-kaçak başlat';
    $('onPursuitNote').hidden = N.open;
    if (Pursuit.active) { $('onRaceCar').disabled = $('onRaceBoat').disabled = $('onDuel').disabled = true; }
    $('onRaceN').textContent = Sprint.on ? 'Yarıştasın.' : run ? 'Yarış sürüyor. Bitince yenisine çağırabilirsin.' : c ? Sprint.KIND[c.k].place + ' · ' + c.in.size + ' sürücü hazır · ' + Sprint.secs() + ' saniye' : O.crew ? 'Çağrıya 20 saniye içinde katılanlar yarışır, boş yerlere yapay sürücüler girer.' : 'Odaya ikinci oyuncu gelince yarışa çağırabilirsin.';
    let h = '<div class="oda-h"><span>OYUNCULAR</span><i>' + (s.free ? N.list.length + '/' + N.max : 'VURUŞ / DÜŞÜŞ') + '</i></div>'; for (const q of O.order()) h += '<div class="oda-r' + (q.s === N.slot ? ' ben' : '') + '"><u style="background:' + O.COLORS[q.c] + '"></u><span>' + O.nameOf(q) + (q.s === N.slot ? '<em>sen</em>' : '') + (q.o === Math.min(...N.list.map(x => x.o)) ? '<em>oda sahibi</em>' : '') + (q.r ? '<em>' + q.r + ' ms</em>' : '') + '</span>' + (q.w ? '<s>★ ' + q.w + '</s>' : '') + (s.free ? '' : '<b>' + q.k + ' / ' + q.d + '</b>') + '</div>'; $('onList').innerHTML = h;
  }
  async function copy() {
    const t = link(); let ok = false; try { await navigator.clipboard.writeText(t); ok = true; } catch (e) { const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(a); a.select(); try { ok = document.execCommand('copy'); } catch (x) { /* aşağıda elle kopyalanır */ } a.remove(); }
    if (ok) { clearTimeout(copyT); copyT = setTimeout(() => { copyT = 0; sync(); }, 2200); } else O.S.note = t; Sfx.ui(); sync();
  }
  const go = (f) => { Sfx.init(); Sfx.ui(); f(); sync(); };

  function init(panel, closePanel) {
    $('onPursuit').addEventListener('click', () => { Pursuit.toggle(); sync(); });
    open = () => panel('panelOnline'); close = closePanel; O.onPanel(() => { if (!$('panelOnline').hidden) sync(); });
    if (window.claude) shut = 'Bu önizlemede çevrimiçi oyun kapalı. Oyunun kendi sayfasında açabilirsin: ' + page(); else if (!O.able) shut = 'Bu tarayıcı çevrimiçi oyunu desteklemiyor.';
    $('btnOnline').addEventListener('click', () => { Sfx.init(); Sfx.ui(); open(); }); $('btnPauseOnline').addEventListener('click', () => { Sfx.ui(); open(); }); $('btnOnlineClose').addEventListener('click', () => { if (O.wait && !O.on) O.cancel(); close(); });
    for (const [id, v] of [['onDuel', false], ['onFree', true]]) $(id).addEventListener('click', () => { Sfx.init(); Sfx.ui(); O.choose(v); sync(); });
    $('onQuick').addEventListener('click', () => go(O.quick)); $('onMake').addEventListener('click', () => go(O.create)); $('onJoin').addEventListener('click', join); $('onCancel').addEventListener('click', () => { Sfx.ui(); O.cancel(); sync(); });
    $('onRoll').addEventListener('click', () => { O.ident(); Save.opt.net.n = [Math.floor(Math.random() * 20), Math.floor(Math.random() * 20), 0]; Save.saveOpt(); Sfx.ui(); sync(); });
    $('onCode').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); join(); } }); $('onCode').addEventListener('input', () => { const c = pick($('onCode').value); if (c !== null) $('onCode').value = c; });
    $('onCopy').addEventListener('click', copy); $('onShare').addEventListener('click', () => { navigator.share({ title: 'Alçak İrtifa', text: 'Odama gel: ' + N.code, url: link() }).catch(() => {}); }); $('onLeave').addEventListener('click', () => { Sfx.ui(); if (O.on) Game.toMenu(); else { O.cancel(); sync(); } });
    for (const k of ['Car', 'Boat']) $('onRace' + k).addEventListener('click', () => { Sfx.ui(); Sprint.ask(k.toLowerCase()); sync(); }); $('onRaceIn').addEventListener('click', () => { Sprint.join(1); sync(); }); $('onRaceOut').addEventListener('click', () => { if (Sprint.on) Game.leaveEvent(); else { Sprint.join(0); sync(); } });
    setInterval(() => { if (!$('panelOnline').hidden) sync(); }, 1000);
  }
  /* Kutuya bütün bağlantı yapıştırılırsa içindeki kod alınır */
  function pick(v) { const m = /[?&#]oda=([A-Za-z0-9]{4,8})/.exec(v); return m ? Net.tidy(m[1]) : null; }
  function join() { const c = Net.tidy(pick($('onCode').value) || $('onCode').value); if (c.length !== 6) { O.S.err = 'Kod altı harf ya da rakamdan oluşur.'; Sfx.deny(); sync(); return; } $('onCode').value = c; go(() => O.join(c)); }
  /* Sayfa ?oda=KOD ile açıldıysa pencere kodla birlikte gelir; ses için bir tıklama gerekir */
  function arrive() { const m = /[?&#]oda=([A-Za-z0-9]{4,8})/.exec(location.search + location.hash); if (!m) return; try { history.replaceState(null, '', location.pathname); } catch (e) { /* dosyadan açıldı */ } open(); $('onCode').value = Net.tidy(m[1]); O.S.err = ''; O.S.note = shut ? '' : 'Arkadaşının odası hazır: “Gir” düğmesine bas.'; sync(); if (!shut) $('onJoin').focus(); }
  return { init, sync, arrive, link };
})();
