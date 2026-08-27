/* Menguji _perkecilFoto() dan pesanGalat() dari public/js/db.js YANG ASLI,
   dengan API peramban distub. */
const fs   = require('fs');
const path = require('path');
const DB_JS = path.join(__dirname, '..', 'public', 'js', 'db.js');
const src = fs.readFileSync(DB_JS, 'utf8');
const awal = src.indexOf('{', src.indexOf('const DB = (() => {')) + 1;
const akhir = src.lastIndexOf('return {');

let jejak = {};
function bangun(opsi = {}) {
  jejak = { bitmapDitutup: false, toBlobDipanggil: false, lebar: 0, tinggi: 0 };
  const stub = `
    const firebase = { firestore: { FieldValue: {} } };
    const console = { warn: () => {}, error: () => {} };
    const navigator = { onLine: ${opsi.online === false ? 'false' : 'true'} };
    class Blob { constructor(p, o) { this.size = ${opsi.blobSize ?? 200000}; this.type = (o||{}).type; } }
    class File extends Blob { constructor(p, n, o) { super(p, o); this.name = n; } }
    const createImageBitmap = ${opsi.bitmapGagal
        ? '() => Promise.reject(new Error("tak didukung"))'
        : `() => Promise.resolve({ width: ${opsi.w ?? 3060}, height: ${opsi.h ?? 4080}, close: () => { _j.bitmapDitutup = true; } })`};
    const document = { createElement: () => ({
        set width(v) { _j.lebar = v; }, set height(v) { _j.tinggi = v; },
        getContext: () => ({ drawImage: () => {} }),
        toBlob: (cb) => { _j.toBlobDipanggil = true; cb(${opsi.blobNull ? 'null' : 'new Blob([], { type: "image/jpeg" })'}); },
    }) };
  `;
  const f = new Function('_j', stub + src.slice(awal, akhir)
    + '; return { _perkecilFoto, pesanGalat, LIMITS };');
  return f(jejak);
}

const berkas = (size, name = 'foto.jpg', type = 'image/jpeg') => ({ size, name, type });
let gagal = 0;
const cek = (nama, syarat, detail = '') => {
  console.log(`  ${syarat ? 'OK  ' : 'GAGAL'} ${nama}${detail ? '  ' + detail : ''}`);
  if (!syarat) gagal++;
};

(async () => {
  console.log('── _perkecilFoto ──────────────────────────────────');

  let M = bangun();
  let r = await M._perkecilFoto(berkas(7.7 * 1048576));
  cek('foto 7,7 MB diperkecil', r.size === 200000 && jejak.toBlobDipanggil,
      `-> ${(r.size/1024).toFixed(0)} KB, kanvas ${jejak.lebar}x${jejak.tinggi}`);
  cek('sisi terpanjang jadi 1600', jejak.tinggi === 1600 && jejak.lebar === 1200);
  cek('bitmap dilepas (tidak bocor memori)', jejak.bitmapDitutup);
  cek('hasilnya JPEG', r.type === 'image/jpeg' && r.name.endsWith('.jpg'));

  M = bangun();
  const kecil = berkas(400 * 1024);
  r = await M._perkecilFoto(kecil);
  cek('berkas kecil dilewati apa adanya', r === kecil && !jejak.toBlobDipanggil);

  M = bangun({ bitmapGagal: true });
  const asli = berkas(7 * 1048576);
  r = await M._perkecilFoto(asli);
  cek('peramban tanpa dukungan -> pakai berkas asli', r === asli);

  M = bangun({ blobNull: true });
  r = await M._perkecilFoto(asli);
  cek('toBlob mengembalikan null -> pakai berkas asli', r === asli);

  M = bangun({ blobSize: 9 * 1048576 });
  r = await M._perkecilFoto(berkas(7 * 1048576));
  cek('hasil justru lebih besar -> tidak ditukar', r.size === 7 * 1048576);

  M = bangun({ w: 800, h: 600, blobSize: 100000 });
  await M._perkecilFoto(berkas(2 * 1048576));
  cek('foto kecil tidak diperbesar', jejak.lebar === 800 && jejak.tinggi === 600);

  console.log('\n── pesanGalat ─────────────────────────────────────');
  M = bangun();
  cek('storage/unauthorized diterjemahkan',
      M.pesanGalat({ code: 'storage/unauthorized' }).includes('Tidak diizinkan'));
  cek('resource-exhausted diterjemahkan',
      M.pesanGalat({ code: 'resource-exhausted' }).includes('Kuota harian'));
  cek('kode tak dikenal -> pakai pesan aslinya',
      M.pesanGalat({ code: 'aneh/xyz', message: 'Pesan asli' }) === 'Pesan asli');
  cek('tanpa galat -> pesan baku',
      M.pesanGalat(null) === 'Gagal menyimpan. Coba lagi.');
  M = bangun({ online: false });
  cek('luring didahulukan atas kode apa pun',
      M.pesanGalat({ code: 'storage/unauthorized' }).includes('Tidak ada koneksi'));

  console.log(gagal ? `\n  ${gagal} GAGAL` : '\n  SEMUA LULUS');
  process.exit(gagal ? 1 : 0);
})();
