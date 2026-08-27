/* ================================================================
   AlgaDeTech — Mengisi koleksi `species` dengan datasheet 20 genus.

   Cara pakai:
     node scripts/seed-datasheet.js            # pratinjau, TIDAK menulis
     node scripts/seed-datasheet.js --tulis    # benar-benar menulis

   Memakai kredensial `firebase login` yang sudah ada di mesin ini
   (lihat scripts/_token.js), jadi tidak perlu service account terpisah.

   Menulis dengan MERGE, tidak pernah menghapus. Dokumen lama yang sudah
   digantikan hanya ditandai `relevan: false` — datanya tetap utuh dan
   bisa dikembalikan kapan saja.
   ================================================================ */

const fs = require('fs'), path = require('path');
const { accessToken } = require('./_token.js');
const { DATASHEET }       = require('./datasheet-alga.js');
const { DATASHEET_MAKRO } = require('./datasheet-makro.js');

/* `skala` menentukan alat yang sanggup melihatnya, dan itu memutuskan
   genus mana yang boleh muncul di jalur foto HP:
     mikro  5-50 µm   hanya lewat foldscope/mikroskop
     makro  cm-meter  terlihat mata telanjang, jadi bisa dari foto HP
   Chlorella (2-10 µm) tidak akan pernah dikenali dari foto HP, betapa
   pun bagus kameranya — pemisahan ini yang mencegah aplikasi menjanjikan
   sesuatu yang mustahil secara fisika. */
const SEMUA = [
  ...DATASHEET.map(d => ({ ...d, skala: 'mikro' })),
  ...DATASHEET_MAKRO,
];

/* Kredit foto dari scripts/panen-foto.js. Lisensi CC BY dan CC BY-SA
   MEWAJIBKAN atribusi, jadi nama pembuat, lisensi, dan tautan sumbernya
   ikut disimpan dan ditampilkan di halaman datasheet — bukan sekadar
   dicatat di berkas yang tidak pernah dibaca siapa pun. */
const KREDIT_PATH = path.join(__dirname, 'foto-kredit.json');
const KREDIT = fs.existsSync(KREDIT_PATH)
  ? JSON.parse(fs.readFileSync(KREDIT_PATH, 'utf8')) : {};

const PROYEK = 'algadetech';
const DASAR  = `https://firestore.googleapis.com/v1/projects/${PROYEK}/databases/(default)/documents`;
const TULIS  = process.argv.includes('--tulis');

/* Dokumen lama yang digantikan. Enam `d_*` adalah spesies LAUT dan
   INDUSTRI (tambak garam, astaxanthin, dinoflagelata karang) — bukan
   indikator sungai air tawar. Enam `s*` adalah genus yang kini punya
   datasheet `g_*` yang jauh lebih lengkap; dibiarkan aktif akan membuat
   _matchSpecies() mendapat dua kandidat untuk genus yang sama. */
const DIPENSIUNKAN = [
  'd_chlorella', 'd_dunaliella', 'd_effrenium',
  'd_haematococcus', 'd_platymonas', 'd_porphyridium',
  's1', 's2', 's3', 's4', 's5', 's6',
];

/* Jaringan ke googleapis.com sesekali putus sesaat. Tanpa percobaan
   ulang, satu kedipan membuat seluruh seed berhenti di tengah jalan dan
   meninggalkan koleksi setengah terisi. */
async function ambil(url, opsi, coba = 7) {
  let galatTerakhir;
  for (let i = 0; i < coba; i++) {
    try { return await fetch(url, opsi); }
    catch (e) {
      galatTerakhir = e;
      const jeda = Math.min(8000, 400 * Math.pow(2, i));
      console.log(`     jaringan putus, ulangi dalam ${jeda} ms…`);
      await new Promise(r => setTimeout(r, jeda));
    }
  }
  throw galatTerakhir;
}

/* JS biasa -> bentuk bernilai-berjenis milik Firestore REST. */
function nilai(v) {
  if (v === null || v === undefined)  return { nullValue: null };
  if (typeof v === 'boolean')         return { booleanValue: v };
  if (typeof v === 'number')          return Number.isInteger(v)
                                        ? { integerValue: String(v) }
                                        : { doubleValue: v };
  if (Array.isArray(v))               return { arrayValue: { values: v.map(nilai) } };
  return { stringValue: String(v) };
}

const SUMBER = 'AlgaeBase; Palmer (1969) Algal Genus Pollution Index; ' +
               'WHO Cyanobacterial toxins; US EPA Health Effects Support ' +
               'Document (microcystins)';

async function main() {
  const tok = await accessToken();
  const kepala = { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' };

  console.log(TULIS ? '── MENULIS ke Firestore ───────────────────'
                    : '── PRATINJAU (tidak menulis apa pun) ──────');
  console.log(`   ${SEMUA.length} datasheet · ${DIPENSIUNKAN.length} dokumen dipensiunkan\n`);

  let tulis = 0, gagal = 0;

  for (const d of SEMUA) {
    const { id, ...isi } = d;
    const fields = {};
    for (const [k, v] of Object.entries(isi)) fields[k] = nilai(v);
    fields.relevan = nilai(true);
    fields.sumber  = nilai(SUMBER);

    const k = KREDIT[d.id];
    if (k) {
      fields.foto        = nilai(k.berkas);
      fields.fotoPembuat = nilai(k.pembuat);
      fields.fotoLisensi = nilai(k.lisensi);
      fields.fotoSumber  = nilai(k.sumber);
      fields.fotoJudul   = nilai(k.judul);
    }
    fields.updatedAt = { timestampValue: new Date().toISOString() };

    const kunci = Object.keys(fields);
    const q = kunci.map(k => `updateMask.fieldPaths=${k}`).join('&');

    console.log(`  ${d.emoji} ${id.padEnd(18)} ${d.name.padEnd(30)} ` +
                `${String(d.indicator).padEnd(8)} palmer=${String(d.palmer ?? '-').padEnd(2)} ` +
                `foto=${k ? k.lisensi : 'TIDAK ADA'}`);
    if (!TULIS) continue;

    const res = await ambil(`${DASAR}/species/${id}?${q}`,
      { method: 'PATCH', headers: kepala, body: JSON.stringify({ fields }) });
    if (res.ok) tulis++;
    else { gagal++; console.log(`     GAGAL: ${res.status} ${(await res.text()).slice(0,140)}`); }
  }

  console.log('\n  Dipensiunkan (ditandai relevan:false, TIDAK dihapus):');
  for (const id of DIPENSIUNKAN) {
    console.log(`    · ${id}`);
    if (!TULIS) continue;
    const res = await ambil(`${DASAR}/species/${id}?updateMask.fieldPaths=relevan`,
      { method: 'PATCH', headers: kepala,
        body: JSON.stringify({ fields: { relevan: nilai(false) } }) });
    if (res.ok) tulis++;
    else { gagal++; console.log(`      GAGAL: ${res.status}`); }
  }

  if (!TULIS) {
    console.log('\n  Ini pratinjau. Jalankan dengan --tulis untuk benar-benar menyimpan.');
    return;
  }
  console.log(`\n  ${tulis} dokumen tertulis${gagal ? `, ${gagal} GAGAL` : ''}.`);
  if (gagal) process.exit(1);
}

main().catch(e => { console.error('Galat:', e.message); process.exit(1); });
