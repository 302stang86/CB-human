/* =====================================================================
   FACE EXPRESSIONS
   Builds morph targets (blend shapes) for the head: jaw open, smile, frown,
   wide mouth, pucker, brows, blinks and wide eyes. They are computed from
   the final head shape, so they follow every face slider and body type.
   Skin, eyebrows, teeth and tongue all carry the same targets, and they
   are written into the exported GLB as named blend shapes.
   ===================================================================== */
const FACE_EXPR = [
  ['JawOpen', 'Jaw open'], ['MouthSmile', 'Smile'], ['MouthFrown', 'Frown'], ['MouthWide', 'Mouth wide'], ['MouthPucker', 'Pucker'],
  ['BrowUp', 'Brows up'], ['BrowDown', 'Brows down'], ['BrowAngry', 'Brows angry'],
  ['BlinkLeft', 'Blink left eye'], ['BlinkRight', 'Blink right eye'], ['EyesWide', 'Eyes wide']
];
/* quick looks: blend shape name -> amount (0 to 1) */
const FACE_PRESETS = {
  Neutral: {},
  Talking: { JawOpen: 0.32, MouthWide: 0.1, BrowUp: 0.1 },
  Laughing: { JawOpen: 0.62, MouthSmile: 1, MouthWide: 0.35, BrowUp: 0.25, BlinkLeft: 0.55, BlinkRight: 0.55 },
  Panic: { JawOpen: 0.55, MouthWide: 0.45, MouthFrown: 0.25, BrowUp: 1, EyesWide: 1 },
  Angry: { JawOpen: 0.12, MouthFrown: 0.6, BrowAngry: 1, BrowDown: 0.3 },
  Sad: { MouthFrown: 0.8, BrowUp: 0.35, BrowAngry: 0.45 },
  Surprised: { JawOpen: 0.45, BrowUp: 1, EyesWide: 0.8, MouthPucker: 0.2 }
};
const FACE_JAW_MAX = 0.5; /* radians of jaw rotation at JawOpen = 1 */
const _fs = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/* landmarks of this head, read from the final body positions (values in base units: 1 = about 1 decimetre) */
function faceLandmarks(res) {
  const k = res.B.scale, P = res.pos, FD = window.FACE_DATA;
  const y0 = (P[FD.rimUp * 3 + 1] + P[FD.rimLo * 3 + 1]) / 2, zf = P[FD.rimUp * 3 + 2], xc = Math.abs(P[FD.corner[0] * 3]) / k;
  const eg = res.parts[1].geo.attributes.position.array; const E = { l: [0, 0, 0, 0], r: [0, 0, 0, 0] };
  for (let i = 0; i < eg.length; i += 3) { const s = eg[i] >= 0 ? E.l : E.r; s[0] += eg[i]; s[1] += eg[i + 1]; s[2] += eg[i + 2]; s[3]++; }
  const eye = s => ({ x: s[0] / s[3] / k, y: (s[1] / s[3] - y0) / k, z: (s[2] / s[3] - zf) / k });
  return { k, y0, zf, xc, eyeL: eye(E.l), eyeR: eye(E.r) };
}
/* displacement (in base units) of a point for each target. X,Y,Z are relative to the mouth seam; lower: 1 for lower lip and jaw, 0 for upper, or undefined to decide by height */
function faceDeltas(L, X, Y, Z, lower, out) {
  out.fill(0);
  const ax = Math.abs(X), sg = X >= 0 ? 1 : -1, xc = L.xc;
  /* jaw: rotate the lower face about a hinge near the ears */
  if (lower === undefined) lower = Y < 0 ? 1 : 0;
  const rigid = lower === -1; if (rigid) lower = 0;
  const b = _fs(xc * 0.85, xc * 1.25, ax), sm = _fs(0.15, -0.25, Y);
  let w = (1 - b) * lower + b * sm;
  w *= 1 - _fs(0.45, 0.85, ax); w *= _fs(-1.0, -0.6, Z); w *= _fs(-1.0, -0.45, Y);
  if (rigid) w = 0;
  if (w > 0) {
    const th = FACE_JAW_MAX, hy = 0.3, hz = -0.8, dy = Y - hy, dz = Z - hz, c = Math.cos(th), s = Math.sin(th);
    out[0 * 3 + 1] = w * ((dy * c - dz * s + hy) - Y); out[0 * 3 + 2] = w * ((dz * c + dy * s + hz) - Z);
  }
  const front = _fs(-0.7, -0.25, Z);
  /* corners of the mouth */
  const g = Math.exp(-(((ax - xc) / 0.2) ** 2 + ((Y - 0.02) / 0.26) ** 2)) * front;
  const gc = Math.exp(-(((ax - 0.38) / 0.25) ** 2 + ((Y - 0.22) / 0.3) ** 2)) * _fs(-0.6, -0.2, Z);
  out[1 * 3] = sg * 0.035 * g; out[1 * 3 + 1] = 0.08 * g + 0.04 * gc; out[1 * 3 + 2] = 0.01 * g;       /* smile */
  out[2 * 3] = -sg * 0.012 * g; out[2 * 3 + 1] = -0.07 * g - 0.01 * gc;                                    /* frown */
  out[3 * 3] = sg * 0.075 * g; out[3 * 3 + 2] = -0.012 * g;                                                 /* wide */
  const gl = Math.exp(-((X / 0.36) ** 2 + (Y / 0.24) ** 2)) * _fs(-0.6, -0.2, Z);
  out[4 * 3] = -X * 0.36 * gl; out[4 * 3 + 2] = 0.075 * gl;                                                 /* pucker */
  /* brows */
  const bf = (ey) => {
    const e = ey, dx = ax - Math.abs(e.x), dy = Y - e.y, zf2 = _fs(e.z - 0.55, e.z - 0.12, Z);
    const gx = Math.exp(-((dx / 0.34) ** 2)), wy = (dy < 0.22 ? Math.exp(-(((dy - 0.22) / 0.14) ** 2)) : 1 - _fs(0.22, 0.52, dy)) * zf2;
    return { dx, dy, gx, wy, zf2 };
  };
  const eyeS = X >= 0 ? L.eyeL : L.eyeR, B = bf(eyeS);
  out[5 * 3 + 1] = 0.1 * B.gx * B.wy; out[5 * 3 + 2] = 0.01 * B.gx * B.wy;                                /* up */
  out[6 * 3 + 1] = -0.05 * B.gx * B.wy;                                                                     /* down */
  const gi = Math.exp(-(((ax - (Math.abs(eyeS.x) - 0.16)) / 0.16) ** 2)), go = Math.exp(-(((ax - (Math.abs(eyeS.x) + 0.16)) / 0.16) ** 2));
  out[7 * 3 + 1] = (-0.075 * gi + 0.03 * go) * B.wy; out[7 * 3] = -sg * 0.03 * gi * B.wy;                  /* angry */
  /* eyelids: close the opening onto a line just under the eye centre */
  const lid = (e, base) => {
    const dx = X - e.x, dy = Y - e.y, gx = 1 - _fs(0.115, 0.19, Math.abs(dx)), gz = _fs(e.z - 0.12, e.z + 0.02, Z);
    if (gx <= 0 || gz <= 0) return;
    const yc = e.y - 0.012, wu = dy >= -0.004 ? 1 - _fs(0.02, 0.12, dy) : 0, wl = dy < -0.004 ? 1 - _fs(0.04, 0.14, -dy) : 0;
    out[base * 3 + 1] = (wu + wl) * gx * gz * (yc - Y);
  };
  if (X >= 0) lid(L.eyeL, 8); else lid(L.eyeR, 9);
  const e2 = X >= 0 ? L.eyeL : L.eyeR, dx2 = X - e2.x, dy2 = Y - e2.y, gx2 = 1 - _fs(0.115, 0.19, Math.abs(dx2)), gz2 = _fs(e2.z - 0.12, e2.z + 0.02, Z);
  const wu2 = dy2 >= -0.004 ? 1 - _fs(0.02, 0.12, dy2) : 0, wl2 = dy2 < -0.004 ? 1 - _fs(0.04, 0.14, -dy2) : 0;
  out[10 * 3 + 1] = (0.034 * wu2 - 0.014 * wl2) * gx2 * gz2;
}

