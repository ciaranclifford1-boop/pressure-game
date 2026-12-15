// Google sign-in + cloud saves (Firebase Auth + Firestore). Optional: does nothing without a config.
import { FIREBASE_CONFIG } from './firebase-config.js';
const V = '10.14.1', BASE = `https://www.gstatic.com/firebasejs/${V}/`;
export const CLOUD = { ready: false, user: null, enabled: !!(FIREBASE_CONFIG && FIREBASE_CONFIG.apiKey) };
let A, F, auth, db, listeners = [];
export function onUser(fn) { listeners.push(fn); if (CLOUD.ready) fn(CLOUD.user); }
export async function initCloud() {
  if (!CLOUD.enabled) return false;
  try {
    const app = await import(BASE + 'firebase-app.js'); A = await import(BASE + 'firebase-auth.js'); F = await import(BASE + 'firebase-firestore.js');
    const fa = app.initializeApp(FIREBASE_CONFIG); auth = A.getAuth(fa); db = F.getFirestore(fa);
    try { await A.getRedirectResult(auth); } catch (e) { }
    A.onAuthStateChanged(auth, u => { CLOUD.user = u; CLOUD.ready = true; for (const f of listeners) f(u); });
    return true;
  } catch (e) { console.warn('Cloud saves unavailable', e); CLOUD.enabled = false; return false; }
}
export async function signIn() {
  const p = new A.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' });
  try { await A.signInWithPopup(auth, p); }
  catch (e) { if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) await A.signInWithRedirect(auth, p); else throw e; }
}
export async function signOut() { await A.signOut(auth); }
// one document per player: { slots: { s0: save, s1: save, … } } (older single saves are read as slot 0)
export async function loadCloud() {
  if (!CLOUD.user) return null; const snap = await F.getDoc(F.doc(db, 'saves', CLOUD.user.uid)); if (!snap.exists()) return null;
  const d = snap.data(); const slots = Object.assign({}, d.slots || {}); if (!slots.s0 && d.v === 4) { const { slots: _, name, ...legacy } = d; slots.s0 = legacy; } return slots;
}
export async function saveCloud(slot, data) { if (!CLOUD.user || slot < 0) return; await F.setDoc(F.doc(db, 'saves', CLOUD.user.uid), { slots: { ['s' + slot]: data }, name: CLOUD.user.displayName || '' }, { merge: true }); }
export async function deleteCloud(slot) { if (!CLOUD.user || slot < 0) return; await F.updateDoc(F.doc(db, 'saves', CLOUD.user.uid), { ['slots.s' + slot]: F.deleteField() }); }
