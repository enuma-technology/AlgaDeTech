#!/usr/bin/env python3
"""
AlgaDeTech — Latih model deteksi mikroalga YOLOv8m.

Jalankan (butuh GPU, atau pakai Google Colab):
  python ml/train.py --epochs 100 --imgsz 640 --batch 16

Hasil: ml/runs/detect/algae_yolov8m/weights/best.pt
Lanjut export: python ml/export_onnx.py
"""
import argparse
from pathlib import Path
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=100)
    ap.add_argument("--imgsz",  type=int, default=640)
    ap.add_argument("--batch",  type=int, default=16)
    ap.add_argument("--model",  type=str, default="yolov8m.pt",
                    help="bobot awal (transfer learning dari COCO)")
    ap.add_argument("--data",   type=str, default=str(ROOT / "data.yaml"))
    args = ap.parse_args()

    # Mulai dari bobot pralatih COCO → transfer learning ke mikroalga
    model = YOLO(args.model)

    model.train(
        data=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        project=str(ROOT / "runs" / "detect"),
        name="algae_yolov8m",
        patience=20,
        # augmentasi cocok untuk citra mikroskop
        hsv_h=0.015, hsv_s=0.6, hsv_v=0.4,
        degrees=15, translate=0.1, scale=0.5, fliplr=0.5, flipud=0.5,
        mosaic=1.0,
    )

    metrics = model.val()
    print("\n✓ Training selesai.")
    print(f"  mAP50    = {metrics.box.map50:.3f}")
    print(f"  mAP50-95 = {metrics.box.map:.3f}")
    print(f"  Bobot terbaik: {ROOT / 'runs/detect/algae_yolov8m/weights/best.pt'}")
    print("  Langkah berikut: python ml/export_onnx.py")


if __name__ == "__main__":
    main()
