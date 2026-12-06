/* Firebase: Google login (identity) + the public site directory ("Sites on <brand>", free promotion, opt-in).
   Firestore collection directory/{host_with_underscores} = { host, name, desc, uid, at }.
   Anyone can read it; only the user who published a site can change or remove it (see firestore.rules). */
(() => {
  'use strict';
  const CFG = window.PULSE_CONFIG || {};
  let auth = null, db = null, ready = false;
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
  const V = '10.12.2';
  async function init() {
    if (ready) return; ready = true;
    for (const f of ['app', 'auth', 'firestore']) await loadScript(`https://www.gstatic.com/firebasejs/${V}/firebase-${f}-compat.js`);
    firebase.initializeApp(CFG.firebase); auth = firebase.auth(); db = firebase.firestore();
  }
  const id = (host) => host.replace(/\./g, '_');
  const JUNK = (h, n) => /(zrubix\.com|sop3a\.com|\.hosted\.app|\.web\.app|\.firebaseapp\.com|localhost)$/i.test(String(h || '')) || /^(not found|site not found|404|error)/i.test(String(n || ''));
  const D = {
    init,
    /** Calls cb(user|null) now and whenever login changes. */
    async onUser(cb) {
      await init();
      auth.onAuthStateChanged((u) => {
        if (u) D.purgeJunk().catch(() => {});
        cb(u ? { uid: u.uid, name: u.displayName || u.email, email: u.email, photo: u.photoURL } : null);
      });
    },
    async signIn() { await init(); const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); await auth.signInWithPopup(p); },
    async signOut() { await init(); await auth.signOut(); },
    /** The signed-in person's Firebase ID token (for the tools' fetch proxy), or null. */
    async token() { try { await init(); return auth && auth.currentUser ? await auth.currentUser.getIdToken() : null; } catch { return null; } },
    /** Public list for the home page and /sites/. */
    async list(limit = 60) {
      await init();
      const s = await db.collection('directory').orderBy('at', 'desc').limit(limit).get();
      return s.docs.map((d) => d.data()).filter((d) => !JUNK(d.host, d.name));
    },
    async mine() { await init(); if (!auth.currentUser) return []; const s = await db.collection('directory').where('uid', '==', auth.currentUser.uid).get(); return s.docs.map((d) => d.data()); },
    async publish(host, name, desc) {
      await init(); if (!auth.currentUser) throw new Error('Sign in first.');
      if (JUNK(host, name)) throw new Error('Cannot publish this domain.');
      await db.collection('directory').doc(id(host)).set({ host, name: String(name).slice(0, 60), desc: String(desc || '').slice(0, 160), uid: auth.currentUser.uid, at: Date.now() });
    },
    async unpublish(host) { await init(); await db.collection('directory').doc(id(host)).delete(); },
    async purgeJunk() {
      await init();
      if (!auth.currentUser) return;
      const junkHosts = [
        'zrubix.com', 'sop3a.com',
        'three-d-models--d-models-bfb95.asia-southeast1.hosted.app',
        'd-models-bfb95.web.app',
        'd-models-bfb95.firebaseapp.com'
      ];
      for (const h of junkHosts) {
        try { await db.collection('directory').doc(id(h)).delete(); } catch(e) {}
      }
    },

    /* ---- Webly Analytics: the user's tagged sites (wsites) and their day docs (wsites/{id}/d/{YYYY-MM-DD}) ---- */
    async tagSites() { await init(); if (!auth.currentUser) return []; const s = await db.collection('wsites').where('uid', '==', auth.currentUser.uid).get(); return s.docs.map((d) => ({ id: d.id, ...d.data() })); },
    async addTagSite(host, name, tz) {
      await init(); if (!auth.currentUser) throw new Error('Sign in first.');
      const a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(12)), sid = Array.from(r, (x) => a[x % 36]).join('');
      const doc = { uid: auth.currentUser.uid, host, name: String(name || host).slice(0, 80), tz: String(tz || 'UTC').slice(0, 60), at: Date.now() };
      await db.collection('wsites').doc(sid).set(doc); return { id: sid, ...doc };
    },
    async removeTagSite(sid) { await init(); await db.collection('wsites').doc(sid).delete(); },
    /** Day docs for one tagged site between two YYYY-MM-DD dates (inclusive). */
    async tagDays(sid, start, end) {
      await init(); const F = firebase.firestore.FieldPath.documentId();
      const s = await db.collection('wsites').doc(sid).collection('d').where(F, '>=', start).where(F, '<=', end).get();
      return s.docs.map((d) => ({ day: d.id, ...d.data() }));
    },
  };
  window.DIR = D;
})();
