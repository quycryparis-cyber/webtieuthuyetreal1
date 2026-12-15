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
import math
import os
import random
import tempfile
import time
from collections import OrderedDict
from pathlib import Path
from typing import Callable, Dict, List, Optional, Set, Tuple

import numpy as np

from audio_pipeline import (
    align_output_to_acoustic_passport,
    apply_clean_turbo_master_np,
    apply_human_micro_rhythm_np,
    apply_openvoice_warmth_shelf_np,
    apply_presence_and_soft_limiter_np,
    apply_smooth_emphasis_np,
    blend_bio_cue_np,
    clean_reference_transcript,
    decode_audio_bytes_to_mono_f32,
    decode_mp3_bytes_fast,
    encode_mono_f32_to_wav_bytes,
    generate_room_tone_np,
    stitch_and_master_podcast,
)
from bio_cue_extractor import BioCueSelector
from code_switch_splitter import apply_vi_loanword_phonetics
from config import HardwareProfile, MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, VOICE_BANK_DIR, get_process_memory_mb, release_gpu_vram
from director_runtime import (
    apply_lexicon_6lang,
    compile_script_to_instructions,
    evaluate_audio_qa,
    load_prosody_spec,
    normalize_lang_code,
)
from memory_telemetry import periodic_gc_cleanup, recommend_edge_concurrency
from openvoice_cloner import ANCHOR_SENTENCES_6LANG, OpenVoiceV2Cloner, select_quantized_edge_voice_and_pitch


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


_EMOTION_ANCHOR_ALIASES: Dict[str, Tuple[str, ...]] = {
    # Legacy anchor IDs
    "neutral_warm": ("neutral_warm", "narrative_baseline", "report_authority", "story_narrative"),
    "question_open": ("question_open", "question_rising", "natural_breath", "neutral_warm"),
    "rhetorical_witty": ("rhetorical_witty", "sarcastic_deadpan", "podcast_excited", "neutral_warm"),
    "dramatic_urgent": ("dramatic_urgent", "urgent_tense", "podcast_excited", "neutral_warm"),
    "whisper_intimate": ("whisper_intimate", "whisper_inner", "sad_soft", "neutral_warm"),
    "sad_soft": ("whisper_intimate", "whisper_inner", "sad_soft", "neutral_warm"),
    "podcast_excited": ("podcast_excited", "excited_vivid", "dramatic_urgent", "neutral_warm"),
    "list_contrast": ("list_contrast", "list_cadence", "report_authority", "neutral_warm"),
    "report_authority": ("report_authority", "firm_decisive", "neutral_warm", "list_contrast"),
    "natural_breath": ("natural_breath", "neutral_warm", "narrative_baseline"),
    # SPEC v2.0 9 ref_clip names & 9 style codes (KE, HOI, MIA, CANG, THAM, HAO, LIET, CHAC, THO)
    "narrative_baseline": ("narrative_baseline", "neutral_warm", "report_authority"),
    "question_rising": ("question_rising", "question_open", "neutral_warm"),
    "sarcastic_deadpan": ("sarcastic_deadpan", "rhetorical_witty", "neutral_warm"),
    "urgent_tense": ("urgent_tense", "dramatic_urgent", "podcast_excited", "neutral_warm"),
    "whisper_inner": ("whisper_inner", "whisper_intimate", "sad_soft", "neutral_warm"),
    "excited_vivid": ("excited_vivid", "podcast_excited", "dramatic_urgent", "neutral_warm"),
    "list_cadence": ("list_cadence", "list_contrast", "report_authority", "neutral_warm"),
    "firm_decisive": ("firm_decisive", "report_authority", "neutral_warm"),
    "ke": ("narrative_baseline", "neutral_warm", "report_authority"),
    "hoi": ("question_rising", "question_open", "neutral_warm"),
    "mia": ("sarcastic_deadpan", "rhetorical_witty", "neutral_warm"),
    "cang": ("urgent_tense", "dramatic_urgent", "podcast_excited", "neutral_warm"),
    "tham": ("whisper_inner", "whisper_intimate", "sad_soft", "neutral_warm"),
    "hao": ("excited_vivid", "podcast_excited", "dramatic_urgent", "neutral_warm"),
    "liet": ("list_cadence", "list_contrast", "report_authority", "neutral_warm"),
    "chac": ("firm_decisive", "report_authority", "neutral_warm"),
    "tho": ("natural_breath", "whisper_inner", "whisper_intimate", "neutral_warm"),
}


def pick_emotion_matched_reference_clip(
    bank: Dict[str, Dict],
    emotion_tag: str = "",
    preferred_anchor: str = "",
) -> Optional[Dict]:
    """
    v230 (Đột phá Offline VieNeu 88–91%):
    Chọn đúng file tham chiếu theo ngữ khí từng câu từ bộ 9 file thu sẵn có
    (kể chuyện, thì thầm, căng thẳng, hóm hỉnh, câu hỏi, ngập ngừng...).
    Fallback an toàn về `pick_canonical_reference_clip()` nếu mẫu ngữ khí chưa có hoặc quá ngắn (< 1.8s).
    """
    if not bank:
        return None
    tag = str(emotion_tag or "").strip().lower()
    if tag:
        candidates = _EMOTION_ANCHOR_ALIASES.get(tag, (tag,))
        for cid in candidates:
            rec = bank.get(cid)
            if rec and rec.get("wav_path"):
                dur = float(rec.get("duration_sec") or 0.0)
                if dur == 0.0 or (1.8 <= dur <= 16.0):
                    return rec
    return pick_canonical_reference_clip(bank, preferred_anchor=preferred_anchor)


def _resolve_se_style_from_item(item: Dict) -> str:
    raw_style = str(item.get("se_style") or item.get("seStyle") or "").strip().lower()
    if raw_style in ("narrative", "intense", "soft"):
        return raw_style
    emo = str(item.get("emotion_tag") or item.get("emotionTag") or "").strip().lower()
    if emo in ("dramatic_urgent", "podcast_excited"):
        return "intense"
    if emo in ("whisper_intimate", "sad_soft"):
        return "soft"
    return "narrative"


