#!/usr/bin/env python3
"""
AlgaDeTech — Export model terlatih ke:
  1. ONNX  → untuk inference DI BROWSER (public/models/algae-yolov8m.onnx)
             ➜ fitur scan langsung aktif TANPA server/Blaze.
  2. .pt   → untuk Cloud Function (functions/model/algae_yolov8m.pt)
             ➜ dipakai bila nanti upgrade ke Blaze plan.

Juga menulis public/models/labels.json dari data.yaml.

Jalankan:
  python ml/export_onnx.py
"""
import json
import shutil
from pathlib import Path
import yaml
from ultralytics import YOLO

ROOT    = Path(__file__).resolve().parent
PROJECT = ROOT.parent
BEST    = ROOT / "runs" / "detect" / "algae_yolov8m" / "weights" / "best.pt"

WEB_MODELS = PROJECT / "public" / "models"
FN_MODEL   = PROJECT / "functions" / "model"


def main():
    if not BEST.exists():
        print(f"✗ Bobot tidak ditemukan: {BEST}\n  Latih dulu: python ml/train.py")
        return

    WEB_MODELS.mkdir(parents=True, exist_ok=True)
    FN_MODEL.mkdir(parents=True, exist_ok=True)

    model = YOLO(str(BEST))

    # 1) Export ONNX (opset 12, imgsz 640) untuk onnxruntime-web
    print("→ Export ke ONNX ...")
    onnx_path = model.export(format="onnx", opset=12, imgsz=640, simplify=True, dynamic=False)
    dest_onnx = WEB_MODELS / "algae-yolov8m.onnx"
    shutil.copy(onnx_path, dest_onnx)
    print(f"  ✓ {dest_onnx}")

    # 2) Salin .pt untuk Cloud Function
    dest_pt = FN_MODEL / "algae_yolov8m.pt"
    shutil.copy(str(BEST), dest_pt)
    print(f"  ✓ {dest_pt}")

    # 3) labels.json dari data.yaml
    data = yaml.safe_load((ROOT / "data.yaml").read_text(encoding="utf-8"))
    names = data["names"]
    names_list = [names[i] for i in sorted(names)] if isinstance(names, dict) else list(names)
    (WEB_MODELS / "labels.json").write_text(
        json.dumps({"names": names_list}, indent=2), encoding="utf-8")
    print(f"  ✓ {WEB_MODELS / 'labels.json'}  ({len(names_list)} kelas)")

    print("\n✓ Selesai. Deploy agar model aktif di web:")
    print("    firebase deploy --only hosting")
    print("  Setelah itu, halaman Deteksi akan otomatis menjalankan deteksi spesies.")


if __name__ == "__main__":
    main()
