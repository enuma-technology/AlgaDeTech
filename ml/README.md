# AlgaDeTech — Pipeline Machine Learning

Melatih model deteksi mikroalga **YOLOv8m** dari dataset Kaggle, lalu meng-export-nya
supaya fitur **Scan** di aplikasi bisa mendeteksi spesies secara nyata.

Arsitektur inference: **di browser (ONNX Runtime Web)** — tidak perlu server maupun
Blaze plan. Model `.onnx` cukup diletakkan di `public/models/` lalu di-deploy.

> ⭐ **Cara termudah (Windows, sekali klik):** klik dua kali **`LATIH_MODEL.bat`** di folder
> proyek. Skrip otomatis memasang Python (bila belum ada), membuat virtual environment,
> memasang dependensi, mengunduh dataset Kaggle, melatih, meng-export ke `public/models/`,
> lalu menawarkan deploy. Kamu hanya perlu menaruh `kaggle.json` di `%USERPROFILE%\.kaggle\`.
>
> ⭐ **Tanpa GPU / lebih cepat:** buka **`ml/AlgaDeTech_Training_Colab.ipynb`** di
> [Google Colab](https://colab.research.google.com) (GPU gratis) dan jalankan sel dari atas
> ke bawah.
>
> Keduanya mendukung dataset **klasifikasi** (folder per spesies, **tanpa anotasi**) maupun
> **deteksi**. Panduan manual di bawah untuk kontrol penuh.

## 🖱️ Opsi Sekali-Klik (Windows)

1. (Sekali) Simpan `kaggle.json` ke `%USERPROFILE%\.kaggle\` — token dari kaggle.com → Account → Create New API Token.
2. Klik dua kali **`LATIH_MODEL.bat`**.
3. Masukkan slug dataset (mis. `mescheb/algae-classification`) dan jumlah epoch → tunggu selesai.

> Catatan: pemasangan pertama mengunduh PyTorch (bisa >1 GB). Tanpa GPU, pelatihan
> **klasifikasi** tetap jalan tapi lebih lambat — kecilkan epoch bila perlu.

---

## Alur Singkat

```
1. Siapkan Kaggle API   →  ~/.kaggle/kaggle.json
2. python ml/download_data.py      # unduh dataset gambar mikroalga + kekeruhan air
3. (anotasi/susun ke format YOLO)  # lihat "Menyiapkan Dataset" di bawah
4. python ml/train.py --epochs 100 # latih (butuh GPU / Google Colab)
5. python ml/export_onnx.py        # export → public/models/ + functions/model/
6. firebase deploy --only hosting  # model aktif di web
```

Setelah langkah 6, halaman **Deteksi** otomatis mendeteksi:
1. **River Health Score** (gabungan Shannon H' + kekeruhan air)
2. **Spesies mikroalga** (dari YOLOv8)
3. **Deskripsi mikroalga** (dari koleksi `species` di Firestore)

---

## 1. Kaggle API

1. Buka kaggle.com → **Account** → **Create New API Token** → unduh `kaggle.json`.
2. Simpan ke:
   - Windows: `%USERPROFILE%\.kaggle\kaggle.json`
   - Linux/Mac: `~/.kaggle/kaggle.json` lalu `chmod 600 ~/.kaggle/kaggle.json`

## 2. Unduh Dataset

Edit **`ml/datasets.txt`** — verifikasi setiap slug di kaggle.com dulu (slug bisa berubah).
Dua jenis dataset:
- `algae|...` — **gambar & jenis mikroalga** (untuk melatih deteksi spesies)
- `water|...` / `turbidity|...` — **kekeruhan & kualitas air** (kalibrasi analisis air)

```bash
pip install -r ml/requirements.txt
python ml/download_data.py     # → ml/data/raw/
```

## 3. Menyiapkan Dataset (format YOLO)

Deteksi objek butuh anotasi **bounding box**. Bila dataset Kaggle hanya berupa
klasifikasi (1 gambar = 1 label tanpa kotak), Anda perlu menganotasi ulang, mis. dengan
[Roboflow](https://roboflow.com) atau [labelImg](https://github.com/HumanSignal/labelImg).

Susun hasilnya menjadi:
```
ml/data/algae/
  images/train/  images/val/
  labels/train/  labels/val/   # .txt: "class cx cy w h" (0..1)
```
Nama kelas diatur di **`ml/data.yaml`** — HARUS sama dengan `SPECIES_INDICATOR`
di `functions/main.py`.

> Dataset kekeruhan air (tabular) tidak dipakai untuk YOLO; gunakan untuk memvalidasi/
> mengkalibrasi ambang di `public/js/vision.js` (fungsi `analyzeWater`).

## 4. Latih

```bash
python ml/train.py --epochs 100 --imgsz 640 --batch 16
```
Tanpa GPU? Jalankan langkah 2–5 di **Google Colab** (Runtime → GPU) — gratis.

## 5. Export

```bash
python ml/export_onnx.py
```
Menghasilkan:
- `public/models/algae-yolov8m.onnx` + `public/models/labels.json` → inference di browser
- `functions/model/algae_yolov8m.pt` → untuk Cloud Function (opsional, butuh Blaze)

## 6. Deploy

```bash
firebase deploy --only hosting
```

---

## Catatan

- **Sebelum model ada**, scan tetap berfungsi dalam **Mode Analisis Kualitas Air**:
  menghitung kejernihan, kekeruhan, warna air, dan risiko alga langsung dari foto —
  tanpa model AI. Skor kesehatan dihitung dari sini.
- Semakin banyak & bervariasi data latih, semakin akurat deteksi spesiesnya.
- Model `.onnx` sebaiknya < 40 MB agar cepat dimuat di HP. YOLOv8m ≈ 50 MB;
  bila terlalu berat untuk mobile, latih **YOLOv8s** (`--model yolov8s.pt`).
