/* AlgaDeTech Service Worker — offline-first PWA */

/* Naikkan ketiga versi ini setiap kali berkas di SHELL_ASSETS berubah.
   Strategi cache-first menyajikan berkas lama sampai nama cache berganti;
   v7 = kalibrasi ulang analisis kekeruhan pada js/vision.js.
   v8 = deteksi bidang pandang okuler (cincin hitam mikroskop).
   v9 = jalur foto air langsung (cahaya pantul) + pemilih jenis foto.
   v10 = deteksi alga 3 jalur (klorofil/hamparan pekat/coklat) dengan
         kromatisitas dinormalkan luma + veto pigmen wadah; kejernihan
         dari rasio saturasi air:wadah; potong bujur sangkar di tengah
         supaya foto kamera dan foto unggahan memberi hasil sama.
   v11 = foto diperkecil ke 1600 px sebelum diunggah (8 MB -> ~250 KB)
         dan pesan gagal-menyimpan tidak lagi ditelan.
   v12 = gagal MEMUAT daftar sampling kini terlihat sebagai galat,
         bukan menyamar sebagai "belum ada data".
   v13 = foto sampel pindah ke Supabase Storage; SDK firebase-storage
         dilepas dari semua halaman (~30 KB per kunjungan).
   v14 = URL Supabase dibetulkan + kebal terhadap akhiran /rest/v1.
   v15 = nama bucket disesuaikan ke yang sebenarnya ada: "sample".
   v16 = datasheet 20 genus dari Firestore tampil di literasi, halaman
         artikel, dan kartu hasil deteksi; unggahan diulang saat
         sinyal berkedip.
   v17 = perbaiki kotak peringatan racun: penanda eksplisit, dan
         gayanya dipindah ke components.css agar berlaku di semua
         halaman.
   v18 = foto contoh 20 genus di datasheet (Wikimedia Commons,
         lisensi bebas, ~620 KB). Dilayani Firebase Hosting sebagai
         aset statis, bukan Supabase: dapat CDN, terversi di git,
         dan ikut cacheFirst sehingga datasheet terbaca saat luring.
   v19 = 10 genus rumput laut perairan Indonesia + kelompok alga
         MERAH pada jalur foto HP, dengan kandidat genus berfoto.
   v20 = perbaiki River Health Score yang selalu 0 pada label
         "Perlu Perhatian".
   v21 = foto spesies muncul kembali saat riwayat dibuka.
   v22 = tombol Back tidak lagi meninggalkan halaman kosong.
   v23 = keterangan mode & batas ukuran foto disamakan dengan
         perilaku sebenarnya. */
const CACHE_VER   = 'algadetech-v23';
const STATIC_VER  = 'algadetech-static-v23';
const DYNAMIC_VER = 'algadetech-dynamic-v23';

/* Core shell — cached on install; always served from cache
   '/index.html' = company profile (landing publik)
   '/home.html'  = beranda aplikasi (butuh login) */
const SHELL_ASSETS = [
  '/',
  '/index.html',
  '/home.html',
  '/auth.html',
  '/onboarding.html',
  '/detect.html',
  '/map.html',
  '/literacy.html',
  '/article.html',
  '/profile.html',
  '/styles/tokens.css',
  '/styles/components.css',
  '/js/app.js',
  '/js/icons.js',
  '/js/supabase.js',
  '/js/firebase.js',
  '/js/auth.js',
  '/js/db.js',
  '/js/vision.js',
  '/manifest.json',
];

/* External CDN resources cached on first use */
const CDN_ORIGINS = [
  /* Foto sampel disimpan di Supabase Storage. GET-nya boleh di-cache
     (isinya tidak pernah berubah untuk satu path), sehingga riwayat tetap
     bisa dibuka saat luring. Unggahan POST/DELETE tidak lewat sini —
     handler fetch sudah melewatkan semua yang bukan GET. */
  'supabase.co',
  'unpkg.com',
  'cdnjs.cloudflare.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'a.tile.openstreetmap.org',
  'b.tile.openstreetmap.org',
  'c.tile.openstreetmap.org',
  'cartodb-basemaps-a.global.ssl.fastly.net',
  'cartodb-basemaps-b.global.ssl.fastly.net',
  'cartodb-basemaps-c.global.ssl.fastly.net',
];

