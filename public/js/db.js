/* ================================================================
   AlgaDeTech — Firestore CRUD Module
   Requires: firebase.js loaded first (provides db, storage)
   ================================================================ */

const DB = (() => {

  /* ══════════════════════════════════════════════
     SAMPLES
  ══════════════════════════════════════════════ */

  async function saveSample(uid, imageFile, detectionResult) {
    /* 1. Upload image to Storage */
    const sampleId  = db.collection('samples').doc().id;
    const storageRef = storage.ref(`samples/${uid}/${sampleId}.jpg`);
    await storageRef.put(imageFile);
    const imageUrl = await storageRef.getDownloadURL();

    /* 2. River Health Score — trust the Cloud Function's composite score when
       present (it factors dominance + richness); otherwise compute locally. */
    const healthScore = (typeof detectionResult.healthScore === 'number')
      ? detectionResult.healthScore
      : _calcHealthScore(detectionResult);
    const healthLabel = detectionResult.healthLabel || _healthLabel(healthScore);

    /* 3. Write to Firestore */
    const sampleData = {
      uid,
      sampleId,
      imageUrl,
      locationName:   detectionResult.locationName || 'Lokasi Tidak Diketahui',
      coords:         detectionResult.coords || null,
      timestamp:      firebase.firestore.FieldValue.serverTimestamp(),
      species:        detectionResult.species       || [],
      counts:         detectionResult.counts        || [],
      confidences:    detectionResult.confidences   || [],
      indicators:     detectionResult.indicators    || [],
      shannonH:       detectionResult.shannonH      || 0,
      healthScore:    healthScore,
      healthLabel:    healthLabel,
      dominantGenus:  detectionResult.dominantGenus || null,
      eutrophicFlag:  detectionResult.eutrophicFlag || false,
      totalDetected:  detectionResult.totalDetected || 0,
      water:          detectionResult.water   || null,
      source:         detectionResult.source  || 'air'
    };
    await db.collection('samples').doc(sampleId).set(sampleData);

    /* 4. Increment user stats */
    await db.collection('users').doc(uid).update({
      totalSamples: firebase.firestore.FieldValue.increment(1),
      points:       firebase.firestore.FieldValue.increment(10)
    });

    return sampleData;
  }

  async function getSamples(uid, limitCount = 20) {
    const snap = await db.collection('samples')
      .where('uid', '==', uid)
      .orderBy('timestamp', 'desc')
      .limit(limitCount)
      .get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function getAllSamples(limitCount = 50) {
    const snap = await db.collection('samples')
      .orderBy('timestamp', 'desc')
      .limit(limitCount)
      .get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function getSample(sampleId) {
    const snap = await db.collection('samples').doc(sampleId).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async function deleteSample(sampleId, uid) {
    const sample = await getSample(sampleId);
    if (sample && sample.uid === uid) {
      await db.collection('samples').doc(sampleId).delete();
      try {
        await storage.ref(`samples/${uid}/${sampleId}.jpg`).delete();
      } catch {}
    }
  }

  /* ══════════════════════════════════════════════
     USER PROFILE
  ══════════════════════════════════════════════ */

  async function getUserProfile(uid) {
    const snap = await db.collection('users').doc(uid).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async function updateUserProfile(uid, data) {
    await db.collection('users').doc(uid).update(data);
  }

  async function awardBadge(uid, badgeId) {
    await db.collection('users').doc(uid).update({
      badges: firebase.firestore.FieldValue.arrayUnion(badgeId)
    });
  }

  /* ══════════════════════════════════════════════
     ARTICLES (Literasi)
  ══════════════════════════════════════════════ */

  async function getArticles(category = null, limitCount = 20) {
    let q = db.collection('articles').orderBy('createdAt', 'desc').limit(limitCount);
    if (category) q = db.collection('articles').where('category', '==', category).limit(limitCount);
    const snap = await q.get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function getArticle(id) {
    const snap = await db.collection('articles').doc(id).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  async function searchArticles(query) {
    /* Firestore doesn't support full-text search; filter client-side for now */
    const snap = await db.collection('articles').limit(100).get();
    const q = query.toLowerCase();
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .filter(a => a.title?.toLowerCase().includes(q) || a.tags?.some(t => t.toLowerCase().includes(q)));
  }

  /* ══════════════════════════════════════════════
     SPECIES
  ══════════════════════════════════════════════ */

  async function getSpeciesList() {
    const snap = await db.collection('species').orderBy('name').get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  }

  async function getSpecies(id) {
    const snap = await db.collection('species').doc(id).get();
    return snap.exists ? { id: snap.id, ...snap.data() } : null;
  }

  /* ══════════════════════════════════════════════
     HELPERS — health score calculation
  ══════════════════════════════════════════════ */

  function _calcHealthScore(result) {
    const h = result.shannonH || 0;
    let hScore;
    if      (h > 3)    hScore = 90;
    else if (h > 2)    hScore = 70 + (h - 2) * 20;
    else if (h > 1)    hScore = 50 + (h - 1) * 20;
    else               hScore = h * 50;

    /* Penalize if eutrophic flag is raised */
    if (result.eutrophicFlag) hScore = Math.max(hScore - 15, 5);

    return Math.round(Math.min(100, Math.max(0, hScore)));
  }

  function _healthLabel(score) {
    if (score >= 80) return 'Baik';
    if (score >= 60) return 'Sedang';
    if (score >= 40) return 'Kurang Baik';
    return 'Perlu Perhatian';
  }

  return {
    saveSample, getSamples, getAllSamples, getSample, deleteSample,
    getUserProfile, updateUserProfile, awardBadge,
    getArticles, getArticle, searchArticles,
    getSpeciesList, getSpecies,
    _calcHealthScore, _healthLabel
  };
})();
