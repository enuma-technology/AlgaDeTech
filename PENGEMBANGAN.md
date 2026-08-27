# AlgaDeTech — Dokumentasi Pengembang

> Mencari **cara memakai aplikasinya**? Lihat **[README.md](README.md)**.

Aplikasi untuk mendeteksi jenis mikroalga beserta tingkat kekeruhan pada perairan sungai,
lalu menerjemahkannya menjadi **River Health Score** 0–100.

Dibangun sebagai PWA di atas Firebase Hosting + Firestore + Storage, dengan inferensi
YOLOv8m yang dapat berjalan di browser (ONNX Runtime Web) maupun di Cloud Functions (Python).

---

## Struktur Halaman

| Berkas | Peran | Butuh login |
|---|---|---|
| `public/index.html` | **Company profile** — landing publik: profil, visi–misi, fitur, metodologi, tim, FAQ, form kontak | tidak |
| `public/home.html` | **Beranda aplikasi** — ringkasan kondisi sungai, lencana, riwayat sampling | ya |
| `public/auth.html` | Masuk / daftar (email–password & Google) | — |
| `public/onboarding.html` | Pengenalan 4 slide untuk pengguna baru | tidak |
| `public/detect.html` | Alur deteksi; juga menampilkan sampel tersimpan lewat `detect.html?id=<sampleId>` | ya |
| `public/map.html` | Peta titik sampling (Leaflet) | ya |
| `public/literacy.html`, `public/article.html` | Konten literasi lingkungan | tidak |
| `public/profile.html` | Profil, poin, level, lencana, pengaturan | ya |
| `public/sample-ui.html` | Mockup desain mandiri (tidak ditautkan dari aplikasi) | — |

Alur masuk: `index.html` → tombol **Buka Aplikasi** mengarahkan otomatis ke
`home.html` (sudah login), `auth.html` (sudah pernah onboarding), atau `onboarding.html`
(pengguna baru). `manifest.json` memakai `start_url: /home.html`, sehingga PWA yang
dipasang langsung membuka aplikasi, bukan halaman profil.

---

## Struktur Data Firestore

Semua penulisan melewati `public/js/db.js`, yang menormalkan nilai (tanpa `undefined`,
`NaN`, atau teks tak terbatas) sebelum dikirim. Bentuk dokumen juga divalidasi ulang di
`firestore.rules`, sehingga koleksi tetap rapi meski ditulis dari klien.

### `samples/{sampleId}` — skema v2

```jsonc
{
  "schemaVersion": 2,
  "sampleId": "…",                  // sama dengan ID dokumen
  "uid": "…",                       // pemilik
  "timestamp":  "<serverTimestamp>", // kunci pengurutan seluruh query
  "createdAt":  "<serverTimestamp>",
  "updatedAt":  "<serverTimestamp>",

  "location": { "name": "Sungai Ciliwung", "coords": { "lat": -6.2, "lng": 106.8 }, "hasCoords": true },
  "image":    { "url": "https://…", "path": "samples/<uid>/<sampleId>.jpg", "sizeBytes": 214233, "contentType": "image/jpeg" },
  "health":   { "score": 82, "label": "Baik", "source": "ai+air", "shannonH": 3.12,
                "eutrophicFlag": false, "dominantGenus": "Chlorella" },

  "detections": [                    // terurut dari jumlah sel terbanyak
    { "name": "Chlorella_sp", "klass": "Chlorophyceae", "count": 12, "confidence": 0.94, "indicator": "bersih" }
  ],
  "summary":  { "speciesCount": 1, "totalDetected": 12, "avgConfidence": 0.94 },
  "water":    { "clarityScore": 71, "turbidityIndex": 29, "turbidity": "Jernih",
                "bloomRisk": 0.12, "colorCast": "Hijau", "greenRatio": 0.38, "brightness": 0.62 }
}
```

Perubahan penting dibanding versi sebelumnya:

