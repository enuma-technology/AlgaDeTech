#!/usr/bin/env python3
"""
AlgaDeTech — Unduh dataset dari Kaggle.

Prasyarat:
  1. pip install -r ml/requirements.txt
  2. Buat API token Kaggle: kaggle.com → Account → Create New API Token
     → simpan kaggle.json ke  ~/.kaggle/kaggle.json  (Windows: %USERPROFILE%\\.kaggle\\kaggle.json)
  3. Edit ml/datasets.txt sesuai dataset yang diverifikasi.

Jalankan:
  python ml/download_data.py
"""
import os
import sys
import subprocess
from pathlib import Path

ROOT      = Path(__file__).resolve().parent
DATA_DIR  = ROOT / "data" / "raw"
LIST_FILE = ROOT / "datasets.txt"


def read_list():
    entries = []
    for line in LIST_FILE.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if "|" not in line:
            continue
        kind, slug = line.split("|", 1)
        entries.append((kind.strip(), slug.strip()))
    return entries


def download(kind, slug):
    dest = DATA_DIR / kind / slug.split("/")[-1]
    dest.mkdir(parents=True, exist_ok=True)
    print(f"→ [{kind}] mengunduh {slug} ...")
    try:
        subprocess.run(
            ["kaggle", "datasets", "download", "-d", slug, "-p", str(dest), "--unzip"],
            check=True,
        )
        print(f"  ✓ selesai → {dest}")
    except subprocess.CalledProcessError as e:
        print(f"  ✗ GAGAL ({slug}): {e}. Cek slug di kaggle.com & kredensial API.")
    except FileNotFoundError:
        print("  ✗ CLI 'kaggle' tidak ditemukan. Jalankan: pip install kaggle")
        sys.exit(1)


def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    entries = read_list()
    if not entries:
        print("Tidak ada dataset di datasets.txt.")
        return
    print(f"Mengunduh {len(entries)} dataset ke {DATA_DIR}\n")
    for kind, slug in entries:
        download(kind, slug)
    print("\nSelesai. Dataset gambar mikroalga → ml/data/raw/algae/")
    print("Langkah berikut: susun ke format YOLO lalu jalankan  python ml/train.py")


if __name__ == "__main__":
    main()
