"""
AlgaDeTech Cloud Function — YOLOv8m microalgae inference endpoint.

Endpoint: POST /detect
  Body (multipart/form-data):
    image  : image file (JPEG/PNG)
    uid    : Firebase user UID (optional, for logging)
  Response JSON:
    {
      "species": [{"name": str, "count": int, "confidence": float, "indicator": str}],
      "totalCount": int,
      "shannonH": float,
      "healthScore": int,
      "healthLabel": str,
      "eutrophicFlag": bool,
      "dominantSpecies": str,
      "processingTimeMs": int
    }

Deploy command (from project root):
  gcloud functions deploy detect \\
    --runtime python311 \\
    --trigger-http \\
    --allow-unauthenticated \\
    --entry-point detect \\
    --source functions/ \\
    --memory 2Gi \\
    --timeout 120s \\
    --set-env-vars MODEL_PATH=model/algae_yolov8m.pt

Model file must be placed at functions/model/algae_yolov8m.pt
"""

import os
import io
import math
import time
import base64
import logging
from collections import Counter
from typing import Any

import functions_framework
import numpy as np
from PIL import Image
from flask import jsonify, request
from flask_cors import cross_origin
from ultralytics import YOLO

# ── Logging ────────────────────────────────────────────────────────────────────
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("algadetech-detect")

# ── Model ──────────────────────────────────────────────────────────────────────
MODEL_PATH = os.environ.get("MODEL_PATH", "model/algae_yolov8m.pt")
_model: YOLO | None = None


def _get_model() -> YOLO:
    """Load model once and cache in module scope (warm start reuse)."""
    global _model
    if _model is None:
        logger.info("Loading YOLOv8m model from %s", MODEL_PATH)
        _model = YOLO(MODEL_PATH)
        logger.info("Model loaded. Classes: %s", _model.names)
    return _model


# ── Species metadata ───────────────────────────────────────────────────────────
# Maps model class name → ecological indicator tier
# Tiers: 'bersih' | 'ringan' | 'sedang' | 'berat' | 'eutrofik'
SPECIES_INDICATOR: dict[str, str] = {
    "Chlorella_sp":         "bersih",
    "Spirogyra_sp":         "bersih",
    "Closterium_sp":        "ringan",
    "Navicula_sp":          "ringan",
    "Nitzschia_sp":         "sedang",
    "Oscillatoria_sp":      "berat",
    "Microcystis_sp":       "eutrofik",
    "Euglena_sp":           "eutrofik",
    "Anabaena_sp":          "eutrofik",
    "Scenedesmus_sp":       "ringan",
    "Cosmarium_sp":         "bersih",
    "Volvox_sp":            "ringan",
    "Pinnularia_sp":        "sedang",
    "Cyclotella_sp":        "bersih",
    "Spirulina_sp":         "sedang",
    "Phacus_sp":            "eutrofik",
    "Cryptomonas_sp":       "sedang",
    "Ankistrodesmus_sp":    "ringan",
    "Pediastrum_sp":        "ringan",
    "Melosira_sp":          "sedang",
}

EUTROPHIC_GENERA = {"Microcystis_sp", "Euglena_sp", "Anabaena_sp", "Oscillatoria_sp", "Phacus_sp"}

# ── Ecological calculations ────────────────────────────────────────────────────

def shannon_h(counts: list[int]) -> float:
    """Shannon–Wiener diversity index H'."""
    total = sum(counts)
    if total == 0:
        return 0.0
    return -sum((n / total) * math.log(n / total) for n in counts if n > 0)


def health_score(h: float, species: list[dict[str, Any]]) -> tuple[int, bool]:
    """
    Composite river health score 0–100.
      Shannon H'    — 60 %  (normalized over max realistic H'=4)
      Dominance     — 25 %  (1 − Simpson's D)
      Richness      — 15 %  (species count / 20)
    Eutrophic deduction: −15 pts when Cyano/Euglena dominate >60 % of detections.
    Returns (score_0_to_100, eutrophic_flag).
    """
    counts = [s["count"] for s in species]
    total  = sum(counts)
    n_spp  = len(species)

    if total == 0 or n_spp == 0:
        return 0, False

    # Normalised H' component (max ~4 bits for very diverse communities)
    h_norm   = min(h / 4.0, 1.0)
    h_score  = h_norm * 60

    # Simpson dominance component: D = Σ(n_i*(n_i-1)) / (N*(N-1))
    if total > 1:
        simpson_d = sum(c * (c - 1) for c in counts) / (total * (total - 1))
    else:
        simpson_d = 1.0
    dom_score = (1 - simpson_d) * 25

    # Richness component
    rich_score = min(n_spp / 20, 1.0) * 15

    raw = h_score + dom_score + rich_score

    # Eutrophic flag
    eutro_count = sum(s["count"] for s in species if s["name"] in EUTROPHIC_GENERA)
    eutrophic   = (eutro_count / total) > 0.60
    if eutrophic:
        raw -= 15

    score = max(0, min(100, round(raw)))
    return score, eutrophic


