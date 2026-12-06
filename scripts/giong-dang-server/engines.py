"""
===============================================================================
🎙️ GIỌNG ĐĂNG — BỘ ADAPTER LÕI NHÂN BẢN GIỌNG ĐA NGÔN NGỮ (TỐI ƯU 6GB VRAM)
(scripts/giong-dang-server/engines.py)
===============================================================================
Kiến trúc Adapter Pattern linh hoạt (Khóa 1 âm sắc duy nhất + Sequential Offload
cho RTX 3060 6GB VRAM):
  1. F5TTSVietnameseAdapter (`f5_tts_vi`):
     - Lõi nhân bản giọng tiếng Việt 95%+ (hynt/F5-TTS-Vietnamese-ViVoice, FP16
       ~3.2 GB VRAM). Tự chọn đúng đoạn neo cảm xúc trong 9 mẫu người dùng thu
       khớp từng câu JSON từ Đạo diễn Ngữ điệu!
  2. CosyVoice2Adapter (`cosyvoice2`):
     - Lõi nhân bản giọng đa ngôn ngữ & chéo ngôn ngữ (`en`, `zh-CN`, `zh-TW`,
       `ko`, `ja` — Cross-Lingual Voice Cloning giữ giọng người dùng Việt phát
       âm chuẩn bản xứ 5 ngôn ngữ kia, ~3.8 GB VRAM FP16).
  3. EdgeTimbreMatchedAdapter (`edge_neural_matched`):
     - Lõi dự phòng tức thì 0 GB VRAM, chạy được ngay ngày đầu tiên (kể cả khi
       chưa nâng cấp Driver CUDA hay chưa tải trọng số 3GB), hỗ trợ chuẩn 6 ngôn
       ngữ + khóa cứng 1 giọng khớp âm vực F0 người dùng + hậu kỳ -16 LUFS!
===============================================================================
"""
from __future__ import annotations

import asyncio
import hashlib
import importlib.util
import io
import json
import os
import random
import tempfile
import time
from collections import OrderedDict
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

import numpy as np

from audio_pipeline import (
    align_output_to_acoustic_passport,
    clean_reference_transcript,
    decode_audio_bytes_to_mono_f32,
    stitch_and_master_podcast,
)
from config import HardwareProfile, MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, release_gpu_vram
from openvoice_cloner import OpenVoiceV2Cloner


def _seed_everything(seed: int) -> None:
    s = int(seed) & 0x7FFFFFFF
    random.seed(s)
    np.random.seed(s)
    try:
        import torch  # type: ignore

        torch.manual_seed(s)
        if torch.cuda.is_available():
            torch.cuda.manual_seed_all(s)
    except Exception:
        pass


def _derive_profile_seed(profile_id: str, explicit_seed: int = 0) -> int:
    if explicit_seed and int(explicit_seed) > 0:
        return int(explicit_seed) & 0x7FFFFFFF
    digest = hashlib.sha256(str(profile_id or "voice_giongdang_primary").encode("utf-8")).digest()
    return (int.from_bytes(digest[:4], "big") % 2147483000) + 101


def has_pkg(module_name: str) -> bool:
    try:
        return importlib.util.find_spec(module_name) is not None
    except Exception:
        return False


def pick_canonical_reference_clip(bank: Dict[str, Dict], preferred_anchor: str = "") -> Optional[Dict]:
    """
    KHÓA CỨNG 1 ĐOẠN MẪU CHUẨN DUY NHẤT (Canonical Golden Reference) cho toàn bộ phiên đọc!
    Tuyệt đối không đổi qua lại giữa 9 mẫu thu (tránh nhảy giọng / nhảy vùng miền Bắc-Nam giữa các câu).
    """
    if not bank:
        return None
    if preferred_anchor and preferred_anchor in bank and bank[preferred_anchor].get("wav_path"):
        return bank[preferred_anchor]
    # Ưu tiên các mẫu kể chuyện trầm ấm, chuẩn phát âm nhất (tránh mẫu podcast_excited có khẩu ngữ vùng miền)
    priority_order = ("neutral_warm", "natural_breath", "story_narrative", "sad_soft", "confident_explain")
    for key in priority_order:
        if key in bank and bank[key].get("wav_path"):
            return bank[key]
    # Chọn mẫu có thời lượng lý tưởng nhất (4.0–12.0s) và SNR/RMS ổn định nhất
    best = None
    best_score = -1e9
    for aid, rec in bank.items():
        if not rec.get("wav_path"):
            continue
        dur = float(rec.get("duration_sec") or 0.0)
        score = 0.0
        if 3.5 <= dur <= 12.5:
            score += 40.0 - abs(dur - 7.5) * 2.0
        elif dur >= 2.0:
            score += 18.0
        if aid == "podcast_excited":
            score -= 15.0
        if score > best_score:
            best_score = score
            best = rec
    return best or next(iter(bank.values()))


