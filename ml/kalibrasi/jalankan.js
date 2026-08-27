/* Menjalankan _analyzePixels() dari public/js/vision.js YANG ASLI di Node.
   Tidak ada salinan logika di sini — kalau vision.js berubah, uji ini ikut
   berubah. Piksel masuk lewat stdin sebagai RGBA mentah (lihat kalibrasi.py).

   Pakai:  node jalankan.js <ukuran> [mode] < gambar.rgba
   mode: 'mikroskop' (baku) | 'makro'                        */

const fs   = require('fs');
const path = require('path');
const VISION = path.join(__dirname, '..', '..', 'public', 'js', 'vision.js');

/* vision.js adalah IIFE yang hanya mengekspor API publiknya. Untuk menguji
   inti analisis, isi IIFE dijalankan ulang dengan `document` distub lalu
   fungsi internalnya diekspor. */
function muatVision() {
  const src = fs.readFileSync(VISION, 'utf8');
  const awal = src.indexOf('const Vision = (() => {');
  if (awal < 0) throw new Error('Pola IIFE tidak ditemukan di vision.js');
  const isiMulai = src.indexOf('{', awal) + 1;
  /* Jangkar ke BENTUK baris ekspornya, bukan ke nama fungsi tertentu.
     Versi lama mencari 'return { analyzeWater'; begitu urutan ekspor di
     vision.js berubah, lastIndexOf mengembalikan -1 dan seluruh berkas
     ikut terpotong sehingga harness mati dengan galat sintaks. */
  const cocok = src.match(/\n  return \{[^{}]*\};\s*\n\}\)\(\);/);
  if (!cocok) throw new Error('Baris return API publik tidak ditemukan di vision.js');
  const isiAkhir = cocok.index;

  const stub = `
    const document = { createElement: () => ({ getContext: () => ({}) }) };
    const fetch = () => Promise.reject(new Error('luring'));
  `;
  const ekspor = '\n; return { _analyzePixels, _analyzeMacro, _detectFov, _percentile, CAL, ANALYSIS_SIZE };';
  return new Function(stub + src.slice(isiMulai, isiAkhir) + ekspor)();
}

const V = muatVision();

if (process.argv[2] === '--ukuran') {          // dipakai kalibrasi.py
  process.stdout.write(String(V.ANALYSIS_SIZE));
  process.exit(0);
}

const S    = parseInt(process.argv[2], 10) || V.ANALYSIS_SIZE;
const mode = process.argv[3] || 'mikroskop';
const buf  = fs.readFileSync(0);
const data = new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.length);
process.stdout.write(JSON.stringify(V._analyzePixels(data, S, mode)));
