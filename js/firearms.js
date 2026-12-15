/* =====================================================================
   FIREARMS
   Original models made for looks only: no brands, no logos, no working parts.
   Every model is in metres with the barrel along +Z, up along +Y and the
   shooter's left along +X. The origin is the middle of the rear grip, so a
   hand, holster or sling can place any of them the same way.
   ===================================================================== */
const FIREARMS = {
  pistol:   { name: 'Pistol', front: [0.020, -0.016, 0.012], butt: -0.05, muzzle: 0.152, top: 0.07, bottom: -0.075, half: 0.018 },
  shotgun:  { name: 'Pump shotgun', front: [0, 0.040, 0.335], butt: -0.33, muzzle: 0.60, top: 0.125, bottom: -0.07, half: 0.030, slingRear: [0, 0.015, -0.29], slingFront: [0, 0.045, 0.50], backSide: 1 },
  carbine:  { name: 'Carbine rifle', front: [0, 0.067, 0.275], butt: -0.275, muzzle: 0.555, top: 0.175, bottom: -0.13, half: 0.030, slingRear: [0, 0.045, -0.235], slingFront: [0, 0.062, 0.385], backSide: 1 },
  scoped:   { name: 'Scoped rifle', front: [0, 0.039, 0.250], butt: -0.335, muzzle: 0.78, top: 0.195, bottom: -0.07, half: 0.034, slingRear: [0, 0.010, -0.30], slingFront: [0, 0.045, 0.385], backSide: -1 }
};
const LONG_GUNS = ['shotgun', 'carbine', 'scoped'];
const GUN_FINISHES = [['black', 'Black'], ['gray', 'Dark gray'], ['tan', 'Desert tan'], ['green', 'Olive green'], ['wood', 'Walnut wood']];
const GUN_FURNITURE = { black: '#222428', gray: '#4a4e54', tan: '#9a8360', green: '#4c5340', wood: '#5e3820' };

