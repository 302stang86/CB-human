/* =====================================================================
   ROSTER GEAR
   Extra armour, robes, masks, bags and hand-held props for the Stronghold
   Architect roster. Each item is a switch in the Wardrobe tab (key g_<name>).
   Rigid pieces ride on one bone. Cloth and mail pieces are skinned: each
   vertex borrows its bone weights from the nearest point of the body, so
   they bend with the animation clips.
   Loaded after builder.js and before studio.js.
   ===================================================================== */
const RG = { ids: [], labels: {}, build: {}, held: [] };
const RGV = (x, y, z) => new THREE.Vector3(x, y, z);
const rgHash = (a, b) => { const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return t - Math.floor(t); };

function rgDefine(id, label, fn) { RG.ids.push(id); RG.labels[id] = label; RG.build[id] = fn; DEFAULTS['g_' + id] = 'none'; }
DEFAULTS.rg = {};
DEFAULTS.rgLift = 0;

/* ---------------- textures ---------------- */
const RG_TEX = new Map();
function rgTexture(key, w, h, draw) {
  if (RG_TEX.has(key)) return RG_TEX.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d'); draw(cx, w, h);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
  RG_TEX.set(key, t); return t;
}
function rgNoise(cx, w, h, base, spots, seed = 1) {
  cx.fillStyle = base; cx.fillRect(0, 0, w, h);
  for (const [color, count, size, alpha] of spots) {
    for (let i = 0; i < count; i++) {
      const x = rgHash(i, seed * 3 + size) * w, y = rgHash(i * 1.7, seed * 5 + size) * h, r = size * (0.4 + rgHash(i, seed + 9));
      cx.globalAlpha = alpha * (0.4 + rgHash(seed + i, 4) * 0.6); cx.fillStyle = color; cx.beginPath(); cx.arc(x, y, r, 0, 7); cx.fill();
    }
  }
  cx.globalAlpha = 1;
}
function rgTex(kind, color, color2) {
  const key = kind + color + (color2 || '');
  switch (kind) {
    case 'chain': return rgTexture(key, 128, 128, (cx, w, h) => {
      cx.fillStyle = '#15171a'; cx.fillRect(0, 0, w, h);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        const px = x * 8 + (y % 2) * 4, py = y * 8;
        const g = cx.createRadialGradient(px + 3, py + 2, 0.5, px + 4, py + 4, 4.5); g.addColorStop(0, color2 || '#9aa1a8'); g.addColorStop(1, color);
        cx.strokeStyle = g; cx.lineWidth = 1.6; cx.beginPath(); cx.arc(px % w, py % h, 3.2, 0, 7); cx.stroke();
      }
    });
    case 'rust': return rgTexture(key, 256, 256, (cx, w, h) => rgNoise(cx, w, h, color, [['#7a3b1c', 160, 14, 0.5], ['#3a1d0e', 120, 7, 0.55], ['#b9672f', 90, 9, 0.4], [color2 || '#2a2a2a', 40, 18, 0.35]], 2));
    case 'wool': return rgTexture(key, 128, 128, (cx, w, h) => { rgNoise(cx, w, h, color, [[color2 || '#000', 700, 1.6, 0.22], ['#fff', 400, 1.2, 0.08]], 3); cx.globalAlpha = .1; cx.fillStyle = '#000'; for (let y = 0; y < h; y += 3) cx.fillRect(0, y, w, 1); cx.globalAlpha = 1; });
    case 'ash': return rgTexture(key, 256, 256, (cx, w, h) => rgNoise(cx, w, h, color, [['#cfcac2', 420, 2.4, 0.5], ['#e8e4dc', 160, 5, 0.3], ['#0c0c0e', 200, 4, 0.4]], 5));
    case 'camo': return rgTexture(key, 256, 256, (cx, w, h) => rgNoise(cx, w, h, color, [[color2 || '#23331c', 170, 16, 0.7], ['#4e5e2c', 150, 11, 0.6], ['#171f12', 110, 7, 0.7], ['#6f6b3a', 60, 8, 0.4]], 7));
    case 'velvet': return rgTexture(key, 256, 256, (cx, w, h) => {
      rgNoise(cx, w, h, color, [['#000000', 500, 3, 0.12], ['#1b1033', 300, 2.5, 0.15]], 8);
      const g = cx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.6, 'rgba(0,0,0,0.1)'); g.addColorStop(1, 'rgba(8,4,2,0.88)');
      cx.fillStyle = g; cx.fillRect(0, 0, w, h);
      cx.globalAlpha = 0.3; for (let i = 0; i < 90; i++) { cx.fillStyle = i % 3 ? '#2a1204' : '#5a2a0c'; const x = rgHash(i, 3) * w, y = h * (0.7 + rgHash(i, 5) * 0.3); cx.beginPath(); cx.arc(x, y, 1.5 + rgHash(i, 9) * 4, 0, 7); cx.fill(); } cx.globalAlpha = 1;
    });
    case 'tatter': return rgTexture(key, 256, 256, (cx, w, h) => { rgNoise(cx, w, h, color, [['#000', 500, 3, 0.1], [color2 || '#111', 300, 4, 0.16]], 11); cx.globalAlpha = .22; cx.fillStyle = '#000'; for (let y = 0; y < h; y += 4) cx.fillRect(0, y, w, 1); cx.globalAlpha = 1; });
    case 'leather': return rgTexture(key, 128, 128, (cx, w, h) => rgNoise(cx, w, h, color, [['#000', 260, 3, 0.25], ['#fff', 90, 2, 0.08], [color2 || '#000', 70, 6, 0.3]], 13));
    case 'denim': return rgTexture(key, 128, 128, (cx, w, h) => rgNoise(cx, w, h, color, [['#fff', 600, 1, 0.1], ['#000', 300, 1.4, 0.15]], 15));
    case 'burlap': return rgTexture(key, 128, 128, (cx, w, h) => { rgNoise(cx, w, h, color, [['#4a3a22', 500, 1.5, 0.3]], 17); cx.globalAlpha = .3; cx.fillStyle = '#2a1e10'; for (let y = 0; y < h; y += 4) cx.fillRect(0, y, w, 1); for (let x = 0; x < w; x += 4) cx.fillRect(x, 0, 1, h); cx.globalAlpha = 1; });
    case 'sign': return rgTexture(key, 128, 128, (cx, w, h) => { cx.fillStyle = color; cx.fillRect(0, 0, w, h); cx.strokeStyle = color2 || '#fff'; cx.lineWidth = 10; cx.strokeRect(8, 8, w - 16, h - 16); rgNoise(cx, w, h, 'rgba(0,0,0,0)', [['#6b4a2a', 60, 7, 0.4], ['#222', 30, 5, 0.4]], 19); });
    case 'scorch': return rgTexture(key, 128, 128, (cx, w, h) => rgNoise(cx, w, h, color, [['#000', 240, 6, 0.5]], 21));
    default: return null;
  }
}

/* ---------------- materials ---------------- */
function rgMat(o) {
  const m = new THREE.MeshStandardMaterial({
    color: new THREE.Color(o.c || '#888').convertSRGBToLinear(), roughness: Math.max(o.r ?? 0.7, o.m ? 0.45 : 0), metalness: Math.min(o.m ?? 0, 0.35),
    side: o.double ? THREE.DoubleSide : THREE.FrontSide, skinning: !!o.skin, transparent: o.alpha !== undefined && o.alpha < 1, opacity: o.alpha ?? 1
  });
  if (o.tex) { m.map = o.tex; m.color.set(0xffffff); if (o.tint) m.color.copy(new THREE.Color(o.tint).convertSRGBToLinear()); }
  if (o.glow) { m.emissive = new THREE.Color(o.glow).convertSRGBToLinear(); m.emissiveIntensity = o.gi ?? 2; }
  if (o.name) m.name = o.name;
  return m;
}

/* ---------------- geometry helpers ---------------- */
const RGG = {
  prep(g, pos, rot, scl) {
    const m = new THREE.Matrix4().compose(pos || RGV(0, 0, 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0]))), scl || RGV(1, 1, 1));
    g.applyMatrix4(m); if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    return g;
  },
  box: (w, h, d, p, r) => RGG.prep(new THREE.BoxGeometry(w, h, d), p, r),
  cyl: (rt, rb, h, p, r, seg = 14, open = false) => RGG.prep(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), p, r),
  sph: (rad, p, s, ws = 14, hs = 10, r) => RGG.prep(new THREE.SphereGeometry(rad, ws, hs), p, r, s),
  cone: (rad, h, p, r, seg = 10) => RGG.prep(new THREE.ConeGeometry(rad, h, seg), p, r),
  tor: (rad, tube, p, r, s, seg = 14, tseg = 6) => RGG.prep(new THREE.TorusGeometry(rad, tube, tseg, seg), p, r, s),
  lathe: (pts, p, r, s, seg = 18) => RGG.prep(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg), p, r, s),
  merge(list) { return THREE.BufferGeometryUtils.mergeBufferGeometries(list.map(g => g.index ? g.toNonIndexed() : g)); },
  /* a tube following a list of points */
  tube(points, radii, seg = 10, caps = false) {
    const n = points.length, pos = [], uv = [], idx = [];
    for (let j = 0; j < n; j++) {
      const a = points[Math.max(0, j - 1)], b = points[Math.min(n - 1, j + 1)];
      const t = b.clone().sub(a).normalize();
      let up = Math.abs(t.y) > 0.9 ? RGV(0, 0, 1) : RGV(0, 1, 0);
      const s = new THREE.Vector3().crossVectors(t, up).normalize(), u = new THREE.Vector3().crossVectors(s, t).normalize();
      for (let i = 0; i <= seg; i++) {
        const an = i / seg * Math.PI * 2, r = Array.isArray(radii) ? radii[j] : radii;
        const rx = Array.isArray(r) ? r[0] : r, ry = Array.isArray(r) ? r[1] : r;
        const p = points[j].clone().addScaledVector(s, Math.cos(an) * rx).addScaledVector(u, Math.sin(an) * ry);
        pos.push(p.x, p.y, p.z); uv.push(i / seg, j / (n - 1));
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g.toNonIndexed();
  }
};

/* ---------------- context built once per rebuild ---------------- */
let RGC = null;
function rgContext() {
  const J = lastRes.J, H = state.height, k = H / 1.78;
  const skin = meshes.find(m => m.userData.spec.kind === 'skin');
  const P = skin.geometry.attributes.position, SI = skin.geometry.attributes.skinIndex, SW = skin.geometry.attributes.skinWeight;
  const n = P.count, cell = 0.035, grid = new Map(), key = (x, y, z) => x + ',' + y + ',' + z;
  const dom = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(P.getX(i) / cell), cy = Math.floor(P.getY(i) / cell), cz = Math.floor(P.getZ(i) / cell), kk = key(cx, cy, cz);
    let l = grid.get(kk); if (!l) grid.set(kk, l = []); l.push(i);
    let b = 0, bw = -1; for (let q = 0; q < 4; q++) if (SW.array[i * 4 + q] > bw) { bw = SW.array[i * 4 + q]; b = SI.array[i * 4 + q]; } dom[i] = b;
  }
  const near = (x, y, z) => {
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell), cz = Math.floor(z / cell);
    for (let rad = 1; rad < 12; rad++) {
      let best = -1, bd = 1e9;
      for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) for (let c = -rad; c <= rad; c++) {
        if (Math.max(Math.abs(a), Math.abs(b), Math.abs(c)) !== rad) continue;
        const l = grid.get(key(cx + a, cy + b, cz + c)); if (!l) continue;
        for (const i of l) { const d = (P.getX(i) - x) ** 2 + (P.getY(i) - y) ** 2 + (P.getZ(i) - z) ** 2; if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0 && bd < ((rad - 0.5) * cell) ** 2 + 1e-9) return best;
      if (best >= 0 && rad > 3) return best;
    }
    return 0;
  };
  const wOf = (i) => { const m = new Map(); for (let q = 0; q < 4; q++) { const w = SW.array[i * 4 + q]; if (w > 0) m.set(SI.array[i * 4 + q], (m.get(SI.array[i * 4 + q]) || 0) + w); } return m; };
  const crotch = Math.min(J[13].y, J[0].y) - 0.1 * k;
  const weights = (x, y, z) => {
    let m = wOf(near(x, y, z));
    if (y < crotch + 0.05 * k && Math.abs(x) < 0.13 * k) { // between the legs: follow both legs equally so the cloth does not tear
      const m2 = wOf(near(-x, y, z)), t = Math.min(1, Math.abs(x) / (0.12 * k)), out = new Map();
      for (const [b, w] of m) out.set(b, (out.get(b) || 0) + w * (0.5 + 0.5 * t));
      for (const [b, w] of m2) out.set(b, (out.get(b) || 0) + w * (0.5 - 0.5 * t));
      m = out;
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  };
  /* body extents at a height: torso and both legs together, arms left out */
  const bodyDom = new Set([0, 1, 2, 3, 13, 14, 15, 16, 17, 18]);
  const slice = (y, thick = 0.03) => {
    let x0 = 9, x1 = -9, z0 = 9, z1 = -9, cnt = 0;
    for (let i = 0; i < n; i++) {
      if (Math.abs(P.getY(i) - y) > thick || !bodyDom.has(dom[i])) continue;
      const x = P.getX(i), z = P.getZ(i); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); cnt++;
    }
    if (!cnt) return { cx: 0, cz: 0, rx: 0.17 * k, rz: 0.11 * k };
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rx: (x1 - x0) / 2, rz: (z1 - z0) / 2 };
  };
  /* highest front point of the skin at x,y (used to lay scars and stripes on the chest) */
  const frontZ = (x, y) => {
    let z = -9; for (let i = 0; i < n; i++) if (Math.abs(P.getY(i) - y) < 0.012 * k && Math.abs(P.getX(i) - x) < 0.012 * k && bodyDom.has(dom[i])) z = Math.max(z, P.getZ(i));
    return z;
  };
  /* head box from the vertices that belong to the head bone */
  let hx0 = 9, hx1 = -9, hy0 = 9, hy1 = -9, hz0 = 9, hz1 = -9;
  for (let i = 0; i < n; i++) if (dom[i] === 4) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i); hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); hy0 = Math.min(hy0, y); hy1 = Math.max(hy1, y); hz0 = Math.min(hz0, z); hz1 = Math.max(hz1, z);
  }
  const head = { x0: hx0, x1: hx1, y0: hy0, y1: hy1, z0: hz0, z1: hz1, cx: (hx0 + hx1) / 2, cy: (hy0 + hy1) / 2, cz: (hz0 + hz1) / 2 };
  /* a limb's average radius */
  const limbR = (b, from, to) => {
    let sum = 0, cnt = 0; const a = from, d = to.clone().sub(from), L2 = d.lengthSq();
    for (let i = 0; i < n; i++) if (dom[i] === b) {
      const p = RGV(P.getX(i), P.getY(i), P.getZ(i)), t = Math.max(0, Math.min(1, p.clone().sub(a).dot(d) / L2)); sum += p.distanceTo(a.clone().addScaledVector(d, t)); cnt++;
    }
    return cnt ? sum / cnt : 0.05 * k;
  };
  const domAt = (x, y, z) => dom[near(x, y, z)];
  return { J, H, k, head, weights, slice, frontZ, limbR, skin, domAt };
}

