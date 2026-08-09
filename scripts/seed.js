/* ================================================================
   AlgaDeTech — Firestore Seed Script
   Mengisi koleksi `articles` dan `species` dengan konten literasi.

   Cara pakai:
     set GOOGLE_APPLICATION_CREDENTIALS=path\ke\service-account.json
     node scripts/seed.js
   ================================================================ */

const { initializeApp } = require('firebase-admin/app');
const { getFirestore, FieldValue } = require('firebase-admin/firestore');

/* Kredensial otomatis dibaca dari env GOOGLE_APPLICATION_CREDENTIALS */
initializeApp({ projectId: 'algadetech' });

const db = getFirestore();
const now = FieldValue.serverTimestamp();

/* ── SPECIES ─────────────────────────────────────────────────── */
const SPECIES = [
  {
    id: 's1', name: 'Chlorella vulgaris', klass: 'Chlorophyceae',
    emoji: '🟢', status: 'Indikator Sehat', indicator: 'bersih',
    desc: 'Mikroalga hijau bersel tunggal yang umum di perairan bersih. Kehadirannya dalam jumlah seimbang menandakan ekosistem sungai yang sehat dan kaya oksigen.',
    habitat: 'Air tawar jernih, kolam, sungai beroksigen baik',
  },
  {
    id: 's2', name: 'Euglena sp.', klass: 'Euglenophyta',
    emoji: '🟡', status: 'Organik Tinggi', indicator: 'eutrofik',
    desc: 'Organisme fleksibel yang dapat berfotosintesis sekaligus memakan bahan organik. Dominasinya menandakan tingginya beban bahan organik (pencemaran).',
    habitat: 'Perairan kaya bahan organik, air tergenang',
  },
  {
    id: 's3', name: 'Spirogyra sp.', klass: 'Zygnematophyceae',
    emoji: '🔵', status: 'Netral', indicator: 'ringan',
    desc: 'Alga hijau berfilamen dengan kloroplas spiral khas. Umum di perairan dengan nutrien sedang; bukan indikator ekstrem baik maupun buruk.',
    habitat: 'Air tawar dangkal, arus lambat',
  },
  {
    id: 's4', name: 'Microcystis sp.', klass: 'Cyanobacteria',
    emoji: '🔴', status: 'Eutrofikasi', indicator: 'eutrofik',
    desc: 'Cyanobacteria pembentuk blooming yang dapat menghasilkan toksin (microcystin). Dominasinya adalah tanda kuat eutrofikasi dan bahaya bagi air.',
    habitat: 'Perairan kaya fosfat & nitrogen, suhu hangat',
  },
  {
    id: 's5', name: 'Scenedesmus sp.', klass: 'Chlorophyceae',
    emoji: '🟢', status: 'Indikator Sehat', indicator: 'ringan',
    desc: 'Alga hijau koloni (biasanya 4–8 sel) yang toleran namun umum di air sehat. Sering dipakai sebagai indikator kualitas air yang baik.',
    habitat: 'Air tawar, danau, sungai',
  },
  {
    id: 's6', name: 'Oscillatoria sp.', klass: 'Cyanobacteria',
    emoji: '🟡', status: 'Pencemaran Organik', indicator: 'berat',
    desc: 'Cyanobacteria berfilamen yang bergerak berosilasi. Toleran terhadap oksigen rendah; kehadiran melimpah menandakan pencemaran organik berat.',
    habitat: 'Perairan tercemar, sedimen kaya organik',
  },
];

