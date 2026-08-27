/* ================================================================
   Memanen foto contoh 20 genus dari Wikimedia Commons.

   HANYA lisensi bebas: CC0, domain publik, CC BY, CC BY-SA. Berkas
   dengan lisensi lain (atau tanpa lisensi terbaca) DILEWATI — bukan
   diambil lalu "diurus nanti".

   Dicari lewat Category:<Genus> milik Commons yang terkurasi secara
   taksonomi, bukan pencarian teks: mencari "Navicula microscope"
   mengembalikan Closterium navicula dan buku PDF abad ke-19.

   Hasilnya ditaruh di public/img/species/ dan dilayani Firebase Hosting,
   BUKAN Supabase — ini aset statis yang sama untuk semua orang, jadi
   ia dapat CDN, ikut terversi di git, ikut cache service worker
   (datasheet tetap terbaca saat luring), dan tidak memakan kuota
   Supabase yang jatahnya sepuluh kali lebih sempit.

   Pakai:  node scripts/panen-foto.js            # pratinjau pilihan
           node scripts/panen-foto.js --unduh    # unduh + ubah ke WebP
   ================================================================ */

const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { DATASHEET }       = require('./datasheet-alga.js');
const { DATASHEET_MAKRO } = require('./datasheet-makro.js');
/* Mikro dan makro dipanen bersama: prosedurnya sama persis, dan
   memisahkannya hanya akan menduplikasi kode penyaring lisensi. */
const SEMUA = [...DATASHEET, ...DATASHEET_MAKRO];

module.exports = {};

const KELUAR = path.join(__dirname, '..', 'public', 'img', 'species');
const META   = path.join(__dirname, 'foto-kredit.json');
const UNDUH  = process.argv.includes('--unduh');

/* Lisensi yang boleh dipakai. Sisanya dilewati tanpa kecuali. */
const BEBAS = [/^cc0/i, /^pd/i, /^public domain/i, /^cc-by/i, /^cc by/i, /no restrictions/i];
const bolehPakai = kode => BEBAS.some(re => re.test(String(kode || '')));

const bersihHtml = s => String(s || '').replace(/<[^>]*>/g, ' ')
  .replace(/&[a-z]+;/gi, ' ').replace(/\s+/g, ' ').trim();

const tidur = ms => new Promise(r => setTimeout(r, ms));

/* Commons membatasi laju permintaan. Versi pertama memperlakukan 429 sama
   seperti galat lain, sehingga Pinnularia dan Cyclotella dilaporkan
   "tidak ada foto berlisensi bebas" padahal cuma kena rem sesaat —
   kesimpulan yang salah dan menyesatkan. */
async function ambil(url, coba = 6) {
  let last;
  for (let i = 0; i < coba; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'AlgaDeTech/1.0 (proyek edukasi sekolah; kontak lewat repo)' } });
      if (r.ok) return r;
      last = new Error(`HTTP ${r.status}`);
      if (r.status === 429) {
        const tunggu = Number(r.headers.get('retry-after')) * 1000 || 5000 * (i + 1);
        console.log(`     dibatasi laju, tunggu ${Math.round(tunggu / 1000)} s…`);
        await tidur(tunggu);
        continue;
      }
    } catch (e) { last = e; }
    await tidur(Math.min(8000, 500 * 2 ** i));
  }
  throw last;
}

/* Sebagian genus kategorinya tidak persis senama. Spirulina SENGAJA tidak
   dialihkan ke Arthrospira: datasheet-nya justru menjelaskan keduanya genus
   BERBEDA, jadi memakai foto Arthrospira akan membantah tulisannya sendiri. */
const ALIAS = {
  /* Category:Ulva hanya berisi satu pelat botani; genusnya ada di
     Category:Ulva (genus) — nama berbeda karena Ulva juga nama lain. */
  Ulva:       ['Ulva lactuca', 'Ulva intestinalis', 'Ulva (genus)'],
  /* JEBAKAN NAMA KEMBAR: ada DUA genus bernama Turbinaria — alga coklat
     dan KARANG BATU. Category:Turbinaria berisi karangnya, sehingga
     panenan pertama memasang foto karang sebagai contoh alga coklat.
     Diarahkan ke spesies alganya, yang juga umum di Indonesia. */
  Turbinaria: ['Turbinaria ornata', 'Turbinaria conoides'],
  /* Jenis yang dikenal di Indonesia sebagai latoh / anggur laut. */
  Caulerpa:   ['Caulerpa lentillifera', 'Caulerpa racemosa', 'Caulerpa'],
  Kappaphycus:['Kappaphycus alvarezii'],
  Dictyota:   ['Dictyota dichotoma', 'Dictyota'],
  Spirulina:  ['Spirulina (genus)', 'Spirulina'],
  Cyclotella: ['Cyclotella', 'Cyclotella meneghiniana'],
  Pinnularia: ['Pinnularia', 'Pinnularia viridis'],
  Anabaena:   ['Anabaena', 'Dolichospermum'],
};

