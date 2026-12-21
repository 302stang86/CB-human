/* =====================================================================
   GAME PROFILES + CHARACTER LIBRARY
   Everything that differs from one game to the next lives here: the list of
   animations it needs, how clips and bones are named, and its characters.
   The body, wardrobe, pose and export code (builder.js, studio.js) is shared.
   Loaded before studio.js, so helpers such as $, clone and toast are only
   used inside functions that run after the page has started.
   ===================================================================== */
const STORE = 'character_studio.v1.';
const GAME_FORMAT = 'character-studio-game';
const DETAIL_LEVELS = [['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']];

const GENERAL_ACTIONS = {
  Idle: 'Idle', Walk: 'Walk', Run: 'Run', Jump: 'Jump', Crouch: 'Crouch idle', CrouchWalk: 'Crouch walk',
  Climb: 'Climb', Hit: 'Hit', Defeated: 'Defeated'
};
const FIELD_DAY_ACTIONS = {
  Idle: 'Idle', Walk: 'Walk', Run: 'Run', Crouch: 'Crouch idle', CrouchWalk: 'Crouch walk', Climb: 'Ladder climb',
  Fire: 'Fire', CrouchFire: 'Crouched fire', Reload: 'Reload', CrouchReload: 'Crouched reload', Hit: 'Tagged',
  CrouchHit: 'Tagged while crouched', Eliminated: 'Eliminated / respawning'
};
const LOOPING = ['Idle', 'Walk', 'Run', 'Crouch', 'CrouchWalk', 'Climb'];
/* Outer World NPCs: [name, role]. Looks are in OW_LOOKS (studio.js). Add new NPCs to both lists. */
const OW_ROSTER = [
  ['Rook', 'Scavenger'], ['Hollis', 'Older farmer'], ['Brenna', 'Builder'], ['Tobias', 'Water keeper'], ['Wren', 'Former medic'],
  ['Cade', 'Night lookout'], ['Mellissa', 'Glassblower'], ['Gideon Pell', 'Market vendor'], ['Tamsin Vale', 'Weapons clerk'],
  ['Ilya Brandt', 'Pawnbroker'], ['Bram Cutter', 'Drunk local'], ['Ressler', 'Patrol guard'], ['Dr. Ansel Wyeth', 'Verdant researcher'],
  ['Dustborn raider', 'Raider, Dustborn'], ['Redline raider', 'Raider, Redline'],
  ['Hale', 'Team lead'], ['Park', 'Technician'], ['Lena Voss', 'Field medic'], ['Dario Quinn', 'Systems engineer'], ['Mae Okafor', 'Geologist'],
  ['Crew member', 'Unmarked ship crew'], ['Stranger', 'Perihelion stranger']
];
const FIELD_DAY_ROSTER = ['Army fatigues', 'Ninja', 'Clown', 'Firefighter', 'Police officer', 'Bunny cosplay', 'Robot', 'Emo',
  'Patchwork Jester', 'Trail Scout', 'Wraprunner', 'Revenant', 'Armored Sentinel'];

/* Outer World: Second Earth. The first nine actions are the originals; the rest play ready-made library clips
   (see OW_MOTION_MAP) so the game has talk, sit, interact, pick-up, melee, fists, aim, shoot and reload. */
const OW_ACTIONS = {
  ...GENERAL_ACTIONS,
  Talk: 'Talk', Interact: 'Interact', PickUp: 'Pick up', SitDown: 'Sit down', SitIdle: 'Sitting', StandUp: 'Stand up',
  Roll: 'Roll', Push: 'Push', FistsUp: 'Fists up', Jab: 'Jab', Cross: 'Cross punch', MeleeReady: 'Melee ready', MeleeSwing: 'Melee swing',
  AimIdle: 'Aim hold', Shoot: 'Shoot', Reload: 'Reload', HitHead: 'Hit head', Fall: 'Fall down'
};
const OW_MOTION_MAP = {
  Talk: 'Idle_Talking_Loop', Interact: 'Interact', PickUp: 'PickUp_Table', SitDown: 'Sitting_Enter', SitIdle: 'Sitting_Idle_Loop',
  StandUp: 'Sitting_Exit', Roll: 'Roll', Push: 'Push_Loop', FistsUp: 'Punch_Enter', Jab: 'Punch_Jab', Cross: 'Punch_Cross',
  MeleeReady: 'Sword_Idle', MeleeSwing: 'Sword_Attack', AimIdle: 'Pistol_Idle_Loop', Shoot: 'Pistol_Shoot', Reload: 'Pistol_Reload',
  HitHead: 'Hit_Head', Fall: 'Death01'
};
const OW_LOOPS = ['Talk', 'SitIdle', 'Push', 'MeleeReady', 'AimIdle'];

