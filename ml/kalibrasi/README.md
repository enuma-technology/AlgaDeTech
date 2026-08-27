# Kalibrasi analisis kekeruhan

Menguji `analyzeWater()` di `public/js/vision.js` terhadap foto nyata dan
adegan sintetis. Tidak ada salinan logika di sini — `jalankan.js` memuat
`vision.js` yang asli, jadi uji ini selalu menguji kode yang benar-benar
tayang.

## Menjalankan

```bash
python3 ml/kalibrasi/kalibrasi.py             # semuanya
python3 ml/kalibrasi/kalibrasi.py --sintetis  # regresi saja (cepat)
python3 ml/kalibrasi/kalibrasi.py --foto      # foto nyata + uji rasio aspek
```

Butuh `python3` (Pillow + numpy) dan `node`. Keluar dengan kode 1 bila ada
adegan sintetis yang gagal.

## Menambah foto

1. Salin foto ke `ml/kalibrasi/foto/`.
2. Tambahkan barisnya di `label.csv` dengan **kondisi air yang sebenarnya**
   (`bersih`, `agak keruh`, `keruh`, `sangat keruh`) dan `tingkat_alga` 0–100.
3. Untuk foto yang harus lulus otomatis, tambahkan juga ke `HARAPAN_FOTO`
   di `kalibrasi.py` beserta rentang kejernihan dan tingkat alganya.
4. Jalankan ulang.

> Foto berhak cipta (mis. hasil unduhan stok) **jangan** dimasukkan ke
> repositori — uji secara lokal saja.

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

## Tiga jalur deteksi alga (mode makro)

Satu rumus warna tidak cukup: alga hijau terang, hamparan alga pekat, dan
alga coklat berada di tempat yang berjauhan di ruang warna.

| Jalur | Ciri | Contoh terukur |
|---|---|---|
| Klorofil hijau | hijau **kekuningan**, berwarna, tak menyilaukan | gelas alga: RGB (81,94,23) |
| Hamparan pekat | nyaris kelabu tapi **gelap dan bertekstur kuat** | baskom penuh: (49,53,47), tekstur 0,52 |
| Coklat/karotenoid | R jauh di atas G, **tapi G tetap di atas B** | rumput laut: (117,84,13) |

Syarat terakhir pada jalur coklat yang menolak **ember merah**: di sana
G ≈ B. Sedimen ditolak oleh saturasi + tekstur — kabut lumpur selalu pucat
dan rata, alga berserabut.

### Jebakan wadah hijau, dan kenapa kromatisitas dinormalkan

Gayung plastik hijau berisi air bening pernah terbaca **alga 100%**.
Pembedanya fisika pigmen: klorofil memantulkan kuning-hijau sehingga R
tetap tinggi, jadi `(G−R)/luma` jatuh di **0,05–0,20**. Pigmen plastik
hijau murni justru **0,29–0,56** — ada celah bersih di antaranya.

Pembagian terhadap luma itu wajib, bukan hiasan: selisih kanal **mentah**
menyusut di bayangan, sehingga plastik hijau yang teduh menyamar jadi
klorofil. Ditambah dua penahan lagi — piksel paling terang ditolak (kilau
plastik mengencerkan warna), dan bila hijau yang **dominan** di foto
ternyata hijau-pigmen, seluruh jalur hijau dimatikan karena benda hijau
itu wadahnya.

Hasil pada foto uji: gayung hijau **0**, kiambang **7**, setengah gelas
**44**, baskom penuh **100**.

### Skala tingkat alga

Penyebutnya bukan luas bingkai — kalau begitu, memotret dari lebih jauh
akan menurunkan angkanya padahal airnya sama. Yang dipakai adalah
**alga ÷ (alga + air bening yang masih terlihat)**, sesuai maksudnya:
"alga sampai menutupi air sehingga hanya terlihat alganya".

| Rasio | Tingkat | Arti |
|---|---|---|
| alga tak terdeteksi | **0** | tidak ada alga |
| 0 … 0,55 | **5–60** | ada alga sebagian |
| 0,55 … 1,0 | **61–100** | alga menutupi airnya |

## Foto kamera lawan foto unggahan

Dulu `analyzeWater()` memanggil `drawImage(img, 0, 0, S, S)`, yang
**meregangkan** foto apa pun menjadi bujur sangkar. Kamera dalam aplikasi
memberi bingkai video (mis. 4:3 mendatar), galeri memberi foto penuh (mis.
3:4 tegak) — peregangannya selisih 1,8x, sehingga elips wilayah air jatuh
di bagian pemandangan yang berlainan dan lingkaran okuler berubah lonjong.
Objek yang sama memberi angka yang jauh berbeda; pada foto gayung, 36
lawan 58.

Perbaikannya: potong **bujur sangkar terbesar di tengah** lebih dulu,
sehingga kedua jalur melihat bidang pandang yang sama apa pun rasio
aspeknya. `uji_rasio()` menjaga ini — foto yang sama dipotong ke 3:4, 1:1,
4:3, dan 16:9, dan selisihnya harus tetap di bawah 20 poin. Sudut pandang
memang tidak akan pernah sama persis, jadi yang dituntut kedekatan, bukan
kesamaan mutlak.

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
