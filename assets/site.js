// tahap0l.github.io: the page reads fine without this file. It adds the sample approval card, the live owl,
// Nobi's current version and the remembered language.
(() => {
  'use strict';

  const $ = (selector, root = document) => root.querySelector(selector);
  const here = document.currentScript.src;
  const lang = document.documentElement.lang;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- language: remember the one that was picked ---------- */

  for (const link of document.querySelectorAll('[data-lang]')) {
    link.addEventListener('click', () => {
      try { localStorage.setItem('lang', link.dataset.lang); } catch { /* storage is off: the link still works */ }
    });
  }

  const year = $('[data-year]');
  if (year) year.textContent = Math.max(2026, new Date().getFullYear());

  /* ---------- Nobi's approval card ---------- */

  const island = $('.island');
  const source = $('#demo');
  if (!island || !source) return;

  const text = JSON.parse(source.textContent);
  const demo = $('.nobi-demo');
  const owl = $('.isl-owl', island);
  const ICONS = {
    warn: 'M12 9v4M12 17h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20.2h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01',
    back: 'M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11',
    shield: 'M12 3l7 3v5c0 4.6-3 8.3-7 10-4-1.7-7-5.4-7-10V6z',
  };
  const FINDING_ICON = { critical: 'warn', high: 'warn', medium: 'info', kept: 'back', none: 'shield' };
  const BARS = { low: 1, medium: 2, high: 3, critical: 4 };

  let at = 0;
  let waiting = text.requests.length;
  let mascot = null;
  let mood = 'danger';
  let held = false; // the press that gave permission is still down

  /** A small element builder: text goes in as text, never as markup. */
  function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value !== null && value !== false) node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter((child) => child !== null));
    return node;
  }

  function icon(name) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    const path = document.createElementNS(NS, 'path');
    for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })) svg.setAttribute(k, v);
    path.setAttribute('d', ICONS[name]);
    svg.append(path);
    return svg;
  }

  const seconds = (n) => n.toLocaleString(lang);

  function setMood(next) {
    mood = next;
    if (mascot) { mascot.setMood(next); return; }
    const still = $('img', owl);
    if (still) still.src = still.src.replace(/owl-[a-z]+\.webp/, `owl-${next}.webp`);
  }

  /** Changes the card and lets its height follow, the way the real island grows and folds. */
  function change(update) {
    const before = island.offsetHeight;
    update();
    const after = island.offsetHeight;
    if (before !== after && !calm.matches) {
      island.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }

  function status() {
    $('.isl-status', island).textContent = waiting ? text.waiting.replace('{n}', waiting) : text.none;
  }

  function show(index) {
    at = index;
    const request = text.requests[at];
    island.dataset.level = request.level;
    $('.isl-pos', island).textContent = `${at + 1}/${text.requests.length}`;
    status();

    $('.isl-who', island).replaceChildren(
      el('span', { class: 'risk' },
        el('span', { class: 'bars', 'aria-hidden': 'true' }, ...[1, 2, 3, 4].map((n) => el('i', { class: n > BARS[request.level] ? 'off' : null }))),
        text.levels[request.level]),
      el('span', {}, `${request.who} · Bash`));

    $('.isl-body', island).replaceChildren(
      el('div', { class: 'isl-cmd' },
        el('div', {}, el('span', {}, text.command), el('span', {}, request.cwd)),
        el('code', { translate: 'no' }, ...request.cmd.map(([level, part]) => (level ? el('mark', { class: level }, part) : part)))),
      el('ul', { class: 'isl-find' }, ...request.findings.map(([level, line]) => el('li', { class: level }, icon(FINDING_ICON[level]), el('span', {}, line)))),
      el('p', { class: 'isl-hint', id: 'isl-hint', role: 'status' }, request.hold ? text.hint.replace('{s}', seconds(request.hold)) : text.easyHint),
      el('div', { class: 'isl-act' },
        el('button', { type: 'button', onclick: () => answer('denied') }, text.deny),
        request.hold ? holdButton(request.hold) : el('button', { type: 'button', class: 'allow easy', onclick: () => answer('allowed') }, text.allow)));

    setMood(request.level === 'low' ? 'approval' : 'danger');
  }

  /** Allowing something dangerous takes a deliberate press: let go early and nothing happens. */
  function holdButton(length) {
    const button = el('button', { type: 'button', class: 'allow hold', style: `--hold:${length}s`, 'aria-describedby': 'isl-hint' }, el('span', {}, text.hold));
    let timer = 0;
    const start = () => {
      if (timer) return;
      hint(text.hint.replace('{s}', seconds(length)));
      button.classList.add('holding');
      timer = setTimeout(() => { timer = 0; held = true; answer('allowed'); }, length * 1000);
    };
    const stop = () => {
      if (!timer) return;
      clearTimeout(timer);
      timer = 0;
      button.classList.remove('holding');
      tooShort();
    };
    const tooShort = () => hint(text.early.replace('{s}', seconds(length)), 'is-early');
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      // A finger is captured by what it first touched; let it go, so that sliding off the button cancels, as with a mouse.
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
      start();
    });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) button.addEventListener(type, stop);
    button.addEventListener('keydown', (event) => {
      if (event.key !== ' ' && event.key !== 'Enter') return;
      event.preventDefault();
      if (!event.repeat) start();
    });
    button.addEventListener('keyup', stop);
    button.addEventListener('click', tooShort); // a screen reader's click has no length: say what is needed
    button.addEventListener('contextmenu', (event) => event.preventDefault());
    return button;
  }

  // Letting go of that press must not also press the button that took its place.
  addEventListener('pointerdown', () => { held = false; }, true);
  addEventListener('keydown', (event) => { if (!event.repeat) held = false; }, true);
  for (const type of ['pointerup', 'pointercancel', 'keyup']) addEventListener(type, () => setTimeout(() => { held = false; }, 300), true);
  island.addEventListener('click', (event) => { if (held) { event.preventDefault(); event.stopPropagation(); } }, true);

  function hint(message, kind = '') {
    const line = $('.isl-hint', island);
    line.className = `isl-hint ${kind}`.trim();
    line.textContent = message;
  }

  function answer(kind) {
    const request = text.requests[at];
    const last = at === text.requests.length - 1;
    waiting -= 1;
    change(() => {
      status();
      hint(request[kind], 'is-result');
      const next = el('button', { type: 'button', class: 'next', onclick: () => {
        change(() => { if (last) waiting = text.requests.length; show(last ? 0 : at + 1); });
        $('.isl-act button', island).focus({ preventScroll: true });
      } }, last ? text.again : text.next);
      const undo = kind === 'allowed' && request.restored
        ? el('button', { type: 'button', onclick: () => { hint(request.restored, 'is-result'); undo.remove(); react('happy'); next.focus({ preventScroll: true }); } }, text.undo)
        : null;
      $('.isl-act', island).replaceChildren(...[undo, next].filter(Boolean));
      if (last) island.dataset.level = 'done';
      next.focus({ preventScroll: true });
    });
    setMood(last ? 'finished' : 'idle');
    react(kind === 'denied' ? 'deny' : 'approve');
  }

  function react(emote) { if (mascot) mascot.emote(emote); }

  show(0);

  // The first request is the tallest card: keep its room, so the page below never moves while you answer.
  const reserve = () => {
    demo.style.removeProperty('--demo-h');
    if (at === 0 && waiting === text.requests.length) demo.style.setProperty('--demo-h', `${demo.getBoundingClientRect().height}px`);
  };
  let width = 0;
  new ResizeObserver(() => { if (demo.offsetWidth !== width) { width = demo.offsetWidth; reserve(); } }).observe(demo);
  if (document.fonts) document.fonts.ready.then(reserve);

  /* ---------- when the room comes near: the island drops in, the owl wakes, the version is checked ---------- */

  if (!('IntersectionObserver' in window)) return;

  if (!calm.matches && CSS.supports('overflow', 'clip') && demo.getBoundingClientRect().top > innerHeight) {
    island.classList.add('pre');
    const drop = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      drop.disconnect();
      island.classList.add('drop');
      requestAnimationFrame(() => island.classList.remove('pre'));
    }, { rootMargin: '0px 0px -60px' });
    drop.observe(demo);
  }

  const near = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    near.disconnect();
    wakeOwl();
    checkVersion();
  }, { rootMargin: '400px 0px' });
  near.observe(demo);

  /** Nobi's own drawing engine. If it can't load, the still picture stays. */
  async function wakeOwl() {
    if (navigator.connection && navigator.connection.saveData) return;
    try {
      await import(new URL('nobi-mascot.js', here).href);
      const engine = window.NobiEngine;
      if (!engine) return;
      mascot = engine.mount(owl, 'owl');
      mascot.setMood(mood);
    } catch { mascot = null; }
  }

  /** The version in the page is the one it was published with; this keeps it current. */
  async function checkVersion() {
    const slot = $('[data-nobi-version]');
    if (!slot) return;
    const KEY = 'tahap0l-nobi-version';
    const put = (version) => { if (/^\d+\.\d+\.\d+$/.test(version || '')) slot.textContent = version; };
    try {
      const known = sessionStorage.getItem(KEY);
      if (known) { put(known); return; }
    } catch { /* storage is off */ }
    try {
      const reply = await fetch('https://api.github.com/repos/tahap0l/nobi/releases/latest', { headers: { Accept: 'application/vnd.github+json' } });
      if (!reply.ok) return;
      const version = String((await reply.json()).tag_name || '').replace(/^v/, '');
      put(version);
      try { sessionStorage.setItem(KEY, version); } catch { /* storage is off */ }
    } catch { /* offline or over the limit: the written version stays */ }
  }
})();