/* teeth and tongue, built in the same units, skinned to the head bone */
function faceMouthParts(L) {
  const k = L.k, pos = [], idx = [], mk = (name, kind, c) => ({ name, kind, c, pos: [], idx: [] });
  const upper = mk('Teeth', 'hard', '#efe7d6'), lower = mk('TeethLower', 'hard', '#efe7d6'), tongue = mk('Tongue', 'hard', '#a8434f');
  const box = (part, cx, cy, cz, w, h, d, ax, az) => { /* rounded-ish tooth: tapered box */
    const i0 = part.pos.length / 3, hw = w / 2, hh = h / 2, hd = d / 2;
    const V = [[-hw, -hh, -hd], [hw, -hh, -hd], [hw * 0.82, hh, -hd * 0.9], [-hw * 0.82, hh, -hd * 0.9], [-hw, -hh, hd], [hw, -hh, hd], [hw * 0.82, hh, hd * 0.9], [-hw * 0.82, hh, hd * 0.9]];
    const ca = Math.cos(ax), sa = Math.sin(ax);
    V.forEach(([x, y, z]) => { const yy = y * Math.cos(az) - z * Math.sin(az), zz = y * Math.sin(az) + z * Math.cos(az); const rx = x * ca + zz * sa, rz = -x * sa + zz * ca; part.pos.push((cx + rx) * k, (cy + yy) * k + L.y0, (cz + rz) * k + L.zf); });
    [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [3, 2, 6, 7], [4, 5, 1, 0]].forEach(([a, b, c, d]) => part.idx.push(i0 + a, i0 + b, i0 + c, i0 + a, i0 + c, i0 + d));
  };
  const W = [0.085, 0.065, 0.07, 0.07, 0.075], Hu = [0.1, 0.085, 0.09, 0.07, 0.065], Hl = [0.075, 0.075, 0.085, 0.07, 0.065];
  for (let side = -1; side <= 1; side += 2) {
    let xx = 0;
    for (let i = 0; i < W.length; i++) {
      const cx = side * (xx + W[i] / 2); xx += W[i];
      const ang = Math.atan2(cx, 1.4) * 0.9, zc = -0.06 - 0.1 * (cx / 0.22) ** 2 - 0.012 * (cx / 0.22) ** 2;
      box(upper, cx, -0.04 + Hu[i] / 2, zc, W[i] * 0.94, Hu[i], 0.04, ang, 0);
      box(lower, cx, 0.006 - Hl[i] / 2, zc - 0.002, W[i] * 0.92, Hl[i], 0.036, ang, 0);
    }
  }
  /* tongue: a flattened, rounded slab in the floor of the mouth */
  const nu = 14, nv = 10, ti = tongue; ti.pos = []; ti.idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu * 2 - 1, v = j / nv, r = 0.5 * Math.sqrt(Math.max(0, 1 - u * u)) ** 0.8, x = u * 0.19 * (1 - 0.25 * v), z = -0.12 - v * 0.52, top = -0.05 - 0.03 * Math.sin(v * Math.PI) + 0.02 * u * u;
    ti.pos.push(x * k, (top - 0.0 * r) * k + L.y0, z * k + L.zf);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ti.idx.push(a, c, b, b, c, d); }
  const sink = [], base = ti.pos.length / 3; /* underside so it is closed */
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = j * (nu + 1) + i; ti.pos.push(ti.pos[a * 3], ti.pos[a * 3 + 1] - 0.07 * k, ti.pos[a * 3 + 2]); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; ti.idx.push(a, b, c, b, d, c); }
  return [upper, lower, tongue];
}