/* ---------------- adding pieces ---------------- */
function rgAddRigid(c, bone, geo, mat, name) {
  const g = geo.clone(); g.translate(-c.J[bone].x, -c.J[bone].y, -c.J[bone].z);
  const m = new THREE.Mesh(g, mat); m.name = 'Gear_' + name; m.castShadow = true; bones[bone].add(m); return m;
}
function rgAddSkinned(c, geo, mat, name) {
  const pos = geo.attributes.position, n = pos.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), cache = new Map();
  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), kk = Math.round(x * 100) + ',' + Math.round(y * 100) + ',' + Math.round(z * 100);
    let w = cache.get(kk); if (!w) { w = c.weights(x, y, z); cache.set(kk, w); }
    let tot = 0; w.forEach(e => tot += e[1]); tot = tot || 1;
    w.forEach((e, q) => { si[i * 4 + q] = e[0]; sw[i * 4 + q] = e[1] / tot; });
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  const sm = new THREE.SkinnedMesh(geo, mat); sm.name = 'Gear_' + name; sm.frustumCulled = false; sm.castShadow = true;
  rigGroup.add(sm); sm.bind(skeleton, new THREE.Matrix4()); return sm;
}
/* a prop held in a hand: modelled upright with the grip at the origin, then turned to face a world direction */
function rgHold(c, side, geo, mat, name, aim, grip = [0, 0, 0]) {
  const b = side === 'L' ? 8 : 12, sgn = side === 'L' ? 1 : -1;
  const m = new THREE.Mesh(geo, mat); m.name = 'Gear_' + name; m.castShadow = true;
  const holder = new THREE.Group(); holder.name = 'Hold_' + name; holder.add(m); m.position.set(...grip);
  bones[b].add(holder);
  RG.held.push({ holder, bone: b, aim, sgn, c });
}
function rgSettle() {
  /* turn each held prop so that it points the way it was modelled, whatever pose the body is in */
  for (const h of RG.held) {
    bones[h.bone].updateWorldMatrix(true, false);
    const q = new THREE.Quaternion(); bones[h.bone].getWorldQuaternion(q);
    const aim = new THREE.Quaternion().setFromEuler(new THREE.Euler(...h.aim));
    h.holder.quaternion.copy(q.invert().multiply(aim));
    const palm = RGV(h.sgn * 0.06 * h.c.k, -0.01 * h.c.k, 0.0).applyQuaternion(new THREE.Quaternion().copy(h.holder.quaternion).identity());
    h.holder.position.copy(palm);
  }
}

/* ---------------- sheets: robes, mail, tabards, cloaks ---------------- */
function rgSheet(c, o) {
  const J = c.J, k = c.k, seg = o.seg || 40, rows = o.rows || 22, pos = [], uv = [], idx = [];
  const yTop = o.top, yBot = o.bottom, arcs = o.arcs || [[0, Math.PI * 2]];
  const inArc = th => arcs.some(([a, b]) => th >= a && th <= b);
  const grid = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = yTop + (yBot - yTop) * t, s = c.slice(y, 0.025 * k);
    const mg = (o.margin ?? 0.02) * k * (1 + (o.flare ?? 0) * t * t * 6);
    const row = [];
    for (let i = 0; i <= seg; i++) {
      const th = i / seg * Math.PI * 2;
      const rx = s.rx + mg, rz = s.rz + mg * 0.9;
      let ry = y;
      if (o.hemNoise && j === rows) ry -= rgHash(i, o.seed || 1) * o.hemNoise * k;
      else if (o.hemNoise && j === rows - 1) ry -= rgHash(i, o.seed || 1) * o.hemNoise * k * 0.35;
      const wob = o.wobble ? 1 + Math.sin(th * 5 + t * 3) * o.wobble * t : 1;
      row.push([s.cx + Math.sin(th) * rx * wob, ry, s.cz + Math.cos(th) * rz * wob]);
    }
    grid.push(row);
  }
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) { const p = grid[j][i]; pos.push(p[0], p[1], p[2]); uv.push(i / seg * (o.uvu || 4), j / rows * (o.uvv || 3)); }
  const slits = o.slits || 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) {
    const th = (i + 0.5) / seg * Math.PI * 2;
    if (!inArc(th)) continue;
    if (slits && j > rows * (0.6 + 0.3 * rgHash(i, (o.seed || 1) + 2)) && rgHash(i * 3, (o.seed || 1) + 1) < slits * 0.06) continue;
    const a = j * (seg + 1) + i, b = a + 1, d = a + seg + 1, e = d + 1;
    idx.push(a, b, d, b, e, d);
  }
  let geos = [];
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  geos.push(g.toNonIndexed());
  /* sleeves */
  if (o.sleeve) {
    for (const side of ['L', 'R']) {
      const u = side === 'L' ? 6 : 10, f = side === 'L' ? 7 : 11, h = side === 'L' ? 8 : 12, cl = side === 'L' ? 5 : 9;
      const ru = c.limbR(u, J[u], J[f]) + (o.sleeveMargin ?? 0.02) * k, rf = c.limbR(f, J[f], J[h]) + (o.sleeveMargin ?? 0.02) * k;
      const full = o.sleeve === 'full', end = full ? J[h].clone() : J[f].clone().lerp(J[h], o.sleeve === 'roll' ? 0.15 : 0.5);
      const sx = side === 'L' ? 1 : -1;
      const pts = [J[cl].clone().lerp(J[u], 0.6).add(RGV(0, 0.03 * k, 0)), J[u].clone(), J[u].clone().lerp(J[f], 0.5), J[f].clone(), J[f].clone().lerp(end, 0.5), end];
      const flare = (o.cuffFlare ?? 0) * k;
      const rad = [ru * 1.15, ru * 1.1, ru, rf * 1.05, rf + flare * 0.4, rf + flare];
      geos.push(RGG.tube(pts, rad, 12));
    }
  }
  const out = THREE.BufferGeometryUtils.mergeBufferGeometries(geos);
  const uvAttr = out.attributes.uv; for (let i = 0; i < uvAttr.count; i++) { /* keep sleeve uvs repeating */ }
  return out;
}

/* =====================================================================
   ITEMS
   ===================================================================== */
const rgParam = (S, id, d) => Object.assign({}, d, (S.rg && S.rg[id]) || {});
function rgLimb(c, a, b, t0, t1, extra, mat, name, seg = 12, flare = 0) {
  const A = c.J[a], B = c.J[b], r = c.limbR(a, A, B) + extra * c.k;
  const pts = [], rad = [];
  for (let i = 0; i <= 4; i++) { const t = t0 + (t1 - t0) * i / 4; pts.push(A.clone().lerp(B, t)); rad.push(r * (1 + flare * (i === 0 || i === 4 ? 1 : 0))); }
  return RGG.tube(pts, rad, seg);
}
function rgSpikes(list, bone, c, mat, name, len = 0.12, rad = 0.012) {
  const gs = list.map(([p, dir]) => { const d = dir.clone().normalize(); const q = new THREE.Quaternion().setFromUnitVectors(RGV(0, 1, 0), d); const e = new THREE.Euler().setFromQuaternion(q); return RGG.cone(rad * c.k, len * c.k, p.clone().addScaledVector(d, len * c.k * 0.5), [e.x, e.y, e.z], 8); });
  rgAddRigid(c, bone, RGG.merge(gs), mat, name);
}
const rgScaleUV = (g, a, b) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); return g; };
const rgSides = [['L', 1, 5, 6, 7, 8, 13, 14, 15], ['R', -1, 9, 10, 11, 12, 16, 17, 18]];