function builtInGames() {
  return [
    { id: 'general', name: 'My Game', clipPrefix: '', boneNames: 'studio', detail: 2, actions: { ...GENERAL_ACTIONS }, loops: LOOPING.slice(),
      characters: [{ id: 'c1', name: 'Character 1' }] },
    /* Field Day checks these names when it loads a character, so its clip and bone settings are locked. */
    { id: 'outerworld', name: 'Outer World: Second Earth', clipPrefix: '', boneNames: 'studio', detail: 2, actions: { ...OW_ACTIONS }, loops: LOOPING.concat(OW_LOOPS),
      motionMap: { ...OW_MOTION_MAP }, characters: OW_ROSTER.map(([name], i) => ({ id: 'ow' + i, name })) },
    { id: 'fieldday', name: 'Field Day', locked: true, clipPrefix: 'FDFD_', boneNames: 'studio', detail: 2, actions: { ...FIELD_DAY_ACTIONS }, loops: LOOPING.slice(),
      characters: FIELD_DAY_ROSTER.map((name, slot) => ({ id: 'slot' + slot, name, slot })) }
  ];
}

/* ---------------- storage ---------------- */
function readStore(key) { try { return JSON.parse(localStorage.getItem(STORE + key) || 'null'); } catch (e) { return null; } }
function writeStore(key, value) { localStorage.setItem(STORE + key, JSON.stringify(value)); }
/* Browser storage is small, so poses are kept there as plain number lists instead of named bones. */
const r2 = v => Math.round(v * 100) / 100;
function writeDesign(id, d, game = GAME) {
  const clips = Array.isArray(d.clips) ? d.clips.map(c => ({ ...c, keys: c.keys.map(k => ({ ...k, root: k.root.map(v => Math.round(v * 1e5) / 1e5), pose: BONES.flatMap(b => (k.pose[b.n] || [0, 0, 0]).map(r2)) })) })) : d.clips;
  writeStore(designKey(id, game), { ...d, clips });
}
function readDesign(id, game = GAME) {
  const d = readStore(designKey(id, game));
  if (!d?.state?.pose) return null;
  for (const c of d.clips || []) for (const k of c.keys) if (Array.isArray(k.pose)) { const p = k.pose; k.pose = Object.fromEntries(BONES.map((b, i) => [b.n, p.slice(i * 3, i * 3 + 3)])); }
  return d;
}
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cleanText = (value, fallback, max = 40) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, max) || fallback;
const cleanAction = value => String(value ?? '').replace(/[^\w -]/g, '').trim().slice(0, 40);

/* Game files can come from anywhere, so rebuild each profile from known fields only. */
function cleanGame(g) {
  const actions = {};
  for (const [key, label] of Object.entries(g?.actions || {}).slice(0, 80)) {
    const k = cleanAction(key);
    if (k && !['__proto__', 'constructor', 'prototype'].includes(k)) actions[k] = cleanText(label, k);
  }
  if (!Object.keys(actions).length) Object.assign(actions, GENERAL_ACTIONS);
  const ids = new Set(), characters = [];
  for (const c of (Array.isArray(g?.characters) ? g.characters : []).slice(0, 200)) {
    let id = String(c?.id ?? '').replace(/[^\w-]/g, '').slice(0, 40);
    if (!id || ids.has(id)) continue;
    ids.add(id);
    const item = { id, name: cleanText(c.name, 'Character') };
    if (Number.isInteger(c.slot)) item.slot = c.slot;
    characters.push(item);
  }
  if (!characters.length) characters.push({ id: newId(), name: 'Character 1' });
  return {
    id: String(g?.id ?? '').replace(/[^\w-]/g, '').slice(0, 40) || newId(),
    name: cleanText(g?.name, 'Game'), locked: g?.id === 'fieldday' && g?.locked === true,
    clipPrefix: String(g?.clipPrefix ?? '').replace(/[^\w-]/g, '').slice(0, 20),
    boneNames: BONE_NAMES[g?.boneNames] ? g.boneNames : 'studio',
    detail: [0, 1, 2, 3].includes(g?.detail) ? g.detail : 2,
    motionMap: g?.id === 'outerworld' ? { ...OW_MOTION_MAP } : undefined,
    actions, loops: (Array.isArray(g?.loops) ? g.loops : []).filter(a => actions[a]),
    characters, active: characters.some(c => c.id === g?.active) ? g.active : characters[0].id
  };
}

