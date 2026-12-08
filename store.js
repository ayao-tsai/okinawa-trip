// 資料層：有 Firebase 設定就用 Firestore 即時同步，否則用本機 localStorage（示範模式）
import { FIREBASE_CONFIG } from './config.js?v=7';

export const COLLS = ['places', 'stops', 'stays', 'checklist', 'days'];
const FB = 'https://www.gstatic.com/firebasejs/10.12.4/';

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// ---------- 本機示範模式 ----------
function localBackend(code) {
  const key = c => `okn:${code}:${c}`;
  const listeners = {};
  const read = c => { try { return JSON.parse(localStorage.getItem(key(c)) || '{}'); } catch { return {}; } };
  const write = (c, obj) => { try { localStorage.setItem(key(c), JSON.stringify(obj)); } catch {} emit(c); };
  const emit = c => (listeners[c] || []).forEach(fn => fn(toList(read(c))));
  const toList = obj => Object.entries(obj).map(([id, v]) => ({ id, ...v }));
  window.addEventListener('storage', e => { COLLS.forEach(c => { if (e.key === key(c)) emit(c); }); });
  return {
    mode: 'local',
    async ready() {},
    subscribe(c, fn) { (listeners[c] ||= []).push(fn); fn(toList(read(c))); },
    async add(c, data) { const o = read(c); const id = uid(); o[id] = data; write(c, o); return id; },
    async set(c, id, data) { const o = read(c); o[id] = { ...(o[id] || {}), ...data }; write(c, o); },
    async update(c, id, patch) {
      const o = read(c); if (!o[id]) return;
      for (const [k, v] of Object.entries(patch)) {
        if (k.includes('.')) { const [a, b] = k.split('.'); o[id][a] = { ...(o[id][a] || {}) }; if (v === null) delete o[id][a][b]; else o[id][a][b] = v; }
        else o[id][k] = v;
      }
      write(c, o);
    },
    async remove(c, id) { const o = read(c); delete o[id]; write(c, o); },
    async batchUpdate(c, items) { const o = read(c); items.forEach(([id, p]) => { if (o[id]) Object.assign(o[id], p); }); write(c, o); },
  };
}

// ---------- Firebase 模式 ----------
async function firebaseBackend(code) {
  const [{ initializeApp }, fs, { getAuth, signInAnonymously }] = await Promise.all([
    import(FB + 'firebase-app.js'), import(FB + 'firebase-firestore.js'), import(FB + 'firebase-auth.js'),
  ]);
  const app = initializeApp(FIREBASE_CONFIG);
  let db;
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) }); }
  catch { db = fs.getFirestore(app); }
  await signInAnonymously(getAuth(app));
  const col = c => fs.collection(db, 'trips', code, c);
  const ref = (c, id) => fs.doc(db, 'trips', code, c, id);
  const del = v => (v === null ? fs.deleteField() : v);
  return {
    mode: 'firebase',
    async ready() {},
    subscribe(c, fn, onErr) {
      fs.onSnapshot(col(c), snap => fn(snap.docs.map(d => ({ id: d.id, ...d.data() }))), err => onErr && onErr(err));
    },
    async add(c, data) { const r = await fs.addDoc(col(c), data); return r.id; },
    async set(c, id, data) { await fs.setDoc(ref(c, id), data, { merge: true }); },
    async update(c, id, patch) { const p = {}; for (const [k, v] of Object.entries(patch)) p[k] = del(v); await fs.updateDoc(ref(c, id), p); },
    async remove(c, id) { await fs.deleteDoc(ref(c, id)); },
    async batchUpdate(c, items) { const b = fs.writeBatch(db); items.forEach(([id, p]) => b.update(ref(c, id), p)); await b.commit(); },
  };
}

export async function createStore(code) {
  if (FIREBASE_CONFIG) return firebaseBackend(code);
  return localBackend(code || 'demo');
}
export const isFirebase = !!FIREBASE_CONFIG;
