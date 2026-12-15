"""
===============================================================================
🎙️ GIỌNG ĐĂNG — LÕI CHUYỂN ĐỔI GIỌNG THẬT OPENVOICE v2 (MIT · ĐỦ 6 NGÔN NGỮ)
(scripts/giong-dang-server/openvoice_cloner.py)
===============================================================================
Nhiệm vụ cốt lõi:
  1. Tự động tải trọng số chính thức OpenVoice v2 ToneColorConverter (~125 MB,
     MIT License từ HuggingFace `myshell-ai/OpenVoiceV2`) vào `models_cache/openvoice_v2/`.
  2. Bước "✨ Lưu và Tạo Giọng" (`train_speaker_embedding`):
     - Đưa toàn bộ 9 mẫu ghi âm sạch của người dùng qua bộ trích xuất đặc trưng
       âm sắc thần kinh (`ToneColorConverter.extract_se`), tổng hợp thành vector
       định danh giọng thật (`speaker_embedding.pth`) lưu bền vững & xuất Base64
       để đóng gói vào `.giongdang.zip`.
  3. Bước Chuyển Giọng Thật (`convert_wav_to_user_voice`):
     - Nhận âm thanh hướng dẫn giàu ngữ khí kiểu NotebookLM ở BẤT KỲ ngôn ngữ nào
       trong 6 ngôn ngữ (`vi`, `en`, `zh-CN`, `zh-TW`, `ko`, `ja`), giữ 100% nhịp
       nhấn nhá/ngắt nghỉ/cảm xúc nhưng **CHUYỂN ĐỔI TOÀN BỘ MÀU GIỌNG SANG GIỌNG THẬT
       CỦA NGƯỜI DÙNG**!
===============================================================================
"""
from __future__ import annotations

import base64
import gc
import io
import os
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from audio_pipeline import (
    decode_audio_bytes_to_mono_f32,
    encode_mono_f32_to_wav_bytes,
    resample_linear,
)
from config import MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, VOICE_BANK_DIR

OV2_DIR = MODELS_CACHE_DIR / "openvoice_v2"
OV2_CONFIG_PATH = OV2_DIR / "config.json"
OV2_CKPT_PATH = OV2_DIR / "checkpoint.pth"
OV2_SRC_SE_CACHE_DIR = OV2_DIR / "src_se_cache"
HF_REPO_ID = "myshell-ai/OpenVoiceV2"

# v228 (Gate G4): 8 bậc lượng tử hóa cao độ (4 Nam + 4 Nữ, ngưỡng tách 165 Hz) giữ sai lệch <= ±3 Hz
VI_QUANTIZED_MALE_STEPS = (
    (118.0, "-18Hz"),
    (126.0, "-12Hz"),
    (134.0, "-6Hz"),
    (999.0, "+0Hz"),
)
VI_QUANTIZED_FEMALE_STEPS = (
    (198.0, "-12Hz"),
    (208.0, "-6Hz"),
    (216.0, "+0Hz"),
    (999.0, "+6Hz"),
)
EDGE_VOICE_TABLE_6LANG: Dict[str, Tuple[str, str]] = {
    "vi": ("vi-VN-NamMinhNeural", "vi-VN-HoaiMyNeural"),
    "en": ("en-US-AndrewMultilingualNeural", "en-US-EmmaMultilingualNeural"),
    "zh-CN": ("zh-CN-YunxiNeural", "zh-CN-XiaoxiaoNeural"),
    "zh-TW": ("zh-TW-YunJheNeural", "zh-TW-HsiaoChenNeural"),
    "ko": ("ko-KR-InJoonNeural", "ko-KR-SunHiNeural"),
    "ja": ("ja-JP-KeitaNeural", "ja-JP-NanamiNeural"),
}