/* ---------------- bone names for other engines ---------------- */
const SIDED = name => /^(.*)_([LR])$/.exec(name);
const BONE_NAMES = {
  studio: { label: 'Character Studio', name: n => n },
  godot: {
    label: 'Godot humanoid', name: n => {
      const m = SIDED(n); if (!m) return n;
      const side = m[2] === 'L' ? 'Left' : 'Right', f = /^(Thumb|Index|Middle|Ring|Pinky)_(\d)$/.exec(m[1]);
      if (f) return side + f[1].replace('Pinky', 'Little') + (f[1] === 'Thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'])[f[2] - 1];
      return side + { Clavicle: 'Shoulder', UpperArm: 'UpperArm', ForeArm: 'LowerArm', Hand: 'Hand', Thigh: 'UpperLeg', Shin: 'LowerLeg', Foot: 'Foot' }[m[1]];
    }
  },
  unreal: {
    label: 'Unreal mannequin', name: n => {
      const m = SIDED(n); if (!m) return { Hips: 'pelvis', Spine: 'spine_01', Chest: 'spine_03', Neck: 'neck_01', Head: 'head' }[n] || n;
      const side = m[2].toLowerCase(), f = /^(Thumb|Index|Middle|Ring|Pinky)_(\d)$/.exec(m[1]);
      if (f) return f[1].toLowerCase() + '_0' + f[2] + '_' + side;
      return { Clavicle: 'clavicle', UpperArm: 'upperarm', ForeArm: 'lowerarm', Hand: 'hand', Thigh: 'thigh', Shin: 'calf', Foot: 'foot' }[m[1]] + '_' + side;
    }
  },
  mixamo: {
    label: 'Mixamo / Unity', name: n => {
      const m = SIDED(n); if (!m) return 'mixamorig' + ({ Chest: 'Spine2' }[n] || n);
      const side = 'mixamorig' + (m[2] === 'L' ? 'Left' : 'Right'), f = /^(Thumb|Index|Middle|Ring|Pinky)_(\d)$/.exec(m[1]);
      if (f) return side + 'Hand' + f[1] + f[2];
      return side + { Clavicle: 'Shoulder', UpperArm: 'Arm', ForeArm: 'ForeArm', Hand: 'Hand', Thigh: 'UpLeg', Shin: 'Leg', Foot: 'Foot' }[m[1]];
    }
  }
};
const exportBoneName = name => name.startsWith('Hair_') ? name : BONE_NAMES[GAME.boneNames].name(name);

/* ---------------- current game and character ---------------- */
let GAMES = (readStore('games') || []).map(cleanGame);
for (const game of builtInGames()) if (!GAMES.some(g => g.id === game.id)) GAMES.push(cleanGame(game));
const GAME = GAMES.find(g => g.id === readStore('activeGame')) || GAMES[0];
const character = () => GAME.characters.find(c => c.id === GAME.active) || GAME.characters[0];
const designKey = (id, game = GAME) => 'design.' + game.id + '.' + id;

function saveGames() {
  try { writeStore('games', GAMES); return true; } catch (e) { toast('Browser storage is full. Use Files, then Save game file.'); return false; }
}
function switchGame(id) { save(); saveGames(); writeStore('activeGame', id); location.reload(); }

