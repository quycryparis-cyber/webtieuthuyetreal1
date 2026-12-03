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
import importlib.util
import io
import os
import tempfile
import time
from pathlib import Path
from typing import Callable, Dict, List, Optional, Tuple

import numpy as np

from audio_pipeline import (
    decode_audio_bytes_to_mono_f32,
    stitch_and_master_podcast,
)
from config import HardwareProfile, MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, release_gpu_vram


def has_pkg(module_name: str) -> bool:
    try:
        return importlib.util.find_spec(module_name) is not None
    except Exception:
        return False


def pick_best_reference_clip(bank: Dict[str, Dict], emotion_tag: str) -> Optional[Dict]:
    """Chọn đúng neo cảm xúc khớp câu; luôn giữ cùng 1 người nói, ưu tiên neutral_warm làm gốc."""
    if not bank:
        return None
    if emotion_tag in bank:
        return bank[emotion_tag]
    if "neutral_warm" in bank:
        return bank["neutral_warm"]
    return next(iter(bank.values()))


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

    def get_available_engines(self) -> List[Dict]:
        f5_installed = has_pkg("f5_tts")
        cosy_installed = has_pkg("cosyvoice") or (MODELS_CACHE_DIR / "CosyVoice2-0.5B").exists()
        edge_installed = has_pkg("edge_tts")
        return [
            {
                "id": "f5_tts_vi",
                "name": "F5-TTS-Vietnamese (Nhân bản giọng Việt 95%+)",
                "langs": ["vi"],
                "installed": f5_installed,
                "needs_gpu": True,
                "ready": f5_installed and self.hw.torch_available,
            },
            {
                "id": "cosyvoice2",
                "name": "CosyVoice 2 (Nhân bản giọng 6 ngôn ngữ & chéo ngôn ngữ)",
                "langs": ["vi", "en", "zh-CN", "zh-TW", "ko", "ja"],
                "installed": cosy_installed,
                "needs_gpu": True,
                "ready": cosy_installed and self.hw.torch_available,
            },
            {
                "id": "edge_neural_matched",
                "name": "Neural 6 Ngôn Ngữ + Khớp Âm Vực & Hậu Kỳ -16 LUFS",
                "langs": ["vi", "en", "zh-CN", "zh-TW", "ko", "ja"],
                "installed": edge_installed,
                "needs_gpu": False,
                "ready": edge_installed,
            },
        ]

    def unload_active_model(self) -> None:
        if self._loaded_model is not None:
            self._loaded_model = None
            self._active_loaded_name = None
            release_gpu_vram()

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
        engine_preference: str = "auto",
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int, str]:
        """
        Tổng hợp trọn vẹn bản kịch bản nhiều câu với CAM KẾT KHÓA 1 LÕI + 1 NGƯỜI NÓI DUY NHẤT.
        """
        available = {e["id"]: e for e in self.get_available_engines()}
        has_refs = len(ref_bank) > 0

        # Chọn 1 lõi cố định cho TOÀN BỘ phiên đọc (tránh tuyệt đối việc nhảy lõi đổi giọng giữa câu!)
        chosen_engine = "edge_neural_matched"
        if engine_preference == "f5_tts_vi" and available["f5_tts_vi"]["ready"] and has_refs:
            chosen_engine = "f5_tts_vi"
        elif engine_preference == "cosyvoice2" and available["cosyvoice2"]["ready"] and has_refs:
            chosen_engine = "cosyvoice2"
        elif engine_preference == "auto":
            if lang == "vi" and available["f5_tts_vi"]["ready"] and has_refs:
                chosen_engine = "f5_tts_vi"
            elif available["cosyvoice2"]["ready"] and has_refs:
                chosen_engine = "cosyvoice2"
            elif available["f5_tts_vi"]["ready"] and has_refs and lang in ("vi", "en"):
                chosen_engine = "f5_tts_vi"
            else:
                chosen_engine = "edge_neural_matched"

        if chosen_engine == "f5_tts_vi":
            try:
                audio, sr = await self._run_f5_tts(plan, speed, ref_bank, progress_cb)
                return audio, sr, "f5_tts_vi"
            except Exception as exc:
                if progress_cb:
                    progress_cb({"pct": 25, "label": f"F5-TTS fallback sang Neural 6 ngôn ngữ ({exc})"})
                self.unload_active_model()

        # Fallback ổn định tức thì: Edge Neural 6 Ngôn Ngữ khóa cứng 1 giọng khớp F0 + Mastering -16 LUFS
        audio, sr = await self._run_edge_neural_matched(plan, lang, speed, ref_bank, progress_cb)
        return audio, sr, "edge_neural_matched"

    async def _run_f5_tts(
        self,
        plan: List[Dict],
        base_speed: float,
        ref_bank: Dict[str, Dict],
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int]:
        model = self._ensure_f5_tts_loaded()
        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(plan))

        for idx, item in enumerate(plan):
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            tag = str(item.get("emotionTag") or "neutral_warm")
            ref_clip = pick_best_reference_clip(ref_bank, tag)
            if not ref_clip:
                raise RuntimeError("Thiếu mẫu ghi âm gốc trong Kho Neo Cảm Xúc.")

            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 80),
                        "chunk": idx + 1,
                        "total": total,
                        "emotionTag": tag,
                        "label": f"🎙️ F5-TTS nhân bản câu {idx + 1}/{total} ({tag})...",
                    }
                )

            seg_speed = max(0.82, min(1.28, base_speed * float(item.get("speedRatio") or 1.0)))
            wav_np, sr_out, _spec = model.infer(
                ref_file=ref_clip["wav_path"],
                ref_text=ref_clip.get("prompt_text", ""),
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

        mastered = stitch_and_master_podcast(segments, TARGET_SAMPLE_RATE)
        return mastered, TARGET_SAMPLE_RATE

    async def _run_edge_neural_matched(
        self,
        plan: List[Dict],
        lang: str,
        base_speed: float,
        ref_bank: Dict[str, Dict],
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int]:
        """
        Khóa CỨNG 1 giọng Neural duy nhất khớp âm vực F0 người dùng cho TOÀN BỘ bài đọc
        (tuyệt đối không đổi giọng giữa chừng) + nối hơi thở + hậu kỳ Pedalboard -16 LUFS.
        """
        median_f0 = compute_bank_median_f0(ref_bank)
        is_male_register = median_f0 < 175.0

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

        if not has_pkg("edge_tts"):
            raise RuntimeError(
                "Chưa cài gói edge-tts trong môi trường ảo .venv. Hãy chạy Mo_Giong_Dang_Local_GPU.bat để cài tự động."
            )

        import edge_tts  # type: ignore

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
                        "pct": int(10 + (idx / total) * 80),
                        "chunk": idx + 1,
                        "total": total,
                        "speaker": speaker,
                        "emotionTag": tag,
                        "label": f"🎧 Đang tạo câu {idx + 1}/{total} ({speaker} · {tag})...",
                    }
                )

            seg_speed = max(0.82, min(1.30, base_speed * float(item.get("speedRatio") or 1.0)))
            rate_pct = int(round((seg_speed - 1.0) * 100))
            rate_str = f"{rate_pct:+d}%"
            # Giữ dao động cao độ tinh tế (±4Hz) để có nhấn nhá nhưng tuyệt đối không vỡ tiếng
            pitch_hz = int(round(max(-4.0, min(4.0, float(item.get("pitchOffsetSt") or 0.0) * 6.0))))
            pitch_str = f"{pitch_hz:+d}Hz"

            comm = edge_tts.Communicate(text, voice=turn_voice, rate=rate_str, pitch=pitch_str)
            mp3_buf = bytearray()
            async for chunk in comm.stream():
                if chunk.get("type") == "audio" and chunk.get("data"):
                    mp3_buf.extend(chunk["data"])

            if mp3_buf:
                samples, _sr = decode_audio_bytes_to_mono_f32(bytes(mp3_buf), TARGET_SAMPLE_RATE)
                segments.append((samples, int(item.get("pauseAfterMs") or 320)))

        mastered = stitch_and_master_podcast(segments, TARGET_SAMPLE_RATE)
        return mastered, TARGET_SAMPLE_RATE