def health_label(score: int) -> str:
    if score >= 80: return "Baik"
    if score >= 60: return "Sedang"
    if score >= 40: return "Kurang Baik"
    return "Perlu Perhatian"


# ── Main handler ───────────────────────────────────────────────────────────────

@functions_framework.http
@cross_origin(origins="*", methods=["POST", "OPTIONS"])
def detect(req):
    """HTTP Cloud Function entry point."""
    # Preflight
    if req.method == "OPTIONS":
        return ("", 204, {
            "Access-Control-Allow-Origin":  "*",
            "Access-Control-Allow-Methods": "POST",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Max-Age":       "3600",
        })

    if req.method != "POST":
        return jsonify({"error": "Method not allowed"}), 405

    # ── Read image (accepts JSON base64 OR multipart/form-data) ────────────────
    img_bytes = None
    uid       = "anonymous"

    if req.is_json:
        # Web client sends { "image": "<base64>", "uid": "..." }
        payload = req.get_json(silent=True) or {}
        uid     = payload.get("uid", "anonymous")
        b64     = payload.get("image", "")
        if not b64:
            return jsonify({"error": "No image provided. Send JSON { image: <base64> }."}), 400
        # Strip data-URI prefix if present
        if "," in b64 and b64.strip().startswith("data:"):
            b64 = b64.split(",", 1)[1]
        try:
            img_bytes = base64.b64decode(b64)
        except Exception as exc:
            logger.warning("Failed to decode base64: %s", exc)
            return jsonify({"error": "Invalid base64 image."}), 422
    elif "image" in req.files:
        # Multipart form-data with key 'image'
        uid       = req.form.get("uid", "anonymous")
        img_bytes = req.files["image"].read()
    else:
        return jsonify({"error": "No image provided."}), 400

    try:
        pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    except Exception as exc:
        logger.warning("Failed to open image: %s", exc)
        return jsonify({"error": "Invalid image file."}), 422

    # Resize to model input size for consistent inference (640×640)
    pil_img = pil_img.resize((640, 640), Image.LANCZOS)
    img_np  = np.array(pil_img)

    # ── Inference ──────────────────────────────────────────────────────────────
    t0 = time.perf_counter()
    try:
        model   = _get_model()
        results = model.predict(source=img_np, conf=0.35, iou=0.45, verbose=False)
    except Exception as exc:
        logger.error("Inference error: %s", exc, exc_info=True)
        return jsonify({"error": "Inference failed. Model may not be loaded."}), 500

    elapsed_ms = round((time.perf_counter() - t0) * 1000)

    # ── Parse detections ───────────────────────────────────────────────────────
    detections = results[0]  # single-image batch
    names      = model.names  # {class_id: name}

    class_counts: Counter = Counter()
    class_confidences: dict[str, list[float]] = {}

    if detections.boxes is not None:
        for box in detections.boxes:
            cls_id = int(box.cls[0].item())
            conf   = float(box.conf[0].item())
            name   = names.get(cls_id, f"Unknown_{cls_id}")
            class_counts[name] += 1
            class_confidences.setdefault(name, []).append(conf)

    # Build species list sorted by count desc
    species_list: list[dict[str, Any]] = []
    for sp_name, count in sorted(class_counts.items(), key=lambda x: -x[1]):
        avg_conf  = sum(class_confidences[sp_name]) / len(class_confidences[sp_name])
        indicator = SPECIES_INDICATOR.get(sp_name, "sedang")
        species_list.append({
            "name":       sp_name,
            "count":      count,
            "confidence": round(avg_conf, 4),
            "indicator":  indicator,
        })

    total_count = sum(c["count"] for c in species_list)

    # ── Ecological metrics ─────────────────────────────────────────────────────
    counts_only = [s["count"] for s in species_list]
    h            = round(shannon_h(counts_only), 4)
    score, eutro = health_score(h, species_list)
    label        = health_label(score)
    dominant     = species_list[0]["name"] if species_list else "—"

    # ── Response (flat shape — matches frontend detect.html / db.js) ───────────
    logger.info(
        "uid=%s detections=%d species=%d H'=%.2f score=%d label=%s eutrophic=%s time=%dms",
        uid, total_count, len(species_list), h, score, label, eutro, elapsed_ms,
    )

    return jsonify({
        # Flat arrays, index-aligned — species[i] ↔ counts[i] ↔ confidences[i]
        "species":          [s["name"] for s in species_list],
        "counts":           [s["count"] for s in species_list],
        "confidences":      [s["confidence"] for s in species_list],
        "indicators":       [s["indicator"] for s in species_list],
        "totalDetected":    total_count,
        "shannonH":         h,
        "healthScore":      score,
        "healthLabel":      label,
        "eutrophicFlag":    eutro,
        "dominantGenus":    dominant,
        "processingTimeMs": elapsed_ms,
    }), 200
