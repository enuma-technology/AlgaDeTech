/* Menguji bahwa foto spesies MUNCUL KEMBALI saat riwayat dibuka.

   Bug nyata: kandidat rumput laut hanya dihitung sekali di buildResult()
   lalu ikut hilang, sehingga sampel yang jelas berisi alga dibuka kembali
   tanpa satu pun foto spesies.

   Memakai Vision.macroCandidatesFor() yang ASLI dan datasheet sungguhan
   dari Firestore.                                                       */

const fs = require('fs'), path = require('path');
const AKAR = path.join(__dirname, '..');
const KEY  = 'AIzaSyBNz6UUZwyNSCpTenSe73vX8B5aTx4hMqc';

const src  = fs.readFileSync(path.join(AKAR, 'public/js/vision.js'), 'utf8');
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
  + src.slice(awal, akhir) + '; return { macroCandidatesFor };')();

/* Bidang air yang BENAR-BENAR disimpan db.js — bukan objek hasil analisis
   yang masih lengkap di memori. Kalau kandidat bergantung pada bidang di
   luar daftar ini, uji ini yang menangkapnya. */
function airTersimpan({ type, shape = null }) {
  return { clarityScore: 15, turbidityIndex: 85, turbidity: 'Sangat Keruh',
           bloomRisk: 1, colorCast: 'Kehijauan (indikasi alga)',
           mode: 'makro', quality: 'baik',
           algaeSeen: true, algaeLevel: 100, algaeCover: 0.38,
           algaeType: type, algaeShape: shape, algaeRatio: 0.99 };
}

let gagal = 0;
const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };

(async () => {
  const url = `https://firestore.googleapis.com/v1/projects/algadetech/databases/(default)/documents/species?pageSize=200&key=${KEY}`;
  let db;
  for (let i = 0; ; i++) {
    try {
      const j = await (await fetch(url)).json();
      db = (j.documents || []).map(d => {
        const f = { id: d.name.split('/').pop() };
        for (const [k, v] of Object.entries(d.fields || {}))
          f[k] = v.booleanValue !== undefined ? v.booleanValue
               : v.integerValue !== undefined ? Number(v.integerValue) : Object.values(v)[0];
        return f;
      }).filter(s => s.relevan !== false);
      break;
    } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 600 * 2 ** i)); }
  }

  console.log('── Kandidat muncul dari data TERSIMPAN ────────────');
  for (const tipe of ['hijau', 'coklat', 'merah']) {
    const k = V.macroCandidatesFor(airTersimpan({ type: tipe, shape: 'benang' }), db);
    cek(`${tipe.padEnd(7)} -> ${k.length} kandidat`, k.length > 0,
        k.map(s => s.name.split(' ')[0]).join(', '));
    cek(`${tipe.padEnd(7)} semuanya berfoto`,
        k.length > 0 && k.every(s => s.foto && s.foto.startsWith('img/species/')));
  }

  console.log('\n── Sampel LAMA tanpa bentuk tetap dapat foto ──────');
  /* Sampel yang tersimpan sebelum algaeShape ada. Kandidatnya harus tetap
     muncul — hanya urutannya yang tidak terbantu. */
  const lama = V.macroCandidatesFor(airTersimpan({ type: 'hijau' }), db);
  cek('kandidat tetap muncul tanpa algaeShape', lama.length === 4,
      lama.map(s => s.name.split(' ')[0]).join(', '));
  cek('semuanya tetap berfoto', lama.every(s => s.foto));

  console.log('\n── Alga terdeteksi tapi kelompok tak tercatat ─────');
  /* Sampel skema lama: analisisnya menyatakan ADA alga tanpa menyebut
     kelompok warnanya. Foto tetap harus muncul — itu permintaannya. */
  const takPasti = V.macroCandidatesFor(
    { ...airTersimpan({ type: 'hijau' }), algaeType: null }, db);
  cek('tetap memberi kandidat berfoto', takPasti.length > 0 && takPasti.every(s => s.foto),
      `${takPasti.length} kandidat`);
  cek('mewakili ketiga kelompok',
      new Set(takPasti.map(s => s.kelompok)).size === 3,
      [...new Set(takPasti.map(s => s.kelompok))].join(', '));
  cek('ditandai tidak pasti, tidak berlagak yakin',
      takPasti.every(s => s._kelompokTakPasti === true));

  console.log('\n── Tidak memaksakan kandidat saat memang tak ada ──');
  cek('tanpa alga -> kosong',
      V.macroCandidatesFor({ ...airTersimpan({ type: 'hijau' }), algaeSeen: false }, db).length === 0);
  cek('mode mikroskop -> kosong',
      V.macroCandidatesFor({ ...airTersimpan({ type: 'hijau' }), mode: 'mikroskop' }, db).length === 0);
  cek('mode mikroskop tetap kosong walau tanpa kelompok',
      V.macroCandidatesFor({ ...airTersimpan({ type: null }), mode: 'mikroskop' }, db).length === 0);
  cek('tanpa datasheet -> kosong tanpa melempar',
      V.macroCandidatesFor(airTersimpan({ type: 'hijau' }), null).length === 0);

  console.log('\n── Mikroalga tidak boleh bocor ke kandidat ────────');
  const semuaKandidat = ['hijau', 'coklat', 'merah']
    .flatMap(t => V.macroCandidatesFor(airTersimpan({ type: t }), db));
  cek('semua kandidat berskala makro', semuaKandidat.every(s => s.skala === 'makro'));
  cek('tidak ada Chlorella / Euglena / Navicula',
      !semuaKandidat.some(s => /Chlorella|Euglena|Navicula|Microcystis/i.test(s.name)));

  console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
