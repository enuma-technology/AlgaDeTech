/* ================================================================
   AlgaDeTech — Vision Module (client-side)
   1. analyzeWater()   — analisis kekeruhan & kualitas air NYATA
                         (berjalan tanpa model AI apa pun)
   2. loadModel()      — muat model YOLOv8 (ONNX) dari /models bila ada
   3. detectSpecies()  — inference spesies di browser (tanpa server/Blaze)
   4. buildResult()    — gabungkan jadi hasil scan lengkap
   ================================================================ */

const Vision = (() => {

  const MODEL_URL   = '/models/algae-yolov8m.onnx';
  const MODEL_META  = '/models/labels.json';   // { "names": ["Chlorella_sp", ...] }
  const INPUT_SIZE  = 640;
  let   _session    = null;
  let   _labels     = null;
  let   _modelTried = false;

  /* ══════════════════════════════════════════════════════════════
     1. ANALISIS AIR (kekeruhan, warna, partikel) — REAL CV
  ══════════════════════════════════════════════════════════════ */
  function analyzeWater(imgSource) {
    const S = 200;                          // downscale untuk analisis cepat
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(imgSource, 0, 0, S, S);
    const { data } = ctx.getImageData(0, 0, S, S);

    let sumR = 0, sumG = 0, sumB = 0, sumL = 0, sumL2 = 0;
    const n = S * S;

    /* Luminance array untuk analisis tepi */
    const lum = new Float32Array(n);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = l;
      sumR += r; sumG += g; sumB += b;
      sumL += l; sumL2 += l * l;
    }

    const meanR = sumR / n, meanG = sumG / n, meanB = sumB / n;
    const meanL = sumL / n;
    const varL  = Math.max(0, sumL2 / n - meanL * meanL);
    const stdL  = Math.sqrt(varL);          // kontras global

    /* Edge density (Sobel sederhana) — air keruh = tepi lemah */
    let edgeSum = 0;
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const idx = y * S + x;
        const gx = lum[idx - 1]     - lum[idx + 1];
        const gy = lum[idx - S]     - lum[idx + S];
        edgeSum += Math.sqrt(gx * gx + gy * gy);
      }
    }
    const edgeDensity = edgeSum / ((S - 2) * (S - 2));   // 0..~100

    /* ── Metrik turunan ─────────────────────────────────────── */
    const total     = meanR + meanG + meanB + 1e-6;
    const greenRatio = meanG / total;                    // 0..1
    const brownness  = (meanR + meanG) / 2 - meanB;      // sedimen coklat: R,G tinggi B rendah
    const brightness = meanL / 255;                      // 0..1

    /* Kekeruhan (turbidity index 0..100):
       air keruh cenderung: tepi lemah + kontras rendah + kecerahan tinggi merata */
    const edgeScore     = clamp(edgeDensity / 18, 0, 1);      // makin tinggi = makin jernih
    const contrastScore = clamp(stdL / 60, 0, 1);            // makin tinggi = makin jernih
    const clarity01     = clamp(0.6 * edgeScore + 0.4 * contrastScore, 0, 1);
    const turbidityIndex = Math.round((1 - clarity01) * 100);

    /* Risiko blooming alga: dominan hijau + cukup terang */
    const bloomRisk = clamp((greenRatio - 0.34) * 6, 0, 1);  // 0.34≈netral

    /* Skor kejernihan air 0..100 */
    const clarityScore = Math.round(clarity01 * 100);

    /* Klasifikasi kekeruhan */
    let turbidity;
    if      (turbidityIndex < 25) turbidity = 'Jernih';
    else if (turbidityIndex < 50) turbidity = 'Keruh Ringan';
    else if (turbidityIndex < 75) turbidity = 'Keruh';
    else                          turbidity = 'Sangat Keruh';

    /* Dugaan warna dominan air */
    let colorCast = 'Netral';
    if (bloomRisk > 0.45)                 colorCast = 'Kehijauan (indikasi alga)';
    else if (brownness > 22)              colorCast = 'Kecoklatan (sedimen)';
    else if (brightness < 0.28)           colorCast = 'Gelap/pekat';

    return {
      clarityScore, turbidityIndex, turbidity,
      greenRatio: +greenRatio.toFixed(3),
      bloomRisk:  +bloomRisk.toFixed(3),
      brightness: +brightness.toFixed(3),
      brownness:  Math.round(brownness),
      colorCast,
      meanRGB: [Math.round(meanR), Math.round(meanG), Math.round(meanB)],
    };
  }

  /* ══════════════════════════════════════════════════════════════
     2. MUAT MODEL YOLOv8 (ONNX Runtime Web) — opsional
  ══════════════════════════════════════════════════════════════ */
  async function loadModel() {
    if (_session) return _session;
    if (_modelTried) return null;
    _modelTried = true;

    try {
      /* Cek keberadaan model dulu supaya tidak error bila belum diunggah */
      const head = await fetch(MODEL_URL, { method: 'HEAD' });
      if (!head.ok) { console.info('[Vision] Model belum tersedia — mode analisis air.'); return null; }

      if (typeof ort === 'undefined') {
        await _loadScript('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.19.2/dist/ort.min.js');
      }
      ort.env.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.19.2/dist/';

      _session = await ort.InferenceSession.create(MODEL_URL, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all',
      });

      try {
        const meta = await fetch(MODEL_META);
        if (meta.ok) _labels = (await meta.json()).names;
      } catch {}

      console.info('[Vision] Model YOLOv8 dimuat. Kelas:', _labels?.length ?? '?');
      return _session;
    } catch (err) {
      console.warn('[Vision] Gagal memuat model:', err.message);
      _session = null;
      return null;
    }
  }

  /* ══════════════════════════════════════════════════════════════
     3. DETEKSI SPESIES (YOLOv8 decode + NMS di browser)
  ══════════════════════════════════════════════════════════════ */
  async function detectSpecies(imgSource, confThres = 0.35, iouThres = 0.45) {
    const session = await loadModel();
    if (!session) return null;                 // tidak ada model → null

    /* Preprocess: resize 640x640, normalisasi, NCHW */
    const cv = document.createElement('canvas');
    cv.width = INPUT_SIZE; cv.height = INPUT_SIZE;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(imgSource, 0, 0, INPUT_SIZE, INPUT_SIZE);
    const { data } = ctx.getImageData(0, 0, INPUT_SIZE, INPUT_SIZE);

    const area = INPUT_SIZE * INPUT_SIZE;
    const input = new Float32Array(area * 3);
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      input[p]            = data[i]     / 255;   // R
      input[p + area]     = data[i + 1] / 255;   // G
      input[p + area * 2] = data[i + 2] / 255;   // B
    }

    const tensor = new ort.Tensor('float32', input, [1, 3, INPUT_SIZE, INPUT_SIZE]);
    const feeds  = { [session.inputNames[0]]: tensor };
    const out    = await session.run(feeds);
    const output = out[session.outputNames[0]];

    /* Deteksi tipe model dari bentuk output:
       - Klasifikasi (YOLOv8-cls): dims = [1, nc]        → 1 gambar = 1 spesies dominan
       - Deteksi     (YOLOv8):     dims = [1, 4+nc, 8400] → banyak objek + kotak */
    if (output.dims.length === 2) {
      return _decodeClassify(output, confThres);
    }

    /* YOLOv8 output: [1, 4+nc, 8400] → transpose ke [8400, 4+nc] */
    const [_, ch, na] = output.dims;   // ch = 4 + numClasses
    const nc = ch - 4;
    const d  = output.data;

    const boxes = [];
    for (let i = 0; i < na; i++) {
      /* cari kelas dengan skor tertinggi */
      let best = 0, bestC = 0;
      for (let c = 0; c < nc; c++) {
        const s = d[(4 + c) * na + i];
        if (s > best) { best = s; bestC = c; }
      }
      if (best < confThres) continue;
      const cx = d[i], cy = d[na + i], w = d[2 * na + i], h = d[3 * na + i];
      boxes.push({ x: cx - w / 2, y: cy - h / 2, w, h, score: best, cls: bestC });
    }

    const kept = _nms(boxes, iouThres);

    /* Agregasi per kelas */
    const counts = {}, confs = {};
    kept.forEach(b => {
      const name = _labels?.[b.cls] ?? `class_${b.cls}`;
      counts[name] = (counts[name] || 0) + 1;
      (confs[name] = confs[name] || []).push(b.score);
    });

    const species = [], countArr = [], confArr = [];
    Object.keys(counts)
      .sort((a, b) => counts[b] - counts[a])
      .forEach(name => {
        species.push(name);
        countArr.push(counts[name]);
        confArr.push(+(confs[name].reduce((x, y) => x + y, 0) / confs[name].length).toFixed(3));
      });

    return { species, counts: countArr, confidences: confArr, totalDetected: kept.length };
  }

  /* Decode model KLASIFIKASI (YOLOv8-cls): output [1, nc] berisi probabilitas.
     Ambil kelas di atas ambang (atau top-3). Karena 1 gambar = komposisi 1 bidang
     mikroskop, jumlah "sel" didekati dari proporsi probabilitas. */
  function _decodeClassify(output, thres) {
    const probs = output.data;
    const nc    = probs.length;

    /* Softmax bila output belum ternormalisasi */
    let sum = 0; for (let i = 0; i < nc; i++) sum += probs[i];
    let p = probs;
    if (Math.abs(sum - 1) > 0.05) {
      const exps = Array.from(probs, v => Math.exp(v));
      const es = exps.reduce((a, b) => a + b, 0);
      p = exps.map(v => v / es);
    }

    /* Urutkan & ambil kandidat teratas */
    const idx = Array.from({ length: nc }, (_, i) => i).sort((a, b) => p[b] - p[a]);
    const top = idx.filter(i => p[i] >= Math.max(0.12, thres * 0.4)).slice(0, 3);
    const chosen = top.length ? top : [idx[0]];

    const species = [], counts = [], confidences = [];
    chosen.forEach(i => {
      species.push(_labels?.[i] ?? `class_${i}`);
      counts.push(Math.max(1, Math.round(p[i] * 100)));   // proporsi → dugaan kelimpahan
      confidences.push(+p[i].toFixed(3));
    });

    return { species, counts, confidences, totalDetected: counts.reduce((a, b) => a + b, 0), mode: 'classify' };
  }

  /* ══════════════════════════════════════════════════════════════
     4. GABUNGKAN → hasil scan lengkap (3 output)
  ══════════════════════════════════════════════════════════════ */
  async function buildResult(imgSource, loc, coords, speciesDB) {
    const water = analyzeWater(imgSource);
    let detection = null;
    try { detection = await detectSpecies(imgSource); } catch (e) { console.warn(e); }

    const hasSpecies = detection && detection.species.length > 0;

    /* Shannon H' dari komposisi spesies (bila ada) */
    let shannonH = 0, eutrophicFlag = false, dominantGenus = null;
    if (hasSpecies) {
      const total = detection.counts.reduce((a, b) => a + b, 0);
      shannonH = -detection.counts.reduce((acc, c) => {
        const p = c / total; return acc + (p > 0 ? p * Math.log(p) : 0);
      }, 0);
      shannonH = +shannonH.toFixed(3);
      dominantGenus = _genusOf(detection.species[0]);
      /* Flag eutrofik: genus cyano/euglena dominan >60% */
      const eutroNames = ['Microcystis', 'Euglena', 'Anabaena', 'Oscillatoria', 'Phacus'];
      const eutroCount = detection.species.reduce((s, name, i) =>
        eutroNames.some(e => name.toLowerCase().includes(e.toLowerCase())) ? s + detection.counts[i] : s, 0);
      eutrophicFlag = (eutroCount / total) > 0.6;
    }

    /* ── River Health Score ─────────────────────────────────────
       Gabungan: kualitas air (kekeruhan+bloom) + ekologi (Shannon) */
    const waterHealth = _waterHealthScore(water);
    let healthScore, source;
    if (hasSpecies) {
      const ecoScore = _ecoScore(shannonH, detection.species.length, eutrophicFlag);
      healthScore = Math.round(0.55 * ecoScore + 0.45 * waterHealth);
      source = 'ai+air';
    } else {
      healthScore = waterHealth;
      source = 'air';
    }
    if (eutrophicFlag) healthScore = Math.max(5, healthScore - 10);
    healthScore = clamp(healthScore, 0, 100);
    const healthLabel = _healthLabel(healthScore);

    /* ── Deskripsi spesies dari Firestore ───────────────────────── */
    const descriptions = {};
    if (hasSpecies && speciesDB) {
      detection.species.forEach(name => {
        const match = _matchSpecies(name, speciesDB);
        if (match) descriptions[name] = {
          desc: match.desc, klass: match.klass,
          status: match.status, indicator: match.indicator, habitat: match.habitat,
        };
      });
    }

    return {
      locationName: loc, coords,
      // 1) Health score
      healthScore, healthLabel, source,
      shannonH, eutrophicFlag, dominantGenus,
      // 2) Spesies
      species:      hasSpecies ? detection.species     : [],
      counts:       hasSpecies ? detection.counts      : [],
      confidences:  hasSpecies ? detection.confidences : [],
      totalDetected: hasSpecies ? detection.totalDetected : 0,
      // 3) Deskripsi
      descriptions,
      // Analisis air (selalu ada)
      water,
    };
  }

  /* ══════════════════════════════════════════════════════════════
     Helper internal
  ══════════════════════════════════════════════════════════════ */
  function _waterHealthScore(w) {
    /* Air jernih & tanpa bloom = sehat */
    let s = w.clarityScore;                 // 0..100 dasar kejernihan
    s -= w.bloomRisk * 35;                   // penalti indikasi alga bloom
    if (w.colorCast.startsWith('Gelap')) s -= 8;
    return clamp(Math.round(s), 0, 100);
  }

  function _ecoScore(h, richness, eutro) {
    let hs;
    if      (h > 3) hs = 90;
    else if (h > 2) hs = 70 + (h - 2) * 20;
    else if (h > 1) hs = 50 + (h - 1) * 20;
    else            hs = h * 50;
    hs += clamp(richness / 20, 0, 1) * 8;
    if (eutro) hs -= 15;
    return clamp(Math.round(hs), 0, 100);
  }

  function _healthLabel(s) {
    if (s >= 80) return 'Baik';
    if (s >= 60) return 'Sedang';
    if (s >= 40) return 'Kurang Baik';
    return 'Perlu Perhatian';
  }

  function _genusOf(name) {
    return (name || '').replace(/_/g, ' ').split(' ')[0];
  }

  function _matchSpecies(detName, speciesDB) {
    const g = _genusOf(detName).toLowerCase();
    return speciesDB.find(s =>
      s.name?.toLowerCase().includes(g) ||
      detName.toLowerCase().includes((s.name || '').split(' ')[0].toLowerCase())
    );
  }

  function _nms(boxes, iouThres) {
    boxes.sort((a, b) => b.score - a.score);
    const keep = [];
    while (boxes.length) {
      const best = boxes.shift();
      keep.push(best);
      for (let i = boxes.length - 1; i >= 0; i--) {
        if (_iou(best, boxes[i]) > iouThres) boxes.splice(i, 1);
      }
    }
    return keep;
  }

  function _iou(a, b) {
    const x1 = Math.max(a.x, b.x), y1 = Math.max(a.y, b.y);
    const x2 = Math.min(a.x + a.w, b.x + b.w), y2 = Math.min(a.y + a.h, b.y + b.h);
    const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
    const uni = a.w * a.h + b.w * b.h - inter;
    return uni > 0 ? inter / uni : 0;
  }

  function _loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  return { analyzeWater, loadModel, detectSpecies, buildResult };
})();