/* --- Plate armour made of rusted steel, car doors and rebar --- */
rgDefine('plate', 'Rusted plate armor', (c, S) => {
  const p = rgParam(S, 'plate', { rust: '#6d4a35', door: '#4f6f8c' });
  const J = c.J, k = c.k, rust = rgMat({ tex: rgTex('rust', p.rust, '#2b2b2b'), r: 0.78, m: 0.55, double: true, skin: true, name: 'RustPlate' });
  const rustR = rgMat({ tex: rgTex('rust', p.rust, '#2b2b2b'), r: 0.8, m: 0.5, double: true, name: 'RustRigid' });
  const yTop = J[3].y - 0.03 * k, yBot = J[0].y + 0.06 * k;
  rgAddSkinned(c, rgScaleUV(rgSheet(c, { top: yTop, bottom: yBot, arcs: [[0, 1.25], [Math.PI * 2 - 1.25, Math.PI * 2], [Math.PI - 1.0, Math.PI + 1.0]], margin: 0.035, rows: 12, seg: 44, uvu: 3, uvv: 3 }), 1, 1), rust, 'Breastplate');
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.02 * k, bottom: J[13].y - 0.17 * k, arcs: [[0, 6.3]], margin: 0.03, rows: 5, seg: 40, slits: 4, hemNoise: 0.02, uvu: 3, uvv: 1 }), rust, 'Tassets');
  const steel = rgMat({ c: '#6b6f73', r: 0.5, m: 0.8, name: 'DullSteel' });
  const rebar = rgMat({ c: '#4a2f20', r: 0.9, m: 0.5, name: 'Rebar' });
  for (const [sd, sx, cl, u, f, h, th, sh, ft] of rgSides) {
    const so = J[u].clone().add(RGV(sx * 0.0, 0.065 * k, 0));
    const pg = [RGG.sph(0.125 * k, so, RGV(1.15, 0.62, 1.05), 16, 10), RGG.sph(0.105 * k, so.clone().add(RGV(sx * 0.12 * k, 0.0, 0)), RGV(1.0, 0.55, 0.95), 14, 8)];
    rgAddRigid(c, u, RGG.merge(pg), rustR, 'Pauldron_' + sd);
    rgSpikes([[so.clone().add(RGV(0, 0.055 * k, 0)), RGV(sx * 0.2, 1, 0.1)], [so.clone().add(RGV(sx * 0.07 * k, 0.045 * k, 0.04 * k)), RGV(sx * 0.6, 1, 0.3)], [so.clone().add(RGV(sx * -0.05 * k, 0.05 * k, -0.04 * k)), RGV(-sx * 0.2, 1, -0.4)]], u, c, rebar, 'Spikes_' + sd, 0.17, 0.011);
    rgAddSkinned(c, rgLimb(c, f, h, 0.05, 0.9, 0.018, null, 'Vambrace', 12, 0.08), rust, 'Vambrace_' + sd);
    rgAddSkinned(c, rgLimb(c, sh, ft, 0.05, 0.85, 0.02, null, 'Greave', 12, 0.08), rust, 'Greave_' + sd);
    rgAddSkinned(c, rgLimb(c, th, sh, 0.12, 0.55, 0.022, null, 'Cuisse', 12, 0.05), rust, 'Cuisse_' + sd);
    rgAddRigid(c, sh, RGG.sph(0.062 * k, J[sh].clone().add(RGV(0, 0, 0.04 * k)), RGV(1, 0.9, 0.9)), steel, 'Knee_' + sd);
    rgAddRigid(c, f, RGG.sph(0.05 * k, J[f].clone().add(RGV(0, 0, -0.045 * k)), RGV(1, 1, 1)), steel, 'Elbow_' + sd);
  }
  /* a car door bolted on as an extra shoulder shield, with a handle and bolts */
  const dm = rgMat({ c: p.door, r: 0.55, m: 0.6, name: 'CarDoorPaint' }), dc = new THREE.Color(p.door);
  const so = J[6].clone().add(RGV(0.08 * k, 0.12 * k, 0.0));
  const door = [RGG.box(0.3 * k, 0.4 * k, 0.018 * k, so.clone().add(RGV(0.05 * k, -0.04 * k, 0.0)), [0.0, 0.5, -0.25]), RGG.box(0.1 * k, 0.025 * k, 0.03 * k, so.clone().add(RGV(0.09 * k, -0.07 * k, 0.03 * k)), [0.0, 0.5, -0.25])];
  rgAddRigid(c, 6, RGG.merge(door), dm, 'CarDoor');
  const bolts = [], bp = [[0.0, 0.14], [0.12, 0.14], [0.0, -0.14], [0.12, -0.14]];
  for (const [bx, by] of bp) bolts.push(RGG.cyl(0.012 * k, 0.012 * k, 0.014 * k, so.clone().add(RGV((0.03 + bx) * k, (by - 0.04) * k, 0.02 * k)), [Math.PI / 2, 0.5, 0], 6));
  rgAddRigid(c, 6, RGG.merge(bolts), steel, 'CarDoorBolts');
  /* belt plate and a rebar-spiked back plate */
  rgAddRigid(c, 0, RGG.box(0.14 * k, 0.1 * k, 0.025 * k, J[0].clone().add(RGV(0, 0.05 * k, 0.11 * k))), steel, 'BeltPlate');
  const back = c.slice(J[3].y - 0.2 * k);
  rgSpikes([[RGV(0.0, J[3].y - 0.12 * k, back.cz - back.rz - 0.03 * k), RGV(0, 0.6, -1)], [RGV(0.08 * k, J[3].y - 0.18 * k, back.cz - back.rz - 0.03 * k), RGV(0.5, 0.2, -1)], [RGV(-0.08 * k, J[3].y - 0.18 * k, back.cz - back.rz - 0.03 * k), RGV(-0.5, 0.2, -1)]], c.domAt(0, J[3].y - 0.15 * k, back.cz), c, rebar, 'BackSpikes', 0.2, 0.013);
});

/* --- Cracked welding mask pushed up on the forehead --- */
rgDefine('weldmask', 'Welding mask (pushed up)', (c, S) => {
  const h = c.head, k = c.k, w = (h.x1 - h.x0) / 2;
  const shell = rgMat({ c: '#6b6a5c', r: 0.6, m: 0.5, double: true, name: 'WeldShell' }), glass = rgMat({ c: '#0b1210', r: 0.08, m: 0.1, double: true, name: 'WeldGlass' }), crack = rgMat({ c: '#c9d2cc', r: 0.4, name: 'WeldCrack' });
  const pivot = RGV(h.cx, h.y1 - 0.045 * k, h.cz);
  const g = new THREE.CylinderGeometry(w * 1.18, w * 1.2, 0.2 * k, 20, 1, true, -Math.PI * 0.62, Math.PI * 1.24);
  const front = [RGG.prep(g, RGV(0, 0.1 * k, 0), [0, 0, 0], RGV(1, 1, 0.85))];
  front.push(RGG.box(w * 2.1, 0.012 * k, w * 1.5, RGV(0, 0.2 * k, 0.03 * k)));
  const win = RGG.box(w * 1.3, 0.07 * k, 0.01 * k, RGV(0, 0.105 * k, w * 0.98));
  const cr = [RGG.box(0.004 * k, 0.09 * k, 0.012 * k, RGV(0.02 * k, 0.1 * k, w * 1.0), [0, 0, 0.5]), RGG.box(0.004 * k, 0.06 * k, 0.012 * k, RGV(-0.03 * k, 0.12 * k, w * 1.0), [0, 0, -0.7]), RGG.box(0.004 * k, 0.05 * k, 0.012 * k, RGV(0.05 * k, 0.09 * k, w * 1.0), [0, 0, -0.2])];
  const place = g2 => { g2.translate(0, -0.1 * k, -w * 0.15); g2.applyMatrix4(new THREE.Matrix4().makeRotationX(-1.05)); g2.translate(h.cx, h.y1 + 0.005 * k, h.cz + 0.02 * k); return g2; };
  rgAddRigid(c, 4, place(RGG.merge(front)), shell, 'WeldingMask');
  rgAddRigid(c, 4, place(win), glass, 'WeldingMaskGlass');
  rgAddRigid(c, 4, place(RGG.merge(cr)), crack, 'WeldingMaskCracks');
  rgAddRigid(c, 4, RGG.tor(w * 1.12, 0.012 * k, RGV(h.cx, h.y1 - 0.075 * k, h.cz), [Math.PI / 2, 0, 0], RGV(1, 1.0, 1.0), 20), rgMat({ c: '#222', r: 0.6 }), 'WeldingMaskStrap');
});

/* --- Sledgehammer wrapped in chains --- */
rgDefine('sledge', 'Chain-wrapped sledgehammer (right hand)', (c, S) => {
  const k = c.k, wood = rgMat({ c: '#5a3d26', r: 0.85, name: 'HammerHandle' }), iron = rgMat({ tex: rgTex('rust', '#55524f', '#222'), r: 0.65, m: 0.7, name: 'HammerHead' }), chain = rgMat({ c: '#555a5e', r: 0.45, m: 0.9, name: 'Chain' });
  const parts = [RGG.cyl(0.024 * k, 0.03 * k, 1.1 * k, RGV(0, -0.05 * k, 0))];
  const head = [RGG.box(0.42 * k, 0.17 * k, 0.17 * k, RGV(0, 0.46 * k, 0)), RGG.box(0.07 * k, 0.2 * k, 0.2 * k, RGV(0.2 * k, 0.46 * k, 0)), RGG.box(0.07 * k, 0.2 * k, 0.2 * k, RGV(-0.2 * k, 0.46 * k, 0))];
  const links = [];
  for (let i = 0; i < 16; i++) { const y = -0.5 * k + i * 0.052 * k, a = i * 0.9; links.push(RGG.tor(0.034 * k, 0.0065 * k, RGV(Math.cos(a) * 0.003, y, Math.sin(a) * 0.003), [i % 2 ? Math.PI / 2 : 0, a, 0.0], RGV(1, 1.5, 1), 10, 5)); }
  for (let i = 0; i < 7; i++) links.push(RGG.tor(0.025 * k, 0.006 * k, RGV(0.06 * k + i * 0.01 * k, -0.42 * k - i * 0.04 * k, 0), [i % 2 ? Math.PI / 2 : 0, 0, 0.3], RGV(1, 1.4, 1), 8, 5));
  const g = RGG.merge(parts);
  rgHold(c, 'R', g, wood, 'SledgeHandle', [Math.PI - 0.25, 0, 0.12], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1]; hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge(head), iron), { name: 'Gear_SledgeHead', castShadow: true }), Object.assign(new THREE.Mesh(RGG.merge(links), chain), { name: 'Gear_SledgeChains', castShadow: true }));
});

/* --- Robes, cassocks and coats made from one skinned sheet --- */
rgDefine('robe', 'Robe / cassock / long coat', (c, S) => {
  const p = rgParam(S, 'robe', { color: '#6b4a2a', color2: '#2a1a0c', tex: 'wool', hem: 0.18, sleeve: 'full', cuff: 0.03, flare: 0.5, margin: 0.03, open: 0, hemNoise: 0, slits: 0, double: true, metal: 0, rough: 0.9, hood: false });
  const J = c.J, k = c.k, y0 = J[3].y - 0.02 * k, y1 = Math.max(0.06 * k, p.hem * k);
  const arcs = p.open ? [[p.open, Math.PI * 2 - p.open]] : [[0, Math.PI * 2]];
  const geo = rgSheet(c, { top: y0, bottom: y1, arcs, margin: p.margin, flare: p.flare, rows: 26, seg: 44, hemNoise: p.hemNoise, slits: p.slits, sleeve: p.sleeve, cuffFlare: p.cuff, wobble: p.wobble || 0, uvu: 4, uvv: 4 });
  rgAddSkinned(c, geo, rgMat({ tex: rgTex(p.tex, p.color, p.color2), r: p.rough, m: p.metal, double: true, skin: true, tint: p.tint, name: 'RobeCloth' }), 'Robe');
  if (p.belt) rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.1 * k, bottom: J[0].y + 0.04 * k, margin: p.margin + 0.015, rows: 2, seg: 40 }), rgMat({ tex: rgTex('leather', p.belt, '#000'), r: 0.7, skin: true, double: true, name: 'RobeBelt' }), 'RobeBelt');
  if (p.hood) {
    const h = c.head, w = (h.x1 - h.x0) / 2, cowl = new THREE.SphereGeometry(w * 1.65, 26, 14, Math.PI / 2 + 0.95, Math.PI * 2 - 1.9, 0, Math.PI * 0.74);
    const hoodGeo = RGG.merge([RGG.prep(cowl, RGV(h.cx, h.cy + 0.015 * k, h.cz - 0.015 * k), [-0.1, 0, 0], RGV(1.0, 1.0, 1.0)), RGG.cone(w * 1.0, 0.15 * k, RGV(h.cx, h.cy - 0.12 * k, h.z0 - 0.045 * k), [-2.7, 0, 0], 14), RGG.tor(w * 1.12, 0.03 * k, RGV(h.cx, J[3].y + 0.02 * k, h.cz - 0.04 * k), [Math.PI / 2 - 0.2, 0, 0], RGV(1.05, 1.1, 1), 18, 7)]);
    rgAddRigid(c, 4, hoodGeo, rgMat({ tex: rgTex(p.tex, p.color, p.color2), r: p.rough, double: true, name: 'RobeHood' }), 'Hood');
  }
});

/* --- Tabard / surcoat: front and back panels with ragged hems --- */
rgDefine('surcoat', 'Tattered surcoat', (c, S) => {
  const p = rgParam(S, 'surcoat', { front: '#7a1020', back: '#0f0f12', hem: 0.45 });
  const J = c.J, k = c.k, y0 = J[3].y - 0.04 * k, mk = (col, col2, bottom, arcs, seed, tag) => rgAddSkinned(c, rgSheet(c, { top: y0, bottom, arcs, margin: 0.028, flare: 0.25, rows: 24, seg: 48, hemNoise: 0.1, slits: 3, seed, uvu: 3, uvv: 3 }), rgMat({ tex: rgTex('tatter', col, col2), r: 0.92, double: true, skin: true, name: 'Surcoat' + tag }), 'Surcoat' + tag);
  mk(p.front, '#2a0408', p.hem * k, [[0, 0.95], [Math.PI * 2 - 0.95, Math.PI * 2]], 3, 'Front');
  mk(p.back, '#3a0a10', (p.hem - 0.06) * k, [[Math.PI - 0.95, Math.PI + 0.95]], 7, 'Back');
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.1 * k, bottom: J[0].y + 0.05 * k, margin: 0.036, rows: 2, seg: 40 }), rgMat({ tex: rgTex('leather', '#1a1412', '#000'), r: 0.7, skin: true, double: true, name: 'SurcoatBelt' }), 'SurcoatBelt');
  const strips = []; for (let i = 0; i < 5; i++) strips.push(RGG.box(0.03 * k, (0.16 + rgHash(i, 3) * 0.16) * k, 0.006 * k, RGV((i - 2) * 0.06 * k, J[0].y - 0.1 * k - i * 0.01 * k, c.slice(J[0].y).rz + 0.08 * k)));
});