/* Commons menyusun rumput laut di SUBKATEGORI per spesies, bukan langsung
   di kategori genus: Category:Ulva hanya berisi Category:Ulva lactuca dan
   kerabatnya, tanpa satu berkas pun. Tanpa menelusuri ke dalamnya, Ulva —
   rumput laut hijau paling umum — dilaporkan "tidak ada foto berlisensi
   bebas", kesimpulan yang jelas salah. */
/* Subkategori yang isinya bukan foto organisme hidup: lembar herbarium
   kering, pelat buku, hidangan, dan berkas tak teridentifikasi. */
const SUB_BURUK = /herbarium|specimen|as food|illustration|book|plate|unidentified|taxonomy|stamps|logo/i;

async function _subkategori(kat, maks = 14) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json'
    + `&list=categorymembers&cmtitle=Category:${encodeURIComponent(kat)}`
    + `&cmtype=subcat&cmlimit=${maks}`;
  const j = await (await ambil(url)).json();
  return ((j.query || {}).categorymembers || [])
    .map(c => c.title.replace(/^Category:/, ''))
    .filter(n => !SUB_BURUK.test(n));
}

async function kandidat(genus) {
  const kumpul = [];
  for (const kat of (ALIAS[genus] || [genus])) {
    kumpul.push(...await _kategori(kat));
    if (kumpul.length >= 12) break;

    /* Kurang dari selusin: turun ke subkategori spesiesnya. */
    for (const sub of await _subkategori(kat)) {
      await tidur(300);
      kumpul.push(...await _kategori(sub));
      if (kumpul.length >= 20) break;
    }
    if (kumpul.length) break;
  }
  /* Satu berkas bisa muncul di beberapa subkategori. */
  const unik = new Map();
  for (const c of kumpul) if (!unik.has(c.judul)) unik.set(c.judul, c);
  return [...unik.values()].sort((a, b) => b.nilai - a.nilai);
}

async function _kategori(genus) {
  const url = 'https://commons.wikimedia.org/w/api.php?action=query&format=json'
    + `&generator=categorymembers&gcmtitle=Category:${encodeURIComponent(genus)}`
    + '&gcmtype=file&gcmlimit=50'
    + '&prop=imageinfo&iiprop=url|extmetadata|mime|size&iiurlwidth=800';
  const j = await (await ambil(url)).json();
  const pages = Object.values((j.query || {}).pages || {});

  return pages.map(p => {
    const ii = p.imageinfo?.[0] || {}, em = ii.extmetadata || {};
    const judul = p.title.replace(/^File:/, '');
    return {
      judul,
      mime:     ii.mime || '',
      lebar:    ii.width || 0,
      tinggi:   ii.height || 0,
      thumb:    ii.thumburl || ii.url,
      halaman:  ii.descriptionurl || `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`,
      lisensi:  em.LicenseShortName?.value || '',
      kode:     em.License?.value || em.LicenseShortName?.value || '',
      pembuat:  bersihHtml(em.Artist?.value) || 'Tidak disebutkan',
    };
  }).filter(c =>
    /^image\/(jpeg|png|webp)$/.test(c.mime) &&   // bukan PDF/DJVU/TIFF/GIF
    bolehPakai(c.kode) &&
    c.lebar >= 300 && c.tinggi >= 200
  ).map(c => {
    /* Nilai: judul yang menyebut genusnya jauh lebih mungkin benar
       daripada berkas yang kebetulan masuk kategori. */
    let n = 0;
    const jl = c.judul.toLowerCase(), g = genus.toLowerCase();
    if (jl.includes(g)) n += 10;
    if (/\bsp\b|\bspec\b/.test(jl)) n += 1;
    if (/micro|mikro|light|LM|400x|1000x/i.test(c.judul)) n += 2;
    /* Pindaian buku tua sering berupa banyak gambar dalam satu lembar. */
    if (/plate|tafel|figure|fig\.|Haeckel|Meyers|contribution to the history/i.test(c.judul)) n -= 4;
    /* Pelat botani abad ke-19: gambar tangan, bukan foto. */
    /* Pelat botani abad ke-19 dan pindaian buku: gambar tangan, bukan foto. */
    if (/ 1[6-9]\d\d[.\s]|in (Turner|Agardh|Greville|Akenasy|Harvey|Kuetzing|Kützing)|as Fucus |Flora Danica|herbarium|Naturalis Biodiversity|manual of the|botany for students|Life Cycle/i.test(c.judul)) n -= 8;
    /* Peta, bagan, dan grafik. */
    if (/chart|map|belt|graph|diagram|distribution/i.test(c.judul)) n -= 6;
    /* Spesimen berpenyakit atau rusak menyesatkan untuk pengenalan bentuk. */
    if (/disease|ice-ice|bleach|dead|dried/i.test(c.judul)) n -= 5;
    const rasio = c.lebar / c.tinggi;
    if (rasio > 0.6 && rasio < 2.2) n += 2;      // bukan lembaran memanjang
    if (c.lebar >= 600) n += 1;
    return { ...c, nilai: n };
  }).sort((a, b) => b.nilai - a.nilai);
}

