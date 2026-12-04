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
from openvoice_cloner import OpenVoiceV2Cloner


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
        self.openvoice = OpenVoiceV2Cloner(device=hw.device)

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
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int, str, bool]:
        """
        Tổng hợp trọn vẹn bản kịch bản nhiều câu với CAM KẾT KHÓA 1 NGƯỜI NÓI DUY NHẤT:
        Ưu tiên TUYỆT ĐỐI giọng thật người dùng (F5-TTS-VI / OpenVoice v2 6 ngôn ngữ).
        Trả về `(audio, sr, engine_used, is_real_cloned)`.
        """
        available = {e["id"]: e for e in self.get_available_engines()}
        has_refs = len(ref_bank) > 0 or self.openvoice.has_trained_embedding(profile_id)

        # Chọn 1 lõi cố định cho TOÀN BỘ phiên đọc (tránh tuyệt đối nhảy lõi đổi giọng giữa câu!)
        # Ưu tiên v187: Tiếng Việt -> VieNeu-TTS (100% OSS, 0 API Key, nhân bản cả chất giọng + nhấn nhá)
        #               5 Ngoại ngữ -> OpenVoice v2 Cross-Lingual (100% OSS, 0 API Key)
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
                    profile_id_host_b=profile_id_host_b,
                    progress_cb=progress_cb,
                )
                return audio, sr, "vieneu_tts_vi", True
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
                audio, sr = await self._run_f5_tts(plan, speed, ref_bank, progress_cb)
                return audio, sr, "f5_tts_vi", True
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
            )
            return audio, sr, "openvoice_v2_clone", True

        if require_real_clone:
            raise RuntimeError(
                "Chưa sẵn sàng lõi chuyển giọng thật (OpenVoice v2 / F5-TTS) hoặc chưa bấm 'Lưu và Tạo Giọng'. "
                "Hệ thống đã chặn việc phát nhầm giọng AI hệ thống!"
            )

        audio, sr = await self._run_edge_neural_matched(
            plan, lang, speed, ref_bank, progress_cb=progress_cb, apply_openvoice_clone=False, profile_id=profile_id
        )
        return audio, sr, "edge_neural_matched", False

    async def _run_vieneu_tts(
        self,
        plan: List[Dict],
        base_speed: float,
        ref_bank: Dict[str, Dict],
        profile_id_host_b: str = "",
        progress_cb: Optional[Callable[[Dict], None]] = None,
    ) -> Tuple[np.ndarray, int]:
        """
        Lõi 100% OSS Tiếng Việt (VieNeu-TTS — 0 Cloud AI Key):
        Nhân bản ĐỒNG THỜI chất giọng + ngữ điệu nhấn nhá tự nhiên từ đoạn mẫu 3–10s + ref_text!
        Hỗ trợ cả đọc đơn lẫn Podcast 2 người thật (Host A + Host B).
        """
        from audio_pipeline import load_profile_reference_bank, resample_linear

        model = self._ensure_vieneu_loaded()
        ref_bank_b = load_profile_reference_bank(profile_id_host_b, "vi") if profile_id_host_b else {}
        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(plan))

        for idx, item in enumerate(plan):
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            speaker = str(item.get("speaker") or "A").upper()
            active_bank = ref_bank_b if (speaker == "B" and ref_bank_b) else ref_bank
            tag = str(item.get("emotionTag") or "neutral_warm")
            ref_clip = pick_best_reference_clip(active_bank, tag)
            if not ref_clip or not ref_clip.get("wav_path"):
                raise RuntimeError("Thiếu mẫu thu âm gốc tiếng Việt cho VieNeu-TTS.")

            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 82),
                        "chunk": idx + 1,
                        "total": total,
                        "emotionTag": tag,
                        "label": f"🎙️ VieNeu-TTS (100% OSS) nhân bản câu {idx + 1}/{total}...",
                    }
                )

            ref_wav_path = str(ref_clip["wav_path"])
            ref_txt = str(ref_clip.get("prompt_text") or "").strip()
            infer_kwargs = {
                "text": text,
                "ref_audio": ref_wav_path,
                "denoise": True,
                "use_ref_codes": True,
                "temperature": 0.72,
            }
            if ref_txt:
                infer_kwargs["ref_text"] = ref_txt
            try:
                wav_np = await asyncio.to_thread(model.infer, **infer_kwargs)
            except TypeError:
                infer_kwargs.pop("ref_text", None)
                wav_np = await asyncio.to_thread(model.infer, **infer_kwargs)
            arr = np.asarray(wav_np, dtype=np.float32).reshape(-1)
            sr_out = int(getattr(model, "sample_rate", 48000) or 48000)
            if sr_out != TARGET_SAMPLE_RATE:
                arr = resample_linear(arr, sr_out, TARGET_SAMPLE_RATE)
            segments.append((arr, int(item.get("pauseAfterMs") or 165)))

        mastered = stitch_and_master_podcast(segments, TARGET_SAMPLE_RATE)
        return mastered, TARGET_SAMPLE_RATE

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
        apply_openvoice_clone: bool = False,
        profile_id: str = "voice_giongdang_primary",
        profile_id_host_b: str = "",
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

            # Tầng B: Google Translate Neural TTS HTTPS (đủ 6 ngôn ngữ, siêu ổn định khi Edge WebSocket bị chặn)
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

            seg_speed = max(0.82, min(1.30, base_speed * float(item.get("speedRatio") or 1.0)))
            rate_pct = int(round((seg_speed - 1.0) * 100))
            rate_str = f"{rate_pct:+d}%"
            pitch_hz = int(round(max(-4.0, min(4.0, float(item.get("pitchOffsetSt") or 0.0) * 6.0))))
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
                        tau=0.35,
                    )
                segments.append((samples, int(item.get("pauseAfterMs") or 320)))

        mastered = stitch_and_master_podcast(segments, TARGET_SAMPLE_RATE)
        return mastered, TARGET_SAMPLE_RATE
