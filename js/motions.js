/* =====================================================================
   MOTION LIBRARY: ready-made movement from Quaternius (CC0), stored in
   motion-data.js as editor keyframes. Distances are fractions of hip height,
   so each clip is scaled to the character it is added to.
   ===================================================================== */
const MOTIONS = MOTION_DATA;
const NEW_MOVEMENT = { Walk: 'Walk_Loop', Run: 'Jog_Fwd_Loop', Crouch: 'Crouch_Idle_Loop', CrouchWalk: 'Crouch_Fwd_Loop' };

function motionClip(id) {
  const m = MOTIONS[id]; let hip; try { hip = lastRes ? lastRes.J[0].y : 0.53 * state.height; } catch (e) { hip = 0.53 * state.height; }
  return {
    name: m.label, dur: m.dur, loop: m.loop, motion: id,
    keys: m.keys.map(([t, root, deg]) => ({
      t, ease: 'linear', root: root.map(v => v * hip),
      pose: Object.fromEntries(BONES.map((b, i) => [b.n, deg.slice(i * 3, i * 3 + 3)]))
    }))
  };
}
function fillPresets(select) {
  const groups = { 'Original': ANIMS.map(n => [n, n]) };
  for (const [id, m] of Object.entries(MOTIONS)) (groups[m.group] = groups[m.group] || []).push([id, m.label]);
  select.replaceChildren(...Object.entries(groups).map(([label, list]) => {
    const g = document.createElement('optgroup'); g.label = label; g.append(...list.map(([v, l]) => new Option(l, v))); return g;
  }));
}

/* ---- which clip the game uses for each action ---- */
const clipUses = c => (c.actions || []).filter(a => GAME.actions[a]);
function clipLabel(c) {
  const uses = clipUses(c).map(a => GAME.actions[a]).filter(l => l !== c.name);
  return c.name + (uses.length ? ' (used for ' + uses.join(', ') + ')' : c.spare ? ' (not exported)' : '');
}
/* use: an action name, '' for an extra exported clip, or '-' to keep it without exporting it */
function useClip(clip, use) {
  clip.actions = []; delete clip.spare;
  if (use === '-') clip.spare = true;
  else if (use) {
    for (const old of clips) if (old !== clip && old.actions?.includes(use)) {
      old.actions = old.actions.filter(a => a !== use); old.was = use;
      if (!clipUses(old).length) old.spare = true;
    }
    clip.actions = [use];
  }
  fillMissingClips();
}
function fillUseSel() {
  const c = curClip(), s = $('useSel');
  s.replaceChildren(new Option('Extra clip', ''), new Option('Nothing (not exported)', '-'), ...Object.entries(GAME.actions).map(([k, l]) => new Option(l, k)));
  s.value = clipUses(c)[0] || (c.spare ? '-' : '');
}

/* ---- one click to compare the two sets on this character ---- */
function setMovement(fresh) {
  const playingAction = clipUses(curClip())[0];
  for (const [action, id] of Object.entries(NEW_MOVEMENT)) {
    if (!GAME.actions[action] || !!assignedClip(action)?.motion === fresh) continue;
    let c = clips.find(x => x.was === action && !!x.motion === fresh);
    if (!c) { c = fresh ? motionClip(id) : starterClip(action); clips.push(c); }
    useClip(c, action);
  }
  const show = NEW_MOVEMENT[playingAction] ? playingAction : Object.keys(NEW_MOVEMENT).find(a => GAME.actions[a]);
  previewClip(show); renderTab();
}
function movementStyle(body) {
  const have = Object.keys(NEW_MOVEMENT).filter(a => GAME.actions[a]);
  if (!have.length) return;
  body.appendChild(makeCtl(H_('Movement style')));
  const on = have.every(a => assignedClip(a)?.motion) ? 'new' : have.some(a => assignedClip(a)?.motion) ? 'mixed' : 'original';
  const row = mkEl('div', 'chips');
  [['original', 'Original'], ['new', 'New']].forEach(([k, l]) => { const b = mkEl('button', 'chip-btn' + (k === on ? ' on' : ''), l); b.onclick = () => setMovement(k === 'new'); row.appendChild(b); });
  body.appendChild(row);
  const note = mkEl('div', 'note'); note.textContent = 'Changes ' + have.map(a => GAME.actions[a].toLowerCase()).join(', ') + ' for this character. Your edits to both sets are kept. Find more moves under Clip settings on the timeline.';
  body.appendChild(note);
}