/* Pilihan manual yang menggantikan kandidat teratas. Semuanya ditinjau
   dengan mata lewat mode --lembar, karena penilaian otomatis memilih
   berdasarkan JUDUL dan tidak bisa melihat isi gambarnya:

     Microcystis  kandidat teratas foto MEKAR dari jauh, bukan sel di
                  mikroskop; ada juga foto labu kaca berlabel di lab.
     Spirogyra    kandidat teratas foto HP ber-watermark tanpa kloroplas
                  spiral yang terlihat — padahal itu ciri pemastiannya.
                  (Kandidat lain ternyata foto halaman buku pelajaran;
                  hak ciptanya bukan milik pengunggah, jadi dihindari.)
     Spirulina    kandidat teratas bubuk spirulina komersial, yang justru
                  genus Arthrospira — datasheet-nya sendiri menjelaskan
                  keduanya BERBEDA, jadi memakainya akan membantah
                  tulisannya sendiri. Diganti Spirulina subsalsa yang asli.
     Oscillatoria kandidat teratas kontrasnya terlalu rendah; diganti yang
                  memperlihatkan susunan cakram pipih dengan jelas. */
const PILIHAN = {
  /* ── alga makro ──────────────────────────────────────────────
     m_turbinaria  panenan pertama memasang foto KARANG Turbinaria —
                   ada dua genus bernama sama. Diganti alga aslinya, yang
                   di tangan sehingga bentuk gasing dan skalanya terlihat.
     m_caulerpa    diganti Caulerpa lentillifera: itu jenis yang dikenal
                   di Indonesia sebagai latoh/anggur laut, dan bulirnya
                   yang khas terlihat jelas.
     m_kappaphycus panenan pertama akuarium, lalu spesimen BERPENYAKIT
                   (ice-ice) — keduanya menyesatkan untuk pengenalan.
     m_dictyota    diganti spesimen yang memperlihatkan percabangan
                   dua-dua, ciri pemastiannya.
     m_padina      diganti yang warnanya khas Padina; kandidat lain
                   berkilau biru-hijau iridesen sehingga tidak terbaca
                   sebagai alga coklat.                                */
  m_turbinaria:   'Turbinaria ornata Hawaii.jpg',
  m_caulerpa:     'Caulerpa lentillifera - National Museum of Nature and Science, Tokyo - DSC06909.JPG',
  m_kappaphycus:  "Kappaphycus alvarezii in the St. Martin's Island.jpg",
  m_dictyota:     'Dictyota dichotoma - National Museum of Nature and Science, Tokyo - DSC06915.JPG',
  m_padina:       'Padina boryana.JPG',

  /* ── alga mikro ────────────────────────────────────────────── */
  g_microcystis:  'Algae, Microcystis (8741972050).jpg',
  g_spirogyra:    'Spirogyra conjugation stages.jpg',
  g_spirulina:    'Spirulina subsalsa.jpeg',
  g_oscillatoria: 'Oscillatoria limosa.jpeg',
};

/* Pilihan otomatis TIDAK boleh dipercaya bulat-bulat: kandidat teratas
   untuk Spirulina adalah bubuk komersial (yang justru genus Arthrospira,
   membantah datasheet-nya sendiri) dan untuk Spirogyra adalah foto HP
   ber-watermark tanpa kloroplas spiral yang terlihat. Mode ini untuk
   memeriksa dan memilih sendiri.
     node scripts/panen-foto.js --kandidat Spirogyra           */