def select_quantized_edge_voice_and_pitch(
    median_f0_hz: float,
    lang: str = "vi",
    pitch_delta_hz: int = 0,
    gender_override: str = "",
) -> Tuple[str, str, str]:
    """
    v241 (Khôi phục âm sắc giọng thật 100% — Diệt lỗi ồm tiếng):
    - TUYỆT ĐỐI KHÔNG ép hạ pitch Edge-TTS xuống -12Hz / -18Hz (khiến vocoder Microsoft bị ồm đục
      trước khi vào OpenVoice v2!).
    - Giữ nền Edge-TTS ở đúng cao độ tự nhiên `+0Hz` (chỉ biến thiên siêu nhẹ `-2Hz / +0Hz / +2Hz`
      cho sắc thái cảm xúc) để OpenVoice v2 truyền đạt trung thực 100% chất giọng & cao độ mẫu thu!
    - Dùng khóa `src_se_v241_*` mới để bỏ qua mọi tệp `src_se` bẩn cũ trích từ mảnh 1.8s.
    """
    f0 = float(median_f0_hz or 0.0)
    if f0 <= 50.0 or f0 >= 400.0:
        f0 = 138.0
    g_ov = str(gender_override or "").strip().lower()
    if g_ov in ("nu", "female"):
        is_male = False
    elif g_ov in ("nam", "male"):
        is_male = True
    else:
        is_male = f0 <= 165.0

    male_v, female_v = EDGE_VOICE_TABLE_6LANG.get(lang, EDGE_VOICE_TABLE_6LANG["vi"])
    voice_name = male_v if is_male else female_v

    # Chỉ dịch cao độ tinh tế tối đa ±2Hz cho ngữ khí (không hạ trầm mạnh gây ồm)
    pd = int(pitch_delta_hz or 0)
    q_hz = 2 if pd >= 3 else (-2 if pd <= -3 else 0)
    pitch_str = f"{q_hz:+d}Hz"
    cache_key = f"src_se_v241_{lang}_{voice_name}_{pitch_str.replace('+', 'p').replace('-', 'm')}"
    return voice_name, pitch_str, cache_key

# Câu neo giàu nguyên âm 6–8 giây cho 6 ngôn ngữ để trích xuất & lưu cache tĩnh src_se (.npy ~1 KB)
ANCHOR_SENTENCES_6LANG: Dict[str, str] = {
    "vi": "Hôm nay trời quang mây tạnh, gió nhẹ thổi qua những hàng cây xanh mát bên dòng sông êm đềm chảy về phía chân trời xa rộng.",
    "en": "Today the morning air is clear and calm as a gentle breeze moves across the quiet river toward the distant sunlit horizon.",
    "zh-CN": "今天清晨天空晴朗，微风轻轻拂过安静的河面，远处的山峦在温暖的阳光下显得格外清晰柔和。",
    "zh-TW": "今天清晨天空晴朗，微風輕輕拂過安靜的河面，遠處的山巒在溫暖的陽光下顯得格外清晰柔和。",
    "ko": "오늘 아침 맑은 하늘 아래 부드러운 바람이 잔잔한 강물 위로 불어오며 먼 산과 들판을 따뜻하게 비추고 있습니다.",
    "ja": "今朝は澄み渡る青空の下、穏やかな風が静かな川面を吹き抜け、遠くの山並みを柔らかく照らしています。",
}


def ensure_openvoice_v2_weights() -> Tuple[Path, Path]:
    """Tải bộ trọng số OpenVoice v2 ToneColorConverter (~125MB) 1 lần duy nhất vào models_cache."""
    OV2_DIR.mkdir(parents=True, exist_ok=True)
    if OV2_CONFIG_PATH.exists() and OV2_CKPT_PATH.exists() and OV2_CKPT_PATH.stat().st_size > 50_000_000:
        return OV2_CONFIG_PATH, OV2_CKPT_PATH

    from huggingface_hub import hf_hub_download  # type: ignore
    import shutil

    tmp_dir = OV2_DIR.parent / "_hf_ov2_tmp"
    try:
        cfg_local = hf_hub_download(
            repo_id=HF_REPO_ID,
            filename="converter/config.json",
            local_dir=str(tmp_dir),
        )
        ckpt_local = hf_hub_download(
            repo_id=HF_REPO_ID,
            filename="converter/checkpoint.pth",
            local_dir=str(tmp_dir),
        )
        if not OV2_CONFIG_PATH.exists():
            shutil.move(str(cfg_local), str(OV2_CONFIG_PATH))
        if not OV2_CKPT_PATH.exists():
            shutil.move(str(ckpt_local), str(OV2_CKPT_PATH))
    finally:
        # Tự động dọn sạch bản tạm _hf_ov2_tmp để không bao giờ nhân đôi 125 MB rác!
        shutil.rmtree(tmp_dir, ignore_errors=True)
    return OV2_CONFIG_PATH, OV2_CKPT_PATH


