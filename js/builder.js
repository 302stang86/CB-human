/* =====================================================================
   MANNEQUIN BUILDER  (pure geometry + skin weights, no DOM)
   Y up, +Z forward. The character's left hand is on +X.
   The rest pose is a T-pose: arms along +/-X, legs straight down.
   ===================================================================== */
const DEG = Math.PI / 180, TAU = Math.PI * 2;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const sgnpow = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const QUALITY = [
  { name: 'Low',    segs: 16, dens: 16 },
  { name: 'Medium', segs: 28, dens: 34 },
  { name: 'High',   segs: 48, dens: 64 },
  { name: 'Ultra',  segs: 96, dens: 130 }
];
let QI = 2, DRAFT = false;
function qs() { return QUALITY[DRAFT ? Math.min(QI, 1) : QI]; }

/* ---------------- skeleton definition ----------------
   Each bone has three rotation values the user edits ("semantic" degrees).
   euler = sg * (semantic + off), applied in the order given by ord.       */
const BONES = [];
(function () {
  const core = (n, p, disp, lim) => ({ n, p, ord: 'YXZ', sg: [1, 1, -1], off: [0, 0, 0], lab: ['Bend forward / back', 'Twist left / right', 'Lean sideways'], lim, disp });
  BONES[0] = core('Hips', -1, 'Hips / pelvis', [[-60, 70], [-90, 90], [-45, 45]]);
  BONES[1] = core('Spine', 0, 'Lower spine', [[-40, 60], [-50, 50], [-35, 35]]);
  BONES[2] = core('Chest', 1, 'Chest / upper spine', [[-40, 60], [-50, 50], [-35, 35]]);
  BONES[3] = core('Neck', 2, 'Neck', [[-50, 60], [-80, 80], [-40, 40]]);
  BONES[4] = core('Head', 3, 'Head', [[-45, 50], [-80, 80], [-40, 40]]);
  for (const [sd, s] of [['L', 1], ['R', -1]]) {
    const o = sd === 'L' ? { c: 5, u: 6, f: 7, h: 8, t: 13, s: 14, ft: 15 } : { c: 9, u: 10, f: 11, h: 12, t: 16, s: 17, ft: 18 };
    const nm = sd === 'L' ? 'left' : 'right';
    BONES[o.c] = { n: 'Clavicle_' + sd, p: 2, ord: 'ZYX', sg: [s, -s, s], off: [0, 0, 0], lab: ['Twist', 'Forward / back', 'Shrug up / down'], lim: [[-30, 30], [-25, 25], [-20, 35]], disp: 'Shoulder (' + nm + ')' };
    BONES[o.u] = { n: 'UpperArm_' + sd, p: o.c, ord: 'ZYX', sg: [s, -s, s], off: [0, 0, -90], lab: ['Twist in / out', 'Swing forward / back', 'Raise from side'], lim: [[-100, 100], [-70, 110], [-30, 185]], disp: 'Upper arm (' + nm + ')' };
    BONES[o.f] = { n: 'ForeArm_' + sd, p: o.u, ord: 'ZYX', sg: [s, -s, s], off: [0, 0, 0], lab: ['Forearm twist', 'Bend elbow', 'Side tilt'], lim: [[-85, 85], [0, 150], [-8, 8]], disp: 'Elbow / forearm (' + nm + ')' };
    BONES[o.h] = { n: 'Hand_' + sd, p: o.f, ord: 'ZYX', sg: [s, -s, s], off: [0, 0, 0], lab: ['Twist', 'Swing forward / back', 'Bend up / down'], lim: [[-80, 80], [-30, 30], [-70, 70]], disp: 'Wrist / hand (' + nm + ')' };
    BONES[o.t] = { n: 'Thigh_' + sd, p: 0, ord: 'XZY', sg: [-1, s, s], off: [0, 0, 0], lab: ['Swing forward / back', 'Twist in / out', 'Spread out / in'], lim: [[-35, 125], [-45, 45], [-30, 50]], disp: 'Hip / thigh (' + nm + ')' };
    BONES[o.s] = { n: 'Shin_' + sd, p: o.t, ord: 'XZY', sg: [1, s, s], off: [0, 0, 0], lab: ['Bend knee', 'Twist', 'Side tilt'], lim: [[0, 150], [-25, 25], [-5, 5]], disp: 'Knee / shin (' + nm + ')' };
    BONES[o.ft] = { n: 'Foot_' + sd, p: o.s, ord: 'XZY', sg: [1, s, s], off: [0, 0, 0], lab: ['Toes down / up', 'Turn out / in', 'Roll'], lim: [[-40, 40], [-30, 30], [-20, 20]], disp: 'Ankle / foot (' + nm + ')' };
  }
})();
const FN = ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky'];
const FI = { L: [], R: [] };
(function () {
  for (const [sd, s] of [['L', 1], ['R', -1]]) {
    const base = 19 + (sd === 'L' ? 0 : 15), hi = sd === 'L' ? 8 : 12, side = sd === 'L' ? 'left' : 'right';
    for (let f = 0; f < 5; f++) {
      FI[sd][f] = [];
      for (let k = 0; k < 3; k++) {
        const i = base + f * 3 + k; FI[sd][f][k] = i;
        const nm = FN[f] + '_' + (k + 1) + '_' + sd, p = k ? i - 1 : hi;
        BONES[i] = f === 0
          ? { n: nm, p, ord: 'XYZ', sg: [1, -s, s], off: [0, 0, 0], lab: ['Curl', 'Spread', 'Twist'], lim: [[-20, k ? 70 : 60], [k ? -5 : -30, k ? 5 : 45], [k ? -5 : -40, k ? 5 : 40]], disp: 'Thumb ' + (k + 1) + ' (' + side + ')', finger: true, curlC: 0 }
          : { n: nm, p, ord: 'ZYX', sg: [s, -s, -s], off: [0, 0, 0], lab: ['Twist', 'Spread', 'Curl'], lim: [[-5, 5], [k ? -5 : -25, k ? 5 : 25], [k === 0 ? -20 : 0, [95, 110, 85][k]]], disp: FN[f] + ' finger ' + (k + 1) + ' (' + side + ')', finger: true, curlC: 2 };
      }
    }
  }
})();
const BI = {}; BONES.forEach((b, i) => BI[b.n] = i);
const BD = {
  neck: { p: 2, b: 3, c: 4 },
  ua: { L: { p: 5, b: 6, c: 7 }, R: { p: 9, b: 10, c: 11 } },
  fa: { L: { p: 6, b: 7, c: 8 }, R: { p: 10, b: 11, c: 12 } },
  th: { L: { p: 0, b: 13, c: 14 }, R: { p: 0, b: 16, c: 17 } },
  sh: { L: { p: 13, b: 14, c: 15 }, R: { p: 16, b: 17, c: 18 } }
};
const IDX = { L: { c: 5, u: 6, f: 7, h: 8, t: 13, s: 14, ft: 15 }, R: { c: 9, u: 10, f: 11, h: 12, t: 16, s: 17, ft: 18 } };
function poseEuler(def, sem) { return [0, 1, 2].map(i => def.sg[i] * (sem[i] + def.off[i]) * DEG); }
function zeroPose() { const p = {}; BONES.forEach(b => p[b.n] = [0, 0, 0]); return p; }

/* ---------------- defaults ---------------- */
const PANT_PROFILES = {"pants":[0.985,0.008,0.012,0.012,0.014,1,"twill","slash","loops","standard",0.0015],"lowjeans":[0.985,0.006,0.009,0.006,0.007,0.92,"denim","slashback","loops","standard",0.0018],"paintball":[0.995,0.018,0.025,0.026,0.017,1.15,"ripstop","cargo","elastic","standard",0.003],"cargo":[0.99,0.017,0.023,0.019,0.018,1.1,"twill","cargoback","loops","standard",0.0025],"baggycargo":[0.99,0.028,0.038,0.035,0.03,1.2,"ripstop","cargoback","loops","standard",0.0035],"cargoshorts":[0.57,0.023,0.036,0.041,0.041,1.2,"twill","cargo","loops","standard",0.0027],"bootcut":[0.985,0.007,0.01,0.008,0.036,0.93,"denim","slashback","loops","standard",0.0018],"loosepants":[0.985,0.02,0.029,0.027,0.023,1.12,"plain","slash","drawstring","standard",0.0038],"capri":[0.72,0.007,0.01,0.007,0.009,0.95,"twill","slash","standard","folded",0.0013],"bermuda":[0.58,0.01,0.016,0.02,0.02,1,"twill","slashback","loops","folded",0.0016],"shorts":[0.47,0.011,0.015,0.017,0.017,1,"plain","slash","standard","standard",0.0017],"hot":[0.2,0.004,0.006,0.007,0.007,0.9,"denim","back","standard","standard",0.0008],"jeans":[0.985,0.008,0.013,0.008,0.009,0.93,"denim","slashback","loops","standard",0.0022],"workpants":[0.985,0.014,0.02,0.018,0.02,1.14,"twill","cargo","loops","standard",0.0026],"tactical":[0.99,0.013,0.017,0.018,0.011,1.05,"ripstop","cargo","loops","standard",0.002],"joggers":[0.98,0.016,0.023,0.015,0.005,1.06,"knit","slash","drawstring","ribbed",0.0033],"turnoutpants":[0.995,0.026,0.035,0.032,0.035,1.32,"twill","cargo","standard","standard",0.003],"leggings":[0.985,0.003,0.004,0.003,0.003,0.85,"knit","none","elastic","none",0.0003],"athleticshorts":[0.43,0.016,0.024,0.029,0.029,1.05,"knit","slash","drawstring","standard",0.0025],"denimshorts":[0.38,0.007,0.01,0.011,0.011,0.95,"denim","slashback","loops","folded",0.0018],"dresspants":[0.985,0.009,0.015,0.016,0.018,0.85,"plain","slashback","loops","standard",0.0008],"futurepants":[0.99,0.013,0.018,0.021,0.013,1.05,"ripstop","slash","standard","standard",0.001]};
const SIDE_KEYS = ['uaLen', 'uaThk', 'faLen', 'faThk', 'handSz', 'thLen', 'thThk', 'shLen', 'shThk', 'footSz'];
const WARDROBE_ITEMS = [
  ['orbitHarness','Perforated sci-fi harness',[['on','Perforated sports harness']]],
  ['wrapTop','Mummy wrap top',[['on','Layered wrap top']]],
  ['wrapBottom','Mummy wrap bottom',[['on','Wrap shorts and leg bands']]],

  ['sleeveL', 'Left arm sleeve', [['short', 'Forearm'], ['long', 'Full arm']]],
  ['sleeveR', 'Right arm sleeve', [['short', 'Forearm'], ['long', 'Full arm']]],
  ['sockL', 'Left sock', [['ankle', 'Ankle'], ['crew', 'Crew'], ['knee', 'Knee high']]],
  ['sockR', 'Right sock', [['ankle', 'Ankle'], ['crew', 'Crew'], ['knee', 'Knee high']]],
  ['baseTop', 'Upper base layer', [['sport', 'Sports bra'], ['bralette', 'Bralette'], ['cami', 'Camisole'], ['bikini', 'Bikini top']]],
  ['baseBottom', 'Lower base layer', [['briefs', 'Briefs'], ['boxers', 'Boxer briefs'], ['shorts', 'Compression shorts'], ['bikini', 'Bikini bottom']]],
  ['choker', 'Choker', [['thin', 'Slim'], ['wide', 'Wide']]],
  ['watch', 'Watch', [['left', 'Left wrist'], ['right', 'Right wrist']]],
  ['wristband', 'Wristband', [['left', 'Left wrist'], ['right', 'Right wrist'], ['both', 'Both wrists']]],
  ['holster', 'Paintball holster', [['left', 'Left hip'], ['right', 'Right hip']]],
  ['slimHolster', 'Slim hip holster', [['left', 'Left hip'], ['right', 'Right hip']]],
  ['thighHolster', 'Thigh holster', [['left', 'Left thigh'], ['right', 'Right thigh']]],
  ['shoulderHolster', 'Shoulder holster', [['left', 'Left side'], ['right', 'Right side']]],
  ['ankleHolster', 'Ankle holster', [['left', 'Left ankle'], ['right', 'Right ankle']]],
  ['suspenders', 'Suspenders', [['straight', 'Straight back'], ['crossed', 'Crossed back']]],
  ['workRig','Work gear',[['toolbelt','Carpenter tool belt']]],
  ['skateboard','Skateboard',[['back','Board on back']]],
  ['walletChain','Wallet chain',[['left','Left pocket'],['right','Right pocket']]],
  ['noseRing','Nose ring',[['left','Left nostril hoop'],['right','Right nostril hoop']]],
  ['earRings','Ear rings',[['left','Left hoop'],['right','Right hoop'],['both','Pair of hoops']]],
  ['fingerRing','Finger ring',[['left','Left ring finger'],['right','Right ring finger']]],
  ['utilityPouch', 'Utility pouch', [['left', 'Left hip'], ['right', 'Right hip']]],
];
const ANIMAL_PATTERNS = [['leopard', 'Leopard'], ['cheetah', 'Cheetah'], ['animalTiger', 'Tiger fur'], ['zebra', 'Zebra'], ['snakeskin', 'Snakeskin'], ['cowhide', 'Cowhide']];
const GARMENT_GRAPHICS = [
  ['Top', 'Top', /^(TopB?|Hood)$/], ['Bottom', 'Bottom', /^Bottom$/],
  ['Belt', 'Belt', /^Belt$/], ['Shoes', 'Shoes', /^Shoes?$/],
  ['Gloves', 'Gloves', /^Gloves?$/], ['Armor', 'Armor or chest protector', /^(?:VestFront|VestBack|VestShoulders|ArmorPouch|ArmorCollar)$/],
  ['Headgear', 'Headgear', /^Headgear/], ['Eyewear', 'Mask or goggle frame', /^(?:PaintballMaskShell|GoggleFrame|GoggleStrap|Glasses)$/],
  ['Pads', 'Paintball pads', /^(?:KneePad|ElbowPad)/], ['PaintPod', 'Paintball pods', /^PaintPod$/],
  ...WARDROBE_ITEMS.map(([id, label]) => [id, label, new RegExp('^' + id + '$')]),
];

const DEFAULTS = {
  orbitHarness:'none',orbitHarnessColor:'#ff741d',orbitWidth:1,orbitThickness:1,orbitHoles:1,orbitSpacing:1,orbitPosition:0,orbitFinish:'gloss',
  wrapTop:'none',wrapTopColor:'#eee9dd',wrapBottom:'none',wrapBottomColor:'#eee9dd',
  wrapChest:1,wrapWaist:1,wrapCollar:1,wrapCenter:1,wrapTopShift:0,wrapLegWidth:1,wrapLegShift:0,wrapSide:true,wrapThickness:1,
  skateWheelColor:'#dd965e', workRigColor:'#574434', skateboardColor:'#876450',
  walletChainColor:'#aeb6be', noseRingColor:'#c2c4c6', earRingsColor:'#c2c4c6', fingerRingColor:'#b8bdc2',
  pantLines:[],bottomFinish:'matte',topFinish:'matte',armorFinish:'matte',
  beltLeftDrop:0,beltRightDrop:0,beltFrontDrop:0,beltRearDrop:0,beltThickness:1,beltClearance:.001,beltBuckleAngle:0,

  garmentDecals: {},
  topPocketX: 0, topPocketY: 0, patchX: 0, patchY: 0, gfxX: 0, gfxY: 0,
  ...Object.fromEntries(WARDROBE_ITEMS.flatMap(([id]) => [[id, 'none'], [id + 'Color', '#343d4a']])),
  sex: 'neutral', fit: 'none', bodyFat: 0.5, bicepSz: 1, calfSz: 1, postCurve: 0, postSlump: 0, postHead: 0, postPelvis: 0, height: 1.75, figure: 0.5, build: 0.45, muscle: 0.25,
  torsoLen: 1, chestW: 1, chestD: 1, waistW: 1, hipsW: 1, shoulderW: 1, belly: 0, bust: 0, glutes: 0,
  headSize: 1, neckLen: 1, neckThk: 1, jaw: 1, earSize: 1, eyeSize: 1, noseSize: 1,
  linkSides: true, jointBalls: false, jointColor: '#8b93a8',
  skinKind: 'skin', skin: '#d9a98a', faceDetail: 'full', mhAge: 0, mhRace: [0.34, 0.33, 0.33], mh: {}, face: {},
  eyeColor: '#4a7fb5', browColor: '#3a2a20', lipColor: '#b5655f',
  skinPore: 1, skinFreckle: 0, skinMole: 0.25, skinSSS: 1, skinRuddy: 0.3, hair: 'short', hairShaveSide: 'left', hairFadeHeight: 'mid', hairBraidEnds: 'loose', hairColor: '#4a3322', hairBlend: 'off', hairRoot: '#1f1209', hairTip: '#a67b45', hairHi: '#dcb888', hairRootLen: 0.25, hairTipStart: 0.65, hairHiPow: 0.4, hairLen: 1, hairVol: 1, hairline: 0, hairSeed: 3, browThick: 1, lashes: 1, topColor2: '#f2f2f2', bottomColor2: '#f2f2f2', armor: 'none', armorColor: '#3b4030', armorColor2: '#2a2d22', armorPattern: 'solid', topFabric: 'plain', bottomFabric: 'twill', armorFabric: 'ripstop', clothWear: 0.35, patchSrc: 'none', patchPos: 'chestL', patchSize: 8, patchText: 'NAME',
  glasses: 'none', glassColor: '#222831',
  top: 'none', topColor: '#2fd8f5', topPattern: 'solid',
  topUnder: 'tee', topUnderColor: '#34383c', topOpening: 'closed', topClosure: 'auto',
  topCollar: 'auto', topCollarColor: '#34383c', topCollarTint: false, topCollarHeight: 1, topCollarThickness: 1,
  topOuterPocket: 'auto', topPocketStyle: 'flap', topPocketColor: '#34383c', topPocketTint: false,
  topPocketWidth: 1, topPocketHeight: 1, topPocketX: 0, topPocketY: 0, topPocketSide: 'both',
  topHemTint: false, topHemColor: '#34383c', topReflectColor: '#e8e663',
  bottomThigh: 1, bottomKnee: 1, bottomAnkle: 1, bottomDepth: 1, bottomFolds: 1, topLoose: 1, topFolds: 1, topTuck: 'auto',
  bottomFit: 'auto', bottomLength: 0, bottomWaist: 'auto', bottomCuff: 'auto', bottomBand: 'auto', bottomBlock: 'none', bottomBlockColor: '#34383c', bottomPocketScale: 1, bottomPocketShift: 0, bottomPocketFinish: 'auto', bottomStitch: false, bottomBootFit: 'auto', bottomReinforce: 'auto',
  bottom: 'none', bottomColor: '#2a3166', bottomPattern: 'solid', skirtLen: 1, bottomSplit: 'none', bottomColorB: '#e4a839', bottomBandWidth: 0.2, bottomFadeWidth: 0.7, mechSuit: 'none', mechArms: 'none', mechLegs: 'none', mechHead: 'none', mechHands: 'none', mechTorso: 'none', mechSuitColor: '#2b2e34', mechPlateColor: '#8d98a3', mechGlowColor: '#19e6ff',
  topSplit: 'none', topColorB: '#f5f7ff', topCuffWidth: 0.16, topFadeWidth: 0.70, topZip: 'none', topPocket: 'none', zipColor: '#b8bcc4', bottomPockets: 'none', bottomZip: 'none', bottomStripe: 'none', stripeColor: '#f5f7ff', trimColor: '#d9b43a', gfxSrc: 'none', gfxPos: 'chestC', gfxSize: 16, gfxText: 'CREW', gfxColor: '#ffd23f', gfxColor2: '#17141c', clothDirt: 0, clothAge: 0, lensColor: '#ffb347', eyewearFinish: 'auto', eyewearOpacity: 85, shoes: 'none', shoeColor: '#ff7a2f', soleColor: '#f4f1de', laceColor: '#f5f7ff', gloves: 'none', gloveColor: '#2a2f3a',
  longGun: 'none', longCarry: 'hands', gunFinish: 'black', gunStance: 'ready', gunScale: 1, gunExport: true, pistol: 'none', pistolFinish: 'black', beltKit: 'none', pads: 'none', protection: 'none',
  kitPadKnees: false, kitPadElbows: false, kitPadColor: '#343844', kitPodBelt: false, kitChest: false, kitScale: 1, kitMatchPattern: false, kitMaskFit: 1, kitLens: 'amber', maskFilterColor: '#34383c',
  packStrapColor:'#363a39',packStrapWidth:1,packChest:true,packChestHeight:.75,packSize:1,packHardware:'#91999d',beltWidth:1,beltHeight:0,beltBuckle:'auto',beltHardware:'#a1a6a8',beltThigh:false,beltThighCount:2,beltThighHeight:.32,bootHeight:1,bootFit:1,bootSole:1,bootHardware:'#92999d',bootSock:false,bootSockColor:'#d2cfc2',
  belt: 'none', beltColor: '#4a2f1f', stripes: 'none', stripeColor: '#dde84a',
  headgear: 'none', headColor: '#ff4b3a', headPattern: 'solid', headTrimColor: '#333438', headShieldColor: '#a8261d', headChinStrap: true, turnoutPadColor: '#232325', headEarInnerColor: '#efa2b9', headEarFur: false, capBack: false, hoodUp: false, sleeveRoll: false, tie: 'none', tieColor: '#7a1f2b', fireHood: 'none', fireHoodColor: '#c9b98f', faceMask: 'none', radioStrap: 'none', radioStrapColor: '#2b2622', hairFit: 'auto', hairCompression: 80, hairTiePosition: 'auto', headDetail: true, headNet: false, headMountedGoggles: false, headRiotShield: false, headRails: false, headLamp: false, headPatch: false, headEarpro: false, pack: 'none', packColor: '#ff7a2f', scarf: 'none', scarfColor: '#ff4fa3'
};
SIDE_KEYS.forEach(k => { DEFAULTS[k + '_L'] = 1; DEFAULTS[k + '_R'] = 1; });

/* ---------------- math + geometry helpers ---------------- */
function crom(p0, p1, p2, p3, s) {
  const s2 = s * s, s3 = s2 * s;
  return 0.5 * ((2 * p1) + (-p0 + p2) * s + (2 * p0 - 5 * p1 + 4 * p2 - p3) * s2 + (-p0 + 3 * p1 - 3 * p2 + p3) * s3);
}
function interpKeys(keys, y, idx) {
  const n = keys.length;
  if (y <= keys[0][0]) return keys[0][idx];
  if (y >= keys[n - 1][0]) return keys[n - 1][idx];
  let i = 0;
  while (y > keys[i + 1][0]) i++;
  const s = (y - keys[i][0]) / (keys[i + 1][0] - keys[i][0]);
  return crom(keys[Math.max(0, i - 1)][idx], keys[i][idx], keys[i + 1][idx], keys[Math.min(n - 1, i + 2)][idx], s);
}
function hash3(x, y, z) { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = smooth(x - xi), yf = smooth(y - yi), zf = smooth(z - zi);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  const x00 = lerp(c(0, 0, 0), c(1, 0, 0), xf), x10 = lerp(c(0, 1, 0), c(1, 1, 0), xf);
  const x01 = lerp(c(0, 0, 1), c(1, 0, 1), xf), x11 = lerp(c(0, 1, 1), c(1, 1, 1), xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}
const CAMO = [[0.16, 0.2, 0.09], [0.26, 0.3, 0.14], [0.1, 0.12, 0.07], [0.42, 0.36, 0.2]];
function camoColor(x, y, z) {
  const n = vnoise(x * 11, y * 11, z * 11) * 0.65 + vnoise(x * 27, y * 27, z * 27) * 0.35;
  return n < 0.4 ? CAMO[0] : n < 0.54 ? CAMO[1] : n < 0.68 ? CAMO[3] : CAMO[2];
}
function paintColors(geo, fn) {
  const p = geo.attributes.position.array, col = new Float32Array(p.length);
  for (let i = 0; i < p.length; i += 3) { const c = fn(p[i], p[i + 1], p[i + 2]); col[i] = c[0]; col[i + 1] = c[1]; col[i + 2] = c[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}

/* skin weights ------------------------------------------------------ */
function skinConst(geo, pairs) {
  const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  let tot = 0; pairs.forEach(p => tot += p[1]);
  for (let v = 0; v < n; v++) pairs.slice(0, 4).forEach((p, k) => { si[v * 4 + k] = p[0]; sw[v * 4 + k] = p[1] / tot; });
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return geo;
}
function tubeW(bd, tt, o) {
  const wp = bd.p >= 0 ? 0.5 * (1 - smooth(tt / 0.3)) : 0, wc = bd.c >= 0 ? 0.5 * smooth((tt - 0.7) / 0.3) : 0;
  o[0] = bd.b; o[1] = 1 - wp - wc; o[2] = bd.p >= 0 ? bd.p : 0; o[3] = wp; o[4] = bd.c >= 0 ? bd.c : 0; o[5] = wc; o[6] = 0; o[7] = 0;
}
function torsoW(B, y, o) {
  const bw = 0.045 * B.H, s1 = smooth((y - (B.J[1].y - bw)) / (2 * bw)), s2 = smooth((y - (B.J[2].y - bw)) / (2 * bw)), s3 = smooth((y - (B.J[3].y - bw)) / (2 * bw));
  o[0] = 0; o[1] = 1 - s1; o[2] = 1; o[3] = s1 * (1 - s2); o[4] = 2; o[5] = s2 * (1 - s3); o[6] = 3; o[7] = s3;
}

/* wrapped loft: rings x segments; wFn fills skin weights */
function loft(pf, rings, segs, o = {}) {
  const extra = (o.capA ? 1 : 0) + (o.capB ? 1 : 0);
  const nv = (rings + 1) * segs, total = nv + extra;
  const pos = new Float32Array(total * 3);
  const out = [0, 0, 0];
  let p = 0;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    for (let k = 0; k < segs; k++) { pf(t, (k / segs) * TAU, out); pos[p++] = out[0]; pos[p++] = out[1]; pos[p++] = out[2]; }
  }
  const ringCenter = j => {
    let cx = 0, cy = 0, cz = 0;
    for (let k = 0; k < segs; k++) { const i = (j * segs + k) * 3; cx += pos[i]; cy += pos[i + 1]; cz += pos[i + 2]; }
    return [cx / segs, cy / segs, cz / segs];
  };
  const idx = [];
  for (let j = 0; j < rings; j++) for (let k = 0; k < segs; k++) {
    const a = j * segs + k, b = j * segs + (k + 1) % segs, c = (j + 1) * segs + k, d = (j + 1) * segs + (k + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  const jm = Math.floor(rings / 2);
  const ia = (jm * segs) * 3, ib = (jm * segs + 1) * 3, ic = ((jm + 1) * segs) * 3;
  const e1 = [pos[ib] - pos[ia], pos[ib + 1] - pos[ia + 1], pos[ib + 2] - pos[ia + 2]];
  const e2 = [pos[ic] - pos[ia], pos[ic + 1] - pos[ia + 1], pos[ic + 2] - pos[ia + 2]];
  const nrm = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const cm = ringCenter(jm);
  const flip = (nrm[0] * (pos[ia] - cm[0]) + nrm[1] * (pos[ia + 1] - cm[1]) + nrm[2] * (pos[ia + 2] - cm[2])) < 0;
  let nextV = nv;
  const capT = [];
  if (o.capA) {
    const c = ringCenter(0), ci = nextV++; pos[ci * 3] = c[0]; pos[ci * 3 + 1] = c[1]; pos[ci * 3 + 2] = c[2]; capT[ci] = 0;
    for (let k = 0; k < segs; k++) idx.push(ci, (k + 1) % segs, k);
  }
  if (o.capB) {
    const c = ringCenter(rings), ci = nextV++; pos[ci * 3] = c[0]; pos[ci * 3 + 1] = c[1]; pos[ci * 3 + 2] = c[2]; capT[ci] = 1;
    const base = rings * segs;
    for (let k = 0; k < segs; k++) idx.push(ci, base + k, base + (k + 1) % segs);
  }
  if (flip) for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (o.wFn) {
    const si = new Uint16Array(total * 4), sw = new Float32Array(total * 4), w = new Array(8).fill(0);
    for (let v = 0; v < total; v++) {
      const t = v < nv ? Math.floor(v / segs) / rings : capT[v];
      o.wFn(t, pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2], w);
      for (let k = 0; k < 4; k++) { si[v * 4 + k] = w[k * 2]; sw[v * 4 + k] = w[k * 2 + 1]; }
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  }
  if (o.colorFn) paintColors(g, o.colorFn);
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* straight tube p0 -> p1, radius profile rFn(t), skinned with bind {p,b,c} */
function tube(p0, p1, rFn, bind, o = {}) {
  const t0 = o.t0 ?? 0, t1 = o.t1 ?? 1, off = o.off || 0;
  const { segs: qsg, dens } = qs(), segs = o.segs || qsg;
  const d = new THREE.Vector3().subVectors(p1, p0);
  const len = d.length(); d.normalize();
  const ref = Math.abs(d.z) < 0.9 ? V(0, 0, 1) : V(0, 1, 0);
  const u = new THREE.Vector3().crossVectors(d, ref).normalize();
  const v = new THREE.Vector3().crossVectors(d, u);
  const rings = Math.max(3, Math.round(len * (t1 - t0) * dens));
  const pf = (t, phi, out) => {
    const tt = lerp(t0, t1, t), r = Math.max(0.0006, rFn(tt) + off), c = Math.cos(phi) * r, s = Math.sin(phi) * r, l = len * tt;
    out[0] = p0.x + d.x * l + u.x * c + v.x * s;
    out[1] = p0.y + d.y * l + u.y * c + v.y * s;
    out[2] = p0.z + d.z * l + u.z * c + v.z * s;
  };
  return loft(pf, rings, segs, { capA: o.capA, capB: o.capB, colorFn: o.colorFn, wFn: (t, x, y, z, w) => tubeW(bind, lerp(t0, t1, t), w) });
}
function ell(cx, cy, cz, rx, ry, rz, o = {}) {
  const sg = o.segs || Math.max(8, Math.round(qs().segs * (o.detail || 1)));
  const g = new THREE.SphereGeometry(1, sg, Math.max(6, Math.round(sg / 2)), o.phiS || 0, o.phiL ?? TAU, o.thS || 0, o.thL ?? Math.PI);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0])));
  g.applyMatrix4(new THREE.Matrix4().compose(V(cx, cy, cz), q, V(rx, ry, rz)));
  return g;
}
function xfm(g, pos, rot, scale) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, 0, 0])));
  g.applyMatrix4(new THREE.Matrix4().compose(pos, q, scale || V(1, 1, 1)));
  return g;
}
function cyl(cx, cy, cz, r, h, o = {}) { return xfm(new THREE.CylinderGeometry(o.r2 ?? r, r, h, Math.max(10, Math.round(qs().segs * 0.5)), 1, o.open || false), V(cx, cy, cz), o.rot, o.scale); }
function box(cx, cy, cz, w, h, d, o = {}) { return xfm(new THREE.BoxGeometry(w, h, d), V(cx, cy, cz), o.rot); }
function tor(cx, cy, cz, R, r, o = {}) { return xfm(new THREE.TorusGeometry(R, r, 10, Math.max(12, Math.round(qs().segs * 0.6))), V(cx, cy, cz), o.rot, o.scale); }

/* ---------------- body measurements ---------------- */
function computeBody(S) {
  const bf = (S.bodyFat === undefined ? 0.5 : S.bodyFat) - 0.5;
  const H = S.height, mas = S.figure, fat = 0.82 + S.build * 0.55 + bf * 0.3, mus = S.muscle * (1 - bf * 0.8);
  const B = { H, mas, fat, mus };
  const g = (k, sd) => (S[k + '_' + sd] === undefined ? 1 : S[k + '_' + sd]);
  const shoesOn = S.shoes === 'boots' || S.shoes === 'sneakers';
  B.ankleH = H * (0.045 + (shoesOn ? 0.0075 : 0));
  B.thigh = {}; B.shin = {};
  for (const sd of ['L', 'R']) { B.thigh[sd] = 0.2425 * H * g('thLen', sd); B.shin[sd] = 0.2425 * H * g('shLen', sd); }
  B.hipY = B.ankleH + Math.max(B.thigh.L + B.shin.L, B.thigh.R + B.shin.R);
  const st = S.torsoLen; B.st = st;
  B.Y = f => B.hipY + (f - 0.53) * H * (f > 0.53 ? st : 1);
  const Y = B.Y;
  B.hs = S.headSize; B.F = H * B.hs;
  B.A = 0.046 * B.F; B.Bv = 0.065 * B.F; B.Cc = 0.058 * B.F;
  B.neckR = H * 0.033 * (0.9 + 0.1 * fat + 0.1 * mas) * S.neckThk;
  B.neckBase = Y(0.835);
  B.headO = Y(0.848) + 0.0285 * H * S.neckLen;
  B.headC = B.headO + 0.9 * B.Bv;
  B.shoulderHalf = H * (0.092 + 0.012 * mas) * S.shoulderW * Math.pow(fat, 0.12);
  B.hipHalf = H * 0.045 * S.hipsW * (1 + (1 - mas) * 0.1);

  const J = [];
  J[0] = V(0, B.hipY, 0); J[1] = V(0, Y(0.625), 0); J[2] = V(0, Y(0.72), 0); J[3] = V(0, B.neckBase, 0); J[4] = V(0, B.headO, 0);
  B.ua = {}; B.fa = {};
  for (const [sd, s] of [['L', 1], ['R', -1]]) {
    const o = IDX[sd];
    J[o.c] = V(s * 0.016 * H, Y(0.795), 0);
    J[o.u] = V(s * B.shoulderHalf, Y(0.812), 0);
    B.ua[sd] = 0.186 * H * g('uaLen', sd); B.fa[sd] = 0.146 * H * g('faLen', sd);
    J[o.f] = J[o.u].clone().add(V(s * B.ua[sd], 0, 0));
    J[o.h] = J[o.f].clone().add(V(s * B.fa[sd], 0, 0));
    J[o.t] = V(s * B.hipHalf, B.hipY, 0);
    J[o.s] = J[o.t].clone().add(V(0, -B.thigh[sd], 0));
    J[o.ft] = J[o.s].clone().add(V(0, -B.shin[sd], 0));
  }
  B.fin = {};
  const FL = [[0.020, 0.015, 0.012], [0.020, 0.012, 0.010], [0.022, 0.013, 0.010], [0.020, 0.012, 0.010], [0.015, 0.009, 0.009]];
  const FR = [[0.0085, 0.0075, 0.0065], [0.0062, 0.0056, 0.0050], [0.0062, 0.0056, 0.0050], [0.0060, 0.0054, 0.0048], [0.0054, 0.0048, 0.0043]];
  for (const [sd, s] of [['L', 1], ['R', -1]]) {
    const sc = g('handSz', sd), w = J[IDX[sd].h];
    const dirs = [V(s * 0.35, -0.12, 0.93).normalize(), V(s, 0, 0), V(s, 0, 0), V(s, 0, 0), V(s, 0, 0)];
    const bases = [V(s * 0.030, -0.004, 0.026), V(s * 0.066, 0, 0.0155), V(s * 0.068, 0, 0.005), V(s * 0.066, 0, -0.005), V(s * 0.062, 0, -0.0155)];
    B.fin[sd] = [];
    for (let f = 0; f < 5; f++) {
      let p = w.clone().add(bases[f].clone().multiplyScalar(H * sc)); const segs = [];
      for (let k = 0; k < 3; k++) {
        J[FI[sd][f][k]] = p.clone();
        const q = p.clone().addScaledVector(dirs[f], FL[f][k] * H * sc);
        segs.push({ a: p.clone(), b: q.clone(), r0: FR[f][k] * H * sc, r1: (k < 2 ? FR[f][k + 1] : FR[f][k] * 0.82) * H * sc });
        p = q;
      }
      B.fin[sd][f] = segs;
    }
  }
  B.J = J;

  const fa = Math.pow(fat, 0.75), fl = Math.pow(fat, 0.7);
  B.rUp = {}; B.rFo = {}; B.rTh = {}; B.rSh = {};
  for (const sd of ['L', 'R']) {
    const ut = g('uaThk', sd), ft = g('faThk', sd), tt = g('thThk', sd), sk = g('shThk', sd);
    B.rUp[sd] = t => H * ((lerp(0.0345, 0.0255, t) + mus * 0.005 * Math.sin(Math.PI * clamp(t * 1.05, 0, 1)) + ((S.bicepSz === undefined ? 1 : S.bicepSz) - 1) * 0.007 * Math.sin(Math.PI * clamp(t * 1.05, 0, 1))) * fa * ut);
    B.rFo[sd] = t => H * ((lerp(0.0255, 0.0165, Math.pow(t, 0.85)) + mus * 0.004 * Math.sin(Math.PI * clamp(t / 0.7, 0, 1))) * fa * ft);
    B.rTh[sd] = t => H * ((lerp(0.053, 0.034, Math.pow(t, 0.9)) + mus * 0.004 * Math.sin(Math.PI * t)) * fl * tt);
    B.rSh[sd] = t => H * ((lerp(0.034, 0.02, Math.pow(t, 0.7)) + (0.005 + mus * 0.005 + ((S.calfSz === undefined ? 1 : S.calfSz) - 1) * 0.008) * Math.exp(-Math.pow((t - 0.22) / 0.16, 2))) * fl * sk);
  }
  B.fArm = fa;

  const sh = (0.92 + 0.16 * mas) * Math.pow(fat, 0.55) * S.chestW;
  const wa = (0.95 + 0.08 * mas) * Math.pow(fat, 1.0) * S.waistW;
  const hp = (1.10 - 0.16 * mas) * Math.pow(fat, 0.8) * S.hipsW;
  const df = Math.pow(fat, 0.7), cd = S.chestD;
  const bust = S.bust * 0.03 + (1 - mas) * 0.010 + mus * 0.006 * mas;
  const belly = S.belly * 0.035 + Math.max(0, fat - 1) * 0.03 + bf * 0.04;
  const glute = S.glutes * 0.03 + (1 - mas) * 0.008 + bf * 0.015;
  const wh = lerp(hp, wa, 0.5), wc = lerp(wa, sh, 0.6);
  const keys = [
    [0.470, 0.090 * hp, 0.058 * df, 0.062 * df],
    [0.525, 0.100 * hp, 0.061 * df, (0.070 + glute) * df],
    [0.580, 0.082 * wh, 0.056 * df + belly * 0.6, 0.062 * df],
    [0.625, 0.074 * wa, 0.054 * df + belly, 0.056 * df],
    [0.690, 0.080 * wc, (0.060 * df + bust * 0.4) * cd, 0.056 * df * cd],
    [0.750, 0.090 * sh, (0.068 * df + bust) * cd, 0.058 * df * cd],
    [0.790, 0.092 * sh, (0.066 * df + bust * 0.6) * cd, 0.056 * df * cd],
    [0.820, 0.082 * sh, 0.054 * df, 0.050 * df],
    [0.835, 0.058 * sh, 0.042, 0.040],
    [0.848, B.neckR / H, B.neckR / H, B.neckR / H]
  ];
  B.torsoAt = y => {
    let yf = (y - B.hipY) / H; if (yf > 0) yf /= st;
    const f = 0.53 + yf;
    return { rx: H * interpKeys(keys, f, 1), zF: H * interpKeys(keys, f, 2), zB: H * interpKeys(keys, f, 3) };
  };
  return B;
}

function torsoLoft(B, y0, y1, off, o = {}) {
  const { segs, dens } = qs();
  const rings = Math.max(4, Math.round(Math.abs(y1 - y0) * dens));
  const pf = (t, phi, out) => {
    const y = lerp(y0, y1, t), R = B.torsoAt(y), of = typeof off === 'function' ? off(y) : off;
    const c = Math.cos(phi), s = Math.sin(phi), zr = sgnpow(s, 2 / 2.3);
    out[0] = (R.rx + of) * sgnpow(c, 2 / 2.3);
    out[1] = y;
    out[2] = zr > 0 ? zr * (R.zF + of) : zr * (R.zB + of);
  };
  return loft(pf, rings, segs, { capA: o.capA, capB: o.capB, colorFn: o.colorFn, wFn: (t, x, y, z, w) => torsoW(B, y, w) });
}

/* hand and foot are small clusters of ellipsoids */
function handGeos(wr, sx, grow, H, sz) {
  const out = [], q = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), sx * Math.PI / 2);
  const M = new THREE.Matrix4().compose(wr, q, V(sz, sz, sz));
  const add = (x, y, z, rx, ry, rz, rot) => { const e = ell(x * H, y * H, z * H, rx * H * grow, ry * H * grow, rz * H * grow, { detail: 0.5, rot }); e.applyMatrix4(M); out.push(e); };
  add(0, -0.034, 0, 0.0085, 0.034, 0.0235);
  for (const [z, len] of [[0.0155, 0.020], [0.005, 0.0225], [-0.005, 0.021], [-0.0155, 0.017]]) add(0, -(0.066 + len * 0.82), z, 0.0062, len, 0.0058, [-0.08, 0, 0]);
  add(0.0015, -0.05, 0.0285, 0.0066, 0.0205, 0.0072, [0.55, 0, 0]);
  return out;
}
function footGeos(an, grow, H, sz) {
  const k = grow * sz;
  return [
    ell(an.x, an.y - 0.019 * H * sz, an.z + 0.040 * H * sz, 0.034 * H * k, 0.028 * H * k, 0.082 * H * k, { detail: 0.6 }),
    ell(an.x, an.y - 0.030 * H * sz, an.z + 0.098 * H * sz, 0.033 * H * k, 0.017 * H * k, 0.040 * H * k, { detail: 0.5 })
  ];
}

/* ---------------- the whole figure ---------------- */
function buildBody(S, opts = {}) {
  DRAFT = !!opts.draft;
  const B = computeBody(S), H = B.H, J = B.J, Y = B.Y;
  const g = (k, sd) => (S[k + '_' + sd] === undefined ? 1 : S[k + '_' + sd]);
  const parts = [];
  const add = (geo, spec, skin) => {
    if (geo.attributes.uv) geo.deleteAttribute('uv');
    if (!geo.attributes.normal) geo.computeVertexNormals();
    if (typeof skin === 'number') skinConst(geo, [[skin, 1]]);
    else if (Array.isArray(skin)) skinConst(geo, skin);
    if (!geo.attributes.skinIndex) throw new Error('unskinned part ' + spec.name);
    if (spec.vc && !geo.attributes.color) paintColors(geo, camoColor);
    if (!spec.vc && geo.attributes.color) geo.deleteAttribute('color');
    parts.push({ geo, ...spec });
  };
  const addHead = (geo, spec) => { geo.translate(0, B.headC, 0); add(geo, spec, 4); };
  const SK = { name: 'Skin', kind: 'skin', ck: 'skin' };
  const F = B.F, A = B.A, Bv = B.Bv, Cc = B.Cc;
  const sides = [['R', -1], ['L', 1]];
  const addHand = (nm, sx, grow, spec) => {
    const o = IDX[nm], sc = g('handSz', nm), w = J[o.h], fs = Math.max(8, Math.round(qs().segs * 0.3));
    add(ell(w.x + sx * 0.034 * H * sc, w.y, w.z, 0.034 * H * sc * grow, 0.0085 * H * sc * grow, 0.0235 * H * sc * grow, { detail: 0.6 }), spec, o.h);
    add(ell(w.x + sx * 0.026 * H * sc, w.y - 0.004 * H * sc, w.z + 0.022 * H * sc, 0.017 * H * sc * grow, 0.0095 * H * sc * grow, 0.014 * H * sc * grow, { detail: 0.5 }), spec, o.h);
    for (let f = 0; f < 5; f++) B.fin[nm][f].forEach((sg, k) => {
      const i = FI[nm][f][k], bd = { p: k ? i - 1 : o.h, b: i, c: k < 2 ? i + 1 : -1 };
      add(tube(sg.a, sg.b, t => lerp(sg.r0, sg.r1, t) * grow, bd, { segs: fs }), spec);
      add(ell(sg.a.x, sg.a.y, sg.a.z, sg.r0 * grow, sg.r0 * grow, sg.r0 * grow, { segs: fs }), spec, k ? [[i - 1, 0.5], [i, 0.5]] : [[o.h, 0.5], [i, 0.5]]);
      if (k === 2) add(ell(sg.b.x, sg.b.y, sg.b.z, sg.r1 * grow, sg.r1 * grow, sg.r1 * grow, { segs: fs }), spec, i);
    });
  };

  /* ===== skin ===== */
  add(torsoLoft(B, Y(0.47), Y(0.848), 0, { capA: true, capB: true }), SK);
  add(tube(V(0, B.neckBase, 0), V(0, B.headC - 0.035 * F, 0), t => B.neckR * (1.02 - 0.08 * t), BD.neck), SK);

  const headSurf = (x, y) => Cc * Math.sqrt(Math.max(0, 1 - (x / A) * (x / A) - (y / Bv) * (y / Bv)));
  const jr = { x: 0.036 * F * S.jaw, y: 0.036 * F, z: 0.040 * F }, jc = { y: -0.03 * F, z: 0.012 * F };
  const jawSurf = (x, y) => { const v = 1 - (x / jr.x) * (x / jr.x) - ((y - jc.y) / jr.y) * ((y - jc.y) / jr.y); return v > 0 ? jc.z + jr.z * Math.sqrt(v) : -1; };
  const faceZ = (x, y) => Math.max(headSurf(x, y), jawSurf(x, y));
  addHead(ell(0, 0, 0, A, Bv, Cc), SK);
  addHead(ell(0, jc.y, jc.z, jr.x, jr.y, jr.z), SK);

  const dr = 0.040 * H * B.fArm * (1 + B.mus * 0.1);
  for (const [nm, sx] of sides) {
    const o = IDX[nm], sh = J[o.u], el = J[o.f], wr = J[o.h], hip = J[o.t], kn = J[o.s], an = J[o.ft];
    const rUp = B.rUp[nm], rFo = B.rFo[nm], rTh = B.rTh[nm], rSh = B.rSh[nm];
    add(ell(sh.x, sh.y, sh.z, dr, dr * 1.05, dr * 0.95), SK, [[o.c, 0.4], [o.u, 0.6]]);
    add(tube(sh, el, rUp, BD.ua[nm]), SK);
    add(ell(el.x, el.y, el.z, rUp(1) * 1.02, rUp(1) * 1.02, rUp(1) * 1.02), SK, [[o.u, 0.5], [o.f, 0.5]]);
    add(tube(el, wr, rFo, BD.fa[nm]), SK);
    add(ell(wr.x, wr.y, wr.z, rFo(1) * 1.02, rFo(1) * 1.02, rFo(1) * 1.02), SK, [[o.f, 0.5], [o.h, 0.5]]);
    if (S.gloves === 'none') addHand(nm, sx, 1, SK);
    add(ell(hip.x, hip.y, hip.z, rTh(0), rTh(0), rTh(0)), SK, [[0, 0.5], [o.t, 0.5]]);
    add(tube(hip, kn, rTh, BD.th[nm]), SK);
    add(ell(kn.x, kn.y, kn.z, rTh(1), rTh(1), rTh(1)), SK, [[o.t, 0.5], [o.s, 0.5]]);
    add(tube(kn, an, rSh, BD.sh[nm]), SK);
    add(ell(an.x, an.y, an.z, rSh(1), rSh(1), rSh(1)), SK, [[o.s, 0.5], [o.ft, 0.5]]);
    if (S.shoes === 'none') for (const fe of footGeos(an, 1, H, g('footSz', nm))) add(fe, SK, o.ft);
  }

  /* mannequin joint balls */
  if (S.jointBalls) {
    const JB = { name: 'JointBalls', kind: 'hard', ck: 'jointColor' };
    for (const [nm] of sides) {
      const o = IDX[nm];
      const ball = (j, r, a, b) => add(ell(J[j].x, J[j].y, J[j].z, r, r, r, { detail: 0.7 }), JB, [[a, 0.5], [b, 0.5]]);
      ball(o.f, B.rUp[nm](1) * 1.18, o.u, o.f); ball(o.h, B.rFo[nm](1) * 1.2, o.f, o.h);
      ball(o.s, B.rTh[nm](1) * 1.12, o.t, o.s); ball(o.ft, B.rSh[nm](1) * 1.25, o.s, o.ft);
      ball(o.t, B.rTh[nm](0) * 1.02, 0, o.t);
      add(ell(J[o.u].x, J[o.u].y, J[o.u].z, dr * 1.12, dr * 1.12, dr * 1.12, { detail: 0.7 }), JB, [[o.c, 0.4], [o.u, 0.6]]);
    }
    add(ell(0, B.neckBase + 0.005 * H, 0, B.neckR * 1.25, B.neckR * 1.1, B.neckR * 1.25, { detail: 0.7 }), JB, [[2, 0.5], [3, 0.5]]);
  }

  /* ===== face ===== */
  const full = S.faceDetail === 'full', metal = S.skinKind === 'metal';
  if (full) {
    for (const sx of [-1, 1]) addHead(ell(sx * A * 0.97, -0.004 * F, -0.004 * F, 0.0045 * F * S.earSize, 0.019 * F * S.earSize, 0.011 * F * S.earSize, { detail: 0.5 }), SK);
    const ex = 0.40 * A, ey = 0.08 * Bv, es = S.eyeSize;
    for (const sx of [-1, 1]) {
      const z = faceZ(sx * ex, ey);
      addHead(ell(sx * ex, ey, z - 0.0012 * F, 0.0105 * F * es, 0.0082 * F * es, 0.006 * F * es, { detail: 0.5 }), metal ? { name: 'EyeGlow', kind: 'glow', ck: 'eyeColor' } : { name: 'EyeWhite', kind: 'eye', c: '#f5f7ff' });
      if (!metal) {
        addHead(ell(sx * ex, ey - 0.0004 * F, z + 0.0032 * F, 0.0056 * F * es, 0.0056 * F * es, 0.003 * F, { detail: 0.4 }), { name: 'Iris', kind: 'eye', ck: 'eyeColor' });
        addHead(ell(sx * ex, ey - 0.0004 * F, z + 0.0058 * F, 0.0026 * F * es, 0.0026 * F * es, 0.0012 * F, { detail: 0.3 }), { name: 'Pupil', kind: 'eye', c: '#0a0a10' });
      }
      const by = ey + 0.0155 * F;
      addHead(ell(sx * ex, by, faceZ(sx * ex, by) + 0.001 * F, 0.0145 * F, 0.0028 * F, 0.004 * F, { detail: 0.4, rot: [0, 0, sx * 0.14] }), { name: 'Brow', kind: 'hair', ck: 'browColor' });
    }
    const ns = S.noseSize;
    addHead(ell(0, -0.011 * F, faceZ(0, -0.011 * F) + 0.0035 * F * ns, 0.0075 * F * ns, 0.02 * F * ns, 0.0095 * F * ns, { detail: 0.5 }), SK);
    addHead(ell(0, -0.026 * F, faceZ(0, -0.026 * F) + 0.0075 * F * ns, 0.0085 * F * ns, 0.0085 * F * ns, 0.0085 * F * ns, { detail: 0.5 }), SK);
    for (const sx of [-1, 1]) addHead(ell(sx * 0.0065 * F * ns, -0.024 * F, faceZ(sx * 0.0065 * F, -0.024 * F) + 0.0035 * F * ns, 0.0058 * F * ns, 0.0058 * F * ns, 0.006 * F * ns, { detail: 0.4 }), SK);
    const lip = { name: 'Lips', kind: 'skin', ck: 'lipColor' };
    addHead(ell(0, -0.043 * F, faceZ(0, -0.043 * F) + 0.0008 * F, 0.0135 * F, 0.0036 * F, 0.0055 * F, { detail: 0.5 }), lip);
    addHead(ell(0, -0.0505 * F, faceZ(0, -0.0505 * F) + 0.0008 * F, 0.0122 * F, 0.0043 * F, 0.0058 * F, { detail: 0.5 }), lip);
  }

  /* ===== hair ===== */
  const hairSpec = { name: 'Hair', kind: 'hair', ck: 'hairColor', double: true };
  const hideHair = ['fire', 'army', 'police', 'ninja', 'beanie', 'hardhat'].includes(S.headgear);
  if (!hideHair && S.hair !== 'none') {
    const cap = (sx, sy, sz, th) => addHead(ell(0, 0, 0, A * sx, Bv * sy, Cc * sz, { thL: th }), hairSpec);
    switch (S.hair) {
      case 'buzz': cap(1.02, 1.015, 1.02, 1.7); break;
      case 'caesar':
        cap(1.025, 1.075, 1.035, 1.64);
        addHead(ell(0, 0.033 * F, 0.98 * Cc, A * 0.83, 0.012 * F, 0.020 * F, { detail: 0.75 }), hairSpec); break;
      case 'short':
        cap(1.07, 1.06, 1.07, 1.82);
        addHead(ell(0, 0.040 * F, Cc * 0.97, A * 0.95, 0.018 * F, 0.016 * F, { detail: 0.6, rot: [-0.25, 0, 0] }), hairSpec); break;
      case 'long':
        cap(1.08, 1.07, 1.08, 1.9);
        addHead(ell(0, -0.09 * F, -0.024 * F, A * 1.08, 0.085 * F, 0.034 * F, { detail: 0.7 }), hairSpec);
        for (const sx of [-1, 1]) addHead(ell(sx * A * 1.0, -0.045 * F, 0.002 * F, 0.012 * F, 0.06 * F, 0.025 * F, { detail: 0.5 }), hairSpec); break;
      case 'ponytail':
        cap(1.07, 1.06, 1.07, 1.85);
        addHead(ell(0, -0.012 * F, -Cc * 1.1, 0.016 * F, 0.016 * F, 0.016 * F, { detail: 0.4 }), hairSpec);
        addHead(ell(0, -0.07 * F, -Cc * 1.12, 0.017 * F, 0.065 * F, 0.016 * F, { detail: 0.5 }), hairSpec); break;
      case 'bun':
        cap(1.06, 1.05, 1.06, 1.8);
        addHead(ell(0, Bv + 0.012 * F, -0.008 * F, 0.022 * F, 0.022 * F, 0.022 * F, { detail: 0.5 }), hairSpec); break;
      case 'mohawk':
        cap(1.015, 1.01, 1.015, 1.55);
        for (let i = 0; i < 9; i++) { const th = lerp(-1.0, 1.15, i / 8); addHead(ell(0, Bv * Math.cos(th) * 1.04 + 0.012 * F, Cc * Math.sin(th), 0.0065 * F, 0.028 * F, 0.013 * F, { detail: 0.4, rot: [th * 0.8, 0, 0] }), hairSpec); } break;
      case 'afro': addHead(ell(0, 0.02 * F, -0.005 * F, A * 1.6, Bv * 1.5, Cc * 1.5), hairSpec); break;
      case 'bob':
        cap(1.07, 1.06, 1.07, 1.85);
        addHead(ell(0, -0.012 * F, -0.004 * F, A * 1.16, Bv * 1.1, Cc * 1.15, { thS: 1.35, thL: 1.1, phiS: Math.PI * 0.82, phiL: Math.PI * 1.36 }), hairSpec); break;
    }
  }
  /* glasses */
  if (S.glasses !== 'none') {
    const ex = 0.40 * A, ey = 0.08 * Bv;
    const gs = { name: 'Glasses', kind: 'hard', ck: 'glassColor' };
    const lens = S.glasses === 'sun' ? { name: 'SunLens', kind: 'lens', c: '#101018', op: 0.92 } : { name: 'Lens', kind: 'lens', c: '#9fdcff' };
    if (S.glasses === 'round' || S.glasses === 'sun') {
      const rr = S.glasses === 'sun' ? 0.0175 : 0.0155;
      for (const sx of [-1, 1]) {
        addHead(tor(sx * ex, ey, faceZ(sx * ex, ey) + 0.005 * F, rr * F, 0.0016 * F), gs);
        if (S.glasses === 'sun') addHead(cyl(sx * ex, ey, faceZ(sx * ex, ey) + 0.0052 * F, rr * F, 0.0012 * F, { rot: [Math.PI / 2, 0, 0] }), lens);
      }
      addHead(box(0, ey + 0.002 * F, faceZ(0, ey) + 0.012 * F, 0.014 * F, 0.0025 * F, 0.0025 * F), gs);
      for (const sx of [-1, 1]) addHead(ell(sx * A * 0.98, ey, 0.012 * F, 0.0015 * F, 0.0015 * F, 0.046 * F, { detail: 0.3 }), gs);
    } else {
      addHead(ell(0, ey, 0, A * 1.05, 0.016 * F, Cc * 1.04, { thS: 1.2, thL: 0.7 }), { name: 'GoggleStrap', kind: 'cloth', c: '#17171f', double: true });
      for (const sx of [-1, 1]) {
        addHead(ell(sx * ex, ey, faceZ(sx * ex, ey) + 0.01 * F, 0.0215 * F, 0.0165 * F, 0.012 * F, { detail: 0.6 }), gs);
        addHead(ell(sx * ex, ey, faceZ(sx * ex, ey) + 0.0145 * F, 0.0175 * F, 0.0125 * F, 0.008 * F, { detail: 0.6 }), lens);
      }
    }
  }

  /* ===== headgear ===== */
  const hg = S.headgear, hard = { name: 'Headgear', kind: 'hard', ck: 'headColor', double: true };
  if (hg === 'fire') {
    addHead(ell(0, 0.006 * F, -0.002 * F, A * 1.13, Bv * 1.08, Cc * 1.13, { thL: 1.3 }), hard);
    addHead(ell(0, 0.026 * F, -0.012 * F, A * 1.38, 0.005 * F, Cc * 1.55, { detail: 0.9 }), hard);
    addHead(ell(0, -0.016 * F, -Cc * 0.8, A * 1.2, 0.034 * F, 0.03 * F, { detail: 0.7, rot: [0.25, 0, 0] }), hard);
    addHead(ell(0, 0.058 * F, Cc * 1.1, 0.021 * F, 0.03 * F, 0.006 * F, { detail: 0.6, rot: [-0.3, 0, 0] }), { name: 'Crest', kind: 'metal', c: '#d9d9de' });
    addHead(ell(0, Bv * 1.08 + 0.002 * F, 0, 0.0075 * F, 0.007 * F, Cc * 0.95, { detail: 0.6 }), hard);
  } else if (hg === 'hardhat') {
    addHead(ell(0, 0.008 * F, -0.002 * F, A * 1.1, Bv * 1.08, Cc * 1.1, { thL: 1.45 }), hard);
    addHead(ell(0, 0.02 * F, 0, A * 1.3, 0.004 * F, Cc * 1.38, { detail: 0.9 }), hard);
    addHead(ell(0, Bv * 1.08, 0, 0.0085 * F, 0.006 * F, Cc * 0.9, { detail: 0.6 }), hard);
  } else if (hg === 'army') {
    addHead(ell(0, 0.004 * F, -0.004 * F, A * 1.12, Bv * 1.07, Cc * 1.12, { thL: 1.72 }), hard);
    addHead(ell(0, 0.004 * F, -0.004 * F, A * 1.135, Bv * 1.085, Cc * 1.135, { thS: 1.15, thL: 0.12 }), { name: 'HelmetBand', kind: 'cloth', c: '#2a2f1c', double: true });
  } else if (hg === 'police') {
    addHead(ell(0, 0.034 * F, 0, A * 1.1, 0.03 * F, Cc * 1.1, { detail: 0.9 }), hard);
    addHead(ell(0, 0.012 * F, 0, A * 1.06, Bv, Cc * 1.06, { thS: 1.15, thL: 0.42 }), hard);
    addHead(ell(0, 0.026 * F, Cc * 1.05, A * 0.85, 0.0045 * F, 0.036 * F, { detail: 0.7, rot: [0.1, 0, 0] }), { name: 'Peak', kind: 'hard', c: '#101018' });
    addHead(ell(0, 0.040 * F, Cc * 1.12, 0.011 * F, 0.013 * F, 0.003 * F, { detail: 0.4 }), { name: 'Badge', kind: 'metal', c: '#e3c15a' });
  } else if (hg === 'cap') {
    addHead(ell(0, 0.006 * F, 0, A * 1.07, Bv * 1.06, Cc * 1.07, { thL: 1.4 }), hard);
    addHead(ell(0, 0.022 * F, Cc * 1.05 + 0.02 * F, A * 0.85, 0.004 * F, 0.046 * F, { detail: 0.7, rot: [0.1, 0, 0] }), hard);
  } else if (hg === 'beanie') {
    addHead(ell(0, 0.004 * F, -0.004 * F, A * 1.1, Bv * 1.09, Cc * 1.1, { thL: 1.75 }), hard);
    addHead(ell(0, 0.004 * F, -0.004 * F, A * 1.14, Bv * 1.13, Cc * 1.14, { thS: 1.4, thL: 0.4 }), hard);
    addHead(ell(0, Bv * 1.1, 0, 0.02 * F, 0.02 * F, 0.02 * F, { detail: 0.5 }), hard);
  } else if (hg === 'cowboy') {
    addHead(ell(0, 0.02 * F, 0, A * 1.08, Bv * 0.95, Cc * 1.08, { thL: 1.4 }), hard);
    addHead(ell(0, 0.024 * F, 0, A * 1.75, 0.004 * F, Cc * 2.0, { detail: 1 }), hard);
    addHead(ell(0, 0.02 * F, 0, A * 1.1, 0.012 * F, Cc * 1.1, { detail: 0.8 }), { name: 'HatBand', kind: 'cloth', c: '#2a1a10' });
  } else if (hg === 'tophat') {
    addHead(cyl(0, 0.07 * F, 0, A * 0.95, 0.09 * F), hard);
    addHead(ell(0, 0.027 * F, 0, A * 1.6, 0.004 * F, Cc * 1.7, { detail: 1 }), hard);
    addHead(cyl(0, 0.04 * F, 0, A * 0.97, 0.014 * F), { name: 'HatBand', kind: 'cloth', c: '#d92b2b' });
  } else if (hg === 'ninja') {
    addHead(ell(0, 0, 0, A * 1.06, Bv * 1.05, Cc * 1.06, { thL: 1.3 }), hard);
    addHead(ell(0, -0.002 * F, 0.002 * F, A * 1.07, Bv * 1.05, Cc * 1.15, { thS: 1.62, thL: Math.PI - 1.62 }), hard);
    addHead(ell(0, 0.002 * F, -Cc * 1.05, 0.014 * F, 0.012 * F, 0.02 * F, { detail: 0.4 }), hard);
  } else if (hg === 'bunny') {
    addHead(tor(0, 0.045 * F, 0, 1, 0.01 * F, { rot: [Math.PI / 2, 0, 0], scale: V(A * 1.05, Cc * 1.05, 1) }), hard);
    for (const sx of [-1, 1]) {
      addHead(ell(sx * 0.032 * F, Bv + 0.07 * F, -0.005 * F, 0.017 * F, 0.078 * F, 0.007 * F, { rot: [0, 0, sx * -0.18], detail: 0.6 }), hard);
      addHead(ell(sx * 0.032 * F, Bv + 0.07 * F, 0, 0.011 * F, 0.06 * F, 0.004 * F, { rot: [0, 0, sx * -0.18], detail: 0.5 }), { name: 'EarInner', kind: 'cloth', c: '#ffa6c9' });
    }
  }

  /* ===== clothing ===== */
  const off = f => f * H;
  const cfn = p => (p === 'camo' ? camoColor : null);
  let offT = 0, sleeves = 'none', hem = Y(0.56), flare = () => 0;
  if (S.top !== 'none') {
    const cfg = { tee: { o: 0.009, hem: 0.56, sl: 'short' }, long: { o: 0.009, hem: 0.55, sl: 'long' }, coat: { o: 0.016, hem: 0.44, sl: 'long' }, vest: { o: 0.012, hem: 0.58, sl: 'none' }, tank: { o: 0.007, hem: 0.56, sl: 'none' } }[S.top];
    offT = off(cfg.o); sleeves = cfg.sl; hem = Y(cfg.hem);
    if (S.top === 'coat') flare = y => H * 0.016 * smooth((Y(0.58) - y) / (0.14 * H));
    const tspec = { name: 'Top', kind: 'cloth', ck: 'topColor', double: true, vc: S.topPattern === 'camo', pat: S.topPattern };
    const cf = cfn(S.topPattern);
    add(torsoLoft(B, hem, Y(0.846), y => offT + flare(y), { colorFn: cf }), tspec);
    if (S.top === 'coat') add(tube(V(0, B.neckBase, 0), V(0, Y(0.886), 0), () => B.neckR + off(0.015), BD.neck, { colorFn: cf }), tspec);
    for (const [nm] of sides) {
      const o = IDX[nm], sh = J[o.u], el = J[o.f], wr = J[o.h], so = off(0.008);
      if (S.top !== 'tank') add(ell(sh.x, sh.y, sh.z, dr + so, (dr + so) * 1.05, (dr + so) * 0.95), tspec, [[o.c, 0.4], [o.u, 0.6]]);
      if (sleeves === 'short') add(tube(sh, el, B.rUp[nm], BD.ua[nm], { t1: 0.5, off: so, colorFn: cf }), tspec);
      if (sleeves === 'long') {
        const ao = S.top === 'coat' ? off(0.013) : so;
        add(tube(sh, el, B.rUp[nm], BD.ua[nm], { off: ao, colorFn: cf }), tspec);
        add(ell(el.x, el.y, el.z, B.rUp[nm](1) + ao, B.rUp[nm](1) + ao, B.rUp[nm](1) + ao), tspec, [[o.u, 0.5], [o.f, 0.5]]);
        add(tube(el, wr, B.rFo[nm], BD.fa[nm], { t1: 0.93, off: ao, colorFn: cf }), tspec);
      }
    }
  }
  let offP = 0;
  if (S.bottom !== 'none' && S.bottom !== 'miniskirt' && S.bottom !== 'skirt') {
    offP = off(S.bottom === 'shorts' ? 0.011 : 0.008);
    const pspec = { name: 'Bottom', kind: 'cloth', ck: 'bottomColor', double: true, vc: S.bottomPattern === 'camo', pat: S.bottomPattern };
    const cf = cfn(S.bottomPattern);
    add(torsoLoft(B, Y(0.455), Y(0.60), offP, { colorFn: cf }), pspec);
    for (const [nm] of sides) {
      const o = IDX[nm], hip = J[o.t], kn = J[o.s], an = J[o.ft], rTh = B.rTh[nm], rSh = B.rSh[nm];
      add(ell(hip.x, hip.y, hip.z, rTh(0) + offP, rTh(0) + offP, rTh(0) + offP), pspec, [[0, 0.5], [o.t, 0.5]]);
      add(tube(hip, kn, rTh, BD.th[nm], { off: offP, t1: S.bottom === 'shorts' ? 0.55 : 1, colorFn: cf }), pspec);
      if (S.bottom === 'pants') {
        add(ell(kn.x, kn.y, kn.z, rTh(1) + offP, rTh(1) + offP, rTh(1) + offP), pspec, [[o.t, 0.5], [o.s, 0.5]]);
        add(tube(kn, an, rSh, BD.sh[nm], { off: off(0.006), t1: 0.97, colorFn: cf }), pspec);
      }
    }
  }
  if (S.belt !== 'none') {
    const bo = Math.max(offT, offP, off(0.008)) + off(0.005);
    add(torsoLoft(B, Y(0.585), Y(0.612), bo), { name: 'Belt', kind: 'cloth', ck: 'beltColor', double: true });
    const R = B.torsoAt(Y(0.598));
    add(box(0, Y(0.598), R.zF + bo, 0.026 * H, 0.02 * H, 0.006 * H), { name: 'Buckle', kind: 'metal', c: '#d9c06a' }, 1);
  }
  if (S.scarf === 'scarf') {
    const sp = { name: 'Scarf', kind: 'cloth', ck: 'scarfColor', double: true };
    add(tube(V(0, B.neckBase - 0.012 * H, 0), V(0, B.neckBase + 0.036 * H, 0), t => B.neckR + off(0.012) + Math.sin(t * Math.PI) * off(0.006), BD.neck, { capA: false }), sp);
    add(box(0.012 * H, B.neckBase - 0.06 * H, B.torsoAt(B.neckBase).zF + off(0.008), 0.03 * H, 0.1 * H, 0.008 * H, { rot: [0, 0, 0.08] }), sp, 2);
  }
  if (S.shoes === 'boots' || S.shoes === 'sneakers') {
    const sp = { name: 'Shoes', kind: 'hard', ck: 'shoeColor', double: true };
    const sole = S.shoes === 'boots' ? '#14141a' : '#f1f3f7';
    for (const [nm] of sides) {
      const o = IDX[nm], an = J[o.ft], fs = g('footSz', nm), rSh = B.rSh[nm];
      for (const ge of footGeos(an, S.shoes === 'boots' ? 1.18 : 1.14, H, fs)) add(ge, sp, o.ft);
      add(ell(an.x, an.y - 0.0455 * H, an.z + 0.045 * H * fs, 0.037 * H * fs, 0.0065 * H, 0.088 * H * fs, { detail: 0.6 }), { name: 'Sole', kind: 'hard', c: sole }, o.ft);
      add(ell(an.x, an.y, an.z, rSh(1) + off(0.007), rSh(1) + off(0.007), rSh(1) + off(0.007)), sp, [[o.s, 0.5], [o.ft, 0.5]]);
      if (S.shoes === 'boots') add(tube(J[o.s], an, rSh, BD.sh[nm], { t0: 0.66, off: off(0.008) }), sp);
    }
  }
  if (S.gloves === 'gloves') {
    const gsp = { name: 'Gloves', kind: 'cloth', ck: 'gloveColor', double: true };
    for (const [nm, sx] of sides) {
      const o = IDX[nm];
      add(tube(J[o.f], J[o.h], B.rFo[nm], BD.fa[nm], { t0: 0.8, off: off(0.007) }), gsp);
      addHand(nm, sx, 1.17, gsp);
    }
  }
  if (S.stripes === 'firefighter') {
    const ss = { name: 'Stripes', kind: 'reflect', ck: 'stripeColor', double: true }, so = off(0.0035);
    if (S.top !== 'none') {
      for (const [y0, y1] of [[0.476, 0.489], [0.502, 0.515], [0.708, 0.722]]) if (Y(y0) > hem + 0.01) add(torsoLoft(B, Y(y0), Y(y1), y => offT + flare(y) + so, { capA: true, capB: true }), ss);
      for (const [nm] of sides) {
        const o = IDX[nm], sh = J[o.u], el = J[o.f], wr = J[o.h];
        if (sleeves === 'long') {
          const ao = (S.top === 'coat' ? off(0.013) : off(0.008)) + so;
          add(tube(sh, el, B.rUp[nm], BD.ua[nm], { t0: 0.55, t1: 0.63, off: ao, capA: true, capB: true }), ss);
          add(tube(el, wr, B.rFo[nm], BD.fa[nm], { t0: 0.34, t1: 0.42, off: ao, capA: true, capB: true }), ss);
          add(tube(el, wr, B.rFo[nm], BD.fa[nm], { t0: 0.5, t1: 0.58, off: ao, capA: true, capB: true }), ss);
        } else if (sleeves === 'short') add(tube(sh, el, B.rUp[nm], BD.ua[nm], { t0: 0.3, t1: 0.38, off: off(0.008) + so, capA: true, capB: true }), ss);
      }
    }
    if (S.bottom === 'pants') for (const [nm] of sides) {
      const o = IDX[nm];
      add(tube(J[o.s], J[o.ft], B.rSh[nm], BD.sh[nm], { t0: 0.58, t1: 0.66, off: off(0.006) + so, capA: true, capB: true }), ss);
      add(tube(J[o.s], J[o.ft], B.rSh[nm], BD.sh[nm], { t0: 0.76, t1: 0.84, off: off(0.006) + so, capA: true, capB: true }), ss);
    }
  }
  /* back packs ride on the chest bone */
  const zb = B.torsoAt(Y(0.72)).zB, pk = Math.max(offT, off(0.012));
  if (S.pack === 'tank') {
    const mt = { name: 'AirTank', kind: 'metal', ck: 'packColor' }, tz = -(zb + pk + 0.034 * H), cy = Y(0.745);
    for (const sx of [-1, 1]) {
      add(cyl(sx * 0.032 * H, cy, tz, 0.026 * H, 0.27 * H), mt, 2);
      add(ell(sx * 0.032 * H, cy + 0.135 * H, tz, 0.026 * H, 0.016 * H, 0.026 * H, { detail: 0.5 }), mt, 2);
      add(ell(sx * 0.032 * H, cy - 0.135 * H, tz, 0.026 * H, 0.016 * H, 0.026 * H, { detail: 0.5 }), mt, 2);
    }
    add(cyl(0, Y(0.9), tz, 0.006 * H, 0.04 * H), { name: 'TankValve', kind: 'metal', c: '#d9c06a' }, 2);
  } else if (S.pack === 'tactical' || S.pack === 'backpack') {
    const big = S.pack === 'backpack';
    add(box(0, Y(0.735), -(zb + pk + 0.036 * H), (big ? 0.2 : 0.17) * H, (big ? 0.24 : 0.2) * H, (big ? 0.09 : 0.07) * H), { name: 'Pack', kind: 'cloth', ck: 'packColor' }, 2);
    add(box(0, Y(0.80), -(zb + pk + (big ? 0.085 : 0.07) * H), 0.12 * H, 0.08 * H, 0.03 * H), { name: 'PackTop', kind: 'cloth', ck: 'packColor' }, 2);
  }
  return { parts, B, J };
}

/* ---------------- rig assembly (bones + merged skinned meshes) ---------------- */
function makeBones(J) {
  const bones = BONES.map(d => { const b = new THREE.Bone(); b.name = d.n; b.rotation.order = d.ord; return b; });
  BONES.forEach((d, i) => {
    if (d.p >= 0) { bones[d.p].add(bones[i]); bones[i].position.copy(J[i]).sub(J[d.p]); } else bones[i].position.copy(J[i]);
  });
  return bones;
}
/* posture adds small fixed offsets (degrees) on top of whatever pose is shown */
function postureOffsets(S) {
  const o = {};
  if (!S) return o;
  const c = S.postCurve || 0, s = S.postSlump || 0, h = S.postHead || 0, p = S.postPelvis || 0;
  const add = (n, i, v) => { if (!v) return; (o[n] = o[n] || [0, 0, 0])[i] += v; };
  add('Hips', 0, p * 12); add('Spine', 0, c * 7 - p * 8); add('Chest', 0, c * 12 + s * 6);
  add('Neck', 0, -c * 6 + h * 14); add('Head', 0, -c * 6 - s * 4 + h * 6);
  for (const sd of ['L', 'R']) { add('Clavicle_' + sd, 1, -s * 14); add('Clavicle_' + sd, 2, -s * 10); add('UpperArm_' + sd, 1, s * 8); }
  return o;
}
function applyPoseToBones(bones, J, pose, root, S) {
  const po = postureOffsets(S);
  BONES.forEach((d, i) => { const q = pose[d.n] || [0, 0, 0], a = po[d.n], e = poseEuler(d, a ? [q[0] + a[0], q[1] + a[1], q[2] + a[2]] : q); bones[i].rotation.set(e[0], e[1], e[2], d.ord); });
  bones[0].position.set(J[0].x + root[0], J[0].y + root[1], J[0].z + root[2]);
}
function mergeParts(parts) {
  const groups = new Map();
  for (const { geo, ...spec } of parts) {
    const key = [
      spec.kind, spec.ck || spec.c, !!spec.double, !!spec.vc, spec.pk, spec.ck2,
      spec.sh, spec.fk, spec.fab, spec.decal, spec.garmentGraphic?.join('/'),
      spec.tex === false, !!spec.cap, !!spec.locks, spec.fur, spec.op, spec.finish, spec.garmentLine, !!spec.morph
    ].join('|');
    if (!groups.has(key)) groups.set(key, { key, spec, geos: [] });
    groups.get(key).geos.push(geo);
  }
  const out = [];
  groups.forEach(g => {
    const merged = g.geos.length === 1 ? g.geos[0] : THREE.BufferGeometryUtils.mergeBufferGeometries(g.geos, false);
    if (!merged) throw new Error('merge failed for ' + g.key);
    g.geos.forEach(x => { if (x !== merged) x.dispose(); });
    if (g.geos.some(x => x.morphTargetsRelative)) merged.morphTargetsRelative = true;
    const mn = g.geos[0].morphAttributes.position; if (mn && merged.morphAttributes.position) merged.morphAttributes.position.forEach((a, i) => { a.name = mn[i].name; });
    out.push({ spec: g.spec, geo: merged });
  });
  return out;
}

/* ================= MakeHuman-based body (CC0 base mesh, morph targets, rig weights) ================= */
const MH = { ready: false, A: null, hdr: null, tix: {}, tstart: [], mods: [], modIx: {} };
async function mhLoad() {
  const z = Uint8Array.from(atob(window.MH_ASSET), c => c.charCodeAt(0));
  const buf = await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const hl = new DataView(buf).getUint32(0, true);
  const hdr = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  const start = 4 + hl, TY = { float32: Float32Array, uint16: Uint16Array, uint8: Uint8Array, int16: Int16Array, uint32: Uint32Array }, A = {};
  hdr.sections.forEach(s => { A[s.name] = new TY[s.dtype](buf, start + s.off, s.shape.reduce((a, b) => a * b, 1)); });
  let o = 0; hdr.targets.forEach((t, i) => { MH.tix[t.name] = i; MH.tstart[i] = o; o += t.n; });
  hdr.mods.forEach((m, i) => { MH.modIx[m.key] = i; });
  MH.A = A; MH.hdr = hdr; MH.mods = hdr.mods;
  await new Promise(res => { const im = new Image(); im.onload = () => { MH.eyeImg = im; res(); }; im.onerror = res; im.src = 'data:image/png;base64,' + window.MH_EYE; });
  MH.ready = true;
}
const mhClamp = (x, a, b) => Math.max(a, Math.min(b, x));
/* legacy size sliders -> morph modifiers. [modifier key (use {s} for l/r), gain] */
const LEG_SIDE = {
  uaLen: [['armslegs/{s}-upperarm-scale-vert-decr-incr', 2]],
  faLen: [['armslegs/{s}-lowerarm-scale-vert-decr-incr', 2]],
  handSz: [['armslegs/{s}-hand-scale-decr-incr', 2]],
  thLen: [['armslegs/{s}-upperleg-scale-vert-decr-incr', 2]],
  footSz: [['armslegs/{s}-foot-scale-decr-incr', 2]]
};
const LEG_BOTH = {
  chestW: [['torso/torso-scale-horiz-decr-incr', 2]], chestD: [['torso/torso-scale-depth-decr-incr', 2]], torsoLen: [['torso/torso-scale-vert-decr-incr', 2]],
  shoulderW: [['torso/torso-vshape-decr-incr', 1.4]], waistW: [['torso/torso-vshape-decr-incr', -1.2]], hipsW: [['hip/hip-scale-horiz-decr-incr', 2]],
  headSize: [['head/head-scale-depth-decr-incr', 1.6], ['head/head-scale-horiz-decr-incr', 1.6], ['head/head-scale-vert-decr-incr', 1.6]],
  neckLen: [['neck/neck-scale-vert-decr-incr', 1.2]], neckThk: [['neck/neck-scale-horiz-decr-incr', 2], ['neck/neck-scale-depth-decr-incr', 2]],
  jaw: [['chin/chin-width-decr-incr', 3]], earSize: [['ears/l-ear-scale-decr-incr', 2], ['ears/r-ear-scale-decr-incr', 2]],
  eyeSize: [['eyes/l-eye-scale-decr-incr', 2.5], ['eyes/r-eye-scale-decr-incr', 2.5]],
  noseSize: [['nose/nose-scale-horiz-decr-incr', 1.2], ['nose/nose-scale-vert-decr-incr', 1.2], ['nose/nose-scale-depth-decr-incr', 1.2]]
};
var BUST_GAIN = 0.62;
const LEG_ABS = {   /* -1..1 sliders: [key, gain] */
  belly: [['stomach/stomach-pregnant-decr-incr', 1]], bust: [['torso/torso-muscle-pectoral-decr-incr', 1]], glutes: [['buttocks/buttocks-volume-decr-incr', 1]]
};
function mhDetailValues(S) {
  const dv = {}, add = (k, v) => { if (MH.modIx[k] !== undefined) dv[k] = (dv[k] || 0) + v; };
  for (const k in LEG_BOTH) { const v = S[k] === undefined ? 1 : S[k]; LEG_BOTH[k].forEach(([m, g]) => add(m, (v - 1) * g)); }
  for (const k in LEG_SIDE) for (const sd of ['L', 'R']) {
    const v = S[k + '_' + sd] === undefined ? 1 : S[k + '_' + sd];
    LEG_SIDE[k].forEach(([m, g]) => add(m.replace('{s}', sd.toLowerCase()), (v - 1) * g));
  }
  for (const k in LEG_ABS) { const v = S[k] || 0; LEG_ABS[k].forEach(([m, g]) => add(m, v * g)); }
  const bi = S.bicepSz === undefined ? 1 : S.bicepSz, ca = S.calfSz === undefined ? 1 : S.calfSz;
  ['l', 'r'].forEach(s => { add(`armslegs/${s}-upperarm-muscle-decr-incr`, (bi - 1) * 1.5); add(`armslegs/${s}-lowerleg-muscle-decr-incr`, (ca - 1) * 1.5); });
  const mh = S.mh || {}; for (const k in mh) add(k, mh[k]);
  for (const k in dv) dv[k] = mhClamp(dv[k], -1, 1);
  return dv;
}
function mhTargetWeights(S) {
  const w = new Float32Array(MH.hdr.targets.length), put = (n, v) => { if (v > 1e-4) { const i = MH.tix[n]; if (i !== undefined) w[i] += v; } };
  const g = mhClamp(S.figure, 0, 1), age = mhClamp(S.mhAge || 0, 0, 1), bf = (S.bodyFat === undefined ? 0.5 : S.bodyFat) - 0.5;
  const mus = S.muscle < 0.25 ? S.muscle * 2 : 0.5 + (S.muscle - 0.25) / 0.75 * 0.5, mu = mhClamp(mus * (1 - bf * 0.6), 0, 1);
  const wt0 = S.build < 0.45 ? S.build / 0.9 : 0.5 + (S.build - 0.45) / 0.55 * 0.5, we = mhClamp(wt0 + bf * 0.35, 0, 1);
  const tri = x => x < 0.5 ? [1 - 2 * x, 2 * x, 0] : [0, 2 - 2 * x, 2 * x - 1];
  const gw = { female: 1 - g, male: g }, aw = { young: 1 - age, old: age }, mw = tri(mu), ww = tri(we);
  const MN = ['minmuscle', 'averagemuscle', 'maxmuscle'], WN = ['minweight', 'averageweight', 'maxweight'];
  for (const gn in gw) for (const an in aw) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) put(`universal-${gn}-${an}-${MN[i]}-${WN[j]}`, gw[gn] * aw[an] * mw[i] * ww[j]);
  /* breast size macro: negative = smaller, 0 = base, positive = larger (extrapolated past 1 for very large) */
  { const b = mhClamp(S.bust || 0, -1, 2) * BUST_GAIN, cw = b < 0 ? ['mincup', -b] : ['maxcup', b];
    if (cw[1] > 1e-4) for (const an in aw) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) put(`breast/female-${an}-${MN[i]}-${WN[j]}-${cw[0]}-averagefirmness`, gw.female * aw[an] * mw[i] * ww[j] * cw[1]); }
  const race = S.mhRace || [1, 1, 1], rs = race[0] + race[1] + race[2] || 1;
  ['african', 'asian', 'caucasian'].forEach((r, ri) => { for (const gn in gw) for (const an in aw) put(`${r}-${gn}-${an}`, race[ri] / rs * gw[gn] * aw[an]); });
  const dv = mhDetailValues(S);
  for (const k in dv) { const m = MH.mods[MH.modIx[k]], v = dv[k]; if (!m.lo) { if (m.hi) put(m.hi, Math.max(0, v)); } else { if (v < 0) put(m.lo, -v); else put(m.hi, v); } }
  return w;
}
function mhMorph(S) {
  const A = MH.A, tg = MH.hdr.targets, w = mhTargetWeights(S), pos = new Float32Array(A.base);
  for (let t = 0; t < tg.length; t++) {
    if (!w[t]) continue;
    const k = w[t] * tg[t].scale, st = MH.tstart[t], n = tg[t].n;
    for (let i = 0; i < n; i++) { const v = A.t_idx[st + i] * 3, d = (st + i) * 3; pos[v] += k * A.t_d[d]; pos[v + 1] += k * A.t_d[d + 1]; pos[v + 2] += k * A.t_d[d + 2]; }
  }
  return pos;
}
/* One eye texture per colour; a new one on every rebuild leaked graphics memory. */
const _eyeTex = new Map();
function mhEyeTexture(hex) {
  let t = _eyeTex.get(hex);
  if (!t) {
    if (_eyeTex.size >= 8) { const [k, old] = _eyeTex.entries().next().value; _eyeTex.delete(k); old.dispose(); }
    t = makeEyeTexture(hex); _eyeTex.set(hex, t);
  }
  return t;
}
function makeEyeTexture(hex) {
  const sz = 512, cv = document.createElement('canvas'); cv.width = cv.height = sz; const cx = cv.getContext('2d'), c = sz / 2, r = mhRng(11);
  const ir = new THREE.Color(hex), hsl = {}; ir.getHSL(hsl); const col = (l, s) => '#' + new THREE.Color().setHSL(hsl.h, mhClamp(hsl.s * s, 0, 1), mhClamp(l, 0, 1)).getHexString();
  /* sclera: off-white with soft shading toward the edge and faint veins */
  let g = cx.createRadialGradient(c, c, sz * 0.1, c, c, sz * 0.5); g.addColorStop(0, '#f6f4f1'); g.addColorStop(0.7, '#ece6e1'); g.addColorStop(1, '#cfc3bd'); cx.fillStyle = g; cx.fillRect(0, 0, sz, sz);
  cx.strokeStyle = 'rgba(190,90,85,0.18)'; cx.lineWidth = 1.2; for (let i = 0; i < 26; i++) { const a = r() * 6.283, d0 = sz * (0.3 + r() * 0.12); cx.beginPath(); cx.moveTo(c + Math.cos(a) * d0, c + Math.sin(a) * d0); cx.lineTo(c + Math.cos(a + (r() - 0.5) * 0.3) * (d0 + sz * (0.08 + r() * 0.1)), c + Math.sin(a + (r() - 0.5) * 0.3) * (d0 + sz * (0.08 + r() * 0.1))); cx.stroke(); }
  /* iris */
  const IR = sz * 0.27;
  g = cx.createRadialGradient(c, c, IR * 0.25, c, c, IR); g.addColorStop(0, col(hsl.l * 0.5 + 0.05, 0.9)); g.addColorStop(0.55, col(hsl.l * 0.9 + 0.08, 0.8)); g.addColorStop(0.9, col(hsl.l * 0.8 + 0.02, 1.1)); g.addColorStop(1, col(0.08, 0.8));
  cx.fillStyle = g; cx.beginPath(); cx.arc(c, c, IR, 0, 6.283); cx.fill();
  cx.save(); cx.beginPath(); cx.arc(c, c, IR * 0.98, 0, 6.283); cx.clip();
  for (let i = 0; i < 160; i++) { const a = r() * 6.283, d0 = IR * (0.28 + r() * 0.1), d1 = IR * (0.7 + r() * 0.3); cx.strokeStyle = r() < 0.5 ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.2)'; cx.lineWidth = 1 + r() * 1.6; cx.beginPath(); cx.moveTo(c + Math.cos(a) * d0, c + Math.sin(a) * d0); cx.lineTo(c + Math.cos(a) * d1, c + Math.sin(a) * d1); cx.stroke(); }
  cx.restore();
  /* limbal ring + pupil */
  cx.strokeStyle = 'rgba(10,12,16,0.75)'; cx.lineWidth = sz * 0.012; cx.beginPath(); cx.arc(c, c, IR * 0.99, 0, 6.283); cx.stroke();
  g = cx.createRadialGradient(c, c, 0, c, c, IR * 0.42); g.addColorStop(0, '#05060a'); g.addColorStop(0.85, '#05060a'); g.addColorStop(1, 'rgba(5,6,10,0)'); cx.fillStyle = g; cx.beginPath(); cx.arc(c, c, IR * 0.42, 0, 6.283); cx.fill();
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; return t;
}
/* planar uv for each eyeball: front of the eye (facing +Z) maps to the texture center */
function mhEyeUV(ep) {
  const n = ep.length / 3, uv = new Float32Array(n * 2), cs = { 0: [0, 0, 0, 0, 0], 1: [0, 0, 0, 0, 0] };
  for (let i = 0; i < n; i++) { const c = cs[ep[i * 3] < 0 ? 0 : 1]; c[0] += ep[i * 3]; c[1] += ep[i * 3 + 1]; c[2] += ep[i * 3 + 2]; c[3]++; }
  for (const k in cs) { const c = cs[k]; c[0] /= c[3]; c[1] /= c[3]; c[2] /= c[3]; }
  for (let i = 0; i < n; i++) { const c = cs[ep[i * 3] < 0 ? 0 : 1], dx = ep[i * 3] - c[0], dy = ep[i * 3 + 1] - c[1]; c[4] = Math.max(c[4], Math.hypot(dx, dy)); }
  for (let i = 0; i < n; i++) { const c = cs[ep[i * 3] < 0 ? 0 : 1], r = c[4] * 1.0; uv[i * 2] = 0.5 + (ep[i * 3] - c[0]) / (2 * r); uv[i * 2 + 1] = 0.5 + (ep[i * 3 + 1] - c[1]) / (2 * r); }
  return uv;
}
// Apply thickness in the plane perpendicular to each bone. The bind joints stay fixed.
function adjustLimbSizes(P, J, A, count, S) {
  const settings = new Map();
  const shinOffsets = new Map();
  for (const [side, arm, leg] of [['L', 6, 13], ['R', 10, 16]]) {
    for (const [bone, key] of [[arm, 'uaThk'], [arm + 1, 'faThk'], [leg, 'thThk'], [leg + 1, 'shThk']]) {
      const factor = S[key + '_' + side] ?? 1;
      if (factor !== 1) settings.set(bone, { origin: J[bone], axis: J[bone + 1].clone().sub(J[bone]).normalize(), factor });
    }
    const shin = leg + 1, ankle = leg + 2;
    const factor = S['shLen_' + side] ?? 1;
    if (factor !== 1) {
      const delta = J[ankle].clone().sub(J[shin]).multiplyScalar(factor - 1);
      shinOffsets.set(shin, { origin: J[shin], axis: J[ankle].clone().sub(J[shin]), delta });
      shinOffsets.set(ankle, { delta });
    }
  }
  if (!settings.size && !shinOffsets.size) return;
  const vertex = new THREE.Vector3(), radial = new THREE.Vector3(), change = new THREE.Vector3();
  for (let v = 0; v < count; v++) {
    vertex.fromArray(P, v * 3);
    change.set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      const bone = A.si[v * 4 + i], weight = A.sw[v * 4 + i];
      if (!weight) continue;
      const fit = settings.get(bone);
      if (fit) {
        radial.copy(vertex).sub(fit.origin);
        radial.addScaledVector(fit.axis, -radial.dot(fit.axis));
        change.addScaledVector(radial, (fit.factor - 1) * weight);
      }
      const shin = shinOffsets.get(bone);
      if (shin) {
        const along = shin.axis ? mhClamp(radial.copy(vertex).sub(shin.origin).dot(shin.axis) / shin.axis.lengthSq(), 0, 1) : 1;
        change.addScaledVector(shin.delta, along * weight);
      }
    }
    vertex.add(change).toArray(P, v * 3);
  }
  if (shinOffsets.size) {
    for (const [bone, offset] of shinOffsets) if (!offset.axis) J[bone].add(offset.delta);
    let ground = Infinity;
    for (let v = 0; v < count; v++) ground = Math.min(ground, P[v * 3 + 1]);
    for (let v = 0; v < count; v++) P[v * 3 + 1] -= ground;
    for (const joint of J) joint.y -= ground;
  }
}
// Correct the lateral-view elbow shelf in the source body before normals,
// clothing shells and bind geometry are created. Keep circumference and rig
// weights intact; displace the whole cross-section, not individual contours.
function alignArmDepth(P,J,A,count,H){
  const smooth=t=>{t=mhClamp(t,0,1);return t*t*(3-2*t);};
  for(const shoulder of [6,10]){
    const elbow=shoulder+1,wrist=shoulder+2,side=shoulder===6?1:-1;
    const start=J[shoulder].x,span=side*(J[wrist].x-start);
    if(span<.04*H)continue;
    const bins=20, samples=Array.from({length:bins+1},()=>[]);
    const weight=v=>{let w=0;for(let i=0;i<4;i++){const b=A.si[v*4+i];if(b===shoulder||b===elbow)w+=A.sw[v*4+i];}return w;};
    for(let v=0;v<count;v++){
      const t=side*(P[v*3]-start)/span;
      if(t<.10||t>.96||weight(v)<.55)continue;
      const q=Math.round(t*bins);
      samples[q].push(P[v*3+2]);
    }
    const centers=samples.map(a=>{if(a.length<4)return null;a.sort((x,y)=>x-y);const lo=a[Math.floor((a.length-1)*.12)],hi=a[Math.ceil((a.length-1)*.88)];return (lo+hi)/2;});
    const valid=centers.map((v,i)=>v===null?-1:i).filter(i=>i>=0);
    if(valid.length<5)continue;
    const near=(t)=>{let l=valid[0],r=valid[valid.length-1];for(const i of valid){if(i<=t)l=i;if(i>=t){r=i;break;}}return l===r?centers[l]:centers[l]+(centers[r]-centers[l])*(t-l)/(r-l);};
    const field=Array.from({length:bins+1},(_,i)=>(near(Math.max(0,i-1))+2*near(i)+near(Math.min(bins,i+1)))/4);
    const z0=near(4),z1=near(18);
    const shift=t=>{const q=mhClamp(t*bins,0,bins),i=Math.min(bins-1,Math.floor(q)),c=field[i]+(field[i+1]-field[i])*(q-i),u=mhClamp((t-.20)/.70,0,1),target=z0+(z1-z0)*u;
      return mhClamp((target-c)*.86,-.014*H,.014*H)*smooth((t-.12)/.18)*smooth((.98-t)/.14);};
    // The elbow and wrist joints share the same depth axis as the corrected
    // cross-sections. The wrist and shoulder remain fixed to preserve reach.
    const te=side*(J[elbow].x-start)/span, jointTarget=J[shoulder].z+(J[wrist].z-J[shoulder].z)*mhClamp(te,0,1);
    J[elbow].z+=mhClamp(jointTarget-J[elbow].z,-.014*H,.014*H);
    for(let v=0;v<count;v++){const t=side*(P[v*3]-start)/span;if(t<=.12||t>=.98)continue;const w=weight(v);if(w>.02)P[v*3+2]+=shift(t)*smooth(w);}
  }
}
function buildBodyMH(S, opts = {}) {
  if (S.mechHands === 'on') S = Object.assign({}, S, { gloves: 'none' });
  const A = MH.A, NB = MH.hdr.nBody, NR = MH.hdr.nRows, pos = mhMorph(S);
  let miny = 1e9, maxy = -1e9;
  for (let v = 0; v < NB; v++) { const y = pos[v * 3 + 1]; if (y < miny) miny = y; if (y > maxy) maxy = y; }
  const sc = S.height / (maxy - miny), H = S.height;
  const P = new Float32Array(NR * 3);
  for (let r = 0; r < NR; r++) { P[r * 3] = pos[r * 3] * sc; P[r * 3 + 1] = (pos[r * 3 + 1] - miny) * sc; P[r * 3 + 2] = pos[r * 3 + 2] * sc; }
  /* shoulder correction: keep the shoulder joint at a natural width for the body (the sex morphs push the female arm root too far out) */
  {
    const L = new Set([6, 7, 8]), R = new Set([10, 11, 12]); for (let i = 19; i < 34; i++) L.add(i); for (let i = 34; i < 49; i++) R.add(i);
    const rowsOf = bn => MH.hdr.boneRows[bn], mx = bn => { let x = 0; rowsOf(bn).forEach(r => x += P[r * 3]); return x / rowsOf(bn).length; };
    const cur = (mx(6) - mx(10)) / 2, sw0 = S.shoulderW === undefined ? 1 : S.shoulderW, target = 0.092 * H * (1 + (sw0 - 1) * 0.5), sh = mhClamp(cur - target, -0.09, 0.09);
    if (Math.abs(sh) > 1e-4) {
      for (let v = 0; v < NB; v++) { let d = 0; for (let k = 0; k < 4; k++) { const b = A.si[v * 4 + k], w = A.sw[v * 4 + k]; if (L.has(b)) d += w; else if (R.has(b)) d -= w; } if (d) P[v * 3] -= sh * d; }
      for (const bn of [...L, ...R]) rowsOf(bn).forEach(r => { P[r * 3] -= sh * (L.has(bn) ? 1 : -1); });
    }
  }
  const J = BONES.map((b, i) => {
    const rows = MH.hdr.boneRows[i], v = new THREE.Vector3();
    rows.forEach(r => v.add(new THREE.Vector3(P[r * 3], P[r * 3 + 1], P[r * 3 + 2]))); return v.multiplyScalar(1 / rows.length);
  });
  adjustLimbSizes(P, J, A, NB, S);
  alignArmDepth(P,J,A,NB,H);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(P.slice(0, NB * 3), 3));
  geo.setIndex(new THREE.BufferAttribute(new Uint16Array(A.tris), 1));
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(A.si), 4));
  geo.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(A.sw), 4));
  geo.computeVertexNormals();
  /* eyes */
  const eb = A.eb_idx, ew = A.eb_w, eo = A.eb_off, ne = eb.length / 3, ep = new Float32Array(ne * 3);
  for (let i = 0; i < ne; i++) for (let c = 0; c < 3; c++) {
    let x = 0; for (let k = 0; k < 3; k++) x += ew[i * 3 + k] * P[eb[i * 3 + k] * 3 + c];
    ep[i * 3 + c] = x + eo[i * 3 + c] * sc;
  }
  const eg = new THREE.BufferGeometry();
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('uv', new THREE.BufferAttribute(mhEyeUV(ep), 2));
  const et = new Uint16Array(A.etris); for (let i = 0; i < et.length; i += 3) { const t = et[i + 1]; et[i + 1] = et[i + 2]; et[i + 2] = t; }
  eg.setIndex(new THREE.BufferAttribute(et, 1));
  eg.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(ne * 4).map((_, i) => i % 4 === 0 ? 4 : 0), 4));
  eg.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(ne * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4));
  eg.computeVertexNormals();
  /* head metrics (for hair, hats, glasses) */
  let hx = 0, htop = -1e9, hz0 = 1e9, hz1 = -1e9, hbot = 1e9, cnt = 0;
  for (let v = 0; v < NB; v++) {
    if (A.si[v * 4] === 4 && A.sw[v * 4] > 0.6) {
      const y = P[v * 3 + 1]; if (y < J[4].y - 0.02 * H) continue;
      hx = Math.max(hx, Math.abs(P[v * 3])); htop = Math.max(htop, y); hbot = Math.min(hbot, y); hz0 = Math.min(hz0, P[v * 3 + 2]); hz1 = Math.max(hz1, P[v * 3 + 2]); cnt++;
    }
  }
  const B = { H, J, P, scale: sc, headTop: htop, headBot: hbot, headHalfW: hx, headZ0: hz0, headZ1: hz1, headC: (htop + J[4].y) / 2, Y: f => f * H, F: htop - J[4].y };
  const res = { B, J, parts: [{ geo, name: 'Skin', kind: 'skin', ck: 'skin' }, { geo: eg, name: 'Eyes', kind: 'eyemh', c: '#ffffff' }], pos: P };
  try { buildHairMH(S, res).forEach(p => res.parts.push(p)); } catch (e) { console.error('hair', e); }
  try { buildClothMH(S, res).forEach(p => res.parts.push(p)); } catch (e) { console.error('cloth', e); res.parts.push(...(res.clothParts || [])); }
  buildStreetGear(S,res).forEach(p=>res.parts.push(p));
  try { fitHairOverShoulders(res); } catch(e) { console.error('hair shoulder fit',e); }
  try { faceBuild(S, res); } catch (e) { console.error('face', e); }
  return res;
}
function fitHairOverShoulders(res){
  const cards=res.parts.filter(p=>p.locks||p.drape);if(!cards.length||!res.hairChains)return;
  const H=res.B.H,J=res.J,top=J[3].y+.035*H,base=J[2].y-.08*H,zc=J[2].z;
  const material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}),ray=new SliceRaycaster(),cache=new Map();
  const surfaces=res.parts.filter(p=>/^(Skin|TopB?|TopRib|Hood|HoodieCollar|HoodieRestingHood|VestShoulders|ArmorCollar|orbitHarnessRail|orbitHarnessRailEdge)$/.test(p.name)).map(p=>new THREE.Mesh(p.geo,material));
  surfaces.forEach(m=>{m.geometry=heightBand(m.geometry,base-.006*H,top+.006*H);});
  const depth=(x,y,sign)=>{
    const step=.005*H,ix=Math.round(x/step),iy=Math.round(y/step),key=[ix,iy,sign].join(':');
    if(!cache.has(key)){
      ray.set(new THREE.Vector3(ix*step,iy*step,zc+sign*H),new THREE.Vector3(0,0,-sign));
      const hits=ray.intersectObjects(surfaces,false),hit=hits.find(h=>Math.abs(h.point.z-zc)<.19*H);
      cache.set(key,hit?hit.point.z:null);
    }return cache.get(key);
  };
  for(const part of cards){
    const g=part.geo,a=g.attributes.position,uv=g.attributes.uv;
    for(let i=0;i<a.count;i++){
      const x=a.getX(i),y=a.getY(i),z=a.getZ(i);
      if(y>top||y<base||uv.getY(i)>.70)continue;
      const sign=z>=zc?1:-1, d=depth(x,y,sign);if(d===null)continue;
      const gap=.006*H,delta=sign*(d-z)+gap,fade=1-sstep(top-.035*H,top,y);
      if(delta>0)a.setXYZ(i,x,y,z+sign*Math.min(delta,.08*H)*fade);
    }a.needsUpdate=true;g.computeVertexNormals();
  }material.dispose();
}
/* ================= Hair and eyebrows: built on the real scalp and face surface ================= */
function mhRng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const sstep = (a, b, x) => { const t = mhClamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let _strandTex = null, _capTex = null, _browTex = null;
const _cardTextures=new Map();
function strandTex(layer='base') {
  if(_cardTextures.has(layer))return _cardTextures.get(layer);
  const w=256,h=512,cv=document.createElement('canvas');cv.width=w;cv.height=h;
  const cx=cv.getContext('2d'),r=mhRng(71+(layer==='mid'?31:layer==='fly'?67:0));
  const core=layer==='base'?.29:layer==='mid'?.16:0;
  if(core){
    const gr=cx.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#747474');gr.addColorStop(.45,'#cdcdcd');gr.addColorStop(1,'#dedede');cx.fillStyle=gr;
    cx.beginPath();cx.moveTo(w*(.5-core),0);cx.quadraticCurveTo(w*(.5-core),h*.67,w*.42,h*.95);cx.quadraticCurveTo(w*.5,h,w*.58,h*.95);cx.quadraticCurveTo(w*(.5+core),h*.67,w*(.5+core),0);cx.closePath();cx.fill();
  }
  if(layer==='curl'){
    cv.height=256;
    for(let i=0;i<46;i++){
      const g=Math.round(110+140*r()),a=r()*6.283,d=Math.sqrt(r())*.34*w,x=w/2+Math.cos(a)*d,y=128+Math.sin(a)*d,s=r()*6.283;
      cx.strokeStyle='rgb('+g+','+g+','+g+')';cx.lineWidth=5+5*r();cx.beginPath();cx.arc(x,y,13+17*r(),s,s+3.6+2.2*r());cx.stroke();
    }
    const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;_cardTextures.set(layer,t);return t;
  }
  const n=layer==='fly'?55:layer==='mid'?210:290;
  for(let i=0;i<n;i++){
    const x=(.045+.91*r())*w,end=h*(.80+.20*r()),d=(r()-.5)*10,g=Math.round(125+120*r());
    cx.strokeStyle='rgba('+g+','+g+','+g+','+(layer==='fly'?.95:.85+.15*r())+')';cx.lineWidth=layer==='fly'?.9+1.3*r():1.4+2*r();
    cx.beginPath();cx.moveTo(x,0);cx.bezierCurveTo(x+d,h*.32,x*.82+w*.09+d,h*.67,w*.5+(x-w*.5)*.36,end);cx.stroke();
  }
  const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding;tex.anisotropy=4;tex.minFilter=THREE.LinearMipmapLinearFilter;_cardTextures.set(layer,tex);return tex;
}
let _cardNormal=null;
function hairCardNormal(){
  if(_cardNormal)return _cardNormal;
  const cv=document.createElement('canvas');cv.width=256;cv.height=64;const ctx=cv.getContext('2d'),img=ctx.createImageData(256,64);
  for(let y=0;y<64;y++)for(let x=0;x<256;x++){const i=(y*256+x)*4,n=Math.sin(x*.85+.24*Math.sin(y*.12));img.data[i]=128+Math.round(34*n);img.data[i+1]=128;img.data[i+2]=250;img.data[i+3]=255;}
  ctx.putImageData(img,0,0);return _cardNormal=new THREE.CanvasTexture(cv);
}
function capTex() {    /* fine strand shading for the scalp cap (no alpha) */
  if (_capTex) return _capTex;
  const w = 256, h = 256, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), r = mhRng(11);
  cx.fillStyle = '#b8b8b8'; cx.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) { const g = 120 + r() * 135 | 0; cx.strokeStyle = `rgba(${g},${g},${g},0.55)`; cx.lineWidth = 0.7 + r() * 1.3; const x = r() * w; cx.beginPath(); cx.moveTo(x, 0); cx.lineTo(x + (r() - 0.5) * 8, h); cx.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return (_capTex = t);
}
function browTex() {
  if (_browTex) return _browTex;
  const w = 128, h = 64, cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d'), r = mhRng(5);
  for (let i = 0; i < 260; i++) {
    const x = r() * w, y = 8 + r() * (h - 16), len = 10 + r() * 16, a = (r() - 0.5) * 0.7, g = 150 + r() * 105 | 0;
    cx.strokeStyle = `rgba(${g},${g},${g},${0.6 + r() * 0.4})`; cx.lineWidth = 0.9 + r() * 0.9;
    cx.beginPath(); cx.moveTo(x, y); cx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len * 0.5); cx.stroke();
  }
  const t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; return (_browTex = t);
}
const HOOD_ON = S => !!((S.hoodUp && ['hoodie', 'rainjacket'].includes(S.top) && !['army', 'fire', 'hardhat', 'police', 'cowboy', 'tophat'].includes(S.headgear) && S.mechHead !== 'helmet') || S.fireHood === 'on');
const HAT_DROP = (hg, a) => { const c = Math.cos(a), t = Math.min(1, Math.max(0, (0.85 - c) / 0.7)), back = t * t * (3 - 2 * t); return hg === 'army' ? 0.034 * back + 0.010 * Math.max(0, -c) : hg === 'beanie' ? 0.024 * back : 0; };
const HAT_LVL = { cap: 0.02, beanie: 0.015, hardhat: 0.02, fire: 0.02, army: 0.02, police: 0.02, cowboy: 0.02, tophat: 0.02, ninja: 0.012, bunny: 0.02, beret: 0.03, bandana: 0.026, bucket: 0.02 };
const HAIR_STYLES = {
  none: null,
  caesar: { cap: 0.009, top: 1.5, locks: [{ n: 300, len: 0.038, zone: 'top', flow: 'fwd', w: 0.011 }] },
  sideshave: { cap: .006, top: 1.25, sweep: true, locks: [] },
  cropfade: { cap: .0055, top: 1.19, crop: true, locks: [] },
  dutchbraids: { cap: .0045, top: 1, braids: true, locks: [] },
  buzz: { cap: 0.0035, side: 0.0025, locks: [] },
  short: { cap: 0.012, top: 1.8, locks: [{ n: 240, len: 0.045, zone: 'top', flow: 'fwd', w: 0.012 }, { n: 160, len: 0.035, zone: 'side', flow: 'down', w: 0.012 }, { n: 140, len: 0.035, zone: 'back', flow: 'down', w: 0.013 }] },
  medium: { cap: 0.011, top: 1.3, locks: [{ n: 220, len: 0.10, zone: 'top', flow: 'sweep', w: 0.018 }, { n: 170, len: 0.09, zone: 'side', flow: 'down', w: 0.016 }, { n: 170, len: 0.10, zone: 'back', flow: 'down', w: 0.018 }] },
  long: { cap: 0.010, top: 1.2, locks: [{ n: 150, len: 0.32, zone: 'top', flow: 'down', w: 0.020 }, { n: 220, len: 0.42, zone: 'side', flow: 'down', w: 0.020 }, { n: 280, len: 0.48, zone: 'back', flow: 'down', w: 0.022 }] },
  bob: { cap: 0.010, top: 1.2, locks: [{ n: 120, len: 0.14, zone: 'top', flow: 'sweep', w: 0.020 }, { n: 200, len: 0.15, zone: 'side', flow: 'down', w: 0.020 }, { n: 210, len: 0.15, zone: 'back', flow: 'down', w: 0.021 }] },
  ponytail: { cap: 0.009, top: 1.1, tie: 'back', locks: [{ n: 460, len: 0.32, zone: 'all', flow: 'tail', w: 0.018 }] },
  pigtail: { cap: 0.009, top: 1.1, tie: 'twin', locks: [{ n: 380, len: 0.27, zone: 'all', flow: 'tail', w: 0.018 }] },
  bun: { cap: 0.009, top: 1.1, bun: true, locks: [] },
  mohawk: { cap: 0.0025, side: 0.0025, locks: [{ n: 90, len: 0.085, zone: 'strip', flow: 'up', w: 0.016 }] },
  afro: { cap: 0.04, top: 1.0, afro: true, locks: [] }
};
function buildHairMH(S, res) {
  const out = [], st = HAIR_STYLES[S.hair];
  const B = res.B, H = B.H, J = res.J, P = B.P, A = MH.A, NB = MH.hdr.nBody, pg = res.parts[0].geo, nrm = pg.attributes.normal.array;
  const hh = B.headTop - B.headBot, cy = (B.headTop + B.headBot) / 2, cz = (B.headZ0 + B.headZ1) / 2 - 0.004 * H, hw = B.headHalfW;
  const rr = { x: hw + 0.004, y: hh / 2 * 1.02, z: (B.headZ1 - B.headZ0) / 2 };
  const eyeC = (() => { const ep = res.parts[1].geo.attributes.position.array; let y = 0, z = 0, n = 0; for (let i = 0; i < ep.length; i += 3) { y += ep[i + 1]; z += ep[i + 2]; n++; } return { y: y / n, z: z / n }; })();
  const hlOff = (S.hairline || 0) * 0.02, lenK = S.hairLen === undefined ? 1 : S.hairLen, volK = S.hairVol === undefined ? 1 : S.hairVol;
  const faded=!!(st?.sweep||st?.crop);
  const shaveSide=S.hairShaveSide==='right'?-1:1;
  const fadeHeight=({low:.45,mid:.56,high:.69})[S.hairFadeHeight]??.56;
  const shavePanel=angle=>sstep(1.01,1.39,shaveSide*angle)*(1-sstep(2.43,2.99,shaveSide*angle));
  const fadeRegion=angle=>st?.sweep?shavePanel(angle):sstep(1.00,1.36,Math.abs(angle));
  const fadeBoundary=angle=>st?.sweep
    ? Math.max(.69,fadeHeight+.12)-.06*sstep(1.6,2.5,Math.abs(angle))
    : fadeHeight-.08*sstep(1.65,2.8,Math.abs(angle));
  // Keep the side of the face and the outer corner of the eyes clear.
  const eyeClearance=(y,z)=>Math.max(y-eyeC.y-.022*H,eyeC.z-.014*H-z);
  /* hairline height as a function of the angle around the head */
  const hairY = ang => {
    if(faded){
      const side=sstep(.93,1.35,Math.abs(ang)),back=sstep(1.65,2.87,Math.abs(ang));
      const edge=lerp(.75,.24,side)-.10*back;
      const denseEdge=lerp(edge,fadeBoundary(ang)+(st.sweep?.008:.035),fadeRegion(ang));
      return B.headBot+hh*denseEdge+hlOff*(1-side);
    }
    const a = Math.abs(ang), f = B.headBot + hh * (S.hair === 'caesar' ? 0.75 : 0.80) + hlOff, t = B.headBot + hh * 0.66, e = B.headBot + hh * 0.52, n = B.headBot + hh * 0.20;
    if (a < 0.55) return f; if (a < 1.2) return f + (t - f) * sstep(0.55, 1.2, a);
    if (a < 1.6) return t + (e - t) * sstep(1.2, 1.6, a); if (a < 2.2) return e + (n - e) * sstep(1.6, 2.2, a); return n;
  };
  const hgE = S.mechHead === 'helmet' && (!S.headgear || S.headgear === 'none') ? 'army' : HOOD_ON(S) && (!S.headgear || S.headgear === 'none') ? 'ninja' : S.headgear, hatOn = hgE && HAT_LVL[hgE] !== undefined && !['bunny','bunny_flop','cat','bandana'].includes(hgE), hatY = hatOn ? eyeC.y + HAT_LVL[hgE] * H : 1e9;
  const fit = S.hairFit || 'auto', tucked = hatOn && (fit === 'tucked' || hgE === 'ninja' || HOOD_ON(S)), compression = mhClamp((S.hairCompression ?? 80)/100,0,1), tie = S.hairTiePosition || 'auto';
  const shortFit = ['buzz','short','caesar','mohawk','sideshave','cropfade'].includes(S.hair), fittedTail = hatOn && S.hair === 'ponytail', tieTucked = hatOn && tie === 'tucked';
  const tieY = Math.min(hatY-0.012*H, cy + (tie==='low'?-0.22:tie==='rear'?0.12:-0.06)*hh);
  const vs = new Float32Array(NB).fill(-1), vang = new Float32Array(NB);
  const headMask = v => A.si[v * 4] === 4 && A.sw[v * 4] > 0.5 || (A.si[v * 4] === 3 && A.sw[v * 4] > 0.5 && P[v * 3 + 1] > B.headBot);
  for (let v = 0; v < NB; v++) {
    const y = P[v * 3 + 1]; if (y < B.headBot + hh * 0.15 || !headMask(v)) continue;
    const z=P[v*3+2],ang=Math.atan2(P[v*3],z-cz);
    vang[v]=ang;
    const aboveHairline=y-hairY(ang);
    vs[v]=faded?Math.min(aboveHairline,eyeClearance(y,z)):aboveHairline;
  }
  const rnd = mhRng((S.hairSeed || 3) * 977);
  const rgb = c => new THREE.Color(c);
  const base3 = rgb(S.hairColor), blend = S.hairBlend === 'on';
  const rootC = rgb(S.hairRoot || '#1f1209'), tipC = rgb(S.hairTip || '#a67b45'), hiC = rgb(S.hairHi || '#dcb888');
  const rootLen = S.hairRootLen ?? 0.25, tipStart = S.hairTipStart ?? 0.65, hiPow = S.hairHiPow ?? 0.4;
  const hairAt = (t, sv, ph) => {
    const fl = mhClamp(t + (sv - 0.5) * 0.2, 0, 1);
    const color = rootC.clone().lerp(base3, sstep(0, Math.max(0.01, rootLen), fl));
    color.lerp(tipC, sstep(tipStart, 1, fl));
    color.multiplyScalar(0.6 + 0.4 * sstep(0, 0.5, sv));
    const highlight = sstep(0.65, 0.95, mhClamp(sv + 0.12 * Math.sin(t * 9 + ph), 0, 1));
    return color.lerp(hiC, highlight * hiPow);
  };
  // glTF and the renderer both expect linear vertex colors.
  const capCol = (t, angle) => {
    if (!blend) return new THREE.Color(1, 1, 1);
    const strand = 0.5 + 0.5 * Math.sin(angle * 60 + Math.sin(angle * 17) * 3);
    return hairAt(t, strand, angle * 5).multiplyScalar(0.8).convertSRGBToLinear();
  };
  const fadeAt=(angle,y)=>{
    if(!faded)return 1;
    const height=(y-B.headBot)/hh,boundary=fadeBoundary(angle);
    const fullness=st.sweep?sstep(boundary-.022,boundary+.065,height):sstep(boundary-.14,boundary+.22,height);
    return lerp(1,fullness,fadeRegion(angle));
  };
  const skinColor=rgb(S.skin).convertSRGBToLinear();
  const fullHairColor=base3.clone().convertSRGBToLinear();
  const stubbleTint=new THREE.Color(...['r','g','b'].map(c=>mhClamp(fullHairColor[c]/Math.max(.001,skinColor[c]),.14,1)));
  const stubbleMask=(angle,y,z)=>{
    const height=(y-B.headBot)/hh;
    const nape=lerp(.25,.12,sstep(1.6,2.82,Math.abs(angle)));
    const coverage=sstep(nape,nape+.24,height)*sstep(0,.015*H,eyeClearance(y,z));
    return fadeRegion(angle)*coverage;
  };
  if(faded){
    // Shade the actual skin vertices so the shave inherits its lighting and pores.
    const colors=new Float32Array(pg.getAttribute('position').count*3).fill(1);
    for(let v=0;v<NB;v++){
      if(!headMask(v))continue;
      const x=P[v*3],y=P[v*3+1],z=P[v*3+2],angle=Math.atan2(x,z-cz);
      const height=(y-B.headBot)/hh,boundary=fadeBoundary(angle);
      const density=(.035+.15*sstep(boundary-.23,boundary+.055,height))*stubbleMask(angle,y,z);
      const tint=new THREE.Color(1,1,1).lerp(stubbleTint,density);
      colors.set(tint.toArray(),v*3);
    }
    pg.setAttribute('color',new THREE.BufferAttribute(colors,3));
    res.parts[0].vc=true;
  }
  /* ---- scalp cap ---- */
  if (st) {
    const cap = (v) => { const s = vs[v]; if (s <= -0.04) return 0; if (hatOn && (tucked || P[v * 3 + 1] > hatY - (0.012 + HAT_DROP(hgE, Math.atan2(P[v * 3], P[v * 3 + 2] - cz))) * H)) return 0.0012; if (s <= 0) return 0.0012; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2] - cz, el = mhClamp((y - cy) / (hh / 2), -1, 1);
      const topK = st.top ? 1 + (st.top - 1) * mhClamp(el + 0.2, 0, 1) : 1; const sideK = (st.side && Math.abs(el) < 0.55) ? st.side / st.cap : 1;
      const fade = S.hair === 'caesar' ? lerp(0.13, 1, sstep(0.55, 0.92, (y - B.headBot) / hh)) : 1;
      // Keep the Afro rooted at the hairline. Add volume along scalp normals,
      // with a tighter transition at the sides and back.
      const curl = st.afro ? 1 + 0.09 * Math.sin(x * 65) * Math.sin(y * 59) * Math.sin(z * 55) : 1;
      const rootFade = st.afro ? sstep(0.001, 0.042, s) : sstep(0, 0.018, s);
      const crown = st.afro ? lerp(0.92, 1.45, sstep(-0.12, 0.85, el)) : 1;
      const fitted = hatOn ? (fit==='natural'?0.85:1-0.7*compression) : S.headgear==='headphones' && Math.abs(x)>hw*0.75 && Math.abs(y-eyeC.y)<0.035*H ? 1-0.8*compression : 1;
      return (st.cap * volK * topK * sideK * fade * curl * crown) * rootFade * fitted * fadeAt(vang[v],y) + 0.0012; };
    const pos = [], uv = [], hc = [], sI = [], sW = [], idx = [], made = new Map(), EDGE = -0.0012;
    const corner=v=>{
      const t=cap(v), y=P[v*3+1], angle=vang[v];
      let color=capCol(mhClamp(1.5*(1-(y-B.headBot)/hh)-.05,0,1),angle);
      if(faded){
        const region=fadeRegion(angle),fullness=fadeAt(angle,y);
        const edge=sstep(0,.021*H,vs[v]);
        const density=lerp(1,fullness*edge,region);
        const skin=skinColor.clone().multiplyScalar(S.skinKind==='skin'?.8:1);
        skin.multiply(new THREE.Color().fromArray(pg.getAttribute('color').array,v*3));
        color=skin.lerp(blend?color:fullHairColor,density);
      }
      return {p:[0,1,2].map(c=>P[v*3+c]+nrm[v*3+c]*t),uv:[angle*1.2,(y-B.headBot)*14],c:[color.r,color.g,color.b]};
    };
    const add = (key, q) => { let k = made.get(key); if (k === undefined) { k = pos.length / 3; made.set(key, k); pos.push(...q.p); uv.push(...q.uv); hc.push(...q.c, 1); sI.push(4, 0, 0, 0); sW.push(1, 0, 0, 0); } return k; };
    for (let i = 0; i < A.tris.length; i += 3) {
      const tv = [A.tris[i], A.tris[i + 1], A.tris[i + 2]];
      if (!tv.every(v => vs[v] > -0.06) || !tv.some(v => vs[v] >= EDGE)) continue;
      const poly = [];
      for (let e = 0; e < 3; e++) {
        const u = tv[e], v = tv[(e + 1) % 3];
        if (vs[u] >= EDGE) poly.push(add(u, corner(u)));
        if ((vs[u] >= EDGE) !== (vs[v] >= EDGE)) {
          const lo = Math.min(u, v), hi = Math.max(u, v), f = (EDGE - vs[lo]) / (vs[hi] - vs[lo]), x = corner(lo), y = corner(hi), mix = (m, n) => m.map((val, j) => val + (n[j] - val) * f);
          poly.push(add(lo + ':' + hi, { p: mix(x.p, y.p), uv: mix(x.uv, y.uv), c: mix(x.c, y.c) }));
        }
      }
      for (let k = 1; k + 1 < poly.length; k++) idx.push(poly[0], poly[k], poly[k + 1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(hc, 4));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4));
    g.setIndex(idx); g.computeVertexNormals();
    out.push({ geo: g, name: 'HairCap', kind: 'hairmh', ck: 'hairColor', cap: true, fadeCap: faded });
  }
  /* ---- hair cards: parted drape for loose styles, combed scalp strands, gathered tails, curls ---- */
  if(st && !tucked && !(hatOn&&shortFit) && !tieTucked && (st.locks.length || st.bun || st.afro || faded || st.braids)){
    const medium=S.hair==='medium', loose=medium||['bob','long'].includes(S.hair), long=S.hair==='long', bob=S.hair==='bob', twin=st.tie==='twin';
    const scale=H/1.75, phase=(S.hairSeed||3)*.71, nk=J[3];
    const quality=typeof qs==='function'?qs().segs:48;
    // Auxiliary deform-only joints are appended to the existing skeleton.
    // The 49 body joints and saved pose indices remain unchanged.
    const flowing=loose||!!st.tie||(st.braids&&S.hairBraidEnds!=='tucked')||(st.sweep&&lenK>.70), chains=[];
    if(flowing)res.hairChains=chains;
    if(loose){
      const baseY=cy+hh*.07;
      const bottomY=long?B.headBot-.27*lenK*scale:bob?B.headBot+hh*.08-(lenK-1)*.085*scale:nk.y-(.045+(lenK-1)*.11)*scale;
      for(const [name,side,back] of [['Side_L',1,false],['Side_R',-1,false],['Back_L',1,true],['Back_R',-1,true]]){
        const joints=[];
        for(let k=0;k<4;k++){
          const t=k/3, x=side*hw*(back?.48:.97), z=cz-(back?rr.z*.94:rr.z*.20);
          joints.push([x,lerp(baseY,Math.min(baseY-.022*scale,bottomY),t),z]);
        }
        chains.push({name:'Hair_'+name,joints,side,tied:false});
      }
    }
    // Sample scalp radii in angular/elevation bins, excluding ears and face.
    const bins=Array.from({length:48},()=>Array(24).fill(0));
    for(let v=0;v<NB;v++){
      if(vs[v]<-.002)continue;
      const x=P[v*3],y=P[v*3+1],z=P[v*3+2]-cz,ang=Math.atan2(x,z),e=mhClamp((y-cy)/rr.y,-.98,.98);
      const ia=Math.min(47,Math.floor((ang+Math.PI)/(2*Math.PI)*48)),ie=Math.min(23,Math.floor((e+1)*12));
      const ratio=Math.hypot(x/rr.x,z/rr.z)/Math.max(.15,Math.sqrt(1-e*e));
      if(ratio<1.3)bins[ia][ie]=Math.max(bins[ia][ie],ratio);
    }
    const scalp=(a,e)=>{
      const ai=((a+Math.PI)/(2*Math.PI)*48%48+48)%48,ei=mhClamp((e+1)*12-.5,0,23);
      let sum=0,n=0;
      for(let da=-2;da<=2;da++)for(let de=-1;de<=1;de++){
        const v=bins[(Math.floor(ai)+da+48)%48][mhClamp(Math.round(ei)+de,0,23)];
        if(v>0){sum+=v;n++;}
      }
      return mhClamp(n?sum/n:1,.94,1.12);
    };
    const rootAt=(a,el,lift)=>{
      const r=Math.sqrt(Math.max(.0001,1-el*el)),fit=scalp(a,el);
      return new THREE.Vector3(Math.sin(a)*(rr.x*r*fit+lift),cy+rr.y*el+lift*Math.max(0,el),cz+Math.cos(a)*(rr.z*r*fit+lift));
    };
    // Directions over the head: angle around it and elevation, interpolated on the great circle.
    const dirOf=(a,el)=>{const r=Math.sqrt(Math.max(0,1-el*el));return new THREE.Vector3(Math.sin(a)*r,el,Math.cos(a)*r);};
    const slerp=(u,v,t)=>{const c=mhClamp(u.dot(v),-1,1),o=Math.acos(c);if(o<1e-4)return u.clone();const s=Math.sin(o);return u.clone().multiplyScalar(Math.sin((1-t)*o)/s).addScaledVector(v,Math.sin(t*o)/s);};
    const onScalp=(d,lift)=>rootAt(Math.atan2(d.x,d.z),mhClamp(d.y,-.995,.995),lift);
    const hairEl=(a,up)=>mhClamp((hairY(a)+up*scale-cy)/rr.y,-.9,.93);
    const layers={};
    const layerOf=key=>layers[key]||(layers[key]={pos:[],nrm:[],uv:[],col:[],si:[],sw:[],idx:[]});
    const tone=(t,i,u)=>blend?hairAt(t,.4+.35*Math.cos(i*.47+u*3+phase),phase).convertSRGBToLinear():null;
    const skinTo=(v,t,group)=>{
      if(!flowing||t===0)return [[4,0,0,0],[1,0,0,0]];
      const chain=chains[group],first=chain.joints[0][1],last=chain.joints[3][1];
      const f=(chain.tied?t:mhClamp((first-v.y)/Math.max(.001,first-last),0,1))*3;
      const k=Math.min(2,Math.floor(f)),b=f-k;
      const w=chain.tied?sstep(.06,.35,t):sstep(.15,.65,t)*sstep(first+.015*scale,first-.035*scale,v.y);
      const bi=BONES.length+group*4+k;
      return [[4,bi,bi+1,0],[1-w,w*(1-b),w*b,0]];
    };
    const groupOf=a=>Math.abs(a)>1.60?(a>=0?2:3):(a>=0?0:1);
    /* one ribbon along a path; out(c,s) gives the way its face points */
    const card=(key,path,wid,out,o)=>{
      const L=layerOf(key),rows=path.length-1,cols=o.cols||4,base=L.pos.length/3;
      for(let s=0;s<=rows;s++){
        const t=s/rows,c=path[s],tan=path[Math.min(rows,s+1)].clone().sub(path[Math.max(0,s-1)]).normalize();
        const normal=out(c,s).normalize();
        let across=new THREE.Vector3().crossVectors(tan,normal);if(across.lengthSq()<1e-8)across.set(1,0,0);across.normalize();
        normal.crossVectors(across,tan).normalize();
        const w=wid*(1-(o.taper===undefined?.6:o.taper)*sstep(.7,1,t))*(.8+.2*sstep(0,.16,t));
        for(let q=0;q<=cols;q++){
          const u=q/cols,k=u*2-1,v=c.clone().addScaledVector(across,k*w/2).addScaledVector(normal,w*.12*(1-k*k));
          L.pos.push(v.x,v.y,v.z);L.uv.push(u,1-t);
          const cc=tone(t,o.i,u)||new THREE.Color(1,1,1).multiplyScalar(o.shade*(.78+.22*sstep(0,.5,t)));
          L.col.push(cc.r,cc.g,cc.b);
          const [si,sw]=skinTo(v,o.weigh===false?0:o.weight?o.weight(t):t*(o.lengthFraction??1),o.group??groupOf(o.a));L.si.push(...si);L.sw.push(...sw);
        }
      }
      for(let s=0;s<rows;s++)for(let q=0;q<cols;q++){const a=base+s*(cols+1)+q,b=a+cols+1;L.idx.push(a,a+1,b,a+1,b+1,b);}
    };
    const radial=c=>new THREE.Vector3(c.x/(rr.x*rr.x),Math.max(-.2*rr.y,c.y-cy)/(rr.y*rr.y),(c.z-cz)/(rr.z*rr.z));
    const shade=()=>.74+.4*rnd();
    const dens=(.8+quality/240);

    if(loose){
      const FACE=.98;
      const hemFor=a=>{
        const aa=Math.abs(a),back=sstep(1.5,2.6,aa);
        if(long)return B.headBot-(.17+.09*back)*lenK*scale;
        if(bob)return B.headBot+hh*.10-(lenK-1)*.085*scale+.012*scale*(1-back);
        const face=B.headBot-.018*scale;
        const shoulder=nk.y-(.040+(lenK-1)*.11)*scale;
        return lerp(face,shoulder,sstep(FACE,1.88,aa))-.018*back*scale;
      };
      const partX=S.hair==='medium'?.32:0;               /* parting, in head half-widths */
      const under=a=>hatOn?mhClamp((hatY-HAT_DROP(hgE,a)*H-cy-.009*scale)/rr.y,-.1,.93):null;
      /* a drape: comb from the root over the skull to the side, then fall straight */
      const drape=(root,a,lift,endY,rows,wave)=>{
        const side=dirOf(a,medium?lerp(.22,-.07,sstep(FACE,Math.PI,Math.abs(a))):.02),path=[];
        const arc=[];let len=0,prev=onScalp(root,lift);
        for(let k=0;k<=12;k++){const d=slerp(root,side,k/12),p=onScalp(d,lift+.004*volK*scale*Math.sin(Math.PI*k/14));len+=p.distanceTo(prev);prev=p;arc.push([len,p]);}
        const low=arc[12][1],fall=Math.max(0,low.y-endY),total=len+fall;
        for(let s=0;s<=rows;s++){
          const l=total*s/rows;let p;
          if(l<=len){let k=1;while(k<12&&arc[k][0]<l)k++;const q=arc[k-1],w=arc[k];p=q[1].clone().lerp(w[1],mhClamp((l-q[0])/Math.max(1e-6,w[0]-q[0]),0,1));}
          else{
            const f=(l-len)/Math.max(1e-6,fall);p=low.clone();p.y=low.y-(l-len);
            const tuck=(bob?.020:long?.006:.014)*scale*sstep(.45,1,f);
            p.x-=Math.sin(a)*tuck;p.z-=Math.cos(a)*tuck;
            if(medium){
              const frame=1-sstep(FACE,2.1,Math.abs(a));
              p.z+=(.025*frame-.020*(1-frame))*scale*sstep(.15,1,f);
              p.x+=Math.sign(a)*.018*scale*Math.sin(Math.PI*f)*volK;
              if(p.y<nk.y)p.x+=Math.sign(a)*.024*scale*sstep(0,.065*scale,nk.y-p.y);
            }
          }
          p.x+=Math.cos(a)*wave*Math.sin(s/rows*7+a*5);p.z-=Math.sin(a)*wave*Math.sin(s/rows*7+a*5);
          if(p.y<nk.y&&long){
            const aa=Math.abs(a),f=sstep(0,.065*H,nk.y-p.y);
            if(aa>1.45)p.z=lerp(p.z,Math.min(p.z,J[2].z-.058*H-lift*.4),f);
            else p.z=lerp(p.z,Math.max(p.z,J[2].z+.043*H+lift*.4),f*sstep(0,.045*H,nk.y-p.y));
          }
          if(hatOn)p.y=Math.min(p.y,hatY-HAT_DROP(hgE,a)*H-.004*scale);
          path.push(p);
        }
        return path;
      };
      const rootFor=(sg,v,a)=>{
        if(hatOn)return dirOf(a,under(a));
        /* v runs from the front hairline (0) back along the parting to the crown (1) */
        const el0=hairEl(0,.004),front=dirOf(0,el0),crown=dirOf(Math.PI,.93);
        const d=slerp(front,crown,v);d.x=partX*Math.sqrt(Math.max(0,1-d.y*d.y))*(1-.6*v)+sg*.035;return d.normalize();
      };
      const rows=26;
      for(const layer of [{key:'base',n:34,w:.036,lift:.0045},{key:'mid',n:30,w:.024,lift:.0075},{key:'fly',n:10,w:.011,lift:.010}]){
        for(const sg of [1,-1]){
          const n=Math.round(layer.n*dens);
          for(let i=0;i<n;i++){
            const v=mhClamp((i+.25+.5*rnd())/n,0,1);
            const aa=lerp(FACE+.03,Math.PI,Math.pow(v,.9)),a=sg*aa;
            const lift=(layer.lift+.0012*rnd())*scale*volK;
            const endY=hemFor(a)+(rnd()-.5)*(bob?.006:medium?.035:.016)*scale+(medium?(layer.key==='mid'?.023:layer.key==='fly'?.045:0)*scale:0)-(layer.key==='fly'?.006*scale:0);
            const path=drape(rootFor(sg,v,a),a,lift,endY,rows,(long?.0028:.0016)*scale);
            card(layer.key,path,layer.w*scale*volK*(.85+.3*rnd()),radial,{a,i,shade:shade(),taper:bob?.3:.55});
          }
        }
      }
      /* a closed layer underneath, so no gap shows skin or background between cards */
      {
        const L=layerOf('under'),NA=72,NR=22,base=L.pos.length/3;
        for(let i=0;i<=NA;i++){
          const a0=lerp(FACE+.1,2*Math.PI-FACE-.1,i/NA),a=Math.atan2(Math.sin(a0),Math.cos(a0)),aa=Math.abs(a);
          const root=hatOn?dirOf(a,under(a)):slerp(dirOf(a,.6),dirOf(Math.PI,.96),sstep(FACE,Math.PI,aa));
          const path=drape(root,a,.0026*scale*volK,hemFor(a)+(bob?.010:medium?.017:.035)*scale,NR,0);
          for(let s=0;s<=NR;s++){
            const t=s/NR,v=path[s],n=radial(v).normalize();
            L.pos.push(v.x,v.y,v.z);L.nrm.push(n.x,n.y,n.z);L.uv.push(i/NA*7,1-t);
            const cc=blend?hairAt(t,.5+.4*Math.sin(i*1.7),phase).convertSRGBToLinear():new THREE.Color(.72,.72,.72);
            L.col.push(cc.r,cc.g,cc.b,1);const [si,sw]=skinTo(v,t,groupOf(a));L.si.push(...si);L.sw.push(...sw);
          }
        }
        for(let i=0;i<NA;i++)for(let s=0;s<NR;s++){const p=base+i*(NR+1)+s,q=p+NR+1;L.idx.push(p,p+1,q,p+1,q+1,q);}
      }
      /* bob: blunt fringe. medium and long: strands lying along the parting over the forehead */
      if(!hatOn){
        const nF=Math.round(30*dens);
        for(let i=0;i<nF;i++){
          const u=(i+.5)/nF*2-1,a=u*.95,path=[];
          if(bob){
            const root=dirOf(Math.PI,.96),tip=dirOf(a,mhClamp((eyeC.y+.026*scale+.004*scale*u*u-cy)/rr.y,-.2,.9));
            for(let s=0;s<=16;s++){const d=slerp(root,tip,.2+.8*s/16);path.push(onScalp(d,(.006+.002*(i%2)+.003*Math.sin(Math.PI*s/16))*scale*volK));}
            card(i%2?'base':'mid',path,.022*scale*volK,radial,{a,i,shade:shade(),taper:.35,weigh:false});
          }else{
            const sg=u>partX?1:-1,w=Math.abs(u);
            const root=rootFor(sg,.04+.3*rnd(),a),tip=dirOf(sg*(FACE+.12),mhClamp(hairEl(FACE,.012)-.25*w,-.3,.7));
            for(let s=0;s<=16;s++){const d=slerp(root,tip,s/16);path.push(onScalp(d,(.005+.003*rnd()*0+.004*Math.sin(Math.PI*s/16))*scale*volK));}
            card(i%2?'base':'mid',path,.022*scale*volK,radial,{a:sg*.9,i,shade:shade(),taper:.5,weigh:false});
          }
        }
      }
    }

    /* strands lying on the skull, from the hairline to a tie or bun, or from the crown outward */
    const combTo=(goal,a,key,wid,i,t0,t1)=>{
      const start=dirOf(a,hairEl(a,.006)),path=[];
      for(let s=0;s<=12;s++){const q=lerp(t0,t1,s/12);path.push(onScalp(slerp(start,goal,q),(.0022+.0018*Math.sin(Math.PI*s/12)+(key==='mid'?.0012:0))*scale*volK));}
      card(key,path,wid,radial,{a,i,shade:shade(),taper:.45,weigh:false});
    };
    const tieEl=hatOn?mhClamp((tieY-cy)/rr.y,-.8,.8):(tie==='low'?-.36:tie==='rear'?.55:.22);
    const pigtailEl=hatOn?tieEl:tie==='low'?-.30:tie==='rear'?.43:.64;
    const pigtailAngle=hatOn||tie==='rear'?2.13:1.86;
    const ties=twin?[dirOf(pigtailAngle,pigtailEl),dirOf(-pigtailAngle,pigtailEl)]:[dirOf(Math.PI,tieEl)];
    const bunDir=dirOf(Math.PI,hatOn?tieEl:.8);
    if((st.tie||st.bun)&&!hatOn){
      const n=Math.round(92*dens);
      for(let i=0;i<n;i++){
        const a=(i+rnd())/n*2*Math.PI-Math.PI;
        const goal=st.bun?bunDir:twin?ties[a>=0?0:1]:ties[0];
        combTo(goal,a,i%2?'base':'mid',.017*scale*(.8+.4*rnd()),i,0,.98);
        if(i%3===0)combTo(goal,a+.04,'base',.02*scale,i,.3+.2*rnd(),.99);
      }
    }
    if(st.tie){
      const len=st.locks[0].len*lenK*scale,R=(twin?.027:.040)*volK*scale;
      ties.forEach((d,ti)=>{
        const T=onScalp(d,.004*scale),n=radial(T).normalize(),sd=twin?(ti?-1:1):0;
        const p1=T.clone().addScaledVector(n,.055*scale);
        if(twin&&!hatOn){
          p1.x+=sd*.027*scale;
          p1.y+=.016*scale;
        }
        const p2=T.clone().addScaledVector(n,.060*scale);p2.y-=len*.45;p2.x+=sd*.030*scale;
        const p3=T.clone().addScaledVector(n,.030*scale);p3.y-=len;p3.x+=sd*.040*scale;
        const centre=t=>{const m=1-t;return T.clone().multiplyScalar(m*m*m).addScaledVector(p1,3*m*m*t).addScaledVector(p2,3*m*t*t).addScaledVector(p3,t*t*t);};
        chains.push({name:twin?(ti?'Hair_Tail_R':'Hair_Tail_L'):'Hair_Ponytail',
          joints:[.07,.34,.67,1].map(t=>centre(t).toArray()),side:sd,tied:true});
        const sideV=new THREE.Vector3(Math.cos(Math.atan2(d.x,d.z)),0,-Math.sin(Math.atan2(d.x,d.z)));
        for(const layer of [{key:'base',n:44,w:.022,r:.72},{key:'mid',n:40,w:.015,r:1},{key:'fly',n:14,w:.006,r:1.28}]){
          const count=Math.round(layer.n*dens);
          for(let i=0;i<count;i++){
            const th=(i+rnd())/count*2*Math.PI,rho=layer.r*(.45+.55*Math.sqrt(rnd())),end=.72+.28*rnd(),ph=rnd()*6.3,path=[],offs=[];
            for(let s=0;s<=22;s++){
              const t=s/22*end,c=centre(t),tan=centre(Math.min(1,t+.02)).sub(centre(Math.max(0,t-.02))).normalize();
              const v=new THREE.Vector3().crossVectors(tan,sideV).normalize(),dirR=sideV.clone().multiplyScalar(Math.cos(th)).addScaledVector(v,Math.sin(th));
              const rad=R*(.22+.78*sstep(0,.28,t))*(1-.52*sstep(.62,1,t));
              c.addScaledVector(dirR,rad*rho+.0035*scale*sstep(.15,.5,t)*Math.sin(t*9+ph));
              if(c.y<nk.y+.02*H){const f=sstep(0,.05*H,nk.y+.02*H-c.y);c.z=lerp(c.z,Math.min(c.z,J[2].z-.062*H+dirR.z*rad),f);}
              path.push(c);offs.push(dirR);
            }
            card(layer.key,path,layer.w*scale*volK*(.8+.4*rnd()),(c,s)=>offs[s].clone(),{a:Math.PI,i,group:ti,lengthFraction:end,shade:shade(),taper:.7});
          }
        }
        /* the hair tie */
        const at=centre(.07),dir=centre(.09).sub(centre(.05)).normalize(),g=new THREE.TorusGeometry(R*.50,.0042*scale,8,20);
        g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),dir)));g.translate(at.x,at.y,at.z);
        const nv=g.attributes.position.count,sI=new Uint16Array(nv*4),sW=new Float32Array(nv*4);for(let i=0;i<nv;i++){sI[i*4]=4;sW[i*4]=1;}
        g.setAttribute('skinIndex',new THREE.BufferAttribute(sI,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sW,4));
        out.push({geo:g,name:'HairTie'+(ti?'_R':''),kind:'hard',c:'#1d1c22'});
      });
    }else if(st.bun){
      /* coils wound round a flattened ball */
      const R=.040*scale*volK,n=radial(onScalp(bunDir,0)).normalize(),O=onScalp(bunDir,.004*scale).addScaledVector(n,R*.62);
      if(hatOn)O.set(0,tieY-.012*H,B.headZ0-.006*H);
      const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,0,1),n);
      const core=new THREE.SphereGeometry(R*.86,20,14);core.scale(1,1,.82);core.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(q));core.translate(O.x,O.y,O.z);
      {const L=layerOf('under'),p=core.attributes.position,nn=core.attributes.normal,uv=core.attributes.uv,base=L.pos.length/3;
       for(let i=0;i<p.count;i++){L.pos.push(p.getX(i),p.getY(i),p.getZ(i));L.nrm.push(nn.getX(i),nn.getY(i),nn.getZ(i));L.uv.push(uv.getX(i)*3,uv.getY(i));const cc=blend?hairAt(.5,.6,phase).convertSRGBToLinear():new THREE.Color(.75,.75,.75);L.col.push(cc.r,cc.g,cc.b,1);L.si.push(4,0,0,0);L.sw.push(1,0,0,0);}
       for(const i of core.index.array)L.idx.push(base+i);}
      for(let i=0;i<30;i++){
        const tilt=(rnd()-.5)*1.9,spin=rnd()*6.3,start=rnd()*6.3,rad=R*(.93+.14*rnd()),lat=(rnd()-.5)*.9,path=[];
        const e=new THREE.Euler(tilt*Math.cos(spin),tilt*Math.sin(spin),0);
        for(let s=0;s<=20;s++){
          const w=start+s/20*3.6,cl=Math.cos(lat),v=new THREE.Vector3(Math.cos(w)*cl,Math.sin(w)*cl,Math.sin(lat)).applyEuler(e).multiplyScalar(rad);
          v.z*=.84;path.push(v.applyQuaternion(q).add(O));
        }
        card(i%2?'base':'mid',path,(.012+.006*rnd())*scale*volK,c=>c.clone().sub(O),{a:Math.PI,i,shade:shade(),taper:.6,weigh:false});
      }
    }

    if(st.crop){
      // Crown layers follow the head toward the forward, broken-up fringe.
      const length=mhClamp(lenK,.5,1.6);
      const whorl=dirOf(-.34,.97);
      for(const layer of [{key:'base',count:177,width:.016},{key:'mid',count:135,width:.011},{key:'fly',count:55,width:.006}]){
        const count=Math.round(layer.count*dens);
        for(let i=0;i<count;i++){
          const angle=lerp(-Math.PI,Math.PI,rnd());
          const front=1-sstep(.64,1.45,Math.abs(angle));
          const edge=Math.max(hairEl(angle,.004),lerp(.34,.70,fadeHeight));
          const endElevation=mhClamp(lerp(edge,edge-.24*length,front)+.16*rnd(),-.16,.97);
          const tipDirection=dirOf(angle+.13, endElevation);
          const span=whorl.angleTo(tipDirection);
          const end=lerp(.62,1,rnd());
          const start=Math.max(.04,end-(.035+.033*rnd())*length/(Math.max(.15,span)*rr.y));
          const path=[];
          for(let j=0;j<=14;j++){
            const t=j/14,d=slerp(whorl,tipDirection,lerp(start,end,t));
            const lift=(.003+(.010+.008*rnd())*Math.sin(Math.PI*t*.80)*front+.007*Math.sin(Math.PI*t*.75))*volK*scale;
            path.push(onScalp(d,lift));
          }
          card(layer.key,path,layer.width*scale*(.75+.50*rnd()),radial,{a:angle,i,shade:shade(),taper:.76,weigh:false,cols:3});
        }
      }
    }

    if(st.sweep){
      const fullSide=-shaveSide, hang=sstep(.53,1.52,lenK), longSweep=lenK>.70;
      const depth=lerp(.009,.033,hang)*scale;
      const shoulder=lerp(B.headBot+hh*.49,J[3].y-.135*scale,hang);
      const guide=(u,t,lift)=>{
        const part=dirOf(shaveSide*lerp(.56,2.68,u),lerp(.74,.91,Math.sin(Math.PI*u)));
        const turn=dirOf(fullSide*lerp(.59,2.84,u),lerp(.20,.40,u)*(1-hang));
        if(t<=.54){
          const arc=t/.54;
          return onScalp(slerp(part,turn,arc),lift+(.017+.007*Math.sin(Math.PI*u))*scale*volK*Math.sin(Math.PI*arc*.84));
        }
        const f=(t-.54)/.46;
        const p=onScalp(turn,lift+(.017+.007*Math.sin(Math.PI*u))*scale*volK*Math.sin(Math.PI*.84));
        const end=shoulder+lerp(.034,-.017,u)*scale;
        p.y=lerp(p.y,Math.min(p.y-.015*scale,end),f);
        p.x+=fullSide*depth*Math.sin(Math.PI*f*.70);
        p.z+=lerp(.044,-.041,u)*scale*f;
        if(p.y<J[3].y)p.x+=fullSide*.031*scale*sstep(0,.105*scale,J[3].y-p.y);
        return p;
      };
      if(longSweep){
        for(const [group,u] of [['Front',.24],['Back',.73]]){
          chains.push({name:'Hair_Sweep_'+group,joints:[.54,.69,.84,1].map(t=>guide(u,t,.004*scale).toArray()),side:fullSide,tied:true});
        }
      }
      const weight=(t)=>longSweep?Math.max(0,(t-.54)/.46):0;
      const groupFor=u=>u<.5?0:1;
      // A single continuous section underneath supports the layered strands.
      const L=layerOf('under'), across=56, rows=28,base=L.pos.length/3;
      for(let i=0;i<=across;i++){
        const u=i/across;
        for(let j=0;j<=rows;j++){
          const t=j/rows*.94,p=guide(u,t,.0028*scale),n=radial(p).normalize();
          L.pos.push(...p.toArray());L.nrm.push(...n.toArray());L.uv.push(u*6,1-t);
          const color=blend?hairAt(t,.52,u*6).convertSRGBToLinear():new THREE.Color(.73,.73,.73);
          L.col.push(color.r,color.g,color.b,1);
          const [si,sw]=skinTo(p,weight(t),groupFor(u));L.si.push(...si);L.sw.push(...sw);
        }
      }
      for(let i=0;i<across;i++)for(let j=0;j<rows;j++){
        const a=base+i*(rows+1)+j,b=a+rows+1;
        L.idx.push(a,a+1,b,a+1,b+1,b);
      }
      for(const layer of [{key:'base',n:105,w:.019,lift:.005},{key:'mid',n:88,w:.014,lift:.008},{key:'fly',n:25,w:.006,lift:.011}]){
        const count=Math.round(layer.n*dens);
        for(let i=0;i<count;i++){
          const u=(i+rnd())/count, end=lerp(.88,1,rnd()), path=[];
          for(let j=0;j<=26;j++){
            const p=guide(u,end*j/26,layer.lift*scale);
            p.z+=Math.sin(j/26*8+i*.21)*.0025*scale*hang;
            path.push(p);
          }
          card(layer.key,path,layer.w*scale*(.83+.34*rnd()),radial,
            {a:fullSide,i,group:groupFor(u),shade:shade(),taper:.73,weigh:longSweep,weight:t=>weight(end*t)});
        }
      }
    }

    if(st.braids){
      const tuckedEnds=S.hairBraidEnds==='tucked';
      const rowCount=72, sides=8, radius=.0105*scale*Math.sqrt(volK);
      for(const side of [1,-1]){
        const start=dirOf(side*.39,.67),crown=dirOf(side*1.65,.88),nape=dirOf(side*2.52,-.65);
        const beginning=hatOn?.57:0;
        const neck=onScalp(nape,.007*scale);
        const length=(tuckedEnds?.045:.18*lenK)*scale;
        const tail=t=>neck.clone().add(new THREE.Vector3(side*(tuckedEnds?.016:.037)*scale*t,-length*t,(-.026*t+(tuckedEnds?.04*t*t:0))*scale));
        const group=chains.length;
        if(!tuckedEnds)chains.push({name:side>0?'Hair_Braid_L':'Hair_Braid_R',joints:[0,.34,.67,1].map(t=>tail(t).toArray()),side,tied:true,braid:true});
        const center=t=>{
          if(t>.62)return tail((t-.62)/.38);
          const d=t<.31?slerp(start,crown,t/.31):slerp(crown,nape,(t-.31)/.31);
          return onScalp(d,.007*scale);
        };
        // Three interleaved locks cross along each braid, including its loose end.
        for(let lock=0;lock<3;lock++){
          const L=layerOf('under'),base=L.pos.length/3;
          for(let row=0;row<=rowCount;row++){
            const t=lerp(beginning,1,row/rowCount),c=center(t);
            const tangent=center(Math.min(1,t+.004)).sub(center(Math.max(0,t-.004))).normalize();
            let cross=new THREE.Vector3().crossVectors(tangent,radial(c)).normalize();
            if(cross.lengthSq()<.001)cross=new THREE.Vector3(1,0,0);
            const normal=new THREE.Vector3().crossVectors(cross,tangent).normalize();
            const twist=TAU*(11*t+lock/3);
            const width=radius*lerp(.66,1,sstep(0,.18,t))*lerp(1,.27,sstep(.74,1,t));
            const strand=c.clone().addScaledVector(cross,Math.sin(twist)*width*.70).addScaledVector(normal,Math.cos(twist)*width*.48);
            for(let edge=0;edge<=sides;edge++){
              const angle=TAU*edge/sides,n=cross.clone().multiplyScalar(Math.cos(angle)).addScaledVector(normal,Math.sin(angle));
              const p=strand.clone().addScaledVector(n,width*.70);
              L.pos.push(...p.toArray());L.nrm.push(...n.toArray());L.uv.push(edge/sides,t*3);
              const tone=blend?hairAt(t,.46+lock*.14,twist).convertSRGBToLinear():new THREE.Color().setScalar(.66+lock*.12);
              L.col.push(tone.r,tone.g,tone.b,1);
              const [si,sw]=skinTo(p,tuckedEnds?0:Math.max(0,(t-.62)/.38),group);
              L.si.push(...si);L.sw.push(...sw);
            }
          }
          for(let row=0;row<rowCount;row++)for(let edge=0;edge<sides;edge++){
            const a=base+row*(sides+1)+edge,b=a+sides+1;
            L.idx.push(a,b,a+1,a+1,b,b+1);
          }
        }
      }
    }

    if(!loose&&!st.tie&&(S.hair==='short'||S.hair==='caesar')){
      /* cropped hair: short overlapping strands that stop at the hairline */
      const whorl=dirOf(Math.PI,.9),n=Math.round((S.hair==='short'?560:470)*dens),len=(S.hair==='short'?.052:.030)*lenK*scale;
      for(let i=0;i<n;i++){
        const a=rnd()*2*Math.PI-Math.PI,tip=dirOf(a,hairEl(a,.007)),span=whorl.angleTo(tip)*rr.y,f=len/Math.max(len,span);
        const t1=1-rnd()*(1-f),t0=t1-f,lift=(.0026+(S.hair==='short'?.0095:.0042)*volK*sstep(.1,.9,dirOf(a,0).z*.5+slerp(whorl,tip,t1).y))*scale*(S.hair==='caesar'?.8:1);
        if(S.hair==='caesar'&&slerp(whorl,tip,t1).y<(hh*.20)/rr.y)continue;
        const path=[];for(let s=0;s<=6;s++){const q=lerp(t0,t1,s/6);path.push(onScalp(slerp(whorl,tip,q),lift+(hatOn?0:.0028*scale*Math.sin(Math.PI*s/8))));}
        card(i%3?'base':'mid',path,.0135*scale*(.8+.4*rnd()),radial,{a,i,shade:shade(),taper:.75,weigh:false,cols:2});
      }
    }
    if(S.hair==='mohawk'){
      for(const layer of [{key:'base',n:56,w:.022},{key:'mid',n:46,w:.014},{key:'fly',n:22,w:.008}]){
        for(let i=0;i<layer.n;i++){
          const u=(i+rnd())/layer.n,ar=(u-.5)*2.1,x=(rnd()-.5)*.030*scale,path=[];
          const root=rootAt(ar<0?Math.PI:0,Math.min(.99,Math.cos(ar)),.001*scale);
          const out_=radial(root).normalize(),h=(.040+.028*Math.cos(ar*.9))*lenK*volK*scale*(.75+.35*rnd());
          for(let s=0;s<=8;s++){const t=s/8;path.push(new THREE.Vector3(x*(1-.5*t),root.y+out_.y*h*t,root.z+out_.z*h*t-.014*scale*t*t));}
          card(layer.key,path,layer.w*scale,()=>new THREE.Vector3(i%2?1:-1,0,.25*Math.sin(i)),{a:0,i,shade:shade(),taper:.85,weigh:false,cols:2});
        }
      }
    }
    if(st.afro){
      /* many small curls scattered over the rounded cap */
      const cp=out[0].geo.attributes.position,cn=out[0].geo.attributes.normal,ix=out[0].geo.index.array,area=[];let sum=0;
      const V=i=>new THREE.Vector3(cp.getX(i),cp.getY(i),cp.getZ(i)),NV=i=>new THREE.Vector3(cn.getX(i),cn.getY(i),cn.getZ(i));
      for(let t=0;t<ix.length;t+=3){const a=V(ix[t]);sum+=new THREE.Vector3().crossVectors(V(ix[t+1]).sub(a),V(ix[t+2]).sub(a)).length()/2;area.push(sum);}
      const n=Math.round(1500*dens),L=layerOf('curl');
      for(let i=0;i<n;i++){
        const want=(i+rnd())/n*sum;let lo=0,hi=area.length-1;while(lo<hi){const m=(lo+hi)>>1;if(area[m]<want)lo=m+1;else hi=m;}
        let u=rnd(),v=rnd();if(u+v>1){u=1-u;v=1-v;}
        const [i0,i1,i2]=[ix[lo*3],ix[lo*3+1],ix[lo*3+2]];
        const p=V(i0).multiplyScalar(1-u-v).addScaledVector(V(i1),u).addScaledVector(V(i2),v);
        const nr=NV(i0).multiplyScalar(1-u-v).addScaledVector(NV(i1),u).addScaledVector(NV(i2),v).normalize();
        const edge=mhClamp((p.y-hairY(Math.atan2(p.x,p.z-cz)))/(.030*scale),0,1),size=(.0085+.0125*edge)*scale*(.8+.4*rnd())*Math.sqrt(volK);
        p.addScaledVector(nr,size*.22*rnd());
        const t1=new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).cross(nr).normalize(),t2=new THREE.Vector3().crossVectors(nr,t1);
        const tilt=(rnd()-.5)*.9;t1.addScaledVector(nr,tilt).normalize();
        const base=L.pos.length/3,sh=1.05+.6*rnd();
        for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
          const w=p.clone().addScaledVector(t1,x*size/2).addScaledVector(t2,y*size/2);
          L.pos.push(w.x,w.y,w.z);L.nrm.push(nr.x,nr.y,nr.z);L.uv.push((x+1)/2,(y+1)/2);
          const cc=blend?hairAt(mhClamp(.3+.6*rnd(),0,1),.6,phase).convertSRGBToLinear():new THREE.Color(sh,sh,sh);L.col.push(cc.r,cc.g,cc.b);L.si.push(4,0,0,0);L.sw.push(1,0,0,0);
        }
        L.idx.push(base,base+1,base+2,base+1,base+3,base+2);
      }
    }
    for(const key in layers){
      const L=layers[key];if(!L.pos.length)continue;const solid=key==='under';
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(L.pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(L.uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(L.col,solid?4:3));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(L.si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(L.sw,4));g.setIndex(L.idx);
      if(L.nrm.length)g.setAttribute('normal',new THREE.Float32BufferAttribute(L.nrm,3));else g.computeVertexNormals();
      if(solid)out.push({geo:g,name:'HairUnder',kind:'hairmh',ck:'hairColor',cap:true,drape:true,double:true,vc:true});
      else out.push({geo:g,name:'HairCards_'+key,kind:'hairmh',ck:'hairColor',locks:true,fk:key,double:true,vc:true});
    }
  }
  /* ---- face fur: eyebrows and eyelashes as offset shells on the real face surface ---- */
  try { buildFurMH(S, res, vs, nrm).forEach(p => out.push(p)); } catch (e) { console.error('fur', e); }
  return out;
}
function buildFurMH(S, res, _vs, nrm) {
  const B = res.B, P = B.P, A = MH.A, NB = MH.hdr.nBody, hh = B.headTop - B.headBot, hw = B.headHalfW, H = B.H;
  const ep = res.parts[1].geo.attributes.position.array, eyes = { '-1': { x: 0, y: 0, z: 0, n: 0, r: 0 }, '1': { x: 0, y: 0, z: 0, n: 0, r: 0 } };
  for (let i = 0; i < ep.length; i += 3) { const e = eyes[ep[i] < 0 ? '-1' : '1']; e.x += ep[i]; e.y += ep[i + 1]; e.z += ep[i + 2]; e.n++; }
  for (const k in eyes) { const e = eyes[k]; e.x /= e.n; e.y /= e.n; e.z /= e.n; }
  for (let i = 0; i < ep.length; i += 3) { const e = eyes[ep[i] < 0 ? '-1' : '1']; e.r = Math.max(e.r, Math.hypot(ep[i] - e.x, ep[i + 1] - e.y)); }
  const eyeY = (eyes['-1'].y + eyes['1'].y) / 2, eyeZ = (eyes['-1'].z + eyes['1'].z) / 2, er = (eyes['-1'].r + eyes['1'].r) / 2;
  const cb = B.headBot, chinY = eyeY - 0.0735 * H;
  const faceV = v => (A.si[v * 4] === 4 && A.sw[v * 4] > 0.5) || (A.si[v * 4] === 3 && A.sw[v * 4] > 0.5 && P[v * 3 + 1] > chinY - 0.04 * H);
  const regions = [];   /* {w: Float32Array(NB), off, layers, key, dens} */
  const mk = () => new Float32Array(NB);
  /* eyebrows */
  const bt = 0.23;
  if (false) {
    const w = mk();
    for (let v = 0; v < NB; v++) {
      if (!faceV(v)) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (z < eyeZ - 0.01 * H) continue;
      const e = eyes[x < 0 ? '-1' : '1'], dx = (Math.abs(x) - Math.abs(e.x)) / (er * 1.0);   /* -1.3 (inner) .. +1.5 (outer) */
      if (dx < -1.25 || dx > 1.6) continue;
      const arch = 0.30 * er * (1 - Math.pow((dx - 0.15) / 1.5, 2)) * 0.9, yc = eyeY + er * 1.55 + arch - (dx > 0.8 ? (dx - 0.8) * er * 0.5 : 0);
      const half = er * (0.26 + 0.15 * (1 - sstep(-1.25, 0.2, dx))) * bt * (1 - 0.7 * sstep(0.7, 1.6, dx));
      const dy = Math.abs(y - yc) / half; if (dy > 1) continue;
      w[v] = Math.pow(1 - sstep(0.0, 1, dy), 1.2) * (sstep(-1.25, -0.9, dx)) * (1 - sstep(1.2, 1.6, dx));
    }
    { const tr = A.tris, w0 = Float32Array.from(w), near = q => { const x = P[q * 3], y = P[q * 3 + 1], e = eyes[x < 0 ? '-1' : '1'], dx = (Math.abs(x) - Math.abs(e.x)) / er; if (dx < -1.0 || dx > 1.3) return false; const arch = 0.30 * er * (1 - Math.pow((dx - 0.15) / 1.5, 2)) * 0.9, yc = eyeY + er * 1.55 + arch - (dx > 0.8 ? (dx - 0.8) * er * 0.5 : 0), half = er * (0.26 + 0.15 * (1 - sstep(-1.25, 0.2, dx))) * bt; return Math.abs(y - yc) < half * 2.8; };
      for (let t = 0; t < tr.length; t += 3) { const a = tr[t], b = tr[t + 1], c = tr[t + 2]; if (a >= NB || b >= NB || c >= NB) continue; const m = Math.max(w0[a], w0[b], w0[c]) * 0.7; for (const q of [a, b, c]) if (m > w[q] && faceV(q) && near(q)) w[q] = m; } }
    regions.push({ w, off: 0.0011 * H / 1.75, layers: 3, key: 'browColor', dens: 1.0, name: 'Brows' });
  }
  /* eyelashes */
  if (false) {
    const w = mk(), lk = S.lashes === undefined ? 1 : S.lashes;
    for (let v = 0; v < NB; v++) {
      if (!faceV(v)) continue; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; if (z < eyeZ - 0.01 * H) continue;
      const e = eyes[x < 0 ? '-1' : '1'], dx = (x - e.x) / (er * 1.15), dy = (y - e.y) / (er * 0.75), d = Math.hypot(dx, dy);
      if (d < 0.55 || d > 1.08 || dy < -0.35) continue;
      w[v] = (sstep(0.55, 0.75, d) * (1 - sstep(0.9, 1.08, d))) * lk;
    }
    regions.push({ w, off: 0.0022 * H / 1.75, layers: 2, key: 'lashColor', dens: 1.2, name: 'Lashes', lash: true });
  }
  const parts = [];
  /* thin eyebrows: a tapered ribbon laid on the real face surface, one per side */
  try {
    const rp = [], ri = [], rn = [], ru = [], N = 22; let base = 0;
    const surf = (x, y) => { let sz = 0, sw = 0, nx = 0, ny = 0, nz = 0; const rad = er * 0.5;
      for (let v = 0; v < NB; v++) { if (!faceV(v)) continue; const dx = P[v * 3] - x, dy = P[v * 3 + 1] - y; const d2 = dx * dx + dy * dy; if (d2 > rad * rad || P[v * 3 + 2] < eyeZ - 0.01 * H) continue; const wt = 1 / (d2 + 1e-8) ** 1.0; sz += P[v * 3 + 2] * wt; nx += nrm[v * 3] * wt; ny += nrm[v * 3 + 1] * wt; nz += nrm[v * 3 + 2] * wt; sw += wt; }
      if (!sw) return null; const l = Math.hypot(nx, ny, nz) || 1; return { z: sz / sw, n: [nx / l, ny / l, nz / l] }; };
    for (const sg of [-1, 1]) {
      const e = eyes[sg < 0 ? '-1' : '1'], pts = [];
      for (let i = 0; i <= N; i++) { const t = i / N, dx = -1.0 + t * 2.25, arch = 0.30 * er * (1 - Math.pow((dx - 0.15) / 1.5, 2)) * 0.9, yc = eyeY + er * 1.55 + arch - (dx > 0.8 ? (dx - 0.8) * er * 0.5 : 0), x = sg * (Math.abs(e.x) + dx * er), s = surf(x, yc); if (s) pts.push({ x, y: yc, z: s.z, n: s.n, t }); }
      if (pts.length < 4) continue;
      const W = er * 0.15, off = 0.0007 * H / 1.75;
      pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]; let tx = b.x - a.x, ty = b.y - a.y, tz = b.z - a.z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
        let sx = ty * p.n[2] - tz * p.n[1], sy = tz * p.n[0] - tx * p.n[2], sz2 = tx * p.n[1] - ty * p.n[0]; const sl = Math.hypot(sx, sy, sz2) || 1; sx /= sl; sy /= sl; sz2 /= sl;
        const wd = W * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, p.t * 0.9 + 0.1))) * (1.15 - 0.55 * p.t) * (p.t < 0.08 ? 0.6 : 1) * (p.t > 0.92 ? 0.35 : 1);
        for (const k of [-1, 1]) { rp.push(p.x + sx * wd * k + p.n[0] * off, p.y + sy * wd * k + p.n[1] * off, p.z + sz2 * wd * k + p.n[2] * off); rn.push(p.n[0], p.n[1], p.n[2]); ru.push(p.t, k > 0 ? 1 : 0); } });
      for (let i = 0; i < pts.length - 1; i++) { const q = base + i * 2; ri.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      base += pts.length * 2;
    }
    if (rp.length) { const g = new THREE.BufferGeometry(), nn = rp.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(rn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2)); g.setIndex(ri);
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(nn * 4).map((_, i) => i % 4 === 0 ? 4 : 0), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(nn * 4).map((_, i) => i % 4 === 0 ? 1 : 0), 4));
      parts.push({ geo: g, name: 'Brows', kind: 'browrib', ck: 'browColor', c: '#15100c' }); }
  } catch (e) { console.error('brow ribbon', e); }
  regions.forEach(rg => {
    const keep = new Int32Array(NB).fill(-1); let nv = 0; const tri = [];
    for (let i = 0; i < A.tris.length; i += 3) { const a = A.tris[i], b = A.tris[i + 1], c = A.tris[i + 2]; if (rg.w[a] > 0 || rg.w[b] > 0 || rg.w[c] > 0) tri.push(a, b, c); }
    if (!tri.length) return;
    tri.forEach(v => { if (keep[v] < 0) keep[v] = nv++; });
    const L = rg.layers, pos = new Float32Array(nv * L * 3), fw = new Float32Array(nv * L), sI = new Uint16Array(nv * L * 4), sW = new Float32Array(nv * L * 4), idx = [];
    const vlist = []; keep.forEach((k, v) => { if (k >= 0) vlist.push(v); });
    for (let l = 0; l < L; l++) {
      const t = (l + 1) / L;
      vlist.forEach(v => { const k = keep[v] + l * nv; for (let c = 0; c < 3; c++) pos[k * 3 + c] = P[v * 3 + c] + nrm[v * 3 + c] * rg.off * t * (rg.lash ? 1 : 1);
        fw[k] = rg.w[v] * rg.dens * (1 - 0.22 * l); for (let j = 0; j < 4; j++) { sI[k * 4 + j] = A.si[v * 4 + j]; sW[k * 4 + j] = A.sw[v * 4 + j]; } });
      for (let i = 0; i < tri.length; i++) idx.push(keep[tri[i]] + l * nv);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('furW', new THREE.BufferAttribute(fw, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.setIndex(idx); g.computeVertexNormals();
    const fc = new Float32Array(fw.length * 4); for (let i = 0; i < fw.length; i++) { fc[i * 4] = fc[i * 4 + 1] = fc[i * 4 + 2] = 1; fc[i * 4 + 3] = densA(fw[i]); } g.setAttribute('color', new THREE.BufferAttribute(fc, 4)); g.deleteAttribute('furW');
    parts.push({ geo: splitProject(g, 7.8, 0.13), name: rg.name, kind: 'furmh', ck: rg.key === 'lashColor' ? null : rg.key, c: '#15100c', lash: !!rg.lash, fur: rg.lash ? 'lash' : 'brow' });
  });
  return parts;
}
/* ================= clothing and accessories fitted to the real body mesh ================= */
const SIGNATURE_KITS = [
  [
    "Anchor",
    "Army Fatigues",
    [
      "Shoulder radio",
      "Paint-pod bandolier",
      "Left drop-leg pouch"
    ],
    [
      "radio",
      "pods",
      "thigh"
    ],
    {
      "top": "workcoat",
      "bottom": "baggycargo",
      "topColor": "#827358",
      "bottomColor": "#665d47",
      "shoes": "boots"
    }
  ],
  [
    "Ghost",
    "Ninja",
    [
      "Half-mask",
      "Wrist guards",
      "Paint-tube sheath"
    ],
    [
      "mask",
      "wrists",
      "sheath"
    ],
    {
      "top": "tank",
      "bottom": "loosepants",
      "topColor": "#2b2633",
      "bottomColor": "#35303c",
      "topColorB": "#9e302d",
      "topSplit": "band",
      "shoes": "boots"
    }
  ],
  [
    "Showboat",
    "Clown",
    [
      "Oversized bow tie",
      "Red nose",
      "Lapel flower"
    ],
    [
      "bow",
      "nose",
      "flower"
    ],
    {
      "top": "looselong",
      "bottom": "baggycargo",
      "topPattern": "stripe",
      "topColor": "#cf413d",
      "topColor2": "#efca78",
      "bottomColor": "#654088",
      "shoes": "boots"
    }
  ],
  [
    "Rescuer",
    "Firefighter",
    [
      "Helmet shield",
      "Chest flashlight",
      "Shoulder mic"
    ],
    [
      "shield",
      "light",
      "mic"
    ],
    {
      "top": "turnout",
      "bottom": "turnoutpants",
      "topSplit": "none",
      "topColor": "#a78d64",
      "topColorB": "#d7d43d",
      "bottomColor": "#99865d",
      "headgear": "fire",
      "shoes": "fireboot"
    }
  ],
  [
    "Marshal",
    "Police Officer",
    [
      "Duty-belt kit",
      "Shoulder mic",
      "Chest badge"
    ],
    [
      "duty",
      "mic",
      "badge"
    ],
    {
      "top": "loosetee",
      "bottom": "cargoshorts",
      "topColor": "#32435d",
      "bottomColor": "#272d38",
      "shoes": "boots",
      "belt": "belt"
    }
  ],
  [
    "Decoy",
    "Bunny Cosplay",
    [
      "Fluffy tail",
      "Ear ribbon",
      "Cuffs and bow tie"
    ],
    [
      "tail",
      "ear",
      "cuffs"
    ],
    {
      "top": "hoodie",
      "bottom": "loosepants",
      "topColor": "#835669",
      "bottomColor": "#604656",
      "headgear": "bunny",
      "shoes": "boots"
    }
  ],
  [
    "Precision",
    "Robot",
    [
      "Antenna",
      "Forearm display",
      "Vented power cell"
    ],
    [
      "antenna",
      "display",
      "cell"
    ],
    {
      "top": "looselong",
      "bottom": "loosepants",
      "topColor": "#77848a",
      "bottomColor": "#535d65",
      "topSplit": "yoke",
      "topColorB": "#28363e",
      "shoes": "boots"
    }
  ],
  [
    "Observer",
    "Emo",
    [
      "Studded wristbands",
      "Chain wallet",
      "Neck headphones"
    ],
    [
      "studs",
      "chain",
      "phones"
    ],
    {
      "top": "hoodie",
      "bottom": "bootcut",
      "topColor": "#302b37",
      "bottomColor": "#444857",
      "shoes": "boots"
    }
  ],
  [
    "Trickster",
    "Patchwork Jester",
    [
      "Collar bells",
      "Card bandolier",
      "Diamond buckle"
    ],
    [
      "bells",
      "cards",
      "diamond"
    ],
    {
      "top": "workcoat",
      "bottom": "loosepants",
      "topSplit": "raglan",
      "topColor": "#754258",
      "topColorB": "#ad833f",
      "bottomColor": "#513859",
      "shoes": "boots"
    }
  ],
  [
    "Pathfinder",
    "Trail Scout",
    [
      "Boonie-style brim",
      "Chest binoculars",
      "Pack and bedroll"
    ],
    [
      "boonie",
      "binos",
      "bedroll"
    ],
    {
      "top": "loosetee",
      "bottom": "cargoshorts",
      "topColor": "#646e4c",
      "bottomColor": "#80725d",
      "shoes": "boots"
    }
  ],
  [
    "Survivor",
    "Wraprunner",
    [
      "Shemagh",
      "Forearm wraps",
      "Water sling"
    ],
    [
      "scarf",
      "wraps",
      "water"
    ],
    {
      "top": "coat",
      "bottom": "bermuda",
      "topColor": "#8f7b63",
      "bottomColor": "#5d5246",
      "shoes": "boots"
    }
  ],
  [
    "Relentless",
    "Revenant",
    [
      "Shoulder chain",
      "Torn armband",
      "Worn pads"
    ],
    [
      "shoulderchain",
      "armband",
      "pads"
    ],
    {
      "top": "hoodie",
      "bottom": "bermuda",
      "topColor": "#615853",
      "bottomColor": "#423c3b",
      "clothWear": 0.8,
      "clothDirt": 0.3,
      "shoes": "boots"
    }
  ],
  [
    "Bulwark",
    "Armored Sentinel",
    [
      "Pauldrons",
      "Helmet visor",
      "Forearm shield"
    ],
    [
      "pauldrons",
      "visor",
      "guard"
    ],
    {
      "top": "tunic",
      "bottom": "loosepants",
      "topSplit": "band",
      "topColor": "#524b49",
      "topColorB": "#87704d",
      "bottomColor": "#424247",
      "shoes": "boots"
    }
  ]
];
function signatureKit(S) {
  return SIGNATURE_KITS.find(([id]) => id === S.signatureKit);
}

/* Gives the same hits as THREE.Raycaster for untransformed double-sided meshes, but much faster: triangles are sorted into thin
   slices, so a level ray (or one that stays in a plane of constant x) only tests the triangles in its own slice. */
class SliceRaycaster {
  constructor() { this.ray = new THREE.Ray(); this.slices = new Map(); this.full = null; }
  set(origin, direction) { this.ray.origin.copy(origin); this.ray.direction.copy(direction); }
  sliced(geo, axis) {
    let entry = this.slices.get(geo); const pos = geo.attributes.position;
    if (!entry || entry.version !== pos.version || entry.index !== geo.index) this.slices.set(geo, entry = { version: pos.version, index: geo.index, axes: [] });
    if (entry.axes[axis]) return entry.axes[axis];
    const p = pos.array, ix = geo.index ? geo.index.array : null, nT = (ix ? ix.length : pos.count) / 3 | 0, at = i => p[(ix ? ix[i] : i) * 3 + axis];
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < nT * 3; i++) { const v = at(i); if (v < lo) lo = v; if (v > hi) hi = v; }
    const n = Math.max(1, Math.min(400, Math.ceil(nT / 24))), size = Math.max(1e-9, (hi - lo) / n), bins = Array.from({ length: n }, () => []), slot = v => Math.max(0, Math.min(n - 1, Math.floor((v - lo) / size)));
    for (let t = 0; t < nT; t++) { const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2); for (let s = slot(Math.min(a, b, c) - 1e-7), e = slot(Math.max(a, b, c) + 1e-7); s <= e; s++) bins[s].push(t); }
    return entry.axes[axis] = { lo: lo - 1e-7, hi: hi + 1e-7, slot, bins };
  }
  intersectObjects(objects, recursive) {
    const { origin, direction } = this.ray, axis = direction.y === 0 ? 1 : direction.x === 0 ? 0 : -1;
    if (axis < 0) { if (!this.full) this.full = new THREE.Raycaster(); this.full.set(origin, direction); return this.full.intersectObjects(objects, recursive); }
    const hits = [], level = origin.getComponent(axis), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (const object of objects) {
      const geo = object.geometry, table = this.sliced(geo, axis); if (level < table.lo || level > table.hi) continue;
      const pos = geo.attributes.position, ix = geo.index ? geo.index.array : null;
      for (const t of table.bins[table.slot(level)]) {
        const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2;
        A.fromBufferAttribute(pos, a); B.fromBufferAttribute(pos, b); C.fromBufferAttribute(pos, c);
        const point = new THREE.Vector3(); if (!this.ray.intersectTriangle(A, B, C, false, point)) continue;
        hits.push({ distance: origin.distanceTo(point), point, object, face: { a, b, c }, faceIndex: t });
      }
    }
    return hits.sort((p, q) => p.distance - q.distance);
  }
}

/* body measurements used to shape cloth, kept while the body stays the same */
const bodyMeasure = { sign: '', data: new Map() };
function buildStreetGear(S, res) {
  const parts=[], J=res.J, unit=res.B.H/1.75, skin=res.parts[0].geo;
  const metal={kind:'metal',c:'#aeb6be'}, black={kind:'hard',c:'#292d34'};
  const add=(name, geometry, bone, material)=>{
    const count=geometry.getAttribute('position').count;
    const indices=new Uint16Array(count*4), weights=new Float32Array(count*4);
    for(let i=0;i<count;i++){indices[i*4]=bone;weights[i*4]=1;}
    geometry.setAttribute('skinIndex',new THREE.BufferAttribute(indices,4));
    geometry.setAttribute('skinWeight',new THREE.BufferAttribute(weights,4));
    parts.push({name,geo:geometry,...material});
  };
  const block=(name,bone,at,size,mat)=>{
    add(name,new THREE.BoxGeometry(...size.map(n=>n*unit)).translate(...at),bone,mat);
  };
  const ring=(name,bone,at,radius,thickness,normal,mat,arc=Math.PI*2)=>{
    const g=new THREE.TorusGeometry(radius*unit,thickness*unit,8,24,arc);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(Z,normal.clone().normalize())));
    add(name,g.translate(...at),bone,mat);
  };
  const cylinder=(name,bone,at,radius,width,axis,mat)=>{
    const g=new THREE.CylinderGeometry(radius*unit,radius*unit,width*unit,20,1);
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),axis)));
    add(name,g.translate(...at),bone,mat);
  };
  const X=new THREE.Vector3(1,0,0), Z=new THREE.Vector3(0,0,1);
  const offset=(v,x=0,y=0,z=0)=>[v.x+x*unit,v.y+y*unit,v.z+z*unit];
  const painted=key=>({kind:'hard',ck:key});

  if(S.shoes==='inlineskates'||S.shoes==='quadskates'){
    const inline=S.shoes==='inlineskates', tire=painted('skateWheelColor'), radius=inline?.032:.027;
    for(const foot of [15,18]){
      const sole=res.parts.find(p=>p.name==='ShoeSole'&&p.geo.getAttribute('skinIndex').getX(0)===foot);
      if(!sole)continue;
      sole.geo.computeBoundingBox();
      const bounds=sole.geo.boundingBox, middle=bounds.getCenter(new THREE.Vector3());
      middle.y=bounds.min.y;
      const span=(bounds.max.z-bounds.min.z)/unit, frame=inline?.064:.080;
      block('Skate mounting plate',foot,offset(middle,0,-.007),[frame,.014,span*.89],black);
      if(inline){
        for(const x of [-.017,.017])block('Inline skate rail',foot,offset(middle,x,-radius*.64),[.006,.038,span*.84],metal);
      }else for(const z of [-span*.29,span*.29]){
        block('Quad skate truck',foot,offset(middle,0,-.021,z),[.09,.018,.026],metal);
        block('Quad cushion',foot,offset(middle,0,-.012,z),[.026,.011,.029],tire);
      }
      const axleHeight=-radius-.008;
      const centers=inline?[-.38,-.126,.126,.38].map(z=>[0,z*span]):[-.29,.29].flatMap(z=>[-.037,.037].map(x=>[x,z*span]));
      for(const [x,z] of centers){
        cylinder('Skate wheel',foot,offset(middle,x,axleHeight,z),radius,inline?.022:.026,X,tire);
        for(const sign of [-1,1]){
          const hub=offset(middle,x+sign*(inline?.011:.013),axleHeight,z);
          cylinder('Skate bearing',foot,hub,radius*.48,.004,X,black);
          cylinder('Skate axle bolt',foot,offset(new THREE.Vector3(...hub),sign*.0025),radius*.23,.004,X,metal);
        }
      }
      const stop=inline?-span*.48:span*.45;
      block(inline?'Inline heel brake':'Quad toe stop',foot,offset(middle,0,-.036,stop),[.034,.032,.029],black);
      res.skateLift=Math.max(res.skateLift||0,-middle.y+unit*(radius-axleHeight));
    }
  }

  if(S.workRig!=='none'||S.walletChain!=='none'){
    const y=J[0].y+.032*unit, z=J[0].z, position=skin.getAttribute('position');
    const hipWidth=side=>{
      let wide=.11*unit;
      for(let i=0;i<position.count;i++)if(Math.abs(position.getY(i)-y)<.035*unit)
        wide=Math.max(wide,side*position.getX(i));
      return wide;
    };
    if(S.workRig==='toolbelt'){
      const center=new THREE.Vector3(0,y,z), leather=painted('workRigColor');
      const width=Math.max(hipWidth(-1),hipWidth(1))/unit+.015;
      for(let i=0;i<32;i++){
        const a=i*Math.PI/16,at=offset(center,Math.sin(a)*width,0,Math.cos(a)*.111);
        const band=new THREE.BoxGeometry(.032*unit,.030*unit,.006*unit).rotateY(a);
        add('Work belt webbing',band.translate(...at),0,leather);
      }
      for(const side of [-1,1]){
        const x=side*(width+.026);
        block('Tool pouch',0,offset(center,x,-.063,.030),[.05,.135,.095],leather);
        block('Pouch front pocket',0,offset(center,x+side*.028,-.077,.030),[.013,.079,.071],leather);
        for(const z0 of [-.004,.063]){
          cylinder('Pouch rivet',0,offset(center,x+side*.034,-.038,z0),.0045,.004,X,metal);
        }
      }
      block('Work belt buckle',0,offset(center,0,0,.120),[.043,.035,.010],metal);
      const x=width+.035;
      block('Tape measure case',0,offset(center,x,-.040,.080),[.043,.059,.050],{kind:'hard',c:'#e3a733'});
      block('Tape measure lock',0,offset(center,x+.023,-.033,.080),[.007,.025,.023],black);
      block('Hammer handle',0,offset(center,-x,-.071,-.025),[.021,.190,.022],{kind:'hard',c:'#846044'});
      block('Hammer head',0,offset(center,-x,.033,-.025),[.032,.030,.089],metal);
      block('Hammer striking face',0,offset(center,-x,.033,.019),[.038,.036,.016],metal);
      block('Carpenter pencil',0,offset(center,x,-.016,.015),[.009,.115,.012],{kind:'hard',c:'#c88637'});
    }
    if(S.walletChain!=='none'){
      const side=S.walletChain==='left'?1:-1, x=side*(hipWidth(side)/unit+.031);
      const path=new THREE.QuadraticBezierCurve3(new THREE.Vector3(x,.014,.105),
        new THREE.Vector3(x+side*.042,-.255,.005),new THREE.Vector3(x,-.045,-.102));
      const mat={kind:'metal',ck:'walletChainColor'};
      block('Pocket wallet',0,[x*unit,y-.059*unit,z-.098*unit],[.020,.070,.050],{kind:'hard',c:'#332b29'});
      for(let i=0;i<=22;i++){
        const t=i/22, p=path.getPointAt(t), direction=path.getTangentAt(t).normalize();
        const longAxis=i%2?X:Z, plane=new THREE.Vector3().crossVectors(longAxis,direction).normalize();
        ring('Wallet chain link',0,[p.x*unit,y+p.y*unit,z+p.z*unit],.0085,.0016,plane,mat);
      }
      ring('Wallet chain clasp',0,[x*unit,y+.014*unit,z+.105*unit],.012,.0024,X,mat);
    }
  }

  if(S.skateboard==='back'){
    const board=new THREE.Group(), size=new THREE.Shape();
    const w=.096*unit, half=.36*unit, r=.067*unit;
    size.moveTo(-w,-half+r);size.lineTo(-w,half-r);
    size.quadraticCurveTo(-w,half,-w+r,half);size.lineTo(w-r,half);
    size.quadraticCurveTo(w,half,w,half-r);size.lineTo(w,-half+r);
    size.quadraticCurveTo(w,-half,w-r,-half);size.lineTo(-w+r,-half);
    size.quadraticCurveTo(-w,-half,-w,-half+r);
    board.position.copy(J[2]).add(new THREE.Vector3(.028*unit,-.045*unit,-(S.pack==='none'?.177:.252)*unit));
    board.rotation.set(.08,0,-.27);board.updateMatrix();
    const mount=(name,g,mat)=>add(name,g.applyMatrix4(board.matrix),2,mat);
    mount('Skateboard maple deck',new THREE.ExtrudeGeometry(size,{depth:.009*unit,bevelEnabled:true,
      bevelSize:.002*unit,bevelThickness:.002*unit,bevelSegments:2}),{kind:'hard',c:'#bd8954'});
    mount('Skateboard grip tape',new THREE.ShapeGeometry(size).scale(.98,.98,1).translate(0,0,.012*unit),black);
    mount('Skateboard underside graphic',new THREE.ShapeGeometry(size).scale(.84,.86,1).rotateY(Math.PI).translate(0,0,-.003*unit),painted('skateboardColor'));
    for(const y of [-.22,.22]){
      mount('Skateboard truck',new THREE.BoxGeometry(.145*unit,.026*unit,.029*unit).translate(0,y*unit,-.028*unit),metal);
      for(const x of [-.078,.078]){
        mount('Skateboard wheel',new THREE.CylinderGeometry(.026*unit,.026*unit,.030*unit,20)
          .rotateZ(Math.PI/2).translate(x*unit,y*unit,-.041*unit),{kind:'hard',c:'#ded3b6'});
        mount('Skateboard wheel bearing',new THREE.CylinderGeometry(.010*unit,.010*unit,.034*unit,12)
          .rotateZ(Math.PI/2).translate(x*unit,y*unit,-.041*unit),metal);
      }
    }
  }

  if(S.noseRing!=='none'||S.earRings!=='none'){
    const eyes=res.parts[1].geo.getAttribute('position'), p=skin.getAttribute('position');
    const eye=new THREE.Vector3();
    for(let i=0;i<eyes.count;i++)eye.add(new THREE.Vector3(eyes.getX(i), eyes.getY(i), eyes.getZ(i)));
    eye.divideScalar(eyes.count);
    const hx=res.B.headHalfW;
    if(S.noseRing!=='none'){
      const side=S.noseRing==='right'?-1:1;
      const x=side*hx*.19,y=eye.y-.037*unit;
      let z=eye.z;
      for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i)-x)<.011*unit&&Math.abs(p.getY(i)-y)<.012*unit)z=Math.max(z,p.getZ(i));
      ring('Nostril hoop',4,[x,y-.003*unit,z+.001*unit],.0053,.00105,X,{kind:'metal',ck:'noseRingColor'});
    }
    if(S.earRings!=='none'){
      const sides=S.earRings==='both'?[1,-1]:[S.earRings==='left'?1:-1];
      for(const side of sides){
        const y=eye.y-.035*unit;
        let x=side*hx*.86,z=res.B.headZ0+(res.B.headZ1-res.B.headZ0)*.47;
        for(let i=0;i<p.count;i++){
          if(Math.abs(p.getY(i)-y)>.015*unit||p.getZ(i)>eye.z-.020*unit||p.getZ(i)<res.B.headZ0+.022*unit)continue;
          if(side*p.getX(i)<=side*x)continue;
          x=p.getX(i);z=p.getZ(i);
        }
        ring('Earlobe hoop',4,[x+side*.002*unit,y-.011*unit,z],.012,.0016,X,{kind:'metal',ck:'earRingsColor'});
      }
    }
  }
  if(S.fingerRing!=='none'){
    const side=S.fingerRing==='left'?'L':'R', bone=FI[side][3][0], next=FI[side][3][1];
    const axis=J[next].clone().sub(J[bone]).normalize(), at=J[bone].clone().lerp(J[next],.28);
    ring('Finger band',bone,at.toArray(),.0082,.0022,axis,{kind:'metal',ck:'fingerRingColor'});
    const face=at.clone().add(new THREE.Vector3(0,.009*unit,0));
    block('Ring signet face',bone,face.toArray(),[.013,.005,.011],{kind:'metal',ck:'fingerRingColor'});
  }
  return parts;
}

function buildClothMH(S, res) {
  if (S.mechHands === 'on') S = Object.assign({}, S, { gloves: 'none' });
  const highVis=S.top==='highvis', inline=S.shoes==='inlineskates', quad=S.shoes==='quadskates';
  if(highVis||inline||quad)S={...S,top:highVis?'vest':S.top,
    shoes:inline?'strapped':quad?'hightop':S.shoes,topClosure:highVis?'zip':S.topClosure};
  /* the combat shirt and pants are cut like the long sleeve and the tactical pants, with their own details added on top */
  const combatTop = S.top === 'combat', combatPants = S.bottom === 'combatpants', overallPants = S.bottom === 'overalls';
  if (combatTop || combatPants || overallPants) { const real = S, alias = {}; if (overallPants) { alias.bottom = 'workpants'; alias.overalls = true; if (!real.bottomReinforce || real.bottomReinforce === 'auto') alias.bottomReinforce = 'off'; if (['tee','long','tank','loosetee','looselong','sweater','buttonup','polo'].includes(real.top)) alias.topTuck = 'in'; } if (combatTop) { alias.top = 'long'; if (!real.topSplit || real.topSplit === 'none') alias.topSplit = 'raglan'; } if (combatPants) { alias.bottom = 'tactical'; if (!real.bottomReinforce || real.bottomReinforce === 'auto') alias.bottomReinforce = 'off'; }
    S = new Proxy(real, { get: (o, key) => key in alias ? alias[key] : o[key], set: (o, key, v) => { o[key] = v; return true; } }); }
  const B = res.B, H = B.H, k = H / 1.75, P = B.P, J = res.J, A = MH.A, NB = MH.hdr.nBody, parts = [];
  res.clothParts = parts; // what is finished so far survives if a later item fails
  const nrm = res.parts[0].geo.attributes.normal.array, Y = f => f * H;
  const dom = v => A.si[v * 4];
  const LEG = new Set([13, 14, 15, 16, 17, 18]), HAND = new Set([8, 12]); for (let i = 19; i < 49; i++) HAND.add(i);
  const ARM = new Set([5, 6, 7, 9, 10, 11]);
  const pt = v => new THREE.Vector3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
  /* progress t along a limb chain a->b (0 at a, 1 at b) */
  const along = (v, a, b) => { const A0 = J[a], d = J[b].clone().sub(A0); return pt(v).sub(A0).dot(d) / d.lengthSq(); };
  const armT = (v) => { const L = P[v * 3] > 0; const u = L ? 6 : 10, h = L ? 8 : 12; return along(v, u, h); };
  const legT = (v) => { const L = P[v * 3] > 0; return along(v, L ? 13 : 16, L ? 15 : 18); };
  /* per-triangle planar UVs (0.5 m per tile) and wear tint; splits vertices so every triangle keeps its own projection */
  const wearK = S.clothWear === undefined ? 0.35 : S.clothWear;
  const hash3 = (x, y, z) => { const t = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return t - Math.floor(t); };
  const dirtK = S.clothDirt || 0, ageK = S.clothAge || 0;
  const vn = (x, y, z) => { const fx = Math.floor(x), fy = Math.floor(y), fz = Math.floor(z), tx = x - fx, ty = y - fy, tz = z - fz, sm = t => t * t * (3 - 2 * t), a = sm(tx), b = sm(ty), cc = sm(tz), h = (i, j, l) => hash3(fx + i, fy + j, fz + l), L = (p, q, t) => p + (q - p) * t;
    return L(L(L(h(0, 0, 0), h(1, 0, 0), a), L(h(0, 1, 0), h(1, 1, 0), a), b), L(L(h(0, 0, 1), h(1, 0, 1), a), L(h(0, 1, 1), h(1, 1, 1), a), b), cc); };
  const cl01 = t => Math.max(0, Math.min(1, t));
  const wearAt = (x, y, z, fv) => {
    if (wearK <= 0 && dirtK <= 0 && ageK <= 0) return [1, 1, 1];
    let jt = 0; for (const j of [7, 11, 14, 17, 2, 6, 10]) { const d = Math.hypot(x - J[j].x, y - J[j].y, z - J[j].z) / (0.055 * H); jt = Math.max(jt, Math.exp(-d * d) * (j === 2 ? 0.25 : 1)); }
    const edge = fv === null ? 0 : 1 - Math.min(1, Math.max(0, fv / (0.035 * H))), nz = vn(x * 45, y * 45, z * 45);
    const gnd = 1 - Math.min(1, y / (0.05 * H));
    const w = Math.min(1, (0.5 * edge + 0.8 * jt + 0.7 * gnd + 0.35 * nz * nz) * wearK * 1.2);
    let r = 1 - 0.38 * w, g = 1 - 0.44 * w, b = 1 - 0.52 * w;
    if (dirtK > 0) { /* mud climbs from the ground, grime on joints and in blotches */
      const n1 = 0.6 * vn(x * 11, y * 11, z * 11) + 0.4 * vn(x * 31, y * 31, z * 31), gh = cl01(1 - y / (0.10 * H + 0.42 * H * dirtK));
      const m = cl01((gh * (0.35 + 1.1 * n1) * 1.15 + jt * 0.5 + (n1 - 0.55) * 0.5) * dirtK * 1.9);
      r *= 1 - 0.6 * m; g *= 1 - 0.7 * m; b *= 1 - 0.84 * m; }
    if (ageK > 0) { /* yellowing, blotchy stains and sweat under the arms */
      const n2 = 0.55 * vn(x * 6, y * 6, z * 6) + 0.45 * vn(x * 19, y * 19, z * 19), bl = cl01((n2 - 0.45) / 0.3) * ageK;
      let sw = 0; for (const j of [6, 10]) { const d = Math.hypot(x - J[j].x * 0.8, y - (J[j].y - 0.045 * H), z - J[j].z) / (0.07 * H); sw = Math.max(sw, Math.exp(-d * d)); }
      const st = cl01(bl * 0.9 + sw * ageK * 0.9);
      r *= (1 - 0.06 * ageK) * (1 - 0.32 * st); g *= (1 - 0.13 * ageK) * (1 - 0.36 * st); b *= (1 - 0.30 * ageK) * (1 - 0.46 * st); }
    return [r, g, b];
  };
  const finishTex = (g, withColor) => {
    const tiles = 2 / clamp(Number(S.kitScale) || 1, 0.5, 3);
    const ix = g.index.array, pa = g.attributes.position.array, na = g.attributes.normal.array, sia = g.attributes.skinIndex.array, swa = g.attributes.skinWeight.array, ca = withColor ? g.attributes.color.array : null;
    const nT = ix.length / 3, P2 = new Float32Array(nT * 9), N2 = new Float32Array(nT * 9), I2 = new Uint16Array(nT * 12), W2 = new Float32Array(nT * 12), C2 = withColor ? new Float32Array(nT * 9) : null, U2 = new Float32Array(nT * 6);
    for (let t = 0; t < nT; t++) {
      const a = ix[t * 3], b = ix[t * 3 + 1], c = ix[t * 3 + 2];
      const ux = pa[b * 3] - pa[a * 3], uy = pa[b * 3 + 1] - pa[a * 3 + 1], uz = pa[b * 3 + 2] - pa[a * 3 + 2], vx = pa[c * 3] - pa[a * 3], vy = pa[c * 3 + 1] - pa[a * 3 + 1], vz = pa[c * 3 + 2] - pa[a * 3 + 2];
      const fx = Math.abs(uy * vz - uz * vy), fy = Math.abs(uz * vx - ux * vz), fz2 = Math.abs(ux * vy - uy * vx), ax = fx > fy && fx > fz2 ? 0 : (fy > fz2 ? 1 : 2);
      [a, b, c].forEach((v, e) => { const o = t * 3 + e; for (let q = 0; q < 3; q++) { P2[o * 3 + q] = pa[v * 3 + q]; N2[o * 3 + q] = na[v * 3 + q]; if (ca) C2[o * 3 + q] = ca[v * 3 + q]; } for (let q = 0; q < 4; q++) { I2[o * 4 + q] = sia[v * 4 + q]; W2[o * 4 + q] = swa[v * 4 + q]; }
        const x = pa[v * 3], y = pa[v * 3 + 1], z = pa[v * 3 + 2]; U2[o * 2] = (ax === 0 ? z : x) * tiles + 0.37; U2[o * 2 + 1] = (ax === 1 ? z : y) * tiles + 0.21; });
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P2, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N2, 3)); o.setAttribute('uv', new THREE.BufferAttribute(U2, 2));
    o.setAttribute('skinIndex', new THREE.BufferAttribute(I2, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(W2, 4)); if (C2) o.setAttribute('color', new THREE.BufferAttribute(C2, 3));
    o.setIndex(Array.from({ length: nT * 3 }, (_, i) => i)); return o;
  };
  /* shell cut by a signed field (meters, positive = covered): triangles are clipped exactly, so hems and necklines are clean lines */
  let topHemY = null, hoodieShape = null, T0 = () => null;
  /* loose cloth follows the bones more evenly than skin does; open edges keep their own weights so neighbouring panels still meet */
  const clothNet = idx => { let n = 0; for (const i of idx) if (i >= n) n = i + 1; const seen = new Map(), near = Array.from({ length: n }, () => []), edge = new Uint8Array(n);
    for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) { const a = idx[i + e], b = idx[i + (e + 1) % 3], key = Math.min(a, b) * 1e6 + Math.max(a, b), c = seen.get(key) || 0; seen.set(key, c + 1); if (!c) { near[a].push(b); near[b].push(a); } }
    for (const [key, c] of seen) if (c === 1) { const a = key % 1e6, b = Math.floor(key / 1e6); if (!edge[a]) near[a] = []; if (!edge[b]) near[b] = []; edge[a] = edge[b] = 1; near[a].push(b); near[b].push(a); } // points on an open edge only follow that edge
    return near; };
  const evenSkin = (sI, sW, near, passes) => { const n = near.length, used = [...new Set(sI)], slot = new Map(used.map((b, i) => [b, i])), NU = used.length; let w = new Float32Array(n * NU), o = new Float32Array(n * NU);
    for (let i = 0; i < n * 4; i++) w[(i >> 2) * NU + slot.get(sI[i])] += sW[i];
    for (let p = 0; p < passes; p++) { for (let i = 0; i < n; i++) { const l = near[i], m = i * NU, f = l.length ? .6 / l.length : 0, g = l.length ? .4 : 1; for (let b = 0; b < NU; b++) o[m + b] = w[m + b] * g; for (let q = 0; q < l.length; q++) { const j = l[q] * NU; for (let b = 0; b < NU; b++) o[m + b] += w[j + b] * f; } } [w, o] = [o, w]; }
    for (let i = 0; i < n; i++) { const best = []; for (let b = 0; b < NU; b++) if (w[i * NU + b] > .001) best.push([used[b], w[i * NU + b]]); best.sort((a, b) => b[1] - a[1]); best.length = Math.min(4, best.length); const sum = best.reduce((s, x) => s + x[1], 0) || 1; for (let c = 0; c < 4; c++) { sI[i * 4 + c] = best[c]?.[0] || 0; sW[i * 4 + c] = (best[c]?.[1] || 0) / sum; } } };
  /* relaxes tiny creases where the body under the cloth folds back on itself */
  const evenCloth = (pos, near, passes) => { for (let p = 0; p < passes; p++) { const old = pos.slice(); for (let i = 0; i < near.length; i++) if (near[i].length) for (let c = 0; c < 3; c++) { let s = 0; for (const j of near[i]) s += old[j * 3 + c]; pos[i * 3 + c] = old[i * 3 + c] * .5 + s / near[i].length * .5; } } };
  /* split long edges so folds have enough points; both triangles on an edge split it the same way, so no gaps appear */
  const refine = (pos, nr, sI, sW, col, idx, longest) => { let tri = idx;
    for (let pass = 0; pass < 2; pass++) { const mids = new Map(), out = [], long = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) > longest;
      const mid = (a, b) => { const key = Math.min(a, b) * 1e6 + Math.max(a, b); let m = mids.get(key); if (m !== undefined) return m; m = pos.length / 3; mids.set(key, m); for (const list of [pos, nr, col]) for (let c = 0; c < 3; c++) list.push((list[a * 3 + c] + list[b * 3 + c]) / 2);
        const w = new Map(); for (const v of [a, b]) for (let c = 0; c < 4; c++) if (sW[v * 4 + c] > 0) w.set(sI[v * 4 + c], (w.get(sI[v * 4 + c]) || 0) + sW[v * 4 + c] / 2); const best = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = best.reduce((s, p) => s + p[1], 0) || 1; for (let c = 0; c < 4; c++) { sI.push(best[c]?.[0] || 0); sW.push((best[c]?.[1] || 0) / sum); } return m; };
      for (let i = 0; i < tri.length; i += 3) { let t = [tri[i], tri[i + 1], tri[i + 2]], l = [long(t[0], t[1]), long(t[1], t[2]), long(t[2], t[0])]; const n = l.filter(Boolean).length;
        if (!n) { out.push(...t); continue; }
        if (n === 3) { const a = mid(t[0], t[1]), b = mid(t[1], t[2]), c = mid(t[2], t[0]); out.push(t[0], a, c, a, t[1], b, c, b, t[2], a, b, c); continue; }
        const turn = n === 1 ? l.indexOf(true) : (l.indexOf(false) + 1) % 3; t = [t[turn], t[(turn + 1) % 3], t[(turn + 2) % 3]]; const a = mid(t[0], t[1]);
        if (n === 1) out.push(t[0], a, t[2], a, t[1], t[2]); else { const b = mid(t[1], t[2]); out.push(t[0], a, t[2], a, b, t[2], a, t[1], b); } }
      tri = out; } return tri; };
  const shellF = (name, ck, fld, off, extra = {}) => {
    const f = new Float32Array(NB); for (let v = 0; v < NB; v++) f[v] = fld(v);
    let idx = []; const pos = [], nr = [], sI = [], sW = [], col = [], map = new Map(), mk = (key, fn) => { let i = map.get(key); if (i === undefined) { i = pos.length / 3; map.set(key, i); fn(i); } return i; };
    const orig = v => mk(v, () => { const o = typeof off === 'function' ? off(v) : off; for (let c = 0; c < 3; c++) { pos.push(P[v * 3 + c] + nrm[v * 3 + c] * o * k); nr.push(nrm[v * 3 + c]); } for (let j = 0; j < 4; j++) { sI.push(A.si[v * 4 + j]); sW.push(A.sw[v * 4 + j]); } col.push(...wearAt(P[v * 3], P[v * 3 + 1], P[v * 3 + 2], f[v])); });
    const edge = (p, q) => { const lo = Math.min(p, q), hi = Math.max(p, q); return mk(lo * NB + hi + 1e7, () => { const t = f[lo] / (f[lo] - f[hi]), near = t < 0.5 ? lo : hi, o = typeof off === 'function' ? off(near) : off; const n = new THREE.Vector3(0, 0, 0);
      for (let c = 0; c < 3; c++) n.setComponent(c, nrm[lo * 3 + c] + (nrm[hi * 3 + c] - nrm[lo * 3 + c]) * t); n.normalize();
      for (let c = 0; c < 3; c++) { pos.push(P[lo * 3 + c] + (P[hi * 3 + c] - P[lo * 3 + c]) * t + n.getComponent(c) * o * k); nr.push(n.getComponent(c)); } if (name === 'Top' || name === 'TopB') {
        const weights = new Map();
        for (const [v, factor] of [[lo, 1-t], [hi, t]]) for (let j = 0; j < 4; j++) {
          const bone = A.si[v * 4 + j]; weights.set(bone, (weights.get(bone) || 0) + factor * A.sw[v * 4 + j]);
        }
        const ranked = [...weights].sort((a,b) => b[1]-a[1]).slice(0,4), total = ranked.reduce((n,w) => n+w[1],0);
        for (let j=0;j<4;j++) { sI.push(ranked[j]?.[0] || 0); sW.push(total > 0 ? (ranked[j]?.[1] || 0)/total : j === 0 ? 1 : 0); }
      } else { for (let j = 0; j < 4; j++) { sI.push(A.si[near * 4 + j]); sW.push(A.sw[near * 4 + j]); } } const L = pos.length - 3; col.push(...wearAt(pos[L], pos[L + 1], pos[L + 2], null)); }); };
    for (let i = 0; i < A.tris.length; i += 3) {
      const t3 = [A.tris[i], A.tris[i + 1], A.tris[i + 2]], ins = t3.map(v => f[v] >= 0);
      if (!ins[0] && !ins[1] && !ins[2]) continue;
      if (ins[0] && ins[1] && ins[2]) { idx.push(orig(t3[0]), orig(t3[1]), orig(t3[2])); continue; }
      const poly = []; for (let e = 0; e < 3; e++) { const p = t3[e], q = t3[(e + 1) % 3]; if (f[p] >= 0) poly.push(orig(p)); if ((f[p] >= 0) !== (f[q] >= 0)) poly.push(edge(p, q)); }
      for (let e = 1; e + 1 < poly.length; e++) idx.push(poly[0], poly[e], poly[e + 1]);
    }
    if (!idx.length) return;
    // Shape garment vertices (and their decals) on one shared cloth envelope, never the body itself.
    const onTop = /^(TopB?|Graphic|Patch|OverallBib|ShirtTie)$/.test(name) && T0(), onLeg = /^BottomB?$/.test(name);
    if (onTop || onLeg) idx = refine(pos, nr, sI, sW, col, idx, Y(.0115));
    if (onTop && topShape) { const extra = typeof off === 'number' ? Math.max(0, off - onTop.o) * k : 0; for (let q = 0; q < pos.length; q += 3) { const p = topShape(pos[q], pos[q + 1], pos[q + 2], extra); pos[q] = p[0]; pos[q + 1] = p[1]; pos[q + 2] = p[2]; } }
    // trouser legs hang from the shin, so a wide hem does not tip with the foot
    if (onLeg && BL > .85 && !tuck) for (let q = 0; q < sI.length; q += 4) for (const [foot, shin] of [[15, 14], [18, 17]]) { let moved = 0, at = -1; for (let c = 0; c < 4; c++) { if (sI[q + c] === foot) { moved += sW[q + c]; sW[q + c] = 0; if (at < 0) at = c; } } if (moved) { const own = [0, 1, 2, 3].find(c => sI[q + c] === shin && sW[q + c] > 0); if (own !== undefined) sW[q + own] += moved; else { sI[q + at] = shin; sW[q + at] = moved; } } }
    const net = name !== 'Graphic' && name !== 'Patch' && (onLeg && legCloth || onTop && topShape) ? clothNet(idx) : null;
    if (net && !(onLeg && tuck)) evenSkin(sI, sW, net, 10);
    if (onLeg && legCloth) for (let q = 0; q < pos.length; q += 3) { const p = legCloth.move(pos[q], pos[q + 1], pos[q + 2], 0); pos[q] = p[0]; pos[q + 2] = p[2];
      if (T0()?.under && p[1] > topHemY - Y(.030)) { const x = p[0], z = p[2] - J[2].z, r = Math.hypot(x, z), a = Math.atan2(x, z), max = T0().under(a, Math.max(p[1], topHemY)), f = sstepF(topHemY - Y(.030), topHemY - Y(.002), p[1]); if (r > max) { const n = lerp(r, max, f) / r; pos[q] = x * n; pos[q + 2] = J[2].z + z * n; } } }
    if (net) evenCloth(pos, net, 2);
    if(hoodieShape && ['Top','TopB','Graphic','Patch'].includes(name)) for(let q=0;q<pos.length/3;q++){
      const i=q*3, p=hoodieShape(pos[i],pos[i+1],pos[i+2],nr[i],nr[i+1],nr[i+2],sI[q*4],typeof off==='number'?off:0);
      pos[i]=p[0];pos[i+1]=p[1];pos[i+2]=p[2];
      if(name==='Top'||name==='TopB'){const shade=p[3];for(let c=0;c<3;c++)col[i+c]*=shade;}
    }
    if(name==='HoodieWaistband')for(let q=0;q<pos.length/3;q++){const i=q*3,phase=Math.atan2(pos[i],pos[i+2]-J[2].z)*40,rib=0.0010*H*(0.5+0.5*Math.cos(phase));pos[i]+=nr[i]*rib;pos[i+2]+=nr[i+2]*rib;pos[i+1]=Math.max(topHemY,pos[i+1]);for(let c=0;c<3;c++)col[i+c]*=0.76+0.20*(0.5+0.5*Math.cos(phase));}
    // Keep the torso hem level even when the shell normal has a downward component.
    if (topHemY !== null && (name === 'Top' || name === 'TopB')) for (let q=0;q<pos.length/3;q++) {
      const bone=sI[q*4];
      if (bone<=4) pos[q*3+1]=Math.max(topHemY,pos[q*3+1]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4));
    g.setIndex(idx); g.computeVertexNormals();
    let out = g;
    if (extra.tex !== false) { g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); out = finishTex(g, true); }
    parts.push(Object.assign({ geo: out, name, kind: 'cloth', ck, double: true }, extra));
  };
  const shell = (name, ck, test, off, extra) => shellF(name, ck, v => test(v) ? 0.01 : -0.01, off, extra);
  const wearCol = g => { const pa = g.attributes.position.array, o = new Float32Array(pa.length); for (let q = 0; q < pa.length; q += 3) { const w = wearAt(pa[q], pa[q + 1], pa[q + 2], null); o[q] = w[0]; o[q + 1] = w[1]; o[q + 2] = w[2]; } return o; };
  const rigidB = (g, name, spec, bone) => { for (const kk of Object.keys(g.attributes)) if (kk !== 'position') g.deleteAttribute(kk); const n = g.attributes.position.count, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4); if (!g.index) g.setIndex(Array.from({ length: n }, (_, q) => q)); for (let i = 0; i < n; i++) { sI[i * 4] = bone; sW[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3)); parts.push(Object.assign({ geo: finishTex(g, true), name }, spec)); };
  const OUT = -0.004, sstepF = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const waist = Y(S.bottomWaist==='low'?.535:S.bottomWaist==='high'?.595:S.bottomWaist==='mid'?.575:S.bottom === 'lowjeans' ? .535 : S.bottom==='dresspants'?.585:.575), armLen = side => J[side > 0 ? 8 : 12].distanceTo(J[side > 0 ? 6 : 10]);
  const J6x = Math.abs(J[6].x), J6y = J[6].y, J3y = J[3].y, J2z = J[2].z;
  /* neckline: scoop in front, higher at the back; returns meters above the cut */
  const neckF = (v, sc, collar = 0) => {
    const x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2];
    const front = 0.35 + 0.65 * sstepF(J2z - 0.025 * H, J2z + 0.035 * H, z);
    const scoop = 1 - sstepF(0, 0.085 * H, x);
    const height = S.top==='turtle' ? J3y+.012*H : collar > 0 ? J3y + (J[4].y - J3y) * collar : J3y + 0.012 * H;
    return height - sc * H * front * scoop - y;
  };
  const torsoBone = b => b <= 2;
  // Attachments use the morphed torso rather than a percentage of standing height.
  const chestY = J[2].y + 0.45 * (J3y - J[2].y);
  const chestSpan = Math.max(0.05 * H, J3y - J[1].y);
  let chestHalf = 0;
  for (let v=0;v<NB;v++) if (torsoBone(dom(v)) && Math.abs(P[v*3+1]-chestY)<0.035*H) chestHalf=Math.max(chestHalf,Math.abs(P[v*3]));
  chestHalf = Math.max(0.055*H, chestHalf || J6x*0.8);
  const chestAnchor = (side, dx, dy, w, h, lower=J[1].y, upper=J3y) => {
    const xlim=Math.max(0,chestHalf-w/2-0.004*H), ymin=lower+h/2, ymax=upper-h/2;
    return [clamp(side*chestHalf*0.53 + clamp(Number(dx)||0,-1,1)*chestHalf, -xlim,xlim),
      ymin<=ymax ? clamp(chestY+clamp(Number(dy)||0,-1,1)*chestSpan*0.5,ymin,ymax) : (lower+upper)/2];
  };
  /* ---- detail helpers: surface probes, skin transfer from the nearest body vertex, ribbons and stitched patches ---- */
  const nonIdxG = g => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const kk of Object.keys(n.attributes)) if (kk !== 'position') n.deleteAttribute(kk); n.setIndex(Array.from({ length: n.attributes.position.count }, (_, q) => q)); return n; };
  const loftG = (rings, closed) => { const pos = [], idx = [], m = rings[0].length + (closed ? 1 : 0); for (const r of rings) { for (const p of r) pos.push(p[0], p[1], p[2]); if (closed) pos.push(r[0][0], r[0][1], r[0][2]); } for (let a = 0; a < rings.length - 1; a++) for (let b = 0; b < m - 1; b++) { const q = a * m + b; idx.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
  let _grid = null; const GSZ = 0.02 * H;
  const gridInit = () => { _grid = new Map(); for (let v = 0; v < NB; v++) { const key = Math.floor(P[v * 3] / GSZ) + ',' + Math.floor(P[v * 3 + 1] / GSZ) + ',' + Math.floor(P[v * 3 + 2] / GSZ); let a = _grid.get(key); if (!a) _grid.set(key, a = []); a.push(v); } };
  const nearestV = (x, y, z) => { if (!_grid) gridInit(); const ix = Math.floor(x / GSZ), iy = Math.floor(y / GSZ), iz = Math.floor(z / GSZ); let best = -1, bd = 1e9;
    for (let r = 1; r <= 3 && best < 0; r++) for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) for (let d = -r; d <= r; d++) { const l = _grid.get((ix + a) + ',' + (iy + b) + ',' + (iz + d)); if (l) for (const v of l) { const e = (P[v * 3] - x) ** 2 + (P[v * 3 + 1] - y) ** 2 + (P[v * 3 + 2] - z) ** 2; if (e < bd) { bd = e; best = v; } } }
    return best < 0 ? 0 : best; };
  const addSkinned = (g, name, spec) => { g = nonIdxG(g); g.computeVertexNormals(); const n = g.attributes.position.count, pa = g.attributes.position.array, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4);
    for (let q = 0; q < n; q++) { const v = nearestV(pa[q * 3], pa[q * 3 + 1], pa[q * 3 + 2]); for (let j = 0; j < 4; j++) { sI[q * 4 + j] = A.si[v * 4 + j]; sW[q * 4 + j] = A.sw[v * 4 + j]; } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
    parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', fab: 'plain', double: true }, spec)); };
  /* a sheet (rows of points) whose skin weights are taken from the body and then evened out over the sheet, so its edges stay smooth when the body is posed */
  const addSheet = (rows, closed, name, spec, passes = 10) => {
    const R = rows.length, M = rows[0].length; let w = rows.map(row => row.map(p => { const v = nearestV(p[0], p[1], p[2]), m = new Map(); for (let j = 0; j < 4; j++) if (A.sw[v * 4 + j] > 0) m.set(A.si[v * 4 + j], (m.get(A.si[v * 4 + j]) || 0) + A.sw[v * 4 + j]); return m; }));
    for (let pass = 0; pass < passes; pass++) w = w.map((row, r) => row.map((_, c) => { const m = new Map(), side = k => closed ? (k + M) % M : clamp(k, 0, M - 1); for (const [q, f] of [[w[r][c], .4], [w[Math.max(0, r - 1)][c], .15], [w[Math.min(R - 1, r + 1)][c], .15], [w[r][side(c - 1)], .15], [w[r][side(c + 1)], .15]]) for (const [b, x] of q) m.set(b, (m.get(b) || 0) + x * f); return m; }));
    const g = loftG(rows, closed), sI = [], sW = []; for (const row of w) for (const m of closed ? [...row, row[0]] : row) { const best = [...m].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = best.reduce((s, p) => s + p[1], 0) || 1; for (let j = 0; j < 4; j++) { sI.push(best[j]?.[0] || 0); sW.push((best[j]?.[1] || 0) / sum); } }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
    parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', fab: 'plain', double: true }, spec));
  };
  const frontSet = b => b <= 2, lowerSet = b => b <= 1 || b === 13 || b === 16, thighSet = b => b === 13 || b === 16;
  /* z of the body surface at (x, y): front = largest z, back = smallest z; null when nothing is there */
  const zSurf = (x, y, front, set, r0 = 0.012 * H) => { for (const [m, useSet] of [[1, 1], [2, 1], [3, 1], [1, 0], [2, 0]]) { const r = r0 * m, cand = []; let z = front ? -9 : 9; for (let v = 0; v < NB; v++) if (Math.abs(P[v * 3] - x) < r && Math.abs(P[v * 3 + 1] - y) < r && (!useSet || set(dom(v)))) { cand.push(v); z = front ? Math.max(z, P[v * 3 + 2]) : Math.min(z, P[v * 3 + 2]); }
    if (Math.abs(z) < 8) { let sw = 0, sz = 0; for (const v of cand) { if (Math.abs(P[v * 3 + 2] - z) > 0.014 * H) continue; const w = 1 / (0.004 * H + Math.hypot(P[v * 3] - x, P[v * 3 + 1] - y)); sw += w; sz += w * P[v * 3 + 2]; } return sz / sw; } } return null; };
  /* x of the outer side of the leg at (y, z) */
  const xSurf = (s, y, z, set, r0 = 0.014 * H) => { for (const [m, useSet] of [[1, 1], [2, 1], [3, 1], [1, 0], [2, 0]]) { const r = r0 * m, cand = []; let mx = -9; for (let v = 0; v < NB; v++) if (P[v * 3] * s > 0 && Math.abs(P[v * 3 + 1] - y) < r && Math.abs(P[v * 3 + 2] - z) < r && (!useSet || set(dom(v)))) { cand.push(v); mx = Math.max(mx, Math.abs(P[v * 3])); }
    if (mx > 0) { let sw = 0, sx = 0; for (const v of cand) { if (mx - Math.abs(P[v * 3]) > 0.014 * H) continue; const w = 1 / (0.004 * H + Math.hypot(P[v * 3 + 1] - y, P[v * 3 + 2] - z)); sw += w; sx += w * Math.abs(P[v * 3]); } return sx / sw; } } return null; };
  const tubeG = (pts, rad, closed) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), closed, 'catmullrom', 0.3), Math.max(8, pts.length * 3), rad, 6, closed);
  const trimSpec = ck => ({ kind: 'cloth', ck, tex: false });
  /* stitched, raised patch on the body: pf(u, v) returns the surface point for u, v in [0, 1] or null */
  const patchOn = (pf, nx, ny, name, spec, stitchCk, dirv) => {
    const rows = []; for (let j = 0; j <= ny; j++) { const r = []; for (let i = 0; i <= nx; i++) { const p = pf(i / nx, j / ny, 0); if (!p) return; r.push(p); } rows.push(r); }
    for (let ps = 0; ps < 3; ps++) { const cp = rows.map(r => r.map(p => p.slice())); for (let j = 1; j < ny; j++) for (let i = 1; i < nx; i++) for (let q = 0; q < 3; q++) rows[j][i][q] = (cp[j][i][q] * 4 + cp[j - 1][i][q] + cp[j + 1][i][q] + cp[j][i - 1][q] + cp[j][i + 1][q]) / 8; }
    { const a = new THREE.Vector3(...rows[0][0]), n = new THREE.Vector3(...rows[0][nx]).sub(a).cross(new THREE.Vector3(...rows[ny][0]).sub(a)), out = dirv || [0, 0, 1]; // the cloth side of a patch faces outward
      addSkinned(loftG(n.x * out[0] + n.y * out[1] + n.z * out[2] < 0 ? rows.map(r => r.slice().reverse()) : rows, false), name, spec); }
    if (stitchCk) { const per = [], up = 0.0016 * H, at = (j, i) => [rows[j][i][0] + dirv[0] * up, rows[j][i][1] + dirv[1] * up, rows[j][i][2] + dirv[2] * up];
      for (let i = 1; i < nx; i++) per.push(at(1, i)); for (let j = 1; j < ny; j++) per.push(at(j, nx - 1)); for (let i = nx - 1; i > 1; i--) per.push(at(ny - 1, i)); for (let j = ny - 1; j > 1; j--) per.push(at(j, 1));
      if (per.length > 6) addSkinned(tubeG(per, 0.0013 * H, true), name + 'Stitch', trimSpec(stitchCk)); }
  };
  const partMeshes = re => parts.filter(p => re.test(p.name)).map(p => new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
  const skinMesh = () => new THREE.Mesh(res.parts[0].geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  /* radii at evenly spaced angles, pulled taut like a band: hollows are bridged by straight lines */
  const tautRing = rs => {
    const N = rs.length, pts = rs.map((r, i) => [Math.sin(i / N * 2 * Math.PI) * r, Math.cos(i / N * 2 * Math.PI) * r]).filter((p, i) => rs[i] > 1e-5).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (pts.length < 3) return rs.slice();
    const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const chain = list => { const out = []; for (const p of list) { while (out.length > 1 && cross(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop(); out.push(p); } out.pop(); return out; };
    const hull = [...chain(pts), ...chain(pts.slice().reverse())];
    return rs.map((r, i) => { const dx = Math.sin(i / N * 2 * Math.PI), dz = Math.cos(i / N * 2 * Math.PI); let best = r;
      for (let e = 0; e < hull.length; e++) { const p = hull[e], q = hull[(e + 1) % hull.length], sx = q[0] - p[0], sz = q[1] - p[1], d = dx * sz - dz * sx; if (Math.abs(d) < 1e-12) continue; const t = (p[0] * sz - p[1] * sx) / d, u = (p[0] * dz - p[1] * dx) / d; if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) best = Math.max(best, t); }
      return best; });
  };
  /* distance from the vertical axis (0, zc) to the outside of some meshes, at angle a and height y; 0 when nothing is there */
  const outerReach = (caster, meshes, zc, far = H) => (a, y) => { const dx = Math.sin(a), dz = Math.cos(a); caster.set(new THREE.Vector3(dx * far, y, zc + dz * far), new THREE.Vector3(-dx, 0, -dz)); const hit = caster.intersectObjects(meshes, false)[0]; return hit && hit.distance < far ? far - hit.distance : 0; };
  /* cut a clean strip or panel out of finished garments. Each field is positive inside; narrow stripes stay whole because every
     triangle is clipped against each edge in turn */
  const stripOn = (sources, name, fields, lift, spec) => {
    const pos = [], nr = [], sI = [], sW = [];
    const mix = (a, b, t) => { const w = new Map(); for (const [v, f] of [[a, 1 - t], [b, t]]) for (const [bone, x] of v.w) w.set(bone, (w.get(bone) || 0) + x * f); return { p: a.p.map((x, i) => lerp(x, b.p[i], t)), n: a.n.map((x, i) => lerp(x, b.n[i], t)), w: [...w] }; };
    for (const part of parts.filter(p => sources.test(p.name))) { const A0 = part.geo.attributes, ix = part.geo.index.array;
      for (let q = 0; q < ix.length; q += 3) {
        const c3 = [0, 1, 2].map(e => [A0.position.getX(ix[q + e]), A0.position.getY(ix[q + e]), A0.position.getZ(ix[q + e])]), b3 = A0.skinIndex.array[ix[q] * 4 + [0, 1, 2, 3].reduce((m, c) => A0.skinWeight.array[ix[q] * 4 + c] > A0.skinWeight.array[ix[q] * 4 + m] ? c : m, 0)];
        if (fields.some(field => field(c3[0], b3) < 0 && field(c3[1], b3) < 0 && field(c3[2], b3) < 0)) continue;
        let poly = [0, 1, 2].map(e => { const i = ix[q + e]; return { p: [A0.position.getX(i), A0.position.getY(i), A0.position.getZ(i)], n: [A0.normal.getX(i), A0.normal.getY(i), A0.normal.getZ(i)], w: [0, 1, 2, 3].map(c => [A0.skinIndex.array[i * 4 + c], A0.skinWeight.array[i * 4 + c]]).filter(w => w[1] > 0) }; });
        const bone = poly[0].w.reduce((m, w) => w[1] > m[1] ? w : m, [0, 0])[0];
        for (const field of fields) { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], fa = field(a.p, bone), fb = field(b.p, bone); if (fa >= 0) out.push(a); if ((fa >= 0) !== (fb >= 0)) out.push(mix(a, b, fa / (fa - fb))); } poly = out; if (poly.length < 3) break; }
        for (let i = 1; i + 1 < poly.length; i++) for (const v of [poly[0], poly[i], poly[i + 1]]) { const n = new THREE.Vector3(...v.n).normalize(); pos.push(v.p[0] + n.x * lift, v.p[1] + n.y * lift, v.p[2] + n.z * lift); nr.push(n.x, n.y, n.z); const w = v.w.sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((s, x) => s + x[1], 0) || 1; for (let c = 0; c < 4; c++) { sI.push(w[c]?.[0] || 0); sW.push((w[c]?.[1] || 0) / sum); } }
      } }
    if (!pos.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4));
    g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i)); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
    parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', double: true }, spec));
  };
  /* distance from the neck's axis to the skin, at angle a (0 = front) and height y */
  const neckAxisZ = J[3].z + Y(.014); let neckTris = null;
  const neckReach = (a, y) => {
    if (!neckTris) { neckTris = []; for (let i = 0; i < A.tris.length; i += 3) { const t = [A.tris[i], A.tris[i + 1], A.tris[i + 2]]; if (t.every(v => [2, 3, 4, 5, 9].includes(dom(v)) && Math.abs(P[v * 3 + 1] - J3y) < Y(.07))) neckTris.push(t.map(pt)); } }
    const ray = new THREE.Ray(new THREE.Vector3(0, y, neckAxisZ), new THREE.Vector3(Math.sin(a), 0, Math.cos(a))), hit = new THREE.Vector3(); let r = 0;
    for (const t of neckTris) if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) r = Math.max(r, Math.hypot(hit.x, hit.z - neckAxisZ));
    return r || Y(.034);
  };
  /* the outline of the finished top around the neck: for a direction, the path [radius, height] from the neck down over shoulder or chest */
  const neckOutline = () => {
    const base = J3y + Y(.004), tris = [];
    for (const part of parts.filter(p => /^TopB?$/.test(p.name))) { const p = part.geo.attributes.position, ix = part.geo.index.array;
      for (let i = 0; i < ix.length; i += 3) { const t = [0, 1, 2].map(e => new THREE.Vector3().fromBufferAttribute(p, ix[i + e])); if (t.every(v => v.y > J3y - Y(.16) && Math.hypot(v.x, v.z - neckAxisZ) < Y(.17))) { const x = t[0].x + t[1].x + t[2].x, z = t[0].z + t[1].z + t[2].z - 3 * neckAxisZ; tris.push([t, Math.atan2(x, z)]); } } }
    const ray = new THREE.Ray(new THREE.Vector3(0, base, neckAxisZ), new THREE.Vector3()), hit = new THREE.Vector3();
    return a => { const near = tris.filter(([, b]) => Math.cos(a - b) > .85), out = [];
      for (let i = 0; i <= 26; i++) { const phi = lerp(-.1, 1.3, i / 26); ray.direction.set(Math.sin(a) * Math.cos(phi), -Math.sin(phi), Math.cos(a) * Math.cos(phi)); let d = Infinity; for (const [t] of near) if (ray.intersectTriangle(t[0], t[1], t[2], false, hit)) d = Math.min(d, hit.distanceTo(ray.origin)); if (d < Y(.15)) out.push([d * Math.cos(phi), base - d * Math.sin(phi)]); }
      return out; };
  };
  /* follow an outline from a starting point for a given length: [radius, height, normal radius, normal height] at even steps */
  const layPath = (start, outline, length, steps) => {
    const line = [start, ...outline.filter(p => p[0] > start[0] + Y(.002) && p[1] < start[1] - Y(.001))]; let last = line[line.length - 1];
    if (line.length < 2) line.push(last = [start[0] + Y(.01), start[1] - Y(.02)]);
    line.push([last[0] + Y(.03), last[1] - Y(.10)]);
    const out = []; let s = 0, travelled = 0;
    for (let j = 0; j <= steps; j++) { const want = length * j / steps; let d = Math.hypot(line[s + 1][0] - line[s][0], line[s + 1][1] - line[s][1]); while (travelled + d < want && s < line.length - 2) { travelled += d; s++; d = Math.hypot(line[s + 1][0] - line[s][0], line[s + 1][1] - line[s][1]); }
      const f = d > 0 ? (want - travelled) / d : 0, dr = (line[s + 1][0] - line[s][0]) / (d || 1), dy = (line[s + 1][1] - line[s][1]) / (d || 1); out.push([lerp(line[s][0], line[s + 1][0], f), lerp(line[s][1], line[s + 1][1], f), -dy, dr]); }
    return out;
  };
  /* cloth that starts near the neck and lies on the finished top all the way around, except for a gap at the front (angle start).
     Returns rows of [radius, height, angle] around the neck axis and the outward direction of every point */
  const layAround = (N, M, start, first, length, thickness) => {
    const zc = neckAxisZ, outline = neckOutline(), rows = Array.from({ length: M + 1 }, () => []);
    for (let i = 0; i <= N; i++) { const a = lerp(start, 2 * Math.PI - start, i / N); layPath(first(a), outline(a), length(Math.min(a, 2 * Math.PI - a)), M).forEach((p, j) => rows[j].push([p[0], p[1], a])); }
    rows.forEach((row, j) => { for (let pass = 0; pass < (j < 2 ? 6 : 26); pass++) { const c = row.map(p => p.slice()); for (let i = 0; i <= N; i++) for (const e of [0, 1]) row[i][e] = (c[Math.max(0, i - 1)][e] + 2 * c[i][e] + c[Math.min(N, i + 1)][e]) / 4; } });
    // lift the whole sheet evenly off the garment, straight out from its own surface
    const local = partMeshes(/^TopB?$/).map(m => { const p = m.geometry.attributes.position, ix = m.geometry.index.array, g = new THREE.BufferGeometry(), near = []; for (let q = 0; q < ix.length; q += 3) if ([0, 1, 2].some(e => p.getY(ix[q + e]) > J3y - Y(.15) && Math.hypot(p.getX(ix[q + e]), p.getZ(ix[q + e]) - zc) < Y(.17))) near.push(ix[q], ix[q + 1], ix[q + 2]); g.setAttribute('position', p); g.setIndex(near); return new THREE.Mesh(g, m.material); });
    const probe = new THREE.Raycaster(), far = Y(.05), normals = rows.map(() => []), push = rows.map(() => []);
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const p = rows[Math.max(0, j - 1)][i], q = rows[Math.min(M, j + 1)][i], dr = q[0] - p[0], dy = q[1] - p[1], d = Math.hypot(dr, dy) || 1; normals[j].push([Math.max(0, -dy / d), Math.max(.15, dr / d)]); }
    rows.forEach((row, j) => row.forEach(([r, y, a], i) => { const [nr, ny] = normals[j][i], dir = new THREE.Vector3(nr * Math.sin(a), ny, nr * Math.cos(a)).normalize(), at = new THREE.Vector3(r * Math.sin(a), y, zc + r * Math.cos(a));
      probe.set(at.clone().addScaledVector(dir, far), dir.clone().negate()); const hit = probe.intersectObjects(local, false)[0], room = Y(lerp(.003, .0065, Math.min(1, j / 3))) * thickness; push[j].push(hit ? Math.max(0, far - hit.distance + room) : 0); }));
    const wide = push.map((r, j) => r.map((_, i) => { let m = 0; for (let q = -1; q <= 1; q++) for (let w = -4; w <= 4; w++) m = Math.max(m, push[clamp(j + q, 1, M)][clamp(i + w, 0, N)]); return j ? m : 0; }));
    for (let pass = 0; pass < 6; pass++) for (const r of wide) { const c = r.slice(); for (let i = 0; i <= N; i++) r[i] = (c[Math.max(0, i - 1)] + 2 * c[i] + c[Math.min(N, i + 1)]) / 4; }
    rows.forEach((row, j) => row.forEach((p, i) => { p[0] += normals[j][i][0] * wide[j][i]; p[1] += normals[j][i][1] * wide[j][i]; }));
    return { rows, normals };
  };
  /* leave out the garment surface hidden under such a sheet, so it cannot push through when the shoulders move */
  const hideUnder = (sheet, margin) => { const M = sheet.length - 1, N = sheet[0].length - 1;
    for (const part of parts.filter(p => /^TopB?$/.test(p.name))) { const p = part.geo.attributes.position, ix = part.geo.index.array, hidden = new Uint8Array(p.count), keep = [];
      for (let v = 0; v < p.count; v++) { const x = p.getX(v), y = p.getY(v), z = p.getZ(v); if (y < J3y - Y(.14) || Math.hypot(x, z - neckAxisZ) > Y(.2)) continue; let best = Infinity, bi = 0, bj = 0;
        sheet.forEach((row, j) => row.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < best) { best = d; bi = i; bj = j; } }));
        if (best < Y(.018) ** 2 && Math.hypot(...[0, 1, 2].map(e => sheet[bj][bi][e] - sheet[M][bi][e])) > margin && bi > 2 && bi < N - 2) hidden[v] = 1; }
      for (let q = 0; q < ix.length; q += 3) if (!(hidden[ix[q]] && hidden[ix[q + 1]] && hidden[ix[q + 2]])) keep.push(ix[q], ix[q + 1], ix[q + 2]);
      part.geo.setIndex(keep); } };
  /* hems, cuffs and bands take the color and pattern of the panel they sit on, unless they have a color of their own */
  const trimOn = (garment, name, fields, lift, spec, panel, own) => { const pat = garment === 'Top' ? 'topPattern' : 'bottomPattern', look = S[pat] && S[pat] !== 'solid' && !own ? { pk: pat, ck2: garment === 'Top' ? 'topColor2' : 'bottomColor2' } : {};
    stripOn(new RegExp('^' + garment + '$'), name, fields, lift, { ...look, ...spec }); stripOn(new RegExp('^' + garment + 'B$'), name, fields, lift, { ...look, ...spec, ck: own ? spec.ck : panel }); };
  /* ---- cloth shape ----
     Garments are cut from the body's surface, then every point is moved onto a cloth surface: rings that are pulled tight
     around the body like a band, given ease, and allowed to hang from the highest points instead of following each muscle. */
  const pant = PANT_PROFILES[S.bottom], BL = pant && (S.bottomLength > 0 ? clamp(S.bottomLength,.2,.995) : pant[0]);
  const fit = S.bottomFit || 'auto';
  const boot = ['boots','kneeboot','hightop','hiking','expedition','combat','strapped','sidezip','workboot','fireboot','motorboot','tallboot','western','gothboot','futureboot'].includes(S.shoes);
  const tuck = boot && S.bottomBootFit==='tuck';
  const bottomFabric = S.bottomFabric==='auto' || !S.bottomFabric ? (pant?.[6]||'twill') : S.bottomFabric;
  { let a = 0, b = 0; for (let i = 0; i < NB * 3; i += 5) { a += P[i] * (i % 97 + 1); b += P[i] * P[i]; } const sign = [H, a, b].join(); if (bodyMeasure.sign !== sign) { bodyMeasure.sign = sign; bodyMeasure.data.clear(); } }
  const measured = (key, fn) => { const d = bodyMeasure.data; if (!d.has(key)) { if (d.size > 900) d.clear(); d.set(key, fn()); } return d.get(key); };
  const TAU2 = 2 * Math.PI, clothRay = new SliceRaycaster(), bareSkin = [skinMesh()];
  const ringAt = (row, a) => { const n = row.length, q = ((a / TAU2) % 1 + 1) % 1 * n, i = Math.floor(q) % n; return lerp(row[i], row[(i + 1) % n], q - Math.floor(q)); };
  const tableAt = (tb, a, u) => { const q = clamp(u, 0, 1) * (tb.length - 1), i = Math.min(tb.length - 2, Math.floor(q)); return lerp(ringAt(tb[i], a), ringAt(tb[i + 1], a), q - i); };
  const evenRing = (r, n) => { for (let p = 0; p < n; p++) r = r.map((x, i) => (r[(i + r.length - 1) % r.length] + 2 * x + r[(i + 1) % r.length]) / 4); return r; };
  const evenTable = (tb, n, floor) => { for (let p = 0; p < n; p++) tb = tb.map((r, j) => r.map((x, i) => Math.max(floor[j][i], (tb[Math.max(0, j - 1)][i] + 2 * x + tb[Math.min(tb.length - 1, j + 1)][i]) / 4))); return tb; };
  /* folds: ridged noise, so creases are sharp on one side and soft on the other; amounts depend on how stiff the cloth is */
  const ridge = (x, y, z) => 1 - 2.6 * Math.abs(vn(x, y, z) - .5) - .35;
  const foldOf = (fabric, style, user) => ({ leather: .75, canvas: .7, denim: .85, twill: .9, ripstop: 1, knit: .7, plain: 1, fleece: .6 }[fabric] ?? .9) * style * clamp(user === undefined ? 1 : Number(user) || 0, 0, 2);
  const legLenY = J[13].y - J[15].y, legMid = (s, y) => { const a = s > 0 ? 13 : 16, p = y > J[a + 1].y ? a : a + 1, f = clamp((J[p].y - y) / Math.max(.001, J[p].y - J[p + 1].y), 0, 1); return [lerp(J[p].x, J[p + 1].x, f), lerp(J[p].z, J[p + 1].z, f)]; };
  const legRay = (s, y, a) => { const [cx, cz] = legMid(s, y), dx = Math.sin(a), dz = Math.cos(a), wall = s * dx < -1e-4 ? Math.abs(cx / dx) : Infinity;
    clothRay.set(new THREE.Vector3(cx, y, cz), new THREE.Vector3(dx, 0, dz)); const hit = clothRay.intersectObjects(bareSkin, false)[0]; return [Math.min(hit ? hit.distance : Y(.05), wall, Y(.2)), !!hit && hit.distance < wall * .985]; };
  const crotchY = measured('crotch', () => { for (let y = J[13].y; y > J[14].y; y -= Y(.004)) if (legRay(1, y, -Math.PI / 2)[1]) return y; return J[13].y - Y(.06); });
  const hipC = J[0].z, hipRay = outerReach(clothRay, bareSkin, hipC);
  const legCloth = pant ? (() => {
    // extra room at the thigh, then the width of the leg at knee and hem as a share of the thigh
    const W = { pants: [.006, .82, .74], lowjeans: [.004, .76, .64], jeans: [.005, .79, .69], bootcut: [.004, .74, .96], cargo: [.012, .94, .84], baggycargo: [.022, 1.12, 1.04], loosepants: [.016, 1.02, .96], workpants: [.010, .90, .84], tactical: [.008, .86, .70], paintball: [.016, 1.02, .78], joggers: [.011, .90, .70], turnoutpants: [.024, 1.10, 1.06], dresspants: [.006, .86, .80], futurepants: [.006, .82, .70], leggings: [0, 0, 0], capri: [.005, .84, .78], bermuda: [.008, 1.02, 1.02], shorts: [.010, 1.07, 1.07], cargoshorts: [.017, 1.16, 1.16], hot: [.003, .98, .98], athleticshorts: [.013, 1.15, 1.15], denimshorts: [.004, 1.02, 1.02] }[S.bottom] || [.008, .85, .75];
    let [room, knee, hem] = W;
    { // closer to the body through the seat, thigh and lower leg
      const snug = { baggycargo: .75, loosepants: .75, turnoutpants: .85, cargoshorts: .8, athleticshorts: .8 }[S.bottom] ?? .50, taper = { baggycargo: .97, loosepants: .97, turnoutpants: 1 }[S.bottom] ?? .88;
      room *= snug; if (BL >= .6) { knee *= taper; hem *= taper; } }
    if (fit === 'skinny') { room = .0005; knee = hem = 0; } else if (fit === 'slim') { room *= .55; knee = Math.min(knee, .74); hem = Math.min(hem, .60); } else if (fit === 'straight') { room = .006; knee = .84; hem = .80; } else if (fit === 'relaxed') { room = Math.max(room, .012) + .003; knee = Math.max(knee, .90) * 1.06; hem = Math.max(hem, .82) * 1.05; } else if (fit === 'baggy') { room = Math.max(room, .020) + .006; knee = Math.max(knee, 1.06) * 1.08; hem = Math.max(hem, 1.02) * 1.06; } else if (fit === 'bootcut') { room = Math.min(room, .006); knee = .74; hem = 1.0; }
    const c = key => 1 + (clamp(Number(S[key]) || 1, .55, 1.6) - 1) * .6, deep = 1 + (clamp(Number(S.bottomDepth) || 1, .65, 1.55) - 1) * .5; room *= c('bottomThigh') ** 2; knee *= c('bottomKnee'); hem *= c('bottomAnkle');
    const tight = knee === 0, t0 = -.04, t1 = Math.min(1, BL + .03), RN = Math.max(14, Math.round(46 * t1)), AN = 48, tC = (J[13].y - crotchY) / legLenY, tTh = tC + .05;
    const cuffed = ['elastic', 'ribbed'].includes(!S.bottomCuff || S.bottomCuff === 'auto' ? pant[9] : S.bottomCuff), sides = {};
    for (const s of [1, -1]) { const raw = [], body = [];
      for (let j = 0; j <= RN; j++) { const y = J[13].y - lerp(t0, t1, j / RN) * legLenY, r = measured('leg' + [s, RN, t1, j], () => Array.from({ length: AN }, (_, i) => legRay(s, y, i / AN * TAU2)[0])); raw.push(r); body.push(tight && S.bottom === 'leggings' ? evenRing(r, 1) : tautRing(r)); }
      const jT = clamp(Math.round((tTh - t0) / (t1 - t0) * RN), 0, RN), Rth = body[jT].reduce((m, x) => m + x, 0) / AN + Y(room), floor = [];
      let tb = body.map((r, j) => { const t = lerp(t0, t1, j / RN), width = Rth * (t < .5 || BL < .6 ? lerp(1, knee, cl01((t - tTh) / Math.max(.08, Math.min(.5, BL) - tTh))) : lerp(knee, hem, cl01((t - .5) / Math.max(.05, BL - .5))));
        const free = Y(.0024 + room * (1 - .45 * cl01(t))), over = boot && BL > .85 && !tuck ? Y((S.bottomBootFit === 'over' || ['turnoutpants', 'bootcut'].includes(S.bottom) ? .027 : .020) * sstepF(.66, .93, t)) : 0;
        floor.push(r.map(x => x + Math.max(Y(.0026), over)));
        return r.map((x, i) => { const z = Math.abs(Math.cos(i / AN * TAU2)), full = width * lerp(1, deep, z); return Math.max(x + Math.max(free, over), tight || t < tTh * .6 ? 0 : full); }); });
      tb = evenTable(tb, tight ? 1 : 4, floor); if (!tight) tb = tb.map((r, j) => evenRing(r, 2).map((x, i) => Math.max(x, floor[j][i])));
      const u = j => lerp(t0, t1, j / RN) / BL;
      if (cuffed) tb = tb.map((r, j) => r.map((x, i) => lerp(x + (BL > .8 ? Y(.005) * Math.exp(-(((u(j) - .87) / .05) ** 2)) : 0), body[j][i] + Y(.0055), sstepF(.90, .95, u(j)))));
      /* tucked: snug from just below the top of this boot's shaft, bloused a little above it */
      if (tuck && BL > .85) { const sh = { hightop: .05, boots: .08, hiking: .055, expedition: .16, combat: .115, strapped: .18, sidezip: .11, workboot: .065, fireboot: .19, motorboot: .17, western: .15, gothboot: .15, futureboot: .13 }[S.shoes], fj = s > 0 ? 15 : 18;
        const topY = sh ? J[fj].y + sh * H * (sh > .05 ? clamp(S.bootHeight ?? 1, .7, 1.3) : 1) : J[s > 0 ? 14 : 17].y - .045 * H, tTop = clamp((J[13].y - topY) / legLenY, .35, .86);
        tb = tb.map((r, j) => r.map((x, i) => lerp(x, body[j][i] + Y(.004), sstepF(tTop - .04, tTop + .015, u(j) * BL)))); }
      sides[s] = { tb, raw }; }
    // hips and seat: one tight band all around, so the cloth bridges the seat and the front instead of sinking in
    const yTop = waist + Y(.014), yLow = crotchY - Y(.012), HN = 18, HA = 72, hips = [], seat = Y(.0032 + room * .55);
    for (let j = 0; j <= HN; j++) { const r = tautRing(measured('hip' + [yTop, j], () => Array.from({ length: HA }, (_, i) => hipRay(i / HA * TAU2, lerp(yTop, yLow, j / HN))))).map(x => x + (tight && S.bottom === 'leggings' ? Y(.0026) : lerp(Y(.0052), Math.max(Y(.0052), seat), sstepF(.1, .5, j / HN)))); hips.push(j ? r.map((x, i) => Math.max(x, hips[j - 1][i] - (yTop - yLow) / HN * .35)) : r); }
    if (!tight) { const step = (yTop - yLow) / HN;
      for (let j = 0; j <= HN; j++) { const y = lerp(yTop, yLow, j / HN); if (y > crotchY + Y(.050)) continue; const own = hips[j].slice();
        for (const s of [1, -1]) { const [cx, cz] = legMid(s, y); for (let i = 0; i < 144; i++) { const a = i / 144 * TAU2, r = ringAt(sides[s].tb[clamp(Math.round(((J[13].y - y) / legLenY - t0) / (t1 - t0) * RN), 0, RN)], a), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r - hipC, q = ((Math.round(Math.atan2(x, z) / TAU2 * HA) % HA) + HA) % HA; if (x * s > 0) own[q] = Math.max(own[q], Math.hypot(x, z)); } }
        hips[j] = tautRing(own); }
      for (let j = HN - 1; j >= 0; j--) hips[j] = hips[j].map((x, i) => Math.max(x, hips[j + 1][i] - step * .42));
      const low = hips.map(r => r.slice()); for (let p = 0; p < 2; p++) for (let j = 1; j < HN; j++) hips[j] = hips[j].map((x, i) => Math.max(low[j][i] - Y(.002), (hips[j - 1][i] + 2 * x + hips[j + 1][i]) / 4)); }
    const amount = 1.6 * foldOf(bottomFabric, tight ? .28 : { dresspants: .45, turnoutpants: 1.1, baggycargo: 1.3, loosepants: 1.25, joggers: 1.15 }[S.bottom] ?? 1, S.bottomFolds), slow = ['turnoutpants', 'workpants'].includes(S.bottom) || bottomFabric === 'leather' ? .72 : 1;
    const folds = (s, a, t) => { if (!amount) return 0; const sn = Math.sin(a), cs = Math.cos(a), hemmy = BL > .9 ? sstepF(.74, .91, t / BL) * (1 - .75 * sstepF(.95, 1, t / BL)) * (cuffed ? .5 : 1) : 0, o = s * 3.1;
      const across = ridge(sn * 1.1 + o, t * 30 * slow + sn * 1.6, cs * 1.1), slant = ridge(sn * 1.5 + o + 9, t * 17 * slow + cs * 1.3 * s + Math.abs(sn) * 1.5, cs * 1.5), down = ridge(sn * 2.3 + o + 4, t * 2.1, cs * 2.3);
      return Y(amount) * (across * (.0034 * Math.exp(-(((t - .5) / .075) ** 2)) * (.45 + .55 * cl01(.5 - cs * .5)) + .0042 * hemmy) + slant * (.0030 * Math.exp(-(((t - tC - .03) / .09) ** 2)) + .0013) + down * .0024 * sstepF(tC, .4, t)) * (BL > .7 || t < BL * .7 ? 1 : .6)
        + (S.bottom === 'dresspants' ? Y(.0052) * sstepF(.08, .2, t) * (Math.exp(-((Math.atan2(sn, cs) / .15) ** 2)) + Math.exp(-((Math.atan2(-sn, -cs) / .15) ** 2))) : 0); };
    const at = (s, a, y, part) => tableAt(sides[s][part], a, ((J[13].y - y) / legLenY - t0) / (t1 - t0));
    const hipAt = (a, y) => tableAt(hips, a, (yTop - y) / (yTop - yLow));
    // distance to the hip cloth seen from another centre line
    const hipFrom = (zc, a, y) => { const dx = Math.sin(a), dz = Math.cos(a); let r = hipAt(a, y); for (let n = 0; n < 8; n++) { const x = dx * r, z = zc + dz * r - hipC; r += hipAt(Math.atan2(x, z), y) - Math.hypot(x, z); } return r; };
    return { at, hipAt, hipFrom, move(x, y, z, extra) {
      const s = x >= 0 ? 1 : -1, t = (J[13].y - y) / legLenY, up = sstepF(crotchY - Y(.010), crotchY + Y(.045), y); let lx = x, lz = z, hx = x, hz = z;
      if (up < 1) { const [cx, cz] = legMid(s, y), a = Math.atan2(x - cx, z - cz), r = Math.hypot(x - cx, z - cz), dx = Math.sin(a), wall = s * dx < -1e-4 ? Math.abs(cx / dx) - Y(.0012) : Infinity, low = at(s, a, y, 'raw') + Y(.0026);
        const rr = Math.min(Math.max(low, at(s, a, y, 'tb') + folds(s, a, t)) + extra, Math.max(wall, Math.min(r, low))); lx = cx + dx * rr; lz = cz + Math.cos(a) * rr; }
      if (up > 0) { const a = Math.atan2(x, z - hipC), r = Math.hypot(x, z - hipC), want = hipAt(a, y), w = sstepF(.55, .80, r / want), rr = lerp(r, want + extra + folds(s, a, t) * .5 * sstepF(0, .03, (waist - y) / H), w); hx = Math.sin(a) * rr; hz = hipC + Math.cos(a) * rr; }
      return [lerp(lx, hx, up), y, lerp(lz, hz, up)]; } };
  })() : null;
  const baseOff = .0035, ownLeg = new Map(), legOff = v => { if (!legCloth || !LEG.has(dom(v))) return baseOff; let o = ownLeg.get(v); if (o === undefined) { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], p = legCloth.move(x, y, z, 0); ownLeg.set(v, o = Math.max(.0025, Math.hypot(p[0] - x, p[2] - z) / k)); } return o; };
  /* how far the trouser cloth stands off the leg at a height: at the side (depth 0) or the front (depth 1) */
  const bottomAtY = (y, side, depth = 0) => { if (!legCloth || y > waist || (J[13].y - y) / legLenY > BL + .015) return 0; if (y > crotchY + Y(.03)) return Y(.005); const s = side > 0 ? 1 : -1, a = depth ? 0 : s * Math.PI / 2; return Math.max(Y(.003), legCloth.at(s, a, y, 'tb') - legCloth.at(s, a, y, 'raw')); };
  let topShape = null, underTop = null, underPants = null;
  /* ---- tops ---- */
  const outerTop = ['vest','coat','workcoat','turnout','coverall','buttonup','polo','bomber','puffer','rainjacket','suit'].includes(S.top), shirtTop = ['buttonup','polo'].includes(S.top);
  const opening = outerTop ? (S.topOpening || 'closed') : 'closed';
  const collarType = S.topCollar === 'auto' || !S.topCollar ? ({vest:'stand',coat:'lapel',workcoat:'fold',turnout:'stand',coverall:'fold',buttonup:'fold',polo:'fold',bomber:'stand',puffer:'stand',rainjacket:'stand',suit:'lapel'}[S.top] || 'none') : S.topCollar;
  const collarScale = clamp(Number(S.topCollarHeight) || 1, .65, 1.45) * (['buttonup', 'polo'].includes(S.top) ? .70 : 1);
  const collarThick = clamp(Number(S.topCollarThickness) || 1, .65, 1.55) * (['buttonup', 'polo'].includes(S.top) ? .75 : 1);
  const closure = S.topClosure && S.topClosure !== 'auto' ? S.topClosure : S.topZip !== 'none' ? 'zip' : ['coat','buttonup','polo','suit'].includes(S.top) ? 'buttons' : 'zip';
  const T = { loosetee: { sl: 0.50, hem: 0.53, o: 0.009 }, looselong: { sl: 0.98, hem: 0.53, o: 0.009 }, tube: { sl: -1, hem: 0.60, o: 0.006 }, jersey: { sl: 0.98, hem: 0.545, o: 0.013, neck: 0.16 }, workcoat: { sl: 0.98, hem: 0.51, o: 0.017, neck: 0.14 }, turnout: { sl: 0.995, hem: 0.43, o: 0.023, neck: 0.14 }, coverall: { sl: 0.98, hem: 0.54, o: 0.010, neck: 0.21 }, tee: { sl: 0.42, hem: 0.555, o: 0.0075 }, long: { sl: 0.98, hem: 0.555, o: 0.0075 }, tank: { sl: -1, hem: 0.555, o: 0.006 }, vest: { sl: -1, hem: 0.54, o: 0.01 }, coat: { sl: 0.98, hem: 0.43, o: 0.015 }, crop: { sl: 0.42, hem: 0.625, o: 0.0075 }, tunic: { sl: 0.42, hem: 0.46, o: 0.008 }, turtle: { sl: 0.98, hem: 0.555, o: 0.008, neck: 0.85 }, sweater: { sl: 0.98, hem: 0.545, o: 0.014, neck: 0.3 }, hoodie: { sl: 0.98, hem: 0.52, o: 0.010, neck: 0.10, hood: 1 }, croptank: { sl: -1, hem: 0.62, o: 0.006 }, buttonup: { sl: 0.98, hem: 0.555, o: 0.0082 }, polo: { sl: 0.42, hem: 0.555, o: 0.0080 }, bomber: { sl: 0.98, hem: 0.53, o: 0.015 }, puffer: { sl: 0.98, hem: 0.52, o: 0.024 }, rainjacket: { sl: 0.98, hem: 0.47, o: 0.014 }, suit: { sl: 0.98, hem: 0.47, o: 0.012 }, dress: { sl: 0.42, hem: 0.555, o: 0.0080 } }[S.top];
  /* sleeves rolled up: the sleeve ends below the elbow and a thick soft cuff is added */
  if (T && S.sleeveRoll && T.sl > .9 && !['turnout', 'puffer', 'jersey'].includes(S.top)) { T.sl = .60; T.rolled = true; }
  // Tops that hang below the waist get one piece of cloth around both legs, down to this height (built after the pants).
  const tailHem = {coat:.40,turnout:.44,tunic:.44,workcoat:.50,rainjacket:.465,suit:.47,dress:.30}[S.top] || 0;
  if(T && outerTop && !shirtTop) T.o=Math.max(T.o,S.top==='turnout'?.020:S.top==='puffer'?.024:.014);
  T0 = () => T;
  let hoodieHem = null;
  if (T) {
    // End regular tops inside the waistband, or just above the lower belt edge.
    // Use the actual pants rise and preserve intentionally cropped tops.
    const skirted = ['skirt', 'miniskirt'].includes(S.bottom), hasBelt = S.belt !== 'none' || S.kitPodBelt || (S.beltKit && S.beltKit !== 'none') || S.holster !== 'none' || S.slimHolster !== 'none' || S.thighHolster !== 'none';
    const cropped = ['crop','croptank','tube'].includes(S.top);
    const free = !cropped && !tailHem && (!outerTop || S.top === 'vest' || shirtTop) && !['hoodie', 'turtle'].includes(S.top) && BL > 0 && !skirted && (S.topTuck === 'out' || S.topTuck !== 'in' && !hasBelt);
    if (free) { T.hem = Math.max(({ loosetee: .488, looselong: .488, jersey: .495, sweater: .507, vest: .520 }[S.top] || .503), (crotchY + Y(.010)) / H); T.free = true; }
    else if (!cropped) T.hem = waist / H - (S.top === 'hoodie' ? (hasBelt ? 0.030 : 0.036) : hasBelt ? 0.024 : 0.012);
    const hem = topHemY = Y(T.hem);
    if(S.top==='hoodie'){
      // One loose tube of cloth: at every height it is stretched around the body, hangs almost straight down from the chest
      // and is gathered by the rib band at the hem.
      const center=J[2].z, high=J6y-Y(.058), bandTop=hem+Y(.034), AN=72, RN=30, bodyWidth=Math.max(chestHalf,J6x*.80), reach=outerReach(new SliceRaycaster(),[skinMesh()],center), table=[];
      for(let j=0;j<=RN;j++){const y=lerp(high,hem,j/RN),r=tautRing(Array.from({length:AN},(_,i)=>reach(i/AN*2*Math.PI,y))).map(x=>x+Y(.0085));table.push(j?r.map((x,i)=>Math.max(x,table[j-1][i]-(high-hem)/RN*.10)):r);}
      for(let pass=0;pass<3;pass++)for(let j=1;j<RN;j++)table[j]=table[j].map((x,i)=>Math.max(x-Y(.001),(table[j-1][i]+2*x+table[j+1][i])/4));
      const cinch=tautRing(Array.from({length:AN},(_,i)=>Math.max(...[0,.012,.024,.034].map(d=>reach(i/AN*2*Math.PI,hem+Y(d)))))).map(x=>x+Y(.0100));
      const look=(row,a)=>{const q=((a/(2*Math.PI))%1+1)%1*AN,i=Math.floor(q)%AN;return lerp(row[i],row[(i+1)%AN],q-Math.floor(q));};
      const radiusAt=(a,y)=>{const u=clamp((high-y)/(high-hem),0,1)*RN,j=Math.min(RN-1,Math.floor(u)),free=lerp(look(table[j],a),look(table[j+1],a),u-j),c=look(cinch,a);
        return y<=bandTop?c:lerp(c+Y(.001),Math.max(c,free),sstepF(0,Y(.022),y-bandTop))+Y(.004)*Math.exp(-(((y-bandTop-Y(.020))/Y(.014))**2));};
      hoodieHem={center,hem,bandTop,cinch:a=>look(cinch,a)};
      hoodieShape=(x,y,z,nx,ny,nz,b,offset)=>{
        const extra=Math.max(0,offset-T.o)*k;
        if((b<=2||([5,9].includes(b)&&Math.abs(x)<bodyWidth*1.1))&&y<=high+Y(.045)){
          const a=Math.atan2(x,z-center),r=Math.hypot(x,z-center),want=radiusAt(a,y)-(y<bandTop?Y(.004):0)+extra,fade=1-sstepF(high,high+Y(.045),y);
          const rr=r+(y<bandTop+Y(.02)?want-r:Math.max(0,want-r))*fade;
          return [Math.sin(a)*rr,y,center+Math.cos(a)*rr,1];
        }
        if([5,6,7,9,10,11].includes(b)){
          const side=x>=0?1:-1,a=J[side>0?6:10],e=J[side>0?7:11],w=J[side>0?8:12];
          const axis=w.clone().sub(a),t=clamp(new THREE.Vector3(x,y,z).sub(a).dot(axis)/Math.max(0.00001,axis.lengthSq()),0,1);
          const cuff=sstepF(0.83,0.87,t), shoulder=sstepF(0.06,0.31,t);
          const puff=(0.0022+0.0075*Math.exp(-Math.pow((t-0.77)/0.17,2)))*H*shoulder*(1-cuff);
          const ribPhase=Math.atan2(z-a.z,y-a.y)*16,rib=0.0007*H*(0.5+0.5*Math.cos(ribPhase))*cuff;
          return [x+nx*(puff+rib),y+ny*(puff+rib)-0.003*H*(1-shoulder)*Math.max(0,ny),z+nz*(puff+rib),lerp(1,0.72+0.12*Math.cos(ribPhase),cuff)];
        }
        return [x,y,z,1];
      };
    }
    if (S.top !== 'hoodie') {
      // room around the chest, how straight the cloth falls (1 = straight down), room in the sleeve, strength of folds
      let [room, fall, arm, crease] = { tee: [.009, .86, .009, 1], long: [.009, .86, .008, 1], loosetee: [.024, 1, .021, 1.25], looselong: [.024, 1, .018, 1.25], jersey: [.018, .95, .011, 1.1], sweater: [.016, .92, .015, .75], turtle: [.006, .6, .006, .7], tank: [.005, .62, 0, .7], croptank: [.004, .4, 0, .5], tube: [.003, .3, 0, .35], crop: [.009, .97, .009, .9], tunic: [.012, .95, .011, 1.1], vest: [.016, .95, 0, .7], coat: [.020, .97, .015, .85], workcoat: [.022, 1, .017, .8], turnout: [.032, 1, .025, .85], coverall: [.018, .95, .016, .9], buttonup: [.011, .88, .010, 1], polo: [.009, .86, .009, 1], bomber: [.020, .95, .017, .85], puffer: [.030, 1, .024, .55], rainjacket: [.020, .97, .016, .85], suit: [.014, .95, .012, .7], dress: [.010, .80, .009, .9] }[S.top] || [.010, .85, .010, 1];
      { // closer to the body: less room, and the cloth follows the waist instead of dropping straight from the chest
        const snug = { loosetee: .72, looselong: .72, turnout: .85, workcoat: .40, coat: .36, jersey: .40, puffer: .85, bomber: .55 }[S.top] ?? .50;
        room *= snug; arm *= snug * (snug < .6 ? .5 : .8); fall = Math.min(fall, { loosetee: .80, looselong: .80, turnout: .95, workcoat: .55, coat: .55, puffer: .95, bomber: .60 }[S.top] ?? .38); }
      const loose = clamp(Number(S.topLoose) || 1, .4, 1.8), amount = 1.5 * foldOf(S.topFabric, crease, S.topFolds), center = J[2].z, top = J6y - Y(.006), RN = 34, AN = 72, reach = outerReach(clothRay, bareSkin, center), ease = Y(.0022 + room * loose), slope = lerp(.75, .035, fall), table = [], floor = [];
      for (let j = 0; j <= RN; j++) { const y = lerp(top, hem, j / RN), near = y > J6y - Y(.075);
        const r = tautRing(measured('torso' + [hem, j], () => Array.from({ length: AN }, (_, i) => { const a = i / AN * TAU2, d = reach(a, y), side = Math.abs(Math.sin(a)); return near && side > .05 ? Math.min(d, J6x * .96 / side) : d; })));
        const over = T.free && pant && y < waist + Y(.012) ? Y(.0075) : 0; floor.push(r.map((x, i) => Math.max(x + Y(outerTop && S.topUnder !== 'none' ? .0062 : .0030), over ? legCloth.hipFrom(center, i / AN * TAU2, y) + over : 0)));
        table.push(r.map((x, i) => Math.max(x + ease * (T.free && y < waist ? .75 : 1), floor[j][i], j ? table[j - 1][i] - (top - hem) / RN * slope : 0))); }
      let cloth = evenTable(table, 4, floor).map((r, j) => evenRing(r, 2).map((x, i) => Math.max(x, floor[j][i])));
      const gathered = !T.free && !cropped && !tailHem, cinch = gathered ? tautRing(Array.from({ length: AN }, (_, i) => Math.max(...[0, .010, .020].map(d => reach(i / AN * TAU2, hem + Y(d)))))).map(x => x + (outerTop ? Math.min(ease, Y(.012)) : BL ? Y(.0016) : Y(.0040))) : null;
      const torsoFold = (a, y) => { if (!amount) return 0; const sn = Math.sin(a), cs = Math.cos(a), v = y / H, pit = Math.exp(-(((v - J6y / H + .095) / .05) ** 2)) * sstepF(.35, .85, Math.abs(sn)), low = sstepF(J6y / H - .10, T.hem + .02, v), bunch = gathered ? Math.exp(-(((v - T.hem - .040) / .030) ** 2)) : 0;
        return Y(amount) * (ridge(sn * 1.3 + 3, v * 34 + Math.abs(sn) * 3.2, cs * 1.3) * (.0036 * pit + .0034 * bunch) + ridge(sn * 2.4 + 7, v * 5 + sn * .8, cs * 2.4) * (gathered ? .0022 : .0040) * low + ridge(sn * 1.4 + 1, v * 15 + sn * 2.4, cs * 1.4 + 5) * .0016); };
      const arms = {}, sleeve = T.sl > 0, aRN = 30, aAN = 36, armEnd = Math.min(1.02, (T.sl || 0) + .05), knit = ['sweater', 'turtle', 'bomber'].includes(S.top);
      if (sleeve) for (const s of [1, -1]) { const A0 = J[s > 0 ? 6 : 10], E = J[s > 0 ? 7 : 11], W = J[s > 0 ? 8 : 12], span = Math.abs(W.x - A0.x), mid = t => { const x = A0.x + s * span * t, q = s * (x - E.x) < 0, p = q ? A0 : E, e = q ? E : W, f = clamp((x - p.x) / ((e.x - p.x) || 1e-6), 0, 1.2); return [x, lerp(p.y, e.y, f), lerp(p.z, e.z, f)]; };
        const raw = measured('arm' + [s, armEnd], () => Array.from({ length: aRN + 1 }, (_, j) => { const [x, y, z] = mid(armEnd * j / aRN); return Array.from({ length: aAN }, (_, i) => { const a = i / aAN * TAU2; clothRay.set(new THREE.Vector3(x, y, z), new THREE.Vector3(0, Math.cos(a), Math.sin(a))); const h = clothRay.intersectObjects(bareSkin, false)[0]; return h ? Math.min(h.distance, Y(.09)) : Y(.03); }); })).slice();
        const jS = Math.min(aRN, Math.round(.20 / armEnd * aRN)); for (let j = 0; j < jS; j++) raw[j] = raw[j].map((x, i) => Math.min(x, raw[jS][i] * 1.18));
        const low = raw.map(r => tautRing(r).map(x => x + Y(.0022))), tb = []; low.forEach((r, j) => { const t = armEnd * j / aRN, u = t / T.sl, e = Y((arm * loose) * (T.sl > .7 ? lerp(1, knit ? .25 : .5, sstepF(.72, .98, u)) : lerp(.9, 1.25, u))); tb.push(r.map((x, i) => Math.max(x + e, j ? tb[j - 1][i] - span * armEnd / aRN * lerp(.80, .12, fall) : 0))); });
        let done = evenTable(tb, 3, low); if (T.sl > .7) done = done.map((r, j) => { const c = sstepF(.90, .975, armEnd * j / aRN / T.sl); return r.map((x, i) => lerp(x, low[j][i] + Y(knit ? .0035 : S.top === 'turnout' ? .010 : outerTop ? .0065 : .0045), c)); });
        arms[s] = { mid, span, x0: A0.x, tb: done, low }; }
      const armFold = (s, a, t) => { if (!amount || arm === 0) return 0; const sn = Math.sin(a), cs = Math.cos(a), o = s * 2.3; return Y(amount) * (ridge(cs * 1.2 + o, t * 22 + sn * 1.5, sn * 1.2) * (.0034 * Math.exp(-(((t - .5) / .11) ** 2)) * (.45 + .55 * cl01(.5 + sn * .5)) + (T.sl > .7 ? .0032 * Math.exp(-(((t - .86) / .07) ** 2)) : .0010)) + ridge(cs * 1.6 + o + 6, t * 11 + cs * 2, sn * 1.6) * .0018); };
      if (T.free) T.under = (a, y) => tableAt(cloth, a, (top - y) / (top - hem)) - Y(.0040);
      topShape = (x, y, z, extra) => {
        const ax = Math.abs(x), s = x >= 0 ? 1 : -1; let ox = 0, oy = 0, oz = 0;
        const wt = (1 - sstepF(J6y - Y(.030), J3y - Y(.012), y)) * lerp(1, 1 - sstepF(.70, 1.05, ax / J6x), sstepF(J6y - Y(.085), J6y - Y(.055), y));
        if (wt > 0) { const a = Math.atan2(x, z - center), r = Math.hypot(x, z - center), u = (top - y) / (top - hem); let want = tableAt(cloth, a, u); if (cinch) want = lerp(ringAt(cinch, a), want, sstepF(Y(.013), Y(.048), y - hem));
          const rr = Math.max(want + torsoFold(a, y) * (cinch ? sstepF(Y(.013), Y(.032), y - hem) : 1), tableAt(floor, a, u) - (cinch ? Y(.002) : 0)) + extra; ox = (Math.sin(a) * rr - x) * wt; oz = (center + Math.cos(a) * rr - z) * wt; }
        const g = arms[s]; if (g) { const t = s * (x - g.x0) / g.span, ws = sstepF(.02, .24, t) * sstepF(J6y - Y(.150), J6y - Y(.115), y); if (ws > 0) { const [, cy, cz] = g.mid(t), a = Math.atan2(z - cz, y - cy), rr = Math.max(tableAt(g.tb, a, t / armEnd) + armFold(s, a, t), tableAt(g.low, a, t / armEnd)) + extra; oy = (cy + Math.cos(a) * rr - y) * ws; oz += (cz + Math.sin(a) * rr - z - oz) * ws; ox *= 1 - ws; } }
        return [x + ox, y + oy, z + oz]; };
    }
    const topFBase = v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1], side = P[v * 3] > 0 ? 1 : -1;
      if (S.top === 'tube') return torsoBone(b) ? Math.min(y - hem, J6y - 0.049 * H - y) : OUT;
      if (HAND.has(b) || LEG.has(b) && !T.free) return OUT;
      const neck = neckF(v, S.top==='hoodie'?(S.hoodUp?0.008:0.020):T.neck ? 0.007 : T.sl < 0 ? 0.05 : 0.022, T.neck || 0);
      if (b === 4 && S.top==='turtle') return OUT;
      if (b === 3 || b === 4) return Math.min(y - hem, neck);
      if (LEG.has(b)) return y - hem;
      if (T.sl < 0) {
        if (!(torsoBone(b) || b === 5 || b === 9 || b === 6 || b === 10)) return OUT;
        const xl = y < J6y - 0.13 * H ? 9 : J6x - 0.04 * H * sstepF(J6y - 0.10 * H, J6y - 0.015 * H, y); // wide hips are not part of the armhole
        return Math.min(xl - x, y - hem, neck);
      }
      if (b === 5 || b === 9) return Math.min(y - hem, neck);
      if (b === 6 || b === 10 || b === 7 || b === 11) return Math.min((T.sl - armT(v)) * armLen(side), y - hem + 0.2, neck);
      return Math.min(y - hem, neck); };
    const gapAt = y => opening === 'open' ? Y(.028 + .023 * cl01((y-hem)/Math.max(.01,J3y-hem))) : opening === 'partial' ? Y(.045) * cl01((y-Y(.65))/Math.max(.01,J3y-Y(.65))) : 0;
    const topF = v => {
      const base=topFBase(v);
      if (!outerTop || opening === 'closed' || !(torsoBone(dom(v))||dom(v)===3)) return base;
      const y=P[v*3+1],z=P[v*3+2];
      if(z < J2z) return base;
      return Math.min(base, Math.abs(P[v*3])-gapAt(y));
    };
    if (opening === 'closed' && S.top !== 'hoodie') underTop = topF;
    if(outerTop && S.topUnder !== 'none') {
      shellF('TopUnderShirt','topUnderColor',v=>{
        const b=dom(v),y=P[v*3+1],x=Math.abs(P[v*3]);
        if(torsoBone(b)) return Math.min(y-Y(.553),neckF(v,S.topUnder==='tank'?.083:.037));
        if(b===5||b===9) return S.topUnder==='tank'?OUT:y-Y(.553);
        if(S.topUnder==='tee'&&(b===6||b===10)) return (.30-armT(v))*armLen(P[v*3]>0?1:-1);
        return OUT;
      },.0024,{fab:'plain'});
    }
    const topY = S.top === 'tube' ? J6y - 0.049 * H : J6y + 0.012 * H;
    const fraction = v => cl01((P[v * 3 + 1] - hem) / Math.max(0.025 * H, topY - hem));
    const cuffWidth=clamp(Number(S.topCuffWidth)||0.16,0.05,0.35);
    const cuffField=v=>T.sl>0 && [6,7,10,11].includes(dom(v)) ? armT(v)-Math.max(0.06,T.sl*(1-cuffWidth)) : OUT;
    const zfun = {
      raglan: v => Math.min(Math.abs(P[v * 3]) - J6x * (T.sl < 0 ? 0.60 : lerp(1.02, 0.53, fraction(v))), P[v * 3 + 1] - J6y + Y(.22)),
      yoke: v => fraction(v) - 0.66,
      hoop: v => 0.105 - Math.abs(fraction(v) - 0.48),
      band: v => 0.20 - fraction(v),
      cuffs: cuffField,
      cuffband: v=>Math.max(cuffField(v),0.15-fraction(v)),
      sleeves: v=>{const b=dom(v),x=Math.abs(P[v*3]),y=P[v*3+1];
        /* the seam runs down from the shoulder top and curves out into the armpit */
        const seam=x-J6x*(lerp(.90,.97,sstepF(J6y-Y(.035),J6y+Y(.025),y))+.24*(1-sstepF(J6y-Y(.095),J6y-Y(.035),y)));
        return [6,7,8,10,11,12].includes(b)&&y<J6y-Y(.055)?Math.max(seam,Y(.008)):seam;},
      sidepanels: v=>torsoBone(dom(v)) ? Math.abs(P[v*3])-J6x*0.56 : OUT,
      diagonal: v=>fraction(v)-0.5+0.34*clamp(P[v*3]/J6x,-1,1)
    }[S.topSplit], tspec = { pk: 'topPattern', ck2: 'topColor2', fk: 'topFabric' };
    const fadeModes=['ombreUp','ombreDown','ombreSleeve','ombreDiagonal','ombreSide'];
    if (fadeModes.includes(S.topSplit)) {
      const before=parts.length;
      shellF('Top','topColor',topF,T.o,{...tspec,ck:undefined,c:'#ffffff',vc:true});
      if(parts.length>before){
        const g=parts[parts.length-1].geo,p=g.attributes.position,col=g.attributes.color;
        const c1=lin(S.topColor),c2=lin(S.topColorB),mix=new THREE.Color();
        const span=Math.max(0.025*H,topY-hem),fadeWidth=clamp(Number(S.topFadeWidth)||0.70,0.15,1);
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i),height=cl01((y-hem)/span);
          const j=x>=0?6:10,w=x>=0?8:12,axis=J[w].clone().sub(J[j]);
          const sleeve=cl01(new THREE.Vector3(x,y,z).sub(J[j]).dot(axis)/Math.max(0.000001,axis.lengthSq())/Math.max(0.05,T.sl));
          const weight={ombreUp:height,ombreDown:1-height,ombreSleeve:T.sl>0?sleeve:0,ombreDiagonal:cl01(0.5*height+0.5*(0.5+0.5*clamp(x/J6x,-1,1))),ombreSide:cl01(Math.abs(x)/Math.max(J6x,0.001))}[S.topSplit];
          const t=sstepF((1-fadeWidth)/2,(1+fadeWidth)/2,weight);mix.copy(c1).lerp(c2,t);
          col.setXYZ(i,col.getX(i)*mix.r,col.getY(i)*mix.g,col.getZ(i)*mix.b);
        }
        col.needsUpdate=true;
      }
    } else if (!zfun) shellF('Top', 'topColor', topF, T.o, tspec);
    else { shellF('Top', 'topColor', v => Math.min(topF(v), -zfun(v)), T.o, tspec); shellF('TopB', 'topColorB', v => Math.min(topF(v), zfun(v)), T.o, tspec); }
    if (S.top === 'puffer') { /* quilted channels: the shell swells between stitched lines */
      const sp = Y(.042), amp = Y(.0068), onArm = (x, y) => Math.abs(x) > J6x * 1.02 && y > J6y - Y(.14);
      const axisAt = x => { const s = x >= 0 ? 1 : -1, A0 = J[s > 0 ? 6 : 10], W = J[s > 0 ? 8 : 12], f = clamp((x - A0.x) / ((W.x - A0.x) || 1e-6), 0, 1); return [lerp(A0.y, W.y, f), lerp(A0.z, W.z, f)]; }, zc = J[2].z + Y(.030);
      for (const pr of parts.filter(p => /^TopB?$/.test(p.name))) { const p = pr.geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), arm = onArm(x, y), ph = arm ? (Math.abs(x) - J6x) / sp : (y - hem) / sp, w = amp * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI));
          let dx = 0, dy = 0, dz = 0; if (arm) { const [ay, az] = axisAt(x); dy = y - ay; dz = z - az; } else { dx = x; dz = z - zc; } const L = Math.hypot(dx, dy, dz) || 1; p.setXYZ(i, x + dx / L * w, y + dy / L * w, z + dz / L * w); }
        p.needsUpdate = true; }
    }
    if(S.top!=='hoodie'){
      const rib = ['sweater','turtle','bomber'].includes(S.top);
      const hc=S.topHemTint?'topHemColor':'topColor', band=Y(rib?.022:.011);
      const trim={fab:rib?'knit':'plain',sh:.76}, faded=(...kinds)=>!S.topHemTint&&kinds.includes(S.topSplit)?'topColorB':hc, hcLow=faded('ombreDown'), hcArm=faded('ombreSleeve'), hcHigh=faded('ombreUp');
      if(!tailHem&&!(BL&&!T.free&&!cropped&&!outerTop)){
      const onBody=p=>Math.abs(p[0])<J6x*1.25||p[1]<J6y-Y(.075)?1:-1;
      trimOn('Top','TopHem',[onBody,p=>hem+band-p[1]],Y(.0012),{ck:hcLow,...trim},'topColorB',S.topHemTint);
      for(const [i,line] of [hem+band*.35,hem+band*.78].entries())trimOn('Top','TopHemStitch'+i,[onBody,p=>p[1]-line+Y(.0007),p=>line+Y(.0007)-p[1]],Y(.0020),{ck:hcLow,tex:false,sh:1.18},'topColorB',S.topHemTint);
      }
      const armP=p=>{const s=p[0]>=0?6:10;return (Math.abs(p[0])-J6x)/Math.abs(J[s+2].x-J[s].x);};
      if(T.sl>=0){const cuff=Y(rib?.030:T.sl>.7?.020:.011)/armLen(1);
        trimOn('Top','TopSleeveHem',[p=>p[1]-J6y+Y(.14),p=>(armP(p)-T.sl+cuff)*armLen(1)],Y(.0012),{ck:hcArm,...trim},'topColorB',S.topHemTint);
        if(!rib)trimOn('Top','TopSleeveStitch',[p=>p[1]-J6y+Y(.14),p=>Y(.0008)+(armP(p)-T.sl+cuff*.8)*armLen(1),p=>Y(.0008)-(armP(p)-T.sl+cuff*.8)*armLen(1)],Y(.0020),{ck:hcArm,tex:false,sh:1.18},'topColorB',S.topHemTint);
      }
      else if(S.top==='tube')trimOn('Top','TopUpperHem',[p=>p[1]-(J6y-Y(.060))],Y(.0012),{ck:hcHigh,...trim},'topColorB',S.topHemTint);
      // bound neckline, and bound armholes on sleeveless tops
      if(S.top!=='tube'&&!outerTop&&S.top!=='turtle'){
        const sc=T.neck?.007:T.sl<0?.05:.022,high=T.neck?J3y+(J[4].y-J3y)*T.neck:J3y+Y(.012),wide=Y(T.sl<0?.0065:.0095);
        const below=p=>high-sc*H*(.35+.65*sstepF(J2z-Y(.025),J2z+Y(.035),p[2]))*(1-sstepF(0,Y(.085),Math.abs(p[0])))-p[1];
        const hole=p=>J6x-Y(.04)*sstepF(J6y-Y(.10),J6y-Y(.015),p[1])-Math.abs(p[0]);
        trimOn('Top','TopNeckBand',[p=>wide-below(p)],Y(.0012),{ck:hcHigh,fab:'knit',sh:.80},'topColorB',S.topHemTint);
        if(T.sl<0)trimOn('Top','TopArmBand',[p=>wide-hole(p),p=>p[1]-(J6y-Y(.085))],Y(.0012),{ck:hcHigh,fab:'knit',sh:.80},'topColorB',S.topHemTint);
      }
    }
    if (T.rolled) for (const s of [1, -1]) { /* the rolled cuff: a thick soft band at the end of the sleeve */
      const A0 = J[s > 0 ? 6 : 10], E = J[s > 0 ? 7 : 11], W = J[s > 0 ? 8 : 12], span = Math.abs(W.x - A0.x), ray = new SliceRaycaster(), sk = [skinMesh()];
      const mid = t => { const x = A0.x + s * span * t, q = s * (x - E.x) < 0, p0 = q ? A0 : E, p1 = q ? E : W, f = clamp((x - p0.x) / ((p1.x - p0.x) || 1e-6), 0, 1.2); return new THREE.Vector3(x, lerp(p0.y, p1.y, f), lerp(p0.z, p1.z, f)); };
      const NR = 40, half = Y(.013), tEnd = T.sl - Y(.004) / span, rows = [];
      for (const [dx, bulge] of [[-1, 0], [-.75, .55], [-.35, .95], [0, 1], [.35, .95], [.75, .55], [1, 0]]) { const t = tEnd + dx * half / span, c = mid(t);
        const R = tautRing(Array.from({ length: NR }, (_, i) => { const a = i / NR * TAU2; ray.set(c, new THREE.Vector3(0, Math.cos(a), Math.sin(a))); const h = ray.intersectObjects(sk, false)[0]; return h ? Math.min(h.distance, Y(.09)) : Y(.03); }));
        rows.push(R.map((r, i) => { const a = i / NR * TAU2, rr = r + T.o * k + Y(.003) + bulge * Y(.0055); return [c.x, c.y + Math.cos(a) * rr, c.z + Math.sin(a) * rr]; })); }
      addSkinned(loftG(rows, true), 'TopRolledCuff', { ck: 'topColor', pk: 'topPattern', ck2: 'topColor2', fk: 'topFabric', sh: .9 });
    }
    if(S.top==='turtle'||(outerTop&&collarType!=='none')){
      const turtle=S.top==='turtle', ck=S.topCollarTint?'topCollarColor':'topColor';
      const stand=!turtle&&collarType==='stand';
      const topF_=J3y+Y(turtle?.006:stand?.004:-.004), topB=J3y+Y(turtle?.027:stand?.024:.012), baseF=J3y-Y(.024), baseB=J3y-Y(.006);
      const zc=neckAxisZ, reach=neckReach;
      const off=T.o*k+.005*collarThick, NA=64, NR=6;
      const gap=outerTop?Y(opening==='open'?.026:opening==='partial'?.018:.002):0;
      const ang=[...Array(NA+1).keys()].map(i=>{const g=gap?Math.asin(Math.min(.9,gap/(reach(0,J3y)+off))):0;return g+(2*Math.PI-2*g)*i/NA;});
      const ring=ang.map(a=>{const b=(1-Math.cos(a))/2, y1=lerp(topF_,topB,b), y0=lerp(baseF,baseB,b);
        const r1=reach(a,Math.min(y1,J3y+Y(.022*b))), r0=Math.min(reach(a,Math.max(y0,J3y-Y(.012))),r1+Y(.016));return {a,y0,y1:y0+(y1-y0)*collarScale,r0:Math.max(r0,r1),r1};});
      for(let pass=0;pass<4;pass++)for(const key of ['r0','r1']){const c=ring.map(p=>p[key]);for(let i=1;i<NA;i++)ring[i][key]=(c[i-1]+2*c[i]+c[i+1])/4;}
      const rows=(from,to,extra)=>[...Array(NR+1).keys()].map(j=>{const t=lerp(from,to,j/NR);return ring.map(p=>{const r=lerp(p.r0+off,p.r1+off-(outerTop?.006:.002),sstepF(0,1,t))+extra;return [r*Math.sin(p.a),lerp(p.y0,p.y1,t),zc+r*Math.cos(p.a)];});});
      addSheet(rows(0,1,0),false,'TopCollar',{ck,fab:turtle?'knit':'plain',sh:.9});
      if(turtle) addSkinned(loftG(rows(.45,1.02,.0045*collarThick),false),'TopCollarFold',{ck,fab:'knit',sh:.84});
      else if(collarType==='fold'||collarType==='lapel'){
        // The collar turns over at the top of the stand and lies on the garment, longest at its two front points.
        const lapel=collarType==='lapel', start=lapel?.30:.17, N=72, M=7, shirt=partMeshes(/^TopB?$/);
        const {rows}=layAround(N,M,start,a=>{const q=(a-ang[0])/(ang[NA]-ang[0])*NA,i0=clamp(Math.floor(q),0,NA-1),f=q-i0,at=key=>lerp(ring[i0][key],ring[i0+1][key],f);return [at('r1')+off-.002,at('y1')+Y(.001)];},
          front=>Y(lerp(lerp(.030,.056,sstepF(start,start+.22,front)),front>1.5?lerp(.026,.044,sstepF(1.7,2.7,front)):.026,sstepF(.45,1.35,front)))*collarScale, collarThick);
        const points=(lift)=>rows.map(row=>row.map(([r,y,a])=>[(r+lift)*Math.sin(a),y+lift*.6,zc+(r+lift)*Math.cos(a)]));
        // closed sheet: outer face, rounded edge, then back underneath
        const outer=points(Y(.0016)*collarThick), inner=points(0);
        addSheet([...inner,...outer.slice().reverse()],false,'TopFoldedCollar',{ck,fab:'plain',sh:.88});
        hideUnder(inner, Y(.008));
        if(lapel){
          const face=new SliceRaycaster(),panels=shirt;
          const on=(x,y)=>{face.set(new THREE.Vector3(x,y,H),new THREE.Vector3(0,0,-1));return face.intersectObjects(panels,false)[0]?.point.z??null;};
          for(const side of [-1,1]){
            const y0=J3y-Y(.030),drop=Y(.141)*collarScale;
            // where the front edge of the garment really is, from top to bottom
            let edgeX=Array.from({length:17},(_,i)=>{const y=y0-i/16*drop;let x=opening==='open'?0:Y(.004)+gap;if(opening==='open')while(x<Y(.07)&&(on(side*x,y)===null||on(side*x,y)<neckAxisZ))x+=Y(.0015);return x;});
            for(let pass=0;pass<4;pass++)edgeX=edgeX.map((x,i)=>(edgeX[Math.max(0,i-1)]+2*x+edgeX[Math.min(16,i+1)])/4);
            const inner=y=>{const u=clamp((y0-y)/drop,0,1)*16,i=Math.min(15,Math.floor(u));return lerp(edgeX[i],edgeX[i+1],u-i);};
            const outer=y=>{const v=clamp((y0-y)/drop,0,1),x=inner(y);return x+Math.max(Y(.008),Math.min(Y(v<.22?lerp(.034,.050,v/.22):lerp(.050,.010,(v-.22)/.78))*collarScale,Y(.068)-x));};
            // cut from the garment itself, so it follows every movement
            stripOn(/^TopB?$/,'TopLapel',[p=>p[2]-neckAxisZ,p=>y0-p[1],p=>p[1]-y0+drop,p=>side*p[0]-(opening==='open'?0:inner(p[1])),p=>outer(p[1])-side*p[0]],Y(.0034)*collarThick,{ck,fab:'plain',sh:.88});
          }
        }
      }
    }
  }
  if(T&&T.hood){
    const cloth={ck:'topColor',pk:'topPattern',ck2:'topColor2',fk:'topFabric'};
    {const {center,hem,bandTop,cinch}=hoodieHem,NB2=192,row=(y,d)=>Array.from({length:NB2},(_,i)=>{const a=i/NB2*2*Math.PI,r=cinch(a)+d*(Y(.0016)+Y(.0011)*Math.cos(i*2*Math.PI/4));return [Math.sin(a)*r,y,center+Math.cos(a)*r];});
      addSheet([row(hem+Y(.001),-2),row(hem,.5),row(hem+Y(.003),1),row((hem+bandTop)/2,1),row(bandTop-Y(.002),1),row(bandTop+Y(.001),.3),row(bandTop+Y(.001),-2)],true,'HoodieWaistband',{...cloth,sh:.86},3);}
    // The hood rests on the back: a soft double layer that is thick and long behind the neck and runs out beside the zip.
    const N=80,M=12,start=.24,back=f=>Math.pow((1-Math.cos(f))/2,1.5);
    const {rows,normals}=layAround(N,M,start,a=>{const y=J3y+Y(lerp(-.012,.026,(1-Math.cos(a))/2));return [neckReach(a,y)+Y(.006),y];},f=>Y(lerp(.030,.098,back(f)*(.8+.2*sstepF(2.4,Math.PI,f)))),1);
    const face=(lift)=>rows.map((row,j)=>row.map(([r,y,a],i)=>{const d=lift(j/M,Math.min(a,2*Math.PI-a)),[nr,ny]=normals[j][i],rr=r+nr*d;return [rr*Math.sin(a),y+ny*d,neckAxisZ+rr*Math.cos(a)];}));
    const under=face(()=>0), over=face((u,f)=>{const t=lerp(.35,1,back(f)),end=sstepF(start,start+.35,f);return Y(.002)+end*t*(Y(.020)*Math.exp(-(((u-.10)/.09)**2))+Y(.030)*Math.pow(Math.max(0,Math.sin(Math.PI*clamp((u-.16)/.84,0,1))),.7));});
    if (!HOOD_ON(S) || !S.hoodUp) { addSheet([...under,...over.slice().reverse()],false,'HoodieRestingHood',cloth);
    hideUnder(under, Y(.020)); }
    // drawstrings come out of the hood at the front and hang on the chest
    {const ray=new SliceRaycaster(),worn=partMeshes(/^(TopB?|HoodieRestingHood)$/);for(const side of [-1,1]){const pts=[];let z=null;for(let i=0;i<=12;i++){const u=i/12,x=side*Y(lerp(.026,.030,u)),y=J3y-Y(lerp(.040,.135,u));ray.set(new THREE.Vector3(x,y,H),new THREE.Vector3(0,0,-1));const hit=ray.intersectObjects(worn,false)[0];if(!hit)continue;z=z===null?hit.point.z+Y(.003):Math.max(hit.point.z+Y(.003),z-Y(.004));pts.push([x,y,z]);}
      if(pts.length>3){addSkinned(tubeG(pts,Y(.0021),false),'HoodieDrawstring',trimSpec('trimColor'));const p=pts[pts.length-1],tip=new THREE.CylinderGeometry(Y(.0028),Y(.0028),Y(.012),8);tip.translate(p[0],p[1]-Y(.005),p[2]);addSkinned(tip,'HoodieDrawstring',trimSpec('zipColor'));}}}
  }
  /* ---- bottoms ---- */
  if (BL) {
    const o = legOff, legLen = J[15].distanceTo(J[13]);
    const bF = v => { const b = dom(v), y = P[v * 3 + 1];
      if (LEG.has(b)) return Math.min(y - (J[13].y - BL * legLenY), waist - y);
      return torsoBone(b) ? waist - y : OUT; };
    if (S.bottom !== 'leggings') underPants = bF;
    const bX = { pk: 'bottomPattern', ck2: 'bottomColor2', fab: bottomFabric };
    /* color blocking for pants and shorts, matching the top's options */
    const bs = S.bottomBlock && S.bottomBlock !== 'none' ? S.bottomBlock : S.bottomSplit || 'none', bw = clamp(Number(S.bottomBandWidth) || 0.2, 0.05, 0.6), gf = v => (LEG.has(dom(v)) ? cl01(legT(v) / Math.max(0.05, BL)) : 0);
    const yHem = J[13].y - BL * (J[13].y - J[15].y), fy = y => cl01((waist - y) / Math.max(0.05 * H, waist - yHem));
    const bz = { knees:v=>.12-Math.abs(legT(v)-.52),lower:v=>legT(v)-.58,side:v=>Math.abs(nrm[v*3])-.72,hem: v => gf(v) - (1 - bw), waist: v => bw - gf(v), sidepanel: v => (LEG.has(dom(v)) ? Math.abs(P[v * 3]) - Math.abs(J[13].x) - (0.5 - bw) * 0.12 * k : -1), legs: v => P[v * 3] + 0.0005 * k, diagonal: v => gf(v) - 0.5 + 0.3 * clamp(P[v * 3] / (0.1 * k), -1, 1) }[bs];
    if (String(bs).startsWith('ombre')) {
      const before = parts.length;
      shellF('Bottom', 'bottomColor', bF, o, { ...bX, ck: undefined, c: '#ffffff', vc: true });
      if (parts.length > before) {
        const g = parts[parts.length - 1].geo, p = g.attributes.position, col = g.attributes.color, c1 = lin(S.bottomColor), c2 = lin(S.bottomColorB || S.bottomColor), mix = new THREE.Color(), fw = clamp(Number(S.bottomFadeWidth) || 0.7, 0.15, 1);
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), f = fy(p.getY(i)), wgt = { ombreDown: f, ombreUp: 1 - f, ombreDiagonal: cl01(0.5 * f + 0.5 * (0.5 + 0.5 * clamp(x / (0.12 * k), -1, 1))), ombreSide: cl01(Math.abs(x) / (0.14 * k)) }[bs];
          mix.copy(c1).lerp(c2, sstepF((1 - fw) / 2, (1 + fw) / 2, wgt)); col.setXYZ(i, col.getX(i) * mix.r, col.getY(i) * mix.g, col.getZ(i) * mix.b);
        }
        col.needsUpdate = true;
      }
    } else if (!bz) shellF('Bottom', 'bottomColor', bF, o, bX);
    else { shellF('Bottom', 'bottomColor', v => Math.min(bF(v), -bz(v)), o, bX); shellF('BottomB', S.bottomBlock && S.bottomBlock !== 'none' ? 'bottomBlockColor' : 'bottomColorB', v => Math.min(bF(v), bz(v)), o, bX); }
    const cuff=!S.bottomCuff||S.bottomCuff==='auto'?pant[9]:S.bottomCuff;
    const legP=p=>(J[13].y-p[1])/legLenY, hemW=cuff==='folded'?.045:cuff==='ribbed'||cuff==='elastic'?.055:.022;
    if(cuff!=='none')trimOn('Bottom','BottomHem',[p=>p[1]<crotchY+Y(.02)?(legP(p)-BL+hemW)*legLen:-1],Y(cuff==='folded'?.0032:.0012),{ck:S.bottomSplit==='ombreDown'?'bottomColorB':'bottomColor',fab:cuff==='ribbed'||cuff==='elastic'?'knit':bottomFabric,sh:cuff==='folded'?.9:.82},S.bottomBlock&&S.bottomBlock!=='none'?'bottomBlockColor':'bottomColorB');
    const band=!S.bottomBand||S.bottomBand==='auto'?pant[8]:S.bottomBand;
    if(band!=='none')trimOn('Bottom','BottomWaistband',[p=>p[1]-waist+Y(.022)],Y(.0016),{ck:S.bottomSplit==='ombreUp'?'bottomColorB':'bottomColor',fab:band==='elastic'||band==='drawstring'?'knit':bottomFabric,sh:.83},S.bottomBlock&&S.bottomBlock!=='none'?'bottomBlockColor':'bottomColorB');
    if(S.bottomStitch)for(const q of [BL-hemW+.004,BL-.008])stripOn(/^BottomB?$/,'BottomHemStitch',[p=>crotchY+Y(.02)-p[1],p=>Y(.0009)-(legP(p)-q)*legLen,p=>Y(.0009)+(legP(p)-q)*legLen],Y(cuff==='folded'?.0040:.0020),{ck:'trimColor',tex:false});
    if((S.bottomReinforce==='on'||S.bottomReinforce==='auto'&&['paintball','tactical','workpants','futurepants','turnoutpants'].includes(S.bottom))&&BL>.55){const kneeT=p=>{const j=p[0]>0?13:16;return (J[j].y-p[1])/(J[j].y-J[j+2].y);};stripOn(/^BottomB?$/,'BottomKneePanel',[(p,b)=>LEG.has(b)?p[2]-J[p[0]>0?14:17].z:-1,p=>Y(.06)-(kneeT(p)-.52)*legLen,p=>Y(.06)+(kneeT(p)-.52)*legLen],Y(.003),{ck:S.bottom==='turnoutpants'?'turnoutPadColor':'bottomBlockColor',fab:'ripstop'});}
    if(S.bottom==='turnoutpants')for(const t of [.72,.86]){const along=p=>{const j=p[0]>0?13:16;return (J[j].y-p[1])/(J[j].y-J[j+2].y);};stripOn(/^BottomB?$/,'BottomReflective',[(p,b)=>LEG.has(b)?Y(.012)-(along(p)-t)*legLen:-1,p=>Y(.012)+(along(p)-t)*legLen],Y(.0022),{ck:'stripeColor',tex:false});}
    if((band==='drawstring'||band==='loops')&&!tailHem&&!outerTop&&!T?.free&&S.top!=='hoodie'){
      const z=zSurf(0,waist-Y(.012),true,lowerSet);
      if(z!==null&&band==='drawstring')for(const side of [-1,1])addSkinned(tubeG([[side*Y(.004),waist-Y(.012),z+Y(.009)],[side*Y(.021),waist-Y(.021),z+Y(.012)],[side*Y(.012),waist-Y(.043),z+Y(.01)]],Y(.0017),false),'BottomDrawstring',trimSpec('trimColor'));
      if(band==='loops')for(const x of [-.075,-.035,.035,.075].map(Y))for(const front of [true,false]){const z=zSurf(x,waist-Y(.012),front,lowerSet);if(z===null)continue;const g=new THREE.BoxGeometry(Y(.008),Y(.028),Y(.004));g.translate(x,waist-Y(.012),z+(front?1:-1)*(baseOff*k+Y(.006)));addSkinned(g,'BottomBeltLoop',{ck:'bottomColor',fab:'twill'});}
    }
  }

  if (T && tailHem) {
    const zc = J[0].z, N = 72, yTop = waist + Y(.006), yEnd = Y(tailHem), NR = clamp(Math.ceil((yTop - yEnd) / Y(.011)), 5, 24), caster = new SliceRaycaster();
    const shirt = outerReach(caster, partMeshes(/^TopB?$/), zc), under = outerReach(caster, [skinMesh(), ...partMeshes(/^Bottom/)], zc);
    const ease = Y(outerTop ? .008 : .005), flare = Y({ coat: .012, turnout: .014, workcoat: .004, tunic: .010, rainjacket: .012, suit: .005, dress: .034 }[S.top]), rings = [];
    for (let j = 0; j <= NR; j++) { const u = j / NR, y = lerp(yTop, yEnd, u), angles = Array.from({ length: N }, (_, i) => i / N * 2 * Math.PI);
      const least = tautRing(angles.map(a => under(a, y))).map(x => x + Y(.0035)); let r = least.map(x => x + ease - Y(.0035));
      if (j < 2) { const s = tautRing(angles.map(a => shirt(a, Math.max(y, topHemY + Y(.002))))); r = r.map((x, i) => Math.max(s[i] + Y(.0012), j ? x : 0)); }
      else r = r.map((x, i) => Math.max(x, rings[j - 1].r[i] + (flare * u - flare * (j - 1) / NR) * .8 - Y(.0006)));
      rings.push({ y, u, r, least: j ? least : r.slice() }); }
    for (let pass = 0; pass < 3; pass++) for (let j = 1; j < NR; j++) rings[j].r = rings[j].r.map((x, i) => Math.max(x, (rings[j - 1].r[i] + 2 * x + rings[j + 1].r[i]) / 4));
    for (let pass = 0; pass < 2; pass++) for (const ring of rings.slice(1)) ring.r = ring.r.map((x, i, all) => (all[(i + N - 1) % N] + 2 * x + all[(i + 1) % N]) / 4).map((x, i) => Math.max(x, ring.least[i]));
    const gapA = opening === 'open' ? Math.asin(Math.min(.6, Y(.030) / rings[1].r[0])) : 0, pos = [], skin = [], sI = [], sW = [], idx = [], M = N + 1;
    let pinned = 1; const waistPts = []; for (const part of parts.filter(p => /^TopB?$/.test(p.name))) { const A0 = part.geo.attributes; for (let i = 0; i < A0.position.count; i++) { const y = A0.position.getY(i); if (y < waist + Y(.012)) waistPts.push([A0.position.getX(i), y, A0.position.getZ(i), [0, 1, 2, 3].map(c => [A0.skinIndex.array[i * 4 + c], A0.skinWeight.array[i * 4 + c]])]); } }
    for (const { y, u, r } of rings) for (let i = 0; i < M; i++) {
      const a = lerp(gapA, 2 * Math.PI - gapA, i / N), q = a / (2 * Math.PI) * N, i0 = Math.floor(q) % N, fold = outerTop ? .5 : 1, rr = lerp(r[i0], r[(i0 + 1) % N], q - Math.floor(q)) + Y(.0022) * fold * Math.sin(a * 9 + Math.sin(a * 2) * 1.5) * sstepF(.15, .8, u);
      const x = Math.sin(a) * rr, z = zc + Math.cos(a) * rr; pos.push(x, y, z);
      // the cloth moves with the hip or thigh right under it
      const w = new Map(), v = nearestV(x * .94, y, zc + (z - zc) * .94);
      // along the waist it moves exactly like the upper part, so the two never separate
      if (y > topHemY - Y(.012)) { let best = null, bd = 1e9; for (const q of waistPts) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2 + (q[2] - z) ** 2; if (d < bd) { bd = d; best = q; } } if (best) { for (const [b, s] of best[3]) w.set(b, (w.get(b) || 0) + s); skin.push(w); pinned = Math.max(pinned, rings.findIndex(r => r.y === y)); continue; } }
      for (let c = 0; c < 4; c++) w.set(A.si[v * 4 + c], (w.get(A.si[v * 4 + c]) || 0) + A.sw[v * 4 + c]); skin.push(w); }
    // between the legs it stretches evenly from one side to the other
    for (let pass = 0; pass < 5; pass++) { const c = skin.map(w => new Map(w)); for (let j = pinned + 1; j <= NR; j++) for (let i = 0; i < M; i++) { const wrap = k => gapA ? clamp(k, 0, N) : (k + N) % N, w = new Map(); for (const [q, f] of [[j * M + i, .4], [(j - 1) * M + i, .1], [Math.min(NR, j + 1) * M + i, .1], [j * M + wrap(i - 1), .2], [j * M + wrap(i + 1), .2]]) for (const [b, x] of c[q]) w.set(b, (w.get(b) || 0) + x * f); skin[j * M + i] = w; } }
    for (const w of skin) { const best = [...w].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = best.reduce((s, p) => s + p[1], 0) || 1; for (let c = 0; c < 4; c++) { sI.push(best[c]?.[0] || 0); sW.push((best[c]?.[1] || 0) / sum); } }
    for (let j = 0; j < NR; j++) for (let i = 0; i < N; i++) { const q = j * M + i; idx.push(q, q + M, q + 1, q + 1, q + M, q + M + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4)); g.setIndex(idx); g.computeVertexNormals();
    if (!gapA) { const n = g.attributes.normal; for (let j = 0; j <= NR; j++) { const p = j * M, q = p + N, v = new THREE.Vector3().fromBufferAttribute(n, p).add(new THREE.Vector3().fromBufferAttribute(n, q)).normalize(); n.setXYZ(p, v.x, v.y, v.z); n.setXYZ(q, v.x, v.y, v.z); } }
    g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
    parts.push({ geo: finishTex(g, true), name: 'TopTail', kind: 'cloth', ck: ['band', 'ombreDown', 'cuffband'].includes(S.topSplit) ? 'topColorB' : 'topColor', double: true, pk: 'topPattern', ck2: 'topColor2', fk: 'topFabric' });
    if (!gapA) { // whatever is fully hidden under it is left out, so nothing can poke through in motion
      const lo = yEnd + Y(.030), hi = waist + Y(.002); for (const part of [res.parts[0], ...parts.filter(p => /^Bottom/.test(p.name))]) { const p = part.geo.attributes.position, ix = part.geo.index.array, keep = [], up = part === res.parts[0] ? hi : hi + Y(.015); for (let q = 0; q < ix.length; q += 3) { if ([0, 1, 2].every(e => { const i = ix[q + e], y = p.getY(i); return y > (up === hi ? lo : yEnd + Y(.014)) && y < up && Math.abs(p.getX(i)) < Y(.16); })) continue; keep.push(ix[q], ix[q + 1], ix[q + 2]); } part.geo.setIndex(keep); } }
    stripOn(/^TopTail$/, 'TopTailHem', [p => yEnd + Y(.012) - p[1]], Y(.001), { ck: S.topHemTint ? 'topHemColor' : 'topColor', fab: 'plain', sh: .76 });
  }
  if(highVis){
    const tape={ck:'topReflectColor',tex:false,finish:'reflective'};
    const y=J[0].y+Y(.055);
    stripOn(/^TopB?$/,'High-vis waist tape',[p=>Y(.009)-Math.abs(p[1]-y)],Y(.0018),tape);
    for(const side of [-1,1]){
      stripOn(/^TopB?$/,'High-vis shoulder tape',[p=>Y(.008)-Math.abs(side*p[0]-Y(.068)),p=>p[1]-y],Y(.0018),tape);
    }
  }
  if (S.top === 'turnout') for (const [i, y] of [Y(tailHem + .034), Y(.665)].entries())
    stripOn(/^(TopB?|TopTail)$/, 'TurnoutReflective' + i, [(p, b) => ARM.has(b) ? -1 : p[1] - y + Y(.0105), p => y + Y(.0105) - p[1]], Y(.0012), { ck: 'topReflectColor', tex: false });
if (S.top === 'turnout') { const ax = [6, 7, 8].map(j => Math.abs(J[j].x)); for (const xr of [lerp(ax[0], ax[1], .58), lerp(ax[1], ax[2], .62)]) stripOn(/^TopB?$/, 'TurnoutReflectiveSleeve', [(p, b) => ARM.has(b) ? Math.abs(p[0]) - xr + Y(.0105) : -1, p => xr + Y(.0105) - Math.abs(p[0])], Y(.0012), { ck: 'topReflectColor', tex: false }); }

  if (T?.free) { const lo = topHemY + Y(.030), hi = J[1].y; for (const part of [res.parts[0], ...parts.filter(p => /^Bottom/.test(p.name))]) { const p = part.geo.attributes.position, ix = part.geo.index.array, keep = []; for (let q = 0; q < ix.length; q += 3) { if ([0, 1, 2].every(e => { const i = ix[q + e], y = p.getY(i); return y > lo && y < hi && Math.abs(p.getX(i)) < Y(.16); })) continue; keep.push(ix[q], ix[q + 1], ix[q + 2]); } part.geo.setIndex(keep); } }
  // Open edges (hems, cuffs, necklines) get thickness: a narrow strip turned inward along every free edge.
  for (const [group, name, like] of [[/^TopB?$/, 'TopRim', 'topColor'], [/^TopTail$/, 'TopTailRim', 'topColor'], [/^BottomB?$/, 'BottomRim', 'bottomColor']]) {
    const list = parts.filter(p => group.test(p.name) && p.geo.attributes.skinIndex); if (!list.length || name === 'BottomRim' && S.bottom === 'leggings') continue;
    const ids = new Map(), pt3 = [], nm = [], wt = [], edges = new Map(), grid = 1 / Y(.00004);
    for (const part of list) { const A0 = part.geo.attributes, ix = part.geo.index.array, id = i => { const x = A0.position.getX(i), y = A0.position.getY(i), z = A0.position.getZ(i), key = ((Math.round(x * grid) + 65536) * 131072 + Math.round(y * grid) + 65536) * 131072 + Math.round(z * grid) + 65536; let q = ids.get(key); if (q === undefined) { ids.set(key, q = pt3.length); pt3.push([x, y, z]); nm.push([A0.normal.getX(i), A0.normal.getY(i), A0.normal.getZ(i)]); wt.push([0, 1, 2, 3].map(c => [A0.skinIndex.array[i * 4 + c], A0.skinWeight.array[i * 4 + c]])); } return q; };
      for (let i = 0; i < ix.length; i += 3) { const v = [id(ix[i]), id(ix[i + 1]), id(ix[i + 2])]; for (let e = 0; e < 3; e++) { const a = v[e], b = v[(e + 1) % 3]; if (a === b) continue; const key = Math.min(a, b) * 1e6 + Math.max(a, b); if (edges.has(key)) edges.set(key, null); else edges.set(key, { a, b }); } } }
    const pos = [], sI = [], sW = [], thick = Y(outerTop && name !== 'BottomRim' ? .0046 : .0030), put = (q, inn) => { const p = pt3[q], n = nm[q]; for (let c = 0; c < 3; c++) pos.push(p[c] - (inn ? n[c] * thick : -n[c] * Y(.0010))); for (const [b, w] of wt[q]) { sI.push(b); sW.push(w); } };
    const inner = y => tailHem && (name === 'TopRim' && y < topHemY + Y(.006) || name === 'TopTailRim' && y > waist - Y(.010)); // the waist overlap of a long coat is not an open edge
    for (const e of edges.values()) if (e && !(inner(pt3[e.a][1]) && inner(pt3[e.b][1]))) { put(e.a, 0); put(e.b, 0); put(e.a, 1); put(e.b, 0); put(e.b, 1); put(e.a, 1); }
    if (!pos.length) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sW, 4)); g.setIndex(Array.from({ length: pos.length / 3 }, (_, i) => i)); g.computeVertexNormals();
    parts.push({ geo: g, name, kind: 'cloth', ck: like, double: true, tex: false, sh: .66 });
  }

  // Independent costume layers: all fields are clipped on the skinned body,
  // with garment clearance and relief around the seam edges.
  if(S.orbitHarness==='on'||S.wrapTop==='on'||S.wrapBottom==='on'){
    const bodyField=v=>torsoBone(dom(v))||[5,9,6,10].includes(dom(v));
    const poseY=v=>P[v*3+1]/H, absX=v=>Math.abs(P[v*3])/H;
    const cosOff=v=>{const y=poseY(v);return Math.max(.003, y<waist/H && pant ? legOff(v) : T&&y>=T.hem?T.o:0)+.004;};
    const fitMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), fitRay=new SliceRaycaster();
    const clothed=parts.filter(p=>/^(TopB?|TopTail|TopRib|HoodieWaistband|BottomB?|BottomWaistband)$/.test(p.name)).map(p=>new THREE.Mesh(p.geo,fitMat));
    const conform=(part,extra)=>{
      if(!clothed.length)return;
      const a=part.geo.attributes.position;
      for(let i=0;i<a.count;i++){
        const x=a.getX(i),y=a.getY(i),z=a.getZ(i),leg=y<waist-Y(.045),j=x>=0?13:16,cx=leg?J[j].x:0,cz=leg?J[j].z:J[2].z;
        const dx=x-cx,dz=z-cz,r=Math.hypot(dx,dz);if(r<.001)continue;
        fitRay.set(new THREE.Vector3(cx+dx/r*H,y,cz+dz/r*H),new THREE.Vector3(-dx/r,0,-dz/r));
        const hit=fitRay.intersectObjects(clothed,false)[0];if(!hit)continue;
        const target=Math.hypot(hit.point.x-cx,hit.point.z-cz)+Y(extra);
        if(target>r&&target-r<Y(.08))a.setXYZ(i,cx+dx/r*target,y,cz+dz/r*target);
      }
      a.needsUpdate=true;part.geo.computeVertexNormals();part.geo.computeBoundingSphere();
    };
    const edgeField=(name,ck,field,off,spec,thick)=>{const before=parts.length;shellF(name,ck,field,off,spec);
      shellF(name+'Edge',ck,v=>Math.min(field(v),Y(.0025)-field(v)),v=>(typeof off==='function'?off(v):off)+thick,{...spec,sh:.72});
      for(let i=before;i<parts.length;i++)conform(parts[i],parts[i].name===name?.003:.0045);
    };
    if(S.orbitHarness==='on'){
      const width=clamp(Number(S.orbitWidth)||1,.65,1.5),thick=.0017*clamp(Number(S.orbitThickness)||1,.5,2);
      const low=waist/H-.105,shift=clamp(Number(S.orbitPosition)||0,-.02,.02),ck='orbitHarnessColor',spec={fab:'leather',finish:'orbitFinish'};
      const surfaces=[new THREE.Mesh(res.parts[0].geo,fitMat),...clothed];
      // Build the lower harness as purpose-made lofts, never by clipping
      // body triangles across the independent thigh surfaces.
      const hipY=waist/H-.026+shift,zCenter=J[0].z;
      const depth=(x,y,sign)=>{
        fitRay.set(new THREE.Vector3(x,y,zCenter+sign*H),new THREE.Vector3(0,0,-sign));
        const hit=fitRay.intersectObjects(surfaces,false)[0];return hit?hit.point.z:null;
      };
      // Stop above the first central gap in the dressed pelvis. Do not
      // project onto a neighboring thigh when a central ray misses.
      let end=hipY-.004;
      for(let y=hipY-.004;y>=low+shift;y-=.0015){
        if(depth(0,Y(y),1)===null||depth(0,Y(y),-1)===null)break;
        end=y;
      }
      const railBottom=Math.max(low+shift+.035,end+.012);
      const panelTop=Math.max(hipY+.012,railBottom+.013);
      const addLower=(rows,closed,name,shade=1)=>{
        if(rows.length<2)return;
        addSkinned(loftG(rows,closed),name,{ck,...spec,sh:shade});
        const g=parts[parts.length-1].geo,si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
        // Shared pelvis transform keeps both edges and panels together.
        for(let i=0;i<si.count;i++){si.setXYZW(i,0,0,0,0);sw.setXYZW(i,1,0,0,0);}
      };
      // A dense continuous hip band; retain one pelvis origin throughout.
      const band=[],angles=96,bands=8;
      for(let i=0;i<=bands;i++){
        const y=Y(hipY+(.010*width)*(2*i/bands-1)),row=[];
        for(let q=0;q<angles;q++){
          const a=q*2*Math.PI/angles,dx=Math.sin(a),dz=Math.cos(a);
          fitRay.set(new THREE.Vector3(dx*H,y,zCenter+dz*H),new THREE.Vector3(-dx,0,-dz));
          const hit=fitRay.intersectObjects(surfaces,false)[0];
          if(!hit){row.length=0;break;}
          const r=Math.hypot(hit.point.x,hit.point.z-zCenter)+Y(.003+thick);
          row.push([dx*r,y,zCenter+dz*r]);
        }
        if(row.length!==angles){band.length=0;break;}band.push(row);
      }
      if(band.length){
        addLower(band,true,'orbitHarnessLowerBand');
        for(const r of [band[0],band[band.length-1]])addLower([r,r.map(p=>[p[0]*.992,p[1],zCenter+(p[2]-zCenter)*.992])],true,'orbitHarnessLowerBandEdge',.8);
      }
      for(const sign of [1,-1]){
        const rows=[],N=44,W=24;
        for(let i=0;i<=N;i++){
          const t=i/N,y=Y(lerp(panelTop,end,t)),half=Y(width*lerp(.035,.008,sstepF(.16,1,t))),row=[];
          for(let q=0;q<=W;q++){
            const x=half*(2*q/W-1),z=depth(x,y,sign);
            if(z===null){row.length=0;break;}
            row.push([x,y,z+sign*Y(.004+thick)]);
          }
          if(row.length!==W+1)break;
          rows.push(row);
        }
        if(rows.length<2)continue;
        // Smooth only depth, retaining clearance from the measured clothing.
        for(let pass=0;pass<3;pass++){
          const src=rows.map(r=>r.map(p=>p.slice()));
          for(let i=1;i<rows.length-1;i++)for(let q=1;q<W;q++){
            const z=src[i][q][2],avg=(src[i-1][q][2]+src[i+1][q][2]+src[i][q-1][2]+src[i][q+1][2]+4*z)/8;
            rows[i][q][2]=sign*Math.max(sign*z,Math.min(sign*avg,sign*z+Y(.001)));
          }
        }
        addLower(rows,false,'orbitHarnessLowerPanel');
        for(const q of [0,W])addLower(rows.map(r=>[r[q], [r[q][0],r[q][1],r[q][2]-sign*Y(thick)]]),false,'orbitHarnessLowerPanelEdge',.8);
        for(const r of [rows[0],rows[rows.length-1]])addLower([r,r.map(p=>[p[0],p[1],p[2]-sign*Y(thick)])],false,'orbitHarnessLowerPanelEdge',.8);
      }
      for(const side of [1,-1]){
        const j=J[side>0?6:10],span=Math.abs(j.x)/H,center=span*.65,half=Math.min(.015*width,span*.19),join=j.y/H-.048,z0=J[2].z;
        const N=80,W=20,SH=36,bottom=railBottom;
        const rail=[];
        // Sample the actual dressed front and rear surfaces, then pull each
        // longitudinal cross-section taut across concave torso regions.
        const panel=sign=>{
          const rows=[];
          for(let i=0;i<=N;i++){
            const u=i/N,y=Y(lerp(bottom,join,u)),c=lerp(.018,center,sstepF(0,1,u)),w=lerp((.014+.007*Math.sin(Math.PI*u))*width,half,sstepF(.65,1,u)),row=[];
            for(let q=0;q<=W;q++){
              const x=side*Y(c+w*(2*q/W-1));
              fitRay.set(new THREE.Vector3(x,y,z0+sign*H),new THREE.Vector3(0,0,-sign));
              const hit=fitRay.intersectObjects(surfaces,false)[0];
              row.push([x,y,hit?hit.point.z:NaN]);
            }rows.push(row);
          }
          for(let q=0;q<=W;q++){
            const valid=rows.map((r,i)=>Number.isFinite(r[q][2])?i:-1).filter(i=>i>=0);
            if(!valid.length)return null;
            for(let i=0;i<=N;i++)if(!Number.isFinite(rows[i][q][2])){
              let l=valid[0],r=valid[valid.length-1];for(const v of valid){if(v<=i)l=v;if(v>=i){r=v;break;}}
              rows[i][q][2]=l===r?rows[l][q][2]:lerp(rows[l][q][2],rows[r][q][2],(i-l)/(r-l));
            }
            // Upper concave envelope of outward depth: a stretched strap
            // bridges hollows while remaining outside all sampled clothing.
            const hull=[];
            for(let i=0;i<=N;i++){
              const value=sign*rows[i][q][2];
              while(hull.length>=2){
                const a=hull[hull.length-2],b=hull[hull.length-1];
                if((b.v-a.v)/(b.i-a.i)>(value-b.v)/(i-b.i))break;
                hull.pop();
              }hull.push({i,v:value});
            }
            for(let s=1;s<hull.length;s++){
              const a=hull[s-1],b=hull[s];for(let i=a.i;i<=b.i;i++){
                const v=lerp(a.v,b.v,(i-a.i)/(b.i-a.i));rows[i][q][2]=sign*(v+Y(.003+thick));
              }
            }
          }
          return rows;
        };
        const front=panel(1),back=panel(-1);if(!front||!back)continue;
        // One continuous mesh from front waist over shoulder to rear waist.
        for(let i=0;i<=N;i++)rail.push({row:front[i],u:i/N,side:1});
        for(let i=1;i<SH;i++){
          const theta=Math.PI*i/SH,dy=Math.sin(theta),dz=Math.cos(theta),row=[];
          for(let q=0;q<=W;q++){
            const x=side*Y(center+half*(2*q/W-1)),y=Y(join);
            // Limit projection to the shoulder envelope. A ray from
            // above the head otherwise sees hair, ears or the side of the
            // head before reaching the intended shoulder surface.
            const ceiling=j.y+Y(.038),rayLength=Y(.16);
            fitRay.set(new THREE.Vector3(x,y+dy*rayLength,z0+dz*rayLength),new THREE.Vector3(0,-dy,-dz));
            const hit=fitRay.intersectObjects(surfaces,false).find(hit=>{
              if(hit.point.y>ceiling||hit.point.y<y-Y(.006)||Math.abs(hit.point.z-z0)>Y(.13))return false;
              const si=hit.object?.geometry?.attributes?.skinIndex,sw=hit.object?.geometry?.attributes?.skinWeight,face=hit.face;
              if(!face||!si||!sw)return true;
              let head=0;for(const v of [face.a,face.b,face.c])for(let k=0;k<4;k++)if(si.array[v*4+k]===4)head+=sw.array[v*4+k];
              return head<.6;
            });
            const fallback=front[N][q],rear=back[N][q],t=i/SH;
            const z=lerp(fallback[2],rear[2],t);
            row.push(hit?[x,Math.min(ceiling+Y(.003+thick),hit.point.y+dy*Y(.003+thick)),hit.point.z+dz*Y(.003+thick)]:[x,Math.min(ceiling,Y(join)+dy*Y(.068)),z]);
          }rail.push({row,u:1,side:0});
        }
        for(let i=N;i>=0;i--)rail.push({row:back[i],u:i/N,side:-1});
        // Smooth the shoulder arc in its local radial plane, preserving
        // a small outward clearance and the exact front/rear join rows.
        for(let pass=0;pass<3;pass++){
          const source=rail.map(r=>r.row.map(p=>p.slice()));
          for(let i=N+1;i<N+SH;i++)for(let q=0;q<=W;q++){
            const theta=Math.PI*(i-N)/SH,dy=Math.sin(theta),dz=Math.cos(theta),p=source[i][q];
            const radius=(p)=>((p[1]-Y(join))*dy+(p[2]-z0)*dz);
            const prev=radius(source[i-1][q]),next=radius(source[i+1][q]),r=radius(p);
            const sideA=radius(source[i][Math.max(0,q-1)]),sideB=radius(source[i][Math.min(W,q+1)]);
            const target=Math.max(r-Y(.0008),(prev+next+sideA+sideB+4*r)/8);
            rail[i].row[q]=[p[0],Math.min(j.y+Y(.043),Y(join)+dy*target),z0+dz*target];
          }
        }
        // Clip the ribbon's regular grid against elliptical holes; no
        // dependence on the underlying body triangulation.
        const spacing=.043*clamp(Number(S.orbitSpacing)||1,.75,1.5),hole=.0065*clamp(Number(S.orbitHoles)||1,.5,1.4);
        const value=(i,q)=>{
          const r=rail[i];if(!r.side||r.u<.13||r.u>.86)return 1;
          const y=r.row[q][1]/H,phase=((y-bottom+spacing/2)%spacing+spacing)%spacing-spacing/2;
          const x=Math.abs(r.row[q][0]-r.row[W/2][0])/H;
          const hx=Math.min(hole,Math.abs(r.row[W][0]-r.row[0][0])/H*.34);
          return Math.hypot(x/Math.max(.001,hx),phase/(hole*1.32))-1;
        };
        const pos=[],indices=[];
        const addTri=(a,b,c)=>{
          const k=pos.length/3;pos.push(...a,...b,...c);indices.push(k,k+1,k+2);
        };
        const cut=poly=>{
          const out=[];for(let i=0;i<poly.length;i++){
            const a=poly[i],b=poly[(i+1)%poly.length];
            if(a.f>=0)out.push(a.p);
            if((a.f>=0)!==(b.f>=0)){const t=a.f/(a.f-b.f);out.push(a.p.map((v,k)=>lerp(v,b.p[k],t)));}
          }for(let i=1;i+1<out.length;i++)addTri(out[0],out[i],out[i+1]);
        };
        for(let i=0;i+1<rail.length;i++)for(let q=0;q<W;q++){
          const v=(r,c)=>({p:rail[r].row[c],f:value(r,c)});
          const a=v(i,q),b=v(i,q+1),c=v(i+1,q+1),e=v(i+1,q);
          cut([a,b,c]);cut([a,c,e]);
        }
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(indices);
        addSkinned(g,'orbitHarnessRail',{ck,...spec});
        // Continuous narrow edge rails, with real material thickness.
        for(const q of [0,W]){
          const rows=rail.map((r,i)=>{
            const p=r.row[q],theta=Math.PI*clamp((i-N)/SH,0,1),dy=r.side?0:Math.sin(theta),dz=r.side||Math.cos(theta);
            return [p,[p[0],p[1]-dy*Y(thick),p[2]-dz*Y(thick)]];
          });addSkinned(loftG(rows,false),'orbitHarnessRailEdge',{ck,...spec,sh:.82});
        }
      }
    }
    /* a loose end of the wrap: a narrow strip hanging from the band, curling slightly as it falls */
    /* raised edges of the overlapping strips, slanted so the wrap reads as wound around the body */
    const wrapEdges=(src,ck,sOf)=>stripOn(new RegExp('^'+src+'$'),src+'Edge',[p=>{const s=sOf(p),f=s-Math.floor(s);return Math.min(f,.34-f)*Y(.0175);}],Y(.0016),{ck,fab:'plain',sh:.86});
    const wrapTail=(ck,yb,side,len,leg)=>{const sp=res.parts[0].geo.attributes.position;let best=-1e9,bp=null;
      for(let i=0;i<sp.count;i++){const x=sp.getX(i),y=sp.getY(i),z=sp.getZ(i);if(Math.abs(y-yb)>Y(.006)||x*side<=0)continue;const sc=leg?x*side:x*side*.55+(z-J2z);if(sc>best){best=sc;bp=new THREE.Vector3(x,y,z);}}
      if(!bp)return;const out=new THREE.Vector3(bp.x-(leg?J[13].x:0),0,bp.z-J2z).normalize(),acr=new THREE.Vector3(-out.z,0,out.x),rows=[],n=14,wd=Y(.0125);
      for(let j=0;j<=n;j++){const u=j/n,tw=u*.9,c=bp.clone().addScaledVector(out,Y(.0075)+Y(.012)*u*u).add(new THREE.Vector3(0,-len*H*u,0)).addScaledVector(acr,Y(.010)*Math.sin(u*2.4)),a=acr.clone().multiplyScalar(Math.cos(tw)).addScaledVector(out,Math.sin(tw)).multiplyScalar(wd*(1-.35*u*u)/2);rows.push([[c.x-a.x,c.y-a.y,c.z-a.z],[c.x+a.x,c.y+a.y,c.z+a.z]]);}
      addSkinned(loftG(rows,false),ck.replace('Color','Tail'),{ck,fab:'plain',double:true,sh:.92});};
    if(S.wrapTop==='on'){
      const sh=clamp(Number(S.wrapTopShift)||0,-.025,.025), c=clamp(Number(S.wrapCenter)||1,.65,1.5), thick=.0015*clamp(Number(S.wrapThickness)||1,.5,2);
      const chestY=J[3].y/H-.083+sh, waistY=waist/H+.025+sh;
      const field=v=>{
        const y=poseY(v),x=absX(v),bone=dom(v);
        if(!bodyField(v)&&bone!==3)return OUT;
        const chest=Math.min(.054*clamp(Number(S.wrapChest)||1,.8,1.5)-Math.abs(y-chestY),Math.max(.115,Math.abs(J[6].x)/H*.95)-x);
        const band=.013*clamp(Number(S.wrapWaist)||1,.6,1.7)-Math.abs(y-waistY);
        const panel=Math.min(.016*c-x,y-waistY+.025,J[3].y/H+.055-y);
        const collar=Math.min(.018*clamp(Number(S.wrapCollar)||1,.6,1.6)-Math.abs(y-J[3].y/H-.036),.052-x);
        return Y(Math.max(chest,band,panel,collar));
      };
      const saw=v=>{const s=(poseY(v)+.030*Math.atan2(P[v*3],P[v*3+2]-J2z)/Math.PI)/.0175;return s-Math.floor(s);};
      edgeField('wrapTop','wrapTopColor',field,v=>cosOff(v)+thick,{fab:'plain'},thick);
      wrapEdges('wrapTop','wrapTopColor',p=>(p[1]/H+.030*Math.atan2(p[0],p[2]-J2z)/Math.PI)/.0175);
      wrapTail('wrapTopColor',waistY*H,1,.085);
    }
    if(S.wrapBottom==='on'){
      const w=.019*clamp(Number(S.wrapLegWidth)||1,.55,1.6), shift=clamp(Number(S.wrapLegShift)||0,-.065,.065),thick=.0015*clamp(Number(S.wrapThickness)||1,.5,2);
      const field=v=>{
        const y=poseY(v),b=dom(v),x=absX(v),t=legT(v);
        const shorts=(torsoBone(b)||LEG.has(b))?Math.min(waist/H-y,y-(waist/H-.12)):-1;
        if(!LEG.has(b))return Y(shorts);
        const rings=Math.max(w-Math.abs(t-.27-shift),w-Math.abs(t-.53-shift))*.7;
        const side=S.wrapSide?Math.min(.012-Math.abs(x-Math.abs(J[P[v*3]>0?13:16].x)/H-.042),t-.07,.57+shift-t):-1;
        return Y(Math.max(shorts,rings,side));
      };
      const saw=v=>{const b=dom(v),L=P[v*3]>=0?13:16,s=LEG.has(b)?(legT(v)*.45+.022*Math.atan2(P[v*3]-J[L].x,P[v*3+2]-J[L].z)/Math.PI)/.0150:(poseY(v)+.030*Math.atan2(P[v*3],P[v*3+2]-J2z)/Math.PI)/.0175;return s-Math.floor(s);};
      edgeField('wrapBottom','wrapBottomColor',field,v=>cosOff(v)+thick,{fab:'plain'},thick);
      wrapEdges('wrapBottom','wrapBottomColor',p=>{const lg=p[1]<waist-Y(.10),L=p[0]>=0?13:16;return lg?(p[1]/H-.020*Math.atan2(p[0]-J[L].x,p[2]-J[L].z)/Math.PI)/.0150:(p[1]/H+.030*Math.atan2(p[0],p[2]-J2z)/Math.PI)/.0175;});
      { const lt=.53+shift+w*.4,Lk=J[13],Ak=J[15],y=Lk.y+(Ak.y-Lk.y)*lt;wrapTail('wrapBottomColor',y,1,.060,true); }
    }
    fitMat.dispose();
  }
  /* ---- skirts: a pleated tube that hangs from the waist. Every vertex is skinned to the pelvis and to the two thighs, so the hem swings, lifts and stretches
     with the legs while walking, running, climbing or crouching, and the thigh that moves forward is always carried by the fabric (so it never pokes through). ---- */
  let skirtBeltY = null;
  if (S.bottom === 'miniskirt' || S.bottom === 'skirt') {
    const mini = S.bottom === 'miniskirt', lenK = Number(S.skirtLen) || 1, thigh = J[13].distanceTo(J[14]);
    const yW = Math.max(Y(mini ? 0.56 : 0.572), topHemY !== null ? topHemY - 0.006 * H : 0), yH = Math.min(yW - 0.05 * H, J[13].y - thigh * (mini ? 0.40 : 0.93) * lenK), NR = 18, NA2 = mini ? 144 : 120, PLEAT = mini ? 36 : 24;
    skirtBeltY = yW - 0.002 * H;
    /* body extents per height: half width (x), front and back depth (z) of the torso and thigh vertices in a thin slab */
    const env = (y, sl) => { let xm = 0, zf = -1e9, zb = 1e9, n = 0; for (let v = 0; v < NB; v++) { const b = dom(v); if (b > 2 && !LEG.has(b)) continue; if (Math.abs(P[v * 3 + 1] - y) > sl * H) continue; xm = Math.max(xm, Math.abs(P[v * 3])); zf = Math.max(zf, P[v * 3 + 2]); zb = Math.min(zb, P[v * 3 + 2]); n++; }
      return n ? { xm, zf, zb } : null; };
    const hug = 0.008 * k, W0 = env(yW, 0.024) || { xm: 0.15 * H, zf: J[0].z + 0.09 * H, zb: J[0].z - 0.09 * H }, rows = []; let run = W0;
    for (let r = 0; r < NR; r++) { const s = r / (NR - 1), y = yW + (yH - yW) * s, e = env(y, 0.03) || run;
      run = { xm: Math.max(e.xm, run.xm), zf: Math.max(e.zf, run.zf), zb: Math.min(e.zb, run.zb) };
      /* the top loops hug the waist (0.004 m off the body); the lower skirt opens out to the hips over the next few rows */
      const m = sstepF(0.02, 0.2, s), lerpV = (p, q) => p + (q - p) * m; rows.push({ s, y, e: { xm: lerpV(W0.xm, run.xm), zf: lerpV(W0.zf, run.zf), zb: lerpV(W0.zb, run.zb) } }); }
    const NB2 = 96, rings = [], wI = [], wW = [], colS = [], flareK = mini ? 0.20 : 0.26;
    rows.forEach((rw, i) => { const s = rw.s, fl = 1 + flareK * Math.pow(Math.max(0, s - 0.08) / 0.92, 0.85), amp = (mini ? 0.045 : 0.03) * sstepF(0.1, 0.4, s), ring = [], cz = (rw.e.zf + rw.e.zb) / 2;
      /* body surface radius around this ring (widest skin point in each direction, from the torso, pelvis and thighs), so the fabric always sits outside the skin */
      rw.bt = new Float32Array(NB2); for (let v = 0; v < NB; v++) { const b = dom(v); if (b > 2 && !LEG.has(b)) continue; if (P[v * 3 + 1] > rw.y + 0.01 * H || P[v * 3 + 1] < rw.y - 0.04 * H) continue;
        const dx = P[v * 3], dz = P[v * 3 + 2] - cz, a = Math.atan2(dx, dz), bi = ((Math.round((a < 0 ? a + Math.PI * 2 : a) / (Math.PI * 2) * NB2) % NB2) + NB2) % NB2, r = Math.hypot(dx, dz); if (r > rw.bt[bi]) rw.bt[bi] = r; }
      { const c0 = rw.bt.slice(); for (let q = 0; q < NB2; q++) rw.bt[q] = Math.max(c0[q], c0[(q + 1) % NB2], c0[(q + NB2 - 1) % NB2]); }
      const band = s < 0.12 ? 0 : 1, off = hug + (1 - sstepF(0, 0.2, s)) * 0 + sstepF(0.1, 0.3, s) * 0.006 * H;
      for (let j = 0; j <= NA2; j++) { const th = (j % NA2) / NA2 * Math.PI * 2, sx = Math.sin(th), cs = Math.cos(th), rx = rw.e.xm + off, rz = (cs > 0 ? rw.e.zf - cz : cz - rw.e.zb) + off;
        const wave = Math.abs(((th / (Math.PI * 2) * PLEAT) % 1) * 2 - 1), pl = 1 + amp * (wave - 0.5) * 2;
        /* extra room over the front thighs so a raised knee pushes the fabric forward instead of cutting through it */
        const fwd = cs > 0 ? 0.025 * k * sstepF(0.12, 0.55, s) * Math.pow(cs, 1.2) : 0;
        let x = sx * rx * fl * pl, z = cz + cs * rz * fl * pl + fwd; const y = rw.y0 = rw.y;
        { const rE = Math.hypot(x, z - cz), bi = ((Math.round(th / (Math.PI * 2) * NB2) % NB2) + NB2) % NB2, rT = rw.bt[bi] + 0.006 * k + 0.015 * k * sstepF(0.04, 0.18, s) * (1 - sstepF(0.5, 0.8, s)); if (rE < rT) { const q = rT / (rE || 1); x *= q; z = cz + (z - cz) * q; } }
        const yy = y + (mini ? -0.006 * H * s * (0.5 - 0.5 * Math.cos(th * 2)) : 0);
        ring.push([x, yy, z]);
        /* weights: the top loops are 100% pelvis; the leg on each side takes over towards the hem */
        const side = sstepF(-0.3, 0.3, sx * rx * fl / (0.17 * H)), lw = s < 0.1 ? 0 : Math.min(mini ? 0.92 : 0.85, Math.pow((s - 0.1) / 0.9, 0.75) * 1.2);
        wI.push([0, 1, 13, 16]); wW.push([1 - lw, 0, lw * side, lw * (1 - side)]); colS.push(0.88 + 0.12 * wave); }
      rings.push(ring); });
    /* smooth the weights over the skirt grid (8 passes, factor 0.6), keeping the waist loops pinned to the pelvis */
    const MW = NA2 + 1, idxAt = (r, j) => r * MW + ((j % NA2) + NA2) % NA2;
    for (let it = 0; it < 8; it++) { const nw = wW.map(w => w.slice());
      for (let r = 3; r < NR; r++) for (let j = 0; j < NA2; j++) { const q = r * MW + j, nb = [idxAt(r - 1, j), r < NR - 1 ? idxAt(r + 1, j) : q, idxAt(r, j - 1), idxAt(r, j + 1)];
        for (let c = 0; c < 4; c++) { const av = (wW[nb[0]][c] + wW[nb[1]][c] + wW[nb[2]][c] + wW[nb[3]][c]) / 4; nw[q][c] = wW[q][c] + (av - wW[q][c]) * 0.6; } }
      for (let r = 0; r < NR; r++) nw[r * MW + NA2] = nw[r * MW].slice();
      for (let q = 0; q < nw.length; q++) wW[q] = nw[q]; }
    for (let r = 0; r < 3; r++) for (let j = 0; j <= NA2; j++) wW[r * MW + j] = [1, 0, 0, 0];
    for (const w of wW) { const t = w[0] + w[1] + w[2] + w[3] || 1; for (let c = 0; c < 4; c++) w[c] /= t; }
    const g = loftG(rings, false), n = g.attributes.position.count, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4), cs2 = new Float32Array(n * 3);
    for (let q = 0; q < n; q++) { for (let j = 0; j < 4; j++) { sI[q * 4 + j] = wI[q][j]; sW[q * 4 + j] = Math.max(0, wW[q][j]); } }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.computeVertexNormals();
    const wc = wearCol(g); for (let q = 0; q < n; q++) for (let c = 0; c < 3; c++) cs2[q * 3 + c] = wc[q * 3 + c] * colS[q]; g.setAttribute('color', new THREE.Float32BufferAttribute(cs2, 3));
    parts.push({ geo: finishTex(g, true), name: 'Bottom', kind: 'cloth', ck: 'bottomColor', double: true, pk: 'bottomPattern', ck2: 'bottomColor2', fk: 'bottomFabric', fab: 'plain' });
  }
  /* ---- robot kit: a dark ribbed undersuit plus separate rigid armor plates, each weighted 100% to one bone so the metal never bends like cloth ---- */
  if (S.mechSuit === 'on' || S.mechArms === 'on' || S.mechLegs === 'on' || S.mechHands === 'on' || S.mechTorso === 'on' || (S.mechHead && S.mechHead !== 'none')) {
    const v3 = (x, y, z) => new THREE.Vector3(x, y, z), plateSpec = { kind: 'armor', ck: 'mechPlateColor' }, glowSpec = { kind: 'glow', ck: 'mechGlowColor', em: 0.95 };
    const hb = B.headBot, FING = v => (v >= 19 && v <= 33) ? 1 : (v >= 34 && v <= 48) ? -1 : 0;
    if (S.mechSuit === 'on') {
      const SB = new Set([0, 1, 2, 3, 5, 6, 7, 9, 10, 11, 13, 14, 16, 17]), ny = hb - 0.008 * H;
      shell('MechSuit', 'mechSuitColor', v => { const d = dom(v); return SB.has(d) ? (d === 3 ? P[v * 3 + 1] < ny : true) : false; }, 0.003, { kind: 'suit', vc: true, c: '#ffffff', tex: true });
      const q = parts[parts.length - 1];
      if (q && q.name === 'MechSuit') { const g = q.geo, p = g.attributes.position, col = g.attributes.color, c1 = lin(S.mechSuitColor || '#2b2e34');
        for (let i = 0; i < p.count; i++) { const rib = 0.78 + 0.22 * (0.5 + 0.5 * Math.cos(p.getY(i) / (0.0085 * H) * Math.PI * 2)); col.setXYZ(i, col.getX(i) * c1.r * rib, col.getY(i) * c1.g * rib, col.getZ(i) * c1.b * rib); } col.needsUpdate = true; }
    }
    /* triangle-soup clip: keeps the part of every triangle where fn(p) > 0, cutting along the zero line */
    const clipSoup = (pos, idx, fn) => {
      const out = [], P3 = i => v3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      for (let t = 0; t < idx.length; t += 3) {
        const ps = [P3(idx[t]), P3(idx[t + 1]), P3(idx[t + 2])], fs = ps.map(fn), poly = [];
        for (let i = 0; i < 3; i++) { const a = ps[i], b = ps[(i + 1) % 3], fa = fs[i], fb = fs[(i + 1) % 3]; if (fa > 0) poly.push(a); if ((fa > 0) !== (fb > 0)) poly.push(a.clone().lerp(b, fa / (fa - fb))); }
        for (let i = 1; i + 1 < poly.length; i++) for (const p of [poly[0], poly[i], poly[i + 1]]) out.push(p.x, p.y, p.z);
      }
      return out;
    };
    /* plate from rings. smooth: shared vertices (rounded); otherwise each quad is flat. skip(j, r): leave a segment open. clip: field fn */
    const facet = (rings, name, spec, bone, o = {}) => {
      const nR = rings.length, M = rings[0].length, open = !!o.skip, pos = [], idx = [];
      const addV = p => { pos.push(p.x, p.y, p.z); return pos.length / 3 - 1; };
      if (o.smooth) {
        const id = rings.map(r => r.map(addV));
        for (let r = 0; r + 1 < nR; r++) for (let j = 0; j < M; j++) { if (o.skip && o.skip(j, r)) continue; const j2 = (j + 1) % M; idx.push(id[r][j], id[r + 1][j], id[r + 1][j2], id[r][j], id[r + 1][j2], id[r][j2]); }
      } else {
        const quad = (a, b, c, d) => { const q0 = addV(a), q1 = addV(b), q2 = addV(c), q3 = addV(d); idx.push(q0, q1, q2, q0, q2, q3); };
        for (let r = 0; r + 1 < nR; r++) for (let j = 0; j < M; j++) { if (o.skip && o.skip(j, r)) continue; quad(rings[r][j], rings[r + 1][j], rings[r + 1][(j + 1) % M], rings[r][(j + 1) % M]); }
      }
      if (!open && !o.noCap) for (const [ri, flip] of [[0, true], [nR - 1, false]]) { const c = rings[ri].reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / M), ci = addV(c), vs = rings[ri].map(addV); for (let j = 0; j < M; j++) { const j2 = (j + 1) % M; flip ? idx.push(ci, vs[j2], vs[j]) : idx.push(ci, vs[j], vs[j2]); } }
      let g = new THREE.BufferGeometry();
      if (o.clip) { const np = clipSoup(pos, idx, o.clip); if (np.length < 9) return; g.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); g.setIndex(Array.from({ length: np.length / 3 }, (_, i) => i)); }
      else { g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); }
      rigidB(g, name, spec, bone);
    };
    const dirs = n => Array.from({ length: n }, (_, j) => { const a = j / n * Math.PI * 2 + Math.PI / n; return [Math.sin(a), Math.cos(a)]; });
    const basis = (a, b) => { const ax = b.clone().sub(a), L = ax.length(); ax.normalize(); const up = Math.abs(ax.y) > 0.9 ? v3(0, 0, 1) : v3(0, 1, 0), u = ax.clone().cross(up).normalize(), w = ax.clone().cross(u).normalize(); return { ax, L, u, w }; };
    /* ring around an axis: the support of the chosen bones' vertices in n directions, plus clearance */
    const ringAt = (a, b, t, bset, clr, extra, slab, nd = 16) => {
      const { ax, L, u, w } = basis(a, b), DR = dirs(nd), c = a.clone().addScaledVector(ax, t * L), sup = new Float32Array(nd).fill(-1e9); let any = false;
      for (let v = 0; v < NB; v++) { if (!bset(v)) continue; const d = v3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).sub(c); if (Math.abs(d.dot(ax)) > slab * H) continue; any = true;
        const du = d.dot(u), dw = d.dot(w); for (let j = 0; j < nd; j++) { const s = du * DR[j][0] + dw * DR[j][1]; if (s > sup[j]) sup[j] = s; } }
      if (!any) return null; const mean = sup.reduce((s, x) => s + x, 0) / nd;
      /* smooth the support so one stray vertex does not spike a plate */
      const sm = Array.from(sup, (s, j) => Math.max(s, mean * 0.6) * 0.5 + 0.25 * (Math.max(sup[(j + 1) % nd], mean * 0.6) + Math.max(sup[(j + nd - 1) % nd], mean * 0.6)));
      return DR.map((dr, j) => { const rr = Math.max(sm[j], sup[j] * 0.92) + clr * k + (extra ? extra(dr, j) : 0); return c.clone().addScaledVector(u, dr[0] * rr).addScaledVector(w, dr[1] * rr); });
    };
    const circle = (c, ax, prof, nd = 12) => { const { u, w } = basis(c, c.clone().add(ax)), DR = dirs(nd); return prof.map(([off, rad]) => DR.map(dr => c.clone().addScaledVector(ax, off).addScaledVector(u, dr[0] * rad).addScaledVector(w, dr[1] * rad))); };
    const plate = (a, b, t0, t1, bset, clr, bone, name, spec, o = {}) => { const n = o.n || 4, nd = o.nd || 16, rings = [], bev = o.bevel === undefined ? 0.004 : o.bevel;
      for (let r = 0; r <= n; r++) { const t = t0 + (t1 - t0) * r / n, edge = (r === 0 || r === n) && !o.noBevel, tt = o.taper ? o.taper(t) : 0, rg = ringAt(a, b, t, bset, clr + tt - (edge ? bev : 0), o.extra, o.slab || 0.02, nd); if (!rg) return null; rings.push(rg); }
      if (o.relax) { const cs = rings.map(rg => rg.reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / rg.length)), M = rings[0].length;
        let rad = rings.map((rg, r) => rg.map(p => p.distanceTo(cs[r])));
        for (let it = 0; it < o.relax; it++) rad = rad.map((rw, r) => rw.map((x, j) => 0.4 * x + 0.15 * (rw[(j + 1) % M] + rw[(j + M - 1) % M]) + 0.15 * (rad[Math.max(0, r - 1)][j] + rad[Math.min(rings.length - 1, r + 1)][j])));
        rings.forEach((rg, r) => rg.forEach((p, j) => { const d = p.clone().sub(cs[r]).normalize(); p.copy(cs[r]).addScaledVector(d, rad[r][j]); })); }
      if (o.post) rings.forEach(rg => rg.forEach(p => o.post(p)));
      facet(rings, name, spec || plateSpec, bone, o); return rings; };
    /* flush strip that follows a plate surface between two neighbouring ring vertices */
    const seam = (rings, j, f0, f1, lift, name, spec, bone, r0 = 0, r1 = rings.length - 1) => {
      if (!rings) return; const M = rings[0].length, sub = [];
      for (let r = r0; r <= r1; r++) { const ring = rings[r], c = ring.reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / M), q = [], cA = rings[0].reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / M), cB = rings[rings.length - 1].reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / M), axn = cB.sub(cA).normalize();
        for (const f of [f0, f1]) { const p = ring[j].clone().lerp(ring[(j + 1) % M], f), out = p.clone().sub(c); out.addScaledVector(axn, -out.dot(axn)); q.push(p.addScaledVector(out.normalize(), lift * k)); } sub.push(q); }
      const pos = [], idx = []; for (const q of sub) for (const p of q) pos.push(p.x, p.y, p.z);
      for (let r = 0; r + 1 < sub.length; r++) { const a = r * 2; idx.push(a, a + 2, a + 3, a, a + 3, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      /* orient triangles outward */ const c0 = rings[Math.floor(rings.length / 2)].reduce((a, p) => a.add(p), v3(0, 0, 0)).multiplyScalar(1 / M), ia = g.index.array, pa = g.attributes.position.array;
      const tri = v3(0, 0, 0).fromArray(pa, ia[0] * 3), tb = v3(0, 0, 0).fromArray(pa, ia[1] * 3), tc = v3(0, 0, 0).fromArray(pa, ia[2] * 3), nn = tb.clone().sub(tri).cross(tc.clone().sub(tri));
      if (nn.dot(tri.clone().sub(c0)) < 0) { for (let i = 0; i < ia.length; i += 3) { const t = ia[i + 1]; ia[i + 1] = ia[i + 2]; ia[i + 2] = t; } }
      rigidB(g, name, spec, bone); };
    const bar = (p0, p1, w, th, name, spec, bone) => { const len = p0.distanceTo(p1), g = new THREE.BoxGeometry(len, w, th), m = new THREE.Matrix4().makeRotationZ(Math.atan2(p1.y - p0.y, p1.x - p0.x)); g.applyMatrix4(m); g.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
      const q = g.toNonIndexed(), n = q.attributes.position.count, id = Array.from({ length: n }, (_, i) => i), g2 = new THREE.BufferGeometry(); g2.setAttribute('position', q.attributes.position); g2.setIndex(id); rigidB(g2, name, spec, bone); };
    const set = (...b) => v => b.includes(dom(v)), torsoOnly = (...b) => v => b.includes(dom(v)) && Math.abs(P[v * 3]) < 0.2 * k;
    const zAt = (rings, x, y, cz) => { const zr = rings.map(rg => { const fr = rg.filter(p => p.z >= cz).sort((p, q) => p.x - q.x); if (fr.length < 2) return null; let z = null; for (let i = 0; i + 1 < fr.length; i++) if (x >= fr[i].x && x <= fr[i + 1].x) { const t = (x - fr[i].x) / Math.max(1e-6, fr[i + 1].x - fr[i].x); z = fr[i].z + (fr[i + 1].z - fr[i].z) * t; } if (z === null) z = x < fr[0].x ? fr[0].z : fr[fr.length - 1].z; const cy = rg.reduce((a, p) => a + p.y, 0) / rg.length; return [cy, z]; }).filter(Boolean).sort((p, q) => p[0] - q[0]);
      if (!zr.length) return null; if (y <= zr[0][0]) return zr[0][1]; for (let i = 0; i + 1 < zr.length; i++) if (y <= zr[i + 1][0]) { const t = (y - zr[i][0]) / Math.max(1e-6, zr[i + 1][0] - zr[i][0]); return zr[i][1] + (zr[i + 1][1] - zr[i][1]) * t; } return zr[zr.length - 1][1]; };

    /* ---------- arms: curved overlapping pauldrons over the deltoids, bracers with flush glowing strips ---------- */
    if (S.mechArms === 'on') for (const sd of [1, -1]) {
      const jU = sd > 0 ? 6 : 10, jF = jU + 1, jH = jU + 2, nm = sd > 0 ? 'L' : 'R', clav = sd > 0 ? 5 : 9, side = v => Math.sign(P[v * 3]) === sd;
      const lames = [[-0.2, 0.1, 0.03, 0.026], [0.05, 0.22, 0.036, 0.018], [0.17, 0.34, 0.03, 0.01]];
      lames.forEach(([t0, t1, clr, topX], i) => { const rg = plate(J[jU], J[jF], t0, t1, v => (dom(v) === jU || dom(v) === clav) && side(v), clr, jU, 'MechPauldron' + i + nm, plateSpec, { n: 4, nd: 16, slab: 0.03, smooth: true, skip: j => { const a = (j + 0.5) / 16 * Math.PI * 2; return Math.cos(a) > 0.55; }, extra: dr => (dr[1] < 0 ? topX * k * -dr[1] : 0), bevel: 0.006 });
        if (i === 0 && rg) seam(rg, 7, 0.35, 0.65, 0.0016, 'MechPauldronGlow' + nm, glowSpec, jU, 0, 4); });
      const br = plate(J[jF], J[jH], 0.14, 0.88, set(jF), 0.018, jF, 'MechBracer' + nm, plateSpec, { n: 6, nd: 16, slab: 0.025, smooth: true, taper: t => 0.004 * Math.sin((t - 0.14) / 0.74 * Math.PI) });
      seam(br, 7, 0.28, 0.72, 0.0016, 'MechStrip' + nm, glowSpec, jF, 1, 5);
    }
    /* ---------- hands: dark glove skin, a back-of-hand plate and a wrist cuff ---------- */
    if (S.mechHands === 'on') for (const sd of [1, -1]) {
      const jW = sd > 0 ? 8 : 12, jF = jW - 1, nm = sd > 0 ? 'L' : 'R', hand = v => dom(v) === jW || FING(dom(v)) === sd;
      shell('MechGlove' + nm, 'mechSuitColor', hand, 0.005, { kind: 'suit', tex: true });
      const dirW = J[jW].clone().sub(J[jF]).normalize(), tip = J[jW].clone().addScaledVector(dirW, 0.1 * k);
      plate(J[jW].clone().addScaledVector(dirW, -0.012 * k), J[jW].clone().addScaledVector(dirW, 0.026 * k), 0, 1, v => dom(v) === jW || dom(v) === jF, 0.022, jW, 'MechCuff' + nm, plateSpec, { n: 2, nd: 16, slab: 0.02, smooth: true });
      const kn = plate(J[jW].clone().addScaledVector(dirW, 0.02 * k), tip, 0, 1, v => dom(v) === jW, 0.012, jW, 'MechKnuckle' + nm, plateSpec, { n: 3, nd: 16, slab: 0.02, smooth: true, skip: j => { const a = (j + 0.5) / 16 * Math.PI * 2; return Math.cos(a) > -0.25; } });
      if (kn) seam(kn, 7, 0.25, 0.75, 0.0015, 'MechKnuckleGlow' + nm, glowSpec, jW);
    }
    /* ---------- legs: thigh shells, knee guards, shin greaves and flush glowing strips ---------- */
    if (S.mechLegs === 'on') for (const sd of [1, -1]) {
      const jT = sd > 0 ? 13 : 16, jS = jT + 1, jF = jT + 2, nm = sd > 0 ? 'L' : 'R', lat = sd > 0 ? 11 : 3;
      const th = plate(J[jT], J[jS], 0.3, 0.72, set(jT), 0.012, jT, 'MechThigh' + nm, plateSpec, { n: 6, nd: 16, slab: 0.03, smooth: true, taper: t => 0.008 * Math.sin((t - 0.3) / 0.42 * Math.PI) });
      seam(th, lat, 0.3, 0.7, 0.0016, 'MechThighGlow' + nm, glowSpec, jT, 1, 5);
      plate(J[jT], J[jS], 0.86, 1.06, v => dom(v) === jT || dom(v) === jS, 0.03, jS, 'MechKnee' + nm, plateSpec, { n: 4, nd: 16, slab: 0.03, smooth: true, extra: dr => (dr[1] < -0.3 ? 0.012 * k * -dr[1] : 0), taper: t => -0.004 * Math.abs(t - 0.96) * 10 });
      const sh = plate(J[jS], J[jF], 0.1, 0.84, set(jS), 0.014, jS, 'MechShin' + nm, plateSpec, { n: 6, nd: 16, slab: 0.03, smooth: true, taper: t => 0.005 * Math.sin((t - 0.1) / 0.74 * Math.PI), extra: dr => (dr[1] < -0.5 ? 0.01 * k : 0) });
      seam(sh, 7, 0.3, 0.7, 0.0016, 'MechCalf' + nm, glowSpec, jS, 1, 5);
    }
    /* ---------- torso: a curved chest plate with a center glow line, two abdomen lames and a waist ring ---------- */
    if (S.mechTorso === 'on') {
      const front = lim => j => Math.cos((j + 0.5) / 24 * Math.PI * 2 + Math.PI / 24) > -lim, tor = torsoOnly(1, 2, 3), over = T ? T.o + 0.006 + (outerTop ? 0.008 : 0) : 0;
      const cp = plate(J[1], J[3], 0.36, 0.84, tor, 0.014 + over, 2, 'MechChest', plateSpec, { n: 6, nd: 24, slab: 0.03, smooth: true, skip: front(0.12), taper: t => 0.006 * Math.sin((t - 0.36) / 0.48 * Math.PI) - 0.004 * sstepF(0.74, 0.84, t), relax: 2 });
      if (cp) { seam(cp, 11, 0.30, 0.70, 0.0018, 'MechChestGlow', glowSpec, 2, 1, 5); for (const j of [7, 15]) seam(cp, j, 0.42, 0.58, 0.0016, 'MechChestGlow', glowSpec, 2, 2, 4); }
      if (!T) for (const [t0, t1, nm2] of [[0.20, 0.30, 'MechAbs0'], [0.07, 0.17, 'MechAbs1']]) plate(J[1], J[3], t0, t1, tor, 0.011 + over, 1, nm2, plateSpec, { n: 2, nd: 24, slab: 0.025, smooth: true, skip: front(0.40) });
      const wr = T ? null : plate(J[0], J[1], 0.62, 1.02, torsoOnly(0, 1), 0.012, 0, 'MechWaist', plateSpec, { n: 3, nd: 24, slab: 0.025, smooth: true, relax: 2 });
      if (wr) for (const j of [11, 23]) seam(wr, j, 0.25, 0.75, 0.0016, 'MechWaistGlow', glowSpec, 0, 1, 2);
    }
    /* ---------- feet: a plate over the top of each foot (over the shoe when one is worn) ---------- */
    if (S.mechLegs === 'on') for (const sd of [1, -1]) {
      const jF = sd > 0 ? 15 : 18, nm = sd > 0 ? 'L' : 'R'; let toe = null;
      for (let v = 0; v < NB; v++) { if (dom(v) !== jF || P[v * 3] * sd <= 0) continue; if (!toe || P[v * 3 + 2] > toe.z) toe = v3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
      if (!toe) continue; toe.y = Math.max(toe.y, J[jF].y - 0.035 * H);
      const shod = S.shoes && S.shoes !== 'none' && S.shoes !== 'barefoot', down = j => Math.cos((j + 0.5) / 16 * Math.PI * 2 + Math.PI / 16) > -0.05;
      const fp = plate(J[jF], toe, 0.18, 0.80, v => dom(v) === jF, shod ? 0.024 : 0.009, jF, 'MechFoot' + nm, plateSpec, { n: 4, nd: 16, slab: 0.03, smooth: true, skip: down, taper: t => -0.004 * sstepF(0.6, 0.8, t) });
      if (fp) seam(fp, 15, 0.30, 0.70, 0.0015, 'MechFootGlow' + nm, glowSpec, jF, 1, 3);
    }
    /* ---------- head: a sculpted helmet or faceplate that follows the real skull, brow, cheekbones and jaw ---------- */
    if (S.mechHead === 'helmet' || S.mechHead === 'jaw') {
      const eb = new THREE.Box3().setFromBufferAttribute(res.parts[1].geo.attributes.position), eyeY = (eb.min.y + eb.max.y) / 2, czH = (B.headZ0 + B.headZ1) / 2, hx = B.headHalfW, full = S.mechHead === 'helmet';
      const bump = (y, c, w) => Math.max(0, 1 - Math.abs(y - c) / w), head = v => dom(v) === 4;
      const hOff = v => { const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], fr = sstepF(czH - 0.01, czH + 0.04, z);
        return 0.0105 + 0.011 * sstepF(eyeY + 0.01, eyeY + 0.05, y) * (full ? 1 : 0) + 0.008 * bump(y, eyeY + 0.03, 0.016) * fr + 0.006 * bump(y, eyeY - 0.03, 0.02) * fr * sstepF(0.02, 0.05, Math.abs(x)) + 0.004 * bump(y, hb + 0.03, 0.02) * fr; };
      const lowEdge = hb - 0.014 * H;
      /* flatten the face: the shell is pushed forward over the nose and mouth to one smooth plane, so neither shows */
      let zN = -1e9; for (let v = 0; v < NB; v++) if (head(v) && Math.abs(P[v * 3]) < 0.014 && P[v * 3 + 1] > hb - 0.004 && P[v * 3 + 1] < eyeY + 0.02) zN = Math.max(zN, P[v * 3 + 2]);
      const zT = zN + 0.03;
      const flatten = (nm, extra) => { const q = parts[parts.length - 1]; if (!q || q.name !== nm) return; const p = q.geo.attributes.position, nn = q.geo.attributes.normal;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const w = (1 - sstepF(0.045, 0.095, Math.abs(x))) * sstepF(hb - 0.012, hb + 0.004, y) * (1 - sstepF(eyeY + 0.022, eyeY + 0.05, y)) * sstepF(czH + 0.01, czH + 0.06, z);
          if (w <= 0) continue; p.setZ(i, z + w * Math.max(0, zT + extra - z)); const n = v3(nn.getX(i), nn.getY(i), nn.getZ(i)).lerp(v3(0, 0, 1), Math.min(1, w * 1.8)).normalize(); nn.setXYZ(i, n.x, n.y, n.z); }
        p.needsUpdate = true; nn.needsUpdate = true; };
      const helmF = v => (head(v) ? (full ? P[v * 3 + 1] - lowEdge : Math.min(P[v * 3 + 1] - lowEdge, P[v * 3 + 2] - (czH - 0.012), eyeY + 0.034 - P[v * 3 + 1])) : -0.01);
      shellF('MechHelmet', 'mechPlateColor', helmF, hOff, { kind: 'armor', tex: false });
      flatten('MechHelmet', 0);
      if (full) {
        shellF('MechVisor', 'mechGlowColor', v => (head(v) ? Math.min(0.0165 - Math.abs(P[v * 3 + 1] - eyeY), (P[v * 3 + 2] - (czH - 0.03)) * 0.7) : -1), v => hOff(v) + 0.0038, { kind: 'glow', em: 0.95, tex: false });
        flatten('MechVisor', 0.004);
      } else {
        for (const sd of [1, -1]) { shellF('MechOptic', 'mechGlowColor', v => (head(v) ? Math.min(0.0125 - Math.hypot(P[v * 3] - sd * (eb.max.x - eb.min.x) * 0.25, P[v * 3 + 1] - eyeY), P[v * 3 + 2] - czH) : -1), v => hOff(v) + 0.0038, { kind: 'glow', em: 0.95, tex: false }); flatten('MechOptic', 0.004); }
      }
      for (const sd of [1, -1]) {
        const c = v3(sd * (hx + 0.003 * H), (eyeY + hb) / 2 + 0.012 * H, czH - 0.004 * H), ax = v3(sd, 0, 0);
        facet(circle(c, ax, [[0, 0.024 * H], [0.008 * H, 0.025 * H], [0.012 * H, 0.021 * H], [0.014 * H, 0.016 * H]], 14), 'MechEar', plateSpec, 4, { smooth: true });
        facet(circle(c, ax, [[0.0142 * H, 0.012 * H], [0.0158 * H, 0.012 * H]], 14), 'MechEarGlow', glowSpec, 4, { smooth: true });
      }
    }
  }

  /* Signature gear uses shallow, rounded profiles and the same skinned export as clothing. */
  const buildKit = () => {
    const kit = signatureKit(S); if (!kit) return;
    const charcoal = '#343943', canvas = '#615b4b', metal = '#9f9a86', accent = S.topColorB || '#b28344';
    // Chest pieces are placed from the base of the neck and rest on whatever is worn there.
    const worn = [skinMesh(), ...partMeshes(/^(TopB?|TopTail|HoodieWaistband|Vest(Front|Back|Shoulders|SideClosure)|ArmorPouch)$/)], wornRay = new SliceRaycaster();
    const chest = (x, dy, back = false, depth = .005) => {
      const y = J3y - Y(.135 - dy), side = back ? -1 : 1;
      wornRay.set(new THREE.Vector3(Y(x), y, J2z + side * H), new THREE.Vector3(0, 0, -side));
      return [Y(x), y, (wornRay.intersectObjects(worn, false)[0]?.point.z ?? J2z + side * Y(.064)) + side * Y(depth)];
    };
    // the tip of the nose, so face pieces land on any face shape
    let nose = [0, B.headBot + (B.headTop - B.headBot) * .2, -Infinity];
    for (let v = 0; v < NB; v++) if (dom(v) === 4 && Math.abs(P[v * 3]) < Y(.006) && P[v * 3 + 1] > B.headBot && P[v * 3 + 2] > nose[2]) nose = [0, P[v * 3 + 1], P[v * 3 + 2]];
    // torso pieces move with the patch of chest they sit on
    const collarPoint = (x, dy, depth) => chest(x, .135 + dy, false, depth);
    const follow = (from, at) => { const v = nearestV(...at); for (const p of parts.slice(from)) { const si = p.geo.attributes.skinIndex.array, sw = p.geo.attributes.skinWeight.array; for (let i = 0; i < si.length; i++) { si[i] = A.si[v * 4 + i % 4]; sw[i] = A.sw[v * 4 + i % 4]; } } };
    const jointPoint = (bone, dx, dy, dz) => [J[bone].x + Y(dx), J[bone].y + Y(dy), J[bone].z + Y(dz)];
    const piece = (name, bone, at, dims, color, rot = [0,0,0]) => {
      const from = parts.length;
      rigidB(ell(...at, ...dims.map(Y), {segs: 12, rot}), name, {kind:'hard', c:color}, bone);
      if (bone === 2) follow(from, at);
    };
    const cord = (name, bone, points, radius, color) => {
      if (bone === 2) addSkinned(tubeG(points, Y(radius), false), name, {kind:'hard', c:color});
      else rigidB(tubeG(points, Y(radius), false), name, {kind:'hard', c:color}, bone);
    };
    const addGear = (id, name) => {
      const chestR = chest(0.052, 0.018), waistSide = jointPoint(0, 0.083, 0.018, 0.026);
      const wristL = jointPoint(8, 0, 0.014, 0), wristR = jointPoint(12, 0, 0.014, 0);
      const neckFront = () => collarPoint(0, -0.023, 0.005);
      switch (id) {
      case 'radio': {
        const at = chest(0.069, 0.046);
        piece(name,2,at,[.015,.027,.009],charcoal,[0,0,-.15]);
        cord(name+' antenna',2,[at,[at[0]+Y(.004),at[1]+Y(.049),at[2]]],.002,metal);
        break;
      }
      case 'pods':
      case 'cards':
        for (let i=0;i<5;i++) piece(name,2,chest(-.064+i*.026,.058-i*.021),
          id==='pods'?[.010,.022,.010]:[.011,.017,.003],i%2?accent:canvas,[0,0,-.37]);
        break;
      case 'thigh': {
        const at = J[13].clone().lerp(J[14],.26);
        at.x += Y(.043); at.z += Y(.02);
        piece(name,13,at.toArray(),[.012,.043,.028],canvas,[.15,0,0]);
        break;
      }
      case 'mask': {
        piece(name,4,[0,nose[1]-Y(.017),nose[2]-Y(.017)],[.040,.024,.020],charcoal);
        break;
      }
      case 'wrists':
      case 'cuffs':
      case 'studs':
      case 'wraps':
        for (const [bone,at] of [[7,wristL],[11,wristR]]) {
          piece(name,bone,at,[.025,id==='wraps'?.040:.017,.025],id==='cuffs'?'#dcd4ce':charcoal);
          if (id==='studs') for(let i=-1;i<=1;i++)
            piece(name+' stud',bone,[at[0]+Y(i*.010),at[1],at[2]+Y(.023)],[.003,.003,.003],metal);
        }
        if (id==='cuffs') for(const side of [-1,1])
          piece(name+' bow',3,collarPoint(side*.014,-.023,.003),[.017,.009,.004],accent,[0,0,side*.3]);
        break;
      case 'sheath': {
        const a=chest(-.052,.065,true), b=chest(.061,-.11,true);
        cord(name,2,[a,b],.009,charcoal);
        piece(name+' cap',2,a,[.012,.012,.011],metal);
        break;
      }
      case 'bow':
        for(const side of [-1,1]) piece(name,3,collarPoint(side*.020,-.024,.004),[.025,.014,.006],accent,[0,0,side*.35]);
        break;
      case 'nose':
        piece(name,4,[nose[0],nose[1],nose[2]],[.011,.011,.010],'#c72230');
        break;
      case 'flower':
        for(let i=0;i<5;i++){
          const a=i*TAU/5;
          piece(name,2,[chestR[0]+Y(.011)*Math.cos(a),chestR[1]+Y(.011)*Math.sin(a),chestR[2]],[.009,.007,.003],accent,[0,0,a]);
        }
        piece(name+' center',2,chestR,[.007,.007,.004],'#e8bd57');
        break;
      case 'shield':
        if(S.headgear!=='fire')piece(name,4,[0,B.headTop+Y(.004),B.headZ1+Y(.006)],[.025,.027,.005],accent,[.15,0,0]);
        break;
      case 'light':
      case 'mic': {
        const at=id==='mic'?chest(.071,.05):chestR;
        piece(name,2,at,id==='mic'?[.012,.017,.005]:[.010,.026,.009],charcoal,[0,0,.18]);
        piece(name+' face',2,[at[0],at[1]+Y(.011),at[2]+Y(.007)],[.007,.007,.003],metal);
        break;
      }
      case 'duty':
      case 'water':
        piece(name,0,waistSide,id==='water'?[.019,.043,.025]:[.016,.026,.023],canvas);
        if(id==='duty') piece(name+' radio pouch',0,jointPoint(0,-.080,.016,.012),[.015,.027,.020],charcoal);
        break;
      case 'badge':
        piece(name,2,chest(-.046,.036),[.014,.017,.003],metal,[0,0,-.1]);
        break;
      case 'tail':
        piece(name,0,jointPoint(0,0,-.006,-.069),[.033,.030,.030],'#e0d4c8');
        break;
      case 'ear': {
        const at=[Y(.047),B.headTop+Y(.062),J[4].z+Y(.018)];
        for(const side of [-1,1]) piece(name,4,[at[0]+Y(side*.014),at[1],at[2]],[.017,.009,.004],accent,[0,0,side*.4]);
        break;
      }
      case 'antenna': {
        const a=[Y(.037),B.headTop-Y(.009),J[4].z], b=[Y(.052),B.headTop+Y(.050),J[4].z];
        cord(name,4,[a,b],.0028,metal); piece(name+' tip',4,b,[.004,.004,.004],accent);
        break;
      }
      case 'display': {
        const at=J[7].clone().lerp(J[8],.62).toArray(); at[2]+=Y(.023);
        piece(name,7,at,[.016,.037,.005],charcoal);
        piece(name+' screen',7,[at[0],at[1],at[2]+Y(.005)],[.012,.027,.0018],'#50a5a1');
        break;
      }
      case 'cell': {
        const at=chest(0,-.022,true,.012);
        piece(name,2,at,[.040,.061,.016],charcoal);
        for(let i=-1;i<=1;i++) piece(name+' vent',2,[at[0],at[1]+Y(i*.017),at[2]-Y(.014)],[.026,.003,.002],metal);
        break;
      }
      case 'chain':
      case 'shoulderchain': {
        const points=id==='chain'?[waistSide,jointPoint(0,.101,-.048,.037),jointPoint(0,.055,-.022,.061)]
          :Array.from({length:15},(_,i)=>{const u=i/14;return chest(lerp(-.070,.064,u),lerp(.061,-.036,u)-.010*Math.sin(Math.PI*u),false,.0035);});
        cord(name,id==='chain'?0:2,points,.0032,metal);
        break;
      }
      case 'phones':
        const around=(a,dy)=>{const y=J3y+Y(dy),r=neckReach(a,y)+Y(.010);return [Math.sin(a)*r,y,neckAxisZ+Math.cos(a)*r];};
        cord(name,3,Array.from({length:13},(_,i)=>{const a=lerp(.75,2*Math.PI-.75,i/12);return around(a,.012-.016*Math.cos(a));}),.0042,charcoal);
        for(const side of [-1,1]) piece(name+' cup',3,around(side*.68,-.006),[.009,.016,.015],charcoal,[0,side*.6,0]);
        break;
      case 'bells':
        for(let i=-2;i<=2;i++) piece(name,3,collarPoint(i*.012,-.034+Math.abs(i)*.003,.004),[.005,.006,.005],metal);
        break;
      case 'diamond': {
        const at=jointPoint(0,0,.021,.065);
        const g=new THREE.OctahedronGeometry(1);
        g.scale(Y(.016),Y(.017),Y(.005));g.translate(...at);
        rigidB(g,name,{kind:'hard',c:metal},0); break;
      }
      case 'boonie': {
        const y=B.headTop-Y(.045);
        piece(name,4,[0,y,J[4].z],[.076,.003,.071],canvas);
        piece(name+' crown',4,[0,y+Y(.015),J[4].z],[.046,.022,.047],canvas);
        break;
      }
      case 'binos':
        for(const side of [-1,1]) piece(name,2,chest(side*.013,-.034,false,.011),[.011,.022,.014],charcoal,[.23,0,0]);
        break;
      case 'bedroll': {
        const at=chest(0,-.024,true,.016);
        piece(name,2,at,[.044,.062,.021],canvas);
        piece(name+' roll',2,[at[0],at[1]+Y(.059),at[2]],[.053,.014,.018],accent);
        break;
      }
      case 'scarf':
        piece(name,3,neckFront(),[.036,.023,.009],canvas);
        piece(name+' fold',2,chest(-.016,.017),[.022,.030,.005],canvas,[0,0,-.28]);
        break;
      case 'armband':
        piece(name,6,J[6].clone().lerp(J[7],.46).toArray(),[.031,.013,.031],accent,[0,0,.15]);
        break;
      case 'pads':
        for(const bone of [7,11,14,17]) piece(name,bone,jointPoint(bone,0,0,.025),[.026,.033,.010],charcoal);
        break;
      case 'pauldrons':
        for(const [bone,side] of [[6,1],[10,-1]]) piece(name,bone,jointPoint(bone,side*.010,.014,0),[.044,.030,.050],metal,[0,0,-side*.25]);
        break;
      case 'visor':
        piece(name,4,[0,B.headBot+(B.headTop-B.headBot)*.57,B.headZ1],[.045,.013,.008],charcoal);
        break;
      case 'guard': {
        const at=J[7].clone().lerp(J[8],.53).toArray(); at[2]+=Y(.033);
        piece(name,7,at,[.028,.043,.007],metal,[0,0,.1]);
        break;
      }
      }
    };
    kit[3].forEach((id, i) => {
      if (S.signaturePieces?.[i] !== false) try { addGear(id, kit[2][i]); } catch (e) { console.error('signature piece', id, e); }
    });
  };
  if (S.tie === 'tie' && T && ['buttonup', 'suit'].includes(S.top)) { /* necktie: blade laid over the shirt front, knot at the collar */
    const o = (S.top === 'suit' ? .0024 : T.o) + .0018, yK = J3y - Y(.022), yE = waist - Y(.030);
    const tieName = S.top === 'suit' ? 'Tie' : 'ShirtTie';
    shellF(tieName, 'tieColor', v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1]; if (!(torsoBone(b) || b === 3) || nrm[v * 3 + 2] < .3) return OUT; const u = cl01((yK - y) / (yK - yE)), w = Y(lerp(.011, .025, Math.pow(u, .6))); return Math.min(w - x, yK - y, y - yE - Y(.020) * (x / w)); }, o, { fab: 'plain', sh: .95 });
    const tg = parts.find(p => p.name === tieName); if (tg) { const p = tg.geo.attributes.position; let zt = -9; for (let i = 0; i < p.count; i++) if (p.getY(i) > yK - Y(.012)) zt = Math.max(zt, p.getZ(i));
      const g = new THREE.SphereGeometry(1, 14, 10); g.scale(Y(.013), Y(.012), Y(.0075)); g.translate(0, yK - Y(.002), zt + Y(.002)); g.deleteAttribute('uv'); g.deleteAttribute('normal'); addSkinned(g, 'TieKnot', { ck: 'tieColor', fab: 'plain', sh: .9 }); }
  }
  /* ---- belt ---- */
  // Keep the belt outside overlapping clothing without flaring the shirt.
  let beltFront=null;
  const rbox=(w,h,d,r=.006)=>{const sh=new THREE.Shape(),hw=w/2,hh=h/2,rr=Math.min(r,hw*.9,hh*.9);sh.moveTo(-hw+rr,-hh);sh.lineTo(hw-rr,-hh);sh.quadraticCurveTo(hw,-hh,hw,-hh+rr);sh.lineTo(hw,hh-rr);sh.quadraticCurveTo(hw,hh,hw-rr,hh);sh.lineTo(-hw+rr,hh);sh.quadraticCurveTo(-hw,hh,-hw,hh-rr);sh.lineTo(-hw,-hh+rr);sh.quadraticCurveTo(-hw,-hh,-hw+rr,-hh);const bv=Math.min(d*.3,Y(.003)),g=new THREE.ExtrudeGeometry(sh,{depth:Math.max(1e-5,d-bv*2),bevelEnabled:true,bevelThickness:bv,bevelSize:bv*.8,bevelOffset:-bv*.8,bevelSegments:2,curveSegments:4});g.translate(0,0,-d/2+bv);g.deleteAttribute('uv');g.deleteAttribute('normal');return g;};
  if (S.belt !== 'none' || S.kitPodBelt || (S.beltKit && S.beltKit !== 'none') || S.holster !== 'none' || S.slimHolster !== 'none') {
    // Measure the actual dressed waist, including the overlapping shirt and pants.
    // A continuous belt band avoids holes where body vertices are assigned to thigh bones.
    const wb=skirtBeltY!==null?skirtBeltY:waist,y0=wb+Y(S.beltHeight||0)-Y(.027)*clamp(S.beltWidth,.65,1.5),y1=wb+Y(S.beltHeight||0)+Y(.010)*clamp(S.beltWidth,.65,1.5),ym=(y0+y1)/2,zc=J[0].z,N=64;
    const layers=[res.parts[0],...parts.filter(p=>/^(TopB?|TopTail|TopRib|HoodieWaistband|Bottom)$/.test(p.name))];
    /* a drop-leg strap hugs whatever is outermost on the thigh (pants or skin) at its height */
    const thighRing=(tj,y)=>{const sj=tj+1,f=clamp((J[tj].y-y)/Math.max(1e-6,J[tj].y-J[sj].y),0,1),cx=lerp(J[tj].x,J[sj].x,f),cz=lerp(J[tj].z,J[sj].z,f),R=new Array(32).fill(0);
      for(const {geo} of [res.parts[0],...parts.filter(p=>/^BottomB?$/.test(p.name))]){const p=geo.attributes.position,ix=geo.index?.array,n=ix?ix.length:p.count,segs=[];
        for(let t=0;t<n;t+=3){const v=[0,1,2].map(e=>{const i=ix?ix[t+e]:t+e;return [p.getX(i)-cx,p.getY(i),p.getZ(i)-cz];});if(Math.abs(v[0][0])>Y(.12)||Math.abs(v[0][2])>Y(.12))continue;const hits=[];for(let e=0;e<3;e++){const a=v[e],b=v[(e+1)%3];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y)){const k=(y-a[1])/(b[1]-a[1]);hits.push([a[0]+k*(b[0]-a[0]),a[2]+k*(b[2]-a[2])]);}}if(hits.length===2)segs.push(hits);}
        for(let i=0;i<32;i++){const a=i*Math.PI/16,dx=Math.sin(a),dz=Math.cos(a);let best=Infinity;for(const [q0,q1] of segs){const sx=q1[0]-q0[0],sz=q1[1]-q0[1],d=dx*sz-dz*sx;if(Math.abs(d)<1e-10)continue;const t=(q0[0]*sz-q0[1]*sx)/d,u=(q0[0]*dz-q0[1]*dx)/d;if(t>Y(.012)&&u>=0&&u<=1&&t<best)best=t;}if(best<Y(.12))R[i]=Math.max(R[i],best);}}
      const r=tautRing(R.map(v=>v||Y(.055)));return r.map((v,i)=>{const a=i*Math.PI/16;return [cx+Math.sin(a)*(v+Y(.0032)),y,cz+Math.cos(a)*(v+Y(.0032))];});};
    const segments=[[],[],[]];
    for(const {geo} of layers){const p=geo.attributes.position,ix=geo.index?.array;if(!ix)continue;
      for(let t=0;t<ix.length;t+=3){
        const v=[ix[t],ix[t+1],ix[t+2]].map(i=>[p.getX(i),p.getY(i),p.getZ(i)-zc]);
        for(const [yi,y] of [y0,ym,y1].entries()){const hits=[];for(let e=0;e<3;e++){const a=v[e],b=v[(e+1)%3];if((a[1]<=y&&b[1]>y)||(b[1]<=y&&a[1]>y)){const f=(y-a[1])/(b[1]-a[1]);hits.push([a[0]+f*(b[0]-a[0]),a[2]+f*(b[2]-a[2])]);}}if(hits.length===2)segments[yi].push(hits);}
      }
    }
    // Measure the dressed body at the lower edge, middle and upper edge separately so the belt follows the waist taper.
    const radiiAt=lv=>Array.from({length:N},(_,i)=>{const a=2*Math.PI*i/N,dx=Math.sin(a),dz=Math.cos(a);let r=.035*H;
      for(const [p,q] of segments[lv]){const sx=q[0]-p[0],sz=q[1]-p[1],d=dx*sz-dz*sx;if(Math.abs(d)<1e-10)continue;const t=(p[0]*sz-p[1]*sx)/d,u=(p[0]*dz-p[1]*dx)/d;if(t>0&&u>=0&&u<=1)r=Math.max(r,t);}
      return r;
    }),radiiLv=[0,1,2].map(radiiAt),radii=Array.from({length:N},(_,i)=>Math.max(radiiLv[0][i],radiiLv[1][i],radiiLv[2][i]));
    const pos=[],idx=[];
    for(let row=0;row<4;row++)for(let i=0;i<N;i++){const a=2*Math.PI*i/N,y=row===0||row===3?y0:y1,lv=row===0||row===3?0:2,r=Math.max(...[radiiLv[lv],radiiLv[1]].map(rl=>Math.max(rl[(i+N-1)%N],rl[i],rl[(i+1)%N])))+Y(row<2?.0045:.0015);pos.push(Math.sin(a)*r,y,zc+Math.cos(a)*r);}
    for(let row=0;row<4;row++)for(let i=0;i<N;i++){const j=(i+1)%N,a=row*N+i,b=row*N+j,c=((row+1)%4)*N+j,d=((row+1)%4)*N+i;idx.push(a,b,c,a,c,d);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
    rigidB(g,'Belt',{kind:'cloth',ck:'beltColor',fab:['webbing','modular','dropbelt','futurebelt'].includes(S.belt)?'twill':'leather',double:true},0);
    if(S.belt!=='belt'&&S.belt!=='none'){
      for(let i=4;i<N;i+=S.belt==='studded'?4:10){const a=i*2*Math.PI/N,r=radii[i]+Y(.007),g=new THREE.BoxGeometry(Y(.012),Y(.020),Y(.005));g.rotateY(a);g.translate(Math.sin(a)*r,ym,zc+Math.cos(a)*r);rigidB(g,'BeltKeeper',{kind:'hard',ck:S.belt==='studded'?'beltHardware':'beltColor'},0);}
      if(['modular','duty','futurebelt','expbelt'].includes(S.belt))for(const side of [-1,1]){const a=side*Math.PI*.48,r=radii[(Math.round(a*N/(2*Math.PI))+N)%N]+Y(.012),x=Math.sin(a)*r,z=zc+Math.cos(a)*r;const put=(g,y,dz,name,spec)=>{g.translate(0,0,Y(dz));g.rotateY(a);g.translate(x,y,z);rigidB(g,name,spec,0);};put(rbox(Y(.048),Y(.050),Y(.022),Y(.007)),ym-Y(.002),0,'BeltUtilityPouch',{kind:'cloth',ck:'beltColor',fab:'twill'});put(rbox(Y(.051),Y(.020),Y(.006),Y(.006)),ym+Y(.015),.010,'BeltPouchFlap',{kind:'cloth',ck:'beltColor',fab:'twill',sh:.86});put(rbox(Y(.010),Y(.008),Y(.003),Y(.004)),ym+Y(.008),.0135,'BeltPouchFlapSnap',{kind:'hard',ck:'beltHardware'});}
      for(const y of [y0+Y(.004),y1-Y(.004)]){const pts=Array.from({length:N},(_,i)=>{const a=i*2*Math.PI/N,r=radii[i]+Y(.005);return [Math.sin(a)*r,y,zc+Math.cos(a)*r];});rigidB(tubeG(pts,Y(.0006),true),'BeltStitch',{kind:'cloth',ck:'beltColor',tex:false,sh:.62},0);}
      if(S.beltThigh||S.belt==='dropbelt')for(const side of [-1,1]){const tj=side>0?13:16,sj=side>0?14:17;const count=clamp(Math.round(S.beltThighCount),1,2);for(let j=0;j<count;j++){const y=lerp(J[tj].y,J[sj].y,clamp(S.beltThighHeight+j*.14,.12,.75)),pts=[];pts.push(...thighRing(tj,y));const rows=[-.007,.007].map(d=>pts.map(q=>[q[0],q[1]+Y(d),q[2]]));rigidB(loftG(rows,true),'BeltThighStrap',{kind:'cloth',ck:'beltColor',fab:'twill',double:true},tj);if(j===0){const edge=pts[side>0?8:24];addSkinned(tubeG([[side*radii[side>0?16:48],ym,zc],edge],Y(.006),false),'BeltDropLink',trimSpec('beltColor'));}}}
    }
    /* the plain Belt style also gets thigh straps when the harness is switched on */
    if(S.belt==='belt'&&S.beltThigh)for(const side of [-1,1]){const tj=side>0?13:16,sj=side>0?14:17;const count=clamp(Math.round(S.beltThighCount),1,2);for(let j=0;j<count;j++){const y=lerp(J[tj].y,J[sj].y,clamp(S.beltThighHeight+j*.14,.12,.75)),pts=[];pts.push(...thighRing(tj,y));const rows=[-.007,.007].map(d=>pts.map(q=>[q[0],q[1]+Y(d),q[2]]));rigidB(loftG(rows,true),'BeltThighStrap',{kind:'cloth',ck:'beltColor',fab:'twill',double:true},tj);if(j===0){const edge=pts[side>0?8:24];addSkinned(tubeG([[side*radii[side>0?16:48],ym,zc],edge],Y(.006),false),'BeltDropLink',trimSpec('beltColor'));}}}
    beltFront=zc+Math.max(radii[N-1],radii[0],radii[1])+Y(.0045);
  }
  const layer = (id, field, offset, fabric = 'knit') => {
    if (S[id] !== 'none') shellF(id, id + 'Color', field, offset, { fab: fabric });
  };
  const swimTop = S.baseTop === 'bikini';
  layer('baseTop', v => {
    const b = dom(v), y = P[v * 3 + 1], x = Math.abs(P[v * 3]), z = P[v * 3 + 2];
    const s = P[v * 3] >= 0 ? 6 : 10, shoulder = J[s];
    const shoulderWidth = Math.abs(shoulder.x);
    const hem = S.baseTop === 'cami' ? Y(0.57) : shoulder.y - Y(swimTop ? 0.126 : S.baseTop === 'sport' ? 0.135 : 0.105);
    const bandTop = shoulder.y - Y(swimTop ? 0.088 : 0.063);
    const upperChest = swimTop && z > J2z ? bandTop + Y(0.028) * sstepF(0.23, 0.68, x / shoulderWidth) : bandTop;
    const band = torsoBone(b) ? upperChest - y : OUT;
    // Follow the skinned body surface over the clavicle and inner shoulder.
    // The neck cut applies only to the garment body, never to this bridge.
    const onShoulder = torsoBone(b) || b === 5 || b === 9 || b === 6 || b === 10;
    const strapCenter = shoulderWidth * lerp(0.60, 0.73, sstepF(bandTop, shoulder.y, y));
    const halfWidth = Y(S.baseTop === 'sport' ? 0.017 : 0.012);
    const strap = onShoulder ? Math.min(halfWidth - Math.abs(x - strapCenter), y - bandTop + Y(0.026)) : OUT;
    return Math.min(y - hem, Math.max(band, strap));
  }, 0.004, 'knit');
  layer('baseBottom', v => {
    const b = dom(v), y = P[v * 3 + 1], x = Math.abs(P[v * 3]);
    const swim = S.baseBottom === 'bikini';
    const waistline = swim ? Y(0.535) + Math.min(Y(0.019), x * 0.13) : Y(0.553);
    if (torsoBone(b)) return waistline - y;
    if (b !== 13 && b !== 16) return OUT;
    const length = { bikini: 0.05, briefs: 0.10, boxers: 0.24, shorts: 0.38 }[S.baseBottom];
    const hipCut = swim ? 0.07 * sstepF(Y(0.03), Y(0.10), x) : 0;
    const leg = P[v * 3] >= 0 ? 13 : 16;
    return Math.min(waistline - y, (length - hipCut - legT(v)) * J[leg].distanceTo(J[leg + 2]));
  }, 0.003, 'knit');
  for (const [suffix, sign] of [['L', 1], ['R', -1]]) {
    const sleeve = 'sleeve' + suffix, sock = 'sock' + suffix;
    layer(sleeve, v => {
      if (P[v * 3] * sign <= 0 || !ARM.has(dom(v))) return OUT;
      const t = armT(v);
      return Math.min(t - (S[sleeve] === 'long' ? 0.12 : 0.55), 0.95 - t);
    }, 0.005);
    if (S[sleeve] && S[sleeve] !== 'none') { const s0 = sign > 0 ? 6 : 10, a = J[s0], b = J[s0 + 2], ab = b.clone().sub(a), L = ab.length(), tP = p => ((p[0] - a.x) * ab.x + (p[1] - a.y) * ab.y + (p[2] - a.z) * ab.z) / (L * L), t0 = S[sleeve] === 'long' ? 0.12 : 0.55, w = Y(.013);
      stripOn(new RegExp('^' + sleeve + '$'), sleeve + 'Hem', [p => (tP(p) - 0.95) * L + w], Y(.0011), { ck: sleeve + 'Color', fab: 'knit', sh: .80 });
      stripOn(new RegExp('^' + sleeve + '$'), sleeve + 'Hem', [p => (t0 - tP(p)) * L + w], Y(.0011), { ck: sleeve + 'Color', fab: 'knit', sh: .80 }); }
    layer(sock, v => {
      const b = dom(v);
      if (P[v * 3] * sign <= 0 || !LEG.has(b)) return OUT;
      const length = { ankle: 0.89, crew: 0.72, knee: 0.53 }[S[sock]];
      return legT(v) - length;
    }, 0.003);
  }
  if (S.choker && S.choker !== 'none') {
    // A closed band around the neck, a little lower in front.
    const half = Y(S.choker === 'wide' ? .012 : .006), N = 64, rows = [];
    for (let j = 0; j <= 4; j++) { const d = half * (j / 2 - 1), row = Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI; return { a, y: J3y + Y(.018 - .014 * Math.cos(a)) + d, r: 0 }; });
      for (const p of row) p.r = neckReach(p.a, p.y);
      const r = tautRing(row.map(p => p.r)); rows.push(row.map((p, i) => [Math.sin(p.a) * (r[i] + Y(.0028)), p.y, neckAxisZ + Math.cos(p.a) * (r[i] + Y(.0028))])); }
    addSheet(rows, true, 'choker', { ck: 'chokerColor', fab: 'leather' });
  }
  for (const id of ['watch', 'wristband']) {
    for (const [side, sign, joint] of [['left', 1, 8], ['right', -1, 12]]) {
      if (S[id] !== side && S[id] !== 'both') continue;
      /* a smooth strap measured around the forearm just above the wrist bone */
      const e = J[joint - 1], wj = J[joint], c = e.clone().lerp(wj, id === 'watch' ? 0.82 : 0.68), d = wj.clone().sub(e).normalize();
      const u = new THREE.Vector3(0, 0, 1).sub(d.clone().multiplyScalar(d.z)).normalize(), w2 = d.clone().cross(u), NR = 40, half = Y(id === 'watch' ? 0.0085 : 0.012), thick = Y(id === 'watch' ? 0.0022 : 0.0035);
      const ringAt = off => { const cc = c.clone().addScaledVector(d, off), segs = [];
        for (let i = 0; i < A.tris.length; i += 3) { const ids = [A.tris[i], A.tris[i + 1], A.tris[i + 2]]; if (!ids.every(v => ARM.has(dom(v)) && P[v * 3] * sign > 0)) continue;
          const pts = ids.map(v => { const q = new THREE.Vector3(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).sub(cc); return [q.dot(u), q.dot(w2), q.dot(d)]; }); if (Math.abs(pts[0][2]) > Y(.03)) continue; const hits = [];
          for (let k2 = 0; k2 < 3; k2++) { const a = pts[k2], b = pts[(k2 + 1) % 3]; if ((a[2] <= 0 && b[2] > 0) || (b[2] <= 0 && a[2] > 0)) { const f = -a[2] / (b[2] - a[2]); hits.push([a[0] + f * (b[0] - a[0]), a[1] + f * (b[1] - a[1])]); } }
          if (hits.length === 2) segs.push(hits); }
        const R = Array.from({ length: NR }, (_, i) => { const a = i / NR * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a); let r = 0; for (const [p0, p1] of segs) { const sx = p1[0] - p0[0], sy = p1[1] - p0[1], den = dx * sy - dy * sx; if (Math.abs(den) < 1e-12) continue; const tt = (p0[0] * sy - p0[1] * sx) / den, uu = (p0[0] * dy - p0[1] * dx) / den; if (tt > 0 && uu >= 0 && uu <= 1) r = Math.max(r, tt); } return r || Y(.025); });
        return { cc, R: tautRing(R) }; };
      const lo = ringAt(-half), hi = ringAt(half), pt = (ring, i, o) => { const a = i / NR * 2 * Math.PI, r = ring.R[i] + o; return ring.cc.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(w2, Math.sin(a) * r).toArray(); };
      const row = (ring, o) => Array.from({ length: NR }, (_, i) => pt(ring, i, o));
      rigidB(loftG([row(lo, Y(0.0006)), row(lo, thick), row(hi, thick), row(hi, Y(0.0006)), row(lo, Y(0.0006))], true), id, { kind: 'cloth', ck: id + 'Color', fab: id === 'watch' ? 'leather' : 'knit' }, joint - 1);
      if (id !== 'watch') continue;
      const want = new THREE.Vector3(sign, 0, 0.45).normalize(); let best = 0, bd = -2; for (let i = 0; i < NR; i++) { const a = i / NR * 2 * Math.PI, dir = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w2, Math.sin(a)); if (dir.dot(want) > bd) { bd = dir.dot(want); best = i; } }
      const mid = { cc: c, R: lo.R.map((r, i) => (r + hi.R[i]) / 2) }, a0 = best / NR * 2 * Math.PI, n = u.clone().multiplyScalar(Math.cos(a0)).addScaledVector(w2, Math.sin(a0)).normalize(), tip = new THREE.Vector3(...pt(mid, best, thick));
      const mk = (r, h) => { const g = new THREE.CylinderGeometry(Y(r), Y(r), Y(h), 24); g.rotateX(Math.PI / 2); g.lookAt(n); return g; };
      const caseG = mk(0.0105, 0.0042); caseG.translate(...tip.clone().addScaledVector(n, Y(0.0018)).toArray()); rigidB(caseG, 'WatchCase', { kind: 'metal', c: '#9aa0a6' }, joint - 1);
      const face = mk(0.0088, 0.0012); face.translate(...tip.clone().addScaledVector(n, Y(0.0042)).toArray()); rigidB(face, 'WatchFace', { kind: 'hard', c: '#182733' }, joint - 1);
    }
  }  for (const id of ['holster', 'utilityPouch']) {
    if (S[id] === 'none') continue;
    const sign = S[id] === 'left' ? 1 : -1, joint = sign > 0 ? 13 : 16;
    const y = waist - Y(id === 'holster' ? 0.058 : 0.030), z = J[joint].z;
    const edge = xSurf(sign, y, z, lowerSet) ?? Math.abs(J[joint].x) + Y(0.05);
    if (id === 'utilityPouch') {
      const place = (g, out, dy, name, spec) => { g.rotateY(sign * Math.PI / 2); g.translate(sign * (edge + Y(out)), y + Y(dy), z); addSkinned(g, name, spec); };
      place(rbox(Y(0.060), Y(0.056), Y(0.026), Y(0.009)), 0.016, -0.004, 'utilityPouch', { ck: 'utilityPouchColor', fab: 'ripstop' });
      place(rbox(Y(0.063), Y(0.024), Y(0.007), Y(0.008)), 0.0305, 0.014, 'utilityPouchFlap', { ck: 'utilityPouchColor', fab: 'ripstop', sh: 0.86 });
      place(rbox(Y(0.016), Y(0.020), Y(0.004), Y(0.003)), 0.0350, 0.003, 'utilityPouchBuckle', { kind: 'hard', c: '#24272b' });
      place(rbox(Y(0.024), Y(0.050), Y(0.004), Y(0.003)), 0.0015, 0.012, 'utilityPouchLoop', { ck: 'utilityPouchColor', fab: 'ripstop', sh: 0.8 });
      continue;
    }
    const g = new THREE.BoxGeometry(Y(0.035), Y(0.097), Y(0.065));
    g.rotateX(-0.24);
    g.translate(sign * (edge + Y(0.021)), y, z);
    addSkinned(g, id, { ck: id + 'Color', fab: 'ripstop' });
  }  /* ================= shared strap builder: backpack, rifle bag, air tank and suspenders =================
     Paths are projected onto the fitted body + clothing, swept as a flat bevelled ribbon, and skinned
     from the triangle under each point, so the straps follow every body morph and the chest bones. */
  const strapKit = (skip) => {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const cell = 0.03, grid = new Map(), torso = new Set([0, 1, 2, 3, 5, 9]);
    for (const part of [res.parts[0], ...parts.filter(p => !skip.test(p.name || ''))]) {
      const g = part.geo, p = g.attributes.position, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, ix = g.index?.array;
      if (!ix || !si || !sw) continue;
      for (let t = 0; t < ix.length; t += 3) {
        const ids = [ix[t], ix[t + 1], ix[t + 2]];
        // arms are left out so a strap can pass under the armpit
        if (!ids.every(i => torso.has(si.array[i * 4]) || ((si.array[i * 4] === 6 || si.array[i * 4] === 10) && Math.abs(p.getX(i)) < J6x * 0.86))) continue;
        const tri = { v: ids.map(i => V(p.getX(i), p.getY(i), p.getZ(i))), ids, si, sw };
        const lo = ['x', 'y', 'z'].map(a => Math.floor(Math.min(...tri.v.map(v => v[a])) / cell));
        const hi = ['x', 'y', 'z'].map(a => Math.floor(Math.max(...tri.v.map(v => v[a])) / cell));
        for (let a = lo[0]; a <= hi[0]; a++) for (let b = lo[1]; b <= hi[1]; b++) for (let c = lo[2]; c <= hi[2]; c++) {
          const key = a + ',' + b + ',' + c; let list = grid.get(key); if (!list) grid.set(key, list = []); list.push(tri);
        }
      }
    }
    const ray = new THREE.Ray(), hitP = new THREE.Vector3();
    /* first surface met walking from `from` along `dir` (i.e. the outermost layer) */
    const cast = (from, dir, len) => {
      ray.set(from, dir);
      const seen = new Set(); let best = null, bd = len;
      for (let s = 0; s <= len + cell / 2; s += cell / 2) {
        const q = ray.at(Math.min(s, len), V()), key = Math.floor(q.x / cell) + ',' + Math.floor(q.y / cell) + ',' + Math.floor(q.z / cell);
        for (const t of grid.get(key) || []) {
          if (seen.has(t)) continue; seen.add(t);
          if (!ray.intersectTriangle(t.v[0], t.v[1], t.v[2], false, hitP)) continue;
          const d = hitP.distanceTo(from); if (d < bd) { bd = d; best = { t, point: hitP.clone() }; }
        }
        if (best && bd < s - cell) break;
      }
      return best;
    };
    /* Skin weights come from the nearest torso vertices of the body itself, so a strap deforms exactly like the
       surface under it (clothing layers can carry noisy weights). */
    const anchors = [];
    for (let v = 0; v < NB; v++) if (torso.has(dom(v)) || ((dom(v) === 6 || dom(v) === 10) && Math.abs(P[v * 3]) < J6x * 0.9)) anchors.push(v);
    const weightsAt = pos => {
      const near = [[1e9, 0], [1e9, 0], [1e9, 0], [1e9, 0]];
      for (const v of anchors) {
        const d = (P[v * 3] - pos.x) ** 2 + (P[v * 3 + 1] - pos.y) ** 2 + (P[v * 3 + 2] - pos.z) ** 2;
        if (d < near[3][0]) { near[3] = [d, v]; near.sort((a, b) => a[0] - b[0]); }
      }
      const m = new Map();
      for (const [d, v] of near) for (let j = 0; j < 4; j++) {
        const b = A.si[v * 4 + j];
        m.set(b, (m.get(b) || 0) + A.sw[v * 4 + j] / (1e-4 + d));
      }
      return m;
    };
    const pack4 = (m, rigid) => {
      if (rigid > 0) { const o = new Map([...m].map(([b, w]) => [b, w * (1 - rigid)])); o.set(2, (o.get(2) || 0) + rigid); m = o; }
      const a = [...m].filter(e => e[1] > 0).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = a.reduce((n, e) => n + e[1], 0) || 1;
      return [[0, 1, 2, 3].map(i => a[i]?.[0] || 0), [0, 1, 2, 3].map(i => a[i] ? a[i][1] / sum : (i || a.length ? 0 : 1))];
    };
    /* the spine joint sits close to the skin of the back, so aim from the middle of the torso at each height */
    const centres = new Map(), centreZ = y => {
      const k = Math.round(y / 0.02);
      if (!centres.has(k)) {
        const o = k * 0.02, f = cast(V(0.02, o, J2z + 0.42), V(0, 0, -1), 0.7), b = cast(V(0.02, o, J2z - 0.42), V(0, 0, 1), 0.7);
        centres.set(k, f && b ? (f.point.z + b.point.z) / 2 : J2z + Y(0.025));
      }
      return centres.get(k);
    };
    const axisZ = J2z;
    /* point on the torso at angle `th` (0 = straight ahead, +90 deg = the +x side) and height y */
    const around = (th, y) => {
      const d = V(Math.sin(th), 0, Math.cos(th)), c = V(0, y, centreZ(y));
      const h = cast(c.clone().addScaledVector(d, 0.42), d.clone().negate(), 0.42);
      return { p: h ? h.point : c.addScaledVector(d, J6x * 0.7), dir: d };
    };
    const flat = (x, y, front) => {
      const c = centreZ(y), d = V(0, 0, front ? 1 : -1), h = cast(V(x, y, c + d.z * 0.42), d.clone().negate(), 0.5);
      return { p: h ? h.point : V(x, y, c + d.z * Y(0.06)), dir: d };
    };
    const pivotY = J6y - Y(0.045);
    /* over the shoulder: phi 0 = front of the chest, 90 deg = top, 180 deg = upper back */
    const over = (x, phi) => {
      const d = V(0, Math.sin(phi), Math.cos(phi)), piv = V(x, pivotY, centreZ(pivotY));
      const h = cast(piv.clone().addScaledVector(d, 0.2), d.clone().negate(), 0.2);
      return { p: h ? h.point : piv.addScaledVector(d, Y(0.05)), dir: d };
    };
    /* angle whose surface point sits at sideways distance x */
    const angleFor = (x, y) => { let lo = 0, hi = 1.45; for (let i = 0; i < 11; i++) { const mid = (lo + hi) / 2; if (Math.abs(around(mid, y).p.x) < x) lo = mid; else hi = mid; } return (lo + hi) / 2; };

    /* ---- measure this body's chest: apex, how far it projects and where its outer edge is ---- */
    const skinZ = (x, y) => zSurf(x, y, true, b => b <= 2 || b === 5 || b === 9) ?? J2z;
    let apexY = J6y - Y(0.14), apexX = J6x * 0.55, prom = -1;
    for (let y = J6y - Y(0.19); y <= J6y - Y(0.10); y += Y(0.005)) for (let x = J6x * 0.36; x <= J6x * 0.78; x += J6x * 0.06) {
      const p = skinZ(x, y) - skinZ(x, y - Y(0.062));
      if (p > prom) { prom = p; apexY = y; apexX = x; }
    }
    /* the point that sticks out furthest on that column is where a strap would catch */
    for (let y = apexY - Y(0.03), best = -9; y <= apexY + Y(0.045); y += Y(0.004)) { const z = skinZ(apexX, y); if (z > best) { best = z; apexY = y; } }
    /* only a female-leaning figure or a raised bust slider counts; lean ribs and pecs keep the straight route */
    const bustK = sstepF(0.030, 0.043, prom) * Math.max(1 - sstepF(0.50, 0.80, S.figure ?? 0.5), sstepF(0.2, 0.7, S.bust || 0));
    const rad = (th, y) => { const q = around(th, y).p; return Math.hypot(q.x, q.z - centreZ(y)); };
    /* outer edge of the bust, as an angle round the torso: bigger shapes push the route further round */
    const apexTh = angleFor(apexX, apexY), edgeTh = clamp(apexTh + 0.36 + prom * 2.2, 0.85, 1.20);
    /* Front of a strap. Flat chest: straight down. Projecting chest: one smooth curve, seen from the front,
       from the shoulder out round the side of the bust and down the ribs. */
    const shoulderTopY = J6y + Y(0.008);
    /* one limit for the whole run (narrowest ribcage below the bust), so the curve is never pinched part way */
    const ribs = Math.min(...[0, 0.025, 0.05, 0.075, 0.1].map(d => Math.abs(around(Math.PI / 2, apexY - Y(d)).p.x)));
    const outerX = Math.min(Math.abs(around(edgeTh, apexY).p.x), ribs * 0.97);
    const frontX = (y, path) => {
      const straight = lerp(path.xLow, path.xTop, cl01((y - path.yLow) / (pivotY - path.yLow)));
      if (bustK <= 0) return straight;
      const curve = y >= apexY ? lerp(path.xTop, outerX, sstepF(0, 1, (shoulderTopY - y) / (shoulderTopY - apexY)))
        : lerp(outerX, path.xEnd, sstepF(0, 1, (apexY - y) / Math.max(0.02, apexY - path.yLow)));
      return lerp(straight, Math.max(straight, curve), bustK);
    };
    /* x of the strap while it crosses the top of the shoulder */
    const overX = (phi, path) => Math.cos(phi) > 0 && bustK > 0 ? frontX(pivotY + Math.sin(phi) * Y(0.045), path) : path.xTop;
    const frontNodes = (sign, path, count) => {
      const nodes = [];
      for (let i = 1; i <= count; i++) {
        const y = lerp(pivotY, path.yLow, i / count), x = frontX(y, path);
        if (bustK <= 0) { nodes.push(around(sign * angleFor(x, y), y)); continue; }
        const n = flat(sign * Math.min(x, ribs * 0.97), y, true), radial = V(n.p.x, 0, n.p.z - centreZ(y)).normalize();
        n.dir = n.dir.add(radial).normalize(); nodes.push(n);
      }
      if (bustK > 0) { // ease the profile seen from the side, never sinking into the body
        const base = nodes.map(n => n.p.z), z = base.slice();
        for (let it = 0; it < 120; it++) for (let i = 1; i < z.length - 1; i++) z[i] = clamp((z[i - 1] + z[i + 1]) / 2, base[i], base[i] + 0.035);
        nodes.forEach((n, i) => n.p.z = z[i]);
      }
      return nodes;
    };
    /* height of the horizontal chest strap on a projecting chest: high, well clear of the bust */
    const highChestY = J6y - Y(0.052);
    /* horizontal strap joining the two front straps; returns its frames for hardware */
    const crossStrap = (lineA, lineB, y, width, clear, name, spec, stitch) => {
      const pick = line => line.reduce((a, f) => f.N.z > 0.35 && (a === null || Math.abs(f.p.y - y) < Math.abs(a.p.y - y)) ? f : a, null) || line[0];
      const a = pick(lineA), b = pick(lineB), M = 30, nodes = [];
      for (let i = 0; i <= M; i++) {
        const u = i / M, s = flat(lerp(a.p.x, b.p.x, u), lerp(a.p.y, b.p.y, u), true);
        const edge = 1 - sstepF(0, 0.14, Math.min(u, 1 - u)); s.p.z = lerp(s.p.z, (u < 0.5 ? a : b).p.z - clear, edge); nodes.push(s);
      }
      const z = nodes.map(n => n.p.z);
      for (let it = 0; it < 200; it++) for (let i = 1; i < M; i++) z[i] = Math.max(nodes[i].p.z, (z[i - 1] + z[i + 1]) / 2);
      nodes.forEach((n, i) => n.p.z = z[i]);
      return { a, b, at: ribbon(solve(nodes, clear), width, 0.0028, clear, name, spec, stitch) };
    };
    /* ---- ribbon ---- */
    /* nodes: {p, dir, free (0 = lies on the body, 1 = hangs to its mount), rigid (weight to the chest bone)} */
    const solve = (nodes, clear) => {
      // ease out sideways corners where one projection hands over to the next
      let xs = nodes.map(n => n.p.x);
      for (let it = 0; it < 14; it++) xs = xs.map((x, i) => i && i < xs.length - 1 ? x * 0.5 + (xs[i - 1] + xs[i + 1]) * 0.25 : x);
      nodes = nodes.map((n, i) => Object.assign({}, n, { p: V(xs[i], n.p.y, n.p.z) }));
      // face the ribbon along a smoothed version of the projection directions
      let nrmls = nodes.map(n => n.dir.clone());
      for (let it = 0; it < 12; it++) nrmls = nrmls.map((n, i) => n.clone().add(nrmls[Math.max(0, i - 1)]).add(nrmls[Math.min(nrmls.length - 1, i + 1)]).normalize());
      const base = nodes.map((n, i) => n.p.clone().addScaledVector(nrmls[i], clear * (1 - (n.free || 0))));
      const pts = base.map(p => p.clone());
      // pull taut: a strap bridges hollows but never sinks below its clearance
      for (let it = 0; it < 40; it++) for (let i = 1; i < pts.length - 1; i++) {
        const mid = pts[i - 1].clone().add(pts[i + 1]).multiplyScalar(0.5), d = mid.sub(base[i]).dot(nrmls[i]);
        if (!nodes[i].free) pts[i].copy(base[i]).addScaledVector(nrmls[i], clamp(d, 0, Y(0.012)));
      }
      const tan = pts.map((p, i) => pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize());
      /* width direction. Left unnormalised so a step (strap climbing a plate edge, where it is undefined)
         counts for nothing and takes its neighbours' direction instead of twisting into a spike */
      let across = tan.map((T, i) => V().crossVectors(T, nrmls[i]));
      for (let i = 1; i < across.length; i++) if (across[i].dot(across[i - 1]) < 0) across[i].negate();
      for (let it = 0; it < 10; it++) across = across.map((b, i) => b.clone().add(across[Math.max(0, i - 1)]).add(across[Math.min(across.length - 1, i + 1)]).multiplyScalar(1 / 3));
      return pts.map((p, i) => {
        const T = tan[i], B = across[i].clone().addScaledVector(T, -across[i].dot(T)).normalize();
        const N = V().crossVectors(B, T).normalize(); if (N.dot(nrmls[i]) < 0) N.negate();
        return { p, T, B, N, free: nodes[i].free || 0, rigid: nodes[i].rigid || 0 };
      });
    };
    const emit = (name, pos, si, sw, ix, spec) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
      g.setIndex(ix); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
      parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', fab: 'webbing', double: true }, spec));
    };
    /* sweep the bevelled cross-section; the underside is conformed column by column to the surface */
    const ribbon = (frames, width, thick, clear, name, spec, stitch) => {
      const cols = [-0.5, -0.25, 0, 0.25, 0.5], n = frames.length;
      const lift = frames.map(f => cols.map(c => {
        if (f.free >= 1) return { l: 0, hit: null };
        const q = f.p.clone().addScaledVector(f.B, c * width), h = cast(q.clone().addScaledVector(f.N, 0.035), f.N.clone().negate(), 0.07);
        const l = h ? h.point.clone().sub(q).dot(f.N) + clear : 0;
        return { l: clamp(l, -0.010, 0.012) * (1 - f.free), hit: h };
      }));
      for (let it = 0; it < 4; it++) for (let c = 0; c < cols.length; c++) {
        const old = lift.map(r => r[c].l);
        for (let i = 1; i < n - 1; i++) lift[i][c].l = Math.max(old[i], (old[i - 1] + old[i + 1]) / 2);
      }
      const bev = Math.min(thick * 0.55, width * 0.12) / width;
      // [column position across the width, height above the underside], grouped by hard-edged face
      const faces = [
        cols.map(c => [c, 0]).reverse(),
        [[-0.5, 0], [-0.5, thick * 0.5]], [[-0.5, thick * 0.5], [-0.5 + bev, thick]],
        [[-0.5 + bev, thick], [-0.25, thick], [0, thick], [0.25, thick], [0.5 - bev, thick]],
        [[0.5 - bev, thick], [0.5, thick * 0.5]], [[0.5, thick * 0.5], [0.5, 0]]
      ];
      const liftAt = (i, c) => { const t = clamp((c + 0.5) * 4, 0, 4), a = Math.min(3, Math.floor(t)); return lerp(lift[i][a].l, lift[i][a + 1].l, t - a); };
      const skin = frames.map((f, i) => cols.map((c, k) => pack4(weightsAt(f.p.clone().addScaledVector(f.B, c * width)), f.rigid)));
      const point = (i, c, h) => { const f = frames[i]; return f.p.clone().addScaledVector(f.B, c * width).addScaledVector(f.N, liftAt(i, c) + h); };
      const pos = [], si = [], sw = [], ix = [];
      const push = (i, c, h) => { const q = point(i, c, h), s = skin[i][Math.round((c + 0.5) * 4)]; pos.push(q.x, q.y, q.z); si.push(...s[0]); sw.push(...s[1]); return pos.length / 3 - 1; };
      for (const face of faces) {
        const rows = frames.map((f, i) => face.map(([c, h]) => push(i, c, h)));
        for (let i = 0; i < n - 1; i++) for (let k = 0; k < face.length - 1; k++) ix.push(rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]);
      }
      for (const i of [0, n - 1]) {
        const loop = [[-0.5, 0], [0, 0], [0.5, 0], [0.5, thick * 0.5], [0.5 - bev, thick], [0, thick], [-0.5 + bev, thick], [-0.5, thick * 0.5]].map(([c, h]) => push(i, c, h));
        for (let k = 1; k < loop.length - 1; k++) ix.push(loop[0], loop[k], loop[k + 1]);
      }
      emit(name, pos, si, sw, ix, spec);
      if (stitch) for (const c of [-0.31, 0.31]) {
        const p2 = [], s2 = [], w2 = [], i2 = [];
        frames.forEach((f, i) => { for (const e of [-0.025, 0.025]) { const q = point(i, c + e, thick + 0.0007), s = skin[i][Math.round((c + 0.5) * 4)]; p2.push(q.x, q.y, q.z); s2.push(...s[0]); w2.push(...s[1]); } });
        for (let i = 0; i < n - 1; i++) i2.push(i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2);
        emit(stitch.name, p2, s2, w2, i2, stitch.spec);
      }
      /* where hardware sits: the frame, raised to the top face of the strap */
      return frames.map((f, i) => ({ p: point(i, 0, thick), B: f.B, T: f.T, N: f.N, skin: skin[i][2] }));
    };
    /* ---- hardware, built in local space (x across the strap, y along it, z outward) ---- */
    const box = (w, h, d, x = 0, y = 0, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
    const hardware = (at, geos, name, spec) => {
      const m = new THREE.Matrix4().makeBasis(V().crossVectors(at.T, at.N).normalize(), at.T.clone(), at.N.clone()).setPosition(at.p);
      for (const g0 of geos) {
        g0.applyMatrix4(m);
        const g = g0.index ? g0.toNonIndexed() : g0, p = g.attributes.position, pos = Array.from(p.array), si = [], sw = [];
        for (let i = 0; i < p.count; i++) { si.push(...at.skin[0]); sw.push(...at.skin[1]); }
        emit(name, pos, si, sw, Array.from({ length: p.count }, (_, i) => i), Object.assign({ kind: 'hard', fab: 'none' }, spec));
      }
    };
    /* ladder-lock adjustment slider */
    const slider = (w) => [box(w * 1.22, 0.0042, 0.0045, 0, 0.0085, 0.0022), box(w * 1.22, 0.0042, 0.0045, 0, -0.0085, 0.0022), box(w * 1.06, 0.0028, 0.003, 0, 0, 0.0016),
      box(0.0042, 0.0212, 0.0045, w * 0.59, 0, 0.0022), box(0.0042, 0.0212, 0.0045, -w * 0.59, 0, 0.0022)];
    const dRing = (w) => { const r = w * 0.3, arc = new THREE.TorusGeometry(r, 0.0019, 6, 14, Math.PI); arc.rotateZ(Math.PI); arc.translate(0, -0.004, 0.0035); return [arc, box(r * 2 + 0.004, 0.0038, 0.0038, 0, -0.004, 0.0035), box(r * 1.5, 0.012, 0.0022, 0, 0.002, 0.0012)]; };
    return { V, around, flat, over, angleFor, frontX, overX, frontNodes, crossStrap, highChestY, solve, ribbon, hardware, box, slider, dRing, pivotY, apexY, bustK, prom, axisZ };
  };
  /* ---- shared pieces for gear that carries firearms and ammunition ---- */
  const gunK = clamp(Number(S.gunScale) || 1, .6, 1.4);
  /* outline [a, b] pushed to a thickness; a and b are the flat directions */
  const slabG = (pts, depth, bevel = .002) => { const sh = new THREE.Shape(); pts.forEach(([a, b], i) => i ? sh.lineTo(a, b) : sh.moveTo(a, b)); sh.closePath(); const bv = Math.min(bevel, depth * .45), g = new THREE.ExtrudeGeometry(sh, { depth: depth - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv * .8, bevelOffset: -bv * .8, bevelSegments: 2, curveSegments: 4 }); g.translate(0, 0, -depth / 2 + bv); return g; };
  const roundedPts = (w, h, r) => { const out = []; for (const [cx, cy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i <= 3; i++) { const a = (a0 + i / 3) * Math.PI / 2; out.push([cx * (w / 2 - r) + Math.cos(a) * r, cy * (h / 2 - r) + Math.sin(a) * r]); } return out; };
  /* a block that is flat in x and y and points out along z */
  const blockG = (w, h, d, x = 0, y = 0, z = 0, r = .006) => { const g = slabG(roundedPts(w, h, Math.min(r, w * .45, h * .45)), d, Math.min(.0035, d * .3)); g.translate(x, y, z); return g; };
  const rodG = (r, h, x = 0, y = 0, z = 0, r2 = r, seg = 12) => { const g = new THREE.CylinderGeometry(r2, r, h, seg); g.translate(x, y, z); return g; };
  const hardDark = { kind: 'hard', c: '#1d1f22' }, brassSpec = { kind: 'metal', c: '#b08a3c' }, shellRed = { kind: 'hard', c: '#8d2018' };
  /* remembers where a firearm rests: three corners ride along with the gear and are read back at the end */
  const mountMark = (name, m, bone) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, .01, 0, 0, 0, .01, 0, 0, 0, .01], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.applyMatrix4(m); rigidB(g, name, { mount: bone }, bone); };
  const mounts = res.mounts = {};

  /* ---- holsters shaped around the pistol ---- */
  for (const id of ['slimHolster', 'thighHolster', 'shoulderHolster', 'ankleHolster']) {
    if (!S[id] || S[id] === 'none') continue;
    const sign = S[id] === 'left' ? 1 : -1, tj = sign > 0 ? 13 : 16, sj = tj + 1, fj = tj + 2;
    const spec = { kind: 'cloth', ck: id + 'Color', fab: 'none', tex: false, finish: 'satin', double: true }, strapSpec = { kind: 'cloth', ck: id + 'Color', fab: 'webbing', double: true, sh: .82 }, shade = { kind: 'cloth', ck: id + 'Color', fab: 'none', tex: false, sh: .55, double: true };
    const shinSet = b => b === sj || b === fj, ankle = id === 'ankleHolster', rig = id === 'shoulderHolster', hip = id === 'slimHolster';
    const bone = hip ? 0 : ankle ? sj : rig ? 2 : tj, size = gunK * (ankle ? .70 : 1);
    /* gun directions: muzzle down, sights to the front (to the back under the arm, so the grip faces forward) */
    const basis = new THREE.Matrix4().makeBasis(new THREE.Vector3(rig ? -1 : 1, 0, 0), new THREE.Vector3(0, 0, rig ? -1 : 1), new THREE.Vector3(0, -1, 0));
    const inner = (rig ? 1 : -1) * sign; // which side of the gun faces the body
    const build = (pos, tilt, cant) => {
      const m = new THREE.Matrix4().makeTranslation(pos[0], pos[1], pos[2]).multiply(new THREE.Matrix4().makeRotationZ(tilt)).multiply(new THREE.Matrix4().makeRotationX(cant)).multiply(basis).scale(new THREE.Vector3(size, size, size));
      /* side outlines are drawn as [along the barrel, up], then turned into gun space */
      const side = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
      const put = (g, name, sp, x = 0, turned = true) => { if (turned) g.applyMatrix4(side); g.translate(x, 0, 0); g.applyMatrix4(m); rigidB(g, name, sp, bone); };
      const shell = [[-.022, .0755], [.146, .0755], [.155, .069], [.157, .030], [.150, .0215], [.092, .0205], [.084, .012], [.080, -.0085], [.030, -.0095], [.024, .010], [.016, .031], [-.022, .038]];
      put(slabG(shell, .0375, .005), id, spec);
      put(slabG([[-.019, .0735], [-.0235, .0735], [-.0235, .040], [-.019, .040]], .030, .001), id + 'Mouth', shade);
      put(slabG([[-.010, .074], [.140, .074], [.140, .0795], [-.004, .0795]], .012, .002), id, spec);
      for (const s of [-1, 1]) {
        put(slabG([[-.020, .078], [-.011, .078], [-.011, .0365], [-.020, .0385]], .0035, .001), id, spec, s * .0190);
        put(slabG([[.030, .053], [.128, .053], [.134, .048], [.128, .043], [.030, .043], [.024, .048]], .0022, .0008), id, { ...spec, sh: .86 }, s * .0188);
        for (const [z, y] of [[.036, -.0025], [.072, -.0025], [.098, .027], [.142, .028]]) { const g = new THREE.CylinderGeometry(.0034, .0034, .0024, 10); g.rotateZ(Math.PI / 2); g.translate(0, y, z); put(g, id + 'Rivet', { kind: 'metal', c: '#6f757a' }, s * .0193, false); }
      }
      // retention strap over the back of the slide, with a snap
      { const path = [[.0200, .016], [.0204, -.012], [.0190, -.040], [.0125, -.0515], [0, -.0535], [-.0125, -.0515], [-.0190, -.040], [-.0204, -.012], [-.0200, .016]], rows = [[.0505, 0], [.0505, .0022], [.0645, .0022], [.0645, 0]].map(([y, o]) => path.map(([x, z]) => { const l = Math.hypot(x, (z < 0 ? z : 0) * .4) || 1; return [x * (1 + o / l), y, z - (z < -.03 ? o : 0)]; }));
        put(loftG([...rows, rows[0]], false), id + 'Strap', strapSpec, 0, false);
        const g = new THREE.CylinderGeometry(.0052, .0056, .0028, 14); g.rotateZ(Math.PI / 2); g.translate(0, .0575, .006); put(g, id + 'Rivet', { kind: 'metal', c: '#8b9196' }, -inner * .0222, false); }
      if (hip) { // backing plate and two loops that wrap the belt
        put(slabG([[-.012, -.012], [-.012, .086], [.044, .086], [.052, .076], [.052, -.002], [.044, -.012]], .0045, .001), id, spec, inner * .0205);
        for (const y of [-.006, .080]) put(slabG([[-.018, y - .008], [-.018, y + .008], [.056, y + .008], [.056, y - .008]], .0040, .001), id, spec, inner * .0125);
      }
      mountMark(id + 'Mount', m, bone);
      return m;
    };
    /* outline of this leg (with its trousers) at a height, pulled taut like a strap */
    const legWorn = [], legRings = new Map(), legCaster = new SliceRaycaster();
    const legAxis = y => { const p = y > J[sj].y ? tj : sj, f = clamp((J[p].y - y) / Math.max(.001, J[p].y - J[p + 1].y), 0, 1); return [lerp(J[p].x, J[p + 1].x, f), lerp(J[p].z, J[p + 1].z, f)]; };
    const legRing = y => { const key = Math.round(y * 500); if (legRings.has(key)) return legRings.get(key);
      if (!legWorn.length) for (const p of [res.parts[0], ...parts.filter(p => /^(Bottom(B|KneePanel|Hem)?|wrapBottom|sock[LR])$/.test(p.name))]) { const pos = p.geo.attributes.position, ix = p.geo.index, keep = []; for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (v.every(q => pos.getX(q) * sign > Y(.004) && Math.abs(pos.getX(q)) < Y(.16) && pos.getY(q) < waist)) keep.push(...v); } const o = new THREE.BufferGeometry(); o.setAttribute('position', pos); o.setIndex(keep); legWorn.push(new THREE.Mesh(o, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))); }
      const [cx, cz] = legAxis(y), N = 48, r = tautRing(Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI, dx = Math.sin(a), dz = Math.cos(a); legCaster.set(new THREE.Vector3(cx + dx * H * .3, y, cz + dz * H * .3), new THREE.Vector3(-dx, 0, -dz)); const hit = legCaster.intersectObjects(legWorn, false)[0]; return hit && hit.distance < H * .3 ? H * .3 - hit.distance : 0; })), out = { cx, cz, r, N }; legRings.set(key, out); return out; };
    const ringAt = (yy, off, a) => { const g = legRing(yy), u = ((a / (2 * Math.PI)) % 1 + 1) % 1 * g.N, i = Math.floor(u) % g.N, r = lerp(g.r[i], g.r[(i + 1) % g.N], u - Math.floor(u)) + off; return [g.cx + Math.sin(a) * r, yy, g.cz + Math.cos(a) * r]; };
    const band = (fy, bh) => {
      addSheet([[.5, .0026], [.5, .0046], [-.5, .0046], [-.5, .0026], [.5, .0026]].map(([d, o]) => Array.from({ length: 48 }, (_, i) => ringAt(fy + bh * d, Y(o), 2 * Math.PI * i / 48))), true, id + 'Strap', strapSpec);
      const a = sign * .55, p = ringAt(fy, Y(.0054), a), g = blockG(Y(.017), bh * 1.25, Y(.005)); g.rotateY(a); g.translate(...p); addSkinned(g, id + 'Buckle', { kind: 'hard', fab: 'none', c: '#24272b' });
    };    /* how far out the gun must sit so the holster clears the hip or leg along its whole length */
    const rest = (yTop, z, set, clear, turn) => { const pts = []; for (let i = 0; i <= 8; i++) { const gz = lerp(-.02, .15, i / 8) * size, y = yTop - gz; if (y < J[fj].y) continue; const e = hip ? xSurf(sign, y, z, set) : Math.max(...[-.5, -.25, 0, .25, .5].map(d => Math.abs(ringAt(y, 0, sign * (Math.PI / 2 + d))[0]))); if (e) pts.push([gz, e + (hip ? bottomAtY(y, sign) : 0) + clear]); }
      if (!pts.length) return [Y(.11), 0];
      let best = null; for (let a = turn ? -.30 : 0; a <= (turn ? .34 : 0) + 1e-6; a += .02) { const x = Math.max(...pts.map(([gz, e]) => e - Math.tan(a) * gz)), gap = pts.reduce((s, [gz, e]) => s + x + Math.tan(a) * gz - e, 0); if (!best || gap < best[2]) best = [x, a, gap]; } return best; };
    if (hip) {
      const mid = (skirtBeltY !== null ? skirtBeltY : waist) + Y(S.beltHeight || 0) - Y(.0085), y = mid + .020 * size, z = J[tj].z - Y(.004), [x, a] = rest(y, z + Y(.02), lowerSet, .0175 * size + Y(.0100), true);
      build([sign * (x + .0055 * size), y, z - .030 * size], sign * Math.max(0, a), .10);
    } else if (id === 'thighHolster') {
      const y = Math.min(lerp(J[tj].y, J[sj].y, .40) + .055 * size, crotchY - Y(.016)), z = J[tj].z - Y(.004), [x, a] = rest(y, z, thighSet, .0215 * size + Y(.0095), true);
      // padded leg panel between the holster and the leg
      { const yMid = y - .052 * size, rows = [], N = 14, M = 12; for (let j = 0; j <= N; j++) { const v = j / N * 2 - 1, yy = yMid - v * Y(.054), half = .66 + .20 * Math.sqrt(Math.max(0, 1 - v * v)), t = Y(.0042) * Math.min(1, (1 - Math.abs(v)) * 9 + .12), row = [];
          for (let i = 0; i <= M; i++) row.push(ringAt(yy, Y(.0052) + t * Math.min(1, Math.min(i, M - i) * .6 + .25), sign * (Math.PI / 2) + (i / M * 2 - 1) * half)); for (let i = M; i >= 0; i--) row.push(ringAt(yy, Y(.0044), sign * (Math.PI / 2) + (i / M * 2 - 1) * half)); rows.push(row); }
        addSheet(rows, true, id, spec); }
      build([sign * x, y, z - .030 * size], sign * a, .04);
      for (const dy of [.004, -.088]) band(y + dy * size, Y(.014));
      // hanger strap up to the belt
      { const rows = [], y0 = y - .012, y1 = waist - Y(.004), w = Y(.011); for (let i = 0; i <= 12; i++) { const yy = lerp(y0, y1, i / 12), e = (xSurf(sign, yy, z, lowerSet) ?? Math.abs(J[tj].x) + Y(.05)) + bottomAtY(yy, sign); rows.push([e + Y(.0085), yy]); }
        for (let it = 0; it < 12; it++) for (let i = 1; i < rows.length - 1; i++) rows[i][0] = Math.max(rows[i][0], (rows[i - 1][0] + rows[i + 1][0]) / 2);
        addSheet(rows.map(([e, yy]) => [[sign * (e + .002), yy, z - w], [sign * (e + .002), yy, z + w], [sign * e, yy, z + w], [sign * e, yy, z - w]]), true, id + 'Strap', strapSpec);
        const top = rows[rows.length - 1], g = blockG(w * 2.5, Y(.014), Y(.006)); g.rotateY(sign * Math.PI / 2); g.translate(sign * (top[0] + .002), top[1] - Y(.004), z); addSkinned(g, id + 'Buckle', { kind: 'hard', fab: 'none', c: '#24272b' }); }
    } else if (ankle) {
      const y = lerp(J[sj].y, J[fj].y, .50) + .05 * size, z = lerp(J[sj].z, J[fj].z, .5), [x, a] = rest(y, z, shinSet, .0205 * size + Y(.006), true);
      build([sign * x, y, z - .028 * size], sign * a, 0);
      for (const dy of [-.004, -.098]) band(y + dy * size, Y(.013));
    } else {
      // Vertical shoulder rig under the arm, with a harness strap over the shoulder.
      const lay = [res.parts[0], ...parts.filter(p => /^(TopB?|TopRib|Hood|HoodieCollar|HoodieWaistband|VestBack|VestShoulders|ArmorCollar|Belt)$/.test(p.name))];
      const rc = new SliceRaycaster(), mt = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), ms = lay.map(p => new THREE.Mesh(p.geo, mt));
      const hitP = (o, dir) => { rc.set(o, dir); return rc.intersectObjects(ms, false)[0]?.point; };
      const zAt = (x, yy, front) => hitP(new THREE.Vector3(x, yy, (front ? 2 : -2) * H), new THREE.Vector3(0, 0, front ? -1 : 1))?.z;
      const topY = (x, z) => { rc.set(new THREE.Vector3(x, 2 * H, z), new THREE.Vector3(0, -1, 0)); return rc.intersectObjects(ms, false).find(q => q.point.y < Math.min(J6y + Y(0.11), B.headBot - Y(0.03)) && q.point.y > J6y - Y(0.065))?.point.y ?? J6y; };
      const y = J6y - Y(.118), zc = J2z + Y(.008), xAt = yy => Math.abs(hitP(new THREE.Vector3(sign * 2 * H, yy, zc), new THREE.Vector3(-sign, 0, 0))?.x ?? J6x * .8);
      const sx = Math.max(...[0, .04, .08, .12, .15].map(d => xAt(y - d * size)));
      build([sign * (sx + .0215 * size), y, zc + .030 * size], 0, -.12);
      mt.dispose();
      // a loop round each shoulder, joined across the back
      const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf|Glove|Belt)/i), w = Y(.0175), lines = {};
      for (const s of [sign, -sign]) { const nodes = [], xs = J6x * .58, th0 = Math.min(.62, K.angleFor(xs, K.pivotY - Y(.02))), yLow = y - (s === sign ? .010 : .030), run = back => Array.from({ length: 18 }, (_, i) => { const u = i / 17, th = lerp(1.52, th0, sstepF(0, 1, u)); return K.around(s * (back ? Math.PI - th : th), lerp(yLow, K.pivotY, u)); });
        nodes.push(...run(false)); for (let i = 1; i < 14; i++) nodes.push(K.over(s * xs, Math.PI * i / 14)); nodes.push(...run(true).reverse());
        lines[s] = K.ribbon(K.solve(nodes, Y(.0035)), w, Y(.0026), Y(.0035), id + 'Strap', { ck: id + 'Color', fab: 'leather', sh: .82 });
        K.hardware(lines[s][8], K.slider(w), id + 'Buckle', { kind: 'metal', c: '#8b9196' }); }
      { const pick = l => l.slice(28).reduce((a, f) => Math.abs(f.p.y - (J6y - Y(.075))) < Math.abs(a.p.y - (J6y - Y(.075))) ? f : a), a = pick(lines[1]).p, b = pick(lines[-1]).p, nodes = []; for (let i = 0; i <= 16; i++) nodes.push(K.flat(lerp(a.x, b.x, i / 16), lerp(a.y, b.y, i / 16), false)); K.ribbon(K.solve(nodes, Y(.0030)), w, Y(.0026), Y(.0030), id + 'Strap', { ck: id + 'Color', fab: 'leather', sh: .82 }); }
    }
  }
  if (S.overalls) { /* overalls: a bib over the shirt, a low back panel and two crossed straps with buckles */
    const o = (T ? T.o : 0) + .0042, bibTop = J6y - Y(.088), look = { pk: 'bottomPattern', ck2: 'bottomColor2', fk: 'bottomFabric' };
    shellF('OverallBib', 'bottomColor', v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1], nz = nrm[v * 3 + 2]; if (!torsoBone(b)) return OUT;
      const front = nz > .12 ? Math.min(Y(.074) - x, bibTop - y, y - (waist - Y(.03))) : OUT, back = nz < -.12 ? Math.min(Y(.086) - x, waist + Y(.058) - y, y - (waist - Y(.03))) : OUT; return Math.max(front, back); }, o, { ...look, fab: 'denim' });
    stripOn(/^OverallBib$/, 'OverallBibPocket', [p => Y(.034) - Math.abs(p[0]), p => p[1] - (bibTop - Y(.072)), p => bibTop - Y(.014) - p[1], p => p[2] - J[0].z], Y(.0018), { ck: 'bottomColor', ...look, fab: 'denim', sh: .9 });
    const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf)/), width = Y(0.022), clear = 0.0058, N = 28;
    for (const sign of [-1, 1]) { const path = { xTop: J6x * 0.58, xLow: Y(.060), yLow: bibTop + Y(.004), xEnd: J6x * 0.60 }, nodes = [...K.frontNodes(sign, path, N).reverse()];
      for (let i = 0; i <= 18; i++) { const phi = Math.PI * i / 18; nodes.push(K.over(sign * K.overX(phi, path), phi)); }
      for (let i = 1; i <= N; i++) { const u = i / N, n = K.flat(lerp(sign * path.xTop, -sign * Y(.070), u), lerp(K.pivotY, waist + Y(.054), u), false); n.p.z -= (sign > 0 ? .004 : 0) * sstepF(0, .3, u); nodes.push(n); }
      const at = K.ribbon(K.solve(nodes, clear), width, 0.0030, clear, 'OverallStrap', { ck: 'bottomColor', ...look, fab: 'denim' }, { name: 'OverallStrapStitch', spec: { ck: 'trimColor', fab: 'plain' } });
      K.hardware(at[2], [K.box(width * 1.25, 0.030, 0.006, 0, 0, 0.002), K.box(width * 0.70, 0.009, 0.008, 0, 0.006, 0.003)], 'OverallBuckle', { kind: 'metal', c: '#b9a873' }); }
  }
  if (S.radioStrap === 'on') { /* radio strap: leather sash over the right shoulder, radio at the left hip, speaker mic on the chest */
    const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf|suspenders|OverallStrap)/), width = Y(.026), clear = .0068, N = 26, sx = -1, xTop = J6x * .56, xEnd = J6x * .70, yEnd = waist + Y(.030), nodes = [];
    for (let i = N; i >= 1; i--) { const u = i / N; nodes.push(K.flat(lerp(sx * xTop, xEnd, u), lerp(K.pivotY, yEnd, u), true)); }
    for (let i = 0; i <= 18; i++) nodes.push(K.over(sx * xTop, Math.PI * i / 18));
    for (let i = 1; i <= N; i++) { const u = i / N; nodes.push(K.flat(lerp(sx * xTop, xEnd, u), lerp(K.pivotY, yEnd, u), false)); }
    const at = K.ribbon(K.solve(nodes, clear), width, .0032, clear, 'RadioStrap', { ck: 'radioStrapColor', fab: 'leather' }, { name: 'RadioStrapStitch', spec: { ck: 'radioStrapColor', fab: 'plain', sh: .7 } });
    K.hardware(at[1], [K.box(Y(.048), .088, .030, 0, -.040, .018)], 'Radio', { kind: 'hard', c: '#1f2226' });
    K.hardware(at[1], [K.box(Y(.006), .050, .006, 0, .020, .022), K.box(Y(.030), .030, .004, 0, -.030, .034)], 'RadioAntenna', { kind: 'hard', c: '#2d3136' });
    K.hardware(at[Math.round(N * .78)], [K.box(Y(.026), .036, .014, 0, 0, .010)], 'RadioMic', { kind: 'hard', c: '#1f2226' });
  }
  if (S.suspenders !== 'none') {
    const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf)/);
    const width = Y(0.020), thick = 0.0028, clear = 0.0055, yLow = waist - Y(0.004), N = 30;
    const lines = {};
    for (const sign of [-1, 1]) {
      const backSign = S.suspenders === 'crossed' ? -sign : sign, xTop = J6x * 0.60, xLow = J6x * 0.50, nodes = [];
      const extra = S.suspenders === 'crossed' && sign > 0 ? 0.0045 : 0;
      const path = { xTop, xLow, yLow, xEnd: J6x * 0.62 };
      nodes.push(...K.frontNodes(sign, path, N).reverse());
      for (let i = 0; i <= 18; i++) { const phi = Math.PI * i / 18; nodes.push(K.over(sign * K.overX(phi, path), phi)); }
      for (let i = 1; i <= N; i++) {
        const u = i / N, n = K.flat(lerp(sign * xTop, backSign * J6x * 0.46, u), lerp(K.pivotY, yLow, u), false);
        n.p.z -= extra * sstepF(0, 0.3, u); nodes.push(n);
      }
      const at = K.ribbon(K.solve(nodes, clear), width, thick, clear, 'suspenders', { ck: 'suspendersColor' }, { name: 'suspendersStitch', spec: { ck: 'trimColor', fab: 'plain' } });
      const clip = () => [K.box(width * 1.15, 0.024, 0.006, 0, 0, 0.002), K.box(width * 0.8, 0.007, 0.008, 0, 0.007, 0.003), K.box(width * 1.3, 0.005, 0.007, 0, -0.011, 0.002)];
      lines[sign] = at.slice(0, N + 10);
      K.hardware(at[Math.round(N * 0.28)], K.slider(width), 'suspendersSlider', { kind: 'metal', c: '#aeb4b8' });
      K.hardware(at[1], clip(), 'suspendersClip', { kind: 'metal', c: '#aeb4b8' });
      const end = at[at.length - 2]; K.hardware({ ...end, T: end.T.clone().negate() }, clip(), 'suspendersClip', { kind: 'metal', c: '#aeb4b8' });
    }
    if (K.bustK > 0.5) K.crossStrap(lines[-1], lines[1], K.highChestY, width, clear, 'suspenders', { ck: 'suspendersColor' }, { name: 'suspendersStitch', spec: { ck: 'trimColor', fab: 'plain' } });
  }
  /* ---- shoes ---- */
  /* ---- clothing details: top zipper / pockets, bottom pockets / zippers / side stripes ---- */
  if (T && outerTop) {
    const panels=partMeshes(/^(TopB?|TopTail)$/);
    const ray=new SliceRaycaster(), origin=new THREE.Vector3(0,0,H), direction=new THREE.Vector3(0,0,-1);
    const surface=(x,y)=>{origin.set(x,y,H);ray.set(origin,direction);const hit=ray.intersectObjects(panels,false)[0];return hit&&hit.point.z>=J2z?hit.point.z:null;};
    const hem=tailHem?Y(tailHem):Y(T.hem), top=J3y-Y(.026), gap=y=>opening==='open'?Y(.028+.023*cl01((y-hem)/Math.max(.01,J3y-hem))):opening==='partial'?Y(.045)*cl01((y-Y(.65))/Math.max(.01,J3y-Y(.65))):0;
    const line=(xfn,y0,y1)=>{const pts=[];for(let y=y0;y>y1;y-=Y(.009)){const x=xfn(y),z=surface(x,y);if(z!==null)pts.push([x,y,z+Y(.003)]);}return pts;};
    if(closure==='zip') for(const side of [-1,1]){
      const pts=line(y=>side*(gap(y)+Y(.0038)),top,S.topClosure==='auto'&&S.topZip==='half'&&opening==='closed'?Math.max(hem+Y(.007),top-Y(.13)):hem+Y(.007));
      if(pts.length>2){addSkinned(tubeG(pts,Y(.0017),false),'OuterZipTape',trimSpec('zipColor')); const pull=new THREE.BoxGeometry(Y(.008),Y(.018),Y(.006));pull.translate(...pts[Math.floor(pts.length*(opening==='partial'?.43:opening==='open'?.9:0))]);addSkinned(pull,'OuterZipPull',trimSpec('zipColor'));}
    }
    if(closure==='buttons'||closure==='snaps') for(let y=S.top==='suit'?waist+Y(.080):top-Y(.025);y>(S.top==='polo'?Math.max(hem+Y(.022),top-Y(.11)):S.top==='suit'?waist+Y(.020):hem+Y(.022));y-=Y(S.top==='polo'?.034:S.top==='suit'?.050:.045)){
      const x=gap(y)+Y(.008),z=surface(x,y);if(z===null)continue;
      const bt=new THREE.CylinderGeometry(Y(closure==='snaps'?.0045:.006),Y(closure==='snaps'?.0045:.006),Y(.0025),12);bt.rotateX(Math.PI/2);bt.translate(x,y,z+Y(.004));addSkinned(bt,'OuterFastener',trimSpec('zipColor'));
    }
    if(S.top==='turnout'&&opening==='closed'&&closure!=='none'){
      patchOn((u,v)=>{const x=Y(.018)*(u-.5),y=hem+Y(.009)+v*(top-hem-Y(.009)),z=surface(x,y);return z===null?null:[x,y,z+Y(.006)]},4,18,'TurnoutStormFlap',{ck:'topColor',fab:'plain',sh:.84},'trimColor',[0,0,1]);
for(let y=top-Y(.035);y>hem+Y(.03);y-=Y(.068)){const z=surface(Y(.0085),y);if(z===null)continue;const g=new THREE.BoxGeometry(Y(.013),Y(.006),Y(.004));g.translate(Y(.0085),y,z+Y(.0095));addSkinned(g,'OuterClasp',{kind:'hard',c:'#2a2c2e',tex:false});}
    }
    const autoPk=S.topOuterPocket==='auto'||!S.topOuterPocket, pk=autoPk?(S.top==='turnout'?'lower':S.topPocket!=='none'?S.topPocket:'chest'):S.topOuterPocket;
    const sp={ck:S.topPocketTint?'topPocketColor':'topColor',fk:'topFabric',sh:.92}, px=clamp(Number(S.topPocketX)||0,-.025,.025)*H,py=clamp(Number(S.topPocketY)||0,-.06,.06)*H;
    const w=Y(.047)*clamp(Number(S.topPocketWidth)||1,.65,1.35),h=Y(.048)*clamp(Number(S.topPocketHeight)||1,.65,1.4);
    const pockets=(cy,label)=>{for(const side of S.topPocketSide==='left'?[-1]:S.topPocketSide==='right'?[1]:[-1,1]){
      const lower=label==='OuterLowerPocket',big=lower&&S.top==='turnout',cx=side*(Y(big?.064:lower?.057:.068)+px), yy=clamp(cy+py,hem+(big?Y(.068):h)*.6,top-h*.6);
      let pw=big?Y(.078):w,ph=big?Y(.068):h;
      // Fit the footprint to the actual panel on narrow body morphs or open fronts.
      for(let pass=0;pass<6;pass++){let ok=true;for(const u of [-.5,0,.5])for(const v of [-.5,0,.5])if(surface(cx+u*pw,yy+v*ph)===null)ok=false;if(ok)break;pw*=.86;ph*=.91;}
      const patch=(u,v,extra=0)=>{const x=cx+(u-.5)*pw,y=yy+(v-.5)*ph,z=surface(x,y);return z===null?null:[x,y,z+Y(.004)+extra]};
      patchOn((u,v)=>patch(u,v,S.topPocketStyle==='cargo'||big?Y(big?.006:.004)*Math.sin(Math.PI*u)*Math.sin(Math.PI*v):0),6,6,label,sp,'trimColor',[0,0,1]);
      if(S.topPocketStyle==='flap'||S.topPocketStyle==='cargo'||big)patchOn((u,v)=>patch(u,.75+v*.25,Y(.003)),6,3,label+'Flap',{...sp,sh:.76},'trimColor',[0,0,1]);
      if(S.topPocketStyle==='zip'){const a=patch(.12,.86,Y(.003)),b=patch(.88,.86,Y(.003));if(a&&b)addSkinned(tubeG([a,b],Y(.0018),false),label+'Zip',trimSpec('zipColor'));}
    }};
    if(['chest','four'].includes(pk))pockets(Y(.70),'OuterChestPocket');
    if(['lower','four','kangaroo'].includes(pk))pockets(hem+Y(S.top==='turnout'?.083:.067),'OuterLowerPocket');
if(S.top==='turnout'&&autoPk){const cx=Y(.064),cy=Y(.713),pw=Y(.032),ph=Y(.058),rp=(u,v,e=0)=>{const x=cx+(u-.5)*pw,y=cy+(v-.5)*ph,z=surface(x,y);return z===null?null:[x,y,z+Y(.004)+e];};
  if(rp(0,0)&&rp(1,1)&&rp(0,1)&&rp(1,0)){patchOn((u,v)=>rp(u,v,Y(.005)*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)),5,6,'OuterRadioPocket',sp,'trimColor',[0,0,1]);patchOn((u,v)=>rp(u,.78+v*.22,Y(.006)),5,3,'OuterRadioPocketFlap',{...sp,sh:.76},'trimColor',[0,0,1]);}}
    // below the waist, buttons, zips and pockets move with the hanging part of the coat
    const tail=parts.find(p=>p.name==='TopTail');
    if(tail){const T0=tail.geo.attributes;for(const part of parts.filter(p=>/^Outer/.test(p.name)&&p.geo.attributes.skinIndex)){const A0=part.geo.attributes,box=new THREE.Box3().setFromBufferAttribute(A0.position),whole=box.max.y-box.min.y<Y(.03);
      const near=(x,y,z)=>{let best=0,bd=Infinity;for(let q=0;q<T0.position.count;q++){const d=(T0.position.getX(q)-x)**2+(T0.position.getY(q)-y)**2+(T0.position.getZ(q)-z)**2;if(d<bd){bd=d;best=q;}}return best;};
      const c=box.getCenter(new THREE.Vector3()),one=whole?near(c.x,c.y,c.z):0;
      for(let i=0;i<A0.position.count;i++){const y=whole?c.y:A0.position.getY(i);if(y>topHemY)continue;const q=whole?one:near(A0.position.getX(i),y,A0.position.getZ(i));for(let e=0;e<4;e++){A0.skinIndex.array[i*4+e]=T0.skinIndex.array[q*4+e];A0.skinWeight.array[i*4+e]=T0.skinWeight.array[q*4+e];}}}}
    panels.forEach(p=>p.material.dispose());
  }
  if (T && !outerTop && (S.top==='hoodie'||(S.topZip && S.topZip !== 'none'))) {
    // Sample the actual garment, including color-blocked panels and cropped necklines.
    const front = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const panels = parts.filter(part => (S.top === 'hoodie' ? /^(TopB?|HoodieWaistband)$/ : /^TopB?$/).test(part.name))
      .map(part => new THREE.Mesh(part.geo, front));
    const ray = new SliceRaycaster();
    const origin = new THREE.Vector3(0, 0, H), direction = new THREE.Vector3(0, 0, -1);
    const points = [];
    for (let y = S.top==='turtle'?J3y-.01*H:J3y + Y(0.045); y > Y(T.hem) + Y(0.006); y -= Y(0.008)) {
      origin.y = y;
      ray.set(origin, direction);
      const hit = ray.intersectObjects(panels, false)[0];
      if (!hit || (S.top!=='turtle' && hit.point.z < J2z)) {
        if (points.length && S.top!=='turtle') break;
        continue;
      }
      points.push([0, y, hit.point.z + Y(0.004)]);
      if (S.top!=='hoodie' && S.topZip === 'half' && points[0][1] - y >= Y(0.13)) break;
    }
    front.dispose();
    if (points.length >= 2) {
      if(S.top==='hoodie')addSkinned(tubeG(points.map(p=>[p[0],p[1],p[2]-0.001*H]),Y(0.005),false),'HoodiePlacket',{kind:'cloth',ck:'topColor',sh:0.72,tex:false});
      addSkinned(tubeG(points, Y(0.0032), false), 'TopZip', S.top==='hoodie'?{kind:'metal',ck:'zipColor',tex:false}:trimSpec('zipColor'));
      const [x, y, z] = points[0];
      const pull = new THREE.BoxGeometry(Y(0.012), Y(0.020), Y(0.006));
      pull.translate(x, y - Y(0.007), z + Y(0.004));
      addSkinned(pull, 'TopZipPull', S.top==='hoodie'?{kind:'metal',ck:'zipColor',tex:false}:trimSpec('zipColor'));
    }
  }
  if (T && !outerTop && S.top !== 'tube' && (S.top==='hoodie'||(S.topPocket && S.topPocket !== 'none'))) {
    const sp = { kind: 'cloth', ck: 'topColor', pk: 'topPattern', ck2: 'topColor2', fk: 'topFabric' }, off = T.o * k + 0.0025 * H;
    const pocketMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), pocketRay=new SliceRaycaster();
    const pocketPanels=parts.filter(p=>p.name==='Top'||p.name==='TopB').map(p=>new THREE.Mesh(p.geo,pocketMat));
    const mk = (cx,cy,w,h) => (u,v,st) => { const x=cx-w/2+w*u,y=cy-h/2+h*v;
      pocketRay.set(new THREE.Vector3(x,y,H),new THREE.Vector3(0,0,-1));
      const hit=pocketRay.intersectObjects(pocketPanels,false)[0];
      return hit ? [x,y,hit.point.z+0.0025*H+st*0.0012*H] : null; };
    if(S.top==='hoodie'&&S.hoodiePocket==='none'){}
    else if(S.top==='hoodie'&&S.hoodiePocket==='chest'){
      const w=Math.min(0.05*H,chestHalf*0.65),h=w;patchOn(mk(Y(.046),J[2].y+Y(.125),w,h),8,8,'HoodieChestPocket',sp,'trimColor',[0,0,1]);
    }
    else if(S.top==='hoodie'){
      const hy=Y(T.hem),w=Math.min(0.095*H,chestHalf*0.90),h=0.062*H;
      for(const sign of [-1,1]){
        const cx=sign*(w/2+0.008*H),cy=hy+0.076*H,probe=mk(cx,cy,w,h);
        patchOn((u,v,st)=>{const p=probe(u,v*(0.68+0.32*(sign>0?1-u:u)),st);if(p)p[2]+=0.003*H*Math.sin(Math.PI*u)*Math.sin(Math.PI*v);return p;},10,8,'HoodiePocket'+sign,{...sp,sh:0.93},'topColor',[0,0,1]);
      }
    } else if (S.topPocket === 'chest') {
      const w=Math.min(0.05*H,chestHalf*0.65), h=Math.min(0.056*H,chestSpan*0.42);
      const [x,y]=chestAnchor(1,S.topPocketX,S.topPocketY,w,h,Math.max(J[1].y,Y(T.hem)),J3y-0.015*H);
      patchOn(mk(x,y,w,h),8,8,'TopPocket',sp,'trimColor',[0,0,1]);
    }
    else { const hy = Y(T.hem); patchOn(mk(0, hy + 0.075 * H, 0.15 * H, 0.08 * H), 12, 6, 'TopPocket', sp, 'trimColor', [0, 0, 1]); }
    pocketMat.dispose();
  }
  if (BL) {
    const oB = 0, spP = { kind: 'cloth', ck: 'bottomColor', pk: 'bottomPattern', ck2: 'bottomColor2', fab: bottomFabric }, pk = S.bottomPockets==='auto'||!S.bottomPockets ? pant[7] : S.bottomPockets;
    const pocketMat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), ray=new SliceRaycaster();
    const clothPanels=parts.filter(p=>p.name==='Bottom'||p.name==='BottomB').map(p=>new THREE.Mesh(p.geo,pocketMat));
    const clothZ=(x,y,front)=>{ray.set(new THREE.Vector3(x,y,front?H:-H),new THREE.Vector3(0,0,front?-1:1));return ray.intersectObjects(clothPanels,false)[0]?.point.z??null;};
    const clothX=(side,y,z)=>{ray.set(new THREE.Vector3(side*H,y,z),new THREE.Vector3(-side,0,0));const p=ray.intersectObjects(clothPanels,false)[0]?.point;return p&&p.x*side>0?Math.abs(p.x):null;};

    const covY = T ? (tailHem ? Y(tailHem) : Y(T.hem)) + 0.02 * H : 9, back0 = waist - 0.029 * H <= covY, back = back0 && (pk === 'back' || pk === 'slashback' || pk === 'cargoback'), slash = waist - 0.004 * H <= covY && (pk === 'slash' || pk === 'slashback'), cargo = (pk === 'cargo' || pk === 'cargoback') && BL >= 0.45;
    if (back) for (const s of [1, -1]) {
      const cx = s * 0.048 * H, cy = waist - 0.058 * H + (S.bottomPocketShift||0)*H, w = 0.056 * H*(S.bottomPocketScale||1), h = 0.058 * H*(S.bottomPocketScale||1);
      patchOn((u, v, st) => { const x = cx - w / 2 + w * u, yy = cy - h / 2 + h * v, z = clothZ(x, yy, false); return z === null ? null : [x, yy, z - oB - 0.0025 * H - st * 0.0012 * H]; }, 9, 9, 'BackPocket', spP, 'trimColor', [0, 0, -1]);
    }
    if (slash) for (const s of [1, -1]) {
      const A0 = [s * 0.104 * H, waist - 0.004 * H], A1 = [s * 0.086 * H, waist - 0.046 * H], A2 = [s * 0.058 * H, waist - 0.086 * H], pts = [];
      for (const q of [A0, A1, A2]) { const z = clothZ(q[0], q[1], true); if (z !== null) pts.push([q[0], q[1], z + oB + 0.003 * H]); }
      if (pts.length === 3) { addSkinned(tubeG(pts, 0.0017 * H, false), 'SlashPocket', trimSpec('trimColor')); const q2 = pts.map(p => [p[0] - s * 0.004 * H, p[1] - 0.003 * H, p[2]]); addSkinned(tubeG(q2, 0.0012 * H, false), 'SlashPocketB', trimSpec('trimColor')); }
    }
    if (cargo) for (const s of [1, -1]) {
      const fb = s > 0 ? 13 : 16; let ky = J[fb].y + (J[s > 0 ? 14 : 17].y - J[fb].y) * 0.3 + (S.bottomPocketShift||0)*H; const kz = J[fb].z + 0.004 * H, w = (S.bottom==='tactical'?.060:S.bottom==='baggycargo'||S.bottom==='cargoshorts'?.087:.078) * H*(S.bottomPocketScale||1), h = Math.min(.092,BL*.15) * H*(S.bottomPocketScale||1);
      if (tailHem || T?.free) ky = Math.min(ky, (tailHem ? Y(tailHem) : topHemY) - h / 2 - Y(.012)); // below a long coat or a loose shirt, not under it
      const bulge = (u, v) => 0.011 * H * Math.sin(Math.PI * u) ** 0.5 * Math.sin(Math.PI * v) ** 0.5;
      const mkc = (cy0, hh, extra) => (u, v, st) => { const zz = kz - w / 2 + w * u, yy = cy0 - hh / 2 + hh * v, xx = clothX(s, yy, zz); return xx === null ? null : [s * (xx + oB + 0.003 * H + extra + bulge(u, v) * (hh > 0.04 * H ? 1 : 0.5) + st * 0.0012 * H), yy, zz]; };
      patchOn(mkc(ky, h, 0), 10, 10, 'CargoPocket', spP, 'trimColor', [s, 0, 0]);
      if(!['open','zip'].includes(S.bottomPocketFinish))patchOn(mkc(ky + h / 2 - 0.016 * H, 0.04 * H, 0.0045 * H), 10, 5, 'CargoFlap', spP, 'trimColor', [s, 0, 0]);
      if(S.bottomPocketFinish==='zip'){const p=mkc(ky,h,.003*H)(.15,.85,0),q=mkc(ky,h,.003*H)(.85,.85,0);if(p&&q)addSkinned(tubeG([p,q],Y(.002),false),'CargoPocketZip',trimSpec('zipColor'));}
      const by = ky + h / 2 - 0.02 * H, bx = clothX(s, by, kz); if (bx !== null && !['open','flap','zip'].includes(S.bottomPocketFinish)) { const bt = new THREE.SphereGeometry(0.0048 * H, 10, 8); bt.translate(s * (bx + oB + 0.0135 * H), by, kz); addSkinned(bt, 'CargoButton', trimSpec('zipColor')); }
    }
    if ((S.bottomZip === 'fly' || S.bottomZip === 'both') && waist - 0.004 * H <= covY) {
      const pts = []; for (let y = waist - 0.004 * H; y > waist - 0.082 * H; y -= 0.014 * H) { const z = clothZ(0,y,true); if (z !== null) pts.push([0.002 * H, y, z + oB + 0.0058 * H]); }
      if (pts.length > 3) { addSkinned(tubeG(pts, 0.0026 * H, false), 'FlyZip', trimSpec('zipColor')); const p = pts[0], bt = new THREE.CylinderGeometry(0.0075 * H, 0.0075 * H, 0.004 * H, 14); bt.rotateX(Math.PI / 2); bt.translate(0, p[1] + 0.004 * H, p[2] + 0.001 * H); addSkinned(bt, 'FlyButton', trimSpec('zipColor')); const jt = []; for (let y = waist - 0.012 * H; y > waist - 0.078 * H; y -= 0.014 * H) { const z = zSurf(-0.016 * H, y, true, lowerSet, 0.014 * H); if (z !== null) jt.push([-0.016 * H, y, z + oB + 0.003 * H]); } if (jt.length > 3) addSkinned(tubeG(jt, 0.0012 * H, false), 'FlyStitch', trimSpec('trimColor')); }
    }
    if ((S.bottomZip === 'ankle' || S.bottomZip === 'both') && BL >= 0.7) for (const s of [1, -1]) {
      const fb = s > 0 ? 15 : 18, sbn = s > 0 ? 14 : 17, yh = BL > 0.9 ? J[fb].y + 0.012 * H : J[s > 0 ? 13 : 16].y + (J[fb].y - J[s > 0 ? 13 : 16].y) * BL + 0.006 * H, pts = [];
      for (let y = yh; y < yh + 0.085 * H; y += 0.014 * H) { let zs = 0, n = 0; for (let v = 0; v < NB; v++) if (dom(v) === sbn && Math.abs(P[v * 3 + 1] - y) < 0.012 * H && P[v * 3] * s > 0) { zs += P[v * 3 + 2]; n++; } if (!n) continue; const zz = zs / n, xx = clothX(s,y,zz); if (xx !== null) pts.push([s * (xx + oB + 0.0035 * H), y, zz]); }
      if (pts.length > 3) { addSkinned(tubeG(pts, 0.0028 * H, false), 'AnkleZip', trimSpec('zipColor')); const p = pts[pts.length - 1], tb = new THREE.BoxGeometry(0.004 * H, 0.016 * H, 0.008 * H); tb.translate(p[0] + s * 0.003 * H, p[1] - 0.006 * H, p[2]); addSkinned(tb, 'AnkleZipPull', trimSpec('zipColor')); }
    }
    const sw = { thin: [0.006 * H], wide: [0.020 * H], double: [0.006 * H, 0.006 * H] }[S.bottomStripe];
    if (sw) for (const s of [1, -1]) {
      const hipFb = s > 0 ? 13 : 16, yEnd = J[hipFb].y + (J[s > 0 ? 15 : 18].y - J[hipFb].y) * (BL > 0.9 ? 0.985 : BL) + 0.004 * H, ys = [], O = [];
      for (let y = waist - 0.008 * H; y > yEnd; y -= 0.012 * H) ys.push(y);
      for (const y of ys) { let bx = -9, bz = 0; for (let v = 0; v < NB; v++) { const d = dom(v); if (P[v * 3] * s > 0 && Math.abs(P[v * 3 + 1] - y) < 0.008 * H && (d <= 1 || LEG.has(d)) && Math.abs(P[v * 3]) > bx) { bx = Math.abs(P[v * 3]); bz = P[v * 3 + 2]; } } if (bx > 0) O.push({ y, x: bx, z: bz }); }
      for (let ps = 0; ps < 4; ps++) for (let q = 1; q < O.length - 1; q++) { O[q].x = (O[q - 1].x + 2 * O[q].x + O[q + 1].x) / 4; O[q].z = (O[q - 1].z + 2 * O[q].z + O[q + 1].z) / 4; }
      const offs = sw.length === 2 ? [-0.007 * H, 0.007 * H] : [0];
      sw.forEach((wd, wi) => { const rows = []; for (const o of O) { const zc = o.z + offs[wi]; const a=clothX(s,o.y,zc-wd/2),b=clothX(s,o.y,zc+wd/2);if(a!==null&&b!==null)rows.push([[s*(a+Y(.0015)),o.y,zc-wd/2],[s*(b+Y(.0015)),o.y,zc+wd/2]]); } if (rows.length > 2) addSkinned(loftG(rows, false), 'SideStripe', trimSpec('stripeColor')); });
    }
    if (['dresspants','jeans','lowjeans','bootcut','denimshorts','workpants','futurepants'].includes(S.bottom)) {
      for (const side of [-1,1]) {
        const j=side>0?13:16, length=J[j].y-J[j+2].y, pts=[];
        for(let t=.12;t<BL-.025;t+=.025){
          const y=J[j].y-t*length, x=lerp(J[j].x,J[j+2].x,t), z=clothZ(x,y,true);
          if(z!==null)pts.push([x,y,z+Y(.0015)]);
        }
        if(pts.length>2)addSkinned(tubeG(pts,Y(S.bottom==='dresspants'?.0009:.0013),false),'BottomPressedSeam',{kind:'cloth',ck:'bottomColor',sh:S.bottom==='dresspants'?.76:.88,tex:false});
      }
    }
    pocketMat.dispose();
  }
  /* ---- footwear: lofted shoe last, sole, shaft and lace ribbons (rigid on the foot / shin) ---- */
  const SHD = { sneakers: { st: 0.012, shaft: 0.012, fab: 'plain', lace: 1 }, hightop: { st: 0.012, shaft: 0.05, fab: 'plain', lace: 1 }, boots: { st: 0.019, shaft: 0.08, fab: 'leather', lace: 1, heel: 1 }, kneeboot: { st: 0.019, shaft: -1, fab: 'leather', heel: 1 }, sandals: { st: 0.011, shaft: 0, fab: 'plain', strap: 1 }, hiking:{st:0.016,shaft:0.055,fab:'plain',lace:1,bands:0,detail:true}, expedition:{st:0.02,shaft:0.16,fab:'leather',lace:1,bands:1,detail:true}, combat:{st:0.021,shaft:0.115,fab:'leather',lace:1,bands:0,detail:true}, strapped:{st:0.022,shaft:0.18,fab:'leather',lace:0,bands:3,detail:true}, sidezip:{st:0.018,shaft:0.11,fab:'leather',lace:1,bands:0,detail:true}, workboot:{st:0.025,shaft:0.065,fab:'leather',lace:1,bands:0,detail:true}, fireboot:{st:0.027,shaft:0.19,fab:'leather',lace:0,bands:0,detail:true}, motorboot:{st:0.023,shaft:0.17,fab:'leather',lace:0,bands:2,detail:true}, tallboot:{st:0.018,shaft:-1,fab:'leather',lace:0,bands:1,detail:true}, western:{st:0.024,shaft:0.15,fab:'leather',lace:0,bands:0,detail:true}, gothboot:{st:0.035,shaft:0.15,fab:'leather',lace:1,bands:3,detail:true}, futureboot:{st:0.025,shaft:0.13,fab:'ripstop',lace:0,bands:2,detail:true} }[S.shoes];
  if (SHD) {
    const nonIdx = g => { const n = g.toNonIndexed(); for (const kk of Object.keys(n.attributes)) if (kk !== 'position') n.deleteAttribute(kk); n.setIndex(Array.from({ length: n.attributes.position.count }, (_, q) => q)); return n; };
    const addW = (g, name, spec, bf) => { const n = g.attributes.position.count, pa = g.attributes.position.array, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4); for (let q = 0; q < n; q++) { sI[q * 4] = bf(pa[q * 3 + 1]); sW[q * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3)); parts.push(Object.assign({ geo: finishTex(g, true), name }, spec)); };
    const loft = rings => { const pos = [], idx = [], m = rings[0].length; for (const r of rings) for (const p of r) pos.push(p[0], p[1], p[2]); for (let a = 0; a < rings.length - 1; a++) for (let b = 0; b < m - 1; b++) { const q = a * m + b; idx.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
    const loftC = (rings, closeEnds = false) => {
      const m = rings[0].length, pos = rings.flat(2), idx = [];
      for (let a=0;a<rings.length-1;a++) for(let b=0;b<m;b++) {
        const q=a*m+b, r=a*m+(b+1)%m; idx.push(q,r,q+m,r,r+m,q+m);
      }
      if (closeEnds) for (const a of [0,rings.length-1]) {
        const ring=rings[a], center=[0,1,2].map(c=>ring.reduce((n,p)=>n+p[c],0)/m), v=pos.length/3;
        pos.push(...center);
        for(let b=0;b<m;b++) { const q=a*m+b,r=a*m+(b+1)%m; if(a===0) idx.push(v,r,q); else idx.push(v,q,r); }
      }
      const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setIndex(idx); return g;
    };
    const NS = 64, o = 0.0075 * H, st = SHD.st * H * (SHD.detail?clamp(S.bootSole,.7,1.5):1);
    const lowTube = (pts, r, seg, rad = 4) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'catmullrom', 0.3), seg, r, rad, false);
    /* sole family: sneaker cupsole, lugged boot sole, thin leather sole with a stacked heel, or a flat platform */
    const family = ['sneakers','hightop','sandals'].includes(S.shoes) ? 'cup' : ['kneeboot','tallboot','western'].includes(S.shoes) ? 'dress' : S.shoes === 'gothboot' ? 'platform' : 'lug';
    const soleBox = { cup: .80, lug: .55, dress: .92, platform: .42 }[family], soleOut = Y({ cup: .0016, lug: .0034, dress: .0008, platform: .0030 }[family]);
    // Style-specific last: width, toe shape, instep and heel thickness.
    const last = ({
      sneakers:[1.02,1.12,1.04,0],hightop:[1.01,1.06,1.05,0],boots:[1.05,.92,1.12,.18],
      kneeboot:[.91,.88,.98,.22],hiking:[1.09,1.13,1.12,.08],expedition:[1.15,1.16,1.19,.10],
      combat:[1.07,.98,1.10,.18],strapped:[1.04,.92,1.12,.20],sidezip:[.97,.93,1.02,.20],
      workboot:[1.15,1.18,1.19,.24],fireboot:[1.19,1.20,1.22,.24],motorboot:[1.06,.95,1.13,.22],
      tallboot:[.90,.88,.96,.28],western:[.83,.76,.92,.38],gothboot:[1.15,1.12,1.15,.32],
      futureboot:[1.10,1.04,1.12,.12],sandals:[1,1,1,0]
    })[S.shoes] || [1,1,1,0];

    const covered = BL > .85 && S.bottomBootFit !== 'tuck';
    for (const s of [1, -1]) {
      const fb = s > 0 ? 15 : 18, sb = s > 0 ? 14 : 17, fv = [];
      let zmin = 9, zmax = -9, xmin = 9, xmax = -9, ymin = 9;
      for (let v = 0; v < NB; v++) if (dom(v) === fb) { fv.push(v); zmin = Math.min(zmin, P[v * 3 + 2]); zmax = Math.max(zmax, P[v * 3 + 2]); xmin = Math.min(xmin, P[v * 3]); xmax = Math.max(xmax, P[v * 3]); ymin = Math.min(ymin, P[v * 3 + 1]); }
      if (!fv.length) continue;
      const bodyZmin = zmin, bodyZmax = zmax, footHalf = (xmax - xmin) / 2; zmax += 0.018 * H; zmin -= 0.012 * H; const cx = (xmin + xmax) / 2, dz = (zmax - zmin) / NS, sl = [];
      for (let q = 0; q <= NS; q++) { const zc = zmin + dz * q; let a = 9, b2 = -9, t = -9; for (const v of fv) if (Math.abs(P[v * 3 + 2] - zc) < dz * 0.75) { a = Math.min(a, P[v * 3]); b2 = Math.max(b2, P[v * 3]); t = Math.max(t, P[v * 3 + 1]); } sl.push({ z: zc, hw: b2 > a ? (b2 - a) / 2 : 0.003, t: t > -9 ? t : ymin + st + 0.004 * H }); }
      for (let pass = 0; pass < 2; pass++) for (let q = 1; q < NS; q++) { sl[q].hw = (sl[q - 1].hw + sl[q].hw * 2 + sl[q + 1].hw) / 4; sl[q].t = (sl[q - 1].t + sl[q].t * 2 + sl[q + 1].t) / 4; }
      // Elliptical toe cap begins before the last toe, rather than at its tip.
      const toeLength = Math.min((zmax-zmin)*0.45, Math.max(0.038*H, footHalf*1.20)*last[1]);
      const toeStart = zmax - toeLength;
      const cap = z => {
        const v = z < bodyZmin ? (bodyZmin-z)/(bodyZmin-zmin) : z > toeStart ? (z-toeStart)/toeLength : 0;
        return S.shoes === 'western' && z > toeStart ? Math.max(0.01, Math.pow(Math.max(0, 1 - Math.min(1, v) ** 1.35), 0.85)) : Math.sqrt(Math.max(0.0001, 1-Math.min(1,v)**2));
      };
      const end = u => cap(zmin+u*(zmax-zmin));
      const width = (q,d) => {
        const L=sl[q], u=q/NS, e=end(u), front=sstepF(0.35,0.65,u);
        const rounded=(Math.max(L.hw,footHalf*(0.73+0.18*front))+o+d)*e;
        // Keep the actual toes inside the upper while preserving the curved tip beyond them.
        const fitted=L.z>=toeStart && L.z<=bodyZmax ? L.hw+o*0.65+d : 0;
        return SHD.strap ? Math.max(rounded,fitted) : Math.max(.001*H,rounded*last[0]);
      };
      const sb0 = ymin + st, sp = (th,e) => Math.pow(Math.max(0, Math.sin(th)), e);
      /* footbed: thin at the ball on riding and western boots, raised at the heel, with an arch cut out under the sole */
      const stF = family === 'dress' ? Math.min(st, Y(.009)) : family === 'cup' ? st : st * .92, stH = family === 'dress' ? st + (S.shoes === 'western' ? Y(.006) : 0) : family === 'lug' ? st + Y(.003) : st;
      const heelU = .27, hp = u => 1 - sstepF(heelU - .02, heelU + .10, u), sbAt = q => ymin + lerp(stF, stH, hp(q / NS));
      const archAt = q => { const u = q / NS, k = { cup: 0, lug: .45, dress: .92, platform: 0 }[family]; return k ? k * Math.max(0, sbAt(q) - ymin - Y(.004)) * sstepF(heelU - .004, heelU + .012, u) * (1 - sstepF(.44, .62, u)) : 0; };
      const upPt = (q,th,d) => {
        const L=sl[q], u=q/NS, e=end(u), hw=width(q,d);
        const b0=sbAt(q), h=Math.max(L.t+o+d,b0+0.022*H);
        const rise=Math.max((h-b0)*Math.sqrt(e), L.z>=toeStart&&L.z<=bodyZmax ? L.t+o*0.65+d-b0 : 0);
        return [cx+hw*Math.cos(th),b0+rise*sp(th,0.72)*(SHD.strap?1:last[2]),L.z];
      };
      const bf = y => (y > J[fb].y + 0.012 * H ? sb : fb);
      // Fit the render-only skin to the closed shoe envelope. Keep the original
      // measurement array, skeleton, foot-size sliders and sandal/barefoot anatomy.
      if (!SHD.strap) {
        const skin = res.parts[0].geo.attributes.position;
        for (const v of fv) {
          const y=P[v*3+1], z=P[v*3+2], x=P[v*3];
          const q=clamp(Math.round((z-zmin)/dz),0,NS);
          const w=Math.max(.0001,width(q,0));
          const blend=1-sstepF(J[fb].y-.018*H,J[fb].y+.008*H,y);
          const angle=Math.acos(clamp((x-cx)/w,-.84,.84));
          const nx=cx+clamp(x-cx,-w*.84,w*.84);
          const roof=upPt(q,angle,0)[1]-.003*H;
          const low=sbAt(q)+.001*H;
          const ny=clamp(y,low,Math.max(low,roof));
          skin.setXYZ(v,lerp(x,nx,blend),lerp(y,ny,blend),z);
        }
        skin.needsUpdate=true;
        res.parts[0].geo.computeVertexNormals();
      }

      /* sole slab (superellipse loops) */
      const M = 20, soleR = [];
      for (let q = 0; q <= NS; q += 2) { const L = sl[q], u = q / NS, a = width(q, soleOut), top = sbAt(q) + 0.001, bot = ymin + archAt(q), mid = (top + bot) / 2, half = (top - bot) / 2 * Math.max(0.15, Math.sqrt(end(u))), ring = []; for (let k = 0; k < M; k++) { const t = 2 * Math.PI * k / M, cs = Math.cos(t), sn = Math.sin(t); ring.push([cx + a * Math.sign(cs) * Math.pow(Math.abs(cs), soleBox), mid + half * Math.sign(sn) * Math.pow(Math.abs(sn), soleBox), L.z]); } soleR.push(ring); }
      addW(loftC(soleR, true), 'ShoeSole', { kind: 'cloth', ck: 'soleColor', fab: 'plain', double: true }, () => fb);
      if (!SHD.strap) {
        const rings = [];
        for (let q = 0; q <= NS; q += 2) { const th0 = 0.02, ring = []; for (let k = 0; k <= 20; k++) ring.push(upPt(q, th0 + (Math.PI - 2 * th0) * k / 20, 0)); rings.push(ring); }
        addW(loft(rings), 'Shoes', { kind: 'cloth', ck: 'shoeColor', fab: SHD.fab, double: true }, () => fb);
      }
      /* shaft (high-tops, boots, knee boots) */
      let topY = 0, shaftRings = [];
      const hemY = covered ? Math.max(J[fb].y + 0.014 * H, J[s > 0 ? 13 : 16].y - BL * (J[s > 0 ? 13 : 16].y - J[fb].y)) : 1e9, shows = y => y < hemY - 0.008 * H;
      if (SHD.shaft) {
        topY = SHD.shaft > 0 ? J[fb].y + SHD.shaft * H * (SHD.detail?clamp(S.bootHeight,.7,1.3):1) : J[sb].y - 0.045 * H;
        topY = Math.min(topY, hemY + 0.012 * H);
        /* pants tucked into the boot count too, so they can never poke through the shaft */
        const pantsPts = [];
        if (BL > .55 && !covered) for (const part of parts.filter(p => /^Bottom/.test(p.name) && p.geo.attributes.skinIndex)) { const A = part.geo.attributes, n = A.position.count; for (let i = 0; i < n; i++) { let m = 0; for (let c = 1; c < 4; c++) if (A.skinWeight.array[i * 4 + c] > A.skinWeight.array[i * 4 + m]) m = c; const b = A.skinIndex.array[i * 4 + m]; if (b === sb || b === fb) pantsPts.push([A.position.getX(i), A.position.getY(i), A.position.getZ(i)]); } }
        const y0 = sbAt(Math.round(NS * .2)), steps = Math.max(4, Math.round((topY - y0) / (0.012 * H)));
        const ankleY = J[fb].y + 0.012 * H, low = topY < ankleY + 0.012 * H, need = R => { let k = 1; for (const v of R.vs) if (Math.abs(P[v * 3 + 1] - R.y) < 0.011 * H) k = Math.max(k, Math.hypot((P[v * 3] - R.px) / Math.max(.001, R.rxs - R.ease), (P[v * 3 + 2] - R.pz) / Math.max(.001, R.rzs - R.ease))); for (const p of pantsPts) if (Math.abs(p[1] - R.y) < 0.011 * H && p[1] < topY - 0.012 * H) k = Math.max(k, Math.min(1.45, Math.hypot((p[0] - R.px) / Math.max(.001, R.rxs - R.ease), (p[2] - R.pz) / Math.max(.001, R.rzs - R.ease)) * 1.02)); return Math.min(k, low ? 1.03 : pantsPts.length ? 1.45 : 1.35); };
        for (let q = 0; q <= steps; q++) { const y = y0 + (topY - y0) * q / steps; let a = 9, b2 = -9, c0 = 9, c1 = -9; const vs = [];
          // the whole leg counts above the ankle; below it only the heel half, the shoe covers the rest
          for (let v = 0; v < NB; v++) { const d = dom(v); if ((d === sb || d === fb) && Math.abs(P[v * 3 + 1] - y) < (low ? 0.011 : 0.017) * H && (y > ankleY || Math.abs(P[v * 3] - cx) < 0.07 * H && Math.abs(P[v * 3 + 2] - J[fb].z) < 0.05 * H)) { a = Math.min(a, P[v * 3]); b2 = Math.max(b2, P[v * 3]); c0 = Math.min(c0, P[v * 3 + 2]); c1 = Math.max(c1, P[v * 3 + 2]); vs.push(v); } }
          if (!vs.length) continue; const fitK = SHD.detail ? clamp(S.bootFit, .5, 2) : 1, roomy = o + 0.002 * H + (SHD.detail ? Y(.004) * fitK : 0), snug = o * .55 + 0.0015 * H + (SHD.detail ? Y(.0022) * fitK : 0);
            const ease = lerp(lerp(roomy, snug, sstepF(ankleY + 0.012 * H, ankleY + 0.05 * H, y)), 0.003, covered ? sstepF(hemY - 0.024 * H, hemY - 0.002 * H, y) : 0);
          const R = { y, vs, ease, px: (a + b2) / 2, pz: (c0 + c1) / 2, rxs: (b2 - a) / 2 + ease, rzs: (c1 - c0) / 2 + ease }; shaftRings.push(R); }
        for (let ps = 0; ps < 3; ps++) { const c = shaftRings.map(R => ({ ...R })); for (let q = 0; q < shaftRings.length; q++) for (const kk of ['px', 'pz', 'rxs', 'rzs']) shaftRings[q][kk] = (c[Math.max(0, q - 1)][kk] + 2 * c[q][kk] + c[Math.min(c.length - 1, q + 1)][kk]) / 4; }
        // every part of the leg has to fit inside; the extra room is spread evenly over the neighbouring rings so the shaft stays smooth
        { const ks = shaftRings.map(need), L = ks.length, at = (c, q) => c[clamp(q, 0, L - 1)]; let wide = ks.map((_, q) => Math.max(at(ks, q - 2), at(ks, q - 1), ks[q], at(ks, q + 1), at(ks, q + 2))); for (let ps = 0; ps < 6; ps++) wide = wide.map((k, q) => (at(wide, q - 1) + 2 * k + at(wide, q + 1)) / 4);
          shaftRings.forEach((R, q) => { R.rxs = (R.rxs - R.ease) * wide[q] + R.ease; R.rzs = (R.rzs - R.ease) * wide[q] + R.ease; R.ring = Array.from({ length: 24 }, (_, k) => { const t = 2 * Math.PI * k / 24; return [R.px + R.rxs * Math.sin(t), R.y, R.pz + R.rzs * Math.cos(t)]; }); });
          /* riding and western boots: a stiff shaft that clears the calf instead of following it */
          if (['kneeboot', 'tallboot', 'western'].includes(S.shoes) && shaftRings.length > 4) { const L = shaftRings.length, sm = v => { for (let ps = 0; ps < 8; ps++) v = v.map((x, q) => (v[Math.max(0, q - 1)] + 2 * x + v[Math.min(L - 1, q + 1)]) / 4); return v; };
            for (const kk of ['px', 'pz']) { const v = sm(shaftRings.map(R => R[kk])); shaftRings.forEach((R, q) => { R['o' + kk] = R[kk]; R[kk] = v[q]; }); }
            for (const kk of ['rxs', 'rzs']) { const sh = kk === 'rxs' ? 'opx' : 'opz', raw = shaftRings.map(R => R[kk] + Math.abs(R[sh] - R[kk === 'rxs' ? 'px' : 'pz'])); let v = raw.map((_, q) => Math.max(...raw.slice(Math.max(0, q - 4), q + 5))); v = sm(v).map((x, q) => Math.max(x, raw[q])); shaftRings.forEach((R, q) => R[kk] = v[q]); }
            shaftRings.forEach(R => { R.ring = Array.from({ length: 24 }, (_, k) => { const t = 2 * Math.PI * k / 24; return [R.px + R.rxs * Math.sin(t), R.y, R.pz + R.rzs * Math.cos(t)]; }); }); }
          if (S.shoes === 'western' && shaftRings.length > 3) { const L = shaftRings.length; for (const [back, dip] of [[1, .020], [2, .011], [3, .004]]) { const R = shaftRings[L - back]; R.ring = R.ring.map((p, k) => { const t = 2 * Math.PI * k / 24; return [p[0], p[1] - Y(dip) * Math.sin(t) ** 2, p[2]]; }); } } }
        // skin that is completely inside the boot is left out, so it can never show through
        if (shaftRings.length > 1 && !SHD.strap) { const g = res.parts[0].geo, ix = g.index.array, keep = [], top = Math.min(topY, shaftRings[shaftRings.length - 1].y) - Y(.014), inside = v => v < NB && (dom(v) === fb || dom(v) === sb) && P[v * 3 + 1] < top; for (let q = 0; q < ix.length; q += 3) if (!(inside(ix[q]) && inside(ix[q + 1]) && inside(ix[q + 2]))) keep.push(ix[q], ix[q + 1], ix[q + 2]); g.setIndex(keep); }
        if (shaftRings.length > 1) addW(loftC(shaftRings.map(r => r.ring)), 'ShoeShaft', { kind: 'cloth', ck: 'shoeColor', fab: SHD.fab, double: true }, bf);
      }
      if(SHD.detail){
        const bootBox=(name,x,y,z,w,h,d,ck,bone)=>{const g=new THREE.BoxGeometry(w,h,d);g.translate(x,y,z);addW(g,name,{kind:'hard',ck},()=>bone);};
        for(let q=4;q<NS-3;q+=4){if(archAt(q)>Y(.001))continue;const a=width(q,soleOut)*.78,lug=family==='lug'?1.5:1;for(const side of [-1,1])bootBox('BootTread',cx+side*a*.52,ymin-Y(.001)*lug,sl[q].z,a*.92,Y(.004)*lug,Y(.011),'soleColor',fb);}
        const rings=shaftRings;
        const ringAt=(R,off,dy)=>Array.from({length:24},(_,i)=>{const a=i*Math.PI/12;return [R.px+(R.rxs+off)*Math.sin(a),R.y+dy,R.pz+(R.rzs+off)*Math.cos(a)];});
        const band=(R,w,ck,name,sh)=>addW(loftC([ringAt(R,Y(.003),-w),ringAt(R,Y(.004),w)]),name,sh?{kind:'cloth',ck,sh,fab:'leather',double:true}:{kind:'cloth',ck,fab:'twill',double:true},bf);
        for(let j=0;j<(SHD.bands||0);j++){const R=rings[Math.floor((rings.length-1)*(.45+j*.17))];if(!R||!shows(R.y+Y(.014)))continue;band(R,Y(.008),'shoeColor','BootStrap',.58);bootBox('BootBuckle',R.px+R.rxs*.55,R.y,R.pz+R.rzs+Y(.005),Y(.017),Y(.018),Y(.006),'bootHardware',sb);}
        if(rings.length&&shows(rings[rings.length-1].y)){const R=rings[rings.length-1];if(S.shoes!=='western')band(R,Y(.005),'shoeColor','BootTopSeam');if(S.bootSock)addW(loftC([ringAt(R,-Y(.003),0),ringAt(R,-Y(.004),Y(.018))]),'BootSock',{kind:'cloth',ck:'bootSockColor',fab:'knit',double:true},bf);}
        if(SHD.lace)for(let j=2;j<rings.length;j+=2){const R=rings[j];if(!shows(R.y))continue;for(const side of [-1,1]){const g=new THREE.TorusGeometry(Y(.003),Y(.001),4,8);g.translate(R.px+side*R.rxs*.55,R.y,R.pz+R.rzs*.86+Y(.003));addW(g,'BootEyelet',{kind:'hard',ck:'bootHardware'},bf);}}
        if(['workboot','fireboot','motorboot','futureboot'].includes(S.shoes)){const toe=[];for(let q=Math.floor(NS*.78);q<=NS;q++)toe.push(Array.from({length:25},(_,i)=>upPt(q,.02+(Math.PI-.04)*i/24,Y(.004))));addW(loft(toe),'BootToePanel',S.shoes==='fireboot'?{kind:'cloth',ck:'soleColor',fab:'leather',double:true}:{kind:'cloth',ck:'shoeColor',sh:.74,fab:'leather',double:true},()=>fb);}
        if(S.shoes==='fireboot'&&rings.length>3){const R=rings[rings.length-1];if(shows(R.y-Y(.004))){const loops=[];for(const side of [-1,1]){const g=new THREE.TorusGeometry(Y(.013),Y(.0032),6,14,Math.PI);g.scale(1,1.25,1);g.rotateY(Math.PI/2);g.translate(R.px+side*(R.rxs+Y(.0045)),R.y-Y(.006),R.pz);loops.push(g);}addW(THREE.BufferGeometryUtils.mergeBufferGeometries(loops),'BootPullLoops',{kind:'cloth',ck:'shoeColor',fab:'leather',double:true},bf);}
  const K2=rings[Math.floor(rings.length*.40)];if(shows(K2.y))addW(loftC([ringAt(K2,Y(.0032),-Y(.006)),ringAt(K2,Y(.0036),Y(.006))]),'BootReflective',{kind:'reflect',c:'#dadf92',double:true},bf);}
  if(['fireboot','futureboot','motorboot','western'].includes(S.shoes)&&rings.length>3){const R=rings[Math.floor(rings.length*.75)];if(shows(R.y))if(S.shoes==='fireboot')band(R,Y(.007),'trimColor','BootAccentBand');else band(R,Y(.007),'shoeColor','BootAccentBand',.58);}
        if(S.shoes==='sidezip'&&rings.length>2){const pts=rings.slice(1).filter(R=>shows(R.y)).map(R=>[R.px+s*(R.rxs+Y(.003)),R.y,R.pz]);if(pts.length>1)addW(tubeG(pts,Y(.002),false),'BootZipper',trimSpec('bootHardware'),bf);}
      }

      /* ---- family details: collars, tongues, creases, stitching, instep strap, platform ridges, shin shell, heel strap ---- */
      {
        const SR = shaftRings, topR = SR.length ? SR[SR.length - 1] : null, leather = (sh, extra = {}) => ({ kind: 'cloth', ck: 'shoeColor', sh, fab: 'leather', double: true, ...extra });
        const rp = (R, t, off, dy = 0) => [R.px + (R.rxs + off) * Math.sin(t), R.y + dy, R.pz + (R.rzs + off) * Math.cos(t)];
        const strip = (rows, name, spec, bone = bf) => { if (rows.length > 1) addW(loft(rows), name, spec, bone); };
        if (topR && shows(topR.y) && ['sneakers', 'hightop', 'hiking', 'expedition', 'combat', 'boots'].includes(S.shoes)) {
          const rc = Y(S.shoes === 'expedition' ? .0058 : ['sneakers', 'hightop'].includes(S.shoes) ? .0027 : .0036), rows = [];
          for (let j = 0; j <= 8; j++) { const f = j / 8 * 2 * Math.PI; rows.push(Array.from({ length: 28 }, (_, k) => rp(topR, 2 * Math.PI * k / 28, rc * (1 + Math.cos(f)), rc * .9 * Math.sin(f)))); }
          addW(loftC(rows), 'ShoeCollar', leather(S.shoes === 'expedition' ? .62 : .84, { fab: S.shoes === 'expedition' ? 'ripstop' : 'leather' }), bf);
        }
        if (topR && shows(topR.y + Y(.012)) && ['sneakers', 'hightop', 'hiking', 'boots'].includes(S.shoes)) {
          const f = rp(topR, 0, Y(.004)), path = [upPt(Math.round(NS * .64), Math.PI / 2, Y(.0012)), upPt(Math.round(NS * .52), Math.PI / 2, Y(.0018)), upPt(Math.round(NS * .44), Math.PI / 2, Y(.0026))];
          const last2 = path[path.length - 1]; path.push([lerp(last2[0], f[0], .5), lerp(last2[1], f[1], .55), Math.max(lerp(last2[2], f[2], .5), f[2]) + Y(.002)], f, [f[0], f[1] + Y(.014), f[2] + Y(.006)]);
          const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p))), rows = [], N = 14;
          for (let i = 0; i <= N; i++) { const c = curve.getPoint(i / N), w = Y(.019) * (i < N - 2 ? 1 : .86); rows.push([-1, -.5, 0, .5, 1].map(x => [c.x + x * w, c.y - Y(.0015) * x * x, c.z - Y(.0045) * x * x])); }
          const T = []; for (let x = 0; x < 5; x++) T.push(rows.map(r => r[x])); strip(T, 'ShoeTongue', leather(.93));
        }
        if (['kneeboot', 'tallboot', 'western'].includes(S.shoes) && SR.length > 6) {
          const lines = [];
          for (const hy of [.030, .042]) { const R = SR.reduce((a, b) => Math.abs(b.y - J[fb].y - Y(hy)) < Math.abs(a.y - J[fb].y - Y(hy)) ? b : a); if (!shows(R.y)) continue; lines.push(lowTube(Array.from({ length: 15 }, (_, k) => { const t = -1.5 + 3 * k / 14; return rp(R, t, Y(.0006), Y(.0026) * Math.sin(t * 2.2 + hy * 90)) ; }), Y(.0007), 18, 3)); }
          if (lines.length) addW(THREE.BufferGeometryUtils.mergeBufferGeometries(lines), 'BootAnkleCrease', leather(.70), bf);
        }
        if (S.shoes === 'western' && SR.length > 6) {
          const st0 = [], a = Math.floor(SR.length * .30), b = SR.length - 3;
          for (const t0 of [0, Math.PI]) for (const sgn of [-1, 1]) { const pts = []; for (let j = a; j <= b; j++) { if (!shows(SR[j].y)) break; const u = (j - a) / Math.max(1, b - a); pts.push(rp(SR[j], t0 + sgn * (.28 + .20 * Math.sin(u * Math.PI * 1.5)), Y(.0007))); } if (pts.length > 2) st0.push(lowTube(pts, Y(.0008), 24, 3)); }
          if (st0.length) addW(THREE.BufferGeometryUtils.mergeBufferGeometries(st0), 'BootStitching', { kind: 'cloth', ck: 'laceColor', tex: false, double: true }, bf);
        }
        if (S.shoes === 'motorboot') {
          const q = Math.round(NS * .47), rows = [];
          for (const dq of [-1, 1]) rows.push(Array.from({ length: 11 }, (_, k) => { const p = upPt(q, .04 + (Math.PI - .08) * k / 10, Y(.0042)); p[2] += dq * Y(.0075); return p; }));
          strip(rows, 'BootInstepStrap', leather(.58), () => fb);
          const p = upPt(q, s > 0 ? .42 : Math.PI - .42, Y(.0068)), g = new THREE.BoxGeometry(Y(.012), Y(.016), Y(.019)); g.translate(...p); addW(g, 'BootInstepBuckle', { kind: 'hard', ck: 'bootHardware' }, () => fb);
        }
        if (family === 'platform') {
          const loops = [];
          for (const f of [.34, .68]) { const y = ymin + st * f, pts = []; for (let q = 0; q <= NS; q += 4) pts.push([cx + width(q, soleOut + Y(.0006)), y, sl[q].z]); for (let q = NS; q >= 0; q -= 4) pts.push([cx - width(q, soleOut + Y(.0006)), y, sl[q].z]);
            loops.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), true), 48, Y(.0012), 3, true)); }
          addW(THREE.BufferGeometryUtils.mergeBufferGeometries(loops), 'SolePlatformRidge', { kind: 'cloth', ck: 'soleColor', sh: .72, tex: false, double: true }, () => fb);
        }
        if (S.shoes === 'futureboot' && SR.length > 5) {
          const a = Math.floor(SR.length * .22), b = SR.length - 2, rows = [];
          for (let j = a; j <= b; j++) { if (!shows(SR[j].y)) break; rows.push(Array.from({ length: 9 }, (_, k) => rp(SR[j], -.95 + 1.9 * k / 8, Y(.0050)))); }
          if (rows.length > 1) { strip(rows, 'BootShinShell', { kind: 'hard', ck: 'shoeColor', sh: .66, double: true }); addW(lowTube(rows.map(r => { const p = r[4]; return [p[0], p[1], p[2] + Y(.0014)]; }), Y(.0012), 16, 4), 'BootGlowLine', { kind: 'hard', ck: 'mechGlowColor' }, bf); }
        }
        if (SHD.strap) {
          const q = Math.round(NS * .16), rx = width(q, -o * .78), zc = sl[q].z, rz = zc - bodyZmin + Y(.004), rows = [];
          for (const dy of [-Y(.0045), Y(.0045)]) rows.push(Array.from({ length: 13 }, (_, k) => { const a = -Math.PI / 2 + Math.PI * k / 12; return [cx + rx * Math.sin(a), sbAt(q) + Y(.030) + dy, zc - rz * Math.cos(a)]; }));
          strip(rows, 'SandalHeelStrap', { kind: 'cloth', ck: 'shoeColor', fab: 'plain', double: true }, () => fb);
        }
      }
      // Fine footwear construction: welt, heel counter, toe seam, side panels,
      // eyelets/stitched overlays and a segmented rubber outsole.
      const shoeTrim={kind:'cloth',ck:'shoeColor',sh:.72,tex:false,double:true};
      const rubber={kind:'cloth',ck:'soleColor',sh:.78,tex:false,double:true};
      const seam=(pts,name,r=.0011,seg=20)=>addW(lowTube(pts,Y(r),seg,3),name,shoeTrim,()=>fb);
      for(const side of [-1,1]){
        const welt=sl.filter((L,q)=>q%4===0).map((L,i)=>[cx+side*width(i*4,soleOut+Y(.0005)),sbAt(i*4)-Y(.0015),L.z]);
        addW(lowTube(welt,Y(.0017),36,4),'ShoeWelt',rubber,()=>fb);
      }
      if(!SHD.strap){
        for(const [name,u] of [['HeelCounter',.23],['ToeCapSeam',.76]]){
          const q=Math.round(u*NS), pts=Array.from({length:17},(_,j)=>upPt(q,.08+(Math.PI-.16)*j/16,Y(.0019)));
          seam(pts,name);
        }
        for(const side of [-1,1]){
          const panel=[];
          for(let q=12;q<=45;q+=3){
            const th=side>0?.35:Math.PI-.35;
            panel.push([upPt(q,th,Y(.0022)),upPt(q,th+side*.32,Y(.0022))]);
          }
          addW(loft(panel),'ShoeQuarterPanel',{...shoeTrim,sh:.86},()=>fb);
          seam(panel.map(r=>r[1]),'QuarterStitch',.0008,14);
        }
        if(SHD.lace)for(const u of [.43,.52,.61,.70]){
          const q=Math.round(u*NS);
          for(const th of [.60,Math.PI-.60]){
            const p=upPt(q,th,Y(.0035)),g=new THREE.TorusGeometry(Y(.003),Y(.0009),4,8);
            g.rotateX(-Math.PI/2);g.translate(...p);
            addW(g,'VampEyelet',{kind:'hard',ck:'laceColor'},()=>fb);
          }
        }
      }
      if(!SHD.detail)for(let q=6;q<NS-5;q+=6){
        const a=width(q,0)*.72,g=new THREE.BoxGeometry(a*1.6,Y(.003),Y(.008));
        g.translate(cx,ymin-Y(.001),sl[q].z); addW(g,'ShoeTread',rubber,()=>fb);
      }
      if(false){
        const heel=[];
        for(let q=7;q<=20;q+=2){
          const a=width(q,0)*.92, y=ymin-Y(.002)*last[3];
          heel.push([[cx-a,ymin+Y(.002),sl[q].z],[cx-a,y,sl[q].z],[cx+a,y,sl[q].z],[cx+a,ymin+Y(.002),sl[q].z]]);
        }
        addW(loftC(heel,true),'HeelBlock',rubber,()=>fb);
      }
      /* laces and straps: thin ribbons over the vamp and up the shaft */
      const rib = (rings, spec, nm) => { if (rings.length > 1) addW(loft(rings), nm, spec, bf); };
      if (SHD.lace) {
        for (const u of [0.43, 0.52, 0.61, 0.70]) { const q = Math.round(u * NS), r = []; for (const dq of [-0.35, 0.35]) { const qq = Math.min(NS, Math.max(0, q)), ring = []; for (let k = 0; k <= 8; k++) { const p = upPt(qq, 0.55 + (Math.PI - 1.1) * k / 8, 0.0025 * H); p[2] += dq * dz; ring.push(p); } r.push(ring); } rib(r, { kind: 'cloth', ck: 'laceColor', fab: 'plain', double: true }, 'Laces'); }
        for (let q = 0; q < shaftRings.length; q += 1) { const R = shaftRings[q]; if (R.y < J[fb].y + 0.006 * H || !shows(R.y) || q % 2) continue; const r = []; for (const dy of [-0.0018 * H, 0.0018 * H]) { const ring = []; for (let k = 0; k <= 8; k++) { const t = -0.62 + 1.24 * k / 8; ring.push([R.px + (R.rxs + 0.0022 * H) * Math.sin(t), R.y + dy, R.pz + (R.rzs + 0.0022 * H) * Math.cos(t)]); } r.push(ring); } rib(r, { kind: 'cloth', ck: 'laceColor', fab: 'plain', double: true }, 'Laces'); }
      }
      if (SHD.strap) for (const u of [0.36, 0.5, 0.64]) { const q = Math.round(u * NS), r = []; for (const dq of [-1, 1]) { const ring = []; for (let k = 0; k <= 10; k++) { const p = upPt(q, 0.02 + (Math.PI - 0.04) * k / 10, -o * 0.82); p[1] = sbAt(q) + (p[1] - sbAt(q)) * 0.98; p[2] += dq * 0.0035 * H; ring.push(p); } r.push(ring); } rib(r, { kind: 'cloth', ck: 'shoeColor', fab: 'plain', double: true }, 'ShoeStraps'); }
    }
  }
  /* ---- gloves ---- */
  if (['gloves', 'fingerless', 'long', 'work', 'fire'].includes(S.gloves)) shellF('Gloves', 'gloveColor', v => { const b = dom(v); if (HAND.has(b)) return (S.gloves === 'fingerless' && b !== 8 && b !== 12) ? OUT : 0.01;
    if (S.gloves === 'long' && [6, 7, 10, 11].includes(b)) return (armT(v) - 0.40) * armLen(P[v * 3] > 0 ? 1 : -1);
    if (b === 7 || b === 11) return (along(v, b === 7 ? 7 : 11, b === 7 ? 8 : 12) - 0.82) * J[b === 7 ? 8 : 12].distanceTo(J[b === 7 ? 7 : 11]);
    return OUT; }, 0.0035, { fab: 'leather' });
  if (S.gloves === 'work' || S.gloves === 'fire') { const fire = S.gloves === 'fire';
    if (fire) shellF('GloveGauntlet', 'gloveColor', v => { const b = dom(v); if (b !== 7 && b !== 11) return OUT; const t = along(v, b, b + 1), L = J[b + 1].distanceTo(J[b]); return Math.min(t - 0.56, 0.93 - t) * L; }, 0.0085, { fab: 'leather', sh: .92 });
    for (const s of [1, -1]) { const a = J[s > 0 ? 7 : 11], w = J[s > 0 ? 8 : 12], d = w.clone().sub(a), L2 = d.lengthSq(), ax = d.clone().normalize();
      const alongP = p => ((p[0] - a.x) * d.x + (p[1] - a.y) * d.y + (p[2] - a.z) * d.z) / L2, past = p => (p[0] - w.x) * ax.x + (p[1] - w.y) * ax.y + (p[2] - w.z) * ax.z, mine = p => p[0] * s;
      stripOn(/^Gloves$/, 'GloveKnuckles', [mine, p => past(p) - Y(.048), p => Y(.070) - past(p), p => p[1] - w.y + Y(.003)], Y(fire ? .0042 : .0032), { ck: 'gloveColor', fab: 'leather', sh: .70 });
      stripOn(/^Gloves$/, 'GlovePalm', [mine, p => past(p) - Y(.010), p => Y(.058) - past(p), p => w.y - Y(.004) - p[1]], Y(.0020), { ck: 'gloveColor', fab: 'leather', sh: .82 });
      if (fire) stripOn(/^GloveGauntlet$/, 'GloveReflective', [mine, p => alongP(p) - 0.68, p => 0.735 - alongP(p)], Y(.0012), { kind: 'cloth', c: '#d9dccf', ck: null, tex: false, sh: 1.25 });
      else stripOn(/^Gloves$/, 'GloveCuff', [mine, p => -past(p) - Y(.004), p => Y(.024) + past(p)], Y(.0016), { ck: 'gloveColor', fab: 'knit', sh: .78 }); }
  }
  /* ---- plate carrier: panels are pulled over the dressed chest like a stiff plate, then joined by shoulder straps and a side band ---- */
  const arm = S.armor;
  let vest = null;
  if ((arm && arm !== 'none') || S.kitChest) {
    const padded = !arm || arm === 'none', color = padded ? 'kitPadColor' : 'armorColor';
    const detail = padded ? { tex: false } : { pk: 'armorPattern', ck2: 'armorColor2', fk: 'armorFabric' };
    const hem = Math.max(waist + .006 * H, Y(.583), J[1].y - .010 * H), top = J[3].y - (padded ? .052 : .064) * H, half = Math.min(clamp(J6x * .95, .078 * H, .108 * H), chestHalf * 1.02), T0 = Y(padded ? .016 : .0175);
    const ray = new SliceRaycaster(), under = [skinMesh(), ...partMeshes(/^(Top(B|Tail|Rib|CollarFold)?|Outer.*|Turnout.*|Hoodie(Pocket|Waistband))$/)], reach = outerReach(ray, under, J2z);
    const surf = (x, y, f) => { ray.set(new THREE.Vector3(x, y, f * H), new THREE.Vector3(0, 0, -f)); return ray.intersectObjects(under, false)[0]?.point.z ?? J2z + f * Y(.055); };
    const widthAt = y => half * lerp(1, padded ? .78 : .70, sstepF(J6y - Y(.105), top - Y(.004), y)) * (padded ? lerp(.80, 1, Math.sqrt(sstepF(hem - Y(.002), hem + Y(.045), y))) : 1), NX = padded ? 28 : 20, NY = padded ? 44 : 20, panels = {};
    const ride = (panel, g, name, spec, whole) => { // follows the panel it is fixed to
      g = nonIdxG(g); g.computeVertexNormals(); const a = g.attributes.position, pa = panel.geo.attributes, pp = pa.position.array, sI = new Uint16Array(a.count * 4), sW = new Float32Array(a.count * 4);
      const near = (x, y, z) => { let b = 0, bd = 1e9; for (let i = 0; i < pp.length; i += 3) { const d = (pp[i] - x) ** 2 + (pp[i + 1] - y) ** 2 + (pp[i + 2] - z) ** 2; if (d < bd) { bd = d; b = i / 3; } } return b; };
      let c = null; if (whole) { const m = new THREE.Box3().setFromBufferAttribute(a).getCenter(new THREE.Vector3()); c = near(m.x, m.y, m.z); }
      for (let i = 0; i < a.count; i++) { const v = c ?? near(a.getX(i), a.getY(i), a.getZ(i)); for (let j = 0; j < 4; j++) { sI[i * 4 + j] = pa.skinIndex.array[v * 4 + j]; sW[i * 4 + j] = pa.skinWeight.array[v * 4 + j]; } }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
      parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', fab: 'plain', double: true }, spec)); };
    for (const f of [1, -1]) {
      const X = [], yAt = j => lerp(hem, top, j / NY); let z = [];
      for (let j = 0; j <= NY; j++) { const w = widthAt(yAt(j)), row = []; X.push(Array.from({ length: NX + 1 }, (_, i) => (i / NX * 2 - 1) * w)); for (let i = 0; i <= NX; i++) row.push(f * surf(X[j][i], yAt(j), f)); z.push(row); }
      // pull the panel taut: hollows are bridged and the sides only curve gently around the ribs
      for (let j = 0; j <= NY; j++) { const mid = z[j][NX / 2]; for (let i = 0; i <= NX; i++) z[j][i] = Math.max(z[j][i], mid - Y(.030) * Math.pow(Math.abs(i / NX * 2 - 1), 2.2)); }
      for (let it = 0; it < 90; it++) { const c = z.map(r => r.slice()); for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const h = i && i < NX ? (c[j][i - 1] + c[j][i + 1]) / 2 : -9, v = j && j < NY ? (c[j - 1][i] + c[j + 1][i]) / 2 : -9; z[j][i] = Math.max(c[j][i], h, v); } }
      const base = Y(.0040), thick = (i, j) => { const s = Math.abs(i / NX * 2 - 1), y = yAt(j), d = Math.min((1 - s) * widthAt(y), y - hem, top - y); const q = padded ? (.78 + .30 * Math.sqrt(Math.abs(Math.sin(Math.PI * (y - hem) / Y(.036))))) * (.78 + .22 * sstepF(0, Y(.007), Math.abs(X[j][i]))) : 1; return T0 * q * (.42 + .58 * sstepF(0, Y(padded ? .018 : .013), d)); };
      const outer = z.map((r, j) => r.map((v, i) => [X[j][i], yAt(j), f * (v + base + thick(i, j))])), innerG = z.map((r, j) => r.map((v, i) => [X[j][i], yAt(j), f * (v + base)]));
      if (padded && f > 0) { const scoop = x => Y(.030) * Math.max(0, 1 - (x / (half * .50)) ** 2); for (const G of [outer, innerG]) G.forEach((r, j) => r.forEach(p => { p[1] -= scoop(p[0]) * Math.pow(j / NY, 3); })); }
      const loop = (j, k2 = 1) => [...outer[j].map((p, i) => [p[0], p[1], lerp(innerG[j][i][2], p[2], k2)]), ...innerG[j].slice().reverse()];
      const rows = [loop(0, 0), loop(0), ...Array.from({ length: NY - 1 }, (_, j) => loop(j + 1)), loop(NY), loop(NY, 0)]; if (f > 0) rows.forEach(r => r.reverse());
      const name = f > 0 ? 'VestFront' : 'VestBack'; addSheet(rows, true, name, { ck: color, ...detail }, 16); const panel = parts[parts.length - 1];
      const at = (x, y, lift = 0) => { const v = clamp((y - hem) / (top - hem), 0, 1) * NY, j = Math.min(NY - 1, Math.floor(v)), u = clamp((x / widthAt(y) + 1) / 2, 0, 1) * NX, i = Math.min(NX - 1, Math.floor(u)), q = (a, b) => outer[a][b][2]; return [x, y, lerp(lerp(q(j, i), q(j, i + 1), u - i), lerp(q(j + 1, i), q(j + 1, i + 1), u - i), v - j) + f * lift]; };
      /* frame standing on the panel: x across, y up, z out */
      const stand = (x, y, hw, hh) => { const l = new THREE.Vector3(...at(x - hw, y)), r = new THREE.Vector3(...at(x + hw, y)), lo = new THREE.Vector3(...at(x, y - hh)), hi = new THREE.Vector3(...at(x, y + hh)), up = hi.clone().sub(lo).normalize(), ax = r.sub(l).normalize().multiplyScalar(f), out = new THREE.Vector3().crossVectors(ax, up).normalize(); up.crossVectors(out, ax);
        const c = new THREE.Vector3(...at(x, y)); let push = 0; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) push = Math.max(push, new THREE.Vector3(...at(x + a * hw * .8, y + b * hh * .8)).sub(c).dot(out)); return new THREE.Matrix4().makeBasis(ax, up, out).setPosition(c.addScaledVector(out, push * .75)); };
      panels[f] = { panel, at, stand, outer };
      if (!padded) { // rows of sewn webbing with bar tacks
        const webSpec = { ck: color, ...detail, sh: .80 }, tack = { ck: color, sh: .48, tex: false }, strips = [], tacks = [];
        for (let y = hem + Y(.018); y < top - Y(.012); y += Y(.0235)) { const w = widthAt(y) * .88, line = (d, l) => Array.from({ length: 17 }, (_, i) => at((i / 16 * 2 - 1) * w, y + d, l)); const g = loftG([line(-Y(.0066), Y(.0004)), line(-Y(.0062), Y(.0017)), line(Y(.0062), Y(.0017)), line(Y(.0066), Y(.0004))], false); strips.push(nonIdxG(g));
          for (let x = -Math.floor(w / Y(.0215)) * Y(.0215); x <= w; x += Y(.0215)) tacks.push(nonIdxG(loftG([-1, 1].map(s => [at(x - Y(.0007), y + s * Y(.0056), Y(.0021)), at(x + Y(.0007), y + s * Y(.0056), Y(.0021))]), false))); }
        for (const [list, nm, sp] of [[strips, 'VestWebbing', webSpec], [tacks, 'VestStitch', tack]]) if (list.length) ride(panel, THREE.BufferGeometryUtils.mergeBufferGeometries(list, false), nm, sp);
      }
    }
    vest = { hem, top, front: Math.max(...panels[1].outer.flat().map(p => p[2])), back: Math.min(...panels[-1].outer.flat().map(p => p[2])), halfWidth: half };
    // side band around the ribs
    { const N = 64, lv = (padded ? [.022, .028, .038, .044] : [.014, .030, .048, .066]).map(d => hem + Y(d)), rings = lv.map(y => tautRing(Array.from({ length: N }, (_, i) => reach(i / N * 2 * Math.PI, y)))), ringAt = (q, o) => rings[q].map((r, i) => { const a = i / N * 2 * Math.PI, d = r + Y(o); return [Math.sin(a) * d, lv[q], J2z + Math.cos(a) * d]; });
      const rows = [ringAt(0, .0030), ringAt(0, .0095), ringAt(1, .0115), ringAt(2, .0115), ringAt(3, .0095), ringAt(3, .0030)]; addSheet(rows.slice().reverse(), true, 'VestSideClosure', { ck: color, ...detail, sh: .88 }, 12);
      if (!padded) for (const q of [1, 2]) { const strip = d => ringAt(q, .0128).map(p => [p[0], p[1] + Y(d), p[2]]); addSheet([strip(.0052), strip(-.0052)], true, 'VestWebbing', { ck: color, ...detail, sh: .74 }, 6); } }
    // shoulder straps, over whatever is worn
    { const K = strapKit(/^(Vest|Armor|Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf|Glove|belt)/i), x0 = widthAt(top) - Y(.021), w = Y(padded ? .024 : .032);
      for (const s of [-1, 1]) { const nodes = [], end = f => [.026, .012].map(d => ({ p: new THREE.Vector3(...panels[f].at(s * x0, top - Y(d), Y(.0005))), dir: new THREE.Vector3(0, 0, f), free: 1 }));
        nodes.push(...end(1)); for (const d of [.2, .6, 1]) nodes.push(K.flat(s * x0, lerp(top, K.pivotY, d), true)); for (let i = 1; i < 14; i++) nodes.push(K.over(s * x0, Math.PI * i / 14)); for (const d of [1, .6, .2]) nodes.push(K.flat(s * x0, lerp(top, K.pivotY, d), false)); nodes.push(...end(-1).reverse());
        const line = K.ribbon(K.solve(nodes, Y(.0035)), w, Y(padded ? .0040 : .0075), Y(.0035), 'VestShoulders', { ck: color, ...detail, fab: padded ? 'knit' : 'plain' });
        if (!padded) K.hardware(line[1], [K.box(w * .80, .017, .004, 0, 0, .0012), K.box(w * .46, .007, .003, 0, .002, .0035)], 'VestBuckle', { c: '#24272b' }); } }
    if (!padded && arm !== 'carrier') {
      const F = panels[1], cloth = { ck: color, ...detail }, put = (m, g, name, spec) => { g.applyMatrix4(m); ride(F.panel, g, name, spec, true); };
      const pitch = Math.min(Y(.0475), (widthAt(hem + Y(.04)) * 2 - Y(.006)) / 3), w = pitch - Y(.0035), h = Y(.070), d = Y(.0165);
      for (const q of [-1, 0, 1]) { // rifle magazine pouches, open at the top with a pull strap
        const m = F.stand(q * pitch, hem + Y(.010) + h / 2, w / 2, h / 2), mag = Math.min(w * .74, .064);
        put(m, blockG(w, h, d, 0, 0, d / 2, .006), 'ArmorPouch', { ...cloth, sh: .90 });
        put(m, blockG(mag, .040, .0225, 0, h / 2 + .004, d / 2, .004), 'ArmorMagazine', hardDark); put(m, blockG(mag * 1.05, .008, .025, 0, h / 2 + .026, d / 2, .003), 'ArmorMagazine', hardDark);
        put(m, blockG(w * .30, h * .50, .0030, 0, h * .27, d + .0012, .003), 'ArmorPouchStrap', { ...cloth, sh: .62 }); put(m, blockG(w * .26, .0030, d + .004, 0, h / 2 + .0315, d / 2, .001), 'ArmorPouchStrap', { ...cloth, sh: .62 }); put(m, blockG(w * .26, .034, .0026, 0, h / 2 + .016, d + .0016, .001), 'ArmorPouchStrap', { ...cloth, sh: .62 });
        put(m, blockG(w * .94, .0105, .0026, 0, -h * .18, d + .0006, .001), 'ArmorPouchStrap', { ...cloth, sh: .70 });
      }
      { // radio pouch on the wearer's left, small flat pouch on the right
        const rw = Y(.030), rh = Y(.044), rd = Y(.0165), xr = Math.max(Y(.030), widthAt(top - Y(.03)) - rw / 2 - Y(.004)), m = F.stand(xr, top - Y(.016) - rh / 2, rw / 2, rh / 2);
        put(m, blockG(rw, rh, rd, 0, 0, rd / 2, .006), 'RadioPouch', { ...cloth, sh: .86 }); put(m, blockG(rw * .80, .030, rd * .78, 0, rh / 2 + .006, rd / 2, .004), 'Radio', hardDark); put(m, rodG(.0065, .010, rw * .20, rh / 2 + .024, rd * .5), 'Radio', hardDark); put(m, rodG(.0050, .105, -rw * .24, rh / 2 + .070, rd * .5, .0036), 'Radio', hardDark); put(m, blockG(rw * .34, rh * .9, .003, 0, .004, rd + .0012, .002), 'ArmorPouchStrap', { ...cloth, sh: .62 });
        const aw = Y(.044), ah = Y(.030), ad = Y(.0075), m2 = F.stand(-Math.max(Y(.020), widthAt(top - Y(.03)) - aw / 2 - Y(.004)), top - Y(.018) - ah / 2, aw / 2, ah / 2);
        put(m2, blockG(aw, ah, ad, 0, 0, ad / 2, .005), 'AdminPouch', { ...cloth, sh: .88 }); put(m2, blockG(aw * .98, ah * .34, .0030, 0, ah * .33, ad + .001, .003), 'ArmorPouchStrap', { ...cloth, sh: .76 });
      }
    }
  }

  if (arm === 'heavy') {
    const look = { pk: 'armorPattern', ck2: 'armorColor2', fk: 'armorFabric' };
    shellF('ArmorPad', 'armorColor', v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1]; if (![5, 6, 9, 10].includes(b)) return OUT; return Math.min(x - J6x * .98, J6x + Y(.062) - x, y - J6y + Y(.026)); }, 0.030, { ...look, sh: .92 });
    shellF('ArmorPadTrim', 'armorColor', v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1]; if (![6, 10].includes(b)) return OUT; return Math.min(x - J6x - Y(.030), J6x + Y(.048) - x, y - J6y + Y(.030)); }, 0.034, { ...look, sh: .68 });
    const N = 56, ring = (dy, o) => { const r = tautRing(Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI; return neckReach(a, J3y + Y(.010 - .012 * Math.cos(a) + dy)); })); return r.map((q, i) => { const a = i / N * 2 * Math.PI; return [Math.sin(a) * (q + Y(o)), J3y + Y(.010 - .012 * Math.cos(a) + dy), neckAxisZ + Math.cos(a) * (q + Y(o))]; }); };
    addSheet([ring(-.018, .014), ring(-.020, .024), ring(-.006, .025), ring(.012, .022), ring(.021, .017), ring(.019, .012), ring(0, .011)].reverse(), true, 'ArmorCollar', { ck: 'armorColor', ...look, sh: .9 }, 14);
    shellF('ArmorShoulderStrap', 'armorColor', v => { const b = dom(v), x = Math.abs(P[v * 3]), y = P[v * 3 + 1], z = P[v * 3 + 2]; if (![2, 3, 5, 6, 9, 10].includes(b)) return OUT; return Math.min(Y(.017) - Math.abs(z - J[5].z), y - (J6y - Y(.006)), x - Y(.045), J6x * 1.05 - x); }, 0.040, { ...look, sh: .62 });
  }  /* ---- knee and elbow pads: soft base shaped to the dressed limb, hard cap and two straps ---- */
  const limbPad = (s, knee, built = null) => {
    const c = J[knee ? (s > 0 ? 14 : 17) : (s > 0 ? 7 : 11)], a = J[knee ? (s > 0 ? 13 : 16) : (s > 0 ? 6 : 10)], b = J[knee ? (s > 0 ? 15 : 18) : (s > 0 ? 8 : 12)], name = (built ? (knee ? 'KneeInsert' : 'ElbowInsert') : (knee ? 'KneePad' : 'ElbowPad')) + (s > 0 ? 'L' : 'R');
    const axis = knee ? 1 : 0, reachOut = Y(.085), near = Y(.10), mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), caster = new SliceRaycaster();
    const worn = [res.parts[0], ...parts.filter(p => (knee ? /^(Bottom(B|KneePanel|Hem)?|wrapBottom)$/ : /^(Top(B|Sleeve.*)?|Outer.*|Turnout.*|sleeve[LR])$/).test(p.name))].map(p => { const g = p.geo, pos = g.attributes.position, ix = g.index, keep = []; for (let i = 0; i < ix.count; i += 3) { const v = [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)]; if (v.every(q => pos.getX(q) * s > 0 && Math.abs(pos.getComponent ? pos.getComponent(q, axis) : pos.array[q * 3 + axis] - c.getComponent(axis)) < near)) keep.push(...v); } const o = new THREE.BufferGeometry(); o.setAttribute('position', pos); o.setIndex(keep); return new THREE.Mesh(o, mat); }).filter(m => m.geometry.index.count);
    /* t runs along the limb (away from the body), th around it from the middle of the pad */
    const centre = t => { const q = t < 0 ? a : b, f = clamp(Math.abs(t) / Math.max(.01, Math.abs(q.getComponent(axis) - c.getComponent(axis))), 0, 1); return c.clone().lerp(q, f); };
    const dirOf = th => knee ? new THREE.Vector3(Math.sin(th), 0, Math.cos(th)) : new THREE.Vector3(0, Math.sin(th), -Math.cos(th));
    const rad = (t, th) => { const o = centre(t), d = dirOf(th); caster.set(o.clone().addScaledVector(d, reachOut * 2), d.clone().negate()); const hit = caster.intersectObjects(worn, false)[0]; return hit && hit.distance < reachOut * 2 ? reachOut * 2 - hit.distance : Y(knee ? .034 : .024); };
    const at = (t, th, r) => { const p = centre(t).addScaledVector(dirOf(th), r); return [p.x, p.y, p.z]; };
    const L = Y(knee ? .044 : .036), W = knee ? 1.22 : 1.30, NT = 14, NA = 18, NR = 48;
    const rings = Array.from({ length: NT + 1 }, (_, j) => { const t = lerp(-L, L, j / NT); return tautRing(Array.from({ length: NR }, (_, i) => rad(t, i / NR * 2 * Math.PI))); });
    const rAt = (t, th) => { const v = clamp((t + L) / (2 * L), 0, 1) * NT, j = Math.min(NT - 1, Math.floor(v)), u = ((th / (2 * Math.PI)) % 1 + 1) % 1 * NR, i = Math.floor(u) % NR, n = (i + 1) % NR, e = u - Math.floor(u); return lerp(lerp(rings[j][i], rings[j][n], e), lerp(rings[j + 1][i], rings[j + 1][n], e), v - j); };
    const soft = built ? { ck: built, fab: 'ripstop', sh: .92 } : { ck: 'kitPadColor', fab: 'ripstop' }, rows = [];
    for (let j = -1; j <= NT + 1; j++) { const q = clamp(j, 0, NT), v = q / NT * 2 - 1, cap = j < 0 || j > NT ? 0 : 1, w = W * (.80 + .20 * Math.pow(Math.max(0, 1 - v * v), .5)), front = [], back = [];
      for (let i = 0; i <= NA; i++) { const u = i / NA * 2 - 1, th = u * w, r = rAt(v * L, th) + Y(.0030), edge = Math.min((1 - Math.abs(u)) * w * Y(.045), (1 - Math.abs(v)) * L), t = cap * Y(built ? .0040 : .0090) * (.35 + .65 * sstepF(0, Y(.010), edge)); front.push(at(v * L, th, r + t)); back.unshift(at(v * L, th, r)); }
      rows.push([...front, ...back]); }
    const flip = knee ? s * 0 + 1 : s; if (flip > 0) rows.forEach(r => r.reverse()); addSheet(rows, true, name, soft, 14);
    // hard cap: a rounded shield with two raised ribs
    { const R = 9, M = 40, cw = knee ? .74 : .74, ch = L * .80, cr = []; for (let j = 0; j <= R + 1; j++) { const q = Math.min(j, R) / R, row = []; for (let i = 0; i < M; i++) { const p = i / M * 2 * Math.PI, ca = Math.cos(p), sa = Math.sin(p), sq = .62, x = Math.sign(ca) * Math.pow(Math.abs(ca), sq) * q, y = Math.sign(sa) * Math.pow(Math.abs(sa), sq) * q, dome = (built ? .45 : 1) * (j > R ? .0085 : .0125 + .0085 * Math.sqrt(Math.max(0, 1 - .92 * q * q))), rib = .0022 * (sstepF(.10, 0, Math.abs(Math.abs(y) - .42)) * sstepF(.95, .6, Math.abs(x))); row.push(at(y * ch, x * cw, rAt(y * ch, x * cw) + Y(dome + rib))); } cr.push(row); }
      if (flip > 0) cr.forEach(r => r.reverse()); addSheet(cr, true, name + 'Cap', built ? { ck: built, fab: 'ripstop', sh: .80 } : { kind: 'hard', fab: 'none', c: '#25282c' }, 14); }
    if (!built) for (const t of [-L * .70, L * .74]) { const band = [[-1, .0022], [-1, .0042], [1, .0042], [1, .0022]].map(([e, o]) => Array.from({ length: NR }, (_, i) => { const th = i / NR * 2 * Math.PI, tt = t + e * Y(.0068); return at(tt, th, rAt(tt, th) + Y(o)); })); if (flip > 0) band.reverse(); addSheet(band, true, name + 'Strap', { c: '#1f2124', fab: 'webbing' }, 14); }
    mat.dispose();
  };
  const shape = (name, color, bone, center, dimensions, hard = false) => {
    const mesh = hard ? new THREE.BoxGeometry(1, 1, 1) : new THREE.SphereGeometry(0.5, 14, 8);
    mesh.scale(...dimensions.map(value => value * H));
    mesh.translate(center.x, center.y, center.z);
    rigidB(mesh, name, { ck: color, tex: false, fab: 'none', kind: hard ? 'hard' : 'cloth' }, bone);
  };
  for (const [left, knee, elbow, hand, foot] of [[true, 14, 7, 8, 15], [false, 17, 11, 12, 18]]) {
    const side = left ? 1 : -1, suffix = left ? 'L' : 'R';
    if (S.kitPadKnees || S.bottom === 'paintball' || ['knees', 'both'].includes(S.pads)) limbPad(side, true);
    if (S.kitPadElbows || S.top === 'jersey' || ['elbows', 'both'].includes(S.pads)) limbPad(side, false);
    else if (combatTop) limbPad(side, false, 'topColorB');

    if (combatPants && !(S.kitPadKnees || ['knees', 'both'].includes(S.pads))) limbPad(side, true, 'bottomColor');
    if (combatTop) { // pocket on the upper sleeve, with a flap and a hook-and-loop panel for patches
      const sleeveM = partMeshes(/^Top(B)?$/), rc = new SliceRaycaster(), A0 = J[left ? 6 : 10], E0 = J[left ? 7 : 11];
      const at = (u, w, o) => { const x = lerp(A0.x, E0.x, u), y0 = lerp(A0.y, E0.y, u), z0 = lerp(A0.z, E0.z, u) + w; rc.set(new THREE.Vector3(x, y0 + Y(.2), z0), new THREE.Vector3(0, -1, 0)); const h = rc.intersectObjects(sleeveM, false)[0]; return [x, (h ? h.point.y : y0 + Y(.03)) + o, z0]; };
      const patch = (u0, u1, w0, w1, lift, name, spec, bulge = 0) => { const rows = []; for (let j = 0; j <= 8; j++) { const row = []; for (let i = 0; i <= 8; i++) { const e = Math.min(i, 8 - i, j, 8 - j) / 4; row.push(at(lerp(u0, u1, i / 8), lerp(w0, w1, j / 8), lift + bulge * Math.min(1, e * 1.6))); } rows.push(row); }
        addSkinned(loftG(rows, false), name, spec); };
      const W = Y(.026); patch(.14, .36, -W, W, Y(.0022), 'SleevePocket', { ck: 'topColorB', fab: 'ripstop', double: true, sh: .94 }, Y(.0035));
      patch(.14, .21, -W * 1.06, W * 1.06, Y(.0062), 'SleevePocket', { ck: 'topColorB', fab: 'ripstop', double: true, sh: .84 });
      patch(.235, .335, -W * .72, W * .72, Y(.0060), 'SleeveVelcro', { ck: 'topColorB', fab: 'none', tex: false, double: true, sh: .62 });
      sleeveM.forEach(m => m.material.dispose()); }
    if (S.gloves !== 'none') {
      shape('GloveGrip' + suffix, 'gloveColor', hand, J[hand].clone().add(new THREE.Vector3(side * 0.019 * H, 0, 0.014 * H)), [0.051, 0.026, 0.010]);
      shape('GloveClosure' + suffix, 'kitPadColor', hand, J[hand].clone().add(new THREE.Vector3(-side * 0.010 * H, 0, 0.017 * H)), [0.027, 0.014, 0.008], true);
    }
    if (['boots', 'kneeboot', 'hightop', 'sneakers'].includes(S.shoes)) {
      const joint = J[foot];
      if (S.shoes === 'boots' || S.shoes === 'kneeboot') {
        for (const offset of [0.018, 0.038, 0.058]) {
          shape('BootTread' + suffix, 'soleColor', foot, new THREE.Vector3(joint.x, 0.004 * H, joint.z + offset * H), [0.052, 0.008, 0.014], true);
        }
        shape('BootToe' + suffix, 'shoeColor', foot, new THREE.Vector3(joint.x, 0.025 * H, joint.z + 0.061 * H), [0.059, 0.045, 0.044]);
      }
    }
  }
  if (S.belt !== 'none' || S.kitPodBelt || (S.beltKit && S.beltKit !== 'none') || S.holster !== 'none' || S.slimHolster !== 'none') {
    const buckleY = (skirtBeltY !== null ? skirtBeltY : waist) - Y(0.007);
    const face = beltFront ?? (zSurf(0, buckleY, true, lowerSet) ?? J[0].z);
    const by=buckleY+Y(S.beltHeight||0),bz=face+Y(.006),bk=S.beltBuckle==='auto'?({belt:'legacy',classic:'rounded',webbing:'roller',expbelt:'double',modular:'release',dropbelt:'release',duty:'clamp',studded:'rectangle',futurebelt:'future'}[S.belt]||'rectangle'):S.beltBuckle;
    if(bk==='legacy')shape('BeltBuckle','zipColor',0,new THREE.Vector3(0,by,face+Y(.004)),[.027,.017,.006],true);
    else {const box=(x,y,w,h)=>{const g=new THREE.BoxGeometry(Y(w),Y(h),Y(.006));g.translate(Y(x),by+Y(y),bz);rigidB(g,'BeltBuckle',{kind:'hard',ck:'beltHardware'},0);};if(bk==='roller'){for(const x of [-.021,.021])box(x,0,.004,.034);for(const y of [-.0155,.0155])box(0,y,.046,.004);const g=new THREE.CylinderGeometry(Y(.0032),Y(.0032),Y(.029),10);g.translate(Y(.014),by,bz+Y(.002));rigidB(g,'BeltBuckle',{kind:'hard',ck:'beltHardware'},0);}else if(bk==='clamp'){box(0,0,.052,.034);for(const x of [-.021,.021])box(x,0,.006,.040);box(0,0,.030,.004);}else if(bk==='release'){box(0,0,.034,.028);for(const x of [-.022,.022])box(x,0,.010,.020);box(0,0,.006,.034);}else if(bk==='rounded'){box(-.004,0,.020,.0035);const g=new THREE.TorusGeometry(Y(.016),Y(.003),8,24);g.scale(1.3,1,1);g.translate(0,by,bz);rigidB(g,'BeltBuckle',{kind:'hard',ck:'beltHardware'},0);}else if(['plate','future'].includes(bk)){box(0,0,.049,.031);if(bk!=='plate')box(0,0,.008,.038);}else{for(const x of [-.022,.022])box(x,0,.005,.035);for(const y of [-.016,.016])box(0,y,.044,.005);box(0,0,.035,.003);if(bk==='double')box(0,.009,.035,.003);}}

  }
  if (S.kitPodBelt) {
    /* paint pods with lids standing in a padded holder on the back of the belt */
    const back = zSurf(0, waist - Y(0.012), false, lowerSet) ?? J[0].z, yc = waist - Y(0.030), zc = back - Y(0.030);
    const holder = rbox(Y(0.150), Y(0.060), Y(0.046), Y(0.012)); holder.translate(0, yc, zc); rigidB(holder, 'PaintPodHolder', { kind: 'cloth', ck: 'kitPadColor', fab: 'ripstop' }, 0);
    const tubes = [], lids = [];
    for (const x of [-0.051, -0.017, 0.017, 0.051]) { const tilt = x / 0.051 * 0.10;
      const t = new THREE.CylinderGeometry(Y(0.0145), Y(0.0135), Y(0.100), 14); t.translate(0, Y(0.050), 0); t.rotateZ(-tilt); t.translate(Y(x), yc - Y(0.024), zc - Y(0.004)); tubes.push(t);
      const l = new THREE.CylinderGeometry(Y(0.0160), Y(0.0160), Y(0.012), 14); l.translate(0, Y(0.105), 0); l.rotateZ(-tilt); l.translate(Y(x), yc - Y(0.024), zc - Y(0.004)); lids.push(l); }
    rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(tubes), 'PaintPod', { kind: 'hard', c: '#d9dee4' }, 0);
    rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(lids), 'PaintPodLid', { kind: 'hard', ck: 'kitPadColor' }, 0);
  }
  /* ---- belt pouches: each one is drawn flat (x across, y up, z out) and stood on the belt ---- */
  if (S.beltKit && S.beltKit !== 'none') {
    const list = [], all = S.beltKit === 'full', by = (skirtBeltY !== null ? skirtBeltY : waist) + Y(S.beltHeight || 0) - Y(.0085), zc = J[0].z; let n = 0;
    if (S.beltKit === 'mags' || all) list.push(['mag', .17], ['mag', .27], ['pmag', .365]);
    if (S.beltKit === 'shells' || all) list.push(['shells', all ? .66 : .24]);
    if (S.beltKit === 'med' || all) list.push(['med', all ? -.84 : .70]);
    const cloth = { kind: 'cloth', ck: 'kitPadColor', fab: 'ripstop', double: true }, dark = { ...cloth, sh: .64 };
    for (const [type, turn] of list) {
      const a = turn * Math.PI, id = 'BeltKit' + n++, r = (zSurf(0, by, a < Math.PI / 2 && a > -Math.PI / 2, lowerSet) !== null ? Y(.10) : Y(.10)), m = new THREE.Matrix4().makeRotationY(a).setPosition(Math.sin(a) * r, by, zc + Math.cos(a) * r);
      const put = (g, spec) => { g.applyMatrix4(m); rigidB(g, id, spec, 0); };
      if (type === 'mag') { const w = .074, h = .112, d = .031, y = -.030; put(blockG(w, h, d, 0, y, d / 2, .008), cloth); put(blockG(w * 1.03, .036, d + .005, 0, y + h / 2 - .010, d / 2, .006), { ...cloth, sh: .88 }); put(blockG(w * .30, .046, .003, 0, y + h / 2 - .030, d + .0035, .003), dark); put(blockG(w, .009, .0022, 0, y - h * .24, d + .0006, .001), dark); }
      else if (type === 'pmag') { const w = .034, h = .082, d = .024; for (const s of [-1, 1]) { put(blockG(w, h, d, s * .0185, -.016, d / 2, .006), cloth); put(blockG(.026, .034, .015, s * .0185, .030, d / 2, .003), hardDark); put(blockG(.029, .006, .018, s * .0185, .049, d / 2, .002), hardDark); put(blockG(w * .4, .036, .0026, s * .0185, .006, d + .001, .002), dark); } }
      else if (type === 'shells') { const w = .150; put(blockG(w, .050, .006, 0, -.004, .003, .004), cloth); for (let i = 0; i < 6; i++) { const x = (i - 2.5) * .0235; put(rodG(.0101, .046, x, .008, .0165), shellRed); put(rodG(.0105, .015, x, -.0225, .0165), brassSpec); put(rodG(.0115, .0022, x, -.030, .0165), brassSpec); put(blockG(.0232, .017, .0025, x, .004, .0278, .001), dark); } }
      else { const w = .118, h = .098, d = .046; put(blockG(w, h, d, 0, -.014, d / 2, .012), cloth); put(blockG(w * 1.02, .040, d + .004, 0, .019, d / 2, .010), { ...cloth, sh: .9 }); for (const s of [-1, 1]) put(blockG(.016, .058, .003, s * .036, .004, d + .003, .002), dark); put(blockG(.012, .036, .0016, 0, -.030, d + .0008, .001), { kind: 'cloth', c: '#b23a33', tex: false }); put(blockG(.036, .012, .0016, 0, -.030, d + .0009, .001), { kind: 'cloth', c: '#b23a33', tex: false }); }
    }
  }
  /* ---- patch / name tape and graphic / logo (image decals on the chest or back) ---- */
  for (const slot of ['patch', 'gfx']) {
    const gx = slot === 'gfx', ptex = patchCanvas(S, slot);
    if (!ptex) continue;
    const size = gx ? (S.gfxSize || 16) : (S.patchSize || 8), pos2 = gx ? (S.gfxPos || 'chestC') : (S.patchPos || 'chestL'), asp = ptex.width / ptex.height, pw = size / 100 * k * (asp > 1 ? 1 : asp), ph = pw / asp, back = pos2 === 'back';
    const sleeve = pos2 === 'sleeveL' || pos2 === 'sleeveR', sleeveBone = pos2 === 'sleeveL' ? 6 : 10;
    const sleeveCenter = J[sleeveBone].clone().lerp(J[sleeveBone + 1], 0.29);
    let cx0 = sleeve ? sleeveCenter.x : pos2 === 'chestL' ? 0.07 * H : pos2 === 'chestR' ? -0.07 * H : 0, cy0 = sleeve ? sleeveCenter.y : pos2 === 'belly' ? Y(0.625) : back ? Y(gx ? 0.725 : 0.74) : Y(gx && pos2 === 'chestC' ? 0.722 : 0.742); const zoff = (sleeve ? (T ? T.o + (topShape ? 0.0034 : 0.009) : 0.007) : arm && arm !== 'none' ? 0.043 : (T ? T.o + (topShape ? 0.0030 : 0.008) + (gx ? 0.0012 : 0) : 0.006));
    if (pos2.startsWith('chest')) {
      const side = pos2 === 'chestL' ? 1 : pos2 === 'chestR' ? -1 : 0;
      [cx0,cy0] = chestAnchor(side,S[slot+'X'],S[slot+'Y'],pw,ph,T ? Math.max(J[1].y,Y(T.hem)) : J[1].y,J3y-0.012*H);
    }
    if (vest && !sleeve && pos2 !== 'belly') {
      const width = Math.min(pw, vest.halfWidth * 1.8);
      const height = Math.min(ph, (vest.top - vest.hem) * 0.78);
      const x = clamp(cx0, -vest.halfWidth + width / 2, vest.halfWidth - width / 2);
      const y = clamp(cy0, vest.hem + height / 2, vest.top - height / 2);
      const plane = new THREE.PlaneGeometry(width, height, 4, 4);
      if (back) plane.rotateY(Math.PI);
      plane.translate(x, y, back ? vest.back - 0.002 * H : vest.front + 0.003 * H);
      addSkinned(plane, gx ? 'VestGraphic' : 'VestPatch', { ck: 'topColor', tex: false, decal: slot });
      const geo = parts[parts.length - 1].geo;
      const positions = geo.attributes.position;
      const uv = new Float32Array(positions.count * 2);
      for (let vertex = 0; vertex < positions.count; vertex++) {
        uv[vertex * 2] = (back ? -1 : 1) * (positions.getX(vertex) - x) / width + 0.5;
        uv[vertex * 2 + 1] = (positions.getY(vertex) - y) / height + 0.5;
      }
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      continue;
    }
    const uvf = (x, y) => [((back ? -1 : 1) * (x - cx0)) / pw + 0.5, (y - cy0) / ph + 0.5];
    const sizeBefore = parts.length;
    shellF(gx ? 'Graphic' : 'Patch', 'topColor', v => { const b = dom(v); if ((sleeve ? b !== sleeveBone || !T || T.sl < 0 : !torsoBone(b)) || (back ? P[v * 3 + 2] > J2z : P[v * 3 + 2] < J2z)) return OUT; return Math.min(pw / 2 - Math.abs(P[v * 3] - cx0), ph / 2 - Math.abs(P[v * 3 + 1] - cy0)); }, zoff, { tex: false, decal: gx ? 'gfx' : 'patch' });
    if (parts.length > sizeBefore) { const g = parts[parts.length - 1].geo, pa = g.attributes.position.array, uv = new Float32Array(pa.length / 3 * 2); for (let i = 0; i < pa.length / 3; i++) { const q = uvf(pa[i * 3], pa[i * 3 + 1]); uv[i * 2] = q[0]; uv[i * 2 + 1] = q[1]; } g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
  }
  /* ---- head: eyewear and headgear (rigid on the head bone) ---- */
  const hh = B.headTop - B.headBot, cy = (B.headTop + B.headBot) / 2, cz = (B.headZ0 + B.headZ1) / 2 - 0.004 * H, rx = B.headHalfW + 0.004, ry = hh / 2 * 1.02, rz = (B.headZ1 - B.headZ0) / 2;
  const rigid = (g, name, spec, bone = 4) => { const n = g.attributes.position.count, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4); for (let i = 0; i < n; i++) { sI[i * 4] = bone; sW[i * 4] = 1; } g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.computeVertexNormals(); if ((spec.kind || 'cloth') === 'cloth' && !g.attributes.color) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); parts.push(Object.assign({ geo: g, name }, spec)); };
  const merge = gs => { const m = THREE.BufferGeometryUtils.mergeBufferGeometries(gs.map(g => { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k); return n; })); const c = m.attributes.position.count; m.setIndex(Array.from({ length: c }, (_, i) => i)); return m; };
  const dome = (sx, sy, sz, th, y0 = cy, z0 = cz) => { const g = new THREE.SphereGeometry(1, 36, 20, 0, Math.PI * 2, 0, Math.PI * th); g.scale(sx, sy, sz); g.translate(0, y0, z0); return g; };
  const disc = (sx, sz, y, z, h = 0.004 * k) => { const g = new THREE.CylinderGeometry(1, 1, h, 40); g.scale(sx, 1, sz); g.translate(0, y, z); return g; };
  const hg = S.headgear;
  const helmet = ['army','fire','hardhat'].includes(hg), CF = hg === 'cap' && S.capBack ? Math.PI : 0;
  const eyeYc = (() => { const ep = res.parts[1].geo.attributes.position.array; let y = 0; for (let i = 1; i < ep.length; i += 3) y += ep[i]; return y / (ep.length / 3); })();
  const thFor = lv => Math.acos(Math.max(-1, Math.min(1, (lv - cy) / ry))) / Math.PI;
  const lvl = eyeYc + (HAT_LVL[hg] === undefined ? 0.02 : HAT_LVL[hg]) * H, TH = thFor(lvl);
  if (HOOD_ON(S)) {
    /* a hood is measured over the head and hair along rays from the middle of the head, relaxed into one smooth shell, with an opening for the face */
    const hairList = res.parts.filter(p => /^Hair/i.test(p.name || '')).map(p => new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const headSkin = (() => { const g = res.parts[0].geo, p = g.attributes.position, ix = g.index.array, keep = [], y0 = J3y - 0.07 * H; for (let t = 0; t < ix.length; t += 3) if (p.getY(ix[t]) > y0 && p.getY(ix[t + 1]) > y0 && p.getY(ix[t + 2]) > y0) keep.push(ix[t], ix[t + 1], ix[t + 2]); const o = new THREE.BufferGeometry(); o.setAttribute('position', p); o.setIndex(keep); return new THREE.Mesh(o, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); })();
    const addHooded = (g, name, spec) => { g = nonIdxG(g); g.computeVertexNormals(); const n = g.attributes.position.count, pa = g.attributes.position.array, sI = new Uint16Array(n * 4), sW = new Float32Array(n * 4), yH = B.headBot + 0.010 * H, yC = J3y - 0.030 * H;
      for (let q = 0; q < n; q++) { const y = pa[q * 3 + 1], h = sstepF(yC, yH, y), c = 1 - sstepF(yC - 0.035 * H, yC + 0.005 * H, y); sI.set([4, 3, 2, 0], q * 4); const w4 = h, w2 = c * (1 - h), w3 = Math.max(0, 1 - w4 - w2); sW.set([w4, w3, w2, 0], q * 4); }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(sI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sW, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(wearCol(g), 3));
      parts.push(Object.assign({ geo: finishTex(g, true), name, kind: 'cloth', fab: 'plain', double: true }, spec)); };
    const hoodLoft = (name, ck, open, off, fab, volume, elMin, rimR) => {
      const caster = new SliceRaycaster(), list = [headSkin, ...hairList], c0 = new THREE.Vector3(0, cy, cz), NE = 26, NA = 60, M = 96;
      const els = Array.from({ length: NE + 1 }, (_, j) => lerp(elMin, Math.PI / 2 - 0.03, j / NE)), dirOf = (a, el) => new THREE.Vector3(Math.cos(el) * Math.sin(a), Math.sin(el), Math.cos(el) * Math.cos(a));
      const RM = 0.105 * H, GA = 48, GE = 24, bins = Array.from({ length: GA * GE }, () => []), azOf = v => Math.atan2(v.x, v.z), elOf = v => Math.asin(clamp(v.y / (v.length() || 1), -1, 1));
      /* triangles near the head, sorted into bins by direction from the middle of the head, so each ray tests only its own bin */
      for (const m of list) { const p = m.geometry.attributes.position, ix = m.geometry.index ? m.geometry.index.array : null, n = ix ? ix.length : p.count;
        for (let t = 0; t < n; t += 3) { const vs = [0, 1, 2].map(e => { const i = ix ? ix[t + e] : t + e; return new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); }), rel = vs.map(v => v.clone().sub(c0)); if (Math.min(...rel.map(v => v.length())) > RM * 1.15) continue;
          const az = rel.map(azOf), el = rel.map(elOf); let a0 = Math.min(...az), a1 = Math.max(...az); const wrap = a1 - a0 > Math.PI; const e0 = Math.floor((Math.min(...el) + Math.PI / 2) / Math.PI * GE), e1 = Math.floor((Math.max(...el) + Math.PI / 2) / Math.PI * GE);
          const cols = []; if (wrap || Math.max(...el) > 1.35) for (let i = 0; i < GA; i++) cols.push(i); else for (let i = Math.floor((a0 + Math.PI) / (2 * Math.PI) * GA); i <= Math.floor((a1 + Math.PI) / (2 * Math.PI) * GA); i++) cols.push(((i % GA) + GA) % GA);
          for (let e = Math.max(0, e0); e <= Math.min(GE - 1, e1); e++) for (const i of cols) bins[e * GA + i].push(vs); } }
      const ray = new THREE.Ray(), hitP = new THREE.Vector3();
      const reach = dv => { const i = ((Math.floor((azOf(dv) + Math.PI) / (2 * Math.PI) * GA) % GA) + GA) % GA, e = clamp(Math.floor((elOf(dv) + Math.PI / 2) / Math.PI * GE), 0, GE - 1); ray.set(c0, dv); let best = 0;
        for (const [a, b, c] of bins[e * GA + i]) if (ray.intersectTriangle(a, b, c, false, hitP)) { const d = hitP.distanceTo(c0); if (d <= RM && d > best) best = d; } return best; };
      const Rt = els.map(el => Array.from({ length: NA }, (_, i) => reach(dirOf(i / NA * 2 * Math.PI, el))));
      for (let j = 0; j <= NE; j++) for (let i = 0; i < NA; i++) if (!Rt[j][i]) Rt[j][i] = j ? Rt[j - 1][i] : 0.06 * H;
      for (const row of Rt) for (let i = 0; i < NA; i++) row[i] += off * H;
      for (let it = 0; it < 40; it++) for (let j = 0; j <= NE; j++) for (let i = 0; i < NA; i++) Rt[j][i] = Math.max(Rt[j][i], (Rt[j][(i + NA - 1) % NA] + Rt[j][(i + 1) % NA]) / 2);
      for (let it = 0; it < 3; it++) for (let j = 1; j < NE; j++) Rt[j] = Rt[j].map((r, i) => (Rt[j - 1][i] + 2 * r + Rt[j + 1][i]) / 4);
      for (let j = NE - 5; j <= NE; j++) { const mean = Rt[j].reduce((s, r) => s + r, 0) / NA, f = sstepF(NE - 5, NE, j); Rt[j] = Rt[j].map(r => lerp(r, mean, f)); }
      const rAt = (j, a) => { const f = ((a / (2 * Math.PI)) % 1 + 1) % 1 * NA, i = Math.floor(f) % NA; return lerp(Rt[j][i], Rt[j][(i + 1) % NA], f - Math.floor(f)); };
      const swell = (a, el) => (volume || 0) * H * lerp(0.25 + 0.75 * Math.max(0, -Math.cos(a)), 0.6, sstepF(0.9, 1.5, el)) * sstepF(-0.35, 0.35, el);
      const at = (j, a) => { const dv = dirOf(a, els[j]), r = rAt(j, a) + swell(a, els[j]); return c0.clone().addScaledVector(dv, r); };
      const inside = p => { const fx = p.x / (open[0] * H), fy = (p.y - (eyeYc - open[2] * H)) / (open[1] * H); return p.z > cz && fx * fx + fy * fy < 1; };
      const gaps = els.map((el, j) => { if (!inside(at(j, 0))) return 0; let lo = 0, hi = Math.PI * 0.75; for (let s = 0; s < 14; s++) { const m = (lo + hi) / 2; if (inside(at(j, m))) lo = m; else hi = m; } return lo; });
      let rows = els.map((el, j) => Array.from({ length: M + 1 }, (_, u) => at(j, gaps[j] + (2 * Math.PI - 2 * gaps[j]) * u / M).toArray()));
      { /* below the head the hood runs down round the neck into the collar */
        const yN = J3y - Y(.056), skirt = [];
        for (let s = 1; s <= 7; s++) { const t = s / 7; skirt.push(rows[0].map(([x, y, z]) => { const a = Math.atan2(x, z - neckAxisZ), yy = lerp(y, Math.min(y - Y(.01), yN), t), rN = neckReach(Math.min(a, 2 * Math.PI - a) === a ? a : a, Math.max(yy, J3y - Y(.020))) + off * H + Y(.006) + t * t * Y(.036), r0 = Math.hypot(x, z - neckAxisZ), rr = Math.max(lerp(r0, rN, sstepF(0, 1, t)), rN); return [Math.sin(a) * rr, yy, neckAxisZ + Math.cos(a) * rr]; })); }
        rows = [...skirt.reverse(), ...rows]; }
      addHooded(loftG(rows, false), name, { ck, fab, double: true, sh: .95 });
      const js = gaps.map((g, j) => g > 0 ? j : -1).filter(j => j >= 0);
      if (js.length > 1) { const edge = [...js.map(j => at(j, gaps[j])), ...js.slice().reverse().map(j => at(j, 2 * Math.PI - gaps[j]))].map(p => p.add(p.clone().sub(c0).setLength(rimR * 0.4)));
        addHooded(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge, true), 96, rimR, 8, true), name + 'Hem', { ck, fab: 'knit', sh: .86 }); }
    };
    if (S.fireHood === 'on') hoodLoft('FireHood', 'fireHoodColor', [0.040, 0.050, 0.018], 0.004, 'knit', 0, -0.85, 0.0028 * H);
    if (S.hoodUp && ['hoodie', 'rainjacket'].includes(S.top) && !['army', 'fire', 'hardhat', 'police', 'cowboy', 'tophat'].includes(hg) && S.mechHead !== 'helmet') {
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].name === 'HoodieRestingHood') parts.splice(i, 1);
      hoodLoft('HoodUp', 'topColor', [0.046, 0.056, 0.019], S.fireHood === 'on' ? 0.016 : 0.010, S.top === 'rainjacket' ? 'ripstop' : 'knit', 0.016, -0.72, 0.0030 * H);
      if (S.top === 'hoodie') { const cords = []; for (const sx of [-1, 1]) { const x = sx * 0.030 * H, y0 = eyeYc - 0.098 * H, z0 = B.headZ1 - 0.012 * H; cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(x, y0, z0), new THREE.Vector3(x * 1.05, y0 - 0.035 * H, z0 + 0.004 * H), new THREE.Vector3(x * 1.1, y0 - 0.075 * H, z0 + 0.010 * H)]), 12, 0.0016 * H, 6, false)); } rigid(merge(cords), 'HoodDrawstring', { kind: 'cloth', ck: 'topColor', sh: .8 }, 2); }
    }
  }
  if (hg && hg !== 'none') {
    const d = 0.006 * k, hd = 0.008 * k, brimY = lvl, fz = B.headZ1;
    let gs = [], kind = 'cloth';
    const thick = { bandana: 0.008, beret: 0.009, bucket: 0.009, beanie: 0.011, ninja: 0.009, cap: 0.009, police: 0.009, cowboy: 0.009, tophat: 0.009, bunny: 0.007 }[hg] || 0.014;
    if (hg === 'hardhat' || hg === 'fire' || hg === 'army') kind = 'hard';
    const band = { headband: [0.038, 0.013], visor: [0.03, 0.012] }[hg];
    const angV = v => Math.atan2(P[v * 3], P[v * 3 + 2] - cz);
    if (hg === 'ninja') shellF('HeadgearShell', 'headColor', v => { const b = dom(v); if (b !== 4 && b !== 3) return OUT; const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2] - cz;
      const slit = z > rz * 0.25 ? Math.max(Math.abs(y - (eyeYc + 0.0045 * H)) - 0.0150 * H, Math.abs(x) - 0.056 * H) : 1; return Math.min(slit, y - (B.headBot - 0.042 * H)); }, thick, { kind: 'cloth', pk: 'headPattern', double: true, tex: true, fab: 'plain' });
    else if (['cap', 'beanie', 'army', 'hardhat', 'fire'].includes(hg)) shellF('HeadgearShell', 'headColor', v => { const b = dom(v), y = P[v * 3 + 1], lv = lvl - HAT_DROP(hg, angV(v)) * H; if (!(b === 4 || (b === 3 && y > lv))) return OUT; let f = y - lv;
      /* rear strap opening on the baseball cap */
      if (hg === 'cap' && (CF ? P[v * 3 + 2] > cz : P[v * 3 + 2] < cz)) { const x = P[v * 3], w = 0.021 * H; f = Math.min(f, Math.max(Math.abs(x) - w, y - (lvl + 0.026 * H * Math.sqrt(Math.max(0, 1 - (x / w) ** 2))))); }
      return f; }, thick, { kind: hg === 'beanie' ? 'cloth' : S.headPattern && S.headPattern !== 'solid' ? 'cloth' : kind, pk: 'headPattern', double: true, tex: hg === 'beanie' || (S.headPattern && S.headPattern !== 'solid'), fab: hg === 'beanie' ? 'knit' : 'canvas' });
    /* stiff shells bridge the ears and dips smoothly instead of copying every bump of the head */
    const stiffen = (geo, amt = 1) => { const p = geo.attributes.position, n = p.count, NA = 48, NY = 22; let y0 = 1e9, y1 = -1e9; for (let i = 0; i < n; i++) { const y = p.getY(i); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const span = y1 - y0 || 1, T = Array.from({ length: NY }, () => new Float32Array(NA)), cellA = i => ((Math.round((Math.atan2(p.getX(i), p.getZ(i) - cz) + Math.PI) / (2 * Math.PI) * NA) % NA) + NA) % NA;
      for (let i = 0; i < n; i++) { const ia = cellA(i), iy = Math.round((p.getY(i) - y0) / span * (NY - 1)); T[iy][ia] = Math.max(T[iy][ia], Math.hypot(p.getX(i), p.getZ(i) - cz)); }
      for (const row of T) { const m = row.slice(); for (let i = 0; i < NA; i++) { let v = 0; for (let d = -3; d <= 3; d++) v = Math.max(v, m[(i + d + NA) % NA]); row[i] = v; }
        for (let it = 0; it < 3; it++) { const s = row.slice(); for (let i = 0; i < NA; i++) { let a = 0, c = 0; for (let d = -2; d <= 2; d++) { const q = s[(i + d + NA) % NA]; if (q > 0) { a += q; c++; } } row[i] = c ? a / c : 0; } } }
      for (let i = 0; i < n; i++) { const y = p.getY(i); if (y > y1 - 0.025 * H) continue; const ia = cellA(i), fy = (y - y0) / span * (NY - 1), j = Math.min(NY - 2, Math.floor(fy)), e = fy - j, A0 = T[j][ia], A1 = T[j + 1][ia], t = A0 && A1 ? lerp(A0, A1, e) : A0 || A1;
        const x = p.getX(i), z = p.getZ(i) - cz, r = Math.hypot(x, z); if (t > r && r > 1e-6) { const s = lerp(1, t / r, amt); p.setX(i, x * s); p.setZ(i, cz + z * s); } }
      p.needsUpdate = true; geo.computeVertexNormals(); };
    { const sp = parts.find(p => p.name === 'HeadgearShell'); if (sp && ['army', 'hardhat', 'beanie'].includes(hg)) stiffen(sp.geo, hg === 'beanie' ? 0.6 : 1); }


    // Intersect the actual skin/crown triangles with horizontal planes. Each ray
    // meets the outside surface, rather than an approximate skull ellipsoid.
    const crownGeo = parts.find(p => p.name === 'HeadgearShell')?.geo;
    const sectionCache = new Map();
    const section = (geo,y) => {
      const key=geo.uuid+':'+y.toFixed(6); if(sectionCache.has(key))return sectionCache.get(key);
      const pa=geo.attributes.position.array, ix=geo.index?.array, seg=[];
      const n=ix?ix.length:pa.length/3;
      for(let i=0;i<n;i+=3){const ids=[ix?ix[i]:i,ix?ix[i+1]:i+1,ix?ix[i+2]:i+2], pts=[];
        for(let j=0;j<3;j++){const a=ids[j]*3,b=ids[(j+1)%3]*3,ya=pa[a+1],yb=pa[b+1];if((ya<=y&&yb>y)||(yb<=y&&ya>y)){const t=(y-ya)/(yb-ya);pts.push([lerp(pa[a],pa[b],t),lerp(pa[a+2],pa[b+2],t)-cz]);}}
        if(pts.length===2)seg.push(pts);
      }sectionCache.set(key,seg);return seg;
    };
    const radial=(geo,a,y)=>{if(!geo)return 0;const dx=Math.sin(a),dz=Math.cos(a);let r=0;
      for(const [[x,z],[X,Z]] of section(geo,y)){const ex=X-x,ez=Z-z,den=dx*ez-dz*ex;if(Math.abs(den)<1e-10)continue;const t=(x*ez-z*ex)/den,u=(x*dz-z*dx)/den;if(t>r&&u>=-0.001&&u<=1.001)r=t;}
      return r;
    };
    const skullGeo=res.parts[0].geo;
    const hatRadius=(a,y)=>{const skin=radial(skullGeo,a,Math.min(y,B.headTop-0.001*H));const crown=radial(crownGeo,a,y);return crown||skin+thick*k;};
    // Brims follow the fitted crown at the inner edge; each style has its own outline and curl.
    const brimAt = (y, innerX, innerZ, outerX, outerZ, frontOnly = false, style = '') => {
      const arc = frontOnly ? Math.PI * (style === 'bill' ? 0.60 : 0.53) : Math.PI;
      return [arc, (a, t) => { const A2 = a + (style === 'bill' ? CF : 0), sn = Math.sin(A2), cs = Math.cos(A2);
        const taper = frontOnly ? Math.pow(Math.max(0, Math.cos(a * Math.PI / (2 * arc))), style === 'bill' ? 0.42 : 0.65) : 1;
        const joinY = y + 0.003 * H, base = hatRadius(A2, joinY), inner = Math.max(0.001, base - 0.004 * H);
        const shape = style === 'fire' ? 1 + 0.75 * Math.max(0, -cs) ** 2 - 0.30 * Math.max(0, cs) ** 2 : style === 'hardhat' ? (cs > 0 ? lerp(0.30, 1.30, cs ** 1.6) : 0.30 + 0.12 * -cs) : 1;
        const ext = Math.max(0.004 * H, Math.hypot(sn * outerX, cs * outerZ) - Math.hypot(sn * innerX, cs * innerZ)) * shape, radius = inner + t * taper * (ext + 0.004 * H);
        const dy = style === 'cowboy' ? (t * t * Math.abs(sn) * 0.034 - t * Math.abs(cs) * 0.007) * H
          : style === 'fire' ? -t * (0.002 + 0.016 * Math.max(0, -cs) ** 1.5) * H
          : style === 'bill' ? -t * (0.006 + 0.020 * sn * sn) * H - t * t * 0.004 * H
          : style === 'police' ? -t * (0.013 + 0.008 * sn * sn) * H
          : style === 'bucket' ? -t * 0.020 * H
          : style === 'tophat' ? (t * t * Math.abs(sn) * 0.010 - t * 0.002) * H
          : style === 'hardhat' ? -t * (0.004 + 0.006 * Math.max(0, cs)) * H
          : -t * (frontOnly ? 0.009 + 0.004 * Math.abs(sn) : 0.012) * H;
        return [sn * radius, joinY + dy, cz + cs * radius]; }];
    };
    const shapedBrim = (...args) => { const [arc, at] = brimAt(...args), pos = [], idx = [], N = 48, R = 5;
      for (let r = 0; r <= R; r++) for (let i = 0; i <= N; i++) pos.push(...at(-arc + 2 * arc * i / N, r / R));
      for (let r = 0; r < R; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const rimX = rx * Math.sqrt(Math.max(0.18, 1 - ((lvl-cy)/ry)**2)) + thick * 0.85;
    const rimZ = rz * Math.sqrt(Math.max(0.18, 1 - ((lvl-cy)/ry)**2)) + thick * 0.85;
    /* crowns are lofted ring by ring from the band upward, so each hat keeps its own silhouette */
    const NAH = 48, angs = Array.from({ length: NAH }, (_, i) => -Math.PI + 2 * Math.PI * i / NAH);
    const loftRings = (rings, top = null) => { const pos = [], idx = [];
      for (const fn of rings) angs.forEach((a, i) => { const [r, y, dx = 0] = fn(a, i); pos.push(Math.sin(a) * r + dx, y, cz + Math.cos(a) * r); });
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < NAH; i++) { const a = j * NAH + i, b = j * NAH + (i + 1) % NAH; idx.push(a, b, a + NAH, b, b + NAH, a + NAH); }
      if (top !== null) { const base = (rings.length - 1) * NAH; let sx = 0, sy = 0, sz = 0; for (let i = 0; i < NAH; i++) { sx += pos[(base + i) * 3]; sy += pos[(base + i) * 3 + 1]; sz += pos[(base + i) * 3 + 2]; } const c = pos.length / 3; pos.push(sx / NAH, sy / NAH + top, sz / NAH); for (let i = 0; i < NAH; i++) idx.push(base + i, base + (i + 1) % NAH, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const bR = (a, y) => hatRadius(a, Math.min(y, B.headTop - 0.002 * H)) + 0.0015 * H, yb = brimY + 0.002 * H, crown = {};
    const crownG = g => rigid(g, 'HeadgearCrown', { kind, ck: 'headColor', pk: 'headPattern', double: true, tex: !!(S.headPattern && S.headPattern !== 'solid') });
    if (hg === 'cap') gs.push(shapedBrim(brimY, rimX, rimZ, rx * 1.0, rimZ + 0.040 * H, true, 'bill'));
    else if (hg === 'police') {
      const b0 = angs.map(a => bR(a, yb)), hb = 0.030 * H, yT = Math.max(yb + 0.060 * H, B.headTop + 0.014 * H), tilt = a => 0.006 * H * Math.cos(a);
      crownG(loftRings([(a, i) => [b0[i], yb], (a, i) => [b0[i] + 0.0005 * H, yb + hb], (a, i) => [b0[i] * 1.07 + 0.002 * H, lerp(yb + hb, yT, 0.40) + tilt(a) * 0.5], (a, i) => [b0[i] * 1.20 + 0.004 * H, lerp(yb + hb, yT, 0.86) + tilt(a)], (a, i) => [b0[i] * 1.18 + 0.004 * H, yT + tilt(a)], (a, i) => [b0[i] * 0.95, yT + 0.002 * H + tilt(a)], (a, i) => [b0[i] * 0.5, yT + 0.003 * H + tilt(a) * 0.5]], 0.0005 * H));
      Object.assign(crown, { b0, hb, flare: 0 });
    }
    else if (hg === 'cowboy') {
      const b0 = angs.map(a => bR(a, yb) + 0.002 * H), ch = Math.max(0.066 * H, B.headTop - yb + 0.028 * H), W = Math.max(...b0.map((r, i) => Math.abs(Math.sin(angs[i])) * r));
      const pinch = (a, t) => 1 - 0.20 * t * t * Math.exp(-(((Math.abs(a) - 0.55) / 0.30) ** 2));
      const side = [0, .25, .5, .75, .9, 1].map(t => (a, i) => [b0[i] * (1 - 0.05 * t) * pinch(a, t), yb + ch * t - 0.006 * H * t * t * Math.max(0, Math.cos(a))]);
      const dent = (a, i, s) => { const r = b0[i] * 0.95 * pinch(a, 1) * s, x = Math.sin(a) * r; return [r, yb + ch + 0.003 * H * (1 - s) - 0.026 * H * (1 - s * s) * Math.exp(-((x / (0.34 * W)) ** 2)) - 0.006 * H * Math.max(0, Math.cos(a)) * s]; };
      crownG(loftRings([...side, (a, i) => dent(a, i, 0.75), (a, i) => dent(a, i, 0.5), (a, i) => dent(a, i, 0.25)], -0.004 * H)); gs.push(shapedBrim(brimY, rimX, rimZ, rx * 1.62, rz * 1.62, false, 'cowboy'));
      Object.assign(crown, { b0, flare: 0 });
    }
    else if (hg === 'tophat') {
      const b0 = angs.map(a => bR(a, yb) + 0.001 * H), ht = Math.max(0.105 * H, B.headTop - yb + 0.050 * H);
      crownG(loftRings([0, .15, .5, .85, 1].map(t => (a, i) => [b0[i] * (1 + 0.07 * t), yb + ht * t]).concat([(a, i) => [b0[i] * 1.07 - 0.0025 * H, yb + ht + 0.0012 * H], (a, i) => [b0[i] * 0.6, yb + ht + 0.0012 * H], (a, i) => [b0[i] * 0.2, yb + ht + 0.0012 * H]]), 0)); gs.push(shapedBrim(brimY, rimX, rimZ, rx * 1.40, rz * 1.42, false, 'tophat'));
      Object.assign(crown, { b0, flare: 0.07 / ht });
    }
    else if (hg === 'bucket') {
      const b0 = angs.map(a => bR(a, yb) + 0.002 * H), yT = Math.max(yb + 0.050 * H, B.headTop + 0.012 * H);
      crownG(loftRings([(a, i) => [b0[i], yb], (a, i) => [b0[i] * 0.99, lerp(yb, yT, .5)], (a, i) => [b0[i] * 0.95, lerp(yb, yT, .88)], (a, i) => [b0[i] * 0.88, yT], (a, i) => [b0[i] * 0.6, yT + 0.002 * H], (a, i) => [b0[i] * 0.25, yT + 0.003 * H]], 0.0005 * H)); gs.push(shapedBrim(brimY, rimX, rimZ, rx * 1.36, rz * 1.38, false, 'bucket'));
      Object.assign(crown, { b0, yT });
    }
    else if (hg === 'beret') {
      const b0 = angs.map(a => bR(a, yb) + 0.001 * H), yT = Math.max(yb + 0.034 * H, B.headTop + 0.010 * H), dr = a => Math.max(0, Math.sin(a));
      crownG(loftRings([(a, i) => [b0[i], yb], (a, i) => [b0[i] + 0.0015 * H, yb + 0.006 * H], (a, i) => [b0[i] * 1.12, yb + 0.014 * H - 0.006 * H * dr(a), 0.008 * H], (a, i) => [b0[i] * 1.22, lerp(yb + 0.014 * H, yT, .45) - 0.012 * H * dr(a), 0.014 * H], (a, i) => [b0[i] * 1.16, lerp(yb, yT, .85) - 0.010 * H * dr(a), 0.015 * H], (a, i) => [b0[i] * 0.80, yT - 0.004 * H * dr(a), 0.012 * H], (a, i) => [b0[i] * 0.38, yT + 0.002 * H, 0.007 * H]], 0.0006 * H));
      Object.assign(crown, { b0, yT });
    }
    else if (hg === 'hardhat' || hg === 'fire') {
      gs.push(shapedBrim(brimY, rimX, rimZ, rx * (hg === 'fire' ? 1.32 : 1.22), rz * (hg === 'fire' ? 1.52 : 1.48), false, hg));
      const ridge = dome(0.005 * H, ry * 1.06, rz * 0.84, 0.34, cy + thick, cz); gs.push(ridge);
    }    // All details are rigidly bound to the same head bone and exported with the character.
    const detail = (name, geos, spec = {}) => { if (geos.length) rigid(merge(geos), name, {kind:'cloth',ck:'headTrimColor',double:true,...spec}); };
    const line = (pts, radius = 0.0011 * H, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)),closed), Math.max(12,pts.length*2),radius,5,closed);
    if(['bunny','bunny_flop','cat'].includes(hg)){
      const cat=hg==='cat', baseY=B.headTop-0.013*H, baseZ=cz;
      const bandPoints=Array.from({length:41},(_,i)=>{const a=Math.PI*i/40,y=cy+Math.sin(a)*(B.headTop-cy+0.002*H),side=Math.cos(a)<0?-1:1,x=Math.max(0.001*H,radial(skullGeo,side*Math.PI/2,Math.min(y,B.headTop-0.001*H)));return [side*x,y,baseZ];});
      detail('AnimalEarHeadband',[line(bandPoints,0.0025*H)],{ck:'headColor',kind:'hard'});
      for(const side of [-1,1]){
        const bx=side*radial(skullGeo,side*Math.PI/2,baseY)*0.80;
        const len=(cat?0.041:0.104)*H, width=(cat?0.024:0.017)*H, depth=(cat?0.012:0.010)*H;
        const floppy=hg==='bunny_flop'&&side===-1;
        const center=t=>{const q=Math.max(0,t-0.60)/0.40;return [bx+side*(len*(cat?0.28:0.36)*t+(floppy?len*0.30*q:0)),baseY+len*(floppy?t-0.55*q*q:t),baseZ+0.002*H*t];};
        const profile=t=>cat?Math.max(0.025,Math.pow(1-t,0.75)):Math.max(0.025,Math.pow(Math.sin(Math.PI*(0.12+0.88*t)),0.72));
        const point=(t,a,inset=0)=>{const c=center(t),e=0.001,t0=Math.max(0,t-e),t1=Math.min(1,t+e),p0=center(t0),p1=center(t1),dx=p1[0]-p0[0],dy=p1[1]-p0[1],m=Math.hypot(dx,dy)||1,w=width*profile(t),d=depth*profile(t);return [c[0]+dy/m*w*Math.cos(a),c[1]-dx/m*w*Math.cos(a),c[2]+d*Math.sin(a)+inset];};
        const mesh=(inner)=>{const pos=[],idx=[],N=24,R=24;for(let j=0;j<=R;j++){const t=inner?lerp(0.12,0.92,j/R):j/R;for(let i=0;i<=N;i++){const a=inner?lerp(0.25,Math.PI-0.25,i/N):2*Math.PI*i/N;pos.push(...point(t,a,inner?0.001*H:0));}}for(let j=0;j<R;j++)for(let i=0;i<N;i++){const q=j*(N+1)+i;if(inner)idx.push(q,q+1,q+N+1,q+1,q+N+2,q+N+1);else idx.push(q,q+N+1,q+1,q+1,q+N+1,q+N+2);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;};
        detail('AnimalEarOuter',[mesh(false)],S.headEarFur?{ck:'headColor',fab:'knit',tex:true}:{ck:'headColor'});
        detail('AnimalEarLining',[mesh(true)],{ck:'headEarInnerColor'});
      }
    }
    const ring = (y,x,z,r=0.0014*H) => line(Array.from({length:36},(_,i)=>{const a=i*Math.PI/18;return [Math.sin(a)*x,y,cz+Math.cos(a)*z];}),r,true);
    const block = (x,y,z,w,h,d) => {const g=new THREE.BoxGeometry(w*H,h*H,d*H);g.translate(x,y,z);return g;};
    const oval = (x,y,z,w,h,d) => {const g=new THREE.SphereGeometry(1,16,10);g.scale(w*H,h*H,d*H);g.translate(x,y,z);return g;};
    // Sample the actual skull at each angular position for flush seams and netting.
    const surface = (a,y,extra=0) => {
      const rad=hatRadius(a,y)+extra+0.0008*H;return [Math.sin(a)*rad,y,cz+Math.cos(a)*rad];
    };
    const crownY=B.headTop+thick*k*0.35, bandY=brimY+0.003*H;
    const circleAt=(y,extra=0,r=0.001*H)=>line(Array.from({length:40},(_,i)=>surface(i*Math.PI/20,y,extra)),r,true);
    const seam=(a,r=0.001*H)=>line(Array.from({length:13},(_,i)=>surface(a,lerp(bandY,crownY,i/12),0.001*H)),r);
    const hairGeos = res.parts.filter(p => /^Hair/.test(p.name || '')).map(p => p.geo), soft = (name, g, spec = {}) => rigid(g, name, { kind: 'cloth', ck: 'headTrimColor', double: true, ...spec });
    /* the outside of the hair (or skin) at one height, smoothed so a band sits evenly over it */
    const overHair = y => { const row = angs.map(a => { const s = radial(skullGeo, a, Math.min(y, B.headTop - 0.002 * H)); let h = 0; for (const g of hairGeos) h = Math.max(h, radial(g, a, y)); return Math.max(s + 0.0018 * H, Math.min(h, s + 0.028 * H) + 0.0012 * H); });
      const m = row.slice(); for (let i = 0; i < NAH; i++) { let v = 0; for (let d = -2; d <= 2; d++) v = Math.max(v, m[(i + d + NAH) % NAH]); row[i] = v; }
      for (let it = 0; it < 3; it++) { const s = row.slice(); for (let i = 0; i < NAH; i++) row[i] = (s[(i + NAH - 1) % NAH] + 2 * s[i] + s[(i + 1) % NAH]) / 4; } return row; };
    const fitBand = (yc, half, out = 0) => { const rows = [yc - half, yc, yc + half].map(overHair), R = angs.map((a, i) => Math.max(rows[0][i], rows[1][i], rows[2][i]) + out);
      return { R, g: loftRings([(a, i) => [R[i] - 0.0014 * H, yc - half], (a, i) => [R[i], yc - half], (a, i) => [R[i] + 0.0006 * H, yc], (a, i) => [R[i], yc + half], (a, i) => [R[i] - 0.0014 * H, yc + half]]) }; };
    const flatStrip = (a0, a1, y, hgt = 0.0085 * H) => { const pos = [], idx = [], N = 14; for (let i = 0; i <= N; i++) { const a = lerp(a0, a1, i / N); pos.push(...surface(a, y, 0.0009 * H), ...surface(a, y + hgt, 0.0009 * H)); } for (let i = 0; i < N; i++) { const q = i * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const chinStrap = (startY, color) => { const chinY = eyeYc - 0.071 * H, pts = [];
      for (const side of [-1, 1]) { const half = []; for (let i = 0; i <= 12; i++) { const u = i / 12, a = side * lerp(Math.PI * .52, 0.0, u), y = lerp(startY, chinY, u * u * (3 - 2 * u)); const r = Math.max(radial(skullGeo, a, y), radial(skullGeo, a, y + 0.012 * H), radial(skullGeo, a, y + 0.024 * H) * 0.96) + 0.0045 * H; half.push([Math.sin(a) * r, y, cz + Math.cos(a) * r]); } pts.push(side < 0 ? half : half.reverse()); }
      const path = [...pts[0], ...pts[1].slice(1)];
      detail('HelmetChinStrap', [line(path, 0.0024 * H)], { kind: 'cloth', c: color, ck: null });
      const lugs = []; for (const side of [-1, 1]) { const q = path[side < 0 ? 0 : path.length - 1]; lugs.push(oval(q[0], q[1], q[2], 0.006, 0.008, 0.006)); }
      detail('HelmetChinStrapLugs', lugs, { kind: 'metal', c: '#8e959a', ck: null }); };
    /* headband, visor and bandana: fitted bands laid over the hair */
    if (['headband', 'visor', 'bandana'].includes(hg)) {
      const yc = eyeYc + (hg === 'headband' ? 0.040 : hg === 'visor' ? 0.032 : 0.030) * H, half = (hg === 'bandana' ? 0.012 : hg === 'visor' ? 0.010 : 0.008) * H, fb = fitBand(yc, half);
      rigid(fb.g, 'HeadgearShell', { kind: 'cloth', ck: 'headColor', pk: 'headPattern', double: true, tex: true, fab: hg === 'headband' ? 'knit' : 'canvas' });
      if (hg === 'visor') { const A = Math.PI * 0.58, L = 0.040 * H, pos = [], idx = [], N = 40, Rn = 5, y0 = yc - half;
        for (let r = 0; r <= Rn; r++) for (let i = 0; i <= N; i++) { const a = -A + 2 * A * i / N, t = r / Rn, sn = Math.sin(a), ia = ((Math.round((a + Math.PI) / (2 * Math.PI) * NAH) % NAH) + NAH) % NAH, taper = Math.pow(Math.max(0, Math.cos(a * Math.PI / (2 * A))), 0.42), rr = fb.R[ia] - 0.001 * H + t * taper * L; pos.push(sn * rr, y0 + 0.002 * H - t * (0.006 + 0.016 * sn * sn) * H, cz + Math.cos(a) * rr); }
        for (let r = 0; r < Rn; r++) for (let i = 0; i < N; i++) { const a = r * (N + 1) + i, b = a + N + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); rigid(g, 'Headgear', { kind: 'cloth', ck: 'headColor', double: true });
        detail('AdjustmentBuckle', [block(0, yc, cz - fb.R[0] - 0.0012 * H, 0.016, 0.010, 0.0025)], { kind: 'hard' }); }
      if (hg === 'bandana') { const zb = cz - fb.R[0] - 0.004 * H, tails = [-1, 1].map(s => { const t = new THREE.BoxGeometry(0.009 * H, 0.050 * H, 0.0025 * H); t.translate(0, -0.024 * H, 0); t.rotateZ(s * 0.30); t.rotateX(0.22); t.translate(s * 0.004 * H, yc - 0.002 * H, zb - 0.002 * H); return t; });
        detail('BandanaKnot', [oval(0, yc, zb, 0.015, 0.013, 0.009), ...tails], { ck: 'headColor', sh: 0.9 }); }
    }
    /* headphones: the band rides over the hair and the cushions sit on the ears */
    if (hg === 'headphones') { const earY = eyeYc - 0.014 * H, earZ = cz - 0.006 * H;
      const side = y => { const s = radial(skullGeo, Math.PI / 2, Math.min(y, B.headTop - 0.002 * H)); let h = 0; for (const g of hairGeos) h = Math.max(h, radial(g, Math.PI / 2, y), radial(g, -Math.PI / 2, y)); return Math.max(s + 0.002 * H, Math.min(h, s + 0.07 * H) + 0.0015 * H); };
      let topY = B.headTop; for (const g of hairGeos) for (let y = B.headTop; y < B.headTop + 0.12 * H; y += 0.003 * H) if (radial(g, 0, y) > 0 || radial(g, Math.PI / 2, y) > 0) topY = Math.max(topY, y);
      const cupX = Math.max(radial(skullGeo, Math.PI / 2, earY) + 0.004 * H, side(earY) + 0.002 * H);
      const path = Array.from({ length: 33 }, (_, i) => { const a = i * Math.PI / 32, y = earY + Math.sin(a) * (topY + 0.005 * H - earY); let x = Math.cos(a) * (cupX + 0.003 * H); if (y < topY && Math.abs(Math.cos(a)) > 0.2) { const m = side(y) + 0.003 * H; if (Math.abs(x) < m) x = Math.sign(x) * m; } return new THREE.Vector3(x, y, earZ); });
      detail('HeadphoneBand', [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 40, 0.0032 * H, 8, false)], { kind: 'hard', ck: 'headColor' });
      const cups = [], cush = [];
      for (const s of [-1, 1]) { const c = new THREE.SphereGeometry(1, 20, 14); c.scale(0.008 * H, 0.019 * H, 0.014 * H); c.translate(s * (cupX + 0.006 * H), earY, earZ); cups.push(c); const t = new THREE.TorusGeometry(0.0115 * H, 0.0042 * H, 8, 20); t.rotateY(Math.PI / 2); t.scale(1, 1.25, 1); t.translate(s * (cupX + 0.001 * H), earY, earZ); cush.push(t); }
      detail('HeadphoneCups', cups, { kind: 'hard', ck: 'headColor' }); detail('EarCushions', cush, { kind: 'cloth', c: '#1d1d20', ck: null });
      const mx = cupX + 0.010 * H, tip = [rx * .55, earY - 0.021 * H, B.headZ1 + 0.008 * H]; detail('BoomMic', [line([[mx, earY, earZ], [mx, earY - 0.019 * H, earZ + 0.025 * H], tip], 0.0013 * H), oval(...tip, 0.003, 0.0025, 0.003)]);
    }
    if(S.headDetail!==false){
      const stitch = { kind: 'cloth', ck: 'headColor', sh: 0.70 };
      if(hg==='cap'){
        const lines=[];for(let i=0;i<6;i++){const a=i*Math.PI/3+CF,y0=i===3?lvl+0.028*H:bandY;lines.push(line(Array.from({length:13},(_,j)=>surface(a,lerp(y0,crownY,j/12),0.0006*H)),0.00055*H));}
        const [arcB,atB]=brimAt(brimY,rimX,rimZ,rx*1.0,rimZ+0.040*H,true,'bill');
        for(const t of [0.30,0.55,0.80])lines.push(line(Array.from({length:25},(_,j)=>{const p=atB(lerp(-arcB*0.86,arcB*0.86,j/24),t);return [p[0],p[1]+0.0007*H,p[2]];}),0.0005*H));
        detail('HeadgearSeams',lines,stitch);
        detail('CrownButton',[oval(0,crownY,cz,0.004,0.0022,0.004)],{ck:'headColor',sh:0.9});
        const vents=[];for(let i=0;i<6;i++){const q=surface(i*Math.PI/3+Math.PI/6,lerp(bandY,crownY,0.62),0.0006*H);vents.push(oval(...q,0.0014,0.0014,0.0014));}detail('VentEyelets',vents,{ck:'headColor',sh:0.55});
        const bs=CF?-1:1,zb=cz-bs*(hatRadius(Math.PI+CF,lvl+0.007*H)+0.0012*H);detail('AdjustmentBuckle',[block(0,lvl+0.007*H,zb,0.046,0.008,0.002)],{kind:'cloth',ck:'headColor',sh:0.8});detail('AdjustmentClasp',[block(0.010*H,lvl+0.007*H,zb-bs*0.0014*H,0.010,0.009,0.002)],{kind:'metal',c:'#9a9ea3',ck:null});
      }
      if(hg==='bucket'){const lines=[],[arcK,atK]=brimAt(brimY,rimX,rimZ,rx*1.36,rz*1.38,false,'bucket');
        for(const t of [0.25,0.45,0.65,0.85])lines.push(line(Array.from({length:49},(_,j)=>{const p=atK(-arcK+2*arcK*j/48,t);return [p[0],p[1]+0.0007*H,p[2]];}),0.0005*H,true));
        lines.push(line(angs.map((a,i)=>{const r=crown.b0[i]+0.0005*H;return [Math.sin(a)*r,yb+0.006*H,cz+Math.cos(a)*r];}),0.0005*H,true));
        detail('HeadgearSeams',lines,stitch);}
      if(hg==='beanie'){const lv=a=>lvl-HAT_DROP('beanie',a)*H,cuffH=0.022*H;
        soft('BeanieCuff',loftRings([a=>[hatRadius(a,lv(a)+0.001*H)-0.001*H,lv(a)-0.0005*H],a=>[hatRadius(a,lv(a)+0.002*H)+0.0032*H,lv(a)+0.0005*H],a=>[hatRadius(a,lv(a)+cuffH*0.5)+0.0036*H,lv(a)+cuffH*0.5],a=>[hatRadius(a,lv(a)+cuffH)+0.0030*H,lv(a)+cuffH],a=>[hatRadius(a,lv(a)+cuffH+0.002*H)+0.0004*H,lv(a)+cuffH+0.0015*H]]),{kind:'cloth',ck:'headColor',fab:'knit',tex:true,sh:0.94});}
      if(crown.b0&&['cowboy','tophat','police'].includes(hg)){const h=(hg==='tophat'?0.020:hg==='police'?0.012:0.010)*H,b=crown.b0,f=1+(crown.flare||0)*h;
        soft('HatBand',loftRings([(a,i)=>[b[i]+0.0004*H,yb+0.001*H],(a,i)=>[b[i]+0.0016*H,yb+0.0015*H],(a,i)=>[b[i]*f+0.0016*H,yb+h],(a,i)=>[b[i]*f+0.0004*H,yb+h+0.0005*H]]),{kind:hg==='tophat'?'hard':'cloth',ck:'headTrimColor'});
        if(hg==='cowboy'){const q=b[NAH/2-9];detail('HatBandBuckle',[block(Math.sin(angs[NAH/2-9])*(q+0.0022*H),yb+0.0055*H,cz+Math.cos(angs[NAH/2-9])*(q+0.0022*H),0.008,0.007,0.002)],{kind:'metal',c:'#b8a46e',ck:null});}}
      if(hg==='police'){const b=crown.b0,i0=NAH/2;
        detail('CapPeak',[shapedBrim(brimY,rimX,rimZ,rx*0.98,rimZ+0.034*H,true,'police')],{kind:'hard',c:'#121214',ck:null});
        const cord=[];for(let j=0;j<=20;j++){const a=lerp(-1.15,1.15,j/20),i=((Math.round((a+Math.PI)/(2*Math.PI)*NAH)%NAH)+NAH)%NAH,r=b[i]+0.0026*H;cord.push([Math.sin(a)*r,yb+0.005*H,cz+Math.cos(a)*r]);}
        detail('CapChinCord',[line(cord,0.0011*H),oval(...cord[0],0.0026,0.0026,0.0026),oval(...cord[20],0.0026,0.0026,0.0026)],{kind:'metal',c:'#c4a66a',ck:null});
        const star=new THREE.Shape();for(let j=0;j<16;j++){const a=Math.PI/2+j*Math.PI/8,r=(j%2?0.0045:0.0085)*H;j?star.lineTo(Math.cos(a)*r,Math.sin(a)*r):star.moveTo(Math.cos(a)*r,Math.sin(a)*r);}star.closePath();
        const bg=new THREE.ExtrudeGeometry(star,{depth:0.0016*H,bevelEnabled:false});bg.translate(0,yb+crown.hb*0.62,cz+b[i0]*1.04+0.0012*H);detail('HatBadge',[bg],{kind:'metal',c:'#c4a66a',ck:null});}
      if(hg==='beret'){const g=new THREE.CylinderGeometry(0.0012*H,0.0016*H,0.006*H,8);g.translate(0.007*H,crown.yT+0.005*H,cz);detail('CrownButton',[g],{ck:'headColor',sh:0.85});
        soft('BeretBand',loftRings([(a,i)=>[crown.b0[i]+0.0003*H,yb],(a,i)=>[crown.b0[i]+0.0016*H,yb+0.0008*H],(a,i)=>[crown.b0[i]+0.0016*H,yb+0.0045*H],(a,i)=>[crown.b0[i]+0.0003*H,yb+0.0055*H]]),{kind:'cloth',ck:'headTrimColor'});}
      if(hg==='hardhat'){const ribs=[];for(const a of [-0.42,0.42])ribs.push(line(Array.from({length:13},(_,j)=>surface(a,lerp(bandY+0.010*H,crownY-0.008*H,j/12),0.0004*H)),0.0018*H));detail('HelmetRibs',ribs,{kind:'hard',ck:'headColor'});
        soft('HardHatSuspension',loftRings([a=>[radial(skullGeo,a,brimY-0.004*H)+0.0010*H,brimY-0.009*H],a=>[radial(skullGeo,a,brimY-0.004*H)+0.0018*H,brimY-0.002*H]]),{kind:'cloth',c:'#2b2b2d',ck:null});
        const sy=bandY+0.010*H;detail('ReflectiveHelmetMarkers',[flatStrip(-2.4,-1.5,sy),flatStrip(1.5,2.4,sy),flatStrip(Math.PI-0.35,Math.PI+0.35,sy)],{kind:'reflect',c:'#d9df91',ck:null});}
      if(hg==='army'){const pts=[];for(let i=0;i<64;i++){const a=-Math.PI+2*Math.PI*i/64,y=lvl-HAT_DROP('army',a)*H+0.0015*H,r=hatRadius(a,y+0.002*H)+0.0008*H;pts.push([Math.sin(a)*r,y,cz+Math.cos(a)*r]);}
        detail('HelmetRim',[line(pts,0.0022*H,true)],{kind:'cloth',c:'#30352b',ck:null});
        const q=surface(0,bandY+0.016*H,0.001*H);detail('HelmetMount',[block(q[0],q[1],q[2]+0.002*H,0.026,0.016,0.006),block(q[0],q[1]-0.004*H,q[2]+0.005*H,0.012,0.006,0.004)],{kind:'hard',c:'#1f2220',ck:null});
        if(S.headChinStrap!==false)chinStrap(lvl-HAT_DROP('army',Math.PI/2)*H+0.004*H,'#2f3328');}      if(hg==='fire'){
        /* raised ribs from the brim to the crown */
        const ribs=[];for(let i=0;i<8;i++){const a=(i+.5)*Math.PI/4;ribs.push(line(Array.from({length:13},(_,j)=>surface(a,lerp(bandY+0.004*H,crownY-0.004*H,j/12),0.0006*H)),0.0021*H));}
        detail('HelmetRibs',ribs,{kind:'hard',ck:'headColor'});
        /* reflective strips laid flat on the crown */
        const strip=(a0,a1,y)=>{const pos=[],idx=[],N=14;for(let i=0;i<=N;i++){const a=lerp(a0,a1,i/N);pos.push(...surface(a,y,0.0009*H),...surface(a,y+0.0085*H,0.0009*H));}for(let i=0;i<N;i++){const q=i*2;idx.push(q,q+2,q+1,q+1,q+2,q+3);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();return g;};
        const sy=bandY+0.010*H;detail('ReflectiveHelmetStrips',[strip(-2.55,-1.30,sy),strip(1.30,2.55,sy),strip(Math.PI-0.45,Math.PI+0.45,sy)],{kind:'reflect',c:'#d9df91',ck:null});
        /* front shield, seated on the crown and tilted to match it */
        const ym=brimY+0.031*H, sp0=surface(0,ym), xa=new THREE.Vector3(1,0,0);
        const nn=new THREE.Vector3(0,(sp0[1]-cy)/(ry*ry),(sp0[2]-cz)/(rz*rz)).normalize(), up=new THREE.Vector3(0,nn.z,-nn.y);
        const w=0.036*H,h=0.042*H, outline=[[0,-h/2],[w*.40,-h*.38],[w*.50,h*.06]];
        for(let i=0;i<=8;i++){const a=i/8*Math.PI;outline.push([Math.cos(a)*w*.5,h*.06+Math.sin(a)*h*.44]);}
        outline.push([-w*.50,h*.06],[-w*.40,-h*.38]);
        const place=(g,out)=>{g.applyMatrix4(new THREE.Matrix4().makeBasis(xa,up,nn).setPosition(new THREE.Vector3(...surface(0,ym,0.0006*H)).addScaledVector(nn,out)));return g;};
        const flat=(pts,d)=>{const sh=new THREE.Shape();pts.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();const g=new THREE.ExtrudeGeometry(sh,{depth:d,bevelEnabled:false,curveSegments:4,steps:1});g.translate(0,0,-d/2);g.computeBoundingBox();
          /* bend it to the curve of the crown so it sits flush */
          const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i);p.setZ(i,p.getZ(i)-x*x/(2*rx*1.05)-y*y/(2*ry*0.95));}return g;};
        detail('HelmetShield',[place(flat(outline,0.0032*H),0.0022*H)],{kind:'hard',ck:'headShieldColor'});
        const plate=[];for(let i=0;i<16;i++){const a=i/16*Math.PI*2;plate.push([Math.cos(a)*w*.24,h*.02+Math.sin(a)*h*.20]);}
        detail('HelmetShieldPlate',[place(flat(plate,0.0014*H),0.0044*H)],{kind:'hard',c:'#efe6c8',ck:null});
        detail('HelmetShieldBracket',[place(flat([[-w*.14,h*.40],[w*.14,h*.40],[w*.10,h*.56],[-w*.10,h*.56]],0.0030*H),0.0022*H)],{kind:'metal',c:'#b9a46a',ck:null});
        if(S.headChinStrap!==false)chinStrap(brimY-0.004*H,'#2a2a2c');
      }
    }
    if(hg==='army'&&S.headNet){const net=[];for(let i=0;i<12;i++)net.push(seam(i*Math.PI/6,0.00075*H));for(let i=1;i<6;i++)net.push(circleAt(lerp(bandY,crownY,i/6),0.002*H,0.00075*H));detail('HelmetNetting',net);}
    if(hg==='army'&&S.headRails){const rails=[];for(const sign of [-1,1])for(let i=0;i<4;i++)rails.push(block(sign*(rimX+0.005*H),bandY+0.006*H,cz+(i-1.5)*0.009*H,0.007,0.009,0.008));detail('HelmetRails',rails,{kind:'hard'});}
    if(helmet&&S.headMountedGoggles&&!S.headRiotShield){const frames=[],lenses=[];for(const sign of [-1,1]){const x=sign*rx*.43,y=bandY+0.02*H,z=cz+rimZ+0.005*H;frames.push(oval(x,y,z,0.023,0.014,0.009));lenses.push(oval(x,y,z+0.007*H,0.018,0.010,0.003));}detail('MountedGoggleFrame',frames,{kind:'hard'});detail('MountedGoggleLens',lenses,{kind:'hard',c:'#445b66',ck:null});detail('MountedGoggleStrap',[circleAt(bandY+0.014*H,0.003*H,0.003*H)]);}
    if(helmet&&S.headLamp){const x=hg==='hardhat'?0:rimX+0.005*H,y=bandY+0.012*H,z=hg==='hardhat'?cz+rimZ:cz+0.008*H;detail('HelmetLight',[block(x,y,z,0.015,0.013,0.027)],{kind:'hard'});detail('HelmetLightLens',[oval(x,y,z+0.014*H,0.006,0.005,0.002)],{kind:'metal',c:'#ece6bf',ck:null});}
    if(helmet&&S.headRiotShield){
      const top=brimY+0.004*H,bottom=B.headBot+0.008*H, pos=[],idx=[],N=32,R=8;
      const shieldPoint=(a,t)=>{const y=lerp(top,bottom,t),r=Math.max(radial(skullGeo,a,y),radial(skullGeo,a,eyeYc),hatRadius(a,top))+0.010*H;return [Math.sin(a)*r,y,cz+Math.cos(a)*r];};
      for(let j=0;j<=R;j++)for(let i=0;i<=N;i++)pos.push(...shieldPoint(lerp(-1.28,1.28,i/N),j/R));
      for(let j=0;j<R;j++)for(let i=0;i<N;i++){const q=j*(N+1)+i;idx.push(q,q+1,q+N+1,q+1,q+N+2,q+N+1);}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();detail('RiotFaceShield',[g],{kind:'lens',c:'#b6d7e1',ck:null,op:0.26});
      detail('RiotShieldRim',[line(Array.from({length:33},(_,i)=>shieldPoint(lerp(-1.28,1.28,i/32),0)),0.002*H),line(Array.from({length:33},(_,i)=>shieldPoint(lerp(-1.28,1.28,i/32),1)),0.0013*H)],{kind:'hard'});
      const pivots=[];for(const side of [-1,1]){const q=shieldPoint(side*1.28,0);pivots.push(oval(...q,0.005,0.006,0.005));}detail('RiotShieldPivots',pivots,{kind:'hard'});
    }
    if((hg==='hardhat'||hg==='fire')&&S.headEarpro){const ears=[];for(const sign of [-1,1])ears.push(oval(sign*rx*1.12,cy-0.006*H,cz,0.012,0.022,0.019));detail('HelmetEarProtection',ears,{kind:'hard'});}
    if(S.headPatch&&hg!=='headphones'&&!['bunny','bunny_flop','cat'].includes(hg)){const q=surface(0,bandY+0.012*H,0.003*H);detail('HeadgearIDPatch',[block(...q,0.022,0.013,0.003)]);detail('HeadgearPatchMark',[block(q[0],q[1],q[2]+0.002*H,0.012,0.003,0.001)],{kind:'cloth',c:'#e4e0cf',ck:null});}
    if (!gs.length) gs = null;
    if (gs) { const g = merge(gs); rigid(g, 'Headgear', { kind, ck: 'headColor', double: true }); }
  }
  if (S.faceMask === 'scba') { /* firefighter face mask: full-face lens, rubber seal, regulator and head straps */
    const caster = new SliceRaycaster(), skin = [skinMesh()], hairM = res.parts.filter(p => /^Hair/i.test(p.name || '')).map(p => new THREE.Mesh(p.geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })));
    const reachAt = (a, y, list) => { const R = 0.4 * H, dx = Math.sin(a), dz = Math.cos(a); caster.set(new THREE.Vector3(dx * R, y, cz + dz * R), new THREE.Vector3(-dx, 0, -dz)); const hit = caster.intersectObjects(list, false)[0]; return hit ? R - hit.distance : 0; };
    const yTop = eyeYc + 0.040 * H, yBot = Math.min(B.headBot - 0.012 * H, eyeYc - 0.090 * H), yc = (yTop + yBot) / 2, hh = (yTop - yBot) / 2, A0 = 0.92, AM = A0 * 1.35, NA = 44, NR = 26;
    const y0 = yTop + 0.016 * H, y1 = yBot - 0.016 * H, rowsY = Array.from({ length: NR + 1 }, (_, j) => lerp(y0, y1, j / NR)), angs2 = Array.from({ length: NA + 1 }, (_, i) => (i / NA * 2 - 1) * AM);
    const R = rowsY.map(y => angs2.map(a => (reachAt(a, y, skin) || rx) + (0.009 + 0.010 * Math.cos(a) ** 2) * H));
    for (let it = 0; it < 70; it++) for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const h = i && i < NA ? (R[j][i - 1] + R[j][i + 1]) / 2 : 0, v = j && j < NR ? (R[j - 1][i] + R[j + 1][i]) / 2 : 0; R[j][i] = Math.max(R[j][i], h, v); }
    const rAt = (a, y) => { const u = clamp((a / AM + 1) / 2, 0, 1) * NA, v = clamp((y0 - y) / (y0 - y1), 0, 1) * NR, i = Math.min(NA - 1, Math.floor(u)), j = Math.min(NR - 1, Math.floor(v)), e = u - i, f = v - j; return lerp(lerp(R[j][i], R[j][i + 1], e), lerp(R[j + 1][i], R[j + 1][i + 1], e), f); };
    const pt = (a, y, o = 0) => { const r = rAt(a, y) + o; return [Math.sin(a) * r, y, cz + Math.cos(a) * r]; };
    const ol = (t, s) => { const cs = Math.cos(t), sn = Math.sin(t); return [A0 * s * Math.sign(cs) * Math.pow(Math.abs(cs), 0.75), yc + hh * s * sn]; };
    const grid = (na, nr, fn) => { const pos = [], idx = []; for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) pos.push(...fn(i / na, j / nr)); for (let j = 0; j < nr; j++) for (let i = 0; i < na; i++) { const q = j * (na + 1) + i; idx.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
    const rg = (g, n, s) => rigid(merge([g]), n, s);
    rg(grid(64, 12, (u, v) => { const s = 1 - v * 0.995, [a, y] = ol(u * 2 * Math.PI, s); return pt(a, y, 0.0020 * H + 0.0065 * H * (1 - s * s)); }), 'FireMaskLens', { kind: 'lens', c: '#c9dde4', op: 0.22, double: true });
    rg(grid(64, 6, (u, v) => { const s = 1 + v * 0.16, [a, y] = ol(u * 2 * Math.PI, s); return pt(a, y, 0.0026 * H * Math.sin(Math.PI * Math.min(1, v * 1.15)) + 0.0008 * H); }), 'FireMaskSeal', { kind: 'cloth', c: '#1b1c1f', ck: null, tex: false, double: true, sh: .8 });
    const ring = Array.from({ length: 72 }, (_, i) => { const [a, y] = ol(i / 72 * 2 * Math.PI, 1.0); return new THREE.Vector3(...pt(a, y, 0.0030 * H)); });
    rg(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 144, 0.0034 * H, 8, true), 'FireMaskFrame', { kind: 'hard', c: '#2a2c30', double: true });
    { const ry = eyeYc - 0.062 * H, base = new THREE.Vector3(...pt(0, ry, 0.0070 * H)), body = new THREE.CylinderGeometry(0.017 * H, 0.020 * H, 0.020 * H, 24), cap = new THREE.CylinderGeometry(0.012 * H, 0.012 * H, 0.004 * H, 20);
      body.rotateX(Math.PI / 2); body.translate(base.x, base.y, base.z + 0.010 * H); cap.rotateX(Math.PI / 2); cap.translate(base.x, base.y, base.z + 0.021 * H);
      rigid(merge([body]), 'FireMaskRegulator', { kind: 'hard', c: '#25282c' }); rigid(merge([cap]), 'FireMaskRegulatorCap', { kind: 'hard', c: '#b5251f' }); }
    const straps = [], aS = A0 * 1.12;
    for (const [ys, ye] of [[yc + hh * 0.55, eyeYc + 0.060 * H], [yc - hh * 0.30, yc - hh * 0.20]]) { const pts = [];
      for (let i = 0; i <= 40; i++) { const a = lerp(aS, 2 * Math.PI - aS, i / 40), back = Math.sin(Math.PI * i / 40), y = lerp(ys, ye, back), r = Math.max(reachAt(a, y, skin), hairM.length ? reachAt(a, y, hairM) : 0) + 0.0030 * H; pts.push(new THREE.Vector3(Math.sin(a) * r, y, cz + Math.cos(a) * r)); }
      straps.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.0026 * H, 6, false)); }
    { const y = eyeYc + 0.010 * H, r = Math.max(reachAt(Math.PI, y, skin), hairM.length ? reachAt(Math.PI, y, hairM) : 0) + 0.004 * H, g = new THREE.SphereGeometry(1, 16, 10); g.scale(0.030 * H, 0.040 * H, 0.006 * H); g.translate(0, y, cz - r); straps.push(g); }
    rigid(merge(straps), 'FireMaskStraps', { kind: 'cloth', c: '#1b1c1f', ck: null, tex: false, sh: .85 });
  }
  if (S.glasses === 'goggles') { /* tactical goggles: wide curved lens, foam seal, vents, strap with side buckles */
    const ep = res.parts[1].geo.attributes.position.array; const ex = [0, 0], ey = [0, 0], en = [0, 0], er = [0, 0];
    for (let i = 0; i < ep.length; i += 3) { const s = ep[i] < 0 ? 0 : 1; ex[s] += ep[i]; ey[s] += ep[i + 1]; en[s]++; }
    for (let s = 0; s < 2; s++) { ex[s] /= en[s]; ey[s] /= en[s]; }
    for (let i = 0; i < ep.length; i += 3) { const s = ep[i] < 0 ? 0 : 1; er[s] = Math.max(er[s], Math.hypot(ep[i] - ex[s], ep[i + 1] - ey[s])); }
    const faceZ2 = (x, y) => { for (const r of [0.012, 0.02, 0.035, 0.06]) { let z = -9; for (let v = 0; v < NB; v++) if (dom(v) === 4 && Math.abs(P[v * 3] - x) < r * k && Math.abs(P[v * 3 + 1] - y) < r * k * 1.4) z = Math.max(z, P[v * 3 + 2]); if (z > -9) return z; } return B.headZ1; };
    const cxE = (ex[0] + ex[1]) / 2, cyE = (ey[0] + ey[1]) / 2, eR = (er[0] + er[1]) / 2, hw = (Math.abs(ex[1] - ex[0]) / 2 + eR * 2.5) * 0.85, hh = eR * 2.15 * 0.85, M = 64, dz = 0.012 * k;
    const path = []; for (let q = 0; q < M; q++) { const t = 2 * Math.PI * q / M, cs = Math.cos(t), sn = Math.sin(t), px = cxE + hw * Math.sign(cs) * Math.pow(Math.abs(cs), 0.42); let py = cyE + hh * Math.sign(sn) * Math.pow(Math.abs(sn), 0.5); if (sn < 0) py += 0.5 * hh * Math.exp(-((px - cxE) ** 2) / (2 * (0.13 * hw) ** 2)) * Math.abs(sn); py += 0.05 * hh * (px - cxE) ** 2 / (hw * hw); path.push([px, py]); }
    let zp = path.map(p => faceZ2(p[0], p[1])); for (let ps = 0; ps < 3; ps++) zp = zp.map((z, q) => (zp[(q + M - 1) % M] + 2 * z + zp[(q + 1) % M]) / 4);
    const frame = path.map((p, q) => [p[0], p[1], zp[q] + dz]);
    const tubeC = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), true, 'catmullrom', 0.3), 128, r, 8, true);
    rigid(merge([tubeC(frame, 0.0058 * H)]), 'GoggleFrame', { kind: 'hard', ck: 'glassColor', double: true });
    rigid(merge([tubeC(path.map((p, q) => [cxE + (p[0] - cxE) * 1.035, cyE + (p[1] - cyE) * 1.05, zp[q] + dz * 0.25]), 0.0085 * H)]), 'GoggleFoam', { kind: 'cloth', c: '#14151a', double: true });
    const zc = faceZ2(cxE, cyE), rings = []; for (let sI = 0; sI <= 12; sI++) { const sc = 1 - sI / 12 * 0.97, ring = path.map((p, q) => { const x = cxE + (p[0] - cxE) * sc, y = cyE + (p[1] - cyE) * sc; return [x, y, zc + (zp[q] + dz * 0.9 - zc) * Math.pow(sc, 1.6) + 0.008 * H * (1 - sc * sc)]; }); rings.push(ring); }
    { const pos = [], idx = [], m = M + 1; for (const r of rings) { for (const p of r) pos.push(p[0], p[1], p[2]); pos.push(r[0][0], r[0][1], r[0][2]); } for (let a = 0; a < rings.length - 1; a++) for (let b = 0; b < m - 1; b++) { const q = a * m + b; idx.push(q, q + 1, q + m, q + 1, q + m + 1, q + m); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setIndex(idx); rigid(merge([lg]), 'GoggleLens', { kind: 'lens', c: S.lensColor || '#ffb347', op: 0.35, rough: 0.1, ior: 1.02, double: true }); }
    const vg = []; for (const s of [-1, 1]) for (const f of [0.22, 0.42, 0.62]) { const px = cxE + s * hw * f, q = path.reduce((bi, p, qq) => (p[1] > cyE && Math.abs(p[0] - px) < Math.abs(path[bi][0] - px) ? qq : bi), 0), bx = new THREE.BoxGeometry(0.02 * H, 0.0035 * H, 0.0065 * H); bx.translate(px, path[q][1] + 0.0008 * H, frame[q][2] + 0.0045 * H); vg.push(bx); }
    rigid(merge(vg), 'GoggleVents', { kind: 'cloth', c: '#14151a', double: true });
    const bg = []; for (const s of [-1, 1]) { const q = path.reduce((bi, p, qq) => (Math.abs(p[1] - cyE) < Math.abs(path[bi][1] - cyE) && Math.sign(p[0] - cxE) === s ? qq : bi), s > 0 ? 0 : M / 2), bx = new THREE.BoxGeometry(0.014 * H, 0.026 * H, 0.016 * H); bx.translate(path[q][0] + s * 0.004 * H, cyE, frame[q][2] - 0.008 * H); bg.push(bx); const cl = new THREE.BoxGeometry(0.016 * H, 0.008 * H, 0.01 * H); cl.translate(path[q][0] + s * 0.006 * H, cyE + 0.012 * H, frame[q][2] - 0.008 * H); bg.push(cl); }
    rigid(merge(bg), 'GoggleBuckles', { kind: 'hard', ck: 'glassColor', double: true });
    shellF('GoggleStrap', 'glassColor', v => dom(v) === 4 ? 0.0135 * H - Math.abs(P[v * 3 + 1] - cyE) : OUT, 0.012, { double: true, tex: false, fab: 'none' });
  }
  if (S.glasses === 'paintmask') {
    const maskStart=parts.length;
    try {
    // Merge mask geometry independently of BufferGeometryUtils and its attribute matching.
    const mergeMask=(gs)=>{const pos=[];for(const g of gs){const a=g.attributes.position,ix=g.index;for(let i=0;i<(ix?ix.count:a.count);i++){const j=ix?ix.getX(i):i;pos.push(a.getX(j),a.getY(j),a.getZ(j));}g.dispose();}if(!pos.length||!pos.every(Number.isFinite))throw new Error('Invalid mask geometry');const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(Array.from({length:pos.length/3},(_,i)=>i));return g;};
    const tube=(pts,r,closed=false)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)),closed),Math.max(20,pts.length*2),r,8,closed);
    /* The shell is measured on this head: level rays find the face from brow to under the chin and back to the ears. */
    const fit=clamp(Number(S.kitMaskFit)||1,0.9,1.25), caster=new SliceRaycaster(), skin=[skinMesh()], hairM=res.parts.filter(p=>/^Hair/i.test(p.name||'')).map(p=>new THREE.Mesh(p.geo,new THREE.MeshBasicMaterial({side:THREE.DoubleSide})));
    const reachAt=(a,y,list)=>{const R=0.4*H,dx=Math.sin(a),dz=Math.cos(a);caster.set(new THREE.Vector3(dx*R,y,cz+dz*R),new THREE.Vector3(-dx,0,-dz));const hit=caster.intersectObjects(list,false)[0];return hit?R-hit.distance:0;};
    const yTop=eyeYc+0.031*H, yBot=Math.min(B.headBot-0.014*H,eyeYc-0.080*H), NA=56, NR=30, A0=1.52, rowsY=Array.from({length:NR+1},(_,j)=>lerp(yTop,yBot,j/NR)), angs=Array.from({length:NA+1},(_,i)=>(i/NA*2-1)*A0);
    const clear=(a,y)=>(0.0075+0.0075*Math.pow(Math.cos(a),2)+0.006*Math.exp(-Math.pow((y-(eyeYc-0.050*H))/(0.020*H),2))*Math.pow(Math.cos(a),4))*H*fit;
    const R=rowsY.map(y=>angs.map(a=>reachAt(a,y,skin)));
    for(let j=0;j<=NR;j++)for(let i=0;i<=NA;i++){if(!R[j][i])R[j][i]=j?R[j-1][i]:rx;R[j][i]+=clear(angs[i],rowsY[j]);}
    const step=(yTop-yBot)/NR;
    for(let it=0;it<60;it++)for(let j=0;j<=NR;j++)for(let i=0;i<=NA;i++){const h=i&&i<NA?(R[j][i-1]+R[j][i+1])/2:0,v=j&&j<NR?(R[j-1][i]+R[j+1][i])/2:0;R[j][i]=Math.max(R[j][i],h,v);}
    for(let j=1;j<=NR;j++)for(let i=0;i<=NA;i++)R[j][i]=Math.max(R[j][i],R[j-1][i]-step*0.75);
    const rAt=(a,y)=>{const u=clamp((a/A0+1)/2,0,1)*NA,v=clamp((yTop-y)/(yTop-yBot),0,1)*NR,i=Math.min(NA-1,Math.floor(u)),j=Math.min(NR-1,Math.floor(v)),e=u-i,f=v-j;return lerp(lerp(R[j][i],R[j][i+1],e),lerp(R[j+1][i],R[j+1][i+1],e),f);};
    const pt=(a,y,o=0)=>{const r=rAt(a,y)+o;return [Math.sin(a)*r,y,cz+Math.cos(a)*r];};
    /* the outline: goggle part to the temples, lower face to the jaw, ear guards further back */
    const edge=y=>{const t=(yTop-y)/(yTop-yBot);return A0*(t<0.30?0.86+0.14*sstepF(0,0.30,t):t>0.82?1-0.30*sstepF(0.82,1,t):1);};
    const lensA=0.98, lensHi=eyeYc+0.018*H, lensLo=a=>eyeYc-0.017*H+0.011*H*Math.exp(-Math.pow(a/0.16,2));
    const inLens=(a,y)=>Math.abs(a)<lensA&&y<lensHi&&y>lensLo(a);
    const grid=(na,nr,fn)=>{const pos=[],idx=[];for(let j=0;j<=nr;j++)for(let i=0;i<=na;i++)pos.push(...fn(i/na,j/nr));for(let j=0;j<nr;j++)for(let i=0;i<na;i++){const q=j*(na+1)+i;idx.push(q,q+na+1,q+1,q+1,q+na+1,q+na+2);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g;};
    // shell: two skins joined at the edge, holes left for the lens
    { const M=120,N=60,pos=[],idx=[],at=(u,v,o)=>{const y=lerp(yTop,yBot,v),a=(u*2-1)*edge(y);return pt(a,y,o);};
      for(const [o,flip] of [[0.0032*H,false],[0,true]]){const base=pos.length/3;for(let j=0;j<=N;j++)for(let i=0;i<=M;i++)pos.push(...at(i/M,j/N,o));
        for(let j=0;j<N;j++)for(let i=0;i<M;i++){const y=lerp(yTop,yBot,(j+.5)/N),a=((i+.5)/M*2-1)*edge(y);if(inLens(a,y))continue;const q=base+j*(M+1)+i,t=[q,q+M+1,q+1,q+1,q+M+1,q+M+2];if(flip)for(let k2=0;k2<6;k2+=3)[t[k2+1],t[k2+2]]=[t[k2+2],t[k2+1]];idx.push(...t);}}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
      rigid(mergeMask([g]),'PaintballMaskShell',{kind:'hard',ck:'glassColor',double:true});
      const rim=[];for(let j=0;j<=N;j++)rim.push(at(1,j/N,0.0016*H));for(let i=M;i>=0;i--)rim.push(at(i/M,1,0.0016*H));for(let j=N;j>=0;j--)rim.push(at(0,j/N,0.0016*H));for(let i=0;i<=M;i++)rim.push(at(i/M,0,0.0016*H));
      rigid(mergeMask([tube(rim.filter((p,i)=>i%2===0),0.0022*H,true)]),'MaskEdge',{kind:'hard',c:'#1b1d21',double:true}); }
    // lens follows the same curve, slightly forward of the inner skin
    const lensPt=(u,v)=>{const a=(u*2-1)*lensA*1.01,y=lerp(lensHi+0.0012*H,lensLo(a)-0.0012*H,v);return pt(a,y,0.0018*H);};
    rigid(mergeMask([grid(64,10,lensPt)]),'PaintballPanoramicVisor',{kind:'lens',ck:'lensColor',maskVisor:true,double:true});
    { const ring=[];for(let i=0;i<=48;i++)ring.push(lensPt(i/48,0));for(let i=1;i<10;i++)ring.push(lensPt(1,i/10));for(let i=48;i>=0;i--)ring.push(lensPt(i/48,1));for(let i=9;i>0;i--)ring.push(lensPt(0,i/10));
      rigid(mergeMask([tube(ring.map(p=>{const a=Math.atan2(p[0],p[2]-cz),r=Math.hypot(p[0],p[2]-cz)+0.0024*H;return[Math.sin(a)*r,p[1],cz+Math.cos(a)*r];}),0.0026*H,true)]),'PaintballVisorSeal',{kind:'hard',c:'#171a20',double:true}); }
    // vented lower face and cheek vents
    const slot=(a0,a1,y0,y1,o)=>grid(12,1,(u,v)=>{const a=lerp(a0,a1,u),y=lerp(y0,y1,v)+(a-a0)*0;return pt(a,y,o);});
    { const slots=[],frames=[];for(let k2=0;k2<6;k2++){const y=eyeYc-0.036*H-k2*0.0068*H,w=0.40-0.035*k2;slots.push(slot(-w,w,y+0.0019*H,y-0.0019*H,0.0036*H));}
      for(const s of [-1,1])for(let k2=0;k2<3;k2++){const a=s*(0.70+0.07*k2),y=eyeYc-0.034*H-k2*0.004*H;slots.push(slot(a-s*0.018,a+s*0.018,y+0.010*H,y-0.010*H,0.0036*H));}
      frames.push(grid(24,6,(u,v)=>pt((u*2-1)*0.46,lerp(eyeYc-0.031*H,eyeYc-0.074*H,v),0.0042*H*Math.sin(Math.PI*Math.min(1,u*1.05+.0)*1)*0+0.0034*H)));
      rigid(mergeMask(slots),'MaskVents',{kind:'hard',c:'#0f1114',double:true});
      frames.forEach(g=>g.dispose()); }
    // ear guards with sound holes
    { const guards=[],holes=[];for(const s of [-1,1]){const yc=eyeYc-0.030*H,a0=s*1.34;guards.push(grid(10,12,(u,v)=>{const a=a0+s*(u-0.5)*0.30,y=yc+(0.5-v)*0.050*H,d=Math.pow(Math.abs(u*2-1),2)+Math.pow(Math.abs(v*2-1),2);return pt(a,y,0.0034*H+0.0030*H*Math.max(0,1-d));}));
        for(let k2=0;k2<4;k2++){const a=a0+s*(k2%2?0.05:-0.05),y=yc+(k2<2?0.009:-0.009)*H,p=pt(a,y,0.0068*H),g=new THREE.SphereGeometry(0.0034*H,10,8);g.scale(1,1,0.4);g.rotateY(a);g.translate(...p);holes.push(g);}}
      rigid(mergeMask(guards),'MaskEarGuard',{kind:'hard',ck:'glassColor',double:true,sh:.9});
      rigid(mergeMask(holes),'MaskVents',{kind:'hard',c:'#0f1114',double:true}); }
    // strap fitted round the back of the head, over the hair
    { const ys=eyeYc+0.008*H,path=[];for(let i=0;i<=40;i++){const a=lerp(A0*0.97,2*Math.PI-A0*0.97,i/40);path.push([a,Math.max(reachAt(a,ys,skin),reachAt(a,ys,hairM.length?hairM:skin))+0.0030*H]);}
      for(let it=0;it<30;it++)for(let i=1;i<path.length-1;i++)path[i][1]=Math.max(path[i][1],(path[i-1][1]+path[i+1][1])/2);
      path[0][1]=Math.max(path[0][1],rAt(A0,ys)+0.002*H);path[path.length-1][1]=Math.max(path[path.length-1][1],rAt(-A0,ys)+0.002*H);
      const row=(dy,o)=>path.map(([a,r])=>[Math.sin(a)*(r+o),ys+dy,cz+Math.cos(a)*(r+o)]),g=loftG([row(0.0095*H,0),row(0.0095*H,0.0022*H),row(-0.0095*H,0.0022*H),row(-0.0095*H,0),row(0.0095*H,0)],false);
      rigid(mergeMask([g]),'MaskHarness',{kind:'cloth',c:'#25272b',double:true,tex:false});
      const buckle=new THREE.BoxGeometry(0.020*H,0.022*H,0.004*H),bp=path[20];buckle.translate(Math.sin(bp[0])*(bp[1]+0.003*H),ys,cz+Math.cos(bp[0])*(bp[1]+0.003*H));rigid(mergeMask([buckle]),'MaskHarness',{kind:'hard',c:'#3a3e44',double:true}); }
    [...skin,...hairM].forEach(m=>m.material.dispose());    } catch (error) {
      for(const p of parts.splice(maskStart))p.geo.dispose();
      console.warn('Detailed paintball mask failed; using fallback',error);
      try {
    const fit = clamp(Number(S.kitMaskFit) || 1, 0.9, 1.25);
    const front = B.headZ1 + (0.011 + 0.046 * (fit - 1)) * H;
    const y = eyeYc - 0.029 * H;
    const shell = new THREE.SphereGeometry(1, 24, 14);
    shell.scale(rx * 0.94 * fit, 0.042 * H, 0.030 * H);
    shell.translate(0, y, front);
    rigid(merge([shell]), 'PaintballMaskShell', { kind: 'hard', ck: 'glassColor', double: true });
    const vents = [];
    for (const side of [-1, 1]) for (let index = 0; index < 4; index++) {
      const x = side * (0.011 + index * 0.008) * H;
      const z = front + 0.030 * H * Math.sqrt(Math.max(0.05, 1 - (x / (rx * 0.94 * fit)) ** 2));
      const vent = new THREE.BoxGeometry(0.004 * H, 0.015 * H, 0.005 * H);
      vent.rotateZ(side * -0.30);
      vent.translate(x, y, z);
      vents.push(vent);
    }
    rigid(merge(vents), 'PaintballMaskVents', { kind: 'hard', c: '#11151b', double: true });
      } catch(fallbackError) { console.warn('Paintball mask unavailable; keeping clothing',fallbackError); }
    }
  }
  if (['round','sun','aviator','cateye','wayfarer','wire'].includes(S.glasses)) {
    const ep=res.parts[1].geo.attributes.position.array, ex=[0,0],ey=[0,0],en=[0,0],er=[0,0];
    for(let i=0;i<ep.length;i+=3){const j=ep[i]<0?0:1;ex[j]+=ep[i];ey[j]+=ep[i+1];en[j]++;}
    for(let j=0;j<2;j++){ex[j]/=en[j];ey[j]/=en[j];}
    for(let i=0;i<ep.length;i+=3){const j=ep[i]<0?0:1;er[j]=Math.max(er[j],Math.hypot(ep[i]-ex[j],ep[i+1]-ey[j]));}
    const faceZ=(x,y)=>{let z=-Infinity;for(let v=0;v<NB;v++)if(dom(v)===4&&Math.abs(P[v*3]-x)<0.012*k&&Math.abs(P[v*3+1]-y)<0.018*k)z=Math.max(z,P[v*3+2]);return Number.isFinite(z)?z:B.headZ1-0.025*H;};
    const style=S.glasses, sport=style==='sun', avi=style==='aviator', feline=style==='cateye', wire=style==='wire', way=style==='wayfarer';
    const fr=[],ln=[],N=48, gap=Math.abs(ex[1]-ex[0]), rect=style==='round', w=Math.min(gap*(rect||way?0.43:0.40),(wire?0.0145:rect||way?0.0205:sport?0.022:0.019)*H), h=(avi?0.0150:wire?0.0145:sport?0.010:rect?0.0105:way?0.0125:0.0118)*H;
    const tube=(ps,r,closed=false)=>new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ps.map(p=>new THREE.Vector3(...p)),closed),Math.max(16,ps.length*2),r,8,closed);
    const straight=(ps,r)=>{const cp=new THREE.CurvePath();for(let i=0;i<ps.length-1;i++)cp.add(new THREE.LineCurve3(new THREE.Vector3(...ps[i]),new THREE.Vector3(...ps[i+1])));return new THREE.TubeGeometry(cp,ps.length*8,r,8,false);};
    /* Rigid frame: every rim, lens and bar point sits on one fixed cylindrical wrap (radius curv) and is never projected onto the face.
       The whole frame is placed once, by the nose bridge (2.5 mm clear of the nose) and pushed forward only as a single rigid piece if a rim would touch the face. */
    const curv=(sport?0.075:way?0.09:0.105)*H, drop=x=>{const q=Math.min(Math.abs(x),curv*0.92);return curv-Math.sqrt(curv*curv-q*q);};
    const bridgeY=(ey[0]+ey[1])/2+0.0015*H, clr=0.0025*k, outlines=[];
    for(let j=0;j<2;j++){
      const sg=j?1:-1,centerX=ex[j],centerY=ey[j],pts=[];
      for(let i=0;i<N;i++){const a=2*Math.PI*i/N,cs=Math.cos(a),sn=Math.sin(a),power=wire?1:avi?(sn>0?0.62:0.95):rect?0.30:way?0.45:feline?0.55:0.57;
        let x=centerX+w*Math.sign(cs)*Math.pow(Math.abs(cs),power)*(way?0.86+0.16*sn:1);
        let y=centerY+h*Math.sign(sn)*Math.pow(Math.abs(sn),power);
        /* aviator: flat top, teardrop bottom that is deepest toward the nose */
        if(avi&&sn<0){y=centerY-h*Math.pow(-sn,power)*(1+0.40*(-sg*cs));x-=sg*0.10*w*(-sn);}
        /* cat-eye: only the upper outer corner sweeps up and out */
        if(feline){y+=0.0105*H*Math.pow(Math.max(0,sg*cs),2.2)*Math.pow(Math.max(0,sn),0.6);x+=sg*0.0035*H*Math.max(0,sg*cs)*Math.max(0,sn);if(sn<0)y+=0.15*h*(-sn);}
        if(way)y+=0.0024*H*Math.max(0,sg*cs)*Math.max(0,sn);
        pts.push([x,y]);}      outlines.push(pts);
    }
    const noseZ=faceZ(0,bridgeY)+clr;
    let z0=noseZ;
    for(const pts of outlines)for(const [x,y] of pts)z0=Math.max(z0,faceZ(x,y)+clr+drop(x));
    z0=Math.min(z0,noseZ+0.012*k);
    const zArc=x=>z0-drop(x), loops=[];
    const hx=(sg,y,z)=>{let m=0;for(let v=0;v<NB;v++)if(dom(v)===4&&Math.sign(P[v*3])===sg&&Math.abs(P[v*3+1]-y)<0.012*k&&Math.abs(P[v*3+2]-z)<0.018*k)m=Math.max(m,Math.abs(P[v*3]));return m||rx;};
    const hx2=(sg,y,z)=>{let m=0;for(let v=0;v<NB;v++)if(dom(v)===4&&Math.sign(P[v*3])===sg&&Math.abs(P[v*3+1]-y)<0.008*H&&Math.abs(P[v*3+2]-z)<0.006*H)m=Math.max(m,Math.abs(P[v*3]));return m;};
    /* temple arm: from the hinge it angles in to rest on the head just in front of the ear, then hooks down behind it */
    const arm=(sg,outer,ay,r)=>{const earZ=cz-0.015*H,zH=outer[2]-0.016*H;let xT=0;for(let i=0;i<=6;i++)xT=Math.max(xT,hx2(sg,ay,lerp(zH,earZ+0.020*H,i/6)));xT=(xT||rx)+0.0016*H;const xh=Math.max(Math.abs(outer[0]),xT);
      fr.push(straight([outer,[sg*xh,ay,zH],[sg*xT,ay,earZ],[sg*(xT-0.0012*H),ay-0.012*H,earZ-0.012*H],[sg*(xT-0.003*H),ay-0.028*H,earZ-0.018*H]],r));};
    if(sport){
      /* wraparound: one curved lens across both eyes with a nose notch, a top bar and no lower rim */
      const W=Math.max(gap/2+w*1.15,0.048*H),yt=bridgeY+0.0125*H,yb0=bridgeY-0.0165*H;
      const topY=x=>yt+0.0015*H*(1-(x/W)**2)-0.003*H*(x/W)**6, botY=x=>yb0+0.007*H*Math.abs(x/W)**3+0.0105*H*Math.exp(-((x/(0.0105*H))**2));
      const NX=40,NY=8,pos=[],idx=[],lz=x=>zArc(x)-0.0003*H;
      for(let j=0;j<=NY;j++)for(let i=0;i<=NX;i++){const x=lerp(-W,W,i/NX);pos.push(x,lerp(topY(x),botY(x),j/NY),lz(x));}
      for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const q=j*(NX+1)+i;idx.push(q,q+NX+1,q+1,q+1,q+NX+1,q+NX+2);}
      const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();ln.push(g);
      const top=Array.from({length:25},(_,i)=>{const x=lerp(-W*1.01,W*1.01,i/24);return [x,topY(x)+0.0008*H,zArc(x)];});fr.push(tube(top,0.0024*H));
      fr.push(tube([[-0.006*H,bridgeY-0.006*H,zArc(0)-0.004*H],[0,bridgeY-0.001*H,zArc(0)-0.002*H],[0.006*H,bridgeY-0.006*H,zArc(0)-0.004*H]],0.0012*H));
      for(const sg of [-1,1])arm(sg,top[sg<0?0:24],topY(W)-0.0015*H,0.0024*H);
    } else {
      for(let j=0;j<2;j++){
        const sg=j?1:-1,centerX=ex[j],centerY=ey[j],pts=outlines[j].map(([x,y])=>[x,y,zArc(x)]);
        loops.push(pts);fr.push(tube(pts,(wire?0.00085:way?0.0023:rect?0.00125:0.00155)*H,true));
        /* wayfarer: heavy brow line */
        if(way){const upper=pts.filter(p=>p[1]>centerY+0.2*h).sort((a,b)=>a[0]-b[0]);if(upper.length>3)fr.push(tube(upper.map(p=>[p[0],p[1]+0.0008*H,p[2]+0.0004*H]),0.0030*H));}
        const R=8,pos=[],idx=[],lz=x=>zArc(x)-0.0003*H;
        for(let q=0;q<R;q++){const s=1-q/R;for(const p of pts){const x=centerX+(p[0]-centerX)*s;pos.push(x,centerY+(p[1]-centerY)*s,lz(x));}}
        pos.push(centerX,centerY,lz(centerX));
        for(let q=0;q<R-1;q++)for(let i=0;i<N;i++){const a=q*N+i,b=q*N+(i+1)%N,c=(q+1)*N+i,d=(q+1)*N+(i+1)%N;idx.push(a,b,c,b,d,c);}
        for(let i=0;i<N;i++)idx.push((R-1)*N+i,(R-1)*N+(i+1)%N,R*N);
        const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();ln.push(g);
        const outer=pts.reduce((a,p)=>sg*p[0]>sg*a[0]?p:a);arm(sg,outer,centerY+0.002*H,(way?0.0019:0.00125)*H);
      }
      const l=loops[0].reduce((a,p)=>p[0]>a[0]?p:a),r=loops[1].reduce((a,p)=>p[0]<a[0]?p:a);
      fr.push(tube([l,[0,(l[1]+r[1])/2+0.0015*H,zArc(0)],r],way?0.0022*H:0.0013*H));
      if(avi)fr.push(tube([[ex[0],ey[0]+h,zArc(ex[0])],[0,eyeYc+h+0.002*H,zArc(0)+0.0005*H],[ex[1],ey[1]+h,zArc(ex[1])]],0.0008*H));
    }    rigid(merge(fr),'ModernEyewearFrame',{kind:'hard',ck:'glassColor',double:true});
    rigid(merge(ln),'ModernEyewearLens',{kind:'lens',ck:'lensColor',eyewear:true,double:true});
  }
  // Imported CC0/CC-BY back equipment, baked to normalized triangle positions.
  // Source: Quaternius backpack, Polyfork kit bag, Steren Giannini scuba tank.
  if(['backpack','tactical','tank','small','adventure'].includes(S.pack)){
    const model=S.pack==='tank'?'tank':S.pack==='tactical'?'tactical':'school';
    const payload={"school":{"trim":"iwL2P9SRdwNeQBGQdwOQRjKTdwOQRjKTiwIDRu6UiwL2P9SRdwNeQBGQiwIgOpePdwNiOsyNiwIgOpePdwNeQBGQiwL2P9SRdwNiOsyNiwKlOgGMiwLGQE6OiwLGQE6OdwNeQBGQdwNiOsyNdwNeQBGQiwLGQE6OiwIdR3aRiwIdR3aRdwOQRjKTdwNeQBGQFfyQRjKTAf0dR3aRFfxeQBGQAf3GQE6OFfxeQBGQAf0dR3aRAf3GQE6OAf2lOgGMFfxiOsyNFfxiOsyNFfxeQBGQAf3GQE6OFfxeQBGQFfxiOsyNAf0gOpePAf0gOpePAf32P9SRFfxeQBGQFfyQRjKTFfxeQBGQAf32P9SRAf32P9SRAf0DRu6UFfyQRjKTiwIdR3aRiwLGQE6Oxv/oQLeNxv9MR+KQiwIdR3aRxv/oQLeNxv+7OmiLxv/oQLeNiwLGQE6OiwLGQE6OiwKlOgGMxv+7OmiLxv+7OmiLAf2lOgGMAf3GQE6OAf3GQE6Oxv/oQLeNxv+7OmiLxv/oQLeNAf3GQE6OAf0dR3aRAf0dR3aRxv9MR+KQxv/oQLeNAf32P9SRxv/UP2uSxv/URYKVxv/URYKVAf0DRu6UAf32P9SRxv/UP2uSAf0gOpePxv8KOjCQAf0gOpePxv/UP2uSAf32P9SRxv/UP2uSxv8KOjCQiwIgOpePiwL2P9SRxv/UP2uSiwIgOpePiwL2P9SRiwIDRu6Uxv/URYKVxv/URYKVxv/UP2uSiwL2P9SRiwLSMHiN0wHRMcWOxv/OME+Pxv/OME+Pxv98L4uNiwLSMHiNAf3SMHiNxv98L4uNxv/OME+Pxv/OME+Puf3RMcWOAf3SMHiNAf3SMHiNuf3nMQ2Mxv/XMKGLxv/XMKGLxv98L4uNAf3SMHiNiwLSMHiNxv98L4uNxv/XMKGLxv/XMKGL0wHnMQ2MiwLSMHiNAf23NBCPxv+tNKyPxv8KOjCQxv8KOjCQAf0gOpePAf23NBCPxv+tNKyPuf3RMcWOxv/OME+PAf23NBCPuf3RMcWOxv+tNKyPxv/OME+P0wHRMcWOxv+tNKyPiwK3NBCPxv+tNKyP0wHRMcWOiwK3NBCPiwIgOpePxv8KOjCQxv8KOjCQxv+tNKyPiwK3NBCPiwKlOgGMiwLxNGuLxv/7NNCKxv+7OmiLiwKlOgGMxv/7NNCKxv/7NNCK0wHnMQ2Mxv/XMKGLiwLxNGuL0wHnMQ2Mxv/7NNCKxv/XMKGLuf3nMQ2Mxv/7NNCKuf3nMQ2MAf3xNGuLxv/7NNCKxv/7NNCKAf3xNGuLAf2lOgGMAf2lOgGMxv+7OmiLxv/7NNCKAf3xNGuLFfzUND6NFfxiOsyNFfxiOsyNAf2lOgGMAf3xNGuLFfzUND6Nuf3nMQ2MAf3SMHiNuf3nMQ2MFfzUND6NAf3xNGuLAf3SMHiNuf3RMcWOFfzUND6Nuf3RMcWOAf23NBCPFfzUND6NAf0gOpePFfxiOsyNFfzUND6NFfzUND6NAf23NBCPAf0gOpePiwIgOpePiwK3NBCPdwPUND6NdwNiOsyNiwIgOpePdwPUND6NdwPUND6N0wHRMcWOiwLSMHiN0wHRMcWOdwPUND6NiwK3NBCPiwLSMHiN0wHnMQ2MdwPUND6NiwLxNGuLdwPUND6N0wHnMQ2MiwLxNGuLiwKlOgGMdwNiOsyNdwNiOsyNdwPUND6NiwLxNGuLyf9Wb9PR0f9TcOrKvgLfcP/KvgLfcP/KtgLeb/PRyf9Wb9PRyf9Wb9PR2/zeb/TR4/zfcALL4/zfcALL0f9TcOrKyf9Wb9PR0f9TcOrK4/zfcALL6vxccWbB6vxccWbB1//QcFHB0f9TcOrKxQJdcWLBvgLfcP/K0f9TcOrK1//QcFHBxQJdcWLB0f9TcOrK1/8wde3B6vykdNzB4/wndIrL4/wndIrL0f+zdKDL1/8wde3B0f+zdKDL4/wndIrL2/wLc7rS2/wLc7rSyf+Tc9rS0f+zdKDLtgILc7nSvgIndIjL0f+zdKDLyf+Tc9rStgILc7nS0f+zdKDL1/8wde3B0f+zdKDLvgIndIjLvgIndIjLxQKkdNjB1/8wde3Bxv8UbuvW2fyObi7X2/zeb/TR2/zeb/TRyf9Wb9PRxv8UbuvWtgLeb/PRxv8UbuvWyf9Wb9PRtgLeb/PRtAKObi7Xxv8UbuvWxv9AbH7axv8UbuvWtAKObi7XtAKObi7XtAKkbOnaxv9AbH7axv9AbH7a2fykbOna2fyObi7X2fyObi7Xxv8UbuvWxv9AbH7atAKObi7XtgLeb/PRsAN1cVbSsAN1cVbSrQP8b/fXtAKObi7XrQP8b/fXsAN1cVbStgILc7nStgILc7nStAJqccDYrQP8b/fXtAJqccDYtAL9bm7drQPQbSzcrQPQbSzcrQP8b/fXtAJqccDYtAKkbOnatAKObi7XrQP8b/fXrQPQbSzctAKkbOnarQP8b/fXyf+Tc9rSxv/kcQPZtAJqccDYtAJqccDYtgILc7nSyf+Tc9rSyf+Tc9rS2/wLc7rS2fxqccDY2fxqccDYxv/kcQPZyf+Tc9rSxv/kcQPZ2fxqccDY2fz9bm7d2fz9bm7dxv9hb9rdxv/kcQPZtAL9bm7dxv/kcQPZxv9hb9rdtAL9bm7dtAJqccDYxv/kcQPZ8PsAc6LB6vxccWbB4/zfcALL4/zfcALL6fuDckbL8PsAc6LB4/zfcALL2/zeb/TR4ft1cVfS4ft1cVfS6fuDckbL4/zfcALL6fuDckbL4ft1cVfS2/wLc7rS2/wLc7rS4/wndIrL6fuDckbL6vykdNzB8PsAc6LB6fuDckbL6vykdNzB6fuDckbL4/wndIrLrQOpavvetAKkbOnarQPQbSzctAKkbOnarQOpavvetALWaV/drQPQbSzctAL9bm7dtAJ7a5fgtAJ7a5fgrQOpavverQPQbSzcrQOpavvetAJmZrXirQPrZeHgrQOpavvetAJ7a5fgtAJmZrXirQPrZeHgtAJvZQ3ftALWaV/dtALWaV/drQOpavverQPrZeHgxv/BayDhtAJ7a5fgtAL9bm7dtAL9bm7dxv9hb9rdxv/BayDh2fz9bm7dxv/BayDhxv9hb9rd2fz9bm7d2fx7a5fgxv/BayDhxv+QZlHjxv/BayDh2fx7a5fg2fx7a5fg2fxmZrXixv+QZlHjxv+QZlHjtAJmZrXitAJ7a5fgtAJ7a5fgxv/BayDhxv+QZlHj2fx7a5fg2fz9bm7d3/vQbSzc3/vQbSzc3/upavve2fx7a5fg3/upavve3/vQbSzc2fykbOna2fykbOna2fzWaV/d3/upavve3/vrZeHg3/upavve2fzWaV/d2fzWaV/d2fxvZQ3f3/vrZeHg3/upavve3/vrZeHg2fxmZrXi2fx7a5fg3/upavve2fxmZrXi2/wLc7rS3/v8b/fX2fxqccDY2/wLc7rS4ft1cVfS3/v8b/fX4ft1cVfS2/zeb/TR2fyObi7X2fyObi7X3/v8b/fX4ft1cVfS3/v8b/fX2fyObi7X2fykbOna2fykbOna3/vQbSzc3/v8b/fX2fxqccDY3/v8b/fX3/vQbSzc3/vQbSzc2fz9bm7d2fxqccDYxv9UX+vktAI+X0fktAJmZrXitAJmZrXixv+QZlHjxv9UX+vk2fxmZrXi2fw+X0fkxv9UX+vkxv+QZlHj2fxmZrXixv9UX+vkxv8gVybmxv9UX+vk2fw+X0fk2fw+X0fk2fwVV3/lxv8gVybmxv8gVybmtAIVV3/ltAI+X0fktAI+X0fkxv9UX+vkxv8gVybm2fw+X0fk2fxmZrXi3/vrZeHg3/vrZeHg3/v8Xlri2fw+X0fk2fxvZQ3f2fy6Xm7g3/v8Xlri3/vrZeHg2fxvZQ3f3/v8Xlri3/v8Xlri2fzSVpvh3/vzVo3j2fzSVpvh3/v8Xlri2fy6Xm7g3/vzVo3j2fwVV3/l2fw+X0fk2fw+X0fk3/v8Xlri3/vzVo3j2fy6Xm7g2fxvZQ3fxv9GZXHexv9GZXHexv+lXsrf2fy6Xm7gtAK6Xm7gxv+lXsrfxv9GZXHexv9GZXHetAJvZQ3ftAK6Xm7gxv+lXsrftALSVpvhxv/HVvTgtALSVpvhxv+lXsrftAK6Xm7gxv+lXsrfxv/HVvTg2fzSVpvh2fy6Xm7gxv+lXsrf2fzSVpvh2fzWaV/d2fykbOnaxv9AbH7axv9AbH7axv+Qadbc2fzWaV/dtALWaV/dxv+Qadbcxv9AbH7axv9AbH7atAKkbOnatALWaV/dxv+QadbctAJvZQ3fxv9GZXHetALWaV/dtAJvZQ3fxv+Qadbcxv+Qadbcxv9GZXHe2fxvZQ3f2fzWaV/dxv+Qadbc2fxvZQ3f2fzSTqvi2fzSVpvhxv/HVvTgxv/HVvTgxv/KTgTi2fzSTqvitALSTqvixv/KTgTixv/HVvTgxv/HVvTgtALSVpvhtALSTqvixv/KTgTitAKtRRPkxv+eRW/jtAKtRRPkxv/KTgTitALSTqvixv/KTgTixv+eRW/j2fytRRPk2fzSTqvixv/KTgTi2fytRRPkrQPzVo3jrQPoTqDktALSTqvitALSTqvitALSVpvhrQPzVo3jrQPoTqDktAIVV3/ltAL+TpTmrQPzVo3jtAIVV3/lrQPoTqDkrQPdRf7lrQPoTqDktAL+TpTmtAL+TpTmtAIMRunnrQPdRf7lrQPoTqDkrQPdRf7ltAKtRRPktAKtRRPktALSTqvirQPoTqDkxv8GTzvntAL+TpTmtAIVV3/ltAIVV3/lxv8gVybmxv8GTzvn2fwVV3/l2fz+TpTmxv8GTzvnxv8gVybm2fwVV3/lxv8GTzvnxv8cRo3oxv8GTzvn2fz+TpTm2fz+TpTm2fwMRunnxv8cRo3oxv8cRo3otAIMRunntAL+TpTmtAL+TpTmxv8GTzvnxv8cRo3otAJvZQ3frQPrZeHgrQP8XlrirQP8XlritAK6Xm7gtAJvZQ3ftAI+X0fkrQP8XlrirQPrZeHgrQPrZeHgtAJmZrXitAI+X0fkrQPzVo3jrQP8XlritAI+X0fktAI+X0fktAIVV3/lrQPzVo3jrQP8XlrirQPzVo3jtALSVpvhtALSVpvhtAK6Xm7grQP8Xlrixv93O33qtAJOO+LptAIMRunntAIMRunnxv8cRo3oxv93O33q2fwMRunn2fxOO+Lpxv93O33qxv8cRo3o2fwMRunnxv93O33qxv8rMF3sxv93O33q2fxOO+Lp2fxOO+Lp2fz1L8nrxv8rMF3sxv8rMF3stAL1L8nrtAJOO+LptAJOO+Lpxv93O33qxv8rMF3s2fxOO+Lp2fwMRunn3/vdRf7l3/vdRf7l3/vUOhPo2fxOO+Lp2fytRRPk2fxZOkPm3/vUOhPo3/vdRf7l2fytRRPk3/vUOhPo3/tSLwzq3/vUOhPo2fxZOkPm2fxZOkPm2fyvLk/o3/tSLwzq3/tSLwzq2fz1L8nr3/vUOhPo2fxOO+Lp3/vUOhPo2fz1L8nr2fxZOkPm2fytRRPkxv+eRW/jxv+eRW/jxv8xOqnl2fxZOkPmtAJZOkPmxv8xOqnlxv+eRW/jxv+eRW/jtAKtRRPktAJZOkPmxv8xOqnltAKvLk/oxv95LrvntAKvLk/oxv8xOqnltAJZOkPmxv8xOqnlxv95Lrvn2fyvLk/o2fxZOkPmxv8xOqnl2fyvLk/o3/voTqDk2fz+TpTm2fwVV3/l2fwVV3/l3/vzVo3j3/voTqDk2fzSTqvi3/voTqDk3/vzVo3j3/vzVo3j2fzSVpvh2fzSTqvi3/voTqDk2fytRRPk3/vdRf7l2fytRRPk3/voTqDk2fzSTqvi3/vdRf7l2fwMRunn2fz+TpTm2fz+TpTm3/voTqDk3/vdRf7lxv9PJX3ttAIzJePstAL1L8nrtAL1L8nrxv8rMF3sxv9PJX3t2fz1L8nr2fwzJePsxv9PJX3txv8rMF3s2fz1L8nrxv9PJX3txv/7Gq/txv9PJX3t2fwzJePs2fwzJePs2fwIGxDtxv/7Gq/txv/7Gq/ttAIIGxDttAIzJePstAIzJePsxv9PJX3txv/7Gq/t2fwzJePs2fz1L8nr3/tSLwzq3/tSLwzq3/veJBXr2fwzJePs2fyvLk/o2fyJJEfp3/veJBXr3/tSLwzq2fyvLk/o3/veJBXr3/svGzDr3/veJBXr2fyJJEfp2fyJJEfp2fxWG1Dp3/svGzDr3/veJBXr3/svGzDr2fwIGxDt2fwzJePs3/veJBXr2fwIGxDt2fyJJEfp2fyvLk/oxv95Lrvnxv95Lrvnxv9sJK3o2fyJJEfptAKJJEfpxv9sJK3oxv95Lrvnxv95LrvntAKvLk/otAKJJEfpxv9sJK3otAJWG1Dpxv9jG7DotAJWG1Dpxv9sJK3otAKJJEfpxv9sJK3oxv9jG7Do2fxWG1Dp2fyJJEfpxv9sJK3o2fxWG1DptAKtRRPkrQPdRf7lrQPUOhPotAKtRRPkrQPUOhPotAJZOkPmrQPdRf7ltAIMRunntAJOO+LptAJOO+LprQPUOhPorQPdRf7lrQPUOhPotAL1L8nrrQNSLwzqtAL1L8nrrQPUOhPotAJOO+LprQNSLwzqtAKvLk/otAJZOkPmtAJZOkPmrQPUOhPorQNSLwzqxv+2EvXn2fyIEo/o2fxWG1Dp2fxWG1Dpxv9jG7Doxv+2EvXntAJWG1DptAKIEo/oxv+2EvXnxv9jG7DotAJWG1Dpxv+2EvXnxv8pDNvmxv+2EvXntAKIEo/otAKIEo/otALgC2bnxv8pDNvmxv8pDNvm2fzgC2bn2fyIEo/o2fyIEo/oxv+2EvXnxv8pDNvmtAKIEo/otAJWG1DprQMvGzDrrQMvGzDrrQP/EVzqtAKIEo/otAIIGxDttAJ1ESrsrQP/EVzqrQMvGzDrtAIIGxDtrQP/EVzqrQMICwjprQP/EVzqtAJ1ESrstAJ1ESrstAIvCqvqrQMICwjprQMICwjptALgC2bnrQP/EVzqtAKIEo/orQP/EVzqtALgC2bntAJ1ESrstAIIGxDtxv/7Gq/txv/7Gq/txv9IEcTstAJ1ESrs2fx1ESrsxv9IEcTsxv/7Gq/txv/7Gq/t2fwIGxDt2fx1ESrsxv9IEcTs2fwvCqvqxv/nCTbr2fwvCqvqxv9IEcTs2fx1ESrsxv9IEcTsxv/nCTbrtAIvCqvqtAJ1ESrsxv9IEcTstAIvCqvqtAKvLk/orQNSLwzqrQPeJBXrrQPeJBXrtAKJJEfptAKvLk/otAIzJePsrQPeJBXrrQNSLwzqrQNSLwzqtAL1L8nrtAIzJePsrQPeJBXrtAIIGxDtrQMvGzDrtAIIGxDtrQPeJBXrtAIzJePsrQMvGzDrtAJWG1DptAKJJEfptAKJJEfprQPeJBXrrQMvGzDrtALnBgjptAIvCqvqxv/nCTbrxv/nCTbrxv+IBoDptALnBgjp2fznBgjpxv+IBoDpxv/nCTbrxv/nCTbr2fwvCqvq2fznBgjp2fznBgjp2fxOBVHmxv/dBKjmxv/dBKjmxv+IBoDp2fznBgjptALnBgjpxv+IBoDpxv/dBKjmxv/dBKjmtAJOBVHmtALnBgjp2fwvCqvq3/sICwjp3/sDCKLn2fwvCqvq3/sDCKLn2fznBgjp2fwfCTvm3/sDCKLn3/sICwjp3/sICwjp2fzgC2bn2fwfCTvm2fwfCTvm2fzzB0rk3/ugBk7l3/ugBk7l3/sDCKLn2fwfCTvm2fxOBVHm2fznBgjp3/sDCKLn2fxOBVHm3/sDCKLn3/ugBk7lxv9+CcTl2fwfCTvm2fzgC2bn2fzgC2bnxv8pDNvmxv9+CcTltALgC2bntAIfCTvmxv9+CcTltALgC2bnxv9+CcTlxv8pDNvmtAIfCTvmtALzB0rkxv9+CcTlxv9kCPTjxv9+CcTltALzB0rkxv9+CcTlxv9kCPTj2fzzB0rkxv9+CcTl2fzzB0rk2fwfCTvm2fwIGxDt3/v/EVzq2fx1ESrs2fwIGxDt3/svGzDr3/v/EVzq2fyIEo/o3/v/EVzq3/svGzDr3/svGzDr2fxWG1Dp2fyIEo/o3/v/EVzq2fzgC2bn3/sICwjp2fzgC2bn3/v/EVzq2fyIEo/o3/sICwjp2fwvCqvq2fx1ESrs2fx1ESrs3/v/EVzq3/sICwjp3/uOBDPh2fxOBVHm3/ugBk7l2fxOBVHm3/uOBDPh2fwRA5Xh3/ugBk7l2fzzB0rk2fwLBtDg2fwLBtDg3/uOBDPh3/ugBk7l2fxYBK3W3/vBAn/W3/uOBDPh2fxYBK3W3/uOBDPh2fwLBtDg3/vBAn/W2fwpAVHW2fwRA5Xh2fwRA5Xh3/uOBDPh3/vBAn/W2fwLBtDg2fzzB0rkxv9kCPTjxv9kCPTjxv+KBq/g2fwLBtDgtAILBtDgxv+KBq/gxv9kCPTjxv9kCPTjtALzB0rktAILBtDgxv+KBq/gtAJYBK3Wxv/gBLzWtAJYBK3Wxv+KBq/gtAILBtDgxv+KBq/gxv/gBLzW2fxYBK3W2fwLBtDgxv+KBq/g2fxYBK3WrQOgBk7lrQOOBDPhtAILBtDgtAILBtDgtALzB0rkrQOgBk7lrQOOBDPhrQOgBk7ltAJOBVHmtAIRA5XhrQOOBDPhtAJOBVHmtAIRA5XhtAIpAVHWrQPBAn/WrQPBAn/WrQOOBDPhtAIRA5XhrQPBAn/WtAJYBK3WrQOOBDPhtAJYBK3WtAILBtDgrQOOBDPhtAIfCTvmtALgC2bnrQMICwjprQMICwjprQMDCKLntAIfCTvmrQMDCKLnrQMICwjptAIvCqvqtAIvCqvqtALnBgjprQMDCKLnrQMDCKLntALnBgjptAJOBVHmtAJOBVHmrQOgBk7lrQMDCKLntAIfCTvmrQMDCKLnrQOgBk7lrQOgBk7ltALzB0rktAIfCTvmxv9WBOHA2fzLA8HA2fxYBK3W2fxYBK3Wxv/gBLzWxv9WBOHAtAJYBK3WtALLA8HAxv9WBOHAxv/gBLzWtAJYBK3Wxv9WBOHAxv+UBCWrxv9WBOHAtALLA8HAtALLA8HAtAIOBPuqxv+UBCWrxv+UBCWr2fwOBPuq2fzLA8HA2fzLA8HAxv9WBOHAxv+UBCWrrQPBAn/WrQMrAmPAtALLA8HAtALLA8HAtAJYBK3WrQPBAn/WrQPBAn/WtAIpAVHWrQMrAmPAtAKLAAXArQMrAmPAtAIpAVHWtAKLAAXAtALoAAKqrQN7An+qrQN7An+qrQMrAmPAtAKLAAXArQMrAmPArQN7An+qtAIOBPuqtAIOBPuqtALLA8HArQMrAmPAxv+hAELWxv8AAOa/tAKLAAXAtAKLAAXAtAIpAVHWxv+hAELWxv+hAELW2fwpAVHW2fyLAAXA2fyLAAXAxv8AAOa/xv+hAELWxv8AAOa/2fyLAAXA2fzoAAKq2fzoAAKqxv9hANmpxv8AAOa/tALoAAKqtAKLAAXAxv8AAOa/xv9hANmptALoAAKqxv8AAOa/xv+TArbhtAJOBVHmxv/dBKjmtAIRA5XhtAJOBVHmxv+TArbhxv+TArbhxv/dBKjm2fxOBVHm2fwRA5Xhxv+TArbh2fxOBVHm2fwRA5Xh2fwpAVHWxv+hAELWxv+hAELWxv+TArbh2fwRA5XhtAIRA5Xhxv+TArbhxv+hAELWxv+hAELWtAIpAVHWtAIRA5Xhxv9DBZKh2fzKBEqh2fwOBPuq2fwOBPuqxv+UBCWrxv9DBZKhtAIOBPuqtALKBEqhxv9DBZKhxv+UBCWrtAIOBPuqxv9DBZKhxv9kBuqdxv9DBZKhtALKBEqhtALKBEqhtAL+BX6dxv9kBuqdxv9kBuqd2fz+BX6d2fzKBEqh2fzKBEqhxv9DBZKhxv9kBuqdrQN7An+qrQNeA3GgtALKBEqhtALKBEqhtAIOBPuqrQN7An+qrQN7An+qtALoAAKqrQNeA3GgtALyAZifrQNeA3GgtALoAAKqrQPNBDmcrQNeA3GgtALyAZiftALyAZiftAKbA/SarQPNBDmcrQNeA3GgrQPNBDmctAL+BX6dtAL+BX6dtALKBEqhrQNeA3Ggxv9hANmpxv95AVCftALyAZiftALyAZiftALoAAKqxv9hANmpxv9hANmp2fzoAAKq2fzyAZif2fzyAZifxv95AVCfxv9hANmpxv95AVCf2fzyAZif2fybA/Sa2fybA/Saxv81A4iaxv95AVCftAKbA/SatALyAZifxv95AVCftAKbA/Saxv95AVCfxv81A4ia3/srAmPA2fyLAAXA2fwpAVHW3/srAmPA2fwpAVHW3/vBAn/W3/vBAn/W2fxYBK3W2fzLA8HA2fzLA8HA3/srAmPA3/vBAn/W3/srAmPA2fwOBPuq3/t7An+q2fwOBPuq3/srAmPA2fzLA8HA3/t7An+q2fzoAAKq2fyLAAXA2fyLAAXA3/srAmPA3/t7An+q1//QcFHB1v+TcCe0xAIgcSu0xAIgcSu0xQJdcWLB1//QcFHB1//QcFHB6vxccWbB6fwfcTC06fwfcTC01v+TcCe01//QcFHB6fwfcTC04/yQb3Cn0f8Ib4Gn0f8Ib4Gn1v+TcCe06fwfcTC0xAIgcSu01v+TcCe00f8Ib4Gn0f8Ib4GnvgKQb2ynxAIgcSu07/vEckW06fwfcTC06vxccWbB7/vEckW06vxccWbB8PsAc6LB8PsAc6LB6vykdNzB6fxqdFm06fxqdFm07/vEckW08PsAc6LB4/zCcv6m6vspcTin7/vEckW04/zCcv6m7/vEckW06fxqdFm06vspcTin4/yQb3Cn6fwfcTC06fwfcTC07/vEckW06vspcTin1v/2dF606fxqdFm06vykdNzB6vykdNzB1/8wde3B1v/2dF60xQKkdNjBxAJqdFS01v/2dF601/8wde3BxQKkdNjB1v/2dF601v/2dF60vgLCcvqm0f9Kc+mmvgLCcvqm1v/2dF60xAJqdFS01v/2dF600f9Kc+mm4/zCcv6m4/zCcv6m6fxqdFm01v/2dF60tgILc7nSuAODckPLvgIndIjLtgILc7nSsAN1cVbSuAODckPLsAN1cVbStgLeb/PRvgLfcP/KvgLfcP/KuAODckPLsAN1cVbSvgLfcP/KxQJdcWLBvwMBc5zBvwMBc5zBuAODckPLvgLfcP/KuAODckPLvwMBc5zBxQKkdNjBxQKkdNjBvgIndIjLuAODckPL5PuHbYGe4/yQb3Cn6vspcTin4/yQb3Cn5PuHbYGe3vwXbDmf6vspcTin4/zCcv6m3vz4bsid3vz4bsid5PuHbYGe6vspcTin5PuHbYGe3vz4bsid2vxNasWX2vxNasWX4PstaQWZ5PuHbYGe3vwXbDmf5PuHbYGe4PstaQWZ4PstaQWZ2vwMaESa3vwXbDmfzP+ba3SfvgKQb2yn0f8Ib4GnvgKQb2ynzP+ba3SfuQIVbDSfzP+ba3Sf0f8Ib4Gn4/yQb3Cn3vwXbDmfzP+ba3Sf4/yQb3Cn3vwXbDmf2vwMaESayP+rZ6yayP+rZ6yazP+ba3Sf3vwXbDmfuQIVbDSfzP+ba3SfyP+rZ6yayP+rZ6yatQIKaECauQIVbDSfuAMpcTKnswOFbXueuQL2bsSduQL2bsSdvgLCcvqmuAMpcTKnuAMpcTKnvgKQb2ynswOFbXueuQIVbDSfswOFbXuevgKQb2ynrwMqaQGZswOFbXueuQIVbDSfuQIVbDSftQIKaECarwMqaQGZrwMqaQGZtQJKasKXswOFbXueuQL2bsSdswOFbXuetQJKasKXvwMBc5zBvQPFcj+0xAJqdFS0xAJqdFS0xQKkdNjBvwMBc5zBvwMBc5zBxQJdcWLBvQPFcj+0xAIgcSu0vQPFcj+0xQJdcWLBxAIgcSu0vgKQb2ynuAMpcTKnuAMpcTKnvQPFcj+0xAIgcSu0vQPFcj+0uAMpcTKnvgLCcvqmvgLCcvqmxAJqdFS0vQPFcj+02fwvI+aR2fyUFfySxv+vFZ2Txv82I4yS2fwvI+aRxv+vFZ2Txv9ODEqWxv+vFZ2T2fyUFfyS2fyUFfyS2fwZDLKVxv9ODEqWxv9ODEqWtAIZDLKVtAKUFfyStAKUFfySxv+vFZ2Txv9ODEqWxv+vFZ2TtAKUFfyStAIvI+aRtAIvI+aRxv82I4ySxv+vFZ2TtAL4FDWPxv/eFJSOxv8BI1+Nxv8BI1+NtAIIIwSOtAL4FDWPxv/eFJSOtALgCiWSxv+sCo6RtALgCiWSxv/eFJSOtAL4FDWPxv/eFJSOxv+sCo6R2fzgCiWS2fz4FDWPxv/eFJSO2fzgCiWS2fz4FDWP2fwIIwSOxv8BI1+Nxv8BI1+Nxv/eFJSO2fz4FDWP2fwIIwSO2fz4FDWP3/tGFRmR3/scI/WP2fwIIwSO3/tGFRmR3/t9C+yT3/tGFRmR2fz4FDWP2fz4FDWP2fzgCiWS3/t9C+yT3/t9C+yT2fwZDLKV3/tGFRmR2fyUFfyS3/tGFRmR2fwZDLKV2fyUFfyS2fwvI+aR3/scI/WP3/scI/WP3/tGFRmR2fyUFfySrQMnVF2TtAI8RcGUrQM8RcyStAI8RcGUrQMnVF2TtAIoVFKVrQM8RcyStAI8RdaQtAIoVGiRtAIoVGiRrQMnVF2TrQM8RcyStAIoVGiRtAJ/Xw+SrQNXX++TrQNXX++TrQMnVF2TtAIoVGiRtAIxX9CVtAIoVFKVrQMnVF2TrQNXX++TtAIxX9CVrQMnVF2T2fw0X9CV3/tcX/CT3/sqVF2T3/sqVF2T2fwqVFKV2fw0X9CV2fwqVGiR3/sqVF2T3/tcX/CT3/tcX/CT2fyCXw+S2fwqVGiR3/s9RcyS3/sqVF2T2fwqVGiR2fwqVGiR2fw9RdaQ3/s9RcyS3/sqVF2T3/s9RcyS2fw9RcGU2fwqVFKV3/sqVF2T2fw9RcGUtQJKasKXtAIBZgSUxv83ZnmTtQJKasKXxv83ZnmTyP+salmXxv+OX2+Rxv83ZnmTtAIBZgSUtAIBZgSUtAJ/Xw+Sxv+OX2+Rxv+OX2+R2fyCXw+S2fwFZgaU2fwFZgaUxv83ZnmTxv+OX2+Rxv83ZnmT2fwFZgaU2vxNasWX2vxNasWXyP+salmXxv83ZnmTxv+VZNaX2fw0X9CVxv8lX3CW2fzLZEyX2fw0X9CVxv+VZNaXxv+VZNaXxv8lX3CWtAIxX9CVtALHZEqXxv+VZNaXtAIxX9CVtALHZEqXtQIKaECayP+rZ6yayP+rZ6yaxv+VZNaXtALHZEqX2fzLZEyXxv+VZNaXyP+rZ6yayP+rZ6ya2vwMaESa2fzLZEyXtAKUFfySrQNGFRmRrQMcI/WPrQMcI/WPtAIvI+aRtAKUFfySrQNGFRmRtAIZDLKVrQN9C+yTtAIZDLKVrQNGFRmRtAKUFfySrQN9C+yTtALgCiWStAL4FDWPtAL4FDWPrQNGFRmRrQN9C+yTtAIIIwSOrQMcI/WPrQNGFRmRrQNGFRmRtAL4FDWPtAIIIwSOrQN9C+yTtAIZDLKVrQPABteXtAKqB2qZrQPABteXtAIZDLKVtAKqB2qZtAL+BX6drQPNBDmcrQPNBDmcrQPABteXtAKqB2qZrQPNBDmctAKbA/SarQPABteXtAKbA/SatALWBUSWrQPABteXrQN9C+yTrQPABteXtALWBUSWtALWBUSWtALgCiWSrQN9C+yT3/t9C+yT2fzgCiWS2fzWBUSW2fzWBUSW3/vABteX3/t9C+yT2fybA/Sa3/vABteX2fzWBUSW2fybA/Sa3/vNBDmc3/vABteX2fyqB2qZ3/vABteX3/vNBDmc3/vNBDmc2fz+BX6d2fyqB2qZ3/vABteX2fyqB2qZ2fwZDLKV3/vABteX2fwZDLKV3/t9C+yTtALWBUSWxv+IBb6Vxv+sCo6Rxv+sCo6RtALgCiWStALWBUSWxv81A4iaxv+IBb6VtALWBUSWtALWBUSWtAKbA/Saxv81A4iaxv81A4ia2fybA/Sa2fzWBUSW2fzWBUSWxv+IBb6Vxv81A4ia2fzWBUSW2fzgCiWSxv+sCo6Rxv+sCo6Rxv+IBb6V2fzWBUSW3/teA3Gg2fzyAZif2fzoAAKq2fzoAAKq3/t7An+q3/teA3Gg2fzKBEqh3/teA3Gg3/t7An+q3/t7An+q2fwOBPuq2fzKBEqh3/teA3Gg2fz+BX6d3/vNBDmc2fz+BX6d3/teA3Gg2fzKBEqh3/vNBDmc2fybA/Sa2fzyAZif2fzyAZif3/teA3Gg3/vNBDmc3vz4bsid4/zCcv6m0f9Kc+mm0f9Kc+mmzP9yb4id3vz4bsiduQL2bsSdzP9yb4id0f9Kc+mm0f9Kc+mmvgLCcvqmuQL2bsSdzP9yb4idtQJKasKXyP+salmXuQL2bsSdtQJKasKXzP9yb4idzP9yb4idyP+salmX2vxNasWX3vz4bsidzP9yb4id2vxNasWX3/s9RcyS3/v9MxiR2fz9Mw2T2fz9Mw2T2fw9RcGU3/s9RcyS3/v9MxiR2fw9RdaQ2fz9MyKP3/s9RcyS2fw9RdaQ3/v9MxiR3/scI/WP3/v9MxiR2fz9MyKP2fz9MyKP2fwIIwSO3/scI/WP3/v9MxiR3/scI/WP2fwvI+aR2fz9Mw2T3/v9MxiR2fwvI+aR4PstaQWZ3/toZamV2fzLZEyX2fzLZEyX2vwMaESa4PstaQWZ3/toZamV4PstaQWZ2vxNasWX2fwFZgaU3/toZamV2vxNasWX3/toZamV2fyCXw+S3/tcX/CT2fyCXw+S3/toZamV2fwFZgaU3/tcX/CT2fw0X9CV2fzLZEyX2fzLZEyX3/toZamV3/tcX/CT2fwZDLKV2fyqB2qZxv/5B/CZ2fwZDLKVxv/5B/CZxv9ODEqWxv/5B/CZ2fyqB2qZ2fz+BX6d2fz+BX6dxv9kBuqdxv/5B/CZtAL+BX6dtAKqB2qZxv/5B/CZtAL+BX6dxv/5B/CZxv9kBuqdxv/5B/CZtAKqB2qZtAIZDLKVtAIZDLKVxv9ODEqWxv/5B/CZrQP9MxiRtAIvI+aRrQMcI/WPtAIvI+aRrQP9MxiRtAL9Mw2TrQMcI/WPtAIIIwSOtAL9MyKPtAL9MyKPrQP9MxiRrQMcI/WPrQP9MxiRtAL9MyKPtAI8RdaQtAI8RdaQrQM8RcySrQP9MxiRtAL9Mw2TrQP9MxiRrQM8RcySrQM8RcyStAI8RcGUtAL9Mw2TtAJ/Xw+StAIoVGiRxv8pVMGQxv+OX2+RtAJ/Xw+Sxv8pVMGQxv88RS+Qxv8pVMGQtAIoVGiRtAIoVGiRtAI8RdaQxv88RS+Qxv8pVMGQxv88RS+Q2fw9RdaQ2fwqVGiRxv8pVMGQ2fw9RdaQxv8pVMGQ2fwqVGiR2fyCXw+S2fyCXw+Sxv+OX2+Rxv8pVMGQtAI8RdaQtAL9MyKPxv/9M3uOxv88RS+QtAI8RdaQxv/9M3uOxv/9M3uOtAIIIwSOxv8BI1+NtAIIIwSOxv/9M3uOtAL9MyKPxv/9M3uOxv8BI1+N2fwIIwSO2fz9MyKPxv/9M3uO2fwIIwSO2fz9MyKP2fw9RdaQxv88RS+Qxv88RS+Qxv/9M3uO2fz9MyKPxv8pVPmV2fw9RcGUxv88RWiV2fw9RcGUxv8pVPmV2fwqVFKVxv88RWiVtAI8RcGUtAIoVFKVtAIoVFKVxv8pVPmVxv88RWiVtAIoVFKVtAIxX9CVxv8lX3CWxv8lX3CWxv8pVPmVtAIoVFKV2fwqVFKVxv8pVPmVxv8lX3CWxv8lX3CW2fw0X9CV2fwqVFKVxv82I4ySxv/9M7ST2fz9Mw2T2fz9Mw2T2fwvI+aRxv82I4ySxv82I4yStAIvI+aRtAL9Mw2TtAL9Mw2Txv/9M7STxv82I4ySxv/9M7STtAL9Mw2TtAI8RcGUtAI8RcGUxv88RWiVxv/9M7ST2fz9Mw2Txv/9M7STxv88RWiVxv88RWiV2fw9RcGU2fz9Mw2TrQNXX++TrQNkZaeVtALHZEqXtALHZEqXtAIxX9CVrQNXX++TrQNkZaeVrQNXX++TtAJ/Xw+StAIBZgSUrQNkZaeVtAJ/Xw+SrQNkZaeVtAIBZgSUtQJKasKXrQNkZaeVtQJKasKXrwMqaQGZrwMqaQGZtQIKaECatALHZEqXtALHZEqXrQNkZaeVrwMqaQGZizXyJsLB0Db2IMLBLDf9IPzD5jUBJ/zDizXyJsLBLDf9IPzDizXyJsLBLDf9IIe/0Db2IMLBLDf9IIe/izXyJsLB5jUBJ4e/5jUBJ4e/izXyJsLBCjQsLsLBCjQsLsLBZTRCLoe/5jUBJ4e/5jUBJ/zDZTRCLvzDCjQsLsLBCjQsLsLBizXyJsLB5jUBJ/zDZThkJ8LBCjhWJ4e/hDbJLoe/hDbJLoe/3jbfLsLBZThkJ8LBsDkxIcLBVDkqIYe/CjhWJ4e/CjhWJ4e/ZThkJ8LBsDkxIcLBsDkxIcLBZThkJ8LBCjhWJ/zDCjhWJ/zDVDkqIfzDsDkxIcLBhDbJLvzDCjhWJ/zDZThkJ8LB3jbfLsLBhDbJLvzDZThkJ8LB+DYrJ8m+QDgUIcm+LDf9IIe/LDf9IIe/5jUBJ4e/+DYrJ8m+QDgUIcm++DYrJ8m+CjhWJ4e/CjhWJ4e/VDkqIYe/QDgUIcm+dDWFLsm+hDbJLoe/+DYrJ8m+CjhWJ4e/+DYrJ8m+hDbJLoe/dDWFLsm++DYrJ8m+5jUBJ4e/5jUBJ4e/ZTRCLoe/dDWFLsm+/Dd1HfzDEjmAHbvEQDgUIbvEQDgUIbvELDf9IPzD/Dd1HfzDEjmAHbvEJzqKHfzDVDkqIfzDVDkqIfzDQDgUIbvEEjmAHbvEgjnCG/zDMzo7HGjDEjmAHbvEJzqKHfzDEjmAHbvEMzo7HGjDEjmAHbvElzgwHGjDgjnCG/zDlzgwHGjDEjmAHbvE/Dd1HfzDgjnCG/zDlzgwHGjDqDkuG8LBlzgwHGjDbTi9G8LBqDkuG8LBqDkuG8LBMzo7HGjDgjnCG/zDMzo7HGjDqDkuG8LBmDrIG8LBqDkuG8LBMzo7HBvAmDrIG8LBgjnCG4e/Mzo7HBvAqDkuG8LBqDkuG8LBbTi9G8LBlzgwHBvAlzgwHBvAgjnCG4e/qDkuG8LB5jUBJ/zD+DYrJ7vEdDWFLrvEdDWFLrvEZTRCLvzD5jUBJ/zD+DYrJ7vECjhWJ/zDhDbJLvzDhDbJLvzDdDWFLrvE+DYrJ7vEQDgUIbvEVDkqIfzDCjhWJ/zDCjhWJ/zD+DYrJ7vEQDgUIbvE+DYrJ7vELDf9IPzDQDgUIbvELDf9IPzD+DYrJ7vE5jUBJ/zDEjmAHcm+gjnCG4e/lzgwHBvA/Dd1HYe/EjmAHcm+lzgwHBvAEjmAHcm+Mzo7HBvAgjnCG4e/JzqKHYe/Mzo7HBvAEjmAHcm+EjmAHcm+VDkqIYe/JzqKHYe/QDgUIcm+VDkqIYe/EjmAHcm+QDgUIcm+EjmAHcm+/Dd1HYe//Dd1HYe/LDf9IIe/QDgUIcm+gzqOHcLBJzqKHYe/VDkqIYe/VDkqIYe/sDkxIcLBgzqOHcLBgzqOHcLBmDrIG8LBMzo7HBvAMzo7HBvAJzqKHYe/gzqOHcLBgzqOHcLBMzo7HGjDmDrIG8LBJzqKHfzDMzo7HGjDgzqOHcLBVDkqIfzDJzqKHfzDgzqOHcLBsDkxIcLBVDkqIfzDgzqOHcLBoDdyHcLBbTi9G8LBlzgwHGjD/Dd1HfzDoDdyHcLBlzgwHGjDoDdyHcLBlzgwHBvAbTi9G8LB/Dd1HYe/lzgwHBvAoDdyHcLB/Dd1HYe/oDdyHcLB0Db2IMLB0Db2IMLBLDf9IIe//Dd1HYe//Dd1HfzDLDf9IPzD0Db2IMLB0Db2IMLBoDdyHcLB/Dd1HfzDEBlgEMLBWgtvEMLBWgsFEKHEWgsFEKHEEBn3D6HEEBlgEMLBEBlgEMLBWgsFEOK+WgtvEMLBEBlgEMLBEBn3D+K+WgsFEOK+/SNVEMLBBSTtD+K+EBn3D+K+EBn3D+K+EBlgEMLB/SNVEMLB/SNVEMLBEBlgEMLBEBn3D6HEEBn3D6HEBSTtD6HE/SNVEMLBWwvIDu29WgsFEOK+EBn3D+K+EBn3D+K+ERm6Du29WwvIDu29ERm6Du29XAuLDeK+WwvIDu29ERm6Du29Ehl9DeK+XAuLDeK+HSS0Du29NiR7DeK+Ehl9DeK+Ehl9DeK+ERm6Du29HSS0Du29BSTtD+K+HSS0Du29ERm6Du29BSTtD+K+ERm6Du29EBn3D+K+XAsiDcLBXAuLDeK+Ehl9DeK+Ehl9DeK+ExkUDcLBXAsiDcLBEhl9DaHEXAuLDaHEXAsiDcLBXAsiDcLBExkUDcLBEhl9DaHEPiQSDcLBNiR7DaHEExkUDcLBEhl9DaHEExkUDcLBNiR7DaHENiR7DeK+ExkUDcLBEhl9DeK+NiR7DeK+PiQSDcLBExkUDcLBVylQEMLB/SNVEMLBBSTtD6HEBSTtD6HEdynrD6HEVylQEMLBVylQEMLBBSTtD+K+/SNVEMLBVylQEMLBdynrD+K+BSTtD+K+dynrD+K+VylQEMLBDixvEMLBDixvEMLBSiwREOK+dynrD+K+DixvEMLBVylQEMLBdynrD6HEdynrD6HESiwREKHEDixvEMLBdynrD+K+1Sm9Du29HSS0Du29HSS0Du29BSTtD+K+dynrD+K+1Sm9Du29NiR7DeK+HSS0Du291Sm9Du29NCqODeK+NiR7DeK+/Sz5Du29ry3gDeK+NCqODeK+NCqODeK+1Sm9Du29/Sz5Du291Sm9Du29SiwREOK+/Sz5Du29SiwREOK+1Sm9Du29dynrD+K+PiQSDcLBNiR7DeK+NCqODeK+NCqODeK+UyopDcLBPiQSDcLBNCqODaHENiR7DaHEPiQSDcLBPiQSDcLBUyopDcLBNCqODaHEUyopDcLBry3gDaHENCqODaHE6y2DDcLBry3gDaHEUyopDcLBry3gDeK+UyopDcLBNCqODeK+ry3gDeK+6y2DDcLBUyopDcLBWwvIDpfFXAuLDaHEERm6DpfFEhl9DaHEERm6DpfFXAuLDaHEWwvIDpfFERm6DpfFEBn3D6HEEBn3D6HEWgsFEKHEWwvIDpfFERm6DpfFHSS0DpfFBSTtD6HEBSTtD6HEEBn3D6HEERm6DpfFEhl9DaHENiR7DaHEHSS0DpfFHSS0DpfFERm6DpfFEhl9DaHEVgynPa3BRgwPPs2+cRedPdK+cRedPdK+dBc1PbLBVgynPa3BbRedPZLEQwwOPo3EVgynPa3BVgynPa3BdBc1PbLBbRedPZLEkiGePLfBnSEDPZfEbRedPZLEbRedPZLEdBc1PbLBkiGePLfBkiGePLfBdBc1PbLBcRedPdK+cRedPdK+oSEDPde+kiGePLfBDgxEP4LFQwwOPo3EXhfUPofFbRedPZLEXhfUPofFQwwOPo3EDgxEP4LFXhfUPofFUBcLQJLEUBcLQJLE2gt6QI3EDgxEP4LFXhfUPofFxiExPozF7yFfP5fE7yFfP5fEUBcLQJLEXhfUPofFbRedPZLEnSEDPZfExiExPozFxiExPozFXhfUPofFbRedPZLETRdzQLLBygviQK3B2gt6QI3E2gt6QI3EUBcLQJLETRdzQLLBTRdzQLLBUxcLQNK+3Qt7QM2+3Qt7QM2+ygviQK3BTRdzQLLB/iHEP7fB8iFfP9e+TRdzQLLBUxcLQNK+TRdzQLLB8iFfP9e+7yFfP5fETRdzQLLBUBcLQJLE7yFfP5fE/iHEP7fBTRdzQLLBxiExPozFnSEDPZfE2SkZPJzE2SkZPJzEXCoqPZHFxiExPozF7yFfP5fEXCoqPZHF4Co6PpzE7yFfP5fExiExPozFXCoqPZHF4Co6PpzEXCoqPZHFhzB8O5XFhzB8O5XFbDFRPKDE4Co6PpzEXCoqPZHF2SkZPJzEpC+nOqDEpC+nOqDEhzB8O5XFXCoqPZHFrim+O7zBkiGePLfBoSEDPde+oSEDPde+3CkYPN2+rim+O7zBrim+O7zB2SkZPJzEnSEDPZfErim+O7zBnSEDPZfEkiGePLfBWS9fOsDBpC+nOqDE2SkZPJzE2SkZPJzErim+O7zBWS9fOsDBWS9fOsDBrim+O7zB3CkYPN2+3CkYPN2+pi+lOuG+WS9fOsDBYCooPee9yiExPuK98iFfP9e+4yo5Pt2+YCooPee98iFfP9e+3CkYPN2+oSEDPde+yiExPuK9yiExPuK9YCooPee93CkYPN2+izB6O+u9pi+lOuG+YCooPee93CkYPN2+YCooPee9pi+lOuG+izB6O+u9YCooPee94yo5Pt2+4yo5Pt2+bjFPPOG+izB6O+u9EgxFP9i93Qt7QM2+UxcLQNK+UxcLQNK+YhfUPt29EgxFP9i9YhfUPt29cRedPdK+RgwPPs2+YhfUPt29RgwPPs2+EgxFP9i9yiExPuK9oSEDPde+cRedPdK+cRedPdK+YhfUPt29yiExPuK98iFfP9e+yiExPuK9YhfUPt298iFfP9e+YhfUPt29UxcLQNK+8jNAEsLBXjQREqHEaTUFFqHEaTUFFqHE9jQiFsLB8jNAEsLB8jNAEsLB3TFwEcLBPjIvEaHEPjIvEaHEXjQREqHE8jNAEsLB8jNAEsLBXjQREuK+PjIvEeK+3TFwEcLB8jNAEsLBPjIvEeK+aTUFFuK+XjQREuK+8jNAEsLBaTUFFuK+8jNAEsLB9jQiFsLB6Db1EOK+GzhWFeK+jjg5FcLBjjg5FcLBVDfGEMLB6Db1EOK+6Db1EOK+VDfGEMLB6DRkD8LB6DRkD8LBhjSmD+K+6Db1EOK+6Db1EKHEhjSmD6HE6DRkD8LB6DRkD8LBVDfGEMLB6Db1EKHE6Db1EKHEVDfGEMLBjjg5FcLBjjg5FcLBGzhWFaHE6Db1EKHEGzhWFaHEozWDEZfF6Db1EKHEGzhWFaHEwjauFZfFozWDEZfFozWDEZfFhjSmD6HE6Db1EKHEYjNqEJfFhjSmD6HEozWDEZfFYjNqEJfFozWDEZfFXjQREqHEXjQREqHEPjIvEaHEYjNqEJfFXjQREqHEozWDEZfFwjauFZfFwjauFZfFaTUFFqHEXjQREqHEUzVVMe29mDWrKu29MzS2KuK+7DNVMeK+UzVVMe29MzS2KuK+mDWrKu29UzVVMe29uTZVMeK+uTZVMeK+/jahKuK+mDWrKu29UzVVMe29QjabNeK+uTZVMeK+6jR+Ne29QjabNeK+UzVVMe296jR+Ne29UzVVMe297DNVMeK+7DNVMeK+kjNhNeK+6jR+Ne297DNWMaHEUzVXMZfF6jSBNZfF6jSBNZfFkjNjNaHE7DNWMaHEUzVXMZfFuTZWMaHEQTadNaHEQTadNaHE6jSBNZfFUzVXMZfFmDWsKpfF/jahKqHEuTZWMaHEuTZWMaHEUzVXMZfFmDWsKpfFUzVXMZfFMzS2KqHEmDWsKpfFMzS2KqHEUzVXMZfF7DNWMaHE2zRaOeK+bjFPPOG+uTGXPMDBuTGXPMDBPzWCOcLB2zRaOeK+tDamNcLBQjabNeK+2zRaOeK+2zRaOeK+PzWCOcLBtDamNcLBtDamNcLBPzWCOcLB2jRcOaHE2jRcOaHEQTadNaHEtDamNcLBuTGXPMDBbDFRPKDE2jRcOaHE2jRcOaHEPzWCOcLBuTGXPMDBIDJMOMLBIDNYNcLBkjNjNaHEgzJ0OKHEIDJMOMLBkjNjNaHEIDJMOMLBkjNhNeK+IDNYNcLBhDJyOOK+kjNhNeK+IDJMOMLBIDJMOMLBWS9fOsDBpi+lOuG+pi+lOuG+hDJyOOK+IDJMOMLBIDJMOMLBgzJ0OKHEpC+nOqDEWS9fOsDBIDJMOMLBpC+nOqDEXjQREuK+aTUFFuK+wjauFe29wjauFe29ozWDEe29XjQREuK+XjQREuK+ozWDEe29YjNqEO29YjNqEO29PjIvEeK+XjQREuK+hjSmD+K+ozWDEe296Db1EOK+hjSmD+K+YjNqEO29ozWDEe29ozWDEe29wjauFe29GzhWFeK+GzhWFeK+6Db1EOK+ozWDEe29VjCND+29PjIvEeK+YjNqEO29PjIvEeK+VjCND+29Yi+BEOK+Yi+BEOK+VjCND+29/Sz5Du29/Sz5Du29SiwREOK+Yi+BEOK+VjCND+29SjGZDuK+ry3gDeK+ry3gDeK+/Sz5Du29VjCND+29YjNqEO29hjSmD+K+SjGZDuK+SjGZDuK+VjCND+29YjNqEO29YjNqEJfFVjCND5fFSjGZDqHESjGZDqHEhjSmD6HEYjNqEJfF/Sz5DpfFry3gDaHEVjCND5fFSjGZDqHEVjCND5fFry3gDaHE/Sz5DpfFVjCND5fFYi+BEKHEYi+BEKHESiwREKHE/Sz5DpfFYjNqEJfFPjIvEaHEVjCND5fFYi+BEKHEVjCND5fFPjIvEaHEhjSmD+K+6DRkD8LBmzFIDsLBhjSmD+K+mzFIDsLBSjGZDuK+6y2DDcLBry3gDeK+SjGZDuK+SjGZDuK+mzFIDsLB6y2DDcLBSjGZDqHEry3gDaHE6y2DDcLB6y2DDcLBmzFIDsLBSjGZDqHEmzFIDsLBhjSmD6HESjGZDqHE6DRkD8LBhjSmD6HEmzFIDsLBHSS0DpfFNiR7DaHE1Sm9DpfFNCqODaHE1Sm9DpfFNiR7DaHEHSS0DpfF1Sm9DpfFdynrD6HEdynrD6HEBSTtD6HEHSS0DpfF1Sm9DpfF/Sz5DpfFSiwREKHESiwREKHEdynrD6HE1Sm9DpfFNCqODaHEry3gDaHE/Sz5DpfF/Sz5DpfF1Sm9DpfFNCqODaHE/iHEP7fB7yFfP5fE4Co6PpzE4Co6PpzEDiuUPrzB/iHEP7fB4yo5Pt2+8iFfP9e+/iHEP7fB/iHEP7fBDiuUPrzB4yo5Pt2+uTGXPMDBbjFPPOG+DiuUPrzB4yo5Pt2+DiuUPrzBbjFPPOG+bDFRPKDEuTGXPMDBDiuUPrzBbDFRPKDEDiuUPrzB4Co6PpzEBjXsH6HEaDbCH5fFmDWsKpfFmDWsKpfFMzS2KqHEBjXsH6HEaDbCH5fFyzeZH6HE/jahKqHE/jahKqHEmDWsKpfFaDbCH5fFwjauFZfFGzhWFaHEyzeZH6HEyzeZH6HEaDbCH5fFwjauFZfFaDbCH5fFaTUFFqHEwjauFZfFaTUFFqHEaDbCH5fFBjXsH6HEgzJ0OKHErjPpOJfFhzB8O5XFhzB8O5XFpC+nOqDEgzJ0OKHErjPpOJfFbDFRPKDEhzB8O5XFbDFRPKDErjPpOJfF2jRcOaHE6jSBNZfFQTadNaHE2jRcOaHE2jRcOaHErjPpOJfF6jSBNZfFrjPpOJfFkjNjNaHE6jSBNZfFkjNjNaHErjPpOJfFgzJ0OKHE3TFwEcLBES/SEMLBYi+BEKHEYi+BEKHEPjIvEaHE3TFwEcLBES/SEMLBDixvEMLBSiwREKHESiwREKHEYi+BEKHEES/SEMLBES/SEMLBYi+BEOK+SiwREOK+DixvEMLBES/SEMLBSiwREOK+Yi+BEOK+ES/SEMLB3TFwEcLB3TFwEcLBPjIvEeK+Yi+BEOK+aDbCH+29wjauFe29aTUFFuK+BjXsH+K+aDbCH+29aTUFFuK+wjauFe29aDbCH+29yzeZH+K+yzeZH+K+GzhWFeK+wjauFe29aDbCH+29/jahKuK+yzeZH+K+mDWrKu29/jahKuK+aDbCH+29mDWrKu29aDbCH+29BjXsH+K+BjXsH+K+MzS2KuK+mDWrKu29MTdWMcLBuTZVMeK+QjabNeK+QjabNeK+tDamNcLBMTdWMcLBMTdWMcLBdTeeKsLB/jahKuK+/jahKuK+uTZVMeK+MTdWMcLBMTdWMcLB/jahKqHEdTeeKsLB/jahKqHEMTdWMcLBuTZWMaHEQTadNaHEuTZWMaHEMTdWMcLBtDamNcLBQTadNaHEMTdWMcLByzeZH+K+/jahKuK+dTeeKsLBdTeeKsLBQTiLH8LByzeZH+K+QTiLH8LBjjg5FcLBGzhWFeK+yzeZH+K+QTiLH8LBGzhWFeK+QTiLH8LBGzhWFaHEjjg5FcLBGzhWFaHEQTiLH8LByzeZH6HEyzeZH6HEQTiLH8LBdTeeKsLBdTeeKsLB/jahKqHEyzeZH6HEvDO5KsLBMzS2KqHE7DNWMaHE7DNWMaHEdTNWMcLBvDO5KsLBvDO5KsLBdTNWMcLB7DNVMeK+7DNVMeK+MzS2KuK+vDO5KsLB7DNVMeK+dTNWMcLBIDNYNcLBIDNYNcLBkjNhNeK+7DNVMeK+7DNWMaHEkjNjNaHEIDNYNcLBIDNYNcLBdTNWMcLB7DNWMaHE9jQiFsLBaTUFFqHEBjXsH6HEBjXsH6HEkDT6H8LB9jQiFsLB9jQiFsLBkDT6H8LBBjXsH+K+BjXsH+K+aTUFFuK+9jQiFsLBMzS2KuK+BjXsH+K+kDT6H8LBvDO5KsLBMzS2KuK+kDT6H8LBkDT6H8LBBjXsH6HEMzS2KqHEMzS2KqHEvDO5KsLBkDT6H8LBsDPlOO296jR+Ne29kjNhNeK+kjNhNeK+hDJyOOK+sDPlOO292zRaOeK+QjabNeK+6jR+Ne296jR+Ne29sDPlOO292zRaOeK+izB6O+u9bjFPPOG+sDPlOO292zRaOeK+sDPlOO29bjFPPOG+izB6O+u9sDPlOO29hDJyOOK+hDJyOOK+pi+lOuG+izB6O+u9dcryJsLB1Mj9IPzDMMn2IMLB1Mj9IPzDdcryJsLBGsoBJ/zDdcryJsLBMMn2IMLB1Mj9IIe/GsoBJ4e/dcryJsLB1Mj9IIe/GsoBJ4e/m8tCLoe/9sssLsLB9sssLsLBdcryJsLBGsoBJ4e/GsoBJ/zDdcryJsLB9sssLsLB9sssLsLBm8tCLvzDGsoBJ/zDfMnJLoe/9sdWJ4e/m8dkJ8LBIsnfLsLBfMnJLoe/m8dkJ8LBUMYxIcLBm8dkJ8LB9sdWJ4e/9sdWJ4e/rMYqIYe/UMYxIcLBUMYxIcLBrMYqIfzD9sdWJ/zD9sdWJ/zDm8dkJ8LBUMYxIcLBm8dkJ8LB9sdWJ/zDfMnJLvzDfMnJLvzDIsnfLsLBm8dkJ8LBCMkrJ8m+1Mj9IIe/wMcUIcm+1Mj9IIe/CMkrJ8m+GsoBJ4e/wMcUIcm+rMYqIYe/9sdWJ4e/9sdWJ4e/CMkrJ8m+wMcUIcm+CMkrJ8m+9sdWJ4e/fMnJLoe/fMnJLoe/jMqFLsm+CMkrJ8m+GsoBJ4e/CMkrJ8m+jMqFLsm+jMqFLsm+m8tCLoe/GsoBJ4e/wMcUIbvE7saAHbvEBMh1HfzDBMh1HfzD1Mj9IPzDwMcUIbvE7saAHbvErMYqIfzD2cWKHfzDwMcUIbvErMYqIfzD7saAHbvE7saAHbvEzcU7HGjDfsbCG/zD2cWKHfzDzcU7HGjD7saAHbvE7saAHbvEfsbCG/zDaccwHGjDBMh1HfzD7saAHbvEaccwHGjDWMYuG8LBaccwHGjDfsbCG/zDk8e9G8LBaccwHGjDWMYuG8LBfsbCG/zDzcU7HGjDWMYuG8LBaMXIG8LBWMYuG8LBzcU7HGjDWMYuG8LBaMXIG8LBzcU7HBvAzcU7HBvAfsbCG4e/WMYuG8LBWMYuG8LBaccwHBvAk8e9G8LBaccwHBvAWMYuG8LBfsbCG4e/jMqFLrvECMkrJ7vEGsoBJ/zDGsoBJ/zDm8tCLvzDjMqFLrvEjMqFLrvEfMnJLvzDCMkrJ7vE9sdWJ/zDCMkrJ7vEfMnJLvzDwMcUIbvECMkrJ7vE9sdWJ/zD9sdWJ/zDrMYqIfzDwMcUIbvECMkrJ7vEwMcUIbvE1Mj9IPzD1Mj9IPzDGsoBJ/zDCMkrJ7vE7saAHcm+accwHBvAfsbCG4e/accwHBvA7saAHcm+BMh1HYe/fsbCG4e/zcU7HBvA7saAHcm+2cWKHYe/7saAHcm+zcU7HBvA7saAHcm+2cWKHYe/rMYqIYe/rMYqIYe/wMcUIcm+7saAHcm+BMh1HYe/7saAHcm+wMcUIcm+wMcUIcm+1Mj9IIe/BMh1HYe/rMYqIYe/2cWKHYe/fcWOHcLBUMYxIcLBrMYqIYe/fcWOHcLBfcWOHcLBzcU7HBvAaMXIG8LB2cWKHYe/zcU7HBvAfcWOHcLBfcWOHcLBaMXIG8LBzcU7HGjDzcU7HGjD2cWKHfzDfcWOHcLBfcWOHcLB2cWKHfzDrMYqIfzDrMYqIfzDUMYxIcLBfcWOHcLBYMhyHcLBaccwHGjDk8e9G8LBBMh1HfzDaccwHGjDYMhyHcLBYMhyHcLBk8e9G8LBaccwHBvABMh1HYe/YMhyHcLBaccwHBvABMh1HYe/1Mj9IIe/MMn2IMLBMMn2IMLBYMhyHcLBBMh1HYe/BMh1HfzDYMhyHcLBMMn2IMLBMMn2IMLB1Mj9IPzDBMh1HfzDpvQFEKHEpvRvEMLB8OZgEMLBpvQFEKHE8OZgEMLB8Ob3D6HEpvRvEMLBpvQFEOK+8OZgEMLB8Ob3D+K+8OZgEMLBpvQFEOK+8Ob3D+K++9vtD+K+A9xVEMLBA9xVEMLB8OZgEMLB8Ob3D+K+A9xVEMLB+9vtD6HE8Ob3D6HE8Ob3D6HE8OZgEMLBA9xVEMLBpfTIDu297+a6Du298Ob3D+K+8Ob3D+K+pvQFEOK+pfTIDu29pfTIDu29pPSLDeK+7+a6Du297uZ9DeK+7+a6Du29pPSLDeK+7uZ9DeK+ytt7DeK+49u0Du2949u0Du297+a6Du297uZ9DeK+7+a6Du2949u0Du29+9vtD+K++9vtD+K+8Ob3D+K+7+a6Du29pPQiDcLB7eYUDcLB7uZ9DeK+7uZ9DeK+pPSLDeK+pPQiDcLBpPQiDcLBpPSLDaHE7uZ9DaHE7uZ9DaHE7eYUDcLBpPQiDcLB7eYUDcLBytt7DaHEwtsSDcLB7eYUDcLB7uZ9DaHEytt7DaHE7eYUDcLBwtsSDcLBytt7DeK+ytt7DeK+7uZ9DeK+7eYUDcLB+9vtD6HEqdZQEMLBidbrD6HE+9vtD6HEA9xVEMLBqdZQEMLBA9xVEMLB+9vtD+K+qdZQEMLBidbrD+K+qdZQEMLB+9vtD+K+idbrD+K+ttMREOK+8tNvEMLB8tNvEMLBqdZQEMLBidbrD+K+8tNvEMLBttMREKHEidbrD6HEidbrD6HEqdZQEMLB8tNvEMLB49u0Du29K9a9Du29idbrD+K+idbrD+K++9vtD+K+49u0Du2949u0Du29ytt7DeK+K9a9Du29zNWODeK+K9a9Du29ytt7DeK+zNWODeK+UdLgDeK+A9P5Du29A9P5Du29K9a9Du29zNWODeK+K9a9Du29A9P5Du29ttMREOK+ttMREOK+idbrD+K+K9a9Du29wtsSDcLBrdUpDcLBzNWODeK+zNWODeK+ytt7DeK+wtsSDcLBwtsSDcLBytt7DaHEzNWODaHEzNWODaHErdUpDcLBwtsSDcLBrdUpDcLBzNWODaHEUdLgDaHEFdKDDcLBrdUpDcLBUdLgDaHErdUpDcLBFdKDDcLBUdLgDeK+UdLgDeK+zNWODeK+rdUpDcLB7+a6DpfF7uZ9DaHEpPSLDaHE7+a6DpfFpPSLDaHEpfTIDpfFpfTIDpfFpvQFEKHE8Ob3D6HE8Ob3D6HE7+a6DpfFpfTIDpfF+9vtD6HE49u0DpfF7+a6DpfF+9vtD6HE7+a6DpfF8Ob3D6HE49u0DpfFytt7DaHE7uZ9DaHE7uZ9DaHE7+a6DpfF49u0DpfFqvOnPa3BjOg1PbLBj+idPdK+j+idPdK+uvMPPs2+qvOnPa3BqvOnPa3BvfMOPo3Ek+idPZLEk+idPZLEjOg1PbLBqvOnPa3Bk+idPZLEY94DPZfEbt6ePLfBbt6ePLfBjOg1PbLBk+idPZLEbt6ePLfBX94DPde+j+idPdK+j+idPdK+jOg1PbLBbt6ePLfBoujUPofFk+idPZLEvfMOPo3EoujUPofFvfMOPo3E8vNEP4LF8vNEP4LFJvR6QI3EsOgLQJLEsOgLQJLEoujUPofF8vNEP4LFEd5fP5fEOt4xPozFoujUPofFEd5fP5fEoujUPofFsOgLQJLEOt4xPozFY94DPZfEk+idPZLEk+idPZLEoujUPofFOt4xPozFJvR6QI3ENvTiQK3Bs+hzQLLBJvR6QI3Es+hzQLLBsOgLQJLENvTiQK3BI/R7QM2+s+hzQLLBregLQNK+s+hzQLLBI/R7QM2+s+hzQLLBregLQNK+Dt5fP9e+s+hzQLLBDt5fP9e+At7EP7fBs+hzQLLBAt7EP7fBEd5fP5fEEd5fP5fEsOgLQJLEs+hzQLLBJ9YZPJzEY94DPZfEOt4xPozFOt4xPozFpNUqPZHFJ9YZPJzEpNUqPZHFOt4xPozFEd5fP5fEINU6PpzEpNUqPZHFEd5fP5fEec98O5XFpNUqPZHFINU6PpzEINU6PpzElM5RPKDEec98O5XFec98O5XFXNCnOqDEpNUqPZHFJ9YZPJzEpNUqPZHFXNCnOqDEX94DPde+bt6ePLfBUta+O7zBX94DPde+Uta+O7zBJNYYPN2+bt6ePLfBY94DPZfEUta+O7zBJ9YZPJzEUta+O7zBY94DPZfEJ9YZPJzEXNCnOqDEp9BfOsDBp9BfOsDBUta+O7zBJ9YZPJzEp9BfOsDBWtClOuG+JNYYPN2+JNYYPN2+Uta+O7zBp9BfOsDBDt5fP9e+oNUoPee9HdU5Pt2+Dt5fP9e+Nt4xPuK9oNUoPee9Nt4xPuK9X94DPde+JNYYPN2+JNYYPN2+oNUoPee9Nt4xPuK9oNUoPee9JNYYPN2+WtClOuG+WtClOuG+dc96O+u9oNUoPee9HdU5Pt2+oNUoPee9dc96O+u9dc96O+u9ks5PPOG+HdU5Pt2+7vNFP9i9nujUPt29regLQNK+regLQNK+I/R7QM2+7vNFP9i97vNFP9i9uvMPPs2+nujUPt29j+idPdK+nujUPt29uvMPPs2+j+idPdK+X94DPde+Nt4xPuK9Nt4xPuK9nujUPt29j+idPdK+nujUPt29Nt4xPuK9Dt5fP9e+Dt5fP9e+regLQNK+nujUPt29l8oFFqHEossREqHEDsxAEsLBl8oFFqHEDsxAEsLBCssiFsLBDsxAEsLBws0vEaHEI85wEcLBws0vEaHEDsxAEsLBossREqHEDsxAEsLBws0vEeK+ossREuK+I85wEcLBws0vEeK+DsxAEsLBDsxAEsLBossREuK+l8oFFuK+l8oFFuK+CssiFsLBDsxAEsLBGMn1EOK+rMjGEMLBcsc5FcLBcsc5FcLB5cdWFeK+GMn1EOK+GMtkD8LBrMjGEMLBGMn1EOK+GMn1EOK+esumD+K+GMtkD8LBGMtkD8LBesumD6HEGMn1EKHEGMn1EKHErMjGEMLBGMtkD8LBGMn1EKHE5cdWFaHEcsc5FcLBcsc5FcLBrMjGEMLBGMn1EKHEXcqDEZfFPsmuFZfF5cdWFaHE5cdWFaHEGMn1EKHEXcqDEZfFesumD6HEXcqDEZfFGMn1EKHEesumD6HEnsxqEJfFXcqDEZfFossREqHEXcqDEZfFnsxqEJfFnsxqEJfFws0vEaHEossREqHEossREqHEl8oFFqHEPsmuFZfFPsmuFZfFXcqDEZfFossREqHErcpVMe29zcu2KuK+aMqrKu29zcu2KuK+rcpVMe29FMxVMeK+aMqrKu29AsmhKuK+R8lVMeK+R8lVMeK+rcpVMe29aMqrKu29rcpVMe29R8lVMeK+vsmbNeK+vsmbNeK+Fst+Ne29rcpVMe29FMxVMeK+rcpVMe29Fst+Ne29Fst+Ne29bsxhNeK+FMxVMeK+FsuBNZfFrcpXMZfFFMxWMaHEFMxWMaHEbsxjNaHEFsuBNZfFrcpXMZfFv8mdNaHER8lWMaHEFsuBNZfFv8mdNaHErcpXMZfFaMqsKpfFrcpXMZfFR8lWMaHER8lWMaHEAsmhKqHEaMqsKpfFrcpXMZfFaMqsKpfFzcu2KqHEFMxWMaHErcpXMZfFzcu2KqHER86XPMDBks5PPOG+JctaOeK+JctaOeK+wcqCOcLBR86XPMDBTMmmNcLBwcqCOcLBJctaOeK+JctaOeK+vsmbNeK+TMmmNcLBTMmmNcLBv8mdNaHEJstcOaHEJstcOaHEwcqCOcLBTMmmNcLBR86XPMDBwcqCOcLBJstcOaHEJstcOaHElM5RPKDER86XPMDB4M1MOMLBbsxjNaHE4MxYNcLBfc10OKHEbsxjNaHE4M1MOMLB4M1MOMLB4MxYNcLBbsxhNeK+fM1yOOK+4M1MOMLBbsxhNeK+WtClOuG+p9BfOsDB4M1MOMLBWtClOuG+4M1MOMLBfM1yOOK+4M1MOMLBXNCnOqDEfc10OKHEp9BfOsDBXNCnOqDE4M1MOMLBossREuK+XcqDEe29PsmuFe29PsmuFe29l8oFFuK+ossREuK+nsxqEO29XcqDEe29ossREuK+ossREuK+ws0vEeK+nsxqEO29XcqDEe29esumD+K+GMn1EOK+nsxqEO29esumD+K+XcqDEe295cdWFeK+PsmuFe29XcqDEe295cdWFeK+XcqDEe29GMn1EOK+nsxqEO29ws0vEeK+qs+ND+29ntCBEOK+qs+ND+29ws0vEeK+A9P5Du29qs+ND+29ntCBEOK+ntCBEOK+ttMREOK+A9P5Du29A9P5Du29UdLgDeK+qs+ND+29ts6ZDuK+qs+ND+29UdLgDeK+nsxqEO29qs+ND+29ts6ZDuK+ts6ZDuK+esumD+K+nsxqEO29nsxqEJfFesumD6HEts6ZDqHEts6ZDqHEqs+ND5fFnsxqEJfFqs+ND5fFts6ZDqHEUdLgDaHEUdLgDaHEA9P5DpfFqs+ND5fFntCBEKHEqs+ND5fFA9P5DpfFA9P5DpfFttMREKHEntCBEKHEqs+ND5fFws0vEaHEnsxqEJfFws0vEaHEqs+ND5fFntCBEKHEZc5IDsLBGMtkD8LBesumD+K+esumD+K+ts6ZDuK+Zc5IDsLBFdKDDcLBZc5IDsLBts6ZDuK+ts6ZDuK+UdLgDeK+FdKDDcLBFdKDDcLBUdLgDaHEts6ZDqHEts6ZDqHEZc5IDsLBFdKDDcLBZc5IDsLBts6ZDqHEesumD6HEGMtkD8LBZc5IDsLBesumD6HEK9a9DpfFzNWODaHEytt7DaHEK9a9DpfFytt7DaHE49u0DpfFidbrD6HEK9a9DpfF49u0DpfF49u0DpfF+9vtD6HEidbrD6HEK9a9DpfFttMREKHEA9P5DpfFttMREKHEK9a9DpfFidbrD6HEA9P5DpfFUdLgDaHEzNWODaHEzNWODaHEK9a9DpfFA9P5DpfFAt7EP7fB8tSUPrzBINU6PpzEINU6PpzEEd5fP5fEAt7EP7fBAt7EP7fBDt5fP9e+HdU5Pt2+HdU5Pt2+8tSUPrzBAt7EP7fB8tSUPrzBHdU5Pt2+ks5PPOG+8tSUPrzBks5PPOG+R86XPMDB8tSUPrzBR86XPMDBlM5RPKDElM5RPKDEINU6PpzE8tSUPrzBaMqsKpfFmMnCH5fF+srsH6HE+srsH6HEzcu2KqHEaMqsKpfFmMnCH5fFAsmhKqHENciZH6HEaMqsKpfFAsmhKqHEmMnCH5fFPsmuFZfFmMnCH5fFNciZH6HENciZH6HE5cdWFaHEPsmuFZfFmMnCH5fFPsmuFZfFl8oFFqHE+srsH6HEmMnCH5fFl8oFFqHEec98O5XFUszpOJfFfc10OKHEfc10OKHEXNCnOqDEec98O5XFec98O5XFlM5RPKDEUszpOJfFJstcOaHEUszpOJfFlM5RPKDEJstcOaHEv8mdNaHEFsuBNZfFFsuBNZfFUszpOJfFJstcOaHEUszpOJfFFsuBNZfFbsxjNaHEbsxjNaHEfc10OKHEUszpOJfFI85wEcLBws0vEaHEntCBEKHEntCBEKHE79DSEMLBI85wEcLBttMREKHE8tNvEMLB79DSEMLBttMREKHE79DSEMLBntCBEKHE79DSEMLBttMREOK+ntCBEOK+8tNvEMLBttMREOK+79DSEMLBntCBEOK+ws0vEeK+I85wEcLBI85wEcLB79DSEMLBntCBEOK+mMnCH+29l8oFFuK+PsmuFe29l8oFFuK+mMnCH+29+srsH+K+PsmuFe295cdWFeK+NciZH+K+NciZH+K+mMnCH+29PsmuFe29mMnCH+29NciZH+K+AsmhKuK+AsmhKuK+aMqrKu29mMnCH+29+srsH+K+mMnCH+29aMqrKu29aMqrKu29zcu2KuK++srsH+K+vsmbNeK+R8lVMeK+z8hWMcLBTMmmNcLBvsmbNeK+z8hWMcLBz8hWMcLBAsmhKuK+i8ieKsLBAsmhKuK+z8hWMcLBR8lVMeK+z8hWMcLBi8ieKsLBAsmhKqHER8lWMaHEz8hWMcLBAsmhKqHEz8hWMcLBR8lWMaHEv8mdNaHEv8mdNaHETMmmNcLBz8hWMcLBNciZH+K+v8eLH8LBi8ieKsLBi8ieKsLBAsmhKuK+NciZH+K+v8eLH8LB5cdWFeK+csc5FcLB5cdWFeK+v8eLH8LBNciZH+K+v8eLH8LBcsc5FcLB5cdWFaHENciZH6HEv8eLH8LB5cdWFaHENciZH6HEAsmhKqHEi8ieKsLBi8ieKsLBv8eLH8LBNciZH6HERMy5KsLBi8xWMcLBFMxWMaHEFMxWMaHEzcu2KqHERMy5KsLBRMy5KsLBzcu2KuK+FMxVMeK+FMxVMeK+i8xWMcLBRMy5KsLBFMxVMeK+bsxhNeK+4MxYNcLB4MxYNcLBi8xWMcLBFMxVMeK+FMxWMaHEi8xWMcLB4MxYNcLB4MxYNcLBbsxjNaHEFMxWMaHECssiFsLBcMv6H8LB+srsH6HE+srsH6HEl8oFFqHECssiFsLBCssiFsLBl8oFFuK++srsH+K++srsH+K+cMv6H8LBCssiFsLBcMv6H8LB+srsH+K+zcu2KuK+zcu2KuK+RMy5KsLBcMv6H8LBzcu2KqHE+srsH6HEcMv6H8LBRMy5KsLBzcu2KqHEcMv6H8LBUMzlOO29bsxhNeK+Fst+Ne29bsxhNeK+UMzlOO29fM1yOOK+Fst+Ne29vsmbNeK+JctaOeK+JctaOeK+UMzlOO29Fst+Ne29UMzlOO29ks5PPOG+dc96O+u9ks5PPOG+UMzlOO29JctaOeK+fM1yOOK+UMzlOO29dc96O+u9dc96O+u9WtClOuG+fM1yOOK+QBAcZuHRWRGNY13Q8BLYYrXY8BLYYrXYEBLtZN7aQBAcZuHRpRGraH7SQBAcZuHREBLtZN7apRGraH7SEBLtZN7asRMDZx7csRMDZx7cEBLtZN7achNxYrThchNxYrThQRX/Y4jjsRMDZx7cEBLtZN7a8BLYYrXYJxTkYPjeJxTkYPjechNxYrThEBLtZN7agxWGaXfRpRGraH7SsRMDZx7csRMDZx7cixe1Z1fbgxWGaXfRgxWGaXfRixe1Z1fbKBsDZ2rZKBsDZ2rZPRmraL7PgxWGaXfRixe1Z1fbHBmDZPfipRz/Y9vgpRz/Y9vgKBsDZ2rZixe1Z1fbixe1Z1fbsRMDZx7cQRX/Y4jjQRX/Y4jjHBmDZPfiixe1Z1fbFRztZD3XNRocZkbOPRmraL7PKBsDZ2rZFRztZD3XPRmraL7PgRrYYvjVrxiNY7XNNRocZkbONRocZkbOFRztZD3XgRrYYvjVFRztZD3X2hvkYC7cgRrYYvjVgR1xYhDe2hvkYC7cFRztZD3XgR1xYhDeFRztZD3XKBsDZ2rZKBsDZ2rZpRz/Y9vggR1xYhDemhYmYsTWrxiNY7XNgRrYYvjV8hSzYrDOrxiNY7XNmhYmYsTWWRGNY13Q8hSzYrDOmhYmYsTWWRGNY13QmhYmYsTW8BLYYrXY2BdfYM7cJxTkYPje8BLYYrXY8BLYYrXYmhYmYsTW2BdfYM7cgRrYYvjV2hvkYC7c2BdfYM7c2BdfYM7cmhYmYsTWgRrYYvjV2hVBXoTmwBmOXhbmHBmDZPfiHBmDZPfiQRX/Y4jj2hVBXoTmwBmOXhbmRR1BXtTjpRz/Y9vgpRz/Y9vgHBmDZPfiwBmOXhbm7hkRV/jmeB3vVpzkRR1BXtTjRR1BXtTjwBmOXhbm7hkRV/jm7hkRV/jmwBmOXhbm2hVBXoTm2hVBXoTm+hXvVlLn7hkRV/jmRR1BXtTjBR5aXZvggR1xYhDegR1xYhDepRz/Y9vgRR1BXtTjBR5aXZvg2hvkYC7cgR1xYhDe2hvkYC7cBR5aXZvgQRxzXEveHB6KViXhQBwlVpbeQRxzXEveQRxzXEveBR5aXZvgHB6KViXhBR5aXZvgeB3vVpzkHB6KViXheB3vVpzkBR5aXZvgRR1BXtTj2hvkYC7cPxgmXMPe2BdfYM7c2hvkYC7cQRxzXEvePxgmXMPenBRzXBDhJxTkYPje2BdfYM7c2BdfYM7cPxgmXMPenBRzXBDhPxgmXMPeSBgDVvLeuhQlVk/hnBRzXBDhPxgmXMPeuhQlVk/hPxgmXMPeQBwlVpbeSBgDVvLeQRxzXEveQBwlVpbePxgmXMPeXhyZTlPfbRiATqbfSBgDVvLeSBgDVvLeQBwlVpbeXhyZTlPf6RSZTgbiuhQlVk/hSBgDVvLeSBgDVvLebRiATqbf6RSZTgbibRiATqbfYRkvQkjk1hU6QqHm6RSZTgbibRiATqbf1hU6QqHmYRkvQkjkbRiATqbfXhyZTlPfXhyZTlPfVB06QuvjYRkvQkjkuhQlVk/h6RSZTgbiRRTjTpHlGhSKVsXkuhQlVk/hRRTjTpHlIhYuTzPo+hXvVlLnGhSKVsXkGhSKVsXkRRTjTpHlIhYuTzPoLxVbQhDqChd8QpbsIhYuTzPoIhYuTzPoRRTjTpHlLxVbQhDqRRTjTpHl1hU6QqHmLxVbQhDq1hU6QqHmRRTjTpHl6RSZTgbi+hXvVlLnIhYuTzPoHRpHT9zn+hXvVlLnHRpHT9zn7hkRV/jmHRpHT9znrB0uT3jleB3vVpzkeB3vVpzk7hkRV/jmHRpHT9znAhuHQjbskh58QtvprB0uT3jlrB0uT3jlHRpHT9znAhuHQjbsHRpHT9znChd8QpbsAhuHQjbsChd8QpbsHRpHT9znIhYuTzPoJxTkYPjenBRzXBDh+hNaXT7k+hNaXT7kchNxYrThJxTkYPje2hVBXoTmQRX/Y4jjchNxYrThchNxYrTh+hNaXT7k2hVBXoTm+hNaXT7kGhSKVsXk+hXvVlLn2hVBXoTm+hNaXT7k+hXvVlLnGhSKVsXk+hNaXT7knBRzXBDhnBRzXBDhuhQlVk/hGhSKVsXkahlXLOj3UR0oLHb3AhuHQjbsAhuHQjbsChd8QpbsahlXLOj3UR0oLHb32iBXLDf1kh58Qtvpkh58QtvpAhuHQjbsUR0oLHb39B7wFmv/eSJnF1f92iBXLDf12iBXLDf1UR0oLHb39B7wFmv/UR0oLHb3HxtnFwAA9B7wFmv/HxtnFwAAUR0oLHb3ahlXLOj3NB9bQm/mkh58QtvpnCHlLAny2iBXLDf1nCHlLAnykh58QtvpNB9bQm/mnCHlLAny2h9zLcTv2h9zLcTvVB06QuvjNB9bQm/mZCPKGJj6yCEtGsX4nCHlLAny2h9zLcTvnCHlLAnyyCEtGsX4ZCPKGJj6nCHlLAny2iBXLDf12iBXLDf1eSJnF1f9ZCPKGJj61huiLUDwVB06Quvj2h9zLcTvYRkvQkjkVB06Quvj1huiLUDwYRkvQkjk1huiLUDwMRhzLYryMRhzLYry1hU6QqHmYRkvQkjk1huiLUDwuR2jGm/5+RktGpn7+RktGpn7MRhzLYry1huiLUDwuR2jGm/51huiLUDw2h9zLcTv2h9zLcTvyCEtGsX4uR2jGm/5rB0uT3jlRR7jTvLhHB6KViXhHB6KViXheB3vVpzkrB0uT3jlQBwlVpbeHB6KViXhRR7jTvLhRR7jTvLhXhyZTlPfQBwlVpbeRR7jTvLhNB9bQm/mVB06QuvjVB06QuvjXhyZTlPfRR7jTvLhNB9bQm/mRR7jTvLhrB0uT3jlrB0uT3jlkh58QtvpNB9bQm/m0R2kDeL5HxtnFwAABxpPDrL69B7wFmv/HxtnFwAA0R2kDeL59B7wFmv/0R2kDeL5YyFPDgf4YyFPDgf4eSJnF1f99B7wFmv/YyFPDgf40R2kDeL5lxurCwvvlxurCwvvPx93DHTtYyFPDgf4lxurCwvv0R2kDeL5BxpPDrL6BxpPDrL61Rd3DCTwlxurCwvvbyJQEPj1ZCPKGJj6eSJnF1f9eSJnF1f9YyFPDgf4byJQEPj19CBREtP0yCEtGsX4ZCPKGJj6ZCPKGJj6byJQEPj19CBREtP09CBREtP0byJQEPj1aSDcDj3saSDcDj3sEB9AEe/r9CBREtP0byJQEPj1YyFPDgf4Px93DHTtPx93DHTtaSDcDj3sbyJQEPj1yCEtGsX49CBREtP09Rz8ErX1yCEtGsX49Rz8ErX1uR2jGm/59Rz8ErX1LRlREqT3+RktGpn7+RktGpn7uR2jGm/59Rz8ErX19Rz8ErX1LxsMEhPtaBdAEbXuLRlREqT39Rz8ErX1aBdAEbXu9Rz8ErX1EB9AEe/rLxsMEhPtEB9AEe/r9Rz8ErX19CBREtP0MRhzLYryixflLK71LxVbQhDqLxVbQhDq1hU6QqHmMRhzLYryixflLK71ahlXLOj3Chd8QpbsChd8QpbsLxVbQhDqixflLK71SRnKGEH+HxtnFwAAahlXLOj3ahlXLOj3ixflLK71SRnKGEH+ixflLK71+RktGpn7SRnKGEH++RktGpn7ixflLK71MRhzLYryzR1YEhvmCxoxE4bnLxsMEhPtLxsMEhPtEB9AEe/rzR1YEhvmRBZYEtXoaBdAEbXuLxsMEhPtLxsMEhPtCxoxE4bnRBZYEtXoORlfFYTjcBWEFH3kRBZYEtXoRBZYEtXoCxoxE4bnORlfFYTjORlfFYTjCxoxE4bnzR1YEhvmzR1YEhvm2hyEFM7hORlfFYTjABXNDx3pXRbcDuHvaBdAEbXuaBdAEbXuRBZYEtXoABXNDx3pPBZDDX3o1Rd3DCTwXRbcDuHvXRbcDuHvABXNDx3pPBZDDX3oABXNDx3p8hPyEdfj8BRhD0riPBZDDX3oABXNDx3p8BRhD0ri8hPyEdfjABXNDx3pRBZYEtXoRBZYEtXocBWEFH3k8hPyEdfj9BlqDBXnlxurCwvv1Rd3DCTw1Rd3DCTwPBZDDX3o9BlqDBXn9BlqDBXnsh1DDcrlPx93DHTt9BlqDBXnPx93DHTtlxurCwvv9BlqDBXncRxhD5Pfsh1DDcrlnRiGDpDgcRxhD5Pf9BlqDBXn8BRhD0rinRiGDpDg9BlqDBXn9BlqDBXnPBZDDX3o8BRhD0riSRnKGEH++RktGpn7LRlREqT3LRlREqT3VxhQEKD5SRnKGEH+HxtnFwAASRnKGEH+VxhQEKD5HxtnFwAAVxhQEKD5BxpPDrL6XRbcDuHv1Rd3DCTwVxhQEKD5BxpPDrL6VxhQEKD51Rd3DCTwXRbcDuHvVxhQEKD5LRlREqT3LRlREqT3aBdAEbXuXRbcDuHvaSDcDj3sPx93DHTtsh1DDcrlsh1DDcrl/x7ND37laSDcDj3sEB9AEe/raSDcDj3s/x7ND37l/x7ND37lzR1YEhvmEB9AEe/r5B3yET3g2hyEFM7hzR1YEhvmzR1YEhvm/x7ND37l5B3yET3g/x7ND37lsh1DDcrlcRxhD5Pf/x7ND37lcRxhD5Pf5B3yET3gEO3YYrXYp+6NY13QwO8cZuHRwO8cZuHR8O3tZN7aEO3YYrXY8O3tZN7awO8cZuHRW+6raH7ST+wDZx7c8O3tZN7aW+6raH7SjuxxYrTh8O3tZN7aT+wDZx7cT+wDZx7cv+r/Y4jjjuxxYrTh8O3tZN7a2evkYPjeEO3YYrXYjuxxYrTh2evkYPje8O3tZN7aT+wDZx7cW+6raH7SfeqGaXfRfeqGaXfRdei1Z1fbT+wDZx7cfeqGaXfRw+araL7P2OQDZ2rZ2OQDZ2rZdei1Z1fbfeqGaXfRW+P/Y9vg5OaDZPfidei1Z1fbW+P/Y9vgdei1Z1fb2OQDZ2rZdei1Z1fbv+r/Y4jjT+wDZx7c5OaDZPfiv+r/Y4jjdei1Z1fb6+PtZD3Xw+araL7Py+UcZkbOw+araL7P6+PtZD3X2OQDZ2rZy+UcZkbOUeeNY7XNf+XYYvjVf+XYYvjV6+PtZD3Xy+UcZkbO6+PtZD3Xf+XYYvjVJuTkYC7cJuTkYC7cf+JxYhDe6+PtZD3X2OQDZ2rZ6+PtZD3Xf+JxYhDef+JxYhDeW+P/Y9vg2OQDZ2rZZukmYsTWf+XYYvjVUeeNY7XNUeeNY7XNDuuzYrDOZukmYsTWZukmYsTWDuuzYrDOp+6NY13Qp+6NY13QEO3YYrXYZukmYsTWKOhfYM7cZukmYsTWEO3YYrXYEO3YYrXY2evkYPjeKOhfYM7cKOhfYM7cJuTkYC7cf+XYYvjVf+XYYvjVZukmYsTWKOhfYM7cJupBXoTmv+r/Y4jj5OaDZPfi5OaDZPfiQOaOXhbmJupBXoTmW+P/Y9vgu+JBXtTjQOaOXhbmW+P/Y9vgQOaOXhbm5OaDZPfiEuYRV/jmQOaOXhbmu+JBXtTju+JBXtTjiOLvVpzkEuYRV/jmEuYRV/jmBurvVlLnJupBXoTmJupBXoTmQOaOXhbmEuYRV/jmu+JBXtTjW+P/Y9vgf+JxYhDef+JxYhDe++FaXZvgu+JBXtTj++FaXZvgf+JxYhDeJuTkYC7cJuTkYC7cv+NzXEve++FaXZvg5OGKViXh++FaXZvgv+NzXEvev+NzXEvewOMlVpbe5OGKViXh++FaXZvg5OGKViXhiOLvVpzku+JBXtTj++FaXZvgiOLvVpzkwecmXMPev+NzXEveJuTkYC7cJuTkYC7cKOhfYM7cwecmXMPeZOtzXBDhwecmXMPeKOhfYM7cKOhfYM7c2evkYPjeZOtzXBDhwecmXMPeRuslVk/huOcDVvLeZOtzXBDhRuslVk/hwecmXMPewecmXMPeuOcDVvLewOMlVpbev+NzXEvewecmXMPewOMlVpbeouOZTlPfwOMlVpbeuOcDVvLeuOcDVvLek+eATqbfouOZTlPfF+uZTgbik+eATqbfuOcDVvLeuOcDVvLeRuslVk/hF+uZTgbik+eATqbfKuo6QqHmn+YvQkjkKuo6QqHmk+eATqbfF+uZTgbin+YvQkjkrOI6QuvjouOZTlPfouOZTlPfk+eATqbfn+YvQkjkRuslVk/h5uuKVsXku+vjTpHlu+vjTpHlF+uZTgbiRuslVk/h3ukuTzPou+vjTpHl5uuKVsXk5uuKVsXkBurvVlLn3ukuTzPo0epbQhDqu+vjTpHl3ukuTzPo3ukuTzPo9uh8Qpbs0epbQhDqu+vjTpHl0epbQhDqKuo6QqHmKuo6QqHmF+uZTgbiu+vjTpHl4+VHT9zn3ukuTzPoBurvVlLnBurvVlLnEuYRV/jm4+VHT9zniOLvVpzkVOIuT3jl4+VHT9znEuYRV/jmiOLvVpzk4+VHT9zn/uSHQjbs4+VHT9znVOIuT3jlVOIuT3jlbuF8Qtvp/uSHQjbs4+VHT9zn/uSHQjbs9uh8Qpbs9uh8Qpbs3ukuTzPo4+VHT9zn2evkYPjejuxxYrThBuxaXT7kBuxaXT7kZOtzXBDh2evkYPjejuxxYrThv+r/Y4jjJupBXoTmJupBXoTmBuxaXT7kjuxxYrThBuxaXT7kBurvVlLn5uuKVsXkBurvVlLnBuxaXT7kJupBXoTm5uuKVsXkRuslVk/hZOtzXBDhZOtzXBDhBuxaXT7k5uuKVsXk/uSHQjbsr+IoLHb3luZXLOj3luZXLOj39uh8Qpbs/uSHQjbsr+IoLHb3buF8QtvpJt9XLDf1/uSHQjbsbuF8Qtvpr+IoLHb3DOHwFmv/r+IoLHb3Jt9XLDf1Jt9XLDf1h91nF1f9DOHwFmv/r+IoLHb3DOHwFmv/4eRnFwAAluZXLOj3r+IoLHb34eRnFwAAZN7lLAnyJt9XLDf1buF8QtvpbuF8QtvpzOBbQm/mZN7lLAnyJuBzLcTvZN7lLAnyzOBbQm/mzOBbQm/mrOI6QuvjJuBzLcTvZN7lLAnyON4tGsX4nNzKGJj6ON4tGsX4ZN7lLAnyJuBzLcTvnNzKGJj6h91nF1f9Jt9XLDf1Jt9XLDf1ZN7lLAnynNzKGJj6KuSiLUDwJuBzLcTvrOI6QuvjrOI6Quvjn+YvQkjkKuSiLUDwz+dzLYryKuSiLUDwn+YvQkjkn+YvQkjkKuo6QqHmz+dzLYryKuSiLUDwB+YtGpn7R+KjGm/5B+YtGpn7KuSiLUDwz+dzLYryR+KjGm/5ON4tGsX4JuBzLcTvJuBzLcTvKuSiLUDwR+KjGm/5VOIuT3jliOLvVpzk5OGKViXh5OGKViXhu+HjTvLhVOIuT3jlwOMlVpbeouOZTlPfu+HjTvLh5OGKViXhwOMlVpbeu+HjTvLhu+HjTvLhrOI6QuvjzOBbQm/mrOI6Quvju+HjTvLhouOZTlPfzOBbQm/mbuF8QtvpVOIuT3jlVOIuT3jlu+HjTvLhzOBbQm/mL+KkDeL5+eVPDrL64eRnFwAA4eRnFwAADOHwFmv/L+KkDeL5nd5PDgf4L+KkDeL5DOHwFmv/DOHwFmv/h91nF1f9nd5PDgf4nd5PDgf4weB3DHTtaeSrCwvvaeSrCwvvL+KkDeL5nd5PDgf4+eVPDrL6L+KkDeL5aeSrCwvvaeSrCwvvK+h3DCTw+eVPDrL6h91nF1f9nNzKGJj6kd1QEPj1h91nF1f9kd1QEPj1nd5PDgf4nNzKGJj6ON4tGsX4DN9REtP0DN9REtP0kd1QEPj1nNzKGJj6l9/cDj3skd1QEPj1DN9REtP0DN9REtP08OBAEe/rl9/cDj3sl9/cDj3sweB3DHTtkd1QEPj1nd5PDgf4kd1QEPj1weB3DHTtC+P8ErX1DN9REtP0ON4tGsX4ON4tGsX4R+KjGm/5C+P8ErX1C+P8ErX1B+YtGpn70+ZREqT3R+KjGm/5B+YtGpn7C+P8ErX1C+P8ErX10+ZREqT3mOhAEbXuC+P8ErX1mOhAEbXu0eQMEhPtC+P8ErX10eQMEhPt8OBAEe/r8OBAEe/rDN9REtP0C+P8ErX10epbQhDqdejlLK71z+dzLYryz+dzLYryKuo6QqHm0epbQhDq0epbQhDq9uh8QpbsdejlLK71luZXLOj3dejlLK719uh8Qpbst+bKGEH+dejlLK71luZXLOj3luZXLOj34eRnFwAAt+bKGEH+t+bKGEH+B+YtGpn7dejlLK71z+dzLYrydejlLK71B+YtGpn70eQMEhPt9eUxE4bnM+JYEhvmM+JYEhvm8OBAEe/r0eQMEhPtvOlYEtXo9eUxE4bn0eQMEhPt0eQMEhPtmOhAEbXuvOlYEtXovOlYEtXokOqEFH3kx+ZfFYTjx+ZfFYTj9eUxE4bnvOlYEtXox+ZfFYTjJuOEFM7hM+JYEhvmM+JYEhvm9eUxE4bnx+ZfFYTjAOvNDx3pmOhAEbXuo+ncDuHvmOhAEbXuAOvNDx3pvOlYEtXoo+ncDuHvK+h3DCTwxOlDDX3oxOlDDX3oAOvNDx3po+ncDuHvAOvNDx3pxOlDDX3oEOthD0riAOvNDx3pEOthD0riDuzyEdfjDuzyEdfjkOqEFH3kvOlYEtXovOlYEtXoAOvNDx3pDuzyEdfjDOZqDBXnK+h3DCTwaeSrCwvvK+h3DCTwDOZqDBXnxOlDDX3oDOZqDBXnaeSrCwvvweB3DHTtTuJDDcrlDOZqDBXnweB3DHTtDOZqDBXnTuJDDcrlj+NhD5Pfj+NhD5PfY+eGDpDgDOZqDBXnEOthD0rixOlDDX3oDOZqDBXnDOZqDBXnY+eGDpDgEOthD0ri0+ZREqT3B+YtGpn7t+bKGEH+t+bKGEH+qedQEKD50+ZREqT34eRnFwAA+eVPDrL6qedQEKD5t+bKGEH+4eRnFwAAqedQEKD5qedQEKD5+eVPDrL6K+h3DCTwK+h3DCTwo+ncDuHvqedQEKD50+ZREqT3qedQEKD5o+ncDuHvo+ncDuHvmOhAEbXu0+ZREqT3TuJDDcrlweB3DHTtl9/cDj3sl9/cDj3sAeHND37lTuJDDcrl8OBAEe/rM+JYEhvmAeHND37lAeHND37ll9/cDj3s8OBAEe/rHOLyET3gAeHND37lM+JYEhvmM+JYEhvmJuOEFM7hHOLyET3gAeHND37lHOLyET3gj+NhD5PfTuJDDcrlAeHND37lj+NhD5Pf","main":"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","gold":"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"},"tactical":{"main":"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","trim":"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pgDwKuD9Guw0JOj0pgAzJOD9pgDwKuD9uOzuKkH1Guw0JOj0pgAzJOD9b+01JH7xUAEzJC36pgAzJOD9Guw0JOj0b+01JH7xUAHwKi36uOzuKkH1pgDwKuD9UAHwKi36DO7vKtfxuOzuKkH1UxrwKoH/pgAzJOD9UxozJIH/UxrwKoH/pgDwKuD9pgAzJOD9UxozJIH/UAEzJC36ABozJMH7UxozJIH/pgAzJOD9UAEzJC36ABrwKsH7pgDwKuD9UxrwKoH/ABrwKsH7UAHwKi36pgDwKuD9/S7wKt74UxozJIH//S4zJN74/S7wKt74UxrwKoH/UxozJIH//S4zJN74ABozJMH7FC4zJEr1/S4zJN74UxozJIH/ABozJMH7FC7wKkr1UxrwKoH//S7wKt74FC7wKkr1ABrwKsH7UxrwKoH//S7wKlyWFC4zJPCZ/S4zJFyW/S7wKlyWFC7wKvCZFC4zJPCZFC7wKkr1/S4zJN74FC4zJEr1FC7wKkr1/S7wKt74/S4zJN743vpYAm6mY/BNBm6m3vpNBm6m3vpYAm6mY/BYAm6mY/BNBm6mY/BYAhO03vpNBhO0Y/BNBhO0Y/BYAhO03vpYAhO03vpNBhO03vpYAhO0Y/BYAm6m3vpYAm6m3vpYAhO0Y/BYAhO0Y/BYAm6mY/BYAm6mY/BNBhO0Y/BNBm6mY/BYAm6mY/BYAhO0Y/BNBhO03vpYAhO03vpNBm6m3vpNBhO03vpYAhO03vpYAm6m3vpNBm6m5N+MCl2429ykal245N+kal245N+MCl2429yMCl2429ykal2429yMCs+/5N+kas+/29ykas+/29yMCs+/5N+MCs+/5N+kas+/29ykas+/5N+kal2429ykal2429ykas+/5N+kas+/5N+kal245N+MCs+/29yMCl245N+MCl245N+MCs+/29yMCs+/29yMCl2429yMCl2429ykas+/29ykal2429yMCl2429yMCs+/29ykas+/5N+MCmzP29ykamzP5N+kamzP5N+MCmzP29yMCmzP29ykamzP29yMCt7W5N+kat7W29ykat7W29yMCt7W5N+MCt7W5N+kat7W29ykat7W5N+kamzP29ykamzP29ykat7W5N+kat7W5N+kamzP5N+MCt7W29yMCmzP5N+MCmzP5N+MCt7W29yMCt7W29yMCmzP29yMCmzP29ykat7W29ykamzP29yMCmzP29yMCt7W29ykat7W","metal":"N/mNcsWqC/IwdcWqN/kwdcWqN/mNcsWqC/KNcsWqC/IwdcWqC/KNcryvN/kwdbyvC/IwdbyvC/KNcryvN/mNcryvN/kwdbyvC/IwdbyvN/kwdcWqC/IwdcWqC/IwdbyvN/kwdbyvN/kwdcWqC/KNcsWqC/IwdbyvC/IwdcWqC/KNcsWqC/KNcryvC/IwdbyvN/mNcryvN/kwdcWqN/kwdbyvN/mNcryvN/mNcsWqN/kwdcWqN/kAAMWqC/KjAsWqN/mjAsWqN/kAAMWqC/IAAMWqC/KjAsWqC/IAALyvN/mjAryvC/KjAryvC/IAALyvN/kAALyvN/mjAryvN/kAALyvC/IAAMWqN/kAAMWqN/kAALyvC/IAALyvC/IAAMWqC/IAAMWqC/KjAryvC/KjAsWqC/IAAMWqC/IAALyvC/KjAryvN/kAALyvN/mjAsWqN/mjAryvN/kAALyvN/kAAMWqN/mjAsWqPN6mUUK+7Np1VUK+PN51VUK+PN6mUUK+7NqmUUK+7Np1VUK+7NqmUfnQPN51VfnQ7Np1VfnQ7NqmUfnQPN6mUfnQPN51VfnQ7Np1VfnQPN51VUK+7Np1VUK+7Np1VfnQPN51VfnQPN51VUK+PN6mUfnQ7NqmUUK+PN6mUUK+PN6mUfnQ7NqmUfnQ7NqmUUK+7NqmUUK+7Np1VfnQ7Np1VUK+7NqmUUK+7NqmUfnQ7Np1VfnQPN67H0K+7NqKI0K+PN6KI0K+PN67H0K+7Nq7H0K+7NqKI0K+7Nq7H/nQPN6KI/nQ7NqKI/nQ7Nq7H/nQPN67H/nQPN6KI/nQ7NqKI/nQPN6KI0K+7NqKI0K+7NqKI/nQPN6KI/nQPN6KI0K+PN67H/nQ7Nq7H0K+PN67H0K+PN67H/nQ7Nq7H/nQ7Nq7H0K+7Nq7H0K+7NqKI/nQ7NqKI0K+7Nq7H0K+7Nq7H/nQ7NqKI/nQEN+OU23APO6iIUrCPO6OU0rCEN+OU23AEN+iIW3APO6iIUrCPO6OU0rCPO6iIfHMPO6OU/HMPO6OU0rCPO6iIUrCPO6iIfHMPO6OU/HMEN+iIc3OEN+OU83OPO6OU/HMPO6iIfHMEN+iIc3OEN+OU23APO6OU/HMEN+OU83OEN+OU23APO6OU0rCPO6OU/HMPO6iIUrCEN+iIc3OPO6iIfHMPO6iIUrCEN+iIW3AEN+iIc3O"},"tank":{"trim":"Qs0AAByoaMUAAGjFaMW4GWjFaMW4GWjFQs24GRyoQs0AAByotOIAAKqSQs0AAByoQs24GRyoQs24GRyotOK4GaqStOIAAKqSAAC4GdCKtOIAAKqStOK4GaqStOIAAKqSAAC4GdCKAAAAANCKTB24GaqSAAAAANCKAAC4GdCKAAAAANCKTB24GaqSTB0AAKqSvjK4GRyoTB0AAKqSTB24GaqSTB0AAKqSvjK4GRyovjIAAByomDq4GWjFvjIAAByovjK4GRyovjIAAByomDq4GWjFmDoAAGjFvjK4GbTimDoAAGjFmDq4GWjFmDoAAGjFvjK4GbTivjIAALTiTB0AACb4vjIAALTivjK4GbTivjK4GbTiTB24GSb4TB0AACb4AAAAAAAATB0AACb4TB24GSb4TB24GSb4AAC4GQAAAAAAAAAAtOIAACb4AAAAAAAAAAC4GQAAAAC4GQAAtOK4GSb4tOIAACb4Qs0AALTitOIAACb4tOK4GSb4tOK4GSb4Qs24GbTiQs0AALTiaMUAAGjFQs0AALTiQs24GbTiQs24GbTiaMW4GWjFaMUAAGjFQs0AAByoQs0AALTiaMUAAGjFQs0AALTiAAAAAAAAtOIAACb4AAAAAAAAvjIAALTiTB0AACb4vjIAALTivjIAAByomDoAAGjFvjIAAByoAAAAANCKTB0AAKqSAAAAANCKQs0AAByotOIAAKqSQs0AAByoAAAAAAAAQs0AALTiAAAAAAAAvjIAAByovjIAALTivjIAAByoQs0AAByoAAAAANCKQs0AAByovjIAAByoAAAAAAAAxycVcErUOymwcUrUxydMc0rUxydMc0rUzyN5dErUYh7ndErUYh7ndErU9Rh5dErU/BRMc0rU/BRMc0rUiBOwcUrU/BQVcErU/BQVcErU9RjobkrUYh55bkrUYh55bkrUzyPobkrUxycVcErUxycVcErUxydMc0rUYh7ndErUYh7ndErU/BRMc0rU/BQVcErU/BQVcErUYh55bkrUxycVcErUxycVcErUYh7ndErU/BQVcErUBOsVcErUeOywcUrUBOtMc0rUBOtMc0rUC+d5dErUnuHndErUnuHndErUMdx5dErUOdhMc0rUOdhMc0rUxNawcUrUOdgVcErUOdgVcErUMdzobkrUnuF5bkrUnuF5bkrUC+fobkrUBOsVcErUBOsVcErUBOtMc0rUnuHndErUnuHndErUOdhMc0rUOdgVcErUOdgVcErUnuF5bkrUBOsVcErUBOsVcErUnuHndErUOdgVcErU","main":"tOKYXCb4Qs2YXLTiQs24GbTiQs24GbTitOK4GSb4tOKYXCb4AACYXAAAtOKYXCb4tOK4GSb4tOK4GSb4AAC4GQAAAACYXAAATB2YXCb4AACYXAAAAAC4GQAAAAC4GQAATB24GSb4TB2YXCb4vjK4GbTiTB2YXCb4TB24GSb4TB2YXCb4vjK4GbTivjKYXLTimDq4GWjFvjKYXLTivjK4GbTivjKYXLTimDq4GWjFmDqYXGjFvjK4GRyomDqYXGjFmDq4GWjFmDqYXGjFvjK4GRyovjKYXByoTB24GaqSvjKYXByovjK4GRyovjKYXByoTB24GaqSTB2YXKqSAAC4GdCKTB2YXKqSTB24GaqSTB2YXKqSAAC4GdCKAACYXNCKtOK4GaqSAACYXNCKAAC4GdCKAACYXNCKtOK4GaqStOKYXKqSQs2YXByotOKYXKqStOK4GaqStOK4GaqSQs24GRyoQs2YXByoaMWYXGjFQs2YXByoQs24GRyoQs24GRyoaMW4GWjFaMWYXGjFQs2YXLTiaMWYXGjFaMW4GWjFaMW4GWjFQs24GbTiQs2YXLTibvCYZWDgCOWYZfrUQs2YXLTiQs2YXLTitOKYXCb4bvCYZWDgAACYZYzkbvCYZWDgtOKYXCb4tOKYXCb4AACYXAAAAACYZYzkkg+YZWDgAACYZYzkAACYXAAAAACYXAAATB2YXCb4kg+YZWDgvjKYXLTikg+YZWDgTB2YXCb4kg+YZWDgvjKYXLTi+BqYZfrUmDqYXGjF+BqYZfrUvjKYXLTi+BqYZfrUmDqYXGjFJB+YZWjFvjKYXByoJB+YZWjFmDqYXGjFJB+YZWjFvjKYXByo+BqYZda1TB2YXKqS+BqYZda1vjKYXByo+BqYZda1TB2YXKqSkg+YZXCqAACYXNCKkg+YZXCqTB2YXKqSkg+YZXCqAACYXNCKAACYZUSmtOKYXKqSAACYZUSmAACYXNCKAACYZUSmtOKYXKqSbvCYZXCqQs2YXByobvCYZXCqtOKYXKqSbvCYZXCqQs2YXByoCOWYZda13OCYZWjFCOWYZda1Qs2YXByoQs2YXByoaMWYXGjF3OCYZWjFCOWYZfrU3OCYZWjFaMWYXGjFaMWYXGjFQs2YXLTiCOWYZfrU","metal":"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/BQVcMHDYh55bsHD9RjobsHDYh55bsHDxycVcMHDzyPobsHDxycVcMHDYh7ndMHDxydMc8HDYh7ndMHD/BQVcMHD/BRMc8HD/BQVcMHDxycVcMHDYh55bsHDxycVcMHD/BQVcMHDYh7ndMHDBOsVcErUeOywccHDeOywcUrUeOywccHDBOsVcErUBOsVcMHDC+fobkrUBOsVcMHDBOsVcErUBOsVcMHDC+fobkrUC+fobsHDnuF5bkrUC+fobsHDC+fobkrUC+fobsHDnuF5bkrUnuF5bsHDMdzobkrUnuF5bsHDnuF5bkrUnuF5bsHDMdzobkrUMdzobsHDOdgVcMHDMdzobsHDMdzobkrUMdzobkrUOdgVcErUOdgVcMHDxNawccHDOdgVcMHDOdgVcErUOdgVcErUxNawcUrUxNawccHDOdhMc8HDxNawccHDxNawcUrUxNawcUrUOdhMc0rUOdhMc8HDMdx5dMHDOdhMc8HDOdhMc0rUOdhMc0rUMdx5dErUMdx5dMHDnuHndMHDMdx5dMHDMdx5dErUMdx5dErUnuHndErUnuHndMHDC+d5dMHDnuHndMHDnuHndErUnuHndErUC+d5dErUC+d5dMHDBOtMc0rUC+d5dMHDC+d5dErUC+d5dMHDBOtMc0rUBOtMc8HDeOywcUrUBOtMc8HDBOtMc0rUBOtMc8HDeOywcUrUeOywccHDBOsVcMHDBOtMc8HDeOywccHDBOtMc8HDnuHndMHDC+d5dMHDnuHndMHDOdhMc8HDMdx5dMHDOdhMc8HDOdgVcMHDxNawccHDOdgVcMHDnuF5bsHDMdzobsHDnuF5bsHDBOsVcMHDC+fobsHDBOsVcMHDnuHndMHDBOtMc8HDnuHndMHDOdgVcMHDOdhMc8HDOdgVcMHDBOsVcMHDnuF5bsHDBOsVcMHDOdgVcMHDnuHndMHD"}};
    const dims={school:[.19,.25,.12],tactical:[.135,.425,.0525],tank:[.090,.27,.090]}[model].map(v=>v*H);
    const adventure=S.pack==='adventure';if(adventure){dims[0]*=.80*S.packSize;dims[1]*=.80*S.packSize;dims[2]*=.83*S.packSize;}
    const [width,height,depth]=dims,top=J6y+Y(model==='school'?.055:model==='tactical'?.028:-.012),bottom=top-height;
    const surfaces=[res.parts[0],...parts.filter(p=>/^(TopB?|TopRib|Hood|HoodieCollar|HoodieRestingHood|HoodieWaistband|VestBack|VestShoulders|ArmorCollar|Bottom)$/.test(p.name))];
    let back=Infinity;
    const win=model==='tank'?Y(.085):width/2+Y(.016);
    for(const {geo} of surfaces){const p=geo.attributes.position;for(let i=0;i<p.count;i++)if(Math.abs(p.getX(i))<win&&p.getY(i)>bottom-Y(.012)&&p.getY(i)<top+Y(.012))back=Math.min(back,p.getZ(i));}
    if(!Number.isFinite(back))back=J[2].z-Y(.06);
    // The school mesh has molded straps that extend ahead of its bag body.
    // Seat that body against the torso rather than leaving its strap plane floating.
    // Soft fabric bags can nest into the outfit. Use the median contact plane
    // of the actual upper/mid back rather than the single furthest garment point.
    // Keep the rigid air tank's original non-intersecting mount unchanged.
    let contact=back;
    if(model!=='tank'){
      const ray=new SliceRaycaster(),mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
      const contactLayers=surfaces.filter(p=>!/(HoodieRestingHood|HoodieCollar|^Hood$|^Bottom$)/.test(p.name||'')).map(p=>new THREE.Mesh(p.geo,mat)),hits=[];
      for(const t of [.24,.43,.62])for(const x of [-width*.20,0,width*.20]){
        ray.set(new THREE.Vector3(x,top-height*t,-2*H),new THREE.Vector3(0,0,1));
        const hit=ray.intersectObjects(contactLayers,false)[0];if(hit)hits.push(hit.point.z);
      }
      mat.dispose();if(hits.length){hits.sort((a,b)=>a-b);contact=hits[Math.floor(hits.length/2)];}
    }
    const mount=model==='school'?Math.min(contact+Y(.035),back+depth*.45):model==='tactical'?Math.min(contact+Y(.010),back+depth*.40):back-Y(.007);
    const colorKey=adventure?'packColor':{school:'packSchoolColor',tactical:'packTacticalColor',tank:'packTankColor'}[model];
    if(!S[colorKey])S[colorKey]=S.packColor||'#ff7a2f';
    const palette={main:{ck:colorKey},trim:{c:'#24272a'},gold:{c:'#b99d4d'},metal:{c:'#777f84'}};
    if(model==='school')for(const [material,encoded] of Object.entries(payload[model])){
      const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)),v=new DataView(bytes.buffer),pos=new Float32Array(bytes.length/2);
      for(let i=0;i<pos.length;i+=3){pos[i]=v.getInt16(i*2,true)/30000*width;pos[i+1]=bottom+v.getInt16((i+1)*2,true)/30000*height;pos[i+2]=mount+v.getInt16((i+2)*2,true)/30000*depth;}
      let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(Array.from({length:pos.length/3},(_,i)=>i));
      const metal=material==='metal'||material==='gold'||model==='tank'&&material==='main';
      /* fabric bags: weld the faces so they shade softly instead of as flat facets */
      if(!metal&&material==='main')g=THREE.BufferGeometryUtils.mergeVertices(g,Y(.0015));
      rigidB(g,material==='main'?'Pack':'Pack_'+material,{kind:metal?'hard':'cloth',...palette[material],fab:metal?'none':'ripstop',double:true},2);
    }
    if(model==='tactical'){
      /* padded rifle case: rounded body that narrows toward the muzzle end, a zip around the top, two compression straps, two front pouches and a side handle */
      const front=contact+Y(.004),N=40,M=48,sq=4,mainS={kind:'cloth',...palette.main,fab:'ripstop',double:true},trimS={kind:'cloth',ck:'packStrapColor',fab:'webbing',double:true},hardS={kind:'hard',ck:'packHardware',fab:'none'};
      const wAt=t=>width*lerp(1,.64,sstepF(.30,.92,t)),dAt=t=>depth*lerp(1,.78,sstepF(.30,.92,t));
      const cap=t=>{const e=Math.min(t,1-t)/.04;return e>=1?1:Math.sqrt(Math.max(0,1-(1-e)*(1-e)));};
      const ringAt=(t,grow=0,yo=0)=>{const w=wAt(t)/2*cap(t)+grow,d=dAt(t)/2*cap(t)+grow,cz=front-dAt(t)/2,y=bottom+t*height+yo;return Array.from({length:N},(_,i)=>{const a=i/N*2*Math.PI,c=Math.cos(a),s=Math.sin(a);return [Math.sign(c)*Math.pow(Math.abs(c),2/sq)*w,y,cz+Math.sign(s)*Math.pow(Math.abs(s),2/sq)*d];});};
      const outerZ=t=>front-dAt(t);
      rigidB(loftG(Array.from({length:M+1},(_,k)=>ringAt((1-Math.cos(Math.PI*k/M))/2)),true),'Pack',mainS,2);
      // zip up one long side, over the muzzle end and down the other
      const ts=Array.from({length:40},(_,k)=>lerp(.05,.995,k/39)),zipPts=[...ts.map(t=>ringAt(t,Y(.0010))[0]),...ts.slice().reverse().map(t=>ringAt(t,Y(.0010))[N/2])].map(p=>new THREE.Vector3(...p));
      rigidB(merge([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(zipPts),160,Y(.0026),6,false)]),'PackZip',trimS,2);
      for(const s of [0,N/2]){const p=ringAt(.80,Y(.003))[s];rigidB(blockG(Y(.005),Y(.018),Y(.004),p[0]+(s?-1:1)*Y(.002),p[1],p[2],.002),'PackZipPull',hardS,2);}
      // compression straps with a side-release buckle on the outer face
      const bands=[],buckles=[];
      for(const t of [.31,.72]){bands.push(nonIdxG(loftG([ringAt(t,Y(.0010),-Y(.011)),ringAt(t,Y(.0028),-Y(.010)),ringAt(t,Y(.0028),Y(.010)),ringAt(t,Y(.0010),Y(.011))],true)));
        const y=bottom+t*height;buckles.push(blockG(Y(.030),Y(.024),Y(.007),0,y,outerZ(t)-Y(.0055),.004),blockG(Y(.012),Y(.026),Y(.008),0,y,outerZ(t)-Y(.0060),.002));}
      rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(bands),'PackStrap',trimS,2);rigidB(merge(buckles),'PackBuckle',hardS,2);
      // two front pouches with flaps and snaps
      const place=(g,y,zBack)=>{g.computeBoundingBox();const b=g.boundingBox;g.translate(-(b.min.x+b.max.x)/2,y-(b.min.y+b.max.y)/2,zBack-b.max.z);return g;};
      const pouches=[],flaps=[],snaps=[];
      for(const [t0,t1] of [[.07,.26],[.38,.62]]){const tc=(t0+t1)/2,pw=wAt(tc)*.78,ph=(t1-t0)*height,pd=depth*.38,yc=bottom+tc*height,z0=outerZ(tc)+Y(.002);
        pouches.push(nonIdxG(place(rbox(pw,ph,pd,Y(.008)),yc,z0)));
        const fz=z0-pd+Y(.0015),fh=ph*.34;flaps.push(nonIdxG(place(rbox(pw*1.03,fh,Y(.004),Y(.006)),yc+ph/2-fh/2+Y(.002),fz)));
        const sn=rodG(Y(.0045),Y(.003),0,0,0,Y(.0045),14);sn.rotateX(Math.PI/2);snaps.push(nonIdxG(place(sn,yc+ph/2-fh*.62,fz-Y(.0038))));}
      rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(pouches),'PackPouch',mainS,2);rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(flaps),'PackPouchFlap',mainS,2);rigidB(merge(snaps),'PackSnap',hardS,2);
      // carry handle on the outer long side
      const hp=[.46,.50,.56,.62,.66].map((t,k)=>{const p=ringAt(t)[0];return new THREE.Vector3(p[0]+[0,.6,1,.6,0][k]*Y(.020)+Y(.002),p[1],p[2]);});
      rigidB(merge([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hp),40,Y(.0055),8,false)]),'PackHandle',trimS,2);
    }
    /* SCBA: back frame, full-size cylinder hung valve-down, bands, valve and pressure reducer */
    let tank=null;
    if(model==='tank'){
      const r=width/2, fz=back-Y(.004), plateT=Y(.012), pz=fz-plateT/2, cylZ=fz-plateT-Y(.004)-r, dome=r*.8, yb=bottom+Y(.030), yt=top;
      const rr=(w0,w1,h,c)=>{const o=[];for(const [x,y,q] of [[w1/2-c,h-c,0],[-w1/2+c,h-c,1],[-w0/2+c,c,2],[w0/2-c,c,3]])for(let i=0;i<=5;i++){const a=(q+i/5)*Math.PI/2;o.push([x+Math.cos(a)*c,y+Math.sin(a)*c]);}return o;};
      const pw=Y(.140), py=bottom-Y(.004), ph=top-py+Y(.012);
      const plate=slabG(rr(pw*1.06,pw*.92,ph,Y(.020)),plateT,Y(.003));plate.translate(0,py,pz);
      rigidB(plate,'PackTankPlate',{kind:'hard',ck:'packStrapColor',fab:'none'},2);
      const lumbar=slabG(rr(pw*1.22,pw*1.12,Y(.055),Y(.016)),plateT*1.5,Y(.004));lumbar.translate(0,py-Y(.006),pz+plateT*.2);
      rigidB(lumbar,'PackTankLumbar',{kind:'cloth',ck:'packStrapColor',fab:'ripstop'},2);
      const prof=[];
      for(let i=0;i<=8;i++){const a=i/8*Math.PI/2;prof.push(new THREE.Vector2(Math.max(r*.26,r*Math.sin(a)),yb+dome*(1-Math.cos(a))));}
      for(let i=0;i<=10;i++){const a=i/10*Math.PI/2;prof.push(new THREE.Vector2(Math.max(.0005,r*Math.cos(a)),yt-dome+dome*Math.sin(a)));}
      const cyl=new THREE.LatheGeometry(prof,36);cyl.translate(0,0,cylZ);
      rigidB(cyl,'Pack',{kind:'hard',ck:colorKey,fab:'none',double:true},2);
      const label=new THREE.CylinderGeometry(r*1.004,r*1.004,Y(.060),36,1,true);label.translate(0,lerp(yb+dome,yt-dome,.50),cylZ);
      rigidB(label,'PackTankLabel',{kind:'cloth',c:'#ddd6c2',tex:false,double:true},2);
      const bands=[],buckles=[];
      for(const t of [.18,.80]){const y=lerp(yb+dome,yt-dome,t),b=new THREE.CylinderGeometry(r*1.022,r*1.022,Y(.017),36,1,true);b.translate(0,y,cylZ);bands.push(b.toNonIndexed());
        const k=new THREE.BoxGeometry(Y(.024),Y(.021),Y(.008));k.translate(0,y,cylZ-r*1.022-Y(.002));buckles.push(k.toNonIndexed());}
      rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(bands),'PackTankBand',{kind:'cloth',ck:'packStrapColor',fab:'webbing',double:true},2);
      rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries(buckles),'PackTankBuckle',{kind:'hard',ck:'packHardware'},2);
      const valve=new THREE.CylinderGeometry(r*.25,r*.27,Y(.020),18);valve.translate(0,yb-Y(.009),cylZ);
      const wheel=new THREE.TorusGeometry(r*.40,Y(.0038),6,22);wheel.rotateX(Math.PI/2);wheel.translate(0,yb-Y(.016),cylZ);
      const reducer=new THREE.BoxGeometry(Y(.034),Y(.018),Y(.022));reducer.translate(0,yb-Y(.026),cylZ+r*.35);
      rigidB(THREE.BufferGeometryUtils.mergeBufferGeometries([valve,reducer].map(g=>g.toNonIndexed())),'PackTankValve',{kind:'metal',c:'#9ba3a7'},2);
      rigidB(wheel,'PackTankWheel',{kind:'hard',c:'#202224'},2);
      tank={r,fz,cylZ,redY:yb-Y(.026),redZ:cylZ+r*.35};
    }
    if(adventure){for(const side of [-1,1]){const g=rbox(width*.23,height*.42,depth*.35,Math.min(width,depth)*.07);g.translate(side*width*.41,bottom+height*.35,mount-depth*.70);rigidB(g,'PackAdventurePocket',{kind:'cloth',ck:'packColor',fab:'ripstop'},2);}const pts=[[-width*.24,top-Y(.015),mount-depth*.5],[-width*.15,top+Y(.015),mount-depth*.5],[width*.15,top+Y(.015),mount-depth*.5],[width*.24,top-Y(.015),mount-depth*.5]];rigidB(tubeG(pts,Y(.004),false),'PackHandle',trimSpec('packStrapColor'),2);}
    // Wearable harness: one continuous strap per side, pack top -> shoulder -> chest -> ribs -> pack bottom.
    const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf)/);
    const strapW = Y(model === 'tank' ? .020 : .024) * clamp(S.packStrapWidth, .7, 1.4), webW = strapW * .58;
    const padT = .0065, webT = .003, clear = .006;
    const fy = Math.max(waist + Y(.045), Math.min(bottom + Y(.045), K.apexY - Y(.085)));
    const packVerts = parts.filter(p => /^Pack/.test(p.name)).map(p => p.geo.attributes.position);
    /* front face of the bag itself near a mounting point, so every strap end lands on it */
    const bagFace = (x, y) => {
      let z = -Infinity;
      for (const r of [.03, .06, .12]) { for (const p of packVerts) for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i) - x) < r && Math.abs(p.getY(i) - y) < r) z = Math.max(z, p.getZ(i)); if (z > -Infinity) break; }
      return z > -Infinity ? z : mount;
    };
    const strapSpec = { ck: 'packStrapColor' }, hard = { ck: 'packHardware' };
    const stitch = { name: 'PackHarnessStitch', spec: { c: '#6a7276', fab: 'plain' } };
    const lines = {};
    for (const sign of [-1, 1]) {
      const xTop = J6x * .60, xLow = J6x * .53;
      const topX = sign * width * (model === 'tank' ? .58 : .30), topAt = top - Y(model === 'tank' ? .028 : .035);
      const lowX = sign * width * (model === 'tank' ? .70 : .38), lowAt = Math.max(bottom + Y(.030), fy - Y(.040));
      const topPt = K.V(topX, topAt, bagFace(topX, topAt) - .004), lowPt = K.V(lowX, lowAt, bagFace(lowX, lowAt) - .004);
      const nodes = [], phiEnd = Math.PI * .70, start = K.over(sign * xTop, phiEnd), back = K.V(0, 0, -1);
      // from the bag, up and onto the back of the shoulder
      for (let i = 0; i < 16; i++) {
        const u = i / 16, x = lerp(topX, sign * xTop, u), y = lerp(topAt, start.p.y, u), s = K.flat(x, y, false);
        const off = model === 'tank' ? sstepF(0, .34, u) : sstepF(.25, .95, u), p = topPt.clone().lerp(start.p, u); p.z = lerp(topPt.z, Math.min(p.z, s.p.z), off);
        nodes.push({ p, dir: back.clone().lerp(start.dir, u).normalize(), free: 1 - off, rigid: 1 - sstepF(0, .5, u) });
      }
      const path = { xTop, xLow, yLow: fy, xEnd: Math.abs(K.around(.98, fy).p.x) * .96 };
      for (let i = 0; i <= 14; i++) { const phi = lerp(phiEnd, 0, i / 14); nodes.push(K.over(sign * K.overX(phi, path), phi)); }
      // down the front
      nodes.push(...K.frontNodes(sign, path, 36));
      const junction = nodes.length - 1, thFront = K.angleFor(Math.abs(nodes[junction].p.x), fy);
      // webbing round the ribs to the bottom of the bag
      const thBack = Math.PI * .80;
      for (let i = 1; i <= 24; i++) {
        const u = i / 24, y = lerp(fy, lowAt, u), n = K.around(sign * lerp(thFront, thBack, u), y);
        const off = sstepF(.62, 1, u); n.p = n.p.clone().lerp(lowPt, off); n.free = off; n.rigid = off; nodes.push(n);
      }
      const frames = K.solve(nodes, clear);
      const pad = K.ribbon(frames.slice(0, junction + 1), strapW, padT, clear, 'PackHarness', strapSpec, stitch);
      K.ribbon(frames.slice(junction - 2), webW, webT, clear, 'PackHarnessLower', strapSpec);
      lines[sign] = pad;
      K.hardware(pad[junction - 2], K.slider(strapW * .92), 'PackAdjuster', hard);
      // stitched anchor tabs where the strap enters the bag
      const tab = (p, T, w) => K.hardware({ p, T, N: K.V(0, 0, 1).addScaledVector(T, -T.z).normalize(), skin: [[2, 0, 0, 0], [1, 0, 0, 0]] }, [K.box(w * 1.25, Y(.016), .009)], 'PackAnchor', { kind: 'cloth', ck: 'packStrapColor', fab: 'webbing' });
      tab(frames[0].p.clone(), frames[0].T.clone(), strapW);
      tab(frames[frames.length - 1].p.clone(), frames[frames.length - 1].T.clone(), webW * 1.3);
    }
    /* sternum strap, kept above the bust line */
    const wantChest = !adventure || S.packChest;
    const slide = adventure ? (clamp(S.packChestHeight, .65, .95) - .75) * Y(.12) : 0;
    const chestAt = lerp(J6y - Y(.088), K.highChestY, K.bustK) + slide;
    const pick = line => line.reduce((a, f) => f.N.z > .35 && (a === null || Math.abs(f.p.y - chestAt) < Math.abs(a.p.y - chestAt)) ? f : a, null) || line[0];
    const cross = wantChest ? K.crossStrap(lines[-1], lines[1], chestAt, Y(.0085), clear, 'PackChestStrap', strapSpec) : null;
    for (const line of [lines[-1], lines[1]]) {
      const anchor = pick(line), i = line.indexOf(anchor);
      // D-ring sits just above the chest strap
      K.hardware(line[clamp(i + (K.bustK > .5 ? -5 : -7), 0, line.length - 1)], K.dRing(strapW), 'PackDRing', { kind: 'metal', ...hard });
      if (wantChest) K.hardware(anchor, [K.box(strapW * .80, .011, .006, 0, 0, .002)], 'PackChestClip', hard);
    }
    if (wantChest) {
      const at = cross.at, M = at.length - 1;
      const mid = at[M / 2], flatAt = { ...mid, p: mid.p.clone(), T: K.V(1, 0, 0).addScaledVector(mid.N, -mid.N.x).normalize() };
      K.hardware(flatAt, [K.box(Y(.017), Y(.013), .008, 0, .011, .003), K.box(Y(.013), Y(.010), .007, 0, -.012, .003),
        K.box(.0035, .016, .006, Y(.0058), .001, .004), K.box(.0035, .016, .006, -Y(.0058), .001, .004), K.box(Y(.006), .004, .01, 0, .011, .004)], 'PackChestBuckle', hard);
    }
    /* SCBA hoses: from the reducer, up the frame, then along each shoulder strap; gauge on the left, regulator on the right */
    if (tank) {
      const hoseR = Y(.0052), hoseSpec = { kind: 'hard', c: '#1c1e21', fab: 'none' };
      for (const sign of [-1, 1]) {
        const line = lines[sign], anchor = pick(line), end = clamp(line.indexOf(anchor) - (sign > 0 ? 4 : 9), 2, line.length - 2);
        const root = line[0].p.clone().addScaledVector(line[0].N, hoseR * .9);
        const run = [[sign * Y(.010), tank.redY, tank.redZ], [sign * (tank.r + Y(.012)), tank.redY + Y(.012), tank.cylZ + tank.r * .45], [sign * (tank.r + Y(.016)), lerp(tank.redY, root.y, .5), tank.fz - Y(.022)], [root.x * .92, root.y - Y(.024), root.z - Y(.010)], [root.x, root.y, root.z]];
        rigidB(tubeG(run, hoseR, false), 'PackTankHose', hoseSpec, 2);
        for (let i = 0; i < end; i++) {
          const a = line[i], b = line[i + 1], d = b.p.clone().sub(a.p).dot(a.T), g = new THREE.CylinderGeometry(hoseR, hoseR, Math.abs(d) * 1.3 + .002, 8, 1, true);
          g.translate(0, d / 2, hoseR * .85); K.hardware(a, [g], 'PackTankHose', hoseSpec);
        }
        const at = line[end];
        if (sign > 0) {
          const body = new THREE.CylinderGeometry(Y(.0145), Y(.0145), Y(.011), 20); body.rotateX(Math.PI / 2); body.translate(0, -Y(.012), Y(.010));
          const face = new THREE.CylinderGeometry(Y(.0118), Y(.0118), Y(.002), 20); face.rotateX(Math.PI / 2); face.translate(0, -Y(.012), Y(.0158));
          const neck = new THREE.CylinderGeometry(hoseR * 1.2, hoseR * 1.2, Y(.010), 8); neck.translate(0, -Y(.001), hoseR * .85);
          K.hardware(at, [body, neck], 'PackTankGauge', hoseSpec);
          K.hardware({ ...at, p: at.p.clone() }, [face], 'PackTankGaugeFace', { kind: 'hard', c: '#e9ecd9' });
        } else {
          const body = new THREE.BoxGeometry(Y(.026), Y(.032), Y(.020)); body.translate(0, -Y(.016), Y(.012));
          const port = new THREE.CylinderGeometry(Y(.010), Y(.011), Y(.012), 14); port.rotateX(Math.PI / 2); port.translate(0, -Y(.018), Y(.026));
          K.hardware(at, [body, port], 'PackTankRegulator', { kind: 'hard', ck: 'packHardware' });
        }
      }
    }
  }
  if (S.scarf === 'scarf') {
    const ring = new SliceRaycaster(), near = [skinMesh(), ...partMeshes(/^(TopB?|TopCollar|TopCollarFold|TopFoldedCollar)$/)], reach = outerReach(ring, near, neckAxisZ, Y(.13));
    const spec = { ck: 'scarfColor', fab: 'knit' }, N = 56, M = 12;
    // two soft turns around the neck
    for (let turn = 0; turn < 2; turn++) {
      const yAt = a => J3y + Y((turn ? .020 : -.002) - .020 * Math.cos(a) * (turn ? .55 : 1) + .003 * Math.sin(a * 2 + turn));
      const base = tautRing(Array.from({ length: N }, (_, i) => { const a = i / N * 2 * Math.PI; return Math.min(Y(.085), Math.max(neckReach(a, yAt(a)), Math.abs(Math.sin(a)) < .8 ? reach(a, yAt(a)) : 0)); }));
      const rings = Array.from({ length: N + 1 }, (_, i) => { const a = i / N * 2 * Math.PI, R = base[i % N] + Y(.009), puff = 1 + .10 * Math.sin(a * 6 + turn * 2) + .06 * Math.sin(a * 11 + 1);
        return Array.from({ length: M }, (_, j) => { const t = j / M * 2 * Math.PI, w = Y(.0125) * puff * (1 + .10 * Math.cos(t * 4)), h = Y(.0165) * puff, r = R + w * Math.cos(t); return [Math.sin(a) * r, yAt(a) + h * Math.sin(t), neckAxisZ + Math.cos(a) * r]; }); });
      addSheet(rings, true, 'Scarf', spec);
    }
    // two ends hanging down the chest
    const chestWorn = [skinMesh(), ...partMeshes(/^(TopB?|TopTail|TopFoldedCollar|OuterZipTape|HoodiePocket|Vest(Front|Shoulders)|ArmorPouch)/)];
    const face = (x, y) => { ring.set(new THREE.Vector3(x, y, H), new THREE.Vector3(0, 0, -1)); return ring.intersectObjects(chestWorn, false)[0]?.point.z ?? J2z; };
    for (const [x0, length, lift] of [[.020, .185, .003], [-.016, .135, .006]]) {
      const top = J3y - Y(.018), NR = 18, W = 8, rows = []; let hang = null;
      for (let j = 0; j <= NR; j++) { const u = j / NR, y = top - Y(length) * u, half = Y(lerp(.013, .023, sstepF(0, .45, u))), mid = Y(x0 * (1 + .5 * u));
        const z = Math.max(...[-1, 0, 1].map(s => face(mid + s * half, y))) + Y(lift); hang = hang === null ? z + Y(.008) : Math.max(z, hang - Y(length) / NR * .30);
        const row = []; for (let i = 0; i <= W; i++) { const q = i / W * 2 - 1; row.push([mid + q * half, y, hang + Y(.0055) + Y(.0016) * Math.cos(q * 7)]); } for (let i = W; i >= 0; i--) { const q = i / W * 2 - 1; row.push([mid + q * half, y, hang]); } rows.push(row); }
      addSheet(rows, true, 'Scarf', spec);
      const last = rows[NR]; for (let i = 0; i <= W; i += 1) addSkinned(tubeG([0, .5, 1].map(u => [last[i][0], last[i][1] - Y(.012) * u, last[i][2] - Y(.002)]), Y(.0013), false), 'ScarfFringe', { ...spec, sh: .85 });
    }
  }
  buildKit();
  // Tailored silhouette is shaped before pockets, belts and accessories.

  // Garment line designer: signed-band triangle clipping against the completed pants,
  // interpolating the source weights rather than attaching a separate rigid strip.
  if(pant && Array.isArray(S.pantLines) && S.pantLines.length){
    const sources=parts.filter(p=>p.name==='Bottom'||p.name==='BottomB');
    const lerpVertex=(a,b,t)=>{const w=new Map();for(const [v,f] of [[a,1-t],[b,t]])for(const [bone,weight] of v.w)w.set(bone,(w.get(bone)||0)+weight*f);
      return {p:a.p.map((v,i)=>lerp(v,b.p[i],t)),n:a.n.map((v,i)=>lerp(v,b.n[i],t)),w:[...w],u:lerp(a.u,b.u,t),a:lerp(a.a,b.a,t),d:lerp(a.d,b.d,t)};};
    const clip=(poly,f)=>{const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],fa=f(a),fb=f(b);if(fa>=0)out.push(a);if((fa>=0)!==(fb>=0))out.push(lerpVertex(a,b,fa/(fa-fb)));}return out;};
    for(const [li,L] of S.pantLines.slice(0,16).entries()){
      if(!L||typeof L!=='object')continue;
      const pos=[],norm=[],si=[],sw=[],width=clamp(Number(L.width)||.012,.002,.08),at=clamp(Number.isFinite(Number(L.position))?Number(L.position):.5,0,1),length=clamp(Number(L.length)||1,.05,1),angle=(Number(L.rotation)||0)/360,tilt=(Number(L.angle)||0)/90;
      const mode=L.orientation||'vertical',horizontal=mode==='horizontal',lift=Y(L.finish==='raised'?.0028:L.finish==='stitched'?.0014:.0007);
      const emit=v=>{const n=new THREE.Vector3(...v.n).normalize();pos.push(v.p[0]+n.x*lift,v.p[1]+n.y*lift,v.p[2]+n.z*lift);norm.push(n.x,n.y,n.z);const w=v.w.sort((a,b)=>b[1]-a[1]).slice(0,4),sum=w.reduce((s,x)=>s+x[1],0)||1;for(let i=0;i<4;i++){si.push(w[i]?.[0]||0);sw.push((w[i]?.[1]||0)/sum);}};
      for(const part of sources){const g=part.geo,A=g.attributes,ix=g.index?.array;if(!ix||!A.skinIndex||!A.skinWeight)continue;
        for(let q=0;q<ix.length;q+=3){
          const ids=[ix[q],ix[q+1],ix[q+2]], side=ids.reduce((s,i)=>s+A.position.getX(i),0)>0?1:-1;
          if(L.leg==='left'&&side<0||L.leg==='right'&&side>0)continue;
          const j=side>0?13:16, leg=J[j].y-J[j+2].y;
          const poly=ids.map(i=>{const p=[A.position.getX(i),A.position.getY(i),A.position.getZ(i)],u=(J[j].y-p[1])/Math.max(.001,leg)/BL, t=cl01(u*BL),cx=lerp(J[j].x,J[j+2].x,t),cz=lerp(J[j].z,J[j+2].z,t),a=Math.atan2((p[0]-cx)*(L.mirror!==false?side:1),p[2]-cz)/(2*Math.PI);
            return {p,n:[A.normal.getX(i),A.normal.getY(i),A.normal.getZ(i)],w:[0,1,2,3].map(c=>[A.skinIndex.array[i*4+c],A.skinWeight.array[i*4+c]]),u,a,d:0};});
          if(poly.every(v=>v.u<0||v.u>1.04))continue;
          const ref=poly[0].a;for(const v of poly){v.a-=Math.round(v.a-ref);v.d=horizontal?v.u-at:v.a-angle-(mode==='diagonal'?tilt*(v.u-at)*.45:mode==='curved'?Math.sin((v.u-at)*Math.PI)*tilt*.22:0);}
          const avg=poly.reduce((s,v)=>s+v.d,0)/3;if(!horizontal)for(const v of poly)v.d-=Math.round(avg);
          const half=width/2;let cut=clip(poly,v=>v.d+half);if(cut.length)cut=clip(cut,v=>half-v.d);
          if(!horizontal){cut=clip(cut,v=>v.u-Math.max(0,at-length/2));cut=clip(cut,v=>Math.min(1,at+length/2)-v.u);}
          else if(length<.99){const mid=poly.reduce((s,v)=>s+v.a,0)/3, rot=angle+Math.round(mid-angle);cut=clip(cut,v=>v.a-rot+length/2);cut=clip(cut,v=>rot+length/2-v.a);}
          for(let i=1;i+1<cut.length;i++){emit(cut[0]);emit(cut[i]);emit(cut[i+1]);}
        }
      }
      if(pos.length){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3));g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(sw,4));g.setIndex(Array.from({length:pos.length/3},(_,i)=>i));parts.push({geo:g,name:'PantDesignLine'+li,kind:'cloth',c:/^#[0-9a-f]{6}$/i.test(L.color||'')?L.color:'#202020',tex:false,double:true,finish:L.finish==='reflective'?'reflective':'matte',garmentLine:li});}
    }
  }

  // Fit the belt on the dressed surface at its actual (possibly tilted) height.
  // Hardware moves with the same anchor; individual attachments retain their depth.
  {
    const belt=parts.find(p=>p.name==='Belt');
    if(belt){
      const zc=J[0].z,base=skirtBeltY!==null?skirtBeltY:waist,mid=base+Y(S.beltHeight||0)-Y(.0085)*clamp(S.beltWidth,.65,1.5);
      const gap=Y(clamp(Number(S.beltClearance)||0,0,.014)),thick=Y(.0028*clamp(Number(S.beltThickness)||1,.35,2.5));
      const drop=a=>Y(clamp(Number(S.beltLeftDrop)||0,0,.08)*Math.max(0,Math.sin(a))+clamp(Number(S.beltRightDrop)||0,0,.08)*Math.max(0,-Math.sin(a))+clamp(Number(S.beltFrontDrop)||0,0,.055)*Math.max(0,Math.cos(a))+clamp(Number(S.beltRearDrop)||0,0,.055)*Math.max(0,-Math.cos(a)));
      const mat=new THREE.MeshBasicMaterial({side:THREE.DoubleSide}), ray=new SliceRaycaster();
      const surfaces=[res.parts[0],...parts.filter(p=>/^(BottomB?|BottomWaistband|BottomHem|Skirt|TopB?|TopTail|TopRib|HoodieWaistband|wrapBottom|wrapTop)$/.test(p.name))].map(p=>new THREE.Mesh(p.geo,mat));
      const beltW=Y(.0185)*clamp(S.beltWidth,.65,1.5), maxDrop=Math.max(...[0,.5,1,1.5].map(k=>drop(k*Math.PI)))+Math.max(...[.25,.75,1.25,1.75].map(k=>drop(k*Math.PI)));
      surfaces.forEach(m=>{m.geometry=heightBand(m.geometry,mid-maxDrop-beltW-Y(.022),mid+beltW+Y(.012));});
      const radius=(a,y)=>{const dx=Math.sin(a),dz=Math.cos(a);ray.set(new THREE.Vector3(dx*H,y,zc+dz*H),new THREE.Vector3(-dx,0,-dz));const hit=ray.intersectObjects(surfaces,false)[0];return hit?Math.max(.015*H,Math.hypot(hit.point.x,hit.point.z-zc)):null;};
      const old=belt.geo.attributes.position, count=96, rOld=[],rNew=[],dys=[], w=Y(.0185)*clamp(S.beltWidth,.65,1.5);
      for(let i=0;i<count;i++){const a=i*2*Math.PI/count,dy=drop(a);dys.push(dy);let r=0;
        for(let q=0;q<old.count;q++){const x=old.getX(q),z=old.getZ(q)-zc,b=Math.atan2(x,z);if(Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))<.09)r=Math.max(r,Math.hypot(x,z));}
        rOld.push(r||((radius(a,mid)??.035*H)+Y(.004)));rNew.push([-w,0,w].map(o=>radius(a,mid-dy+o)??Math.max(.015*H,r-Y(.004))));
      }
      // A belt is pulled tight: it spans hollows such as the small of the back instead of sinking into them.
      for(const level of [0,1,2]){const taut=tautRing(rNew.map(r=>r[level]));taut.forEach((r,i)=>{rNew[i][level]=r;});}
      const sample=(a,y)=>{const q=((a/(2*Math.PI)*count)%count+count)%count,i=Math.floor(q),j=(i+1)%count,f=q-i,band=clamp((y-mid)/Math.max(.0001,w),-1,1)+1,lo=Math.min(1,Math.floor(band)),t=band-lo;
        return {old:lerp(rOld[i],rOld[j],f),r:lerp(lerp(rNew[i][lo],rNew[i][lo+1],t),lerp(rNew[j][lo],rNew[j][lo+1],t),f),dy:lerp(dys[i],dys[j],f)};};
      const around=(a,y,depth)=>{const v=sample(a,y),r=v.r+gap+depth;return [Math.sin(a)*r,y-v.dy,zc+Math.cos(a)*r];};
      {const N=128,rows=[[-1,0],[-1,.6],[-.88,1],[0,1],[.88,1],[1,.6],[1,0]].map(([h,d])=>Array.from({length:N},(_,i)=>around(i*2*Math.PI/N,mid+h*w,d*thick)));
        rigidB(loftG(rows,true),'Belt',{},0);belt.geo=parts.pop().geo;}
      const facing=a=>{const p=around(a-.06,mid,thick),q=around(a+.06,mid,thick);return Math.atan2(-(q[2]-p[2]),q[0]-p[0]);};
      const walk=[0];for(let i=1;i<=count;i++){const p=around((i-1)*2*Math.PI/count,mid,thick),q=around(i*2*Math.PI/count,mid,thick);walk.push(walk[i-1]+Math.hypot(q[0]-p[0],q[2]-p[2]));}
      const spaced=a=>{const want=((a/(2*Math.PI))%1+1)%1*walk[count];let i=0;while(i<count-1&&walk[i+1]<want)i++;return (i+(want-walk[i])/Math.max(1e-6,walk[i+1]-walk[i]))*2*Math.PI/count;};
      const groups=new Map(), middle=part=>{const a=part.geo.attributes.position;let x=0,z=0;for(let q=0;q<a.count;q++){x+=a.getX(q)/a.count;z+=(a.getZ(q)-zc)/a.count;}return [x,z];};
      for(const part of parts){const n=part.name;if(n==='Belt'||!/^(Belt|PaintPod|utilityPouch|holster|slimHolster)/i.test(n)||/ThighStrap/.test(n)||!part.geo.attributes.position)continue;
        const a=part.geo.attributes.position;
        if(/^BeltStitch|DropLink/.test(n)){
          for(let q=0;q<a.count;q++){const x=a.getX(q),y=a.getY(q),z=a.getZ(q)-zc,theta=Math.atan2(x,z),r=Math.hypot(x,z);if(!r||/DropLink/.test(n)&&y<mid-w*2)continue;
            const v=sample(theta,y),rr=v.r+gap+thick+(/Stitch/.test(n)?Y(.0002):Math.max(-Y(.001),r-v.old));a.setXYZ(q,Math.sin(theta)*rr,y-v.dy,zc+Math.cos(theta)*rr);}
          a.needsUpdate=true;part.geo.computeVertexNormals();part.geo.computeBoundingSphere();continue;
        }
        // everything that hangs on the belt keeps its own shape and moves as one piece
        const kind=/^BeltBuckle/.test(n)?'BeltBuckle':(n.match(/^(utilityPouch|holster|slimHolster|BeltKit\d+)/i)||[])[0], m=middle(part), key=kind?kind+(/^Belt/.test(kind)?'':m[0]>0):n+groups.size;
        if(!groups.has(key))groups.set(key,[]);groups.get(key).push(part);
      }
      for(const [key,list] of groups){
        const buckle=key==='BeltBuckle',turn=buckle?(Number(S.beltBuckleAngle)||0)*Math.PI/180:0,m=list.map(middle).reduce((s,p)=>[s[0]+p[0]/list.length,s[1]+p[1]/list.length],[0,0]),from=buckle?0:Math.atan2(m[0],m[1]),to=/^BeltKeeper/.test(key)?spaced(from):from+turn;
        const v=sample(from,mid),target=sample(to,mid),face=target.r+gap+thick;let shift=face-v.old;
        if(/^Belt(UtilityPouch|PouchFlap|Kit)/.test(key))shift+=Math.max(0,...[-.021,-.012,.010].map(d=>(radius(to,mid-target.dy+Y(d))||0)-Y(.002)-face)); // clear of the hip below
        if(/^(holster|slimHolster|utilityPouch)/i.test(key))shift=Math.max(0,shift);
        if(/^Belt(Keeper|UtilityPouch|PouchFlap|Kit)/.test(key)){
          // straps, studs and pouches sit square on the belt, evenly spread around it
          const spin=facing(to)-from,c=Math.cos(spin),s=Math.sin(spin),cx=m[0],cz=m[1],depth=Math.hypot(m[0],m[1])-(/^BeltKit/.test(key)?Y(.10):v.old),[bx,,bz]=around(to,mid,thick),nx=Math.sin(facing(to)),nz=Math.cos(facing(to)),out=Math.max(/^BeltKeeper/.test(key)?Y(.0012):Y(.0095),depth)+(shift-(face-v.old));
          for(const part of list){const a=part.geo.attributes.position;for(let q=0;q<a.count;q++){const x=a.getX(q)-cx,z=a.getZ(q)-zc-cz;a.setXYZ(q,bx+nx*out+x*c+z*s,a.getY(q)-target.dy,bz+nz*out+z*c-x*s);}a.needsUpdate=true;part.geo.computeVertexNormals();part.geo.computeBoundingSphere();}
          continue;
        }
        const c=Math.cos(turn),s=Math.sin(turn);
        for(const part of list){const a=part.geo.attributes.position;for(let q=0;q<a.count;q++){const x=a.getX(q),z=a.getZ(q)-zc;a.setXYZ(q,x*c+z*s+Math.sin(to)*shift,a.getY(q)-target.dy,zc+z*c-x*s+Math.cos(to)*shift);}a.needsUpdate=true;part.geo.computeVertexNormals();part.geo.computeBoundingSphere();}
      }
      // trouser loops go around the belt
      for(const part of parts.filter(p=>p.name==='BottomBeltLoop')){const [x,z]=middle(part),a=Math.atan2(x,z),v=sample(a,mid),r=v.r+gap+thick+Y(.0012),slope=(sample(a,mid+w).r-sample(a,mid-w).r)/(2*w),g=new THREE.BoxGeometry(Y(.0075),2*w+Y(.0045),Y(.0020));{const q=g.attributes.position;for(let i=0;i<q.count;i++)q.setZ(i,q.getZ(i)+q.getY(i)*slope);}g.rotateY(facing(a));g.translate(Math.sin(a)*r,mid-v.dy,zc+Math.cos(a)*r);rigidB(g,'BottomBeltLoop',{},0);part.geo=parts.pop().geo;}
      // The belt pinches the cloth (and the body) under it: that strip moves exactly with the belt, so neither covers the other when the body bends.
      for(const part of [res.parts[0],...parts.filter(p=>/^(Top|Outer|Turnout|Hoodie|Bottom|Skirt|wrap)/.test(p.name)&&!/^(TopCuff|TopFoldedCollar|TopLapel|HoodieRestingHood|HoodieDrawstring)/.test(p.name))]){
        const {position:a,skinIndex:si,skinWeight:sw}=part.geo.attributes;if(!si||!sw)continue;
        for(let q=0;q<a.count;q++){const x=a.getX(q),y=a.getY(q),z=a.getZ(q)-zc;if(Math.abs(y-mid)>maxDrop+w+Y(.04)||Math.abs(x)>Y(.16)||Math.abs(z)>Y(.16))continue;
          const u=clamp((Math.abs(y-(mid-drop(Math.atan2(x,z))))-w-Y(.006))/Y(.032),0,1),pin=1-u*u*(3-2*u);if(pin<=0)continue;
          const m=new Map([[0,pin]]);for(let e=0;e<4;e++){const b=si.array[q*4+e];m.set(b,(m.get(b)||0)+sw.array[q*4+e]*(1-pin));}
          const best=[...m].sort((p,r)=>r[1]-p[1]).slice(0,4),sum=best.reduce((s,p)=>s+p[1],0)||1;for(let e=0;e<4;e++){si.array[q*4+e]=best[e]?.[0]||0;sw.array[q*4+e]=(best[e]?.[1]||0)/sum;}}
        si.needsUpdate=true;sw.needsUpdate=true;
      }
      if(S.orbitHarness==='on'){
        // The belt is fitted without the harness; the harness is the outer layer.
        const beltMeshes=parts.filter(p=>/^(Belt|BeltBuckle|BeltKeeper|BeltStitch)/.test(p.name)&&!/ThighStrap|DropLink/.test(p.name)).map(p=>new THREE.Mesh(p.geo,mat));
        const ramp=Y(.060), smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v);};
        for(const part of parts){
          if(!/^orbitHarness(Rail(Edge)?|Lower(Band|Panel)(Edge)?)$/.test(part.name))continue;
          const a=part.geo.attributes.position;
          for(let q=0;q<a.count;q++){
            const x=a.getX(q),y=a.getY(q),z=a.getZ(q)-zc,theta=Math.atan2(x,z),r=Math.hypot(x,z);if(r<.001)continue;
            const dy=drop(theta),center=mid-dy,dist=Math.abs(y-center);
            if(part.name.includes('LowerPanel')){
              // Preserve panel width and centerline; only its depth may
              // move outward to clear actual belt geometry.
              const sign=z>=0?1:-1;
              if(dist<w+Y(.009)){
                ray.set(new THREE.Vector3(x,y,zc+sign*H),new THREE.Vector3(0,0,-sign));
                const hit=ray.intersectObjects(beltMeshes,false)[0];
                if(hit){const zz=hit.point.z-zc+sign*Y(.003);if(sign*zz>sign*z)a.setXYZ(q,x,y,zc+zz);}
              }
              continue;
            }
            if(dist>w+(part.name.includes("Lower")?Y(.009):ramp))continue;
            const yy=clamp(y,center-w+.0001,center+w-.0001),v=sample(theta,yy+dy),dx=Math.sin(theta),dz=Math.cos(theta);
            ray.set(new THREE.Vector3(dx*H,yy,zc+dz*H),new THREE.Vector3(-dx,0,-dz));
            const hit=ray.intersectObjects(beltMeshes,false)[0];
            const envelope=Math.max(v.r+gap+thick,hit?Math.hypot(hit.point.x,hit.point.z-zc):0);
            const clearance=Y(part.name.endsWith('Edge')?.006:.005),weight=1-smooth((dist-w)/(part.name.includes("Lower")?Y(.009):ramp)),rr=r+Math.max(0,envelope+clearance-r)*weight;
            a.setXYZ(q,dx*rr,y,zc+dz*rr);
          }
          // The waist belt is rigidly skinned to pelvis bone 0. The outer
          // harness must use that same transform across the entire overlap,
          // including the buckle and nearby triangles. Blend beyond this
          // anchor zone so the torso straps and lower garment can still flex.
          const si=part.geo.attributes.skinIndex,sw=part.geo.attributes.skinWeight;
          if(si&&sw){
            for(let q=0;q<a.count;q++){
              const theta=Math.atan2(a.getX(q),a.getZ(q)-zc),dist=Math.abs(a.getY(q)-(mid-drop(theta)));
              const pin=1-smooth((dist-w-Y(.025))/Y(.035));
              if(pin<=0)continue;
              if(pin>=.999999){si.setXYZW(q,0,0,0,0);sw.setXYZW(q,1,0,0,0);continue;}
              const weights=new Map([[0,pin]]);
              for(let i=0;i<4;i++){const bone=si.array[q*4+i],v=sw.array[q*4+i]*(1-pin);weights.set(bone,(weights.get(bone)||0)+v);}
              const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,v)=>s+v[1],0)||1;
              for(let i=0;i<4;i++){si.array[q*4+i]=top[i]?.[0]||0;sw.array[q*4+i]=(top[i]?.[1]||0)/total;}
            }
            si.needsUpdate=true;sw.needsUpdate=true;
          }
          a.needsUpdate=true;part.geo.computeVertexNormals();part.geo.computeBoundingSphere();
        }
      }
      mat.dispose();
    }
  }
  if(S.orbitHarness==='on'){
    for(const part of parts){
      if(!/^orbitHarness(Rail(Edge)?|Lower(Band|Panel)(Edge)?)$/.test(part.name))continue;
      const g=part.geo,a=g.attributes.position,si=g.attributes.skinIndex,sw=g.attributes.skinWeight;
      // No harness vertex may follow head/ear motion; use the clavicle
      // on its own side if a nearest-body sample picked the head.
      if(si&&sw)for(let i=0;i<a.count;i++){
        const weights=new Map(),clav=a.getX(i)>=0?5:9;
        if(part.name.includes('Rail')&&a.getY(i)<waist-Y(.035)){
          const blend=1-sstepF(waist-Y(.075),waist-Y(.035),a.getY(i));
          if(blend>.999){si.setXYZW(i,0,0,0,0);sw.setXYZW(i,1,0,0,0);continue;}
          weights.set(0,blend);
          for(let k=0;k<4;k++){let bone=si.array[i*4+k];if(bone===3||bone===4)bone=clav;weights.set(bone,(weights.get(bone)||0)+sw.array[i*4+k]*(1-blend));}
          const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,v)=>s+v[1],0)||1;
          for(let k=0;k<4;k++){si.array[i*4+k]=top[k]?.[0]||0;sw.array[i*4+k]=(top[k]?.[1]||0)/total;}continue;
        }
        for(let k=0;k<4;k++){let bone=si.array[i*4+k];if(bone===3||bone===4)bone=clav;weights.set(bone,(weights.get(bone)||0)+sw.array[i*4+k]);}
        const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,4),total=top.reduce((s,v)=>s+v[1],0)||1;
        for(let k=0;k<4;k++){si.array[i*4+k]=top[k]?.[0]||0;sw.array[i*4+k]=(top[k]?.[1]||0)/total;}
      }
      if(si)si.needsUpdate=true;if(sw)sw.needsUpdate=true;
      if(!/^(orbitHarnessRail|orbitHarnessLowerBand|orbitHarnessLowerPanel)$/.test(part.name))continue;
      // The textured mesh has split triangle vertices. Average their
      // normals at coincident positions to remove faceted shoulder shading.
      const n=g.attributes.normal;if(!n)continue;
      const sums=new Map(),keys=[],quant=1/Math.max(1e-7,Y(.00003));
      for(let i=0;i<a.count;i++){
        const key=[a.getX(i),a.getY(i),a.getZ(i)].map(v=>Math.round(v*quant)).join(',');
        keys.push(key);const t=sums.get(key)||[0,0,0];t[0]+=n.getX(i);t[1]+=n.getY(i);t[2]+=n.getZ(i);sums.set(key,t);
      }
      for(let i=0;i<a.count;i++){const t=sums.get(keys[i]),l=Math.hypot(...t);if(l>1e-8)n.setXYZ(i,t[0]/l,t[1]/l,t[2]/l);}
      n.needsUpdate=true;
    }
  }
  /* ---- where the firearms rest, measured on the finished outfit ---- */
  {
    for (const p of parts.filter(p => /Mount$/.test(p.name) && p.mount !== undefined)) { const a = p.geo.attributes.position, at = i => new THREE.Vector3().fromBufferAttribute(a, p.geo.index ? p.geo.index.getX(i) : i), o = at(0), ax = [1, 2, 5].map(i => at(i).sub(o)), s = ax[0].length() / .01; if (!mounts.pistol) mounts.pistol = { bone: p.mount, matrix: new THREE.Matrix4().makeBasis(...ax.map(v => v.normalize())).scale(new THREE.Vector3(s, s, s)).setPosition(o) }; parts.splice(parts.indexOf(p), 1); p.geo.dispose(); }
    /* outermost front and back surface on a fine grid; arms are left out */
    const cell = Y(.0075), maps = { 1: new Map(), [-1]: new Map() }, skipArm = new Set([6, 7, 8, 10, 11, 12]);
    const layers = [res.parts[0], ...parts.filter(p => !/^(holster|.*Holster|choker|watch|wristband|Headgear|Hair|Glove|Elbow|Knee|Shoe|Boot|Sole|Laces|sock|Paintball|Mask|Goggle|GunSling)/i.test(p.name || ''))];
    for (const { geo } of layers) { const p = geo.attributes.position, si = geo.attributes.skinIndex, ix = geo.index; if (!ix || !si) continue;
      for (let q = 0; q < ix.count; q += 3) { const v = [0, 1, 2].map(e => ix.getX(q + e)); if (v.some(i => { const b = si.array[i * 4]; return b > 18 || (skipArm.has(b) && Math.abs(p.getX(i)) > J6x * .95); })) continue;
        const q3 = v.map(i => [p.getX(i), p.getY(i), p.getZ(i)]), n = Math.min(12, Math.ceil(Math.max(Math.hypot(q3[0][0] - q3[1][0], q3[0][1] - q3[1][1]), Math.hypot(q3[0][0] - q3[2][0], q3[0][1] - q3[2][1]), Math.hypot(q3[1][0] - q3[2][0], q3[1][1] - q3[2][1])) / cell) + 1);
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const u = i / n, w = j / n, t = 1 - u - w, x = q3[0][0] * t + q3[1][0] * u + q3[2][0] * w, y = q3[0][1] * t + q3[1][1] * u + q3[2][1] * w, z = q3[0][2] * t + q3[1][2] * u + q3[2][2] * w, key = Math.round(x / cell) * 4096 + Math.round(y / cell); for (const f of [1, -1]) { const m = maps[f], o = m.get(key); if (o === undefined || z * f > o) m.set(key, z * f); } } } }
    const depth = (x, y, f) => { let best = -9; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const v = maps[f].get((Math.round(x / cell) + a) * 4096 + Math.round(y / cell) + b); if (v > best) best = v; } return best; };
    mounts.chestFront = Math.max(...[.50, .62, .74].flatMap(x => [.03, .055, .08].map(y => depth(-J6x * x, J6y - Y(y), 1))).filter(v => v > -8), J2z + Y(.03));
    if (S.longGun && S.longGun !== 'none' && (S.longCarry === 'back' || S.longCarry === 'chest') && typeof Firearm !== 'undefined') {
      const spec = FIREARMS[S.longGun], f = S.longCarry === 'chest' ? 1 : -1, lean = f > 0 ? (S.longGun === 'scoped' ? .82 : .70) : .42, gz = new THREE.Vector3(Math.sin(lean), -Math.cos(lean), 0), gx = new THREE.Vector3(0, 0, f > 0 ? -1 : -spec.backSide);
      const butt = f > 0 ? new THREE.Vector3(-J6x * .80, J6y - Y(.030), 0) : new THREE.Vector3(-J6x * .86, J6y + Y(S.longGun === 'scoped' ? .050 : .030), 0), frame = () => new THREE.Matrix4().makeBasis(gx, new THREE.Vector3().crossVectors(gz, gx), gz), seat = m => butt.clone().sub(new THREE.Vector3(0, .040, spec.butt).multiplyScalar(gunK).applyMatrix4(m));
      let m = frame(), o = seat(m); const pts = Firearm.outline(S.longGun), need = [];
      for (let i = 0; i < pts.length; i += 2) { const p = new THREE.Vector3(...pts[i]).multiplyScalar(gunK).applyMatrix4(m).add(o), d = depth(p.x, p.y, f); if (d > -8) need.push([pts[i][2] * gunK, d + Y(.0035) - f * p.z]); }
      const mid = .12 * gunK; let best = [0, Y(.10)]; if (need.length) { best = null; for (let s = -.30; s <= .30; s += .01) { let z = -9; for (const [t, r] of need) z = Math.max(z, r - s * (t - mid)); if (!best || z < best[1]) best = [s, z]; } }
      // lean the gun against the two places it touches
      gz.z = f * best[0]; gz.normalize(); gx.addScaledVector(gz, -gx.dot(gz)).normalize(); m = frame(); o = seat(m); o.z = f * (best[1] - best[0] * mid);
      m.scale(new THREE.Vector3(gunK, gunK, gunK)).setPosition(o); mounts.long = { bone: 2, matrix: m };
      // sling: from one end of the gun over a shoulder, across the body and under the other arm to the other end
      const K = strapKit(/^(Pack|holster|utilityPouch|.*Holster|choker|watch|wristband|scarf|Belt|GunSling)/i), P3 = q => new THREE.Vector3(...q).applyMatrix4(m), A0 = P3(f > 0 ? spec.slingFront : spec.slingRear), B0 = P3(f > 0 ? spec.slingRear : spec.slingFront), s = f > 0 ? 1 : -1, xs = J6x * .56, nodes = [], face = new THREE.Vector3(0, 0, f), lo = J6y - Y(.165);
      nodes.push({ p: A0, dir: face.clone(), free: 1 });
      const rise = f > 0 ? 12 : 4; for (let i = 1; i < rise; i++) { const u = i / rise, n = K.flat(lerp(A0.x, s * xs, sstepF(0, 1, u)), lerp(A0.y, K.pivotY, u), f > 0), free = 1 - sstepF(0, .30, u); n.p.z = f * Math.max(f * n.p.z, lerp(f * n.p.z, f * A0.z, free)); n.free = free > .5 ? 1 : 0; nodes.push(n); }
      for (let i = 0; i <= 14; i++) nodes.push(K.over(s * xs, f > 0 ? Math.PI * i / 14 : Math.PI * (1 - i / 14)));
      const turn = K.angleFor(xs, K.pivotY - Y(.01)), t0 = f > 0 ? Math.PI - turn : turn, t1 = f > 0 ? 2 * Math.PI - .95 : -(Math.PI - .95), yB = Math.min(B0.y, J6y - Y(.10));
      for (let i = 1; i <= 34; i++) { const u = i / 34, y = u < .62 ? lerp(K.pivotY - Y(.012), lo, sstepF(0, 1, u / .62) * .5 + u / .62 * .5) : lerp(lo, yB, (u - .62) / .38); nodes.push(K.around(s * lerp(t0, t1, u), y)); }
      const last = nodes[nodes.length - 1]; for (const u of [.35, .7]) { const n = K.flat(lerp(last.p.x, B0.x, u), lerp(last.p.y, B0.y, u), f > 0); n.p.z = f * Math.max(f * n.p.z, lerp(f * last.p.z, f * B0.z, u)); n.free = 1; nodes.push(n); }
      nodes.push({ p: B0, dir: face.clone(), free: 1 });
      const line = K.ribbon(K.solve(nodes, Y(.0040)), Y(.0165), Y(.0020), Y(.0040), 'GunSling', { c: '#26282b', fab: 'webbing', sling: true });
      for (const i of [1, line.length - 2]) K.hardware(line[i], [K.box(Y(.020), .010, .004, 0, 0, .001), K.box(Y(.012), .016, .003, 0, 0, .001)], 'GunSlingClip', { c: '#26282c', sling: true });
      K.hardware(line[Math.round(line.length * .62)], K.slider(Y(.0165)), 'GunSlingClip', { c: '#26282c', sling: true });
    }
  }
  // Skin well inside a closed garment is never seen; leaving it out stops it from poking through in motion. Done last: gear is fitted against the whole body.
  if (underTop || underPants) { const g = res.parts[0].geo, ix = g.index.array, keep = [], deep = Y(.05), cover = new Uint8Array(NB); for (let v = 0; v < NB; v++) cover[v] = underTop && underTop(v) > deep || underPants && underPants(v) > deep ? 1 : 0;
    for (let q = 0; q < ix.length; q += 3) if (!(ix[q] < NB && ix[q + 1] < NB && ix[q + 2] < NB && cover[ix[q]] && cover[ix[q + 1]] && cover[ix[q + 2]])) keep.push(ix[q], ix[q + 1], ix[q + 2]);
    g.setIndex(keep); }
  addGarmentGraphics(parts, S);
  return parts;
}
/* ================= baked cloth textures: patterns, fabric weave normal maps, patches =================
   Everything is rendered once into real image textures (GPU bake, then copied to a canvas), so the exported GLB carries it.
   Cloth UVs are in units of 0.5 m per tile (uv = meters * 2) and the textures repeat. */
const TEX_PX = 1024;
const CUSTOM = {};                       /* uploaded images: topPattern, bottomPattern, armorPattern, patch (kept in memory, not in saved files) */
const texCache = new Map();
const PAT_PAL = {
  woodland: ['#4b5320', '#2d3a1a', '#6b4f2a', '#a3a36a'], desert: ['#c2a878', '#a68a5b', '#d9c9a0', '#7a6a4a'], urban: ['#6b6f73', '#4a4e52', '#8d9195', '#2e3033'],
  snow: ['#e8ecef', '#c5ccd2', '#9aa3ab', '#f5f7f8'], digital: ['#3f5a3a', '#2d3f2b', '#7d8a5a', '#1f2a1d'], multicam: ['#b6a47c', '#7f7d4e', '#5c4a34', '#9a9468'],
  tiger: ['#a38d5c', '#4b5a2a', '#7a6a3a', '#1c1a14'], flecktarn: ['#7a7d4a', '#3f4a2a', '#a5a06a', '#2e2b22']
};
const NOISE_GLSL = `
float hh(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnp(vec2 x, float per){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(hh(a), hh(vec2(b.x, a.y)), f.x), mix(hh(vec2(a.x, b.y)), hh(b), f.x), f.y); }
float fbm(vec2 uv, float per){ return 0.65 * vnp(uv * per, per) + 0.35 * vnp(uv * per * 2.0 + 13.0, per * 2.0); }`;
function bakeRun(frag, uniforms) {
  const rt = new THREE.WebGLRenderTarget(TEX_PX, TEX_PX, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat });
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; varying vec2 vUv;\n' + NOISE_GLSL + '\n' + frag });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), sc = new THREE.Scene(); sc.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prev = renderer.getRenderTarget(); renderer.setRenderTarget(rt); renderer.render(sc, cam);
  const buf = new Uint8Array(TEX_PX * TEX_PX * 4); renderer.readRenderTargetPixels(rt, 0, 0, TEX_PX, TEX_PX, buf); renderer.setRenderTarget(prev);
  rt.dispose(); mat.dispose(); quad.geometry.dispose();
  const cv = document.createElement('canvas'); cv.width = cv.height = TEX_PX; const cx = cv.getContext('2d'), id = cx.createImageData(TEX_PX, TEX_PX);
  for (let y = 0; y < TEX_PX; y++) id.data.set(buf.subarray((TEX_PX - 1 - y) * TEX_PX * 4, (TEX_PX - y) * TEX_PX * 4), y * TEX_PX * 4);
  cx.putImageData(id, 0, 0); return cv;
}
const v3 = h => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };   /* r128: stores the sRGB numbers as written */
function patBody(pat) {
  const camo = (extra) => `float n1 = fbm(${extra}, 10.0), n2 = fbm(${extra} + 0.31, 7.0), n3 = fbm(${extra} + 0.57, 14.0);
    col = uP0; if (n1 > 0.52) col = uP1; if (n2 > 0.58) col = uP2; if (n3 > 0.68) col = uP3;`;
  if (pat === 'digital') return camo('(floor(vUv * 64.0) / 64.0)');
  if (pat === 'tiger') return 'float w = vnp(vUv * 3.0, 3.0) * 1.6; float s = sin(6.2831853 * (5.0 * vUv.x + 3.0 * vUv.y) + w * 3.0); col = uP0; if (s > 0.45) col = uP1; if (s > 0.8) col = uP2; if (s < -0.7 && vnp(vUv * 12.0, 12.0) > 0.35) col = uP3;';
  if (pat === 'flecktarn') return 'float n = vnp(vUv * 28.0, 28.0), n2 = vnp(vUv * 18.0 + 5.0, 18.0); col = uP0; if (n > 0.6) col = uP1; if (n2 > 0.64) col = uP2; if (n > 0.78) col = uP3;';
  if (pat === 'animalTiger' || pat === 'zebra') return `vec2 p = vUv * 6.2831853; float wave = sin(p.x * 4.0 + sin(p.y * 2.0 + cos(p.x)) * 1.7); float taper = sin(p.y * 3.0 + sin(p.x * 2.0)); col = mix(uC1, uC2, smoothstep(0.45, 0.57, wave + taper * ${pat === 'zebra' ? '0.37' : '0.67'}));`;
  if (pat === 'cowhide') return 'col = mix(uC1, uC2, smoothstep(0.51, 0.55, fbm(vUv, 5.0)));';
  if (pat === 'snakeskin') return 'vec2 p = vUv * vec2(20.0, 28.0); p.x += mod(floor(p.y), 2.0) * 0.5; vec2 d = abs(fract(p) - 0.5); float scaleEdge = d.x + d.y * 0.87; col = mix(uC1, uC2, max(smoothstep(0.43, 0.52, scaleEdge), 0.48 * fbm(vUv, 6.0)));';
  if (pat === 'leopard' || pat === 'cheetah') return `vec2 p = vUv * 12.0; vec2 cell = floor(p); vec2 jitter = vec2(hh(cell), hh(cell + 17.0)) * 0.32; vec2 q = fract(p) - 0.34 - jitter; float d = length(q * vec2(1.0, 1.25)); float edge = 0.19 + hh(cell + 5.0) * 0.10; float spot = 1.0 - smoothstep(edge - 0.025, edge, d); ${pat === 'leopard' ? 'spot *= 1.0 - 0.70 * (1.0 - smoothstep(0.09, 0.13, d + sin(q.x * 52.0) * 0.02));' : ''} col = mix(uC1, uC2, spot);`;
  if (PAT_PAL[pat]) return camo('vUv');
  if (pat === 'stripes') return 'col = mix(uC1, uC2, step(0.5, fract(vUv.y * 12.0)));';
  if (pat === 'plaid') return 'float fy = fract(vUv.y * 9.0), fx = fract(vUv.x * 9.0); float wy = 1.0 - step(0.34, fy), wx = 1.0 - step(0.34, fx); float ly = 1.0 - step(0.035, abs(fy - 0.64)), lx = 1.0 - step(0.035, abs(fx - 0.64)); col = mix(uC1, uC2, max(wy, wx) * 0.8); col = mix(col, col * 0.66, wy * wx); col = mix(col, mix(uC1, uC2, 0.5) * 0.42, max(ly, lx) * 0.85); col *= 0.94 + 0.06 * sin((vUv.x + vUv.y) * 900.0);';
  if (pat === 'checker') return 'col = mix(uC1, uC2, mod(floor(vUv.y * 16.0) + floor(vUv.x * 16.0), 2.0));';
  if (pat === 'polka') return 'vec2 g = vUv * 14.0; g.x += 0.5 * mod(floor(g.y), 2.0); col = mix(uC1, uC2, smoothstep(0.34, 0.28, length(fract(g) - 0.5)));';
  if (pat === 'hazard') return 'col = mix(vec3(0.82, 0.62, 0.05), vec3(0.03), step(0.5, fract((vUv.x + vUv.y) * 8.0)));';
  return 'col = uC1;';
}
function bakePatternTex(pat, c1, c2) {
  const key = 'pat|' + pat + '|' + c1 + '|' + c2; let t = texCache.get(key); if (t) return t;
  const pal = (PAT_PAL[pat] || PAT_PAL.woodland).map(v3);
  const cv = bakeRun(`uniform vec3 uC1, uC2, uP0, uP1, uP2, uP3; void main(){ vec3 col = uC1; ${patBody(pat)}
    col *= 0.94 + 0.12 * hh(floor(vUv * 1024.0)); gl_FragColor = vec4(col, 1.0); }`, { uC1: { value: v3(c1) }, uC2: { value: v3(c2) }, uP0: { value: pal[0] }, uP1: { value: pal[1] }, uP2: { value: pal[2] }, uP3: { value: pal[3] } });
  t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; texCache.set(key, t); return t;
}
const FABRICS = { none: null, plain: { r: 0.9, k: 0.0011 }, twill: { r: 0.85, k: 0.0011 }, denim: { r: 0.88, k: 0.0012 }, ripstop: { r: 0.6, k: 0.0011 }, knit: { r: 0.95, k: 0.0016 }, leather: { r: 0.5, k: 0.0014 }, webbing: { r: 0.62, k: 0.0022 } };
function bakeFabricNormal(fab) {
  const key = 'fab|' + fab; let t = texCache.get(key); if (t) return t;
  const H = {
    plain: 'float n = 128.0; return sin(6.2831853 * n * uv.x) * sin(6.2831853 * n * uv.y) * 0.5 + 0.5;',
    twill: 'float n = 128.0; return 0.7 * (0.5 + 0.5 * sin(6.2831853 * n * (uv.x + uv.y))) + 0.3 * (sin(6.2831853 * n * uv.x) * 0.5 + 0.5);',
    denim: 'float n = 128.0; return 0.7 * (0.5 + 0.5 * sin(6.2831853 * n * (uv.x + uv.y))) + 0.35 * vnp(uv * 512.0, 512.0);',
    ripstop: 'float n = 128.0; float g = step(fract(uv.x * 16.0), 0.04) + step(fract(uv.y * 16.0), 0.04); return (sin(6.2831853 * n * uv.x) * sin(6.2831853 * n * uv.y) * 0.5 + 0.5) + 0.8 * g;',
    knit: 'vec2 c = vec2(uv.x * 40.0, uv.y * 56.0); float fy = fract(c.y); return pow(abs(sin(3.14159 * fract(c.x + 0.6 * abs(fy - 0.5)))), 0.8) * (0.6 + 0.4 * sin(3.14159 * fy));',
    webbing: 'vec2 c = uv * 96.0; float k = mod(floor(c.x) + floor(c.y), 2.0); float a = sin(3.14159 * fract(c.x)), b = sin(3.14159 * fract(c.y)); return mix(a, b, k) + 0.5 * (0.5 + 0.5 * sin(6.2831853 * 24.0 * uv.x));',
    leather: 'float h = vnp(uv * 96.0, 96.0) * 0.6 + vnp(uv * 192.0, 192.0) * 0.4; return abs(h - 0.5) * 2.0;'
  }[fab];
  if (!H) return null;
  const cv = bakeRun(`uniform float uK; float ht(vec2 uv){ ${H} }
    void main(){ float e = 1.0 / ${TEX_PX}.0; float dx = (ht(vUv + vec2(e, 0.0)) - ht(vUv - vec2(e, 0.0))) / (2.0 * e), dy = (ht(vUv + vec2(0.0, e)) - ht(vUv - vec2(0.0, e))) / (2.0 * e);
      vec3 n = normalize(vec3(-dx * uK, -dy * uK, 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }`, { uK: { value: FABRICS[fab].k } });
  t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; texCache.set(key, t); return t;
}
function customTex(slot) {
  const cv = CUSTOM[slot]; if (!cv) return null; const key = 'cus|' + slot + '|' + (cv._id = cv._id || Math.random()); let t = texCache.get(key); if (t) return t;
  const sq = document.createElement('canvas'); sq.width = sq.height = TEX_PX; sq.getContext('2d').drawImage(cv, 0, 0, TEX_PX, TEX_PX);
  t = new THREE.CanvasTexture(sq); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; texCache.set(key, t); return t;
}
const GFX_LIST = [['none', 'None'], ['star', 'Star'], ['skull', 'Skull'], ['flame', 'Flame'], ['bolt', 'Lightning bolt'], ['wings', 'Wings'], ['crest', 'Crest'], ['heart', 'Heart'], ['target', 'Target'], ['cross', 'Maltese cross'], ['paw', 'Paw print'], ['chevrons', 'Chevrons'], ['sun', 'Sun burst'], ['badge', 'Round badge'], ['racing', 'Racing stripes'], ['text', 'Big text'], ['number', 'Jersey number'], ['custom', 'Custom image (upload)']];
const GEOMETRIC_GRAPHICS = [
  ['triangle', 'Triangle', 3], ['square', 'Square', 4], ['diamond', 'Diamond', 4, 0],
  ['pentagon', 'Pentagon', 5], ['hexagon', 'Hexagon', 6], ['octagon', 'Octagon', 8],
  ['circle', 'Circle', 64], ['ring', 'Ring', 64, 0.58], ['burst', 'Burst', 24, 0.74],
  ['spark', 'Four-point spark', 8, 0.33], ['compass', 'Compass rose', 16, 0.34],
  ['crown', 'Crown', 10, 0.76], ['flower', 'Flower', 16, 0.76],
  ['gear', 'Gear', 32, 0.78], ['snowflake', 'Snowflake', 12, 0.28],
  ['kite', 'Kite', 4, 0, 0.58], ['arrow', 'Arrowhead', 3, 0, 0.55],
  ['capsule', 'Capsule', 64, 0, 0.48], ['eye', 'Eye emblem', 32, 0, 0.55],
  ['moon', 'Moon badge', 64, 0, 0.86], ['pin', 'Map pin', 5, 0, 0.64],
  ['shield', 'Shield', 5, 0, 0.83], ['gem', 'Gem', 6, 0, 0.73],
  ['signal', 'Signal badge', 8, 0.40, 0.60],
];
const GARMENT_DESIGNS = [...GFX_LIST.filter(([id]) => id !== 'custom'), ...GEOMETRIC_GRAPHICS.map(([id, label]) => [id, label])];
const GRAPHIC_DEFAULTS = { design: 'none', text: '', color: '#f1bf54', outline: '#1b2029', size: 0.48, width: 1, height: 1, x: 0, y: 0, rotation: 0 };

function garmentGraphic(S, id, side) {
  const x = ['Bottom', 'Shoes', 'Gloves', 'Pads', 'suspenders', 'wristband'].includes(id) ? 0.24 : 0;
  return { ...GRAPHIC_DEFAULTS, x, ...S.garmentDecals?.[id]?.[side] };
}

function addGarmentGraphics(parts, S) {
  if (!S.garmentDecals) return;
  const decals = [];
  for (const [id, , match] of GARMENT_GRAPHICS) {
    const layers = parts.filter(p => match.test(p.name) && p.geo.attributes.skinWeight);
    if (!layers.length) continue;
    for (const side of ['front', 'back']) {
      const design = garmentGraphic(S, id, side);
      if (design.design === 'none' || !GARMENT_DESIGNS.some(([key]) => key === design.design)) continue;
      const facing = side === 'front' ? 1 : -1;
      const bounds = new THREE.Box3();
      for (const part of layers) {
        part.geo.computeBoundingBox();
        bounds.union(part.geo.boundingBox);
      }
      const center = bounds.getCenter(new THREE.Vector3());
      const span = bounds.getSize(new THREE.Vector3());
      if (span.x < 0.001 || span.y < 0.001) continue;
      const size = Math.min(span.x, span.y) * clamp(design.size, 0.1, 1.5);
      const width = size * clamp(design.width, 0.25, 3);
      const height = size * clamp(design.height, 0.25, 3);
      const cx = center.x + facing * span.x * clamp(design.x, -0.5, 0.5);
      const cy = center.y + span.y * clamp(design.y, -0.5, 0.5);
      const angle = -design.rotation * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
      const position = [], normal = [], uv = [], skinIndex = [], skinWeight = [];
      for (const { geo } of layers) {
        const { position: p, normal: n, skinIndex: si, skinWeight: sw } = geo.attributes;
        if (!n || !geo.index) continue;
        const indices = geo.index.array;
        for (let i = 0; i < indices.length; i += 3) {
          const triangle = [indices[i], indices[i + 1], indices[i + 2]];
          if (facing * triangle.reduce((total, j) => total + n.getZ(j), 0) < 0.42) continue;
          const coordinates = triangle.map(j => {
            const x = facing * (p.getX(j) - cx), y = p.getY(j) - cy;
            return [0.5 + (cos * x - sin * y) / width, 0.5 + (sin * x + cos * y) / height];
          });
          if ([0, 1].some(axis => coordinates.every(q => q[axis] < 0) || coordinates.every(q => q[axis] > 1))) continue;
          triangle.forEach((j, vertex) => {
            const nx = n.getX(j), ny = n.getY(j), nz = n.getZ(j);
            position.push(p.getX(j) + nx * 0.0006, p.getY(j) + ny * 0.0006, p.getZ(j) + nz * 0.0006);
            normal.push(nx, ny, nz);
            uv.push(...coordinates[vertex]);
            skinIndex.push(si.getX(j), si.getY(j), si.getZ(j), si.getW(j));
            skinWeight.push(sw.getX(j), sw.getY(j), sw.getZ(j), sw.getW(j));
          });
        }
      }
      if (!position.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
      geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
      geo.setIndex(Array.from({ length: position.length / 3 }, (_, i) => i));
      decals.push({ geo, name: id + '_' + side + '_graphic', kind: 'cloth', tex: false, garmentGraphic: [id, side] });
    }
  }
  parts.push(...decals);
}

function garmentGraphicMaterial(spec) {
  const design = garmentGraphic(state, ...spec.garmentGraphic);
  const key = ['garment', design.design, design.text, design.color, design.outline].join('|');
  if (matCache.has(key)) return matCache.get(key);
  let texture = texCache.get(key);
  if (!texture) {
    const source = gfxCanvasFor(state, design.design, design.text, design.color, design.outline);
    const canvas = document.createElement('canvas');
    canvas.width = source.width + 8;
    canvas.height = source.height + 8;
    canvas.getContext('2d').drawImage(source, 4, 4);
    texture = new THREE.CanvasTexture(canvas);
    texture.encoding = THREE.sRGBEncoding;
    texCache.set(key, texture);
  }
  const material = new THREE.MeshStandardMaterial({ map: texture, alphaTest: 0.5, roughness: 0.84, skinning: true, side: THREE.DoubleSide });
  matCache.set(key, material);
  return material;
}

function drawGfx(x, name, c1, c2, txt) {
  const poly = (pts, f, s, lw) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.closePath(); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = lw || 8; x.lineJoin = 'round'; x.stroke(); } };
  const circ = (cx, cy, r, f, s, lw) => { x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); if (f) { x.fillStyle = f; x.fill(); } if (s) { x.strokeStyle = s; x.lineWidth = lw || 8; x.stroke(); } };
  const shape = GEOMETRIC_GRAPHICS.find(([id]) => id === name);
  if (shape) {
    const [, , count, inset, ratio = 1] = shape;
    const points = Array.from({ length: count }, (_, i) => {
      const angle = -Math.PI / 2 + (name === 'square' ? Math.PI / 4 : 0) + i * 2 * Math.PI / count;
      const radius = i % 2 && inset && name !== 'ring' ? 108 * inset : 108;
      return [128 + Math.cos(angle) * radius, 128 + Math.sin(angle) * radius * ratio];
    });
    poly(points, c1, c2, 11);
    if (name === 'ring') { x.save(); x.globalCompositeOperation = 'destination-out'; circ(128, 128, 70, '#000'); x.restore(); }
    if (name === 'eye') circ(128, 128, 37, c2);
    if (name === 'moon') { x.save(); x.globalCompositeOperation = 'destination-out'; circ(172, 102, 82, '#000'); x.restore(); }
    if (name === 'pin') circ(128, 110, 30, c2);
    return;
  }
  if (name === 'star') { const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 54 : 120; p.push([128 + r * Math.cos(a), 132 + r * Math.sin(a)]); } poly(p, c1, c2, 10); }
  else if (name === 'skull') { circ(128, 108, 82, c1, c2, 8); x.fillStyle = c1; x.fillRect(86, 150, 84, 70); x.strokeStyle = c2; x.lineWidth = 8; x.strokeRect(86, 150, 84, 70); circ(98, 108, 22, c2); circ(158, 108, 22, c2); poly([[128, 128], [116, 150], [140, 150]], c2); x.strokeStyle = c2; x.lineWidth = 6; for (const dx of [102, 118, 138, 154]) { x.beginPath(); x.moveTo(dx, 176); x.lineTo(dx, 220); x.stroke(); } }
  else if (name === 'flame') { x.fillStyle = c1; x.beginPath(); x.moveTo(128, 12); x.bezierCurveTo(200, 80, 236, 140, 196, 210); x.bezierCurveTo(176, 244, 80, 244, 60, 210); x.bezierCurveTo(24, 150, 74, 110, 96, 60); x.bezierCurveTo(108, 90, 112, 100, 128, 12); x.fill(); x.strokeStyle = c2; x.lineWidth = 8; x.stroke(); x.fillStyle = c2; x.beginPath(); x.moveTo(130, 100); x.bezierCurveTo(176, 150, 180, 190, 150, 214); x.bezierCurveTo(120, 230, 84, 210, 92, 180); x.bezierCurveTo(100, 150, 120, 140, 130, 100); x.fill(); }
  else if (name === 'bolt') poly([[150, 8], [56, 140], [116, 140], [90, 248], [200, 104], [138, 104]], c1, c2, 10);
  else if (name === 'wings') { for (const s of [1, -1]) for (let i = 0; i < 5; i++) { const y0 = 70 + i * 26, L = 118 - i * 12; poly([[128 + s * 20, y0], [128 + s * (20 + L), y0 - 36 + i * 8], [128 + s * (20 + L - 18), y0 + 6], [128 + s * 20, y0 + 28]], i % 2 ? c2 : c1, c1, 3); } circ(128, 120, 26, c2, c1, 8); }
  else if (name === 'crest') { x.fillStyle = c2; x.beginPath(); x.moveTo(24, 20); x.lineTo(232, 20); x.lineTo(232, 130); x.quadraticCurveTo(232, 214, 128, 250); x.quadraticCurveTo(24, 214, 24, 130); x.closePath(); x.fill(); x.strokeStyle = c1; x.lineWidth = 14; x.stroke(); const p = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 26 : 62; p.push([128 + r * Math.cos(a), 112 + r * Math.sin(a)]); } poly(p, c1); x.fillStyle = c1; x.fillRect(60, 172, 136, 12); }
  else if (name === 'heart') { x.fillStyle = c1; x.beginPath(); x.moveTo(128, 232); x.bezierCurveTo(10, 140, 30, 30, 100, 40); x.bezierCurveTo(118, 44, 126, 60, 128, 72); x.bezierCurveTo(130, 60, 138, 44, 156, 40); x.bezierCurveTo(226, 30, 246, 140, 128, 232); x.fill(); x.strokeStyle = c2; x.lineWidth = 10; x.stroke(); }
  else if (name === 'target') { circ(128, 128, 118, c1); circ(128, 128, 90, c2); circ(128, 128, 62, c1); circ(128, 128, 34, c2); circ(128, 128, 12, c1); }
  else if (name === 'cross') { for (let q = 0; q < 4; q++) { x.save(); x.translate(128, 128); x.rotate(q * Math.PI / 2); poly([[-14, -20], [-48, -118], [0, -96], [48, -118], [14, -20]], c1, c2, 6); x.restore(); } circ(128, 128, 22, c2, c1, 6); }
  else if (name === 'paw') { circ(128, 168, 56, c1, c2, 6); for (const [px, py, r] of [[58, 112, 26], [100, 64, 28], [156, 64, 28], [198, 112, 26]]) circ(px, py, r, c1, c2, 6); }
  else if (name === 'chevrons') { for (let i = 0; i < 3; i++) { x.fillStyle = i % 2 ? c2 : c1; x.beginPath(); const y = 40 + i * 62; x.moveTo(16, y); x.lineTo(128, y + 56); x.lineTo(240, y); x.lineTo(240, y + 34); x.lineTo(128, y + 90); x.lineTo(16, y + 34); x.closePath(); x.fill(); } }
  else if (name === 'sun') { for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; poly([[128 + 60 * Math.cos(a - 0.14), 128 + 60 * Math.sin(a - 0.14)], [128 + 122 * Math.cos(a), 128 + 122 * Math.sin(a)], [128 + 60 * Math.cos(a + 0.14), 128 + 60 * Math.sin(a + 0.14)]], c1); } circ(128, 128, 58, c1, c2, 10); circ(128, 128, 28, c2); }
  else if (name === 'badge') { circ(128, 128, 120, c1); circ(128, 128, 100, c2); x.fillStyle = c1; x.font = 'bold 74px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((txt || 'FD').toUpperCase().slice(0, 3), 128, 134); }
}
function gfxCanvasFor(S, src, txt, c1, c2) {
  const c = document.createElement('canvas'), x = c.getContext('2d');
  if (src === 'text' || src === 'number') { c.width = 512; c.height = src === 'number' ? 400 : 192; const t = (txt || (src === 'number' ? '07' : 'CREW')).toUpperCase().slice(0, src === 'number' ? 3 : 10); let fs = src === 'number' ? 340 : 150; x.font = 'bold ' + fs + 'px Arial Black, Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; while (x.measureText(t).width > 470 && fs > 30) { fs -= 6; x.font = 'bold ' + fs + 'px Arial Black, Arial, Helvetica, sans-serif'; } x.strokeStyle = c2; x.lineWidth = fs * 0.14; x.strokeText(t, 256, c.height / 2 + 6); x.fillStyle = c1; x.fillText(t, 256, c.height / 2 + 6); }
  else if (src === 'racing') { c.width = 512; c.height = 160; x.fillStyle = c1; x.fillRect(0, 10, 512, 52); x.fillStyle = c2; x.fillRect(0, 70, 512, 20); x.fillStyle = c1; x.fillRect(0, 98, 512, 52); }
  else { c.width = 256; c.height = 256; drawGfx(x, src, c1, c2, txt); }
  return c;
}
/* patch images: generated name tape and shield emblem, or the uploaded image */
function patchCanvas(S, slot = 'patch') {
  const gfx = slot === 'gfx', src = gfx ? S.gfxSrc : S.patchSrc; if (!src || src === 'none') return null;
  if (src === 'custom') return CUSTOM[slot] || null;
  if (gfx) { const c1 = S.gfxColor || '#ffd23f', c2 = S.gfxColor2 || '#17141c', key = ['gfxcv', src, S.gfxText || '', c1, c2].join('|'); let g = texCache.get(key); if (!g) { g = gfxCanvasFor(S, src, S.gfxText, c1, c2); texCache.set(key, g); } return g; }
  const key = 'patchcv|' + src + '|' + (S.patchText || ''); let c = texCache.get(key); if (c) return c;
  c = document.createElement('canvas'); const x = c.getContext('2d');
  if (src === 'nametape' || src === 'reflective' || src === 'embroidered') {
    c.width = 512; c.height = 128; x.fillStyle = src === 'reflective' ? '#c8d4db' : '#2b3022'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#161a10'; x.lineWidth = 6; x.strokeRect(3, 3, 506, 122);
    if (src === 'embroidered') {
      x.strokeStyle = '#beaa76'; x.setLineDash([5, 6]); x.strokeRect(10, 10, 492, 108); x.setLineDash([]);
    }
    x.fillStyle = src === 'reflective' ? '#19232c' : '#e8e4cf'; x.font = 'bold 76px Arial, Helvetica, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText((S.patchText || (src === 'embroidered' ? 'TEAM' : 'NAME')).toUpperCase().slice(0, 12), 256, 68);
  } else {
    c.width = 256; c.height = 300; x.fillStyle = '#12151a'; x.beginPath(); x.moveTo(8, 8); x.lineTo(248, 8); x.lineTo(248, 160); x.quadraticCurveTo(248, 250, 128, 292); x.quadraticCurveTo(8, 250, 8, 160); x.closePath(); x.fill();
    x.strokeStyle = '#d9b43a'; x.lineWidth = 10; x.stroke(); x.fillStyle = '#d9382b'; x.beginPath(); x.moveTo(128, 40); x.bezierCurveTo(190, 110, 200, 160, 160, 215); x.bezierCurveTo(170, 170, 140, 150, 128, 120); x.bezierCurveTo(116, 160, 90, 170, 96, 215); x.bezierCurveTo(56, 170, 76, 110, 128, 40); x.fill();
    x.fillStyle = '#f2c230'; x.beginPath(); x.moveTo(128, 120); x.bezierCurveTo(160, 160, 150, 190, 128, 210); x.bezierCurveTo(106, 190, 98, 160, 128, 120); x.fill();
  }
  texCache.set(key, c); return c;
}
function patchTex(S, slot = 'patch') {
  const cv = patchCanvas(S, slot); if (!cv) return null; const key = 'patchtex|' + slot + '|' + (cv._id = cv._id || Math.random()); let t = texCache.get(key); if (t) return t;
  t = new THREE.CanvasTexture(cv); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; texCache.set(key, t); return t;
}
function pickImage(cb) {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
  inp.onchange = () => { const f = inp.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'), m = Math.min(1, 1024 / Math.max(im.width, im.height)); c.width = Math.round(im.width * m); c.height = Math.round(im.height * m); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); cb(c); }; im.src = r.result; }; r.readAsDataURL(f); };
  inp.click();
}

function applyClothTex(m, spec, pat, c2, fab) {
  m.vertexColors = true;
  const base = spec.ck ? state[spec.ck] : spec.c, F = FABRICS[fab];
  if (pat === 'custom') { const t = customTex(spec.pk); if (t) { m.map = t; const s = spec.sh || 1; m.color.setRGB(s, s, s); } }
  else if (pat) { m.map = bakePatternTex(pat, base, c2); const s = spec.sh || 1; m.color.setRGB(s, s, s); }
  if (F) { m.normalMap = bakeFabricNormal(fab); if (m.normalScale) m.normalScale.set(1, 1); if (m.roughness !== undefined) m.roughness = F.r; if (m.metalness !== undefined) m.metalness = 0; }
}

/* ================= game-ready fur and hair edges: random-coverage alpha texture + per-vertex density in COLOR_0 alpha =================
   keep a pixel when  vertexAlpha * textureAlpha >= 0.1,  with textureAlpha uniform in [0.1, 1) and vertexAlpha = 0.1 / (0.1 + 0.9 * (1 - density)),
   so the covered fraction equals the density. Works the same in the viewer and in an exported GLB (alphaMode MASK). */
const densA = d => { d = Math.max(0, Math.min(1, d)); return 0.1 / (0.1 + 0.9 * (1 - d)); };
let _furNoise = null, _capNoise = null, _poreN = null;
function noiseCanvas(seed, shade) {
  const w = 256, cv = document.createElement('canvas'); cv.width = cv.height = w; const cx = cv.getContext('2d'), id = cx.createImageData(w, w), r = mhRng(seed);
  let base = null; if (shade) { const sc = document.createElement('canvas'); sc.width = sc.height = w; sc.getContext('2d').drawImage(shade, 0, 0, w, w); base = sc.getContext('2d').getImageData(0, 0, w, w).data; }
  for (let i = 0; i < w * w; i++) { const g = base ? base[i * 4] : 170 + r() * 85 | 0; id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = g; id.data[i * 4 + 3] = Math.round((0.1 + 0.9 * r()) * 255); }
  cx.putImageData(id, 0, 0); return cv;
}
function noiseTex(cv) { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.encoding = THREE.sRGBEncoding; return t; }
function furNoiseTex() { return _furNoise || (_furNoise = noiseTex(noiseCanvas(21))); }
function capNoiseTex() { return _capNoise || (_capNoise = noiseTex(noiseCanvas(22, capTex().image))); }
/* split a skinned geometry so every triangle gets its own planar UV (dominant axis), for seam-free tiled textures */
function splitProject(g, scale, off) {
  const ix = g.index ? g.index.array : null, nT = (ix ? ix.length : g.attributes.position.count) / 3, A = g.attributes, ci = A.color ? A.color.itemSize : 0;
  const O = { position: new Float32Array(nT * 9), normal: new Float32Array(nT * 9), skinIndex: new Uint16Array(nT * 12), skinWeight: new Float32Array(nT * 12), uv: new Float32Array(nT * 6) };
  if (ci) O.color = new Float32Array(nT * 3 * ci);
  const MA = A.position && g.morphAttributes.position ? g.morphAttributes.position : null, MO = MA ? MA.map(() => new Float32Array(nT * 9)) : null;
  const pa = A.position.array, na = A.normal.array, sia = A.skinIndex.array, swa = A.skinWeight.array, ca = ci ? A.color.array : null;
  for (let t = 0; t < nT; t++) {
    const a = ix ? ix[t * 3] : t * 3, b = ix ? ix[t * 3 + 1] : t * 3 + 1, c = ix ? ix[t * 3 + 2] : t * 3 + 2;
    const ux = pa[b * 3] - pa[a * 3], uy = pa[b * 3 + 1] - pa[a * 3 + 1], uz = pa[b * 3 + 2] - pa[a * 3 + 2], vx = pa[c * 3] - pa[a * 3], vy = pa[c * 3 + 1] - pa[a * 3 + 1], vz = pa[c * 3 + 2] - pa[a * 3 + 2];
    const fx = Math.abs(uy * vz - uz * vy), fy = Math.abs(uz * vx - ux * vz), fz = Math.abs(ux * vy - uy * vx), ax = fx > fy && fx > fz ? 0 : (fy > fz ? 1 : 2);
    [a, b, c].forEach((v, e) => { const o = t * 3 + e; for (let q = 0; q < 3; q++) { O.position[o * 3 + q] = pa[v * 3 + q]; O.normal[o * 3 + q] = na[v * 3 + q]; } for (let q = 0; q < 4; q++) { O.skinIndex[o * 4 + q] = sia[v * 4 + q]; O.skinWeight[o * 4 + q] = swa[v * 4 + q]; }
      if (ci) for (let q = 0; q < ci; q++) O.color[o * ci + q] = ca[v * ci + q];
      if (MA) for (let m = 0; m < MA.length; m++) for (let q = 0; q < 3; q++) MO[m][o * 3 + q] = MA[m].array[v * 3 + q];
      const x = pa[v * 3], y = pa[v * 3 + 1], z = pa[v * 3 + 2]; O.uv[o * 2] = (ax === 0 ? z : x) * scale + (off || 0); O.uv[o * 2 + 1] = (ax === 1 ? z : y) * scale + (off || 0) * 0.57; });
  }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(O.position, 3)); o.setAttribute('normal', new THREE.BufferAttribute(O.normal, 3)); o.setAttribute('uv', new THREE.BufferAttribute(O.uv, 2));
  o.setAttribute('skinIndex', new THREE.BufferAttribute(O.skinIndex, 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(O.skinWeight, 4)); if (ci) o.setAttribute('color', new THREE.BufferAttribute(O.color, ci));
  if (MA) { o.morphAttributes.position = MO.map((a, m) => { const at = new THREE.BufferAttribute(a, 3); at.name = MA[m].name; return at; }); o.morphTargetsRelative = true; }
  o.setIndex(Array.from({ length: nT * 3 }, (_, i) => i)); return o;
}
/* skin for export: pore normal map (tiled) + vertex-colour mottling and ruddiness */
function poreNormalTex() {
  if (_poreN) return _poreN;
  const cv = bakeRun(`float ht(vec2 uv){ return 0.6 * vnp(uv * 160.0, 160.0) + 0.4 * vnp(uv * 320.0 + 3.0, 320.0); }
    void main(){ float e = 1.0 / ${TEX_PX}.0; float dx = (ht(vUv + vec2(e, 0.0)) - ht(vUv - vec2(e, 0.0))) / (2.0 * e), dy = (ht(vUv + vec2(0.0, e)) - ht(vUv - vec2(0.0, e))) / (2.0 * e);
      vec3 n = normalize(vec3(-dx * 0.0022, -dy * 0.0022, 1.0)); gl_FragColor = vec4(n * 0.5 + 0.5, 1.0); }`, {});
  _poreN = new THREE.CanvasTexture(cv); _poreN.wrapS = _poreN.wrapT = THREE.RepeatWrapping; _poreN.anisotropy = 8; return _poreN;
}
function skinExportGeo(geo) {
  const g = geo.clone(), P = g.attributes.position.array, n = g.attributes.position.count, col = new Float32Array(n * 3);
  const h = (x, y, z) => { const t = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return t - Math.floor(t); };
  const vn = (x, y, z) => { const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const L = (a, b, t) => a + (b - a) * t; return L(L(L(h(ix, iy, iz), h(ix + 1, iy, iz), fx), L(h(ix, iy + 1, iz), h(ix + 1, iy + 1, iz), fx), fy), L(L(h(ix, iy, iz + 1), h(ix + 1, iy, iz + 1), fx), L(h(ix, iy + 1, iz + 1), h(ix + 1, iy + 1, iz + 1), fx), fy), fz); };
  const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rud = state.skinRuddy === undefined ? 0.3 : state.skinRuddy;
  const tint=g.getAttribute('color'), mo=g.getAttribute('aMouth');
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], m = vn(x * 26, y * 26, z * 26) * 0.6 + vn(x * 90, y * 90, z * 90) * 0.4, c = 1 + (m - 0.5) * 0.16, r = rud * ss(0.35, 0.8, m);
    const mm = mo ? mo.getX(i) : 0, mr = 1 - mm * 0.66, mg = 1 - mm * 0.87, mb = 1 - mm * 0.87;
    col[i * 3] = c * (1 + 0.10 * r) * (tint?.getX(i) ?? 1) * mr;
    col[i * 3 + 1] = c * (1 - 0.12 * r) * (tint?.getY(i) ?? 1) * mg;
    col[i * 3 + 2] = c * (1 - 0.14 * r) * (tint?.getZ(i) ?? 1) * mb;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return splitProject(g, 4, 0.31);
}
