#!/usr/bin/env python3
"""
Kalibrasi & uji-mundur analisis kekeruhan AlgaDeTech.

Menjalankan _analyzePixels() dari public/js/vision.js YANG ASLI (lewat
jalankan.js) atas dua kelompok masukan:

  1. FOTO NYATA  di ml/kalibrasi/foto/, dilabeli lewat label.csv
  2. ADEGAN SINTETIS yang dibangkitkan di sini — jaring pengaman supaya
     penyetelan ambang untuk satu foto tidak diam-diam merusak kasus lain

Pakai:
    python3 ml/kalibrasi/kalibrasi.py            # semuanya
    python3 ml/kalibrasi/kalibrasi.py --sintetis # adegan sintetis saja
    python3 ml/kalibrasi/kalibrasi.py --foto     # foto nyata saja

Butuh: Pillow, numpy, node.
"""

import csv
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

DIR     = os.path.dirname(os.path.abspath(__file__))
RUNNER  = os.path.join(DIR, 'jalankan.js')
FOTO    = os.path.join(DIR, 'foto')
LABEL   = os.path.join(DIR, 'label.csv')

S = int(subprocess.check_output(['node', RUNNER, '--ukuran']).decode())


def analisis(rgba: bytes, mode: str = 'mikroskop') -> dict:
    """Serahkan piksel mentah ke vision.js, kembalikan hasilnya."""
    out = subprocess.run(['node', RUNNER, str(S), mode], input=rgba,
                         stdout=subprocess.PIPE, check=True).stdout
    return json.loads(out)


def dari_berkas(path: str, mode: str = 'mikroskop') -> dict:
    """Tiru analyzeWater(): gambar direntang ke bujur sangkar S x S."""
    im = Image.open(path).convert('RGBA').resize((S, S), Image.BILINEAR)
    return analisis(im.tobytes(), mode)


def dari_array(a: np.ndarray, mode: str = 'mikroskop') -> dict:
    rgba = np.dstack([a.astype(np.uint8),
                      np.full(a.shape[:2], 255, np.uint8)])
    return analisis(rgba.tobytes(), mode)


def _wadah(alpha, dasar_rgb, rng, hijau=0):
    """Air di dalam wadah, difoto dari atas (cahaya PANTUL).

    `alpha` = seberapa banyak cahaya dihamburkan balik sebelum mencapai
    dasar: 0 = tembus pandang, 1 = benar-benar buram.
    """
    Y, X = np.mgrid[0:S, 0:S]
    pusat = (((X - S / 2) / (S * 0.36)) ** 2 +
             ((Y - S / 2) / (S * 0.36)) ** 2) <= 1
    d = np.zeros((S, S, 3))
    d[..., 0], d[..., 1], d[..., 2] = dasar_rgb
    d += rng.normal(0, 10, d.shape)                    # tekstur dasar wadah
    a = np.clip(d * (1 - alpha) + np.full((S, S, 3), 135.0) * alpha, 0, 255)
    a[~pusat] = np.clip(np.array(dasar_rgb) * 1.15 +
                        rng.normal(0, 8, ((~pusat).sum(), 3)), 0, 255)
    if hijau:                                          # lemna di permukaan
        for _ in range(hijau):
            cy, cx = rng.uniform(0, S), rng.uniform(0, S)
            r = S / 55
            m = ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r) & pusat
            a[m] = (205, 195, 95)
    return a


# ── Adegan sintetis ────────────────────────────────────────────────
# Setiap adegan mengembalikan (H, W, 3) float. `rng` dipakai untuk derau
# sensor: foto tanpa derau sama sekali secara fisik mustahil, dan bidang
# yang terlalu mulus membuat sinyal "kabut" melonjak semu.

def _derau(a, amp, rng):
    return np.clip(a + rng.normal(0, amp, a.shape), 0, 255)


def _bintik(a, n, radius, warna, rng):
    """Taburkan n bintik bulat — sel/partikel tersuspensi."""
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W]
    for _ in range(n):
        cy, cx = rng.uniform(0, H), rng.uniform(0, W)
        r = radius * rng.uniform(0.6, 1.4)
        d = (X - cx) ** 2 + (Y - cy) ** 2 <= r * r
        a[d] = warna
    return a


def _okuler(a, rng, shrink=1.0):
    """Bungkus adegan dengan latar hitam bidang pandang okuler."""
    H, W = a.shape[:2]
    Y, X = np.mgrid[0:H, 0:W]
    cy, cx = H / 2, W / 2
    r = min(H, W) / 2 * 0.92 * shrink
    luar = (X - cx) ** 2 + (Y - cy) ** 2 > r * r
    a = a.copy()
    a[luar] = rng.uniform(0, 12, (luar.sum(), 3))
    return a


