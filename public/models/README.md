# Folder Model AI

Letakkan di sini hasil export dari `ml/export_onnx.py`:

- `algae-yolov8m.onnx` — model deteksi mikroalga (dijalankan di browser)
- `labels.json` — daftar nama kelas: `{ "names": ["Chlorella_sp", ...] }`

Selama kedua file ini belum ada, aplikasi berjalan dalam **Mode Analisis Kualitas Air**
(kekeruhan, warna, risiko alga) tanpa deteksi spesies. Begitu file diunggah dan
di-deploy (`firebase deploy --only hosting`), halaman Deteksi otomatis mengaktifkan
deteksi spesies — tidak perlu ubah kode.

Lihat `ml/README.md` untuk cara melatih & meng-export model.