const Firearm = (() => {
  const cache = new Map();

  /* parts are collected by surface: metal, furniture (grips and stocks), glass */
  const builder = () => {
    const out = [];
    const add = (geo, tag) => { const g = geo.index ? geo.toNonIndexed() : geo; out.push({ pos: g.attributes.position.array, tag }); geo.dispose(); };
    /* side outline [z, y] pushed sideways to a width, with rounded edges */
    const plate = (tag, pts, width, o = {}) => {
      const bevel = Math.min(o.bevel ?? 0.002, width * 0.45), path = list => { const p = new THREE.Shape(); list.forEach(([z, y], i) => i ? p.lineTo(z, y) : p.moveTo(z, y)); p.closePath(); return p; };
      const shape = path(pts);
      for (const hole of o.holes || []) shape.holes.push(path(hole));
      const g = new THREE.ExtrudeGeometry(shape, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: o.round || 1, curveSegments: 6 });
      g.translate(0, 0, -width / 2 + bevel);
      g.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, o.x || 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
      add(g, tag);
    };
    const rod = (tag, r0, r1, z0, z1, x, y, seg = 18) => { const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, seg); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); add(g, tag); };
    const ring = (tag, rOut, rIn, z0, z1, x, y, seg = 20) => { const g = new THREE.LatheGeometry([[rIn, z0], [rOut, z0], [rOut, z1], [rIn, z1], [rIn, z0]].map(p => new THREE.Vector2(p[0], p[1])), seg); g.rotateX(Math.PI / 2); g.translate(x, y, 0); add(g, tag); };
    const box = (tag, w, h, l, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, l); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); add(g, tag); };
    const ball = (tag, r, x, y, z) => { const g = new THREE.SphereGeometry(r, 12, 8); g.translate(x, y, z); add(g, tag); };
    const upright = (tag, r, h, x, y, z, seg = 14) => { const g = new THREE.CylinderGeometry(r, r, h, seg); g.translate(x, y, z); add(g, tag); };
    const across = (tag, r, w, x, y, z, seg = 12) => { const g = new THREE.CylinderGeometry(r, r, w, seg); g.rotateZ(Math.PI / 2); g.translate(x, y, z); add(g, tag); };
    /* toothed accessory rail */
    const rail = (tag, z0, z1, y, w = 0.021) => { box(tag, w * 0.72, 0.004, z1 - z0, 0, y + 0.001, (z0 + z1) / 2); const n = Math.round((z1 - z0) / 0.0105); for (let i = 0; i < n; i++) box(tag, w, 0.0045, 0.0062, 0, y + 0.0048, z0 + (i + 0.5) * (z1 - z0) / n); };
    /* pistol grip shared by the long guns, with finger grooves and side texture */
    const grip = (tag) => {
      plate(tag, [[-0.026, 0.040], [0.022, 0.040], [0.020, 0.018], [0.0165, 0.006], [0.0145, -0.004], [0.0085, -0.018], [0.0085, -0.028], [0.001, -0.046], [-0.003, -0.066], [-0.046, -0.066], [-0.044, -0.050], [-0.036, -0.026], [-0.029, 0.002], [-0.034, 0.024]], 0.031, { bevel: 0.008, round: 3 });
      for (const s of [-1, 1]) for (let i = 0; i < 7; i++) box('dark', 0.0012, 0.0022, 0.022, s * 0.0155, 0.004 - i * 0.0085, -0.0115 - i * 0.0028);
    };
    const guard = (tag, z0, z1, y0, y1) => plate(tag, [[z0, y1], [z0 + 0.004, y0 + 0.006], [z0 + 0.012, y0], [z1 - 0.012, y0], [z1 - 0.002, y0 + 0.008], [z1, y1]], 0.011, { bevel: 0.0015, holes: [[[z0 + 0.005, y1 - 0.003], [z1 - 0.004, y1 - 0.003], [z1 - 0.006, y0 + 0.0095], [z1 - 0.0135, y0 + 0.0035], [z0 + 0.0135, y0 + 0.0035], [z0 + 0.0085, y0 + 0.0085]]] });
    const trigger = (z, y) => plate('metal', [[z - 0.002, y], [z + 0.005, y], [z + 0.0025, y - 0.010], [z + 0.0055, y - 0.020], [z + 0.002, y - 0.0205], [z - 0.0015, y - 0.010]], 0.006, { bevel: 0.001 });
    const bore = (r, y, z) => { const g = new THREE.CircleGeometry(r, 16); g.translate(0, y, z); add(g, 'hole'); };
    const screws = list => list.forEach(([x, y, z]) => { across('steel', 0.0026, 0.0016, x, y, z, 10); });
    return { out, plate, rod, ring, box, ball, upright, across, rail, grip, guard, trigger, bore, screws };
  };

  const MODELS = {
    pistol(b) {
      // slide
      b.plate('metal', [[-0.044, 0.044], [-0.046, 0.066], [-0.040, 0.0705], [0.138, 0.0705], [0.146, 0.065], [0.146, 0.044]], 0.0265, { bevel: 0.0035, round: 2 });
      for (const s of [-1, 1]) { for (let i = 0; i < 7; i++) b.box('dark', 0.001, 0.020, 0.0021, s * 0.0133, 0.0565, -0.037 + i * 0.0048, 0.16); for (let i = 0; i < 5; i++) b.box('dark', 0.001, 0.018, 0.0021, s * 0.0133, 0.0565, 0.112 + i * 0.0048, 0.16); }
      b.box('steel', 0.0012, 0.012, 0.034, -0.0130, 0.0625, 0.050); b.box('steel', 0.012, 0.0012, 0.034, -0.006, 0.0704, 0.050);
      b.rod('steel', 0.0072, 0.0072, 0.140, 0.1495, 0, 0.0575); b.bore(0.0047, 0.0575, 0.1497);
      b.rod('dark', 0.0035, 0.0035, 0.140, 0.1475, 0, 0.0468, 10);
      // sights
      b.plate('dark', [[0.126, 0.0700], [0.137, 0.0700], [0.134, 0.0755], [0.1285, 0.0755]], 0.0035, { bevel: 0.0005 });
      for (const s of [-1, 1]) b.box('dark', 0.0065, 0.0068, 0.009, s * 0.0062, 0.0728, -0.036); b.box('dark', 0.020, 0.003, 0.009, 0, 0.0708, -0.036);
      b.box('white', 0.0022, 0.0022, 0.0006, 0, 0.0742, 0.1282); for (const s of [-1, 1]) b.box('white', 0.0018, 0.0018, 0.0006, s * 0.0062, 0.0738, -0.0408);
      // frame and grip
      b.plate('furn', [[-0.040, 0.0445], [0.140, 0.0445], [0.140, 0.0315], [0.078, 0.0295], [0.070, 0.0255], [0.026, 0.0255], [0.0215, 0.014], [0.0185, 0.000], [0.0145, -0.012], [0.0115, -0.026], [0.0055, -0.044], [0.0015, -0.064], [-0.046, -0.064], [-0.0445, -0.052], [-0.037, -0.030], [-0.030, -0.006], [-0.0295, 0.014], [-0.036, 0.028], [-0.052, 0.0365], [-0.050, 0.0425]], 0.0275, { bevel: 0.0062, round: 3 });
      for (const s of [-1, 1]) for (let i = 0; i < 9; i++) b.box('dark', 0.0012, 0.0019, 0.026, s * 0.0138, 0.010 - i * 0.0070, -0.0085 - i * 0.0026);
      b.guard('furn', 0.022, 0.078, -0.004, 0.030); b.trigger(0.041, 0.0285);
      for (let i = 0; i < 3; i++) b.box('dark', 0.0245, 0.003, 0.004, 0, 0.0308, 0.094 + i * 0.013);
      b.plate('dark', [[-0.0475, -0.062], [0.0035, -0.062], [0.0065, -0.0715], [-0.048, -0.0735]], 0.0285, { bevel: 0.003, round: 2 });
      b.box('metal', 0.0025, 0.0045, 0.026, 0.0143, 0.0415, 0.012); b.across('metal', 0.0036, 0.0305, 0, 0.0185, 0.0185, 12); b.screws([[0.0138, 0.037, 0.060], [-0.0138, 0.037, 0.060]]);
    },

    carbine(b) {
      const ax = 0.094;
      // lower and upper receiver
      b.plate('metal', [[-0.030, 0.040], [-0.034, 0.066], [0.150, 0.076], [0.150, 0.036], [0.142, 0.020], [0.076, 0.020], [0.070, 0.040]], 0.0225, { bevel: 0.0025, round: 2 });
      b.plate('metal', [[-0.034, 0.066], [-0.034, 0.104], [-0.026, 0.1135], [0.158, 0.1135], [0.158, 0.074], [0.146, 0.072]], 0.0255, { bevel: 0.004, round: 2 });
      b.box('steel', 0.0012, 0.0135, 0.052, -0.0129, 0.0935, 0.070); b.box('dark', 0.0022, 0.0040, 0.056, -0.0132, 0.0845, 0.070); b.plate('metal', [[0.018, 0.088], [0.034, 0.088], [0.030, 0.103], [0.018, 0.1]], 0.006, { x: -0.0145, bevel: 0.001 });
      b.rod('metal', 0.0052, 0.0052, 0.004, 0.018, -0.0145, 0.094, 12); b.box('metal', 0.030, 0.0055, 0.011, 0, 0.1075, -0.036); b.box('dark', 0.040, 0.0045, 0.006, 0.004, 0.1075, -0.041);
      b.guard('metal', 0.018, 0.077, 0.010, 0.041); b.trigger(0.040, 0.040);
      b.screws([[0.0118, 0.060, 0.140], [-0.0118, 0.060, 0.140], [0.0118, 0.052, -0.018], [-0.0118, 0.052, -0.018]]); b.box('metal', 0.002, 0.0035, 0.018, 0.0125, 0.050, -0.002); b.upright('metal', 0.004, 0.003, -0.0115, 0.048, 0.082, 10); b.box('metal', 0.0024, 0.018, 0.008, 0.0120, 0.056, 0.084);
      b.grip('furn');
      // magazine: gently curved box
      const mag = (t, front) => [0.078 + (front ? 0.060 : 0) + 0.030 * t * t, 0.036 - 0.170 * t];
      const edge = front => Array.from({ length: 7 }, (_, i) => mag(i / 6, front));
      b.plate('poly', [...edge(true), ...edge(false).reverse()], 0.0215, { bevel: 0.003, round: 2 });
      for (const s of [-1, 1]) for (const f of [0.28, 0.5, 0.72]) b.plate('dark', [0.32, 0.46, 0.60, 0.74, 0.88].map(t => { const p = mag(t), q = mag(t, true); return [p[0] + (q[0] - p[0]) * f - 0.0015, p[1]]; }).concat([0.88, 0.74, 0.60, 0.46, 0.32].map(t => { const p = mag(t), q = mag(t, true); return [p[0] + (q[0] - p[0]) * f + 0.0015, p[1]]; })), 0.0012, { x: s * 0.0108, bevel: 0 });
      b.plate('poly', [[0.104, -0.128], [0.172, -0.128], [0.174, -0.1385], [0.104, -0.1385]], 0.026, { bevel: 0.002 });
      // stock on its tube
      b.rod('metal', 0.0145, 0.0145, -0.215, -0.030, 0, ax, 18); b.ring('metal', 0.0175, 0.010, -0.042, -0.033, 0, ax, 14);
      b.plate('furn', [[-0.098, 0.1125], [-0.255, 0.1155], [-0.272, 0.110], [-0.272, -0.018], [-0.256, -0.018], [-0.226, 0.030], [-0.170, 0.062], [-0.104, 0.074]], 0.036, { bevel: 0.0075, round: 3, holes: [[[-0.206, 0.062], [-0.246, 0.022], [-0.246, 0.062]]] });
      b.plate('rubber', [[-0.270, 0.1125], [-0.281, 0.106], [-0.281, -0.014], [-0.270, -0.020]], 0.034, { bevel: 0.004, round: 2 }); b.box('dark', 0.010, 0.006, 0.030, 0, 0.0655, -0.128);
      // handguard with side slots, barrel and muzzle device
      const hex = r => Array.from({ length: 8 }, (_, i) => { const a = (i + 0.5) * Math.PI / 4; return [Math.cos(a) * r, Math.sin(a) * r * 1.08]; });
      { const s = new THREE.Shape(); hex(0.0245).forEach(([x, y], i) => i ? s.lineTo(x, y) : s.moveTo(x, y)); s.closePath(); const g = new THREE.ExtrudeGeometry(s, { depth: 0.240, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 1 }); g.translate(0, ax - 0.002, 0.160); const n = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g; b.out.push({ pos: n.attributes.position.array, tag: 'furn' }); }
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { b.plate('hole', [[0.176 + i * 0.036, ax - 0.008], [0.200 + i * 0.036, ax - 0.008], [0.204 + i * 0.036, ax - 0.002], [0.200 + i * 0.036, ax + 0.004], [0.176 + i * 0.036, ax + 0.004], [0.172 + i * 0.036, ax - 0.002]], 0.0012, { x: s * 0.0240, bevel: 0 }); }
      b.rod('metal', 0.0095, 0.0085, 0.395, 0.505, 0, ax); b.rod('metal', 0.0125, 0.0125, 0.425, 0.447, 0, ax); b.rod('metal', 0.0110, 0.0110, 0.505, 0.548, 0, ax, 16); b.ring('metal', 0.0115, 0.0055, 0.546, 0.553, 0, ax, 16); b.bore(0.0056, ax, 0.5485);
      for (let i = 0; i < 5; i++) { const a = -0.4 + i * Math.PI * 0.32; b.box('hole', 0.0035, 0.0016, 0.026, Math.cos(a) * 0.0108, ax + Math.sin(a) * 0.0108, 0.526, 0, 0, a - Math.PI / 2); }
      // top rail, optic and folded sights
      b.rail('dark', -0.030, 0.396, 0.1155);
      b.plate('metal', [[0.052, 0.123], [0.118, 0.123], [0.118, 0.131], [0.112, 0.136], [0.058, 0.136], [0.052, 0.131]], 0.027, { bevel: 0.002 }); b.ring('metal', 0.0205, 0.0165, 0.050, 0.122, 0, 0.1535, 22); b.across('metal', 0.0065, 0.014, -0.022, 0.1535, 0.086, 14); b.upright('metal', 0.0065, 0.010, 0, 0.1765, 0.086, 14);
      { for (const z of [0.0565, 0.1155]) { const g = new THREE.CircleGeometry(0.0167, 20); g.translate(0, 0.1535, z); b.out.push({ pos: g.toNonIndexed().attributes.position.array, tag: 'glass' }); const h = new THREE.CircleGeometry(0.0167, 20); h.rotateY(Math.PI); h.translate(0, 0.1535, z - 0.0002); b.out.push({ pos: h.toNonIndexed().attributes.position.array, tag: 'glass' }); } }
      b.plate('dark', [[-0.026, 0.122], [0.006, 0.122], [0.006, 0.128], [-0.022, 0.132]], 0.018, { bevel: 0.001 }); b.plate('dark', [[0.352, 0.122], [0.390, 0.122], [0.386, 0.132], [0.352, 0.128]], 0.018, { bevel: 0.001 });
    },

    shotgun(b) {
      const ax = 0.094, tube = 0.0655;
      b.plate('metal', [[-0.030, 0.040], [-0.034, 0.082], [-0.018, 0.1095], [0.176, 0.1115], [0.184, 0.106], [0.184, 0.048], [0.172, 0.040]], 0.030, { bevel: 0.0055, round: 3 });
      b.box('steel', 0.0014, 0.020, 0.062, -0.0150, 0.088, 0.098); b.box('hole', 0.022, 0.0014, 0.074, 0, 0.0398, 0.110); b.screws([[0.0152, 0.052, 0.020], [-0.0152, 0.052, 0.020], [0.0152, 0.052, 0.072], [-0.0152, 0.052, 0.072]]);
      b.guard('metal', 0.018, 0.077, 0.008, 0.042); b.trigger(0.040, 0.040); b.across('metal', 0.0032, 0.015, 0, 0.034, 0.072, 10);
      b.grip('furn');
      // fixed stock with a raised comb
      b.plate('furn', [[-0.024, 0.084], [-0.030, 0.040], [-0.060, 0.034], [-0.150, 0.016], [-0.316, -0.032], [-0.324, 0.090], [-0.300, 0.0965], [-0.110, 0.0985], [-0.060, 0.0935]], 0.038, { bevel: 0.011, round: 4 });
      b.plate('rubber', [[-0.314, -0.034], [-0.332, -0.032], [-0.340, 0.030], [-0.336, 0.091], [-0.321, 0.093]], 0.037, { bevel: 0.008, round: 3 });
      // barrel above the magazine tube
      b.rod('metal', 0.0125, 0.0112, 0.180, 0.596, 0, ax, 20); b.ring('metal', 0.0122, 0.0095, 0.590, 0.600, 0, ax, 18); b.bore(0.0097, ax, 0.5965);
      b.rod('metal', 0.0130, 0.0130, 0.180, 0.540, 0, tube, 20); b.rod('metal', 0.0142, 0.0125, 0.540, 0.556, 0, tube, 18); b.plate('metal', [[0.496, 0.052], [0.514, 0.052], [0.514, 0.106], [0.496, 0.106]], 0.029, { bevel: 0.006, round: 2 });
      b.plate('dark', [[0.578, 0.1045], [0.592, 0.1045], [0.590, 0.114], [0.586, 0.114]], 0.003, { bevel: 0.0005 }); b.rail('dark', 0.000, 0.150, 0.1125); b.plate('dark', [[0.010, 0.118], [0.030, 0.118], [0.030, 0.124], [0.010, 0.135]], 0.020, { bevel: 0.0015, holes: [] });
      // ribbed pump
      b.rod('furn', 0.0215, 0.0225, 0.246, 0.262, 0, tube - 0.001, 20); b.rod('furn', 0.0225, 0.0225, 0.262, 0.408, 0, tube - 0.001, 20); b.rod('furn', 0.0225, 0.0185, 0.408, 0.424, 0, tube - 0.001, 20);
      for (let i = 0; i < 10; i++) b.ring('furn', 0.0243, 0.018, 0.270 + i * 0.0135, 0.2765 + i * 0.0135, 0, tube - 0.001, 20);
      for (const s of [-1, 1]) b.box('steel', 0.0022, 0.008, 0.070, s * 0.0135, tube + 0.002, 0.216);
      // spare shells on the left side of the receiver
      b.plate('dark', [[0.036, 0.048], [0.166, 0.048], [0.166, 0.104], [0.036, 0.104]], 0.003, { x: 0.0165, bevel: 0.001 });
      for (let i = 0; i < 5; i++) { const z = 0.050 + i * 0.0255; b.upright('shell', 0.0098, 0.046, 0.0265, 0.083, z, 14); b.upright('brass', 0.0102, 0.014, 0.0265, 0.053, z, 14); b.upright('brass', 0.0112, 0.0022, 0.0265, 0.0455, z, 14); } b.box('dark', 0.0035, 0.012, 0.130, 0.0372, 0.078, 0.101);
    },

    scoped(b) {
      const ax = 0.096;
      // one-piece stock with an adjustable cheek rest
      b.plate('furn', [[-0.034, 0.040], [-0.036, 0.078], [-0.026, 0.087], [0.366, 0.087], [0.392, 0.078], [0.394, 0.056], [0.372, 0.044], [0.180, 0.034], [0.074, 0.034], [0.066, 0.040]], 0.044, { bevel: 0.010, round: 3 });
      b.plate('furn', [[-0.030, 0.082], [-0.034, 0.044], [-0.070, 0.042], [-0.128, 0.030], [-0.170, -0.010], [-0.322, -0.026], [-0.322, 0.086], [-0.120, 0.086], [-0.072, 0.084]], 0.036, { bevel: 0.009, round: 3, holes: [[[-0.176, 0.012], [-0.146, 0.046], [-0.190, 0.054], [-0.270, 0.054], [-0.270, 0.004]]] });
      b.plate('furn', [[-0.112, 0.094], [-0.262, 0.094], [-0.262, 0.112], [-0.250, 0.120], [-0.122, 0.120], [-0.112, 0.113]], 0.034, { bevel: 0.010, round: 3 }); for (const z of [-0.150, -0.224]) b.upright('steel', 0.004, 0.020, 0, 0.090, z, 10);
      b.plate('rubber', [[-0.326, -0.028], [-0.342, -0.026], [-0.342, 0.090], [-0.326, 0.092]], 0.037, { bevel: 0.006, round: 3 }); for (const y of [0.000, 0.060]) b.rod('steel', 0.004, 0.004, -0.328, -0.320, 0, y, 10);
      b.grip('furn'); b.guard('metal', 0.018, 0.077, 0.006, 0.042); b.trigger(0.040, 0.040);
      // receiver, bolt and barrel
      b.rod('metal', 0.0175, 0.0175, -0.050, 0.190, 0, ax, 22); b.rod('steel', 0.0110, 0.0110, -0.080, -0.050, 0, ax, 16); b.box('steel', 0.0012, 0.013, 0.070, -0.0174, ax + 0.004, 0.090);
      { const g = new THREE.CylinderGeometry(0.0042, 0.0050, 0.052, 10); g.translate(0, 0.026, 0); g.rotateZ(1.95); g.rotateY(0.22); g.translate(-0.012, ax, -0.012); const n = g.toNonIndexed(); b.out.push({ pos: n.attributes.position.array, tag: 'steel' }); b.ball('dark', 0.0100, -0.0605, ax - 0.0205, -0.0005); }
      b.rod('metal', 0.0160, 0.0135, 0.188, 0.260, 0, ax, 20); b.rod('metal', 0.0135, 0.0105, 0.260, 0.712, 0, ax, 20); b.rod('metal', 0.0150, 0.0150, 0.712, 0.774, 0, ax, 18); b.ring('metal', 0.0148, 0.0052, 0.772, 0.778, 0, ax, 18); b.bore(0.0054, ax, 0.7745);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.box('hole', 0.0012, 0.015, 0.009, s * 0.0149, ax, 0.725 + i * 0.017);
      b.plate('dark', [[0.084, 0.036], [0.158, 0.036], [0.164, -0.020], [0.092, -0.020]], 0.024, { bevel: 0.003, round: 2 }); b.plate('dark', [[0.089, -0.018], [0.167, -0.018], [0.168, -0.026], [0.089, -0.026]], 0.027, { bevel: 0.002 });
      // telescopic sight
      const sy = 0.158; b.rail('dark', -0.036, 0.186, 0.1115);
      for (const z of [0.004, 0.142]) { b.plate('metal', [[z - 0.011, 0.118], [z + 0.011, 0.118], [z + 0.011, sy - 0.006], [z - 0.011, sy - 0.006]], 0.024, { bevel: 0.002 }); b.ring('metal', 0.0205, 0.014, z - 0.010, z + 0.010, 0, sy, 20); for (const s of [-1, 1]) b.box('steel', 0.006, 0.006, 0.014, s * 0.0205, sy, z); }
      b.rod('metal', 0.0150, 0.0150, -0.030, 0.196, 0, sy, 22); b.rod('metal', 0.0205, 0.0205, -0.092, -0.044, 0, sy, 22); b.rod('metal', 0.0205, 0.0150, -0.044, -0.028, 0, sy, 22); b.rod('metal', 0.0150, 0.0265, 0.196, 0.232, 0, sy, 22); b.rod('metal', 0.0265, 0.0265, 0.232, 0.274, 0, sy, 24); b.ring('metal', 0.0282, 0.0235, 0.268, 0.282, 0, sy, 24); b.ring('metal', 0.0215, 0.0170, -0.098, -0.088, 0, sy, 22); b.ring('dark', 0.0222, 0.015, -0.066, -0.052, 0, sy, 18);
      { const g = new THREE.CircleGeometry(0.0240, 24); g.translate(0, sy, 0.2752); b.out.push({ pos: g.toNonIndexed().attributes.position.array, tag: 'glass' }); const h = new THREE.CircleGeometry(0.0175, 20); h.rotateY(Math.PI); h.translate(0, sy, -0.0926); b.out.push({ pos: h.toNonIndexed().attributes.position.array, tag: 'glass' }); }
      b.rod('metal', 0.0190, 0.0190, 0.058, 0.092, 0, sy, 18); b.upright('dark', 0.0105, 0.018, 0, sy + 0.0235, 0.075, 18); b.across('dark', 0.0105, 0.018, -0.0235, sy, 0.075, 18); b.across('dark', 0.0105, 0.014, 0.0220, sy, 0.075, 18);
      // folded two-leg rest under the fore-end
      b.plate('metal', [[0.318, 0.048], [0.352, 0.046], [0.348, 0.034], [0.322, 0.034]], 0.032, { bevel: 0.003 });
      for (const s of [-1, 1]) { b.rod('metal', 0.0055, 0.0055, 0.336, 0.500, s * 0.019, 0.038, 12); b.rod('steel', 0.0040, 0.0040, 0.500, 0.556, s * 0.019, 0.038, 10); b.rod('rubber', 0.0065, 0.0065, 0.556, 0.578, s * 0.019, 0.038, 10); }
    }
  };

  /* averaged normals inside each smooth patch, sharp across real edges */
  const geometry = type => {
    if (cache.has(type)) return cache.get(type);
    const b = builder(); MODELS[type](b);
    const groups = { metal: [], furn: [], glass: [] };
    for (const p of b.out) groups[p.tag === 'glass' ? 'glass' : ['furn', 'poly', 'rubber', 'shell', 'hole'].includes(p.tag) ? 'furn' : 'metal'].push({ ...p, normal: creaseNormals(p.pos, 0.62) });
    cache.set(type, groups); return groups;
  };

  const TAGS = { metal: '#24262a', steel: '#6d7278', dark: '#141518', poly: '#1c1d20', rubber: '#121315', hole: '#050506', shell: '#8d2018', brass: '#b08a3c', white: '#d8ddd6', glass: '#1c3550' };
  const SURFACE = { metal: { roughness: 0.44, metalness: 0.62 }, furn: { roughness: 0.74, metalness: 0.02 }, glass: { roughness: 0.08, metalness: 0.55 } };

  /* a separate object, so a game can hide it, swap it or drop it */
  const object = (type, finish = 'black', label = FIREARMS[type].name) => {
    const group = new THREE.Group(); group.name = 'Weapon_' + label.replace(/[^\w]+/g, '_');
    for (const [surface, list] of Object.entries(geometry(type))) {
      if (!list.length) continue;
      let n = 0; list.forEach(p => n += p.pos.length);
      const pos = new Float32Array(n), nor = new Float32Array(n), col = new Float32Array(n); let o = 0;
      for (const p of list) {
        const c = new THREE.Color(p.tag === 'furn' ? GUN_FURNITURE[finish] || GUN_FURNITURE.black : TAGS[p.tag]).convertSRGBToLinear();
        pos.set(p.pos, o); nor.set(p.normal, o); for (let i = 0; i < p.pos.length; i += 3) { col[o + i] = c.r; col[o + i + 1] = c.g; col[o + i + 2] = c.b; } o += p.pos.length;
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, ...SURFACE[surface] }));
      mesh.name = group.name + '_' + ({ metal: 'Metal', furn: 'Grip_and_Stock', glass: 'Glass' })[surface]; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
    }
    return group;
  };
  /* points of the outside of a model, used to rest it against clothing */
  const outline = type => { const out = []; for (const list of Object.values(geometry(type))) for (const p of list) for (let i = 0; i < p.pos.length; i += 9) out.push([p.pos[i], p.pos[i + 1], p.pos[i + 2]]); return out; };
  return { object, outline };
})();