/* ── ARTICLES ────────────────────────────────────────────────── */
const ARTICLES = [
  {
    id: 'a1', category: 'ecology', emoji: '🌊',
    title: 'Eutrofikasi: Ancaman Diam Sungai Kita',
    excerpt: 'Bagaimana kelebihan nutrien mengubah sungai sehat menjadi perairan miskin oksigen.',
    readMin: 4, tags: ['eutrofikasi', 'nutrisi', 'fosfat'],
    body: `<p>Eutrofikasi adalah proses pengayaan perairan oleh nutrien berlebih, terutama <strong>fosfat</strong> dan <strong>nitrogen</strong>. Sumbernya sering dari limbah domestik, pupuk pertanian, dan deterjen.</p><h3>Rantai Dampak</h3><p>Nutrien berlebih memicu ledakan pertumbuhan mikroalga (blooming). Saat alga mati, dekomposisinya menghabiskan oksigen terlarut, menyebabkan kematian ikan dan organisme lain.</p><p>AlgaDeTech mendeteksi dominasi genus seperti <em>Microcystis</em> dan <em>Euglena</em> sebagai peringatan dini eutrofikasi.</p>`,
  },
  {
    id: 'a2', category: 'species', emoji: '🦠',
    title: 'Euglena sp.: Bioindikator Pencemaran Organik',
    excerpt: 'Mengapa kehadiran Euglena yang melimpah adalah sinyal peringatan.',
    readMin: 3, tags: ['euglena', 'bioindikator'],
    body: `<p><em>Euglena</em> adalah organisme unik: ia berfotosintesis seperti tumbuhan, tetapi juga dapat menyerap bahan organik seperti hewan. Fleksibilitas ini membuatnya unggul di perairan kotor.</p><p>Ketika AlgaDeTech mendeteksi dominasi <em>Euglena</em> di atas 60%, sistem menandai kemungkinan <strong>beban organik tinggi</strong> — indikasi masuknya limbah domestik.</p>`,
  },
  {
    id: 'a4', category: 'shannon', emoji: '📊',
    title: 'Memahami Indeks Shannon-Wiener untuk Awam',
    excerpt: 'Satu angka yang merangkum keanekaragaman hayati perairan.',
    readMin: 6, tags: ['shannon', 'indeks', 'diversitas'],
    body: `<p>Indeks Shannon-Wiener (H') mengukur <strong>keanekaragaman</strong> spesies dalam satu sampel. Semakin tinggi nilainya, semakin beragam dan seimbang ekosistemnya.</p><h3>Cara Membaca</h3><ul><li><strong>H' &lt; 1</strong> — tercemar berat</li><li><strong>1–2</strong> — tercemar sedang</li><li><strong>2–3</strong> — tercemar ringan</li><li><strong>&gt; 3</strong> — bersih</li></ul><p>AlgaDeTech menghitung H' otomatis dari hasil deteksi YOLOv8m dan menggabungkannya dengan dominansi & kekayaan spesies menjadi <em>River Health Score</em>.</p>`,
  },
  {
    id: 'a6', category: 'ecology', emoji: '💧',
    title: 'Cara Kerja River Health Score AlgaDeTech',
    excerpt: 'Formula di balik skor kesehatan sungai 0–100.',
    readMin: 4, tags: ['river health score', 'algoritma'],
    body: `<p>River Health Score adalah skor komposit 0–100 yang menyatukan tiga komponen:</p><ul><li><strong>Shannon H' (60%)</strong> — keanekaragaman</li><li><strong>Dominansi (25%)</strong> — seberapa merata sebaran spesies</li><li><strong>Kekayaan spesies (15%)</strong> — jumlah jenis</li></ul><p>Jika dominasi Cyanobacteria/Euglena melebihi 60%, skor dikurangi 15 poin sebagai penanda eutrofikasi. Hasil akhir dipetakan ke label: Baik, Sedang, Kurang Baik, atau Perlu Perhatian.</p>`,
  },
  {
    id: 'a8', category: 'species', emoji: '🔵',
    title: 'Cyanobacteria: Kenali Sebelum Terlambat',
    excerpt: 'Alga biru-hijau yang bisa meracuni air minum.',
    readMin: 4, tags: ['cyanobacteria', 'racun', 'eutrofikasi'],
    body: `<p>Cyanobacteria (alga biru-hijau) seperti <em>Microcystis</em> dan <em>Oscillatoria</em> dapat menghasilkan toksin berbahaya bagi manusia dan hewan.</p><p>Blooming cyanobacteria adalah tanda eutrofikasi lanjut. AlgaDeTech memberi peringatan khusus saat genus ini mendominasi sampel.</p>`,
  },
];

/* ── SEED ──────────────────────────────────────────────────────
   Ditulis dengan { merge: true } agar aman dijalankan ulang:
   konten diperbarui tanpa menghapus field lain, dan `createdAt`
   yang sudah ada tidak ditimpa (dipakai untuk pengurutan). */
async function seed() {
  const batch = db.batch();

  SPECIES.forEach((s, i) => {
    const { id, ...data } = s;
    batch.set(db.collection('species').doc(id), {
      schemaVersion: 1,
      ...data,
      order:     i,
      published: true,
      createdAt: now,
      updatedAt: now,
    }, { merge: true });
  });

  ARTICLES.forEach((a, i) => {
    const { id, ...data } = a;
    batch.set(db.collection('articles').doc(id), {
      schemaVersion: 1,
      ...data,
      order:     i,
      published: true,
      createdAt: now,
      updatedAt: now,
    }, { merge: true });
  });

  await batch.commit();
  console.log(`✓ Seeded ${SPECIES.length} species + ${ARTICLES.length} articles ke Firestore (project: algadetech)`);
  process.exit(0);
}

seed().catch(err => {
  console.error('✗ Seed gagal:', err);
  process.exit(1);
});