def adegan():
    """(nama, larik, harapan_keruh, harapan_warna).

    `harapan_keruh` = (min, maks) indeks kekeruhan, None = tidak dinilai.
    `harapan_warna` = potongan teks yang harus muncul di colorCast.
    """
    out = []
    rng = np.random.default_rng(7)
    base = lambda v: np.full((S, S, 3), float(v))

    # -- Bidang penuh (tanpa cincin okuler) --------------------------
    a = _derau(base(210), 3, rng)
    out.append(('foldscope_bersih', a, (0, 25), 'Netral'))

    a = _bintik(_derau(base(205), 3, rng), 420, S / 45, 70, rng)
    out.append(('foldscope_kotor', a, (45, 100), None))

    a = _derau(base(200), 3, rng)
    a[..., 1] *= 1.30; a[..., 0] *= 0.72; a[..., 2] *= 0.62
    a = _bintik(np.clip(a, 0, 255), 500, S / 40, (40, 120, 35), rng)
    out.append(('bloom_alga', a, (60, 100), 'Kehijauan'))

    # Cahaya hangat: dulu membuat foto BERSIH terbaca "Keruh" karena
    # selisih kanal mutlak ikut membesar saat foto makin terang.
    a = _derau(base(215), 3, rng)
    a[..., 0] *= 1.06; a[..., 2] *= 0.88
    out.append(('foldscope_bersih_lampu_hangat', np.clip(a, 0, 255), (0, 25), 'Netral'))

    # Foto air biasa, bukan mikroskop.
    a = _derau(base(120), 6, rng)
    a[..., 2] *= 1.15
    a = _bintik(np.clip(a, 0, 255), 25, S / 12, 95, rng)   # batu dasar sungai
    out.append(('sungai_jernih', a, (0, 35), None))

    a = _derau(base(115), 5, rng)
    a[..., 0] *= 1.35; a[..., 1] *= 1.10; a[..., 2] *= 0.60
    out.append(('sungai_berlumpur', np.clip(a, 0, 255), (45, 100), 'Kecoklatan'))

    # -- Bidang okuler bercincin hitam -------------------------------
    # Inilah kasus yang dulu selalu berujung "Sangat Keruh": 87-92%
    # sinyal partikel datang dari cincin hitamnya, bukan dari airnya.
    a = _okuler(_derau(base(210), 3, rng), rng)
    out.append(('okuler_bersih', a, (0, 25), 'Netral'))

    a = _okuler(_bintik(_derau(base(205), 3, rng), 420, S / 45, 70, rng), rng)
    out.append(('okuler_kotor', a, (45, 100), None))

    # Foto mikroskop 16:9 direntang canvas jadi bujur sangkar -> ELIPS.
    a = _derau(base(210), 3, rng)
    H2 = int(S * 9 / 16)
    a = np.asarray(Image.fromarray(_okuler(a[:H2], rng).astype(np.uint8))
                   .resize((S, S), Image.BILINEAR)).astype(float)
    out.append(('okuler_elips_bersih', a, (0, 30), 'Netral'))

    # -- Hijau lawan coklat -------------------------------------------
    # Klorofil di bawah lampu mikroskop tampak KUNING-hijau: R dan G
    # sama-sama tinggi, B rendah. Dulu ini terbaca "kecoklatan (sedimen)"
    # dengan risiko bloom nol, karena "brownness" sebenarnya mengukur
    # sumbu kuning-biru dan tidak membedakan R lawan G.
    a = _derau(base(150), 4, rng)
    a[..., 0] *= 0.92; a[..., 1] *= 0.94; a[..., 2] *= 0.48
    a = _bintik(np.clip(a, 0, 255), 300, S / 30, (150, 165, 40), rng)
    out.append(('alga_hijau_kekuningan', a, None, 'Kehijauan'))

    # Sedimen sejati: R jelas unggul atas G.
    a = _derau(base(150), 4, rng)
    a[..., 0] *= 1.10; a[..., 1] *= 0.72; a[..., 2] *= 0.35
    out.append(('sedimen_coklat', np.clip(a, 0, 255), None, 'Kecoklatan'))

    # -- Foto air langsung (cahaya PANTUL) ----------------------------
    # Fisikanya terbalik dari mikroskop: di sini banyak detail berarti
    # JERNIH, karena dasar wadah masih terlihat menembus air.
    BIRU, PUTIH = (40, 110, 200), (225, 225, 225)
    out.append(('makro_jernih_biru',  _wadah(0.05, BIRU,  rng), (0, 25),  None))
    out.append(('makro_sedang_biru',  _wadah(0.45, BIRU,  rng), (25, 75), None))
    out.append(('makro_keruh_biru',   _wadah(0.85, BIRU,  rng), (75, 100), None))
    # Wadah PUTIH: warna tidak membawa informasi apa pun, sehingga rasio
    # saturasi sendirian menuduh air jernih sebagai keruh. Terlihatnya
    # tekstur dasar yang menyelamatkannya.
    out.append(('makro_jernih_putih', _wadah(0.05, PUTIH, rng), (0, 25),  None))
    out.append(('makro_keruh_putih',  _wadah(0.85, PUTIH, rng), (75, 100), None))
    # Lemna mengapung: hijau KEKUNINGAN (R > G), ditolak uji klorofil mikroskop
    # unsur ke-5 (opsional) = algaeSeen yang diharapkan
    out.append(('makro_alga_permukaan', _wadah(0.30, BIRU, rng, hijau=90),
                None, None, True))
    out.append(('makro_tanpa_alga', _wadah(0.30, BIRU, rng), None, None, False))

    # -- Mutu foto buruk ---------------------------------------------
    out.append(('terlalu_gelap', _derau(base(20), 2, rng), None, None))
    out.append(('silau',         _derau(base(252), 1, rng), None, None))
    return out


