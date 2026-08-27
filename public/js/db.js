/* ================================================================
   AlgaDeTech — Firestore Data Layer
   Requires: firebase.js (db, auth) dan supabase.js (SupaStorage) dimuat lebih dulu

   ── PRINSIP STRUKTUR DATA ─────────────────────────────────────
   1. Satu skema tunggal (SCHEMA_VERSION) untuk setiap koleksi.
   2. Semua nilai dinormalisasi & divalidasi SEBELUM ditulis —
      tidak pernah ada `undefined`, NaN, atau string tak terbatas
      yang masuk ke Firestore.
   3. Field dikelompokkan secara logis (location / image / health /
      detections / summary / water) supaya dokumen mudah dibaca
      di Firebase Console maupun diolah ulang.
   4. Semua penulisan yang saling bergantung dibungkus WriteBatch
      agar atomik (dokumen sampel + statistik user).
   5. Setiap pembacaan melewati `_sampleView()` sehingga dokumen
      lama (v1) maupun baru (v2) menghasilkan bentuk yang sama
      untuk UI — tidak ada halaman yang perlu tahu versi skema.

   ── KOLEKSI ───────────────────────────────────────────────────
   users/{uid}          profil + statistik + lencana
   samples/{sampleId}   hasil sampling mikroalga
   articles/{id}        konten literasi (seed / admin only)
   species/{id}         ensiklopedia spesies (seed / admin only)
   contacts/{autoId}    pesan masuk dari halaman company profile
   ================================================================ */