class OpenVoiceV2Cloner:
    """Bộ trích xuất Speaker Embedding & Chuyển đổi âm sắc giọng thật chuẩn OpenVoice v2."""

    def __init__(self, device: str = "cpu"):
        self.device = device
        self._converter = None
        self._src_se_cache: Dict[str, object] = {}
        self._src_se_tensor_cache: Dict[str, object] = {}
        self._tgt_se_tensor_cache: Dict[str, Tuple[float, object]] = {}

    def is_loaded(self) -> bool:
        return self._converter is not None

    def unload(self) -> None:
        """v228 (Gate G2): Giải phóng sạch mô hình OpenVoice v2 & tensor khỏi RAM/VRAM trước khi chuyển sang VieNeu-TTS."""
        self._converter = None
        self._src_se_tensor_cache.clear()
        self._tgt_se_tensor_cache.clear()
        gc.collect()
        try:
            import torch  # type: ignore

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
        except Exception:
            pass

    def is_package_ready(self) -> bool:
        """Kiểm tra siêu nhẹ (< 1ms) bằng importlib.util.find_spec — KHÔNG import torch/librosa trong /health!"""
        try:
            import importlib.util

            return (
                importlib.util.find_spec("torch") is not None
                and importlib.util.find_spec("librosa") is not None
                and importlib.util.find_spec("openvoice") is not None
            )
        except Exception:
            return False

    def weights_downloaded(self) -> bool:
        return bool(
            OV2_CONFIG_PATH.exists()
            and OV2_CKPT_PATH.exists()
            and OV2_CKPT_PATH.stat().st_size > 50_000_000
        )

    def _ensure_loaded(self):
        if self._converter is not None:
            return self._converter
        cfg_path, ckpt_path = ensure_openvoice_v2_weights()
        import torch  # type: ignore
        from openvoice.api import OpenVoiceBaseClass, ToneColorConverter  # type: ignore

        if str(self.device).startswith("cpu"):
            try:
                torch.set_num_threads(min(4, max(2, (os.cpu_count() or 4) // 2 or 2)))
            except Exception:
                pass

        class _NoWatermarkToneColorConverter(ToneColorConverter):
            def __init__(self, config_path, device="cpu"):
                OpenVoiceBaseClass.__init__(self, config_path, device=device)
                self.watermark_model = None
                self.version = getattr(self.hps, "_version_", "v2")

            def load_ckpt(self, path):
                try:
                    checkpoint_dict = torch.load(path, map_location=torch.device(self.device), weights_only=False)
                except TypeError:
                    checkpoint_dict = torch.load(path, map_location=torch.device(self.device))
                self.model.load_state_dict(checkpoint_dict["model"], strict=False)

        conv = _NoWatermarkToneColorConverter(str(cfg_path), device=self.device)
        conv.load_ckpt(str(ckpt_path))
        conv.model.eval()
        self._converter = conv
        return conv

    def _profile_se_path(self, profile_id: str) -> Path:
        safe_prof = "".join(c if c.isalnum() or c in "-_" else "_" for c in (profile_id or "default"))
        d = VOICE_BANK_DIR / safe_prof
        d.mkdir(parents=True, exist_ok=True)
        return d / "speaker_embedding_ov2.pth"

    def has_trained_embedding(self, profile_id: str) -> bool:
        return self._profile_se_path(profile_id).exists()

    def save_embedding_from_base64(self, profile_id: str, b64_str: str) -> bool:
        if not b64_str:
            return False
        raw = base64.b64decode(b64_str)
        if len(raw) < 64:
            return False
        self._profile_se_path(profile_id).write_bytes(raw)
        return True

    def load_embedding_base64(self, profile_id: str) -> str:
        p = self._profile_se_path(profile_id)
        if not p.exists():
            return ""
        return base64.b64encode(p.read_bytes()).decode("ascii")

    @staticmethod
    def preprocess_reference_wav_for_se(wav_path: str, target_sr: int = 22050) -> Optional[np.ndarray]:
        """
        v241: Chỉ cắt khoảng lặng đầu/cuối (KHÔNG lọc HPF gắt lên mẫu gốc trước khi trích SE
        để bảo toàn 100% âm sắc nguyên bản của giọng mẫu thu!).
        """
        from audio_pipeline import vad_trim_silence

        p = Path(wav_path)
        if not p.exists():
            return None
        try:
            raw_bytes = p.read_bytes()
            pcm, sr = decode_audio_bytes_to_mono_f32(raw_bytes, target_sr=int(target_sr))
            if pcm is None or pcm.size < 512:
                return None
            pcm = vad_trim_silence(pcm, int(sr))
            if pcm.size < 512:
                return None
            return pcm.astype(np.float32)
        except Exception:
            return None

    def _extract_anchor_se_map(
        self,
        wav_paths: List[str],
        anchor_wav_map: Optional[Dict[str, str]] = None,
    ) -> Dict[str, object]:
        """v233: Tiền xử lý HPF 80Hz + cắt khoảng lặng rồi trích riêng vector SE từng anchor."""
        conv = self._ensure_loaded()
        target_sr = int(conv.hps.data.sampling_rate)
        items: List[Tuple[str, str]] = []
        if isinstance(anchor_wav_map, dict) and anchor_wav_map:
            for aid, wp in anchor_wav_map.items():
                if wp and Path(wp).exists():
                    items.append((str(aid or "").strip().lower(), str(wp)))
        if not items:
            for idx, wp in enumerate(wav_paths or []):
                if not wp or not Path(wp).exists():
                    continue
                stem = Path(wp).stem.lower()
                clean_aid = stem
                for pref in ("vi_", "en_", "zh_cn_", "zh_tw_", "ko_", "ja_"):
                    if clean_aid.startswith(pref):
                        clean_aid = clean_aid[len(pref):]
                        break
                items.append((clean_aid or f"clip_{idx}", str(wp)))

        se_by_anchor: Dict[str, object] = {}
        for aid, wp in items:
            try:
                cleaned_pcm = self.preprocess_reference_wav_for_se(wp, target_sr=target_sr)
                if cleaned_pcm is not None and cleaned_pcm.size >= 512:
                    se = self.extract_se_in_memory(cleaned_pcm, target_sr)
                else:
                    se = conv.extract_se([wp], se_save_path=None)
                if se is not None:
                    se_by_anchor[aid] = se.detach().cpu()
            except Exception:
                continue
        if not se_by_anchor:
            raise RuntimeError("Không trích xuất được đặc trưng giọng nói từ các tệp mẫu.")
        return se_by_anchor

    @staticmethod
    def build_clean_style_se_bundle(se_by_anchor: Dict[str, object]) -> Dict[str, object]:
        """
        v233 (Gate G7): Tách 3 vector target_se sạch — LOẠI HẲN `whisper_intimate`/`whisper_inner` & `natural_breath`
        khỏi giọng kể chính (hỗ trợ cả khóa SPEC v2.0 và khóa cũ):
          - narrative: narrative_baseline/neutral_warm + firm_decisive/report_authority + list_cadence/list_contrast
          - intense:   urgent_tense/dramatic_urgent + excited_vivid/podcast_excited
          - soft:      0.70 * narrative + 0.30 * whisper_inner/whisper_intimate
        """
        import torch  # type: ignore

        dirty_for_narrative = {"whisper_intimate", "whisper_inner", "natural_breath"}
        narrative_keys = (
            "narrative_baseline", "neutral_warm",
            "firm_decisive", "report_authority",
            "list_cadence", "list_contrast",
            "question_rising", "question_open",
        )
        intense_keys = ("urgent_tense", "dramatic_urgent", "excited_vivid", "podcast_excited")
        whisper_keys = ("whisper_inner", "whisper_intimate")

        narr_list = [se_by_anchor[k] for k in narrative_keys if k in se_by_anchor]
        if not narr_list:
            narr_list = [v for k, v in se_by_anchor.items() if k not in dirty_for_narrative]
        if not narr_list:
            narr_list = list(se_by_anchor.values())
        se_narrative = torch.stack(narr_list, dim=0).mean(dim=0)

        int_list = [se_by_anchor[k] for k in intense_keys if k in se_by_anchor]
        se_intense = torch.stack(int_list, dim=0).mean(dim=0) if int_list else se_narrative.clone()

        base_narr = se_by_anchor.get("narrative_baseline")
        if base_narr is None:
            base_narr = se_by_anchor.get("neutral_warm")
        if base_narr is None:
            base_narr = se_narrative
        whisper_se = next((se_by_anchor[k] for k in whisper_keys if k in se_by_anchor), None)
        if whisper_se is not None:
            se_soft = base_narr * 0.70 + whisper_se * 0.30
        else:
            se_soft = se_narrative.clone()

        return {
            "format": "bi_ov2_styles_v241",
            "narrative": se_narrative,
            "intense": se_intense,
            "soft": se_soft,
            "anchors_narrative": [k for k in narrative_keys if k in se_by_anchor],
            "anchors_intense": [k for k in intense_keys if k in se_by_anchor],
            "excluded_from_narrative": [k for k in dirty_for_narrative if k in se_by_anchor],
        }

    def train_speaker_embedding(
        self,
        profile_id: str,
        wav_paths: List[str],
        anchor_wav_map: Optional[Dict[str, str]] = None,
    ) -> Dict:
        """
        v233 (Gate G7) — Bước '✨ Lưu và Tạo Giọng': Trích xuất & lưu 3 vector target_se sạch
        dưới cả định dạng `speaker_embedding_ov2.pth` lẫn 3 tệp rời `se_narrative.npy`, `se_intense.npy`, `se_soft.npy`.
        """
        import torch  # type: ignore

        se_by_anchor = self._extract_anchor_se_map(wav_paths, anchor_wav_map=anchor_wav_map)
        bundle = self.build_clean_style_se_bundle(se_by_anchor)
        out_path = self._profile_se_path(profile_id)
        torch.save(bundle, str(out_path))
        # Lưu kèm 3 file .npy rời theo SPEC v2.0 (Gate G7)
        prof_dir = out_path.parent
        npy_files: Dict[str, str] = {}
        for skey in ("narrative", "intense", "soft"):
            t_val = bundle.get(skey)
            if t_val is not None:
                arr = t_val.detach().cpu().numpy().astype(np.float32) if hasattr(t_val, "detach") else np.asarray(t_val, dtype=np.float32)
                np_path = prof_dir / f"se_{skey}.npy"
                np.save(str(np_path), arr)
                npy_files[skey] = str(np_path)

        # Xóa cache RAM cũ để lần gọi tiếp theo nạp ngay gói 3 vector mới
        self._tgt_se_tensor_cache.pop(profile_id, None)

        buf = io.BytesIO()
        torch.save(bundle, buf)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return {
            "ok": True,
            "engine": "openvoice_v2_clone",
            "profile_id": profile_id,
            "samples_used": len(se_by_anchor),
            "style_bundle": "v233_3styles_clean_npy",
            "anchors_narrative": bundle.get("anchors_narrative", []),
            "anchors_intense": bundle.get("anchors_intense", []),
            "excluded_from_narrative": bundle.get("excluded_from_narrative", []),
            "se_npy_files": npy_files,
            "embedding_path": str(out_path),
            "embedding_bytes": len(buf.getvalue()),
            "embedding_b64": b64,
        }

    def _src_se_disk_path(self, source_cache_key: str) -> Path:
        safe_key = "".join(c if c.isalnum() or c in "-_" else "_" for c in (source_cache_key or "default"))
        OV2_SRC_SE_CACHE_DIR.mkdir(parents=True, exist_ok=True)
        return OV2_SRC_SE_CACHE_DIR / f"{safe_key}.npy"

    def load_cached_src_se_np(self, source_cache_key: str) -> Optional[np.ndarray]:
        """v224: Đọc nhanh vector src_se tĩnh từ RAM/ổ cứng `.npy` (~1 KB, < 15ms) cho từ đơn Mod 51."""
        if not source_cache_key:
            return None
        if source_cache_key in self._src_se_cache:
            cached = self._src_se_cache[source_cache_key]
            if isinstance(cached, np.ndarray):
                return cached
        disk_p = self._src_se_disk_path(source_cache_key)
        if disk_p.exists():
            try:
                arr = np.load(str(disk_p)).astype(np.float32)
                if arr.size >= 32:
                    self._src_se_cache[source_cache_key] = arr
                    return arr
            except Exception:
                pass
        return None

    def save_cached_src_se_np(self, source_cache_key: str, se_tensor_or_arr) -> bool:
        if not source_cache_key or se_tensor_or_arr is None:
            return False
        try:
            if hasattr(se_tensor_or_arr, "detach"):
                arr = se_tensor_or_arr.detach().cpu().numpy().astype(np.float32)
            else:
                arr = np.asarray(se_tensor_or_arr, dtype=np.float32)
            if arr.size < 32:
                return False
            disk_p = self._src_se_disk_path(source_cache_key)
            np.save(str(disk_p), arr)
            self._src_se_cache[source_cache_key] = arr
            return True
        except Exception:
            return False

    def _load_target_se_cached(
        self,
        profile_id: str,
        fallback_wav_paths: Optional[List[str]] = None,
        se_style: str = "narrative",
        anchor_wav_map: Optional[Dict[str, str]] = None,
    ):
        import torch  # type: ignore

        se_path = self._profile_se_path(profile_id)
        if not se_path.exists():
            if fallback_wav_paths or anchor_wav_map:
                self.train_speaker_embedding(profile_id, fallback_wav_paths or [], anchor_wav_map=anchor_wav_map)
            else:
                raise RuntimeError("ERR_VOICE_PROFILE_EMPTY: Chưa có hồ sơ giọng đã tạo (speaker_embedding_ov2.pth).")
        mtime = float(se_path.stat().st_mtime)
        cached = self._tgt_se_tensor_cache.get(profile_id)
        if cached is not None and cached[0] == mtime:
            style_map = cached[1]
        else:
            try:
                loaded = torch.load(str(se_path), map_location=self.device, weights_only=False)
            except TypeError:
                loaded = torch.load(str(se_path), map_location=self.device)
            if isinstance(loaded, dict) and "narrative" in loaded and loaded.get("format") == "bi_ov2_styles_v241":
                narr = loaded["narrative"].to(self.device)
                style_map = {
                    "narrative": narr,
                    "intense": (loaded.get("intense") if loaded.get("intense") is not None else narr).to(self.device),
                    "soft": (loaded.get("soft") if loaded.get("soft") is not None else narr).to(self.device),
                }
            elif (anchor_wav_map or fallback_wav_paths):
                # Tự động nâng cấp tệp speaker_embedding_ov2.pth cũ (gộp lẫn mẫu thì thầm/thở hoặc đã HPF méo) sang bộ 3 vector sạch v241!
                self.train_speaker_embedding(profile_id, fallback_wav_paths or [], anchor_wav_map=anchor_wav_map)
                reloaded = torch.load(str(se_path), map_location=self.device, weights_only=False)
                narr = reloaded["narrative"].to(self.device)
                style_map = {
                    "narrative": narr,
                    "intense": (reloaded.get("intense") if reloaded.get("intense") is not None else narr).to(self.device),
                    "soft": (reloaded.get("soft") if reloaded.get("soft") is not None else narr).to(self.device),
                }
                mtime = float(se_path.stat().st_mtime)
            elif isinstance(loaded, dict) and "narrative" in loaded:
                narr = loaded["narrative"].to(self.device)
                style_map = {
                    "narrative": narr,
                    "intense": (loaded.get("intense") if loaded.get("intense") is not None else narr).to(self.device),
                    "soft": (loaded.get("soft") if loaded.get("soft") is not None else narr).to(self.device),
                }
            else:
                t_single = loaded.to(self.device)
                style_map = {"narrative": t_single, "intense": t_single, "soft": t_single}
            self._tgt_se_tensor_cache[profile_id] = (mtime, style_map)

        style_key = str(se_style or "narrative").strip().lower()
        if style_key not in ("narrative", "intense", "soft"):
            style_key = "narrative"
        return style_map.get(style_key, style_map["narrative"])

    def extract_se_in_memory(self, pcm_f32: np.ndarray, sr_in: int):
        """v228: Trích xuất vector Speaker Embedding trực tiếp trong RAM (0 I/O đĩa WAV, 0 librosa.load)."""
        import torch  # type: ignore
        from openvoice.mel_processing import spectrogram_torch  # type: ignore

        conv = self._ensure_loaded()
        hps = conv.hps
        target_sr = int(hps.data.sampling_rate)
        wav_22k = resample_linear(np.asarray(pcm_f32, dtype=np.float32).reshape(-1), int(sr_in), target_sr)
        with torch.inference_mode():
            y = torch.from_numpy(np.ascontiguousarray(wav_22k, dtype=np.float32)).unsqueeze(0).to(self.device)
            spec = spectrogram_torch(
                y,
                hps.data.filter_length,
                hps.data.sampling_rate,
                hps.data.hop_length,
                hps.data.win_length,
                center=False,
            ).to(self.device)
            se = conv.model.ref_enc(spec.transpose(1, 2)).unsqueeze(-1).detach()
        return se

    def convert_pcm_in_memory(
        self,
        source_samples: np.ndarray,
        source_sr: int,
        profile_id: str,
        fallback_wav_paths: Optional[List[str]] = None,
        source_cache_key: str = "",
        tau: float = 0.28,
        seed: int = 42,
        anchor_samples: Optional[np.ndarray] = None,
        anchor_sr: int = 22050,
        se_style: str = "narrative",
        anchor_wav_map: Optional[Dict[str, str]] = None,
    ) -> Tuple[np.ndarray, int]:
        """
        v230 (In-Memory OpenVoice v2 + 3 vector target_se sạch: narrative | intense | soft):
        Gọi thẳng `spectrogram_torch` + `model.voice_conversion` trong `torch.inference_mode()`.
        """
        if not self.is_package_ready():
            raise RuntimeError("ERR_OPENVOICE_MISSING: Chưa cài đặt gói OpenVoice v2 / torch / librosa trên Sidecar.")

        import torch  # type: ignore
        from openvoice.mel_processing import spectrogram_torch  # type: ignore

        try:
            torch.manual_seed(int(seed) & 0x7FFFFFFF)
            if torch.cuda.is_available():
                torch.cuda.manual_seed_all(int(seed) & 0x7FFFFFFF)
        except Exception:
            pass

        conv = self._ensure_loaded()
        hps = conv.hps
        ov_sr = int(hps.data.sampling_rate)  # 22050 Hz
        tgt_se = self._load_target_se_cached(
            profile_id,
            fallback_wav_paths=fallback_wav_paths,
            se_style=se_style,
            anchor_wav_map=anchor_wav_map,
        )

        wav_22k = resample_linear(np.asarray(source_samples, dtype=np.float32).reshape(-1), int(source_sr), ov_sr)
        if wav_22k.size < 256:
            return wav_22k, ov_sr

        src_se = self._src_se_tensor_cache.get(source_cache_key) if source_cache_key else None
        if src_se is None and source_cache_key:
            cached_np = self.load_cached_src_se_np(source_cache_key)
            if cached_np is not None:
                src_se = torch.from_numpy(cached_np).to(self.device)
                self._src_se_tensor_cache[source_cache_key] = src_se

        seg_dur = wav_22k.size / float(max(1, ov_sr))
        if src_se is None:
            if source_cache_key and anchor_samples is not None and len(anchor_samples) >= int(anchor_sr * 2.5):
                src_se = self.extract_se_in_memory(anchor_samples, anchor_sr)
                self.save_cached_src_se_np(source_cache_key, src_se)
                self._src_se_tensor_cache[source_cache_key] = src_se
            else:
                # Chỉ dùng tạm trong RAM cho mảnh ngắn — TUYỆT ĐỐI KHÔNG ghi đĩa mảnh < 5.0s làm hỏng bộ đệm src_se!
                src_se = self.extract_se_in_memory(wav_22k, ov_sr)
                if source_cache_key and seg_dur >= 5.0:
                    self.save_cached_src_se_np(source_cache_key, src_se)
                    self._src_se_tensor_cache[source_cache_key] = src_se

        safe_tau = max(0.24, min(0.38, float(tau)))
        with torch.inference_mode():
            y = torch.from_numpy(np.ascontiguousarray(wav_22k, dtype=np.float32)).unsqueeze(0).to(self.device)
            spec = spectrogram_torch(
                y,
                hps.data.filter_length,
                hps.data.sampling_rate,
                hps.data.hop_length,
                hps.data.win_length,
                center=False,
            ).to(self.device)
            spec_lengths = torch.LongTensor([spec.size(-1)]).to(self.device)
            out_wav = conv.model.voice_conversion(
                spec,
                spec_lengths,
                sid_src=src_se.to(self.device),
                sid_tgt=tgt_se,
                tau=safe_tau,
            )[0][0, 0].data.cpu().float().numpy()

        return np.asarray(out_wav, dtype=np.float32).reshape(-1), ov_sr

    def convert_samples_to_user_voice(
        self,
        source_samples: np.ndarray,
        source_sr: int,
        profile_id: str,
        fallback_wav_paths: Optional[List[str]] = None,
        source_cache_key: str = "",
        tau: float = 0.28,
        seed: int = 42,
        anchor_samples: Optional[np.ndarray] = None,
        anchor_sr: int = 24000,
        se_style: str = "narrative",
        anchor_wav_map: Optional[Dict[str, str]] = None,
    ) -> Tuple[np.ndarray, int]:
        """
        v230: Ưu tiên chạy thẳng In-Memory (`convert_pcm_in_memory`, 0 I/O đĩa WAV, 3 vector sạch).
        Trả về đúng TARGET_SAMPLE_RATE nếu caller cần.
        """
        out_samples, ov_sr = self.convert_pcm_in_memory(
            source_samples=source_samples,
            source_sr=source_sr,
            profile_id=profile_id,
            fallback_wav_paths=fallback_wav_paths,
            source_cache_key=source_cache_key,
            tau=tau,
            seed=seed,
            anchor_samples=anchor_samples,
            anchor_sr=anchor_sr,
            se_style=se_style,
            anchor_wav_map=anchor_wav_map,
        )
        if ov_sr != TARGET_SAMPLE_RATE:
            out_samples = resample_linear(out_samples, ov_sr, TARGET_SAMPLE_RATE)
            return out_samples, TARGET_SAMPLE_RATE
        return out_samples, ov_sr