/* --- Chainmail hauberk (skinned, with a chain texture) --- */
rgDefine('hauberk', 'Chainmail hauberk', (c, S) => {
  const p = rgParam(S, 'hauberk', { color: '#2a2b2e', hi: '#8a9096', hem: 0.38, sleeve: 'short', metal: 0.85 });
  const J = c.J, k = c.k;
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.01 * k, bottom: p.hem * k, margin: 0.018, rows: 26, seg: 44, hemNoise: 0.012, sleeve: p.sleeve, sleeveMargin: 0.014, uvu: 18, uvv: 16 }), rgMat({ tex: rgTex('chain', p.color, p.hi), r: 0.5, m: p.metal, double: true, skin: true, name: 'Chainmail' }), 'Hauberk');
});

/* --- Iron face-plate mask with glowing runes --- */
rgDefine('runemask', 'Iron face-plate with glowing runes', (c, S) => {
  const h = c.head, k = c.k, rx = (h.x1 - h.x0) / 2 * 1.1, ry = (h.y1 - h.y0) / 2 * 1.02, rz = (h.z1 - h.z0) / 2 * 1.1, cy = h.y0 + (h.y1 - h.y0) * 0.46;
  const iron = rgMat({ c: '#2f3236', r: 0.38, m: 0.9, double: true, name: 'FacePlate' }), rune = rgMat({ c: '#6a2bd9', glow: '#a855ff', gi: 3, name: 'RuneGlow' }), dark = rgMat({ c: '#050507', r: 0.9, name: 'EyeSlit' });
  const sph = new THREE.SphereGeometry(1, 28, 18, Math.PI / 2 - 1.0, 2.0, 0.85, 1.65);
  const plate = RGG.prep(sph, RGV(h.cx, cy, h.cz - 0.005 * k), [0, 0, 0], RGV(rx, ry, rz));
  rgAddRigid(c, 4, plate, iron, 'FacePlate');
  const fz = h.z1 + 0.012 * k, ey = h.y0 + (h.y1 - h.y0) * 0.57;
  const slits = [RGG.box(0.045 * k, 0.012 * k, 0.012 * k, RGV(0.034 * k, ey, fz - 0.01 * k), [0, 0.2, -0.1]), RGG.box(0.045 * k, 0.012 * k, 0.012 * k, RGV(-0.034 * k, ey, fz - 0.01 * k), [0, -0.2, 0.1])];
  rgAddRigid(c, 4, RGG.merge(slits), dark, 'EyeSlits');
  const runes = [];
  const add = (x, y, w, hh, r) => runes.push(RGG.box(w * k, hh * k, 0.006 * k, RGV(x * k, h.y0 + (h.y1 - h.y0) * y, h.z1 - 0.004 * k - Math.abs(x) * 0.18 * k), [0, -x * 4, r]));
  add(0, 0.8, 0.012, 0.05, 0); add(0.012, 0.77, 0.03, 0.008, 0.6); add(-0.014, 0.83, 0.03, 0.008, -0.6);
  add(0.06, 0.62, 0.008, 0.045, 0.2); add(0.065, 0.45, 0.03, 0.008, 0.9); add(0.06, 0.38, 0.008, 0.04, -0.3);
  add(-0.06, 0.62, 0.008, 0.045, -0.2); add(-0.065, 0.45, 0.03, 0.008, -0.9); add(-0.06, 0.38, 0.008, 0.04, 0.3);
  add(0, 0.3, 0.012, 0.05, 0); add(0.015, 0.22, 0.035, 0.008, 0.4); add(-0.015, 0.18, 0.035, 0.008, -0.4);
  rgAddRigid(c, 4, RGG.merge(runes), rune, 'Runes');
  rgAddRigid(c, 4, RGG.tor(rx * 1.0, 0.01 * k, RGV(h.cx, cy + 0.02 * k, h.cz - 0.01 * k), [Math.PI / 2, 0, 0], RGV(1, 1.05, 1), 24), iron, 'FacePlateStrap');
});

/* --- Velvet robe scorched and fused with obsidian shards (the Warlock) --- */
rgDefine('shards', 'Obsidian shards, copper coils and violet glow', (c, S) => {
  const p = rgParam(S, 'shards', { eyes: true, hands: true });
  const J = c.J, k = c.k, h = c.head;
  const obs = rgMat({ c: '#0a0910', r: 0.12, m: 0.35, name: 'Obsidian' }), vio = rgMat({ c: '#7b2cff', glow: '#a855ff', gi: 3.2, name: 'VioletGlow' }), cu = rgMat({ c: '#b86b3b', r: 0.3, m: 1, name: 'Copper' });
  const shard = (pos, dir, len, w) => { const d = dir.clone().normalize(), q = new THREE.Quaternion().setFromUnitVectors(RGV(0, 1, 0), d), e = new THREE.Euler().setFromQuaternion(q); return RGG.cone(w * k, len * k, pos.clone().addScaledVector(d, len * k * 0.5), [e.x, e.y, e.z], 5); };
  const on = (bone, list) => rgAddRigid(c, bone, RGG.merge(list), obs, 'Shards');
  const glowOf = (list, bone) => rgAddRigid(c, bone, RGG.merge(list), vio, 'ShardCore');
  for (const [sd, sx, cl, u, f, hnd] of rgSides) {
    const so = J[u].clone().add(RGV(sx * 0.02 * k, 0.07 * k, 0)), ls = [], gl = [];
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, d = RGV(sx * (0.35 + Math.cos(a) * 0.3), 1 + Math.sin(a) * 0.3, Math.cos(a * 1.7) * 0.5); ls.push(shard(so.clone().add(RGV(Math.cos(a) * 0.05 * k, 0, Math.sin(a) * 0.05 * k)), d, 0.16 + (i % 3) * 0.06, 0.028 + (i % 2) * 0.01)); }
    gl.push(shard(so.clone().add(RGV(0, 0.02 * k, 0)), RGV(sx * 0.4, 1, 0.1), 0.22, 0.012));
    on(u, ls); glowOf(gl, u);
    const fo = J[f].clone().lerp(J[hnd], 0.5), fs = [shard(fo.clone().add(RGV(0, 0.04 * k, -0.03 * k)), RGV(sx * 0.1, 1, -0.6), 0.14, 0.02), shard(fo.clone().add(RGV(sx * 0.04 * k, 0.04 * k, 0.0)), RGV(sx * 0.2, 1, -0.2), 0.1, 0.016)];
    on(f, fs);
  }
  const ch = c.slice(J[3].y - 0.2 * k), cy = J[3].y - 0.16 * k, back = ch.cz - ch.rz - 0.02 * k, front = ch.cz + ch.rz + 0.02 * k, bn = c.domAt(0, cy, back);
  const bs = [], gs = [];
  for (let i = 0; i < 9; i++) { const a = (i - 4) / 4; bs.push(shard(RGV(a * 0.18 * k, cy - Math.abs(a) * 0.08 * k, back), RGV(a * 0.9, 0.6 + (1 - Math.abs(a)) * 0.6, -1), 0.28 + (1 - Math.abs(a)) * 0.22, 0.035)); }
  gs.push(shard(RGV(0, cy, back - 0.01 * k), RGV(0, 0.8, -1), 0.4, 0.016));
  on(bn, bs); glowOf(gs, bn);
  const fs = [shard(RGV(0.07 * k, cy - 0.05 * k, front), RGV(0.3, 0.3, 1), 0.14, 0.024), shard(RGV(-0.05 * k, cy - 0.12 * k, front), RGV(-0.4, 0.1, 1), 0.12, 0.02), shard(RGV(0.02 * k, cy - 0.2 * k, front), RGV(0.2, -0.1, 1), 0.1, 0.018)];
  on(c.domAt(0, cy, front), fs);
  rgAddRigid(c, c.domAt(0, cy, front), RGG.merge([shard(RGV(0.03 * k, cy - 0.06 * k, front + 0.01 * k), RGV(0.2, 0.2, 1), 0.12, 0.008)]), vio, 'ChestCrystal');
  /* floating copper coils */
  const coil = (cx, cy2, cz, rad, turns, hgt, tilt) => { const pts = []; for (let i = 0; i <= turns * 18; i++) { const a = i / 18 * Math.PI * 2; pts.push(RGV(cx + Math.cos(a) * rad * k, cy2 + (i / (turns * 18) - 0.5) * hgt * k, cz + Math.sin(a) * rad * k)); } return RGG.tube(pts, 0.011 * k, 6); };
  const bone = c.domAt(0, cy, back);
  rgAddRigid(c, bone, RGG.merge([coil(0.36 * k, J[3].y - 0.02 * k, back - 0.08 * k, 0.045, 3, 0.18), coil(-0.36 * k, J[3].y - 0.1 * k, back - 0.1 * k, 0.045, 3, 0.18), coil(0.0, J[3].y + 0.05 * k, back - 0.16 * k, 0.04, 3, 0.16)]), cu, 'CopperCoils');
  rgAddRigid(c, bone, RGG.merge([RGG.tor(0.2 * k, 0.007 * k, RGV(0, J[3].y + 0.06 * k, back - 0.14 * k), [Math.PI / 2 + 0.4, 0.1, 0], RGV(1, 1, 1), 28, 6), RGG.tor(0.27 * k, 0.006 * k, RGV(0, J[3].y + 0.06 * k, back - 0.14 * k), [Math.PI / 2 - 0.35, -0.3, 0], RGV(1, 1, 1), 32, 6)]), cu, 'CopperRings');
  /* glowing violet eyes and hands */
  if (p.eyes) {
    const ey = h.y0 + (h.y1 - h.y0) * 0.585, fz = h.z1 - 0.026 * k;
    rgAddRigid(c, 4, RGG.merge([RGG.sph(0.0125 * k, RGV(0.033 * k, ey, fz), RGV(1.5, 0.8, 0.8), 10, 8), RGG.sph(0.0125 * k, RGV(-0.033 * k, ey, fz), RGV(1.5, 0.8, 0.8), 10, 8)]), vio, 'GlowEyes');
  }
  if (p.hands) for (const [sd, sx, cl, u, f, hnd] of rgSides) rgAddRigid(c, hnd, RGG.merge([RGG.sph(0.034 * k, J[hnd].clone().add(RGV(sx * 0.085 * k, -0.01 * k, 0.0)), RGV(1.1, 1, 1), 12, 10), RGG.tor(0.045 * k, 0.004 * k, J[hnd].clone().add(RGV(sx * 0.085 * k, -0.01 * k, 0)), [0, 0.5, 0], RGV(1, 1, 1), 18, 5)]), vio, 'GlowHand_' + sd);
});

/* --- Veil and layered shawls --- */
rgDefine('veil', 'Tattered black veil', (c, S) => {
  const h = c.head, k = c.k, w = (h.x1 - h.x0) / 2, J = c.J;
  const veil = rgMat({ c: '#0b0a0d', r: 0.95, double: true, alpha: 0.9, name: 'Veil' }), vs = rgMat({ tex: rgTex('tatter', '#0c0b0f', '#1a1620'), r: 0.95, double: true, skin: true, name: 'VeilDrape' });
  const dome = new THREE.SphereGeometry(w * 1.3, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  rgAddRigid(c, 4, RGG.prep(dome, RGV(h.cx, h.cy + 0.02 * k, h.cz - 0.015 * k), [0, 0, 0], RGV(1.0, 1.1, 1.18)), veil, 'VeilCap');
  rgAddRigid(c, 4, RGG.prep(new THREE.SphereGeometry(w * 1.32, 24, 10, Math.PI / 2 - 1.05, 2.1, Math.PI * 0.45, Math.PI * 0.2), RGV(h.cx, h.cy + 0.0, h.cz - 0.005 * k), [0, 0, 0], RGV(1.0, 1.15, 1.18)), rgMat({ c: '#0b0a0d', r: 0.9, double: true, alpha: 0.3, name: 'VeilFace' }), 'VeilFace');
  rgAddSkinned(c, rgSheet(c, { top: h.y0 + 0.06 * k, bottom: J[0].y - 0.05 * k, arcs: [[Math.PI - 1.5, Math.PI + 1.5]], margin: 0.05, flare: 0.5, rows: 24, seg: 44, hemNoise: 0.12, slits: 3, seed: 4, uvu: 3, uvv: 3 }), vs, 'VeilBack');
});
rgDefine('shawls', 'Layered ragged shawls', (c, S) => {
  const J = c.J, k = c.k, mk = (top, bottom, col, col2, mg, seed, tag) => rgAddSkinned(c, rgSheet(c, { top, bottom, arcs: [[0.0, Math.PI * 2]], margin: mg, flare: 0.4, rows: 16, seg: 44, hemNoise: 0.1, slits: 2, seed, uvu: 3, uvv: 2, sleeve: tag === 'A' ? 'short' : 0, sleeveMargin: 0.03 }), rgMat({ tex: rgTex('tatter', col, col2), r: 0.95, double: true, skin: true, name: 'Shawl' + tag }), 'Shawl' + tag);
  mk(J[3].y - 0.02 * k, J[0].y + 0.1 * k, '#1c1a20', '#0a090c', 0.05, 3, 'A');
  mk(J[3].y - 0.06 * k, J[0].y - 0.12 * k, '#2c2a31', '#121115', 0.075, 9, 'B');
  mk(J[3].y - 0.1 * k, J[0].y - 0.26 * k, '#141318', '#050507', 0.095, 15, 'C');
});

/* --- Hooded hunting cloak with a mottled pattern --- */
rgDefine('cloak', 'Mottled hunting cloak', (c, S) => {
  const p = rgParam(S, 'cloak', { color: '#3a4a26', color2: '#1f2c15', hem: 0.38 }), J = c.J, k = c.k;
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.0 * k, bottom: p.hem * k, arcs: [[0.75, Math.PI * 2 - 0.75]], margin: 0.055, flare: 0.8, rows: 26, seg: 44, hemNoise: 0.06, slits: 5, seed: 6, uvu: 2.5, uvv: 2.5 }), rgMat({ tex: rgTex('camo', p.color, p.color2), r: 0.95, double: true, skin: true, name: 'HuntingCloak' }), 'Cloak');
  const bk = c.slice(J[3].y - 0.06 * k), hz = bk.cz - bk.rz - 0.035 * k;
  rgAddRigid(c, c.domAt(0, J[3].y - 0.06 * k, bk.cz - bk.rz), RGG.merge([RGG.sph(0.13 * k, RGV(0, J[3].y - 0.07 * k, hz), RGV(1.25, 0.8, 0.55), 16, 10), RGG.tor(0.1 * k, 0.03 * k, RGV(0, J[3].y + 0.01 * k, bk.cz), [Math.PI / 2, 0, 0], RGV(1.1, 1.05, 1), 20, 7)]), rgMat({ tex: rgTex('camo', p.color, p.color2), r: 0.95, double: true, name: 'CloakHood' }), 'CloakHood');
});

