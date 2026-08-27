/* Menguji bahwa SETIAP kelas model menemukan tepat satu datasheet.

   Memakai _matchSpecies() dari public/js/vision.js YANG ASLI dan data
   sungguhan dari Firestore — bukan tiruan. Kalau seed belum dijalankan
   atau ada dokumen ganda, uji ini yang menangkapnya.                  */

const fs   = require('fs');
const path = require('path');
const AKAR = path.join(__dirname, '..');
const KEY  = 'AIzaSyBNz6UUZwyNSCpTenSe73vX8B5aTx4hMqc';
const URL  = `https://firestore.googleapis.com/v1/projects/algadetech/databases/(default)/documents/species?pageSize=200&key=${KEY}`;

/* Ambil _matchSpecies dari vision.js tanpa menyalin logikanya. */
function muatVision() {
  const src = fs.readFileSync(path.join(AKAR, 'public', 'js', 'vision.js'), 'utf8');
  const awal = src.indexOf('{', src.indexOf('const Vision = (() => {')) + 1;
  const akhir = src.lastIndexOf('return { analyzeWater');
  const stub = `const document={createElement:()=>({getContext:()=>({})})};
                const fetch=()=>Promise.reject(new Error('luring'));`;
  return new Function(stub + src.slice(awal, akhir) + '; return { _matchSpecies, _genusOf };')();
}

function kelasModel() {
  const py = fs.readFileSync(path.join(AKAR, 'functions', 'main.py'), 'utf8');
  const blok = py.slice(py.indexOf('SPECIES_INDICATOR'), py.indexOf('}', py.indexOf('SPECIES_INDICATOR')));
  return [...new Set([...blok.matchAll(/"([A-Za-z]+_sp)":/g)].map(m => m[1]))];
}

(async () => {
  const V = muatVision();
  const kelas = kelasModel();

  const res = await fetch(URL);
  const docs = (await res.json()).documents || [];
  const semua = docs.map(d => {
    const f = {};
    for (const [k, v] of Object.entries(d.fields || {})) {
      const val = Object.values(v)[0];
      f[k] = v.booleanValue !== undefined ? v.booleanValue
           : v.integerValue !== undefined ? Number(v.integerValue) : val;
    }
    return { id: d.name.split('/').pop(), ...f };
  });
  /* Sama seperti DB.getSpeciesList(): dokumen pensiunan disaring. */
  const db = semua.filter(s => s.relevan !== false);

  let gagal = 0;
  const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };

  console.log('── Cakupan datasheet ──────────────────────────────');
  console.log(`  ${docs.length} dokumen · ${db.length} aktif · ${semua.length - db.length} dipensiunkan`);
  cek(`${kelas.length} kelas model`, kelas.length === 20, `${kelas.length}`);
  cek('20 datasheet aktif', db.length === 20, `${db.length}`);

  console.log('\n── Setiap kelas model menemukan datasheet ─────────');
  const wajib = ['ciri', 'ukuranUm', 'arti', 'risiko', 'kelompok', 'habitat', 'sumber'];
  for (const k of kelas) {
    const m = V._matchSpecies(k, db);
    if (!m) { cek(k, false, 'TIDAK ADA datasheet'); continue; }
    const genus = V._genusOf(k).toLowerCase();
    const benar = (m.name || '').toLowerCase().includes(genus);
    const kosong = wajib.filter(f => !m[f]);
    cek(`${k.padEnd(20)} -> ${m.id}`, benar && !kosong.length,
        kosong.length ? `field kosong: ${kosong.join(', ')}` : '');
  }

  console.log('\n── Tidak ada genus bermakna ganda ─────────────────');
  for (const k of kelas) {
    const genus = V._genusOf(k).toLowerCase();
    const cocok = db.filter(s => (s.name || '').toLowerCase().includes(genus));
    if (cocok.length !== 1) cek(k, false, `${cocok.length} kandidat: ${cocok.map(c => c.id).join(', ')}`);
  }
  if (!gagal) console.log('  OK   setiap genus tepat satu kandidat');

  console.log('\n── Sianobakteri toksik memuat peringatan ──────────');
  for (const id of ['g_microcystis', 'g_anabaena', 'g_oscillatoria']) {
    const s = db.find(x => x.id === id);
    cek(id, !!s && /racun|mikrosistin|anatoksin/i.test(s.risiko || ''));
  }

  console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
