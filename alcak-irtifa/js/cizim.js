'use strict';
/* Gösterge katmanının çizicisi: 2B tuval arayüzünün kullandığımız kısmını WebGL2 ile çizer.
   Tarayıcının kendi 2B çizimi ilk kez gördüğü her şekil türünde 100-250 ms duruyor, oyun takılıyordu.
   Burada her şey (dikdörtgen, küçük resim, harf) aynı tür dörtgendir; bütün göstergeler tek seferde çizilir. */
const Cizim = (() => {
  const VS = `#version 300 es
    layout(location=0) in vec4 aP; layout(location=1) in vec4 aH; layout(location=2) in vec4 aU; layout(location=3) in vec4 aC;
    uniform vec2 uS; out vec2 vL; out vec2 vUv; flat out vec2 vH; flat out vec4 vC; flat out float vM;
    void main() {
      vec2 k = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0, l = k * (aH.xy + (aH.z < 0.5 ? 1.0 : 0.0));
      vL = l; vH = aH.xy; vM = aH.z; vC = aC; vUv = mix(aU.xy, aU.zw, k * 0.5 + 0.5);
      vec2 p = (aP.xy + vec2(l.x * aP.z - l.y * aP.w, l.x * aP.w + l.y * aP.z)) / uS * 2.0 - 1.0; gl_Position = vec4(p.x, -p.y, 0.0, 1.0);
    }`;
  const FS = `#version 300 es
    precision highp float; in vec2 vL; in vec2 vUv; flat in vec2 vH; flat in vec4 vC; flat in float vM; uniform sampler2D uT; out vec4 o;
    void main() {
      if (vM < 0.5) { vec2 q = clamp(vH + 0.5 - abs(vL), vec2(0.0), min(vec2(1.0), vH * 2.0)); float a = q.x * q.y * vC.a; o = vec4(vC.rgb * a, a); return; }
      vec4 t = texture(uT, vUv); if (vM < 1.5) { o = t * vC.a; return; }
      if (vM < 2.5) { o = vec4(0.0, 0.0, 0.0, max(t.g, t.r) * 0.62 * vC.a); return; } o = vec4(vC.rgb * t.r, t.r) * vC.a;              // harf: önce bütün yazının koyu kenarı (G), üstüne dolgusu (R)
    }`;
  const AW = 2048, AH = 1024, MAX = 6000, ST = 44, SUB = 4;

  /* CSS rengi → [r, g, b, a] (0..255) */
  const cols = new Map();
  function rgba(s) {
    let c = cols.get(s); if (c) return c; let m;
    if (s[0] === '#') { const h = s.slice(1), w = h.length < 5 ? 1 : 2, q = (i) => { const p = h.substr(i * w, w); return p ? parseInt(w === 1 ? p + p : p, 16) : 255; }; c = [q(0), q(1), q(2), q(3)]; }
    else if ((m = /rgba?\(([^)]+)\)/.exec(s))) { const v = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); c = [v[0], v[1], v[2], v[3] === undefined ? 255 : v[3] * 255]; } else c = [255, 255, 255, 255];
    cols.set(s, c); return c;
  }

  /* cv: tuval. WebGL2 yoksa null döner, çağıran 2B tuvale döner */
  function make(cv) {
    const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' }); if (!gl) return null;
    let prog = null, uS = null, tex = null, vao = [], buf = [], turn = 0, lost = false;
    const data = new ArrayBuffer(MAX * ST), F = new Float32Array(data), U = new Uint16Array(data), B = new Uint8Array(data); let n = 0, seg = [], clip = null, blank = false;
    /* harf ve resim atlası */
    let ax = 0, ay = 0, ah = 0, glyphs = new Map(), pics = new Map(), fonts = new Map(); const sc = document.createElement('canvas'); sc.width = sc.height = 160; const sg = sc.getContext('2d', { willReadFrequently: true });
    function fresh() { ax = ay = 1; ah = 0; glyphs = new Map(); pics = new Map(); }
    function room(w, h) { if (ax + w + 1 > AW) { ax = 1; ay += ah + 1; ah = 0; } if (ay + h + 1 > AH) return false; ah = Math.max(ah, h); return true; }
    function setup() {
      const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }; prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); uS = null;
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, AW, AH); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
      vao = []; buf = []; for (let i = 0; i < 3; i++) { const v = gl.createVertexArray(), q = gl.createBuffer(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, q); gl.bufferData(gl.ARRAY_BUFFER, MAX * ST, gl.DYNAMIC_DRAW); const at = (k, c, t, nm, o) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, c, t, nm, ST, o); gl.vertexAttribDivisor(k, 1); }; at(0, 4, gl.FLOAT, false, 0); at(1, 4, gl.FLOAT, false, 16); at(2, 4, gl.UNSIGNED_SHORT, true, 32); at(3, 4, gl.UNSIGNED_BYTE, true, 40); vao.push(v); buf.push(q); }
      gl.bindVertexArray(null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0); fresh();
    }
    cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; }); cv.addEventListener('webglcontextrestored', () => { lost = false; setup(); });
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { fonts = new Map(); fresh(); });
    setup();

    /* cx, cy: orta (aygıt pikseli); cs, sn: eksen; hw, hh: yarı ölçü; m: 0 düz renk, 1 resim, 2 harf */
    function quad(cx, cy, cs, sn, hw, hh, m, u, c, al) {
      if (n >= MAX) return; const i = n * 11, j = n * 22 + 16, k = n * ST + 40; F[i] = cx; F[i + 1] = cy; F[i + 2] = cs; F[i + 3] = sn; F[i + 4] = hw; F[i + 5] = hh; F[i + 6] = m; F[i + 7] = 0;
      if (u) { U[j] = u[0]; U[j + 1] = u[1]; U[j + 2] = u[2]; U[j + 3] = u[3]; } B[k] = c[0]; B[k + 1] = c[1]; B[k + 2] = c[2]; B[k + 3] = c[3] * al; n++;
    }
    const WHITE = [255, 255, 255, 255], uv = (x, y, w, h) => [Math.round(x / AW * 65535), Math.round(y / AH * 65535), Math.round((x + w) / AW * 65535), Math.round((y + h) / AH * 65535)];
    function put(src, w, h, premul) { if (!room(w, h)) { fresh(); if (!room(w, h)) return null; } gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul); gl.texSubImage2D(gl.TEXTURE_2D, 0, ax, ay, w, h, gl.RGBA, gl.UNSIGNED_BYTE, src); const u = uv(ax, ay, w, h); ax += w + 1; return u; }
    /* px: aygıt pikselinde yazı tipi; sub: harfin piksel içindeki çeyrek kayması */
    function glyph(px, lw, ch, sub) {
      const key = px + lw + ch + sub; let g = glyphs.get(key); if (g) return g; sg.font = px; sg.textBaseline = 'middle'; sg.textAlign = 'left'; sg.lineJoin = 'round'; const m = sg.measureText(ch), pad = Math.ceil(lw / 2) + 1, l = Math.ceil(Math.max(0, m.actualBoundingBoxLeft)) + pad, r = Math.ceil(m.actualBoundingBoxRight) + pad + 1, up = Math.ceil(Math.max(0, m.actualBoundingBoxAscent)) + pad, dn = Math.ceil(Math.max(0, m.actualBoundingBoxDescent)) + pad, w = Math.min(160, Math.max(1, l + r)), h = Math.min(160, Math.max(1, up + dn));
      if (ch === ' ' || w < 2) g = { a: m.width, u: null }; else {
        sg.globalCompositeOperation = 'source-over'; sg.fillStyle = '#000'; sg.fillRect(0, 0, w, h); sg.globalCompositeOperation = 'lighter'; sg.lineWidth = lw; sg.strokeStyle = '#0f0'; sg.strokeText(ch, l + sub / SUB, up); sg.fillStyle = '#f00'; sg.fillText(ch, l + sub / SUB, up);
        g = { a: m.width, u: put(sg.getImageData(0, 0, w, h), w, h, false), l, up, w, h };
      }
      glyphs.set(key, g); return g;
    }
    function fontOf(f, k) { const key = f + '@' + k; let p = fonts.get(key); if (!p) { p = f.replace(/([\d.]+)px/, (a, s) => (Math.round(Number(s) * k * 100) / 100) + 'px'); fonts.set(key, p); } return p; }

    /* 2B tuvalin durumu: dönüşüm yalnız kayma + dönme + eşit ölçek */
    const M = [1, 0, 0, 1, 0, 0], stack = [];
    const ctx = {
      fillStyle: '#fff', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, font: '', textAlign: 'center', textBaseline: 'middle', lineCap: 'butt', lineJoin: 'miter', gl: true,
      setTransform(a, b, c, d, e, f) { M[0] = a; M[1] = b; M[2] = c; M[3] = d; M[4] = e; M[5] = f; },
      translate(x, y) { M[4] += M[0] * x + M[2] * y; M[5] += M[1] * x + M[3] * y; },
      rotate(t) { const c = Math.cos(t), s = Math.sin(t), a = M[0], b = M[1], d = M[2], e = M[3]; M[0] = a * c + d * s; M[1] = b * c + e * s; M[2] = d * c - a * s; M[3] = e * c - b * s; },
      scale(k) { M[0] *= k; M[1] *= k; M[2] *= k; M[3] *= k; },
      save() { stack.push([M.slice(), ctx.globalAlpha, clip]); },
      restore() { const s = stack.pop(); if (!s) return; for (let i = 0; i < 6; i++) M[i] = s[0][i]; ctx.globalAlpha = s[1]; if (clip !== s[2]) { clip = s[2]; seg.push([n, clip]); } },
      beginPath() { ctx._r = null; }, rect(x, y, w, h) { ctx._r = [x * M[0] + M[4], y * M[3] + M[5], w * M[0], h * M[3]]; }, clip() { if (ctx._r) { clip = ctx._r; seg.push([n, clip]); } },
      clearRect() { n = 0; seg = []; clip = null; stack.length = 0; },
      fillRect(x, y, w, h) { const s = Math.hypot(M[0], M[1]) || 1, cx = x + w / 2, cy = y + h / 2; quad(M[0] * cx + M[2] * cy + M[4], M[1] * cx + M[3] * cy + M[5], M[0] / s, M[1] / s, Math.abs(w) / 2 * s, Math.abs(h) / 2 * s, 0, null, rgba(ctx.fillStyle), ctx.globalAlpha); },
      drawImage(c, x, y, w, h) { let u = pics.get(c); if (u === undefined) { u = put(c, c.width, c.height, true); pics.set(c, u); } if (!u) return; const s = Math.hypot(M[0], M[1]) || 1, cx = x + w / 2, cy = y + h / 2; quad(M[0] * cx + M[2] * cy + M[4], M[1] * cx + M[3] * cy + M[5], M[0] / s, M[1] / s, w / 2 * s, h / 2 * s, 1, u, WHITE, ctx.globalAlpha); },
      /* Koyu kenarlı yazı; (x, y) dönüşümsüz, k: piksel oranı */
      text(s, x, y, color, font, al, alpha, k) {
        s = String(s); const px = fontOf(font, k), lw = 3 * k, c = rgba(color), tr = parseFloat(px.slice(px.search(/[\d.]+px/))) < 14.5 * k ? 0.6 * k : 0; let w = -tr; for (const ch of s) w += glyph(px, lw, ch, 0).a + tr; let p = x * k - (al === 'center' ? w / 2 : al === 'right' || al === 'end' ? w : 0); const by = Math.round(y * k);
        const p0 = p; for (let m = 2; m < 4; m++) { p = p0; for (const ch of s) { let q = Math.round(p * SUB), ix = Math.floor(q / SUB); const g = glyph(px, lw, ch, q - ix * SUB); if (g.u) quad(ix - g.l + g.w / 2, by - g.up + g.h / 2, 1, 0, g.w / 2, g.h / 2, m, g.u, c, alpha); p += g.a + tr; } }
      },
      /* Kareyi ekrana çiz */
      end() {
        if (lost || !gl.getProgramParameter) return; if (!n && blank) return; blank = !n; const W = cv.width, H = cv.height; gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.clear(gl.COLOR_BUFFER_BIT); if (!n) return;
        turn = (turn + 1) % 3; gl.useProgram(prog); if (!uS) { uS = gl.getUniformLocation(prog, 'uS'); } gl.uniform2f(uS, W, H); gl.bindTexture(gl.TEXTURE_2D, tex); gl.bindVertexArray(vao[turn]); gl.bindBuffer(gl.ARRAY_BUFFER, buf[turn]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, B, 0, n * ST);
        const S = [[0, null], ...seg, [n, null]]; for (let i = 0; i < S.length - 1; i++) { const a = S[i][0], b = S[i + 1][0], r = S[i][1]; if (b <= a) continue; if (r) { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.round(r[0]), Math.round(H - r[1] - r[3]), Math.max(0, Math.round(r[2])), Math.max(0, Math.round(r[3]))); } else gl.disable(gl.SCISSOR_TEST); const o = a * ST; gl.vertexAttribPointer(0, 4, gl.FLOAT, false, ST, o); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, ST, o + 16); gl.vertexAttribPointer(2, 4, gl.UNSIGNED_SHORT, true, ST, o + 32); gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, true, ST, o + 40); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b - a); }
        gl.bindVertexArray(null);
      },
      get count() { return n; }
    };
    return ctx;
  }
  /* Küçük resimleri hazırlayan tuval: işlemciyle çizilir, ekran kartı beklemez */
  function soft(c) { return c.getContext('2d', { willReadFrequently: true }); }
  return { make, soft };
})();
