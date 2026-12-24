'use strict';
/* Rampalar: sahilde, iskele uçlarında ve adada duran çelik atlama rampaları. Tekerlekler kavisli yüzeyi izler, yanları ve arkası katıdır */

const Ramps = (() => {
  const L = [], POW = 1.4; let mesh = null, mat = null;
  /* r: başlangıç orta noktası (x, z), gidiş yönü (fx, fz), en w, boy l, uç yüksekliği h, taban y */
  function make(x, z, fx, fz, w, l, h, y, id) { return { x, z, fx, fz, w, l, h, y: y || 0, id, cx: x + fx * l / 2, cz: z + fz * l / 2, r2: (l / 2 + w) * (l / 2 + w) }; }
  /* Verilen noktadaki rampa yüzeyi; yoksa −1e9. y verilirse yüzeyin çok altındaki tekerlek rampayı görmez */
  function at(x, z, y) {
    for (let i = 0; i < L.length; i++) { const r = L[i], dx = x - r.cx, dz = z - r.cz; if (dx * dx + dz * dz > r.r2) continue; const u = (x - r.x) * r.fx + (z - r.z) * r.fz, v = -(x - r.x) * r.fz + (z - r.z) * r.fx; if (u < 0 || u > r.l || Math.abs(v) > r.w / 2) continue; const s = r.y + r.h * Math.pow(u / r.l, POW); if (y !== undefined && s > y + 1.1) continue; return s; }
    return -1e9;
  }
  /* Yakındaki rampa (atlama puanı ve harita için) */
  function near(x, z, m) { for (const r of L) { const dx = x - r.cx, dz = z - r.cz; if (dx * dx + dz * dz < (r.l / 2 + m) * (r.l / 2 + m)) return r; } return null; }

  /* ---------------- model ---------------- */
  function draw(g, r) {
    const Y = lin('#f2b705'), K = lin('#17191c'), S = lin('#5d656d'), D = lin('#2b2f34'), W = lin('#e9e6dd'), n = 14, rx = -r.fz, rz = r.fx, hw = r.w / 2;
    const P = (u, v, dy) => [r.x + r.fx * u + rx * v, r.y + r.h * Math.pow(clamp(u / r.l, 0, 1), POW) + dy, r.z + r.fz * u + rz * v];
    const quad = (a, b, c, d, col, glow) => { let ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1; g.quad(...a, ...b, ...c, ...d, nx / l, ny / l, nz / l, 0, 0, 1, 1, col[0], col[1], col[2], glow || 0); };
    /* yüzey: koyu sac, ortada yön okları, kenarlarda sarı şerit */
    for (let i = 0; i < n; i++) {
      const a = r.l * i / n, b = r.l * (i + 1) / n; quad(P(a, -hw, 0), P(a, hw, 0), P(b, hw, 0), P(b, -hw, 0), i % 2 ? D : lin('#33383e'));
      for (const s of [-1, 1]) { const v0 = s * (hw - 0.1), v1 = s * (hw - 0.75), q = s > 0 ? [P(a, v1, 0.02), P(a, v0, 0.02), P(b, v0, 0.02), P(b, v1, 0.02)] : [P(a, v0, 0.02), P(a, v1, 0.02), P(b, v1, 0.02), P(b, v0, 0.02)]; quad(...q, i % 2 ? Y : K, i % 2 ? 0.1 : 0); }
      if (i % 3 === 1 && i < n - 1) for (const s of [-1, 1]) { const m = (a + b) / 2, e = r.l / n; const q = [P(m - e * 0.9, s * hw * 0.52, 0.025), P(m - e * 0.2, s * hw * 0.52, 0.025), P(m + e * 0.9, 0, 0.025), P(m + e * 0.2, 0, 0.025)]; if (s > 0) quad(q[3], q[0], q[1], q[2], Y, 0.35); else quad(q[0], q[3], q[2], q[1], Y, 0.35); }
    }
    /* yan yüzler, korkuluk ve arka duvar */
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = r.l * i / n, b = r.l * (i + 1) / n, A = P(a, s * hw, 0), B = P(b, s * hw, 0), A0 = [A[0], r.y - 0.2, A[2]], B0 = [B[0], r.y - 0.2, B[2]]; if (s > 0) quad(A0, B0, B, A, S); else quad(B0, A0, A, B, S); }
    { const A = P(r.l, -hw, 0), B = P(r.l, hw, 0); quad([B[0], r.y - 0.2, B[2]], [A[0], r.y - 0.2, A[2]], A, B, S); }
    for (const s of [-1, 1]) { for (let i = 2; i <= 5; i++) { const u = r.l * i / 5 - 0.12, a = P(u, s * (hw + 0.08), -0.1), b = P(u, s * (hw + 0.08), 0.85); Prim.beam(g, a[0], a[1], a[2], b[0], b[1], b[2], 0.1, W); if (i > 2) { const c = P(r.l * (i - 1) / 5 - 0.12, s * (hw + 0.08), 0.8); Prim.beam(g, c[0], c[1], c[2], b[0], b[1] - 0.05, b[2], 0.09, i % 2 ? Y : K); } g.add(new THREE.SphereGeometry(0.13, 10, 8), mat4(b[0], b[1] + 0.12, b[2]), lin(i === 5 ? '#ff5a2a' : '#ffc14a'), 3.2); } }
    /* arkadaki destek kafesi */
    for (const s of [-1, 0, 1]) { const a = P(r.l, s * hw * 0.92, -0.15), b = P(r.l * 0.62, s * hw * 0.92, -0.2); Prim.beam(g, a[0], a[1], a[2], a[0], r.y, a[2], 0.18, D); Prim.beam(g, a[0], r.y + 0.1, a[2], b[0], b[1], b[2], 0.12, D); }
  }

  /* ---------------- kurulum ---------------- */
  /* c: { addCollider, clear(x0, z0, x1, z1), piers } — city.js her sektörde çağırır */
  function build(c) {
    L.length = 0; const E = CITY_HALF + 16; L.push(make(E - 23.4, 240, 1, 0, 13, 23, 2.1, 0, 'bogaz')); c.clear(E - 7, 229, E + 3, 251);
    for (const p of c.piers) if (p.z1 === CITY_HALF + 240) L.push(make((p.x0 + p.x1) / 2 - 11, p.z1 - 27, 0, 1, 12, 26, 2.5, 0, 'iskele'));
    for (const r of L) {
      const x0 = Math.min(r.x, r.x + r.fx * r.l), z0 = Math.min(r.z, r.z + r.fz * r.l), ax = Math.abs(r.fx) > 0.5, hw = r.w / 2, end = ax ? r.x + r.fx * r.l : r.z + r.fz * r.l, sg = ax ? r.fx : r.fz, top = r.y + r.h - 0.55;
      const b = (a0, a1, v0, v1, y1) => (ax ? c.addCollider(null, Math.min(a0, a1), r.y - 1, r.z + v0, Math.max(a0, a1), y1, r.z + v1) : c.addCollider(null, r.x + v0, r.y - 1, Math.min(a0, a1), r.x + v1, y1, Math.max(a0, a1)));
      b(end - sg * 0.1, end - sg * 0.6, -hw, hw, top); for (const s of [-1, 1]) for (let i = 2; i < 5; i++) { const u0 = (ax ? r.x : r.z) + sg * r.l * i / 5, u1 = (ax ? r.x : r.z) + sg * r.l * (i + 1) / 5; b(u0, u1, s > 0 ? hw : -hw - 0.2, s > 0 ? hw + 0.2 : -hw, r.y + r.h * Math.pow((i + 0.5) / 5, POW) + 0.75); } void x0; void z0;
    }
    const g = new GeoBuilder(true); for (const r of L) draw(g, r); if (!mat) mat = Gfx.glowMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 }, 1, true); if (mesh) { mesh.geometry.dispose(); mesh.geometry = g.build(false); } else { mesh = new THREE.Mesh(g.build(false), mat); mesh.castShadow = mesh.receiveShadow = true; Gfx.scene.add(mesh); }
    mesh.geometry.computeBoundingSphere();
  }
  return { build, at, near, L, get any() { return L.length > 0; } };
})();
