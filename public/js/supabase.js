/* ================================================================
   AlgaDeTech — Penyimpanan Foto Sampel (Supabase Storage)

   PENYIAPAN (sekali saja):
     1. Buat proyek di https://supabase.com  (paket gratis: ~1 GB).
     2. Storage → New bucket → nama `sampel` → centang **Public bucket**.
     3. Project Settings → API → salin **Project URL** dan kunci **anon
        public** ke `supabaseConfig` di bawah.
     4. SQL Editor → jalankan kebijakan RLS di ml/SUPABASE.md.

   Dipakai lewat REST langsung, bukan SDK: menghemat ~100 KB unduhan per
   kunjungan dan tidak menambah ketergantungan CDN yang harus diurus
   service worker. Yang dibutuhkan hanya unggah, hapus, dan URL publik.

   Kunci `anon` memang untuk dipasang di sisi klien — pengamanannya ada
   pada kebijakan RLS di server, sama seperti apiKey Firebase. Ia BUKAN
   kunci `service_role`; kunci itu tidak boleh menyentuh berkas ini.
   ================================================================ */

const supabaseConfig = {
  url:     "",          // mis. "https://abcdefgh.supabase.co"
  anonKey: "",          // kunci "anon public", BUKAN "service_role"
  bucket:  "sampel",
};

const SupaStorage = (() => {

  const _bersih = s => String(s || '').replace(/\/+$/, '');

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
    let pesan = `HTTP ${res.status}`;
    try {
      const j = await res.json();
      pesan = j.message || j.error || pesan;
    } catch { /* badan bukan JSON — pakai status apa adanya */ }
    const e = new Error(pesan);
    e.status = res.status;
    /* Dipetakan ke kode bergaya Firebase supaya pesanGalat() di db.js
       tidak perlu tahu penyimpanannya siapa. */
    e.code = res.status === 401 || res.status === 403 ? 'storage/unauthorized'
           : res.status === 413                       ? 'storage/quota-exceeded'
           : res.status === 404                       ? 'storage/bucket-not-found'
           : 'storage/unknown';
    return e;
  }

  async function unggah(path, berkas, contentType) {
    if (!terpasang()) {
      const e = new Error('Penyimpanan foto belum dikonfigurasi.');
      e.code = 'storage/not-configured';
      throw e;
    }
    const res = await fetch(`${_pangkal()}/${supabaseConfig.bucket}/${_amanPath(path)}`, {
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
    const res = await fetch(`${_pangkal()}/${supabaseConfig.bucket}/${_amanPath(path)}`, {
      method: 'DELETE',
      headers: _kepala(),
    });
    if (!res.ok) throw await _galat(res);
    return true;
  }

  return { terpasang, unggah, hapus, urlPublik, config: supabaseConfig };
})();

if (typeof window !== 'undefined') window.SupaStorage = SupaStorage;