def cetak(nama, r, harapan=None, label=None, warna=None, alga=None):
    s = r['signals']
    fov = 'ya ' if s.get('fov') else 'tdk'
    baris = (f"  {nama:<32} {r['turbidityIndex']:>3}  {r['turbidity']:<13}"
             f" muatan={r['particleLoad']:.3f} btr={r['granularity']:.2f}"
             f" fov={fov} {s.get('fovFrac', 1):.2f}"
             f" bloom={r['bloomRisk']:.2f} {r['colorCast'][:11]:<11}"
             f" {r.get('mode','?')[:5]}"
             + (f" alga={'ya ' if r.get('algaeSeen') else 'tdk'}"
                f"({r.get('algaeCover', 0)*100:.1f}%)"
                if r.get('mode') == 'makro' else ''))
    lulus, status = True, ''
    if harapan:
        lo, hi = harapan
        if lo <= r['turbidityIndex'] <= hi:
            status += '  OK'
        else:
            lulus = False; status += f'  GAGAL (harap {lo}-{hi})'
    if warna:
        if warna in r['colorCast']:
            status += '  warna OK'
        else:
            lulus = False; status += f"  GAGAL warna (harap {warna})"
    if alga is not None:
        if bool(r.get('algaeSeen')) == alga:
            status += '  alga OK'
        else:
            lulus = False
            status += f"  GAGAL alga (harap {alga})"
    if label:
        status += f'  [label: {label}]'
    print(baris + status)
    return lulus


def uji_sintetis():
    print(f"\n── Adegan sintetis (S={S}) ──────────────────────────────")
    gagal = 0
    for item in adegan():
        nama, a, harapan, warna = item[:4]
        alga = item[4] if len(item) > 4 else None
        mode = 'makro' if nama.startswith('makro_') else 'mikroskop'
        if not cetak(nama, dari_array(a, mode), harapan, None, warna, alga):
            gagal += 1
    print(f"\n  {'SEMUA LULUS' if not gagal else str(gagal) + ' GAGAL'}")
    return gagal


def uji_foto():
    if not os.path.isdir(FOTO):
        return 0
    label = {}
    if os.path.exists(LABEL):
        with open(LABEL, newline='', encoding='utf-8') as f:
            for row in csv.DictReader(f):
                label[row['berkas'].strip()] = row.get('kondisi', '').strip()

    berkas = sorted(f for f in os.listdir(FOTO)
                    if f.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')))
    if not berkas:
        return 0
    print(f"\n── Foto nyata (S={S}) ───────────────────────────────────")
    for f in berkas:
        # Foto air langsung dikenali dari awalan namanya; sisanya mikroskop.
        mode = 'makro' if f.startswith('fotoair') else 'mikroskop'
        cetak(f"{f} [{mode}]", dari_berkas(os.path.join(FOTO, f), mode),
              None, label.get(f))
    if not label:
        print("\n  Belum ada label.csv — angka di atas belum bisa dinilai"
              "\n  benar atau salah. Isi label.csv (berkas,kondisi) dengan"
              "\n  kondisi air sebenarnya agar ambang di CAL bisa disetel.")
    return 0


if __name__ == '__main__':
    arg = sys.argv[1] if len(sys.argv) > 1 else ''
    gagal = 0
    if arg != '--foto':
        gagal += uji_sintetis()
    if arg != '--sintetis':
        uji_foto()
    sys.exit(1 if gagal else 0)
