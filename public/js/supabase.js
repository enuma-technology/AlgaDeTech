/* ================================================================
   AlgaDeTech — Penyimpanan Foto Sampel (Supabase Storage)

   PENYIAPAN (sekali saja):
     1. Buat proyek di https://supabase.com  (paket gratis: ~1 GB).
     2. Storage → New bucket → nama `sample` → centang **Public bucket**.
     3. Project Settings → API → salin **Project URL** (bentuknya
        `https://<ref>.supabase.co`, TANPA akhiran `/rest/v1`) dan kunci
        publik ke `supabaseConfig` di bawah. Kunci publik boleh format lama
        (`eyJ...`, "anon public") maupun baru (`sb_publishable_...`);
        yang TIDAK boleh adalah `service_role` / `sb_secret_...`.
     4. SQL Editor → jalankan kebijakan RLS di ml/SUPABASE.md.

   Dipakai lewat REST langsung, bukan SDK: menghemat ~100 KB unduhan per
   kunjungan dan tidak menambah ketergantungan CDN yang harus diurus
   service worker. Yang dibutuhkan hanya unggah, hapus, dan URL publik.

   Kunci `anon` memang untuk dipasang di sisi klien — pengamanannya ada
   pada kebijakan RLS di server, sama seperti apiKey Firebase. Ia BUKAN
   kunci `service_role`; kunci itu tidak boleh menyentuh berkas ini.
   ================================================================ */

const supabaseConfig = {
  url:     "https://mlddprzzlskbhutddabk.supabase.co",   // Project URL saja, TANPA /rest/v1
  anonKey: "sb_publishable_Sw24AMoHyjjssUJ7tN5THA_6YTVF3AC",          // kunci "anon public", BUKAN "service_role"
  bucket:  "sample",
};

const SupaStorage = (() => {

  /* Dasbor Supabase memajang URL berakhiran `/rest/v1` di bagian API Docs,
     dan itu endpoint DATABASE — bukan pangkal proyek. Menyalinnya bulat-bulat
     menghasilkan .../rest/v1/storage/v1/object yang selalu 404. Karena
     kesalahannya sangat mudah terjadi, dibetulkan di sini saja. */
  const _bersih = s => String(s || '')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/(rest|auth|storage|realtime)\/v\d+$/, '');

  /* Belum dikonfigurasi = fitur simpan sengaja dimatikan dengan pesan
     yang jelas, bukan gagal diam-diam seperti sebelumnya. */
  function terpasang() {
    return !!(_bersih(supabaseConfig.url) && supabaseConfig.anonKey && supabaseConfig.bucket);
  }

  function _pangkal() {
    return `${_bersih(supabaseConfig.url)}/storage/v1/object`;
  }

  function _kepala() {
    return {
      apikey: supabaseConfig.anonKey,
      Authorization: `Bearer ${supabaseConfig.anonKey}`,
    };
  }

  /* Supabase menolak spasi dan karakter aneh di nama objek. */
  function _amanPath(path) {
    return String(path).split('/').map(encodeURIComponent).join('/');
  }

  async function _galat(res) {
    let pesan = `HTTP ${res.status}`, kodeSupa = '', statusBadan = 0;
    try {
      const j = await res.json();
      pesan = j.message || j.error || pesan;
      kodeSupa = j.code || '';
      statusBadan = parseInt(j.statusCode, 10) || 0;
    } catch { /* badan bukan JSON — pakai status apa adanya */ }

    /* Status HTTP Supabase tidak selalu sama dengan status di dalam
       badannya: bucket yang tidak ada dijawab HTTP 400 padahal badannya
       berbunyi statusCode "404". Kalau hanya res.status yang dibaca,
       pesannya jatuh jadi "gagal umum" dan pengguna tidak diberi tahu
       bahwa yang salah cuma nama bucket-nya. */
    const st = statusBadan || res.status;

    const e = new Error(pesan);
    e.status = res.status;
    /* Dipetakan ke kode bergaya Firebase supaya pesanGalat() di db.js
       tidak perlu tahu penyimpanannya siapa. */
    e.code = kodeSupa === 'NoSuchBucket'                ? 'storage/bucket-not-found'
           : st === 401 || st === 403                   ? 'storage/unauthorized'
           : st === 404                                 ? 'storage/bucket-not-found'
           : st === 409                                 ? 'storage/already-exists'
           : st === 413                                 ? 'storage/quota-exceeded'
           : 'storage/unknown';
    return e;
  }

  /* Coba ulang HANYA bila fetch-nya sendiri melempar — artinya
     permintaannya tidak pernah sampai, jadi mengulang aman dan tidak
     mungkin menghasilkan berkas ganda. Galat HTTP (izin, kuota, bucket
     salah) TIDAK diulang: mengulangnya cuma menunda pesan yang benar.

     Ini penting di lapangan: sinyal seluler di tepi sungai sering
     berkedip, dan satu kedipan seharusnya tidak membatalkan sampel yang
     sudah susah payah diambil. */
  async function _kirim(url, opsi, coba = 3) {
    let last;
    for (let i = 0; i < coba; i++) {
      try { return await fetch(url, opsi); }
      catch (e) {
        last = e;
        if (i < coba - 1) await new Promise(r => setTimeout(r, 500 * Math.pow(2, i)));
      }
    }
    const e = new Error('Koneksi terputus saat mengunggah foto.');
    e.code = 'storage/retry-limit-exceeded';
    e.cause = last;
    throw e;
  }

  async function unggah(path, berkas, contentType) {
    if (!terpasang()) {
      const e = new Error('Penyimpanan foto belum dikonfigurasi.');
      e.code = 'storage/not-configured';
      throw e;
    }
    const res = await _kirim(`${_pangkal()}/${supabaseConfig.bucket}/${_amanPath(path)}`, {
      method: 'POST',
      headers: {
        ..._kepala(),
        'Content-Type': contentType || 'application/octet-stream',
        'Cache-Control': 'public, max-age=604800',
        'x-upsert': 'false',
      },
      body: berkas,
    });
    if (!res.ok) throw await _galat(res);
    return urlPublik(path);
  }

  function urlPublik(path) {
    return `${_pangkal()}/public/${supabaseConfig.bucket}/${_amanPath(path)}`;
  }

  async function hapus(path) {
    if (!terpasang()) return false;
    const res = await _kirim(`${_pangkal()}/${supabaseConfig.bucket}/${_amanPath(path)}`, {
      method: 'DELETE',
      headers: _kepala(),
    });
    if (!res.ok) throw await _galat(res);
    return true;
  }

  return { terpasang, unggah, hapus, urlPublik, config: supabaseConfig };
})();

if (typeof window !== 'undefined') window.SupaStorage = SupaStorage;
