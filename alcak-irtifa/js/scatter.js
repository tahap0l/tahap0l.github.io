'use strict';
/* Serpme: ağaç, direk, balkon, klima, bank… aynı türden binlerce küçük nesne. Her tür hücrelere ayrılır; kameranın gördüğü hücreler
   tek bir örnek dizisinde toplanıp tek çizimle çizilir. Gölge haritası için yalnızca güneş penceresindeki hücrelerden ayrı bir dizi tutulur. */

const Scatter = (() => {
  const fields = [], shadows = [], P = new Float32Array(24), _pm = new THREE.Matrix4(), _f = new THREE.Vector3();
  let force = true, cx = 1e9, cy = 0, cz = 0, fx = 0, fy = 0, fz = 0, cf = 0, root = null, hi = 1, job = -1, up = 0;

  function inst(geo, mat, cap, col) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, cap)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (col) { m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, cap) * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    m.count = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; if (root) root.add(m); return m;
  }

  class Field {
    /* items: {x, z, y?}; setup(alan, sıra, öğe) matrisi (ve rengi) yazar; r: tek nesnenin yarıçapı, h: boyu */
    constructor(items, setup, o) {
      o = o || {}; const cs = o.cell || 80, n = items.length, map = new Map(), r = o.r || 3; this.n = n; this.M = new Float32Array(n * 16); this.C = null; this.views = []; this.sh = null; this.h = o.h || 6;
      for (const it of items) { const k = Math.floor((it.x + 9000) / cs) * 4096 + Math.floor((it.z + 9000) / cs); let a = map.get(k); if (!a) map.set(k, a = []); a.push(it); }
      const nc = this.nc = map.size; this.X = new Float32Array(nc); this.Y = new Float32Array(nc); this.Z = new Float32Array(nc); this.R = new Float32Array(nc); this.A = new Int32Array(nc); this.N = new Int32Array(nc); let i = 0, c = 0;
      for (const l of map.values()) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9; this.A[c] = i; this.N[c] = l.length;
        for (const it of l) { setup(this, i, it); if (it.b) it.b.inst.push(this, i); if (it.refs) it.refs.push(this, i); i++; const y = it.y || 0; if (it.x < x0) x0 = it.x; if (it.x > x1) x1 = it.x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (it.z < z0) z0 = it.z; if (it.z > z1) z1 = it.z; }
        this.X[c] = (x0 + x1) / 2; this.Y[c] = (y0 + y1) / 2; this.Z[c] = (z0 + z1) / 2; this.R[c] = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + r; c++;
      }
      const self = this; this.instanceMatrix = { set needsUpdate(v) { if (v) { force = true; if (self.sh) self.sh.x = self.sh.fx = 1e9; } } }; fields.push(this);
    }
    setMatrixAt(i, m) { const e = m.elements, M = this.M, o = i * 16; for (let k = 0; k < 16; k++) M[o + k] = e[k]; }
    getMatrixAt(i, m) { const e = m.elements, M = this.M, o = i * 16; for (let k = 0; k < 16; k++) e[k] = M[o + k]; }
    setColorAt(i, c) { if (!this.C) this.C = new Float32Array(this.n * 3).fill(1); this.C[i * 3] = c.r; this.C[i * 3 + 1] = c.g; this.C[i * 3 + 2] = c.b; }
    /* near–far: kameraya uzaklık aralığı (orta kademe için; Scatter.hi ile ölçeklenir). sabit: far ölçeklenmez */
    view(geo, mat, near, far, fixed) { this.views.push({ near, far, fixed: !!fixed, n2: 0, f2: 0, k: 0, mesh: inst(geo, mat, this.n, !!this.C) }); return this; }
    /* yakın gölge haritası; uzak = true ise geniş haritaya da düşer */
    shadow(geo, mat, farGeo) { const m = inst(geo, mat, this.n, false); m.castShadow = true; m.receiveShadow = false; const s = { f: this, mesh: m, far: null, x: 1e9, z: 0, h: 0, fx: 1e9, fz: 0 }; if (farGeo) { s.far = inst(farGeo, mat, this.n, false); s.far.castShadow = true; } this.sh = s; shadows.push(s); return this; }
  }

  function copy(f, c, mesh, k) {
    const M = f.M, A = mesh.instanceMatrix.array, a = f.A[c] * 16, n = f.N[c]; let o = k * 16; for (let i = a, e = a + n * 16; i < e; i++) A[o++] = M[i];
    if (mesh.instanceColor && f.C) { const C = f.C, B = mesh.instanceColor.array; o = k * 3; for (let i = f.A[c] * 3, e = i + n * 3; i < e; i++) B[o++] = C[i]; } return k + n;
  }
  function done(mesh, k) {
    mesh.count = k; if (!k) return; const u = (at, s) => { at.clearUpdateRanges(); at.addUpdateRange(0, k * s); at.needsUpdate = true; }; u(mesh.instanceMatrix, 16); if (mesh.instanceColor) u(mesh.instanceColor, 3);
  }

  /* Kamera belirgin biçimde yer ya da yön değiştirince görünen hücreleri yeniden topla. Olağan harekette iş birkaç kareye bölünür (tek karede yapmak takılma
     olarak görünür); kamera sıçrayınca hepsi bir kerede yapılır. all: yön gözetmeden (küp çekimi) */
  function update(cam, all) {
    const p = cam.position; _f.set(0, 0, -1).applyQuaternion(cam.quaternion); const dx = p.x - cx, dy = p.y - cy, dz = p.z - cz, mv = dx * dx + dy * dy + dz * dz, tu = _f.x * fx + _f.y * fy + _f.z * fz, dv = Math.abs(cam.fov - cf), jump = all || force || mv > 900 || tu < 0.985 || dv > 8;
    if (!jump) { if (job >= 0) { slice(false); return; } if (mv < 9 && tu > 0.9996 && dv < 1.5) return; }
    cx = p.x; cy = p.y; cz = p.z; fx = _f.x; fy = _f.y; fz = _f.z; cf = cam.fov; force = !!all; cam.updateMatrixWorld(); _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = _pm.elements;
    for (let i = 0; i < 4; i++) { const s = i & 1 ? 1 : -1, r = i >> 1, a = e[3] + s * e[r], b = e[7] + s * e[4 + r], c = e[11] + s * e[8 + r], d = e[15] + s * e[12 + r], l = Math.hypot(a, b, c) || 1; P[i * 4] = a / l; P[i * 4 + 1] = b / l; P[i * 4 + 2] = c / l; P[i * 4 + 3] = d / l; }
    const gy = cx > 1500 && typeof Terrain !== 'undefined' && Terrain.main ? Math.max(0, Terrain.ground(cx, cz)) : 0, hy = cy - gy; up = hy > 80 ? (hy - 80) * (hy - 80) : 0;
    job = 0; if (jump) while (job >= 0) slice(all); else slice(false);
  }
  /* Sıradaki türleri işler: her seferinde bütün hücrelerin yaklaşık beşte biri */
  function slice(all) {
    let left = 1e9; if (!all) { let n = 0; for (const f of fields) n += f.nc + 6; left = n / 5; }
    for (; job < fields.length && left > 0; job++) {
      const f = fields[job]; left -= f.nc + 6;
      const V = f.views, nv = V.length; for (let v = 0; v < nv; v++) { const w = V[v], a = w.near * hi, b = w.far * (w.fixed ? Math.min(1, 0.45 + hi * 0.55) : hi); w.k = 0; w.n2 = a * a; w.f2 = b * b; } const { X, Y, Z, R, nc } = f, hh = f.h * 0.5;
      for (let c = 0; c < nc; c++) {
        const ax = X[c] - cx, az = Z[c] - cz, d2 = ax * ax + az * az + up; let v = 0; while (v < nv && !(d2 >= V[v].n2 && d2 < V[v].f2)) v++; if (v === nv) continue;
        if (!all) { const y = Y[c] + hh, m = -(R[c] + 9 + Math.sqrt(d2) * 0.085); let out = false; for (let i = 0; i < 16; i += 4) if (P[i] * X[c] + P[i + 1] * y + P[i + 2] * Z[c] + P[i + 3] < m) { out = true; break; } if (out) continue; }
        V[v].k = copy(f, c, V[v].mesh, V[v].k);
      }
      for (let v = 0; v < nv; v++) { done(V[v].mesh, V[v].k); V[v].mesh.visible = V[v].k > 0; }
    }
    if (job >= fields.length) job = -1;
  }
  /* Gölge haritası çizilmeden hemen önce: güneş penceresine düşen hücreler. uzak: geniş harita */
  function shadowPass(far, x, z, half, slope) {
    for (const s of shadows) {
      const f = s.f, m = far ? s.far : s.mesh; if (!m) continue; const ext = 10 + Math.min(70, f.h * slope), px = far ? s.fx : s.x, pz = far ? s.fz : s.z;
      if (Math.abs(x - px) > 7 || Math.abs(z - pz) > 7 || (!far && s.h !== half)) {
        let k = 0; const w = half + ext, { X, Z, R, nc } = f; for (let c = 0; c < nc; c++) if (Math.abs(X[c] - x) < w + R[c] && Math.abs(Z[c] - z) < w + R[c]) k = copy(f, c, m, k);
        done(m, k); if (far) { s.fx = x; s.fz = z; } else { s.x = x; s.z = z; s.h = half; }
      }
      m.visible = m.count > 0;
    }
  }
  function shadowEnd() { for (const s of shadows) { s.mesh.visible = false; if (s.far) s.far.visible = false; } }
  /* Araç çevresi küpü: kameranın gördüğü yerine aracın yakınındaki örnekler çizilir */
  function around(on) { for (const f of fields) { for (const v of f.views) v.mesh.visible = !on && v.mesh.count > 0; if (f.sh) f.sh.mesh.visible = on && f.sh.mesh.count > 0; } }
  function reset(group) { job = -1; fields.length = 0; shadows.length = 0; force = true; root = group; cx = 1e9; }
  return { Field, update, shadowPass, shadowEnd, around, reset, get hi() { return hi; }, set hi(v) { hi = v; force = true; }, get fields() { return fields; }, get force() { return force; }, set force(v) { force = v; } };
})();