/* =====================================================================
   HOLDING A FIREARM
   The gun is placed against the chest, then both arms are bent to reach it,
   so the hands stay on the grips for every body shape and every animation.
   ===================================================================== */
let guns = [];
const handGun = () => state.longGun !== 'none' && state.longCarry === 'hands' ? state.longGun : state.pistol === 'hand' ? 'pistol' : null;
const gunSize = () => clamp(Number(state.gunScale) || 1, 0.6, 1.4);
const gv3 = (x, y, z) => new THREE.Vector3(x, y, z);
const frameOf = (x, y, z) => new THREE.Matrix4().makeBasis(x, y, z);

/* fingers, palm and thumb directions of a hand in the T-pose, measured from the skeleton */
function handFrame(side) {
  const J = lastRes.J, w = J[side === 'L' ? 8 : 12], k = J[FI[side][2][0]], reach = k.distanceTo(w);
  const d = k.clone().sub(w).normalize(), t = gv3(0, 0, 1).addScaledVector(d, -d.z).normalize();
  const n = side === 'L' ? gv3().crossVectors(d, t) : gv3().crossVectors(t, d); if (n.y > 0) n.negate();
  return { d, n, t, reach };
}
/* where the gun sits in the right hand */
function gunInHand() {
  const h = handFrame('R'), m = frameOf(h.n, h.t, h.d), at = h.d.clone().multiplyScalar(h.reach * 0.80).addScaledVector(h.n, 0.0235).addScaledVector(h.t, -0.004);
  return { pos: at, quat: new THREE.Quaternion().setFromRotationMatrix(m) };
}
const GUN_FINGERS = { R: { thumb: [18, 30, 34], index: [16, 22, 12], rest: [58, 82, 50] }, L: { thumb: [20, 22, 20], index: [46, 58, 34], rest: [52, 62, 36] }, Lpistol: { thumb: [8, 12, 12], index: [44, 70, 40], rest: [50, 74, 44] } };
function gunFingers(pose, plan) {
  const p = { ...pose }, put = (sd, K) => { for (let f = 0; f < 5; f++) for (let k = 0; k < 3; k++) { const d = BONES[FI[sd][f][k]], v = [0, 0, 0]; if (f === 0) v[0] = K.thumb[k]; else { v[d.curlC] = (f === 1 ? K.index : K.rest)[k]; } p[d.n] = v; } };
  put('R', GUN_FINGERS.R); if (plan.left) put('L', plan.type === 'pistol' ? GUN_FINGERS.Lpistol : GUN_FINGERS.L);
  if (plan.stance === 'aim' && plan.type !== 'pistol') { const h = p.Head || [0, 0, 0], n = p.Neck || [0, 0, 0]; p.Head = [h[0] + 8, h[1], h[2] - 4]; p.Neck = [n[0] + 12, n[1], n[2] - 9]; }
  if (plan.stance === 'aim') for (const sd of plan.type === 'pistol' ? ['L', 'R'] : ['L']) { const c = p['Clavicle_' + sd] || [0, 0, 0]; p['Clavicle_' + sd] = [c[0], c[1] + 16, c[2]]; }
  return p;
}
/* which hands stay on the gun during a clip; null leaves the pose alone */
function gunPlan(clipName = '') {
  const type = handGun(); if (!type) return null;
  const n = String(clipName), busy = /climb|ladder|swim|fall|defeat|death|eliminat|respawn|sit|victory|dance|pickup|interact|throw|punch|roll|spell/i.test(n);
  const stance = state.gunStance || 'ready';
  if (stance === 'free' || busy) return { type, stance: 'free', right: false, left: false };
  if (/reload/i.test(n)) return { type, stance: 'ready', right: type !== 'pistol', left: false };
  if (/fire|shoot|aim/i.test(n)) return { type, stance: 'aim', right: true, left: true };
  return { type, stance, right: true, left: true };
}
function poseBones(pose, root, clipName) {
  const plan = gunPlan(clipName);
  applyPoseToBones(bones, lastRes.J, plan ? gunFingers(pose, plan) : pose, root, state);
  if (plan && plan.right) holdGun(plan);
}
function solveArm(side, wrist, handQuat, pole) {
  const [u, f, h] = side === 'L' ? [6, 7, 8] : [10, 11, 12], up = bones[u], fo = bones[f], ha = bones[h];
  up.parent.updateWorldMatrix(true, false);
  const S = up.position.clone().applyMatrix4(up.parent.matrixWorld), L1 = fo.position.length(), L2 = ha.position.length();
  const to = wrist.clone().sub(S), dist = clamp(to.length(), Math.abs(L1 - L2) + 0.02, (L1 + L2) * 0.992); to.normalize();
  const T = S.clone().addScaledVector(to, dist), a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), out = pole.clone().addScaledVector(to, -pole.dot(to)).normalize();
  const E = S.clone().addScaledVector(to, a).addScaledVector(out, Math.sqrt(Math.max(0, L1 * L1 - a * a)));
  const basis = (x, hinge) => { const X = x.clone().normalize(), Y = hinge.clone().addScaledVector(X, -hinge.dot(X)).normalize(); return new THREE.Quaternion().setFromRotationMatrix(frameOf(X, Y, gv3().crossVectors(X, Y))); };
  const fwd = gv3(0, 0, 1), h0 = gv3().crossVectors(fo.position, fwd), h1 = gv3().crossVectors(E.clone().sub(S), T.clone().sub(E));
  const qU = basis(E.clone().sub(S), h1).multiply(basis(fo.position, h0).invert()), qF = basis(T.clone().sub(E), h1).multiply(basis(ha.position, h0).invert());
  // the forearm takes half of the turn of the wrist
  const rel = qF.clone().invert().multiply(handQuat), ax = ha.position.clone().normalize(), dot = rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, tw = new THREE.Quaternion(ax.x * dot, ax.y * dot, ax.z * dot, rel.w).normalize(); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
  qF.multiply(new THREE.Quaternion().slerp(tw, 0.5));
  const qp = up.parent.getWorldQuaternion(new THREE.Quaternion());
  up.quaternion.copy(qp.invert().multiply(qU)); fo.quaternion.copy(qU.clone().invert().multiply(qF)); ha.quaternion.copy(qF.clone().invert().multiply(handQuat));
  up.updateMatrixWorld(true);
  return T.distanceTo(wrist);
}
function holdGun(plan) {
  const spec = FIREARMS[plan.type], k = gunSize(), J = lastRes.J, H = state.height, chest = bones[2], pistol = plan.type === 'pistol', aim = plan.stance === 'aim', deg = Math.PI / 180;
  rigGroup.updateMatrixWorld(true);
  const C = chest.matrixWorld, cq = chest.getWorldQuaternion(new THREE.Quaternion()), sx = Math.abs(J[10].x), front = (lastRes.mounts?.chestFront ?? J[2].z + 0.075 * H) - J[2].z;
  const yaw = (pistol ? (aim ? 4 : 10) : aim ? 10 : 26) * deg, pitch = (pistol ? (aim ? 0 : 42) : aim ? 0 : 34) * deg;
  const dir = gv3(Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).applyQuaternion(cq), up = gv3(0, 1, 0);
  if (aim) { dir.y *= 0.12; dir.normalize(); } else up.applyQuaternion(cq);
  const left = gv3().crossVectors(up, dir).normalize(), gq = new THREE.Quaternion().setFromRotationMatrix(frameOf(left, gv3().crossVectors(dir, left), dir));
  let origin;
  if (pistol) origin = gv3(aim ? -0.012 * H : -0.018 * H, J[10].y - J[2].y + (aim ? 0.030 : -0.125) * H, front + (aim ? 0.235 : 0.125) * H).applyMatrix4(C);
  else { // the end of the stock rests in the pocket of the shoulder
    const pocket = gv3(-sx * (aim ? 0.60 : 0.66), J[10].y - J[2].y + (aim ? 0.020 : -0.052) * H, front + 0.004).applyMatrix4(C);
    origin = pocket.sub(gv3(0, aim ? 0.072 : 0.060, spec.butt).multiplyScalar(k).applyQuaternion(gq));
  }
  const g = gunInHand(), hq = gq.clone().multiply(g.quat.clone().invert()), wrist = origin.clone().sub(g.pos.clone().applyQuaternion(hq));
  const pole = (x, y, z) => gv3(x, y, z).applyQuaternion(cq);
  solveArm('R', wrist, hq, pole(aim && !pistol ? -0.9 : -0.62, -1, -0.30));
  if (!plan.left) return;
  // the support hand goes to wherever the gun really ended up
  const hand = bones[12]; hand.updateWorldMatrix(true, false);
  const q2 = hand.getWorldQuaternion(new THREE.Quaternion()).multiply(g.quat), o2 = g.pos.clone().applyMatrix4(hand.matrixWorld);
  const f = handFrame('L'), d = (pistol ? gv3(-0.30, -0.16, 0.94) : gv3(-0.66, 0.16, 0.73)).normalize(), n0 = pistol ? gv3(-1, 0.05, 0) : gv3(-0.20, 1, 0), n = n0.addScaledVector(d, -n0.dot(d)).normalize(), t = gv3().crossVectors(n, d);
  const lq = q2.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(frameOf(d, n, gv3().crossVectors(d, n))).multiply(new THREE.Quaternion().setFromRotationMatrix(frameOf(f.d, f.n, gv3().crossVectors(f.d, f.n))).invert()));
  const touch = gv3(...spec.front).multiplyScalar(k).addScaledVector(n, -0.017).addScaledVector(d, -f.reach * 0.80);
  solveArm('L', touch.applyQuaternion(q2).add(o2), lq, pole(0.50, -1, 0.05));
}

