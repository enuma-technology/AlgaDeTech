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
     1. ANALISIS AIR — kekeruhan, materi tersuspensi, warna

     Kekeruhan diukur dari CAKUPAN MATERI TERSUSPENSI, bukan dari
     ketajaman gambar.

     Versi sebelumnya memakai kepadatan tepi + kontras sebagai ukuran
     kejernihan (`clarity = 0.6*edge + 0.4*contrast`). Pada foto foldscope
     justru partikel dan sel alga itulah yang menghasilkan tepi dan
     kontras, sehingga air yang penuh partikel terbaca "Jernih" — hasilnya
     terbalik. Sekarang setiap piksel dibandingkan dengan LATAR LOKAL-nya:
     piksel yang lebih gelap atau berbeda warna dari sekitarnya dihitung
     sebagai materi tersuspensi. Ukuran ini tahan terhadap perbedaan
     pencahayaan dan tidak bergantung pada tajam-tidaknya foto.
  ══════════════════════════════════════════════════════════════ */

  /* Dinaikkan dari 224 setelah pemotongan bidang pandang diterapkan:
     pada foto mikroskop, lingkaran okuler hanya mengisi ~42% bingkai,
     jadi memotongnya memangkas resolusi efektif air jadi separuh dan
     bakteri kecil ikut hilang saat penyusutan. 320 mengembalikannya
     dengan biaya ~2x piksel (masih 0,1 MP — sekali jalan per foto). */
  const ANALYSIS_SIZE = 320;

  /* Ambang kalibrasi dikumpulkan di satu tempat supaya bisa disetel ulang
     memakai foto lapangan tanpa menyentuh logikanya. */
  const CAL = {
    darkOnset:   0.055, darkFull:   0.170,  // deviasi gelap thd latar lokal
    chromaOnset: 10,    chromaFull: 34,     // deviasi warna thd latar lokal
    coverOnset:  0.035, coverFull:  0.30,   // cakupan materi → kekeruhan
    granFull:    0.16,                      // perimeter/luas: butiran halus
    fieldDim:    0.45,  fieldLit:   0.72,   // kecerahan latar → ciri foldscope
    brownOnset:  0.18,  brownFull:  0.55,   // kabut sedimen (relatif thd luma)
    greenOnset:  0.06,  greenFull:  0.30,   // kabut alga    (relatif thd luma)
    redOnset:    0.04,  redFull:    0.20,   // R unggul atas G → sedimen, bukan alga
    bloomCover:  0.12,  bloomFull:  0.55,   // cakupan piksel klorofil → bloom
    litLo:       0.75,  litHi:      0.93,   // bidang seterang ini ≠ air bersedimen
    flatEdge:    7,                         // di bawah ini = bidang tanpa detail
    hazeBright:  0.80,  hazeDark:   0.30,
    tooBright:   0.96,  tooDark:    0.14,

    /* Bidang pandang okuler (mikroskop & foldscope) */
    fovThresh:   0.30,                      // terang relatif thd persentil 92
    fovFull:     0.90,                      // ≥ ini terang → tak ada cincin
    fovMin:      0.08,                      // < ini terang → deteksi dianggap gagal
    fovShrink:   0.94,                      // kerut radius: buang rona tepi lensa
    fovRound:    0.80,                      // IoU minimum lingkaran vs daerah terang

    /* Jalur foto air langsung (cahaya pantul) — lihat _analyzeMacro */
    mSatClear:   0.85,  mSatTurbid: 0.25,   // saturasi air ÷ saturasi wadah
    mDetailLo:   1.00,  mDetailHi:  4.50,   // detail bawah permukaan
    mGreenBlue:  25,    mGreenBlueF: 90,    // G unggul atas B → daun/alga
    mGreenRed:  -30,    mGreenRedF:  -5,    // toleransi hijau-KEKUNINGAN
    mGreenSat:   0.15,  mGreenSatF: 0.35,   // harus benar-benar berwarna
    mAlgaeSeen:  0.005,                     // cakupan minimum → "alga terlihat"
  };

  const _ramp = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0, 1);
  /* "Salah satu cukup, beberapa menguatkan" — OR probabilistik */
  const _or = (...xs) => 1 - xs.reduce((acc, x) => acc * (1 - clamp(x, 0, 1)), 1);

  /* `mode` menentukan fisika yang dipakai:
       'mikroskop' (baku) — cahaya TEMBUS: partikel jadi bintik gelap di
                            bidang terang. Di sini banyak detail = kotor.
       'makro'            — cahaya PANTUL: foto air langsung di wadah/sungai.
                            Di sini justru banyak detail = JERNIH, karena
                            dasar wadah masih terlihat.
     Hubungan detail↔kekeruhan berlawanan arah, jadi keduanya tidak bisa
     ditangani satu rumus. Penentuan otomatis sudah dicoba lewat saturasi,
     ragam skala kasar, dan keseragaman bidang terang — tidak ada yang
     memisahkan dengan andal, karena itu jenis foto DIPILIH pengguna. */
  function analyzeWater(imgSource, mode) {
    const S  = ANALYSIS_SIZE;
    const cv = document.createElement('canvas');
    cv.width = S; cv.height = S;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(imgSource, 0, 0, S, S);
    return _analyzePixels(ctx.getImageData(0, 0, S, S).data, S, mode);
  }

  /* Inti analisis, terpisah dari canvas supaya bisa diuji langsung. */
  function _analyzePixels(data, S, mode) {
    if (mode === 'makro') return _analyzeMacro(data, S);
    const n   = S * S;
    const lum = new Float32Array(n);
    const cr  = new Float32Array(n);          // R − luma
    const cb  = new Float32Array(n);          // B − luma

    for (let i = 0, p = 0; p < n; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      lum[p] = l; cr[p] = r - l; cb[p] = b - l;
    }

    /* ── Bidang pandang okuler ─────────────────────────────────
       Foto mikroskop dan foldscope memperlihatkan LINGKARAN TERANG
       (bidang pandang) di atas latar hitam. Latar hitam itu bukan air.
       Bila ikut dihitung, setiap piksel gelap di sana terbaca sebagai
       materi tersuspensi — pada dua foto mikroskop uji, 87–92% sinyal
       partikel ternyata berasal dari cincin hitam, sehingga foto apa
       pun berujung "Sangat Keruh". Semua statistik di bawah karena itu
       dibatasi pada bagian DALAM lingkaran. */
    const fov = _detectFov(lum, S);
    const m   = fov.mask;                     // null = pakai seluruh bingkai
    const nF  = fov.count;

    let sumR = 0, sumG = 0, sumB = 0, sumL = 0, sumL2 = 0, greenPx = 0;

    for (let i = 0, p = 0; p < n; i += 4, p++) {
      if (m && !m[p]) continue;
      const r = data[i], g = data[i + 1], b = data[i + 2], l = lum[p];
      sumR += r; sumG += g; sumB += b; sumL += l; sumL2 += l * l;
      /* Piksel hijau = G unggul atas R maupun B (ciri klorofil) */
      /* Klorofil di bawah cahaya tembus tampak KUNING-HIJAU: G tinggi,
         B rendah, R ikut tinggi. Syarat lama `g > max(r,b)` karena itu
         hampir tak pernah terpenuhi — pada foto alga hijau asli hanya 20%
         piksel yang lolos. Yang dipakai sekarang: G unggul atas rata-rata
         R dan B, diredam bila R justru mendominasi (itu ciri sedimen). */
      greenPx += _ramp(g - (r + b) / 2, 8, 40) * _ramp(g - r, -8, 4);
    }

    const meanR = sumR / nF, meanG = sumG / nF, meanB = sumB / nF;
    const meanL = sumL / nF;
    const stdL  = Math.sqrt(Math.max(0, sumL2 / nF - meanL * meanL));
    const brightness = meanL / 255;

    /* ── Tepi (Sobel ringkas) ──────────────────────────────────
       Dipakai HANYA untuk mengenali bidang tanpa detail (kabut/susu),
       bukan lagi sebagai ukuran kejernihan. */
    let edgeSum = 0, edgeN = 0;
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const i = y * S + x;
        /* Lompatan bidang→hitam di tepi lensa bukan tepi objek */
        if (m && !(m[i] && m[i - 1] && m[i + 1] && m[i - S] && m[i + S])) continue;
        const gx = lum[i - 1] - lum[i + 1];
        const gy = lum[i - S] - lum[i + S];
        edgeSum += Math.sqrt(gx * gx + gy * gy);
        edgeN++;
      }
    }
    const edgeDensity = edgeN ? edgeSum / edgeN : 0;

    /* ── Latar lokal ───────────────────────────────────────────
       Jendela sedikit lebih besar dari ukuran sel/partikel: apa pun
       yang lebih besar dari jendela dianggap latar (dasar sungai,
       hamparan air), sedangkan objek kecil menonjol sebagai materi
       tersuspensi. Ini yang membuat ukuran tahan gradien cahaya. */
    const R = Math.max(4, Math.round(S / 16));
    /* Piksel di luar bidang diisi rata-rata bidang. Kalau dibiarkan hitam,
       latar lokal di pinggir lingkaran ikut anjlok dan seluruh tepi bidang
       terbaca sebagai partikel. */
    const bgL  = _boxMean(_fillOutside(lum, m, meanL),         S, R);
    const bgCr = _boxMean(_fillOutside(cr,  m, meanR - meanL), S, R);
    const bgCb = _boxMean(_fillOutside(cb,  m, meanB - meanL), S, R);

    /* Kecerahan bidang diukur dari persentil 92, BUKAN rata-rata.
       Foto foldscope selalu gelap di tepi (vignette); rata-rata ikut
       turun dan dulu membuat foto bersih dinilai berkabut. Persentil 92
       mewakili terang lampu yang sebenarnya dan tidak terpengaruh
       vignette. */
    const refL = Math.max(_percentile(lum, 0.92, m), 12);
    const fieldBrightness = refL / 255;

    const mask = new Uint8Array(n);
    let cover = 0;

    for (let p = 0; p < n; p++) {
      if (m && !m[p]) continue;
      const ref    = Math.max(bgL[p], 12);
      const dark   = (ref - lum[p]) / ref;                       // relatif
      const chroma = Math.hypot(cr[p] - bgCr[p], cb[p] - bgCb[p]);
      const score  = Math.max(_ramp(dark,   CAL.darkOnset,   CAL.darkFull),
                              _ramp(chroma, CAL.chromaOnset, CAL.chromaFull));
      cover += score;
      if (score > 0.5) mask[p] = 1;
    }
    cover /= nF;

    /* ── Butiran (granularity) ─────────────────────────────────
       Kekeruhan sejati = BANYAK penghambur cahaya kecil. Satu bidang
       gelap yang luas (mis. bayangan atau dasar sungai) punya keliling
       kecil dibanding luasnya; kerumunan partikel halus punya keliling
       besar. Rasio keliling/luas memisahkan keduanya. */
    let area = 0, perim = 0;
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const i = y * S + x;
        if (!mask[i]) continue;
        area++;
        /* Tepi lingkaran okuler bukan tepi objek — jangan dihitung */
        if (m && !(m[i - 1] && m[i + 1] && m[i - S] && m[i + S])) continue;
        if (!mask[i - 1] || !mask[i + 1] || !mask[i - S] || !mask[i + S]) perim++;
      }
    }
    const gran = area > 0 ? _ramp(perim / area, 0.02, CAL.granFull) : 0;

    /* ── Latar bidang ──────────────────────────────────────────
       Pada foldscope (cahaya tembus) latar di antara partikel selalu
       TERANG dan rata — itulah lampu yang menembus preparat. Pada foto
       pemandangan biasa, "latar" justru bernada tengah. Semakin jauh
       dari ciri foldscope, semakin kecil bobot hitungan partikel, supaya
       batu di dasar sungai tidak dikira materi tersuspensi. */
    let bgSum = 0, bgN = 0;
    for (let p = 0; p < n; p++) {
      if (mask[p] || (m && !m[p])) continue;
      bgSum += lum[p]; bgN++;
    }
    const fieldBright = bgN ? bgSum / bgN / 255 : brightness;
    const fieldGate   = 0.35 + 0.65 * _ramp(fieldBright, CAL.fieldDim, CAL.fieldLit);

    /* Bidang gelap yang luas hanya dihitung sebagian */
    const effCover = cover * (0.35 + 0.65 * gran) * fieldGate;

    /* ── Sinyal warna ──────────────────────────────────────────
       Selisih kanal dinormalkan terhadap luma. Selisih absolut ikut
       membesar begitu foto makin terang, sehingga foldscope bersih
       berlampu hangat dulu terbaca "kecoklatan (sedimen)". */
    const totalRGB    = meanR + meanG + meanB + 1e-6;
    const greenRatio  = meanG / totalRGB;

    /* `(R+G)/2 − B` itu sumbu KUNING–biru, bukan coklat. Alga hijau di
       bawah lampu mikroskop juga kuning (R dan G sama-sama tinggi, B
       rendah), sehingga dulu ikut terbaca "kecoklatan (sedimen)" dan
       risiko bloom-nya nol. Pembedanya ada di R lawan G: sedimen coklat
       selalu R > G, klorofil tidak pernah. */
    const yellowness  = ((meanR + meanG) / 2 - meanB) / Math.max(meanL, 1);
    const redness     = (meanR - meanG) / Math.max(meanL, 1);
    const brownness   = yellowness * _ramp(redness, CAL.redOnset, CAL.redFull);
    const greenExcess = (meanG - (meanR + meanB) / 2) / Math.max(meanL, 1);
    const greenCover  = greenPx / n;

    /* Bidang yang sangat terang tidak mungkin air bersedimen — itu
       cuma rona lampu. Jalur sedimen diredam sesuai terang bidang. */
    const litGate = 1 - _ramp(fieldBrightness, CAL.litLo, CAL.litHi);

    /* ── Tiga jalur menuju "keruh" ─────────────────────────────
       1. materi tersuspensi   → foto foldscope / mikroskop
       2. kabut warna          → sedimen coklat / air hijau pekat
       3. bidang rata & redup  → air susu/berkabut tanpa detail      */
    const tParticle = _ramp(effCover, CAL.coverOnset, CAL.coverFull);
    const tColor    = _or(_ramp(brownness,   CAL.brownOnset, CAL.brownFull) * litGate,
                          _ramp(greenExcess, CAL.greenOnset, CAL.greenFull));
    const flatness  = 1 - _ramp(edgeDensity, 1.5, CAL.flatEdge);
    const tHaze     = flatness *
                      _ramp(CAL.hazeBright - fieldBrightness, 0, CAL.hazeBright - CAL.hazeDark);

    const turbidity01    = clamp(_or(tParticle, tColor * 0.9, tHaze * 0.85), 0, 1);
    const turbidityIndex = Math.round(turbidity01 * 100);
    const clarityScore   = 100 - turbidityIndex;

    let turbidity;
    if      (turbidityIndex < 25) turbidity = 'Jernih';
    else if (turbidityIndex < 50) turbidity = 'Keruh Ringan';
    else if (turbidityIndex < 75) turbidity = 'Keruh';
    else                          turbidity = 'Sangat Keruh';

    /* ── Risiko bloom ──────────────────────────────────────────
       Bukan sekadar rasio hijau rata-rata (mudah tertipu white-balance),
       melainkan seberapa luas bidang benar-benar didominasi klorofil. */
    /* Ambang greenExcess di sini pernah tertinggal pada skala LAMA (8–45,
       selisih kanal mentah) setelah nilainya dinormalkan terhadap luma
       (kini 0–0,5). Akibatnya suku ini selalu nol dan bloom hijau pekat
       pun terbaca berisiko 0. Sekarang memakai ambang yang sama dengan
       jalur warna. */
    const bloomRisk = clamp(_or(_ramp(greenCover,  CAL.bloomCover, CAL.bloomFull),
                                _ramp(greenExcess, CAL.greenOnset, CAL.greenFull) * 0.8),
                            0, 1);

    /* ── Mutu foto ─────────────────────────────────────────────
       Foto terlalu gelap/terang atau bidang kosong tidak boleh
       dilaporkan seolah-olah hasilnya pasti. */
    let quality = 'baik', qualityNote = null;
    if (fieldBrightness > CAL.tooBright && effCover < 0.02) {
      quality = 'kosong';
      qualityNote = 'Bidang pandang nyaris kosong — belum ada materi yang terlihat.';
    } else if (fieldBrightness > CAL.tooBright) {
      quality = 'silau';
      qualityNote = 'Foto terlalu terang (over-exposed). Kurangi cahaya lalu ulangi.';
    } else if (fieldBrightness < CAL.tooDark) {
      quality = 'gelap';
      qualityNote = 'Foto terlalu gelap untuk dianalisis. Tambah pencahayaan lalu ulangi.';
    } else if (stdL < 3 && flatness > 0.9) {
      quality = 'kabur';
      qualityNote = 'Foto nyaris tanpa detail — pastikan fokus foldscope sudah tepat.';
    }
    const confidence = quality === 'baik' ? 1
                     : quality === 'kosong' ? 0.5 : 0.35;

    /* ── Warna dominan ─────────────────────────────────────── */
    let colorCast = 'Netral';
    if      (bloomRisk > 0.45)                     colorCast = 'Kehijauan (indikasi alga)';
    else if (brownness > CAL.brownOnset && litGate > 0.4) colorCast = 'Kecoklatan (sedimen)';
    else if (fieldBrightness < 0.28)               colorCast = 'Gelap/pekat';

    return {
      clarityScore, turbidityIndex, turbidity,
      greenRatio: +greenRatio.toFixed(3),
      bloomRisk:  +bloomRisk.toFixed(3),
      brightness: +brightness.toFixed(3),
      brownness:  +brownness.toFixed(3),
      colorCast,
      meanRGB: [Math.round(meanR), Math.round(meanG), Math.round(meanB)],

      /* Metrik baru — berguna untuk menelusuri & mengkalibrasi ulang */
      mode: 'mikroskop',
      particleLoad: +effCover.toFixed(3),   // cakupan materi tersuspensi 0..1
      granularity:  +gran.toFixed(3),       // 1 = butiran halus, 0 = bidang luas
      algaeSeen: false, algaeCover: 0,
      quality, qualityNote, confidence,

      /* Kontribusi tiap jalur — dipakai saat menyetel ulang ambang CAL */
      signals: {
        particle:  +tParticle.toFixed(3),
        color:     +tColor.toFixed(3),
        haze:      +tHaze.toFixed(3),
        field:     +fieldBrightness.toFixed(3),
        fieldGate: +fieldGate.toFixed(3),
        edge:      +edgeDensity.toFixed(2),
        /* Bidang pandang okuler: terdeteksi? seberapa luas dari bingkai? */
        fov:       fov.circular,
        fovFrac:   +(nF / n).toFixed(3),
        fovIou:    fov.iou != null ? +fov.iou.toFixed(3) : null,
      },
    };
  }

  /* ══════════════════════════════════════════════════════════════
     ANALISIS FOTO AIR LANGSUNG (cahaya pantul)

     Foto air di ember/sungai tidak bisa diukur dengan rumus mikroskop.
     Di sana kekeruhan tampak sebagai BINTIK GELAP di bidang terang; di
     sini sebagai KEBURAMAN — air keruh menghamburkan cahaya balik
     sebelum sampai ke dasar, jadi permukaannya kelabu, rata, dan
     menutupi apa pun di bawahnya.

     Masalah utamanya: warna wadah. Air jernih di ember PUTIH sama
     kelabunya dengan air keruh, sehingga saturasi mutlak tidak bisa
     dipakai — sudah diuji dan gagal. Yang dipakai karena itu adalah
     saturasi air DIBANDING saturasi wadahnya: air jernih meneruskan
     warna wadah, air keruh tidak. Perbandingan ini menghapus pengaruh
     warna wadah dengan sendirinya.

     Batas kejujuran: tanpa pola acuan berjarak tetap (tabung kekeruhan
     atau cakram Secchi), hasilnya tetap PERKIRAAN. Kedalaman air, sudut
     kamera, dan pantulan langit semuanya ikut berpengaruh. Karena itu
     confidence-nya ditahan di 0,6 dan diberi catatan.
  ══════════════════════════════════════════════════════════════ */
  function _analyzeMacro(data, S) {
    const n = S * S;
    const lum = new Float32Array(n);
    const sat = new Float32Array(n);

    let sumR = 0, sumG = 0, sumB = 0;
    for (let i = 0, p = 0; p < n; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      lum[p] = 0.299 * r + 0.587 * g + 0.114 * b;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      sat[p] = mx > 0 ? (mx - mn) / mx : 0;
      sumR += r; sumG += g; sumB += b;
    }

    /* ── Wilayah air ───────────────────────────────────────────
       Elips tengah ±40% luas bingkai: pengguna mengarahkan kamera ke
       airnya, wadah jatuh di pinggir. Ini penting — pada foto uji, 57%
       bingkai ternyata ember biru, sehingga seluruh statistik warna
       menggambarkan embernya, bukan airnya. */
    const cx = S / 2, cy = S / 2, rx = S * 0.36, ry = S * 0.36;
    const inEllipse = new Uint8Array(n);
    for (let y = 0, p = 0; y < S; y++) {
      const dy = (y - cy) / ry;
      for (let x = 0; x < S; x++, p++) {
        const dx = (x - cx) / rx;
        if (dx * dx + dy * dy <= 1) inEllipse[p] = 1;
      }
    }
    /* Buang sorot cahaya & bayangan pekat — keduanya bukan air */
    const loL = _percentile(lum, 0.05, inEllipse);
    const hiL = _percentile(lum, 0.95, inEllipse);
    const water = new Uint8Array(n);
    let nW = 0;
    for (let p = 0; p < n; p++) {
      if (inEllipse[p] && lum[p] >= loL && lum[p] <= hiL) { water[p] = 1; nW++; }
    }
    if (!nW) { water.set(inEllipse); nW = n; }

    /* ── Saturasi air dibanding wadah ──────────────────────────
       Wadah diwakili persentil 90 saturasi seluruh bingkai — bagian
       paling berwarna yang ada. */
    const satWater  = _percentileF(sat, 0.50, water, 512);
    const satVessel = Math.max(_percentileF(sat, 0.90, null,  512), 0.05);
    const satRatio  = satWater / satVessel;
    const tRatio    = _ramp(CAL.mSatClear - satRatio, 0,
                            CAL.mSatClear - CAL.mSatTurbid);

    /* ── Detail bawah permukaan ────────────────────────────────
       Simpangan baku lokal 5x5, diambil MEDIAN-nya supaya daun atau
       buih yang mengapung di permukaan tidak mengangkat nilainya. */
    const detail = new Float32Array(n);
    for (let y = 2; y < S - 2; y++) {
      for (let x = 2; x < S - 2; x++) {
        const i = y * S + x;
        if (!water[i]) continue;
        let s = 0, s2 = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const v = lum[i + dy * S + dx]; s += v; s2 += v * v;
          }
        }
        const m = s / 25;
        detail[i] = Math.sqrt(Math.max(0, s2 / 25 - m * m));
      }
    }
    const detailMed = _percentileF(detail, 0.50, water, 256);
    const tDetail   = _ramp(CAL.mDetailHi - detailMed, 0,
                            CAL.mDetailHi - CAL.mDetailLo);

    /* Melihat tekstur di bawah permukaan adalah bukti LANGSUNG bahwa air
       tembus pandang, jadi ia membatalkan dugaan dari warna. Ini yang
       menyelamatkan wadah putih: di sana warna tidak membawa informasi
       apa pun, sehingga rasio saturasi sendirian menuduh air jernih
       sebagai keruh. */
    const seeThrough  = _ramp(detailMed, CAL.mDetailHi, CAL.mDetailHi * 1.6);
    const turbidity01 = clamp(_or(tRatio * (1 - 0.8 * seeThrough),
                                  tDetail * 0.75), 0, 1);
    const turbidityIndex = Math.round(turbidity01 * 100);
    const clarityScore   = 100 - turbidityIndex;

    let turbidity;
    if      (turbidityIndex < 25) turbidity = 'Jernih';
    else if (turbidityIndex < 50) turbidity = 'Keruh Ringan';
    else if (turbidityIndex < 75) turbidity = 'Keruh';
    else                          turbidity = 'Sangat Keruh';

    /* ── Alga / tumbuhan air yang terlihat ─────────────────────
       Lemna dan lumut di permukaan berwarna hijau KEKUNINGAN — pada
       foto uji meanRGB-nya [212,197,99], jadi R justru melebihi G. Uji
       klorofil mikroskop (`G−R > −8`) menolaknya mentah-mentah. Di sini
       G dibandingkan B (selisihnya besar, 98) dan toleransi G−R
       dilonggarkan, dengan syarat pikselnya memang berwarna. */
    let algae = 0;
    for (let i = 0, p = 0; p < n; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      algae += _ramp(g - b, CAL.mGreenBlue, CAL.mGreenBlueF)
             * _ramp(g - r, CAL.mGreenRed,  CAL.mGreenRedF)
             * _ramp(sat[p], CAL.mGreenSat, CAL.mGreenSatF);
    }
    const algaeCover = algae / n;
    const algaeSeen  = algaeCover > CAL.mAlgaeSeen;
    const bloomRisk  = clamp(_ramp(algaeCover, 0.02, 0.35), 0, 1);

    const meanR = sumR / n, meanG = sumG / n, meanB = sumB / n;
    const brightness = _percentileF(lum, 0.50, water, 256) / 255;

    let quality = 'baik';
    let qualityNote = 'Perkiraan dari foto air langsung — bukan hasil ' +
                      'mikroskop. Kedalaman air, warna wadah, dan cahaya ' +
                      'ikut berpengaruh.';
    if (brightness > CAL.tooBright) {
      quality = 'silau';
      qualityNote = 'Foto terlalu terang (over-exposed). Kurangi pantulan ' +
                    'langit lalu ulangi.';
    } else if (brightness < CAL.tooDark) {
      quality = 'gelap';
      qualityNote = 'Foto terlalu gelap untuk dianalisis. Tambah pencahayaan.';
    }

    let colorCast = 'Netral';
    if      (algaeSeen && bloomRisk > 0.35)  colorCast = 'Kehijauan (indikasi alga)';
    else if (meanR > meanB + 18)             colorCast = 'Kecoklatan (sedimen)';
    else if (brightness < 0.28)              colorCast = 'Gelap/pekat';

    return {
      clarityScore, turbidityIndex, turbidity,
      greenRatio: +(meanG / (meanR + meanG + meanB + 1e-6)).toFixed(3),
      bloomRisk:  +bloomRisk.toFixed(3),
      brightness: +brightness.toFixed(3),
      brownness:  0,
      colorCast,
      meanRGB: [Math.round(meanR), Math.round(meanG), Math.round(meanB)],

      mode: 'makro',
      particleLoad: 0,
      granularity:  0,
      algaeSeen, algaeCover: +algaeCover.toFixed(4),
      quality, qualityNote,
      /* Selalu di bawah 1: tanpa pola acuan berjarak tetap, angka ini
         perkiraan — bukan pengukuran. */
      confidence: quality === 'baik' ? 0.6 : 0.3,

      signals: {
        particle:  0,
        color:     0,
        haze:      +tDetail.toFixed(3),
        field:     +brightness.toFixed(3),
        fieldGate: 1,
        edge:      +detailMed.toFixed(2),
        fov:       false,
        fovFrac:   +(nW / n).toFixed(3),
        fovIou:    null,
        satWater:  +satWater.toFixed(3),
        satVessel: +satVessel.toFixed(3),
        satRatio:  +satRatio.toFixed(3),
      },
    };
  }

  /* Persentil untuk larik bernilai pecahan bebas: nilai dipetakan ke
     `bins` laras antara min dan maks yang teramati. */
  function _percentileF(src, q, mask, bins) {
    let lo = Infinity, hi = -Infinity, cnt = 0;
    for (let p = 0; p < src.length; p++) {
      if (mask && !mask[p]) continue;
      const v = src[p];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
      cnt++;
    }
    if (!cnt || !(hi > lo)) return cnt ? lo : 0;
    const hist = new Uint32Array(bins);
    const k = (bins - 1) / (hi - lo);
    for (let p = 0; p < src.length; p++) {
      if (mask && !mask[p]) continue;
      hist[Math.round((src[p] - lo) * k)]++;
    }
    const target = q * cnt;
    let acc = 0;
    for (let b = 0; b < bins; b++) {
      acc += hist[b];
      if (acc >= target) return lo + b / k;
    }
    return hi;
  }

  /* ── Deteksi bidang pandang okuler ───────────────────────────
     Mengembalikan { mask, count, circular }. `mask === null` berarti
     "pakai seluruh bingkai" — dipakai untuk foto air biasa, atau bila
     lingkaran tidak meyakinkan sehingga lebih aman tidak memotong apa pun.

     Ambangnya RELATIF terhadap terang bidang (persentil 92), bukan nilai
     mutlak, supaya mikroskop redup dan mikroskop terang sama-sama kena. */
  function _detectFov(lum, S) {
    const n   = S * S;
    const ref = Math.max(_percentile(lum, 0.92), 12);
    const thr = CAL.fovThresh * ref;

    let cnt = 0, sx = 0, sy = 0, sxx = 0, syy = 0;
    for (let y = 0, p = 0; y < S; y++) {
      for (let x = 0; x < S; x++, p++) {
        if (lum[p] > thr) { cnt++; sx += x; sy += y; sxx += x * x; syy += y * y; }
      }
    }

    /* Nyaris seluruh bingkai terang → tak ada cincin okuler (foto air
       biasa, atau kamera yang sudah memotong bidang). Terlalu sedikit
       yang terang → deteksi tidak dipercaya. Keduanya: jangan memotong. */
    if (cnt >= n * CAL.fovFull || cnt < n * CAL.fovMin) {
      return { mask: null, count: n, circular: false };
    }

    /* Bentuknya ELIPS, bukan lingkaran: canvas merentangkan foto 4:3 atau
       16:9 menjadi bujur sangkar, jadi bidang okuler yang bundar di kamera
       sampai di sini sudah gepeng. Sumbu diambil dari momen kedua (rasio)
       dipadu luas (skala) — lebih tahan daripada salah satunya saja.
       Sumbu dikerutkan sedikit karena tepi lensa menyisakan rona jingga
       (aberasi kromatik) yang akan terbaca sebagai deviasi warna. */
    const cx = sx / cnt, cy = sy / cnt;
    const sdx = Math.sqrt(Math.max(1, sxx / cnt - cx * cx));
    const sdy = Math.sqrt(Math.max(1, syy / cnt - cy * cy));
    const aspect = sdx / sdy;                       // a / b
    const b  = Math.sqrt(cnt / (Math.PI * aspect)) * CAL.fovShrink;
    const a  = aspect * b;
    const a2 = a * a, b2 = b * b;

    const mask = new Uint8Array(n);
    let inside = 0, both = 0, either = 0;
    for (let y = 0, p = 0; y < S; y++) {
      const dy = y - cy;
      for (let x = 0; x < S; x++, p++) {
        const dx     = x - cx;
        const disc   = (dx * dx) / a2 + (dy * dy) / b2 <= 1;
        const bright = lum[p] > thr;
        if (disc)           { mask[p] = 1; inside++; }
        if (disc && bright) both++;
        if (disc || bright) either++;
      }
    }

    /* Kebulatan: daerah terang harus BENAR-BENAR berupa lingkaran, bukan
       sekadar kebetulan luasnya cocok. Tanpa uji ini, foto sungai biasa
       yang separuhnya teduh juga akan dipotong jadi lingkaran dan sebagian
       airnya hilang dari hitungan. IoU rendah → jangan potong apa pun. */
    const iou = either ? both / either : 0;
    if (iou < CAL.fovRound || inside < n * CAL.fovMin) {
      return { mask: null, count: n, circular: false, iou };
    }

    return { mask, count: inside, circular: true, cx, cy, a, b, iou };
  }

  /* Salinan `src` dengan piksel di luar `mask` diganti `v`. mask null → apa adanya. */
  function _fillOutside(src, mask, v) {
    if (!mask) return src;
    const out = new Float32Array(src.length);
    for (let p = 0; p < src.length; p++) out[p] = mask[p] ? src[p] : v;
    return out;
  }

  /* Rata-rata kotak lewat citra integral — O(n), radius bebas. */
  function _boxMean(src, S, r) {
    const W  = S + 1;
    const ii = new Float64Array(W * W);
    for (let y = 0; y < S; y++) {
      let row = 0;
      for (let x = 0; x < S; x++) {
        row += src[y * S + x];
        ii[(y + 1) * W + (x + 1)] = ii[y * W + (x + 1)] + row;
      }
    }
    const out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) {
      const y0 = Math.max(0, y - r), y1 = Math.min(S - 1, y + r);
      for (let x = 0; x < S; x++) {
        const x0 = Math.max(0, x - r), x1 = Math.min(S - 1, x + r);
        const sum = ii[(y1 + 1) * W + (x1 + 1)] - ii[y0 * W + (x1 + 1)]
                  - ii[(y1 + 1) * W + x0]       + ii[y0 * W + x0];
        out[y * S + x] = sum / ((y1 - y0 + 1) * (x1 - x0 + 1));
      }
    }
    return out;
  }

  /* Persentil lewat histogram 256 bin (nilai 0..255). */
  /* Persentil lewat histogram 256 laras — O(n). `mask` opsional:
     bila diberikan, hanya piksel bermask yang ikut dihitung. */
  function _percentile(arr, q, mask) {
    const hist = new Uint32Array(256);
    let cnt = 0;
    for (let i = 0; i < arr.length; i++) {
      if (mask && !mask[i]) continue;
      hist[clamp(Math.round(arr[i]), 0, 255)]++; cnt++;
    }
    if (!cnt) return 0;
    const target = q * cnt;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= target) return v;
    }
    return 255;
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
  async function buildResult(imgSource, loc, coords, speciesDB, mode) {
    const water = analyzeWater(imgSource, mode);

    /* Model spesies dilatih atas citra mikroskop. Menjalankannya pada foto
       air langsung hanya menghasilkan tebakan yang meyakinkan tapi salah,
       jadi jalur itu dilewati — kejernihan tetap dilaporkan, dan alga yang
       kasatmata tetap ditandai lewat water.algaeSeen. */
    let detection = null;
    if (water.mode !== 'makro') {
      try { detection = await detectSpecies(imgSource); } catch (e) { console.warn(e); }
    }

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