/* --- Charred leather blacksmith apron --- */
rgDefine('apron', 'Charred leather apron', (c, S) => {
  const J = c.J, k = c.k, leather = rgMat({ tex: rgTex('leather', '#3a2a1c', '#0a0604'), r: 0.85, double: true, skin: true, name: 'ApronLeather' });
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.12 * k, bottom: J[13].y - 0.32 * k, arcs: [[0, 0.8], [Math.PI * 2 - 0.8, Math.PI * 2]], margin: 0.026, rows: 22, seg: 44, hemNoise: 0.015, uvu: 2, uvv: 2 }), leather, 'Apron');
  const front = c.slice(J[3].y - 0.1 * k), pts = (sx) => [RGV(sx * 0.09 * k, J[3].y - 0.12 * k, front.cz + front.rz + 0.02 * k), RGV(sx * 0.07 * k, J[3].y + 0.0 * k, front.cz + 0.0), RGV(sx * 0.02 * k, J[3].y + 0.01 * k, front.cz - 0.07 * k)];
  for (const sx of [1, -1]) rgAddSkinned(c, RGG.tube(pts(sx), 0.011 * k, 6), leather, 'ApronStrap');
});

/* --- Messenger bag with a brass lantern strapped on --- */
rgDefine('bag', 'Canvas messenger bag and brass lantern', (c, S) => {
  const J = c.J, k = c.k, canvas = rgMat({ tex: rgTex('wool', '#7a6a4a', '#2a2418'), r: 0.9, double: true, name: 'BagCanvas' }), strapM = rgMat({ tex: rgTex('wool', '#6b5c40', '#222'), r: 0.9, skin: true, double: true, name: 'BagStrap' });
  const hip = c.slice(J[0].y), bx = hip.cx + hip.rx + 0.09 * k, by = J[0].y - 0.02 * k;
  rgAddRigid(c, 0, RGG.merge([RGG.box(0.1 * k, 0.27 * k, 0.34 * k, RGV(bx, by, hip.cz - 0.03 * k)), RGG.box(0.12 * k, 0.12 * k, 0.36 * k, RGV(bx + 0.01 * k, by + 0.1 * k, hip.cz - 0.03 * k), [0, 0, 0.15])]), canvas, 'MessengerBag');
  rgAddRigid(c, 0, RGG.box(0.012 * k, 0.05 * k, 0.04 * k, RGV(bx + 0.06 * k, by + 0.06 * k, hip.cz - 0.03 * k)), rgMat({ c: '#b08a3a', r: 0.35, m: 0.9 }), 'BagBuckle');
  const ch = c.slice(J[3].y - 0.15 * k), p1 = RGV(-ch.rx * 0.8, J[3].y - 0.04 * k, ch.cz + ch.rz * 0.35 + 0.02 * k), p2 = RGV(0.0, J[3].y - 0.3 * k, ch.cz + ch.rz + 0.02 * k), p3 = RGV(ch.rx * 0.9, J[0].y + 0.08 * k, ch.cz + ch.rz * 0.5 + 0.02 * k), p4 = RGV(bx, by + 0.12 * k, hip.cz + 0.1 * k);
  rgAddSkinned(c, RGG.tube([p1, p1.clone().lerp(p2, 0.5), p2, p2.clone().lerp(p3, 0.5), p3, p4], [0.0, 0, 0, 0, 0, 0].map(() => [0.022 * k, 0.006 * k]), 4), strapM, 'BagStrap');
  const brass = rgMat({ c: '#b5893a', r: 0.35, m: 0.95, name: 'Brass' }), glass = rgMat({ c: '#ffcf80', glow: '#ff9a2a', gi: 1.2, alpha: 0.7, r: 0.1, name: 'LanternGlass' });
  const lp = RGV(bx + 0.1 * k, by - 0.1 * k, hip.cz + 0.12 * k), parts = [RGG.cyl(0.05 * k, 0.05 * k, 0.012 * k, lp.clone().add(RGV(0, -0.09 * k, 0)), [0, 0, 0], 6), RGG.cyl(0.025 * k, 0.062 * k, 0.04 * k, lp.clone().add(RGV(0, 0.085 * k, 0)), [0, 0, 0], 6), RGG.tor(0.03 * k, 0.005 * k, lp.clone().add(RGV(0, 0.13 * k, 0)), [0, 0, 0], RGV(1, 1.3, 1), 10, 5)];
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; parts.push(RGG.cyl(0.004 * k, 0.004 * k, 0.17 * k, lp.clone().add(RGV(Math.cos(a) * 0.048 * k, 0, Math.sin(a) * 0.048 * k)), [0, 0, 0], 4)); }
  rgAddRigid(c, 0, RGG.merge(parts), brass, 'BrassLantern');
  rgAddRigid(c, 0, RGG.cyl(0.044 * k, 0.044 * k, 0.15 * k, lp, [0, 0, 0], 6), glass, 'LanternGlass');
  rgAddRigid(c, 0, RGG.tor(0.03 * k, 0.004 * k, RGV(bx + 0.06 * k, by + 0.0, hip.cz + 0.1 * k), [0, 0, 0], RGV(1, 1.6, 1), 10, 4), brass, 'LanternHook');
});

/* --- Bandolier of potion vials and pill bottles --- */
rgDefine('bandolier', 'Vial and pill-bottle bandolier', (c, S) => {
  const J = c.J, k = c.k, leather = rgMat({ tex: rgTex('leather', '#4a3524', '#000'), r: 0.8, skin: true, double: true, name: 'BandolierStrap' });
  const ch = c.slice(J[3].y - 0.2 * k), a = RGV(ch.rx * 0.85, J[3].y - 0.03 * k, ch.cz + ch.rz * 0.3), mid = RGV(0, J[3].y - 0.2 * k, ch.cz + ch.rz + 0.025 * k), b = RGV(-ch.rx * 0.9, J[0].y + 0.1 * k, ch.cz + ch.rz * 0.5);
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8, q = t < 0.5 ? a.clone().lerp(mid, t * 2) : mid.clone().lerp(b, (t - 0.5) * 2); pts.push(q); }
  rgAddSkinned(c, RGG.tube(pts, [0.025 * k, 0.006 * k], 4), leather, 'Bandolier');
  const glass = rgMat({ c: '#cfe8e0', r: 0.05, m: 0.1, alpha: 0.55, double: true, name: 'VialGlass' }), cork = rgMat({ c: '#8a6a40', r: 0.9, name: 'Cork' }), pill = rgMat({ c: '#d97a1a', r: 0.4, name: 'PillBottle' }), cap = rgMat({ c: '#f2f2f0', r: 0.5, name: 'PillCap' });
  const liq = [rgMat({ c: '#3acb7a', glow: '#1c8a4a', gi: 0.5, name: 'LiquidGreen' }), rgMat({ c: '#c13a52', glow: '#7a1a2a', gi: 0.4, name: 'LiquidRed' }), rgMat({ c: '#e0b43a', glow: '#8a6a10', gi: 0.4, name: 'LiquidAmber' })];
  const bone = c.domAt(0, J[3].y - 0.2 * k, ch.cz + ch.rz), vials = [], liqs = [[], [], []], pills = [], caps = [], corks = [];
  for (let i = 0; i < 8; i++) {
    const t = 0.1 + i / 8 * 0.85, q = t < 0.5 ? a.clone().lerp(mid, t * 2) : mid.clone().lerp(b, (t - 0.5) * 2), ang = i % 2 ? 0.15 : -0.1, base = q.clone().add(RGV(0, -0.035 * k, 0.018 * k));
    if (i % 3 === 2) { pills.push(RGG.cyl(0.014 * k, 0.014 * k, 0.05 * k, base, [0, 0, ang], 8)); caps.push(RGG.cyl(0.0155 * k, 0.0155 * k, 0.014 * k, base.clone().add(RGV(0, 0.032 * k, 0)), [0, 0, ang], 8)); }
    else { vials.push(RGG.cyl(0.0135 * k, 0.0135 * k, 0.065 * k, base, [0, 0, ang], 8)); liqs[i % 3].push(RGG.cyl(0.0105 * k, 0.0105 * k, 0.04 * k, base.clone().add(RGV(0, -0.009 * k, 0)), [0, 0, ang], 8)); corks.push(RGG.cyl(0.009 * k, 0.01 * k, 0.014 * k, base.clone().add(RGV(0, 0.038 * k, 0)), [0, 0, ang], 8)); }
  }
  rgAddRigid(c, bone, RGG.merge(vials), glass, 'Vials'); liqs.forEach((l, i) => l.length && rgAddRigid(c, bone, RGG.merge(l), liq[i], 'Liquid' + i));
  rgAddRigid(c, bone, RGG.merge(corks), cork, 'VialCorks'); rgAddRigid(c, bone, RGG.merge(pills), pill, 'PillBottles'); rgAddRigid(c, bone, RGG.merge(caps), cap, 'PillCaps');
});

/* --- Iron-bound tome chained to the waist --- */
rgDefine('tome', 'Chained iron-bound tome', (c, S) => {
  const J = c.J, k = c.k, hip = c.slice(J[0].y), leather = rgMat({ tex: rgTex('leather', '#4a2e1e', '#000'), r: 0.8, name: 'TomeCover' }), iron = rgMat({ c: '#3a3c40', r: 0.45, m: 0.9, name: 'TomeIron' }), pages = rgMat({ c: '#d8ccaa', r: 0.9, name: 'TomePages' });
  const bp = RGV(hip.cx + hip.rx + 0.07 * k, J[0].y - 0.14 * k, hip.cz + 0.02 * k);
  rgAddRigid(c, 0, RGG.merge([RGG.box(0.07 * k, 0.3 * k, 0.22 * k, bp, [0, 0, 0.08])]), leather, 'TomeBody');
  rgAddRigid(c, 0, RGG.box(0.058 * k, 0.28 * k, 0.2 * k, bp.clone().add(RGV(0.002 * k, 0, 0)), [0, 0, 0.08]), pages, 'TomePages');
  const cor = []; for (const dy of [-1, 1]) for (const dz of [-1, 1]) cor.push(RGG.box(0.074 * k, 0.04 * k, 0.04 * k, bp.clone().add(RGV(0, dy * 0.13 * k, dz * 0.09 * k)), [0, 0, 0.08]));
  cor.push(RGG.box(0.076 * k, 0.3 * k, 0.012 * k, bp.clone().add(RGV(0, 0, 0.1 * k)), [0, 0, 0.08]));
  rgAddRigid(c, 0, RGG.merge(cor), iron, 'TomeBindings');
  const links = []; for (let i = 0; i < 12; i++) { const t = i / 11, p = RGV(hip.cx + hip.rx * 0.6 + t * 0.07 * k, J[0].y + 0.02 * k - Math.sin(t * 3.14) * 0.0 - t * 0.12 * k, hip.cz + hip.rz * 0.6 + t * 0.1 * k); links.push(RGG.tor(0.013 * k, 0.003 * k, p, [i % 2 ? Math.PI / 2 : 0, i * 0.3, 0], RGV(1, 1.4, 1), 8, 4)); }
  rgAddRigid(c, 0, RGG.merge(links), iron, 'TomeChain');
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.1 * k, bottom: J[0].y + 0.05 * k, margin: 0.014, rows: 2, seg: 36 }), rgMat({ c: '#2a1c12', r: 0.6, skin: true, double: true, name: 'TomeBelt' }), 'TomeBelt');
});