/* adds the morph targets and the dark mouth interior to the head parts of a body */
function faceBuild(S, res) {
  if (!window.FACE_DATA) return;
  const FD = window.FACE_DATA, L = faceLandmarks(res), NB = MH.hdr.nBody, k = L.k;
  const flag = new Uint8Array(NB); for (let i = 0; i < FD.zone.length; i += 2) flag[FD.zone[i]] = FD.zone[i + 1];
  const names = FACE_EXPR.map(e => e[0]), nT = names.length, out = new Float32Array(nT * 3);
  const addMorph = (geo, lowerOf) => {
    const n = geo.attributes.position.count, P = geo.attributes.position.array, M = names.map(() => new Float32Array(n * 3));
    for (let v = 0; v < n; v++) {
      const X = P[v * 3] / k, Y = (P[v * 3 + 1] - L.y0) / k, Z = (P[v * 3 + 2] - L.zf) / k;
      faceDeltas(L, X, Y, Z, lowerOf ? lowerOf(v) : undefined, out);
      for (let t = 0; t < nT; t++) { const m = M[t]; m[v * 3] = out[t * 3] * k; m[v * 3 + 1] = out[t * 3 + 1] * k; m[v * 3 + 2] = out[t * 3 + 2] * k; }
    }
    geo.morphAttributes.position = M.map((a, t) => { const at = new THREE.BufferAttribute(a, 3); at.name = names[t]; return at; });
    geo.morphTargetsRelative = true;
  };
  const skin = res.parts[0];
  /* dark mouth interior flag, read by the preview shader and baked into vertex colour on export */
  const mouth = new Float32Array(NB); for (let v = 0; v < NB; v++) mouth[v] = flag[v] & 2 ? 1 : 0;
  skin.geo.setAttribute('aMouth', new THREE.BufferAttribute(mouth, 1));
  addMorph(skin.geo, v => (v < NB && flag[v] ? (flag[v] & 1) : undefined));
  skin.morph = true;
  res.parts.forEach(p => { if (p.name === 'Brows') { addMorph(p.geo); p.morph = true; } });
  /* teeth and tongue (the lower ones follow the jaw because their positions are below the seam) */
  faceMouthParts(L).forEach(m => {
    const g = new THREE.BufferGeometry(), n = m.pos.length / 3;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setIndex(m.idx); g.computeVertexNormals();
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4).map((_, i) => i % 4 === 0 ? 4 : 0), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4));
    const isLow = m.name !== 'Teeth';
    addMorph(g, isLow ? () => 1 : () => -1);
    res.parts.push({ geo: g, name: m.name, kind: m.kind, c: m.c, morph: true, double: true });
  });
  res.face = { names, L };
}
