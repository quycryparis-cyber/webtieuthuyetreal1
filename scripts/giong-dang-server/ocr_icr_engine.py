"""
===============================================================================
👁️ LOCAL HIGH-ACCURACY VIETNAMESE HANDWRITING OCR & ICR ENGINE (v201 PhanBienGemini)
(scripts/giong-dang-server/ocr_icr_engine.py)
===============================================================================
Nâng cấp đồng thuận từ phiên phản biện kỹ thuật Antigravity <-> Gemini Neon Cao:
  - RapidOCR (det_box_thresh=0.45, det_unclip_ratio=1.75) ôm trọn dấu thanh tách rời
  - Y-Band Clustering + Gộp cụm chữ cùng dòng (gap_x <= 1.8 * h_band) & tách cột (\t)
  - Gap-Constrained Dynamic Padding (top <= 0.58 * g_top, bot <= 0.42 * g_bot) +
    quét thung lũng mực ngang khi 2 dòng sát nhau (g_top <= 2px) — không cắt đứt dấu kép
    (ấ, ổ, ữ) và không dính chân chữ dòng trên!
  - Cắt xoay phẳng dòng chữ: ưu tiên cv2.warpPerspective, dự phòng 100% thuần PIL.Image
    (Image.Transform.AFFINE / QUAD theo đúng thứ tự TL -> BL -> BR -> TR) + viền trắng 4px
    + phóng tối thiểu 40px chiều cao cho VietOCR (vgg_transformer).
===============================================================================
"""
from __future__ import annotations

import importlib.util
import io
import math
from typing import Dict, List, Optional, Tuple


def has_pkg(name: str) -> bool:
    return importlib.util.find_spec(name) is not None


def _order_quad_pts(box) -> List[Tuple[float, float]]:
    pts = [(float(p[0]), float(p[1])) for p in box]
    if len(pts) != 4:
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        return [
            (min(xs), min(ys)),
            (max(xs), min(ys)),
            (max(xs), max(ys)),
            (min(xs), max(ys)),
        ]
    s = [p[0] + p[1] for p in pts]
    d = [p[1] - p[0] for p in pts]
    tl = pts[s.index(min(s))]
    br = pts[s.index(max(s))]
    tr = pts[d.index(min(d))]
    bl = pts[d.index(max(d))]
    return [tl, tr, br, bl]


