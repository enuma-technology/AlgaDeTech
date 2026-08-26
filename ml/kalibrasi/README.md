# Kalibrasi analisis kekeruhan

Menguji `analyzeWater()` di `public/js/vision.js` terhadap foto nyata dan
adegan sintetis. Tidak ada salinan logika di sini — `jalankan.js` memuat
`vision.js` yang asli, jadi uji ini selalu menguji kode yang benar-benar
tayang.

## Menjalankan

```bash
python3 ml/kalibrasi/kalibrasi.py             # semuanya
python3 ml/kalibrasi/kalibrasi.py --sintetis  # regresi saja (cepat)
python3 ml/kalibrasi/kalibrasi.py --foto      # foto nyata saja
```

Butuh `python3` (Pillow + numpy) dan `node`. Keluar dengan kode 1 bila ada
adegan sintetis yang gagal.

## Menambah foto

1. Salin foto ke `ml/kalibrasi/foto/`.
2. Tambahkan barisnya di `label.csv` dengan **kondisi air yang sebenarnya**:
   `bersih`, `agak keruh`, `keruh`, atau `sangat keruh`.
3. Jalankan ulang.

Label itu bagian yang tidak bisa ditebak dari gambar. Tanpa label, angka
yang keluar hanya bisa dibandingkan satu sama lain — tidak bisa dinilai
benar atau salah, dan ambang di `CAL` tidak bisa disetel.

Makin banyak foto berlabel, makin ketat ambangnya bisa disetel. Kalau ada
data pembanding sungguhan (turbidimeter/NTU), tulis angkanya di kolom
`catatan` — itu yang membuat skala 0–100 punya arti fisik, bukan sekadar
urutan.

## Adegan sintetis

Bukan pengganti foto nyata, melainkan jaring pengaman: menyetel ambang agar
satu foto terbaca benar sering diam-diam merusak kasus lain. Yang dijaga:

| Adegan | Menjaga agar |
|---|---|
| `foldscope_bersih` / `_kotor` | arah dasarnya tidak terbalik |
| `bloom_alga` | air hijau pekat terdeteksi |
| `foldscope_bersih_lampu_hangat` | lampu hangat tidak dikira sedimen |
| `sungai_jernih` | batu di dasar tidak dikira partikel tersuspensi |
| `sungai_berlumpur` | jalur warna coklat tetap bekerja |
| `okuler_bersih` / `_kotor` | cincin hitam mikroskop tidak dihitung sebagai materi |
| `okuler_elips_bersih` | bidang okuler yang gepeng karena canvas tetap dikenali |
| `alga_hijau_kekuningan` | klorofil kuning-hijau tidak dikira sedimen coklat |
| `sedimen_coklat` | sedimen sejati (R > G) tetap terbaca coklat |
| `terlalu_gelap` / `silau` | mutu foto buruk ditandai, bukan dilaporkan seolah pasti |
| `makro_jernih_biru` … `makro_keruh_putih` | jalur cahaya pantul benar di wadah berwarna **dan** putih |
| `makro_alga_permukaan` / `_tanpa_alga` | lemna kuning-hijau terdeteksi, dan tidak ada positif palsu |

## Hijau lawan coklat

Pembeda alga (klorofil) dari sedimen bukan "kuning atau tidak" — keduanya
kuning di bawah lampu mikroskop. Pembedanya **R lawan G**: sedimen coklat
selalu merah unggul atas hijau, klorofil tidak pernah. Diukur di
`vision.js` sebagai `redness`, dan dipakai sebagai gerbang untuk
`brownness`.

`bloomRisk` penting bukan cuma untuk label warna: skor kesehatan sungai
dikurangi sampai 35 poin olehnya (`_waterHealthScore`). Bloom hijau yang
tidak terdeteksi berarti sungai tercemar bisa terbaca sehat.

## Dua jalur analisis

`vision.js` punya dua fisika yang berbeda, dipilih lewat parameter `mode`:

| | `mikroskop` (baku) | `makro` |
|---|---|---|
| Cahaya | tembus (menembus preparat) | pantul (dari permukaan air) |
| Keruh tampak sebagai | bintik gelap di bidang terang | keburaman, warna hilang |
| **Banyak detail berarti** | **KOTOR** (partikel) | **JERNIH** (dasar terlihat) |
| Ukuran utama | cakupan materi tersuspensi | saturasi air ÷ saturasi wadah |
| Spesies | dideteksi (bila ada model) | dilewati |
| `confidence` | 1,0 | 0,6 |

Hubungan detail↔kekeruhan **berlawanan arah**, jadi satu rumus tidak bisa
melayani keduanya. Jenis foto **dipilih pengguna**, tidak ditebak: pembedaan
otomatis sudah diuji lewat saturasi, ragam skala kasar, dan keseragaman
bidang terang — tidak satu pun memisahkan dengan andal.

### Kenapa jalur makro membandingkan air dengan wadahnya

Saturasi mutlak gagal: air jernih di ember **putih** sama kelabunya dengan
air keruh. Yang dipakai adalah saturasi air dibagi saturasi wadah — air
jernih meneruskan warna wadah, air keruh tidak. Perbandingan ini menghapus
pengaruh warna wadah dengan sendirinya. Bila tekstur dasar masih terlihat,
itu bukti langsung air tembus pandang dan membatalkan dugaan dari warna.

**Batas kejujurannya:** tanpa pola acuan berjarak tetap (tabung kekeruhan
atau cakram Secchi), hasil mode makro tetap PERKIRAAN — kedalaman air,
sudut kamera, dan pantulan langit semuanya berpengaruh. Karena itu
`confidence`-nya ditahan di 0,6 dan catatan selalu ditampilkan di UI.

## Batas yang perlu diingat

Ukuran yang dipakai adalah **cakupan luas** materi tersuspensi di dalam
bidang pandang. Cakupan luas ikut berubah oleh perbesaran: sepuluh sel
besar dan seratus sel kecil bisa menutup luas yang sama. Selama perbesaran
mikroskopnya konsisten, perbandingan antar sampel tetap sah; begitu
perbesarannya berganti, angkanya tidak bisa langsung dibandingkan.
