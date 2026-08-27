# E-book Panduan AlgaDeTech

`AlgaDeTech-Panduan.pdf` — 19 halaman A5, ~390 KB.

## Membangun ulang

```bash
google-chrome --headless --disable-gpu --no-sandbox \
  --print-to-pdf=ebook/AlgaDeTech-Panduan.pdf --no-pdf-header-footer \
  "file://$PWD/ebook/panduan.html"
```

Sumbernya `panduan.html`. Tidak memakai font dari internet dan logonya
disemat sebagai base64, jadi hasilnya sama persis walau dibangun tanpa
koneksi.

## Memeriksa hasilnya

Nomor halaman ditulis MANUAL di tiap `.hal`, jadi wajib dipastikan jumlah
halaman fisiknya tetap 19 — kalau ada isi yang meluber, penomorannya
langsung meleset dari halaman aslinya.

```bash
# jumlah halaman harus 19
python3 -c "d=open('ebook/AlgaDeTech-Panduan.pdf','rb').read();
print(d.count(b'/Type /Page')-d.count(b'/Type /Pages'))"

# tidak ada isi yang meluber ke tepi bawah
pdftoppm -jpeg -r 100 ebook/AlgaDeTech-Panduan.pdf /tmp/cek
python3 -c "
from PIL import Image; import glob, numpy as np
for p in sorted(glob.glob('/tmp/cek-*.jpg')):
    n=int(p.split('-')[-1].split('.')[0])
    if n==1: continue                      # sampul berlatar penuh
    a=np.asarray(Image.open(p).convert('L')); h=a.shape[0]
    g=(a[int(h-4/210*h):,:]<200).mean()
    if g>0.02: print('MELUBER di halaman', n)"
```

## Kalau isinya diubah

Menambah paragraf bisa membuat satu halaman meluber ke halaman berikutnya
dan menggeser seluruh penomoran. Setelah mengubah isi:

1. Bangun ulang PDF-nya
2. Jalankan kedua pemeriksaan di atas
3. Perbarui nomor di daftar isi bila jumlah halaman berubah
