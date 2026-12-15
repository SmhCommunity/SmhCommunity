import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, updateProfile, sendPasswordResetEmail, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import { getFirestore, collection, doc, addDoc, setDoc, deleteDoc, updateDoc, getDoc, onSnapshot, query, where } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';

const config = {
  apiKey: 'AIzaSyCbzFmnoOIp1L8NRDMv5kRJ3sRNjgM-sfo',
  authDomain: 'osmhoch.firebaseapp.com',
  projectId: 'osmhoch',
  storageBucket: 'osmhoch.firebasestorage.app',
  messagingSenderId: '163903971169',
  appId: '1:163903971169:web:e5106347ed4d8417caef20',
  measurementId: 'G-FFVX1XH126'
};

// Manager emails are public identifiers; passwords are never stored in this file.
window.firebaseManagers = {
  huradboy: 'huradboy@osmhoch.invalid',
  mazaboy: 'mazaboy@osmhoch.invalid'
};

const app = initializeApp(config);
const auth = getAuth(app);
const db = getFirestore(app);
let dataStops = [];
let messageStop;
const profilePath = uid => doc(db, 'users', uid);
const itemPath = (kind, id) => doc(db, kind, id);
const report = err => window.toast?.(err?.message || 'خطا در ارتباط با Firebase');

async function signUp(email, password, name) {
  const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
  await updateProfile(credential.user, { displayName: name });
  await setDoc(profilePath(credential.user.uid), { name, email: email.trim(), role: 'customer', createdAt: Date.now() });
  return credential.user;
}
async function signIn(email, password) {
  return (await signInWithEmailAndPassword(auth, email.trim(), password)).user;
}
async function managerSignIn(email, password) {
  const user = await signIn(email, password);
  const profile = await getDoc(profilePath(user.uid));
  if (!profile.exists() || profile.data().role !== 'admin') {
    await signOut(auth);
    throw new Error('این حساب در Firebase نقش مدیر ندارد.');
  }
  return user;
}
function watchData(user, role) {
  dataStops.forEach(stop => stop()); dataStops = [];
  const bind = (kind, ref) => dataStops.push(onSnapshot(ref, snap => {
    window.onFirebaseData?.(kind, snap.docs.map(d => ({ id: d.id, ...d.data() })));
  }, report));
  bind('products', collection(db, 'products'));
  if (!user) return;
  if (role === 'admin') {
    bind('licenses', collection(db, 'licenses'));
    bind('orders', collection(db, 'orders'));
    bind('tickets', collection(db, 'tickets'));
  } else {
    bind('orders', query(collection(db, 'orders'), where('uid', '==', user.uid)));
    bind('tickets', query(collection(db, 'tickets'), where('uid', '==', user.uid)));
  }
}

window.firebaseApi = {
  signUp, signIn, managerSignIn, signOut: () => signOut(auth),
  resetPassword: email => sendPasswordResetEmail(auth, email.trim()),
  async add(kind, data) { return addDoc(collection(db, kind), data); },
  async put(kind, id, data) { return setDoc(itemPath(kind, id), data); },
  async update(kind, id, data) { return updateDoc(itemPath(kind, id), data); },
  async remove(kind, id) { return deleteDoc(itemPath(kind, id)); },
  watchMessages(kind, id, callback) {
    if (messageStop) messageStop();
    const ref = collection(db, kind, id, 'messages');
    messageStop = onSnapshot(query(ref), snap => callback(snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a,b) => a.createdAt - b.createdAt)), report);
  },
  async sendMessage(kind, id, data) { return addDoc(collection(db, kind, id, 'messages'), data); },
  watchData
};

onAuthStateChanged(auth, async user => {
  let profile = null;
  if (user) {
    try { const snap = await getDoc(profilePath(user.uid)); profile = snap.exists() ? snap.data() : { role: 'customer' }; }
    catch (err) { report(err); }
  }
  watchData(user, profile?.role);
  window.onFirebaseAuth?.(user, profile);
});