/* Unduh beberapa kandidat sekaligus jadi satu lembar kontak, supaya
   pilihannya bisa dinilai dengan MATA sebelum dipakai.
     node scripts/panen-foto.js --lembar Spirogyra 0 3 5        */
const iLembar = process.argv.indexOf('--lembar');
if (iLembar > -1) {
  const g = process.argv[iLembar + 1];
  const idx = process.argv.slice(iLembar + 2).filter(x => /^\d+$/.test(x)).map(Number);
  (async () => {
    const l = await kandidat(g);
    const dir = '/tmp/kand'; fs.mkdirSync(dir, { recursive: true });
    for (const i of (idx.length ? idx : [0, 1, 2, 3])) {
      const c = l[i]; if (!c) continue;
      const buf = Buffer.from(await (await ambil(c.thumb)).arrayBuffer());
      fs.writeFileSync(path.join(dir, `${g}_${i}.jpg`), buf);
      console.log(`  ${g}_${i}  ${c.lisensi.padEnd(16)} ${c.judul.slice(0, 50)}`);
      await tidur(400);
    }
  })().catch(e => { console.error(e.message); process.exit(1); });
  return;
}

const iKandidat = process.argv.indexOf('--kandidat');
if (iKandidat > -1) {
  const g = process.argv[iKandidat + 1];
  kandidat(g).then(l => {
    console.log(`\n${l.length} kandidat berlisensi bebas untuk ${g}:\n`);
    l.slice(0, 12).forEach((c, i) => console.log(
      `  ${String(i).padStart(2)}. n=${String(c.nilai).padStart(3)}  ` +
      `${c.lisensi.padEnd(16)} ${String(c.lebar)}x${c.tinggi}\n      ${c.judul}`));
    console.log();
  }).catch(e => { console.error(e.message); process.exit(1); });
  return;
}

(async () => {
  if (UNDUH) fs.mkdirSync(KELUAR, { recursive: true });
  const kredit = {};
  let ada = 0, kosong = [];

  for (const d of SEMUA) {
    const genus = d.name.split(' ')[0].replace('/', '').trim();
    await tidur(700);                    // sopan terhadap server Commons
    let list = [];
    try { list = await kandidat(genus); } catch (e) { console.log(`  ${genus}: galat ${e.message}`); }

    if (!list.length) { kosong.push(genus); console.log(`  ✗ ${genus.padEnd(16)} tidak ada kandidat berlisensi bebas`); continue; }

    let pilih = list[0], tanda = '';
    if (PILIHAN[d.id]) {
      const manual = list.find(c => c.judul === PILIHAN[d.id]);
      if (manual) { pilih = manual; tanda = ' [pilihan manual]'; }
      else console.log(`     PERINGATAN: pilihan manual "${PILIHAN[d.id]}" tidak ditemukan lagi di Commons`);
    }
    ada++;
    console.log(`  ✓ ${genus.padEnd(16)} ${pilih.lisensi.padEnd(16)} ${pilih.judul.slice(0, 42)}${tanda}`);

    const nama = `${d.id}.webp`;
    kredit[d.id] = {
      berkas:  `img/species/${nama}`,
      judul:   pilih.judul,
      pembuat: pilih.pembuat,
      lisensi: pilih.lisensi,
      sumber:  pilih.halaman,
    };

    if (!UNDUH) continue;
    const buf = Buffer.from(await (await ambil(pilih.thumb)).arrayBuffer());
    const tmp = path.join(KELUAR, `_tmp_${d.id}`);
    fs.writeFileSync(tmp, buf);
    /* 640 px lebar sudah lebih dari cukup untuk kartu datasheet. */
    execFileSync('python3', ['-c', `
from PIL import Image
im = Image.open(${JSON.stringify(tmp)}).convert('RGB')
im.thumbnail((640, 640), Image.LANCZOS)
im.save(${JSON.stringify(path.join(KELUAR, nama))}, 'WEBP', quality=80, method=6)
`]);
    fs.unlinkSync(tmp);
  }

  if (UNDUH) fs.writeFileSync(META, JSON.stringify(kredit, null, 2) + '\n');
  console.log(`\n  ${ada}/${SEMUA.length} genus dapat foto berlisensi bebas`);
  if (kosong.length) console.log(`  tanpa foto: ${kosong.join(', ')}`);
  if (!UNDUH) console.log('\n  Ini pratinjau. Jalankan dengan --unduh untuk mengambil berkasnya.');
})();