/* put the chosen firearms on the figure; run after every rebuild */
function refreshGuns() {
  guns.forEach(g => { g.obj.parent && g.obj.parent.remove(g.obj); disposeTree(g.obj); }); guns = [];
  if (!lastRes || !bones.length) return;
  const put = (type, finish, bone, pos, quat, scale, label) => { const obj = Firearm.object(type, finish, label); obj.position.copy(pos); obj.quaternion.copy(quat); obj.scale.setScalar(scale); bones[bone].add(obj); guns.push({ type, obj }); };
  const rest = (type, finish, m, label) => { const p = gv3(), q = new THREE.Quaternion(), s = gv3(); m.matrix.decompose(p, q, s); put(type, finish, m.bone, p.sub(lastRes.J[m.bone]), q, s.x, label); };
  const held = handGun(), m = lastRes.mounts || {};
  if (held) { const g = gunInHand(); put(held, held === 'pistol' ? state.pistolFinish : state.gunFinish, 12, g.pos, g.quat, gunSize(), FIREARMS[held].name); }
  if (state.longGun !== 'none' && state.longCarry !== 'hands' && m.long) rest(state.longGun, state.gunFinish, m.long, FIREARMS[state.longGun].name);
  if (state.pistol === 'holster' && m.pistol) rest('pistol', state.pistolFinish, m.pistol, 'Pistol');
}

