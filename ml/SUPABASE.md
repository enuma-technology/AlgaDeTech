# Penyiapan Supabase Storage (foto sampel)

Foto sampel disimpan di **Supabase Storage**, bukan Firebase Storage.
Alasannya: bucket Firebase tidak pernah dibuat di proyek `algadetech`
(404 dari Firebase Storage API maupun Google Cloud Storage API), dan untuk
proyek baru Firebase mensyaratkan paket Blaze berbayar.

Sebelum langkah di bawah selesai, tombol **Simpan Hasil Sampling** akan
menolak dengan pesan yang jelas — bukan gagal diam-diam.

## 1. Buat proyek dan bucket

1. Daftar di <https://supabase.com> → **New project**.
   Pilih region terdekat (**Southeast Asia (Singapore)**).
2. **Storage** → **New bucket**
   - Name: `sample`
   - **Public bucket: aktif** ← wajib, agar foto bisa ditampilkan di riwayat
   - File size limit: `2 MB` (foto sudah diperkecil ke ~250 KB)
   - Allowed MIME types: `image/jpeg, image/png, image/webp`

## 2. Salin kunci ke aplikasi

**Project Settings → API**, lalu isi `public/js/supabase.js`:

```js
const supabaseConfig = {
  url:     "https://xxxxxxxx.supabase.co",   // Project URL
  anonKey: "eyJhbGciOi...",                  // kunci "anon public"
  bucket:  "sample",
};
```

> Yang disalin adalah kunci **anon public**. Kunci **service_role** tidak
> boleh menyentuh berkas ini — ia melewati seluruh RLS dan bila bocor
> memberi akses penuh ke database.

Kunci `anon` memang dirancang untuk dipasang di sisi klien; pengamanannya
ada pada kebijakan RLS di bawah, sama seperti `apiKey` Firebase.

## 3. Kebijakan RLS

**SQL Editor** → jalankan:

```sql
-- Siapa pun boleh MELIHAT foto (riwayat sampling bersifat publik,
-- sama seperti aturan `allow read: if true` di firestore.rules).
create policy "foto sampel boleh dibaca publik"
  on storage.objects for select
  using ( bucket_id = 'sample' );

-- Unggahan hanya boleh masuk ke folder samples/ dan hanya berupa gambar.
create policy "unggah foto sampel"
  on storage.objects for insert
  with check (
    bucket_id = 'sample'
    and (storage.foldername(name))[1] = 'samples'
    and lower(right(name, 4)) in ('.jpg', 'jpeg', '.png', 'webp')
  );

-- Penghapusan dibatasi ke folder yang sama.
create policy "hapus foto sampel"
  on storage.objects for delete
  using (
    bucket_id = 'sample'
    and (storage.foldername(name))[1] = 'samples'
  );
```

> Nama bucket di SQL harus **persis** sama dengan `bucket` di
> `public/js/supabase.js`. Perhatikan bahwa bucket bernama `sample`
> (ejaan Inggris) sedangkan FOLDER di dalamnya bernama `samples` — beda
> satu huruf, dan keduanya memang begitu.

## Batas kejujuran yang perlu diketahui

Aplikasi ini berjalan **tanpa backend**, jadi kunci unggahnya ada di dalam
JavaScript yang bisa dibaca siapa saja. Kebijakan di atas membatasi
*di mana* dan *apa* yang boleh diunggah, tetapi **tidak bisa memastikan
siapa** yang mengunggah — Supabase tidak mengenali Firebase Auth.

Praktisnya: orang yang membongkar kodenya bisa ikut mengunggah gambar ke
bucket Anda, atau menghapus foto orang lain bila tahu jalurnya.

Untuk aplikasi sekolah dengan pengguna terbatas, risiko ini kecil dan
sepadan. Kalau aplikasinya dibuka untuk publik luas, ada dua jalan:

1. **Pakai Supabase Auth** menggantikan Firebase Auth, lalu ganti
   `with check` menjadi `(storage.foldername(name))[2] = auth.uid()::text`
   — ini mengunci tiap pengguna ke foldernya sendiri.
2. **Kembali ke Firebase Storage** dengan paket Blaze, yang menyatu dengan
   Firebase Auth dan sudah punya aturan per-pengguna di `storage.rules`.

Jalur berkas sengaja dipertahankan (`samples/<uid>/<sampleId>.jpg`) supaya
perpindahan ke salah satu dari dua jalan itu tidak perlu memindahkan data.

## Kapasitas

Foto diperkecil ke 1600 px (~250 KB) sebelum diunggah, jadi jatah gratis
~1 GB memuat sekitar **4.000 sampel**.

## Memeriksa penyiapan

```bash
node uji/koneksi-supabase.js   # periksa penyiapan sungguhan ke server Anda
node uji/unggah.js             # uji logika, tanpa menyentuh jaringan
```

`koneksi-supabase.js` memeriksa berurutan: konfigurasi terisi, bentuk URL,
jenis kunci (menolak kunci rahasia), proyek hidup, bucket ada, bucket
publik, unggah, baca publik, lalu hapus. Foto ujinya 692 byte dan dihapus
kembali, jadi tidak meninggalkan sampah.

Setiap kegagalan menyebutkan langkah perbaikannya.

### "Bucket not found" padahal sudah dibuat

Hampir selalu karena bucket dibuat di **proyek Supabase yang berbeda**.
Buka dasbor lalu lihat alamatnya:

```
supabase.com/dashboard/project/<ref>/storage/buckets
```

`<ref>` di situ harus persis sama dengan bagian awal `url` di
`public/js/supabase.js`. Kalau berbeda, salah satunya harus disamakan.

Pemeriksaan ini memakai jalur **publik** yang tidak melewati RLS, jadi
"tidak ada" tidak mungkin tertukar dengan "ada tapi tidak terlihat".