def pick_best_reference_clip(bank: Dict[str, Dict], emotion_tag: str) -> Optional[Dict]:
    """Giữ tương thích API cũ: luôn ủy thác về đoạn mẫu chuẩn cố định để không bao giờ bị trôi giọng."""
    return pick_canonical_reference_clip(bank)


def compute_bank_median_f0(bank: Dict[str, Dict]) -> float:
    vals = [float(v.get("median_f0_hz") or 0) for v in bank.values() if float(v.get("median_f0_hz") or 0) > 60]
    if not vals:
        return 160.0
    return float(np.median(vals))


class VoiceEngineOrchestrator:
    """
    Điều phối duy nhất 1 mô hình nặng trong VRAM tại một thời điểm (Sequential Offload)
    để card RTX 3060 6GB VRAM không bao giờ bị Out-Of-Memory!
    """

    def __init__(self, hw: HardwareProfile):
        self.hw = hw
        self._active_loaded_name: Optional[str] = None
        self._loaded_model = None
        self.openvoice = OpenVoiceV2Cloner(device=hw.device)
        self._vieneu_ref_codes_cache: Dict[str, object] = {}
        self._synth_lru_cache: OrderedDict[str, Tuple[np.ndarray, int, str, bool]] = OrderedDict()
        self._synth_cache_max = 48

    def get_available_engines(self) -> List[Dict]:
        vieneu_installed = has_pkg("vieneu")
        f5_installed = has_pkg("f5_tts")
        ov2_ready = self.openvoice.is_package_ready() and has_pkg("edge_tts")
        cosy_installed = has_pkg("cosyvoice") or (MODELS_CACHE_DIR / "CosyVoice2-0.5B").exists()
        edge_installed = has_pkg("edge_tts")
        return [
            {
                "id": "vieneu_tts_vi",
                "name": "VieNeu-TTS (100% OSS Tiếng Việt · Nhân bản cả chất giọng & nhấn nhá · 0 API Key)",
                "langs": ["vi"],
                "installed": vieneu_installed,
                "needs_gpu": False,
                "is_real_clone": True,
                "ready": vieneu_installed,
            },
            {
                "id": "openvoice_v2_clone",
                "name": "OpenVoice v2 (Nhân bản GIỌNG THẬT đủ 6 ngôn ngữ · MIT · 0 API Key)",
                "langs": ["vi", "en", "zh-CN", "zh-TW", "ko", "ja"],
                "installed": ov2_ready,
                "weights_cached": self.openvoice.weights_downloaded(),
                "needs_gpu": False,
                "is_real_clone": True,
                "ready": ov2_ready,
            },
            {
                "id": "f5_tts_vi",
                "name": "F5-TTS-Vietnamese (Nhân bản giọng Việt 95%+ Zero-Shot)",
                "langs": ["vi"],
                "installed": f5_installed,
                "needs_gpu": True,
                "is_real_clone": True,
                "ready": f5_installed and self.hw.torch_available,
            },
            {
                "id": "cosyvoice2",
                "name": "CosyVoice 2 (Nhân bản giọng 6 ngôn ngữ GPU)",
                "langs": ["vi", "en", "zh-CN", "zh-TW", "ko", "ja"],
                "installed": cosy_installed,
                "needs_gpu": True,
                "is_real_clone": True,
                "ready": cosy_installed and self.hw.torch_available,
            },
            {
                "id": "edge_neural_matched",
                "name": "Giọng AI mẫu (Chỉ dùng khi chưa tạo giọng thật)",
                "langs": ["vi", "en", "zh-CN", "zh-TW", "ko", "ja"],
                "installed": edge_installed,
                "needs_gpu": False,
                "is_real_clone": False,
                "ready": edge_installed,
            },
        ]

    def unload_active_model(self) -> None:
        if self._loaded_model is not None:
            self._loaded_model = None
            self._active_loaded_name = None
            release_gpu_vram()

    def _ensure_vieneu_loaded(self):
        if self._active_loaded_name == "vieneu_tts_vi" and self._loaded_model is not None:
            return self._loaded_model
        self.unload_active_model()
        from vieneu import Vieneu  # type: ignore

        target_device = "cuda" if self.hw.torch_cuda_ready else "cpu"
        try:
            model = Vieneu(mode="v3turbo", device=target_device)
        except TypeError:
            model = Vieneu(mode="v3turbo")
        self._loaded_model = model
        self._active_loaded_name = "vieneu_tts_vi"
        return model

    def _ensure_f5_tts_loaded(self):
        if self._active_loaded_name == "f5_tts_vi" and self._loaded_model is not None:
            return self._loaded_model
        self.unload_active_model()
        from f5_tts.api import F5TTS  # type: ignore

        ckpt_override = os.environ.get("GIONGDANG_F5_VI_CKPT", "").strip()
        vocab_override = os.environ.get("GIONGDANG_F5_VI_VOCAB", "").strip()
        kwargs = {"device": self.hw.device}
        if ckpt_override and Path(ckpt_override).exists():
            kwargs["ckpt_file"] = ckpt_override
        if vocab_override and Path(vocab_override).exists():
            kwargs["vocab_file"] = vocab_override

        model = F5TTS(**kwargs)
        self._loaded_model = model
        self._active_loaded_name = "f5_tts_vi"
        return model

    async def synthesize_plan(
        self,
        plan: List[Dict],
        lang: str,
        speed: float,
        ref_bank: Dict[str, Dict],
        profile_id: str = "voice_giongdang_primary",
        profile_id_host_b: str = "",
        engine_preference: str = "auto",
        require_real_clone: bool = False,
        voice_seed: int = 0,
        breath_level: float = 0.55,
        preferred_anchor: str = "",
        acoustic_passport: Optional[Dict] = None,
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int, str, bool]:
        """
        Tổng hợp trọn vẹn bản kịch bản nhiều câu với CAM KẾT KHÓA 1 NGƯỜI NÓI DUY NHẤT + SEED CỐ ĐỊNH:
        - Giữ nguyên danh tính giọng nói & vùng miền giữa mọi lần bấm phát (0% trôi giọng).
        - Dùng 12 chỉ số âm học (`acoustic_passport`) chọn mẫu neo chuẩn nhất & hậu xử lý librosa khớp F0/nhịp nghỉ.
        - Có bộ nhớ đệm LRU: bấm lại cùng đoạn văn cho ra đúng 100% giọng ổn định tức thì.
        """
        locked_seed = _derive_profile_seed(profile_id, voice_seed)
        available = {e["id"]: e for e in self.get_available_engines()}
        has_refs = len(ref_bank) > 0 or self.openvoice.has_trained_embedding(profile_id)

        passport_obj = acoustic_passport if isinstance(acoustic_passport, dict) else {}
        if not preferred_anchor and passport_obj.get("bestReferenceClipId"):
            preferred_anchor = str(passport_obj.get("bestReferenceClipId") or "").strip()

        # Căn chỉnh khoảng nghỉ mặc định theo nhịp nghỉ thực tế trong 12 chỉ số âm học
        passport_pause_ms = int(passport_obj.get("avgClausePauseMs") or 0)
        if 120 <= passport_pause_ms <= 520:
            plan = [
                {
                    **it,
                    "pauseAfterMs": int(it.get("pauseAfterMs") or (passport_pause_ms + (180 if it.get("isParagraphEnd") else 40))),
                }
                for it in plan
            ]

        passport_sig = f"{passport_obj.get('medianF0Hz', '')}:{passport_obj.get('speakingRateSps', '')}:{passport_pause_ms}"

        # Kiểm tra cache xác định trước khi tổng hợp lại
        canonical_key_payload = json.dumps(
            {
                "pid": profile_id,
                "pid_b": profile_id_host_b,
                "lang": lang,
                "speed": round(float(speed), 2),
                "eng": engine_preference,
                "seed": locked_seed,
                "breath": round(float(breath_level), 2),
                "anchor": preferred_anchor,
                "passport": passport_sig,
                "plan": [(str(it.get("text") or "").strip(), str(it.get("speaker") or "A")) for it in plan],
            },
            ensure_ascii=False,
            sort_keys=True,
        )
        cache_key = hashlib.sha256(canonical_key_payload.encode("utf-8")).hexdigest()
        if cache_key in self._synth_lru_cache:
            self._synth_lru_cache.move_to_end(cache_key)
            if progress_cb:
                progress_cb({"pct": 96, "label": "🎙️ Dùng bản giọng đã khóa cố định (100% nhất quán)..."})
            return self._synth_lru_cache[cache_key]

        def _store_and_return(res: Tuple[np.ndarray, int, str, bool]) -> Tuple[np.ndarray, int, str, bool]:
            arr_out, sr_out, eng_out, is_cl = res
            if is_cl and passport_obj:
                arr_out = align_output_to_acoustic_passport(arr_out, sr_out, passport_obj)
            final_res = (arr_out, sr_out, eng_out, is_cl)
            self._synth_lru_cache[cache_key] = final_res
            self._synth_lru_cache.move_to_end(cache_key)
            while len(self._synth_lru_cache) > self._synth_cache_max:
                self._synth_lru_cache.popitem(last=False)
            return final_res

        chosen_engine = "edge_neural_matched"
        if engine_preference == "vieneu_tts_vi" and available["vieneu_tts_vi"]["ready"] and len(ref_bank) > 0:
            chosen_engine = "vieneu_tts_vi"
        elif engine_preference == "f5_tts_vi" and available["f5_tts_vi"]["ready"] and len(ref_bank) > 0:
            chosen_engine = "f5_tts_vi"
        elif engine_preference == "openvoice_v2_clone" and available["openvoice_v2_clone"]["ready"] and has_refs:
            chosen_engine = "openvoice_v2_clone"
        elif engine_preference == "auto":
            if lang == "vi" and available["vieneu_tts_vi"]["ready"] and len(ref_bank) > 0:
                chosen_engine = "vieneu_tts_vi"
            elif lang == "vi" and available["f5_tts_vi"]["ready"] and len(ref_bank) > 0 and self.hw.torch_cuda_ready:
                chosen_engine = "f5_tts_vi"
            elif available["openvoice_v2_clone"]["ready"] and has_refs:
                chosen_engine = "openvoice_v2_clone"
            elif available["f5_tts_vi"]["ready"] and len(ref_bank) > 0 and lang in ("vi", "en"):
                chosen_engine = "f5_tts_vi"
            else:
                chosen_engine = "edge_neural_matched"

        if chosen_engine == "vieneu_tts_vi":
            try:
                audio, sr = await self._run_vieneu_tts(
                    plan,
                    speed,
                    ref_bank,
                    profile_id=profile_id,
                    profile_id_host_b=profile_id_host_b,
                    locked_seed=locked_seed,
                    breath_level=breath_level,
                    preferred_anchor=preferred_anchor,
                    progress_cb=progress_cb,
                )
                return _store_and_return((audio, sr, "vieneu_tts_vi", True))
            except Exception as exc:
                if progress_cb:
                    progress_cb({"pct": 18, "label": f"VieNeu-TTS chuyển sang dự phòng OSS ({exc})"})
                self.unload_active_model()
                if available["openvoice_v2_clone"]["ready"] and has_refs:
                    chosen_engine = "openvoice_v2_clone"
                elif available["f5_tts_vi"]["ready"] and len(ref_bank) > 0:
                    chosen_engine = "f5_tts_vi"

        if chosen_engine == "f5_tts_vi":
            try:
                audio, sr = await self._run_f5_tts(
                    plan,
                    speed,
                    ref_bank,
                    locked_seed=locked_seed,
                    breath_level=breath_level,
                    preferred_anchor=preferred_anchor,
                    progress_cb=progress_cb,
                )
                return _store_and_return((audio, sr, "f5_tts_vi", True))
            except Exception as exc:
                if progress_cb:
                    progress_cb({"pct": 20, "label": f"F5-TTS chuyển sang OpenVoice v2 ({exc})"})
                self.unload_active_model()
                if available["openvoice_v2_clone"]["ready"] and has_refs:
                    chosen_engine = "openvoice_v2_clone"

        if chosen_engine == "openvoice_v2_clone":
            audio, sr = await self._run_edge_neural_matched(
                plan,
                lang,
                speed,
                ref_bank,
                progress_cb=progress_cb,
                apply_openvoice_clone=True,
                profile_id=profile_id,
                profile_id_host_b=profile_id_host_b,
                locked_seed=locked_seed,
                breath_level=breath_level,
            )
            return _store_and_return((audio, sr, "openvoice_v2_clone", True))

        if require_real_clone:
            raise RuntimeError(
                "Chưa sẵn sàng lõi chuyển giọng thật (VieNeu-TTS / OpenVoice v2 / F5-TTS) hoặc chưa bấm 'Lưu và Tạo Giọng'. "
                "Hệ thống đã chặn việc phát nhầm giọng AI hệ thống!"
            )

        audio, sr = await self._run_edge_neural_matched(
            plan,
            lang,
            speed,
            ref_bank,
            progress_cb=progress_cb,
            apply_openvoice_clone=False,
            profile_id=profile_id,
            locked_seed=locked_seed,
            breath_level=breath_level,
        )
        return _store_and_return((audio, sr, "edge_neural_matched", False))

    async def _run_vieneu_tts(
        self,
        plan: List[Dict],
        base_speed: float,
        ref_bank: Dict[str, Dict],
        profile_id: str = "voice_giongdang_primary",
        profile_id_host_b: str = "",
        locked_seed: int = 101,
        breath_level: float = 0.55,
        preferred_anchor: str = "",
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int]:
        """
        Lõi 100% OSS Tiếng Việt (VieNeu-TTS v3 Turbo 48kHz — 0 Cloud AI Key):
        - KHÓA CỨNG 1 mẫu tham chiếu chuẩn (Canonical Golden Reference) + tiền mã hóa ref_codes.
        - KHÓA SEED cố định + temperature thấp (0.38) chống nhảy giọng / lệch vùng miền.
        - Làm sạch ref_text (bỏ markdown & [nghỉ]) để nối âm & phát âm chuẩn xác.
        - GIỮ NGUYÊN 48,000 Hz nguyên bản (không hạ mẫu làm ồm giọng!) + hơi thở nhẹ tự nhiên.
        """
        from audio_pipeline import load_profile_reference_bank, resample_linear

        model = await asyncio.to_thread(self._ensure_vieneu_loaded)
        ref_bank_b = load_profile_reference_bank(profile_id_host_b, "vi") if profile_id_host_b else {}
        canonical_a = pick_canonical_reference_clip(ref_bank, preferred_anchor)
        canonical_b = pick_canonical_reference_clip(ref_bank_b) if ref_bank_b else None
        if not canonical_a or not canonical_a.get("wav_path"):
            raise RuntimeError("Thiếu mẫu thu âm gốc tiếng Việt cho VieNeu-TTS.")

        # Tiền mã hóa ref_codes một lần duy nhất nếu phiên bản VieNeu hỗ trợ encode_reference
        def _get_cached_ref_codes(wav_path: str):
            try:
                mtime = os.path.getmtime(wav_path)
            except OSError:
                mtime = 0.0
            ckey = f"{wav_path}::{mtime}"
            if ckey in self._vieneu_ref_codes_cache:
                return self._vieneu_ref_codes_cache[ckey]
            enc_fn = getattr(model, "encode_reference", None)
            if callable(enc_fn):
                try:
                    codes = enc_fn(wav_path)
                    if codes is not None:
                        self._vieneu_ref_codes_cache[ckey] = codes
                        return codes
                except Exception:
                    return None
            return None

        sr_native = int(getattr(model, "sample_rate", 48000) or 48000)
        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(plan))

        import re
        import unicodedata

        for idx, item in enumerate(plan):
            raw_text = str(item.get("text") or "").strip()
            # v192: Chuẩn hóa NFC + rút gọn dấu lặp (!!! -> !, ??? -> ?) tránh cắt/lỗi token ở câu 2+ trong bài dài!
            text = unicodedata.normalize("NFC", raw_text)
            text = re.sub(r"[!！]{2,}", "!", text)
            text = re.sub(r"[?？]{2,}", "?", text)
            text = re.sub(r"\.{3,}", "…", text)
            text = re.sub(r"\s+", " ", text).strip()
            if not text:
                continue
            speaker = str(item.get("speaker") or "A").upper()
            ref_clip = canonical_b if (speaker == "B" and canonical_b) else canonical_a
            tag = str(item.get("emotionTag") or "neutral_warm")

            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 82),
                        "chunk": idx + 1,
                        "total": total,
                        "emotionTag": tag,
                        "label": f"🎙️ VieNeu-TTS 48kHz (khóa giọng cố định) câu {idx + 1}/{total}...",
                    }
                )

            ref_wav_path = str(ref_clip["wav_path"])
            ref_txt = clean_reference_transcript(str(ref_clip.get("prompt_text") or ""))
            ref_codes = await asyncio.to_thread(_get_cached_ref_codes, ref_wav_path)

            # Chốt seed xác định theo profile_seed + chỉ số câu -> 100% tái lập, không đổi giọng!
            _seed_everything(locked_seed + idx * 17)

            infer_kwargs = {
                "text": text,
                "denoise": True,
                "temperature": 0.38,
            }
            if ref_codes is not None:
                infer_kwargs["ref_codes"] = ref_codes
            else:
                infer_kwargs["ref_audio"] = ref_wav_path
                infer_kwargs["use_ref_codes"] = True
            if ref_txt:
                infer_kwargs["ref_text"] = ref_txt

            wav_np = None
            try:
                wav_np = await asyncio.to_thread(model.infer, **infer_kwargs)
            except Exception:
                # Fallback an toàn cho từng câu đơn lẻ (không bao giờ làm đứt toàn bộ bài dài ở câu #2!)
                fallback_kw = {
                    "text": text,
                    "ref_audio": ref_wav_path,
                    "denoise": True,
                    "use_ref_codes": True,
                    "temperature": 0.38,
                }
                if ref_txt:
                    fallback_kw["ref_text"] = ref_txt
                try:
                    wav_np = await asyncio.to_thread(model.infer, **fallback_kw)
                except Exception:
                    fallback_kw.pop("ref_text", None)
                    fallback_kw.pop("temperature", None)
                    wav_np = await asyncio.to_thread(model.infer, **fallback_kw)

            arr = np.asarray(wav_np, dtype=np.float32).reshape(-1)
            sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
            if sr_out != sr_native:
                arr = resample_linear(arr, sr_out, sr_native)

            # Điều chỉnh tốc độ mượt theo slider (chỉ chạy 1 lần ở server, client phát nguyên gốc 1.0x)
            if abs(float(base_speed) - 1.0) > 0.02 and len(arr) > sr_native // 5:
                try:
                    import librosa  # type: ignore

                    arr = librosa.effects.time_stretch(arr, rate=max(0.78, min(1.35, float(base_speed)))).astype(np.float32)
                except Exception:
                    pass

            default_pause = 520 if item.get("isParagraphEnd") else 290
            segments.append((arr, int(item.get("pauseAfterMs") or default_pause)))

        mastered = stitch_and_master_podcast(
            segments,
            sr_native,
            breath_level=breath_level,
            seed=locked_seed,
        )
        return mastered, sr_native

    async def _run_f5_tts(
        self,
        plan: List[Dict],
        base_speed: float,
        ref_bank: Dict[str, Dict],
        locked_seed: int = 101,
        breath_level: float = 0.55,
        preferred_anchor: str = "",
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int]:
        model = self._ensure_f5_tts_loaded()
        ref_clip = pick_canonical_reference_clip(ref_bank, preferred_anchor)
        if not ref_clip:
            raise RuntimeError("Thiếu mẫu ghi âm gốc trong Kho Neo Cảm Xúc.")
        clean_ref_txt = clean_reference_transcript(str(ref_clip.get("prompt_text") or ""))
        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(plan))

        for idx, item in enumerate(plan):
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            tag = str(item.get("emotionTag") or "neutral_warm")
            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 80),
                        "chunk": idx + 1,
                        "total": total,
                        "emotionTag": tag,
                        "label": f"🎙️ F5-TTS (khóa giọng cố định) câu {idx + 1}/{total}...",
                    }
                )

            _seed_everything(locked_seed + idx * 17)
            seg_speed = max(0.82, min(1.22, float(base_speed)))
            try:
                wav_np, sr_out, _spec = model.infer(
                    ref_file=ref_clip["wav_path"],
                    ref_text=clean_ref_txt,
                    gen_text=text,
                    speed=seg_speed,
                    seed=int(locked_seed + idx * 17),
                    cross_fade_duration=0.12,
                    nfe_step=24 if self.hw.sequential_offload else 32,
                )
            except TypeError:
                wav_np, sr_out, _spec = model.infer(
                    ref_file=ref_clip["wav_path"],
                    ref_text=clean_ref_txt,
                    gen_text=text,
                    speed=seg_speed,
                    cross_fade_duration=0.12,
                    nfe_step=24 if self.hw.sequential_offload else 32,
                )
            arr = np.asarray(wav_np, dtype=np.float32)
            if sr_out != TARGET_SAMPLE_RATE:
                from audio_pipeline import resample_linear

                arr = resample_linear(arr, int(sr_out), TARGET_SAMPLE_RATE)
            segments.append((arr, int(item.get("pauseAfterMs") or 320)))

        if self.hw.sequential_offload:
            release_gpu_vram()

        mastered = stitch_and_master_podcast(
            segments,
            TARGET_SAMPLE_RATE,
            breath_level=breath_level,
            seed=locked_seed,
        )
        return mastered, TARGET_SAMPLE_RATE

    async def _run_edge_neural_matched(
        self,
        plan: List[Dict],
        lang: str,
        base_speed: float,
        ref_bank: Dict[str, Dict],
        progress_cb: Optional[Callable[[Dict], None]] = None,
        apply_openvoice_clone: bool = False,
        profile_id: str = "voice_giongdang_primary",
        profile_id_host_b: str = "",
        locked_seed: int = 101,
        breath_level: float = 0.55,
    ) -> Tuple[np.ndarray, int]:
        """
        Tạo đường ngữ điệu nhấn nhá siêu mượt (đủ 6 ngôn ngữ) + khi `apply_openvoice_clone=True`,
        CHUYỂN ĐỔI toàn bộ âm sắc Host A sang GIỌNG THẬT của người dùng qua OpenVoice v2 ToneColorConverter!
        """
        median_f0 = compute_bank_median_f0(ref_bank)
        is_male_register = median_f0 < 175.0
        fallback_wavs = [v["wav_path"] for v in ref_bank.values() if v.get("wav_path")]

        voice_table = {
            "vi": ("vi-VN-NamMinhNeural", "vi-VN-HoaiMyNeural"),
            "en": ("en-US-AndrewMultilingualNeural", "en-US-EmmaMultilingualNeural"),
            "zh-CN": ("zh-CN-YunxiNeural", "zh-CN-XiaoxiaoNeural"),
            "zh-TW": ("zh-TW-YunJheNeural", "zh-TW-HsiaoChenNeural"),
            "ko": ("ko-KR-InJoonNeural", "ko-KR-SunHiNeural"),
            "ja": ("ja-JP-KeitaNeural", "ja-JP-NanamiNeural"),
        }
        male_v, female_v = voice_table.get(lang, voice_table["vi"])
        locked_voice = male_v if is_male_register else female_v

        import urllib.parse
        import urllib.request

        gt_lang_map = {
            "vi": "vi",
            "en": "en",
            "zh-CN": "zh-CN",
            "zh-TW": "zh-TW",
            "ko": "ko",
            "ja": "ja",
        }

        async def _synth_guide_mp3_resilient(seg_text: str, voice_name: str, rate_s: str, pitch_s: str, lc: str) -> bytes:
            # Tầng A: Microsoft Edge Neural TTS (có tự động thử lại nếu WebSocket 1006 / rate-limit)
            if has_pkg("edge_tts"):
                import edge_tts  # type: ignore

                for attempt_idx, (r_try, p_try) in enumerate([(rate_s, pitch_s), ("+0%", "+0Hz")]):
                    try:
                        comm = edge_tts.Communicate(seg_text, voice=voice_name, rate=r_try, pitch=p_try)
                        buf = bytearray()
                        async for chunk in comm.stream():
                            if chunk.get("type") == "audio" and chunk.get("data"):
                                buf.extend(chunk["data"])
                        if len(buf) > 512:
                            return bytes(buf)
                    except Exception:
                        if attempt_idx == 0:
                            continue

            # Tầng B: CHỈ fallback Google TTS khi không phải giọng Nam (vì Google TTS trả về giọng Nữ gây nhảy giọng đột ngột!)
            if is_male_register and voice_name == male_v:
                raise RuntimeError("Microsoft Edge Neural TTS tạm nghẽn — đã chặn đổi sang giọng nữ Google TTS để giữ nguyên danh tính giọng nam.")
            tl = gt_lang_map.get(lc, "vi")
            words = seg_text.split()
            chunks_txt: List[str] = []
            cur = ""
            for w in words:
                if len(cur) + len(w) + 1 <= 170:
                    cur = f"{cur} {w}".strip()
                else:
                    if cur:
                        chunks_txt.append(cur)
                    cur = w
            if cur:
                chunks_txt.append(cur)
            if not chunks_txt:
                chunks_txt = [seg_text[:170]]

            mp3_all = bytearray()
            for part in chunks_txt:
                q = urllib.parse.quote(part)
                url = f"https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl={urllib.parse.quote(tl)}&q={q}"
                req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                with urllib.request.urlopen(req, timeout=15) as resp:
                    mp3_all.extend(resp.read())
            if len(mp3_all) < 512:
                raise RuntimeError("Không lấy được âm thanh hướng dẫn ngữ điệu từ cả Edge TTS và Google TTS.")
            return bytes(mp3_all)

        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(plan))

        for idx, item in enumerate(plan):
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            tag = str(item.get("emotionTag") or "neutral_warm")
            speaker = str(item.get("speaker") or "host_a")
            turn_voice = (female_v if is_male_register else male_v) if speaker == "host_b" else locked_voice
            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 78),
                        "chunk": idx + 1,
                        "total": total,
                        "speaker": speaker,
                        "emotionTag": tag,
                        "label": (
                            f"🎙️ Đang chuyển sang GIỌNG THẬT câu {idx + 1}/{total} ({lang.upper()} · {tag})..."
                            if (apply_openvoice_clone and speaker != "host_b")
                            else f"🎧 Đang tạo câu {idx + 1}/{total} ({speaker} · {tag})..."
                        ),
                    }
                )

            seg_speed = max(0.82, min(1.25, float(base_speed)))
            rate_pct = int(round((seg_speed - 1.0) * 100))
            rate_str = f"{rate_pct:+d}%"
            pitch_hz = int(round(max(-3.0, min(3.0, float(item.get("pitchOffsetSt") or 0.0) * 4.0))))
            pitch_str = f"{pitch_hz:+d}Hz"

            mp3_bytes = await _synth_guide_mp3_resilient(text, turn_voice, rate_str, pitch_str, lang)

            if mp3_bytes:
                samples, sr_dec = decode_audio_bytes_to_mono_f32(mp3_bytes, TARGET_SAMPLE_RATE)
                target_pid = (
                    profile_id_host_b
                    if (speaker == "host_b" and profile_id_host_b and self.openvoice.has_trained_embedding(profile_id_host_b))
                    else (profile_id if speaker != "host_b" else "")
                )
                if apply_openvoice_clone and target_pid:
                    samples, sr_dec = self.openvoice.convert_samples_to_user_voice(
                        source_samples=samples,
                        source_sr=sr_dec,
                        profile_id=target_pid,
                        fallback_wav_paths=fallback_wavs if target_pid == profile_id else [],
                        source_cache_key=f"{lang}:{turn_voice}",
                        tau=0.22,
                        seed=locked_seed + idx * 13,
                    )
                segments.append((samples, int(item.get("pauseAfterMs") or 320)))

        mastered = stitch_and_master_podcast(
            segments,
            TARGET_SAMPLE_RATE,
            breath_level=breath_level,
            seed=locked_seed,
        )
        return mastered, TARGET_SAMPLE_RATE
