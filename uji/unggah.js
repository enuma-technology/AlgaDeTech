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

async function ujiPerkecilan() {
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

  return gagal;
}

/* ── SupaStorage: URL, pemetaan galat, dan penjaga konfigurasi ────── */
async function ujiSupabase() {
  const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'supabase.js'), 'utf8');
  const buat = (cfg, respon) => {
    const stub = `
      const fetch = ${respon};
      const window = undefined;
    `;
    const body = SRC.replace(/^const supabaseConfig = \{[\s\S]*?\};/m,
      `const supabaseConfig = ${JSON.stringify(cfg)};`)
      .replace(/if \(typeof window[\s\S]*$/, '');
    return new Function(stub + body + '; return SupaStorage;')();
  };
  const OK  = { url: 'https://abc.supabase.co', anonKey: 'kunci', bucket: 'sampel' };
  const res = (status, body) => `() => Promise.resolve({ ok: ${status < 300}, status: ${status},
      json: () => Promise.resolve(${JSON.stringify(body || {})}) })`;

  let gagal2 = 0;
  const cek2 = (nama, syarat, detail='') => {
    console.log(`  ${syarat ? 'OK  ' : 'GAGAL'} ${nama}${detail ? '  ' + detail : ''}`);
    if (!syarat) gagal2++;
  };

  console.log('\n── SupaStorage ────────────────────────────────────');

  let S = buat(OK, res(200));
  cek2('terpasang() benar bila lengkap', S.terpasang() === true);
  cek2('URL publik terbentuk benar',
       S.urlPublik('samples/u1/a.jpg') ===
       'https://abc.supabase.co/storage/v1/object/public/sampel/samples/u1/a.jpg',
       S.urlPublik('samples/u1/a.jpg'));

  S = buat({ url: 'https://abc.supabase.co/', anonKey: 'k', bucket: 'sampel' }, res(200));
  cek2('garis miring di ujung URL dibuang',
       !S.urlPublik('x.jpg').includes('.co//'));

  /* Kesalahan nyata: dasbor Supabase memajang URL berakhiran /rest/v1 di
     bagian API Docs, dan itu endpoint database — bukan pangkal proyek. */
  for (const buntut of ['/rest/v1', '/rest/v1/', '/auth/v1', '/storage/v1']) {
    S = buat({ url: 'https://abc.supabase.co' + buntut, anonKey: 'k', bucket: 'sampel' }, res(200));
    cek2(`akhiran "${buntut}" dibuang`,
         S.urlPublik('a.jpg') ===
         'https://abc.supabase.co/storage/v1/object/public/sampel/a.jpg');
  }

  S = buat({ url: '  https://abc.supabase.co  ', anonKey: 'k', bucket: 'sampel' }, res(200));
  cek2('spasi tak sengaja ikut tersalin dibuang',
       S.urlPublik('a.jpg').startsWith('https://abc.supabase.co/storage'));

  S = buat({ url: '', anonKey: '', bucket: 'sampel' }, res(200));
  cek2('terpasang() salah bila kosong', S.terpasang() === false);
  try {
    await S.unggah('samples/u/a.jpg', {}, 'image/jpeg');
    cek2('unggah tanpa konfigurasi ditolak', false);
  } catch (e) {
    cek2('unggah tanpa konfigurasi ditolak', e.code === 'storage/not-configured');
  }
  cek2('hapus tanpa konfigurasi tidak melempar', (await S.hapus('x')) === false);

  for (const [status, kode] of [[401,'storage/unauthorized'], [403,'storage/unauthorized'],
                                [413,'storage/quota-exceeded'], [404,'storage/bucket-not-found'],
                                [409,'storage/already-exists'], [500,'storage/unknown']]) {
    S = buat(OK, res(status, { message: 'pesan server' }));
    try {
      await S.unggah('samples/u/a.jpg', {}, 'image/jpeg');
      cek2(`HTTP ${status} -> ${kode}`, false);
    } catch (e) {
      cek2(`HTTP ${status} -> ${kode}`, e.code === kode, `pesan="${e.message}"`);
    }
  }

  /* Kasus nyata dari server Supabase: HTTP 400, tapi badannya berbunyi
     statusCode "404" / code "NoSuchBucket". Membaca res.status saja membuat
     pesannya jatuh jadi "gagal umum". */
  S = buat(OK, res(400, { statusCode: '404', error: 'Bucket not found',
                          message: 'Bucket not found', code: 'NoSuchBucket' }));
  try {
    await S.unggah('samples/u/a.jpg', {}, 'image/jpeg');
    cek2('HTTP 400 + NoSuchBucket -> bucket-not-found', false);
  } catch (e) {
    cek2('HTTP 400 + NoSuchBucket -> bucket-not-found',
         e.code === 'storage/bucket-not-found', `pesan="${e.message}"`);
  }

  /* Sinyal berkedip: fetch melempar, bukan menjawab. Harus diulang. */
  let n = 0;
  S = buat(OK, `() => { _n(); return ${'`'}${'`'} ? 0 : 0; }`);
  S = (() => {
    const SRC = fs.readFileSync(path.join(__dirname,'..','public','js','supabase.js'),'utf8');
    const body = SRC.replace(/^const supabaseConfig = \{[\s\S]*?\};/m,
      `const supabaseConfig = ${JSON.stringify(OK)};`).replace(/if \(typeof window[\s\S]*$/, '');
    const stub = `
      let n = 0;
      const setTimeout = (f) => f();
      const fetch = () => { n++; if (n < 3) throw new Error('network'); 
        return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) }); };
      const window = undefined;
      const _hitung = () => n;
    `;
    return new Function(stub + body + '; return Object.assign(SupaStorage,{_hitung});')();
  })();
  await S.unggah('samples/u/a.jpg', {}, 'image/jpeg');
  cek2('jaringan berkedip 2x -> diulang sampai berhasil', S._hitung() === 3, `${S._hitung()} percobaan`);

  S = (() => {
    const SRC = fs.readFileSync(path.join(__dirname,'..','public','js','supabase.js'),'utf8');
    const body = SRC.replace(/^const supabaseConfig = \{[\s\S]*?\};/m,
      `const supabaseConfig = ${JSON.stringify(OK)};`).replace(/if \(typeof window[\s\S]*$/, '');
    const stub = `const setTimeout=(f)=>f();
      const fetch=()=>{throw new Error('network')}; const window=undefined;`;
    return new Function(stub + body + '; return SupaStorage;')();
  })();
  try {
    await S.unggah('samples/u/a.jpg', {}, 'image/jpeg');
    cek2('jaringan mati terus -> menyerah dengan kode jelas', false);
  } catch (e) {
    cek2('jaringan mati terus -> menyerah dengan kode jelas',
         e.code === 'storage/retry-limit-exceeded', `pesan="${e.message}"`);
  }

  /* Galat HTTP bukan gangguan sementara — mengulangnya hanya menunda
     pesan yang benar sampai ke pengguna. Harus tepat SATU panggilan. */
  S = (() => {
    const SRC = fs.readFileSync(path.join(__dirname,'..','public','js','supabase.js'),'utf8');
    const body = SRC.replace(/^const supabaseConfig = \{[\s\S]*?\};/m,
      `const supabaseConfig = ${JSON.stringify(OK)};`).replace(/if \(typeof window[\s\S]*$/, '');
    const stub = `let n=0; const setTimeout=(f)=>f();
      const fetch=()=>{n++;return Promise.resolve({ok:false,status:403,
        json:()=>Promise.resolve({message:'ditolak'})});};
      const window=undefined; const _hitung=()=>n;`;
    return new Function(stub + body + '; return Object.assign(SupaStorage,{_hitung});')();
  })();
  try { await S.unggah('samples/u/a.jpg', {}, 'image/jpeg'); } catch { /* diharapkan */ }
  cek2('galat HTTP TIDAK diulang (403 sekali saja)', S._hitung() === 1, `${S._hitung()} panggilan`);

  S = buat(OK, res(200));
  cek2('unggah berhasil mengembalikan URL publik',
       (await S.unggah('samples/u1/a.jpg', {}, 'image/jpeg')).includes('/public/sampel/'));

  return gagal2;
}

/* Dijalankan berurutan supaya keluarannya terbaca, bukan berselang-seling. */
(async () => {
  const total = (await ujiPerkecilan()) + (await ujiSupabase());
  console.log(total ? `\n  ${total} GAGAL` : '\n  SEMUA LULUS');
  process.exit(total ? 1 : 0);
})();
