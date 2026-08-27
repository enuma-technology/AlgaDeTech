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

function muatVision() {
  const src = fs.readFileSync(path.join(AKAR, 'public', 'js', 'vision.js'), 'utf8');
  const awal = src.indexOf('{', src.indexOf('const Vision = (() => {')) + 1;
  const akhir = _akhirIIFE(src);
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

  /* Diulang saat jaringan berkedip: uji yang gagal karena koneksi, bukan
     karena kode, membuat seluruh suite tidak bisa dipercaya. */
  let docs;
  for (let i = 0; ; i++) {
    try { docs = (await (await fetch(URL)).json()).documents || []; break; }
    catch (e) {
      if (i >= 4) throw e;
      await new Promise(r => setTimeout(r, 600 * 2 ** i));
    }
  }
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
  const semuaAktif = semua.filter(s => s.relevan !== false);
  /* Kelas model hanya berlaku untuk mikroalga; rumput laut tidak pernah
     keluar dari model YOLO yang dilatih atas citra mikroskop. */
  const db    = semuaAktif.filter(s => s.skala !== 'makro');
  const makro = semuaAktif.filter(s => s.skala === 'makro');

  let gagal = 0;
  const cek = (t, ok, d = '') => { console.log(`  ${ok ? 'OK  ' : 'GAGAL'} ${t}${d ? '  ' + d : ''}`); if (!ok) gagal++; };

  console.log('── Cakupan datasheet ──────────────────────────────');
  console.log(`  ${docs.length} dokumen · ${semuaAktif.length} aktif ` +
              `(${db.length} mikro + ${makro.length} makro) · ` +
              `${semua.length - semuaAktif.length} dipensiunkan`);
  cek(`${kelas.length} kelas model`, kelas.length === 20, `${kelas.length}`);
  cek('20 datasheet mikro aktif', db.length === 20, `${db.length}`);
  cek('10 datasheet makro aktif', makro.length === 10, `${makro.length}`);
  /* Chlorella 2-10 µm tidak akan pernah terlihat di foto HP. Uji ini
     mencegah mikroalga bocor ke daftar kandidat foto langsung. */
  cek('tidak ada mikroalga bertanda makro',
      !makro.some(s => /Chlorella|Euglena|Navicula|Microcystis/i.test(s.name || '')));
  const kelompokMakro = [...new Set(makro.map(s => s.kelompok))].sort();
  cek('tiga kelompok warna terwakili', kelompokMakro.length === 3, kelompokMakro.join(', '));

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

  console.log('\n── Foto contoh: ada, berlisensi bebas, beratribusi ');
  /* Hanya lisensi ini yang boleh dipakai. Kalau suatu saat ada berkas
     berlisensi lain masuk, uji ini yang menghentikannya. */
  const BEBAS = [/^cc0/i, /^public domain/i, /^cc by/i, /no restrictions/i];
  let tanpaFoto = 0, totalKb = 0;
  for (const s of semuaAktif) {
    const masalah = [];
    if (!s.foto) masalah.push('tidak ada foto');
    else {
      const p = path.join(AKAR, 'public', s.foto);
      if (!fs.existsSync(p)) masalah.push('berkas hilang: ' + s.foto);
      else totalKb += fs.statSync(p).size / 1024;
      if (!BEBAS.some(re => re.test(s.fotoLisensi || ''))) masalah.push('lisensi tidak bebas: ' + s.fotoLisensi);
      /* CC BY / CC BY-SA mewajibkan atribusi. */
      if (!s.fotoPembuat) masalah.push('tanpa nama pembuat');
      if (!/^https:\/\/commons\.wikimedia\.org\//.test(s.fotoSumber || '')) masalah.push('tautan sumber tidak sah');
    }
    if (masalah.length) { cek(s.id, false, masalah.join('; ')); tanpaFoto++; }
  }
  if (!tanpaFoto) cek(`${semuaAktif.length} foto lengkap & sah`, true, `total ${Math.round(totalKb)} KB`);

  console.log('\n── Sianobakteri toksik memuat peringatan ──────────');
  for (const id of ['g_microcystis', 'g_anabaena', 'g_oscillatoria']) {
    const s = db.find(x => x.id === id);
    cek(id, !!s && /racun|mikrosistin|anatoksin/i.test(s.risiko || ''));
  }

  console.log('\n── Kandidat rumput laut dari foto HP ──────────────');
  /* Meniru buildResult(): kelompok warna yang terbaca dari foto harus
     memberi kandidat yang benar, dan TIDAK BOLEH memasukkan mikroalga. */
  for (const [tipe, kelompok] of [['hijau', 'Alga Hijau'], ['coklat', 'Alga Coklat'],
                                  ['merah', 'Alga Merah']]) {
    const kand = makro.filter(s => s.kelompok === kelompok);
    cek(`${tipe.padEnd(7)} -> ${kand.length} kandidat`,
        kand.length > 0 && kand.every(s => s.skala === 'makro'),
        kand.map(s => s.name.split(' ')[0]).join(', '));
  }
  /* Bentuk harus terisi, karena dipakai untuk mengurutkan kandidat. */
  cek('semua makro punya bentuk', makro.every(s => s.bentuk),
      [...new Set(makro.map(s => s.bentuk))].join(', '));

  console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