/* ---------------- designs ---------------- */
/* Uploaded logos and patterns, kept with the character they belong to. */
let imageData = {};
function restoreImages(images) {
  imageData = {};
  for (const slot in CUSTOM) delete CUSTOM[slot];
  for (const slot of ['topPattern', 'bottomPattern', 'armorPattern', 'patch', 'gfx']) {
    const url = images?.[slot];
    if (typeof url !== 'string' || !/^data:image\/(png|jpeg|webp);base64,/.test(url)) continue;
    const mine = imageData, img = new Image();
    mine[slot] = url;
    img.onload = () => {
      if (mine !== imageData || mine[slot] !== url) return;
      const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
      cv.getContext('2d').drawImage(img, 0, 0); CUSTOM[slot] = cv; queueRebuild(false);
    };
    img.src = url;
  }
}
function designJSON() { return { v: 1, name: character().name, state, render: RS, clips, images: imageData }; }
function save() {
  try { writeDesign(character().id, designJSON()); }
  catch (e) { toast('Could not autosave. Use Files, then Save character file.'); }
}
function loadDesign(d) {
  state = Object.assign(newState(), d.state); fixGunState(state, d.state); state.pose = ensurePose(state.pose); Object.assign(RS, d.render || {}); fixRender();
  restoreClipSetup(d); restoreImages(d.images); ci = startingIdleClip(); selKey = -1; T = 0;
  while (atts.length) removeAtt(atts[0].id);
  setLighting(); setPlatform(); setBackground(); setEnv(); camera.fov = RS.fov; camera.updateProjectionMatrix();
  fillClipSel(); drawTrack(); rebuild(false); seek(0); renderTab();
}
function defaultDesign(c) {
  const keep = state;
  state = newState(); startingBody();
  if (GAME.id === 'fieldday') Object.assign(state, ROSTER_LOOKS[c.name] || (c.name === 'Bunny cosplay' ? { figure: .1, top: 'crop', bottom: 'shorts', headgear: 'bunny', topColor: '#6e4560', bottomColor: '#594052', shoes: 'boots' } : {}));
  else if (GAME.id === 'outerworld' && OW_LOOKS[c.name]) Object.assign(state, OUTFITS.Casual, { shoeColor: '#3a2f22', soleColor: '#17141c', laceColor: '#2a2018' }, OW_LOOKS[c.name]);
  else Object.assign(state, OUTFITS.Casual);
  const made = state; state = keep;
  return { state: made };
}
const storedDesign = c => readDesign(c.id);
function openCharacter(id) {
  GAME.active = id; saveGames();
  const c = character();
  loadDesign(storedDesign(c) || defaultDesign(c));
  save(); fillLibrary();
}
function uniqueName(name) {
  const used = new Set(GAME.characters.map(c => c.name)); let out = name, i = 2;
  while (used.has(out)) out = name + ' ' + i++;
  return out;
}
function addCharacter(name, design) {
  save();
  const c = { id: newId(), name: uniqueName(cleanText(name, 'Character')) };
  GAME.characters.push(c);
  if (design) writeDesign(c.id, design);
  openCharacter(c.id);
  return c;
}
function characterFileName(ending) { return (character().name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'character') + ending; }

/* ---------------- top of the side panel ---------------- */
function fillLibrary() {
  $('gameSel').replaceChildren(...GAMES.map(g => new Option(g.name, g.id)), new Option('+ New game…', '+new'));
  $('gameSel').value = GAME.id;
  $('charSel').replaceChildren(...GAME.characters.map(c => new Option(c.name, c.id)));
  $('charSel').value = character().id;
  for (const id of ['newChar', 'dupChar', 'renChar', 'delChar']) $(id).hidden = GAME.locked;
  $('delChar').disabled = GAME.characters.length < 2;
}
function createGame() {
  const name = prompt('Name of the new game:', '');
  if (!name || !name.trim()) { fillLibrary(); return; }
  const base = builtInGames()[0];
  const game = cleanGame({ ...base, id: newId(), name });
  GAMES.push(game); switchGame(game.id);
}
function installLibrary() {
  fillLibrary();
  $('gameSel').onchange = e => e.target.value === '+new' ? createGame() : switchGame(e.target.value);
  $('charSel').onchange = e => { save(); openCharacter(e.target.value); };
  $('newChar').onclick = () => { const n = prompt('Name of the new character:', uniqueName('Character ' + (GAME.characters.length + 1))); if (n && n.trim()) addCharacter(n); };
  $('dupChar').onclick = () => { addCharacter(character().name + ' copy', clone(designJSON())); toast('Copied. You are now editing ' + character().name); };
  $('renChar').onclick = () => { const n = prompt('New name:', character().name); if (n && n.trim()) { character().name = cleanText(n, character().name); saveGames(); save(); fillLibrary(); } };
  $('delChar').onclick = () => {
    const c = character();
    if (GAME.characters.length < 2 || !confirm('Delete ' + c.name + '? This cannot be undone.')) return;
    localStorage.removeItem(STORE + designKey(c.id));
    GAME.characters = GAME.characters.filter(x => x !== c);
    openCharacter(GAME.characters[0].id);
  };
}

