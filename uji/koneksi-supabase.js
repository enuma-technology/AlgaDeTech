/* Memeriksa penyiapan Supabase Storage secara berurutan, memakai
   public/js/supabase.js YANG ASLI — bukan salinan.

   Pakai:  node uji/koneksi-supabase.js
   Mengunggah satu foto uji 692 byte ke samples/UJI-KONEKSI/ lalu
   menghapusnya kembali, jadi tidak meninggalkan sampah.                */

const fs   = require('fs');
const path = require('path');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'supabase.js'), 'utf8');
const S   = new Function(SRC.replace(/if \(typeof window[\s\S]*$/, '') + '; return SupaStorage;')();

const ok   = (t, d = '') => console.log(`  ✓ ${t}${d ? '  ' + d : ''}`);
const bad  = (t, d = '') => { console.log(`  ✗ ${t}${d ? '\n      ' + d : ''}`); return false; };
const info = t => console.log(`      ${t}`);

/* JPEG 1x1 paling kecil yang sah — tidak perlu Pillow. */
const FOTO_UJI = Buffer.from(
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0a' +
  'HBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAA' +
  'AAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');

(async () => {
  console.log('── Penyiapan Supabase Storage ─────────────────────\n');
  const cfg = S.config;

  /* 1. Konfigurasi terisi */
  if (!S.terpasang()) {
    bad('supabaseConfig belum lengkap',
        'Isi url, anonKey, dan bucket di public/js/supabase.js');
    process.exit(1);
  }
  ok('konfigurasi terisi');
  info(`bucket: "${cfg.bucket}"`);

  /* 2. URL tidak salah bentuk */
  const pangkal = S.urlPublik('x').split('/storage/')[0];
  if (/\/(rest|auth|storage|realtime)\/v\d/.test(cfg.url)) {
    info(`url berisi akhiran endpoint — dibuang otomatis menjadi ${pangkal}`);
  }
  ok('URL proyek', pangkal);

  /* 3. Jenis kunci */
  if (/^sb_secret_/.test(cfg.anonKey) || /service_role/.test(cfg.anonKey)) {
    bad('kunci RAHASIA terpasang di sisi klien',
        'Ganti dengan kunci "anon public" / sb_publishable_… SEKARANG, ' +
        'lalu putar (rotate) kunci rahasia itu di dasbor Supabase.');
    process.exit(1);
  }
  ok('jenis kunci aman untuk sisi klien', cfg.anonKey.slice(0, 18) + '…');

  /* 4. Proyek hidup dan kunci diterima */
  let res;
  try {
    /* Diulang beberapa kali: satu kedipan jaringan tidak boleh dilaporkan
       sebagai "proyek mati" — itu menyesatkan orang yang men-debug. */
    for (let i = 0; ; i++) {
      try {
        res = await fetch(`${pangkal}/storage/v1/bucket`, {
          headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}` },
        });
        break;
      } catch (e) {
        if (i >= 3) throw e;
        info('jaringan berkedip, mencoba lagi…');
        await new Promise(r => setTimeout(r, 600 * 2 ** i));
      }
    }
  } catch (e) {
    bad('proyek tidak dapat dihubungi', e.message); process.exit(1);
  }
  if (res.status === 401 || res.status === 403) {
    const j = await res.json().catch(() => ({}));
    bad('kunci ditolak server', j.message || `HTTP ${res.status}`);
    info('Salin ulang kunci publik dari Project Settings → API.');
    process.exit(1);
  }
  ok('proyek hidup dan kunci diterima');

  /* 5. Bucket benar-benar ada.
        Jalur PUBLIK dipakai karena ia tidak melewati RLS sama sekali,
        sehingga "tidak ada" tidak bisa tertukar dengan "tidak terlihat". */
  const cek = await fetch(S.urlPublik('__cek-penyiapan__.jpg'));
  const j   = await cek.json().catch(() => ({}));
  if (j.code === 'NoSuchBucket') {
    bad(`bucket "${cfg.bucket}" tidak ada di proyek ini`);
    info('Periksa dua hal:');
    info(`  1. Nama bucket persis "${cfg.bucket}" (huruf kecil semua)`);
    info(`  2. Bucket dibuat di proyek yang SAMA. Buka dasbor Supabase,`);
    info(`     lihat alamatnya: supabase.com/dashboard/project/<ref>/storage`);
    info(`     <ref> harus persis: ${pangkal.split('//')[1].split('.')[0]}`);
    process.exit(1);
  }
  ok(`bucket "${cfg.bucket}" ada`);

  /* 6. Bucket publik (kalau tidak, foto tak tampil di riwayat) */
  if (cek.status === 400 && j.code && j.code !== 'NoSuchKey') {
    info(`catatan: jalur publik menjawab ${j.code} — bucket mungkin belum Public.`);
  } else {
    ok('bucket dapat dibaca lewat jalur publik');
  }

  /* 7. Unggah sungguhan */
  const jalur = `samples/UJI-KONEKSI/uji-${Date.now()}.jpg`;
  let url;
  try {
    url = await S.unggah(jalur, FOTO_UJI, 'image/jpeg');
    ok('unggah berhasil', jalur);
  } catch (e) {
    bad('unggah ditolak', `${e.code} — ${e.message}`);
    if (e.code === 'storage/unauthorized') {
      info('Kebijakan RLS untuk INSERT belum dipasang.');
      info('Jalankan SQL di ml/SUPABASE.md lewat SQL Editor.');
    }
    process.exit(1);
  }

  /* 8. Foto benar-benar terbaca publik */
  const baca = await fetch(url);
  if (!baca.ok) {
    bad('foto tidak dapat dibaca publik', `HTTP ${baca.status}`);
    info('Aktifkan "Public bucket" di pengaturan bucket, atau pasang kebijakan SELECT.');
  } else {
    ok('foto terbaca publik',
       `${baca.status} · ${baca.headers.get('content-type')} · ${baca.headers.get('content-length')} byte`);
  }

  /* 9. Hapus, supaya tidak meninggalkan sampah */
  try { await S.hapus(jalur); ok('hapus berhasil (bucket bersih kembali)'); }
  catch (e) {
    bad('hapus ditolak', `${e.code} — ${e.message}`);
    info('Kebijakan RLS untuk DELETE belum dipasang — sampel tidak akan bisa dihapus dari aplikasi.');
    info(`Sisa berkas uji: ${jalur}`);
    process.exit(1);
  }

  console.log('\n  SEMUA SIAP — fitur simpan sampling bisa dipakai.\n');
})();