def _cluster_and_merge_lines(det_res) -> List[List[Dict]]:
    """Gom nhóm theo Y-band (chống đảo thứ tự khi trang nghiêng) & gộp các box gần nhau cùng dòng."""
    items = []
    for raw in det_res:
        box = _order_quad_pts(raw[0])
        xs = [p[0] for p in box]
        ys = [p[1] for p in box]
        x0, x1 = min(xs), max(xs)
        y0, y1 = min(ys), max(ys)
        h = max(1.0, y1 - y0)
        items.append({
            "box": box,
            "x0": x0,
            "x1": x1,
            "y0": y0,
            "y1": y1,
            "y_mid": 0.5 * (y0 + y1),
            "h": h,
            "fallback_txt": str(raw[1] or "").strip() if len(raw) > 1 else "",
            "fallback_conf": float(raw[2]) if len(raw) > 2 and raw[2] is not None else 0.9,
        })

    if not items:
        return []

    hs = sorted(it["h"] for it in items)
    med_h = hs[len(hs) // 2]

    # Sort sơ bộ theo y_mid rồi gom Y-band
    items.sort(key=lambda it: (it["y_mid"], it["x0"]))
    bands: List[List[Dict]] = []
    for it in items:
        placed = False
        for band in reversed(bands):
            b_y0 = sum(x["y0"] for x in band) / len(band)
            b_y1 = sum(x["y1"] for x in band) / len(band)
            b_ymid = 0.5 * (b_y0 + b_y1)
            b_h = max(1.0, b_y1 - b_y0)
            overlap_y = min(it["y1"], b_y1) - max(it["y0"], b_y0)
            if overlap_y >= 0.45 * min(it["h"], b_h) or abs(it["y_mid"] - b_ymid) <= 0.35 * med_h:
                band.append(it)
                placed = True
                break
        if not placed:
            bands.append([it])

    # Sort từng band theo y_mid của band, và bên trong band theo x0 -> gộp box cùng dòng (gap_x <= 1.8 * h_band)
    bands.sort(key=lambda b: sum(x["y_mid"] for x in b) / len(b))
    merged_bands: List[List[Dict]] = []
    for band in bands:
        band.sort(key=lambda it: it["x0"])
        h_band = max(1.0, sum(x["h"] for x in band) / len(band))
        segs: List[Dict] = []
        for it in band:
            if not segs:
                segs.append(dict(it))
                continue
            prev = segs[-1]
            gap_x = it["x0"] - prev["x1"]
            if gap_x <= 1.8 * h_band:
                # Gộp 2 mảnh rời thành 1 đoạn dòng liền mạch giữ ngữ cảnh cho VietOCR
                nx0 = min(prev["x0"], it["x0"])
                nx1 = max(prev["x1"], it["x1"])
                ny0 = min(prev["y0"], it["y0"])
                ny1 = max(prev["y1"], it["y1"])
                # Nối góc trái của prev và góc phải của it để giữ đúng độ nghiêng dòng
                p_tl, _p_tr, _p_br, p_bl = prev["box"]
                _i_tl, i_tr, i_br, _i_bl = it["box"]
                prev["box"] = [p_tl, i_tr, i_br, p_bl]
                prev["x0"], prev["x1"], prev["y0"], prev["y1"] = nx0, nx1, ny0, ny1
                prev["y_mid"] = 0.5 * (ny0 + ny1)
                prev["h"] = max(1.0, ny1 - ny0)
                prev["fallback_txt"] = (prev["fallback_txt"] + " " + it["fallback_txt"]).strip()
                prev["fallback_conf"] = 0.5 * (prev["fallback_conf"] + it["fallback_conf"])
            else:
                segs.append(dict(it))
        merged_bands.append(segs)
    return merged_bands


def _compute_gap_constrained_pads(seg: Dict, b_idx: int, bands: List[List[Dict]], gray_np) -> Tuple[int, int, int]:
    """Kẹp động pad_top/pad_bot theo khoảng trống giữa 2 hàng kề nhau (chống cắt đứt dấu & chống dính dòng)."""
    h = seg["h"]
    sx0, sx1, sy0, sy1 = seg["x0"], seg["x1"], seg["y0"], seg["y1"]

    prev_bot: Optional[float] = None
    for j in range(b_idx - 1, -1, -1):
        for u in bands[j]:
            if max(sx0, u["x0"]) - 12.0 <= min(sx1, u["x1"]) + 12.0:
                if prev_bot is None or u["y1"] > prev_bot:
                    prev_bot = u["y1"]
        if prev_bot is not None:
            break

    next_top: Optional[float] = None
    for j in range(b_idx + 1, len(bands)):
        for d in bands[j]:
            if max(sx0, d["x0"]) - 12.0 <= min(sx1, d["x1"]) + 12.0:
                if next_top is None or d["y0"] < next_top:
                    next_top = d["y0"]
        if next_top is not None:
            break

    if prev_bot is None:
        pad_top = int(round(0.30 * h))
    else:
        g_top = max(0.0, sy0 - prev_bot)
        if g_top <= 2.0 and gray_np is not None:
            # Quét thung lũng chiếu mực ngang chọn hàng ít mực nhất làm biên cắt
            H_img, W_img = gray_np.shape[:2]
            ry0 = max(0, int(sy0 - 0.18 * h))
            ry1 = min(H_img - 1, int(sy0 + 0.12 * h))
            rx0 = max(0, int(sx0))
            rx1 = min(W_img, int(sx1))
            if ry1 > ry0 and rx1 > rx0:
                ink_prof = (255.0 - gray_np[ry0:ry1 + 1, rx0:rx1].astype("float32")).mean(axis=1)
                best_y = ry0 + int(ink_prof.argmin())
                pad_top = max(1, int(round(sy0 - best_y)))
            else:
                pad_top = 2
        else:
            pad_top = min(int(round(0.30 * h)), max(2, int(math.floor(0.58 * g_top))))

    if next_top is None:
        pad_bot = int(round(0.22 * h))
    else:
        g_bot = max(0.0, next_top - sy1)
        pad_bot = min(int(round(0.22 * h)), max(2, int(math.floor(0.42 * g_bot))))

    pad_x = max(6, int(round(0.15 * h)))
    return pad_top, pad_bot, pad_x


def _crop_straight_line_pil(img, np_img, seg: Dict, pad_top: int, pad_bot: int, pad_x: int):
    """Cắt xoay phẳng dòng chữ: ưu tiên cv2.warpPerspective, dự phòng 100% thuần PIL.Image AFFINE/QUAD."""
    from PIL import Image, ImageOps  # type: ignore
    import numpy as np

    tl, tr, br, bl = seg["box"]
    w_top = math.hypot(tr[0] - tl[0], tr[1] - tl[1])
    w_bot = math.hypot(br[0] - bl[0], br[1] - bl[1])
    h_left = math.hypot(bl[0] - tl[0], bl[1] - tl[1])
    h_right = math.hypot(br[0] - tr[0], br[1] - tr[1])

    w_line = max(8.0, 0.5 * (w_top + w_bot))
    h_line = max(8.0, 0.5 * (h_left + h_right))
    w_out = max(12, int(math.ceil(w_line + 2 * pad_x)))
    h_out = max(12, int(math.ceil(h_line + pad_top + pad_bot)))

    # Vector đơn vị dọc theo cạnh ngang & dọc để mở rộng 4 đỉnh theo padding không đối xứng
    ux = (tr[0] - tl[0]) / max(1e-5, w_top)
    uy = (tr[1] - tl[1]) / max(1e-5, w_top)
    vx = (bl[0] - tl[0]) / max(1e-5, h_left)
    vy = (bl[1] - tl[1]) / max(1e-5, h_left)

    exp_tl = (tl[0] - ux * pad_x - vx * pad_top, tl[1] - uy * pad_x - vy * pad_top)
    exp_tr = (tr[0] + ux * pad_x - vx * pad_top, tr[1] + uy * pad_x - vy * pad_top)
    exp_br = (br[0] + ux * pad_x + vx * pad_bot, br[1] + uy * pad_x + vy * pad_bot)
    exp_bl = (bl[0] - ux * pad_x + vx * pad_bot, bl[1] - uy * pad_x + vy * pad_bot)

    crop_img = None
    if has_pkg("cv2"):
        try:
            import cv2  # type: ignore
            src_pts = np.array([exp_tl, exp_tr, exp_br, exp_bl], dtype=np.float32)
            dst_pts = np.array([[0, 0], [w_out - 1, 0], [w_out - 1, h_out - 1], [0, h_out - 1]], dtype=np.float32)
            M = cv2.getPerspectiveTransform(src_pts, dst_pts)
            warped = cv2.warpPerspective(
                np_img,
                M,
                (w_out, h_out),
                flags=cv2.INTER_CUBIC,
                borderMode=cv2.BORDER_REPLICATE,
            )
            crop_img = Image.fromarray(warped)
        except Exception:
            crop_img = None

    if crop_img is None:
        # 100% thuần PIL.Image (không cần cv2)
        skew_ratio = max(
            abs(w_top - w_bot) / max(1.0, max(w_top, w_bot)),
            abs(h_left - h_right) / max(1.0, max(h_left, h_right)),
        )
        if skew_ratio <= 0.18:
            theta = math.atan2(tr[1] - tl[1], tr[0] - tl[0])
            cx = 0.25 * (tl[0] + tr[0] + br[0] + bl[0])
            cy = 0.25 * (tl[1] + tr[1] + br[1] + bl[1])
            u_off = 0.5 * w_out
            v_off = 0.5 * h_line + pad_top
            a = math.cos(theta)
            b = -math.sin(theta)
            c = cx - a * u_off - b * v_off
            d = math.sin(theta)
            e = math.cos(theta)
            f = cy - d * u_off - e * v_off
            crop_img = img.transform(
                (w_out, h_out),
                Image.Transform.AFFINE,
                (a, b, c, d, e, f),
                resample=Image.Resampling.BICUBIC,
                fillcolor=(255, 255, 255),
            )
        else:
            # Thứ tự bắt buộc của Pillow QUAD: TL -> BL -> BR -> TR
            quad_data = (
                exp_tl[0], exp_tl[1],
                exp_bl[0], exp_bl[1],
                exp_br[0], exp_br[1],
                exp_tr[0], exp_tr[1],
            )
            crop_img = img.transform(
                (w_out, h_out),
                Image.Transform.QUAD,
                quad_data,
                resample=Image.Resampling.BICUBIC,
            )

    # Bọc viền trắng 4px & đảm bảo chiều cao tối thiểu 40px cho VietOCR đọc rõ dấu
    crop_img = ImageOps.expand(crop_img, border=4, fill=(255, 255, 255))
    if crop_img.height < 40:
        scale = 40.0 / max(1, crop_img.height)
        crop_img = crop_img.resize(
            (max(16, int(round(crop_img.width * scale))), 40),
            Image.Resampling.BICUBIC,
        )
    return crop_img


class LocalVietnameseIcrEngine:
    def __init__(self, device: str = "cpu"):
        self.device = device
        self._vietocr = None
        self._rapidocr = None

    def get_status(self) -> Dict:
        has_vietocr = has_pkg("vietocr")
        has_rapid = has_pkg("rapidocr_onnxruntime")
        has_paddle = has_pkg("paddleocr")
        ready = bool(has_vietocr or has_rapid or has_paddle)
        return {
            "ready": ready,
            "vietocr_installed": has_vietocr,
            "rapidocr_installed": has_rapid,
            "paddleocr_installed": has_paddle,
            "best_engine": (
                "vietocr_rapidocr"
                if (has_vietocr and has_rapid)
                else "vietocr"
                if has_vietocr
                else "rapidocr_onnx"
                if has_rapid
                else "paddleocr"
                if has_paddle
                else "none"
            ),
        }

    def _ensure_vietocr(self):
        if self._vietocr is not None:
            return self._vietocr
        from vietocr.tool.config import Cfg  # type: ignore
        from vietocr.tool.predictor import Predictor  # type: ignore

        cfg = Cfg.load_config_from_name("vgg_transformer")
        cfg["device"] = "cuda:0" if self.device == "cuda" else "cpu"
        cfg["cnn"]["pretrained"] = False
        self._vietocr = Predictor(cfg)
        return self._vietocr

    def _ensure_rapidocr(self):
        if self._rapidocr is not None:
            return self._rapidocr
        from rapidocr_onnxruntime import RapidOCR  # type: ignore

        try:
            self._rapidocr = RapidOCR(det_box_thresh=0.45, det_unclip_ratio=1.75)
        except TypeError:
            self._rapidocr = RapidOCR()
        return self._rapidocr

    def recognize_image_bytes(self, raw_bytes: bytes, lang: str = "vi") -> Dict:
        st = self.get_status()
        if not st["ready"]:
            return {
                "ok": False,
                "engine": "none",
                "text": "",
                "confidence": 0,
                "detail": "Chưa cài gói VietOCR / RapidOCR trong .venv (chạy pip install vietocr rapidocr-onnxruntime).",
            }

        from PIL import Image  # type: ignore
        import numpy as np

        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        np_img = np.array(img)
        gray_np = np.array(img.convert("L"))

        # 1. Dò hộp bao từng dòng bằng RapidOCR + Y-band clustering + Gap-constrained crop + VietOCR
        if st["rapidocr_installed"]:
            rapid = self._ensure_rapidocr()
            det_res, _ = rapid(np_img)
            if det_res:
                bands = _cluster_and_merge_lines(det_res)
                if st["vietocr_installed"] and lang.startswith("vi"):
                    predictor = self._ensure_vietocr()
                    lines_out: List[str] = []
                    confs: List[float] = []
                    for b_idx, segs in enumerate(bands):
                        row_parts: List[str] = []
                        for seg in segs:
                            pad_top, pad_bot, pad_x = _compute_gap_constrained_pads(seg, b_idx, bands, gray_np)
                            crop = _crop_straight_line_pil(img, np_img, seg, pad_top, pad_bot, pad_x)
                            try:
                                txt, prob = predictor.predict(crop, return_prob=True)
                            except Exception:
                                txt, prob = seg["fallback_txt"], seg["fallback_conf"]
                            clean_t = str(txt or seg["fallback_txt"] or "").strip()
                            if clean_t:
                                row_parts.append(clean_t)
                                confs.append(float(prob or seg["fallback_conf"] or 0.9) * 100.0)
                        if row_parts:
                            lines_out.append("\t".join(row_parts))
                    avg_c = round(sum(confs) / max(1, len(confs)), 1) if confs else 92.0
                    return {
                        "ok": True,
                        "engine": "RapidOCR Y-Band + VietOCR (vgg_transformer)",
                        "text": "\n".join(lines_out),
                        "confidence": avg_c,
                    }

                lines_r: List[str] = []
                confs_r: List[float] = []
                for segs in bands:
                    parts = [s["fallback_txt"] for s in segs if s["fallback_txt"]]
                    if parts:
                        lines_r.append("\t".join(parts))
                        confs_r.extend([s["fallback_conf"] * 100.0 for s in segs])
                return {
                    "ok": True,
                    "engine": "RapidOCR ONNX (PP-OCRv4 Y-Band)",
                    "text": "\n".join(lines_r),
                    "confidence": round(sum(confs_r) / max(1, len(confs_r)), 1) if confs_r else 90.0,
                }

        # 2. Chỉ có VietOCR -> đọc trực tiếp cả khung
        if st["vietocr_installed"]:
            predictor = self._ensure_vietocr()
            txt, prob = predictor.predict(img, return_prob=True)
            return {
                "ok": True,
                "engine": "VietOCR (vgg_transformer)",
                "text": str(txt or "").strip(),
                "confidence": round(float(prob or 0.92) * 100.0, 1),
            }

        return {"ok": False, "engine": "none", "text": "", "confidence": 0}