/* --- Cracked riot helmet and riot shield --- */
rgDefine('riothelm', 'Cracked riot helmet with face shield', (c, S) => {
  const h = c.head, k = c.k, w = (h.x1 - h.x0) / 2, J = c.J, black = rgMat({ c: '#17181b', r: 0.45, m: 0.15, double: true, name: 'RiotHelmet' }), vis = rgMat({ c: '#aac4d0', r: 0.05, m: 0.1, alpha: 0.35, double: true, name: 'FaceShield' }), crack = rgMat({ c: '#d9e2e6', r: 0.5, name: 'RiotCracks' });
  const dome = new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.62);
  rgAddRigid(c, 4, RGG.merge([RGG.prep(dome, RGV(h.cx, h.cy + 0.035 * k, h.cz - 0.015 * k), [0, 0, 0], RGV(w * 1.22, (h.y1 - h.y0) * 0.62, (h.z1 - h.z0) * 0.6)), RGG.box(w * 2.1, 0.07 * k, 0.07 * k, RGV(h.cx, h.y1 - 0.12 * k, h.z0 - 0.02 * k), [0.3, 0, 0]), RGG.box(w * 1.1, 0.02 * k, 0.1 * k, RGV(h.cx, h.y1 - 0.1 * k, h.z1 + 0.03 * k))]), black, 'Helmet');
  rgAddRigid(c, 4, RGG.prep(new THREE.SphereGeometry(1, 26, 12, Math.PI / 2 - 1.15, 2.3, Math.PI * 0.36, Math.PI * 0.4), RGV(h.cx, h.cy + 0.02 * k, h.cz - 0.005 * k), [0, 0, 0], RGV(w * 1.32, (h.y1 - h.y0) * 0.66, (h.z1 - h.z0) * 0.66)), vis, 'FaceShield');
  const cr = []; const R = [[0.0, 0.1, 0.5], [0.04, 0.12, -0.4], [-0.05, 0.08, 0.9], [0.07, 0.07, 1.3], [-0.02, 0.13, -1.1]];
  for (const [dx, dz, r] of R) cr.push(RGG.box(0.004 * k, 0.07 * k, 0.003 * k, RGV(dx * k, h.y1 - 0.045 * k + dz * 0.1 * k, h.z1 - 0.02 * k - Math.abs(dx) * 0.2 * k), [0.9, 0, r]));
  cr.push(RGG.box(0.003 * k, 0.12 * k, 0.003 * k, RGV(0.035 * k, h.cy + 0.01 * k, h.z1 + 0.04 * k), [0, 0, 0.4]));
  rgAddRigid(c, 4, RGG.merge(cr), crack, 'HelmetCracks');
  rgAddRigid(c, 4, RGG.tor(w * 1.0, 0.012 * k, RGV(h.cx, h.y0 + 0.05 * k, h.cz), [Math.PI / 2, 0, 0], RGV(1, 1.1, 1), 18), rgMat({ c: '#111', r: 0.7 }), 'ChinStrap');
});
rgDefine('riotshield', 'Reinforced riot shield (left arm)', (c, S) => {
  const k = c.k, poly = rgMat({ c: '#b9d2dc', r: 0.05, m: 0.05, alpha: 0.4, double: true, name: 'RiotShieldPoly' }), frame = rgMat({ c: '#1b1c1f', r: 0.5, m: 0.2, name: 'RiotShieldFrame' }), scratch = rgMat({ c: '#e7eef0', r: 0.6, name: 'ShieldScratches' });
  const pts = [], sh = new THREE.CylinderGeometry(0.4 * k, 0.4 * k, 0.9 * k, 20, 1, true, Math.PI - 0.5, 1.0);
  const body = [RGG.prep(sh, RGV(0, 0, 0), [0, 0, 0], RGV(1, 1, 0.6))];
  const fr = [RGG.box(0.012 * k, 0.9 * k, 0.04 * k, RGV(0.2 * k, 0, 0.014 * k)), RGG.box(0.012 * k, 0.9 * k, 0.04 * k, RGV(-0.2 * k, 0, 0.014 * k)), RGG.box(0.42 * k, 0.012 * k, 0.04 * k, RGV(0, 0.45 * k, 0.014 * k)), RGG.box(0.42 * k, 0.012 * k, 0.04 * k, RGV(0, -0.45 * k, 0.014 * k)), RGG.box(0.1 * k, 0.03 * k, 0.06 * k, RGV(0, 0.0, -0.06 * k)), RGG.box(0.1 * k, 0.03 * k, 0.06 * k, RGV(0, 0.16 * k, -0.06 * k))];
  const sc = [RGG.box(0.004 * k, 0.2 * k, 0.003 * k, RGV(0.08 * k, 0.1 * k, 0.022 * k), [0, 0, 0.6]), RGG.box(0.004 * k, 0.14 * k, 0.003 * k, RGV(-0.1 * k, -0.15 * k, 0.022 * k), [0, 0, -0.9]), RGG.box(0.004 * k, 0.1 * k, 0.003 * k, RGV(0.02 * k, -0.2 * k, 0.025 * k), [0, 0, 0.2])];
  const g = RGG.merge(body); g.translate(0, 0, -0.228 * k + 0.13 * k); const scg = RGG.merge(sc); scg.translate(0, 0, 0.13 * k);
  rgHold(c, 'L', RGG.merge(fr), frame, 'RiotShieldFrame', [0.0, 0.0, 0.0], [0, 0, 0.13 * k]);
  const hh = RG.held[RG.held.length - 1]; hh.holder.add(Object.assign(new THREE.Mesh(g, poly), { name: 'Gear_RiotShieldPoly', castShadow: true }), Object.assign(new THREE.Mesh(scg, scratch), { name: 'Gear_RiotShieldScratches' }));
  hh.holder.position.y = 0; hh.shield = true;
});

/* --- Tool belt, kettle hat and blueprint tube --- */
rgDefine('toolbelt', 'Tool belt with hammers and nails', (c, S) => {
  const J = c.J, k = c.k, hip = c.slice(J[0].y + 0.06 * k), leather = rgMat({ tex: rgTex('leather', '#6b4a2a', '#000'), r: 0.8, skin: true, double: true, name: 'ToolBelt' }), steel = rgMat({ c: '#8b9096', r: 0.4, m: 0.9, name: 'ToolSteel' }), wood = rgMat({ c: '#8a5a2e', r: 0.8, name: 'ToolWood' }), pouch = rgMat({ tex: rgTex('leather', '#4a3320', '#000'), r: 0.85, name: 'NailPouch' });
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.1 * k, bottom: J[0].y + 0.02 * k, margin: 0.024, rows: 3, seg: 40 }), leather, 'ToolBeltBand');
  const hz = hip.cz, hx = hip.rx + 0.03 * k;
  const hammer = (x, z, a) => [RGG.cyl(0.011 * k, 0.011 * k, 0.28 * k, RGV(x, J[0].y - 0.1 * k, z), [0, 0, a]), RGG.box(0.11 * k, 0.04 * k, 0.04 * k, RGV(x + Math.sin(a) * -0.13 * k, J[0].y + 0.04 * k, z), [0, 0, a])];
  rgAddRigid(c, 0, RGG.merge([...hammer(hx, hz + 0.1 * k, 0.12), ...hammer(-hx, hz + 0.12 * k, -0.12), ...hammer(hx - 0.01 * k, hz - 0.08 * k, 0.05)]), wood, 'Hammers');
  rgAddRigid(c, 0, RGG.merge(hammer(hx, hz + 0.1 * k, 0.12).slice(1).concat(hammer(-hx, hz + 0.12 * k, -0.12).slice(1), hammer(hx - 0.01 * k, hz - 0.08 * k, 0.05).slice(1))), steel, 'HammerHeads');
  rgAddRigid(c, 0, RGG.merge([RGG.box(0.14 * k, 0.13 * k, 0.08 * k, RGV(0.0, J[0].y - 0.02 * k, hip.cz + hip.rz + 0.06 * k)), RGG.box(0.1 * k, 0.09 * k, 0.07 * k, RGV(-hx * 0.55, J[0].y - 0.03 * k, hip.cz + hip.rz * 0.8))]), pouch, 'NailPouches');
  const nails = []; for (let i = 0; i < 9; i++) nails.push(RGG.cyl(0.003 * k, 0.003 * k, 0.05 * k, RGV((i % 3 - 1) * 0.03 * k, J[0].y + 0.05 * k + (i % 2) * 0.01 * k, hip.cz + hip.rz + 0.06 * k + (Math.floor(i / 3) - 1) * 0.02 * k), [0.1 * (i % 3), 0, 0.2 * (i % 2)], 4));
  rgAddRigid(c, 0, RGG.merge(nails), steel, 'Nails');
});
rgDefine('kettlehat', 'Steel kettle-hat helmet', (c, S) => {
  const h = c.head, k = c.k, w = (h.x1 - h.x0) / 2, steel = rgMat({ tex: rgTex('rust', '#8a9096', '#555'), r: 0.5, m: 0.8, double: true, name: 'KettleHat' });
  const prof = [[0.001, 0.16 * k], [w * 0.55, 0.155 * k], [w * 0.95, 0.12 * k], [w * 1.1, 0.07 * k], [w * 1.2, 0.035 * k], [w * 1.55, 0.02 * k], [w * 1.95, -0.005 * k], [w * 2.0, -0.012 * k], [w * 1.9, -0.012 * k], [w * 1.5, 0.005 * k], [w * 1.12, 0.02 * k], [w * 1.0, 0.07 * k], [w * 0.9, 0.0]];
  rgAddRigid(c, 4, RGG.lathe(prof, RGV(h.cx, h.y1 - 0.095 * k, h.cz - 0.01 * k), [0, 0, 0], RGV(1, 1, 1.1), 26), steel, 'KettleHat');
  rgAddRigid(c, 4, RGG.tor(w * 1.1, 0.007 * k, RGV(h.cx, h.y1 - 0.07 * k, h.cz - 0.01 * k), [Math.PI / 2, 0, 0], RGV(1, 1.1, 1), 24), rgMat({ c: '#2a2a2a', r: 0.5, m: 0.5 }), 'KettleRim');
});
rgDefine('bptube', 'Blueprint tube slung on the back', (c, S) => {
  const J = c.J, k = c.k, back = c.slice(J[3].y - 0.2 * k), tube = rgMat({ c: '#d9d2bc', r: 0.55, name: 'BlueprintTube' }), cap = rgMat({ c: '#2a2a30', r: 0.5, name: 'TubeCaps' }), strap = rgMat({ tex: rgTex('leather', '#2a2a2e', '#000'), r: 0.7, skin: true, double: true, name: 'TubeStrap' });
  const z = back.cz - back.rz - 0.06 * k, bone = c.domAt(0, J[3].y - 0.2 * k, back.cz - back.rz), rot = [0, 0, 0.62];
  const cen = RGV(0.0, J[3].y - 0.22 * k, z);
  rgAddRigid(c, bone, RGG.merge([RGG.cyl(0.04 * k, 0.04 * k, 0.74 * k, cen, rot, 14)]), tube, 'Tube');
  rgAddRigid(c, bone, RGG.merge([RGG.cyl(0.044 * k, 0.044 * k, 0.03 * k, cen.clone().add(RGV(-Math.sin(0.62) * 0.37 * k, Math.cos(0.62) * 0.37 * k, 0)), rot, 14), RGG.cyl(0.044 * k, 0.044 * k, 0.03 * k, cen.clone().add(RGV(Math.sin(0.62) * 0.37 * k, -Math.cos(0.62) * 0.37 * k, 0)), rot, 14)]), cap, 'TubeCaps');
  const sc = c.slice(J[3].y - 0.15 * k), p0 = RGV(-sc.rx * 0.75, J[3].y - 0.02 * k, sc.cz + 0.0), p1 = RGV(0.0, J[3].y - 0.2 * k, sc.cz + sc.rz + 0.02 * k), p2 = RGV(sc.rx * 0.85, J[0].y + 0.15 * k, sc.cz + 0.0);
  rgAddSkinned(c, RGG.tube([p0, p0.clone().lerp(p1, 0.5), p1, p1.clone().lerp(p2, 0.5), p2], [0.02 * k, 0.006 * k], 4), strap, 'TubeSling');
});

