/* ================================================================
   AlgaDeTech — Firebase Initialization
   SETUP: Replace the config below with your Firebase project config.
   Get it from: Firebase Console → Project Settings → Your apps
   ================================================================ */

const firebaseConfig = {
  apiKey:            "AIzaSyBNz6UUZwyNSCpTenSe73vX8B5aTx4hMqc",
  authDomain:        "algadetech.firebaseapp.com",
  projectId:         "algadetech",
  storageBucket:     "algadetech.firebasestorage.app",
  messagingSenderId: "806079355483",
  appId:             "1:806079355483:web:401950696b319fb1c5bd7e",
  measurementId:     "G-BJ729YVF9X"
};

firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db   = firebase.firestore();

/* firebase.storage() sengaja TIDAK diinisialisasi: bucket-nya tidak pernah
   dibuat di proyek ini, dan foto sampel kini disimpan di Supabase Storage
   (lihat public/js/supabase.js). SDK firebase-storage-compat juga sudah
   dilepas dari semua halaman — ~30 KB per kunjungan yang tak terpakai. */

/* Offline persistence intentionally omitted: the compat SDK's enablePersistence()
   triggers a deprecation warning and the new cache API requires the modular SDK.
   Offline support can be added when migrating to firebase@modular. */
