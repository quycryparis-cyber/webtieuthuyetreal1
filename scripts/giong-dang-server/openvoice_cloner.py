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
import io
import os
import tempfile
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np

from audio_pipeline import (
    decode_audio_bytes_to_mono_f32,
    encode_mono_f32_to_wav_bytes,
)
from config import MODELS_CACHE_DIR, TARGET_SAMPLE_RATE, VOICE_BANK_DIR

OV2_DIR = MODELS_CACHE_DIR / "openvoice_v2"
OV2_CONFIG_PATH = OV2_DIR / "config.json"
OV2_CKPT_PATH = OV2_DIR / "checkpoint.pth"
OV2_SRC_SE_CACHE_DIR = OV2_DIR / "src_se_cache"
HF_REPO_ID = "myshell-ai/OpenVoiceV2"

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

    def _extract_se_from_wav_paths(self, wav_paths: List[str]):
        """Trích xuất vector Speaker Embedding trung bình từ danh sách tệp WAV sạch."""
        import torch  # type: ignore

        conv = self._ensure_loaded()
        se_list = []
        for wp in wav_paths:
            if not wp or not Path(wp).exists():
                continue
            try:
                se = conv.extract_se([wp], se_save_path=None)
                if se is not None:
                    se_list.append(se.detach().cpu())
            except Exception:
                continue
        if not se_list:
            raise RuntimeError("Không trích xuất được đặc trưng giọng nói từ các tệp mẫu.")
        avg_se = torch.stack(se_list, dim=0).mean(dim=0)
        return avg_se

    def train_speaker_embedding(self, profile_id: str, wav_paths: List[str]) -> Dict:
        """
        Bước '✨ Lưu và Tạo Giọng': Trích xuất & lưu vector âm sắc giọng thật của người dùng
        từ toàn bộ các đoạn thu ngữ khí (9 mẫu), trả về Base64 để đóng gói .giongdang.zip.
        """
        import torch  # type: ignore

        avg_se = self._extract_se_from_wav_paths(wav_paths)
        out_path = self._profile_se_path(profile_id)
        torch.save(avg_se, str(out_path))

        buf = io.BytesIO()
        torch.save(avg_se, buf)
        b64 = base64.b64encode(buf.getvalue()).decode("ascii")
        return {
            "ok": True,
            "engine": "openvoice_v2_clone",
            "profile_id": profile_id,
            "samples_used": len(wav_paths),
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

    def convert_samples_to_user_voice(
        self,
        source_samples: np.ndarray,
        source_sr: int,
        profile_id: str,
        fallback_wav_paths: Optional[List[str]] = None,
        source_cache_key: str = "",
        tau: float = 0.27,
        seed: int = 42,
        anchor_samples: Optional[np.ndarray] = None,
        anchor_sr: int = 24000,
    ) -> Tuple[np.ndarray, int]:
        """
        v224: Chuyển đổi âm thanh nguồn giàu ngữ khí (6 ngôn ngữ, gồm cả từ đơn Mod 51 < 1.8s)
        sang GIỌNG THẬT người dùng bằng OpenVoice v2 ToneColorConverter + Cache tĩnh src_se `.npy`.
        Thiếu gói OpenVoice sẽ ném mã lỗi tường minh `ERR_OPENVOICE_MISSING` thay vì rơi im lặng về giọng AI!
        """
        if not self.is_package_ready():
            raise RuntimeError("ERR_OPENVOICE_MISSING: Chưa cài đặt gói OpenVoice v2 / torch / librosa trên Sidecar.")

        import torch  # type: ignore

        try:
            torch.manual_seed(int(seed) & 0x7FFFFFFF)
            if torch.cuda.is_available():
                torch.cuda.manual_seed_all(int(seed) & 0x7FFFFFFF)
        except Exception:
            pass

        conv = self._ensure_loaded()
        se_path = self._profile_se_path(profile_id)
        if not se_path.exists():
            if fallback_wav_paths:
                self.train_speaker_embedding(profile_id, fallback_wav_paths)
            else:
                raise RuntimeError("ERR_VOICE_PROFILE_EMPTY: Chưa có hồ sơ giọng đã tạo (speaker_embedding_ov2.pth).")

        try:
            tgt_se = torch.load(str(se_path), map_location=self.device, weights_only=False)
        except TypeError:
            tgt_se = torch.load(str(se_path), map_location=self.device)

        with tempfile.TemporaryDirectory(prefix="gd_ov2_") as tmpdir:
            src_wav_path = str(Path(tmpdir) / "src.wav")
            out_wav_path = str(Path(tmpdir) / "out.wav")
            Path(src_wav_path).write_bytes(encode_mono_f32_to_wav_bytes(source_samples, source_sr))

            # v224: Nạp cache tĩnh src_se (.npy ~1KB, <15ms) để từ đơn Mod 51 (<1.8s) vẫn clone chuẩn 100%!
            seg_dur = len(source_samples) / float(max(1, source_sr))
            src_se = None
            cached_np = self.load_cached_src_se_np(source_cache_key) if source_cache_key else None
            if cached_np is not None:
                src_se = torch.from_numpy(cached_np).to(self.device)
            elif source_cache_key and anchor_samples is not None and len(anchor_samples) >= int(anchor_sr * 1.5):
                anchor_path = str(Path(tmpdir) / "anchor.wav")
                Path(anchor_path).write_bytes(encode_mono_f32_to_wav_bytes(anchor_samples, anchor_sr))
                src_se = conv.extract_se([anchor_path], se_save_path=None)
                self.save_cached_src_se_np(source_cache_key, src_se)
            else:
                src_se = conv.extract_se([src_wav_path], se_save_path=None)
                if source_cache_key and seg_dur >= 1.8:
                    self.save_cached_src_se_np(source_cache_key, src_se)

            safe_tau = max(0.20, min(0.35, float(tau)))
            conv.convert(
                audio_src_path=src_wav_path,
                src_se=src_se.to(self.device),
                tgt_se=tgt_se.to(self.device),
                output_path=out_wav_path,
                tau=safe_tau,
            )
            converted_bytes = Path(out_wav_path).read_bytes()
            out_samples, out_sr = decode_audio_bytes_to_mono_f32(converted_bytes, TARGET_SAMPLE_RATE)
            return out_samples, out_sr