/* --- Cooking-pot helmet, burlap wraps and a sharpened rebar pipe --- */
rgDefine('pothelm', 'Dented cooking-pot helmet', (c, S) => {
  const h = c.head, k = c.k, w = (h.x1 - h.x0) / 2, pot = rgMat({ tex: rgTex('rust', '#7e8488', '#3a3a3a'), r: 0.5, m: 0.8, double: true, name: 'CookingPot' });
  const g = RGG.lathe([[0.001, 0.0], [w * 1.06, 0.0], [w * 1.12, 0.06 * k], [w * 1.14, 0.11 * k], [w * 1.0, 0.15 * k], [w * 0.5, 0.17 * k], [0.001, 0.175 * k]], RGV(h.cx, h.y1 - 0.095 * k, h.cz - 0.01 * k), [0, 0, 0.1], RGV(1, 1, 1.12), 22);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), d = (rgHash(Math.round(x * 90), Math.round(y * 90 + z * 40)) - 0.5) * 0.012 * k; P.setXYZ(i, x + (x - h.cx) * d * 2, y, z + (z - h.cz) * d * 2); }
  g.computeVertexNormals();
  rgAddRigid(c, 4, g, pot, 'PotHelmet');
  rgAddRigid(c, 4, RGG.merge([RGG.box(0.1 * k, 0.025 * k, 0.03 * k, RGV(h.cx + w * 1.35, h.y1 - 0.02 * k, h.cz), [0, 0, 0.1]), RGG.box(0.06 * k, 0.025 * k, 0.03 * k, RGV(h.cx - w * 1.2, h.y1 - 0.02 * k, h.cz))]), rgMat({ c: '#2b2b2b', r: 0.6, m: 0.7 }), 'PotHandles');
  rgAddRigid(c, 4, RGG.tor(w * 1.0, 0.008 * k, RGV(h.cx, h.y0 + 0.03 * k, h.cz), [Math.PI / 2, 0, 0], RGV(1, 1.1, 1), 18), rgMat({ c: '#3a3024', r: 0.9 }), 'PotStrap');
});
rgDefine('burlap', 'Burlap wraps', (c, S) => {
  const J = c.J, k = c.k, mat = rgMat({ tex: rgTex('burlap', '#8a7650', '#3a2e1a'), r: 0.95, skin: true, double: true, name: 'Burlap' });
  for (const [sd, sx, cl, u, f, h, th, sh, ft] of rgSides) {
    rgAddSkinned(c, rgScaleUV(rgLimb(c, f, h, 0.05, 0.95, 0.016, null, '', 12, 0.1), 2, 2), mat, 'ForearmWrap_' + sd);
    rgAddSkinned(c, rgScaleUV(rgLimb(c, sh, ft, 0.12, 0.92, 0.02, null, '', 12, 0.1), 2, 2), mat, 'ShinWrap_' + sd);
    rgAddSkinned(c, rgScaleUV(rgLimb(c, u, f, 0.5, 0.95, 0.025, null, '', 12, 0.12), 2, 2), mat, 'ArmRag_' + sd);
  }
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.12 * k, bottom: J[0].y - 0.05 * k, margin: 0.04, rows: 6, seg: 36, hemNoise: 0.06, slits: 4, uvu: 3, uvv: 1 }), mat, 'BurlapSash');
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.04 * k, bottom: J[3].y - 0.25 * k, arcs: [[0, Math.PI * 2]], margin: 0.045, rows: 8, seg: 36, hemNoise: 0.08, slits: 3, seed: 5, uvu: 3, uvv: 1 }), mat, 'BurlapShoulder');
});
rgDefine('rebar', 'Sharpened rebar pipe (right hand)', (c, S) => {
  const k = c.k, rust = rgMat({ tex: rgTex('rust', '#6a4a32', '#2a2a2a'), r: 0.85, m: 0.6, name: 'Rebar' });
  const ribs = [RGG.cyl(0.016 * k, 0.016 * k, 0.9 * k, RGV(0, 0.15 * k, 0), [0, 0, 0], 8), RGG.cone(0.016 * k, 0.12 * k, RGV(0, 0.66 * k, 0), [0, 0, 0], 8)];
  for (let i = 0; i < 16; i++) ribs.push(RGG.tor(0.017 * k, 0.003 * k, RGV(0, -0.28 * k + i * 0.05 * k, 0), [Math.PI / 2, 0, 0], RGV(1, 1, 1), 8, 4));
  rgHold(c, 'R', RGG.merge(ribs), rust, 'Rebar', [0.9, 0, 0.15], [0, 0, 0]);
});

/* --- Spiked leather jacket studs, iron breastplate, war paint, rigged crossbow --- */
rgDefine('spikes', 'Jacket spikes and studs', (c, S) => {
  const J = c.J, k = c.k, steel = rgMat({ c: '#8a8d92', r: 0.35, m: 0.9, name: 'JacketSpikes' }), ch = c.slice(J[3].y - 0.1 * k);
  for (const [sd, sx, cl, u] of rgSides) {
    const so = J[u].clone().add(RGV(sx * 0.0, 0.065 * k, 0)), list = [];
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28; list.push([so.clone().add(RGV(Math.cos(a) * 0.045 * k, 0.015 * k, Math.sin(a) * 0.045 * k)), RGV(sx * 0.25 + Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4)]); }
    rgSpikes(list, u, c, steel, 'ShoulderSpikes_' + sd, 0.075, 0.012);
    const lst = []; for (let i = 0; i < 3; i++) lst.push([J[7 + (sd === 'R' ? 4 : 0)].clone().lerp(J[6 + (sd === 'R' ? 4 : 0)], 0.2 + i * 0.15).add(RGV(0, 0.05 * k, 0)), RGV(0, 1, 0.2)]);
    rgSpikes(lst, 7 + (sd === 'R' ? 4 : 0), c, steel, 'ForearmSpikes_' + sd, 0.05, 0.009);
  }
  const col = []; for (let i = 0; i < 6; i++) { const a = (i - 2.5) * 0.45; col.push([RGV(Math.sin(a) * 0.075 * k, J[3].y + 0.012 * k, ch.cz + Math.cos(a) * 0.065 * k - 0.02 * k), RGV(Math.sin(a), 1.2, Math.cos(a))]); }
  rgSpikes(col, c.domAt(0, J[3].y, ch.cz), c, steel, 'CollarSpikes', 0.045, 0.008);
});
rgDefine('breastplate', 'Iron breastplate', (c, S) => {
  const J = c.J, k = c.k, p = rgParam(S, 'breastplate', { color: '#5f6368' });
  const iron = rgMat({ tex: rgTex('rust', p.color, '#2a2a2a'), r: 0.45, m: 0.85, double: true, skin: true, name: 'IronBreastplate' });
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.08 * k, bottom: J[0].y + 0.12 * k, arcs: [[0, 1.15], [Math.PI * 2 - 1.15, Math.PI * 2]], margin: 0.03, rows: 14, seg: 44, uvu: 2, uvv: 2 }), iron, 'Breastplate');
  rgAddSkinned(c, rgSheet(c, { top: J[3].y - 0.08 * k, bottom: J[0].y + 0.12 * k, arcs: [[Math.PI - 0.9, Math.PI + 0.9]], margin: 0.03, rows: 14, seg: 44, uvu: 2, uvv: 2 }), iron, 'Backplate');
  const f = c.slice(J[3].y - 0.2 * k); rgAddRigid(c, c.domAt(0, J[3].y - 0.2 * k, f.cz + f.rz), RGG.box(0.012 * k, 0.32 * k, 0.012 * k, RGV(0, J[3].y - 0.22 * k, f.cz + f.rz + 0.036 * k)), rgMat({ c: '#40434a', r: 0.4, m: 0.9 }), 'PlateRidge');
});
rgDefine('warpaint', 'Red war-paint across the eyes', (c, S) => {
  const h = c.head, k = c.k, red = rgMat({ c: '#a3161c', r: 0.7, double: true, name: 'WarPaint' });
  const sph = new THREE.SphereGeometry(1, 28, 8, Math.PI / 2 - 1.05, 2.1, Math.PI * 0.445, Math.PI * 0.09);
  rgAddRigid(c, 4, RGG.prep(sph, RGV(h.cx, h.cy + (h.y1 - h.y0) * 0.1, h.cz - 0.012 * k), [0, 0, 0], RGV((h.x1 - h.x0) / 2 * 1.015, (h.y1 - h.y0) / 2 * 1.03, (h.z1 - h.z0) / 2 * 1.0)), red, 'WarPaint');
});
rgDefine('crossbow', 'Rigged crossbow with oil-soaked rags (right hand)', (c, S) => {
  const k = c.k, wood = rgMat({ c: '#5a3d26', r: 0.85, name: 'CrossbowStock' }), iron = rgMat({ c: '#3b3d41', r: 0.5, m: 0.8, name: 'CrossbowIron' }), rag = rgMat({ c: '#3a3028', r: 1, name: 'OilRags' }), ember = rgMat({ c: '#ff7a1a', glow: '#ff5a00', gi: 2.2, name: 'RagEmber' }), str = rgMat({ c: '#d8d0b8', r: 0.9, name: 'BowString' });
  const stock = [RGG.box(0.045 * k, 0.62 * k, 0.07 * k, RGV(0, 0.18 * k, 0)), RGG.box(0.05 * k, 0.12 * k, 0.1 * k, RGV(0, -0.18 * k, -0.01 * k))];
  rgHold(c, 'R', RGG.merge(stock), wood, 'Crossbow', [1.25, 0.0, 0.0], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1];
  const limb = (s) => RGG.box(0.3 * k, 0.025 * k, 0.03 * k, RGV(s * 0.16 * k, 0.44 * k + 0.0, 0), [0, 0, -s * 0.22]);
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge([limb(1), limb(-1), RGG.box(0.06 * k, 0.05 * k, 0.06 * k, RGV(0, 0.4 * k, 0))]), iron), { name: 'Gear_CrossbowProd', castShadow: true }), Object.assign(new THREE.Mesh(RGG.merge([RGG.cyl(0.002 * k, 0.002 * k, 0.33 * k, RGV(0.14 * k, 0.37 * k, 0), [0, 0, 1.2]), RGG.cyl(0.002 * k, 0.002 * k, 0.33 * k, RGV(-0.14 * k, 0.37 * k, 0), [0, 0, -1.2])]), str), { name: 'Gear_CrossbowString' }));
  const rags = []; for (let i = 0; i < 6; i++) rags.push(RGG.sph(0.02 * k, RGV((i % 3 - 1) * 0.012 * k, 0.5 * k + (i % 2) * 0.02 * k, 0.04 * k + Math.floor(i / 3) * 0.01 * k), RGV(1, 1.5, 1), 8, 6));
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge(rags), rag), { name: 'Gear_OilRags' }), Object.assign(new THREE.Mesh(RGG.merge([RGG.sph(0.015 * k, RGV(0, 0.545 * k, 0.045 * k), RGV(1, 1.6, 1), 8, 6)]), ember), { name: 'Gear_RagEmber' }));
});

