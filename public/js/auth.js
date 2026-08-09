/* ================================================================
   AlgaDeTech — Auth Module
   Requires: firebase.js loaded first (provides auth, db)
   ================================================================ */

const AuthService = (() => {

  /* ── Sign up with email + password ── */
  async function signUp(email, password, displayName) {
    const cred = await auth.createUserWithEmailAndPassword(email, password);
    await cred.user.updateProfile({ displayName });
    await _createUserProfile(cred.user);
    return cred.user;
  }

  /* ── Sign in with email + password ── */
  async function signIn(email, password) {
    const cred = await auth.signInWithEmailAndPassword(email, password);
    return cred.user;
  }

  /* ── Google Sign-in: redirect path (mobile)
     Uses SESSION persistence so sessionStorage (not localStorage) holds the
     OAuth state — sessionStorage is NOT cleared by iOS Safari ITP during redirect. ── */
  function signInWithGoogleRedirect() {
    const provider = new firebase.auth.GoogleAuthProvider();
    provider.addScope('email');
    provider.addScope('profile');
    return auth.setPersistence(firebase.auth.Auth.Persistence.SESSION)
      .then(() => auth.signInWithRedirect(provider));
  }

  /* ── Handle return from Google redirect ── */
  async function handleGoogleRedirect() {
    const cred = await auth.getRedirectResult();
    if (cred && cred.user) {
      /* Restore LOCAL persistence so the session survives browser restart */
      await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      if (cred.additionalUserInfo?.isNewUser) await _createUserProfile(cred.user);
      return cred.user;
    }
    return null;
  }

  /* ── Sign out ── */
  async function signOut() {
    await auth.signOut();
    window.location.href = 'auth.html';
  }

  /* ── Send password reset email ── */
  async function resetPassword(email) {
    await auth.sendPasswordResetEmail(email);
  }

  /* ── Auth state observer ── */
  function onAuthChange(callback) {
    return auth.onAuthStateChanged(callback);
  }

  /* ── Redirect to auth if not logged in ── */
  function requireAuth() {
    return new Promise((resolve, reject) => {
      const unsub = auth.onAuthStateChanged(user => {
        unsub();
        if (user) {
          resolve(user);
        } else {
          window.location.href = 'auth.html';
          reject(new Error('Not authenticated'));
        }
      });
    });
  }

  /* ── Redirect to index if already logged in ── */
  function redirectIfAuth() {
    return new Promise(resolve => {
      const unsub = auth.onAuthStateChanged(user => {
        unsub();
        if (user) window.location.href = 'home.html';
        resolve(user);
      });
    });
  }

  /* ── Create initial Firestore user document ──
     Skema users v2 — sejajar dengan db.js (_profileView).
     Dibuat hanya sekali; login berikutnya tidak menimpa progres. */
  async function _createUserProfile(user) {
    const ref  = db.collection('users').doc(user.uid);
    const snap = await ref.get();
    if (snap.exists) return;

    const now = firebase.firestore.FieldValue.serverTimestamp();
    await ref.set({
      schemaVersion: 2,
      uid:           user.uid,
      displayName:   (user.displayName || 'Pengguna').trim().slice(0, 80),
      email:         (user.email || '').toLowerCase() || null,
      avatar:        user.photoURL || null,
      role:          'citizen',
      points:        0,
      level:         1,
      badges:        [],
      totalSamples:  0,
      lastSampleAt:  null,
      settings:      { theme: 'light-neuro', notifications: true },
      createdAt:     now,
      updatedAt:     now
    });
  }

  return {
    signUp,
    signIn,
    signInWithGoogleRedirect,
    handleGoogleRedirect,
    signOut,
    resetPassword,
    onAuthChange,
    requireAuth,
    redirectIfAuth,
    createUserProfile: _createUserProfile,
  };
})();
