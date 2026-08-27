/* Menguji _waterHealthScore() dari public/js/vision.js YANG ASLI.

   Lahir dari bug nyata: penalti bloom DIKURANGKAN lalu dipotong di 0,
   sehingga setiap sampel buruk jatuh ke angka 0 yang sama persis dan
   label "Perlu Perhatian" praktis selalu menampilkan 0.               */

const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'vision.js'), 'utf8');
/* Jangkar ke baris ekspor terakhir IIFE, BUKAN ke nama fungsi tertentu.
   Versi lama mencari teks 'return { analyzeWater' — begitu urutan ekspor
   di vision.js berubah, lastIndexOf mengembalikan -1, potongannya jadi
   seluruh berkas, dan uji ini mati dengan galat sintaks yang sama sekali
   tidak menjelaskan sebabnya. */
function _akhirIIFE(src) {
  const m = src.match(/\n  return \{[^{}]*\};\s*\n\}\)\(\);/);
  if (!m) throw new Error('Baris ekspor IIFE tidak ditemukan di vision.js');
  return m.index;
}
const awal = src.indexOf('{', src.indexOf('const Vision = (() => {')) + 1;
const akhir = _akhirIIFE(src);
const V = new Function(`const document={createElement:()=>({getContext:()=>({})})};
  const fetch=()=>Promise.reject(new Error('x'));`
  + src.slice(awal, akhir) + '; return { _waterHealthScore, _healthLabel };')();

let gagal = 0;
const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };
const air = (clarityScore, bloomRisk, colorCast = 'Netral', quality = 'baik') =>
  ({ clarityScore, bloomRisk, colorCast, quality });

console.log('── Skor tidak runtuh ke nol ───────────────────────');
/* Empat sampel yang SEMUANYA menghasilkan 0 di versi lama. */
const buruk = [
  ['alga hijau mikroskop', air(0, 0.91, 'Kehijauan (indikasi alga)')],
  ['sedimen coklat',       air(5, 0.14, 'Kecoklatan (sedimen)')],
  ['baskom penuh alga',    air(15, 1.00, 'Kehijauan (indikasi alga)')],
  ['ember berkabut',       air(18, 0.02)],
];
const skor = buruk.map(([n, w]) => [n, V._waterHealthScore(w)]);
skor.forEach(([n, s]) => console.log(`      ${n.padEnd(22)} ${s}`));
cek('tidak ada yang persis 0', skor.every(([, s]) => s > 0));
cek('keempatnya berbeda satu sama lain',
    new Set(skor.map(([, s]) => s)).size === 4,
    skor.map(([, s]) => s).join(', '));
cek('urutannya masuk akal (makin keruh makin rendah)',
    skor[0][1] < skor[1][1] && skor[1][1] < skor[2][1] && skor[2][1] < skor[3][1]);

console.log('\n── Angka 0 hanya untuk foto yang tak terbaca ──────');
cek('foto sah terburuk tetap >= 1', V._waterHealthScore(air(0, 1)) >= 1);
for (const q of ['silau', 'gelap', 'kosong', 'kabur', 'tanpa-acuan']) {
  cek(`mutu "${q}" boleh 0`, V._waterHealthScore(air(0, 1, 'Netral', q)) === 0);
}

console.log('\n── Air jernih tidak ikut terpengaruh ──────────────');
cek('jernih sempurna = 100', V._waterHealthScore(air(100, 0)) === 100);
cek('jernih + sedikit alga masih tinggi', V._waterHealthScore(air(100, 0.1)) >= 90);
cek('setengah jernih tanpa alga = 50', V._waterHealthScore(air(50, 0)) === 50);

console.log('\n── Penalti hanya boleh menurunkan ─────────────────');
/* Bloom yang lebih berat tidak boleh menghasilkan skor lebih tinggi. */
let turun = true, sebelum = 101;
for (let b = 0; b <= 1.0001; b += 0.1) {
  const s = V._waterHealthScore(air(60, b));
  if (s > sebelum) turun = false;
  sebelum = s;
}
cek('skor menurun monoton seiring bloom naik', turun);
cek('rona gelap menurunkan, bukan menaikkan',
    V._waterHealthScore(air(60, 0, 'Gelap/pekat')) < V._waterHealthScore(air(60, 0)));

console.log('\n── Label cocok dengan angkanya ────────────────────');
for (const [s, l] of [[100, 'Baik'], [80, 'Baik'], [79, 'Sedang'], [60, 'Sedang'],
                      [59, 'Kurang Baik'], [40, 'Kurang Baik'], [39, 'Perlu Perhatian'],
                      [1, 'Perlu Perhatian']]) {
  cek(`${String(s).padStart(3)} -> ${l}`, V._healthLabel(s) === l, V._healthLabel(s));
}

console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
process.exit(gagal ? 1 : 0);
