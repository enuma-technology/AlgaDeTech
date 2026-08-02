#!/usr/bin/env python3
"""
AlgaDeTech — Pipeline pelatihan LOKAL (sekali jalan).

Otomatis: unduh dataset Kaggle → kenali struktur → bagi train/val →
latih model → export ONNX 640 + labels.json langsung ke public/models/.

Dipanggil oleh train_local.bat, tapi bisa juga manual:
  python ml/run_local.py --slug mescheb/algae-classification --epochs 30

Untuk dataset DETEKSI (beranotasi, punya data.yaml):
  python ml/run_local.py --data-yaml ml/data/algae/data.yaml --epochs 100
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT       = Path(__file__).resolve().parent          # .../ml
PROJECT    = ROOT.parent                               # project root
RAW_DIR    = ROOT / "data" / "raw"
SPLIT_DIR  = ROOT / "data" / "algae_split"
WEB_MODELS = PROJECT / "public" / "models"
FN_MODEL   = PROJECT / "functions" / "model"
IMG_EXT    = (".jpg", ".jpeg", ".png", ".bmp", ".webp")


def log(msg): print(f"\n\033[92m▶\033[0m {msg}")


def download(slug: str) -> Path:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    dest = RAW_DIR / slug.split("/")[-1]
    if dest.exists() and any(dest.rglob("*")):
        log(f"Dataset sudah ada, lewati unduh: {dest}")
        return dest
    dest.mkdir(parents=True, exist_ok=True)
    log(f"Mengunduh dataset Kaggle: {slug}")
    try:
        subprocess.run(
            ["kaggle", "datasets", "download", "-d", slug, "-p", str(dest), "--unzip"],
            check=True,
        )
    except FileNotFoundError:
        sys.exit("✗ CLI 'kaggle' tidak ada. Jalankan lewat train_local.bat.")
    except subprocess.CalledProcessError:
        sys.exit(f"✗ Gagal unduh '{slug}'. Cek slug di kaggle.com & file kaggle.json.")
    return dest


def find_class_root(root: Path) -> Path | None:
    """Cari folder yang subfoldernya berisi gambar (struktur klasifikasi)."""
    best, best_n = None, 0
    for dp, dns, _ in os.walk(root):
        subdirs = [d for d in dns if not d.startswith(".")]
        n = 0
        for d in subdirs:
            p = Path(dp) / d
            n += sum(1 for f in p.iterdir() if f.is_file() and f.suffix.lower() in IMG_EXT)
        if len(subdirs) >= 2 and n > best_n:
            best, best_n = Path(dp), n
    return best


def split_dataset(class_root: Path):
    import splitfolders
    if SPLIT_DIR.exists():
        shutil.rmtree(SPLIT_DIR)
    log(f"Membagi train/val (80/20) dari: {class_root}")
    splitfolders.ratio(str(class_root), output=str(SPLIT_DIR), seed=42, ratio=(0.8, 0.2))


def train_classify(epochs: int, imgsz: int):
    from ultralytics import YOLO
    log(f"Melatih YOLOv8m-cls ({epochs} epoch, imgsz {imgsz}) — sabar bila pakai CPU…")
    model = YOLO("yolov8m-cls.pt")
    model.train(data=str(SPLIT_DIR), epochs=epochs, imgsz=imgsz, batch=16,
                project=str(ROOT / "runs"), name="algae_cls", patience=10, exist_ok=True)
    return ROOT / "runs" / "algae_cls" / "weights" / "best.pt", "classify"


def train_detect(data_yaml: str, epochs: int, imgsz: int):
    from ultralytics import YOLO
    log(f"Melatih YOLOv8m deteksi ({epochs} epoch)…")
    model = YOLO("yolov8m.pt")
    model.train(data=data_yaml, epochs=epochs, imgsz=imgsz, batch=16,
                project=str(ROOT / "runs"), name="algae_det", patience=20, exist_ok=True)
    return ROOT / "runs" / "algae_det" / "weights" / "best.pt", "detect"


def export(best: Path, task: str):
    from ultralytics import YOLO
    WEB_MODELS.mkdir(parents=True, exist_ok=True)
    FN_MODEL.mkdir(parents=True, exist_ok=True)
    log("Meng-export ke ONNX (imgsz 640) untuk inference di browser…")
    mdl = YOLO(str(best))
    onnx = mdl.export(format="onnx", imgsz=640, opset=12, simplify=True, dynamic=False)
    shutil.copy(onnx, WEB_MODELS / "algae-yolov8m.onnx")
    shutil.copy(str(best), FN_MODEL / "algae_yolov8m.pt")

    names = mdl.names
    names_list = [names[i] for i in sorted(names)] if isinstance(names, dict) else list(names)
    (WEB_MODELS / "labels.json").write_text(
        json.dumps({"names": names_list, "task": task}, indent=2), encoding="utf-8")

    size_mb = (WEB_MODELS / "algae-yolov8m.onnx").stat().st_size / 1e6
    log(f"Selesai! Model: {size_mb:.1f} MB · {len(names_list)} kelas → {WEB_MODELS}")
    if size_mb > 45:
        print("  ⚠️  >45MB, berat untuk HP. Pertimbangkan --model yolov8s-cls.pt")
    print("  Kelas:", names_list)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--slug", help="slug dataset Kaggle (klasifikasi)")
    ap.add_argument("--data-yaml", help="path data.yaml (mode deteksi)")
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--imgsz", type=int, default=224)
    args = ap.parse_args()

    if args.data_yaml:
        best, task = train_detect(args.data_yaml, args.epochs, max(args.imgsz, 640))
    else:
        if not args.slug:
            sys.exit("✗ Beri --slug <kaggle-dataset> atau --data-yaml <file>.")
        ds = download(args.slug)
        class_root = find_class_root(ds)
        if not class_root:
            sys.exit("✗ Struktur folder-per-kelas tidak ditemukan. "
                     "Dataset mungkin butuh anotasi (pakai --data-yaml).")
        print(f"  Folder kelas: {class_root}")
        split_dataset(class_root)
        best, task = train_classify(args.epochs, args.imgsz)

    if not best.exists():
        sys.exit(f"✗ Bobot tidak dihasilkan: {best}")
    export(best, task)

    print("\n\033[92m✔ SEMUA SELESAI.\033[0m Model sudah ada di public/models/.")
    print("  Deploy agar aktif di web:  firebase deploy --only hosting")


if __name__ == "__main__":
    main()