- Empat array sejajar (`species`/`counts`/`confidences`/`indicators`) digabung menjadi satu
  array objek `detections` — tidak mungkin lagi kehilangan keselarasan indeks.
- Field dikelompokkan (`location` / `image` / `health` / `summary` / `water`).
- `image.path` disimpan, sehingga penghapusan foto tidak lagi menebak nama berkas.
- Penulisan sampel + pembaruan statistik pengguna dibungkus **WriteBatch** (atomik) dan
  memakai `set(..., { merge: true })`, sehingga tetap benar walau dokumen `users` belum ada.
- Dokumen lama (v1) tetap terbaca: setiap pembacaan melewati normalisasi di `db.js` yang
  mengembalikan bentuk sama untuk semua versi, jadi tidak perlu migrasi data.

### `users/{uid}`

```jsonc
{
  "schemaVersion": 2, "uid": "…", "displayName": "…", "email": "…", "avatar": null,
  "role": "citizen", "points": 120, "level": 2, "totalSamples": 12, "badges": ["explorer", "guardian"],
  "settings": { "theme": "light-neuro", "notifications": true },
  "createdAt": "…", "updatedAt": "…", "lastSampleAt": "…"
}
```

Lencana dan level tidak diberikan secara manual: `DB.syncProgress(uid)` menghitungnya
dari data sampling yang benar-benar ada (jumlah sampling, spesies unik, lokasi unik,
sungai berlabel “Baik”) dan hanya menambahkan yang belum dimiliki.

### `contacts/{autoId}`

Pesan dari form di halaman company profile. Boleh **dibuat** siapa saja (termasuk tamu),
tetapi tidak dapat dibaca/diubah dari klien — hanya lewat Firebase Console atau Admin SDK.

```jsonc
{
  "schemaVersion": 1, "name": "…", "email": "…", "subject": "Kolaborasi Riset",
  "message": "…", "status": "new", "source": "company-profile",
  "uid": null, "userAgent": "…", "createdAt": "<serverTimestamp>"
}
```

### `articles/{id}` & `species/{id}`

Konten literasi. Baca publik, tulis hanya lewat Admin SDK (`scripts/seed.js`).

### Indeks

`firestore.indexes.json` mendaftarkan composite index `samples(uid ASC, timestamp DESC)`
yang dibutuhkan query riwayat per pengguna. Selama indeks belum dideploy, `DB.getSamples()`
otomatis mundur ke query sederhana lalu mengurutkan di klien agar UI tetap berjalan.

---

## Ikon

Ikon antarmuka memakai SVG inline melalui elemen kustom `<app-icon name="…">`
(`public/js/icons.js`). Sebelumnya aplikasi memuat `cdn.lordicon.com`, tetapi mayoritas
berkas ikon di sana sudah mengembalikan 404 — ikon navigasi hilang dan setiap halaman
melempar galat JSON. SVG inline juga membuat ikon tetap tampil saat offline.

Warna ikon diatur murni lewat CSS (`currentColor`): `.ldi-acc` → `--accent`,
`.ldi-sec`/`.ldi-nav` → `--muted`.

---

## Menjalankan

```bash
firebase emulators:start --only hosting     # http://localhost:5000
firebase deploy --only hosting,firestore:rules,firestore:indexes,storage
node scripts/seed.js                        # butuh GOOGLE_APPLICATION_CREDENTIALS
```

---

## Yang perlu diisi sendiri

- `public/index.html` — bagian **Tim** (nama, peran, inisial) dan **Kontak**
  (email, situs, wilayah) masih berisi placeholder; keduanya ditandai komentar HTML.
- `public/models/` — berkas model ONNX. Selama belum ada, aplikasi otomatis berjalan
  dalam mode analisis kualitas air.

## Menjalankan uji

```bash
./uji/semua.sh                       # SEMUA suite, dinilai dari kode keluar
```