/* --- Road-sign and chainmail armor, scarification, two-handed cleaver --- */
rgDefine('signarmor', 'Road-sign pauldrons and chainmail skirt', (c, S) => {
  const J = c.J, k = c.k, signs = [rgMat({ tex: rgTex('sign', '#d9b21a', '#1a1a1a'), r: 0.55, m: 0.5, name: 'SignYellow' }), rgMat({ tex: rgTex('sign', '#1f6b3a', '#eeeeee'), r: 0.55, m: 0.5, name: 'SignGreen' }), rgMat({ tex: rgTex('sign', '#a3201f', '#eeeeee'), r: 0.55, m: 0.5, name: 'SignRed' })];
  for (const [sd, sx, cl, u] of rgSides) {
    const so = J[u].clone().add(RGV(sx * 0.0, 0.055 * k, 0));
    for (let i = 0; i < 3; i++) rgAddRigid(c, u, RGG.box((0.2 - i * 0.015) * k, 0.012 * k, (0.17 - i * 0.01) * k, so.clone().add(RGV(sx * (0.02 + i * 0.045) * k, (0.02 - i * 0.026) * k, 0)), [0, 0, -sx * (0.25 + i * 0.35)]), signs[(i + (sd === 'L' ? 0 : 1)) % 3], 'SignPauldron_' + sd + i);
    rgAddRigid(c, u, RGG.cyl(0.012 * k, 0.012 * k, 0.014 * k, so.clone().add(RGV(sx * 0.04 * k, 0.04 * k, 0)), [0, 0, 0], 6), rgMat({ c: '#555', r: 0.5, m: 0.9 }), 'SignBolt_' + sd);
  }
  rgAddSkinned(c, rgSheet(c, { top: J[0].y + 0.08 * k, bottom: J[13].y - 0.18 * k, margin: 0.03, rows: 8, seg: 40, hemNoise: 0.02, uvu: 18, uvv: 6 }), rgMat({ tex: rgTex('chain', '#3a3b3e', '#8a9096'), r: 0.5, m: 0.85, double: true, skin: true, name: 'ChainSkirt' }), 'ChainSkirt');
  const hip = c.slice(J[0].y), plates = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, rx = hip.rx + 0.075 * k, rz = hip.rz + 0.075 * k; plates.push([hip.cx + Math.sin(a) * rx, J[0].y - 0.05 * k, hip.cz + Math.cos(a) * rz, a, i % 3]); }
  plates.forEach(([x, y, z, a, m], i) => rgAddRigid(c, 0, RGG.box(0.12 * k, 0.17 * k, 0.012 * k, RGV(x, y, z), [0.05, a, 0]), signs[m], 'SignTasset' + i));
  rgAddRigid(c, 0, RGG.tor(hip.rx + 0.06 * k, 0.014 * k, RGV(hip.cx, J[0].y + 0.04 * k, hip.cz), [Math.PI / 2, 0, 0], RGV(1, (hip.rz + 0.06 * k) / (hip.rx + 0.06 * k), 1), 28), rgMat({ c: '#2a2a2a', r: 0.6, m: 0.8 }), 'SignBelt');
});
rgDefine('scars', 'Heavy scarification', (c, S) => {
  const J = c.J, k = c.k, scar = rgMat({ c: '#b87468', r: 0.55, name: 'Scar', skin: true, double: true }), dark = rgMat({ c: '#7a3a34', r: 0.6, name: 'ScarDark', skin: true, double: true });
  const lines = [
    [[-0.13, 1.40], [-0.05, 1.32], [0.04, 1.24], [0.11, 1.15]], [[0.13, 1.40], [0.05, 1.32], [-0.04, 1.24], [-0.11, 1.15]],
    [[-0.12, 1.30], [-0.03, 1.28], [0.06, 1.29], [0.13, 1.31]], [[-0.1, 1.18], [0.0, 1.16], [0.1, 1.18]], [[0.0, 1.38], [0.0, 1.30], [0.0, 1.2], [0.0, 1.08]],
    [[-0.09, 1.08], [-0.04, 1.02], [0.04, 1.0], [0.09, 1.05]], [[-0.15, 1.34], [-0.17, 1.26], [-0.16, 1.18]], [[0.15, 1.34], [0.17, 1.26], [0.16, 1.18]]
  ];
  const sc = k, mk = (L, mat, name, w) => { const pts = L.map(([x, y]) => { const yy = y * sc, z = c.frontZ(x * sc, yy); return RGV(x * sc, yy, (z > -8 ? z : 0.1 * k) + 0.002 * k); }); rgAddSkinned(c, RGG.tube(pts, [w * k, w * 0.35 * k], 5), mat, name); };
  lines.forEach((L, i) => mk(L, i % 3 === 1 ? dark : scar, 'Scar' + i, 0.0048));
  for (let i = 0; i < 6; i++) mk([[-0.1 + i * 0.04, 1.25 - i * 0.003 + 0.04], [-0.1 + i * 0.04 + 0.012, 1.25 - i * 0.003 - 0.04]], scar, 'ScarTick' + i, 0.0035);
});
rgDefine('cleaver', 'Two-handed iron cleaver (right hand)', (c, S) => {
  const k = c.k, iron = rgMat({ tex: rgTex('rust', '#5a5d62', '#222'), r: 0.5, m: 0.85, name: 'CleaverBlade' }), wrap = rgMat({ tex: rgTex('leather', '#2a2018', '#000'), r: 0.9, name: 'CleaverGrip' });
  const blade = [RGG.box(0.025 * k, 0.62 * k, 0.28 * k, RGV(0, 0.58 * k, 0.12 * k)), RGG.box(0.012 * k, 0.62 * k, 0.04 * k, RGV(0, 0.58 * k, -0.04 * k))];
  rgHold(c, 'R', RGG.merge([RGG.cyl(0.022 * k, 0.026 * k, 0.5 * k, RGV(0, 0.04 * k, 0), [0, 0, 0], 8), RGG.box(0.04 * k, 0.04 * k, 0.07 * k, RGV(0, 0.3 * k, 0))]), wrap, 'CleaverHandle', [0.5, 0, 0.1], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1]; hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge(blade), iron), { name: 'Gear_CleaverBlade', castShadow: true }));
});

/* --- Bone mask, rusted short sword with dark magic, glowing crystal staff, recurve bow --- */
rgDefine('bonemask', 'Bone mask over the lower face', (c, S) => {
  const h = c.head, k = c.k, bone = rgMat({ c: '#d9d0b8', r: 0.75, double: true, name: 'BoneMask' }), dark = rgMat({ c: '#1a1612', r: 0.9, name: 'BoneTeeth' });
  const rx = (h.x1 - h.x0) / 2 * 1.07, ry = (h.y1 - h.y0) / 2 * 1.04, rz = (h.z1 - h.z0) / 2 * 1.07, cy = h.cy;
  rgAddRigid(c, 4, RGG.prep(new THREE.SphereGeometry(1, 26, 14, Math.PI / 2 - 1.15, 2.3, Math.PI * 0.5, Math.PI * 0.4), RGV(h.cx, cy - (h.y1 - h.y0) * 0.02, h.cz - 0.008 * k), [0, 0, 0], RGV(rx, ry, rz)), bone, 'BoneMask');
  const ty = h.y0 + (h.y1 - h.y0) * 0.255, teeth = []; for (let i = -4; i <= 4; i++) teeth.push(RGG.box(0.009 * k, 0.026 * k, 0.006 * k, RGV(i * 0.0105 * k, ty, h.z1 + 0.003 * k - Math.abs(i) * 0.006 * k), [0, -i * 0.12, 0]));
  rgAddRigid(c, 4, RGG.merge(teeth), dark, 'MaskTeeth');
  rgAddRigid(c, 4, RGG.merge([RGG.box(0.004 * k, 0.07 * k, 0.005 * k, RGV(0.025 * k, h.y0 + (h.y1 - h.y0) * 0.42, h.z1 + 0.008 * k), [0, 0, 0.3]), RGG.box(0.004 * k, 0.05 * k, 0.005 * k, RGV(-0.03 * k, h.y0 + (h.y1 - h.y0) * 0.4, h.z1 + 0.006 * k), [0, 0, -0.4])]), dark, 'MaskCracks');
});
rgDefine('rustsword', 'Rusted short sword dripping dark magic (right hand)', (c, S) => {
  const k = c.k, rust = rgMat({ tex: rgTex('rust', '#7a5a42', '#2a2a2a'), r: 0.8, m: 0.7, double: true, name: 'RustedBlade' }), grip = rgMat({ c: '#2a1c12', r: 0.9, name: 'SwordGrip' }), drip = rgMat({ c: '#4a1a9a', glow: '#8a2cff', gi: 2.2, name: 'DarkMagic' });
  rgHold(c, 'R', RGG.merge([RGG.cyl(0.016 * k, 0.018 * k, 0.15 * k, RGV(0, 0.0, 0), [0, 0, 0], 8), RGG.sph(0.025 * k, RGV(0, -0.085 * k, 0), RGV(1, 1, 1), 8, 6), RGG.box(0.14 * k, 0.02 * k, 0.03 * k, RGV(0, 0.085 * k, 0))]), grip, 'SwordGrip', [0.5, 0, 0.1], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1];
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge([RGG.box(0.05 * k, 0.6 * k, 0.012 * k, RGV(0, 0.4 * k, 0)), RGG.cone(0.025 * k, 0.08 * k, RGV(0, 0.74 * k, 0), [0, 0, Math.PI], 4)]), rust), { name: 'Gear_SwordBlade', castShadow: true }));
  const dr = []; for (let i = 0; i < 7; i++) dr.push(RGG.sph(0.011 * k, RGV((i % 2 - 0.5) * 0.02 * k, (0.2 + i * 0.075) * k, 0.012 * k), RGV(0.8, 1.7 + (i % 3) * 0.5, 0.8), 8, 6));
  dr.push(RGG.sph(0.012 * k, RGV(0.02 * k, 0.1 * k, 0.012 * k), RGV(1, 2.6, 1), 8, 6), RGG.sph(0.011 * k, RGV(0.0, -0.05 * k, 0.04 * k), RGV(1, 1.4, 1), 8, 6));
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge(dr), drip), { name: 'Gear_DarkMagicDrips' }));
});
rgDefine('staff', 'Gnarled staff with glowing purple crystal (right hand)', (c, S) => {
  const k = c.k, wood = rgMat({ c: '#3a2a1c', r: 0.9, name: 'StaffWood' }), cr = rgMat({ c: '#7a2cff', glow: '#b06cff', gi: 3, alpha: 0.9, r: 0.1, name: 'StaffCrystal' });
  const mk = (ph, r) => { const pts = []; for (let i = 0; i <= 20; i++) { const t = i / 20; pts.push(RGV(Math.sin(t * 9 + ph) * 0.016 * k, (-0.6 + t * 1.75) * k, Math.cos(t * 9 + ph) * 0.016 * k)); } return RGG.tube(pts, r * k, 6); };
  const parts = [mk(0, 0.014), mk(3.1, 0.012)];
  for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28; parts.push(RGG.cone(0.012 * k, 0.16 * k, RGV(Math.cos(a) * 0.035 * k, 1.2 * k, Math.sin(a) * 0.035 * k), [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4], 5)); }
  parts.push(RGG.sph(0.02 * k, RGV(0.0, 0.2 * k, 0.025 * k), RGV(1, 0.7, 1), 8, 6));
  rgHold(c, 'R', RGG.merge(parts), wood, 'Staff', [0.2, 0, 0.0], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1], shards = [RGG.cone(0.04 * k, 0.2 * k, RGV(0, 1.3 * k, 0), [0, 0, 0], 6), RGG.cone(0.022 * k, 0.12 * k, RGV(0.04 * k, 1.24 * k, 0.01 * k), [0, 0, -0.5], 5), RGG.cone(0.02 * k, 0.1 * k, RGV(-0.035 * k, 1.23 * k, -0.01 * k), [0, 0, 0.55], 5), RGG.cone(0.04 * k, 0.07 * k, RGV(0, 1.19 * k, 0), [0, 0, Math.PI], 6)];
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.merge(shards), cr), { name: 'Gear_StaffCrystal' }));
});
rgDefine('recurve', 'Recurve bow (left hand)', (c, S) => {
  const k = c.k, wood = rgMat({ c: '#6a4a2a', r: 0.6, name: 'BowLimbs' }), str = rgMat({ c: '#e8e0c8', r: 0.9, name: 'BowString' });
  const pts = []; for (let i = 0; i <= 24; i++) { const t = i / 24 * 2 - 1, y = t * 0.62 * k, x = -(0.16 * (1 - t * t) - (Math.abs(t) > 0.7 ? -(Math.abs(t) - 0.7) * 0.33 : 0)) * k; pts.push(RGV(0, y, -x * 0.0 + x * -1)); }
  const tp = pts.map(p => RGV(p.x, p.y, p.z));
  rgHold(c, 'L', RGG.tube(tp, [0.014 * k, 0.01 * k].length ? tp.map((_, i) => [0.018 * k * (1 - Math.abs(i / 12 - 1) * 0.5), 0.012 * k]) : 0.012 * k, 6), wood, 'RecurveBow', [0.1, 0.0, 0.0], [0, 0, 0]);
  const hh = RG.held[RG.held.length - 1];
  hh.holder.add(Object.assign(new THREE.Mesh(RGG.tube([tp[0].clone(), tp[tp.length - 1].clone()], 0.003 * k, 4), str), { name: 'Gear_BowString' }));
});

/* =====================================================================
   BUILD
   ===================================================================== */
function buildRosterGear() {
  RG.held.length = 0;
  const on = RG.ids.filter(id => state['g_' + id] === 'on');
  if (!on.length) return;
  const c = rgContext();
  for (const id of on) { try { RG.build[id](c, state); } catch (e) { console.error('roster gear ' + id, e); window.RGERR = (window.RGERR || []).concat(id + ': ' + e.message); } }
}
function rgWardrobe(S_) { return RG.ids.map(id => [RG.labels[id], S_('g_' + id, 'Style', [['none', 'Off'], ['on', 'On']])]); }