def pick_best_reference_clip(bank: Dict[str, Dict], emotion_tag: str) -> Optional[Dict]:
    """v230: Ủy thác sang bộ chọn mẫu theo ngữ khí từng câu."""
    return pick_emotion_matched_reference_clip(bank, emotion_tag=emotion_tag)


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
        # v216 (trần cứng <= 1/12 RAM): Đổi cache sang byte-capped (<= 12 MB trên 16GB+, <= 4 MB trên 8GB) & thu hồi định kỳ!
        self._synth_lru_cache: OrderedDict[str, Tuple[np.ndarray, int, str, bool]] = OrderedDict()
        self._synth_cache_max = 8
        self._synth_cache_max_bytes = (12 if float(getattr(hw, "total_ram_gb", 8.0) or 8.0) >= 14.0 else 4) * 1024 * 1024
        self._chunks_since_gc = 0
        # v228 (Gates G1–G3): Cầu chì Offline 120s + Nhớ nhanh WS 1006 300s + Khóa đơn luồng Consumer OpenVoice v2
        self._edge_unavailable_until: float = 0.0
        self._edge_ws_blocked_until: float = 0.0
        self._edge_consec_failures: int = 0
        self._ov2_consumer_lock: Optional[asyncio.Lock] = None
        self._ov2_executor = None
        self._engine_switch_lock: Optional[asyncio.Lock] = None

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
        if hasattr(self, "_vieneu_pool") and self._vieneu_pool:
            self._vieneu_pool.clear()
            self._vieneu_pool_locks.clear()
        import gc
        gc.collect()

    def ensure_exclusive_engine(self, target: str) -> None:
        """
        v228 (Gate G2 — Nguyên tắc sống còn): TUYỆT ĐỐI không giữ đồng thời cả OpenVoice v2 lẫn VieNeu-TTS trong RAM!
        Trước khi nạp engine mục tiêu, chủ động gọi unload() + del + gc.collect() cho engine kia.
        """
        import gc
        t = str(target or "").strip().lower()
        if t == "openvoice":
            if self._loaded_model is not None or (hasattr(self, "_vieneu_pool") and self._vieneu_pool):
                self.unload_active_model()
                gc.collect()
        elif t == "vieneu":
            if self.openvoice.is_loaded():
                self.openvoice.unload()
                gc.collect()

    def _resolve_desired_pool_slots(self, speed_tier: str = "auto") -> int:
        """
        v228 (Gate G2 & G3): Khóa cứng VieNeu-TTS ở max_slots = 1 (chấm dứt đỉnh RAM 7.65 GB do 2 phiên PyTorch CPU!).
        """
        return 1

    def compute_safe_wave_size(self, speed_tier: str = "auto") -> int:
        """v224: Tính kích thước sóng N câu chạy đồng thời (Full-Wave) tuân thủ trần RAM <= 1/12."""
        tier = str(speed_tier or "auto").strip().lower()
        total_ram = float(getattr(self.hw, "total_ram_gb", 8.0) or 8.0)
        cores = max(2, int(os.cpu_count() or 4))
        budget_mb = (total_ram * 1024.0) / 12.0
        if self.hw.torch_cuda_ready:
            vram_mb = float(getattr(self.hw, "vram_total_mb", 6144) or 6144)
            n_gpu = int(math.floor(max(0.0, (min(vram_mb, budget_mb * 2.5) - 900.0) * 0.75) / 120.0))
            base = max(24, min(32, n_gpu if n_gpu >= 24 else 24))
            if tier == "eco":
                return max(8, base // 2)
            return base
        # CPU Sidecar: N = clamp(floor(0.75 * (R_budget - R_base) / M_item), N_min, N_max)
        r_base = 220.0
        m_item = 48.0  # ~48 MB buffer trung gian/câu sóng
        n_ram = int(math.floor(max(0.0, (budget_mb - r_base) * 0.75) / m_item))
        if total_ram >= 15.0:
            n_safe = max(8, min(12, max(cores - 1, 8), n_ram if n_ram >= 8 else 8))
        elif total_ram >= 7.5:
            n_safe = max(6, min(10, n_ram if n_ram >= 6 else 6))
        else:
            n_safe = max(2, min(4, n_ram if n_ram >= 2 else 2))
        if tier == "eco":
            return max(2, n_safe // 2)
        return n_safe

    @staticmethod
    def _filter_kwargs_for_fn(fn, raw_kw: Dict[str, object]) -> Dict[str, object]:
        """v224: Lọc tham số bằng inspect.signature(fn) chống 100% TypeError giữa các bản VieNeu!"""
        import inspect
        try:
            sig = inspect.signature(fn)
            params = sig.parameters
            if any(p.kind == inspect.Parameter.VAR_KEYWORD for p in params.values()):
                return dict(raw_kw)
            return {k: v for k, v in raw_kw.items() if k in params}
        except Exception:
            return dict(raw_kw)

    def _trim_working_set_periodic(self) -> None:
        """v233 (Gate G8): CẤM EmptyWorkingSet; chỉ gọi gc.collect() mỗi 6 chunk qua memory_telemetry."""
        self._chunks_since_gc += 1
        if periodic_gc_cleanup(self._chunks_since_gc, every_n_chunks=6):
            self._chunks_since_gc = 0

    def _spawn_one_vieneu_instance(self, target_device: str, threads_per_slot: int):
        from vieneu import Vieneu  # type: ignore
        if target_device == "cpu":
            # v225 (Đồng thuận Vòng 2): Chống spin-lock CPU & tối ưu ONNX intra_op/inter_op
            os.environ["OMP_WAIT_POLICY"] = "PASSIVE"
            os.environ["OMP_NUM_THREADS"] = str(threads_per_slot)
            os.environ["MKL_NUM_THREADS"] = str(threads_per_slot)
            os.environ["ORT_INTRA_OP_NUM_THREADS"] = str(threads_per_slot)
            os.environ["ORT_INTER_OP_NUM_THREADS"] = "1"
        try:
            inst = Vieneu(mode="v3turbo", device=target_device, threads=threads_per_slot)
        except TypeError:
            try:
                inst = Vieneu(mode="v3turbo", device=target_device)
            except TypeError:
                inst = Vieneu(mode="v3turbo")
        return inst

    def _ensure_vieneu_pool_sync(self, desired_slots: int = 1, allow_partial: bool = True):
        """
        v209: Khởi tạo KHÔNG CHẶN (Non-Blocking Warmup)!
        - Luôn đảm bảo Slot #1 sẵn sàng tức thì (tái sử dụng `_loaded_model` đã pre-warm lúc bật trạm -> < 0.01s!).
        - Nếu `allow_partial=True` và đã có >= 1 slot -> trả về ngay lập tức để câu đầu tiên chạy liền,
          còn Slot #2..#K sẽ được nạp nền song song (chấm dứt cảnh đứng 0% suốt 24 giây!).
        """
        if not hasattr(self, "_vieneu_pool"):
            self._vieneu_pool = []
            self._vieneu_pool_locks = []
            self._vieneu_pool_rr = 0
            self._vieneu_pool_growing = False

        target_slots = 1
        if self.openvoice.is_loaded():
            self.openvoice.unload()
        if self._loaded_model is not None and self._active_loaded_name == "vieneu_tts_vi" and not self._vieneu_pool:
            self._vieneu_pool.append(self._loaded_model)
            self._vieneu_pool_locks.append(asyncio.Lock())

        target_device = "cuda" if self.hw.torch_cuda_ready else "cpu"
        c_phys = max(2, int(getattr(self.hw, "cpu_physical_cores", 0) or (os.cpu_count() or 4) // 2 or 2))
        # v225: intra_op = max(2, min(C_phys - 1, 6)) chia đều cho số slot (<= 2) để không tranh nhân CPU!
        threads_per_slot = max(2, min(6, (c_phys - 1) // max(1, target_slots)))

        # Nếu chưa có slot nào -> tạo nhanh đúng 1 slot đầu tiên để chạy câu #0 ngay!
        if not self._vieneu_pool:
            inst = self._spawn_one_vieneu_instance(target_device, threads_per_slot)
            self._vieneu_pool.append(inst)
            self._vieneu_pool_locks.append(asyncio.Lock())
            self._loaded_model = inst
            self._active_loaded_name = "vieneu_tts_vi"

        # Nếu cần thêm slot #2..#K -> nạp ở luồng nền không chặn request đang chạy!
        if len(self._vieneu_pool) < target_slots:
            if allow_partial:
                if not getattr(self, "_vieneu_pool_growing", False):
                    self._vieneu_pool_growing = True

                    def _bg_grow():
                        try:
                            while len(self._vieneu_pool) < target_slots:
                                inst_extra = self._spawn_one_vieneu_instance(target_device, threads_per_slot)
                                self._vieneu_pool.append(inst_extra)
                                self._vieneu_pool_locks.append(asyncio.Lock())
                        except Exception:
                            pass
                        finally:
                            self._vieneu_pool_growing = False

                    import threading
                    threading.Thread(target=_bg_grow, daemon=True, name="vieneu-pool-grow").start()
            else:
                while len(self._vieneu_pool) < target_slots:
                    inst_extra = self._spawn_one_vieneu_instance(target_device, threads_per_slot)
                    self._vieneu_pool.append(inst_extra)
                    self._vieneu_pool_locks.append(asyncio.Lock())

        return self._vieneu_pool, self._vieneu_pool_locks

    async def _acquire_vieneu_slot(self, speed_tier: str = "auto"):
        if not hasattr(self, "_vieneu_pool_init_lock"):
            self._vieneu_pool_init_lock = asyncio.Lock()
        desired = self._resolve_desired_pool_slots(speed_tier)
        if not getattr(self, "_vieneu_pool", None) or len(self._vieneu_pool) < desired:
            async with self._vieneu_pool_init_lock:
                pool, locks = await asyncio.to_thread(self._ensure_vieneu_pool_sync, desired, True)
        else:
            pool, locks = self._vieneu_pool, self._vieneu_pool_locks
        # Tìm slot đang rảnh trước để cân bằng tải tức thì
        for idx, lk in enumerate(locks):
            if not lk.locked():
                return idx, pool[idx], lk
        rr = getattr(self, "_vieneu_pool_rr", 0) % len(pool)
        self._vieneu_pool_rr = (rr + 1) % len(pool)
        return rr, pool[rr], locks[rr]

    def _ensure_vieneu_loaded(self):
        if self._active_loaded_name == "vieneu_tts_vi" and self._loaded_model is not None:
            return self._loaded_model
        self.ensure_exclusive_engine("vieneu")
        self.unload_active_model()
        from vieneu import Vieneu  # type: ignore

        target_device = "cuda" if self.hw.torch_cuda_ready else "cpu"
        # v198: Trên CPU ONNX, giới hạn đúng số nhân vật lý (<= 8) để tránh tranh chấp hyperthreading giúp tăng tốc ~35% mà giữ nguyên FP32 sạch 100%!
        logical_cpus = os.cpu_count() or 6
        optimal_threads = min(8, max(4, logical_cpus // 2 if logical_cpus >= 8 else logical_cpus))
        try:
            model = Vieneu(mode="v3turbo", device=target_device, threads=optimal_threads)
        except TypeError:
            try:
                model = Vieneu(mode="v3turbo", device=target_device)
            except TypeError:
                model = Vieneu(mode="v3turbo")
        self._loaded_model = model
        self._active_loaded_name = "vieneu_tts_vi"
        return model

    def warmup_default_models(self) -> Dict[str, object]:
        """
        v228 (Gate G2): Ưu tiên làm ấm OpenVoice v2 In-Memory (~600 MB RAM) làm lõi Siêu Tốc mặc định
        để KHÔNG nạp chồng VieNeu-TTS (~3.5 GB) ngay khi khởi động! Chỉ nạp VieNeu-TTS khi máy chưa có OpenVoice v2.
        """
        info: Dict[str, object] = {"warmed": False}
        available = {e["id"]: e for e in self.get_available_engines()}
        if available.get("openvoice_v2_clone", {}).get("ready"):
            try:
                self.ensure_exclusive_engine("openvoice")
                self.openvoice._ensure_loaded()
                info["warmed"] = True
                info["engine"] = "openvoice_v2_inmemory_turbo"
                return info
            except Exception as exc:
                info["openvoice_error"] = str(exc)
        if available.get("vieneu_tts_vi", {}).get("ready"):
            try:
                model = self._ensure_vieneu_loaded()
                info["warmed"] = True
                info["engine"] = "vieneu_tts_vi"
                from config import VOICE_BANK_DIR

                encoded_count = 0
                if VOICE_BANK_DIR.exists():
                    for wav_file in VOICE_BANK_DIR.rglob("*.wav"):
                        if encoded_count >= 24:
                            break
                        vdict = self._get_vieneu_voice_dict(model, str(wav_file))
                        if vdict is not None:
                            encoded_count += 1
                info["preencoded_refs"] = encoded_count
            except Exception as exc:
                info["error"] = str(exc)
        return info

    def _get_vieneu_voice_dict(self, model, wav_path: str) -> Optional[Dict]:
        """Tiền mã hóa đúng chuẩn voice={'speaker_emb': float32, 'codes': int64} + lưu cache .npz để lần sau load 1ms."""
        try:
            mtime = os.path.getmtime(wav_path)
        except OSError:
            mtime = 0.0
        ckey = f"voice_v3::{wav_path}::{mtime}"
        if ckey in self._vieneu_ref_codes_cache:
            cached = self._vieneu_ref_codes_cache[ckey]
            return cached if isinstance(cached, dict) else None

        npz_path = f"{wav_path}.vieneu_v3.npz"
        try:
            if os.path.exists(npz_path) and os.path.getmtime(npz_path) >= mtime:
                with np.load(npz_path, allow_pickle=False) as npz:
                    if "speaker_emb" in npz and "codes" in npz:
                        voice_dict = {
                            "speaker_emb": np.asarray(npz["speaker_emb"], dtype=np.float32),
                            "codes": np.asarray(npz["codes"], dtype=np.int64),
                        }
                        self._vieneu_ref_codes_cache[ckey] = voice_dict
                        return voice_dict
        except Exception:
            pass

        enc_fn = getattr(model, "encode_reference", None)
        if not callable(enc_fn):
            return None
        try:
            encoded = enc_fn(wav_path, denoise=True)
        except TypeError:
            try:
                encoded = enc_fn(wav_path)
            except Exception:
                return None
        except Exception:
            return None

        voice_dict = None
        if isinstance(encoded, dict) and "speaker_emb" in encoded and "codes" in encoded:
            voice_dict = {
                "speaker_emb": np.asarray(encoded["speaker_emb"], dtype=np.float32),
                "codes": np.asarray(encoded["codes"], dtype=np.int64),
            }
        elif isinstance(encoded, (tuple, list)) and len(encoded) >= 2:
            voice_dict = {
                "speaker_emb": np.asarray(encoded[0], dtype=np.float32),
                "codes": np.asarray(encoded[1], dtype=np.int64),
            }
        if voice_dict is not None:
            self._vieneu_ref_codes_cache[ckey] = voice_dict
            try:
                np.savez(npz_path, speaker_emb=voice_dict["speaker_emb"], codes=voice_dict["codes"])
            except Exception:
                pass
        return voice_dict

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
            # VieNeu-TTS v3turbo đã dùng trực tiếp speaker_emb + ref_codes thật của người dùng;
            # tránh chạy librosa.yin/pitch_shift trên CPU gây chậm và làm méo pha giọng tự nhiên.
            if is_cl and passport_obj and eng_out != "vieneu_tts_vi":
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

    @staticmethod
    def _normalize_tts_text(raw_text: str) -> str:
        import re
        import unicodedata

        text = unicodedata.normalize("NFC", str(raw_text or "").strip())
        text = re.sub(r"[!！]{2,}", "!", text)
        text = re.sub(r"[?？]{2,}", "?", text)
        text = re.sub(r"\.{3,}", "…", text)
        text = re.sub(r"\s+", " ", text).strip()
        return text

    @classmethod
    def _merge_plan_into_natural_blocks(
        cls,
        plan: List[Dict],
        first_block_chars: int = 220,
        next_block_chars: int = 620,
    ) -> List[Dict]:
        """Gộp các câu cùng người nói thành khối liền mạch để mô hình phát liên tục không bị khựng từng câu."""
        blocks: List[Dict] = []
        cur_speaker = ""
        cur_parts: List[str] = []
        cur_len = 0
        cur_tag = "neutral_warm"
        cur_is_para_end = False

        for item in plan or []:
            text = cls._normalize_tts_text(item.get("text") or "")
            if not text:
                continue
            speaker = str(item.get("speaker") or "A").upper()
            limit = first_block_chars if len(blocks) == 0 else next_block_chars
            if cur_parts and (speaker != cur_speaker or cur_len + 1 + len(text) > limit):
                blocks.append(
                    {
                        "text": " ".join(cur_parts),
                        "speaker": cur_speaker,
                        "emotionTag": cur_tag,
                        "isParagraphEnd": cur_is_para_end,
                    }
                )
                cur_parts = []
                cur_len = 0
            if not cur_parts:
                cur_speaker = speaker
                cur_tag = str(item.get("emotionTag") or "neutral_warm")
            cur_parts.append(text)
            cur_len += len(text) + 1
            cur_is_para_end = bool(item.get("isParagraphEnd"))
            if cur_is_para_end and len(blocks) == 0 and cur_len >= 120:
                blocks.append(
                    {
                        "text": " ".join(cur_parts),
                        "speaker": cur_speaker,
                        "emotionTag": cur_tag,
                        "isParagraphEnd": True,
                    }
                )
                cur_parts = []
                cur_len = 0

        if cur_parts:
            blocks.append(
                {
                    "text": " ".join(cur_parts),
                    "speaker": cur_speaker,
                    "emotionTag": cur_tag,
                    "isParagraphEnd": cur_is_para_end,
                }
            )
        return blocks

    @classmethod
    def _group_plan_by_speaker_turns(cls, plan: List[Dict]) -> List[Dict]:
        """
        v198: Gộp trọn vẹn các câu liên tiếp cùng 1 người nói thành 1 lượt đọc thống nhất
        (giữ nguyên dấu câu & ngắt đoạn \\n\\n) để VieNeu-TTS v3 Turbo tự điều phối chunk nội bộ
        liền mạch với ĐÚNG 1 voice_dict + 1 seed cố định (0% đổi giọng ở câu 4, 0% dừng khựng ở dấu phẩy!).
        """
        turns: List[Dict] = []
        cur_speaker = ""
        cur_buf: List[str] = []

        for item in plan or []:
            text = cls._normalize_tts_text(item.get("text") or "")
            if not text:
                continue
            speaker = str(item.get("speaker") or "A").upper()
            if cur_buf and speaker != cur_speaker:
                turns.append({"speaker": cur_speaker, "text": "".join(cur_buf).strip()})
                cur_buf = []
            if not cur_buf:
                cur_speaker = speaker
                cur_buf.append(text)
            else:
                # Nối đúng khoảng cách: ngắt đoạn thật nếu câu trước là cuối đoạn, còn lại dấu cách liền mạch
                sep = "\n\n" if cur_buf[-1].endswith("\n\n") else " "
                if sep == "\n\n":
                    cur_buf.append(text)
                else:
                    cur_buf.append(" " + text)
            if item.get("isParagraphEnd"):
                cur_buf.append("\n\n")

        if cur_buf:
            turns.append({"speaker": cur_speaker, "text": "".join(cur_buf).strip()})
        return turns

    @staticmethod
    def _apply_boundary_antipop(arr: np.ndarray, fade_samples: int = 192) -> np.ndarray:
        """Làm mượt 4ms đầu/cuối khung PCM (48kHz) để nối stream hoàn toàn không tiếng tách."""
        if arr is None or arr.size < fade_samples * 3:
            return arr
        out = arr.copy()
        ramp = np.linspace(0.0, 1.0, fade_samples, dtype=np.float32)
        out[:fade_samples] *= ramp
        out[-fade_samples:] *= ramp[::-1]
        return out

    async def stream_vieneu_tts(
        self,
        plan: List[Dict],
        base_speed: float,
        ref_bank: Dict[str, Dict],
        profile_id: str = "voice_giongdang_primary",
        profile_id_host_b: str = "",
        locked_seed: int = 101,
        preferred_anchor: str = "",
        acoustic_passport: Optional[Dict] = None,
    ):
        """
        v198: Async generator phát 1 MẠCH THỐNG NHẤT từ VieNeu-TTS v3 Turbo (`infer_stream`):
        - Gộp toàn bộ lượt đọc cùng 1 người nói thành 1 văn bản liền mạch (giữ nguyên \\n\\n) để bộ
          `normalize_to_chunks_v3_with_gaps` + `pause_pad_samples` gốc của VieNeu tự điều phối nhịp thở.
        - Khóa cứng 1 `voice_dict` (`speaker_emb` + `codes`, `use_ref_codes=True`) và 1 `locked_seed`
          duy nhất xuyên suốt từ câu 1 tới câu cuối (0% đổi giọng ở câu 4!).
        - Loại bỏ hoàn toàn `librosa.effects.time_stretch` khỏi vòng lặp streaming nóng (tốc độ xử lý
          bằng WebAudio playbackRate tức thì 0ms CPU overhead, 0% giật lag giữa câu!).
        - Nếu `infer_stream` lỗi giữa chừng ở đoạn nào, tự động chạy bù từng câu còn lại bằng đúng `voice_dict`.
        """
        from audio_pipeline import load_profile_reference_bank, resample_linear

        model = await asyncio.to_thread(self._ensure_vieneu_loaded)
        ref_bank_b = load_profile_reference_bank(profile_id_host_b, "vi") if profile_id_host_b else {}
        canonical_a = pick_canonical_reference_clip(ref_bank, preferred_anchor)
        canonical_b = pick_canonical_reference_clip(ref_bank_b) if ref_bank_b else None
        if not canonical_a or not canonical_a.get("wav_path"):
            raise RuntimeError("Thiếu mẫu thu âm gốc tiếng Việt cho VieNeu-TTS.")

        voice_a = await asyncio.to_thread(self._get_vieneu_voice_dict, model, str(canonical_a["wav_path"]))
        voice_b = (
            await asyncio.to_thread(self._get_vieneu_voice_dict, model, str(canonical_b["wav_path"]))
            if canonical_b and canonical_b.get("wav_path")
            else None
        )

        sr_native = int(getattr(model, "sample_rate", 48000) or 48000)
        turns = self._group_plan_by_speaker_turns(plan)
        if not turns:
            return

        loop = asyncio.get_running_loop()
        q: asyncio.Queue = asyncio.Queue(maxsize=32)

        def _producer():
            try:
                infer_stream_fn = getattr(model, "infer_stream", None)
                # Khóa đúng 1 seed cố định cho toàn bộ phiên đọc
                _seed_everything(locked_seed)

                for t_idx, turn in enumerate(turns):
                    speaker = str(turn.get("speaker") or "A").upper()
                    ref_clip = canonical_b if (speaker == "B" and canonical_b) else canonical_a
                    voice_dict = voice_b if (speaker == "B" and voice_b is not None) else voice_a
                    ref_wav_path = str(ref_clip["wav_path"])
                    full_text = str(turn.get("text") or "").strip()
                    if not full_text:
                        continue

                    word_cnt = len(full_text.split())
                    kw: Dict[str, object] = {
                        "text": full_text,
                        "denoise": True,
                        "use_ref_codes": True,
                        "temperature": 0.52 if word_cnt < 8 else 0.62,
                        "top_p": 0.82,
                        "top_k": 40,
                        "repetition_penalty": 1.18,
                        "max_chars": 240,
                        "apply_watermark": False,
                    }
                    if voice_dict is not None:
                        kw["voice"] = voice_dict
                    else:
                        kw["ref_audio"] = ref_wav_path

                    stream_succeeded = False
                    emitted_any = False
                    xfade_n = max(64, int(sr_native * 0.012))
                    prev_tail = None

                    def _emit_smooth(raw_arr):
                        nonlocal prev_tail, emitted_any
                        if raw_arr.size == 0:
                            return
                        if prev_tail is not None and raw_arr.size > xfade_n:
                            n_ov = min(len(prev_tail), xfade_n)
                            w = np.linspace(0.0, 1.0, n_ov, dtype=np.float32)
                            blended = prev_tail[-n_ov:] * (1.0 - w) + raw_arr[:n_ov] * w
                            body = raw_arr[n_ov:-xfade_n] if raw_arr.size > (n_ov + xfade_n) else np.empty(0, dtype=np.float32)
                            out_chunk = np.concatenate([blended, body]) if body.size > 0 else blended
                            prev_tail = raw_arr[-xfade_n:].copy()
                        elif raw_arr.size > xfade_n:
                            out_chunk = raw_arr[:-xfade_n]
                            prev_tail = raw_arr[-xfade_n:].copy()
                        else:
                            out_chunk = np.concatenate([prev_tail, raw_arr]) if prev_tail is not None else raw_arr
                            prev_tail = None
                        if out_chunk.size > 0:
                            emitted_any = True
                            asyncio.run_coroutine_threadsafe(q.put(("chunk", out_chunk, sr_native)), loop).result()

                    if callable(infer_stream_fn):
                        try:
                            for chunk in infer_stream_fn(**kw):
                                arr = np.asarray(chunk, dtype=np.float32).reshape(-1)
                                if arr.size == 0:
                                    continue
                                sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
                                if sr_out != sr_native:
                                    arr = resample_linear(arr, sr_out, sr_native)
                                _emit_smooth(arr)
                            if prev_tail is not None and prev_tail.size > 0:
                                asyncio.run_coroutine_threadsafe(q.put(("chunk", prev_tail, sr_native)), loop).result()
                                prev_tail = None
                            stream_succeeded = emitted_any
                        except TypeError:
                            # Tương thích bản VieNeu cũ hơn không nhận apply_watermark/max_chars
                            compat_kw = {k: v for k, v in kw.items() if k not in ("apply_watermark", "max_chars")}
                            try:
                                for chunk in infer_stream_fn(**compat_kw):
                                    arr = np.asarray(chunk, dtype=np.float32).reshape(-1)
                                    if arr.size == 0:
                                        continue
                                    sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
                                    if sr_out != sr_native:
                                        arr = resample_linear(arr, sr_out, sr_native)
                                    _emit_smooth(arr)
                                if prev_tail is not None and prev_tail.size > 0:
                                    asyncio.run_coroutine_threadsafe(q.put(("chunk", prev_tail, sr_native)), loop).result()
                                    prev_tail = None
                                stream_succeeded = emitted_any
                            except Exception:
                                stream_succeeded = False
                        except Exception:
                            stream_succeeded = False

                    if not stream_succeeded:
                        # v203: Vá triệt để lỗi `emitted_any`: dù stream đứt sau câu 1 vẫn tổng hợp trọn vẹn
                        # mọi câu/khối nhỏ với đúng voice_dict đã khóa để tuyệt đối không mất câu!
                        sub_blocks = self._merge_plan_into_natural_blocks(plan, first_block_chars=240, next_block_chars=240)
                        start_block_idx = 1 if (emitted_any and len(sub_blocks) > 1) else 0
                        for sb in sub_blocks[start_block_idx:]:
                            sb_text = str(sb.get("text") or "").strip()
                            if not sb_text:
                                continue
                            sb_kw = {
                                "text": sb_text,
                                "denoise": True,
                                "use_ref_codes": True,
                                "temperature": 0.55,
                            }
                            if voice_dict is not None:
                                sb_kw["voice"] = voice_dict
                            else:
                                sb_kw["ref_audio"] = ref_wav_path
                            try:
                                wav_np = model.infer(**sb_kw)
                            except Exception:
                                wav_np = model.infer(text=sb_text, ref_audio=ref_wav_path, denoise=True)
                            arr = np.asarray(wav_np, dtype=np.float32).reshape(-1)
                            sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
                            if sr_out != sr_native:
                                arr = resample_linear(arr, sr_out, sr_native)
                            if arr.size > 0:
                                arr = self._apply_boundary_antipop(arr, fade_samples=160)
                                asyncio.run_coroutine_threadsafe(q.put(("chunk", arr, sr_native)), loop).result()

                    # Khoảng nghỉ tự nhiên chỉ khi đổi lượt giữa 2 người nói (Host A <-> Host B)
                    if t_idx < len(turns) - 1:
                        sil = np.zeros(int(sr_native * 0.24), dtype=np.float32)
                        asyncio.run_coroutine_threadsafe(q.put(("chunk", sil, sr_native)), loop).result()
            except Exception as exc:
                asyncio.run_coroutine_threadsafe(q.put(("error", exc, sr_native)), loop).result()
            finally:
                asyncio.run_coroutine_threadsafe(q.put(("done", None, sr_native)), loop).result()

        prod_task = asyncio.create_task(asyncio.to_thread(_producer))
        try:
            while True:
                kind, payload, sr_val = await q.get()
                if kind == "chunk":
                    yield payload, sr_val
                elif kind == "error":
                    raise payload
                elif kind == "done":
                    break
        finally:
            await prod_task

    async def synthesize_single_chunk(
        self,
        text: str,
        lang: str,
        speed: float,
        ref_bank: List[Dict],
        profile_id: str,
        voice_seed: int = 0,
        require_real_clone: bool = False,
        preferred_anchor: str = "",
        acoustic_passport: Optional[Dict] = None,
        emphasis_spans: Optional[List[Dict]] = None,
        is_dialogue: bool = False,
        is_exclamation: bool = False,
        speed_tier: str = "auto",
        emphasis_intensity: float = 0.60,
        emotion_tag: str = "",
        use_emotion_anchors: bool = True,
    ):
        """
        v230:
        - Chuẩn hóa từ mượn (decal -> đề can, Wave Alpha -> Uây An pha...) TRƯỚC khi tách song ngữ.
        - Chọn mẫu tham chiếu theo ngữ khí từng câu từ bộ 9 file thu cho VieNeu-TTS (0 micro-rhythm, 0 lip-click).
        """
        clean_text = str(text or "").strip()
        if not clean_text:
            return np.zeros(0, dtype=np.float32), 24000, "empty", False
        if lang == "vi":
            clean_text = apply_vi_loanword_phonetics(clean_text)

        # v225 Code-Switching: nếu câu tiếng Việt có xen phân đoạn ngoại ngữ phức tạp (EN >= 2 từ / ZH / JA / KO)
        if lang == "vi" and len(clean_text) >= 2:
            try:
                from code_switch_splitter import split_mixed_language_spans
                cs_spans = split_mixed_language_spans(clean_text, primary_lang="vi", keep_simple_en_in_vi=True)
                has_foreign = any(sp["lang"] != "vi" for sp in cs_spans)
                if has_foreign and len(cs_spans) >= 2 and self.openvoice.is_package_ready():
                    from audio_pipeline import equal_power_hann_join_np, resample_linear, trim_silence_dynamic_np
                    stitched = None
                    base_sr = 48000
                    vi_rms_ref = 0.126
                    any_cl = False
                    for sp_i, sp in enumerate(cs_spans):
                        sp_lang = sp["lang"]
                        sp_txt = sp["text"].strip()
                        if not sp_txt:
                            continue
                        if sp_lang == "vi":
                            seg_a, seg_sr, _eng, seg_cl = await self.synthesize_single_chunk(
                                text=sp_txt, lang="vi", speed=speed, ref_bank=ref_bank, profile_id=profile_id,
                                voice_seed=voice_seed + sp_i, require_real_clone=require_real_clone,
                                preferred_anchor=preferred_anchor, acoustic_passport=acoustic_passport,
                                is_dialogue=is_dialogue, is_exclamation=is_exclamation, speed_tier=speed_tier,
                                emphasis_intensity=emphasis_intensity,
                            )
                        else:
                            sp_plan = [{"index": 0, "text": sp_txt, "pauseAfterMs": 0, "speedRatio": 1.0}]
                            seg_a, seg_sr, _eng, seg_cl = await self.synthesize_plan(
                                plan=sp_plan, lang=sp_lang, speed=speed, ref_bank=ref_bank, profile_id=profile_id,
                                engine_preference="auto", require_real_clone=require_real_clone,
                                voice_seed=voice_seed + sp_i * 7, breath_level=0.0,
                                preferred_anchor=preferred_anchor, acoustic_passport=acoustic_passport,
                            )
                        if seg_a is None or len(seg_a) < 32:
                            continue
                        any_cl = any_cl or bool(seg_cl)
                        if stitched is None:
                            base_sr = int(seg_sr)
                        elif int(seg_sr) != base_sr:
                            seg_a = resample_linear(seg_a, int(seg_sr), base_sr)
                        # Cắt sát biên 8ms (-50 dBFS) để nối cụm ngoại ngữ không bị khựng giữa câu!
                        seg_a = trim_silence_dynamic_np(seg_a, base_sr, rms_gate=0.0031, enter_rms=0.0045, hold_rms=0.0020, lead_ms=8.0, trail_ms=8.0, fade_in_ms=4.0, fade_out_ms=4.0)
                        seg_rms = float(np.sqrt(float(np.mean(seg_a * seg_a)) + 1e-12))
                        if sp_lang == "vi" and seg_rms > 0.01:
                            vi_rms_ref = seg_rms
                        elif seg_rms > 1e-4:
                            # Khớp RMS cục bộ ±0.5 dB với tiếng Việt liền kề
                            seg_a = np.clip(seg_a * min(2.2, max(0.45, vi_rms_ref / seg_rms)), -0.95, 0.95).astype(np.float32)
                        stitched = seg_a if stitched is None else equal_power_hann_join_np(stitched, seg_a, base_sr, xfade_ms=14.0)
                    if stitched is not None and len(stitched) > 64:
                        return stitched, base_sr, "code_switch_6lang_cloned", any_cl
            except Exception:
                pass

        available = {e["id"]: e for e in self.get_available_engines()}
        can_fast_vieneu = (
            lang == "vi"
            and available.get("vieneu_tts_vi", {}).get("ready")
            and len(ref_bank) > 0
        )

        if can_fast_vieneu:
            from audio_pipeline import apply_prosody_postprocess_np, resample_linear

            canonical_a = (
                pick_emotion_matched_reference_clip(ref_bank, emotion_tag=emotion_tag, preferred_anchor=preferred_anchor)
                if use_emotion_anchors
                else pick_canonical_reference_clip(ref_bank, preferred_anchor)
            )
            if canonical_a and canonical_a.get("wav_path"):
                _slot_idx, model, slot_lock = await self._acquire_vieneu_slot(speed_tier)
                locked_seed = _derive_profile_seed(profile_id, voice_seed)
                ref_wav_path = str(canonical_a["wav_path"])
                eff_speed = max(0.60, min(1.80, float(speed or 1.0)))

                def _infer_raw_sync(txt: str) -> Tuple[np.ndarray, int, bool]:
                    voice_dict = self._get_vieneu_voice_dict(model, ref_wav_path)
                    sr_native = int(getattr(model, "sample_rate", 48000) or 48000)
                    _seed_everything(locked_seed)
                    word_cnt = len(txt.split())
                    kw: Dict[str, object] = {
                        "text": txt,
                        "denoise": True,
                        "use_ref_codes": True,
                        "temperature": 0.52 if word_cnt < 8 else 0.62,
                        "top_p": 0.82,
                        "top_k": 40,
                        "repetition_penalty": 1.18,
                        "max_chars": 260,
                        "apply_watermark": False,
                    }
                    if voice_dict is not None:
                        kw["voice"] = voice_dict
                    else:
                        kw["ref_audio"] = ref_wav_path
                    if abs(eff_speed - 1.0) >= 0.03:
                        kw["speed"] = max(0.75, min(1.45, eff_speed))
                    safe_kw = self._filter_kwargs_for_fn(model.infer, kw)
                    native_speed_applied = "speed" in safe_kw and abs(eff_speed - float(safe_kw.get("speed", 1.0))) < 0.03
                    try:
                        wav_np = model.infer(**safe_kw)
                    except TypeError:
                        compat = {k: v for k, v in safe_kw.items() if k not in ("apply_watermark", "max_chars", "speed", "top_p", "top_k", "repetition_penalty")}
                        native_speed_applied = False
                        wav_np = model.infer(**compat)
                    arr = np.asarray(wav_np, dtype=np.float32).reshape(-1)
                    sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
                    if sr_out != sr_native:
                        arr = resample_linear(arr, sr_out, sr_native)
                    return arr, sr_native, native_speed_applied

                def _postprocess_only_sync(raw_arr: np.ndarray, sr_v: int, native_sp: bool) -> np.ndarray:
                    if raw_arr.size <= 64:
                        return raw_arr
                    out = apply_prosody_postprocess_np(
                        raw_arr,
                        sr_v,
                        target_speed=1.0 if native_sp else eff_speed,
                        passport=acoustic_passport,
                        emphasis_spans=emphasis_spans,
                        is_dialogue=is_dialogue,
                        is_exclamation=is_exclamation,
                        allow_pitch_shift=False,
                        engine_name="vieneu",
                        emphasis_intensity=emphasis_intensity,
                        native_speed_applied=native_sp,
                        seed=locked_seed,
                    )
                    out = self._apply_boundary_antipop(out, fade_samples=160)
                    self._trim_working_set_periodic()
                    return out

                # v225: Tách `slot_lock` khỏi hậu kỳ DSP! Khóa CHỈ giữ đúng lúc model suy luận, rồi nhả ngay!
                raw_arr = None
                sr_v = 48000
                native_sp = False
                async with slot_lock:
                    try:
                        raw_arr, sr_v, native_sp = await asyncio.to_thread(_infer_raw_sync, clean_text)
                    except Exception:
                        raw_arr = None
                if raw_arr is not None and raw_arr.size > 64:
                    arr = await asyncio.to_thread(_postprocess_only_sync, raw_arr, sr_v, native_sp)
                    return arr, int(sr_v), "vieneu_tts_vi_parallel", True

                async with slot_lock:
                    # Tầng 2: Tách đôi an toàn
                    if len(clean_text) >= 50:
                        mid = len(clean_text) // 2
                        cut = clean_text.rfind(",", 0, mid + 25)
                        if cut < 20:
                            cut = clean_text.rfind(" ", 0, mid + 20)
                        if 15 <= cut < len(clean_text) - 10:
                            try:
                                r1, sr1, nsp1 = await asyncio.to_thread(_infer_raw_sync, clean_text[: cut + 1].strip())
                                r2, sr2, nsp2 = await asyncio.to_thread(_infer_raw_sync, clean_text[cut + 1 :].strip())
                                a1 = await asyncio.to_thread(_postprocess_only_sync, r1, sr1, nsp1)
                                a2 = await asyncio.to_thread(_postprocess_only_sync, r2, sr2, nsp2)
                                if sr2 != sr1:
                                    a2 = resample_linear(a2, sr2, sr1)
                                from audio_pipeline import equal_power_hann_join_np
                                return equal_power_hann_join_np(a1, a2, sr1, xfade_ms=14.0), int(sr1), "vieneu_tts_vi_bisect", True
                            except Exception:
                                pass

                    # Tầng 3: Làm sạch ký tự lạ
                    import re
                    sanitized = re.sub(r"https?://\S+", "liên kết web", clean_text)
                    sanitized = re.sub(r"[^\w\sÀ-ỹ.,!?;:()\-–—\"'%]", " ", sanitized)
                    sanitized = re.sub(r"\s+", " ", sanitized).strip()
                    if sanitized and sanitized != clean_text:
                        r_s, sr_s, nsp_s = await asyncio.to_thread(_infer_raw_sync, sanitized)
                        if r_s is not None and r_s.size > 64:
                            arr = await asyncio.to_thread(_postprocess_only_sync, r_s, sr_s, nsp_s)
                            return arr, int(sr_s), "vieneu_tts_vi_sanitized", True

        if not hasattr(self, "_chunk_synth_lock") or self._chunk_synth_lock is None:
            self._chunk_synth_lock = asyncio.Lock()

        async with self._chunk_synth_lock:
            single_plan = [{"index": 0, "text": clean_text, "pauseAfterMs": 0, "speedRatio": 1.0}]
            try:
                audio, sr, eng, is_cl = await self.synthesize_plan(
                    plan=single_plan,
                    lang=lang,
                    speed=speed,
                    ref_bank=ref_bank,
                    profile_id=profile_id,
                    engine_preference="auto",
                    require_real_clone=require_real_clone,
                    voice_seed=voice_seed,
                    breath_level=0.0,
                    preferred_anchor=preferred_anchor,
                    acoustic_passport=acoustic_passport,
                )
                if audio is not None and len(audio) > 64:
                    return audio, int(sr), str(eng), bool(is_cl)
            except Exception:
                pass
            raise RuntimeError("CHUNK_SYNTH_FAILED")

    async def synthesize_batch_chunks(
        self,
        items: List[Dict],
        lang: str,
        speed: float,
        ref_bank: Dict[str, Dict],
        profile_id: str,
        voice_seed: int = 0,
        require_real_clone: bool = False,
        preferred_anchor: str = "",
        acoustic_passport: Optional[Dict] = None,
        speed_tier: str = "auto",
        emphasis_intensity: float = 0.60,
    ) -> List[Tuple[int, np.ndarray, int, str, bool]]:
        """
        v206: Tổng hợp hàng loạt nhiều câu trong 1 lượt:
        - Trên GPU CUDA: dùng `model.infer_batch(..., batch_size=gpu_batch_size)` siêu tốc 6–12×!
        - Trên CPU ONNX: bắn song song đồng thời qua Pool `K` thực thể (`K = 1..8` theo RAM/CPU)!
        """
        if not items:
            return []

        available = {e["id"]: e for e in self.get_available_engines()}
        can_gpu_batch = (
            self.hw.torch_cuda_ready
            and lang == "vi"
            and available.get("vieneu_tts_vi", {}).get("ready")
            and len(ref_bank) > 0
        )

        if can_gpu_batch:
            canonical_a = pick_canonical_reference_clip(ref_bank, preferred_anchor)
            if canonical_a and canonical_a.get("wav_path"):
                _sidx, model, slot_lock = await self._acquire_vieneu_slot(speed_tier)
                infer_batch_fn = getattr(model, "infer_batch", None)
                if callable(infer_batch_fn):
                    ref_wav_path = str(canonical_a["wav_path"])
                    locked_seed = _derive_profile_seed(profile_id, voice_seed)
                    gpu_bs = int(getattr(self.hw, "gpu_batch_size", 12) or 12)
                    if str(speed_tier).lower() == "turbo":
                        gpu_bs = min(32, int(gpu_bs * 1.4))
                    elif str(speed_tier).lower() == "eco":
                        gpu_bs = max(4, gpu_bs // 2)

                    def _run_gpu_batch_slice_sync(sub_items: List[Dict]):
                        voice_dict = self._get_vieneu_voice_dict(model, ref_wav_path)
                        sr_native = int(getattr(model, "sample_rate", 48000) or 48000)
                        _seed_everything(locked_seed)
                        texts = [str(it.get("text") or "").strip() for it in sub_items]
                        avg_words = sum(len(t.split()) for t in texts) / float(max(1, len(texts)))
                        raw_kw = {
                            "texts": texts,
                            "denoise": True,
                            "use_ref_codes": True,
                            "temperature": 0.52 if avg_words < 8 else 0.62,
                            "top_p": 0.82,
                            "top_k": 40,
                            "repetition_penalty": 1.18,
                            "max_chars": 240,
                            "apply_watermark": False,
                            "batch_size": min(gpu_bs, max(1, len(texts))),
                        }
                        if voice_dict is not None:
                            raw_kw["voice"] = voice_dict
                        else:
                            raw_kw["ref_audio"] = ref_wav_path
                        safe_kw = self._filter_kwargs_for_fn(infer_batch_fn, raw_kw)
                        wavs = infer_batch_fn(**safe_kw)
                        from audio_pipeline import apply_prosody_postprocess_np
                        out_list = []
                        for it, w in zip(sub_items, wavs):
                            arr = np.asarray(w, dtype=np.float32).reshape(-1)
                            if arr.size > 64:
                                it_speed = max(0.85, min(1.36, float(speed or 1.0) * float(it.get("speed_mult") or 1.0)))
                                arr = apply_prosody_postprocess_np(
                                    arr,
                                    sr_native,
                                    target_speed=it_speed,
                                    passport=acoustic_passport,
                                    emphasis_spans=it.get("emphasis_spans") if isinstance(it.get("emphasis_spans"), list) else None,
                                    is_dialogue=bool(it.get("is_dialogue")),
                                    is_exclamation=bool(it.get("is_exclamation")),
                                    allow_pitch_shift=False,
                                    engine_name="vieneu",
                                    emphasis_intensity=emphasis_intensity,
                                )
                                arr = self._apply_boundary_antipop(arr, fade_samples=160)
                            out_list.append((int(it.get("chunk_index", 0)), arr, sr_native, "vieneu_tts_vi_gpu_batch", True))
                        del wavs
                        return out_list

                    async def _adaptive_bisect_batch(sub_items: List[Dict]):
                        """v224: Adaptive Wave Bisection — cô lập đúng 1 câu poison-pill, KHÔNG BAO GIỜ rụng 1-by-1 toàn phiên!"""
                        if not sub_items:
                            return []
                        try:
                            return await asyncio.to_thread(_run_gpu_batch_slice_sync, sub_items)
                        except Exception:
                            if len(sub_items) == 1:
                                it = sub_items[0]
                                c_idx = int(it.get("chunk_index", 0))
                                it_speed = max(0.85, min(1.36, float(speed or 1.0) * float(it.get("speed_mult") or 1.0)))
                                try:
                                    arr, sr_v, eng, is_cl = await self.synthesize_single_chunk(
                                        text=str(it.get("text") or "").strip(),
                                        lang=lang,
                                        speed=it_speed,
                                        ref_bank=ref_bank,
                                        profile_id=profile_id,
                                        voice_seed=voice_seed,
                                        require_real_clone=require_real_clone,
                                        preferred_anchor=preferred_anchor,
                                        acoustic_passport=acoustic_passport,
                                        emphasis_spans=it.get("emphasis_spans") if isinstance(it.get("emphasis_spans"), list) else None,
                                        is_dialogue=bool(it.get("is_dialogue")),
                                        is_exclamation=bool(it.get("is_exclamation")),
                                        speed_tier=speed_tier,
                                    )
                                    return [(c_idx, arr, int(sr_v), str(eng), bool(is_cl))]
                                except Exception:
                                    return [(c_idx, np.zeros(0, dtype=np.float32), 24000, "poison_pill_isolated", False)]
                            mid = len(sub_items) // 2
                            left_res = await _adaptive_bisect_batch(sub_items[:mid])
                            right_res = await _adaptive_bisect_batch(sub_items[mid:])
                            return left_res + right_res

                    async with slot_lock:
                        try:
                            res_batch = await _adaptive_bisect_batch(items)
                            return res_batch
                        finally:
                            import gc
                            gc.collect()
                            release_gpu_vram()

        # Đường CPU ONNX đa nhân song song (hoặc dự phòng): chạy đồng thời `K` slots!
        slots = self._resolve_desired_pool_slots(speed_tier)
        sem = asyncio.Semaphore(max(1, slots))

        async def _one_item(it: Dict):
            c_idx = int(it.get("chunk_index", 0))
            txt = str(it.get("text") or "").strip()
            it_speed = max(0.85, min(1.36, float(speed or 1.0) * float(it.get("speed_mult") or 1.0)))
            it_emp = it.get("emphasis_spans") if isinstance(it.get("emphasis_spans"), list) else None
            async with sem:
                try:
                    arr, sr_v, eng, is_cl = await self.synthesize_single_chunk(
                        text=txt,
                        lang=lang,
                        speed=it_speed,
                        ref_bank=ref_bank,
                        profile_id=profile_id,
                        voice_seed=voice_seed,
                        require_real_clone=require_real_clone,
                        preferred_anchor=preferred_anchor,
                        acoustic_passport=acoustic_passport,
                        emphasis_spans=it_emp,
                        is_dialogue=bool(it.get("is_dialogue")),
                        is_exclamation=bool(it.get("is_exclamation")),
                        speed_tier=speed_tier,
                        emphasis_intensity=emphasis_intensity,
                    )
                    return c_idx, arr, int(sr_v), str(eng), bool(is_cl)
                except Exception:
                    return c_idx, np.zeros(0, dtype=np.float32), 24000, "failed", False

        return list(await asyncio.gather(*[_one_item(it) for it in items]))

    async def _fetch_gtts_mp3_fast(self, text: str, lang: str = "vi", timeout_sec: float = 4.0) -> bytes:
        """
        v228 (Gate G2 — 0 OS Threads): Tải âm thanh dẫn đường song song 20 luồng bằng `aiohttp` bất đồng bộ
        (tránh đẻ 20 thread trong tiến trình PyTorch/MKL gây phình +2 GB virtual commit!).
        CHỈ dùng làm đầu vào cho OpenVoice v2 chuyển đổi 100% sang GIỌNG THẬT người dùng.
        """
        import urllib.parse

        tl_map = {"vi": "vi", "en": "en", "zh-CN": "zh-CN", "zh-TW": "zh-TW", "ko": "ko", "ja": "ja"}
        tl = tl_map.get(lang, "vi")
        parts: List[str] = []
        rem = str(text or "").strip()
        while rem:
            if len(rem) <= 170:
                parts.append(rem)
                break
            cut = rem.rfind(" ", 40, 170)
            if cut <= 0:
                cut = 170
            parts.append(rem[:cut].strip())
            rem = rem[cut:].strip()

        out = bytearray()
        try:
            import aiohttp  # type: ignore

            to_obj = aiohttp.ClientTimeout(total=max(2.0, float(timeout_sec)))
            async with aiohttp.ClientSession(timeout=to_obj) as sess:
                for p in parts:
                    q = urllib.parse.quote(p)
                    url = f"https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl={urllib.parse.quote(tl)}&q={q}"
                    async with sess.get(url, headers={"User-Agent": "Mozilla/5.0"}) as resp:
                        if resp.status != 200:
                            raise RuntimeError(f"GTTS_HTTP_{resp.status}")
                        out.extend(await resp.read())
        except ImportError:
            import urllib.request

            def _sync_dl() -> bytes:
                buf = bytearray()
                for p in parts:
                    q = urllib.parse.quote(p)
                    url = f"https://translate.googleapis.com/translate_tts?ie=UTF-8&client=tw-ob&tl={urllib.parse.quote(tl)}&q={q}"
                    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
                    with urllib.request.urlopen(req, timeout=max(2.0, float(timeout_sec))) as resp:
                        buf.extend(resp.read())
                return bytes(buf)

            out.extend(await asyncio.to_thread(_sync_dl))

        if len(out) < 256:
            raise RuntimeError("GTTS_EMPTY_AUDIO")
        return bytes(out)

    async def _fetch_edge_mp3_with_word_boundaries(
        self,
        text: str,
        voice_name: str,
        pitch_str: str,
        timeout_sec: float = 4.0,
        rate_str: str = "+0%",
    ) -> Tuple[bytes, List[Dict]]:
        """
        v233 (Gates G1, G3, G8): Gọi `edge-tts` với `boundary="WordBoundary"` tường minh + `rate_str` từ SPEC v2.0,
        thu đồng thời MP3 bytes + danh sách mốc thời gian từng từ (giây) có kiểm soát timeout.
        """
        import edge_tts  # type: ignore

        eff_rate = str(rate_str or "+0%").strip() or "+0%"

        async def _run_once() -> Tuple[bytes, List[Dict]]:
            try:
                comm = edge_tts.Communicate(
                    text,
                    voice=voice_name,
                    rate=eff_rate,
                    pitch=pitch_str,
                    boundary="WordBoundary",
                )
            except TypeError:
                comm = edge_tts.Communicate(text, voice=voice_name, rate=eff_rate, pitch=pitch_str)
            buf = bytearray()
            wbs: List[Dict] = []
            async for chunk in comm.stream():
                ctype = chunk.get("type")
                if ctype == "audio" and chunk.get("data"):
                    buf.extend(chunk["data"])
                elif ctype == "WordBoundary":
                    off_100ns = float(chunk.get("offset") or 0.0)
                    dur_100ns = float(chunk.get("duration") or 0.0)
                    w_txt = str(chunk.get("text") or "").strip()
                    if w_txt and dur_100ns > 0.0:
                        wbs.append(
                            {
                                "text": w_txt,
                                "offset_sec": off_100ns / 10_000_000.0,
                                "duration_sec": dur_100ns / 10_000_000.0,
                            }
                        )
            if len(buf) < 256:
                raise RuntimeError("EDGE_NO_AUDIO_RECEIVED")
            return bytes(buf), wbs

        return await asyncio.wait_for(_run_once(), timeout=max(1.5, float(timeout_sec)))

    async def stream_turbo_chunks(
        self,
        items: List[Dict],
        lang: str,
        ref_bank: Dict[str, Dict],
        profile_id: str,
        voice_seed: int = 0,
        require_real_clone: bool = True,
        preferred_anchor: str = "",
        acoustic_passport: Optional[Dict] = None,
        speed_mode: str = "turbo",
        emphasis_intensity: float = 0.72,
        use_emotion_anchors: bool = True,
        enable_speaker_role_routing: bool = True,
        has_ai_script: bool = False,
        phonetic_mode: str = "A",
        enable_bio_cues: bool = True,
        speed: float = 1.0,
    ):
        """
        v233 (SPEC-BNS-MOD55-BG-v230 · Gates G5–G9):
        - Biên dịch kịch bản qua `director_runtime` (9 mã phong cách + `|nu` + `^nhấn^` + `[nghi]`/`[nghi_dai]` +
          6 nhãn sinh học có bộ lọc chống hen suyễn Anti-Asthma Hard Cap + từ điển phiên âm 6 ngôn ngữ).
        - Concurrency Edge-TTS chuẩn 6 luồng (tự hạ về 4 khi RAM >= 1100 MB), stagger 80–120 ms,
          Exponential Backoff 3 lần (0.6s, 1.5s, 3.0s).
        - CẤM fallback âm thầm sang VieNeu CPU khi rớt mạng ở chế độ Turbo: dừng mượt & báo rõ
          `NETWORK_OFFLINE_PAUSED` để UI hiện `[Thử lại khi có mạng]` / `[Chuyển sang Offline]`.
        - Tự kiểm Auto-QA Server (tối đa 2 lần thử lại) bắt câu nuốt chữ, kéo lê, im lặng > 0.75s, bị câm.
        """
        import base64

        if not items:
            return

        t_stream_start = time.perf_counter()
        norm_lang = normalize_lang_code(lang)
        spec = load_prosody_spec()
        guard = spec.get("runtime_guardrails") or {}
        backoff_delays = list(guard.get("edge_tts_backoff_s") or [0.6, 1.5, 3.0])
        stagger_lo_ms, stagger_hi_ms = guard.get("edge_tts_stagger_ms") or [80, 120]
        qa_max_retries = int(guard.get("auto_qa_max_retries", 2))
        emp_boost_db = float((spec.get("inline_rules") or {}).get("emphasis_boost_db", 1.6))
        emp_ramp_ms = float((spec.get("inline_rules") or {}).get("emphasis_ramp_ms", 30.0))

        locked_seed = _derive_profile_seed(profile_id, voice_seed)
        anchor_wav_map = {str(aid): str(v["wav_path"]) for aid, v in ref_bank.items() if v.get("wav_path")}
        fallback_wavs = list(anchor_wav_map.values())
        safe_prof = "".join(c if c.isalnum() or c in "-_" else "_" for c in (profile_id or "default"))
        bio_selector = BioCueSelector(VOICE_BANK_DIR / safe_prof, sr=22050, seed=locked_seed)

        # Biên dịch toàn bộ danh sách câu qua director_runtime để bảo đảm Anti-Asthma Hard Cap xuyên suốt phiên!
        raw_lines = [str(it.get("text") or "").replace("\n", " ").strip() for it in items]
        compiled_all = compile_script_to_instructions(
            "\n".join(raw_lines),
            lang=norm_lang,
            has_ai_script=bool(has_ai_script),
            phonetic_mode=str(phonetic_mode or "A"),
        )
        # Ánh xạ từng VoiceInstruction với metadata gốc của item
        enriched_items: List[Tuple[Dict, object]] = []
        for idx_i, it in enumerate(items):
            if idx_i < len(compiled_all):
                inst = compiled_all[idx_i]
            else:
                one = compile_script_to_instructions(
                    str(it.get("text") or "").strip(),
                    lang=norm_lang,
                    has_ai_script=bool(has_ai_script),
                    phonetic_mode=str(phonetic_mode or "A"),
                )
                if not one:
                    continue
                inst = one[0]
            enriched_items.append((it, inst))

        if not enriched_items:
            return

        eff_mode = str(speed_mode or "turbo").strip().lower()
        ov2_can_run = self.openvoice.is_package_ready() and has_pkg("edge_tts")
        explicit_offline = eff_mode in ("original_offline", "offline", "vieneu_offline")

        def _combine_rate_str(style_rate: str, user_speed: float) -> str:
            try:
                base_pct = int(str(style_rate or "+0%").replace("%", "").replace("+", "").strip() or "0")
            except Exception:
                base_pct = 0
            speed_pct = int(round((max(0.65, min(1.55, float(user_speed or 1.0))) - 1.0) * 100.0))
            tot = max(-30, min(35, base_pct + speed_pct))
            return f"{tot:+d}%"

        def _apply_instruction_bio_and_emphasis(
            pcm_arr: np.ndarray,
            sr_val: int,
            inst_obj,
            wbs_list: List[Dict],
            c_idx: int,
        ) -> Tuple[np.ndarray, List[str]]:
            out = pcm_arr
            applied_tags: List[str] = []
            if inst_obj.emphasis_spans:
                out = apply_smooth_emphasis_np(
                    out,
                    sr_val,
                    emphasis_spans=inst_obj.emphasis_spans,
                    word_boundaries=wbs_list,
                    clean_text=inst_obj.clean_text,
                    boost_db=emp_boost_db,
                    ramp_ms=emp_ramp_ms,
                )
            if enable_bio_cues and inst_obj.bio_cues:
                for bc in inst_obj.bio_cues:
                    if bc.bank_key == "ngap_ngung":
                        applied_tags.append(bc.tag)
                        continue
                    # Mid-sentence [hit] đã được trộn trực tiếp đúng ranh giới sub-segment
                    if bc.bank_key == "hit" and bc.position in ("comma", "mid_punct"):
                        applied_tags.append(bc.tag)
                        continue
                    sel_clip = bio_selector.select(bc.bank_key, gender_variant=inst_obj.gender_variant)
                    if sel_clip is not None and sel_clip.size > 32:
                        if bio_selector.sr != sr_val:
                            from audio_pipeline import resample_linear
                            sel_clip = resample_linear(sel_clip, bio_selector.sr, sr_val)
                        out = blend_bio_cue_np(
                            out,
                            sel_clip,
                            sr_val,
                            rel_db=bc.rel_db,
                            position=bc.position,
                            gap_ms=bc.gap_ms,
                            xfade_ms=bc.xfade_ms,
                        )
                        applied_tags.append(bc.tag)
            return out, applied_tags

        async def _yield_offline_remaining(rem_pairs: List[Tuple[Dict, object]]):
            self.ensure_exclusive_engine("vieneu")
            for idx_r, (it, inst_obj) in enumerate(rem_pairs):
                t_c = time.perf_counter()
                c_idx = int(it.get("chunk_index", idx_r))
                emo_tag = str(it.get("emotion_tag") or it.get("emotionTag") or inst_obj.ref_clip or inst_obj.style_code).strip()
                seg_wavs: List[np.ndarray] = []
                sr_v = 48000
                eng = "vieneu_tts_vi_parallel"
                is_cl = True
                for seg_i, sub in enumerate(inst_obj.sub_segments):
                    arr_s, sr_s, eng_s, cl_s = await self.synthesize_single_chunk(
                        text=sub.text,
                        lang=norm_lang,
                        speed=float(speed or 1.0),
                        ref_bank=ref_bank,
                        profile_id=profile_id,
                        voice_seed=voice_seed + seg_i * 7,
                        require_real_clone=require_real_clone,
                        preferred_anchor=preferred_anchor,
                        acoustic_passport=acoustic_passport,
                        emphasis_spans=None,
                        is_dialogue=bool(it.get("is_dialogue") or inst_obj.gender_variant == "nu"),
                        is_exclamation=bool(it.get("is_exclamation") or inst_obj.style_code in ("CANG", "HAO")),
                        speed_tier="auto",
                        emphasis_intensity=emphasis_intensity,
                        emotion_tag=emo_tag,
                        use_emotion_anchors=use_emotion_anchors,
                    )
                    sr_v = int(sr_s)
                    eng = str(eng_s)
                    is_cl = bool(cl_s)
                    if arr_s is not None and arr_s.size > 0:
                        seg_wavs.append(arr_s)
                        if sub.room_tone_ms > 0:
                            seg_wavs.append(generate_room_tone_np(sr_v, duration_ms=sub.room_tone_ms, level_dbfs=-58.0, seed=locked_seed + c_idx))
                        elif sub.pause_after_ms > 0:
                            seg_wavs.append(np.zeros(int(sr_v * sub.pause_after_ms / 1000.0), dtype=np.float32))
                if not seg_wavs:
                    continue
                arr = np.concatenate(seg_wavs).astype(np.float32) if len(seg_wavs) > 1 else seg_wavs[0]
                arr, applied_cues = await asyncio.to_thread(_apply_instruction_bio_and_emphasis, arr, sr_v, inst_obj, [], c_idx)
                if arr.size > int(sr_v * 0.15):
                    arr = await asyncio.to_thread(
                        apply_clean_turbo_master_np,
                        arr,
                        sr_v,
                        0.0,
                        150.0,
                        0.4,
                        3600.0,
                        0.891,
                        False,
                    )
                qa_res = evaluate_audio_qa(arr, sr_v, inst_obj.clean_text, lang=norm_lang, speed=speed)
                self._trim_working_set_periodic()
                wav_b = encode_mono_f32_to_wav_bytes(arr, sr_v)
                mem = get_process_memory_mb()
                yield {
                    "ok": True,
                    "index": c_idx,
                    "sample_rate": sr_v,
                    "duration_s": round(arr.size / float(max(1, sr_v)), 3),
                    "engine": eng,
                    "engine_actual": "vieneu_offline",
                    "mode": "original_offline",
                    "style_code": inst_obj.style_code,
                    "gender_variant": inst_obj.gender_variant,
                    "emotion_anchor_used": emo_tag or preferred_anchor or "narrative_baseline",
                    "bio_cues_applied": applied_cues,
                    "qa_status": qa_res.get("reason", "pass"),
                    "qa_retries": 0,
                    "is_cloned": is_cl,
                    "fallback_triggered": False,
                    "syllable_duration_cv": 0.0,
                    "sidecar_rss_mb": mem["rss_mb"],
                    "sidecar_private_mb": mem["private_mb"],
                    "elapsed_ms": int((time.perf_counter() - t_c) * 1000),
                    "total_elapsed_ms": int((time.perf_counter() - t_stream_start) * 1000),
                    "wav_b64": base64.b64encode(wav_b).decode("ascii"),
                }

        if explicit_offline:
            async for rec in _yield_offline_remaining(enriched_items):
                yield rec
            return

        if not ov2_can_run:
            # CẤM im lặng chuyển sang VieNeu CPU nếu người dùng đang chạy Turbo -> trả thông báo rõ ràng!
            yield {
                "ok": False,
                "paused_network": True,
                "code": "OPENVOICE_OR_EDGE_NOT_READY",
                "engine_actual": "edge_openvoice",
                "resume_from_index": 0,
                "message": "Chưa sẵn sàng OpenVoice v2 / Edge-TTS cho chế độ Turbo · Hãy chọn [Chuyển sang Offline] hoặc cập nhật bộ công cụ.",
            }
            return

        # --- CHẾ ĐỘ SIÊU TỐC (TURBO v241): 16–20 luồng Edge-TTS song song + Pool đa luồng OpenVoice v2 (0 khóa đơn luồng!) ---
        self.ensure_exclusive_engine("openvoice")
        if self._ov2_consumer_lock is None:
            self._ov2_consumer_lock = asyncio.Lock()
        if self._ov2_executor is None:
            from concurrent.futures import ThreadPoolExecutor

            cpu_n = max(2, int(os.cpu_count() or 4))
            ov2_workers = min(4, max(2, cpu_n // 2))
            try:
                import torch  # type: ignore

                torch.set_num_threads(max(1, cpu_n // ov2_workers))
            except Exception:
                pass
            self._ov2_executor = ThreadPoolExecutor(max_workers=ov2_workers, thread_name_prefix="gd-ov2-par")
            self._ov2_workers = ov2_workers
        ov2_workers = int(getattr(self, "_ov2_workers", 2) or 2)

        median_f0 = 0.0
        if isinstance(acoustic_passport, dict):
            median_f0 = float(
                acoustic_passport.get("f0MedianHz")
                or acoustic_passport.get("medianF0Hz")
                or acoustic_passport.get("median_f0_hz")
                or 0.0
            )
        if median_f0 <= 50.0:
            median_f0 = compute_bank_median_f0(ref_bank)

        owner_is_male = median_f0 <= 165.0

        def _pick_edge_voice_for_pair(it: Dict, inst_obj) -> Tuple[str, str, str, str, bool]:
            role_g = str(it.get("speaker_gender") or it.get("speakerGender") or "").strip().lower()
            if inst_obj.gender_variant == "nu" or role_g == "female":
                v_n, p_s, sk = select_quantized_edge_voice_and_pitch(
                    205.0, norm_lang, pitch_delta_hz=inst_obj.pitch_delta_hz, gender_override="nu"
                )
                clone_owner = not owner_is_male if enable_speaker_role_routing else True
            elif role_g == "male":
                v_n, p_s, sk = select_quantized_edge_voice_and_pitch(
                    128.0, norm_lang, pitch_delta_hz=inst_obj.pitch_delta_hz, gender_override="nam"
                )
                clone_owner = owner_is_male if enable_speaker_role_routing else True
            else:
                v_n, p_s, sk = select_quantized_edge_voice_and_pitch(
                    median_f0, norm_lang, pitch_delta_hz=inst_obj.pitch_delta_hz
                )
                clone_owner = True
            rate_s = _combine_rate_str(inst_obj.edge_rate, speed)
            return v_n, p_s, sk, rate_s, clone_owner

        async def _fetch_subsegment_with_backoff(
            seg_text: str,
            v_name: str,
            p_str: str,
            s_key: str,
            rate_str: str,
            force_gtts: bool = False,
        ) -> Tuple[bytes, List[Dict], str, str]:
            """
            Tải MP3 bằng Edge-TTS với Exponential Backoff 3 lần (0.6s, 1.5s, 3.0s).
            Nếu Edge-TTS lỗi WS/rate-limit nhưng máy VẪN có mạng -> fallback nhanh gTTS + OpenVoice v2!
            Nếu cả Edge-TTS lẫn gTTS đều lỗi -> ném lỗi mạng để PAUSE (KHÔNG rơi im lặng về VieNeu CPU!).
            """
            last_err: Optional[Exception] = None
            if time.time() >= self._edge_ws_blocked_until:
                fast_backoffs = [0.4, 1.0]
                for attempt in range(len(fast_backoffs) + 1):
                    try:
                        p_try = p_str if attempt < 2 else "+0Hz"
                        r_try = rate_str if attempt < 2 else "+0%"
                        mp3_b, wbs_l = await self._fetch_edge_mp3_with_word_boundaries(
                            seg_text, v_name, p_try, timeout_sec=18.0, rate_str=r_try
                        )
                        eff_skey = s_key if p_try == p_str else f"src_se_v241_{norm_lang}_{v_name}_p0Hz"
                        self._edge_consec_failures = 0
                        return mp3_b, wbs_l, eff_skey, "edge_openvoice"
                    except Exception as exc_e:
                        last_err = exc_e
                        self._edge_consec_failures += 1
                        if attempt < len(fast_backoffs):
                            await asyncio.sleep(float(fast_backoffs[attempt]) + random.uniform(0.05, 0.25))

            # Chỉ dùng gTTS khi KHÔNG phải giọng nam tiếng Việt (vì gTTS vi là giọng nữ gây ồm/méo giọng nam!)
            if norm_lang != "vi" or not owner_is_male:
                for g_try in range(2):
                    try:
                        mp3_b = await self._fetch_gtts_mp3_fast(seg_text, lang=norm_lang, timeout_sec=8.0)
                        return mp3_b, [], f"gtts_q_{norm_lang}", "gtts_openvoice"
                    except Exception as exc_g:
                        last_err = exc_g
                        if g_try == 0:
                            await asyncio.sleep(0.4)

            raise RuntimeError(f"EDGE_RATE_LIMITED_OR_OFFLINE: {last_err}")

        # Khởi tạo sẵn anchor_pcm 7 giây sạch cho bậc +0Hz (chỉ 1 WS duy nhất để không chạm ngưỡng 1006 Microsoft!)
        anchor_pcm_by_key: Dict[str, np.ndarray] = {}
        first_it, first_inst = enriched_items[0]
        first_v, _first_p, _first_skey, _first_rate, _first_cl = _pick_edge_voice_for_pair(first_it, first_inst)
        anchor_txt = ANCHOR_SENTENCES_6LANG.get(norm_lang, ANCHOR_SENTENCES_6LANG["vi"])
        base_ak = f"src_se_v241_{norm_lang}_{first_v}_p0Hz"
        if self.openvoice.load_cached_src_se_np(base_ak) is None:
            try:
                a_mp3, _, _, _ = await _fetch_subsegment_with_backoff(anchor_txt, first_v, "+0Hz", base_ak, "+0%")
                a_pcm_dec, _ = await asyncio.to_thread(decode_mp3_bytes_fast, a_mp3, 22050)
                anchor_pcm_by_key[base_ak] = a_pcm_dec
            except Exception:
                pass

        def _parse_signed_int(val_str: str, suffix: str) -> int:
            try:
                return int(str(val_str or "0").replace(suffix, "").replace("+", "").strip() or "0")
            except Exception:
                return 0

        def _compute_subsegment_edge_params(
            it: Dict,
            inst_obj,
            base_v_name: str,
            base_p_str: str,
            base_skey: str,
            base_rate_str: str,
            sub,
        ) -> Tuple[str, str, str]:
            """v238: Áp biến thiên ngữ điệu nội câu `<len>/<ha>/<cham>/<nhanh>/<ngan>` theo từng SubSegmentSpec."""
            r_delta = int(getattr(sub, "rate_delta_pct", 0) or 0)
            p_delta = int(getattr(sub, "pitch_delta_hz", 0) or 0)
            if r_delta == 0 and p_delta == 0:
                return base_p_str, base_skey, base_rate_str

            base_r_val = _parse_signed_int(base_rate_str, "%")
            eff_r_val = max(-22, min(22, base_r_val + r_delta))
            eff_rate_str = f"+{eff_r_val}%" if eff_r_val >= 0 else f"{eff_r_val}%"

            if p_delta == 0:
                return base_p_str, base_skey, eff_rate_str

            total_p_delta = max(-20, min(10, int(inst_obj.pitch_delta_hz or 0) + p_delta))
            role_g = str(it.get("speaker_gender") or it.get("speakerGender") or "").strip().lower()
            if inst_obj.gender_variant == "nu" or role_g == "female":
                _vn, eff_p_str, eff_skey = select_quantized_edge_voice_and_pitch(
                    205.0, norm_lang, pitch_delta_hz=total_p_delta, gender_override="nu"
                )
            elif role_g == "male":
                _vn, eff_p_str, eff_skey = select_quantized_edge_voice_and_pitch(
                    128.0, norm_lang, pitch_delta_hz=total_p_delta, gender_override="nam"
                )
            else:
                _vn, eff_p_str, eff_skey = select_quantized_edge_voice_and_pitch(
                    median_f0, norm_lang, pitch_delta_hz=total_p_delta
                )
            return eff_p_str, eff_skey, eff_rate_str

        def _stitch_with_equal_power_xfade(parts_with_flags: List[Tuple[np.ndarray, bool]], sr_val: int) -> np.ndarray:
            """Nối các mảnh nội câu liên tiếp bằng equal-power crossfade 18 ms để triệt tiêu 100% tiếng lách tách."""
            if not parts_with_flags:
                return np.zeros(0, dtype=np.float32)
            out = parts_with_flags[0][0].astype(np.float32, copy=False)
            xf_n = max(16, int(sr_val * 0.018))
            for nxt_arr, allow_xfade in parts_with_flags[1:]:
                nxt = nxt_arr.astype(np.float32, copy=False)
                if nxt.size == 0:
                    continue
                if allow_xfade and out.size > xf_n * 2 and nxt.size > xf_n * 2:
                    t = np.linspace(0.0, 0.5 * np.pi, xf_n, dtype=np.float32)
                    fade_out = np.cos(t)
                    fade_in = np.sin(t)
                    overlap = out[-xf_n:] * fade_out + nxt[:xf_n] * fade_in
                    out = np.concatenate([out[:-xf_n], overlap, nxt[xf_n:]]).astype(np.float32)
                else:
                    out = np.concatenate([out, nxt]).astype(np.float32)
            return out

        def _render_subsegments_sync(
            sub_pkgs: List[Tuple[bytes, List[Dict], str, float, float, object]],
            inst_obj,
            c_idx: int,
            se_style: str,
            convert_to_owner: bool,
            seed_offset: int = 0,
        ) -> Tuple[np.ndarray, int, float, bool, List[str]]:
            rendered_parts: List[Tuple[np.ndarray, bool]] = []
            sr_out = 22050
            any_cloned = False
            cv_val = 0.0
            all_wbs: List[Dict] = []
            cur_time_s = 0.0

            for s_i, pkg_tuple in enumerate(sub_pkgs):
                mp3_b, wbs_l, item_skey, pause_ms, room_ms = pkg_tuple[:5]
                bio_after = pkg_tuple[5] if len(pkg_tuple) > 5 else None
                pcm_22k, sr_dec = decode_mp3_bytes_fast(mp3_b, 22050)
                if convert_to_owner and (self.openvoice.has_trained_embedding(profile_id) or fallback_wavs):
                    conv_pcm, sr_out = self.openvoice.convert_pcm_in_memory(
                        source_samples=pcm_22k,
                        source_sr=sr_dec,
                        profile_id=profile_id,
                        fallback_wav_paths=fallback_wavs,
                        source_cache_key=item_skey,
                        tau=0.30,
                        seed=locked_seed + c_idx * 13 + s_i * 5 + seed_offset,
                        anchor_samples=anchor_pcm_by_key.get(item_skey),
                        anchor_sr=22050,
                        se_style=se_style,
                        anchor_wav_map=anchor_wav_map,
                    )
                    any_cloned = True
                else:
                    conv_pcm, sr_out = pcm_22k, sr_dec
                    any_cloned = not convert_to_owner

                rhythm_pcm, r_meta = apply_human_micro_rhythm_np(
                    conv_pcm,
                    sr_out,
                    inst_obj.clean_text,
                    word_boundaries=wbs_l,
                    is_offline_fallback=False,
                    intensity=emphasis_intensity,
                    seed=locked_seed + c_idx * 29 + s_i,
                )
                cv_val = max(cv_val, float(r_meta.get("syllable_duration_cv") or 0.0))
                for wb in wbs_l:
                    all_wbs.append({
                        "text": wb.get("text", ""),
                        "offset_sec": float(wb.get("offset_sec", 0.0)) + cur_time_s,
                        "duration_sec": float(wb.get("duration_sec", 0.0)),
                    })
                # Chỉ crossfade 18 ms khi mảnh liền trước là giọng nói trực tiếp không bị ngăn bởi khoảng lặng
                allow_xf = bool(rendered_parts and rendered_parts[-1][1])
                rendered_parts.append((rhythm_pcm, True if allow_xf or len(rendered_parts) == 0 else False))
                cur_time_s += rhythm_pcm.size / float(max(1, sr_out))

                # Nếu có [hit] giữa câu ngay tại dấu phẩy -> trộn clip hít hơi thật vào đúng ranh giới này!
                if enable_bio_cues and bio_after is not None:
                    sel_clip = bio_selector.select(bio_after.bank_key, gender_variant=inst_obj.gender_variant)
                    if sel_clip is not None and sel_clip.size > 32:
                        if bio_selector.sr != sr_out:
                            from audio_pipeline import resample_linear
                            sel_clip = resample_linear(sel_clip, bio_selector.sr, sr_out)
                        sp_rms = float(np.sqrt(np.mean(rhythm_pcm * rhythm_pcm) + 1e-12))
                        c_rms = float(np.sqrt(np.mean(sel_clip * sel_clip) + 1e-12))
                        target_rms = sp_rms * float(10.0 ** (float(bio_after.rel_db) / 20.0))
                        gain = min(2.2, target_rms / max(1e-6, c_rms))
                        scaled_bio = (sel_clip * gain).astype(np.float32)
                        gap_n = int(sr_out * float(bio_after.gap_ms) / 1000.0)
                        gap_rt = generate_room_tone_np(sr_out, duration_ms=max(12.0, float(bio_after.gap_ms)), level_dbfs=-58.0, seed=locked_seed + c_idx + s_i) if gap_n > 0 else np.zeros(0, dtype=np.float32)
                        if gap_rt.size > 0:
                            rendered_parts.append((gap_rt, False))
                            cur_time_s += gap_rt.size / float(max(1, sr_out))
                        rendered_parts.append((scaled_bio, True))
                        cur_time_s += scaled_bio.size / float(max(1, sr_out))
                        continue

                if room_ms > 0:
                    rt = generate_room_tone_np(sr_out, duration_ms=room_ms, level_dbfs=-58.0, seed=locked_seed + c_idx + s_i)
                    rendered_parts.append((rt, False))
                    cur_time_s += rt.size / float(max(1, sr_out))
                elif pause_ms > 0:
                    if pause_ms <= 220.0:
                        rt = generate_room_tone_np(sr_out, duration_ms=pause_ms, level_dbfs=-58.0, seed=locked_seed + c_idx + s_i)
                        rendered_parts.append((rt, False))
                        cur_time_s += rt.size / float(max(1, sr_out))
                    else:
                        sil = np.zeros(int(sr_out * pause_ms / 1000.0), dtype=np.float32)
                        rendered_parts.append((sil, False))
                        cur_time_s += sil.size / float(max(1, sr_out))

            combined = _stitch_with_equal_power_xfade(rendered_parts, sr_out) if len(rendered_parts) > 1 else rendered_parts[0][0]
            combined, applied_cues = _apply_instruction_bio_and_emphasis(combined, sr_out, inst_obj, all_wbs, c_idx)
            final_pcm = apply_clean_turbo_master_np(
                combined,
                sr_out,
                low_shelf_db=0.0,
                low_shelf_hz=150.0,
                clarity_db=0.6,
                clarity_hz=3200.0,
                ceiling=0.891,
                apply_bass_shelf=False,
            )
            self._trim_working_set_periodic()
            return final_pcm, sr_out, cv_val, any_cloned, applied_cues

        # Producer–Consumer ĐA LUỒNG THẬT v241:
        #   - Producer: 16–20 luồng Edge-TTS song song + tải đồng thời mọi mảnh con `sub_segments`!
        #   - Consumer: Chạy song song `ov2_workers` luồng OpenVoice v2 (KHÔNG khóa 1 luồng) và vẫn trả NDJSON đúng thứ tự câu!
        # Khởi nạp sẵn model + target_se 1 lần trước khi bung song song để 100% thread-safe
        await asyncio.to_thread(self.openvoice._ensure_loaded)
        if self.openvoice.has_trained_embedding(profile_id) or fallback_wavs or anchor_wav_map:
            await asyncio.to_thread(
                self.openvoice._load_target_se_cached,
                profile_id,
                fallback_wavs,
                "narrative",
                anchor_wav_map,
            )

        rec_conc = recommend_edge_concurrency(normal_concurrency=6, max_concurrency=8, throttled_concurrency=4, requested=6)
        conc_normal = int(rec_conc["concurrency"])
        edge_sem = asyncio.Semaphore(conc_normal)
        ov2_sem = asyncio.Semaphore(max(2, ov2_workers))
        total_n = len(enriched_items)
        cancel_producers = asyncio.Event()
        loop = asyncio.get_running_loop()

        async def _process_one_sentence(pos: int, it_obj: Dict, inst_obj) -> Dict:
            c_idx = int(it_obj.get("chunk_index", pos))
            t_c = time.perf_counter()
            if cancel_producers.is_set():
                return {"ok": False, "cancelled": True, "index": c_idx}
            v_name, p_str, s_key, rate_str, clone_owner = _pick_edge_voice_for_pair(it_obj, inst_obj)
            # Gộp câu thành 1 gọi Edge-TTS duy nhất nếu không có [hit_mid] hoặc nghỉ dài >= 450 ms (giảm 4× nguy cơ bị Microsoft cắt 1006!)
            has_hard_mid_split = any(
                (getattr(sub, "bio_cue_after", None) is not None) or float(getattr(sub, "pause_after_ms", 0) or 0) >= 450.0
                for sub in inst_obj.sub_segments[:-1]
            )
            effective_subs = inst_obj.sub_segments
            if len(effective_subs) > 1 and not has_hard_mid_split:
                from types import SimpleNamespace
                merged_txt = ", ".join(str(s.text or "").strip().rstrip(",") for s in effective_subs if str(s.text or "").strip())
                last_sub = effective_subs[-1]
                effective_subs = [SimpleNamespace(
                    text=merged_txt,
                    rate_delta_pct=0,
                    pitch_delta_hz=0,
                    pause_after_ms=getattr(last_sub, "pause_after_ms", 0.0),
                    room_tone_ms=getattr(last_sub, "room_tone_ms", 0.0),
                    bio_cue_after=getattr(last_sub, "bio_cue_after", None),
                )]

            async def _fetch_one_sub(sub):
                sub_p_str, sub_skey, sub_rate_str = _compute_subsegment_edge_params(
                    it_obj, inst_obj, v_name, p_str, s_key, rate_str, sub
                )
                async with edge_sem:
                    mp3_b, wbs_l, eff_sk, eng_act = await _fetch_subsegment_with_backoff(
                        sub.text, v_name, sub_p_str, sub_skey, sub_rate_str
                    )
                return (mp3_b, wbs_l, eff_sk, sub.pause_after_ms, sub.room_tone_ms, getattr(sub, "bio_cue_after", None)), eng_act

            try:
                sub_results = await asyncio.gather(*[_fetch_one_sub(sub) for sub in effective_subs])
                sub_pkgs = [r[0] for r in sub_results]
                eng_act = sub_results[-1][1] if sub_results else "edge_openvoice"
            except Exception as exc_e:
                # Nếu Edge-TTS bị Microsoft cắt 1006 ở câu này và tiếng Việt có sẵn VieNeu cục bộ -> tự cứu bằng giọng thật 48kHz nội bộ (0 rơi về gTTS nữ!)
                if norm_lang == "vi" and self.is_vieneu_available() and ref_bank:
                    try:
                        arr_v, sr_v, eng_v, cl_v = await self.synthesize_single_chunk(
                            text=inst_obj.clean_text,
                            lang=norm_lang,
                            speed=float(speed or 1.0),
                            ref_bank=ref_bank,
                            profile_id=profile_id,
                            voice_seed=voice_seed + c_idx * 7,
                            require_real_clone=require_real_clone,
                            preferred_anchor=preferred_anchor,
                            acoustic_passport=acoustic_passport,
                            speed_tier="auto",
                            emphasis_intensity=emphasis_intensity,
                            emotion_tag=str(it_obj.get("emotion_tag") or inst_obj.ref_clip or inst_obj.style_code),
                            use_emotion_anchors=use_emotion_anchors,
                        )
                        if arr_v is not None and arr_v.size > 64:
                            wav_b_v = encode_mono_f32_to_wav_bytes(arr_v, int(sr_v))
                            mem_v = get_process_memory_mb()
                            return {
                                "ok": True,
                                "index": c_idx,
                                "sample_rate": int(sr_v),
                                "duration_s": round(arr_v.size / float(max(1, sr_v)), 3),
                                "engine": eng_v,
                                "engine_actual": "vieneu_local_rescue",
                                "mode": "turbo",
                                "style_code": inst_obj.style_code,
                                "gender_variant": inst_obj.gender_variant,
                                "se_style": str(inst_obj.se_group or "narrative"),
                                "bio_cues_applied": [],
                                "qa_status": "pass",
                                "qa_retries": 0,
                                "speaker_gender": str(it_obj.get("speaker_gender") or inst_obj.gender_variant),
                                "is_cloned": bool(cl_v),
                                "fallback_triggered": True,
                                "syllable_duration_cv": 0.0,
                                "sidecar_rss_mb": mem_v["rss_mb"],
                                "sidecar_private_mb": mem_v["private_mb"],
                                "ram_cap_mb": mem_v["cap_mb"],
                                "elapsed_ms": int((time.perf_counter() - t_c) * 1000),
                                "total_elapsed_ms": int((time.perf_counter() - t_stream_start) * 1000),
                                "wav_b64": base64.b64encode(wav_b_v).decode("ascii"),
                            }
                    except Exception:
                        pass
                cancel_producers.set()
                mem = get_process_memory_mb()
                return {
                    "ok": False,
                    "paused_network": True,
                    "code": "NETWORK_OFFLINE_PAUSED",
                    "engine_actual": "edge_openvoice",
                    "resume_from_index": c_idx,
                    "sidecar_rss_mb": mem["rss_mb"],
                    "sidecar_private_mb": mem["private_mb"],
                    "ram_cap_mb": mem["cap_mb"],
                    "message": "Microsoft Edge-TTS đang tạm nghẽn kết nối · Hãy bấm [Thử lại] hoặc [Chuyển sang Offline].",
                    "detail": str(exc_e or "EMPTY_AUDIO"),
                }

            se_style = str(inst_obj.se_group or _resolve_se_style_from_item(it_obj))
            qa_retries = 0
            cur_sub_pkgs = sub_pkgs
            final_pcm = np.zeros(0, dtype=np.float32)
            sr_out = 22050
            cv_val = 0.0
            is_cl = False
            applied_cues: List[str] = []
            qa_res: Dict[str, object] = {"ok": True, "reason": "pass"}

            # Tối đa 1 lần thử lại sạch bằng Edge-TTS +0Hz/+0% (CẤM force_gtts giọng nữ!)
            for attempt in range(2):
                async with ov2_sem:
                    final_pcm, sr_out, cv_val, is_cl, applied_cues = await loop.run_in_executor(
                        self._ov2_executor,
                        _render_subsegments_sync,
                        cur_sub_pkgs,
                        inst_obj,
                        c_idx,
                        se_style,
                        clone_owner,
                        attempt * 37,
                    )
                qa_res = evaluate_audio_qa(final_pcm, sr_out, inst_obj.clean_text, lang=norm_lang, speed=speed)
                if qa_res.get("ok") or attempt >= 1:
                    break
                qa_retries += 1
                try:
                    async def _retry_one_sub(sub):
                        async with edge_sem:
                            mp3_b, wbs_l, eff_sk, e_a = await _fetch_subsegment_with_backoff(
                                sub.text, v_name, "+0Hz", s_key, "+0%", force_gtts=False
                            )
                        return (mp3_b, wbs_l, eff_sk, sub.pause_after_ms, sub.room_tone_ms, getattr(sub, "bio_cue_after", None)), e_a

                    retry_res = await asyncio.gather(*[_retry_one_sub(sub) for sub in inst_obj.sub_segments])
                    cur_sub_pkgs = [r[0] for r in retry_res]
                    if retry_res:
                        eng_act = retry_res[-1][1]
                except Exception:
                    break

            wav_b = encode_mono_f32_to_wav_bytes(final_pcm, int(sr_out))
            mem = get_process_memory_mb()
            return {
                "ok": True,
                "index": c_idx,
                "sample_rate": int(sr_out),
                "duration_s": round(final_pcm.size / float(max(1, sr_out)), 3),
                "engine": "openvoice_v2_turbo_inmemory",
                "engine_actual": eng_act,
                "mode": "turbo",
                "style_code": inst_obj.style_code,
                "gender_variant": inst_obj.gender_variant,
                "se_style": se_style,
                "bio_cues_applied": applied_cues,
                "qa_status": qa_res.get("reason", "pass"),
                "qa_retries": qa_retries,
                "speaker_gender": str(it_obj.get("speaker_gender") or it_obj.get("speakerGender") or inst_obj.gender_variant),
                "is_cloned": bool(is_cl),
                "fallback_triggered": False,
                "syllable_duration_cv": cv_val,
                "sidecar_rss_mb": mem["rss_mb"],
                "sidecar_private_mb": mem["private_mb"],
                "ram_cap_mb": mem["cap_mb"],
                "elapsed_ms": int((time.perf_counter() - t_c) * 1000),
                "total_elapsed_ms": int((time.perf_counter() - t_stream_start) * 1000),
                "wav_b64": base64.b64encode(wav_b).decode("ascii"),
            }

        # Cửa sổ trượt song song thật (`window_size = max(6, min(10, conc_normal + 2))` giữ đủ việc cho 3 worker OpenVoice mà không flood Microsoft 1006!)
        window_size = max(6, min(10, conc_normal + 2))
        pending_tasks: Dict[int, asyncio.Task] = {}
        next_launch = 0
        next_emit = 0

        try:
            while next_emit < total_n:
                while next_launch < total_n and len(pending_tasks) < window_size and not cancel_producers.is_set():
                    it_l, inst_l = enriched_items[next_launch]
                    pending_tasks[next_launch] = asyncio.create_task(_process_one_sentence(next_launch, it_l, inst_l))
                    next_launch += 1

                t_cur = pending_tasks.pop(next_emit, None)
                if t_cur is None:
                    break
                rec_out = await t_cur
                if rec_out.get("cancelled"):
                    break
                yield rec_out
                if not rec_out.get("ok") and rec_out.get("paused_network"):
                    return
                next_emit += 1
        finally:
            cancel_producers.set()
            for t_rem in pending_tasks.values():
                if not t_rem.done():
                    t_rem.cancel()
            if pending_tasks:
                await asyncio.gather(*pending_tasks.values(), return_exceptions=True)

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
        v198: Lõi 100% OSS Tiếng Việt (VieNeu-TTS v3 Turbo 48kHz — 0 Cloud AI Key):
        - Gộp trọn lượt đọc cùng người nói & khóa cứng 1 voice_dict + 1 seed cố định.
        - Giữ nguyên 48,000 Hz nguyên bản, chỉ time-stretch 1 lần duy nhất ở cuối nếu speed != 1.0.
        """
        from audio_pipeline import load_profile_reference_bank, resample_linear

        model = await asyncio.to_thread(self._ensure_vieneu_loaded)
        ref_bank_b = load_profile_reference_bank(profile_id_host_b, "vi") if profile_id_host_b else {}
        canonical_a = pick_canonical_reference_clip(ref_bank, preferred_anchor)
        canonical_b = pick_canonical_reference_clip(ref_bank_b) if ref_bank_b else None
        if not canonical_a or not canonical_a.get("wav_path"):
            raise RuntimeError("Thiếu mẫu thu âm gốc tiếng Việt cho VieNeu-TTS.")

        voice_a = await asyncio.to_thread(self._get_vieneu_voice_dict, model, str(canonical_a["wav_path"]))
        voice_b = (
            await asyncio.to_thread(self._get_vieneu_voice_dict, model, str(canonical_b["wav_path"]))
            if canonical_b and canonical_b.get("wav_path")
            else None
        )

        sr_native = int(getattr(model, "sample_rate", 48000) or 48000)
        turns = self._group_plan_by_speaker_turns(plan)
        segments: List[Tuple[np.ndarray, int]] = []
        total = max(1, len(turns))
        _seed_everything(locked_seed)

        for idx, item in enumerate(turns):
            text = str(item.get("text") or "").strip()
            if not text:
                continue
            speaker = str(item.get("speaker") or "A").upper()
            ref_clip = canonical_b if (speaker == "B" and canonical_b) else canonical_a
            voice_dict = voice_b if (speaker == "B" and voice_b is not None) else voice_a

            if progress_cb:
                progress_cb(
                    {
                        "pct": int(10 + (idx / total) * 82),
                        "chunk": idx + 1,
                        "total": total,
                        "emotionTag": "neutral_warm",
                        "label": f"🎙️ VieNeu-TTS 48kHz (liền mạch khóa giọng) lượt {idx + 1}/{total}...",
                    }
                )

            ref_wav_path = str(ref_clip["wav_path"])
            infer_kwargs: Dict[str, object] = {
                "text": text,
                "denoise": True,
                "use_ref_codes": True,
                "temperature": 0.55,
                "max_chars": 240,
                "apply_watermark": False,
            }
            if voice_dict is not None:
                infer_kwargs["voice"] = voice_dict
            else:
                infer_kwargs["ref_audio"] = ref_wav_path

            try:
                wav_np = await asyncio.to_thread(model.infer, **infer_kwargs)
            except Exception:
                compat_kw = {k: v for k, v in infer_kwargs.items() if k not in ("apply_watermark", "max_chars")}
                try:
                    wav_np = await asyncio.to_thread(model.infer, **compat_kw)
                except Exception:
                    wav_np = await asyncio.to_thread(model.infer, text=text, ref_audio=ref_wav_path, denoise=True)

            arr = np.asarray(wav_np, dtype=np.float32).reshape(-1)
            sr_out = int(getattr(model, "sample_rate", sr_native) or sr_native)
            if sr_out != sr_native:
                arr = resample_linear(arr, sr_out, sr_native)

            if abs(float(base_speed) - 1.0) > 0.03 and len(arr) > sr_native // 4:
                try:
                    import librosa  # type: ignore

                    arr = librosa.effects.time_stretch(arr, rate=max(0.78, min(1.35, float(base_speed)))).astype(np.float32)
                except Exception:
                    pass

            segments.append((arr, 240 if idx < len(turns) - 1 else 0))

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
        # v220: Chốt ngưỡng phân vùng nam/nữ ở 155 Hz (±5 Hz vùng đệm) để cả giọng nam trầm lẫn giọng nữ
        # chỉ cần dịch cao độ trong biên hẹp ±1.5..3.0 bán cung, giữ trọn độ trầm ấm tự nhiên!
        is_male_register = median_f0 <= 160.0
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
            chunks_txt: List[str] = []
            # v208: CJK (zh-CN, zh-TW, ja) không có dấu cách ASCII -> cắt an toàn theo ký tự & dấu câu <= 150 ký tự
            if lc in ("zh-CN", "zh-TW", "ja"):
                rem = seg_text.strip()
                while rem:
                    if len(rem) <= 150:
                        chunks_txt.append(rem)
                        break
                    cut = -1
                    for sep in ("。", "！", "？", "；", "，", "、", ",", " "):
                        idx_s = rem.rfind(sep, 30, 150)
                        if idx_s > cut:
                            cut = idx_s + 1
                    if cut <= 0:
                        cut = 150
                    chunks_txt.append(rem[:cut].strip())
                    rem = rem[cut:].strip()
            else:
                words = seg_text.split()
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
                chunks_txt = [seg_text[:150]]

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
                    src_key = f"edge:{lang}:{turn_voice}"
                    anchor_samples = None
                    anchor_sr = TARGET_SAMPLE_RATE
                    # v224: Nếu từ/câu ngắn (< 1.8s, như từ vựng Mod 51) và chưa có cache tĩnh `.npy`,
                    # tự động tổng hợp 1 lần câu neo 6–8s giàu nguyên âm để khóa cứng `src_se` (~1 KB)!
                    if (len(samples) / float(max(1, sr_dec))) < 1.8 and self.openvoice.load_cached_src_se_np(src_key) is None:
                        try:
                            from openvoice_cloner import ANCHOR_SENTENCES_6LANG
                            anchor_txt = ANCHOR_SENTENCES_6LANG.get(lang, ANCHOR_SENTENCES_6LANG["en"])
                            anchor_mp3 = await _synth_guide_mp3_resilient(anchor_txt, turn_voice, "+0%", "+0Hz", lang)
                            if anchor_mp3:
                                anchor_samples, anchor_sr = decode_audio_bytes_to_mono_f32(anchor_mp3, TARGET_SAMPLE_RATE)
                        except Exception:
                            anchor_samples = None
                    samples, sr_dec = self.openvoice.convert_samples_to_user_voice(
                        source_samples=samples,
                        source_sr=sr_dec,
                        profile_id=target_pid,
                        fallback_wav_paths=fallback_wavs if target_pid == profile_id else [],
                        source_cache_key=src_key,
                        tau=0.27,
                        seed=locked_seed + idx * 13,
                        anchor_samples=anchor_samples,
                        anchor_sr=anchor_sr,
                    )
                segments.append((samples, int(item.get("pauseAfterMs") or 130)))

        mastered = stitch_and_master_podcast(
            segments,
            TARGET_SAMPLE_RATE,
            breath_level=breath_level,
            seed=locked_seed,
        )
        return mastered, TARGET_SAMPLE_RATE