/* ---------------- files ---------------- */
function saveCharacterFile() {
  download(new Blob([JSON.stringify(designJSON())], { type: 'application/json' }), characterFileName('.character.json'));
  toast('Saved ' + characterFileName('.character.json'));
}
function saveGameFile() {
  save();
  const designs = {};
  GAME.characters.forEach(c => { const d = storedDesign(c); if (d) designs[c.id] = d; });
  const name = (GAME.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game') + '.game.json';
  download(new Blob([JSON.stringify({ format: GAME_FORMAT, v: 1, game: GAME, designs })], { type: 'application/json' }), name);
  toast('Saved ' + name + ' with ' + Object.keys(designs).length + ' edited characters');
}
/* A game file becomes a new game. A character file (including backups from the Field Day editor) becomes a new character. */
function loadStudioFile(text, fileName) {
  const d = JSON.parse(text);
  if (d?.format === GAME_FORMAT) {
    const game = cleanGame(d.game);
    if (GAMES.some(g => g.id === game.id)) {
      game.id = newId();
      if (game.locked) { if (!confirm('Replace your Field Day characters with the ones in this file?')) return; game.id = 'fieldday'; GAMES = GAMES.filter(g => g.id !== 'fieldday'); }
      else if (GAMES.some(g => g.name === game.name)) game.name = cleanText(game.name.slice(0, 30) + ' (loaded)', 'Game');
    }
    for (const c of game.characters) { const one = d.designs?.[c.id]; if (one?.state?.pose) writeDesign(c.id, one, game); }
    save(); GAMES.push(game); writeStore('games', GAMES); writeStore('activeGame', game.id); location.reload();
    return;
  }
  if (!d?.state?.pose) throw new Error('Not a character file');
  const design = { v: 1, state: d.state, render: d.render, clips: d.clips, images: d.images };
  if (GAME.locked) {
    if (!confirm('Replace your edits for ' + character().name + ' with this file?')) return;
    loadDesign(design); save();
  } else addCharacter(d.name || fileName.replace(/(\.character|-backup)?\.json$/i, ''), design);
  toast('Loaded ' + character().name);
}

/* ---------------- Game tab ---------------- */
function editActionKey(from, to) {
  if (from === to) return;
  const swap = list => { if (Array.isArray(list)) list.forEach(c => { if (Array.isArray(c.actions)) c.actions = c.actions.map(a => a === from ? to : a); if (c.was === from) c.was = to; if (c.name === from) c.name = to; }); };
  GAME.actions = Object.fromEntries(Object.entries(GAME.actions).map(([k, v]) => k === from ? [to, to] : [k, v]));
  GAME.loops = GAME.loops.map(a => a === from ? to : a);
  swap(clips);
  GAME.characters.forEach(c => { if (c.id === GAME.active) return; const d = storedDesign(c); if (d) { swap(d.clips); writeDesign(c.id, d); } });
}
function tabGame(body) {
  const changed = () => { saveGames(); save(); };
  const field = (text, control) => { const l = mkEl('label', 'ctl'); const s = mkEl('span'); s.textContent = text; l.append(s, control); body.appendChild(l); return control; };
  const head = text => { const h = mkEl('div', 'h'); h.textContent = text; body.appendChild(h); };
  const note = text => { const n = mkEl('div', 'note'); n.textContent = text; body.appendChild(n); };
  const textBox = (value, set) => { const i = mkEl('input', 'txt'); i.type = 'text'; i.value = value; i.onchange = () => set(i); return i; };
  const pick = (options, value, set) => { const s = mkEl('select'); s.replaceChildren(...options.map(([v, t]) => new Option(t, v))); s.value = value; s.onchange = () => set(s.value); return s; };

  head('Game settings');
  if (GAME.locked) note('Field Day only accepts these clip and bone names, so they are locked. Exports from here load in Field Day.');
  const name = field('Game name', textBox(GAME.name, i => { GAME.name = i.value = cleanText(i.value, GAME.name); changed(); fillLibrary(); $('gameName').textContent = GAME.name; }));
  const bones = field('Bone names', pick(Object.entries(BONE_NAMES).map(([k, v]) => [k, v.label]), GAME.boneNames, v => { GAME.boneNames = v; changed(); }));
  const prefix = field('Text before each animation name (optional)', textBox(GAME.clipPrefix, i => { GAME.clipPrefix = i.value = i.value.replace(/[^\w-]/g, '').slice(0, 20); changed(); renderTab(); }));
  field('Model detail', pick(DETAIL_LEVELS, String(GAME.detail), v => { GAME.detail = Number(v); RS.quality = GAME.detail; changed(); queueRebuild(false); }));

  head('Animations this game needs');
  note('Every export includes one clip for each name here. Edit the movement on the timeline.');
  const list = mkEl('div', 'action-list');
  for (const key of Object.keys(GAME.actions)) {
    const row = mkEl('div', 'action-row');
    const box = textBox(key, i => {
      const k = cleanAction(i.value);
      if (!k || (k !== key && GAME.actions[k])) { i.value = key; toast(k ? 'That name is already used' : 'Enter a name'); return; }
      editActionKey(key, k); changed(); fillClipSel(); renderTab();
    });
    box.setAttribute('aria-label', 'Animation name');
    const loop = mkEl('label', 'loop'), ck = mkEl('input'); ck.type = 'checkbox'; ck.checked = GAME.loops.includes(key);
    ck.onchange = () => { GAME.loops = GAME.loops.filter(a => a !== key); if (ck.checked) GAME.loops.push(key); const c = assignedClip(key); if (c) c.loop = ck.checked; changed(); };
    loop.append(ck, ' Loop');
    const del = mkEl('button', 'chip-btn'); del.textContent = 'Remove'; del.setAttribute('aria-label', 'Remove ' + key);
    del.onclick = () => {
      if (Object.keys(GAME.actions).length < 2) { toast('Keep at least one animation'); return; }
      delete GAME.actions[key]; GAME.loops = GAME.loops.filter(a => a !== key);
      changed(); renderTab(); toast(key + ' is no longer required. Its clip stays on the timeline.');
    };
    box.disabled = ck.disabled = GAME.locked; del.hidden = GAME.locked;
    row.append(box, loop, del); list.appendChild(row);
  }
  body.appendChild(list);
  if (!GAME.locked) {
    const add = mkEl('button', 'btn'); add.textContent = 'Add animation';
    add.onclick = () => {
      const k = cleanAction(prompt('Animation name, as your game will call it:', '') || '');
      if (!k) return;
      if (GAME.actions[k] || k === '__proto__' || k === 'constructor') { toast('That name cannot be used'); return; }
      GAME.actions[k] = k; fillMissingClips(); changed(); fillClipSel(); renderTab();
    };
    body.appendChild(add);
  }
  name.disabled = bones.disabled = prefix.disabled = GAME.locked;

  if (!builtInGames().some(g => g.id === GAME.id)) {
    head('Remove');
    const del = mkEl('button', 'btn'); del.textContent = 'Delete this game';
    del.onclick = () => {
      if (!confirm('Delete ' + GAME.name + ' and its ' + GAME.characters.length + ' characters? This cannot be undone.')) return;
      GAME.characters.forEach(c => localStorage.removeItem(STORE + designKey(c.id)));
      GAMES = GAMES.filter(g => g !== GAME); writeStore('games', GAMES); writeStore('activeGame', GAMES[0].id); location.reload();
    };
    body.appendChild(del);
  }
}

/* ---------------- information stored inside each exported file ---------------- */
function exportTag() {
  if (GAME.id === 'fieldday') { const slot = character().slot; return { fdfdBot: { version: 1, slot, personality: slot, height: state.height, hairVertexColors: true }, ...gunTag() }; }
  const credits = [];
  if (state.pack === 'tactical') credits.push('Kit Bag by Polyfork (CC BY 4.0), adapted. https://polyfork.dev/asset/kit-bag-7d617f');
  if (state.pack === 'tank') credits.push('Scuba tank by Steren Giannini (CC BY), adapted. https://poly.pizza/m/4GhtCNARi8c');
  return { characterStudio: { version: 1, game: GAME.name, character: character().name, height: state.height, loops: GAME.loops.map(a => GAME.clipPrefix + a), ...(credits.length ? { credits } : {}) }, ...gunTag() };
}