Jalankan itu, bukan memeriksa keluarannya dengan `grep`. Pernah terjadi:
harness kalibrasi mati karena galat sintaks, dan `grep -c GAGAL`
melaporkannya sebagai "0 gagal" — suite yang tidak jalan sama sekali
terlihat seperti lulus.

Satuan:

```bash
node uji/navigasi.js                 # tombol Back tidak meninggalkan halaman kosong
node uji/skor.js                     # River Health Score: tidak runtuh ke nol
node uji/datasheet.js                # 20 kelas model menemukan datasheet
node uji/tampilan.js                 # render + kelas CSS tak terdefinisi
node uji/riwayat.js                  # foto spesies muncul lagi di riwayat
node uji/unggah.js                   # perkecilan foto + Supabase + pesan galat
node uji/koneksi-supabase.js         # penyiapan Supabase ke server sungguhan
python3 ml/kalibrasi/kalibrasi.py    # analisis air: sintetis + foto nyata
```

Keduanya memuat berkas di `public/js/` yang **asli** — tidak ada salinan
logika di dalam uji, jadi uji selalu menguji kode yang benar-benar tayang.

## Penyimpanan foto

Foto sampel disimpan di **Supabase Storage**, bukan Firebase Storage —
bucket Firebase tidak pernah dibuat di proyek ini dan untuk proyek baru
Firebase mensyaratkan paket berbayar. Penyiapannya (bucket, kunci,
kebijakan RLS) ada di **[ml/SUPABASE.md](ml/SUPABASE.md)**.

Sebelum `supabaseConfig` di `public/js/supabase.js` diisi, tombol Simpan
menolak dengan pesan yang jelas — bukan gagal diam-diam.

## Datasheet alga

Koleksi Firestore `species` berisi **30 datasheet**: 20 genus mikroalga
(cakupannya sama persis dengan kelas model di `functions/main.py` dan
`ml/data.yaml`, sehingga tidak ada kelas yang terdeteksi tapi tak punya
keterangan) dan 10 genus rumput laut perairan Indonesia di
`scripts/datasheet-makro.js`.

Sumber datanya `scripts/datasheet-alga.js`. Untuk menulis ulang ke Firestore:

```bash
node scripts/seed-datasheet.js            # pratinjau, tidak menulis
node scripts/seed-datasheet.js --tulis    # benar-benar menyimpan
node uji/datasheet.js                     # pastikan tiap kelas menemukan datasheet
node uji/tampilan.js                      # render datasheet + kelas CSS yang tidak terdefinisi
```

Skrip memakai kredensial `firebase login` yang sudah ada, menulis dengan
merge, dan tidak pernah menghapus — dokumen lama hanya ditandai
`relevan: false`. Cadangan koleksi sebelum perubahan ada di `ml/cadangan/`.

### Foto contoh datasheet

Foto 30 genus ada di `public/img/species/` — dilayani **Firebase Hosting**
sebagai aset statis, bukan Supabase. Alasannya: foto datasheet sama untuk
semua orang, jadi ia pantas dapat CDN, ikut terversi di git, ikut cache
service worker (datasheet terbaca saat luring), dan tidak memakan kuota
Supabase yang jatahnya sepuluh kali lebih sempit. Supabase disimpan khusus
untuk foto sampel pengguna.

Semuanya dari Wikimedia Commons berlisensi bebas; atribusinya wajib dan
tercantum di `public/img/species/ATRIBUSI.md` serta di bawah tiap foto.

```bash
node scripts/panen-foto.js                      # pratinjau pilihan
node scripts/panen-foto.js --kandidat Spirogyra # lihat kandidat lain
node scripts/panen-foto.js --lembar Spirogyra 0 3  # unduh utk dinilai mata
node scripts/panen-foto.js --unduh              # unduh + ubah ke WebP
```

Pilihan otomatis **tidak boleh dipercaya bulat-bulat** — penilaiannya
berdasarkan judul dan tidak bisa melihat isi gambar. Empat genus memakai
pilihan manual yang alasannya ditulis di `PILIHAN` dalam skrip itu.
