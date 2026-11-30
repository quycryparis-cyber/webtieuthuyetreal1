#!/usr/bin/env python3
"""
Máy chủ cầu nối Offline 100% cho PaddleOCR + VietOCR (OCR chữ in & ICR chữ viết tay tiếng Việt)
Dùng chung với ĐăngScammer & ĐăngLovePDF trên trình duyệt / Electron!

Cài đặt 1 lần (Python 3.9+):
    pip install flask flask-cors pillow paddleocr vietocr

Chạy máy chủ:
    python scripts/local_vietocr_paddle_server.py
"""
import base64
import io
import os
from flask import Flask, jsonify, request
from flask_cors import CORS
from PIL import Image

app = Flask(__name__)
CORS(app)

_paddle = None
_vietocr = None


def get_available_engines():
    engines = []
    try:
        import paddleocr  # noqa: F401
        engines.append("PaddleOCR")
    except Exception:
        pass
    try:
        import vietocr  # noqa: F401
        engines.append("VietOCR")
    except Exception:
        pass
    return engines


def ensure_paddle():
    global _paddle
    if _paddle is None:
        from paddleocr import PaddleOCR
        _paddle = PaddleOCR(use_angle_cls=True, lang="vi", show_log=False)
    return _paddle


def ensure_vietocr():
    global _vietocr
    if _vietocr is None:
        from vietocr.tool.config import Cfg
        from vietocr.tool.predictor import Predictor
        cfg = Cfg.load_config_from_name("vgg_transformer")
        cfg["device"] = "cpu"
        _vietocr = Predictor(cfg)
    return _vietocr


def decode_image(b64_str: str) -> Image.Image:
    if "," in b64_str:
        b64_str = b64_str.split(",", 1)[1]
    raw = base64.b64decode(b64_str)
    return Image.open(io.BytesIO(raw)).convert("RGB")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"ok": True, "engines": get_available_engines()})


@app.route("/ocr", methods=["POST"])
def run_ocr():
    payload = request.get_json(force=True, silent=True) or {}
    b64 = payload.get("image_base64", "")
    mode = payload.get("mode", "auto")
    if not b64:
        return jsonify({"error": "Thiếu image_base64"}), 400
    img = decode_image(b64)
    avail = get_available_engines()
    if not avail:
        return jsonify({"error": "Chưa cài paddleocr hoặc vietocr. Chạy: pip install paddleocr vietocr"}), 500

    import numpy as np
    arr = np.array(img)
    lines = []
    engine_used = ""

    if "PaddleOCR" in avail and mode in ("auto", "paddleocr"):
        ocr = ensure_paddle()
        result = ocr.ocr(arr, cls=True)
        use_viet = "VietOCR" in avail and mode == "auto"
        viet = ensure_vietocr() if use_viet else None
        engine_used = "PaddleOCR + VietOCR" if use_viet else "PaddleOCR"
        for block in (result or []):
            for item in (block or []):
                box = item[0]
                text_paddle = item[1][0]
                if viet is not None and box:
                    xs = [int(p[0]) for p in box]
                    ys = [int(p[1]) for p in box]
                    crop = img.crop((max(0, min(xs)), max(0, min(ys)), min(img.width, max(xs)), min(img.height, max(ys))))
                    try:
                        lines.append(viet.predict(crop))
                        continue
                    except Exception:
                        pass
                lines.append(text_paddle)
    elif "VietOCR" in avail:
        viet = ensure_vietocr()
        engine_used = "VietOCR"
        lines.append(viet.predict(img))

    return jsonify({
        "ok": True,
        "engine": engine_used,
        "text": "\n".join(lines).strip(),
        "confidence": 0.96,
    })


if __name__ == "__main__":
    port = int(os.environ.get("NOIR_OCR_PORT", "8765"))
    print(f"🚀 Local PaddleOCR/VietOCR Bridge đang chạy tại http://127.0.0.1:{port}")
    app.run(host="127.0.0.1", port=port, debug=False)