/* Firebase hosts — always network-first, never cache API calls */
const FIREBASE_ORIGINS = [
  'firebaseapp.com',
  'googleapis.com',
  'firebasestorage.googleapis.com',
  'identitytoolkit.googleapis.com',
];

/* ─── Install ────────────────────────────────────────────────── */
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(STATIC_VER)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

/* ─── Activate ───────────────────────────────────────────────── */
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(k => k !== STATIC_VER && k !== DYNAMIC_VER)
          .map(k => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

/* ─── Fetch ──────────────────────────────────────────────────── */
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);

  /* Skip non-GET requests */
  if (request.method !== 'GET') return;

  /* Skip Firebase / Cloud Function calls — always online */
  if (FIREBASE_ORIGINS.some(o => url.hostname.includes(o))) return;
  if (url.pathname.startsWith('/detect')) {
    /* Inference endpoint — no caching */
    if (url.hostname !== location.hostname) return;
  }

  /* Shell assets — cache-first */
  if (url.hostname === location.hostname) {
    event.respondWith(cacheFirst(request, STATIC_VER));
    return;
  }

  /* CDN assets — stale-while-revalidate */
  if (CDN_ORIGINS.some(o => url.hostname.includes(o))) {
    event.respondWith(staleWhileRevalidate(request, DYNAMIC_VER));
    return;
  }

  /* Leaflet map tiles — network-first with dynamic cache fallback */
  if (url.pathname.endsWith('.png') && CDN_ORIGINS.some(o => url.hostname.includes(o))) {
    event.respondWith(networkFirst(request, DYNAMIC_VER));
    return;
  }
});

/* ─── Strategies ─────────────────────────────────────────────── */

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    /* Offline fallback for navigation requests:
       halaman aplikasi → beranda app, sisanya → company profile */
    if (request.mode === 'navigate') {
      const isAppPage = /^\/(home|detect|map|literacy|article|profile|auth|onboarding)\.html$/
        .test(new URL(request.url).pathname);
      const fallback = await caches.match(isAppPage ? '/home.html' : '/index.html');
      if (fallback) return fallback;
    }
    return new Response('Offline', { status: 503, statusText: 'Service Unavailable' });
  }
}

async function networkFirst(request, cacheName) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(cacheName);
      cache.put(request, response.clone());
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    return cached || new Response('Offline', { status: 503 });
  }
}

async function staleWhileRevalidate(request, cacheName) {
  const cache   = await caches.open(cacheName);
  const cached  = await cache.match(request);
  const fetchPromise = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);

  return cached || await fetchPromise || new Response('Offline', { status: 503 });
}

/* ─── Background Sync ────────────────────────────────────────── */
self.addEventListener('sync', event => {
  if (event.tag === 'sync-pending-samples') {
    event.waitUntil(syncPendingSamples());
  }
});

async function syncPendingSamples() {
  /* Pending samples are stored in IndexedDB by db.js when offline.
     On reconnect, this sync tag is triggered to re-upload them. */
  const clients = await self.clients.matchAll();
  clients.forEach(client => client.postMessage({ type: 'SYNC_PENDING' }));
}

/* ─── Push Notifications ─────────────────────────────────────── */
self.addEventListener('push', event => {
  const data = event.data?.json() ?? {};
  const title   = data.title   ?? 'AlgaDeTech';
  const body    = data.body    ?? 'Ada pembaruan baru di AlgaDeTech.';
  const icon    = data.icon    ?? '/assets/icons/icon-192.png';
  const badge   = data.badge   ?? '/assets/icons/icon-72.png';
  const tag     = data.tag     ?? 'algadetech-notif';
  const url     = data.url     ?? '/home.html';

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon,
      badge,
      tag,
      data: { url },
      vibrate: [200, 100, 200],
      actions: [
        { action: 'open',    title: 'Buka Aplikasi' },
        { action: 'dismiss', title: 'Tutup' },
      ],
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const url = event.notification.data?.url ?? '/home.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const existing = list.find(c => c.url.includes(url) && 'focus' in c);
      if (existing) return existing.focus();
      if (self.clients.openWindow) return self.clients.openWindow(url);
    })
  );
});

/* ─── Message handling ───────────────────────────────────────── */
self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  if (event.data?.type === 'CACHE_URLS') {
    const urls = event.data.urls ?? [];
    event.waitUntil(
      caches.open(DYNAMIC_VER).then(cache => cache.addAll(urls))
    );
  }
});