/* ---- wardrobe rules for firearms ---- */
const HOLSTER_SLOTS = ['slimHolster', 'thighHolster', 'shoulderHolster', 'ankleHolster'];
function gunRules(slot) {
  const worn = () => HOLSTER_SLOTS.some(h => state[h] && state[h] !== 'none');
  if (HOLSTER_SLOTS.includes(slot) && state[slot] !== 'none' && state.pistol === 'none') state.pistol = 'holster';
  if (HOLSTER_SLOTS.includes(slot) && state[slot] === 'none' && state.pistol === 'holster' && !worn()) state.pistol = 'none';
  if (slot === 'pistol' && state.pistol === 'holster' && !worn()) state.slimHolster = 'right';
  // only one firearm can be held at a time
  if (state.pistol === 'hand' && state.longGun !== 'none' && state.longCarry === 'hands') {
    if (slot === 'pistol') state.longCarry = 'back';
    else { if (!worn()) state.slimHolster = 'right'; state.pistol = 'holster'; }
  }
}
/* saves from before the pistol option had a holster and no pistol field */
function fixGunState(st, saved) {
  if (saved && !('protection' in saved)) st.protection = saved.kitPodBelt && saved.kitChest ? 'both' : saved.kitPodBelt ? 'pods' : saved.kitChest ? 'chest' : 'none';
  if (saved && !('pistol' in saved) && HOLSTER_SLOTS.some(h => saved[h] && saved[h] !== 'none')) st.pistol = 'holster';
}
/* listed in the exported file so a game can find each firearm */
function gunTag() {
  if (state.gunExport === false || !guns.length) return {};
  return { weapons: guns.map(g => ({ node: g.obj.name, type: g.type, carried: g.obj.parent === bones[12] ? 'hand' : g.type === 'pistol' ? 'holster' : state.longCarry })) };
}