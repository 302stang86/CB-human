// Account button: sign in, then save this studio's work to your account or load it back.
// Nothing syncs by itself. Access is limited to the owner's account by the Firestore rules.
(() => { // keep these names out of the studio's global scope
const me = document.currentScript || document.querySelector('script[data-app]');
const APP = me.dataset.app, PREFIXES = me.dataset.prefixes.split(',');
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/firebase-';
const CHUNK = 900000;

const mine = () => Object.keys(localStorage).filter(k => PREFIXES.some(p => k.startsWith(p)));
const snapshot = () => Object.fromEntries(mine().map(k => [k, localStorage.getItem(k)]));
function replaceWith(data) {
  const before = snapshot();
  const write = (d) => { mine().forEach(k => localStorage.removeItem(k)); Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, v)); };
  try { write(data); } catch (e) { write(before); throw e; }
}

async function start() {
  const [{ initializeApp }, A, F] = await Promise.all([import(SDK + 'app.js'), import(SDK + 'auth.js'), import(SDK + 'firestore-lite.js')]);
  const app = initializeApp({
    apiKey: 'AIzaSyDXyVFyAkzF7CGvgW5Ao-wsR7Rv5l5t26g',
    authDomain: 'mitchell-games.firebaseapp.com',
    projectId: 'mitchell-games',
    appId: '1:376558343465:web:1a7c1e9addca96a9561338',
  });
  const auth = A.getAuth(app), db = F.getFirestore(app);
  const head = F.doc(db, 'studioSaves', APP);
  const piece = (v, i) => F.doc(db, 'studioSaves', APP, v, String(i));

  async function save() {
    const bytes = new TextEncoder().encode(JSON.stringify(snapshot()));
    const old = (await F.getDoc(head)).data();
    const version = 'v' + Date.now(), chunks = Math.ceil(bytes.length / CHUNK);
    for (let i = 0; i < chunks; i++) await F.setDoc(piece(version, i), { data: F.Bytes.fromUint8Array(bytes.subarray(i * CHUNK, (i + 1) * CHUNK)) });
    await F.setDoc(head, { version, chunks, saved: new Date().toISOString() }); // switched last, so a failed save keeps the old copy
    if (old) for (let i = 0; i < old.chunks; i++) await F.deleteDoc(piece(old.version, i)).catch(() => {});
    return 'Saved to your account.';
  }
  async function load() {
    const info = (await F.getDoc(head)).data();
    if (!info) return 'Nothing is saved to your account yet.';
    if (!confirm('Replace the work in this browser with the copy saved ' + new Date(info.saved).toLocaleString() + '?')) return '';
    const parts = [];
    for (let i = 0; i < info.chunks; i++) parts.push((await F.getDoc(piece(info.version, i))).data().data.toUint8Array());
    replaceWith(JSON.parse(await new Blob(parts).text()));
    location.reload();
    return 'Loaded.';
  }

  const box = document.createElement('details');
  box.id = 'accountMenu';
  box.style.cssText = 'position:relative';
  box.innerHTML = `<summary class="tb" style="list-style:none;cursor:pointer">Sign in</summary>
    <div style="position:absolute;right:0;top:calc(100% + 8px);width:230px;z-index:50;background:#1e2230;color:#fff;border:1px solid #555;border-radius:10px;padding:10px;font-size:13px;display:grid;gap:6px">
      <form style="display:grid;gap:6px">
        <input type="email" required autocomplete="username" placeholder="Email" style="padding:6px;border-radius:6px;color:#000;background:#fff">
        <input type="password" required autocomplete="current-password" placeholder="Password" style="padding:6px;border-radius:6px;color:#000;background:#fff">
        <button type="submit" class="tb">Sign in</button>
      </form>
      <div data-in style="display:none;gap:6px">
        <button type="button" class="tb" data-do="save">Save to account</button>
        <button type="button" class="tb" data-do="load">Load from account</button>
        <button type="button" class="tb" data-do="out">Sign out</button>
      </div>
      <div data-msg aria-live="polite"></div>
    </div>`;
  document.getElementById('toolbar').appendChild(box);
  const q = (s) => box.querySelector(s), form = q('form'), msg = q('[data-msg]');
  const [email, pass] = form.querySelectorAll('input');
  box.addEventListener('keydown', (e) => e.stopPropagation()); // typing must not trigger studio shortcuts

  A.onAuthStateChanged(auth, (user) => {
    q('summary').textContent = user ? 'Account' : 'Sign in';
    form.style.display = user ? 'none' : 'grid';
    q('[data-in]').style.display = user ? 'grid' : 'none';
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.textContent = 'Signing in...';
    try { await A.signInWithEmailAndPassword(auth, email.value.trim(), pass.value); form.reset(); msg.textContent = ''; }
    catch (err) { msg.textContent = err.code === 'auth/invalid-credential' ? 'Wrong email or password.' : 'Could not sign in. Try again.'; }
  });
  box.addEventListener('click', async (e) => {
    const what = e.target.dataset.do;
    if (!what) return;
    if (what === 'out') { await A.signOut(auth); msg.textContent = ''; return; }
    msg.textContent = 'Working...';
    try { msg.textContent = await (what === 'save' ? save() : load()); }
    catch (err) { console.warn(err); msg.textContent = 'That did not work. Your work in this browser is unchanged.'; }
  });
}
start().catch(e => console.warn('Sign-in not available', e));
})();