const DB = (() => {

  const SCHEMA_VERSION = 2;

  const COL = {
    users:    'users',
    samples:  'samples',
    articles: 'articles',
    species:  'species',
    contacts: 'contacts',
  };

  const LIMITS = {
    locationName: 120,
    speciesName:  80,
    contactName:  80,
    contactEmail: 160,
    contactSubj:  120,
    contactMsg:   2000,
    maxSpecies:   40,
    imageBytes:   8 * 1024 * 1024,
    /* Sasaran perkecilan sebelum unggah. 1600 px jauh di atas kebutuhan:
       analisis hanya memakai 320 x 320, jadi tidak ada ketelitian yang
       hilang — ini semata agar foto tetap enak dilihat di riwayat. */
    uploadMaxPx:  1600,
    uploadQuality: 0.85,
    /* Di bawah ini tidak usah disentuh: memampatkan ulang berkas yang
       sudah kecil justru bisa MEMBESARKANNYA (mis. PNG grafis). */
    uploadSkipBytes: 900 * 1024,
  };

  const HEALTH_LABELS = ['Baik', 'Sedang', 'Kurang Baik', 'Perlu Perhatian'];

  const ts = () => firebase.firestore.FieldValue.serverTimestamp();

  /* ══════════════════════════════════════════════
     SANITIZER — penjaga gerbang kualitas data
  ══════════════════════════════════════════════ */

  const _num = (v, fallback = 0) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const _int   = (v, fallback = 0) => Math.round(_num(v, fallback));
  const _clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const _bool  = v => v === true;
  const _round = (v, digits = 3) => {
    const p = 10 ** digits;
    return Math.round(_num(v) * p) / p;
  };

  function _str(v, maxLen, fallback = '') {
    if (typeof v !== 'string') return fallback;
    const s = v.trim().replace(/\s+/g, ' ');
    return s ? s.slice(0, maxLen) : fallback;
  }

  /* Koordinat: hanya diterima jika benar-benar angka & masuk akal */
  function _coords(c) {
    if (!c) return null;
    const lat = _num(c.lat, NaN);
    const lng = _num(c.lng, NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
    if (lat === 0 && lng === 0) return null;           // GPS gagal
    return { lat: _round(lat, 6), lng: _round(lng, 6) };
  }

  function _healthLabel(score) {
    if (score >= 80) return 'Baik';
    if (score >= 60) return 'Sedang';
    if (score >= 40) return 'Kurang Baik';
    return 'Perlu Perhatian';
  }

  function _calcHealthScore(result) {
    const h = _num(result?.shannonH);
    let hScore;
    if      (h > 3) hScore = 90;
    else if (h > 2) hScore = 70 + (h - 2) * 20;
    else if (h > 1) hScore = 50 + (h - 1) * 20;
    else            hScore = h * 50;
    if (_bool(result?.eutrophicFlag)) hScore = Math.max(hScore - 15, 5);
    return _clamp(Math.round(hScore), 0, 100);
  }

  /* ══════════════════════════════════════════════
     SAMPLES — penulisan
  ══════════════════════════════════════════════ */

  /* Empat array sejajar (species/counts/confidences/indicators) dari
     Vision/Cloud Function digabung jadi satu array objek yang rapi,
     terurut dari jumlah sel terbanyak. */
  function _buildDetections(result) {
    const names = Array.isArray(result?.species) ? result.species : [];
    if (!names.length) return [];

    const counts      = Array.isArray(result?.counts)      ? result.counts      : [];
    const confidences = Array.isArray(result?.confidences) ? result.confidences : [];
    const indicators  = Array.isArray(result?.indicators)  ? result.indicators  : [];
    const descs       = result?.descriptions || {};

    return names
      .slice(0, LIMITS.maxSpecies)
      .map((raw, i) => {
        const name = _str(raw, LIMITS.speciesName);
        if (!name) return null;
        const meta = descs[raw] || {};
        return {
          name,
          klass:      _str(meta.klass, 80, null),
          count:      Math.max(0, _int(counts[i])),
          confidence: _clamp(_round(confidences[i], 4), 0, 1),
          indicator:  _str(indicators[i] || meta.indicator, 20, 'sedang'),
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.count - a.count);
  }

  function _buildWater(water) {
    if (!water || typeof water !== 'object') return null;
    return {
      clarityScore:   _clamp(_int(water.clarityScore),   0, 100),
      turbidityIndex: _clamp(_int(water.turbidityIndex), 0, 100),
      turbidity:      _str(water.turbidity, 40, 'Tidak terbaca'),
      bloomRisk:      _clamp(_round(water.bloomRisk, 3), 0, 1),
      colorCast:      _str(water.colorCast, 40, 'Tidak terbaca'),
      greenRatio:     _clamp(_round(water.greenRatio, 3), 0, 1),
      brightness:     _clamp(_round(water.brightness, 3), 0, 1),
      /* Diagnostik analisis — disimpan agar ambang di vision.js bisa
         dikalibrasi ulang memakai sampel lapangan yang sudah terkumpul. */
      particleLoad:   _clamp(_round(water.particleLoad, 3), 0, 1),
      granularity:    _clamp(_round(water.granularity, 3), 0, 1),
      quality:        _str(water.quality, 20, 'baik'),
      /* Jalur analisis yang dipakai: 'mikroskop' (cahaya tembus) atau
         'makro' (foto air langsung). Keduanya memakai fisika berbeda,
         jadi angkanya TIDAK boleh dibandingkan lintas mode. */
      mode:           _str(water.mode, 12, 'mikroskop'),
      algaeSeen:      water.algaeSeen === true,
      algaeCover:     _clamp(_round(water.algaeCover, 4), 0, 1),
      /* Skala 0–100 yang ditampilkan ke pengguna: 0 tidak ada,
         5–60 ada sebagian, 61–100 alga menutupi airnya. */
      algaeLevel:     _clamp(Math.round(water.algaeLevel || 0), 0, 100),
      algaeType:      water.algaeType || null,
      /* Bentuk ikut disimpan supaya urutan kandidat bisa disusun ulang
         saat riwayat dibuka, bukan hanya saat foto pertama dianalisis. */
      algaeShape:     water.algaeShape || null,
      algaeRatio:     _clamp(_round(water.algaeRatio, 3), 0, 1),
      /* Bidang pandang okuler terdeteksi? Membedakan foto mikroskop dari
         foto air biasa — keduanya perlu ambang yang berbeda. */
      fovDetected:    water.signals?.fov === true,
      fovFrac:        _clamp(_round(water.signals?.fovFrac, 3), 0, 1),
    };
  }

  /* Dokumen samples v2 — sudah dikelompokkan & bebas undefined */
  function _buildSampleDoc(uid, sampleId, image, result) {
    const detections = _buildDetections(result);
    const counts     = detections.map(d => d.count);
    const totalCells = counts.reduce((a, b) => a + b, 0);

    const score = Number.isFinite(Number(result?.healthScore))
      ? _clamp(_int(result.healthScore), 0, 100)
      : _calcHealthScore(result);

    const label = HEALTH_LABELS.includes(result?.healthLabel)
      ? result.healthLabel
      : _healthLabel(score);

    const avgConf = detections.length
      ? _round(detections.reduce((a, d) => a + d.confidence, 0) / detections.length, 4)
      : 0;

    return {
      schemaVersion: SCHEMA_VERSION,
      sampleId,
      uid,

      /* Waktu — `timestamp` dipakai sebagai kunci urut di semua query */
      timestamp: ts(),
      createdAt: ts(),
      updatedAt: ts(),

      location: {
        name:      _str(result?.locationName, LIMITS.locationName, 'Lokasi Tidak Diketahui'),
        coords:    _coords(result?.coords),
        hasCoords: _coords(result?.coords) !== null,
      },

      image: {
        url:         image.url,
        path:        image.path,
        sizeBytes:   _int(image.sizeBytes),
        contentType: _str(image.contentType, 60, 'image/jpeg'),
      },

      health: {
        score, label,
        source:        _str(result?.source, 20, 'air'),   // 'air' | 'ai+air'
        shannonH:      Math.max(0, _round(result?.shannonH, 3)),
        eutrophicFlag: _bool(result?.eutrophicFlag),
        dominantGenus: _str(result?.dominantGenus, LIMITS.speciesName, null),
      },

      detections,

      summary: {
        speciesCount:  detections.length,
        totalDetected: totalCells || Math.max(0, _int(result?.totalDetected)),
        avgConfidence: avgConf,
      },

      water: _buildWater(result?.water),
    };
  }

  /* ══════════════════════════════════════════════
     SAMPLES — pembacaan (v1 & v2 → satu bentuk)
  ══════════════════════════════════════════════ */

  function _sampleView(id, raw) {
    const d = raw || {};
    const isV2 = _int(d.schemaVersion) >= 2;

    /* Rekonstruksi detections untuk dokumen lama (array sejajar) */
    const detections = isV2 && Array.isArray(d.detections)
      ? d.detections
      : _buildDetections(d);

    const health   = isV2 ? (d.health   || {}) : d;
    const location = isV2 ? (d.location || {}) : { name: d.locationName, coords: d.coords };
    const image    = isV2 ? (d.image    || {}) : { url: d.imageUrl, path: null };
    const summary  = isV2 ? (d.summary  || {}) : {};

    const score = _clamp(_int(health.healthScore ?? health.score), 0, 100);
    const label = HEALTH_LABELS.includes(health.healthLabel ?? health.label)
      ? (health.healthLabel ?? health.label)
      : _healthLabel(score);

    return {
      id,
      sampleId:      d.sampleId || id,
      uid:           d.uid || null,
      schemaVersion: _int(d.schemaVersion, 1),

      timestamp: d.timestamp || d.createdAt || null,
      createdAt: d.createdAt || d.timestamp || null,

      /* Bentuk datar — dipakai langsung oleh home/map/profile/detect */
      locationName: _str(location.name, LIMITS.locationName, 'Lokasi Tidak Diketahui'),
      coords:       _coords(location.coords),
      imageUrl:     image.url  || null,
      imagePath:    image.path || (d.uid ? `samples/${d.uid}/${d.sampleId || id}.jpg` : null),

      healthScore:   score,
      healthLabel:   label,
      source:        _str(health.source, 20, 'air'),
      shannonH:      Math.max(0, _round(health.shannonH, 3)),
      eutrophicFlag: _bool(health.eutrophicFlag),
      dominantGenus: _str(health.dominantGenus, LIMITS.speciesName, null),

      /* Bentuk terstruktur + array sejajar (kompatibel dua arah) */
      detections,
      species:     detections.map(x => x.name),
      counts:      detections.map(x => x.count),
      confidences: detections.map(x => x.confidence),
      indicators:  detections.map(x => x.indicator),
      descriptions: detections.reduce((acc, x) => {
        if (x.klass) acc[x.name] = { klass: x.klass, indicator: x.indicator };
        return acc;
      }, {}),

      speciesCount:  _int(summary.speciesCount,  detections.length),
      totalDetected: _int(summary.totalDetected, detections.reduce((a, x) => a + x.count, 0)),
      avgConfidence: _round(summary.avgConfidence, 4),

      water: d.water || null,
    };
  }

  const _mapSnap = snap => snap.docs.map(doc => _sampleView(doc.id, doc.data()));

  /* ══════════════════════════════════════════════
     SAMPLES — API
  ══════════════════════════════════════════════ */

  /* ══════════════════════════════════════════════
     UNGGAH — perkecil dulu, lalu terjemahkan galatnya
  ══════════════════════════════════════════════ */

  /* Foto HP modern berukuran 5–8 MB dan mepet sekali dengan batas 8 MB,
     sehingga sebagian gagal disimpan padahal isinya sah. Memperkecilnya
     di sisi klien menghapus masalah itu sekaligus mempercepat unggahan
     dan menghemat kuota Storage.

     Hasil analisis TIDAK terpengaruh: analisis sudah berjalan atas berkas
     asli sebelum fungsi ini dipanggil, dan foto tersimpan hanya dipakai
     untuk ditampilkan kembali di riwayat.

     Bila apa pun gagal, berkas asli dikembalikan apa adanya — memperkecil
     foto adalah penghematan, bukan syarat. */
  async function _perkecilFoto(file) {
    if (!file || file.size <= LIMITS.uploadSkipBytes) return file;
    if (typeof createImageBitmap !== 'function' ||
        typeof document === 'undefined') return file;

    let bitmap = null;
    try {
      /* `from-image` menerapkan tag orientasi EXIF, supaya foto tegak
         dari HP tidak tersimpan dalam keadaan terbaring. */
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });

      const skala = Math.min(1, LIMITS.uploadMaxPx / Math.max(bitmap.width, bitmap.height));
      const w = Math.max(1, Math.round(bitmap.width  * skala));
      const h = Math.max(1, Math.round(bitmap.height * skala));

      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(bitmap, 0, 0, w, h);

      const blob = await new Promise(res =>
        cv.toBlob(res, 'image/jpeg', LIMITS.uploadQuality));
      if (!blob) return file;

      /* Kalau ternyata tidak lebih kecil, tidak ada gunanya ditukar. */
      if (blob.size >= file.size) return file;

      const nama = (file.name || 'sampel.jpg').replace(/\.[^.]+$/, '') + '.jpg';
      return new File([blob], nama, { type: 'image/jpeg', lastModified: Date.now() });
    } catch (e) {
      console.warn('[DB] Perkecilan foto dilewati:', e && e.message);
      return file;
    } finally {
      bitmap?.close?.();
    }
  }

  /* Kode galat Firebase tidak bisa dibaca pengguna, dan sebelumnya
     ditelan mentah-mentah sehingga tidak ada yang tahu penyebabnya —
     baik pengguna maupun pengembang. */
  const _PESAN_GALAT = {
    'storage/unauthorized':        'Tidak diizinkan mengunggah foto. Coba keluar lalu masuk lagi.',
    'storage/unauthenticated':     'Sesi login sudah berakhir. Masuk kembali lalu ulangi.',
    'storage/quota-exceeded':      'Kuota penyimpanan penuh. Hubungi pengelola aplikasi.',
    'storage/retry-limit-exceeded':'Unggahan terputus. Periksa koneksi internet lalu coba lagi.',
    'storage/canceled':            'Unggahan dibatalkan.',
    'storage/not-configured':      'Penyimpanan foto belum disiapkan. Isi dulu supabaseConfig di public/js/supabase.js (lihat ml/SUPABASE.md).',
    'storage/bucket-not-found':    'Bucket penyimpanan belum dibuat. Periksa nama bucket di supabase.js — harus sama persis dengan yang di Supabase (lihat ml/SUPABASE.md).',
    'storage/already-exists':      'Foto dengan nama itu sudah ada. Coba simpan ulang.',
    'storage/unknown':             'Unggahan foto gagal. Periksa koneksi lalu coba lagi.',
    'permission-denied':           'Data sampel ditolak server. Coba ambil ulang fotonya.',
    'unauthenticated':             'Sesi login sudah berakhir. Masuk kembali lalu ulangi.',
    'unavailable':                 'Server sedang tidak dapat dihubungi. Periksa koneksi lalu coba lagi.',
    'resource-exhausted':          'Kuota harian database tercapai. Coba lagi nanti.',
    'deadline-exceeded':           'Koneksi terlalu lambat sehingga waktu habis. Coba lagi.',
  };

  function pesanGalat(err) {
    if (!err) return 'Gagal menyimpan. Coba lagi.';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return 'Tidak ada koneksi internet. Sambungkan dulu lalu coba lagi.';
    }
    return _PESAN_GALAT[err.code] || err.message || 'Gagal menyimpan. Coba lagi.';
  }

  async function saveSample(uid, imageFile, detectionResult) {
    if (!uid) throw new Error('Kamu belum masuk. Masuk dulu untuk menyimpan sampel.');
    if (!imageFile) throw new Error('Foto sampel belum dipilih.');

    /* Perkecil DULU, baru periksa batasnya: foto 8 MB dari HP seharusnya
       tersimpan, bukan ditolak. */
    const foto = await _perkecilFoto(imageFile);
    if (foto.size > LIMITS.imageBytes) {
      throw new Error('Foto masih terlalu besar (' +
        (foto.size / 1048576).toFixed(1) + ' MB, batas 8 MB). ' +
        'Coba potong fotonya atau ambil ulang dengan resolusi lebih rendah.');
    }

    const sampleId    = db.collection(COL.samples).doc().id;
    const contentType = foto.type && foto.type.startsWith('image/')
      ? foto.type : 'image/jpeg';
    const ext  = (contentType.split('/')[1] || 'jpg').replace('jpeg', 'jpg');
    const path = `samples/${uid}/${sampleId}.${ext}`;

    /* 1. Unggah foto ke Supabase Storage.
          Firebase Storage tidak dipakai: bucket-nya tidak pernah dibuat di
          proyek ini (404 dari Firebase maupun Cloud Storage API), dan untuk
          proyek baru ia mensyaratkan paket berbayar. Jalur berkasnya sengaja
          dipertahankan (`samples/<uid>/<id>.jpg`) agar mudah dipindahkan
          kembali suatu saat. */
    const url = await SupaStorage.unggah(path, foto, contentType);

    /* 2. Susun dokumen yang sudah tervalidasi */
    const sampleDoc = _buildSampleDoc(uid, sampleId, {
      url, path, sizeBytes: foto.size, contentType,
    }, detectionResult);

    /* 3. Tulis atomik: dokumen sampel + statistik pengguna.
          `set(..., {merge:true})` dipakai agar tetap aman bila dokumen
          user belum pernah dibuat (mis. akun lama). */
    const batch = db.batch();
    batch.set(db.collection(COL.samples).doc(sampleId), sampleDoc);
    batch.set(db.collection(COL.users).doc(uid), {
      uid,
      totalSamples:  firebase.firestore.FieldValue.increment(1),
      points:        firebase.firestore.FieldValue.increment(10),
      lastSampleAt:  ts(),
      updatedAt:     ts(),
    }, { merge: true });
    await batch.commit();

    /* 4. Lencana & level disinkronkan setelahnya — kegagalan di sini
          tidak boleh membatalkan sampel yang sudah tersimpan. */
    syncProgress(uid).catch(err => console.warn('Sinkronisasi lencana gagal:', err));

    return _sampleView(sampleId, sampleDoc);
  }

  /* Query milik user. Bila composite index (uid + timestamp) belum
     dideploy, Firestore melempar 'failed-precondition' — kita mundur
     ke query sederhana lalu mengurutkan di klien agar UI tetap jalan. */
  async function getSamples(uid, limitCount = 20) {
    if (!uid) return [];
    try {
      const snap = await db.collection(COL.samples)
        .where('uid', '==', uid)
        .orderBy('timestamp', 'desc')
        .limit(limitCount)
        .get();
      return _mapSnap(snap);
    } catch (err) {
      if (err?.code !== 'failed-precondition') throw err;
      console.warn('Composite index belum tersedia — fallback ke urut klien.');
      const snap = await db.collection(COL.samples)
        .where('uid', '==', uid)
        .limit(Math.max(limitCount, 100))
        .get();
      return _sortByTime(_mapSnap(snap)).slice(0, limitCount);
    }
  }

  async function getAllSamples(limitCount = 50) {
    const snap = await db.collection(COL.samples)
      .orderBy('timestamp', 'desc')
      .limit(limitCount)
      .get();
    return _mapSnap(snap);
  }

  async function getSample(sampleId) {
    if (!sampleId) return null;
    const snap = await db.collection(COL.samples).doc(sampleId).get();
    return snap.exists ? _sampleView(snap.id, snap.data()) : null;
  }

  async function deleteSample(sampleId, uid) {
    const snap = await db.collection(COL.samples).doc(sampleId).get();
    if (!snap.exists) return false;
    const sample = _sampleView(snap.id, snap.data());
    if (sample.uid !== uid) throw new Error('Tidak berhak menghapus sampel ini.');

    const batch = db.batch();
    batch.delete(db.collection(COL.samples).doc(sampleId));
    batch.set(db.collection(COL.users).doc(uid), {
      totalSamples: firebase.firestore.FieldValue.increment(-1),
      points:       firebase.firestore.FieldValue.increment(-10),
      updatedAt:    ts(),
    }, { merge: true });
    await batch.commit();

    /* Foto menyusul dihapus. Kegagalan di sini tidak boleh membatalkan
       penghapusan yang SUDAH tercatat — paling buruk tertinggal satu berkas
       yatim, dan itu jauh lebih baik daripada sampel yang tak bisa dihapus. */
    if (sample.imagePath) {
      try { await SupaStorage.hapus(sample.imagePath); }
      catch (err) { console.warn('Foto sampel tidak dapat dihapus:', err.code, err.message); }
    }
    return true;
  }

  function _sortByTime(list) {
    return list.sort((a, b) => _millis(b.timestamp) - _millis(a.timestamp));
  }
  function _millis(t) {
    if (!t) return 0;
    if (typeof t.toMillis === 'function') return t.toMillis();
    const d = new Date(t);
    return Number.isNaN(d.getTime()) ? 0 : d.getTime();
  }

  /* ══════════════════════════════════════════════
     USER PROFILE
  ══════════════════════════════════════════════ */

  const LEVELS = [
    { level: 1, label: 'Pengamat Baru',     xpNeeded: 100  },
    { level: 2, label: 'Pemantau Muda',     xpNeeded: 250  },
    { level: 3, label: 'Peneliti Lapangan', xpNeeded: 500  },
    { level: 4, label: 'Ahli Ekologi',      xpNeeded: 1000 },
    { level: 5, label: 'Penjaga Sungai',    xpNeeded: 2000 },
  ];

  function levelForPoints(points) {
    const p = Math.max(0, _int(points));
    return LEVELS.find(l => p < l.xpNeeded) || LEVELS[LEVELS.length - 1];
  }

  function _profileView(uid, raw) {
    const d = raw || {};
    const points = Math.max(0, _int(d.points));
    return {
      id:            uid,
      uid:           d.uid || uid,
      schemaVersion: _int(d.schemaVersion, 1),
      displayName:   _str(d.displayName, 80, 'Pengguna'),
      email:         _str(d.email, LIMITS.contactEmail, null),
      avatar:        d.avatar || null,
      role:          _str(d.role, 20, 'citizen'),
      points,
      level:         _int(d.level, levelForPoints(points).level),
      totalSamples:  Math.max(0, _int(d.totalSamples)),
      badges:        Array.isArray(d.badges) ? d.badges.filter(b => typeof b === 'string') : [],
      settings: {
        theme:         _str(d.settings?.theme, 20, 'light-neuro'),
        notifications: d.settings?.notifications !== false,
      },
      createdAt:    d.createdAt    || null,
      updatedAt:    d.updatedAt    || null,
      lastSampleAt: d.lastSampleAt || null,
    };
  }

  async function getUserProfile(uid) {
    if (!uid) return null;
    const snap = await db.collection(COL.users).doc(uid).get();
    return snap.exists ? _profileView(snap.id, snap.data()) : null;
  }

  /* Selalu merge + stempel updatedAt supaya dokumen user konsisten */
  async function updateUserProfile(uid, data) {
    const patch = { updatedAt: ts() };
    if (data.displayName !== undefined) patch.displayName = _str(data.displayName, 80, 'Pengguna');
    if (data.avatar      !== undefined) patch.avatar      = data.avatar || null;
    if (data.settings    !== undefined) {
      patch.settings = {
        theme:         _str(data.settings.theme, 20, 'light-neuro'),
        notifications: data.settings.notifications !== false,
      };
    }
    await db.collection(COL.users).doc(uid).set(patch, { merge: true });
  }

  async function awardBadge(uid, badgeId) {
    await db.collection(COL.users).doc(uid).set({
      badges:    firebase.firestore.FieldValue.arrayUnion(badgeId),
      updatedAt: ts(),
    }, { merge: true });
  }

  /* ══════════════════════════════════════════════
     PROGRESS — lencana & level dihitung dari data nyata
  ══════════════════════════════════════════════ */

  const BADGE_RULES = [
    { id: 'pioneer',     test: ()        => true },
    { id: 'explorer',    test: (p, s)    => s.length >= 1 },
    { id: 'guardian',    test: (p, s)    => s.length >= 5 },
    { id: 'analyst',     test: (p, s)    => s.length >= 10 },
    { id: 'algae_expert',test: (p, s)    => _uniq(s.flatMap(x => x.species)).length >= 5 },
    { id: 'cartographer',test: (p, s)    => _uniq(s.map(x => x.locationName)).length >= 3 },
    { id: 'cleanwater',  test: (p, s)    => s.some(x => x.healthLabel === 'Baik') },
  ];

  const _uniq = arr => [...new Set(arr.filter(Boolean))];

  async function syncProgress(uid) {
    const [profile, samples] = await Promise.all([
      getUserProfile(uid),
      getSamples(uid, 100),
    ]);
    if (!profile) return null;

    const earned  = new Set(profile.badges);
    const newly   = BADGE_RULES
      .filter(r => !earned.has(r.id) && r.test(profile, samples))
      .map(r => r.id);

    const level = levelForPoints(profile.points).level;
    const patch = { updatedAt: ts() };
    let changed = false;

    if (newly.length) {
      patch.badges = firebase.firestore.FieldValue.arrayUnion(...newly);
      changed = true;
    }
    if (level !== profile.level) {
      patch.level = level;
      changed = true;
    }
    if (changed) await db.collection(COL.users).doc(uid).set(patch, { merge: true });

    return { newBadges: newly, level };
  }

  /* ══════════════════════════════════════════════
     ARTICLES (Literasi)
  ══════════════════════════════════════════════ */

  async function getArticles(category = null, limitCount = 20) {
    /* Filter kategori diurutkan di klien agar tidak menuntut
       composite index tambahan untuk konten yang jumlahnya kecil. */
    let query = db.collection(COL.articles);
    if (category) {
      query = query.where('category', '==', category).limit(limitCount);
    } else {
      query = query.orderBy('createdAt', 'desc').limit(limitCount);
    }
    const snap = await query.get();
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return category
      ? list.sort((a, b) => _millis(b.createdAt) - _millis(a.createdAt))
      : list;
  }

  async function getArticle(id) {
    const snap = await db.collection(COL.articles).doc(id).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async function searchArticles(query) {
    /* Firestore tidak punya full-text search; disaring di klien. */
    const snap = await db.collection(COL.articles).limit(100).get();
    const q = String(query || '').toLowerCase();
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.title?.toLowerCase().includes(q)
                || a.tags?.some(t => t.toLowerCase().includes(q)));
  }

  /* ══════════════════════════════════════════════
     SPECIES
  ══════════════════════════════════════════════ */

  /* `relevan: false` menandai dokumen yang sudah DIGANTIKAN — spesies laut
     dan industri yang tidak relevan untuk sungai air tawar, serta entri
     lama yang kini punya datasheet genus yang lebih lengkap. Dokumennya
     sengaja tidak dihapus supaya bisa dikembalikan, tapi harus disaring:
     dibiarkan lolos, _matchSpecies() bisa mendapat dua kandidat untuk
     genus yang sama dan memilih yang salah.

     Disaring di klien, bukan lewat .where(), agar dokumen lama yang belum
     punya field `relevan` sama sekali tetap ikut terbaca. */
  async function getSpeciesList({ semua = false } = {}) {
    const snap = await db.collection(COL.species).orderBy('name').get();
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return semua ? list : list.filter(s => s.relevan !== false);
  }

  async function getSpecies(id) {
    const snap = await db.collection(COL.species).doc(id).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  /* ══════════════════════════════════════════════
     CONTACTS — form pesan di halaman company profile
  ══════════════════════════════════════════════ */

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  async function submitContact(input) {
    const name    = _str(input?.name,    LIMITS.contactName);
    const email   = _str(input?.email,   LIMITS.contactEmail).toLowerCase();
    const subject = _str(input?.subject, LIMITS.contactSubj, 'Umum');
    const message = _str(input?.message, LIMITS.contactMsg);

    if (name.length    < 2)  throw new Error('Nama minimal 2 karakter.');
    if (!EMAIL_RE.test(email)) throw new Error('Format email tidak valid.');
    if (message.length < 10) throw new Error('Pesan minimal 10 karakter.');

    const doc = {
      schemaVersion: 1,
      name, email, subject, message,
      status:    'new',                                   // new | read | replied
      source:    'company-profile',
      uid:       (typeof auth !== 'undefined' && auth.currentUser) ? auth.currentUser.uid : null,
      userAgent: _str(navigator.userAgent, 300, 'unknown'),
      createdAt: ts(),
    };
    const ref = await db.collection(COL.contacts).add(doc);
    return ref.id;
  }

  /* ══════════════════════════════════════════════
     PUBLIC STATS — angka nyata untuk company profile
  ══════════════════════════════════════════════ */

  async function getPublicStats(sampleWindow = 200) {
    const samples = await getAllSamples(sampleWindow);
    if (!samples.length) {
      return { totalSamples: 0, locations: 0, contributors: 0,
               species: 0, avgScore: 0, healthy: 0, latest: null };
    }
    const scores = samples.map(s => s.healthScore);
    return {
      totalSamples: samples.length,
      locations:    _uniq(samples.map(s => s.locationName)).length,
      contributors: _uniq(samples.map(s => s.uid)).length,
      species:      _uniq(samples.flatMap(s => s.species)).length,
      avgScore:     Math.round(scores.reduce((a, b) => a + b, 0) / scores.length),
      healthy:      samples.filter(s => s.healthLabel === 'Baik').length,
      latest:       samples[0],
    };
  }

  return {
    SCHEMA_VERSION, COL, LEVELS,
    /* samples */
    saveSample, getSamples, getAllSamples, getSample, deleteSample,
    /* users */
    getUserProfile, updateUserProfile, awardBadge, syncProgress, levelForPoints,
    /* konten */
    getArticles, getArticle, searchArticles, getSpeciesList, getSpecies,
    /* company profile */
    submitContact, getPublicStats,
    /* helper terbuka (dipakai UI & test) */
    _calcHealthScore, _healthLabel, pesanGalat, _perkecilFoto,
  };
})();
